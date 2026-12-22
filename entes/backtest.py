"""Validación temporal del modelo (walk-forward) y selección de hiperparámetros.

Reglas que garantizan que no hay información futura:
  - Corte por FECHA, no por número de jornada: para predecir los partidos del día d solo se usan
    partidos jugados en días < d. Un partido aplazado (jornada 2 jugada en febrero) no entra en el
    entrenamiento hasta su fecha real.
  - El prior de una temporada sale del ajuste de la temporada anterior completa (ya terminada).
  - Las jornadas 1 de cada temporada no se evalúan (solo hay prior).

Tres usos distintos, que no se mezclan:
  1. Selección (producción): se eligen los hiperparámetros con TODAS las temporadas evaluables.
     Su RPS es optimista (se eligió mirando esos mismos partidos): se publica como «dentro de muestra».
  2. Evaluación independiente (validación anidada): para cada temporada E_k se eligen los
     hiperparámetros solo con E_1..E_{k-1} y se evalúa en E_k. Es la cifra honesta de rendimiento.
  3. Contraste de factores: la misma validación anidada con un factor desactivado
     (ventaja local, sobredispersión, corrección de empates, decaimiento, arrastre) para ver
     si cada factor mejora realmente fuera de muestra.
"""
from __future__ import annotations

import datetime as dt
import itertools
import math

import numpy as np

from .model import (EloParams, Hyper, elo_probs, elo_update, fit_arrays, logloss, outcome_of,
                    outcome_probs, rps, score_grid)

MIN_ROUND = 2
# rejillas ampliadas tras comprobar que el óptimo caía en el borde (xi=0,01; sigma=0,45; empates 0,75 con
# exceso de empates previstos). Ampliarlas es legítimo porque la evaluación es anidada.
GRID_STRENGTH = {"xi": [0.0, 0.004, 0.01, 0.02], "sigma": [0.22, 0.3, 0.45, 0.6, 0.8], "carry": [0.0, 0.3, 0.6, 0.85],
                 "home": [False, True]}
GRID_SHAPE = {"k": [0.0, 6.0, 12.0, 25.0], "draw": [0.4, 0.5, 0.6, 0.75, 0.9, 1.0]}
GRID_ELO = {"k": [20, 30, 45], "carry": [0.5, 0.8], "draw_theta": [0.1, 0.2, 0.3]}
ABLATIONS = {
    "ventaja_local": {"home": [False]},
    "sobredispersion": {"k": [0.0]},
    "correccion_empates": {"draw": [1.0]},
    "decaimiento_temporal": {"xi": [0.0]},
    "arrastre_temporada_anterior": {"carry": [0.0]},
}


def _played_sorted(season):
    return sorted([m for m in season["matches"] if m["status"] == "played" and m.get("date")],
                  key=lambda m: (m["date"], m["round"]))


def _season_arrays(season: dict):
    ms = _played_sorted(season)
    teams = sorted({t for m in ms for t in (m["home"], m["away"])})
    idx = {t: i for i, t in enumerate(teams)}
    d0 = dt.date.fromisoformat(ms[0]["date"]) if ms else dt.date.today()
    return {
        "season": season["season"], "teams": teams, "idx": idx, "ms": ms,
        "ih": np.array([idx[m["home"]] for m in ms], int), "ia": np.array([idx[m["away"]] for m in ms], int),
        "hg": np.array([m["hg"] for m in ms], float), "ag": np.array([m["ag"] for m in ms], float),
        "rnd": np.array([m["round"] for m in ms], int),
        "day": np.array([(dt.date.fromisoformat(m["date"]) - d0).days for m in ms], float),
    }


def _prior_vectors(prev_final: dict | None, teams: list[str]):
    if not prev_final:
        return None, None
    return ([prev_final.get(t, (0.0, 0.0))[0] for t in teams], [prev_final.get(t, (0.0, 0.0))[1] for t in teams])


def poisson_walk(seasons: list[dict], hyper: Hyper, ks=((0.0, 1.0),), record: set | None = None,
                 min_round: int = MIN_ROUND):
    """Predicciones walk-forward por partido. record: temporadas a registrar (None = todas menos la 1ª)."""
    recs = {k: [] for k in ks}
    prev_final = None
    for si, S in enumerate(seasons):
        A = _season_arrays(S)
        T = len(A["teams"])
        if T == 0:
            continue
        pa, pd_ = _prior_vectors(prev_final, A["teams"])
        want = (si > 0) if record is None else (S["season"] in record)
        if want:
            for d in sorted(set(A["day"][A["rnd"] >= min_round].tolist())):
                test = (A["day"] == d) & (A["rnd"] >= min_round)
                train = A["day"] < d
                w = np.exp(-hyper.xi * (d - A["day"][train]))
                beta, _, _ = fit_arrays(A["ih"][train], A["ia"][train], A["hg"][train], A["ag"][train], w, T,
                                        hyper, pa, pd_)
                for j in np.where(test)[0]:
                    ih, ia = A["ih"][j], A["ia"][j]
                    lh = math.exp(beta[0] + (beta[1] if hyper.home else 0) + beta[2 + ih] - beta[2 + T + ia])
                    la = math.exp(beta[0] + beta[2 + ia] - beta[2 + T + ih])
                    m = A["ms"][j]
                    o = outcome_of(m)
                    for k in ks:
                        g = score_grid(lh, la, k[0], k[1])
                        sl = g[min(m["hg"], g.shape[0] - 1), min(m["ag"], g.shape[1] - 1)]
                        recs[k].append({"season": S["season"], "round": int(A["rnd"][j]), "date": m["date"],
                                        "p": outcome_probs(g), "o": o, "id": m["id"],
                                        "home": m["home"], "away": m["away"], "hg": m["hg"], "ag": m["ag"],
                                        "score_ll": math.log(max(sl, 1e-12)), "xg": (lh, la)})
        # fuerzas al final de la temporada (ya terminada) -> prior de la siguiente
        w = np.exp(-hyper.xi * (A["day"].max() - A["day"]))
        beta, _, _ = fit_arrays(A["ih"], A["ia"], A["hg"], A["ag"], w, T, hyper, pa, pd_)
        prev_final = {t: (float(beta[2 + i]), float(beta[2 + T + i])) for t, i in A["idx"].items()}
    return recs, prev_final


def elo_walk(seasons: list[dict], p: EloParams, record: set | None = None, min_round: int = MIN_ROUND):
    recs, r = [], {}
    for si, S in enumerate(seasons):
        r = {t: 1500 + p.carry * (v - 1500) for t, v in r.items()}
        want = (si > 0) if record is None else (S["season"] in record)
        by_day: dict[str, list] = {}
        for m in _played_sorted(S):
            by_day.setdefault(m["date"], []).append(m)
        for day in sorted(by_day):
            ms = by_day[day]
            if want:  # todos los partidos de un día se predicen antes de actualizar con ninguno
                for m in ms:
                    if m["round"] >= min_round:
                        recs.append({"season": S["season"], "round": m["round"], "id": m["id"], "o": outcome_of(m),
                                     "p": elo_probs(r.get(m["home"], 1500.0), r.get(m["away"], 1500.0), p)})
            for m in ms:
                elo_update(r, m, p)
    return recs, r


def baseline_walk(seasons, record: set | None = None, min_round: int = MIN_ROUND):
    """Referencia ingenua: frecuencias acumuladas de 1/X/2 hasta el día anterior."""
    recs, counts = [], np.array([1.0, 1.0, 1.0])
    for si, S in enumerate(seasons):
        want = (si > 0) if record is None else (S["season"] in record)
        by_day: dict[str, list] = {}
        for m in _played_sorted(S):
            by_day.setdefault(m["date"], []).append(m)
        for day in sorted(by_day):
            p = tuple(counts / counts.sum())
            for m in by_day[day]:
                if want and m["round"] >= min_round:
                    recs.append({"season": S["season"], "round": m["round"], "id": m["id"], "p": p, "o": outcome_of(m)})
            for m in by_day[day]:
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
        out["goals_mae"] = float(np.mean([(abs(x["xg"][0] - x["hg"]) + abs(x["xg"][1] - x["ag"])) / 2 for x in recs]))
        out["goals_bias"] = float(np.mean([(x["xg"][0] - x["hg"] + x["xg"][1] - x["ag"]) / 2 for x in recs]))
    return out


def calibration(recs, bins=5):
    """Probabilidad prevista vs frecuencia observada (victoria local y visitante), por quintiles."""
    pts = sorted([(x["p"][0], x["o"] == 0) for x in recs] + [(x["p"][2], x["o"] == 2) for x in recs])
    out = []
    for chunk in np.array_split(np.arange(len(pts)), bins):
        if len(chunk):
            out.append({"pred": float(np.mean([pts[i][0] for i in chunk])),
                        "obs": float(np.mean([pts[i][1] for i in chunk])), "n": int(len(chunk))})
    return out


def paired_bootstrap(a_recs, b_recs, n_boot: int = 4000, seed: int = 7) -> dict:
    """Diferencia de RPS medio (a − b) en los mismos partidos, con intervalo bootstrap del 90 %."""
    bi = {x["id"]: x for x in b_recs}
    d = np.array([rps(x["p"], x["o"]) - rps(bi[x["id"]]["p"], x["o"]) for x in a_recs if x["id"] in bi])
    if not len(d):
        return {}
    rng = np.random.default_rng(seed)
    boots = d[rng.integers(0, len(d), (n_boot, len(d)))].mean(axis=1)
    lo, hi = np.percentile(boots, [5, 95])
    return {"diff": float(d.mean()), "ci90": [float(lo), float(hi)], "n": int(len(d)),
            "significativa": bool(hi < 0 or lo > 0)}


def blend(a_recs, b_recs, w=0.5):
    """Combinación lineal de probabilidades de dos modelos (mismos partidos)."""
    bi = {x["id"]: x for x in b_recs}
    out = []
    for x in a_recs:
        y = bi.get(x["id"])
        if y:
            out.append({**x, "p": tuple(w * x["p"][i] + (1 - w) * y["p"][i] for i in range(3))})
    return out


def _grid(base: dict, restrict: dict | None):
    g = {k: (restrict or {}).get(k, v) for k, v in base.items()}
    keys = list(g)
    return [dict(zip(keys, vals)) for vals in itertools.product(*(g[k] for k in keys))]


def tune(seasons: list[dict], record: set, restrict: dict | None = None) -> dict:
    """Elige hiperparámetros con los partidos de 'record'. Dos etapas: fuerza (RPS) y forma (log-loss de marcador + RPS)."""
    res = []
    for g in _grid(GRID_STRENGTH, restrict):
        h = Hyper(**g)
        recs, _ = poisson_walk(seasons, h, record=record)
        res.append({**h.as_dict(), **summarize(recs[(0.0, 1.0)])})
    res = [r for r in res if r.get("n")]
    res.sort(key=lambda r: r["rps"])
    best = res[0]
    h = Hyper(xi=best["xi"], sigma=best["sigma"], carry=best["carry"], home=best["home"])
    shapes = [(s["k"], s["draw"]) for s in _grid(GRID_SHAPE, restrict)]
    recs, _ = poisson_walk(seasons, h, tuple(shapes), record=record)
    shape_res = sorted(({"k": k, "draw": d, **summarize(recs[(k, d)])} for k, d in shapes),
                       key=lambda r: r["score_logloss"] + r["rps"])
    elo_res = []
    for g in _grid(GRID_ELO, None):
        e, _ = elo_walk(seasons, EloParams(**g), record=record)
        elo_res.append({**g, **summarize(e)})
    elo_res.sort(key=lambda r: r["rps"])
    chosen = {**h.as_dict(), "k": shape_res[0]["k"], "draw": shape_res[0]["draw"]}
    hyper = Hyper(**chosen)
    p_recs, _ = poisson_walk(seasons, hyper, ((hyper.k, hyper.draw),), record=record)
    p_recs = p_recs[(hyper.k, hyper.draw)]
    e_recs, _ = elo_walk(seasons, EloParams(**{k: elo_res[0][k] for k in GRID_ELO}), record=record)
    # ¿mejora la combinación Poisson + Elo dentro de la muestra de ajuste?
    blends = {w: summarize(blend(p_recs, e_recs, w))["rps"] for w in (1.0, 0.75, 0.5)}
    w_best = min(blends, key=blends.get)
    return {"hyper": chosen, "elo": {k: elo_res[0][k] for k in GRID_ELO}, "blend_w": w_best,
            "fit_metrics": summarize(p_recs), "poisson_top": res[:8], "shape_top": shape_res[:6],
            "elo_metrics": summarize(e_recs), "n_configs": len(res) * len(shapes)}


def _eval(seasons, t: dict, record: set) -> dict:
    hyper = Hyper(**t["hyper"])
    p, _ = poisson_walk(seasons, hyper, ((hyper.k, hyper.draw),), record=record)
    p = p[(hyper.k, hyper.draw)]
    e, _ = elo_walk(seasons, EloParams(**t["elo"]), record=record)
    return {"poisson": p, "elo": e, "blend": blend(p, e, t["blend_w"]), "baseline": baseline_walk(seasons, record=record)}


def nested(seasons: list[dict], restrict: dict | None = None) -> dict:
    """Validación anidada: elige con las temporadas anteriores y evalúa en la siguiente."""
    evaluable = [s["season"] for s in seasons[1:]]
    out = {"poisson": [], "elo": [], "blend": [], "baseline": [], "folds": []}
    for k in range(1, len(evaluable)):
        t = tune(seasons, set(evaluable[:k]), restrict)
        ev = _eval(seasons, t, {evaluable[k]})
        for key in ("poisson", "elo", "blend", "baseline"):
            out[key] += ev[key]
        out["folds"].append({"tuned_on": evaluable[:k], "evaluated_on": evaluable[k], "hyper": t["hyper"],
                             "blend_w": t["blend_w"], **{f"rps_{m}": summarize(ev[m]).get("rps")
                                                         for m in ("poisson", "elo", "blend", "baseline")}})
    return out


def select(seasons: list[dict], log=print) -> dict:
    """Selección para producción + evaluación independiente + contraste de factores."""
    evaluable = {s["season"] for s in seasons[1:]}
    prod = tune(seasons, evaluable)
    nst = nested(seasons)
    independent = {m: summarize(nst[m]) for m in ("poisson", "elo", "blend", "baseline")}
    by_season = {}
    for s in sorted({x["season"] for x in nst["poisson"]}):
        by_season[s] = {m: summarize([x for x in nst[m] if x["season"] == s]) for m in ("poisson", "elo", "baseline")}
    factors = {}
    for name, restrict in ABLATIONS.items():
        alt = nested(seasons, restrict)
        a, b = summarize(alt["poisson"]), independent["poisson"]
        factors[name] = {"rps_sin_factor": a["rps"], "rps_con_factor": b["rps"], "mejora": a["rps"] - b["rps"],
                         "logloss_sin_factor": a["logloss"], "logloss_con_factor": b["logloss"]}
    best_indep = min(("poisson", "elo", "blend"), key=lambda m: independent[m]["rps"])
    comparisons = {"poisson_vs_elo": paired_bootstrap(nst["poisson"], nst["elo"]),
                   "combinado_vs_poisson": paired_bootstrap(nst["blend"], nst["poisson"]),
                   "poisson_vs_base": paired_bootstrap(nst["poisson"], nst["baseline"])}
    log(f"Evaluación independiente (anidada): Poisson RPS {independent['poisson']['rps']:.4f} · "
        f"Elo {independent['elo']['rps']:.4f} · combinado {independent['blend']['rps']:.4f} · "
        f"base {independent['baseline']['rps']:.4f} (n={independent['poisson']['n']})")
    fm = prod["fit_metrics"]
    return {
        "chosen": {**prod["hyper"], **fm},      # compatibilidad: métricas DENTRO de muestra
        "in_sample": {"poisson": fm, "elo": prod["elo_metrics"], "note": "optimista: elegido con estos mismos partidos"},
        "independent": independent,
        "independent_by_season": by_season,
        "folds": nst["folds"],
        "best_independent_model": best_indep,
        "comparisons": comparisons,
        "factors": factors,
        "calibration": calibration(nst["poisson"]),
        "calibration_elo": calibration(nst["elo"]),
        "elo_best": {**prod["elo"], **prod["elo_metrics"]},
        "blend_w": prod["blend_w"],
        "baseline": independent["baseline"],
        "poisson_top": prod["poisson_top"], "shape_top": prod["shape_top"], "n_configs": prod["n_configs"],
        "draw_rate_observed": float(np.mean([x["o"] == 1 for x in nst["poisson"]])) if nst["poisson"] else None,
        "draw_rate_predicted": float(np.mean([x["p"][1] for x in nst["poisson"]])) if nst["poisson"] else None,
        "method": "walk-forward por fecha; selección anidada por temporadas",
    }
