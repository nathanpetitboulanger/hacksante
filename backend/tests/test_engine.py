"""Runs shared/engine_cases.json against the Python guidance engine.

The same fixtures run against frontend/src/engine/guidance.ts (vitest), so both
implementations stay in sync.
"""

import json
import sys
from pathlib import Path

import pytest

BACKEND = Path(__file__).resolve().parents[1]
ROOT = BACKEND.parent
if str(BACKEND) not in sys.path:
    sys.path.insert(0, str(BACKEND))

from app.engine.guidance import decide, tips_to_cards  # noqa: E402

LIBRARY = json.loads((BACKEND / "app/seed/library.json").read_text(encoding="utf-8"))
TIPS = json.loads((BACKEND / "app/seed/tips.json").read_text(encoding="utf-8"))
CASES = json.loads((ROOT / "shared/engine_cases.json").read_text(encoding="utf-8"))["cases"]


def run_case(case):
    library = LIBRARY if case["library"] == "seed" else case["library"]
    if case.get("tips") == "seed":
        library = library + tips_to_cards(TIPS)
    return decide(case["input"], library, case.get("card"), case.get("stats"), case.get("context"))


@pytest.mark.parametrize("case", CASES, ids=[c["name"] for c in CASES])
def test_engine_case(case):
    out = run_case(case)
    exp = case["expect"]
    keys = ([out["next"]["key"]] if out["next"] else []) + [a["key"] for a in out["alternates"]]

    for k in exp.get("not_in", []):
        assert k not in keys, f"{k} should be excluded, got {keys}"
    for k in exp.get("contains", []):
        assert k in keys, f"{k} should be suggested, got {keys}"
    if "next" in exp:
        assert (out["next"] or {}).get("key") == exp["next"]
    if "safety_active" in exp:
        assert out["safety"]["active"] is exp["safety_active"]
    if "adult_care" in exp:
        assert (out["adult_care"] or {}).get("key") == exp["adult_care"]
    if "why_contains" in exp:
        assert exp["why_contains"] in out["next"]["why"]
    if "link_signal" in exp:
        assert out["link_signal"] == exp["link_signal"]

    snap = exp["snapshot"]
    assert (out["next"] or {}).get("key") == snap["next"]
    assert [a["key"] for a in out["alternates"]] == snap["alternates"]
    assert (out["adult_care"] or {}).get("key") == snap["adult_care"]
    assert out["safety"]["active"] is snap["safety_active"]


def test_library_seed_shape():
    keys = [c["key"] for c in LIBRARY]
    assert len(keys) == len(set(keys)) and len(keys) >= 40
    for c in LIBRARY:
        assert len(c["text"].split()) <= 12, c["key"]
        assert c["status"] == "validated"
    for k in ("pull_over", "call_referent", "call_emergency"):
        assert k in keys
    assert any("adult_care" in c["tags"] for c in LIBRARY)


def test_output_items_have_required_fields():
    out = decide({"age_band": "7-10", "level": "orange", "lien": "yes", "setting": "home"}, LIBRARY)
    for item in [out["next"], *out["alternates"]]:
        assert set(item) == {"key", "text", "subline", "icon", "why", "source"}
