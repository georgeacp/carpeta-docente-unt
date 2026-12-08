"""Migración explícita, por curso, de requisitos anteriores al catálogo oficial."""

from datetime import datetime, timezone
from hashlib import sha256
import json
from pathlib import Path

from pydantic import BaseModel, Field, PositiveInt
from sqlalchemy import select
from sqlalchemy.exc import IntegrityError, OperationalError
from sqlalchemy.orm import selectinload
from sqlalchemy.orm.exc import StaleDataError

from app import configuracion
from app.catalogo import EQUIVALENTES, FORMATOS_INICIO, SEMESTRE_OFICIAL, bloquear_escrituras_catalogo, plantillas_oficiales
from app.ciclo import ErrorCiclo
from app.db.ciclo import CambioConfiguracion, CicloCarpeta, ConfiguracionCurso, Entrega, HitoEntrega, MigracionCatalogo, RequisitoHito
from app.db.models import Asignacion, Carpeta, CarpetaSeccion, Documento, HistorialAccion, utc_now


class Correspondencia(BaseModel):
    documento_id: PositiveInt
    plantilla_id: PositiveInt


class AplicarMigracion(BaseModel):
    token: str = Field(pattern=r"^[0-9a-f]{64}$")
    correspondencias: list[Correspondencia] = Field(default_factory=list)


def _huella(valor):
    return sha256(json.dumps(valor, sort_keys=True, ensure_ascii=False).encode("utf-8")).hexdigest()


def _archivo_disponible(doc, raiz):
    try:
        archivo = (raiz / doc.ruta).resolve()
        return archivo.is_relative_to(raiz) and archivo.is_file() and archivo.stat().st_size > 0
    except OSError:
        return False


def _carpetas(db, curso_id, semestre_id):
    return db.scalars(
        select(Carpeta).join(Asignacion).where(
            Asignacion.curso_id == curso_id, Asignacion.semestre_id == semestre_id,
        ).options(
            selectinload(Carpeta.asignacion),
            selectinload(Carpeta.secciones).options(
                selectinload(CarpetaSeccion.plantilla),
                selectinload(CarpetaSeccion.documentos),
            ),
        ).order_by(Carpeta.id)
    ).all()


def _estado(db, curso_id, semestre_id, storage):
    _, semestre = configuracion.referencias(db, curso_id, semestre_id)
    if semestre.nombre != SEMESTRE_OFICIAL:
        raise ErrorCiclo("La migración del catálogo anterior corresponde al semestre 2026-II.", 400)
    plantillas = plantillas_oficiales(db, semestre)
    ids_oficiales = {p.id for p in plantillas}
    por_codigo = {p.codigo_oficial: p.id for p in plantillas}
    carpetas = _carpetas(db, curso_id, semestre_id)
    ids = [c.id for c in carpetas]
    controles = {c.carpeta_id: c for c in db.scalars(
        select(CicloCarpeta).where(CicloCarpeta.carpeta_id.in_(ids))
    )}
    entregas = db.scalars(
        select(Entrega).where(Entrega.carpeta_id.in_(ids)).order_by(Entrega.id)
    ).all()
    en_revision = {e.carpeta_id for e in entregas if e.estado == "pendiente"}
    abiertas = [c for c in carpetas if c.id in controles and controles[c.id].estado != "aprobada"]
    abiertos_ids = {c.id for c in abiertas}
    hitos = db.scalars(
        select(HitoEntrega).where(HitoEntrega.curso_id == curso_id, HitoEntrega.semestre_id == semestre_id)
        .options(selectinload(HitoEntrega.requisitos)).order_by(HitoEntrega.orden)
    ).all()
    # Los requisitos se comparten con futuras carpetas; las aprobaciones conservan sus detalles.
    hitos_anteriores = [
        h for h in hitos if any(r.plantilla_id not in ids_oficiales for r in h.requisitos)
    ]
    aplicada = db.get(MigracionCatalogo, (curso_id, semestre_id))
    raiz = Path(storage).resolve()
    carpetas_data = []
    documentos = {}
    for carpeta in carpetas:
        control = controles.get(carpeta.id)
        secciones_con_archivo = {s.plantilla_id for s in carpeta.secciones if s.documentos}
        opciones = []
        if carpeta.id in abiertos_ids:
            for seccion in carpeta.secciones:
                if not _es_plantilla_anterior(seccion.plantilla):
                    continue
                sugerencia = por_codigo.get(EQUIVALENTES.get(seccion.plantilla.nombre))
                for doc in seccion.documentos:
                    extension = Path(doc.nombre).suffix.lower().lstrip(".")
                    disponible = _archivo_disponible(doc, raiz)
                    destinos = [
                        p.id for p in plantillas
                        if p.id not in secciones_con_archivo
                        and extension in (p.tipos_permitidos or "").split(",")
                        and extension in {"pdf", "docx", "xlsx"}
                    ] if disponible else []
                    documentos[doc.id] = (carpeta.id, doc, destinos)
                    opciones.append({
                        "id": doc.id,
                        "nombre": doc.nombre,
                        "version": doc.version,
                        "item_anterior": seccion.plantilla.nombre,
                        "disponible": disponible,
                        "destinos": destinos,
                        "sugerencia": sugerencia if sugerencia in destinos else None,
                    })
        carpetas_data.append({
            "id": carpeta.id,
            "seccion": carpeta.asignacion.seccion,
            "estado": control.estado if control else "sin_ciclo",
            "pendientes": sorted(ids_oficiales - secciones_con_archivo) if carpeta.id in abiertos_ids else [],
            "documentos": opciones,
        })
    motivo = None
    if aplicada:
        motivo = "El curso ya fue migrado."
    elif any(c.id not in controles for c in carpetas):
        motivo = "Hay carpetas cuyo ciclo aún no se ha inicializado."
    elif any(c.id in en_revision or controles[c.id].estado in ("enviada", "reenviada", "observada") for c in abiertas):
        motivo = "Termine las revisiones y subsanaciones de todas las secciones antes de migrar."
    elif not plantillas or not hitos_anteriores:
        motivo = "El curso no tiene hitos con requisitos del catálogo anterior."
    vista = {
        "aplicada": bool(aplicada),
        "puede_aplicar": motivo is None,
        "motivo": motivo,
        "items": [{"id": p.id, "nombre": p.nombre} for p in plantillas],
        "hitos": [{"id": h.id, "nombre": h.nombre} for h in hitos_anteriores],
        "carpetas": carpetas_data,
    }
    control_curso = db.get(ConfiguracionCurso, (curso_id, semestre_id))
    vista["token"] = _huella({
        "vista": vista,
        "curso": [curso_id, semestre_id, control_curso.version if control_curso else None],
        "ciclos": [(i, c.version) for i, c in sorted(controles.items())],
        "hitos": [(h.id, sorted(r.plantilla_id for r in h.requisitos)) for h in hitos],
    })
    return vista, plantillas, abiertas, hitos_anteriores, documentos


def previsualizar(db, curso_id, semestre_id, storage):
    return _estado(db, curso_id, semestre_id, storage)[0]


def _es_plantilla_anterior(plantilla):
    return not plantilla.codigo_oficial


def archivo_para_revision(db, curso_id, semestre_id, documento_id, storage):
    _, semestre = configuracion.referencias(db, curso_id, semestre_id)
    doc = db.scalar(select(Documento).join(CarpetaSeccion).join(Carpeta).join(Asignacion).where(
        Documento.id == documento_id, Asignacion.curso_id == curso_id, Asignacion.semestre_id == semestre_id,
    ))
    raiz = Path(storage).resolve()
    if (semestre.nombre != SEMESTRE_OFICIAL or doc is None
            or not _es_plantilla_anterior(doc.carpeta_seccion.plantilla) or not _archivo_disponible(doc, raiz)):
        raise ErrorCiclo("La evidencia anterior no está disponible para este curso.", 404)
    return doc.nombre, (raiz / doc.ruta).resolve()


def aplicar(db, curso_id, semestre_id, payload, usuario, storage):
    pares = sorted((p.documento_id, p.plantilla_id) for p in payload.correspondencias)
    solicitud = _huella([payload.token, pares])
    oferta = (curso_id, semestre_id)
    try:
        bloquear_escrituras_catalogo(db)
        aplicada = db.get(MigracionCatalogo, oferta)
        if aplicada:
            if aplicada.solicitud != solicitud:
                raise ErrorCiclo("El curso ya fue migrado.")
            return {"ok": True, "cambio_id": aplicada.cambio_id}
        # La carga de archivos bloquea primero el ciclo y luego la configuración.
        ids = [c.id for c in _carpetas(db, *oferta)]
        db.scalars(select(CicloCarpeta).where(CicloCarpeta.carpeta_id.in_(ids))
                   .order_by(CicloCarpeta.carpeta_id).with_for_update()).all()
        control = db.get(ConfiguracionCurso, oferta, with_for_update=True)
        db.expire_all()
        vista, plantillas, carpetas, hitos, candidatos = _estado(db, *oferta, storage)
        if not vista["puede_aplicar"]:
            raise ErrorCiclo(vista["motivo"])
        if vista["token"] != payload.token:
            raise ErrorCiclo("El curso cambió. Actualice la vista previa antes de migrar.")
        asignadas = {}
        documentos_reutilizados = set()
        for documento_id, plantilla_id in pares:
            candidato = candidatos.get(documento_id)
            if candidato is None or plantilla_id not in candidato[2]:
                raise ErrorCiclo("Hay una correspondencia con un archivo o ítem no disponible.", 400)
            carpeta_id, doc, _ = candidato
            destino = (carpeta_id, plantilla_id)
            if destino in asignadas or documento_id in documentos_reutilizados:
                raise ErrorCiclo("Seleccione una sola versión por ítem y un solo destino por archivo.", 400)
            asignadas[destino] = doc
            documentos_reutilizados.add(documento_id)

        anterior = configuracion.consultar(db, *oferta)
        ahora = utc_now()
        registro = []
        for carpeta in carpetas:
            secciones = {s.plantilla_id: s for s in carpeta.secciones}
            for plantilla in plantillas:
                seccion = secciones.get(plantilla.id)
                if seccion is None:
                    seccion = CarpetaSeccion(carpeta=carpeta, plantilla=plantilla, estado="pendiente")
                    db.add(seccion)
                origen = asignadas.get((carpeta.id, plantilla.id))
                if origen is not None:
                    seccion.documentos.append(Documento(
                        nombre=origen.nombre, ruta=origen.ruta, tamano_mb=origen.tamano_mb,
                        version=1, subido_por=origen.subido_por, fecha=origen.fecha,
                    ))
                    seccion.estado = "entregado"
                    registro.append({"carpeta_id": carpeta.id, "plantilla_id": plantilla.id,
                                     "documento_origen_id": origen.id, "version_origen": origen.version})
            carpeta.ultima_actualizacion = ahora
            db.add(HistorialAccion(carpeta_id=carpeta.id, usuario_id=usuario.id, fecha=ahora,
                                   accion="CATALOGO_MIGRADO", detalle="Se actualizaron los requisitos de los hitos del curso."))
        for hito in hitos:
            ids_hito = {p.id for p in plantillas if hito.codigo != "inicio" or p.codigo_oficial in FORMATOS_INICIO}
            actuales = {r.plantilla_id: r for r in hito.requisitos}
            for plantilla_id, requisito in actuales.items():
                if plantilla_id not in ids_hito:
                    db.delete(requisito)
            for plantilla_id in ids_hito - actuales.keys():
                db.add(RequisitoHito(hito_id=hito.id, plantilla_id=plantilla_id))
            db.expire(hito, ["requisitos"])
        if control is None:
            control = ConfiguracionCurso(curso_id=curso_id, semestre_id=semestre_id, bloqueada=True)
            db.add(control)
        else:
            control.version += 1
        db.flush()
        nueva = configuracion.consultar(db, *oferta)
        nueva["migracion"] = registro
        cambio = CambioConfiguracion(
            curso_id=curso_id, semestre_id=semestre_id, usuario_id=usuario.id, fecha=datetime.now(timezone.utc),
            anterior=json.dumps(anterior, ensure_ascii=False), nueva=json.dumps(nueva, ensure_ascii=False),
        )
        db.add(cambio)
        db.flush()
        db.add(MigracionCatalogo(curso_id=curso_id, semestre_id=semestre_id, solicitud=solicitud, cambio_id=cambio.id))
        db.commit()
        return {"ok": True, "cambio_id": cambio.id}
    except (IntegrityError, OperationalError, StaleDataError) as error:
        db.rollback()
        raise ErrorCiclo("No se pudo aplicar la migración. Actualice la vista previa e inténtelo nuevamente.") from error
    except Exception:
        db.rollback()
        raise
