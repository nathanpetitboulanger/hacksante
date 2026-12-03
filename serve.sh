#!/usr/bin/env bash
# Relais — one-command local dev (docs/03-deploy.md §2).
#   ./serve.sh             backend (uvicorn --reload :8000) + frontend (vite :5173)
#   ./serve.sh --docker    docker compose up --build (http://localhost:${APP_PORT:-8090})
#   ./serve.sh --reset-db  move data/relais.db aside (no delete), then start (reseeds)
#   ./serve.sh --test      run backend + frontend tests, then exit
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$ROOT"

MODE=dev
RESET_DB=0
for arg in "$@"; do
  case "$arg" in
    --docker) MODE=docker ;;
    --test) MODE="test" ;;
    --reset-db) RESET_DB=1 ;;
    -h|--help) sed -n '2,6p' "$0"; exit 0 ;;
    *) echo "Unknown option: $arg" >&2; exit 2 ;;
  esac
done

c_red=$'\033[31m'; c_grn=$'\033[32m'; c_blu=$'\033[34m'; c_mag=$'\033[35m'; c_off=$'\033[0m'
info() { echo "${c_grn}[serve]${c_off} $*"; }
die() { echo "${c_red}[serve] $*${c_off}" >&2; exit 1; }

need() {
  command -v "$1" >/dev/null 2>&1 || die "'$1' not found. $2"
}

check_tools() {
  need uv "Install: curl -LsSf https://astral.sh/uv/install.sh | sh"
  need node "Install Node >= 20 (https://nodejs.org or nvm)"
  need npm "Install npm (ships with Node)"
  local major
  major="$(node -p 'process.versions.node.split(".")[0]')"
  [ "$major" -ge 20 ] || die "Node >= 20 required (found $(node -v))"
}

ensure_env() {
  if [ ! -f .env ]; then
    info "Creating .env from .env.example (dev values)"
    cp .env.example .env
    local secret
    secret="$(openssl rand -hex 32 2>/dev/null || python3 -c 'import secrets;print(secrets.token_hex(32))')"
    set_env SECRET_KEY "$secret"
    set_env COOKIE_SECURE 0
    set_env DATABASE_URL "sqlite:///./data/relais.db"   # serve.sh dev overrides with an absolute path
    set_env APP_PORT 8090
    set_env PUBLIC_URL "http://localhost:5173"
  fi
}

# set_env KEY VALUE — replace the line KEY=… in .env (value never printed)
set_env() {
  local key="$1" val="$2" tmp
  tmp="$(mktemp)"
  if grep -q "^${key}=" .env; then
    awk -v k="$key" -v v="$val" 'BEGIN{FS=OFS="="} $1==k {print k"="v; next} {print}' .env > "$tmp"
  else
    cat .env > "$tmp"; echo "${key}=${val}" >> "$tmp"
  fi
  cat "$tmp" > .env && rm -f "$tmp"
}

reset_db() {
  local db=data/relais.db
  if [ -f "$db" ]; then
    local bak
    bak="$db.bak-$(date +%Y%m%d-%H%M%S)"
    mv "$db" "$bak"
    for ext in -wal -shm; do if [ -f "$db$ext" ]; then mv "$db$ext" "$bak$ext"; fi; done
    info "Moved $db → $bak (it will be reseeded on start)"
  else
    info "No $db to reset"
  fi
}

install_deps() {
  info "uv sync (backend)"
  (cd backend && uv sync)
  local stamp=frontend/node_modules/.relais-lock.sha
  local sum
  sum="$(sha256sum frontend/package-lock.json | cut -d' ' -f1)"
  if [ ! -d frontend/node_modules ] || [ "$(cat "$stamp" 2>/dev/null)" != "$sum" ]; then
    info "npm ci (frontend)"
    (cd frontend && npm ci)
    echo "$sum" > "$stamp"
  fi
}

# Load .env into the environment (for uvicorn); strips inline comments.
load_env() {
  local line key val
  while IFS= read -r line || [ -n "$line" ]; do
    [[ "$line" =~ ^[[:space:]]*(#|$) ]] && continue
    key="${line%%=*}"; val="${line#*=}"
    val="$(printf '%s' "$val" | sed -E 's/[[:space:]]+#.*$//; s/[[:space:]]+$//')"
    export "$key=$val"
  done < .env
}

prefix() { # prefix LABEL COLOR
  local label="$1" color="$2"
  while IFS= read -r line; do printf '%s%-5s|%s %s\n' "$color" "$label" "$c_off" "$line"; done
}

mkdir -p data
if [ "$RESET_DB" = 1 ]; then reset_db; fi

case "$MODE" in
  docker)
    need docker "Install Docker with the compose plugin"
    ensure_env
    info "docker compose up --build → http://localhost:${APP_PORT:-8090}"
    exec docker compose up --build
    ;;
  test)
    check_tools
    ensure_env
    install_deps
    info "Backend tests"
    (cd backend && uv run pytest -q)
    info "Frontend tests"
    (cd frontend && CI=1 npm test)   # CI=1 keeps vitest out of watch mode
    info "All tests passed"
    ;;
  dev)
    check_tools
    ensure_env
    install_deps
    load_env
    # Dev: uvicorn runs in backend/, so pin the DB to the repo's data/ with an
    # absolute path (whatever .env says), and use plain-http cookies.
    export DATABASE_URL="sqlite:///$ROOT/data/relais.db"
    export COOKIE_SECURE=0

    cleanup() {
      trap - INT TERM EXIT
      info "Stopping…"
      kill 0 2>/dev/null || true   # whole process group: uvicorn, vite, log pipes
    }
    trap cleanup INT TERM EXIT

    (cd backend && exec uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000) 2>&1 | prefix api "$c_blu" &
    (cd frontend && exec npm run dev -- --host 127.0.0.1 --port 5173) 2>&1 | prefix web "$c_mag" &

    info "Relais dev → http://localhost:5173 (API http://localhost:8000/api/health)"
    wait -n || true
    ;;
esac
