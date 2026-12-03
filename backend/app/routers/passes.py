"""Pass Relais: scoped, expiring share of one or several child cards."""
import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, Request
from sqlalchemy import false, or_, select
from sqlalchemy.orm import Session

from .. import models as m
from ..audit import audit
from ..config import get_settings
from ..db import get_db, utcnow
from ..schemas import PassIn, iso
from ..security import FULL_ROLES, current_user, http_error, is_family_of, membership, rate_limit
from ..services import live_card, next_local_midnight_utc
from .consents import has_consent

router = APIRouter(prefix="/passes", tags=["passes"])

MAX_DAYS = 30


def _expiry(duration: str):
    now = utcnow()
    return {
        "today": next_local_midnight_utc(),
        "48h": now + timedelta(hours=48),
        "7d": now + timedelta(days=7),
        "revocation": now + timedelta(days=MAX_DAYS),
    }[duration]


def _status(p: m.Pass) -> str:
    if p.revoked_at:
        return "revoked"
    if p.expires_at <= utcnow():
        return "expired"
    return "redeemed" if p.redeemed_by else "active"


def _url(token: str) -> str:
    return f"{get_settings().public_url.rstrip('/')}/p/{token}"


def _out(db: Session, p: m.Pass, with_token: bool = True) -> dict:
    kids = db.scalars(select(m.Child).where(m.Child.id.in_(p.child_ids or []))).all()
    redeemer = db.get(m.User, p.redeemed_by) if p.redeemed_by else None
    d = {
        "id": p.id,
        "space_id": p.space_id,
        "audience": p.audience,
        "children": [{"id": c.id, "first_name": c.first_name} for c in kids],
        "child_ids": p.child_ids,
        "include_diagnosis": p.include_diagnosis,
        "created_at": iso(p.created_at),
        "expires_at": iso(p.expires_at),
        "revoked_at": iso(p.revoked_at),
        "redeemed_at": iso(p.redeemed_at),
        "redeemed_by_name": redeemer.display_name if redeemer else None,
        "status": _status(p),
    }
    if with_token:
        d["token"] = p.token
        d["url"] = _url(p.token)
    return d


@router.post("", status_code=201)
def create_pass(body: PassIn, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    ids = list(dict.fromkeys(body.child_ids))
    kids = db.scalars(select(m.Child).where(m.Child.id.in_(ids))).all()
    if len(kids) != len(ids):
        raise http_error(404, "Enfant introuvable.", "child_not_found")
    spaces = {c.space_id for c in kids}
    if len(spaces) != 1:
        raise http_error(422, "Un pass ne peut concerner qu'un seul espace.", "multi_space")
    space_id = spaces.pop()
    mem = membership(db, user, space_id)
    if not mem:
        raise http_error(404, "Enfant introuvable.", "child_not_found")
    if mem.role not in FULL_ROLES:
        if mem.role != "family":
            raise http_error(403, "Seuls les référents et les parents peuvent créer un pass.", "forbidden")
        for c in kids:
            if not is_family_of(db, user, c.id):
                raise http_error(403, "Vous ne pouvez partager que la carte de votre enfant.", "forbidden")
            if body.audience != "family" and not has_consent(db, c.id, body.audience):
                raise http_error(403, "Enregistrez d'abord votre consentement pour ce public.", "consent_required")
    for c in kids:
        if not live_card(db, c.id):
            raise http_error(409, f"La carte de {c.first_name} n'est pas encore validée.", "card_not_validated")
    p = m.Pass(
        token=secrets.token_urlsafe(32), space_id=space_id, child_ids=ids, audience=body.audience,
        include_diagnosis=body.include_diagnosis and body.audience == "replacement",
        created_by=user.id, expires_at=_expiry(body.duration),
    )
    db.add(p)
    db.flush()
    audit(db, "pass.create", actor_id=user.id, space_id=space_id, child_id=ids[0] if len(ids) == 1 else None,
          meta={"pass_id": p.id, "audience": body.audience, "child_ids": ids, "duration": body.duration}, request=request)
    db.commit()
    return _out(db, p)


@router.get("")
def list_passes(
    child_id: str | None = None, mine: bool = False, user: m.User = Depends(current_user), db: Session = Depends(get_db)
) -> list[dict]:
    """Issuer view (passes I created or that admins/référents of my spaces manage); `mine=1` → passes I hold."""
    if mine:
        rows = db.scalars(select(m.Pass).where(m.Pass.redeemed_by == user.id).order_by(m.Pass.created_at.desc())).all()
        return [_out(db, p, with_token=False) for p in rows]
    managed = db.scalars(
        select(m.Membership.space_id).where(m.Membership.user_id == user.id, m.Membership.role.in_(FULL_ROLES))
    ).all()
    q = select(m.Pass).where(or_(m.Pass.created_by == user.id, m.Pass.space_id.in_(managed) if managed else false()))
    rows = db.scalars(q.order_by(m.Pass.created_at.desc()).limit(200)).all()
    if child_id:
        rows = [p for p in rows if child_id in (p.child_ids or [])]
    return [_out(db, p) for p in rows]


@router.get("/{token}")
def preview(token: str, db: Session = Depends(get_db)) -> dict:
    """Public preview: first names, issuer, expiry. No card data."""
    p = db.scalar(select(m.Pass).where(m.Pass.token == token))
    if not p:
        raise http_error(404, "Pass introuvable.", "pass_not_found")
    issuer = db.get(m.User, p.created_by) if p.created_by else None
    space = db.get(m.Space, p.space_id)
    kids = db.scalars(select(m.Child).where(m.Child.id.in_(p.child_ids or []))).all()
    return {
        "audience": p.audience,
        "children": [{"first_name": c.first_name} for c in kids],
        "issuer_name": issuer.display_name if issuer else None,
        "space_name": space.name if space else None,
        "is_fictional": bool(space and space.is_fictional),
        "expires_at": iso(p.expires_at),
        "status": _status(p),
    }


@router.post("/{token}/redeem", dependencies=[Depends(rate_limit("redeem", 20))])
def redeem(token: str, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    p = db.scalar(select(m.Pass).where(m.Pass.token == token))
    if not p:
        raise http_error(404, "Pass introuvable.", "pass_not_found")
    st = _status(p)
    if st in ("revoked", "expired"):
        raise http_error(410, "Ce pass n'est plus valide.", f"pass_{st}")
    if p.redeemed_by and p.redeemed_by != user.id:
        raise http_error(409, "Ce pass a déjà été utilisé par un autre compte.", "pass_already_redeemed")
    if not p.redeemed_by:
        p.redeemed_by, p.redeemed_at = user.id, utcnow()
    if not membership(db, user, p.space_id):
        db.add(m.Membership(space_id=p.space_id, user_id=user.id, role="guest"))
    audit(db, "pass.redeem", actor_id=user.id, space_id=p.space_id, meta={"pass_id": p.id, "audience": p.audience}, request=request)
    db.commit()
    return _out(db, p, with_token=False)


@router.delete("/{pass_id}")
def revoke(pass_id: str, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    p = db.get(m.Pass, pass_id)
    if not p:
        raise http_error(404, "Pass introuvable.", "pass_not_found")
    mem = membership(db, user, p.space_id)
    if p.created_by != user.id and not (mem and mem.role in FULL_ROLES):
        raise http_error(403, "Vous ne pouvez pas révoquer ce pass.", "forbidden")
    p.revoked_at = p.revoked_at or utcnow()
    audit(db, "pass.revoke", actor_id=user.id, space_id=p.space_id, meta={"pass_id": p.id}, request=request)
    db.commit()
    return _out(db, p)
