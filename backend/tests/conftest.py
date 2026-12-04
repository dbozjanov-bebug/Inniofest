from __future__ import annotations

import os
import sys
from pathlib import Path

import pytest

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
os.environ.setdefault("QORGAN_ENV", "test")
os.environ["QORGAN_REDIS_URL"] = ""

from fastapi.testclient import TestClient  # noqa: E402

from app.detection.fetcher import LiveResult  # noqa: E402
from app.main import create_app  # noqa: E402
from app.security import limiter  # noqa: E402


def fake_fetch(url: str) -> LiveResult:
    """Tests never make real network requests."""
    return LiveResult(ok=False, error="network_disabled_in_tests")


# Default: in-memory SQLite. Set QORGAN_TEST_DATABASE_URL to run the suite against
# PostgreSQL (CI does), which enforces column lengths and types SQLite ignores.
TEST_DB = os.getenv("QORGAN_TEST_DATABASE_URL", "sqlite://")


def _reset_db(url: str) -> None:
    if url.startswith("sqlite"):
        return  # a fresh in-memory database per app
    from sqlalchemy import create_engine

    from app.db import Base

    eng = create_engine(url)
    Base.metadata.drop_all(eng)
    eng.dispose()


@pytest.fixture()
def app():
    limiter().reset()
    _reset_db(TEST_DB)
    a = create_app(TEST_DB)
    a.state.fetcher = fake_fetch
    return a


class Api:
    def __init__(self, client: TestClient):
        self.c = client
        self.csrf: str | None = None

    def _h(self, headers=None):
        h = dict(headers or {})
        if self.csrf:
            h["X-CSRF-Token"] = self.csrf
        return h

    def get(self, path, **kw):
        return self.c.get("/api/v1" + path, **kw)

    def post(self, path, json=None, headers=None, **kw):
        return self.c.post("/api/v1" + path, json=json, headers=self._h(headers), **kw)

    def patch(self, path, json=None, **kw):
        return self.c.patch("/api/v1" + path, json=json, headers=self._h(), **kw)

    def put(self, path, json=None, **kw):
        return self.c.put("/api/v1" + path, json=json, headers=self._h(), **kw)

    def delete(self, path, **kw):
        return self.c.request("DELETE", "/api/v1" + path, headers=self._h(), **kw)

    def register(self, email="aigerim@example.com", password="Steppe-Wind-2026!", name="Aigerim", **extra):
        r = self.post("/auth/register", json={"email": email, "password": password, "display_name": name,
                                              "accept_privacy": True, **extra})
        assert r.status_code == 201, r.text
        self.csrf = r.json()["csrf_token"]
        return r.json()["user"]


@pytest.fixture()
def client(app):
    with TestClient(app) as c:
        yield c


@pytest.fixture()
def api(client):
    return Api(client)


@pytest.fixture()
def make_api(app, client):
    """Independent clients (separate cookie jars) sharing one app/database.
    The lifespan (DB init + seed) is run once by the `client` fixture."""
    def _make():
        return Api(TestClient(app))
    return _make


@pytest.fixture()
def db(app, client):
    from app.db import SessionLocal
    s = SessionLocal()
    yield s
    s.close()


def set_role(email: str, role: str):
    from sqlalchemy import select

    from app.db import SessionLocal
    from app.models import User
    with SessionLocal() as s:
        u = s.scalar(select(User).where(User.email == email))
        u.role = role
        s.commit()
