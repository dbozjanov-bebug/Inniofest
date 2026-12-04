"""Registration, login, logout, session info.

No bank card numbers, OTP codes or identity documents are ever requested.
Login failures are rate limited per IP and per account, and do not reveal
whether an email is registered.
"""
from __future__ import annotations

from typing import Annotated

from fastapi import APIRouter, Depends, Request, Response, status
from pydantic import BaseModel, EmailStr, Field
from sqlalchemy import func, select

from ..models import SecurityEvent, SessionToken, User, UserPreferences, utcnow
from ..security import (
    OptionalAuth,
    audit,
    clear_session_cookies,
    create_session,
    hash_password,
    limiter,
    log_security,
    password_problems,
    rate_limit,
    set_session_cookies,
    sha256,
    verify_password,
)
from .common import DB, Lang, bad_request

router = APIRouter(prefix="/auth", tags=["auth"])
LOCK_FAILURES = 10
LOCK_WINDOW_MIN = 15


class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=10, max_length=128)
    display_name: str = Field(min_length=1, max_length=60)
    language: Lang = "ru"
    age_group: str = Field(default="adult", pattern="^(teen|adult|senior)$")
    accept_privacy: bool


class LoginIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=1, max_length=128)


def user_out(u: User) -> dict:
    p = u.preferences
    return {"id": u.id, "email": u.email, "display_name": u.display_name, "role": u.role,
            "language": p.language if p else "ru", "created_at": u.created_at.isoformat()}


@router.post("/register", status_code=201, dependencies=[Depends(rate_limit("register", 5, 3600))])
def register(body: RegisterIn, request: Request, response: Response, db: DB):
    if not body.accept_privacy:
        raise bad_request("privacy_consent_required")
    email = body.email.lower().strip()
    probs = password_problems(body.password, email)
    if probs:
        raise bad_request("weak_password:" + ",".join(probs), status.HTTP_422_UNPROCESSABLE_CONTENT)
    if db.scalar(select(User.id).where(func.lower(User.email) == email)):
        # Generic message: avoid confirming registered emails beyond what's unavoidable.
        raise bad_request("registration_failed", status.HTTP_409_CONFLICT)
    u = User(email=email, password_hash=hash_password(body.password), display_name=body.display_name.strip(),
             role="user")
    u.preferences = UserPreferences(language=body.language, age_group=body.age_group)
    db.add(u)
    db.flush()
    token, csrf = create_session(db, u, request.headers.get("user-agent"))
    audit(db, u, "user.register", "user", u.id, request=request)
    set_session_cookies(response, token, csrf)
    return {"user": user_out(u), "csrf_token": csrf}


@router.post("/login", dependencies=[Depends(rate_limit("login", 20, 900))])
def login(body: LoginIn, request: Request, response: Response, db: DB):
    email = body.email.lower().strip()
    if not limiter().hit(f"login-acct:{sha256(email)}", LOCK_FAILURES, LOCK_WINDOW_MIN * 60):
        log_security(db, "account_locked", request=request, severity="warning", details={"window_min": LOCK_WINDOW_MIN})
        db.commit()
        raise bad_request("too_many_attempts", status.HTTP_429_TOO_MANY_REQUESTS)
    u = db.scalar(select(User).where(func.lower(User.email) == email))
    ok = verify_password(u.password_hash if u else None, body.password)
    if not ok or u is None or not u.is_active:
        log_security(db, "login_failed", request=request, user_id=u.id if u else None)
        db.commit()
        raise bad_request("invalid_credentials", status.HTTP_401_UNAUTHORIZED)
    token, csrf = create_session(db, u, request.headers.get("user-agent"))
    audit(db, u, "user.login", "user", u.id, request=request)
    set_session_cookies(response, token, csrf)
    return {"user": user_out(u), "csrf_token": csrf}


@router.post("/logout")
def logout(auth: OptionalAuth, request: Request, response: Response, db: DB):
    if auth.session is not None:
        auth.session.revoked = True
        audit(db, auth.user, "user.logout", "user", auth.user.id, request=request)
    clear_session_cookies(response)
    return {"ok": True}


@router.post("/logout-all")
def logout_all(auth: OptionalAuth, request: Request, response: Response, db: DB):
    if auth.user is None:
        raise bad_request("authentication_required", status.HTTP_401_UNAUTHORIZED)
    for s in db.scalars(select(SessionToken).where(SessionToken.user_id == auth.user.id)):
        s.revoked = True
    audit(db, auth.user, "user.logout_all", "user", auth.user.id, request=request)
    clear_session_cookies(response)
    return {"ok": True}


@router.get("/me")
def me(auth: OptionalAuth):
    if auth.user is None:
        return {"user": None}
    return {"user": user_out(auth.user), "csrf_token": auth.session.csrf_token}


class PasswordChangeIn(BaseModel):
    current_password: str = Field(min_length=1, max_length=128)
    new_password: str = Field(min_length=10, max_length=128)


@router.post("/password", dependencies=[Depends(rate_limit("pwchange", 5, 3600))])
def change_password(body: PasswordChangeIn, auth: OptionalAuth, request: Request, response: Response, db: DB):
    u = auth.user
    if u is None:
        raise bad_request("authentication_required", status.HTTP_401_UNAUTHORIZED)
    if not verify_password(u.password_hash, body.current_password):
        log_security(db, "login_failed", request=request, user_id=u.id, details={"context": "password_change"})
        db.commit()
        raise bad_request("invalid_credentials", status.HTTP_401_UNAUTHORIZED)
    probs = password_problems(body.new_password, u.email)
    if probs:
        raise bad_request("weak_password:" + ",".join(probs), status.HTTP_422_UNPROCESSABLE_CONTENT)
    u.password_hash = hash_password(body.new_password)
    for s in db.scalars(select(SessionToken).where(SessionToken.user_id == u.id)):
        s.revoked = True
    token, csrf = create_session(db, u, request.headers.get("user-agent"))
    audit(db, u, "user.password_change", "user", u.id, request=request)
    set_session_cookies(response, token, csrf)
    return {"ok": True, "csrf_token": csrf}


_ = (SecurityEvent, utcnow, Annotated)
