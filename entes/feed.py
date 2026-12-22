"""Calendario de nuestros partidos para suscribirse desde el móvil (site/data/the-entes.ics).

Se escribe en cada actualización: si la Federación cambia la hora o el campo, cambia también en los calendarios suscritos.
"""
from __future__ import annotations

from datetime import date, datetime, timedelta

from .common import short_name

# Horario de Madrid completo: hay programas que no reconocen la zona solo por su nombre
ZONE = ["BEGIN:VTIMEZONE", "TZID:Europe/Madrid",
        "BEGIN:DAYLIGHT", "DTSTART:19700329T020000", "TZOFFSETFROM:+0100", "TZOFFSETTO:+0200", "TZNAME:CEST",
        "RRULE:FREQ=YEARLY;BYMONTH=3;BYDAY=-1SU", "END:DAYLIGHT",
        "BEGIN:STANDARD", "DTSTART:19701025T030000", "TZOFFSETFROM:+0200", "TZOFFSETTO:+0100", "TZNAME:CET",
        "RRULE:FREQ=YEARLY;BYMONTH=10;BYDAY=-1SU", "END:STANDARD", "END:VTIMEZONE"]


def _text(s: str) -> str:
    return s.replace("\\", "\\\\").replace(";", "\\;").replace(",", "\\,").replace("\n", " ")


def _fold(line: str) -> list[str]:
    """Una línea no puede pasar de 75 bytes: el resto sigue en la siguiente, que empieza por un espacio."""
    out, cur = [], ""
    for c in line:
        if len((cur + c).encode()) > 74:
            out.append(cur)
            cur = " "
        cur += c
    return out + [cur]


def build(matches: list[dict], team: str, stamp: datetime) -> str:
    """Todos nuestros partidos con fecha. Los jugados llevan el resultado; los que no se juegan (rival retirado) no salen."""
    lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//THE ENTES//Calendario//ES", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
             f"X-WR-CALNAME:{_text(short_name(team))}", "X-WR-TIMEZONE:Europe/Madrid",
             "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H", *ZONE]
    for m in sorted(matches, key=lambda m: (m.get("date") or "", m["round"])):
        if team not in (m["home"], m["away"]) or not m.get("date") or m["status"] not in ("scheduled", "played", "admin"):
            continue
        score = f" {m['hg']}-{m['ag']} " if m.get("hg") is not None else " – "
        lines += ["BEGIN:VEVENT", f"UID:{m['id']}@the-entes", f"DTSTAMP:{stamp:%Y%m%dT%H%M%SZ}"]
        if m.get("time"):
            t = datetime.fromisoformat(f"{m['date']}T{m['time']}")
            lines += [f"DTSTART;TZID=Europe/Madrid:{t:%Y%m%dT%H%M%S}", f"DTEND;TZID=Europe/Madrid:{t + timedelta(hours=1):%Y%m%dT%H%M%S}"]
        else:
            d = date.fromisoformat(m["date"])
            lines += [f"DTSTART;VALUE=DATE:{d:%Y%m%d}", f"DTEND;VALUE=DATE:{d + timedelta(days=1):%Y%m%d}"]
        lines += [f"SUMMARY:{_text(short_name(m['home']) + score + short_name(m['away']))}",
                  f"LOCATION:{_text(m.get('venue') or 'Campo por confirmar')}", f"DESCRIPTION:Jornada {m['round']}", "END:VEVENT"]
    return "\r\n".join(x for line in [*lines, "END:VCALENDAR"] for x in _fold(line)) + "\r\n"
