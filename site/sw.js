/* Abrir la web sin cobertura. Guarda las páginas y el código de esta versión; los datos los guarda la propia página
   (js/core.js), todos a la vez, para no mezclar ficheros de dos actualizaciones.
   Para desactivarlo: publicar este fichero con solo «self.registration.unregister()» dentro de «activate». */
const V = new URL(self.location).searchParams.get('v') || '0', BOX = 'entes-web-' + V;
const CODE = ['css/app.css', 'js/charts.js', 'js/exact.js', 'js/core.js', 'js/poster.js', 'js/views/home.js', 'js/views/fixtures.js', 'js/views/teams.js', 'js/views/match.js', 'js/views/forecast.js', 'js/views/sim.js', 'js/views/league.js', 'js/views/players.js', 'js/app.js', 'js/sim-worker.js', 'js/simcore.js'];
const CRESTS = ['assets/escudos/a-d-ron-bola.svg', 'assets/escudos/adn-versalles-loranca.svg', 'assets/escudos/arsenalgas.webp', 'assets/escudos/bubble-ham.svg', 'assets/escudos/calacas-y-birras.svg', 'assets/escudos/dallas-maverick.svg', 'assets/escudos/hacen-dano.svg', 'assets/escudos/kanayas.svg', 'assets/escudos/la-charca.svg', 'assets/escudos/lortu.webp', 'assets/escudos/malacopa.webp', 'assets/escudos/matuja.svg', 'assets/escudos/naranjitos.svg', 'assets/escudos/pedalos.svg', 'assets/escudos/sporting-davila.svg'];
const FILES = ['./', 'manifest.webmanifest', 'assets/escudo.png', 'assets/escudo-512.png', ...[...CODE, ...CRESTS].map(f => `${f}?v=${V}`)];

self.addEventListener('install', e => e.waitUntil(
  caches.open(BOX).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));

self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('entes-web-') && k !== BOX).map(k => caches.delete(k)))).then(() => self.clients.claim())));

/* La página se pide siempre a la red, para recibir las versiones nuevas; si tarda o falla, la guardada. */
async function page(req) {
  const saved = await (await caches.open(BOX)).match('./');
  if (!saved) return fetch(req);
  return Promise.race([fetch(req).then(r => r.ok ? r : saved), new Promise(ok => setTimeout(ok, 4000, saved))]).catch(() => saved);
}
/* El código lleva la versión en la dirección: si está guardado, vale. */
async function asset(req) {
  const box = await caches.open(BOX), hit = await box.match(req);
  if (hit) return hit;
  try { return await fetch(req); } catch (err) { const old = await box.match(req, { ignoreSearch: true }); if (old) return old; throw err; }
}
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url);
  if (e.request.method !== 'GET' || u.origin !== self.location.origin || u.pathname.includes('/data/')) return;
  e.respondWith(e.request.mode === 'navigate' ? page(e.request) : asset(e.request));
});
