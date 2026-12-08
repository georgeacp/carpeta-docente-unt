"""Lógica de dominio y carga local para formatos descargables institucionales."""
from pathlib import Path
import unicodedata
from uuid import uuid4

from fastapi import HTTPException
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.catalogo import bloquear_escrituras_catalogo
from app.core.config import settings
from app.db.models import FormatoDescargable, FormatoOficial, Inicializacion, PlantillaSeccion, Usuario
from app.db.serializers import iso_utc

EXTENSIONES_PERMITIDAS = {"pdf", "docx", "xlsx", "pptx", "doc", "xls"}
MIME_PREVISUALIZABLE = {"pdf": "application/pdf"}
SUBDIR_FORMATOS = "formatos"
IMPORTACION_INICIAL_FORMATOS = "formatos_locales"
DEFAULT_LOCAL_FORMATOS_DIR = Path(__file__).resolve().parents[2] / "docs" / "local" / "formatos"
DESCRIPCION_ARCHIVO_VACIO = "Plantilla en blanco (0 B) disponible para descarga o reemplazo."

FORMATOS_LOCALES_MAP: dict[str, tuple[str, str]] = {
    unicodedata.normalize("NFC", nombre): datos
    for nombre, datos in {
        "FORMATO INFORMACIÓN GENERAL (DOCENTE).docx": (
            "informacion_general",
            "Formato de Información General (Docente)",
        ),
        "SILABO POR COMPETENCIA (SUV), OBJETIVOS (SGA).docx": (
            "silabo",
            "Sílabo por Competencias (SUV), Objetivos (SGA)",
        ),
        "F2 Socialización de sílabo.xlsx": (
            "socializacion",
            "F2 - Socialización de sílabo",
        ),
        "F3 Asistencia del estudiante.xlsx": (
            "asistencia",
            "F3 - Asistencia del estudiante",
        ),
        "F4 Reporte de Calificaciones.xlsx": (
            "calificaciones",
            "F4 - Reporte de calificaciones",
        ),
        "FORMATO GUÍA DE APRENDIZAJE .docx": (
            "guias",
            "Formato de Guía de Aprendizaje",
        ),
        "INSTRUMENTOS DE EVALUACIÓN.docx": (
            "instrumentos",
            "Instrumentos de Evaluación",
        ),
        "EVIDENCIAS DE OVA (Objetivos, virtuales de aprendisaje) (PPT, lectura, videos, textos, infografías, organizadores visuales, etc.).docx": (
            "ova",
            "Evidencias de OVA (Objetivos Virtuales de Aprendizaje)",
        ),
        "FORMATO NIVEL DE AVANCE SILABICO  (FAC-1).docx": (
            "avance_silabico",
            "Formato Nivel de Avance Silábico (FAC-1)",
        ),
    }.items()
}


def validar_titulo(raw: str) -> str:
    titulo = (raw or "").strip()
    if len(titulo) < 2 or len(titulo) > 200:
        raise HTTPException(
            status_code=400,
            detail="El título debe tener entre 2 y 200 caracteres.",
        )
    if any(unicodedata.category(c) == "Cc" for c in titulo):
        raise HTTPException(
            status_code=400,
            detail="El título contiene caracteres de control no válidos.",
        )
    return titulo


def validar_descripcion(raw: str | None) -> str | None:
    if raw is None:
        return None
    descripcion = raw.strip()
    if not descripcion:
        return None
    if len(descripcion) > 2000:
        raise HTTPException(
            status_code=400,
            detail="La descripción no puede superar los 2000 caracteres.",
        )
    if any(unicodedata.category(c) == "Cc" and c not in ("\n", "\r", "\t") for c in descripcion):
        raise HTTPException(
            status_code=400,
            detail="La descripción contiene caracteres de control no válidos.",
        )
    return descripcion


def parsear_plantilla_id(db: Session, raw: int | str | None) -> int | None:
    if raw is None:
        return None
    if isinstance(raw, bool):
        raise HTTPException(status_code=400, detail="Identificador de ítem documental inválido.")
    if isinstance(raw, str):
        texto = raw.strip()
        if not texto:
            return None
        try:
            plantilla_id = int(texto)
        except ValueError as error:
            raise HTTPException(status_code=400, detail="Identificador de ítem documental inválido.") from error
    elif isinstance(raw, int):
        plantilla_id = raw
    else:
        raise HTTPException(status_code=400, detail="Identificador de ítem documental inválido.")

    if plantilla_id <= 0:
        raise HTTPException(status_code=400, detail="Identificador de ítem documental inválido.")
    if db.get(PlantillaSeccion, plantilla_id) is None:
        raise HTTPException(status_code=404, detail="Ítem documental no encontrado.")
    return plantilla_id


def guardar_archivo_formato(
    nombre_archivo: str,
    contenido: bytes,
    storage: Path,
) -> tuple[str, str, str, float]:
    nombre_limpio = Path(nombre_archivo or "").name
    if any(unicodedata.category(c) == "Cc" for c in nombre_limpio):
        raise HTTPException(
            status_code=400,
            detail="El nombre del archivo contiene caracteres no válidos.",
        )

    sufijo = Path(nombre_limpio).suffix
    extension = sufijo.lower().lstrip(".")
    if extension not in EXTENSIONES_PERMITIDAS:
        raise HTTPException(
            status_code=400,
            detail="Extensión no permitida. Formatos aceptados: PDF, DOCX, XLSX, PPTX, DOC, XLS.",
        )

    limite_bytes = settings.MAX_UPLOAD_SIZE_MB * 1024 * 1024
    if len(contenido) > limite_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"El archivo supera {settings.MAX_UPLOAD_SIZE_MB} MiB.",
        )

    raiz = Path(storage).resolve()
    directorio = (raiz / SUBDIR_FORMATOS).resolve()
    if not directorio.is_relative_to(raiz):
        raise HTTPException(status_code=400, detail="Ruta de almacenamiento inválida.")
    directorio.mkdir(parents=True, exist_ok=True)

    nombre_interno = f"{uuid4().hex}.{extension}"
    destino = (directorio / nombre_interno).resolve()
    if not destino.is_relative_to(raiz):
        raise HTTPException(status_code=400, detail="Ruta de archivo inválida.")

    creado = False
    try:
        with destino.open("xb") as archivo_destino:
            creado = True
            archivo_destino.write(contenido)
    except Exception:
        if creado:
            destino.unlink(missing_ok=True)
        raise

    tamano_mb = len(contenido) / (1024 * 1024)
    if len(nombre_limpio) > 255:
        nombre_limpio = nombre_limpio[:255 - len(sufijo)] + sufijo
    return nombre_limpio, f"{SUBDIR_FORMATOS}/{nombre_interno}", extension, tamano_mb


def eliminar_archivo_formato(ruta: str, storage: Path) -> None:
    if not ruta:
        return
    raiz = Path(storage).resolve()
    archivo = (raiz / ruta).resolve()
    if archivo.is_relative_to(raiz) and archivo.is_file():
        archivo.unlink(missing_ok=True)


def resolver_archivo_formato(formato: FormatoDescargable, storage: Path) -> Path:
    raiz = Path(storage).resolve()
    archivo = (raiz / formato.ruta).resolve()
    if not archivo.is_relative_to(raiz) or not archivo.is_file():
        raise HTTPException(status_code=404, detail="El archivo del formato no está disponible.")
    return archivo


def serializar_formato(formato: FormatoDescargable) -> dict:
    archivo_vacio = (formato.tamano_mb or 0.0) <= 0
    extension = (formato.extension or "").lower()
    previsualizable = (extension in MIME_PREVISUALIZABLE) and (not archivo_vacio)
    return {
        "id": formato.id,
        "titulo": formato.titulo,
        "descripcion": formato.descripcion,
        "plantilla_id": formato.plantilla_id,
        "plantilla_nombre": formato.plantilla.nombre if formato.plantilla else None,
        "nombre_archivo": formato.nombre_archivo,
        "extension": formato.extension,
        "tamano_mb": formato.tamano_mb,
        "archivo_vacio": archivo_vacio,
        "previsualizable": previsualizable,
        "subido_por": formato.autor.nombre if formato.autor else "Administración",
        "fecha_creacion": iso_utc(formato.fecha_creacion),
        "fecha_actualizacion": iso_utc(formato.fecha_actualizacion),
    }


def formato_descargable_disponible(formato, storage):
    try:
        return resolver_archivo_formato(formato, storage).stat().st_size > 0
    except (HTTPException, OSError):
        return False


def _resolver_autor_seed(db: Session, subido_por: int | None) -> int | None:
    if subido_por is not None:
        return subido_por
    admin_id = db.scalar(
        select(Usuario.id)
        .where(Usuario.rol == "admin", Usuario.activo.is_(True))
        .order_by(Usuario.id.asc())
        .limit(1)
    )
    if admin_id is not None:
        return admin_id
    return db.scalar(select(Usuario.id).order_by(Usuario.id.asc()).limit(1))


def importar_formatos_locales(
    db: Session,
    origen: Path | None = None,
    storage: Path | None = None,
    subido_por: int | None = None,
    *,
    inicial: bool = False,
) -> dict:
    sin_importar = {"importados": 0, "omitidos": 0, "vacios": 0}
    if inicial:
        bloquear_escrituras_catalogo(db)
        if db.get(Inicializacion, IMPORTACION_INICIAL_FORMATOS) is not None:
            db.commit()
            return sin_importar
        # Una instalación anterior con formatos ya tiene un catálogo propio.
        if db.scalar(select(FormatoDescargable.id).limit(1)) is not None:
            db.add(Inicializacion(clave=IMPORTACION_INICIAL_FORMATOS))
            db.commit()
            return sin_importar

    carpeta_origen = Path(origen) if origen is not None else DEFAULT_LOCAL_FORMATOS_DIR
    if not carpeta_origen.exists() or not carpeta_origen.is_dir():
        if inicial:
            db.commit()
        return sin_importar

    autor_id = _resolver_autor_seed(db, subido_por)
    if autor_id is None:
        if inicial:
            db.commit()
        return sin_importar

    destino_storage = Path(storage) if storage is not None else settings.storage_path
    oficiales_por_codigo = dict(
        db.execute(select(FormatoOficial.codigo, FormatoOficial.plantilla_id)).all()
    )
    existentes = set(db.scalars(select(FormatoDescargable.nombre_archivo)).all())

    importados = 0
    omitidos = 0
    vacios = 0
    rutas_escritas: list[str] = []

    try:
        for item in sorted(carpeta_origen.iterdir(), key=lambda p: p.name):
            if not item.is_file():
                continue
            extension = item.suffix.lower().lstrip(".")
            if extension not in EXTENSIONES_PERMITIDAS:
                continue

            nombre_archivo = item.name[:255]
            if nombre_archivo in existentes:
                omitidos += 1
                continue

            clave = unicodedata.normalize("NFC", item.name)
            mapeo = FORMATOS_LOCALES_MAP.get(clave)
            if mapeo is not None:
                codigo, titulo = mapeo
                plantilla_id = oficiales_por_codigo.get(codigo)
            else:
                plantilla_id = None
                titulo_base = item.stem.strip()
                titulo = (titulo_base if len(titulo_base) >= 2 else nombre_archivo)[:200]

            contenido = item.read_bytes()
            archivo_vacio = len(contenido) == 0
            descripcion = DESCRIPCION_ARCHIVO_VACIO if archivo_vacio else None

            nombre_limpio, ruta, ext_guardada, tamano_mb = guardar_archivo_formato(
                nombre_archivo,
                contenido,
                destino_storage,
            )
            rutas_escritas.append(ruta)

            db.add(
                FormatoDescargable(
                    titulo=titulo,
                    descripcion=descripcion,
                    plantilla_id=plantilla_id,
                    nombre_archivo=nombre_limpio,
                    ruta=ruta,
                    extension=ext_guardada,
                    tamano_mb=tamano_mb,
                    subido_por=autor_id,
                )
            )
            existentes.add(nombre_limpio)
            importados += 1
            if archivo_vacio:
                vacios += 1

        if inicial:
            db.add(Inicializacion(clave=IMPORTACION_INICIAL_FORMATOS))
        if inicial or importados > 0:
            db.commit()
    except Exception:
        db.rollback()
        for ruta_escrita in rutas_escritas:
            eliminar_archivo_formato(ruta_escrita, destino_storage)
        raise

    return {"importados": importados, "omitidos": omitidos, "vacios": vacios}


if __name__ == "__main__":
    from app.catalogo import inicializar_catalogo
    from app.db.database import SessionLocal, inicializar_esquema

    inicializar_esquema()
    with SessionLocal() as db:
        inicializar_catalogo(db)
        resumen = importar_formatos_locales(db)
        if resumen["importados"] == 0:
            db.commit()
    print(f"Formatos locales procesados: {resumen}")
