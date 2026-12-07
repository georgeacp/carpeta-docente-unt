from contextlib import contextmanager
from pathlib import Path
from tempfile import TemporaryDirectory
from types import SimpleNamespace
import unittest
from unittest.mock import patch

from sqlalchemy.orm import sessionmaker

from postgres_test import postgres_schema
from app.db import demo_historico


class PublicacionDemoTest(unittest.TestCase):
    def test_publication_matches_transaction_outcome(self):
        for escenario in ("confirmado", "copia_fallida", "rechazado", "confirmacion_ambigua"):
            with self.subTest(escenario=escenario), postgres_schema() as engine, TemporaryDirectory() as tmp:
                sesiones = sessionmaker(bind=engine)

                @contextmanager
                def transaccion():
                    with engine.begin() as conexion:
                        yield conexion
                        if escenario == "rechazado":
                            raise RuntimeError("Confirmación rechazada")
                    if escenario == "confirmacion_ambigua":
                        raise RuntimeError("Se perdió la respuesta de confirmación")

                staging = Path(tmp) / "staging"
                storage = Path(tmp) / "storage"
                staging.mkdir()
                storage.mkdir()
                (staging / "evidencia.pdf").write_bytes(b"evidencia ficticia")
                (storage / "existente.pdf").write_bytes(b"archivo anterior")

                def publicar():
                    with demo_historico._transaccion_publicacion() as (db, creados):
                        demo_historico.bloquear_escrituras_catalogo(db)
                        db.add(demo_historico.Inicializacion(clave=demo_historico.LOTE))
                        db.commit()
                        demo_historico._publicar(staging, storage, creados)
                        if escenario == "copia_fallida":
                            (staging / "evidencia.pdf").unlink()
                            (staging / "existente.pdf").write_bytes(b"archivo en conflicto")
                            demo_historico._publicar(staging, storage, creados)

                with patch.object(demo_historico, "engine", SimpleNamespace(begin=transaccion)), \
                     patch.object(demo_historico, "SessionLocal", sesiones):
                    if escenario == "confirmado":
                        publicar()
                    else:
                        error = FileExistsError if escenario == "copia_fallida" else RuntimeError
                        with self.assertRaises(error):
                            publicar()

                confirmado = escenario in ("confirmado", "confirmacion_ambigua")
                with sesiones() as db:
                    existe = db.get(demo_historico.Inicializacion, demo_historico.LOTE) is not None
                self.assertEqual(existe, confirmado)
                self.assertEqual((storage / "evidencia.pdf").is_file(), confirmado)
                self.assertEqual((storage / "existente.pdf").read_bytes(), b"archivo anterior")
