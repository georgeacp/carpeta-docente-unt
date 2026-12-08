"""Indicadores de presentación formal separados de la carga de documentos."""
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime

from sqlalchemy import select, tuple_
from sqlalchemy.orm import selectinload

from app.db.ciclo import CicloCarpeta, DetalleEntrega, Entrega, HitoEntrega, ProrrogaHito
from app.db.models import CarpetaSeccion
from app.prorrogas import resolver_plazos_carpeta


@dataclass(frozen=True)
class ResumenSeguimiento:
    estado: str = "borrador"
    cierre: datetime | None = None
    indicadores: dict | None = None
    requisitos_cierre: frozenset[int] | None = None


def resumir_carpetas(db, carpetas, ahora):
    if not carpetas:
        return {}
    carpetas_ids = [carpeta.id for carpeta in carpetas]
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
    entregas = db.execute(
        select(Entrega.carpeta_id, Entrega.hito_id, Entrega.tardia, Entrega.estado, Entrega.dictaminada_en, HitoEntrega.codigo, Entrega.id)
        .outerjoin(HitoEntrega, Entrega.hito_id == HitoEntrega.id)
        .where(Entrega.carpeta_id.in_(carpetas_ids))
        .order_by(Entrega.dictaminada_en.desc())
    )
    for entrega in entregas:
        entregas_por_carpeta[entrega.carpeta_id].append(entrega)
        if entrega.codigo == "cierre" and entrega.estado == "aprobada":
            aprobadas_en.setdefault(entrega.carpeta_id, entrega.dictaminada_en)
            cierres_aprobados.setdefault(entrega.carpeta_id, entrega.id)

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
        resumenes[carpeta_id] = ResumenSeguimiento(estado, cierre, {
            "entregas_presentadas": len(entregas_carpeta),
            "entregas_tardias": sum(entrega.tardia for entrega in entregas_carpeta),
            "hitos_vencidos_sin_presentacion": 0 if estado == "aprobada" else sum(
                hito.id not in presentados and plazos[hito.id][0] < ahora for hito in hitos_carpeta
            ),
            "pendiente_revision": any(entrega.estado == "pendiente" for entrega in entregas_carpeta),
        }, frozenset(requisitos_cierre) if requisitos_cierre is not None else None)
    return resumenes


def filtrar(items, estado=None, q=None):
    if estado and estado != "todos":
        items = [i for i in items if i["metricas"]["estado_global"] == estado or i["estado_ciclo"] == estado]
    if q:
        texto = q.strip().casefold()
        items = [i for i in items if texto in " ".join((i["curso"]["codigo"], i["curso"]["nombre"], i["docente"]["nombre"], i["docente"]["email"])).casefold()]
    return items
