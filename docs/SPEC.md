# Relais — final app specification (C# + Angular)

> **Audience:** the Opus orchestrator and its parallel workers. **Status:** ready to implement.
> **Language rule:** everything a user sees is **French**. Code, comments, commits, docs are **English**.
> **Companion files:** [`docs/data/excel-schema.json`](data/excel-schema.json) (every sheet, column, vocabulary, counts), [`docs/data/vocab-fr.json`](data/vocab-fr.json) (plain-language labels, icons, action wording for every Excel code), [`docs/data/excel_schema_extract.py`](data/excel_schema_extract.py) (how the schema extract was produced).

## 0. Decisions at a glance

| Topic | Decision |
|---|---|
| Product name | **Relais** (user-facing brand, kept from the mockup and its domain). Code keeps the colleague's names (`CareBridgeApi`, `carebridge-frontend`) to avoid rename churn. Brand string lives in one place (`core/brand.ts`). |
| Stack | **ASP.NET Core 8 Web API + EF Core 8** (colleague's backend) and **Angular 17.3 standalone + signals** (colleague's frontend). No stack change, no Angular upgrade. |
| Database | **SQLite** via `Microsoft.EntityFrameworkCore.Sqlite` (replaces SQL Server LocalDB, which is Windows-only and blocks Linux/Docker). `EnsureCreated()` + seeder, no migrations. |
| Excel loading | **Committed JSON generated from the `.xlsx`** by `tools/excel_to_seed.py` (lossless, one file per sheet). The backend seeds SQLite from that JSON at first start. Rationale in §5.2. |
| Auth | **One-tap demo personas** (no password). `X-Persona` header. Three personas: parent, driver, referent educator. |
| AI | **Deterministic and mocked** (templates over Excel data). Labelled "généré par IA · à vérifier". Optional real LLM is P2 behind a flag. Never required for the demo. |
| Demo clock | The app's "now" is fixed to **mardi 30 juin 2026, 18:30** (last day of the Excel school year) through `Demo:Now`. All Excel dates are kept as-is, nothing is shifted or hidden. |
| Demo child | **Axel, 7 ans** (Excel `J067`, 22 incidents, unit JOUR-1 « Les Sources », référente Valérie `P10`). His real Excel pattern carries the whole story (§1.4). |
| Design | Warm, calm, premium. Tokens in **one file**: `app/frontend/src/styles/tokens.css`. Tailwind (built, not CDN) reads the tokens. Icons: Lucide. Motion: Angular animations + `motion`. |
| Map | Two views: **site plan of the DITEP** (SVG, 100 % Excel-driven, with a time-of-day slider) and **"Nos lieux"** geographic map (MapLibre GL + OpenFreeMap, green/red zones, generated coordinates). |
| Deploy | Single Docker image (Angular built into ASP.NET `wwwroot`), same port/volume contract as the mockup, shipped with the existing `deploy/deploy.sh` to the existing VPS. |
| Local toolchain | This machine has **no .NET SDK**, Node **v26**, no Angular CLI, Docker **29** + Compose. Everything must build with Docker alone; native `dotnet` is optional (§2.3, §3.6, §10). |

**Deadline warning.** The challenge deck says the hackathon ends **Friday 4 Dec 16:00** (26 h from Thursday 14:00); the handoff says 20:00. Plan against the earlier one: **P0 demo-ready by 05:00** (pitch work starts then), **feature freeze 13:00**, deployed and rehearsed by 14:30.

---

## 1. Product summary

### 1.1 The problem (from the challenge deck, ASEI Défi 2)

A DITEP supports children, teenagers and young adults (up to 20) with conduct and behaviour disorders. Aggressiveness "naît de l'interaction entre la personne, ses relations avec les autres et son environnement" and is worked on **before, during and after** each episode, by the team **and** by the young person. The challenge asks for a digital solution acting on one or more of six cells (team × person, avant / pendant / après), with three objectives:

1. **Prévenir les passages à l'acte**: know the child better (warning signs, triggers, favourable contexts), a knowledge "qui dépasse le DITEP, construite avec tous les partenaires".
2. **Médier avant la crise**: adapted, individual actions, including the child's voice ("Quand je sens que la crise arrive, que fait-on ensemble ?").
3. **Contenir pendant la crise**: psychological and physical containment support.

**Guard-rails "à respecter absolument":** RGPD and confidentiality, no real data, **no automated diagnosis, no substituted decision**. "Une IA utile doit éclairer la décision humaine, jamais la remplacer." The organisers' briefing adds: the adult is often **untrained, does not know the child, and is alone**; the only device is a phone; the jury is sensitive to interoperability, security, ethics and human connection.

### 1.2 What the Excel itself proves (use these numbers in the UI and the pitch)

Computed from the official dataset (416 incidents, 78 young people):

| Finding | Number |
|---|---|
| When the first adult **does not know** the child, the crisis breaks out far more often | **51 %** (59/116) vs **30 %** (89/300) when they know them |
| Triggers seen in incidents that are **not written in the child's file** | **170 of 299** identified triggers (57 %) |
| The family was informed | **35 %** of incidents (145/416) |
| Early signs were observed before the incident | **73 %** (302/416) |
| A de-escalated episode lasts | **9 min** median vs **35 min** when it breaks out |
| Best strategies overall | showing what comes next 88 % (22/25), accompanied break 81 %, limited choice 72 %, negotiation 72 % |
| Counter-productive ones | touching 40 %, forced isolation 41 %, public confrontation 42 % |
| Understaffed slots | 44 % break out vs 33 % |

### 1.3 Product in one sentence

> **Relais donne à l'adulte qui est seul avec l'enfant ce que savent ceux qui le connaissent : quand ça risque de monter, où, quoi faire, quoi éviter, et qui appeler.** It learns every evening from the family and from every episode, and it connects caregivers to each other.

Four pillars (the vision prompt's concepts):

1. **Comprendre** — the map and the day timeline: where and when it gets hard (Carte, Sa journée, Suivi).
2. **Recueillir** — information collection without effort: evening feedback, mocked on-device crisis detection, AI-prefilled journal.
3. **Agir** — "Ça monte": turnkey actions that calmed *this* child, Plan A / Plan B, 5-things-to-know brief.
4. **S'entraider** — the forum, human in the loop.

### 1.4 Personas and the story

| Persona | Source | Level | Sees |
|---|---|---|---|
| **Nadia, maman d'Axel** (primary, the pitch hero) | name generated; family context from Excel ("Mère isolée en zone rurale, éloignée des soins ; mobilisable par téléphone") | Non formée | Axel only, full parent view |
| **Karim, chauffeur du taxi collectif** | generated (Excel has `L10` transport and "transports par taxi collectif" for JOUR-1) | Non formé | 4 children of his round, **minimal** brief (no diagnosis, no family context, no narratives) |
| **Valérie, éducatrice spécialisée, référente** | Excel `P10` (ES, JOUR-1, CDI, 121 months, trained, **part-time**) | Formée | her 7 referred children (`id_referent = P10`), full file, parents' evening feedback |

**Axel's real pattern in the Excel** (this is the demo's spine, nothing invented):

- 7 ans, accueil de jour temps plein, inclusion en classe ordinaire, 27 min de trajet. 22 incidents: 12 apaisés, 3 crises sans atteinte, 7 passages à l'acte. June 2026 is his worst month (7).
- His file lists three triggers (séparation familiale, retour de week-end, coucher). **The incidents show a fourth one, 7 times, that the file does not mention: "l'adulte habituel est absent ou remplacé"** (`DEC_CHANGEMENT_REFERENT`). His own words in two debriefs: **« Je le connais pas, lui. »**
- Signs: he goes silent and withdraws (`PRE_MUTISME_REPLI`), nervous laughter (`PRE_RIRE_NERVEUX`).
- What works for him: showing what comes next 3/3, distance 2/2, listening and rephrasing 4/6, handing over to a known adult 2/4. What failed: forced isolation 0/1 (a 94-minute crisis), public confrontation 0/1.
- Where and when: cour (7) and classe (7); midday slot S4 (8), Fridays (8).
- Self-harm vigilance: 3 `VIO_SOI` episodes ("se griffe les avant-bras", "parlait de se faire du mal").
- The family was told about 6 of 22 episodes. On the demo day (30 June, 12:13, cour) an episode was calmed in 3 minutes, family not informed in the Excel: Relais shows it to Nadia that evening.

### 1.5 How it answers the jury

| Jury expectation | Relais |
|---|---|
| Act on the 6 cells (avant/pendant/après × équipe/personne) | Avant: brief, day timeline, map. Pendant: Ça monte (Plan A), Plan B, Veille. Après: AI-prefilled journal, evening feedback, forum. The child's voice ("En ses mots") is on the profile. |
| Objective 1, prevent | Triggers/signs/contexts learned from the file **and** from episodes; "ce que le dossier ne dit pas encore". |
| Objective 2, mediate before | Actions ranked by what calmed this child; a sentence to say. |
| Objective 3, contain | Plan B: non-physical containment measures from the Excel (`CON_*`), who to call. No physical technique is ever described. |
| Knowledge beyond the DITEP, with partners | Parent, driver and educator share one picture; evening feedback flows to the referent. |
| Fictional expert data | The whole app is populated from the provided Excel (§5). A "Données fictives" banner is always visible. |
| RGPD, confidentiality | Consent screen, audience minimisation per persona, privacy centre, access journal (mocked, clearly a demo). |
| No automated diagnosis, AI informs | Every AI output is labelled, explains "Pourquoi ?", and needs a human tap. No automatic emergency call. |
| Interface and pitch | §7 design direction; tokens reusable by the pitch deck. |

---

## 2. What exists today

### 2.1 Colleague's code (`raw_sources/code_base_csharp_angular/CareBridgeSupport/`, never edit in place)

| Area | Reality |
|---|---|
| Backend | `backend/CareBridgeApi`, **net8.0**, `Microsoft.NET.Sdk.Web`, EF Core **8.0.10 SqlServer**, Swashbuckle 6.5. `Program.cs`: controllers, Swagger, CORS for :4200, `EnsureCreated()` + `DbSeeder.SeedIfEmpty`. No migrations, no auth, no tests. Port 5000. |
| DB | SQL Server **LocalDB** (Windows only), connection string in `appsettings.json`. `database/CareBridgeDb-schema.sql` is a T-SQL reference. `OnModelCreating` uses SQL Server specifics: `nvarchar(max)`, `SYSUTCDATETIME()`, `decimal(3,2)`, `[Column(TypeName="date")]`. |
| Entities (11) | `ChildProfile`, `BehaviourType`, `Incident`, `IncidentBehaviour`, `IncidentTrigger`, `Intervention`, `InterventionOutcome`, `IncidentIntervention`, `ChildInterventionPreference`, `ChildSupportInstruction` (DO / DONT), `CurrentObservation`. |
| API | `/api/childprofiles` (+ `/{id}/detail` aggregate), `/api/incidents`, `/api/supportinstructions`, `/api/observations`, `/api/catalogues/*`, `/api/analytics/ranked-behaviours\|ranked-interventions/{childId}`. Full CRUD. `AnalyticsController.ComputeRankedInterventions` already computes **success rate per intervention**. |
| Seed | Two invented children (Lucas Martin, Emma Laurent), 4 incidents. To be replaced by the Excel. |
| Frontend | Angular **17.3.12**, standalone, signals, reactive forms, `provideAnimations()`. **One 624-line component and a 1 065-line template**, six tabs (identity, history, analytics, DOs & DON'Ts, current situation, "SQL data inspector"), English UI, emojis as icons. **No router.** Tailwind loaded from the **CDN script** in `index.html`, Inter from Google Fonts. `ApiService` + `models.ts` are clean and typed. Dev proxy `/api → :5000`. |
| Scripts | `start-windows.bat` only. The zip also contains `node_modules/`, `.angular/`, `.vs/` (do not copy). |

### 2.2 Mockup on branch `spec/app-design` ("Relais", FastAPI + React PWA, live at relais.nathan-petitboulanger.fr)

Read with `git show spec/app-design:<path>`. It has the product thinking (docs/01-product.md), a deterministic guidance engine, a French content library (43 cards, 15 tips), the "Mode Relais" flow, and the Docker/VPS deployment (`Dockerfile`, `deploy/`, `serve.sh`, `scripts/smoke.sh`). §6 lists what to take.

### 2.3 Local toolchain (checked on this machine)

| Tool | State | Consequence |
|---|---|---|
| `dotnet` | **missing** | Build/run the backend in Docker (`mcr.microsoft.com/dotnet/sdk:8.0`), or install the SDK user-locally (§10). |
| Node | v26.13.1, npm 12.2.2 | Angular 17 declares `^18.13 \|\| >=20.9`; v26 is untested. If `npm ci`/`ng build` misbehaves, build with `node:22-alpine` in Docker. |
| Angular CLI | not global | Use `npx ng` from `app/frontend/node_modules`. |
| Docker / Compose | 29.9.3 / 5.7.1, `relais-web:latest` image present | Target: one image. |
| Python | 3.14 with `openpyxl` (no pandas, no python-pptx) | `tools/excel_to_seed.py` uses stdlib + openpyxl only; run with `python -I`. |

---

## 3. Architecture

### 3.1 Repository layout (final)

```
hacksante/
├─ app/
│  ├─ backend/
│  │  ├─ CareBridge.sln
│  │  ├─ CareBridgeApi/
│  │  │  ├─ Program.cs  appsettings.json  CareBridgeApi.csproj
│  │  │  ├─ Models/        Entities.cs (colleague's 11, extended) · ExcelEntities.cs · AppEntities.cs
│  │  │  ├─ Data/          CareBridgeDbContext.cs · DbSeeder.cs · ExcelSeeder.cs · GeneratedSeeder.cs · ForumSeeder.cs
│  │  │  ├─ DTOs/          Dtos.cs (colleague's) · Contracts.cs (new API contract, source of truth)
│  │  │  ├─ Controllers/   colleague's 6 + Meta, Auth, Children, Map, Guidance, Feedback, Crisis, Memory, Forum, Demo
│  │  │  ├─ Services/      DemoClock · PersonaContext · Vocab · InsightsService · GuidanceService · BriefService · MapService · CrisisService · ForumService
│  │  │  └─ Seed/
│  │  │     ├─ excel/      jeunes.json incidents.json evenements.json unites.json lieux.json rythme_hebdomadaire.json equipe.json calendrier.json codes.json dictionnaire.json lisezmoi.json
│  │  │     └─ generated/  vocab-fr.json personas.json geo.json site-plan.json forum-extra.json memory.json crisis-script.json
│  │  └─ CareBridgeApi.Tests/        (xUnit, P1)
│  ├─ frontend/                      (Angular 17, see §3.5)
│  └─ data-source/Ditep_Defi2_jeu_de_donnees_v2.xlsx   (copy of the official file, committed for reproducibility)
├─ tools/excel_to_seed.py
├─ Dockerfile  docker-compose.yml  .dockerignore  serve.sh
├─ deploy/     deploy.sh · docker-compose.prod.yml · nginx-host.conf.template   (ported from spec/app-design)
├─ scripts/smoke.sh
├─ docs/       SPEC.md · data/
└─ raw_sources/   (inputs, read-only, never imported by the app at runtime)
```

### 3.2 Colleague's code: keep, refactor, add

| Keep as is | Refactor | Add |
|---|---|---|
| Solution/project, `Program.cs` skeleton, Swagger, the 6 controllers and their routes, `Dtos.cs`, `AnalyticsController.Compute*` | Provider SqlServer → **Sqlite**; remove SQL Server column types and default SQL; `ChildProfile.LastName`, `DateOfBirth`, `CommunicationType`, `EmergencyContactRef` become optional; `Incident.DurationMinutes` nullable; `DbSeeder` rewritten to load the Excel | Excel entities, app entities, new controllers/services, persona middleware, demo clock, static file hosting of the Angular build, `/api/health` |
| `ApiService` pattern, `models.ts`, signals + OnPush, reactive forms, the deterministic **avatar colour generator** (`avatarColors`), the ranked-bars and DO / DON'T ideas | The single `AppComponent` is split into routed feature components; English → French; emojis → Lucide icons; Tailwind CDN → built Tailwind + tokens; the CRUD modals move to the "Formé·e" profile editor (P1) | Router, shell, design system (`ui/`), features, per-feature API services |
| — | The "SQL Data Inspector" tab is dropped from the UI (Swagger stays at `/swagger`) | — |

The colleague's analytics keep working on Excel data because the seeder also fills their junction tables (§5.3). Their `/api/childprofiles/{id}/detail` must return Axel with 27 incidents (22 from the Excel + 5 seeded home episodes, §5.6 G6) and ranked interventions: this is an acceptance check.

### 3.3 Backend

- **Program.cs**: `AddDbContext<CareBridgeDbContext>(o => o.UseSqlite(conn))`; `AddControllers()` with camelCase JSON, enums as strings, `DateOnly`/`TimeOnly` support; Swagger in all environments; CORS for `http://localhost:4200`; `UseDefaultFiles()`, `UseStaticFiles()`, `MapControllers()`, `MapFallbackToFile("index.html")`. Remove the `/` → `/swagger` redirect.
- **Connection string**: `Data Source=data/relais-app.db` in dev, `Data Source=/app/data/relais-app.db` in the container. **Not** `relais.db`: the VPS volume already holds the mockup's database under that name.
- **SQLite rules**: no `decimal` (use `double`), no `DateTimeOffset` (use `DateTime`, naive local time Europe/Paris), `DateOnly`/`TimeOnly` allowed. Multi-valued Excel code lists are stored as the original `;`-joined string plus exposed as arrays in DTOs.
- **Startup**: create the `data/` directory, `EnsureCreated()`, `DbSeeder.SeedIfEmpty()` (idempotent, keyed on `Codes` being empty). `Seed:ResetOnStart=true` deletes and recreates the DB file first. Seeding must take < 5 s.
- **DemoClock** (`IClock`): `Now` = `Demo:Now` config (default `2026-06-30T18:30:00`); `Today` = its date. No service uses `DateTime.Now` for business logic. Live user actions are timestamped `clock.Now + (realElapsedSinceStartup)` so that records created during the demo sort after seeded ones.
- **PersonaContext**: middleware reads `X-Persona` (persona id), loads the persona, exposes `Persona`, `TrainingLevel`, `AllowedChildIds`, `Audience` (`parent | transport | referent`). Missing/unknown header → `401` on `/api/*` except `/api/health`, `/api/meta`, `/api/personas`, `/api/auth/demo-login`, `/swagger`, and the colleague's CRUD routes (kept open for his tooling).
- **Audience filter** (data minimisation, visible in the pitch): for `transport`, child DTOs never contain `diagnoses`, `diagnosticHypotheses`, `familyContext`, `aseStatus`, `documentedHistory`, `medication`, incident narratives, staffing fields. For `parent`: everything about their child except staffing fields (`effectif_*`, `fei_remplie`, `decision_cadre` shown only as its plain label). `referent`: everything.

### 3.4 API contract (prefix `/api`, JSON camelCase)

DTOs are defined once in `DTOs/Contracts.cs` and mirrored in `app/frontend/src/app/core/api/models.ts` (foundation task T0; nobody else edits these two files without the orchestrator). Shapes below are TypeScript notation. `Code` = `{ code: string; label: string; icon?: string }` where `label` is already resolved to the caller's vocabulary (simple vs expert).

**Bootstrap and session**

| Method | Route | Returns / body |
|---|---|---|
| GET | `/health` | `{ status:"ok", db:"ok", demoNow, counts:{ children:78, incidents, events:472, staff:51, places:13, units:5, rhythm:166, calendarDays:217, codes:88, forumPosts } }` |
| GET | `/meta` | `MetaDto { brand, demoNow, today, dataNotice:"Données fictives — DITEP « Les Crêtes »", slots: SlotDto[], places: PlaceDto[], units: UnitDto[], codes: Record<family, CodeFullDto[]>, forumTopics }`. `CodeFullDto { code, family, label (Excel), simple, icon, tone?, action?, say?, polarity? }`. `SlotDto { id:"S1".."S9", label, simple, start, end, icon }` |
| GET | `/personas` | `PersonaDto[] { id, firstName, roleLabel, tagline, audience, trainingLevel, avatarSeed, childCount }` |
| POST | `/auth/demo-login` `{ personaId }` | `SessionDto { persona, settings, children: ChildSummaryDto[], defaultChildId }` |
| PUT | `/me/settings` `SettingsDto { trainingLevel:"novice"\|"expert", largeText, reducedMotion, legibleFont, consents:{ audio, location, shareCircle, imageRights } }` | `SettingsDto` |
| POST | `/demo/reset` | recreates and reseeds the DB (P1, for rehearsals) |

**Children, understanding**

| Method | Route | Returns |
|---|---|---|
| GET | `/children` | `ChildSummaryDto[] { id, firstName, age, sex, unitName, avatarSeed, todayLevel:"calm"\|"watch"\|"tension", todayReason?, episodes30d, lastEpisodeOn? }` |
| GET | `/children/{id}` | `ChildProfileDto` (§5.4 mapping; audience-filtered; includes `referent {firstName, roleLabel}`, `knownTriggers/knownSigns/knownHelps/knownAvoid: Code[]`, `needs/fragilities/protectiveFactors: string[]` (split on `;`), `inTheirWords: string[]`, `selfHarmVigilance: { count, lastOn, note }?`, `documents` (contrat de séjour, droit à l'image, plan de crise dates), `fileFreshness { fileUpdatedOn, crisisPlanUpdatedOn, stale:boolean }`) |
| GET | `/children/{id}/brief` | `BriefDto { generatedAt, readSeconds, basedOn:{ episodes, feedbacks, fileUpdatedOn }, items: BriefItem[5] { key, title, text, evidence, icon, tone, isNew? }, sayThis?, inTheirWords?, vigilance?, whoToCall: ContactDto[] }` (§4.5) |
| GET | `/children/{id}/day?date=` | `DayDto { date, weekdayLabel, calendar:{ status, reason?, postHoliday }, slots: DaySlotDto[] { slot, label, start, end, where:"ditep"\|"home"\|"transport", activity?, level, score, reasons: string[], episodes: EpisodeDto[], feedback?:{ tired:boolean, lowMoment:boolean } }, events: LifeEventDto[], tip: TipDto }` (§4.2) |
| GET | `/children/{id}/insights?source=` | `InsightsDto { kpis:{ episodes, calmedBefore, calmedRate, medianMinutesCalmed, medianMinutesBrokeOut, familyInformedRate }, heatmap: { weekday:1..5, slot, count, brokeOut }[], byPlace, byTrigger: (Code & { count, inFile:boolean })[], bySign, byType, strategies: StrategyStatDto[] { code, label, icon, tried, helped, rate, inFile:"helps"\|"avoid"\|null, globalRate, globalTried }, monthly: { month, count, brokeOut }[], discoveries: string[], contexts: { label, count, of }[] }` |
| GET | `/children/{id}/episodes?from=&to=&placeId=&slot=&source=&take=` | `EpisodeDto[] { id, code, date, time, weekdayLabel, slot, place?: Code, source:"EXCEL"\|"APP"\|"FAMILLE", trigger?: Code, signs: Code[], tried: (Code & { helped:boolean })[], outcome: Code & { tone }, type: Code, minutes?, gravity, summary (one plain sentence, generated from fields), narrative? (Excel `recit_libre`, hidden for transport), childWords?, responder?: { firstName, roleLabel, knowsChild }, familyInformed, lat?, lng?, pro?: { … all remaining Excel columns for expert view } }` |
| GET | `/children/{id}/calendar?month=YYYY-MM` | `CalendarDto { month, days: { date, status:"OUVERT"\|"FERME"\|"WEEKEND", reason?, postHoliday, episodes, worstTone?, events: { type: Code }[], feedbackMood? }[] }` |

**Acting**

| Method | Route | Returns |
|---|---|---|
| GET | `/children/{id}/guidance?level=1\|2\|3&signs=PRE_..,PRE_..&placeId=` | `GuidanceDto { level, headline, reassurance, steps: ActionDto[] { code, action, say?, icon, why, evidence:{ childHelped, childTried, globalRate }, source:"child"\|"file"\|"general" }, avoid: ActionDto[], planB: ActionDto[], emergency: { number, label }[], selfHarmNote?, whoToCall: ContactDto[], signChoices: Code[] }` |
| GET | `/guidance/generic?ageBand=6-10\|11-14\|15-18&level=` | same DTO, built from global Excel statistics for that age band |
| POST | `/children/{id}/observations` `{ level, signs[], placeId?, actionCode, helped:boolean }` | `204` (stored in the colleague's `CurrentObservations`; feeds the journal draft) |

**Collecting**

| Method | Route | Body / returns |
|---|---|---|
| GET | `/children/{id}/feedbacks?take=` | `FeedbackDto[]` |
| POST | `/children/{id}/feedbacks` | `FeedbackCreateDto { date, mood:1..5, tiredSlots: string[], lowMoment:"none"\|"small"\|"big", lowSlot?, sleep:"good"\|"medium"\|"bad", tags: string[] (DEC_* codes), helped: string[] (STR_* codes), note?, viaVoice:boolean }` → `FeedbackResultDto { feedback, thanks, tomorrowTip: TipDto, memoryProposal?: MemoryNoteDto }` |
| POST | `/children/{id}/crisis-sessions` `{ source:"detector"\|"manual", simulate:"benign"\|"severe", lat?, lng?, zoneId? }` | `CrisisSessionDto { id, startedAt, severity, severityReason, recording:true, notified: ContactDto[], ackDeadlineSeconds }` |
| POST | `/crisis-sessions/{id}/ack` | `{ acknowledgedAt }` (the adult says "Je gère") |
| POST | `/crisis-sessions/{id}/escalate` | `{ calling: ContactDto, reason }` (no feedback after the delay → the app rings the first circle contact; mock) |
| POST | `/crisis-sessions/{id}/end` | `CrisisAnalysisDto { durationSeconds, transcript: { at, speaker:"adulte"\|"enfant", text }[], summary, draft: EpisodeDraftDto { triggerCode?, signCodes[], strategyCodes[], helpedCodes[], outcome, typeCode, minutes, placeLabel, lat?, lng? }, confidenceNote }` |
| POST | `/crisis-sessions/{id}/journal` `EpisodeDraftDto` (human-validated) | `EpisodeDto` (creates an `Incident` with `Source="APP"`, updates every statistic) |
| GET / POST / DELETE | `/children/{id}/memory` | `MemoryNoteDto { id, text, kind:"file"\|"ai"\|"parent"\|"team", source, createdOn, pinned }` |
| GET / PUT | `/children/{id}/circle` | `ContactDto[] { id, name, relation, phone, notifyOnCrisis, callIfNoFeedback, order }` |

**Map**

| Method | Route | Returns |
|---|---|---|
| GET | `/children/{id}/map` | `MapDto { site:{ viewBox, places: SitePlaceDto[] { id, label, icon, x, y, w, h, kind, total, calmed, brokeOut, level, bySlot: Record<slot, number>, topTrigger?: Code, tip? } }, geo:{ center:[lng,lat], bounds, zones: ZoneDto[], points: GeoPointDto[] { episodeId, lat, lng, tone, label, date }, ditep:{ lat, lng, label, episodes } } }` |
| POST | `/children/{id}/zones` `{ label, kind:"calm"\|"stress", lat, lng, radiusM, note? }` | `ZoneDto { id, label, kind, lat, lng, radiusM, note?, source:"seed"\|"user"\|"auto", episodes }` |
| DELETE | `/zones/{id}` | `204` (user zones only) |

**Forum**

| Method | Route | Returns |
|---|---|---|
| GET | `/forum/posts?topic=&sort=top\|recent\|foryou&childId=&q=` | `PostSummaryDto[] { id, topic, title, excerpt, author: AuthorDto { name, badge:"parent"\|"pro"\|"ancien"\|"equipe-relais", roleLabel, avatarSeed }, likes, likedByMe, replies, bestReplyExcerpt?, validatedByPro, forYouReason?, createdOn, fromDataset:boolean }` |
| GET | `/forum/posts/{id}` | `PostDto` = summary + `body`, `situation?: { trigger: Code, ageBand, place?: Code }`, `replies: ReplyDto[] { id, author, text, strategy?: Code, evidence?: { helped, tried }, likes, likedByMe, validatedByPro, createdOn }` sorted by likes |
| POST | `/forum/posts` `{ topic, title, body }` · `/forum/posts/{id}/replies` `{ text, strategyCode? }` | created DTO |
| POST | `/forum/posts/{id}/like` · `/forum/replies/{id}/like` | `{ likes, likedByMe }` (toggle) |

**Kept from the colleague** (unchanged routes): `/childprofiles`, `/incidents`, `/supportinstructions`, `/observations`, `/catalogues/*`, `/analytics/*`. Used by the "Formé·e" editing screens (P1) and proof that his API serves the Excel.

Errors: RFC 7807 `ProblemDetails`; the frontend shows a French toast and keeps the screen usable.

### 3.5 Frontend structure

```
app/frontend/src/
├─ index.html                 lang="fr", no CDN scripts
├─ styles/tokens.css          THE design tokens (single source, reused by the pitch deck)
├─ styles/base.css            reset, typography, focus ring, utilities using tokens
├─ styles.css                 @import tokens, base, tailwind layers
├─ tailwind.config.js         maps Tailwind theme to CSS variables from tokens.css
└─ app/
   ├─ app.config.ts           router (withViewTransitions, withComponentInputBinding), http (persona interceptor), animations
   ├─ app.routes.ts           all routes, lazy loadComponent (owned by T0)
   ├─ core/                   brand.ts · api/models.ts · api/*.api.ts (one per feature) · session.store.ts · clock.service.ts · vocab.service.ts · persona.interceptor.ts · motion.ts
   ├─ ui/                     design-system components (§7.4), each standalone
   ├─ shell/                  app-shell (header, bottom tab bar, desktop rail), data-notice banner, toast host
   └─ features/
      ├─ welcome/             persona picker, consent sheet
      ├─ today/               Aujourd'hui: brief, day timeline, evening feedback entry
      ├─ feedback/            Retour du soir flow
      ├─ map/                 Carte: site plan, Nos lieux, zone editor
      ├─ rising/              Ça monte: Plan A, Plan B, Après
      ├─ watch/               Veille: mocked detector, crisis flow, journal draft
      ├─ follow/              Suivi: profile, history, rhythm (heatmap, calendar), memory, file
      ├─ forum/               Entraide
      ├─ children/            child list for multi-child personas
      └─ settings/            Réglages, confidentialité
```

Rules: standalone components, `ChangeDetectionStrategy.OnPush`, signals for state, `inject()`; no NgModules; no business use of `new Date()` (use `ClockService`, fed by `/meta.demoNow`); every label for a code comes from `VocabService` (which follows the Formé·e / Non formé·e setting); each feature owns a `*.copy.ts` with its French strings.

**Routes** (French paths): `/bienvenue`, `/aujourdhui`, `/retour-du-soir`, `/carte`, `/ca-monte`, `/ca-monte/plan-b`, `/ca-monte/apres`, `/veille`, `/suivi` (`?onglet=resume|histoire|rythme|memoire|dossier`), `/entraide`, `/entraide/nouveau`, `/entraide/:id`, `/enfants`, `/reglages`, `/reglages/confidentialite`. Default redirect: `/bienvenue` if no session, else `/aujourdhui`. Guard: no session → `/bienvenue`.

**Navigation.** Mobile bottom bar with 5 destinations: **Aujourd'hui · Carte · ● Ça monte (raised centre button) · Entraide · Suivi**. Header: child avatar + first name (tap to switch child when the persona has several), settings icon. From 1024 px: left rail with the same items and a two-column content grid; content stays within 1 120 px.

### 3.6 Run locally with one command

`./serve.sh` at the repo root (port the mockup's script and adapt):

| Command | Behaviour |
|---|---|
| `./serve.sh` | If `dotnet` exists: `dotnet watch run` on :5000 and `npx ng serve` on :4200 (proxy `/api` → :5000), prefixed logs, Ctrl-C stops both. If `dotnet` is missing: runs the backend in `mcr.microsoft.com/dotnet/sdk:8.0` (`docker run --rm -v app/backend:/src -p 5000:5000 … dotnet watch run --urls http://0.0.0.0:5000`) and Angular natively. Prints `Relais → http://localhost:4200`. |
| `./serve.sh --docker` | `docker compose up --build` → production-like single container on `http://localhost:8090`. **Must work on a machine with only Docker.** |
| `./serve.sh --reset-db` | Moves `data/relais-app.db` aside (timestamped), reseeds at next start. |
| `./serve.sh --seed` | Runs `python -I tools/excel_to_seed.py app/data-source/Ditep_Defi2_jeu_de_donnees_v2.xlsx app/backend/CareBridgeApi/Seed/excel` |
| `./serve.sh --test` | `dotnet test` (native or in Docker) + `scripts/smoke.sh http://localhost:8090` |

### 3.7 Docker and deployment

**Dockerfile** (repo root, three stages):

```dockerfile
FROM node:22-alpine AS front
WORKDIR /front
COPY app/frontend/package.json app/frontend/package-lock.json ./
RUN npm ci
COPY app/frontend/ ./
RUN npx ng build --configuration production          # → dist/carebridge-frontend/browser

FROM mcr.microsoft.com/dotnet/sdk:8.0 AS back
WORKDIR /src
COPY app/backend/ ./
RUN dotnet publish CareBridgeApi/CareBridgeApi.csproj -c Release -o /out

FROM mcr.microsoft.com/dotnet/aspnet:8.0 AS runtime
WORKDIR /app
COPY --from=back /out ./
COPY --from=front /front/dist/carebridge-frontend/browser ./wwwroot
ENV ASPNETCORE_URLS=http://0.0.0.0:8000 ASPNETCORE_ENVIRONMENT=Production \
    ConnectionStrings__DefaultConnection="Data Source=/app/data/relais-app.db"
RUN mkdir -p /app/data && chown -R 1000:1000 /app
USER 1000:1000
EXPOSE 8000
ENTRYPOINT ["dotnet", "CareBridgeApi.dll"]
```

The seed JSON must be copied to the publish output (`<Content Include="Seed/**/*.json" CopyToOutputDirectory="PreserveNewest" />`). Keep port **8000**, volume **`./data:/app/data`**, image name **`relais-web:latest`** and health path **`/api/health`** identical to the mockup so that `deploy/deploy.sh`, `deploy/docker-compose.prod.yml` and the Nginx site already on the VPS work unchanged.

**Reusing the existing VPS deploy: yes.** Steps: `git checkout spec/app-design -- deploy/deploy.sh deploy/docker-compose.prod.yml deploy/nginx-host.conf.template docker-compose.yml .dockerignore scripts/smoke.sh serve.sh deploy.sh`, replace the Dockerfile, rewrite `scripts/smoke.sh` for the new API, then `./deploy.sh`. `deploy/.deploy.env` and the root `.env` already exist locally (gitignored) and satisfy the script's preflight; the new app ignores the unknown variables. The deploy **replaces the mockup at the same URL**; rollback is the script's printed `docker tag relais-web:previous …` command. Safety rules of the mockup's `docs/03-deploy.md` §5.9 still apply (nothing is ever deleted on the VPS; never print `.env` values). Add `Seed__ResetOnStart=false` and `Demo__Now=2026-06-30T18:30:00` to the prod environment through compose `environment:` (not by editing `.env` on the VPS).

---

## 4. Vision prompt → product (every concept, faithfully)

Source: `raw_sources/big_prompt_implementation_app.transcript.txt` (timestamps in brackets).

### 4.1 Traceability

| # | Vision (quote) | Feature | Screen / route | Data | API | Prio |
|---|---|---|---|---|---|---|
| V1 | [00:12] "la carte avec le temps, les horaires qui expliquent quand l'enfant est fatigué, quand il a eu les coups de mou" | **Sa journée**: day timeline with sensitive moments | `/aujourdhui` (ribbon), `/suivi?onglet=rythme` (heatmap) | Excel incidents × `rythme_hebdomadaire` + evening feedback | `/children/{id}/day`, `/insights` | P0 |
| V2 | [00:21] "les feedbacks des parents tous les soirs […] mon enfant a été fatigué après le repas" | **Retour du soir** (4 taps) | `/retour-du-soir` | `EveningFeedbacks` | `/feedbacks` | P0 |
| V3 | [00:36–01:08] "un détecteur de crise […] l'appareil détecte les crises en local, donc sur des données qui ne sont pas envoyées au serveur" | **Veille** (mocked on-device detector) | `/veille` | `CrisisSessions` | `/crisis-sessions` | P0 |
| V4 | [01:47–02:03] "on commence un enregistrement […] un message d'information à un nombre de contacts […] si au bout de 3 minutes, il n'y a aucun feedback de l'intervenant, direct un appel aux parents" | Recording, circle notification, 3-minute no-feedback escalation call | `/veille` | `CircleContacts` | `/crisis-sessions/{id}/ack\|escalate` | P0 |
| V5 | [02:54–03:48] "un deuxième modèle d'IA qui détecte une crise grave […] l'IA classifie la gravité" | Severity triage: benign → notify; severe → emergency numbers one gesture away, referent alerted | `/veille` (severe sheet) | `CrisisSessions.Severity` | `simulate=severe` | P0 |
| V6 | [03:57–04:11] "on enregistre la crise en audio. Ensuite, on retranscrit […] un modèle d'IA qui fait un feedback et qui va mettre directement le feedback dans la database" | Mock transcript → AI summary → **prefilled journal entry** → human validates → saved as incident | `/veille` (analysis), `/ca-monte/apres` | `Incident (Source=APP)` | `/crisis-sessions/{id}/end\|journal` | P0 |
| V7 | [04:12–04:27] "un calendrier, des graphiques, quelque chose de visuel" | Calendar month view, heatmap, ranked bars, monthly trend | `/suivi?onglet=rythme` | Excel incidents, `calendrier`, `evenements` | `/calendar`, `/insights` | P0 heatmap, P1 calendar |
| V8 | [04:32–05:04] "tu peux ouvrir le profil de l'enfant, voir l'historique de ses crises, voir les heures à laquelle il risque de faire des crises […] facile à lire pour des gens novices" | **Suivi**: profile, history, rhythm | `/suivi` | Excel `jeunes`, `incidents` | `/children/{id}`, `/episodes` | P0 |
| V9 | [05:09–05:55] "à chaque crise, on log le point GPS […] enregistrer des points GPS comme étant une zone dangereuse ou une zone à stress […] des zones vertes, des zones rouges, un parc c'est sympa" | **Carte**: site plan heat + "Nos lieux" with green/red zones, add a zone manually | `/carte` | Excel `lieux` + incidents; `Zones`; lat/lng on app episodes | `/map`, `/zones` | P0 |
| V10 | [06:00–07:04] "poster un retour d'expérience, proposer des solutions […] un système de like […] des experts […] des anciens enfants" | **Entraide** forum: posts, solutions, likes, badges | `/entraide` | `ForumPosts/Replies/Likes` | `/forum/*` | P0 |
| V11 | [11:50] "je veux que les exemples de résolution de conflit soient aussi intégrés dans le forum" | Forum seeded from Excel de-escalations | `/entraide` | Excel incidents + `equipe` | seeder | P0 |
| V12 | [07:38–08:35] "un petit résumé fait par l'IA qui t'explique les cinq choses que tu as à savoir […] comme les AI overview de Google […] calculé tous les jours à partir du profil de l'enfant et des feedbacks" | **Les 5 choses à savoir** | `/aujourdhui` (top card), `/suivi` | Excel `jeunes` + incidents + feedback | `/brief` | P0 |
| V13 | [08:40–08:56] "une sorte de memory […] l'IA peut écrire des choses sur l'enfant […] je note que les parents n'aiment pas que je parle de ça" | **Mémoire**: "Ce que Relais retient" | `/suivi?onglet=memoire` | `MemoryNotes` | `/memory` | P1 |
| V14 | [10:17–10:58] "on ne fait pas de chatbot. […] une section avec des actions clés en main […] un espace mon enfant commence à stresser. Et là, il y a toutes les actions qui le calment le plus" | **Ça monte**: sign buttons, ranked one-tap actions, no typing | `/ca-monte` | Excel strategies and outcomes | `/guidance` | P0 |
| V15 | [09:29] "des suggestions déjà prédéfinies, qu'il ait juste à cliquer sur un bouton : frottage des mains, se tire les cheveux" | Sign chips = the child's own `PRE_*` signs first | `/ca-monte` | Excel `signes_precurseurs_*` | `/guidance?signs=` | P0 |
| V16 | [11:07–11:55] "il y a la database […] que ce soit vraiment les actions de la database qui soient montrées dans l'application […] À tous les moments où tu as besoin de data […] tu vas utiliser cet Excel. Et seulement si vraiment tu n'as pas l'information, tu peux l'inventer." | Excel-first rule (§5.1) | everywhere | all sheets | seeder | P0 |
| V17 | [12:04] "une solution qui est à la base générale, puis ensuite qui soit personnalisable à chaque enfant" | Generic guidance by age band → personalised by child | `/ca-monte` ("Un enfant que je ne connais pas") | global Excel stats | `/guidance/generic` | P1 |
| V18 | [12:18–12:47] "adaptée aux experts et aux novices […] un switch […] formé, non formé, et que l'application adapte son vocabulaire et son interface" | **Formé·e / Non formé·e** switch | `/reglages`, header chip | `Codes.Label` vs `LabelSimple` | `/me/settings` | P0 |
| V19 | [12:56–13:09] "Plan A, si on arrive à gérer la colère […] Plan B, la colère elle pète, qu'est-ce qu'on fait après" + "journal de bord" | Plan A / Plan B / Après | `/ca-monte`, `/ca-monte/plan-b`, `/ca-monte/apres` | Excel `CON_*`, journal | `/guidance`, `/journal` | P0 |
| V20 | [13:23–14:06] "il peut également se faire du mal à lui […] que ça soit répertorié dans sa fiche" | Self-harm vigilance on profile, brief and Plan B | `/suivi`, `/ca-monte/plan-b` | Excel `VIO_SOI` incidents | `/children/{id}`, `/guidance` | P0 |
| V21 | [14:06] "cette idée de barre qui monte petit à petit" | Tension gauge (3 levels) on Ça monte | `/ca-monte` | — | — | P1 |
| V22 | [14:17–14:57] "respecter les règles RGPD […] fais en sorte qu'on ait l'impression que l'app soit sécurisée […] tu moques" | Consent sheet, privacy centre, trust badges (mocked, labelled demo) | `/bienvenue`, `/reglages/confidentialite` | `Consents` in settings | `/me/settings` | P0 light, P1 centre |
| V23 | [15:00–15:25] "contrats de séjour […] droit à l'image […] le secret professionnel" | "Dossier" tab: contrat de séjour, droit à l'image, secret professionnel notice; audience minimisation | `/suivi?onglet=dossier` | Excel `date_admission`, `besoins`; generated status | `/children/{id}` | P1 |
| V24 | [09:52] "il y a des ados de jusqu'à 21 ans. Donc, il ne faut pas qu'on se limite aux enfants" | Copy adapts: "enfant" under 12, "jeune" from 12; pronouns from `sexe` | everywhere | Excel `age`, `sexe` | all | P0 |
| V25 | [04:57, 08:06] "facile à lire pour des gens novices", "que ça lui prenne maximum 4 minutes" | Read-time badge, ≤ 12 words per instruction | everywhere | — | — | P0 |
| — | [07:04] "le scrolling […] on ne va pas l'implémenter tout de suite" | **Out of scope** | — | — | — | — |
| — | [10:19] chatbot / RAG on the child's file | **Out of scope** (explicitly aborted) | — | — | — | — |

**Guard-rail adaptation (important).** The vision lets the AI "appeler le 18 ou le 17". The challenge forbids "décision substituée". Implementation: the AI **classifies and prepares**, the human **confirms with one gesture**. Automatic actions are limited to notifying the circle and, after the no-feedback delay, ringing a circle contact (a parent or the referent). Emergency numbers are never dialled automatically. Detection is opt-in and presented as on-device.

### 4.2 Sa journée (the "map with time")

A horizontal ribbon of the 9 Excel slots (S1 lever … S9 nuit, labels and hours from `rythme_hebdomadaire` for the child's unit). Each slot shows where the child is (home / transport / DITEP, derived from `modalite_accueil`, `jours_presence`, `nuits_internat`), a soft colour for its level, and dots for the day's episodes. A "now" marker follows the demo clock. Tapping a slot opens a sheet with the reasons and one tip.

Deterministic score for child *c*, date *d* (weekday *w*), slot *s*:

```
score = 2.0 × incidents(c, weekday = w, slot = s)        // whole Excel history
      + 0.5 × incidents(c, weekday ≠ w, slot = s)
      + 1.0 × eveningFeedbacks(c, last 14 days, s ∈ tiredSlots)
      + 1.0 if a LifeEvent of tone "tension" for c or its unit happened within the 2 previous days
      + 1.0 if calendrier.post_vacances_7j = OUI for d
level = "tension" (≥ 5)  ·  "watch" (≥ 2.5)  ·  "calm" (otherwise)
```

Labels: calm "Plutôt serein", watch "À surveiller", tension "Moment sensible". `reasons` are plain sentences built from the terms that contributed ("3 épisodes les mardis à midi", "Fatigue notée 4 soirs à ce moment", "Retour de vacances"). Never a percentage of risk, never a prediction about the child: wording is always about **moments**, not about the child. On closed days (`calendrier.statut = FERME`, weekends, or dates outside the calendar) only home slots are shown with a "Vacances" / "Week-end" chip.

Expected for Axel on Tuesday 30 June: S4 (midi) = tension, S3 and S5 = watch, and the real 12:13 episode appears as a dot in S4.

### 4.3 Carte

Two tabs, one screen.

**"Au DITEP" (default, P0, 100 % Excel).** An SVG plan of « Les Crêtes » with the 13 `lieux` as rounded rooms (layout in `Seed/generated/site-plan.json`, coordinates in §5.5). Each room is tinted from calm green to tension coral by this child's episodes there (`level`: 0 → neutral, 1–2 → watch, ≥ 3 → tension; when the persona has no child selected, use the establishment totals with thresholds 20/50). A **time slider** (S1 → S9, plus "Toute la journée") animates the tint with `bySlot`; a play button sweeps the day in 6 seconds. Tapping a room opens a sheet: count, share calmed before breaking out, top trigger there, the Excel `caracteristiques` line ("Surveillance partielle, zones peu visibles") in expert mode or its plain reading in novice mode, and the action that worked best there.

**"Nos lieux" (P0 basic, P1 polish).** MapLibre GL JS with the OpenFreeMap "positron" style (no API key). Shows: green and red **zones** (circles with soft fill), **episode points** logged with GPS (app and family episodes), and a DITEP marker with its episode count (tap → switches to the first tab). "Ajouter un lieu" button: tap on the map (or "Ma position"), choose **Lieu qui apaise** (green) or **Lieu difficile** (red), name it, optional note → saved (`POST /zones`). After a crisis session with a location, the app proposes: "2 épisodes ici. En faire un lieu difficile ?" (zone `source = auto`, P1). If tiles cannot load, show the zones list with distances and a soft placeholder background, never an error page.

### 4.4 Recueillir: collecting without effort

**Retour du soir** (`/retour-du-soir`, under 30 seconds, four steps, one question per screen, big chips, progress dots):

1. "Comment s'est passée la journée de {prénom} ?" five faces from "Très bien" to "Très difficile".
2. "À quels moments était-{il} fatigué{e} ?" multi-select slot chips (simple labels), plus "Pas de fatigue".
3. "Y a-t-il eu un coup de mou ou une montée de tension ?" Non / Un petit / Un gros → if not "Non": when (slot chips), what seemed to start it (chips = the child's file triggers first, then common ones), what helped (chips = the child's top strategies).
4. "Autre chose à nous dire ?" optional text, a microphone button (mock dictation that types a prepared sentence), sleep last night (Bonne / Moyenne / Mauvaise).

Result screen: a warm thank-you, the updated day ribbon animating the new information in, **one tip for tomorrow** built from the data (§4.6 tip rules), and, when a pattern repeats (same tag in ≥ 3 of the last 7 feedbacks), a memory proposal: "Relais a remarqué : … Le retenir ?" [Oui] [Non]. The referent sees parents' feedback on the child's Suivi ("Retours de la maison").

**Veille, the mocked crisis detector** (`/veille`). States:

```
off → listening → detected → recording ─┬─ acknowledged ("Je gère") ─┐
                                        └─ no feedback → calling ────┴→ ended → analysing → draft → saved
                         (severity = severe → emergency sheet shown on top of recording)
```

- **off**: explanation card, "Activer la veille" (consent sheet the first time: audio stays on the device, nothing is sent, can be turned off any time).
- **listening**: calm animated waveform ring, "Relais écoute, sur cet appareil uniquement." In demo mode a discreet "Simuler" control offers "Montée de tension" or "Situation grave".
- **detected / recording**: sheet slides up. "Une montée de tension semble commencer." Recording timer, live waveform, the top action for this child (from `/guidance`), "Cercle prévenu : Valérie (référente), Mamie Jo" with check marks appearing one by one, and a **"Je gère" button with a countdown ring** (real delay 3 min; demo 20 s, configurable `Demo:AckSeconds`).
- **no feedback**: full-screen mock call "Appel de Mamie Jo…" then "En ligne" with a "Haut-parleur" hint: "Une voix familière peut l'aider." (Persona-aware: when the user is the driver or a stand-in, the first contact is the parent.)
- **severe**: red-toned sheet "Situation sérieuse détectée", reason line ("cris prolongés et mots de danger, simulation"), three large call buttons **15 · 17 · 112** (`tel:` links), "Prévenir Valérie" already done. Nothing is dialled automatically.
- **ended** ("C'est redescendu"): "Relais prépare votre journal…" (2 s skeleton), then the **transcript** (speaker bubbles, from `Seed/generated/crisis-script.json`), a three-line summary, and the **prefilled journal** as editable chips: ce qui a déclenché, les signes, ce que vous avez fait, ce qui a aidé, durée, lieu. Buttons "Enregistrer dans le journal" / "Corriger". Saving creates an episode (`Source = APP`, with lat/lng when consented) and every chart, the map and the brief update. Closing line: "Merci. Ce que vous venez de noter aidera la prochaine personne."

All of it is a mock: no microphone access is requested, no audio exists. The UI says "Démonstration" in the consent sheet.

### 4.5 Les 5 choses à savoir (the "AI overview")

A card at the top of Aujourd'hui and of Suivi. Built by `BriefService` from templates, in this fixed order:

| # | Title (novice) | Built from | Axel's expected text |
|---|---|---|---|
| 1 | Ce qui le met en difficulté | top observed trigger (`declencheur_identifie_equipe` counts) + file triggers; `isNew` when not in `declencheurs_connus` | "Quand son adulte habituel est absent ou remplacé (7 épisodes). Ce n'est pas encore noté dans son dossier." |
| 2 | Les premiers signes | top 2 observed signs, then file signs | "Il se tait et se referme. Parfois un rire nerveux." |
| 3 | Ce qui l'apaise | top 2 strategies by `(helped + 1) / (tried + 2)` with ≥ 2 tries, all sources (DITEP + home), then file strategies | "Lui montrer la suite du programme (5 fois sur 5). Prendre de la distance (3 sur 3)." (Excel alone: 3/3 and 2/2; the seeded home episodes add 2 and 1.) |
| 4 | À éviter | file `strategies_a_eviter_connues`, then strategies tried ≥ 2 times with 0 success for this child, then default "avoid" codes he reacted badly to | "Ne l'obligez pas à s'isoler. Ne le reprenez pas devant les autres." |
| 5 | En ce moment | last 30 days count vs previous 30, most sensitive weekday/slot/place, today's events | "7 épisodes en juin, surtout à midi dans la cour. Aujourd'hui : un moment de tension à 12 h 13, apaisé en 3 minutes." |

Plus: `sayThis` (the `say` of the top strategy: "Regarde Axel : d'abord ça, et après ça."), `inTheirWords` (Excel `parole_du_jeune_debrief`: « Je le connais pas, lui. »), `vigilance` when the child has `VIO_SOI` episodes ("Il lui arrive de se faire du mal quand la tension est forte. Restez près de lui et prévenez son référent."), `whoToCall`. Footer: "Résumé généré par IA à partir du dossier et de 22 épisodes · mis à jour ce matin · à vérifier avec l'équipe". Badge "Lecture : 1 min". "Pourquoi ?" on each item opens the evidence (counts, dates). Transport audience: items 2, 3, 4 and who to call only, no item 1 detail about family, no narrative.

### 4.6 Ça monte: turnkey actions, no chatbot

Reachable in one tap from the raised centre button. Calm-dark theme (discreet in front of the child), targets ≥ 64 px, one instruction at a time.

1. **Tension gauge** with three steps the adult taps: "Premiers signes" (1), "Ça monte" (2), "Danger" (3). Level 3 jumps to Plan B.
2. **"Que voyez-vous ?"** sign chips: this child's observed and file signs first (Excel), then "Autre signe" expands the full list. Optional; skipping is fine.
3. **One action card at a time**: the `action` sentence, the `say` line in quotes, an icon, and "Pourquoi ?" → "A aidé Axel 5 fois sur 5" / "Noté dans son plan de crise" / "Aide dans 88 % des situations au DITEP (22 sur 25)". Two buttons: **"Ça aide"** (logs success, shows a consolidating step) and **"Pas d'effet"** (logs, next alternative). A "Tout voir" link lists every action for people who prefer a list.
4. **"À éviter avec {prénom}"** strip, always visible, collapsible.
5. Bottom bar, always visible: **Appeler** (circle sheet), **Souffle** (breathing circle for the adult, 4 s in / 6 s out, "Vous faites bien."), **Plan B**.

**Ranking** (`GuidanceService`, explainable, ported from the mockup's engine and fed by the Excel):

```
avoid      = file "à éviter"  ∪  codes with childTried ≥ 2 and childHelped = 0
             then filled up to 3 with polarity "avoid" codes (first those the child already reacted badly to, then lowest global rate)
candidates = DESESCALADE codes with polarity "do", minus everything in avoid
score = 3.0 × [code in the child's file "stratégies efficaces"]
      + 2.0 × (childHelped + 1) / (childTried + 2)        if childTried ≥ 1
      + 1.0 × globalRate(code)                            (Excel-wide helped / tried, n ≥ 5)
      + 1.0 × [code tag matches the context]              context = signs given, current slot, today's events
counts use every source (Excel, app, family episodes); a code is never in both lists
```

Context tag rules: sign `PRE_MAINS_OREILLES` or trigger `DEC_BRUIT_SENSORIEL` → `sensory`; event `ABSENCE_REFERENT_EDUCATIF` or top trigger `DEC_CHANGEMENT_REFERENT` → `relay`, `predictability`; slot S8 → `predictability`; sign `PRE_MUTISME_REPLI` → `presence`, `distance`. A strategy counts as "helped" for an incident when `evolution = DESESCALADE_REUSSIE`.

**Plan B** (`/ca-monte/plan-b`, "Si ça éclate"): "Sécurité d'abord." Steps from the Excel `CON_*` codes flagged `planB` in `vocab-fr.json`, in order: parole apaisante, éloigner les autres enfants, appeler en renfort, endroit calme porte ouverte, rester présent après, soigner si besoin. Self-harm note when relevant. Emergency buttons 15 · 17 · 112. Physical containment and medication codes are **never** shown as instructions (expert mode shows them only as history labels).

**Après** (`/ca-monte/apres`): the journal draft prefilled from the taps (signs chosen, actions tried, what helped, elapsed time), same chips editor as in Veille, then "Et vous, comment ça va ?" five faces; a low answer offers "Appeler Valérie" and a forum thread from "Prendre soin de soi".

**Tips** (`TipDto { text, why, icon, actionCode? }`, used on Aujourd'hui and after the evening feedback): pick the first rule that applies. (1) Now is within 90 min before a slot at level tension → "{slot.simple} est souvent un moment sensible pour {prénom}. {topAction}." (2) An event of tone tension today or yesterday → "{event.simple} aujourd'hui. {topAction for its tag}." (3) Tomorrow is not a DITEP day → "Demain, pas de DITEP. Gardez les repères : {STR_ANTICIPATION_VISUELLE.action}" when that strategy is in the child's top 3, else the top action. (4) Otherwise the child's best strategy with its evidence.

### 4.7 Suivi: profile, history, rhythm, memory, file

Tabs: **Résumé** (identity card with avatar, age, unit, referent; the brief; "En ses mots"; forces = Excel `facteurs_protecteurs`; besoins; who to call), **Histoire** (episode timeline cards, newest first, filters by place / moment / issue; each card: date, plain summary, outcome pill, chips; expand for the Excel narrative and, in expert mode, every structured field), **Rythme** (week heatmap weekday × slot, "Où ?" bars by place, "Qu'est-ce qui déclenche ?" bars with a "nouveau" tag on triggers absent from the file, "Ce qui aide" ranked bars with x/y, monthly trend, calendar month with episode dots, closed days from `calendrier` and life events from `evenements`), **Mémoire** (notes with origin chips "Dossier", "Relais (IA)", "Parent", "Équipe"; add, pin, delete), **Dossier** (expert or parent only: diagnostics, hypotheses, family context, schooling, care, contrat de séjour, droit à l'image, plan de crise freshness "mis à jour le 3 juin 2025", secret professionnel notice).

KPIs in plain words: "12 fois sur 22, ça s'est apaisé avant la crise", "Apaisé : 9 minutes en moyenne. Quand ça éclate : 35."

### 4.8 Entraide: the forum

Feed with three sorts: **Pour vous** (default when a child is selected), **Les plus utiles** (likes), **Récents**. Topic chips (8 topics, `vocab-fr.json`). A post card shows the author with a badge (**Parent**, **Professionnel·le**, **Ancien jeune**), title, excerpt, the best reply's first line, heart count, and when relevant "Validé par un·e professionnel·le" and a "Pour vous" reason ("Parce qu'Axel réagit quand son adulte habituel est absent"). Post page: the situation chips, body, replies sorted by likes with the "Ça m'a aidé" heart (optimistic toggle with a spring animation), a reply box, and "Essayer cette idée" on replies linked to a strategy (adds it to a personal shortlist shown in Ça monte, P2). Composer: topic, title, text; posted as the current persona. Moderation notice: "Pas de nom, pas de détail qui permette de reconnaître un enfant."

### 4.9 Formé·e / Non formé·e

A setting (default from the persona) and a chip in the header to switch live.

| Aspect | Non formé·e | Formé·e |
|---|---|---|
| Vocabulary | `simple` labels ("Il se tait et se referme") | Excel `libelle` ("mutisme et repli"), professional terms (désescalade, signes précurseurs, contenance, FEI) |
| Numbers | "3 fois sur 3" | "3/3 · 100 % · n = 3", global comparison |
| Episode card | plain summary | + all structured Excel fields, staffing, decision, debrief delays |
| Ça monte | one action at a time | list view by default, strategy codes visible |
| Suivi | Résumé, Histoire, Rythme, Mémoire | + Dossier, editing of DO / DON'T instructions (colleague's CRUD, P1) |
| Map room sheet | plain reading | Excel `caracteristiques`, staffing ratio from `rythme_hebdomadaire` |

### 4.10 Generic first, then personal

"Un enfant que je ne connais pas" in Ça monte and for the driver: pick an age band (6–10, 11–14, 15–18, the Excel units' bands) → `/guidance/generic` ranks strategies by global Excel success for that band, with "Recommandation générale pour cet âge · a aidé 22 fois sur 25". As soon as a child is selected, the same screen becomes personal and shows why.

### 4.11 RGPD, contracts, image rights, professional secrecy (mocked, honest)

- First launch: consent sheet "Vos données restent les vôtres" with three toggles (enregistrement audio pendant une crise, position pendant une crise, prévenir mon cercle) and "Tout refuser" as visible as "Accepter". Stored in settings.
- Permanent thin banner "Données fictives · démonstration".
- `/reglages/confidentialite`: who sees what (the three audiences, as a visual table), "Télécharger mes données" and "Supprimer mon compte" (mock confirmations), access journal with seeded lines ("Karim a consulté le résumé d'Axel, aujourd'hui 7 h 42"), trust badges written as text chips: "Conforme RGPD (démo)", "Hébergement HDS prévu", "Secret professionnel respecté". **Do not use the Marianne, CNIL or HDS logos** (protected marks; text only).
- Dossier tab: contrat de séjour (start = Excel `date_admission`, objectives = Excel `besoins`), droit à l'image (generated status), plan de crise date (Excel).

---

## 5. Excel data model

### 5.1 The rule (binding for every worker)

> **The Excel is the first source for any mock or seed data.** Populate the whole app from it: profiles, history, map, day timeline, advice, forum. The advice shown to caregivers **must** come from the Excel (its strategy and containment codes, the child's file, and the outcomes recorded in incidents) and be tied to the app's own data (the child's situation, the place, the time of day, forum topics). Generate data **only** where the Excel has none, keep it consistent with the Excel, mark it (`Source` ≠ `EXCEL`), and stay within the list in §5.6. Never ship the colleague's invented children (Lucas, Emma) or the mockup's « Les Tilleuls ».

### 5.2 Loading: committed JSON generated from the workbook

`tools/excel_to_seed.py <xlsx> <outdir>` (Python stdlib + openpyxl, run with `python -I`): for each sheet writes `<sheet>.json` = array of objects, **keys = original French column names, values = original strings or null**, no transformation, rows in workbook order (`lisezmoi.json` = array of lines). It prints row counts and fails if they differ from: jeunes 78, incidents 416, evenements 472, unites 5, lieux 13, rythme_hebdomadaire 166, equipe 51, calendrier 217, codes 88, dictionnaire 98.

Why JSON rather than parsing the `.xlsx` at startup: no Excel library in the .NET image, deterministic and diffable seed that reviewers can read, the frontend workers and the pitch-deck repo can read the same files, and the app does not depend on a file under `raw_sources/`. The workbook is copied to `app/data-source/` and the script is committed, so the seed is reproducible in one command. Typing and normalisation happen in C# (`ExcelSeeder`): all workbook cells are text; parse ints, dates (`yyyy-MM-dd`), times (`HH:mm`), OUI/NON → bool, empty → null; keep code lists as given.

### 5.3 Sheets → tables

Full column list, types, vocabularies and counts: `docs/data/excel-schema.json`. Summary and mapping:

| Sheet (rows) | What it is | Table / entity | Key mapping notes |
|---|---|---|---|
| `LISEZMOI` | README of the fictional DITEP « Les Crêtes » | none (shown in Réglages → "À propos des données") | — |
| `jeunes` (78, 37 cols) | Young people's files, partial and sometimes wrong on purpose | `ChildProfiles` (colleague's, extended) | `ChildId = id_jeune`; `FirstName = prenom_fictif`; `LastName = ""`; `DateOfBirth = null` (only `annee_naissance` exists → `BirthYear`, `AgeAtStart`); `KnownConditions = diagnostics_poses`; `DevelopmentalNotes = diagnostic_fonctionnel`; `KnownTriggersSummary` = labels of `declencheurs_connus` joined by ", " (keeps the colleague's DTO working); `EmergencyContactRef` = "Référent·e : {prénom} ({rôle})"; `CarePlanReference` = "Plan de crise, mis à jour le {date_maj_plan_de_crise}". New columns for every other field (one column per Excel column, English names, e.g. `CareMode`, `PresenceDays`, `BoardingNights`, `UnitId`, `HomeSector`, `TravelMinutes`, `AseStatus`, `FamilyContext`, `Needs`, `Fragilities`, `ProtectiveFactors`, `KnownTriggerCodes`, `KnownSignCodes`, `KnownHelpCodes`, `KnownAvoidCodes`, `CrisisPlanUpdatedOn`, `ReferentId`, `FileUpdatedOn`). |
| `incidents` (416, 47 cols) | Incident journal, school year 2025-2026, structured fields + `recit_libre` | `Incidents` (colleague's, extended) + his junctions | `IncidentCode = id_incident`; `IncidentDate = date + heure`; `Context = activite_en_cours`; `DurationMinutes = duree_crise_min` (nullable); `Severity` = gravité 0 → "Low", 1 → "Medium", 2–3 → "High"; `Description = recit_libre`; `RecordedByRole = role_premier_intervenant`. New columns for all other fields (`Slot`, `PlaceId`, `TriggerCode`, `SignCodes`, `StrategyCodes`, `Outcome`, `ViolenceType`, `Target`, `ContainmentCodes`, `Gravity`, `ResponderId`, `ResponderKnowsChild`, `FamilyInformed`, `ChildWords`, staffing, injuries, debrief, decision, `PreviousIncidentCode`…) plus app columns `Source` ("EXCEL"), `Lat`, `Lng`, `CrisisSessionId`. Junctions: one `IncidentBehaviour` (from `type_violence_principal`), one `IncidentTrigger` when identified (`IsConfirmed = true`), one `IncidentIntervention` per `techniques_desescalade` code with outcome `Successful` / `Partially Successful` / `Ineffective` for `DESESCALADE_REUSSIE` / `CRISE_SANS_ATTEINTE` / `PASSAGE_A_LACTE`. |
| `evenements` (472) | Life and establishment events to cross with incidents | `LifeEvents` | `Id`, `Date`, `Scope` (INDIVIDUEL / UNITE / ETABLISSEMENT), `ChildId?`, `UnitId?`, `Type`, `Outcome`, `Description` |
| `unites` (5) | The 5 units | `Units` | as is |
| `lieux` (13) | Places where incidents happen, with risk characteristics | `Places` | + generated `LabelSimple`, `Icon`, plan geometry |
| `rythme_hebdomadaire` (166) | Typical schedule per unit, weekday, slot S1–S9 | `WeeklyRhythm` | as is; source of slot labels and hours |
| `equipe` (51) | Fictional staff (role, unit, contract, seniority, de-escalation training, work time) | `StaffMembers` | as is |
| `calendrier` (217) | Open/closed days, school holidays zone C, `post_vacances_7j` | `CalendarDays` | as is |
| `codes` (88) | Every code: 22 triggers, 16 signs, 17 de-escalation, 9 containment, 8 violence types, 3 outcomes, 4 gravity, 3 external intervention, 6 manager decisions | `Codes` (+ colleague's `BehaviourTypes` ← TYPE_VIOLENCE, `Interventions` ← DESESCALADE and CONTENANCE with a `Code` column and `Category`, `InterventionOutcomes` kept as his 4 rows) | joined with `vocab-fr.json` for `LabelSimple`, `Icon`, `Action`, `Say`, `Polarity`, `Tags` |
| `dictionnaire` (98) | Description of each field | none at runtime (expert tooltips P2; kept as JSON) | — |

Also from `jeunes`: `ChildSupportInstructions` ← one **DO** per `strategies_efficaces_connues` code and one **DONT** per `strategies_a_eviter_connues` code (`InstructionText` = the code's `action`, `Source = "Plan de crise (dossier DITEP)"`, `ValidatedBy` = referent first name, `LastReviewedAt = date_maj_plan_de_crise`, `Priority` High for DONT). `MemoryNotes` of kind `file` ← each `;`-separated item of `besoins`, `fragilites`, `facteurs_protecteurs`.

Relationships: `jeunes.id_unite → unites`, `jeunes.id_referent → equipe`, `incidents.id_jeune → jeunes`, `incidents.lieu_id → lieux` (13 nulls), `incidents.id_pro_premier_intervenant → equipe`, `incidents.(id_unite_jeune, jour_semaine, creneau) → rythme_hebdomadaire`, `incidents.date → calendrier`, `incidents.incident_precedent_id → incidents` (4 rows), `evenements.id_jeune → jeunes`, all code columns → `codes`. Data quirks to respect: 16 young people have no incident; `signes_precurseurs_observes` empty in 114 rows; `techniques_desescalade` empty in 127; `duree_crise_min` empty in 17; the README warns files are partial and sometimes wrong, which the product uses (discoveries).

### 5.4 Where each piece of Excel data shows up

| Excel data | UI |
|---|---|
| `jeunes` identity, unit, referent, schooling | Suivi → Résumé, header, child list |
| `declencheurs_connus`, `signes_precurseurs_connus`, `strategies_*` | Brief items 1–4 ("noté dans son dossier"), Ça monte ranking and avoid strip, sign chips |
| `besoins`, `fragilites`, `facteurs_protecteurs` | Résumé ("Ses forces", "Ses besoins"), Mémoire (kind Dossier) |
| `diagnostics_poses`, `hypotheses_diagnostiques`, `contexte_familial`, `statut_ase`, `antecedents_documentes` | Dossier tab only (referent and parent); never for transport |
| `date_maj_plan_de_crise`, `date_derniere_maj_dossier` | Freshness chip "Dossier mis à jour il y a 11 mois" (expert), contrat de séjour block |
| `incidents` date, heure, creneau, jour | Day ribbon, heatmap, calendar dots, monthly trend |
| `incidents.lieu_id` + `lieux` | Carte → Au DITEP, "Où ?" bars |
| `declencheur_identifie_equipe` | "Qu'est-ce qui déclenche ?" with "nouveau" tag, brief item 1, forum "Pour vous" |
| `signes_precurseurs_observes`, `delai_signes_acte_min` | Brief item 2, sign chips order, expert: "Environ 10 min entre les signes et l'acte" |
| `techniques_desescalade` × `evolution` | "Ce qui aide" x/y, guidance ranking, forum replies with evidence |
| `contenance_mesures` | Plan B steps order (most used non-physical first) |
| `type_violence_principal`, `cible`, `gravite` | Episode pills, self-harm vigilance (`VIO_SOI`), severity tone |
| `recit_libre` | Episode detail (parent, referent), forum "retours d'expérience" (anonymised) |
| `parole_du_jeune_debrief` | "En ses mots" on Résumé and brief |
| `pro_connait_jeune`, `id_pro_premier_intervenant`, `equipe` | Episode "avec Olivier, qui le connaît", forum authors, referent persona, global insight "51 % vs 30 %" |
| `famille_informee` | Aujourd'hui: "Le DITEP vous en informe ici", KPI |
| `evenements` | Calendar chips, day context reasons, tips |
| `calendrier` | Closed days, holidays, post-holiday reason |
| `rythme_hebdomadaire` | Slot labels and hours, where the child is, staffing ratio (expert) |
| `unites` | Unit name and age band, generic guidance bands |
| `codes` | Every label, in expert vocabulary |

### 5.5 Site plan geometry (`Seed/generated/site-plan.json`, viewBox `0 0 360 520`)

| Place | x, y, w, h | Place | x, y, w, h |
|---|---|---|---|
| L01 Classe | 20, 20, 150, 90 | L03 Gymnase | 230, 256, 110, 100 |
| L02 Atelier | 190, 20, 150, 90 | L07 Salle de vie internat | 20, 366, 130, 70 |
| L06 Hall / couloirs | 20, 120, 320, 36 | L08 Chambres | 160, 366, 110, 70 |
| L05 Réfectoire | 20, 166, 150, 80 | L09 Couloir internat | 280, 366, 60, 70 |
| L12 Bureau / infirmerie | 190, 166, 70, 80 | L10 Transport | 20, 446, 150, 54 |
| L11 Salle d'apaisement | 270, 166, 70, 80 | L13 Sortie extérieure | 190, 446, 150, 54 |
| L04 Cour | 20, 256, 200, 100 | | |

Rooms have 14 px radius, a label and a Lucide icon; outdoor places (L04, L10, L13) use a dashed outline.

### 5.6 Generated data (exhaustive list; anything else must come from the Excel)

| # | What | Where | Consistency rule |
|---|---|---|---|
| G1 | Personas: Nadia (parent of J067), Karim (driver), Valérie = Excel `P10` | `personas.json` | Karim's round = 4 JOUR-1 children without ASE placement from rural sectors: J067 Axel, J043 Marius, J060 Mamadou, J059 Zoé |
| G2 | Circle contacts for Axel: Valérie (référente, Excel), Mamie Jo, Olivier (éducateur, Excel `P19`), DITEP « Les Crêtes » standard; fake numbers `06 00 00 00 0x` | `personas.json` | staff names from `equipe` |
| G3 | Plain-language labels, icons, action and "say" wording, polarity, tags, forum topics | `vocab-fr.json` (authored in `docs/data/`) | one entry per Excel code |
| G4 | Site plan geometry | `site-plan.json` | 13 Excel places |
| G5 | Geography: fictional positions near the Comminges (home sector `COMMINGES_RURAL`): home 43.0142, 0.8021; aire de jeux (calm) 43.0156, 0.8049; chez Mamie (calm) 43.0101, 0.7975; supermarché (stress) 43.0188, 0.7992; arrêt du taxi (stress) 43.0149, 0.8008; DITEP marker 43.1012, 0.7391 | `geo.json` | labelled fictional; no real address |
| G6 | Five home episodes for Axel (`Source = FAMILLE`), using only Excel codes and his file's triggers: 2026-06-07 20:50 coucher (DEC_SOIR_COUCHER, PRE_MUTISME_REPLI, STR_ANTICIPATION_VISUELLE, apaisé, maison); 2026-06-13 16:20 supermarché (DEC_ATTENTE, PRE_RIRE_NERVEUX, STR_DISTANCE_ESPACE, apaisé); 2026-06-14 18:40 veille de reprise (DEC_RETOUR_WE, PRE_MUTISME_REPLI, STR_ECOUTE_REFORMULATION, apaisé, maison); 2026-06-21 21:10 coucher (DEC_SOIR_COUCHER, PRE_RIRE_NERVEUX, STR_ISOLEMENT_FORCE, crise sans atteinte, maison); 2026-06-27 11:05 arrêt du taxi (DEC_ATTENTE, PRE_MUTISME_REPLI, STR_ANTICIPATION_VISUELLE, apaisé) | `geo.json` | same columns as Excel incidents; excluded from "au DITEP" statistics; included in the child's totals with a "à la maison" tag |
| G7 | Evening feedback history for Axel, 9 → 29 June 2026, derived from Excel: day with an Excel incident → mood 4 (5 if `PASSAGE_A_LACTE`), `tiredSlots` = that slot + S7, `lowMoment` small/big; other school days → mood 2–3 (alternate), tired S6 on Fridays; Sundays → tag `DEC_RETOUR_WE`, tired S8 | computed in `GeneratedSeeder` | deterministic, no randomness |
| G8 | Forum: question wording templates, parent and former-youth posts (adapted from the mockup's `tips.json`), like counts derived from Excel success counts | `ForumSeeder`, `forum-extra.json` | §5.7 |
| G9 | Mock detector output: transcript, summary, draft (bedtime scenario with Axel's Excel signs and best strategy) | `crisis-script.json` | codes from Excel only |
| G10 | Memory notes of kind `ai` and `parent` (3): "Montrer la suite du programme l'aide presque toujours.", "Éviter de parler de la visite annulée devant lui.", "Il aime la musique et les animaux : un bon sujet pour changer d'air." | `memory.json` | third one restates Excel `facteurs_protecteurs` |
| G11 | Consent and document statuses (droit à l'image signed, contrat de séjour end date), access-journal lines | `personas.json` | dates relative to the demo clock |
| G12 | Demo clock `2026-06-30T18:30` | config | last Excel day |
| G13 | Behaviour safety weights for the colleague's `BehaviourTypes` (VIO_PAIR, VIO_ADULTE, VIO_SOI, FUGUE = 4; VIO_OBJET = 3; VIO_VERBALE, CRISE_SENSORIELLE = 2; VIO_SYMBOLIQUE = 1) | `ExcelSeeder` | — |

`crisis-script.json` transcript (French, to copy as is):

```
adulte  « Axel, c'est l'heure d'éteindre. On va se coucher. »
enfant  (silence, puis un petit rire)
adulte  « Tu ne veux pas me répondre ? »
enfant  « Laisse-moi ! J'veux pas ! »
adulte  « Regarde : d'abord le pyjama, après l'histoire, et ensuite dodo. »
enfant  « … C'est laquelle, l'histoire ? »
adulte  « Celle que tu choisis. Je reste à côté. »
enfant  « D'accord. »
```
Summary: "Montée de tension au moment du coucher. Axel s'est tu, puis a eu un rire nerveux. Vous lui avez montré la suite de la soirée : il s'est apaisé en 6 minutes." Draft: trigger `DEC_SOIR_COUCHER`, signs `PRE_MUTISME_REPLI` + `PRE_RIRE_NERVEUX`, tried and helped `STR_ANTICIPATION_VISUELLE`, outcome `DESESCALADE_REUSSIE`, 6 min, place "Maison".

### 5.7 Forum seeding from the Excel (`ForumSeeder`)

1. **Situation threads** (one per trigger code having ≥ 3 Excel incidents with at least one technique: 17 threads with the current data). Post: title "« {trigger.simple} » : comment vous faites ?", short body from a template naming the most frequent age band and place, author = a generated parent or newcomer voice (rotating list of 6 first names + badge "parent"), topic from `vocab-fr.json`. Replies = up to 3 strategies of polarity "do", tried ≥ 2 times for that trigger, ordered by successes then rate (for `DEC_CHANGEMENT_REFERENT`: écoute et reformulation 5/5, distance 4/6, pause accompagnée 2/2): text "{strategy.simple}. Chez nous, ça a apaisé la situation {helped} fois sur {tried}." plus one real example sentence built from a matching incident's fields ("Avec un enfant de 7 ans, dans la cour : apaisé en 10 minutes."). Reply author = the Excel staff member who succeeded most often with it (first name + role label, badge "pro", `validatedByPro` when `formation_desescalade = OUI`), `strategy` code and `evidence` set. One extra reply "Ce qui n'a pas marché chez nous : {strategy.simple} ({helped} sur {tried})." from the least successful strategy for that trigger (n ≥ 3; prefer a polarity "avoid" code when one qualifies). Wording when the code is a "do": "Ce qui a moins bien marché chez nous : …". Likes = `helped × 3 + (hash(id) mod 5)`; post likes = sum of its replies' likes / 2. Dates spread deterministically over the 60 days before the demo clock.
2. **Retours d'expérience** (8 posts, `fromDataset = true`): Excel incidents with `DESESCALADE_REUSSIE`, narrative ≥ 250 characters, distinct triggers, lowest ids first. Body = `recit_libre` anonymised: `d'{Prénom}` → "de l'enfant", `qu'{Prénom}` → "que l'enfant", `{Prénom}` → "l'enfant" (capitalised at sentence start), "(ES)", "(ME)"… kept, trailing administrative sentences ("Repris en réunion clinique…", "Fiche d'événement indésirable remplie.") removed. Title = "Ce qui a marché : {top strategy.simple, lowercase first letter}". Author = first responder. Review the 8 generated bodies by eye; hand-fix in `forum-extra.json` overrides if a sentence reads badly.
3. **Extras** (`forum-extra.json`, about 10): parents and former young people ("Ancien jeune, 19 ans : Quand j'étais en crise, ce qui m'aidait c'était qu'on reste là sans me parler."), and the "Prendre soin de soi" topic.

"Pour vous" score: `likesNormalised + 3 × [post trigger ∈ child's top-3 observed triggers] + 2 × [∈ file triggers] + 1 × [age band match]`; `forYouReason` names the matching trigger in plain words.

---

## 6. What to take from the FastAPI / React mockup (branch `spec/app-design`)

| Take | From | Lands in |
|---|---|---|
| Product principles: one tap, one instruction (≤ 12 words); the relationship, not the prediction; calm the adult to calm the child; minimum necessary information per audience; explainable "Pourquoi ?" | `docs/01-product.md` §2 | §4.2, §4.5, §4.6, §3.3 audience filter |
| **Mode Relais** flow: level picker, one instruction, "Ça aide" / "Pas d'effet" / "Pourquoi ?", always-visible Appeler / Souffle, dark discreet UI, 64 px targets, "Sécurité d'abord" on danger | `frontend/src/relais/ModeRelais.tsx`, `Souffle.tsx` | Ça monte, Plan B |
| **Guidance engine** logic: filter by level, suppress what conflicts with the child's "à éviter", rank by per-child success then general, build the "why" string | `backend/app/engine/guidance.py` | `GuidanceService` (C#), now fed by Excel codes instead of the hand-written library |
| **Retour** debrief prefilled from taps, "Et vous, ça va ?", closing sentence "Ce que vous venez de partager aidera la prochaine personne." | `routes/Retour.tsx` | Après, Veille journal |
| **Mot du jour** idea (vigilance context without disclosing details) | `routes/MotDuJour.tsx` | merged into the evening feedback and the day reasons (life events are named only by their plain label) |
| **Savoirs d'expérience** tips with author badges and "Ça m'a aidé" | `backend/app/seed/tips.json`, `routes/Cercle.tsx` | forum extras and badges |
| Card synthesis from history with evidence ("vu dans 6 rapports") | `engine/synthesis.py` | brief and discoveries |
| French tone and helper labels, age-band helpers | `frontend/src/fr.ts` | `*.copy.ts`, §7.7 |
| Teal palette `relais-50…900` | `tailwind.config.ts` | primary scale in tokens |
| Ops: single image, loopback port behind Nginx, `deploy.sh`, `serve.sh`, smoke test, safety rules | `Dockerfile`, `deploy/`, `serve.sh`, `scripts/smoke.sh`, `docs/03-deploy.md` | §3.6, §3.7 |
| Ethics positioning (not a medical device, HDS for real use, doctrine du numérique en santé) | `docs/01-product.md` §9 | Réglages → confidentialité, pitch |

**Drop:** FastAPI, React, password sign-up, spaces and invite codes, sandbox cloning, QR Pass and trip brief (a static "Partager le résumé" sheet is P2), offline queue and service worker, FHIR export, CSV/YAML importer UI, the invented DITEP « Les Tilleuls » and its 43 hand-written cards (the Excel's 17 de-escalation and 9 containment codes replace them), emojis as icons, the Bulle video timer, voice read-aloud (P2).

---

## 7. UI / UX direction: premium, calm, obvious

Written for people who are tired, worried and not technical. The app should feel like a **calm, competent friend**: warm paper background, deep teal, generous type, one clear thing per screen, motion that reassures.

### 7.1 Principles

1. **One question, one answer per screen.** If a screen needs a second scroll to find its main action, cut it.
2. **Words before numbers.** "3 fois sur 3" before "100 %". Charts always carry a sentence that says what to conclude.
3. **Describe moments, never the child.** "Midi est un moment sensible", never "Axel est violent".
4. **Always a human one tap away.** Appeler is on every action screen.
5. **Evidence on demand.** Every piece of advice has a "Pourquoi ?".
6. **Nothing is ever an error page.** Empty and offline states are designed.
7. **Thumb first.** Primary actions in the bottom third, targets ≥ 48 px (≥ 64 px in Ça monte).

### 7.2 Design tokens: `app/frontend/src/styles/tokens.css` (single source; the pitch deck imports this file)

```css
:root {
  /* brand and surfaces */
  --c-bg: #FBF8F3;            /* warm paper */
  --c-surface: #FFFFFF;
  --c-surface-2: #F3EEE6;
  --c-border: #E6DFD3;
  --c-ink: #1B2B2A;           /* 13.9:1 on bg */
  --c-ink-2: #4A5A58;         /* 6.9:1 */
  --c-ink-3: #5C6B68;         /* ≥ 4.6:1 on bg and surface-2; smallest text only ≥ 14 px */
  --c-primary-50: #EEF7F6;  --c-primary-100: #D5ECE9;  --c-primary-300: #8CCFC6;
  --c-primary-500: #1F8A7D; --c-primary-600: #17736A;  --c-primary-700: #125C55;  --c-primary-900: #0B3632;
  --c-accent: #F2A65A;        /* apricot: warmth, highlights, never text on white */
  --c-accent-soft: #FFF1E0; --c-accent-ink: #8A4B0F;
  /* tension scale (always paired with an icon and a word, never colour alone) */
  --c-calm: #23805A;    --c-calm-soft: #E4F4EC;    --c-calm-ink: #1E6B49;
  --c-watch: #F0B429;   --c-watch-soft: #FFF3D1;   --c-watch-ink: #7A5400;
  --c-tension: #C2551F; --c-tension-soft: #FFE6D6; --c-tension-ink: #9A3F12;
  --c-danger: #B93227;  --c-danger-soft: #FDE3E0;  --c-danger-ink: #9B2219;
  --c-zone-calm: #2E9E6B; --c-zone-stress: #D9534A;
  --c-focus: #125C55;
  /* typography */
  --font-sans: "Plus Jakarta Sans Variable", "Plus Jakarta Sans", system-ui, -apple-system, "Segoe UI", sans-serif;
  --font-legible: "Atkinson Hyperlegible", var(--font-sans);
  --fs-display: 2rem;     --lh-display: 2.375rem;  --fw-display: 800;
  --fs-h1: 1.625rem;      --lh-h1: 2rem;           --fw-h1: 700;
  --fs-h2: 1.25rem;       --lh-h2: 1.75rem;        --fw-h2: 700;
  --fs-body-lg: 1.125rem; --lh-body-lg: 1.75rem;
  --fs-body: 1rem;        --lh-body: 1.5rem;
  --fs-caption: 0.875rem; --lh-caption: 1.25rem;   /* minimum size in the app */
  /* spacing (4-pt), radii, elevation */
  --sp-1: 4px; --sp-2: 8px; --sp-3: 12px; --sp-4: 16px; --sp-5: 20px; --sp-6: 24px; --sp-8: 32px; --sp-10: 40px; --sp-12: 48px; --sp-16: 64px;
  --r-sm: 10px; --r-md: 16px; --r-lg: 24px; --r-xl: 32px; --r-full: 999px;
  --sh-1: 0 1px 2px rgba(11,54,50,.06), 0 1px 1px rgba(11,54,50,.04);
  --sh-2: 0 6px 16px rgba(11,54,50,.08), 0 2px 4px rgba(11,54,50,.05);
  --sh-3: 0 18px 40px rgba(11,54,50,.14), 0 4px 10px rgba(11,54,50,.06);
  --touch: 48px; --touch-lg: 64px;
  /* motion */
  --d-instant: 80ms; --d-fast: 140ms; --d-base: 220ms; --d-slow: 360ms; --d-hero: 560ms;
  --e-standard: cubic-bezier(.2,.8,.2,1); --e-exit: cubic-bezier(.4,0,1,1); --e-spring: cubic-bezier(.34,1.56,.64,1);
  --z-banner: 10; --z-nav: 20; --z-sheet: 40; --z-toast: 60;
}
[data-theme="calm-dark"] {      /* Ça monte, Veille, Plan B */
  --c-bg: #0F1F1E; --c-surface: #172B29; --c-surface-2: #1F3835; --c-border: #2B4643;
  --c-ink: #F2EFEA; --c-ink-2: #B4C2BF; --c-ink-3: #93A4A1;
  --c-primary-500: #5BB8AC; --c-primary-600: #7FD1C6; --c-primary-700: #A6E3DB; --c-focus: #A6E3DB;
}
[data-text="large"]  { font-size: 112.5%; }
[data-font="legible"] { --font-sans: var(--font-legible); }
```

All pairs above were checked for WCAG AA (text ≥ 4.5:1). White text is allowed on `primary-600/700`, `calm`, `tension`, `danger`; on `primary-500` and `watch` use `--c-ink`. Tailwind's theme maps to these variables (`colors.primary.700 = 'var(--c-primary-700)'`, etc.); components never hard-code a hex value. Fonts are self-hosted with `@fontsource-variable/plus-jakarta-sans` and `@fontsource/atkinson-hyperlegible` (no Google Fonts request).

### 7.3 Iconography and imagery

Lucide (`lucide-angular`), 1.75 px stroke, 24 px default, 28–32 px in Ça monte. **No emojis in the UI.** Mood faces are five custom SVGs in the same stroke. Avatars: the colleague's deterministic generator restyled with the token palette (soft blob background + initial), no photos. Decoration: at most one soft radial gradient per hero card (`primary-50` → `bg`), never stock illustrations.

### 7.4 Component inventory (`app/frontend/src/app/ui/`, selectors fixed by T0)

| Component | Purpose / variants |
|---|---|
| `ui-button` | `variant` primary, secondary, ghost, danger; `size` md (48), lg (64); `loading`; icon slot |
| `ui-icon-button` | 48 px round, `aria-label` required |
| `ui-card` | surface, `tone` (neutral, calm, watch, tension, danger, accent), `interactive` |
| `ui-chip` | selectable chip (single or multi), icon, 44 px min height |
| `ui-pill` | status pill with icon + word for tension levels and outcomes |
| `ui-segmented` | 2–4 options (tabs inside a screen, sort) |
| `ui-sheet` | bottom sheet with drag handle, focus trap, Esc/backdrop close; becomes a centred dialog ≥ 768 px |
| `ui-avatar` | seed-based avatar, sizes 32/48/72 |
| `ui-skeleton` | line, block, circle; shimmer |
| `ui-empty` | icon, title, one sentence, optional action |
| `ui-toast` (+ service) | bottom toast above the tab bar, `aria-live="polite"` |
| `ui-stat` | big number with count-up + sentence |
| `ui-bar-list` | ranked horizontal bars with label, value "x sur y", optional tag |
| `ui-heatmap` | weekday × slot grid, cells as buttons with text alternative |
| `ui-day-ribbon` | 9 slots, levels, episode dots, now marker |
| `ui-gauge` | 3-step tension gauge |
| `ui-progress-dots` | step indicator for flows |
| `ui-like` | heart toggle with count |
| `ui-waveform`, `ui-countdown-ring`, `ui-breath` | Veille and Souffle visuals |
| `ui-evidence` | "Pourquoi ?" disclosure with counts and sources |
| `ui-ai-note` | "Généré par IA · à vérifier" footer with a sparkle icon |
| `ui-banner` | the "Données fictives" strip |

### 7.5 Motion

Libraries: **Angular animations** (already a dependency) for enter/leave and list stagger; the router's **View Transitions** (`withViewTransitions()`) for page changes; **`motion`** (motion.dev vanilla `animate`, `stagger`, `spring`) for imperative pieces (count-ups, heart burst, waveform, rings). No other animation library. Helpers live in `core/motion.ts`.

Principles: calm and purposeful; things arrive from where the finger was; nothing loops while the user reads, except the breathing and listening visuals; durations from tokens; one hero moment per screen.

| Where | Animation | Spec |
|---|---|---|
| Page change | cross-fade + 8 px rise | `--d-base`, `--e-standard` |
| Open Ça monte | circular reveal from the centre button, theme switches to calm-dark under the reveal | `--d-hero` |
| Brief card | five items stagger in (60 ms apart); a single light sweep across the card when it is generated | 900 ms sweep, once |
| Day ribbon | slots grow from the baseline left to right; "now" marker soft pulse | 40 ms stagger; pulse 2.4 s |
| KPIs | count-up | 600 ms |
| Heatmap | cells fade and scale in by column | 20 ms stagger |
| Site plan | room tints cross-fade when the slider moves; "play" sweeps S1 → S9; tapped room lifts (`--sh-3`) and its sheet springs up | 400 ms per step; 6 s sweep |
| Geo map | `flyTo` on zone select; new zone circle grows from 0 with a spring | 800 ms |
| Chips | spring scale on select, check icon draws in | `--e-spring`, `--d-fast` |
| Like | heart springs 1 → 1.3 → 1 with six small particles; count rolls | 420 ms |
| Veille listening | ring breathes; bars move gently | 4 s loop |
| Veille detection | ring contracts, short vibration if supported, sheet springs up; contacts tick one by one | ticks 400 ms apart |
| Countdown ring | stroke-dashoffset linear over the delay; last 5 s turn `--c-tension` | — |
| Journal draft | chips appear one after another as if typed by the AI | 80 ms stagger |
| Evening feedback end | check mark draws, ribbon updates with the new information | `--d-slow` |
| Souffle | circle scales 0.6 → 1 in 4 s, back in 6 s, with "Inspirez" / "Expirez" | loop until closed |
| Buttons | press scale 0.97 | `--d-instant` |
| Skeleton | shimmer | 1.2 s loop |

**Reduced motion** (`prefers-reduced-motion: reduce` or the in-app toggle): no translate/scale/loops, opacity fades ≤ 140 ms, the map slider steps without sweep, Souffle shows the words with a slow opacity change only.

### 7.6 Loading and empty states

Every data screen shows skeletons that match the final layout (never a spinner on a blank page); minimum display 300 ms to avoid flicker. AI moments use a two-second "Relais prépare…" skeleton with the sweep.

| Screen | Empty state |
|---|---|
| Histoire (no episode) | "Aucun épisode noté pour l'instant. Tant mieux." + "Noter un moment difficile" |
| Rythme (fewer than 3 episodes) | "Pas encore assez de recul pour voir un rythme. Les retours du soir aideront." |
| Nos lieux (no zone) | "Ajoutez un lieu qui apaise ou un lieu difficile. La carte se souviendra." + "Ajouter un lieu" |
| Mémoire | "Relais n'a encore rien retenu. Ajoutez ce qu'il faut savoir sur {prénom}." |
| Forum search | "Aucun échange sur ce sujet. Posez la question, quelqu'un a sûrement vécu la même chose." |
| Retour du soir already done | "C'est noté pour aujourd'hui. Merci, {prénom persona}." |
| API unreachable | toast "Connexion difficile. On réessaie." + retry; cached screen stays visible |

### 7.7 French copy: tone and samples

Rules: "vous"; short sentences; verbs first in instructions; no jargon in novice mode (no "désescalade", "passage à l'acte", "contenance", "déclencheur" → "apaiser", "la crise a éclaté", "ce qui déclenche"); never blame; reassure the adult at least once per flow; "enfant" under 12, "jeune" from 12; pronouns from the Excel `sexe`; gender-inclusive only where cheap ("seul·e", "formé·e"); French typography (« », espace fine before `? ! :`, "12 h 13"); dates like "mardi 30 juin".

| Place | Copy |
|---|---|
| Welcome title | "Bonjour. Qui êtes-vous aujourd'hui ?" |
| Welcome sub | "Choisissez un profil pour découvrir Relais. Toutes les données sont fictives." |
| Home greeting (evening) | "Bonsoir Nadia." / "Voici la journée d'Axel." |
| DITEP episode card | "Ce midi, un moment de tension dans la cour. Apaisé en 3 minutes avec Olivier." |
| Brief header | "Les 5 choses à savoir sur Axel" · "Lecture : 1 min" |
| Discovery tag | "Nouveau · pas encore dans son dossier" |
| Day ribbon legend | "Plutôt serein · À surveiller · Moment sensible" |
| Evening CTA | "Comment s'est passée sa journée ? (30 secondes)" |
| Feedback thanks | "Merci Nadia. C'est noté, et ça aidera Valérie demain." |
| Ça monte button | "Ça monte" |
| Gauge | "Premiers signes" · "Ça monte" · "Danger" |
| Reassurance | "Vous faites bien. Une chose à la fois." |
| Action buttons | "Ça aide" · "Pas d'effet" · "Pourquoi ?" |
| Avoid strip | "À éviter avec Axel" |
| Plan B title | "Si ça éclate : la sécurité d'abord" |
| Call sheet | "Qui appeler ?" · "Valérie, sa référente" · "Urgences : 15 · 17 · 112" |
| Veille off | "Relais peut écouter pour vous et prévenir vos proches si une crise commence. Tout reste sur votre téléphone." |
| Veille listening | "Relais veille. Rien n'est envoyé." |
| Detection | "Une montée de tension semble commencer." · "Je gère" |
| Circle notified | "Votre cercle est prévenu." |
| No feedback | "Pas de nouvelles depuis 3 minutes. Relais appelle Mamie Jo." |
| Severe | "La situation semble sérieuse. Voulez-vous appeler les secours ?" |
| Analysis | "Relais prépare votre journal…" |
| Journal save | "Enregistrer dans le journal" → toast "C'est noté. Merci, ça aidera la prochaine personne." |
| Map tabs | "Au DITEP" · "Nos lieux" |
| Zone kinds | "Lieu qui apaise" · "Lieu difficile" |
| Forum title | "Entraide" · "Vous n'êtes pas seul·e." |
| Like | "Ça m'a aidé" |
| Level switch | "Vocabulaire : Simple / Professionnel" (setting label: "Je suis formé·e à l'accompagnement") |
| Data banner | "Données fictives · démonstration" |
| AI note | "Généré par IA à partir du dossier et des épisodes · à vérifier" |
| Consent title | "Vos données restent les vôtres" |

### 7.8 Accessibility checklist (WCAG 2.1 AA)

- [ ] Contrast ≥ 4.5:1 for text, ≥ 3:1 for large text and UI boundaries (tokens already checked).
- [ ] Colour is never the only signal: levels have an icon and a word; map zones have a pattern or icon and a label; charts have text alternatives ("Vendredi matin : 4 épisodes").
- [ ] Touch targets ≥ 48 px with ≥ 8 px spacing; ≥ 64 px in Ça monte, Plan B, Veille.
- [ ] Full keyboard path, visible focus ring (2 px `--c-focus`, 2 px offset), logical order, skip link.
- [ ] Semantic landmarks, one `h1` per page, `lang="fr"`, buttons are `<button>`, sheets are `role="dialog"` with focus trap and return.
- [ ] Screen readers: `aria-live="polite"` for toasts and step changes, `aria-live="assertive"` only for crisis detection; icons `aria-hidden` with text labels; route change announces the page title.
- [ ] Text scales to 200 % without loss; "Texte plus grand" and "Police très lisible" toggles; no text under 14 px.
- [ ] Reduced motion honoured (system and in-app toggle); no flashing; nothing auto-advances except the detection countdown, which is announced and cancellable.
- [ ] Forms: visible labels, errors in text next to the field, no placeholder-only fields.
- [ ] Tested at 360 × 740, 390 × 844, 768 × 1024 and 1440 × 900.

---

## 8. Task breakdown

### 8.1 Rules for parallel work

1. **Foundation first.** T0-A, T0-B and T0-C run in parallel, then the orchestrator reconciles `Contracts.cs` ↔ `models.ts` against §3.4 before fanning out. After that, **only the orchestrator** edits: `DTOs/Contracts.cs`, `core/api/models.ts`, `core/api/*.api.ts`, `app.routes.ts`, `styles/tokens.css`, `Program.cs`, `CareBridgeDbContext.cs`, `Models/*.cs`, `package.json`, `CareBridgeApi.csproj`. A worker needing a change asks for it.
2. **Skeleton first.** T0-A creates every controller and service with final routes and signatures (bodies return `501` or empty lists); T0-B creates every feature entry component as a placeholder and every API service method. Feature workers only fill files they own.
3. **Fixtures while waiting.** Frontend workers may add `features/<x>/<x>.fixture.ts` typed with `models.ts`; the helper `withFixture(call, fixture)` (T0-B, `core/api/with-fixture.ts`) uses it only when the API answers 501/404 and only in development builds. Remove fixtures at integration.
4. Branch `feat/final-app`; one worktree per worker; commit often; merge order = dependency order.
5. Every task ends with: builds clean (`ng build`, `dotnet build`, in Docker if needed), acceptance checks pass, no hex colours outside `tokens.css`, no user-facing English, no emoji.

### 8.2 Tasks

**P0 = required for the demo.** Suggested order of merging: T0 → B1 → B2, B3 → F1, F2, F3, F5 → F4, F6, B4, F7 → I1 → I2.

| ID | Prio | Scope | Owns | Depends on | Acceptance (testable) |
|---|---|---|---|---|---|
| **T0-A** Backend foundation | P0 | Copy `raw_sources/…/CareBridgeSupport/backend` and `CareBridge.sln` to `app/backend` (no `bin/obj/.vs`). SQLite provider; remove SQL Server specifics; optional fields per §3.2. Add all entities (§5.3, §3.4 app tables: `Personas`, `CircleContacts`, `EveningFeedbacks`, `CrisisSessions`, `Zones`, `MemoryNotes`, `ForumPosts`, `ForumReplies`, `ForumLikes`), `DbContext`, `Contracts.cs` (§3.4), `DemoClock`, `PersonaContext` middleware, `Vocab` service, **working** `MetaController`, `AuthController`, `/health`, static files + SPA fallback. Stub all other controllers/services. Root `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `serve.sh`. | `app/backend/**` (except `Data/*Seeder.cs`, `Seed/**`), `Dockerfile`, `docker-compose.yml`, `.dockerignore`, `serve.sh` | — | `docker compose up --build` serves `http://localhost:8090/api/health` → `status ok`; `/swagger` lists every route of §3.4; `GET /api/personas` returns 3 personas once seeded; colleague's routes still present; no `SqlServer` reference left. |
| **T0-B** Frontend foundation | P0 | Copy the colleague's `frontend` (no `node_modules`, `.angular`). Remove CDN Tailwind; install `tailwindcss@3`, `lucide-angular`, `motion`, `maplibre-gl`, `@fontsource-variable/plus-jakarta-sans`, `@fontsource/atkinson-hyperlegible`. `tokens.css` (§7.2), `base.css`, Tailwind config on variables. `app.config.ts`, `app.routes.ts` (all routes of §3.5, lazy), guard, `core/` (models mirroring §3.4, one `*.api.ts` per feature, session store with localStorage, persona interceptor, `ClockService`, `VocabService`, `brand.ts`, `motion.ts`, `with-fixture.ts`), shell (header, bottom bar, desktop rail, data banner, toast host), **functional first versions of all `ui/` components** (§7.4), placeholder page per feature, `index.html` `lang="fr"`. Keep the colleague's `avatarColors` logic inside `ui-avatar`. | `app/frontend/**` | — | `npm ci && npx ng build` succeeds; `ng serve` shows the 5-tab shell with French labels; navigating to each route shows its placeholder; switching `data-theme="calm-dark"` recolours the UI; no request to `cdn.tailwindcss.com` or Google Fonts; Lighthouse accessibility ≥ 90 on the shell. |
| **T0-C** Seed data files | P0 | `tools/excel_to_seed.py` (§5.2); copy the workbook to `app/data-source/`; generate `Seed/excel/*.json`; write `Seed/generated/` files: copy `docs/data/vocab-fr.json`, author `personas.json` (G1, G2, G11), `geo.json` (G5, G6), `site-plan.json` (§5.5), `crisis-script.json` (G9), `memory.json` (G10), `forum-extra.json` (G8.3, about 10 posts). | `tools/**`, `app/data-source/**`, `app/backend/CareBridgeApi/Seed/**` | — | Script exits 0 and prints the 10 expected row counts; every JSON file parses; every code used in generated files exists in `codes.json`; `jeunes.json[66].prenom_fictif == "Axel"`. |
| **B1** Seeders | P0 | `ExcelSeeder` (typed parse, all sheets, colleague's catalogue and junction tables, instructions, file memory notes), `GeneratedSeeder` (personas, circle, zones, family episodes, feedback history G7, memory, settings), `DbSeeder` orchestration, `Seed:ResetOnStart`. | `Data/DbSeeder.cs`, `Data/ExcelSeeder.cs`, `Data/GeneratedSeeder.cs` | T0-A, T0-C | `/api/health.counts` = children 78, incidents 421 (416 Excel + 5 family), events 472, staff 51, places 13, units 5, rhythm 166, calendarDays 217, codes 88. `GET /api/childprofiles/J067/detail` → firstName "Axel", 27 incidents, `rankedInterventions` non-empty. Seeding < 5 s; second start does not duplicate. |
| **B2** Understanding APIs | P0 | `ChildrenController` (list, profile with audience filter, episodes, day, calendar, insights, brief), `InsightsService`, `BriefService`, day scoring (§4.2), tips (§4.6). `insights` and `episodes` accept `source=EXCEL\|APP\|FAMILLE`. | `Controllers/ChildrenController.cs`, `Services/InsightsService.cs`, `Services/BriefService.cs`, `Services/DayService.cs` | T0-A (B1 to verify) | As Nadia: `/children` → 1 child. `/children/J067/insights?source=EXCEL` → `kpis.episodes 22`, `calmedBefore 12`; `byTrigger[0]` = `DEC_CHANGEMENT_REFERENT`, count 7, `inFile false`; `byPlace` L04 = 7 and L01 = 7; heatmap cell (vendredi, S3) = 4; strategies contain `STR_ANTICIPATION_VISUELLE` tried 3 helped 3. `/children/J067/day?date=2026-06-30` → slot S4 level `tension` with 1 episode at 12:13. `/children/J067/brief` → 5 items, item 1 `isNew true`, `inTheirWords` = « Je le connais pas, lui. », `vigilance` present. As Karim: `/children` → 4 children; `/children/J067` has no `diagnoses`, `familyContext`, and episodes have no `narrative`. As Valérie: 7 children. |
| **B3** Acting and map APIs | P0 | `GuidanceController` + `GuidanceService` (§4.6, child and generic), observations, `MapController` + `MapService` (site stats by place and slot, geo, zones CRUD). | `Controllers/GuidanceController.cs`, `Controllers/MapController.cs`, `Services/GuidanceService.cs`, `Services/MapService.cs` | T0-A (B1 to verify) | `/children/J067/guidance?level=1&signs=PRE_MUTISME_REPLI` → `steps[0].code = STR_ANTICIPATION_VISUELLE` with a `why` containing "5 fois sur 5"; `avoid` contains `STR_ISOLEMENT_FORCE`; no `CON_CONTENANCE_PHYSIQUE_BREF` anywhere; `selfHarmNote` present. `level=3` → `planB` has ≥ 4 steps and 3 emergency numbers. `/guidance/generic?ageBand=6-10&level=1` → ≥ 3 steps with global evidence. `/children/J067/map` → 13 site places, L04 total 7, `bySlot.S4` > 0; geo has 5 zones and 5 points. `POST zones` then `GET map` shows the new zone. |
| **B4** Collecting and forum APIs | P0 | Feedback (create, list, result with tip and memory proposal), crisis sessions (state machine, mock analysis from `crisis-script.json`, journal → incident), memory, circle, settings; `ForumSeeder` (§5.7) and `ForumController` + `ForumService` (list, sort, for-you, detail, post, reply, like). | `Controllers/FeedbackController.cs`, `CrisisController.cs`, `MemoryController.cs`, `ForumController.cs`, `Services/CrisisService.cs`, `Services/ForumService.cs`, `Data/ForumSeeder.cs` | T0-A, T0-C (B1 to verify) | `POST feedbacks` → 200 with `tomorrowTip.text` non-empty; day ribbon reflects it. Crisis flow: create → ack → end returns 8 transcript lines and a draft with `DEC_SOIR_COUCHER`; `journal` creates an episode and `/insights` count increases by 1. `/forum/posts?sort=top` ≥ 30 posts; every dataset reply has `evidence`; no post body contains any of the 78 first names of `jeunes`; `sort=foryou&childId=J067` first post's trigger is `DEC_CHANGEMENT_REFERENT`. Like toggles and persists. |
| **F1** Design system polish | P0 | Bring `ui/` and shell to final visual quality: states, focus, calm-dark, motion (§7.5), skeletons, empty, toasts, sheet gestures, page transitions, reduced-motion handling. A hidden `/ui` gallery route for review. | `app/frontend/src/app/ui/**`, `shell/**`, `styles/base.css`, `core/motion.ts` | T0-B | Gallery shows every component in light and calm-dark; keyboard-only use of sheet, chips, segmented works; reduced motion disables loops; no component has a hard-coded colour. |
| **F2** Welcome, settings, children | P0 | Persona picker (3 cards with avatar, role, tagline), consent sheet, session start; Réglages (vocabulary switch, text size, legible font, reduced motion, change profile, "À propos des données" from `lisezmoi.json` via `/meta`); child switcher list; header level chip. Confidentialité page (P1). | `features/welcome/**`, `features/settings/**`, `features/children/**` | T0-B, T0-A | Fresh load → `/bienvenue`; choosing Nadia lands on `/aujourdhui` in ≤ 2 taps; reload keeps the session; switching "Professionnel" changes a code label on screen without reload; Karim sees a 4-child list. |
| **F3** Aujourd'hui + Retour du soir | P0 | Home: greeting, "Aujourd'hui au DITEP" episode card(s), day ribbon with slot sheet, brief card with evidence, tip card, evening CTA, shortcuts (Veille, Carte). Feedback flow (§4.4) and result screen. | `features/today/**`, `features/feedback/**` | T0-B, B2, B4 (feedback) | As Nadia: first viewport shows greeting, today's 12:13 episode and the ribbon with midi highlighted; the brief shows 5 items and "Pourquoi ?" opens counts; feedback completes in 4 screens and ≤ 8 taps; after submit the ribbon shows the new tired slots and the thank-you names the tip. Skeletons shown while loading. |
| **F5** Ça monte + Veille | P0 | Ça monte (§4.6) with gauge, sign chips, one-action card, avoid strip, bottom bar (Appeler sheet, Souffle, Plan B), Plan B page, Après journal editor. Veille (§4.4) full state machine with simulate controls, mock call screen, severe sheet, transcript and journal draft. Shared journal chips editor. | `features/rising/**`, `features/watch/**` | T0-B, B3, B4 (crisis) | From any tab, one tap opens Ça monte in calm-dark; first action visible within 1 s; "Pas d'effet" shows a different action; avoid strip lists forced isolation for Axel; Plan B shows 15/17/112 as `tel:` links. Veille: simulate benign → circle ticks → "Je gère" → "C'est redescendu" → transcript → save → toast, and Histoire shows the new episode. Without "Je gère" the mock call appears after the demo delay. Simulate severe shows the emergency sheet and dials nothing by itself. |
| **F4** Carte | P0 | Site plan SVG with tint, time slider and play, room sheet; Nos lieux with MapLibre, zones, points, DITEP marker, add-zone flow, tile failure fallback. | `features/map/**` | T0-B, B3 | 13 rooms rendered from `/map`; for Axel the cour and the classe are the most intense; moving the slider to midi changes tints; play sweeps in about 6 s; each room is reachable by keyboard and announces its count. Nos lieux shows 3 green and 2 red zones; adding a zone persists after reload; with the network blocked for tiles the list fallback appears. |
| **F6** Suivi | P0 (Résumé, Histoire, Rythme heatmap + bars) · P1 (calendar, Mémoire, Dossier, instruction editing) | Tabs per §4.7. | `features/follow/**` | T0-B, B2, B4 (memory) | Résumé shows identity, brief, "En ses mots", forces; Histoire lists 27 episodes newest first with filters and expandable narrative; Rythme shows heatmap, "Où ?", triggers with one "Nouveau" tag, "Ce qui aide" with x sur y; expert mode reveals structured fields; transport persona sees no Dossier tab and no narrative. |
| **F7** Entraide | P0 | Feed with sorts and topics, post page with replies and likes, composer, badges, "Pour vous" reason. | `features/forum/**` | T0-B, B4 | Default sort for Nadia is "Pour vous" and the first card mentions the adult's absence; like animates and persists; posting a reply shows it immediately; empty search shows the empty state. |
| **I1** Integration and smoke | P0 | Remove fixtures, fix contract mismatches, `scripts/smoke.sh` (health counts, the three persona logins, the B2–B4 assertions above via `curl` + `python -I -c`), run the demo script end to end on 390 px and 1440 px, fix. | `scripts/smoke.sh`, cross-cutting fixes agreed with owners | all P0 | `./serve.sh --docker` then `scripts/smoke.sh http://localhost:8090` exits 0; the §9 script runs without a dead end or console error. |
| **I2** Deploy | P0 | Port `deploy/` from `spec/app-design` (§3.7), deploy, public smoke. | `deploy/**`, `deploy.sh` | I1 | `https://<domain>/api/health` OK; smoke passes on the public URL; rollback command noted in the report. Ask the user before replacing the live mockup if not already agreed (§10). |
| **P1-1** `POST /demo/reset` + "Réinitialiser la démo" in Réglages | P1 | | `Controllers/DemoController.cs`, settings | B1 | After reset, counts equal the seed values. |
| **P1-2** Calendar month, Mémoire, Dossier, confidentialité page, access journal | P1 | | `features/follow/**`, `features/settings/**` | F6, F2 | Per §4.7 and §4.11. |
| **P1-3** Generic guidance UI ("Un enfant que je ne connais pas"), tension gauge animation, auto zone proposal | P1 | | `features/rising/**`, `features/map/**` | F5, F4 | Per §4.10, §4.3. |
| **P1-4** Referent view: "Retours de la maison" feed on Suivi, pending journal entries to validate, instruction editor (colleague's CRUD in French) | P1 | | `features/follow/**` | F6 | Valérie sees Nadia's feedback of the day. |
| **P1-5** Backend tests (xUnit): seed counts, Axel insights, guidance ranking, audience filter, forum anonymisation | P1 | | `app/backend/CareBridgeApi.Tests/**` | B1–B4 | `dotnet test` green in Docker. |
| **P2-1** Establishment insights page for Valérie ("51 % vs 30 %", strategies overall, places) | P2 | | `features/team/**` (new route `/equipe`) | B2 | — |
| **P2-2** "Partager le résumé" sheet (link + QR mock) for summer caregivers | P2 | | `features/today/**` | F3 | — |
| **P2-3** Optional LLM rewrite of the brief (`Llm:Enabled`, key from environment, 3 s timeout, template fallback); PWA manifest and icons; desktop "phone frame" presentation mode; voice read-aloud | P2 | | as needed | — | Never blocks the demo. |

**Cut line if late:** keep T0, B1, B2, B3 (guidance), F1, F2, F3, F5, the site-plan half of F4, I1, I2. Drop in this order: Nos lieux geo map, forum composer (keep read + like), Suivi beyond Résumé + Histoire, severe detection branch.

---

## 9. Demo script (about 4 minutes; French on screen, English notes)

Setup: production URL, phone-width browser window (390 px) mirrored, demo reset done, persona not yet chosen. The clock reads **mardi 30 juin 2026, 18 h 30**.

| # | Time | Action | On screen (French) | What to say / why it matters |
|---|---|---|---|---|
| 1 | 0:00 | Open the app | "Bonjour. Qui êtes-vous aujourd'hui ?" · three profiles | "Three people around the same child: his mother, his driver, his educator. All data comes from the organisers' dataset." |
| 2 | 0:15 | Tap **Nadia, maman d'Axel**, accept consent | "Vos données restent les vôtres" → "Bonsoir Nadia. Voici la journée d'Axel." | Consent first; nothing recorded without it. |
| 3 | 0:30 | Show Aujourd'hui | "Ce midi, un moment de tension dans la cour. Apaisé en 3 minutes avec Olivier." · ribbon with **midi** highlighted | Excel incident `INC0414`, family not informed in the dataset (only 35 % are). Relais closes that gap. |
| 4 | 0:50 | Open the brief, tap "Pourquoi ?" on item 1 | "Les 5 choses à savoir sur Axel" · "Quand son adulte habituel est absent ou remplacé (7 épisodes). Nouveau · pas encore dans son dossier" · « Je le connais pas, lui. » | The AI overview: one minute to read. The data found a trigger the file does not list (true for 57 % of triggers in the dataset). Axel's own words come from the dataset. |
| 5 | 1:20 | Tab **Carte**, press play, tap the cour | Rooms warming up at midi · "Dans la cour : 7 épisodes, surtout à midi" | The map with time. Then "Nos lieux": green and red zones, add "Aire de jeux" as "Lieu qui apaise" if time allows. |
| 6 | 1:50 | Centre button **Ça monte** → "Premiers signes" → chip "Il se tait et se referme" | "Montrez la suite du programme, étape par étape." · « Regarde Axel : d'abord ça, et après ça. » · "Pourquoi ? A aidé Axel 5 fois sur 5" · "À éviter : Ne l'obligez pas à s'isoler." | No chatbot, no typing: turnkey actions from the dataset, ranked for this child. Tap "Ça aide". |
| 7 | 2:20 | Open **Veille**, "Simuler" → montée de tension | "Une montée de tension semble commencer." · "Votre cercle est prévenu." · countdown on "Je gère" | Detection is simulated and presented as on-device. Let the countdown run once in rehearsal to show the call to Mamie Jo; in the pitch tap "Je gère". |
| 8 | 2:45 | "C'est redescendu" | "Relais prépare votre journal…" → transcript → chips prefilled → "Enregistrer dans le journal" | Transcription and analysis write the journal; the human validates. The episode appears in history and on the map. |
| 9 | 3:10 | **Retour du soir** (from Aujourd'hui) | four taps → "Merci Nadia. C'est noté, et ça aidera Valérie demain." · tip for tomorrow | 30 seconds each evening feed the day map. |
| 10 | 3:35 | Tab **Entraide** | "Pour vous · Parce qu'Axel réagit quand son adulte habituel est absent" · reply by "Nathalie · Éducatrice" with "ça a apaisé la situation 5 fois sur 5" · tap the heart | Human in the loop: parents, professionals, former young people. Solutions from the dataset, best ones rise. |
| 11 | 3:50 | Header chip → **Professionnel**, or switch profile to **Karim** | Labels change ("mutisme et repli") · or Karim's 4-child list with a minimal brief | Novice and expert vocabulary; the driver never sees the diagnosis. |
| 12 | 4:00 | Close | "Relais. Vous n'êtes pas seul·e." | "Et si la prochaine crise n'avait pas lieu ?" (the challenge's own closing line). |

Rehearsal checklist: reset the demo before each run; check the public URL on the venue network; keep a local `./serve.sh --docker` instance as backup; have the Carte "Au DITEP" tab as the fallback if map tiles do not load.

---

## 10. Risks, fallbacks, open questions

| Risk | Likelihood | Fallback |
|---|---|---|
| No .NET SDK on the dev machine | certain | All builds through Docker (`sdk:8.0`), slower inner loop. Optional: user-local install without sudo, `curl -fsSL https://dot.net/v1/dotnet-install.sh \| bash -s -- --channel 8.0 --install-dir ~/.dotnet` then add `~/.dotnet` to `PATH`. **Needs the user's consent**; ask once at start. |
| Node 26 with Angular 17 tooling | medium | Run `npm ci` / `ng build` / `ng serve` in `node:22-alpine` (`docker run --rm -it -v app/frontend:/w -w /w -p 4200:4200 node:22-alpine npx ng serve --host 0.0.0.0`). The Dockerfile already builds with Node 22. |
| First pull of the .NET images is slow or blocked | low | Pull `mcr.microsoft.com/dotnet/sdk:8.0` and `aspnet:8.0` at the very start of T0-A. |
| EF Core SQLite surprises (decimal, date types, default SQL) | medium | Rules in §3.3; `EnsureCreated` only; delete the DB file on schema change. |
| Contract drift between backend and frontend | medium | Single contract in §3.4, orchestrator-owned files, reconciliation checkpoint after T0, smoke script asserts shapes. |
| Map tiles unavailable on the venue network | medium | Site plan is the default tab and needs no network; list fallback in Nos lieux. |
| Time | high | Cut line in §8.2; P0 first, polish second; the demo path (§9) is the priority order for bug fixing. |
| The detector reads as "tech replacing humans" to a human-centred jury | medium | Opt-in, on-device wording, human confirms every consequential step, no automatic emergency call, the circle is people. Say "simulation" in the pitch if asked. |
| Claims without a source ("parler à un proche réduit de 75 % le stress", vision prompt [02:31]) | — | Not shown in the app. Use only if the pitch team finds a citable source. Dataset-derived numbers (§1.2) are safe. |
| Confidentiality perception (forum built from incident reports) | medium | No first name of a young person in any forum text (asserted by a test); situations only; moderation notice. |
| Replacing the live mockup on the VPS | — | Same image name and port: the deploy overwrites it. The old image stays as `relais-web:previous`. New DB file name avoids touching the mockup's database. |

**Open questions for the user** (defaults in bold apply if no answer):

1. Hackathon end time: the deck says **16:00**, the brief says 20:00. **Plan for 16:00.**
2. May the orchestrator install the .NET 8 SDK user-locally (`~/.dotnet`)? **Default: no, Docker only.**
3. Deploy over the existing mockup URL, or a new sub-domain (needs DNS, Nginx and Certbot confirmation)? **Default: replace the mockup once the smoke test passes locally.**
4. Brand: keep **Relais**, or use the colleague's "CareBridge" on screen?
5. Is a real LLM call wanted in the demo (an OpenRouter key exists in the local `.env`)? **Default: no, deterministic.**

---

## 11. Definition of done

- [ ] `./serve.sh --docker` starts the whole app on a machine with only Docker; `scripts/smoke.sh` passes locally and on the public URL.
- [ ] `/api/health` reports 78 children, 416 Excel incidents (+ generated ones), 472 events, 51 staff, 13 places, 5 units, 166 rhythm rows, 217 calendar days, 88 codes.
- [ ] No invented child, place, strategy or incident outside §5.6; the colleague's Lucas and Emma are gone; every piece of advice traces to an Excel code and shows its evidence.
- [ ] The §9 script runs end to end in under 5 minutes on a 390 px viewport and on a laptop, with no English text, no emoji, no console error, no dead end.
- [ ] The three personas work and the audience filter holds (the driver never receives diagnosis, family context or narratives in any API response).
- [ ] The Formé·e / Non formé·e switch changes vocabulary and density live.
- [ ] Every AI output is labelled and explainable; no automatic emergency call; no physical restraint technique described anywhere.
- [ ] All colours, type, spacing and motion values come from `tokens.css`; reduced motion works; contrast and target sizes meet §7.8.
- [ ] The colleague's original endpoints still answer and serve Excel data.
- [ ] "Données fictives" is visible on every screen.
- [ ] Deployed, rollback command known, demo reset available, backup local instance ready.
