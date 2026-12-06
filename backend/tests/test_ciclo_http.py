import unittest

from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

import test_ciclo as fixtures

from app import ciclo
from app.core.config import settings
from app.core.security import get_current_user
from app.db.database import get_db
from app.db.models import Documento
from app.routers import carpetas, revision


class CicloHttpTest(unittest.TestCase):
    def setUp(self):
        self.fixture = fixtures.CicloTest()
        self.fixture.setUp()
        self.usuario = self.fixture.docente
        self.previous_storage = settings.UPLOAD_DIR
        settings.UPLOAD_DIR = str(self.fixture.root)
        app = FastAPI()
        app.include_router(carpetas.router)
        app.include_router(revision.router)

        @app.exception_handler(ciclo.ErrorCiclo)
        async def error_ciclo(request, error):
            return JSONResponse(status_code=error.status_code, content={"detail": str(error)})

        app.dependency_overrides[get_current_user] = lambda: self.usuario
        app.dependency_overrides[get_db] = lambda: self.fixture.db
        self.app = app
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        settings.UPLOAD_DIR = self.previous_storage
        self.fixture.tearDown()

    def enviar(self, hito=0):
        return self.client.post(f"/api/carpetas/{self.fixture.carpeta.id}/entregas", json={"hito_id": self.fixture.hitos[hito]["id"]})

    def test_full_http_observe_correct_resubmit_approve(self):
        self.fixture.completar(self.fixture.hitos[0])
        response = self.enviar()
        self.assertEqual(response.status_code, 200, response.text)
        self.assertTrue(response.json()["bloqueada"])
        entrega = response.json()["ciclo"]["entregas"][0]
        self.usuario = self.fixture.director
        for detalle in entrega["detalles"]:
            evaluation = self.client.put(f'/api/revision/entregas/{entrega["id"]}/documentos/{detalle["id"]}', json={"dictamen": "observado", "comentario": "Precisar evidencia"})
            self.assertEqual(evaluation.status_code, 200, evaluation.text)
        concluded = self.client.post(f'/api/revision/entregas/{entrega["id"]}/dictamen')
        self.assertEqual(concluded.json()["estado_ciclo"], "observada")
        self.usuario = self.fixture.docente
        uploaded = self.client.post(f"/api/carpetas/secciones/{self.fixture.carpeta.secciones[0].id}/documentos", files={"archivo": ("correccion.pdf", b"%PDF-1.4\ncorreccion\n%%EOF", "application/pdf")})
        self.assertEqual(uploaded.status_code, 200, uploaded.text)
        self.assertEqual(uploaded.json()["ciclo"]["entregas"][0]["detalles"][0]["dictamen"], "observado")
        reenviada = self.enviar()
        self.assertEqual(reenviada.json()["estado_ciclo"], "reenviada")
        siguiente = reenviada.json()["ciclo"]["entregas"][0]
        self.assertIsNone(siguiente["director_nombre"])
        self.usuario = self.fixture.director
        for detalle in siguiente["detalles"]:
            self.client.put(f'/api/revision/entregas/{siguiente["id"]}/documentos/{detalle["id"]}', json={"dictamen": "aprobado"})
        aprobada = self.client.post(f'/api/revision/entregas/{siguiente["id"]}/dictamen')
        self.assertEqual(aprobada.json()["estado_ciclo"], "en_progreso")
        self.assertFalse(aprobada.json()["bloqueada"])
        result = aprobada.json()["ciclo"]["entregas"][0]
        self.assertEqual(result["director_id"], self.fixture.director.id)
        self.assertEqual(result["director_nombre"], self.fixture.director.nombre)

    def test_download_requires_identity_and_does_not_fabricate_missing_file(self):
        self.fixture.cargar(self.fixture.carpeta.secciones[0])
        documento = self.fixture.db.query(Documento).one()
        url = f"/api/carpetas/documentos/{documento.id}/descargar"
        self.app.dependency_overrides.pop(get_current_user)
        self.assertEqual(self.client.get(url).status_code, 401)
        self.app.dependency_overrides[get_current_user] = lambda: self.usuario
        self.usuario = self.fixture.otro
        self.assertEqual(self.client.get(url).status_code, 403)
        self.usuario = self.fixture.docente
        self.assertEqual(self.client.get(url).status_code, 200)
        archivo = self.fixture.root / documento.ruta
        archivo.unlink()
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertFalse(archivo.exists())

    def test_preview_requires_identity_and_authorization_and_handles_missing_file(self):
        self.fixture.cargar(self.fixture.carpeta.secciones[0])
        documento = self.fixture.db.query(Documento).one()
        url = f"/api/carpetas/documentos/{documento.id}/ver"

        self.app.dependency_overrides.pop(get_current_user)
        self.assertEqual(self.client.get(url).status_code, 401)

        self.app.dependency_overrides[get_current_user] = lambda: self.usuario
        self.usuario = self.fixture.otro
        self.assertEqual(self.client.get(url).status_code, 403)

        self.usuario = self.fixture.director
        res_director = self.client.get(url)
        self.assertEqual(res_director.status_code, 200)

        self.usuario = self.fixture.docente
        res_docente = self.client.get(url)
        self.assertEqual(res_docente.status_code, 200)

        archivo = self.fixture.root / documento.ruta
        archivo.unlink()
        self.assertEqual(self.client.get(url).status_code, 404)
        self.assertFalse(archivo.exists())

        self.assertEqual(self.client.get("/api/carpetas/documentos/999999/ver").status_code, 404)

    def test_preview_returns_inline_headers_for_pdf_and_images(self):
        seccion = self.fixture.carpeta.secciones[0]
        pdf_bytes = b"%PDF-1.4\npreview-ok\n%%EOF"
        doc_pdf = self.fixture.cargar(seccion, pdf_bytes)
        res_pdf = self.client.get(f"/api/carpetas/documentos/{doc_pdf.id}/ver")
        self.assertEqual(res_pdf.status_code, 200, res_pdf.text)
        self.assertTrue(res_pdf.headers.get("content-type", "").startswith("application/pdf"))
        self.assertTrue(res_pdf.headers.get("content-disposition", "").lower().startswith("inline"))
        self.assertEqual(res_pdf.headers.get("x-content-type-options"), "nosniff")
        self.assertEqual(res_pdf.headers.get("cache-control"), "private, no-store")
        self.assertEqual(res_pdf.content, pdf_bytes)

        carpeta_dir = self.fixture.root / "carpetas" / str(self.fixture.carpeta.id)
        carpeta_dir.mkdir(parents=True, exist_ok=True)
        imagenes = [
            ("png", "image/png", b"\x89PNG\r\n\x1a\nmockpng"),
            ("jpg", "image/jpeg", b"\xff\xd8\xff\xe0mockjpg"),
            ("jpeg", "image/jpeg", b"\xff\xd8\xff\xe0mockjpeg"),
        ]
        for idx, (ext, mime, contenido) in enumerate(imagenes, start=2):
            rel = f"carpetas/{self.fixture.carpeta.id}/img_{idx}.{ext}"
            (self.fixture.root / rel).write_bytes(contenido)
            doc_img = Documento(
                carpeta_seccion_id=seccion.id,
                nombre=f"evidencia_{idx}.{ext}",
                ruta=rel,
                tamano_mb=len(contenido) / (1024 * 1024),
                version=idx,
                subido_por=self.fixture.docente.id,
            )
            self.fixture.db.add(doc_img)
            self.fixture.db.commit()

            res_img = self.client.get(f"/api/carpetas/documentos/{doc_img.id}/ver")
            self.assertEqual(res_img.status_code, 200, res_img.text)
            self.assertTrue(res_img.headers.get("content-type", "").startswith(mime))
            self.assertTrue(res_img.headers.get("content-disposition", "").lower().startswith("inline"))
            self.assertEqual(res_img.headers.get("x-content-type-options"), "nosniff")
            self.assertEqual(res_img.headers.get("cache-control"), "private, no-store")
            self.assertEqual(res_img.content, contenido)

    def test_preview_rejects_non_previewable_and_empty_documents(self):
        seccion = self.fixture.carpeta.secciones[0]
        doc_docx = ciclo.cargar(self.fixture.db, seccion.id, self.fixture.docente, "matriz.docx", b"PK\x03\x04docx", self.fixture.root)
        doc_xlsx = ciclo.cargar(self.fixture.db, seccion.id, self.fixture.docente, "notas.xlsx", b"PK\x03\x04xlsx", self.fixture.root)

        self.assertEqual(self.client.get(f"/api/carpetas/documentos/{doc_docx.id}/ver").status_code, 415)
        self.assertEqual(self.client.get(f"/api/carpetas/documentos/{doc_xlsx.id}/ver").status_code, 415)
        # Download continues to work for non-previewable office files
        res_dl = self.client.get(f"/api/carpetas/documentos/{doc_docx.id}/descargar")
        self.assertEqual(res_dl.status_code, 200)
        self.assertTrue(res_dl.headers.get("content-disposition", "").lower().startswith("attachment"))

        # Empty (0-byte) PDF and PNG return 422 on preview
        carpeta_dir = self.fixture.root / "carpetas" / str(self.fixture.carpeta.id)
        carpeta_dir.mkdir(parents=True, exist_ok=True)
        for idx, ext in enumerate(("pdf", "png"), start=10):
            rel = f"carpetas/{self.fixture.carpeta.id}/vacio_{idx}.{ext}"
            (self.fixture.root / rel).write_bytes(b"")
            doc_empty = Documento(
                carpeta_seccion_id=seccion.id,
                nombre=f"vacio.{ext}",
                ruta=rel,
                tamano_mb=0.0,
                version=idx,
                subido_por=self.fixture.docente.id,
            )
            self.fixture.db.add(doc_empty)
            self.fixture.db.commit()
            self.assertEqual(self.client.get(f"/api/carpetas/documentos/{doc_empty.id}/ver").status_code, 422)

        # Path traversal outside storage root is rejected with 404
        outside_path = self.fixture.root.parent / ".outside-test.pdf"
        outside_path.write_bytes(b"%PDF-1.4\noutside")
        try:
            doc_trav = Documento(
                carpeta_seccion_id=seccion.id,
                nombre="trav.pdf",
                ruta=f"../{outside_path.name}",
                tamano_mb=0.01,
                version=99,
                subido_por=self.fixture.docente.id,
            )
            self.fixture.db.add(doc_trav)
            self.fixture.db.commit()
            self.assertEqual(self.client.get(f"/api/carpetas/documentos/{doc_trav.id}/ver").status_code, 404)
        finally:
            outside_path.unlink(missing_ok=True)

    def test_old_review_route_cannot_bypass_formal_submission(self):
        self.usuario = self.fixture.director
        response = self.client.patch(f"/api/revision/secciones/{self.fixture.carpeta.secciones[0].id}/estado", json={"estado": "aprobado"})
        self.assertEqual(response.status_code, 410)

    def test_legacy_approved_items_do_not_approve_a_formal_folder(self):
        for seccion in self.fixture.carpeta.secciones:
            seccion.estado = "aprobado"
        self.fixture.db.commit()
        response = self.client.get(f"/api/carpetas/{self.fixture.carpeta.id}")
        self.assertEqual(response.json()["estado_ciclo"], "borrador")
        self.assertEqual(response.json()["ciclo"]["entregas"], [])

    def test_review_list_is_scoped_to_director_school(self):
        self.usuario = self.fixture.director
        self.assertEqual(len(self.client.get("/api/revision/carpetas").json()["carpetas"]), 1)
        self.usuario.escuela = "Otra escuela"
        self.fixture.db.commit()
        self.assertEqual(self.client.get("/api/revision/carpetas").json()["carpetas"], [])
