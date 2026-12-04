#!/usr/bin/env bash
# Acceptance checks for task B4 (collecting and forum APIs, docs/SPEC.md §8.2).
#
#   scripts/check-b4.sh http://localhost:5105
#
# Talks to a running API (any base URL, no /api suffix). Creates a few records (one evening
# feedback, crisis sessions, one episode, a forum post and reply, a memory note), so run it on a
# demo database you can reset. Exits non-zero when a check fails. Needs python3 (stdlib only).
set -euo pipefail

BASE="${1:-http://localhost:5105}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
JEUNES="$ROOT/app/backend/CareBridgeApi/Seed/excel/jeunes.json"

exec python3 -I - "$BASE" "$JEUNES" <<'PY'
import json, re, sys, urllib.error, urllib.request

base, jeunes_path = sys.argv[1].rstrip("/"), sys.argv[2]
failures, passed = [], 0


def call(method, path, persona=None, body=None):
    data = None if body is None else json.dumps(body).encode()
    req = urllib.request.Request(base + "/api" + path, data=data, method=method)
    req.add_header("Accept", "application/json")
    if data is not None:
        req.add_header("Content-Type", "application/json")
    if persona:
        req.add_header("X-Persona", persona)
    try:
        with urllib.request.urlopen(req, timeout=30) as r:
            raw = r.read()
            return r.status, (json.loads(raw) if raw else None)
    except urllib.error.HTTPError as e:
        raw = e.read()
        try:
            return e.code, json.loads(raw)
        except Exception:
            return e.code, raw.decode(errors="replace")


def check(name, ok, detail=""):
    global passed
    if ok:
        passed += 1
        print(f"  ok   {name}")
    else:
        failures.append(name)
        print(f"  FAIL {name} {detail}")


def episodes_count():
    """Axel's episode count: B2 insights when available, else the incident count of /health."""
    st, ins = call("GET", "/children/J067/insights", "nadia")
    if st == 200:
        return "insights", ins["kpis"]["episodes"]
    st, h = call("GET", "/health")
    return "health", h["counts"]["incidents"]


print(f"B4 checks against {base}")
st, health = call("GET", "/health")
check("health ok", st == 200 and health.get("status") == "ok", health)

# ---------------------------------------------------------------- Evening feedback
print("Retour du soir")
fb = {"date": "2026-06-30", "mood": 3, "tiredSlots": ["S5", "S7"], "lowMoment": "small", "lowSlot": "S4",
      "sleep": "medium", "tags": ["DEC_CHANGEMENT_REFERENT"], "helped": ["STR_ANTICIPATION_VISUELLE"],
      "note": "Il était fatigué en rentrant.", "viaVoice": False}
st, res = call("POST", "/children/J067/feedbacks", "nadia", fb)
check("POST feedbacks → 200", st == 200, res)
if st == 200:
    check("tomorrowTip.text non-empty", bool(res["tomorrowTip"]["text"].strip()), res["tomorrowTip"])
    check("thanks names Nadia and Valérie", res["thanks"].startswith("Merci Nadia.") and "Valérie" in res["thanks"], res["thanks"])
    check("feedback stored with its tired slots", res["feedback"]["tiredSlots"] == ["S5", "S7"], res["feedback"])
st, bad = call("POST", "/children/J067/feedbacks", "nadia", dict(fb, mood=9))
check("invalid mood → 400", st == 400, st)
st, lst = call("GET", "/children/J067/feedbacks?take=5", "nadia")
check("GET feedbacks lists today's first", st == 200 and lst and lst[0]["date"] == "2026-06-30", lst[:1] if isinstance(lst, list) else lst)
st, day = call("GET", "/children/J067/day?date=2026-06-30", "nadia")
if st == 200:
    tired = {s["slot"] for s in day["slots"] if (s.get("feedback") or {}).get("tired")}
    check("day ribbon shows the tired slots S5 and S7", {"S5", "S7"} <= tired, tired)
else:
    print(f"  skip day ribbon (GET /day → {st}, B2 not available)")
st, denied = call("GET", "/children/J001/feedbacks", "nadia")
check("other child → 403", st == 403, st)

# ---------------------------------------------------------------- Crisis sessions
print("Veille")
src, before = episodes_count()
st, s = call("POST", "/children/J067/crisis-sessions", "nadia", {"source": "detector", "simulate": "benign"})
check("create session → 200", st == 200, s)
sid = s["id"]
names = [c["name"] for c in s["notified"]]
check("circle notified, without Nadia herself", "Valérie" in names and "Nadia" not in names, names)
check("ackDeadlineSeconds > 0", s["ackDeadlineSeconds"] > 0, s)
st, ack = call("POST", f"/crisis-sessions/{sid}/ack", "nadia")
check("ack → acknowledgedAt", st == 200 and "acknowledgedAt" in ack, ack)
st, esc = call("POST", f"/crisis-sessions/{sid}/escalate", "nadia")
check("escalate after « Je gère » → 409", st == 409, st)
st, ana = call("POST", f"/crisis-sessions/{sid}/end", "nadia")
check("end → 8 transcript lines", st == 200 and len(ana["transcript"]) == 8, ana)
check("draft trigger DEC_SOIR_COUCHER", ana["draft"].get("triggerCode") == "DEC_SOIR_COUCHER", ana["draft"])
st, ep = call("POST", f"/crisis-sessions/{sid}/journal", "nadia", ana["draft"])
check("journal → episode Source APP", st == 200 and ep.get("source") == "APP", ep)
src2, after = episodes_count()
check(f"episode count +1 ({src})", after == before + 1, f"{before} → {after}")
st, ep2 = call("POST", f"/crisis-sessions/{sid}/journal", "nadia", ana["draft"])
src3, again = episodes_count()
check("journal twice does not duplicate", st == 200 and ep2.get("id") == ep.get("id") and again == after, f"{after} → {again}")

st, s2 = call("POST", "/children/J067/crisis-sessions", "nadia", {"source": "manual", "simulate": "severe"})
check("severe session → severity severe", st == 200 and s2["severity"] == "severe" and s2["severityReason"], s2)
st, esc = call("POST", f"/crisis-sessions/{s2['id']}/escalate", "nadia")
check("no feedback, as Nadia → calls Mamie Jo", st == 200 and esc["calling"]["name"] == "Mamie Jo", esc)
call("POST", f"/crisis-sessions/{s2['id']}/end", "nadia")
st, s3 = call("POST", "/children/J067/crisis-sessions", "karim", {"source": "detector", "simulate": "benign"})
st, esc = call("POST", f"/crisis-sessions/{s3['id']}/escalate", "karim")
check("no feedback, as the driver → calls the parent first", st == 200 and esc["calling"]["name"] == "Nadia", esc)
call("POST", f"/crisis-sessions/{s3['id']}/end", "karim")
st, _ = call("POST", f"/crisis-sessions/{s3['id']}/ack", "valerie")
check("ack an ended session → 409", st == 409, st)

st, circle = call("GET", "/children/J067/circle", "nadia")
check("circle has Axel's 5 contacts", st == 200 and len(circle) == 5, circle)

# ---------------------------------------------------------------- Memory
print("Mémoire")
st, notes = call("GET", "/children/J067/memory", "nadia")
check("memory list", st == 200 and len(notes) >= 3, st)
st, note = call("POST", "/children/J067/memory", "nadia", {"text": "Il aime qu'on lui annonce la suite à voix basse.", "pinned": False})
check("memory create (kind parent)", st == 200 and note["kind"] == "parent", note)
st, upd = call("PUT", f"/children/J067/memory/{note['id']}", "nadia", {"pinned": True})
check("memory pin", st == 200 and upd["pinned"] is True, upd)
st, notes = call("GET", "/children/J067/memory", "nadia")
check("pinned notes first", notes[0]["pinned"] is True, notes[:1])
st, _ = call("DELETE", f"/children/J067/memory/{note['id']}", "nadia")
check("memory delete → 204", st == 204, st)
file_note = next((n for n in notes if n["kind"] == "file"), None)
if file_note:
    st, _ = call("DELETE", f"/children/J067/memory/{file_note['id']}", "nadia")
    check("file note cannot be deleted → 409", st == 409, st)

# ---------------------------------------------------------------- Forum
print("Entraide")
st, top = call("GET", "/forum/posts?sort=top", "nadia")
check("sort=top ≥ 30 posts", st == 200 and len(top) >= 30, len(top) if isinstance(top, list) else top)
check("sort=top ordered by likes", all(a["likes"] >= b["likes"] for a, b in zip(top, top[1:])))

first_names = sorted({j["prenom_fictif"] for j in json.load(open(jeunes_path, encoding="utf-8"))})
check("78 first names loaded", len(first_names) == 78, len(first_names))
name_re = re.compile(r"(?<![^\W\d_])(" + "|".join(map(re.escape, first_names)) + r")(?![^\W\d_])")
details, leaks, missing_evidence = [], [], []
for p in top:
    st, d = call("GET", f"/forum/posts/{p['id']}", "nadia")
    details.append(d)
    texts = [d["title"], d["body"], d["excerpt"], d.get("bestReplyExcerpt") or ""] + [r["text"] for r in d["replies"]]
    for t in texts:
        m = name_re.search(t)
        if m:
            leaks.append((d["id"], m.group(0), t[:80]))
    if d["fromDataset"]:
        missing_evidence += [(d["id"], r["id"]) for r in d["replies"] if not r.get("evidence")]
check("no post or reply text contains a young person's first name", not leaks, leaks[:5])
dataset = [d for d in details if d["fromDataset"]]
check("dataset posts have replies with evidence", len(dataset) >= 25 and not missing_evidence, missing_evidence[:5])
check("replies sorted by likes", all(all(a["likes"] >= b["likes"] for a, b in zip(d["replies"], d["replies"][1:])) for d in details))

st, fy = call("GET", "/forum/posts?sort=foryou&childId=J067", "nadia")
st2, d = call("GET", f"/forum/posts/{fy[0]['id']}", "nadia")
check("for you: first post's trigger is DEC_CHANGEMENT_REFERENT",
      (d.get("situation") or {}).get("trigger", {}).get("code") == "DEC_CHANGEMENT_REFERENT", d.get("situation"))
check("for you: French reason", (fy[0].get("forYouReason") or "").startswith("Parce qu"), fy[0].get("forYouReason"))
st, ch = call("GET", "/forum/posts?topic=changements&q=adulte%20habituel", "nadia")
check("topic + search filter", st == 200 and ch and all(p["topic"] == "changements" for p in ch), len(ch) if isinstance(ch, list) else ch)

pid = top[0]["id"]
st, d0 = call("GET", f"/forum/posts/{pid}", "nadia")
st, l1 = call("POST", f"/forum/posts/{pid}/like", "nadia")
st, d1 = call("GET", f"/forum/posts/{pid}", "nadia")
st, l2 = call("POST", f"/forum/posts/{pid}/like", "nadia")
st, d2 = call("GET", f"/forum/posts/{pid}", "nadia")
liked_first = not d0["likedByMe"]
check("post like toggles", l1["likedByMe"] == liked_first and l2["likedByMe"] == (not liked_first), (l1, l2))
check("post like persists across requests", d1["likedByMe"] == l1["likedByMe"] and d1["likes"] == l1["likes"]
      and d2["likedByMe"] == l2["likedByMe"] and d2["likes"] == d0["likes"], (d0["likes"], d1["likes"], d2["likes"]))
rid = d0["replies"][0]["id"]
st, r1 = call("POST", f"/forum/replies/{rid}/like", "valerie")
st, dv = call("GET", f"/forum/posts/{pid}", "valerie")
st, dn = call("GET", f"/forum/posts/{pid}", "nadia")
rv = next(r for r in dv["replies"] if r["id"] == rid)
rn = next(r for r in dn["replies"] if r["id"] == rid)
check("reply like is per persona", rv["likedByMe"] == r1["likedByMe"] and rn["likes"] == rv["likes"], (r1, rv["likedByMe"], rn["likedByMe"]))
call("POST", f"/forum/replies/{rid}/like", "valerie")

st, post = call("POST", "/forum/posts", "nadia", {"topic": "soir", "title": "Le coucher après une journée difficile",
                                                  "body": "Quand la journée a été dure, le coucher devient compliqué. Des idées ?"})
check("create post as the persona", st == 200 and post["author"]["name"] == "Nadia" and post["author"]["badge"] == "parent", post)
st, rep = call("POST", f"/forum/posts/{post['id']}/replies", "valerie",
               {"text": "Une routine en images, toujours dans le même ordre.", "strategyCode": "STR_ANTICIPATION_VISUELLE"})
check("create reply as the persona", st == 200 and rep["author"]["name"] == "Valérie" and rep["strategy"]["code"] == "STR_ANTICIPATION_VISUELLE", rep)
st, refused = call("POST", "/forum/posts", "nadia", {"topic": "soir", "title": "Question", "body": "Axel ne veut pas dormir."})
check("a child's first name in a new post → 400", st == 400, st)

print(f"\n{passed} passed, {len(failures)} failed")
sys.exit(1 if failures else 0)
PY
