# 01 · Product specification

## 1. Problem, restated

A child with a behavioural disorder starts to escalate. The adult next to them doesn't know the child, wasn't trained, and is alone (often a driver with three other children in the van). What that adult does in the next few minutes (tone of voice, posture, words, touch, their own visible anxiety) largely decides whether the crisis tips over and how long it lasts. **[B§2, B§3]**

The knowledge that would help already exists. It's in the heads of experienced educators and parents and scattered across care plans (PAI), meeting minutes and incident reports. But it's "never unified, a little piece here, a little piece there" **[B§5]**, and it never reaches the stand-in adult at the right moment.

**Relais carries that knowledge to the adult who needs it, at the moment they need it, in a form they can use in seconds, and links them to a human.**

## 2. Product principles

1. **Before the tipping point.** Every feature serves the window between first signs and tipping point. Peak-crisis and aftermath management are out of scope, except for a minimal "safety first" screen and the debrief that feeds learning. **[B§2]**
2. **One tap, one instruction.** You can't browse tutorials in the middle of a crisis **[B§8]**. In Mode Relais the user never reads more than ~12 words at a time and never needs more than one tap to get the next step.
3. **Upstream does the heavy lifting.** Preparation (card, brief, Mot du jour) happens *before* the situation, so the in-the-moment layer can stay tiny.
4. **The relationship, not the prediction.** No risk scores, no labels, no "this child will explode at 16:00". We surface *context* and *what works*, never a forecast about a child. **[B§8]**
5. **Human first.** The app's best feature is a phone number that someone answers, and the tips come from people. **[B§8, B§9]**
6. **Calm the adult to calm the child.** The app reassures as well as instructs (breathing, "vous faites bien", a clear plan). **[B§3]**
7. **Minimum necessary information.** A driver doesn't need the diagnosis. They need to know what to do. Every audience sees a filtered card. **[B§6]**
8. **Generic first, specific when available.** It works with zero knowledge of the child (age + danger level), and gets better with the child's card and today's context. **[B§4]**
9. **Explainable.** Every suggestion can answer "Pourquoi ce conseil ?" (a general recommendation for this age, or "it worked 7 times out of 9 for Léo").

## 3. Personas

| Persona | Situation | What they need from Relais |
|---|---|---|
| **Karim, transport driver** (main persona) | Drives 4 children from home to the DITEP, 45 min. Got the round this morning as a stand-in. | Who's in the van, who shouldn't sit next to whom, each child's early signs in one glance, voice prompts, "pull over" guidance, one-tap call to the on-call référent |
| **Inès, stand-in HAD nurse** | First home visit to a 9-year-old with ASD for a care session | The child's communication style, what calms them, a planned distraction (the "ant-farm video" pattern **[B§7]**), what to avoid touching or saying |
| **Sophie, parent** | Alone at home on a Sunday evening, her 13-year-old is escalating | Age-appropriate guidance (no physical holding at 13 **[B§4]**), the ability to send a "Mot du jour" to the driver and school tomorrow, a peer-parent to talk to afterwards |
| **Marc, référent educator at the DITEP** (author/admin) | 10 years of field experience | Import existing records, validate cards, issue Passes, be on call, read the team insights, publish Savoirs d'expérience |
| **Léo, 11** (the child) | Co-writes "En mes mots" with his educator | His own voice on the card: "Quand ça monte, j'ai besoin qu'on me parle doucement et qu'on me laisse mon casque." |

## 4. Feature set

Priority: **P0** = must be in the demo, **P1** = should be, **P2** = pitch or roadmap.

### 4.1 Accounts and spaces (P0)

- **Open sign-up**: identifier (email or username, **no verification**), display name, password (≥ 8 characters). Log in, log out. Profile role hint: *Professionnel·le, Parent, Transport, Remplaçant·e, Animateur·rice, Autre* (it personalises defaults only and grants no rights).
- After sign-up, three choices:
  1. **"Explorer la démo"**: creates a **personal sandbox copy** of the fictional DITEP *Les Tilleuls* (80 children, ~400 incidents, on-call schedule, tips). The user is its admin. Nobody else sees it, and it can't be vandalised by other visitors.
  2. **"Créer ma structure"**: an empty space; the creator is admin.
  3. **"Rejoindre avec un code"**: join an existing structure with its 6-character invite code (role decided by the code: *staff* or *family*).
- A user can belong to several spaces and switch between them from the header.
- A permanent **"Données fictives"** banner shows in demo spaces.

### 4.2 Carte Relais: the child card (P0)

One scrollable screen per child, in readable sections, plain language (FALC style):

| Section | Content | Example |
|---|---|---|
| Header | First name + initial, age, **age band**, optional *repère de développement* ("se comporte plutôt comme un enfant de 7–8 ans") **[B§4]**, avatar (no photo by default) | Léo M., 11 ans |
| **Mot du jour** | Today's vigilance colour + tags from parent/team (§4.4) | 🟠 Nuit difficile · Changement de routine |
| **Comment me parler** | Communication mode: verbal / few words / non-verbal / pictograms; preferred phrasing | "Phrases courtes. Dites ce que vous allez faire avant de le faire." |
| **Mon signal de lien** | How you know connection is still there. **Default: eye contact [B§2]**, overridden per child (for many autistic children eye contact is never the signal) | "Il répond quand on dit son prénom" |
| **Mes signaux** | Early signs **in escalation order** | 1. tapote ses cuisses · 2. regard fuyant · 3. répète "c'est injuste" · 4. se lève |
| **Ce qui m'apaise** | Ranked strategies with a field-success badge computed from debriefs | 🎧 Casque + musique (8/10) · 🚶 Marcher à côté sans parler (5/7) |
| **À éviter** | Hard don'ts | "Ne pas toucher l'épaule" · "Ne pas dire *calme-toi*" |
| **Ma bulle** | Distraction kit: a link or video, an object, a topic of conversation, with a recommended duration | Vidéo fourmilière, 5 min max **[B§7]** |
| **Déclencheurs connus** | Shown only to audiences that need them | Attente sans explication, bruit fort |
| **En mes mots** | The child's own words, co-written | (see Léo above) |
| **Qui appeler** | On-call référent, parent (if consented) | Marc (astreinte) 06…, Maman 06… |

Card lifecycle: `draft → validated` (by a référent or a parent). A draft can be **generated from history** (§4.10). Every displayed card shows "validée par X le JJ/MM".

### 4.3 Pass Relais: share the card with the right person (P0)

A référent or parent taps **"Partager"** → picks an **audience preset** and a **duration** → gets a **QR code + link**.

| Audience preset | Sees | Never sees |
|---|---|---|
| Transport | Mot du jour, signal de lien, signaux, apaise, à éviter, bulle, qui appeler | Diagnosis, history, triggers involving family or justice |
| Remplaçant·e (soin / éducatif) | The above + communication details, déclencheurs, care-session notes | Diagnosis unless the issuer ticks it |
| Séjour / animation | Same as transport + routines (meals, sleep) | Diagnosis, history |
| Famille (other parent, grandparent) | Full card except team notes | Team notes |

- Duration: *aujourd'hui*, *48 h*, *7 jours*, *jusqu'à révocation* (max 30 days).
- **Redeeming requires being logged in** (free sign-up). The pass then binds to that account, so every read is traceable.
- Passes can be revoked at any time. Expired cards disappear from the holder's device, including the offline cache.
- **Pass Trajet (P1)**: one QR for a whole round (several children). The driver gets a **trip brief** that includes **pair cautions** derived from incident reports ("Éviter de placer Léo et Nolan côte à côte: 3 incidents entre eux"), worded as seating advice, never as a judgement on either child.

### 4.4 Mot du jour (P0)

Answers the "court hearing yesterday that the carer didn't know about" problem **[B§1]** without disclosing anything sensitive.

- A parent or team member taps one vigilance colour (🟢 *Journée normale*, 🟠 *Journée sensible*, 🔴 *Très sensible, prévenir le référent*) plus optional **pre-defined tags**: *nuit difficile, douleur / malade, changement de routine, événement familial, traitement modifié, a déjà été en crise aujourd'hui*.
- Free text is optional and **visible only to full-access audiences**, never to transport by default.
- It expires automatically at midnight (or after 24 h).
- It appears at the top of the card and as a badge on the home list and the trip brief.

### 4.5 Préparer: the 60-second brief (P0)

From a card or a trip, **"Préparer (1 min)"** opens 3 swipeable cards:

1. *Ce que vous allez voir*: the early signs, in order.
2. *Ce que vous faites*: the top 3 calming strategies + the top 2 don'ts.
3. *Si ça monte*: the plan (Mode Relais button, who to call), plus a reassuring line: *"Restez calme, parlez peu, vous n'êtes pas seul·e."*

**Mise en situation (P1)**: an optional one-question scenario ("Léo tapote ses cuisses et ne vous regarde plus. Que faites-vous ?" with 3 choices and an explanation). It's micro-training, but dynamic and child-specific, not a static course **[B§8]**.

### 4.6 Mode Relais: in the moment (P0, the heart of the app)

Reachable in **one tap** from anywhere: a floating **"Ça monte"** button, the child card, or the trip brief. Full-screen dark UI (discreet, not a bright screen in the child's face), buttons ≥ 64 px.

**Step 0: context (pre-filled).** Child (if known) or "Enfant que je ne connais pas" → age band picker (4–6 / 7–10 / 11–14 / 15–17 / 18+). Setting is pre-filled from the user's role or trip (transport, domicile, école, soin, structure, séjour).

**Step 1: two questions, two taps.**

- **"Le lien est-il encore là ?"** with the child's own signal under it ("Il vous regarde encore ?" by default) → **Oui / Non**. **[B§2]**
- **"Quel niveau ?"** → 🟡 *Premiers signes* · 🟠 *Ça monte* · 🔴 *Danger* (threat, weapon, running into a road, self-harm). **[B§4]**

**Step 2: one instruction at a time.** A big sentence, an icon and, optionally, a 3-word sub-line. Three buttons:

- **✓ Ça aide**: logs a success and shows the next consolidating step.
- **✗ Pas d'effet**: logs it and shows the next alternative.
- **Pourquoi ?**: one line of explanation ("Recommandé pour 7–10 ans · A marché 8/10 fois pour Léo").

**Always visible, bottom bar:**

- **📞 Appeler** → on-call référent for this child or space (`tel:` link). Long press → pre-written SMS with the child's first name, level, and optionally the phone's location.
- **🫧 Bulle** → launches the child's distraction (video or link) with a **visible countdown** and a **soft exit**: at T-2 min the screen shows a gentle "Encore 2 minutes" pictogram for the child, because **taking the screen away is itself a known trigger [B§7]**.
- **🌬 Souffle** → **calm the adult**: a slow breathing guide (4 s in / 6 s out), shown as a circle and **sent as haptic pulses** so it works with the phone in a pocket. Vibration API on Android; visual and audio fallback on iOS. **[B§3]**
- **🔊 Voix** → reads the instruction aloud (Web Speech API, French) for drivers and hands-busy situations.

**Behaviour rules:**

- If **lien = Non** or **niveau = Danger**, the flow switches to **"Sécurité d'abord"**: short, protective steps (make space, remove other children and the audience, don't block the exit, no restraint unless immediate danger, call **15 / 17 / 112**), with the emergency number buttons on top.
- If **setting = transport** and the vehicle may be moving, the **first instruction is always** "Annoncez calmement que vous allez vous arrêter, puis garez-vous en sécurité." The app never asks a driver to read while driving. Voice is on by default for transport.
- Child-specific "À éviter" items **suppress** conflicting generic advice (e.g. a generic "posez doucement la main sur l'épaule" is never shown for a child with "ne pas toucher").
- Every tap is timestamped locally and becomes the **pre-filled debrief timeline**: zero extra effort to report.
- **Works offline**: library, cards and the engine all run locally. Events queue and sync later.

### 4.7 Retour: the 45-second debrief (P0)

When the user taps **"C'est redescendu"** or **"Terminer"** (or reopens the app within 6 hours):

1. A timeline pre-filled from Mode Relais taps (editable).
2. **Issue**: *redescendu avant la bascule* / *a basculé* / *je ne sais pas*; approximate duration.
3. **What helped** (chips from what was tried, plus "autre").
4. **Déclencheur probable** (chips + free text, optional).
5. **"Et vous, ça va ?"** on a 1–5 scale. If ≤ 2: *"Voulez-vous en parler ?"* → call the référent, or see a peer message (P1).
6. Submit → creates an **incident report** in the space (same structure as the imported reports), updates the success counters behind "Ce qui m'apaise", and notifies the référent in-app (badge).

Closing words: *"Merci. Ce que vous venez de partager aidera la prochaine personne."* Every debrief makes the next adult better prepared.

### 4.8 Le Cercle: human connection (P0 call, P1 rest)

- **Astreinte (P0)**: each space defines on-call slots (name, phone, weekday/time range). The "Appeler" button always resolves to whoever is on call now, with a fallback number.
- **Savoirs d'expérience (P1)**: a feed of short tips (≤ 280 characters) written by experienced staff and parents. They're tagged by age band, setting, level and sign, and carry an author role badge (*éducatrice 12 ans d'expérience*, *parent-expert*). A **"Validé par un référent"** badge and an optional **source link** (HAS RBPP section) are shown, plus a "Ça m'a aidé" counter. Validated tips with enough votes can enter the Mode Relais suggestion pool for their tags. **[B§3, B§9]**
- **Pair-aidance (P2)**: opt-in list of parent-helpers and older young people trained as mentors who accept to be contacted. **[B§9]**

### 4.9 Espace équipe: insights (P1)

For the référent / admin, desktop-friendly, framed as **material for team review meetings, not surveillance**:

- Incident heatmap (weekday × hour), by setting, by trigger category.
- **"Avant la bascule"** rate: share of incidents de-escalated before the tipping point, overall and per strategy.
- Strategies ranked by contribution to "redescendu" outcomes (minimum sample size shown; nothing with n < 5).
- **Card freshness**: cards not reviewed in 90 days, children with recent incidents but no validated card.
- **Adult strain**: anonymised trend of "Et vous, ça va ?" scores (a quality-of-work-life signal for management).
- Export CSV of incidents.

### 4.10 Synthèse: card drafts from scattered records (P1)

**"Proposer une carte depuis l'historique"** reads the child's incident reports (imported + debriefs) and **deterministically** extracts:
- the most frequent signs in order of appearance, triggers, and strategies with outcomes,
- "à éviter" candidates (strategies associated with escalation).

It outputs a **draft card** with every line citing its evidence ("vu dans 6 rapports"). An optional LLM step (feature-flagged and off by default; pseudonymised input) rewrites the draft in plain, warm language. **A human always validates**, and nothing reaches a Pass without the `validated` status.

### 4.11 Import (P0 for demo data)

Admins can import the hackathon dataset (profiles + incident reports) via CSV/JSON upload with a column mapping. The same importer seeds the demo template at startup. See [02-technical.md §7](02-technical.md#7-dataset-import).

## 5. Screen map

```
/                       Landing (pitch line, Se connecter / Créer un compte)
/register, /login
/onboarding             Explorer la démo · Créer ma structure · Rejoindre avec un code
/home                   Aujourd'hui: my children / trips, Mot du jour badges, big "Ça monte" FAB
/children               List + search (space members)
/children/:id           Carte Relais (audience-filtered)
/children/:id/edit      Card editor (draft/validate), "Proposer depuis l'historique"
/children/:id/share     Create Pass (preset, duration) → QR
/children/:id/mot       Post Mot du jour (parent/team)
/children/:id/prepare   60-second brief (+ mise en situation)
/children/:id/history   Incidents (full-access audiences only)
/p/:token               Pass landing → login/register → redeem → card
/trips/new, /trips/:id  Trip composition + brief (P1)
/relais                 Mode Relais (optional ?child=&setting=)
/retour/:momentId       Debrief
/cercle                 Astreinte now + Savoirs d'expérience
/team                   Insights, members, invite codes, on-call schedule, import, audit log
/settings               Profile, voice/haptics defaults, offline data, delete my account
```

Navigation (mobile bottom bar): **Aujourd'hui · Enfants · ● Ça monte · Cercle · Équipe/Profil**.

## 6. Guidance content (library seed)

The library is a set of short **guidance cards**. Each card has: text (≤ 12 words), sub-line, icon, tags (`age_bands`, `levels`, `settings`, `lien`), `conflicts_with` tags (e.g. `touch`), source (`HAS-RBPP`, `terrain`, `dataset`) and a validation status. The seed is written from general de-escalation principles and the dataset's techniques, and **must be reviewed by the DITEP professionals** before any real use (it's flagged "contenu à valider" in the demo).

Example seed (FR, as displayed):

| Level / lien | Text | Tags |
|---|---|---|
| 🟡 any | "Baissez la voix. Parlez lentement." | all ages |
| 🟡 any | "Mettez-vous à sa hauteur, un peu de côté." | 4–10, not transport-moving |
| 🟡 lien=oui | "Nommez ce que vous voyez : *Tu as l'air énervé.*" | 7+ |
| 🟡 any | "Proposez un choix simple : *casque ou fenêtre ?*" | 4+ |
| 🟡 any | "Réduisez le bruit et la lumière si possible." | all |
| 🟠 lien=oui | "Une phrase courte. Puis silence. Attendez." | all |
| 🟠 any | "Ne répondez pas à la colère par la colère." | all **[B§4]** |
| 🟠 any | "Gardez vos mains visibles, pas de geste brusque." | all, `touch` **[B§4]** |
| 🟠 any | "Éloignez calmement les autres enfants." | transport, séjour, école |
| 🟠 any | "Proposez la Bulle, avec une durée annoncée." | any with bulle **[B§7]** |
| 🟠 lien=non | "Arrêtez de parler. Restez présent, à distance." | all **[B§2]** |
| 🔴 transport | "Arrêtez le véhicule en sécurité. Feux de détresse." | transport |
| 🔴 any | "Protégez-vous et les autres. Laissez une sortie." | all |
| 🔴 any | "Appelez le 15 (ou 17 / 112) si danger immédiat." | all |
| 🔴 4–6 | "Si nécessaire, contenez-le doucement par derrière, sans serrer." | 4–6 only, `touch` **[B§4]** |
| 🔴 11+ | "Pas de contention physique. Distance et sécurité." | 11+ **[B§4]** |
| after any step | "Vous faites bien. Respirez avec le téléphone." | adult-care |

## 7. Content and tone

- French UI, gender-inclusive where cheap ("vous", "l'enfant", "remplaçant·e").
- Short sentences, imperative, no jargon. Medical terms appear only in full-access views.
- Reassurance is part of the content, not decoration: every Mode Relais flow contains at least one "vous" line for the adult.
- Never describe a child negatively in a field visible to non-full audiences ("violent", "difficile"). Describe **situations and needs**, not traits.

## 8. Accessibility and device constraints

- Mobile first (360 px), installable PWA, usable one-handed. Touch targets ≥ 48 px (≥ 64 px in Mode Relais).
- WCAG AA contrast. Mode Relais is dark by default, the rest of the app follows the system theme.
- Works on mid-range Android and iOS Safari. Haptics degrade gracefully on iOS.
- **Offline**: the app shell, guidance library, valid cards/passes and the engine are cached. Mode Relais and the debrief work offline, and writes sync when back online.
- No sensors and no wearables **[B§6]**. Location is used only if the user explicitly attaches it to an SMS.

## 9. Ethics, privacy, regulatory positioning

**Not a medical device.** Relais gives organisational and educational support. It doesn't diagnose, predict, monitor physiological data or recommend treatment. It stays out of MDR Rule 11 territory by design: no individual risk scoring, no clinical decision. Certification is named as a possible future step only. **[B§6]**

**Doctrine du numérique en santé (French digital-health doctrine) alignment [B§6]:**

| Pillar | What Relais does |
|---|---|
| **Éthique** | No prediction or labelling, explainable suggestions, human validation of every card, the child's voice on the card, audience minimisation, adult-wellbeing check. The ANS ethics self-assessment grid is filled in as part of the pitch. |
| **Sécurité** | Argon2id passwords, httpOnly secure cookies, per-space RBAC, scoped and expiring passes, **audit log of every card read**, TLS everywhere, rate limiting, no third-party trackers |
| **Interopérabilité** | Structured incident model mapped to **FHIR R4** (export endpoint), CSV import/export, a design ready for **Pro Santé Connect** (professionals) and **ProSanté/INS** identifiers later. No lock-in: the whole app is one portable container. |
| **Urbanisation** | Relais complements professional software (it doesn't replace the record): it ingests exports and pushes structured reports back |

**GDPR:**

- Legal basis (target deployment): legitimate interest / public-interest mission of the medico-social structure, plus **explicit consent of the legal guardian** for sharing with non-professional audiences (passes to drivers, camp staff). Consent is recorded per child and per audience.
- **Data minimisation** through audience presets. The diagnosis is never needed for Mode Relais.
- Pseudonymised display (first name + initial). Optional photo, off by default.
- Retention: Mots du jour 24 h, passes ≤ 30 days, incidents per the structure's policy (default 3 years, configurable), audit log 1 year.
- Rights: export my data, **delete my account** (self-service), guardian can request card deletion.
- **Hosting**: the hackathon demo contains **only fictional data** and runs on a standard VPS. A real deployment requires an **HDS-certified host** (certified health-data hosting). The single-container design makes the move trivial.

## 10. Out of scope

- Managing the crisis at its peak beyond the "Sécurité d'abord" screen; post-crisis clinical follow-up.
- Any automatic detection (camera, microphone, wearable).
- Messaging/chat between users (we rely on phone calls; real-time chat is P2 at most).
- Medical-device certification.

## 11. Success metrics (for a pilot, used in the pitch)

- Time from app open to first instruction: **≤ 2 s / 1 tap** (measured in the demo).
- % of Mode Relais moments ending "redescendu avant la bascule" (baseline from the imported incident reports vs pilot).
- Debrief completion rate ≥ 70 % (pre-filled timeline makes it cheap).
- Share of children with a validated card ≥ 80 % after 1 month.
- Adult "Et vous, ça va ?" trend.
