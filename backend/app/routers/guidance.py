"""Guidance library (offline cache, ETag) and POST /guidance/next (server run of the engine)."""
from __future__ import annotations

import hashlib
import json
from typing import Literal

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from .. import models as m
from ..db import get_db
from ..engine import guidance as engine
from ..engine.audience import filter_content
from ..schemas import age_band as band_of_age
from ..schemas import age_of, iso
from ..security import child_access, http_error, optional_user
from ..services import active_context, live_card, strategy_stats

router = APIRouter(tags=["guidance"])

ENGINE_BANDS = ("4-6", "7-10", "11-14", "15-18")


def engine_band(band: str | None) -> str | None:
    """Backend child age bands (…, 15-17, 18+) → engine bands (…, 15-18)."""
    if band in (None, ""):
        return None
    if band in ENGINE_BANDS:
        return band
    if band in ("15-17", "18+"):
        return "15-18"
    return band


def guidance_dict(g: m.GuidanceCard) -> dict:
    lien = g.lien
    if isinstance(lien, list):  # model default is ["any"]; the engine wants a string
        lien = lien[0] if len(lien) == 1 else "any"
    return {
        "key": g.key, "text": g.text, "subline": g.subline, "icon": g.icon,
        "levels": g.levels or [], "lien": lien or "any", "age_bands": g.age_bands or [],
        "settings": g.settings or [], "tags": g.tags or [], "conflicts_with": g.conflicts_with or [],
        "source": g.source, "source_ref": g.source_ref, "status": g.status, "weight": g.weight,
    }


def tip_dict(t: m.Tip) -> dict:
    return {
        "id": t.id, "space_id": t.space_id, "key": t.key, "text": t.text,
        "author_name": t.author_name, "author_badge": t.author_badge,
        "age_bands": t.age_bands or [], "settings": t.settings or [], "levels": t.levels or [],
        "signs": t.signs or [], "source_url": t.source_url, "status": t.status,
        "helped_count": t.helped_count, "created_at": iso(t.created_at),
    }


def library(db: Session) -> list[dict]:
    rows = db.scalars(select(m.GuidanceCard).where(m.GuidanceCard.status == "validated").order_by(m.GuidanceCard.key)).all()
    return [guidance_dict(g) for g in rows]


def promoted_tips(db: Session, space_id: str | None) -> list[dict]:
    q = select(m.Tip).where(m.Tip.status == "validated", m.Tip.helped_count >= engine.TIP_PROMOTION_MIN_HELPED)
    q = q.where(or_(m.Tip.space_id.is_(None), m.Tip.space_id == space_id)) if space_id else q.where(m.Tip.space_id.is_(None))
    return [tip_dict(t) for t in db.scalars(q).all()]


@router.get("/guidance/library")
def get_library(request: Request, response: Response, since: str | None = None, db: Session = Depends(get_db)):
    """Public (no child data). `since` is accepted but the full library is always returned (≈50 cards)."""
    cards = library(db)
    body = {"cards": cards, "tips": promoted_tips(db, None)}
    etag = '"' + hashlib.sha256(json.dumps(body, sort_keys=True, default=str).encode()).hexdigest()[:20] + '"'
    if request.headers.get("if-none-match") == etag:
        return Response(status_code=304, headers={"ETag": etag})
    body["version"] = etag.strip('"')
    response.headers["ETag"] = etag
    return body


class GuidanceIn(BaseModel):
    age_band: str | None = Field(default=None, max_length=10)
    level: Literal["yellow", "orange", "red"] = "yellow"
    lien: Literal["yes", "no"] | None = None
    setting: str | None = Field(default=None, max_length=20)
    vehicle_moving: bool = False
    child_id: str | None = None
    already_shown: list[str] = []
    no_effect: list[str] = []


@router.post("/guidance/next")
def guidance_next(body: GuidanceIn, user: m.User | None = Depends(optional_user), db: Session = Depends(get_db)) -> dict:
    card = stats = context = None
    space_id = None
    band = engine_band(body.age_band)
    if body.child_id:
        if not user:
            raise http_error(401, "Connexion requise.", "auth_required")
        child, aud, _, _ = child_access(db, user, body.child_id)
        space_id = child.space_id
        lc = live_card(db, child.id)
        if lc:
            card = {**filter_content(lc.content or {}, aud), "first_name": child.first_name}
        else:
            card = {"first_name": child.first_name}
        stats = strategy_stats(db, child.id)
        ctx = active_context(db, child.id)
        if ctx:
            context = {"level": ctx.level, "tags": ctx.tags or []}
        if band is None:
            band = engine_band(band_of_age(age_of(child)))
    lib = library(db) + engine.tips_to_cards(promoted_tips(db, space_id))
    inp = body.model_dump()
    inp["age_band"] = band
    return engine.decide(inp, lib, card, stats, context)
