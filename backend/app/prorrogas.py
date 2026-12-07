"""Gestión de prórrogas y cálculo de plazos vigentes por hito o carpeta."""
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.configuracion import utc
from app.core.security import bloquear_usuario, obtener_version_sesion
from app.db.ciclo import CicloCarpeta, Entrega, HitoEntrega, ProrrogaHito
from app.db.models import Asignacion, Carpeta, Curso, HistorialAccion, Usuario

LIMA = ZoneInfo("America/Lima")


def _serializar(prorroga: ProrrogaHito) -> dict:
    hito = prorroga.hito
    otorgante = prorroga.otorgante
    return {
        "id": prorroga.id,
        "hito_id": prorroga.hito_id,
        "hito_codigo": hito.codigo if hito else "",
        "hito_nombre": hito.nombre if hito else "",
        "curso_id": hito.curso_id if hito else None,
        "semestre_id": hito.semestre_id if hito else None,
        "carpeta_id": prorroga.carpeta_id,
        "alcance": "carpeta" if prorroga.carpeta_id is not None else "curso_semestre",
        "fecha_limite_anterior": utc(prorroga.fecha_limite_anterior).isoformat(),
        "fecha_limite_nueva": utc(prorroga.fecha_limite_nueva).isoformat(),
        "motivo": prorroga.motivo,
        "otorgada_por": prorroga.otorgada_por,
        "otorgante_nombre": otorgante.nombre if otorgante else "Administración",
        "creada_en": utc(prorroga.creada_en).isoformat(),
    }


def prorrogas_aplicables(db, hito_id: int, carpeta_id: int | None = None) -> list[ProrrogaHito]:
    consulta = select(ProrrogaHito).where(ProrrogaHito.hito_id == hito_id)
    if carpeta_id is None:
        consulta = consulta.where(ProrrogaHito.carpeta_id.is_(None))
    else:
        consulta = consulta.where(
            ProrrogaHito.carpeta_id.is_(None) | (ProrrogaHito.carpeta_id == carpeta_id)
        )
    return list(
        db.scalars(
            consulta.options(
                selectinload(ProrrogaHito.hito),
                selectinload(ProrrogaHito.otorgante),
            ).order_by(ProrrogaHito.creada_en.asc(), ProrrogaHito.id.asc())
        )
    )


def _resolver_plazo(hito: HitoEntrega, lista: list[ProrrogaHito]) -> tuple[datetime, ProrrogaHito | None]:
    base = utc(hito.fecha_limite)
    if not lista:
        return base, None
    mejor = max(lista, key=lambda p: (utc(p.fecha_limite_nueva), p.id))
    fecha_mejor = utc(mejor.fecha_limite_nueva)
    if fecha_mejor > base:
        return fecha_mejor, mejor
    return base, None


def _aprobada_en(db, carpeta_id: int) -> datetime | None:
    return db.scalar(
        select(Entrega.dictaminada_en)
        .join(HitoEntrega, Entrega.hito_id == HitoEntrega.id)
        .where(Entrega.carpeta_id == carpeta_id, Entrega.estado == "aprobada", HitoEntrega.codigo == "cierre")
        .order_by(Entrega.dictaminada_en.desc())
        .limit(1)
    )


def _hasta_aprobacion(lista: list[ProrrogaHito], aprobada_en: datetime | None) -> list[ProrrogaHito]:
    if aprobada_en is None:
        return lista
    return [p for p in lista if p.carpeta_id is not None or utc(p.creada_en) <= utc(aprobada_en)]


def fecha_limite_vigente(
    db, hito: HitoEntrega, carpeta_id: int | None = None, *, hasta: datetime | None = None
) -> tuple[datetime, ProrrogaHito | None]:
    lista = prorrogas_aplicables(db, hito.id, carpeta_id)
    if hasta is not None:
        lista = [p for p in lista if utc(p.creada_en) <= hasta]
    if carpeta_id is not None and lista:
        lista = _hasta_aprobacion(lista, _aprobada_en(db, carpeta_id))
    return _resolver_plazo(hito, lista)


def plazos_vigentes_carpeta(
    db, carpeta: Carpeta, hitos: list[HitoEntrega]
) -> dict[int, tuple[datetime, ProrrogaHito | None, list[ProrrogaHito]]]:
    if not hitos:
        return {}
    hito_ids = [h.id for h in hitos]
    registros = list(
        db.scalars(
            select(ProrrogaHito)
            .where(
                ProrrogaHito.hito_id.in_(hito_ids),
                ProrrogaHito.carpeta_id.is_(None) | (ProrrogaHito.carpeta_id == carpeta.id),
            )
            .options(
                selectinload(ProrrogaHito.hito),
                selectinload(ProrrogaHito.otorgante),
            )
            .order_by(ProrrogaHito.creada_en.asc(), ProrrogaHito.id.asc())
        )
    )
    return resolver_plazos_carpeta(hitos, registros, _aprobada_en(db, carpeta.id) if registros else None)


def resolver_plazos_carpeta(
    hitos: list[HitoEntrega], registros: list[ProrrogaHito], aprobada_en: datetime | None
) -> dict[int, tuple[datetime, ProrrogaHito | None, list[ProrrogaHito]]]:
    agrupadas: dict[int, list[ProrrogaHito]] = {h.id: [] for h in hitos}
    for registro in _hasta_aprobacion(registros, aprobada_en):
        agrupadas[registro.hito_id].append(registro)
    return {
        h.id: (*_resolver_plazo(h, agrupadas[h.id]), agrupadas[h.id])
        for h in hitos
    }


def otorgar_prorroga(
    db,
    *,
    hito_id: int,
    fecha_limite_nueva: datetime,
    motivo: str,
    usuario: Usuario,
    carpeta_id: int | None = None,
) -> ProrrogaHito:
    from app.ciclo import ErrorCiclo

    if not usuario.activo:
        raise ErrorCiclo("Usuario inactivo.", 403)
    motivo_limpio = (motivo or "").strip()
    if len(motivo_limpio) < 5 or len(motivo_limpio) > 1000:
        raise ErrorCiclo("Indique un motivo de prórroga entre 5 y 1000 caracteres.", 400)

    actor = bloquear_usuario(db, usuario.id)
    token_tv = getattr(usuario, "_auth_token_version", None)
    if actor is None or not actor.activo:
        raise ErrorCiclo("Usuario inactivo.", 403)
    if token_tv is not None and obtener_version_sesion(db, actor.id) != token_tv:
        raise ErrorCiclo("Sesión expirada o revocada. Inicie sesión nuevamente.", 401)

    hito = db.get(HitoEntrega, hito_id)
    if hito is None:
        raise ErrorCiclo("Hito de entrega no encontrado.", 404)

    curso = db.get(Curso, hito.curso_id)
    if actor.rol == "admin":
        pass
    elif actor.rol == "revisor":
        if curso is None or curso.escuela != actor.escuela:
            raise ErrorCiclo("No tiene permisos para otorgar prórrogas en otra escuela.", 403)
    else:
        raise ErrorCiclo("No tiene permisos para otorgar prórrogas.", 403)

    carpetas_afectadas: list[Carpeta] = []
    if carpeta_id is not None:
        carpeta = db.get(Carpeta, carpeta_id)
        if carpeta is None:
            raise ErrorCiclo("Carpeta docente no encontrada.", 404)
        if (carpeta.asignacion.curso_id, carpeta.asignacion.semestre_id) != (hito.curso_id, hito.semestre_id):
            raise ErrorCiclo("El hito no corresponde al curso y semestre de la carpeta.", 400)
        control = db.get(CicloCarpeta, carpeta.id, populate_existing=True, with_for_update=True)
        if control and control.estado == "aprobada":
            raise ErrorCiclo("No se puede prorrogar una carpeta ya aprobada definitivamente.", 409)
        ya_aprobado = (
            db.query(Entrega.id)
            .filter_by(carpeta_id=carpeta.id, hito_id=hito.id, estado="aprobada")
            .first()
        )
        if ya_aprobado is not None:
            raise ErrorCiclo("Este hito ya tiene una entrega aprobada para esta carpeta.", 409)
        carpetas_afectadas = [carpeta]
    else:
        ids_carpetas = select(Carpeta.id).join(Carpeta.asignacion).where(
            Asignacion.curso_id == hito.curso_id,
            Asignacion.semestre_id == hito.semestre_id,
        )
        # Coordina el registro de la prórroga con el dictamen final de cada ciclo.
        db.scalars(
            select(CicloCarpeta.carpeta_id)
            .where(CicloCarpeta.carpeta_id.in_(ids_carpetas))
            .order_by(CicloCarpeta.carpeta_id)
            .with_for_update()
        ).all()
        carpetas_afectadas = list(db.scalars(
            select(Carpeta)
            .where(Carpeta.id.in_(ids_carpetas))
            .outerjoin(CicloCarpeta, CicloCarpeta.carpeta_id == Carpeta.id)
            .where(CicloCarpeta.estado.is_(None) | (CicloCarpeta.estado != "aprobada"))
        ))

    # Bloqueo compartido por ambos alcances, incluso cuando no hay carpetas.
    db.refresh(hito, with_for_update={"key_share": True})
    vigente, _ = fecha_limite_vigente(db, hito, carpeta_id)
    nueva_utc = utc(fecha_limite_nueva)
    if nueva_utc <= vigente:
        raise ErrorCiclo("La nueva fecha límite debe ser posterior al plazo vigente actual.", 400)

    if carpeta_id is None:
        carpetas_afectadas = [
            carpeta
            for carpeta in carpetas_afectadas
            if fecha_limite_vigente(db, hito, carpeta.id)[0] < nueva_utc
        ]

    ahora = datetime.now(timezone.utc)
    prorroga = ProrrogaHito(
        hito_id=hito.id,
        carpeta_id=carpeta_id,
        fecha_limite_anterior=vigente,
        fecha_limite_nueva=nueva_utc,
        motivo=motivo_limpio,
        otorgada_por=actor.id,
        creada_en=ahora,
    )
    db.add(prorroga)

    fecha_lima_texto = nueva_utc.astimezone(LIMA).strftime("%d/%m/%Y %H:%M")
    alcance_texto = "carpeta" if carpeta_id is not None else "curso y semestre"
    for carpeta in carpetas_afectadas:
        carpeta.ultima_actualizacion = ahora.replace(tzinfo=None)
        nota_auto = (
            " Prórroga propia del Director."
            if actor.rol == "revisor" and carpeta.asignacion.docente_id == actor.id
            else ""
        )
        db.add(
            HistorialAccion(
                carpeta_id=carpeta.id,
                usuario_id=actor.id,
                accion="PRORROGA_OTORGADA",
                detalle=(
                    f"Prórroga ({alcance_texto}) en {hito.nombre} hasta {fecha_lima_texto} (Perú). "
                    f"Motivo: {motivo_limpio}.{nota_auto}"
                ),
            )
        )

    db.commit()
    db.refresh(prorroga)
    return prorroga


def listar_prorrogas(
    db,
    *,
    curso_id: int | None = None,
    semestre_id: int | None = None,
    carpeta_id: int | None = None,
) -> list[dict]:
    consulta = (
        select(ProrrogaHito)
        .join(ProrrogaHito.hito)
        .options(selectinload(ProrrogaHito.hito), selectinload(ProrrogaHito.otorgante))
    )
    if curso_id is not None:
        consulta = consulta.where(HitoEntrega.curso_id == curso_id)
    if semestre_id is not None:
        consulta = consulta.where(HitoEntrega.semestre_id == semestre_id)
    if carpeta_id is not None:
        carpeta = db.get(Carpeta, carpeta_id)
        if carpeta is None:
            return []
        consulta = consulta.where(
            (ProrrogaHito.carpeta_id == carpeta_id)
            | (
                ProrrogaHito.carpeta_id.is_(None)
                & (HitoEntrega.curso_id == carpeta.asignacion.curso_id)
                & (HitoEntrega.semestre_id == carpeta.asignacion.semestre_id)
            )
        )
    registros = db.scalars(consulta.order_by(ProrrogaHito.creada_en.desc(), ProrrogaHito.id.desc())).all()
    return [_serializar(p) for p in registros]
