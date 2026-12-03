"""Gestión de prórrogas y cálculo de plazos vigentes por hito o carpeta."""
from datetime import datetime, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.configuracion import utc
from app.db.ciclo import CicloCarpeta, Entrega, HitoEntrega, ProrrogaHito
from app.db.models import Carpeta, Curso, HistorialAccion, Usuario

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


def fecha_limite_vigente(db, hito: HitoEntrega, carpeta_id: int | None = None) -> tuple[datetime, ProrrogaHito | None]:
    return _resolver_plazo(hito, prorrogas_aplicables(db, hito.id, carpeta_id))


def plazos_vigentes_carpeta(
    db, carpeta: Carpeta, hitos: list[HitoEntrega]
) -> dict[int, tuple[datetime, list[ProrrogaHito]]]:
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
    agrupadas: dict[int, list[ProrrogaHito]] = {h.id: [] for h in hitos}
    for registro in registros:
        agrupadas[registro.hito_id].append(registro)
    return {
        h.id: (_resolver_plazo(h, agrupadas[h.id])[0], agrupadas[h.id])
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

    hito = db.get(HitoEntrega, hito_id)
    if hito is None:
        raise ErrorCiclo("Hito de entrega no encontrado.", 404)

    curso = db.get(Curso, hito.curso_id)
    if usuario.rol == "admin":
        pass
    elif usuario.rol == "revisor":
        if curso is None or curso.escuela != usuario.escuela:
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
        control = db.get(CicloCarpeta, carpeta.id)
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
        from app.db.models import Asignacion

        candidatas = list(
            db.scalars(
                select(Carpeta)
                .join(Carpeta.asignacion)
                .outerjoin(CicloCarpeta, CicloCarpeta.carpeta_id == Carpeta.id)
                .where(
                    Asignacion.curso_id == hito.curso_id,
                    Asignacion.semestre_id == hito.semestre_id,
                    (CicloCarpeta.estado.is_(None) | (CicloCarpeta.estado != "aprobada")),
                )
            )
        )
        carpetas_afectadas = candidatas

    vigente, _ = fecha_limite_vigente(db, hito, carpeta_id)
    nueva_utc = utc(fecha_limite_nueva)
    if nueva_utc <= vigente:
        raise ErrorCiclo("La nueva fecha límite debe ser posterior al plazo vigente actual.", 400)

    ahora = datetime.now(timezone.utc)
    prorroga = ProrrogaHito(
        hito_id=hito.id,
        carpeta_id=carpeta_id,
        fecha_limite_anterior=vigente,
        fecha_limite_nueva=nueva_utc,
        motivo=motivo_limpio,
        otorgada_por=usuario.id,
        creada_en=ahora,
    )
    db.add(prorroga)

    fecha_lima_texto = nueva_utc.astimezone(LIMA).strftime("%d/%m/%Y %H:%M")
    alcance_texto = "carpeta" if carpeta_id is not None else "curso y semestre"
    for carpeta in carpetas_afectadas:
        carpeta.ultima_actualizacion = ahora
        nota_auto = (
            " Prórroga propia del Director."
            if usuario.rol == "revisor" and carpeta.asignacion.docente_id == usuario.id
            else ""
        )
        db.add(
            HistorialAccion(
                carpeta_id=carpeta.id,
                usuario_id=usuario.id,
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
        consulta = consulta.where(
            ProrrogaHito.carpeta_id.is_(None) | (ProrrogaHito.carpeta_id == carpeta_id)
        )
    registros = db.scalars(consulta.order_by(ProrrogaHito.creada_en.desc(), ProrrogaHito.id.desc())).all()
    return [_serializar(p) for p in registros]
