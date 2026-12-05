from typing import Annotated
from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, StringConstraints
from sqlalchemy.orm import Session

from app.core.config import DEMO_PASSWORD
from app.core.security import (
    bloquear_usuario,
    create_access_token,
    get_current_user,
    get_password_hash,
    obtener_version_sesion,
    rotar_sesion_usuario,
    validar_politica_contrasena,
    verify_password,
)
from app.db.ciclo import SesionUsuario
from app.db.database import get_db
from app.db.models import Usuario

router = APIRouter(prefix="/api/auth", tags=["Autenticación"])


class LoginRequest(BaseModel):
    email: str
    password: str


class CambiarContrasenaRequest(BaseModel):
    contrasena_actual: Annotated[str, StringConstraints(strip_whitespace=False)]
    contrasena_nueva: Annotated[str, StringConstraints(strip_whitespace=False)]


def _serialize_user(user: Usuario) -> dict:
    return {
        "id": user.id,
        "nombre": user.nombre,
        "email": user.email,
        "rol": user.rol,
        "escuela": user.escuela,
        "categoria": user.categoria,
    }


@router.post("/login")
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    fila = (
        db.query(Usuario, SesionUsuario.version_token)
        .outerjoin(SesionUsuario, SesionUsuario.usuario_id == Usuario.id)
        .filter(Usuario.email == payload.email.strip().lower(), Usuario.activo == True)
        .first()
    )
    user, version_sesion = fila if fila else (None, None)
    if (
        not user
        or payload.password == DEMO_PASSWORD
        or not verify_password(payload.password, user.password_hash)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciales institucionales incorrectas.",
        )

    claims = {
        "sub_id": user.id,
        "email": user.email,
        "rol": user.rol,
        "auth": "password",
        "tv": version_sesion if version_sesion is not None else 1,
    }
    token = create_access_token(claims)
    return {
        "access_token": token,
        "token_type": "bearer",
        "usuario": _serialize_user(user),
    }


@router.get("/me")
def get_me(current_user: Usuario = Depends(get_current_user)):
    return _serialize_user(current_user)


@router.post("/cambiar-contrasena")
def cambiar_contrasena(
    payload: CambiarContrasenaRequest,
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.contrasena_nueva == payload.contrasena_actual:
        raise HTTPException(status_code=400, detail="La nueva contraseña debe ser diferente a la actual.")
    validar_politica_contrasena(payload.contrasena_nueva)

    usuario = bloquear_usuario(db, current_user.id)
    token_tv = getattr(current_user, "_auth_token_version", None)
    if (
        usuario is None
        or not usuario.activo
        or (token_tv is not None and obtener_version_sesion(db, usuario.id) != token_tv)
    ):
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sesión expirada o revocada. Inicie sesión nuevamente.",
        )
    if not verify_password(payload.contrasena_actual, usuario.password_hash):
        db.rollback()
        raise HTTPException(status_code=400, detail="La contraseña actual es incorrecta.")

    usuario.password_hash = get_password_hash(payload.contrasena_nueva)
    nueva_version = rotar_sesion_usuario(db, usuario.id)
    db.commit()

    nuevo_token = create_access_token({
        "sub_id": usuario.id,
        "email": usuario.email,
        "rol": usuario.rol,
        "auth": "password",
        "tv": nueva_version,
    })
    return {
        "access_token": nuevo_token,
        "token_type": "bearer",
        "usuario": _serialize_user(usuario),
        "mensaje": "Contraseña actualizada. Las demás sesiones fueron cerradas.",
    }


@router.post("/logout")
def logout(
    current_user: Usuario = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    usuario = bloquear_usuario(db, current_user.id)
    token_tv = getattr(current_user, "_auth_token_version", None)
    if (
        usuario is None
        or not usuario.activo
        or (token_tv is not None and obtener_version_sesion(db, usuario.id) != token_tv)
    ):
        db.rollback()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sesión expirada o revocada. Inicie sesión nuevamente.",
        )
    rotar_sesion_usuario(db, usuario.id)
    db.commit()
    return {"ok": True}
