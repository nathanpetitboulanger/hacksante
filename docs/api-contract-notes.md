# API contract notes

Single reference for the Relais API contract (spec §3.4).

- **Source of truth:** `app/backend/CareBridgeApi/DTOs/Contracts.cs`.
- **Frontend mirror:** `app/frontend/src/app/core/api/models.ts`. Interface names match the C# class names (except `Code` for `CodeDto`, aliased); fields are the camelCase C# properties. Typed calls: one service per feature in `core/api/*.api.ts`.
- Both files are orchestrator-owned (§8.1 rule 1): change them only in a `contract:` commit, C# first, then the TS mirror.

## Serialisation

- Properties are camelCase. **Null values are omitted** (`WhenWritingNull`): every nullable C# property (`string?`, `int?`, `CodeDto?`…) is an optional TS field (`x?: T`), `undefined` and never `null`. Exception: dictionary values (`EpisodeDto.pro`) can be `null`.
- Dictionary keys are sent as-is: `bySlot` keys `"S1"…"S9"`, `codes` keys are families (`"DECLENCHEUR"`…), `pro` keys are the French Excel column names.
- `DateOnly` → `IsoDate` `"2026-06-30"`. `DateTime` → `IsoDateTime` `"2026-06-30T18:30:00"` (naive Europe/Paris time, no `Z`, demo clock). Times of day (slots, episode time) → `IsoTime` `"HH:mm"`.
- Rates (`calmedRate`, `rate`, `globalRate`, `familyInformedRate`) are **0..1** doubles; the UI formats them.
- String "enums" are plain strings in C# (allowed values in comments), string-literal unions in TS.
- **Ids:** children `string` (`J067`), personas `string` (`nadia`, `karim`, `valerie`), places `string` (`L04`), units `string`, Excel life events `string` (`id_evenement`). Database ids are `number`: episodes, contacts, memory notes, crisis sessions, zones, posts, replies, feedbacks.
- `Code = { code, label, icon? }`: `label` is already in the caller's vocabulary. The UI re-resolves labels live from `/meta` (`VocabService`), so the "Simple / Professionnel" switch changes labels without a refetch.
- Errors are RFC 7807 ProblemDetails (`ProblemDetails` in `models.ts`) with French `title` / `detail`. 401 = missing/unknown `X-Persona`; 403 = the persona may not see that child; 501 = endpoint not implemented yet (`title: "Pas encore disponible"`).

## Shapes chosen where §3.4 is vague

| Spec | Contract |
|---|---|
| `Code` | `CodeDto { code, label, icon? }`. Derived: `CodeCountDto` (`Code & { count, inFile? }`) for `byPlace/byTrigger/bySign/byType` (`inFile` set for triggers and signs only), `TriedCodeDto` (`Code & { helped }`), `ToneCodeDto` (`Code & { tone }`). |
| `MetaDto.codes` | `Partial<Record<CodeFamily, CodeFullDto[]>>`: the 9 Excel families **plus** `TYPE_EVENEMENT` and `ROLE` from `vocab-fr.json` (labels for events and staff roles). Before seeding only the vocab-only families are present. Places and slots are in `places` / `slots`, not in `codes`. |
| `CodeFullDto` | Spec fields (`icon` optional) + optional `short` (chip label), `tags` (guidance context), `topic` (forum topic), `planB` (containment step) from `vocab-fr.json`. |
| `MetaDto` | + `aboutData: string[]` (LISEZMOI lines, for "À propos des données" in Réglages). |
| `forumTopics` | `ForumTopicDto { id, label, icon? }` (as in `vocab-fr.json`). |
| `SlotDto.start/end` | The most frequent hours across units (each unit has its own timetable; per-child hours are in `DayDto.slots`). |
| `PlaceDto` | `{ id, label, simple, icon?, spaceType?, characteristics?, outdoor }` (`outdoor` = L04, L10, L13). |
| `UnitDto` | `{ id, name, type?, ageMin?, ageMax? }`. |
| `ChildSummaryDto` | `age`, `sex` (`'G' \| 'F'`), `unitName` optional. |
| `ChildProfileDto` | Spec fields + identity/schooling fields from §5.4 (`careMode` and `schooling` as `Code`, `presenceDays`, `boardingNights`, `homeSector`, `travelMinutes`, `admissionDate`…); `referent?: ReferentDto`. Restricted fields (never sent to `transport`): `diagnoses`, `diagnosticHypotheses`, `familyContext`, `siblings`, `aseStatus`, `documentedHistory`, `medication`, `externalCare`, `functionalNotes`. `documents? = { stayContractStart?, stayContractEnd?, imageRights? (status text, e.g. "Signé"), crisisPlanUpdatedOn? }`. |
| `inTheirWords` | `ChildProfileDto.inTheirWords: string[]`; `BriefDto.inTheirWords?: string`. |
| `BriefItemDto` | `key` ∈ `triggers \| signs \| helps \| avoid \| now` (the 5 items of §4.5 in order). `evidence` is **one plain French string** ("Pourquoi ?" text with counts and dates); `<ui-evidence [lines]>` accepts a string or a list. |
| `LifeEventDto` | `{ id, date, scope, type: Code, outcome?, description?, tone }` (Excel `evenements`). `outcome` is the Excel `issue` code. |
| `InsightsKpisDto.medianMinutes*` | Optional (absent when no episode of that kind). |
| `StrategyStatDto` | `inFile?: 'helps' \| 'avoid'` (absent = not in the file), `globalRate?`. |
| `HeatmapCellDto.weekday` | `1` = lundi … `5` = vendredi. |
| `EpisodeDto` | `id` = integer `IncidentId`; `code` = Excel `id_incident`. `slot?`. `gravity` 0..3 (Excel `gravite`). `pro?: Record<excelColumn, string \| null>` (expert only). |
| `ActionDto` | + optional `label` (code label in the caller's vocabulary, for the list view). `evidence.globalRate` is absent when n < 5. |
| `GET /guidance` `signs` | Comma-separated codes (`signs=PRE_A,PRE_B`; `;` also accepted). `level` clamped to 1..3. `toParams()` comma-joins arrays. |
| `POST /children/{id}/observations` | Body `ObservationCreateRequest` (the colleague's `ObservationCreateDto` is a different, legacy DTO). Returns 204. |
| `FeedbackDto` | Same fields as `FeedbackCreateDto` + `id, childId, authorName?, createdAt`. `mood` 1 = "Très bien" … 5 = "Très difficile" (incident days are mood 4–5). |
| `TranscriptLineDto.at` | Seconds since the start of the recording. |
| `CrisisSessionDto.severity` | `'benign' \| 'severe'` (same values as `simulate`). |
| `CrisisAckDto`, `CrisisEscalationDto` | `{ acknowledgedAt }`, `{ calling: ContactDto, reason }`. |
| `EpisodeDraftDto.outcome` / `typeCode` | Excel codes (`DESESCALADE_REUSSIE`, `VIO_VERBALE`…). |
| Memory | `GET/POST /children/{id}/memory`, `PUT /children/{id}/memory/{noteId}` (`MemoryNoteUpdateDto { text?, pinned? }`, for edit and pin/unpin), `DELETE /children/{id}/memory/{noteId}`. `POST` body `{ text, kind?, pinned? }` (`kind` defaults from the audience). `createdOn` is a date-time. |
| Circle | `GET/PUT /children/{id}/circle` live in `CrisisController` → `CrisisApi.circle()/updateCircle()`. |
| `SitePlaceDto` | `kind` = Excel `type_espace` (`COLLECTIF \| TRANSIT \| INDIVIDUEL \| EXTERIEUR`; EXTERIEUR → dashed outline). `level` ∈ `neutral \| watch \| tension`. + `characteristics?` (expert room sheet), `tip?`. |
| `MapDto.geo.center` / `bounds` | `[lng, lat]` and `[[minLng, minLat], [maxLng, maxLat]]` (MapLibre order). |
| `ZoneCreateDto.radiusM` | Optional in the body, defaults to 80. |
| `PostDto` | `PostSummaryDto` has `replies: number`; `PostDto` repeats the summary fields with **`replyCount: number`** and `replies: ReplyDto[]` (sorted by likes), + `body`, `situation? { trigger, ageBand?, place? }`. |
| `createdOn` (forum, memory) | Date-time. |
| `POST /forum/posts`, `/replies` | Return `PostDto` / `ReplyDto`. |
| `POST /demo/reset` | Returns `HealthDto` (new counts). Needs `X-Persona` (not in the open list of §3.3). `SettingsApi.resetDemo()`. |
| `DELETE /zones/{id}` | 204; 409 for a seeded/auto zone; 404 when unknown. |
| `GET /health` | 503 with `status: "error"` when the database cannot be read. |

## Persona rules (PersonaContext)

- Open routes (no header needed): `/api/health`, `/api/meta`, `/api/personas`, `/api/auth/demo-login`, `/swagger`, and the colleague's `/api/childprofiles`, `/api/incidents`, `/api/supportinstructions`, `/api/observations`, `/api/catalogues/*`, `/api/analytics/*`. Everything else under `/api` needs a known `X-Persona`.
- `AllowedChildIds` = `Personas.ChildIds` (`;`-joined) when set; for a `referent` with an empty list, every child whose `ReferentId` = the persona's `StaffId` (Valérie = `P10`).
- `trainingLevel` = saved setting (`PersonaSettings`), else the persona default.

## Endpoint → frontend service

| Controller | Routes | Service |
|---|---|---|
| `MetaController` | `GET /health`, `GET /meta` | `MetaApi.health()`, `.meta()` |
| `AuthController` | `GET /personas`, `POST /auth/demo-login`, `PUT /me/settings` | `AuthApi.personas()`, `.demoLogin()`; `SettingsApi.update()` |
| `DemoController` | `POST /demo/reset` | `SettingsApi.resetDemo()` |
| `ChildrenController` | `GET /children`, `/children/{id}`, `/brief`, `/day?date=`, `/insights?source=`, `/episodes?…`, `/calendar?month=` | `ChildrenApi.list()`, `.profile()`, `.brief()`, `.day()`, `.insights()`, `.episodes()`, `.calendar()` |
| `GuidanceController` | `GET /children/{id}/guidance`, `GET /guidance/generic`, `POST /children/{id}/observations` | `GuidanceApi.forChild()`, `.generic()`, `.observe()` |
| `FeedbackController` | `GET/POST /children/{id}/feedbacks` | `FeedbackApi.list()`, `.create()` |
| `CrisisController` | `POST /children/{id}/crisis-sessions`, `POST /crisis-sessions/{id}/ack · /escalate · /end · /journal`, `GET/PUT /children/{id}/circle` | `CrisisApi.start()`, `.ack()`, `.escalate()`, `.end()`, `.saveJournal()`, `.circle()`, `.updateCircle()` |
| `MemoryController` | `GET/POST /children/{id}/memory`, `PUT/DELETE /children/{id}/memory/{noteId}` | `MemoryApi.list()`, `.add()`, `.update()`, `.remove()` |
| `MapController` | `GET /children/{id}/map`, `POST /children/{id}/zones`, `DELETE /zones/{id}` | `MapApi.map()`, `.addZone()`, `.deleteZone()` |
| `ForumController` | `GET/POST /forum/posts`, `GET /forum/posts/{id}`, `POST /forum/posts/{id}/replies · /like`, `POST /forum/replies/{id}/like` | `ForumApi.posts()`, `.createPost()`, `.post()`, `.reply()`, `.likePost()`, `.likeReply()` |
| Colleague's controllers | `/childprofiles`, `/incidents`, `/supportinstructions`, `/observations`, `/catalogues/*`, `/analytics/*` | `LegacyApi` (`legacy.api.ts`, `legacy.models.ts` mirrors `DTOs/Dtos.cs`) |

## Fixtures (spec §8.1 rule 3)

`withFixture(call, fixture)` (`core/api/with-fixture.ts`) returns the fixture **only in dev builds** and only when the API answers 501 or 404, or is unreachable (0, 502, 503, 504, or the dev proxy's bodiless 500). Production builds always rethrow.

- `core/api/meta.fixture.ts` is **generated** by `app/frontend/scripts/make-meta-fixture.py` from the Excel workbook + `docs/data/vocab-fr.json` + `Seed/excel/lisezmoi.json` + `Seed/generated/site-plan.json`, mirroring `MetaController` (88 Excel codes + `ROLE` / `TYPE_EVENEMENT`, 9 slots, 13 places, 5 units, `aboutData`).
- `features/welcome/welcome.fixture.ts`: the 3 personas and their sessions. The children come from the Excel `jeunes` and `incidents` sheets: Valérie's 7 referred children (`id_referent = P10`) and Karim's round.

## Display settings (frontend)

`SessionStore` mirrors the settings on the document: `<html data-text="large">`, `<html data-motion="reduced">`, and **`<body data-font="legible">`**. The font attribute must not go on `<html>`: in `tokens.css`, `--font-legible` refers to `--font-sans`, so redefining `--font-sans` on `:root` creates a cycle. Route data `{ theme: 'calm-dark' }` sets `<html data-theme="calm-dark">` (Ça monte, Plan B, Après, Veille).
