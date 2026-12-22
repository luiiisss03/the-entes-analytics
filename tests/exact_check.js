// Comprueba las cuentas exactas (site/js/exact.js) contra todos los desenlaces posibles de ligas pequeñas al azar.
const { race } = require('../site/js/exact.js'), { rng } = require('../site/js/simcore.js');
const r = rng(7), int = n => Math.floor(r() * n), T = ['US', 'A', 'B', 'C', 'D'];
let bad = 0, loose = 0, cases = 0, kinds = { segura: 0, propia: 0, ajena: 0 };
for (let k = 0; k < 1500; k++) {
  const base = Object.fromEntries(T.map(t => [t, int(10)])), spots = 1 + int(3), rem = [];
  for (let i = 0, n = 3 + int(5); i < n; i++) { const a = int(5), b = (a + 1 + int(4)) % 5; rem.push({ home: T[a], away: T[b], status: i === 0 && r() < 0.3 ? 'fixed' : 'scheduled', hg: 3, ag: 0 }); }
  const E = race(base, rem, 'US', spots), open = rem.filter(m => m.status !== 'fixed'), start = { ...base };
  rem.filter(m => m.status === 'fixed').forEach(m => { start[m.home] += 3; });
  let worst = -1, top = 0, best = false; // worst: el mayor total nuestro con el que aún se puede perder la plaza
  for (let c = 0; c < 3 ** open.length; c++) {
    const p = { ...start }; let x = c;
    for (const m of open) { const o = x % 3; x = (x - o) / 3; if (o === 0) p[m.home] += 3; else if (o === 1) { p[m.home]++; p[m.away]++; } else p[m.away] += 3; }
    const over = T.filter(t => t !== 'US' && p[t] >= p.US).length, above = T.filter(t => t !== 'US' && p[t] > p.US).length;
    top = Math.max(top, p.US); if (over >= spots) worst = Math.max(worst, p.US); if (above < spots) best = true;
  }
  cases++;
  if (E.max !== top) bad++;
  if (E.sure == null ? worst < top : worst >= E.sure) bad++; // lo que se da por seguro tiene que serlo siempre
  if (E.sure != null && E.sure > start.US && E.sure - worst > (E.sure === E.max ? 2 : 1)) loose++; // ni pedir puntos de más (con el máximo menos uno no se puede acabar)
  if (E.out && best) bad++;
  if (E.secured !== (worst < 0)) loose++;
  kinds[E.secured ? 'segura' : E.sure == null ? 'ajena' : 'propia']++;
}
process.stdout.write(JSON.stringify({ cases, bad, loose, kinds }));
