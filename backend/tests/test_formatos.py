from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
from unittest.mock import patch

from fastapi import FastAPI, HTTPException
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient
from sqlalchemy.orm import sessionmaker

import test_ciclo as fixtures

from app import ciclo
from app.catalogo import inicializar_catalogo
from app.core.config import settings
from app.core.security import get_current_user, get_password_hash
from app.db import inicializar
from app.db.database import get_db
from app.db.models import FormatoDescargable, FormatoOficial, PlantillaSeccion, Usuario
from app.formatos import DEFAULT_LOCAL_FORMATOS_DIR, guardar_archivo_formato, importar_formatos_locales
from app.routers import formatos as formatos_router
import main as backend_main


class FormatosTest(unittest.TestCase):
    def setUp(self):
        self.fixture = fixtures.CicloTest()
        self.fixture.setUp()
        self.db = self.fixture.db
        self.admin = Usuario(
            nombre="Admin Formatos",
            email="admin-formatos@example.test",
            password_hash=get_password_hash("clave-admin-segura-1234"),
            rol="admin",
            escuela="Sistemas",
        )
        self.db.add(self.admin)
        self.db.commit()

        self.usuario = self.admin
        self.previous_storage = settings.UPLOAD_DIR
        settings.UPLOAD_DIR = str(self.fixture.root)

        app = FastAPI()
        app.include_router(formatos_router.router)
        app.include_router(formatos_router.admin_router)

        @app.exception_handler(ciclo.ErrorCiclo)
        async def error_ciclo(request, exc):
            return JSONResponse(status_code=exc.status_code, content={"detail": str(exc)})

        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[get_current_user] = lambda: self.usuario
        self.app = app
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        settings.UPLOAD_DIR = self.previous_storage
        self.fixture.tearDown()

    def _stored_files(self) -> list[Path]:
        carpeta = self.fixture.root / "formatos"
        if not carpeta.exists():
            return []
        return sorted(p for p in carpeta.iterdir() if p.is_file())

    def test_admin_crud_lifecycle_cleanup_and_on_delete_set_null(self):
        # 1. Create general format without plantilla_id (empty string from multipart form)
        pdf_bytes = b"%PDF-1.4\nguia-general\n%%EOF"
        r_general = self.client.post(
            "/api/admin/formatos",
            data={"titulo": "Guía general de cátedra", "descripcion": "Documento base", "plantilla_id": ""},
            files={"archivo": ("guia_general.pdf", pdf_bytes, "application/pdf")},
        )
        self.assertEqual(r_general.status_code, 200, r_general.text)
        gen = r_general.json()
        self.assertIsNone(gen["plantilla_id"])
        self.assertIsNone(gen["plantilla_nombre"])
        self.assertEqual(gen["extension"], "pdf")
        self.assertFalse(gen["archivo_vacio"])
        self.assertTrue(gen["previsualizable"])
        self.assertEqual(gen["subido_por"], self.admin.nombre)

        row_gen = self.db.get(FormatoDescargable, gen["id"])
        self.assertIsNotNone(row_gen)
        old_path = self.fixture.root / row_gen.ruta
        self.assertTrue(old_path.is_file())

        # 2. Create format linked to a PlantillaSeccion
        plantilla = PlantillaSeccion(
            nombre="Ítem temporal de prueba",
            descripcion="Solo para formatos",
            obligatoria=False,
            orden=99,
            tipos_permitidos="pdf,docx",
        )
        self.db.add(plantilla)
        self.db.commit()

        docx_bytes = b"PK\x03\x04contenido-docx"
        r_linked = self.client.post(
            "/api/admin/formatos",
            data={"titulo": "Plantilla vinculada", "plantilla_id": str(plantilla.id)},
            files={"archivo": ("formato_vinculado.docx", docx_bytes, "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        )
        self.assertEqual(r_linked.status_code, 200, r_linked.text)
        linked = r_linked.json()
        self.assertEqual(linked["plantilla_id"], plantilla.id)
        self.assertEqual(linked["plantilla_nombre"], plantilla.nombre)
        self.assertEqual(linked["extension"], "docx")
        self.assertFalse(linked["archivo_vacio"])
        self.assertFalse(linked["previsualizable"])

        # 3. Metadata-only PUT preserves existing file on disk
        r_meta = self.client.put(
            f"/api/admin/formatos/{gen['id']}",
            data={"titulo": "Guía general actualizada", "descripcion": "Actualizada", "plantilla_id": ""},
        )
        self.assertEqual(r_meta.status_code, 200, r_meta.text)
        self.assertEqual(r_meta.json()["titulo"], "Guía general actualizada")
        self.assertTrue(old_path.is_file())

        # 4. PUT with replacement file writes new file and removes old file
        xlsx_bytes = b"PK\x03\x04nuevo-xlsx"
        r_replace = self.client.put(
            f"/api/admin/formatos/{gen['id']}",
            data={"titulo": "Guía en Excel", "descripcion": "", "plantilla_id": ""},
            files={"archivo": ("guia_nueva.xlsx", xlsx_bytes, "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet")},
        )
        self.assertEqual(r_replace.status_code, 200, r_replace.text)
        replaced = r_replace.json()
        self.assertEqual(replaced["extension"], "xlsx")
        self.assertFalse(replaced["previsualizable"])
        self.assertIsNone(replaced["descripcion"])
        self.db.expire_all()
        row_gen = self.db.get(FormatoDescargable, gen["id"])
        new_path = self.fixture.root / row_gen.ruta
        self.assertNotEqual(old_path, new_path)
        self.assertFalse(old_path.exists())
        self.assertTrue(new_path.is_file())

        # 5. Deleting referenced PlantillaSeccion sets plantilla_id to NULL (ON DELETE SET NULL)
        self.db.delete(plantilla)
        self.db.commit()
        self.db.expire_all()
        row_linked = self.db.get(FormatoDescargable, linked["id"])
        self.assertIsNotNone(row_linked)
        self.assertIsNone(row_linked.plantilla_id)
        listed = self.client.get("/api/formatos").json()
        listed_linked = next(item for item in listed if item["id"] == linked["id"])
        self.assertIsNone(listed_linked["plantilla_id"])
        self.assertIsNone(listed_linked["plantilla_nombre"])

        # 6. DELETE removes DB record and unlinks stored file
        linked_path = self.fixture.root / row_linked.ruta
        self.assertTrue(linked_path.is_file())
        r_del = self.client.delete(f"/api/admin/formatos/{linked['id']}")
        self.assertEqual(r_del.status_code, 200, r_del.text)
        self.assertEqual(r_del.json(), {"ok": True, "id": linked["id"]})
        self.assertIsNone(self.db.get(FormatoDescargable, linked["id"]))
        self.assertFalse(linked_path.exists())

        # Subsequent access to deleted format returns 404
        self.assertEqual(self.client.delete(f"/api/admin/formatos/{linked['id']}").status_code, 404)
        self.assertEqual(self.client.get(f"/api/formatos/{linked['id']}/descargar").status_code, 404)
        self.assertEqual(self.client.get(f"/api/formatos/{linked['id']}/ver").status_code, 404)

    def test_validation_rejects_bad_extensions_control_chars_and_oversize(self):
        # Disallowed extensions including .png and .jpg (only document/template extensions allowed)
        for bad_name in ("script.exe", "notas.txt", "imagen.png", "foto.jpg", "foto.jpeg", "sin_ext"):
            res = self.client.post(
                "/api/admin/formatos",
                data={"titulo": "Formato inválido"},
                files={"archivo": (bad_name, b"contenido", "application/octet-stream")},
            )
            self.assertEqual(res.status_code, 400, f"{bad_name}: {res.text}")

        # Control chars in filename (e.g. header injection / NUL / tab) and invalid titles
        # Send raw multipart bytes because httpx percent-encodes control chars in files=... tuples.
        boundary = b"qaFormatosBoundary"
        for bad_filename in (b"malo\t.pdf", b"malo\x00.pdf"):
            raw_body = (
                b"--" + boundary + b"\r\n"
                b'Content-Disposition: form-data; name="titulo"\r\n\r\n'
                b"Formato v\xc3\xa1lido\r\n"
                b"--" + boundary + b"\r\n"
                b'Content-Disposition: form-data; name="archivo"; filename="' + bad_filename + b'"\r\n'
                b"Content-Type: application/pdf\r\n\r\n"
                b"%PDF-1.4\r\n"
                b"--" + boundary + b"--\r\n"
            )
            res_ctrl_file = self.client.post(
                "/api/admin/formatos",
                content=raw_body,
                headers={"Content-Type": f"multipart/form-data; boundary={boundary.decode('ascii')}"},
            )
            self.assertEqual(res_ctrl_file.status_code, 400, f"filename={bad_filename!r}: {res_ctrl_file.text}")

        with self.assertRaises(HTTPException) as ctx_crlf:
            guardar_archivo_formato("malo\r\n.pdf", b"%PDF-1.4", self.fixture.root)
        self.assertEqual(ctx_crlf.exception.status_code, 400)

        for bad_title in ("A", "   ", "Titulo\x00control"):
            res_title = self.client.post(
                "/api/admin/formatos",
                data={"titulo": bad_title},
                files={"archivo": ("valido.pdf", b"%PDF-1.4", "application/pdf")},
            )
            self.assertEqual(res_title.status_code, 400, f"title={bad_title!r}: {res_title.text}")

        res_ctrl_desc = self.client.post(
            "/api/admin/formatos",
            data={"titulo": "Formato con desc mala", "descripcion": "Linea\x00prohibida"},
            files={"archivo": ("valido.pdf", b"%PDF-1.4", "application/pdf")},
        )
        self.assertEqual(res_ctrl_desc.status_code, 400)

        # Invalid or missing plantilla_id
        for bad_pid in ("abc", "0", "-5"):
            res_pid = self.client.post(
                "/api/admin/formatos",
                data={"titulo": "Plantilla inválida", "plantilla_id": bad_pid},
                files={"archivo": ("valido.pdf", b"%PDF-1.4", "application/pdf")},
            )
            self.assertEqual(res_pid.status_code, 400)

        res_unknown_pid = self.client.post(
            "/api/admin/formatos",
            data={"titulo": "Plantilla inexistente", "plantilla_id": "999999"},
            files={"archivo": ("valido.pdf", b"%PDF-1.4", "application/pdf")},
        )
        self.assertEqual(res_unknown_pid.status_code, 404)

        # Oversize upload returns 413 and leaves no orphan file
        with patch.object(settings, "MAX_UPLOAD_SIZE_MB", 1):
            oversize = b"x" * (1 * 1024 * 1024 + 1)
            res_big = self.client.post(
                "/api/admin/formatos",
                data={"titulo": "Archivo demasiado grande"},
                files={"archivo": ("grande.pdf", oversize, "application/pdf")},
            )
            self.assertEqual(res_big.status_code, 413)

        self.assertEqual(self._stored_files(), [])

    def test_blank_zero_byte_format_upload_list_download_and_preview(self):
        r_docx = self.client.post(
            "/api/admin/formatos",
            data={"titulo": "Plantilla Word en blanco", "descripcion": "Archivo vacío de referencia"},
            files={"archivo": ("vacio.docx", b"", "application/vnd.openxmlformats-officedocument.wordprocessingml.document")},
        )
        self.assertEqual(r_docx.status_code, 200, r_docx.text)
        docx_data = r_docx.json()
        self.assertEqual(docx_data["tamano_mb"], 0.0)
        self.assertTrue(docx_data["archivo_vacio"])
        self.assertFalse(docx_data["previsualizable"])

        r_pdf = self.client.post(
            "/api/admin/formatos",
            data={"titulo": "Plantilla PDF en blanco"},
            files={"archivo": ("vacio.pdf", b"", "application/pdf")},
        )
        self.assertEqual(r_pdf.status_code, 200, r_pdf.text)
        pdf_data = r_pdf.json()
        self.assertEqual(pdf_data["tamano_mb"], 0.0)
        self.assertTrue(pdf_data["archivo_vacio"])
        self.assertFalse(pdf_data["previsualizable"])

        # Listed correctly
        items = self.client.get("/api/formatos").json()
        by_id = {item["id"]: item for item in items}
        self.assertTrue(by_id[docx_data["id"]]["archivo_vacio"])
        self.assertFalse(by_id[docx_data["id"]]["previsualizable"])
        self.assertTrue(by_id[pdf_data["id"]]["archivo_vacio"])
        self.assertFalse(by_id[pdf_data["id"]]["previsualizable"])

        # Download succeeds with 0 bytes
        for fmt_id in (docx_data["id"], pdf_data["id"]):
            dl = self.client.get(f"/api/formatos/{fmt_id}/descargar")
            self.assertEqual(dl.status_code, 200)
            self.assertEqual(dl.content, b"")
            self.assertTrue(dl.headers.get("content-disposition", "").lower().startswith("attachment"))

        # Preview on 0-byte PDF returns 422
        ver_empty_pdf = self.client.get(f"/api/formatos/{pdf_data['id']}/ver")
        self.assertEqual(ver_empty_pdf.status_code, 422)

    def test_authenticated_read_download_preview_and_rbac(self):
        plantilla = self.fixture.carpeta.secciones[0].plantilla
        pdf_bytes = b"%PDF-1.4\nformato-oficial\n%%EOF"
        docx_bytes = b"PK\x03\x04formato-word"

        fmt_pdf = self.client.post(
            "/api/admin/formatos",
            data={"titulo": "Formato PDF vinculado", "plantilla_id": str(plantilla.id)},
            files={"archivo": ("oficial.pdf", pdf_bytes, "application/pdf")},
        ).json()
        fmt_docx = self.client.post(
            "/api/admin/formatos",
            data={"titulo": "Formato Word general"},
            files={"archivo": ("general.docx", docx_bytes, "application/octet-stream")},
        ).json()

        # Unauthenticated -> 401 across read and write routes
        self.app.dependency_overrides.pop(get_current_user)
        for method, path in (
            ("GET", "/api/formatos"),
            ("GET", f"/api/formatos/{fmt_pdf['id']}/descargar"),
            ("GET", f"/api/formatos/{fmt_pdf['id']}/ver"),
            ("POST", "/api/admin/formatos"),
            ("PUT", f"/api/admin/formatos/{fmt_pdf['id']}"),
            ("DELETE", f"/api/admin/formatos/{fmt_pdf['id']}"),
        ):
            self.assertEqual(self.client.request(method, path).status_code, 401, f"{method} {path}")

        self.app.dependency_overrides[get_current_user] = lambda: self.usuario

        # Docente and Revisor/Director can list, filter, download, and preview, but cannot write (403)
        for non_admin in (self.fixture.docente, self.fixture.director):
            self.usuario = non_admin
            self.assertEqual(
                self.client.post(
                    "/api/admin/formatos",
                    data={"titulo": "Bloqueado"},
                    files={"archivo": ("x.pdf", pdf_bytes, "application/pdf")},
                ).status_code,
                403,
            )
            self.assertEqual(
                self.client.put(
                    f"/api/admin/formatos/{fmt_pdf['id']}",
                    data={"titulo": "Editado no permitido"},
                ).status_code,
                403,
            )
            self.assertEqual(self.client.delete(f"/api/admin/formatos/{fmt_pdf['id']}").status_code, 403)

            all_formats = self.client.get("/api/formatos")
            self.assertEqual(all_formats.status_code, 200)
            ids = [item["id"] for item in all_formats.json()]
            # Linked formats precede general formats (plantilla_id IS NULL)
            self.assertEqual(ids, [fmt_pdf["id"], fmt_docx["id"]])

            filtered = self.client.get("/api/formatos", params={"plantilla_id": plantilla.id})
            self.assertEqual(filtered.status_code, 200)
            self.assertEqual([item["id"] for item in filtered.json()], [fmt_pdf["id"]])

            dl_docx = self.client.get(f"/api/formatos/{fmt_docx['id']}/descargar")
            self.assertEqual(dl_docx.status_code, 200)
            self.assertEqual(dl_docx.content, docx_bytes)
            self.assertTrue(dl_docx.headers.get("content-disposition", "").lower().startswith("attachment"))
            self.assertEqual(dl_docx.headers.get("content-type"), "application/octet-stream")

            ver_pdf = self.client.get(f"/api/formatos/{fmt_pdf['id']}/ver")
            self.assertEqual(ver_pdf.status_code, 200, ver_pdf.text)
            self.assertTrue(ver_pdf.headers.get("content-type", "").startswith("application/pdf"))
            self.assertTrue(ver_pdf.headers.get("content-disposition", "").lower().startswith("inline"))
            self.assertEqual(ver_pdf.headers.get("x-content-type-options"), "nosniff")
            self.assertEqual(ver_pdf.headers.get("cache-control"), "private, no-store")
            self.assertEqual(ver_pdf.content, pdf_bytes)

            ver_docx = self.client.get(f"/api/formatos/{fmt_docx['id']}/ver")
            self.assertEqual(ver_docx.status_code, 415)

        # Missing file on disk returns 404 for both download and preview
        row_pdf = self.db.get(FormatoDescargable, fmt_pdf["id"])
        (self.fixture.root / row_pdf.ruta).unlink()
        self.assertEqual(self.client.get(f"/api/formatos/{fmt_pdf['id']}/descargar").status_code, 404)
        self.assertEqual(self.client.get(f"/api/formatos/{fmt_pdf['id']}/ver").status_code, 404)

    def test_nombre_publico_conserva_sufijo_y_respeta_limite(self):
        for longitud in (254, 255, 256, 300):
            with self.subTest(longitud=longitud):
                nombre = "á" * (longitud - 4) + ".PDF"
                publico, _, extension, _ = guardar_archivo_formato(
                    nombre, b"%PDF", self.fixture.root
                )
                self.assertEqual(publico, "á" * (min(longitud, 255) - 4) + ".PDF")
                self.assertEqual(extension, "pdf")

    def test_reinicio_no_reimporta_formatos_eliminados_tras_inicializar(self):
        sesiones = sessionmaker(bind=self.fixture.engine, autoflush=False)
        with TemporaryDirectory(dir=self.fixture.root) as tmp:
            origen = Path(tmp)
            (origen / "plantilla.pdf").write_bytes(b"%PDF")

            with (
                patch("app.formatos.DEFAULT_LOCAL_FORMATOS_DIR", origen),
                patch.object(inicializar, "SessionLocal", sesiones),
                patch.object(inicializar, "inicializar_esquema"),
                patch.object(backend_main, "SessionLocal", sesiones),
                patch.object(backend_main, "inicializar_esquema"),
                patch("sys.argv", ["inicializar"]),
            ):
                inicializar.main()
                formato = self.db.query(FormatoDescargable).one()
                respuesta = self.client.delete(f"/api/admin/formatos/{formato.id}")
                self.assertEqual(respuesta.status_code, 200, respuesta.text)

                with TestClient(backend_main.app) as cliente:
                    self.assertEqual(cliente.get("/api/health").status_code, 200)
                self.assertEqual(self.db.query(FormatoDescargable).count(), 0)
                self.assertEqual(self._stored_files(), [])

    def test_importar_formatos_locales_idempotent_skips_noise_and_rolls_back(self):
        inicializar_catalogo(self.db)
        self.db.commit()

        # Missing directory returns zeros cleanly
        missing = self.fixture.root / "no-existe"
        self.assertEqual(
            importar_formatos_locales(self.db, origen=missing, storage=self.fixture.root, subido_por=self.admin.id),
            {"importados": 0, "omitidos": 0, "vacios": 0},
        )

        with TemporaryDirectory(prefix="local-formatos-", dir=self.fixture.root) as tmp:
            origen = Path(tmp)
            (origen / "F3 Asistencia del estudiante.xlsx").write_bytes(b"PK\x03\x04asistencia")
            (origen / "SILABO POR COMPETENCIA (SUV), OBJETIVOS (SGA).docx").write_bytes(b"")
            (origen / "Plantilla extra personalizada.docx").write_bytes(b"PK\x03\x04extra")
            (origen / "Thumbs.db").write_bytes(b"ignored")
            (origen / "subcarpeta.docx").mkdir()

            res1 = importar_formatos_locales(
                self.db,
                origen=origen,
                storage=self.fixture.root,
                subido_por=self.admin.id,
            )
            self.assertEqual(res1, {"importados": 3, "omitidos": 0, "vacios": 1})

            rows = {r.nombre_archivo: r for r in self.db.query(FormatoDescargable).all()}
            self.assertEqual(len(rows), 3)

            asistencia_pid = self.db.get(FormatoOficial, "asistencia").plantilla_id
            silabo_pid = self.db.get(FormatoOficial, "silabo").plantilla_id
            self.assertEqual(rows["F3 Asistencia del estudiante.xlsx"].plantilla_id, asistencia_pid)
            self.assertGreater(rows["F3 Asistencia del estudiante.xlsx"].tamano_mb, 0.0)

            silabo_row = rows["SILABO POR COMPETENCIA (SUV), OBJETIVOS (SGA).docx"]
            self.assertEqual(silabo_row.plantilla_id, silabo_pid)
            self.assertEqual(silabo_row.tamano_mb, 0.0)
            self.assertTrue(silabo_row.descripcion)

            self.assertIsNone(rows["Plantilla extra personalizada.docx"].plantilla_id)

            # Second run is strictly idempotent
            res2 = importar_formatos_locales(
                self.db,
                origen=origen,
                storage=self.fixture.root,
                subido_por=self.admin.id,
            )
            self.assertEqual(res2, {"importados": 0, "omitidos": 3, "vacios": 0})
            self.assertEqual(self.db.query(FormatoDescargable).count(), 3)

        # Commit failure rolls back newly written files
        with TemporaryDirectory(prefix="local-rollback-", dir=self.fixture.root) as tmp_rb:
            origen_rb = Path(tmp_rb)
            (origen_rb / "nuevo_fallo.pdf").write_bytes(b"%PDF-1.4\nrb")
            before_files = set(self._stored_files())
            with patch.object(self.db, "commit", side_effect=RuntimeError("fallo commit simulado")):
                with self.assertRaises(RuntimeError):
                    importar_formatos_locales(
                        self.db,
                        origen=origen_rb,
                        storage=self.fixture.root,
                        subido_por=self.admin.id,
                    )
            self.assertEqual(set(self._stored_files()), before_files)
            self.assertIsNone(
                self.db.query(FormatoDescargable).filter_by(nombre_archivo="nuevo_fallo.pdf").one_or_none()
            )

    def test_importar_formatos_locales_from_docs_local_if_present(self):
        if not DEFAULT_LOCAL_FORMATOS_DIR.is_dir():
            self.skipTest("docs/local/formatos no está presente en este entorno.")

        inicializar_catalogo(self.db)
        self.db.commit()

        res = importar_formatos_locales(
            self.db,
            origen=DEFAULT_LOCAL_FORMATOS_DIR,
            storage=self.fixture.root,
            subido_por=self.admin.id,
        )
        self.assertEqual(res["importados"], 9)
        self.assertEqual(res["omitidos"], 0)
        self.assertEqual(res["vacios"], 3)

        rows = self.db.query(FormatoDescargable).all()
        self.assertEqual(len(rows), 9)
        self.assertTrue(all(row.plantilla_id is not None for row in rows))
        self.assertTrue(all((self.fixture.root / row.ruta).is_file() for row in rows))

        # Re-running against docs/local/formatos is idempotent
        res_again = importar_formatos_locales(
            self.db,
            origen=DEFAULT_LOCAL_FORMATOS_DIR,
            storage=self.fixture.root,
            subido_por=self.admin.id,
        )
        self.assertEqual(res_again, {"importados": 0, "omitidos": 9, "vacios": 0})
