import os
import unittest
from io import StringIO
from unittest.mock import patch

from psycopg.errors import InsufficientPrivilege
from sqlalchemy import text
from sqlalchemy.exc import OperationalError, ProgrammingError
from sqlalchemy.orm import Session

from postgres_test import postgres_schema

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

    def test_bootstrap_reports_connection_failure_before_preparing_accounts(self):
        with (
            patch.object(inicializar, "inicializar_esquema", side_effect=RuntimeError("No se pudo conectar a PostgreSQL.")),
            patch.object(inicializar, "SessionLocal") as session,
            patch.object(inicializar, "getpass") as prompt,
            patch("sys.argv", ["inicializar", "--crear-admin", "qa@example.test"]),
            patch("sys.stderr", new_callable=StringIO) as stderr,
            self.assertRaises(SystemExit) as error,
        ):
            inicializar.main()
        self.assertEqual(error.exception.code, 2)
        self.assertIn("No se pudo conectar a PostgreSQL.", stderr.getvalue())
        session.assert_not_called()
        prompt.assert_not_called()

    def test_catalog_lock_excludes_another_writer_until_commit(self):
        with postgres_schema() as engine, Session(engine) as primera, Session(engine) as segunda:
            bloquear_escrituras_catalogo(primera)
            segunda.execute(text("SET LOCAL lock_timeout = '200ms'"))
            with self.assertRaises(OperationalError) as failure:
                bloquear_escrituras_catalogo(segunda)
            self.assertEqual(failure.exception.orig.sqlstate, "55P03")
            segunda.rollback()
            primera.commit()
            segunda.execute(text("SET LOCAL lock_timeout = '200ms'"))
            bloquear_escrituras_catalogo(segunda)

    def test_rejects_non_postgresql_url(self):
        with (
            patch.object(settings, "DATABASE_URL", "sqlite:///:memory:"),
            patch.object(database, "create_engine") as create,
            self.assertRaisesRegex(RuntimeError, "DATABASE_URL.*PostgreSQL"),
        ):
            database._init_engine()
        create.assert_not_called()

    def test_requires_a_configured_store_identity(self):
        with (
            patch.object(settings, "JWT_STORE_ID", None),
            self.assertRaisesRegex(RuntimeError, "JWT_STORE_ID"),
        ):
            database._store_id()

    def test_requires_an_explicit_jwt_secret(self):
        with (
            patch.object(settings, "JWT_SECRET_KEY", ""),
            self.assertRaisesRegex(RuntimeError, "JWT_SECRET_KEY"),
        ):
            database._init_engine()

    def test_local_database_without_create_privileges_fails_clearly(self):
        denied = ProgrammingError(None, None, InsufficientPrivilege("permission denied"))
        with (
            patch.object(settings, "DATABASE_URL", "postgresql+psycopg://localhost/qa"),
            patch.object(database, "engine") as postgres,
            patch.object(database, "_create_local_database", side_effect=denied),
            self.assertRaisesRegex(RuntimeError, "PostgreSQL local") as failure,
        ):
            postgres.connect.side_effect = OperationalError(None, None, Exception("database missing"))
            database._conectar_postgresql()
        self.assertIs(failure.exception.__cause__, denied)

    def test_remote_connection_failure_does_not_attempt_local_database_creation(self):
        with (
            patch.object(settings, "DATABASE_URL", "postgresql+psycopg://db.example.test/qa"),
            patch.object(database, "engine") as postgres,
            patch.object(database, "_create_local_database") as create,
            self.assertRaisesRegex(RuntimeError, "No se pudo conectar a PostgreSQL"),
        ):
            postgres.connect.side_effect = OperationalError(None, None, Exception("database unavailable"))
            database._conectar_postgresql()
        create.assert_not_called()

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
            ):
                self.assertFalse(settings.database_is_local)
                database._init_engine()
                url = create.call_args.args[0]
                self.assertEqual(url.query["sslmode"], "verify-full")
                self.assertEqual(url.query["gssencmode"], "disable")
                create.return_value.connect.assert_not_called()

        with (
            patch.dict(os.environ, {"PGHOSTADDR": "127.0.0.1", "PGSERVICE": ""}, clear=False),
            patch.object(settings, "DATABASE_URL", "postgresql+psycopg://localhost/qa"),
        ):
            self.assertTrue(settings.database_is_local)
