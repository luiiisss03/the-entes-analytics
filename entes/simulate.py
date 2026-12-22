"""Simulación Monte Carlo del resto del campeonato (vectorizada con numpy).

Cada simulación:
  1. muestrea los parámetros del modelo de su distribución posterior aproximada
     (incertidumbre por tamaño de muestra),
  2. simula cada partido pendiente (Poisson-Gamma + corrección de empates + incomparecencias),
  3. aplica resultados fijos (rival retirado) y forzados (simulador hipotético),
  4. ordena con los criterios de desempate configurados (con mini-liga de enfrentamientos directos).
"""
from __future__ import annotations

import numpy as np

from .model import Fit

CRITERIA = ("points", "h2h_points", "h2h_goal_diff", "goal_diff", "goals_for", "fair_play")


def simulate(fit: Fit, teams: list[str], base: dict, played: list[dict], remaining: list[dict],
             forfeit: dict, n_sims: int, seed: int, points=(3, 1, 0), tiebreak=CRITERIA,
             fair_play: dict | None = None, forced: dict | None = None, focus: str | None = None,
             forfeit_deduction: int = 3) -> dict:
    """
    teams      equipos activos que se clasifican
    base       {equipo: {points, gf, ga}} clasificación oficial actual (incluye sanciones)
    played     partidos ya computados (para el enfrentamiento directo)
    remaining  partidos pendientes: {id, home, away, status: scheduled|fixed, hg, ag}
    forced     {id: (hg, ag)} resultados hipotéticos impuestos
    forfeit_deduction  puntos que la Federación descuenta a quien no comparece (verificado en sus
               resoluciones: «pérdida del partido (3-0) y descuento de tres puntos»)
    Doble incomparecencia: ninguno puntúa, ambos sufren el descuento; marcador 0-0 a efectos de goles
    (supuesto: el reglamento no se ha localizado).
    """
    rng = np.random.default_rng(seed)
    S, T = n_sims, len(teams)
    ix = {t: i for i, t in enumerate(teams)}
    W, D, L = points
    forced = forced or {}

    pts = np.tile(np.array([base[t]["points"] for t in teams], np.int32), (S, 1))
    gf = np.tile(np.array([base[t]["gf"] for t in teams], np.int32), (S, 1))
    ga = np.tile(np.array([base[t]["ga"] for t in teams], np.int32), (S, 1))
    h2p = np.zeros((T, T), np.int16)
    h2g = np.zeros((T, T), np.int16)
    for m in played:
        if m["home"] in ix and m["away"] in ix and m.get("hg") is not None:
            i, j = ix[m["home"]], ix[m["away"]]
            hg, ag = m["hg"], m["ag"]
            h2p[i, j] += W if hg > ag else D if hg == ag else L
            h2p[j, i] += W if ag > hg else D if hg == ag else L
            h2g[i, j] += hg - ag
            h2g[j, i] += ag - hg
    H2P = np.tile(h2p, (S, 1, 1))
    H2G = np.tile(h2g, (S, 1, 1))

    # partidos a simular
    sim_ms = [m for m in remaining if m["status"] == "scheduled" and m["id"] not in forced
              and m["home"] in ix and m["away"] in ix]
    det_ms = [m for m in remaining if m not in sim_ms]
    M = len(sim_ms)
    HG = np.zeros((S, M), np.int32)
    AG = np.zeros((S, M), np.int32)
    FH = np.zeros((S, M), bool)
    FA = np.zeros((S, M), bool)
    if M:
        B = rng.multivariate_normal(fit.beta, fit.cov, size=S, method="cholesky")
        Tf = fit.T
        fi = fit.idx
        ih = np.array([fi.get(m["home"], -1) for m in sim_ms])
        ia = np.array([fi.get(m["away"], -1) for m in sim_ms])

        def col(arr, off):
            out = np.zeros((S, M))
            ok = arr >= 0
            out[:, ok] = B[:, off + arr[ok]]
            return out
        att_h, att_a = col(ih, 2), col(ia, 2)
        def_h, def_a = col(ih, 2 + Tf), col(ia, 2 + Tf)
        home = B[:, [1]] if fit.hyper.home else 0.0
        lh = np.exp(B[:, [0]] + home + att_h - def_a)
        la = np.exp(B[:, [0]] + att_a - def_h)
        k = fit.hyper.k

        def draw_goals(lam):
            if k and k > 0:
                lam = lam * rng.gamma(k, 1.0 / k, size=lam.shape)
            return rng.poisson(lam)
        HG = draw_goals(lh)
        AG = draw_goals(la)
        # corrección de empates por rechazo: se acepta un empate con probabilidad 'draw'
        dfac = fit.hyper.draw
        if dfac < 1.0:
            pending = np.ones(HG.shape, bool)  # solo se evalúan los marcadores recién muestreados
            for _ in range(12):
                redo = pending & (HG == AG) & (rng.random(HG.shape) > dfac)
                if not redo.any():
                    break
                HG[redo] = draw_goals(lh[redo])
                AG[redo] = draw_goals(la[redo])
                pending = redo
        # incomparecencias
        pfh = np.array([forfeit.get(m["home"], 0.0) for m in sim_ms])
        pfa = np.array([forfeit.get(m["away"], 0.0) for m in sim_ms])
        FH = rng.random((S, M)) < pfh   # independientes: puede faltar uno, otro o los dos
        FA = rng.random((S, M)) < pfa
        HG[FH & ~FA], AG[FH & ~FA] = 0, 3
        HG[FA & ~FH], AG[FA & ~FH] = 3, 0
        HG[FH & FA], AG[FH & FA] = 0, 0

    outcome = {}
    for c, m in enumerate(sim_ms):
        i, j = ix[m["home"]], ix[m["away"]]
        hg, ag = HG[:, c], AG[:, c]
        dbl = FH[:, c] & FA[:, c]
        hw, dr, aw = (hg > ag) & ~dbl, (hg == ag) & ~dbl, (hg < ag) & ~dbl
        pts[:, i] += np.where(hw, W, np.where(dr, D, L)) - forfeit_deduction * FH[:, c]
        pts[:, j] += np.where(aw, W, np.where(dr, D, L)) - forfeit_deduction * FA[:, c]
        gf[:, i] += hg; ga[:, i] += ag; gf[:, j] += ag; ga[:, j] += hg
        H2P[:, i, j] += np.where(hw, W, np.where(dr, D, L)).astype(np.int16)
        H2P[:, j, i] += np.where(aw, W, np.where(dr, D, L)).astype(np.int16)
        H2G[:, i, j] += (hg - ag).astype(np.int16)
        H2G[:, j, i] += (ag - hg).astype(np.int16)
        outcome[m["id"]] = np.where(dbl, 3, np.where(hw, 0, np.where(dr, 1, 2))).astype(np.int8)  # 3 = doble incomparecencia
    for m in det_ms:
        if m["home"] not in ix and m["away"] not in ix:
            continue
        hg, ag = forced.get(m["id"], (m.get("hg"), m.get("ag")))
        if hg is None:
            continue
        for t, f_, a_ in ((m["home"], hg, ag), (m["away"], ag, hg)):
            if t in ix:
                i = ix[t]
                pts[:, i] += W if f_ > a_ else D if f_ == a_ else L
                gf[:, i] += f_; ga[:, i] += a_
        if m["home"] in ix and m["away"] in ix:
            i, j = ix[m["home"]], ix[m["away"]]
            H2P[:, i, j] += W if hg > ag else D if hg == ag else L
            H2P[:, j, i] += W if ag > hg else D if hg == ag else L
            H2G[:, i, j] += hg - ag
            H2G[:, j, i] += ag - hg
        outcome[m["id"]] = np.full(S, 0 if hg > ag else 1 if hg == ag else 2, np.int8)

    # --- ordenación con desempates
    tie = pts[:, :, None] == pts[:, None, :]
    h2h_pts = (H2P * tie).sum(axis=2)
    h2h_gd = (H2G * tie).sum(axis=2)
    gd = gf - ga
    fp = np.array([(fair_play or {}).get(t, 0) for t in teams])
    comps = {"points": pts, "h2h_points": h2h_pts, "h2h_goal_diff": h2h_gd, "goal_diff": gd,
             "goals_for": gf, "fair_play": np.tile(-fp, (S, 1))}
    # np.lexsort: la última clave es la principal; se niega para ordenar de mayor a menor
    keys = [-rng.random((S, T))] + [-comps[c] for c in reversed(tiebreak)]
    order = np.lexsort(keys, axis=-1)
    pos = np.empty_like(order)
    pos[np.arange(S)[:, None], order] = np.arange(T)[None, :]

    out = {"teams": teams, "n_sims": S, "pos": pos, "pts": pts, "gd": gd, "gf": gf, "outcome": outcome, "seed": seed,
           "sim_match_ids": [m["id"] for m in sim_ms]}
    return out


def summarize(sim: dict, focus: str, top_n_podium: int = 3) -> dict:
    teams, pos, pts, gd = sim["teams"], sim["pos"], sim["pts"], sim["gd"]
    S, T = pos.shape
    ix = {t: i for i, t in enumerate(teams)}
    table = []
    for t in teams:
        i = ix[t]
        pdist = np.bincount(pos[:, i], minlength=T) / S
        q = np.percentile(pts[:, i], [5, 25, 50, 75, 95])
        table.append({
            "team": t, "pos_probs": [round(float(x), 5) for x in pdist],
            "exp_pos": float((pdist * np.arange(1, T + 1)).sum()),
            "pos_p5": int(np.percentile(pos[:, i], 5)) + 1, "pos_p95": int(np.percentile(pos[:, i], 95)) + 1,
            "exp_pts": float(pts[:, i].mean()), "pts_q": [float(x) for x in q],
            "exp_gd": float(gd[:, i].mean()),
            "p_title": float(pdist[0]), "p_podium": float(pdist[:top_n_podium].sum()),
            "p_top4": float(pdist[:4].sum()), "p_bottom3": float(pdist[-3:].sum()),
        })
    table.sort(key=lambda r: r["exp_pos"])
    f = ix[focus]
    fpos = pos[:, f]
    podium = fpos < top_n_podium
    title = fpos == 0
    # probabilidad de terminar por delante de cada equipo
    ahead = {t: float((fpos < pos[:, ix[t]]).mean()) for t in teams if t != focus}
    # curva de puntos -> probabilidad (objetivos de puntos)
    fp_ = pts[:, f]
    curve = []
    for x in range(int(fp_.min()), int(fp_.max()) + 1):
        sel = fp_ == x
        if sel.sum() >= 30:
            curve.append({"pts": x, "n": int(sel.sum()), "p_title": float(title[sel].mean()),
                          "p_podium": float(podium[sel].mean())})
    targets = {}
    for lab, keyp in (("podium", "p_podium"), ("title", "p_title")):
        for thr in (0.5, 0.8, 0.95):
            xs = [c["pts"] for c in curve if c[keyp] >= thr]
            targets[f"{lab}_{int(thr * 100)}"] = min(xs) if xs else None
    # impacto de cada partido pendiente en las opciones de podio / título
    impact = []
    for mid, oc in sim["outcome"].items():
        row = {"id": mid}
        for o, lab in ((0, "home"), (1, "draw"), (2, "away")):
            sel = oc == o
            row[f"n_{lab}"] = int(sel.sum())
            row[f"podium_if_{lab}"] = float(podium[sel].mean()) if sel.sum() >= 500 else None
            row[f"title_if_{lab}"] = float(title[sel].mean()) if sel.sum() >= 500 else None
        vals = [row[f"podium_if_{x}"] for x in ("home", "draw", "away") if row[f"podium_if_{x}"] is not None]
        row["swing_podium"] = (max(vals) - min(vals)) if len(vals) >= 2 else 0.0
        vals = [row[f"title_if_{x}"] for x in ("home", "draw", "away") if row[f"title_if_{x}"] is not None]
        row["swing_title"] = (max(vals) - min(vals)) if len(vals) >= 2 else 0.0
        impact.append(row)
    hist = np.bincount(fp_ - fp_.min())
    return {"table": table, "focus": focus, "ahead": ahead, "points_curve": curve, "targets": targets,
            "impact": impact, "focus_pts_hist": {"min": int(fp_.min()), "counts": hist.tolist()}}
