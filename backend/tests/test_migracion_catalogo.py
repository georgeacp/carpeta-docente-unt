from datetime import date, datetime, timezone
import json
import unittest
from unittest.mock import patch

from fastapi import FastAPI
from fastapi.testclient import TestClient
from sqlalchemy.exc import IntegrityError

import test_ciclo as fixtures

from app import ciclo, migracion_catalogo
from app.catalogo import FORMATOS, FORMATOS_INICIO, inicializar_catalogo, plantillas_oficiales
from app.core.config import settings
from app.core.security import get_current_user
from app.db.ciclo import CambioConfiguracion, MigracionCatalogo
from app.db.database import get_db
from app.db.models import Asignacion, CarpetaSeccion, FormatoDescargable, Semestre
from app.db.seed import crear_carpeta_para_asignacion
from app.formatos import guardar_archivo_formato
from app.routers import admin, formatos


class MigracionCatalogoTest(unittest.TestCase):
    def setUp(self):
        self.fixture = fixtures.CicloTest()
        self.fixture.setUp()
        self.addCleanup(self.fixture.tearDown)
        self.db = self.fixture.db
        self.carpeta = self.fixture.carpeta
        self.docente = self.fixture.docente
        self.director = self.fixture.director
        self.admin = self.fixture.otro
        self.admin.rol = "admin"
        self.oferta = (self.carpeta.asignacion.curso_id, self.carpeta.asignacion.semestre_id)

    def crear_semestre_futuro(self):
        semestre = Semestre(
            nombre="2027-I", inicio=date(2027, 4, 1), fin=date(2027, 7, 31),
            fecha_limite=datetime(2027, 7, 31, tzinfo=timezone.utc), activo=False,
        )
        self.db.add(semestre)
        self.db.flush()
        return semestre

    def test_migra_el_curso_y_revisa_de_nuevo_sin_mover_el_historial(self):
        f = self.fixture
        inicio = f.hitos[0]
        asignacion = Asignacion(docente_id=self.docente.id, curso_id=self.oferta[0],
                               semestre_id=self.oferta[1], seccion="QA-B")
        self.db.add(asignacion)
        self.db.flush()
        segunda = crear_carpeta_para_asignacion(self.db, asignacion, self.admin.id)
        ciclo.inicializar_carpeta(self.db, segunda)
        self.db.commit()
        f.completar(inicio)
        entrega = f.enviar()
        f.evaluar(entrega)
        ciclo.concluir(self.db, entrega.id, self.director)
        anterior = ciclo.consultar(self.db, self.carpeta)["entregas"][0]
        for seccion in segunda.secciones:
            if seccion.plantilla_id in inicio["item_ids"]:
                f.cargar(seccion)
        observada = ciclo.enviar(self.db, segunda.id, inicio["id"], self.docente, f.root)
        f.evaluar(observada, "observado", "QA: completar")
        ciclo.concluir(self.db, observada.id, self.director)
        inicializar_catalogo(self.db)
        self.db.commit()

        def vista():
            return migracion_catalogo.previsualizar(self.db, *self.oferta, f.root)

        def aplicar(previa, pares=None):
            payload = migracion_catalogo.AplicarMigracion.model_validate({
                "token": previa["token"], "correspondencias": pares or [],
            })
            return migracion_catalogo.aplicar(self.db, *self.oferta, payload, self.admin, f.root)

        self.assertFalse(vista()["puede_aplicar"])
        with self.assertRaisesRegex(ciclo.ErrorCiclo, "subsanaciones"):
            aplicar(vista())
        self.assertEqual(self.db.query(MigracionCatalogo).count(), 0)
        reenvio = ciclo.enviar(self.db, segunda.id, inicio["id"], self.docente, f.root)
        f.evaluar(reenvio)
        ciclo.concluir(self.db, reenvio.id, self.director)
        vieja = vista()
        self.assertTrue(vieja["puede_aplicar"])
        self.assertEqual([h["nombre"] for h in vieja["hitos"]], ["Inicio", "Seguimiento", "Cierre integral"])
        f.cargar(self.carpeta.secciones[0])
        with self.assertRaisesRegex(ciclo.ErrorCiclo, "curso cambió"):
            aplicar(vieja)
        self.assertEqual(self.db.query(MigracionCatalogo).count(), 0)

        previa = vista()
        item = next(p for p in plantillas_oficiales(self.db, self.carpeta.asignacion.semestre)
                    if p.codigo_oficial == "silabo")
        origen_id = anterior["detalles"][0]["documento_id"]
        pares = [{"documento_id": origen_id, "plantilla_id": item.id}]
        with patch.object(self.db, "commit", side_effect=IntegrityError("", {}, Exception("QA"))):
            with self.assertRaisesRegex(ciclo.ErrorCiclo, "No se pudo aplicar"):
                aplicar(previa, pares)
        self.assertEqual(vista(), previa)
        respuesta = aplicar(previa, pares)
        self.assertEqual(aplicar(previa, pares), respuesta)
        self.assertTrue(vista()["aplicada"])
        self.assertEqual(ciclo.consultar(self.db, self.carpeta)["entregas"][0], anterior)
        self.assertEqual(observada.detalles[0].subsanada_en_entrega_id, reenvio.id)
        for carpeta in (self.carpeta, segunda):
            self.assertEqual(sum(bool(s.plantilla.codigo_oficial) for s in carpeta.secciones), len(FORMATOS))
            self.assertEqual(ciclo.consultar(self.db, carpeta)["hitos"][0]["item_ids"], inicio["item_ids"])
        tercera_asignacion = Asignacion(docente_id=self.docente.id, curso_id=self.oferta[0],
                                       semestre_id=self.oferta[1], seccion="QA-C")
        self.db.add(tercera_asignacion)
        self.db.flush()
        tercera = crear_carpeta_para_asignacion(self.db, tercera_asignacion, self.admin.id)
        ciclo.inicializar_carpeta(self.db, tercera)
        self.db.commit()
        for seccion in tercera.secciones:
            if seccion.plantilla.codigo_oficial in FORMATOS_INICIO:
                f.cargar(seccion)
        inicio_nuevo = ciclo.consultar(self.db, tercera)["hitos"][0]
        self.assertEqual(
            set(inicio_nuevo["item_ids"]),
            {s.plantilla_id for s in tercera.secciones if s.plantilla.codigo_oficial in FORMATOS_INICIO},
        )
        primera_entrega = ciclo.enviar(self.db, tercera.id, inicio_nuevo["id"], self.docente, f.root)
        self.assertEqual(primera_entrega.estado, "pendiente")
        self.assertEqual(
            {detalle.seccion_id for detalle in primera_entrega.detalles},
            {s.id for s in tercera.secciones if s.plantilla.codigo_oficial in FORMATOS_INICIO},
        )

        nuevo_item = next(s for s in self.carpeta.secciones if s.plantilla_id == item.id)
        nuevo_doc = nuevo_item.documentos[0]
        self.assertNotEqual(nuevo_doc.id, origen_id)
        self.assertEqual(nuevo_item.estado, "entregado")
        auditoria = json.loads(self.db.get(CambioConfiguracion, respuesta["cambio_id"]).nueva)
        self.assertEqual(auditoria["migracion"][0]["documento_origen_id"], origen_id)
        seguimiento = ciclo.consultar(self.db, self.carpeta)["hitos"][1]
        f.completar(seguimiento)
        nueva = ciclo.enviar(self.db, self.carpeta.id, seguimiento["id"], self.docente, f.root)
        self.assertEqual(next(d for d in nueva.detalles if d.documento_id == nuevo_doc.id).dictamen, "pendiente")
        f.evaluar(nueva)
        ciclo.concluir(self.db, nueva.id, self.director)
        self.assertEqual(nueva.estado, "aprobada")

    def test_previa_y_descarga_distinguen_evidencia_anterior_de_copias_oficiales(self):
        f = self.fixture
        anterior = f.cargar(self.carpeta.secciones[0])
        futuro = self.crear_semestre_futuro()
        inicializar_catalogo(self.db)
        copia = next(p for p in plantillas_oficiales(self.db, futuro) if p.codigo_oficial == "carga_horaria")
        seccion = CarpetaSeccion(carpeta=self.carpeta, plantilla=copia, estado="pendiente")
        self.db.add(seccion)
        self.db.commit()
        documento_copia = f.cargar(seccion)

        previa = migracion_catalogo.previsualizar(self.db, *self.oferta, f.root)
        disponibles = [doc["id"] for doc in previa["carpetas"][0]["documentos"] if doc["disponible"]]
        self.assertEqual(disponibles, [anterior.id])
        _, ruta = migracion_catalogo.archivo_para_revision(self.db, *self.oferta, anterior.id, f.root)
        self.assertTrue(ruta.is_file())
        with self.assertRaises(ciclo.ErrorCiclo):
            migracion_catalogo.archivo_para_revision(self.db, *self.oferta, documento_copia.id, f.root)

    def test_catalogo_informa_el_uso_de_la_plantilla_que_se_edita(self):
        inicializar_catalogo(self.db)
        base = formatos.consultar_items_documentales(self.oferta[1], self.admin, self.db)
        silabo = next(i for i in base["items"] if i["codigo"] == "silabo")
        self.assertTrue(silabo["en_uso"])
        self.assertFalse(silabo["editable"])

        futuro = self.crear_semestre_futuro()
        inicializar_catalogo(self.db)
        copia = next(i for i in formatos.consultar_items_documentales(futuro.id, self.admin, self.db)["items"]
                     if i["codigo"] == "silabo")
        self.assertNotEqual(copia["id"], silabo["id"])
        self.assertFalse(copia["en_uso"])
        self.assertTrue(copia["editable"])

        asignacion = Asignacion(docente_id=self.docente.id, curso_id=self.oferta[0],
                               semestre_id=futuro.id, seccion="QA-F")
        self.db.add(asignacion)
        self.db.flush()
        carpeta = crear_carpeta_para_asignacion(self.db, asignacion, self.admin.id)
        ciclo.inicializar_carpeta(self.db, carpeta)
        self.db.commit()
        copia = next(i for i in formatos.consultar_items_documentales(futuro.id, self.admin, self.db)["items"]
                     if i["codigo"] == "silabo")
        self.assertTrue(copia["en_uso"])
        self.assertTrue(copia["editable"])

    def test_catalogo_descarga_la_plantilla_utilizable_y_conserva_la_indicacion(self):
        futuro = self.crear_semestre_futuro()
        inicializar_catalogo(self.db)
        items = plantillas_oficiales(self.db, self.carpeta.asignacion.semestre)
        silabo = next(p for p in items if p.codigo_oficial == "silabo")
        contenido_valido = b"%PDF-1.4\nQA"
        for nombre, contenido in (("QA útil.pdf", contenido_valido), ("QA vacía.docx", b"")):
            limpio, ruta, ext, tamano = guardar_archivo_formato(nombre, contenido, self.fixture.root)
            self.db.add(FormatoDescargable(titulo=nombre, nombre_archivo=limpio, plantilla_id=silabo.id,
                                         ruta=ruta, extension=ext, tamano_mb=tamano, subido_por=self.admin.id))
        self.db.commit()
        app = FastAPI()
        app.include_router(formatos.router)
        app.include_router(admin.router)
        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[get_current_user] = lambda: self.docente
        with patch.object(settings, "UPLOAD_DIR", str(self.fixture.root)), TestClient(app) as client:
            respuesta = client.get("/api/formatos/items-documentales").json()
            self.assertEqual(len(respuesta["items"]), len(FORMATOS))
            declaracion = next(i for i in respuesta["items"] if i["codigo"] == "carga_horaria")
            self.assertEqual(declaracion["nombre"], "DECLARACIÓN DE CARGA HORARIA 2026-II")
            self.assertTrue(declaracion["en_uso"])
            items_futuros = client.get(f"/api/formatos/items-documentales?semestre_id={futuro.id}").json()["items"]
            declaracion_futura = next(i for i in items_futuros if i["codigo"] == "carga_horaria")
            self.assertEqual(declaracion_futura["nombre"], "DECLARACIÓN DE CARGA HORARIA 2027-I")
            self.assertFalse(declaracion_futura["en_uso"])
            self.assertIn("secretaría", declaracion["descripcion"])
            self.assertEqual(declaracion["formatos"], [])
            item = next(i for i in respuesta["items"] if i["codigo"] == "silabo")
            self.assertEqual(len(item["formatos"]), 1)
            archivo = client.get(f"/api/formatos/{item['formatos'][0]['id']}/descargar")
            self.assertEqual(archivo.content, contenido_valido)
            protegida = client.get(f"/api/admin/cursos/{self.oferta[0]}/semestres/{self.oferta[1]}/migracion-catalogo")
            self.assertEqual(protegida.status_code, 403)
