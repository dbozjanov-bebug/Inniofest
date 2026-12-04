"""Academy, simulator, gamification, family and notification endpoints."""
from __future__ import annotations

from typing import Literal

from fastapi import APIRouter, Depends, status
from pydantic import BaseModel, Field
from sqlalchemy import select, update

from .. import family as fam
from .. import gamification as gm
from ..learning import service as ls
from ..learning import simulator as sim
from ..learning.content import competencies, get_item, public_lesson
from ..models import BadgeAward, FamilyGroup, FamilyMember, Notification, Streak
from ..security import CurrentUser, OptionalAuth, rate_limit
from .common import DB, bad_request

router = APIRouter(tags=["academy"])
ANSWER_LIMIT = [Depends(rate_limit("learn", 120, 60))]


def _err(e: ValueError):
    code = str(e)
    http = status.HTTP_404_NOT_FOUND if code.endswith("not_found") else (
        status.HTTP_403_FORBIDDEN if code in ("forbidden", "mastery_locked") else status.HTTP_400_BAD_REQUEST)
    return bad_request(code, http)


# --------------------------------------------------------------------------- academy
@router.get("/academy/competencies")
def get_competencies():
    return competencies()


@router.get("/academy/diagnostic")
def get_diagnostic(db: DB):
    return {"items": ls.diagnostic_items(db)}


class DiagnosticIn(BaseModel):
    answers: dict[str, str] = Field(min_length=1, max_length=64)


@router.post("/academy/diagnostic", dependencies=ANSWER_LIMIT)
def post_diagnostic(body: DiagnosticIn, user: CurrentUser, db: DB):
    try:
        return ls.submit_diagnostic(db, user.id, body.answers)
    except ValueError as e:
        raise _err(e) from None


@router.get("/academy/profile")
def get_profile(user: CurrentUser, db: DB):
    return ls.profile(db, user.id)


@router.get("/academy/path")
def get_path(user: CurrentUser, db: DB):
    return ls.path(db, user.id)


@router.get("/academy/lessons")
def get_lessons(auth: OptionalAuth, db: DB):
    return ls.lesson_catalog(db, auth.user.id if auth.user else None)


@router.get("/academy/lessons/{key}")
def get_lesson(key: str, db: DB):
    it = get_item(db, "lesson", key)
    if it is None:
        raise bad_request("lesson_not_found", status.HTTP_404_NOT_FOUND)
    return public_lesson(it.data)


class AnswerIn(BaseModel):
    part: Literal["decision", "transfer"]
    choice: str = Field(pattern=r"^[a-z]$")
    response_ms: int | None = Field(default=None, ge=0, le=3_600_000)


@router.post("/academy/lessons/{key}/answer", dependencies=ANSWER_LIMIT)
def answer_lesson(key: str, body: AnswerIn, user: CurrentUser, db: DB):
    try:
        return ls.lesson_answer(db, user.id, key, body.part, body.choice, body.response_ms)
    except ValueError as e:
        raise _err(e) from None


@router.get("/academy/reviews")
def get_reviews(user: CurrentUser, db: DB):
    return {"items": ls.due_reviews(db, user.id)}


class ReviewIn(BaseModel):
    review_key: str = Field(max_length=120)
    choice: str = Field(pattern=r"^[a-z]$")
    response_ms: int | None = Field(default=None, ge=0, le=3_600_000)


@router.post("/academy/reviews", dependencies=ANSWER_LIMIT)
def post_review(body: ReviewIn, user: CurrentUser, db: DB):
    try:
        return ls.answer_review(db, user.id, body.review_key, body.choice, body.response_ms)
    except ValueError as e:
        raise _err(e) from None


@router.get("/academy/analytics")
def get_analytics(user: CurrentUser, db: DB):
    return ls.analytics(db, user.id)


# --------------------------------------------------------------------------- simulator
@router.get("/simulator")
def sim_catalog(auth: OptionalAuth, db: DB):
    return sim.catalog(db, auth.user.id if auth.user else None)


@router.get("/simulator/inbox")
def sim_inbox(auth: OptionalAuth, db: DB, mode: Literal["inbox", "advanced_mastery"] = "inbox"):
    try:
        return sim.deal_inbox(db, auth.user.id if auth.user else None, mode)
    except ValueError as e:
        raise _err(e) from None


class InboxGradeIn(BaseModel):
    round: dict
    token: str = Field(min_length=64, max_length=64)
    labels: dict[str, Literal["scam", "legit"]]


@router.post("/simulator/inbox", dependencies=ANSWER_LIMIT)
def sim_inbox_grade(body: InboxGradeIn, auth: OptionalAuth, db: DB):
    try:
        return sim.grade_inbox(db, auth.user.id if auth.user else None, body.round, body.token, body.labels)
    except (ValueError, KeyError, TypeError) as e:
        raise _err(ValueError(str(e) if isinstance(e, ValueError) else "bad_round")) from None


@router.get("/simulator/scenarios/{key}")
def sim_scenario(key: str, db: DB):
    try:
        return sim.get_scenario(db, key)
    except ValueError as e:
        raise _err(e) from None


@router.post("/simulator/scenarios/{key}", dependencies=ANSWER_LIMIT)
def sim_scenario_grade(key: str, body: dict, auth: OptionalAuth, db: DB):
    try:
        return sim.grade_scenario(db, auth.user.id if auth.user else None, key, body)
    except ValueError as e:
        raise _err(e) from None


# --------------------------------------------------------------------------- gamification
@router.get("/progress")
def progress(user: CurrentUser, db: DB):
    xp = gm.total_xp(db, user.id)
    today = gm.local_today()
    st = db.get(Streak, user.id)
    badges = [{"id": b.badge, "name": gm.BADGES.get(b.badge), "awarded_at": b.awarded_at.isoformat()}
              for b in db.scalars(select(BadgeAward).where(BadgeAward.user_id == user.id)
                                  .order_by(BadgeAward.awarded_at))]
    return {"level": gm.level_for_xp(xp),
            "streak": {"current": gm.effective_streak(st, today), "longest": st.longest if st else 0,
                       "freezes": st.freezes if st else 0, "max_freezes": gm.MAX_FREEZES,
                       "last_active_date": st.last_active_date.isoformat() if st and st.last_active_date else None},
            "badges": badges, "badge_catalog": gm.BADGES, "xp_rules": gm.XP_RULES}


@router.get("/quests")
def get_quests(user: CurrentUser, db: DB):
    return gm.quests(db, user.id)


@router.post("/quests/{key}/claim")
def claim(key: str, user: CurrentUser, db: DB):
    try:
        return {"xp": gm.claim_quest(db, user.id, key)}
    except ValueError as e:
        raise _err(e) from None


@router.get("/leaderboard")
def get_leaderboard(user: CurrentUser, db: DB, scope: Literal["weekly", "season"] = "weekly",
                    family_id: str | None = None):
    members = None
    if family_id:
        if db.get(FamilyMember, (family_id, user.id)) is None:
            raise bad_request("not_member", status.HTTP_403_FORBIDDEN)
        members = list(db.scalars(select(FamilyMember.user_id).where(FamilyMember.group_id == family_id)))
    out = gm.leaderboard(db, scope, user.id, member_ids=members)
    out["opted_in"] = bool(user.preferences.leaderboard_opt_in)
    return out


# --------------------------------------------------------------------------- family
class FamilyIn(BaseModel):
    name: str = Field(min_length=1, max_length=60)
    weekly_goal_lessons: int = Field(default=5, ge=1, le=30)


class JoinIn(BaseModel):
    code: str = Field(min_length=6, max_length=12)


@router.get("/family")
def family_list(user: CurrentUser, db: DB):
    return [fam.overview(db, user, g.id) for g in fam.my_groups(db, user.id)]


@router.post("/family", status_code=201)
def family_create(body: FamilyIn, user: CurrentUser, db: DB):
    try:
        g = fam.create_group(db, user, body.name, body.weekly_goal_lessons)
    except ValueError as e:
        raise _err(e) from None
    return fam.overview(db, user, g.id)


@router.post("/family/join", dependencies=[Depends(rate_limit("family_join", 10, 3600))])
def family_join(body: JoinIn, user: CurrentUser, db: DB):
    try:
        g = fam.join(db, user, body.code)
    except ValueError as e:
        raise _err(e) from None
    return fam.overview(db, user, g.id)


@router.post("/family/{group_id}/leave")
def family_leave(group_id: str, user: CurrentUser, db: DB):
    try:
        fam.leave(db, user, group_id)
    except ValueError as e:
        raise _err(e) from None
    return {"ok": True}


@router.post("/family/{group_id}/invite")
def family_rotate(group_id: str, user: CurrentUser, db: DB):
    g = db.get(FamilyGroup, group_id)
    if g is None:
        raise bad_request("not_found", status.HTTP_404_NOT_FOUND)
    try:
        fam.rotate_invite(db, g, user)
    except ValueError as e:
        raise _err(e) from None
    return fam.overview(db, user, g.id)


@router.delete("/family/{group_id}/members/{member_id}")
def family_remove(group_id: str, member_id: str, user: CurrentUser, db: DB):
    try:
        fam.remove_member(db, user, group_id, member_id)
    except ValueError as e:
        raise _err(e) from None
    return {"ok": True}


# --------------------------------------------------------------------------- notifications
@router.get("/notifications")
def notifications(user: CurrentUser, db: DB):
    ls.notify_due_reviews(db, user.id)
    rows = db.scalars(select(Notification).where(Notification.user_id == user.id)
                      .order_by(Notification.created_at.desc()).limit(50))
    return [{"id": n.id, "kind": n.kind, "title": n.title, "body": n.body, "link": n.link, "read": n.read,
             "created_at": n.created_at.isoformat()} for n in rows]


@router.post("/notifications/read")
def notifications_read(user: CurrentUser, db: DB):
    db.execute(update(Notification).where(Notification.user_id == user.id).values(read=True))
    return {"ok": True}
