"""Catálogo de la Carta Circular 005-2026 para las semanas 01 a 08."""
from sqlalchemy import select, text
from sqlalchemy.orm import selectinload

from app.db.ciclo import CambioConfiguracion, ConfiguracionCurso, HitoEntrega, RequisitoHito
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

SECCIONES_UNT = [
    {
        "orden": 1,
        "nombre": "1. Datos del docente y carga horaria",
        "descripcion": "Ficha curricular resumida, horario oficial y resolución de carga lectiva y no lectiva visada por el Departamento Académico.",
        "obligatoria": True,
        "tipos_permitidos": "pdf,docx",
    },
    {
        "orden": 2,
        "nombre": "2. Sílabo por competencias visado",
        "descripcion": "Sílabo oficial en formato UNT alineado al currículo vigente, firmado por el docente y visado por la Dirección de Escuela.",
        "obligatoria": True,
        "tipos_permitidos": "pdf,docx",
    },
    {
        "orden": 3,
        "nombre": "3. Plan de sesiones y avance de contenidos",
        "descripcion": "Cronograma detallado de las 16 semanas lectivas y registro de cumplimiento porcentual por unidad.",
        "obligatoria": True,
        "tipos_permitidos": "pdf,docx,xlsx",
    },
    {
        "orden": 4,
        "nombre": "4. Registro de asistencia de estudiantes",
        "descripcion": "Reporte consolidado de asistencia por unidad académica exportado del SUV o plantilla oficial.",
        "obligatoria": True,
        "tipos_permitidos": "pdf,xlsx",
    },
    {
        "orden": 5,
        "nombre": "5. Registro de notas y registro auxiliar",
        "descripcion": "Actas promocionales y registro auxiliar detallado de evaluaciones continuas y de unidad.",
        "obligatoria": True,
        "tipos_permitidos": "pdf,xlsx",
    },
    {
        "orden": 6,
        "nombre": "6. Instrumentos de evaluación (exámenes, rúbricas, listas de cotejo)",
        "descripcion": "Exámenes parciales/finales aplicados, rúbricas de proyectos y matrices de evaluación por resultados del estudiante.",
        "obligatoria": True,
        "tipos_permitidos": "pdf,docx,xlsx",
    },
    {
        "orden": 7,
        "nombre": "7. Material didáctico empleado",
        "descripcion": "Guías de laboratorio, diapositivas de cátedra, lecturas seleccionadas y recursos publicados en el Aula Virtual UNT.",
        "obligatoria": True,
        "tipos_permitidos": "pdf,docx,png,jpg",
    },
    {
        "orden": 8,
        "nombre": "8. Evidencias de estudiantes (muestras de trabajos)",
        "descripcion": "Muestras representativas (nota alta, promedio y baja) de informes, proyectos integradores o exámenes calificados.",
        "obligatoria": True,
        "tipos_permitidos": "pdf,docx,png,jpg",
    },
    {
        "orden": 9,
        "nombre": "9. Informe final del curso y mejora continua",
        "descripcion": "Análisis estadístico de aprobados/desaprobados, logro de competencias, dificultades encontradas y plan de mejora.",
        "obligatoria": True,
        "tipos_permitidos": "pdf,docx",
    },
    {
        "orden": 10,
        "nombre": "10. Tutoría, investigación formativa y RSU (si aplica)",
        "descripcion": "Evidencias de consejería académica, vinculación con proyectos de Responsabilidad Social Universitaria o I+D.",
        "obligatoria": False,
        "tipos_permitidos": "pdf,docx,png,jpg",
    },
]


def plantillas_para_semestre(db, nombre):
    consulta = select(PlantillaSeccion).options(selectinload(PlantillaSeccion.formato_oficial))
    consulta = consulta.order_by(PlantillaSeccion.orden, PlantillaSeccion.id)
    oficiales = PlantillaSeccion.formato_oficial.has()
    if nombre == SEMESTRE_OFICIAL:
        vigentes = db.scalars(consulta.where(oficiales)).all()
        if vigentes:
            return vigentes
    return db.scalars(consulta.where(~oficiales)).all()


def plantillas_para_curso(db, curso_id, semestre):
    if semestre.nombre == SEMESTRE_OFICIAL:
        # Las nuevas asignaciones de un curso que conserva carpetas anteriores
        # necesitan las mismas plantillas que sus requisitos congelados.
        tiene_formatos = Carpeta.secciones.any(
            CarpetaSeccion.plantilla.has(PlantillaSeccion.formato_oficial.has())
        )
        anterior = select(Carpeta.id).join(Carpeta.asignacion).where(
            Asignacion.curso_id == curso_id, Asignacion.semestre_id == semestre.id,
            Carpeta.secciones.any(), ~tiene_formatos,
        )
        if db.scalar(anterior.limit(1)) is not None:
            return plantillas_para_semestre(db, None)
        if configuracion_guardada(db, curso_id, semestre.id) and not requisitos_oficiales(db, curso_id, semestre.id):
            return plantillas_para_semestre(db, None)
    return plantillas_para_semestre(db, semestre.nombre)


def configuracion_guardada(db, curso_id, semestre_id):
    return db.scalar(select(CambioConfiguracion.id).filter_by(curso_id=curso_id, semestre_id=semestre_id).limit(1)) is not None


def requisitos_oficiales(db, curso_id, semestre_id):
    return db.scalar(
        select(RequisitoHito.plantilla_id).join(HitoEntrega).join(
            FormatoOficial, FormatoOficial.plantilla_id == RequisitoHito.plantilla_id
        ).where(HitoEntrega.curso_id == curso_id, HitoEntrega.semestre_id == semestre_id).limit(1)
    ) is not None


def secciones_vigentes(carpeta):
    oficiales = [s for s in carpeta.secciones if s.plantilla.formato_oficial]
    return oficiales or carpeta.secciones


def bloquear_escrituras_catalogo(db):
    """Coordina la selección de plantillas con la migración, hasta el fin de la transacción."""
    dialecto = db.get_bind().dialect.name
    if dialecto == "postgresql":
        db.execute(text("SELECT pg_advisory_xact_lock(460052026)"))
    elif dialecto == "sqlite":
        conexion = db.connection()
        if not conexion.connection.driver_connection.in_transaction:
            conexion.exec_driver_sql("BEGIN IMMEDIATE")


def inicializar_catalogo(db):
    from app.configuracion import tiene_evidencia

    bloquear_escrituras_catalogo(db)
    if db.scalar(select(PlantillaSeccion.id).where(~PlantillaSeccion.formato_oficial.has()).limit(1)) is None:
        for item in SECCIONES_UNT:
            db.add(PlantillaSeccion(**item))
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
    bloqueos = {}
    controles = {}
    guardadas = {}

    def bloqueado(curso_id, semestre_id):
        oferta = (curso_id, semestre_id)
        if oferta not in bloqueos:
            control = db.get(ConfiguracionCurso, oferta, with_for_update=True)
            controles[oferta] = control
            bloqueos[oferta] = bool(control and control.bloqueada) or tiene_evidencia(db, *oferta)
            guardadas[oferta] = configuracion_guardada(db, *oferta)
        return bloqueos[oferta]

    for carpeta in db.scalars(
        select(Carpeta).join(Asignacion).join(Semestre).where(Semestre.nombre == SEMESTRE_OFICIAL)
        .options(selectinload(Carpeta.asignacion), selectinload(Carpeta.secciones))
    ):
        asignacion = carpeta.asignacion
        oferta = (asignacion.curso_id, asignacion.semestre_id)
        if bloqueado(*oferta) or (guardadas[oferta] and not requisitos_oficiales(db, *oferta)):
            continue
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
    ids_oficiales = {formato.plantilla_id for formato in oficiales.values()}
    for hito in db.scalars(
        select(HitoEntrega).join(Semestre).where(Semestre.nombre == SEMESTRE_OFICIAL)
        .options(selectinload(HitoEntrega.requisitos))
    ):
        oferta = (hito.curso_id, hito.semestre_id)
        if bloqueado(*oferta) or guardadas[oferta]:
            continue
        presentes = {requisito.plantilla_id for requisito in hito.requisitos}
        vigentes = (presentes & ids_oficiales) | {
            equivalentes[id_plantilla].id for id_plantilla in presentes & equivalentes.keys()
        }
        if hito.codigo == "cierre" or (hito.codigo == "seguimiento" and not vigentes):
            vigentes = ids_oficiales
        elif not vigentes:
            vigentes = {oficiales[codigo].plantilla_id for codigo in FORMATOS_INICIO}
        if vigentes != presentes:
            for requisito in hito.requisitos:
                if requisito.plantilla_id not in vigentes:
                    db.delete(requisito)
            for plantilla_id in vigentes - presentes:
                db.add(RequisitoHito(hito_id=hito.id, plantilla_id=plantilla_id))
            hitos_actualizados.append(hito)
    for oferta in {(hito.curso_id, hito.semestre_id) for hito in hitos_actualizados}:
        control = controles.get(oferta)
        if control is None:
            control = ConfiguracionCurso(curso_id=oferta[0], semestre_id=oferta[1], bloqueada=False)
            db.add(control)
            db.flush()
        control.version += 1
    db.flush()
    for hito in hitos_actualizados:
        db.expire(hito, ["requisitos"])
