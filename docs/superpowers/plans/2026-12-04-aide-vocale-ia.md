# « Je veux de l’aide » — assistant vocal local + push des proches — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Tapping « Je veux de l’aide » opens `/aide`: a local voice assistant (Ollama `qwen2.5:3b`) answers at once while every other persona who can see the child gets a Web Push notification and an in-app banner to call back.

**Architecture:** Backend (ASP.NET Core 8, SQLite/EF Core): new `HelpRequest` + `PushEndpoint` tables, `HelpRequestService` (create, status, incoming, fan-out), `IPushSender` (WebPush/VAPID), `HelpAssistant` (prompt from the persona’s brief + code guard-rails) over `IChatModel` (`OllamaChatModel`, HTTP). Frontend (Angular 17 standalone + signals): `HelpApi`, `PushService`, `/aide` page (Web Speech in/out), Today banner for recipients, `sw.js` push handlers.

**Tech Stack:** .NET 8, EF Core Sqlite 8.0.10, xUnit + `WebApplicationFactory`, NuGet `WebPush` (web-push-libs), Ollama HTTP API `/api/chat`, Angular 17.3, Web Speech API, Push API.

**Spec:** `docs/superpowers/specs/2026-12-04-aide-vocale-ia-design.md`

## Global Constraints

- UI copy in French, app typography (`’` apostrophes, `NNBSP` before `: ; ! ?` as in `*.copy.ts` files).
- Never show the name of who is notified to the requester (« un accompagnateur »); the recipient does see the requester’s name.
- Never say the app or the AI calls emergency services. 15 · 17 · 112 always visible on `/aide` (`EmergencyButtonsComponent`, `DEFAULT_EMERGENCY`).
- Nothing of the conversation is stored or logged (no `ILogger` call with message text).
- Model: `Assistant:Model` = `qwen2.5:3b`, `Assistant:BaseUrl` = `http://localhost:11434`, `Assistant:Enabled` true only in `appsettings.Development.json`; reply ≤ 3 sentences; per-turn timeout 20 s.
- Recipients = personas whose `ResolveChildIdsAsync` contains the child, minus the requester.
- Persona phones (fictional): nadia `06 00 00 00 05`, valerie `06 00 00 00 01`, karim `06 00 00 00 06`.
- VAPID keys never committed: from config `Push:PublicKey`/`Push:PrivateKey`/`Push:Subject`, else generated once into `<db dir>/vapid.json` (the `data/` dir is git-ignored).
- Existing databases must keep working: new tables/column added by an idempotent startup patch, not only `EnsureCreated`.
- Backend tests: `scripts/dotnet.sh` is not needed here, use `~/.dotnet/dotnet test app/backend/CareBridge.sln` (dotnet is not on PATH). Frontend: no test runner; `cd app/frontend && npx ng build` + browser walk.

## Review Focus

- **Existing `data/relais-app.db` without the new tables** → API starts, `/aide` works (schema patch). Test in Task 1.
- **Expired push subscription (404/410)** → request still created, endpoint row deleted, others still notified. Test in Task 3.
- **Danger words with accents/case variants** (« SANG », « blessée », « Il s’est blessé ») → fixed safety reply, model never called. Test in Task 4.
- **Ollama stopped or slow** → scripted reply within the timeout, `mode: 'scripted'`, no 500. Test in Task 4.
- **Requester is a recipient’s only child-mate** (Valérie asks for help on a child only she sees) → `notifiedCount = 0`, honest status. Test in Task 2.

---

### Task 1: Schema — `Persona.Phone`, `HelpRequest`, `PushEndpoint`, startup patch

**Files:**
- Modify: `app/backend/CareBridgeApi/Models/AppEntities.cs` (add `Phone` to `Persona`; add `HelpRequest`, `PushEndpoint`)
- Modify: `app/backend/CareBridgeApi/Data/CareBridgeDbContext.cs` (`DbSet<HelpRequest> HelpRequests`, `DbSet<PushEndpoint> PushEndpoints`; unique index on `PushEndpoint.Endpoint`)
- Create: `app/backend/CareBridgeApi/Data/SchemaPatch.cs`
- Modify: `app/backend/CareBridgeApi/Program.cs:102` (call `SchemaPatch.Apply(db)` after `EnsureCreated`)
- Modify: `app/backend/CareBridgeApi/Controllers/DemoController.cs:31` (call `SchemaPatch.Apply(_db)` after `EnsureCreatedAsync` — harmless, keeps one path)
- Modify: `app/backend/CareBridgeApi/Seed/generated/personas.json` (`"phone"` per persona) + `Data/GeneratedSeeder.cs:76` (`Phone = SeedJson.Str(p, "phone")`)
- Test: `app/backend/CareBridgeApi.Tests/HelpSchemaTests.cs`

**Interfaces:**
- Produces: `Persona.Phone : string?` (`[StringLength(30)]`); `HelpRequest { int Id; string ChildId(20); string PersonaId(40); string Status(10) = "open"; string? SeenByPersonaId(40); DateTime CreatedAt; DateTime? SeenAt; DateTime? ClosedAt }`; `PushEndpoint { int Id; string PersonaId(40); string Endpoint(600); string P256dh(200); string Auth(100); DateTime CreatedAt }`; `static class SchemaPatch { static void Apply(CareBridgeDbContext db) }`.

- [ ] **Step 1: Failing tests** in `HelpSchemaTests : IClassFixture<RelaisFactory>`:
  - `Personas_have_fictional_phones`: `GET /personas` (open route) → karim `phone == "06 00 00 00 06"`, nadia `"06 00 00 00 05"`, valerie `"06 00 00 00 01"` (add `Phone` to the persona DTO the route returns).
  - `Old_database_gets_the_new_tables`: build a DB with `RelaisFactory.On(path, resetOnStart: true, deleteOnDispose: false)`, start it, then on a raw `SqliteConnection` run `DROP TABLE HelpRequests; DROP TABLE PushEndpoints;` (and leave `Personas.Phone`), dispose; start `RelaisFactory.On(path, resetOnStart: false)` → `POST /children/J067/help-requests` as nadia returns 200 (this assertion goes green in Task 2; in this task assert instead that `sqlite_master` lists both tables after restart).
- [ ] **Step 2:** `~/.dotnet/dotnet test app/backend/CareBridge.sln --filter HelpSchemaTests` → FAIL (no `Phone`, no tables).
- [ ] **Step 3:** Entities, DbSets, seed. `SchemaPatch.Apply` runs `CREATE TABLE IF NOT EXISTS` for both tables (columns matching EF’s SQLite DDL for the entities: run `EnsureCreated` on a fresh DB once and copy the DDL from `sqlite_master`), `CREATE UNIQUE INDEX IF NOT EXISTS`, and adds `Personas.Phone` via `ALTER TABLE … ADD COLUMN` only when `pragma_table_info('Personas')` lacks it; then fills missing phones from the three constants above.
- [ ] **Step 4:** same test command → PASS; then full suite `~/.dotnet/dotnet test app/backend/CareBridge.sln` → all green (65 + new).
- [ ] **Step 5: Commit** `backend: tables HelpRequests et PushEndpoints, téléphone fictif des personas, patch de schéma idempotent`

### Task 2: Help requests API + recipients

**Files:**
- Create: `app/backend/CareBridgeApi/Services/HelpRequestService.cs` (`IHelpRequestService`)
- Create: `app/backend/CareBridgeApi/Controllers/HelpController.cs` (`[Route("api")]`, inherits `RelaisControllerBase`)
- Modify: `app/backend/CareBridgeApi/DTOs/Contracts.cs` (DTOs below)
- Modify: `app/backend/CareBridgeApi/Program.cs` (DI)
- Test: `app/backend/CareBridgeApi.Tests/HelpRequestTests.cs`, `app/backend/CareBridgeApi.Tests/HelpFactory.cs`

**Interfaces:**
- Consumes: Task 1 entities; `IPushSender` from Task 3 (define the interface in this task so Task 3 only implements it): `interface IPushSender { Task<PushResult> SendAsync(PushEndpoint endpoint, string payloadJson, CancellationToken ct); }`, `enum PushResult { Sent, Gone, Failed }`.
- Produces DTOs: `HelpRequestCreatedDto { int Id; string Status; int NotifiedCount; string Greeting; string? DirectCallPhone }` (`DirectCallPhone` = `whoToCall[0].Phone` of the requester’s brief, may be null); `HelpRequestDto { int Id; string Status; DateTime CreatedAt; DateTime? SeenAt }`; `IncomingHelpDto { int Id; string ChildId; string ChildFirstName; string RequesterName; string RequesterRole; string? RequesterPhone; string Status; DateTime CreatedAt }`.
- Produces routes: `POST /children/{id}/help-requests`, `GET /help-requests/{id}`, `POST /help-requests/{id}/seen`, `POST /help-requests/{id}/close`, `GET /help-requests/incoming`. 403 via `ForbidChild`; `seen` only by a recipient (403 otherwise), first `seen` wins (later `seen` returns 200 with the same `SeenAt`); `close` only by the requester; 409 on `seen`/`close` of a closed request. `Greeting` comes from `IHelpAssistant.Greeting(int notifiedCount)` (Task 4) — in this task return the fixed text from the copy below and let Task 4 move it.
- Push payload (JSON): `{ "title": "<Prénom> demande de l’aide", "body": "Pour <Enfant> · touchez pour rappeler", "url": "/aujourdhui?aide=<id>", "tag": "aide-<id>" }`.
- `HelpFactory : RelaisFactory` replaces `IPushSender` with `FakePushSender { List<(string PersonaId, string Payload)> Sent; Func<PushEndpoint, PushResult> Next }` and `IChatModel` with `FakeChatModel` (Task 4) via `ConfigureTestServices`.

- [ ] **Step 1: Failing tests** (`HelpRequestTests : IClassFixture<HelpFactory>`):
  - `Nadia_request_notifies_karim_and_valerie_not_nadia`: seed push endpoints for karim and valerie by `POST /push/subscriptions` (Task 3 route — until then insert rows through the factory’s `DbContext`), create as nadia on J067 → `notifiedCount == 2`, fake sent to `{karim, valerie}`, payload title `"Nadia demande de l’aide"`, `url` contains `aide=<id>`.
  - `Incoming_lists_it_for_valerie_with_requester_phone`: valerie `GET /help-requests/incoming` → item with `requesterName "Nadia"`, `requesterPhone "06 00 00 00 05"`, `childFirstName "Axel"`; nadia’s own incoming does not list it.
  - `First_seen_wins_and_requester_sees_it`: karim `seen` → 200; valerie `seen` → 200, `seenAt` unchanged; nadia `GET /help-requests/{id}` → `status "seen"`. Nadia `seen` → 403.
  - `Close_only_by_requester`: valerie `close` → 403; nadia `close` → 200 `status "closed"`; second `close` → 409; closed request absent from incoming.
  - `No_recipient_means_zero`: valerie creates on a child only she sees (pick from her `GET /children` list one not in karim’s/nadia’s lists) → `notifiedCount == 0`.
  - `Forbidden_child`: karim creates on a child he can’t see → 403.
- [ ] **Step 2:** `--filter HelpRequestTests` → FAIL.
- [ ] **Step 3:** Implement. Recipients: load all personas, `ResolveChildIdsAsync` each, keep those containing the child, minus requester; `NotifiedCount` = number of recipients (not of endpoints: a recipient without push still gets the banner). Fan-out sends to every endpoint of every recipient; `PushResult.Gone` deletes the row; exceptions inside the sender never fail the request. Times from `IClock`.
- [ ] **Step 4:** filter → PASS; full suite → green.
- [ ] **Step 5: Commit** `backend: demandes d’aide (création, vu, fermeture, entrantes) et envoi aux proches qui voient l’enfant`

### Task 3: Web Push — VAPID, subscriptions, sender

**Files:**
- Modify: `app/backend/CareBridgeApi/CareBridgeApi.csproj` (`<PackageReference Include="WebPush" Version="1.0.12" />`)
- Create: `app/backend/CareBridgeApi/Services/PushService.cs` (`VapidKeys` loader, `WebPushSender : IPushSender`)
- Create: `app/backend/CareBridgeApi/Controllers/PushController.cs`
- Test: `app/backend/CareBridgeApi.Tests/PushTests.cs`

**Interfaces:**
- Produces routes: `GET /push/public-key` → `{ publicKey }`; `POST /push/subscriptions` body `{ endpoint, keys: { p256dh, auth } }` → 204, upsert by `Endpoint` (re-assigns `PersonaId` to the current persona: one browser = one persona at a time); `POST /push/subscriptions/remove` body `{ endpoint }` → 204.
- `VapidKeys.Load(IConfiguration, string dbDirectory) : (string Subject, string PublicKey, string PrivateKey)` — config first; else read/create `vapid.json` via `WebPush.VapidHelper.GenerateVapidKeys()`; subject default `mailto:demo@relais.invalid`.
- `WebPushSender.SendAsync`: `WebPushClient.SendNotificationAsync(new WebPush.PushSubscription(e.Endpoint, e.P256dh, e.Auth), payload, vapid)`; `WebPushException` with 404/410 → `Gone`, other → `Failed`.

- [ ] **Step 1: Failing tests:** `Public_key_is_stable` (two calls equal, non-empty); `Subscribe_is_upsert_and_moves_persona` (nadia subscribes endpoint E, valerie subscribes E → one row, persona valerie); `Remove_deletes`; `Gone_endpoint_is_cleaned_and_others_still_sent` (FakePushSender returns `Gone` for E1, `Sent` for E2 → after a help request, E1 row gone, E2 kept, request 200).
- [ ] **Step 2:** filter `PushTests` → FAIL.
- [ ] **Step 3:** Implement; register `WebPushSender` as singleton `IPushSender`; keys loaded once at startup.
- [ ] **Step 4:** filter → PASS; full suite → green.
- [ ] **Step 5: Commit** `backend: notifications Web Push (VAPID, abonnements, nettoyage des abonnements expirés)`

### Task 4: Assistant — Ollama client, prompt, guard-rails, messages route, warm-up

**Files:**
- Create: `app/backend/CareBridgeApi/Services/HelpAssistant.cs` (`IHelpAssistant`, `HelpAssistant`, `HelpGuards`, `IChatModel`, `OllamaChatModel`, `AssistantWarmup : BackgroundService`)
- Modify: `HelpController.cs` (`POST /help-requests/{id}/messages`), `HelpRequestService.cs` (greeting from assistant), `Program.cs` (DI, `AddHttpClient<OllamaChatModel>`, hosted service when enabled), `appsettings.json` (`"Assistant": { "Enabled": false, "BaseUrl": "http://localhost:11434", "Model": "qwen2.5:3b", "TimeoutSeconds": 20 }`), `appsettings.Development.json` (`"Assistant": { "Enabled": true }`)
- Test: `app/backend/CareBridgeApi.Tests/HelpAssistantTests.cs`

**Interfaces:**
- `interface IChatModel { Task<string?> ChatAsync(string system, IReadOnlyList<ChatTurn> turns, CancellationToken ct); }`, `record ChatTurn(string Role, string Text)` (`Role` = `user` | `assistant`). `OllamaChatModel` posts `{ model, stream:false, keep_alive:"30m", options:{ num_predict:200 }, messages:[{role:"system",content},…] }` to `{BaseUrl}/api/chat`, returns `message.content` or null on any error.
- `interface IHelpAssistant { string Greeting(int notifiedCount); Task<AssistantReplyDto> ReplyAsync(string childId, IReadOnlyList<ChatTurn> turns, CancellationToken ct); }`; `AssistantReplyDto { string Reply; string Mode }` (`ai` | `scripted` | `safety`).
- Route body: `{ messages: [{ role, text }] }` (≤ 30 turns, each ≤ 1000 chars, last must be `user` → else 400); 403 unless caller is the requester; 409 if closed.
- `static class HelpGuards`: `bool IsDanger(string text)` (lower-case, accents stripped, word-stem match on: `sang, saign, bless, frapp, coup, respir, etouff, tomb, couteau, se fait mal, s est fait mal, inconscien, convuls, brul, avale, noy`); `IReadOnlyList<string> ActiveAvoidStems(string avoidText)` = stems from `{isol, enferm, cri, pun, forc, oblig, repren, attach, conten}` present in the child’s `avoid` brief item; `bool Violates(string reply, IReadOnlyList<string> stems)`; `string FirstSentences(string text, int n = 3)`.
- Copy (French, exact):
  - Greeting (n>0): `Je suis l’assistant de Relais, une intelligence artificielle. Un accompagnateur est prévenu et va vous rappeler. Que se passe-t-il ?`
  - Greeting (n=0): `Je suis l’assistant de Relais, une intelligence artificielle. Je n’ai pu prévenir personne : utilisez le bouton d’appel ou les numéros d’urgence. Que se passe-t-il ?`
  - Safety: `Si quelqu’un est blessé ou en danger, appelez le 15, le 17 ou le 112 : les numéros sont en bas de l’écran. Restez près de lui et parlez-lui calmement. Un accompagnateur est prévenu.`
  - Scripted: `<sayThis or "Parlez-lui calmement, avec des phrases courtes."> <first sentence of the "helps" item, if any> Je reste avec vous en attendant l’accompagnateur.`
- System prompt (French): role, « tu fais patienter et tu guides en attendant un accompagnateur humain », brief items of the **requester’s** `IBriefService.GetBriefAsync` (title: text), `À lui dire`, `Vigilance`, then rules (vouvoiement, ≤ 3 phrases courtes, pas de diagnostic, ne décide pas à la place de l’adulte, dire « je suis une IA » si on demande, danger → 15/17/112 à l’écran, ne jamais dire qu’on appelle les secours, ne jamais proposer ce qui est dans « À éviter »).

- [ ] **Step 1: Failing tests** (`HelpFactory`, `FakeChatModel { Func<string,string?> Answer; int Calls; string? LastSystem }`):
  - `Danger_word_gives_safety_without_calling_model` — messages `[{user:"Il s’est BLESSÉ au bras"}]` → `mode "safety"`, reply == Safety copy, `Calls == 0`; same for `"Il saigne"`.
  - `Avoid_violation_is_replaced` — model answers `"Isolez-le dans un coin."` → `mode "scripted"`.
  - `Model_down_gives_scripted` — model returns null → `mode "scripted"`, 200.
  - `Long_reply_is_cut_to_three_sentences` — model returns 5 sentences → reply has 3.
  - `Karim_prompt_has_only_his_brief` — karim’s request: `LastSystem` contains « Les premiers signes » text from his brief and not the « Ce qui le met en difficulté » item (parent-only).
  - `Only_requester_can_talk` — valerie posts messages on nadia’s request → 403; last role `assistant` → 400.
  - `Greeting_depends_on_notified` — create returns Greeting (n>0) copy for nadia on J067.
- [ ] **Step 2:** filter `HelpAssistantTests` → FAIL.
- [ ] **Step 3:** Implement. `Enabled=false` → never call the model (scripted). Timeout via `CancellationTokenSource(TimeSpan.FromSeconds(TimeoutSeconds))` linked to the request token. `AssistantWarmup` sends one tiny chat at startup, swallowing errors. No logging of message text.
- [ ] **Step 4:** filter → PASS; full suite → green. Manual: with Ollama running, `curl` the messages route as nadia with « Axel crie et tape dans les murs » → `mode "ai"`, ≤ 3 sentences, < 5 s after warm-up.
- [ ] **Step 5: Commit** `backend: assistant d’aide local (Ollama qwen2.5:3b) avec garde-fous danger, « À éviter », longueur et repli scripté`

### Task 5: Frontend — `/aide` (voice conversation) and the Today button

**Files:**
- Modify: `app/frontend/src/app/core/api/models.ts` (DTOs of Tasks 2–4)
- Create: `app/frontend/src/app/core/api/help.api.ts` (`HelpApi`: `create`, `get`, `seen`, `close`, `incoming`, `talk`)
- Create: `app/frontend/src/app/core/voice-input.service.ts` (`VoiceInputService`: `supported: boolean`, `listening: Signal<boolean>`, `listenOnce(): Promise<string | null>`, `stop()`; `SpeechRecognition ?? webkitSpeechRecognition`, `lang 'fr-FR'`, `interimResults false`)
- Create: `app/frontend/src/app/features/help/help.page.ts`, `help.copy.ts`
- Modify: `app/frontend/src/app/app.routes.ts` (`path: 'aide'`, `title: 'Aide'`, `data: calmDark`, inside the session-guarded children)
- Modify: `app/frontend/src/app/features/today/today.page.html` (the `helpContact()` `<a tel:>` branch becomes `<a routerLink="/aide">` with the same look; loading branch unchanged; the no-contact branch also links to `/aide`), `today.page.ts` (drop `tel`/`callOpen` usages that become dead), `today.copy.ts` (`helpAria: 'Je veux de l’aide : parler à l’assistant et prévenir un accompagnateur'`).

**Interfaces:**
- Consumes: `SpeechService.speak(text, id)` / `stop()`; `EmergencyButtonsComponent [numbers]`, `DEFAULT_EMERGENCY`, `telHref` from `features/rising/call-sheet.component`; `SessionStore.selectedChild`.
- `HelpPage` state: `request = signal<HelpRequestCreatedDto | null>`, `status = signal<'creating'|'open'|'seen'|'closed'|'offline'>`, `turns = signal<{ role: 'user'|'assistant'; text: string; mode?: string }[]>`, `thinking = signal(false)`.

- [ ] **Step 1: Baseline** — `/aide` at 390 px → redirect/404 (route absent). Expected: no help page.
- [ ] **Step 2:** models + `HelpApi` + `VoiceInputService`.
- [ ] **Step 3:** `HelpPage`: on init `create(childId)`; success → push greeting turn, `speak(greeting)`; poll `get(id)` every 5 s (stop on destroy/closed); error → `status 'offline'` with copy « L’assistant n’est pas joignable. Appelez un accompagnateur ou les urgences. ». Layout top→bottom: status line (« Un accompagnateur est prévenu » / « Un accompagnateur a vu votre demande, il vous rappelle » / « Aucun accompagnateur n’a pu être prévenu »), bubbles (`aria-live="polite"`), « L’assistant réfléchit… » while `thinking`, big « Parler » button (hidden when `!voice.supported`; stops speech then `listenOnce`), text field + « Envoyer », label (« Assistant IA · ne remplace pas un professionnel » or, when last mode is `scripted`/`safety`, « Assistant Relais · réponses préparées »), « Appeler un accompagnateur maintenant » (`tel:` of `directCallPhone`, hidden when null), `app-emergency-buttons`, « Terminer » (→ `close`, back to `/aujourdhui`). Each reply is spoken.
- [ ] **Step 4:** `npx ng build` → « Application bundle generation complete ».
- [ ] **Step 5: Browser (dev server, Ollama running)** 390 px as nadia: tap « Je veux de l’aide » → `/aide`, greeting shown; type « Axel crie et tape dans les murs » → reply ≤ 3 sentences, `mode ai`; type « Il saigne » → Safety copy; 15/17/112 visible; « Terminer » → `/aujourdhui`. Stop Ollama → reply still arrives, label « réponses préparées ». 0 console errors.
- [ ] **Step 6: Commit** `frontend: écran /aide — assistant vocal, statut de la demande, urgences toujours visibles`

### Task 6: Frontend — recipient side (banner, notifications opt-in, service worker)

**Files:**
- Create: `app/frontend/src/app/core/push.service.ts` (`PushService`: `supported`, `permission: Signal<NotificationPermission | 'unsupported'>`, `enable(): Promise<boolean>` (permission on gesture → `navigator.serviceWorker.ready` → `pushManager.subscribe({ userVisibleOnly: true, applicationServerKey })` → `POST /push/subscriptions`), `disable()`; re-posts the existing subscription when the persona changes)
- Create: `app/frontend/src/app/features/today/help-banner.component.ts` (polls `incoming` every 15 s; per item: « <Prénom> demande de l’aide pour <Enfant> · il y a N min », « Rappeler » `tel:` requesterPhone, « Je rappelle » → `seen`; highlights the item whose id = `?aide=`)
- Modify: `today.page.html` (banner first, all widths; opt-in card « Recevoir les demandes d’aide » + « Activer » while `permission === 'default'` and supported)
- Modify: settings page (find the « L’application » section in `features/settings/`) — toggle « Recevoir les demandes d’aide »
- Modify: `app/frontend/src/sw.js` (`push` → `showNotification(title, { body, tag, data: { url }, icon: '/assets/icons/icon-192.png' })`; `notificationclick` → focus an open client and navigate, else `clients.openWindow(url)`); bump `VERSION` to `relais-shell-v2`
- Modify: `app/frontend/src/app/core/session.store.ts` or the persona-switch code path — call `PushService.disable()`-then-re-subscribe semantics: on persona change, re-`POST` the current subscription (server upsert moves it)

- [ ] **Step 1:** implement `PushService`, banner, opt-in, SW handlers.
- [ ] **Step 2:** `npx ng build` → complete.
- [ ] **Step 3: Production-build check (SW is production-only):** `npx ng build`, then run the API with the build as web root: `ASPNETCORE_WEBROOT=$PWD/app/frontend/dist/carebridge-frontend/browser ConnectionStrings__DefaultConnection="Data Source=$PWD/data/relais-app.db" ASPNETCORE_ENVIRONMENT=Development ~/.dotnet/dotnet run --project app/backend/CareBridgeApi --urls http://localhost:5102`. Two isolated browser contexts at http://localhost:5102: A as valerie → « Activer » → permission granted (DevTools: grant `notifications`); B as nadia → « Je veux de l’aide ». Expected: A receives a system notification « Nadia demande de l’aide »; clicking it opens `/aujourdhui?aide=<id>` with the banner; « Je rappelle » → B’s status line changes within 5 s.
- [ ] **Step 4:** permission denied path: banner still appears in A within 15 s.
- [ ] **Step 5: Commit** `frontend: notifications push et bandeau « demande de l’aide » pour les proches`

### Task 7: Docs

**Files:** `docs/STATUS.md` (how to run Ollama + model, `Assistant:*`, push demo with two browsers, production stays scripted), `app/frontend/README.md` if it lists routes.

- [ ] **Step 1:** write the section; **Step 2:** commit `docs: STATUS — aide vocale locale et notifications push`.
