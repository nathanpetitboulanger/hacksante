"""Settings from env (and ../.env when present)."""
from __future__ import annotations

from functools import lru_cache
from pathlib import Path

from pydantic_settings import BaseSettings, SettingsConfigDict

APP_DIR = Path(__file__).resolve().parent
BACKEND_DIR = APP_DIR.parent
# In the repo, backend/ sits next to frontend/ and docs/; in Docker, backend/ is /app.
REPO_ROOT = BACKEND_DIR.parent if (BACKEND_DIR.parent / "docs").exists() or (BACKEND_DIR.parent / "frontend").exists() else BACKEND_DIR

VERSION = "0.1.0"


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(REPO_ROOT / ".env"), ".env"), extra="ignore", env_file_encoding="utf-8"
    )

    secret_key: str = "dev-insecure-secret-change-me"
    database_url: str = "sqlite:///./data/relais.db"
    cookie_secure: bool = False
    seed_demo: bool = True
    dataset_path: str = ""
    public_url: str = "http://localhost:5173"
    log_level: str = "info"
    static_dir: str = str(BACKEND_DIR / "static")
    rate_limit_enabled: bool = True
    llm_enabled: bool = False

    @property
    def resolved_database_url(self) -> str:
        """Resolve relative sqlite paths against the repo root and make sure the dir exists."""
        url = self.database_url
        prefix = "sqlite:///"
        if url.startswith(prefix) and not url.startswith("sqlite:////") and ":memory:" not in url:
            rel = url[len(prefix):]
            path = (REPO_ROOT / rel).resolve()
            path.parent.mkdir(parents=True, exist_ok=True)
            return prefix + str(path)
        if url.startswith("sqlite:////"):
            Path(url[len("sqlite:///"):]).parent.mkdir(parents=True, exist_ok=True)
        return url


@lru_cache
def get_settings() -> Settings:
    return Settings()
