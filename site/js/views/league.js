/* LIGA — clasificación (oficial, prevista, forma y nivel), calendario y sanciones. */
(function () {
  const TE = window.TE, { D, C, esc, pct, f1, ord } = TE;
  const S = { tab: 'tabla', mode: 'oficial', round: null };

  TE.views.league = function (tab) {
    if (['tabla', 'calendario', 'sanciones'].includes(tab)) S.tab = tab; else S.tab = 'tabla';
    const tabs = [['tabla', 'Clasificación'], ['calendario', 'Calendario'], ['sanciones', 'Sanciones']];
    return `<div class="page"><div><h1>Liga</h1><p class="lede">${esc(D.league.meta.competition.name)} · jornada ${D.league.meta.last_round} de ${D.league.meta.rounds}</p></div></div>
      <nav class="subnav" aria-label="Secciones de la liga">${tabs.map(([k, l]) => `<a href="#/liga/${k}" ${S.tab === k ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
      ${{ tabla, calendario, sanciones }[S.tab]()}`;
  };
  TE.views.league.after = function () {
    TE.onSeg('mode', k => { S.mode = k; TE.render(true); TE.$(`#mode [data-k="${k}"]`).focus(); });
    const rs = TE.$('#rsel'); if (rs) rs.addEventListener('change', () => { S.round = +rs.value; TE.render(true); TE.$('#rsel').focus(); });
    TE.$$('[data-step]').forEach(b => b.addEventListener('click', () => { S.round += +b.dataset.step; TE.render(true); TE.$(`[data-step="${b.dataset.step}"]`).focus(); }));
  };

  // ---- clasificación
  function tabla() {
    const modes = [['oficial', 'Oficial'], ['prevista', 'Prevista'], ['forma', 'Forma'], ['nivel', 'Nivel']];
    return `<div class="tools">${TE.seg('mode', modes, S.mode, 'Tipo de clasificación')}</div>${{ oficial, prevista, forma, nivel }[S.mode]()}`;
  }
  const table = (head, rows, note) => `<div class="scroll"><table class="league"><thead><tr><th class="n">#</th><th>Equipo</th>${head.map(([l, w]) => `<th class="n ${w ? 'wide-only' : ''}">${l}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div><p class="note">${note}</p>`;
  const tr = (i, t, cells) => `<tr class="${t === TE.FOCUS ? 'me' : ''} ${i === 3 ? 'cut' : ''}"><td class="pos">${i}</td><td>${TE.teamLink(t)}</td>${cells.map(([v, w]) => `<td class="n ${w ? 'wide-only' : ''}">${v}</td>`).join('')}</tr>`;

  function oficial() {
    const bad = D.league.integrity.mismatched_teams, sanc = D.league.standings.filter(s => s.sanction);
    return TE.section('Clasificación oficial', table([['PJ'], ['G', 1], ['E', 1], ['P', 1], ['GF', 1], ['GC', 1], ['Dif.'], ['Últimos cinco', 1], ['Puntos']],
      D.league.standings.map(s => tr(s.pos, s.team, [[s.played], [s.won, 1], [s.drawn, 1], [s.lost, 1], [s.gf, 1], [s.ga, 1], [TE.sign(s.gf - s.ga)], [TE.form(D.analysis.team_stats[s.team]?.form || []), 1], [`<b>${s.points}</b>`]])).join(''),
      `${sanc.length ? `Puntos descontados por sanción: ${sanc.map(s => `${esc(TE.short(s.team))} ${TE.sign(s.sanction)}`).join(', ')}. ` : ''}${bad.length ? `Atención: nuestro recuento no cuadra con el oficial en ${bad.map(t => esc(TE.short(t))).join(', ')}.` : 'Comprobada: coincide con el recuento de todos los resultados.'}`), { src: 'off', cls: 'wide' });
  }
  function prevista() {
    const n = TE.teams().length;
    return TE.section('Cómo acabaría la liga', table([['Puntos'], ['Entre (90 %)', 1], ['Título'], ['Podio']],
      D.pred.table.map((r, i) => tr(i + 1, r.team, [[`<b>${Math.round(r.exp_pts)}</b>`], [`${Math.round(r.pts_q[0])}–${Math.round(r.pts_q[4])}`, 1], [pct(r.p_title)], [pct(r.p_podium)]])).join(''),
      `Media de ${D.pred.n_sims.toLocaleString('es-ES')} simulaciones de lo que queda de liga.`) +
      TE.more('Probabilidad de cada puesto', `<div class="scroll">${C.heat(D.pred.table.map(r => ({ label: TE.short(r.team), values: r.pos_probs, strong: r.team === TE.FOCUS })), Array.from({ length: n }, (_, i) => String(i + 1)), { cell: 44, labelWidth: 150, tip: (r, j, v) => `${r.label}, ${ord(j + 1)}: ${pct(v, 1)}`, cellText: v => v >= 0.05 ? Math.round(v * 100) : '', label: 'Probabilidad de cada puesto final por equipo' })}</div><p class="note">En %. Solo se escriben las casillas del 5 % o más.</p>`), { src: 'pred', cls: 'wide' });
  }
  function forma() {
    const st = D.analysis.team_stats, ts = TE.teams().sort((a, b) => st[b].form_pts - st[a].form_pts || (st[b].gf_last5 - st[b].ga_last5) - (st[a].gf_last5 - st[a].ga_last5));
    return TE.section('Los últimos cinco partidos', table([['Resultados'], ['GF por partido', 1], ['GC por partido', 1], ['Puntos']],
      ts.map((t, i) => tr(i + 1, t, [[TE.form(st[t].form)], [f1(st[t].gf_last5), 1], [f1(st[t].ga_last5), 1], [`<b>${st[t].form_pts}</b>`]])).join(''), 'Sobre 15 puntos posibles. A igualdad, manda la diferencia de goles de esos cinco partidos.'), { src: 'calc', cls: 'wide' });
  }
  function nivel() {
    const R = D.model.ratings, ts = TE.teams().sort((a, b) => R[a].rank - R[b].rank);
    return TE.section('Quién es mejor de verdad', table([['Ante un rival medio marca'], ['Encaja'], ['Puesto real']],
      ts.map((t, i) => tr(i + 1, t, [[f1(R[t].gf_exp)], [f1(R[t].ga_exp)], [ord(TE.row(t).pos)]])).join(''), 'El modelo descuenta la dificultad de los rivales ya jugados y da más peso a lo reciente. Compara con el puesto real para ver quién va por encima o por debajo de su nivel.'), { src: 'pred', cls: 'wide' });
  }

  // ---- calendario
  function calendario() {
    const rs = [...new Set(D.league.matches.map(m => m.round))].sort((a, b) => a - b);
    if (S.round == null) S.round = Math.min(D.league.meta.last_round + 1, rs[rs.length - 1]);
    const ms = D.league.matches.filter(m => m.round === S.round).sort((a, b) => ((a.date || '9') + (a.time || '99')).localeCompare((b.date || '9') + (b.time || '99')));
    const why = m => m.status === 'fixed' ? 'Rival retirado' : m.status === 'void' ? 'Sin resultado oficial' : m.status === 'admin' ? 'Resultado administrativo' : m.admin_reason && m.status === 'scheduled' ? m.admin_reason : '';
    const row = m => `<li class="fx ${TE.isUs(m) ? 'me' : ''}"><div class="h">${TE.teamLink(m.home)}</div><b class="s">${m.hg != null ? `${m.hg}–${m.ag}` : m.time || '–'}</b><div>${TE.teamLink(m.away)}</div>
      <small>${[TE.date(m.date), m.venue && esc(m.venue), esc(why(m))].filter(Boolean).join(' · ')}</small>
      ${m.fc && m.status === 'scheduled' ? `<div class="odds" role="img" aria-label="${esc(TE.short(m.home))} ${pct(m.fc.p[0])}, empate ${pct(m.fc.p[1])}, ${esc(TE.short(m.away))} ${pct(m.fc.p[2])}"><span>${pct(m.fc.p[0])}</span><div>${m.fc.p.map((p, i) => `<i style="flex:${p}" class="${m.fc.p[i] === Math.max(...m.fc.p) ? 'fav' : ''}"></i>`).join('')}</div><span>${pct(m.fc.p[2])}</span></div>` : ''}</li>`;
    return `<div class="tools"><button class="btn" type="button" data-step="-1" ${S.round === rs[0] ? 'disabled' : ''}>Anterior</button><label class="pick inline">Jornada<select id="rsel">${rs.map(r => `<option ${r === S.round ? 'selected' : ''}>${r}</option>`).join('')}</select></label><button class="btn" type="button" data-step="1" ${S.round === rs[rs.length - 1] ? 'disabled' : ''}>Siguiente</button></div>
      <ul class="fixtures">${ms.map(row).join('')}</ul>${ms.some(m => m.fc && m.status === 'scheduled') ? '<p class="note">Los porcentajes son la probabilidad de victoria de cada equipo según el modelo.</p>' : ''}`;
  }

  // ---- sanciones
  function sanciones() {
    const L = D.league, adm = L.matches.filter(m => m.status === 'admin' || m.status === 'void'), ret = L.teams.filter(t => t.retired);
    const pl = (D.players?.sanctions || []).slice().sort((a, b) => b.pending_est - a.pending_est || b.round - a.round), tb = L.meta.tiebreak;
    const names = { points: 'puntos', h2h_points: 'puntos entre los empatados', h2h_goal_diff: 'diferencia de goles entre ellos', goal_diff: 'diferencia de goles general', goals_for: 'goles a favor', fair_play: 'deportividad' };
    return TE.cols(TE.section('Jugadores', pl.length ? `<ul class="rows">${pl.map(x => `<li><span class="grow"><b>${esc(TE.person(x.name))}</b> <span class="mut">${esc(TE.short(x.team))}</span><small>Jornada ${x.round} · ${esc(x.text || '')}</small></span><b class="score ${x.pending_est > 0 ? 'down' : ''}">${x.pending_est > 0 ? TE.plural(x.pending_est, 'pendiente', 'pendientes') : 'cumplida'}</b></li>`).join('')}</ul><p class="note">«Pendiente» y «cumplida» son estimaciones: contamos los partidos jugados por el equipo desde la sanción.</p>` : TE.empty('Sin sanciones a jugadores.'), { src: 'off' }),
      TE.section('Equipos', L.club_sanctions.length ? `<ul class="rows">${L.club_sanctions.map(s => `<li><span class="grow"><b>${esc(TE.short(s.team))}</b><small>Jornada ${s.round} · ${esc(s.type)}</small></span></li>`).join('')}</ul>` : TE.empty('Sin sanciones a equipos.'), { src: 'off' }) +
      TE.section('Resultados administrativos', (ret.length ? `<p>${ret.map(t => esc(t.name)).join(', ')} se ha retirado: sus partidos se dan por ganados 3–0 al rival.</p>` : '') + `<ul class="rows">${adm.map(m => `<li><span class="grow">${esc(TE.short(m.home))} – ${esc(TE.short(m.away))}<small>Jornada ${m.round} · ${esc(m.admin_reason || '')}</small></span><b class="score">${m.hg != null ? `${m.hg}–${m.ag}` : '–'}</b></li>`).join('')}</ul><p class="note">Cuentan en la tabla, pero no para medir el nivel de los equipos.</p>`, { src: 'off' }) +
      TE.section('Cómo se deshacen los empates', `<ol class="crit">${tb.order.map(k => `<li>${names[k] || k}</li>`).join('')}</ol>${tb.confirmed ? '' : '<p class="note"><b>Orden provisional.</b> No hemos localizado el reglamento. Los dos primeros criterios coinciden con las clasificaciones oficiales de cuatro temporadas; el resto es lo habitual en las ligas españolas.</p>'}`));
  }
})();
