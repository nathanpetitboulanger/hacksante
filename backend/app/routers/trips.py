"""Trips (P1, minimal): create a trip with children, get a transport brief with pair cautions."""
from __future__ import annotations

from collections import Counter
import datetime as dt
from itertools import combinations

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from ..audit import audit
from ..db import get_db
from ..engine.audience import filter_child, filter_content, filter_context
from ..schemas import card_meta, child_out, context_out, iso
from ..security import current_user, http_error, require_member
from ..services import active_contexts, live_card, oncall_now

router = APIRouter(tags=["trips"])

PAIR_MIN = 2


class TripIn(BaseModel):
    space_id: str
    name: str = Field(min_length=1, max_length=200)
    date: dt.date | None = None
    child_ids: list[str] = Field(min_length=1, max_length=30)
    driver_user_id: str | None = None


def trip_out(t: m.Trip) -> dict:
    return {"id": t.id, "space_id": t.space_id, "name": t.name, "date": iso(t.date), "child_ids": t.child_ids or [],
            "driver_user_id": t.driver_user_id, "created_at": iso(t.created_at)}


@router.post("/trips", status_code=201)
def create_trip(body: TripIn, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    require_member(db, user, body.space_id, ("admin", "referent", "staff"))
    ids = set(db.scalars(select(m.Child.id).where(m.Child.space_id == body.space_id, m.Child.id.in_(body.child_ids))).all())
    if len(ids) != len(set(body.child_ids)):
        raise http_error(422, "Enfant inconnu dans ce trajet.", "validation_error")
    t = m.Trip(space_id=body.space_id, name=body.name, date=body.date, child_ids=list(dict.fromkeys(body.child_ids)),
               driver_user_id=body.driver_user_id, created_by=user.id)
    db.add(t)
    audit(db, "trip.create", actor_id=user.id, space_id=body.space_id, meta={"children": len(ids)}, request=request)
    db.commit()
    return trip_out(t)


@router.get("/trips/{tid}")
def get_trip(tid: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    t = db.get(m.Trip, tid)
    if not t:
        raise http_error(404, "Trajet introuvable.", "not_found")
    if t.driver_user_id != user.id:
        require_member(db, user, t.space_id, ("admin", "referent", "staff"))
    return trip_out(t)


@router.get("/trips/{tid}/brief")
def trip_brief(tid: str, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    t = db.get(m.Trip, tid)
    if not t:
        raise http_error(404, "Trajet introuvable.", "not_found")
    if t.driver_user_id != user.id:
        require_member(db, user, t.space_id, ("admin", "referent", "staff"))
    aud = "transport"
    kids = {c.id: c for c in db.scalars(select(m.Child).where(m.Child.id.in_(t.child_ids or []))).all()}
    ctx = active_contexts(db, list(kids))
    children = []
    for cid in t.child_ids or []:
        c = kids.get(cid)
        if not c:
            continue
        card = live_card(db, cid)
        n = ctx.get(cid)
        children.append({
            "child": filter_child(child_out(c), aud),
            "card": {**card_meta(card), "content": filter_content(card.content or {}, aud)} if card else None,
            "context": filter_context(context_out(n), aud) if n else None,
        })
    # pair cautions: ≥2 past incidents involving both children
    pairs: Counter = Counter()
    ids = set(kids)
    for i in db.scalars(select(m.Incident).where(m.Incident.space_id == t.space_id, m.Incident.other_children_involved.is_(True))).all():
        group = ({i.child_id} | set(i.other_child_ids or [])) & ids
        for a, b in combinations(sorted(group), 2):
            pairs[(a, b)] += 1
    cautions = [
        {"child_ids": [a, b], "names": [kids[a].first_name, kids[b].first_name], "incidents": n,
         "advice": f"Éviter de placer {kids[a].first_name} et {kids[b].first_name} côte à côte."}
        for (a, b), n in pairs.most_common() if n >= PAIR_MIN
    ]
    audit(db, "trip.brief", actor_id=user.id, space_id=t.space_id, meta={"trip": t.id}, request=request, commit=True)
    return {"trip": trip_out(t), "children": children, "pair_cautions": cautions, "oncall": oncall_now(db, t.space_id)}
