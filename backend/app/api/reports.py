"""Community reports (consented, masked) and the public Scam Radar."""
from __future__ import annotations

import json
from functools import lru_cache
from typing import Literal

from fastapi import APIRouter, Depends, Request, status
from pydantic import BaseModel, Field
from sqlalchemy import select

from .. import reports as svc
from ..detection.intel import CONTENT
from ..detection.pipeline import PipelineOptions, analyze_text
from ..intel_db import contact_dict, threat_dict
from ..models import OfficialContact, Report, ThreatRecord
from ..security import CurrentUser, audit, rate_limit
from .common import DB, Intel, Lang, bad_request

router = APIRouter(tags=["reports"])


class ReportIn(BaseModel):
    text: str = Field(min_length=5, max_length=8000)
    channel: Literal["sms", "whatsapp", "telegram", "email", "call", "social", "marketplace", "web", "qr", "other"]
    lang: Lang = "ru"
    consent: bool = Field(description="User agrees that a PII-masked copy is stored and reviewed by moderators.")


@router.post("/reports", status_code=201, dependencies=[Depends(rate_limit("report", 10, 3600))])
def create_report(body: ReportIn, user: CurrentUser, request: Request, db: DB, intel: Intel):
    if not body.consent:
        raise bad_request("consent_required")
    res = analyze_text(body.text, intel, PipelineOptions(lang=body.lang, channel=body.channel))
    r = svc.submit(db, user.id, body.text, body.channel, res)
    audit(db, user, "report.create", "report", r.id, request=request)
    # No XP for reports, by design (would reward spam and false reports).
    return {"id": r.id, "status": r.status, "confidence": r.confidence, "is_duplicate": r.is_duplicate,
            "masked_preview": res["masked_text"][:280], "auto_verdict": r.auto_verdict}


@router.get("/reports/mine")
def my_reports(user: CurrentUser, db: DB):
    return [{"id": r.id, "status": r.status, "confidence": r.confidence, "channel": r.channel,
             "auto_verdict": r.auto_verdict, "auto_category": r.auto_category,
             "created_at": r.created_at.isoformat()}
            for r in db.scalars(select(Report).where(Report.user_id == user.id).order_by(Report.created_at.desc()))]


@router.get("/radar")
def radar(db: DB):
    return svc.radar(db)


@router.get("/threats")
def threats(db: DB, category: str | None = None):
    q = select(ThreatRecord).where(ThreatRecord.is_public.is_(True),
                                   ThreatRecord.verification_status.in_(["source_cited", "verified"]))
    if category:
        q = q.where(ThreatRecord.category == category)
    return [threat_dict(t) for t in db.scalars(q.order_by(ThreatRecord.last_confirmed.desc().nulls_last()))]


@router.get("/threats/{threat_id}")
def threat(threat_id: str, db: DB):
    t = db.get(ThreatRecord, threat_id)
    if t is None or not t.is_public or t.verification_status not in ("source_cited", "verified"):
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    return threat_dict(t)


@router.get("/contacts")
def contacts(db: DB):
    """Official contacts with their source and verification date (never invented)."""
    return [contact_dict(c) for c in db.scalars(select(OfficialContact).where(OfficialContact.is_active.is_(True)))]


@lru_cache(maxsize=1)
def _incident_playbook() -> list[dict]:
    return json.loads((CONTENT / "incident_playbook.json").read_text("utf-8"))["situations"]


@router.get("/incident")
def incident(db: DB):
    """What to do after already responding to a scammer, ordered by urgency (now / hour / today).

    Every contact and threat a step points to is resolved from the database, so a step only shows
    an official number that is active and source-cited, and a threat only when it is public.
    """
    contacts = {c.id: c for c in db.scalars(select(OfficialContact).where(OfficialContact.is_active.is_(True)))}
    threats = {t.id: t for t in db.scalars(select(ThreatRecord).where(
        ThreatRecord.is_public.is_(True), ThreatRecord.verification_status.in_(["source_cited", "verified"])))}
    out = []
    for s in _incident_playbook():
        steps = [{"when": st["when"], "text": st["text"],
                  "contacts": [contact_dict(contacts[c]) for c in st["contacts"] if c in contacts],
                  "threats": [{"id": t, "title": threats[t].title} for t in st["threats"] if t in threats]}
                 for st in s["steps"]]
        out.append({"id": s["id"], "title": s["title"], "steps": steps})
    return {"situations": out}
