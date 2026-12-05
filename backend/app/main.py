"""QORGAN API application factory."""
from __future__ import annotations

import logging
from contextlib import asynccontextmanager

from email_validator import EmailNotValidError, validate_email
from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from sqlalchemy import select

from . import intel_db
from .api import admin, analysis, auth, learning, me, reports
from .config import get_settings
from .db import Base, SessionLocal, get_engine, init_engine
from .edge import TrustedEdgeMiddleware
from .learning import content
from .models import User, UserPreferences
from .retention import purge
from .security import hash_password, password_problems

log = logging.getLogger("qorgan")
API = "/api/v1"
MAX_BODY = 10 * 1024 * 1024


def bootstrap(db) -> dict:
    """Create tables' seed data and the optional bootstrap admin (idempotent)."""
    out = {"content": content.seed(db), "intel": intel_db.seed(db), "purged": purge(db)}
    s = get_settings()
    if s.bootstrap_admin_email and s.bootstrap_admin_password:
        try:  # same rule as the login form, or the account could never sign in
            email = validate_email(s.bootstrap_admin_email, check_deliverability=False).normalized.lower()
        except EmailNotValidError as e:
            raise RuntimeError(f"QORGAN_BOOTSTRAP_ADMIN_EMAIL is not a valid email address: {e}") from e
        if not db.scalar(select(User.id).where(User.email == email)):
            if password_problems(s.bootstrap_admin_password, email):
                raise RuntimeError("QORGAN_BOOTSTRAP_ADMIN_PASSWORD is too weak")
            u = User(email=email, password_hash=hash_password(s.bootstrap_admin_password),
                     display_name="Administrator", role="admin")
            u.preferences = UserPreferences()
            db.add(u)
            out["admin_created"] = True
    return out


def create_app(database_url: str | None = None, *, seed: bool = True) -> FastAPI:
    s = get_settings()
    if s.is_production:
        s.effective_data_key()  # fail fast without a key
        if not s.cookie_secure:
            raise RuntimeError("QORGAN_COOKIE_SECURE must be true in production")

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        init_engine(database_url)
        Base.metadata.create_all(get_engine())
        if seed:
            with SessionLocal() as db:
                info = bootstrap(db)
                db.commit()
                log.info("bootstrap: %s", info)
        yield

    app = FastAPI(
        title="QORGAN AI API", version="0.3.0", lifespan=lifespan,
        docs_url=None if s.is_production else f"{API}/docs", openapi_url=f"{API}/openapi.json",
        description="Digital-safety and cyber-literacy API. Risk index is a heuristic score, not a probability.",
    )

    if s.edge_secret:
        if len(s.edge_secret) < 32:
            raise RuntimeError("QORGAN_EDGE_SECRET must be at least 32 characters")
        app.add_middleware(TrustedEdgeMiddleware, secret=s.edge_secret)

    @app.middleware("http")
    async def security_headers(request: Request, call_next):
        cl = request.headers.get("content-length")
        if cl and cl.isdigit() and int(cl) > MAX_BODY:
            return JSONResponse({"detail": "too_large"}, status_code=413)
        resp = await call_next(request)
        resp.headers.setdefault("X-Content-Type-Options", "nosniff")
        resp.headers.setdefault("X-Frame-Options", "DENY")
        resp.headers.setdefault("Referrer-Policy", "no-referrer")
        resp.headers.setdefault("Cross-Origin-Opener-Policy", "same-origin")
        resp.headers.setdefault("Permissions-Policy", "camera=(), microphone=(), geolocation=()")
        resp.headers.setdefault("Content-Security-Policy", "default-src 'none'; frame-ancestors 'none'")
        if request.url.path.startswith(API):
            resp.headers.setdefault("Cache-Control", "no-store")
        if s.cookie_secure:
            resp.headers.setdefault("Strict-Transport-Security", "max-age=31536000; includeSubDomains")
        return resp

    @app.exception_handler(RequestValidationError)
    async def validation_handler(request: Request, exc: RequestValidationError):
        # Never echo submitted input back in errors (it may contain private content).
        errs = [{"loc": e.get("loc"), "type": e.get("type"), "msg": e.get("msg")} for e in exc.errors()]
        return JSONResponse({"detail": "validation_error", "errors": errs}, status_code=422)

    @app.get(f"{API}/health", tags=["meta"])
    def health():
        from .detection.media import ocr_available
        from .detection.ml import get_model
        m = get_model()
        return {"status": "ok", "engine": "qorgan-engine-0.3", "model": m.info.version if m else None,
                "ocr_available": ocr_available(), "url_live_inspection": s.url_live_inspection,
                "llm_provider": s.llm_provider}

    for r in (auth.router, analysis.router, analysis.feedback_router, me.router, reports.router,
              learning.router, admin.router):
        app.include_router(r, prefix=API)
    return app


app = create_app()
