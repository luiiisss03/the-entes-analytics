"""Utilidades comunes: rutas, configuración, normalización de nombres, registro."""
from __future__ import annotations

import datetime as dt
import hashlib
import json
import os
import re
import unicodedata
from pathlib import Path
from zoneinfo import ZoneInfo

ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = ROOT / "config" / "config.json"
DATA = ROOT / "data"
RAW = DATA / "raw"
HISTORY = DATA / "history"
SITE_DATA = ROOT / "site" / "data"
TZ = ZoneInfo("Europe/Madrid")


def now() -> dt.datetime:
    return dt.datetime.now(TZ).replace(microsecond=0)


def load_config() -> dict:
    return json.loads(CONFIG_PATH.read_text(encoding="utf-8"))


def read_json(path: Path, default=None):
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return default


def write_json(path: Path, obj, compact: bool = False) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    txt = json.dumps(obj, ensure_ascii=False, separators=(",", ":") if compact else None,
                     indent=None if compact else 1, default=str)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(txt, encoding="utf-8")
    os.replace(tmp, path)  # escritura atómica: nunca queda un JSON a medias


def sha(obj) -> str:
    if not isinstance(obj, (bytes, str)):
        obj = json.dumps(obj, sort_keys=True, ensure_ascii=False, default=str)
    if isinstance(obj, str):
        obj = obj.encode("utf-8")
    return hashlib.sha256(obj).hexdigest()[:16]


def decode(content: bytes) -> str:
    try:
        return content.decode("utf-8")
    except UnicodeDecodeError:
        return content.decode("cp1252", errors="replace")


def clean(text: str | None) -> str:
    if text is None:
        return ""
    text = text.replace("\xa0", " ")
    return re.sub(r"\s+", " ", text).strip()


def _key(name: str) -> str:
    n = unicodedata.normalize("NFKD", clean(name).upper())
    n = "".join(c for c in n if not unicodedata.combining(c))
    return re.sub(r"[^A-Z0-9]", "", n)


class Names:
    """Resuelve los distintos nombres de un mismo equipo a un nombre canónico (el de la Federación)."""

    def __init__(self, aliases: dict[str, str], canonical: list[str] | None = None):
        self.map: dict[str, str] = {}
        for c in canonical or []:
            self.map[_key(c)] = c
        for alias, target in aliases.items():
            self.map[_key(alias)] = target

    def add(self, name: str) -> None:
        self.map.setdefault(_key(name), clean(name))

    def __call__(self, name: str) -> str:
        name = clean(name)
        k = _key(name)
        if k in self.map:
            return self.map[k]
        # "(BAJA) X" y "X" son el mismo equipo
        k2 = _key(re.sub(r"^\(BAJA\)\s*", "", name))
        for key, val in self.map.items():
            if _key(re.sub(r"^\(BAJA\)\s*", "", val)) == k2:
                return val
        return name


def is_retired(name: str) -> bool:
    return clean(name).upper().startswith("(BAJA)")


def short_name(name: str) -> str:
    n = re.sub(r"^\(BAJA\)\s*", "", clean(name))
    n = re.sub(r"\b(F\.?C\.?|C\.?F\.?|A\.?C\.?|CF|FC)\b\.?", "", n)
    n = re.sub(r"\bA\.D\.N\.?\s*", "ADN ", n)
    return clean(n.replace("-", " ")).upper()


def parse_date(s: str) -> str | None:
    s = clean(s)
    m = re.search(r"(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})", s)
    if not m:
        return None
    d, mo, y = (int(x) for x in m.groups())
    if y < 100:
        y += 2000
    try:
        return dt.date(y, mo, d).isoformat()
    except ValueError:
        return None


class Log:
    """Registro de ejecución: errores y cambios, persistidos en data/history."""

    def __init__(self):
        self.errors: list[dict] = []
        self.events: list[dict] = []

    def error(self, where: str, msg: str) -> None:
        print(f"[ERROR] {where}: {msg}")
        self.errors.append({"at": now().isoformat(), "where": where, "msg": str(msg)[:500]})

    def event(self, kind: str, msg: str, **extra) -> None:
        print(f"[{kind}] {msg}")
        self.events.append({"at": now().isoformat(), "kind": kind, "msg": msg, **extra})
