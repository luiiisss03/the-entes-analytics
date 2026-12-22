/* RIVALES y NOSOTROS — la ficha de un equipo. Cada pestaña contesta a una sola pregunta. */
(function () {
  const TE = window.TE, { D, esc, f1, ord } = TE;
  const S = { other: null, by: 'apps' };
  const RIVAL = [['', 'Cómo juega'], ['jugadores', 'Jugadores'], ['nosotros', 'Contra nosotros'], ['comparar', 'Comparar'], ['goles', 'Goles'], ['partidos', 'Partidos']];
  const OURS = [['', 'Plantilla'], ['rachas', 'Rachas'], ['juego', 'Cómo somos'], ['goles', 'Goles']];
  const cards = p => p.yellow + p.red, opp = (m, t) => m.home === t ? m.away : m.home;
  let cur, tab;
  const record = r => `${ord(r.pos)} con ${r.points} puntos<br>${TE.plural(r.won, 'ganado', 'ganados')}, ${TE.plural(r.drawn, 'empate', 'empates')}, ${TE.plural(r.lost, 'perdido', 'perdidos')}${r.sanction ? ` · ${TE.sign(r.sanction)} por sanción` : ''}`;

  // ------------------------------------------------------------ nosotros
  TE.views.us = function (sub) {
    const t = cur = TE.FOCUS; tab = OURS.some(([k]) => k === sub) ? sub : '';
    return `<header class="team-h">${TE.badge(t, 'xl')}<div class="grow"><h1>${esc(TE.short(t))}</h1><p class="lede">${record(TE.row(t))}</p></div></header>${TE.tabs('Secciones de nuestro equipo', 'nosotros', OURS, tab)}
      ${{ '': () => squad(t), rachas: () => TE.streaks(t), juego: () => TE.cols(reading(t), traits(t) + before(t)), goles: () => goals(t) }[tab]()}`;
  };

  // ------------------------------------------------------------ rivales
  TE.views.rivals = function (slug, sub) {
    const x = slug && TE.teamBySlug(slug); if (!x || x === TE.FOCUS || !TE.teams().includes(x)) return grid();
    const t = cur = x, base = 'rivales/' + TE.slug(t); tab = RIVAL.some(([k]) => k === sub) ? sub : '';
    return `<header class="team-h">${TE.badge(t, 'xl')}<div class="grow"><h1>${esc(TE.short(t))}</h1><p class="lede">${record(TE.row(t))}</p></div><button type="button" class="round" id="tpick" aria-haspopup="dialog" aria-label="Cambiar de equipo">${TE.ico('swap')}</button></header>
      ${TE.tabs(`Secciones de ${esc(TE.short(t))}`, base, RIVAL, tab)}
      ${{ '': () => TE.cols(reading(t), traits(t)), jugadores: () => squad(t), nosotros: () => TE.cols(duel(t), past(TE.FOCUS, t)), comparar: () => compare(t), goles: () => goals(t), partidos: () => matches(t) }[tab]()}
      ${TE.drawn(t) ? '<p class="note">Escudo dibujado por nosotros, no es el oficial.</p>' : ''}`;
  };
  TE.views.us.after = TE.views.rivals.after = function () {
    TE.on('#tpick', 'click', () => TE.sheet({ title: 'Elige un rival', items: TE.teamItems(cur, TE.FOCUS), onPick: s => { location.hash = `#/rivales/${s}${tab ? '/' + tab : ''}`; } }));
    TE.on('#opick', 'click', () => TE.sheet({ title: `Comparar a ${TE.short(cur)} con…`, items: TE.teamItems(other(cur), cur), onPick: s => { S.other = TE.teamBySlug(s); TE.render(true); TE.$('#opick').focus(); } }));
    TE.onSeg('by', k => { S.by = k; TE.render(true); TE.$(`#by [data-k="${k}"]`).focus({ preventScroll: true }); });
  };
  /* Los escudos de todos, en el orden de la tabla, con el próximo rival delante. */
  function grid() {
    const nm = D.analysis.next_match, o = nm && nm.opponent, d = nm && TE.match(nm.match.id).date, rs = D.league.standings.filter(r => r.team !== TE.FOCUS && TE.teams().includes(r.team));
    const c = (r, big) => `<li class="${big ? 'first' : ''}"><a href="${TE.teamHref(r.team)}">${TE.badge(r.team, 'xl')}<span><b>${esc(TE.short(r.team))}</b><small>${ord(r.pos)} · ${TE.plural(r.points, 'punto', 'puntos')}</small>${big ? `<small class="tag">Próximo rival${d ? `, ${TE.date(d)}` : ''}</small>` : ''}</span></a></li>`;
    return `<h1>Rivales</h1><p class="lede">Toca un equipo para ver cómo juega, quién marca y cómo nos ha ido contra él.</p><ul class="crests">${o ? c(TE.row(o), true) : ''}${rs.filter(r => r.team !== o).map(r => c(r)).join('')}</ul>`;
  }

  // ------------------------------------------------------------ cómo juega
  const reading = TE.teamReading = function (t) {
    const x = TE.reading(t), li = (a, c) => `<ul class="reads ${c}">${a.map(o => `<li><b>${esc(o.txt)}</b><small>${esc(o.why)}</small></li>`).join('')}</ul>`;
    const g = x.filter(o => o.good), b = x.filter(o => !o.good), us = t === TE.FOCUS;
    return TE.section(us ? 'Nuestros puntos fuertes y débiles' : 'Lo que hay que saber', x.length ? `${g.length ? `<h3>${us ? 'A favor' : 'Puntos fuertes'}</h3>${li(g, us ? 'pro' : 'con')}` : ''}${b.length ? `<h3>${us ? 'A mejorar' : 'Puntos débiles'}</h3>${li(b, us ? 'con' : 'pro')}` : ''}` : TE.empty('Ningún rasgo destaca con los datos que hay: está en la media de la liga en todo.'), { src: 'calc' });
  };

  function traits(t) {
    const us = t === TE.FOCUS;
    return TE.section(us ? 'Cómo somos frente a la liga' : 'Cómo es', `<ul class="traits">${TE.TRAITS.map(tr => {
      const a = TE.trait(tr, t), b = us ? null : TE.trait(tr, TE.FOCUS); if (!a) return '';
      return `<li><span class="grow"><b>${tr.label}</b><small>${a.txt}</small></span><span class="lvl l${a.third}"><i></i><i></i><i></i><b>${a.word}</b><small>${ord(a.rank)} de ${a.n}${b ? ` · nosotros ${ord(b.rank)}` : ''}</small></span></li>`;
    }).join('')}</ul>`, { src: 'calc' });
  }

  /* Quién es, cuánto viene y cuánto marca: lo que hace falta para saber a quién nos vamos a encontrar. */
  function row(p, t, sh, extra = '') {
    const r = TE.runs(p, sh), say = r.away >= 2 ? `lleva ${r.away} sin venir` : r.scoring >= 2 ? `ha marcado en sus ${r.scoring} últimos` : '';
    return `<li><a class="rowlink" href="#/jugadores/${p.id}">${TE.shirt(p.dorsal, t)}<span class="grow">${esc(TE.person(p.name))}<small>${[`${p.apps} de ${TE.plural(p.team_matches, 'partido', 'partidos')}`, say, extra].filter(Boolean).join(' · ')}</small>${TE.strip(p, sh)}</span><span class="goals"><b>${p.goals}</b><small>${p.goals === 1 ? 'gol' : 'goles'}</small></span></a></li>`;
  }
  TE.teamScorers = function (t, n) {
    const ps = TE.players(t).filter(p => p.goals).sort((a, b) => b.goals - a.goals || b.gpm - a.gpm), sh = TE.sheets(t);
    return TE.section('Quién marca y si suele venir', ps.length ? `<ul class="rows people">${ps.slice(0, n).map(p => row(p, t, sh)).join('')}</ul><p class="note">${TE.stripNote}</p><a class="go" href="${TE.teamHref(t)}/jugadores">Ver la plantilla entera</a>` : TE.empty('Aún no hay goles en las actas.'), { src: 'off' });
  };

  // ------------------------------------------------------------ plantilla
  /* Una sola lista: por quién suele venir o por quién marca. Los sancionados, solo si los hay. */
  function squad(t) {
    const all = TE.players(t).slice(), sh = TE.sheets(t), goals = S.by === 'goals'; if (!all.length) return TE.empty('Aún no hay actas con jugadores de este equipo.');
    const ps = all.sort(goals ? (a, b) => b.goals - a.goals || b.gpm - a.gpm : (a, b) => b.apps - a.apps || b.goals - a.goals), main = goals ? ps.filter(p => p.goals) : ps.filter(p => p.apps / p.team_matches >= 0.4);
    const top = main.length ? main : ps, rest = ps.filter(p => !top.includes(p)), li = xs => `<ul class="rows people">${xs.map(p => row(p, t, sh, cards(p) ? TE.plural(cards(p), 'tarjeta', 'tarjetas') : '')).join('')}</ul>`;
    const more = rest.length ? TE.more(goals ? `Los ${rest.length} que no han marcado` : rest.length === 1 ? 'El otro, que ha venido poco' : `Los otros ${rest.length}, que han venido poco`, li(rest)) : '';
    return `<div class="tools">${TE.seg('by', [['apps', 'Quién viene'], ['goals', 'Quién marca']], S.by, 'Ordenar la plantilla')}</div>${TE.suspended(t).length ? TE.section('Sancionados', TE.banned([t]), { src: 'calc', cls: 'wide' }) : ''}
      ${TE.section(goals ? 'Goleadores' : 'Quién suele venir', `${li(top)}${more}<p class="note">${TE.stripNote} La Federación no publica posiciones, suplentes ni cambios.</p>`, { src: 'off' })}`;
  }

  // ------------------------------------------------------------ goles
  function goals(t) {
    const us = t === TE.FOCUS;
    const a = TE.agg(t), r = D.reports?.teams[t]; if (!a) return TE.empty('Aún no hay actas suficientes de este equipo.');
    const B = D.analysis.team_agg.buckets, mx = Math.max(1, ...a.gf_bucket, ...a.ga_bucket), best = k => { const s = a[k].slice().sort((x, y) => y - x); return s[0] - s[1] >= 2 ? B[a[k].indexOf(s[0])] : null; }, bg = best('gf_bucket'), ba = best('ga_bucket'); // por un solo gol de diferencia no hay tramo que destacar
    const chart = `<div class="flow" role="img" aria-label="${B.map((b, i) => `Minuto ${b}: marca ${a.gf_bucket[i]} y encaja ${a.ga_bucket[i]}`).join('. ')}">${B.map((b, i) => `<div><span class="u"><b>${a.gf_bucket[i]}</b><i style="height:${a.gf_bucket[i] / mx * 88}px"></i></span><small>${b}</small><span class="d"><i style="height:${a.ga_bucket[i] / mx * 88}px"></i><b>${a.ga_bucket[i]}</b></span></div>`).join('')}</div>
      <p class="legend"><span><i class="g"></i>${us ? 'marcamos' : 'marca'}</span><span><i class="l"></i>${us ? 'encajamos' : 'encaja'}</span><span class="ends">minutos de partido</span></p>
      ${bg || ba ? `<p>${[bg && `${us ? 'Marcamos' : 'Marca'} más en el tramo <b>${bg}</b>`, ba && `${us ? 'encajamos' : 'encaja'} más en el ${bg ? '' : 'tramo '}<b>${ba}</b>`].filter(Boolean).join(' y ').replace(/^e/, 'E')}.</p>` : ''}<p class="note">De ${a.matches_with_acta} partidos con datos en el acta.</p>`;
    const sf = a.scored_first, cf = a.conceded_first, line = (l, v, s) => `<div><dt>${l}${s ? `<small>${s}</small>` : ''}</dt><dd>${v}</dd></div>`, of = (x, n) => n ? `${x} de ${n}` : '—';
    const first = `<dl class="lines">${line(us ? 'Marcamos el primer gol' : 'Marca el primer gol', of(sf.n, sf.n + cf.n), 'partidos')}${line(us ? 'Ganamos cuando marcamos primero' : 'Gana cuando marca primero', of(sf.w, sf.n))}${line(us ? 'Ganamos cuando encajamos primero' : 'Gana cuando encaja primero', of(cf.w, cf.n))}${r ? line('Remontadas', of(r.comebacks, r.trailed), `victorias tras ir perdiendo${r.best_comeback ? `, la mayor por ${r.best_comeback}` : ''}`) + line(us ? 'Ventajas que se nos escapan' : 'Ventajas que se le escapan', of(r.lost_leads, r.led), us ? 'sin ganar tras ir por delante' : 'no gana tras ir por delante') : ''}</dl>${r && r.n && r.n !== a.matches_with_acta ? `<p class="note">De ${r.n} partidos: aquí no cuentan los decididos en los despachos.</p>` : ''}`;
    return TE.cols(TE.section(us ? 'Cuándo marcamos y encajamos' : 'Cuándo marca y cuándo encaja', chart, { src: 'calc' }), TE.section('El primer gol y las remontadas', first, { src: 'calc' }) + (us ? '' : windows(t, TE.FOCUS)));
  }

  // ------------------------------------------------------------ partidos
  function matches(t) {
    const st = D.analysis.team_stats[t], next = D.league.matches.filter(m => m.status === 'scheduled' && (m.home === t || m.away === t)).sort((a, b) => a.round - b.round);
    return TE.cols(TE.section('Resultados', TE.results(st.matches.slice().reverse(), t) + '<p class="note">Toca un partido para ver su informe.</p>', { src: 'off' }),
      TE.section('Lo que le queda', next.length ? `<ul class="rows">${next.slice(0, 5).map(m => `<li>${TE.badge(opp(m, t), 'sm')}<span class="grow">${TE.teamLink(opp(m, t))}<small>Jornada ${m.round} · ${TE.date(m.date)}</small></span>${m.fc ? `<span class="goals"><b>${TE.side(m, t).txt[0]}</b><small>de ganar</small></span>` : ''}</li>`).join('')}</ul>` : TE.empty('No le quedan partidos.'), { src: 'pred' }) + before(t));
  }
  function before(t) {
    const fin = (D.analysis.finishes[t] || []).slice(0, -1).reverse();
    return TE.section('Otras temporadas', fin.length ? `<ul class="rows">${fin.map(x => `<li><span class="grow">${x.season}</span><b class="score">${ord(x.pos)}, ${x.points} puntos</b></li>`).join('')}</ul>` : TE.empty('No jugó en este grupo.'), { src: 'off' });
  }

  // ------------------------------------------------------------ contra nosotros
  function duel(t) {
    const ms = D.league.matches.filter(m => TE.isUs(m) && (m.home === t || m.away === t)).sort((a, b) => a.round - b.round);
    const body = ms.map(m => {
      const s = TE.side(m, TE.FOCUS), head = `<h3>Jornada ${m.round} · ${TE.date(m.date)}${m.time ? ', ' + m.time : ''}</h3>`;
      if (m.status === 'scheduled' && m.fc) return head + TE.wdl(s) + `<a class="go" href="#/partido/${encodeURIComponent(m.id)}">Ver la previa</a>`;
      if (m.hg != null) return head + `<p class="big"><b>${s.gf}–${s.ga}</b><span>${s.gf > s.ga ? 'Ganamos' : s.gf < s.ga ? 'Perdimos' : 'Empatamos'}${m.status === 'played' ? '' : ' (resultado administrativo)'}</span></p>${TE.report(m.id) ? `<a class="go" href="#/partido/${encodeURIComponent(m.id)}">Ver el informe</a>` : ''}`;
      return head + TE.empty('Pendiente de nueva fecha.');
    }).join('');
    return TE.section('Esta temporada', body || TE.empty('No hay partidos entre los dos en el calendario.'), { src: 'pred' });
  }

  // ------------------------------------------------------------ comparar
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
    const head = `<div class="vs-h"><a href="${TE.teamHref(t)}">${TE.badge(t, 'lg')}<b>${esc(TE.short(t))}</b></a><em>contra</em><button type="button" id="opick" aria-haspopup="dialog" aria-label="Comparar con otro equipo, ahora ${esc(TE.short(o))}">${TE.badge(o, 'lg')}<b>${esc(TE.short(o))}</b><span>Cambiar ${TE.ico('down')}</span></button></div>`;
    const same = [t, o].includes(TE.FOCUS), num = rp(t)?.n && rp(o)?.n ? ` Los goles por parte salen de los partidos con goles en el acta (${rp(t).n} y ${rp(o).n}): por eso no suman justo los goles por partido.` : '';
    return head + TE.section('Quién es mejor en qué', `<ul class="versus-l">${rows}</ul><p class="note">En dorado, el mejor de los dos en cada apartado.${num}</p>`, { src: 'calc' }) + (same ? '' : `<div class="gap">${past(t, o)}</div>`);
  }
  /* Resultados entre dos equipos: con nosotros, de todas las temporadas publicadas. */
  function past(t, o) {
    const us = t === TE.FOCUS || o === TE.FOCUS, ref = us ? TE.FOCUS : t, riv = t === ref ? o : t;
    const ms = us ? (D.reports?.h2h[riv] || []).slice().reverse() : D.league.matches.filter(m => [m.home, m.away].includes(t) && [m.home, m.away].includes(o) && m.hg != null).map(m => ({ ...m, season: D.league.meta.season }));
    const tally = ms.reduce((a, m) => { const d = (m.home === ref ? 1 : -1) * (m.hg - m.ag); a[d > 0 ? 0 : d < 0 ? 2 : 1]++; return a; }, [0, 0, 0]);
    return TE.section('Enfrentamientos', ms.length ? `<p class="big"><b>${tally.join('–')}</b><span>${us ? 'ganados, empatados y perdidos por nosotros' : `${esc(TE.short(ref))}: ganados, empatados y perdidos`}</span></p><ul class="rows">${ms.map(x => `<li><span class="grow">${esc(TE.short(x.home))} – ${esc(TE.short(x.away))}<small>${x.season} · jornada ${x.round}</small></span><b class="score">${x.hg}–${x.ag}</b></li>`).join('')}</ul>` : TE.empty('Todavía no se han enfrentado en las temporadas que publica la Federación.'), { src: 'off' });
  }

  /* En qué tramo coincide que uno marca y el otro encaja. */
  function windows(t, o) {
    const a = TE.agg(t), b = TE.agg(o); if (!a || !b) return '';
    const B = D.analysis.team_agg.buckets, mix = (x, y) => B.map((_, i) => (x.gf_bucket[i] / x.matches_with_acta + y.ga_bucket[i] / y.matches_with_acta) / 2);
    const bars = (x, y) => { const v = mix(TE.agg(x), TE.agg(y)), mx = Math.max(...v, 0.01); return `<h3>Cuándo puede marcar ${esc(TE.short(x))}</h3><div class="vbars low">${v.map((q, j) => `<div><b>${f1(q)}</b><i class="${f1(q) === f1(mx) ? 'g' : ''}" style="height:${q / mx * 62}px"></i><small>${B[j]}</small></div>`).join('')}</div>`; };
    return TE.section('En qué minutos se decide', `${bars(t, o)}${bars(o, t)}<p class="note">Media entre lo que marca uno y lo que encaja el otro en cada tramo, en goles por partido. Son ${Math.min(a.matches_with_acta, b.matches_with_acta)} o más partidos de cada uno: una pista, no una certeza.</p>`, { src: 'calc' });
  }
})();
