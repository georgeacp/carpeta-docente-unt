import unittest
from datetime import datetime, timedelta, timezone

from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

import test_ciclo as fixtures

from app import ciclo, prorrogas, reportes
from app.core.security import get_current_user, get_password_hash
from app.db.database import get_db
from app.db.models import Asignacion, Carpeta, CarpetaSeccion, Curso, PlantillaSeccion, Usuario
from app.db.serializers import serialize_carpeta_summary, serialize_carpetas_summary
from app.routers import admin, carpetas, revision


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
        resumen_docente = serialize_carpetas_summary(self.db, self.db.query(Carpeta), vista="docente")[0]
        accion = resumen_docente["accion_principal"]
        self.assertEqual(accion["hito_id"], hito_id)
        self.assertEqual(accion["fecha_limite"], futuro.isoformat())
        self.assertTrue(accion["prorrogada"])
        self.assertFalse(accion["vencida"])
        rep_despues = reportes.generar(self.db, reportes.FiltrosReporte(tipo="pendientes", hito="inicio"))
        self.assertEqual(rep_despues.resumen["Vencidos sin entrega"], 0)

        # Enviar dentro de prórroga registra entrega NO tardía
        entrega = self.fixture.enviar(0)
        self.assertFalse(entrega.tardia)

    def test_historical_delivery_freezes_only_extensions_granted_by_submission(self):
        datos = self.fixture.hitos[0]
        self.fixture.completar(datos)
        hito = self.db.get(prorrogas.HitoEntrega, datos["id"])
        base = prorrogas.utc(hito.fecha_limite)
        plazo_anterior = base + timedelta(days=1)
        fecha_envio = base + timedelta(days=2)
        carpeta = self.fixture.carpeta
        for alcance, concedida, plazo in (
            (None, fecha_envio, plazo_anterior),
            (carpeta.id, fecha_envio + timedelta(seconds=1), base + timedelta(days=3)),
        ):
            self.db.add(prorrogas.ProrrogaHito(
                hito_id=hito.id, carpeta_id=alcance, fecha_limite_anterior=base,
                fecha_limite_nueva=plazo, motivo="Prórroga de prueba",
                otorgada_por=self.admin.id, creada_en=concedida,
            ))
        self.db.commit()

        entrega = ciclo.enviar(
            self.db, carpeta.id, hito.id, self.fixture.docente, self.fixture.root,
            fecha=fecha_envio,
        )
        self.assertEqual(entrega.fecha_limite, plazo_anterior)
        self.assertTrue(entrega.tardia)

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

    def test_general_extensions_preserve_deadline_at_final_approval(self):
        carpeta = self.fixture.carpeta
        asignacion = carpeta.asignacion
        abierta = Carpeta(asignacion=Asignacion(
            docente_id=self.fixture.otro.id,
            curso_id=asignacion.curso_id,
            semestre_id=asignacion.semestre_id,
            seccion="B",
        ))
        self.db.add(abierta)
        self.db.flush()
        ciclo.inicializar_carpeta(self.db, abierta)
        self.db.commit()

        cierre = self.fixture.hitos[2]
        primera_fecha = datetime.fromisoformat(cierre["fecha_limite"]) + timedelta(days=1)

        def otorgar(fecha):
            return prorrogas.otorgar_prorroga(
                self.db, hito_id=cierre["id"], fecha_limite_nueva=fecha,
                motivo="Nueva fecha de cierre", usuario=self.admin,
            )

        primera = otorgar(primera_fecha)
        self.fixture.completar(cierre)
        entrega = self.fixture.enviar(2)
        self.fixture.evaluar(entrega)
        ciclo.concluir(self.db, entrega.id, self.fixture.director)

        segunda_fecha = primera_fecha + timedelta(days=1)
        segunda = otorgar(segunda_fecha)
        aprobada = ciclo.consultar(self.db, carpeta)
        vigente = ciclo.consultar(self.db, abierta)
        self.assertEqual(aprobada["hitos"][2]["fecha_limite"], primera_fecha.isoformat())
        self.assertEqual(vigente["hitos"][2]["fecha_limite"], segunda_fecha.isoformat())
        self.assertEqual([p["id"] for p in aprobada["prorrogas"]], [primera.id])
        self.assertEqual([p["id"] for p in vigente["prorrogas"]], [segunda.id, primera.id])
        self.assertEqual(prorrogas.fecha_limite_vigente(self.db, entrega.hito, carpeta.id)[0], primera_fecha)

    def test_history_scopes_general_extensions_and_keeps_superseded_records(self):
        carpeta = self.fixture.carpeta
        hito = self.db.get(prorrogas.HitoEntrega, self.fixture.hitos[0]["id"])
        otro_curso = Curso(codigo="QA-OTRO", nombre="Otro curso", escuela="Sistemas")
        self.db.add(otro_curso)
        self.db.flush()
        otro_hito = prorrogas.HitoEntrega(
            codigo=hito.codigo, nombre=hito.nombre, fecha_limite=hito.fecha_limite,
            curso_id=otro_curso.id, semestre_id=hito.semestre_id, orden=hito.orden,
        )
        self.db.add(otro_hito)
        self.db.commit()

        nueva = prorrogas.utc(hito.fecha_limite) + timedelta(days=1)
        ids = []
        for objetivo in (hito, otro_hito):
            prorroga = prorrogas.otorgar_prorroga(
                self.db, hito_id=objetivo.id, fecha_limite_nueva=nueva,
                motivo="Prórroga de prueba", usuario=self.admin,
            )
            ids.append(prorroga.id)
        hito.fecha_limite = nueva + timedelta(days=1)
        self.db.commit()

        self.assertEqual([p["id"] for p in prorrogas.listar_prorrogas(self.db, carpeta_id=carpeta.id)], ids[:1])
        self.assertEqual({p["id"] for p in prorrogas.listar_prorrogas(self.db)}, set(ids))
        detalle = ciclo.consultar(self.db, carpeta)
        self.assertFalse(detalle["hitos"][0]["prorrogada"])
        self.assertEqual([p["id"] for p in detalle["prorrogas"]], ids[:1])

    def test_course_grant_skips_history_for_folder_with_later_individual_extension(self):
        carpeta = self.fixture.carpeta
        asignacion = carpeta.asignacion
        segunda = Carpeta(asignacion=Asignacion(
            docente_id=self.fixture.otro.id,
            curso_id=asignacion.curso_id,
            semestre_id=asignacion.semestre_id,
            seccion="B",
        ))
        self.db.add(segunda)
        self.db.flush()
        ciclo.inicializar_carpeta(self.db, segunda)
        self.db.commit()

        hito = self.db.get(prorrogas.HitoEntrega, self.fixture.hitos[0]["id"])
        base = prorrogas.utc(hito.fecha_limite)
        prorrogas.otorgar_prorroga(
            self.db,
            hito_id=hito.id,
            carpeta_id=carpeta.id,
            fecha_limite_nueva=base + timedelta(days=10),
            motivo="Prórroga individual extensa",
            usuario=self.admin,
        )
        prorrogas.otorgar_prorroga(
            self.db,
            hito_id=hito.id,
            carpeta_id=None,
            fecha_limite_nueva=base + timedelta(days=4),
            motivo="Prórroga general menor",
            usuario=self.admin,
        )
        acciones_carpeta = [h.detalle for h in carpeta.historial if h.accion == "PRORROGA_OTORGADA"]
        acciones_segunda = [h.detalle for h in segunda.historial if h.accion == "PRORROGA_OTORGADA"]
        self.assertEqual(len(acciones_carpeta), 1)
        self.assertIn("Prórroga individual extensa", acciones_carpeta[0])
        self.assertEqual(len(acciones_segunda), 1)
        self.assertIn("Prórroga general menor", acciones_segunda[0])

    def test_otorgar_prorroga_revalidates_locked_director_account(self):
        from app.core.security import rotar_sesion_usuario

        hito = self.db.get(prorrogas.HitoEntrega, self.fixture.hitos[0]["id"])
        futuro = datetime.now(timezone.utc) + timedelta(days=6)

        # Si el administrador cambió la escuela del director antes de confirmarse la prórroga,
        # la revalidación bajo bloqueo rechaza la operación incluso con objeto previo en memoria.
        director_id = self.fixture.director.id
        director_en_memoria = Usuario(
            id=director_id,
            nombre=self.fixture.director.nombre,
            email=self.fixture.director.email,
            password_hash="test",
            rol="revisor",
            escuela="Sistemas",
            activo=True,
        )
        from sqlalchemy import update
        from app.db.models import Usuario as UsuarioModel

        self.db.execute(
            update(UsuarioModel).where(UsuarioModel.id == director_id).values(escuela="Industrial")
        )
        self.db.commit()

        with self.assertRaises(ciclo.ErrorCiclo) as err_school:
            prorrogas.otorgar_prorroga(
                self.db,
                hito_id=hito.id,
                carpeta_id=self.fixture.carpeta.id,
                fecha_limite_nueva=futuro,
                motivo="Prórroga tras cambio de escuela",
                usuario=director_en_memoria,
            )
        self.assertEqual(err_school.exception.status_code, 403)

        # Restaurar escuela, simular _auth_token_version antiguo frente a sesión rotada
        self.db.execute(
            update(UsuarioModel).where(UsuarioModel.id == director_id).values(escuela="Sistemas")
        )
        director_en_memoria._auth_token_version = 1
        rotar_sesion_usuario(self.db, director_id)
        self.db.commit()

        with self.assertRaises(ciclo.ErrorCiclo) as err_tv:
            prorrogas.otorgar_prorroga(
                self.db,
                hito_id=hito.id,
                carpeta_id=self.fixture.carpeta.id,
                fecha_limite_nueva=futuro,
                motivo="Prórroga con sesión rotada",
                usuario=director_en_memoria,
            )
        self.assertEqual(err_tv.exception.status_code, 401)
