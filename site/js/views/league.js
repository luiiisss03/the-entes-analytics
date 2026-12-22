/* LIGA — lo que cuelga de Inicio: goleadores, rachas y sanciones de todos los equipos. */
(function () {
  const TE = window.TE, { D, esc } = TE;
  const TABS = [['goleadores', 'Goleadores'], ['rachas', 'Rachas'], ['sanciones', 'Sanciones']];

  TE.views.league = function (tab) {
    const cur = TABS.some(([k]) => k === tab) ? tab : 'goleadores';
    return `<h1>Toda la liga</h1>${TE.tabs('Secciones de la liga', 'liga', TABS, cur)}${{ goleadores: () => TE.scorers(), rachas: () => TE.streaks(''), sanciones }[cur]()}`;
  };
  TE.views.league.after = tab => { if (tab !== 'rachas' && tab !== 'sanciones') TE.scorers.after(); };

  function sanciones() {
    const L = D.league, adm = L.matches.filter(m => m.status === 'admin' || m.status === 'void'), ret = L.teams.filter(t => t.retired);
    const pl = (D.players?.sanctions || []).slice().sort((a, b) => b.pending_est - a.pending_est || b.round - a.round), tb = L.meta.tiebreak;
    const cs = L.club_sanctions.filter(s => !/^\s*sin sanci/i.test(s.type)); // «Sin sanción. Reprogramar el partido» no es una sanción
    const names = { points: 'puntos', h2h_points: 'puntos entre los empatados', h2h_goal_diff: 'diferencia de goles entre ellos', goal_diff: 'diferencia de goles general', goals_for: 'goles a favor', fair_play: 'deportividad' };
    const who = xs => `<ul class="rows">${xs.map(x => `<li>${TE.shirt((TE.players(x.team).find(p => p.name === x.name) || {}).dorsal, x.team)}<span class="grow"><b>${esc(TE.person(x.name))}</b><small>${esc(TE.short(x.team))} · jornada ${x.round}</small><small>${TE.ruling(x.text)}</small></span>${x.pending_est > 0 ? `<b class="score">${TE.plural(x.pending_est, 'partido', 'partidos')}</b>` : ''}</li>`).join('')}</ul>`;
    const now = pl.filter(x => x.pending_est > 0), done = pl.filter(x => !(x.pending_est > 0));
    // el perdedor de un partido decidido en los despachos es el que no se presentó o el sancionado
    const why = m => { const t = esc(TE.short(m.hg < m.ag ? m.home : m.away)); return m.hg == null ? 'Sin resultado oficial' : /incomparecencia/i.test(m.admin_reason || '') ? `No se presentó ${t}` : /retirado/i.test(m.admin_reason || '') ? `${t} se retiró` : `Sanción a ${t}`; };
    const gone = new Set(ret.map(t => t.name)), off = xs => `<ul class="rows">${xs.map(m => `<li><span class="grow">${esc(TE.short(m.home))} – ${esc(TE.short(m.away))}<small>Jornada ${m.round} · ${why(m)}</small></span><b class="score">${m.hg != null ? `${m.hg}–${m.ag}` : '–'}</b></li>`).join('')}</ul>`;
    const out = adm.filter(m => gone.has(m.home) || gone.has(m.away)), rest = adm.filter(m => !out.includes(m));
    const adms = (rest.length ? off(rest) : '') + (ret.length ? `<p class="foot">${ret.map(t => esc(t.short)).join(', ')} se ha retirado: sus partidos se dan por ganados 3–0 al rival.</p>${out.length ? TE.more(`Sus ${out.length} partidos`, off(out)) : ''}` : '') + (adm.length ? '' : TE.empty('Ninguno.')) + '<p class="note">Cuentan en la tabla, pero no para medir el nivel de los equipos.</p>';
    return TE.cols(TE.section('Quién no puede jugar', (now.length ? who(now) : TE.empty('Nadie con partidos pendientes.')) + (done.length ? TE.more(done.length === 1 ? 'Una sanción ya cumplida' : `${done.length} sanciones ya cumplidas`, who(done)) : '') + '<p class="note">Partidos pendientes estimados: contamos los que ha jugado su equipo desde la sanción.</p>', { src: 'calc' }),
      TE.fold('Sanciones a equipos', cs.length, cs.length ? `<ul class="rows">${cs.map(s => `<li><span class="grow"><b>${esc(TE.short(s.team))}</b><small>Jornada ${s.round} · ${esc(s.type)}</small></span></li>`).join('')}</ul>` : TE.empty('Sin sanciones a equipos.'), { src: 'off' }) +
      TE.fold('Resultados administrativos', adm.length, adms, { src: 'off' }) +
      TE.fold('Cómo se deshacen los empates', '', `<ol class="crit">${tb.order.map(k => `<li>${names[k] || k}</li>`).join('')}</ol>${tb.confirmed ? '' : '<p class="note"><b>Orden provisional.</b> No hemos localizado el reglamento. Los dos primeros criterios coinciden con las clasificaciones oficiales de cuatro temporadas; el resto es lo habitual en las ligas españolas.</p>'}`));
  }
})();
