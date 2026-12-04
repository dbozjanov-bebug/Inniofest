"""DB-backed threat intelligence + seeding from source-cited JSON files.

Seeding is insert-only: analyst edits in the database are never overwritten.
Official contacts carry a source, a verification date and a review-due date;
contacts past their review date are still shown but flagged `review_overdue`
so the admin dashboard can surface them.
"""
from __future__ import annotations

import datetime as dt
import json
import time

from sqlalchemy import select
from sqlalchemy.orm import Session

from .detection.intel import CONTENT, match_threats
from .models import MaliciousIndicator, OfficialContact, OfficialDomain, ThreatRecord, utcnow

CONTACT_REVIEW_DAYS = 90


def _date(s: str | None) -> dt.date | None:
    return dt.date.fromisoformat(s) if s else None


def seed(db: Session) -> dict:
    src = json.loads((CONTENT / "official_sources.json").read_text("utf-8"))
    threats = json.loads((CONTENT / "threats_seed.json").read_text("utf-8"))
    n = {"domains": 0, "contacts": 0, "threats": 0}
    have = set(db.scalars(select(OfficialDomain.domain)))
    for d in src["domains"]:
        if d["domain"] not in have:
            db.add(OfficialDomain(domain=d["domain"], organization=d["organization"],
                                  brand_tokens=d.get("brand_tokens", []), source_url=d["source_url"],
                                  verified_on=_date(d["retrieved_on"])))
            n["domains"] += 1
    have = set(db.scalars(select(OfficialContact.id)))
    for c in src["contacts"]:
        if c["id"] not in have:
            v = _date(c["retrieved_on"])
            db.add(OfficialContact(id=c["id"], organization=c["organization"], kind=c["kind"], value=c["value"],
                                   purpose=c["purpose"], categories=[c["category"]], source_url=c["source_url"],
                                   source_title=c["source_title"], verified_on=v,
                                   next_review_due=v + dt.timedelta(days=CONTACT_REVIEW_DAYS)))
            n["contacts"] += 1
    have = set(db.scalars(select(ThreatRecord.id)))
    for t in threats:
        if t["id"] not in have:
            db.add(ThreatRecord(
                id=t["id"], category=t["category"], title=t["title"], description=t["description"],
                languages=t.get("languages", []), channels=t.get("channels", []),
                first_seen=_date(t.get("first_seen")), last_confirmed=_date(t.get("last_confirmed")),
                sources=t.get("sources", []), evidence=t.get("evidence"), indicators=t.get("indicators", {}),
                recommended_actions=t.get("recommended_actions", {}),
                verification_status=t.get("verification_status", "draft"), is_public=bool(t.get("is_public")),
                updated_by="seed"))
            n["threats"] += 1
    db.flush()
    return n


def contact_dict(c: OfficialContact, today: dt.date | None = None) -> dict:
    today = today or utcnow().date()
    return {"id": c.id, "category": (c.categories or [None])[0], "categories": c.categories, "kind": c.kind,
            "value": c.value, "organization": c.organization, "purpose": c.purpose,
            "source_title": c.source_title, "source_url": c.source_url,
            "retrieved_on": c.verified_on.isoformat(), "verification_status": c.verification_status,
            "next_review_due": c.next_review_due.isoformat(), "review_overdue": c.next_review_due < today}


def threat_dict(t: ThreatRecord, *, full: bool = False) -> dict:
    d = {"id": t.id, "category": t.category, "title": t.title, "description": t.description,
         "languages": t.languages, "channels": t.channels,
         "first_seen": t.first_seen.isoformat() if t.first_seen else None,
         "last_confirmed": t.last_confirmed.isoformat() if t.last_confirmed else None,
         "sources": t.sources, "recommended_actions": t.recommended_actions,
         "verification_status": t.verification_status, "is_public": t.is_public,
         "updated_at": t.updated_at.isoformat()}
    if full:
        d.update({"evidence": t.evidence, "indicators": t.indicators, "updated_by": t.updated_by})
    return d


class DbIntel:
    """IntelProvider backed by the database, with a short in-process cache.

    Only public, source-cited/verified threat records are used for matching.
    `malicious_domains` contains only moderator-verified indicators.
    """

    _cache: dict = {}
    TTL = 60.0

    def __init__(self, db: Session):
        self.db = db

    def _get(self, key, loader):
        hit = DbIntel._cache.get(key)
        if hit and time.monotonic() - hit[0] < self.TTL:
            return hit[1]
        val = loader()
        DbIntel._cache[key] = (time.monotonic(), val)
        return val

    @classmethod
    def invalidate(cls) -> None:
        cls._cache.clear()

    def official_domains(self) -> dict[str, dict]:
        return self._get("domains", lambda: {
            d.domain: {"domain": d.domain, "organization": d.organization, "brand_tokens": d.brand_tokens,
                       "source_url": d.source_url}
            for d in self.db.scalars(select(OfficialDomain))})

    def malicious_domains(self) -> set[str]:
        return self._get("malicious", lambda: set(self.db.scalars(
            select(MaliciousIndicator.value).where(MaliciousIndicator.kind == "domain"))))

    def _threats(self) -> list[dict]:
        def load():
            rows = self.db.scalars(select(ThreatRecord).where(
                ThreatRecord.is_public.is_(True),
                ThreatRecord.verification_status.in_(["source_cited", "verified"])))
            out = []
            for t in rows:
                d = threat_dict(t)
                d["indicators"] = t.indicators
                out.append(d)
            return out
        return self._get("threats", load)

    def related_threats(self, signal_ids, categories, text) -> list[dict]:
        return match_threats(self._threats(), signal_ids, categories, text)

    def contacts_for(self, categories) -> list[dict]:
        def load():
            return [contact_dict(c) for c in self.db.scalars(
                select(OfficialContact).where(OfficialContact.is_active.is_(True)))]
        contacts = self._get("contacts", load)
        cats = list(categories)
        out = [c for c in contacts if set(c["categories"]) & set(cats)]
        out.sort(key=lambda c: min(cats.index(x) for x in c["categories"] if x in cats))
        return out
