"""SQLAlchemy models — docs/02-technical.md §4.

IDs are UUID4 strings, timestamps are naive UTC datetimes, JSON columns use SQLite JSON.
Every child-scoped table carries space_id for cheap RBAC filtering.
"""
from __future__ import annotations

from datetime import date, datetime

from sqlalchemy import (
    JSON,
    Boolean,
    Date,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column

from .db import Base, new_id, utcnow


def _id() -> Mapped[str]:
    return mapped_column(String(36), primary_key=True, default=new_id)


# ---------------------------------------------------------------- users & spaces
class User(Base):
    __tablename__ = "users"
    id: Mapped[str] = _id()
    identifier: Mapped[str] = mapped_column(String(254), unique=True, index=True)
    display_name: Mapped[str] = mapped_column(String(120))
    password_hash: Mapped[str] = mapped_column(String(255))
    role_hint: Mapped[str | None] = mapped_column(String(40), nullable=True)
    token_version: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    last_login_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    deleted_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class Space(Base):
    __tablename__ = "spaces"
    id: Mapped[str] = _id()
    name: Mapped[str] = mapped_column(String(200))
    kind: Mapped[str] = mapped_column(String(20))  # demo_template|demo_sandbox|structure|family
    created_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    is_fictional: Mapped[bool] = mapped_column(Boolean, default=False)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    last_active_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class Membership(Base):
    __tablename__ = "memberships"
    __table_args__ = (UniqueConstraint("space_id", "user_id"), Index("ix_memberships_user", "user_id"))
    id: Mapped[str] = _id()
    space_id: Mapped[str] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"))
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    role: Mapped[str] = mapped_column(String(20))  # admin|referent|staff|family|guest
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class InviteCode(Base):
    __tablename__ = "invite_codes"
    id: Mapped[str] = _id()
    space_id: Mapped[str] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), index=True)
    code: Mapped[str] = mapped_column(String(6), unique=True)
    role: Mapped[str] = mapped_column(String(20))  # staff|family
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    uses: Mapped[int] = mapped_column(Integer, default=0)
    max_uses: Mapped[int] = mapped_column(Integer, default=10)
    created_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


# ---------------------------------------------------------------- children & cards
class Child(Base):
    __tablename__ = "children"
    __table_args__ = (Index("ix_children_space", "space_id"),)
    id: Mapped[str] = _id()
    space_id: Mapped[str] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"))
    first_name: Mapped[str] = mapped_column(String(80))
    last_initial: Mapped[str] = mapped_column(String(4), default="")
    birth_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    age: Mapped[int | None] = mapped_column(Integer, nullable=True)
    dev_age_note: Mapped[str | None] = mapped_column(String(200), nullable=True)
    communication_mode: Mapped[str] = mapped_column(String(20), default="verbal")
    diagnosis_note: Mapped[str | None] = mapped_column(Text, nullable=True)  # sensitive
    external_ref: Mapped[str | None] = mapped_column(String(80), nullable=True)
    avatar: Mapped[str | None] = mapped_column(String(40), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class ChildFamily(Base):
    __tablename__ = "child_family"
    child_id: Mapped[str] = mapped_column(ForeignKey("children.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)


class Card(Base):
    __tablename__ = "cards"
    __table_args__ = (Index("ix_cards_child_status_version", "child_id", "status", "version"),)
    id: Mapped[str] = _id()
    space_id: Mapped[str] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), index=True)
    child_id: Mapped[str] = mapped_column(ForeignKey("children.id", ondelete="CASCADE"))
    version: Mapped[int] = mapped_column(Integer, default=1)
    status: Mapped[str] = mapped_column(String(12), default="draft")  # draft|validated
    validated_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    validated_by_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    validated_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    content: Mapped[dict] = mapped_column(JSON, default=dict)
    source: Mapped[str] = mapped_column(String(12), default="manual")  # manual|synthesis|import
    created_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class StrategyStat(Base):
    __tablename__ = "strategy_stats"
    space_id: Mapped[str] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), index=True)
    child_id: Mapped[str] = mapped_column(ForeignKey("children.id", ondelete="CASCADE"), primary_key=True)
    strategy_key: Mapped[str] = mapped_column(String(80), primary_key=True)
    tried: Mapped[int] = mapped_column(Integer, default=0)
    helped: Mapped[int] = mapped_column(Integer, default=0)
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class Consent(Base):
    __tablename__ = "consents"
    id: Mapped[str] = _id()
    space_id: Mapped[str] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), index=True)
    child_id: Mapped[str] = mapped_column(ForeignKey("children.id", ondelete="CASCADE"), index=True)
    audience: Mapped[str] = mapped_column(String(20))  # transport|replacement|camp|family
    granted_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    granted_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class ContextNote(Base):
    """Mot du jour."""

    __tablename__ = "context_notes"
    __table_args__ = (Index("ix_context_child_expires", "child_id", "expires_at"),)
    id: Mapped[str] = _id()
    space_id: Mapped[str] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"))
    child_id: Mapped[str] = mapped_column(ForeignKey("children.id", ondelete="CASCADE"))
    level: Mapped[str] = mapped_column(String(10))  # green|orange|red
    tags: Mapped[list] = mapped_column(JSON, default=list)
    free_text: Mapped[str | None] = mapped_column(Text, nullable=True)
    author_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    author_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime)


# ---------------------------------------------------------------- passes & trips
class Pass(Base):
    __tablename__ = "passes"
    id: Mapped[str] = _id()
    token: Mapped[str] = mapped_column(String(64), unique=True, index=True)
    space_id: Mapped[str] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), index=True)
    child_ids: Mapped[list] = mapped_column(JSON, default=list)
    audience: Mapped[str] = mapped_column(String(20))
    include_diagnosis: Mapped[bool] = mapped_column(Boolean, default=False)
    created_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    expires_at: Mapped[datetime] = mapped_column(DateTime)
    revoked_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    redeemed_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    redeemed_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class Trip(Base):
    __tablename__ = "trips"
    id: Mapped[str] = _id()
    space_id: Mapped[str] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(200))
    date: Mapped[date | None] = mapped_column(Date, nullable=True)
    child_ids: Mapped[list] = mapped_column(JSON, default=list)
    driver_user_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    created_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


# ---------------------------------------------------------------- guidance library
class GuidanceCard(Base):
    __tablename__ = "guidance_cards"
    id: Mapped[str] = _id()
    key: Mapped[str] = mapped_column(String(80), unique=True)
    text: Mapped[str] = mapped_column(String(200))
    subline: Mapped[str | None] = mapped_column(String(200), nullable=True)
    icon: Mapped[str | None] = mapped_column(String(40), nullable=True)
    levels: Mapped[list] = mapped_column(JSON, default=list)
    lien: Mapped[list | str] = mapped_column(JSON, default=lambda: ["any"])  # yes|no|any
    age_bands: Mapped[list] = mapped_column(JSON, default=list)
    settings: Mapped[list] = mapped_column(JSON, default=list)
    tags: Mapped[list] = mapped_column(JSON, default=list)
    conflicts_with: Mapped[list] = mapped_column(JSON, default=list)
    source: Mapped[str] = mapped_column(String(20), default="terrain")  # has_rbpp|terrain|dataset
    source_ref: Mapped[str | None] = mapped_column(String(300), nullable=True)
    status: Mapped[str] = mapped_column(String(12), default="validated")
    weight: Mapped[float] = mapped_column(Float, default=1.0)
    extra: Mapped[dict] = mapped_column(JSON, default=dict)  # any unknown library fields


# ---------------------------------------------------------------- moments & incidents
class Moment(Base):
    __tablename__ = "moments"
    id: Mapped[str] = _id()
    space_id: Mapped[str | None] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), nullable=True, index=True)
    child_id: Mapped[str | None] = mapped_column(String(36), nullable=True, index=True)
    user_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    age_band: Mapped[str | None] = mapped_column(String(10), nullable=True)
    setting: Mapped[str | None] = mapped_column(String(20), nullable=True)
    started_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    ended_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)
    client_id: Mapped[str | None] = mapped_column(String(64), nullable=True, unique=True)


class MomentEvent(Base):
    __tablename__ = "moment_events"
    __table_args__ = (UniqueConstraint("moment_id", "at", "type"),)
    id: Mapped[str] = _id()
    moment_id: Mapped[str] = mapped_column(ForeignKey("moments.id", ondelete="CASCADE"), index=True)
    at: Mapped[datetime] = mapped_column(DateTime)
    # lien|level|card_shown|helped|no_effect|bulle_start|bulle_end|souffle|call|sms|emergency|voice
    type: Mapped[str] = mapped_column(String(20))
    payload: Mapped[dict] = mapped_column(JSON, default=dict)


class Incident(Base):
    __tablename__ = "incidents"
    __table_args__ = (
        Index("ix_incidents_space_occurred", "space_id", "occurred_at"),
        Index("ix_incidents_child", "child_id"),
    )
    id: Mapped[str] = _id()
    space_id: Mapped[str] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"))
    child_id: Mapped[str | None] = mapped_column(ForeignKey("children.id", ondelete="CASCADE"), nullable=True)
    occurred_at: Mapped[datetime] = mapped_column(DateTime)
    setting: Mapped[str | None] = mapped_column(String(20), nullable=True)
    location_label: Mapped[str | None] = mapped_column(String(120), nullable=True)
    duration_min: Mapped[int | None] = mapped_column(Integer, nullable=True)
    intensity: Mapped[int | None] = mapped_column(Integer, nullable=True)  # 1..4
    outcome: Mapped[str] = mapped_column(String(12), default="unknown")  # deescalated|tipped|unknown
    triggers: Mapped[list] = mapped_column(JSON, default=list)
    signs: Mapped[list] = mapped_column(JSON, default=list)
    strategies: Mapped[list] = mapped_column(JSON, default=list)  # [{key, helped}]
    other_children_involved: Mapped[bool] = mapped_column(Boolean, default=False)
    other_child_ids: Mapped[list] = mapped_column(JSON, default=list)  # for pair cautions
    adult_wellbeing: Mapped[int | None] = mapped_column(Integer, nullable=True)
    narrative: Mapped[str | None] = mapped_column(Text, nullable=True)
    source: Mapped[str] = mapped_column(String(12), default="import")  # import|debrief
    moment_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    reported_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    reporter_role: Mapped[str | None] = mapped_column(String(40), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


# ---------------------------------------------------------------- tips & on-call
class Tip(Base):
    __tablename__ = "tips"
    id: Mapped[str] = _id()
    space_id: Mapped[str | None] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), nullable=True, index=True)
    key: Mapped[str | None] = mapped_column(String(80), nullable=True)
    author_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    author_name: Mapped[str | None] = mapped_column(String(120), nullable=True)
    author_badge: Mapped[str | None] = mapped_column(String(120), nullable=True)
    text: Mapped[str] = mapped_column(String(280))
    age_bands: Mapped[list] = mapped_column(JSON, default=list)
    settings: Mapped[list] = mapped_column(JSON, default=list)
    levels: Mapped[list] = mapped_column(JSON, default=list)
    signs: Mapped[list] = mapped_column(JSON, default=list)
    source_url: Mapped[str | None] = mapped_column(String(300), nullable=True)
    status: Mapped[str] = mapped_column(String(12), default="pending")  # pending|validated
    validated_by: Mapped[str | None] = mapped_column(String(36), nullable=True)
    helped_count: Mapped[int] = mapped_column(Integer, default=0)
    created_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)


class TipVote(Base):
    __tablename__ = "tip_votes"
    tip_id: Mapped[str] = mapped_column(ForeignKey("tips.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)


class OncallSlot(Base):
    __tablename__ = "oncall_slots"
    id: Mapped[str] = _id()
    space_id: Mapped[str] = mapped_column(ForeignKey("spaces.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(120))
    phone: Mapped[str] = mapped_column(String(40))
    weekdays: Mapped[list] = mapped_column(JSON, default=list)  # 0=Mon..6=Sun
    start_time: Mapped[str] = mapped_column(String(5), default="00:00")  # HH:MM
    end_time: Mapped[str] = mapped_column(String(5), default="23:59")
    is_fallback: Mapped[bool] = mapped_column(Boolean, default=False)


# ---------------------------------------------------------------- audit
class AuditLog(Base):
    __tablename__ = "audit_log"
    __table_args__ = (Index("ix_audit_space_at", "space_id", "at"),)
    id: Mapped[str] = _id()
    at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
    actor_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    space_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    child_id: Mapped[str | None] = mapped_column(String(36), nullable=True)
    action: Mapped[str] = mapped_column(String(40))
    meta: Mapped[dict] = mapped_column(JSON, default=dict)
    ip_hash: Mapped[str | None] = mapped_column(String(64), nullable=True)


class SchemaVersion(Base):
    __tablename__ = "schema_version"
    version: Mapped[int] = mapped_column(Integer, primary_key=True)
    applied_at: Mapped[datetime] = mapped_column(DateTime, default=utcnow)
