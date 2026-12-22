"""Informes de partido y resúmenes por equipo a partir de las actas (site/data/reports.json).

  matches  {id de partido: goles, tarjetas y jugadores del acta}. Los jugadores van por su id de players.json.
  teams    por equipo: goles por parte, remontadas, ventajas perdidas y jugadores que constan en cada acta.
  h2h      enfrentamientos de nuestro equipo con cada rival en todas las temporadas disponibles.

Todo es recuento directo. La Federación no publica posiciones, suplentes ni cambios, así que aquí tampoco están.
"""
from __future__ import annotations

from . import analysis as A
from .common import clean, now

HALF = 25  # dos partes de 25 minutos


def _pid(ids: dict, team: str, name: str):
    return ids.get((team, clean(name).upper()))


def match_report(e: dict, ids: dict) -> dict:
    side = {e["home"]: 0, e["away"]: 1}
    return {
        # [minuto, bando que suma (0 local, 1 visitante), jugador, tipo]
        "goals": [[g["minute"], side[g["for"]], _pid(ids, g["player_team"], g["name"]), g["type"]] for g in e["goals"]],
        "cards": [[c["minute"], side[c["team"]], _pid(ids, c["team"], c["name"]), c["type"]] for c in e["cards"]],
        "squads": [[[_pid(ids, t, p["name"]), p.get("dorsal")] for p in e["lineups"].get(t, [])] for t in (e["home"], e["away"])],
        # el acta cuadra si sus goles suman el resultado oficial
        "complete": [sum(g["for"] == t for g in e["goals"]) for t in (e["home"], e["away"])] == [e["hg"], e["ag"]],
    }


def team_summary(events: list[dict], team: str) -> dict:
    out = {"n": 0, "gf_half": [0, 0], "ga_half": [0, 0], "trailed": 0, "comebacks": 0, "led": 0, "lost_leads": 0,
           "best_comeback": 0, "squad": []}
    for e in events:
        if e["status"] != "played" or team not in (e["home"], e["away"]):
            continue
        gf, ga = (e["hg"], e["ag"]) if team == e["home"] else (e["ag"], e["hg"])
        players = len(e["lineups"].get(team, []))
        if players:
            out["squad"].append({"id": e["id"], "round": e["round"], "n": players, "gf": gf, "ga": ga})
        if not e["goals"]:
            continue
        out["n"] += 1
        diff = low = high = 0
        for g in e["goals"]:
            ours = g["for"] == team
            diff += 1 if ours else -1
            low, high = min(low, diff), max(high, diff)
            if g["minute"] is not None:
                out["gf_half" if ours else "ga_half"][g["minute"] > HALF] += 1
        if low < 0:
            out["trailed"] += 1
            if gf > ga:
                out["comebacks"] += 1
                out["best_comeback"] = max(out["best_comeback"], -low)
        if high > 0:
            out["led"] += 1
            out["lost_leads"] += gf <= ga
    return out


def build(season: dict, seasons: list[dict], events: list[dict], pdata: dict, teams: list[str], focus: str) -> dict:
    ids = {(p["team"], clean(p["name"]).upper()): p["id"] for p in pdata["players"]}
    return {
        "season": season["season"], "generated_at": now().isoformat(), "half": HALF,
        "matches": {e["id"]: match_report(e, ids) for e in events
                    if e["status"] == "played" and (e["goals"] or any(e["lineups"].values()))},
        "teams": {t: team_summary(events, t) for t in teams},
        "h2h": {t: [{k: m[k] for k in ("season", "round", "date", "home", "away", "hg", "ag", "status")}
                    for m in A.h2h_history(seasons, focus, t)] for t in teams if t != focus},
    }
