# 04 · Pitch, demo script, build plan

## 1. The one-liner

> **Relais passes on the right gesture, at the right moment, from the people who know the child to the adult who is alone with them.**

## 2. Three-minute demo script

Everything is live on the public URL, on a real phone mirrored to the screen. All names are fictional.

**0:00 – The problem (20 s).** "7:40 am. Karim is covering a school-run route at short notice. Four children, 45 minutes, nobody else in the van. He doesn't know any of them. Yesterday, Léo had a court hearing. Karim doesn't know that either."

**0:20 – Upstream: the referent (40 s).** On the laptop, Marc (DITEP referent) opens the trip → **Pass Trajet**, "Transport" preset, *today* → a QR code. On the phone, Léo's mum taps 🟠 **Mot du jour**: *nuit difficile · événement familial*. No details. They don't need any.

**1:00 – Karim gets ready (30 s).** Karim scans the QR, **creates an account in 10 seconds** (no email check), and sees the trip brief: 4 cards, Léo's orange badge, *"Avoid seating Léo next to Nolan"*. **Préparer (1 min)**: three swipes. Léo's early signs: he taps his thighs, looks away, says "c'est injuste". What calms him: headphones and music. What to avoid: touching his shoulder.

**1:30 – In the moment (60 s).** "Kilometre 12. Léo is tapping his thighs." Karim taps **Ça monte**. The voice says: *"Annoncez calmement que vous allez vous arrêter."* Then: *"Is he still looking at you?"* → Oui. 🟠 → *"Proposez son casque et sa musique."* → **Pourquoi ?** *"Spécifique à Léo · a aidé 8 fois sur 10."* The phone in Karim's pocket pulses **Souffle**. Karim breathes. **✓ Ça aide.** The generic "main sur l'épaule" card **never appeared**: Léo's card filtered it out.

**2:30 – After (20 s).** **C'est redescendu** → debrief already filled in from the taps → *"Et vous, ça va ?"* 4/5 → sent. On the laptop, Marc sees the report arrive, and Léo's card now says *9/11*.

**2:50 – The close (10 s).** "No sensors. No prediction. No diagnosis shared with the driver. Just what works, passed on by those who know, to whoever is there. **Relais.**"

## 3. How the spec answers what the organisers asked for

| They said **[briefing]** | Relais |
|---|---|
| Act *before* the tipping point, eye contact as the key signal **[B§2]** | Mode Relais opens with *"Le lien est-il encore là ?"*, with the child's own connection signal (eye contact by default, adapted for autistic children) |
| Not prediction, but concrete guidance on how to react **[B§2, B§8]** | One instruction at a time, explainable, no risk score |
| Untrained, stand-in, alone adults: drivers, replacement staff, parents **[B§3]** | Personas + Pass Relais + transport mode (voice, "pull over first") |
| Reassure the adult **[B§3]** | Haptic **Souffle**, "vous faites bien" lines, "Et vous, ça va ?" |
| Experience gathered over years in the field **[B§3]** | Child card built from history + Savoirs d'expérience validated by referents |
| Generic by age and danger level, then child-specific + context **[B§4]** | Engine layers: age × level × setting → child card → Mot du jour |
| Holding a 4-year-old is not holding a 15-year-old **[B§4]** | Age-band-gated cards (gentle holding only 4–6, "pas de contention" 11+) |
| Scattered, non-interoperable data **[B§5]** | Import + synthesis into one card, FHIR/CSV export |
| A phone, no wearables **[B§6]** | PWA, offline, no sensors |
| No medical device, but interoperability / security / ethics **[B§6]** | Positioned as organisational support; doctrine alignment table; audit log; audience minimisation; HDS-ready |
| Strongly human-centred **[B§6, B§8]** | One-tap call to the on-call referent, peers, the child's own words |
| Screens: brief, and taking them away triggers **[B§7]** | **Bulle** with countdown and gentle exit |
| You can't browse tutorials mid-crisis **[B§8]** | 1 tap, ≤ 12 words, voice; the heavy lifting happens upstream |
| A static guide = a "business solution" **[B§8]** | Dynamic, adapts to each child, learns from every debrief, connects people |
| The child's history unknown (court hearing) **[B§1]** | Mot du jour: a vigilance level without disclosing anything |

## 4. Why it can win

1. **It's live.** Every jury member can sign up on their own phone during the pitch and press "Ça monte" in their own demo DITEP.
2. **It shows the data, not just a mock-up.** The organisers' dataset powers the cards, the "8/10" scores, the seating cautions and the team insights.
3. **It's ethical by construction.** The driver never sees the diagnosis, every read is logged, nothing predicts anything about a child, and the child has a say.
4. **It closes the loop.** Every use makes the next adult better prepared. That's the "lien" the organisers asked for, built into the product.

## 5. Build plan (team of 4–5, ~24 h)

| Slot | Backend | Frontend | Content / data | Pitch |
|---|---|---|---|---|
| H0–H2 | Scaffold FastAPI, models, auth, `/health`, `serve.sh` | Scaffold Vite/React/Tailwind, routing, auth screens | Read dataset, write `mapping.yaml` + `vocab.yaml` | Story, personas |
| H2–H6 | Spaces, demo clone, children, cards, audience filter | Home, child list, **Carte Relais** | Guidance library (FR, ~40 cards), tips seed | — |
| H6–H10 | Importer + stats + synthesis, guidance engine + fixtures | **Mode Relais** (engine.ts, Souffle, Voix, Bulle) | Validate library wording with challenge owners | — |
| H10–H14 | Passes, Mot du jour, moments/debrief | Pass flow (QR, redeem), Préparer, Retour | — | Slides v1 |
| H14–H18 | Insights, on-call, FHIR export, audit | Cercle, Équipe/insights, offline cache | Demo scenario data (Léo, Nolan, trip) | — |
| H18–H20 | Dockerfile, compose, `deploy.sh` | PWA manifest/icons, polish | — | — |
| H20–H21 | **One-shot deploy via Hostinger MCP** (03-deploy §5) + smoke | Mobile QA on real phones | — | — |
| H21–H24 | Fixes | Fixes | — | Rehearse the demo ×3 |

**Cut line if late:** drop Trip/pair cautions, insights charts, tips voting and FHIR → keep **sign-up → demo sandbox → card → pass → Mode Relais → debrief** working end to end, deployed.

## 6. Roadmap slide (after the hackathon)

1. Co-design with DITEP staff, parents and young people; clinical review of the guidance library against the HAS RBPP.
2. Pilot on 2 transport routes + 1 HAD team, on an **HDS-certified host**.
3. Pro Santé Connect, connectors to DUI/DPI (medico-social and patient records), MSSanté.
4. Youth space: older youths write their own card and mentor younger ones.
5. Evaluation: share of moments de-escalated before the tipping point, adult wellbeing, debrief adoption.
6. (Only if ever relevant) regulatory assessment for medical-device status.
