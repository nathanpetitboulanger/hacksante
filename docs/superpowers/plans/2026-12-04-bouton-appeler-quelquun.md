# Bouton « Appeler quelqu'un » Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** On phone-sized screens, Aujourd'hui shows a large centered « Appeler quelqu'un » button under the greeting that opens the existing « Qui appeler ? » sheet.

**Architecture:** Template + copy change in the Today feature only. The page already loads `brief().whoToCall`; the button toggles a new `callOpen` signal bound to `<app-call-sheet>` (from `features/rising/call-sheet.component.ts`). No backend, no new API call.

**Tech Stack:** Angular 17.3 standalone + signals, Tailwind (`md:` = 768 px), `ui-button`, Lucide icon `phone` (already registered).

**Spec:** `docs/superpowers/specs/2026-12-04-bouton-appeler-quelquun-design.md`

## Global Constraints

- Label exactly « Appeler quelqu'un » (typographic apostrophe `’`, as elsewhere in the app copy: `Appeler quelqu’un`).
- Visible only below 768 px: `md:hidden`. Never on desktop layout.
- Tap opens the sheet; nothing is dialled without the user tapping a contact or emergency number.
- Emergency numbers: `DEFAULT_EMERGENCY`.
- No frontend test runner exists in this repo (`package.json` has no `test` script): verification is `npx ng build` + a browser walk with Chrome DevTools at 390 px and 1440 px.

## Review Focus

- Brief still loading or in error → button still shown; sheet opens with the existing empty-circle message (`copy.empty`) and the emergency numbers.
- Karim (transport persona) → button shown, sheet lists only what his brief's `whoToCall` returns.
- Phone frame on a 1440 px laptop (`?cadre=telephone`) → button visible inside the frame (iframe is 390 px wide).
- Opening the button sheet and the existing « Partager » sheet must not interfere (separate signals).
- Keyboard: button reachable by Tab, opens sheet with Enter; sheet closes with Escape and returns focus (handled by `ui-sheet`).

---

### Task 1: Bouton « Appeler quelqu'un » sur Aujourd'hui

**Files:**
- Modify: `app/frontend/src/app/features/today/today.copy.ts` (add `callSomeone`)
- Modify: `app/frontend/src/app/features/today/today.page.ts` (imports, `callOpen`, `callContacts`, `emergency`)
- Modify: `app/frontend/src/app/features/today/today.page.html` (button after `</header>`, sheet at end of template)

**Interfaces:**
- Consumes: `CallSheetComponent` (`[(open)]: boolean`, `[contacts]: ContactDto[]`, `[emergency]: EmergencyNumberDto[]`) and `DEFAULT_EMERGENCY` from `../rising/call-sheet.component`; `this.brief()` (`BriefDto | null`) in `today.page.ts`.
- Produces: `TODAY_COPY.callSomeone: string`; `callOpen = signal(false)`; `callContacts = computed(() => this.brief()?.whoToCall ?? [])`.

- [ ] **Step 1: Baseline** — at http://localhost:4201/aujourdhui (390 px, persona Nadia) confirm no « Appeler quelqu’un » button exists. Expected: absent.
- [ ] **Step 2: Copy** — add `callSomeone: 'Appeler quelqu’un',` to `TODAY_COPY`.
- [ ] **Step 3: Page class** — import `CallSheetComponent`, `DEFAULT_EMERGENCY`; add to `imports`; add `callOpen`, `callContacts`, `protected readonly emergency = DEFAULT_EMERGENCY`.
- [ ] **Step 4: Template** — right after `</header>`:
  `<div class="mb-5 flex justify-center md:hidden"><ui-button size="lg" icon="phone" (click)="callOpen.set(true)">{{ copy.callSomeone }}</ui-button></div>`
  (check `ui-button` emits a native click; if it wraps `<button>`, `(click)` on the host works). At the end of the template:
  `<app-call-sheet [(open)]="callOpen" [contacts]="callContacts()" [emergency]="emergency" />`
- [ ] **Step 5: Build** — `cd app/frontend && npx ng build`. Expected: « Application bundle generation complete », no errors.
- [ ] **Step 6: Browser walk** — 390 px: button centered under greeting; tap → sheet « Qui appeler ? » lists Axel's circle with `tel:` links and 15 · 17 · 112; Escape closes. Repeat as Karim. 1440 px: button absent. `?cadre=telephone` at 1440 px: button visible in frame. Console: 0 errors.
- [ ] **Step 7: Commit**

```bash
git add app/frontend/src/app/features/today/
git commit -m "frontend: bouton « Appeler quelqu’un » centré sur Aujourd’hui, téléphone seulement (ouvre Qui appeler ?)"
```

### Task 2: Révision « Je veux de l’aide » — appel direct (spec, Révision 1)

**Files:** `today.copy.ts` (replace `callSomeone` by `helpCta`, `helpCall(name)`, `helpAria(name, phone)` in their own block), `today.page.ts` (`helpContact = computed(() => callContacts()[0] ?? null)`, `briefLoading`, import `telHref`), `today.page.html` (three-way branch).

- [ ] **Step 1:** template: loading → disabled `ui-button` « Je veux de l’aide »; `helpContact()` → `<a [href]="tel(c.phone)">` styled as `ui-button` lg primary, two lines (« Je veux de l’aide » / « Appeler Valérie »), `aria-label` = `helpAria`; else → `ui-button` opening the existing sheet.
- [ ] **Step 2:** `npx ng build` → « Application bundle generation complete ».
- [ ] **Step 3:** browser at 390 px: Nadia → `href="tel:0600000001"` « Appeler Valérie »; Karim → `tel:0600000005` « Appeler Nadia »; Slow 3G → disabled while loading; 1440 px hidden; 0 console errors.
- [ ] **Step 4:** commit `frontend: « Je veux de l’aide » appelle directement le premier contact (téléphone seulement)`.
