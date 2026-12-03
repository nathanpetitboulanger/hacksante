"""Incident → FHIR R4 Bundle (collection) — docs/02-technical.md §8. Minimal, pseudonymised."""
from __future__ import annotations

from . import models as m
from .schemas import iso

OUTCOME_DISPLAY = {"deescalated": "Désescalade réussie", "tipped": "Bascule en crise", "unknown": "Issue inconnue"}
SETTING_DISPLAY = {"transport": "Transport", "home": "Domicile", "institution": "Structure", "camp": "Séjour", "outdoor": "Extérieur"}
ROLE_RELATED = {"parent", "family"}



def incident_bundle(inc: m.Incident, child: m.Child | None, labels: dict[str, str] | None = None) -> dict:
    labels = labels or {}
    patient_id = child.id if child else f"unknown-{inc.id}"
    patient = {
        "resourceType": "Patient",
        "id": patient_id,
        "identifier": [{"system": "urn:relais:child", "value": patient_id}],
        "name": [{"text": f"{child.first_name} {child.last_initial}.".strip()}] if child else [],
    }
    if child and child.external_ref:
        patient["identifier"].append({"system": "urn:relais:external-ref", "value": child.external_ref})

    reporter_is_family = (inc.reporter_role or "") in ROLE_RELATED
    reporter_id = inc.reported_by or f"reporter-{inc.id}"
    reporter = (
        {"resourceType": "RelatedPerson", "id": reporter_id, "patient": {"reference": f"urn:uuid:{patient_id}"},
         "relationship": [{"text": inc.reporter_role or "family"}]}
        if reporter_is_family else
        {"resourceType": "Practitioner", "id": reporter_id,
         "qualification": [{"code": {"text": inc.reporter_role or "professionnel"}}]}
    )
    encounter = {
        "resourceType": "Encounter", "id": f"enc-{inc.id}", "status": "finished",
        "class": {"system": "http://terminology.hl7.org/CodeSystem/v3-ActCode", "code": "FLD", "display": "field"},
        "subject": {"reference": f"urn:uuid:{patient_id}"},
        "period": {"start": iso(inc.occurred_at)},
        "location": [{"location": {"display": inc.location_label or SETTING_DISPLAY.get(inc.setting or "", inc.setting or "")}}],
        "serviceType": {"text": SETTING_DISPLAY.get(inc.setting or "", inc.setting or "inconnu")},
    }
    components = []
    if inc.intensity is not None:
        components.append({"code": {"text": "intensité (1-4)"}, "valueInteger": inc.intensity})
    if inc.duration_min is not None:
        components.append({"code": {"text": "durée"},
                           "valueQuantity": {"value": inc.duration_min, "unit": "min", "system": "http://unitsofmeasure.org", "code": "min"}})
    components.append({"code": {"text": "issue"}, "valueString": OUTCOME_DISPLAY.get(inc.outcome, inc.outcome)})
    for t in inc.triggers or []:
        components.append({"code": {"text": "déclencheur"}, "valueString": labels.get(t, t)})
    for s in inc.signs or []:
        components.append({"code": {"text": "signe"}, "valueString": labels.get(s, s)})
    if inc.adult_wellbeing is not None:
        components.append({"code": {"text": "bien-être de l'adulte (1-5)"}, "valueInteger": inc.adult_wellbeing})
    observation = {
        "resourceType": "Observation", "id": f"obs-{inc.id}", "status": "final",
        "category": [{"coding": [{"system": "http://terminology.hl7.org/CodeSystem/observation-category",
                                  "code": "social-history", "display": "Social History"}]}],
        "code": {"text": "Épisode de comportement-problème"},
        "subject": {"reference": f"urn:uuid:{patient_id}"},
        "encounter": {"reference": f"urn:uuid:enc-{inc.id}"},
        "effectiveDateTime": iso(inc.occurred_at),
        "performer": [{"reference": f"urn:uuid:{reporter_id}"}],
        "component": components,
    }
    if inc.narrative:
        observation["note"] = [{"text": inc.narrative}]
    procedures = [
        {
            "resourceType": "Procedure", "id": f"proc-{inc.id}-{i}", "status": "completed",
            "code": {"coding": [{"system": "urn:relais:strategy", "code": s.get("key")}],
                     "text": labels.get(s.get("key"), s.get("key"))},
            "subject": {"reference": f"urn:uuid:{patient_id}"},
            "encounter": {"reference": f"urn:uuid:enc-{inc.id}"},
            "outcome": {"text": "a aidé" if s.get("helped") else "sans effet"},
        }
        for i, s in enumerate(inc.strategies or []) if isinstance(s, dict)
    ]
    resources = [patient, reporter, encounter, observation, *procedures]
    return {
        "resourceType": "Bundle",
        "id": f"incident-{inc.id}",
        "type": "collection",
        "timestamp": iso(inc.created_at),
        "entry": [{"fullUrl": f"urn:uuid:{r['id']}", "resource": r} for r in resources],
    }
