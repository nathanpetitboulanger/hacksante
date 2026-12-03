# Relais — specification

> **"Quand ça monte, vous n'êtes plus seul."**
> The right gesture at the right moment, passed on by the people who know the child.

**Relais** is a mobile-first web app (installable PWA) for **adults who find themselves alone with a child at risk of a behavioural crisis but who weren't trained for it or don't know the child**: the transport driver, the stand-in nurse, the parent on a bad evening, the holiday-camp leader.

It works in the **window before the tipping point** (_avant que ça pète_) and is built around three moments:

| Moment | What Relais does | Time budget |
|---|---|---|
| **Avant: Préparer** | A one-screen **Carte Relais** per child (signs, what calms, what to avoid, how to stay connected), shared by QR **Pass Relais** with only what this adult needs. Plus a **Mot du jour** from the parent or team ("mauvaise nuit", "journée sensible") and a 60-second brief. | 60 s, before the trip or visit |
| **Pendant: Mode Relais** | One tap, a dark screen, huge buttons. *"Le lien est-il encore là ?"* → one instruction at a time, adapted to **age × danger level × setting × this child**. Haptic breathing to calm the adult, a timed **Bulle** distraction with a soft exit, voice prompts for drivers, and one tap to **call a human** (the on-call référent). | 1 tap, ≤ 2 s |
| **Après: Retour** | A 45-second debrief, pre-filled from what was tapped. It produces a structured incident report for the team, updates "what works for this child", and asks *"Et vous, ça va ?"* | 45 s |

Knowledge flows back into the circle: experienced staff and parents publish **Savoirs d'expérience** (field-tested tips, validated by référents and linked to the HAS recommendations), and the team gets an **insights** view built from incident reports for its review meetings.

There's **no sensor, no prediction score, no medical device**. It's a phone, people, and explainable rules.

## Documents

| File | Contents |
|---|---|
| [01-product.md](01-product.md) | Problem, personas, principles, features, screens, guidance content, ethics and regulatory positioning |
| [02-technical.md](02-technical.md) | Architecture, repo layout, data model, API, guidance engine, auth and security, import, interoperability, tests |
| [03-deploy.md](03-deploy.md) | Docker, `serve.sh` (local dev), `deploy.sh`, and the **one-shot Hostinger MCP deployment plan** |
| [04-pitch.md](04-pitch.md) | Demo script, how the spec answers each jury concern, build schedule, priorities |

## Stack in one line

FastAPI + SQLite (WAL) + React (Vite, TS, PWA) → **one Docker image** → Hostinger VPS behind host Nginx + Let's Encrypt, deployed in one shot by Claude Code through the Hostinger MCP and `deploy/deploy.sh`. **Anyone can create an account** (no email verification) and explore a personal copy of the fictional DITEP dataset.

## Source

All requirements trace back to the challenge briefing of 2026-12-03 (`raw_sources/recording_2026-12-03.summary.md`). References like **[B§4]** point to sections of that summary.
