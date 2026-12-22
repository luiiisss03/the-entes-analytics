"""Modelos de partido.

1) Poisson bivariante independiente (Maher / Dixon-Coles sin corrección de bajos marcadores):
      log λ_local     = μ + h·[ventaja local] + ataque_local − defensa_visitante
      log λ_visitante = μ + ataque_visitante − defensa_local
   Estimación por máxima verosimilitud penalizada (equivalente a un MAP bayesiano):
   - prior normal sobre ataque/defensa centrado en la temporada anterior × 'carry'
     (contracción hacia la media: controla la incertidumbre de muestras pequeñas)
   - pesos exp(−ξ·días) para dar más peso al rendimiento reciente
   - la inversa del Hessiano da la covarianza de los parámetros: se muestrea en cada simulación
   - sobredispersión opcional (Poisson-Gamma, parámetro k) para goleadas propias del F7 amateur
   - ventaja local solo si mejora la validación (contraste de razón de verosimilitudes)
2) Elo con multiplicador por diferencia de goles + logit ordenado para el empate (contraste).
3) Base ingenua: frecuencias históricas de 1/X/2.

Solo se usan partidos con estado 'played' (resultados deportivos). Los administrativos no
informan de la fuerza real de los equipos.
"""
from __future__ import annotations

import datetime as dt
import math
import zlib
from dataclasses import dataclass, field

import numpy as np

MAXG = 25  # marcador máximo considerado en las rejillas de probabilidad
MODEL_VERSION = "2.0.0"  # cambia al modificar la metodología (queda registrado en cada predicción)


@dataclass
class Hyper:
    xi: float = 0.004          # decaimiento temporal por día
    sigma: float = 0.45        # desviación típica del prior de ataque/defensa
    carry: float = 0.6         # fracción de la fuerza de la temporada anterior que se arrastra
    home: bool = False         # estimar ventaja local
    k: float = 0.0             # sobredispersión (0 = Poisson puro)
    draw: float = 1.0          # factor sobre la diagonal (empates); <1 corrige el exceso de empates

    def as_dict(self):
        return dict(xi=self.xi, sigma=self.sigma, carry=self.carry, home=self.home, k=self.k, draw=self.draw)


@dataclass
class Fit:
    teams: list[str]
    beta: np.ndarray               # [mu, h, att(T), def(T)]
    cov: np.ndarray
    hyper: Hyper
    n_matches: int
    loglik: float = 0.0
    idx: dict = field(default_factory=dict)

    def __post_init__(self):
        self.idx = {t: i for i, t in enumerate(self.teams)}

    @property
    def T(self):
        return len(self.teams)

    def att(self, t):
        return self.beta[2 + self.idx[t]] if t in self.idx else 0.0

    def dfn(self, t):
        return self.beta[2 + self.T + self.idx[t]] if t in self.idx else 0.0

    def rates(self, home: str, away: str, beta=None):
        b = self.beta if beta is None else beta
        T = self.T
        ih, ia = self.idx.get(home), self.idx.get(away)
        ah = b[2 + ih] if ih is not None else 0.0
        dh = b[2 + T + ih] if ih is not None else 0.0
        aa = b[2 + ia] if ia is not None else 0.0
        da = b[2 + T + ia] if ia is not None else 0.0
        lh = math.exp(b[0] + (b[1] if self.hyper.home else 0.0) + ah - da)
        la = math.exp(b[0] + aa - dh)
        return lh, la

    def ratings(self) -> dict:
        """Fuerza ofensiva/defensiva en goles esperados frente a un rival medio."""
        base = math.exp(self.beta[0])
        sd = np.sqrt(np.clip(np.diag(self.cov), 0, None))
        out = {}
        for t in self.teams:
            i = self.idx[t]
            out[t] = {"att": float(self.beta[2 + i]), "def": float(self.beta[2 + self.T + i]),
                      "att_sd": float(sd[2 + i]), "def_sd": float(sd[2 + self.T + i]),
                      "gf_exp": base * math.exp(self.beta[2 + i]),
                      "ga_exp": base * math.exp(-self.beta[2 + self.T + i])}
        return out


def _days(d: str, ref: dt.date) -> float:
    try:
        return (ref - dt.date.fromisoformat(d)).days
    except Exception:  # noqa: BLE001
        return 0.0


def fit_arrays(ih, ia, hg, ag, w, T: int, hyper: Hyper, m0_att=None, m0_def=None, iters: int = 40):
    """Ajuste penalizado (Newton-Raphson) sobre arrays de partidos."""
    P = 2 + 2 * T
    n = len(ih)
    m0 = np.zeros(P)
    m0[0] = math.log(3.0)
    if m0_att is not None:
        m0[2:2 + T] = hyper.carry * np.asarray(m0_att)
        m0[2 + T:] = hyper.carry * np.asarray(m0_def)
    prec = np.full(P, 1.0 / hyper.sigma ** 2)
    prec[0] = 1e-4
    prec[1] = 1.0 / 0.15 ** 2 if hyper.home else 1e6
    beta = m0.copy()
    if n == 0:
        return beta, np.diag(1 / prec), 0.0
    # filas: goles del local y goles del visitante
    r = np.arange(n)
    X = np.zeros((2 * n, P))
    X[:, 0] = 1
    if hyper.home:
        X[r, 1] = 1
    X[r, 2 + ih] = 1
    X[r, 2 + T + ia] = -1
    X[n + r, 2 + ia] = 1
    X[n + r, 2 + T + ih] = -1
    y = np.concatenate([hg, ag]).astype(float)
    ww = np.concatenate([w, w])
    beta[0] = math.log(max(0.5, float(np.sum(ww * y) / np.sum(ww))))
    for _ in range(iters):
        eta = X @ beta
        mu = np.exp(np.clip(eta, -10, 5))
        grad = X.T @ (ww * (y - mu)) - prec * (beta - m0)
        H = (X * (ww * mu)[:, None]).T @ X + np.diag(prec)
        step = np.linalg.solve(H, grad)
        beta = beta + step
        if np.max(np.abs(step)) < 1e-6:
            break
    eta = X @ beta
    mu = np.exp(eta)
    H = (X * (ww * mu)[:, None]).T @ X + np.diag(prec)
    ll = float(np.sum(ww * (y * eta - mu)))
    return beta, np.linalg.inv(H), ll


def fit_poisson(matches: list[dict], teams: list[str], hyper: Hyper, ref_date: dt.date,
                prior: dict | None = None) -> Fit:
    """matches: dicts con home, away, hg, ag, date (solo resultados deportivos).
    prior: {equipo: (ataque, defensa)} de la temporada anterior."""
    idx = {t: i for i, t in enumerate(teams)}
    ms = [m for m in matches if m["home"] in idx and m["away"] in idx]
    ih = np.array([idx[m["home"]] for m in ms], int)
    ia = np.array([idx[m["away"]] for m in ms], int)
    hg = np.array([m["hg"] for m in ms], float)
    ag = np.array([m["ag"] for m in ms], float)
    w = np.array([math.exp(-hyper.xi * max(0.0, _days(m["date"], ref_date))) for m in ms])
    T = len(teams)
    pa = pd_ = None
    if prior:
        pa = [prior.get(t, (0.0, 0.0))[0] for t in teams]
        pd_ = [prior.get(t, (0.0, 0.0))[1] for t in teams]
    beta, cov, ll = fit_arrays(ih, ia, hg, ag, w, T, hyper, pa, pd_)
    return Fit(teams=list(teams), beta=beta, cov=cov, hyper=hyper, n_matches=len(ms), loglik=ll)


# ------------------------------------------------------------------ probabilidades de marcador

_G = np.arange(MAXG + 1)
_LGF = np.array([math.lgamma(g + 1) for g in _G])
_LGK: dict = {}


def _pmf(lam: float, k: float) -> np.ndarray:
    g = _G
    lam = max(lam, 1e-6)
    if k and k > 0:
        # binomial negativa: media lam, varianza lam + lam²/k
        if k not in _LGK:
            _LGK[k] = np.array([math.lgamma(x + k) for x in g]) - math.lgamma(k)
        p = k / (k + lam)
        logp = _LGK[k] - _LGF + k * math.log(p) + g * math.log(1 - p)
    else:
        logp = g * math.log(lam) - lam - _LGF
    pm = np.exp(logp)
    return pm / pm.sum()


def score_grid(lh: float, la: float, k: float = 0.0, draw: float = 1.0) -> np.ndarray:
    g = np.outer(_pmf(lh, k), _pmf(la, k))
    if draw != 1.0:
        g[np.diag_indices_from(g)] *= draw
        g /= g.sum()
    return g


def outcome_probs(grid: np.ndarray) -> tuple[float, float, float]:
    return float(np.tril(grid, -1).sum()), float(np.trace(grid)), float(np.triu(grid, 1).sum())


def match_forecast(fit: Fit, home: str, away: str, forfeit: dict | None = None, n_scores: int = 5) -> dict:
    """Probabilidades 1X2 (integrando la incertidumbre de parámetros), marcadores probables y goles
    proyectados por el modelo (expectativa de goles a partir de resultados; NO es un xG de tiros).

    Incomparecencias: cada equipo puede no presentarse con su probabilidad estimada, de forma
    independiente. Si solo falta uno pierde 0-3 (y la Federación le descuenta 3 puntos, ver
    simulate.py). Si faltan los dos, ninguno puntúa: se informa aparte como 'p_double_forfeit'.
    p_home + p_draw + p_away + p_double_forfeit = 1."""
    seed = zlib.crc32(f"{home}|{away}".encode("utf-8"))  # estable entre ejecuciones (hash() no lo es)
    rng = np.random.default_rng(seed)
    draws = rng.multivariate_normal(fit.beta, fit.cov, size=200, method="cholesky")
    grid = np.zeros((MAXG + 1, MAXG + 1))
    for b in draws:
        lh, la = fit.rates(home, away, b)
        grid += score_grid(lh, la, fit.hyper.k, fit.hyper.draw)
    grid /= len(draws)
    lh, la = fit.rates(home, away)
    pf_h = (forfeit or {}).get(home, 0.0)
    pf_a = (forfeit or {}).get(away, 0.0)
    p_play = (1 - pf_h) * (1 - pf_a)
    w, d, l = outcome_probs(grid)
    w2 = p_play * w + pf_a * (1 - pf_h)
    l2 = p_play * l + pf_h * (1 - pf_a)
    d2 = p_play * d
    flat = [(grid[i, j], i, j) for i in range(12) for j in range(12)]
    flat.sort(reverse=True)
    return {
        "p_home": w2, "p_draw": d2, "p_away": l2,
        "xg_home": lh, "xg_away": la,
        "scores": [{"h": i, "a": j, "p": float(p * p_play)} for p, i, j in flat[:n_scores]],
        "p_forfeit": 1 - p_play, "p_double_forfeit": pf_h * pf_a,
        "grid": grid,
    }


# ------------------------------------------------------------------ Elo

@dataclass
class EloParams:
    k: float = 30.0
    home: float = 0.0
    carry: float = 0.7
    draw_theta: float = 0.18   # umbral del logit ordenado


def elo_expect(ra, rb, home=0.0):
    return 1.0 / (1.0 + 10 ** ((rb - ra - home) / 400))


def elo_probs(ra, rb, p: EloParams):
    """Logit ordenado sobre la diferencia de Elo."""
    x = (ra + p.home - rb) / 400 * math.log(10)
    pw = 1 / (1 + math.exp(-(x - p.draw_theta)))
    pl = 1 / (1 + math.exp(x + p.draw_theta))
    return pw, max(0.0, 1 - pw - pl), pl


def elo_update(r: dict, m: dict, p: EloParams):
    ra, rb = r.get(m["home"], 1500.0), r.get(m["away"], 1500.0)
    e = elo_expect(ra, rb, p.home)
    s = 1.0 if m["hg"] > m["ag"] else 0.5 if m["hg"] == m["ag"] else 0.0
    gd = abs(m["hg"] - m["ag"])
    mult = math.log(gd + 1) + 1 if gd else 1.0
    delta = p.k * mult * (s - e)
    r[m["home"]] = ra + delta
    r[m["away"]] = rb - delta


# ------------------------------------------------------------------ métricas

def rps(p: tuple, outcome: int) -> float:
    """Ranked Probability Score para (1, X, 2); outcome 0=local,1=empate,2=visitante. Menor es mejor."""
    o = [0, 0, 0]
    o[outcome] = 1
    c1 = p[0] - o[0]
    c2 = p[0] + p[1] - o[0] - o[1]
    return 0.5 * (c1 * c1 + c2 * c2)


def logloss(p: tuple, outcome: int) -> float:
    return -math.log(max(1e-6, p[outcome]))


def outcome_of(m) -> int:
    return 0 if m["hg"] > m["ag"] else 1 if m["hg"] == m["ag"] else 2
