"""Family Mode: shared learning goals without surveillance.

What a guardian can see about a member is ONLY what the member chose to share
(`share_progress_with_family`), and even then only aggregate learning progress:
lessons completed this week, competencies mastered, current streak. Never scans,
history, messages, reports, contacts or location. Any member can leave at any time.
"""
from __future__ import annotations

import datetime as dt
import secrets

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from . import gamification as gm
from .models import (
    CompetencyState,
    FamilyGroup,
    FamilyMember,
    LessonCompletion,
    Notification,
    Streak,
    User,
    UserPreferences,
    utcnow,
)

MAX_MEMBERS = 8
MAX_GROUPS_PER_USER = 2
INVITE_TTL = dt.timedelta(days=7)
_ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789"  # no 0/O/1/I/L confusion


class FamilyError(ValueError):
    pass


def _code() -> str:
    return "".join(secrets.choice(_ALPHABET) for _ in range(8))


def _membership(db: Session, group_id: str, user_id: str) -> FamilyMember | None:
    return db.get(FamilyMember, (group_id, user_id))


def my_groups(db: Session, user_id: str) -> list[FamilyGroup]:
    return list(db.scalars(select(FamilyGroup).join(FamilyMember, FamilyMember.group_id == FamilyGroup.id)
                           .where(FamilyMember.user_id == user_id)))


def create_group(db: Session, user: User, name: str, weekly_goal: int = 5) -> FamilyGroup:
    if len(my_groups(db, user.id)) >= MAX_GROUPS_PER_USER:
        raise FamilyError("too_many_groups")
    g = FamilyGroup(name=name.strip()[:60], owner_id=user.id, invite_code=_code(),
                    invite_expires_at=utcnow() + INVITE_TTL, weekly_goal_lessons=max(1, min(weekly_goal, 30)))
    db.add(g)
    db.flush()
    db.add(FamilyMember(group_id=g.id, user_id=user.id, role="guardian"))
    db.flush()
    return g


def rotate_invite(db: Session, group: FamilyGroup, user: User) -> FamilyGroup:
    m = _membership(db, group.id, user.id)
    if m is None or m.role != "guardian":
        raise FamilyError("forbidden")
    group.invite_code, group.invite_expires_at = _code(), utcnow() + INVITE_TTL
    return group


def join(db: Session, user: User, code: str) -> FamilyGroup:
    g = db.scalar(select(FamilyGroup).where(FamilyGroup.invite_code == code.strip().upper()))
    if g is None or g.invite_expires_at < utcnow():
        raise FamilyError("invalid_or_expired_code")
    if _membership(db, g.id, user.id):
        return g
    if len(my_groups(db, user.id)) >= MAX_GROUPS_PER_USER:
        raise FamilyError("too_many_groups")
    count = db.scalar(select(func.count()).select_from(FamilyMember).where(FamilyMember.group_id == g.id)) or 0
    if count >= MAX_MEMBERS:
        raise FamilyError("group_full")
    db.add(FamilyMember(group_id=g.id, user_id=user.id, role="member"))
    for gm_ in db.scalars(select(FamilyMember).where(FamilyMember.group_id == g.id, FamilyMember.role == "guardian")):
        db.add(Notification(user_id=gm_.user_id, kind="family", title="New family member",
                            body=f"family_joined:{g.id}", link="/family"))
    db.flush()
    return g


def leave(db: Session, user: User, group_id: str) -> None:
    m = _membership(db, group_id, user.id)
    if m is None:
        raise FamilyError("not_member")
    db.delete(m)
    db.flush()
    remaining = list(db.scalars(select(FamilyMember).where(FamilyMember.group_id == group_id)))
    if not remaining:
        g = db.get(FamilyGroup, group_id)
        if g:
            db.delete(g)
    elif not any(r.role == "guardian" for r in remaining):
        # keep the group manageable: promote the earliest member
        sorted(remaining, key=lambda r: r.joined_at)[0].role = "guardian"
    db.flush()


def remove_member(db: Session, actor: User, group_id: str, member_id: str) -> None:
    a = _membership(db, group_id, actor.id)
    if a is None or a.role != "guardian":
        raise FamilyError("forbidden")
    if member_id == actor.id:
        raise FamilyError("use_leave")
    m = _membership(db, group_id, member_id)
    if m is None:
        raise FamilyError("not_member")
    db.delete(m)
    db.flush()


def overview(db: Session, viewer: User, group_id: str, now: dt.datetime | None = None) -> dict:
    now = now or utcnow()
    if _membership(db, group_id, viewer.id) is None:
        raise FamilyError("not_member")
    g = db.get(FamilyGroup, group_id)
    today = gm.local_today(now)
    monday = today - dt.timedelta(days=today.weekday())
    wstart = dt.datetime.combine(monday, dt.time(0), gm.KZ_TZ).astimezone(dt.UTC).replace(tzinfo=None)
    members = []
    team_lessons = 0
    for m in db.scalars(select(FamilyMember).where(FamilyMember.group_id == group_id)
                        .order_by(FamilyMember.joined_at)):
        u = db.get(User, m.user_id)
        prefs = db.get(UserPreferences, m.user_id)
        shares = bool(prefs and prefs.share_progress_with_family) or m.user_id == viewer.id
        entry = {"user_id": m.user_id, "display_name": u.display_name if u else "—", "role": m.role,
                 "is_me": m.user_id == viewer.id, "shares_progress": shares}
        lessons = db.scalar(select(func.count()).select_from(LessonCompletion).where(
            LessonCompletion.user_id == m.user_id, LessonCompletion.created_at >= wstart)) or 0
        if shares:
            entry["progress"] = {
                "lessons_this_week": lessons,
                "mastered": db.scalar(select(func.count()).select_from(CompetencyState).where(
                    CompetencyState.user_id == m.user_id, CompetencyState.mastered.is_(True))) or 0,
                "streak": gm.effective_streak(db.get(Streak, m.user_id), today),
            }
            # Only sharing members count toward the team total: including others would let a
            # guardian infer a non-sharing member's activity by subtraction.
            team_lessons += lessons
        members.append(entry)
    out = {"id": g.id, "name": g.name, "weekly_goal_lessons": g.weekly_goal_lessons,
           "team_lessons_this_week": team_lessons, "members": members}
    me = _membership(db, group_id, viewer.id)
    if me.role == "guardian":
        out["invite_code"] = g.invite_code
        out["invite_expires_at"] = g.invite_expires_at.isoformat()
    return out
