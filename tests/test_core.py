"""Pruebas sin red: usan las copias guardadas en data/raw y las exportaciones de imports/ffm."""
import datetime as dt
import json

import numpy as np
import pytest

from entes import ayto, ffm, league, model, simulate
from entes.common import RAW, SITE_DATA, Log, load_config

CFG = load_config()
CODE = CFG["competition"]["code"]


def raw(key):
    p = RAW / f"{key}.html"
    if not p.exists():
        pytest.skip(f"sin copia local de {key}")
    return p.read_text(encoding="utf-8")


def current_comp():
    main = raw(f"{CODE}_deporte")
    comp = {"code": CODE, "team_codes": ayto.parse_team_codes(main), "current_round_matches": ayto.parse_matches(main),
            "standings": ayto.parse_standings(main), "matches": ayto.parse_matches(raw(f"{CODE}_resul")),
            "standings_by_round": {}, "club_sanctions": ayto.parse_club_sanctions(raw(f"{CODE}_sancionados")),
            "player_sanctions": [], "fair_play": ayto.parse_fair_play(raw(f"{CODE}_deportividad"))}
    return comp


def test_parsers():
    comp = current_comp()
    assert len(comp["standings"]) == 16
    assert len(comp["team_codes"]) == 16
    assert comp["matches"] and all(m["date"] for m in comp["matches"])
    assert all(m["acta_id"] for m in comp["matches"])
    assert {s["team"] for s in comp["standings"]} == set(comp["team_codes"])
    assert len(comp["fair_play"]) == 16


def test_acta_parser():
    html = """<table><tr><th>Anotadores</th><th>Sancionados</th><th>Anotadores</th><th>Sancionados</th></tr>
    <tr><td>PEREZ (2)<br>GOMEZ</td><td></td><td>LOPEZ</td><td>RUIZ (A)</td></tr>
    <tr><th>Fecha</th><td>20/12/2026</td><th>Arbitro</th><td>X</td></tr></table>"""
    a = ayto.parse_acta(html)
    assert a["scorers_home"] == ["PEREZ (2)", "GOMEZ"] and a["cards_away"] == ["RUIZ (A)"]
    assert a["fecha"] == "20/12/2026" and a["arbitro"] == "X"


def test_ffm_imports():
    d = ffm.load_imports()
    assert len(d["calendar"]) == 240
    assert d["classification"]["round"] >= 1
    assert any(r["note"] for r in d["classification"]["results"])  # nota de incomparecencia (comentario HTML)
    assert any(x.get("status") == "void" for x in d["crosstable"])


def test_names_resolve_ffm_to_ayto():
    comp = current_comp()
    names = league.build_names(CFG, [comp])
    canon = set(comp["team_codes"])
    for f in ffm.load_imports()["calendar"]:
        assert names(f["home"]) in canon, f["home"]
        assert names(f["away"]) in canon, f["away"]


def test_computed_table_matches_official():
    comp = current_comp()
    names = league.build_names(CFG, [comp])
    s = league.build_season(CFG, comp, CFG["competition"]["season"], names, ffm.load_imports(), True, comp["club_sanctions"])
    ded = {x["team"]: x["sanction"] for x in s["standings"]}
    calc = {r["team"]: r for r in league.compute_table(s["matches"], s["teams"], CFG, ded)}
    for o in s["standings"]:
        for f in ("points", "played", "gf", "ga"):
            assert calc[o["team"]][f] == o[f], (o["team"], f)
    # cada equipo juega 30 partidos (16 equipos, doble vuelta)
    for t in s["teams"]:
        assert sum(1 for m in s["matches"] if t in (m["home"], m["away"])) == 30


def _synthetic(seed=0):
    rng = np.random.default_rng(seed)
    teams = [f"T{i}" for i in range(8)]
    att = np.linspace(0.6, -0.6, 8)
    dfn = np.linspace(0.5, -0.5, 8)
    ms = []
    d0 = dt.date(2026, 9, 1)
    for k in range(4):
        for i in range(8):
            for j in range(8):
                if i != j:
                    lh = np.exp(np.log(3) + att[i] - dfn[j])
                    la = np.exp(np.log(3) + att[j] - dfn[i])
                    ms.append({"home": teams[i], "away": teams[j], "hg": int(rng.poisson(lh)), "ag": int(rng.poisson(la)),
                               "date": (d0 + dt.timedelta(days=k)).isoformat(), "status": "played", "id": f"{k}{i}{j}"})
    return teams, ms


def test_model_recovers_strength_order():
    teams, ms = _synthetic()
    fit = model.fit_poisson(ms, teams, model.Hyper(xi=0, sigma=1.0, carry=0), dt.date(2026, 9, 10))
    overall = [fit.att(t) + fit.dfn(t) for t in teams]
    assert overall[0] > overall[3] > overall[7]
    fc = model.match_forecast(fit, "T0", "T7")
    assert fc["p_home"] > 0.8 and abs(fc["p_home"] + fc["p_draw"] + fc["p_away"] - 1) < 1e-6


def test_simulation_matches_analytic():
    teams, ms = _synthetic(1)
    h = model.Hyper(xi=0, sigma=1.0, carry=0, k=6, draw=0.75)
    fit = model.fit_poisson(ms[:120], teams, h, dt.date(2026, 9, 10))
    base = {t: {"points": 0, "gf": 0, "ga": 0} for t in teams}
    rem = [{**m, "status": "scheduled", "id": f"x{i}"} for i, m in enumerate(ms[120:150])]
    sim = simulate.simulate(fit, teams, base, [], rem, {}, 30000, 3)
    for m in rem[:10]:
        fc = model.match_forecast(fit, m["home"], m["away"])
        freq = np.bincount(sim["outcome"][m["id"]], minlength=3) / 30000
        assert np.abs(freq - [fc["p_home"], fc["p_draw"], fc["p_away"]]).max() < 0.04


def test_tiebreak_head_to_head():
    """Dos equipos empatados a puntos: decide el enfrentamiento directo aunque la diferencia de goles diga lo contrario."""
    teams = ["A", "B"]
    fit = model.Fit(teams=teams, beta=np.zeros(6), cov=np.eye(6) * 1e-9, hyper=model.Hyper(), n_matches=0)
    base = {"A": {"points": 10, "gf": 50, "ga": 10}, "B": {"points": 10, "gf": 20, "ga": 15}}
    played = [{"home": "B", "away": "A", "hg": 1, "ag": 0}]
    sim = simulate.simulate(fit, teams, base, played, [], {}, 100, 1)
    assert (sim["pos"][:, 1] == 0).all()  # B primero por el directo


def test_site_outputs_consistent():
    p = SITE_DATA / "predictions.json"
    if not p.exists():
        pytest.skip("sin salidas generadas")
    pred = json.loads(p.read_text(encoding="utf-8"))
    for r in pred["table"]:
        assert abs(sum(r["pos_probs"]) - 1) < 1e-3
    n = len(pred["table"])
    for k in range(n):
        assert abs(sum(r["pos_probs"][k] for r in pred["table"]) - 1) < 1e-3
