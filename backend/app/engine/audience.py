"""Card field filtering per audience preset — docs/01-product.md §4.2/§4.3.

Audiences:
  full         admin / référent: everything
  staff        structure staff: everything except the diagnosis note
  family       linked family / family pass: everything except team notes
  replacement  remplaçant·e (soin / éducatif): transport + communication, triggers
               (except family/justice ones), routines; diagnosis only if the issuer ticked it
  camp         séjour / animation: transport + routines
  transport    Mot du jour, signal de lien, signaux, apaise, à éviter, bulle, qui appeler

Choices noted for the hackathon: `how_to_talk` and `in_my_words` are shown to every audience
(plain, non-sensitive, directly useful in the moment).
"""
from __future__ import annotations

from typing import Any

AUDIENCES = ("full", "staff", "family", "replacement", "camp", "transport")
PASS_AUDIENCES = ("transport", "replacement", "camp", "family")

CONTENT_FIELDS = (
    "how_to_talk", "link_signal", "signs", "soothers", "avoid", "bulle",
    "triggers", "in_my_words", "routines", "team_notes",
)

_BASE = {"how_to_talk", "link_signal", "signs", "soothers", "avoid", "bulle", "in_my_words"}

CONTENT_BY_AUDIENCE: dict[str, set[str]] = {
    "full": set(CONTENT_FIELDS),
    "staff": set(CONTENT_FIELDS),
    "family": set(CONTENT_FIELDS) - {"team_notes"},
    "replacement": _BASE | {"triggers", "routines"},
    "camp": _BASE | {"routines"},
    "transport": set(_BASE),
}

# Which audiences see the Mot du jour free text and the diagnosis note.
FREE_TEXT_AUDIENCES = {"full", "staff", "family"}
DIAGNOSIS_AUDIENCES = {"full", "family"}
HISTORY_AUDIENCES = {"full", "staff", "family"}

SENSITIVE_TRIGGER_TAGS = {"family", "famille", "justice", "court", "placement"}


def _trigger_is_sensitive(t: Any) -> bool:
    if isinstance(t, dict):
        tags = {str(x).lower() for x in t.get("tags") or []}
        return bool(tags & SENSITIVE_TRIGGER_TAGS)
    return False


def filter_content(content: dict, audience: str) -> dict:
    allowed = CONTENT_BY_AUDIENCE.get(audience, CONTENT_BY_AUDIENCE["transport"])
    out = {k: v for k, v in (content or {}).items() if k in allowed}
    if "triggers" in out and audience not in ("full", "staff", "family"):
        out["triggers"] = [t for t in out["triggers"] or [] if not _trigger_is_sensitive(t)]
    return out


def filter_child(child: dict, audience: str, include_diagnosis: bool = False) -> dict:
    out = dict(child)
    show_diag = audience in DIAGNOSIS_AUDIENCES or (audience == "replacement" and include_diagnosis)
    if not show_diag:
        out.pop("diagnosis_note", None)
    if audience not in ("full", "staff"):
        out.pop("external_ref", None)
    return out


def filter_context(ctx: dict | None, audience: str) -> dict | None:
    if not ctx:
        return ctx
    out = dict(ctx)
    if audience not in FREE_TEXT_AUDIENCES:
        out.pop("free_text", None)
        out.pop("author_name", None)
    return out


def can_see_history(audience: str) -> bool:
    return audience in HISTORY_AUDIENCES
