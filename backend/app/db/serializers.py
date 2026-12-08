from datetime import datetime, timezone

from sqlalchemy.orm import joinedload, object_session, selectinload

from app.catalogo import secciones_vigentes
from app.db.models import Asignacion, Carpeta, CarpetaSeccion, PlantillaSeccion, PlantillaSemestre
from app.seguimiento import ResumenSeguimiento, resumir_carpetas


def iso_utc(value):
    if value is None:
        return None
    aware = value.replace(tzinfo=timezone.utc) if value.tzinfo is None else value
    return aware.astimezone(timezone.utc).isoformat()


def serialize_carpeta_summary(carpeta: Carpeta) -> dict:
    db = object_session(carpeta)
    ahora = datetime.now(timezone.utc)
    seguimiento = resumir_carpetas(db, [carpeta], ahora)[carpeta.id] if db is not None else ResumenSeguimiento()
    return _serializar_resumen(carpeta, seguimiento, ahora)


def serialize_carpetas_summary(db, consulta, *, vista=None) -> list[dict]:
    carpetas = consulta.options(
        joinedload(Carpeta.asignacion).options(
            joinedload(Asignacion.docente), joinedload(Asignacion.curso), joinedload(Asignacion.semestre),
        ),
        selectinload(Carpeta.secciones).options(
            joinedload(CarpetaSeccion.plantilla).joinedload(PlantillaSeccion.formato_oficial),
            joinedload(CarpetaSeccion.plantilla).joinedload(PlantillaSeccion.plantilla_semestre).joinedload(PlantillaSemestre.base),
            selectinload(CarpetaSeccion.documentos),
        ),
    ).all()
    ahora = datetime.now(timezone.utc)
    seguimiento = resumir_carpetas(db, carpetas, ahora, vista=vista)
    resultados = []
    for carpeta in carpetas:
        resumen = seguimiento[carpeta.id]
        resultado = _serializar_resumen(carpeta, resumen, ahora)
        if vista == "revision":
            resultado["entrega_pendiente"] = resumen.entrega_pendiente
        if vista == "docente":
            resultado["accion_principal"] = resumen.accion_principal
        resultados.append(resultado)
    return resultados


def _serializar_resumen(carpeta: Carpeta, seguimiento: ResumenSeguimiento, ahora: datetime) -> dict:
    asignacion = carpeta.asignacion
    docente = asignacion.docente
    curso = asignacion.curso
    semestre = asignacion.semestre

    vigentes = secciones_vigentes(carpeta)
    obligatorias = [s for s in vigentes if s.plantilla.obligatoria and (
        not s.plantilla.codigo_oficial or seguimiento.requisitos_cierre is None
        or s.plantilla_id in seguimiento.requisitos_cierre
    )]
    total_obligatorias = len(obligatorias)

    # RF8: Avance porcentual de la carpeta (secciones obligatorias con documento entregado/aprobado)
    completadas = [
        s for s in obligatorias if len(s.documentos) > 0
    ]
    aprobadas = [s for s in obligatorias if s.estado == "aprobado"]
    observadas = [s for s in vigentes if s.estado == "observado"]
    entregadas = [s for s in vigentes if s.estado == "entregado"]
    pendientes = [s for s in vigentes if s.estado == "pendiente"]

    porcentaje_entrega = round((len(completadas) / total_obligatorias) * 100) if total_obligatorias else 0
    porcentaje_aprobacion = round((len(aprobadas) / total_obligatorias) * 100) if total_obligatorias else 0

    fecha_limite = semestre.fecha_limite
    if fecha_limite and fecha_limite.tzinfo is None:
        fecha_limite = fecha_limite.replace(tzinfo=timezone.utc)
    cierre = seguimiento.cierre
    if cierre is not None and (fecha_limite is None or cierre > fecha_limite):
        fecha_limite = cierre
    vencida = bool(fecha_limite and ahora > fecha_limite and porcentaje_entrega < 100)

    estado_ciclo = seguimiento.estado
    if estado_ciclo == "observada":
        estado_global = "observada"
    elif estado_ciclo == "aprobada":
        estado_global = "aprobada"
    elif estado_ciclo in ("enviada", "reenviada"):
        estado_global = "completa_en_revision"
    else:
        estado_global = "en_progreso"

    return {
        "id": carpeta.id,
        "seguimiento": seguimiento.indicadores,
        "estado_ciclo": estado_ciclo,
        "bloqueada": estado_ciclo in ("enviada", "reenviada", "aprobada"),
        "asignacion_id": asignacion.id,
        "seccion": asignacion.seccion,
        "fecha_actualizacion": iso_utc(carpeta.ultima_actualizacion),
        "docente": {
            "id": docente.id,
            "nombre": docente.nombre,
            "email": docente.email,
            "escuela": docente.escuela,
            "categoria": docente.categoria,
        },
        "curso": {
            "id": curso.id,
            "codigo": curso.codigo,
            "nombre": curso.nombre,
            "escuela": curso.escuela,
            "ciclo": curso.ciclo,
        },
        "semestre": {
            "id": semestre.id,
            "nombre": semestre.nombre,
            "inicio": semestre.inicio.isoformat(),
            "fin": semestre.fin.isoformat(),
            "fecha_limite": iso_utc(semestre.fecha_limite),
            "activo": semestre.activo,
        },
        "metricas": {
            "total_secciones": len(vigentes),
            "total_obligatorias": total_obligatorias,
            "completadas_obligatorias": len(completadas),
            "aprobadas": len(aprobadas),
            "entregadas": len(entregadas),
            "observadas": len(observadas),
            "pendientes": len(pendientes),
            "porcentaje_avance": porcentaje_entrega,
            "porcentaje_aprobacion": porcentaje_aprobacion,
            "vencida": vencida,
            "estado_global": estado_global,
        },
    }


def serialize_carpeta_detail(carpeta: Carpeta, *, incluir_evaluaciones_pendientes: bool = False) -> dict:
    from app.ciclo import consultar

    summary = serialize_carpeta_summary(carpeta)
    summary["ciclo"] = consultar(
        object_session(carpeta),
        carpeta,
        incluir_evaluaciones_pendientes=incluir_evaluaciones_pendientes,
    )
    vigentes = {s.id for s in secciones_vigentes(carpeta)}
    secciones_ordenadas = sorted(carpeta.secciones, key=lambda s: (s.id not in vigentes, s.plantilla.orden))

    secciones_data = []
    for sec in secciones_ordenadas:
        docs_data = [
            {
                "id": d.id,
                "nombre": d.nombre,
                "tamano_mb": d.tamano_mb,
                "version": d.version,
                "subido_por": d.autor.nombre if d.autor else "Docente",
                "fecha": iso_utc(d.fecha),
            }
            for d in sec.documentos
        ]
        obs_data = [
            {
                "id": o.id,
                "texto": o.texto,
                "resuelta": o.resuelta,
                "revisor_nombre": o.revisor.nombre if o.revisor else "Revisor",
                "fecha": iso_utc(o.fecha),
            }
            for o in sec.observaciones
        ]
        secciones_data.append(
            {
                "id": sec.id,
                "estado": sec.estado,
                "historica": sec.id not in vigentes,
                "plantilla": {
                    "id": sec.plantilla.id,
                    "formato_base_id": sec.plantilla.plantilla_semestre.base.plantilla_id if sec.plantilla.plantilla_semestre else sec.plantilla.id,
                    "orden": sec.plantilla.orden,
                    "nombre": sec.plantilla.nombre,
                    "descripcion": sec.plantilla.descripcion,
                    "obligatoria": sec.plantilla.obligatoria,
                    "tipos_permitidos": sec.plantilla.tipos_permitidos,
                },
                "documentos": docs_data,
                "observaciones": obs_data,
            }
        )

    historial_data = [
        {
            "id": h.id,
            "accion": h.accion,
            "detalle": h.detalle,
            "usuario_nombre": h.usuario.nombre if h.usuario else "Sistema",
            "usuario_rol": h.usuario.rol if h.usuario else "sistema",
            "fecha": iso_utc(h.fecha),
        }
        for h in carpeta.historial
    ]

    summary["secciones"] = secciones_data
    summary["historial"] = historial_data
    return summary
