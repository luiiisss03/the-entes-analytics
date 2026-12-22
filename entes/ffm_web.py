"""Conector con la intranet de la Federación de Fútbol de Madrid (Novanet NFG, delegación de Fuenlabrada).

Es la fuente oficial de la competición. Requiere iniciar sesión: las credenciales se leen SOLO de las
variables de entorno FFM_USER y FFM_PASS (en GitHub, secretos del repositorio). Nunca se escriben en
disco, en registros ni en la salida.

Páginas utilizadas (solo lectura):
  NFG_CmpJornada         resultados, fecha, hora, campo e id de acta de cada jornada
  NFG_VisClasificacion   clasificación oficial tras una jornada (incluye puntos de sanción)
  NFG_CmpPartido         acta: alineación con dorsales, goles con minuto y tipo, tarjetas, árbitro
  NFG_CMP_Goleadores     tabla oficial de goleadores
  NFG_ConsultaSanciones  sanciones de jugadores y equipos por jornada (formulario de consulta)

Política de acceso: un inicio de sesión por ejecución, una petición cada >= 2 s, User-Agent identificable,
caché en disco (data/raw/ffm, fuera de git) y descarga de cada acta una sola vez salvo las de las dos
últimas jornadas, que se revisan por si se corrigen.
"""
from __future__ import annotations

import os
import re
import time
from urllib.parse import urljoin

import requests
from bs4 import BeautifulSoup

from .common import RAW, Log, clean, now, parse_date, read_json, sha

FFM_RAW = RAW / "ffm"
NAME_RE = re.compile(r"^(?P<name>.+?)\s*\((?P<min>\d+)'?\)\s*$")


class LoginError(RuntimeError):
    pass


def _soup(html: str) -> BeautifulSoup:
    soup = BeautifulSoup(html, "html.parser")
    for t in soup(["script", "style", "noscript"]):
        t.decompose()  # algunas páginas escriben filas con document.write: no son datos
    return soup


def _num(s: str | None) -> int | None:
    m = re.search(r"-?\d+", s or "")
    return int(m.group()) if m else None


def _person(text: str) -> tuple[str, int | None]:
    """'APELLIDOS, NOMBRE (21')' -> ('APELLIDOS, NOMBRE', 21)."""
    t = clean(text)
    m = NAME_RE.match(t)
    return (clean(m["name"]), int(m["min"])) if m else (t, None)


# ---------------------------------------------------------------- parsers
def parse_round(html: str, rnd: int | None = None) -> list[dict]:
    """Partidos de una jornada (NFG_CmpJornada)."""
    soup = _soup(html)
    out = []
    for tb in soup.find_all("table"):
        tr = tb.find("tr")
        if not tr:
            continue
        cells = tr.find_all("td", recursive=False)
        if len(cells) < 3 or not cells[0].select_one("span.font_widgetL") or not cells[2].select_one("span.font_widgetL"):
            continue
        teams, codes, retired = [], [], []
        for c in (cells[0], cells[2]):
            a = c.select_one("span.font_widgetL a[href*='Codigo_Equipo']")
            teams.append(clean(a.get_text()) if a else clean(c.get_text()))
            codes.append(_num(re.search(r"Codigo_Equipo=(\d+)", a["href"]).group(1)) if a else None)
            retired.append(bool(c.select_one("a.lretiradorojo")))
        mid = cells[1]
        sc = [clean(x.get_text()).replace("-", "").strip() for x in mid.select("span.resultado_cerrada")]
        hg = ag = None
        if len(sc) == 2 and sc[0].isdigit() and sc[1].isdigit():
            hg, ag = int(sc[0]), int(sc[1])
        when = [clean(x.get_text()) for x in mid.select("h5 span.esconder")]
        date = parse_date(when[0]) if when else None
        tm = next((re.search(r"\d{1,2}:\d{2}", w).group() for w in when if re.search(r"\d{1,2}:\d{2}", w)), None)
        acta = tb.select_one("a[href*='NFG_CmpPartido']")
        acta_id = int(re.search(r"CodActa=(\d+)", acta["href"]).group(1)) if acta else None
        venue = None
        for td in tb.find_all("td"):
            b = td.find("b")
            if b and clean(b.get_text()).startswith("Campo"):
                venue = clean(td.get_text().split(":", 1)[-1]) or None
                break
        if any(o["home"] == teams[0] and o["away"] == teams[1] for o in out):
            continue  # tabla de maquetación que envuelve un partido ya leído
        out.append({"round": rnd, "home": teams[0], "away": teams[1], "hg": hg, "ag": ag, "date": date,
                    "time": tm, "venue": venue, "acta_id": acta_id, "home_code": codes[0], "away_code": codes[1],
                    "home_retired": retired[0], "away_retired": retired[1]})
    return out


def parse_standings(html: str) -> list[dict]:
    """Clasificación oficial (NFG_VisClasificacion). 'sanction' son puntos descontados (positivo)."""
    soup = _soup(html)
    table = next((t for t in soup.find_all("table") if "Ordenar por" in t.get_text() and not t.find("form")), None)
    if not table:
        return []
    rows = []
    for tr in table.find_all("tr"):
        tds = tr.find_all("td", recursive=False)
        name = tr.select_one("span[id$='_nombre']")
        if not name or len(tds) < 12:
            continue
        v = [clean(td.get_text()) for td in tds]
        # dos vistas: total (12 columnas: Pts J G E P GF GC Últimos Sanción) o casa/fuera
        # (17: Pts Pts/PJ | J G E P casa | J G E P fuera | GF GC Últimos Sanción). Se lee desde el final.
        if len(v) >= 17:
            home, away = [_num(x) or 0 for x in v[-12:-8]], [_num(x) or 0 for x in v[-8:-4]]
            pjgep = [a + b for a, b in zip(home, away)]
        else:
            pjgep = [_num(x) for x in v[-8:-4]]
        form = [s.get_text(strip=True) for s in tds[-2].find_all("span")] or v[-2].split()
        code = re.match(r"(\d+)_", tr.get("id", ""))
        pts = v[3] if "," not in v[3] or len(v) < 17 else v[4]  # algunas vistas ponen antes Pts/PJ (con decimales)
        rows.append({"pos": _num(v[1]), "team": clean(name.get_text()), "points": _num(pts), "played": pjgep[0],
                     "won": pjgep[1], "drawn": pjgep[2], "lost": pjgep[3], "gf": _num(v[-4]), "ga": _num(v[-3]),
                     "form": form, "sanction": -(_num(v[-1]) or 0), "code": int(code.group(1)) if code else None})
    return rows


def parse_acta(html: str) -> dict:
    """Acta (NFG_CmpPartido): equipos, marcador, alineaciones, goles, tarjetas y árbitro."""
    soup = _soup(html)
    root = next((t for t in soup.select("table.tabla_rdg") if "Ficha de Partido" in t.get_text()), soup)
    txt = clean(root.get_text(" "))
    out: dict = {"date": None, "time": None, "round": None, "home": None, "away": None, "hg": None, "ag": None,
                 "referee": None, "venue": None, "lineups": {"home": [], "away": []},
                 "cards": [], "goals": [], "staff": {"home": [], "away": []}}
    m = re.search(r"Fecha:\s*(\d{2}-\d{2}-\d{4})", txt)
    out["date"] = parse_date(m.group(1)) if m else None
    m = re.search(r"Hora:\s*(\d{1,2}:\d{2})", txt)
    out["time"] = m.group(1) if m else None
    m = re.search(r"Jornada\s+(\d+)", txt)
    out["round"] = int(m.group(1)) if m else None
    sc = [clean(s.get_text()) for s in root.select("span.IMPRIMIR_TITULO_CABECERA")]
    sc = [s for s in sc if s != "-"]
    if len(sc) == 2 and sc[0].isdigit() and sc[1].isdigit():
        out["hg"], out["ag"] = int(sc[0]), int(sc[1])
    titles = root.select("span.tituloprograma")
    sides = ("home", "away")
    for side, t in zip(sides, titles):
        out[side] = clean(t.get_text())
        col = t.find_parent("td")
        # alineación: tabla que sigue a "Titulares:" y a "Suplentes:"
        for lab in col.find_all("span", class_="title"):
            label = clean(lab.get_text()).rstrip(":").lower()
            nxt = lab.find_next_sibling("table")
            if label in ("titulares", "suplentes") and nxt:
                for tr in nxt.find_all("tr"):
                    tds = tr.find_all("td")
                    if len(tds) >= 2:
                        name = clean(tds[1].get_text())
                        if name:
                            out["lineups"][side].append({"name": name, "dorsal": _num(tds[0].get_text()),
                                                         "starter": label == "titulares"})
            elif label == "tarjetas":
                tb = lab.find_parent("center").find_next_sibling("table") if lab.find_parent("center") else None
                for tr in (tb.find_all("tr") if tb else []):
                    img = tr.find("img", src=re.compile(r"tarj_"))
                    tds = tr.find_all("td")
                    if not img or len(tds) < 2:
                        continue
                    src = img["src"]
                    kind = "red" if "roja" in src else "second_yellow" if re.search(r"amar.*2|doble", src) else "yellow"
                    name, minute = _person(tds[1].get_text())
                    out["cards"].append({"side": side, "name": name, "minute": minute, "type": kind})
        staff = col.find("span", class_="title", string=re.compile("CUERPO"))
        if staff:
            tb = staff.find_parent("p").find_next_sibling("table") if staff.find_parent("p") else None
            role = None
            for tr in (tb.find_all("tr") if tb else []):
                b = tr.find("b")
                if b:
                    role = clean(b.get_text())
                elif role and clean(tr.get_text()) and "No presenta" not in tr.get_text():
                    out["staff"][side].append({"role": role, "name": clean(tr.get_text())})
    # árbitro y campo
    for tr in root.find_all("tr"):
        tds = tr.find_all("td", recursive=False)
        if len(tds) == 2 and "rbitro" in tds[0].get_text():
            out["referee"] = clean(tds[1].get_text()) or None
    m = re.search(r"ESTADIO:\s*(.+?)(?:\s{2,}|Ciudad:|$)", root.get_text(" "))
    out["venue"] = clean(m.group(1)) if m else None
    # goles: el marcador parcial indica qué equipo marca
    prev = (0, 0)
    for tr in root.find_all("tr"):
        tds = tr.find_all("td", recursive=False)
        if len(tds) != 2 or "tit4" not in (tds[0].get("class") or []):
            continue
        a = tds[0].find("a", class_="img")
        m = re.search(r"(\d+)\s*-\s*(\d+)", tds[0].get_text())
        if not m:
            continue
        cur = (int(m.group(1)), int(m.group(2)))
        side = "home" if cur[0] > prev[0] else "away" if cur[1] > prev[1] else None
        prev = cur
        cls = " ".join(a.get("class", [])) if a else ""
        kind = "penalty" if "penalti" in cls else "own_goal" if "propia" in cls or "pp" in cls.split() else "normal"
        name, minute = _person(tds[1].get_text())
        out["goals"].append({"side": side, "name": name, "minute": minute, "type": kind, "score": list(cur),
                             "label": (a.get("title") if a else None)})
    return out


def parse_scorers(html: str) -> list[dict]:
    """Tabla oficial de goleadores (NFG_CMP_Goleadores)."""
    soup = _soup(html)
    table = next((t for t in soup.find_all("table") if "Goles partido" in t.get_text()), None)
    out = []
    for tr in (table.find_all("tr") if table else []):
        tds = tr.find_all("td")
        if len(tds) < 6:
            continue
        goals_td = tds[4]
        pen = re.search(r"(\d+)\s+de\s+penalti", goals_td.get_text())
        out.append({"name": clean(tds[0].get_text()), "team": clean(tds[1].get_text()),
                    "played": _num(tds[3].get_text()), "goals": _num(goals_td.find("span").get_text() if goals_td.find("span") else goals_td.get_text()),
                    "penalties": int(pen.group(1)) if pen else 0,
                    "per_match": float(clean(tds[5].get_text()).replace(",", ".") or 0)})
    return out


def parse_sanctions(html: str) -> dict:
    """Resultado de NFG_ConsultaSanciones: {'players': [...], 'teams': [...]}."""
    soup = _soup(html)
    def direct_rows(t):
        return (t.find("tbody", recursive=False) or t).find_all("tr", recursive=False)
    # la tabla de resultados es la que tiene celdas 'fondolistados' en sus propias filas (no en tablas anidadas)
    tables = [t for t in soup.find_all("table") if not t.find(["form", "select"])
              and any(tr.find("td", class_="fondolistados", recursive=False) for tr in direct_rows(t))]
    table = max(tables, key=lambda t: len(direct_rows(t)), default=None)
    out = {"players": [], "teams": []}
    section = None
    for tr in (direct_rows(table) if table else []):
        if tr.find("td", class_="tabla_bordeado"):
            lab = clean(tr.get_text()).lower()
            section = "players" if "jugador" in lab else "teams" if "equipo" in lab else "other"
            continue
        tds = tr.find_all("td", recursive=False)
        if len(tds) < 4 or section not in ("players", "teams"):
            continue
        parts = [clean(x) for x in tds[0].get_text("\n").split("\n") if clean(x)]
        desc = clean(tds[3].get_text())
        games = re.search(r"\((\d+)\s+partidos?\)", desc)
        row = {"team": parts[0] if parts else None, "category": clean(tds[1].get_text()) or None,
               "article": clean(tds[2].get_text()) or None, "text": re.sub(r"\s*\(\d+\s+partidos?\)\s*$", "", desc),
               "games": int(games.group(1)) if games else None}
        if section == "players":
            row["name"] = parts[1] if len(parts) > 1 else None
        out[section].append(row)
    return out


# ---------------------------------------------------------------- cliente
class FFMClient:
    def __init__(self, cfg: dict, log: Log):
        f = cfg["ffm"]
        self.base = f["base_url"].rstrip("/")
        self.cfg = f
        self.delay = float(f.get("min_delay_seconds", 2.0))
        self.timeout = float(f.get("timeout_seconds", 30))
        self.s = requests.Session()
        self.s.headers.update({"User-Agent": cfg["source"]["user_agent"], "Accept-Language": "es-ES,es;q=0.9"})
        self.log = log
        self._last = 0.0
        self.requests = 0
        self.logged_in = False
        self.offline = False
        self.meta = read_json(FFM_RAW / "_meta.json", {})

    @staticmethod
    def credentials() -> tuple[str, str] | None:
        u, p = os.environ.get("FFM_USER", "").strip(), os.environ.get("FFM_PASS", "")
        return (u, p) if u and p else None

    def _wait(self):
        dt_ = time.monotonic() - self._last
        if dt_ < self.delay:
            time.sleep(self.delay - dt_)
        self._last = time.monotonic()

    def _decode(self, r: requests.Response) -> str:
        try:
            return r.content.decode("utf-8")
        except UnicodeDecodeError:
            return r.content.decode("latin-1")

    def login(self) -> None:
        cred = self.credentials()
        if not cred:
            raise LoginError("Faltan FFM_USER / FFM_PASS en el entorno")
        self._wait(); self.requests += 1
        self.s.get(f"{self.base}/nfg/", timeout=self.timeout)
        self._wait(); self.requests += 1
        r = self.s.post(f"{self.base}/nfg/NLogin", timeout=self.timeout,
                        data={"NUser": cred[0], "NPass": cred[1], "LoginAjax": "1"})
        body = self._decode(r)
        m = re.search(r"estado\s*=\s*['\"]?(\d+)", body)
        if not m or m.group(1) != "1":
            # no se incluye la respuesta: podría reflejar datos de la cuenta
            raise LoginError("La Federación ha rechazado el inicio de sesión (usuario o clave no válidos, o cuenta bloqueada)")
        nurl = re.search(r"NURL\s*=\s*['\"]([^'\"]+)", body)
        self._wait(); self.requests += 1
        self.s.get(urljoin(f"{self.base}/nfg/", nurl.group(1)) if nurl else f"{self.base}/nfg/NPortada", timeout=self.timeout)
        self.logged_in = True
        self.log.event("ffm", "Sesión iniciada en la Federación")

    def logout(self) -> None:
        if self.logged_in:
            try:
                self._wait()
                self.s.get(f"{self.base}/nfg/NLogout?NURL=/nfg", timeout=self.timeout)
            except Exception:  # noqa: BLE001
                pass
            self.logged_in = False

    def get(self, key: str, path: str, data: dict | None = None, max_age_h: float = 0.0, check=None) -> str | None:
        """Descarga con caché. 'check' valida que la página es la esperada (si no, sesión caducada)."""
        f = FFM_RAW / f"{key}.html"
        info = self.meta.get(key, {})
        if self.offline:
            return f.read_text(encoding="utf-8") if f.exists() else None
        if max_age_h and f.exists() and (now().timestamp() - info.get("ts", 0)) / 3600 < max_age_h:
            return f.read_text(encoding="utf-8")
        url = f"{self.base}/nfg/NPcd/{path}"
        for attempt in range(3):
            try:
                if not self.logged_in:
                    self.login()
                self._wait(); self.requests += 1
                r = self.s.post(url, data=data, timeout=self.timeout) if data is not None else self.s.get(url, timeout=self.timeout)
                r.raise_for_status()
                html = self._decode(r)
                if 'name="NPass"' in html or 'id="NPass"' in html:
                    self.logged_in = False
                    raise RuntimeError("sesión caducada")
                if check and not check(html):
                    raise RuntimeError("la página no tiene el contenido esperado")
                f.parent.mkdir(parents=True, exist_ok=True)
                f.write_text(html, encoding="utf-8")
                self.meta[key] = {"fetched": now().isoformat(), "ts": now().timestamp(), "hash": sha(html)}
                return html
            except LoginError:
                raise
            except Exception as e:  # noqa: BLE001
                if attempt == 2:
                    self.log.error(f"ffm:{key}", f"{path.split('?')[0]} -> {e}")
                else:
                    time.sleep(3 * (attempt + 1))
        if f.exists():
            self.log.event("fallback", f"Federación: se usa la última copia válida de {key}")
            return f.read_text(encoding="utf-8")
        return None

    def save_meta(self):
        from .common import write_json
        if self.meta:
            write_json(FFM_RAW / "_meta.json", self.meta)


def _q(sc: dict) -> str:
    return f"cod_primaria=1000128&CodCompeticion={sc['competition']}&CodGrupo={sc['group']}&CodTemporada={sc['temporada']}"


def season_keys(sc: dict) -> str:
    return f"t{sc['temporada']}_"


def collect_season(c: FFMClient, sc: dict, n_rounds: int, current: bool, last_known_round: int = 0,
                   history_days: float = 30.0, with_actas: bool = True) -> dict:
    """Descarga una temporada. Las temporadas pasadas se revisan cada 'history_days' días."""
    pre = season_keys(sc)
    is_round = lambda h: "font_widgetL" in h  # noqa: E731
    rounds: dict[int, list[dict]] = {}
    last_played = 0
    for r in range(1, n_rounds + 1):
        if current:
            # cerradas: una vez al día (20 h: si fueran 24, un robot diario se la saltaría) · en juego: siempre · futuras: cada 6 h
            age = 20.0 if r < last_known_round - 1 else 0.0 if r <= last_known_round + 2 else 6.0
        else:
            age = history_days * 24
        html = c.get(f"{pre}jornada_{r:02d}", f"NFG_CmpJornada?{_q(sc)}&CodJornada={r}&cod_agrupacion=&Sch_Tipo_Juego=",
                     max_age_h=age, check=is_round)
        rounds[r] = parse_round(html, r) if html else []
        # jugada = algún marcador entre equipos no retirados (los del retirado salen ya 3-0 en jornadas futuras)
        if any(m["hg"] is not None and not m.get("home_retired") and not m.get("away_retired") for m in rounds[r]):
            last_played = r
    # clasificación oficial tras cada jornada (la de la temporada actual alimenta la evolución)
    st_rounds = range(1, last_played + 1) if current else [last_played]
    standings_by_round = {}
    for r in st_rounds:
        age = (24 * 30.0 if r < last_played - 1 else 0.0) if current else history_days * 24
        html = c.get(f"{pre}clas_{r:02d}", f"NFG_VisClasificacion?cod_primaria=1000128&codjornada={r}"
                     f"&codcompeticion={sc['competition']}&codgrupo={sc['group']}", max_age_h=age,
                     check=lambda h: "Ordenar por" in h)
        if html:
            standings_by_round[r] = parse_standings(html)
    out = {"season": sc["season"], "last_played_round": last_played, "rounds": rounds,
           "standings_by_round": standings_by_round, "scorers": [], "actas": {}, "sanctions": []}
    if not current:
        return out
    html = c.get(f"{pre}goleadores", f"NFG_CMP_Goleadores?cod_primaria=1000128&CodJornada={last_played}"
                 f"&codcompeticion={sc['competition']}&codtemporada={sc['temporada']}&codgrupo={sc['group']}",
                 check=lambda h: "Goles partido" in h)
    out["scorers"] = parse_scorers(html) if html else []
    if with_actas:
        # actas: una vez por partido; las de las dos últimas jornadas se revisan por si se corrigen
        for r, ms in rounds.items():
            for m in ms:
                if not m["acta_id"] or m["hg"] is None:
                    continue
                age = 24 * 365.0 if r < last_played - 1 else 0.9  # nuevas: al momento; recientes: en cada comprobación
                html = c.get(f"acta_{m['acta_id']}", f"NFG_CmpPartido?cod_primaria=1000128&CodActa={m['acta_id']}"
                             f"&cod_acta={m['acta_id']}", max_age_h=age, check=lambda h: "Ficha de Partido" in h)
                if html:
                    a = parse_acta(html)
                    a["round"] = a["round"] or r
                    out["actas"][str(m["acta_id"])] = a
    # sanciones por jornada (formulario de consulta, solo lectura)
    for r in range(1, last_played + 1):
        age = 20.0 if r < last_played - 1 else 0.9
        html = c.get(f"{pre}sanciones_{r:02d}", "NFG_ConsultaSanciones", max_age_h=age,
                     data={"cod_primaria": "1001220", "buscar": "1", "Sch_Cod_Temporada": str(sc["temporada"]),
                           "Sch_Competicion": str(sc["competition"]), "Sch_Grupo": str(sc["group"]),
                           "Sch_Jornada": str(r)}, check=lambda h: "BuscaNFG_SAN" in h)
        if html:
            s = parse_sanctions(html)
            out["sanctions"] += [{**x, "round": r, "kind": "player"} for x in s["players"]]
            out["sanctions"] += [{**x, "round": r, "kind": "team"} for x in s["teams"]]
    return out


def collect(cfg: dict, log: Log, last_known_round: int = 0, offline: bool = False) -> list[dict] | None:
    """Todas las temporadas configuradas (la actual primero). None si no hay credenciales ni caché."""
    f = cfg["ffm"]
    c = FFMClient(cfg, log)
    if offline or not FFMClient.credentials():
        if not offline:
            log.event("ffm", "Sin credenciales (FFM_USER/FFM_PASS): se trabaja con la última copia descargada")
        c.offline = True
    try:
        out = []
        for sc in f["seasons"]:
            cur = bool(sc.get("current"))
            try:
                out.append(collect_season(c, sc, cfg["competition"]["rounds"], cur, last_known_round,
                                          f.get("history_refresh_days", 30), with_actas=cur or f.get("history_actas", False)))
            except LoginError:
                raise
            except Exception as e:  # noqa: BLE001
                if cur:
                    raise
                log.error(f"ffm:{sc['season']}", repr(e))
        if not out or not any(out[0]["rounds"].values()):
            return None
        out[0]["requests"] = c.requests
        return out
    except LoginError as e:
        log.error("ffm:login", str(e))
        return None
    finally:
        c.logout()
        c.save_meta()


def _cli() -> int:
    """Prueba manual del acceso: python -m entes.ffm_web
    Pide usuario y clave si no están en el entorno (la clave no se muestra ni se guarda), descarga la temporada
    a la caché local y muestra un resumen sin datos personales."""
    import getpass
    import json

    from .common import load_config
    if not FFMClient.credentials():
        os.environ["FFM_USER"] = input("Usuario de la Federación: ").strip()
        os.environ["FFM_PASS"] = getpass.getpass("Clave (no se muestra): ")
    cfg = load_config()
    log = Log()
    res = collect(cfg, log)
    for e in log.errors:
        print("ERROR", e["where"], e["msg"])
    if not res:
        print("No se ha podido descargar la temporada.")
        return 1
    for s in res:
        n = sum(len(v) for v in s["rounds"].values())
        print(f"{s['season']}: {n} partidos · última jornada jugada {s['last_played_round']} · "
              f"clasificaciones {len(s['standings_by_round'])} · actas {len(s['actas'])} · "
              f"goleadores {len(s['scorers'])} · sanciones {len(s['sanctions'])}")
    print(f"Peticiones: {res[0].get('requests')}. Caché en data/raw/ffm (excluida de git).")
    return 0


if __name__ == "__main__":
    raise SystemExit(_cli())
