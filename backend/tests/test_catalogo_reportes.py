from datetime import datetime, timedelta, timezone
from io import BytesIO
import unittest

from openpyxl import load_workbook

from app import ciclo, reportes
from app.catalogo import FORMATOS, inicializar_catalogo
from app.db.ciclo import HitoEntrega
from app.db.models import Asignacion, Carpeta, CarpetaSeccion, Semestre
from app.db.seed import crear_carpeta_para_asignacion
from app.db.serializers import serialize_carpeta_detail
from app.descargas_reportes import excel, ficha_pdf
import test_ciclo as fixtures


class CatalogoReportesTest(unittest.TestCase):
    def setUp(self):
        self.fixture = fixtures.CicloTest()
        self.fixture.setUp()
        self.db = self.fixture.db
        self.carpeta = self.fixture.carpeta

    def tearDown(self):
        self.fixture.tearDown()

    def test_catalogo_idempotente_conserva_archivos_dictamenes_y_otros_semestres(self):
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
        documento = silabo.documentos[0]
        for _ in range(2):
            inicializar_catalogo(self.db)
        self.db.commit()
        detalle = serialize_carpeta_detail(self.carpeta)
        esperados = [formato[1] for formato in FORMATOS]
        self.assertEqual([s["plantilla"]["nombre"] for s in detalle["secciones"] if not s["historica"]], esperados)
        self.assertEqual(detalle["ciclo"]["estado"], "aprobada")
        self.assertEqual([(d.seccion_id, d.titulo, d.documento_id, d.dictamen) for d in entrega.detalles], respaldo)
        self.assertEqual(silabo.plantilla.nombre, esperados[2])
        self.assertEqual(silabo.documentos[0].id, documento.id)
        self.assertTrue((self.fixture.root / documento.ruta).is_file())
        self.assertEqual(otra.secciones[0].plantilla.nombre, titulo_anterior)

        nueva = Asignacion(docente=self.fixture.docente, curso=self.carpeta.asignacion.curso,
                           semestre=self.carpeta.asignacion.semestre, seccion="QA")
        self.db.add(nueva)
        self.db.flush()
        carpeta_nueva = crear_carpeta_para_asignacion(self.db, nueva, self.fixture.docente.id)
        self.db.expire(carpeta_nueva, ["secciones"])
        self.assertEqual([s.plantilla.nombre for s in carpeta_nueva.secciones], esperados)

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
