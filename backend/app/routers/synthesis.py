"""POST /children/{cid}/card/synthesize → new draft card version built from the incident history."""
from __future__ import annotations

from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from ..audit import audit
from ..db import get_db, utcnow
from ..engine.audience import filter_content
from ..engine.synthesis import synthesize
from ..schemas import card_meta, child_out
from ..security import can_edit_card, child_access, current_user, http_error, is_family_of
from ..services import latest_card, strategy_stats
from .incidents import incident_out, labels_for

router = APIRouter(tags=["cards"])


def synthesize_card(db: Session, child: m.Child, author: m.User, validate: bool = False) -> tuple[m.Card, dict]:
    incs = db.scalars(select(m.Incident).where(m.Incident.child_id == child.id)).all()
    prev = latest_card(db, child.id)
    res = synthesize(child_out(child), [incident_out(i) for i in incs], strategy_stats(db, child.id) or None,
                     labels_for(db, child.id), prev.content if prev else None)
    version = (db.scalar(select(func.max(m.Card.version)).where(m.Card.child_id == child.id)) or 0) + 1
    now = utcnow()
    card = m.Card(space_id=child.space_id, child_id=child.id, version=version,
                  status="validated" if validate else "draft", content=res["content"], source="synthesis",
                  created_by=author.id, created_at=now)
    if validate:
        card.validated_by, card.validated_by_name, card.validated_at = author.id, author.display_name, now
    db.add(card)
    return card, res["evidence"]


@router.post("/children/{cid}/card/synthesize", status_code=201)
def synthesize_endpoint(cid: str, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    child, aud, mem, _ = child_access(db, user, cid)
    can_write, _ = can_edit_card(mem.role if mem else None, is_family_of(db, user, cid))
    if not can_write or aud not in ("full", "staff", "family"):
        raise http_error(403, "Vous ne pouvez pas modifier cette carte.", "forbidden")
    card, evidence = synthesize_card(db, child, user)
    audit(db, "card.synthesize", actor_id=user.id, space_id=child.space_id, child_id=cid,
          meta={"version": card.version, "incidents": evidence["incidents"]}, request=request)
    db.commit()
    return {**card_meta(card), "content": filter_content(card.content, aud), "evidence": evidence}
