"""audit(event, actor, child, meta) — IPs stored only as salted hashes."""
from __future__ import annotations

import hashlib

from fastapi import Request
from sqlalchemy.orm import Session

from .config import get_settings
from .models import AuditLog


def ip_hash(request: Request | None) -> str | None:
    if request is None or request.client is None:
        return None
    salt = get_settings().secret_key
    return hashlib.sha256(f"{salt}:{request.client.host}".encode()).hexdigest()[:32]


def audit(
    db: Session,
    action: str,
    *,
    actor_id: str | None = None,
    space_id: str | None = None,
    child_id: str | None = None,
    meta: dict | None = None,
    request: Request | None = None,
    commit: bool = False,
) -> AuditLog:
    row = AuditLog(
        action=action,
        actor_id=actor_id,
        space_id=space_id,
        child_id=child_id,
        meta=meta or {},
        ip_hash=ip_hash(request),
    )
    db.add(row)
    if commit:
        db.commit()
    return row
