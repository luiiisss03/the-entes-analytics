/* CARRERA — ¿qué necesitamos para llegar al objetivo? */
(function () {
  const TE = window.TE, { D, C, esc, pct, f1, ord } = TE;

  TE.views.race = function () {
    const g = TE.goalName(), now = TE.goalP(TE.pred(TE.FOCUS));
    return `<div class="page"><div><h1>Carrera por el ${g}</h1><p class="lede">Hoy tenemos un ${pct(now)} de opciones de ${g === 'podio' ? 'acabar entre los tres primeros' : 'ser campeones'}.</p></div></div>${TE.raceNav('')}
      ${need()}${TE.cols(plan() + key() + wishes(), sure() + ahead() + evolution())}${detail()}`;
  };

  TE.raceNav = k => `<nav class="subnav" aria-label="Secciones de la carrera">${[['', 'carrera', 'Qué necesitamos'], ['sim', 'simulador', 'Simulador']].map(([x, h, l]) => `<a href="#/${h}" ${x === k ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;

  function need() {
    const r = TE.row(TE.FOCUS), p = TE.pred(TE.FOCUS), tg = D.analysis.race.targets, g = TE.goalKey();
    const left = D.model.sim_params.remaining.filter(TE.isUs).length, max = r.points + 3 * left, pace = r.points / r.played;
    const rows = [[50, 'A medias'], [80, 'Muy probable'], [95, 'Casi seguro']].map(([k, l]) => ({ l, k, pts: tg[`${g}_${k}`] })).filter(x => x.pts);
    const x = v => v / max * 100;
    return TE.section('Los puntos que hacen falta', `
      <div class="track" role="img" aria-label="Ahora ${r.points} puntos, final previsto ${Math.round(p.exp_pts)}, máximo posible ${max}">
        <div class="line"><i class="have" style="width:${x(r.points)}%"></i><i class="exp" style="left:${x(p.pts_q[0])}%;width:${x(p.pts_q[4]) - x(p.pts_q[0])}%"></i><i class="mid" style="left:${x(p.exp_pts)}%"></i>${rows.slice(0, 1).map(o => `<i class="goal" style="left:${x(o.pts)}%"></i>`).join('')}</div>
        <div class="marks"><span style="left:${x(r.points)}%"><b>${r.points}</b>ahora</span><span style="left:${x(p.exp_pts)}%"><b>${Math.round(p.exp_pts)}</b>previsto</span>${rows.slice(0, 1).map(o => `<span class="up" style="left:${x(o.pts)}%"><b>${o.pts}</b>objetivo</span>`).join('')}</div></div>
      <table class="need"><thead><tr><th>Opciones de ${TE.goalName()}</th><th class="n">Puntos</th><th class="n">Faltan</th><th class="n">Por partido</th></tr></thead><tbody>${rows.map(o => `<tr><td>${o.l}<small>${o.k} %</small></td><td class="n"><b>${o.pts}</b></td><td class="n">${Math.max(0, o.pts - r.points)}</td><td class="n">${left ? f1(Math.max(0, o.pts - r.points) / left) : '—'}</td></tr>`).join('')}</tbody></table>
      <p class="note">Llevamos ${f1(pace)} puntos por partido. Quedan ${left} partidos y el máximo posible son ${max} puntos. La franja del gráfico es el 90 % de los finales simulados: de ${Math.round(p.pts_q[0])} a ${Math.round(p.pts_q[4])}.</p>`, { src: 'pred', cls: 'wide' });
  }

  /* El camino hasta el objetivo, de cinco en cinco partidos: más puntos donde los rivales son más asequibles. */
  TE.plan = function () {
    const r = TE.row(TE.FOCUS), goal = D.analysis.race.targets[`${TE.goalKey()}_50`], need = goal - r.points;
    const ms = D.model.sim_params.remaining.filter(TE.isUs).map(m => TE.match(m.id)).sort((a, b) => (a.date || '9').localeCompare(b.date || '9') || a.round - b.round);
    if (!goal || need <= 0 || need > 3 * ms.length) return null;
    const exp = m => { if (!m.fc) return 3; const s = TE.side(m, TE.FOCUS); return 3 * s.win + s.draw; }, parts = [];
    for (let i = 0; i < ms.length; i += 5) { const xs = ms.slice(i, i + 5); parts.push({ ms: xs, max: 3 * xs.length, exp: xs.reduce((a, m) => a + exp(m), 0) }); }
    TE.shareOut(need, parts.map(p => p.exp), parts.map(p => p.max)).forEach((v, i) => { parts[i].pts = v; });
    return { goal, need, parts };
  };
  function plan() {
    const P = TE.plan(); if (!P) return '';
    const [a, ...rest] = P.parts, opp = m => m.home === TE.FOCUS ? m.away : m.home, j = xs => xs.length > 1 ? `Jornadas ${xs[0].round} a ${xs[xs.length - 1].round}` : `Jornada ${xs[0].round}`;
    return TE.section('El plan, paso a paso', `<p class="big"><b>${a.pts}</b><span>de ${a.max} puntos en ${a.ms.length > 1 ? `los próximos ${a.ms.length} partidos` : 'el último partido'}</span></p>
      <ul class="five">${a.ms.map(m => `<li><a href="#/equipos/${TE.slug(opp(m))}" aria-label="${esc(TE.short(opp(m)))}, jornada ${m.round}${m.fc ? `, ganamos el ${TE.side(m, TE.FOCUS).txt[0]} de las veces` : ''}">${TE.badge(opp(m))}<b>${m.fc ? TE.side(m, TE.FOCUS).txt[0] : '3 pts.'}</b></a></li>`).join('')}</ul><p class="note">Debajo de cada rival, lo que ganamos según el modelo. Lo previsto en este tramo son ${f1(a.exp)} puntos.</p>
      ${rest.length ? `<dl class="lines">${rest.map(p => `<div><dt>${j(p.ms)}</dt><dd>${p.pts} de ${p.max}</dd></div>`).join('')}</dl>` : ''}
      <p class="note">Así se llega a los ${P.goal} puntos que dan un 50 % de opciones de ${TE.goalName()}. Se piden más donde los rivales son más asequibles.</p>`, { src: 'pred' });
  }

  /* Lo que se sabe seguro, sin modelo de por medio. */
  function sure() {
    const E = TE.exact(), g = TE.goalName(), x = E[TE.goalKey()], left = D.model.sim_params.remaining.filter(TE.isUs).length, names = a => a.map(t => esc(TE.short(t))).join(' y ');
    const say = x.out ? ['No', `el ${g} ya no es posible: ni ganándolo todo alcanzamos a los de arriba`] : x.secured ? ['Hecho', `el ${g} es nuestro pase lo que pase`] : x.sure != null ? ['Sí', `depende de nosotros: ganando los ${left} partidos, el ${g} es seguro`] : ['No', `ganándolo todo podríamos quedarnos sin ${g} si los de arriba tampoco fallan`];
    const li = (l, v) => `<div><dt>${l}</dt><dd>${v}</dd></div>`, T = E.title;
    return TE.section(`¿Depende de nosotros?`, `<p class="big word"><b>${say[0]}</b><span>${say[1]}</span></p>
      ${x.secured || x.out ? '' : `<dl class="lines">${li('Puntos si lo ganamos todo', x.max)}${x.sure != null ? li(`${g[0].toUpperCase() + g.slice(1)} asegurado con`, `${x.sure} puntos`) : ''}${g === 'podio' ? li('El título', T.out ? 'ya no es posible' : T.sure != null ? 'también depende de nosotros' : T.above.length ? `necesita que ${T.above.length > 2 ? 'fallen otros' : `${T.above.length > 1 ? 'fallen' : 'falle'} ${names(T.above)}`}` : 'podría irse al desempate') : ''}</dl>`}
      <p class="note">Son cuentas, no predicciones: valen aunque a los demás les salga todo bien y perdamos todos los desempates.</p>`, { src: 'calc' });
  }

  function key() {
    const R = D.analysis.race, t = R.goal === 'title', lo = t ? 'title_if_loss' : 'podium_if_loss', hi = t ? 'title_if_win' : 'podium_if_win';
    const ds = R.decisive.filter(d => d[lo] != null && d[hi] != null).slice(0, 5); if (!ds.length) return '';
    const mx = Math.max(...ds.map(d => d[hi])) * 1.05;
    return TE.section('Nuestros partidos clave', `<div class="swing-h"><span></span><span>Si perdemos → si ganamos</span></div><ul class="rows">${ds.map(d => `<li class="two"><span class="grow">${TE.teamLink(d.opp)}<small>Jornada ${d.round} · ganamos ${`el ${TE.side(TE.match(d.id), TE.FOCUS).txt[0]}`} de las veces</small></span>${TE.swing(d[lo], d[hi], mx)}</li>`).join('')}</ul>
      <p class="note">Probabilidad de ${TE.goalName()} según el resultado de cada partido.</p>`, { src: 'pred' });
  }

  function ahead() {
    const all = Object.entries(D.pred.ahead).map(([t, p]) => ({ t, p })).sort((a, b) => a.p - b.p);
    const li = a => `<ul class="bars">${a.map(x => `<li>${TE.teamLink(x.t)}<div><i style="width:${x.p * 100}%"></i></div><b>${TE.prob(x.p)}</b></li>`).join('')}</ul>`;
    const near = all.filter(x => x.p < 0.9), rest = all.filter(x => x.p >= 0.9);
    const r = TE.row(TE.FOCUS), up = all.filter(x => TE.row(x.t).pos < r.pos).sort((a, b) => b.p - a.p)[0] || all[0]; // el rival de delante más alcanzable
    return TE.fold('Acabar por delante de…', `${esc(TE.short(up.t))}, ${TE.prob(up.p)}`, li(near.length ? near : all) + (near.length && rest.length ? TE.more(rest.length === 1 ? 'El que tenemos muy por detrás' : `Los ${rest.length} que tenemos muy por detrás`, li(rest)) : ''), { src: 'pred' });
  }

  function wishes() {
    const w = TE.wishes(D.league.matches, 5).sort((a, b) => a.m.round - b.m.round); // los que más pesan, en el orden en que se juegan
    if (!w.length) return '';
    return TE.fold('Partidos ajenos que nos afectan', w.length, `<div class="swing-h"><span>Lo que nos conviene</span><span>Hoy → si ocurre</span></div><ul class="rows">${w.map(x => TE.wishRow(x, true)).join('')}</ul>
      <p class="note">Nuestras opciones de ${TE.goalName()}. Solo resultados que pueden pasar de verdad: al menos una vez de cada cuatro.</p>`, { src: 'pred' });
  }

  function evolution() {
    const R = D.history?.predictions?.rounds || {}, ks = Object.keys(R).map(Number).sort((a, b) => a - b), g = TE.goalKey();
    if (ks.length < 2) return '';
    const pts = ks.map(r => ({ x: r, y: R[r].teams[TE.FOCUS]?.[`p_${g}`] ?? 0 })).map(p => ({ ...p, tip: `Tras la jornada ${p.x}: ${pct(p.y)}` }));
    return TE.fold('Cómo han cambiado las opciones', `${pct(pts[0].y)} → ${pct(pts[pts.length - 1].y)}`, C.lines([{ name: 'Nosotros', color: 'var(--us)', width: 3, label: false, points: pts }], { width: TE.chartW(), height: 210, pr: 14, ymin: 0, ymax: Math.min(1, Math.max(0.4, ...pts.map(p => p.y)) * 1.1), yfmt: v => Math.round(v * 100) + ' %', xfmt: v => 'J' + v, label: `Probabilidad de ${TE.goalName()} tras cada jornada` }) +
      '<p class="note">Reconstruido con lo que se sabía tras cada jornada, sin resultados posteriores.</p>', { src: 'pred' });
  }

  function detail() {
    const diff = D.analysis.schedule_difficulty, ts = TE.teams().filter(t => diff[t]?.index != null).sort((a, b) => diff[b].index - diff[a].index);
    const w = TE.chartW();
    return TE.more('Más datos: calendario restante y puntos finales de todos', `<div class="cols"><div><h3>Quién tiene el calendario más duro</h3><ul class="bars">${ts.map(t => `<li class="${t === TE.FOCUS ? 'me' : ''}">${TE.teamLink(t)}<div><i class="g" style="width:${diff[t].index}%"></i></div><b>${Math.round(diff[t].index)}</b></li>`).join('')}</ul><p class="note">De 0 a 100: puntos que se dejaría un equipo medio ante esos rivales. No cuenta los partidos contra el equipo retirado.</p></div>
      <div><h3>Puntos finales previstos</h3>${C.ranges(D.pred.table.map(r => ({ label: TE.short(r.team), lo: r.pts_q[0], q1: r.pts_q[1], mid: r.exp_pts, q3: r.pts_q[3], hi: r.pts_q[4], strong: r.team === TE.FOCUS, tip: `${TE.short(r.team)}: ${f1(r.exp_pts)} puntos previstos<br>90 % entre ${Math.round(r.pts_q[0])} y ${Math.round(r.pts_q[4])}` })), { width: w, label: 'Puntos finales previstos por equipo' })}<p class="note">Punto: media. Barra gruesa: 50 % central. Línea: 90 %.</p></div></div>`);
  }
})();
