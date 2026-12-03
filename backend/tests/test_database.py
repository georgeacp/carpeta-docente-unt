import os
import unittest
from io import StringIO
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import Mock, patch

from psycopg.errors import InsufficientPrivilege
from sqlalchemy import URL, create_engine
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.orm import Session

os.environ["DATABASE_URL"] = "sqlite:///:memory:"

from app.catalogo import bloquear_escrituras_catalogo
from app.core.config import settings
from app.db import database, inicializar


class DatabaseTest(unittest.TestCase):
    def test_remote_postgresql_verifies_certificate_and_hostname(self):
        for direccion in (
            "postgresql+psycopg://db.example.test/qa?sslmode=require&sslrootcert=qa-ca.pem",
            "postgresql+psycopg://localhost/qa?host=db.example.test&sslmode=verify-ca&sslrootcert=qa-ca.pem",
        ):
            with (
                self.subTest(direccion=direccion),
                patch.object(settings, "DATABASE_URL", direccion),
                patch.object(settings, "JWT_SECRET_KEY", "x" * 32),
                patch.object(database, "create_engine") as create,
            ):
                database._init_engine()
                url = create.call_args.args[0]
                self.assertEqual(url.query["sslmode"], "verify-full")
                self.assertEqual(url.query["gssencmode"], "disable")
                self.assertEqual(url.query["sslrootcert"], "qa-ca.pem")
                create.return_value.connect.assert_not_called()

    def test_bootstrap_rejects_fallback_before_preparing_the_database(self):
        with (
            patch.object(inicializar, "ACTIVE_DB_ENGINE", database.SQLITE_FALLBACK),
            patch.object(inicializar, "inicializar_esquema") as esquema,
            patch.object(inicializar, "SessionLocal") as session,
            patch.object(inicializar, "getpass") as prompt,
            patch("sys.argv", ["inicializar", "--crear-admin", "qa@example.test"]),
            patch("sys.stderr", new_callable=StringIO) as stderr,
            self.assertRaises(SystemExit) as error,
        ):
            inicializar.main()
        self.assertEqual(error.exception.code, 2)
        self.assertIn("PostgreSQL local no está disponible", stderr.getvalue())
        esquema.assert_not_called()
        session.assert_not_called()
        prompt.assert_not_called()

    def test_sqlite_catalog_lock_excludes_another_writer_until_commit(self):
        with TemporaryDirectory(prefix="catalogo-qa-") as temporal:
            url = URL.create("sqlite", database=str(Path(temporal) / "catalogo.db"))
            engine = create_engine(url, connect_args={"timeout": 0})
            try:
                with Session(engine) as primera, Session(engine) as segunda:
                    bloquear_escrituras_catalogo(primera)
                    with self.assertRaises(OperationalError):
                        bloquear_escrituras_catalogo(segunda)
                    segunda.rollback()
                    primera.commit()
                    bloquear_escrituras_catalogo(segunda)
            finally:
                engine.dispose()

    def test_persistent_store_requires_a_configured_identity(self):
        with (
            patch.object(settings, "DATABASE_URL", "sqlite:///qa.db"),
            patch.object(settings, "JWT_STORE_ID", None),
            self.assertRaisesRegex(RuntimeError, "JWT_STORE_ID"),
        ):
            database._store_id()

    def test_demo_disabled_requires_an_explicit_jwt_secret(self):
        with (
            patch.object(settings, "SEED_DEMO_DATA", False),
            patch.object(settings, "JWT_SECRET_KEY", ""),
            self.assertRaisesRegex(RuntimeError, "JWT_SECRET_KEY"),
        ):
            database._init_engine()

    def test_in_memory_sqlite_shares_schema_between_separate_connections(self):
        engine = database._sqlite("sqlite:///:memory:")
        self.addCleanup(engine.dispose)
        with engine.connect() as first, engine.connect() as second:
            self.assertIsNot(first.connection.driver_connection, second.connection.driver_connection)
            first.exec_driver_sql("CREATE TABLE qa (id INTEGER PRIMARY KEY)")
            first.commit()
            self.assertEqual(second.exec_driver_sql("SELECT count(*) FROM qa").scalar_one(), 0)
            second.exec_driver_sql("INSERT INTO qa VALUES (1)")
            second.rollback()
            self.assertEqual(first.exec_driver_sql("SELECT count(*) FROM qa").scalar_one(), 0)

    def test_local_database_without_create_privileges_uses_fallback_only_without_schema(self):
        postgres = Mock()
        postgres.connect.side_effect = OperationalError(None, None, Exception("database missing"))
        denied = ProgrammingError(None, None, InsufficientPrivilege("permission denied"))
        with (
            patch.object(settings, "DATABASE_URL", "postgresql+psycopg://localhost/qa"),
            patch.object(settings, "JWT_SECRET_KEY", "x" * 32),
            patch.object(database, "create_engine", return_value=postgres),
            patch.object(database, "_create_local_database", side_effect=denied),
            patch.object(database, "_sqlite") as sqlite,
        ):
            with patch.object(settings, "DATABASE_SCHEMA", None):
                engine, _ = database._init_engine()
                self.assertIs(engine, sqlite.return_value)
            sqlite.reset_mock()
            with patch.object(settings, "DATABASE_SCHEMA", "qa"):
                with self.assertRaises(RuntimeError) as failure:
                    database._init_engine()
            self.assertIs(failure.exception.__cause__, denied)
            sqlite.assert_not_called()

    def test_local_url_with_remote_pghostaddr_or_pgservice_enforces_verify_full(self):
        local_url = "postgresql+psycopg://localhost/qa?sslrootcert=qa-ca.pem"
        for env in (
            {"PGHOSTADDR": "203.0.113.10", "PGSERVICE": ""},
            {"PGHOSTADDR": "127.0.0.1,203.0.113.10", "PGSERVICE": ""},
            {"PGHOSTADDR": "", "PGSERVICE": "prod"},
        ):
            with (
                self.subTest(env=env),
                patch.dict(os.environ, env, clear=False),
                patch.object(settings, "DATABASE_URL", local_url),
                patch.object(settings, "JWT_SECRET_KEY", "x" * 32),
                patch.object(database, "create_engine") as create,
                patch.object(database, "_sqlite") as sqlite,
            ):
                self.assertFalse(settings.database_is_local)
                database._init_engine()
                url = create.call_args.args[0]
                self.assertEqual(url.query["sslmode"], "verify-full")
                self.assertEqual(url.query["gssencmode"], "disable")
                create.return_value.connect.assert_not_called()
                sqlite.assert_not_called()

        with (
            patch.dict(os.environ, {"PGHOSTADDR": "127.0.0.1", "PGSERVICE": ""}, clear=False),
            patch.object(settings, "DATABASE_URL", "postgresql+psycopg://localhost/qa"),
        ):
            self.assertTrue(settings.database_is_local)
