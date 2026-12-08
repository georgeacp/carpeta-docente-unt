"""Configuración compartida por curso y semestre; se congela al cargar evidencia."""
import json
from collections import defaultdict
from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import or_, select, tuple_
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm.exc import StaleDataError

from app.catalogo import FORMATOS_INICIO, plantillas_para_curso
from app.db.ciclo import CambioConfiguracion, ConfiguracionCurso, Entrega, HitoEntrega, RequisitoHito
from app.db.models import Asignacion, Carpeta, CarpetaSeccion, Curso, Documento, Semestre

HITOS = (("inicio", "Inicio", 1), ("seguimiento", "Seguimiento", 2), ("cierre", "Cierre integral", 3))


def utc(value):
    return value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value.astimezone(timezone.utc)


def referencias(db, curso_id, semestre_id):
    from app.ciclo import ErrorCiclo
    curso, semestre = db.get(Curso, curso_id), db.get(Semestre, semestre_id)
    if curso is None or semestre is None:
        raise ErrorCiclo("Curso o semestre no encontrado.", 404)
    return curso, semestre


def predeterminados(db, curso_id, semestre):
    plantillas = plantillas_para_curso(db, curso_id, semestre)
    resultado = []
    duracion = max(0, (semestre.fin - semestre.inicio).days)
    for codigo, nombre, orden in HITOS:
        dias = min(14, duracion // 2) if codigo == "inicio" else duracion // 2
        fecha = datetime.combine(semestre.inicio + timedelta(days=dias), time(23, 59, 59), ZoneInfo("America/Lima"))
        if codigo == "cierre":
            fecha = utc(semestre.fecha_limite)
        items = []
        for plantilla in plantillas:
            if plantilla.codigo_oficial:
                if codigo != "inicio" or plantilla.codigo_oficial in FORMATOS_INICIO:
                    items.append(plantilla.id)
                continue
            titulo = plantilla.nombre.lower()
            if codigo == "inicio" and not any(p in titulo for p in ("sílabo", "silabo", "plan de sesiones", "socializ", "delegad", "entrada", "carga horaria")):
                continue
            if codigo == "seguimiento" and any(p in titulo for p in ("informe final", "actas firmadas", "cierre")):
                continue
            items.append(plantilla.id)
        if not items and plantillas:
            items = [plantillas[0].id]
        resultado.append({"codigo": codigo, "nombre": nombre, "orden": orden, "fecha_limite": utc(fecha).isoformat(), "item_ids": items})
    return resultado


def _ofertas_con_evidencia(db, ofertas):
    if not ofertas:
        return set()
    documentos = (
        select(Documento.id).select_from(Documento).join(CarpetaSeccion)
        .where(CarpetaSeccion.carpeta_id == Carpeta.id).correlate(Carpeta).exists()
    )
    entregas = select(Entrega.id).where(Entrega.carpeta_id == Carpeta.id).correlate(Carpeta).exists()
    return {
        (curso_id, semestre_id)
        for curso_id, semestre_id in db.execute(
            select(Asignacion.curso_id, Asignacion.semestre_id).join(Carpeta)
            .where(tuple_(Asignacion.curso_id, Asignacion.semestre_id).in_(ofertas), or_(documentos, entregas))
            .distinct()
        )
    }


def tiene_evidencia(db, curso_id, semestre_id):
    return bool(_ofertas_con_evidencia(db, [(curso_id, semestre_id)]))


def semestre_bloqueado(db, semestre_id):
    carpetas = db.query(Carpeta.id).join(Asignacion).filter(Asignacion.semestre_id == semestre_id)
    documentos = db.query(Documento.id).join(CarpetaSeccion).filter(CarpetaSeccion.carpeta_id.in_(carpetas))
    return (
        db.query(ConfiguracionCurso.curso_id).filter_by(semestre_id=semestre_id, bloqueada=True).first() is not None
        or documentos.first() is not None
        or db.query(Entrega.id).filter(Entrega.carpeta_id.in_(carpetas)).first() is not None
    )


def asegurar_ofertas(db, semestres_por_oferta):
    """Completa las configuraciones e hitos que falten en la transacción del llamador."""
    if not semestres_por_oferta:
        return {}
    ofertas = list(semestres_por_oferta)
    controles = {
        (control.curso_id, control.semestre_id): control
        for control in db.scalars(select(ConfiguracionCurso).where(
            tuple_(ConfiguracionCurso.curso_id, ConfiguracionCurso.semestre_id).in_(ofertas)
        ))
    }
    codigos_existentes = defaultdict(set)
    for curso_id, semestre_id, codigo in db.execute(
        select(HitoEntrega.curso_id, HitoEntrega.semestre_id, HitoEntrega.codigo)
        .where(tuple_(HitoEntrega.curso_id, HitoEntrega.semestre_id).in_(ofertas))
    ):
        codigos_existentes[curso_id, semestre_id].add(codigo)

    ofertas_abiertas = [oferta for oferta in ofertas if oferta not in controles or not controles[oferta].bloqueada]
    ofertas_con_evidencia = _ofertas_con_evidencia(db, ofertas_abiertas)
    codigos_hitos = {codigo for codigo, _, _ in HITOS}
    for oferta, semestre in semestres_por_oferta.items():
        curso_id, semestre_id = oferta
        control = controles.get(oferta)
        if control is None:
            control = ConfiguracionCurso(curso_id=curso_id, semestre_id=semestre_id, bloqueada=oferta in ofertas_con_evidencia)
            controles[oferta] = control
            db.add(control)
        elif oferta in ofertas_con_evidencia:
            control.bloqueada = True

        faltantes = codigos_hitos - codigos_existentes[oferta]
        if faltantes:
            for dato in predeterminados(db, curso_id, semestre):
                if dato["codigo"] not in faltantes:
                    continue
                db.add(HitoEntrega(
                    curso_id=curso_id, semestre_id=semestre_id, codigo=dato["codigo"], nombre=dato["nombre"],
                    orden=dato["orden"], fecha_limite=datetime.fromisoformat(dato["fecha_limite"]),
                    requisitos=[RequisitoHito(plantilla_id=item) for item in dato["item_ids"]],
                ))
    db.flush()
    return controles


def asegurar(db, curso_id, semestre_id):
    """Solo desde transacciones de escritura o inicialización; nunca desde GET."""
    _, semestre = referencias(db, curso_id, semestre_id)
    oferta = (curso_id, semestre_id)
    return asegurar_ofertas(db, {oferta: semestre})[oferta]


def consultar(db, curso_id, semestre_id):
    _, semestre = referencias(db, curso_id, semestre_id)
    control = db.get(ConfiguracionCurso, (curso_id, semestre_id))
    hitos = db.query(HitoEntrega).filter_by(curso_id=curso_id, semestre_id=semestre_id).order_by(HitoEntrega.orden).all()
    datos = (
        [
            {
                "id": h.id,
                "codigo": h.codigo,
                "nombre": h.nombre,
                "fecha_limite": utc(h.fecha_limite).isoformat(),
                "item_ids": [r.plantilla_id for r in h.requisitos],
            }
            for h in hitos
        ]
        if hitos
        else predeterminados(db, curso_id, semestre)
    )
    bloqueada = bool(control and control.bloqueada) or tiene_evidencia(db, curso_id, semestre_id)
    vigentes = [p.id for p in plantillas_para_curso(db, curso_id, semestre)]
    return {"curso_id": curso_id, "semestre_id": semestre_id, "version": control.version if control else 0, "bloqueada": bloqueada, "motivo_bloqueo": "Ya existen documentos o entregas en este curso y semestre." if bloqueada else None, "hitos": datos, "plantilla_ids": vigentes}


def guardar(db, curso_id, semestre_id, payload, usuario):
    from app.ciclo import ErrorCiclo
    try:
        _, semestre = referencias(db, curso_id, semestre_id)
        control = db.query(ConfiguracionCurso).filter_by(curso_id=curso_id, semestre_id=semestre_id).with_for_update().one_or_none()
        anterior = consultar(db, curso_id, semestre_id)
        if anterior["bloqueada"]:
            raise ErrorCiclo(anterior["motivo_bloqueo"])
        if payload.version != (control.version if control else 0):
            raise ErrorCiclo("La configuración cambió. Actualice antes de guardar.")
        datos = {h.codigo: h for h in payload.hitos}
        if len(payload.hitos) != 3 or set(datos) != {c for c, _, _ in HITOS}:
            raise ErrorCiclo("Configure exactamente inicio, seguimiento y cierre.", 400)
        plantillas = {p.id: p for p in plantillas_para_curso(db, curso_id, semestre)}
        requisitos_existentes = {i for h in anterior["hitos"] for i in h["item_ids"]}
        permitidos = plantillas.keys() | requisitos_existentes
        anterior_fecha = datetime.combine(semestre.inicio, time.min, ZoneInfo("America/Lima"))
        for codigo, _, _ in HITOS:
            hito = datos[codigo]
            if not hito.item_ids or len(hito.item_ids) != len(set(hito.item_ids)) or not set(hito.item_ids) <= permitidos:
                raise ErrorCiclo("Seleccione requisitos existentes y sin duplicados para cada hito.", 400)
            if hito.fecha_limite < anterior_fecha:
                raise ErrorCiclo("Las fechas deben estar ordenadas desde el inicio del semestre.", 400)
            anterior_fecha = hito.fecha_limite
        obligatorios = {p.id for p in plantillas.values() if p.obligatoria and not p.codigo_oficial}
        if not obligatorios <= set(datos["cierre"].item_ids):
            raise ErrorCiclo("El cierre debe incluir todos los ítems obligatorios.", 400)
        if control is None:
            control = asegurar(db, curso_id, semestre_id)
        else:
            control.version += 1
            db.flush()
        for hito in db.query(HitoEntrega).filter_by(curso_id=curso_id, semestre_id=semestre_id).all():
            nuevo = datos[hito.codigo]
            hito.fecha_limite = nuevo.fecha_limite.astimezone(timezone.utc)
            db.query(RequisitoHito).filter_by(hito_id=hito.id).delete(synchronize_session=False)
            for item in nuevo.item_ids:
                db.add(RequisitoHito(hito_id=hito.id, plantilla_id=item))
            db.expire(hito, ["requisitos"])
        db.flush()
        nueva = consultar(db, curso_id, semestre_id)
        db.add(CambioConfiguracion(curso_id=curso_id, semestre_id=semestre_id, usuario_id=usuario.id, fecha=datetime.now(timezone.utc), anterior=json.dumps(anterior, ensure_ascii=False), nueva=json.dumps(nueva, ensure_ascii=False)))
        db.commit()
        return nueva
    except (IntegrityError, OperationalError, StaleDataError) as error:
        db.rollback()
        raise ErrorCiclo("La configuración cambió durante la operación. Actualice e inténtelo nuevamente.") from error
    except Exception:
        db.rollback()
        raise


def bloquear_por_carga(db, carpeta):
    asignacion = carpeta.asignacion
    control = db.query(ConfiguracionCurso).filter_by(curso_id=asignacion.curso_id, semestre_id=asignacion.semestre_id).with_for_update().one()
    control.version += 1
    control.bloqueada = True
    db.flush()
