"""Datos para la vista previa y las descargas de Administración."""
from collections import defaultdict
from dataclasses import dataclass
from datetime import datetime, timezone
from typing import Literal
from zoneinfo import ZoneInfo

from pydantic import BaseModel, Field, model_validator
from sqlalchemy import select, tuple_
from sqlalchemy.orm import joinedload, selectinload

from app.catalogo import secciones_vigentes
from app.configuracion import utc
from app.db.ciclo import CicloCarpeta, Entrega, HitoEntrega
from app.db.models import Asignacion, Carpeta, CarpetaSeccion, Curso, PlantillaSeccion, Semestre, Usuario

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


class FiltrosReporte(BaseModel):
    tipo: TipoReporte = "avance"
    semestre_id: int | None = Field(default=None, gt=0)
    curso_id: int | None = Field(default=None, gt=0)
    docente_id: int | None = Field(default=None, gt=0)
    seccion: str | None = Field(default=None, max_length=20)
    hito: Hito | None = None

    @model_validator(mode="after")
    def validar_filtros(self):
        if self.tipo == "docente" and self.docente_id is None:
            raise ValueError("Seleccione un docente para generar la ficha.")
        if self.hito and self.tipo != "pendientes":
            raise ValueError("El filtro por hito está disponible en Pendientes y vencimientos.")
        return self


@dataclass(frozen=True)
class Reporte:
    titulo: str
    columnas: tuple[tuple[str, str], ...]
    filas: list[dict[str, Celda]]
    resumen: dict[str, int]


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


def _identificacion(asignacion):
    return {
        "docente": asignacion.docente.nombre,
        "semestre": asignacion.semestre.nombre,
        "curso": f"{asignacion.curso.codigo} · {asignacion.curso.nombre}",
        "seccion": asignacion.seccion,
    }


def _carpetas(db, filtros):
    secciones = selectinload(Carpeta.secciones)
    relaciones = [secciones.joinedload(CarpetaSeccion.plantilla).joinedload(PlantillaSeccion.formato_oficial),
                  secciones.selectinload(CarpetaSeccion.documentos)]
    if filtros.tipo == "docente":
        relaciones.append(secciones.selectinload(CarpetaSeccion.observaciones))
    consulta = (
        select(Carpeta, CicloCarpeta.estado).join(Carpeta.asignacion)
        .join(Asignacion.docente).join(Asignacion.curso).join(Asignacion.semestre)
        .outerjoin(CicloCarpeta, CicloCarpeta.carpeta_id == Carpeta.id)
        .order_by(Semestre.inicio.desc(), Usuario.nombre, Curso.codigo, Asignacion.seccion, Carpeta.id)
        .options(selectinload(Carpeta.asignacion).options(joinedload(Asignacion.docente),
                 joinedload(Asignacion.curso), joinedload(Asignacion.semestre)), *relaciones)
    )
    criterios = (
        (Asignacion.semestre_id, filtros.semestre_id), (Asignacion.docente_id, filtros.docente_id),
        (Asignacion.curso_id, filtros.curso_id), (Asignacion.seccion, filtros.seccion),
    )
    return db.execute(consulta.where(*(columna == valor for columna, valor in criterios if valor is not None))).all()


def _avance(carpetas, entregas):
    filas = []
    docentes = set()
    con_documentos = con_entrega = aprobadas = 0
    for carpeta, estado in carpetas:
        docentes.add(carpeta.asignacion.docente_id)
        vigentes = secciones_vigentes(carpeta)
        obligatorios = [s for s in vigentes if s.plantilla.obligatoria]
        cargados = sum(bool(s.documentos) for s in obligatorios)
        intentos = entregas[carpeta.id]
        con_documentos += any(s.documentos for s in vigentes)
        con_entrega += bool(intentos)
        aprobadas += estado == "aprobada"
        filas.append({
            **_identificacion(carpeta.asignacion), "estado": ESTADOS[estado or "borrador"],
            "cargados": cargados, "requeridos": len(obligatorios),
            "avance": round(cargados * 100 / len(obligatorios)) if obligatorios else 0,
            "entregas": len(intentos), "tardias": sum(e.tardia for e in intentos),
        })
    return Reporte("Avance general", (*IDENTIFICACION, ("estado", "Estado de la carpeta"),
        ("cargados", "Obligatorios con archivo"), ("requeridos", "Total obligatorio"),
        ("avance", "Avance documental (%)"), ("entregas", "Presentaciones"), ("tardias", "Presentaciones tardías")),
        filas, {"Docentes": len(docentes), "Carpetas": len(carpetas), "Con documentos": con_documentos,
                "Con entrega formal": con_entrega, "Cierre aprobado": aprobadas})


def _detalle(carpetas, entregas):
    filas = []
    for carpeta, _ in carpetas:
        ultimos = {}
        for entrega in entregas[carpeta.id]:
            for detalle in entrega.detalles:
                ultimos.setdefault(detalle.seccion_id, (entrega, detalle))

        vigentes = {s.id for s in secciones_vigentes(carpeta)}
        secciones = sorted(carpeta.secciones, key=lambda s: (s.id not in vigentes, s.plantilla.orden))
        for seccion in secciones:
            envio, evaluacion = ultimos.get(seccion.id, (None, None))
            historica = seccion.id not in vigentes
            if historica and not (seccion.documentos or seccion.observaciones or evaluacion):
                continue
            observaciones = [o.texto for o in seccion.observaciones]
            if evaluacion and evaluacion.comentario and evaluacion.comentario not in observaciones:
                observaciones.insert(0, evaluacion.comentario)
            filas.append({
                **_identificacion(carpeta.asignacion),
                "formato": seccion.plantilla.nombre, "catalogo": "Anterior" if historica else "Vigente",
                "version": seccion.documentos[0].version if seccion.documentos else "",
                "estado": ESTADOS[seccion.estado], "hito": envio.hito.nombre if envio else "",
                "presentacion": _fecha(envio.enviada_en) if envio else "",
                "dictamen": ESTADOS[evaluacion.dictamen] if evaluacion else "",
                "titulo_presentado": evaluacion.titulo if evaluacion else "",
                "observaciones": "\n".join(observaciones),
            })
    return Reporte("Detalle por docente", (*IDENTIFICACION, ("formato", "Formato"), ("catalogo", "Catálogo"),
        ("version", "Última versión"), ("estado", "Estado documental"), ("hito", "Último hito presentado"),
        ("presentacion", "Presentación (hora Perú)"), ("dictamen", "Evaluación"),
        ("titulo_presentado", "Nombre en la entrega"), ("observaciones", "Observaciones")),
        filas, {"Carpetas": len(carpetas), "Formatos": len(filas)})


def _pendientes(db, carpetas, entregas, codigo):
    pares = {(c.asignacion.curso_id, c.asignacion.semestre_id) for c, _ in carpetas}
    hitos = defaultdict(list)
    if pares:
        consulta = select(HitoEntrega).where(tuple_(HitoEntrega.curso_id, HitoEntrega.semestre_id).in_(pares))
        if codigo:
            consulta = consulta.where(HitoEntrega.codigo == codigo)
        for hito in db.scalars(consulta.order_by(HitoEntrega.orden)):
            hitos[hito.curso_id, hito.semestre_id].append(hito)
    filas = []
    ahora = datetime.now(timezone.utc)
    vencidos = revision = subsanacion = tardias = 0
    for carpeta, estado in carpetas:
        asignacion = carpeta.asignacion
        intentos = defaultdict(list)
        for envio in entregas[carpeta.id]:
            intentos[envio.hito_id].append(envio)
        for hito in hitos[asignacion.curso_id, asignacion.semestre_id]:
            base = {**_identificacion(asignacion), "hito": hito.nombre}
            envios = intentos[hito.id]
            if not envios and estado != "aprobada" and utc(hito.fecha_limite) < ahora:
                vencidos += 1
                filas.append({**base, "situacion": "Vencido sin entrega", "fecha_limite": _fecha(hito.fecha_limite),
                              "numero": "", "presentacion": "", "tardia": ""})
            for indice, envio in enumerate(envios):
                situacion = ""
                if indice == 0 and envio.estado == "pendiente":
                    revision += 1
                    situacion = "Pendiente de revisión"
                elif indice == 0 and envio.estado == "observada" and estado != "aprobada":
                    subsanacion += 1
                    situacion = "Por subsanar"
                if envio.tardia:
                    tardias += 1
                if situacion or envio.tardia:
                    filas.append({**base, "situacion": situacion or ESTADOS[envio.estado],
                        "fecha_limite": _fecha(envio.fecha_limite), "numero": envio.numero,
                        "presentacion": _fecha(envio.enviada_en), "tardia": "Sí" if envio.tardia else "No"})
    return Reporte("Pendientes y vencimientos", (*IDENTIFICACION, ("hito", "Hito"), ("situacion", "Situación"),
        ("fecha_limite", "Plazo (hora Perú)"), ("numero", "Intento"), ("presentacion", "Presentación (hora Perú)"),
        ("tardia", "Entrega tardía")), filas, {"Vencidos sin entrega": vencidos, "Por revisar": revision,
        "Por subsanar": subsanacion, "Entregas tardías": tardias})


def generar(db, filtros):
    carpetas = _carpetas(db, filtros)
    entregas = defaultdict(list)
    if carpetas:
        consulta = select(Entrega).where(Entrega.carpeta_id.in_([c.id for c, _ in carpetas]))
        if filtros.tipo == "docente":
            consulta = consulta.options(joinedload(Entrega.hito), selectinload(Entrega.detalles))
        for entrega in db.scalars(consulta.order_by(Entrega.carpeta_id, Entrega.enviada_en.desc(), Entrega.id.desc())):
            entregas[entrega.carpeta_id].append(entrega)
    if filtros.tipo == "avance":
        return _avance(carpetas, entregas)
    if filtros.tipo == "docente":
        return _detalle(carpetas, entregas)
    return _pendientes(db, carpetas, entregas, filtros.hito)
