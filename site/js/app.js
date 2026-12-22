/* THE ENTES ANALYTICS · arranque y navegación. Las pantallas están en js/views/. */
(function () {
  const TE = window.TE, { $, D } = TE;
  TE.VERSION = document.currentScript.src.split('v=')[1] || '0';
  const ICON = {
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', games: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>', us: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20c.7-3.8 3.3-5.5 6.5-5.5s5.8 1.7 6.5 5.5M16 4.8a3.5 3.5 0 0 1 0 6.4M18 14.8c2 .8 3.2 2.5 3.6 5.2"/>',
    rivals: '<path d="M5 4h14v8c0 4-3 7-7 9-4-2-7-5-7-9z"/>', forecast: '<path d="M4 17l5-6 4 3 7-8M15 6h5v5M4 21h16"/>',
  };
  const NAV = [['', 'Inicio', 'home'], ['partidos', 'Partidos', 'games'], ['nosotros', 'Nosotros', 'us'], ['rivales', 'Rivales', 'rivals'], ['prediccion', 'Predicción', 'forecast']];
  /* Pantalla de cada dirección y la sección de abajo a la que pertenece. */
  const VIEW = { '': ['', 'home'], liga: ['', 'league'], partidos: ['partidos', 'fixtures'], partido: ['partidos', 'match'], nosotros: ['nosotros', 'us'], rivales: ['rivales', 'rivals'], jugadores: ['rivales', 'players'], prediccion: ['prediccion', 'forecast'] };
  let place;

  /* Los enlaces que ya se han compartido siguen valiendo: cada dirección antigua lleva a su sitio de ahora. */
  TE.route = function (hash) {
    let x; try { x = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent); } catch (e) { x = []; }
    let [cur = '', a = '', b = ''] = x; const us = TE.slug(TE.FOCUS);
    if (cur === 'rival' || cur === 'equipos') { if (a === us) [cur, a, b] = b === 'partidos' ? ['partidos', 'jugados', ''] : ['nosotros', b === 'goles' ? b : '', '']; else [cur, b] = ['rivales', b === 'plantilla' ? 'jugadores' : b]; }
    if (cur === 'rivales' && a === us) [cur, a, b] = ['nosotros', '', ''];
    if (cur === 'carrera') [cur, a, b] = ['prediccion', '', ''];
    if (cur === 'simulador') [cur, a, b] = ['prediccion', 'simulador', a];
    if (cur === 'liga') { if (!a || a === 'tabla') [cur, a] = ['', '']; if (a === 'calendario') [cur, a] = ['partidos', 'liga']; }
    if (cur === 'jugadores' && !a) [cur, a] = ['liga', 'goleadores'];
    if (!Object.hasOwn(VIEW, cur)) [cur, a, b] = ['', '', ''];
    const p = cur === 'jugadores' && TE.player(+a);
    return { cur, a, b, nav: p && p.team === TE.FOCUS ? 'nosotros' : VIEW[cur][0], view: VIEW[cur][1], hash: '#/' + [cur, a, b].map(encodeURIComponent).join('/').replace(/\/+$/, '') };
  };

  TE.render = function (keep) {
    const R = TE.route(location.hash), { cur, a, b } = R, view = TE.views[R.view], y = window.scrollY, now = ['rivales', 'partido', 'jugadores'].includes(cur) ? cur + '/' + a : cur;
    if (location.hash && location.hash !== R.hash && !/^#\/?$/.test(location.hash) && decodeURIComponent(R.hash) !== location.hash) history.replaceState(null, '', R.hash);
    const tab = !keep && place === now; place = now; // otra pestaña de la misma pantalla
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    const link = icon => NAV.map(([k, l, ic]) => `<a href="#/${k}" ${k === R.nav ? 'aria-current="page"' : ''}>${icon ? `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[ic]}</svg>` : ''}${l}</a>`).join('');
    $('#tabs').innerHTML = link(false); $('#bnav').innerHTML = link(true);
    try { $('#app').innerHTML = view(a, b); if (view.after) view.after(a, b); } catch (e) { console.error(e); $('#app').innerHTML = `<h1>No se puede mostrar esta pantalla</h1><p>Recarga la página. Si sigue igual, avisa a quien lleva la web.</p>`; }
    const h = $('#app h1'), sn = $('#app .subnav [aria-current]'), nav = sn && sn.parentNode;
    document.title = [sn && sn !== nav.firstElementChild ? sn.textContent : '', cur && h ? h.textContent : '', 'THE ENTES'].filter((x, i, xs) => x && xs.indexOf(x) === i).join(' · ');
    if (nav) { // el difuminado solo avisa cuando de verdad quedan pestañas a la derecha
      const edge = () => nav.classList.toggle('fade', nav.scrollLeft + nav.clientWidth < nav.scrollWidth - 4);
      nav.scrollLeft = sn.offsetLeft - (nav.clientWidth - sn.offsetWidth) / 2; nav.addEventListener('scroll', edge, { passive: true }); edge();
    }
    if (keep) window.scrollTo(0, y);
    else {
      window.scrollTo(0, 0);
      if (tab && nav) { window.scrollTo(0, Math.min(y, Math.max(0, nav.getBoundingClientRect().top - $('.top').offsetHeight))); sn.focus({ preventScroll: true }); } // la pestaña nueva empieza donde estaban las pestañas
      else if (TE.ready && h) { h.tabIndex = -1; h.focus({ preventScroll: true }); }
    }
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
