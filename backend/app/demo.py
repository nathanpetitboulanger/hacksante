"""Demo template → per-user sandbox cloning, and sandbox purge."""
from __future__ import annotations

from datetime import timedelta

from sqlalchemy import delete, insert, select
from sqlalchemy.orm import Session

from . import models as m
from .db import new_id, utcnow

TEMPLATE_NAME = "DITEP Les Tilleuls (démo)"
SANDBOX_TTL_DAYS = 30

# (model, child_id column name or None, list-of-child-ids columns)
_CLONED = [
    (m.Card, "child_id", []),
    (m.StrategyStat, "child_id", []),
    (m.Consent, "child_id", []),
    (m.Incident, "child_id", ["other_child_ids"]),
    (m.OncallSlot, None, []),
    (m.Trip, None, ["child_ids"]),
]


def get_template(db: Session) -> m.Space | None:
    return db.scalar(select(m.Space).where(m.Space.kind == "demo_template").limit(1))


def clone_template(db: Session, template: m.Space, owner: m.User) -> m.Space:
    now = utcnow()
    sandbox = m.Space(
        name=template.name.replace("(démo)", "").strip() + " · ma démo",
        kind="demo_sandbox",
        created_by=owner.id,
        is_fictional=True,
        created_at=now,
        last_active_at=now,
    )
    db.add(sandbox)
    db.flush()
    db.add(m.Membership(space_id=sandbox.id, user_id=owner.id, role="admin"))

    # children
    child_t = m.Child.__table__
    child_map: dict[str, str] = {}
    rows = []
    for r in db.execute(select(child_t).where(child_t.c.space_id == template.id)).mappings():
        d = dict(r)
        nid = new_id()
        child_map[d["id"]] = nid
        d.update(id=nid, space_id=sandbox.id)
        rows.append(d)
    if rows:
        db.execute(insert(child_t), rows)

    for model, child_col, list_cols in _CLONED:
        t = model.__table__
        rows = []
        for r in db.execute(select(t).where(t.c.space_id == template.id)).mappings():
            d = dict(r)
            if "id" in d:
                d["id"] = new_id()
            d["space_id"] = sandbox.id
            if child_col and d.get(child_col):
                d[child_col] = child_map.get(d[child_col])
                if d[child_col] is None:
                    continue
            for col in list_cols:
                d[col] = [child_map[c] for c in (d.get(col) or []) if c in child_map]
            if model is m.Incident:
                d["moment_id"] = None
            rows.append(d)
        if rows:
            db.execute(insert(t), rows)
    db.commit()
    return sandbox


def purge_stale_sandboxes(db: Session) -> int:
    cutoff = utcnow() - timedelta(days=SANDBOX_TTL_DAYS)
    ids = db.scalars(
        select(m.Space.id).where(m.Space.kind == "demo_sandbox", m.Space.last_active_at < cutoff)
    ).all()
    if ids:
        db.execute(delete(m.Space).where(m.Space.id.in_(ids)))
        db.commit()
    return len(ids)
