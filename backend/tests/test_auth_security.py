"""Authentication, sessions, CSRF, RBAC, rate limiting, security headers."""
from conftest import set_role


def test_register_login_logout_flow(api):
    u = api.register()
    assert u["role"] == "user"
    assert api.get("/auth/me").json()["user"]["email"] == "aigerim@example.com"
    assert api.post("/auth/logout").status_code == 200
    assert api.get("/auth/me").json()["user"] is None
    r = api.post("/auth/login", json={"email": "AIGERIM@example.com", "password": "Steppe-Wind-2026!"})
    assert r.status_code == 200


def test_session_cookie_flags(api):
    r = api.post("/auth/register", json={"email": "a@example.com", "password": "Steppe-Wind-2026!",
                                         "display_name": "A", "accept_privacy": True})
    cookies = r.headers.get_list("set-cookie")
    sess = next(c for c in cookies if c.startswith("qorgan_session="))
    assert "HttpOnly" in sess and "SameSite=lax" in sess
    csrf = next(c for c in cookies if c.startswith("qorgan_csrf="))
    assert "HttpOnly" not in csrf


def test_privacy_consent_and_weak_password(api):
    r = api.post("/auth/register", json={"email": "b@example.com", "password": "Steppe-Wind-2026!",
                                         "display_name": "B", "accept_privacy": False})
    assert r.status_code == 400
    r = api.post("/auth/register", json={"email": "b@example.com", "password": "password123",
                                         "display_name": "B", "accept_privacy": True})
    assert r.status_code == 422


def test_login_does_not_reveal_account_existence(api):
    api.register()
    api.post("/auth/logout")
    a = api.post("/auth/login", json={"email": "aigerim@example.com", "password": "wrong-password-1"})
    b = api.post("/auth/login", json={"email": "nobody@example.com", "password": "wrong-password-1"})
    assert a.status_code == b.status_code == 401
    assert a.json() == b.json()


def test_csrf_required_for_state_changes(api):
    api.register()
    token = api.csrf
    api.csrf = None
    r = api.patch("/me/preferences", json={"language": "kk"})
    assert r.status_code == 403 and r.json()["detail"] == "csrf_failed"
    api.csrf = "forged"
    assert api.patch("/me/preferences", json={"language": "kk"}).status_code == 403
    api.csrf = token
    assert api.patch("/me/preferences", json={"language": "kk"}).json()["language"] == "kk"


def test_rbac_admin_routes(api):
    api.register()
    for path in ("/admin/overview", "/admin/users", "/admin/audit", "/admin/reports", "/admin/models"):
        assert api.get(path).status_code == 403, path
    set_role("aigerim@example.com", "moderator")
    assert api.get("/admin/reports").status_code == 200
    assert api.get("/admin/users").status_code == 403      # moderators can't manage users
    assert api.get("/admin/audit").status_code == 403
    set_role("aigerim@example.com", "admin")
    assert api.get("/admin/users").status_code == 200


def test_unauthenticated_admin_is_401(api):
    assert api.get("/admin/overview").status_code == 401


def test_login_rate_limit_and_lockout(api):
    api.register()
    api.post("/auth/logout")
    codes = [api.post("/auth/login", json={"email": "aigerim@example.com", "password": f"wrong-{i}-xxxxx"}).status_code
             for i in range(12)]
    assert 429 in codes
    r = api.post("/auth/login", json={"email": "aigerim@example.com", "password": "Steppe-Wind-2026!"})
    assert r.status_code == 429  # account temporarily locked even with right password


def test_analyze_rate_limit(api):
    codes = [api.post("/analyze/text", json={"text": "привет, как дела? встретимся завтра вечером"}).status_code
             for _ in range(32)]
    assert codes.count(200) == 30 and codes[-1] == 429


def test_security_headers_and_no_store(api):
    r = api.get("/health")
    assert r.headers["x-content-type-options"] == "nosniff"
    assert r.headers["x-frame-options"] == "DENY"
    assert "frame-ancestors 'none'" in r.headers["content-security-policy"]
    assert r.headers["cache-control"] == "no-store"


def test_validation_errors_do_not_echo_input(api):
    secret = "x" * 9000 + "MY-SECRET-OTP-123456"
    r = api.post("/analyze/text", json={"text": secret})
    assert r.status_code == 422 and "MY-SECRET" not in r.text


def test_password_change_revokes_other_sessions(make_api):
    a = make_api()
    a.register()
    b = make_api()
    b.post("/auth/login", json={"email": "aigerim@example.com", "password": "Steppe-Wind-2026!"})
    assert b.get("/auth/me").json()["user"]
    r = a.post("/auth/password", json={"current_password": "Steppe-Wind-2026!", "new_password": "Another-Strong-Pass-77"})
    assert r.status_code == 200
    a.csrf = r.json()["csrf_token"]
    assert b.get("/auth/me").json()["user"] is None
    assert a.get("/auth/me").json()["user"]


def test_role_change_logged(make_api):
    admin = make_api()
    admin.register("root@example.com", name="Root")
    set_role("root@example.com", "admin")
    other = make_api()
    uid = other.register("mod@example.com", name="Mod")["id"]
    assert admin.patch(f"/admin/users/{uid}", json={"role": "moderator"}).json()["role"] == "moderator"
    ev = admin.get("/admin/security?kind=role_changed").json()["events"]
    assert ev and ev[0]["details"]["to"] == "moderator"
    me = admin.get("/auth/me").json()["user"]["id"]
    assert admin.patch(f"/admin/users/{me}", json={"role": "user"}).status_code == 403


def test_bootstrap_rejects_admin_email_that_login_would_refuse(monkeypatch):
    import dataclasses

    import pytest

    import app.main as main_mod
    from app.config import get_settings
    from app.db import SessionLocal
    from app.main import bootstrap

    s = dataclasses.replace(get_settings(), bootstrap_admin_email="admin@qorgan.local",
                            bootstrap_admin_password="Steppe-Kestrel-Night-2026")
    monkeypatch.setattr(main_mod, "get_settings", lambda: s)
    with SessionLocal() as db, pytest.raises(RuntimeError, match="BOOTSTRAP_ADMIN_EMAIL"):
        bootstrap(db)
