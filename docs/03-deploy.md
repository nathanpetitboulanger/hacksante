# 03 · Local dev, Docker, and one-shot deployment (Hostinger MCP)

This follows the **ship-docker-vps** conventions: one entry service, published on VPS **loopback only**, behind host Nginx with TLS. Persistent state goes in a bind-mounted `data/`, `.env` is never committed, and **nothing is ever deleted on the VPS**.

## 1. Values

| Placeholder | Value | Source |
|---|---|---|
| `PROJECT` | `relais` | fixed |
| Service / image | `web` → `relais-web:latest` | fixed |
| `ENTRY_PORT` | `8000` (Uvicorn in container) | fixed |
| `APP_PORT` | `8090` by default; **pick a free port** after inspecting the VPS | VPS inspection |
| `HEALTH_PATH` | `/api/health` | fixed |
| Persistent state | `./data` → `/app/data` (SQLite `relais.db`, uploads, optional dataset) | fixed |
| `VPS_SSH` | `root@<VPS IP>` | **Hostinger MCP** (VPS list) |
| `VPS_PATH` | `/root/code/relais` | default |
| `DOMAIN` | `relais.<user domain>` if the domain is on Hostinger DNS; otherwise the VPS default hostname (`srvXXXXXX.hstgr.cloud`) or `relais.<ip-dashed>.sslip.io` | **Hostinger MCP** (domains/DNS) or fallback |
| Architecture | build `linux/amd64` unless the MCP or `uname -m` says otherwise | VPS inspection |

## 2. Local development: `serve.sh`

`./serve.sh` gives one-command hot-reload dev:

1. Checks for `uv`, `node` ≥ 20 and `npm`; prints install hints if missing.
2. If `.env` is missing, copies `.env.example` and writes a random `SECRET_KEY`, `COOKIE_SECURE=0`, `DATABASE_URL=sqlite:///./data/relais.db`.
3. `mkdir -p data`; `uv sync` in `backend/`; `npm ci` in `frontend/` (only if `node_modules` is missing or the lockfile changed).
4. Starts **both** processes with prefixed, coloured logs, and `trap` kills both on Ctrl-C:
   - `uv run uvicorn app.main:app --reload --host 127.0.0.1 --port 8000` (cwd `backend/`, env from `../.env`)
   - `npm run dev -- --host 127.0.0.1 --port 5173` (Vite proxies `/api` → `http://127.0.0.1:8000`)
5. Prints: `Relais dev → http://localhost:5173 (API http://localhost:8000/api/health)`.

Flags:
- `./serve.sh --docker` runs `docker compose up --build` instead (production-like, http://localhost:8090).
- `./serve.sh --reset-db` moves the existing `data/relais.db` to `data/relais.db.bak-<timestamp>` (no delete) and reseeds.
- `./serve.sh --test` runs `uv run pytest` and `npm test`, then exits.

## 3. Docker

### `Dockerfile` (repo root, multi-stage)

```dockerfile
FROM node:22-alpine AS front
WORKDIR /front
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build                      # → /front/dist

FROM python:3.12-slim AS runtime
ENV PYTHONDONTWRITEBYTECODE=1 PYTHONUNBUFFERED=1 UV_COMPILE_BYTECODE=1
COPY --from=ghcr.io/astral-sh/uv:0.5 /uv /usr/local/bin/uv
WORKDIR /app
COPY backend/pyproject.toml backend/uv.lock ./
RUN uv sync --frozen --no-dev --no-install-project
COPY backend/ ./
COPY --from=front /front/dist ./static
RUN useradd -u 1000 -m relais && mkdir -p /app/data && chown -R relais /app/data
USER relais
EXPOSE 8000
HEALTHCHECK --interval=30s --timeout=3s CMD python -c "import urllib.request;urllib.request.urlopen('http://127.0.0.1:8000/api/health')"
CMD ["/app/.venv/bin/uvicorn","app.main:app","--host","0.0.0.0","--port","8000","--proxy-headers","--forwarded-allow-ips","*"]
```

`.dockerignore`: `.git`, `.env`, `data`, `.deploy-build`, `**/node_modules`, `**/__pycache__`, `**/.venv`, `frontend/dist`, `raw_sources`, `docs`.

### `docker-compose.yml` (local)

```yaml
services:
  web:
    build: .
    image: relais-web:dev
    env_file: .env
    environment:
      COOKIE_SECURE: "0"
    volumes:
      - ./data:/app/data
    ports:
      - "${APP_PORT:-8090}:8000"
```

### `deploy/docker-compose.prod.yml`

```yaml
services:
  web:
    image: relais-web:latest
    env_file: .env
    volumes:
      - ./data:/app/data
    ports:
      - "127.0.0.1:${APP_PORT}:8000"
    restart: unless-stopped
```

Data permissions: `VPS_PATH/data` must be writable by uid 1000. `deploy.sh` runs `chown 1000:1000 data` on first creation. That changes ownership only and deletes nothing.

### `deploy/nginx-host.conf.template`

The template from the ship-docker-vps skill: `server_name DOMAIN;` with `proxy_pass http://127.0.0.1:APP_PORT;`, forwarded headers, `client_max_body_size 20m` (dataset import). Certbot adds the 443 block.

## 4. `deploy.sh`

`./deploy.sh` is a wrapper that execs `deploy/deploy.sh`. Behaviour (ship-docker-vps template, adapted):

```text
config      PROJECT=relais APP_PORT HEALTH_PATH=/api/health VPS_SSH VPS_PATH PLATFORM=linux/amd64 SYNC_DATA=0
            (read from env or deploy/.deploy.env, which is gitignored)
preflight   .env exists; SECRET_KEY not "change-me"; COOKIE_SECURE=1; PUBLIC_URL set;
            ssh VPS_SSH true; docker + compose present remotely
build       docker buildx build --platform $PLATFORM --load -t relais-web:latest .
bundle      docker save → images.tar; copy deploy/docker-compose.prod.yml → docker-compose.yml; .env;
            data/ only if SYNC_DATA=1 (warns: overwrites production data); tar -czf
upload      ssh mkdir -p $VPS_PATH/data (+ chown 1000 on first creation); scp bundle
remote      cd $VPS_PATH && tar -xzf bundle && docker load -i images.tar
            && (docker image inspect relais-web:latest → tag relais-web:previous, best-effort, before load)
            && APP_PORT=… docker compose up -d
verify      retry 10× (2 s): curl -fsS http://127.0.0.1:$APP_PORT/ and $HEALTH_PATH
            on failure → docker compose logs --tail=100, exit 1
done        prints the URL; optionally runs scripts/smoke.sh https://$DOMAIN
```

Manual rollback (documented, not automatic): `docker tag relais-web:previous relais-web:latest && docker compose up -d`.

## 5. One-shot deployment plan with the Hostinger MCP

The goal: in **one Claude Code session**, after the app is built, go from repo to a public HTTPS URL where anyone can sign up. The agent runs the steps below in order. It stops and asks **only** at the marked confirmation points or if a check fails.

### 5.0 Prerequisites (human, once)

1. A Hostinger API token (hPanel → Account → **API**).
2. The Hostinger MCP server added to Claude Code (package and env var name to confirm against Hostinger's README at setup time):
   ```bash
   claude mcp add hostinger --env API_TOKEN=<token> -- npx -y hostinger-api-mcp@latest
   ```
3. A local SSH key (`~/.ssh/id_ed25519.pub`) and Docker with `buildx` installed locally.
4. Optional: the domain to use, if it's managed in Hostinger DNS.

### 5.1 Discover (MCP, read-only)

Load the Hostinger tools (`ToolSearch "hostinger"`) and **confirm the actual tool names** (they're expected to look like `VPS_getVirtualMachinesV1`, `VPS_getPublicKeysV1`, `VPS_attachPublicKeyV1`, `VPS_getFirewallListV1`, `VPS_createFirewallRuleV1`, `domains_getDomainListV1`, `DNS_getDNSRecordsV1`, `DNS_updateDNSRecordsV1`, `VPS_getProjectListV1`).

- List VPS instances → choose the running one (ask if there are several). Record **id, IPv4, hostname, OS template, state**.
- List domains → is the intended domain on Hostinger? Read its DNS zone (read-only).
- List firewalls attached to the VPS → are 22/80/443 allowed?
- List Docker Manager projects (if available) → note the ports in use.

### 5.2 Access (MCP, additive only)

- Try `ssh -o BatchMode=yes root@<IP> true`.
- If it fails: register the local public key through the MCP (create the public key + attach it to the VM). **Never** reset the root password or recreate the VM.

### 5.3 Inspect the VPS (SSH, read-only; skill checklist)

```bash
ssh root@IP 'hostname; whoami; uname -m; cat /etc/os-release | head -2'
ssh root@IP 'docker --version; docker compose version; nginx -v; certbot --version'
ssh root@IP 'ls -la /etc/nginx/sites-available /etc/nginx/sites-enabled'
ssh root@IP 'docker ps --format "table {{.Names}}\t{{.Image}}\t{{.Ports}}\t{{.Status}}"'
ssh root@IP 'ss -ltnp | grep -E ":(80|443|8090)\b" || true'
ssh root@IP 'ls -la /root/code 2>/dev/null; find /code /root/code -maxdepth 2 -name "docker-compose*.yml" 2>/dev/null'
```

- Choose `APP_PORT`: 8090, or the next free port in 8090–8099.
- Set `PLATFORM` from `uname -m` (`x86_64` → `linux/amd64`, `aarch64` → `linux/arm64`).
- If Docker, Nginx or Certbot is missing → **⚠ confirmation point A**: "Install with `apt-get install -y docker.io docker-compose-plugin nginx certbot python3-certbot-nginx`?" (installation only, no removal).
- If `/root/code/relais` already exists and isn't ours → stop and ask.

### 5.4 Name and network (MCP)

- **Domain on Hostinger:** read the zone. If `relais` doesn't exist → **⚠ confirmation point B** → add **one** `A relais → <IP>` record (TTL 300) **without overwriting other records**. Never touch the apex, `www`, MX or TXT. If `relais` already exists → ask.
- **No domain:** use the VPS default hostname from the MCP (`srvXXXXXX.hstgr.cloud`) if it resolves to the IP, else `relais.<a-b-c-d>.sslip.io`. No DNS change needed.
- **Firewall:** if a Hostinger firewall is attached and lacks 80/443 (or 22) → add accept rules (additive), then sync. Never delete rules or deactivate the firewall.
- Wait for DNS: `dig +short DOMAIN` == IP (poll up to ~5 min).

### 5.5 Configure (local)

- Create `.env` from `.env.example`: `SECRET_KEY=$(openssl rand -hex 32)`, `COOKIE_SECURE=1`, `SEED_DEMO=1`, `APP_PORT`, `PUBLIC_URL=https://DOMAIN`. Never print secret values.
- Create `deploy/.deploy.env` with `VPS_SSH`, `VPS_PATH`, `APP_PORT`, `PLATFORM`, `DOMAIN`.
- If the official dataset is in `data/dataset/`, the **first deploy** uses `SYNC_DATA=1` **only for `data/dataset/`** (the bundle includes `data/dataset`, never a local `relais.db`).

### 5.6 Ship

```bash
./serve.sh --test          # backend + frontend tests must pass
./deploy.sh                # build → bundle → scp → load → up → loopback health check
```

### 5.7 Expose (SSH; **⚠ confirmation point C**)

The only files created outside `VPS_PATH`:

```bash
# create one new site file from the template (refuse if it already exists)
# (the template is shipped in the deploy bundle at $VPS_PATH/nginx-host.conf.template)
test ! -e /etc/nginx/sites-available/relais && \
  sed "s/DOMAIN/$DOMAIN/g; s/APP_PORT/$APP_PORT/g" "$VPS_PATH/nginx-host.conf.template" \
    > /etc/nginx/sites-available/relais
test ! -e /etc/nginx/sites-enabled/relais && \
  ln -s /etc/nginx/sites-available/relais /etc/nginx/sites-enabled/relais
nginx -t && systemctl reload nginx
certbot --nginx -d "$DOMAIN" --non-interactive --agree-tos --register-unsafely-without-email --redirect
```

If either file already exists, stop and ask: **create only, never edit existing sites**.

### 5.8 Verify (public)

```bash
curl -I https://DOMAIN                       # 200, HSTS/security headers present
curl -fsS https://DOMAIN/api/health          # {"status":"ok","db":"ok"}
scripts/smoke.sh https://DOMAIN              # register → demo sandbox → card → guidance → debrief
```

Then the agent **reports**: URL, VPS id/IP, `APP_PORT`, which DNS/firewall changes were made, and the rollback command.

### 5.9 Safety rules (non-negotiable for the agent)

**Never** (on the VPS or through the MCP): `rm`/`rm -rf`, `docker system prune`, `docker volume rm`, `docker compose down -v`, editing or removing existing Nginx sites or `sites-enabled` symlinks, printing `.env` values, recreating/reinstalling/stopping/restarting the VM, resetting passwords, deleting or resetting DNS records, deleting firewall rules or firewalls, deleting Docker Manager projects.

**Allowed after confirmation:** installing missing packages; creating one DNS record; adding firewall accept rules; creating `/etc/nginx/sites-available/relais` and its symlink; `nginx -t`; reloading Nginx only if the test passes; running Certbot for `DOMAIN`.

**Allowed without asking:** all read-only MCP calls; read-only SSH inspection; creating and updating files inside `VPS_PATH`; `docker load`; `docker compose up -d` in `VPS_PATH`.

### 5.10 Copy-paste prompt for the one-shot session

> Deploy Relais following `docs/03-deploy.md` §5. Use the Hostinger MCP to find my VPS, set up SSH access, DNS for `relais.<my-domain>` (or fall back to sslip.io) and the firewall. Inspect the VPS read-only, pick a free `APP_PORT`, generate `.env`, run tests, `./deploy.sh`, then set up Nginx + Certbot and run the public smoke test. Respect every safety rule in §5.9 and stop only at confirmation points A, B and C.

## 6. Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| 502 from Nginx | wrong `APP_PORT` in site file, container down, or Uvicorn bound to 127.0.0.1 in the container (must be 0.0.0.0) |
| `exec format error` | wrong arch → `PLATFORM=linux/arm64 ./deploy.sh` (or amd64) |
| `sqlite3.OperationalError: unable to open database file` | `VPS_PATH/data` not writable by uid 1000 |
| Login works on http but not https | `COOKIE_SECURE` mismatch, or missing `X-Forwarded-Proto` / `--proxy-headers` |
| Pass links point to localhost | `PUBLIC_URL` not set in prod `.env` |
| Certbot fails | DNS not propagated yet, port 80 blocked by Hostinger firewall, or `nginx -t` failing |
| PWA serves stale UI after deploy | the service worker uses `registerType: 'autoUpdate'` + hashed assets; `index.html` and `sw.js` are served with `Cache-Control: no-cache` |
