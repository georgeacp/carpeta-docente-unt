from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import AwareDatetime, BaseModel, Field
from sqlalchemy.orm import Session

from app import ciclo, prorrogas
from app.core.security import get_current_user, require_roles
from app.db.database import get_db
from app.db.models import Asignacion, Carpeta, Curso, Usuario
from app.db.serializers import serialize_carpeta_detail, serialize_carpetas_summary

router = APIRouter(prefix="/api/revision", tags=["Revisión y Dirección de Escuela"])


class EvaluarDocumentoRequest(BaseModel):
    dictamen: Literal["aprobado", "observado"]
    comentario: str | None = Field(default=None, max_length=5000)


class CrearProrrogaCarpetaRequest(BaseModel):
    hito_id: int
    fecha_limite_nueva: AwareDatetime
    motivo: str = Field(min_length=5, max_length=1000)


@router.get("/carpetas")
def listar_carpetas_revisor(
    semestre_id: int | None = None,
    estado_global: str | None = None,
    curso_id: int | None = None,
    docente_id: int | None = None,
    q: str | None = None,
    pendientes: bool = False,
    current_user: Usuario = Depends(require_roles(["revisor"])),
    db: Session = Depends(get_db),
):
    query = db.query(Carpeta).join(Asignacion).join(Curso).filter(Curso.escuela == current_user.escuela)
    if semestre_id:
        query = query.filter(Asignacion.semestre_id == semestre_id)
    if curso_id:
        query = query.filter(Asignacion.curso_id == curso_id)
    if docente_id:
        query = query.filter(Asignacion.docente_id == docente_id)
    from app.seguimiento import filtrar
    todas = serialize_carpetas_summary(db, query, vista="revision")
    todas = filtrar(todas, q=q)
    items = filtrar(todas, estado_global)
    if pendientes:
        items = [i for i in items if i["seguimiento"]["pendiente_revision"]]
    resumen = {
        "total_carpetas": len(todas),
        "aprobadas": sum(x["estado_ciclo"] == "aprobada" for x in todas),
        "completas_en_revision": sum(x["estado_ciclo"] in ("enviada", "reenviada") for x in todas),
        "observadas": sum(x["estado_ciclo"] == "observada" for x in todas),
        "en_progreso": sum(x["estado_ciclo"] in ("borrador", "en_progreso") for x in todas),
        "vencidas": sum(x["metricas"]["vencida"] for x in todas),
        "promedio_avance": round(sum(x["metricas"]["porcentaje_avance"] for x in todas) / len(todas)) if todas else 0,
        "hitos_vencidos_sin_presentacion": sum(x["seguimiento"]["hitos_vencidos_sin_presentacion"] for x in todas),
        "entregas_tardias": sum(x["seguimiento"]["entregas_tardias"] for x in todas),
    }
    return {"resumen": resumen, "carpetas": items}


@router.put("/entregas/{entrega_id}/documentos/{detalle_id}")
def evaluar_documento(
    entrega_id: int,
    detalle_id: int,
    payload: EvaluarDocumentoRequest,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entrega = ciclo.evaluar(db, entrega_id, detalle_id, current_user, payload.dictamen, payload.comentario)
    return serialize_carpeta_detail(db.get(Carpeta, entrega.carpeta_id), incluir_evaluaciones_pendientes=True)


@router.post("/entregas/{entrega_id}/dictamen")
def concluir_entrega(
    entrega_id: int,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    entrega = ciclo.concluir(db, entrega_id, current_user)
    return serialize_carpeta_detail(db.get(Carpeta, entrega.carpeta_id), incluir_evaluaciones_pendientes=True)


@router.post("/carpetas/{carpeta_id}/prorrogas")
def otorgar_prorroga_carpeta(
    carpeta_id: int,
    payload: CrearProrrogaCarpetaRequest,
    current_user: Usuario = Depends(require_roles(["revisor"])),
    db: Session = Depends(get_db),
):
    prorrogas.otorgar_prorroga(
        db,
        hito_id=payload.hito_id,
        fecha_limite_nueva=payload.fecha_limite_nueva,
        motivo=payload.motivo,
        usuario=current_user,
        carpeta_id=carpeta_id,
    )
    return serialize_carpeta_detail(db.get(Carpeta, carpeta_id), incluir_evaluaciones_pendientes=True)


@router.patch("/secciones/{seccion_id}/estado", deprecated=True)
@router.post("/secciones/{seccion_id}/observaciones", deprecated=True)
def revision_sin_entrega(seccion_id: int, current_user: Usuario = Depends(get_current_user)):
    raise HTTPException(status_code=410, detail="Revise una entrega formal y concluya su dictamen integral.")
