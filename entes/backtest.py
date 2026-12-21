"""Validación walk-forward sobre temporadas anteriores y la actual.

Para cada jornada r se ajusta el modelo solo con la información disponible antes de r
(partidos de jornadas < r + prior de la temporada anterior) y se predicen los partidos de r.
Se comparan: base ingenua, Elo y Poisson con distintos hiperparámetros. Se elige la
configuración con menor RPS medio (Ranked Probability Score).
"""
from __future__ import annotations

import datetime as dt
import itertools
import math

import numpy as np

from .model import (EloParams, Hyper, elo_probs, elo_update, fit_arrays, logloss, outcome_of,
                    outcome_probs, rps, score_grid)


def _season_arrays(season: dict):
    ms = [m for m in season["matches"] if m["status"] == "played"]
    teams = sorted({t for m in ms for t in (m["home"], m["away"])})
    idx = {t: i for i, t in enumerate(teams)}
    d0 = min(dt.date.fromisoformat(m["date"]) for m in ms)
    return {
        "season": season["season"], "teams": teams, "idx": idx, "ms": ms,
        "ih": np.array([idx[m["home"]] for m in ms]), "ia": np.array([idx[m["away"]] for m in ms]),
        "hg": np.array([m["hg"] for m in ms], float), "ag": np.array([m["ag"] for m in ms], float),
        "rnd": np.array([m["round"] for m in ms]),
        "day": np.array([(dt.date.fromisoformat(m["date"]) - d0).days for m in ms], float),
    }


def _prior_vectors(prev_final: dict | None, teams: list[str]):
    if not prev_final:
        return None, None
    return ([prev_final.get(t, (0.0, 0.0))[0] for t in teams], [prev_final.get(t, (0.0, 0.0))[1] for t in teams])


def poisson_walk(seasons: list[dict], hyper: Hyper, ks=((0.0, 1.0),), min_round: int = 2, eval_from: int = 1):
    """Devuelve registros de predicción por partido para cada k de sobredispersión."""
    recs = {k: [] for k in ks}
    prev_final = None
    for si, S in enumerate(seasons):
        A = _season_arrays(S)
        T = len(A["teams"])
        pa, pd_ = _prior_vectors(prev_final, A["teams"])
        rounds = sorted(set(A["rnd"].tolist()))
        for r in rounds:
            test = A["rnd"] == r
            train = A["rnd"] < r
            if si < eval_from or r < min_round:
                continue
            ref_day = A["day"][test].min()
            w = np.exp(-hyper.xi * np.maximum(0, ref_day - A["day"][train]))
            beta, _, _ = fit_arrays(A["ih"][train], A["ia"][train], A["hg"][train], A["ag"][train], w, T,
                                    hyper, pa, pd_)
            for j in np.where(test)[0]:
                ih, ia = A["ih"][j], A["ia"][j]
                lh = math.exp(beta[0] + (beta[1] if hyper.home else 0) + beta[2 + ih] - beta[2 + T + ia])
                la = math.exp(beta[0] + beta[2 + ia] - beta[2 + T + ih])
                m = A["ms"][j]
                for k in ks:
                    g = score_grid(lh, la, k[0], k[1])
                    p = outcome_probs(g)
                    o = outcome_of(m)
                    sl = g[min(m["hg"], g.shape[0] - 1), min(m["ag"], g.shape[1] - 1)]
                    recs[k].append({"season": S["season"], "round": int(r), "p": p, "o": o, "id": m["id"],
                                    "home": m["home"], "away": m["away"], "hg": m["hg"], "ag": m["ag"],
                                    "score_ll": math.log(max(sl, 1e-9)), "xg": (lh, la)})
        # fuerzas al final de temporada -> prior de la siguiente
        w = np.exp(-hyper.xi * np.maximum(0, A["day"].max() - A["day"]))
        beta, _, _ = fit_arrays(A["ih"], A["ia"], A["hg"], A["ag"], w, T, hyper, pa, pd_)
        prev_final = {t: (float(beta[2 + i]), float(beta[2 + T + i])) for t, i in A["idx"].items()}
    return recs, prev_final


def elo_walk(seasons: list[dict], p: EloParams, min_round: int = 2, eval_from: int = 1):
    recs, r = [], {}
    for si, S in enumerate(seasons):
        r = {t: 1500 + p.carry * (v - 1500) for t, v in r.items()}
        for m in sorted([m for m in S["matches"] if m["status"] == "played"], key=lambda m: (m["round"], m["date"])):
            if si >= eval_from and m["round"] >= min_round:
                pr = elo_probs(r.get(m["home"], 1500.0), r.get(m["away"], 1500.0), p)
                recs.append({"season": S["season"], "round": m["round"], "p": pr, "o": outcome_of(m)})
            elo_update(r, m, p)
    return recs, r


def baseline_walk(seasons, min_round=2, eval_from=1):
    recs, counts = [], np.array([1.0, 1.0, 1.0])
    for si, S in enumerate(seasons):
        for m in sorted([m for m in S["matches"] if m["status"] == "played"], key=lambda m: m["round"]):
            if si >= eval_from and m["round"] >= min_round:
                p = tuple(counts / counts.sum())
                recs.append({"season": S["season"], "round": m["round"], "p": p, "o": outcome_of(m)})
            counts[outcome_of(m)] += 1
    return recs


def summarize(recs):
    if not recs:
        return {}
    out = {
        "n": len(recs),
        "rps": float(np.mean([rps(x["p"], x["o"]) for x in recs])),
        "logloss": float(np.mean([logloss(x["p"], x["o"]) for x in recs])),
        "brier": float(np.mean([sum((x["p"][i] - (1 if x["o"] == i else 0)) ** 2 for i in range(3)) for x in recs])),
        "accuracy": float(np.mean([int(np.argmax(x["p"]) == x["o"]) for x in recs])),
    }
    if "score_ll" in recs[0]:
        out["score_logloss"] = float(-np.mean([x["score_ll"] for x in recs]))
    return out


def calibration(recs, bins=5):
    """Calibración: probabilidad prevista vs frecuencia observada (victorias locales y visitantes)."""
    pts = []
    for x in recs:
        pts.append((x["p"][0], x["o"] == 0))
        pts.append((x["p"][2], x["o"] == 2))
    pts.sort()
    out = []
    for chunk in np.array_split(np.arange(len(pts)), bins):
        if len(chunk):
            out.append({"pred": float(np.mean([pts[i][0] for i in chunk])),
                        "obs": float(np.mean([pts[i][1] for i in chunk])), "n": int(len(chunk))})
    return out


def select(seasons: list[dict], log=print) -> dict:
    """Búsqueda en rejilla. seasons en orden cronológico; la primera solo sirve de prior."""
    # 1) fuerza: decaimiento, contracción, arrastre y ventaja local (criterio: RPS)
    grid = list(itertools.product([0.0, 0.004, 0.01], [0.15, 0.22, 0.3, 0.45], [0.0, 0.3, 0.6], [False, True]))
    results = []
    for xi, sigma, carry, home in grid:
        h = Hyper(xi=xi, sigma=sigma, carry=carry, home=home)
        recs, _ = poisson_walk(seasons, h)
        results.append({**h.as_dict(), **summarize(recs[(0.0, 1.0)])})
    results.sort(key=lambda r: r["rps"])
    best_nohome = min((r for r in results if not r["home"]), key=lambda r: r["rps"])
    best_home = min((r for r in results if r["home"]), key=lambda r: r["rps"])
    n = best_nohome["n"]
    # contraste de razón de verosimilitudes (aprox.) sobre la verosimilitud predictiva de marcadores
    lr = 2 * n * (best_nohome["score_logloss"] - best_home["score_logloss"])
    home_relevant = lr > 3.84 and best_home["rps"] < best_nohome["rps"]
    base_h = best_home if home_relevant else best_nohome
    # 2) forma de la distribución de goles: sobredispersión k y factor de empate (criterio: log-loss de marcador)
    shape = [(k, d) for k in (0.0, 6.0, 12.0, 25.0) for d in (0.6, 0.75, 0.9, 1.0)]
    h = Hyper(xi=base_h["xi"], sigma=base_h["sigma"], carry=base_h["carry"], home=base_h["home"])
    recs_shape, _ = poisson_walk(seasons, h, tuple(shape))
    shape_res = sorted(({"k": k, "draw": d, **summarize(recs_shape[(k, d)])} for k, d in shape),
                       key=lambda r: r["score_logloss"] + r["rps"])
    chosen = {**base_h, **shape_res[0]}
    # Elo
    elo_res = []
    for k, carry, th in itertools.product([20, 30, 45], [0.5, 0.8], [0.1, 0.2, 0.3]):
        p = EloParams(k=k, carry=carry, draw_theta=th)
        recs, _ = elo_walk(seasons, p)
        elo_res.append({"k": k, "carry": carry, "draw_theta": th, **summarize(recs)})
    elo_res.sort(key=lambda r: r["rps"])
    base = summarize(baseline_walk(seasons))
    hyper = Hyper(xi=chosen["xi"], sigma=chosen["sigma"], carry=chosen["carry"], home=chosen["home"],
                  k=chosen["k"], draw=chosen["draw"])
    recs, _ = poisson_walk(seasons, hyper, ((hyper.k, hyper.draw),))
    recs = {hyper.k: recs[(hyper.k, hyper.draw)]}
    by_season = {}
    for s in sorted({x["season"] for x in recs[hyper.k]}):
        by_season[s] = summarize([x for x in recs[hyper.k] if x["season"] == s])
    elo_best = elo_res[0]
    elo_recs, _ = elo_walk(seasons, EloParams(k=elo_best["k"], carry=elo_best["carry"], draw_theta=elo_best["draw_theta"]))
    log(f"Validación: Poisson RPS {chosen['rps']:.4f} · Elo {elo_best['rps']:.4f} · base {base['rps']:.4f}")
    return {
        "chosen": chosen, "home_advantage": {"lr_stat": lr, "relevant": bool(home_relevant),
                                             "rps_with": best_home["rps"], "rps_without": best_nohome["rps"]},
        "poisson_top": results[:10], "shape_top": shape_res[:6], "elo_best": elo_best, "baseline": base,
        "by_season": by_season,
        "calibration": calibration(recs[hyper.k]),
        "calibration_elo": calibration(elo_recs),
        "n_configs": len(results),
        "draw_rate_observed": float(np.mean([x["o"] == 1 for x in recs[hyper.k]])),
        "draw_rate_predicted": float(np.mean([x["p"][1] for x in recs[hyper.k]])),
    }
