"""guidance/next, moment + debrief → stats, incidents/FHIR/exports, tips, oncall, insights, import, RBAC spot checks."""

from .conftest import register


def _demo(client):
    sid = client.post("/api/spaces/demo").json()["id"]
    kids = client.get(f"/api/spaces/{sid}/children").json()
    return sid, next(k for k in kids if k["first_name"] == "Léo"), next(k for k in kids if k["first_name"] == "Nolan")



def test_library_etag(client):
    r = client.get("/api/guidance/library")
    assert r.status_code == 200 and len(r.json()["cards"]) > 20
    etag = r.headers["etag"]
    assert client.get("/api/guidance/library", headers={"If-None-Match": etag}).status_code == 304


def test_guidance_next_generic_and_child(client):
    r = client.post("/api/guidance/next", json={"level": "yellow", "lien": "yes", "age_band": "7-10", "setting": "home"})
    assert r.status_code == 200, r.text
    out = r.json()
    assert out["next"] and len(out["alternates"]) == 2 and out["safety"]["active"] is False

    register(client, "guide")
    sid, leo, _ = _demo(client)
    out = client.post("/api/guidance/next", json={"level": "orange", "lien": "yes", "setting": "transport",
                                                   "child_id": leo["id"]}).json()
    assert out["next"]["key"].startswith("child:") and "Léo" in out["next"]["why"]
    assert out["link_signal"] == "Il répond quand on dit son prénom"
    # avoid[] of Léo has 'touch' → hand_on_shoulder never proposed
    keys = [out["next"]["key"]] + [a["key"] for a in out["alternates"]]
    assert "hand_on_shoulder" not in keys
    red = client.post("/api/guidance/next", json={"level": "red", "lien": "no", "child_id": leo["id"]}).json()
    assert red["safety"]["active"] and red["safety"]["numbers"] == ["15", "17", "112"]
    # Mot du jour tag known by the engine
    client.post(f"/api/children/{leo['id']}/context", json={"level": "orange", "tags": ["douleur_malade"]})
    ctx = client.post("/api/guidance/next", json={"level": "orange", "lien": "yes", "child_id": leo["id"],
                                                   "already_shown": ["child:headphones", "child:walk_side", "child:special_topic"]}).json()
    whys = " ".join(i["why"] for i in [ctx["next"], *ctx["alternates"]])
    assert "douleur ou maladie" in whys


def test_smoke_moment_debrief_updates_stats(client):
    register(client, "chauffeur")
    sid, leo, _ = _demo(client)
    card = client.get(f"/api/children/{leo['id']}/card").json()
    head = card["card"]["content"]["soothers"][0]
    assert head["stats"] == {"tried": 10, "helped": 8}

    r = client.post("/api/moments", json={"client_id": "cli-1", "child_id": leo["id"], "age_band": "11-14", "setting": "transport"})
    assert r.status_code == 201, r.text
    mid = r.json()["id"]
    # idempotent create
    assert client.post("/api/moments", json={"client_id": "cli-1", "child_id": leo["id"]}).json()["id"] == mid
    evs = [{"at": "2026-12-03T08:00:00Z", "type": "level", "payload": {"value": "orange"}},
           {"at": "2026-12-03T08:00:05Z", "type": "card_shown", "payload": {"key": "child:headphones"}},
           {"at": "2026-12-03T08:01:00Z", "type": "helped", "payload": {"key": "child:headphones"}}]
    assert client.post(f"/api/moments/{mid}/events", json=evs).json() == {"accepted": 3, "total": 3}
    assert client.post(f"/api/moments/{mid}/events", json=evs).json() == {"accepted": 0, "total": 3}

    body = {"outcome": "deescalated", "duration_min": 6, "helped": ["child:headphones"],
            "tried": ["child:headphones", "lower_voice"],
            "strategies": [{"key": "child:headphones", "helped": True}, {"key": "lower_voice", "helped": False}],
            "triggers": ["loud_noise"], "wellbeing": 4, "narrative": "Casque, puis calme.", "timeline": evs}
    r = client.post(f"/api/moments/{mid}/debrief", json=body)
    assert r.status_code == 200, r.text
    d = r.json()
    assert d["incident"]["outcome"] == "deescalated" and d["incident"]["intensity"] == 3
    assert d["strategy_stats"]["headphones"] == {"tried": 11, "helped": 9}
    assert d["strategy_stats"]["lower_voice"]["tried"] >= 1
    # replay is idempotent
    again = client.post(f"/api/moments/{mid}/debrief", json=body).json()
    assert again["incident"]["id"] == d["incident"]["id"] and again["strategy_stats"]["headphones"]["tried"] == 11

    card = client.get(f"/api/children/{leo['id']}/card").json()
    assert card["card"]["content"]["soothers"][0]["stats"] == {"tried": 11, "helped": 9}

    incs = client.get(f"/api/children/{leo['id']}/incidents").json()
    assert incs[0]["id"] == d["incident"]["id"] or any(i["id"] == d["incident"]["id"] for i in incs)
    fhir = client.get(f"/api/incidents/{d['incident']['id']}/fhir").json()
    assert fhir["resourceType"] == "Bundle" and fhir["type"] == "collection"
    kinds = [e["resource"]["resourceType"] for e in fhir["entry"]]
    assert {"Patient", "Observation", "Procedure", "Encounter"} <= set(kinds)
    csv = client.get(f"/api/spaces/{sid}/export/incidents.csv")
    assert csv.status_code == 200 and csv.text.count("\n") > 300
    cards = client.get(f"/api/spaces/{sid}/export/cards.json").json()
    assert len(cards) == 80


def test_moment_without_child_and_foreign_moment(make_client):
    a, b = make_client(), make_client()
    register(a, "anon")
    register(b, "other")
    mid = a.post("/api/moments", json={"age_band": "7-10", "setting": "outdoor"}).json()["id"]
    assert b.post(f"/api/moments/{mid}/debrief", json={"outcome": "unknown"}).status_code == 404
    r = a.post(f"/api/moments/{mid}/debrief", json={"outcome": "unknown", "wellbeing": 2})
    assert r.status_code == 200 and r.json()["incident"] is None


def test_rbac_guest_staff(make_client):
    ref, driver, staff = make_client(), make_client(), make_client()
    register(ref, "ref")
    register(driver, "driver")
    register(staff, "staff")
    sid, leo, nolan = _demo(ref)
    p = ref.post("/api/passes", json={"child_ids": [leo["id"]], "audience": "transport", "duration": "48h"}).json()
    assert driver.post(f"/api/passes/{p['token']}/redeem").status_code == 200
    # guest: Mode Relais + debrief OK, incidents/insights/export no
    out = driver.post("/api/guidance/next", json={"level": "yellow", "lien": "yes", "child_id": leo["id"]}).json()
    assert out["next"]["key"].startswith("child:")
    mid = driver.post("/api/moments", json={"child_id": leo["id"], "setting": "transport"}).json()["id"]
    assert driver.post(f"/api/moments/{mid}/debrief", json={"outcome": "deescalated", "helped": ["walk_side"]}).status_code == 200
    assert driver.get(f"/api/children/{leo['id']}/incidents").status_code == 403
    assert driver.post("/api/guidance/next", json={"child_id": nolan["id"]}).status_code in (403, 404)
    assert driver.get(f"/api/spaces/{sid}/insights").status_code == 403
    assert driver.get(f"/api/spaces/{sid}/export/incidents.csv").status_code == 403
    assert driver.get(f"/api/spaces/{sid}/oncall/now").status_code == 200
    # staff via invite: reads incidents, no insights
    code = ref.post(f"/api/spaces/{sid}/invites", json={"role": "staff"}).json()["code"]
    assert staff.post("/api/spaces/join", json={"code": code}).status_code in (200, 201)
    assert staff.get(f"/api/children/{leo['id']}/incidents").status_code == 200
    assert staff.get(f"/api/spaces/{sid}/insights").status_code == 403
    assert staff.put(f"/api/spaces/{sid}/oncall", json={"slots": []}).status_code == 403


def test_insights_oncall_tips_trips_synthesis(client):
    register(client, "referente")
    sid, leo, nolan = _demo(client)
    ins = client.get(f"/api/spaces/{sid}/insights").json()
    assert ins["heatmap"] and ins["by_setting"] and 0 < ins["before_tipping_rate"] < 1
    assert ins["strategy_effect"] and all(s["n"] >= 5 for s in ins["strategy_effect"])
    assert "wellbeing_trend" in ins and "stale_cards" in ins

    slots = client.put(f"/api/spaces/{sid}/oncall", json={"slots": [
        {"name": "Tout le temps", "phone": "0611111111", "weekdays": [0, 1, 2, 3, 4, 5, 6], "start_time": "00:00", "end_time": "23:59"}]}).json()
    assert len(slots) == 1
    assert client.get(f"/api/spaces/{sid}/oncall/now").json()["phone"] == "0611111111"

    tips = client.get("/api/tips", params={"age": "7-10", "setting": "transport"}).json()
    assert tips and all(t["status"] == "validated" or t["can_validate"] for t in tips)
    t = client.post("/api/tips", json={"text": "Proposer une gorgée d'eau fraîche.", "space_id": sid, "settings": ["transport"]}).json()
    assert t["status"] == "pending"
    assert client.post(f"/api/tips/{t['id']}/vote").json()["helped_count"] == 1
    assert client.post(f"/api/tips/{t['id']}/vote").json()["helped_count"] == 1
    assert client.post(f"/api/tips/{t['id']}/validate").json()["status"] == "validated"

    trip = client.post("/api/trips", json={"space_id": sid, "name": "Tournée nord", "child_ids": [leo["id"], nolan["id"]]}).json()
    brief = client.get(f"/api/trips/{trip['id']}/brief").json()
    assert len(brief["children"]) == 2 and brief["pair_cautions"][0]["incidents"] >= 2
    assert "diagnosis_note" not in brief["children"][0]["child"]

    r = client.post(f"/api/children/{leo['id']}/card/synthesize")
    assert r.status_code == 201, r.text
    d = r.json()
    assert d["status"] == "draft" and d["source"] == "synthesis" and d["evidence"]["incidents"] > 0
    assert any(s["key"] == "headphones" for s in d["content"]["soothers"])


PROFILES = """id_enfant;prenom;nom;age;communication;ce_qui_apaise;a_eviter;declencheurs
P1;Inès;Durand;9;peu de mots;casque anti-bruit|balle sensorielle;toucher l'épaule;bruit fort|attente
P2;Sami;K;13;verbal;marcher à côté;menace de punition;changement de programme
"""
INCIDENTS = """id_enfant;date;heure;lieu;duree;intensite;issue;strategies_efficaces;strategies_sans_effet;declencheurs;signes;recit
P1;02/12/2026;08:10;minibus;5;2;apaisé;casque;voix basse;bruit;se bouche les oreilles;Casque mis, calme.
P1;01/12/2026;17:30;domicile;10;3;crise;;voix basse;attente;balancement;
P1;30/11/2026;08:05;taxi;4;2;désescalade;casque;;bruit;;
P2;29/11/2026;14:00;sortie;15;3;crise;;truc bizarre;changement;tape du pied;
P9;29/11/2026;14:00;sortie;15;3;crise;;;;;inconnu
"""


def test_import_csv(client):
    register(client, "importeur")
    sid = client.post("/api/spaces", json={"name": "Structure test"}).json()["id"]
    r = client.post(f"/api/spaces/{sid}/import", files={
        "profiles": ("profils.csv", PROFILES.encode(), "text/csv"),
        "incidents": ("incidents.csv", INCIDENTS.encode(), "text/csv"),
    })
    assert r.status_code == 200, r.text
    rep = r.json()
    assert rep["children_created"] == 2 and rep["incidents_created"] == 4 and rep["incidents_skipped"] == 1
    assert rep["cards_synthesized"] == 2
    assert "truc bizarre" in rep["unmapped_values"]["strategies_no_effect"]
    kids = client.get(f"/api/spaces/{sid}/children").json()
    ines = next(k for k in kids if k["first_name"] == "Inès")
    assert ines["communication_mode"] == "few_words"
    card = client.get(f"/api/children/{ines['id']}/card").json()["card"]
    assert card["status"] == "draft"
    soothers = card["content"]["soothers"]
    assert soothers[0]["key"] == "headphones" and soothers[0]["stats"] == {"tried": 2, "helped": 2}
    incs = client.get(f"/api/children/{ines['id']}/incidents").json()
    assert {i["setting"] for i in incs} == {"transport", "home"}
