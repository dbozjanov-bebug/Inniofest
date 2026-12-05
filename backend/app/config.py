"""Application configuration loaded from environment variables (prefix QORGAN_)."""
from __future__ import annotations

import base64
import os
from dataclasses import dataclass, field
from functools import lru_cache


def _bool(name: str, default: bool) -> bool:
    raw = os.getenv(name)
    if raw is None:
        return default
    return raw.strip().lower() in {"1", "true", "yes", "on"}


@dataclass(frozen=True)
class Settings:
    env: str = field(default_factory=lambda: os.getenv("QORGAN_ENV", "development"))
    database_url: str = field(
        default_factory=lambda: os.getenv("QORGAN_DATABASE_URL", "sqlite:///./qorgan-dev.db")
    )
    redis_url: str | None = field(default_factory=lambda: os.getenv("QORGAN_REDIS_URL") or None)
    # Set when the API sits behind a hosted front end (see app/edge.py); empty for the Docker stack.
    edge_secret: str = field(default_factory=lambda: os.getenv("QORGAN_EDGE_SECRET", ""))
    # 32-byte urlsafe base64 Fernet key used for application-level encryption of stored excerpts.
    data_key: str = field(default_factory=lambda: os.getenv("QORGAN_DATA_KEY", ""))
    cookie_secure: bool = field(default_factory=lambda: _bool("QORGAN_COOKIE_SECURE", False))
    session_idle_days: int = 7
    session_absolute_days: int = 30
    url_live_inspection: bool = field(
        default_factory=lambda: _bool("QORGAN_URL_LIVE_INSPECTION", True)
    )
    url_fetch_timeout: float = 4.0
    analysis_meta_retention_days: int = 30
    security_log_retention_days: int = 90
    bootstrap_admin_email: str | None = field(
        default_factory=lambda: os.getenv("QORGAN_BOOTSTRAP_ADMIN_EMAIL") or None
    )
    bootstrap_admin_password: str | None = field(
        default_factory=lambda: os.getenv("QORGAN_BOOTSTRAP_ADMIN_PASSWORD") or None
    )
    llm_provider: str = field(default_factory=lambda: os.getenv("QORGAN_LLM_PROVIDER", "none"))
    max_text_chars: int = 8000
    max_image_bytes: int = 8 * 1024 * 1024
    max_image_pixels: int = 40_000_000

    @property
    def is_production(self) -> bool:
        return self.env == "production"

    def effective_data_key(self) -> bytes:
        if self.data_key:
            return self.data_key.encode()
        if self.is_production:
            raise RuntimeError("QORGAN_DATA_KEY must be set in production")
        # Deterministic development-only key. Never used in production (guarded above).
        return base64.urlsafe_b64encode(b"qorgan-dev-only-key-do-not-use!!")


@lru_cache
def get_settings() -> Settings:
    return Settings()
