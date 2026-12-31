from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "Yaadon Ka Safar API"
    ENVIRONMENT: str = "development"
    ALLOWED_ORIGINS: str = "http://localhost:5173,http://localhost:3000"

    # Database
    DATABASE_URL: str

    # JWT
    JWT_SECRET_KEY: str
    JWT_ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60

    # Supabase Storage
    SUPABASE_URL: str
    SUPABASE_SERVICE_ROLE_KEY: str
    SUPABASE_STORAGE_BUCKET: str = "family-memories"
    SUPABASE_STORAGE_PUBLIC: bool = False
    SUPABASE_SIGNED_URL_EXPIRE_SECONDS: int = 3600

    # Upload limits
    MAX_AUDIO_UPLOAD_MB: int = 15
    MAX_DOCUMENT_UPLOAD_MB: int = 20
    MAX_MEDIA_UPLOAD_MB: int = 50

    # Sarvam AI
    SARVAM_API_KEY: str
    SARVAM_BASE_URL: str = "https://api.sarvam.ai"
    SARVAM_STT_MODEL: str = "saaras:v4"
    SARVAM_LLM_MODEL: str = "sarvam-105b"
    SARVAM_LLM_CONVERSATIONS_MODEL: str = "sarvam-105b-conversations"
    SARVAM_PRISM_MODEL: str = "sarvam-prism"
    SARVAM_TRANSLATE_MODEL: str = "mayura:v1"
    SARVAM_FORMAL_TRANSLATE_MODEL: str = "sarvam-translate:v1"
    SARVAM_DICTATE_MODEL: str = ""
    SARVAM_TTS_MODEL: str = "bulbul:v4-flash"
    SARVAM_TTS_SPEAKER_HI: str = "kavya_hi_conversational"
    SARVAM_TTS_SPEAKER_EN: str = "simran_en_customer"
    SARVAM_TIMEOUT_SECONDS: float = 60.0
    SARVAM_APPS_BASE_URL: str = "https://apps.sarvam.ai"
    SARVAM_VOICE_AGENTS_API_KEY: str = ""
    SARVAM_ORG_ID: str = ""
    SARVAM_WORKSPACE_ID: str = ""

    @property
    def cors_origins(self) -> List[str]:
        return [o.strip() for o in self.ALLOWED_ORIGINS.split(",") if o.strip()]

    @property
    def normalized_database_url(self) -> str:
        if self.DATABASE_URL.startswith("postgres://"):
            return self.DATABASE_URL.replace(
                "postgres://", "postgresql+psycopg://", 1
            )
        if self.DATABASE_URL.startswith("postgresql://"):
            return self.DATABASE_URL.replace(
                "postgresql://", "postgresql+psycopg://", 1
            )
        return self.DATABASE_URL

    @property
    def max_audio_bytes(self) -> int:
        return self.MAX_AUDIO_UPLOAD_MB * 1024 * 1024


@lru_cache
def get_settings() -> Settings:
    return Settings()
