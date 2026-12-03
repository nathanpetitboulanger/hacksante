# Summary: hackathon challenge briefing (recording of 2026-12-03, 64 min)

**What this is:** a scoping and Q&A session at the hackathon. The challenge owners (people from a **DITEP**, a French therapeutic, educational and teaching facility for children with behavioural disorders, plus a parent who is also an expert by experience) explain their challenge to the teams, and team members ask questions.

**Source:** `recording_2026-12-03.transcript.txt` (automatic Whisper transcription, in French). Several people talk over each other in places, so some passages are garbled. Names and some details may be transcribed wrong.

---

## 1. The problem

- The target group is **children and young people (from about age 4 up to young adults) who have a known behavioural-disorder diagnosis** and may become aggressive or violent. Many also have neurodevelopmental conditions (ADHD, autism, dyslexia, etc.). Some only have a partial diagnosis or none.
- **Crises build up in stages:** early signs → escalation ("it goes up, up, up") → **the tipping point** ("ça pète", it blows up) → calm-down. A crisis can last **1 to 1.5 hours**. If you are alone with the child, it is extremely heavy: you can't call for help *and* keep the child safe at the same time.
- A crisis is **a way of communicating** distress, pain, a sense of injustice or not being understood. It has many causes: pain, an anxiety-inducing environment, events elsewhere in the child's life (e.g. a court hearing the day before that the carer doesn't know about).
- **Danger goes beyond the child:** self-harm, attacks on carers, parents or other children, running away or putting themselves in danger (jumping out of vehicles, threats, knives).

## 2. The focus they asked for: *before* the tipping point

- They are **not** asking for a tool to manage the crisis while it is at its peak, or to deal with the aftermath. They want help in the **window before the tipping point**, when "we can see the first signs but can't make them go back down."
- **Key indicator they gave: eye contact.** As long as the child still meets your eyes, communication is still possible. Once they look away, "they hear you but they no longer listen," and it's too late.
- They don't necessarily expect the crisis to be *predicted*. The goal is to **give concrete guidance on how to react**, because the adult's reaction (tone of voice, mirroring the child's anger, rough physical contact, showing visible anxiety) affects whether the crisis escalates and how long it lasts.
- Suggested framework in three steps: **identify** the warning signs → **process/handle** them (de-escalation) → **react** if things tip over anyway.

## 3. Target users: untrained adults on their own

Trained educators who know the child already have de-escalation strategies. The real gap is **adults who aren't trained, don't know the child, or are alone**:
- **Transport drivers** who take several children from point A to point B. The organisers called this an "exceptional" and very hard case: other children follow along, and the driver is alone in the vehicle.
- **Replacement or stand-in staff** (e.g. a fill-in nurse in home hospitalisation (HAD), or a family support worker on a first visit) who don't know the patient.
- **Parents**, who are often left without support ("you're alone, with neither carer nor resources at that moment").
- Others: holiday-camp leaders, logistics staff.

**Settings to cover:** the DITEP is the starting point, but the solution should **carry over to other settings**: home, home hospitalisation (HAD), school, transport.

The tool should also **reassure** the adult, because an anxious adult passes that anxiety on to the child. It should also offer **knowledge built up from experienced staff and parents** ("I learned it on the ground over 10 years; a newcomer doesn't have that").

## 4. What the advice should depend on

- When the adult doesn't know the child, the guidance should be **generic but adaptable**, based mainly on:
  1. **the child's age / developmental stage** (holding a 4-year-old from behind to restrain them is possible; doing that to a 13–15-year-old isn't, and mental age can differ from actual age), and
  2. **the current level of danger/urgency** (being shouted at vs. being threatened with a knife from the kitchen).
- Then add **child-specific information** (history, known triggers, specific needs such as eating habits, with the PAI (individual care plan) given as an example of such a document) and **context** (environment at that moment, what happened earlier that day or week).
- Generic dos and don'ts that came up: don't shout back or mirror the anger; avoid abrupt physical contact; stay calm and show as little emotion as possible; distraction can help (see below).

## 5. Data provided for the hackathon

- A **fictional but realistic dataset**, generated from a combination grid, covering **one DITEP**:
  - **~80 child profiles**
  - **~380–400 incident reports**
- The information it mimics really exists, but it is **scattered and not interoperable**: individual care-plan documents, minutes of team and teaching meetings, incident reports. "It's never unified. A little piece here, a little piece there."
- It contains some de-escalation techniques but **not a complete list**. For that, they pointed to the **HAS (French national health authority) good-practice recommendations (RBPP)** and other official reference documents.
- Known limitations: generated data, some unrealistic combinations may remain (obvious ones were removed, e.g. a child hitting an adult with no incident report filed).
- The dataset will be **emailed to team leads**.
- One participant (whose spouse is a mental-health nurse) stressed the **data-sharing problem across the health, social and youth-justice (PJJ) sectors**: "no data, no AI." The parent described being the only link between the different carers herself.

## 6. Technology and regulatory constraints

- **Sensors and wearables:** the children have none. In practice, **the device available is a phone**. Home-care staff have a work tablet and work phone, used only for their professional software.
- **Medical device (DM) status:** the organisers advised **not** to aim for medical-device certification (too complex and costly, and unsuited to users like drivers). It can be mentioned as a future step.
- **Do** consider compliance with France's digital-health doctrine (doctrine du numérique en santé): **interoperability** with professional software, **security**, **ethics** and confidentiality of health data. They hinted that **"the jury is particularly sensitive"** to these points.
- **Strong human focus:** the organisers are "very much on the human side". Tech-heavy ideas (e.g. sensors measuring aggression) may not go down well.

## 7. Screens as a de-escalation lever

- Children with neurodevelopmental conditions are drawn in by screens. A screen can be a **useful short-term distraction** to capture attention *before* a crisis (e.g. while waiting, in transport, or during a care session).
- Use it **briefly only**. Taking the screen away often *triggers* a crisis.
- Example given: during an osteopathy session with a non-verbal 3–4-year-old, an ant-farm video kept the child's attention. This was **planned with the practitioner in advance** as part of preparing the session.

## 8. Design constraint: timing of use

- **You can't pull out a phone and browse tutorials in the middle of a crisis.** At that point it's already too late. When and how the tool is used must be designed with that in mind.
- So the solution should be **light, accessible and quick**. It may work mainly **upstream** (preparing a session or trip, a quick check of the child's state at first contact, training) with very fast prompts at the moment itself.
- The organisers warned that a purely **static guide or training course** feels more like a "business solution" than a hackathon project. It should be **dynamic and digital**, and add value through **human connection** ("le lien"), e.g. being able to reach someone or draw on others' experience.
- Pure prediction isn't the point either. The emphasis is on **the quality of the relationship** between the adult and the child.

## 9. Other resources mentioned

- **HAS good-practice recommendations (RBPP)**, decrees, official reference documents.
- **Partnership between the different services** around the child, as the first lever (avoid working in silos).
- **Peer and patient expertise:** parent-helpers, the "expert patient" programmes (Hospices Civils de Lyon cited), older young people mentoring younger ones.
- **Associations**, e.g. autism resource centres (CRA), and **MOOCs**.
- **Shortage of psychiatrists and child psychiatrists** in some areas, with advanced-practice nurses (IPA) increasingly filling the gap. This makes a support tool more valuable.

## 10. Logistics noted

- A **mini-conference at 16:45**.
- "Adopt a teammate" call: two participants without a team (names unclear in the recording) were looking for one.

---

### Key takeaways for building the solution
1. **Who:** untrained or stand-in adults who are alone with the child (drivers, replacement staff, parents).
2. **When:** **before the tipping point**: spot warning signs (loss of eye contact, agitation) and de-escalate.
3. **How:** generic advice based on **age and current danger level**, enriched with **child-specific history and context** when available.
4. **With what:** a **phone**, usable in seconds, plus upstream preparation. No medical device, no wearables.
5. **Data:** the fictional DITEP dataset (~80 profiles, ~400 incident reports) plus the HAS recommendations.
6. **Pitch points the jury cares about:** interoperability, security, ethics/GDPR, human connection over technology.
