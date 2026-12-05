"""Rutas de consulta, descarga, vista previa y administración de formatos."""
from fastapi import APIRouter, Depends, File, Form, HTTPException, Query, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.core.config import settings
from app.core.security import get_current_user, require_roles
from app.db.database import get_db
from app.db.models import FormatoDescargable, Usuario, utc_now
from app.formatos import (
    MIME_PREVISUALIZABLE,
    eliminar_archivo_formato,
    guardar_archivo_formato,
    parsear_plantilla_id,
    resolver_archivo_formato,
    serializar_formato,
    validar_descripcion,
    validar_titulo,
)

router = APIRouter(prefix="/api/formatos", tags=["Formatos Descargables"])
admin_router = APIRouter(prefix="/api/admin/formatos", tags=["Administración de Formatos"])


@router.get("")
def listar_formatos(
    plantilla_id: int | None = Query(default=None, gt=0),
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    consulta = (
        select(FormatoDescargable)
        .options(
            selectinload(FormatoDescargable.plantilla),
            selectinload(FormatoDescargable.autor),
        )
        .order_by(
            FormatoDescargable.plantilla_id.is_(None),
            FormatoDescargable.titulo.asc(),
            FormatoDescargable.id.desc(),
        )
    )
    if plantilla_id is not None:
        consulta = consulta.where(FormatoDescargable.plantilla_id == plantilla_id)
    formatos = db.scalars(consulta).all()
    return [serializar_formato(formato) for formato in formatos]


@router.get("/{formato_id}/descargar")
def descargar_formato(
    formato_id: int,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    formato = db.get(FormatoDescargable, formato_id)
    if formato is None:
        raise HTTPException(status_code=404, detail="Formato no encontrado.")
    archivo = resolver_archivo_formato(formato, settings.storage_path)
    return FileResponse(
        str(archivo),
        filename=formato.nombre_archivo,
        media_type="application/octet-stream",
    )


@router.get("/{formato_id}/ver")
def ver_formato(
    formato_id: int,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    formato = db.get(FormatoDescargable, formato_id)
    if formato is None:
        raise HTTPException(status_code=404, detail="Formato no encontrado.")
    archivo = resolver_archivo_formato(formato, settings.storage_path)
    ext = (formato.extension or archivo.suffix).lower().lstrip(".")
    if ext not in MIME_PREVISUALIZABLE:
        raise HTTPException(
            status_code=415,
            detail="Este formato no admite vista previa integrada. Use la opción Descargar.",
        )
    if archivo.stat().st_size == 0:
        raise HTTPException(
            status_code=422,
            detail="El archivo está vacío (0 bytes) y no admite vista previa. Use Descargar.",
        )
    return FileResponse(
        str(archivo),
        media_type=MIME_PREVISUALIZABLE[ext],
        filename=formato.nombre_archivo,
        content_disposition_type="inline",
        headers={
            "X-Content-Type-Options": "nosniff",
            "Cache-Control": "private, no-store",
        },
    )


@admin_router.post("")
async def crear_formato(
    titulo: str = Form(...),
    descripcion: str | None = Form(default=None),
    plantilla_id: str | None = Form(default=None),
    archivo: UploadFile = File(...),
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    titulo_limpio = validar_titulo(titulo)
    descripcion_limpia = validar_descripcion(descripcion)
    plantilla_id_val = parsear_plantilla_id(db, plantilla_id)

    limite = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    try:
        contenido = await archivo.read(limite + 1)
        if len(contenido) > limite:
            raise HTTPException(
                status_code=413,
                detail=f"El archivo supera {settings.MAX_UPLOAD_SIZE_MB} MiB.",
            )
        nombre_archivo = archivo.filename or ""
    finally:
        await archivo.close()

    storage = settings.storage_path
    nombre_limpio, ruta, extension, tamano_mb = guardar_archivo_formato(
        nombre_archivo,
        contenido,
        storage,
    )

    formato = FormatoDescargable(
        titulo=titulo_limpio,
        descripcion=descripcion_limpia,
        plantilla_id=plantilla_id_val,
        nombre_archivo=nombre_limpio,
        ruta=ruta,
        extension=extension,
        tamano_mb=tamano_mb,
        subido_por=current_user.id,
    )
    db.add(formato)
    try:
        db.commit()
    except Exception:
        db.rollback()
        eliminar_archivo_formato(ruta, storage)
        raise
    db.refresh(formato)
    return serializar_formato(formato)


@admin_router.put("/{formato_id}")
async def actualizar_formato(
    formato_id: int,
    titulo: str = Form(...),
    descripcion: str | None = Form(default=None),
    plantilla_id: str | None = Form(default=None),
    archivo: UploadFile | None = File(default=None),
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    formato = db.get(FormatoDescargable, formato_id)
    if formato is None:
        raise HTTPException(status_code=404, detail="Formato no encontrado.")

    titulo_limpio = validar_titulo(titulo)
    descripcion_limpia = validar_descripcion(descripcion)
    plantilla_id_val = parsear_plantilla_id(db, plantilla_id)

    nuevo_archivo: tuple[str, bytes] | None = None
    if archivo is not None:
        try:
            if archivo.filename:
                limite = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
                contenido = await archivo.read(limite + 1)
                if len(contenido) > limite:
                    raise HTTPException(
                        status_code=413,
                        detail=f"El archivo supera {settings.MAX_UPLOAD_SIZE_MB} MiB.",
                    )
                nuevo_archivo = (archivo.filename, contenido)
        finally:
            await archivo.close()

    storage = settings.storage_path
    ruta_anterior: str | None = None
    nueva_ruta: str | None = None
    if nuevo_archivo is not None:
        ruta_anterior = formato.ruta
        nombre_limpio, nueva_ruta, extension, tamano_mb = guardar_archivo_formato(
            nuevo_archivo[0],
            nuevo_archivo[1],
            storage,
        )
        formato.nombre_archivo = nombre_limpio
        formato.ruta = nueva_ruta
        formato.extension = extension
        formato.tamano_mb = tamano_mb
        formato.subido_por = current_user.id

    formato.titulo = titulo_limpio
    formato.descripcion = descripcion_limpia
    formato.plantilla_id = plantilla_id_val
    formato.fecha_actualizacion = utc_now()

    try:
        db.commit()
    except Exception:
        db.rollback()
        if nueva_ruta is not None:
            eliminar_archivo_formato(nueva_ruta, storage)
        raise

    if ruta_anterior is not None:
        eliminar_archivo_formato(ruta_anterior, storage)
    db.refresh(formato)
    db.expire(formato, ["plantilla", "autor"])
    return serializar_formato(formato)


@admin_router.delete("/{formato_id}")
def eliminar_formato(
    formato_id: int,
    current_user: Usuario = Depends(require_roles(["admin"])),
    db: Session = Depends(get_db),
):
    formato = db.get(FormatoDescargable, formato_id)
    if formato is None:
        raise HTTPException(status_code=404, detail="Formato no encontrado.")
    ruta = formato.ruta
    db.delete(formato)
    db.commit()
    eliminar_archivo_formato(ruta, settings.storage_path)
    return {"ok": True, "id": formato_id}
