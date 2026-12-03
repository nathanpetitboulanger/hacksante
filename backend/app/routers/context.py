"""Mot du jour."""
from datetime import timedelta

from fastapi import APIRouter, Depends, Request
from sqlalchemy.orm import Session

from .. import models as m
from ..audit import audit
from ..db import get_db, utcnow
from ..engine.audience import filter_context
from ..schemas import CONTEXT_TAGS, ContextIn, context_out
from ..security import child_access, current_user, http_error
from ..services import active_context, next_local_midnight_utc

router = APIRouter(tags=["context"])


@router.post("/children/{cid}/context", status_code=201)
def post_context(cid: str, body: ContextIn, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    child, aud, _, _ = child_access(db, user, cid)
    if aud not in ("full", "staff", "family"):
        raise http_error(403, "Seuls l'équipe et la famille peuvent poster un Mot du jour.", "forbidden")
    # Known keys: CONTEXT_TAGS. Unknown short tags are kept so the UI can evolve freely.
    tags = [str(t)[:40] for t in body.tags][:8]
    tags.sort(key=lambda t: t not in CONTEXT_TAGS)
    expires = min(next_local_midnight_utc(), utcnow() + timedelta(hours=24))
    n = m.ContextNote(
        space_id=child.space_id, child_id=cid, level=body.level, tags=tags,
        free_text=(body.free_text or "").strip() or None, author_id=user.id, author_name=user.display_name,
        expires_at=expires,
    )
    db.add(n)
    audit(db, "context.post", actor_id=user.id, space_id=child.space_id, child_id=cid, meta={"level": body.level}, request=request)
    db.commit()
    return context_out(n)


@router.get("/children/{cid}/context")
def get_context(cid: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict | None:
    _, aud, _, _ = child_access(db, user, cid)
    n = active_context(db, cid)
    return filter_context(context_out(n), aud) if n else None
