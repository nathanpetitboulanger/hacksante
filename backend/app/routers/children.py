from fastapi import APIRouter, Depends, Request
from sqlalchemy import delete, func, or_, select
from sqlalchemy.orm import Session

from .. import models as m
from ..audit import audit
from ..db import get_db, utcnow
from ..engine.audience import filter_child, filter_context
from ..schemas import ChildIn, ChildPatch, child_out, context_out
from ..security import AUDIENCE_RANK, FULL_ROLES, child_access, current_user, http_error, require_member
from ..services import active_contexts

router = APIRouter(tags=["children"])


def _summaries(db: Session, children: list[m.Child], audience_of: dict[str, str]) -> list[dict]:
    ids = [c.id for c in children]
    ctx = active_contexts(db, ids)
    validated = set(
        db.scalars(select(m.Card.child_id).where(m.Card.child_id.in_(ids), m.Card.status == "validated").distinct()).all()
    ) if ids else set()
    out = []
    for c in children:
        aud = audience_of[c.id]
        d = filter_child(child_out(c), aud)
        n = ctx.get(c.id)
        d["context"] = filter_context(context_out(n), aud) if n else None
        d["has_validated_card"] = c.id in validated
        d["audience"] = aud
        out.append(d)
    return out


def _guest_child_audiences(db: Session, user: m.User, space_id: str | None = None) -> dict[str, tuple[str, str]]:
    """child_id -> (audience, space_id) for children reachable through an active pass."""
    q = select(m.Pass).where(m.Pass.redeemed_by == user.id, m.Pass.revoked_at.is_(None), m.Pass.expires_at > utcnow())
    if space_id:
        q = q.where(m.Pass.space_id == space_id)
    res: dict[str, tuple[str, str]] = {}
    for p in db.scalars(q).all():
        for cid in p.child_ids or []:
            cur = res.get(cid)
            if not cur or AUDIENCE_RANK.get(p.audience, 0) > AUDIENCE_RANK.get(cur[0], 0):
                res[cid] = (p.audience, p.space_id)
    return res


def _member_audience(role: str, family_ids: set[str], child_id: str) -> str | None:
    if role in FULL_ROLES:
        return "full"
    if role == "staff":
        return "staff"
    if role == "family" and child_id in family_ids:
        return "family"
    return None


def _visible_children(db: Session, user: m.User, space_id: str | None, q: str | None) -> list[dict]:
    mem_q = select(m.Membership).where(m.Membership.user_id == user.id)
    if space_id:
        mem_q = mem_q.where(m.Membership.space_id == space_id)
    mems = {mm.space_id: mm.role for mm in db.scalars(mem_q).all()}
    family_ids = set(db.scalars(select(m.ChildFamily.child_id).where(m.ChildFamily.user_id == user.id)).all())
    guest = _guest_child_audiences(db, user, space_id)

    full_spaces = [sid for sid, r in mems.items() if r in ("admin", "referent", "staff")]
    conds = []
    if full_spaces:
        conds.append(m.Child.space_id.in_(full_spaces))
    extra_ids = list(family_ids | set(guest))
    if extra_ids:
        conds.append(m.Child.id.in_(extra_ids))
    if not conds:
        return []
    cq = select(m.Child).where(or_(*conds))
    if space_id:
        cq = cq.where(m.Child.space_id == space_id)
    if q:
        cq = cq.where(func.lower(m.Child.first_name).like(f"%{q.strip().lower()}%"))
    cq = cq.order_by(m.Child.first_name, m.Child.last_initial)
    audience_of: dict[str, str] = {}
    children = []
    for c in db.scalars(cq).all():
        aud = None
        role = mems.get(c.space_id)
        if role:
            aud = _member_audience(role, family_ids, c.id)
        if not aud and c.id in guest:
            aud = guest[c.id][0]
        if aud:
            audience_of[c.id] = aud
            children.append(c)
    return _summaries(db, children, audience_of)


@router.get("/children")
def my_children(user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    """Every child reachable by the current user (all spaces + passes). Used for offline sync."""
    return _visible_children(db, user, None, None)


@router.get("/spaces/{sid}/children")
def list_children(sid: str, q: str | None = None, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    require_member(db, user, sid)
    return _visible_children(db, user, sid, q)


def _set_family(db: Session, child_id: str, space_id: str, user_ids: list[str]) -> None:
    db.execute(delete(m.ChildFamily).where(m.ChildFamily.child_id == child_id))
    members = set(db.scalars(select(m.Membership.user_id).where(m.Membership.space_id == space_id)).all())
    for uid in set(user_ids) & members:
        db.add(m.ChildFamily(child_id=child_id, user_id=uid))


@router.post("/spaces/{sid}/children", status_code=201)
def create_child(
    sid: str, body: ChildIn, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)
) -> dict:
    mem = require_member(db, user, sid, ("admin", "referent", "family"))
    data = body.model_dump(exclude={"family_user_ids"})
    c = m.Child(space_id=sid, **data)
    db.add(c)
    db.flush()
    fam = list(body.family_user_ids or [])
    if mem.role == "family":
        fam.append(user.id)
    if fam:
        _set_family(db, c.id, sid, fam)
    audit(db, "child.create", actor_id=user.id, space_id=sid, child_id=c.id, request=request)
    db.commit()
    return filter_child(child_out(c), "full")


@router.get("/children/{cid}")
def get_child(cid: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    child, aud, _, p = child_access(db, user, cid)
    d = filter_child(child_out(child), aud, include_diagnosis=bool(p and p.include_diagnosis))
    d["audience"] = aud
    return d


@router.patch("/children/{cid}")
def patch_child(
    cid: str, body: ChildPatch, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)
) -> dict:
    child, aud, mem, _ = child_access(db, user, cid)
    if aud not in ("full", "family"):
        raise http_error(403, "Action non autorisée pour votre rôle.", "forbidden")
    data = body.model_dump(exclude_unset=True, exclude={"family_user_ids"})
    for k, v in data.items():
        setattr(child, k, v)
    if body.family_user_ids is not None and aud == "full":
        _set_family(db, cid, child.space_id, body.family_user_ids)
    audit(db, "child.update", actor_id=user.id, space_id=child.space_id, child_id=cid, meta={"fields": list(data)}, request=request)
    db.commit()
    return filter_child(child_out(child), aud)

