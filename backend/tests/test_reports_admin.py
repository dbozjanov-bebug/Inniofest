"""Community reports, moderation, radar k-anonymity, threat-intel rules, content admin, dataset, family."""
import datetime as dt

from conftest import set_role

SCAM = "Здравствуйте, вы выиграли приз 500 000 тенге! Для получения оплатите комиссию на карту 4400 4301 2345 6789. Звоните +7 701 234 5678"


def test_report_requires_login_and_consent(api):
    assert api.post("/reports", json={"text": SCAM, "channel": "sms", "consent": True}).status_code == 401
    api.register()
    assert api.post("/reports", json={"text": SCAM, "channel": "sms", "consent": False}).status_code == 400


def test_report_masks_pii_dedups_and_never_awards_xp(api):
    api.register()
    r = api.post("/reports", json={"text": SCAM, "channel": "sms", "consent": True}).json()
    assert r["status"] == "pending" and r["confidence"] == "low"
    assert "4400 4301" not in r["masked_preview"] and "701 234" not in r["masked_preview"]
    r2 = api.post("/reports", json={"text": SCAM, "channel": "sms", "consent": True}).json()
    assert r2["id"] == r["id"]  # same user, same content → no duplicate row
    assert api.get("/progress").json()["level"]["xp"] == 0


def test_clustering_confidence_and_moderation(make_api):
    reporters = [make_api() for _ in range(3)]
    ids = []
    for i, a in enumerate(reporters):
        a.register(f"r{i}@example.com", name=f"R{i}")
        text = SCAM.replace("500 000", f"{500 + i} 000")  # near-duplicates
        ids.append(a.post("/reports", json={"text": text, "channel": "sms", "consent": True}).json())
    mod = make_api()
    mod.register("mod@example.com", name="Mod")
    set_role("mod@example.com", "moderator")
    pending = mod.get("/admin/reports").json()
    assert len({p["cluster_id"] for p in pending}) == 1  # clustered
    assert all(p["confidence"] == "medium" for p in pending)  # 3 distinct reporters
    detail = mod.get(f"/admin/reports/{pending[0]['id']}").json()
    assert "[CARD]" in detail["masked_text"] and "4400" not in detail["masked_text"]
    r = mod.post(f"/admin/reports/{pending[0]['id']}/moderate", json={"status": "verified", "note": "matches advisory"})
    assert r.json()["confidence"] == "high"
    cl = mod.get("/admin/clusters").json()
    assert cl[0]["size"] == 3 and cl[0]["statuses"]["verified"] == 1
    # moderator cannot promote (needs threats:write) → analyst can, as a non-public draft
    cid = pending[0]["cluster_id"]
    body = {"title": {"en": "Prize fee scam", "ru": "Приз с комиссией", "kk": "Комиссиялы жүлде"},
            "description": {"en": "d", "ru": "d", "kk": "d"}}
    assert mod.post(f"/admin/clusters/{cid}/promote", json=body).status_code == 403
    set_role("mod@example.com", "analyst")
    t = mod.post(f"/admin/clusters/{cid}/promote", json=body).json()
    assert t["verification_status"] == "draft" and t["is_public"] is False
    public_ids = [x["id"] for x in mod.get("/threats").json()]
    assert t["id"] not in public_ids


def test_public_threat_requires_sources(api):
    api.register()
    set_role("aigerim@example.com", "analyst")
    base = {"category": "prize_scam", "title": {"en": "t", "ru": "t", "kk": "t"},
            "description": {"en": "d", "ru": "d", "kk": "d"}, "is_public": True, "verification_status": "draft"}
    assert api.put("/admin/threats/KZ-2026-0100", json=base).status_code == 422
    base["verification_status"] = "source_cited"
    assert api.put("/admin/threats/KZ-2026-0100", json=base).status_code == 422  # no sources
    base["sources"] = [{"title": "Official advisory", "url": "https://example.org/a", "publisher": "Example",
                        "retrieved": "2026-12-01"}]
    base["last_confirmed"] = "2026-12-01"
    assert api.put("/admin/threats/KZ-2026-0100", json=base).status_code == 200
    assert api.put("/admin/threats/BAD-ID", json=base).status_code == 422


def test_radar_k_anonymity(make_api, db):
    from app.models import Report
    from app.reports import K_ANON
    from app.security import encrypt
    now = dt.datetime.now(dt.UTC).replace(tzinfo=None)
    for i in range(K_ANON + 1):
        db.add(Report(channel="sms", masked_text_enc=encrypt("x"), language="ru", auto_verdict="DANGEROUS",
                      auto_category="prize_scam", content_hash=f"h{i}", status="verified", consent_version="v1",
                      created_at=now))
    for i in range(K_ANON - 1):
        db.add(Report(channel="sms", masked_text_enc=encrypt("x"), language="ru", auto_verdict="DANGEROUS",
                      auto_category="investment_scam", content_hash=f"i{i}", status="verified", consent_version="v1",
                      created_at=now))
    db.add(Report(channel="sms", masked_text_enc=encrypt("x"), language="ru", auto_verdict="DANGEROUS",
                  auto_category="job_scam", content_hash="p", status="pending", consent_version="v1", created_at=now))
    db.commit()
    radar = make_api().get("/radar").json()
    cats = {c["category"]: c for c in radar["categories"]}
    assert "prize_scam" in cats and cats["prize_scam"]["total"] == K_ANON + 1
    assert "investment_scam" not in cats and radar["suppressed_categories"] == 1
    assert "job_scam" not in cats  # unverified reports never shown
    assert "x" not in str(radar["categories"])


def test_contacts_are_source_cited(api):
    cs = api.get("/contacts").json()
    assert cs and all(c["source_url"].startswith("https://") and c["retrieved_on"] for c in cs)


def test_incident_playbook_references_resolve_and_are_complete():
    """Every number or threat a recovery step points to must exist in the seeded sources."""
    import json

    from app.detection.intel import CONTENT
    play = json.loads((CONTENT / "incident_playbook.json").read_text("utf-8"))["situations"]
    src = json.loads((CONTENT / "official_sources.json").read_text("utf-8"))
    contact_ids = {c["id"] for c in src["contacts"]}
    threat_ids = {t["id"] for t in json.loads((CONTENT / "threats_seed.json").read_text("utf-8"))}
    assert {s["id"] for s in play} == {"paid", "code", "card", "app"}
    order = {"now": 0, "hour": 1, "today": 2}
    for s in play:
        assert set(s["title"]) == {"en", "ru", "kk"} and all(s["title"].values())
        assert s["steps"] and s["steps"][0]["when"] == "now"
        whens = [order[st["when"]] for st in s["steps"]]
        assert whens == sorted(whens), f"{s['id']}: steps must be ordered by urgency"
        for st in s["steps"]:
            assert set(st["text"]) == {"en", "ru", "kk"} and all(st["text"].values())
            assert set(st["contacts"]) <= contact_ids, st["contacts"]
            assert set(st["threats"]) <= threat_ids, st["threats"]
        # The bank is always among the first things to do.
        assert any("own-bank" in st["contacts"] for st in s["steps"] if st["when"] == "now")


def test_incident_endpoint_serves_source_cited_contacts(api):
    r = api.get("/incident")
    assert r.status_code == 200
    sits = r.json()["situations"]
    assert [s["id"] for s in sits] == ["paid", "code", "card", "app"]
    shown = [c for s in sits for st in s["steps"] for c in st["contacts"]]
    assert shown and all(c["source_url"].startswith("https://") and c["retrieved_on"] for c in shown)
    police = next(st for st in sits[0]["steps"] if st["contacts"] and st["contacts"][0]["id"] == "kz-police-102")
    assert police["contacts"][0]["value"] == "102"
    threats = [t for s in sits for st in s["steps"] for t in st["threats"]]
    assert threats and all(set(t["title"]) >= {"en", "ru", "kk"} for t in threats)


def test_content_admin_validation_and_versioning(api):
    api.register()
    assert api.get("/admin/content").status_code == 403
    set_role("aigerim@example.com", "content_editor")
    items = api.get("/admin/content?kind=lesson").json()
    les = next(i for i in items if i["key"] == "se-1")
    full = api.get(f"/admin/content/{les['id']}").json()
    broken = dict(full["data"])
    broken["decision"] = dict(broken["decision"], options=[dict(o, correct=True) for o in broken["decision"]["options"]])
    r = api.patch(f"/admin/content/{les['id']}", json={"data": broken})
    assert r.status_code == 422 and "exactly one option" in r.text
    data = dict(full["data"])
    data["title"] = dict(data["title"], en="Edited title")
    r = api.patch(f"/admin/content/{les['id']}", json={"data": data}).json()
    assert r["version"] == 2
    assert api.get("/academy/lessons/se-1").json()["title"]["en"] == "Edited title"
    rv = api.post(f"/admin/content/{les['id']}/translation-review", json={"lang": "kk", "status": "approved"}).json()
    assert rv["translation_review"]["kk"] == "approved"
    api.patch(f"/admin/content/{les['id']}", json={"published": False})
    assert api.get("/academy/lessons/se-1").status_code == 404


def test_dataset_double_annotation_and_kappa(make_api):
    ann = []
    for i in range(2):
        a = make_api()
        a.register(f"ann{i}@example.com", name=f"Ann{i}")
        set_role(f"ann{i}@example.com", "analyst")
        ann.append(a)
    sid = ann[0].post("/admin/dataset", json={"masked_text": "Звоните +7 701 234 5678, выигрыш ждёт", "language": "ru",
                                              "source": "synthetic", "provenance_note": "unit test"}).json()["id"]
    sid2 = ann[0].post("/admin/dataset", json={"masked_text": "Встреча завтра в 10", "language": "ru",
                                               "source": "synthetic", "provenance_note": "unit test"}).json()["id"]
    lst = ann[0].get("/admin/dataset").json()
    assert all("701 234" not in s["masked_text"] for s in lst)
    assert ann[0].post(f"/admin/dataset/{sid}/annotate", json={"label": "scam"}).json()["status"] == "needs_second"
    assert ann[0].post(f"/admin/dataset/{sid}/annotate", json={"label": "scam"}).status_code == 409
    assert ann[1].post(f"/admin/dataset/{sid}/annotate", json={"label": "scam"}).json()["status"] == "accepted"
    ann[0].post(f"/admin/dataset/{sid2}/annotate", json={"label": "legit"})
    assert ann[1].post(f"/admin/dataset/{sid2}/annotate", json={"label": "scam"}).json()["status"] == "disputed"
    ag = ann[0].get("/admin/dataset/agreement").json()
    assert ag["pairs"] == 2 and ag["raw_agreement"] == 0.5
    assert ann[1].post(f"/admin/dataset/{sid2}/resolve", json={"final_label": "legit"}).json()["status"] == "accepted"
    assert len(ann[0].get("/admin/dataset/export").json()) == 2
    # an analyst can reject a sample (e.g. the masker missed personal data); it never reaches the export
    sid3 = ann[0].post("/admin/dataset", json={"masked_text": "Пример с пропущенными данными", "language": "ru",
                                               "source": "synthetic", "provenance_note": "unit test"}).json()["id"]
    assert ann[1].post(f"/admin/dataset/{sid3}/resolve", json={"final_label": None, "reject": True}).json()["status"] == "rejected"
    assert ann[0].post(f"/admin/dataset/{sid3}/annotate", json={"label": "scam"}).status_code == 409
    assert len(ann[0].get("/admin/dataset/export").json()) == 2


def test_cohen_kappa():
    from app.api.admin import cohen_kappa
    assert cohen_kappa([("a", "a"), ("b", "b")]) == 1.0
    assert cohen_kappa([("a", "b"), ("b", "a")]) == -1.0


def test_family_privacy(make_api):
    g, m = make_api(), make_api()
    g.register("parent@example.com", name="Parent")
    m.register("teen@example.com", name="Teen", age_group="teen")
    fam = g.post("/family", json={"name": "Home", "weekly_goal_lessons": 3}).json()
    code = fam["invite_code"]
    assert m.post("/family/join", json={"code": "WRONGCOD"}).status_code == 400
    joined = m.post("/family/join", json={"code": code}).json()
    assert "invite_code" not in joined  # only guardians see the code
    # teen analyses a message and does a lesson; guardian must not see either while not sharing
    m.post("/analyze/text", json={"text": SCAM})
    from test_learning import _correct
    dec, tr = _correct("se-1")
    m.post("/academy/lessons/se-1/answer", json={"part": "decision", "choice": dec})
    m.post("/academy/lessons/se-1/answer", json={"part": "transfer", "choice": tr})
    view = g.get("/family").json()[0]
    teen = next(x for x in view["members"] if not x["is_me"])
    assert teen["shares_progress"] is False and "progress" not in teen
    assert view["team_lessons_this_week"] == 0  # no inference by subtraction
    m.patch("/me/preferences", json={"share_progress_with_family": True})
    teen = next(x for x in g.get("/family").json()[0]["members"] if not x["is_me"])
    assert teen["progress"]["lessons_this_week"] == 1
    assert set(teen["progress"]) == {"lessons_this_week", "mastered", "streak"}  # aggregate only
    assert "analyses" not in str(teen) and "history" not in str(teen)
    assert m.post(f"/family/{fam['id']}/leave").json()["ok"]
    assert len(g.get("/family").json()[0]["members"]) == 1


def test_retention_purge(db):
    from app.models import Analysis, AnalysisHistory, User
    from app.retention import purge
    u = User(email="r@example.com", password_hash="x", display_name="R")
    db.add(u)
    db.flush()
    a = Analysis(input_type="text", language="ru", verdict="SUSPICIOUS", risk_index=40, model_version="m",
                 latency_ms=1, content_hash="h", created_at=dt.datetime(2020, 1, 1))
    db.add(a)
    db.flush()
    db.add(AnalysisHistory(user_id=u.id, analysis_id=a.id, excerpt_enc="x", result_summary={},
                           expires_at=dt.datetime(2020, 2, 1)))
    db.commit()
    out = purge(db)
    db.commit()
    assert out["history"] == 1 and out["analyses"] >= 1
