/* EQUIPO — la misma ficha para todos, THE ENTES incluido. */
(function () {
  const TE = window.TE, { D, C, esc, f1, ord } = TE;
  const S = { other: null, by: 'apps' };
  const TABS = [['', 'Resumen'], ['plantilla', 'Plantilla'], ['partidos', 'Partidos'], ['goles', 'Goles']];
  const cards = p => p.yellow + p.red, st = t => D.analysis.team_stats[t], per = (t, k, i) => { const r = D.reports?.teams[t]; return r?.n ? r[k][i] / r.n : null; };
  let cur, tab;

  TE.views.team = function (slug, sub) {
    const t = cur = TE.teamBySlug(slug); tab = TABS.some(([k]) => k === sub) ? sub : '';
    if (!t || !TE.teams().includes(t)) return `<h1>Equipo no encontrado</h1><p><a class="go" href="#/liga">Ver todos los equipos</a></p>`;
    const r = TE.row(t);
    return TE.head({ up: '#/liga', icon: TE.badge(t, 'lg'), title: esc(TE.short(t)), sub: `${ord(r.pos)} · ${r.points} puntos · ${r.won} G, ${r.drawn} E, ${r.lost} P${r.sanction ? ` · ${TE.sign(r.sanction)} por sanción` : ''}`, right: `<button type="button" class="ib" id="tpick" aria-haspopup="dialog" aria-label="Cambiar de equipo">${TE.ico('swap')}</button>` })
      + TE.tabs(`Secciones de ${esc(TE.short(t))}`, 'equipo/' + TE.slug(t), TABS, tab) + { '': summary, plantilla: squad, partidos: matches, goles: goals }[tab](t);
  };
  TE.views.team.after = function () {
    TE.on('#tpick', 'click', () => TE.sheet({ title: 'Elige un equipo', items: TE.teamItems(cur), onPick: s => { location.hash = `#/equipo/${s}${tab ? '/' + tab : ''}`; } }));
    TE.on('#opick', 'click', () => TE.sheet({ title: `Comparar a ${TE.short(cur)} con…`, items: TE.teamItems(other(cur), cur), onPick: s => { S.other = TE.teamBySlug(s); TE.render(true); TE.$('#opick').focus({ preventScroll: true }); } }));
    TE.onSeg('by', k => { S.by = k; TE.render(true); TE.$(`#by [data-k="${k}"]`).focus({ preventScroll: true }); });
  };
  /* Con quién se compara: por defecto, un rival con nosotros y nosotros con el próximo rival. */
  const other = t => S.other && S.other !== t ? S.other : t === TE.FOCUS ? (D.analysis.next_match?.opponent || TE.teams().find(x => x !== t)) : TE.FOCUS;
  const picker = o => `<button type="button" class="pickbtn mini" id="opick" aria-haspopup="dialog" aria-label="Comparar con otro equipo, ahora ${esc(TE.short(o))}">${TE.badge(o, 'sm')}Cambiar${TE.ico('down')}</button>`;

  // ------------------------------------------------------------ resumen
  function summary(t) {
    const o = other(t);
    return TE.cols(TE.section('Comparado con otro equipo', TE.cmp(t, o) + '<p class="note">Al lado de cada dato, el puesto que da en la liga: verde entre los mejores y rojo entre los peores.</p>', { side: picker(o) }),
      TE.section('Lo que más destaca', TE.reads(t), { src: 'calc' }) + (t === TE.FOCUS ? '' : duel(t)) + seasons(t)) + (TE.drawn(t) ? '<p class="note">Escudo dibujado por nosotros, no es el oficial.</p>' : '');
  }
  const DATA = {
    nivel: ['Nivel según el modelo', t => D.analysis.ranks.overall[t], null, true], puntos: ['Puntos', t => TE.row(t).points, 0], forma: ['Puntos en los últimos 5', t => st(t).form_pts, 0],
    gf: ['Goles por partido', t => st(t).gf_pm, 1], ga: ['Encajados por partido', t => st(t).ga_pm, 1, true],
    gf1: ['Marca en la 1.ª parte', t => per(t, 'gf_half', 0), 1], ga1: ['Encaja en la 1.ª parte', t => per(t, 'ga_half', 0), 1, true], gf2: ['Marca en la 2.ª parte', t => per(t, 'gf_half', 1), 1], ga2: ['Encaja en la 2.ª parte', t => per(t, 'ga_half', 1), 1, true],
    marcan: ['Goleadores distintos', t => TE.agg(t)?.distinct_scorers, 0], tarjetas: ['Tarjetas por partido', t => { const a = TE.agg(t); return a ? cards(a) / a.matches_with_acta : null; }, 1, true],
  };
  /* Dos equipos dato a dato, cada uno con su puesto en la liga. */
  TE.cmp = function (a, b, keys = Object.keys(DATA)) {
    const all = TE.teams(), cell = (t, [, f, d, low]) => { const v = f(t); if (v == null) return '– <span class="rk"></span>'; const xs = all.map(f).filter(x => x != null), r = 1 + xs.filter(x => low ? x < v : x > v).length; return `${d == null ? '' : `<b>${TE.dec(v, d)}</b> `}<span class="rk l${r <= xs.length / 3 ? 0 : r <= xs.length * 2 / 3 ? 1 : 2}">${ord(r)}</span>`; };
    return `<table class="t low cmp"><thead><tr><th><span class="sr">Dato</span></th><th>${esc(TE.short(a))}</th><th>${esc(TE.short(b))}</th></tr></thead><tbody>${keys.map(k => `<tr><td>${DATA[k][0]}</td><td>${cell(a, DATA[k])}</td><td>${cell(b, DATA[k])}</td></tr>`).join('')}</tbody></table>`;
  };
  /* Rasgos en una línea: más lo que hace bien, menos lo que hace mal. Cada uno con la cifra que lo sostiene. */
  TE.reads = t => { const x = TE.reading(t).sort((a, b) => b.good - a.good); return x.length ? `<ul class="reads">${x.map(o => `<li><i class="${o.good ? '' : 'no'}" role="img" aria-label="${o.good ? 'A favor' : 'En contra'}">${o.good ? '+' : '−'}</i><span><b>${esc(o.txt)}</b> <small>${esc(o.why)}</small></span></li>`).join('')}</ul>` : TE.empty('Está en la media de la liga en todo.'); };

  /* Contra nosotros: los de esta temporada y los anteriores. */
  function duel(t) {
    const ms = D.league.matches.filter(m => TE.isUs(m) && (m.home === t || m.away === t) && m.status === 'scheduled').sort((a, b) => a.round - b.round), past = (D.reports?.h2h[t] || []).slice().reverse(), n = [0, 0, 0];
    past.forEach(p => { n['GEP'.indexOf(TE.res(TE.side(p, TE.FOCUS)))]++; });
    const li = [...ms.map(m => `<li><span class="grow">Jornada ${m.round} <small>· ${TE.date(m.date)}</small></span>${m.fc ? `<small>ganamos</small><b class="score">${TE.side(m, TE.FOCUS).txt[0]}</b>` : ''}<a class="go" href="#/partido/${encodeURIComponent(m.id)}">Previa</a></li>`),
      ...past.map(p => { const s = TE.side(p, TE.FOCUS), m = p.season === D.league.meta.season && TE.matchOf(TE.FOCUS, p); return `<li><span class="grow">${p.season} <small>· jornada ${p.round}</small></span><b class="score">${s.gf}–${s.ga}</b>${TE.f(TE.res(s))}${m && TE.report(m.id) ? `<a class="go" href="#/partido/${encodeURIComponent(m.id)}">Informe</a>` : ''}</li>`; })];
    return TE.section('Contra nosotros', li.length ? `<ul class="rows">${li.join('')}</ul>${past.length ? '<p class="note">Primero nuestros goles.</p>' : ''}` : TE.empty('Nunca hemos jugado contra ellos.'), { side: past.length ? `<span class="src">${n[0]} G, ${n[1]} E, ${n[2]} P para nosotros</span>` : '' });
  }

  /* Cómo iba a estas alturas en otras temporadas y cómo acabó. */
  function seasons(t) {
    const fin = (D.analysis.finishes[t] || []).slice().reverse(), pace = D.analysis.pace?.teams?.[t], at = s => pace?.find(x => x.season === s); if (fin.length < 2) return '';
    const v = x => x ? `<b>${x.points}</b> <span class="rk">${x.pos ? ord(x.pos) : ''}</span>` : '– <span class="rk"></span>', now = D.league.meta.season;
    return TE.section('Otras temporadas', `<table class="t low"><thead><tr><th>Temporada</th>${pace ? `<th class="n">Jornada ${D.analysis.pace.round}</th>` : ''}<th class="n">Al final</th></tr></thead><tbody>${fin.map(x => `<tr class="${x.season === now ? 'me' : ''}"><td>${x.season}</td>${pace ? `<td class="n">${v(x.season === now ? x : at(x.season))}</td>` : ''}<td class="n">${x.season === now ? (pace ? v() : `hoy, ${v(x)}`) : v(x)}</td></tr>`).join('')}</tbody></table><p class="note">Puntos y puesto.${pace ? ` Los de la jornada ${D.analysis.pace.round} salen de sumar resultados; si la suma no cuadra con los puntos oficiales de esa temporada, no se da.` : ''}</p>`, { src: pace ? 'calc' : 'off' });
  }

  // ------------------------------------------------------------ plantilla
  TE.squadTable = function (ps, t, extra) {
    const sh = TE.sheets(t);
    return `<table class="t"><thead><tr><th>Jugador</th><th>Últimos 10</th><th class="n" aria-label="Partidos jugados">PJ</th><th class="n">Goles</th>${extra ? '<th class="n narrow">Tarj.</th>' : ''}</tr></thead><tbody>${ps.map(p => `<tr class="tap"><td><a class="who" href="#/jugadores/${p.id}">${TE.shirt(p.dorsal, t)}<span>${esc(TE.person(p.name))}</span></a></td><td>${TE.strip(p, sh)}</td><td class="n">${p.apps}</td><td class="n"><b>${p.goals || '–'}</b></td>${extra ? `<td class="n narrow">${cards(p) || '–'}</td>` : ''}</tr>`).join('')}</tbody></table>
      <p class="legend"><span><i class="us"></i>marcó</span><span><i class="key" style="background:var(--text-3)"></i>vino</span><span><i class="key" style="box-shadow:inset 0 0 0 1px var(--text-3)"></i>no consta</span></p>`;
  };
  /* Una sola lista: por quién suele venir o por quién marca. Los sancionados, delante y solo si los hay. */
  function squad(t) {
    const goals = S.by === 'goals', ps = TE.players(t).slice().sort(goals ? (a, b) => b.goals - a.goals || b.gpm - a.gpm : (a, b) => b.apps - a.apps || b.goals - a.goals), out = TE.suspended(t); if (!ps.length) return TE.empty('Aún no hay actas con jugadores de este equipo.');
    return `${out.length ? `<p class="notice"><b>No ${out.length > 1 ? 'pueden' : 'puede'} jugar:</b> ${out.map(x => `${esc(TE.person(x.name))} (${TE.plural(x.pending_est, 'partido pendiente', 'partidos pendientes')}, estimado)`).join(', ')}.</p>` : ''}
      ${TE.section(TE.plural(ps.length, 'jugador', 'jugadores'), TE.squadTable(ps, t, true) + `<p class="note">Según las actas: no traen posiciones, suplentes ni cambios. ${TE.noSheet(t)}</p>`, { side: TE.seg('by', [['apps', 'Quién viene'], ['goals', 'Quién marca']], S.by, 'Ordenar la plantilla') })}`;
  }

  // ------------------------------------------------------------ partidos
  function matches(t) {
    const g = TE.gamesOf(t);
    return TE.cols(TE.section('Jugados', g.done.length ? TE.games(g.done, t, 'Resultado') + '<p class="note">Primero sus goles.</p>'.replace('sus', t === TE.FOCUS ? 'nuestros' : 'sus') : TE.empty('Todavía no ha jugado ninguno.'), { src: 'off' }),
      path(t) + TE.section('Por jugar', g.next.length ? TE.games(g.next, t) : TE.empty('No le quedan partidos.'), { src: 'pred' }));
  }
  /* Puesto jornada a jornada: este equipo y otro; el resto, de fondo. */
  function path(t) {
    const E = D.league.evolution || {}, v = other(t), n = TE.teams().length, me = E[t] || []; if (me.length < 2 || !E[v]) return '';
    const col = x => x === TE.FOCUS ? 'var(--us)' : 'var(--them)', line = (x, o) => ({ name: TE.code(x), points: E[x].map(p => ({ x: p.r, y: p.pos, tip: `${TE.short(x)}, jornada ${p.r}: ${ord(p.pos)} con ${TE.plural(p.pts, 'punto', 'puntos')}` })), ...o }), many = me.length > 16;
    const rest = Object.keys(E).filter(x => x !== v && x !== t).map(x => line(x, { color: 'var(--surface-3)', width: 1.2, label: false, dots: false }));
    // si ninguno somos nosotros, el de la ficha va en claro
    const main = t !== TE.FOCUS && v !== TE.FOCUS ? 'var(--text)' : col(t);
    return TE.section('Puesto en cada jornada', `${C.lines([...rest, line(v, { color: col(v), width: 2, dots: !many }), line(t, { color: main, width: 2.5, dots: !many })], { width: TE.chartW(), height: 170, pl: 26, pr: 34, invert: true, ymin: 1, ymax: n, yticks: [1, 3, 6, 9, 12, n].filter((y, i, a) => a.indexOf(y) === i && y <= n), yfmt: ord, xfmt: x => 'J' + x, band: [0.6, 3.4], label: `Puesto de ${TE.short(t)} tras cada jornada: ${me.map(x => ord(x.pos)).join(', ')}. ${TE.short(v)}: ${E[v].map(x => ord(x.pos)).join(', ')}` })}
      <p class="legend"><span><i style="background:${main}"></i>${esc(TE.short(t))}</span><span><i style="background:${col(v)}"></i>${esc(TE.short(v))}</span><span><i class="rest"></i>los demás</span></p>`, { side: picker(v) });
  }

  // ------------------------------------------------------------ goles
  function goals(t) {
    const a = TE.agg(t), r = D.reports?.teams[t], we = t === TE.FOCUS; if (!a) return TE.empty('Aún no hay actas suficientes de este equipo.');
    const B = D.analysis.team_agg.buckets, mx = Math.max(1, ...a.gf_bucket, ...a.ga_bucket), best = k => { const s = a[k].slice().sort((x, y) => y - x); return s[0] - s[1] >= 2 ? B[a[k].indexOf(s[0])] : null; }, bg = best('gf_bucket'), ba = best('ga_bucket'); // por un solo gol de diferencia no hay tramo que destacar
    const most = [bg && `${we ? 'marcamos' : 'marca'} más en el tramo ${bg}`, ba && `${we ? 'encajamos' : 'encaja'} más en el ${bg ? '' : 'tramo '}${ba}`].filter(Boolean).join(' y ');
    const flow = `<div class="flow" role="img" aria-label="${B.map((b, i) => `Minuto ${b}: marca ${a.gf_bucket[i]} y encaja ${a.ga_bucket[i]}`).join('. ')}">${B.map((b, i) => `<div><span class="u"><b>${a.gf_bucket[i]}</b><i style="height:${a.gf_bucket[i] / mx * 44}px"></i></span><small>${b}</small><span class="dn"><i style="height:${a.ga_bucket[i] / mx * 44}px"></i><b>${a.ga_bucket[i]}</b></span></div>`).join('')}</div>
      <p class="legend"><span><i class="g"></i>goles a favor</span><span><i class="l"></i>goles en contra</span><span class="ends">minutos</span></p><p class="note">${most ? most[0].toUpperCase() + most.slice(1) + '. ' : ''}De ${a.matches_with_acta} partidos con datos en el acta.</p>`;
    const sf = a.scored_first, cf = a.conceded_first, of = (x, n) => n ? `${x} de ${n}` : '–';
    const first = `<dl class="lines">${TE.line(we ? 'Marcamos el primer gol' : 'Marca el primer gol', of(sf.n, sf.n + cf.n))}${TE.line(we ? 'Ganamos si marcamos primero' : 'Gana si marca primero', of(sf.w, sf.n))}${TE.line(we ? 'Ganamos si encajamos primero' : 'Gana si encaja primero', of(cf.w, cf.n))}${r ? TE.line('Remontadas', of(r.comebacks, r.trailed), r.best_comeback ? `la mayor, de ${r.best_comeback}` : '') + TE.line(we ? 'Ventajas que se nos escapan' : 'Ventajas que se le escapan', of(r.lost_leads, r.led)) : ''}</dl>
      <p class="note">En partidos.${r && r.n && r.n !== a.matches_with_acta ? ` Las dos últimas, de ${r.n}: no cuentan los decididos en los despachos.` : ''}</p>`;
    return TE.cols(TE.section('En qué minutos', flow, { src: 'calc' }), TE.section('El primer gol y las remontadas', first, { src: 'calc' }));
  }
})();
