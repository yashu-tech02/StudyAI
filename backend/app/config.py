import os
from pathlib import Path
from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


BASE_DIR = Path(__file__).resolve().parent.parent.parent  # StudyAI root
BACKEND_DIR = Path(__file__).resolve().parent.parent
IS_VERCEL = bool(os.environ.get("VERCEL") or os.environ.get("VERCEL_ENV"))


def _normalize_database_url(url: str) -> str:
    if url.startswith("postgres://"):
        return "postgresql+psycopg2://" + url[len("postgres://") :]
    if url.startswith("postgresql://"):
        return "postgresql+psycopg2://" + url[len("postgresql://") :]
    return url


class Settings(BaseSettings):
    APP_NAME: str = "StudyAI"
    APP_ENV: str = "development"
    SECRET_KEY: str = "studyai-dev-secret-key-change-in-production"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    DATABASE_URL: str = f"sqlite:///{(BACKEND_DIR / 'studyai.db').as_posix()}"
    UPLOAD_DIR: str = str(BASE_DIR / "uploads")
    MAX_UPLOAD_SIZE_MB: int = 20

    FRONTEND_URL: str = "http://localhost:5173"

    # AI Integration
    AI_PROVIDER: str = "auto"  # auto | openai | gemini | demo
    OPENAI_API_KEY: str = ""
    OPENAI_MODEL: str = "gpt-4o-mini"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-3.5-flash-lite"
    AI_REQUEST_TIMEOUT_SECONDS: int = 45
    AI_MAX_RETRIES: int = 2

    # Optional Email / SMTP for Password Reset OTP
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USERNAME: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM_EMAIL: str = ""
    SMTP_USE_TLS: bool = True

    model_config = SettingsConfigDict(
        env_file=[str(BASE_DIR / ".env"), str(BACKEND_DIR / ".env")],
        env_file_encoding="utf-8",
        extra="ignore",
    )


@lru_cache
def get_settings() -> Settings:
    settings = Settings()

    if IS_VERCEL:
        # Vercel Functions have a read-only filesystem except /tmp.
        if settings.UPLOAD_DIR in ("../uploads", str(BASE_DIR / "uploads")):
            settings.UPLOAD_DIR = "/tmp/studyai_uploads"

        env_pg = (
            os.environ.get("POSTGRES_URL")
            or os.environ.get("POSTGRES_PRISMA_URL")
            or os.environ.get("DATABASE_URL")
        )
        if env_pg and not env_pg.startswith("sqlite"):
            settings.DATABASE_URL = env_pg
        elif settings.DATABASE_URL == "sqlite:///./studyai.db" or settings.DATABASE_URL.startswith(
            f"sqlite:///{BACKEND_DIR.as_posix()}"
        ):
            settings.DATABASE_URL = "sqlite:////tmp/studyai.db"
    else:
        if settings.DATABASE_URL == "sqlite:///./studyai.db":
            settings.DATABASE_URL = f"sqlite:///{(BACKEND_DIR / 'studyai.db').as_posix()}"

    settings.DATABASE_URL = _normalize_database_url(settings.DATABASE_URL)
    Path(settings.UPLOAD_DIR).mkdir(parents=True, exist_ok=True)
    return settings
