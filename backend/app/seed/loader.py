"""Startup seeding: guidance library + tips (from JSON, if present) and the demo template space."""
from __future__ import annotations

import importlib
import json
import logging
import secrets
from pathlib import Path

from sqlalchemy import select
from sqlalchemy.orm import Session

from .. import models as m
from ..config import get_settings
from ..demo import TEMPLATE_NAME, get_template
from ..security import hash_password

log = logging.getLogger("relais.seed")
SEED_DIR = Path(__file__).resolve().parent
SYSTEM_IDENTIFIER = "system:equipe-demo"

_GC_COLS = {c.name for c in m.GuidanceCard.__table__.columns} - {"id", "extra"}
_TIP_COLS = {c.name for c in m.Tip.__table__.columns} - {"id", "space_id", "created_at"}


def system_user(db: Session) -> m.User:
    u = db.scalar(select(m.User).where(m.User.identifier == SYSTEM_IDENTIFIER))
    if not u:
        u = m.User(identifier=SYSTEM_IDENTIFIER, display_name="Équipe démo",
                   password_hash=hash_password(secrets.token_urlsafe(32)), role_hint="pro")
        db.add(u)
        db.flush()
    return u


def _load_json(name: str) -> list[dict] | None:
    path = SEED_DIR / name
    if not path.exists():
        return None
    try:
        data = json.loads(path.read_text(encoding="utf-8"))
    except Exception as e:  # pragma: no cover
        log.warning("could not read %s: %s", path, e)
        return None
    if isinstance(data, dict):  # tolerate {"cards": [...]} / {"tips": [...]}
        data = next((v for v in data.values() if isinstance(v, list)), [])
    return [d for d in data if isinstance(d, dict)]


def load_library(db: Session) -> int:
    items = _load_json("library.json")
    if not items:
        return 0
    existing = {g.key: g for g in db.scalars(select(m.GuidanceCard)).all()}
    n = 0
    for it in items:
        key = it.get("key") or it.get("id")
        if not key or not it.get("text"):
            continue
        fields = {k: v for k, v in it.items() if k in _GC_COLS}
        fields["key"] = key
        extra = {k: v for k, v in it.items() if k not in _GC_COLS and k not in ("id", "key")}
        g = existing.get(key)
        if g:
            for k, v in fields.items():
                setattr(g, k, v)
            g.extra = extra
        else:
            db.add(m.GuidanceCard(**fields, extra=extra))
        n += 1
    db.flush()
    return n


def load_tips(db: Session) -> int:
    items = _load_json("tips.json")
    if not items:
        return 0
    existing_keys = {k for k in db.scalars(select(m.Tip.key).where(m.Tip.space_id.is_(None))).all() if k}
    existing_texts = set(db.scalars(select(m.Tip.text).where(m.Tip.space_id.is_(None))).all())
    n = 0
    for it in items:
        text = (it.get("text") or "")[:280]
        key = it.get("key") or it.get("id")
        if not text or (key and key in existing_keys) or text in existing_texts:
            continue
        fields = {k: v for k, v in it.items() if k in _TIP_COLS}
        fields.update(text=text, key=key)
        fields.setdefault("status", "validated")
        db.add(m.Tip(space_id=None, **fields))
        n += 1
    db.flush()
    return n


def create_template(db: Session) -> m.Space:
    settings = get_settings()
    sysu = system_user(db)
    space = m.Space(name=TEMPLATE_NAME, kind="demo_template", created_by=sysu.id, is_fictional=True)
    db.add(space)
    db.flush()
    db.add(m.Membership(space_id=space.id, user_id=sysu.id, role="admin"))
    imported = False
    if settings.dataset_path:
        try:
            importer = importlib.import_module("app.seed.importer")
            fn = getattr(importer, "import_dataset", None)
            if fn:
                fn(db, space, settings.dataset_path, validator=sysu)
                imported = True
        except ModuleNotFoundError:
            log.warning("DATASET_PATH set but no importer available; using synthetic generator")
        except Exception:  # pragma: no cover
            log.exception("dataset import failed; using synthetic generator")
            db.rollback()
            load_library(db)
            load_tips(db)
            return _generate_into_new(db)
    if not imported:
        from .generate import generate

        stats = generate(db, space, sysu)
        log.info("demo template generated: %s", stats)
    return space


def _generate_into_new(db: Session) -> m.Space:  # pragma: no cover
    from .generate import generate

    sysu = system_user(db)
    space = m.Space(name=TEMPLATE_NAME, kind="demo_template", created_by=sysu.id, is_fictional=True)
    db.add(space)
    db.flush()
    db.add(m.Membership(space_id=space.id, user_id=sysu.id, role="admin"))
    generate(db, space, sysu)
    return space


def seed_all(db: Session, demo: bool = True) -> None:
    n_lib = load_library(db)
    n_tips = load_tips(db)
    if n_lib or n_tips:
        log.info("library: %d cards, tips: %d new", n_lib, n_tips)
    if demo and not get_template(db):
        create_template(db)
    db.commit()
