"""Informes PDF verticales (formato móvil, 9:16) para compartir por WhatsApp.

Se generan con matplotlib a partir de site/data/*.json, en site/reports/.
Solo se generan con datos disponibles; los que dependen de datos individuales
(goleadores) se listan como 'no disponible' en lugar de inventarlos.
"""
from __future__ import annotations

import datetime as dt

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
from matplotlib.backends.backend_pdf import PdfPages  # noqa: E402
from matplotlib.patches import FancyBboxPatch  # noqa: E402

from .common import REPORTS, SITE_DATA, now, read_json, short_name, write_json  # noqa: E402

BG, SURF, SURF2, TXT, TXT2, TXT3 = "#0b0f14", "#131a22", "#1b2430", "#eef2f6", "#9aa7b6", "#6b7888"
ACC, ACC2, WIN, DRAW, LOSS, S2 = "#338ced", "#00a888", "#0aac23", "#8a96a6", "#dc3c3d", "#e76624"
W_IN, H_IN = 6.0, 10.667
MESES = ["", "enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre",
         "noviembre", "diciembre"]


def pct(p, d=0):
    if p is None:
        return "—"
    if 0 < p < 0.005:
        return "<1%"
    return f"{p * 100:.{d}f}%"


def fdate(s):
    if not s:
        return "—"
    d = dt.date.fromisoformat(s)
    return f"{['lun', 'mar', 'mié', 'jue', 'vie', 'sáb', 'dom'][d.weekday()]} {d.day} {MESES[d.month][:3]}"


class Page:
    """Lienzo en coordenadas 0..100 (x) y 0..178 (y, de arriba a abajo)."""

    def __init__(self, pdf, title, subtitle, team):
        self.pdf = pdf
        self.fig = plt.figure(figsize=(W_IN, H_IN), facecolor=BG)
        self.ax = self.fig.add_axes([0, 0, 1, 1])
        self.ax.set_xlim(0, 100)
        self.ax.set_ylim(178, 0)
        self.ax.axis("off")
        self.ax.add_patch(FancyBboxPatch((0, 0), 100, 22, boxstyle="square,pad=0", fc=SURF, ec="none"))
        self.ax.add_patch(FancyBboxPatch((5, 5), 11, 11, boxstyle="round,pad=0,rounding_size=2.5", fc=ACC, ec="none"))
        self.t(10.5, 10.8, "TE", 13, "bold", "#ffffff", ha="center")
        self.t(19, 8.5, title, 15, "bold")
        self.t(19, 13.5, subtitle, 8.5, color=TXT2)
        self.t(19, 17.5, f"THE ENTES ANALYTICS · {now().strftime('%d/%m/%Y %H:%M')}", 7, color=TXT3)
        self.y = 27

    def t(self, x, y, s, size=9, weight="normal", color=TXT, ha="left", va="center", **kw):
        self.ax.text(x, y, s, fontsize=size, fontweight=weight, color=color, ha=ha, va=va, **kw)

    def box(self, x, y, w, h, fc=SURF):
        self.ax.add_patch(FancyBboxPatch((x, y), w, h, boxstyle="round,pad=0,rounding_size=2", fc=fc, ec="#253142", lw=0.6))

    def section(self, title):
        self.t(5, self.y, title.upper(), 8, "bold", TXT2)
        self.y += 4

    def kpis(self, items, h=15):
        n = len(items)
        w = (90 - (n - 1) * 2) / n
        for i, (lab, val, sub) in enumerate(items):
            x = 5 + i * (w + 2)
            self.box(x, self.y, w, h, SURF2)
            self.t(x + 2.5, self.y + 3.5, lab, 6.5, color=TXT2)
            self.t(x + 2.5, self.y + 8.6, val, 15, "bold")
            if sub:
                self.t(x + 2.5, self.y + 12.6, sub, 6, color=TXT3)
        self.y += h + 5

    def outcome_bar(self, p, labels, side):
        cols = [WIN, DRAW, LOSS] if side == "home" else [LOSS, DRAW, WIN] if side == "away" else [ACC, DRAW, S2]
        x = 5
        for v, c in zip(p, cols):
            w = 90 * v
            self.ax.add_patch(FancyBboxPatch((x, self.y), max(w - 0.6, 0.1), 7, boxstyle="round,pad=0,rounding_size=1.2", fc=c, ec="none"))
            if v >= 0.08:
                self.t(x + w / 2, self.y + 3.6, pct(v), 9, "bold", "#ffffff", ha="center")
            x += w
        self.t(5, self.y + 10, labels[0], 7, color=TXT2)
        self.t(50, self.y + 10, labels[1], 7, color=TXT2, ha="center")
        self.t(95, self.y + 10, labels[2], 7, color=TXT2, ha="right")
        self.y += 15

    def bars(self, values, labels, highlight=None, h=26, fmt=lambda v: pct(v)):
        x0, w = 7, 88
        bw = w / len(values)
        mx = max(values) or 1
        base = self.y + h
        for i, v in enumerate(values):
            bh = (h - 6) * v / mx
            c = ACC if (highlight and highlight(i)) else "#2a3646"
            self.ax.add_patch(FancyBboxPatch((x0 + i * bw + bw * 0.15, base - bh), bw * 0.7, max(bh, 0.05),
                                             boxstyle="round,pad=0,rounding_size=0.6", fc=c, ec="none"))
            if v / mx > 0.05:
                self.t(x0 + i * bw + bw / 2, base - bh - 2, fmt(v), 5.5, color=TXT2, ha="center")
            self.t(x0 + i * bw + bw / 2, base + 2.5, labels[i], 6, color=TXT3, ha="center")
        self.y += h + 8

    def table(self, header, rows, widths, highlight=None, size=7.2, rh=5.2):
        x = 5
        xs = []
        for w in widths:
            xs.append(x)
            x += w
        for j, hname in enumerate(header):
            self.t(xs[j] + (widths[j] - 1 if j > 1 else 0), self.y, hname, 6.2, "bold", TXT3, ha="right" if j > 1 else "left")
        self.y += 4
        for row in rows:
            hl = highlight and highlight(row)
            if hl:
                self.ax.add_patch(FancyBboxPatch((4, self.y - rh / 2), 92, rh, boxstyle="round,pad=0,rounding_size=1", fc="#16304d", ec="none"))
            for j, v in enumerate(row):
                self.t(xs[j] + (widths[j] - 1 if j > 1 else 0), self.y, str(v), size, "bold" if hl else "normal",
                       TXT if hl or j == 1 else TXT2, ha="right" if j > 1 else "left")
            self.y += rh
        self.y += 3

    def lines_list(self, items, size=7.6, width=78):
        import textwrap
        for it in items:
            lines = textwrap.wrap(it, width) or [""]
            self.t(6, self.y, "•", size, color=ACC)
            for ln in lines:
                self.t(9, self.y, ln, size)
                self.y += 4.2
            self.y += 1.8

    def footer(self, note="Datos oficiales: web de Deportes del Ayuntamiento de Fuenlabrada. Predicciones: modelo Poisson-Gamma + 60.000 simulaciones."):
        self.t(50, 172, note, 5.6, color=TXT3, ha="center", wrap=True)

    def save(self):
        self.pdf.savefig(self.fig, facecolor=BG)
        plt.close(self.fig)


def _load():
    d = {k: read_json(SITE_DATA / f"{k}.json") for k in ("league", "predictions", "analysis", "history", "model")}
    return d


def _ctx(d):
    L, P, A = d["league"], d["predictions"], d["analysis"]
    focus = L["meta"]["team"]
    table = {s["team"]: s for s in L["standings"]}
    pred = {r["team"]: r for r in P["table"]}
    return L, P, A, focus, table, pred


def report_preview(d, path):
    L, P, A, focus, table, pred = _ctx(d)
    nm = A.get("next_match")
    if not nm:
        return None
    m, fc, opp = nm["match"], nm["forecast"], nm["opponent"]
    with PdfPages(path) as pdf:
        pg = Page(pdf, "PREVIA DEL PARTIDO", f"Jornada {m['round']} · {fdate(m['date'])} · {m.get('time') or 'hora por confirmar'}", focus)
        pg.box(5, pg.y, 90, 30)
        pg.t(27, pg.y + 9, short_name(m["home"]), 13, "bold", ha="center")
        pg.t(73, pg.y + 9, short_name(m["away"]), 13, "bold", ha="center")
        pg.t(50, pg.y + 9, "vs", 11, color=TXT2, ha="center")
        th, ta = table.get(m["home"], {}), table.get(m["away"], {})
        pg.t(27, pg.y + 16, f"{th.get('pos', '-')}º · {th.get('points', '-')} pts", 8, color=TXT2, ha="center")
        pg.t(73, pg.y + 16, f"{ta.get('pos', '-')}º · {ta.get('points', '-')} pts", 8, color=TXT2, ha="center")
        pg.t(50, pg.y + 24, m.get("venue") or "Campo por confirmar", 7.5, color=TXT3, ha="center")
        pg.y += 36
        pg.section("Probabilidades (modelo)")
        side = "home" if m["home"] == focus else "away"
        pg.outcome_bar([fc["p_home"], fc["p_draw"], fc["p_away"]],
                       [f"Gana {short_name(m['home'])}", "Empate", f"Gana {short_name(m['away'])}"], side)
        pg.kpis([("Goles esperados", f"{fc['xg_home']:.1f} – {fc['xg_away']:.1f}", "local – visitante"),
                 ("Marcador más probable", f"{fc['scores'][0]['h']}-{fc['scores'][0]['a']}", pct(fc['scores'][0]['p'], 1)),
                 ("Victoria Entes", pct(fc["p_win"]), "")])
        pg.section(f"Comparativa · {short_name(focus)} vs {short_name(opp)}")
        su, so = A["team_stats"][focus], A["team_stats"][opp]
        rows = [("Goles a favor / partido", f"{su['gf_pm']:.1f}", f"{so['gf_pm']:.1f}"),
                ("Goles en contra / partido", f"{su['ga_pm']:.1f}", f"{so['ga_pm']:.1f}"),
                ("Puntos últimos 5", f"{su['form_pts']}/15", f"{so['form_pts']}/15"),
                ("Forma", " ".join(su["form"]), " ".join(so["form"])),
                ("Rating Elo", f"{nm['elo']['us'] or 1500:.0f}", f"{nm['elo']['them'] or 1500:.0f}")]
        pg.table(["", "", short_name(focus), short_name(opp)], [("", r[0], r[1], r[2]) for r in rows], [0, 46, 22, 22])
        pg.section("Claves del partido")
        items = [f"{short_name(opp)}: {x['txt'].lower()} ({x['metric']})" for x in nm.get("insights", [])][:3] + nm["recommendations"][:3]
        pg.lines_list(items[:6])
        hs = nm["h2h_summary"]
        pg.section("Historial")
        pg.t(6, pg.y, f"{hs['n']} enfrentamientos previos · {hs['w']}G {hs['d']}E {hs['l']}P · goles {hs['gf']}:{hs['ga']}" if hs["n"]
             else "Sin enfrentamientos previos en las temporadas disponibles", 7.6, color=TXT2)
        pg.footer()
        pg.save()
    return {"title": f"Previa J{m['round']}: {short_name(m['home'])} – {short_name(m['away'])}", "desc": "Probabilidades, claves y comparativa"}


def report_round(d, path):
    L, P, A, focus, table, pred = _ctx(d)
    r = L["meta"]["last_round"]
    ms = [m for m in L["matches"] if m["round"] == r]
    hist = d["history"]["predictions"]["rounds"]
    with PdfPages(path) as pdf:
        pg = Page(pdf, f"INFORME JORNADA {r}", f"{L['meta']['competition']['name']}", focus)
        pg.section("Resultados")
        for m in sorted(ms, key=lambda m: m.get("time") or "99"):
            me = focus in (m["home"], m["away"])
            if me:
                pg.ax.add_patch(FancyBboxPatch((4, pg.y - 2.6), 92, 5.2, boxstyle="round,pad=0,rounding_size=1", fc="#16304d", ec="none"))
            pg.t(44, pg.y, short_name(m["home"]), 8, "bold" if me else "normal", ha="right")
            pg.t(50, pg.y, f"{m['hg']}-{m['ag']}" if m["hg"] is not None else "—", 8.5, "bold", ha="center")
            pg.t(56, pg.y, short_name(m["away"]), 8, "bold" if me else "normal")
            if m["status"] == "admin":
                pg.t(95, pg.y, "ADM", 6, color=TXT3, ha="right")
            pg.y += 5.4
        pg.y += 3
        pg.section("Clasificación")
        rows = [(s["pos"], short_name(s["team"]), s["points"], s["played"], f"{s['gf']}:{s['ga']}") for s in L["standings"] if s["team"] in pred]
        pg.table(["#", "Equipo", "Pts", "PJ", "Goles"], rows, [6, 52, 10, 10, 14], highlight=lambda row: row[1] == short_name(focus), size=6.8, rh=4.6)
        prev = hist.get(str(r - 1), {}).get("teams", {}).get(focus)
        cur = pred[focus]
        pg.section(f"{short_name(focus)}: predicción tras la jornada")
        pg.kpis([("Podio", pct(cur["p_podium"]), f"antes {pct(prev['p_podium'])}" if prev else ""),
                 ("Título", pct(cur["p_title"], 1), f"antes {pct(prev['p_title'], 1)}" if prev else ""),
                 ("Puntos esperados", f"{cur['exp_pts']:.0f}", f"antes {prev['exp_pts']:.0f}" if prev else "")], h=14)
        pg.footer()
        pg.save()
    return {"title": f"Informe de la jornada {r}", "desc": "Resultados, clasificación y cambio en las predicciones"}


def report_rival(d, path):
    L, P, A, focus, table, pred = _ctx(d)
    nm = A.get("next_match")
    if not nm:
        return None
    opp = nm["opponent"]
    so, to = A["team_stats"][opp], table[opp]
    with PdfPages(path) as pdf:
        pg = Page(pdf, f"ANÁLISIS: {short_name(opp).upper()}", f"Próximo rival · J{nm['match']['round']} · {fdate(nm['match']['date'])}", focus)
        pg.kpis([("Clasificación", f"{to['pos']}º", f"{to['points']} pts"), ("Balance", f"{to['won']}-{to['drawn']}-{to['lost']}", "G-E-P"),
                 ("Goles", f"{to['gf']}:{to['ga']}", f"{so['gf_pm']:.1f} / {so['ga_pm']:.1f} por partido")])
        pg.section("Últimos resultados")
        rows = [(x["round"], ("vs " if x["home"] else "en ") + short_name(x["opp"]), f"{x['gf']}-{x['ga']}", x["r"] + (" (adm.)" if x["admin"] else ""))
                for x in reversed(so["matches"][-7:])]
        pg.table(["J", "Rival", "Res.", ""], rows, [8, 52, 14, 16])
        pg.section("Rendimiento según nivel del rival")
        rows = [("", f"Tercio {k}", f"{v['n']}", f"{v['ppg']:.1f}", f"{v['gf']:.1f}", f"{v['ga']:.1f}") for k, v in so["by_tier"].items()]
        pg.table(["", "Rival", "PJ", "Pts/p", "GF/p", "GC/p"], rows, [0, 40, 12, 12, 12, 14])
        pg.section("Puntos fuertes y débiles (datos)")
        ins = nm.get("insights") or []
        pg.lines_list([("+ " if x["kind"] == "fuerte" else "− ") + f"{x['txt']} ({x['metric']})" for x in ins] or ["Sin rasgos estadísticamente destacados"])
        pg.section("Jugadores")
        pg.t(6, pg.y, "Goleadores, tarjetas y sancionados: no publicados por la fuente oficial pública.", 7.2, color=TXT2)
        pg.footer()
        pg.save()
    return {"title": f"Análisis del rival: {short_name(opp)}", "desc": "Forma, resultados, niveles y rasgos"}


def report_season(d, path):
    L, P, A, focus, table, pred = _ctx(d)
    me = pred[focus]
    with PdfPages(path) as pdf:
        pg = Page(pdf, "PREDICCIÓN DE TEMPORADA", f"Tras la jornada {L['meta']['last_round']} · {P['n_sims']:,} simulaciones".replace(",", "."), focus)
        mode = me["pos_probs"].index(max(me["pos_probs"])) + 1
        pg.kpis([("Título", pct(me["p_title"], 1), ""), ("Podio", pct(me["p_podium"]), ""),
                 ("Posición", f"{mode}º", f"media {me['exp_pos']:.1f}"), ("Puntos", f"{me['exp_pts']:.0f}", f"{me['pts_q'][0]:.0f}–{me['pts_q'][4]:.0f}")])
        pg.section(f"Probabilidad de cada posición final · {short_name(focus)}")
        n = len(me["pos_probs"])
        pg.bars(me["pos_probs"], [str(i + 1) for i in range(n)], highlight=lambda i: i < 3)
        pg.section("Clasificación final prevista")
        rows = [(i + 1, short_name(r["team"]), f"{r['exp_pts']:.0f}", pct(r["p_title"]), pct(r["p_podium"])) for i, r in enumerate(P["table"])]
        pg.table(["#", "Equipo", "Pts", "Título", "Podio"], rows, [6, 48, 12, 14, 14], highlight=lambda row: row[1] == short_name(focus), size=6.8, rh=4.6)
        t = A["race"]["targets"]
        pg.t(6, pg.y, f"Objetivo: {t.get('podium_50') or '—'} pts dan un 50% de podio; {t.get('podium_80') or '—'} pts, un 80%.", 7.4, color=TXT2)
        pg.footer()
        pg.save()
    return {"title": "Predicción de final de temporada", "desc": "Probabilidades de título, podio y posición"}


def report_month(d, path):
    L, P, A, focus, table, pred = _ctx(d)
    st = A["team_stats"][focus]
    last = max((m["date"] for m in st["matches"]), default=None)
    if not last:
        return None
    ym = last[:7]
    ms = [m for m in st["matches"] if m["date"][:7] == ym]
    y, mo = int(ym[:4]), int(ym[5:])
    pts = sum(3 if m["r"] == "G" else 1 if m["r"] == "E" else 0 for m in ms)
    with PdfPages(path) as pdf:
        pg = Page(pdf, f"RESUMEN DE {MESES[mo].upper()}", f"{short_name(focus)} · {MESES[mo]} {y}", focus)
        pg.kpis([("Partidos", str(len(ms)), ""), ("Puntos", f"{pts}/{3 * len(ms)}", ""),
                 ("Goles", f"{sum(m['gf'] for m in ms)}:{sum(m['ga'] for m in ms)}", ""), ("Posición", f"{table[focus]['pos']}º", "actual")])
        pg.section("Partidos del mes")
        pg.table(["J", "Rival", "Res.", ""], [(m["round"], ("vs " if m["home"] else "en ") + short_name(m["opp"]), f"{m['gf']}-{m['ga']}", m["r"]) for m in ms], [8, 52, 14, 16])
        ev = L["evolution"].get(focus, [])
        rounds_m = [x["round"] for x in ms]
        hist = d["history"]["predictions"]["rounds"]
        if rounds_m:
            a, b = min(rounds_m) - 1, max(rounds_m)
            pa = hist.get(str(a), {}).get("teams", {}).get(focus)
            pb = hist.get(str(b), {}).get("teams", {}).get(focus)
            posa = next((x["pos"] for x in ev if x["r"] == a), None)
            posb = next((x["pos"] for x in ev if x["r"] == b), None)
            pg.section("Evolución en el mes")
            pg.kpis([("Posición", f"{posa or '—'}º → {posb or '—'}º", ""),
                     ("Prob. podio", f"{pct(pa['p_podium']) if pa else '—'} → {pct(pb['p_podium']) if pb else '—'}", ""),
                     ("Prob. título", f"{pct(pa['p_title'], 1) if pa else '—'} → {pct(pb['p_title'], 1) if pb else '—'}", "")], h=14)
        pg.footer()
        pg.save()
    return {"title": f"Resumen de {MESES[mo]} {y}", "desc": "Partidos, puntos y evolución del mes"}


def report_stats(d, path):
    L, P, A, focus, table, pred = _ctx(d)
    M = d["model"]["ratings"]
    teams = sorted(M, key=lambda t: M[t]["rank"])
    with PdfPages(path) as pdf:
        pg = Page(pdf, "ESTADÍSTICAS COLECTIVAS", f"Jornada {L['meta']['last_round']} · todos los equipos", focus)
        rows = []
        for t in teams:
            s = A["team_stats"][t]
            rows.append((M[t]["rank"], short_name(t), f"{s['gf_pm']:.1f}", f"{s['ga_pm']:.1f}", f"{M[t]['gf_exp']:.1f}", f"{M[t]['ga_exp']:.1f}", f"{M[t]['elo']:.0f}", f"{s['form_pts']}"))
        pg.table(["#", "Equipo", "GF/p", "GC/p", "Atq.", "Def.", "Elo", "Forma"], rows, [6, 36, 9, 9, 9, 9, 10, 10],
                 highlight=lambda row: row[1] == short_name(focus), size=6.6, rh=4.6)
        pg.t(6, pg.y, "Atq./Def.: goles marcados/encajados esperados ante un rival medio (modelo). Forma: puntos en los últimos 5.", 6.2, color=TXT3)
        pg.y += 8
        pg.section("Estadísticas individuales")
        pg.t(6, pg.y, "No disponibles: la fuente pública no publica goleadores ni tarjetas.", 7.2, color=TXT2)
        pg.footer()
        pg.save()
    return {"title": "Estadísticas colectivas", "desc": "Ataque, defensa, Elo y forma de todos los equipos"}


def build_all():
    d = _load()
    if not d["league"] or not d["predictions"]:
        return []
    REPORTS.mkdir(parents=True, exist_ok=True)
    out = []
    jobs = [("previa.pdf", report_preview), ("jornada.pdf", report_round), ("rival.pdf", report_rival),
            ("temporada.pdf", report_season), ("mensual.pdf", report_month), ("estadisticas.pdf", report_stats)]
    for fname, fn in jobs:
        meta = fn(d, REPORTS / fname)
        if meta:
            out.append({"file": fname, **meta, "generated_at": now().isoformat()})
    out.append({"file": None, "title": "Informe de goleadores", "desc": "No disponible: la fuente pública no publica goleadores",
                "generated_at": None, "unavailable": True})
    write_json(REPORTS / "index.json", out)
    return out


if __name__ == "__main__":
    for r in build_all():
        print(r["title"], r.get("file"))
