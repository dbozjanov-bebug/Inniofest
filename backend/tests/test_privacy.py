"""Privacy: no raw content stored, opt-in masked & encrypted history, export, deletion."""
from sqlalchemy import inspect, select, text

from app.models import AnalysisHistory, User

SECRET_MSG = ("Здравствуйте, служба безопасности банка. Продиктуйте код из СМС. "
              "Карта 4400 4301 2345 6789, номер +7 701 234 5678. UNIQUE-MARKER-QX7")


def _all_db_text(db) -> str:
    out = []
    for table in inspect(db.get_bind()).get_table_names():
        for row in db.execute(text(f'SELECT * FROM "{table}"')):
            out.append(" ".join(str(v) for v in row))
    return "\n".join(out)


def test_anonymous_analysis_stores_no_content(api, db):
    r = api.post("/analyze/text", json={"text": SECRET_MSG, "lang": "en"})
    assert r.status_code == 200 and r.json()["verdict"] == "DANGEROUS"
    dump = _all_db_text(db)
    for needle in ("UNIQUE-MARKER", "4400 4301", "701 234", "Продиктуйте"):
        assert needle not in dump


def test_history_is_opt_in_masked_and_encrypted(api, db):
    api.register()
    r = api.post("/analyze/text", json={"text": SECRET_MSG, "save_to_history": True})
    assert r.json()["saved_to_history"] is False  # history off by default
    api.patch("/me/preferences", json={"history_enabled": True})
    r = api.post("/analyze/text", json={"text": SECRET_MSG, "save_to_history": True})
    assert r.json()["saved_to_history"] is True
    dump = _all_db_text(db)
    assert "UNIQUE-MARKER" not in dump and "4400 4301" not in dump  # encrypted at rest
    items = api.get("/me/history").json()["items"]
    assert len(items) == 1
    ex = items[0]["excerpt"]
    assert "4400 4301 2345 6789" not in ex and "[CARD]" in ex  # masked
    # turning history off deletes it
    api.patch("/me/preferences", json={"history_enabled": False})
    assert api.get("/me/history").json()["items"] == []


def test_history_item_delete_is_owner_only(make_api):
    a, b = make_api(), make_api()
    a.register()
    a.patch("/me/preferences", json={"history_enabled": True})
    a.post("/analyze/text", json={"text": SECRET_MSG, "save_to_history": True})
    item = a.get("/me/history").json()["items"][0]["id"]
    b.register("b@example.com", name="B")
    assert b.delete(f"/me/history/{item}").status_code == 404
    assert a.delete(f"/me/history/{item}").status_code == 204


def test_export_and_delete_account(api, db):
    api.register()
    api.patch("/me/preferences", json={"history_enabled": True})
    api.post("/analyze/text", json={"text": SECRET_MSG, "save_to_history": True})
    exp = api.get("/me/export").json()
    assert exp["account"]["email"] == "aigerim@example.com" and len(exp["history"]) == 1
    assert "password_hash" not in str(exp)
    assert api.post("/me/delete", json={"password": "bad", "confirm": "DELETE"}).status_code == 401
    assert api.post("/me/delete", json={"password": "Steppe-Wind-2026!", "confirm": "DELETE"}).json()["deleted"]
    db.expire_all()
    assert db.scalar(select(User).where(User.email == "aigerim@example.com")) is None
    assert db.scalars(select(AnalysisHistory)).all() == []
    assert api.get("/auth/me").json()["user"] is None


def test_feedback_text_sharing_requires_matching_text_and_is_masked(api, db):
    r = api.post("/analyze/text", json={"text": SECRET_MSG}).json()
    bad = api.post(f"/analyses/{r['analysis_id']}/feedback",
                   json={"label": "correct", "share_masked_text": True, "text": "different text here"})
    assert bad.status_code == 400
    ok = api.post(f"/analyses/{r['analysis_id']}/feedback",
                  json={"label": "correct", "share_masked_text": True, "text": SECRET_MSG})
    assert ok.status_code == 201
    assert "4400 4301" not in _all_db_text(db)


def test_image_is_not_stored(api, db):
    from test_ssrf_media import _png, render
    png = _png(render("Служба безопасности банка. Сообщите код из СМС срочно."))
    r = api.c.post("/api/v1/analyze/image", files={"file": ("s.png", png, "image/png")}, data={"lang": "ru"})
    assert r.status_code == 200, r.text
    assert r.json()["source"] == "image" and r.json()["verdict"] in ("DANGEROUS", "SUSPICIOUS")
    assert "безопасности" not in _all_db_text(db)


def test_qr_payload_endpoint(api):
    r = api.post("/analyze/qr-payload", json={"payload": "https://kaspi.kz-bonus.site/pay", "lang": "en"})
    assert r.status_code == 200
    j = r.json()
    assert j["qr_payload"]["kind"] == "url" and j["verdict"] in ("SUSPICIOUS", "DANGEROUS")


def test_url_endpoint_uses_injected_fetcher_never_network(api):
    r = api.post("/analyze/url", json={"url": "https://example-shop.top/login", "live_url_inspection": True})
    assert r.status_code == 200
    live = r.json()["urls"][0]["live"]
    assert live is None or live.get("error") == "network_disabled_in_tests"
