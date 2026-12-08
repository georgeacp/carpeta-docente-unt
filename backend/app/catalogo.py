"""Catálogo de la Carta Circular 005-2026 para las semanas 01 a 08."""
from sqlalchemy import or_, select, text
from sqlalchemy.orm import selectinload

from app.db.ciclo import CambioConfiguracion, ConfiguracionCurso, HitoEntrega, RequisitoHito
from app.db.models import (
    Asignacion, Carpeta, CarpetaSeccion, FormatoOficial, Inicializacion, PlantillaSeccion, PlantillaSemestre, Semestre,
)

SEMESTRE_OFICIAL = "2026-II"
POR_CURSO = "Un formato por cada curso, con el nombre de cada experiencia curricular."
FORMATOS = (
    ("informacion_general", "INFORMACIÓN GENERAL", "Un formato por cada experiencia curricular.", "pdf,docx"),
    ("carga_horaria", "DECLARACIÓN DE CARGA HORARIA 2026-II", "Solicitarlo en secretaría del departamento.", "pdf,docx"),
    ("silabo", "SILABO POR COMPETENCIAS (SUV), OBJETIVOS (SGA)", None, "pdf,docx"),
    ("socializacion", "(F2) SOCIALIZACIÓN DE SILABO", POR_CURSO, "pdf,docx,xlsx"),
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

def plantillas_oficiales(db, semestre):
    consulta = select(PlantillaSeccion).order_by(PlantillaSeccion.orden, PlantillaSeccion.id)
    if semestre.nombre == SEMESTRE_OFICIAL:
        consulta = consulta.join(FormatoOficial)
    else:
        consulta = consulta.join(PlantillaSemestre).where(PlantillaSemestre.semestre_id == semestre.id)
    return db.scalars(consulta.options(
        selectinload(PlantillaSeccion.formato_oficial),
        selectinload(PlantillaSeccion.plantilla_semestre).selectinload(PlantillaSemestre.base),
    )).all()


def asegurar_catalogo_semestre(db, semestre):
    if semestre.nombre == SEMESTRE_OFICIAL or plantillas_oficiales(db, semestre):
        return
    for orden, (codigo, nombre, descripcion, tipos) in enumerate(FORMATOS, 1):
        if db.get(FormatoOficial, codigo) is not None:
            if codigo == "carga_horaria":
                nombre = f"DECLARACIÓN DE CARGA HORARIA {semestre.nombre}"
            db.add(PlantillaSemestre(
                semestre_id=semestre.id,
                codigo=codigo,
                plantilla=PlantillaSeccion(
                    nombre=nombre, descripcion=descripcion, orden=orden,
                    obligatoria=True, tipos_permitidos=tipos,
                ),
            ))
    db.flush()


def plantilla_en_uso(plantilla_id):
    return or_(
        select(CarpetaSeccion.id).where(CarpetaSeccion.plantilla_id == plantilla_id).correlate_except(CarpetaSeccion).exists(),
        select(RequisitoHito.plantilla_id).where(RequisitoHito.plantilla_id == plantilla_id).correlate_except(RequisitoHito).exists(),
    )


def _plantillas_anteriores(db, curso_id, semestre_id):
    ids = (
        select(CarpetaSeccion.plantilla_id)
        .join(Carpeta).join(Asignacion)
        .where(Asignacion.curso_id == curso_id, Asignacion.semestre_id == semestre_id)
        .union(select(RequisitoHito.plantilla_id).join(HitoEntrega).where(
            HitoEntrega.curso_id == curso_id, HitoEntrega.semestre_id == semestre_id,
        ))
    )
    return db.scalars(
        select(PlantillaSeccion).where(PlantillaSeccion.id.in_(ids))
        .order_by(PlantillaSeccion.orden, PlantillaSeccion.id)
    ).all()


def plantillas_para_curso(db, curso_id, semestre):
    vigentes = plantillas_oficiales(db, semestre)
    anteriores = _plantillas_anteriores(db, curso_id, semestre.id)
    if anteriores and not any(p.codigo_oficial for p in anteriores):
        return anteriores
    if vigentes:
        return vigentes
    # Compatibilidad con bases anteriores a la inicialización del catálogo.
    return db.scalars(select(PlantillaSeccion).where(
        ~PlantillaSeccion.formato_oficial.has(), ~PlantillaSeccion.plantilla_semestre.has(),
    ).order_by(PlantillaSeccion.orden, PlantillaSeccion.id)).all()


def configuracion_guardada(db, curso_id, semestre_id):
    return db.scalar(select(CambioConfiguracion.id).filter_by(curso_id=curso_id, semestre_id=semestre_id).limit(1)) is not None


def requisitos_oficiales(db, curso_id, semestre_id):
    return db.scalar(
        select(RequisitoHito.plantilla_id).join(HitoEntrega).join(
            FormatoOficial, FormatoOficial.plantilla_id == RequisitoHito.plantilla_id
        ).where(HitoEntrega.curso_id == curso_id, HitoEntrega.semestre_id == semestre_id).limit(1)
    ) is not None


def secciones_vigentes(carpeta):
    oficiales = [s for s in carpeta.secciones if s.plantilla.codigo_oficial]
    return oficiales or carpeta.secciones


def bloquear_escrituras_catalogo(db):
    """Coordina la selección de plantillas con la migración, hasta el fin de la transacción."""
    db.execute(text("SELECT pg_advisory_xact_lock(460052026)"))


def inicializar_catalogo(db):
    from app.configuracion import tiene_evidencia

    bloquear_escrituras_catalogo(db)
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
    # Admitir la extensión distribuida sin sobrescribir ediciones posteriores.
    if db.get(Inicializacion, "catalogo-f2-xlsx") is None:
        socializacion = oficiales["socializacion"].plantilla
        if socializacion.tipos_permitidos == "pdf,docx":
            socializacion.tipos_permitidos = "pdf,docx,xlsx"
        db.add(Inicializacion(clave="catalogo-f2-xlsx"))
    for semestre in db.scalars(select(Semestre)).all():
        asegurar_catalogo_semestre(db, semestre)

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
