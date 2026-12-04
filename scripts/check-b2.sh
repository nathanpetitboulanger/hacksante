#!/usr/bin/env bash
# Acceptance checks for task B2 (Understanding APIs, docs/SPEC.md §3.3, §3.4, §4.2, §4.5, §4.7).
#
#   scripts/check-b2.sh [baseUrl]      (default http://localhost:5103)
#
# Needs curl and python3, and a freshly seeded database. Exits non-zero when any check fails.
set -uo pipefail

BASE="${1:-http://localhost:5103}"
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

# fetch <persona> <path> <name>: GET, fail the check when the status is not 200
fetch() {
  local status
  status="$(get "$1" "$2" "$tmp/$3.json")"
  if [ "$status" != "200" ]; then fail "GET $2 as $1 → HTTP $status"; echo '{}' > "$tmp/$3.json"; fi
}

echo "B2 checks against $BASE"

echo "Nadia (parent)"
fetch nadia /children children_nadia
check "/children → 1 child (J067)" "$tmp/children_nadia.json" 'len(j) == 1 and j[0]["id"] == "J067"'
check "/children → today level tension" "$tmp/children_nadia.json" 'j[0]["todayLevel"] == "tension"'

fetch nadia "/children/J067/insights?source=EXCEL" insights
check "insights EXCEL: 22 episodes, 12 calmed" "$tmp/insights.json" 'j["kpis"]["episodes"] == 22 and j["kpis"]["calmedBefore"] == 12'
check "insights: byTrigger[0] = DEC_CHANGEMENT_REFERENT ×7, not in file" "$tmp/insights.json" \
  'j["byTrigger"][0]["code"] == "DEC_CHANGEMENT_REFERENT" and j["byTrigger"][0]["count"] == 7 and j["byTrigger"][0]["inFile"] is False'
check "insights: byPlace L04 = 7 and L01 = 7" "$tmp/insights.json" \
  '{p["code"]: p["count"] for p in j["byPlace"]}.get("L04") == 7 and {p["code"]: p["count"] for p in j["byPlace"]}.get("L01") == 7'
check "insights: heatmap (vendredi, S3) = 4" "$tmp/insights.json" \
  'any(c["weekday"] == 5 and c["slot"] == "S3" and c["count"] == 4 for c in j["heatmap"])'
check "insights: STR_ANTICIPATION_VISUELLE tried 3 helped 3" "$tmp/insights.json" \
  'any(s["code"] == "STR_ANTICIPATION_VISUELLE" and s["tried"] == 3 and s["helped"] == 3 for s in j["strategies"])'

fetch nadia "/children/J067/insights" insights_all
check "insights (all sources): 27 episodes" "$tmp/insights_all.json" 'j["kpis"]["episodes"] == 27'

fetch nadia "/children/J067/day?date=2026-06-30" day
check "day 30 June: S4 tension with 1 episode at 12:13" "$tmp/day.json" \
  '[s for s in j["slots"] if s["slot"] == "S4"][0]["level"] == "tension" and [e["time"] for s in j["slots"] if s["slot"] == "S4" for e in s["episodes"]] == ["12:13"]'
check "day 30 June: S3 and S5 watch" "$tmp/day.json" \
  'all(s["level"] == "watch" for s in j["slots"] if s["slot"] in ("S3", "S5"))'
check "day: 9 slots, tip text present" "$tmp/day.json" 'len(j["slots"]) == 9 and len(j["tip"]["text"]) > 0'

fetch nadia /children/J067/brief brief
check "brief: 5 items, keys in order" "$tmp/brief.json" \
  '[i["key"] for i in j["items"]] == ["triggers", "signs", "helps", "avoid", "now"]'
check "brief item 1: absent adult, 7 episodes, isNew" "$tmp/brief.json" \
  'j["items"][0].get("isNew") is True and "adulte habituel est absent ou remplacé (7 épisodes)" in j["items"][0]["text"]'
check "brief item 2: signs" "$tmp/brief.json" 'j["items"][1]["text"] == "Il se tait et se referme. Parfois un rire nerveux."'
check "brief item 3: 5 fois sur 5, 3 sur 3" "$tmp/brief.json" \
  'j["items"][2]["text"] == "Lui montrer la suite du programme (5 fois sur 5). Prendre de la distance (3 sur 3)."'
check "brief item 4: avoid" "$tmp/brief.json" \
  'j["items"][3]["text"] == "Ne l’obligez pas à s’isoler. Ne le reprenez pas devant les autres."'
check "brief item 5: June and today 12 h 13" "$tmp/brief.json" \
  'j["items"][4]["text"].startswith("7 épisodes au DITEP en juin, surtout à midi dans la cour.") and "12 h 13, apaisé en 3 minutes" in j["items"][4]["text"]'
check "brief: inTheirWords, vigilance, sayThis, whoToCall" "$tmp/brief.json" \
  'j.get("inTheirWords") == "« Je le connais pas, lui. »" and j.get("vigilance") and j.get("sayThis") == "Regarde Axel : d’abord ça, et après ça." and len(j["whoToCall"]) >= 2'

fetch nadia /children/J067/episodes episodes
check "episodes: 27 (22 Excel + 5 family)" "$tmp/episodes.json" \
  'len(j) == 27 and sum(e["source"] == "EXCEL" for e in j) == 22 and sum(e["source"] == "FAMILLE" for e in j) == 5'
check "episodes: newest first" "$tmp/episodes.json" \
  '[(e["date"], e["time"]) for e in j] == sorted([(e["date"], e["time"]) for e in j], reverse=True)'
check "episodes: every one has a summary" "$tmp/episodes.json" 'all(len(e["summary"]) > 10 for e in j)'
check "episodes: today's summary" "$tmp/episodes.json" \
  'j[0]["summary"] == "Ce midi, dans la cour : un moment de tension, apaisé en 3 minutes avec Olivier."'
check "episodes: parent gets narratives" "$tmp/episodes.json" 'any("narrative" in e for e in j)'

fetch nadia "/children/J067/episodes?source=FAMILLE" episodes_fam
check "episodes ?source=FAMILLE → 5" "$tmp/episodes_fam.json" 'len(j) == 5'

fetch nadia "/children/J067/calendar?month=2026-06" calendar
check "calendar June: 30 days, weekends, 12 episodes" "$tmp/calendar.json" \
  'len(j["days"]) == 30 and sum(d["status"] == "WEEKEND" for d in j["days"]) == 8 and sum(d["episodes"] for d in j["days"]) == 12'
check "calendar June: an event chip" "$tmp/calendar.json" 'any(d["events"] for d in j["days"])'
fetch nadia "/children/J067/calendar?month=2026-07" calendar_jul
check "calendar July: closed (vacances)" "$tmp/calendar_jul.json" \
  'all(d["status"] in ("FERME", "WEEKEND") for d in j["days"])'

fetch nadia /children/J067 profile_nadia
check "profile (parent): family context and diagnoses present" "$tmp/profile_nadia.json" \
  '"familyContext" in j and "diagnoses" in j and j["fileFreshness"]["stale"] is True'

status="$(get nadia /children/J043 "$tmp/forbidden.json")"
if [ "$status" = "403" ]; then ok "Nadia cannot open J043 (403)"; else fail "Nadia → J043 returned $status, expected 403"; fi

echo "Karim (transport)"
fetch karim /children children_karim
check "/children → 4 children" "$tmp/children_karim.json" \
  'sorted(c["id"] for c in j) == ["J043", "J059", "J060", "J067"]'
fetch karim /children/J067 profile_karim
check "profile (transport): no restricted field" "$tmp/profile_karim.json" \
  'not any(k in raw for k in ("\"diagnoses\"", "\"diagnosticHypotheses\"", "\"familyContext\"", "\"aseStatus\"", "\"documentedHistory\"", "\"medication\"", "\"siblings\"", "\"functionalNotes\"", "\"externalCare\"", "\"documents\""))'
fetch karim /children/J067/episodes episodes_karim
check "episodes (transport): 22 DITEP only (no family note), no narrative, no child words, no GPS, no pro" "$tmp/episodes_karim.json" \
  'len(j) == 22 and all(e["source"] == "EXCEL" for e in j) and not any(k in raw for k in ("\"narrative\"", "\"childWords\"", "\"lat\"", "\"pro\""))'
fetch karim /children/J067/brief brief_karim
check "brief (transport): items 2, 3, 4 and who to call" "$tmp/brief_karim.json" \
  '[i["key"] for i in j["items"]] == ["signs", "helps", "avoid"] and "inTheirWords" not in j and len(j["whoToCall"]) >= 1'
fetch karim /children/J059/brief brief_zoe
check "brief for a girl (Zoé): feminine pronouns" "$tmp/brief_zoe.json" \
  '" il " not in (" " + " ".join(i["text"] for i in j["items"]).lower() + " ")'

echo "Valérie (referent)"
fetch valerie /children children_valerie
check "/children → 7 children" "$tmp/children_valerie.json" 'len(j) == 7'
fetch valerie "/children/J067/episodes?take=1" episodes_valerie
check "episodes (referent, expert): pro fields with staffing" "$tmp/episodes_valerie.json" \
  'len(j) == 1 and "effectif_present" in j[0].get("pro", {})'

echo
if [ "$fails" -eq 0 ]; then echo "B2: all checks passed"; else echo "B2: $fails check(s) failed"; fi
exit $(( fails > 0 ))
