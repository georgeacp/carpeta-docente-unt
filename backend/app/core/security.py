from datetime import datetime, timedelta, timezone
from functools import lru_cache
from typing import List, Optional
import bcrypt
import jwt
from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.dialects.postgresql import insert as insert_postgresql
from sqlalchemy.dialects.sqlite import insert as insert_sqlite
from sqlalchemy.orm import Session

from app.core.config import DEMO_PASSWORD, settings
from app.db import database
from app.db.ciclo import SesionUsuario
from app.db.models import Usuario

security_scheme = HTTPBearer(auto_error=False)


def get_password_hash(password: str) -> str:
    salt = bcrypt.gensalt()
    return bcrypt.hashpw(password.encode("utf-8"), salt).decode("utf-8")


def verify_password(plain_password: str, hashed_password: str) -> bool:
    try:
        return bcrypt.checkpw(
            plain_password.encode("utf-8"),
            hashed_password.encode("utf-8"),
        )
    except Exception:
        return False


@lru_cache(maxsize=256)
def usa_contrasena_demo(password_hash: str) -> bool:
    return verify_password(DEMO_PASSWORD, password_hash)


def _token_store() -> str:
    return f"{database.ACTIVE_DB_ENGINE}:{database.ACTIVE_STORE_ID}:tv1"


def validar_politica_contrasena(password: str, *, allow_demo: bool = False) -> None:
    if not allow_demo and (len(password) < 12 or password.strip() in {"", DEMO_PASSWORD}):
        raise HTTPException(
            status_code=400,
            detail="Indique una contraseña de al menos 12 caracteres que no sea la de demostración.",
        )
    if allow_demo and not password:
        raise HTTPException(status_code=400, detail="Indique una contraseña válida.")
    if len(password.encode("utf-8")) > 72:
        raise HTTPException(status_code=400, detail="La contraseña supera el tamaño permitido.")


def obtener_version_sesion(db: Session, usuario_id: int) -> int:
    registro = db.get(SesionUsuario, usuario_id, populate_existing=True)
    return registro.version_token if registro else 1


def bloquear_usuario(db: Session, usuario_id: int) -> Optional[Usuario]:
    if db.get_bind().dialect.name == "sqlite":
        conexion = db.connection()
        if not conexion.connection.driver_connection.in_transaction:
            conexion.exec_driver_sql("BEGIN IMMEDIATE")
    return (
        db.query(Usuario)
        .filter(Usuario.id == usuario_id)
        .with_for_update()
        .populate_existing()
        .one_or_none()
    )


def rotar_sesion_usuario(db: Session, usuario_id: int) -> int:
    ahora = datetime.now(timezone.utc)
    db.flush()
    insertar = insert_sqlite if db.get_bind().dialect.name == "sqlite" else insert_postgresql
    # La inserción y el incremento bajo bloqueo forman una sola operación.
    consulta = insertar(SesionUsuario).values(
        usuario_id=usuario_id, version_token=2, actualizada_en=ahora,
    ).on_conflict_do_update(
        index_elements=[SesionUsuario.usuario_id],
        set_={"version_token": SesionUsuario.version_token + 1, "actualizada_en": ahora},
    ).returning(SesionUsuario)
    registro = db.scalars(consulta, execution_options={"populate_existing": True}).one()
    return registro.version_token


def create_access_token(data: dict, expires_delta: Optional[timedelta] = None) -> str:
    to_encode = data.copy()
    expire = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.ACCESS_TOKEN_EXPIRE_MINUTES)
    )
    to_encode.setdefault("tv", 1)
    to_encode.update({"store": _token_store(), "exp": expire})
    return jwt.encode(to_encode, settings.JWT_SECRET_KEY, algorithm=settings.JWT_ALGORITHM)


def get_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_scheme),
    db: Session = Depends(database.get_db),
) -> Usuario:
    if not credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="No autenticado. Inicie sesión con su cuenta institucional UNT.",
        )
    token = credentials.credentials
    try:
        payload = jwt.decode(
            token, settings.JWT_SECRET_KEY, algorithms=[settings.JWT_ALGORITHM]
        )
        auth_kind = payload.get("auth")
        if auth_kind not in {"password", "demo"}:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token inválido.",
            )
        if (payload.get("demo") or auth_kind == "demo") and not settings.demo_enabled:
            raise HTTPException(status_code=401, detail="El acceso de demostración está deshabilitado.")
        if payload.get("store") != _token_store():
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Sesión inválida para la base de datos activa.",
            )
        user_id: Optional[int] = payload.get("sub_id")
        if user_id is None:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Token inválido.",
            )
    except jwt.PyJWTError:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sesión expirada o token inválido.",
        )

    user = db.query(Usuario).filter(Usuario.id == user_id, Usuario.activo == True).first()
    token_version = payload.get("tv")
    if (
        not user
        or payload.get("email") != user.email
        or payload.get("rol") != user.rol
        or not isinstance(token_version, int)
        or isinstance(token_version, bool)
        or token_version != obtener_version_sesion(db, user.id)
        or (not settings.demo_enabled and usa_contrasena_demo(user.password_hash))
    ):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sesión expirada o revocada. Inicie sesión nuevamente.",
        )
    setattr(user, "_auth_token_version", token_version)
    return user


def require_roles(allowed_roles: List[str]):
    def role_checker(current_user: Usuario = Depends(get_current_user)) -> Usuario:
        if current_user.rol not in allowed_roles:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail=f"Acceso restringido. Se requiere uno de los roles: {', '.join(allowed_roles)}",
            )
        return current_user

    return role_checker
