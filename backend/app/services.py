"""Shared helpers for routers (live card, active Mot du jour, on-call now, stats)."""
from __future__ import annotations

from datetime import datetime, time, timedelta, timezone
from zoneinfo import ZoneInfo

from sqlalchemy import select
from sqlalchemy.orm import Session

from . import models as m
from .db import utcnow

TZ = ZoneInfo("Europe/Paris")


def local_now() -> datetime:
    return datetime.now(TZ)


def next_local_midnight_utc() -> datetime:
    """Next midnight Europe/Paris as naive UTC."""
    now = local_now()
    midnight = datetime.combine(now.date() + timedelta(days=1), time(0, 0), tzinfo=TZ)
    return midnight.astimezone(timezone.utc).replace(tzinfo=None)


def live_card(db: Session, child_id: str) -> m.Card | None:
    return db.scalar(
        select(m.Card)
        .where(m.Card.child_id == child_id, m.Card.status == "validated")
        .order_by(m.Card.version.desc())
        .limit(1)
    )


def latest_card(db: Session, child_id: str) -> m.Card | None:
    return db.scalar(select(m.Card).where(m.Card.child_id == child_id).order_by(m.Card.version.desc()).limit(1))


def active_context(db: Session, child_id: str) -> m.ContextNote | None:
    return db.scalar(
        select(m.ContextNote)
        .where(m.ContextNote.child_id == child_id, m.ContextNote.expires_at > utcnow())
        .order_by(m.ContextNote.created_at.desc())
        .limit(1)
    )


def active_contexts(db: Session, child_ids: list[str]) -> dict[str, m.ContextNote]:
    if not child_ids:
        return {}
    rows = db.scalars(
        select(m.ContextNote)
        .where(m.ContextNote.child_id.in_(child_ids), m.ContextNote.expires_at > utcnow())
        .order_by(m.ContextNote.created_at.asc())
    ).all()
    return {r.child_id: r for r in rows}  # latest wins


def strategy_stats(db: Session, child_id: str) -> dict[str, dict]:
    rows = db.scalars(select(m.StrategyStat).where(m.StrategyStat.child_id == child_id)).all()
    return {r.strategy_key: {"tried": r.tried, "helped": r.helped} for r in rows}


def _hhmm(s: str) -> time:
    h, mi = (s or "00:00").split(":")[:2]
    return time(int(h), int(mi))


def oncall_now(db: Session, space_id: str, at: datetime | None = None) -> dict | None:
    now = at or local_now()
    slots = db.scalars(select(m.OncallSlot).where(m.OncallSlot.space_id == space_id)).all()
    t, wd = now.time(), now.weekday()
    for s in slots:
        if s.is_fallback:
            continue
        start, end = _hhmm(s.start_time), _hhmm(s.end_time)
        in_range = start <= t <= end if start <= end else (t >= start or t <= end)
        if wd in (s.weekdays or []) and in_range:
            return {"name": s.name, "phone": s.phone, "is_fallback": False}
    fb = next((s for s in slots if s.is_fallback), None)
    if fb:
        return {"name": fb.name, "phone": fb.phone, "is_fallback": True}
    return None
