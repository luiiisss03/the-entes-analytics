"""Decide si toca descargar datos: una vez al día y, los domingos (día de partido), cada hora.

GitHub retrasa o se salta ejecuciones programadas. Por eso el flujo se lanza varias veces y este módulo
descarta las que sobran: así un intento perdido lo recupera el siguiente sin repetir consultas.
Solo usa la biblioteca estándar para poder ejecutarse antes de instalar nada:  python3 entes/schedule.py
"""
from __future__ import annotations

import datetime as dt
import json
import sys
from pathlib import Path
from zoneinfo import ZoneInfo

MADRID = ZoneInfo("Europe/Madrid")
SUNDAY_GAP = dt.timedelta(minutes=50)
RETRY_GAP = dt.timedelta(hours=3)
STATUS = Path(__file__).resolve().parents[1] / "site" / "data" / "status.json"


def due(now: dt.datetime, last: dt.datetime | None, ok: bool = True) -> tuple[bool, str]:
    """(toca, motivo). 'last' es la última comprobación, haya ido bien o mal."""
    if last is None:
        return True, "no hay comprobaciones anteriores"
    now, last = now.astimezone(MADRID), last.astimezone(MADRID)
    if now.weekday() == 6:
        # también si la anterior falló: no se insiste antes de tiempo para no bloquear la cuenta
        return (now - last >= SUNDAY_GAP), "domingo: una vez por hora"
    if last.date() < now.date():
        return True, "primera comprobación del día"
    if not ok and now - last >= RETRY_GAP:
        return True, "la anterior falló: nuevo intento"
    return False, "hoy ya está comprobado"


def main() -> int:
    try:
        st = json.loads(STATUS.read_text(encoding="utf-8"))
        last, ok = dt.datetime.fromisoformat(st["checked_at"]), bool(st.get("ok", True))
    except (OSError, ValueError, KeyError, TypeError):
        last, ok = None, True
    run, why = due(dt.datetime.now(MADRID), last, ok)
    print(f"run={'true' if run else 'false'}")
    print(f"{'Toca' if run else 'No toca'} actualizar ({why})", file=sys.stderr)
    return 0


if __name__ == "__main__":
    sys.exit(main())
