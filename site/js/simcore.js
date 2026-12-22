/* Motor Monte Carlo del simulador interactivo. Réplica del de Python (entes/simulate.py):
   parámetros muestreados de la posterior (β + L·z), goles Poisson-Gamma, corrección de empates,
   incomparecencias, resultados fijos y forzados, desempates con mini-liga de enfrentamiento directo. */
(function (root) {
  function rng(seed) { // mulberry32
    let a = seed >>> 0;
    return function () {
      a |= 0; a = (a + 0x6D2B79F5) | 0;
      let t = Math.imul(a ^ (a >>> 15), 1 | a);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  function normal(r) { let u = 0, v = 0; while (u === 0) u = r(); v = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v); }
  function gamma(r, k) { // Marsaglia-Tsang, escala 1/k (media 1)
    if (k < 1) { return gamma(r, k + 1) * Math.pow(r(), 1 / k); }
    const d = k - 1 / 3, c = 1 / Math.sqrt(9 * d);
    for (;;) {
      let x, v;
      do { x = normal(r); v = 1 + c * x; } while (v <= 0);
      v = v * v * v; const u = r();
      if (u < 1 - 0.0331 * x * x * x * x || Math.log(u) < 0.5 * x * x + d * (1 - v + Math.log(v))) return d * v / k;
    }
  }
  function poisson(r, lam) {
    if (lam > 30) return Math.max(0, Math.round(lam + Math.sqrt(lam) * normal(r)));
    const L = Math.exp(-lam); let k = 0, p = 1;
    do { k++; p *= r(); } while (p > L);
    return k - 1;
  }

  /* P: sim_params de model.json; hyper: {k, draw, home}; forced: {id: 0|1|2} (1/X/2)
     o {id: [hg, ag]}; devuelve resumen por equipo. */
  function run(P, hyper, forced, nSims, seed, focus, onProgress) {
    const r = rng(seed || 12345);
    const teams = P.teams, T = teams.length, ix = {}; teams.forEach((t, i) => ix[t] = i);
    const [W, D, Lp] = P.points;
    const DED = P.forfeit_deduction == null ? 3 : P.forfeit_deduction; // descuento por incomparecencia
    const nb = P.beta.length;
    const fp = teams.map(t => -(P.fair_play[t] || 0));
    // H2H base
    const h2pB = new Int16Array(T * T), h2gB = new Int16Array(T * T);
    for (const m of P.played) {
      if (!(m.home in ix) || !(m.away in ix) || m.hg == null) continue;
      const i = ix[m.home], j = ix[m.away];
      h2pB[i * T + j] += m.hg > m.ag ? W : m.hg === m.ag ? D : Lp;
      h2pB[j * T + i] += m.ag > m.hg ? W : m.hg === m.ag ? D : Lp;
      h2gB[i * T + j] += m.hg - m.ag; h2gB[j * T + i] += m.ag - m.hg;
    }
    const rem = P.remaining.filter(m => (m.home in ix) || (m.away in ix));
    const posCount = teams.map(() => new Float64Array(T));
    const ptsSum = new Float64Array(T), ptsSq = new Float64Array(T);
    const ahead = new Float64Array(T);
    const focusPts = {};
    const fi = ix[focus];
    const z = new Float64Array(nb), b = new Float64Array(nb);
    const pts = new Int32Array(T), gf = new Int32Array(T), ga = new Int32Array(T);
    const h2p = new Int16Array(T * T), h2g = new Int16Array(T * T);
    const order = teams.map((_, i) => i);
    for (let s = 0; s < nSims; s++) {
      for (let i = 0; i < nb; i++) z[i] = normal(r);
      for (let i = 0; i < nb; i++) { let v = P.beta[i]; const row = P.chol[i]; for (let j = 0; j < row.length; j++) v += row[j] * z[j]; b[i] = v; }
      for (let i = 0; i < T; i++) { const t = teams[i]; pts[i] = P.base[t].points; gf[i] = P.base[t].gf; ga[i] = P.base[t].ga; }
      h2p.set(h2pB); h2g.set(h2gB);
      for (const m of rem) {
        let hg, ag, fH = false, fA = false;
        const f = forced[m.id];
        if (Array.isArray(f)) { hg = f[0]; ag = f[1]; }
        else if (m.status === 'fixed') { hg = m.hg; ag = m.ag; }
        else {
          const ih = ix[m.home], ia = ix[m.away];
          const lh = Math.exp(b[0] + (hyper.home ? b[1] : 0) + b[2 + ih] - b[2 + T + ia]);
          const la = Math.exp(b[0] + b[2 + ia] - b[2 + T + ih]);
          const pfh = P.forfeit[m.home] || 0, pfa = P.forfeit[m.away] || 0;
          const want = (typeof f === 'number') ? f : -1;
          if (want < 0) { fH = r() < pfh; fA = r() < pfa; } // independientes (igual que simulate.py)
          let tries = 0;
          for (;;) {
            if (fH && fA) { hg = 0; ag = 0; break; }
            if (fH) { hg = 0; ag = 3; break; }
            if (fA) { hg = 3; ag = 0; break; }
            const gh = hyper.k > 0 ? lh * gamma(r, hyper.k) : lh;
            const gaa = hyper.k > 0 ? la * gamma(r, hyper.k) : la;
            hg = poisson(r, gh); ag = poisson(r, gaa);
            if (hg === ag && r() > hyper.draw && tries < 12 && want !== 1) { tries++; continue; }
            const o = hg > ag ? 0 : hg === ag ? 1 : 2;
            if (want >= 0 && o !== want) {
              if (++tries > 40) { [hg, ag] = want === 0 ? [2, 1] : want === 1 ? [1, 1] : [1, 2]; break; }
              continue;
            }
            break;
          }
        }
        const hi = ix[m.home], ai = ix[m.away];
        const dbl = fH && fA; // doble incomparecencia: nadie puntúa, ambos con descuento
        if (hi !== undefined) { pts[hi] += (dbl ? 0 : hg > ag ? W : hg === ag ? D : Lp) - (fH ? DED : 0); gf[hi] += hg; ga[hi] += ag; }
        if (ai !== undefined) { pts[ai] += (dbl ? 0 : ag > hg ? W : hg === ag ? D : Lp) - (fA ? DED : 0); gf[ai] += ag; ga[ai] += hg; }
        if (hi !== undefined && ai !== undefined && !dbl) {
          h2p[hi * T + ai] += hg > ag ? W : hg === ag ? D : Lp; h2p[ai * T + hi] += ag > hg ? W : hg === ag ? D : Lp;
          h2g[hi * T + ai] += hg - ag; h2g[ai * T + hi] += ag - hg;
        }
      }
      // claves de desempate
      const keys = [];
      for (let i = 0; i < T; i++) {
        let hp = 0, hd = 0;
        for (let j = 0; j < T; j++) if (pts[j] === pts[i]) { hp += h2p[i * T + j]; hd += h2g[i * T + j]; }
        const vals = { points: pts[i], h2h_points: hp, h2h_goal_diff: hd, goal_diff: gf[i] - ga[i], goals_for: gf[i], fair_play: fp[i] };
        keys.push(P.tiebreak.map(c => vals[c]).concat([r()]));
      }
      order.sort((x, y) => { const a = keys[x], c = keys[y]; for (let k = 0; k < a.length; k++) if (a[k] !== c[k]) return c[k] - a[k]; return 0; });
      for (let p = 0; p < T; p++) posCount[order[p]][p]++;
      const fpos = order.indexOf(fi);
      for (let i = 0; i < T; i++) { ptsSum[i] += pts[i]; ptsSq[i] += pts[i] * pts[i]; if (fpos < order.indexOf(i)) ahead[i]++; }
      focusPts[pts[fi]] = (focusPts[pts[fi]] || 0) + 1;
      if (onProgress && s % 2000 === 1999) onProgress((s + 1) / nSims);
    }
    const table = teams.map((t, i) => {
      const pp = Array.from(posCount[i], c => c / nSims);
      const mean = ptsSum[i] / nSims;
      return {
        team: t, pos_probs: pp, exp_pos: pp.reduce((a, p, k) => a + p * (k + 1), 0),
        exp_pts: mean, pts_sd: Math.sqrt(Math.max(0, ptsSq[i] / nSims - mean * mean)),
        p_title: pp[0], p_podium: pp[0] + pp[1] + pp[2], p_ahead: i === fi ? null : ahead[i] / nSims,
      };
    }).sort((a, b) => a.exp_pos - b.exp_pos);
    return { table, n: nSims, focusPts };
  }
  const api = { run, rng, poisson, gamma };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.SimCore = api;
})(typeof self !== 'undefined' ? self : this);
