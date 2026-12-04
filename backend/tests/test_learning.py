"""Learning engine: BKT, mastery, remediation, spacing, path, streaks, XP, quests, simulator."""
import datetime as dt

import pytest

from app import gamification as gm
from app.learning import bkt, scheduler
from app.learning.content import load_files
from app.learning.selector import CompState, LessonRef, recommend


# --------------------------------------------------------------------------- pure algorithms
def test_bkt_moves_in_the_right_direction_and_is_bounded():
    p = 0.2
    up = bkt.update(p, True)
    down = bkt.update(p, False)
    assert up > p and down < up
    for _ in range(50):
        p = bkt.update(p, True)
    assert p < 1.0 and p >= bkt.MASTERY_THRESHOLD
    assert bkt.update(0.5, True, learning=False) < bkt.update(0.5, True, learning=True)


def test_mastery_requires_transfer():
    assert not bkt.is_mastered(0.99, 0)
    assert bkt.is_mastered(0.96, 1)
    assert not bkt.is_mastered(0.9, 3)


def test_scheduler_grows_and_resets():
    now = dt.datetime(2026, 12, 4)
    st, nxt = scheduler.first_schedule(now)
    assert nxt == now + dt.timedelta(days=1)
    st, _ = scheduler.after_review(st, True, now)
    st, _ = scheduler.after_review(st, True, now)
    assert st.interval_days > 2
    st2, nxt2 = scheduler.after_review(st, False, now)
    assert st2.interval_days == 1 and st2.ease < st.ease and st2.ease >= scheduler.MIN_EASE


def test_selector_remediation_first_and_difficulty_matching():
    lessons = [LessonRef("phishing-1", "phishing", 1, 1), LessonRef("phishing-2", "phishing", 2, 1),
               LessonRef("otp-1", "otp_protection", 1, 6), LessonRef("otp-2", "otp_protection", 2, 6)]
    states = {"otp_protection": CompState("otp_protection", 0.3, 4, consecutive_failures=2),
              "phishing": CompState("phishing", 0.2)}
    recs = recommend(states, lessons, completed={"otp-1"})
    assert recs[0].lesson_key == "otp-1" and recs[0].reason == "remediation"
    # beginner: foundation lesson ranks above the harder one
    keys = [r.lesson_key for r in recs]
    assert keys.index("phishing-1") < keys.index("phishing-2")


def test_streak_with_freezes():
    d = dt.date(2026, 12, 1)
    cur, lon, frz, used = 0, 0, 0, 0
    last = None
    for i in range(7):  # 7 consecutive days → 1 freeze earned
        cur, lon, frz, used = gm.apply_activity(cur, lon, last, frz, d + dt.timedelta(days=i))
        last = d + dt.timedelta(days=i)
    assert cur == 7 and frz == 1
    # skip one day: freeze bridges it
    cur, lon, frz, used = gm.apply_activity(cur, lon, last, frz, last + dt.timedelta(days=2))
    assert cur == 8 and frz == 0 and used == 1
    last = last + dt.timedelta(days=2)
    # skip two days with no freezes: reset
    cur, lon, frz, used = gm.apply_activity(cur, lon, last, frz, last + dt.timedelta(days=3))
    assert cur == 1 and lon == 8
    # same-day activity doesn't double count
    assert gm.apply_activity(1, 8, last + dt.timedelta(days=3), 0, last + dt.timedelta(days=3))[0] == 1


def test_levels():
    assert gm.level_for_xp(0)["level"] == 1
    assert gm.level_for_xp(100)["level"] == 2
    assert gm.level_for_xp(449)["level"] == 3


def test_all_content_valid_and_trilingual():
    items = load_files()
    lessons = [d for k, d in items if k == "lesson"]
    assert len(lessons) == 16
    comps = {d["competency"] for d in lessons}
    assert len(comps) == 8
    for les in lessons:  # eight-part structure
        for part in ("objective", "explanation", "scenario", "decision", "debrief", "transfer"):
            assert part in les
        assert set(les["title"]) == {"en", "ru", "kk"}


# --------------------------------------------------------------------------- API flows
def _correct(lesson_key):
    from app.learning.content import correct_option
    les = {d["key"]: d for k, d in load_files() if k == "lesson"}[lesson_key]
    return correct_option(les["decision"]["options"]), correct_option(les["transfer"]["options"])


def test_lesson_public_view_hides_answers(api):
    les = api.get("/academy/lessons/phishing-1").json()
    assert "debrief" not in les
    assert all("correct" not in o and "feedback" not in o for o in les["decision"]["options"])
    assert all("correct" not in o for o in les["transfer"]["options"])


def test_diagnostic_flow(api):
    api.register()
    items = api.get("/academy/diagnostic").json()["items"]
    assert len(items) == 16 and all("correct" not in o for it in items for o in it["options"])
    answers = {it["key"]: it["options"][0]["id"] for it in items}
    r = api.post("/academy/diagnostic", json={"answers": answers})
    assert r.status_code == 200
    j = r.json()
    assert j["xp"] == 30 and j["profile"]["diagnostic_taken"]
    assert api.post("/academy/diagnostic", json={"answers": answers}).status_code == 400  # once only
    assert api.post("/academy/diagnostic", json={"answers": {"x": "a"}}).status_code == 400


def test_lesson_to_mastery_and_xp_rules(api):
    api.register()
    dec, tr = _correct("otp-1")
    r = api.post("/academy/lessons/otp-1/answer", json={"part": "decision", "choice": dec}).json()
    assert r["correct"] and "debrief" in r and r["events"]["counted"]
    r = api.post("/academy/lessons/otp-1/answer", json={"part": "transfer", "choice": tr}).json()
    assert r["completed"] and r["events"]["xp"] == 20 and r["next_review_at"]
    # repeating the lesson immediately: graded but no further model update or XP
    r2 = api.post("/academy/lessons/otp-1/answer", json={"part": "decision", "choice": dec}).json()
    assert r2["correct"] and r2["events"]["counted"] is False
    dec2, tr2 = _correct("otp-2")
    api.post("/academy/lessons/otp-2/answer", json={"part": "decision", "choice": dec2})
    r = api.post("/academy/lessons/otp-2/answer", json={"part": "transfer", "choice": tr2}).json()
    prof = api.get("/academy/profile").json()
    otp = next(c for c in prof["competencies"] if c["id"] == "otp_protection")
    assert otp["p_known"] >= 0.95 and otp["mastered"]
    badges = {b["id"] for b in api.get("/progress").json()["badges"]}
    assert {"first_lesson", "mastery_otp_protection"} <= badges
    # scanning messages never awards XP
    before = api.get("/progress").json()["level"]["xp"]
    api.post("/analyze/text", json={"text": "Продиктуйте код из СМС, служба безопасности банка"})
    assert api.get("/progress").json()["level"]["xp"] == before


def test_remediation_after_two_failures(api):
    api.register()
    les = {d["key"]: d for k, d in load_files() if k == "lesson"}
    wrong_dec = next(o["id"] for o in les["fin-2"]["decision"]["options"] if not o["correct"])
    wrong_tr = next(o["id"] for o in les["fin-2"]["transfer"]["options"] if not o["correct"])
    api.post("/academy/lessons/fin-2/answer", json={"part": "decision", "choice": wrong_dec})
    r = api.post("/academy/lessons/fin-2/answer", json={"part": "transfer", "choice": wrong_tr}).json()
    assert r["events"]["remediation"]
    path = api.get("/academy/path").json()
    assert path["recommendations"][0]["lesson_key"] == "fin-1"
    assert path["recommendations"][0]["reason"] == "remediation"


def test_reviews_due_and_answered(api, db):
    from app.models import CompetencyState
    api.register()
    dec, tr = _correct("link-1")
    api.post("/academy/lessons/link-1/answer", json={"part": "decision", "choice": dec})
    api.post("/academy/lessons/link-1/answer", json={"part": "transfer", "choice": tr})
    assert api.get("/academy/reviews").json()["items"] == []  # due tomorrow
    st = db.query(CompetencyState).filter_by(competency="link_qr_safety").one()
    st.next_review_at = dt.datetime(2020, 1, 1)
    db.commit()
    items = api.get("/academy/reviews").json()["items"]
    assert len(items) == 1 and "correct" not in str(items[0]["options"])
    key = items[0]["review_key"]
    from app.learning.content import correct_option
    data = {f"{d['key']}:transfer": d["transfer"] for k, d in load_files() if k == "lesson"}
    data.update({f"dx:{d['key']}": d for k, d in load_files() if k == "diagnostic"})
    r = api.post("/academy/reviews", json={"review_key": key, "choice": correct_option(data[key]["options"])}).json()
    assert r["correct"] and r["interval_days"] >= 2 and r["events"]["xp"] >= 10
    assert api.post("/academy/reviews", json={"review_key": key, "choice": "a"}).status_code == 400  # not due


def test_quests_claim(api):
    api.register()
    q = api.get("/quests").json()
    assert len(q["daily"]) == 3 and q["weekly"]["target"] == 5
    k = q["daily"][0]["key"]
    assert api.post(f"/quests/{k}/claim").status_code == 400  # incomplete


def test_simulator_inbox_and_tamper(api):
    api.register()
    deal = api.get("/simulator/inbox").json()
    assert len(deal["items"]) == 8 and all("label" not in i for i in deal["items"])
    from app.learning.content import load_files as lf
    bank = {d["id"]: d["label"] for k, d in lf() if k == "inbox"}
    labels = {i: bank[i] for i in deal["round"]["ids"]}
    bad_round = dict(deal["round"], ids=deal["round"]["ids"][:-1])
    assert api.post("/simulator/inbox", json={"round": bad_round, "token": deal["token"], "labels": labels}).status_code == 400
    r = api.post("/simulator/inbox", json={"round": deal["round"], "token": deal["token"], "labels": labels}).json()
    assert r["score"] == 1.0 and r["passed"] and "inbox_perfect" in r["events"]["badges"]
    # advanced mastery locked for a beginner
    assert api.get("/simulator/inbox?mode=advanced_mastery").status_code == 403


@pytest.mark.parametrize("key,answer,expect", [
    ("decision-1", {"choice": "a"}, 1.0),
    ("decision-1", {"choice": "c"}, 0.0),
    ("conv-1", {"index": 3}, 1.0),
    ("multi-1", {"choices": ["a", "b", "a"]}, 1.0),
    ("multi-1", {"choices": ["b", "b", "a"]}, 2 / 3),
])
def test_simulator_scenarios(api, key, answer, expect):
    api.register()
    pub = api.get(f"/simulator/scenarios/{key}").json()
    assert "answer_index" not in pub and "debrief" not in pub
    r = api.post(f"/simulator/scenarios/{key}", json=answer).json()
    assert r["score"] == pytest.approx(expect, abs=1e-3)
    assert r["debrief"]


def test_spot_red_flag_scoring(api):
    pub = api.get("/simulator/scenarios/spot-1").json()
    assert all(isinstance(s, str) for s in pub["segments"]["en"])
    r = api.post("/simulator/scenarios/spot-1", json={"lang": "en", "selected": [1, 3, 5, 7]}).json()
    assert r["score"] == 1.0
    r = api.post("/simulator/scenarios/spot-1", json={"lang": "en", "selected": [0, 1]}).json()
    assert 0 < r["score"] < 1 and r["false_alarms"] == [0]


def test_leaderboard_is_opt_in_with_alias_only(make_api):
    a, b = make_api(), make_api()
    a.register("a@example.com", name="Real Name A")
    b.register("b@example.com", name="Real Name B")
    for x in (a, b):
        dec, tr = _correct("phishing-1")
        x.post("/academy/lessons/phishing-1/answer", json={"part": "decision", "choice": dec})
        x.post("/academy/lessons/phishing-1/answer", json={"part": "transfer", "choice": tr})
    assert a.patch("/me/preferences", json={"leaderboard_opt_in": True}).status_code == 422  # alias required
    a.patch("/me/preferences", json={"leaderboard_opt_in": True, "leaderboard_alias": "SteppeFox"})
    lb = b.get("/leaderboard").json()
    assert [e["alias"] for e in lb["entries"]] == ["SteppeFox"]
    assert "Real Name" not in str(lb) and "@example.com" not in str(lb)
    assert lb["me"] is None
