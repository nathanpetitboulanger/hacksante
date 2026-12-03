"""POST /spaces/{sid}/import — multipart (profiles, incidents, mapping?) → import report."""
from __future__ import annotations

import json

import yaml
from fastapi import APIRouter, Depends, File, Request, UploadFile
from sqlalchemy.orm import Session

from .. import models as m
from ..audit import audit
from ..db import get_db
from ..security import FULL_ROLES, current_user, http_error, require_member
from ..seed.importer import import_rows, read_table, xlsx_sheets

router = APIRouter(tags=["import"])

MAX_BYTES = 10 * 1024 * 1024


async def _read(f: UploadFile | None) -> tuple[str, bytes] | None:
    if f is None or not f.filename:
        return None
    data = await f.read()
    if len(data) > MAX_BYTES:
        raise http_error(413, "Fichier trop volumineux (10 Mo maximum).", "too_large")
    return f.filename, data


@router.post("/spaces/{sid}/import")
async def import_files(
    sid: str, request: Request,
    profiles: UploadFile | None = File(default=None), incidents: UploadFile | None = File(default=None),
    mapping: UploadFile | None = File(default=None),
    user: m.User = Depends(current_user), db: Session = Depends(get_db),
) -> dict:
    require_member(db, user, sid, FULL_ROLES)
    space = db.get(m.Space, sid)
    pf, inc, mp = await _read(profiles), await _read(incidents), await _read(mapping)
    if not pf and not inc:
        raise http_error(422, "Ajoutez au moins un fichier (profils ou incidents).", "validation_error")
    try:
        override = None
        if mp:
            text = mp[1].decode("utf-8-sig")
            override = json.loads(text) if mp[0].lower().endswith(".json") else yaml.safe_load(text)
        prof_rows: list[dict] = []
        inc_rows: list[dict] = []
        if pf and pf[0].lower().endswith(".xlsx") and not inc:
            prof_rows, inc_rows = xlsx_sheets(*pf)
            if prof_rows == inc_rows:  # single-sheet workbook: it's profiles
                inc_rows = []
        else:
            prof_rows = read_table(*pf) if pf else []
            inc_rows = read_table(*inc) if inc else []
    except Exception as e:  # unreadable file → clear 422 instead of a 500
        raise http_error(422, f"Fichier illisible : {e}", "import_unreadable")
    report = import_rows(db, space, prof_rows, inc_rows, author=user, mapping_override=override,
                         validate_cards=space.is_fictional)
    audit(db, "import", actor_id=user.id, space_id=sid,
          meta={k: v for k, v in report.items() if isinstance(v, int)}, request=request)
    db.commit()
    return report
