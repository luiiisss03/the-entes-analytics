/* Cuentas exactas: qué queda asegurado con los puntos en juego, sin predicciones.
   Un puesto está asegurado con P puntos si no existe ningún desenlace en el que tantos rivales como plazas acaben
   con P o más. Los empates a puntos se cuentan en contra: así no depende del orden de los desempates. */
(function (root) {
  const DUEL = [[0, 0], [1, 2], [3, 3]]; // lo que suma el rival y lo que nos dejamos: ganamos, empatamos, perdemos

  /* Todo lo que podemos dejarnos en k partidos contra un rival de manera que él sume d o más. */
  function concede(k, d) {
    if (k === 0) return d <= 0 ? [0] : [];
    return [...new Set(DUEL.flatMap(([g, c]) => concede(k - 1, d - g).map(x => x + c)))];
  }
  /* ¿Se pueden dejar justo v puntos en k partidos? Cada empate cuesta 2 y cada derrota 3. */
  const drops = (v, k) => { for (let l = 0; 3 * l <= v; l++) if ((v - 3 * l) % 2 === 0 && l + (v - 3 * l) / 2 <= k) return true; return false; };
  const subsets = (xs, k) => k === 0 ? [[]] : xs.flatMap((x, i) => subsets(xs.slice(i + 1), k - 1).map(s => [x, ...s]));

  /* base: puntos de cada equipo; rem: partidos que quedan ({home, away, status, hg, ag}); spots: plazas. */
  function race(base, rem, us, spots) {
    const pts = { ...base }, open = [];
    for (const m of rem) {
      if (m.status !== 'fixed') { open.push(m); continue; }
      const h = m.hg > m.ag ? 3 : m.hg === m.ag ? 1 : 0, a = m.hg < m.ag ? 3 : m.hg === m.ag ? 1 : 0;
      if (m.home in pts) pts[m.home] += h;
      if (m.away in pts) pts[m.away] += a;
    }
    const has = (m, t) => m.home === t || m.away === t, n = (t, f = () => true) => open.filter(m => has(m, t) && f(m)).length;
    const mine = n(us), max = pts[us] + 3 * mine, teams = Object.keys(pts).filter(t => t !== us);
    const vsUs = Object.fromEntries(teams.map(t => [t, n(t, m => has(m, us))]));

    /* ¿Pueden acabar todos los de s con `goal` puntos o más si nosotros acabamos con `goal`? */
    function together(s, goal) {
      const inner = open.filter(m => s.includes(m.home) && s.includes(m.away));
      const cap = s.map(t => pts[t] + 3 * (n(t) - vsUs[t] - inner.filter(m => has(m, t)).length));
      const free = mine - s.reduce((a, t) => a + vsUs[t], 0);
      const walk = (i, got) => {
        if (i === inner.length) return s.reduce((cs, t, j) => { const o = concede(vsUs[t], goal - cap[j] - got[j]); return cs.flatMap(c => o.map(x => c + x)); }, [0]).some(c => c <= max - goal && drops(max - goal - c, free));
        const h = s.indexOf(inner[i].home), a = s.indexOf(inner[i].away);
        return [[3, 0], [1, 1], [0, 3]].some(([x, y]) => { const g = got.slice(); g[h] += x; g[a] += y; return walk(i + 1, g); });
      };
      return walk(0, s.map(() => 0));
    }
    const safe = goal => !subsets(teams.filter(t => pts[t] + 3 * n(t) >= goal), spots).some(s => together(s, goal));

    let sure = null; // el menor total que asegura el puesto; null si ni ganándolo todo
    for (let g = max; g >= pts[us]; g--) { if (!drops(max - g, mine)) continue; if (!safe(g)) break; sure = g; } // solo totales que se pueden sumar
    const over = teams.filter(t => pts[t] > max).length;
    return { now: pts[us], max, sure, secured: sure != null && sure <= pts[us], out: over >= spots,
      above: teams.filter(t => pts[t] + 3 * (n(t) - vsUs[t]) > max) }; // quienes nos superarían aunque lo ganáramos todo
  }
  const api = { race, concede };
  if (typeof module !== 'undefined' && module.exports) module.exports = api; else root.Exact = api;
})(typeof self !== 'undefined' ? self : this);
