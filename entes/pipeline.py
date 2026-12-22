"""Orquestación completa. Uso:  python -m entes.pipeline [--force] [--offline]

1. Descarga de la Federación (fuente única, con sesión; caché en data/raw/ffm)
2. Normalización y detección de cambios (si no hay cambios termina en segundos)
3. Validación walk-forward y selección del modelo
4. Ajuste, 60.000 simulaciones, pronósticos por partido
5. Análisis derivados, histórico de predicciones, registro de precisión
6. JSON para la web
"""
from __future__ import annotations

import argparse
import datetime as dt
import sys
import time

import numpy as np

from . import analysis as A
from . import backtest, feed, ffm_web, league, model, players, reports, simulate
from .common import (DATA, HISTORY, RAW, SITE_DATA, Log, load_config, now, read_json, sha, short_name,
                     write_json)

STATE = DATA / "state.json"


def _played(ms):
    return [m for m in ms if m["status"] == "played"]


def _teams_of(season):
    return [t for t in season["teams"] if t not in season["retired"]]


def forfeit_probs(cfg, seasons_recent: list[dict], teams: list[str]) -> dict:
    """Probabilidad de incomparecencia por partido: Beta(a, b) actualizada con el historial reciente."""
    a, b = cfg["model"]["forfeit_prior"]["a"], cfg["model"]["forfeit_prior"]["b"]
    cnt = {t: 0 for t in teams}
    n = {t: 0 for t in teams}
    for s in seasons_recent:
        for m in s["matches"]:
            if m["status"] not in ("played", "admin"):
                continue
            for t in (m["home"], m["away"]):
                if t in n:
                    n[t] += 1
            reason = (m.get("admin_reason") or "").lower()
            # incomparecencias declaradas o inferidas (marcador adjudicado sin goles en el acta)
            if "incomparecencia" in reason or "no presentado" in reason or "incomparecencia según el acta" in reason:
                loser = m["home"] if m["hg"] < m["ag"] else m["away"]
                if loser in cnt:
                    cnt[loser] += 1
    return {t: (cnt[t] + a) / (n[t] + a + b) for t in teams}


def snapshot(summary: dict) -> dict:
    return {r["team"]: {"p_title": round(r["p_title"], 4), "p_podium": round(r["p_podium"], 4),
                        "exp_pts": round(r["exp_pts"], 2), "exp_pos": round(r["exp_pos"], 2),
                        "pos_probs": [round(x, 4) for x in r["pos_probs"]]} for r in summary["table"]}


def run_sim(cfg, fit, season, base, played, remaining, forfeit, seed, n_sims=None, forced=None):
    teams = _teams_of(season)
    p = cfg["points"]
    sim = simulate.simulate(fit, teams, base, played, remaining, forfeit,
                            n_sims or cfg["model"]["simulations"], seed,
                            points=(p["win"], p["draw"], p["loss"]), tiebreak=cfg["tiebreak"]["order"],
                            fair_play=season["fair_play"], forced=forced,
                            forfeit_deduction=cfg["model"].get("forfeit_deduction", 3))
    return sim, simulate.summarize(sim, cfg["team"])


def retro_round(cfg, season, hyper, prior, r, prev_season, seed):
    """Predicción reconstruida justo después de la jornada r (para la evolución).

    Sin información posterior a la jornada r: clasificación oficial de esa jornada, partidos hasta r,
    probabilidad de incomparecencia con la temporada anterior + jornadas <= r e hiperparámetros
    elegidos sin la temporada actual (pliegue de la validación anidada)."""
    base_rows = season["standings_by_round"].get(r)
    if not base_rows:
        return None
    base = {s["team"]: s for s in base_rows}
    teams = _teams_of(season)
    if any(t not in base for t in teams):
        return None
    played = [m for m in season["matches"] if m["round"] <= r and m["status"] in ("played", "admin")]
    remaining = []
    for m in season["matches"]:
        if m["round"] <= r or m["status"] == "void":
            continue
        mm = dict(m)
        if m["status"] != "fixed":
            mm["status"] = "scheduled"
        remaining.append(mm)
    dates = [m["date"] for m in played if m["date"]]
    ref = dt.date.fromisoformat(max(dates)) if dates else dt.date.today()
    forfeit = forfeit_probs(cfg, ([prev_season] if prev_season else []) + [{"matches": played}], teams)
    fit = model.fit_poisson(_played(played), teams, hyper, ref, prior)
    _, summ = run_sim(cfg, fit, season, base, played, remaining, forfeit, seed)
    return summ


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument("--force", action="store_true", help="recalcular aunque no haya cambios")
    ap.add_argument("--offline", action="store_true", help="no descargar: usar la caché de data/raw")
    ap.add_argument("--no-reports", action="store_true", help="(sin efecto; se mantiene por compatibilidad)")
    args = ap.parse_args(argv)
    t0 = time.time()
    cfg = load_config()
    log = Log()
    state = read_json(STATE, {})

    # ---------------------------------------------------------------- 1. datos (Federación, fuente única)
    comp = cfg["competition"]
    try:
        raws = ffm_web.collect(cfg, log, state.get("last_round", 0), offline=args.offline)
    except Exception as e:  # noqa: BLE001
        log.error("ffm", f"Fuente no disponible: {e!r}")
        raws = None
    req = (raws or [{}])[0].get("requests", 0)
    if not raws:
        log.error("ffm", "Sin datos de la Federación: se mantienen los últimos datos publicados")
        _write_status(cfg, log, changed=False, requests=req, t0=t0, fatal=True)
        return 1
    cur_raw = raws[0]
    comps = [league.season_from_ffm(r) for r in raws]
    names = league.build_names(cfg, comps)
    past = [league.build_season(cfg, c, r["season"], names, False) for r, c in reversed(list(zip(raws[1:], comps[1:])))]
    season = league.build_season(cfg, comps[0], comp["season"], names, True)
    seasons = past + [season]
    focus = cfg["team"]

    data_hash = sha({"m": season["matches"], "s": season["standings"], "c": season["club_sanctions"],
                     "a": cur_raw["actas"], "p": cur_raw["sanctions"], "g": cur_raw["scorers"],
                     "h": [[(m["id"], m["hg"], m["ag"]) for m in x["matches"]] for x in past], "cfg": cfg, "v": 6})
    changed = data_hash != state.get("data_hash")
    if not changed and not args.force and (SITE_DATA / "reports.json").exists():
        log.event("sin_cambios", "Sin cambios en las fuentes")
        _write_status(cfg, log, changed=False, requests=req, t0=t0)
        return 0

    prev_league = read_json(SITE_DATA / "league.json", {})
    _detect_changes(prev_league, season, log)

    # ---------------------------------------------------------------- 2. modelo
    sel_hash = sha([[(m["id"], m["hg"], m["ag"], m["status"]) for m in s["matches"]] for s in seasons])
    sel = read_json(DATA / "model_selection.json", {})
    if sel.get("hash") != sel_hash or args.force:
        res = backtest.select(seasons, log=lambda s: log.event("modelo", s))
        sel = {"hash": sel_hash, "at": now().isoformat(), "result": res}
        write_json(DATA / "model_selection.json", sel)
    res = sel["result"]
    ch = res["chosen"]
    hyper = model.Hyper(xi=ch["xi"], sigma=ch["sigma"], carry=ch["carry"], home=ch["home"], k=ch["k"], draw=ch["draw"])

    prev = past[-1] if past else None
    prior = prior_from(prev, hyper)
    teams = _teams_of(season)
    today = now().date()
    fit = model.fit_poisson(_played(season["matches"]), teams, hyper, today, prior)
    forfeit = forfeit_probs(cfg, seasons[-2:], teams)
    elo_p = model.EloParams(k=res["elo_best"]["k"], carry=res["elo_best"]["carry"], draw_theta=res["elo_best"]["draw_theta"])
    _, elo = backtest.elo_walk(seasons, elo_p)

    # ---------------------------------------------------------------- 3. simulación
    base = {s["team"]: s for s in season["standings"]}
    played = [m for m in season["matches"] if m["status"] in ("played", "admin")]
    remaining = [m for m in season["matches"] if m["status"] in ("scheduled", "fixed")]
    seed = int(data_hash[:8], 16)
    sim, summ = run_sim(cfg, fit, season, base, played, remaining, forfeit, seed)
    log.event("simulacion", f"{sim['n_sims']} simulaciones · P(título) {focus}: {next(r['p_title'] for r in summ['table'] if r['team'] == focus):.3f}")
    forecasts = {m["id"]: A.forecast_dict(fit, m, forfeit) for m in remaining if m["status"] == "scheduled"}

    # ---------------------------------------------------------------- 4. análisis
    tiers = A.tiers_from_table(season["standings"], season["retired"])
    stats = {t: A.team_stats(season, t, tiers) for t in teams}
    ranks = A.model_ranks(fit, teams)
    diff = A.schedule_difficulty(fit, remaining, teams)
    ratings = fit.ratings()
    next_match = next((m for m in sorted(remaining, key=lambda m: (m["round"], m["date"] or ""))
                       if focus in (m["home"], m["away"]) and m["status"] == "scheduled"
                       and not m.get("rescheduled")), None)  # un aplazado sin fecha no es el «próximo»
    analysis = build_analysis(cfg, season, seasons, stats, ranks, diff, summ, forecasts, next_match, fit,
                              ratings, elo)
    # jugadores (desde las actas)
    events = players.collect_events(season, cur_raw["actas"], names)
    analysis["team_agg"] = players.team_aggregates(season, events, teams)
    analysis["actas_count"] = len(events)
    pdata = players.build_private(season, events, cur_raw, names, focus)
    write_json(SITE_DATA / "players.json", pdata, compact=True)
    write_json(SITE_DATA / "reports.json", reports.build(season, seasons, events, pdata, teams, focus), compact=True)
    (SITE_DATA / "private.json").unlink(missing_ok=True)

    # ---------------------------------------------------------------- 5. históricos
    if state.get("source") != "ffm":
        # primera ejecución con la Federación: los históricos anteriores usan otros nombres de equipo;
        # se reconstruyen las jornadas pasadas (cada una solo con datos previos a ella)
        for f in ("predictions.json", "match_predictions.json"):
            (HISTORY / f).unlink(missing_ok=True)
        log.event("histórico", "Históricos reiniciados al pasar a la Federación como fuente única")
    hist_pred = read_json(HISTORY / "predictions.json", {"rounds": {}, "runs": []})
    honest = honest_hyper(res, season["season"], hyper)
    honest_prior = prior_from(prev, honest)
    if hist_pred.get("model_version") != model.MODEL_VERSION:
        # cambio de metodología: se rehacen las reconstrucciones (las ejecuciones registradas se conservan)
        hist_pred["rounds"] = {k: v for k, v in hist_pred["rounds"].items() if v.get("kind") != "reconstruida"}
        hist_pred["model_version"] = model.MODEL_VERSION
    for r in sorted(season["standings_by_round"]):
        if str(r) not in hist_pred["rounds"] or args.force:
            s_ = retro_round(cfg, season, honest, honest_prior, r, prev, seed + r)
            if s_:
                hist_pred["rounds"][str(r)] = {"at": now().isoformat(), "kind": "reconstruida",
                                               "model_version": model.MODEL_VERSION, "teams": snapshot(s_)}
    hist_pred["runs"].append({"at": now().isoformat(), "round": season["last_played_round"], "hash": data_hash,
                              "model_version": model.MODEL_VERSION, "seed": seed, "kind": "en vivo",
                              "teams": {t: {k: v for k, v in x.items() if k != "pos_probs"}
                                        for t, x in snapshot(summ).items()}})
    hist_pred["runs"] = hist_pred["runs"][-1500:]
    write_json(HISTORY / "predictions.json", hist_pred, compact=True)

    mlog = update_match_log(season, forecasts, seasons, hyper, res)
    write_json(HISTORY / "match_predictions.json", mlog, compact=True)

    # ---------------------------------------------------------------- 6. salida
    write_outputs(cfg, season, seasons, names, fit, ratings, ranks, elo, res, hyper, summ, sim,
                  forecasts, forfeit, analysis, hist_pred, mlog, base, played, remaining, sel)
    state.update({"data_hash": data_hash, "updated_at": now().isoformat(), "last_round": season["last_played_round"], "source": "ffm"})
    write_json(STATE, state)
    _write_status(cfg, log, changed=True, requests=req, t0=t0)
    return 0


def _detect_changes(prev: dict, season: dict, log: Log):
    if not prev:
        log.event("cambio", "Primera carga de datos")
        return
    old = {m["id"]: m for m in prev.get("matches", [])}
    for m in season["matches"]:
        o = old.get(m["id"])
        if o is None:
            continue
        if (o.get("hg"), o.get("ag"), o.get("status")) != (m.get("hg"), m.get("ag"), m["status"]):
            if m.get("hg") is not None and m["status"] in ("played", "admin"):
                log.event("resultado", f"J{m['round']} {short_name(m['home'])} {m['hg']}-{m['ag']} {short_name(m['away'])}"
                          + (f" ({m['admin_reason']})" if m["status"] == "admin" else ""))
            else:
                log.event("partido", f"J{m['round']} {short_name(m['home'])}–{short_name(m['away'])}: {o.get('status')} → {m['status']}")
        if (o.get("date"), o.get("time"), o.get("venue")) != (m.get("date"), m.get("time"), m.get("venue")) and m["status"] == "scheduled":
            log.event("horario", f"J{m['round']} {short_name(m['home'])}–{short_name(m['away'])}: {m.get('date')} {m.get('time') or ''} {m.get('venue') or ''}")
    olds = {(s["team"], s["round"], s["type"]) for s in prev.get("club_sanctions", [])}
    for s in season["club_sanctions"]:
        if (s["team"], s["round"], s["type"]) not in olds:
            log.event("sancion", f"Nueva sanción: {s['team']} J{s['round']} {s['type']}")
    if len(prev.get("player_sanctions", [])) != len(season["player_sanctions"]):
        log.event("sancion", f"Cambios en sanciones individuales ({len(season['player_sanctions'])} registros)")


def build_analysis(cfg, season, seasons, stats, ranks, diff, summ, forecasts, next_match, fit, ratings, elo):
    focus = cfg["team"]
    teams = _teams_of(season)
    n = len(teams)
    table = {s["team"]: s for s in season["standings"]}
    pred = {r["team"]: r for r in summ["table"]}
    out = {"focus": focus, "team_stats": stats, "schedule_difficulty": diff,
           "finishes": {t: A.season_finishes(seasons, t) for t in teams},
           "pace": {"round": season["last_played_round"],
                    "teams": {t: x for t, x in A.season_pace(seasons, cfg, season["last_played_round"]).items() if t in teams}}}

    # próximo partido
    nm = None
    if next_match:
        opp = next_match["away"] if next_match["home"] == focus else next_match["home"]
        fc = dict(forecasts[next_match["id"]])
        we_home = next_match["home"] == focus
        fc["p_win"] = fc["p_home"] if we_home else fc["p_away"]
        fc["p_loss"] = fc["p_away"] if we_home else fc["p_home"]
        fc["opp_is_away"] = we_home
        h2h = A.h2h_history(seasons, focus, opp)
        nm = {
            "match": next_match, "opponent": opp, "home": we_home, "forecast": fc,
            "opp_table": table.get(opp), "our_table": table.get(focus),
            "opp_pred": pred.get(opp), "h2h": h2h,
            "h2h_summary": _h2h_summary(h2h, focus),
            "insights": A.rival_insights(stats[opp], ranks, n, fit, opp),
            "our_insights": A.rival_insights(stats[focus], ranks, n, fit, focus),
            "recommendations": A.recommendations(fc, stats[focus], stats[opp], ranks, focus, opp, n),
            "ranks": {k: {"us": v[focus], "them": v[opp]} for k, v in ranks.items()},
            "ratings": {"us": ratings[focus], "them": ratings[opp]},
            "elo": {"us": elo.get(focus), "them": elo.get(opp)},
            "players": None,
        }
    out["next_match"] = nm

    # rivales directos (solapamiento de distribuciones de posición final)
    fp = np.array(pred[focus]["pos_probs"])
    ov = []
    for t in teams:
        if t == focus:
            continue
        o = float(np.minimum(fp, np.array(pred[t]["pos_probs"])).sum())
        ov.append((o, t))
    ov.sort(reverse=True)
    direct = [t for o, t in ov if o >= 0.15][:5] or [t for _, t in ov[:3]]
    leader = min(season["standings"], key=lambda s: s["pos"] or 99)
    third = next((s for s in season["standings"] if s["pos"] == 3), None)
    remaining_ids = {m["id"]: m for m in season["matches"] if m["status"] in ("scheduled", "fixed")}
    rivals = []
    for t in direct:
        rem_vs = [m for m in remaining_ids.values() if {m["home"], m["away"]} == {t, focus}]
        rivals.append({
            "team": t, "overlap": next(o for o, x in ov if x == t),
            "pts": table[t]["points"], "gap": table[t]["points"] - table[focus]["points"],
            "exp_pts": pred[t]["exp_pts"], "p_title": pred[t]["p_title"], "p_podium": pred[t]["p_podium"],
            "p_entes_ahead": summ["ahead"][t], "difficulty": diff[t]["index"], "next5": diff[t]["next5_index"],
            "remaining_vs_us": [m["id"] for m in rem_vs], "form": stats[t]["form"],
        })
    goal = "title" if pred[focus]["p_title"] >= 0.15 else "podium"
    imp = {x["id"]: x for x in summ["impact"]}
    favor = []
    for mid, x in imp.items():
        m = remaining_ids.get(mid)
        if not m or focus in (m["home"], m["away"]) or m["status"] != "scheduled":
            continue
        opts = {k: x[f"{goal}_if_{k}"] for k in ("home", "draw", "away") if x[f"{goal}_if_{k}"] is not None}
        if len(opts) < 2:
            continue
        best = max(opts, key=opts.get)
        near = {k for k, v in opts.items() if opts[best] - v < 0.02}
        if near == {"draw", "away"}:
            best = "not_home"
        elif near == {"draw", "home"}:
            best = "not_away"
        favor.append({"id": mid, "round": m["round"], "home": m["home"], "away": m["away"], "prefer": best,
                      "swing": x[f"swing_{goal}"], "p_if": opts,
                      "p_best": max(opts.values()), "p_worst": min(opts.values())})
    favor.sort(key=lambda r: -r["swing"])
    decisive = []
    for mid, x in imp.items():
        m = remaining_ids.get(mid)
        if m and focus in (m["home"], m["away"]) and m["status"] == "scheduled":
            we_home = m["home"] == focus
            decisive.append({"id": mid, "round": m["round"], "date": m.get("date"),
                             "opp": m["away"] if we_home else m["home"], "home": we_home,
                             "swing_podium": x["swing_podium"], "swing_title": x["swing_title"],
                             "podium_if_win": x["podium_if_home" if we_home else "podium_if_away"],
                             "podium_if_loss": x["podium_if_away" if we_home else "podium_if_home"]})
    decisive.sort(key=lambda r: -(r["swing_title"] if goal == "title" else r["swing_podium"]))
    out["race"] = {
        "goal": goal, "direct_rivals": rivals, "favorable_results": favor[:10], "decisive": decisive[:8],
        "gap_leader": leader["points"] - table[focus]["points"],
        "gap_podium": (third["points"] - table[focus]["points"]) if third else None,
        "targets": summ["targets"], "points_curve": summ["points_curve"],
    }
    out["alerts"] = A.alerts(stats, ranks, season, focus, nm["opponent"] if nm else None)
    out["ranks"] = ranks
    out["elo"] = {t: round(elo.get(t, 1500.0), 1) for t in teams}
    return out


def _h2h_summary(h2h, focus):
    w = d = l = gf = ga = 0
    for m in h2h:
        f, a = (m["hg"], m["ag"]) if m["home"] == focus else (m["ag"], m["hg"])
        gf += f; ga += a
        if f > a:
            w += 1
        elif f == a:
            d += 1
        else:
            l += 1
    return {"n": len(h2h), "w": w, "d": d, "l": l, "gf": gf, "ga": ga}


def prior_from(prev, hyper):
    """Fuerzas finales de la temporada anterior (ya terminada): prior de la actual."""
    if not prev:
        return None
    pm = [m for m in _played(prev["matches"]) if m.get("date")]
    if not pm:
        return None
    pend = dt.date.fromisoformat(max(m["date"] for m in pm))
    pfit = model.fit_poisson(pm, sorted({t for m in pm for t in (m["home"], m["away"])}), hyper, pend)
    return {t: (pfit.att(t), pfit.dfn(t)) for t in pfit.teams}


def honest_hyper(res: dict, season_name: str, fallback):
    """Hiperparámetros elegidos SIN la temporada indicada (pliegue de la validación anidada)."""
    fold = next((f for f in res.get("folds", []) if f["evaluated_on"] == season_name), None)
    return model.Hyper(**fold["hyper"]) if fold else fallback


def update_match_log(season, forecasts, seasons, hyper, res):
    """Registro de pronósticos previos a cada partido y su acierto posterior.

    'en vivo': guardado antes del partido por la ejecución horaria (no se modifica después).
    'reconstruido': walk-forward por fecha con hiperparámetros elegidos sin esta temporada."""
    path = HISTORY / "match_predictions.json"
    mlog = read_json(path, {"matches": {}})
    ms = mlog["matches"]
    today = now().date().isoformat()
    if mlog.get("model_version") != model.MODEL_VERSION:
        for k in [k for k, v in ms.items() if v.get("source") == "reconstruido"]:
            del ms[k]
        mlog["model_version"] = model.MODEL_VERSION
    # pronósticos reconstruidos para partidos sin pronóstico en vivo
    if not any(v.get("source") == "reconstruido" for v in ms.values()):
        hyper = honest_hyper(res, season["season"], hyper)
        recs, _ = backtest.poisson_walk(seasons, hyper, ((hyper.k, hyper.draw),), record={season["season"]})
        for x in recs[(hyper.k, hyper.draw)]:
            if x["season"] == season["season"] and x["id"] not in ms:
                ms[x["id"]] = {"round": x["round"], "home": x["home"], "away": x["away"],
                               "p": [round(v, 4) for v in x["p"]], "xg": [round(v, 2) for v in x["xg"]],
                               "source": "reconstruido", "at": None}
    for m in season["matches"]:
        if m["id"] in forecasts and (m.get("date") or "9999") >= today:
            fc = forecasts[m["id"]]
            ms[m["id"]] = {"round": m["round"], "home": m["home"], "away": m["away"],
                           "p": [round(fc["p_home"], 4), round(fc["p_draw"], 4), round(fc["p_away"], 4)],
                           "xg": [round(fc["xg_home"], 2), round(fc["xg_away"], 2)],
                           "top": fc["scores"][0], "source": "en vivo", "at": now().isoformat(),
                           "model_version": model.MODEL_VERSION}
    for m in season["matches"]:
        e = ms.get(m["id"])
        if e and m["status"] == "played" and m.get("hg") is not None:
            o = model.outcome_of(m)
            e.update(result=[m["hg"], m["ag"]], o=o, rps=round(model.rps(e["p"], o), 4),
                     logloss=round(model.logloss(e["p"], o), 4), hit=int(int(np.argmax(e["p"])) == o))
        elif e and m["status"] in ("admin", "void"):
            e.update(result=None, excluded=m.get("admin_reason"))
    scored = [e for e in ms.values() if "rps" in e]
    mlog["summary"] = {
        "n": len(scored),
        "rps": float(np.mean([e["rps"] for e in scored])) if scored else None,
        "logloss": float(np.mean([e["logloss"] for e in scored])) if scored else None,
        "accuracy": float(np.mean([e["hit"] for e in scored])) if scored else None,
        "n_live": sum(1 for e in scored if e["source"] == "en vivo"),
        "rps_live": (float(np.mean([e["rps"] for e in scored if e["source"] == "en vivo"]))
                     if any(e["source"] == "en vivo" for e in scored) else None),
        "baseline_rps": res["baseline"]["rps"],
    }
    return mlog


def write_outputs(cfg, season, seasons, names, fit, ratings, ranks, elo, res, hyper, summ, sim,
                  forecasts, forfeit, analysis, hist_pred, mlog, base, played, remaining, sel):
    focus = cfg["team"]
    meta = {"team": focus, "competition": cfg["competition"], "season": season["season"],
            "generated_at": now().isoformat(), "last_round": season["last_played_round"],
            "rounds": cfg["competition"]["rounds"], "colors": cfg.get("colors", {}),
            "tiebreak": cfg["tiebreak"], "calendar": "data/the-entes.ics"}
    (SITE_DATA / "the-entes.ics").write_bytes(feed.build(season["matches"], focus, now().astimezone(dt.timezone.utc)).encode())
    matches = []
    for m in season["matches"]:
        mm = {k: m.get(k) for k in ("id", "round", "date", "time", "venue", "home", "away", "hg", "ag",
                                     "status", "admin_reason", "note", "source")}
        if m["id"] in forecasts:
            fc = forecasts[m["id"]]
            mm["fc"] = {"p": [round(fc["p_home"], 4), round(fc["p_draw"], 4), round(fc["p_away"], 4)],
                        "xg": [round(fc["xg_home"], 2), round(fc["xg_away"], 2)],
                        "scores": fc["scores"][:3], "heat": fc["heat"], "pf": round(fc["p_forfeit"], 4)}
        matches.append(mm)
    evo = {}
    for r, rows in sorted(season["standings_by_round"].items()):
        for s in rows:
            evo.setdefault(s["team"], []).append({"r": r, "pos": s["pos"], "pts": s["points"]})
    teams = [{"name": t, "short": short_name(t), "code": season["team_codes"].get(t), "retired": t in season["retired"]}
             for t in season["teams"]]
    computed = league.compute_table(season["matches"], season["teams"], cfg,
                                    {s["team"]: s.get("sanction", 0) for s in season["standings"]})
    check = [s["team"] for s in season["standings"]
             if any(s[f] != next(c for c in computed if c["team"] == s["team"])[f] for f in ("points", "gf", "ga", "played"))]
    write_json(SITE_DATA / "league.json", {
        "meta": meta, "teams": teams, "standings": season["standings"], "evolution": evo,
        "matches": matches, "discrepancies": [], "integrity": {"mismatched_teams": check},
        "club_sanctions": season["club_sanctions"], "player_sanctions": [],
        "fair_play": season["fair_play"],
        "history": [{"season": s["season"], "standings": s["standings"]} for s in seasons[:-1]],
    }, compact=True)
    tidx = fit.teams
    try:
        chol = np.linalg.cholesky(fit.cov)
    except np.linalg.LinAlgError:
        chol = np.linalg.cholesky(fit.cov + 1e-9 * np.eye(len(fit.beta)))
    write_json(SITE_DATA / "model.json", {
        "hyper": hyper.as_dict(), "selection": {k: v for k, v in res.items()}, "selected_at": sel["at"],
        "ratings": {t: {**ratings[t], "elo": round(elo.get(t, 1500.0), 1), "rank_att": ranks["att"][t],
                        "rank_def": ranks["def"][t], "rank": ranks["overall"][t],
                        "forfeit": round(forfeit.get(t, 0), 4)} for t in tidx},
        "sim_params": {"teams": tidx, "beta": [round(float(x), 6) for x in fit.beta],
                       "chol": [[round(float(x), 6) for x in row[:i + 1]] for i, row in enumerate(chol)],
                       "forfeit": forfeit, "forfeit_deduction": cfg["model"].get("forfeit_deduction", 3),
                       "seed_note": "semilla fija en el navegador; resultados reproducibles con los mismos datos",
                       "points": [cfg["points"]["win"], cfg["points"]["draw"], cfg["points"]["loss"]],
                       "tiebreak": cfg["tiebreak"]["order"], "fair_play": season["fair_play"],
                       "base": {t: {"points": base[t]["points"], "gf": base[t]["gf"], "ga": base[t]["ga"]} for t in tidx},
                       "played": [{"home": m["home"], "away": m["away"], "hg": m["hg"], "ag": m["ag"]} for m in played],
                       "remaining": [{"id": m["id"], "round": m["round"], "home": m["home"], "away": m["away"],
                                      "status": m["status"], "hg": m.get("hg"), "ag": m.get("ag")} for m in remaining]},
    }, compact=True)
    write_json(SITE_DATA / "predictions.json", {**summ, "n_sims": sim["n_sims"], "generated_at": now().isoformat()},
               compact=True)
    write_json(SITE_DATA / "analysis.json", analysis, compact=True)
    write_json(SITE_DATA / "history.json", {"predictions": hist_pred, "matches": mlog}, compact=True)


def _write_status(cfg, log: Log, changed: bool, requests: int, t0, fatal=False):
    errs = read_json(HISTORY / "errors.json", [])
    errs = (errs + log.errors)[-200:]
    write_json(HISTORY / "errors.json", errs)
    chg = read_json(HISTORY / "changes.json", [])
    chg = (chg + [e for e in log.events if e["kind"] not in ("sin_cambios",)])[-500:]
    write_json(HISTORY / "changes.json", chg)
    st = read_json(SITE_DATA / "status.json", {})
    t = now()
    # se anota cada comprobación, aunque no haya cambios: entes/schedule.py decide con ella si toca la siguiente
    st.update({
        "checked_at": t.isoformat(),
        "updated_at": read_json(STATE, {}).get("updated_at"),
        "ok": not fatal,
        "last_run": {"changed": changed, "requests": requests, "seconds": round(time.time() - t0, 1),
                     "errors": len(log.errors)},
        "sources": [{"name": "Federación de Fútbol de Madrid · Fuenlabrada (Novanet)", "url": cfg["ffm"]["base_url"],
                     "mode": "automático cada día, y cada hora los domingos, con sesión de la cuenta del club (credenciales en secretos)",
                     "fetched": {k: v.get("fetched") for k, v in read_json(ffm_web.FFM_RAW / "_meta.json", {}).items()
                                 if k.startswith(tuple(ffm_web.season_keys(cfg["ffm"]["seasons"][0]) + x for x in ("jornada", "goleadores")))}}],
        "errors": errs[-30:], "changes": chg[-60:],
    })
    write_json(SITE_DATA / "status.json", st)


if __name__ == "__main__":
    sys.exit(main())
