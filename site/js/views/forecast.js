/* PREDICCIÓN — hasta dónde podemos llegar: campeones, top 3 o top 5. Una pregunta por pestaña. */
(function () {
  const TE = window.TE, { D, C, esc, pct, f1, ord } = TE;
  const S = { goal: null };
  const TABS = [['', 'Opciones'], ['objetivo', 'Objetivo'], ['claves', 'Claves'], ['liga', 'Liga'], ['simulador', 'Simulador']];
  const GOALS = Object.keys(TE.GOALS), cap = s => s[0].toUpperCase() + s.slice(1);
  const mine = () => D.model.sim_params.remaining.filter(TE.isUs), opp = m => m.home === TE.FOCUS ? m.away : m.home;
  const LATER = () => TE.empty('Este cálculo llegará con la próxima actualización de los datos.');
  const cur = tab => TABS.some(([k]) => k === tab) ? tab : '';

  TE.views.forecast = function (tab, x) {
    tab = cur(tab);
    const g = GOALS.find(k => TE.GOALS[k].slug === x); if (g) S.goal = g; S.goal = S.goal || TE.goalKey();
    const pick = `<div class="tools">${TE.seg('goal', GOALS.map(k => [k, `${TE.GOALS[k].name} ${TE.prob(TE.goalP(TE.pred(TE.FOCUS), k))}`]), S.goal, 'Objetivo')}</div>`;
    return `<h1>Predicción</h1>${TE.tabs('Secciones de la predicción', 'prediccion', TABS, tab)}` + {
      '': () => TE.cols(chances() + places(), evolution()), objetivo: () => pick + TE.cols(need(S.goal) + sure(S.goal), plan(S.goal)), claves: () => pick + TE.cols(key(S.goal), wishes(S.goal)), liga: league, simulador: () => TE.views.sim(x),
    }[tab]();
  };
  TE.views.forecast.after = function (tab, x) {
    tab = cur(tab);
    if (tab === 'simulador') return TE.views.sim.after(x);
    TE.onSeg('goal', k => { S.goal = k; history.replaceState(null, '', `#/prediccion/${tab}/${TE.GOALS[k].slug}`); TE.render(true); TE.$(`#goal [data-k="${k}"]`).focus({ preventScroll: true }); });
  };

  // ------------------------------------------------------------ opciones
  /* Los tres objetivos en una línea: se usa también en Inicio. */
  TE.aims = function () {
    const r = TE.pred(TE.FOCUS), tg = D.analysis.race.targets;
    return `<div class="aims">${GOALS.map(g => { const G = TE.GOALS[g], p = TE.goalP(r, g), pts = tg[g + '_50']; return `<a href="#/prediccion/objetivo/${G.slug}"><small>${G.name}</small><b>${TE.prob(p)}</b><i><u style="width:${p * 100}%"></u></i>${pts ? `<em>con ${pts} pts</em>` : ''}</a>`; }).join('')}</div>`;
  };
  function chances() {
    const R = TE.record();
    return TE.section('Hasta dónde podemos llegar', `${TE.aims()}<p class="note">Tenemos ${TE.row(TE.FOCUS).points} puntos; debajo, los que darían un 50 % de opciones. Sale de ${D.pred.n_sims.toLocaleString('es-ES')} simulaciones de lo que queda.${R.n >= 10 ? ` En los ${R.n} partidos ya jugados, el favorito ganó ${R.hit}.` : ''}</p>`, { src: 'pred' });
  }
  /* ¿Se puede fiar uno del modelo? Cuántas veces ganó su favorito, con lo que se sabía antes de cada jornada. */
  TE.record = function () { const xs = Object.entries(D.history?.matches?.matches || {}).filter(([id, x]) => x.o != null && TE.match(id)); return { n: xs.length, hit: xs.filter(([, x]) => x.hit).length }; };


  function places() {
    const r = TE.pred(TE.FOCUS), w = TE.wholePos(r), mx = Math.max(...r.pos_probs), top = r.pos_probs.indexOf(mx);
    return TE.section('En qué puesto acabaríamos', `<div class="poshist" role="img" aria-label="Lo más probable, ${ord(top + 1)}. ${w.map((n, i) => n ? `${ord(i + 1)}: ${n} %` : '').filter(Boolean).join(', ')}">${r.pos_probs.map((p, i) => `<div data-tip="${ord(i + 1)}: ${w[i] || p <= 0 ? w[i] : '<1'} %"><span>${w[i] || ''}</span><i class="${i < 3 ? 'pod' : i < 5 ? 'near' : ''}" style="height:${p / mx * 64}px"></i><b>${i + 1}</b></div>`).join('')}</div>
      <p class="legend"><span><i class="g"></i>top 3</span><span><i class="near"></i>top 5</span><span class="ends">% de cada puesto</span></p>`, { src: 'pred' });
  }
  /* Cómo han cambiado las opciones, jornada a jornada. */
  function evolution() {
    const ks = TE.oddsRounds(); if (ks.length < 2) return TE.section('Cómo han cambiado', TE.empty('Hacen falta al menos dos jornadas.'));
    const at = TE.oddsAt, look = { title: ['var(--text-2)', 2], podium: ['var(--us)', 2.5], top5: ['var(--them)', 2] }, [a, b] = ks.slice(-2);
    return TE.section('Cómo han cambiado', C.lines(GOALS.map(g => ({ name: TE.GOALS[g].name, color: look[g][0], width: look[g][1], points: ks.map(k => ({ x: k, y: at(k, g), tip: `${TE.GOALS[g].name}, tras la jornada ${k}: ${pct(at(k, g))}` })) })), { width: TE.chartW(), height: 160, pl: 24, pr: 66, ymin: 0, ymax: Math.min(1, Math.max(...ks.map(k => at(k, 'top5'))) * 1.1), yfmt: v => Math.round(v * 100), xfmt: v => 'J' + v, label: `Opciones tras la jornada ${b}: ${GOALS.map(g => `${TE.GOALS[g].name}, ${pct(at(b, g))}`).join('; ')}` }) +
      `<table class="t low"><thead><tr><th>Opciones de</th><th class="n">Jornada ${a}</th><th class="n">Jornada ${b}</th></tr></thead><tbody>${GOALS.map(g => { const [x, y] = [pct(at(a, g)), pct(at(b, g))]; return `<tr><td>${TE.GOALS[g].of}</td><td class="n">${x}</td><td class="n"><b class="${x === y ? '' : at(b, g) > at(a, g) ? 'up' : 'down'}">${y}</b></td></tr>`; }).join('')}</tbody></table><p class="note">En %. Las jornadas anteriores se calculan con lo que se sabía entonces.</p>`, { src: 'pred' });
  }

  // ------------------------------------------------------------ objetivo
  function need(g) {
    const r = TE.row(TE.FOCUS), p = TE.pred(TE.FOCUS), tg = D.analysis.race.targets, G = TE.GOALS[g], left = mine().length, max = r.points + 3 * left;
    if (tg[g + '_50'] === undefined) return TE.section('Los puntos que hacen falta', LATER());
    const rows = [[50, 'A medias'], [80, 'Muy probable'], [95, 'Casi seguro']].map(([k, l]) => ({ l, k, pts: tg[`${g}_${k}`] })).filter(x => x.pts);
    if (!rows.length) return TE.section('Los puntos que hacen falta', TE.empty(`Ahora mismo, en las simulaciones ningún total de puntos da un 50 % de opciones de ${G.of}.`), { src: 'pred' });
    const x = v => v / max * 100, by = o => Math.max(0, o.pts - r.points), a = rows[0];
    return TE.section('Los puntos que hacen falta', `<p class="big"><b>${by(a)}</b><span class="grow">puntos más en ${TE.plural(left, 'partido', 'partidos')} para tener un ${a.k} % de opciones de ${G.of}</span></p>
      <div class="track" role="img" aria-label="Ahora ${r.points} puntos, final previsto ${Math.round(p.exp_pts)}, objetivo ${a.pts}, máximo posible ${max}"><i class="have" style="width:${x(r.points)}%"></i><i class="exp" style="left:${x(r.points)}%;width:${x(p.exp_pts) - x(r.points)}%"></i><i class="goal" style="left:${x(a.pts)}%"></i></div>
      <p class="legend"><span><i class="g"></i>ahora, ${r.points}</span><span><i class="near"></i>previsto, ${Math.round(p.exp_pts)}</span><span><i style="background:var(--text);width:3px"></i>objetivo, ${a.pts}</span></p>
      <table class="t low"><thead><tr><th>Opciones de ${G.of}</th><th class="n">Puntos</th><th class="n">Faltan</th><th class="n">Por partido</th></tr></thead><tbody>${rows.map(o => `<tr><td>${o.l} (${o.k} %)</td><td class="n"><b>${o.pts}</b></td><td class="n">${by(o)}</td><td class="n">${left ? f1(by(o) / left) : '–'}</td></tr>`).join('')}</tbody></table>
      <p class="note">Llevamos ${f1(r.points / r.played)} puntos por partido y el máximo posible son ${max}.</p>`, { src: 'pred' });
  }
  /* Lo que se sabe seguro, sin modelo de por medio. Del top 5 solo se afirma lo que se deduce del top 3. */
  function sure(g) {
    const E = TE.exact(), G = TE.GOALS[g], five = g === 'top5', x = E[five ? 'podium' : g], left = mine().length;
    if (five && x.sure == null) return '';
    const names = x.above.length > 2 ? 'fallen varios de los de arriba' : x.above.length ? `${x.above.length > 1 ? 'fallen' : 'falle'} ${x.above.map(t => esc(TE.short(t))).join(' y ')}` : 'fallen los de arriba';
    const [word, txt] = five ? (x.secured ? ['Hecho.', 'El top 3 ya es nuestro, así que el top 5 también.'] : ['Sí.', `Ganando los ${left} partidos, el top 3 es seguro y el top 5 también.`])
      : x.out ? ['No.', `El ${G.of} ya no es posible: ni ganándolo todo alcanzamos a los de arriba.`] : x.secured ? ['Hecho.', `El ${G.of} es nuestro pase lo que pase.`]
        : x.sure != null ? ['Sí.', `Ganando los ${left} partidos, el ${G.of} es seguro.`] : ['No.', `Aunque lo ganemos todo, hace falta que ${names}.`];
    return TE.section('¿Depende de nosotros?', `<p><b>${word}</b> ${txt}</p>${x.out || x.secured ? '' : `<dl class="lines">${TE.line('Puntos si lo ganamos todo', x.max)}${x.sure != null && !five ? TE.line(`${cap(G.of)} asegurado con`, `${x.sure} puntos`) : ''}</dl>`}
      <p class="note">Son cuentas, no predicciones: valen aunque a los demás les salga todo bien y perdamos todos los desempates.</p>`, { src: 'calc' });
  }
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
    const [a, ...rest] = P.parts, j = xs => xs.length > 1 ? `Jornadas ${xs[0].round} a ${xs[xs.length - 1].round}` : `Jornada ${xs[0].round}`;
    return TE.section(a.ms.length > 1 ? `El plan para los próximos ${a.ms.length}` : 'El plan para el último', `<p class="big"><b>${a.pts} de ${a.max}</b><span class="grow">puntos. Lo previsto son ${f1(a.exp)}.</span></p>${TE.games(a.ms, TE.FOCUS)}${rest.length ? `<h3>Y después</h3><dl class="lines">${rest.map(p => TE.line(j(p.ms), `${p.pts} de ${p.max}`)).join('')}</dl>` : ''}
      <p class="note">Así se llega a los ${P.goal} puntos que dan un 50 % de opciones de ${G.of}. Se piden más donde los rivales son más asequibles.</p>`, { src: 'pred' });
  }

  // ------------------------------------------------------------ claves
  /* Nuestros partidos ordenados por lo que cambia el objetivo entre ganarlos y perderlos. */
  TE.keyMatches = g => TE.ours().map(m => { const x = TE.impact(m.id), h = m.home === TE.FOCUS; return x && m.fc && { m, lo: x[`${g}_if_${h ? 'away' : 'home'}`], hi: x[`${g}_if_${h ? 'home' : 'away'}`] }; })
    .filter(x => x && x.lo != null && x.hi != null && x.hi > x.lo).sort((a, b) => (b.hi - b.lo) - (a.hi - a.lo));
  function key(g) {
    const ds = TE.keyMatches(g).slice(0, 6), G = TE.GOALS[g]; if (!ds.length) return TE.section('Nuestros partidos que más pesan', D.pred.impact.some(x => g + '_if_home' in x) ? TE.empty('Ningún partido cambia por sí solo nuestras opciones.') : LATER());
    const mx = Math.max(...ds.map(d => d.hi)) * 1.05;
    return TE.section('Nuestros partidos que más pesan', `<p class="capt"><span>Rival</span><span>Si perdemos → si ganamos</span></p><ul class="rows">${ds.map(({ m, lo, hi }) => `<li><a class="who grow" href="#/partido/${encodeURIComponent(m.id)}">${TE.badge(opp(m), 'sm')}<span>${esc(TE.short(opp(m)))}<small class="b">J${m.round} · ganar, ${TE.side(m, TE.FOCUS).txt[0]}</small></span></a>${TE.swing(lo, hi, mx)}</li>`).join('')}</ul>
      <p class="note">Nuestras opciones de ${G.of} según cómo acabe cada uno.</p>`, { src: 'pred' });
  }
  function wishes(g) {
    const w = TE.wishes(D.league.matches, 6, g).sort((a, b) => a.m.round - b.m.round); // los que más pesan, en el orden en que se juegan
    return TE.section('Qué nos conviene en los demás', w.length ? `<p class="capt"><span>Partido</span><span>Hoy → si ocurre</span></p><ul class="rows">${w.map(x => TE.wishRow(x, true)).join('')}</ul>
      <p class="note">Opciones de ${TE.goalName(g)}. Solo resultados que pueden pasar de verdad: al menos una vez de cada cuatro.</p>` : TE.empty(`Ningún partido ajeno cambia de forma apreciable nuestras opciones de ${TE.goalName(g)}.`), { src: 'pred' });
  }

  // ------------------------------------------------------------ liga
  function league() {
    const T = D.pred.table, diff = D.analysis.schedule_difficulty, ts = TE.teams().filter(t => diff[t]?.index != null).sort((a, b) => diff[b].index - diff[a].index);
    const lo = Math.min(...T.map(r => r.pts_q[0])), hi = Math.max(...T.map(r => r.pts_q[4])), x = v => (v - lo) / (hi - lo || 1) * 100, bar = (e, a, b) => `<${e} style="left:${x(a)}%;width:${x(b) - x(a)}%"></${e}>`;
    const spread = `<ul class="rg">${T.map(r => `<li class="${r.team === TE.FOCUS ? 'me' : ''}" data-tip="${esc(TE.short(r.team))}: ${f1(r.exp_pts)} puntos previstos<br>90 % de las veces, entre ${Math.round(r.pts_q[0])} y ${Math.round(r.pts_q[4])}">${TE.teamLink(r.team)}<div>${bar('i', r.pts_q[0], r.pts_q[4])}${bar('u', r.pts_q[1], r.pts_q[3])}</div><b>${Math.round(r.exp_pts)}</b></li>`).join('')}</ul><p class="note">La línea cubre el 90 % de las simulaciones, de ${Math.round(lo)} a ${Math.round(hi)} puntos; la barra gruesa, el 50 % central.</p>`;
    const hard = `<ul class="bars">${ts.map(t => `<li class="${t === TE.FOCUS ? 'me' : ''}">${TE.teamLink(t)}<div><i class="g" style="width:${diff[t].index}%"></i></div><b>${Math.round(diff[t].index)}</b></li>`).join('')}</ul><p class="note">De 0 a 100: puntos que se dejaría un equipo medio ante esos rivales. No cuenta los partidos contra el equipo retirado.</p>`;
    return TE.section('Cómo acabaría la liga', TE.table([['Pts', '', 'Puntos previstos'], ['Entre (90 %)', 'wide'], ['Camp.', '', 'Campeón'], ['Top 3'], ['Top 5']],
      T.map((r, i) => [i + 1, r.team, [`<b>${Math.round(r.exp_pts)}</b>`, `${Math.round(r.pts_q[0])}–${Math.round(r.pts_q[4])}`, ...GOALS.map(g => TE.prob(TE.goalP(r, g)))]])) + '<p class="note">La columna del campeón suma 100 %; la del top 3, 300 %, y la del top 5, 500 %: son las plazas que hay.</p>', { src: 'pred' })
      + (TE.wide() ? TE.cols(TE.section('Puntos finales de cada equipo', spread, { src: 'pred' }), TE.section('Quién tiene el calendario más duro', hard, { src: 'pred' })) : TE.more('Puntos finales de cada equipo', spread) + TE.more('Quién tiene el calendario más duro', hard));
  }
})();
