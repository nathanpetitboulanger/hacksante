"""Team insights (admin/referent) — docs/02-technical.md §9."""
from __future__ import annotations

from collections import Counter, defaultdict
from datetime import timedelta, timezone

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from ..db import get_db, utcnow
from ..security import FULL_ROLES, current_user, require_member
from ..services import TZ
from .incidents import labels_for

router = APIRouter(tags=["insights"])

STALE_DAYS = 90
MIN_STRATEGY_N = 5


@router.get("/spaces/{sid}/insights")
def insights(sid: str, days: int = 180, user: m.User = Depends(current_user), db: Session = Depends(get_db)) -> dict:
    require_member(db, user, sid, FULL_ROLES)
    now = utcnow()
    since = now - timedelta(days=max(7, min(days, 730)))
    incs = db.scalars(select(m.Incident).where(m.Incident.space_id == sid, m.Incident.occurred_at >= since)).all()
    labels = labels_for(db)
    # soother labels from every live card in the space (cheap enough at demo scale)
    for card in db.scalars(select(m.Card).where(m.Card.space_id == sid, m.Card.status == "validated")).all():
        for it in (card.content or {}).get("soothers") or []:
            if isinstance(it, dict) and it.get("key") and it.get("text"):
                labels.setdefault(it["key"], it["text"])

    heat: Counter = Counter()
    by_setting: Counter = Counter()
    by_trigger: Counter = Counter()
    strat: dict[str, list[int]] = defaultdict(lambda: [0, 0])
    weekly: dict[str, list[int]] = defaultdict(list)
    known = deesc = 0
    for i in incs:
        local = i.occurred_at.replace(tzinfo=timezone.utc).astimezone(TZ)
        heat[(local.weekday(), local.hour)] += 1
        by_setting[i.setting or "inconnu"] += 1
        for t in i.triggers or []:
            by_trigger[t] += 1
        if i.outcome in ("deescalated", "tipped"):
            known += 1
            deesc += i.outcome == "deescalated"
        for s in i.strategies or []:
            if isinstance(s, dict) and s.get("key"):
                strat[s["key"]][0] += 1
                strat[s["key"]][1] += int(bool(s.get("helped")))
        if i.adult_wellbeing:
            y, w, _ = local.isocalendar()
            weekly[f"{y}-S{w:02d}"].append(i.adult_wellbeing)

    strategy_effect = sorted(
        ({"key": k, "label": labels.get(k, k.replace("_", " ")), "n": n, "helped": h, "rate": round(h / n, 3)}
         for k, (n, h) in strat.items() if n >= MIN_STRATEGY_N),
        key=lambda d: (-d["rate"], -d["n"]),
    )[:15]

    # stale cards: no validated card, validated long ago, or several tips-over since validation
    stale = []
    children = db.scalars(select(m.Child).where(m.Child.space_id == sid)).all()
    lives: dict[str, m.Card] = {}
    for c in db.scalars(select(m.Card).where(m.Card.space_id == sid, m.Card.status == "validated")).all():
        if c.child_id not in lives or c.version > lives[c.child_id].version:
            lives[c.child_id] = c
    tipped_after: Counter = Counter()
    for i in incs:
        lc = lives.get(i.child_id or "")
        if i.outcome == "tipped" and lc and lc.validated_at and i.occurred_at > lc.validated_at:
            tipped_after[i.child_id] += 1
    for ch in children:
        lc = lives.get(ch.id)
        reason = None
        if not lc:
            reason = "Pas encore de carte validée"
        elif tipped_after[ch.id] >= 3:
            reason = f"{tipped_after[ch.id]} bascules depuis la dernière validation"
        elif lc.validated_at and (now - lc.validated_at).days > STALE_DAYS:
            reason = f"Carte non revue depuis {(now - lc.validated_at).days} jours"
        if reason:
            stale.append({"child_id": ch.id, "first_name": ch.first_name, "reason": reason,
                          "tipped_since": tipped_after[ch.id]})
    stale.sort(key=lambda d: -d["tipped_since"])

    return {
        "period_days": (now - since).days,
        "incident_count": len(incs),
        "heatmap": [{"weekday": wd, "hour": h, "count": n} for (wd, h), n in sorted(heat.items())],
        "by_setting": [{"setting": k, "count": n} for k, n in by_setting.most_common()],
        "by_trigger": [{"trigger": labels.get(k, k), "key": k, "count": n} for k, n in by_trigger.most_common(10)],
        "before_tipping_rate": round(deesc / known, 3) if known else None,
        "strategy_effect": strategy_effect,
        "stale_cards": stale,
        "wellbeing_trend": [{"week": k, "avg": round(sum(v) / len(v), 2), "n": len(v)} for k, v in sorted(weekly.items())][-12:],
    }
