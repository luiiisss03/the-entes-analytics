/* THE ENTES ANALYTICS · arranque y navegación. Las pantallas están en js/views/. */
(function () {
  const TE = window.TE, { $, D } = TE;
  TE.VERSION = document.currentScript.src.split('v=')[1] || '0';
  const ICON = {
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', teams: '<path d="M5 4h14v8c0 4-3 7-7 9-4-2-7-5-7-9z"/>', race: '<path d="M5 21V4M5 5h13l-3 4 3 4H5"/>',
    sim: '<path d="M4 7h9M17 7h3M4 17h3M11 17h9"/><circle cx="15" cy="7" r="2"/><circle cx="9" cy="17" r="2"/>', league: '<path d="M4 6h16M4 12h16M4 18h16"/>', players: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  };
  const ROUTES = [['', 'Inicio', 'home'], ['equipos', 'Equipos', 'teams'], ['carrera', 'Carrera', 'race'], ['liga', 'Liga', 'league'], ['jugadores', 'Jugadores', 'players']];

  const INNER = { simulador: ['carrera', 'sim'], partido: ['liga', 'match'] }; // pantallas que cuelgan de otra
  let place;

  TE.render = function (keep) {
    let [cur = '', arg, sub] = location.hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent);
    if (cur === 'rival') cur = 'equipos'; // enlaces antiguos
    const inner = INNER[cur], r = ROUTES.find(x => x[0] === (inner ? inner[0] : cur)) || ROUTES[0], view = TE.views[inner ? inner[1] : r[2]], y = window.scrollY;
    // al pasar de una pestaña a otra del mismo equipo no se vuelve arriba del todo
    const stay = keep || (place && place === cur + '/' + (arg || '') && cur === 'equipos'); place = cur + '/' + (arg || '');
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    const link = icon => ROUTES.map(([k, l, ic]) => `<a href="#/${k}" ${k === r[0] ? 'aria-current="page"' : ''}>${icon ? `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[ic]}</svg>` : ''}${l}</a>`).join('');
    $('#tabs').innerHTML = link(false); $('#bnav').innerHTML = link(true);
    try { $('#app').innerHTML = view(arg, sub); if (view.after) view.after(arg); } catch (e) { console.error(e); $('#app').innerHTML = `<h1>No se puede mostrar esta pantalla</h1><p>Recarga la página. Si sigue igual, avisa a quien lleva la web.</p>`; }
    const h = $('#app h1'); document.title = (r[0] && h ? h.textContent + ' · ' : '') + 'THE ENTES';
    const sn = $('#app .subnav [aria-current]'); if (sn) { // el difuminado solo avisa cuando de verdad quedan pestañas a la derecha
      const nav = sn.parentNode, edge = () => nav.classList.toggle('fade', nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4);
      nav.scrollLeft = sn.offsetLeft - 40; nav.addEventListener('scroll', edge, { passive: true }); edge();
    }
    if (stay) window.scrollTo(0, y); else { window.scrollTo(0, 0); if (TE.ready && h) { h.tabIndex = -1; h.focus({ preventScroll: true }); } }
    TE.ready = true;
  };

  function status() {
    const st = D.status || {}, upd = st.updated_at || D.league.meta.generated_at, seen = st.checked_at || upd;
    const old = (Date.now() - new Date(seen)) / 3.6e6, stale = TE.offline || st.ok === false || old > 36, el = $('#upd');
    el.classList.toggle('stale', stale);
    el.innerHTML = `<i></i><span>${TE.offline ? '<b>Sin conexión</b>' : `<span class="lbl">${stale ? 'Datos sin actualizar desde el' : 'Actualizado el'} </span>`}${TE.dateTime(seen)}</span>`;
    el.setAttribute('data-tip', `Último cambio en los datos: ${TE.dateTime(upd)}<br>Última comprobación: ${TE.dateTime(seen)}`);
    $('#comp').textContent = `Temporada ${D.league.meta.season}`;
    $('#foot').innerHTML = `<p>Datos: Federación de Fútbol de Madrid, delegación de Fuenlabrada.</p><p>${TE.src('off')} lo publica la Federación. ${TE.src('calc')} sale de resultados y actas. ${TE.src('pred')} es una estimación.</p>${TE.teams().some(TE.drawn) ? `<p>La Federación no publica los escudos. ${new Intl.ListFormat('es').format(TE.teams().filter(t => TE.crest(t) && !TE.drawn(t)).map(t => TE.esc(TE.short(t))))} llevan el suyo; los demás son dibujos nuestros, no los oficiales.</p>` : ''}`;
  }

  $('#theme').addEventListener('click', () => {
    const t = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch (e) { /* sin almacenamiento */ }
  });
  let w = window.innerWidth, rt;
  window.addEventListener('resize', () => { clearTimeout(rt); rt = setTimeout(() => { if (window.innerWidth !== w && TE.ready) { w = window.innerWidth; TE.render(true); } }, 200); });
  /* Cambio de pantalla: se pinta al momento y aparece con un fundido corto (en css, y sin él si se pide menos movimiento). */
  function go() { const a = $('#app'); a.classList.remove('in'); TE.render(); void a.offsetWidth; a.classList.add('in'); }
  /* Datos nuevos sin recargar: al recuperar la conexión o al volver a la web pasado un rato. */
  const refresh = () => { status(); TE.render(true); };
  let busy = false;
  function reload() { if (busy || !TE.ready || document.querySelector('dialog[open]')) return; busy = true; const was = D.league.meta.generated_at, off = TE.offline; TE.load().then(() => { if (TE.offline !== off || D.league.meta.generated_at !== was) refresh(); else status(); }).catch(() => {}).finally(() => { busy = false; }); }
  TE.onFresh = refresh;
  window.addEventListener('online', reload);
  document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - TE.loadedAt > 15 * 6e4) reload(); });
  /* Copia para abrir sin cobertura. En el ordenador de desarrollo solo con ?sw, para no ver código antiguo. */
  if ('serviceWorker' in navigator && (location.hostname !== 'localhost' || /[?&]sw/.test(location.search))) navigator.serviceWorker.register('sw.js?v=' + TE.VERSION).catch(e => console.warn('Sin copia para usar sin conexión:', e.message));
  TE.C.init();
  TE.load().then(() => { status(); TE.render(); window.addEventListener('hashchange', go); })
    .catch(e => { console.error(e); $('#app').innerHTML = '<h1>No se han podido cargar los datos</h1><p>Comprueba la conexión y recarga la página.</p>'; });
})();
