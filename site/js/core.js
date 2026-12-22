/* Base común: datos, formato, componentes y cálculos derivados que usan todas las pantallas. */
(function () {
  const C = window.Charts, esc = C.esc;
  const TE = window.TE = { C, esc, D: {}, FOCUS: 'THE ENTES', views: {} };
  const D = TE.D;
  TE.$ = s => document.querySelector(s);
  TE.$$ = s => [...document.querySelectorAll(s)];

  // ------------------------------------------------------------ formato
  const dec = TE.dec = (v, d) => (+v).toFixed(d).replace('.', ',').replace('-', '−');
  TE.pct = (p, d = 0) => p == null ? '—' : p > 0 && p < 0.005 ? '<1\u00a0%' : p > 0.995 && p < 1 ? '>99\u00a0%' : dec(p * 100, d) + '\u00a0%';
  TE.f1 = v => v == null ? '—' : dec(v, 1);
  TE.sign = v => v > 0 ? '+' + v : String(v).replace('-', '−');
  TE.ord = n => n + '.º';
  TE.date = (d, long) => d ? new Date(d + 'T12:00:00').toLocaleDateString('es-ES', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { weekday: 'short', day: 'numeric', month: 'short' }) : 'Sin fecha';
  TE.dateTime = s => s ? new Date(s).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
  TE.plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  // «APELLIDOS, NOMBRE» de la Federación -> «Nombre Apellidos»
  TE.person = s => {
    const [ap, no] = String(s).split(',').map(x => x.trim());
    return [no, ap].filter(Boolean).join(' ').toLocaleLowerCase('es').replace(/(^|[\s\-'’])(\p{L})/gu, (_, a, b) => a + b.toLocaleUpperCase('es'));
  };

  // ------------------------------------------------------------ equipos y partidos
  const SHORT = {}, CODE = {}, BY_CODE = {};
  TE.short = t => SHORT[t] || t;
  TE.slug = t => CODE[t];
  TE.teamBySlug = s => BY_CODE[s];
  TE.pred = t => D.pred.table.find(r => r.team === t);
  TE.row = t => D.league.standings.find(r => r.team === t);
  TE.teams = () => D.league.teams.filter(t => !t.retired).map(t => t.name);
  TE.teamLink = t => `<a class="team" href="#/equipos/${TE.slug(t)}">${esc(TE.short(t))}</a>`;
  TE.isUs = m => m.home === TE.FOCUS || m.away === TE.FOCUS;
  TE.match = id => D.league.matches.find(m => m.id === id);
  TE.impact = id => D.pred.impact.find(x => x.id === id);

  /* Un partido visto desde un equipo: probabilidades y goles proyectados en su orden. */
  TE.side = (m, t) => {
    const home = m.home === t, o = { home, opp: home ? m.away : m.home, gf: home ? m.hg : m.ag, ga: home ? m.ag : m.hg };
    if (m.fc) {
      o.win = m.fc.p[home ? 0 : 2]; o.draw = m.fc.p[1]; o.loss = m.fc.p[home ? 2 : 0];
      o.xf = m.fc.xg[home ? 0 : 1]; o.xa = m.fc.xg[home ? 1 : 0];
    }
    return o;
  };
  /* Qué pasa con nuestro objetivo según el resultado de un partido. */
  TE.goalKey = () => D.analysis.race.goal === 'title' ? 'title' : 'podium';
  TE.goalName = () => TE.goalKey() === 'title' ? 'título' : 'podio';
  TE.goalP = r => TE.goalKey() === 'title' ? r.p_title : r.p_podium;
  TE.ours = () => D.league.matches.filter(m => TE.isUs(m) && m.status === 'scheduled').sort((a, b) => a.round - b.round);

  /* Resultado ajeno que más nos conviene en un partido. */
  TE.wish = m => {
    const x = TE.impact(m.id), g = TE.goalKey(); if (!x) return null;
    const v = ['home', 'draw', 'away'].map(k => ({ k, n: x['n_' + k], p: x[`${g}_if_${k}`] })).filter(o => o.p != null).sort((a, b) => b.p - a.p);
    if (v.length < 2) return null;
    const best = v[0], worst = v[v.length - 1];
    // si la diferencia cabe en el error de la simulación, no hay nada que recomendar
    const se = Math.sqrt(best.p * (1 - best.p) / best.n + worst.p * (1 - worst.p) / worst.n);
    if (best.p - worst.p < 3 * se) return null;
    return { m, best: best.p, worst: worst.p, swing: best.p - worst.p,
      txt: best.k === 'draw' ? 'empate' : 'gana ' + TE.short(best.k === 'home' ? m.home : m.away) };
  };

  // ------------------------------------------------------------ comparación con la liga
  const TRAITS = [
    { k: 'nivel', label: 'Nivel general', low: true, val: t => D.analysis.ranks.overall[t], txt: () => 'según el modelo' },
    { k: 'ataque', label: 'Ataque', val: t => D.analysis.team_stats[t].gf_pm, txt: v => `${TE.f1(v)} goles por partido` },
    { k: 'defensa', label: 'Defensa', low: true, val: t => D.analysis.team_stats[t].ga_pm, txt: v => `${TE.f1(v)} encajados por partido` },
    { k: 'forma', label: 'Forma', val: t => D.analysis.team_stats[t].form_pts, txt: v => `${v} de 15 puntos` },
    { k: 'final', label: 'Tramo final', val: t => { const a = agg(t); return a ? (last(a.gf_bucket) - last(a.ga_bucket)) / a.matches_with_acta : null; }, txt: v => `${v > 0 ? '+' : ''}${TE.f1(v)} goles por partido desde el 41’` },
    { k: 'disciplina', label: 'Disciplina', low: true, val: t => { const a = agg(t); return a ? (a.yellow + a.red) / a.matches_with_acta : null; }, txt: v => `${TE.f1(v)} tarjetas por partido` },
  ];
  const last = a => a[a.length - 1];
  const sum = a => a.reduce((x, y) => x + y, 0);
  const agg = TE.agg = t => { const a = D.analysis.team_agg?.teams[t]; return a && a.matches_with_acta ? a : null; };
  TE.trait = (tr, t) => {
    const v = tr.val(t); if (v == null || isNaN(v)) return null;
    const all = TE.teams().map(tr.val).filter(x => x != null && !isNaN(x));
    return { v, n: all.length, rank: 1 + all.filter(x => tr.low ? x < v : x > v).length, txt: tr.txt(v) };
  };
  TE.TRAITS = TRAITS;

  /* Rasgos de un equipo en frases. Cada una lleva la cifra que la sostiene; si no hay dato, no hay frase. */
  TE.reading = t => {
    const st = D.analysis.team_stats[t], a = agg(t), out = [];
    const add = (good, txt, why) => out.push({ good, txt, why });
    const at = TE.trait(TRAITS[1], t), de = TE.trait(TRAITS[2], t);
    if (at.rank <= 3) add(true, at.rank === 1 ? 'El ataque más goleador de la liga' : `${TE.ord(at.rank)} ataque de la liga`, at.txt);
    if (at.rank > at.n - 3) add(false, 'Le cuesta marcar', `${at.txt}, ${TE.ord(at.rank)} de ${at.n}`);
    if (de.rank <= 3) add(true, de.rank === 1 ? 'La defensa menos goleada' : `${de.rank}.ª mejor defensa de la liga`, de.txt);
    if (de.rank > de.n - 3) add(false, 'Encaja mucho', `${de.txt}, ${TE.ord(de.rank)} de ${de.n}`);
    if (st.form_pts >= 12) add(true, 'Llega en racha', `${st.form_pts} de los últimos 15 puntos`);
    if (st.form_pts <= 4 && st.form.length >= 4) add(false, 'Llega en mal momento', `${st.form_pts} de los últimos 15 puntos`);
    const hi = st.by_tier.alto;
    if (hi && hi.n >= 3 && hi.ppg >= 1.5) add(true, 'Puntúa ante los de arriba', `${TE.f1(hi.ppg)} puntos por partido en ${hi.n} partidos`);
    if (hi && hi.n >= 3 && hi.ppg <= 0.5) add(false, 'Sufre ante los de arriba', `${TE.f1(hi.ppg)} puntos por partido en ${hi.n} partidos`);
    if (a) {
      const di = TE.trait(TRAITS[5], t);
      if (di.rank > di.n - 2 && di.v >= 1) add(false, di.rank === di.n ? 'El equipo con más tarjetas' : 'Ve muchas tarjetas', di.txt);
      if (a.top_scorer_share < 0.22 && a.distinct_scorers >= 8) add(true, 'Marca cualquiera', `${a.distinct_scorers} goleadores distintos`);
      if (a.top_scorer_share >= 0.35) add(false, 'Depende de un goleador', `marca el ${TE.pct(a.top_scorer_share)} de sus goles`);
      if (a.scored_first.n >= 4 && a.scored_first.w === a.scored_first.n) add(true, 'Si marca primero, gana', `${a.scored_first.w} de ${a.scored_first.n} partidos`);
      if (a.conceded_first.n >= 3 && a.conceded_first.w === 0) add(false, 'Si encaja primero, no remonta', `0 victorias en ${a.conceded_first.n} partidos`);
      const gf = sum(a.gf_bucket), ga = sum(a.ga_bucket);
      if (gf >= 10 && last(a.gf_bucket) / gf >= 0.33) add(true, 'Peligro al final', `el ${TE.pct(last(a.gf_bucket) / gf)} de sus goles llega desde el 41’`);
      if (ga >= 10 && last(a.ga_bucket) / ga >= 0.33) add(false, 'Se cae al final', `el ${TE.pct(last(a.ga_bucket) / ga)} de lo que encaja llega desde el 41’`);
    }
    const gap = TE.trait(TRAITS[0], t).rank - TE.row(t).pos;
    if (gap >= 3) add(false, 'Va por encima de su nivel', `${TE.ord(TE.row(t).pos)} en la tabla, ${TE.ord(TE.row(t).pos + gap)} según el modelo`);
    if (gap <= -3) add(true, 'Es mejor de lo que dice la tabla', `${TE.ord(TE.row(t).pos)} en la tabla, ${TE.ord(TE.row(t).pos + gap)} según el modelo`);
    return out;
  };

  // ------------------------------------------------------------ componentes
  const SRC = { off: ['Oficial', 'Dato publicado por la Federación'], calc: ['Calculado', 'Calculado a partir de resultados y actas oficiales'], pred: ['Predicción', 'Estimación del modelo, no es un hecho'] };
  TE.src = k => `<span class="src ${k}" data-tip="${SRC[k][1]}">${SRC[k][0]}</span>`;
  TE.section = (title, body, o = {}) => `<section class="sec ${o.cls || ''}" ${o.id ? `id="${o.id}"` : ''}><header><h2>${title}</h2>${o.src ? TE.src(o.src) : ''}</header>${body}</section>`;
  /* Dos columnas independientes: cada una apila sus secciones y no quedan huecos. */
  TE.cols = (a, b) => `<div class="cols"><div class="col">${a}</div><div class="col">${b}</div></div>`;
  TE.more = (label, body) => `<details class="more"><summary>${label}</summary><div>${body}</div></details>`;
  const RES = { G: 'Ganado', E: 'Empatado', P: 'Perdido' };
  TE.form = arr => `<span class="form" role="img" aria-label="Últimos resultados: ${arr.map(r => RES[r]).join(', ')}">${arr.map(r => `<i class="f ${r}">${r}</i>`).join('')}</span>`;
  TE.empty = t => `<p class="empty">${t}</p>`;

  /* Barra victoria / empate / derrota siempre desde el punto de vista de un equipo. */
  TE.wdl = (s, flip) => { // flip: coloca nuestra victoria a la derecha, bajo nuestro nombre
    const o = [['w', 'Ganamos', s.win], ['d', 'Empate', s.draw], ['l', 'Perdemos', s.loss]]; if (flip) o.reverse();
    const v = o.map(x => x[2]), names = o.map(x => x[1]);
    return `<div class="wdl" role="img" aria-label="${names.map((n, i) => `${n} ${TE.pct(v[i])}`).join(', ')}">
      <div class="wdl-bar">${v.map((p, i) => `<i class="${o[i][0]}" style="flex:${p}"></i>`).join('')}</div>
      <div class="wdl-leg">${v.map((p, i) => `<span><b>${TE.pct(p)}</b> ${names[i]}</span>`).join('')}</div></div>`;
  };
  /* Dos extremos de una probabilidad: qué queda si sale mal y si sale bien. */
  TE.swing = (lo, hi, max, a = 'si perdemos', b = 'si ganamos') => {
    const x = v => Math.min(100, v / max * 100);
    return `<div class="swing" role="img" aria-label="${TE.pct(lo)} ${a}, ${TE.pct(hi)} ${b}"><span>${TE.pct(lo)}</span><div><i style="left:${x(lo)}%;width:${x(hi) - x(lo)}%"></i></div><b>${TE.pct(hi)}</b></div>`;
  };
  TE.results = (ms, n) => `<ul class="rows">${ms.map(m => `<li><i class="f ${m.r}" title="${RES[m.r]}">${m.r}</i><span class="grow">${esc(TE.short(m.opp))}<small>Jornada ${m.round}${m.admin ? ' · resultado administrativo' : ''}</small></span><b class="score">${m.gf}–${m.ga}</b></li>`).join('')}</ul>`;
  TE.seg = (id, opts, cur, label) => `<div class="seg" id="${id}" role="group" aria-label="${label}">${opts.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${k === cur}">${l}</button>`).join('')}</div>`;
  TE.onSeg = (id, fn) => { const el = TE.$('#' + id); if (el) el.addEventListener('click', e => { const b = e.target.closest('button'); if (b) fn(b.dataset.k); }); };
  /* Ancho real para que el texto de los SVG no encoja en el móvil. */
  TE.chartW = (half = true) => { const w = Math.min(1120, window.innerWidth - 32); return Math.max(300, Math.round(half && window.innerWidth >= 900 ? (w - 48) / 2 : w)); };

  // ------------------------------------------------------------ jugadores
  TE.players = t => (D.players?.players || []).filter(p => !t || p.team === t);
  TE.suspended = t => (D.players?.sanctions || []).filter(x => x.team === t && x.pending_est > 0);

  // ------------------------------------------------------------ carga
  TE.load = async function () {
    const files = { league: 'league', model: 'model', predictions: 'pred', analysis: 'analysis', history: 'history', status: 'status', players: 'players' };
    const v = Date.now() / 3.6e6 | 0;
    await Promise.all(Object.entries(files).map(async ([f, k]) => {
      try { const r = await fetch(`data/${f}.json?v=${v}`); D[k] = r.ok ? await r.json() : null; } catch (e) { D[k] = null; }
    }));
    if (!D.league || !D.pred || !D.analysis || !D.model) throw new Error('faltan datos');
    TE.FOCUS = D.league.meta.team;
    D.league.teams.forEach(t => {
      SHORT[t.name] = t.short;
      const s = t.short.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      CODE[t.name] = s; BY_CODE[s] = t.name;
    });
  };
})();
