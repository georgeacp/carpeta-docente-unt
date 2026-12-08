from sqlalchemy.orm import Session

from app.catalogo import asegurar_catalogo_semestre, plantillas_para_curso
from app.db.models import Asignacion, Carpeta, CarpetaSeccion, HistorialAccion


def crear_carpeta_para_asignacion(db: Session, asignacion: Asignacion, actor_id: int, *, plantillas=None) -> Carpeta:
    if plantillas is None:
        asegurar_catalogo_semestre(db, asignacion.semestre)
        plantillas = plantillas_para_curso(db, asignacion.curso_id, asignacion.semestre)
    if not plantillas:
        from app.ciclo import ErrorCiclo
        raise ErrorCiclo("El semestre no tiene un catálogo de formatos configurado.", 400)
    carpeta = Carpeta(asignacion_id=asignacion.id)
    db.add(carpeta)
    db.flush()

    for p in plantillas:
        cs = CarpetaSeccion(
            carpeta_id=carpeta.id,
            plantilla_id=p.id,
            estado="pendiente",
        )
        db.add(cs)

    db.add(
        HistorialAccion(
            carpeta_id=carpeta.id,
            usuario_id=actor_id,
            accion="CARPETA_GENERADA",
            detalle=f"Carpeta generada automáticamente con {len(plantillas)} secciones para la sección {asignacion.seccion}.",
        )
    )
    db.flush()
    return carpeta
