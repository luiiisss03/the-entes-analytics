// Pinta todas las pantallas de la web con los datos de site/data (sin navegador) y busca restos de
// datos rotos. Con --hostil sustituye nombres por HTML para comprobar que todo sale escapado.
const fs = require('fs'), path = require('path'), vm = require('vm');
const SITE = path.join(__dirname, '..', 'site'), hostile = process.argv.includes('--hostil');
const read = f => JSON.parse(fs.readFileSync(path.join(SITE, 'data', f + '.json'), 'utf8'));
const files = { league: 'league', model: 'model', predictions: 'predictions', analysis: 'analysis', history: 'history', status: 'status', players: 'players', reports: 'reports' };
const data = Object.fromEntries(Object.keys(files).map(f => [f, read(f)]));
const BAD = '<img src=x onerror=alert(1)>"\'';
if (hostile) {
  data.league.teams.forEach(t => { t.short = BAD + t.short; });
  data.league.matches.forEach(m => { m.venue = BAD; if (m.admin_reason) m.admin_reason = BAD; });
  data.league.club_sanctions.forEach(s => { s.type = BAD; });
  data.players.players.forEach(p => { p.name = BAD + ',' + BAD; });
  data.players.sanctions.forEach(s => { s.name = BAD; s.text = BAD; });
}
const win = { innerWidth: 375, addEventListener() {}, Exact: require('../site/js/exact.js') };
const ctx = vm.createContext({ window: win, console, setTimeout, clearTimeout, Date, Math, URL, localStorage: { getItem: () => null, setItem() {} },
  document: { querySelector: () => null, querySelectorAll: () => [], addEventListener() {} }, location: { hash: '', href: 'http://x/' }, navigator: {},
  fetch: async u => ({ ok: true, json: async () => data[/data\/(\w+)\.json/.exec(u)[1]] }) });
const run = f => vm.runInContext(fs.readFileSync(path.join(SITE, 'js', f), 'utf8'), ctx, { filename: f });
['charts.js', 'core.js', 'poster.js', ...fs.readdirSync(path.join(SITE, 'js/views')).map(f => 'views/' + f)].forEach(run);
(async () => {
  const TE = win.TE, errors = []; let n = 0;
  await TE.load();
  const see = (name, html) => {
    n++;
    const text = html.replace(/<[^>]*>/g, ' ');
    for (const w of ['undefined', 'NaN', '[object', 'null', 'Infinity']) if (text.includes(w) || html.includes(`${w}%`)) errors.push(`${name}: aparece «${w}»`);
    if (/<img src=x/i.test(html)) errors.push(`${name}: HTML sin escapar`);
    if ((html.match(/<h1/g) || []).length !== 1) errors.push(`${name}: debe tener un h1`);
    const open = (html.match(/<(section|div|ul|ol|table|details|dl|a|button|span)\b/g) || []).length, close = (html.match(/<\/(section|div|ul|ol|table|details|dl|a|button|span)>/g) || []).length;
    if (open !== close) errors.push(`${name}: etiquetas sin cerrar (${open}/${close})`);
  };
  const D0 = TE.D, V = TE.views, tryIt = (name, f) => { try { see(name, f()); } catch (e) { errors.push(`${name}: ${e.message}`); } };
  tryIt('inicio', () => V.home()); tryIt('jugador inexistente', () => V.players('0')); tryIt('equipo inexistente', () => V.team('x'));
  for (const s of ['', 'jugados']) tryIt('partidos ' + s, () => V.fixtures(s));
  for (const g of ['campeones', 'top-3', 'top-5']) for (const s of ['', 'objetivo', 'claves', 'liga']) tryIt(`predicción ${s} ${g}`, () => V.forecast(s, g));
  tryIt('simulador', () => V.forecast('simulador'));
  for (const t of TE.teams()) for (const s of ['', 'plantilla', 'partidos', 'goles']) tryIt(`equipo ${t} ${s}`, () => V.team(TE.slug(t), s));
  for (const m of D0.league.matches) tryIt(`partido ${m.id}`, () => V.match(m.id));
  tryIt('partido inexistente', () => V.match('x'));
  for (const [k, xs] of [['equipos', TE.teamItems(TE.FOCUS)], ['toda la liga', TE.teamItems('', null, 'Toda la liga')]]) tryIt('selector ' + k, () => '<h1></h1>' + xs.map(x => x.html).join(''));
  for (const m of D0.league.matches) if (TE.report(m.id) && TE.report(m.id).goals.length) { const x = TE.matchText(m); if (/undefined|NaN|null/.test(x)) errors.push('texto para compartir de ' + m.id); }
  for (const s of ['', 'goleadores', 'jornadas', 'sanciones']) tryIt('liga ' + s, () => V.league(s));
  for (const k of ['gpm', 'run', 'apps', 'cards', 'goals']) { TE.scorers.sort(k); tryIt('goleadores por ' + k, () => V.league('goleadores')); }
  for (const p of TE.players()) tryIt(`jugador ${p.id}`, () => V.players(String(p.id)));
  if (new Set(TE.teams().map(TE.slug)).size !== TE.teams().length) errors.push('dos equipos comparten dirección');
  const ics = TE.icsText(), ev = (ics.match(/BEGIN:VEVENT/g) || []).length;
  if (ev !== TE.ours().filter(m => m.date).length || !ics.endsWith('END:VCALENDAR\r\n')) errors.push('calendario ICS incorrecto');
  // coherencia de las cifras: lo que son partes de un todo suma 100 y es igual en todas las pantallas
  const num = s => /</.test(s) ? 0 : />/.test(s) ? 100 : +s.match(/\d+/)[0], add = a => a.reduce((x, y) => x + y, 0);
  for (const m of D0.league.matches) if (m.fc) {
    const t = TE.pcts(m.fc.p); if (add(t.map(num)) !== 100) errors.push(`${m.id}: los porcentajes suman ${add(t.map(num))}`);
    for (const [x, y] of [[m.home, t], [m.away, t.slice().reverse()]]) if (TE.side(m, x).txt.join() !== y.join()) errors.push(m.id + ': cifras distintas según la pantalla');
  }
  for (const r of D0.pred.table) { const w = TE.wholePos(r), k = g => Math.round(TE.goalP(r, g) * 100); if (add(w) !== 100 || w[0] !== k('title') || add(w.slice(0, 3)) !== k('podium') || add(w.slice(0, 5)) !== k('top5')) errors.push(`${r.team}: los puestos no cuadran con campeón, top 3 y top 5`); }
  // cada objetivo incluye al anterior y las plazas se reparten entre todos
  for (const [g, G] of Object.entries(TE.GOALS)) if (Math.abs(add(D0.pred.table.map(r => TE.goalP(r, g))) - G.n) > 0.01) errors.push(`${G.name}: las opciones de todos no suman ${G.n} plazas`);
  for (const r of D0.pred.table) if (!(TE.goalP(r, 'title') <= TE.goalP(r, 'podium') + 1e-9 && TE.goalP(r, 'podium') <= TE.goalP(r, 'top5') + 1e-4)) errors.push(`${r.team}: un objetivo más difícil sale más probable`);
  // con los datos de antes (sin top 5 calculado) se avisa, no se inventa ni se rompe
  { const t = D0.analysis.race.targets, old = { ...t }, im = D0.pred.impact; for (const k of Object.keys(t)) if (k.startsWith('top5')) delete t[k]; D0.pred.impact = im.map(x => Object.fromEntries(Object.entries(x).filter(([k]) => !k.startsWith('top5'))));
    for (const s of ['', 'objetivo', 'claves']) tryIt('predicción con datos antiguos ' + s, () => { const h = V.forecast(s, 'top-5'); if (s && !h.includes('próxima actualización')) errors.push(`predicción ${s}: con datos antiguos no avisa`); return h; });
    Object.assign(t, old); D0.pred.impact = im; }
  if (TE.pcts([0.998, 0.001, 0.001]).join() !== '>99\u00a0%,<1\u00a0%,<1\u00a0%' || TE.prob(0) !== '<1\u00a0%' || TE.prob(1) !== '>99\u00a0%') errors.push('un caso poco probable se presenta como imposible o seguro');
  // solo se recomienda animar a algo que puede pasar y que nos mejora
  for (const x of TE.wishes(D0.league.matches, 999)) if (x.odds < 0.25 || !(x.then > x.now) || TE.pct(x.then) === TE.pct(x.now) || !x.txt) errors.push(`${x.m.id}: recomendación sin sentido (${x.txt}, ${x.odds})`);
  // el simulador sin nada fijado da exactamente la predicción publicada, aunque su sorteo salga algo distinto
  const raw = { table: D0.pred.table.map(r => { const p = r.pos_probs.map((v, i) => v * (1 + (i % 2 ? 0.05 : -0.05))); return { team: r.team, pos_probs: p, exp_pts: r.exp_pts + 0.4 }; }) };
  for (const x of TE.align(raw, raw).table) { const o = TE.pred(x.team); if (Math.abs(TE.goalP(x) - TE.goalP(o)) > 1e-4 || Math.abs(x.exp_pts - o.exp_pts) > 1e-9) errors.push(`${x.team}: el simulador no parte de la predicción publicada`); }
  // asistencia: los cuadros salen de las actas y cuadran con los partidos de cada jugador
  for (const t of TE.teams()) {
    const sh = TE.sheets(t);
    for (const p of TE.players(t)) {
      if (sh.length !== p.team_matches || sh.filter(s => s.who.has(p.id)).length !== p.apps) errors.push(`${t}, jugador ${p.id}: la asistencia no cuadra`);
      const [a, b] = TE.withWithout(p); if (a.n + b.n !== sh.filter(s => s.m.status === 'played').length || a.g + a.e + a.p !== a.n || b.g + b.e + b.p !== b.n) errors.push(`${t}, jugador ${p.id}: partidos con y sin él mal contados`);
    }
  }
  // el plan reparte justo los puntos que faltan, sin pedir más de los que se juegan
  for (const g of Object.keys(TE.GOALS)) { const plan = TE.plan(g); if (plan && (add(plan.parts.map(x => x.pts)) !== plan.need || plan.parts.some(x => x.pts > x.max || x.pts < 0))) errors.push(`el plan de ${g} no suma los puntos que faltan`); }
  if (TE.shareOut(14, [1, 5, 1], [6, 6, 6]).join() !== '4,6,4') errors.push('el reparto no respeta los topes');
  // un escenario compartido llega igual que se envió, y lo ya jugado se descarta
  const sc = Object.fromEntries(D0.league.matches.filter(m => m.status === 'scheduled' && m.fc).slice(0, 40).map((m, i) => [m.id, i % 3])), back = TE.unpackSim(decodeURIComponent(encodeURIComponent(TE.packSim(sc))));
  if (JSON.stringify(back.forced) !== JSON.stringify(sc) || back.lost || TE.unpackSim('01-NADA1~basura').lost !== 2) errors.push('el enlace del simulador no conserva el escenario');
  // la portada cambia con el día
  const day = (d, want) => { TE.now = () => new Date(d); const h = V.home(); see('portada ' + d, h); if (TE.phase() !== want) errors.push(`portada del ${d}: ${TE.phase()} en vez de ${want}`); TE.now = () => new Date(); return h; };
  const lastM = TE.lastOurs(), nextM = D0.analysis.next_match && TE.match(D0.analysis.next_match.match.id), noon = (d, n) => { const x = new Date(d + 'T12:00:00'); x.setDate(x.getDate() + n); return x.toString(); };
  if (lastM) { const h = day(noon(lastM.date, 1), 'after'); if (!h.includes('Último partido') || h.indexOf('Último partido') > h.indexOf('Ver previa')) errors.push('tras jugar, primero va el resultado'); }
  // con dos partidos nuestros en pocos días las fases se pisan: no hay nada que comprobar
  if (nextM && nextM.date && lastM && (new Date(nextM.date) - new Date(lastM.date)) / 864e5 > 5) { day(noon(nextM.date, 0), 'matchday'); day(noon(nextM.date, -3), 'week'); }
  // la última jornada de la evolución es la predicción que se lee en las demás pantallas
  const ks = TE.oddsRounds(); for (const g of Object.keys(TE.GOALS)) if (ks.length && TE.oddsAt(ks[ks.length - 1], g) !== TE.goalP(TE.pred(TE.FOCUS), g)) errors.push(`evolución de ${g}: no acaba en la predicción publicada`);
  // con los datos de antes (sin comparación por jornada ni calendario publicado) y con los nuevos
  { const us = TE.slug(TE.FOCUS), keep = [D0.analysis.pace, D0.league.meta.calendar, D0.status.changes], fin = D0.analysis.finishes[TE.FOCUS][0], m = nextM;
    delete D0.analysis.pace; if (V.team(us, '').includes('Jornada undefined')) errors.push('otras temporadas: sin el dato no debe salir la columna');
    D0.analysis.pace = { round: 10, teams: { [TE.FOCUS]: [{ season: fin.season, points: 16, played: 10 }] } }; tryIt('otras temporadas a la misma jornada', () => { const h = V.team(us, ''); if (!h.includes('Jornada 10</th>') || !h.includes('<b>16</b>')) errors.push('otras temporadas: falta la columna de la misma jornada'); return h; });
    if (m) { const say = `J${m.round} ${TE.short(m.home)}–${TE.short(m.away)}: …`; for (const [at, want] of [[new Date(), true], [new Date(Date.now() - 9 * 864e5), false]]) { D0.status.changes = [{ at: at.toISOString(), kind: 'horario', msg: say }]; tryIt('aviso de cambio de horario', () => { const h = V.home(); if (!hostile && h.includes('Ojo, cambio de horario') !== want) errors.push('el aviso de cambio de horario no sale cuando toca'); return h; }); } }
    [D0.analysis.pace, D0.league.meta.calendar, D0.status.changes] = keep; }
  // aciertos del modelo
  const rec = TE.record(); if (rec.hit > rec.n || rec.n > D0.league.matches.filter(m => m.hg != null).length) errors.push('aciertos del modelo mal contados');
  // la copia para usar sin conexión incluye todo lo que carga la página, con la misma versión
  const page = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8'), sw = fs.readFileSync(path.join(SITE, 'sw.js'), 'utf8'), used = [...page.matchAll(/(?:src|href)="((?:js|css)\/[^"?]+)\?v=(\d+)"/g)];
  for (const [, f] of used) if (!sw.includes(`'${f}'`)) errors.push(`${f} no está en la copia sin conexión`);
  if (used.length < 10 || new Set(used.map(x => x[2])).size !== 1) errors.push('los ficheros de la página no llevan todos la misma versión');
  for (const [, f] of sw.matchAll(/'((?:js|css|assets)\/[^']+)'/g)) if (!fs.existsSync(path.join(SITE, f))) errors.push(`la copia sin conexión pide ${f}, que no existe`);
  // escudos: cada equipo tiene el suyo, el fichero existe y está en la copia sin conexión; los dibujados se declaran
  if (!hostile) for (const { name: t } of D0.league.teams) if (t !== TE.FOCUS) {
    const f = String(TE.crest(t)).split('?')[0]; if (!fs.existsSync(path.join(SITE, f)) || !fs.statSync(path.join(SITE, f)).isFile()) errors.push(`${t}: no existe su escudo (${f})`); else if (!sw.includes(`'${f}'`)) errors.push(`${f} no está en la copia sin conexión`);
    if (TE.drawn(t) !== f.endsWith('.svg')) errors.push(`${t}: escudo dibujado sin declarar, o al revés`);
    if (TE.teams().includes(t) && t !== TE.FOCUS && V.team(TE.slug(t), '').includes('Escudo dibujado por nosotros') !== TE.drawn(t)) errors.push(`${t}: la ficha no dice bien si el escudo es oficial`);
  }
  // sin partidos por jugar ni jugadores no debe romperse
  const D = TE.D, keep = [D.players, D.analysis.next_match, D.reports]; D.players = null; D.analysis.next_match = null; D.reports = null;
  const r1 = TE.slug(TE.teams().find(t => t !== TE.FOCUS));
  for (const [k, f] of [['inicio', V.home], ...['', 'goleadores', 'jornadas', 'sanciones'].map(s => ['liga ' + s, () => V.league(s)]), ...['', 'jugados'].map(s => ['partidos ' + s, () => V.fixtures(s)]), ...[r1, TE.slug(TE.FOCUS)].flatMap(t => ['', 'plantilla', 'goles', 'partidos'].map(s => [`equipo ${t} ${s}`, () => V.team(t, s)])), ...['', 'objetivo', 'claves', 'liga'].map(s => ['predicción ' + s, () => V.forecast(s)])]) tryIt(k + ' sin datos', () => f());
  [D.players, D.analysis.next_match, D.reports] = keep;
  process.stdout.write(JSON.stringify({ n, errors: errors.slice(0, 20), total: errors.length }));
})();
