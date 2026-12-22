// Arranca la página como el navegador: carga los scripts que pide index.html, en su orden, con un documento mínimo.
// Las demás pruebas pintan pantallas sueltas; esta detecta un fallo del arranque, la cabecera o el pie, que deja la web vacía.
const fs = require('fs'), path = require('path'), vm = require('vm'), SITE = path.join(__dirname, '..', 'site');
const page = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8'), scripts = [...page.matchAll(/<script[^>]* src="([^"]+)"/g)].map(x => x[1]);
const els = {}, on = {}, errors = [];
const make = () => ({ innerHTML: '', textContent: '', dataset: {}, style: {}, hidden: false, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, addEventListener() {}, appendChild() {}, append() {}, focus() {}, getBoundingClientRect: () => ({ width: 0, height: 0 }) });
const document = { documentElement: make(), body: make(), createElement: make, addEventListener() {}, querySelectorAll: () => [], querySelector: s => /^#[\w-]+$/.test(s) && [page, ...Object.values(els).map(e => e.innerHTML)].some(h => h.includes(`id="${s.slice(1)}"`)) ? els[s] ||= make() : null };
const location = { hash: '', hostname: 'localhost', search: '', href: 'http://localhost/' };
const win = { innerWidth: 390, scrollY: 0, scrollTo() {}, addEventListener: (k, f) => { on[k] = f; }, matchMedia: () => ({ matches: false, addEventListener() {} }) };
const ctx = vm.createContext(Object.assign(win, { window: win, document, location, URL, Intl, setTimeout, clearTimeout, navigator: {}, localStorage: { getItem: () => null, setItem() {} },
  console: { ...console, error: e => errors.push(String(e && e.message || e)), warn() {} },
  fetch: async u => { const f = path.join(SITE, String(u).split('?')[0]), ok = fs.existsSync(f); return { ok, status: ok ? 200 : 404, json: async () => JSON.parse(fs.readFileSync(f, 'utf8')) }; } }));
for (const s of scripts) { document.currentScript = { src: s }; vm.runInContext(fs.readFileSync(path.join(SITE, s.split('?')[0]), 'utf8'), ctx, { filename: s }); }
(async () => {
  for (let i = 0; i < 100 && !win.TE.ready && !errors.length; i++) await new Promise(r => setTimeout(r, 20));
  const bad = where => { const h = (els['#app'] || {}).innerHTML || ''; if (!/<h1/.test(h) || /No se (puede|han podido)/.test(h)) errors.push(`${where}: no se pinta`); };
  bad('inicio');
  for (const h of ['equipos', 'carrera', 'liga', 'jugadores']) { location.hash = '#/' + h; if (on.hashchange) on.hashchange(); bad(h); }
  for (const id of ['#foot', '#upd', '#tabs', '#bnav']) if (!els[id] || !els[id].innerHTML || /undefined|NaN|null/.test(els[id].innerHTML)) errors.push(`${id}: vacío o con restos`);
  process.stdout.write(JSON.stringify({ scripts: scripts.length, errors, pie: (els['#foot'] || make()).innerHTML.replace(/<[^>]+>/g, ' ') })); process.exit(0);
})();
