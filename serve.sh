#!/usr/bin/env bash
# Relais — one-command local run (spec §3.6).
#   ./serve.sh             backend (dotnet watch :5000, native or in Docker) + frontend (ng serve :4200, proxy /api → :5000)
#   ./serve.sh --docker    docker compose up --build → production-like container on http://localhost:${RELAIS_PORT:-8090}
#   ./serve.sh --reset-db  move data/relais-app.db aside (timestamped, never deleted); reseeded at next start
#   ./serve.sh --seed      regenerate Seed/excel/*.json from the workbook (python -I tools/excel_to_seed.py)
#   ./serve.sh --test      dotnet test (native or in Docker) + scripts/smoke.sh http://localhost:${RELAIS_PORT:-8090}
# Env: RELAIS_NODE_DOCKER=1 runs npm / ng in node:22-alpine instead of the host Node.
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

BACKEND_DIR=app/backend
API_PROJECT=app/backend/CareBridgeApi
FRONTEND_DIR=app/frontend
DB=data/relais-app.db
API_PORT=5000
WEB_PORT=4200
NODE_IMAGE=node:22-alpine

MODE=dev
RESET_DB=0
for arg in "$@"; do
  case "$arg" in
    --docker) MODE=docker ;;
    --test) MODE="test" ;;
    --seed) MODE=seed ;;
    --reset-db) RESET_DB=1 ;;
    -h|--help) sed -n '2,8p' "$0"; exit 0 ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done

c_red=$'\033[31m'; c_grn=$'\033[32m'; c_blu=$'\033[34m'; c_mag=$'\033[35m'; c_off=$'\033[0m'
info() { echo "${c_grn}[serve]${c_off} $*"; }
die() { echo "${c_red}[serve] $*${c_off}" >&2; exit 1; }
need() { command -v "$1" >/dev/null 2>&1 || die "'$1' not found. $2"; }
have() { command -v "$1" >/dev/null 2>&1; }

reset_db() {
  if [ -f "$DB" ]; then
    local bak
    bak="$DB.bak-$(date +%Y%m%d-%H%M%S)"
    mv "$DB" "$bak"
    for ext in -wal -shm; do if [ -f "$DB$ext" ]; then mv "$DB$ext" "$bak$ext"; fi; done
    info "Moved $DB → $bak (it will be reseeded on start)"
  else
    info "No $DB to reset"
  fi
}

# dotnet natively when installed, else in the SDK container (scripts/dotnet.sh).
dotnet_cmd() {
  if have dotnet; then dotnet "$@"; else scripts/dotnet.sh "$@"; fi
}

# npm / npx natively, or in node:22-alpine when RELAIS_NODE_DOCKER=1 or Node is missing.
node_in_docker() { [ "${RELAIS_NODE_DOCKER:-0}" = 1 ] || ! have node; }
node_run() { # node_run <port-or-empty> <cmd...>
  local port="$1"; shift
  if node_in_docker; then
    need docker "Install Docker, or Node 20/22"
    mkdir -p "$HOME/.cache/relais-npm"
    local ports=()
    if [ -n "$port" ]; then ports=(-p "$port:$port"); fi
    docker run --rm -i --user "$(id -u):$(id -g)" -e HOME=/tmp -e npm_config_cache=/tmp/.npm \
      -v "$HOME/.cache/relais-npm:/tmp/.npm" -v "$ROOT/$FRONTEND_DIR:/w" -w /w \
      "${ports[@]+"${ports[@]}"}" "$NODE_IMAGE" "$@"
  else
    (cd "$FRONTEND_DIR" && "$@")
  fi
}

install_frontend() {
  [ -f "$FRONTEND_DIR/package.json" ] || die "$FRONTEND_DIR/package.json not found (frontend not there yet)"
  local stamp="$FRONTEND_DIR/node_modules/.relais-lock.sha" sum
  sum="$(sha256sum "$FRONTEND_DIR/package-lock.json" | cut -d' ' -f1)"
  if [ ! -d "$FRONTEND_DIR/node_modules" ] || [ "$(cat "$stamp" 2>/dev/null)" != "$sum" ]; then
    info "npm ci (frontend)"
    node_run "" npm ci
    echo "$sum" > "$stamp"
  fi
}

prefix() { # prefix LABEL COLOR
  local label="$1" color="$2" line
  while IFS= read -r line; do printf '%s%-5s|%s %s\n' "$color" "$label" "$c_off" "$line"; done
}

mkdir -p data
if [ "$RESET_DB" = 1 ]; then reset_db; fi

case "$MODE" in
  docker)
    need docker "Install Docker with the compose plugin"
    info "docker compose up --build → http://localhost:${RELAIS_PORT:-8090}"
    exec docker compose up --build
    ;;

  seed)
    need python3 "Install Python 3 with openpyxl"
    exec python3 -I tools/excel_to_seed.py app/data-source/Ditep_Defi2_jeu_de_donnees_v2.xlsx \
      "$API_PROJECT/Seed/excel"
    ;;

  test)
    if ls "$BACKEND_DIR"/*.Tests/*.csproj >/dev/null 2>&1; then
      info "dotnet test"
      dotnet_cmd test "$BACKEND_DIR/CareBridge.sln"
    else
      info "No backend test project yet, skipping dotnet test"
    fi
    if [ -x scripts/smoke.sh ]; then
      info "Smoke test on http://localhost:${RELAIS_PORT:-8090} (start it with ./serve.sh --docker)"
      scripts/smoke.sh "http://localhost:${RELAIS_PORT:-8090}"
    else
      info "scripts/smoke.sh not there yet, skipping"
    fi
    info "Tests done"
    ;;

  dev)
    install_frontend
    conn="Data Source=$ROOT/$DB"

    cleanup() {
      trap - INT TERM EXIT
      info "Stopping…"
      if [ -n "${API_CONTAINER:-}" ]; then docker stop "$API_CONTAINER" >/dev/null 2>&1 || true; fi
      if [ -n "${WEB_CONTAINER:-}" ]; then docker stop "$WEB_CONTAINER" >/dev/null 2>&1 || true; fi
      kill 0 2>/dev/null || true   # whole process group: dotnet, ng, log pipes
    }
    trap cleanup INT TERM EXIT

    if have dotnet; then
      (ConnectionStrings__DefaultConnection="$conn" ASPNETCORE_ENVIRONMENT=Development \
        exec dotnet watch run --project "$API_PROJECT" --urls "http://localhost:$API_PORT") 2>&1 | prefix api "$c_blu" &
    else
      need docker "Install the .NET 8 SDK or Docker"
      info "dotnet not found: running the backend in mcr.microsoft.com/dotnet/sdk:8.0"
      API_CONTAINER="relais-serve-api-$$"
      scripts/dotnet.sh --name "$API_CONTAINER" -p "$API_PORT:$API_PORT" \
        -e "ConnectionStrings__DefaultConnection=$conn" -e ASPNETCORE_ENVIRONMENT=Development \
        -e DOTNET_USE_POLLING_FILE_WATCHER=1 \
        watch run --project "$API_PROJECT" --urls "http://0.0.0.0:$API_PORT" 2>&1 | prefix api "$c_blu" &
    fi

    if node_in_docker; then
      WEB_CONTAINER="relais-serve-web-$$"
      # Host networking so the dev proxy's localhost:5000 reaches the API on the host.
      (docker run --rm --name "$WEB_CONTAINER" --network host --user "$(id -u):$(id -g)" -e HOME=/tmp \
        -v "$HOME/.cache/relais-npm:/tmp/.npm" -v "$ROOT/$FRONTEND_DIR:/w" -w /w \
        "$NODE_IMAGE" npx ng serve --host 0.0.0.0 --port "$WEB_PORT") 2>&1 | prefix web "$c_mag" &
    else
      (cd "$FRONTEND_DIR" && exec npx ng serve --port "$WEB_PORT") 2>&1 | prefix web "$c_mag" &
    fi

    info "Relais → http://localhost:$WEB_PORT (API http://localhost:$API_PORT/api/health, Swagger /swagger)"
    wait -n || true
    ;;
esac
