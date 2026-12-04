"""SQLAlchemy ORM models.

Privacy rule: no table stores raw analysed content. `AnalysisHistory.excerpt_enc`,
`Report.masked_text_enc` and `AnalysisFeedback.masked_text_enc` hold PII-masked text,
encrypted with the application data key, and only when the user opted in.
"""
from __future__ import annotations

import datetime as dt
import uuid

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    String,
    Text,
    UniqueConstraint,
    Index,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from .db import Base


def _uuid() -> str:
    return uuid.uuid4().hex


def utcnow() -> dt.datetime:
    return dt.datetime.now(dt.UTC).replace(tzinfo=None)


ROLES = ("user", "moderator", "content_editor", "analyst", "admin")


class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    email: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    display_name: Mapped[str] = mapped_column(String(60))
    role: Mapped[str] = mapped_column(String(20), default="user")
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)
    last_login_at: Mapped[dt.datetime | None] = mapped_column(DateTime, nullable=True)

    preferences: Mapped["UserPreferences"] = relationship(
        back_populates="user", uselist=False, cascade="all, delete-orphan"
    )


class UserPreferences(Base):
    __tablename__ = "user_preferences"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    language: Mapped[str] = mapped_column(String(5), default="ru")
    history_enabled: Mapped[bool] = mapped_column(Boolean, default=False)
    history_retention_days: Mapped[int] = mapped_column(Integer, default=30)
    leaderboard_opt_in: Mapped[bool] = mapped_column(Boolean, default=False)
    leaderboard_alias: Mapped[str | None] = mapped_column(String(40), nullable=True)
    share_progress_with_family: Mapped[bool] = mapped_column(Boolean, default=False)
    notifications_learning: Mapped[bool] = mapped_column(Boolean, default=True)
    notifications_threats: Mapped[bool] = mapped_column(Boolean, default=True)
    age_group: Mapped[str] = mapped_column(String(10), default="adult")  # teen|adult|senior
    daily_goal_minutes: Mapped[int] = mapped_column(Integer, default=5)

    user: Mapped[User] = relationship(back_populates="preferences")


class SessionToken(Base):
    __tablename__ = "sessions"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    token_hash: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    csrf_token: Mapped[str] = mapped_column(String(64))
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)
    last_seen_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)
    expires_at: Mapped[dt.datetime] = mapped_column(DateTime)
    user_agent: Mapped[str | None] = mapped_column(String(200), nullable=True)
    revoked: Mapped[bool] = mapped_column(Boolean, default=False)


# --------------------------------------------------------------------------- analysis
class Analysis(Base):
    """Content-free analysis record used for quality monitoring (short retention)."""

    __tablename__ = "analyses"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    user_id: Mapped[str | None] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )
    input_type: Mapped[str] = mapped_column(String(16))  # text|image|url|qr
    channel: Mapped[str] = mapped_column(String(16), default="other")
    language: Mapped[str] = mapped_column(String(10))
    verdict: Mapped[str] = mapped_column(String(32), index=True)
    category: Mapped[str | None] = mapped_column(String(40), nullable=True)
    risk_index: Mapped[int] = mapped_column(Integer)
    ml_score: Mapped[float | None] = mapped_column(Float, nullable=True)
    signal_ids: Mapped[list] = mapped_column(JSON, default=list)
    disagreement: Mapped[bool] = mapped_column(Boolean, default=False)
    injection_detected: Mapped[bool] = mapped_column(Boolean, default=False)
    model_version: Mapped[str] = mapped_column(String(40))
    latency_ms: Mapped[int] = mapped_column(Integer)
    content_hash: Mapped[str] = mapped_column(String(64), index=True)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow, index=True)


class AnalysisHistory(Base):
    """Opt-in per-user history entry; excerpt is masked and encrypted."""

    __tablename__ = "analysis_history"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    analysis_id: Mapped[str] = mapped_column(ForeignKey("analyses.id", ondelete="CASCADE"))
    excerpt_enc: Mapped[str] = mapped_column(Text)
    result_summary: Mapped[dict] = mapped_column(JSON)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)
    expires_at: Mapped[dt.datetime] = mapped_column(DateTime, index=True)


class AnalysisFeedback(Base):
    __tablename__ = "analysis_feedback"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    analysis_id: Mapped[str] = mapped_column(ForeignKey("analyses.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    label: Mapped[str] = mapped_column(String(20))  # correct|false_positive|false_negative|unsure
    comment: Mapped[str | None] = mapped_column(String(500), nullable=True)
    masked_text_enc: Mapped[str | None] = mapped_column(Text, nullable=True)
    review_status: Mapped[str] = mapped_column(String(20), default="open")  # open|reviewed|added_to_dataset
    reviewer_note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)


# --------------------------------------------------------------------------- reports & intel
class ReportCluster(Base):
    __tablename__ = "report_clusters"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    category: Mapped[str | None] = mapped_column(String(40), nullable=True)
    size: Mapped[int] = mapped_column(Integer, default=1)
    first_seen: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)
    last_seen: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)
    shingles: Mapped[list] = mapped_column(JSON, default=list)  # hashed shingles of representative


class Report(Base):
    __tablename__ = "reports"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    user_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    channel: Mapped[str] = mapped_column(String(16))
    masked_text_enc: Mapped[str] = mapped_column(Text)
    language: Mapped[str] = mapped_column(String(10))
    auto_verdict: Mapped[str] = mapped_column(String(32))
    auto_category: Mapped[str | None] = mapped_column(String(40), nullable=True)
    content_hash: Mapped[str] = mapped_column(String(64), index=True)
    cluster_id: Mapped[str | None] = mapped_column(ForeignKey("report_clusters.id"), nullable=True)
    is_duplicate: Mapped[bool] = mapped_column(Boolean, default=False)
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True)
    # pending|verified|rejected|needs_info
    moderator_id: Mapped[str | None] = mapped_column(ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    moderator_note: Mapped[str | None] = mapped_column(String(500), nullable=True)
    confidence: Mapped[str] = mapped_column(String(10), default="low")  # low|medium|high
    consent_version: Mapped[str] = mapped_column(String(20))
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow, index=True)
    reviewed_at: Mapped[dt.datetime | None] = mapped_column(DateTime, nullable=True)


class ThreatRecord(Base):
    __tablename__ = "threat_records"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)  # e.g. KZ-2026-0001
    category: Mapped[str] = mapped_column(String(40), index=True)
    title: Mapped[dict] = mapped_column(JSON)  # {"en":..,"ru":..,"kk":..}
    description: Mapped[dict] = mapped_column(JSON)
    languages: Mapped[list] = mapped_column(JSON, default=list)
    channels: Mapped[list] = mapped_column(JSON, default=list)
    first_seen: Mapped[dt.date | None] = mapped_column(Date, nullable=True)
    last_confirmed: Mapped[dt.date | None] = mapped_column(Date, nullable=True)
    sources: Mapped[list] = mapped_column(JSON, default=list)  # [{title,url,publisher,retrieved}]
    evidence: Mapped[str | None] = mapped_column(Text, nullable=True)
    indicators: Mapped[dict] = mapped_column(JSON, default=dict)  # {keywords:[], domains:[]}
    recommended_actions: Mapped[dict] = mapped_column(JSON, default=dict)
    verification_status: Mapped[str] = mapped_column(String(24), default="draft")
    # draft|source_cited|verified|retired
    is_public: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)
    updated_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)
    updated_by: Mapped[str | None] = mapped_column(String(32), nullable=True)


class OfficialContact(Base):
    __tablename__ = "official_contacts"
    id: Mapped[str] = mapped_column(String(40), primary_key=True)
    organization: Mapped[dict] = mapped_column(JSON)
    kind: Mapped[str] = mapped_column(String(16))  # phone|url|email|instruction
    value: Mapped[str] = mapped_column(String(200))
    purpose: Mapped[dict] = mapped_column(JSON)
    categories: Mapped[list] = mapped_column(JSON, default=list)
    source_url: Mapped[str] = mapped_column(String(500))
    source_title: Mapped[str] = mapped_column(String(300))
    verified_on: Mapped[dt.date] = mapped_column(Date)
    verification_status: Mapped[str] = mapped_column(String(24), default="source_cited")
    next_review_due: Mapped[dt.date] = mapped_column(Date)
    is_active: Mapped[bool] = mapped_column(Boolean, default=True)


class OfficialDomain(Base):
    __tablename__ = "official_domains"
    domain: Mapped[str] = mapped_column(String(253), primary_key=True)
    organization: Mapped[str] = mapped_column(String(120))
    brand_tokens: Mapped[list] = mapped_column(JSON, default=list)
    source_url: Mapped[str] = mapped_column(String(500))
    verified_on: Mapped[dt.date] = mapped_column(Date)


class MaliciousIndicator(Base):
    """Moderator-verified malicious indicators (domains). Empty until reviewed entries exist."""

    __tablename__ = "malicious_indicators"
    value: Mapped[str] = mapped_column(String(253), primary_key=True)
    kind: Mapped[str] = mapped_column(String(10), default="domain")
    threat_id: Mapped[str | None] = mapped_column(ForeignKey("threat_records.id"), nullable=True)
    source: Mapped[str] = mapped_column(String(500))
    added_by: Mapped[str] = mapped_column(String(32))
    added_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)


# --------------------------------------------------------------------------- content & learning
class ContentItem(Base):
    __tablename__ = "content_items"
    __table_args__ = (UniqueConstraint("kind", "key", name="uq_content_kind_key"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    kind: Mapped[str] = mapped_column(String(20), index=True)  # lesson|diagnostic|scenario
    key: Mapped[str] = mapped_column(String(80))
    competency: Mapped[str | None] = mapped_column(String(40), nullable=True, index=True)
    difficulty: Mapped[int] = mapped_column(Integer, default=1)
    data: Mapped[dict] = mapped_column(JSON)
    translation_review: Mapped[dict] = mapped_column(JSON, default=dict)  # {"kk":"pending_native_review"}
    published: Mapped[bool] = mapped_column(Boolean, default=True)
    version: Mapped[int] = mapped_column(Integer, default=1)
    updated_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)
    updated_by: Mapped[str | None] = mapped_column(String(32), nullable=True)


class CompetencyState(Base):
    __tablename__ = "competency_states"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    competency: Mapped[str] = mapped_column(String(40), primary_key=True)
    p_known: Mapped[float] = mapped_column(Float, default=0.2)
    attempts: Mapped[int] = mapped_column(Integer, default=0)
    correct: Mapped[int] = mapped_column(Integer, default=0)
    consecutive_failures: Mapped[int] = mapped_column(Integer, default=0)
    transfer_correct: Mapped[int] = mapped_column(Integer, default=0)
    mastered: Mapped[bool] = mapped_column(Boolean, default=False)
    mastered_at: Mapped[dt.datetime | None] = mapped_column(DateTime, nullable=True)
    review_interval_days: Mapped[float] = mapped_column(Float, default=1.0)
    ease: Mapped[float] = mapped_column(Float, default=2.3)
    next_review_at: Mapped[dt.datetime | None] = mapped_column(DateTime, nullable=True)
    last_practiced_at: Mapped[dt.datetime | None] = mapped_column(DateTime, nullable=True)
    mistake_tags: Mapped[dict] = mapped_column(JSON, default=dict)


class LearningAttempt(Base):
    __tablename__ = "learning_attempts"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    context: Mapped[str] = mapped_column(String(20))  # diagnostic|lesson|transfer|review|simulator|assessment
    item_key: Mapped[str] = mapped_column(String(120))
    competency: Mapped[str] = mapped_column(String(40))
    correct: Mapped[bool] = mapped_column(Boolean)
    chosen: Mapped[str | None] = mapped_column(String(80), nullable=True)
    response_ms: Mapped[int | None] = mapped_column(Integer, nullable=True)
    p_known_before: Mapped[float] = mapped_column(Float)
    p_known_after: Mapped[float] = mapped_column(Float)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow, index=True)


class LessonCompletion(Base):
    __tablename__ = "lesson_completions"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    lesson_key: Mapped[str] = mapped_column(String(80))
    decision_correct: Mapped[bool] = mapped_column(Boolean)
    transfer_correct: Mapped[bool] = mapped_column(Boolean)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)


# --------------------------------------------------------------------------- gamification
class XPEvent(Base):
    __tablename__ = "xp_events"
    __table_args__ = (Index("ix_xp_user_created", "user_id", "created_at"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    amount: Mapped[int] = mapped_column(Integer)
    reason: Mapped[str] = mapped_column(String(40))
    ref: Mapped[str | None] = mapped_column(String(120), nullable=True)
    season: Mapped[str] = mapped_column(String(10), index=True)
    week: Mapped[str] = mapped_column(String(10), index=True)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)


class Streak(Base):
    __tablename__ = "streaks"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    current: Mapped[int] = mapped_column(Integer, default=0)
    longest: Mapped[int] = mapped_column(Integer, default=0)
    last_active_date: Mapped[dt.date | None] = mapped_column(Date, nullable=True)
    freezes: Mapped[int] = mapped_column(Integer, default=0)
    freezes_used: Mapped[int] = mapped_column(Integer, default=0)


class BadgeAward(Base):
    __tablename__ = "badge_awards"
    __table_args__ = (UniqueConstraint("user_id", "badge", name="uq_badge_user"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    badge: Mapped[str] = mapped_column(String(40))
    awarded_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)


class QuestClaim(Base):
    __tablename__ = "quest_claims"
    __table_args__ = (UniqueConstraint("user_id", "quest_key", "period", name="uq_quest_claim"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    quest_key: Mapped[str] = mapped_column(String(60))
    period: Mapped[str] = mapped_column(String(12))  # 2026-12-04 or 2026-W49
    claimed_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)


class SimulatorAttempt(Base):
    __tablename__ = "simulator_attempts"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    scenario_key: Mapped[str] = mapped_column(String(80))
    mode: Mapped[str] = mapped_column(String(30))
    score: Mapped[float] = mapped_column(Float)
    passed: Mapped[bool] = mapped_column(Boolean)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)


# --------------------------------------------------------------------------- family
class FamilyGroup(Base):
    __tablename__ = "family_groups"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    name: Mapped[str] = mapped_column(String(60))
    owner_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    invite_code: Mapped[str] = mapped_column(String(12), unique=True, index=True)
    invite_expires_at: Mapped[dt.datetime] = mapped_column(DateTime)
    weekly_goal_lessons: Mapped[int] = mapped_column(Integer, default=5)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)


class FamilyMember(Base):
    __tablename__ = "family_members"
    group_id: Mapped[str] = mapped_column(ForeignKey("family_groups.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    role: Mapped[str] = mapped_column(String(12), default="member")  # guardian|member
    joined_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)


# --------------------------------------------------------------------------- notifications
class Notification(Base):
    __tablename__ = "notifications"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    kind: Mapped[str] = mapped_column(String(20))  # threat_alert|learning|achievement|family
    title: Mapped[str] = mapped_column(String(160))
    body: Mapped[str] = mapped_column(String(500))
    link: Mapped[str | None] = mapped_column(String(200), nullable=True)
    read: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)


# --------------------------------------------------------------------------- dataset
class DatasetSample(Base):
    __tablename__ = "dataset_samples"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    masked_text_enc: Mapped[str] = mapped_column(Text)
    language: Mapped[str] = mapped_column(String(10))
    source: Mapped[str] = mapped_column(String(40))  # feedback|report|public_advisory|synthetic
    provenance_note: Mapped[str | None] = mapped_column(String(300), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="needs_annotation")
    # needs_annotation|needs_second|disputed|accepted|rejected
    final_label: Mapped[str | None] = mapped_column(String(20), nullable=True)
    final_category: Mapped[str | None] = mapped_column(String(40), nullable=True)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)


class DatasetAnnotation(Base):
    __tablename__ = "dataset_annotations"
    __table_args__ = (UniqueConstraint("sample_id", "annotator_id", name="uq_annotation"),)
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    sample_id: Mapped[str] = mapped_column(ForeignKey("dataset_samples.id", ondelete="CASCADE"), index=True)
    annotator_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    label: Mapped[str] = mapped_column(String(20))  # scam|legit|unclear
    category: Mapped[str | None] = mapped_column(String(40), nullable=True)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow)


# --------------------------------------------------------------------------- audit & security
class AuditLog(Base):
    __tablename__ = "audit_logs"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    actor_id: Mapped[str | None] = mapped_column(String(32), nullable=True, index=True)
    action: Mapped[str] = mapped_column(String(60), index=True)
    target_type: Mapped[str | None] = mapped_column(String(40), nullable=True)
    target_id: Mapped[str | None] = mapped_column(String(80), nullable=True)
    details: Mapped[dict] = mapped_column(JSON, default=dict)
    ip_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow, index=True)


class SecurityEvent(Base):
    __tablename__ = "security_events"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=_uuid)
    kind: Mapped[str] = mapped_column(String(40), index=True)
    # login_failed|rate_limited|csrf_failed|prompt_injection|ssrf_blocked|role_changed|account_locked
    severity: Mapped[str] = mapped_column(String(10), default="info")
    user_id: Mapped[str | None] = mapped_column(String(32), nullable=True)
    ip_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)
    details: Mapped[dict] = mapped_column(JSON, default=dict)
    created_at: Mapped[dt.datetime] = mapped_column(DateTime, default=utcnow, index=True)
