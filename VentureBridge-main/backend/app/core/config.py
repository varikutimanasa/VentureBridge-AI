from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parents[2]
PLACEHOLDER_SECRET = "change-me-to-a-32+-char-random-string"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"), env_file_encoding="utf-8", extra="ignore"
    )

    # Defaults fail closed: a deployment that forgets to set these gets no reset-link
    # logging, no seed and strict secret checks (design section 2).
    APP_ENV: str = "production"
    DATABASE_URL: str = "postgresql+psycopg://venturebridge:venturebridge@localhost:5432/venturebridge"
    JWT_SECRET: str = PLACEHOLDER_SECRET
    ACCESS_TOKEN_MINUTES: int = 15
    REFRESH_TOKEN_DAYS: int = 14
    REFRESH_FAMILY_MAX_DAYS: int = 30
    RESET_TOKEN_MINUTES: int = 30
    COOKIE_SECURE: bool = False
    FRONTEND_ORIGIN: str = "http://localhost:3000"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    AI_RATE_LIMIT_PER_MIN: int = 10
    AI_TIMEOUT_SECONDS: int = 45
    TRUSTED_PROXY: bool = False
    SEED_DEMO_PASSWORD: str = ""


class StartupConfigError(RuntimeError):
    pass


def check_settings(s: Settings) -> None:
    """Startup guards from design section 4."""
    if s.APP_ENV != "development":
        if s.JWT_SECRET == PLACEHOLDER_SECRET or len(s.JWT_SECRET) < 32:
            raise StartupConfigError("JWT_SECRET must be set to a random value of at least 32 characters")
    if s.APP_ENV == "production" and not s.COOKIE_SECURE:
        raise StartupConfigError("COOKIE_SECURE must be true in production")


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    check_settings(s)
    return s


settings = get_settings()
