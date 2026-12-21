"""Normalización de los datos de la Federación en un modelo de liga y etiquetado de cada partido.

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
import unicodedata

from .common import Names, clean, is_retired, now, short_name

ADMIN_TYPES = ("INCOMPARECENCIA", "NO PRESENTADO", "NO COMPARECE", "ALINEACION INDEBIDA", "RETIRAD", "POR PERDIDO", "PERDIDA DEL PARTIDO")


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


def _plain(text: str) -> str:
    t = unicodedata.normalize("NFKD", (text or "").upper())
    return "".join(c for c in t if not unicodedata.combining(c))


def season_from_ffm(raw: dict) -> dict:
    """Convierte una temporada leída de la Federación (ffm_web.collect_season) al formato interno."""
    retired = set()
    for ms in raw["rounds"].values():
        for m in ms:
            if m.get("home_retired"):
                retired.add(m["home"])
            if m.get("away_retired"):
                retired.add(m["away"])
    lab = lambda t: f"(BAJA) {t}" if t in retired else t  # noqa: E731
    matches, codes = [], {}
    actas = raw.get("actas", {})
    for r, ms in raw["rounds"].items():
        for m in ms:
            a = actas.get(str(m.get("acta_id"))) if m.get("acta_id") else None
            matches.append({"round": int(r), "home": lab(m["home"]), "away": lab(m["away"]), "hg": m["hg"], "ag": m["ag"],
                            "date": m["date"], "time": m["time"], "venue": m["venue"], "acta_id": m.get("acta_id"),
                            "goals_in_acta": len(a["goals"]) if a else None,
                            "acta_players": (len(a["lineups"]["home"]), len(a["lineups"]["away"])) if a else None})
            codes[lab(m["home"])] = m.get("home_code")
            codes[lab(m["away"])] = m.get("away_code")
    # los partidos contra retirados no traen fecha: se les asigna la más común de su jornada
    from collections import Counter
    common = {}
    for m in matches:
        if m["date"]:
            common.setdefault(m["round"], Counter())[m["date"]] += 1
    for m in matches:
        if not m["date"] and m["round"] in common:
            m["date"] = common[m["round"]].most_common(1)[0][0]
            m["date_inferred"] = True
    by_round = {int(r): [{**x, "team": lab(x["team"])} for x in rows] for r, rows in raw.get("standings_by_round", {}).items()}
    last = max(by_round) if by_round else 0
    round_dates = {}
    for m in matches:
        if m["date"]:
            round_dates.setdefault(m["round"], m["date"])
    club = [{"team": lab(x["team"]), "round": x["round"], "date": round_dates.get(x["round"]), "type": x["text"],
             "article": x.get("article"), "source": "ffm"} for x in raw.get("sanctions", []) if x["kind"] == "team"]
    return {"code": "ffm", "matches": matches, "standings": by_round.get(last, []), "standings_by_round": by_round,
            "team_codes": codes, "club_sanctions": club, "player_sanctions": [], "fair_play": []}


def build_season(cfg: dict, comp: dict, season: str, names: Names, current: bool = False) -> dict:
    """Devuelve {teams, matches, standings, ...} con nombres canónicos."""
    today = now().date().isoformat()
    sanctions = [{**s, "team": names(s["team"])} for s in comp.get("club_sanctions", [])]

    matches: dict[tuple, dict] = {}
    for m in comp["matches"]:
        k = (m["round"], names(m["home"]), names(m["away"]))
        matches[k] = {**m, "home": k[1], "away": k[2], "source": "ffm"}

    teams = sorted({t for k in matches for t in k[1:]})
    retired = {t for t in teams if is_retired(t)}
    # la Federación publica ya el 3-0 de las jornadas futuras contra el retirado: no cuentan como jugadas
    last_played_round = max([r for (r, h, a), m in matches.items()
                             if m.get("hg") is not None and h not in retired and a not in retired] or [0])

    out = []
    overrides = cfg.get("overrides", {}).get("match_status", {})
    for (rnd, h, a), m in sorted(matches.items()):
        m = dict(m)
        played = m.get("hg") is not None and m.get("ag") is not None
        if played and rnd > last_played_round and (h in retired or a in retired):
            played = False  # resultado ya fijado, jornada aún por llegar -> 'fixed'
        reason = None
        if (h in retired or a in retired) and played:
            # solo es administrativo si el marcador es el adjudicado (3-0 contra el retirado);
            # los partidos realmente disputados antes de la retirada sí informan al modelo
            s_ = cfg["model"]["retired_opponent_score"]
            awarded = (m["hg"], m["ag"]) == ((s_[1], s_[0]) if h in retired else (s_[0], s_[1]))
            reason = "Equipo retirado" if awarded else None
            m["retired_involved"] = True
        for s in sanctions:
            if s["round"] == rnd and s["team"] in (h, a) and any(t in _plain(s["type"]) for t in ADMIN_TYPES):
                reason = f"{s['type'].rstrip('.')} ({short_name(s['team'])})"
        ap = m.get("acta_players")
        if played and not reason and m.get("goals_in_acta") == 0 and (m["hg"], m["ag"]) in ((3, 0), (0, 3)) and ap \
                and max(ap) >= 5 and min(ap) < 5:
            # un equipo con alineación, el otro sin jugadores suficientes y ningún gol: incomparecencia
            reason = "Resultado administrativo (incomparecencia según el acta)"
        if played:
            m["status"] = "admin" if reason else "played"
        elif rnd <= last_played_round and any(s["round"] == rnd and s["team"] in (h, a) and "REPROGRAM" in _plain(s["type"])
                                              for s in sanctions):
            m["status"] = "scheduled"  # la Federación ordena repetirlo: se simula como pendiente
            m["rescheduled"] = True
            reason = "Pendiente de nueva fecha (la Federación ordenó reprogramarlo)"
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
