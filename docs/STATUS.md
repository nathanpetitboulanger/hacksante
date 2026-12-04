# Relais — status for the pitch team (2026-12-04, before 05:00)

**Verdict:** every P0 is in, the §9 demo runs end to end at 390 px and 1440 px with **0 console errors**, smoke
**45/45** and backend tests **48/48** green on the production container. **Not deployed yet** (I2).

## Run it

| What | Command |
|---|---|
| Production-like (only Docker needed) | `./serve.sh --docker` → **http://localhost:8090** (first build ~3 min) |
| Dev (hot reload) | `./serve.sh` → http://localhost:4200 (API :5000, in Docker if no `dotnet`) |
| Tests | `scripts/dotnet.sh test app/backend/CareBridge.sln` · `scripts/smoke.sh http://localhost:8090` (**smoke resets the demo DB**) |
| Reset the demo | In the app: **Réglages → Réinitialiser la démo → Réinitialiser** (back to the profile picker). Or `curl -X POST -H 'X-Persona: nadia' localhost:8090/api/demo/reset` |

Demo clock is fixed: **mardi 30 juin 2026, 18 h 30**. Data lives in `./data/relais-app.db`.

**Upgrading from an earlier local run:** run `./serve.sh --reset-db --docker` once (or stop the app and delete
`data/relais-app.db`). The schema gained columns and the DB is created with `EnsureCreated`, so an old file makes
episodes and insights fail with HTTP 500 while `/api/health` still says ok. The old file is kept as
`data/relais-app.db.bak-<date>`; Réglages → Réinitialiser la démo also repairs it.

## Demo path (exact taps, phone width)

1. Reset. Open `/` → « Qui êtes-vous aujourd’hui ? » → tap **Nadia** → **Tout accepter**.
2. **Aujourd’hui**: « Ce midi, un moment de tension dans la cour. Apaisé en 3 minutes avec Olivier. », ribbon flags midi.
   Scroll to « Les 5 choses à savoir sur Axel » → **Pourquoi ?** on item 1 (« Nouveau · pas encore dans son dossier », 7 épisodes).
3. Tab **Carte** → round play button (6 s sweep; cour + cantine light up at midi) → tap **La cour** (« 7 épisodes, surtout à midi »)
   → close → **Nos lieux** (3 calm, 2 difficult zones; « Ajouter un lieu » works if time allows).
4. Centre button **Ça monte** → **Premiers signes** (preselected) → chip **Il se tait et se referme** → **Pourquoi ?**
   (« A aidé Axel 5 fois sur 5 ») → **Ça aide**. Avoid strip: « Ne l’obligez pas à s’isoler ».
5. Close (×) → Aujourd’hui → shortcut **Veille** → **Activer la veille** → **Accepter et activer** → **Simuler** →
   **Montée de tension**. Circle ticks appear; **a 20-second ring** runs on « Je gère ». In rehearsal let it run out
   to show the mock call to Mamie Jo; in the pitch tap **Je gère** → **C’est redescendu** → transcript →
   **Enregistrer dans le journal** → toast → **Voir son histoire** (new card « Noté avec Relais »).
6. Aujourd’hui → **Comment s’est passée sa journée ?** → **Bien** → tick **« En soirée »** (this is what triggers the
   « Relais a remarqué : Axel est souvent fatigué en soirée » memory proposal) → Suivant → **Non** → **Bonne** →
   **Envoyer** → « Merci Nadia. C’est noté, et ça aidera Valérie demain. » + tip for tomorrow (memory card fades in after ~2 s).
7. Tab **Entraide**: first card « Pour vous · Parce qu’Axel réagit quand son adulte habituel est absent ou remplacé. »
   → heart. Open it: top reply by **Nathalie, éducatrice** « ça a apaisé la situation 5 fois sur 5 ».
8. Header level chip (sprout icon on phones, labelled « Simple » on desktop) → **Professionnel**: labels change
   (« Mutisme et repli », strategy codes under each action). Then ⚙ **Réglages → Changer de profil → Karim**: 4 children, « Les 3 choses à savoir »,
   « L’essentiel pour le trajet », no Dossier tab. **Valérie** → people icon / rail **L’équipe** (`/equipe`).

Full walk with screenshots: `.claude/orchestra/shots/i1/` (`NN-step-390.png`, `NN-step-1440.png`, `demo-walk.md`).

## Numbers safe for the pitch (all computed from the official Excel; shown on `/equipe` and in the brief)

51 % of episodes break out when the first adult does not know the child (59/116) vs 30 % (89/300) · 170 of 299
identified triggers are not in the child's file (57 %) · early signs seen before 73 % of incidents (302/416) ·
median 9 min when de-escalated vs 35 min when it breaks out · family informed in 35 % (145/416) · Axel: 22 Excel
episodes, 7 with the adult absent/replaced (not in his file), « Je le connais pas, lui. », showing what comes next
helped 5/5 (6/6 after the demo tap « Ça aide »). Do **not** use the vision prompt's « 75 % » claim (no source).

## Done (spec §8.2)

T0-A/B/C foundation · B1 Excel + generated seed (78 children, 416 + 5 incidents, 472 events, 51 staff, 13 places,
5 units, 166 rhythm rows, 217 calendar days, 88 codes) · B2–B4 APIs · F1 design system · F2 welcome, consent,
settings, children, privacy page · F3 Aujourd’hui + Retour du soir · F4 Carte (site plan + Nos lieux MapLibre) ·
F5 Ça monte, Plan B, Après, Veille · F6 Suivi (Résumé, Histoire, Rythme, Mémoire, Dossier, Retours de la maison) ·
F7 Entraide · I1 · P1-1 demo reset · P1-2 · P1-3 generic guidance (« Un enfant que je ne connais pas ») and
automatic difficult-place proposal · P1-4 « Retours de la maison », « À relire » review queue, Consignes editor ·
P1-5 48 xUnit tests · P2-1 `/equipe` · P2-2 « Partager le résumé » · P2-3 PWA install, « Écouter » read-aloud,
phone-frame presentation mode (see below).
**Not done:** I2 deploy; P2-3 LLM rewrite of the brief. The P1-3 / P1-4 / P2-2 additions merged late were covered by
the final smoke, walk and accessibility runs but are not part of the scripted demo.

## Pitch extras (P2-3): phone frame, read-aloud, install

- **Phone frame for a laptop / projector.** Open `http://localhost:8090/aujourdhui?cadre=telephone` (or Réglages →
  « L’application » → **Présentation : cadre téléphone**). From 1024 px wide the app runs inside a centred 390 × 844
  phone (a same-origin iframe, so sheets, the bottom bar, View Transitions and the Ça monte reveal behave exactly as on
  a phone). The room around the phone dims when the screen inside goes calm-dark. Remembered per browser; turn it off
  with « Quitter le cadre » (top right), the same switch inside the phone, or `?cadre=non`. Never active under
  1024 px. Reloading keeps the current screen. The inner scrollbar is hidden (checked at 1× and 2× pixel density: the
  phone’s right edge is clean on scrolling screens).
- **« Écouter » (read-aloud, on the device, French voice).** On the brief card of Aujourd’hui (title + 5 items), the
  Ça monte action card (the action, then « Vous pouvez dire : … »), Plan B (« Étape 1 : … »), and the Veille
  transcript (« Vous : … », « Axel : … »). Second tap = « Arrêter »; leaving the screen stops it. Text is cleaned for
  the ear (no « », ·, codes; « 12 h 13 » → « 12 heures 13 »). Hidden where the browser has no speech synthesis. Uses
  the system’s French voices: on the pitch laptop, test the volume and the voice once (Chrome on Windows / macOS has
  good fr-FR voices; Linux Chromium may have none, then nothing is heard).
- **Install as an app.** Chrome / Edge / Android: Réglages → « L’application » → **Installer** (shown only when the
  browser offers installation, i.e. over HTTPS or localhost and not yet installed), or the install icon in the address
  bar. iPhone: Safari → Partager → « Sur l’écran d’accueil ». Opens on `/aujourdhui`, standalone, Relais icon;
  long-press shortcuts « Ça monte » and « Veille ». The service worker (`src/sw.js`, production builds only) caches
  the app shell and static files, **never `/api`**, and is network-first for pages, so a redeploy shows at once; offline,
  the shell still opens. If an old version ever sticks: DevTools → Application → Service workers → Unregister.

## Design system changes (for the pitch team)

| Date | Component | Change |
|---|---|---|
| 2026-12-04 | `ui-read-aloud` (new, `ui/read-aloud.component.ts`) | Pill button « Écouter » / « Arrêter », 48 px, volume / stop icon, `aria-pressed`, three small level bars while reading (static under reduced motion). Inputs: `text` (string or parts), `label`, `stopLabel`, `what` (screen-reader complement), `variant` soft / ghost / outline, `compact` (icon-only round). Calm-dark tint built in. Exported from `ui/index.ts`. |
| 2026-12-04 | `ui/icons.ts` | Added Lucide `square` (stop) and `monitor-smartphone` (frame switch). |
| 2026-12-04 | `assets/favicon.svg` | Fixed: its comment contained `--`, which made the SVG invalid XML (no visual change). PWA icons in `assets/icons/` (192, 512, maskable, apple-touch) come from the same mark. |
| 2026-12-04 | `styles/base.css` (global typography) | `h1`–`h3`, `.t-h1`–`.t-h3`, `.t-display`: `text-wrap: balance`; `p`, `li`, `blockquote`, `figcaption`: `text-wrap: pretty`. Headings break into even lines and running text no longer ends on a lone word. French inversions in headings (« était-il », « a-t-il ») carry a word joiner (U+2060) so they never split; add `text-wrap` (Tailwind) to a heading to get the old wrapping back (done on the welcome and Enfants titles). No token, selector or `ui/` change. |
| 2026-12-04 | Shell bottom bar (`shell/app-shell.component.html`, not `ui/`) | 8 px side padding on the phone bottom bar, so « Aujourd’hui » no longer touches the screen edge (or the phone-frame corner). No token or `ui/` change. |

**Visual QA pass (qa-visual-1), screens only, no feature change:** Retour du soir « déjà fait » is now a full-height
confirmation with the drawn check; the result shows in two columns on laptops (≥ 1024 px) and its check is visible
with reduced motion (it stayed undrawn before). `/equipe` hero percentages are larger. Carte loading skeleton has
the site plan's rooms. Suivi Résumé: « Vigilance » moved to the top of the side column (after the brief on phones,
unchanged order for Nadia). Entraide « Les plus utiles » no longer truncated at 390 px. Round 2: staff roles follow
the Excel `equipe.genre` (« Éducatrice spécialisée », « Moniteur-éducateur »; inclusive form only if unknown) and
Valérie reads her own label « Éducatrice spécialisée, référente » as Axel's referent (Pro); the Suivi skeleton has
the shape of each tab; Consignes cards keep the text on its own line with edit / delete beside the details. Review
and before/after shots: `.claude/orchestra/shots/qa-visual-1/`.

## Definition of done (§11)

| Item | State |
|---|---|
| `./serve.sh --docker` with only Docker; smoke passes locally | **done** · on the public URL: **gap** (not deployed) |
| `/api/health` counts | **done** (incidents 421 = 416 Excel + 5 generated home episodes) |
| No invented child/place/strategy; Lucas & Emma (colleague) gone; advice shows evidence | **done** (the Excel itself has young people named Emma and Lucas: those are dataset rows, kept) |
| §9 script < 5 min at 390 and laptop, no English, no emoji, 0 console errors, no dead end | **done** (also with reduced motion) |
| Three personas + audience filter (driver never gets diagnosis, family context, narratives) | **done** (smoke + tests) |
| Simple / Professionnel switch changes vocabulary and density live | **done** |
| AI outputs labelled, no automatic emergency call, no restraint technique | **done** |
| Tokens only, reduced motion, contrast/targets §7.8 | **done**: no hex outside `tokens.css`, no CDN / Google Fonts, reduced motion clean. Audit at 390 × 844: **Lighthouse accessibility 100** on all 16 screens (welcome, Aujourd’hui, Carte, Ça monte, Plan B, Veille, the 5 Suivi tabs, Entraide feed + post, Retour du soir, Réglages, `/equipe`); **axe-core (WCAG 2.1 A/AA + best practices): 0 violations** on 18 screens (also Nos lieux, Karim’s list). Targets ≥ 48 px (≥ 64 px for the crisis controls: gauge, signs, Ça aide / Pas d’effet, Appeler / Souffle / Plan B, Je gère, avoid strip). Exceptions, all ≥ 24 px (WCAG 2.5.8 AA) with text labels: day-ribbon bars (32 × 145), heatmap cells (≈ 36 × 40), month-calendar days (44 × 44), the hall strip on the site plan (36 px high); header and secondary buttons in Ça monte / Veille are 48 px. |
| Colleague's endpoints serve Excel data | **done** (`/api/childprofiles/J067/detail` → Axel, 27 incidents, 8 ranked interventions) |
| « Données fictives » on every screen | **done** (the full-screen mock call shows « Simulation · aucun appel réel » instead) |
| Deployed, rollback known, reset available, backup local instance | **partial**: reset + local instance ready; deploy and rollback documented in `docs/deploy.md`, **not run** |

Grep checks: no `DateTime.Now` in business code (only `UtcNow` defaults in the colleague's legacy CRUD and entity
defaults); `new Date()` only in `ClockService` and calendar-grid arithmetic.

## Known gaps and deviations from the spec

- **Suivi « En chiffres simples » shows the DITEP journal only** (`/insights?source=EXCEL`): « 12 fois sur 22,
  ça s’est apaisé avant la crise », « 10 min pour s’apaiser, en général. Quand ça éclate : 36 minutes. » These are
  **Axel's own medians** (9.5 → 10 and 36 min); the spec's « 9 / 35 » are the establishment-wide medians over 416
  episodes (pitch numbers above, shown on `/equipe`). Home and app episodes are separate lines under it:
  « À la maison : 5 moments notés, 4 apaisés. », and after the demo's Veille save « Noté avec Relais : 1 moment,
  apaisé. » (the DITEP figures do not move), then « En tout, 27 (28) moments dans son histoire » → Histoire.
  Scope wording elsewhere: Rythme opens with « D’après 27 moments en tout : 22 au DITEP, 5 à la maison. »;
  brief item 5 says « 7 épisodes au DITEP en juin… » (home episodes, incl. a Veille save at home, are not counted
  there; « Aujourd’hui : … » still mentions every moment of the day); `/equipe` child cards « 27 épisodes cette
  année, en tout »; Enfants list « … en 30 jours, en tout ».
- **Aujourd’hui after the demo's Veille save**: the « Aujourd’hui au DITEP » card keeps only the DITEP (Excel)
  episode (« Ce midi, un moment de tension dans la cour. »); the Veille / Après save shows in its own card below,
  « Ce soir à la maison » · « Un moment de tension. » · « Apaisé en 6 minutes, avec vous. » · « Noté avec Relais ».
  Off-site places now read as phrases everywhere (« À la maison », « Dans la voiture », « au supermarché »), e.g.
  Histoire « Ce soir, à la maison : un moment de tension… ».
- **Driver minimisation (§3.3) for episodes**: for the transport audience (Karim), `/day`, `/episodes`, `/calendar`,
  `/insights`, `/brief` and `/map` (points, Nos lieux proposal) only use the DITEP journal, app episodes at a DITEP
  place and episodes a driver noted himself; never the family’s notes (`FAMILLE`) nor an app episode at home / off
  site (`ChildFacts.VisibleToDriver`, test `AudienceFilterTests.Driver_never_gets_home_or_family_episodes`). Karim’s
  figures therefore count DITEP episodes only: his brief says « Lui montrer la suite du programme (3 fois sur 3) »
  where Nadia’s says « 5 fois sur 5 » (her home notes count too). The colleague’s legacy
  `/api/Incidents` CRUD is not persona-aware and not used by the app (unchanged).
- **« Pour vous » scoring**: the observed-trigger term is weighted by frequency (3 × count / max) instead of the
  spec's flat 3 for the top 3, so the adult's-absence post reliably ranks first for Axel.
- **Karim**: the driver persona is generated; the Excel also has a young person named Karim (`J040`), unrelated.
- **INC0414** (today 12:13, the hero episode): its trigger is `NON_IDENTIFIE` in the Excel, so the card says
  what happened and who calmed him, not why.
- Veille no-answer delay is **20 s** (demo pacing), not the « 3 minutes » of the copy table.
- Spec step 10 quotes « Nathalie · Éducatrice »: she is the top **reply** inside the first post (author Grégory, parent).
- Map tiles (Nos lieux) need the network (OpenFreeMap); fallback: the « Au DITEP » tab works offline.
- Smoke writes to the DB and resets it: never run it without `--read-only` on production.
- Lighthouse’s unscored, experimental « label-content-name-mismatch » flags rich cards (persona cards, Plan B
  numbers, Réglages switches, `/equipe` child cards): their accessible name holds the visible title but not every line
  (tagline, description). WCAG 2.5.3 is met; left as is.

## Deployment

**Not deployed.** Procedure, prerequisites and rollback: `docs/deploy.md` (same image/port/volume contract as the
live mockup; the old image is kept as `relais-web:previous`). Keep `./serve.sh --docker` running locally as backup.
