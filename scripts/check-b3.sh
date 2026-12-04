#!/usr/bin/env bash
# Acceptance checks for task B3 (Acting and Map APIs, docs/SPEC.md §4.3, §4.6, §4.10).
#
#   scripts/check-b3.sh [baseUrl]      (default http://localhost:5104)
#
# Needs curl and python3. Exits non-zero when any check fails.
set -uo pipefail

BASE="${1:-http://localhost:5104}"
BASE="${BASE%/}"
fails=0
tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT

ok()   { printf '  ok    %s\n' "$1"; }
fail() { printf '  FAIL  %s\n' "$1"; fails=$((fails + 1)); }

# get <persona> <path> <outfile>  → HTTP status on stdout
get() { curl -s -o "$3" -w '%{http_code}' -H "X-Persona: $1" "$BASE/api$2"; }

# check <description> <file> <python expression over j (parsed JSON) and raw (text)>
check() {
  if python3 -I -c '
import json, sys
raw = open(sys.argv[1], encoding="utf-8").read()
j = json.loads(raw)
sys.exit(0 if eval(sys.argv[2]) else 1)
' "$2" "$3" 2>/dev/null; then ok "$1"; else fail "$1"; fi
}

status() { if [ "$2" = "$3" ]; then ok "$1 (HTTP $2)"; else fail "$1 (HTTP $2, expected $3)"; fi; }

echo "B3 checks against $BASE"

echo "Guidance, Nadia, level 1, sign PRE_MUTISME_REPLI"
s=$(get nadia "/children/J067/guidance?level=1&signs=PRE_MUTISME_REPLI" "$tmp/g1.json")
status "GET guidance level 1" "$s" 200
check "steps[0] = STR_ANTICIPATION_VISUELLE" "$tmp/g1.json" 'j["steps"][0]["code"] == "STR_ANTICIPATION_VISUELLE"'
check "steps[0].why contains « 5 fois sur 5 »" "$tmp/g1.json" '"5 fois sur 5" in j["steps"][0]["why"]'
check "avoid contains STR_ISOLEMENT_FORCE" "$tmp/g1.json" 'any(a["code"] == "STR_ISOLEMENT_FORCE" for a in j["avoid"])'
check "no code in both steps and avoid" "$tmp/g1.json" 'not ({s["code"] for s in j["steps"]} & {a["code"] for a in j["avoid"]})'
check "no CON_CONTENANCE_PHYSIQUE_BREF anywhere" "$tmp/g1.json" '"CON_CONTENANCE_PHYSIQUE_BREF" not in raw'
check "no CON_MEDICAMENT_SI_BESOIN anywhere" "$tmp/g1.json" '"CON_MEDICAMENT_SI_BESOIN" not in raw'
check "selfHarmNote present" "$tmp/g1.json" 'bool(j.get("selfHarmNote"))'
check "signChoices start with Axel's signs" "$tmp/g1.json" '[c["code"] for c in j["signChoices"][:2]] == ["PRE_MUTISME_REPLI", "PRE_RIRE_NERVEUX"]'
check "whoToCall skips Nadia herself" "$tmp/g1.json" 'j["whoToCall"] and all(c["name"] != "Nadia" for c in j["whoToCall"])'

echo "Guidance, Nadia, level 3"
s=$(get nadia "/children/J067/guidance?level=3" "$tmp/g3.json")
status "GET guidance level 3" "$s" 200
check "planB has at least 4 steps" "$tmp/g3.json" 'len(j["planB"]) >= 4'
check "emergency = 15, 17, 112" "$tmp/g3.json" '[e["number"] for e in j["emergency"]] == ["15", "17", "112"]'
check "planB only planB containment codes" "$tmp/g3.json" 'all(p["code"].startswith("CON_") for p in j["planB"]) and "CONTENANCE_PHYSIQUE" not in raw and "MEDICAMENT" not in raw'

echo "Generic guidance"
s=$(get nadia "/guidance/generic?ageBand=6-10&level=1" "$tmp/gen.json")
status "GET guidance/generic 6-10" "$s" 200
check "at least 3 steps with global evidence" "$tmp/gen.json" 'len([x for x in j["steps"] if x["evidence"].get("globalRate") is not None]) >= 3'

echo "Guidance as Karim (transport)"
s=$(get karim "/children/J067/guidance?level=2&signs=PRE_RIRE_NERVEUX" "$tmp/gk.json")
status "GET guidance as Karim" "$s" 200
check "Karim gets steps and plan B" "$tmp/gk.json" 'len(j["steps"]) >= 1 and len(j["planB"]) >= 4'
check "Karim: no narrative fields" "$tmp/gk.json" '"narrative" not in raw and "recit" not in raw.lower()'

echo "Observation"
s=$(curl -s -o /dev/null -w '%{http_code}' -X POST -H 'X-Persona: nadia' -H 'Content-Type: application/json' \
  -d '{"level":1,"signs":["PRE_MUTISME_REPLI"],"placeId":"L04","actionCode":"STR_ANTICIPATION_VISUELLE","helped":true}' \
  "$BASE/api/children/J067/observations")
status "POST observation" "$s" 204

echo "Map"
s=$(get nadia "/children/J067/map" "$tmp/m.json")
status "GET map" "$s" 200
check "13 site places" "$tmp/m.json" 'len(j["site"]["places"]) == 13'
check "L04 total = 7" "$tmp/m.json" 'next(p for p in j["site"]["places"] if p["id"] == "L04")["total"] == 7'
check "L04 bySlot.S4 > 0" "$tmp/m.json" 'next(p for p in j["site"]["places"] if p["id"] == "L04")["bySlot"]["S4"] > 0'
check "geo: 5 seeded zones, 3 calm and 2 stress" "$tmp/m.json" '(lambda z: len(z) == 5 and sum(x["kind"] == "calm" for x in z) == 3 and sum(x["kind"] == "stress" for x in z) == 2)([x for x in j["geo"]["zones"] if x["source"] == "seed"])'
check "geo: 5 points" "$tmp/m.json" 'len(j["geo"]["points"]) == 5'
check "geo: DITEP marker with episodes" "$tmp/m.json" 'j["geo"]["ditep"]["episodes"] > 0'
seeded=$(python3 -I -c 'import json,sys; print(next(z["id"] for z in json.load(open(sys.argv[1]))["geo"]["zones"] if z["source"] == "seed"))' "$tmp/m.json" 2>/dev/null)

s=$(get nadia "/children/J067/map?scope=ditep" "$tmp/md.json")
status "GET map scope=ditep" "$s" 200
check "establishment totals are larger" "$tmp/md.json" 'sum(p["total"] for p in j["site"]["places"]) > 100'

echo "Zones"
s=$(curl -s -o "$tmp/z.json" -w '%{http_code}' -X POST -H 'X-Persona: nadia' -H 'Content-Type: application/json' \
  -d '{"label":"La boulangerie","kind":"calm","lat":43.0150,"lng":0.8030,"radiusM":50,"note":"Test B3"}' \
  "$BASE/api/children/J067/zones")
status "POST zone" "$s" 200
zid=$(python3 -I -c 'import json,sys; print(json.load(open(sys.argv[1]))["id"])' "$tmp/z.json" 2>/dev/null)
get nadia "/children/J067/map" "$tmp/m2.json" >/dev/null
check "GET map shows the new zone" "$tmp/m2.json" "any(z['id'] == ${zid:-0} and z['source'] == 'user' for z in j['geo']['zones'])"
s=$(curl -s -o /dev/null -w '%{http_code}' -X DELETE -H 'X-Persona: nadia' "$BASE/api/zones/${zid:-0}")
status "DELETE user zone" "$s" 204
get nadia "/children/J067/map" "$tmp/m3.json" >/dev/null
check "zone removed from the map" "$tmp/m3.json" "all(z['id'] != ${zid:-0} for z in j['geo']['zones'])"
s=$(curl -s -o /dev/null -w '%{http_code}' -X DELETE -H 'X-Persona: nadia' "$BASE/api/zones/${seeded:-0}")
status "DELETE seeded zone refused" "$s" 409

echo
if [ "$fails" -eq 0 ]; then echo "All B3 checks passed."; else echo "$fails B3 check(s) failed."; fi
exit $(( fails > 0 ? 1 : 0 ))
