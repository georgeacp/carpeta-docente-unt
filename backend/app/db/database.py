import logging
import re
from uuid import uuid4

from sqlalchemy import create_engine, make_url, text
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import QueuePool
from sqlalchemy.schema import CreateSchema

from app.core.config import DEMO_JWT_SECRET, settings
from app.db.base import Base

logger = logging.getLogger("uvicorn.error")
SQLITE_FALLBACK = "SQLite (respaldo local)"


def _sqlite(url):
    url = make_url(url)
    connect_args = {"check_same_thread": False}
    if url.database in {None, "", ":memory:"}:
        # Each session receives its own connection to this engine's in-memory database.
        url = url.set(database=f"file:carpeta_docente_{uuid4().hex}")
        url = url.update_query_dict({"mode": "memory", "uri": "true"})
    if url.query.get("uri") == "true" and (url.database == "file::memory:" or url.query.get("mode") == "memory"):
        url = url.update_query_dict({"cache": "shared"})
        return create_engine(url, connect_args=connect_args, poolclass=QueuePool)
    return create_engine(url, connect_args=connect_args)


def _create_local_database(url):
    admin = create_engine(
        url.set(database="postgres"), isolation_level="AUTOCOMMIT", connect_args={"connect_timeout": 3}
    )
    try:
        with admin.connect() as conn:
            exists = conn.scalar(text("SELECT 1 FROM pg_database WHERE datname = :name"), {"name": url.database})
            if not exists:
                name = admin.dialect.identifier_preparer.quote_identifier(url.database)
                conn.exec_driver_sql(f"CREATE DATABASE {name}")
    finally:
        admin.dispose()


def _init_engine():
    if not settings.demo_enabled and (
        settings.JWT_SECRET_KEY == DEMO_JWT_SECRET or len(settings.JWT_SECRET_KEY.encode("utf-8")) < 32
    ):
        raise RuntimeError("Configure una JWT_SECRET_KEY propia de al menos 32 bytes fuera del modo demo.")
    url = make_url(settings.DATABASE_URL)
    if url.get_backend_name() == "sqlite":
        return _sqlite(url), "SQLite"
    if url.drivername in {"postgres", "postgresql"}:
        url = url.set(drivername="postgresql+psycopg")
    if url.get_backend_name() != "postgresql":
        raise RuntimeError("DATABASE_URL debe identificar una base PostgreSQL o SQLite.")

    aiven = bool(url.host and url.host.endswith(".aivencloud.com"))
    esquema = settings.DATABASE_SCHEMA
    if not settings.database_is_local:
        url = url.update_query_dict({"sslmode": "verify-full", "gssencmode": "disable"})
    if esquema and not re.fullmatch(r"[a-z_][a-z0-9_]{0,62}", esquema):
        raise RuntimeError("DATABASE_SCHEMA debe ser un nombre de esquema PostgreSQL válido.")

    postgres = create_engine(
        url, pool_pre_ping=True, connect_args={"connect_timeout": 5},
        execution_options={"schema_translate_map": {None: esquema}} if esquema else {},
    )
    if settings.database_is_local:
        try:
            with postgres.connect() as conn:
                conn.execute(text("SELECT 1"))
        except OperationalError:
            try:
                _create_local_database(url)
                with postgres.connect() as conn:
                    conn.execute(text("SELECT 1"))
            except (OperationalError, ProgrammingError) as error:
                postgres.dispose()
                if esquema:
                    raise RuntimeError("No se pudo conectar al esquema PostgreSQL configurado.") from error
                logger.warning("PostgreSQL local no está disponible. Se usará SQLite de respaldo.")
                return _sqlite("sqlite:///./carpeta_docente_unt.db"), SQLITE_FALLBACK
    return postgres, "PostgreSQL (Aiven)" if aiven else "PostgreSQL"


def _store_id():
    if settings.demo_enabled:
        return uuid4()
    if settings.JWT_STORE_ID is None:
        raise RuntimeError("Configure JWT_STORE_ID con un UUID propio de la base y esquema activos.")
    return settings.JWT_STORE_ID


ACTIVE_STORE_ID = _store_id()
engine, ACTIVE_DB_ENGINE = _init_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def inicializar_esquema():
    with engine.begin() as conn:
        esquema = conn.get_execution_options().get("schema_translate_map", {}).get(None)
        if esquema:
            conn.execute(CreateSchema(esquema, if_not_exists=True))
        Base.metadata.create_all(bind=conn)


def get_db():
    with SessionLocal() as db:
        yield db
