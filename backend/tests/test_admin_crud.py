import unittest
from datetime import date, datetime, timedelta

from fastapi import FastAPI
from fastapi.responses import JSONResponse
from fastapi.testclient import TestClient

import test_ciclo as fixtures

from app import ciclo
from app.core.config import settings
from app.core.security import create_access_token, get_current_user, get_password_hash, obtener_version_sesion
from app.db.database import get_db
from app.db.models import Asignacion, Carpeta, Curso, FormatoOficial, PlantillaSeccion, Semestre, Usuario
from app.routers import admin, auth


class AdminCrudTest(unittest.TestCase):
    def setUp(self):
        self.fixture = fixtures.CicloTest()
        self.fixture.setUp()
        self.db = self.fixture.db
        self.admin = Usuario(
            nombre="Admin QA",
            email="admin-crud@example.test",
            password_hash=get_password_hash("clave-admin-segura-1234"),
            rol="admin",
            escuela="Sistemas",
        )
        self.db.add(self.admin)
        self.db.commit()
        app = FastAPI()
        app.include_router(admin.router)
        app.include_router(auth.router)

        @app.exception_handler(ciclo.ErrorCiclo)
        async def error_ciclo(request, exc):
            return JSONResponse(status_code=exc.status_code, content={"detail": str(exc)})

        app.dependency_overrides[get_db] = lambda: self.db
        app.dependency_overrides[get_current_user] = lambda: self.admin
        self.client = TestClient(app)

    def tearDown(self):
        self.client.close()
        self.fixture.tearDown()

    def test_semestre_auto_four_months_and_update(self):
        # 31 Oct + 4 meses -> 28 Feb (no bisiesto) y 29 Feb (bisiesto)
        r1 = self.client.post("/api/admin/semestres", json={"nombre": "2026-OCT", "inicio": "2026-10-31", "activo": False})
        self.assertEqual(r1.status_code, 200, r1.text)
        self.assertEqual(r1.json()["fin"], "2027-02-28")

        r2 = self.client.post("/api/admin/semestres", json={"nombre": "2027-OCT", "inicio": "2027-10-31", "activo": True})
        self.assertEqual(r2.status_code, 200, r2.text)
        self.assertEqual(r2.json()["fin"], "2028-02-29")

        # Actualizar semestre y activar el primero atómicamente
        upd = self.client.put(
            f"/api/admin/semestres/{r1.json()['id']}",
            json={
                "nombre": "2026-OCT-MOD",
                "inicio": "2026-10-31",
                "fin": "2027-03-05",
                "fecha_limite": "2027-03-05T23:59:00-05:00",
                "activo": True,
            },
        )
        self.assertEqual(upd.status_code, 200, upd.text)
        self.assertTrue(upd.json()["activo"])
        self.db.refresh(self.db.get(Semestre, r2.json()["id"]))
        self.assertFalse(self.db.get(Semestre, r2.json()["id"]).activo)

    def test_usuario_crud_protections_and_session_revocation(self):
        # Auto-desactivación prohibida
        self_deact = self.client.put(
            f"/api/admin/usuarios/{self.admin.id}",
            json={
                "nombre": self.admin.nombre,
                "email": self.admin.email,
                "rol": "admin",
                "escuela": "Sistemas",
                "categoria": "Administrador del Sistema",
                "activo": False,
            },
        )
        self.assertEqual(self_deact.status_code, 400)

        # No cambiar escuela si tiene asignaciones
        school_change = self.client.put(
            f"/api/admin/usuarios/{self.fixture.docente.id}",
            json={
                "nombre": self.fixture.docente.nombre,
                "email": self.fixture.docente.email,
                "rol": "docente",
                "escuela": "Industrial",
                "categoria": "Docente Principal",
                "activo": True,
            },
        )
        self.assertEqual(school_change.status_code, 400)

        # Restablecer contraseña revoca token anterior del usuario
        self.fixture.docente.password_hash = get_password_hash("clave-anterior-docente-123")
        self.db.commit()
        old_login = self.client.post("/api/auth/login", json={"email": self.fixture.docente.email, "password": "clave-anterior-docente-123"})
        self.assertEqual(old_login.status_code, 200, old_login.text)
        old_token = old_login.json()["access_token"]

        reset = self.client.post(
            f"/api/admin/usuarios/{self.fixture.docente.id}/restablecer-contrasena",
            json={"password": "nueva-clave-institucional-2026"},
        )
        self.assertEqual(reset.status_code, 200, reset.text)

        self.client.app.dependency_overrides.pop(get_current_user)
        self.assertEqual(self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {old_token}"}).status_code, 401)
        new_login = self.client.post("/api/auth/login", json={"email": self.fixture.docente.email, "password": "nueva-clave-institucional-2026"})
        self.assertEqual(new_login.status_code, 200, new_login.text)

    def test_curso_and_asignacion_crud_guards(self):
        curso = self.fixture.carpeta.asignacion.curso
        # No cambiar escuela con asignaciones
        bad = self.client.put(
            f"/api/admin/cursos/{curso.id}",
            json={"codigo": "SIS-01", "nombre": "Editado", "escuela": "Derecho", "ciclo": 2},
        )
        self.assertEqual(bad.status_code, 400)

        ok = self.client.put(
            f"/api/admin/cursos/{curso.id}",
            json={"codigo": "SIS-01", "nombre": "Curso Editado", "escuela": "Sistemas", "ciclo": 2},
        )
        self.assertEqual(ok.status_code, 200, ok.text)
        self.assertEqual(ok.json()["nombre"], "Curso Editado")

        # Reasignar docente en borrador registra historial
        asig = self.fixture.carpeta.asignacion
        reasig = self.client.put(
            f"/api/admin/asignaciones/{asig.id}",
            json={"docente_id": self.fixture.otro.id, "seccion": "b"},
        )
        self.assertEqual(reasig.status_code, 200, reasig.text)
        self.assertEqual(reasig.json()["docente"]["id"], self.fixture.otro.id)
        self.assertEqual(reasig.json()["seccion"], "B")

        # Anular asignación vacía funciona; con evidencia falla 409
        del_ok = self.client.delete(f"/api/admin/asignaciones/{asig.id}")
        self.assertEqual(del_ok.status_code, 200, del_ok.text)
        self.assertIsNone(self.db.get(Asignacion, asig.id))

        # Crear nueva asignación, subir archivo y verificar bloqueo de anulación
        sem_id = self.db.query(Semestre).first().id
        creada = self.client.post(
            "/api/admin/asignaciones",
            json={"docente_id": self.fixture.docente.id, "curso_id": curso.id, "semestre_id": sem_id, "seccion": "C"},
        )
        self.assertEqual(creada.status_code, 200, creada.text)
        carpeta_nueva = self.db.get(Carpeta, creada.json()["id"])
        ciclo.cargar(self.db, carpeta_nueva.secciones[0].id, self.fixture.docente, "silabo.pdf", b"%PDF-1.4\nok", self.fixture.root)
        del_blocked = self.client.delete(f"/api/admin/asignaciones/{carpeta_nueva.asignacion_id}")
        self.assertEqual(del_blocked.status_code, 409)

    def test_plantillas_crud_and_official_protection(self):
        bad_type = self.client.post(
            "/api/admin/plantillas",
            json={"nombre": "Formato EXE", "descripcion": "No", "obligatoria": False, "orden": 99, "tipos_permitidos": "exe"},
        )
        self.assertEqual(bad_type.status_code, 400)

        created = self.client.post(
            "/api/admin/plantillas",
            json={"nombre": "Acta de laboratorio", "descripcion": "Opcional", "obligatoria": False, "orden": 20, "tipos_permitidos": "pdf, docx, pdf"},
        )
        self.assertEqual(created.status_code, 200, created.text)
        self.assertEqual(created.json()["tipos_permitidos"], "pdf,docx")

        oficial = PlantillaSeccion(nombre="Formato Oficial Test", orden=1, obligatoria=True, tipos_permitidos="pdf")
        self.db.add(oficial)
        self.db.flush()
        self.db.add(FormatoOficial(codigo="test_oficial", plantilla_id=oficial.id))
        self.db.commit()

        bad_official = self.client.put(
            f"/api/admin/plantillas/{oficial.id}",
            json={"nombre": "Formato Oficial Test", "descripcion": "Editado", "obligatoria": False, "orden": 1, "tipos_permitidos": "pdf"},
        )
        self.assertEqual(bad_official.status_code, 400)

    def test_quick_activation_changes_only_status_and_keeps_semester_exclusive(self):
        anterior = self.db.query(Semestre).filter_by(activo=True).one()
        nuevo = self.client.post("/api/admin/semestres", json={
            "nombre": "QA-ACTIVAR", "inicio": "2027-01-01", "activo": False,
        }).json()
        semestre = self.db.get(Semestre, nuevo["id"])
        fechas = (semestre.nombre, semestre.inicio, semestre.fin, semestre.fecha_limite)
        usuario = self.fixture.docente
        usuario.activo = False
        datos = (usuario.nombre, usuario.email, usuario.rol, usuario.escuela, usuario.categoria)
        self.db.commit()

        for recurso, registro in (("semestres", semestre), ("usuarios", usuario)):
            resultado = self.client.patch(f"/api/admin/{recurso}/{registro.id}", json={"activo": True})
            self.assertEqual(resultado.status_code, 200, resultado.text)
            self.db.refresh(registro)
            self.assertTrue(registro.activo)
        self.assertFalse(anterior.activo)
        self.assertEqual((semestre.nombre, semestre.inicio, semestre.fin, semestre.fecha_limite), fechas)
        self.assertEqual((usuario.nombre, usuario.email, usuario.rol, usuario.escuela, usuario.categoria), datos)

    def test_quick_deactivation_preserves_guards_and_revokes_sessions(self):
        propia = self.client.patch(f"/api/admin/usuarios/{self.admin.id}", json={"activo": False})
        self.assertEqual(propia.status_code, 400)
        docente = self.fixture.docente
        version = obtener_version_sesion(self.db, docente.id)
        resultado = self.client.patch(f"/api/admin/usuarios/{docente.id}", json={"activo": False})
        self.assertEqual(resultado.status_code, 200, resultado.text)
        self.assertFalse(docente.activo)
        self.assertEqual(obtener_version_sesion(self.db, docente.id), version + 1)

    def test_template_name_uses_case_insensitive_literal_equality(self):
        datos = {"obligatoria": False, "orden": 20, "tipos_permitidos": "pdf"}

        def crear(nombre):
            return self.client.post("/api/admin/plantillas", json={**datos, "nombre": nombre})

        self.assertEqual(crear("Informe A").status_code, 200)
        self.assertEqual(crear("Informe _").status_code, 200)
        self.assertEqual(crear("informe a").status_code, 400)
        otra = crear("Informe B").json()
        url = f"/api/admin/plantillas/{otra['id']}"
        self.assertEqual(self.client.put(url, json={**datos, "nombre": "informe a"}).status_code, 400)
        self.assertEqual(self.client.put(url, json={**datos, "nombre": "Informe %"}).status_code, 200)

    def test_director_school_change_rotates_session_and_reassignment_blocks_stale_owner(self):
        # Un director sin asignaciones que cambia de escuela debe rotar su sesión
        self.fixture.director.password_hash = get_password_hash("clave-director-segura-2026")
        self.db.commit()
        login_dir = self.client.post(
            "/api/auth/login",
            json={"email": self.fixture.director.email, "password": "clave-director-segura-2026"},
        )
        self.assertEqual(login_dir.status_code, 200)
        token_dir = login_dir.json()["access_token"]

        moved = self.client.put(
            f"/api/admin/usuarios/{self.fixture.director.id}",
            json={
                "nombre": self.fixture.director.nombre,
                "email": self.fixture.director.email,
                "rol": "revisor",
                "escuela": "Industrial",
                "categoria": "Director de Escuela",
                "activo": True,
            },
        )
        self.assertEqual(moved.status_code, 200, moved.text)
        self.client.app.dependency_overrides.pop(get_current_user)
        self.assertEqual(
            self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token_dir}"}).status_code,
            401,
        )
        self.client.app.dependency_overrides[get_current_user] = lambda: self.admin

        # Reasignar carpeta rechaza carga posterior del dueño anterior incluso con referencia previa
        carpeta = self.fixture.carpeta
        seccion = carpeta.secciones[0]
        reasig = self.client.put(
            f"/api/admin/asignaciones/{carpeta.asignacion_id}",
            json={"docente_id": self.fixture.otro.id, "seccion": "A"},
        )
        self.assertEqual(reasig.status_code, 200, reasig.text)
        with self.assertRaises(ciclo.ErrorCiclo) as err:
            ciclo.cargar(
                self.db,
                seccion.id,
                self.fixture.docente,
                "tarde.pdf",
                b"%PDF-1.4\nok",
                self.fixture.root,
            )
        self.assertEqual(err.exception.status_code, 403)

    def test_rename_2026_ii_and_changes_to_in_use_template_policy_are_blocked(self):
        # No permitir renombrar el semestre 2026-II ni renombrar otro semestre en uso a 2026-II
        sem_oficial = self.db.query(Semestre).filter_by(nombre="2026-II").one()
        bad_rename = self.client.put(
            f"/api/admin/semestres/{sem_oficial.id}",
            json={
                "nombre": "2026-RENOMBRADO",
                "inicio": sem_oficial.inicio.isoformat(),
                "fin": sem_oficial.fin.isoformat(),
                "fecha_limite": "2026-12-01T23:59:00-05:00",
                "activo": True,
            },
        )
        self.assertEqual(bad_rename.status_code, 400)

        # Plantilla en uso: permite cambiar nombre/orden/descripción, pero rechaza cambiar obligatoria o tipos_permitidos
        en_uso = self.fixture.carpeta.secciones[0].plantilla
        ok_meta = self.client.put(
            f"/api/admin/plantillas/{en_uso.id}",
            json={
                "nombre": "Sílabo actualizado",
                "descripcion": "Descripción actualizada",
                "obligatoria": en_uso.obligatoria,
                "orden": en_uso.orden,
                "tipos_permitidos": en_uso.tipos_permitidos,
            },
        )
        self.assertEqual(ok_meta.status_code, 200, ok_meta.text)
        bad_opt = self.client.put(
            f"/api/admin/plantillas/{en_uso.id}",
            json={
                "nombre": "Sílabo actualizado",
                "descripcion": "Descripción actualizada",
                "obligatoria": False,
                "orden": en_uso.orden,
                "tipos_permitidos": en_uso.tipos_permitidos,
            },
        )
        self.assertEqual(bad_opt.status_code, 409)
        bad_types = self.client.put(
            f"/api/admin/plantillas/{en_uso.id}",
            json={
                "nombre": "Sílabo actualizado",
                "descripcion": "Descripción actualizada",
                "obligatoria": en_uso.obligatoria,
                "orden": en_uso.orden,
                "tipos_permitidos": "pdf",
            },
        )
        self.assertEqual(bad_types.status_code, 409)

    def test_annulment_with_individual_prorroga_is_blocked(self):
        self._assert_annulment_with_prorroga_is_blocked(self.fixture.carpeta.id)

    def test_annulment_with_course_prorroga_is_blocked(self):
        self._assert_annulment_with_prorroga_is_blocked(None)

    def _assert_annulment_with_prorroga_is_blocked(self, carpeta_id):
        carpeta = self.fixture.carpeta
        asignacion_id = carpeta.asignacion_id
        hito = ciclo.consultar(self.db, carpeta)["hitos"][0]
        fecha_vigente = datetime.fromisoformat(hito["fecha_limite"])
        prorroga = self.client.post(
            "/api/admin/prorrogas",
            json={
                "hito_id": hito["id"],
                "carpeta_id": carpeta_id,
                "fecha_limite_nueva": (fecha_vigente + timedelta(days=5)).isoformat(),
                "motivo": "Prórroga previa que debe preservarse",
            },
        )
        self.assertEqual(prorroga.status_code, 200, prorroga.text)
        self.assertEqual(prorroga.json()["carpeta_id"], carpeta_id)
        del_blocked = self.client.delete(f"/api/admin/asignaciones/{asignacion_id}")
        self.assertEqual(del_blocked.status_code, 409, del_blocked.text)
        self.assertIsNotNone(self.db.get(Asignacion, asignacion_id))

    def test_usuario_categoria_validation_and_legacy_compatibility(self):
        # Creación válida por rol y valor por defecto cuando se omite o viene en blanco
        casos_validos = [
            ("docente-valid@example.test", "docente", "Docente Contratado", "Docente Contratado"),
            ("docente-default@example.test", "docente", None, "Docente Principal"),
            ("revisor-valid@example.test", "revisor", "Comité de Calidad", "Comité de Calidad"),
            ("revisor-default@example.test", "revisor", "   ", "Director de Escuela"),
            ("admin-valid@example.test", "admin", "Secretaría Académica", "Secretaría Académica"),
            ("admin-default@example.test", "admin", None, "Administrador del Sistema"),
        ]
        for email, rol, categoria_enviada, categoria_esperada in casos_validos:
            payload = {
                "nombre": f"Usuario {rol}",
                "email": email,
                "password": "clave-institucional-2026",
                "rol": rol,
                "escuela": "Sistemas",
            }
            if categoria_enviada is not None:
                payload["categoria"] = categoria_enviada
            creado = self.client.post("/api/admin/usuarios", json=payload)
            self.assertEqual(creado.status_code, 200, creado.text)
            guardado = self.db.query(Usuario).filter_by(email=email).one()
            self.assertEqual(guardado.categoria, categoria_esperada)

        # Rechazo al crear con categoría de otro rol o texto libre inválido
        for rol, categoria_invalida in [
            ("docente", "Director de Escuela"),
            ("revisor", "Docente Principal"),
            ("admin", "Categoría Inventada"),
        ]:
            invalido = self.client.post(
                "/api/admin/usuarios",
                json={
                    "nombre": "Usuario Inválido",
                    "email": f"bad-{rol}@example.test",
                    "password": "clave-institucional-2026",
                    "rol": rol,
                    "escuela": "Sistemas",
                    "categoria": categoria_invalida,
                },
            )
            self.assertEqual(invalido.status_code, 400, invalido.text)

        # Compatibilidad heredada al editar un usuario existente con texto antiguo
        heredado = Usuario(
            nombre="Docente Heredado",
            email="heredado@example.test",
            password_hash=get_password_hash("clave-institucional-2026"),
            rol="docente",
            escuela="Sistemas",
            categoria="Docente Ordinario - Principal",
            activo=True,
        )
        self.db.add(heredado)
        self.db.commit()
        self.db.refresh(heredado)

        # Mantener rol y categoría heredada al editar otros datos debe funcionar
        ok_legacy = self.client.put(
            f"/api/admin/usuarios/{heredado.id}",
            json={
                "nombre": "Docente Heredado Actualizado",
                "email": heredado.email,
                "rol": "docente",
                "escuela": "Sistemas",
                "categoria": "Docente Ordinario - Principal",
                "activo": True,
            },
        )
        self.assertEqual(ok_legacy.status_code, 200, ok_legacy.text)
        self.assertEqual(ok_legacy.json()["categoria"], "Docente Ordinario - Principal")

        # Cambiar a otra categoría inválida manteniendo rol falla 400
        bad_new_cat = self.client.put(
            f"/api/admin/usuarios/{heredado.id}",
            json={
                "nombre": "Docente Heredado Actualizado",
                "email": heredado.email,
                "rol": "docente",
                "escuela": "Sistemas",
                "categoria": "Otra Inventada",
                "activo": True,
            },
        )
        self.assertEqual(bad_new_cat.status_code, 400)

        # Cambiar de rol enviando la categoría del rol anterior falla 400
        bad_role_switch = self.client.put(
            f"/api/admin/usuarios/{heredado.id}",
            json={
                "nombre": "Docente Heredado Actualizado",
                "email": heredado.email,
                "rol": "revisor",
                "escuela": "Sistemas",
                "categoria": "Docente Ordinario - Principal",
                "activo": True,
            },
        )
        self.assertEqual(bad_role_switch.status_code, 400)

    def test_eliminar_usuario_guards_and_session_cleanup(self):
        # Crear usuario sin actividad y generar fila en sesiones_usuario + token activo
        creado = self.client.post(
            "/api/admin/usuarios",
            json={
                "nombre": "Usuario Temporal",
                "email": "temporal@example.test",
                "password": "clave-temporal-segura-2026",
                "rol": "docente",
                "escuela": "Sistemas",
            },
        )
        self.assertEqual(creado.status_code, 200, creado.text)
        nuevo_id = creado.json()["id"]

        reset = self.client.post(
            f"/api/admin/usuarios/{nuevo_id}/restablecer-contrasena",
            json={"password": "clave-temporal-rotada-2026"},
        )
        self.assertEqual(reset.status_code, 200, reset.text)
        login_nuevo = self.client.post(
            "/api/auth/login",
            json={"email": "temporal@example.test", "password": "clave-temporal-rotada-2026"},
        )
        self.assertEqual(login_nuevo.status_code, 200, login_nuevo.text)
        token_nuevo = login_nuevo.json()["access_token"]

        catalogo = self.client.get("/api/admin/catalogo")
        self.assertEqual(catalogo.status_code, 200, catalogo.text)
        por_id = {u["id"]: u for u in catalogo.json()["usuarios"]}
        self.assertFalse(por_id[nuevo_id]["en_uso"])
        self.assertTrue(por_id[self.fixture.docente.id]["en_uso"])

        # Auto-eliminación prohibida, con actividad bloqueada 409 e inexistente 404
        self.assertEqual(self.client.delete(f"/api/admin/usuarios/{self.admin.id}").status_code, 400)
        self.assertEqual(self.client.delete(f"/api/admin/usuarios/{self.fixture.docente.id}").status_code, 409)
        self.assertEqual(self.client.delete("/api/admin/usuarios/999999").status_code, 404)

        # Eliminar usuario sin actividad limpia sesión y revoca el token previo
        eliminado = self.client.delete(f"/api/admin/usuarios/{nuevo_id}")
        self.assertEqual(eliminado.status_code, 200, eliminado.text)
        self.assertEqual(eliminado.json(), {"ok": True, "id": nuevo_id})
        self.db.expire_all()
        self.assertIsNone(self.db.get(Usuario, nuevo_id))

        self.client.app.dependency_overrides.pop(get_current_user)
        self.assertEqual(
            self.client.get("/api/auth/me", headers={"Authorization": f"Bearer {token_nuevo}"}).status_code,
            401,
        )
        self.client.app.dependency_overrides[get_current_user] = lambda: self.admin

        # Protección del último administrador activo y eliminación permitida cuando queda otro
        segundo_admin = Usuario(
            nombre="Segundo Admin",
            email="admin2@example.test",
            password_hash=get_password_hash("clave-segundo-admin-2026"),
            rol="admin",
            escuela="Sistemas",
            activo=False,
        )
        self.db.add(segundo_admin)
        self.db.commit()
        self.db.refresh(segundo_admin)

        self.client.app.dependency_overrides[get_current_user] = lambda: segundo_admin
        ultimo_admin = self.client.delete(f"/api/admin/usuarios/{self.admin.id}")
        self.assertEqual(ultimo_admin.status_code, 400)

        self.client.app.dependency_overrides[get_current_user] = lambda: self.admin
        ok_admin = self.client.delete(f"/api/admin/usuarios/{segundo_admin.id}")
        self.assertEqual(ok_admin.status_code, 200, ok_admin.text)

        otro_admin = Usuario(
            nombre="Tercer Admin",
            email="admin3@example.test",
            password_hash=get_password_hash("clave-tercer-admin-2026"),
            rol="admin",
            escuela="Sistemas",
            activo=True,
        )
        self.db.add(otro_admin)
        self.db.commit()
        self.db.refresh(otro_admin)
        ok_otro_admin = self.client.delete(f"/api/admin/usuarios/{otro_admin.id}")
        self.assertEqual(ok_otro_admin.status_code, 200, ok_otro_admin.text)
