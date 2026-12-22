/* LIGA — clasificación (oficial, prevista, forma y nivel), calendario y sanciones. */
(function () {
  const TE = window.TE, { D, C, esc, pct, f1, ord } = TE;
  const S = { tab: 'tabla', mode: 'oficial', round: null, vs: null };

  TE.views.league = function (tab) {
    if (['tabla', 'calendario', 'sanciones'].includes(tab)) S.tab = tab; else S.tab = 'tabla';
    const tabs = [['tabla', 'Clasificación'], ['calendario', 'Calendario'], ['sanciones', 'Sanciones']];
    return `<div class="page"><div><h1>Liga</h1><p class="lede">${esc(D.league.meta.competition.name)} · jornada ${D.league.meta.last_round} de ${D.league.meta.rounds}</p></div></div>
      <nav class="subnav" aria-label="Secciones de la liga">${tabs.map(([k, l]) => `<a href="#/liga/${k}" ${S.tab === k ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
      ${{ tabla, calendario, sanciones }[S.tab]()}`;
  };
  TE.views.league.after = function () {
    TE.on('#vpick', 'click', () => TE.sheet({ title: 'Comparar nuestro camino con…', items: TE.teamItems(versus(), TE.FOCUS), onPick: s => { S.vs = TE.teamBySlug(s); TE.render(true); TE.$('#vpick').focus({ preventScroll: true }); } }));
    TE.onSeg('mode', k => { S.mode = k; TE.render(true); TE.$(`#mode [data-k="${k}"]`).focus(); });
    TE.onRounds('rsel', r => { S.round = r; TE.render(true); TE.$(`#rsel [data-k="${r}"]`).focus({ preventScroll: true }); });
  };

  // ---- clasificación
  function tabla() {
    const modes = [['oficial', 'Oficial'], ['prevista', 'Prevista'], ['forma', 'Forma'], ['nivel', 'Nivel']];
    return `<div class="tools">${TE.seg('mode', modes, S.mode, 'Tipo de clasificación')}</div>${{ oficial, prevista, forma, nivel }[S.mode]()}`;
  }
  const table = (head, rows, note) => `<div class="scroll"><table class="league"><thead><tr><th class="n">#</th><th>Equipo</th>${head.map(([l, w]) => `<th class="n ${w ? 'wide-only' : ''}">${l}</th>`).join('')}</tr></thead><tbody>${rows}</tbody></table></div><p class="note">${note}</p>`;
  const tr = (i, t, cells) => `<tr class="${t === TE.FOCUS ? 'me' : ''} ${i === 3 ? 'cut' : ''}"><td class="pos">${i}</td><td><span class="who">${TE.badge(t, 'sm')}${TE.teamLink(t)}</span></td>${cells.map(([v, w]) => `<td class="n ${w ? 'wide-only' : ''}">${v}</td>`).join('')}</tr>`;

  function oficial() {
    const bad = D.league.integrity.mismatched_teams, sanc = D.league.standings.filter(s => s.sanction);
    return TE.section('Clasificación oficial', table([['PJ'], ['G', 1], ['E', 1], ['P', 1], ['GF', 1], ['GC', 1], ['Dif.'], ['Últimos cinco', 1], ['Puntos']],
      D.league.standings.map(s => tr(s.pos, s.team, [[s.played], [s.won, 1], [s.drawn, 1], [s.lost, 1], [s.gf, 1], [s.ga, 1], [TE.sign(s.gf - s.ga)], [TE.form(D.analysis.team_stats[s.team]?.form || []), 1], [`<b>${s.points}</b>`]])).join(''),
      `${sanc.length ? `Puntos descontados por sanción: ${sanc.map(s => `${esc(TE.short(s.team))} ${TE.sign(s.sanction)}`).join(', ')}. ` : ''}${bad.length ? `Atención: nuestro recuento no cuadra con el oficial en ${bad.map(t => esc(TE.short(t))).join(', ')}.` : 'Comprobada: coincide con el recuento de todos los resultados.'}`), { src: 'off', cls: 'wide' }) + path();
  }

  /* Puesto jornada a jornada: nosotros y otro equipo; el resto, de fondo. */
  const versus = () => { if (S.vs) return S.vs; const xs = D.league.standings.map(s => s.team).filter(t => TE.teams().includes(t)), i = xs.indexOf(TE.FOCUS); return xs[i > 0 ? i - 1 : 1]; };
  function path() {
    const E = D.league.evolution || {}, v = versus(), n = TE.teams().length, us = E[TE.FOCUS] || []; if (us.length < 2) return '';
    const line = (t, o) => ({ name: TE.code(t), points: E[t].map(x => ({ x: x.r, y: x.pos, tip: `${TE.short(t)}, jornada ${x.r}: ${ord(x.pos)} con ${TE.plural(x.pts, 'punto', 'puntos')}` })), ...o }), many = us.length > 16;
    const rest = Object.keys(E).filter(t => t !== v && t !== TE.FOCUS).map(t => line(t, { color: 'var(--surface-3)', width: 1.5, label: false, dots: false }));
    const best = Math.min(...us.map(x => x.pos)), worst = Math.max(...us.map(x => x.pos));
    return TE.section('El puesto, jornada a jornada', `<p>${best === worst ? `Siempre hemos sido ${ord(best)}` : `Nuestro mejor puesto ha sido el ${ord(best)} y el peor, el ${ord(worst)}`}. Ahora somos ${ord(us[us.length - 1].pos)}.</p>
      <div class="legend"><span><i class="us"></i>${esc(TE.short(TE.FOCUS))}</span><span><i class="them"></i>${esc(TE.short(v))}</span><span><i style="background:var(--surface-3)"></i>los demás</span></div>
      ${C.lines([...rest, line(v, { color: 'var(--them)', width: 3, dots: !many }), line(TE.FOCUS, { color: 'var(--us)', width: 3, dots: !many })], { width: TE.chartW(false) - (TE.wide() ? 44 : 32), height: TE.wide() ? 330 : 270, pr: 42, invert: true, ymin: 1, ymax: n, yticks: [1, 3, 6, 9, 12, n].filter((y, i, a) => a.indexOf(y) === i && y <= n), yfmt: ord, xfmt: x => 'J' + x, band: [0.6, 3.4], label: `Nuestro puesto tras cada jornada: ${us.map(x => ord(x.pos)).join(', ')}. ${TE.short(v)}: ${E[v].map(x => ord(x.pos)).join(', ')}` })}
      ${TE.pickBtn('vpick', 'Comparar con', `${TE.badge(v, 'sm')}<span>${esc(TE.short(v))}</span>`)}<p class="note">La franja es el podio. Los puestos se reconstruyen con los resultados que hoy son oficiales, sanciones incluidas.</p>`, { src: 'calc', cls: 'wide' });
  }
  function prevista() {
    const n = TE.teams().length;
    return TE.section('Cómo acabaría la liga', table([['Puntos'], ['Entre (90 %)', 1], ['Título'], ['Podio']],
      D.pred.table.map((r, i) => tr(i + 1, r.team, [[`<b>${Math.round(r.exp_pts)}</b>`], [`${Math.round(r.pts_q[0])}–${Math.round(r.pts_q[4])}`, 1], [TE.prob(r.p_title)], [TE.prob(r.p_podium)]])).join(''),
      `Media de ${D.pred.n_sims.toLocaleString('es-ES')} simulaciones de lo que queda de liga. La columna del título suma 100 % y la del podio 300 %, porque hay tres plazas.`) +
      TE.more('Probabilidad de cada puesto', `<div class="scroll">${C.heat(D.pred.table.map(r => ({ label: TE.short(r.team), values: r.pos_probs, strong: r.team === TE.FOCUS })), Array.from({ length: n }, (_, i) => String(i + 1)), { cell: 44, labelWidth: 150, tip: (r, j, v) => `${r.label}, ${ord(j + 1)}: ${pct(v, 1)}`, cellText: v => v >= 0.05 ? Math.round(v * 100) : '', label: 'Probabilidad de cada puesto final por equipo' })}</div><p class="note">En %. Solo se escriben las casillas del 5 % o más.</p>`), { src: 'pred', cls: 'wide' }) + record();
  }

  /* ¿Se puede fiar uno del modelo? Lo que dijo, frente a lo que pasó. */
  TE.record = function () {
    const xs = Object.entries(D.history?.matches?.matches || {}).map(([id, x]) => ({ id, ...x })), done = xs.filter(x => x.o != null && TE.match(x.id)), live = done.filter(x => x.source === 'en vivo');
    const hit = a => a.filter(x => x.hit).length, top = x => Math.max(...x.p), band = (l, a, b) => { const y = done.filter(x => top(x) >= a && top(x) < b); return { l, n: y.length, hit: hit(y) }; };
    return { n: done.length, hit: hit(done), home: done.filter(x => x.o === 0).length, live: live.length, liveHit: hit(live), first: Math.min(...xs.filter(x => x.source === 'en vivo').map(x => x.round)),
      bands: [band('Más del 70 %', 0.7, 2), band('Entre el 50 y el 70 %', 0.5, 0.7), band('Menos del 50 %', 0, 0.5)].filter(x => x.n), odd: done.slice().sort((a, b) => a.p[a.o] - b.p[b.o]).slice(0, 3) };
  };
  function record() {
    const R = TE.record(); if (R.n < 10) return '';
    const live = R.live ? `De los hechos antes de jugar, ha acertado <b>${R.liveHit} de ${R.live}</b>.` : isFinite(R.first) ? `Los pronósticos hechos antes de jugar empiezan a contar en la jornada ${R.first}.` : '';
    return TE.cols(TE.section('¿Acierta el modelo?', `<p class="big"><b>${R.hit} de ${R.n}</b><span>veces ganó su favorito, el ${pct(R.hit / R.n)}</span></p><p>Apostando siempre por el equipo de casa habrían sido ${R.home}. ${live}</p>
      <table class="compact"><thead><tr><th>Si el favorito tenía</th><th class="n">Partidos</th><th class="n">Ganó</th></tr></thead><tbody>${R.bands.map(b => `<tr><td>${b.l}</td><td class="n">${b.n}</td><td class="n"><b>${pct(b.hit / b.n)}</b></td></tr>`).join('')}</tbody></table>
      <p class="note">${R.live === R.n ? 'Todos los pronósticos se hicieron antes de jugar.' : 'Los partidos ya jugados se han calculado después, usando solo lo que se sabía antes de cada jornada.'}</p>`, { src: 'calc' }),
      TE.section('Las mayores sorpresas', `<ul class="rows">${R.odd.map(x => { const m = TE.match(x.id); return `<li>${TE.matchLink(m, `<span class="grow">${esc(TE.short(m.home))} – ${esc(TE.short(m.away))}<small>Jornada ${m.round} · ${x.o === 1 ? 'el empate' : 'esa victoria'} tenía un ${TE.pcts(x.p)[x.o]}</small></span><b class="score">${m.hg}–${m.ag}</b>${TE.report(m.id) ? TE.ico('right') : ''}`, 'rowlink')}</li>`; }).join('')}</ul>`, { src: 'calc' }));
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
  function odds(m) {
    const t = TE.pcts(m.fc.p), mx = Math.max(...m.fc.p);
    return `<div class="odds" role="img" aria-label="Gana ${esc(TE.short(m.home))} ${t[0]}, empate ${t[1]}, gana ${esc(TE.short(m.away))} ${t[2]}"><div>${m.fc.p.map(p => `<i style="flex:${p}" class="${p === mx ? 'fav' : ''}"></i>`).join('')}</div>${t.map((x, i) => `<span class="${m.fc.p[i] === mx ? 'fav' : ''}">${i === 1 ? 'Empate ' : ''}<b>${x}</b></span>`).join('')}</div>`;
  }
  function calendario() {
    const rs = [...new Set(D.league.matches.map(m => m.round))].sort((a, b) => a - b);
    if (S.round == null) S.round = Math.min(D.league.meta.last_round + 1, rs[rs.length - 1]);
    const ms = D.league.matches.filter(m => m.round === S.round).sort((a, b) => ((a.date || '9') + (a.time || '99')).localeCompare((b.date || '9') + (b.time || '99')));
    const why = m => m.status === 'fixed' ? 'Rival retirado' : m.status === 'void' ? 'Sin resultado oficial' : m.status === 'admin' ? 'Resultado administrativo' : m.admin_reason && m.status === 'scheduled' ? m.admin_reason : '';
    const row = m => `<li class="fx ${TE.isUs(m) ? 'me' : ''}"><a class="h team" href="#/equipos/${TE.slug(m.home)}">${esc(TE.short(m.home))}${TE.badge(m.home, 'sm')}</a><b class="s">${m.hg != null ? (TE.report(m.id) ? `<a href="#/partido/${encodeURIComponent(m.id)}" aria-label="Informe: ${m.hg} a ${m.ag}">${m.hg}–${m.ag}</a>` : `${m.hg}–${m.ag}`) : m.time || '–'}</b><a class="team" href="#/equipos/${TE.slug(m.away)}">${TE.badge(m.away, 'sm')}${esc(TE.short(m.away))}</a>
      <small>${[TE.date(m.date), m.venue && esc(m.venue), esc(why(m))].filter(Boolean).join(' · ')}</small>
      ${m.fc && m.status === 'scheduled' ? `${odds(m)}` : ''}</li>`;
    return `${TE.rounds('rsel', rs, S.round)}
      <ul class="fixtures">${ms.map(row).join('')}</ul>${ms.some(m => m.fc && m.status === 'scheduled') ? '<p class="note">Bajo cada partido, lo que da el modelo a la victoria de cada equipo y al empate.</p>' : ms.some(m => TE.report(m.id)) ? '<p class="note">Pulsa un marcador para ver el informe del partido.</p>' : ''}`;
  }

  // ---- sanciones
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
    return TE.cols(TE.section('Quién no puede jugar', (now.length ? who(now) : TE.empty('Nadie con partidos pendientes.')) + (done.length ? TE.more(done.length === 1 ? 'Una sanción ya cumplida' : `${done.length} sanciones ya cumplidas`, who(done)) : '') + '<p class="note">Partidos pendientes estimados: contamos los que ha jugado su equipo desde la sanción.</p>', { src: 'calc' }),
      TE.section('Sanciones a equipos', cs.length ? `<ul class="rows">${cs.map(s => `<li><span class="grow"><b>${esc(TE.short(s.team))}</b><small>Jornada ${s.round} · ${esc(s.type)}</small></span></li>`).join('')}</ul>` : TE.empty('Sin sanciones a equipos.'), { src: 'off' }) +
      TE.section('Resultados administrativos', (rest.length ? off(rest) : '') + (ret.length ? `<p class="foot">${ret.map(t => esc(t.short)).join(', ')} se ha retirado: sus partidos se dan por ganados 3–0 al rival.</p>${out.length ? TE.more(`Sus ${out.length} partidos`, off(out)) : ''}` : '') + (adm.length ? '' : TE.empty('Ninguno.')) + `<p class="note">Cuentan en la tabla, pero no para medir el nivel de los equipos.</p>`, { src: 'off' }) +
      TE.section('Cómo se deshacen los empates', `<ol class="crit">${tb.order.map(k => `<li>${names[k] || k}</li>`).join('')}</ol>${tb.confirmed ? '' : '<p class="note"><b>Orden provisional.</b> No hemos localizado el reglamento. Los dos primeros criterios coinciden con las clasificaciones oficiales de cuatro temporadas; el resto es lo habitual en las ligas españolas.</p>'}`));
  }
})();
