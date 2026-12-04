# API contract notes (T0-A)

Choices made in `app/backend/CareBridgeApi/DTOs/Contracts.cs` where spec §3.4 is vague. The C# file is the source of truth; `core/api/models.ts` mirrors it.

## Serialisation

- Properties are camelCase. **Null values are omitted** (`WhenWritingNull`), so TS optional fields (`x?: T`) are `undefined`, never `null`.
- Dictionary keys are sent as-is: `bySlot` keys `"S1"…"S9"`, `codes` keys are families (`"DECLENCHEUR"`…), `pro` keys are the French Excel column names.
- `DateOnly` → `"2026-06-30"`. `DateTime` → `"2026-06-30T18:30:00"` (naive Europe/Paris time, no `Z`). Times of day (slots, episode time) are strings `"HH:mm"`.
- Rates (`calmedRate`, `rate`, `globalRate`, `familyInformedRate`) are **0..1** doubles; the UI formats them.
- String "enums" are plain strings with the values listed in the spec (comments in `Contracts.cs`).
- Errors are RFC 7807 ProblemDetails with French `title` / `detail`. 401 = missing/unknown `X-Persona`; 403 = the persona may not see that child; 501 = endpoint not implemented yet (`title: "Pas encore disponible"`).

## Shapes chosen

| Spec | Contract |
|---|---|
| `Code` | `CodeDto { code, label, icon? }`. Intersections: `CodeCountDto` (`Code & { count, inFile? }`) for `byPlace/byTrigger/bySign/byType` (`inFile` set for triggers and signs only), `TriedCodeDto` (`Code & { helped }`), `ToneCodeDto` (`Code & { tone }`). |
| `MetaDto.codes` | `Record<family, CodeFullDto[]>` with the 9 Excel families **plus** `TYPE_EVENEMENT` and `ROLE` from `vocab-fr.json` (labels for events and staff roles). Places and slots are in `places` / `slots`, not in `codes`. |
| `CodeFullDto` | Spec fields + optional `short`, `tags`, `topic`, `planB` from `vocab-fr.json`. |
| `MetaDto` | + `aboutData: string[]` (LISEZMOI lines, for "À propos des données", task F2). |
| `forumTopics` | `ForumTopicDto { id, label, icon? }` (as in `vocab-fr.json`). |
| `SlotDto.start/end` | The most frequent hours across units (each unit has its own timetable; per-child hours are in `DayDto.slots`). |
| `PlaceDto` | `{ id, label, simple, icon?, spaceType?, characteristics?, outdoor }`. |
| `UnitDto` | `{ id, name, type?, ageMin?, ageMax? }`. |
| `ChildProfileDto` | Spec fields + identity/schooling fields from §5.4 (`careMode`, `schooling` as `Code`, `presenceDays`, `boardingNights`, `homeSector`, `travelMinutes`, `admissionDate`, …). Restricted fields (never sent to `transport`): `diagnoses`, `diagnosticHypotheses`, `familyContext`, `siblings`, `aseStatus`, `documentedHistory`, `medication`, `externalCare`, `functionalNotes`. `documents = { stayContractStart, stayContractEnd, imageRights, crisisPlanUpdatedOn }`. |
| `BriefItem.evidence` | A plain French string ("Pourquoi ?" text with counts and dates). `key` ∈ `triggers | signs | helps | avoid | now`. |
| `LifeEventDto` | `{ id, date, scope, type: Code, outcome?, description?, tone }`. |
| `EpisodeDto.id` | Integer `IncidentId`; `code` = Excel `id_incident`. `pro` = `Record<excelColumn, string>` (expert only). |
| `ActionDto` | + optional `label` (code label in the caller's vocabulary, for the list view). `evidence.globalRate` is null when n < 5. |
| `GET /guidance` `signs` | Comma-separated codes (`signs=PRE_A,PRE_B`); `;` also accepted. `level` clamped to 1..3. |
| `POST /children/{id}/observations` body | `ObservationCreateRequest`. |
| `FeedbackDto` | Same fields as `FeedbackCreateDto` + `id, childId, authorName?, createdAt`. |
| `TranscriptLineDto.at` | Seconds since the start of the recording. |
| `CrisisAckDto`, `CrisisEscalationDto` | `{ acknowledgedAt }`, `{ calling: ContactDto, reason }`. |
| Memory | `GET/POST /children/{id}/memory`, `PUT /children/{id}/memory/{noteId}` (`{ text?, pinned? }`, for pin/unpin), `DELETE /children/{id}/memory/{noteId}`. `POST` body `{ text, kind?, pinned }`. `createdOn` is a `DateTime`. |
| Circle | `GET/PUT /children/{id}/circle` live in `CrisisController` (owner B4). |
| `PostDto` | `PostSummaryDto` has `replies: number`; `PostDto` needs `replies: ReplyDto[]`, so `PostDto` repeats the summary fields with **`replyCount: number`** and `replies: ReplyDto[]` (no inheritance). |
| `createdOn` (forum, memory) | `DateTime`. |
| `POST /demo/reset` | Returns `HealthDto` (new counts). Needs `X-Persona` (not in the open list of §3.3). |
| `DELETE /zones/{id}` | 204; 409 for a seeded/auto zone; 404 when unknown. |
| `GET /health` | 503 with `status: "error"` when the database cannot be read. |

## Persona rules (PersonaContext)

- Open routes (no header needed): `/api/health`, `/api/meta`, `/api/personas`, `/api/auth/demo-login`, `/swagger`, and the colleague's `/api/childprofiles`, `/api/incidents`, `/api/supportinstructions`, `/api/observations`, `/api/catalogues/*`, `/api/analytics/*`. Everything else under `/api` needs a known `X-Persona`.
- `AllowedChildIds` = `Personas.ChildIds` (`;`-joined) when set; for a `referent` with an empty list, every child whose `ReferentId` = the persona's `StaffId` (Valérie = `P10`).
- `trainingLevel` = saved setting (`PersonaSettings`), else the persona default.
