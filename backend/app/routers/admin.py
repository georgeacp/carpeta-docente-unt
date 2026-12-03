from typing import Annotated, Literal
from datetime import date, datetime, timezone
import unicodedata
from fastapi import APIRouter, Depends, HTTPException, Query, Response
from pydantic import AwareDatetime, BaseModel, ConfigDict, Field, StringConstraints, model_validator
from zoneinfo import ZoneInfo
from sqlalchemy.orm import Session

from app import descargas_reportes, reportes
from app.catalogo import bloquear_escrituras_catalogo
from app.ciclo import inicializar_carpeta
from app.core.config import DEMO_PASSWORD, settings
from app.core.security import get_password_hash, require_roles
from app.db.database import get_db
from app.db.models import (
    Asignacion,
    Carpeta,
    Curso,
    PlantillaSeccion,
    Semestre,
    Usuario,
)
from app.db.seed import crear_carpeta_para_asignacion
from app.db.serializers import serialize_carpeta_summary

router = APIRouter(prefix="/api/admin", tags=["Administración Académica"])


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
    fin: date
    fecha_limite: AwareDatetime
    activo: bool = True

    @model_validator(mode="after")
    def validar_fechas(self):
        if self.inicio > self.fin:
            raise ValueError("La fecha de inicio no puede ser posterior al término.")
        if self.fecha_limite.astimezone(ZoneInfo("America/Lima")).date() < self.fin:
            raise ValueError("La fecha límite no puede ser anterior al término en hora de Perú.")
        self.fecha_limite = self.fecha_limite.astimezone(timezone.utc)
        return self


class CrearCursoRequest(SolicitudAdmin):
    codigo: str = Field(min_length=1, max_length=30)
    nombre: str = Field(min_length=1, max_length=180)
    escuela: str = "Ingeniería de Sistemas"
    ciclo: int = 6


class CrearUsuarioRequest(SolicitudAdmin):
    nombre: str = Field(min_length=1, max_length=150)
    email: str = Field(max_length=150, pattern=r"^[^\s@]+@[^\s@]+\.[^\s@]+$")
    password: Annotated[str, StringConstraints(strip_whitespace=False)] = ""
    rol: Literal["docente", "revisor", "admin"] = "docente"
    escuela: str = "Ingeniería de Sistemas"
    categoria: str = "Docente Ordinario"


class CrearAsignacionRequest(SolicitudAdmin):
    docente_id: int
    curso_id: int
    semestre_id: int
    seccion: str = "A"


@router.get("/catalogo")
def obtener_catalogo_completo(
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    semestres = db.query(Semestre).order_by(Semestre.id.desc()).all()
    cursos = db.query(Curso).order_by(Curso.ciclo.asc(), Curso.codigo.asc()).all()
    usuarios = db.query(Usuario).order_by(Usuario.rol.asc(), Usuario.nombre.asc()).all()
    plantillas = db.query(PlantillaSeccion).order_by(PlantillaSeccion.orden.asc()).all()
    carpetas = db.query(Carpeta).all()

    return {
        "demo_enabled": settings.demo_enabled,
        "semestres": [
            {
                "id": s.id,
                "nombre": s.nombre,
                "inicio": s.inicio.isoformat(),
                "fin": s.fin.isoformat(),
                "fecha_limite": s.fecha_limite.replace(tzinfo=timezone.utc).isoformat(),
                "activo": s.activo,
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
            }
            for p in plantillas
        ],
        "asignaciones": [serialize_carpeta_summary(c) for c in carpetas],
    }


@router.post("/semestres")
def crear_semestre(
    payload: CrearSemestreRequest,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    existente = db.query(Semestre).filter(Semestre.nombre == payload.nombre.strip()).first()
    if existente:
        raise HTTPException(status_code=400, detail="Ya existe un semestre con ese nombre.")

    if payload.activo:
        for s in db.query(Semestre).all():
            s.activo = False

    nuevo = Semestre(
        nombre=payload.nombre.strip(),
        inicio=payload.inicio,
        fin=payload.fin,
        fecha_limite=payload.fecha_limite,
        activo=payload.activo,
    )
    db.add(nuevo)
    db.commit()
    db.refresh(nuevo)
    return {"id": nuevo.id, "nombre": nuevo.nombre, "activo": nuevo.activo}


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
    return {"id": nuevo.id, "codigo": nuevo.codigo, "nombre": nuevo.nombre}


@router.post("/usuarios")
def crear_usuario(
    payload: CrearUsuarioRequest,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    email_clean = payload.email.strip().lower()
    if db.query(Usuario).filter(Usuario.email == email_clean).first():
        raise HTTPException(status_code=400, detail="El correo institucional ya se encuentra registrado.")

    password = payload.password or (DEMO_PASSWORD if settings.demo_enabled else "")
    if not settings.demo_enabled and (len(password) < 12 or password.strip() in {"", DEMO_PASSWORD}):
        raise HTTPException(
            status_code=400,
            detail="Indique una contraseña de al menos 12 caracteres que no sea la de demostración.",
        )
    if len(password.encode("utf-8")) > 72:
        raise HTTPException(status_code=400, detail="La contraseña supera el tamaño permitido.")
    nuevo = Usuario(
        nombre=payload.nombre.strip(),
        email=email_clean,
        password_hash=get_password_hash(password),
        rol=payload.rol,
        escuela=payload.escuela,
        categoria=payload.categoria,
        activo=True,
    )
    db.add(nuevo)
    db.commit()
    db.refresh(nuevo)
    return {"id": nuevo.id, "nombre": nuevo.nombre, "email": nuevo.email, "rol": nuevo.rol}


@router.post("/asignaciones")
def crear_asignacion_con_carpeta(
    payload: CrearAsignacionRequest,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    docente = db.get(Usuario, payload.docente_id)
    curso = db.get(Curso, payload.curso_id)
    semestre = db.get(Semestre, payload.semestre_id)
    if docente is None or curso is None or semestre is None:
        raise HTTPException(status_code=404, detail="Docente, curso o semestre no encontrado.")
    if not docente.activo or docente.rol not in ("docente", "revisor"):
        raise HTTPException(status_code=400, detail="Seleccione un docente o Director activo.")
    if docente.escuela != curso.escuela:
        raise HTTPException(status_code=400, detail="El docente debe pertenecer a la escuela del curso.")
    if not payload.seccion.strip():
        raise HTTPException(status_code=400, detail="Indique la sección.")
    try:
        bloquear_escrituras_catalogo(db)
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
