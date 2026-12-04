"""XP, levels, streaks (with freezes), badges, daily quests, weekly/seasonal
challenges and opt-in leaderboards.

Policy: XP is awarded only for meaningful learning events, never for scanning
messages or submitting reports (rewarding those would incentivise spam and
fake reports). Every award is idempotent on (user, reason, ref).
"""
from __future__ import annotations

import datetime as dt
import hashlib

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .models import (
    BadgeAward,
    CompetencyState,
    LearningAttempt,
    LessonCompletion,
    Notification,
    QuestClaim,
    SimulatorAttempt,
    Streak,
    User,
    UserPreferences,
    XPEvent,
    utcnow,
)

# Kazakhstan has used a single time zone (UTC+5) since 1 March 2024.
KZ_TZ = dt.timezone(dt.timedelta(hours=5))

XP_RULES: dict[str, int] = {
    "diagnostic_complete": 30,
    "lesson_complete": 20,
    "competency_mastered": 50,
    "review_correct": 10,
    "simulator_new_pass": 15,
    "mistake_corrected": 5,
    "daily_quest": 10,
    "weekly_challenge": 40,
}
FREEZE_EVERY_DAYS = 7
MAX_FREEZES = 2


def local_today(now: dt.datetime | None = None) -> dt.date:
    now = now or utcnow()
    return now.replace(tzinfo=dt.UTC).astimezone(KZ_TZ).date()


def week_key(d: dt.date) -> str:
    y, w, _ = d.isocalendar()
    return f"{y}-W{w:02d}"


def season_key(d: dt.date) -> str:
    return f"{d.year}-Q{(d.month - 1) // 3 + 1}"


def xp_for_level(level: int) -> int:
    """Cumulative XP needed to reach `level` (level 1 = 0, 2 = 100, 3 = 250, 4 = 450 …)."""
    return 25 * (level - 1) * (level + 2)


def level_for_xp(xp: int) -> dict:
    level = 1
    while xp >= xp_for_level(level + 1):
        level += 1
    lo, hi = xp_for_level(level), xp_for_level(level + 1)
    return {"level": level, "xp": xp, "level_floor": lo, "next_level_at": hi,
            "progress": round((xp - lo) / (hi - lo), 3)}


def award_xp(db: Session, user_id: str, reason: str, ref: str | None, now: dt.datetime | None = None) -> int:
    """Award XP once per (user, reason, ref). Returns the amount actually awarded."""
    if reason not in XP_RULES:
        raise ValueError(f"no XP rule for {reason!r}")
    exists = db.scalar(select(XPEvent.id).where(XPEvent.user_id == user_id, XPEvent.reason == reason,
                                                XPEvent.ref == ref))
    if exists:
        return 0
    now = now or utcnow()
    today = local_today(now)
    amount = XP_RULES[reason]
    db.add(XPEvent(user_id=user_id, amount=amount, reason=reason, ref=ref,
                   season=season_key(today), week=week_key(today), created_at=now))
    db.flush()
    return amount


def total_xp(db: Session, user_id: str) -> int:
    return int(db.scalar(select(func.coalesce(func.sum(XPEvent.amount), 0)).where(XPEvent.user_id == user_id)) or 0)


# --------------------------------------------------------------------------- streaks
def _streak(db: Session, user_id: str) -> Streak:
    st = db.get(Streak, user_id)
    if st is None:
        st = Streak(user_id=user_id, current=0, longest=0, freezes=0, freezes_used=0)
        db.add(st)
        db.flush()
    return st


def apply_activity(current: int, longest: int, last: dt.date | None, freezes: int, today: dt.date) -> tuple[int, int, int, int]:
    """Pure streak transition. Returns (current, longest, freezes, freezes_consumed).

    A missed day is bridged by a freeze if enough are available; freezes are
    earned every 7 consecutive days, up to 2 banked.
    """
    used = 0
    if last == today:
        return current, longest, freezes, 0
    if last is None:
        current = 1
    else:
        gap = (today - last).days - 1  # missed days
        if gap < 0:  # clock went backwards: ignore
            return current, longest, freezes, 0
        if gap == 0:
            current += 1
        elif gap <= freezes:
            freezes -= gap
            used = gap
            current += 1
        else:
            current = 1
    if current % FREEZE_EVERY_DAYS == 0 and freezes < MAX_FREEZES:
        freezes += 1
    return current, max(longest, current), freezes, used


def effective_streak(st: Streak | None, today: dt.date) -> int:
    """Streak as displayed: it is broken if more days were missed than freezes cover."""
    if st is None or st.last_active_date is None:
        return 0
    gap = (today - st.last_active_date).days - 1
    return st.current if gap <= st.freezes else 0


def record_learning_day(db: Session, user_id: str, now: dt.datetime | None = None) -> Streak:
    today = local_today(now)
    st = _streak(db, user_id)
    cur, lon, frz, used = apply_activity(st.current, st.longest, st.last_active_date, st.freezes, today)
    st.current, st.longest, st.freezes = cur, lon, frz
    st.freezes_used += used
    st.last_active_date = today
    for days, badge in ((7, "streak_7"), (30, "streak_30"), (100, "streak_100")):
        if cur >= days:
            grant_badge(db, user_id, badge)
    return st


# --------------------------------------------------------------------------- badges
BADGES: dict[str, dict] = {
    "diagnostic_done": {"en": "Baseline set", "ru": "Отправная точка", "kk": "Бастапқы деңгей"},
    "first_lesson": {"en": "First lesson", "ru": "Первый урок", "kk": "Алғашқы сабақ"},
    "streak_7": {"en": "7-day streak", "ru": "7 дней подряд", "kk": "Қатарынан 7 күн"},
    "streak_30": {"en": "30-day streak", "ru": "30 дней подряд", "kk": "Қатарынан 30 күн"},
    "streak_100": {"en": "100-day streak", "ru": "100 дней подряд", "kk": "Қатарынан 100 күн"},
    "reviewer_10": {"en": "10 reviews recalled", "ru": "10 повторений", "kk": "10 қайталау"},
    "simulator_5": {"en": "5 scenarios passed", "ru": "5 сценариев пройдено", "kk": "5 сценарий өтілді"},
    "inbox_perfect": {"en": "Perfect inbox", "ru": "Идеальный разбор", "kk": "Мінсіз талдау"},
    "red_flag_hunter": {"en": "Red-flag hunter", "ru": "Охотник за признаками", "kk": "Белгі аңшысы"},
    "mastery_challenge": {"en": "Advanced mastery", "ru": "Высший уровень", "kk": "Жоғары шеберлік"},
    "all_mastered": {"en": "All eight competencies", "ru": "Все восемь навыков", "kk": "Барлық сегіз дағды"},
    "season_3_mastered": {"en": "Season: 3 masteries", "ru": "Сезон: 3 навыка", "kk": "Маусым: 3 дағды"},
}
for _c in ("phishing", "social_engineering", "identity_verification", "financial_safety",
           "link_qr_safety", "otp_protection", "app_permissions", "ai_impersonation"):
    BADGES[f"mastery_{_c}"] = {"en": "Competency mastered", "ru": "Навык освоен", "kk": "Дағды меңгерілді"}


def grant_badge(db: Session, user_id: str, badge: str) -> bool:
    if badge not in BADGES:
        raise ValueError(badge)
    if db.scalar(select(BadgeAward.id).where(BadgeAward.user_id == user_id, BadgeAward.badge == badge)):
        return False
    db.add(BadgeAward(user_id=user_id, badge=badge))
    db.add(Notification(user_id=user_id, kind="achievement", title=BADGES[badge]["en"],
                        body=f"badge:{badge}", link="/achievements"))
    db.flush()
    return True


# --------------------------------------------------------------------------- quests
DAILY_QUEST_POOL: dict[str, dict] = {
    "lesson_1": {"target": 1, "title": {"en": "Complete a lesson", "ru": "Пройдите урок", "kk": "Сабақ өтіңіз"}},
    "review_3": {"target": 3, "title": {"en": "Answer 3 review questions", "ru": "Ответьте на 3 вопроса повторения", "kk": "3 қайталау сұрағына жауап беріңіз"}},
    "sim_1": {"target": 1, "title": {"en": "Pass a simulator scenario", "ru": "Пройдите сценарий тренажёра", "kk": "Тренажёр сценарийін өтіңіз"}},
    "correct_5": {"target": 5, "title": {"en": "Give 5 correct answers", "ru": "Дайте 5 верных ответов", "kk": "5 дұрыс жауап беріңіз"}},
    "transfer_1": {"target": 1, "title": {"en": "Solve a transfer task", "ru": "Решите задачу на перенос", "kk": "Тасымалдау тапсырмасын шешіңіз"}},
}
WEEKLY_CHALLENGE = {"key": "weekly_5", "target": 5,
                    "title": {"en": "Finish 5 lessons or simulator scenarios this week",
                              "ru": "Пройдите 5 уроков или сценариев за неделю",
                              "kk": "Осы аптада 5 сабақ не сценарий өтіңіз"}}


def daily_quest_keys(today: dt.date) -> list[str]:
    keys = sorted(DAILY_QUEST_POOL)
    h = int(hashlib.sha256(today.isoformat().encode()).hexdigest(), 16)
    out: list[str] = []
    while len(out) < 3:
        k = keys[h % len(keys)]
        h //= 7
        if k not in out:
            out.append(k)
    return out


def _day_bounds(today: dt.date) -> tuple[dt.datetime, dt.datetime]:
    start = dt.datetime.combine(today, dt.time(0), KZ_TZ).astimezone(dt.UTC).replace(tzinfo=None)
    return start, start + dt.timedelta(days=1)


def _quest_progress(db: Session, user_id: str, key: str, start: dt.datetime, end: dt.datetime) -> int:
    la = LearningAttempt
    win = (la.user_id == user_id, la.created_at >= start, la.created_at < end)
    if key == "lesson_1":
        return db.scalar(select(func.count()).select_from(LessonCompletion).where(
            LessonCompletion.user_id == user_id, LessonCompletion.created_at >= start,
            LessonCompletion.created_at < end)) or 0
    if key == "review_3":
        return db.scalar(select(func.count()).select_from(la).where(*win, la.context == "review")) or 0
    if key == "sim_1":
        return db.scalar(select(func.count()).select_from(SimulatorAttempt).where(
            SimulatorAttempt.user_id == user_id, SimulatorAttempt.passed.is_(True),
            SimulatorAttempt.created_at >= start, SimulatorAttempt.created_at < end)) or 0
    if key == "correct_5":
        return db.scalar(select(func.count()).select_from(la).where(*win, la.correct.is_(True))) or 0
    if key == "transfer_1":
        return db.scalar(select(func.count()).select_from(la).where(*win, la.context == "transfer",
                                                                   la.correct.is_(True))) or 0
    return 0


def quests(db: Session, user_id: str, now: dt.datetime | None = None) -> dict:
    now = now or utcnow()
    today = local_today(now)
    start, end = _day_bounds(today)
    claimed = set(db.scalars(select(QuestClaim.quest_key).where(
        QuestClaim.user_id == user_id, QuestClaim.period.in_([today.isoformat(), week_key(today)]))))
    daily = []
    for k in daily_quest_keys(today):
        q = DAILY_QUEST_POOL[k]
        prog = _quest_progress(db, user_id, k, start, end)
        daily.append({"key": k, "title": q["title"], "target": q["target"], "progress": min(prog, q["target"]),
                      "complete": prog >= q["target"], "claimed": k in claimed, "xp": XP_RULES["daily_quest"]})
    monday = today - dt.timedelta(days=today.weekday())
    wstart, _ = _day_bounds(monday)
    wend = wstart + dt.timedelta(days=7)
    wprog = (db.scalar(select(func.count()).select_from(LessonCompletion).where(
        LessonCompletion.user_id == user_id, LessonCompletion.created_at >= wstart,
        LessonCompletion.created_at < wend)) or 0) + (db.scalar(select(func.count()).select_from(SimulatorAttempt).where(
            SimulatorAttempt.user_id == user_id, SimulatorAttempt.passed.is_(True),
            SimulatorAttempt.created_at >= wstart, SimulatorAttempt.created_at < wend)) or 0)
    weekly = {**WEEKLY_CHALLENGE, "progress": min(wprog, WEEKLY_CHALLENGE["target"]),
              "complete": wprog >= WEEKLY_CHALLENGE["target"], "claimed": WEEKLY_CHALLENGE["key"] in claimed,
              "xp": XP_RULES["weekly_challenge"], "period": week_key(today)}
    season = season_key(today)
    q_start = dt.date(today.year, 3 * ((today.month - 1) // 3) + 1, 1)
    smast = db.scalar(select(func.count()).select_from(CompetencyState).where(
        CompetencyState.user_id == user_id, CompetencyState.mastered.is_(True),
        CompetencyState.mastered_at >= _day_bounds(q_start)[0])) or 0
    seasonal = {"key": "season_3_mastered", "season": season, "target": 3, "progress": min(smast, 3),
                "complete": smast >= 3,
                "title": {"en": "Master 3 competencies this season", "ru": "Освойте 3 навыка за сезон",
                          "kk": "Осы маусымда 3 дағдыны меңгеріңіз"}}
    if smast >= 3:
        grant_badge(db, user_id, "season_3_mastered")
    return {"date": today.isoformat(), "daily": daily, "weekly": weekly, "seasonal": seasonal}


def claim_quest(db: Session, user_id: str, key: str, now: dt.datetime | None = None) -> int:
    """Claim a completed quest. Raises ValueError if unknown/incomplete; returns XP (0 if already claimed)."""
    now = now or utcnow()
    state = quests(db, user_id, now)
    if key == WEEKLY_CHALLENGE["key"]:
        q, period, reason = state["weekly"], state["weekly"]["period"], "weekly_challenge"
    else:
        q = next((x for x in state["daily"] if x["key"] == key), None)
        period, reason = state["date"], "daily_quest"
    if q is None:
        raise ValueError("unknown_quest")
    if not q["complete"]:
        raise ValueError("quest_incomplete")
    if q["claimed"]:
        return 0
    db.add(QuestClaim(user_id=user_id, quest_key=key, period=period))
    db.flush()
    return award_xp(db, user_id, reason, f"{key}:{period}", now)


# --------------------------------------------------------------------------- leaderboard
def leaderboard(db: Session, scope: str, viewer_id: str | None, now: dt.datetime | None = None,
                member_ids: list[str] | None = None, limit: int = 50) -> dict:
    """Weekly or seasonal XP ranking.

    Only users who opted in AND chose an alias are shown, under that alias;
    real names and emails are never exposed. `member_ids` restricts to a family group.
    """
    today = local_today(now)
    period_col, period = (XPEvent.week, week_key(today)) if scope == "weekly" else (XPEvent.season, season_key(today))
    q = (select(XPEvent.user_id, UserPreferences.leaderboard_alias, func.sum(XPEvent.amount).label("xp"))
         .join(UserPreferences, UserPreferences.user_id == XPEvent.user_id)
         .join(User, User.id == XPEvent.user_id)
         .where(period_col == period, UserPreferences.leaderboard_opt_in.is_(True),
                UserPreferences.leaderboard_alias.is_not(None), User.is_active.is_(True))
         .group_by(XPEvent.user_id, UserPreferences.leaderboard_alias)
         .order_by(func.sum(XPEvent.amount).desc(), XPEvent.user_id))
    if member_ids is not None:
        q = q.where(XPEvent.user_id.in_(member_ids))
    rows = list(db.execute(q))
    entries, me = [], None
    for i, (uid, alias, xp) in enumerate(rows, start=1):
        e = {"rank": i, "alias": alias, "xp": int(xp), "is_me": uid == viewer_id}
        if uid == viewer_id:
            me = e
        if i <= limit:
            entries.append(e)
    return {"scope": scope, "period": period, "entries": entries, "me": me}
