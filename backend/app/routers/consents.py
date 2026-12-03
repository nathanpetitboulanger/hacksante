from fastapi import APIRouter, Depends, Request
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from ..audit import audit
from ..db import get_db, utcnow
from ..schemas import ConsentIn, iso
from ..security import child_access, current_user, http_error

router = APIRouter(tags=["consents"])


def _out(c: m.Consent) -> dict:
    return {"id": c.id, "child_id": c.child_id, "audience": c.audience, "granted_by": c.granted_by,
            "granted_at": iso(c.granted_at), "revoked_at": iso(c.revoked_at)}


def has_consent(db: Session, child_id: str, audience: str) -> bool:
    return db.scalar(
        select(m.Consent.id).where(m.Consent.child_id == child_id, m.Consent.audience == audience, m.Consent.revoked_at.is_(None))
    ) is not None


@router.get("/children/{cid}/consents")
def list_consents(cid: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    _, aud, _, _ = child_access(db, user, cid)
    if aud not in ("full", "staff", "family"):
        raise http_error(403, "Action non autorisée.", "forbidden")
    return [_out(c) for c in db.scalars(select(m.Consent).where(m.Consent.child_id == cid).order_by(m.Consent.granted_at.desc()))]


@router.post("/children/{cid}/consents", status_code=201)
def grant(cid: str, body: ConsentIn, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    child, aud, _, _ = child_access(db, user, cid)
    if aud not in ("full", "family"):
        raise http_error(403, "Seul un référent ou le représentant légal peut enregistrer un consentement.", "forbidden")
    c = m.Consent(space_id=child.space_id, child_id=cid, audience=body.audience, granted_by=user.id)
    db.add(c)
    audit(db, "consent.grant", actor_id=user.id, space_id=child.space_id, child_id=cid, meta={"audience": body.audience}, request=request)
    db.commit()
    return _out(c)


@router.delete("/consents/{consent_id}")
def revoke(consent_id: str, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    c = db.get(m.Consent, consent_id)
    if not c:
        raise http_error(404, "Consentement introuvable.", "not_found")
    _, aud, _, _ = child_access(db, user, c.child_id)
    if aud not in ("full", "family"):
        raise http_error(403, "Action non autorisée.", "forbidden")
    c.revoked_at = c.revoked_at or utcnow()
    audit(db, "consent.revoke", actor_id=user.id, space_id=c.space_id, child_id=c.child_id, meta={"audience": c.audience}, request=request)
    db.commit()
    return _out(c)
