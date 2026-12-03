"""Synthetic fictional DITEP "Les Tilleuls" (fallback when no dataset is provided).

~80 children, ~400 incident reports, one validated card per child, strategy_stats from incidents,
on-call slots. Seeded for reproducibility. ALL DATA IS FICTIONAL.
Demo children "Léo M." and "Nolan B." have hand-written rich cards and a pair caution between them.
"""
from __future__ import annotations

import random
from collections import defaultdict
from datetime import datetime, timedelta

from sqlalchemy.orm import Session

from .. import models as m
from ..db import new_id, utcnow

SEED = 42
N_CHILDREN = 80
TARGET_INCIDENTS = 400

# ---------------------------------------------------------------- vocabulary (FR, keys shared with the engine)
SOOTHERS = {
    "headphones": ("🎧", "Casque + musique calme"),
    "walk_side": ("🚶", "Marcher à côté de lui, sans parler"),
    "lower_voice": ("🔉", "Parler doucement, phrases courtes"),
    "offer_choice": ("🔀", "Proposer un choix simple (A ou B)"),
    "quiet_space": ("🛋️", "Coin calme, lumière douce"),
    "fidget": ("🟠", "Objet à manipuler (balle sensorielle)"),
    "water": ("🥤", "Proposer un verre d'eau"),
    "breathing_together": ("🌬️", "Souffler ensemble sur la main"),
    "drawing": ("✏️", "Dessiner ou colorier"),
    "favorite_video": ("📱", "Sa vidéo préférée, durée annoncée"),
    "weighted_blanket": ("🧸", "Couverture lestée sur les genoux"),
    "humor": ("😊", "Une touche d'humour bienveillant"),
    "visual_timer": ("⏳", "Annoncer la suite avec un minuteur visuel"),
    "pictos_sequence": ("🖼️", "Montrer les pictogrammes de la suite"),
    "name_emotion": ("💬", "Nommer l'émotion : « Tu as l'air énervé »"),
    "give_space": ("↔️", "Lui laisser de l'espace, rester à distance"),
    "special_topic": ("🦖", "Parler de son sujet préféré"),
    "task_helper": ("🤝", "Lui confier une petite mission"),
}

GENERIC_STRATEGIES = ["lower_voice", "offer_choice", "name_emotion", "give_space", "water", "visual_timer"]

AVOID = {
    "touch_shoulder": ("Ne pas lui toucher l'épaule ni le bras", ["touch"]),
    "touch_surprise": ("Pas de contact physique par surprise", ["touch"]),
    "eye_contact": ("Ne pas exiger qu'il vous regarde", ["eye_contact_demand"]),
    "calm_down": ("Ne pas dire « calme-toi »", ["calm_down_phrase"]),
    "raise_voice": ("Ne pas hausser le ton", ["raised_voice"]),
    "crowding": ("Ne pas l'entourer à plusieurs adultes", ["crowding"]),
    "screen_removal": ("Ne pas retirer l'écran brusquement", ["screen_removal"]),
    "threat": ("Ne pas le menacer d'une punition", ["threat"]),
    "family_topic": ("Ne pas parler de sa famille devant les autres", ["family_topic"]),
    "too_many_words": ("Pas de longues explications", ["long_talk"]),
}

SIGNS = {
    "taps_thighs": "tapote ses cuisses",
    "avoids_gaze": "regard fuyant",
    "rocking": "se balance d'avant en arrière",
    "repeats_phrase": "répète la même phrase",
    "covers_ears": "se bouche les oreilles",
    "clenched_fists": "serre les poings",
    "fast_breathing": "respire plus vite",
    "raises_voice": "hausse le ton",
    "stands_up": "se lève brusquement",
    "throws_objects": "jette des objets",
    "bites_sleeve": "mord sa manche",
    "hood_up": "remonte sa capuche sur la tête",
    "goes_silent": "devient très silencieux",
    "red_face": "rougit, mâchoire serrée",
    "stomps": "tape du pied",
    "paces": "fait les cent pas",
    "insults": "dit des gros mots",
}
SIGN_ORDER = [  # rough escalation order
    "goes_silent", "avoids_gaze", "taps_thighs", "bites_sleeve", "hood_up", "rocking", "covers_ears",
    "repeats_phrase", "fast_breathing", "red_face", "clenched_fists", "stomps", "paces", "raises_voice",
    "insults", "stands_up", "throws_objects",
]

TRIGGERS = {
    "waiting_unexplained": ("Attente sans explication", ["routine"]),
    "loud_noise": ("Bruit fort, cris", ["sensory"]),
    "routine_change": ("Changement de programme imprévu", ["routine"]),
    "activity_end": ("Fin d'une activité qu'il aime", ["transition"]),
    "screen_end": ("Arrêt de l'écran", ["transition"]),
    "crowd": ("Foule, espace bondé", ["sensory"]),
    "task_failure": ("Échec sur une tâche", ["frustration"]),
    "peer_teasing": ("Moqueries d'un autre enfant", ["peers"]),
    "unexplained_no": ("Un « non » sans explication", ["frustration"]),
    "hunger_fatigue": ("Faim ou fatigue", ["physiological"]),
    "unexpected_touch": ("Contact physique inattendu", ["sensory"]),
    "family_visit": ("Retour de visite médiatisée", ["family"]),
    "court_hearing": ("Audience chez le juge des enfants", ["justice", "family"]),
}

SETTINGS = ["transport", "domicile", "ecole", "soin", "structure", "sejour"]
SETTING_WEIGHTS = [30, 15, 20, 8, 22, 5]
LOCATION = {
    "transport": ["Minibus tournée nord", "Taxi du matin", "Minibus tournée sud"],
    "domicile": ["Domicile", "Chez la grand-mère"],
    "ecole": ["Classe ULIS", "Cour de récréation", "Cantine"],
    "soin": ["Salle de soin", "Visite HAD"],
    "structure": ["Groupe des Moyens", "Atelier bois", "Salle commune"],
    "sejour": ["Séjour à la ferme", "Camp d'été"],
}
REPORTERS = {
    "transport": "chauffeur", "domicile": "parent", "ecole": "enseignant·e",
    "soin": "infirmier·e", "structure": "éducateur·rice", "sejour": "animateur·rice",
}

BOYS = ["Lucas", "Hugo", "Tom", "Enzo", "Mathis", "Nathan", "Théo", "Rayan", "Adam", "Yanis", "Noah", "Ethan",
        "Gabriel", "Jules", "Sacha", "Maël", "Kylian", "Liam", "Nolhan", "Timéo", "Bilal", "Mehdi", "Axel",
        "Lenny", "Evan", "Baptiste", "Ilyes", "Samuel", "Robin", "Aaron", "Matteo", "Owen", "Kenzo", "Malo",
        "Ismaël", "Esteban", "Valentin", "Dylan", "Romain", "Killian", "Antoine", "Elias", "Naël", "Tiago"]
GIRLS = ["Emma", "Jade", "Louise", "Inaya", "Lina", "Chloé", "Léa", "Manon", "Zoé", "Sarah", "Lou", "Maëlys",
         "Camille", "Nina", "Inès", "Lola", "Anaïs", "Yasmine", "Clara", "Eva", "Romane", "Kenza", "Maya",
         "Lilou", "Océane", "Alicia", "Mila", "Assia"]
INITIALS = "ABCDEFGHJKLMNPRSTV"

DIAGNOSES = [
    "Troubles du comportement et de la conduite", "TDAH", "Trouble du spectre de l'autisme",
    "Troubles anxieux", "TDAH + troubles des apprentissages", "Trouble oppositionnel avec provocation",
    "Trouble de l'attachement",
]

BULLES = [
    {"kind": "video", "label": "Vidéo de la fourmilière", "url": "https://www.youtube-nocookie.com/embed/demo-fourmiliere", "duration_min": 5},
    {"kind": "video", "label": "Vidéo des trains à vapeur", "url": "https://www.youtube-nocookie.com/embed/demo-trains", "duration_min": 5},
    {"kind": "object", "label": "Sa petite voiture rouge (dans le sac)", "duration_min": 10},
    {"kind": "object", "label": "Le cube à tourner", "duration_min": 10},
    {"kind": "topic", "label": "Parler des dinosaures", "duration_min": 5},
    {"kind": "topic", "label": "Parler de son équipe de foot", "duration_min": 5},
    {"kind": "music", "label": "Sa playlist calme", "duration_min": 8},
]

HOW_TO_TALK = {
    "verbal": ["Phrases courtes. Dites ce que vous allez faire avant de le faire.",
               "Voix posée, une consigne à la fois.", "Expliquez le pourquoi en une phrase, sans négocier longtemps."],
    "few_words": ["Deux ou trois mots maximum. Laissez-lui le temps de répondre.",
                  "Montrez du doigt en même temps que vous parlez."],
    "non_verbal": ["Il comprend plus qu'il ne parle : parlez-lui normalement, doucement.",
                   "Utilisez des gestes simples et ses pictogrammes."],
    "pictos": ["Utilisez les pictogrammes de son classeur (dans son sac).",
               "Un pictogramme = une étape. Montrez puis attendez."],
}

LINK_SIGNALS = [
    None, None,  # default: eye contact
    "Il répond quand on dit son prénom", "Il hoche la tête quand on lui parle",
    "Il reste assis à côté de vous", "Il vous tend un objet", "Il répond par oui ou non",
]

IN_MY_WORDS = [
    "Quand je m'énerve, j'ai besoin qu'on me laisse un peu tranquille.",
    "J'aime bien qu'on me prévienne avant de changer de programme.",
    "Si je mets ma capuche, c'est que j'ai besoin de calme.",
    "Je n'aime pas qu'on me touche quand je suis en colère.",
    "Parlez-moi de foot, ça m'aide à penser à autre chose.",
    "Quand il y a trop de bruit, ma tête explose.",
]

ROUTINES = [
    "Goûter à 16 h, il a besoin de manger en rentrant.", "Se couche à 21 h avec sa veilleuse.",
    "Aime savoir le programme de la journée dès le matin.", "Mange lentement, ne pas le presser au repas.",
]

TEAM_NOTES = [
    "Point en réunion d'équipe le mois dernier : les trajets du lundi sont plus difficiles.",
    "Suivi orthophonie le mercredi. Fatigue en fin de semaine.",
    "Projet : travailler l'autonomie dans les transports.",
]


def _soother(key: str) -> dict:
    icon, text = SOOTHERS[key]
    return {"key": key, "text": text, "icon": icon}


def _avoid(key: str) -> dict:
    text, tags = AVOID[key]
    return {"key": key, "text": text, "tags": tags}


def _trigger(key: str) -> dict:
    text, tags = TRIGGERS[key]
    return {"key": key, "text": text, "tags": tags}


def _signs(keys: list[str]) -> list[dict]:
    ordered = sorted(keys, key=SIGN_ORDER.index)
    return [{"key": k, "text": SIGNS[k], "order": i + 1} for i, k in enumerate(ordered)]


# ---------------------------------------------------------------- hand-written demo children
LEO = {
    "first_name": "Léo", "last_initial": "M", "age": 11, "communication_mode": "verbal",
    "dev_age_note": None, "diagnosis_note": "Troubles du comportement · TDAH (fictif)",
    "avatar": "🦊",
    "content": {
        "how_to_talk": "Phrases courtes. Dites ce que vous allez faire avant de le faire.",
        "link_signal": "Il répond quand on dit son prénom",
        "signs": [
            {"key": "taps_thighs", "text": "tapote ses cuisses", "order": 1},
            {"key": "avoids_gaze", "text": "regard fuyant", "order": 2},
            {"key": "repeats_phrase", "text": "répète « c'est injuste »", "order": 3},
            {"key": "stands_up", "text": "se lève", "order": 4},
        ],
        "soothers": [_soother("headphones"), _soother("walk_side"), _soother("special_topic")],
        "avoid": [_avoid("touch_shoulder"), _avoid("calm_down"), _avoid("crowding")],
        "bulle": {"kind": "video", "label": "Vidéo de la fourmilière",
                  "url": "https://www.youtube-nocookie.com/embed/demo-fourmiliere", "duration_min": 5},
        "triggers": [_trigger("waiting_unexplained"), _trigger("loud_noise"), _trigger("court_hearing")],
        "in_my_words": "Quand ça monte, j'ai besoin qu'on me parle doucement et qu'on me laisse mon casque.",
        "routines": "Garde son casque dans la poche avant de son sac. Aime s'asseoir près de la fenêtre.",
        "team_notes": "Audience chez le juge des enfants prévue ce trimestre : vigilance les jours d'après.",
    },
    # (strategy_key, tried, helped) — gives "8/10" and "5/7"
    "forced_stats": [("headphones", 10, 8), ("walk_side", 7, 5), ("special_topic", 3, 2)],
}

NOLAN = {
    "first_name": "Nolan", "last_initial": "B", "age": 9, "communication_mode": "pictos",
    "dev_age_note": "Se comporte plutôt comme un enfant de 6–7 ans",
    "diagnosis_note": "Trouble du spectre de l'autisme (fictif)",
    "avatar": "🐢",
    "content": {
        "how_to_talk": "Utilisez ses pictogrammes (classeur bleu dans son sac). Un pictogramme = une étape.",
        "link_signal": "Il se rapproche de vous ou vous tend un objet",
        "signs": [
            {"key": "covers_ears", "text": "se bouche les oreilles", "order": 1},
            {"key": "rocking", "text": "se balance d'avant en arrière", "order": 2},
            {"key": "bites_sleeve", "text": "mord sa manche", "order": 3},
            {"key": "throws_objects", "text": "jette ce qu'il a dans les mains", "order": 4},
        ],
        "soothers": [_soother("weighted_blanket"), _soother("pictos_sequence"), _soother("fidget")],
        "avoid": [_avoid("eye_contact"), _avoid("touch_surprise"), _avoid("too_many_words")],
        "bulle": {"kind": "object", "label": "Le cube à tourner (poche du siège)", "duration_min": 10},
        "triggers": [_trigger("loud_noise"), _trigger("routine_change"), _trigger("unexpected_touch")],
        "in_my_words": "🖼️ casque · 🖼️ calme · 🖼️ maison (ses pictogrammes préférés)",
        "routines": "Toujours la même place dans le minibus (derrière le chauffeur).",
        "team_notes": "Travail en cours avec l'orthophoniste sur le classeur de communication.",
    },
    "forced_stats": [("weighted_blanket", 6, 5), ("pictos_sequence", 8, 6), ("fidget", 5, 3)],
}


# ---------------------------------------------------------------- generation
def _random_profile(rng: random.Random, used_names: set[str]) -> dict:
    while True:
        first = rng.choice(BOYS if rng.random() < 0.72 else GIRLS)  # DITEP populations are mostly boys
        initial = rng.choice(INITIALS)
        if (first, initial) not in used_names and first not in ("Léo", "Nolan"):
            used_names.add((first, initial))
            break
    age = rng.choices(range(6, 18), weights=[3, 5, 7, 9, 10, 11, 11, 10, 9, 7, 5, 3])[0]
    comm = rng.choices(["verbal", "few_words", "non_verbal", "pictos"], weights=[62, 18, 8, 12])[0]
    n_signs = rng.randint(3, 4)
    signs = rng.sample(SIGN_ORDER, n_signs)
    soothers = rng.sample(list(SOOTHERS), rng.randint(2, 4))
    if comm in ("pictos", "non_verbal") and "pictos_sequence" not in soothers:
        soothers[0] = "pictos_sequence"
    avoid = rng.sample(list(AVOID), rng.randint(1, 3))
    trig_pool = [k for k in TRIGGERS if not (age < 10 and TRIGGERS[k][1][0] == "justice")]
    triggers = rng.sample(trig_pool, rng.randint(2, 3))
    link = rng.choice(LINK_SIGNALS)
    if comm == "non_verbal" and link == "Il répond par oui ou non":
        link = "Il vous tend un objet"
    bulle = dict(rng.choice(BULLES))
    content = {
        "how_to_talk": rng.choice(HOW_TO_TALK[comm]),
        "link_signal": link,
        "signs": _signs(signs),
        "soothers": [_soother(k) for k in soothers],
        "avoid": [_avoid(k) for k in avoid],
        "bulle": bulle,
        "triggers": [_trigger(k) for k in triggers],
        "in_my_words": rng.choice(IN_MY_WORDS) if comm in ("verbal", "few_words") and age >= 8 and rng.random() < 0.45 else None,
        "routines": rng.choice(ROUTINES) if rng.random() < 0.6 else None,
        "team_notes": rng.choice(TEAM_NOTES) if rng.random() < 0.5 else None,
    }
    dev = None
    if rng.random() < 0.25 and age >= 8:
        lo = max(4, age - rng.randint(3, 5))
        dev = f"Se comporte plutôt comme un enfant de {lo}–{lo + 1} ans"
    return {
        "first_name": first, "last_initial": initial, "age": age, "communication_mode": comm,
        "dev_age_note": dev, "diagnosis_note": rng.choice(DIAGNOSES) + " (fictif)", "avatar": None,
        "content": content,
    }


def _occurred_at(rng: random.Random, setting: str, now: datetime) -> datetime:
    day = now - timedelta(days=rng.randint(1, 180))
    if setting in ("ecole", "transport", "structure", "soin"):
        while day.weekday() >= 5:
            day -= timedelta(days=1)
    hours = {
        "transport": [7, 8, 16, 17], "domicile": [7, 18, 19, 20, 21], "ecole": [9, 10, 11, 13, 14, 15],
        "soin": [10, 14, 15], "structure": [10, 11, 13, 14, 15, 16], "sejour": [10, 14, 17, 20],
    }[setting]
    return day.replace(hour=rng.choice(hours), minute=rng.choice([0, 10, 15, 25, 30, 40, 45, 50]), second=0, microsecond=0)


def _narrative(rng: random.Random, name: str, setting: str, signs: list[str], strategies: list[dict], outcome: str) -> str:
    where = {"transport": "Pendant le trajet", "domicile": "À la maison", "ecole": "En classe",
             "soin": "Pendant le soin", "structure": "Sur le groupe", "sejour": "Pendant le séjour"}[setting]
    s = f"{where}, {name} {SIGNS[signs[0]]}"
    if len(signs) > 1:
        s += f", puis {SIGNS[signs[1]]}"
    s += "."
    if strategies:
        tried = " ; ".join(SOOTHERS[x["key"]][1].lower() for x in strategies)
        s += f" L'adulte a essayé : {tried}."
    s += {"deescalated": " C'est redescendu avant la bascule.",
          "tipped": " La situation a basculé, l'adulte a mis les autres enfants à distance.",
          "unknown": " Issue non précisée."}[outcome]
    return s


def generate(db: Session, space: m.Space, validator: m.User, seed: int = SEED) -> dict:
    rng = random.Random(seed)
    now = utcnow()
    used: set = set()
    profiles = [dict(LEO), dict(NOLAN)] + [_random_profile(rng, used) for _ in range(N_CHILDREN - 2)]

    children: list[tuple[m.Child, dict]] = []
    for p in profiles:
        c = m.Child(
            id=new_id(), space_id=space.id, first_name=p["first_name"], last_initial=p["last_initial"], age=p["age"],
            communication_mode=p["communication_mode"], dev_age_note=p["dev_age_note"],
            diagnosis_note=p["diagnosis_note"], external_ref=f"TIL-{len(children) + 1:03d}", avatar=p.get("avatar"),
            created_at=now,
        )
        db.add(c)
        children.append((c, p))
    db.flush()  # no ORM relationships: make sure parents exist before FK children
    for c, p in children:
        db.add(m.Card(
            id=new_id(), space_id=space.id, child_id=c.id, version=1, status="validated",
            validated_by=validator.id, validated_by_name=validator.display_name,
            validated_at=now - timedelta(days=rng.randint(3, 60)), content=p["content"], source="import",
            created_by=validator.id, created_at=now - timedelta(days=60),
        ))
        for aud in ("transport", "camp", "replacement"):
            db.add(m.Consent(id=new_id(), space_id=space.id, child_id=c.id, audience=aud, granted_by=validator.id))

    leo, nolan = children[0][0], children[1][0]

    # ---- incidents
    stats: dict[tuple[str, str], list] = defaultdict(lambda: [0, 0, None])
    incidents: list[m.Incident] = []

    def add_incident(c: m.Child, p: dict, strategies: list[dict], setting: str, others: list[str] | None = None, outcome: str | None = None):
        sign_keys = [s["key"] for s in p["content"]["signs"]]
        n = rng.randint(1, min(3, len(sign_keys)))
        signs = sign_keys[:n]
        trig = [t["key"] for t in rng.sample(p["content"]["triggers"], min(len(p["content"]["triggers"]), rng.randint(1, 2)))]
        if outcome is None:
            helped_any = any(s["helped"] for s in strategies)
            outcome = rng.choices(["deescalated", "tipped", "unknown"], weights=[75, 18, 7] if helped_any else [25, 65, 10])[0]
        at = _occurred_at(rng, setting, now)
        inc = m.Incident(
            id=new_id(), space_id=space.id, child_id=c.id, occurred_at=at, setting=setting,
            location_label=rng.choice(LOCATION[setting]), duration_min=rng.choice([3, 5, 8, 10, 15, 20, 30]),
            intensity=rng.choices([1, 2, 3, 4], weights=[25, 40, 25, 10])[0] if outcome != "tipped" else rng.choice([3, 4]),
            outcome=outcome, triggers=trig, signs=signs, strategies=strategies,
            other_children_involved=bool(others), other_child_ids=others or [],
            adult_wellbeing=rng.choices([1, 2, 3, 4, 5], weights=[5, 15, 35, 30, 15])[0],
            narrative=_narrative(rng, c.first_name, setting, signs, strategies, outcome),
            source="import", reporter_role=REPORTERS[setting], created_at=at,
        )
        incidents.append(inc)
        for s in strategies:
            st = stats[(c.id, s["key"])]
            st[0] += 1
            st[1] += int(s["helped"])
            st[2] = max(st[2] or at, at)

    # Hand-written children: incidents that reproduce the forced stats exactly.
    for c, p in children[:2]:
        plan: list[list[dict]] = []
        per_key = []
        for key, tried, helped in p["forced_stats"]:
            flags = [True] * helped + [False] * (tried - helped)
            rng.shuffle(flags)
            per_key.append((key, flags))
        n_inc = max(t for _, t, _ in p["forced_stats"])
        for i in range(n_inc):
            plan.append([{"key": k, "helped": f[i]} for k, f in per_key if i < len(f)])
        for strategies in plan:
            add_incident(c, p, strategies, rng.choices(SETTINGS, weights=SETTING_WEIGHTS)[0])
    # Pair caution: 3 transport incidents between Léo and Nolan.
    for _ in range(3):
        add_incident(leo, LEO, [{"key": "lower_voice", "helped": rng.random() < 0.5}], "transport", [nolan.id], "tipped")
    for i in range(len(incidents) - 3, len(incidents)):
        incidents[i].narrative = ("Dans le minibus, Léo et Nolan étaient assis côte à côte. Le bruit a gêné Nolan, "
                                  "Léo a haussé le ton. Le chauffeur s'est arrêté et les a séparés.")

    # Other children: fill up to TARGET_INCIDENTS.
    rest = children[2:]
    weights = [rng.uniform(0.3, 2.5) for _ in rest]
    while len(incidents) < TARGET_INCIDENTS:
        c, p = rng.choices(rest, weights=weights)[0]
        own = [s["key"] for s in p["content"]["soothers"]]
        keys = rng.sample(own, rng.randint(1, min(2, len(own))))
        if rng.random() < 0.4:
            keys.append(rng.choice(GENERIC_STRATEGIES))
        strategies = [{"key": k, "helped": rng.random() < (0.72 if k in own else 0.4)} for k in dict.fromkeys(keys)]
        others = None
        if rng.random() < 0.08:
            other = rng.choice(children)[0]
            if other.id != c.id:
                others = [other.id]
        add_incident(c, p, strategies, rng.choices(SETTINGS, weights=SETTING_WEIGHTS)[0], others)

    db.add_all(incidents)
    for (cid, key), (tried, helped, last) in stats.items():
        db.add(m.StrategyStat(space_id=space.id, child_id=cid, strategy_key=key, tried=tried, helped=helped, last_used_at=last))

    # ---- on-call
    db.add_all([
        m.OncallSlot(id=new_id(), space_id=space.id, name="Marc (référent, astreinte jour)", phone="0600000001",
                     weekdays=[0, 1, 2, 3, 4], start_time="07:00", end_time="19:00"),
        m.OncallSlot(id=new_id(), space_id=space.id, name="Claire (astreinte soir et nuit)", phone="0600000002",
                     weekdays=[0, 1, 2, 3, 4, 5, 6], start_time="19:00", end_time="07:00"),
        m.OncallSlot(id=new_id(), space_id=space.id, name="Julien (astreinte week-end)", phone="0600000003",
                     weekdays=[5, 6], start_time="07:00", end_time="19:00"),
        m.OncallSlot(id=new_id(), space_id=space.id, name="Standard DITEP Les Tilleuls", phone="0100000000",
                     weekdays=[], is_fallback=True),
    ])
    db.flush()
    return {"children": len(children), "incidents": len(incidents)}
