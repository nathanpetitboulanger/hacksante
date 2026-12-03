#!/usr/bin/env bash
# Relais — build locally, ship one image to the VPS, start it on loopback (docs/03-deploy.md §4).
#
# Config (env or deploy/.deploy.env, gitignored):
#   VPS_SSH=root@1.2.3.4  VPS_PATH=/root/code/relais  APP_PORT=8090
#   PLATFORM=linux/amd64  DOMAIN=relais.example.org  SYNC_DATA=0
#
# SAFETY: on the VPS this script only creates/updates files inside $VPS_PATH,
# runs `docker load`, `docker tag` and `docker compose up -d`. It never deletes
# anything remotely (no rm, no prune, no `down -v`).
set -euo pipefail

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

# shellcheck disable=SC1091
[ -f deploy/.deploy.env ] && set -a && . deploy/.deploy.env && set +a

PROJECT=relais
IMAGE=relais-web
HEALTH_PATH="${HEALTH_PATH:-/api/health}"
VPS_PATH="${VPS_PATH:-/root/code/relais}"
PLATFORM="${PLATFORM:-linux/amd64}"
SYNC_DATA="${SYNC_DATA:-0}"
DOMAIN="${DOMAIN:-}"
BUILD_DIR=.deploy-build
BUNDLE="$PROJECT-bundle.tgz"

log() { echo -e "\033[32m[deploy]\033[0m $*"; }
warn() { echo -e "\033[33m[deploy] $*\033[0m" >&2; }
die() { echo -e "\033[31m[deploy] $*\033[0m" >&2; exit 1; }

# Read KEY from .env without ever printing it.
env_get() { sed -n -E "s/^$1=([^#]*).*/\1/p" .env | tail -n1 | sed -E 's/[[:space:]]+$//'; }

# ---------- config ----------
: "${VPS_SSH:?VPS_SSH not set (env or deploy/.deploy.env)}"
[ -f .env ] || die ".env missing (create it from .env.example, see docs/03-deploy.md §5.5)"
APP_PORT="${APP_PORT:-$(env_get APP_PORT)}"
APP_PORT="${APP_PORT:-8090}"
[[ "$APP_PORT" =~ ^[0-9]+$ ]] || die "APP_PORT must be a number"
[[ "$VPS_PATH" == /* && "$VPS_PATH" != "/" ]] || die "VPS_PATH must be an absolute path (not /)"

SSH_OPTS=(-o BatchMode=yes -o ConnectTimeout=10)
# shellcheck disable=SC2029  # remote commands are built locally on purpose
rsh() { ssh "${SSH_OPTS[@]}" "$VPS_SSH" "$@"; }

# ---------- preflight ----------
log "Preflight"
[ "$(env_get SECRET_KEY)" != "" ] && [ "$(env_get SECRET_KEY)" != "change-me" ] \
  || die ".env: SECRET_KEY must be set to a random value (openssl rand -hex 32)"
[ "$(env_get COOKIE_SECURE)" = "1" ] || die ".env: COOKIE_SECURE must be 1 for production"
[ -n "$(env_get PUBLIC_URL)" ] || die ".env: PUBLIC_URL must be set (https://DOMAIN)"
command -v docker >/dev/null || die "docker not found locally"
docker buildx version >/dev/null 2>&1 || die "docker buildx not available locally"
rsh true || die "cannot ssh to $VPS_SSH (BatchMode)"
rsh 'docker --version >/dev/null && docker compose version >/dev/null' \
  || die "docker / docker compose missing on the VPS (see confirmation point A)"

# ---------- build ----------
log "Building $IMAGE:latest for $PLATFORM"
docker buildx build --platform "$PLATFORM" --load -t "$IMAGE:latest" .

# ---------- bundle ----------
log "Bundling"
mkdir -p "$BUILD_DIR/stage"
STAGE="$BUILD_DIR/stage"
# local scratch dir only: refresh the staging area
find "$STAGE" -mindepth 1 -delete
docker save "$IMAGE:latest" -o "$STAGE/images.tar"
cp deploy/docker-compose.prod.yml "$STAGE/docker-compose.yml"
cp deploy/nginx-host.conf.template "$STAGE/nginx-host.conf.template"
cp .env "$STAGE/.env"
chmod 600 "$STAGE/.env"
if [ "$SYNC_DATA" = "1" ]; then
  if [ -d data/dataset ]; then
    warn "SYNC_DATA=1: shipping data/dataset/ (overwrites the dataset files on the VPS; never relais.db)"
    mkdir -p "$STAGE/data"
    cp -r data/dataset "$STAGE/data/dataset"
  else
    warn "SYNC_DATA=1 but data/dataset/ does not exist; nothing to sync"
  fi
fi
tar -C "$STAGE" -czf "$BUILD_DIR/$BUNDLE" .

# ---------- upload ----------
log "Uploading to $VPS_SSH:$VPS_PATH"
rsh "set -e
  if [ ! -d '$VPS_PATH/data' ]; then
    mkdir -p '$VPS_PATH/data'
    chown 1000:1000 '$VPS_PATH/data'
  fi"
scp "${SSH_OPTS[@]}" -q "$BUILD_DIR/$BUNDLE" "$VPS_SSH:$VPS_PATH/$BUNDLE"

# ---------- remote ----------
log "Loading image and starting the service"
rsh "set -e
  cd '$VPS_PATH'
  tar -xzf '$BUNDLE'
  chmod 600 .env
  if docker image inspect $IMAGE:latest >/dev/null 2>&1; then
    docker tag $IMAGE:latest $IMAGE:previous || true
  fi
  docker load -i images.tar
  APP_PORT=$APP_PORT docker compose -p $PROJECT up -d"

# ---------- verify ----------
log "Verifying on VPS loopback :$APP_PORT"
ok=0
for _ in $(seq 1 10); do
  if rsh "curl -fsS -o /dev/null http://127.0.0.1:$APP_PORT/ && curl -fsS http://127.0.0.1:$APP_PORT$HEALTH_PATH"; then
    ok=1; echo; break
  fi
  sleep 2
done
if [ "$ok" != 1 ]; then
  warn "Health check failed; last container logs:"
  rsh "cd '$VPS_PATH' && docker compose -p $PROJECT logs --tail=100" || true
  die "deploy failed (rollback: ssh $VPS_SSH 'cd $VPS_PATH && docker tag $IMAGE:previous $IMAGE:latest && APP_PORT=$APP_PORT docker compose -p $PROJECT up -d')"
fi

# ---------- done ----------
log "Deployed. Loopback http://127.0.0.1:$APP_PORT on $VPS_SSH"
if [ -n "$DOMAIN" ]; then
  log "Public URL: https://$DOMAIN (once Nginx + Certbot are set up, §5.7)"
  if [ "${RUN_SMOKE:-0}" = "1" ]; then
    "$ROOT/scripts/smoke.sh" "https://$DOMAIN"
  fi
fi
log "Rollback: ssh $VPS_SSH 'cd $VPS_PATH && docker tag $IMAGE:previous $IMAGE:latest && APP_PORT=$APP_PORT docker compose -p $PROJECT up -d'"
