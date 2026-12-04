from __future__ import annotations

from typing import Annotated, Literal

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from ..db import get_db
from ..intel_db import DbIntel

Lang = Literal["en", "ru", "kk"]
DB = Annotated[Session, Depends(get_db)]


def get_intel(db: DB) -> DbIntel:
    return DbIntel(db)


Intel = Annotated[DbIntel, Depends(get_intel)]


def bad_request(code: str, http: int = status.HTTP_400_BAD_REQUEST) -> HTTPException:
    return HTTPException(http, detail=code)


def fetcher_override(request: Request):
    """Tests inject a fake fetcher via app.state.fetcher; production uses the SSRF-safe fetcher."""
    return getattr(request.app.state, "fetcher", None)
