import re

from sqlalchemy import create_engine, make_url, text
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.orm import sessionmaker
from sqlalchemy.schema import CreateSchema

from app.core.config import DEMO_JWT_SECRET, settings
from app.db.base import Base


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
    url = make_url(settings.DATABASE_URL)
    if url.drivername in {"postgres", "postgresql"}:
        url = url.set(drivername="postgresql+psycopg")
    if url.get_backend_name() != "postgresql":
        raise RuntimeError("DATABASE_URL debe identificar una base PostgreSQL.")
    if settings.JWT_SECRET_KEY == DEMO_JWT_SECRET or len(settings.JWT_SECRET_KEY.encode("utf-8")) < 32:
        raise RuntimeError("Configure una JWT_SECRET_KEY propia de al menos 32 bytes.")

    # Preserve the engine label used by existing session tokens.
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
    return postgres, "PostgreSQL (Aiven)" if aiven else "PostgreSQL"


def _store_id():
    if settings.JWT_STORE_ID is None:
        raise RuntimeError("Configure JWT_STORE_ID con un UUID propio de la base y esquema activos.")
    return settings.JWT_STORE_ID


engine, ACTIVE_DB_ENGINE = _init_engine()
ACTIVE_STORE_ID = _store_id()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def _conectar_postgresql():
    try:
        return engine.connect()
    except OperationalError as error:
        if not settings.database_is_local or not engine.url.database:
            raise RuntimeError("No se pudo conectar a PostgreSQL. Revise DATABASE_URL.") from error
        try:
            _create_local_database(engine.url)
            return engine.connect()
        except (OperationalError, ProgrammingError) as local_error:
            raise RuntimeError("No se pudo conectar a PostgreSQL local. Revise DATABASE_URL.") from local_error


def inicializar_esquema():
    with _conectar_postgresql() as conn, conn.begin():
        esquema = conn.get_execution_options().get("schema_translate_map", {}).get(None)
        if esquema:
            conn.execute(CreateSchema(esquema, if_not_exists=True))
        Base.metadata.create_all(bind=conn)


def get_db():
    with SessionLocal() as db:
        yield db
