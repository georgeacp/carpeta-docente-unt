import os
import unittest
from datetime import datetime, timedelta, timezone

os.environ["DATABASE_URL"] = "sqlite:///:memory:"

from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

from app import ciclo, prorrogas, reportes
from app.core.security import get_current_user, get_password_hash
from app.db.database import get_db
from app.db.models import Asignacion, Carpeta, CarpetaSeccion, Curso, PlantillaSeccion, Usuario
from app.db.serializers import serialize_carpeta_summary
from app.routers import admin, carpetas, revision
import test_ciclo as fixtures


class ProrrogasTest(unittest.TestCase):
    def setUp(self):
        self.fixture = fixtures.CicloTest()
        self.fixture.setUp()
        self.db = self.fixture.db
        self.admin = Usuario(
            nombre="Admin Prorrogas",
            email="admin-prorrogas@example.test",
            password_hash=get_password_hash("clave-admin-segura-1234"),
            rol="admin",
            escuela="Sistemas",
        )
        self.director_otra = Usuario(
            nombre="Director Industrial",
            email="dir-ind@example.test",
            password_hash=get_password_hash("clave-dir-segura-1234"),
            rol="revisor",
            escuela="Industrial",
        )
        self.db.add_all([self.admin, self.director_otra])
        self.db.commit()
        self.usuario = self.admin
        app = FastAPI()
        for router in (admin.router, carpetas.router, revision.router):
            app.include_router(router)

        @app.exception_handler(ciclo.ErrorCiclo)
        async def error_ciclo(request, exc):
            return JSONResponse(status_code=exc.status_code, content={"detail": str(exc)})

        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[get_current_user] = lambda: self.usuario
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        self.fixture.tearDown()

    def test_prorroga_works_when_configuration_locked_and_updates_indicators(self):
        # Cargar documento bloquea la configuración curso-semestre
        self.fixture.completar(self.fixture.hitos[0])
        hito_id = self.fixture.hitos[0]["id"]
        ayer = datetime.now(timezone.utc) - timedelta(days=1)
        futuro_base = datetime.now(timezone.utc) + timedelta(days=30)
        for h in self.db.query(prorrogas.HitoEntrega).all():
            h.fecha_limite = ayer if h.id == hito_id else futuro_base
        self.db.commit()

        # Verificar que sin prórroga aparece vencido en seguimiento y reporte pendientes
        resumen_antes = serialize_carpeta_summary(self.fixture.carpeta)
        self.assertEqual(resumen_antes["seguimiento"]["hitos_vencidos_sin_presentacion"], 1)
        rep_antes = reportes.generar(self.db, reportes.FiltrosReporte(tipo="pendientes", hito="inicio"))
        self.assertEqual(rep_antes.resumen["Vencidos sin entrega"], 1)

        # Rechazar prórroga que acorta o iguala el plazo
        bad_short = self.client.post(
            "/api/admin/prorrogas",
            json={
                "hito_id": hito_id,
                "fecha_limite_nueva": (ayer - timedelta(hours=1)).isoformat(),
                "motivo": "Intento inválido",
            },
        )
        self.assertEqual(bad_short.status_code, 400)

        # Conceder prórroga a futuro funciona incluso con configuración bloqueada
        futuro = datetime.now(timezone.utc) + timedelta(days=5)
        ok = self.client.post(
            "/api/admin/prorrogas",
            json={
                "hito_id": hito_id,
                "fecha_limite_nueva": futuro.isoformat(),
                "motivo": "Reprogramación de inicio aprobada",
            },
        )
        self.assertEqual(ok.status_code, 200, ok.text)

        # Seguimiento y reporte ya no lo cuentan como vencido
        resumen_despues = serialize_carpeta_summary(self.fixture.carpeta)
        self.assertEqual(resumen_despues["seguimiento"]["hitos_vencidos_sin_presentacion"], 0)
        rep_despues = reportes.generar(self.db, reportes.FiltrosReporte(tipo="pendientes", hito="inicio"))
        self.assertEqual(rep_despues.resumen["Vencidos sin entrega"], 0)

        # Enviar dentro de prórroga registra entrega NO tardía
        entrega = self.fixture.enviar(0)
        self.assertFalse(entrega.tardia)

    def test_director_can_grant_prorroga_only_in_own_school_and_prior_deliveries_stay_immutable(self):
        hito_id = self.fixture.hitos[0]["id"]
        hito_obj = self.db.get(prorrogas.HitoEntrega, hito_id)
        hito_obj.fecha_limite = datetime.now(timezone.utc) - timedelta(days=2)
        self.db.commit()

        # Presentar tarde y observar
        self.fixture.completar(self.fixture.hitos[0])
        entrega1 = self.fixture.enviar(0)
        self.assertTrue(entrega1.tardia)
        self.fixture.evaluar(entrega1, "observado", "Completar firma")
        ciclo.concluir(self.db, entrega1.id, self.fixture.director)

        # Director de otra escuela es rechazado (403)
        self.usuario = self.director_otra
        futuro = datetime.now(timezone.utc) + timedelta(days=4)
        forbid = self.client.post(
            f"/api/revision/carpetas/{self.fixture.carpeta.id}/prorrogas",
            json={"hito_id": hito_id, "fecha_limite_nueva": futuro.isoformat(), "motivo": "Prórroga externa"},
        )
        self.assertEqual(forbid.status_code, 403)

        # Docente tampoco puede otorgar prórrogas (403)
        self.usuario = self.fixture.docente
        forbid_doc = self.client.post(
            f"/api/revision/carpetas/{self.fixture.carpeta.id}/prorrogas",
            json={"hito_id": hito_id, "fecha_limite_nueva": futuro.isoformat(), "motivo": "Auto prórroga"},
        )
        self.assertEqual(forbid_doc.status_code, 403)

        # Director de la misma escuela sí puede otorgar prórroga individual
        self.usuario = self.fixture.director
        ok = self.client.post(
            f"/api/revision/carpetas/{self.fixture.carpeta.id}/prorrogas",
            json={"hito_id": hito_id, "fecha_limite_nueva": futuro.isoformat(), "motivo": "Ampliación para subsanación"},
        )
        self.assertEqual(ok.status_code, 200, ok.text)
        detalle = ok.json()
        self.assertTrue(detalle["ciclo"]["hitos"][0]["prorrogada"])
        self.assertEqual(len(detalle["ciclo"]["prorrogas"]), 1)

        # La entrega anterior sigue marcada tardía; el reenvío dentro de la prórroga no es tardío
        self.db.refresh(entrega1)
        self.assertTrue(entrega1.tardia)
        entrega2 = self.fixture.enviar(0)
        self.assertFalse(entrega2.tardia)
