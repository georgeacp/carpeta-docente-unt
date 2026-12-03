from datetime import datetime, timedelta, timezone
from io import BytesIO
import unittest

from openpyxl import load_workbook

from app import ciclo, configuracion, reportes
from app.catalogo import FORMATOS, inicializar_catalogo
from app.db.ciclo import CambioConfiguracion, HitoEntrega, RequisitoHito
from app.db.models import Asignacion, Carpeta, CarpetaSeccion, Semestre
from app.db.seed import crear_carpeta_para_asignacion
from app.db.serializers import serialize_carpeta_detail
from app.descargas_reportes import excel, ficha_pdf
from app.routers.admin import ConfigurarCursoRequest
import test_ciclo as fixtures


class CatalogoReportesTest(unittest.TestCase):
    def setUp(self):
        self.fixture = fixtures.CicloTest()
        self.fixture.setUp()
        self.db = self.fixture.db
        self.carpeta = self.fixture.carpeta

    def tearDown(self):
        self.fixture.tearDown()

    def test_catalogo_conserva_requisitos_y_formatos_de_una_oferta_bloqueada(self):
        silabo = self.carpeta.secciones[0]
        titulo_anterior = "2. Sílabo por competencias visado"
        silabo.plantilla.nombre = titulo_anterior
        semestre = Semestre(nombre="QA-OTRO", inicio=self.carpeta.asignacion.semestre.inicio,
                            fin=self.carpeta.asignacion.semestre.fin, fecha_limite=self.carpeta.asignacion.semestre.fecha_limite)
        otra = Carpeta(asignacion=Asignacion(docente=self.fixture.docente,
                       curso=self.carpeta.asignacion.curso, semestre=semestre, seccion="QA"))
        otra.secciones.append(CarpetaSeccion(plantilla=silabo.plantilla))
        self.db.add(otra)
        self.db.commit()

        self.fixture.completar(self.fixture.hitos[2])
        entrega = self.fixture.enviar(2)
        self.fixture.evaluar(entrega)
        ciclo.concluir(self.db, entrega.id, self.fixture.director)
        respaldo = [(d.seccion_id, d.titulo, d.documento_id, d.dictamen) for d in entrega.detalles]
        requisitos_anteriores = ciclo.consultar(self.db, self.carpeta)["hitos"]
        titulos_anteriores = [s.plantilla.nombre for s in self.carpeta.secciones]
        documento = silabo.documentos[0]
        for _ in range(2):
            inicializar_catalogo(self.db)
        self.db.commit()
        detalle = serialize_carpeta_detail(self.carpeta)
        self.assertEqual([s["plantilla"]["nombre"] for s in detalle["secciones"]], titulos_anteriores)
        self.assertEqual(detalle["ciclo"]["hitos"], requisitos_anteriores)
        self.assertEqual(detalle["ciclo"]["estado"], "aprobada")
        self.assertEqual([(d.seccion_id, d.titulo, d.documento_id, d.dictamen) for d in entrega.detalles], respaldo)
        self.assertEqual(silabo.plantilla.nombre, titulo_anterior)
        self.assertEqual(silabo.documentos[0].id, documento.id)
        self.assertTrue((self.fixture.root / documento.ruta).is_file())
        self.assertEqual(otra.secciones[0].plantilla.nombre, titulo_anterior)

        nueva = Asignacion(docente=self.fixture.docente, curso=self.carpeta.asignacion.curso,
                           semestre=self.carpeta.asignacion.semestre, seccion="QA")
        self.db.add(nueva)
        self.db.flush()
        carpeta_nueva = crear_carpeta_para_asignacion(self.db, nueva, self.fixture.docente.id)
        self.db.expire(carpeta_nueva, ["secciones"])
        self.assertEqual([s.plantilla.nombre for s in carpeta_nueva.secciones], titulos_anteriores)

    def test_catalogo_migra_oferta_sin_evidencia_y_cierre_excluye_requisitos_retirados(self):
        silabo = self.carpeta.secciones[0]
        silabo.plantilla.nombre = "2. Sílabo por competencias visado"
        seccion_anterior = self.carpeta.secciones[-1]
        self.db.commit()

        for _ in range(2):
            inicializar_catalogo(self.db)
        detalle = serialize_carpeta_detail(self.carpeta)
        vigentes = [s for s in detalle["secciones"] if not s["historica"]]
        self.assertEqual([s["plantilla"]["nombre"] for s in vigentes], [formato[1] for formato in FORMATOS])
        self.assertIn(seccion_anterior.id, {s["id"] for s in detalle["secciones"] if s["historica"]})
        cierre = detalle["ciclo"]["hitos"][2]
        self.assertEqual(set(cierre["item_ids"]), {s["plantilla"]["id"] for s in vigentes})

        # Simula una carpeta ya migrada que aún conserva un requisito histórico en el cierre.
        self.db.add(RequisitoHito(hito_id=cierre["id"], plantilla_id=seccion_anterior.plantilla_id))
        self.db.commit()
        curso_id, semestre_id = self.carpeta.asignacion.curso_id, self.carpeta.asignacion.semestre_id
        anterior = configuracion.consultar(self.db, curso_id, semestre_id)
        with self.assertRaisesRegex(ciclo.ErrorCiclo, "histórico"):
            self.fixture.cargar(seccion_anterior)
        self.assertEqual(configuracion.consultar(self.db, curso_id, semestre_id), anterior)
        self.assertEqual(seccion_anterior.documentos, [])
        self.fixture.completar(cierre)
        entrega = self.fixture.enviar(2)
        self.assertEqual({d.seccion_id for d in entrega.detalles}, {s["id"] for s in vigentes})

    def test_catalogo_conserva_la_configuracion_guardada_aunque_sea_editable(self):
        asignacion = self.carpeta.asignacion
        oferta = asignacion.curso_id, asignacion.semestre_id
        original = configuracion.consultar(self.db, *oferta)
        original["hitos"][0]["item_ids"] = [self.carpeta.secciones[-1].plantilla_id]
        guardada = configuracion.guardar(
            self.db, *oferta, ConfigurarCursoRequest.model_validate(
                {"version": original["version"], "hitos": original["hitos"]}
            ), self.fixture.otro,
        )
        self.assertFalse(guardada["bloqueada"])
        for _ in range(2):
            inicializar_catalogo(self.db)
            self.db.commit()
            self.assertEqual(configuracion.consultar(self.db, *oferta), guardada)
            self.assertEqual(self.db.query(CambioConfiguracion).count(), 1)
            self.assertFalse(any(s.plantilla.formato_oficial for s in self.carpeta.secciones))

    def test_reporte_separa_carga_presentacion_y_hito_vencido(self):
        hito = self.db.get(HitoEntrega, self.fixture.hitos[0]["id"])
        hito.fecha_limite = datetime.now(timezone.utc) - timedelta(days=1)
        self.fixture.docente.nombre = "=QA()"
        self.db.commit()
        self.fixture.completar(self.fixture.hitos[0])
        avance = reportes.generar(self.db, reportes.FiltrosReporte())
        self.assertEqual(avance.resumen["Con documentos"], 1)
        self.assertEqual(avance.resumen["Con entrega formal"], 0)
        filtros = reportes.FiltrosReporte(tipo="pendientes", hito="inicio")
        self.assertEqual(reportes.generar(self.db, filtros).resumen["Vencidos sin entrega"], 1)
        self.fixture.enviar()
        resultado = reportes.generar(self.db, filtros)
        self.assertEqual(resultado.resumen["Vencidos sin entrega"], 0)
        self.assertEqual(resultado.resumen["Por revisar"], 1)
        self.assertEqual(resultado.resumen["Entregas tardías"], 1)
        libro = load_workbook(BytesIO(excel(resultado)))
        celda = libro["Reporte"]["A2"]
        self.assertEqual((celda.data_type, celda.value), ("s", "=QA()"))
        libro.close()
        detalle = reportes.generar(self.db, reportes.FiltrosReporte(tipo="docente", docente_id=self.fixture.docente.id))
        self.assertTrue(ficha_pdf(detalle).startswith(b"%PDF-"))

    def test_vista_paginada_conserva_el_orden_y_totales_de_las_descargas(self):
        asignacion = self.carpeta.asignacion
        otra = Asignacion(docente=asignacion.docente, curso=asignacion.curso, semestre=asignacion.semestre, seccion="QA")
        self.db.add(otra)
        self.db.flush()
        crear_carpeta_para_asignacion(self.db, otra, self.fixture.docente.id)
        for hito in self.db.query(HitoEntrega):
            hito.fecha_limite = datetime.now(timezone.utc) - timedelta(days=1)
        self.db.commit()
        for filtros in (
            reportes.FiltrosReporte(),
            reportes.FiltrosReporte(tipo="docente", docente_id=self.fixture.docente.id),
            reportes.FiltrosReporte(tipo="pendientes"),
        ):
            with self.subTest(tipo=filtros.tipo):
                completo = reportes.generar(self.db, filtros)
                self.assertGreaterEqual(completo.total, 2)
                primera = reportes.generar(self.db, filtros, pagina=(0, 1))
                segunda = reportes.generar(self.db, filtros, pagina=(1, 1))
                fuera = reportes.generar(self.db, filtros, pagina=(2**64, 1))
                self.assertEqual(primera.filas + segunda.filas, completo.filas[:2])
                self.assertEqual(fuera.filas, [])
                self.assertEqual({primera.total, segunda.total, fuera.total}, {len(completo.filas)})
                self.assertEqual(fuera.resumen, completo.resumen)
                solo_filas = reportes.generar(self.db, filtros, pagina=(1, 1), incluir_resumen=False)
                self.assertEqual(solo_filas.filas, segunda.filas)
                self.assertIsNone(solo_filas.resumen)
                self.assertIsNone(solo_filas.total)

    def test_pendientes_distingue_el_ultimo_intento_de_retrasos_anteriores(self):
        hito = self.db.get(HitoEntrega, self.fixture.hitos[0]["id"])
        hito.fecha_limite = datetime.now(timezone.utc) - timedelta(days=1)
        self.db.commit()
        self.fixture.completar(self.fixture.hitos[0])
        anterior = self.fixture.enviar()
        self.fixture.evaluar(anterior, "observado", "Corregir la evidencia")
        ciclo.concluir(self.db, anterior.id, self.fixture.director)
        self.fixture.cargar(self.carpeta.secciones[0])
        hito.fecha_limite = datetime.now(timezone.utc) + timedelta(days=1)
        self.db.commit()
        nuevo = self.fixture.enviar()
        filtros = reportes.FiltrosReporte(tipo="pendientes", hito="inicio")
        filas = reportes.generar(self.db, filtros).filas
        self.assertEqual([(fila["numero"], fila["situacion"], fila["tardia"]) for fila in filas], [
            (nuevo.numero, "Pendiente de revisión", "No"),
            (anterior.numero, "Observada", "Sí"),
        ])
