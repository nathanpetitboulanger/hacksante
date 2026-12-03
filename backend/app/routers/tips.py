"""Le Cercle — Savoirs d'expérience: list/filter, create (pending), vote (helped), validate."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .. import models as m
from ..audit import audit
from ..db import get_db
from ..security import FULL_ROLES, current_user, http_error, require_member
from .guidance import engine_band, tip_dict

router = APIRouter(tags=["tips"])

ROLE_BADGES = {
    "pro": "Professionnel·le", "parent": "Parent", "transport": "Chauffeur·e", "remplacant": "Remplaçant·e",
    "animateur": "Animateur·rice", "autre": "Membre du Cercle",
}


def _match(values: list | None, wanted: str | None) -> bool:
    if not wanted:
        return True
    vals = values or []
    return not vals or "any" in vals or wanted in vals


def _my_spaces(db: Session, user: m.User) -> dict[str, str]:
    return {mm.space_id: mm.role for mm in db.scalars(select(m.Membership).where(m.Membership.user_id == user.id)).all()}


@router.get("/tips")
def list_tips(age: str | None = None, setting: str | None = None, level: str | None = None, sign: str | None = None,
              status: str | None = None, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    spaces = _my_spaces(db, user)
    moderated = {sid for sid, r in spaces.items() if r in FULL_ROLES}
    rows = db.scalars(select(m.Tip).where(or_(m.Tip.space_id.is_(None), m.Tip.space_id.in_(list(spaces) or [""])))).all()
    voted = set(db.scalars(select(m.TipVote.tip_id).where(m.TipVote.user_id == user.id)).all())
    band = engine_band(age) if age else None
    out = []
    for t in rows:
        visible = t.status == "validated" or t.author_id == user.id or (t.space_id in moderated) or (t.space_id is None and moderated)
        if not visible or (status and t.status != status):
            continue
        if not (_match(t.age_bands, band) and _match(t.settings, setting) and _match(t.levels, level) and _match(t.signs, sign)):
            continue
        d = tip_dict(t)
        d["voted"] = t.id in voted
        d["can_validate"] = t.status == "pending" and (t.space_id in moderated or (t.space_id is None and bool(moderated)))
        out.append(d)
    out.sort(key=lambda d: (d["status"] != "pending" or not d["can_validate"], -d["helped_count"], d["created_at"] or ""))
    return out


class TipIn(BaseModel):
    text: str = Field(min_length=3, max_length=280)
    space_id: str | None = None
    age_bands: list[str] = []
    settings: list[str] = []
    levels: list[str] = []
    signs: list[str] = []
    source_url: str | None = Field(default=None, max_length=300)


@router.post("/tips", status_code=201)
def create_tip(body: TipIn, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    if body.space_id:
        require_member(db, user, body.space_id)
    if body.source_url and not body.source_url.startswith(("https://", "http://")):
        raise http_error(422, "Lien source invalide.", "validation_error")
    t = m.Tip(
        space_id=body.space_id, author_id=user.id, author_name=user.display_name,
        author_badge=ROLE_BADGES.get(user.role_hint or "", "Membre du Cercle"), text=body.text.strip(),
        age_bands=body.age_bands[:6], settings=body.settings[:6], levels=body.levels[:3], signs=body.signs[:10],
        source_url=body.source_url, status="pending",
    )
    db.add(t)
    audit(db, "tip.create", actor_id=user.id, space_id=body.space_id, request=request)
    db.commit()
    return tip_dict(t)


def _get_visible(db: Session, user: m.User, tid: str) -> m.Tip:
    t = db.get(m.Tip, tid)
    if not t or (t.space_id and t.space_id not in _my_spaces(db, user)):
        raise http_error(404, "Savoir introuvable.", "not_found")
    return t


@router.post("/tips/{tid}/vote")
def vote_tip(tid: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    t = _get_visible(db, user, tid)
    if not db.get(m.TipVote, (t.id, user.id)):
        db.add(m.TipVote(tip_id=t.id, user_id=user.id))
        t.helped_count = (t.helped_count or 0) + 1
        db.commit()
    return {**tip_dict(t), "voted": True}


@router.post("/tips/{tid}/validate")
def validate_tip(tid: str, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    t = _get_visible(db, user, tid)
    spaces = _my_spaces(db, user)
    ok = spaces.get(t.space_id) in FULL_ROLES if t.space_id else any(r in FULL_ROLES for r in spaces.values())
    if not ok:
        raise http_error(403, "Seuls les référent·es valident les savoirs.", "forbidden")
    t.status, t.validated_by = "validated", user.id
    audit(db, "tip.validate", actor_id=user.id, space_id=t.space_id, meta={"tip": t.id}, request=request)
    db.commit()
    return tip_dict(t)
