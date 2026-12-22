"""Estadísticas calculadas a partir de datos oficiales (sin inventar nada)."""
from __future__ import annotations

import re

import math

import numpy as np

from . import league
from .common import short_name
from .model import Fit, match_forecast


def counted(matches):
    """Partidos que cuentan en la clasificación, en orden cronológico."""
    return sorted([m for m in matches if m["status"] in ("played", "admin") and m.get("hg") is not None],
                  key=lambda m: (m["date"] or "", m["round"]))


def result_for(m, team):
    gf, ga = (m["hg"], m["ag"]) if m["home"] == team else (m["ag"], m["hg"])
    r = "G" if gf > ga else "E" if gf == ga else "P"
    return r, gf, ga


def team_stats(season: dict, team: str, tiers: dict) -> dict:
    ms = [m for m in counted(season["matches"]) if team in (m["home"], m["away"])]
    seq = []
    for m in ms:
        r, gf, ga = result_for(m, team)
        opp = m["away"] if m["home"] == team else m["home"]
        seq.append({"round": m["round"], "date": m["date"], "opp": opp, "home": m["home"] == team,
                    "gf": gf, "ga": ga, "r": r, "admin": m["status"] == "admin", "reason": m.get("admin_reason")})
    sport = [x for x in seq if not x["admin"]]

    def streak(cond):
        n = 0
        for x in reversed(seq):
            if cond(x):
                n += 1
            else:
                break
        return n
    cur = seq[-1]["r"] if seq else None
    cur_len = streak(lambda x: x["r"] == cur) if cur else 0
    last5 = seq[-5:]
    by_tier = {}
    for tier in ("alto", "medio", "bajo"):
        xs = [x for x in sport if tiers.get(x["opp"]) == tier]
        if xs:
            by_tier[tier] = {"n": len(xs), "ppg": sum(3 if x["r"] == "G" else 1 if x["r"] == "E" else 0 for x in xs) / len(xs),
                             "gf": sum(x["gf"] for x in xs) / len(xs), "ga": sum(x["ga"] for x in xs) / len(xs)}
    n = len(sport)
    pts_seq = [3 if x["r"] == "G" else 1 if x["r"] == "E" else 0 for x in seq]
    return {
        "team": team, "matches": seq,
        "form": [x["r"] for x in last5],
        "form_pts": sum(pts_seq[-5:]),
        "streak": {"type": cur, "len": cur_len},
        "unbeaten": streak(lambda x: x["r"] != "P"),
        "winless": streak(lambda x: x["r"] != "G"),
        "scoring_run": streak(lambda x: x["gf"] > 0),
        "gf_pm": sum(x["gf"] for x in sport) / n if n else None,
        "ga_pm": sum(x["ga"] for x in sport) / n if n else None,
        "gf_last5": sum(x["gf"] for x in sport[-5:]) / max(1, len(sport[-5:])),
        "ga_last5": sum(x["ga"] for x in sport[-5:]) / max(1, len(sport[-5:])),
        "clean_sheets": sum(1 for x in sport if x["ga"] == 0),
        "failed_to_score": sum(1 for x in sport if x["gf"] == 0),
        "big_wins": sum(1 for x in sport if x["gf"] - x["ga"] >= 5),
        "biggest_win": max(sport, key=lambda x: (x["gf"] - x["ga"], x["gf"]), default=None),
        "biggest_loss": min(sport, key=lambda x: (x["gf"] - x["ga"], -x["ga"]), default=None),
        "by_tier": by_tier,
        "admin_matches": [x for x in seq if x["admin"]],
        "sport_matches": n,
    }


def tiers_from_table(standings: list[dict], retired: list[str]) -> dict:
    rows = [s for s in sorted(standings, key=lambda s: s["pos"] or 99) if s["team"] not in retired]
    n = len(rows)
    out = {}
    for i, s in enumerate(rows):
        out[s["team"]] = "alto" if i < n / 3 else "medio" if i < 2 * n / 3 else "bajo"
    return out


def schedule_difficulty(fit: Fit, remaining: list[dict], teams: list[str]) -> dict:
    """Dificultad = 1 − (puntos que sacaría un equipo medio ante esos rivales)/3, en 0..100."""
    avg = "__media__"
    cache = {}

    def xpts_vs(opp):
        if opp not in cache:
            lh = math.exp(fit.beta[0] + fit.att(avg) - fit.dfn(opp))
            la = math.exp(fit.beta[0] + fit.att(opp) - fit.dfn(avg))
            from .model import outcome_probs, score_grid
            w, d, _ = outcome_probs(score_grid(lh, la, fit.hyper.k, fit.hyper.draw))
            cache[opp] = 3 * w + d
        return cache[opp]
    out = {}
    for t in teams:
        ms = [m for m in remaining if t in (m["home"], m["away"]) and m["status"] == "scheduled"]
        opps = [m["away"] if m["home"] == t else m["home"] for m in ms]
        fixed = [m for m in remaining if t in (m["home"], m["away"]) and m["status"] == "fixed"]
        if opps:
            xp = [xpts_vs(o) for o in opps]
            nxt = opps[:5]
            out[t] = {"n": len(opps), "fixed_wins": len(fixed),
                      "index": round(100 * (1 - np.mean(xp) / 3), 1),
                      "next5_index": round(100 * (1 - np.mean([xpts_vs(o) for o in nxt]) / 3), 1),
                      "opponents": [{"opp": o, "difficulty": round(100 * (1 - xpts_vs(o) / 3), 1)} for o in opps]}
        else:
            out[t] = {"n": 0, "fixed_wins": len(fixed), "index": None, "next5_index": None, "opponents": []}
    return out


def h2h_history(seasons: list[dict], a: str, b: str) -> list[dict]:
    out = []
    for s in seasons:
        for m in s["matches"]:
            if {m["home"], m["away"]} == {a, b} and m.get("hg") is not None and m["status"] in ("played", "admin"):
                out.append({"season": s["season"], "round": m["round"], "date": m["date"], "home": m["home"],
                            "away": m["away"], "hg": m["hg"], "ag": m["ag"], "status": m["status"]})
    return sorted(out, key=lambda x: x["date"] or "")


def season_finishes(seasons: list[dict], team: str) -> list[dict]:
    out = []
    for s in seasons:
        row = next((r for r in s["standings"] if r["team"] == team), None)
        if row:
            out.append({"season": s["season"], "pos": row["pos"], "points": row["points"], "played": row["played"],
                        "gf": row["gf"], "ga": row["ga"], "n_teams": len(s["standings"])})
    return out


def season_pace(seasons: list[dict], cfg: dict, rnd: int) -> dict[str, list[dict]]:
    """Puntos de cada equipo tras la misma jornada en las temporadas anteriores.

    De las cerradas solo se descarga la clasificación final, así que se suman los resultados hasta esa jornada. Solo se da
    si sumando toda la temporada salen los puntos oficiales: si no, hubo una sanción y no consta desde cuándo contaba."""
    out: dict[str, list[dict]] = {}
    for s in seasons[:-1]:
        official = {r["team"]: r["points"] for r in s["standings"]}
        whole = {r["team"]: r["points"] for r in league.compute_table(s["matches"], s["teams"], cfg)}
        for r in league.compute_table([m for m in s["matches"] if m["round"] <= rnd], s["teams"], cfg):
            if r["played"] and official.get(r["team"]) == whole[r["team"]]:
                out.setdefault(r["team"], []).append({"season": s["season"], "points": r["points"], "played": r["played"]})
    return out


def rival_insights(st: dict, rank: dict, n_teams: int, fit: Fit, team: str) -> list[dict]:
    """Puntos fuertes / débiles con respaldo numérico. Solo afirmaciones derivables de los datos."""
    out = []
    ra, rd = rank["att"][team], rank["def"][team]
    if ra <= 3:
        out.append({"kind": "fuerte", "txt": f"Ataque {ra}º de la liga según el modelo", "metric": f"{st['gf_pm']:.1f} goles/partido"})
    if rd <= 3:
        out.append({"kind": "fuerte", "txt": f"Defensa {rd}ª de la liga según el modelo", "metric": f"{st['ga_pm']:.1f} encajados/partido"})
    if ra >= n_teams - 3:
        out.append({"kind": "debil", "txt": f"Ataque {ra}º de {n_teams}", "metric": f"{st['gf_pm']:.1f} goles/partido"})
    if rd >= n_teams - 3:
        out.append({"kind": "debil", "txt": f"Defensa {rd}ª de {n_teams}", "metric": f"{st['ga_pm']:.1f} encajados/partido"})
    if st["form_pts"] >= 12:
        out.append({"kind": "fuerte", "txt": "Gran momento de forma", "metric": f"{st['form_pts']} de 15 pts en los últimos 5"})
    elif st["form_pts"] <= 4 and len(st["form"]) >= 4:
        out.append({"kind": "debil", "txt": "Mala racha de resultados", "metric": f"{st['form_pts']} de 15 pts en los últimos 5"})
    hi = st["by_tier"].get("alto")
    if hi and hi["n"] >= 2:
        if hi["ppg"] >= 1.5:
            out.append({"kind": "fuerte", "txt": "Compite contra los mejores", "metric": f"{hi['ppg']:.1f} pts/partido ante el tercio alto"})
        elif hi["ppg"] <= 0.5:
            out.append({"kind": "debil", "txt": "Sufre ante equipos del tercio alto", "metric": f"{hi['ppg']:.1f} pts/partido ({hi['n']} partidos)"})
    if st["gf_last5"] - (st["gf_pm"] or 0) >= 1.5:
        out.append({"kind": "fuerte", "txt": "Ataque en alza", "metric": f"{st['gf_last5']:.1f} goles/partido en los últimos 5"})
    if st["ga_last5"] - (st["ga_pm"] or 0) >= 1.5:
        out.append({"kind": "debil", "txt": "Defensa en descenso", "metric": f"{st['ga_last5']:.1f} encajados/partido en los últimos 5"})
    return out


def recommendations(fc: dict, ours: dict, theirs: dict, rank: dict, team: str, opp: str, n: int) -> list[str]:
    """Recomendaciones derivadas únicamente de métricas (no tácticas inventadas)."""
    rec = []
    if rank["att"][opp] <= 4:
        rec.append(f"Prioridad defensiva: {short_name(opp)} tiene el {rank['att'][opp]}º mejor ataque "
                   f"({theirs['gf_pm']:.1f} goles/partido). El modelo le da {fc['xg_away' if fc['opp_is_away'] else 'xg_home']:.1f} goles proyectados.")
    if rank["def"][opp] >= n - 4:
        rec.append(f"Oportunidad ofensiva: su defensa es la {rank['def'][opp]}ª ({theirs['ga_pm']:.1f} encajados/partido).")
    if theirs["form_pts"] >= 10:
        rec.append(f"Llega en buena dinámica ({theirs['form_pts']}/15 pts en 5 jornadas): evitar confiarse.")
    if theirs["form_pts"] <= 5 and len(theirs["form"]) >= 4:
        rec.append(f"Llega en mala dinámica ({theirs['form_pts']}/15 pts): presionar desde el inicio puede castigar su momento.")
    if ours["ga_last5"] > (ours["ga_pm"] or 0) + 1:
        rec.append(f"Atención a nuestra defensa: {ours['ga_last5']:.1f} encajados/partido en los últimos 5 frente a {ours['ga_pm']:.1f} de media.")
    if fc["p_win"] >= 0.6:
        rec.append(f"Partido favorable ({fc['p_win']*100:.0f}% de victoria): es de los que hay que ganar para el objetivo.")
    elif fc["p_win"] <= 0.35:
        rec.append(f"Partido exigente ({fc['p_win']*100:.0f}% de victoria): un empate ya sería un buen resultado según el modelo.")
    rec.append("Revisar los sancionados con partidos pendientes de ambos equipos.")
    return rec


def alerts(team_stats_all: dict, fit_rank: dict, season: dict, focus: str, next_opp: str | None) -> list[dict]:
    out = []
    for t, st in team_stats_all.items():
        if st["streak"]["type"] == "G" and st["streak"]["len"] >= 4:
            out.append({"level": "info", "team": t, "txt": f"{short_name(t)} encadena {st['streak']['len']} victorias seguidas"})
        if st["streak"]["type"] == "P" and st["streak"]["len"] >= 3:
            out.append({"level": "info", "team": t, "txt": f"{short_name(t)} suma {st['streak']['len']} derrotas seguidas"})
        if st["gf_last5"] >= 6:
            out.append({"level": "warning" if t == next_opp else "info", "team": t,
                        "txt": f"{short_name(t)} promedia {st['gf_last5']:.1f} goles en sus últimos 5 partidos"})
    for s in season["club_sanctions"]:
        if s["type"].strip().upper().startswith("SIN SANCI"):
            continue  # resoluciones sin sanción (p. ej. reprogramar un partido)
        txt = re.split(r",\s*advirtiendo|\.\s", s["type"].strip())[0].rstrip(".")
        txt = txt if len(txt) <= 160 else txt[:157].rsplit(" ", 1)[0] + "…"
        out.append({"level": "serious", "team": s["team"], "txt": f"Sanción a {short_name(s['team'])} (J{s['round']}): {txt[:1].lower() + txt[1:]}"})
    for m in season["matches"]:
        if m["status"] == "admin" and m.get("admin_reason") and "retirado" not in m["admin_reason"].lower():
            out.append({"level": "info", "team": m["home"],
                        "txt": f"J{m['round']} {short_name(m['home'])}–{short_name(m['away'])}: resultado administrativo ({m['admin_reason']})"})
    pri = {"critical": 0, "serious": 1, "warning": 2, "info": 3}
    out.sort(key=lambda a: (pri[a["level"]], a["team"] != next_opp, a["team"] != focus))
    return out


def model_ranks(fit: Fit, teams: list[str]) -> dict:
    att = sorted(teams, key=lambda t: -fit.att(t))
    dfn = sorted(teams, key=lambda t: -fit.dfn(t))
    ovr = sorted(teams, key=lambda t: -(fit.att(t) + fit.dfn(t)))
    return {"att": {t: i + 1 for i, t in enumerate(att)}, "def": {t: i + 1 for i, t in enumerate(dfn)},
            "overall": {t: i + 1 for i, t in enumerate(ovr)}}


def forecast_dict(fit: Fit, m: dict, forfeit: dict) -> dict:
    fc = match_forecast(fit, m["home"], m["away"], forfeit)
    grid = fc.pop("grid")
    # distribución de goles de cada equipo (marginales) para el mapa de calor de marcadores
    fc["heat"] = [[round(float(grid[i, j]), 4) for j in range(8)] for i in range(8)]
    return fc
