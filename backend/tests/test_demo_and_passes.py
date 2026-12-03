from app.engine.audience import filter_child, filter_content, filter_context

from .conftest import register


def _demo(client) -> tuple[str, dict]:
    r = client.post("/api/spaces/demo")
    assert r.status_code == 201, r.text
    sid = r.json()["id"]
    kids = client.get(f"/api/spaces/{sid}/children").json()
    leo = next(k for k in kids if k["first_name"] == "Léo")
    return sid, leo


def test_demo_clone_and_card(client):
    register(client, "marc")
    sid, leo = _demo(client)
    kids = client.get(f"/api/spaces/{sid}/children").json()
    assert len(kids) == 80
    assert any(k["first_name"] == "Nolan" for k in kids)
    card = client.get(f"/api/children/{leo['id']}/card").json()
    assert card["audience"] == "full"
    assert card["card"]["status"] == "validated"
    head = card["card"]["content"]["soothers"][0]
    assert head["key"] == "headphones" and head["stats"] == {"tried": 10, "helped": 8}
    assert card["who_to_call"]["oncall"]["phone"]
    # audit trail
    log = client.get(f"/api/spaces/{sid}/audit", params={"action": "card.read"}).json()
    assert log and log[0]["child_id"] == leo["id"]


def test_demo_clone_isolation(make_client):
    a, b = make_client(), make_client()
    register(a, "alice")
    register(b, "bob")
    sid_a, leo_a = _demo(a)
    sid_b, leo_b = _demo(b)
    assert sid_a != sid_b and leo_a["id"] != leo_b["id"]
    assert b.get(f"/api/spaces/{sid_a}/children").status_code == 404
    assert b.get(f"/api/children/{leo_a['id']}/card").status_code == 404
    # B edits own sandbox; A's copy is unchanged
    r = b.put(f"/api/children/{leo_b['id']}/card", json={"content": {"how_to_talk": "Changé par B"}, "status": "validated"})
    assert r.status_code == 200 and r.json()["version"] == 2
    card_a = a.get(f"/api/children/{leo_a['id']}/card").json()
    assert card_a["card"]["version"] == 1
    assert card_a["card"]["content"]["how_to_talk"] != "Changé par B"


def test_pass_create_redeem_read_revoke(make_client):
    issuer, driver = make_client(), make_client()
    register(issuer, "referent")
    register(driver, "chauffeur")
    sid, leo = _demo(issuer)
    issuer.post(f"/api/children/{leo['id']}/context", json={"level": "orange", "tags": ["nuit_difficile"], "free_text": "Audience hier"})

    r = issuer.post("/api/passes", json={"child_ids": [leo["id"]], "audience": "transport", "duration": "48h"})
    assert r.status_code == 201, r.text
    p = r.json()
    assert p["url"].endswith(f"/p/{p['token']}")

    # before redeem: no access
    assert driver.get(f"/api/children/{leo['id']}/card").status_code == 404
    preview = driver.get(f"/api/passes/{p['token']}").json()
    assert preview["children"] == [{"first_name": "Léo"}] and "card" not in preview

    assert driver.post(f"/api/passes/{p['token']}/redeem").status_code == 200
    card = driver.get(f"/api/children/{leo['id']}/card")
    assert card.status_code == 200
    body = card.json()
    assert body["audience"] == "transport"
    assert "diagnosis_note" not in body["child"]
    content = body["card"]["content"]
    assert "triggers" not in content and "team_notes" not in content
    assert content["signs"] and content["soothers"] and content["avoid"]
    assert body["context"]["level"] == "orange" and "free_text" not in body["context"]
    # guest sees the child in their list
    assert [k["id"] for k in driver.get("/api/children").json()] == [leo["id"]]

    # a third account cannot reuse the pass
    third = make_client()
    register(third, "intrus")
    assert third.post(f"/api/passes/{p['token']}/redeem").status_code == 409

    # driver can't create passes
    assert driver.post("/api/passes", json={"child_ids": [leo["id"]], "audience": "transport"}).status_code == 403

    assert issuer.delete(f"/api/passes/{p['id']}").status_code == 200
    r = driver.get(f"/api/children/{leo['id']}/card")
    assert r.status_code == 403
    assert driver.get("/api/children").json() == []
    actions = {e["action"] for e in issuer.get(f"/api/spaces/{sid}/audit").json()}
    assert {"pass.create", "pass.redeem", "pass.revoke", "card.read"} <= actions


CONTENT = {
    "how_to_talk": "Phrases courtes", "link_signal": "prénom", "signs": [1], "soothers": [2], "avoid": [3],
    "bulle": {"label": "x"}, "in_my_words": "moi", "routines": "goûter", "team_notes": "équipe",
    "triggers": [{"key": "noise", "text": "Bruit", "tags": ["sensory"]},
                 {"key": "court", "text": "Juge", "tags": ["justice"]}],
}
CHILD = {"first_name": "Léo", "diagnosis_note": "TDAH", "external_ref": "X1"}


def test_audience_filtering():
    t = filter_content(CONTENT, "transport")
    assert set(t) == {"how_to_talk", "link_signal", "signs", "soothers", "avoid", "bulle", "in_my_words"}
    r = filter_content(CONTENT, "replacement")
    assert [x["key"] for x in r["triggers"]] == ["noise"] and "team_notes" not in r and r["routines"]
    c = filter_content(CONTENT, "camp")
    assert "routines" in c and "triggers" not in c
    f = filter_content(CONTENT, "family")
    assert "team_notes" not in f and len(f["triggers"]) == 2
    assert filter_content(CONTENT, "full") == CONTENT

    assert "diagnosis_note" not in filter_child(CHILD, "transport")
    assert "diagnosis_note" not in filter_child(CHILD, "replacement")
    assert filter_child(CHILD, "replacement", include_diagnosis=True)["diagnosis_note"] == "TDAH"
    assert filter_child(CHILD, "family")["diagnosis_note"] == "TDAH"
    assert "diagnosis_note" not in filter_child(CHILD, "staff")

    ctx = {"level": "orange", "tags": ["nuit_difficile"], "free_text": "secret", "author_name": "Maman"}
    assert "free_text" not in filter_context(ctx, "transport")
    assert filter_context(ctx, "staff")["free_text"] == "secret"
