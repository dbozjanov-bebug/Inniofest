"""Profile, preferences, privacy controls, history, data export and account deletion."""
from __future__ import annotations

import datetime as dt
from typing import Literal

from fastapi import APIRouter, Request, Response, status
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, select

from ..models import (
    AnalysisFeedback,
    AnalysisHistory,
    BadgeAward,
    CompetencyState,
    FamilyMember,
    LessonCompletion,
    Notification,
    Report,
    SimulatorAttempt,
    Streak,
    User,
    XPEvent,
    utcnow,
)
from ..security import CurrentUser, audit, clear_session_cookies, decrypt, verify_password
from .common import DB, bad_request

router = APIRouter(prefix="/me", tags=["me"])


class PrefsIn(BaseModel):
    language: Literal["en", "ru", "kk"] | None = None
    history_enabled: bool | None = None
    history_retention_days: Literal[1, 7, 30, 90] | None = None
    leaderboard_opt_in: bool | None = None
    leaderboard_alias: str | None = Field(default=None, min_length=3, max_length=24)
    share_progress_with_family: bool | None = None
    notifications_learning: bool | None = None
    notifications_threats: bool | None = None
    age_group: Literal["teen", "adult", "senior"] | None = None
    daily_goal_minutes: Literal[3, 5, 10, 15] | None = None
    display_name: str | None = Field(default=None, min_length=1, max_length=60)

    @field_validator("leaderboard_alias")
    @classmethod
    def _alias(cls, v):
        if v is None:
            return v
        import re
        if not re.fullmatch(r"[\w\- ]{3,24}", v, flags=re.UNICODE) or "@" in v:
            raise ValueError("alias may contain letters, digits, spaces, - and _ only")
        return v.strip()


def prefs_out(u: User) -> dict:
    p = u.preferences
    return {k: getattr(p, k) for k in (
        "language", "history_enabled", "history_retention_days", "leaderboard_opt_in", "leaderboard_alias",
        "share_progress_with_family", "notifications_learning", "notifications_threats", "age_group",
        "daily_goal_minutes")} | {"display_name": u.display_name}


@router.get("/preferences")
def get_prefs(user: CurrentUser):
    return prefs_out(user)


@router.patch("/preferences")
def patch_prefs(body: PrefsIn, user: CurrentUser, request: Request, db: DB):
    data = body.model_dump(exclude_unset=True)
    if "display_name" in data:
        user.display_name = data.pop("display_name").strip()
    p = user.preferences
    for k, v in data.items():
        setattr(p, k, v)
    if p.leaderboard_opt_in and not p.leaderboard_alias:
        raise bad_request("alias_required_for_leaderboard", status.HTTP_422_UNPROCESSABLE_CONTENT)
    if data.get("history_enabled") is False:
        # turning history off deletes stored history immediately
        db.execute(delete(AnalysisHistory).where(AnalysisHistory.user_id == user.id))
    if "history_retention_days" in data:
        for h in db.scalars(select(AnalysisHistory).where(AnalysisHistory.user_id == user.id)):
            h.expires_at = min(h.expires_at, h.created_at + dt.timedelta(days=p.history_retention_days))
    audit(db, user, "user.preferences", "user", user.id, details={"fields": sorted(data)}, request=request)
    return prefs_out(user)


@router.get("/history")
def history(user: CurrentUser, db: DB, limit: int = 50, offset: int = 0):
    now = utcnow()
    q = (select(AnalysisHistory).where(AnalysisHistory.user_id == user.id, AnalysisHistory.expires_at > now)
         .order_by(AnalysisHistory.created_at.desc()).limit(min(limit, 100)).offset(max(offset, 0)))
    return {"enabled": user.preferences.history_enabled, "retention_days": user.preferences.history_retention_days,
            "items": [{"id": h.id, "analysis_id": h.analysis_id, "excerpt": decrypt(h.excerpt_enc),
                       "summary": h.result_summary, "created_at": h.created_at.isoformat(),
                       "expires_at": h.expires_at.isoformat()} for h in db.scalars(q)]}


@router.delete("/history/{item_id}", status_code=204)
def delete_history_item(item_id: str, user: CurrentUser, db: DB):
    n = db.execute(delete(AnalysisHistory).where(AnalysisHistory.id == item_id, AnalysisHistory.user_id == user.id))
    if not n.rowcount:
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    return Response(status_code=204)


@router.delete("/history", status_code=204)
def clear_history(user: CurrentUser, request: Request, db: DB):
    db.execute(delete(AnalysisHistory).where(AnalysisHistory.user_id == user.id))
    audit(db, user, "user.history_cleared", "user", user.id, request=request)
    return Response(status_code=204)


@router.get("/export")
def export(user: CurrentUser, request: Request, db: DB):
    """Everything QORGAN stores about the user, in machine-readable form."""
    def rows(model, *cols):
        return [{c: (v.isoformat() if isinstance(v, (dt.date, dt.datetime)) else v)
                 for c in cols for v in [getattr(r, c)]}
                for r in db.scalars(select(model).where(model.user_id == user.id))]
    audit(db, user, "user.export", "user", user.id, request=request)
    return {
        "exported_at": utcnow().isoformat(),
        "account": {"id": user.id, "email": user.email, "display_name": user.display_name, "role": user.role,
                    "created_at": user.created_at.isoformat(),
                    "last_login_at": user.last_login_at.isoformat() if user.last_login_at else None},
        "preferences": prefs_out(user),
        "history": [{"excerpt_masked": decrypt(h.excerpt_enc), "summary": h.result_summary,
                     "created_at": h.created_at.isoformat()}
                    for h in db.scalars(select(AnalysisHistory).where(AnalysisHistory.user_id == user.id))],
        "reports": [{"text_masked": decrypt(r.masked_text_enc), "status": r.status, "channel": r.channel,
                     "created_at": r.created_at.isoformat()}
                    for r in db.scalars(select(Report).where(Report.user_id == user.id))],
        "feedback": rows(AnalysisFeedback, "analysis_id", "label", "comment", "created_at"),
        "learning": rows(CompetencyState, "competency", "p_known", "attempts", "correct", "mastered", "next_review_at"),
        "lessons": rows(LessonCompletion, "lesson_key", "decision_correct", "transfer_correct", "created_at"),
        "simulator": rows(SimulatorAttempt, "scenario_key", "mode", "score", "passed", "created_at"),
        "xp": rows(XPEvent, "amount", "reason", "ref", "created_at"),
        "badges": rows(BadgeAward, "badge", "awarded_at"),
        "streak": rows(Streak, "current", "longest", "last_active_date", "freezes"),
        "family_memberships": rows(FamilyMember, "group_id", "role", "joined_at"),
        "notifications": rows(Notification, "kind", "title", "created_at", "read"),
    }


class DeleteIn(BaseModel):
    password: str = Field(min_length=1, max_length=128)
    confirm: Literal["DELETE"]


@router.post("/delete")
def delete_account(body: DeleteIn, user: CurrentUser, request: Request, response: Response, db: DB):
    """Hard-deletes the account and all personal data (cascades). Community reports
    are kept only in masked form and detached from the account (user_id → NULL);
    the audit log keeps the deletion event without personal data."""
    if not verify_password(user.password_hash, body.password):
        raise bad_request("invalid_credentials", status.HTTP_401_UNAUTHORIZED)
    from ..family import leave, my_groups
    for g in my_groups(db, user.id):
        leave(db, user, g.id)
    uid = user.id
    audit(db, None, "user.deleted", "user", uid, request=request)
    db.delete(user)
    db.flush()
    clear_session_cookies(response)
    return {"deleted": True}
