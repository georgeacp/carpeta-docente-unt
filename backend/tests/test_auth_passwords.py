from concurrent.futures import ThreadPoolExecutor
from tempfile import TemporaryDirectory
from threading import Barrier
import os
import unittest

os.environ["DATABASE_URL"] = "sqlite:///:memory:"

from fastapi import FastAPI
from fastapi.testclient import TestClient

from app.core.config import DEMO_PASSWORD
from sqlalchemy import create_engine
from sqlalchemy.orm import Session

from app.core.security import get_password_hash, obtener_version_sesion, rotar_sesion_usuario
from app.db.base import Base
from app.db.models import Usuario
from app.db.database import get_db
from app.routers import auth
import test_ciclo as fixtures


class AuthPasswordsTest(unittest.TestCase):
    def setUp(self):
        self.fixture = fixtures.CicloTest()
        self.fixture.setUp()
        self.db = self.fixture.db
        self.password = "clave-inicial-segura-2026"
        self.fixture.docente.password_hash = get_password_hash(self.password)
        self.db.commit()
        app = FastAPI()
        app.include_router(auth.router)
        app.dependency_overrides[get_db] = lambda: self.db
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        self.fixture.tearDown()

    def test_change_password_rotates_session_and_revokes_previous_tokens(self):
        login1 = self.client.post(
            "/api/auth/login",
            json={"email": self.fixture.docente.email, "password": self.password},
        )
        self.assertEqual(login1.status_code, 200, login1.text)
        token1 = login1.json()["access_token"]

        login2 = self.client.post(
            "/api/auth/login",
            json={"email": self.fixture.docente.email, "password": self.password},
        )
        token2 = login2.json()["access_token"]

        # Contraseña actual incorrecta
        bad_curr = self.client.post(
            "/api/auth/cambiar-contrasena",
            headers={"Authorization": f"Bearer {token1}"},
            json={"contrasena_actual": "incorrecta", "contrasena_nueva": "otra-clave-segura-2026"},
        )
        self.assertEqual(bad_curr.status_code, 400)

        # Rechazar contraseña demo o corta
        bad_demo = self.client.post(
            "/api/auth/cambiar-contrasena",
            headers={"Authorization": f"Bearer {token1}"},
            json={"contrasena_actual": self.password, "contrasena_nueva": DEMO_PASSWORD},
        )
        self.assertEqual(bad_demo.status_code, 400)

        # Cambio exitoso devuelve nuevo token válido y revoca token1 y token2
        changed = self.client.post(
            "/api/auth/cambiar-contrasena",
            headers={"Authorization": f"Bearer {token1}"},
            json={"contrasena_actual": self.password, "contrasena_nueva": "clave-nueva-institucional-2026"},
        )
        self.assertEqual(changed.status_code, 200, changed.text)
        token3 = changed.json()["access_token"]

        self.assertEqual(self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token1}"}).status_code, 401)
        self.assertEqual(self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token2}"}).status_code, 401)
        self.assertEqual(self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token3}"}).status_code, 200)

        # Logout revoca token3 inmediatamente
        out = self.client.post("/api/auth/logout", headers={"Authorization": f"Bearer {token3}"})
        self.assertEqual(out.status_code, 200)
        self.assertEqual(self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token3}"}).status_code, 401)

    def test_concurrent_rotations_increment_even_when_session_row_is_missing(self):
        with TemporaryDirectory() as root:
            engine = create_engine(f"sqlite:///{root}/rotaciones.db")
            Base.metadata.create_all(engine)
            with Session(engine) as db:
                usuario = Usuario(nombre="QA", email="rotacion@example.test", password_hash="test")
                db.add(usuario)
                db.commit()
                usuario_id = usuario.id

            def rotar(barrera):
                with Session(engine) as db:
                    obtener_version_sesion(db, usuario_id)
                    barrera.wait(timeout=5)
                    version = rotar_sesion_usuario(db, usuario_id)
                    db.commit()
                    return version

            with ThreadPoolExecutor(max_workers=2) as pool:
                for versiones in ([2, 3], [4, 5]):
                    barrera = Barrier(2)
                    tareas = [pool.submit(rotar, barrera) for _ in range(2)]
                    self.assertEqual(sorted(tarea.result(timeout=10) for tarea in tareas), versiones)
            with Session(engine) as db:
                self.assertEqual(obtener_version_sesion(db, usuario_id), 5)
            engine.dispose()
