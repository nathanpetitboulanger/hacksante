# 02 · Technical specification

## 1. Architecture

```
                ┌──────────────────────── one Docker image: relais-web ────────────────────────┐
 Phone (PWA) ──▶│  Uvicorn :8000                                                               │
   React SPA    │   ├─ /api/*      FastAPI routers (auth, spaces, children, passes, guidance,   │
   + SW cache   │   │              moments, incidents, tips, oncall, insights, import, audit)    │
   + IndexedDB  │   ├─ /assets/*   built React bundle (hashed, immutable cache)                 │
                │   └─ /*          SPA fallback → index.html                                    │
                │  SQLite (WAL) at /app/data/relais.db  ◀── bind mount ./data                    │
                └───────────────────────────────────────────────────────────────────────────────┘
```

- **A single service, image and port.** FastAPI serves both the API and the built SPA. This keeps the deployment to one container (the "entry service" in the ship-docker-vps model) and makes the "one-shot" deployment realistic.
- The **guidance engine is pure, shared logic**. It's implemented in Python (source of truth, used by the API and tests) and **mirrored in TypeScript** for offline Mode Relais. A shared JSON fixture of input/output cases runs against both implementations in CI to keep them in sync.
- SQLite in WAL mode with `busy_timeout=5000` is plenty for a hackathon and a pilot (single node, low write volume).

## 2. Tech choices

| Layer | Choice | Notes |
|---|---|---|
| Backend | Python 3.12, **FastAPI**, Pydantic v2, **SQLAlchemy 2.0** (sync ORM), Uvicorn | Sync SQLAlchemy + SQLite is simplest and fast enough |
| Deps | **uv** (`pyproject.toml` + `uv.lock`) | |
| Auth | `argon2-cffi`, `PyJWT`, httpOnly cookie | See §6 |
| Rate limit | Small in-process token bucket (dependency) | Login/register/pass redeem |
| Frontend | **React 18 + Vite + TypeScript**, React Router 6, TanStack Query, **Tailwind CSS** | |
| PWA | `vite-plugin-pwa` (Workbox) + `idb-keyval` | Offline cards, library, event queue |
| Extras | `qrcode.react` (passes), `recharts` (insights), Web Speech API (voice), Vibration API (breathing) | No camera scanner needed: QR opens the URL natively |
| Tests | `pytest` + `httpx` TestClient; `vitest` for the TS engine; `scripts/smoke.sh` (curl) post-deploy | |
| Container | Multi-stage Dockerfile: `node:22-alpine` build → `python:3.12-slim` runtime, non-root | |

## 3. Repository layout

```
hacksante/
├── backend/
│   ├── pyproject.toml, uv.lock
│   ├── app/
│   │   ├── main.py            # app factory, routers, static + SPA fallback, startup (migrate, seed)
│   │   ├── config.py          # pydantic-settings from env
│   │   ├── db.py              # engine (WAL pragmas), SessionLocal, Base
│   │   ├── models.py          # SQLAlchemy models (§4)
│   │   ├── schemas.py         # Pydantic I/O
│   │   ├── security.py        # hashing, JWT cookie, current_user, rbac helpers, rate limit
│   │   ├── audit.py           # audit(event, actor, child, meta)
│   │   ├── routers/           # auth.py spaces.py children.py cards.py passes.py context.py
│   │   │                      # guidance.py moments.py incidents.py tips.py oncall.py
│   │   │                      # insights.py imports.py audit.py trips.py health.py
│   │   ├── engine/
│   │   │   ├── guidance.py    # §5
│   │   │   ├── synthesis.py   # card draft from incidents (§4.10 product)
│   │   │   └── audience.py    # card field filtering per preset
│   │   ├── fhir.py            # FHIR R4 export
│   │   └── seed/
│   │       ├── library.json   # guidance cards (FR)
│   │       ├── tips.json      # Savoirs d'expérience seed
│   │       ├── generate.py    # synthetic DITEP fallback generator (80 children / 400 incidents)
│   │       ├── importer.py    # CSV/JSON → models with mapping
│   │       └── mapping.yaml   # column mapping for the official dataset
│   └── tests/
├── frontend/
│   ├── package.json, vite.config.ts, tailwind.config.ts, index.html
│   └── src/
│       ├── main.tsx, App.tsx, routes/…, components/…
│       ├── api/               # typed fetch client + TanStack Query hooks
│       ├── engine/guidance.ts # mirror of backend engine
│       ├── offline/           # idb cache, sync queue
│       └── relais/            # Mode Relais screens, Souffle, Bulle, Voix
├── shared/engine_cases.json   # cross-language engine fixtures
├── data/                      # SQLite + uploads (gitignored, bind-mounted)
├── Dockerfile
├── .dockerignore
├── docker-compose.yml         # local docker run
├── deploy/
│   ├── docker-compose.prod.yml
│   ├── deploy.sh
│   └── nginx-host.conf.template
├── scripts/smoke.sh
├── serve.sh                   # local dev (hot reload)
├── deploy.sh                  # thin wrapper → deploy/deploy.sh
├── .env.example
└── docs/
```

## 4. Data model

All IDs are UUID4 strings, all timestamps are UTC ISO-8601, and JSON columns use SQLite `JSON`. Every child-scoped table carries `space_id` for cheap RBAC filtering.

```text
users            id, identifier (unique, lowercased; email or username), display_name,
                 password_hash, role_hint, created_at, last_login_at, deleted_at

spaces           id, name, kind (demo_template|demo_sandbox|structure|family), created_by,
                 is_fictional (bool), created_at
memberships      id, space_id, user_id, role (admin|referent|staff|family|guest), created_at
                 UNIQUE(space_id, user_id)
invite_codes     id, space_id, code (6 chars, unique), role (staff|family), expires_at, uses, max_uses

children         id, space_id, first_name, last_initial, birth_date (or age), dev_age_note,
                 communication_mode (verbal|few_words|non_verbal|pictos), diagnosis_note (sensitive),
                 external_ref (dataset id), created_at
child_family     child_id, user_id                          # family members linked to a child
cards            id, child_id, version, status (draft|validated), validated_by, validated_at,
                 content JSON {how_to_talk, link_signal, signs[], soothers[], avoid[], bulle{},
                               triggers[], in_my_words, routines, team_notes},
                 source (manual|synthesis|import), created_by, created_at
                 # latest validated version is the live card; history kept
strategy_stats   child_id, strategy_key, tried, helped, last_used_at   # drives "8/10"
consents         id, child_id, audience (transport|replacement|camp|family), granted_by,
                 granted_at, revoked_at

context_notes    id, child_id, level (green|orange|red), tags JSON, free_text (full audiences only),
                 author_id, created_at, expires_at                      # Mot du jour

passes           id, token (32 bytes urlsafe, unique), space_id, child_ids JSON (1..n → Pass Trajet),
                 audience, created_by, expires_at, revoked_at, redeemed_by (nullable), redeemed_at
trips            id, space_id, name, date, child_ids JSON, driver_user_id, created_by

guidance_cards   id, key (stable), text, subline, icon, levels JSON, lien JSON (yes|no|any),
                 age_bands JSON, settings JSON, tags JSON, conflicts_with JSON,
                 source (has_rbpp|terrain|dataset), source_ref, status (draft|validated), weight

moments          id, space_id, child_id (nullable), user_id, age_band, setting, started_at,
                 ended_at, client_id (for offline idempotency)
moment_events    id, moment_id, at, type (lien|level|card_shown|helped|no_effect|bulle_start|
                 bulle_end|souffle|call|sms|emergency|voice), payload JSON

incidents        id, space_id, child_id, occurred_at, setting, location_label, duration_min,
                 intensity (1..4), outcome (deescalated|tipped|unknown), triggers JSON, signs JSON,
                 strategies JSON [{key, helped}], other_children_involved (bool),
                 adult_wellbeing (1..5, nullable), narrative, source (import|debrief),
                 moment_id (nullable), reported_by, created_at

tips             id, space_id (null = global), author_id, author_badge, text (≤280),
                 age_bands, settings, levels, signs JSON, source_url, status (pending|validated),
                 validated_by, helped_count, created_at
tip_votes        tip_id, user_id  UNIQUE

oncall_slots     id, space_id, name, phone, weekdays JSON, start_time, end_time, is_fallback

audit_log        id, at, actor_id, space_id, child_id, action (card.read|card.update|pass.create|
                 pass.redeem|pass.revoke|incident.read|export|import|member.change|…), meta JSON, ip_hash
```

**Indexes:** `memberships(user_id)`, `children(space_id)`, `cards(child_id, status, version desc)`, `incidents(space_id, occurred_at)`, `incidents(child_id)`, `context_notes(child_id, expires_at)`, `passes(token)`, `audit_log(space_id, at)`.

**Migrations:** `Base.metadata.create_all()` at startup + a tiny versioned `schema_version` table with idempotent `ALTER` steps (enough for a hackathon; Alembic is P2).

### Demo sandbox cloning

At startup, if `SEED_DEMO=1` and no `demo_template` space exists, the app creates it: it runs the importer on `DATASET_PATH` if provided, otherwise `seed/generate.py`, then loads the library, tips and on-call slots.
`POST /api/spaces/demo` **clones the template** into a new `demo_sandbox` space owned by the caller. The clone is a single SQL transaction using `INSERT … SELECT` with remapped UUIDs (≈ 80 children + 400 incidents + cards, well under 100 ms on SQLite). Sandboxes inactive for 30 days are purged by a startup/daily task. This only ever runs **inside the app**, never as a VPS command.

## 5. Guidance engine

**Input**

```json
{ "age_band": "7-10", "level": "orange", "lien": "yes", "setting": "transport",
  "vehicle_moving": true, "child_id": "…optional…",
  "already_shown": ["lower_voice"], "no_effect": ["offer_choice"] }
```

**Algorithm (deterministic, explainable):**

1. **Safety override.** If `level == red` or `lien == no`, restrict to cards tagged `safety` for that context. If `setting == transport && vehicle_moving`, pin `pull_over` first.
2. **Candidate pool** = validated library cards matching `level`, `lien`, `age_band` and `setting`, plus validated tips promoted to the pool (`helped_count ≥ 5`).
3. **Child layer** (if the caller is allowed to read the child's live card):
   - Prepend the card's `soothers[]` as child cards (they become `child:<key>` items with the child's own wording).
   - **Remove** every candidate whose `conflicts_with` intersects the child's `avoid[]` tags (e.g. `touch`, `eye_contact_demand`, `crowding`).
   - Replace the generic `link_signal` wording with the child's.
4. **Score** each candidate:
   `score = base_weight + 2·child_bonus + 1.5·success_rate_smoothed + 0.5·context_bonus`
   where `success_rate_smoothed = (helped + 1) / (tried + 2)` from `strategy_stats` (Laplace), and `context_bonus` applies when today's Mot du jour tags match the card's tags (e.g. `sensory` cards on "nuit difficile").
5. Drop anything in `already_shown ∪ no_effect`. Sort by score, return the **top 1 as `next` plus 2 alternates**, each with a `why` string built from the factors that contributed:
   - `"Recommandation générale · 7–10 ans · transport"`
   - `"Spécifique à Léo · a aidé 8 fois sur 10"`
   - `"Retenu car : nuit difficile signalée ce matin"`
6. Always append one **adult-care** card every 3 steps ("Vous faites bien. Respirez.").

The function is pure (`decide(input, library, card, stats, context) -> Output`) so it runs identically offline in TS. `shared/engine_cases.json` contains ≥ 25 fixtures (every level × lien combination, transport moving, avoid-conflict suppression, child override).

## 6. Auth, RBAC, security

**Registration (open, no email check).** `POST /api/auth/register {identifier, display_name, password, role_hint}`
- `identifier` is trimmed and lowercased, 3–254 characters, unique. It can look like an email but is never verified or contacted.
- Password ≥ 8 characters and not in a tiny built-in list of common passwords. Hashed with **argon2id**.
- Response: sets the session cookie and returns `me`.

**Session.** A JWT (HS256, `SECRET_KEY`) in a cookie `relais_session`: `HttpOnly; SameSite=Lax; Secure` (in prod; `COOKIE_SECURE=1`); 14-day expiry, sliding refresh when < 7 days remain. Claims: `sub`, `iat`, `exp`, `ver` (bumped on password change or logout-all).

**CSRF.** SameSite=Lax + every mutating request must carry `X-Requested-With: relais` (the SPA client adds it; cross-site forms can't).

**Rate limits.** register 5/min/IP, login 10/min/IP + 5 failures/identifier → 60 s cooldown, pass redeem 20/min/IP.

**RBAC matrix** (space-scoped):

| Action | admin | referent | staff | family (linked child) | guest (pass) |
|---|---|---|---|---|---|
| Read card (full) | ✓ | ✓ | staff view | family view | pass audience view |
| Edit / validate card | ✓ | ✓ | draft only | draft (own child) + validate own child | – |
| Post Mot du jour | ✓ | ✓ | ✓ | ✓ | – |
| Create / revoke pass | ✓ | ✓ | – | ✓ (own child, if consent recorded) | – |
| Mode Relais + debrief | ✓ | ✓ | ✓ | ✓ | ✓ (for pass children) |
| Read incidents | ✓ | ✓ | ✓ | own child | – |
| Insights, import, audit, members | ✓ | ✓ (no members) | – | – | – |
| Validate tips | ✓ | ✓ | – | – | – |

Guests are created by pass redemption: `membership(role=guest)` + the pass's `child_ids` and `audience` restrict what they can read. When a pass expires or is revoked, access stops on the next request, and the client purges its cache on the next sync, or at `expires_at` while offline.

**Other measures:** strict Pydantic validation, ORM-only queries, output encoding by React (no `dangerouslySetInnerHTML`), security headers set by FastAPI middleware (`Content-Security-Policy: default-src 'self'; media-src 'self' https:; frame-src https://www.youtube-nocookie.com`, `X-Content-Type-Options`, `Referrer-Policy: same-origin`, `Permissions-Policy` limiting camera/mic), IPs stored only as salted hashes in the audit log, **no analytics or third-party scripts**. "Delete my account" anonymises authored records and deletes the user row.

## 7. Dataset import

The official dataset (≈80 profiles, ≈380–400 incident reports, one fictional DITEP) arrives by email **[B§5]** and its exact format isn't known yet. The importer is built to adapt in minutes:

- Accepts **CSV, JSON, or XLSX** (via `openpyxl`), one file for profiles and one for incidents (or a single workbook with 2 sheets).
- `seed/mapping.yaml` maps source columns to model fields, with simple transforms (`split: ";"`, `enum_map`, `date_format`, `age_from_birthdate`).
- Free-text columns (signs, triggers, techniques) are normalised into **keys** through a keyword dictionary (`seed/vocab.yaml`, FR synonyms → `strategy_key` / `sign_key` / `trigger_key`). Unmatched values are kept as free text and listed in the import report.
- Produces an **import report** (rows read/created/skipped, unmapped values) shown in `/team/import`.
- After import: recompute `strategy_stats` from incidents, then run **synthesis** to create **draft** cards for every child. In the demo template these drafts are auto-marked `validated` by the system user "Équipe démo", because the data is fictional.
- **Fallback:** if no dataset is present, `seed/generate.py` builds a comparable synthetic set (combination grid: age band × communication mode × triggers × setting × outcome), seeded for reproducibility, with obviously-unrealistic combinations filtered out (mirroring what the organisers did **[B§5]**).

## 8. Interoperability

- `GET /api/incidents/{id}/fhir` → FHIR R4 `Bundle` (type `collection`): `Patient` (pseudonymised, `identifier` = internal id), `Observation` (category `social-history`, behaviour episode with components for intensity, duration, outcome), `Procedure` entries for de-escalation strategies used, `Encounter` (setting), `Practitioner`/`RelatedPerson` for the reporter role.
- `GET /api/spaces/{id}/export/incidents.csv` and `…/cards.json`: plain exports for professional software.
- Import mapping (§7) is the inbound side. The roadmap names connectors to the DPI/DUI (patient record and medico-social user record software) of medico-social structures, **Pro Santé Connect** for professional SSO, and **MSSanté** for sending reports. The data model already separates `external_ref`.

## 9. API (prefix `/api`, JSON)

```
GET    /health                                   → {"status":"ok","db":"ok","version":"…"}

POST   /auth/register | /auth/login | /auth/logout
GET    /auth/me                                  → user + memberships
DELETE /auth/me                                  → delete account

GET    /spaces                                   → my spaces
POST   /spaces                     {name}        → create structure (admin)
POST   /spaces/demo                              → clone demo template into my sandbox
POST   /spaces/join                {code}
GET    /spaces/{sid}/members       PATCH /spaces/{sid}/members/{uid} {role}
POST   /spaces/{sid}/invites       {role, max_uses, days}

GET    /spaces/{sid}/children?q=   POST /spaces/{sid}/children
GET    /children/{cid}             PATCH /children/{cid}
GET    /children/{cid}/card        → audience-filtered live card (+ audit card.read)
PUT    /children/{cid}/card        {content, status}   → new version
POST   /children/{cid}/card/synthesize          → draft with evidence
GET    /children/{cid}/card/versions
POST   /children/{cid}/consents    {audience}   DELETE /consents/{id}

POST   /children/{cid}/context     {level, tags, free_text?}
GET    /children/{cid}/context                   → active Mot du jour

POST   /passes                     {child_ids[], audience, duration} → {token, url, expires_at}
GET    /passes/{token}                          → public preview (child first names, issuer, expiry; no card data)
POST   /passes/{token}/redeem                   → binds to current user
DELETE /passes/{id}                             → revoke
GET    /passes?child_id=                        → list (issuer view)

POST   /trips   GET /trips/{id}/brief            → cards + pair cautions + Mots du jour (P1)

GET    /guidance/library?since=                  → library for offline cache (ETag)
POST   /guidance/next              {engine input} → {next, alternates[], safety, adult_care}

POST   /moments                    {client_id, child_id?, age_band, setting}
POST   /moments/{mid}/events       [{at, type, payload}]      (idempotent by client_id+at+type)
POST   /moments/{mid}/debrief      {outcome, duration_min, helped[], triggers[], wellbeing, narrative?}
                                                 → incident + updated strategy_stats

GET    /children/{cid}/incidents   GET /spaces/{sid}/incidents?from=&to=
GET    /incidents/{id}             GET /incidents/{id}/fhir
GET    /spaces/{sid}/export/incidents.csv

GET    /tips?age=&setting=&level=&sign=   POST /tips   POST /tips/{id}/vote   POST /tips/{id}/validate

GET    /spaces/{sid}/oncall        PUT /spaces/{sid}/oncall   GET /spaces/{sid}/oncall/now

GET    /spaces/{sid}/insights      → heatmap, by_setting, by_trigger, before_tipping_rate,
                                     strategy_effect[], stale_cards[], wellbeing_trend
POST   /spaces/{sid}/import        multipart (profiles, incidents, mapping?) → import report
GET    /spaces/{sid}/audit?child_id=&action=
```

Errors: `{"detail": "…", "code": "…"}` with standard HTTP status codes. Pagination: `?limit=&cursor=`.

## 10. Frontend notes

- **Offline:** the service worker precaches the app shell. On login and every 10 min online, the client syncs `library`, the cards and context for children reachable by the user, and passes. They're stored in IndexedDB with an `expires_at`, and expired entries are purged on app start. Mode Relais runs `engine/guidance.ts` locally and only calls `/guidance/next` when online to log; the result is identical. Moment events go into a queue flushed with exponential backoff.
- **Mode Relais** is a route with no app chrome, `wake-lock` requested (screen stays on), and a pre-loaded `SpeechSynthesisUtterance` voice (`fr-FR`). Haptic breathing pattern: `navigator.vibrate([400,600,400,600,...])` approximating 4 s in / 6 s out with pulse groups. Feature-detected.
- **Bulle** opens the child's URL in an in-app iframe when the domain is allowlisted (YouTube-nocookie, uploaded MP4); otherwise it opens a new tab with an on-screen timer kept by the app.
- State: TanStack Query for the server, small React context for the current space and moment.
- i18n: FR strings in one `fr.ts` (EN not required).

## 11. Configuration (`.env`)

```dotenv
APP_PORT=8090                     # VPS loopback port (prod) / docker-compose local port
SECRET_KEY=change-me              # openssl rand -hex 32
DATABASE_URL=sqlite:////app/data/relais.db
COOKIE_SECURE=1                   # 0 for http local dev
SEED_DEMO=1
DATASET_PATH=                     # e.g. /app/data/dataset/ (profiles.csv, incidents.csv)
PUBLIC_URL=https://relais.example.org   # used in pass links
LLM_ENABLED=0                     # optional synthesis rewriting
LLM_API_KEY=
LLM_MODEL=
LOG_LEVEL=info
```

## 12. Testing

- **Backend (pytest):** register/login/logout, duplicate identifier, rate limit; RBAC matrix (parametrised); pass create → redeem → read → revoke → 403; audience filtering (transport never sees `diagnosis_note`/`triggers` with family tags); demo clone isolation (user A can't see B's sandbox); engine fixtures; debrief updates stats; importer on a fixture CSV; FHIR bundle validates against a minimal schema check.
- **Frontend (vitest):** engine fixtures (same JSON); offline queue.
- **Smoke (`scripts/smoke.sh BASE_URL`):** `GET /api/health` → register a random user → `POST /spaces/demo` → list children → get a card → `POST /guidance/next` → start a moment + debrief → assert 200s. It runs locally after `serve.sh`/`docker compose up` and remotely after deploy.

## 13. Performance budgets

- SPA initial JS ≤ 250 kB gzip (code-split `/team` insights + recharts).
- `/api/guidance/next` p95 < 50 ms; card read p95 < 80 ms on the VPS.
- Mode Relais: first instruction visible ≤ 300 ms after the 2nd tap (local engine).
