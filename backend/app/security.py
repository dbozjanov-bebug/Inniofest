"""Authentication, sessions, CSRF, RBAC, rate limiting, encryption and audit helpers."""
from __future__ import annotations

import datetime as dt
import hashlib
import hmac
import logging
import secrets
import threading
import time
from collections import defaultdict, deque
from typing import Annotated

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerifyMismatchError
from cryptography.fernet import Fernet, InvalidToken
from fastapi import Cookie, Depends, Header, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .db import get_db
from .models import AuditLog, SecurityEvent, SessionToken, User, utcnow

SESSION_COOKIE = "qorgan_session"
CSRF_COOKIE = "qorgan_csrf"
CSRF_HEADER = "X-CSRF-Token"

_ph = PasswordHasher(time_cost=3, memory_cost=64 * 1024, parallelism=2)
# Pre-computed hash used to equalise timing when the account does not exist (T16).
_DUMMY_HASH = _ph.hash("qorgan-dummy-password-for-timing")


log = logging.getLogger("qorgan.security")

# --------------------------------------------------------------------------- passwords
def hash_password(password: str) -> str:
    return _ph.hash(password)


def verify_password(password_hash: str | None, password: str) -> bool:
    try:
        return _ph.verify(password_hash or _DUMMY_HASH, password) and password_hash is not None
    except (VerifyMismatchError, InvalidHashError):
        return False


def password_problems(password: str, email: str = "") -> list[str]:
    problems = []
    if len(password) < 10:
        problems.append("too_short")
    if len(password) > 128:
        problems.append("too_long")
    if password.lower() in {"password123", "qwerty12345", "1234567890", "qwertyuiop"}:
        problems.append("too_common")
    if email and email.split("@")[0].lower() in password.lower() and len(email.split("@")[0]) >= 4:
        problems.append("contains_email")
    if len(set(password)) < 5:
        problems.append("too_repetitive")
    return problems


# --------------------------------------------------------------------------- hashing helpers
def sha256(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


def ip_hash(request: Request | None) -> str | None:
    if request is None or request.client is None:
        return None
    # Salted with the data key so hashes are not reversible by brute-forcing the IPv4 space offline
    key = get_settings().effective_data_key()
    return hmac.new(key, request.client.host.encode(), hashlib.sha256).hexdigest()


# --------------------------------------------------------------------------- encryption
def _fernet() -> Fernet:
    return Fernet(get_settings().effective_data_key())


def encrypt(text: str) -> str:
    return _fernet().encrypt(text.encode()).decode()


def decrypt(token: str) -> str:
    try:
        return _fernet().decrypt(token.encode()).decode()
    except InvalidToken:
        return "[unreadable: encryption key changed]"


# --------------------------------------------------------------------------- sessions
def create_session(db: Session, user: User, user_agent: str | None) -> tuple[str, str]:
    token = secrets.token_urlsafe(32)
    csrf = secrets.token_urlsafe(24)
    s = get_settings()
    db.add(
        SessionToken(
            user_id=user.id,
            token_hash=sha256(token),
            csrf_token=csrf,
            expires_at=utcnow() + dt.timedelta(days=s.session_absolute_days),
            user_agent=(user_agent or "")[:200],
        )
    )
    user.last_login_at = utcnow()
    return token, csrf


def set_session_cookies(response, token: str, csrf: str) -> None:
    s = get_settings()
    max_age = s.session_absolute_days * 86400
    response.set_cookie(
        SESSION_COOKIE, token, httponly=True, secure=s.cookie_secure, samesite="lax",
        max_age=max_age, path="/",
    )
    # Readable by JS on purpose (double-submit pattern); worthless without the httpOnly session.
    response.set_cookie(
        CSRF_COOKIE, csrf, httponly=False, secure=s.cookie_secure, samesite="lax",
        max_age=max_age, path="/",
    )


def clear_session_cookies(response) -> None:
    response.delete_cookie(SESSION_COOKIE, path="/")
    response.delete_cookie(CSRF_COOKIE, path="/")


def _load_session(db: Session, token: str | None) -> tuple[SessionToken, User] | None:
    if not token:
        return None
    sess = db.scalar(select(SessionToken).where(SessionToken.token_hash == sha256(token)))
    if sess is None or sess.revoked:
        return None
    now = utcnow()
    s = get_settings()
    if sess.expires_at < now or sess.last_seen_at < now - dt.timedelta(days=s.session_idle_days):
        sess.revoked = True
        return None
    user = db.get(User, sess.user_id)
    if user is None or not user.is_active:
        return None
    if (now - sess.last_seen_at).total_seconds() > 300:
        sess.last_seen_at = now
    return sess, user


class AuthContext:
    def __init__(self, user: User | None, session: SessionToken | None):
        self.user = user
        self.session = session


def get_auth(
    request: Request,
    db: Annotated[Session, Depends(get_db)],
    qorgan_session: Annotated[str | None, Cookie()] = None,
    x_csrf_token: Annotated[str | None, Header()] = None,
) -> AuthContext:
    loaded = _load_session(db, qorgan_session)
    if loaded is None:
        return AuthContext(None, None)
    sess, user = loaded
    # CSRF: every state-changing request made with a session must carry the matching token.
    if request.method not in ("GET", "HEAD", "OPTIONS"):
        if not x_csrf_token or not hmac.compare_digest(x_csrf_token, sess.csrf_token):
            log_security(db, "csrf_failed", request=request, user_id=user.id, severity="warning")
            db.commit()
            raise HTTPException(status.HTTP_403_FORBIDDEN, detail="csrf_failed")
    return AuthContext(user, sess)


def require_user(auth: Annotated[AuthContext, Depends(get_auth)]) -> User:
    if auth.user is None:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, detail="authentication_required")
    return auth.user


OptionalAuth = Annotated[AuthContext, Depends(get_auth)]
CurrentUser = Annotated[User, Depends(require_user)]

# --------------------------------------------------------------------------- RBAC
PERMISSIONS: dict[str, set[str]] = {
    "reports:moderate": {"moderator", "analyst", "admin"},
    "feedback:review": {"moderator", "analyst", "admin"},
    "threats:write": {"analyst", "admin"},
    "contacts:write": {"analyst", "admin"},
    "content:write": {"content_editor", "admin"},
    "dataset:annotate": {"moderator", "analyst", "admin"},
    "dataset:manage": {"analyst", "admin"},
    "models:view": {"analyst", "admin"},
    "analytics:view": {"moderator", "analyst", "content_editor", "admin"},
    "users:manage": {"admin"},
    "audit:view": {"admin"},
    "security:view": {"admin"},
    "admin:access": {"moderator", "analyst", "content_editor", "admin"},
}


def has_permission(user: User | None, permission: str) -> bool:
    return user is not None and user.role in PERMISSIONS.get(permission, set())


def require_permission(permission: str):
    def dep(user: CurrentUser) -> User:
        if not has_permission(user, permission):
            raise HTTPException(status.HTTP_403_FORBIDDEN, detail="forbidden")
        return user

    return dep


# --------------------------------------------------------------------------- rate limiting
class RateLimiter:
    """Sliding-window limiter. Uses Redis when configured, otherwise in-process memory."""

    def __init__(self) -> None:
        self._local: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()
        self._redis = None
        url = get_settings().redis_url
        if url:
            try:
                import redis

                self._redis = redis.Redis.from_url(url, socket_timeout=0.5)
                self._redis.ping()
            except Exception:  # noqa: BLE001 - any Redis/import failure: degrade to the local limiter, never fail open
                log.warning("Redis unavailable at start-up; using the in-process rate limiter")
                self._redis = None

    def hit(self, key: str, limit: int, window_s: int) -> bool:
        """Register a hit; return True if allowed."""
        now = time.time()
        if self._redis is not None:
            try:
                rkey = f"rl:{key}"
                pipe = self._redis.pipeline()
                pipe.zremrangebyscore(rkey, 0, now - window_s)
                pipe.zadd(rkey, {f"{now}:{secrets.token_hex(4)}": now})
                pipe.zcard(rkey)
                pipe.expire(rkey, window_s)
                _, _, count, _ = pipe.execute()
                return int(count) <= limit
            except Exception:  # noqa: BLE001 - a Redis outage must not disable limiting
                log.warning("Redis rate-limit call failed; falling back to the in-process limiter")
        with self._lock:
            q = self._local[key]
            while q and q[0] <= now - window_s:
                q.popleft()
            q.append(now)
            return len(q) <= limit

    def reset(self) -> None:
        with self._lock:
            self._local.clear()


_limiter: RateLimiter | None = None


def limiter() -> RateLimiter:
    global _limiter
    if _limiter is None:
        _limiter = RateLimiter()
    return _limiter


def rate_limit(scope: str, limit: int, window_s: int):
    """Dependency factory: limits per client IP (and per user when logged in)."""

    def dep(request: Request, auth: OptionalAuth, db: Annotated[Session, Depends(get_db)]) -> None:
        ident = auth.user.id if auth.user else (ip_hash(request) or "anon")
        if not limiter().hit(f"{scope}:{ident}", limit, window_s):
            log_security(db, "rate_limited", request=request, details={"scope": scope})
            db.commit()
            raise HTTPException(
                status.HTTP_429_TOO_MANY_REQUESTS, detail="rate_limited",
                headers={"Retry-After": str(window_s)},
            )

    return dep


# --------------------------------------------------------------------------- audit
def audit(
    db: Session, actor: User | None, action: str, target_type: str | None = None,
    target_id: str | None = None, details: dict | None = None, request: Request | None = None,
) -> None:
    db.add(
        AuditLog(
            actor_id=actor.id if actor else None, action=action, target_type=target_type,
            target_id=target_id, details=details or {}, ip_hash=ip_hash(request),
        )
    )


def log_security(
    db: Session, kind: str, request: Request | None = None, user_id: str | None = None,
    severity: str = "info", details: dict | None = None,
) -> None:
    db.add(
        SecurityEvent(
            kind=kind, severity=severity, user_id=user_id, ip_hash=ip_hash(request),
            details=details or {},
        )
    )
