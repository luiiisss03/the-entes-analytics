"""Pruebas del motor estadístico: coherencia Python–JavaScript, incomparecencias, reproducibilidad,
ausencia de información futura y validación anidada."""
import datetime as dt
import json
import os
import shutil
import subprocess
import sys
from pathlib import Path

import numpy as np
import pytest

from entes import backtest, model, simulate

ROOT = Path(__file__).resolve().parents[1]


def _synthetic(seed=0, n_teams=8, legs=2, d0=dt.date(2026, 9, 6)):
    """Liga sintética a doble vuelta con fuerzas conocidas; una jornada por domingo."""
    rng = np.random.default_rng(seed)
    teams = [f"T{i}" for i in range(n_teams)]
    att = np.linspace(0.5, -0.5, n_teams)
    dfn = np.linspace(0.4, -0.4, n_teams)
    pairs = [(i, j) for i in range(n_teams) for j in range(n_teams) if i != j]
    rng.shuffle(pairs)
    per_round = n_teams // 2
    ms = []
    for k in range(legs):
        for n, (i, j) in enumerate(pairs):
            r = k * len(pairs) // per_round + n // per_round + 1
            lh = np.exp(np.log(2.8) + att[i] - dfn[j])
            la = np.exp(np.log(2.8) + att[j] - dfn[i])
            ms.append({"id": f"{seed}-{k}-{i}-{j}", "round": r, "home": teams[i], "away": teams[j],
                       "hg": int(rng.poisson(lh)), "ag": int(rng.poisson(la)), "status": "played",
                       "date": (d0 + dt.timedelta(days=7 * (r - 1))).isoformat()})
    return teams, ms


def _sim_params(fit, teams, base, played, remaining, forfeit, deduction=3):
    chol = np.linalg.cholesky(fit.cov)
    return {"teams": fit.teams, "beta": [float(x) for x in fit.beta],
            "chol": [[float(x) for x in row[:i + 1]] for i, row in enumerate(chol)],
            "forfeit": forfeit, "forfeit_deduction": deduction, "points": [3, 1, 0],
            "tiebreak": list(simulate.CRITERIA), "fair_play": {},
            "base": base, "played": played, "remaining": remaining}


def _scenario():
    teams, ms = _synthetic(3)
    h = model.Hyper(xi=0.0, sigma=0.5, carry=0.0, home=True, k=6.0, draw=0.75)
    played = [m for m in ms if m["round"] <= 6]
    fit = model.fit_poisson(played, teams, h, dt.date(2026, 10, 20))
    base = {t: {"points": 0, "gf": 0, "ga": 0} for t in teams}
    for m in played:
        for t, f, a in ((m["home"], m["hg"], m["ag"]), (m["away"], m["ag"], m["hg"])):
            base[t]["points"] += 3 if f > a else 1 if f == a else 0
            base[t]["gf"] += f
            base[t]["ga"] += a
    remaining = []
    for m in ms:
        if m["round"] > 6:
            remaining.append({"id": m["id"], "round": m["round"], "home": m["home"], "away": m["away"],
                              "status": "scheduled", "hg": None, "ag": None})
    remaining[0].update(status="fixed", hg=3, ag=0)  # resultado adjudicado (rival retirado)
    forfeit = {t: 0.0 for t in teams}
    forfeit["T7"], forfeit["T6"] = 0.12, 0.06
    return fit, h, teams, base, played, remaining, forfeit


@pytest.mark.skipif(shutil.which("node") is None, reason="Node.js no disponible")
def test_python_and_browser_engines_agree():
    """El simulador del navegador y el de Python deben dar la misma distribución (dentro del error Monte Carlo)."""
    fit, h, teams, base, played, remaining, forfeit = _scenario()
    N = 40000
    sim = simulate.simulate(fit, teams, base, played, remaining, forfeit, N, 11)
    py = {r["team"]: r for r in simulate.summarize(sim, "T3")["table"]}
    params = _sim_params(fit, teams, base, [{k: m[k] for k in ("home", "away", "hg", "ag")} for m in played],
                         remaining, forfeit)
    arg = json.dumps({"params": params, "hyper": h.as_dict(), "n": N, "seed": 99, "focus": "T3"})
    out = subprocess.run(["node", str(ROOT / "tests" / "run_simcore.js")], input=arg, capture_output=True,
                         text=True, check=True, timeout=300)
    js = {r["team"]: r for r in json.loads(out.stdout)["table"]}
    worst = 0.0
    for t in teams:
        for k in range(len(teams)):
            p, q = py[t]["pos_probs"][k], js[t]["pos_probs"][k]
            se = np.sqrt(max(p * (1 - p), 1e-4) * 2 / N)
            worst = max(worst, abs(p - q) / se)
            assert abs(p - q) < 5 * se + 0.002, (t, k + 1, p, q)
        sd = js[t]["pts_sd"]
        assert abs(py[t]["exp_pts"] - js[t]["exp_pts"]) < 5 * sd * np.sqrt(2 / N) + 0.02, t
    assert worst < 5


def test_forfeit_deduction_and_double_forfeit():
    teams = ["A", "B", "C"]
    fit = model.Fit(teams=teams, beta=np.r_[np.log(2.5), 0, np.zeros(6)], cov=np.eye(8) * 1e-9,
                    hyper=model.Hyper(), n_matches=0)
    base = {t: {"points": 10, "gf": 10, "ga": 10} for t in teams}
    rem = [{"id": "1", "home": "A", "away": "B", "status": "scheduled"},
           {"id": "2", "home": "C", "away": "A", "status": "scheduled"}]
    # A nunca se presenta: pierde 0-3 y le descuentan 3 puntos en cada partido
    sim = simulate.simulate(fit, teams, base, [], rem, {"A": 1.0}, 200, 1)
    ia = teams.index("A")
    assert (sim["pts"][:, ia] == 10 - 6).all()
    assert (sim["gf"][:, ia] == 10).all() and (sim["gd"][:, ia] == -6).all()
    assert (sim["pts"][:, teams.index("B")] == 13).all()
    # doble incomparecencia: nadie puntúa y ambos pierden 3 puntos
    sim = simulate.simulate(fit, teams, base, [], rem[:1], {"A": 1.0, "B": 1.0}, 200, 1)
    assert (sim["pts"][:, ia] == 7).all() and (sim["pts"][:, teams.index("B")] == 7).all()
    assert (sim["outcome"]["1"] == 3).all()


def test_forecast_probabilities_sum_to_one_with_forfeits():
    teams, ms = _synthetic(1)
    fit = model.fit_poisson(ms, teams, model.Hyper(k=6, draw=0.75), dt.date(2027, 3, 1))
    fc = model.match_forecast(fit, "T0", "T5", {"T0": 0.2, "T5": 0.3})
    total = fc["p_home"] + fc["p_draw"] + fc["p_away"] + fc["p_double_forfeit"]
    assert abs(total - 1) < 1e-9
    assert abs(fc["p_double_forfeit"] - 0.06) < 1e-12


def test_forecast_is_reproducible_across_processes():
    """La semilla no puede depender de hash() de Python (cambia en cada proceso)."""
    code = ("import datetime as dt, sys; sys.path.insert(0, r'%s'); from tests.test_engines import _synthetic;"
            "from entes import model; t, ms = _synthetic(2);"
            "f = model.fit_poisson(ms, t, model.Hyper(k=6), dt.date(2027, 3, 1));"
            "print(repr(model.match_forecast(f, 'T1', 'T4')['p_home']))") % ROOT
    vals = set()
    for seed in ("1", "2", "3"):
        env = {**os.environ, "PYTHONHASHSEED": seed}
        vals.add(subprocess.run([sys.executable, "-c", code], capture_output=True, text=True, env=env,
                                cwd=ROOT, check=True).stdout.strip())
    assert len(vals) == 1, vals


def _two_seasons():
    t1, m1 = _synthetic(4, d0=dt.date(2025, 9, 7))
    t2, m2 = _synthetic(5, d0=dt.date(2026, 9, 6))
    return [{"season": "2025/26", "matches": m1}, {"season": "2026/27", "matches": m2}]


def test_walk_forward_uses_no_future_information():
    """Cambiar resultados posteriores a un día no puede alterar ninguna predicción de ese día o anteriores."""
    seasons = _two_seasons()
    h = model.Hyper(xi=0.01, sigma=0.4, carry=0.5, k=6, draw=0.8)
    base, _ = backtest.poisson_walk(seasons, h, ((h.k, h.draw),))
    cut = "2026-11-15"
    altered = json.loads(json.dumps(seasons))
    for m in altered[1]["matches"]:
        if m["date"] >= cut:
            m["hg"], m["ag"] = m["ag"] + 4, m["hg"]
    alt, _ = backtest.poisson_walk(altered, h, ((h.k, h.draw),))
    a = {x["id"]: x["p"] for x in base[(h.k, h.draw)] if x["date"] <= cut}
    b = {x["id"]: x["p"] for x in alt[(h.k, h.draw)] if x["date"] <= cut}
    assert a and a.keys() == b.keys()
    assert all(np.allclose(a[k], b[k]) for k in a)


def test_postponed_match_not_used_before_its_date():
    """Un partido de la jornada 2 jugado meses después no entra en el entrenamiento de la jornada 3."""
    seasons = _two_seasons()
    h = model.Hyper(xi=0.0, sigma=0.4, carry=0.5)
    ms = seasons[1]["matches"]
    late = next(m for m in ms if m["round"] == 2)
    late["date"] = "2027-03-07"  # aplazado
    base, _ = backtest.poisson_walk(seasons, h)
    late["hg"], late["ag"] = 15, 0
    alt, _ = backtest.poisson_walk(seasons, h)
    r3a = [x["p"] for x in base[(0.0, 1.0)] if x["season"] == "2026/27" and x["round"] == 3]
    r3b = [x["p"] for x in alt[(0.0, 1.0)] if x["season"] == "2026/27" and x["round"] == 3]
    assert r3a and np.allclose(r3a, r3b)


def test_elo_predicts_whole_day_before_updating():
    seasons = _two_seasons()
    recs, _ = backtest.elo_walk(seasons, model.EloParams(k=30, carry=0.8, draw_theta=0.2))
    altered = json.loads(json.dumps(seasons))
    day = sorted({m["date"] for m in altered[1]["matches"]})[5]
    for m in altered[1]["matches"]:
        if m["date"] == day:
            m["hg"], m["ag"] = 9, 0
    recs2, _ = backtest.elo_walk(altered, model.EloParams(k=30, carry=0.8, draw_theta=0.2))
    p1 = {x["id"]: x["p"] for x in recs}
    p2 = {x["id"]: x["p"] for x in recs2}
    same_day = [m["id"] for m in altered[1]["matches"] if m["date"] == day]
    assert all(np.allclose(p1[i], p2[i]) for i in same_day)


def test_nested_validation_never_evaluates_on_tuning_data(monkeypatch):
    monkeypatch.setattr(backtest, "GRID_STRENGTH", {"xi": [0.0], "sigma": [0.3, 0.5], "carry": [0.5], "home": [False]})
    monkeypatch.setattr(backtest, "GRID_SHAPE", {"k": [0.0, 6.0], "draw": [1.0]})
    monkeypatch.setattr(backtest, "GRID_ELO", {"k": [30], "carry": [0.8], "draw_theta": [0.2]})
    seasons = _two_seasons() + [{"season": "2027/28", "matches": _synthetic(6, d0=dt.date(2027, 9, 5))[1]}]
    out = backtest.nested(seasons)
    assert out["folds"]
    for f in out["folds"]:
        assert f["evaluated_on"] not in f["tuned_on"]
    assert {x["season"] for x in out["poisson"]} == {"2027/28"}


def test_simulation_invariants():
    fit, h, teams, base, played, remaining, forfeit = _scenario()
    sim = simulate.simulate(fit, teams, base, played, remaining, forfeit, 5000, 2)
    S, T = sim["pos"].shape
    assert (np.sort(sim["pos"], axis=1) == np.arange(T)).all()  # cada simulación es una permutación
    n_left = {t: sum(t in (m["home"], m["away"]) for m in remaining) for t in teams}
    for i, t in enumerate(teams):
        lo = base[t]["points"] - 3 * n_left[t]  # el mínimo posible (todas incomparecencias)
        hi = base[t]["points"] + 3 * n_left[t]
        assert sim["pts"][:, i].min() >= lo and sim["pts"][:, i].max() <= hi
    summ = simulate.summarize(sim, "T0")
    for k in range(T):
        assert abs(sum(r["pos_probs"][k] for r in summ["table"]) - 1) < 1e-9
    a, b = simulate.simulate(fit, teams, base, played, remaining, forfeit, 2000, 5), \
        simulate.simulate(fit, teams, base, played, remaining, forfeit, 2000, 5)
    assert (a["pos"] == b["pos"]).all()  # misma semilla, mismo resultado
