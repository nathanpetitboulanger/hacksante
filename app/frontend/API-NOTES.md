# Front-end API notes (T0-B)

`src/app/core/api/models.ts` mirrors SPEC §3.4 literally. Where the spec is vague, the choices below were made; `DTOs/Contracts.cs` (T0-A) should use the same shapes, or the orchestrator reconciles them.

## Conventions

- JSON camelCase. Dates `YYYY-MM-DD`, times `HH:mm`, date-times `YYYY-MM-DDTHH:mm:ss` (naive local time, as the backend's DemoClock).
- **Rates are fractions 0..1** (`calmedRate`, `familyInformedRate`, `StrategyStatDto.rate/globalRate`, `ActionEvidenceDto.globalRate`).
- **Ids:** children `string` (`J067`), personas `string` (`nadia`, `karim`, `valerie`), places `string` (`L04`), Excel life events `string` (`id_evenement`). Database ids are `number`: episodes, contacts, memory notes, crisis sessions, zones, posts, replies, feedbacks.
- `Code = { code, label, icon? }`: `label` is already in the caller's vocabulary. The UI re-resolves labels live from `/meta` through `VocabService`, so the "Simple / Professionnel" chip changes labels without a refetch.
- Errors: RFC 7807 `ProblemDetails` (type in `models.ts`).

## Shapes chosen where §3.4 is vague

| DTO / field | Choice |
|---|---|
| `MetaDto.codes` | `Record<CodeFamily, CodeFullDto[]>` with the 9 Excel families (`DECLENCHEUR`, `SIGNE_PRECURSEUR`, `DESESCALADE`, `CONTENANCE`, `TYPE_VIOLENCE`, `EVOLUTION`, `GRAVITE`, `INTERVENTION_EXTERIEURE`, `DECISION_CADRE`). |
| `CodeFullDto` | Literal to the spec. **Candidates to add** (present in `vocab-fr.json`, useful to features): `short` (short sign label for chips), `tags` (guidance context tags), `planB` (containment step flag). Not added, to keep the contract literal. |
| `PlaceDto` (not defined) | `{ id, label (Excel libelle), simple, icon, spaceType (type_espace), characteristics (caracteristiques) }`. The map room sheet reads `characteristics` from here, because `SitePlaceDto` has no such field. |
| `UnitDto` (not defined) | `{ id, name, type, ageMin, ageMax, capacity, rhythm, particularities }` (Excel `unites`). |
| `MetaDto.forumTopics` | `ForumTopicDto[] { id, label, icon }` (as `vocab-fr.json` FORUM_TOPICS). |
| `ChildSummaryDto.sex` | `'G' \| 'F'` (Excel `sexe`). |
| `ChildProfileDto` ("§5.4 mapping") | Spec fields + identity: `age, sex, birthYear, avatarSeed, unitId, unitName, careMode, presenceDays[], boardingNights[], homeSector, travelMinutes?, schooling, schoolLevel?, admissionDate?`. Audience-filtered optional fields (absent for transport): `diagnoses[]`, `diagnosticHypotheses[]`, `functionalDiagnosis`, `familyContext`, `aseStatus`, `documentedHistory[]`, `medication: boolean`, `externalCare`. |
| `ChildProfileDto.documents` | `{ stayContractStart, stayContractEnd?, stayContractObjectives[], imageRights: 'signed' \| 'refused' \| 'pending', imageRightsOn?, crisisPlanUpdatedOn? }`. |
| `ChildProfileDto.inTheirWords` | `string[]` (as spec); `BriefDto.inTheirWords` is a single `string`. |
| `BriefItemDto.key` | `'trigger' \| 'signs' \| 'helps' \| 'avoid' \| 'now'` (the 5 items of §4.5 in order). |
| `BriefItemDto.evidence` | `string[]`: the lines shown by "Pourquoi ?" (counts, dates, sources). |
| `LifeEventDto` (not defined) | `{ id, date, scope, type: Code, tone, outcome?, description? }` (Excel `evenements`). |
| `InsightsDto.byPlace/bySign/byType` | `CountedCode = Code & { count }`. |
| `InsightsKpisDto.medianMinutes*` | `number \| null` (null when no episode of that kind). |
| `HeatmapCellDto.weekday` | `1` = lundi … `5` = vendredi. |
| `EpisodeDto.pro` | `Record<string, string \| number \| boolean \| null>` (remaining Excel columns, English keys). |
| `EpisodeDto.gravity` | `number` 0..3 (Excel `gravite`). |
| `GuidanceQuery.signs` | sent as one comma-joined query param `signs=PRE_A,PRE_B`. |
| Observation body | Named **`GuidanceObservationDto`** (`ObservationCreateDto` already exists in the colleague's legacy DTOs). |
| `FeedbackDto` (not defined) | `FeedbackCreateDto` + `{ id, childId, authorName, createdAt }`. |
| `FeedbackCreateDto.mood` | `1..5` where 1 = "Très bien", 5 = "Très difficile" (matches G7: incident days are mood 4–5). |
| Memory create body | `MemoryNoteCreateDto { text, kind, pinned? }`. Pinning an existing note is not in the contract (P1: add `PATCH /children/{id}/memory/{noteId}` if needed). |
| Memory delete route | `DELETE /children/{id}/memory/{noteId}` (the spec lists DELETE on `/children/{id}/memory` without an id). |
| Circle | `GET/PUT /children/{id}/circle` live in `ChildrenApi.circle()/updateCircle()`. |
| `CrisisSessionDto.severity` | `'benign' \| 'severe'` (same values as `simulate`). |
| `TranscriptLineDto.at` | `number`, seconds since the start of the recording. |
| `EpisodeDraftDto.outcome` / `typeCode` | Excel codes (`DESESCALADE_REUSSIE`, `VIO_VERBALE`…). |
| `SitePlaceDto.kind` | `'indoor' \| 'outdoor'` (outdoor = L04, L10, L13, dashed outline). `level` adds `'neutral'` (0 episode). `tip?: string`. |
| `MapDto.geo.center` / `bounds` | `[lng, lat]` and `[[lngSW, latSW], [lngNE, latNE]]` (MapLibre order). |
| `PostDto` | `Omit<PostSummaryDto, 'replies'> & { body, situation?, replies: ReplyDto[] }`: the summary's `replies` is a **count**, the detail's `replies` is the **list**. C# needs two classes. |
| `PostCreateDto` / `ReplyCreateDto` responses | `PostDto` / `ReplyDto`. |
| `/demo/reset` | `SettingsApi.resetDemo()`. |
| `/personas` | `AuthApi.personas()`; `/health` and `/meta` in `MetaApi`. |

## One API service per feature (`src/app/core/api/`)

`meta.api.ts` (health, meta) · `auth.api.ts` (personas, demo-login) · `settings.api.ts` (me/settings, demo/reset) · `children.api.ts` (list, profile, brief, day, insights, episodes, calendar, circle) · `guidance.api.ts` (child, generic, observations) · `feedback.api.ts` · `crisis.api.ts` (start, ack, escalate, end, journal) · `memory.api.ts` · `map.api.ts` (map, zones) · `forum.api.ts` · `legacy.api.ts` (the colleague's CRUD routes, unchanged).

## Fixtures (SPEC §8.1 rule 3)

`withFixture(call, fixture)` (`core/api/with-fixture.ts`) returns the fixture **only in dev builds** and only when the API answers 501 or 404, or is unreachable (0, 502, 503, 504, or the dev proxy's bodiless 500). Production builds always rethrow.

- `core/api/meta.fixture.ts` is **generated from the Excel workbook** + `docs/data/vocab-fr.json` by `scripts/make-meta-fixture.py` (all 88 codes, 9 slots with Excel hours, 13 places, 5 units).
- `features/welcome/welcome.fixture.ts`: the 3 personas and their sessions. The children (ids, names, sex, ages, units, last episodes) come from the Excel `jeunes` and `incidents` sheets: Valérie's 7 referred children (`id_referent = P10`) and Karim's round (G1).

## Display settings

`SessionStore` mirrors the settings on the document: `<html data-text="large">`, `<html data-motion="reduced">`, and **`<body data-font="legible">`**. The font attribute must not go on `<html>`: in `tokens.css`, `--font-legible` refers to `--font-sans`, so redefining `--font-sans` on `:root` creates a cycle. Route data `{ theme: 'calm-dark' }` sets `<html data-theme="calm-dark">` (Ça monte, Plan B, Après, Veille).
