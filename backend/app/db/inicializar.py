"""Inicializa la base configurada. Opcionalmente crea el primer administrador."""
import argparse
from getpass import getpass
import re

from sqlalchemy import select

from app import ciclo
from app.catalogo import bloquear_escrituras_catalogo, inicializar_catalogo
from app.core.security import get_password_hash, usa_contrasena_demo
from app.db.database import ACTIVE_DB_ENGINE, SessionLocal, inicializar_esquema
from app.db.models import FormatoDescargable, Usuario
from app.formatos import importar_formatos_locales


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--crear-admin", metavar="CORREO", help="Crear el primer administrador con este correo.")
    args = parser.parse_args()
    try:
        inicializar_esquema()
    except RuntimeError as error:
        parser.error(str(error))
    if args.crear_admin:
        email = args.crear_admin.strip().lower()
        if len(email) > 150 or not re.fullmatch(r"[^\s@]+@[^\s@]+\.[^\s@]+", email):
            parser.error("Indique un correo válido.")
        clave = getpass("Contraseña del nuevo administrador: ")
        if len(clave) < 12 or len(clave.encode("utf-8")) > 72:
            parser.error("La contraseña debe tener al menos 12 caracteres y un máximo de 72 bytes.")
        if clave != getpass("Repite la contraseña: "):
            parser.error("Las contraseñas no coinciden.")
        password_hash = get_password_hash(clave)
    with SessionLocal() as db:
        inicializar_catalogo(db)
        if args.crear_admin:
            admin_hashes = db.scalars(select(Usuario.password_hash).where(Usuario.rol == "admin", Usuario.activo.is_(True)))
            if any(not usa_contrasena_demo(password_hash) for password_hash in admin_hashes):
                parser.error("Ya existe un administrador con acceso. Use Administración para crear otro usuario.")
            if db.scalar(select(Usuario.id).where(Usuario.email == email)):
                parser.error("El correo ya está registrado.")
            db.add(Usuario(nombre="Administración académica", email=email, rol="admin", password_hash=password_hash))
            db.flush()
        ciclo.inicializar(db)
        bloquear_escrituras_catalogo(db)
        if db.scalar(select(FormatoDescargable.id).limit(1)) is None:
            importar_formatos_locales(db)
        else:
            db.commit()
    print(f"Esquema y catálogo inicializados en {ACTIVE_DB_ENGINE}.")


if __name__ == "__main__":
    main()
