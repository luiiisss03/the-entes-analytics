"""El calendario para suscribirse y los puntos a la misma jornada de otras temporadas."""
import datetime as dt

from entes import analysis as A
from entes import feed
from entes.common import load_config

US = "THE ENTES"
NOW = dt.datetime(2026, 12, 22, 17, 0, tzinfo=dt.timezone.utc)


def m(rnd, home, away, hg=None, ag=None, status="scheduled", **k):
    return {"id": f"2026-{rnd:02d}-X", "round": rnd, "home": home, "away": away, "hg": hg, "ag": ag, "status": status,
            "date": "2027-01-10", "time": "10:00", "venue": "NARANJO Nº 4 - Hierba Artificial, pista grande", **k}


def test_calendar_has_our_matches_only():
    t = feed.build([m(11, "KANAYAS F.C.", US), m(10, US, "BUBBLE HAM", 9, 1, "played", date="2026-12-20"), m(12, "LORTU FC", "PEDALOS F.C."),
                    m(13, US, "A.D.RON BOLA", 3, 0, "fixed"), m(14, US, "LORTU FC", time=None), m(15, US, "LORTU FC", date=None)], US, NOW)
    assert t.count("BEGIN:VEVENT") == t.count("END:VEVENT") == 3
    assert "SUMMARY:KANAYAS – THE ENTES" in t and "SUMMARY:THE ENTES 9-1 BUBBLE HAM" in t
    assert "DTSTART;TZID=Europe/Madrid:20270110T100000" in t and "DTEND;TZID=Europe/Madrid:20270110T110000" in t
    assert "DTSTART;VALUE=DATE:20270110\r\nDTEND;VALUE=DATE:20270111" in t  # sin hora: todo el día
    assert "DTSTAMP:20261222T170000Z" in t and "Hierba Artificial\\, pista grande" in t


def test_calendar_lines_follow_the_format():
    t = feed.build([m(11, "ADN VERSALLES LORANCA Y OTRO NOMBRE LARGUÍSIMO CON EÑES ÑÑÑÑÑÑÑÑÑÑÑÑÑÑÑÑ", US)], US, NOW)
    assert t.startswith("BEGIN:VCALENDAR\r\n") and t.endswith("END:VCALENDAR\r\n") and "\n" not in t.replace("\r\n", "")
    assert max(len(x.encode()) for x in t.split("\r\n")) <= 75
    assert "LARGUÍSIMO CON EÑES ÑÑÑÑÑÑÑÑÑÑÑÑÑÑÑÑ – THE ENTES" in t.replace("\r\n ", "")


def test_same_round_points_need_a_matching_total():
    ms = [m(1, "A", "B", 2, 0, "played"), m(2, "B", "A", 1, 1, "played"), m(3, "A", "B", 1, 0, "played")]
    past = {"season": "2025/26", "matches": ms, "teams": ["A", "B"], "standings": [{"team": "A", "points": 7}, {"team": "B", "points": -2}]}
    out = A.season_pace([past, {"season": "2026/27"}], load_config(), 2)
    assert out == {"A": [{"season": "2025/26", "points": 4, "played": 2}]}  # a B le quitaron puntos: no se da
