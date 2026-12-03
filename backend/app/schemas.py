"""Pydantic inputs + small serializers for outputs."""
from __future__ import annotations

from datetime import date, datetime
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

from . import models as m

RoleHint = Literal["pro", "parent", "transport", "remplacant", "animateur", "autre"]
Audience = Literal["transport", "replacement", "camp", "family"]
Level = Literal["green", "orange", "red"]
CommMode = Literal["verbal", "few_words", "non_verbal", "pictos"]

CONTEXT_TAGS = (
    "nuit_difficile", "douleur_malade", "changement_routine",
    "evenement_familial", "traitement_modifie", "deja_crise",
)


# ---------------------------------------------------------------- auth
class RegisterIn(BaseModel):
    identifier: str = Field(min_length=3, max_length=254)
    display_name: str = Field(min_length=1, max_length=120)
    password: str = Field(min_length=1, max_length=256)
    role_hint: str | None = Field(default=None, max_length=40)

    @field_validator("identifier")
    @classmethod
    def _norm(cls, v: str) -> str:
        v = v.strip().lower()
        if len(v) < 3:
            raise ValueError("identifier too short")
        return v

    @field_validator("display_name")
    @classmethod
    def _strip(cls, v: str) -> str:
        v = v.strip()
        if not v:
            raise ValueError("display_name required")
        return v


class LoginIn(BaseModel):
    identifier: str = Field(min_length=1, max_length=254)
    password: str = Field(min_length=1, max_length=256)

    @field_validator("identifier")
    @classmethod
    def _norm(cls, v: str) -> str:
        return v.strip().lower()


# ---------------------------------------------------------------- spaces
class SpaceIn(BaseModel):
    name: str = Field(min_length=1, max_length=200)


class JoinIn(BaseModel):
    code: str = Field(min_length=4, max_length=12)


class InviteIn(BaseModel):
    role: Literal["staff", "family", "referent"] = "staff"
    max_uses: int = Field(default=10, ge=1, le=500)
    days: int = Field(default=7, ge=1, le=90)


class MemberPatch(BaseModel):
    role: Literal["admin", "referent", "staff", "family", "guest"]


# ---------------------------------------------------------------- children / cards
class ChildIn(BaseModel):
    first_name: str = Field(min_length=1, max_length=80)
    last_initial: str = Field(default="", max_length=4)
    birth_date: date | None = None
    age: int | None = Field(default=None, ge=0, le=30)
    dev_age_note: str | None = Field(default=None, max_length=200)
    communication_mode: CommMode = "verbal"
    diagnosis_note: str | None = Field(default=None, max_length=2000)
    external_ref: str | None = Field(default=None, max_length=80)
    family_user_ids: list[str] | None = None


class ChildPatch(BaseModel):
    first_name: str | None = Field(default=None, min_length=1, max_length=80)
    last_initial: str | None = Field(default=None, max_length=4)
    birth_date: date | None = None
    age: int | None = Field(default=None, ge=0, le=30)
    dev_age_note: str | None = Field(default=None, max_length=200)
    communication_mode: CommMode | None = None
    diagnosis_note: str | None = Field(default=None, max_length=2000)
    family_user_ids: list[str] | None = None


class CardContent(BaseModel):
    model_config = {"extra": "allow"}
    how_to_talk: str | None = None
    link_signal: str | None = None
    signs: list[Any] = []
    soothers: list[Any] = []
    avoid: list[Any] = []
    bulle: dict[str, Any] = {}
    triggers: list[Any] = []
    in_my_words: str | None = None
    routines: str | None = None
    team_notes: str | None = None


class CardIn(BaseModel):
    content: CardContent
    status: Literal["draft", "validated"] = "draft"


class ConsentIn(BaseModel):
    audience: Audience


class ContextIn(BaseModel):
    level: Level
    tags: list[str] = []
    free_text: str | None = Field(default=None, max_length=500)


class PassIn(BaseModel):
    child_ids: list[str] = Field(min_length=1, max_length=20)
    audience: Audience
    duration: Literal["today", "48h", "7d", "revocation"] = "48h"
    include_diagnosis: bool = False


# ---------------------------------------------------------------- serializers
def iso(dt: datetime | date | None) -> str | None:
    if dt is None:
        return None
    if isinstance(dt, datetime):
        return dt.replace(microsecond=0).isoformat() + "Z"
    return dt.isoformat()


def age_of(child: m.Child, today: date | None = None) -> int | None:
    if child.birth_date:
        today = today or date.today()
        b = child.birth_date
        return today.year - b.year - ((today.month, today.day) < (b.month, b.day))
    return child.age


def age_band(age: int | None) -> str | None:
    if age is None:
        return None
    if age <= 6:
        return "4-6"
    if age <= 10:
        return "7-10"
    if age <= 14:
        return "11-14"
    if age <= 17:
        return "15-17"
    return "18+"


def user_out(u: m.User) -> dict:
    return {
        "id": u.id,
        "identifier": u.identifier,
        "display_name": u.display_name,
        "role_hint": u.role_hint,
        "created_at": iso(u.created_at),
    }


def space_out(s: m.Space, role: str | None = None) -> dict:
    return {
        "id": s.id,
        "name": s.name,
        "kind": s.kind,
        "is_fictional": s.is_fictional,
        "role": role,
        "created_at": iso(s.created_at),
    }


def child_out(c: m.Child) -> dict:
    a = age_of(c)
    return {
        "id": c.id,
        "space_id": c.space_id,
        "first_name": c.first_name,
        "last_initial": c.last_initial,
        "display_name": f"{c.first_name} {c.last_initial}.".strip() if c.last_initial else c.first_name,
        "age": a,
        "age_band": age_band(a),
        "birth_date": iso(c.birth_date),
        "dev_age_note": c.dev_age_note,
        "communication_mode": c.communication_mode,
        "diagnosis_note": c.diagnosis_note,
        "external_ref": c.external_ref,
        "avatar": c.avatar,
    }


def card_meta(card: m.Card) -> dict:
    return {
        "id": card.id,
        "child_id": card.child_id,
        "version": card.version,
        "status": card.status,
        "validated_by": card.validated_by,
        "validated_by_name": card.validated_by_name,
        "validated_at": iso(card.validated_at),
        "source": card.source,
        "created_at": iso(card.created_at),
    }


def context_out(n: m.ContextNote) -> dict:
    return {
        "id": n.id,
        "child_id": n.child_id,
        "level": n.level,
        "tags": n.tags or [],
        "free_text": n.free_text,
        "author_name": n.author_name,
        "created_at": iso(n.created_at),
        "expires_at": iso(n.expires_at),
    }
