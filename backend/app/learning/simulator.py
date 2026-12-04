"""Scam Simulator: six training modes, all fictional, graded server-side.

Modes: inbox (Inbox Challenge), spot_red_flag, decision, conversation,
multi_stage and advanced_mastery (unlocked by competence, mixed hard set).
"""
from __future__ import annotations

import datetime as dt
import hashlib
import hmac
import json
import random
import re

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import gamification as gm
from ..config import get_settings
from ..models import CompetencyState, SimulatorAttempt, utcnow
from .content import correct_option, get_item, items, public_scenario, simulator_slots
from .service import LearningError, _observe, state

INBOX_SIZE = 8
MASTERY_SIZE = 10
MASTERY_UNLOCK_COMPETENT = 4  # competencies with p_known >= 0.8
PASS = {"inbox": 0.75, "spot_red_flag": 0.75, "decision": 1.0, "conversation": 1.0, "multi_stage": 1.0,
        "advanced_mastery": 0.9}
SLOT_RE = re.compile(r"\{(\w+)\}")


def _fill(text: str, rng: random.Random, chosen: dict[str, str]) -> str:
    slots = simulator_slots()

    def sub(m):
        k = m.group(1)
        if k not in chosen:
            chosen[k] = rng.choice(slots.get(k, ["?"]))
        return chosen[k]
    return SLOT_RE.sub(sub, text)


def _sign(payload: dict) -> str:
    key = get_settings().effective_data_key()
    body = json.dumps(payload, sort_keys=True, separators=(",", ":"))
    return hmac.new(key, body.encode(), hashlib.sha256).hexdigest()


def catalog(db: Session, user_id: str | None) -> dict:
    passed = set()
    if user_id:
        passed = set(db.scalars(select(SimulatorAttempt.scenario_key).where(
            SimulatorAttempt.user_id == user_id, SimulatorAttempt.passed.is_(True))))
    scen = [{"key": it.key, "mode": it.data["mode"], "competency": it.competency, "difficulty": it.difficulty,
             "title": it.data["title"], "passed": it.key in passed} for it in items(db, "scenario")]
    return {"scenarios": scen, "inbox_passed": "inbox" in passed,
            "advanced_mastery": {"unlocked": mastery_unlocked(db, user_id) if user_id else False,
                                 "required_competent": MASTERY_UNLOCK_COMPETENT,
                                 "passed": "advanced_mastery" in passed}}


def mastery_unlocked(db: Session, user_id: str) -> bool:
    n = db.scalar(select(func.count()).select_from(CompetencyState).where(
        CompetencyState.user_id == user_id, CompetencyState.p_known >= 0.8)) or 0
    return n >= MASTERY_UNLOCK_COMPETENT


def deal_inbox(db: Session, user_id: str | None, mode: str = "inbox", seed: str | None = None) -> dict:
    """Deal a randomised inbox. Items are fictional templates with slot filling.

    The round is returned with an HMAC token over the dealt item ids so the
    grader knows exactly which items were dealt without storing state.
    """
    if mode == "advanced_mastery":
        if not user_id or not mastery_unlocked(db, user_id):
            raise LearningError("mastery_locked")
        size = MASTERY_SIZE
    else:
        size = INBOX_SIZE
    bank = items(db, "inbox")
    seed = seed or hashlib.sha256(f"{user_id}:{utcnow().isoformat()}".encode()).hexdigest()[:16]
    rng = random.Random(seed)
    scams = [b for b in bank if b.data["label"] == "scam"]
    legit = [b for b in bank if b.data["label"] == "legit"]
    n_scam = min(len(scams), size // 2 + rng.randint(-1, 1))
    picked = rng.sample(scams, n_scam) + rng.sample(legit, min(len(legit), size - n_scam))
    rng.shuffle(picked)
    out = []
    for b in picked:
        chosen: dict[str, str] = {}
        out.append({"id": b.key, "sender": _fill(b.data["sender"], rng, chosen),
                    "text": {lang: _fill(t, rng, dict(chosen)) for lang, t in b.data["text"].items()}})
    round_ = {"mode": mode, "ids": [b.key for b in picked], "seed": seed}
    return {"mode": mode, "items": out, "round": round_, "token": _sign(round_), "pass_threshold": PASS[mode]}


def get_scenario(db: Session, key: str) -> dict:
    it = get_item(db, "scenario", key)
    if it is None:
        raise LearningError("scenario_not_found")
    return public_scenario(it.data)


def _record(db: Session, user_id: str | None, key: str, mode: str, score: float, comp: str | None,
            now: dt.datetime) -> dict:
    passed = score >= PASS[mode]
    events = {"xp": 0, "badges": []}
    if not user_id:
        return {"passed": passed, "score": round(score, 3), "events": events}
    prev_pass = db.scalar(select(SimulatorAttempt.id).where(SimulatorAttempt.user_id == user_id,
                                                           SimulatorAttempt.scenario_key == key,
                                                           SimulatorAttempt.passed.is_(True)).limit(1))
    db.add(SimulatorAttempt(user_id=user_id, scenario_key=key, mode=mode, score=score, passed=passed, created_at=now))
    db.flush()
    if comp:
        ev = _observe(db, user_id, comp, context="simulator", item_key=f"sim:{key}", correct=passed,
                      chosen=None, response_ms=None, now=now)
        events.update({k: ev[k] for k in ("mastered", "remediation")})
        events["xp"] += ev["xp"]
        events["badges"] += ev["badges"]
    if passed:
        if not prev_pass:
            events["xp"] += gm.award_xp(db, user_id, "simulator_new_pass", key, now)
        gm.record_learning_day(db, user_id, now)
        distinct = db.scalar(select(func.count(func.distinct(SimulatorAttempt.scenario_key))).where(
            SimulatorAttempt.user_id == user_id, SimulatorAttempt.passed.is_(True))) or 0
        for cond, badge in ((distinct >= 5, "simulator_5"),
                            (mode == "advanced_mastery", "mastery_challenge"),
                            (mode == "spot_red_flag" and score >= 1.0, "red_flag_hunter")):
            if cond and gm.grant_badge(db, user_id, badge):
                events["badges"].append(badge)
    return {"passed": passed, "score": round(score, 3), "events": events}


def grade_inbox(db: Session, user_id: str | None, round_: dict, token: str, labels: dict[str, str],
                now: dt.datetime | None = None) -> dict:
    now = now or utcnow()
    if not hmac.compare_digest(_sign(round_), token):
        raise LearningError("bad_round_token")
    mode = round_.get("mode")
    if mode not in ("inbox", "advanced_mastery"):
        raise LearningError("bad_mode")
    if mode == "advanced_mastery" and (not user_id or not mastery_unlocked(db, user_id)):
        raise LearningError("mastery_locked")
    ids = round_["ids"]
    if set(labels) != set(ids) or any(v not in ("scam", "legit") for v in labels.values()):
        raise LearningError("labels_must_cover_round")
    bank = {b.key: b.data for b in items(db, "inbox")}
    per_item, correct = [], 0
    for i in ids:
        ok = labels[i] == bank[i]["label"]
        correct += ok
        per_item.append({"id": i, "correct": ok, "label": bank[i]["label"], "why": bank[i]["why"],
                         "competency": bank[i]["competency"]})
    score = correct / len(ids)
    res = _record(db, user_id, mode if mode == "advanced_mastery" else "inbox", mode, score, None, now)
    if user_id:
        # each inbox item is evidence for its competency (practice, so BKT learning applies)
        for r in per_item:
            ev = _observe(db, user_id, r["competency"], context="simulator", item_key=f"inbox:{r['id']}",
                          correct=r["correct"], chosen=labels[r["id"]], response_ms=None, now=now)
            res["events"]["xp"] += ev["xp"]
            res["events"]["badges"] += ev["badges"]
        if score == 1.0 and gm.grant_badge(db, user_id, "inbox_perfect"):
            res["events"]["badges"].append("inbox_perfect")
    res["items"] = per_item
    return res


def grade_scenario(db: Session, user_id: str | None, key: str, answer: dict, now: dt.datetime | None = None) -> dict:
    now = now or utcnow()
    it = get_item(db, "scenario", key)
    if it is None:
        raise LearningError("scenario_not_found")
    d = it.data
    mode = d["mode"]
    reveal: dict = {"debrief": d.get("debrief")}
    if mode == "spot_red_flag":
        lang = answer.get("lang", "en")
        segs = d["segments"].get(lang) or d["segments"]["en"]
        flagged = {i for i, s in enumerate(segs) if s[1]}
        sel = answer.get("selected")
        if not isinstance(sel, list) or not all(isinstance(i, int) and 0 <= i < len(segs) for i in sel):
            raise LearningError("bad_selection")
        sel_set = set(sel)
        tp = len(sel_set & flagged)
        prec = tp / len(sel_set) if sel_set else 0.0
        rec = tp / len(flagged)
        score = 2 * prec * rec / (prec + rec) if tp else 0.0
        reveal.update({"flagged": sorted(flagged), "missed": sorted(flagged - sel_set),
                       "false_alarms": sorted(sel_set - flagged)})
    elif mode == "decision":
        valid = {o["id"] for o in d["options"]}
        if answer.get("choice") not in valid:
            raise LearningError("bad_option")
        score = 1.0 if answer["choice"] == correct_option(d["options"]) else 0.0
        reveal.update({"correct_option": correct_option(d["options"]),
                       "outcomes": {o["id"]: o["outcome"] for o in d["options"]}})
    elif mode == "conversation":
        idx = answer.get("index")
        if not isinstance(idx, int) or not 0 <= idx < len(d["messages"]):
            raise LearningError("bad_index")
        score = 1.0 if idx == d["answer_index"] else 0.0
        reveal["answer_index"] = d["answer_index"]
    elif mode == "multi_stage":
        choices = answer.get("choices")
        if not isinstance(choices, list) or len(choices) != len(d["stages"]):
            raise LearningError("choices_must_cover_stages")
        right = [correct_option(s["options"]) for s in d["stages"]]
        hits = [c == r for c, r in zip(choices, right, strict=True)]
        score = sum(hits) / len(hits)
        reveal.update({"correct_options": right, "stage_results": hits,
                       "first_mistake": next((i for i, h in enumerate(hits) if not h), None)})
    else:
        raise LearningError("bad_mode")
    res = _record(db, user_id, key, mode, score, it.competency, now)
    res.update(reveal)
    return res


def competency_p(db: Session, user_id: str, comp: str) -> float:
    return state(db, user_id, comp).p_known
