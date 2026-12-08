"""Indicadores de presentación formal separados de la carga de documentos."""
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import func, select, tuple_
from sqlalchemy.orm import selectinload

from app.ciclo import hito_permitido_con_observacion, secciones_para_entrega
from app.configuracion import utc
from app.db.ciclo import CicloCarpeta, DetalleEntrega, Entrega, HitoEntrega, ProrrogaHito
from app.db.models import CarpetaSeccion
from app.prorrogas import resolver_plazos_carpeta


@dataclass(frozen=True)
class ResumenSeguimiento:
    estado: str = "borrador"
    cierre: datetime | None = None
    indicadores: dict | None = None
    requisitos_cierre: frozenset[int] | None = None
    entrega_pendiente: dict | None = None
    accion_principal: dict | None = None


def _accion_docente(carpeta, hitos, plazos, entregas, observada, detalles, ahora):
    aprobados = {entrega.hito_id for entrega in entregas if entrega.estado == "aprobada"}
    hito_observado_id = observada.hito_id if observada else None
    secciones = {seccion.id: seccion for seccion in carpeta.secciones}
    detalles_pendientes = sorted(
        (
            detalle for detalle in detalles
            if detalle.seccion_id in secciones and not any(
                doc.version > detalle.version for doc in secciones[detalle.seccion_id].documentos
            )
        ),
        key=lambda detalle: (secciones[detalle.seccion_id].plantilla.orden, detalle.seccion_id),
    )
    requiere_correccion = bool(detalles_pendientes)
    candidatos = sorted(
        (hito for hito in hitos if hito.id not in aprobados
         and hito_permitido_con_observacion(hito, hito_observado_id)),
        key=lambda hito: (hito.id != hito_observado_id, plazos[hito.id][0], hito.orden, hito.id),
    )
    for hito in candidatos:
        incluidas = secciones_para_entrega(carpeta, hito)
        corregir = hito.id == hito_observado_id and requiere_correccion
        if not incluidas and not corregir:
            continue
        faltan = sum(seccion.plantilla.obligatoria and not seccion.documentos for seccion in incluidas)
        tiene_documentos = any(seccion.documentos for seccion in incluidas)
        plazo, prorroga, _ = plazos[hito.id]
        tipo = "preparar" if faltan or not tiene_documentos else "presentar"
        return {
            "tipo": "observaciones" if corregir else tipo,
            "hito_id": hito.id,
            "hito": hito.nombre,
            "fecha_limite": plazo.isoformat(),
            "prorrogada": prorroga is not None,
            "vencida": plazo < ahora,
            "documentos_faltantes": faltan,
            "seccion_id": detalles_pendientes[0].seccion_id if corregir else None,
            "observaciones_pendientes": len(detalles_pendientes) if corregir else 0,
        }
    return None


def resumir_carpetas(db, carpetas, ahora, *, vista=None):
    if not carpetas:
        return {}
    carpetas_ids = [carpeta.id for carpeta in carpetas]
    carpetas_por_id = {carpeta.id: carpeta for carpeta in carpetas}
    ofertas = {
        carpeta.id: (carpeta.asignacion.curso_id, carpeta.asignacion.semestre_id)
        for carpeta in carpetas
    }
    estados = dict(db.execute(
        select(CicloCarpeta.carpeta_id, CicloCarpeta.estado).where(CicloCarpeta.carpeta_id.in_(carpetas_ids))
    ).all())

    hitos_por_oferta = defaultdict(list)
    hitos = db.scalars(select(HitoEntrega).where(
        tuple_(HitoEntrega.curso_id, HitoEntrega.semestre_id).in_(set(ofertas.values()))
    ).options(selectinload(HitoEntrega.requisitos))).all()
    for hito in hitos:
        hitos_por_oferta[hito.curso_id, hito.semestre_id].append(hito)
    entregas_por_carpeta = defaultdict(list)
    aprobadas_en = {}
    cierres_aprobados = {}
    pendientes = {}
    observadas = {}
    entregas = db.execute(
        select(
            Entrega.carpeta_id, Entrega.hito_id, Entrega.tardia, Entrega.estado,
            Entrega.dictaminada_en, HitoEntrega.codigo, Entrega.id,
            Entrega.numero, Entrega.enviada_en, HitoEntrega.nombre.label("hito"),
        )
        .outerjoin(HitoEntrega, Entrega.hito_id == HitoEntrega.id)
        .where(Entrega.carpeta_id.in_(carpetas_ids))
        .order_by(Entrega.dictaminada_en.desc(), Entrega.id.desc())
    )
    for entrega in entregas:
        entregas_por_carpeta[entrega.carpeta_id].append(entrega)
        if entrega.codigo == "cierre" and entrega.estado == "aprobada":
            aprobadas_en.setdefault(entrega.carpeta_id, entrega.dictaminada_en)
            cierres_aprobados.setdefault(entrega.carpeta_id, entrega.id)
        if entrega.estado == "pendiente":
            pendientes.setdefault(entrega.carpeta_id, entrega)
        if vista == "docente" and entrega.estado == "observada" and estados.get(entrega.carpeta_id) == "observada":
            anterior = observadas.get(entrega.carpeta_id)
            if anterior is None or anterior.id < entrega.id:
                observadas[entrega.carpeta_id] = entrega

    evaluaciones = {}
    if vista == "revision" and pendientes:
        evaluaciones = {
            fila.entrega_id: (fila.evaluados, fila.total)
            for fila in db.execute(
                select(
                    DetalleEntrega.entrega_id,
                    func.count().filter(DetalleEntrega.dictamen != "pendiente").label("evaluados"),
                    func.count().label("total"),
                ).where(DetalleEntrega.entrega_id.in_([entrega.id for entrega in pendientes.values()]))
                .group_by(DetalleEntrega.entrega_id)
            )
        }

    detalles_observados = defaultdict(list)
    if observadas:
        for detalle in db.execute(
            select(DetalleEntrega.entrega_id, DetalleEntrega.seccion_id, DetalleEntrega.version)
            .where(
                DetalleEntrega.entrega_id.in_([entrega.id for entrega in observadas.values()]),
                DetalleEntrega.dictamen == "observado",
            )
        ):
            detalles_observados[detalle.entrega_id].append(detalle)

    requisitos_aprobados = defaultdict(set)
    if cierres_aprobados:
        for entrega_id, plantilla_id in db.execute(
            select(DetalleEntrega.entrega_id, CarpetaSeccion.plantilla_id)
            .join(CarpetaSeccion, CarpetaSeccion.id == DetalleEntrega.seccion_id)
            .where(DetalleEntrega.entrega_id.in_(cierres_aprobados.values()))
        ):
            requisitos_aprobados[entrega_id].add(plantilla_id)

    prorrogas = defaultdict(list)
    if hitos:
        for prorroga in db.scalars(select(ProrrogaHito).where(
            ProrrogaHito.hito_id.in_([hito.id for hito in hitos]),
            ProrrogaHito.carpeta_id.is_(None) | ProrrogaHito.carpeta_id.in_(carpetas_ids),
        )):
            prorrogas[prorroga.hito_id, prorroga.carpeta_id].append(prorroga)

    resumenes = {}
    for carpeta_id, oferta in ofertas.items():
        estado = estados.get(carpeta_id, "borrador")
        entregas_carpeta = entregas_por_carpeta[carpeta_id]
        presentados = {entrega.hito_id for entrega in entregas_carpeta}
        hitos_carpeta = hitos_por_oferta[oferta]
        registros = [
            prorroga
            for hito in hitos_carpeta
            for alcance in (None, carpeta_id)
            for prorroga in prorrogas[hito.id, alcance]
        ]
        plazos = resolver_plazos_carpeta(hitos_carpeta, registros, aprobadas_en.get(carpeta_id))
        hito_cierre = next((hito for hito in hitos_carpeta if hito.codigo == "cierre"), None)
        cierre = plazos[hito_cierre.id][0] if hito_cierre else None
        requisitos_cierre = requisitos_aprobados.get(cierres_aprobados.get(carpeta_id))
        if requisitos_cierre is None and hito_cierre is not None:
            requisitos_cierre = {r.plantilla_id for r in hito_cierre.requisitos}
        pendiente = pendientes.get(carpeta_id)
        entrega_pendiente = None
        if vista == "revision" and pendiente:
            evaluados, total = evaluaciones.get(pendiente.id, (0, 0))
            enviada_en = utc(pendiente.enviada_en)
            entrega_pendiente = {
                "id": pendiente.id,
                "hito": pendiente.hito,
                "numero": pendiente.numero,
                "enviada_en": enviada_en.isoformat(),
                "dias_en_espera": max(0, (ahora - enviada_en).days),
                "documentos_evaluados": evaluados,
                "documentos_total": total,
            }

        accion = None
        if vista == "docente" and not pendiente and estado not in ("enviada", "reenviada", "aprobada"):
            observada = observadas.get(carpeta_id)
            accion = _accion_docente(
                carpetas_por_id[carpeta_id], hitos_carpeta, plazos, entregas_carpeta,
                observada, detalles_observados.get(observada.id, ()) if observada else (), ahora,
            )

        resumenes[carpeta_id] = ResumenSeguimiento(estado, cierre, {
            "entregas_presentadas": len(entregas_carpeta),
            "entregas_tardias": sum(entrega.tardia for entrega in entregas_carpeta),
            "hitos_vencidos_sin_presentacion": 0 if estado == "aprobada" else sum(
                hito.id not in presentados and plazos[hito.id][0] < ahora for hito in hitos_carpeta
            ),
            "pendiente_revision": pendiente is not None,
        }, frozenset(requisitos_cierre) if requisitos_cierre is not None else None, entrega_pendiente, accion)
    return resumenes


def filtrar(items, estado=None, q=None):
    if estado and estado != "todos":
        items = [i for i in items if i["metricas"]["estado_global"] == estado or i["estado_ciclo"] == estado]
    if q:
        texto = q.strip().casefold()
        items = [i for i in items if texto in " ".join((i["curso"]["codigo"], i["curso"]["nombre"], i["docente"]["nombre"], i["docente"]["email"])).casefold()]
    return items
