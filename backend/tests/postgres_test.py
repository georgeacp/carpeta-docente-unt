import os
from contextlib import contextmanager
from uuid import UUID, uuid4

from sqlalchemy import create_engine, make_url
from sqlalchemy.schema import CreateSchema, DropSchema

from app.core.config import settings
from app.db.base import Base


_application_database = make_url(settings.DATABASE_URL)
# The application imports can build an engine, but only the test fixture may connect.
settings.DATABASE_URL = "postgresql+psycopg://unconfigured.invalid/test"
settings.DATABASE_SCHEMA = None
settings.JWT_SECRET_KEY = "clave-ficticia-de-pruebas-de-carpeta-docente"
settings.JWT_STORE_ID = UUID("00000000-0000-4000-8000-000000000001")


@contextmanager
def postgres_schema():
    address = os.environ.get("TEST_DATABASE_URL")
    if not address:
        raise RuntimeError("Configure TEST_DATABASE_URL con una base PostgreSQL dedicada a pruebas.")
    url = make_url(address)
    if url.get_backend_name() != "postgresql" or not url.database:
        raise RuntimeError("TEST_DATABASE_URL debe identificar una base PostgreSQL dedicada a pruebas.")
    if (
        url.database == _application_database.database
        and url.host == _application_database.host
        and (url.port or 5432) == (_application_database.port or 5432)
    ):
        raise RuntimeError("TEST_DATABASE_URL debe apuntar a una base distinta de la aplicación.")
    if url.drivername == "postgresql":
        url = url.set(drivername="postgresql+psycopg")

    schema = f"carpeta_test_{uuid4().hex}"
    engine = create_engine(
        url, connect_args={"connect_timeout": 5},
        execution_options={"schema_translate_map": {None: schema}},
    )
    try:
        with engine.begin() as conn:
            conn.execute(CreateSchema(schema))
            Base.metadata.create_all(conn)
        try:
            yield engine
        finally:
            with engine.begin() as conn:
                conn.execute(DropSchema(schema, cascade=True))
    finally:
        engine.dispose()
