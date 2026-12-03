"""Draft Carte Relais synthesis from incident history (docs/01-product.md, 02-technical §7).

Pure: synthesize(child, incidents, stats, labels, base) -> {"content": {...}, "evidence": {...}}
- soothers: strategies that helped at least twice with a smoothed success rate ≥ 0.5
- avoid: strategies tried ≥ 3 times with a rate < 0.3 (kept as "avoid" with the key as tag)
- triggers / signs: most frequent keys
Existing human-written items in `base` are kept; new items are appended (no duplicates by key).
Every proposed item carries an `evidence` string so the reviewer sees why it was suggested.
"""
from __future__ import annotations

from collections import Counter

HOW_TO_TALK = {
    "verbal": "Phrases courtes, ton calme. Annoncez ce que vous allez faire.",
    "few_words": "Peu de mots, un seul message à la fois. Laissez du temps pour répondre.",
    "non_verbal": "Parlez peu. Montrez plutôt que d'expliquer. Observez ses gestes.",
    "pictos": "Utilisez ses pictogrammes : une image = une étape.",
}
DEFAULT_LINK_SIGNAL = "Il/elle vous regarde encore ou répond à son prénom"


def _label(key: str, labels: dict[str, str]) -> str:
    return labels.get(key) or key.replace("_", " ").capitalize()


def synthesize(child: dict, incidents: list[dict], stats: dict[str, dict] | None = None,
               labels: dict[str, str] | None = None, base: dict | None = None) -> dict:
    labels = labels or {}
    base = dict(base or {})
    n_inc = len(incidents)

    # strategy stats from incidents unless provided
    if stats is None:
        stats = {}
        for i in incidents:
            for s in i.get("strategies") or []:
                if isinstance(s, dict) and s.get("key"):
                    st = stats.setdefault(s["key"], {"tried": 0, "helped": 0})
                    st["tried"] += 1
                    st["helped"] += int(bool(s.get("helped")))

    ranked = sorted(
        ((k, v.get("tried", 0), v.get("helped", 0)) for k, v in stats.items()),
        key=lambda x: (-(x[2] + 1) / (x[1] + 2), -x[1], x[0]),
    )
    soothers, avoid = [], []
    for key, tried, helped in ranked:
        rate = (helped + 1) / (tried + 2)
        if helped >= 2 and rate >= 0.5 and len(soothers) < 4:
            soothers.append({"key": key, "text": _label(key, labels),
                             "evidence": f"a aidé {helped} fois sur {tried}"})
        elif tried >= 3 and helped / tried < 0.3 and len(avoid) < 3:
            avoid.append({"key": key, "text": f"Éviter : {_label(key, labels).rstrip('.')}", "tags": [key],
                          "evidence": f"sans effet {tried - helped} fois sur {tried}"})

    trig = Counter(t for i in incidents for t in (i.get("triggers") or []))
    triggers = [{"key": k, "text": _label(k, labels), "evidence": f"noté dans {n} incident(s) sur {n_inc}"}
                for k, n in trig.most_common(4) if n >= 2 or n_inc < 4]
    sign_c = Counter(s for i in incidents for s in (i.get("signs") or []))
    signs = [{"key": k, "text": _label(k, labels), "order": idx + 1, "evidence": f"observé {n} fois"}
             for idx, (k, n) in enumerate(sign_c.most_common(4))]

    def merge(field: str, new: list[dict]) -> list:
        cur = list(base.get(field) or [])
        have = {c.get("key") for c in cur if isinstance(c, dict)} | {c for c in cur if isinstance(c, str)}
        return cur + [n for n in new if n["key"] not in have]

    content = dict(base)
    content["soothers"] = merge("soothers", soothers)
    content["avoid"] = merge("avoid", avoid)
    content["triggers"] = merge("triggers", triggers)
    content["signs"] = merge("signs", signs)
    content.setdefault("bulle", {})
    if not content.get("how_to_talk"):
        content["how_to_talk"] = HOW_TO_TALK.get(child.get("communication_mode") or "verbal", HOW_TO_TALK["verbal"])
    if not content.get("link_signal"):
        content["link_signal"] = DEFAULT_LINK_SIGNAL

    outcomes = Counter(i.get("outcome") for i in incidents)
    settings = Counter(i.get("setting") for i in incidents if i.get("setting"))
    evidence = {
        "incidents": n_inc,
        "deescalated": outcomes.get("deescalated", 0),
        "tipped": outcomes.get("tipped", 0),
        "top_settings": [{"setting": k, "count": n} for k, n in settings.most_common(3)],
        "proposed": {"soothers": len(soothers), "avoid": len(avoid), "triggers": len(triggers), "signs": len(signs)},
        "note": "Brouillon généré à partir de l'historique : à relire et valider par un·e référent·e ou un parent.",
    }
    return {"content": content, "evidence": evidence}
