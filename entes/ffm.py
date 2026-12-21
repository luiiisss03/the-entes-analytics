"""Importador de las exportaciones 'Excel' de la Federación (NFG/Novanet).

La Federación exige login y su robots.txt prohíbe el acceso automatizado, por lo que NO se
consulta de forma automática. Los ficheros exportados manualmente (Calendario.xls,
Clasificacion_Excel.xls, TablaCruzada.xls) se dejan en imports/ffm/ y se procesan aquí.
Son tablas HTML con extensión .xls.
"""
from __future__ import annotations

import re
from pathlib import Path

from bs4 import BeautifulSoup

from .common import IMPORTS, clean, decode, parse_date


def _soup(path: Path) -> BeautifulSoup:
    return BeautifulSoup(decode(path.read_bytes()), "html.parser")


def _cells(tr):
    return [clean(td.get_text(" ")) for td in tr.find_all(["td", "th"])]


def parse_calendar(path: Path) -> list[dict]:
    out, rnd, date = [], None, None
    for tr in _soup(path).find_all("tr"):
        c = _cells(tr)
        txt = " ".join(c)
        m = re.match(r"Jornada (\d+) \((\d{2}-\d{2}-\d{4})\)", txt)
        if m:
            rnd, date = int(m.group(1)), parse_date(m.group(2))
            continue
        c = [x for x in c if x != ""]
        if rnd and len(c) >= 3 and c[1] == "-":
            away = re.sub(r"\s*Retirado\s*$", "", c[2])
            out.append({"round": rnd, "date": date, "home": c[0], "away": away,
                        "retired_flag": "Retirado" in c[2] or "Retirado" in c[0]})
    return out


def parse_classification(path: Path) -> dict:
    # las notas de incidencia (incomparecencias) vienen dentro de comentarios HTML
    raw = re.sub(r"<!--\s*(<tr>.*?</tr>)\s*-->", r"\1", decode(path.read_bytes()), flags=re.S)
    soup = BeautifulSoup(raw, "html.parser")
    res = {"round": None, "date": None, "results": [], "standings": [], "retired": []}
    section = "results"
    last = None
    for tr in soup.find_all("tr"):
        c = _cells(tr)
        txt = " ".join(c)
        m = re.match(r"Jornada (\d+) \((\d{2}-\d{2}-\d{4})\)", txt)
        if m:
            res["round"], res["date"] = int(m.group(1)), parse_date(m.group(2))
            continue
        if txt.startswith("Equipos Retirados"):
            section = "retired"
            continue
        if txt.startswith("Equipos"):
            if section == "results":
                section = "standings"
            continue
        if section == "results":
            sm = [x for x in c if x != ""]
            if len(sm) >= 3 and re.fullmatch(r"\d+ - \d+", sm[1]):
                hg, ag = (int(x) for x in sm[1].split(" - "))
                last = {"home": sm[0], "away": sm[2], "hg": hg, "ag": ag, "note": None}
                res["results"].append(last)
            elif last and len(txt) > 60:
                last["note"] = txt
        elif len(c) >= 11 and c[0].isdigit():
            row = {"pos": int(c[0]), "team": c[1], "points": int(float(c[2])), "played": int(c[3]),
                   "won": int(c[4]), "drawn": int(c[5]), "lost": int(c[6]), "gf": int(c[7]), "ga": int(c[8])}
            if section == "standings":
                row["form"] = c[9].split()
                row["sanction"] = int(c[10] or 0)
                res["standings"].append(row)
            else:
                res["retired"].append(row)
    return res


def parse_crosstable(path: Path) -> list[dict]:
    rows = [_cells(tr) for tr in _soup(path).find_all("tr")]
    header = rows[0][2:]
    out = []
    for r in rows[1:]:
        home = r[0]
        for away, val in zip(header, r[1:]):
            if away == home:
                continue
            m = re.fullmatch(r"(\d+)\s*-\s*(\d+)", val)
            if m:
                out.append({"home": home, "away": away, "hg": int(m.group(1)), "ag": int(m.group(2))})
            elif val.lower() == "anulado":
                out.append({"home": home, "away": away, "hg": None, "ag": None, "status": "void"})
    return out


def load_imports(folder: Path | None = None) -> dict:
    folder = folder or (IMPORTS / "ffm")
    data = {"files": {}}
    for name, fn, key in (("Calendario", parse_calendar, "calendar"),
                          ("Clasificacion", parse_classification, "classification"),
                          ("TablaCruzada", parse_crosstable, "crosstable")):
        files = sorted(folder.glob(f"{name}*.xls"), key=lambda p: p.stat().st_mtime)
        if files:
            data[key] = fn(files[-1])
            data["files"][key] = files[-1].name
    return data
