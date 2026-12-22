// Pinta todas las pantallas de la web con los datos de site/data (sin navegador) y busca restos de
// datos rotos. Con --hostil sustituye nombres por HTML para comprobar que todo sale escapado.
const fs = require('fs'), path = require('path'), vm = require('vm');
const SITE = path.join(__dirname, '..', 'site'), hostile = process.argv.includes('--hostil');
const read = f => JSON.parse(fs.readFileSync(path.join(SITE, 'data', f + '.json'), 'utf8'));
const files = { league: 'league', model: 'model', predictions: 'predictions', analysis: 'analysis', history: 'history', status: 'status', players: 'players' };
const data = Object.fromEntries(Object.keys(files).map(f => [f, read(f)]));
const BAD = '<img src=x onerror=alert(1)>"\'';
if (hostile) {
  data.league.teams.forEach(t => { t.short = BAD + t.short; });
  data.league.matches.forEach(m => { m.venue = BAD; if (m.admin_reason) m.admin_reason = BAD; });
  data.league.club_sanctions.forEach(s => { s.type = BAD; });
  data.players.players.forEach(p => { p.name = BAD + ',' + BAD; });
  data.players.sanctions.forEach(s => { s.name = BAD; s.text = BAD; });
}
const win = { innerWidth: 375, addEventListener() {} };
const ctx = vm.createContext({ window: win, console, setTimeout, clearTimeout, Date, Math, URL, localStorage: { getItem: () => null, setItem() {} },
  document: { querySelector: () => null, querySelectorAll: () => [], addEventListener() {} },
  fetch: async u => ({ ok: true, json: async () => data[/data\/(\w+)\.json/.exec(u)[1]] }) });
const run = f => vm.runInContext(fs.readFileSync(path.join(SITE, 'js', f), 'utf8'), ctx, { filename: f });
['charts.js', 'core.js', ...fs.readdirSync(path.join(SITE, 'js/views')).map(f => 'views/' + f)].forEach(run);
(async () => {
  const TE = win.TE, errors = []; let n = 0;
  await TE.load();
  const see = (name, html) => {
    n++;
    const text = html.replace(/<[^>]*>/g, ' ');
    for (const w of ['undefined', 'NaN', '[object', 'null', 'Infinity']) if (text.includes(w) || html.includes(`${w}%`)) errors.push(`${name}: aparece «${w}»`);
    if (/<img src=x/i.test(html)) errors.push(`${name}: HTML sin escapar`);
    if ((html.match(/<h1/g) || []).length !== 1) errors.push(`${name}: debe tener un h1`);
    const open = (html.match(/<(section|div|ul|ol|table|details|dl)\b/g) || []).length, close = (html.match(/<\/(section|div|ul|ol|table|details|dl)>/g) || []).length;
    if (open !== close) errors.push(`${name}: etiquetas sin cerrar (${open}/${close})`);
  };
  const V = TE.views, tryIt = (name, f) => { try { see(name, f()); } catch (e) { errors.push(`${name}: ${e.message}`); } };
  tryIt('inicio', () => V.home()); tryIt('carrera', () => V.race()); tryIt('simulador', () => V.sim()); tryIt('jugadores', () => V.players());
  for (const t of TE.teams()) tryIt('equipo ' + t, () => V.teams(TE.slug(t)));
  for (const s of ['tabla', 'calendario', 'sanciones']) tryIt('liga ' + s, () => V.league(s));
  for (const p of TE.players()) tryIt('jugador ' + p.id, () => V.players(String(p.id)));
  if (new Set(TE.teams().map(TE.slug)).size !== TE.teams().length) errors.push('dos equipos comparten dirección');
  const ics = TE.icsText(), ev = (ics.match(/BEGIN:VEVENT/g) || []).length;
  if (ev !== TE.ours().filter(m => m.date).length || !ics.endsWith('END:VCALENDAR\r\n')) errors.push('calendario ICS incorrecto');
  // sin partidos por jugar ni jugadores no debe romperse
  const D = TE.D, keep = [D.players, D.analysis.next_match]; D.players = null; D.analysis.next_match = null;
  for (const [k, f] of [['inicio', V.home], ['equipos', V.teams], ['jugadores', V.players], ['sanciones', () => V.league('sanciones')]]) tryIt(k + ' sin datos', () => f());
  [D.players, D.analysis.next_match] = keep;
  process.stdout.write(JSON.stringify({ n, errors: errors.slice(0, 20), total: errors.length }));
})();
