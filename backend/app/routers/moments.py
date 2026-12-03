"""Mode Relais moments: create, events (idempotent), debrief → incident + strategy_stats."""
from __future__ import annotations

from datetime import datetime, timezone
from typing import Any, Literal

from fastapi import APIRouter, Depends, Request, Response
from pydantic import BaseModel, Field
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from ..audit import audit
from ..db import get_db, utcnow
from ..schemas import iso
from ..security import child_access, current_user, http_error, require_member
from .incidents import incident_out

router = APIRouter(tags=["moments"])

EVENT_TYPES = {"lien", "level", "card_shown", "helped", "no_effect", "bulle_start", "bulle_end",
               "souffle", "call", "sms", "emergency", "voice"}
LEVEL_INTENSITY = {"green": 1, "yellow": 2, "orange": 3, "red": 4}


def _naive_utc(dt: datetime | None) -> datetime | None:
    if dt is None:
        return None
    if dt.tzinfo is not None:
        dt = dt.astimezone(timezone.utc).replace(tzinfo=None)
    return dt


def strip_child(key: str) -> str:
    key = str(key)
    return key[6:] if key.startswith("child:") else key


def moment_out(mo: m.Moment) -> dict:
    return {
        "id": mo.id, "client_id": mo.client_id, "space_id": mo.space_id, "child_id": mo.child_id,
        "age_band": mo.age_band, "setting": mo.setting,
        "started_at": iso(mo.started_at), "ended_at": iso(mo.ended_at),
    }


class MomentIn(BaseModel):
    client_id: str | None = Field(default=None, max_length=64)
    child_id: str | None = None
    space_id: str | None = None
    age_band: str | None = Field(default=None, max_length=10)
    setting: str | None = Field(default=None, max_length=20)
    started_at: datetime | None = None


@router.post("/moments", status_code=201)
def create_moment(body: MomentIn, response: Response, request: Request,
                  user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    if body.client_id:
        existing = db.scalar(select(m.Moment).where(m.Moment.client_id == body.client_id))
        if existing:
            if existing.user_id != user.id:
                raise http_error(409, "Identifiant de moment déjà utilisé.", "conflict")
            response.status_code = 200
            return moment_out(existing)
    space_id = None
    if body.child_id:
        child, _, _, _ = child_access(db, user, body.child_id)  # any audience may run Mode Relais
        space_id = child.space_id
    elif body.space_id:
        require_member(db, user, body.space_id)
        space_id = body.space_id
    mo = m.Moment(
        client_id=body.client_id, child_id=body.child_id, space_id=space_id, user_id=user.id,
        age_band=body.age_band, setting=body.setting, started_at=_naive_utc(body.started_at) or utcnow(),
    )
    db.add(mo)
    audit(db, "moment.start", actor_id=user.id, space_id=space_id, child_id=body.child_id, request=request)
    db.commit()
    return moment_out(mo)


def _own_moment(db: Session, user: m.User, mid: str) -> m.Moment:
    mo = db.get(m.Moment, mid) or db.scalar(select(m.Moment).where(m.Moment.client_id == mid))
    if not mo or mo.user_id != user.id:
        raise http_error(404, "Moment introuvable.", "moment_not_found")
    return mo


class EventIn(BaseModel):
    at: datetime
    type: str = Field(max_length=20)
    payload: dict[str, Any] | None = None


def _add_events(db: Session, mo: m.Moment, events: list[EventIn]) -> int:
    seen = {(e.at, e.type) for e in db.scalars(select(m.MomentEvent).where(m.MomentEvent.moment_id == mo.id)).all()}
    added = 0
    for ev in events:
        if ev.type not in EVENT_TYPES:
            continue
        at = _naive_utc(ev.at)
        if (at, ev.type) in seen:
            continue
        seen.add((at, ev.type))
        db.add(m.MomentEvent(moment_id=mo.id, at=at, type=ev.type, payload=ev.payload or {}))
        added += 1
    return added


@router.post("/moments/{mid}/events")
def post_events(mid: str, events: list[EventIn] | EventIn, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    mo = _own_moment(db, user, mid)
    if not isinstance(events, list):
        events = [events]
    added = _add_events(db, mo, events[:500])
    db.commit()
    total = len(db.scalars(select(m.MomentEvent.id).where(m.MomentEvent.moment_id == mo.id)).all())
    return {"accepted": added, "total": total}


class StrategyIn(BaseModel):
    key: str = Field(max_length=80)
    helped: bool = False


class DebriefIn(BaseModel):
    outcome: Literal["deescalated", "tipped", "unknown"] = "unknown"
    duration_min: int | None = Field(default=None, ge=0, le=600)
    helped: list[str] = []
    tried: list[str] = []
    strategies: list[StrategyIn] | None = None
    triggers: list[str] = []
    signs: list[str] = []
    wellbeing: int | None = Field(default=None, ge=1, le=5)
    intensity: int | None = Field(default=None, ge=1, le=4)
    narrative: str | None = Field(default=None, max_length=4000)
    location_label: str | None = Field(default=None, max_length=120)
    timeline: list[EventIn] = []


def _strategies(body: DebriefIn) -> list[dict]:
    helped = {strip_child(k) for k in body.helped}
    out: dict[str, bool] = {}
    if body.strategies is not None:
        for s in body.strategies:
            k = strip_child(s.key)
            out[k] = out.get(k, False) or s.helped or k in helped
    for k in [strip_child(k) for k in body.tried] + list(helped):
        out[k] = out.get(k, False) or k in helped
    return [{"key": k, "helped": v} for k, v in out.items() if k]


@router.post("/moments/{mid}/debrief")
def debrief(mid: str, body: DebriefIn, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    mo = _own_moment(db, user, mid)
    existing = db.scalar(select(m.Incident).where(m.Incident.moment_id == mo.id))
    if existing:  # idempotent replay from the offline queue
        return {"moment": moment_out(mo), "incident": incident_out(existing), "strategy_stats": _stats_for(db, mo.child_id)}

    if body.timeline:
        _add_events(db, mo, body.timeline[:500])
    now = utcnow()
    mo.ended_at = mo.ended_at or now
    strategies = _strategies(body)

    intensity = body.intensity
    if intensity is None:
        levels = [e.payload.get("value") for e in body.timeline if e.type == "level" and e.payload]
        levels += [e.payload.get("value") for e in db.scalars(
            select(m.MomentEvent).where(m.MomentEvent.moment_id == mo.id, m.MomentEvent.type == "level")).all() if e.payload]
        vals = [LEVEL_INTENSITY[v] for v in levels if v in LEVEL_INTENSITY]
        intensity = max(vals) if vals else None
    duration = body.duration_min
    if duration is None:
        duration = max(1, round((mo.ended_at - mo.started_at).total_seconds() / 60))

    incident = None
    if mo.space_id:
        role = user.role_hint
        incident = m.Incident(
            space_id=mo.space_id, child_id=mo.child_id, occurred_at=mo.started_at, setting=mo.setting,
            location_label=body.location_label, duration_min=duration, intensity=intensity, outcome=body.outcome,
            triggers=[t.strip()[:80] for t in body.triggers if t and t.strip()][:20],
            signs=[s.strip()[:80] for s in body.signs if s and s.strip()][:20],
            strategies=strategies, adult_wellbeing=body.wellbeing,
            narrative=(body.narrative or "").strip() or None, source="debrief", moment_id=mo.id,
            reported_by=user.id, reporter_role=role,
        )
        db.add(incident)
        if mo.child_id:
            for s in strategies:
                st = db.get(m.StrategyStat, (mo.child_id, s["key"]))
                if not st:
                    st = m.StrategyStat(space_id=mo.space_id, child_id=mo.child_id, strategy_key=s["key"], tried=0, helped=0)
                    db.add(st)
                st.tried += 1
                st.helped += int(s["helped"])
                st.last_used_at = now
    audit(db, "moment.debrief", actor_id=user.id, space_id=mo.space_id, child_id=mo.child_id,
          meta={"outcome": body.outcome, "strategies": len(strategies)}, request=request)
    db.commit()
    return {
        "moment": moment_out(mo),
        "incident": incident_out(incident) if incident else None,
        "strategy_stats": _stats_for(db, mo.child_id),
    }


def _stats_for(db: Session, child_id: str | None) -> dict:
    if not child_id:
        return {}
    from ..services import strategy_stats

    return strategy_stats(db, child_id)
