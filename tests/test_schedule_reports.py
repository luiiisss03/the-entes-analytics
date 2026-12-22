"""Horario de actualización e informes de partido."""
import datetime as dt
import json

import pytest

from entes import players, reports
from entes.common import SITE_DATA
from entes.schedule import MADRID, due


def at(d, h, m=0):
    return dt.datetime(2027, 1, d, h, m, tzinfo=MADRID)  # 10 de enero de 2027 = domingo


def test_weekdays_run_once_a_day():
    assert due(at(12, 6, 17), at(11, 6, 17))[0]
    assert not due(at(12, 10, 17), at(12, 6, 17))[0]
    assert due(at(12, 14, 17), at(12, 6, 17), ok=False)[0]  # si falló, se reintenta el mismo día
    assert not due(at(12, 7, 17), at(12, 6, 17), ok=False)[0]


def test_sundays_run_every_hour():
    runs, last = [], at(9, 6, 17)
    for minute in range(7, 24 * 60, 15):
        t = at(10, minute // 60, minute % 60)
        if due(t, last)[0]:
            runs.append(t); last = t
    assert len(runs) == 24 and {r.hour for r in runs} == set(range(24))


def test_sunday_failures_do_not_hammer_the_login():
    assert not due(at(10, 12, 22), at(10, 12, 7), ok=False)[0]
    assert due(at(10, 13, 7), at(10, 12, 7), ok=False)[0]


def test_first_run_ever():
    assert due(at(12, 6), None)[0]


def ev(goals, hg, ag):
    return {"id": "x", "round": 1, "status": "played", "home": "A", "away": "B", "hg": hg, "ag": ag, "cards": [],
            "lineups": {"A": [{"name": "UNO", "dorsal": 7}], "B": []},
            "goals": [{"minute": m, "for": t, "player_team": t, "name": "UNO", "type": "normal"} for m, t in goals]}


def test_comeback_and_lost_lead():
    e = [ev([(3, "B"), (20, "B"), (26, "A"), (30, "A"), (49, "A")], 3, 2)]
    a, b = reports.team_summary(e, "A"), reports.team_summary(e, "B")
    assert (a["trailed"], a["comebacks"], a["best_comeback"], a["gf_half"], a["ga_half"]) == (1, 1, 2, [0, 3], [2, 0])
    assert (b["led"], b["lost_leads"], b["comebacks"]) == (1, 1, 0)
    assert a["squad"][0]["n"] == 1 and b["squad"] == []


def test_player_goals_follow_the_official_list():
    # partido jugado y luego dado por perdido: la Federación mantiene los goles de los jugadores
    adm = {**ev([(5, "A")], 0, 3), "status": "admin"}
    empty = {**ev([], 2, 1), "lineups": {"A": [], "B": []}}
    raw = {"scorers": [{"team": "A", "name": "UNO", "goals": 2}]}
    d = players.build_private({"season": "x", "matches": []}, [ev([(3, "A")], 1, 0), adm, empty], raw, lambda t: t, "B")
    p = d["players"][0]
    assert (p["goals"], p["apps"], p["team_matches"], d["goals_differ"]) == (2, 2, 2, [])


def test_published_reports_match_official_scores():
    p = SITE_DATA / "reports.json"
    if not p.exists():
        pytest.skip("sin informes generados")
    rep = json.loads(p.read_text(encoding="utf-8"))
    lg = {m["id"]: m for m in json.loads((SITE_DATA / "league.json").read_text(encoding="utf-8"))["matches"]}
    for mid, r in rep["matches"].items():
        n = [sum(g[1] == s for g in r["goals"]) for s in (0, 1)]
        assert r["complete"] == (n == [lg[mid]["hg"], lg[mid]["ag"]]), mid
