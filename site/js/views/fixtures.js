/* PARTIDOS — los nuestros: por jugar y jugados. En el móvil, uno cada vez; en el ordenador, los dos juntos. */
(function () {
  const TE = window.TE;

  TE.views.fixtures = function (tab) {
    const done = tab === 'jugados', g = TE.gamesOf(TE.FOCUS), n = [0, 0, 0];
    g.done.filter(m => m.hg != null).forEach(m => { n['GEP'.indexOf(TE.res(TE.side(m, TE.FOCUS)))]++; });
    return `<h1>Partidos</h1>${TE.tabs('Nuestros partidos', 'partidos', [['', 'Por jugar'], ['jugados', 'Jugados']], done ? 'jugados' : '', 'duo-tabs')}<div class="cols duo">
      <div class="col ${done ? 'off' : ''}">${TE.section('Por jugar', g.next.length ? TE.games(g.next, TE.FOCUS) + '<p class="note">«Ganar» es la probabilidad según el modelo. Toca un partido para ver su previa.</p>' : TE.empty('No quedan partidos.'), { src: 'pred' })}</div>
      <div class="col ${done ? '' : 'off'}">${TE.section('Jugados', g.done.length ? TE.games(g.done, TE.FOCUS, 'Resultado') + '<p class="note">Primero nuestros goles. Toca un partido para ver su informe.</p>' : TE.empty('Todavía no hemos jugado ninguno.'), { side: `<span class="src" data-tip="Dato publicado por la Federación">${n[0]} G, ${n[1]} E, ${n[2]} P · Oficial</span>` })}</div></div>`;
  };
})();
