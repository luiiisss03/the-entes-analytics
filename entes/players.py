"""Estadísticas de jugadores y agregados por equipo a partir de las actas oficiales de la Federación.

Dos salidas:
  build_private(...)   datos por jugador (nombre, dorsal, goles, tarjetas, sanciones). Se publican por decisión
                       del equipo. Los árbitros no se publican: ninguna pantalla los usa.
  team_aggregates(...) cifras por equipo, sin nombres.

Notas de método:
  - Un jugador "juega" un partido si figura en la alineación del acta (estas actas no registran
    suplentes ni sustituciones: todos los convocados aparecen como titulares).
  - El equipo que marca cada gol se deduce del marcador parcial del acta. Si el goleador figura en la
    alineación del rival, se registra como gol en propia puerta.
  - El cumplimiento de una sanción es una ESTIMACIÓN: partidos del equipo disputados después de la
    jornada de la sanción. La Federación no publica el estado de cumplimiento.
"""
from __future__ import annotations

from collections import Counter, defaultdict

from .common import Names, clean, now, short_name

BUCKETS = [(1, 10), (11, 20), (21, 30), (31, 40), (41, 99)]
BUCKET_LABELS = ["1-10", "11-20", "21-30", "31-40", "41+"]


def _bucket(minute: int | None) -> int | None:
    if minute is None:
        return None
    for i, (a, b) in enumerate(BUCKETS):
        if a <= minute <= b:
            return i
    return 0 if minute < 1 else len(BUCKETS) - 1


def _key(team: str, name: str) -> str:
    return f"{team}|{clean(name).upper()}"


def _match_index(season: dict) -> dict:
    return {m["acta_id"]: m for m in season["matches"] if m.get("acta_id")}


def collect_events(season: dict, actas: dict, names: Names) -> list[dict]:
    """Una entrada por acta con equipos canónicos y eventos ya atribuidos a su equipo."""
    idx = _match_index(season)
    out = []
    for aid, a in actas.items():
        m = idx.get(int(aid))
        if not m or m["status"] not in ("played", "admin"):
            continue
        home, away = m["home"], m["away"]
        team_of = {"home": home, "away": away}
        lineup = {side: {clean(p["name"]).upper(): p for p in a["lineups"][side]} for side in ("home", "away")}
        goals = []
        for g in a["goals"]:
            side = g["side"]
            if side not in ("home", "away"):
                continue
            nm = clean(g["name"]).upper()
            other = "away" if side == "home" else "home"
            own = g["type"] == "own_goal" or (nm in lineup[other] and nm not in lineup[side])
            goals.append({"for": team_of[side], "player_team": team_of[other] if own else team_of[side],
                          "name": g["name"], "minute": g["minute"], "type": "own_goal" if own else g["type"]})
        cards = [{"team": team_of[c["side"]], "name": c["name"], "minute": c["minute"], "type": c["type"]}
                 for c in a["cards"] if c["side"] in team_of]
        out.append({"acta_id": int(aid), "id": m["id"], "round": m["round"], "date": m["date"], "home": home, "away": away,
                    "hg": m["hg"], "ag": m["ag"], "status": m["status"], "lineups": {
                        home: a["lineups"]["home"], away: a["lineups"]["away"]},
                    "goals": goals, "cards": cards, "referee": a.get("referee")})
    return sorted(out, key=lambda e: (e["round"], e["date"] or ""))


def team_aggregates(season: dict, events: list[dict], teams: list[str]) -> dict:
    """Agregados públicos por equipo (sin nombres de personas)."""
    agg = {t: {"yellow": 0, "red": 0, "gf_bucket": [0] * len(BUCKETS), "ga_bucket": [0] * len(BUCKETS),
               "scored_first": {"n": 0, "w": 0, "d": 0, "l": 0}, "conceded_first": {"n": 0, "w": 0, "d": 0, "l": 0},
               "distinct_scorers": 0, "top_scorer_share": None, "squad_used": 0, "matches_with_acta": 0,
               "penalties": 0, "own_goals_for": 0} for t in teams}
    scorers = defaultdict(Counter)
    squad = defaultdict(set)
    for e in events:
        if e["status"] != "played" or not any(e["lineups"].values()):
            continue
        for t in (e["home"], e["away"]):
            if t in agg:
                agg[t]["matches_with_acta"] += 1
                squad[t] |= {clean(p["name"]).upper() for p in e["lineups"].get(t, [])}
        for c in e["cards"]:
            if c["team"] in agg:
                agg[c["team"]]["red" if c["type"] in ("red", "second_yellow") else "yellow"] += 1
        for g in e["goals"]:
            b = _bucket(g["minute"])
            against = e["away"] if g["for"] == e["home"] else e["home"]
            if g["for"] in agg and b is not None:
                agg[g["for"]]["gf_bucket"][b] += 1
            if against in agg and b is not None:
                agg[against]["ga_bucket"][b] += 1
            if g["for"] in agg:
                if g["type"] == "penalty":
                    agg[g["for"]]["penalties"] += 1
                if g["type"] == "own_goal":
                    agg[g["for"]]["own_goals_for"] += 1
                else:
                    scorers[g["for"]][clean(g["name"]).upper()] += 1
        if e["goals"]:
            first = e["goals"][0]["for"]
            for t in (e["home"], e["away"]):
                if t not in agg:
                    continue
                gf, ga = (e["hg"], e["ag"]) if t == e["home"] else (e["ag"], e["hg"])
                res = "w" if gf > ga else "d" if gf == ga else "l"
                k = "scored_first" if first == t else "conceded_first"
                agg[t][k]["n"] += 1
                agg[t][k][res] += 1
    for t in agg:
        c = scorers[t]
        tot = sum(c.values())
        agg[t]["distinct_scorers"] = len(c)
        agg[t]["top_scorer_share"] = round(c.most_common(1)[0][1] / tot, 3) if tot else None
        agg[t]["top3_share"] = round(sum(n for _, n in c.most_common(3)) / tot, 3) if tot else None
        agg[t]["squad_used"] = len(squad[t])
    empty = sorted({e["round"] for e in events if e["status"] == "played" and not any(e["lineups"].values())})
    return {"buckets": BUCKET_LABELS, "teams": agg, "empty_acta_rounds": empty}


def _served(season: dict, team: str, rnd: int) -> int:
    today = now().date().isoformat()
    return sum(1 for m in season["matches"] if team in (m["home"], m["away"]) and m["round"] > rnd
               and m["status"] in ("played", "admin", "fixed") and (m.get("date") or "9999") <= today
               and m["hg"] is not None)


def build_private(season: dict, events: list[dict], raw: dict, names: Names, focus: str) -> dict:
    """Datos personales de la temporada: jugadores, goleadores oficiales y sanciones."""
    P: dict[str, dict] = {}

    def player(team: str, name: str) -> dict:
        k = _key(team, name)
        if k not in P:
            P[k] = {"id": len(P) + 1, "name": clean(name), "team": team, "dorsals": Counter(), "apps": 0, "goals": 0,
                    "pens": 0, "own_goals": 0, "yellow": 0, "red": 0, "minutes": [], "rounds": [], "log": [],
                    "vs_focus": {"apps": 0, "goals": 0}}
        return P[k]

    # un partido jugado y luego decidido en los despachos también cuenta: así lo hace la lista oficial de goleadores
    events = [e for e in events if e["status"] == "played" or e["goals"] or any(e["lineups"].values())]
    for e in events:
        per = defaultdict(lambda: {"g": 0, "y": 0, "r": 0})
        for t, lineup in e["lineups"].items():
            opp = e["away"] if t == e["home"] else e["home"]
            for p in lineup:
                x = player(t, p["name"])
                x["apps"] += 1
                x["rounds"].append(e["round"])
                if p.get("dorsal") is not None:
                    x["dorsals"][p["dorsal"]] += 1
                if opp == focus:
                    x["vs_focus"]["apps"] += 1
        for g in e["goals"]:
            x = player(g["player_team"], g["name"])
            if g["type"] == "own_goal":
                x["own_goals"] += 1
                continue
            x["goals"] += 1
            x["pens"] += g["type"] == "penalty"
            if g["minute"] is not None:
                x["minutes"].append(g["minute"])
            per[_key(g["player_team"], g["name"])]["g"] += 1
            opp = e["away"] if g["player_team"] == e["home"] else e["home"]
            if opp == focus:
                x["vs_focus"]["goals"] += 1
        for c in e["cards"]:
            x = player(c["team"], c["name"])
            if c["type"] in ("red", "second_yellow"):
                x["red"] += 1
                per[_key(c["team"], c["name"])]["r"] += 1
            else:
                x["yellow"] += 1
                per[_key(c["team"], c["name"])]["y"] += 1
        for t, lineup in e["lineups"].items():
            opp = e["away"] if t == e["home"] else e["home"]
            gf, ga = (e["hg"], e["ag"]) if t == e["home"] else (e["ag"], e["hg"])
            for p in lineup:
                k = _key(t, p["name"])
                ev = per.get(k, {"g": 0, "y": 0, "r": 0})
                P[k]["log"].append({"j": e["round"], "opp": opp, "gf": gf, "ga": ga, **({"adm": 1} if e["status"] != "played" else {}), **ev})  # g goles, y amarillas, r rojas

    team_goals = Counter()
    team_apps = Counter()
    for e in events:
        for t in (e["home"], e["away"]):
            team_apps[t] += bool(e["lineups"].get(t))  # solo actas con alineación: «5 de 6», no «5 de 8»
        for g in e["goals"]:
            team_goals[g["for"]] += 1
    players = []
    for x in P.values():
        players.append({
            "id": x["id"], "name": x["name"], "team": x["team"], "short": short_name(x["team"]),
            "dorsal": x["dorsals"].most_common(1)[0][0] if x["dorsals"] else None,
            "apps": x["apps"], "team_matches": team_apps[x["team"]], "goals": x["goals"], "pens": x["pens"],
            "own_goals": x["own_goals"], "yellow": x["yellow"], "red": x["red"],
            "gpm": round(x["goals"] / x["apps"], 3) if x["apps"] else 0.0,
            "share": round(x["goals"] / team_goals[x["team"]], 3) if team_goals[x["team"]] else 0.0,
            "last5_goals": sum(l["g"] for l in x["log"][-5:]), "last_round": max(x["rounds"]) if x["rounds"] else None,
            "minutes": sorted(x["minutes"]), "vs_focus": x["vs_focus"], "log": x["log"],
        })
    players.sort(key=lambda p: (-p["goals"], -p["gpm"], p["name"]))
    sanctions = []
    for s in raw.get("sanctions", []):
        if s["kind"] != "player":
            continue
        team = names(s["team"]) if s.get("team") else None
        games = s.get("games")
        served = _served(season, team, s["round"]) if team and games else None
        sanctions.append({"team": team, "name": s.get("name"), "round": s["round"], "article": s.get("article"),
                          "text": s.get("text"), "games": games, "served_est": served,
                          "pending_est": max(0, games - served) if games is not None and served is not None else None})
    scorers = [{**x, "team": names(x["team"])} for x in raw.get("scorers", [])]
    mine = {_key(x["team"], x["name"]): x["goals"] for x in players}
    differ = [x["name"] for x in scorers if mine.get(_key(x["team"], x["name"])) != x["goals"]]
    empty = sorted({e["round"] for e in events if e["status"] == "played" and not any(e["lineups"].values())
                    and not e["goals"]})
    return {"season": season["season"], "generated_at": now().isoformat(), "focus": focus, "players": players,
            "empty_acta_rounds": empty,
            "official_scorers": scorers, "goals_differ": differ, "sanctions": sanctions,
            "method": __doc__.split("Notas de método:")[1].strip()}
