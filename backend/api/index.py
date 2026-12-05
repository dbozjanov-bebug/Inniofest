"""Vercel entry point: the FastAPI app as one Python function (hosted demo only).

Without QORGAN_DATABASE_URL the data lives in SQLite under /tmp, which belongs to a single
function instance and is lost when Vercel recycles it. Set QORGAN_DATABASE_URL to a Postgres
URL (e.g. Neon) to keep accounts. Tesseract isn't available here, so screenshot OCR is off;
text, link and QR checks work.
"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
os.environ.setdefault("QORGAN_DATABASE_URL", "sqlite:////tmp/qorgan.db")

from app.db import Base, SessionLocal, get_engine, init_engine
from app.main import bootstrap, create_app

# Initialise here as well as in the lifespan hook: not every serverless runtime runs ASGI lifespan.
init_engine()
Base.metadata.create_all(get_engine())
with SessionLocal() as _db:
    bootstrap(_db)
    _db.commit()

app = create_app()
