from concurrent.futures import ThreadPoolExecutor
from contextlib import ExitStack
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from tempfile import TemporaryDirectory
from threading import Barrier
import unittest
from unittest.mock import patch

from sqlalchemy import event, text
from sqlalchemy.orm import Session

from postgres_test import postgres_schema
from app.db.ciclo import CicloCarpeta, ConfiguracionCurso, HitoEntrega, ProrrogaHito, RequisitoHito
from app.db.models import Asignacion, Carpeta, CarpetaSeccion, Curso, Documento, HistorialAccion, PlantillaSeccion, Semestre, Usuario
from app.db.serializers import serialize_carpeta_detail, serialize_carpetas_summary
from app.routers.carpetas import obtener_detalle_carpeta
from app import catalogo, ciclo, configuracion


class CicloTest(unittest.TestCase):
    def setUp(self):
        with ExitStack() as resources:
            self.engine = resources.enter_context(postgres_schema())
            self.db = resources.enter_context(Session(self.engine))
            self.root = Path(resources.enter_context(TemporaryDirectory(prefix=".ciclo-", dir=Path(__file__).parent)))
            self.preparar_datos()
            self.resources = resources.pop_all()

    def preparar_datos(self):
        self.docente = Usuario(nombre="Docente", email="d@example.test", password_hash="test", rol="docente", escuela="Sistemas")
        self.director = Usuario(nombre="Director", email="r@example.test", password_hash="test", rol="revisor", escuela="Sistemas")
        self.otro = Usuario(nombre="Otro", email="o@example.test", password_hash="test", rol="docente", escuela="Sistemas")
        curso = Curso(codigo="SIS-01", nombre="Curso ficticio", escuela="Sistemas", ciclo=1)
        semestre = Semestre(nombre="2026-II", inicio=date(2026, 8, 1), fin=date(2026, 12, 1), fecha_limite=datetime(2026, 12, 1, tzinfo=timezone.utc))
        self.db.add_all([self.docente, self.director, self.otro, curso, semestre])
        self.db.flush()
        asignacion = Asignacion(docente_id=self.docente.id, curso_id=curso.id, semestre_id=semestre.id, seccion="A")
        self.carpeta = Carpeta(asignacion=asignacion)
        self.db.add(self.carpeta)
        for orden, nombre in [(1, "Sílabo"), (3, "Plan de sesiones"), (4, "Asistencia"), (9, "Informe final")]:
            plantilla = PlantillaSeccion(nombre=nombre, orden=orden, obligatoria=True, tipos_permitidos="pdf,docx,xlsx")
            self.db.add(CarpetaSeccion(carpeta=self.carpeta, plantilla=plantilla))
        self.db.commit()
        ciclo.inicializar(self.db)
        self.hitos = ciclo.consultar(self.db, self.carpeta)["hitos"]

    def tearDown(self):
        self.resources.close()

    def cargar(self, seccion, content=b"%PDF-1.4\nmock\n%%EOF"):
        return ciclo.cargar(self.db, seccion.id, self.docente, "evidencia.pdf", content, self.root)

    def completar(self, hito):
        for seccion in self.carpeta.secciones:
            if seccion.plantilla_id in hito["item_ids"] and not seccion.documentos:
                self.cargar(seccion)

    def enviar(self, index=0):
        return ciclo.enviar(self.db, self.carpeta.id, self.hitos[index]["id"], self.docente, self.root)

    def evaluar(self, entrega, estado="aprobado", comentario=None):
        for detalle in entrega.detalles:
            ciclo.evaluar(self.db, entrega.id, detalle.id, self.director, estado, comentario)

    def test_startup_completes_partial_offers_and_preserves_configured_milestones(self):
        self.completar(self.hitos[0])
        asignacion = self.carpeta.asignacion
        oferta = (asignacion.curso_id, asignacion.semestre_id)
        inicio = self.db.get(HitoEntrega, self.hitos[0]["id"])
        inicio.fecha_limite = datetime(2026, 9, 5, tzinfo=timezone.utc)
        prorroga = ProrrogaHito(
            hito_id=inicio.id, carpeta_id=self.carpeta.id, fecha_limite_anterior=inicio.fecha_limite,
            fecha_limite_nueva=inicio.fecha_limite + timedelta(days=3), motivo="Prórroga QA",
            otorgada_por=self.director.id, creada_en=inicio.fecha_limite - timedelta(days=1),
        )
        seguimiento = self.db.get(HitoEntrega, self.hitos[1]["id"])
        self.db.query(RequisitoHito).filter(RequisitoHito.hito_id.in_([inicio.id, seguimiento.id])).delete()
        self.db.expire(inicio, ["requisitos"])
        self.db.expire(seguimiento, ["requisitos"])
        self.db.delete(seguimiento)
        self.db.delete(self.db.get(ConfiguracionCurso, oferta))
        existente = self.db.get(CicloCarpeta, self.carpeta.id)
        existente.estado = "en_progreso"
        otra = Carpeta(asignacion=Asignacion(
            docente_id=self.docente.id, curso_id=oferta[0], semestre_id=oferta[1], seccion="QA",
        ))
        curso_nuevo = Curso(codigo="QA-NUEVO", nombre="Oferta sin evidencia", escuela="Sistemas", ciclo=1)
        nueva_oferta = Carpeta(asignacion=Asignacion(
            docente_id=self.docente.id, curso=curso_nuevo, semestre_id=oferta[1], seccion="QA",
        ))
        self.db.add_all([prorroga, otra, nueva_oferta])
        self.db.commit()
        version = existente.version

        ciclo.inicializar(self.db)
        ciclo.inicializar(self.db)

        self.assertEqual((existente.estado, existente.version), ("en_progreso", version))
        self.assertEqual(self.db.get(CicloCarpeta, otra.id).estado, "borrador")
        self.assertEqual(self.db.get(CicloCarpeta, nueva_oferta.id).estado, "borrador")
        self.assertTrue(self.db.get(ConfiguracionCurso, oferta).bloqueada)
        self.assertFalse(self.db.get(ConfiguracionCurso, (curso_nuevo.id, oferta[1])).bloqueada)
        self.assertEqual(self.db.query(ConfiguracionCurso).count(), 2)
        self.assertEqual(self.db.query(HitoEntrega).count(), 6)
        self.assertEqual(configuracion.utc(inicio.fecha_limite), datetime(2026, 9, 5, tzinfo=timezone.utc))
        self.assertEqual(inicio.requisitos, [])
        self.assertEqual(prorroga.hito_id, inicio.id)
        self.assertEqual(self.db.query(ProrrogaHito).count(), 1)
        self.assertEqual(self.db.query(ciclo.Entrega).count(), 0)

    def test_startup_complete_offers_use_batched_reads_without_recalculating_defaults(self):
        def consultas_del_arranque():
            consultas = []

            def registrar(conn, cursor, statement, parameters, context, executemany):
                consultas.append(statement)

            event.listen(self.engine, "before_cursor_execute", registrar)
            try:
                with patch.object(configuracion, "predeterminados", side_effect=AssertionError("Hitos completos")):
                    ciclo.inicializar(self.db)
            finally:
                event.remove(self.engine, "before_cursor_execute", registrar)
            return consultas

        una_carpeta = consultas_del_arranque()
        asignacion = self.carpeta.asignacion
        self.db.add_all([
            Carpeta(asignacion=Asignacion(
                docente_id=self.docente.id, curso_id=asignacion.curso_id,
                semestre_id=asignacion.semestre_id, seccion=f"QA{numero}",
            ))
            for numero in range(1, 30)
        ])
        self.db.commit()
        ciclo.inicializar(self.db)

        treinta_carpetas = consultas_del_arranque()
        self.assertEqual(len(una_carpeta), len(treinta_carpetas))
        self.assertLessEqual(len(treinta_carpetas), 8)
        self.assertTrue(all(sql.lstrip().upper().startswith("SELECT") for sql in treinta_carpetas))
        self.assertEqual(self.db.query(CicloCarpeta).count(), 30)
        self.assertEqual(self.db.query(ConfiguracionCurso).count(), 1)
        self.assertEqual(self.db.query(HitoEntrega).count(), 3)

    def test_startup_catalog_and_cycles_are_serialized_across_sessions(self):
        asignacion = self.carpeta.asignacion
        carpeta = Carpeta(asignacion=Asignacion(
            docente_id=self.docente.id, curso_id=asignacion.curso_id,
            semestre_id=asignacion.semestre_id, seccion="QA",
        ))
        self.db.add(carpeta)
        self.db.commit()
        preparadas = Barrier(2, timeout=10)

        def arrancar():
            with Session(self.engine, autoflush=False) as db:
                db.execute(text("SET LOCAL statement_timeout = '15s'"))
                preparadas.wait()
                catalogo.inicializar_catalogo(db)
                ciclo.inicializar(db)

        with ThreadPoolExecutor(max_workers=2) as tareas:
            arranques = [tareas.submit(arrancar) for _ in range(2)]
            for arranque in arranques:
                arranque.result(timeout=30)

        self.assertEqual(self.db.query(CicloCarpeta).count(), 2)
        self.assertEqual(self.db.query(ConfiguracionCurso).count(), 1)
        self.assertEqual(self.db.query(HitoEntrega).count(), 3)

    def test_inicio_does_not_require_final_documents_and_locks_uploads(self):
        with self.assertRaises(ciclo.ErrorCiclo):
            self.enviar()
        self.completar(self.hitos[0])
        entrega = self.enviar()
        self.assertEqual(entrega.estado, "pendiente")
        self.assertEqual(ciclo.consultar(self.db, self.carpeta)["estado"], "enviada")
        with self.assertRaises(ciclo.ErrorCiclo):
            self.cargar(self.carpeta.secciones[0])
        with self.assertRaises(ciclo.ErrorCiclo):
            self.enviar()

    def test_observation_correction_resubmission_keeps_original_snapshot(self):
        self.completar(self.hitos[0])
        entrega = self.enviar()
        original = entrega.detalles[0].documento_id
        self.evaluar(entrega, "observado", "Corregir el contenido")
        ciclo.concluir(self.db, entrega.id, self.director)
        self.assertEqual(ciclo.consultar(self.db, self.carpeta)["estado"], "observada")
        self.cargar(self.carpeta.secciones[0], b"%PDF-1.4\ncorreccion\n%%EOF")
        self.assertIsNone(entrega.detalles[0].subsanada_en_entrega_id)
        self.assertEqual(entrega.detalles[0].documento_id, original)
        reenvio = self.enviar()
        self.assertEqual(reenvio.numero, 2)
        self.assertEqual(ciclo.consultar(self.db, self.carpeta)["estado"], "reenviada")
        self.evaluar(reenvio)
        ciclo.concluir(self.db, reenvio.id, self.director)
        self.assertEqual(entrega.detalles[0].subsanada_en_entrega_id, reenvio.id)
        self.assertEqual(ciclo.consultar(self.db, self.carpeta)["estado"], "en_progreso")

    def test_dashboard_summaries_follow_the_formal_delivery(self):
        def resumen(vista):
            return serialize_carpetas_summary(self.db, self.db.query(Carpeta), vista=vista)[0]

        inicio = self.hitos[0]
        accion = resumen("docente")["accion_principal"]
        self.assertEqual((accion["tipo"], accion["hito_id"]), ("preparar", inicio["id"]))
        self.assertGreater(accion["documentos_faltantes"], 0)
        self.completar(inicio)
        self.assertEqual(resumen("docente")["accion_principal"]["tipo"], "presentar")

        entrega = self.enviar()
        self.assertIsNone(resumen("docente")["accion_principal"])
        self.assertEqual(resumen("revision")["entrega_pendiente"]["id"], entrega.id)
        observado = entrega.detalles[0]
        for detalle in entrega.detalles:
            dictamen = "observado" if detalle.id == observado.id else "aprobado"
            ciclo.evaluar(self.db, entrega.id, detalle.id, self.director, dictamen, "Corregir evidencia")
        pendiente = resumen("revision")["entrega_pendiente"]
        self.assertEqual(pendiente["documentos_evaluados"], pendiente["documentos_total"])

        ciclo.concluir(self.db, entrega.id, self.director)
        self.assertIsNone(resumen("revision")["entrega_pendiente"])
        accion_observada = resumen("docente")["accion_principal"]
        self.assertEqual(accion_observada["tipo"], "observaciones")
        self.assertEqual(accion_observada["seccion_id"], observado.seccion_id)
        self.assertEqual(accion_observada["observaciones_pendientes"], 1)
        self.cargar(self.db.get(CarpetaSeccion, observado.seccion_id))
        self.assertIsNone(observado.subsanada_en_entrega_id)
        accion_lista = resumen("docente")["accion_principal"]
        self.assertEqual(accion_lista["tipo"], "presentar")
        self.assertIsNone(accion_lista["seccion_id"])

        reenvio = self.enviar()
        self.assertEqual(resumen("revision")["entrega_pendiente"]["numero"], 2)
        self.evaluar(reenvio)
        ciclo.concluir(self.db, reenvio.id, self.director)
        self.assertIsNone(resumen("revision")["entrega_pendiente"])
        self.assertNotEqual(resumen("docente")["accion_principal"]["hito_id"], inicio["id"])

    def test_final_can_skip_partials_but_requires_all_items(self):
        self.completar(self.hitos[0])
        with self.assertRaises(ciclo.ErrorCiclo):
            self.enviar(2)
        self.completar(self.hitos[2])
        entrega = self.enviar(2)
        self.evaluar(entrega)
        ciclo.concluir(self.db, entrega.id, self.director)
        self.assertEqual(ciclo.consultar(self.db, self.carpeta)["estado"], "aprobada")
        with self.assertRaises(ciclo.ErrorCiclo):
            self.cargar(self.carpeta.secciones[0])
        with self.assertRaises(ciclo.ErrorCiclo):
            self.enviar()

    def test_incomplete_evaluation_and_empty_comment_do_not_conclude(self):
        self.completar(self.hitos[0])
        entrega = self.enviar()
        with self.assertRaises(ciclo.ErrorCiclo):
            ciclo.evaluar(self.db, entrega.id, entrega.detalles[0].id, self.director, "observado", "  ")
        with self.assertRaises(ciclo.ErrorCiclo):
            ciclo.concluir(self.db, entrega.id, self.director)
        self.assertEqual(entrega.estado, "pendiente")
        self.assertTrue(ciclo.consultar(self.db, self.carpeta)["bloqueada"])

    def test_late_submission_allowed_and_deadline_is_snapshotted(self):
        self.completar(self.hitos[0])
        hito = self.db.get(ciclo.HitoEntrega, self.hitos[0]["id"])
        hito.fecha_limite = datetime.now(timezone.utc) - timedelta(days=1)
        self.db.commit()
        entrega = self.enviar()
        self.assertTrue(entrega.tardia)
        original = entrega.fecha_limite
        hito.fecha_limite = datetime.now(timezone.utc) + timedelta(days=1)
        self.db.commit()
        self.assertEqual(entrega.fecha_limite, original)

    def test_ownership_and_school_are_enforced_and_self_review_allowed(self):
        self.completar(self.hitos[0])
        with self.assertRaises(ciclo.ErrorCiclo):
            ciclo.enviar(self.db, self.carpeta.id, self.hitos[0]["id"], self.otro, self.root)
        self.carpeta.asignacion.docente_id = self.director.id
        self.db.commit()
        entrega = ciclo.enviar(self.db, self.carpeta.id, self.hitos[0]["id"], self.director, self.root)
        self.director.escuela = "Otra escuela"
        self.db.commit()
        with self.assertRaises(ciclo.ErrorCiclo):
            ciclo.evaluar(self.db, entrega.id, entrega.detalles[0].id, self.director, "aprobado")
        self.director.escuela = "Sistemas"
        self.db.commit()
        self.evaluar(entrega)
        ciclo.concluir(self.db, entrega.id, self.director)
        self.assertEqual(entrega.estado, "aprobada")

    def test_initialization_is_idempotent_and_preserves_existing_data(self):
        self.cargar(self.carpeta.secciones[0])
        before = self.db.query(Documento).count(), self.db.query(HistorialAccion).count()
        ciclo.inicializar(self.db)
        self.assertEqual(self.db.query(ciclo.HitoEntrega).count(), 3)
        self.assertEqual(before, (self.db.query(Documento).count(), self.db.query(HistorialAccion).count()))

    def test_missing_file_rejects_submission_without_history_or_lock(self):
        self.completar(self.hitos[0])
        doc = self.carpeta.secciones[0].documentos[0]
        (self.root / doc.ruta).unlink()
        history = self.db.query(HistorialAccion).count()
        with self.assertRaises(ciclo.ErrorCiclo):
            self.enviar()
        self.assertEqual(self.db.query(HistorialAccion).count(), history)
        self.assertFalse(ciclo.consultar(self.db, self.carpeta)["bloqueada"])

    def test_failed_upload_commit_rolls_back_file_document_and_history(self):
        with patch.object(self.db, "commit", side_effect=RuntimeError("fallo simulado")):
            with self.assertRaises(RuntimeError):
                self.cargar(self.carpeta.secciones[0])
        self.assertEqual(self.db.query(Documento).count(), 0)
        self.assertEqual(self.db.query(HistorialAccion).count(), 0)
        self.assertEqual(list(self.root.rglob("*.pdf")), [])

    def test_stale_writer_cannot_send_with_old_cycle_version(self):
        self.completar(self.hitos[0])
        control = self.db.get(ciclo.CicloCarpeta, self.carpeta.id)
        with Session(self.engine) as concurrente:
            otro_control = concurrente.get(ciclo.CicloCarpeta, self.carpeta.id)
            otro_control.version += 1
            concurrente.commit()
        with self.assertRaises(ciclo.ErrorCiclo):
            self.enviar()
        self.assertEqual(self.db.query(ciclo.Entrega).count(), 0)
        self.assertFalse(ciclo.consultar(self.db, self.carpeta)["bloqueada"])

    def test_upload_refreshes_item_after_another_session_observes_it(self):
        seccion = self.carpeta.secciones[0]
        self.cargar(seccion)
        self.assertEqual(seccion.estado, "entregado")
        seccion_id = seccion.id
        self.assertEqual([d.version for d in seccion.documentos], [1])
        control = self.db.get(ciclo.CicloCarpeta, self.carpeta.id)
        with Session(self.engine) as concurrente:
            concurrente.get(CarpetaSeccion, seccion_id).estado = "observado"
            concurrente.add(Documento(carpeta_seccion_id=seccion_id, nombre="intermedia.pdf", ruta="intermedia.pdf", version=2, subido_por=self.docente.id))
            concurrente.get(ciclo.CicloCarpeta, self.carpeta.id).estado = "observada"
            concurrente.commit()
        self.db.refresh(control)
        nuevo = self.cargar(seccion)
        self.assertEqual(seccion.estado, "observado")
        self.assertEqual(nuevo.version, 3)

    def test_submission_snapshots_latest_version_after_a_cached_read(self):
        self.completar(self.hitos[0])
        seccion = self.carpeta.secciones[0]
        self.assertEqual(seccion.documentos[0].version, 1)
        control = self.db.get(ciclo.CicloCarpeta, self.carpeta.id)
        (self.root / "reciente.pdf").write_bytes(b"%PDF-1.4\nreciente\n%%EOF")
        with Session(self.engine) as concurrente:
            reciente = Documento(carpeta_seccion_id=seccion.id, nombre="reciente.pdf", ruta="reciente.pdf", version=2, subido_por=self.docente.id)
            concurrente.add(reciente)
            concurrente.get(ciclo.CicloCarpeta, self.carpeta.id).version += 1
            concurrente.commit()
        self.db.refresh(control)
        entrega = self.enviar()
        detalle = next(d for d in entrega.detalles if d.seccion_id == seccion.id)
        self.assertEqual(detalle.version, 2)
        self.assertEqual(detalle.nombre, "reciente.pdf")

    def test_pending_evaluations_stay_hidden_in_docente_view_until_concluded(self):
        self.completar(self.hitos[0])
        entrega = self.enviar()
        observado = entrega.detalles[0]
        for detalle in entrega.detalles:
            dictamen = "observado" if detalle.id == observado.id else "aprobado"
            ciclo.evaluar(self.db, entrega.id, detalle.id, self.director, dictamen, "Borrador interno")

        vista_docente = serialize_carpeta_detail(self.carpeta)
        detalles_docente = vista_docente["ciclo"]["entregas"][0]["detalles"]
        self.assertTrue(all(d["dictamen"] == "pendiente" and d["comentario"] is None for d in detalles_docente))

        vista_director = serialize_carpeta_detail(self.carpeta, incluir_evaluaciones_pendientes=True)
        detalles_director = vista_director["ciclo"]["entregas"][0]["detalles"]
        self.assertEqual(detalles_director[0]["dictamen"], "observado")
        self.assertEqual(detalles_director[0]["comentario"], "Borrador interno")

        # Un docente no puede ver borradores ni pasando vista=revision en el endpoint.
        respuesta_docente = obtener_detalle_carpeta(self.carpeta.id, vista="revision", current_user=self.docente, db=self.db)
        self.assertTrue(all(d["dictamen"] == "pendiente" and d["comentario"] is None for d in respuesta_docente["ciclo"]["entregas"][0]["detalles"]))

        # En autorrevisión, el Director solo ve borradores desde vista=revision, nunca en vista=docente.
        self.carpeta.asignacion.docente_id = self.director.id
        self.db.commit()
        como_docente = obtener_detalle_carpeta(self.carpeta.id, vista="docente", current_user=self.director, db=self.db)
        como_revisor = obtener_detalle_carpeta(self.carpeta.id, vista="revision", current_user=self.director, db=self.db)
        self.assertTrue(all(d["dictamen"] == "pendiente" and d["comentario"] is None for d in como_docente["ciclo"]["entregas"][0]["detalles"]))
        self.assertEqual(como_revisor["ciclo"]["entregas"][0]["detalles"][0]["comentario"], "Borrador interno")

        ciclo.concluir(self.db, entrega.id, self.director)
        publicada = obtener_detalle_carpeta(self.carpeta.id, vista="docente", current_user=self.director, db=self.db)
        self.assertEqual(publicada["ciclo"]["entregas"][0]["detalles"][0]["dictamen"], "observado")
        self.assertEqual(publicada["ciclo"]["entregas"][0]["detalles"][0]["comentario"], "Borrador interno")
