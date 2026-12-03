from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from ..db import get_db
from ..schemas import iso
from ..security import current_user, require_member

router = APIRouter(tags=["audit"])


@router.get("/spaces/{sid}/audit")
def list_audit(
    sid: str,
    child_id: str | None = None,
    action: str | None = None,
    limit: int = Query(default=100, ge=1, le=500),
    user: m.User = Depends(current_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    require_member(db, user, sid, ("admin", "referent"))
    q = select(m.AuditLog).where(m.AuditLog.space_id == sid)
    if child_id:
        q = q.where(m.AuditLog.child_id == child_id)
    if action:
        q = q.where(m.AuditLog.action == action)
    rows = db.scalars(q.order_by(m.AuditLog.at.desc()).limit(limit)).all()
    actor_ids = {r.actor_id for r in rows if r.actor_id}
    names = {u.id: u.display_name for u in db.scalars(select(m.User).where(m.User.id.in_(actor_ids)))} if actor_ids else {}
    return [
        {"id": r.id, "at": iso(r.at), "actor_id": r.actor_id, "actor_name": names.get(r.actor_id),
         "child_id": r.child_id, "action": r.action, "meta": r.meta}
        for r in rows
    ]
