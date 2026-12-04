"""Retention: delete expired data. Run periodically (cron / scheduler) via
`python -m app.retention`, and once at startup."""
from __future__ import annotations

import datetime as dt

from sqlalchemy import delete, update
from sqlalchemy.orm import Session

from .config import get_settings
from .models import Analysis, AnalysisHistory, Notification, SecurityEvent, SessionToken, utcnow


def purge(db: Session, now: dt.datetime | None = None) -> dict:
    s = get_settings()
    now = now or utcnow()
    out = {}
    out["history"] = db.execute(delete(AnalysisHistory).where(AnalysisHistory.expires_at <= now)).rowcount
    # history rows reference analyses; only delete analyses not referenced by live history
    live = db.query(AnalysisHistory.analysis_id).subquery()
    out["analyses"] = db.execute(delete(Analysis).where(
        Analysis.created_at <= now - dt.timedelta(days=s.analysis_meta_retention_days),
        Analysis.id.not_in(live.select()))).rowcount
    out["security_events"] = db.execute(delete(SecurityEvent).where(
        SecurityEvent.created_at <= now - dt.timedelta(days=s.security_log_retention_days))).rowcount
    out["sessions"] = db.execute(delete(SessionToken).where(
        (SessionToken.expires_at <= now) | (SessionToken.revoked.is_(True)
                                            & (SessionToken.last_seen_at <= now - dt.timedelta(days=1))))).rowcount
    out["notifications"] = db.execute(delete(Notification).where(
        Notification.created_at <= now - dt.timedelta(days=90))).rowcount
    db.execute(update(SessionToken).where(SessionToken.expires_at <= now).values(revoked=True))
    return out


if __name__ == "__main__":  # pragma: no cover
    from .db import SessionLocal
    with SessionLocal() as db:
        print(purge(db))
        db.commit()
