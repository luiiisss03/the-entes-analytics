"""Extracción de la web pública de Deportes del Ayuntamiento de Fuenlabrada.

Páginas utilizadas (todas públicas, sin login):
  deporte.php        jornada actual (resultados u horarios) + clasificación + códigos de equipo
  resul.php          todos los resultados disputados, con fecha, hora, campo e id de acta
  cargaclasificacion.php (POST)  clasificación oficial tras cada jornada
  sancionados.php    sanciones a jugadores y sanciones/incidencias de clubes
  deportividad.php   clasificación de deportividad
  detallepartido.php (POST, requiere cookie de sesión) acta: anotadores, sancionados, árbitro

Política de acceso: User-Agent identificable, una petición cada >=1.5 s, caché local
y descarga de actas solo una vez por partido. Si una petición falla se conserva la
última copia válida en data/raw.
"""
from __future__ import annotations

import re
import time

import requests
from bs4 import BeautifulSoup

from .common import RAW, Log, clean, decode, now, parse_date, read_json, sha, write_json


class Client:
    def __init__(self, cfg: dict, log: Log):
        src = cfg["source"]
        self.base = src["base_url"].rstrip("/")
        self.delay = float(src.get("min_delay_seconds", 1.5))
        self.timeout = float(src.get("timeout_seconds", 30))
        self.s = requests.Session()
        self.s.headers.update({"User-Agent": src["user_agent"], "Accept-Language": "es-ES,es;q=0.9"})
        self.log = log
        self._last = 0.0
        self.requests = 0
        self.meta = read_json(RAW / "_meta.json", {})

    def _wait(self):
        dt_ = time.monotonic() - self._last
        if dt_ < self.delay:
            time.sleep(self.delay - dt_)
        self._last = time.monotonic()

    def get(self, key: str, path: str, data: dict | None = None, max_age_h: float = 0.0) -> str | None:
        """Descarga (GET o POST) con caché en disco. Devuelve el HTML o la última copia válida."""
        f = RAW / f"{key}.html"
        info = self.meta.get(key, {})
        if max_age_h and f.exists() and info.get("fetched"):
            age_h = (now().timestamp() - info.get("ts", 0)) / 3600
            if age_h < max_age_h:
                return f.read_text(encoding="utf-8")
        url = f"{self.base}/{path}"
        for attempt in range(3):
            try:
                self._wait()
                self.requests += 1
                r = self.s.post(url, data=data, timeout=self.timeout) if data is not None else \
                    self.s.get(url, timeout=self.timeout)
                r.raise_for_status()
                html = decode(r.content)
                if "Sesion finalizada" in html and len(html) < 200:
                    raise RuntimeError("sesión caducada")
                f.parent.mkdir(parents=True, exist_ok=True)
                h = sha(html)
                changed = info.get("hash") != h
                f.write_text(html, encoding="utf-8")
                self.meta[key] = {"url": url, "fetched": now().isoformat(), "ts": now().timestamp(),
                                  "hash": h, "changed_at": now().isoformat() if changed else info.get("changed_at")}
                return html
            except Exception as e:  # noqa: BLE001
                if attempt == 2:
                    self.log.error(f"fetch:{key}", f"{url} -> {e}")
                else:
                    time.sleep(3 * (attempt + 1))
        if f.exists():
            self.log.event("fallback", f"Se usa la última copia válida de {key}")
            return f.read_text(encoding="utf-8")
        return None

    def save_meta(self):
        write_json(RAW / "_meta.json", self.meta)


# ---------------------------------------------------------------- parsers

def _rows(html: str):
    soup = BeautifulSoup(html, "html.parser")
    for tr in soup.find_all("tr"):
        tds = tr.find_all(["td", "th"], recursive=False)
        yield tr, tds


def _cell(td) -> str:
    return clean(td.get_text(" "))


def parse_matches(html: str) -> list[dict]:
    """Filas de partido de resul.php / deporte.php (local, gl, gv, visitante, fecha<br>hora, campo, acta)."""
    out = []
    soup = BeautifulSoup(html, "html.parser")
    for panel in soup.find_all(string=re.compile(r"^\s*Jornada\s+\d+\s*$")):
        rnd = int(re.search(r"\d+", panel).group())
        table = panel.find_next("table")
        if table is None:
            continue
        for tr in table.find_all("tr"):
            tds = tr.find_all("td", recursive=False)
            if len(tds) < 6:
                continue
            when = tds[4].get_text("|")
            date = parse_date(when)
            if not date:
                continue
            tm = re.search(r"(\d{1,2}:\d{2})", when)
            hg, ag = _cell(tds[1]), _cell(tds[2])
            acta = None
            btn = tr.find(attrs={"onclick": re.compile(r"detallesPartido")})
            if btn:
                acta = re.search(r"detallesPartido\('(\d+)'\)", btn["onclick"]).group(1)
            out.append({
                "round": rnd, "home": _cell(tds[0]), "away": _cell(tds[3]),
                "hg": int(hg) if hg.isdigit() else None, "ag": int(ag) if ag.isdigit() else None,
                "date": date, "time": tm.group(1) if tm else None,
                "venue": clean(tds[5].get_text(" ")) or None, "acta_id": acta,
            })
    # deduplicar (una misma tabla puede aparecer dos veces en la página)
    seen, uniq = set(), []
    for m in out:
        k = (m["round"], m["home"], m["away"])
        if k not in seen:
            seen.add(k)
            uniq.append(m)
    return uniq


def parse_standings(html: str) -> list[dict]:
    rows = []
    for tr, tds in _rows(html):
        lines = {td.get("data-line"): _cell(td) for td in tds if td.get("data-line")}
        if "Pts" not in lines or len(tds) < 9:
            continue
        pos = re.sub(r"\D", "", _cell(tds[0]))
        num = lambda k: int(re.sub(r"[^\d-]", "", lines.get(k, "0")) or 0)  # noqa: E731
        rows.append({
            "pos": int(pos) if pos else None, "team": _cell(tds[1]),
            "played": num("P.J."), "won": num("P.G."), "drawn": num("P.E.") if "P.E." in lines else num("P.E"),
            "lost": num("P.P."), "gf": num("G.F."), "ga": num("G.C."), "sanction": num("SAN"), "points": num("Pts"),
        })
    return rows


def parse_rounds_available(html: str) -> int:
    nums = [int(x) for x in re.findall(r"Clasificaci[óo]n Jornada\s+(\d+)", html)]
    return max(nums) if nums else 0


def parse_team_codes(html: str) -> dict[str, str]:
    soup = BeautifulSoup(html, "html.parser")
    sel = soup.find("select", attrs={"onchange": re.compile(r"equipo\.php")})
    out = {}
    if sel:
        for o in sel.find_all("option"):
            if o.get("value"):
                out[clean(o.get_text())] = o["value"]
    return out


def parse_competitions(html: str) -> dict[str, str]:
    soup = BeautifulSoup(html, "html.parser")
    out = {}
    for o in soup.find_all("option"):
        m = re.search(r"\((\d{6})\)\s*$", clean(o.get_text()))
        if m:
            out[m.group(1)] = clean(o.get_text())
    return out


def _tables_after(html: str, title_regex: str):
    soup = BeautifulSoup(html, "html.parser")
    anchor = soup.find(string=re.compile(title_regex))
    return anchor.find_all_next("table") if anchor else []


def parse_club_sanctions(html: str) -> list[dict]:
    out = []
    for tr, tds in _rows(html):
        cells = [_cell(td) for td in tds]
        if len(cells) >= 7 and parse_date(cells[3]) and re.fullmatch(r"\d+", cells[2] or ""):
            out.append({"team": cells[0], "competition": cells[1], "round": int(cells[2]),
                        "date": parse_date(cells[3]), "amount": cells[4], "type": cells[5],
                        "notes": cells[6], "article": cells[7] if len(cells) > 7 else ""})
    return out


def parse_player_sanctions(html: str) -> list[dict]:
    """Tablas 'Partidos de Suspensión' y 'Jugadores Sancionados'. Hoy publican 0 filas; se guarda genérico."""
    out = []
    soup = BeautifulSoup(html, "html.parser")
    for tbl in soup.find_all("table"):
        head = [clean(th.get_text(" ")) for th in tbl.find_all("th")]
        if not any("Jugador" in h or "Dorsal" in h for h in head):
            continue
        for tr in tbl.find_all("tr"):
            cells = [_cell(td) for td in tr.find_all("td")]
            if cells and len(cells) == len(head):
                out.append(dict(zip(head, cells)))
    return out


def parse_fair_play(html: str) -> list[dict]:
    txt = BeautifulSoup(html, "html.parser").get_text("\n")
    i = txt.find("Puesto")
    out = []
    if i < 0:
        return out
    tokens = [clean(t) for t in txt[i:].split("\n") if clean(t) and clean(t) != "|"]
    tokens = tokens[3:]
    for k in range(0, len(tokens) - 2, 3):
        pos, team, pts = tokens[k:k + 3]
        if not pos.isdigit() or not re.fullmatch(r"-?\d+", pts):
            break
        out.append({"pos": int(pos), "team": team, "points": int(pts)})
    return out


def parse_acta(html: str) -> dict:
    soup = BeautifulSoup(html, "html.parser")
    rows = soup.find_all("tr")
    acta = {"scorers_home": [], "cards_home": [], "scorers_away": [], "cards_away": []}
    for i, tr in enumerate(rows):
        ths = [clean(t.get_text()) for t in tr.find_all("th")]
        if ths[:4] == ["Anotadores", "Sancionados", "Anotadores", "Sancionados"] and i + 1 < len(rows):
            tds = rows[i + 1].find_all("td")
            keys = ["scorers_home", "cards_home", "scorers_away", "cards_away"]
            for key, td in zip(keys, tds):
                items = [clean(x) for x in td.get_text("\n").split("\n") if clean(x)]
                acta[key] = items
        cells = tr.find_all(["th", "td"])
        for j in range(len(cells) - 1):
            label = clean(cells[j].get_text())
            if cells[j].name == "th" and label in ("Fecha", "Hora", "Instalacion", "Complejo", "Jornada", "Arbitro"):
                acta[label.lower()] = clean(cells[j + 1].get_text()) or None
    return acta


# ---------------------------------------------------------------- orchestration

def collect_competition(client: Client, code: str, current: bool, log: Log, history_days: float = 30) -> dict:
    """Descarga todo lo disponible para una competición."""
    max_age = 0 if current else 24 * float(history_days)
    q = f"competi={code}&tipc=&c=0"
    main = client.get(f"{code}_deporte", f"deporte.php?c=0&competi={code}&tipc=", max_age_h=max_age)
    if main is None:
        raise RuntimeError(f"No se pudo descargar la competición {code}")
    results = client.get(f"{code}_resul", f"resul.php?{q}", max_age_h=max_age) or ""
    out = {
        "code": code,
        "competitions": parse_competitions(main),
        "team_codes": parse_team_codes(main),
        "current_round_matches": parse_matches(main),
        "standings": parse_standings(main),
        "matches": parse_matches(results),
    }
    if current:
        rounds = parse_rounds_available(main)
        by_round = {}
        for r in range(1, rounds + 1):
            # las clasificaciones de jornadas antiguas no cambian: caché de 7 días salvo las 2 últimas
            age = 0 if r >= rounds - 1 else 24 * 7
            h = client.get(f"{code}_clas_{r:02d}", "cargaclasificacion.php",
                           data={"competi": code, "numjor": str(r)}, max_age_h=age)
            if h:
                by_round[r] = parse_standings(h)
        out["standings_by_round"] = by_round
        sanc = client.get(f"{code}_sancionados", f"sancionados.php?{q}") or ""
        out["club_sanctions"] = parse_club_sanctions(sanc)
        out["player_sanctions"] = parse_player_sanctions(sanc)
        fp = client.get(f"{code}_deportividad", f"deportividad.php?{q}") or ""
        out["fair_play"] = parse_fair_play(fp)
        out["actas"] = collect_actas(client, code, out["matches"], log)
    return out


def collect_actas(client: Client, code: str, matches: list[dict], log: Log) -> dict:
    """Descarga cada acta una única vez (y la reintenta si estaba vacía en las últimas 72 h)."""
    store_path = RAW / f"{code}_actas.json"
    store = read_json(store_path, {})
    pending = []
    for m in matches:
        aid = m.get("acta_id")
        if not aid or m.get("hg") is None:
            continue
        prev = store.get(aid)
        empty = prev is not None and not any(prev.get(k) for k in
                                              ("scorers_home", "scorers_away", "cards_home", "cards_away", "arbitro"))
        recent = m["date"] >= (now().date().fromordinal(now().date().toordinal() - 3)).isoformat()
        if prev is None or (empty and recent):
            pending.append(aid)
    if pending:
        # la página de actas requiere una cookie de sesión obtenida en deporte.php
        client.s.get(f"{client.base}/deporte.php?c=0&competi={code}&tipc=", timeout=client.timeout)
        for aid in pending:
            try:
                client._wait()
                client.requests += 1
                r = client.s.post(f"{client.base}/detallepartido.php", data={"partido": aid}, timeout=client.timeout)
                html = decode(r.content)
                if "Sesion finalizada" in html:
                    raise RuntimeError("sesión caducada")
                store[aid] = parse_acta(html)
            except Exception as e:  # noqa: BLE001
                log.error(f"acta:{aid}", str(e))
        write_json(store_path, store)
    return store
