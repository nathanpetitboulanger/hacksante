# Chatbot interne (bouton 💬) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A floating 💬 button on every app screen (except `/bienvenue`, `/aide`) opens a panel to chat with the local assistant by text or voice about the selected child or the app.

**Architecture:** Backend reuses `IChatModel` (Ollama) and `HelpGuards` from the help plan (Task 4) behind a new `ChatAssistant` and `POST /children/{id}/chat`. Frontend adds a shell-level `ChatLauncherComponent` with a `ui-sheet` panel, reusing `VoiceInputService` (help plan Task 5) and `SpeechService`.

**Tech Stack:** ASP.NET Core 8, xUnit, Angular 17.3, Web Speech API, Ollama `qwen2.5:3b`.

**Spec:** `docs/superpowers/specs/2026-12-04-chatbot-interne-design.md`
**Prerequisite:** plan `docs/superpowers/plans/2026-12-04-aide-vocale-ia.md` Tasks 4 and 5 complete.

## Global Constraints

- Danger reply (exact): `Si quelqu’un est en danger, appuyez sur « Je veux de l’aide » ou appelez le 15, le 17 ou le 112.`
- Unavailable reply (exact): `Je ne peux pas répondre pour l’instant. Réessayez dans un moment.`
- Label (exact): `Assistant IA · peut se tromper`. Field placeholder: `Écrire un message…`.
- Replies cut to 4 sentences; 20 s timeout; `Assistant:Enabled=false` → unavailable reply with `mode 'scripted'`.
- Context = brief of the selected child as the current persona sees it. Nothing stored or logged.
- Hidden on `/bienvenue` and `/aide`. On phones, above the bottom bar; never covers the bottom bar or the « Ça monte » button.
- Backend tests: `~/.dotnet/dotnet test app/backend/CareBridge.sln`; frontend: `cd app/frontend && npx ng build` + browser walk.

## Review Focus

- Persona or child switch while the panel is open → conversation cleared, next message uses the new context.
- Voice unsupported (Firefox, some iPhones) → 🎤 hidden, typing still works.
- Ollama stopped → unavailable reply, no 500, no console error.
- Very long message (> 1000 chars) → 400 handled with a French inline error, not a crash.
- Panel open on « Ça monte » (calm-dark screens) → readable contrast, does not hide the emergency actions.

---

### Task 1: Backend — `ChatAssistant` and `POST /children/{id}/chat`

**Files:**
- Create: `app/backend/CareBridgeApi/Services/ChatAssistant.cs` (`IChatAssistant`)
- Create: `app/backend/CareBridgeApi/Controllers/ChatController.cs`
- Modify: `Program.cs` (DI), `DTOs/Contracts.cs` (reuse `AssistantReplyDto`; request DTO `ChatRequestDto { List<ChatMessageDto> Messages }` — reuse the help plan’s message DTO if one exists)
- Test: `app/backend/CareBridgeApi.Tests/ChatAssistantTests.cs` (use `HelpFactory` + `FakeChatModel`)

**Interfaces:**
- Consumes: `IChatModel`, `ChatTurn`, `HelpGuards.IsDanger/ActiveAvoidStems/Violates/FirstSentences`, `IBriefService`, `AssistantReplyDto` (help plan Task 4).
- Produces: `interface IChatAssistant { Task<AssistantReplyDto> ReplyAsync(string childId, IReadOnlyList<ChatTurn> turns, CancellationToken ct); }`; route `POST /children/{id}/chat` (validation as in spec → 400 with French ProblemDetails; `ForbidChild` → 403).
- System prompt (French): assistant de Relais pour poser des questions sur l’enfant et l’app; résumé de l’enfant (vue de la persona); onglets: Aujourd’hui, Carte, Ça monte, Entraide, Suivi, Vidéos, Veille, Réglages (one short line each); rules: vouvoiement, ≤ 4 phrases, pas de diagnostic, pas de décision à la place de l’adulte, dire « je suis une IA » si demandé, danger → « Je veux de l’aide » / 15·17·112, ne rien inventer sur l’enfant hors du résumé.

- [ ] **Step 1: Failing tests:** `Danger_points_to_help_without_model` (« Il saigne » → exact danger reply, `mode 'safety'`, `Calls == 0`); `Avoid_violation_replaced` (model « Isolez-le. » → `mode 'scripted'`); `Disabled_or_down_gives_unavailable` (model null → exact unavailable reply); `Cut_to_four_sentences`; `Karim_prompt_is_reduced` (LastSystem lacks the parent-only « Ce qui le met en difficulté » item); `Forbidden_child_403`; `Too_long_message_400`.
- [ ] **Step 2:** `--filter ChatAssistantTests` → FAIL.
- [ ] **Step 3:** Implement (share guard code; do not duplicate `HelpAssistant` logic — extract a small shared helper if both need the same model-call-and-guard sequence).
- [ ] **Step 4:** filter → PASS; full suite → green.
- [ ] **Step 5: Commit** `backend: chatbot interne (POST /children/{id}/chat) sur le modèle local, mêmes garde-fous`

### Task 2: Frontend — 💬 launcher and chat panel

**Files:**
- Create: `app/frontend/src/app/shell/chat-launcher.component.ts`, `app/frontend/src/app/shell/chat.copy.ts`
- Modify: `app/frontend/src/app/shell/app-shell.component.html` (+ `.ts` imports) to host the launcher; `core/api/help.api.ts` or new `core/api/chat.api.ts` (`chat(childId, messages)`)
- Add `message-circle` to `scripts/icons.txt` and regenerate `ui/icons.ts` with `node scripts/make-icons.cjs` if it is not registered (check `APP_ICON_NAMES` — it already contains `message-circle`).

**Interfaces:**
- Consumes: `VoiceInputService` (`supported`, `listenOnce()`), `SpeechService.speak(text, id)`, `SessionStore` (persona + selected child signals), `SheetComponent` (`[(open)]`, `[title]`), router URL for the hidden routes.
- State: `open = signal(false)`, `turns = signal<{ role; text; mode? }[]>([])`, `thinking = signal(false)`, `error = signal<string | null>(null)`; an `effect` clears `turns` when persona id or child id changes, and closing the sheet clears them.

- [ ] **Step 1:** implement launcher (fixed, `bottom` above the phone bottom bar using the shell’s existing bottom-bar height variable/class; `right-4`; 56 px round `bg-primary-700`, `aria-label="Ouvrir l’assistant"`, `aria-haspopup="dialog"`), panel content (bubbles with 🔊 `ui-icon volume-2` button each, « L’assistant réfléchit… », field + 🎤 + ➤, label), hidden on `/bienvenue` and `/aide`.
- [ ] **Step 2:** `npx ng build` → complete.
- [ ] **Step 3: Browser** (dev server, Ollama running) at 390 px and 1440 px as nadia: button on Aujourd’hui/Carte/Suivi/Ça monte, absent on /bienvenue and /aide; ask « Comment l’apaiser le soir ? » → reply ≤ 4 sentences; « Il saigne » → danger reply; 🔊 reads; close → reopen empty; switch to karim → empty; stop Ollama → unavailable reply; 0 console errors.
- [ ] **Step 4: Commit** `frontend: bouton 💬 et panneau de l’assistant (écrit ou voix) sur tous les écrans`
