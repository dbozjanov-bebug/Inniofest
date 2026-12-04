"""Admin platform: RBAC-protected moderation, intel, content, model monitoring,
dataset annotation, language quality, analytics, audit and security logs.

Every state-changing action is written to the audit log. Moderators see only
PII-masked text; viewing a report's text is itself audited.
"""
from __future__ import annotations

import dataclasses
import datetime as dt
import json
from collections import Counter
from pathlib import Path
from typing import Annotated, Literal

from fastapi import APIRouter, Depends, Query, Request, status
from pydantic import BaseModel, Field, HttpUrl, ValidationError
from sqlalchemy import func, or_, select

from .. import reports as rsvc
from ..intel_db import CONTACT_REVIEW_DAYS, DbIntel, contact_dict, threat_dict
from ..learning.content import validate_item
from ..models import (
    ROLES,
    Analysis,
    AnalysisFeedback,
    AuditLog,
    CompetencyState,
    ContentItem,
    DatasetAnnotation,
    DatasetSample,
    LearningAttempt,
    MaliciousIndicator,
    OfficialContact,
    OfficialDomain,
    Report,
    ReportCluster,
    SecurityEvent,
    ThreatRecord,
    User,
    utcnow,
)
from ..security import audit, decrypt, encrypt, log_security, require_permission
from .common import DB, bad_request

router = APIRouter(prefix="/admin", tags=["admin"])


def perm(p: str):
    return Annotated[User, Depends(require_permission(p))]


def _iso(v):
    return v.isoformat() if isinstance(v, (dt.date, dt.datetime)) else v


# --------------------------------------------------------------------------- overview / analytics
@router.get("/overview")
def overview(user: perm("analytics:view"), db: DB):
    now = utcnow()
    d7, d30 = now - dt.timedelta(days=7), now - dt.timedelta(days=30)
    by_verdict = dict(db.execute(select(Analysis.verdict, func.count()).where(Analysis.created_at >= d7)
                                 .group_by(Analysis.verdict)).all())
    by_cat = dict(db.execute(select(Analysis.category, func.count()).where(
        Analysis.created_at >= d7, Analysis.category.is_not(None)).group_by(Analysis.category)).all())
    return {
        "permissions": sorted(_perms(user)),
        "users_total": db.scalar(select(func.count()).select_from(User)),
        "users_new_7d": db.scalar(select(func.count()).select_from(User).where(User.created_at >= d7)),
        "analyses_7d": sum(by_verdict.values()), "analyses_by_verdict_7d": by_verdict,
        "analyses_by_category_7d": by_cat,
        "reports_pending": db.scalar(select(func.count()).select_from(Report).where(Report.status == "pending")),
        "feedback_open": db.scalar(select(func.count()).select_from(AnalysisFeedback).where(
            AnalysisFeedback.review_status == "open")),
        "dataset_needs_work": db.scalar(select(func.count()).select_from(DatasetSample).where(
            DatasetSample.status.in_(["needs_annotation", "needs_second", "disputed"]))),
        "contacts_review_overdue": db.scalar(select(func.count()).select_from(OfficialContact).where(
            OfficialContact.next_review_due < now.date())),
        "learning_attempts_30d": db.scalar(select(func.count()).select_from(LearningAttempt).where(
            LearningAttempt.created_at >= d30)),
        "masteries_total": db.scalar(select(func.count()).select_from(CompetencyState).where(
            CompetencyState.mastered.is_(True))),
        "security_events_7d": db.scalar(select(func.count()).select_from(SecurityEvent).where(
            SecurityEvent.created_at >= d7)),
    }


def _perms(user: User) -> set[str]:
    from ..security import PERMISSIONS
    return {p for p, roles in PERMISSIONS.items() if user.role in roles}


# --------------------------------------------------------------------------- users & roles
@router.get("/users")
def users(user: perm("users:manage"), db: DB, q: str | None = None, limit: int = 50):
    s = select(User).order_by(User.created_at.desc()).limit(min(limit, 200))
    if q:
        s = s.where(or_(User.email.ilike(f"%{q}%"), User.display_name.ilike(f"%{q}%")))
    return [{"id": u.id, "email": u.email, "display_name": u.display_name, "role": u.role, "is_active": u.is_active,
             "created_at": u.created_at.isoformat(), "last_login_at": _iso(u.last_login_at)} for u in db.scalars(s)]


class UserPatch(BaseModel):
    role: Literal[ROLES] | None = None  # type: ignore[valid-type]
    is_active: bool | None = None


@router.patch("/users/{user_id}")
def patch_user(user_id: str, body: UserPatch, actor: perm("users:manage"), request: Request, db: DB):
    u = db.get(User, user_id)
    if u is None:
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    if u.id == actor.id:
        raise bad_request("cannot_modify_self", status.HTTP_403_FORBIDDEN)
    changes = body.model_dump(exclude_unset=True)
    if "role" in changes and changes["role"] != u.role:
        log_security(db, "role_changed", request=request, user_id=u.id, severity="warning",
                     details={"from": u.role, "to": changes["role"], "by": actor.id})
    for k, v in changes.items():
        setattr(u, k, v)
    audit(db, actor, "admin.user_update", "user", u.id, details=changes, request=request)
    return {"id": u.id, "role": u.role, "is_active": u.is_active}


# --------------------------------------------------------------------------- report moderation
@router.get("/reports")
def reports(user: perm("reports:moderate"), db: DB,
            status_: Annotated[str, Query(alias="status")] = "pending", limit: int = 50):
    rows = db.scalars(select(Report).where(Report.status == status_).order_by(Report.created_at).limit(min(limit, 200)))
    return [{"id": r.id, "channel": r.channel, "language": r.language, "auto_verdict": r.auto_verdict,
             "auto_category": r.auto_category, "cluster_id": r.cluster_id, "is_duplicate": r.is_duplicate,
             "confidence": r.confidence, "status": r.status, "created_at": r.created_at.isoformat()} for r in rows]


@router.get("/reports/{report_id}")
def report_detail(report_id: str, user: perm("reports:moderate"), request: Request, db: DB):
    r = db.get(Report, report_id)
    if r is None:
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    audit(db, user, "admin.report_view", "report", r.id, request=request)
    cluster = db.get(ReportCluster, r.cluster_id) if r.cluster_id else None
    return {"id": r.id, "masked_text": decrypt(r.masked_text_enc), "channel": r.channel, "language": r.language,
            "auto_verdict": r.auto_verdict, "auto_category": r.auto_category, "status": r.status,
            "confidence": r.confidence, "is_duplicate": r.is_duplicate, "moderator_note": r.moderator_note,
            "cluster": {"id": cluster.id, "size": cluster.size, "category": cluster.category,
                        "first_seen": cluster.first_seen.isoformat(), "last_seen": cluster.last_seen.isoformat()}
            if cluster else None}


class ModerateIn(BaseModel):
    status: Literal["verified", "rejected", "needs_info", "pending"]
    note: str | None = Field(default=None, max_length=500)


@router.post("/reports/{report_id}/moderate")
def moderate(report_id: str, body: ModerateIn, user: perm("reports:moderate"), request: Request, db: DB):
    r = db.get(Report, report_id)
    if r is None:
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    rsvc.moderate(db, r, user.id, body.status, body.note)
    audit(db, user, "admin.report_moderate", "report", r.id, details={"status": body.status}, request=request)
    return {"id": r.id, "status": r.status, "confidence": r.confidence}


@router.get("/clusters")
def clusters(user: perm("reports:moderate"), db: DB, min_size: int = 1):
    rows = db.scalars(select(ReportCluster).where(ReportCluster.size >= min_size)
                      .order_by(ReportCluster.size.desc(), ReportCluster.last_seen.desc()).limit(100))
    out = []
    for c in rows:
        st = dict(db.execute(select(Report.status, func.count()).where(Report.cluster_id == c.id)
                             .group_by(Report.status)).all())
        out.append({"id": c.id, "category": c.category, "size": c.size, "statuses": st,
                    "first_seen": c.first_seen.isoformat(), "last_seen": c.last_seen.isoformat()})
    return out


class L10nIn(BaseModel):
    en: str = Field(min_length=1, max_length=300)
    ru: str = Field(min_length=1, max_length=300)
    kk: str = Field(min_length=1, max_length=300)


class PromoteIn(BaseModel):
    title: L10nIn
    description: L10nIn


@router.post("/clusters/{cluster_id}/promote", status_code=201)
def promote(cluster_id: str, body: PromoteIn, user: perm("threats:write"), request: Request, db: DB):
    c = db.get(ReportCluster, cluster_id)
    if c is None:
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    verified = db.scalar(select(func.count()).select_from(Report).where(Report.cluster_id == c.id,
                                                                       Report.status == "verified")) or 0
    if verified < 1:
        raise bad_request("cluster_has_no_verified_reports", status.HTTP_409_CONFLICT)
    t = rsvc.promote_cluster(db, c, user.id, body.title.model_dump(), body.description.model_dump())
    audit(db, user, "admin.cluster_promote", "threat", t.id, details={"cluster": c.id}, request=request)
    return threat_dict(t, full=True)


# --------------------------------------------------------------------------- threat intel
class SourceIn(BaseModel):
    title: str = Field(min_length=3, max_length=300)
    url: HttpUrl
    publisher: str = Field(min_length=2, max_length=120)
    retrieved: dt.date


class ThreatIn(BaseModel):
    category: str = Field(min_length=2, max_length=40)
    title: L10nIn
    description: dict[Literal["en", "ru", "kk"], str]
    languages: list[str] = []
    channels: list[str] = []
    first_seen: dt.date | None = None
    last_confirmed: dt.date | None = None
    sources: list[SourceIn] = []
    indicators: dict = {}
    recommended_actions: dict = {}
    verification_status: Literal["draft", "source_cited", "verified", "retired"] = "draft"
    is_public: bool = False


def _check_publishable(t: ThreatIn) -> None:
    if t.is_public:
        if t.verification_status not in ("source_cited", "verified"):
            raise bad_request("public_requires_source_cited_or_verified", status.HTTP_422_UNPROCESSABLE_CONTENT)
        if not t.sources:
            raise bad_request("public_requires_sources", status.HTTP_422_UNPROCESSABLE_CONTENT)
        if not t.last_confirmed:
            raise bad_request("public_requires_last_confirmed_date", status.HTTP_422_UNPROCESSABLE_CONTENT)


@router.get("/threats")
def list_threats(user: perm("threats:write"), db: DB):
    return [threat_dict(t, full=True) for t in db.scalars(select(ThreatRecord).order_by(ThreatRecord.id))]


@router.put("/threats/{threat_id}")
def upsert_threat(threat_id: str, body: ThreatIn, user: perm("threats:write"), request: Request, db: DB):
    import re
    if not re.fullmatch(r"KZ-\d{4}-\d{4}", threat_id):
        raise bad_request("bad_threat_id", status.HTTP_422_UNPROCESSABLE_CONTENT)
    _check_publishable(body)
    t = db.get(ThreatRecord, threat_id)
    data = body.model_dump(mode="json")
    for k in ("first_seen", "last_confirmed"):
        data[k] = dt.date.fromisoformat(data[k]) if data[k] else None
    if t is None:
        t = ThreatRecord(id=threat_id, **data)
        db.add(t)
    else:
        for k, v in data.items():
            setattr(t, k, v)
    t.updated_at, t.updated_by = utcnow(), user.id
    DbIntel.invalidate()
    audit(db, user, "admin.threat_upsert", "threat", threat_id,
          details={"status": body.verification_status, "public": body.is_public}, request=request)
    db.flush()
    return threat_dict(t, full=True)


# --------------------------------------------------------------------------- official contacts & domains
class ContactIn(BaseModel):
    organization: L10nIn
    kind: Literal["phone", "url", "email"]
    value: str = Field(min_length=2, max_length=200)
    purpose: L10nIn
    categories: list[Literal["bank_fraud", "cert", "egov", "nbk", "police"]] = Field(min_length=1)
    source_url: HttpUrl
    source_title: str = Field(min_length=3, max_length=300)
    verified_on: dt.date
    verification_status: Literal["source_cited", "verified"] = "source_cited"
    is_active: bool = True


@router.get("/contacts")
def list_contacts(user: perm("contacts:write"), db: DB):
    return [contact_dict(c) for c in db.scalars(select(OfficialContact).order_by(OfficialContact.id))]


@router.put("/contacts/{contact_id}")
def upsert_contact(contact_id: str, body: ContactIn, user: perm("contacts:write"), request: Request, db: DB):
    if body.verified_on > utcnow().date():
        raise bad_request("verified_on_in_future", status.HTTP_422_UNPROCESSABLE_CONTENT)
    data = body.model_dump(mode="json")
    data["verified_on"] = body.verified_on
    data["next_review_due"] = body.verified_on + dt.timedelta(days=CONTACT_REVIEW_DAYS)
    c = db.get(OfficialContact, contact_id)
    if c is None:
        c = OfficialContact(id=contact_id, **data)
        db.add(c)
    else:
        for k, v in data.items():
            setattr(c, k, v)
    DbIntel.invalidate()
    audit(db, user, "admin.contact_upsert", "contact", contact_id, details={"value": body.value}, request=request)
    db.flush()
    return contact_dict(c)


class DomainIn(BaseModel):
    organization: str = Field(min_length=2, max_length=120)
    brand_tokens: list[str] = []
    source_url: HttpUrl
    verified_on: dt.date


@router.put("/domains/{domain}")
def upsert_domain(domain: str, body: DomainIn, user: perm("contacts:write"), request: Request, db: DB):
    domain = domain.lower().strip(".")
    d = db.get(OfficialDomain, domain) or OfficialDomain(domain=domain)
    d.organization, d.brand_tokens = body.organization, body.brand_tokens
    d.source_url, d.verified_on = str(body.source_url), body.verified_on
    db.add(d)
    DbIntel.invalidate()
    audit(db, user, "admin.domain_upsert", "domain", domain, request=request)
    return {"domain": domain}


class IndicatorIn(BaseModel):
    value: str = Field(min_length=3, max_length=253, pattern=r"^[a-z0-9.\-]+\.[a-z]{2,}$")
    threat_id: str | None = None
    source: str = Field(min_length=5, max_length=500, description="Evidence: verified report ids or public source URL")


@router.get("/indicators")
def list_indicators(user: perm("threats:write"), db: DB):
    return [{"value": i.value, "kind": i.kind, "threat_id": i.threat_id, "source": i.source,
             "added_by": i.added_by, "added_at": i.added_at.isoformat()} for i in db.scalars(select(MaliciousIndicator))]


@router.post("/indicators", status_code=201)
def add_indicator(body: IndicatorIn, user: perm("threats:write"), request: Request, db: DB):
    if db.get(OfficialDomain, body.value):
        raise bad_request("indicator_is_official_domain", status.HTTP_409_CONFLICT)
    db.merge(MaliciousIndicator(value=body.value, kind="domain", threat_id=body.threat_id, source=body.source,
                                added_by=user.id))
    DbIntel.invalidate()
    audit(db, user, "admin.indicator_add", "indicator", body.value, request=request)
    return {"value": body.value}


@router.delete("/indicators/{value}", status_code=200)
def remove_indicator(value: str, user: perm("threats:write"), request: Request, db: DB):
    i = db.get(MaliciousIndicator, value)
    if i is None:
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    db.delete(i)
    DbIntel.invalidate()
    audit(db, user, "admin.indicator_remove", "indicator", value, request=request)
    return {"ok": True}


# --------------------------------------------------------------------------- learning content
@router.get("/content")
def list_content(user: perm("content:write"), db: DB, kind: str | None = None):
    s = select(ContentItem).order_by(ContentItem.kind, ContentItem.competency, ContentItem.key)
    if kind:
        s = s.where(ContentItem.kind == kind)
    return [{"id": c.id, "kind": c.kind, "key": c.key, "competency": c.competency, "difficulty": c.difficulty,
             "published": c.published, "version": c.version, "translation_review": c.translation_review,
             "updated_at": c.updated_at.isoformat(), "updated_by": c.updated_by} for c in db.scalars(s)]


@router.get("/content/{item_id}")
def get_content(item_id: str, user: perm("content:write"), db: DB):
    c = db.get(ContentItem, item_id)
    if c is None:
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    return {"id": c.id, "kind": c.kind, "key": c.key, "data": c.data, "published": c.published,
            "version": c.version, "translation_review": c.translation_review}


class ContentIn(BaseModel):
    kind: Literal["lesson", "diagnostic", "scenario", "inbox"]
    data: dict
    published: bool = False


@router.post("/content", status_code=201)
def create_content(body: ContentIn, user: perm("content:write"), request: Request, db: DB):
    try:
        data = validate_item(body.kind, body.data)
    except (ValidationError, ValueError, KeyError, TypeError) as e:
        raise bad_request(f"invalid_content: {str(e)[:500]}", status.HTTP_422_UNPROCESSABLE_CONTENT) from None
    key = data.get("key") or data.get("id")
    if db.scalar(select(ContentItem.id).where(ContentItem.kind == body.kind, ContentItem.key == key)):
        raise bad_request("duplicate_key", status.HTTP_409_CONFLICT)
    c = ContentItem(kind=body.kind, key=key, competency=data.get("competency"),
                    difficulty=int(data.get("difficulty", 1)), data=data, published=body.published,
                    translation_review={"kk": "pending_native_review", "ru": "pending_native_review"},
                    updated_by=user.id, updated_at=utcnow())
    db.add(c)
    db.flush()
    audit(db, user, "admin.content_create", "content", c.id, details={"kind": body.kind, "key": key}, request=request)
    return {"id": c.id, "version": c.version}


class ContentUpdate(BaseModel):
    data: dict | None = None
    published: bool | None = None


@router.patch("/content/{item_id}")
def update_content(item_id: str, body: ContentUpdate, user: perm("content:write"), request: Request, db: DB):
    c = db.get(ContentItem, item_id)
    if c is None:
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    if body.data is not None:
        try:
            data = validate_item(c.kind, body.data)
        except (ValidationError, ValueError, KeyError, TypeError) as e:
            raise bad_request(f"invalid_content: {str(e)[:500]}", status.HTTP_422_UNPROCESSABLE_CONTENT) from None
        if (data.get("key") or data.get("id")) != c.key:
            raise bad_request("key_is_immutable", status.HTTP_422_UNPROCESSABLE_CONTENT)
        c.data, c.competency, c.difficulty = data, data.get("competency"), int(data.get("difficulty", 1))
        c.version += 1
        # edited text invalidates earlier translation review
        c.translation_review = {"kk": "pending_native_review", "ru": "pending_native_review"}
    if body.published is not None:
        c.published = body.published
    c.updated_at, c.updated_by = utcnow(), user.id
    audit(db, user, "admin.content_update", "content", c.id, details={"version": c.version}, request=request)
    return {"id": c.id, "version": c.version, "published": c.published}


class TranslationReviewIn(BaseModel):
    lang: Literal["ru", "kk"]
    status: Literal["pending_native_review", "approved", "needs_changes"]
    note: str | None = Field(default=None, max_length=500)


@router.post("/content/{item_id}/translation-review")
def translation_review(item_id: str, body: TranslationReviewIn, user: perm("content:write"), request: Request, db: DB):
    c = db.get(ContentItem, item_id)
    if c is None:
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    tr = dict(c.translation_review or {})
    tr[body.lang] = body.status
    c.translation_review = tr
    audit(db, user, "admin.translation_review", "content", c.id, details=body.model_dump(), request=request)
    return {"id": c.id, "translation_review": tr}


# --------------------------------------------------------------------------- model monitoring
BENCH = Path(__file__).resolve().parents[3] / "ml" / "reports" / "benchmark.json"


def _pct(vals: list[int], q: float):
    if not vals:
        return None
    vals = sorted(vals)
    return vals[min(len(vals) - 1, int(q * len(vals)))]


@router.get("/models")
def models(user: perm("models:view"), db: DB, days: int = 14):
    from ..detection.ml import get_model
    since = utcnow() - dt.timedelta(days=min(days, 90))
    rows = db.execute(select(Analysis.created_at, Analysis.verdict, Analysis.disagreement, Analysis.injection_detected,
                             Analysis.latency_ms, Analysis.language, Analysis.model_version)
                      .where(Analysis.created_at >= since)).all()
    daily: dict[str, Counter] = {}
    for r in rows:
        daily.setdefault(r.created_at.date().isoformat(), Counter())[r.verdict] += 1
    fb = dict(db.execute(select(AnalysisFeedback.label, func.count()).where(AnalysisFeedback.created_at >= since)
                         .group_by(AnalysisFeedback.label)).all())
    m = get_model()
    bench = None
    if BENCH.exists():
        b = json.loads(BENCH.read_text("utf-8"))
        bench = {k: b[k] for k in ("sealed_test", "dev_holdout", "obfuscation", "injection", "latency") if k in b}
    return {
        "model": dataclasses.asdict(m.info) if m else None,
        "engine_version": "qorgan-engine-0.3",
        "window_days": days, "analyses": len(rows),
        "daily_verdicts": {d: dict(c) for d, c in sorted(daily.items())},
        "disagreement_rate": round(sum(r.disagreement for r in rows) / len(rows), 4) if rows else None,
        "injection_rate": round(sum(r.injection_detected for r in rows) / len(rows), 4) if rows else None,
        "latency_ms": {"p50": _pct([r.latency_ms for r in rows], 0.5), "p95": _pct([r.latency_ms for r in rows], 0.95)},
        "by_language": dict(Counter(r.language for r in rows)),
        "feedback": fb,
        "offline_benchmark": bench,
        "note": "Production feedback counts are user-reported and unverified until reviewed.",
    }


# --------------------------------------------------------------------------- FP/FN review
@router.get("/feedback")
def list_feedback(user: perm("feedback:review"), db: DB, review_status: str = "open", label: str | None = None):
    s = select(AnalysisFeedback, Analysis).join(Analysis, Analysis.id == AnalysisFeedback.analysis_id).where(
        AnalysisFeedback.review_status == review_status).order_by(AnalysisFeedback.created_at).limit(100)
    if label:
        s = s.where(AnalysisFeedback.label == label)
    return [{"id": f.id, "label": f.label, "comment": f.comment, "has_text": f.masked_text_enc is not None,
             "analysis": {"verdict": a.verdict, "category": a.category, "risk_index": a.risk_index,
                          "signals": a.signal_ids, "language": a.language, "ml_score": a.ml_score},
             "created_at": f.created_at.isoformat()} for f, a in db.execute(s)]


@router.get("/feedback/{fb_id}")
def feedback_detail(fb_id: str, user: perm("feedback:review"), request: Request, db: DB):
    f = db.get(AnalysisFeedback, fb_id)
    if f is None:
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    audit(db, user, "admin.feedback_view", "feedback", f.id, request=request)
    return {"id": f.id, "label": f.label, "comment": f.comment,
            "masked_text": decrypt(f.masked_text_enc) if f.masked_text_enc else None,
            "review_status": f.review_status, "reviewer_note": f.reviewer_note}


class FeedbackReviewIn(BaseModel):
    review_status: Literal["reviewed", "added_to_dataset"]
    note: str | None = Field(default=None, max_length=500)


@router.post("/feedback/{fb_id}/review")
def review_feedback(fb_id: str, body: FeedbackReviewIn, user: perm("feedback:review"), request: Request, db: DB):
    f = db.get(AnalysisFeedback, fb_id)
    if f is None:
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    sample_id = None
    if body.review_status == "added_to_dataset":
        if not f.masked_text_enc:
            raise bad_request("no_shared_text", status.HTTP_409_CONFLICT)
        a = db.get(Analysis, f.analysis_id)
        s = DatasetSample(masked_text_enc=f.masked_text_enc, language=a.language if a else "unknown",
                          source="feedback", provenance_note=f"feedback:{f.id} label={f.label}")
        db.add(s)
        db.flush()
        sample_id = s.id
    f.review_status, f.reviewer_note = body.review_status, body.note
    audit(db, user, "admin.feedback_review", "feedback", f.id, details={"status": body.review_status}, request=request)
    return {"id": f.id, "review_status": f.review_status, "dataset_sample_id": sample_id}


# --------------------------------------------------------------------------- dataset (double annotation)
@router.get("/dataset")
def list_dataset(user: perm("dataset:annotate"), db: DB, status_: Annotated[str | None, Query(alias="status")] = None):
    s = select(DatasetSample).order_by(DatasetSample.created_at).limit(200)
    if status_:
        s = s.where(DatasetSample.status == status_)
    out = []
    for d in db.scalars(s):
        mine = db.scalar(select(DatasetAnnotation.label).where(DatasetAnnotation.sample_id == d.id,
                                                               DatasetAnnotation.annotator_id == user.id))
        n = db.scalar(select(func.count()).select_from(DatasetAnnotation).where(DatasetAnnotation.sample_id == d.id))
        # annotators can't see others' labels until resolved (blind double annotation)
        out.append({"id": d.id, "language": d.language, "source": d.source, "status": d.status,
                    "annotations": n, "my_label": mine, "final_label": d.final_label,
                    "masked_text": decrypt(d.masked_text_enc)})
    return out


class DatasetAddIn(BaseModel):
    masked_text: str = Field(min_length=5, max_length=8000)
    language: Literal["kk", "ru", "en", "mixed", "unknown"]
    source: Literal["public_advisory", "synthetic", "report", "feedback"]
    provenance_note: str = Field(min_length=5, max_length=300)


@router.post("/dataset", status_code=201)
def add_sample(body: DatasetAddIn, user: perm("dataset:manage"), request: Request, db: DB):
    from ..detection.pii import mask
    d = DatasetSample(masked_text_enc=encrypt(mask(body.masked_text)[0]), language=body.language,
                      source=body.source, provenance_note=body.provenance_note)
    db.add(d)
    db.flush()
    audit(db, user, "admin.dataset_add", "dataset", d.id, request=request)
    return {"id": d.id}


class AnnotateIn(BaseModel):
    label: Literal["scam", "legit", "unclear"]
    category: str | None = Field(default=None, max_length=40)


@router.post("/dataset/{sample_id}/annotate")
def annotate(sample_id: str, body: AnnotateIn, user: perm("dataset:annotate"), request: Request, db: DB):
    d = db.get(DatasetSample, sample_id)
    if d is None:
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    if d.status in ("accepted", "rejected"):
        raise bad_request("sample_closed", status.HTTP_409_CONFLICT)
    if db.scalar(select(DatasetAnnotation.id).where(DatasetAnnotation.sample_id == d.id,
                                                    DatasetAnnotation.annotator_id == user.id)):
        raise bad_request("already_annotated", status.HTTP_409_CONFLICT)
    db.add(DatasetAnnotation(sample_id=d.id, annotator_id=user.id, label=body.label, category=body.category))
    db.flush()
    anns = list(db.scalars(select(DatasetAnnotation).where(DatasetAnnotation.sample_id == d.id)))
    if len(anns) == 1:
        d.status = "needs_second"
    elif len(anns) >= 2:
        labels = {a.label for a in anns[:2]}
        if len(labels) == 1 and "unclear" not in labels:
            d.status, d.final_label = "accepted", anns[0].label
            cats = {a.category for a in anns[:2]}
            d.final_category = anns[0].category if len(cats) == 1 else None
        else:
            d.status = "disputed"
    audit(db, user, "admin.dataset_annotate", "dataset", d.id, request=request)
    return {"id": d.id, "status": d.status}


class ResolveIn(BaseModel):
    final_label: Literal["scam", "legit"] | None
    final_category: str | None = Field(default=None, max_length=40)
    reject: bool = False


@router.post("/dataset/{sample_id}/resolve")
def resolve(sample_id: str, body: ResolveIn, user: perm("dataset:manage"), request: Request, db: DB):
    d = db.get(DatasetSample, sample_id)
    if d is None:
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    if body.reject:
        d.status = "rejected"
    else:
        if body.final_label is None:
            raise bad_request("final_label_required", status.HTTP_422_UNPROCESSABLE_CONTENT)
        d.status, d.final_label, d.final_category = "accepted", body.final_label, body.final_category
    audit(db, user, "admin.dataset_resolve", "dataset", d.id, details={"status": d.status}, request=request)
    return {"id": d.id, "status": d.status}


def cohen_kappa(pairs: list[tuple[str, str]]) -> float | None:
    if not pairs:
        return None
    labels = sorted({x for p in pairs for x in p})
    n = len(pairs)
    po = sum(a == b for a, b in pairs) / n
    pe = sum((sum(a == lab for a, _ in pairs) / n) * (sum(b == lab for _, b in pairs) / n) for lab in labels)
    return round((po - pe) / (1 - pe), 4) if pe < 1 else 1.0


@router.get("/dataset/agreement")
def agreement(user: perm("dataset:annotate"), db: DB):
    by_sample: dict[str, list[str]] = {}
    for a in db.scalars(select(DatasetAnnotation).order_by(DatasetAnnotation.created_at)):
        by_sample.setdefault(a.sample_id, []).append(a.label)
    pairs = [(v[0], v[1]) for v in by_sample.values() if len(v) >= 2]
    st = dict(db.execute(select(DatasetSample.status, func.count()).group_by(DatasetSample.status)).all())
    return {"pairs": len(pairs), "cohen_kappa": cohen_kappa(pairs),
            "raw_agreement": round(sum(a == b for a, b in pairs) / len(pairs), 4) if pairs else None,
            "status_counts": st}


@router.get("/dataset/export")
def export_dataset(user: perm("dataset:manage"), request: Request, db: DB):
    rows = db.scalars(select(DatasetSample).where(DatasetSample.status == "accepted"))
    audit(db, user, "admin.dataset_export", "dataset", None, request=request)
    return [{"id": d.id, "text": decrypt(d.masked_text_enc), "label": d.final_label, "category": d.final_category,
             "language": d.language, "source": d.source} for d in rows]


# --------------------------------------------------------------------------- language quality
@router.get("/language-quality")
def language_quality(user: perm("analytics:view"), db: DB, days: int = 30):
    since = utcnow() - dt.timedelta(days=min(days, 180))
    an = dict(db.execute(select(Analysis.language, func.count()).where(Analysis.created_at >= since)
                         .group_by(Analysis.language)).all())
    fb = db.execute(select(Analysis.language, AnalysisFeedback.label, func.count())
                    .join(Analysis, Analysis.id == AnalysisFeedback.analysis_id)
                    .where(AnalysisFeedback.created_at >= since)
                    .group_by(Analysis.language, AnalysisFeedback.label)).all()
    per_lang: dict[str, dict] = {lang: {"analyses": n, "feedback": {}} for lang, n in an.items()}
    for lang, label, n in fb:
        per_lang.setdefault(lang, {"analyses": 0, "feedback": {}})["feedback"][label] = n
    review = Counter()
    for c in db.scalars(select(ContentItem)):
        for lang, st in (c.translation_review or {}).items():
            review[f"{lang}:{st}"] += 1
    return {"window_days": days, "languages": per_lang, "content_translation_review": dict(review)}


# --------------------------------------------------------------------------- audit & security
@router.get("/audit")
def audit_log(user: perm("audit:view"), db: DB, action: str | None = None, limit: int = 100):
    s = select(AuditLog).order_by(AuditLog.created_at.desc()).limit(min(limit, 500))
    if action:
        s = s.where(AuditLog.action == action)
    return [{"id": a.id, "actor_id": a.actor_id, "action": a.action, "target_type": a.target_type,
             "target_id": a.target_id, "details": a.details, "created_at": a.created_at.isoformat()}
            for a in db.scalars(s)]


@router.get("/security")
def security_events(user: perm("security:view"), db: DB, kind: str | None = None, limit: int = 100):
    s = select(SecurityEvent).order_by(SecurityEvent.created_at.desc()).limit(min(limit, 500))
    if kind:
        s = s.where(SecurityEvent.kind == kind)
    since = utcnow() - dt.timedelta(days=7)
    counts = dict(db.execute(select(SecurityEvent.kind, func.count()).where(SecurityEvent.created_at >= since)
                             .group_by(SecurityEvent.kind)).all())
    return {"counts_7d": counts,
            "events": [{"id": e.id, "kind": e.kind, "severity": e.severity, "user_id": e.user_id,
                        "details": e.details, "created_at": e.created_at.isoformat()} for e in db.scalars(s)]}
