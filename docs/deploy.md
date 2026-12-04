# Deploying Relais

The final app ships as **one Docker image** (`relais-web:latest`: Angular build served from ASP.NET Core
`wwwroot`, SQLite in `/app/data`). It keeps the mockup's contract (port **8000** in the container,
volume **`./data:/app/data`**, health **`/api/health`**), so the VPS directory and Nginx site created for
the mockup (branch `spec/app-design`, `docs/03-deploy.md`) work unchanged. Spec: `docs/SPEC.md` §3.7.

| File | Role |
|---|---|
| `Dockerfile`, `.dockerignore` | 3 stages: `node:22-alpine` (ng build) → `dotnet/sdk:8.0` (publish, checks the seed JSON is in the output) → `dotnet/aspnet:8.0` (runs as uid 1000) |
| `docker-compose.yml` | Local production-like run (`./serve.sh --docker`), port `${RELAIS_PORT:-8090}` |
| `deploy/docker-compose.prod.yml` | Shipped to the VPS as `$VPS_PATH/docker-compose.yml`: loopback `127.0.0.1:${APP_PORT}`, `Seed__ResetOnStart=false`, `Demo__Now=2026-06-30T18:30:00` |
| `deploy/deploy.sh` (`./deploy.sh` wrapper) | Build, `docker save`, scp, `docker load`, `docker compose up -d`, loopback health check |
| `deploy/nginx-host.conf.template` | Host Nginx site, created once on the VPS (already exists from the mockup) |
| `scripts/smoke.sh` | End-to-end check of a running instance; `--read-only` for the public URL |

## 1. Before deploying: verify locally

```bash
./serve.sh --docker                    # http://localhost:8090 (RELAIS_PORT to change)
scripts/smoke.sh http://localhost:8090 # resets the demo DB, then health, logins, deep link, B2–B4 checks
```

The full smoke **writes** to the database (it calls `POST /api/demo/reset` first, then creates feedback,
crisis, forum and zone records). Never run it without `--read-only` against production.

## 2. Deploy

Prerequisites (already true on the dev machine that deployed the mockup): ssh key access to the VPS,
Docker with `buildx`, `deploy/.deploy.env` (gitignored) with at least `VPS_SSH`, and optionally
`VPS_PATH` (default `/root/code/relais`), `APP_PORT` (default 8090, or read from `.env`),
`PLATFORM` (default `linux/amd64`), `DOMAIN`.

```bash
./deploy.sh                      # or RUN_SMOKE=1 ./deploy.sh to run the read-only smoke on https://$DOMAIN
scripts/smoke.sh --read-only https://<domain>
```

What it does on the VPS: extracts the bundle into `$VPS_PATH` (compose file, Nginx template, and the
local `.env` when there is one), tags the running `relais-web:latest` as `relais-web:previous`, loads the
new image and runs `docker compose -p relais up -d`. The new app creates and seeds
`data/relais-app.db` on its first start (about 2 s); the mockup's `data/relais.db` is left untouched.
The .NET app needs no secret; `.env` is only kept so a rollback to the mockup still gets its settings.

**This replaces the live mockup at the same URL.** Ask before running it if that has not been agreed
(spec §10, open question 3).

## 3. Rollback

The script prints the exact command; with the defaults:

```bash
ssh "$VPS_SSH" 'cd /root/code/relais && docker tag relais-web:previous relais-web:latest && APP_PORT=8090 docker compose -p relais up -d'
```

`relais-web:previous` is the image that was running before the **last** deploy: after a second deploy of
the new app it no longer points to the mockup. To keep the mockup image reachable, tag it once on the VPS
before the first deploy (`docker tag relais-web:latest relais-web:mockup`).

## 4. Operations

- **Reset the demo data:** `curl -X POST -H 'X-Persona: valerie' https://<domain>/api/demo/reset`
  (or Réglages → « Réinitialiser la démo » once task P1-1 adds that button).
- **Logs:** `ssh "$VPS_SSH" 'cd /root/code/relais && docker compose -p relais logs --tail=100'`.
- **Demo clock:** `Demo__Now` in `deploy/docker-compose.prod.yml` (redeploy to change it).
- **Caching:** hashed bundles are served with `Cache-Control: immutable` (one year) and `index.html`
  with `no-cache`, so a redeploy is picked up on the next page load. Responses are brotli/gzip compressed
  by Kestrel.

## 5. Safety rules (from the mockup's `docs/03-deploy.md` §5.9)

Never on the VPS: `rm`, `docker system prune`, `docker volume rm`, `docker compose down -v`, editing or
removing existing Nginx sites, printing `.env` values, restarting the VM, touching DNS or firewall rules.
Allowed without asking: read-only inspection, writing files inside `$VPS_PATH`, `docker load`,
`docker tag`, `docker compose up -d` in `$VPS_PATH`.
