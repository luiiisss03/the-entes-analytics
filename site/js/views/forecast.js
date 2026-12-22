/* PREDICCIÓN — hasta dónde podemos llegar: campeones, top 3 o top 5. Una pregunta por pestaña. */
(function () {
  const TE = window.TE, { D, C, esc, pct, f1, ord } = TE;
  const S = { goal: null, vs: null };
  const TABS = [['', 'Opciones'], ['falta', 'Qué falta'], ['plan', 'El plan'], ['clave', 'Partidos clave'], ['liga', 'La liga'], ['evolucion', 'Evolución'], ['simulador', 'Simulador']];
  const GOALS = Object.keys(TE.GOALS), cap = s => s[0].toUpperCase() + s.slice(1);
  const mine = () => D.model.sim_params.remaining.filter(TE.isUs), opp = m => m.home === TE.FOCUS ? m.away : m.home;
  const LATER = () => TE.empty('Este cálculo llegará con la próxima actualización de los datos.');
  const cur = tab => TABS.some(([k]) => k === tab) ? tab : '';

  TE.views.forecast = function (tab, x) {
    tab = cur(tab);
    const g = GOALS.find(k => TE.GOALS[k].slug === x); if (g) S.goal = g; S.goal = S.goal || TE.goalKey();
    const pick = () => `<div class="tools">${TE.seg('goal', GOALS.map(k => [k, TE.GOALS[k].name]), S.goal, 'Objetivo')}</div>`;
    return `<h1>Predicción</h1>${TE.tabs('Secciones de la predicción', 'prediccion', TABS, tab)}` + {
      '': () => TE.cols(chances(), places()) + `<a class="go wide" href="#/prediccion/simulador">¿Y si…? Prueba resultados en el simulador</a>`,
      falta: () => pick() + TE.cols(need(S.goal), sure(S.goal)), plan: () => pick() + plan(S.goal), clave: () => pick() + TE.cols(key(S.goal), wishes(S.goal)),
      liga: league, evolucion: () => TE.cols(evolution(), path()), simulador: () => TE.views.sim(x),
    }[tab]();
  };
  TE.views.forecast.after = function (tab, x) {
    tab = cur(tab);
    if (tab === 'simulador') return TE.views.sim.after(x);
    TE.onSeg('goal', k => { S.goal = k; history.replaceState(null, '', `#/prediccion/${tab}/${TE.GOALS[k].slug}`); TE.render(true); TE.$(`#goal [data-k="${k}"]`).focus({ preventScroll: true }); });
    TE.on('#vpick', 'click', () => TE.sheet({ title: 'Comparar nuestro camino con…', items: TE.teamItems(versus(), TE.FOCUS), onPick: s => { S.vs = TE.teamBySlug(s); TE.render(true); TE.$('#vpick').focus({ preventScroll: true }); } }));
  };

  // ------------------------------------------------------------ opciones
  function chances() {
    const r = TE.pred(TE.FOCUS), tg = D.analysis.race.targets, R = TE.record();
    return TE.section('Hasta dónde podemos llegar', `<ul class="aims">${GOALS.map(g => { const G = TE.GOALS[g], p = TE.goalP(r, g), pts = tg[g + '_50'];
      return `<li><a href="#/prediccion/falta/${G.slug}"><span class="grow"><b>${G.name}</b>${pts ? `<small>harían falta unos ${pts} puntos</small>` : ''}</span><strong>${TE.prob(p)}</strong>${TE.ico('right')}<i><u style="width:${p * 100}%"></u></i></a></li>`; }).join('')}</ul>
      <p class="note">Llevamos ${TE.row(TE.FOCUS).points} puntos. Es una estimación: ${D.pred.n_sims.toLocaleString('es-ES')} simulaciones de lo que queda de liga.${R.n >= 10 ? ` En los ${R.n} partidos ya jugados ganó el favorito del modelo ${R.hit} veces.` : ''}</p>`, { src: 'pred' });
  }
  /* ¿Se puede fiar uno del modelo? Cuántas veces ganó su favorito, con lo que se sabía antes de cada jornada. */
  TE.record = function () { const xs = Object.entries(D.history?.matches?.matches || {}).filter(([id, x]) => x.o != null && TE.match(id)); return { n: xs.length, hit: xs.filter(([, x]) => x.hit).length }; };

  function places() {
    const r = TE.pred(TE.FOCUS), w = TE.wholePos(r), mx = Math.max(...r.pos_probs), top = r.pos_probs.indexOf(mx);
    return TE.section('En qué puesto acabaríamos', `<p class="big"><b>${ord(top + 1)}</b><span>es el puesto más probable, con un ${w[top]} %</span></p>
      <div class="poshist tall" role="img" aria-label="${w.map((n, i) => n ? `${ord(i + 1)}: ${n} %` : '').filter(Boolean).join(', ')}">${r.pos_probs.map((p, i) => `<div data-tip="${ord(i + 1)}: ${w[i] || p <= 0 ? w[i] : '<1'} %"><span>${w[i] || ''}</span><i class="${i < 3 ? 'pod' : i < 5 ? 'near' : ''}" style="height:${p / mx * 120}px"></i><b>${i + 1}</b></div>`).join('')}</div>
      <p class="legend"><span><i class="g"></i>top 3</span><span><i class="near"></i>top 5</span><span class="ends">probabilidad en %</span></p>`, { src: 'pred' });
  }

  // ------------------------------------------------------------ qué falta
  function need(g) {
    const r = TE.row(TE.FOCUS), p = TE.pred(TE.FOCUS), tg = D.analysis.race.targets, G = TE.GOALS[g], left = mine().length, max = r.points + 3 * left;
    if (tg[g + '_50'] === undefined) return TE.section('Los puntos que hacen falta', LATER());
    const rows = [[50, 'A medias'], [80, 'Muy probable'], [95, 'Casi seguro']].map(([k, l]) => ({ l, k, pts: tg[`${g}_${k}`] })).filter(x => x.pts);
    if (!rows.length) return TE.section('Los puntos que hacen falta', TE.empty(`Ahora mismo, en las simulaciones ningún total de puntos da un 50 % de opciones de ${G.of}.`), { src: 'pred' });
    const x = v => v / max * 100, by = o => Math.max(0, o.pts - r.points), a = rows[0];
    return TE.section('Los puntos que hacen falta', `<p class="big"><b>${by(a)}</b><span>puntos más en ${TE.plural(left, 'partido', 'partidos')} para tener un ${a.k} % de opciones de ${G.of}</span></p>
      <div class="track" role="img" aria-label="Ahora ${r.points} puntos, final previsto ${Math.round(p.exp_pts)}, objetivo ${a.pts}, máximo posible ${max}">
        <div class="line"><i class="have" style="width:${x(r.points)}%"></i><i class="exp" style="left:${x(p.pts_q[0])}%;width:${x(p.pts_q[4]) - x(p.pts_q[0])}%"></i><i class="mid" style="left:${x(p.exp_pts)}%"></i><i class="goal" style="left:${x(a.pts)}%"></i></div>
        <div class="marks"><span style="left:${x(r.points)}%"><b>${r.points}</b>ahora</span><span style="left:${x(p.exp_pts)}%"><b>${Math.round(p.exp_pts)}</b>previsto</span><span class="up" style="left:${x(a.pts)}%"><b>${a.pts}</b>objetivo</span></div></div>
      <table class="need"><thead><tr><th>${G.name}</th><th class="n">Puntos</th><th class="n">Faltan</th><th class="n">Por partido</th></tr></thead><tbody>${rows.map(o => `<tr><td>${o.l}<small>${o.k} %</small></td><td class="n"><b>${o.pts}</b></td><td class="n">${by(o)}</td><td class="n">${left ? f1(by(o) / left) : '—'}</td></tr>`).join('')}</tbody></table>
      <p class="note">Llevamos ${f1(r.points / r.played)} puntos por partido y el máximo posible son ${max}.</p>`, { src: 'pred' });
  }

  /* Lo que se sabe seguro, sin modelo de por medio. Del top 5 solo se afirma lo que se deduce del top 3. */
  function sure(g) {
    const E = TE.exact(), G = TE.GOALS[g], five = g === 'top5', x = E[five ? 'podium' : g], left = mine().length, li = (l, v) => `<div><dt>${l}</dt><dd>${v}</dd></div>`;
    if (five && x.sure == null) return '';
    const names = x.above.length > 2 ? 'fallen varios de los de arriba' : x.above.length ? `${x.above.length > 1 ? 'fallen' : 'falle'} ${x.above.map(t => esc(TE.short(t))).join(' y ')}` : 'fallen los de arriba';
    const [word, txt] = five ? (x.secured ? ['Hecho', 'el top 3 ya es nuestro, así que el top 5 también'] : ['Sí', `ganando los ${left} partidos, el top 3 es seguro y el top 5 también`])
      : x.out ? ['No', `el ${G.of} ya no es posible: ni ganándolo todo alcanzamos a los de arriba`] : x.secured ? ['Hecho', `el ${G.of} es nuestro pase lo que pase`]
        : x.sure != null ? ['Sí', `ganando los ${left} partidos, el ${G.of} es seguro`] : ['No', `aunque lo ganemos todo, hace falta que ${names}`];
    return TE.section('¿Depende de nosotros?', `<p class="big word"><b>${word}</b><span>${txt}</span></p>${x.out || x.secured ? '' : `<dl class="lines">${li('Puntos si lo ganamos todo', x.max)}${x.sure != null && !five ? li(`${cap(G.of)} asegurado con`, `${x.sure} puntos`) : ''}</dl>`}
      <p class="note">Son cuentas, no predicciones: valen aunque a los demás les salga todo bien y perdamos todos los desempates.</p>`, { src: 'calc' });
  }

  // ------------------------------------------------------------ el plan
  /* El camino hasta el objetivo, de cinco en cinco partidos: más puntos donde los rivales son más asequibles. */
  TE.plan = function (g = TE.goalKey()) {
    const r = TE.row(TE.FOCUS), goal = D.analysis.race.targets[g + '_50'], need = goal - r.points;
    const ms = mine().map(m => TE.match(m.id)).sort((a, b) => (a.date || '9').localeCompare(b.date || '9') || a.round - b.round);
    if (!goal || need <= 0 || need > 3 * ms.length) return null;
    const exp = m => { if (!m.fc) return 3; const s = TE.side(m, TE.FOCUS); return 3 * s.win + s.draw; }, parts = [];
    for (let i = 0; i < ms.length; i += 5) { const xs = ms.slice(i, i + 5); parts.push({ ms: xs, max: 3 * xs.length, exp: xs.reduce((a, m) => a + exp(m), 0) }); }
    TE.shareOut(need, parts.map(p => p.exp), parts.map(p => p.max)).forEach((v, i) => { parts[i].pts = v; });
    return { goal, need, parts };
  };
  function plan(g) {
    const P = TE.plan(g), G = TE.GOALS[g], tg = D.analysis.race.targets[g + '_50'];
    if (!P) return TE.section('El plan, paso a paso', tg === undefined ? LATER() : TE.empty(tg && tg <= TE.row(TE.FOCUS).points ? `Con los puntos que tenemos ya vamos por encima del 50 % de opciones de ${G.of}.` : `No hay un plan de puntos que dé un 50 % de opciones de ${G.of}.`), { src: 'pred' });
    const [a, ...rest] = P.parts, j = xs => xs.length > 1 ? `Jornadas ${xs[0].round} a ${xs[xs.length - 1].round}` : `Jornada ${xs[0].round}`, win = m => m.fc ? TE.side(m, TE.FOCUS).txt[0] : null;
    return TE.cols(TE.section(a.ms.length > 1 ? `Los próximos ${a.ms.length} partidos` : 'El último partido', `<p class="big"><b>${a.pts}</b><span>puntos de ${a.max}. Lo previsto son ${f1(a.exp)}.</span></p>
      <ul class="rows">${a.ms.map(m => `<li><a class="rowlink" href="${TE.teamHref(opp(m))}">${TE.badge(opp(m))}<span class="grow">${esc(TE.short(opp(m)))}<small>Jornada ${m.round} · ${TE.date(m.date)}</small></span><span class="goals"><b>${win(m) || '3'}</b><small>${win(m) ? 'de ganar' : 'puntos'}</small></span></a></li>`).join('')}</ul>`, { src: 'pred' }),
    TE.section(rest.length ? 'Y después' : 'El objetivo', `${rest.length ? `<dl class="lines">${rest.map(p => `<div><dt>${j(p.ms)}</dt><dd>${p.pts} de ${p.max}</dd></div>`).join('')}</dl>` : ''}
      <p class="note">Así se llega a los ${P.goal} puntos que dan un 50 % de opciones de ${G.of}. Se piden más donde los rivales son más asequibles.</p>`, { src: 'pred' }));
  }

  // ------------------------------------------------------------ partidos clave
  /* Nuestros partidos ordenados por lo que cambia el objetivo entre ganarlos y perderlos. */
  TE.keyMatches = g => TE.ours().map(m => { const x = TE.impact(m.id), h = m.home === TE.FOCUS; return x && m.fc && { m, lo: x[`${g}_if_${h ? 'away' : 'home'}`], hi: x[`${g}_if_${h ? 'home' : 'away'}`] }; })
    .filter(x => x && x.lo != null && x.hi != null && x.hi > x.lo).sort((a, b) => (b.hi - b.lo) - (a.hi - a.lo));
  function key(g) {
    const ds = TE.keyMatches(g).slice(0, 5), G = TE.GOALS[g]; if (!ds.length) return TE.section('Los nuestros', D.pred.impact.some(x => g + '_if_home' in x) ? TE.empty('Ningún partido cambia por sí solo nuestras opciones.') : LATER());
    const mx = Math.max(...ds.map(d => d.hi)) * 1.05;
    return TE.section('Los nuestros', `<div class="swing-h"><span></span><span>Si perdemos → si ganamos</span></div><ul class="rows">${ds.map(({ m, lo, hi }) => `<li class="two"><span class="grow keym">${TE.badge(opp(m), 'sm')}<span>${TE.teamLink(opp(m))}<small>Jornada ${m.round} · ${TE.side(m, TE.FOCUS).txt[0]} de ganar</small></span></span>${TE.swing(lo, hi, mx)}</li>`).join('')}</ul>
      <p class="note">Opciones de ${G.of} según el resultado. Los cinco que más pesan.</p>`, { src: 'pred' });
  }
  function wishes(g) {
    const w = TE.wishes(D.league.matches, 5, g).sort((a, b) => a.m.round - b.m.round); // los que más pesan, en el orden en que se juegan
    return TE.section('Los de otros equipos', w.length ? `<div class="swing-h"><span>Lo que nos conviene</span><span>Hoy → si ocurre</span></div><ul class="rows">${w.map(x => TE.wishRow(x, true)).join('')}</ul>
      <p class="note">Opciones de ${TE.goalName(g)}. Solo resultados que pueden pasar de verdad: al menos una vez de cada cuatro.</p>` : TE.empty(`Ningún partido ajeno cambia de forma apreciable nuestras opciones de ${TE.goalName(g)}.`), { src: 'pred' });
  }

  // ------------------------------------------------------------ la liga
  function league() {
    const n = TE.teams().length, diff = D.analysis.schedule_difficulty, ts = TE.teams().filter(t => diff[t]?.index != null).sort((a, b) => diff[b].index - diff[a].index), w = TE.chartW(false) - (TE.wide() ? 44 : 32);
    return TE.section('Cómo acabaría la liga', TE.table([['Puntos', 1], ['Entre (90 %)', 1], ['Campeón'], ['Top 3'], ['Top 5']],
      D.pred.table.map((r, i) => [i + 1, r.team, [`<b>${Math.round(r.exp_pts)}</b>`, `${Math.round(r.pts_q[0])}–${Math.round(r.pts_q[4])}`, ...GOALS.map(g => TE.prob(TE.goalP(r, g)))]]),
      'La columna del campeón suma 100 %, la del top 3 suma 300 % y la del top 5, 500 %: son las plazas que hay.'), { src: 'pred', cls: 'wide' }) +
      TE.more('Puntos finales de cada equipo', `${C.ranges(D.pred.table.map(r => ({ label: TE.short(r.team), lo: r.pts_q[0], q1: r.pts_q[1], mid: r.exp_pts, q3: r.pts_q[3], hi: r.pts_q[4], strong: r.team === TE.FOCUS, tip: `${TE.short(r.team)}: ${f1(r.exp_pts)} puntos previstos<br>90 % entre ${Math.round(r.pts_q[0])} y ${Math.round(r.pts_q[4])}` })), { width: w, label: 'Puntos finales previstos por equipo' })}<p class="note">Punto: media. Barra gruesa: 50 % central. Línea: 90 %.</p>`) +
      TE.more('Probabilidad de cada puesto', `<div class="scroll">${C.heat(D.pred.table.map(r => ({ label: TE.short(r.team), values: r.pos_probs, strong: r.team === TE.FOCUS })), Array.from({ length: n }, (_, i) => String(i + 1)), { cell: 44, labelWidth: 150, tip: (r, j, v) => `${r.label}, ${ord(j + 1)}: ${pct(v, 1)}`, cellText: v => v >= 0.05 ? Math.round(v * 100) : '', label: 'Probabilidad de cada puesto final por equipo' })}</div><p class="note">En %. Solo se escriben las casillas del 5 % o más.</p>`) +
      TE.more('Quién tiene el calendario más duro', `<ul class="bars">${ts.map(t => `<li class="${t === TE.FOCUS ? 'me' : ''}">${TE.teamLink(t)}<div><i class="g" style="width:${diff[t].index}%"></i></div><b>${Math.round(diff[t].index)}</b></li>`).join('')}</ul><p class="note">De 0 a 100: puntos que se dejaría un equipo medio ante esos rivales. No cuenta los partidos contra el equipo retirado.</p>`);
  }

  // ------------------------------------------------------------ evolución
  function evolution() {
    const ks = TE.oddsRounds(); if (ks.length < 2) return TE.section('Nuestras opciones', TE.empty('Hacen falta al menos dos jornadas.'));
    const at = TE.oddsAt, look = { title: ['var(--text-2)', 2], podium: ['var(--us)', 3], top5: ['var(--them)', 2] }, [a, b] = ks.slice(-2);
    return TE.section('Nuestras opciones', C.lines(GOALS.map(g => ({ name: TE.GOALS[g].name, color: look[g][0], width: look[g][1], points: ks.map(k => ({ x: k, y: at(k, g), tip: `${TE.GOALS[g].name}, tras la jornada ${k}: ${pct(at(k, g))}` })) })), { width: TE.chartW() - (TE.wide() ? 44 : 32), height: 250, pr: 78, ymin: 0, ymax: Math.min(1, Math.max(...ks.map(k => at(k, 'top5'))) * 1.1), yfmt: v => Math.round(v * 100), xfmt: v => 'J' + v, label: `Opciones tras la jornada ${b}: ${GOALS.map(g => `${TE.GOALS[g].name}, ${pct(at(b, g))}`).join('; ')}` }) +
      `<h3>Con la jornada ${b}</h3><ul class="rows tight">${GOALS.map(g => `<li><span class="grow">${TE.GOALS[g].name}</span><span class="ft"><small>${pct(at(a, g))}</small>${TE.ico('right')}<b>${pct(at(b, g))}</b></span></li>`).join('')}</ul><p class="note">En %, tras cada jornada. Las anteriores están calculadas con lo que se sabía entonces.</p>`, { src: 'pred' });
  }
  /* Puesto jornada a jornada: nosotros y otro equipo; el resto, de fondo. */
  const versus = () => { if (S.vs) return S.vs; const xs = D.league.standings.map(s => s.team).filter(t => TE.teams().includes(t)), i = xs.indexOf(TE.FOCUS); return xs[i > 0 ? i - 1 : 1]; };
  function path() {
    const E = D.league.evolution || {}, v = versus(), n = TE.teams().length, us = E[TE.FOCUS] || []; if (us.length < 2) return '';
    const line = (t, o) => ({ name: TE.code(t), points: E[t].map(x => ({ x: x.r, y: x.pos, tip: `${TE.short(t)}, jornada ${x.r}: ${ord(x.pos)} con ${TE.plural(x.pts, 'punto', 'puntos')}` })), ...o }), many = us.length > 16;
    const rest = Object.keys(E).filter(t => t !== v && t !== TE.FOCUS).map(t => line(t, { color: 'var(--surface-3)', width: 1.5, label: false, dots: false }));
    const best = Math.min(...us.map(x => x.pos)), worst = Math.max(...us.map(x => x.pos));
    return TE.section('Nuestro puesto', `<p>${best === worst ? `Siempre hemos sido ${ord(best)}` : `Nuestro mejor puesto ha sido el ${ord(best)} y el peor, el ${ord(worst)}`}. Ahora somos ${ord(us[us.length - 1].pos)}.</p>
      <div class="legend"><span><i class="us"></i>${esc(TE.short(TE.FOCUS))}</span><span><i class="them"></i>${esc(TE.short(v))}</span><span><i style="background:var(--surface-3)"></i>los demás</span></div>
      ${C.lines([...rest, line(v, { color: 'var(--them)', width: 3, dots: !many }), line(TE.FOCUS, { color: 'var(--us)', width: 3, dots: !many })], { width: TE.chartW() - (TE.wide() ? 44 : 32), height: 270, pr: 42, invert: true, ymin: 1, ymax: n, yticks: [1, 3, 6, 9, 12, n].filter((y, i, a) => a.indexOf(y) === i && y <= n), yfmt: ord, xfmt: x => 'J' + x, band: [0.6, 3.4], label: `Nuestro puesto tras cada jornada: ${us.map(x => ord(x.pos)).join(', ')}. ${TE.short(v)}: ${E[v].map(x => ord(x.pos)).join(', ')}` })}
      ${TE.pickBtn('vpick', 'Comparar con', `${TE.badge(v, 'sm')}<span>${esc(TE.short(v))}</span>`)}<p class="note">La franja es el top 3. Los puestos se reconstruyen con los resultados que hoy son oficiales, sanciones incluidas.</p>`, { src: 'calc' });
  }
})();
