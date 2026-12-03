"""Dataset importer (docs/02-technical.md §7): CSV / JSON / XLSX → children, cards, incidents.

- read_table(name, data) → list[dict] rows (XLSX: first sheet, or sheets named like profils/incidents)
- mapping.yaml maps source columns to fields; vocab.yaml normalises free text to keys
- import_rows(db, space, profiles, incidents, ...) → report
- after import: strategy_stats recomputed, a card synthesised for every child that has none
- import_dataset(db, space, path, validator) is used at startup when DATASET_PATH is set
"""
from __future__ import annotations

import csv
import io
import json
import re
import unicodedata
from collections import defaultdict
from datetime import datetime
from pathlib import Path

import yaml
from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from .. import models as m
from ..db import utcnow

SEED_DIR = Path(__file__).resolve().parent
SPLIT_RE = re.compile(r"[;|\n]+")


# ---------------------------------------------------------------- helpers
def norm(s) -> str:
    s = unicodedata.normalize("NFKD", str(s or "")).encode("ascii", "ignore").decode().lower().strip()
    return re.sub(r"\s+", " ", s)


def header_key(s) -> str:
    return re.sub(r"[^a-z0-9]+", "_", norm(s)).strip("_")


def slug(s: str) -> str:
    return header_key(s)[:60] or "item"


def load_yaml(name: str) -> dict:
    return yaml.safe_load((SEED_DIR / name).read_text(encoding="utf-8")) or {}


def merge_mapping(base: dict, override: dict | None) -> dict:
    out = {k: dict(v) for k, v in base.items()}
    for section, fields in (override or {}).items():
        if not isinstance(fields, dict):
            continue
        sec = out.setdefault(section, {})
        for field, spec in fields.items():
            if isinstance(spec, str):  # shorthand: field: "Source column"
                spec = {"columns": [spec]}
            elif isinstance(spec, list):
                spec = {"columns": spec}
            sec[field] = {**sec.get(field, {}), **spec}
    return out


# ---------------------------------------------------------------- reading
def read_table(name: str, data: bytes, sheet_hint: str | None = None) -> list[dict]:
    lower = (name or "").lower()
    if lower.endswith(".json"):
        obj = json.loads(data.decode("utf-8-sig"))
        if isinstance(obj, dict):
            obj = obj.get(sheet_hint) if sheet_hint and isinstance(obj.get(sheet_hint), list) else \
                next((v for v in obj.values() if isinstance(v, list)), [])
        return [r for r in obj if isinstance(r, dict)]
    if lower.endswith((".xlsx", ".xlsm")):
        from openpyxl import load_workbook

        wb = load_workbook(io.BytesIO(data), read_only=True, data_only=True)
        ws = wb.worksheets[0]
        if sheet_hint:
            for s in wb.worksheets:
                if sheet_hint in norm(s.title):
                    ws = s
                    break
        rows = list(ws.iter_rows(values_only=True))
        if not rows:
            return []
        headers = [str(h) if h is not None else f"col{i}" for i, h in enumerate(rows[0])]
        return [dict(zip(headers, r)) for r in rows[1:] if any(v not in (None, "") for v in r)]
    text = data.decode("utf-8-sig", errors="replace")
    try:
        dialect = csv.Sniffer().sniff(text[:4096], delimiters=";,\t")
    except csv.Error:
        dialect = csv.excel
        dialect.delimiter = ";" if text[:1000].count(";") > text[:1000].count(",") else ","
    return [dict(r) for r in csv.DictReader(io.StringIO(text), dialect=dialect)]


def xlsx_sheets(name: str, data: bytes) -> tuple[list[dict], list[dict]]:
    """Single workbook with 2 sheets → (profiles, incidents)."""
    return read_table(name, data, "profil"), read_table(name, data, "incident")


# ---------------------------------------------------------------- mapping
class Mapper:
    def __init__(self, mapping: dict, vocab: dict):
        self.mapping = mapping
        self.vocab = {cat: [(k, [norm(s) for s in syns or []]) for k, syns in (d or {}).items()] for cat, d in vocab.items()}
        self.unmapped: dict[str, set] = defaultdict(set)
        self.missing_columns: set[str] = set()

    def column_for(self, section: str, field: str, headers: list[str]) -> str | None:
        spec = self.mapping.get(section, {}).get(field) or {}
        hk = {header_key(h): h for h in headers}
        for c in spec.get("columns") or []:
            if header_key(c) in hk:
                return hk[header_key(c)]
        return None

    def match_vocab(self, cat: str, value: str) -> str | None:
        v = norm(value)
        for key, syns in self.vocab.get(cat, []):
            if v == key or any(s and s in v for s in syns):
                return key
        return None

    def items(self, cat: str, raw, field: str) -> list[tuple[str, str]]:
        """→ [(key, original text)]"""
        out = []
        for part in SPLIT_RE.split(str(raw or "")):
            part = part.strip(" .,-")
            if not part:
                continue
            key = self.match_vocab(cat, part)
            if not key:
                self.unmapped[field].add(part[:80])
                key = slug(part)
            if key not in [k for k, _ in out]:
                out.append((key, part))
        return out

    def value(self, section: str, field: str, row: dict, cols: dict[str, str | None]):
        spec = self.mapping.get(section, {}).get(field) or {}
        col = cols.get(field)
        raw = row.get(col) if col else None
        if raw is None or (isinstance(raw, str) and not raw.strip()):
            return spec.get("default")
        if spec.get("vocab"):
            return self.items(spec["vocab"], raw, field)
        if spec.get("enum_map"):
            nv = norm(raw)
            em = {norm(k): v for k, v in spec["enum_map"].items()}
            if nv in em:
                return em[nv]
            for k, v in em.items():
                if k and k in nv:
                    return v
            self.unmapped[field].add(str(raw)[:80])
            return spec.get("default")
        if spec.get("date_format"):
            if isinstance(raw, datetime):
                return raw
            s = str(raw).strip()
            for fmt in spec["date_format"]:
                try:
                    return datetime.strptime(s, fmt)
                except ValueError:
                    pass
            try:
                return datetime.fromisoformat(s.replace("Z", "+00:00")).replace(tzinfo=None)
            except ValueError:
                self.unmapped[field].add(s[:40])
                return None
        t = spec.get("transform")
        if t == "int":
            try:
                return int(float(str(raw).replace(",", ".").split()[0]))
            except (ValueError, IndexError):
                return None
        if t == "bool":
            return norm(raw) in ("1", "oui", "yes", "true", "vrai", "x")
        if t == "initial":
            return str(raw).strip()[:1].upper()
        return str(raw).strip()


# ---------------------------------------------------------------- import
def _labels(db: Session) -> dict[str, str]:
    labels = {g.key: g.text for g in db.scalars(select(m.GuidanceCard)).all()}
    try:
        from . import generate as g

        labels.update({k: v[1] for k, v in g.SOOTHERS.items()})
        labels.update({k: v[0] for k, v in g.AVOID.items()})
        labels.update({k: v[0] for k, v in g.TRIGGERS.items()})
        labels.update(dict(g.SIGNS))
    except Exception:  # pragma: no cover
        pass
    return labels


def import_rows(db: Session, space: m.Space, profiles: list[dict], incidents: list[dict], *,
                author: m.User, mapping_override: dict | None = None, validate_cards: bool = False) -> dict:
    mapping = merge_mapping(load_yaml("mapping.yaml"), mapping_override)
    mp = Mapper(mapping, load_yaml("vocab.yaml"))
    labels = _labels(db)
    report = {"profiles_read": len(profiles), "children_created": 0, "children_updated": 0, "profiles_skipped": 0,
              "incidents_read": len(incidents), "incidents_created": 0, "incidents_skipped": 0, "cards_synthesized": 0}
    now = utcnow()

    existing = db.scalars(select(m.Child).where(m.Child.space_id == space.id)).all()
    by_ref = {c.external_ref: c for c in existing if c.external_ref}
    by_name = {norm(c.first_name): c for c in existing}
    card_items: dict[str, dict] = {}

    # ---- profiles
    if profiles:
        headers = list(profiles[0].keys())
        pcols = {f: mp.column_for("profiles", f, headers) for f in mapping.get("profiles", {})}
        if not pcols.get("first_name"):
            mp.missing_columns.add("profiles.first_name")
        for row in profiles:
            val = lambda f: mp.value("profiles", f, row, pcols)  # noqa: E731
            first = val("first_name")
            if not first:
                report["profiles_skipped"] += 1
                continue
            ref = val("external_ref")
            ref = str(ref) if ref not in (None, "") else None
            child = by_ref.get(ref) if ref else by_name.get(norm(first))
            fields = {"first_name": str(first)[:80], "last_initial": val("last_initial") or "",
                      "birth_date": (val("birth_date").date() if isinstance(val("birth_date"), datetime) else None),
                      "age": val("age"), "dev_age_note": val("dev_age_note"),
                      "communication_mode": val("communication_mode") or "verbal",
                      "diagnosis_note": val("diagnosis_note"), "external_ref": ref}
            if fields["age"] is not None and not (0 <= fields["age"] <= 30):
                fields["age"] = None
            if child:
                for k, v in fields.items():
                    if v not in (None, ""):
                        setattr(child, k, v)
                report["children_updated"] += 1
            else:
                child = m.Child(space_id=space.id, **fields)
                db.add(child)
                db.flush()
                report["children_created"] += 1
            if ref:
                by_ref[ref] = child
            by_name[norm(first)] = child
            content = {}
            for f in ("how_to_talk", "link_signal", "routines", "in_my_words"):
                if val(f):
                    content[f] = val(f)
            for f, cat in (("soothers", "strategies"), ("avoid", "avoid"), ("triggers", "triggers"), ("signs", "signs")):
                items = val(f) or []
                if f == "soothers":
                    content[f] = [{"key": k, "text": labels.get(k, t)} for k, t in items]
                elif f == "avoid":
                    content[f] = [{"key": k, "text": labels.get(k, t), "tags": [k]} for k, t in items]
                elif f == "signs":
                    content[f] = [{"key": k, "text": labels.get(k, t), "order": i + 1} for i, (k, t) in enumerate(items)]
                else:
                    content[f] = [{"key": k, "text": labels.get(k, t)} for k, t in items]
            card_items[child.id] = content

    # ---- incidents
    touched: set[str] = set()
    if incidents:
        headers = list(incidents[0].keys())
        icols = {f: mp.column_for("incidents", f, headers) for f in mapping.get("incidents", {})}
        for row in incidents:
            val = lambda f: mp.value("incidents", f, row, icols)  # noqa: E731
            ref = val("child_ref")
            child = by_ref.get(str(ref)) if ref not in (None, "") else None
            if not child and val("child_name"):
                child = by_name.get(norm(val("child_name")))
            occurred = val("occurred_at")
            if not child or not isinstance(occurred, datetime):
                report["incidents_skipped"] += 1
                continue
            t = val("time")
            if t and occurred.hour == 0 and occurred.minute == 0:
                mt = re.match(r"(\d{1,2})[:hH](\d{2})?", str(t))
                if mt:
                    occurred = occurred.replace(hour=int(mt.group(1)) % 24, minute=int(mt.group(2) or 0))
            helped = [k for k, _ in val("strategies_helped") or []]
            no_eff = [k for k, _ in val("strategies_no_effect") or []]
            tried = [k for k, _ in val("strategies_tried") or []]
            strategies = {k: True for k in helped}
            for k in no_eff + tried:
                strategies.setdefault(k, False)
            intensity = val("intensity")
            if intensity is not None:
                intensity = max(1, min(4, intensity))
            wb = val("adult_wellbeing")
            db.add(m.Incident(
                space_id=space.id, child_id=child.id, occurred_at=occurred, setting=val("setting"),
                location_label=val("location_label"), duration_min=val("duration_min"), intensity=intensity,
                outcome=val("outcome") or "unknown", triggers=[k for k, _ in val("triggers") or []],
                signs=[k for k, _ in val("signs") or []],
                strategies=[{"key": k, "helped": h} for k, h in strategies.items()],
                other_children_involved=bool(val("other_children_involved")),
                adult_wellbeing=wb if wb and 1 <= wb <= 5 else None,
                narrative=val("narrative"), source="import", reporter_role=val("reporter_role"),
                created_at=now,
            ))
            touched.add(child.id)
            report["incidents_created"] += 1
    db.flush()

    # ---- strategy stats (recomputed for touched children) + cards
    affected = touched | set(card_items)
    if affected:
        recompute_stats(db, space.id, list(affected))
        from ..routers.synthesis import synthesize_card
        from ..services import latest_card

        for cid in affected:
            child = db.get(m.Child, cid)
            if latest_card(db, cid) is None:
                if card_items.get(cid):
                    db.add(m.Card(space_id=space.id, child_id=cid, version=1, status="draft",
                                  content=card_items[cid], source="import", created_by=author.id, created_at=now))
                    db.flush()
                synthesize_card(db, child, author, validate=validate_cards)
                db.flush()
                report["cards_synthesized"] += 1

    report["unmapped_values"] = {k: sorted(v)[:50] for k, v in mp.unmapped.items()}
    report["missing_columns"] = sorted(mp.missing_columns)
    return report


def recompute_stats(db: Session, space_id: str, child_ids: list[str]) -> None:
    db.execute(delete(m.StrategyStat).where(m.StrategyStat.child_id.in_(child_ids)))
    agg: dict[tuple[str, str], list] = defaultdict(lambda: [0, 0, None])
    for i in db.scalars(select(m.Incident).where(m.Incident.child_id.in_(child_ids))).all():
        for s in i.strategies or []:
            if isinstance(s, dict) and s.get("key"):
                a = agg[(i.child_id, s["key"])]
                a[0] += 1
                a[1] += int(bool(s.get("helped")))
                a[2] = max(a[2] or i.occurred_at, i.occurred_at)
    for (cid, key), (tried, helped, last) in agg.items():
        db.add(m.StrategyStat(space_id=space_id, child_id=cid, strategy_key=key, tried=tried, helped=helped, last_used_at=last))
    db.flush()


def import_dataset(db: Session, space: m.Space, path: str, validator: m.User) -> dict:
    """Startup import from DATASET_PATH (a directory with profiles.* / incidents.*, or one workbook)."""
    p = Path(path)
    files = [p] if p.is_file() else sorted(x for x in p.iterdir() if x.suffix.lower() in (".csv", ".json", ".xlsx"))
    profiles: list[dict] = []
    incidents: list[dict] = []
    for f in files:
        data = f.read_bytes()
        n = norm(f.stem)
        if f.suffix.lower() == ".xlsx" and len(files) == 1:
            profiles, incidents = xlsx_sheets(f.name, data)
        elif "incident" in n or "rapport" in n or "evenement" in n:
            incidents += read_table(f.name, data)
        else:
            profiles += read_table(f.name, data)
    if not profiles and not incidents:
        raise ValueError(f"no dataset files found in {path}")
    override = None
    for cand in ("mapping.yaml", "mapping.yml", "mapping.json"):
        if p.is_dir() and (p / cand).exists():
            override = yaml.safe_load((p / cand).read_text(encoding="utf-8"))
    return import_rows(db, space, profiles, incidents, author=validator, mapping_override=override, validate_cards=True)
