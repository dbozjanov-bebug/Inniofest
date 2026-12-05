"""Trusted-edge mode: only the front end holding the secret may call the API, and it sets the client IP."""
from __future__ import annotations

import pytest
from fastapi.testclient import TestClient

from app.config import get_settings
from app.main import create_app
from app.security import limiter

SECRET = "s" * 40


@pytest.fixture()
def edge_client(monkeypatch):
    monkeypatch.setenv("QORGAN_EDGE_SECRET", SECRET)
    get_settings.cache_clear()
    limiter().reset()
    try:
        with TestClient(create_app("sqlite://")) as c:
            yield c
    finally:
        get_settings.cache_clear()


def test_health_stays_open(edge_client):
    assert edge_client.get("/api/v1/health").status_code == 200


def test_requests_without_or_with_a_wrong_secret_are_refused(edge_client):
    assert edge_client.get("/api/v1/threats").status_code == 403
    assert edge_client.get("/api/v1/threats", headers={"X-Qorgan-Edge": "wrong"}).status_code == 403


def test_secret_admits_the_request(edge_client):
    r = edge_client.get("/api/v1/threats", headers={"X-Qorgan-Edge": SECRET, "X-Qorgan-Client-IP": "203.0.113.7"})
    assert r.status_code == 200


def test_client_ip_from_the_edge_drives_rate_limits(edge_client):
    """Sign-ups are limited per IP: two different visitor IPs get separate budgets."""
    def reg(ip: str, n: int):
        return edge_client.post("/api/v1/auth/register", headers={"X-Qorgan-Edge": SECRET, "X-Qorgan-Client-IP": ip},
                                json={"email": f"edge{n}@example.com", "password": "Granite-Lantern-Valley-77",
                                      "display_name": "E", "age_group": "adult", "consent": True}).status_code
    codes_a = [reg("203.0.113.7", i) for i in range(6)]
    assert codes_a[-1] == 429
    assert reg("198.51.100.9", 99) != 429


def test_short_secret_is_rejected(monkeypatch):
    monkeypatch.setenv("QORGAN_EDGE_SECRET", "short")
    get_settings.cache_clear()
    try:
        with pytest.raises(RuntimeError):
            create_app("sqlite://")
    finally:
        get_settings.cache_clear()


def test_hosted_postgres_urls_use_psycopg():
    from app.db import normalize_url
    assert normalize_url("postgres://u:p@h/db?sslmode=require") == "postgresql+psycopg://u:p@h/db?sslmode=require"
    assert normalize_url("postgresql://u:p@h/db") == "postgresql+psycopg://u:p@h/db"
    assert normalize_url("postgresql+psycopg://u:p@h/db") == "postgresql+psycopg://u:p@h/db"
    assert normalize_url("sqlite://") == "sqlite://"
