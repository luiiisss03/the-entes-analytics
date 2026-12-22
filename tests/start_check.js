// Arranca la página como el navegador: carga los scripts que pide index.html, en su orden, con un documento mínimo.
// Las demás pruebas pintan pantallas sueltas; esta detecta un fallo del arranque, la cabecera o el pie, que deja la web vacía.
const fs = require('fs'), path = require('path'), vm = require('vm'), SITE = path.join(__dirname, '..', 'site');
const page = fs.readFileSync(path.join(SITE, 'index.html'), 'utf8'), scripts = [...page.matchAll(/<script[^>]* src="([^"]+)"/g)].map(x => x[1]);
const els = {}, on = {}, errors = [];
const make = () => ({ innerHTML: '', textContent: '', dataset: {}, style: {}, hidden: false, classList: { add() {}, remove() {}, toggle() {} }, setAttribute() {}, addEventListener() {}, appendChild() {}, append() {}, focus() {}, getBoundingClientRect: () => ({ width: 0, height: 0 }), querySelector: () => null, querySelectorAll: () => [] });
const document = { documentElement: make(), body: make(), createElement: make, addEventListener() {}, querySelectorAll: () => [], querySelector: s => /^[#.][\w-]+$/.test(s) && [page, ...Object.values(els).map(e => e.innerHTML)].some(h => s[0] === '#' ? h.includes(`id="${s.slice(1)}"`) : new RegExp(`class="(?:[^"]* )?${s.slice(1)}[ "]`).test(h)) ? els[s] ||= make() : null };
const location = { hash: '', hostname: 'localhost', search: '', href: 'http://localhost/' };
const win = { history: { replaceState() {} }, innerWidth: 390, scrollY: 0, scrollTo() {}, addEventListener: (k, f) => { on[k] = f; }, matchMedia: () => ({ matches: false, addEventListener() {} }) };
const ctx = vm.createContext(Object.assign(win, { window: win, document, location, URL, Intl, setTimeout, clearTimeout, navigator: {}, localStorage: { getItem: () => null, setItem() {} },
  console: { ...console, error: e => errors.push(String(e && e.message || e)), warn() {} },
  fetch: async u => { const f = path.join(SITE, String(u).split('?')[0]), ok = fs.existsSync(f); return { ok, status: ok ? 200 : 404, json: async () => JSON.parse(fs.readFileSync(f, 'utf8')) }; } }));
for (const s of scripts) { document.currentScript = { src: s }; vm.runInContext(fs.readFileSync(path.join(SITE, s.split('?')[0]), 'utf8'), ctx, { filename: s }); }
(async () => {
  for (let i = 0; i < 100 && !win.TE.ready && !errors.length; i++) await new Promise(r => setTimeout(r, 20));
  const bad = where => { const h = (els['#app'] || {}).innerHTML || ''; if (!/<h1/.test(h) || /No se (puede|han podido)/.test(h)) errors.push(`${where}: no se pinta`); };
  bad('inicio');
  const go = h => { location.hash = h; if (on.hashchange) on.hashchange(); }, TE = win.TE, us = TE.slug(TE.FOCUS), riv = TE.slug(TE.teams().find(t => t !== TE.FOCUS));
  for (const h of ['partidos', 'liga', 'liga/jornadas', 'equipo/' + us, 'prediccion', 'liga/goleadores']) { go('#/' + h); bad(h); }
  // los enlaces de las versiones anteriores llevan a su sitio de ahora
  const p = TE.players(TE.FOCUS)[0], q = TE.players().find(x => x.team !== TE.FOCUS), T = `#/equipo/${riv}`, U = `#/equipo/${us}`, old = { '': '#/', '#/': '#/', '#/equipos': '#/liga', '#/rivales': '#/liga', [`#/rival/${riv}`]: T, [`#/equipos/${riv}/plantilla`]: T + '/plantilla', [`#/equipos/${riv}/comparar`]: T, [`#/rivales/${riv}/jugadores`]: T + '/plantilla', [`#/rivales/${riv}/nosotros`]: T, [`#/rivales/${riv}/goles`]: T + '/goles', [`#/equipos/${us}`]: U, [`#/equipos/${us}/goles`]: U + '/goles',
    '#/nosotros': U + '/plantilla', '#/nosotros/rachas': U + '/plantilla', '#/nosotros/juego': U, '#/nosotros/goles': U + '/goles', '#/partidos/liga': '#/liga/jornadas', '#/liga/rachas': '#/liga/goleadores', '#/prediccion/falta/top-5': '#/prediccion/objetivo/top-5', '#/prediccion/plan': '#/prediccion/objetivo', '#/prediccion/clave/top-3': '#/prediccion/claves/top-3', '#/prediccion/evolucion': '#/prediccion', '#/partido/2026-10-THEBUB/goles': '#/partido/2026-10-THEBUB', [`#/jugadores/${p.id}/minutos`]: `#/jugadores/${p.id}`,
    '#/carrera': '#/prediccion', '#/simulador': '#/prediccion/simulador', '#/simulador/11-KANTHE2~12-X0': '#/prediccion/simulador/11-KANTHE2~12-X0', '#/liga': '#/liga', '#/liga/tabla': '#/', '#/liga/calendario': '#/liga/jornadas', '#/liga/sanciones': '#/liga/sanciones', '#/jugadores': '#/liga/goleadores', '#/partido/2026-10-THEBUB': '#/partido/2026-10-THEBUB', '#/nada': '#/', '#/%E0%A4%A': '#/' };
  for (const [a, b] of Object.entries(old)) { const r = decodeURIComponent(TE.route(a).hash); if (r !== b) errors.push(`${a} lleva a ${r} y no a ${b}`); go(a); bad(a || 'portada'); }
  if (TE.route('#/jugadores/' + p.id).nav !== 'liga' || TE.route(U).nav !== 'liga') errors.push('las fichas no marcan su sección');
  // el botón de volver de una ficha lleva a la pantalla de la que se viene
  go('#/liga/goleadores'); go('#/jugadores/' + q.id); if (!els['#app'].innerHTML.includes('class="ib back" href="#/liga/goleadores"')) errors.push('volver desde un jugador no lleva a goleadores');
  for (const id of ['#foot', '#upd', '#tabs', '#bnav']) if (!els[id] || !els[id].innerHTML || /undefined|NaN|null/.test(els[id].innerHTML)) errors.push(`${id}: vacío o con restos`);
  process.stdout.write(JSON.stringify({ scripts: scripts.length, errors, pie: (els['#foot'] || make()).innerHTML.replace(/<[^>]+>/g, ' ') })); process.exit(0);
})();
