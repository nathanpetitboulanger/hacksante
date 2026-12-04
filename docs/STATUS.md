# Relais — status for the pitch team (2026-12-04, final regression)

**Verdict:** every P0 and the P1 / P2 polish are in. Final regression on a clean production container
(`relais-web:final-qa`, fresh `data/`): smoke **45/45**, backend tests **65/65**, §9 demo walk **29/29** at 390 px,
1440 px and 390 px with reduced motion, steps 1–6 inside the phone frame at 1440 px: **0 console errors, 0 HTTP ≥ 400**.
**Live at https://relais.nathan-petitboulanger.fr** (commit `4b30b3b`, deployed 2026-12-04 ~13:30; see the end). **Feature freeze 13:00 Paris: after that, bug fixes only.**

## Run it

| What | Command |
|---|---|
| Production-like (only Docker needed) | `./serve.sh --docker` → **http://localhost:8090** (first build ~3 min) |
| Dev (hot reload) | `./serve.sh` → http://localhost:4200 (API :5000, in Docker if no `dotnet`) |
| Tests | `scripts/dotnet.sh test app/backend/CareBridge.sln` · `scripts/smoke.sh http://localhost:8090` (**smoke resets the demo DB**; never without `--read-only` on production) |
| Reset the demo | **Réglages → Réinitialiser la démo → Réinitialiser** (back to the profile picker), or `curl -X POST -H 'X-Persona: nadia' localhost:8090/api/demo/reset` |

Demo clock is fixed: **mardi 30 juin 2026, 18 h 30**. Data: `./data/relais-app.db`. Coming from an older local run,
run `./serve.sh --reset-db --docker` once (the schema grew; an old file gives HTTP 500 on episodes while `/api/health`
says ok; it is kept as `data/relais-app.db.bak-<date>`).

## Demo path (exact taps, phone width; verified 2026-12-04 on the final image)

1. Reset. Open `/` → « Qui êtes-vous aujourd’hui ? » → **Nadia** → **Tout accepter**.
2. **Aujourd’hui**: card « Aujourd’hui au DITEP » « Ce midi, un moment de tension dans la cour. Apaisé en 3 minutes avec
   Olivier. », ribbon « À midi (repas, récré) : moment sensible ». Scroll to « Les 5 choses à savoir sur Axel »
   (**Écouter** reads it aloud) → **Pourquoi ?** on item 1 (« Nouveau · pas encore dans son dossier », 7 épisodes sur 27).
3. Tab **Carte** → round play button (6 s sweep; cour and cantine light up at midi) → tap **La cour** (« 7 épisodes,
   surtout à midi ») → close → **Nos lieux** (3 calm, 2 difficult places; « Ajouter un lieu » works if time allows).
4. Centre button **Ça monte** → **Premiers signes** → chip **Il se tait et se referme** → « Montrez la suite du
   programme, étape par étape. » → **Pourquoi ?** (« A aidé Axel 5 fois sur 5 ») → **Ça aide** (« Ça marche. Continuez
   doucement. »). Avoid strip: « Ne l’obligez pas à s’isoler ».
5. Close (×) → Aujourd’hui → shortcut **Veille** → **Activer la veille** → **Accepter et activer** → **Simuler** →
   **Montée de tension**: circle ticks (Valérie, Mamie Jo), **20-second ring** on « Je gère ». In rehearsal let it run
   out to show the mock call to Mamie Jo; in the pitch tap **Je gère** → **C’est redescendu** → transcript →
   **Enregistrer dans le journal** → toast « C’est noté. Merci, ça aidera la prochaine personne. » → **Voir son
   histoire** (new card « Noté avec Relais »). Back on Aujourd’hui the save has its own card « Ce soir à la maison ».
6. Aujourd’hui → **Comment s’est passée sa journée ?** → **Bien** → tick **« En soirée »** (triggers the « Relais a
   remarqué : Axel est souvent fatigué en soirée » memory proposal) → Suivant → **Non** → **Bonne** → **Envoyer** →
   « Merci Nadia. C’est noté, et ça aidera Valérie demain. » + « Pour demain » tip (memory card fades in after ~2 s).
7. Tab **Entraide**: first card « Pour vous · Parce qu’Axel réagit quand son adulte habituel est absent ou
   remplacé. » → heart. Open it: top reply by **Nathalie, éducatrice** « ça a apaisé la situation 5 fois sur 5 ».
8. *(Optional, not in the scored path)* Tab **Vidéos** (6th tab, rail on laptops): two looping clips, swipe up for
   the next one, thumbs up / down. A mockup (see Pitch extras); skip it if time is short.
9. Header level chip (sprout icon on phones, « Simple » on desktop) → **Professionnel**: labels change (« Mutisme et
   repli », strategy codes). ⚙ **Réglages → Changer de profil → Karim**: 4 children, « L’essentiel pour le trajet »,
   no Dossier tab. **Valérie** → people icon / rail **L’équipe** (`/equipe`, « 51 % »).

Script and screenshots: `.claude/orchestra/shots/final-qa/`, re-run after the Vidéos tab in
`.claude/orchestra/shots/final-regression/` (`walk.cjs`: `BASE=… WIDTH=390|1440 [REDUCED=1]
[FRAME=1 ONLY=22]`; `NN-step-<width>[-reduced|-frame].png`, `walk-*.md`).

## Numbers safe for the pitch (all computed from the official Excel)

- **Establishment-wide** (`/equipe`, 416 DITEP episodes): **51 %** of episodes break out when the first adult does not
  know the child (**59/116**) vs **30 %** otherwise (**89/300**) · 170 of 299 identified triggers are not in the child’s
  file (57 %) · early signs seen before 73 % of incidents (302/416) · median **9 min** when de-escalated vs **35 min**
  when it breaks out · family informed in 35 % (145/416).
- **Axel, Suivi « En chiffres simples »** (DITEP journal only): « **12 fois sur 22**, ça s’est apaisé avant la crise »;
  « **10 min** pour s’apaiser, en général. Quand ça éclate : **36 minutes**. » These are **Axel’s own medians** (9.5 →
  10, 36), not the DITEP-wide 9 / 35 quoted in the spec. Home and app episodes are separate lines under it
  (« À la maison : 5 moments notés, 4 apaisés. », after the Veille save « Noté avec Relais : 1 moment, apaisé. »); the
  DITEP figures never move. 22 Excel episodes, 7 with the adult absent / replaced (not in his file), « Je le connais
  pas, lui. ».
- **« Montrer la suite du programme »: Nadia sees 5 sur 5 (6 sur 6 after the demo tap « Ça aide »), Karim sees
  3 sur 3.** Not a bug: the driver only gets DITEP episodes (minimisation §3.3), Nadia’s figure also counts her own
  home notes. Karim’s brief says « au DITEP », Nadia’s « au DITEP et à la maison ».
- Do **not** use the vision prompt’s « 75 % » claim (no source).

## Done (spec §8.2)

T0 foundation · B1 Excel + generated seed (78 children, 416 + 5 incidents, 472 events, 51 staff, 13 places, 5 units,
166 rhythm rows, 217 calendar days, 88 codes, 36 forum posts) · B2–B4 APIs · F1 design system · F2 welcome, consent,
settings, children, privacy · F3 Aujourd’hui + Retour du soir · F4 Carte (site plan + Nos lieux MapLibre) · F5 Ça
monte, Plan B, Après, Veille · F6 Suivi (Résumé, Histoire, Rythme, Mémoire, Dossier, Retours de la maison) · F7
Entraide · I1 · P1-1 demo reset · P1-2 · P1-3 generic guidance (« Un enfant que je ne connais pas ») and automatic
difficult-place proposal · P1-4 « Retours de la maison », « À relire » queue, Consignes editor · P1-5 65 xUnit tests ·
P2-1 `/equipe` · P2-2 « Partager le résumé » · P2-3 PWA, read-aloud, phone frame · driver minimisation everywhere.
I2 deploy (live, see Deployment). **Not done:** P2-3 LLM rewrite of the brief.

Definition of done (§11): all **done**, deploy included. Lighthouse accessibility **100** on 16 screens, axe-core **0**
violations on 18 screens, targets ≥ 48 px (≥ 64 px crisis controls; exceptions ≥ 24 px with labels: day-ribbon bars,
heatmap cells, month-calendar days, site-plan hall strip). No hex outside `tokens.css`, no CDN, no English, no emoji,
« Données fictives » on every screen (the mock call shows « Simulation · aucun appel réel »). No `DateTime.Now` in
business code. The colleague’s `/api/childprofiles/J067/detail` serves Excel data (Axel, 27 incidents).

## Pitch extras (P2-3)

- **Phone frame for a laptop / projector**: `http://localhost:8090/aujourdhui?cadre=telephone` (or Réglages →
  « L’application » → **Présentation : cadre téléphone**). From 1024 px the app runs in a centred 390 × 844 phone
  (same-origin iframe: sheets, bottom bar, transitions behave as on a phone); the room dims with calm-dark screens.
  Remembered per browser; off with « Quitter le cadre », the switch inside, or `?cadre=non`. Reload keeps the screen.
- **« Écouter » (read-aloud, on device, French voice)** on 4 places: Aujourd’hui brief, Ça monte action card, Plan B,
  Veille transcript. Second tap « Arrêter »; leaving stops it. **Test the voice and volume on the pitch laptop**
  (Chrome on Windows / macOS has fr-FR voices; Linux Chromium may have none, then nothing is heard).
- **Install as an app**: Réglages → « L’application » → **Installer** (Chrome / Edge / Android, over HTTPS or
  localhost), or the address-bar icon; iPhone: Safari → Partager → « Sur l’écran d’accueil ». Opens on `/aujourdhui`,
  shortcuts « Ça monte » and « Veille ». The service worker caches the shell, **never `/api`**, network-first for
  pages. Stale version: DevTools → Application → Service workers → Unregister.

- **Vidéos tab (mockup, not wired)**: `/videos`, 6th item of the bottom bar and the rail. TikTok-style vertical feed of
  two looping clips (`assets/videos/clip-1.mp4`, `clip-2.mp4`, ≈ 6.5 MB, muted; tap the video for sound). « J’aime » /
  « Je n’aime pas » are local only (nothing saved, nothing sent to the API, lost on reload). The visible clip plays on
  its own, except with reduced motion (system or Réglages): then the round **play** button starts it. Off-screen
  clips load lazily; the service worker never caches `.mp4` files.

## Design system changes (for the pitch team)

| Date | Component | Change |
|---|---|---|
| 2026-12-04 | `ui-read-aloud` (new, `ui/read-aloud.component.ts`) | Pill button « Écouter » / « Arrêter », 48 px, volume / stop icon, `aria-pressed`, three small level bars while reading (static under reduced motion). Inputs: `text` (string or parts), `label`, `stopLabel`, `what` (screen-reader complement), `variant` soft / ghost / outline, `compact` (icon-only round). Calm-dark tint built in. Exported from `ui/index.ts`. |
| 2026-12-04 | `ui/icons.ts` | Added Lucide `square` (stop) and `monitor-smartphone` (frame switch). |
| 2026-12-04 | `assets/favicon.svg` | Fixed: its comment contained `--` (invalid XML), no visual change. PWA icons in `assets/icons/` (192, 512, maskable, apple-touch) come from the same mark. |
| 2026-12-04 | `styles/base.css` (global typography) | `h1`–`h3`, `.t-h1`–`.t-h3`, `.t-display`: `text-wrap: balance`; `p`, `li`, `blockquote`, `figcaption`: `text-wrap: pretty`. French inversions in headings (« était-il ») carry a word joiner (U+2060); add `text-wrap` (Tailwind) to a heading to get the old wrapping back (done on the welcome and Enfants titles). No token, selector or `ui/` change. |
| 2026-12-04 | Shell bottom bar (`shell/app-shell.component.css`, not `ui/`) | Six tabs since the Vidéos tab: columns weigh 3fr (two left tabs) / 2fr (three right tabs), never narrower than their label, so the raised « Ça monte » button stays centred (exact from 430 px, ≤ 6 px off at 390, 15 px at 360) and no label touches another from 360 px; labels a little tighter (−0.025em) below 400 px, side padding 2 px at 360–389 px. Below 360 px: six equal columns (labels may overlap). No token or `ui/` change. |
| 2026-12-04 | Shell bottom bar (`shell/app-shell.component.html`, not `ui/`) | 8 px side padding on the phone bottom bar, so « Aujourd’hui » no longer touches the screen edge (or the phone-frame corner). No token or `ui/` change. |

Visual QA passes (screens only, `.claude/orchestra/shots/qa-visual-1/`, `qa-visual-2/`): Retour du soir « déjà fait »
full-height confirmation, two columns on laptops; larger `/equipe` hero percentages; Carte and Suivi skeletons shaped
like their screens; « Vigilance » at the top of the Suivi side column; staff roles follow the Excel gender
(« Éducatrice spécialisée »); Consignes cards tidied; polish on Ça monte, Veille and the bottom bar.

## Known gaps and deviations from the spec

- **Driver minimisation (§3.3)**: for Karim, `/day`, `/episodes`, `/calendar`, `/insights`, `/brief`, `/map` only use the
  DITEP journal, app episodes at a DITEP place and episodes a driver noted; never family notes nor app episodes at home
  (test `Driver_never_gets_home_or_family_episodes`). Hence the 3 sur 3 above. The colleague’s legacy `/api/Incidents`
  CRUD is not persona-aware and not used by the app.
- Scope wording: Rythme « D’après 27 moments en tout : 22 au DITEP, 5 à la maison. »; brief item 5 counts DITEP
  episodes only; `/equipe` cards « 27 épisodes cette année, en tout ». Off-site places read as phrases (« À la maison »,
  « Dans la voiture »).
- « Pour vous » ranking weights the observed trigger by frequency (not the spec’s flat 3), so the adult’s-absence post
  ranks first for Axel.
- Karim the driver is generated; the Excel also has a young person named Karim (`J040`), unrelated. The Excel’s own
  Emma and Lucas rows are dataset rows, kept (the colleague’s invented ones are gone).
- **INC0414** (today 12:13, hero episode) has trigger `NON_IDENTIFIE` in the Excel: the card says what happened and who
  calmed him, not why.
- Veille no-answer delay is **20 s** (demo pacing), not the copy table’s « 3 minutes ».
- Spec step 10’s « Nathalie · Éducatrice » is the top **reply** inside the first post (author Grégory, parent).
- **Vidéos tab** is a mockup: two fixed clips, votes kept in memory only, no backend, no data from the Excel. The
  clips are served `no-cache` with an ETag (revalidated, 304 when unchanged), like every non-hashed file.
- Nos lieux map tiles need the network (OpenFreeMap); offline fallback: the « Au DITEP » tab.
- Lighthouse’s unscored « label-content-name-mismatch » flags rich cards (accessible name = visible title, not every
  line). WCAG 2.5.3 is met; left as is.

## Final regression log (final-qa, 2026-12-04)

Clean tree (`git clean -ndx` empty), `docker compose -p final-qa up --build` on port 8100 with a fresh `data/`. Checks:
PWA (manifest 200 `application/manifest+json`, SW active, 49 cached files, none under `/api`); « Écouter » present on
the 4 places; Karim’s `/day`, `/brief`, `/episodes` hold no home or family episode after Nadia’s Veille save at home;
`/equipe` 59/116 and 89/300. **One bug fixed:** Karim’s brief « Ce qui l’apaise » evidence said « au DITEP et à la
maison » while his counts are DITEP-only; it now says where the counted tries happened (test added).

## Post-freeze regression (final-regression, 2026-12-04, after the Vidéos tab)

Clean tree, `docker compose -p final-regression up --build` on port 8102 with a fresh `data/`: smoke **44/44** + B2–B4,
backend tests **65/65**, demo walk **29/29** at 390 px, 1440 px and 390 px reduced motion, steps 1–6 in the phone
frame: **0 console errors, 0 HTTP ≥ 400**. Vidéos at 360 / 390 / 1440: both clips 200/206 `video/mp4`, loop, votes
toggle, « Données fictives » banner, nothing autoplays under reduced motion; `sw.js` never caches `.mp4`.
**Fixed:** six-tab bottom bar (labels overlapped at 360–390 px, « Ça monte » 31 px left of centre); Vidéos page
(autoplay ignored reduced motion, no keyboard play/pause, votes without `aria-pressed`, hard-coded colours,
both clips preloaded in full).

## Deployment

**Live: https://relais.nathan-petitboulanger.fr** — commit **`4b30b3b`** (`feat/final-app`, post-freeze regression
green), deployed 2026-12-04 **~13:30 Paris** with `./deploy.sh` by the dispatcher (procedure: `docs/deploy.md`). VPS
loopback health ok (first probe got a connection reset while the app was starting; the retry was ok).
Checks on the public URL after the deploy: `scripts/smoke.sh --read-only` **43/43**; headless Chromium at 390 and 1440:
Nadia → Aujourd’hui (12 h 13 card) and `/videos` (2 clips) render, **0 console errors, 0 HTTP ≥ 400**.

Deploy history today: `167c255` (~09:50) → `b664f0d` (first Vidéos tab, deployed by hand) → `4b30b3b` (~13:30).
Images on the VPS: `relais-web:latest` = 4b30b3b, `relais-web:previous` = the b664f0d image, `relais-web:mockup` = the
original FastAPI/React mockup.

- **Rollback to the previous deploy (b664f0d):**
  `ssh root@72.60.94.113 'cd /root/code/relais && docker tag relais-web:previous relais-web:latest && APP_PORT=8090 docker compose -p relais up -d'`
- **Rollback to the mockup:** same command with `relais-web:mockup` instead of `relais-web:previous`.
- **Reset the demo data before the pitch:** Réglages → « Réinitialiser la démo » (or
  `curl -X POST -H 'X-Persona: valerie' https://relais.nathan-petitboulanger.fr/api/demo/reset`). Never run the full
  smoke (without `--read-only`) against production.
- Backup: `./serve.sh --docker` locally (http://localhost:8090).
