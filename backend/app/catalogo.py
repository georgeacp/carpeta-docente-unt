"""Catálogo de la Carta Circular 005-2026 para las semanas 01 a 08."""
from sqlalchemy import select, text
from sqlalchemy.orm import selectinload

from app.db.ciclo import HitoEntrega, RequisitoHito
from app.db.models import Asignacion, Carpeta, CarpetaSeccion, FormatoOficial, PlantillaSeccion, Semestre

SEMESTRE_OFICIAL = "2026-II"
POR_CURSO = "Un formato por cada curso, con el nombre de cada experiencia curricular."
FORMATOS = (
    ("informacion_general", "INFORMACIÓN GENERAL", "Un formato por cada experiencia curricular.", "pdf,docx"),
    ("carga_horaria", "DECLARACIÓN DE CARGA HORARIA 2026-II", "Solicitarlo en secretaría del departamento.", "pdf,docx"),
    ("silabo", "SILABO POR COMPETENCIAS (SUV), OBJETIVOS (SGA)", None, "pdf,docx"),
    ("socializacion", "(F2) SOCIALIZACIÓN DE SILABO", POR_CURSO, "pdf,docx"),
    ("asistencia", "(F3) ASISTENCIA DEL ESTUDIANTE – FADE", POR_CURSO, "pdf,xlsx"),
    ("calificaciones", "(F4) REPORTE DE CALIFICACIONES", POR_CURSO, "pdf,xlsx"),
    ("guias", "GUÍAS DE APRENDIZAJE", POR_CURSO, "pdf,docx,xlsx"),
    ("instrumentos", "INSTRUMENTOS DE EVALUACIÓN", None, "pdf,docx,xlsx"),
    ("ova", "EVIDENCIAS DE OVA – objetivos virtuales de aprendizaje", "Lecturas, videos, textos, infografías, organizadores visuales, etc.", "pdf,docx"),
    ("avance_silabico", "NIVEL DE AVANCE SILABICO (FAC-1) SEMANA 01 -08 (mitad de semestre)", None, "pdf,docx,xlsx"),
)
FORMATOS_INICIO = {"informacion_general", "carga_horaria", "silabo", "socializacion"}

# Los ítems combinados o de alcance distinto se conservan con sus archivos como antecedentes.
EQUIVALENTES = {
    "2. Sílabo por competencias visado": "silabo",
    "4. Registro de asistencia de estudiantes": "asistencia",
    "6. Instrumentos de evaluación (exámenes, rúbricas, listas de cotejo)": "instrumentos",
}


def plantillas_para_semestre(db, nombre):
    consulta = select(PlantillaSeccion).options(selectinload(PlantillaSeccion.formato_oficial))
    consulta = consulta.order_by(PlantillaSeccion.orden, PlantillaSeccion.id)
    oficiales = PlantillaSeccion.formato_oficial.has()
    if nombre == SEMESTRE_OFICIAL:
        vigentes = db.scalars(consulta.where(oficiales)).all()
        if vigentes:
            return vigentes
    return db.scalars(consulta.where(~oficiales)).all()


def secciones_vigentes(carpeta):
    oficiales = [s for s in carpeta.secciones if s.plantilla.formato_oficial]
    return oficiales or carpeta.secciones


def inicializar_catalogo(db):
    if db.get_bind().dialect.name == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(460052026)"))
    oficiales = {f.codigo: f for f in db.scalars(select(FormatoOficial)).all()}
    for orden, (codigo, nombre, descripcion, tipos) in enumerate(FORMATOS, 1):
        if codigo not in oficiales:
            formato = FormatoOficial(
                codigo=codigo,
                plantilla=PlantillaSeccion(nombre=nombre, descripcion=descripcion, orden=orden,
                                          obligatoria=True, tipos_permitidos=tipos),
            )
            db.add(formato)
            oficiales[codigo] = formato
    db.flush()

    equivalentes = {
        p.id: oficiales[EQUIVALENTES[p.nombre]].plantilla
        for p in db.scalars(select(PlantillaSeccion).where(PlantillaSeccion.nombre.in_(EQUIVALENTES)))
    }
    for carpeta in db.scalars(
        select(Carpeta).join(Asignacion).join(Semestre).where(Semestre.nombre == SEMESTRE_OFICIAL)
        .options(selectinload(Carpeta.secciones))
    ):
        presentes = {s.plantilla_id for s in carpeta.secciones}
        for seccion in carpeta.secciones:
            plantilla = equivalentes.get(seccion.plantilla_id)
            if plantilla is not None and plantilla.id not in presentes:
                seccion.plantilla = plantilla
                presentes.add(plantilla.id)
        for formato in oficiales.values():
            if formato.plantilla_id not in presentes:
                carpeta.secciones.append(CarpetaSeccion(plantilla=formato.plantilla, estado="pendiente"))

    hitos_actualizados = []
    for hito in db.scalars(
        select(HitoEntrega).join(Semestre).where(Semestre.nombre == SEMESTRE_OFICIAL)
        .options(selectinload(HitoEntrega.requisitos))
    ):
        anteriores = [r for r in hito.requisitos if r.plantilla_id in equivalentes]
        if not anteriores:
            continue
        presentes = {requisito.plantilla_id for requisito in hito.requisitos}
        for requisito in anteriores:
            plantilla_id = equivalentes[requisito.plantilla_id].id
            if plantilla_id not in presentes:
                db.add(RequisitoHito(hito_id=hito.id, plantilla_id=plantilla_id))
                presentes.add(plantilla_id)
            db.delete(requisito)
        hitos_actualizados.append(hito)
    db.flush()
    for hito in hitos_actualizados:
        db.expire(hito, ["requisitos"])
