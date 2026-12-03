import secrets
from datetime import timedelta

from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from ..audit import audit
from ..db import get_db, utcnow
from ..demo import clone_template, get_template
from ..schemas import InviteIn, JoinIn, MemberPatch, SpaceIn, iso, space_out
from ..security import current_user, http_error, require_member

router = APIRouter(prefix="/spaces", tags=["spaces"])

ROLE_RANK = {"guest": 0, "family": 1, "staff": 2, "referent": 3, "admin": 4}
CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


@router.get("")
def list_spaces(user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    rows = db.execute(
        select(m.Space, m.Membership.role)
        .join(m.Membership, m.Membership.space_id == m.Space.id)
        .where(m.Membership.user_id == user.id)
        .order_by(m.Membership.created_at)
    ).all()
    now = utcnow()
    for s, _ in rows:
        if s.kind == "demo_sandbox":
            s.last_active_at = now
    db.commit()
    return [space_out(s, role) for s, role in rows]


@router.post("", status_code=201)
def create_space(body: SpaceIn, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    s = m.Space(name=body.name.strip(), kind="structure", created_by=user.id, is_fictional=False)
    db.add(s)
    db.flush()
    db.add(m.Membership(space_id=s.id, user_id=user.id, role="admin"))
    audit(db, "space.create", actor_id=user.id, space_id=s.id, request=request)
    db.commit()
    return space_out(s, "admin")


@router.post("/demo", status_code=201)
def create_demo(request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    template = get_template(db)
    if not template:
        raise http_error(503, "La démo n'est pas disponible sur ce serveur.", "demo_unavailable")
    sandbox = clone_template(db, template, user)
    audit(db, "space.demo_clone", actor_id=user.id, space_id=sandbox.id, request=request, commit=True)
    return space_out(sandbox, "admin")


@router.post("/join")
def join(body: JoinIn, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    code = body.code.strip().upper()
    inv = db.scalar(select(m.InviteCode).where(m.InviteCode.code == code))
    if not inv or inv.expires_at < utcnow() or inv.uses >= inv.max_uses:
        raise http_error(404, "Code invalide ou expiré.", "invalid_code")
    space = db.get(m.Space, inv.space_id)
    existing = db.scalar(select(m.Membership).where(m.Membership.space_id == inv.space_id, m.Membership.user_id == user.id))
    if existing:
        if ROLE_RANK[inv.role] > ROLE_RANK.get(existing.role, 0):
            existing.role = inv.role
        role = existing.role
    else:
        db.add(m.Membership(space_id=inv.space_id, user_id=user.id, role=inv.role))
        role = inv.role
    inv.uses += 1
    audit(db, "member.change", actor_id=user.id, space_id=inv.space_id, meta={"join": True, "role": role}, request=request)
    db.commit()
    return space_out(space, role)


@router.get("/{sid}")
def get_space(sid: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    mem = require_member(db, user, sid)
    return space_out(db.get(m.Space, sid), mem.role)


@router.get("/{sid}/members")
def members(sid: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    require_member(db, user, sid, ("admin", "referent"))
    rows = db.execute(
        select(m.Membership, m.User).join(m.User, m.User.id == m.Membership.user_id).where(m.Membership.space_id == sid)
    ).all()
    return [
        {"user_id": u.id, "display_name": u.display_name, "identifier": u.identifier, "role": mem.role, "joined_at": iso(mem.created_at)}
        for mem, u in rows
    ]


@router.patch("/{sid}/members/{uid}")
def patch_member(
    sid: str, uid: str, body: MemberPatch, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)
) -> dict:
    require_member(db, user, sid, ("admin",))
    target = db.scalar(select(m.Membership).where(m.Membership.space_id == sid, m.Membership.user_id == uid))
    if not target:
        raise http_error(404, "Membre introuvable.", "member_not_found")
    if uid == user.id and body.role != "admin":
        admins = db.scalars(select(m.Membership).where(m.Membership.space_id == sid, m.Membership.role == "admin")).all()
        if len(admins) <= 1:
            raise http_error(409, "Il faut au moins un administrateur.", "last_admin")
    target.role = body.role
    audit(db, "member.change", actor_id=user.id, space_id=sid, meta={"user_id": uid, "role": body.role}, request=request)
    db.commit()
    return {"user_id": uid, "role": target.role}


@router.post("/{sid}/invites", status_code=201)
def create_invite(
    sid: str, body: InviteIn, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)
) -> dict:
    require_member(db, user, sid, ("admin", "referent"))
    for _ in range(10):
        code = "".join(secrets.choice(CODE_ALPHABET) for _ in range(6))
        if not db.scalar(select(m.InviteCode).where(m.InviteCode.code == code)):
            break
    inv = m.InviteCode(
        space_id=sid, code=code, role=body.role, max_uses=body.max_uses,
        expires_at=utcnow() + timedelta(days=body.days), created_by=user.id,
    )
    db.add(inv)
    audit(db, "member.invite", actor_id=user.id, space_id=sid, meta={"role": body.role}, request=request)
    db.commit()
    return _invite_out(inv)


@router.get("/{sid}/invites")
def list_invites(sid: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    require_member(db, user, sid, ("admin", "referent"))
    rows = db.scalars(select(m.InviteCode).where(m.InviteCode.space_id == sid).order_by(m.InviteCode.created_at.desc())).all()
    return [_invite_out(i) for i in rows]


def _invite_out(i: m.InviteCode) -> dict:
    return {"id": i.id, "code": i.code, "role": i.role, "uses": i.uses, "max_uses": i.max_uses, "expires_at": iso(i.expires_at)}
