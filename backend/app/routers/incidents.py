"""Incidents: per child / per space lists, detail, FHIR export, CSV + cards.json exports."""
from __future__ import annotations

import csv
import io
from datetime import datetime

from fastapi import APIRouter, Depends, Request
from fastapi.responses import JSONResponse, Response
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from ..audit import audit
from ..db import get_db
from ..fhir import incident_bundle
from ..schemas import card_meta, child_out, iso
from ..security import FULL_ROLES, child_access, current_user, http_error, require_member
from ..services import live_card

router = APIRouter(tags=["incidents"])

READ_AUDIENCES = ("full", "staff", "family")


def incident_out(i: m.Incident) -> dict:
    return {
        "id": i.id, "space_id": i.space_id, "child_id": i.child_id, "occurred_at": iso(i.occurred_at),
        "setting": i.setting, "location_label": i.location_label, "duration_min": i.duration_min,
        "intensity": i.intensity, "outcome": i.outcome, "triggers": i.triggers or [], "signs": i.signs or [],
        "strategies": i.strategies or [], "other_children_involved": i.other_children_involved,
        "adult_wellbeing": i.adult_wellbeing, "narrative": i.narrative, "source": i.source,
        "moment_id": i.moment_id, "reporter_role": i.reporter_role, "created_at": iso(i.created_at),
    }


def labels_for(db: Session, child_id: str | None = None) -> dict[str, str]:
    """key → human text (library cards, then the child's card items)."""
    labels = {g.key: g.text for g in db.scalars(select(m.GuidanceCard)).all()}
    if child_id:
        card = live_card(db, child_id)
        for field in ("soothers", "avoid", "triggers", "signs"):
            for it in (card.content or {}).get(field) or [] if card else []:
                if isinstance(it, dict) and it.get("key") and it.get("text"):
                    labels[it["key"]] = it["text"]
    return labels


def _parse_dt(s: str | None) -> datetime | None:
    if not s:
        return None
    try:
        return datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)
    except ValueError:
        raise http_error(422, f"Date invalide : {s}", "validation_error")


@router.get("/children/{cid}/incidents")
def child_incidents(cid: str, limit: int = 50, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    _, aud, _, _ = child_access(db, user, cid)
    if aud not in READ_AUDIENCES:
        raise http_error(403, "Historique réservé à l'équipe et à la famille.", "forbidden")
    rows = db.scalars(
        select(m.Incident).where(m.Incident.child_id == cid).order_by(m.Incident.occurred_at.desc()).limit(min(limit, 500))
    ).all()
    return [incident_out(i) for i in rows]


@router.get("/spaces/{sid}/incidents")
def space_incidents(sid: str, request: Request, limit: int = 200, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> list[dict]:
    require_member(db, user, sid, ("admin", "referent", "staff"))
    q = select(m.Incident).where(m.Incident.space_id == sid)
    f, t = _parse_dt(request.query_params.get("from")), _parse_dt(request.query_params.get("to"))
    if f:
        q = q.where(m.Incident.occurred_at >= f)
    if t:
        q = q.where(m.Incident.occurred_at <= t)
    rows = db.scalars(q.order_by(m.Incident.occurred_at.desc()).limit(min(limit, 2000))).all()
    return [incident_out(i) for i in rows]


def _readable_incident(db: Session, user: m.User, iid: str) -> m.Incident:
    inc = db.get(m.Incident, iid)
    if not inc:
        raise http_error(404, "Incident introuvable.", "not_found")
    if inc.child_id:
        _, aud, _, _ = child_access(db, user, inc.child_id)
        if aud not in READ_AUDIENCES:
            raise http_error(403, "Historique réservé à l'équipe et à la famille.", "forbidden")
    else:
        require_member(db, user, inc.space_id, ("admin", "referent", "staff"))
    return inc


@router.get("/incidents/{iid}")
def get_incident(iid: str, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    return incident_out(_readable_incident(db, user, iid))


@router.get("/incidents/{iid}/fhir")
def get_incident_fhir(iid: str, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    inc = _readable_incident(db, user, iid)
    child = db.get(m.Child, inc.child_id) if inc.child_id else None
    audit(db, "export.fhir", actor_id=user.id, space_id=inc.space_id, child_id=inc.child_id, meta={"incident": iid},
          request=request, commit=True)
    return JSONResponse(incident_bundle(inc, child, labels_for(db, inc.child_id)), media_type="application/fhir+json")


CSV_COLS = ["id", "child_id", "child_external_ref", "child_first_name", "occurred_at", "setting", "location_label",
            "duration_min", "intensity", "outcome", "triggers", "signs", "strategies_helped", "strategies_no_effect",
            "other_children_involved", "adult_wellbeing", "source", "reporter_role", "narrative"]


@router.get("/spaces/{sid}/export/incidents.csv")
def export_csv(sid: str, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    require_member(db, user, sid, FULL_ROLES)
    children = {c.id: c for c in db.scalars(select(m.Child).where(m.Child.space_id == sid)).all()}
    buf = io.StringIO()
    w = csv.writer(buf, delimiter=";")
    w.writerow(CSV_COLS)
    for i in db.scalars(select(m.Incident).where(m.Incident.space_id == sid).order_by(m.Incident.occurred_at)).all():
        c = children.get(i.child_id or "")
        strat = [s for s in i.strategies or [] if isinstance(s, dict)]
        w.writerow([
            i.id, i.child_id or "", c.external_ref if c else "", c.first_name if c else "", iso(i.occurred_at),
            i.setting or "", i.location_label or "", i.duration_min if i.duration_min is not None else "",
            i.intensity if i.intensity is not None else "", i.outcome, "|".join(i.triggers or []), "|".join(i.signs or []),
            "|".join(s["key"] for s in strat if s.get("helped")), "|".join(s["key"] for s in strat if not s.get("helped")),
            int(bool(i.other_children_involved)), i.adult_wellbeing if i.adult_wellbeing is not None else "",
            i.source, i.reporter_role or "", (i.narrative or "").replace("\n", " "),
        ])
    audit(db, "export.csv", actor_id=user.id, space_id=sid, request=request, commit=True)
    return Response("﻿" + buf.getvalue(), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": 'attachment; filename="incidents.csv"'})


@router.get("/spaces/{sid}/export/cards.json")
def export_cards(sid: str, request: Request, user: m.User = Depends(current_user), db: Session = Depends(get_db)):
    require_member(db, user, sid, FULL_ROLES)
    out = []
    for c in db.scalars(select(m.Child).where(m.Child.space_id == sid).order_by(m.Child.first_name)).all():
        card = live_card(db, c.id)
        out.append({"child": child_out(c), "card": {**card_meta(card), "content": card.content} if card else None})
    audit(db, "export.cards", actor_id=user.id, space_id=sid, request=request, commit=True)
    return JSONResponse(out, headers={"Content-Disposition": 'attachment; filename="cards.json"'})
