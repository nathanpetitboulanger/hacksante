"""Relais guidance engine (docs/02-technical.md §5).

Pure, deterministic, explainable. No ORM imports: everything is plain dicts so
the exact same logic can be mirrored in TypeScript (frontend/src/engine/guidance.ts)
and checked against shared/engine_cases.json.

decide(input, library, card, stats, context) -> {
    next, alternates[], safety, adult_care, link_signal
}
Each item: {key, text, subline, icon, why, source}.

Input:
    age_band: "4-6" | "7-10" | "11-14" | "15-18" | None
    level: "yellow" | "orange" | "red"          (default "yellow")
    lien: "yes" | "no" | None
    setting: "transport" | "home" | "institution" | "camp" | "outdoor" | None
    vehicle_moving: bool
    already_shown: [key], no_effect: [key]
Library card: guidance_cards columns (key, text, subline, icon, levels, lien,
    age_bands, settings, tags, conflicts_with, source, source_ref, status, weight).
    Cards tagged "safety" form the safety pool; "adult_care" cards are only used
    for the adult-care slot. Promote tips with tips_to_cards() and append them.
Card (child's live card content, may be None):
    {first_name?, link_signal?, soothers: [{key, text, icon?, subline?} | str],
     avoid: [{text?, tags?: [str], tag?: str, key?: str} | str]}
Stats: {strategy_key: {"tried": int, "helped": int}}
Context (Mot du jour, may be None): {level?, tags: [str]}
"""

from __future__ import annotations

SAFETY_TAG = "safety"
ADULT_CARE_TAG = "adult_care"
PULL_OVER_KEY = "pull_over"
FALLBACK_KEY = "call_referent"
TIP_PROMOTION_MIN_HELPED = 5
EMERGENCY_NUMBERS = ["15", "17", "112"]
DEFAULT_LINK_SIGNAL = "Il/elle vous regarde encore ?"

AGE_LABELS = {"4-6": "4–6 ans", "7-10": "7–10 ans", "11-14": "11–14 ans", "15-18": "15–18 ans"}
SETTING_LABELS = {
    "transport": "transport",
    "home": "domicile",
    "institution": "structure",
    "camp": "séjour",
    "outdoor": "extérieur",
}
# Mot du jour tag -> card tags it boosts, and the FR reason shown in "why".
CONTEXT_TAG_MAP = {
    "nuit_difficile": ["sensory", "low_demand", "rest"],
    "douleur_malade": ["sensory", "low_demand", "rest"],
    "changement_routine": ["predictability", "explain"],
    "evenement_familial": ["low_demand", "presence", "validation"],
    "traitement_modifie": ["low_demand", "sensory"],
    "deja_crise": ["distance", "low_demand", "space"],
}
CONTEXT_LABELS = {
    "nuit_difficile": "nuit difficile signalée ce matin",
    "douleur_malade": "douleur ou maladie signalée",
    "changement_routine": "changement de routine signalé",
    "evenement_familial": "événement familial signalé",
    "traitement_modifie": "traitement modifié signalé",
    "deja_crise": "déjà une crise aujourd'hui",
}


def _list(v) -> list:
    return list(v) if isinstance(v, (list, tuple)) else []


def _matches(values: list, wanted) -> bool:
    """Empty list or 'any' matches everything; a missing input value matches everything."""
    if wanted is None or len(values) == 0 or "any" in values:
        return True
    return wanted in values


def _card_matches(c: dict, level: str, lien, age_band, setting) -> bool:
    if c.get("status", "validated") != "validated":
        return False
    if level not in _list(c.get("levels")):
        return False
    card_lien = c.get("lien") or "any"
    if lien is not None and card_lien != "any" and card_lien != lien:
        return False
    if not _matches(_list(c.get("age_bands")), age_band):
        return False
    if not _matches(_list(c.get("settings")), setting):
        return False
    return True


def _avoid_tags(card: dict | None) -> list:
    out: list = []
    if not card:
        return out
    for a in _list(card.get("avoid")):
        if isinstance(a, str):
            tags = [a]
        elif isinstance(a, dict):
            tags = _list(a.get("tags"))
            for f in ("tag", "key"):
                if isinstance(a.get(f), str):
                    tags.append(a[f])
        else:
            tags = []
        for t in tags:
            if t not in out:
                out.append(t)
    return out


def _soothers(card: dict | None) -> list:
    out: list = []
    if not card:
        return out
    for i, s in enumerate(_list(card.get("soothers"))):
        if isinstance(s, str):
            out.append({"key": "s" + str(i), "text": s})
        elif isinstance(s, dict) and s.get("text"):
            item = dict(s)
            if not item.get("key"):
                item["key"] = "s" + str(i)
            out.append(item)
    return out


def _stat(stats: dict | None, key: str) -> tuple[int, int]:
    s = (stats or {}).get(key) or {}
    return int(s.get("tried") or 0), int(s.get("helped") or 0)


def _general_why(c: dict, age_band, setting) -> str:
    if c.get("source") == "tip":
        parts = ["Savoir d'expérience"]
        if c.get("subline"):
            parts.append(c["subline"])
        return " · ".join(parts)
    parts = ["Recommandation générale"]
    if age_band in AGE_LABELS:
        parts.append(AGE_LABELS[age_band])
    if setting in SETTING_LABELS:
        parts.append(SETTING_LABELS[setting])
    return " · ".join(parts)


def _item(c: dict, why: str, key: str | None = None, source: str | None = None) -> dict:
    return {
        "key": key if key is not None else c["key"],
        "text": c["text"],
        "subline": c.get("subline"),
        "icon": c.get("icon"),
        "why": why,
        "source": source if source is not None else c.get("source"),
    }


def tips_to_cards(tips: list) -> list:
    """Validated tips with helped_count >= 5 become pool cards (key 'tip:<id>')."""
    out = []
    for t in tips or []:
        if t.get("status") != "validated" or int(t.get("helped_count") or 0) < TIP_PROMOTION_MIN_HELPED:
            continue
        out.append({
            "key": "tip:" + str(t["id"]),
            "text": t["text"],
            "subline": t.get("author_badge"),
            "icon": "💡",
            "levels": _list(t.get("levels")),
            "lien": "any",
            "age_bands": _list(t.get("age_bands")),
            "settings": _list(t.get("settings")),
            "tags": ["tip"],
            "conflicts_with": _list(t.get("conflicts_with")),
            "source": "tip",
            "source_ref": t.get("source_url"),
            "status": "validated",
            # 1.0 .. 3.0 depending on how many adults it helped
            "weight": 1 + min(int(t.get("helped_count") or 0), 20) / 10,
        })
    return out


def decide(input: dict, library: list, card: dict | None = None, stats: dict | None = None,
           context: dict | None = None) -> dict:
    inp = input or {}
    level = inp.get("level") or "yellow"
    lien = inp.get("lien")
    age_band = inp.get("age_band")
    setting = inp.get("setting")
    excluded: list = []
    for k in _list(inp.get("already_shown")) + _list(inp.get("no_effect")):
        if k not in excluded:
            excluded.append(k)

    # 1. Safety override
    safety_active = level == "red" or lien == "no"
    reason = "danger" if level == "red" else ("no_lien" if lien == "no" else None)
    safety = {
        "active": safety_active,
        "reason": reason,
        "numbers": list(EMERGENCY_NUMBERS) if safety_active else [],
    }

    validated = [c for c in library if c.get("status", "validated") == "validated"]
    by_key = {}
    for c in validated:
        if c["key"] not in by_key:
            by_key[c["key"]] = c

    # 2. Candidate pool
    pool = [
        c for c in validated
        if ADULT_CARE_TAG not in _list(c.get("tags")) and c["key"] != PULL_OVER_KEY
        and _card_matches(c, level, lien, age_band, setting)
    ]
    if safety_active:
        pool = [c for c in pool if SAFETY_TAG in _list(c.get("tags"))]

    # 3. Child layer
    first_name = (card or {}).get("first_name") or "cet enfant"
    avoid = _avoid_tags(card)
    soothers = [] if safety_active else _soothers(card)
    soother_keys = [s["key"] for s in soothers]
    pool = [
        c for c in pool
        if not any(t in avoid for t in _list(c.get("conflicts_with"))) and c["key"] not in soother_keys
    ]

    ctx_tags = _list((context or {}).get("tags"))

    def context_reason(card_tags: list):
        for t in ctx_tags:
            boosted = [t] + CONTEXT_TAG_MAP.get(t, [])
            if any(b in card_tags for b in boosted):
                return CONTEXT_LABELS.get(t, t)
        return None

    # 4. Score
    scored = []  # (score, key, item)
    for i, s in enumerate(soothers):
        key = "child:" + s["key"]
        if key in excluded or s["key"] in excluded:
            continue
        if any(t in avoid for t in _list(s.get("conflicts_with"))):
            continue
        tried, helped = _stat(stats, s["key"])
        rate = (helped + 1) / (tried + 2)
        ctx = context_reason(_list(s.get("tags")))
        base = s.get("weight") if isinstance(s.get("weight"), (int, float)) else 2 - 0.1 * i
        score = base + 2 * 1 + 1.5 * rate + 0.5 * (1 if ctx else 0)
        parts = ["Spécifique à " + first_name]
        if tried > 0:
            parts.append("a aidé " + str(helped) + " fois sur " + str(tried))
        if ctx:
            parts.append("Retenu car : " + ctx)
        scored.append((score, key, _item(s, " · ".join(parts), key=key, source="child_card")))

    for c in pool:
        if c["key"] in excluded:
            continue
        tried, helped = _stat(stats, c["key"])
        rate = (helped + 1) / (tried + 2)
        ctx = context_reason(_list(c.get("tags")))
        w = c.get("weight")
        base = w if isinstance(w, (int, float)) else 1
        score = base + 2 * 0 + 1.5 * rate + 0.5 * (1 if ctx else 0)
        parts = [_general_why(c, age_band, setting)]
        if tried > 0:
            parts.append("a aidé " + str(helped) + " fois sur " + str(tried))
        if ctx:
            parts.append("Retenu car : " + ctx)
        scored.append((score, c["key"], _item(c, " · ".join(parts))))

    # 5. Sort (score desc, key asc), pin pull_over if the vehicle is moving
    scored.sort(key=lambda x: (-x[0], x[1]))
    items = [x[2] for x in scored]

    pinned = None
    if setting == "transport" and inp.get("vehicle_moving") and PULL_OVER_KEY in by_key \
            and PULL_OVER_KEY not in excluded:
        pinned = _item(by_key[PULL_OVER_KEY], "Véhicule en mouvement : d'abord s'arrêter")
        items = [it for it in items if it["key"] != PULL_OVER_KEY]
        items = [pinned] + items

    if not items and FALLBACK_KEY in by_key and FALLBACK_KEY not in excluded:
        items = [_item(by_key[FALLBACK_KEY], "Il est temps d'appeler un humain")]

    nxt = items[0] if items else None
    alternates = items[1:3]

    # 6. Adult care every 3 steps (step = number of instructions already handled + 1)
    step = len(excluded) + 1
    adult_care = None
    if step % 3 == 0:
        ac_pool = [
            c for c in validated
            if ADULT_CARE_TAG in _list(c.get("tags")) and _card_matches(c, level, None, age_band, setting)
        ]
        ac_pool.sort(key=lambda c: (-(c.get("weight") if isinstance(c.get("weight"), (int, float)) else 1), c["key"]))
        if ac_pool:
            c = ac_pool[(step // 3 - 1) % len(ac_pool)]
            adult_care = _item(c, "Pour vous, l'adulte : vous comptez aussi")

    link_signal = (card or {}).get("link_signal") or DEFAULT_LINK_SIGNAL

    return {
        "next": nxt,
        "alternates": alternates,
        "safety": safety,
        "adult_care": adult_care,
        "link_signal": link_signal,
    }
