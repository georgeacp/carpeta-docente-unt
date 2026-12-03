import os
from uuid import UUID
from pydantic_settings import BaseSettings, SettingsConfigDict
from pathlib import Path
from urllib.parse import parse_qs, urlparse


DEMO_JWT_SECRET = "unt-carpeta-docente-secret-key-2026-ii-acreditacion"
DEMO_PASSWORD = "unt2026"


class Settings(BaseSettings):
    PROJECT_NAME: str = "Sistema de Carpeta Docente UNT"
    VERSION: str = "1.0.0-MVP"
    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/carpeta_docente_unt"
    DATABASE_SCHEMA: str | None = None
    SEED_DEMO_DATA: bool = True
    JWT_SECRET_KEY: str = DEMO_JWT_SECRET
    JWT_STORE_ID: UUID | None = None
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440
    UPLOAD_DIR: str = "./storage"
    MAX_UPLOAD_SIZE_MB: int = 20
    GOOGLE_CLIENT_ID: str = ""

    model_config = SettingsConfigDict(
        env_file=".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def database_is_local(self) -> bool:
        url = urlparse(self.DATABASE_URL)
        if url.scheme.startswith("sqlite"):
            return True
        loopbacks = {"localhost", "127.0.0.1", "::1"}
        parametros = parse_qs(url.query, keep_blank_values=True)
        if "service" in parametros or os.environ.get("PGSERVICE"):
            return False
        crudos = [
            *([] if url.hostname is None else [url.hostname]),
            *parametros.get("host", ()),
            *parametros.get("hostaddr", ()),
        ]
        if os.environ.get("PGHOSTADDR"):
            crudos.append(os.environ["PGHOSTADDR"])
        destinos = {parte.strip().lower() for valor in crudos for parte in valor.split(",")}
        return bool(destinos) and destinos <= loopbacks

    @property
    def demo_enabled(self) -> bool:
        return self.SEED_DEMO_DATA and self.DATABASE_URL == "sqlite:///:memory:"

    @property
    def storage_path(self) -> Path:
        path = Path(self.UPLOAD_DIR).resolve()
        path.mkdir(parents=True, exist_ok=True)
        return path


settings = Settings()
