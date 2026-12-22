"""Validación previa a publicar: comprueba que los JSON de site/data son coherentes entre sí.

Uso: python -m entes.validate   (código de salida 1 si hay errores)
El flujo de GitHub Actions lo ejecuta antes de hacer commit y desplegar: si falla, no se publica nada
y la web sigue mostrando los últimos datos válidos (con su fecha).
"""
from __future__ import annotations

import json
import sys
from pathlib import Path

from .common import SITE_DATA

REQUIRED = ("league.json", "model.json", "predictions.json", "analysis.json", "history.json",
            "players.json", "reports.json", "status.json")


def _load(d: Path, name: str, errors: list):
    p = d / name
    if not p.exists():
        errors.append(f"falta {name}")
        return None
    try:
        return json.loads(p.read_text(encoding="utf-8"))
    except json.JSONDecodeError as e:
        errors.append(f"{name} no es JSON válido: {e}")
        return None


def check(d: Path = SITE_DATA) -> list[str]:
    errors: list[str] = []
    J = {n: _load(d, n, errors) for n in REQUIRED}
    lg, md, pr = J["league.json"], J["model.json"], J["predictions.json"]
    if lg:
        teams = {t["name"] for t in lg.get("teams", [])}
        if len(teams) < 4:
            errors.append(f"league.json: solo {len(teams)} equipos")
        st = lg.get("standings", [])
        if not st:
            errors.append("league.json: clasificación vacía")
        for s in st:
            if s["team"] not in teams:
                errors.append(f"clasificación: equipo desconocido {s['team']}")
            if s["won"] + s["drawn"] + s["lost"] != s["played"]:
                errors.append(f"clasificación: G+E+P != PJ en {s['team']}")
            if 3 * s["won"] + s["drawn"] + s.get("sanction", 0) != s["points"]:
                errors.append(f"clasificación: puntos incoherentes en {s['team']}")
        mm = lg.get("integrity", {}).get("mismatched_teams", [])
        if mm:
            errors.append(f"la tabla calculada con los partidos no coincide con la oficial: {mm}")
        ids = [m["id"] for m in lg.get("matches", [])]
        if len(ids) != len(set(ids)):
            errors.append("league.json: partidos duplicados")
        for m in lg.get("matches", []):
            if m["status"] in ("played", "admin", "fixed") and (m.get("hg") is None or m.get("ag") is None):
                errors.append(f"partido {m['id']} con estado {m['status']} sin marcador")
            if m.get("hg") is not None and (m["hg"] < 0 or m["ag"] < 0 or m["hg"] > 40 or m["ag"] > 40):
                errors.append(f"partido {m['id']}: marcador fuera de rango")
            fc = m.get("fc")
            if fc and abs(sum(fc["p"]) - 1) > 0.02 + fc.get("pf", 0):
                errors.append(f"partido {m['id']}: probabilidades 1X2 no suman 1")
    if pr:
        tab = pr.get("table", [])
        n = len(tab)
        for r in tab:
            if abs(sum(r["pos_probs"]) - 1) > 1e-3:
                errors.append(f"predicciones: posiciones de {r['team']} no suman 1")
            if not 0 <= r["p_title"] <= r["p_podium"] + 1e-9 <= r.get("p_top5", 1) + 2e-9 <= 1 + 3e-9:
                errors.append(f"predicciones: P(título), P(top 3) y P(top 5) no van de menor a mayor en {r['team']}")
        for k in range(n):
            if abs(sum(r["pos_probs"][k] for r in tab) - 1) > 1e-3:
                errors.append(f"predicciones: la posición {k + 1} no suma 1")
        if pr.get("n_sims", 0) < 10000:
            errors.append(f"predicciones: solo {pr.get('n_sims')} simulaciones")
    if md:
        sp = md.get("sim_params", {})
        nb = len(sp.get("beta", []))
        if nb != 2 + 2 * len(sp.get("teams", [])) or len(sp.get("chol", [])) != nb:
            errors.append("model.json: dimensiones de parámetros incoherentes")
        if lg and set(sp.get("teams", [])) - {t["name"] for t in lg.get("teams", [])}:
            errors.append("model.json: equipos que no están en la liga")
    rp, pl = J["reports.json"], J["players.json"]
    if rp and pl and lg:
        ids = {p["id"] for p in pl.get("players", [])}
        known = {m["id"] for m in lg.get("matches", [])}
        for mid, r in rp.get("matches", {}).items():
            if mid not in known:
                errors.append(f"informes: partido desconocido {mid}")
            if any(x[2] not in ids for x in r["goals"] + r["cards"]) or any(x[0] not in ids for s in r["squads"] for x in s):
                errors.append(f"informes: jugador desconocido en {mid}")
    cal = lg and lg["meta"].get("calendar")
    if cal:
        f = d.parent / cal if d.name == "data" else d / Path(cal).name
        txt = f.read_text(encoding="utf-8") if f.exists() else ""
        if not txt.startswith("BEGIN:VCALENDAR") or not txt.rstrip().endswith("END:VCALENDAR"):
            errors.append("calendario: falta o está incompleto")
    return errors


def main() -> int:
    errs = check()
    for e in errs:
        print("ERROR:", e)
    print("Validación correcta" if not errs else f"{len(errs)} errores: no se publica")
    return 1 if errs else 0


if __name__ == "__main__":
    sys.exit(main())
