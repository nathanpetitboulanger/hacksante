# Relais — front end (Angular 17.3)

Built on the colleague's CareBridge Support frontend (package name kept: `carebridge-frontend`).

```bash
npm ci
npx ng serve --port 4200            # /api → http://localhost:${API_PORT:-5000} (proxy.conf.js)
API_PORT=5101 npx ng serve --port 4201
npx ng build                         # → dist/carebridge-frontend/browser (copied by the root Dockerfile)
```

Works with the host's Node 26 and in `node:22-alpine`. Without a backend, dev builds fall back to typed fixtures (`core/api/with-fixture.ts`), so the shell and the persona picker work on their own.

## Layout (SPEC §3.5)

- `src/styles/tokens.css`: **the** design tokens (SPEC §7.2, verbatim; the pitch deck imports it). `base.css`: reset, typography, focus ring, utilities, derived `--c-on-primary` / `--c-on-solid`. `tailwind.config.js` maps Tailwind on the variables (`bg-surface`, `text-ink-2`, `bg-primary-700`, `text-tension-ink`, `shadow-2`, `rounded-lg`, `duration-base`…). No hex anywhere else.
- `src/app/core/`: `api/models.ts` (contract, orchestrator-owned), `api/*.api.ts` (one service per feature), `session.store.ts`, `meta.store.ts`, `clock.service.ts` (demo clock; never `new Date()` for business logic), `vocab.service.ts` (Simple / Professionnel labels), `persona.interceptor.ts`, `motion.ts`, `fr.ts` (French typography helpers), `with-fixture.ts`.
- `src/app/ui/`: the design system (SPEC §7.4), `imports: [...UI]` from `ui/index.ts`. Hidden gallery at **`/ui`** (light and calm-dark side by side).
- `src/app/shell/`: banner, header, bottom bar, desktop rail, toasts, route announcements.
- `src/app/features/<name>/<name>.page.ts`: one folder per feature, with a `<name>.copy.ts` for its French strings.

Icons: Lucide, registered in `ui/icons.ts`. To add one, put its kebab-case name in `scripts/icons.txt`, then run `node scripts/make-icons.cjs && node scripts/check-icons.cjs scripts/icons.txt`. Use `<ui-icon name="map-pin" />`.

API contract notes (shapes, serialisation, endpoint → service map): see [`docs/api-contract-notes.md`](../../docs/api-contract-notes.md). Screenshots for review: `screenshots/t0/` (`node scripts/screenshots.cjs`, which needs `npm install --no-save playwright-core` and a local Chromium).
