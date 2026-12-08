from datetime import date, datetime, timedelta, timezone
from io import BytesIO
import unittest

from openpyxl import load_workbook
from sqlalchemy.orm import Session

import test_ciclo as fixtures
from postgres_test import postgres_schema

from app import ciclo, configuracion, reportes
from app.catalogo import FORMATOS, inicializar_catalogo
from app.db.ciclo import CambioConfiguracion, ConfiguracionCurso, HitoEntrega, RequisitoHito
from app.db.models import Asignacion, Carpeta, CarpetaSeccion, Curso, PlantillaSeccion, Semestre, Usuario
from app.db.seed import crear_carpeta_para_asignacion
from app.db.serializers import serialize_carpeta_detail
from app.descargas_reportes import HOJA_TEXTO_COMPLETO, MAX_CELDA_EXCEL, excel, ficha_pdf
from app.routers.admin import ConfigurarCursoRequest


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

        curso_id, semestre_id = self.carpeta.asignacion.curso_id, self.carpeta.asignacion.semestre_id
        previa = configuracion.consultar(self.db, curso_id, semestre_id)
        for _ in range(2):
            inicializar_catalogo(self.db)
        self.db.commit()
        actual = configuracion.consultar(self.db, curso_id, semestre_id)
        self.assertEqual(actual["version"], previa["version"] + 1)
        self.assertEqual(self.db.query(CambioConfiguracion).count(), 0)
        with self.assertRaisesRegex(ciclo.ErrorCiclo, "La configuración cambió"):
            configuracion.guardar(
                self.db, curso_id, semestre_id,
                ConfigurarCursoRequest.model_validate({"version": previa["version"], "hitos": actual["hitos"]}),
                self.fixture.otro,
            )

        detalle = serialize_carpeta_detail(self.carpeta)
        vigentes = [s for s in detalle["secciones"] if not s["historica"]]
        self.assertEqual([s["plantilla"]["nombre"] for s in vigentes], [formato[1] for formato in FORMATOS])
        self.assertIn(seccion_anterior.id, {s["id"] for s in detalle["secciones"] if s["historica"]})
        cierre = detalle["ciclo"]["hitos"][2]
        self.assertEqual(set(cierre["item_ids"]), {s["plantilla"]["id"] for s in vigentes})

        # Simula una carpeta ya migrada que aún conserva un requisito histórico en el cierre.
        self.db.add(RequisitoHito(hito_id=cierre["id"], plantilla_id=seccion_anterior.plantilla_id))
        self.db.commit()
        anterior = configuracion.consultar(self.db, curso_id, semestre_id)
        with self.assertRaisesRegex(ciclo.ErrorCiclo, "histórico"):
            self.fixture.cargar(seccion_anterior)
        self.assertEqual(configuracion.consultar(self.db, curso_id, semestre_id), anterior)
        self.assertEqual(seccion_anterior.documentos, [])
        self.fixture.completar(cierre)
        entrega = self.fixture.enviar(2)
        self.assertEqual({d.seccion_id for d in entrega.detalles}, {s["id"] for s in vigentes})

    def test_migracion_sin_control_previo_persiste_version_dos(self):
        asignacion = self.carpeta.asignacion
        oferta = asignacion.curso_id, asignacion.semestre_id
        self.db.delete(self.db.get(ConfiguracionCurso, oferta))
        self.db.commit()
        self.assertIsNone(self.db.get(ConfiguracionCurso, oferta))
        inicializar_catalogo(self.db)
        self.db.commit()
        with Session(self.fixture.engine) as lectura:
            self.assertEqual(lectura.get(ConfiguracionCurso, oferta).version, 2)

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

        tercera = Asignacion(docente=asignacion.docente, curso=asignacion.curso, semestre=asignacion.semestre, seccion="QB")
        self.db.add(tercera)
        self.db.flush()
        crear_carpeta_para_asignacion(self.db, tercera, self.fixture.docente.id)
        self.db.commit()
        actualizada = reportes.generar(self.db, reportes.FiltrosReporte(), pagina=(1, 1))
        self.assertEqual(actualizada.total, 3)
        self.assertEqual(actualizada.resumen["Carpetas"], 3)

    def test_inicializar_catalogo_habilita_otros_semestres_sin_usuarios_demo(self):
        with postgres_schema() as engine, Session(engine) as db:
            for _ in range(2):
                inicializar_catalogo(db)
            db.commit()
            self.assertEqual(db.query(Usuario).count(), 0)
            self.assertEqual(db.query(PlantillaSeccion).filter(PlantillaSeccion.formato_oficial.has()).count(), len(FORMATOS))
            self.assertEqual(db.query(PlantillaSeccion).filter(~PlantillaSeccion.formato_oficial.has()).count(), 0)

            docente = Usuario(nombre="Docente QA", email="doc-qa@example.test", password_hash="x", rol="docente", escuela="Sistemas")
            curso = Curso(codigo="SIS-99", nombre="Curso futuro", escuela="Sistemas", ciclo=7)
            sem_futuro = Semestre(nombre="2027-I", inicio=date(2027, 4, 1), fin=date(2027, 7, 31),
                                  fecha_limite=datetime(2027, 8, 5, tzinfo=timezone.utc))
            sem_oficial = Semestre(nombre="2026-II", inicio=date(2026, 8, 24), fin=date(2026, 12, 18),
                                   fecha_limite=datetime(2026, 12, 22, tzinfo=timezone.utc))
            db.add_all([docente, curso, sem_futuro, sem_oficial])
            db.flush()

            asig_futuro = Asignacion(docente=docente, curso=curso, semestre=sem_futuro, seccion="A")
            asig_oficial = Asignacion(docente=docente, curso=curso, semestre=sem_oficial, seccion="A")
            db.add_all([asig_futuro, asig_oficial])
            db.flush()

            carpeta_futuro = crear_carpeta_para_asignacion(db, asig_futuro, docente.id)
            ciclo.inicializar_carpeta(db, carpeta_futuro)
            carpeta_oficial = crear_carpeta_para_asignacion(db, asig_oficial, docente.id)
            ciclo.inicializar_carpeta(db, carpeta_oficial)
            db.commit()

            nombres_futuros = [
                "DECLARACIÓN DE CARGA HORARIA 2027-I" if codigo == "carga_horaria" else nombre
                for codigo, nombre, _, _ in FORMATOS
            ]
            self.assertEqual([s.plantilla.nombre for s in carpeta_futuro.secciones], nombres_futuros)
            self.assertEqual([s.plantilla.nombre for s in carpeta_oficial.secciones], [formato[1] for formato in FORMATOS])
            config = configuracion.consultar(db, curso.id, sem_futuro.id)
            self.assertEqual(set(config["hitos"][2]["item_ids"]), {s.plantilla_id for s in carpeta_futuro.secciones})
            futuro = carpeta_futuro.secciones[0].plantilla
            oficial = carpeta_oficial.secciones[0].plantilla
            self.assertEqual(futuro.codigo_oficial, oficial.codigo_oficial)
            self.assertNotEqual(futuro.id, oficial.id)
            futuro.nombre = "QA Información general 2027-I"
            db.commit()
            self.assertEqual(oficial.nombre, FORMATOS[0][1])
            config["hitos"][2]["item_ids"] = [futuro.id]
            configuracion.guardar(
                db, curso.id, sem_futuro.id, ConfigurarCursoRequest.model_validate(config), docente,
            )
            cierre = configuracion.consultar(db, curso.id, sem_futuro.id)["hitos"][2]
            self.assertEqual(cierre["item_ids"], [futuro.id])
            self.assertEqual(len(configuracion.consultar(db, curso.id, sem_oficial.id)["hitos"][2]["item_ids"]), len(FORMATOS))
            seccion = next(s for s in carpeta_futuro.secciones if s.plantilla_id == futuro.id)
            ciclo.cargar(db, seccion.id, docente, "qa-cierre.pdf", b"%PDF-1.4\nQA", self.fixture.root)
            presentada = ciclo.enviar(db, carpeta_futuro.id, cierre["id"], docente, self.fixture.root)
            self.assertEqual([d.seccion_id for d in presentada.detalles], [seccion.id])
            self.assertEqual(serialize_carpeta_detail(carpeta_futuro)["metricas"]["porcentaje_avance"], 100)

    def test_exportacion_sanea_caracteres_de_control_y_conserva_observaciones_extensas(self):
        normal = reportes.Reporte(
            titulo="Detalle por docente",
            columnas=(("docente", "Docente"), ("observaciones", "Observaciones")),
            filas=[{"docente": "Docente Normal", "observaciones": "Sin novedades"}],
            resumen={"Carpetas": 1},
            total=1,
        )
        libro_normal = load_workbook(BytesIO(excel(normal)))
        self.assertEqual(libro_normal.sheetnames, ["Reporte", "Resumen"])
        libro_normal.close()

        segundo_tramo = "=CONTINUACION\x02DE_OBS"
        texto_largo = ("A" * MAX_CELDA_EXCEL) + segundo_tramo
        extenso = reportes.Reporte(
            titulo="Detalle\x01 por docente",
            columnas=(
                ("docente", "Docente"), ("semestre", "Semestre"), ("curso", "Curso"), ("seccion", "Sección"),
                ("formato", "Formato"), ("catalogo", "Catálogo"), ("version", "Última versión"),
                ("estado", "Estado documental"), ("hito", "Último hito presentado"),
                ("presentacion", "Presentación (hora Perú)"), ("dictamen", "Evaluación"),
                ("titulo_presentado", "Nombre en la entrega"), ("observaciones", "Observaciones"),
            ),
            filas=[{
                "docente": "=Docente\x01QA\x0b\x0c\x1f\ufffe\uffff", "semestre": "2026-II",
                "curso": "SIS-01 · Curso", "seccion": "A", "formato": "SILABO", "catalogo": "Vigente",
                "version": 1, "estado": "Observado", "hito": "Inicio", "presentacion": "01/12/2026 10:00",
                "dictamen": "Observado", "titulo_presentado": "SILABO", "observaciones": texto_largo,
            }],
            resumen={"Carpetas": 1, "Formatos": 1},
            total=1,
        )
        libro = load_workbook(BytesIO(excel(extenso)))
        self.assertEqual(libro.sheetnames, ["Reporte", "Resumen", HOJA_TEXTO_COMPLETO])
        hoja = libro["Reporte"]
        self.assertEqual((hoja["A2"].data_type, hoja["A2"].value), ("s", "=DocenteQA"))
        valor_obs = hoja["M2"].value
        self.assertEqual(len(valor_obs), MAX_CELDA_EXCEL)
        self.assertIn(HOJA_TEXTO_COMPLETO, valor_obs)
        extra = libro[HOJA_TEXTO_COMPLETO]
        partes = [extra.cell(row=r, column=4).value for r in range(2, extra.max_row + 1)]
        self.assertEqual([extra.cell(row=r, column=4).data_type for r in range(2, extra.max_row + 1)], ["s", "s"])
        self.assertEqual("".join(partes), ("A" * MAX_CELDA_EXCEL) + "=CONTINUACIONDE_OBS")
        libro.close()
        self.assertTrue(ficha_pdf(extenso).startswith(b"%PDF-"))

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
