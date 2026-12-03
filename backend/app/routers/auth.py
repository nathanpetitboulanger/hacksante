from fastapi import APIRouter, Depends, Request, Response
from sqlalchemy import delete, select, update
from sqlalchemy.orm import Session

from .. import models as m
from ..audit import audit
from ..config import get_settings
from ..db import get_db, utcnow
from ..schemas import LoginIn, RegisterIn, space_out, user_out
from ..security import (
    clear_session_cookie,
    current_user,
    hash_password,
    http_error,
    limiter,
    password_problem,
    rate_limit,
    set_session_cookie,
    verify_password,
)

router = APIRouter(prefix="/auth", tags=["auth"])

LOGIN_FAIL_LIMIT = 5
LOGIN_COOLDOWN_S = 60.0


def me_payload(db: Session, user: m.User) -> dict:
    rows = db.execute(
        select(m.Space, m.Membership.role)
        .join(m.Membership, m.Membership.space_id == m.Space.id)
        .where(m.Membership.user_id == user.id)
        .order_by(m.Membership.created_at)
    ).all()
    return {**user_out(user), "memberships": [space_out(s, role) for s, role in rows]}


@router.post("/register", dependencies=[Depends(rate_limit("register", 5))])
def register(body: RegisterIn, response: Response, request: Request, db: Session = Depends(get_db)) -> dict:
    problem = password_problem(body.password)
    if problem:
        raise http_error(422, problem, "weak_password")
    if db.scalar(select(m.User).where(m.User.identifier == body.identifier)):
        raise http_error(409, "Cet identifiant est déjà utilisé.", "identifier_taken")
    user = m.User(
        identifier=body.identifier,
        display_name=body.display_name,
        password_hash=hash_password(body.password),
        role_hint=body.role_hint,
        last_login_at=utcnow(),
    )
    db.add(user)
    db.flush()
    audit(db, "auth.register", actor_id=user.id, request=request)
    db.commit()
    set_session_cookie(response, user)
    return me_payload(db, user)


@router.post("/login", dependencies=[Depends(rate_limit("login", 10))])
def login(body: LoginIn, response: Response, request: Request, db: Session = Depends(get_db)) -> dict:
    fail_key = f"loginfail:{body.identifier}"
    if get_settings().rate_limit_enabled and limiter.count(fail_key, LOGIN_COOLDOWN_S) >= LOGIN_FAIL_LIMIT:
        raise http_error(429, "Trop d'échecs. Réessayez dans une minute.", "login_cooldown")
    user = db.scalar(select(m.User).where(m.User.identifier == body.identifier, m.User.deleted_at.is_(None)))
    if not user or not verify_password(body.password, user.password_hash):
        limiter.hit(fail_key, 10_000, LOGIN_COOLDOWN_S)
        raise http_error(401, "Identifiant ou mot de passe incorrect.", "bad_credentials")
    limiter.reset(fail_key)
    user.last_login_at = utcnow()
    db.commit()
    set_session_cookie(response, user)
    return me_payload(db, user)


@router.post("/logout")
def logout(response: Response) -> dict:
    clear_session_cookie(response)
    return {"ok": True}


@router.get("/me")
def me(user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    return me_payload(db, user)


@router.delete("/me")
def delete_me(
    response: Response, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)
) -> dict:
    uid = user.id
    # Anonymise authored records, then delete the user row.
    db.execute(update(m.Card).where(m.Card.created_by == uid).values(created_by=None))
    db.execute(update(m.Card).where(m.Card.validated_by == uid).values(validated_by=None, validated_by_name="Compte supprimé"))
    db.execute(update(m.ContextNote).where(m.ContextNote.author_id == uid).values(author_id=None, author_name=None))
    db.execute(update(m.Incident).where(m.Incident.reported_by == uid).values(reported_by=None))
    db.execute(update(m.Tip).where(m.Tip.author_id == uid).values(author_id=None, author_name="Compte supprimé"))
    db.execute(update(m.Pass).where(m.Pass.created_by == uid).values(created_by=None))
    db.execute(update(m.Pass).where(m.Pass.redeemed_by == uid).values(revoked_at=utcnow()))
    db.execute(update(m.Moment).where(m.Moment.user_id == uid).values(user_id=None))
    db.execute(update(m.AuditLog).where(m.AuditLog.actor_id == uid).values(actor_id=None))
    db.execute(delete(m.Membership).where(m.Membership.user_id == uid))
    db.execute(delete(m.ChildFamily).where(m.ChildFamily.user_id == uid))
    db.execute(delete(m.TipVote).where(m.TipVote.user_id == uid))
    db.execute(delete(m.User).where(m.User.id == uid))
    audit(db, "auth.delete_account", request=request)
    db.commit()
    clear_session_cookie(response)
    return {"ok": True}
