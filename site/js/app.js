/* THE ENTES ANALYTICS · arranque y navegación. Las pantallas están en js/views/. */
(function () {
  const TE = window.TE, { $, D } = TE;
  TE.VERSION = document.currentScript.src.split('v=')[1] || '0';
  const ICON = {
    home: '<path d="M4 11l8-7 8 7v9h-5v-6H9v6H4z"/>', games: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>',
    league: '<path d="M8 4h8v6a4 4 0 0 1-8 0zM8 6H4v1a4 4 0 0 0 4 4M16 6h4v1a4 4 0 0 1-4 4M12 14v4M8 20h8"/>', forecast: '<path d="M4 17l5-6 4 3 7-8M15 6h5v5M4 21h16"/>',
  };
  const NAV = [['', 'Inicio', 'home'], ['partidos', 'Partidos', 'games'], ['liga', 'Liga', 'league'], ['prediccion', 'Predicción', 'forecast']];
  /* Pantalla de cada dirección y la sección de abajo a la que pertenece. */
  const VIEW = { '': ['', 'home'], partidos: ['partidos', 'fixtures'], partido: ['partidos', 'match'], liga: ['liga', 'league'], equipo: ['liga', 'team'], jugadores: ['liga', 'players'], prediccion: ['prediccion', 'forecast'] };
  let place, trail = [];

  /* Los enlaces que ya se han compartido siguen valiendo: cada dirección antigua lleva a su sitio de ahora. */
  const OLD = {
    team: { jugadores: 'plantilla', plantilla: 'plantilla', rachas: 'plantilla', goles: 'goles', partidos: 'partidos' }, // lo demás está en el resumen
    liga: { calendario: 'jornadas', rachas: 'goleadores' }, prediccion: { falta: 'objetivo', plan: 'objetivo', clave: 'claves', evolucion: '' },
  };
  TE.route = function (hash) {
    let x; try { x = hash.replace(/^#\/?/, '').split('/').map(decodeURIComponent); } catch (e) { x = []; }
    let [cur = '', a = '', b = ''] = x; const was = (k, v) => Object.hasOwn(OLD[k], v) ? OLD[k][v] : null;
    if (cur === 'nosotros') [cur, a, b] = ['equipo', TE.slug(TE.FOCUS), a ? was('team', a) || '' : 'plantilla'];
    if (['rival', 'rivales', 'equipos'].includes(cur)) [cur, a, b] = a ? ['equipo', a, was('team', b) || ''] : ['liga', '', ''];
    if (cur === 'carrera') [cur, a, b] = ['prediccion', '', ''];
    if (cur === 'simulador') [cur, a, b] = ['prediccion', 'simulador', a];
    if (cur === 'partidos' && a === 'liga') [cur, a] = ['liga', 'jornadas'];
    if (cur === 'liga' && a === 'tabla') [cur, a] = ['', ''];
    if (cur === 'jugadores' && !a) [cur, a] = ['liga', 'goleadores'];
    if (cur === 'liga' && was('liga', a) != null) { if (a === 'rachas') TE.scorers.sort('run'); a = was('liga', a); }
    if (cur === 'prediccion' && was('prediccion', a) != null) a = was('prediccion', a);
    if (cur === 'prediccion' && !a) b = '';
    if (cur === 'partido' || cur === 'jugadores' || cur === 'liga') b = ''; // ya no tienen pestañas dentro
    if (!Object.hasOwn(VIEW, cur)) [cur, a, b] = ['', '', ''];
    return { cur, a, b, nav: VIEW[cur][0], view: VIEW[cur][1], hash: '#/' + [cur, a, b].map(encodeURIComponent).join('/').replace(/\/+$/, '') };
  };
  /* De dónde se viene: la última pantalla distinta de esta. Es a donde lleva el botón de volver de las fichas. */
  TE.from = () => trail.length > 1 ? trail[trail.length - 2].hash : '';
  function step(now, hash, y) {
    const top = trail[trail.length - 1], prev = trail[trail.length - 2];
    if (top && top.now === now) { top.hash = hash; return null; }
    if (prev && prev.now === now) { trail.pop(); prev.hash = hash; return prev.y || 0; } // se ha vuelto: a la misma altura
    if (top) top.y = y; trail.push({ now, hash }); if (trail.length > 30) trail.shift(); return null;
  }

  TE.render = function (keep) {
    const R = TE.route(location.hash), { cur, a, b } = R, view = TE.views[R.view], y = window.scrollY, now = ['equipo', 'partido', 'jugadores'].includes(cur) ? cur + '/' + a : cur, back = keep ? null : step(now, R.hash, y);
    if (location.hash && location.hash !== R.hash && !/^#\/?$/.test(location.hash) && decodeURIComponent(R.hash) !== location.hash) history.replaceState(null, '', R.hash);
    const tab = !keep && place === now; place = now; // otra pestaña de la misma pantalla
    document.querySelectorAll('dialog[open]').forEach(d => d.close());
    const link = icon => NAV.map(([k, l, ic]) => `<a href="#/${k}" ${k === R.nav ? 'aria-current="page"' : ''}>${icon ? `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[ic]}</svg>` : ''}${l}</a>`).join('');
    $('#tabs').innerHTML = link(false); $('#bnav').innerHTML = link(true);
    try { $('#app').innerHTML = view(a, b); if (view.after) view.after(a, b); } catch (e) { console.error(e); $('#app').innerHTML = `<h1>No se puede mostrar esta pantalla</h1><p>Recarga la página. Si sigue igual, avisa a quien lleva la web.</p>`; }
    const h = $('#app h1'), sn = $('#app .subnav [aria-current]'), nav = sn && sn.offsetParent !== null && sn.parentNode;
    document.title = [sn && sn !== nav.firstElementChild ? sn.textContent : '', cur && h ? h.textContent : '', 'THE ENTES'].filter((x, i, xs) => x && xs.indexOf(x) === i).join(' · ');
    if (keep) window.scrollTo(0, y);
    else {
      window.scrollTo(0, back || 0);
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
    $('#foot').innerHTML = `<p>Datos: Federación de Fútbol de Madrid (Fuenlabrada). «Calculado» sale de sus actas y resultados; «Predicción» es una estimación.${TE.teams().some(TE.drawn) ? ' Los escudos que no tenemos son dibujos nuestros.' : ''}</p>`;
  }

  $('#theme').addEventListener('click', () => {
    const t = document.documentElement.dataset.theme === 'light' ? 'dark' : 'light';
    document.documentElement.dataset.theme = t; try { localStorage.setItem('theme', t); } catch (e) { /* sin almacenamiento */ }
  });
  /* En las tablas se puede tocar cualquier punto de la fila, no solo el nombre. */
  $('#app').addEventListener('click', e => { const tr = e.target.closest('tr.tap'); if (tr && !e.target.closest('a, button')) { const a = tr.querySelector('a'); if (a) location.hash = a.getAttribute('href'); } });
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
