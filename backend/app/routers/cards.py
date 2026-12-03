from fastapi import APIRouter, Depends, Request
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from .. import models as m
from ..audit import audit
from ..db import get_db, utcnow
from ..engine.audience import filter_child, filter_content, filter_context
from ..schemas import CardIn, card_meta, child_out, context_out
from ..security import can_edit_card, child_access, current_user, http_error, is_family_of
from ..services import active_context, latest_card, live_card, oncall_now, strategy_stats

router = APIRouter(tags=["cards"])


def _with_stats(content: dict, stats: dict[str, dict]) -> dict:
    out = dict(content)
    soothers = []
    for s in out.get("soothers") or []:
        if isinstance(s, dict) and s.get("key") in stats:
            s = {**s, "stats": stats[s["key"]]}
        soothers.append(s)
    if "soothers" in out:
        out["soothers"] = soothers
    return out


@router.get("/children/{cid}/card")
def get_card(cid: str, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    child, aud, mem, p = child_access(db, user, cid)
    card = live_card(db, cid)
    if card is None and aud in ("full", "staff", "family"):
        card = latest_card(db, cid)  # editors may see a draft when nothing is validated yet
    ctx = active_context(db, cid)
    payload = {
        "child": filter_child(child_out(child), aud, include_diagnosis=bool(p and p.include_diagnosis)),
        "audience": aud,
        "card": None,
        "context": filter_context(context_out(ctx), aud) if ctx else None,
        "who_to_call": {"oncall": oncall_now(db, child.space_id)},
        "pass": {"id": p.id, "expires_at": p.expires_at.isoformat() + "Z"} if p else None,
    }
    if card:
        content = _with_stats(filter_content(card.content or {}, aud), strategy_stats(db, cid))
        payload["card"] = {**card_meta(card), "content": content}
    audit(
        db, "card.read", actor_id=user.id, space_id=child.space_id, child_id=cid,
        meta={"audience": aud, "version": card.version if card else None, "pass_id": p.id if p else None},
        request=request, commit=True,
    )
    return payload


@router.put("/children/{cid}/card")
def put_card(cid: str, body: CardIn, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    child, aud, mem, _ = child_access(db, user, cid)
    can_write, can_validate = can_edit_card(mem.role if mem else None, is_family_of(db, user, cid))
    if not can_write or aud not in ("full", "staff", "family"):
        raise http_error(403, "Vous ne pouvez pas modifier cette carte.", "forbidden")
    if body.status == "validated" and not can_validate:
        raise http_error(403, "Seul un référent ou un parent peut valider la carte.", "forbidden")
    current_max = db.scalar(select(func.max(m.Card.version)).where(m.Card.child_id == cid)) or 0
    content = body.content.model_dump(exclude_none=False)
    if aud == "family":
        # family never sees team notes; keep the previous ones instead of wiping them
        prev = latest_card(db, cid)
        content["team_notes"] = (prev.content or {}).get("team_notes") if prev else None
    now = utcnow()
    card = m.Card(
        space_id=child.space_id, child_id=cid, version=current_max + 1, status=body.status,
        content=content, source="manual", created_by=user.id, created_at=now,
    )
    if body.status == "validated":
        card.validated_by, card.validated_by_name, card.validated_at = user.id, user.display_name, now
    db.add(card)
    audit(db, "card.update", actor_id=user.id, space_id=child.space_id, child_id=cid,
          meta={"version": card.version, "status": card.status}, request=request)
    db.commit()
    return {**card_meta(card), "content": filter_content(content, aud)}


@router.get("/children/{cid}/card/versions")
def card_versions(cid: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    _, aud, _, _ = child_access(db, user, cid)
    if aud not in ("full", "staff", "family"):
        raise http_error(403, "Historique réservé à l'équipe et à la famille.", "forbidden")
    rows = db.scalars(select(m.Card).where(m.Card.child_id == cid).order_by(m.Card.version.desc())).all()
    return [card_meta(c) for c in rows]
