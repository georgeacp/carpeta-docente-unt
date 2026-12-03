from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel
from sqlalchemy.orm import Session

from app.core.config import DEMO_PASSWORD, settings
from app.core.security import create_access_token, get_current_user, usa_contrasena_demo, verify_password
from app.db.database import get_db
from app.db.models import Usuario

router = APIRouter(prefix="/api/auth", tags=["Autenticación"])


class LoginRequest(BaseModel):
    email: str
    password: str


class DemoRoleRequest(BaseModel):
    rol: str  # docente | revisor | admin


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
    user = (
        db.query(Usuario)
        .filter(Usuario.email == payload.email.strip().lower(), Usuario.activo == True)
        .first()
    )
    uses_demo_password = payload.password == DEMO_PASSWORD
    if (
        not user
        or (not settings.demo_enabled and uses_demo_password)
        or not verify_password(payload.password, user.password_hash)
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Credenciales institucionales incorrectas.",
        )

    claims = {"sub_id": user.id, "email": user.email, "rol": user.rol, "auth": "password"}
    if uses_demo_password:
        claims["demo"] = True
    token = create_access_token(claims)
    return {
        "access_token": token,
        "token_type": "bearer",
        "usuario": _serialize_user(user),
    }


@router.post("/demo-login")
def demo_login(payload: DemoRoleRequest, db: Session = Depends(get_db)):
    """Acceso rápido de 1 clic para pruebas del MVP por rol (docente, revisor, admin) o Google Institucional."""
    if not settings.demo_enabled:
        raise HTTPException(status_code=404, detail="El acceso de demostración está deshabilitado.")
    email_map = {
        "docente": "docente@unitru.edu.pe",
        "revisor": "revisor@unitru.edu.pe",
        "admin": "admin@unitru.edu.pe",
    }
    target_email = email_map.get(payload.rol)
    user = None
    if target_email:
        user = db.query(Usuario).filter(Usuario.email == target_email, Usuario.activo == True).first()
    if not user or user.rol != payload.rol or not usa_contrasena_demo(user.password_hash):
        raise HTTPException(status_code=404, detail=f"No se encontró cuenta demo para el rol {payload.rol}.")

    token = create_access_token({"sub_id": user.id, "email": user.email, "rol": user.rol, "auth": "demo", "demo": True})
    return {
        "access_token": token,
        "token_type": "bearer",
        "usuario": _serialize_user(user),
    }


@router.get("/me")
def get_me(current_user: Usuario = Depends(get_current_user)):
    return _serialize_user(current_user)
