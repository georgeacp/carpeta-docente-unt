"""Carga bajo demanda el historial ficticio del MVP en la base Aiven indicada."""

import argparse
from contextlib import contextmanager
from datetime import date, datetime, time, timedelta, timezone
from io import BytesIO
from pathlib import Path
import re
from secrets import token_urlsafe
from shutil import copyfileobj
from tempfile import TemporaryDirectory
from zoneinfo import ZoneInfo

from reportlab.lib.pagesizes import A4
from reportlab.pdfgen.canvas import Canvas
from sqlalchemy import func, select, text

from app import ciclo
from app.catalogo import bloquear_escrituras_catalogo, secciones_vigentes
from app.configuracion import utc
from app.core.config import settings
from app.core.security import get_password_hash, rotar_sesion_usuario, verify_password
from app.db.ciclo import Entrega, HitoEntrega
from app.db.database import ACTIVE_DB_ENGINE, SessionLocal, engine
from app.db.models import Asignacion, Carpeta, CarpetaSeccion, Curso, Documento, Inicializacion, Semestre, Usuario
from app.db.seed import crear_carpeta_para_asignacion


LOTE = "demo-mvp-historico-v1"
MARCA_CARPETA = f"{LOTE}:carpeta:"
VARIACION = "demo-mvp-historico-variacion-v1"
MARCA_VARIACION = f"{VARIACION}:carpeta:"
CODIGO_COMPARACION = "DEMO-COMPARA"
PREFIJO_ANTERIOR = "DEMO-MVP-"
ACCESO = "demo-mvp-acceso.txt"
ESCUELA = "Ingeniería de Sistemas"
LIMA = ZoneInfo("America/Lima")
CUENTAS = (
    ("direccion", "direccion.sistemas@example.test", "Dirección de Escuela", "revisor"),
    ("docente1", "lucia.campos.rojas.cpd01@unitru.edu.pe", "Lucía Campos Rojas", "docente"),
    ("docente2", "martin.salas.nunez.cpd02@unitru.edu.pe", "Martín Salas Núñez", "docente"),
    ("docente3", "elena.leon.vega.cpd03@unitru.edu.pe", "Elena León Vega", "docente"),
    ("docente4", "javier.soto.paredes.cpd04@unitru.edu.pe", "Javier Soto Paredes", "docente"),
)
CURSOS = (
    ("SIS-204", "Programación y resolución de problemas", 2),
    ("SIS-406", "Bases de datos", 4),
    ("SIS-608", "Ingeniería de software", 6),
    ("SIS-810", "Sistemas distribuidos", 8),
)
HISTORICOS = (
    ("cierre", "aprobada"),
    ("cierre", "tardia"),
    ("cierre", "aprobada"),
    ("seguimiento", "observada"),
    ("inicio", "subsanada"),
    ("seguimiento", "aprobada"),
    ("seguimiento", "parcial"),
    ("inicio", "pendiente"),
)
VIGENTE = (
    ("inicio", "borrador"),
    ("seguimiento", "parcial"),
    ("cierre", "pendiente"),
    ("inicio", "pendiente"),
    ("seguimiento", "observada"),
    ("inicio", "reenviada"),
)
ESCENARIOS_COMPARACION = (
    (("cierre", "aprobada"),),
    (("inicio", "pendiente"), ("cierre", "tardia")),
    (("seguimiento", "reenviada"), ("inicio", "parcial"), ("cierre", "pendiente")),
)


def _periodos(db, activo):
    try:
        anio, ciclo_activo = activo.nombre.split("-")
        ordinal = int(anio) * 2 + ("I", "II").index(ciclo_activo)
    except ValueError as error:
        raise ValueError("El semestre activo debe tener un nombre como 2026-II.") from error
    for anterior in range(ordinal - 3, ordinal):
        anio_anterior, ciclo_anterior = divmod(anterior, 2)
        nombre = f"{anio_anterior}-{('I', 'II')[ciclo_anterior]}"
        semestre = db.scalar(select(Semestre).where(Semestre.nombre == nombre))
        if semestre is None:
            inicio, fin = (
                (date(anio_anterior, 4, 1), date(anio_anterior, 7, 31))
                if ciclo_anterior == 0
                else (date(anio_anterior, 8, 15), date(anio_anterior, 12, 20))
            )
            cierre = datetime.combine(fin, time(23, 59), LIMA).astimezone(timezone.utc)
            semestre = Semestre(
                nombre=nombre, inicio=inicio, fin=fin,
                fecha_limite=cierre.replace(tzinfo=None), activo=False,
            )
            db.add(semestre)
            db.flush()
        yield semestre, HISTORICOS
    yield activo, VIGENTE


def _crear_catalogo(db, staging, fecha):
    accesos = []
    usuarios = []
    for _, email, nombre, cargo in CUENTAS:
        clave = token_urlsafe(24)
        usuarios.append(Usuario(
            nombre=nombre, email=email, password_hash=get_password_hash(clave),
            rol=cargo, escuela=ESCUELA, activo=True, fecha_creacion=fecha,
        ))
        accesos.append(f"{email}   {clave}")
    cursos = [
        Curso(codigo=codigo, nombre=nombre, escuela=ESCUELA, ciclo=nivel)
        for codigo, nombre, nivel in CURSOS
    ]
    db.add_all(usuarios + cursos)
    db.flush()
    (staging / ACCESO).write_text(
        "Cuentas ficticias del MVP\n\nCorreo y contraseña\n\n" + "\n".join(accesos) + "\n",
        encoding="utf-8",
    )
    return usuarios[0], usuarios[1:], cursos


def _pdf(asignacion, titulo, fecha, version):
    archivo = BytesIO()
    pdf = Canvas(archivo, pagesize=A4)
    pdf.setTitle(f"DEMO - {titulo}")
    pdf.setFont("Helvetica-Bold", 16)
    pdf.drawString(48, 775, "Carpeta Docente UNT | Evidencia ficticia")
    pdf.setFont("Helvetica", 10)
    pdf.drawString(48, 746, f"{asignacion.semestre.nombre} | {asignacion.curso.nombre} | {asignacion.seccion}")
    pdf.drawString(48, 728, f"{asignacion.docente.nombre} | {fecha.astimezone(LIMA):%d/%m/%Y} | Versión {version}")
    texto = pdf.beginText(48, 698)
    for linea in (
        titulo,
        "",
        "Documento de demostración para verificar la carga y revisión de evidencias.",
        "La actividad ficticia incluye una guía, un ejemplo y un registro de resultados.",
        "La revisión evalúa la claridad de la actividad y la descripción de los resultados.",
    ):
        texto.textLine(linea)
    pdf.drawText(texto)
    pdf.save()
    return archivo.getvalue()


def _evidencia(db, carpeta, seccion, fecha, storage, version=1):
    asignacion = carpeta.asignacion
    nombre = f"demo-item-{seccion.plantilla.orden:02}-v{version}.pdf"
    ciclo.cargar(
        db, seccion.id, asignacion.docente, nombre,
        _pdf(asignacion, seccion.plantilla.nombre, fecha, version), storage, fecha=fecha,
    )


def _dictamen(db, entrega, director, fecha, *, observar=False):
    observado = None
    for indice, detalle in enumerate(entrega.detalles):
        if observar and indice == 0:
            observado = detalle.seccion_id
            ciclo.evaluar(db, entrega.id, detalle.id, director, "observado",
                          "Completar la descripción de la actividad y sus resultados.", fecha=fecha)
        else:
            ciclo.evaluar(db, entrega.id, detalle.id, director, "aprobado", fecha=fecha)
    ciclo.concluir(db, entrega.id, director, fecha=fecha + timedelta(minutes=10))
    return observado


def _configurar_hitos(db, carpeta, inicio):
    ciclo.inicializar_carpeta(db, carpeta)
    asignacion = carpeta.asignacion
    hitos = {
        hito.codigo: hito
        for hito in db.scalars(select(HitoEntrega).where(
            HitoEntrega.curso_id == asignacion.curso_id, HitoEntrega.semestre_id == asignacion.semestre_id,
        ))
    }
    cierre = utc(hitos["cierre"].fecha_limite)
    if not inicio < utc(hitos["inicio"].fecha_limite) < utc(hitos["seguimiento"].fecha_limite) < cierre:
        duracion = cierre - inicio
        hitos["inicio"].fecha_limite = inicio + min(timedelta(days=14), duracion / 4)
        hitos["seguimiento"].fecha_limite = inicio + duracion / 2
        db.flush()
    return hitos


def _poblar_carpeta(db, carpeta, director, codigo_hito, estado, storage, inicio, ahora):
    hito = _configurar_hitos(db, carpeta, inicio)[codigo_hito]
    if estado == "borrador":
        return
    plazo = utc(hito.fecha_limite)
    fecha_envio = plazo + timedelta(days=2) if estado == "tardia" else min(
        plazo - timedelta(days=2), ahora - timedelta(days=2),
    )
    if not inicio + timedelta(hours=3) < fecha_envio < ahora:
        raise ValueError(f"Las fechas de {carpeta.asignacion.semestre.nombre} no permiten generar {codigo_hito}.")
    requisitos = {r.plantilla_id for r in hito.requisitos}
    if codigo_hito == "cierre":
        secciones = [s for s in secciones_vigentes(carpeta) if s.plantilla.obligatoria]
    else:
        candidatas = [s for s in carpeta.secciones if s.plantilla_id in requisitos]
        secciones = [s for s in candidatas if s.plantilla.obligatoria] or candidatas[:1]
    if estado == "parcial":
        _evidencia(db, carpeta, secciones[0], fecha_envio, storage)
        return
    for seccion in secciones:
        _evidencia(db, carpeta, seccion, fecha_envio - timedelta(hours=2), storage)
    docente = carpeta.asignacion.docente
    entrega = ciclo.enviar(db, carpeta.id, hito.id, docente, storage, fecha=fecha_envio)
    if estado == "pendiente":
        return
    observada_id = _dictamen(
        db, entrega, director, fecha_envio + timedelta(hours=4),
        observar=estado in {"observada", "subsanada", "reenviada"},
    )
    if estado in {"subsanada", "reenviada"}:
        corregida = db.get(CarpetaSeccion, observada_id)
        reenvio = fecha_envio + timedelta(days=1)
        _evidencia(db, carpeta, corregida, reenvio - timedelta(hours=2), storage, version=2)
        entrega = ciclo.enviar(db, carpeta.id, hito.id, docente, storage, fecha=reenvio)
        if estado == "subsanada":
            _dictamen(db, entrega, director, reenvio + timedelta(hours=4))


def _crear_escenario(db, asignacion, director, escenario, storage, ahora, marca):
    inicio = datetime.combine(asignacion.semestre.inicio, time(8), LIMA).astimezone(timezone.utc)
    db.add(asignacion)
    db.flush()
    carpeta = crear_carpeta_para_asignacion(db, asignacion, director.id)
    db.add(Inicializacion(clave=f"{marca}{carpeta.id}"))
    fecha = inicio.replace(tzinfo=None)
    carpeta.fecha_creacion = carpeta.ultima_actualizacion = carpeta.historial[0].fecha = fecha
    db.flush()
    hito, estado = escenario
    _poblar_carpeta(db, carpeta, director, hito, estado, storage, inicio, ahora)


def _crear_carpetas(db, activo, staging):
    ahora = datetime.now(timezone.utc)
    periodos = list(_periodos(db, activo))
    primera_fecha = datetime.combine(periodos[0][0].inicio, time(8), LIMA).astimezone(timezone.utc)
    director, docentes, cursos = _crear_catalogo(db, staging, primera_fecha.replace(tzinfo=None))
    for indice_periodo, (semestre, escenarios) in enumerate(periodos):
        for indice, escenario in enumerate(escenarios):
            curso = cursos[indice % len(cursos)]
            docente = docentes[(indice + indice_periodo) % len(docentes)]
            seccion = "A" if indice < len(cursos) else "B"
            asignacion = Asignacion(docente=docente, curso=curso, semestre=semestre, seccion=seccion)
            _crear_escenario(db, asignacion, director, escenario, staging, ahora, MARCA_CARPETA)
        print(f"{semestre.nombre}: {len(escenarios)} carpetas preparadas.", flush=True)
    db.add(Inicializacion(clave=LOTE))
    db.flush()


def _identificadores_marcados(db, marca):
    claves = db.scalars(select(Inicializacion.clave).where(Inicializacion.clave.startswith(marca))).all()
    return [int(clave.removeprefix(marca)) for clave in claves]


def _identificadores_lote(db):
    marcados = _identificadores_marcados(db, MARCA_CARPETA)
    if marcados:
        return marcados
    return db.scalars(
        select(Carpeta.id).join(Carpeta.asignacion).join(Asignacion.curso)
        .where(Curso.codigo.startswith(PREFIJO_ANTERIOR), Asignacion.seccion.in_(("DEMO-A", "DEMO-B")))
    ).all()


def _crear_variacion_historica(db, staging):
    originales = _identificadores_marcados(db, MARCA_CARPETA)
    if len(originales) != len(VIGENTE) + len(ESCENARIOS_COMPARACION) * len(HISTORICOS):
        raise ValueError("Se requieren las carpetas marcadas del lote ficticio original.")
    semestres = db.scalars(
        select(Semestre).join(Semestre.asignaciones).join(Asignacion.carpeta)
        .where(Carpeta.id.in_(originales)).group_by(Semestre.id)
        .having(func.count(Carpeta.id) == len(HISTORICOS)).order_by(Semestre.inicio, Semestre.id)
    ).all()
    if len(semestres) != len(ESCENARIOS_COMPARACION):
        raise ValueError("El lote ficticio no tiene los tres semestres históricos esperados.")
    if db.scalar(select(Curso.id).where(Curso.codigo == CODIGO_COMPARACION)) is not None:
        raise ValueError("El código del curso ficticio de comparación ya está en uso.")

    director = db.scalar(select(Usuario).where(
        Usuario.email == CUENTAS[0][1], Usuario.rol == "revisor", Usuario.escuela == ESCUELA, Usuario.activo.is_(True),
    ))
    docentes = db.scalars(
        select(Usuario).join(Asignacion).join(Asignacion.carpeta)
        .where(
            Carpeta.id.in_(originales), Usuario.email.in_([correo for _, correo, _, _ in CUENTAS[1:]]),
            Usuario.rol == "docente", Usuario.escuela == ESCUELA, Usuario.activo.is_(True),
        ).distinct().order_by(Usuario.email)
    ).all()
    if director is None or len(docentes) < max(map(len, ESCENARIOS_COMPARACION)):
        raise ValueError("No hay suficientes cuentas activas identificadas como parte del lote ficticio.")
    curso = Curso(codigo=CODIGO_COMPARACION, nombre="Curso ficticio de comparación", escuela=ESCUELA, ciclo=6)
    db.add(curso)
    ahora = datetime.now(timezone.utc)
    for semestre, escenarios in zip(semestres, ESCENARIOS_COMPARACION, strict=True):
        for indice, escenario in enumerate(escenarios):
            asignacion = Asignacion(
                docente=docentes[indice], curso=curso, semestre=semestre, seccion=f"DEMO-{indice + 1}",
            )
            _crear_escenario(db, asignacion, director, escenario, staging, ahora, MARCA_VARIACION)
    db.add(Inicializacion(clave=VARIACION))
    db.flush()


def _verificar_carpetas(db, storage, demos, esperadas):
    periodos = db.execute(
        select(Semestre.nombre, func.count(Carpeta.id)).join(Semestre.asignaciones)
        .join(Asignacion.carpeta).where(Carpeta.id.in_(demos)).group_by(Semestre.nombre).order_by(Semestre.nombre)
    ).all()
    rutas = db.scalars(
        select(Documento.ruta).join(Documento.carpeta_seccion).where(CarpetaSeccion.carpeta_id.in_(demos))
    ).all()
    entregas = db.execute(
        select(Entrega.estado, Entrega.tardia, func.count()).where(Entrega.carpeta_id.in_(demos))
        .group_by(Entrega.estado, Entrega.tardia).order_by(Entrega.estado, Entrega.tardia)
    ).all()
    if sorted(n for _, n in periodos) != sorted(esperadas) or not rutas or any(
        not (storage / ruta).is_file() for ruta in rutas
    ):
        raise ValueError("El lote no tiene las carpetas esperadas o faltan archivos de evidencia.")
    return periodos, len(rutas), entregas


def _verificar(db, storage):
    return _verificar_carpetas(db, storage, _identificadores_lote(db), [len(VIGENTE)] + [len(HISTORICOS)] * 3)


def _verificar_variacion(db, storage):
    return _verificar_carpetas(
        db, storage, _identificadores_marcados(db, MARCA_VARIACION), [len(escenarios) for escenarios in ESCENARIOS_COMPARACION],
    )


def _accesos_normalizados(db, storage):
    ruta = storage / ACCESO
    contenido = ruta.read_text(encoding="utf-8")
    for anterior, correo, _, _ in CUENTAS:
        anterior = f"demo.{anterior}@example.test"
        linea = re.search(rf"(?m)^(?:{re.escape(anterior)}|{re.escape(correo)})[ \t]+(\S+)$", contenido)
        usuario = db.scalar(select(Usuario).where(Usuario.email.in_((anterior, correo))))
        if linea is None or usuario is None or not verify_password(linea[1], usuario.password_hash):
            raise ValueError("El archivo local de accesos no coincide con las credenciales del lote.")
        contenido = contenido[:linea.start()] + f"{correo}   {linea[1]}" + contenido[linea.end():]
    return contenido


def _normalizar_lote(db):
    if db.scalar(select(Inicializacion.clave).where(Inicializacion.clave.startswith(MARCA_CARPETA)).limit(1)):
        return False
    ids = _identificadores_lote(db)
    if len(ids) != 30:
        raise ValueError("Se requieren exactamente las 30 carpetas originales del lote.")
    asignaciones = db.scalars(
        select(Asignacion).join(Asignacion.carpeta).where(Carpeta.id.in_(ids)).order_by(Asignacion.id).with_for_update()
    ).all()
    codigos = {f"{PREFIJO_ANTERIOR}{i:02}": datos for i, datos in enumerate(CURSOS, 1)}
    cursos = db.scalars(select(Curso).where(Curso.codigo.in_(codigos)).order_by(Curso.id).with_for_update()).all()
    cuentas = {f"demo.{anterior}@example.test": (correo, nombre, rol) for anterior, correo, nombre, rol in CUENTAS}
    usuarios = db.scalars(select(Usuario).where(Usuario.email.in_(cuentas)).order_by(Usuario.id).with_for_update()).all()
    if (len(cursos) != len(codigos) or len(usuarios) != len(cuentas)
        or {a.curso_id for a in asignaciones} != {c.id for c in cursos}
        or {a.docente_id for a in asignaciones} != {u.id for u in usuarios if u.rol == "docente"}
        or any(u.rol != cuentas[u.email][2] or u.escuela != ESCUELA or not u.nombre.startswith("[DEMO] ") for u in usuarios)
        or any(c.escuela != ESCUELA or c.nombre != f"[DEMO] {codigos[c.codigo][1]}" for c in cursos)):
        raise ValueError("Los cursos o usuarios asociados no coinciden con el lote original.")
    if db.scalar(select(Curso.id).where(Curso.codigo.in_([datos[0] for datos in CURSOS])).limit(1)):
        raise ValueError("Un código de destino ya está registrado.")
    if db.scalar(select(Usuario.id).where(Usuario.email.in_([datos[1] for datos in CUENTAS])).limit(1)):
        raise ValueError("Un correo de destino ya está registrado.")
    destino = {(a.docente_id, a.curso_id, a.semestre_id, a.seccion.removeprefix("DEMO-")) for a in asignaciones}
    existentes = db.execute(
        select(Asignacion.docente_id, Asignacion.curso_id, Asignacion.semestre_id, Asignacion.seccion)
        .where(Asignacion.curso_id.in_([c.id for c in cursos]), Asignacion.id.not_in([a.id for a in asignaciones]))
    )
    if len(destino) != len(asignaciones) or destino.intersection(existentes):
        raise ValueError("Las nuevas secciones se duplicarían con una asignación existente.")
    for curso in cursos:
        curso.codigo, curso.nombre, _ = codigos[curso.codigo]
    for asignacion in asignaciones:
        asignacion.seccion = asignacion.seccion.removeprefix("DEMO-")
    for usuario in usuarios:
        usuario.email, usuario.nombre, _ = cuentas[usuario.email]
        rotar_sesion_usuario(db, usuario.id)
    db.add_all(Inicializacion(clave=f"{MARCA_CARPETA}{carpeta_id}") for carpeta_id in ids)
    db.flush()
    return True


def _guardar_accesos(storage, contenido):
    ruta = storage / ACCESO
    if ruta.read_text(encoding="utf-8") != contenido:
        with TemporaryDirectory(prefix=".accesos-mvp-", dir=storage) as temporal:
            nuevo = Path(temporal) / ACCESO
            nuevo.write_text(contenido, encoding="utf-8")
            nuevo.replace(ruta)


def _publicar(staging, storage, creados):
    for origen in staging.rglob("*"):
        if origen.is_file():
            destino = storage / origen.relative_to(staging)
            destino.parent.mkdir(parents=True, exist_ok=True)
            with origen.open("rb") as entrada, destino.open("xb") as salida:
                creados.append(destino)
                copyfileobj(entrada, salida)


@contextmanager
def _transaccion_publicacion(marca=LOTE):
    creados = []
    confirmando = False
    try:
        with engine.begin() as conexion:
            with SessionLocal(bind=conexion, join_transaction_mode="rollback_only", expire_on_commit=False) as db:
                yield db, creados
            confirmando = True
    except BaseException as error:
        if creados and confirmando:
            try:
                with SessionLocal() as db:
                    # Espera a que termine la transacción previa antes de consultar su marca.
                    bloquear_escrituras_catalogo(db)
                    confirmado = db.get(Inicializacion, marca) is not None
            except Exception as consulta_error:
                error.add_note(f"No se pudo comprobar la marca {marca}; se conservaron los archivos: {consulta_error}")
                raise error from consulta_error
            if confirmado:
                raise
        for archivo in creados:
            try:
                archivo.unlink(missing_ok=True)
            except OSError as limpieza_error:
                error.add_note(f"No se pudo eliminar {archivo}: {limpieza_error}")
        raise


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--base", required=True, help="Nombre esperado de la base del MVP")
    parser.add_argument("--esquema", required=True, help="Nombre esperado del esquema del MVP")
    modo = parser.add_mutually_exclusive_group()
    modo.add_argument("--verificar", action="store_true", help="Comprueba el lote existente sin insertar")
    modo.add_argument("--normalizar", action="store_true", help="Renombra el lote original y actualiza sus accesos")
    modo.add_argument("--variar-historico", action="store_true", help="Añade casos ficticios al historial existente")
    args = parser.parse_args()
    esquema = engine.get_execution_options().get("schema_translate_map", {}).get(None, "public")
    if ACTIVE_DB_ENGINE != "PostgreSQL (Aiven)" or engine.url.database != args.base or esquema != args.esquema:
        parser.error("La configuración no apunta a la base y el esquema Aiven indicados.")

    storage = settings.storage_path
    accesos = None
    renombrado = False
    variacion = None
    variacion_agregada = False
    with _transaccion_publicacion(VARIACION if args.variar_historico else LOTE) as (db, creados):
        if not args.verificar:
            bloquear_escrituras_catalogo(db)
        if db.execute(
            text("SELECT current_database() = :base AND to_regnamespace(:esquema) IS NOT NULL"),
            {"base": args.base, "esquema": args.esquema},
        ).scalar_one() is not True:
            parser.error("La base o el esquema de destino no coincide.")
        existente = db.get(Inicializacion, LOTE) is not None
        if not existente:
            if args.verificar or args.normalizar or args.variar_historico:
                parser.error("El lote aún no está cargado.")
            activo = db.scalars(select(Semestre).where(Semestre.activo.is_(True))).one_or_none()
            if activo is None:
                parser.error("El MVP todavía no tiene un semestre activo.")
            with TemporaryDirectory(prefix=".demo-mvp-", dir=storage) as temporal:
                staging = Path(temporal)
                _crear_carpetas(db, activo, staging)
                _crear_variacion_historica(db, staging)
                resultado = _verificar(db, staging)
                variacion = _verificar_variacion(db, staging)
                variacion_agregada = True
                db.commit()
                # La transacción externa confirma el lote solo cuando sus archivos ya existen.
                _publicar(staging, storage, creados)
        else:
            resultado = _verificar(db, storage)
            if db.get(Inicializacion, VARIACION) is not None:
                variacion = _verificar_variacion(db, storage)
            elif args.variar_historico:
                with TemporaryDirectory(prefix=".demo-comparacion-", dir=storage) as temporal:
                    staging = Path(temporal)
                    _crear_variacion_historica(db, staging)
                    variacion = _verificar_variacion(db, staging)
                    db.commit()
                    _publicar(staging, storage, creados)
                    variacion_agregada = True
            if args.normalizar:
                accesos = _accesos_normalizados(db, storage)
                renombrado = _normalizar_lote(db)
                resultado = _verificar(db, storage)
                db.commit()
    if accesos is not None:
        _guardar_accesos(storage, accesos)
    print("Lote renombrado en Aiven." if renombrado else
          "Lote ya existente y verificado." if existente else "Lote guardado en Aiven.")
    periodos, documentos, entregas = resultado
    print("Carpetas por semestre:", dict(periodos))
    print("Evidencias:", documentos)
    print("Entregas (estado, tardía, total):", entregas)
    if variacion:
        print("Variación ficticia agregada." if variacion_agregada else "Variación ficticia verificada.")
        print("Carpetas de comparación por semestre:", dict(variacion[0]))


if __name__ == "__main__":
    main()
