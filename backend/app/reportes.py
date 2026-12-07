"""Datos para la vista previa y las descargas de Administración."""
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, Field, model_validator
from sqlalchemy import Boolean, DateTime, case, cast, func, literal, null, select, true
from sqlalchemy.dialects.postgresql import aggregate_order_by

from app.configuracion import utc
from app.db.ciclo import CicloCarpeta, DetalleEntrega, Entrega, HitoEntrega, ProrrogaHito
from app.db.models import (
    Asignacion, Carpeta, CarpetaSeccion, Curso, Documento, FormatoOficial, Observacion, PlantillaSeccion, Semestre, Usuario,
)

TipoReporte = Literal["avance", "docente", "pendientes"]
Hito = Literal["inicio", "seguimiento", "cierre"]
Celda = str | int
LIMA = ZoneInfo("America/Lima")
ESTADOS = {
    "borrador": "En elaboración", "en_progreso": "En elaboración", "enviada": "En revisión", "reenviada": "En revisión",
    "aprobada": "Aprobada", "observada": "Observada",
    "pendiente": "Pendiente", "entregado": "Archivo cargado", "aprobado": "Aprobado", "observado": "Observado",
}
IDENTIFICACION = (
    ("docente", "Docente"), ("semestre", "Semestre"), ("curso", "Curso"), ("seccion", "Sección"),
)
COLUMNAS = {
    "avance": (*IDENTIFICACION, ("estado", "Estado de la carpeta"),
        ("cargados", "Obligatorios con archivo"), ("requeridos", "Total obligatorio"),
        ("avance", "Avance documental (%)"), ("entregas", "Presentaciones"),
        ("tardias", "Presentaciones tardías")),
    "docente": (*IDENTIFICACION, ("formato", "Formato"), ("catalogo", "Catálogo"),
        ("version", "Última versión"), ("estado", "Estado documental"), ("hito", "Último hito presentado"),
        ("presentacion", "Presentación (hora Perú)"), ("dictamen", "Evaluación"),
        ("titulo_presentado", "Nombre en la entrega"), ("observaciones", "Observaciones")),
    "pendientes": (*IDENTIFICACION, ("hito", "Hito"), ("situacion", "Situación"),
        ("fecha_limite", "Plazo (hora Perú)"), ("numero", "Intento"), ("presentacion", "Presentación (hora Perú)"),
        ("tardia", "Entrega tardía")),
}


class FiltrosReporte(BaseModel):
    tipo: TipoReporte = "avance"
    semestre_id: int | None = Field(default=None, gt=0)
    curso_id: int | None = Field(default=None, gt=0)
    docente_id: int | None = Field(default=None, gt=0)
    seccion: str | None = Field(default=None, max_length=20)
    hito: Hito | None = None
    orden: str | None = None
    direccion: Literal["asc", "desc"] = "asc"

    @model_validator(mode="after")
    def validar_filtros(self):
        if self.tipo == "docente" and self.docente_id is None:
            raise ValueError("Seleccione un docente para generar la ficha.")
        if self.hito and self.tipo != "pendientes":
            raise ValueError("El filtro por hito está disponible en Pendientes y vencimientos.")
        if self.orden is not None and self.orden not in dict(COLUMNAS[self.tipo]):
            raise ValueError("La columna solicitada no pertenece a este reporte.")
        return self


@dataclass(frozen=True)
class Reporte:
    titulo: str
    columnas: tuple[tuple[str, str], ...]
    filas: list[dict[str, Celda]]
    resumen: dict[str, int]
    total: int


def opciones(db):
    return {
        "semestres": [{"id": s.id, "nombre": s.nombre, "activo": s.activo}
                      for s in db.scalars(select(Semestre).order_by(Semestre.inicio.desc()))],
        "cursos": [{"id": c.id, "nombre": f"{c.codigo} · {c.nombre}"}
                   for c in db.scalars(select(Curso).order_by(Curso.codigo))],
        "docentes": [{"id": u.id, "nombre": u.nombre} for u in db.scalars(
            select(Usuario).where(Usuario.rol.in_(("docente", "revisor")) | Usuario.asignaciones.any())
            .order_by(Usuario.nombre, Usuario.id)
        )],
        "secciones": list(db.scalars(select(Asignacion.seccion).distinct().order_by(Asignacion.seccion))),
    }


def _fecha(valor):
    return utc(valor).astimezone(LIMA).strftime("%d/%m/%Y %H:%M") if valor else ""



def _carpetas(filtros):
    consulta = (
        select(
            Carpeta.id, CicloCarpeta.estado, Asignacion.curso_id, Asignacion.semestre_id,
            Asignacion.docente_id, Asignacion.seccion, Usuario.nombre.label("docente"),
            Semestre.nombre.label("semestre"), Semestre.inicio.label("inicio_semestre"),
            Curso.codigo.label("codigo_curso"), Curso.nombre.label("curso"),
        )
        .join(Carpeta.asignacion).join(Asignacion.docente).join(Asignacion.curso).join(Asignacion.semestre)
        .outerjoin(CicloCarpeta, CicloCarpeta.carpeta_id == Carpeta.id)
    )
    criterios = (
        (Asignacion.semestre_id, filtros.semestre_id), (Asignacion.curso_id, filtros.curso_id),
        (Asignacion.docente_id, filtros.docente_id), (Asignacion.seccion, filtros.seccion),
    )
    return consulta.where(*(columna == valor for columna, valor in criterios if valor is not None)).cte("carpetas_filtradas")


def _orden_carpetas(carpetas):
    return (carpetas.c.inicio_semestre.desc(), carpetas.c.docente, carpetas.c.codigo_curso,
            carpetas.c.seccion, carpetas.c.id)


def _ordenar(consulta, filtros, carpetas, columnas, *desempate):
    if filtros.orden is not None:
        comunes = {
            "docente": carpetas.c.docente, "semestre": carpetas.c.inicio_semestre,
            "curso": carpetas.c.codigo_curso, "seccion": carpetas.c.seccion,
        }
        clave = (comunes | columnas)[filtros.orden]
        orden = clave.desc() if filtros.direccion == "desc" else clave.asc()
        consulta = consulta.order_by(orden.nulls_last())
    return consulta.order_by(*_orden_carpetas(carpetas), *desempate)


def _secciones(carpetas):
    oficial = FormatoOficial.plantilla_id.is_not(None)
    # Las carpetas anteriores conservan todos sus ítems vigentes hasta adoptar el catálogo oficial.
    tiene_oficiales = func.max(case((oficial, 1), else_=0)).over(partition_by=CarpetaSeccion.carpeta_id) == 1
    return (
        select(CarpetaSeccion.id, CarpetaSeccion.carpeta_id, CarpetaSeccion.estado,
               PlantillaSeccion.nombre, PlantillaSeccion.orden, PlantillaSeccion.obligatoria,
               (tiene_oficiales & ~oficial).label("historica"))
        .join(carpetas, carpetas.c.id == CarpetaSeccion.carpeta_id)
        .join(PlantillaSeccion, PlantillaSeccion.id == CarpetaSeccion.plantilla_id)
        .outerjoin(FormatoOficial, FormatoOficial.plantilla_id == PlantillaSeccion.id)
        .cte("secciones")
    )


def _contar_si(condicion):
    return func.coalesce(func.sum(case((condicion, 1), else_=0)), 0)


def _paginar(consulta, total, pagina):
    if pagina is not None:
        inicio, limite = pagina
        if inicio > 2**63 - 1 or inicio >= total:
            return consulta.limit(0)
        return consulta.offset(inicio).limit(limite)
    return consulta


def _identificacion(fila):
    return {"docente": fila.docente, "semestre": fila.semestre,
            "curso": f"{fila.codigo_curso} · {fila.curso}", "seccion": fila.seccion}


def _datos_avance(carpetas):
    secciones = _secciones(carpetas)
    con_archivo = (
        select(Documento.carpeta_seccion_id).join(secciones, secciones.c.id == Documento.carpeta_seccion_id)
        .where(~secciones.c.historica).distinct().cte("secciones_con_archivo")
    )
    archivo = con_archivo.c.carpeta_seccion_id.is_not(None)
    documentos = (
        select(secciones.c.carpeta_id, _contar_si(archivo).label("archivos"),
               _contar_si(secciones.c.obligatoria).label("requeridos"),
               _contar_si(secciones.c.obligatoria & archivo).label("cargados"))
        .outerjoin(con_archivo, con_archivo.c.carpeta_seccion_id == secciones.c.id)
        .where(~secciones.c.historica).group_by(secciones.c.carpeta_id).cte("documentos_por_carpeta")
    )
    entregas = (
        select(Entrega.carpeta_id, func.count().label("entregas"), _contar_si(Entrega.tardia).label("tardias"))
        .join(carpetas, carpetas.c.id == Entrega.carpeta_id).group_by(Entrega.carpeta_id).cte("entregas_por_carpeta")
    )
    base = carpetas.outerjoin(documentos, documentos.c.carpeta_id == carpetas.c.id).outerjoin(
        entregas, entregas.c.carpeta_id == carpetas.c.id
    )
    return base, documentos, entregas


def _avance(db, carpetas, filtros, pagina):
    base, documentos, entregas = _datos_avance(carpetas)
    docentes, total, con_documentos, con_entrega, aprobadas = db.execute(
        select(func.count(func.distinct(carpetas.c.docente_id)), func.count(), _contar_si(documentos.c.archivos > 0),
               _contar_si(entregas.c.entregas > 0), _contar_si(carpetas.c.estado == "aprobada")).select_from(base)
    ).one()
    resumen = {"Docentes": docentes, "Carpetas": total, "Con documentos": con_documentos,
               "Con entrega formal": con_entrega, "Cierre aprobado": aprobadas}
    if pagina is not None and filtros.orden is None:
        # Los contadores de la vista previa solo necesitan las carpetas de esta página.
        consulta = select(carpetas).order_by(*_orden_carpetas(carpetas))
        carpetas = _paginar(consulta, total, pagina).cte("carpetas_pagina")
        base, documentos, entregas = _datos_avance(carpetas)
    consulta = select(carpetas, documentos.c.cargados, documentos.c.requeridos, entregas.c.entregas,
                      entregas.c.tardias).select_from(base)
    consulta = _ordenar(consulta, filtros, carpetas, {
        "estado": case(ESTADOS, value=func.coalesce(carpetas.c.estado, "borrador")),
        "cargados": func.coalesce(documentos.c.cargados, 0), "requeridos": func.coalesce(documentos.c.requeridos, 0),
        "avance": func.coalesce(100.0 * documentos.c.cargados / func.nullif(documentos.c.requeridos, 0), 0),
        "entregas": func.coalesce(entregas.c.entregas, 0), "tardias": func.coalesce(entregas.c.tardias, 0),
    })
    if filtros.orden is not None:
        consulta = _paginar(consulta, total, pagina)
    filas = []
    for fila in db.execute(consulta):
        cargados, requeridos = fila.cargados or 0, fila.requeridos or 0
        filas.append({
            **_identificacion(fila), "estado": ESTADOS[fila.estado or "borrador"],
            "cargados": cargados, "requeridos": requeridos,
            "avance": round(cargados * 100 / requeridos) if requeridos else 0,
            "entregas": fila.entregas or 0, "tardias": fila.tardias or 0,
        })
    return Reporte("Avance general", COLUMNAS["avance"], filas, resumen, total)


def _ultimo_detalle(secciones, campo):
    return (
        select(campo).select_from(DetalleEntrega)
        .join(Entrega, Entrega.id == DetalleEntrega.entrega_id)
        .join(HitoEntrega, HitoEntrega.id == Entrega.hito_id)
        .where(DetalleEntrega.seccion_id == secciones.c.id)
        .order_by(Entrega.enviada_en.desc(), Entrega.id.desc(), DetalleEntrega.id.desc()).limit(1)
        .correlate(secciones).scalar_subquery()
    )


def _observaciones_detalle(secciones):
    comentario = func.nullif(_ultimo_detalle(secciones, DetalleEntrega.comentario), "")
    notas = (
        select(func.string_agg(Observacion.texto, aggregate_order_by(
            literal("\n"), Observacion.fecha.desc(), Observacion.id.desc()
        )))
        .where(Observacion.carpeta_seccion_id == secciones.c.id).correlate(secciones).scalar_subquery()
    )
    repetido = select(Observacion.id).where(
        Observacion.carpeta_seccion_id == secciones.c.id, Observacion.texto == comentario
    ).correlate(secciones).exists()
    return func.nullif(func.concat_ws("\n", case((~repetido, comentario)), notas), "")


def _detalle(db, carpetas, filtros, pagina):
    secciones = _secciones(carpetas)
    observadas = select(Observacion.id).where(Observacion.carpeta_seccion_id == secciones.c.id).exists()
    presentadas = select(DetalleEntrega.id).where(DetalleEntrega.seccion_id == secciones.c.id).exists()
    tiene_archivo = select(Documento.id).where(Documento.carpeta_seccion_id == secciones.c.id).exists()
    visibles = ~secciones.c.historica | tiene_archivo | observadas | presentadas
    total = db.scalar(select(func.count()).select_from(secciones).where(visibles))
    cantidad_carpetas = db.scalar(select(func.count()).select_from(carpetas))
    resumen = {"Carpetas": cantidad_carpetas, "Formatos": total}
    consulta = (
        select(carpetas, secciones.c.id.label("seccion_id"), secciones.c.estado.label("estado_documental"),
               secciones.c.nombre.label("formato"), secciones.c.historica)
        .join(secciones, secciones.c.carpeta_id == carpetas.c.id).where(visibles)
    )
    consulta = _ordenar(consulta, filtros, carpetas, {
        "formato": secciones.c.nombre,
        "catalogo": case((secciones.c.historica, "Anterior"), else_="Vigente"),
        "version": select(func.max(Documento.version)).where(
            Documento.carpeta_seccion_id == secciones.c.id
        ).correlate(secciones).scalar_subquery(),
        "estado": case(ESTADOS, value=secciones.c.estado),
        "hito": _ultimo_detalle(secciones, HitoEntrega.nombre),
        "presentacion": _ultimo_detalle(secciones, Entrega.enviada_en),
        "dictamen": case(ESTADOS, value=_ultimo_detalle(secciones, DetalleEntrega.dictamen)),
        "titulo_presentado": _ultimo_detalle(secciones, DetalleEntrega.titulo),
        "observaciones": _observaciones_detalle(secciones),
    }, secciones.c.historica, secciones.c.orden, secciones.c.id)
    seleccion = db.execute(_paginar(consulta, total, pagina)).all()
    ids = [fila.seccion_id for fila in seleccion]
    observaciones = defaultdict(list)
    ultimos = {}
    versiones = {}
    if ids:
        versiones = dict(db.execute(
            select(Documento.carpeta_seccion_id, func.max(Documento.version))
            .where(Documento.carpeta_seccion_id.in_(ids)).group_by(Documento.carpeta_seccion_id)
        ).all())
        consulta_obs = select(Observacion.carpeta_seccion_id, Observacion.texto).where(
            Observacion.carpeta_seccion_id.in_(ids)
        ).order_by(Observacion.fecha.desc(), Observacion.id.desc())
        for seccion_id, texto in db.execute(consulta_obs):
            observaciones[seccion_id].append(texto)
        intentos = (
            select(DetalleEntrega.seccion_id, DetalleEntrega.titulo, DetalleEntrega.dictamen, DetalleEntrega.comentario,
                   Entrega.enviada_en, HitoEntrega.nombre.label("hito"),
                   func.row_number().over(partition_by=DetalleEntrega.seccion_id,
                       order_by=(Entrega.enviada_en.desc(), Entrega.id.desc(), DetalleEntrega.id.desc())).label("orden"))
            .join(Entrega, Entrega.id == DetalleEntrega.entrega_id)
            .join(HitoEntrega, HitoEntrega.id == Entrega.hito_id)
            .where(DetalleEntrega.seccion_id.in_(ids)).subquery()
        )
        ultimos = {fila.seccion_id: fila for fila in db.execute(select(intentos).where(intentos.c.orden == 1))}
    filas = []
    for fila in seleccion:
        evaluacion = ultimos.get(fila.seccion_id)
        comentarios = observaciones[fila.seccion_id]
        if evaluacion and evaluacion.comentario and evaluacion.comentario not in comentarios:
            comentarios.insert(0, evaluacion.comentario)
        filas.append({
            **_identificacion(fila), "formato": fila.formato, "catalogo": "Anterior" if fila.historica else "Vigente",
            "version": versiones.get(fila.seccion_id, ""), "estado": ESTADOS[fila.estado_documental],
            "hito": evaluacion.hito if evaluacion else "", "presentacion": _fecha(evaluacion.enviada_en) if evaluacion else "",
            "dictamen": ESTADOS[evaluacion.dictamen] if evaluacion else "",
            "titulo_presentado": evaluacion.titulo if evaluacion else "", "observaciones": "\n".join(comentarios),
        })
    return Reporte("Detalle por docente", COLUMNAS["docente"], filas, resumen, total)


def _pendientes(db, carpetas, filtros, pagina):
    codigo = filtros.hito
    hitos_base = (
        select(carpetas.c.id.label("carpeta_id"), HitoEntrega.id.label("hito_id"),
               HitoEntrega.nombre.label("hito"), HitoEntrega.orden.label("orden_hito"), HitoEntrega.fecha_limite)
        .join(HitoEntrega, (HitoEntrega.curso_id == carpetas.c.curso_id) &
              (HitoEntrega.semestre_id == carpetas.c.semestre_id)).where(HitoEntrega.codigo == codigo if codigo else true())
        .cte("hitos_base")
    )
    prorrogas_subq = (
        select(
            hitos_base.c.carpeta_id.label("carpeta_id"),
            hitos_base.c.hito_id.label("hito_id"),
            func.max(ProrrogaHito.fecha_limite_nueva).label("fecha_prorroga"),
        )
        .join(
            ProrrogaHito,
            (ProrrogaHito.hito_id == hitos_base.c.hito_id)
            & (ProrrogaHito.carpeta_id.is_(None) | (ProrrogaHito.carpeta_id == hitos_base.c.carpeta_id)),
        )
        .group_by(hitos_base.c.carpeta_id, hitos_base.c.hito_id)
        .cte("prorrogas_aplicables")
    )
    hitos = (
        select(
            hitos_base.c.carpeta_id,
            hitos_base.c.hito_id,
            hitos_base.c.hito,
            hitos_base.c.orden_hito,
            case(
                (
                    prorrogas_subq.c.fecha_prorroga.is_not(None)
                    & (prorrogas_subq.c.fecha_prorroga > hitos_base.c.fecha_limite),
                    prorrogas_subq.c.fecha_prorroga,
                ),
                else_=hitos_base.c.fecha_limite,
            ).label("fecha_limite"),
        )
        .select_from(hitos_base)
        .outerjoin(
            prorrogas_subq,
            (prorrogas_subq.c.carpeta_id == hitos_base.c.carpeta_id)
            & (prorrogas_subq.c.hito_id == hitos_base.c.hito_id),
        )
        .cte("hitos")
    )
    coincide = (Entrega.carpeta_id == hitos.c.carpeta_id) & (Entrega.hito_id == hitos.c.hito_id)
    sin_aprobar = func.coalesce(carpetas.c.estado, "borrador") != "aprobada"
    columnas = (hitos.c.carpeta_id, hitos.c.hito, hitos.c.orden_hito, hitos.c.fecha_limite)
    vencidos_consulta = (
        select(*columnas, literal("vencido").label("situacion"), null().label("entrega_id"), null().label("numero"),
               cast(null(), DateTime(timezone=True)).label("enviada_en"), cast(null(), Boolean).label("tardia"))
        .join(carpetas, carpetas.c.id == hitos.c.carpeta_id)
        .where(sin_aprobar, hitos.c.fecha_limite < datetime.now(timezone.utc),
               ~select(Entrega.id).where(coincide).exists())
    )
    intento = Entrega.__table__.alias("intento")
    ultimo_id = (
        select(intento.c.id).where(intento.c.carpeta_id == hitos.c.carpeta_id, intento.c.hito_id == hitos.c.hito_id)
        .order_by(intento.c.enviada_en.desc(), intento.c.id.desc()).limit(1).correlate(hitos).scalar_subquery()
    )
    revision = (Entrega.estado == "pendiente") & (Entrega.id == ultimo_id)
    subsanar = (Entrega.estado == "observada") & sin_aprobar & (Entrega.id == ultimo_id)
    por_revisar = (
        select(*columnas, case((revision, "revision"), (subsanar, "subsanar"), else_=Entrega.estado).label("situacion"),
               Entrega.id.label("entrega_id"), Entrega.numero, Entrega.enviada_en, Entrega.tardia)
        .select_from(hitos).join(Entrega, coincide).join(carpetas, carpetas.c.id == hitos.c.carpeta_id)
        .where(revision | subsanar | Entrega.tardia)
    )
    pendientes = vencidos_consulta.union_all(por_revisar).cte("pendientes")
    total, vencidos, pendientes_revision, subsanacion, tardias = db.execute(
        select(func.count(), _contar_si(pendientes.c.situacion == "vencido"),
               _contar_si(pendientes.c.situacion == "revision"), _contar_si(pendientes.c.situacion == "subsanar"),
               _contar_si(pendientes.c.tardia))
    ).one()
    resumen = {"Vencidos sin entrega": vencidos, "Por revisar": pendientes_revision,
               "Por subsanar": subsanacion, "Entregas tardías": tardias}
    situaciones = {**ESTADOS, "vencido": "Vencido sin entrega",
                   "revision": "Pendiente de revisión", "subsanar": "Por subsanar"}
    consulta = _ordenar(
        select(carpetas, pendientes).join(pendientes, pendientes.c.carpeta_id == carpetas.c.id),
        filtros, carpetas, {
            "hito": pendientes.c.hito, "situacion": case(situaciones, value=pendientes.c.situacion),
            "fecha_limite": pendientes.c.fecha_limite, "numero": pendientes.c.numero,
            "presentacion": pendientes.c.enviada_en, "tardia": pendientes.c.tardia,
        }, pendientes.c.orden_hito, pendientes.c.enviada_en.desc(), pendientes.c.entrega_id.desc(),
    )
    filas = [{
        **_identificacion(fila), "hito": fila.hito, "situacion": situaciones[fila.situacion],
        "fecha_limite": _fecha(fila.fecha_limite), "numero": fila.numero if fila.numero is not None else "",
        "presentacion": _fecha(fila.enviada_en),
        "tardia": "" if fila.tardia is None else ("Sí" if fila.tardia else "No"),
    } for fila in db.execute(_paginar(consulta, total, pagina))]
    return Reporte("Pendientes y vencimientos", COLUMNAS["pendientes"], filas, resumen, total)


def generar(db, filtros, pagina: tuple[int, int] | None = None):
    carpetas = _carpetas(filtros)
    if filtros.tipo == "avance":
        return _avance(db, carpetas, filtros, pagina)
    if filtros.tipo == "docente":
        return _detalle(db, carpetas, filtros, pagina)
    return _pendientes(db, carpetas, filtros, pagina)
