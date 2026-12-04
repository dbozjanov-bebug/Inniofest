"""Community reports: consent, PII masking, de-duplication, clustering, moderation,
and the k-anonymous Scam Radar.

A report is never published as an accusation. Reports start `pending` with
`confidence=low`; clusters gain `medium` confidence only when several distinct
reporters describe the same scheme; `high` requires a moderator to verify.
Phone numbers, card numbers, IINs etc. are masked before anything is stored.
Only aggregate counts that meet the k-anonymity threshold are shown publicly.
"""
from __future__ import annotations

import datetime as dt
import zlib

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .detection.pii import mask
from .detection.textnorm import normalize
from .models import Report, ReportCluster, ThreatRecord, utcnow
from .security import encrypt

CONSENT_VERSION = "report-consent-v1"
CLUSTER_JACCARD = 0.45
CLUSTER_WINDOW_DAYS = 45
K_ANON = 5
MEDIUM_CONFIDENCE_REPORTERS = 3


def shingles(text: str, n: int = 5, cap: int = 256) -> list[int]:
    t = " ".join(normalize(text).tr.text.split())
    hs = sorted({zlib.crc32(t[i:i + n].encode()) for i in range(max(1, len(t) - n + 1))})
    return hs[:cap]


def jaccard(a: list[int], b: list[int]) -> float:
    sa, sb = set(a), set(b)
    return len(sa & sb) / len(sa | sb) if sa and sb else 0.0


def submit(db: Session, user_id: str | None, text: str, channel: str, analysis: dict) -> Report:
    """Create a report from text the user explicitly chose to share (consent checked by caller)."""
    masked, _ = mask(text)
    h = analysis["content_hash"]
    now = utcnow()
    # same user re-reporting the same content → return the existing report
    if user_id:
        prev = db.scalar(select(Report).where(Report.user_id == user_id, Report.content_hash == h))
        if prev:
            return prev
    dup_of = db.scalar(select(Report).where(Report.content_hash == h, Report.is_duplicate.is_(False)).limit(1))
    sh = shingles(masked)
    cluster = None
    if dup_of and dup_of.cluster_id:
        cluster = db.get(ReportCluster, dup_of.cluster_id)
    else:
        since = now - dt.timedelta(days=CLUSTER_WINDOW_DAYS)
        best, best_j = None, 0.0
        for c in db.scalars(select(ReportCluster).where(ReportCluster.last_seen >= since)):
            if c.category and analysis.get("category") and c.category != analysis["category"]:
                continue
            j = jaccard(sh, c.shingles)
            if j > best_j:
                best, best_j = c, j
        if best is not None and best_j >= CLUSTER_JACCARD:
            cluster = best
    if cluster is None:
        cluster = ReportCluster(category=analysis.get("category"), size=0, first_seen=now, last_seen=now, shingles=sh)
        db.add(cluster)
        db.flush()
    cluster.size += 1
    cluster.last_seen = now
    r = Report(user_id=user_id, channel=channel, masked_text_enc=encrypt(masked), language=analysis["language"]["detected"],
               auto_verdict=analysis["verdict"], auto_category=analysis.get("category"), content_hash=h,
               cluster_id=cluster.id, is_duplicate=dup_of is not None, status="pending", confidence="low",
               consent_version=CONSENT_VERSION, created_at=now)
    db.add(r)
    db.flush()
    reporters = db.scalar(select(func.count(func.distinct(Report.user_id))).where(
        Report.cluster_id == cluster.id, Report.user_id.is_not(None))) or 0
    if reporters >= MEDIUM_CONFIDENCE_REPORTERS:
        for rr in db.scalars(select(Report).where(Report.cluster_id == cluster.id, Report.confidence == "low")):
            rr.confidence = "medium"
    return r


def moderate(db: Session, report: Report, moderator_id: str, status: str, note: str | None) -> Report:
    if status not in ("verified", "rejected", "needs_info", "pending"):
        raise ValueError("bad_status")
    report.status = status
    report.moderator_id = moderator_id
    report.moderator_note = (note or "")[:500] or None
    report.reviewed_at = utcnow()
    report.confidence = "high" if status == "verified" else ("low" if status == "rejected" else report.confidence)
    return report


def promote_cluster(db: Session, cluster: ReportCluster, actor_id: str, title: dict, description: dict) -> ThreatRecord:
    """Create a DRAFT threat record from a cluster. Drafts are never public:
    an analyst must add sources and set status to source_cited/verified first."""
    year = utcnow().year
    n = db.scalar(select(func.count()).select_from(ThreatRecord).where(ThreatRecord.id.like(f"KZ-{year}-%"))) or 0
    tid = f"KZ-{year}-{n + 1:04d}"
    while db.get(ThreatRecord, tid):
        n += 1
        tid = f"KZ-{year}-{n + 1:04d}"
    t = ThreatRecord(id=tid, category=cluster.category or "other", title=title, description=description,
                     sources=[], indicators={}, recommended_actions={}, verification_status="draft",
                     is_public=False, evidence=f"report_cluster:{cluster.id} size={cluster.size}", updated_by=actor_id,
                     created_at=utcnow(), updated_at=utcnow())
    db.add(t)
    db.flush()
    return t


def radar(db: Session, now: dt.datetime | None = None, weeks: int = 8) -> dict:
    """Public aggregate view. Counts come only from moderator-verified reports, and
    any cell with fewer than K_ANON reports is suppressed (shown as null)."""
    now = now or utcnow()
    since = now - dt.timedelta(weeks=weeks)
    rows = db.execute(select(Report.auto_category, Report.created_at).where(
        Report.status == "verified", Report.created_at >= since, Report.is_duplicate.is_(False))).all()
    totals: dict[str, int] = {}
    weekly: dict[str, dict[str, int]] = {}
    for cat, ts in rows:
        cat = cat or "other"
        totals[cat] = totals.get(cat, 0) + 1
        y, w, _ = ts.isocalendar()
        wk = f"{y}-W{w:02d}"
        weekly.setdefault(cat, {})
        weekly[cat][wk] = weekly[cat].get(wk, 0) + 1
    week_keys = []
    for i in range(weeks - 1, -1, -1):
        y, w, _ = (now - dt.timedelta(weeks=i)).isocalendar()
        week_keys.append(f"{y}-W{w:02d}")
    cats = []
    for cat, total in sorted(totals.items(), key=lambda x: -x[1]):
        if total < K_ANON:
            continue
        series = [weekly[cat].get(k, 0) for k in week_keys]
        cats.append({"category": cat, "total": total,
                     "weekly": [v if v >= K_ANON else None for v in series]})
    threats = db.scalars(select(ThreatRecord).where(
        ThreatRecord.is_public.is_(True), ThreatRecord.verification_status.in_(["source_cited", "verified"]))
        .order_by(ThreatRecord.last_confirmed.desc().nulls_last())).all()
    suppressed = sum(1 for t in totals.values() if t < K_ANON)
    return {"window_weeks": weeks, "weeks": week_keys, "k_anonymity": K_ANON, "categories": cats,
            "suppressed_categories": suppressed, "verified_reports_total": sum(totals.values()),
            "threat_records": [t.id for t in threats], "generated_at": now.isoformat()}
