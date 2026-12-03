"""Astreinte (on-call) schedule per space."""
from __future__ import annotations

import re

from fastapi import APIRouter, Depends, Request
from pydantic import BaseModel, Field, field_validator
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .. import models as m
from ..audit import audit
from ..db import get_db, utcnow
from ..security import FULL_ROLES, current_user, http_error, membership, require_member
from ..services import oncall_now

router = APIRouter(tags=["oncall"])

HHMM = re.compile(r"^([01]\d|2[0-3]):[0-5]\d$")


def slot_out(s: m.OncallSlot) -> dict:
    return {"id": s.id, "name": s.name, "phone": s.phone, "weekdays": s.weekdays or [],
            "start_time": s.start_time, "end_time": s.end_time, "is_fallback": s.is_fallback}


class SlotIn(BaseModel):
    name: str = Field(min_length=1, max_length=120)
    phone: str = Field(min_length=2, max_length=40)
    weekdays: list[int] = []
    start_time: str = "00:00"
    end_time: str = "23:59"
    is_fallback: bool = False

    @field_validator("start_time", "end_time")
    @classmethod
    def _hhmm(cls, v: str) -> str:
        if not HHMM.match(v):
            raise ValueError("format HH:MM attendu")
        return v

    @field_validator("weekdays")
    @classmethod
    def _wd(cls, v: list[int]) -> list[int]:
        return sorted({d for d in v if 0 <= d <= 6})


class OncallPut(BaseModel):
    slots: list[SlotIn] = Field(max_length=50)


@router.get("/spaces/{sid}/oncall")
def get_oncall(sid: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    require_member(db, user, sid)
    return [slot_out(s) for s in db.scalars(select(m.OncallSlot).where(m.OncallSlot.space_id == sid)).all()]


@router.put("/spaces/{sid}/oncall")
def put_oncall(sid: str, body: OncallPut | list[SlotIn], request: Request,
               user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    require_member(db, user, sid, FULL_ROLES)
    slots = body if isinstance(body, list) else body.slots
    db.execute(delete(m.OncallSlot).where(m.OncallSlot.space_id == sid))
    rows = [m.OncallSlot(space_id=sid, **s.model_dump()) for s in slots]
    db.add_all(rows)
    audit(db, "oncall.update", actor_id=user.id, space_id=sid, meta={"slots": len(rows)}, request=request)
    db.commit()
    return [slot_out(s) for s in rows]


@router.get("/spaces/{sid}/oncall/now")
def get_oncall_now(sid: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict | None:
    if not membership(db, user, sid):
        has_pass = db.scalar(select(m.Pass.id).where(
            m.Pass.space_id == sid, m.Pass.redeemed_by == user.id, m.Pass.revoked_at.is_(None), m.Pass.expires_at > utcnow()))
        if not has_pass:
            raise http_error(404, "Espace introuvable.", "space_not_found")
    return oncall_now(db, sid)
