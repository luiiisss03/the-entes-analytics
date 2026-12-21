"""Pruebas sin red. Los lectores de la Federación se prueban con páginas reales anonimizadas
(tests/fixtures/ffm); las comprobaciones sobre la temporada completa usan la caché local data/raw/ffm
y se omiten si no existe."""
import datetime as dt
import json
from pathlib import Path

import numpy as np
import pytest

from entes import ffm_web as F
from entes import league, model, players, private, simulate
from entes.common import SITE_DATA, Log, load_config

CFG = load_config()
FX = Path(__file__).parent / "fixtures" / "ffm"


def fx(name):
    return (FX / name).read_text(encoding="utf-8")


def test_round_parser():
    r10 = F.parse_round(fx("round10.html"), 10)
    assert [(m["home"], m["hg"], m["ag"]) for m in r10] == [("A.D.RON BOLA", 0, 3), ("HACEN DAÑO F.C", 3, 0), ("THE ENTES", 9, 1)]
    assert r10[0]["home_retired"] and r10[0]["acta_id"] is None
    assert r10[2] == {**r10[2], "date": "2026-12-20", "time": "12:00", "acta_id": 86984, "venue": "NARANJO Nº 4 - Hierba Artificial"}
    r11 = F.parse_round(fx("round11.html"), 11)
    assert r11[0]["away_retired"] and (r11[0]["hg"], r11[0]["ag"]) == (3, 0)
    assert r11[1]["hg"] is None and r11[1]["date"] == "2027-01-10" and r11[1]["time"] == "09:00"


def test_acta_parser():
    a = F.parse_acta(fx("acta_86984.html"))
    assert (a["home"], a["away"], a["hg"], a["ag"], a["round"], a["date"]) == ("THE ENTES", "BUBBLE HAM", 9, 1, 10, "2026-12-20")
    assert len(a["lineups"]["home"]) == 10 and len(a["lineups"]["away"]) == 9
    assert a["lineups"]["home"][0] == {"name": "APELLIDO1 PRUEBA, NOMBRE1", "dorsal": 27, "starter": True}
    assert [g["side"] for g in a["goals"]].count("home") == 9 and a["goals"][5]["side"] == "away"
    assert a["goals"][0]["minute"] == 2 and a["referee"] == "APELLIDO11 PRUEBA, NOMBRE11"
    c = F.parse_acta(fx("acta_cards.html"))
    assert [(x["side"], x["type"], x["minute"]) for x in c["cards"]] == [
        ("home", "yellow", 19), ("away", "yellow", 15), ("away", "yellow", 32), ("away", "red", 50)]
    assert c["goals"][-1]["type"] == "penalty" and c["goals"][-1]["side"] == "away"


def test_standings_scorers_sanctions():
    st = F.parse_standings(fx("clasificacion.html"))
    entes = next(r for r in st if r["team"] == "THE ENTES")
    assert (entes["pos"], entes["points"], entes["gf"], entes["ga"], entes["sanction"]) == (5, 21, 53, 23, 0)
    assert next(r for r in st if r["team"] == "KANAYAS F.C.")["sanction"] == -3
    sc = F.parse_scorers(fx("goleadores.html"))
    assert sc[0]["goals"] == 16 and sc[1]["penalties"] == 1 and abs(sc[0]["per_match"] - 2.2857) < 1e-6
    s = F.parse_sanctions(fx("sanciones.html"))
    assert len(s["players"]) == 6 and len(s["teams"]) == 2
    assert s["players"][1]["games"] == 5 and s["players"][1]["article"] == "46.1.a)"


def _raw_season():
    """Temporada mínima construida con las páginas de ejemplo."""
    r10 = F.parse_round(fx("round10.html"), 10)
    acta = F.parse_acta(fx("acta_86984.html"))
    empty = {**acta, "goals": [], "cards": [], "hg": 3, "ag": 0, "lineups": {"home": acta["lineups"]["home"], "away": []}}
    return {"season": "2026/27", "rounds": {10: r10}, "standings_by_round": {10: F.parse_standings(fx("clasificacion.html"))},
            "actas": {"86984": acta, "86977": empty}, "scorers": [], "sanctions": [
                {"kind": "player", "team": "THE ENTES", "name": "APELLIDO3 PRUEBA, NOMBRE3", "round": 9, "games": 1,
                 "text": "x", "article": "41.3.a)"}]}


def test_season_statuses_and_players():
    raw = _raw_season()
    comp = league.season_from_ffm(raw)
    names = league.build_names(CFG, [comp])
    s = league.build_season(CFG, comp, "2026/27", names, True)
    st = {(m["home"], m["away"]): m for m in s["matches"]}
    assert "(BAJA) A.D.RON BOLA" in s["retired"]
    assert st[("(BAJA) A.D.RON BOLA", "LA CHARCA FC")]["status"] == "admin"
    assert st[("HACEN DAÑO F.C", "NARANJITOS")]["status"] == "admin"  # 3-0, rival sin alineación ni goles
    assert st[("THE ENTES", "BUBBLE HAM")]["status"] == "played"
    ev = players.collect_events(s, raw["actas"], names)
    priv = players.build_private(s, ev, raw, names, "THE ENTES")
    top = priv["players"][0]
    assert top["team"] == "THE ENTES" and top["goals"] == 2 and top["apps"] == 1
    assert abs(sum(p["share"] for p in priv["players"] if p["team"] == "THE ENTES") - 1) < 0.01  # cuotas redondeadas a 3 decimales
    assert sum(p["goals"] for p in priv["players"]) == 10
    agg = players.team_aggregates(s, ev, s["teams"])["teams"]["THE ENTES"]
    assert agg["scored_first"] == {"n": 1, "w": 1, "d": 0, "l": 0} and sum(agg["gf_bucket"]) == 9
    assert priv["sanctions"][0]["games"] == 1


def test_private_roundtrip():
    blob = private.encrypt({"jugador": "ÑANDÚ", "goles": 3}, "clave-de-prueba")
    assert private.decrypt(blob, "clave-de-prueba") == {"jugador": "ÑANDÚ", "goles": 3}
    with pytest.raises(Exception):
        private.decrypt(blob, "otra-clave")


def test_full_season_from_cache():
    """Con la caché real: clasificación recalculada = oficial, 30 partidos por equipo."""
    if not any(F.FFM_RAW.glob("*_jornada_*.html")):
        pytest.skip("sin caché local de la Federación")
    raws = F.collect(CFG, Log(), offline=True)
    assert raws, "la caché no contiene la temporada"
    comp = league.season_from_ffm(raws[0])
    names = league.build_names(CFG, [comp])
    s = league.build_season(CFG, comp, CFG["competition"]["season"], names, True)
    ded = {x["team"]: x["sanction"] for x in s["standings"]}
    calc = {r["team"]: r for r in league.compute_table(s["matches"], s["teams"], CFG, ded)}
    for o in s["standings"]:
        for f in ("points", "played", "gf", "ga"):
            assert calc[o["team"]][f] == o[f], (o["team"], f)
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


def test_standings_home_away_layout():
    """Vista real con columnas casa/fuera (17 columnas): totales = casa + fuera, sanción en la última."""
    st = {r["team"]: r for r in F.parse_standings(fx("clasificacion_casafuera.html"))}
    assert len(st) == 15
    e = st["THE ENTES"]
    assert (e["points"], e["played"], e["won"], e["drawn"], e["lost"], e["gf"], e["ga"]) == (21, 10, 7, 0, 3, 53, 23)
    assert st["KANAYAS F.C."]["sanction"] == -3 and st["BUBBLE HAM"]["sanction"] == -3
    assert all(r["won"] * 3 + r["drawn"] + r["sanction"] == r["points"] for r in st.values())
