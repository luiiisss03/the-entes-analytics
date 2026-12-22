/* EQUIPOS — todo sobre un equipo, el rival o el nuestro. */
(function () {
  const TE = window.TE, { D, C, esc, pct, f1, ord } = TE;
  const S = { other: null };
  const TABS = [['', 'Resumen'], ['comparar', 'Cara a cara'], ['plantilla', 'Plantilla'], ['goles', 'Goles'], ['partidos', 'Partidos']];
  const per = (v, n) => n ? v / n : 0, cards = p => p.yellow + p.red;
  let cur, tab;

  TE.views.teams = function (slug, sub) {
    const nm = D.analysis.next_match, x = TE.teamBySlug(slug);
    const t = cur = x && TE.teams().includes(x) ? x : (nm ? nm.opponent : TE.teams().find(y => y !== TE.FOCUS));
    tab = TABS.some(([k]) => k === sub) ? sub : '';
    const r = TE.row(t), us = t === TE.FOCUS, base = `#/equipos/${TE.slug(t)}`;
    return `<header class="team-h">${TE.badge(t, 'xl')}<div class="grow"><h1>${esc(TE.short(t))}</h1>
        <p class="lede">${ord(r.pos)} con ${r.points} puntos · ${TE.plural(r.won, 'ganado', 'ganados')}, ${TE.plural(r.drawn, 'empatado', 'empatados')}, ${TE.plural(r.lost, 'perdido', 'perdidos')}${r.sanction ? ` · ${TE.sign(r.sanction)} por sanción` : ''}</p>${TE.drawn(t) ? '<p class="note">Escudo dibujado por nosotros, no es el oficial.</p>' : ''}</div>
        ${TE.pickBtn('tpick', 'Equipo', '<span>Cambiar de equipo</span>', 'swap')}</header>
      <nav class="subnav" aria-label="Secciones de ${esc(TE.short(t))}">${TABS.map(([k, l]) => `<a href="${base}${k ? '/' + k : ''}" ${k === tab ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>
      ${{ '': summary, plantilla: squad, goles: goals, partidos: matches, comparar: compare }[tab](t, us)}`;
  };
  TE.views.teams.after = function () {
    const go = s => { location.hash = `#/equipos/${s}${tab ? '/' + tab : ''}`; };
    TE.on('#tpick', 'click', () => TE.sheet({ title: 'Elige un equipo', items: TE.teamItems(cur), onPick: go }));
    TE.on('#opick', 'click', () => TE.sheet({ title: `Comparar a ${TE.short(cur)} con…`, items: TE.teamItems(other(cur), cur), onPick: s => { S.other = TE.teamBySlug(s); TE.render(true); TE.$('#opick').focus(); } }));
  };

  // ------------------------------------------------------------ resumen
  function summary(t, us) { return TE.cols(reading(t) + scorers(t), (us ? '' : duel(t)) + traits(t)); }

  function reading(t) {
    const x = TE.reading(t), li = (a, c) => `<ul class="reads ${c}">${a.map(o => `<li><b>${esc(o.txt)}</b><small>${esc(o.why)}</small></li>`).join('')}</ul>`;
    const g = x.filter(o => o.good), b = x.filter(o => !o.good), us = t === TE.FOCUS;
    return TE.section('Lo que hay que saber', x.length ? `${g.length ? `<h3>${us ? 'A favor' : 'Puntos fuertes'}</h3>${li(g, us ? 'pro' : 'con')}` : ''}${b.length ? `<h3>${us ? 'A mejorar' : 'Puntos débiles'}</h3>${li(b, us ? 'con' : 'pro')}` : ''}` : TE.empty('Ningún rasgo destaca con los datos que hay: está en la media de la liga en todo.'), { src: 'calc' });
  }

  /* Quién es, cuánto viene y cuánto marca: lo que hace falta para saber a quién nos vamos a encontrar. */
  function row(p, t, sh, extra = '') {
    const r = TE.runs(p, sh), say = r.away >= 2 ? `lleva ${r.away} sin venir` : r.scoring >= 2 ? `ha marcado en sus ${r.scoring} últimos` : '';
    return `<li><a class="rowlink" href="#/jugadores/${p.id}">${TE.shirt(p.dorsal, t)}<span class="grow">${esc(TE.person(p.name))}<small>${[`${p.apps} de ${TE.plural(p.team_matches, 'partido', 'partidos')}`, say, extra].filter(Boolean).join(' · ')}</small>${TE.strip(p, sh)}</span><span class="goals"><b>${p.goals}</b><small>${p.goals === 1 ? 'gol' : 'goles'}</small></span></a></li>`;
  }
  function scorers(t) {
    const ps = TE.players(t).filter(p => p.goals).sort((a, b) => b.goals - a.goals || b.gpm - a.gpm);
    const sh = TE.sheets(t);
    return TE.section('Quién marca y si suele venir', ps.length ? `<ul class="rows people">${ps.slice(0, 5).map(p => row(p, t, sh)).join('')}</ul><p class="note">${TE.stripNote}</p><a class="go" href="#/equipos/${TE.slug(t)}/plantilla">Ver la plantilla entera</a>` : TE.empty('Aún no hay goles en las actas.'), { src: 'off' });
  }

  function traits(t) {
    const us = t === TE.FOCUS;
    return TE.section('Cómo es', `<ul class="traits">${TE.TRAITS.map(tr => {
      const a = TE.trait(tr, t), b = us ? null : TE.trait(tr, TE.FOCUS); if (!a) return '';
      return `<li><span class="grow"><b>${tr.label}</b><small>${a.txt}</small></span><span class="lvl l${a.third}"><i></i><i></i><i></i><b>${a.word}</b><small>${ord(a.rank)} de ${a.n}${b ? ` · nosotros ${ord(b.rank)}` : ''}</small></span></li>`;
    }).join('')}</ul>`, { src: 'calc' });
  }

  function duel(t) {
    const ms = D.league.matches.filter(m => TE.isUs(m) && (m.home === t || m.away === t)).sort((a, b) => a.round - b.round);
    const body = ms.map(m => {
      const s = TE.side(m, TE.FOCUS), head = `<h3>Jornada ${m.round} · ${TE.date(m.date)}${m.time ? ', ' + m.time : ''}</h3>`;
      if (m.status === 'scheduled' && m.fc) return head + TE.wdl(s) + `<p class="note">Goles proyectados: ${f1(s.xf)} nuestros y ${f1(s.xa)} suyos.</p>`;
      if (m.hg != null) return head + `<p class="big"><b>${s.gf}–${s.ga}</b><span>${s.gf > s.ga ? 'Ganamos' : s.gf < s.ga ? 'Perdimos' : 'Empatamos'}${m.status === 'played' ? '' : ' (resultado administrativo)'}</span></p>${TE.report(m.id) ? `<a class="go" href="#/partido/${encodeURIComponent(m.id)}">Ver el informe</a>` : ''}`;
      return head + TE.empty('Pendiente de nueva fecha.');
    }).join('');
    const ahead = D.pred.ahead[t];
    return TE.section('Contra nosotros', body + (ahead != null ? `<p class="foot">Acabamos por delante de ellos en el <b>${TE.prob(ahead)}</b> de las simulaciones.</p>` : ''), { src: 'pred' });
  }

  // ------------------------------------------------------------ plantilla
  function squad(t) {
    const ps = TE.players(t).slice().sort((a, b) => b.apps - a.apps || b.goals - a.goals), n = ps[0] ? ps[0].team_matches : 0, su = TE.suspended(t), sq = TE.sheets(t).map(s => { const x = TE.side(s.m, t); return { round: s.round, n: s.who.size, gf: x.gf, ga: x.ga }; }); // los mismos partidos que la asistencia
    if (!ps.length) return TE.empty('Aún no hay actas con jugadores de este equipo.');
    const sh = TE.sheets(t), often = ps.filter(p => p.apps / p.team_matches >= 0.4), rare = ps.filter(p => !often.includes(p)), li = xs => `<ul class="rows people">${xs.map(p => row(p, t, sh, cards(p) ? TE.plural(cards(p), 'tarjeta', 'tarjetas') : '')).join('')}</ul>`;
    const core = ps.slice(0, 7), mx = Math.max(...sq.map(x => x.n), 7), avg = per(sq.reduce((a, x) => a + x.n, 0), sq.length);
    return `${TE.section('Los siete que más juegan', `<ul class="seven">${core.map(p => `<li><a href="#/jugadores/${p.id}">${TE.shirt(p.dorsal, t, 'big')}<b>${esc(TE.person(p.name).split(' ')[0])}</b><small>${p.apps} de ${p.team_matches}</small></a></li>`).join('')}</ul><p class="note">Por partidos en los que constan en el acta. La Federación no publica posiciones, suplentes ni cambios.</p>`, { src: 'calc', cls: 'wide' })}
      ${TE.cols(TE.section('Quién suele venir', `${li(often.length ? often : ps)}${often.length && rare.length ? TE.more(rare.length === 1 ? 'El otro, que ha venido poco' : `Los otros ${rare.length}, que han venido poco`, li(rare)) : ''}<p class="note">${TE.stripNote}</p>`, { src: 'calc' }),
      TE.section('Sancionados', su.length ? `<ul class="rows">${su.map(x => { const p = ps.find(y => y.name === x.name); return `<li>${TE.shirt(p ? p.dorsal : null, t)}<span class="grow">${esc(TE.person(x.name))}<small>${TE.ruling(x.text)}</small></span><b class="score">${TE.plural(x.pending_est, 'partido', 'partidos')}</b></li>`; }).join('')}</ul><p class="note">Pendientes estimados: la Federación no publica cuáles se han cumplido.</p>` : TE.empty('Nadie con partidos pendientes.'), { src: 'calc' }) +
      (sq.length ? TE.section('Cuántos van a cada partido', `<p class="big"><b>${f1(avg)}</b><span>jugadores de media</span></p><div class="vbars">${sq.map(x => `<div data-tip="Jornada ${x.round}: ${x.n} jugadores, ${x.gf}–${x.ga}"><b>${x.n}</b><i class="${x.gf > x.ga ? 'w' : x.gf < x.ga ? 'l' : 'd'}" style="height:${x.n / mx * 96}px"></i><small>J${x.round}</small></div>`).join('')}</div><p class="legend"><span><i class="w"></i>ganado</span><span><i class="d"></i>empatado</span><span><i class="l"></i>perdido</span></p><p class="note">Jugadores anotados en el acta de cada partido.</p>`, { src: 'calc' }) : ''))}`;
  }

  // ------------------------------------------------------------ goles
  function goals(t) {
    const a = TE.agg(t), r = D.reports?.teams[t]; if (!a) return TE.empty('Aún no hay actas suficientes de este equipo.');
    const B = D.analysis.team_agg.buckets, mx = Math.max(1, ...a.gf_bucket, ...a.ga_bucket), best = k => { const s = a[k].slice().sort((x, y) => y - x); return s[0] - s[1] >= 2 ? B[a[k].indexOf(s[0])] : null; }, bg = best('gf_bucket'), ba = best('ga_bucket'); // por un solo gol de diferencia no hay tramo que destacar
    const chart = `<div class="flow" role="img" aria-label="${B.map((b, i) => `Minuto ${b}: marca ${a.gf_bucket[i]} y encaja ${a.ga_bucket[i]}`).join('. ')}">${B.map((b, i) => `<div><span class="u"><b>${a.gf_bucket[i]}</b><i style="height:${a.gf_bucket[i] / mx * 88}px"></i></span><small>${b}</small><span class="d"><i style="height:${a.ga_bucket[i] / mx * 88}px"></i><b>${a.ga_bucket[i]}</b></span></div>`).join('')}</div>
      <p class="legend"><span><i class="g"></i>marca</span><span><i class="l"></i>encaja</span><span class="ends">minutos de partido</span></p>
      ${bg || ba ? `<p>${[bg && `Marca más en el tramo <b>${bg}</b>`, ba && `encaja más en el ${bg ? '' : 'tramo '}<b>${ba}</b>`].filter(Boolean).join(' y ').replace(/^e/, 'E')}.</p>` : ''}<p class="note">De ${a.matches_with_acta} partidos con datos en el acta.</p>`;
    const sf = a.scored_first, cf = a.conceded_first, line = (l, v, s) => `<div><dt>${l}${s ? `<small>${s}</small>` : ''}</dt><dd>${v}</dd></div>`, of = (x, n) => n ? `${x} de ${n}` : '—';
    const first = `<dl class="lines">${line('Marca el primer gol', of(sf.n, sf.n + cf.n), 'partidos')}${line('Gana cuando marca primero', of(sf.w, sf.n))}${line('Gana cuando encaja primero', of(cf.w, cf.n))}${r ? line('Remontadas', of(r.comebacks, r.trailed), `victorias tras ir perdiendo${r.best_comeback ? `, la mayor por ${r.best_comeback}` : ''}`) + line('Ventajas que se le escapan', of(r.lost_leads, r.led), 'no gana tras ir por delante') : ''}</dl>${r && r.n && r.n !== a.matches_with_acta ? `<p class="note">De ${r.n} partidos: aquí no cuentan los decididos en los despachos.</p>` : ''}`;
    const halves = r && r.n ? `<table class="compact halves"><thead><tr><th></th><th class="n">Marca</th><th class="n">Encaja</th></tr></thead><tbody>${['Primera parte', 'Segunda parte'].map((l, i) => `<tr><td>${l}</td><td class="n"><b>${f1(r.gf_half[i] / r.n)}</b></td><td class="n"><b>${f1(r.ga_half[i] / r.n)}</b></td></tr>`).join('')}</tbody></table><p class="note">Goles por partido. Primera parte: hasta el minuto ${D.reports.half}.</p>` : '';
    const sh = TE.sheets(t), ps = TE.players(t).filter(p => p.goals).sort((x, y) => y.goals - x.goals);
    return TE.cols(TE.section('Cuándo marca y cuándo encaja', chart, { src: 'calc' }) + (halves ? TE.section('Por partes', halves, { src: 'calc' }) : ''),
      TE.section('El primer gol y las remontadas', first, { src: 'calc' }) + TE.section('Todos sus goleadores', ps.length ? `<ul class="rows people">${ps.slice(0, 8).map(p => row(p, t, sh)).join('')}</ul>${ps.length > 8 ? TE.more(ps.length === 9 ? 'El otro goleador' : `Los otros ${ps.length - 8} goleadores`, `<ul class="rows people">${ps.slice(8).map(p => row(p, t, sh)).join('')}</ul>`) : ''}` : TE.empty('Sin goles en las actas.'), { src: 'off' }));
  }

  // ------------------------------------------------------------ partidos
  function matches(t) {
    const st = D.analysis.team_stats[t], fin = D.analysis.finishes[t] || [], next = D.league.matches.filter(m => m.status === 'scheduled' && (m.home === t || m.away === t)).sort((a, b) => a.round - b.round);
    const tier = [['alto', 'De arriba'], ['medio', 'De la zona media'], ['bajo', 'De abajo']].filter(([k]) => st.by_tier[k]).map(([k, l]) => { const x = st.by_tier[k]; return `<tr><td>${l}</td><td class="n">${x.n}</td><td class="n"><b>${f1(x.ppg)}</b></td><td class="n">${f1(x.gf)}</td><td class="n">${f1(x.ga)}</td></tr>`; }).join('');
    return TE.cols(TE.section('Resultados', TE.results(st.matches.slice().reverse(), t) + '<p class="note">Pulsa un partido para ver su informe.</p>', { src: 'off' }),
      TE.section('Lo que le queda', next.length ? `<ul class="rows">${next.slice(0, 5).map(m => `<li>${TE.badge(m.home === t ? m.away : m.home, 'sm')}<span class="grow">${TE.teamLink(m.home === t ? m.away : m.home)}<small>Jornada ${m.round} · ${TE.date(m.date)}</small></span>${m.fc ? `<span class="goals"><b>${TE.side(m, t).txt[0]}</b><small>de ganar</small></span>` : ''}</li>`).join('')}</ul>` : TE.empty('No le quedan partidos.'), { src: 'pred' }) +
      TE.section('Según a quién se enfrenta', `<table class="compact"><thead><tr><th>Rivales</th><th class="n">PJ</th><th class="n">Puntos</th><th class="n">Marca</th><th class="n">Encaja</th></tr></thead><tbody>${tier}</tbody></table><p class="note">Medias por partido, sin resultados administrativos.</p>`, { src: 'calc' }) +
      TE.section('Otras temporadas', `<ul class="rows">${fin.slice(0, -1).reverse().map(x => `<li><span class="grow">${x.season}</span><b class="score">${ord(x.pos)}, ${x.points} puntos</b></li>`).join('') || '<li>No jugó en este grupo.</li>'}</ul>`, { src: 'off' }));
  }

  // ------------------------------------------------------------ cara a cara
  const other = t => S.other && S.other !== t ? S.other : t === TE.FOCUS ? (D.analysis.next_match?.opponent || TE.teams().find(x => x !== t)) : TE.FOCUS;
  function compare(t) {
    const o = other(t), st = x => D.analysis.team_stats[x], ag = x => TE.agg(x), rp = x => D.reports?.teams[x];
    const per1 = (x, k, i) => rp(x)?.n ? rp(x)[k][i] / rp(x).n : null;
    const M = [['Puntos', x => TE.row(x).points, 0], ['Puntos en los últimos 5', x => st(x).form_pts, 0], ['Goles por partido', x => st(x).gf_pm, 1], ['Encajados por partido', x => st(x).ga_pm, 1, true],
      ['Goles en la 1.ª parte', x => per1(x, 'gf_half', 0), 1], ['Goles en la 2.ª parte', x => per1(x, 'gf_half', 1), 1], ['Encajados en la 1.ª parte', x => per1(x, 'ga_half', 0), 1, true], ['Encajados en la 2.ª parte', x => per1(x, 'ga_half', 1), 1, true],
      ['Goleadores distintos', x => ag(x)?.distinct_scorers, 0], ['Tarjetas por partido', x => ag(x) ? cards(ag(x)) / ag(x).matches_with_acta : null, 1, true]];
    const rows = M.map(([l, f, d, low]) => {
      const a = f(t), b = f(o); if (a == null || b == null) return '';
      const s = Math.abs(a) + Math.abs(b) || 1, eq = TE.dec(a, d) === TE.dec(b, d), w = !eq && (low ? a < b : a > b), v = (x, on) => `<b class="${on ? 'best' : ''}">${TE.dec(x, d)}</b>`;
      return `<li>${v(a, w)}<span>${l}</span>${v(b, !w && !eq)}<div aria-hidden="true"><i class="${w ? 'best' : ''}" style="width:${Math.abs(a) / s * 100}%"></i><i class="${!w && !eq ? 'best' : ''}" style="width:${Math.abs(b) / s * 100}%"></i></div></li>`;
    }).join('');
    const head = `<div class="vs-h"><a href="#/equipos/${TE.slug(t)}">${TE.badge(t, 'lg')}<b>${esc(TE.short(t))}</b></a><em>contra</em><button type="button" id="opick" aria-haspopup="dialog" aria-label="Comparar con otro equipo, ahora ${esc(TE.short(o))}">${TE.badge(o, 'lg')}<b>${esc(TE.short(o))}</b><span>Cambiar ${TE.ico('down')}</span></button></div>`;
    const us = [t, o].includes(TE.FOCUS), riv = t === TE.FOCUS ? o : t;
    const past = us ? (D.reports?.h2h[riv] || []).slice().reverse() : D.league.matches.filter(m => [m.home, m.away].includes(t) && [m.home, m.away].includes(o) && m.hg != null).map(m => ({ ...m, season: D.league.meta.season }));
    const tally = past.reduce((a, m) => { const x = us ? TE.FOCUS : t, d = (m.home === x ? 1 : -1) * (m.hg - m.ag); a[d > 0 ? 0 : d < 0 ? 2 : 1]++; return a; }, [0, 0, 0]);
    return `${head}${TE.cols(TE.section('Quién es mejor en qué', `<ul class="versus-l">${rows}</ul><p class="note">En dorado, el mejor de los dos en cada apartado.${rp(t)?.n && rp(o)?.n ? ` Los goles por parte salen de los partidos con goles en el acta (${rp(t).n} y ${rp(o).n}): por eso no suman justo los goles por partido.` : ''}</p>`, { src: 'calc' }),
      windows(t, o) + TE.section('Enfrentamientos', past.length ? `<p class="big"><b>${tally.join('–')}</b><span>${esc(TE.short(us ? TE.FOCUS : t))}: ganados, empatados y perdidos</span></p><ul class="rows">${past.map(x => `<li><span class="grow">${esc(TE.short(x.home))} – ${esc(TE.short(x.away))}<small>${x.season} · jornada ${x.round}</small></span><b class="score">${x.hg}–${x.ag}</b></li>`).join('')}</ul>` : TE.empty('Todavía no se han enfrentado en las temporadas que publica la Federación.'), { src: 'off' }))}`;
  }

  /* En qué tramo coincide que uno marca y el otro encaja. */
  function windows(t, o) {
    const a = TE.agg(t), b = TE.agg(o); if (!a || !b) return '';
    const B = D.analysis.team_agg.buckets, mix = (x, y) => B.map((_, i) => (x.gf_bucket[i] / x.matches_with_acta + y.ga_bucket[i] / y.matches_with_acta) / 2);
    const bars = (x, y) => { const v = mix(TE.agg(x), TE.agg(y)), mx = Math.max(...v, 0.01); return `<h3>Cuándo puede marcar ${esc(TE.short(x))}</h3><div class="vbars low">${v.map((q, j) => `<div><b>${f1(q)}</b><i class="${f1(q) === f1(mx) ? 'g' : ''}" style="height:${q / mx * 62}px"></i><small>${B[j]}</small></div>`).join('')}</div>`; };
    return TE.section('En qué minutos se decide', `${bars(t, o)}${bars(o, t)}<p class="note">Media entre lo que marca uno y lo que encaja el otro en cada tramo, en goles por partido. Son ${Math.min(a.matches_with_acta, b.matches_with_acta)} o más partidos de cada uno: una pista, no una certeza.</p>`, { src: 'calc' });
  }
})();
