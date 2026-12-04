"""Learning service: diagnostic, lessons, transfer, reviews, path, analytics.

All grading is server-side; clients never receive answers before committing.
"""
from __future__ import annotations

import datetime as dt
from collections import Counter

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import gamification as gm
from ..models import CompetencyState, LearningAttempt, LessonCompletion, Notification, utcnow
from . import bkt, scheduler
from .content import COMPETENCIES, competencies, correct_option, get_item, items, public_question
from .selector import CompState, LessonRef, recommend


class LearningError(ValueError):
    pass


REPEAT_COOLDOWN = dt.timedelta(hours=20)


def state(db: Session, user_id: str, comp: str) -> CompetencyState:
    st = db.get(CompetencyState, (user_id, comp))
    if st is None:
        st = CompetencyState(user_id=user_id, competency=comp, p_known=bkt.DEFAULT.p_init, attempts=0,
                             correct=0, consecutive_failures=0, transfer_correct=0, mastered=False,
                             review_interval_days=1.0, ease=2.3, mistake_tags={})
        db.add(st)
        db.flush()
    return st


def _observe(db: Session, user_id: str, comp: str, *, context: str, item_key: str, correct: bool,
             chosen: str | None, response_ms: int | None, now: dt.datetime) -> dict:
    """Record one graded response and update the learner model. Returns events for the UI.

    Re-answering the same item within REPEAT_COOLDOWN is graded by the caller but
    does not move the learner model (`counted: False`), so mastery cannot be
    farmed by repeating a question whose answer was just revealed.
    """
    st = state(db, user_id, comp)
    before = st.p_known
    if context in ("lesson", "transfer", "simulator") and db.scalar(select(LearningAttempt.id).where(
            LearningAttempt.user_id == user_id, LearningAttempt.item_key == item_key,
            LearningAttempt.created_at > now - REPEAT_COOLDOWN).limit(1)):
        return {"xp": 0, "badges": [], "mastered": False, "demastered": False, "remediation": False,
                "counted": False, "p_known": round(before, 3)}
    st.p_known = bkt.update(before, correct, learning=(context != "diagnostic"))
    st.attempts += 1
    st.last_practiced_at = now
    events: dict = {"xp": 0, "badges": [], "mastered": False, "demastered": False, "remediation": False,
                    "counted": True}
    tags = dict(st.mistake_tags or {})
    if correct:
        st.correct += 1
        st.consecutive_failures = 0
        if context == "transfer":
            st.transfer_correct += 1
        if tags.get(item_key):
            # retrieval succeeded on an item previously answered wrong
            tags.pop(item_key)
            events["xp"] += gm.award_xp(db, user_id, "mistake_corrected", item_key, now)
    else:
        st.consecutive_failures += 1
        tags[item_key] = int(tags.get(item_key, 0)) + 1
        if st.consecutive_failures >= bkt.REMEDIATION_AFTER_FAILURES:
            events["remediation"] = True
    st.mistake_tags = tags
    if not st.mastered and bkt.is_mastered(st.p_known, st.transfer_correct):
        st.mastered, st.mastered_at = True, now
        events["mastered"] = True
        events["xp"] += gm.award_xp(db, user_id, "competency_mastered", comp, now)
        if gm.grant_badge(db, user_id, f"mastery_{comp}"):
            events["badges"].append(f"mastery_{comp}")
        if all(state(db, user_id, c).mastered for c in COMPETENCIES) and gm.grant_badge(db, user_id, "all_mastered"):
            events["badges"].append("all_mastered")
    elif st.mastered and st.p_known < bkt.DEMASTERY_THRESHOLD:
        st.mastered = False
        events["demastered"] = True
    db.add(LearningAttempt(user_id=user_id, context=context, item_key=item_key, competency=comp, correct=correct,
                           chosen=chosen, response_ms=response_ms, p_known_before=before,
                           p_known_after=st.p_known, created_at=now))
    db.flush()
    events["p_known"] = round(st.p_known, 3)
    return events


# --------------------------------------------------------------------------- diagnostic
def diagnostic_items(db: Session) -> list[dict]:
    return [public_question(it.data) for it in items(db, "diagnostic")]


def submit_diagnostic(db: Session, user_id: str, answers: dict[str, str], now: dt.datetime | None = None) -> dict:
    now = now or utcnow()
    bank = {it.key: it.data for it in items(db, "diagnostic")}
    unknown = set(answers) - set(bank)
    if unknown:
        raise LearningError("unknown_items")
    if len(answers) < len(bank):
        raise LearningError("incomplete_diagnostic")
    if db.scalar(select(LearningAttempt.id).where(LearningAttempt.user_id == user_id,
                                                  LearningAttempt.context == "diagnostic").limit(1)):
        raise LearningError("diagnostic_already_taken")
    results = []
    for key, chosen in answers.items():
        d = bank[key]
        ok = chosen == correct_option(d["options"])
        _observe(db, user_id, d["competency"], context="diagnostic", item_key=key, correct=ok, chosen=chosen,
                 response_ms=None, now=now)
        results.append({"key": key, "competency": d["competency"], "correct": ok,
                        "correct_option": correct_option(d["options"]), "explanation": d["explanation"]})
    xp = gm.award_xp(db, user_id, "diagnostic_complete", "diagnostic", now)
    gm.grant_badge(db, user_id, "diagnostic_done")
    gm.record_learning_day(db, user_id, now)
    return {"results": results, "profile": profile(db, user_id, now), "xp": xp}


# --------------------------------------------------------------------------- lessons
def lesson_answer(db: Session, user_id: str, lesson_key: str, part: str, chosen: str,
                  response_ms: int | None = None, now: dt.datetime | None = None) -> dict:
    """Grade the lesson decision ('decision') or the transfer task ('transfer').

    Completing the transfer part completes the lesson. Answers can't be changed
    after submission: the first submission per part per lesson day is what counts.
    """
    now = now or utcnow()
    it = get_item(db, "lesson", lesson_key)
    if it is None:
        raise LearningError("lesson_not_found")
    data = it.data
    if part == "decision":
        opts = data["decision"]["options"]
    elif part == "transfer":
        opts = data["transfer"]["options"]
    else:
        raise LearningError("bad_part")
    valid = {o["id"] for o in opts}
    if chosen not in valid:
        raise LearningError("bad_option")
    correct_id = correct_option(opts)
    ok = chosen == correct_id
    item_key = f"{lesson_key}:{part}"
    ctx = "lesson" if part == "decision" else "transfer"
    ev = _observe(db, user_id, it.competency, context=ctx, item_key=item_key, correct=ok, chosen=chosen,
                  response_ms=response_ms, now=now)
    out: dict = {"correct": ok, "correct_option": correct_id, "events": ev}
    if part == "decision":
        out["feedback"] = {o["id"]: o["feedback"] for o in opts}
        out["debrief"] = data["debrief"]
    else:
        decision_ok = bool(db.scalar(select(LearningAttempt.correct).where(
            LearningAttempt.user_id == user_id, LearningAttempt.item_key == f"{lesson_key}:decision")
            .order_by(LearningAttempt.created_at.desc()).limit(1)))
        first = not db.scalar(select(LessonCompletion.id).where(LessonCompletion.user_id == user_id,
                                                               LessonCompletion.lesson_key == lesson_key).limit(1))
        db.add(LessonCompletion(user_id=user_id, lesson_key=lesson_key, decision_correct=decision_ok,
                                transfer_correct=ok, created_at=now))
        st = state(db, user_id, it.competency)
        if st.next_review_at is None:
            rs, nxt = scheduler.first_schedule(now)
            st.review_interval_days, st.ease, st.next_review_at = rs.interval_days, rs.ease, nxt
        if first:
            ev["xp"] += gm.award_xp(db, user_id, "lesson_complete", lesson_key, now)
            if gm.grant_badge(db, user_id, "first_lesson"):
                ev["badges"].append("first_lesson")
        gm.record_learning_day(db, user_id, now)
        out["completed"] = True
        out["next_review_at"] = st.next_review_at.isoformat() if st.next_review_at else None
    db.flush()
    return out


# --------------------------------------------------------------------------- reviews (retrieval practice)
def _review_pool(db: Session, comp: str) -> list[tuple[str, dict]]:
    pool = [(f"dx:{it.key}", it.data) for it in items(db, "diagnostic") if it.competency == comp]
    pool += [(f"{it.key}:transfer", it.data["transfer"]) for it in items(db, "lesson") if it.competency == comp]
    return pool


def due_reviews(db: Session, user_id: str, now: dt.datetime | None = None, limit: int = 5) -> list[dict]:
    now = now or utcnow()
    sts = db.scalars(select(CompetencyState).where(CompetencyState.user_id == user_id,
                                                   CompetencyState.next_review_at <= now)
                     .order_by(CompetencyState.next_review_at)).all()
    out = []
    for st in sts[:limit]:
        pool = _review_pool(db, st.competency)
        if not pool:
            continue
        # prefer items answered wrong before, otherwise the least-recently-seen item
        seen = dict(db.execute(select(LearningAttempt.item_key, func.max(LearningAttempt.created_at))
                               .where(LearningAttempt.user_id == user_id, LearningAttempt.competency == st.competency)
                               .group_by(LearningAttempt.item_key)).all())
        tags = st.mistake_tags or {}

        def rank(p, tags=tags, seen=seen):
            k = p[0]
            plain = k.removeprefix("dx:")
            return (0 if (k in tags or plain in tags) else 1,
                    seen.get(k) or seen.get(plain) or dt.datetime.min)
        key, data = sorted(pool, key=rank)[0]
        q = public_question(data)
        q["review_key"] = key
        q["competency"] = st.competency
        out.append(q)
    return out


def answer_review(db: Session, user_id: str, review_key: str, chosen: str, response_ms: int | None = None,
                  now: dt.datetime | None = None) -> dict:
    now = now or utcnow()
    if review_key.startswith("dx:"):
        it = get_item(db, "diagnostic", review_key[3:])
        data = it.data if it else None
    elif review_key.endswith(":transfer"):
        it = get_item(db, "lesson", review_key.rsplit(":", 1)[0])
        data = it.data["transfer"] if it else None
    else:
        it, data = None, None
    if it is None or data is None:
        raise LearningError("review_not_found")
    st = state(db, user_id, it.competency)
    if not scheduler.is_due(st.next_review_at, now):
        raise LearningError("review_not_due")
    if chosen not in {o["id"] for o in data["options"]}:
        raise LearningError("bad_option")
    cid = correct_option(data["options"])
    ok = chosen == cid
    ev = _observe(db, user_id, it.competency, context="review", item_key=review_key, correct=ok, chosen=chosen,
                  response_ms=response_ms, now=now)
    rs, nxt = scheduler.after_review(scheduler.ReviewState(st.review_interval_days, st.ease), ok, now, response_ms)
    st.review_interval_days, st.ease, st.next_review_at = rs.interval_days, rs.ease, nxt
    if ok:
        ev["xp"] += gm.award_xp(db, user_id, "review_correct", f"{review_key}@{now.date().isoformat()}", now)
        n = db.scalar(select(func.count()).select_from(LearningAttempt).where(
            LearningAttempt.user_id == user_id, LearningAttempt.context == "review",
            LearningAttempt.correct.is_(True))) or 0
        if n >= 10 and gm.grant_badge(db, user_id, "reviewer_10"):
            ev["badges"].append("reviewer_10")
    gm.record_learning_day(db, user_id, now)
    return {"correct": ok, "correct_option": cid, "explanation": data.get("explanation"),
            "next_review_at": nxt.isoformat(), "interval_days": rs.interval_days, "events": ev}


# --------------------------------------------------------------------------- profile, path, analytics
def profile(db: Session, user_id: str, now: dt.datetime | None = None) -> dict:
    now = now or utcnow()
    rows = {s.competency: s for s in db.scalars(select(CompetencyState).where(CompetencyState.user_id == user_id))}
    comps = []
    for c in competencies():
        s = rows.get(c["id"])
        comps.append({
            "id": c["id"], "name": c["name"], "summary": c["summary"],
            "p_known": round(s.p_known, 3) if s else bkt.DEFAULT.p_init,
            "level": bkt.target_difficulty(s.p_known if s else bkt.DEFAULT.p_init),
            "attempts": s.attempts if s else 0,
            "accuracy": round(s.correct / s.attempts, 3) if s and s.attempts else None,
            "mastered": bool(s and s.mastered),
            "needs_remediation": bool(s and s.consecutive_failures >= bkt.REMEDIATION_AFTER_FAILURES),
            "review_due": bool(s and scheduler.is_due(s.next_review_at, now)),
            "next_review_at": s.next_review_at.isoformat() if s and s.next_review_at else None,
        })
    taken = bool(db.scalar(select(LearningAttempt.id).where(LearningAttempt.user_id == user_id,
                                                            LearningAttempt.context == "diagnostic").limit(1)))
    return {"diagnostic_taken": taken, "competencies": comps,
            "mastered_count": sum(c["mastered"] for c in comps)}


def path(db: Session, user_id: str, now: dt.datetime | None = None, limit: int = 5) -> dict:
    now = now or utcnow()
    order = {c["id"]: c["order"] for c in competencies()}
    rows = {s.competency: s for s in db.scalars(select(CompetencyState).where(CompetencyState.user_id == user_id))}
    states = {c: CompState(c, s.p_known, s.attempts, s.consecutive_failures, s.mastered,
                           scheduler.is_due(s.next_review_at, now)) for c, s in rows.items()}
    lessons = [LessonRef(it.key, it.competency, it.difficulty, order.get(it.competency, 99))
               for it in items(db, "lesson")]
    completed = set(db.scalars(select(LessonCompletion.lesson_key).where(LessonCompletion.user_id == user_id)))
    recs = recommend(states, lessons, completed, limit)
    titles = {it.key: (it.data["title"], it.data["minutes"]) for it in items(db, "lesson")}
    return {
        "recommendations": [{"lesson_key": r.lesson_key, "competency": r.competency, "difficulty": r.difficulty,
                             "reason": r.reason, "title": titles[r.lesson_key][0],
                             "minutes": titles[r.lesson_key][1]} for r in recs],
        "reviews_due": sum(1 for s in states.values() if s.review_due),
        "completed": sorted(completed),
    }


def lesson_catalog(db: Session, user_id: str | None) -> list[dict]:
    completed = set()
    if user_id:
        completed = set(db.scalars(select(LessonCompletion.lesson_key).where(LessonCompletion.user_id == user_id)))
    return [{"key": it.key, "competency": it.competency, "difficulty": it.difficulty,
             "title": it.data["title"], "objective": it.data["objective"], "minutes": it.data["minutes"],
             "completed": it.key in completed} for it in items(db, "lesson")]


def analytics(db: Session, user_id: str, now: dt.datetime | None = None) -> dict:
    """Learner-facing analytics computed only from the learner's own attempts."""
    now = now or utcnow()
    att = db.scalars(select(LearningAttempt).where(LearningAttempt.user_id == user_id)
                     .order_by(LearningAttempt.created_at)).all()
    by_week: dict[str, list[int]] = {}
    for a in att:
        wk = gm.week_key(gm.local_today(a.created_at))
        by_week.setdefault(wk, [0, 0])
        by_week[wk][0] += int(a.correct)
        by_week[wk][1] += 1
    mistakes: Counter = Counter()
    for s in db.scalars(select(CompetencyState).where(CompetencyState.user_id == user_id)):
        for k, v in (s.mistake_tags or {}).items():
            mistakes[(s.competency, k)] += int(v)
    lessons_done = db.scalar(select(func.count(func.distinct(LessonCompletion.lesson_key))).where(
        LessonCompletion.user_id == user_id)) or 0
    timed = [a.response_ms for a in att if a.response_ms]
    first_try = {}
    for a in att:
        first_try.setdefault(a.item_key, a.correct)
    return {
        "attempts": len(att),
        "accuracy": round(sum(a.correct for a in att) / len(att), 3) if att else None,
        "first_try_accuracy": round(sum(first_try.values()) / len(first_try), 3) if first_try else None,
        "weekly": [{"week": k, "correct": v[0], "total": v[1]} for k, v in sorted(by_week.items())][-12:],
        "lessons_completed": lessons_done,
        "median_response_ms": sorted(timed)[len(timed) // 2] if timed else None,
        "top_mistakes": [{"competency": c, "item": k, "count": n} for (c, k), n in mistakes.most_common(5)],
        "profile": profile(db, user_id, now),
    }


def notify_due_reviews(db: Session, user_id: str, now: dt.datetime | None = None) -> bool:
    """Create a 'reviews due' notification for this user (once per day, if enabled)."""
    from ..models import UserPreferences

    now = now or utcnow()
    prefs = db.get(UserPreferences, user_id)
    if prefs is not None and not prefs.notifications_learning:
        return False
    due = db.scalar(select(CompetencyState.competency).where(CompetencyState.user_id == user_id,
                                                             CompetencyState.next_review_at <= now).limit(1))
    if not due:
        return False
    day = gm.local_today(now).isoformat()
    if db.scalar(select(Notification.id).where(Notification.user_id == user_id, Notification.kind == "learning",
                                               Notification.body == f"reviews_due:{day}")):
        return False
    db.add(Notification(user_id=user_id, kind="learning", title="Reviews due", body=f"reviews_due:{day}",
                        link="/academy/review"))
    return True
