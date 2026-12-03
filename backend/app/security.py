"""Password hashing, JWT session cookie, current_user, RBAC helpers, CSRF header, rate limit."""
from __future__ import annotations

import threading
import time
from collections import defaultdict, deque
from datetime import datetime, timedelta, timezone

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError
from fastapi import Depends, HTTPException, Request, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from .config import get_settings
from .db import get_db, utcnow
from .models import Child, ChildFamily, Membership, Pass, User

COOKIE_NAME = "relais_session"
SESSION_DAYS = 14
REFRESH_BELOW_DAYS = 7
CSRF_HEADER = "x-requested-with"
CSRF_VALUE = "relais"

ROLES = ("admin", "referent", "staff", "family", "guest")
FULL_ROLES = ("admin", "referent")

_ph = PasswordHasher()  # argon2id by default

COMMON_PASSWORDS = {
    "password", "password1", "12345678", "123456789", "1234567890", "azertyui", "azerty123",
    "qwertyui", "qwerty123", "motdepasse", "iloveyou", "11111111", "00000000", "abcdefgh",
    "abc12345", "password123", "soleil123", "bonjour1", "relais123", "admin123",
}


# ---------------------------------------------------------------- errors
def http_error(status: int, detail: str, code: str) -> HTTPException:
    return HTTPException(status_code=status, detail={"detail": detail, "code": code})


# ---------------------------------------------------------------- passwords
def hash_password(pw: str) -> str:
    return _ph.hash(pw)


def verify_password(pw: str, hashed: str) -> bool:
    try:
        return _ph.verify(hashed, pw)
    except (VerificationError, InvalidHashError):
        return False


def password_problem(pw: str) -> str | None:
    if len(pw) < 8:
        return "Le mot de passe doit faire au moins 8 caractères."
    if pw.lower() in COMMON_PASSWORDS:
        return "Ce mot de passe est trop courant."
    return None


# ---------------------------------------------------------------- JWT cookie
def make_token(user: User) -> tuple[str, datetime]:
    now = datetime.now(timezone.utc)
    exp = now + timedelta(days=SESSION_DAYS)
    payload = {"sub": user.id, "iat": int(now.timestamp()), "exp": int(exp.timestamp()), "ver": user.token_version}
    return jwt.encode(payload, get_settings().secret_key, algorithm="HS256"), exp


def set_session_cookie(response: Response, user: User) -> None:
    token, _ = make_token(user)
    response.set_cookie(
        COOKIE_NAME,
        token,
        max_age=SESSION_DAYS * 86400,
        httponly=True,
        samesite="lax",
        secure=get_settings().cookie_secure,
        path="/",
    )


def clear_session_cookie(response: Response) -> None:
    response.delete_cookie(COOKIE_NAME, path="/", httponly=True, samesite="lax", secure=get_settings().cookie_secure)


def _decode(token: str) -> dict | None:
    try:
        return jwt.decode(token, get_settings().secret_key, algorithms=["HS256"])
    except jwt.PyJWTError:
        return None


def optional_user(request: Request, response: Response, db: Session = Depends(get_db)) -> User | None:
    token = request.cookies.get(COOKIE_NAME)
    if not token:
        return None
    claims = _decode(token)
    if not claims:
        return None
    user = db.get(User, claims.get("sub"))
    if not user or user.deleted_at or claims.get("ver") != user.token_version:
        return None
    # sliding refresh
    if claims.get("exp", 0) - time.time() < REFRESH_BELOW_DAYS * 86400:
        set_session_cookie(response, user)
    return user


def current_user(user: User | None = Depends(optional_user)) -> User:
    if not user:
        raise http_error(401, "Connexion requise.", "auth_required")
    return user


# ---------------------------------------------------------------- CSRF
def csrf_ok(request: Request) -> bool:
    if request.method in ("GET", "HEAD", "OPTIONS"):
        return True
    if not request.url.path.startswith("/api/"):
        return True
    return request.headers.get(CSRF_HEADER, "").lower() == CSRF_VALUE


# ---------------------------------------------------------------- rate limit
class RateLimiter:
    """Sliding-window limiter, in-process (single node)."""

    def __init__(self) -> None:
        self._hits: dict[str, deque[float]] = defaultdict(deque)
        self._lock = threading.Lock()

    def hit(self, key: str, limit: int, window: float = 60.0) -> bool:
        now = time.monotonic()
        with self._lock:
            q = self._hits[key]
            while q and now - q[0] > window:
                q.popleft()
            if len(q) >= limit:
                return False
            q.append(now)
            return True

    def count(self, key: str, window: float = 60.0) -> int:
        now = time.monotonic()
        with self._lock:
            q = self._hits[key]
            while q and now - q[0] > window:
                q.popleft()
            return len(q)

    def reset(self, key: str | None = None) -> None:
        with self._lock:
            if key is None:
                self._hits.clear()
            else:
                self._hits.pop(key, None)


limiter = RateLimiter()


def client_ip(request: Request) -> str:
    return request.client.host if request.client else "unknown"


def rate_limit(name: str, per_min: int):
    def dep(request: Request) -> None:
        if not get_settings().rate_limit_enabled:
            return
        if not limiter.hit(f"{name}:{client_ip(request)}", per_min):
            raise http_error(429, "Trop de tentatives. Réessayez dans une minute.", "rate_limited")

    return dep


# ---------------------------------------------------------------- RBAC
def membership(db: Session, user: User, space_id: str) -> Membership | None:
    return db.scalar(select(Membership).where(Membership.space_id == space_id, Membership.user_id == user.id))


def require_member(db: Session, user: User, space_id: str, roles: tuple[str, ...] | None = None) -> Membership:
    m = membership(db, user, space_id)
    if not m:
        raise http_error(404, "Espace introuvable.", "space_not_found")
    if roles and m.role not in roles:
        raise http_error(403, "Action non autorisée pour votre rôle.", "forbidden")
    return m


def active_passes_for(db: Session, user: User, child_id: str) -> list[Pass]:
    now = utcnow()
    rows = db.scalars(
        select(Pass).where(Pass.redeemed_by == user.id, Pass.revoked_at.is_(None), Pass.expires_at > now)
    ).all()
    return [p for p in rows if child_id in (p.child_ids or [])]


def is_family_of(db: Session, user: User, child_id: str) -> bool:
    return db.get(ChildFamily, (child_id, user.id)) is not None


AUDIENCE_RANK = {"full": 6, "family": 5, "staff": 4, "replacement": 3, "camp": 2, "transport": 1}


def child_access(db: Session, user: User, child_id: str) -> tuple[Child, str, Membership | None, Pass | None]:
    """Return (child, audience, membership, pass) or raise 404/403.

    audience ∈ full|staff|family|transport|replacement|camp
    """
    child = db.get(Child, child_id)
    if not child:
        raise http_error(404, "Enfant introuvable.", "child_not_found")
    m = membership(db, user, child.space_id)
    if m and m.role in FULL_ROLES:
        return child, "full", m, None
    if m and m.role == "staff":
        return child, "staff", m, None
    if m and m.role == "family" and is_family_of(db, user, child_id):
        return child, "family", m, None
    passes = active_passes_for(db, user, child_id)
    if passes:
        best = max(passes, key=lambda p: AUDIENCE_RANK.get(p.audience, 0))
        return child, best.audience, m, best
    if m:
        raise http_error(403, "Accès non autorisé à cette carte.", "forbidden")
    raise http_error(404, "Enfant introuvable.", "child_not_found")


def can_edit_card(role: str | None, family_of_child: bool) -> tuple[bool, bool]:
    """Return (can_write_draft, can_validate)."""
    if role in FULL_ROLES:
        return True, True
    if role == "staff":
        return True, False
    if role == "family" and family_of_child:
        return True, True
    return False, False
