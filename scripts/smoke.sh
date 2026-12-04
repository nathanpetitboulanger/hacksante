#!/usr/bin/env bash
# End-to-end smoke test of a running Relais instance (docs/SPEC.md §8.2 I1).
#
#   scripts/smoke.sh [--read-only] [baseUrl]        (default http://localhost:8090)
#
# Full mode (default) expects a demo database it may reset and write to:
#   1. POST /api/demo/reset as valerie (fresh seed), then checks health counts,
#   2. /api/meta, /api/personas, the three persona logins (nadia 1 / karim 4 / valerie 7 children),
#   3. SPA deep link /aujourdhui → index.html, /swagger, unknown /api route → 404,
#   4. scripts/check-b2.sh, check-b3.sh, check-b4.sh in that order (B3 and B4 create records).
# If the reset endpoint is unavailable, the database must be freshly seeded
# (./serve.sh --reset-db, or Seed__ResetOnStart=true) or the counts / B2–B4 checks fail.
#
# --read-only skips the reset and B2–B4 (nothing is written): use it on the public URL.
# Needs curl and python3 (stdlib only). Exits non-zero when any check fails.
set -uo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
READ_ONLY=0
BASE=""
for arg in "$@"; do
  case "$arg" in
    --read-only) READ_ONLY=1 ;;
    -h|--help) sed -n '2,15p' "$0"; exit 0 ;;
    *) BASE="$arg" ;;
  esac
done
BASE="${BASE:-http://localhost:8090}"
BASE="${BASE%/}"

command -v curl >/dev/null || { echo "smoke: curl not found" >&2; exit 2; }
command -v python3 >/dev/null || { echo "smoke: python3 not found" >&2; exit 2; }

tmp="$(mktemp -d)"
trap 'rm -rf "$tmp"' EXIT
fails=0
passed=0
ok()   { printf '  ok    %s\n' "$1"; passed=$((passed + 1)); }
fail() { printf '  FAIL  %s\n' "$1"; fails=$((fails + 1)); }

# req <method> <path> <outfile> [persona] [json body]  → HTTP status on stdout
req() {
  local args=(-s -o "$3" -w '%{http_code}' -X "$1" --max-time 30 -H 'Accept: application/json')
  if [ -n "${4:-}" ]; then args+=(-H "X-Persona: $4"); fi
  if [ -n "${5:-}" ]; then args+=(-H 'Content-Type: application/json' --data "$5"); fi
  curl "${args[@]}" "$BASE$2" 2>/dev/null || echo 000
}

# check <description> <file> <python expression over j (parsed JSON) and raw (text)>
check() {
  if python3 -I -c '
import json, sys
raw = open(sys.argv[1], encoding="utf-8", errors="replace").read()
try:
    j = json.loads(raw)
except ValueError:
    j = None
sys.exit(0 if eval(sys.argv[2]) else 1)
' "$2" "$3" 2>/dev/null; then ok "$1"; else fail "$1"; fi
}

# expect <description> <status> <expected status>
expect() { if [ "$2" = "$3" ]; then ok "$1 (HTTP $2)"; else fail "$1 (HTTP $2, expected $3)"; fi; }

echo "Relais smoke test against $BASE$([ "$READ_ONLY" = 1 ] && echo ' (read-only)')"

# Wait up to 60 s for the container to answer (first start seeds the database).
for _ in $(seq 1 30); do
  s="$(req GET /api/health "$tmp/health.json")"
  [ "$s" = 200 ] && break
  sleep 2
done

echo "Health"
expect "GET /api/health" "$s" 200
if [ "$s" != 200 ]; then
  echo "SMOKE FAILED: $BASE is not answering /api/health"
  exit 1
fi

if [ "$READ_ONLY" = 0 ]; then
  s="$(req POST /api/demo/reset "$tmp/reset.json" valerie)"
  if [ "$s" = 200 ]; then
    ok "POST /api/demo/reset as valerie (HTTP 200)"
    cp "$tmp/reset.json" "$tmp/health.json"
  else
    echo "  warn  POST /api/demo/reset → HTTP $s: assuming a freshly seeded database"
  fi
fi

f="$tmp/health.json"
check "status ok, db ok" "$f" 'j["status"] == "ok" and j["db"] == "ok"'
check "demo clock 2026-06-30T18:30" "$f" 'j["demoNow"].startswith("2026-06-30T18:30")'
for kv in children=78 events=472 staff=51 places=13 units=5 rhythm=166 calendarDays=217 codes=88; do
  k="${kv%%=*}"; v="${kv#*=}"
  check "counts.$k = $v" "$f" "j['counts']['$k'] == $v"
done
if [ "$READ_ONLY" = 0 ]; then
  check "counts.incidents = 421 (416 Excel + 5 family)" "$f" 'j["counts"]["incidents"] == 421'
else
  check "counts.incidents >= 421" "$f" 'j["counts"]["incidents"] >= 421'
fi
check "counts.forumPosts >= 30" "$f" 'j["counts"]["forumPosts"] >= 30'

echo "Meta and personas"
f="$tmp/meta.json"
expect "GET /api/meta" "$(req GET /api/meta "$f")" 200
check "meta: brand Relais, today 2026-06-30" "$f" 'j["brand"] == "Relais" and j["today"] == "2026-06-30"'
check "meta: data notice « Données fictives »" "$f" '"Données fictives" in j["dataNotice"]'
check "meta: 9 slots S1..S9" "$f" '[x["id"] for x in j["slots"]] == ["S%d" % i for i in range(1, 10)]'
check "meta: 13 places, 5 units" "$f" 'len(j["places"]) == 13 and len(j["units"]) == 5'
check "meta: code families present" "$f" 'len(j["codes"]) >= 5 and sum(len(v) for v in j["codes"].values()) >= 80'
check "meta: forum topics present" "$f" 'len(j["forumTopics"]) > 0'

f="$tmp/personas.json"
expect "GET /api/personas" "$(req GET /api/personas "$f")" 200
check "3 personas: nadia, karim, valerie" "$f" 'sorted(p["id"] for p in j) == ["karim", "nadia", "valerie"]'

expect "GET /api/children without X-Persona is refused" "$(req GET /api/children "$tmp/anon.json")" 401

for pc in nadia:1:parent karim:4:transport valerie:7:referent; do
  IFS=: read -r p n aud <<<"$pc"
  f="$tmp/login-$p.json"
  expect "POST /api/auth/demo-login $p" "$(req POST /api/auth/demo-login "$f" "" "{\"personaId\":\"$p\"}")" 200
  check "$p: $n child(ren), audience $aud" "$f" \
    "len(j['children']) == $n and j['persona']['audience'] == '$aud' and j['persona']['childCount'] == $n"
  check "$p: default child is in the list" "$f" 'j["defaultChildId"] in [c["id"] for c in j["children"]]'
done
check "nadia: default child is Axel (J067)" "$tmp/login-nadia.json" \
  'j["defaultChildId"] == "J067" and j["children"][0]["firstName"] == "Axel"'

echo "Static front end"
f="$tmp/deeplink.html"
expect "GET /aujourdhui (SPA deep link)" "$(curl -s -o "$f" -w '%{http_code}' -H 'Accept: text/html' "$BASE/aujourdhui")" 200
check "/aujourdhui serves index.html (lang fr, app root)" "$f" \
  '"<app-root" in raw and "lang=\"fr\"" in raw and "<script" in raw'
expect "GET / (index.html)" "$(curl -s -o "$tmp/index.html" -w '%{http_code}' "$BASE/")" 200
check "/ and /aujourdhui serve the same page" "$tmp/index.html" "raw == open('$f', encoding='utf-8').read()"
main_js="$(grep -oE 'main[-.][A-Za-z0-9]+\.js' "$tmp/index.html" | head -n1)"
if [ -n "$main_js" ]; then
  expect "GET /$main_js (hashed bundle)" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/$main_js")" 200
else
  fail "index.html references a main-*.js bundle"
fi
expect "GET /swagger/index.html" "$(curl -s -o /dev/null -w '%{http_code}' "$BASE/swagger/index.html")" 200
f="$tmp/swagger.json"
expect "GET /swagger/v1/swagger.json" "$(req GET /swagger/v1/swagger.json "$f")" 200
check "swagger lists the Relais routes" "$f" \
  'all(p in j["paths"] for p in ["/api/health", "/api/children/{id}/brief", "/api/forum/posts"])'
f="$tmp/nope.json"
expect "unknown /api route → 404 (not the SPA)" "$(req GET /api/does-not-exist "$f" nadia)" 404
check "unknown /api route returns ProblemDetails" "$f" 'j is not None and j.get("status") == 404'

# Sub-suites: B2 (read-only), B3 and B4 (create records).
suites=()
if [ "$READ_ONLY" = 0 ]; then
  for s in b2 b3 b4; do
    echo
    echo "=== scripts/check-$s.sh"
    if "$ROOT/scripts/check-$s.sh" "$BASE"; then
      suites+=("check-$s ok")
    else
      suites+=("check-$s FAILED")
      fails=$((fails + 1))
    fi
  done
fi

echo
echo "Summary: $passed smoke checks passed, $fails failed${suites[0]+; ${suites[*]}}"
if [ "$fails" -gt 0 ]; then
  echo "SMOKE FAILED"
  exit 1
fi
echo "SMOKE OK"
