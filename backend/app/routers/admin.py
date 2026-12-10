import calendar
from typing import Annotated, Literal
from datetime import date, datetime, time, timezone
import unicodedata
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from fastapi.responses import FileResponse
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints, model_validator
from zoneinfo import ZoneInfo
from sqlalchemy import func, or_, select, union
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session, selectinload

from app import configuracion, descargas_reportes, migracion_catalogo, prorrogas, reportes
from app.catalogo import SEMESTRE_OFICIAL, asegurar_catalogo_semestre, bloquear_escrituras_catalogo, ids_plantillas_en_uso
from app.ciclo import inicializar_carpeta
from app.core.security import (
    bloquear_usuario,
    get_password_hash,
    require_roles,
    rotar_sesion_usuario,
    validar_politica_contrasena,
)
from app.core.config import settings
from app.db.ciclo import (
    CambioConfiguracion,
    CicloCarpeta,
    ConfiguracionCurso,
    DetalleEntrega,
    Entrega,
    HitoEntrega,
    ProrrogaHito,
    RequisitoHito,
    SesionUsuario,
)
from app.db.database import get_db
from app.db.models import (
    Asignacion,
    Carpeta,
    CarpetaSeccion,
    Curso,
    Documento,
    FormatoDescargable,
    HistorialAccion,
    Observacion,
    PlantillaSeccion,
    PlantillaSemestre,
    Semestre,
    Usuario,
    utc_now,
)
from app.db.seed import crear_carpeta_para_asignacion
from app.db.serializers import serialize_carpeta_summary, serialize_carpetas_summary

router = APIRouter(prefix="/api/admin", tags=["Administración Académica"])
LIMA = ZoneInfo("America/Lima")
TIPOS_ARCHIVO_PERMITIDOS = ("pdf", "docx", "xlsx", "png", "jpg")
CATEGORIAS_POR_ROL: dict[str, tuple[str, ...]] = {
    "docente": (
        "Docente Principal",
        "Docente Asociado",
        "Docente Auxiliar",
        "Docente Contratado",
        "Jefe de Práctica",
    ),
    "revisor": (
        "Director de Escuela",
        "Director de Departamento Académico",
        "Comité de Calidad",
    ),
    "admin": (
        "Administrador del Sistema",
        "Secretaría Académica",
    ),
}


def _resolver_categoria_usuario(
    rol: str,
    categoria: str | None,
    actual_rol: str | None = None,
    actual_categoria: str | None = None,
) -> str:
    valor = (categoria or "").strip()
    permitidas = CATEGORIAS_POR_ROL[rol]
    if not valor:
        return permitidas[0]
    if valor in permitidas:
        return valor
    if actual_rol == rol and valor == (actual_categoria or "").strip():
        return valor
    raise HTTPException(
        status_code=400,
        detail="La categoría seleccionada no corresponde al rol indicado.",
    )


def sumar_meses(fecha: date, meses: int = 4) -> date:
    total = (fecha.year * 12 + (fecha.month - 1)) + meses
    anio, mes = divmod(total, 12)
    mes += 1
    dia = min(fecha.day, calendar.monthrange(anio, mes)[1])
    return date(anio, mes, dia)


def _normalizar_tipos_permitidos(raw: str) -> str:
    partes = [p.strip().lower() for p in raw.split(",") if p.strip()]
    limpios: list[str] = []
    for tipo in partes:
        if tipo not in TIPOS_ARCHIVO_PERMITIDOS:
            raise HTTPException(
                status_code=400,
                detail=f"Tipo de archivo no permitido: {tipo}. Use pdf, docx, xlsx, png o jpg.",
            )
        if tipo not in limpios:
            limpios.append(tipo)
    if not limpios:
        raise HTTPException(status_code=400, detail="Seleccione al menos un formato de archivo permitido.")
    return ",".join(limpios)


class SolicitudAdmin(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)

    @model_validator(mode="after")
    def validar_sin_caracteres_de_control(self):
        for campo in type(self).model_fields:
            if campo == "password":
                continue
            valor = getattr(self, campo)
            if isinstance(valor, str) and any(unicodedata.category(c) == "Cc" for c in valor):
                raise ValueError("El texto no puede contener caracteres de control.")
        return self


class CrearSemestreRequest(SolicitudAdmin):
    nombre: str = Field(min_length=1, max_length=50)
    inicio: date
    fin: date | None = None
    fecha_limite: AwareDatetime | None = None
    activo: bool = True

    @model_validator(mode="after")
    def validar_fechas(self):
        if self.fin is None:
            self.fin = sumar_meses(self.inicio, 4)
        if self.fecha_limite is None:
            self.fecha_limite = datetime.combine(self.fin, time(23, 59), LIMA).astimezone(timezone.utc)
        if self.inicio > self.fin:
            raise ValueError("La fecha de inicio no puede ser posterior al término.")
        if self.fecha_limite.astimezone(LIMA).date() < self.fin:
            raise ValueError("La fecha límite no puede ser anterior al término en hora de Perú.")
        self.fecha_limite = self.fecha_limite.astimezone(timezone.utc)
        return self


class ActivarRequest(SolicitudAdmin):
    activo: Literal[True]


class ActualizarSemestreRequest(CrearSemestreRequest):
    fin: date
    fecha_limite: AwareDatetime


class CrearCursoRequest(SolicitudAdmin):
    codigo: str = Field(min_length=1, max_length=30)
    nombre: str = Field(min_length=1, max_length=180)
    escuela: str = "Ingeniería de Sistemas"
    ciclo: int = Field(default=6, ge=1, le=12)


class CrearUsuarioRequest(SolicitudAdmin):
    nombre: str = Field(min_length=1, max_length=150)
    email: str = Field(max_length=150, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    password: Annotated[str, StringConstraints(strip_whitespace=False)] = ""
    rol: Literal["docente", "revisor", "admin"] = "docente"
    escuela: str = "Ingeniería de Sistemas"
    categoria: str | None = Field(default=None, max_length=80)


class ActualizarUsuarioRequest(SolicitudAdmin):
    nombre: str = Field(min_length=1, max_length=150)
    email: str = Field(max_length=150, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    rol: Literal["docente", "revisor", "admin"]
    escuela: str = Field(min_length=1, max_length=120)
    categoria: str | None = Field(default=None, max_length=80)
    activo: bool = True


class RestablecerContrasenaRequest(BaseModel):
    password: Annotated[str, StringConstraints(strip_whitespace=False)]


class CrearAsignacionRequest(SolicitudAdmin):
    docente_id: int
    curso_id: int
    semestre_id: int
    seccion: str = "A"


class ActualizarAsignacionRequest(SolicitudAdmin):
    docente_id: int
    seccion: str = Field(min_length=1, max_length=20)


class PlantillaRequest(SolicitudAdmin):
    nombre: str = Field(min_length=2, max_length=200)
    descripcion: str | None = Field(default=None, max_length=1000)
    obligatoria: bool = True
    orden: int = Field(ge=1, le=500)
    tipos_permitidos: str = Field(default="pdf,docx", max_length=120)


class CrearProrrogaAdminRequest(SolicitudAdmin):
    hito_id: int | None = None
    curso_id: int | None = None
    semestre_id: int | None = None
    hito_codigo: Literal["inicio", "seguimiento", "cierre"] | None = None
    carpeta_id: int | None = None
    fecha_limite_nueva: AwareDatetime
    motivo: str = Field(min_length=5, max_length=1000)


@router.get("/catalogo")
def obtener_catalogo_completo(
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    semestres = db.query(Semestre).order_by(Semestre.id.desc()).all()
    cursos = db.query(Curso).order_by(Curso.ciclo.asc(), Curso.codigo.asc()).all()
    usuarios = db.query(Usuario).order_by(Usuario.rol.asc(), Usuario.nombre.asc()).all()
    plantillas = db.query(PlantillaSeccion).options(
        selectinload(PlantillaSeccion.formato_oficial),
        selectinload(PlantillaSeccion.plantilla_semestre),
    ).order_by(PlantillaSeccion.orden.asc(), PlantillaSeccion.id.asc()).all()
    en_uso_ids = set(db.scalars(select(CarpetaSeccion.plantilla_id).distinct())) | set(
        db.scalars(select(RequisitoHito.plantilla_id).distinct())
    )
    semestre_base_id = next((s.id for s in semestres if s.nombre == SEMESTRE_OFICIAL), None)
    usuarios_en_uso_ids = _usuarios_con_actividad_ids(db)
    mes_local = func.to_char(func.timezone(LIMA.key, Entrega.enviada_en), "YYYY-MM")
    entregas_por_semestre = {}
    for semestre_id, mes, total in db.execute(
        select(Asignacion.semestre_id, mes_local, func.count(Entrega.id))
        .select_from(Entrega).join(Carpeta, Carpeta.id == Entrega.carpeta_id).join(Asignacion, Carpeta.asignacion_id == Asignacion.id)
        .group_by(Asignacion.semestre_id, mes_local).order_by(Asignacion.semestre_id, mes_local)
    ):
        entregas_por_semestre.setdefault(semestre_id, []).append({"mes": mes, "total": total})

    return {
        "semestres": [
            {
                "id": s.id,
                "nombre": s.nombre,
                "inicio": s.inicio.isoformat(),
                "fin": s.fin.isoformat(),
                "fecha_limite": s.fecha_limite.replace(tzinfo=timezone.utc).isoformat(),
                "activo": s.activo,
                "entregas_por_mes": entregas_por_semestre.get(s.id, []),
            }
            for s in semestres
        ],
        "cursos": [
            {
                "id": c.id,
                "codigo": c.codigo,
                "nombre": c.nombre,
                "escuela": c.escuela,
                "ciclo": c.ciclo,
            }
            for c in cursos
        ],
        "usuarios": [
            {
                "id": u.id,
                "nombre": u.nombre,
                "email": u.email,
                "rol": u.rol,
                "escuela": u.escuela,
                "categoria": u.categoria,
                "activo": u.activo,
                "en_uso": u.id in usuarios_en_uso_ids,
            }
            for u in usuarios
        ],
        "plantillas": [
            {
                "id": p.id,
                "orden": p.orden,
                "nombre": p.nombre,
                "descripcion": p.descripcion,
                "obligatoria": p.obligatoria,
                "tipos_permitidos": p.tipos_permitidos,
                "es_oficial": bool(p.codigo_oficial),
                "semestre_id": p.plantilla_semestre.semestre_id if p.plantilla_semestre else (
                    semestre_base_id if p.formato_oficial else None
                ),
                "en_uso": p.id in en_uso_ids,
            }
            for p in plantillas
        ],
        "asignaciones": serialize_carpetas_summary(db, db.query(Carpeta)),
    }


@router.post("/semestres")
def crear_semestre(
    payload: CrearSemestreRequest,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    bloquear_escrituras_catalogo(db)
    existente = db.query(Semestre).filter(Semestre.nombre == payload.nombre.strip()).first()
    if existente:
        raise HTTPException(status_code=400, detail="Ya existe un semestre con ese nombre.")

    if payload.activo:
        _desactivar_otros_semestres(db)

    nuevo = Semestre(
        nombre=payload.nombre.strip(),
        inicio=payload.inicio,
        fin=payload.fin,
        fecha_limite=payload.fecha_limite.replace(tzinfo=None),
        activo=payload.activo,
    )
    db.add(nuevo)
    db.flush()
    asegurar_catalogo_semestre(db, nuevo)
    db.commit()
    db.refresh(nuevo)
    return {
        "id": nuevo.id,
        "nombre": nuevo.nombre,
        "inicio": nuevo.inicio.isoformat(),
        "fin": nuevo.fin.isoformat(),
        "fecha_limite": nuevo.fecha_limite.replace(tzinfo=timezone.utc).isoformat(),
        "activo": nuevo.activo,
    }


@router.patch("/semestres/{semestre_id}")
def activar_semestre(
    semestre_id: int,
    payload: ActivarRequest,
    _: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    bloquear_escrituras_catalogo(db)
    semestre = db.get(Semestre, semestre_id)
    if semestre is None:
        raise HTTPException(status_code=404, detail="Semestre no encontrado.")
    _desactivar_otros_semestres(db, semestre_id)
    semestre.activo = payload.activo
    db.commit()
    return {"ok": True}


def _desactivar_otros_semestres(db, semestre_id: int | None = None):
    consulta = db.query(Semestre).filter(Semestre.activo.is_(True))
    if semestre_id is not None:
        consulta = consulta.filter(Semestre.id != semestre_id)
    consulta.update({Semestre.activo: False})


@router.put("/semestres/{semestre_id}")
def actualizar_semestre(
    semestre_id: int,
    payload: ActualizarSemestreRequest,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    bloquear_escrituras_catalogo(db)
    semestre = db.get(Semestre, semestre_id, populate_existing=True)
    if semestre is None:
        raise HTTPException(status_code=404, detail="Semestre no encontrado.")
    nombre_clean = payload.nombre.strip()
    if nombre_clean != semestre.nombre and (
        semestre.nombre == SEMESTRE_OFICIAL or nombre_clean == SEMESTRE_OFICIAL
    ):
        tiene_uso = (
            db.query(Asignacion.id).filter_by(semestre_id=semestre_id).first() is not None
            or db.query(HitoEntrega.id).filter_by(semestre_id=semestre_id).first() is not None
        )
        if semestre.nombre == SEMESTRE_OFICIAL or tiene_uso:
            raise HTTPException(
                status_code=400,
                detail=f"No puede cambiar la denominación del catálogo oficial {SEMESTRE_OFICIAL} ni aplicarla a un semestre con asignaciones o hitos.",
            )
    duplicado = db.query(Semestre).filter(Semestre.nombre == nombre_clean, Semestre.id != semestre_id).first()
    if duplicado:
        raise HTTPException(status_code=400, detail="Ya existe otro semestre con ese nombre.")
    inicio_lima_utc = datetime.combine(payload.inicio, time.min, LIMA).astimezone(timezone.utc)
    hitos_existentes = db.query(HitoEntrega).filter(HitoEntrega.semestre_id == semestre_id).all()
    if any(configuracion.utc(h.fecha_limite) < inicio_lima_utc for h in hitos_existentes):
        raise HTTPException(
            status_code=400,
            detail="La fecha de inicio no puede ser posterior a un hito ya configurado en este semestre.",
        )

    if payload.activo:
        _desactivar_otros_semestres(db, semestre_id)

    semestre.nombre = nombre_clean
    semestre.inicio = payload.inicio
    semestre.fin = payload.fin
    semestre.fecha_limite = payload.fecha_limite.replace(tzinfo=None)
    semestre.activo = payload.activo
    db.commit()
    db.refresh(semestre)
    return {
        "id": semestre.id,
        "nombre": semestre.nombre,
        "inicio": semestre.inicio.isoformat(),
        "fin": semestre.fin.isoformat(),
        "fecha_limite": semestre.fecha_limite.replace(tzinfo=timezone.utc).isoformat(),
        "activo": semestre.activo,
    }


@router.post("/cursos")
def crear_curso(
    payload: CrearCursoRequest,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    codigo_clean = payload.codigo.strip().upper()
    if db.query(Curso).filter(Curso.codigo == codigo_clean).first():
        raise HTTPException(status_code=400, detail=f"El código de curso {codigo_clean} ya está registrado.")

    nuevo = Curso(
        codigo=codigo_clean,
        nombre=payload.nombre.strip(),
        escuela=payload.escuela.strip(),
        ciclo=payload.ciclo,
    )
    db.add(nuevo)
    db.commit()
    db.refresh(nuevo)
    return {"id": nuevo.id, "codigo": nuevo.codigo, "nombre": nuevo.nombre, "escuela": nuevo.escuela, "ciclo": nuevo.ciclo}


@router.put("/cursos/{curso_id}")
def actualizar_curso(
    curso_id: int,
    payload: CrearCursoRequest,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    bloquear_escrituras_catalogo(db)
    curso = db.get(Curso, curso_id, populate_existing=True)
    if curso is None:
        raise HTTPException(status_code=404, detail="Curso no encontrado.")
    codigo_clean = payload.codigo.strip().upper()
    duplicado = db.query(Curso).filter(Curso.codigo == codigo_clean, Curso.id != curso_id).first()
    if duplicado:
        raise HTTPException(status_code=400, detail=f"El código de curso {codigo_clean} ya está registrado.")
    escuela_clean = payload.escuela.strip()
    if escuela_clean != curso.escuela and db.query(Asignacion.id).filter_by(curso_id=curso_id).first() is not None:
        raise HTTPException(
            status_code=400,
            detail="No puede cambiar la escuela de un curso que ya tiene asignaciones.",
        )

    curso.codigo = codigo_clean
    curso.nombre = payload.nombre.strip()
    curso.escuela = escuela_clean
    curso.ciclo = payload.ciclo
    db.commit()
    db.refresh(curso)
    return {"id": curso.id, "codigo": curso.codigo, "nombre": curso.nombre, "escuela": curso.escuela, "ciclo": curso.ciclo}


@router.post("/usuarios")
def crear_usuario(
    payload: CrearUsuarioRequest,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    email_clean = payload.email.strip().lower()
    if db.query(Usuario).filter(Usuario.email == email_clean).first():
        raise HTTPException(status_code=400, detail="El correo institucional ya se encuentra registrado.")

    validar_politica_contrasena(payload.password)
    categoria_clean = _resolver_categoria_usuario(payload.rol, payload.categoria)
    nuevo = Usuario(
        nombre=payload.nombre.strip(),
        email=email_clean,
        password_hash=get_password_hash(payload.password),
        rol=payload.rol,
        escuela=payload.escuela,
        categoria=categoria_clean,
        activo=True,
    )
    db.add(nuevo)
    db.commit()
    db.refresh(nuevo)
    return {"id": nuevo.id, "nombre": nuevo.nombre, "email": nuevo.email, "rol": nuevo.rol}


class EstadoUsuarioRequest(SolicitudAdmin):
    activo: bool


def _validar_estado_usuario(db, usuario: Usuario, current_user: Usuario, activo: bool, rol: str):
    if usuario.id == current_user.id and (not activo or rol != "admin"):
        raise HTTPException(
            status_code=400,
            detail="No puede desactivar su propia cuenta ni retirar su propio rol de administrador.",
        )

    pierde_admin = usuario.rol == "admin" and usuario.activo and (not activo or rol != "admin")
    if pierde_admin:
        admins_activos = (
            db.query(Usuario.id)
            .filter(Usuario.rol == "admin", Usuario.activo.is_(True))
            .order_by(Usuario.id)
            .with_for_update()
            .all()
        )
        if not any(admin.id != usuario.id for admin in admins_activos):
            raise HTTPException(
                status_code=400,
                detail="Debe permanecer al menos un administrador activo en el sistema.",
            )


def _usuarios_con_actividad_ids(db: Session) -> set[int]:
    consulta = union(
        select(Asignacion.docente_id),
        select(Documento.subido_por),
        select(Observacion.revisor_id),
        select(HistorialAccion.usuario_id),
        select(FormatoDescargable.subido_por),
        select(CambioConfiguracion.usuario_id),
        select(Entrega.enviada_por),
        select(Entrega.director_id).where(Entrega.director_id.is_not(None)),
        select(ProrrogaHito.otorgada_por),
        select(DetalleEntrega.evaluado_por).where(DetalleEntrega.evaluado_por.is_not(None)),
    )
    return set(db.scalars(consulta))


def _usuario_tiene_actividad(db: Session, usuario_id: int) -> bool:
    consultas = (
        select(Asignacion.id).where(Asignacion.docente_id == usuario_id),
        select(Documento.id).where(Documento.subido_por == usuario_id),
        select(Observacion.id).where(Observacion.revisor_id == usuario_id),
        select(HistorialAccion.id).where(HistorialAccion.usuario_id == usuario_id),
        select(FormatoDescargable.id).where(FormatoDescargable.subido_por == usuario_id),
        select(CambioConfiguracion.id).where(CambioConfiguracion.usuario_id == usuario_id),
        select(Entrega.id).where(or_(Entrega.enviada_por == usuario_id, Entrega.director_id == usuario_id)),
        select(ProrrogaHito.id).where(ProrrogaHito.otorgada_por == usuario_id),
        select(DetalleEntrega.id).where(DetalleEntrega.evaluado_por == usuario_id),
    )
    return any(db.scalar(consulta.limit(1)) is not None for consulta in consultas)


@router.patch("/usuarios/{usuario_id}")
def actualizar_estado_usuario(
    usuario_id: int,
    payload: EstadoUsuarioRequest,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    bloquear_escrituras_catalogo(db)
    usuario = bloquear_usuario(db, usuario_id)
    if usuario is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")
    _validar_estado_usuario(db, usuario, current_user, payload.activo, usuario.rol)
    desactivando = usuario.activo and not payload.activo
    usuario.activo = payload.activo
    if desactivando:
        rotar_sesion_usuario(db, usuario.id)
    db.commit()
    return {"ok": True}


@router.put("/usuarios/{usuario_id}")
def actualizar_usuario(
    usuario_id: int,
    payload: ActualizarUsuarioRequest,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    bloquear_escrituras_catalogo(db)
    usuario = bloquear_usuario(db, usuario_id)
    if usuario is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")

    email_clean = payload.email.strip().lower()
    if db.query(Usuario).filter(Usuario.email == email_clean, Usuario.id != usuario_id).first():
        raise HTTPException(status_code=400, detail="El correo institucional ya se encuentra registrado.")

    _validar_estado_usuario(db, usuario, current_user, payload.activo, payload.rol)

    escuela_clean = payload.escuela.strip()
    if escuela_clean != (usuario.escuela or "") and db.query(Asignacion.id).filter_by(docente_id=usuario_id).first() is not None:
        raise HTTPException(
            status_code=400,
            detail="No puede cambiar la escuela de un usuario con asignaciones vigentes.",
        )

    categoria_clean = _resolver_categoria_usuario(
        payload.rol,
        payload.categoria,
        actual_rol=usuario.rol,
        actual_categoria=usuario.categoria,
    )
    requiere_rotacion = (
        email_clean != usuario.email
        or payload.rol != usuario.rol
        or escuela_clean != (usuario.escuela or "")
        or (usuario.activo and not payload.activo)
    )
    usuario.nombre = payload.nombre.strip()
    usuario.email = email_clean
    usuario.rol = payload.rol
    usuario.escuela = escuela_clean
    usuario.categoria = categoria_clean
    usuario.activo = payload.activo
    if requiere_rotacion:
        rotar_sesion_usuario(db, usuario.id)
    db.commit()
    db.refresh(usuario)
    return {
        "id": usuario.id,
        "nombre": usuario.nombre,
        "email": usuario.email,
        "rol": usuario.rol,
        "escuela": usuario.escuela,
        "categoria": usuario.categoria,
        "activo": usuario.activo,
    }


@router.post("/usuarios/{usuario_id}/restablecer-contrasena")
def restablecer_contrasena_usuario(
    usuario_id: int,
    payload: RestablecerContrasenaRequest,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    validar_politica_contrasena(payload.password)
    usuario = bloquear_usuario(db, usuario_id)
    if usuario is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")
    usuario.password_hash = get_password_hash(payload.password)
    rotar_sesion_usuario(db, usuario.id)
    db.commit()
    return {"ok": True, "id": usuario.id}


@router.delete("/usuarios/{usuario_id}")
def eliminar_usuario(
    usuario_id: int,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    bloquear_escrituras_catalogo(db)
    usuario = bloquear_usuario(db, usuario_id)
    if usuario is None:
        raise HTTPException(status_code=404, detail="Usuario no encontrado.")
    if usuario.id == current_user.id:
        raise HTTPException(status_code=400, detail="No puede eliminar su propia cuenta.")
    _validar_estado_usuario(db, usuario, current_user, activo=False, rol=usuario.rol)
    if _usuario_tiene_actividad(db, usuario.id):
        raise HTTPException(
            status_code=409,
            detail="No se puede eliminar un usuario con asignaciones, documentos, entregas o registros históricos. Desactive la cuenta en su lugar.",
        )
    try:
        db.query(SesionUsuario).filter(SesionUsuario.usuario_id == usuario.id).delete(synchronize_session=False)
        db.delete(usuario)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(
            status_code=409,
            detail="No se puede eliminar un usuario con asignaciones, documentos, entregas o registros históricos. Desactive la cuenta en su lugar.",
        )
    return {"ok": True, "id": usuario_id}


@router.post("/asignaciones")
def crear_asignacion_con_carpeta(
    payload: CrearAsignacionRequest,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    if not payload.seccion.strip():
        raise HTTPException(status_code=400, detail="Indique la sección.")
    try:
        bloquear_escrituras_catalogo(db)
        docente = db.get(Usuario, payload.docente_id, populate_existing=True)
        curso = db.get(Curso, payload.curso_id, populate_existing=True)
        semestre = db.get(Semestre, payload.semestre_id, populate_existing=True)
        if docente is None or curso is None or semestre is None:
            raise HTTPException(status_code=404, detail="Docente, curso o semestre no encontrado.")
        if not docente.activo or docente.rol not in ("docente", "revisor"):
            raise HTTPException(status_code=400, detail="Seleccione un docente o Director activo.")
        if docente.escuela != curso.escuela:
            raise HTTPException(status_code=400, detail="El docente debe pertenecer a la escuela del curso.")
        # Verificar duplicado
        dup = (
            db.query(Asignacion)
            .filter(
                Asignacion.docente_id == payload.docente_id,
                Asignacion.curso_id == payload.curso_id,
                Asignacion.semestre_id == payload.semestre_id,
                Asignacion.seccion == payload.seccion.strip().upper(),
            )
            .first()
        )
        if dup:
            raise HTTPException(
                status_code=400,
                detail="Ya existe una asignación y carpeta generada para este docente, curso, semestre y sección.",
            )

        nueva_asig = Asignacion(
            docente_id=payload.docente_id,
            curso_id=payload.curso_id,
            semestre_id=payload.semestre_id,
            seccion=payload.seccion.strip().upper(),
        )
        db.add(nueva_asig)
        db.flush()

        # RF4: Generar carpeta y secciones automáticamente
        carpeta = crear_carpeta_para_asignacion(db, nueva_asig, current_user.id)
        inicializar_carpeta(db, carpeta)
        db.commit()
    except Exception:
        db.rollback()
        raise
    db.refresh(carpeta)
    return serialize_carpeta_summary(carpeta)


@router.put("/asignaciones/{asignacion_id}")
def actualizar_asignacion(
    asignacion_id: int,
    payload: ActualizarAsignacionRequest,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    bloquear_escrituras_catalogo(db)
    asignacion = db.get(Asignacion, asignacion_id, populate_existing=True)
    if asignacion is None or asignacion.carpeta is None:
        raise HTTPException(status_code=404, detail="Asignación no encontrada.")

    control = (
        db.query(CicloCarpeta)
        .filter_by(carpeta_id=asignacion.carpeta.id)
        .with_for_update()
        .populate_existing()
        .one_or_none()
    )
    if control and control.estado in ("enviada", "reenviada", "aprobada"):
        raise HTTPException(
            status_code=409,
            detail="No se puede modificar la asignación mientras la carpeta está en revisión o aprobada.",
        )

    docente = db.get(Usuario, payload.docente_id, populate_existing=True)
    if docente is None:
        raise HTTPException(status_code=404, detail="Docente no encontrado.")
    if not docente.activo or docente.rol not in ("docente", "revisor"):
        raise HTTPException(status_code=400, detail="Seleccione un docente o Director activo.")
    if docente.escuela != asignacion.curso.escuela:
        raise HTTPException(status_code=400, detail="El docente debe pertenecer a la escuela del curso.")

    seccion_clean = payload.seccion.strip().upper()
    if not seccion_clean:
        raise HTTPException(status_code=400, detail="Indique la sección.")

    dup = (
        db.query(Asignacion)
        .filter(
            Asignacion.docente_id == payload.docente_id,
            Asignacion.curso_id == asignacion.curso_id,
            Asignacion.semestre_id == asignacion.semestre_id,
            Asignacion.seccion == seccion_clean,
            Asignacion.id != asignacion_id,
        )
        .first()
    )
    if dup:
        raise HTTPException(
            status_code=400,
            detail="Ya existe otra asignación para este docente, curso, semestre y sección.",
        )

    docente_anterior = asignacion.docente.nombre if asignacion.docente else str(asignacion.docente_id)
    seccion_anterior = asignacion.seccion
    asignacion.docente_id = payload.docente_id
    asignacion.seccion = seccion_clean
    asignacion.carpeta.ultima_actualizacion = utc_now()
    if control is not None:
        control.version += 1
    db.add(
        HistorialAccion(
            carpeta_id=asignacion.carpeta.id,
            usuario_id=current_user.id,
            accion="ASIGNACION_ACTUALIZADA",
            detalle=f"Actualizó asignación: {docente_anterior} (Sec. {seccion_anterior}) → {docente.nombre} (Sec. {seccion_clean}).",
        )
    )
    db.commit()
    db.refresh(asignacion.carpeta)
    return serialize_carpeta_summary(asignacion.carpeta)


@router.delete("/asignaciones/{asignacion_id}")
def eliminar_asignacion(
    asignacion_id: int,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    bloquear_escrituras_catalogo(db)
    asignacion = db.get(Asignacion, asignacion_id, populate_existing=True)
    if asignacion is None:
        raise HTTPException(status_code=404, detail="Asignación no encontrada.")

    carpeta = asignacion.carpeta
    if carpeta is not None:
        control = (
            db.query(CicloCarpeta)
            .filter_by(carpeta_id=carpeta.id)
            .with_for_update()
            .populate_existing()
            .one_or_none()
        )
        tiene_docs = (
            db.query(Documento.id)
            .join(CarpetaSeccion)
            .filter(CarpetaSeccion.carpeta_id == carpeta.id)
            .first()
            is not None
        )
        tiene_entregas = db.query(Entrega.id).filter(Entrega.carpeta_id == carpeta.id).first() is not None
        tiene_prorrogas = (
            db.query(ProrrogaHito.id).filter_by(carpeta_id=carpeta.id).first() is not None
            or db.query(HistorialAccion.id).filter_by(carpeta_id=carpeta.id, accion="PRORROGA_OTORGADA").first()
            is not None
        )
        if tiene_docs or tiene_entregas or tiene_prorrogas or (control and control.estado in ("enviada", "reenviada", "aprobada")):
            raise HTTPException(
                status_code=409,
                detail="No se puede anular una asignación que ya tiene documentos, entregas o prórrogas registradas.",
            )
        db.query(CicloCarpeta).filter(CicloCarpeta.carpeta_id == carpeta.id).delete(synchronize_session=False)

    db.delete(asignacion)
    db.commit()
    return {"ok": True, "id": asignacion_id}


def _serializar_plantilla(db: Session, plantilla: PlantillaSeccion) -> dict:
    en_uso = plantilla.id in ids_plantillas_en_uso(db, [plantilla.id])
    return {
        "id": plantilla.id,
        "orden": plantilla.orden,
        "nombre": plantilla.nombre,
        "descripcion": plantilla.descripcion,
        "obligatoria": plantilla.obligatoria,
        "tipos_permitidos": plantilla.tipos_permitidos,
        "es_oficial": bool(plantilla.codigo_oficial),
        "en_uso": en_uso,
    }


@router.post("/plantillas")
def crear_plantilla(
    payload: PlantillaRequest,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    nombre_clean = payload.nombre.strip()
    duplicada = (
        db.query(PlantillaSeccion)
        .filter(func.lower(PlantillaSeccion.nombre) == func.lower(nombre_clean))
        .first()
    )
    if duplicada:
        raise HTTPException(status_code=400, detail="Ya existe una plantilla documental con ese nombre.")
    tipos = _normalizar_tipos_permitidos(payload.tipos_permitidos)
    nueva = PlantillaSeccion(
        nombre=nombre_clean,
        descripcion=(payload.descripcion or "").strip() or None,
        obligatoria=payload.obligatoria,
        orden=payload.orden,
        tipos_permitidos=tipos,
    )
    db.add(nueva)
    db.commit()
    db.refresh(nueva)
    return _serializar_plantilla(db, nueva)


@router.put("/plantillas/{plantilla_id}")
def actualizar_plantilla(
    plantilla_id: int,
    payload: PlantillaRequest,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    bloquear_escrituras_catalogo(db)
    plantilla = db.get(PlantillaSeccion, plantilla_id, populate_existing=True)
    if plantilla is None:
        raise HTTPException(status_code=404, detail="Ítem documental no encontrado.")
    nombre_clean = payload.nombre.strip()
    mismo_nombre = db.query(PlantillaSeccion).filter(
        func.lower(PlantillaSeccion.nombre) == func.lower(nombre_clean), PlantillaSeccion.id != plantilla_id,
    )
    semestre_item = plantilla.plantilla_semestre
    if semestre_item:
        mismo_nombre = mismo_nombre.join(PlantillaSemestre).filter(
            PlantillaSemestre.semestre_id == semestre_item.semestre_id,
        )
    else:
        mismo_nombre = mismo_nombre.filter(~PlantillaSeccion.plantilla_semestre.has())
    duplicada = mismo_nombre.first()
    if duplicada:
        raise HTTPException(status_code=400, detail="Ya existe otro ítem documental con ese nombre.")
    if plantilla.formato_oficial and not payload.obligatoria:
        raise HTTPException(
            status_code=400,
            detail="Los formatos oficiales vigentes deben mantenerse obligatorios.",
        )
    tipos = _normalizar_tipos_permitidos(payload.tipos_permitidos)
    tipos_actuales = _normalizar_tipos_permitidos(plantilla.tipos_permitidos or "pdf")
    en_uso = plantilla.id in ids_plantillas_en_uso(db, [plantilla.id])
    if plantilla.codigo_oficial:
        semestre_id = semestre_item.semestre_id if semestre_item else db.scalar(
            select(Semestre.id).where(Semestre.nombre == SEMESTRE_OFICIAL)
        )
        if semestre_id is not None:
            db.query(ConfiguracionCurso).filter_by(
                semestre_id=semestre_id,
            ).order_by(ConfiguracionCurso.curso_id).with_for_update().all()
        if semestre_id is not None and configuracion.semestre_bloqueado(db, semestre_id):
            raise HTTPException(status_code=409, detail="El semestre ya tiene documentos o entregas registradas.")
    if en_uso and semestre_item is None and (payload.obligatoria != plantilla.obligatoria or tipos != tipos_actuales):
        raise HTTPException(
            status_code=409,
            detail="No puede cambiar la obligatoriedad ni los formatos permitidos de un ítem documental que ya está en uso.",
        )
    plantilla.nombre = nombre_clean
    plantilla.descripcion = (payload.descripcion or "").strip() or None
    plantilla.obligatoria = payload.obligatoria
    plantilla.orden = payload.orden
    plantilla.tipos_permitidos = tipos
    db.commit()
    db.refresh(plantilla)
    return _serializar_plantilla(db, plantilla)


@router.get("/prorrogas")
def listar_prorrogas_admin(
    curso_id: int | None = Query(default=None, gt=0),
    semestre_id: int | None = Query(default=None, gt=0),
    carpeta_id: int | None = Query(default=None, gt=0),
    _: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    return prorrogas.listar_prorrogas(db, curso_id=curso_id, semestre_id=semestre_id, carpeta_id=carpeta_id)


@router.post("/prorrogas")
def otorgar_prorroga_admin(
    payload: CrearProrrogaAdminRequest,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    hito_id = payload.hito_id
    if hito_id is None:
        if payload.curso_id is None or payload.semestre_id is None or payload.hito_codigo is None:
            raise HTTPException(
                status_code=400,
                detail="Indique el hito o la combinación de curso, semestre y código de hito.",
            )
        hitos = db.query(HitoEntrega).filter_by(
            curso_id=payload.curso_id,
            semestre_id=payload.semestre_id,
            codigo=payload.hito_codigo,
        )
        hito = hitos.first()
        if hito is None:
            bloquear_escrituras_catalogo(db)
            configuracion.asegurar(db, payload.curso_id, payload.semestre_id)
            hito = hitos.first()
        if hito is None:
            raise HTTPException(status_code=404, detail="Hito de entrega no encontrado.")
        hito_id = hito.id

    prorroga = prorrogas.otorgar_prorroga(
        db,
        hito_id=hito_id,
        fecha_limite_nueva=payload.fecha_limite_nueva,
        motivo=payload.motivo,
        usuario=current_user,
        carpeta_id=payload.carpeta_id,
    )
    return prorrogas._serializar(prorroga)


class ConfigurarHitoRequest(BaseModel):
    codigo: Literal["inicio", "seguimiento", "cierre"]
    fecha_limite: AwareDatetime
    item_ids: list[int]


class ConfigurarCursoRequest(BaseModel):
    version: int = Field(ge=0)
    hitos: list[ConfigurarHitoRequest]


@router.get("/cursos/{curso_id}/semestres/{semestre_id}/configuracion")
def consultar_configuracion(curso_id: int, semestre_id: int,
                            current_user: Usuario = Depends(require_roles(["admin"])),
                            db: Session = Depends(get_db)):
    from app.configuracion import consultar
    return consultar(db, curso_id, semestre_id)


@router.get("/cursos/{curso_id}/semestres/{semestre_id}/migracion-catalogo")
def previsualizar_migracion_catalogo(curso_id: int, semestre_id: int,
                                    _: Usuario = Depends(require_roles(["admin"])),
                                    db: Session = Depends(get_db)):
    return migracion_catalogo.previsualizar(db, curso_id, semestre_id, settings.storage_path)


@router.post("/cursos/{curso_id}/semestres/{semestre_id}/migracion-catalogo")
def aplicar_migracion_catalogo(curso_id: int, semestre_id: int, payload: migracion_catalogo.AplicarMigracion,
                               usuario: Usuario = Depends(require_roles(["admin"])),
                               db: Session = Depends(get_db)):
    return migracion_catalogo.aplicar(db, curso_id, semestre_id, payload, usuario, settings.storage_path)


@router.get("/cursos/{curso_id}/semestres/{semestre_id}/migracion-catalogo/documentos/{documento_id}")
def descargar_evidencia_migracion(curso_id: int, semestre_id: int, documento_id: int,
                                  _: Usuario = Depends(require_roles(["admin"])),
                                  db: Session = Depends(get_db)):
    nombre, archivo = migracion_catalogo.archivo_para_revision(
        db, curso_id, semestre_id, documento_id, settings.storage_path,
    )
    return FileResponse(archivo, filename=nombre, media_type="application/octet-stream")


@router.put("/cursos/{curso_id}/semestres/{semestre_id}/configuracion")
def guardar_configuracion(curso_id: int, semestre_id: int, payload: ConfigurarCursoRequest,
                          current_user: Usuario = Depends(require_roles(["admin"])),
                          db: Session = Depends(get_db)):
    from app.configuracion import guardar
    return guardar(db, curso_id, semestre_id, payload, current_user)


class VistaReporte(reportes.FiltrosReporte):
    pagina: int = Field(default=1, ge=1)


@router.get("/reportes/opciones")
def opciones_reportes(
    _: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    return reportes.opciones(db)


@router.get("/reportes")
def consultar_reporte(
    filtros: Annotated[VistaReporte, Query()],
    _: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    por_pagina = 50
    inicio = (filtros.pagina - 1) * por_pagina
    reporte = reportes.generar(db, filtros, pagina=(inicio, por_pagina))
    return {
        "titulo": reporte.titulo, "columnas": reporte.columnas, "resumen": reporte.resumen,
        "filas": reporte.filas,
        "total": reporte.total, "pagina": filtros.pagina, "por_pagina": por_pagina,
    }


@router.get("/reportes/{formato}")
def descargar_reporte(
    formato: Literal["xlsx", "pdf"],
    filtros: Annotated[reportes.FiltrosReporte, Query()],
    _: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    if formato == "pdf" and filtros.tipo != "docente":
        raise HTTPException(status_code=400, detail="El PDF está disponible para el detalle por docente.")
    reporte = reportes.generar(db, filtros)
    if formato == "pdf":
        datos, mime = descargas_reportes.ficha_pdf(reporte), "application/pdf"
    else:
        datos = descargas_reportes.excel(reporte)
        mime = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    return Response(datos, media_type=mime, headers={
        "Content-Disposition": f'attachment; filename="reporte-{filtros.tipo}.{formato}"',
        "Cache-Control": "no-store",
    })
