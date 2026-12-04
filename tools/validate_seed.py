"""Validate the committed seed files (docs/SPEC.md sections 5 and 8.2 T0-C).

Usage: python -I tools/validate_seed.py [seed_dir]
       (default seed_dir: app/backend/CareBridgeApi/Seed, relative to the repo root)

Standard library only. Prints a short report and exits non-zero on any failure.
"""
import datetime as dt
import json
import os
import re
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXPECTED_ROWS = {
    "jeunes": 78, "incidents": 416, "evenements": 472, "unites": 5, "lieux": 13,
    "rythme_hebdomadaire": 166, "equipe": 51, "calendrier": 217, "codes": 88, "dictionnaire": 98,
}
EXCEL_FILES = list(EXPECTED_ROWS) + ["lisezmoi"]
GENERATED_FILES = ["vocab-fr", "personas", "geo", "site-plan", "crisis-script", "memory", "forum-extra"]
DEMO_NOW = dt.datetime(2026, 6, 30, 18, 30)
CODE_COLUMNS = [
    "declencheur_identifie_equipe", "signes_precurseurs_observes", "techniques_desescalade", "contenance_mesures",
    "type_violence_principal", "evolution", "gravite", "intervention_exterieure", "decision_cadre",
]
CODE_KEYS = {"triggerCode", "signCodes", "strategyCodes", "helpedCodes", "outcome", "typeCode", "strategyCode", "evidenceCodes"}
CODE_PATTERN = re.compile(r"\b(?:DEC|PRE|STR|CON|VIO)_[A-Z_]+\b")
WEEKDAYS_FR = ["lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi", "dimanche"]
FORBIDDEN_CODES = {"CON_CONTENANCE_PHYSIQUE_BREF", "CON_ACCOMPAGNEMENT_PHYSIQUE_GUIDAGE", "CON_MEDICAMENT_SI_BESOIN"}


class Report:
    def __init__(self):
        self.failures, self.passes = [], []

    def check(self, ok, label, detail=""):
        (self.passes if ok else self.failures).append(label + (f" ({detail})" if detail else ""))
        return ok


def load(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def split_codes(value):
    return [p.strip() for p in (value or "").split(";") if p.strip()]


def walk_strings(node, key=None):
    """Yield (key, string) for every string in a JSON tree."""
    if isinstance(node, dict):
        for k, v in node.items():
            yield from walk_strings(v, k)
    elif isinstance(node, list):
        for v in node:
            yield from walk_strings(v, key)
    elif isinstance(node, str):
        yield key, node


def retex_ids(incidents):
    """Section 5.7.2 selection of the 8 'retours d'expérience' posts."""
    seen, out = set(), []
    for i in sorted(incidents, key=lambda x: x["id_incident"]):
        if i["evolution"] != "DESESCALADE_REUSSIE" or len(i["recit_libre"] or "") < 250:
            continue
        if i["declencheur_identifie_equipe"] in seen:
            continue
        seen.add(i["declencheur_identifie_equipe"])
        out.append(i["id_incident"])
        if len(out) == 8:
            break
    return out


def main(argv):
    seed = argv[1] if len(argv) > 1 else os.path.join(ROOT, "app", "backend", "CareBridgeApi", "Seed")
    r = Report()

    # 1. Every JSON parses.
    data = {}
    for sub, names in (("excel", EXCEL_FILES), ("generated", GENERATED_FILES)):
        for name in names:
            path = os.path.join(seed, sub, name + ".json")
            try:
                data[name] = load(path)
                r.check(True, f"parse {sub}/{name}.json")
            except Exception as e:  # noqa: BLE001 - report any parse/IO error
                r.check(False, f"parse {sub}/{name}.json", str(e))
    for sub in ("excel", "generated"):
        for fn in sorted(os.listdir(os.path.join(seed, sub))):
            if fn.endswith(".json") and fn[:-5] not in data:
                try:
                    load(os.path.join(seed, sub, fn))
                    r.check(True, f"parse extra {sub}/{fn}")
                except Exception as e:  # noqa: BLE001
                    r.check(False, f"parse extra {sub}/{fn}", str(e))
    if r.failures:
        return finish(r)

    J, I, E, C = data["jeunes"], data["incidents"], data["equipe"], data["codes"]
    jeunes = {j["id_jeune"]: j for j in J}
    staff = {e["id_pro"]: e for e in E}
    codes = {c["code"]: c["famille"] for c in C}
    lieux = {l["lieu_id"] for l in data["lieux"]}
    first_names = sorted({j["prenom_fictif"] for j in J})

    # 2. Row counts.
    for name, n in EXPECTED_ROWS.items():
        r.check(len(data[name]) == n, f"rows {name} = {n}", f"got {len(data[name])}")

    # 3. Vocabulary: one entry per Excel code, identical to docs/data/vocab-fr.json.
    vocab = data["vocab-fr"]
    missing = [c for c, fam in codes.items() if c not in vocab.get(fam, {})]
    r.check(not missing, "vocab-fr has an entry for every Excel code", ", ".join(missing))
    docs_vocab = os.path.join(ROOT, "docs", "data", "vocab-fr.json")
    if os.path.exists(docs_vocab):
        r.check(load(docs_vocab) == vocab, "Seed vocab-fr.json identical to docs/data/vocab-fr.json")
    topics = {t["id"] for t in vocab["FORUM_TOPICS"]}

    # 4. Every code used in generated files exists in codes.json.
    unknown = set()
    for name in GENERATED_FILES:
        if name == "vocab-fr":
            continue
        for key, s in walk_strings(data[name]):
            for tok in CODE_PATTERN.findall(s):
                if tok not in codes:
                    unknown.add(f"{name}:{tok}")
            if key in CODE_KEYS and s and s not in codes:
                unknown.add(f"{name}:{key}={s}")
    for ep in data["geo"]["familyEpisodes"]:
        for col in CODE_COLUMNS:
            for tok in split_codes(ep[col]):
                if tok not in codes:
                    unknown.add(f"geo:{ep['id_incident']}.{col}={tok}")
    r.check(not unknown, "every code in generated files exists in codes.json", ", ".join(sorted(unknown)))
    bad = [f"{n}:{t}" for n in ("crisis-script", "forum-extra", "memory")
           for _, s in walk_strings(data[n]) for t in CODE_PATTERN.findall(s) if t in FORBIDDEN_CODES]
    r.check(not bad, "no physical containment or medication code in crisis script, forum or memory", ", ".join(bad))

    # 5. Demo child.
    axel = J[66]
    r.check(axel["prenom_fictif"] == "Axel" and axel["id_jeune"] == "J067", "jeunes.json[66] is Axel, J067")

    # 6. Personas.
    personas = {p["id"]: p for p in data["personas"]["personas"]}
    r.check(set(personas) == {"nadia", "karim", "valerie"}, "personas are nadia, karim, valerie")
    nadia, karim, valerie = personas.get("nadia", {}), personas.get("karim", {}), personas.get("valerie", {})
    r.check(nadia.get("childIds") == ["J067"] and nadia.get("audience") == "parent" and nadia.get("trainingLevel") == "novice",
            "Nadia: parent of J067, novice")
    kids = karim.get("childIds", [])
    r.check(kids == ["J067", "J043", "J060", "J059"], "Karim's round is J067, J043, J060, J059", str(kids))
    r.check(all(k in jeunes and jeunes[k]["id_unite"] == "JOUR-1" and jeunes[k]["statut_ase"] == "AUCUNE" for k in kids),
            "Karim's 4 children exist, are JOUR-1 and have no ASE placement")
    r.check(karim.get("audience") == "transport" and karim.get("trainingLevel") == "novice", "Karim: transport, novice")
    p10 = [j["id_jeune"] for j in J if j["id_referent"] == "P10"]
    r.check(sorted(valerie.get("childIds", [])) == sorted(p10), f"Valérie's children = the {len(p10)} jeunes with id_referent P10",
            str(valerie.get("childIds")))
    r.check(valerie.get("excelStaffId") == "P10" and staff["P10"]["prenom_fictif"] == valerie.get("firstName")
            and valerie.get("audience") == "referent" and valerie.get("trainingLevel") == "expert",
            "Valérie = Excel P10, referent, expert")
    for p in personas.values():
        missing_fields = [f for f in ("firstName", "roleLabel", "tagline", "audience", "trainingLevel", "avatarSeed", "childIds", "settings")
                          if not p.get(f)]
        r.check(not missing_fields, f"persona {p['id']} has every field", ", ".join(missing_fields))
        r.check(p.get("defaultChildId") in p.get("childIds", []), f"persona {p['id']} default child is one of its children")
    circle = data["personas"]["circle"]["J067"]
    phones = [c["phone"] for c in circle]
    r.check(all(re.fullmatch(r"06 00 00 00 0\d", ph) for ph in phones) and len(set(phones)) == len(phones),
            "circle phones are unique fake 06 00 00 00 0x numbers")
    r.check(all(staff[c["staffId"]]["prenom_fictif"] == c["name"] for c in circle if c.get("staffId")),
            "circle staff contacts match Excel equipe names")
    r.check({c["name"] for c in circle} >= {"Valérie", "Mamie Jo", "Olivier"}, "circle has Valérie, Mamie Jo, Olivier")
    r.check(all(k in jeunes for k in data["personas"]["documents"]), "documents reference existing children")
    for line in data["personas"]["accessJournal"]:
        at = DEMO_NOW - dt.timedelta(minutes=line["minutesBeforeDemoNow"])
        r.check(at.isoformat() == line["at"], f"access journal {line['id']} 'at' matches the demo clock", f"{at.isoformat()} vs {line['at']}")
        if line["actor"].get("staffId"):
            r.check(staff[line["actor"]["staffId"]]["prenom_fictif"] == line["actor"]["name"], f"access journal {line['id']} staff name")

    # 7. Geo: 3 calm + 2 stress zones, 5 consistent family episodes.
    geo = data["geo"]
    kinds = [z["kind"] for z in geo["zones"]]
    r.check(kinds.count("calm") == 3 and kinds.count("stress") == 2, "geo has 3 calm and 2 stress zones", str(kinds))
    zone_ids = {z["id"] for z in geo["zones"]}
    cols = list(I[0].keys())
    eps = geo["familyEpisodes"]
    r.check(len(eps) == 5, "geo has 5 family episodes")
    for ep in eps:
        eid = ep["id_incident"]
        d = dt.date.fromisoformat(ep["date"])
        ok = (list(ep.keys())[: len(cols)] == cols and ep["Source"] == "FAMILLE" and ep["id_jeune"] in jeunes
              and ep["id_unite_jeune"] == jeunes[ep["id_jeune"]]["id_unite"] and ep["mois"] == ep["date"][:7]
              and ep["jour_semaine"] == WEEKDAYS_FR[d.weekday()] and re.fullmatch(r"S[1-9]", ep["creneau"])
              and ep["zoneId"] in zone_ids and isinstance(ep["lat"], float) and isinstance(ep["lng"], float)
              and ep["lieu_id"] is None and eid not in {i["id_incident"] for i in I}
              and all(v is None or isinstance(v, str) for k, v in ep.items() if k in cols))
        r.check(bool(ok), f"family episode {eid} has every Excel column, consistent values")

    # 8. Site plan.
    plan = data["site-plan"]
    places = plan["places"]
    r.check({p["id"] for p in places} == lieux and len(places) == 13, "site plan has the 13 Excel places")
    r.check(all(0 <= p["x"] and p["x"] + p["w"] <= 360 and 0 <= p["y"] and p["y"] + p["h"] <= 520 for p in places),
            "site plan rooms fit the 0 0 360 520 viewBox")
    overlap = [(a["id"], b["id"]) for n, a in enumerate(places) for b in places[n + 1:]
               if a["x"] < b["x"] + b["w"] and b["x"] < a["x"] + a["w"] and a["y"] < b["y"] + b["h"] and b["y"] < a["y"] + a["h"]]
    r.check(not overlap, "site plan rooms do not overlap", str(overlap))
    r.check({p["id"] for p in places if p["kind"] == "outdoor"} == {"L04", "L10", "L13"}, "outdoor places are L04, L10, L13")
    r.check(all(p["icon"] == vocab["LIEU"][p["id"]]["icon"] for p in places), "site plan icons match vocab-fr LIEU")

    # 9. Crisis script and memory.
    cs = data["crisis-script"]
    r.check(len(cs["transcript"]) == 8 and cs["draft"]["minutes"] == 6 and cs["draft"]["triggerCode"] == "DEC_SOIR_COUCHER",
            "crisis script: 8 transcript lines, 6 minutes, bedtime trigger")
    for note in data["memory"]["notes"]:
        created = (DEMO_NOW - dt.timedelta(days=note["daysBeforeDemoNow"])).date().isoformat()
        r.check(created == note["createdOn"] and note["kind"] in ("ai", "parent"), f"memory note {note['id']} date and kind")

    # 10. Forum: topics, authors, overrides, no young person's first name anywhere.
    forum = data["forum-extra"]
    posts = forum["posts"]
    r.check(8 <= len(posts) <= 14, f"forum-extra has about 10 posts ({len(posts)})")
    r.check(all(p["topic"] in topics for p in posts), "forum posts use FORUM_TOPICS ids")
    r.check(any(p["topic"] == "prendre-soin-de-soi" for p in posts), "forum has a 'Prendre soin de soi' thread")
    r.check(any(p["author"]["badge"] == "ancien" for p in posts), "forum has posts by former young people")
    authors = [p["author"] for p in posts] + [rep["author"] for p in posts for rep in p["replies"]]
    r.check(all(a["badge"] in ("parent", "pro", "ancien", "equipe-relais") for a in authors), "forum badges are valid")
    bad_staff = [a["name"] for a in authors if a.get("staffId") and staff.get(a["staffId"], {}).get("prenom_fictif") != a["name"]]
    r.check(not bad_staff, "forum staff authors match Excel equipe", ", ".join(bad_staff))
    bad_valid = [rep["id"] for p in posts for rep in p["replies"]
                 if rep["validatedByPro"] and not (rep["author"].get("staffId") and staff[rep["author"]["staffId"]]["formation_desescalade"] == "OUI")]
    r.check(not bad_valid, "validatedByPro replies come from staff trained in de-escalation", ", ".join(bad_valid))
    expected_retex = retex_ids(I)
    r.check(sorted(forum["overrides"]) == sorted(expected_retex), "overrides cover exactly the 8 section 5.7.2 posts",
            f"expected {expected_retex}")
    r.check(all(o.get("body") and o.get("title") for o in forum["overrides"].values()), "every override has a title and a body")
    hits = set()
    for _, s in walk_strings(forum):
        for name in first_names:
            if re.search(r"(?<![\w])" + re.escape(name) + r"(?![\w])", s):
                hits.add(name)
    r.check(not hits, "no young person's first name in any forum text", ", ".join(sorted(hits)))

    # 11. Key demo facts (sections 1.2, 1.4).
    ax = [i for i in I if i["id_jeune"] == "J067"]
    outcomes = [sum(i["evolution"] == o for i in ax) for o in ("DESESCALADE_REUSSIE", "CRISE_SANS_ATTEINTE", "PASSAGE_A_LACTE")]
    r.check(len(ax) == 22 and outcomes == [12, 3, 7], "Axel: 22 incidents, 12/3/7", f"{len(ax)} {outcomes}")
    ref = sum(i["declencheur_identifie_equipe"] == "DEC_CHANGEMENT_REFERENT" for i in ax)
    r.check(ref == 7 and "DEC_CHANGEMENT_REFERENT" not in split_codes(axel["declencheurs_connus"]),
            "Axel: DEC_CHANGEMENT_REFERENT 7 times and not in his file", str(ref))
    r.check(any(i["parole_du_jeune_debrief"] == "« Je le connais pas, lui. »" for i in ax), "Axel: « Je le connais pas, lui. » in a debrief")
    demo = [i for i in ax if i["date"] == "2026-06-30"]
    r.check(len(demo) == 1 and demo[0]["id_incident"] == "INC0414" and demo[0]["heure"] == "12:13" and demo[0]["lieu_id"] == "L04"
            and demo[0]["evolution"] == "DESESCALADE_REUSSIE" and demo[0]["duree_crise_min"] == "3" and demo[0]["famille_informee"] == "NON",
            "Axel: INC0414, 2026-06-30 12:13, cour, calmed in 3 min, family not informed")

    def strat(rows, code):
        tried = [i for i in rows if code in split_codes(i["techniques_desescalade"])]
        return sum(i["evolution"] == "DESESCALADE_REUSSIE" for i in tried), len(tried)

    r.check(strat(ax, "STR_ANTICIPATION_VISUELLE") == (3, 3), "Axel: STR_ANTICIPATION_VISUELLE 3/3 in the Excel")
    r.check(strat(ax + eps, "STR_ANTICIPATION_VISUELLE") == (5, 5) and strat(ax + eps, "STR_DISTANCE_ESPACE") == (3, 3)
            and strat(ax + eps, "STR_ISOLEMENT_FORCE") == (0, 2),
            "Axel with family episodes: anticipation 5/5, distance 3/3, forced isolation 0/2")

    return finish(r)


def finish(r):
    print(f"Seed validation: {len(r.passes)} checks passed, {len(r.failures)} failed")
    for f in r.failures:
        print("  FAIL " + f)
    if not r.failures:
        print("OK")
    return 1 if r.failures else 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
