#!/usr/bin/env bash
# Relais smoke test (docs/02-technical.md §12).
#   scripts/smoke.sh [BASE_URL]     default http://localhost:8000
# health → register random user → demo sandbox → children → card → guidance/next
# → moment + debrief. Exits non-zero on the first non-2xx response.
set -euo pipefail

BASE="${1:-${BASE_URL:-http://localhost:8000}}"
BASE="${BASE%/}"
API="$BASE/api"

command -v curl >/dev/null || { echo "curl required" >&2; exit 1; }
command -v python3 >/dev/null || { echo "python3 required (JSON parsing)" >&2; exit 1; }

TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
JAR="$TMP/cookies"
BODY="$TMP/body"

pass() { echo -e "  \033[32m✓\033[0m $*"; }
fail() { echo -e "  \033[31m✗ $*\033[0m" >&2; [ -s "$BODY" ] && head -c 600 "$BODY" >&2 && echo >&2; exit 1; }

# call METHOD PATH [JSON] → body in $BODY, fails on non-2xx
call() {
  local method="$1" path="$2" data="${3:-}" code
  local args=(-sS -o "$BODY" -w '%{http_code}' -b "$JAR" -c "$JAR" -X "$method"
    -H 'Accept: application/json' -H 'X-Requested-With: relais')
  [ -n "$data" ] && args+=(-H 'Content-Type: application/json' --data "$data")
  code="$(curl "${args[@]}" "$API$path")" || fail "$method $path: connection failed"
  [[ "$code" =~ ^2 ]] || fail "$method $path → HTTP $code"
  pass "$method $path → $code"
}

# jget EXPR — evaluate a Python expression on the last JSON body (bound to `j`)
jget() {
  python3 -c '
import json, sys
j = json.load(open(sys.argv[1]))
try:
    v = eval(sys.argv[2])
except Exception:
    v = None
print("" if v is None else v)' "$BODY" "$1"
}

echo "Relais smoke → $BASE"

call GET /health
[ "$(jget 'j.get("status")')" = "ok" ] || fail "health status != ok"

RAND="$(date +%s)$RANDOM"
call POST /auth/register "{\"identifier\":\"smoke-$RAND@example.test\",\"display_name\":\"Smoke $RAND\",\"password\":\"Sm0ke-test-$RAND\",\"role_hint\":\"staff\"}"
call GET /auth/me

call POST /spaces/demo
SID="$(jget '(j.get("id") or (j.get("space") or {}).get("id")) if isinstance(j, dict) else None')"
[ -n "$SID" ] || fail "no space id in /spaces/demo response"

call GET "/spaces/$SID/children"
CID="$(jget '(j if isinstance(j, list) else (j.get("items") or j.get("children") or []))[0]["id"]')"
[ -n "$CID" ] || fail "demo sandbox has no children"

call GET "/children/$CID/card"

call POST /guidance/next "{\"age_band\":\"7-10\",\"level\":\"orange\",\"lien\":\"yes\",\"setting\":\"transport\",\"vehicle_moving\":true,\"child_id\":\"$CID\",\"already_shown\":[],\"no_effect\":[]}"
NEXT="$(jget '(j.get("next") or {}).get("key") or (j.get("next") or {}).get("id") or ""')"

call POST /moments "{\"client_id\":\"smoke-$RAND\",\"child_id\":\"$CID\",\"age_band\":\"7-10\",\"setting\":\"transport\"}"
MID="$(jget 'j.get("id") or j.get("moment_id")')"
[ -n "$MID" ] || fail "no moment id"

NOW="$(date -u +%Y-%m-%dT%H:%M:%SZ)"
HELPED="[]"; [ -n "$NEXT" ] && HELPED="[\"$NEXT\"]"
call POST "/moments/$MID/events" "[{\"at\":\"$NOW\",\"type\":\"card_shown\",\"payload\":{\"key\":\"$NEXT\"}}]"
call POST "/moments/$MID/debrief" "{\"outcome\":\"deescalated\",\"duration_min\":5,\"helped\":$HELPED,\"triggers\":[],\"wellbeing\":3}"

echo -e "\033[32mSmoke OK\033[0m"
