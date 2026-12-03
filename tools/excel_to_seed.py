"""Convert the official hackathon workbook into committed seed JSON (docs/SPEC.md section 5.2).

Usage: python -I tools/excel_to_seed.py <workbook.xlsx> <outdir>

For each sheet, writes <outdir>/<sheet name lowercased>.json:
  - data sheets: array of objects, keys = original French column names,
    values = original cell strings or null, rows in workbook order
    (fully empty rows are skipped, nothing else is transformed);
  - LISEZMOI: array of lines (empty rows kept as "" to preserve paragraphs,
    trailing empty rows dropped).
Prints the row counts and exits non-zero if they differ from the expected ones.
Requires only the standard library and openpyxl.
"""
import json
import os
import sys

import openpyxl

EXPECTED = {
    "jeunes": 78,
    "incidents": 416,
    "evenements": 472,
    "unites": 5,
    "lieux": 13,
    "rythme_hebdomadaire": 166,
    "equipe": 51,
    "calendrier": 217,
    "codes": 88,
    "dictionnaire": 98,
}
README_SHEET = "LISEZMOI"


def cell(value):
    """Keep the original string; the workbook stores every cell as text."""
    if value is None:
        return None
    if isinstance(value, str):
        return value
    # Defensive: a non-text cell would mean the workbook changed; keep it readable.
    return str(value)


def read_table(ws):
    rows = ws.iter_rows(values_only=True)
    header = [cell(h) for h in next(rows)]
    if any(h is None for h in header):
        raise SystemExit(f"sheet {ws.title}: empty column header")
    out = []
    for row in rows:
        if all(c is None for c in row):
            continue
        row = tuple(row) + (None,) * (len(header) - len(row))
        out.append({h: cell(v) for h, v in zip(header, row)})
    return out


def read_lines(ws):
    lines = [cell(r[0]) if r and r[0] is not None else "" for r in ws.iter_rows(values_only=True)]
    while lines and lines[-1] == "":
        lines.pop()
    return lines


def write_json(path, data):
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        json.dump(data, f, ensure_ascii=False, indent=2)
        f.write("\n")


def main(argv):
    if len(argv) != 3:
        print(__doc__, file=sys.stderr)
        return 2
    src, outdir = argv[1], argv[2]
    os.makedirs(outdir, exist_ok=True)
    wb = openpyxl.load_workbook(src, data_only=True, read_only=True)
    counts = {}
    for ws in wb.worksheets:
        name = ws.title.lower()
        data = read_lines(ws) if ws.title == README_SHEET else read_table(ws)
        write_json(os.path.join(outdir, f"{name}.json"), data)
        counts[name] = len(data)
    wb.close()

    errors = []
    for name, expected in EXPECTED.items():
        got = counts.get(name)
        ok = got == expected
        if not ok:
            errors.append(f"{name}: expected {expected}, got {got}")
        print(f"{name:<22} {str(got):>5}  (expected {expected})  {'ok' if ok else 'MISMATCH'}")
    print(f"{'lisezmoi':<22} {counts.get('lisezmoi', 0):>5}  lines")
    extra = sorted(set(counts) - set(EXPECTED) - {README_SHEET.lower()})
    if extra:
        errors.append(f"unexpected sheets: {', '.join(extra)}")
    if errors:
        print("FAILED: " + "; ".join(errors), file=sys.stderr)
        return 1
    print(f"OK: {len(counts)} files written to {outdir}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
