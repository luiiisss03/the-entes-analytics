"""Normalización: une Ayuntamiento + Federación en un modelo de liga único y etiqueta cada partido.

Estados de partido:
  played     disputado, resultado deportivo (se usa para estimar el modelo)
  admin      resultado oficial administrativo (retirada, incomparecencia, alineación indebida):
             cuenta en la clasificación, NO se usa para estimar fuerzas
  void       jornada pasada sin resultado (p. ej. 'Anulado'): no cuenta ni se simula (configurable)
  fixed      pendiente pero con resultado ya determinado (rival retirado -> 3-0)
  scheduled  pendiente, se simula
"""
from __future__ import annotations

import re

from .common import Names, clean, is_retired, now, short_name

ADMIN_TYPES = ("INCOMPARECENCIA", "NO PRESENTADO", "ALINEACION INDEBIDA", "RETIRAD")


def season_bounds(season: str) -> tuple[str, str]:
    y = int(season[:4])
    return f"{y}-08-01", f"{y + 1}-07-31"


def build_names(cfg: dict, comps: list[dict]) -> Names:
    canonical = []
    for c in comps:
        canonical += list(c.get("team_codes", {}).keys())
        canonical += [s["team"] for s in c.get("standings", [])]
    names = Names(cfg["aliases"], canonical)
    return names


def build_season(cfg: dict, comp: dict, season: str, names: Names, ffm: dict | None = None,
                 current: bool = False, all_club_sanctions: list[dict] | None = None) -> dict:
    """Devuelve {teams, matches, standings, ...} con nombres canónicos."""
    lo, hi = season_bounds(season)
    today = now().date().isoformat()
    sanctions = [s for s in (all_club_sanctions or []) if lo <= (s.get("date") or "") <= hi
                 and re.search(r"GR\.?\s*\"?A\"?", s.get("competition", ""))]
    sanctions = [{**s, "team": names(s["team"])} for s in sanctions]

    # --- partidos de la web del Ayuntamiento
    matches: dict[tuple, dict] = {}
    for m in comp["matches"] + comp.get("current_round_matches", []):
        k = (m["round"], names(m["home"]), names(m["away"]))
        prev = matches.get(k, {"hg": None, "ag": None, "time": None, "venue": None, "acta_id": None})
        merged = {**prev, **{kk: v for kk, v in m.items() if v is not None}}
        merged.update(home=k[1], away=k[2], source="ayto")
        matches[k] = merged

    # --- calendario completo de la Federación (solo temporada actual)
    ffm_notes = {}
    if current and ffm:
        for f in ffm.get("calendar", []):
            k = (f["round"], names(f["home"]), names(f["away"]))
            if k not in matches:
                matches[k] = {"round": f["round"], "home": k[1], "away": k[2], "hg": None, "ag": None,
                              "date": f["date"], "time": None, "venue": None, "acta_id": None, "source": "ffm"}
            else:
                matches[k].setdefault("date", f["date"])
        cl = ffm.get("classification") or {}
        for r in cl.get("results", []):
            if r.get("note"):
                ffm_notes[(cl.get("round"), names(r["home"]), names(r["away"]))] = r["note"]

    last_played_round = max([m["round"] for m in matches.values() if m.get("hg") is not None] or [0])
    teams = sorted({t for k in matches for t in k[1:]})
    retired = {t for t in teams if is_retired(t)}

    out = []
    overrides = cfg.get("overrides", {}).get("match_status", {})
    for (rnd, h, a), m in sorted(matches.items()):
        m = dict(m)
        played = m.get("hg") is not None and m.get("ag") is not None
        reason = None
        if (h in retired or a in retired) and played:
            # solo es administrativo si el marcador es el adjudicado (3-0 contra el retirado);
            # los partidos realmente disputados antes de la retirada sí informan al modelo
            s_ = cfg["model"]["retired_opponent_score"]
            awarded = (m["hg"], m["ag"]) == ((s_[1], s_[0]) if h in retired else (s_[0], s_[1]))
            reason = "Equipo retirado" if awarded else None
            m["retired_involved"] = True
        for s in sanctions:
            if s["round"] == rnd and s["team"] in (h, a) and any(t in s["type"].upper() for t in ADMIN_TYPES):
                reason = f"{s['type'].capitalize()} ({short_name(s['team'])})"
        note = ffm_notes.get((rnd, h, a))
        if note and re.search(r"no pudo disputarse|incomparecencia|no comparec", note, re.I):
            reason = reason or "Incomparecencia"
            m["note"] = note
        if played:
            m["status"] = "admin" if reason else "played"
        elif rnd <= last_played_round and (m.get("date") or "9999") < today:
            m["status"] = "void"
            reason = reason or "Sin resultado oficial (anulado o pendiente)"
        elif h in retired or a in retired:
            m["status"] = "fixed"
            s = cfg["model"]["retired_opponent_score"]
            m["hg"], m["ag"] = (s[1], s[0]) if h in retired else (s[0], s[1])
        else:
            m["status"] = "scheduled"
        key = f"{rnd}:{h}:{a}"
        if key in overrides:
            m.update(overrides[key])
        m["admin_reason"] = reason
        m["id"] = f"{season[:4]}-{rnd:02d}-{short_name(h)[:3]}{short_name(a)[:3]}".replace(" ", "")
        out.append(m)

    standings = [{**s, "team": names(s["team"])} for s in comp.get("standings", [])]
    by_round = {int(r): [{**s, "team": names(s["team"])} for s in rows]
                for r, rows in (comp.get("standings_by_round") or {}).items()}
    fair = {names(f["team"]): f["points"] for f in comp.get("fair_play", [])}
    return {
        "season": season, "code": comp["code"], "teams": teams, "retired": sorted(retired),
        "matches": out, "standings": standings, "standings_by_round": by_round,
        "last_played_round": last_played_round, "club_sanctions": sanctions,
        "player_sanctions": comp.get("player_sanctions", []), "fair_play": fair,
        "team_codes": {names(k): v for k, v in comp.get("team_codes", {}).items()},
    }


def compare_sources(season: dict, ffm: dict, names: Names) -> list[dict]:
    """Discrepancias entre la clasificación del Ayuntamiento y la exportación de la Federación."""
    out = []
    cl = (ffm or {}).get("classification")
    if not cl:
        return out
    ayto = {s["team"]: s for s in season["standings"]}
    if cl.get("round") != season["last_played_round"]:
        out.append({"kind": "desfase", "msg": f"La exportación de la Federación es de la jornada {cl.get('round')}; "
                    f"el Ayuntamiento va por la {season['last_played_round']}. Sube una exportación nueva."})
        return out
    for row in cl["standings"] + cl.get("retired", []):
        t = names(row["team"])
        a = ayto.get(t)
        if not a:
            continue
        diffs = []
        for f, lab in (("points", "Pts"), ("played", "PJ"), ("won", "G"), ("drawn", "E"), ("lost", "P"),
                       ("gf", "GF"), ("ga", "GC")):
            if f in row and row[f] != a.get(f):
                diffs.append(f"{lab}: Ayto {a.get(f)} · FFM {row[f]}")
        if row.get("sanction", 0) and abs(row["sanction"]) != abs(a.get("sanction", 0)):
            diffs.append(f"Sanción: Ayto {a.get('sanction', 0)} · FFM -{row['sanction']}")
        if diffs:
            out.append({"kind": "clasificacion", "team": t, "msg": "; ".join(diffs)})
    # resultados
    ay = {(m["home"], m["away"]): m for m in season["matches"] if m.get("hg") is not None}
    for x in ffm.get("crosstable", []):
        h, a = names(x["home"]), names(x["away"])
        m = ay.get((h, a))
        if m and x.get("hg") is not None and m["status"] in ("played", "admin") and (m["hg"], m["ag"]) != (x["hg"], x["ag"]):
            out.append({"kind": "resultado", "team": h,
                        "msg": f"J{m['round']} {short_name(h)}–{short_name(a)}: Ayto {m['hg']}-{m['ag']} · FFM {x['hg']}-{x['ag']}"})
    return out


def compute_table(matches: list[dict], teams: list[str], cfg: dict, deductions: dict | None = None) -> list[dict]:
    """Clasificación calculada a partir de partidos (para verificar contra la oficial)."""
    p = cfg["points"]
    t = {x: dict(team=x, played=0, won=0, drawn=0, lost=0, gf=0, ga=0, points=0) for x in teams}
    for m in matches:
        if m["status"] not in ("played", "admin") or m.get("hg") is None:
            continue
        h, a = t[m["home"]], t[m["away"]]
        h["played"] += 1; a["played"] += 1
        h["gf"] += m["hg"]; h["ga"] += m["ag"]; a["gf"] += m["ag"]; a["ga"] += m["hg"]
        if m["hg"] > m["ag"]:
            h["won"] += 1; a["lost"] += 1; h["points"] += p["win"]
        elif m["hg"] < m["ag"]:
            a["won"] += 1; h["lost"] += 1; a["points"] += p["win"]
        else:
            h["drawn"] += 1; a["drawn"] += 1; h["points"] += p["draw"]; a["points"] += p["draw"]
    for k, v in (deductions or {}).items():
        if k in t:
            t[k]["points"] += v
    rows = sorted(t.values(), key=lambda r: (-r["points"], -(r["gf"] - r["ga"]), -r["gf"]))
    for i, r in enumerate(rows, 1):
        r["pos"] = i
    return rows


def clean_team_label(name: str) -> str:
    return clean(re.sub(r"^\(BAJA\)\s*", "", name))
