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
  /* Reparte `total` en enteros sin que se pierda ni sobre nada (restos mayores): 60,5 + 7,6 + 31,9 -> 60 + 8 + 32.
     Todo lo que se lea como partes de un todo pasa por aquí; redondear cada cifra por su lado daba 99 o 101. */
  TE.split = (ps, total = 100) => {
    const s = ps.reduce((a, b) => a + b, 0) || 1, x = ps.map(p => p / s * total), n = x.map(Math.floor);
    const left = Math.round(total - n.reduce((a, b) => a + b, 0));
    x.map((v, i) => ({ i, r: v - n[i], v })).sort((a, b) => b.r - a.r || b.v - a.v).slice(0, left).forEach(o => n[o.i]++);
    return n;
  };
  TE.pcts = ps => TE.split(ps).map((n, i) => n === 0 && ps[i] > 0 ? '<1\u00a0%' : n === 100 && ps[i] < 1 ? '>99\u00a0%' : n + '\u00a0%');
  /* Probabilidad salida de una simulación: que no haya pasado nunca no significa que sea imposible. */
  TE.prob = p => p == null ? '—' : p <= 0 ? '<1\u00a0%' : p >= 1 ? '>99\u00a0%' : TE.pct(p);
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
  TE.teamHref = t => `#/equipo/${TE.slug(t)}`;
  TE.teamLink = t => `<a class="team" href="${TE.teamHref(t)}">${esc(TE.short(t))}</a>`;
  TE.isUs = m => m.home === TE.FOCUS || m.away === TE.FOCUS;
  TE.match = id => D.league.matches.find(m => m.id === id);
  TE.impact = id => D.pred.impact.find(x => x.id === id);

  /* Un partido visto desde un equipo: probabilidades y goles proyectados en su orden. */
  TE.side = (m, t) => {
    const home = m.home === t, o = { home, opp: home ? m.away : m.home, gf: home ? m.hg : m.ag, ga: home ? m.ag : m.hg };
    if (m.fc) {
      o.win = m.fc.p[home ? 0 : 2]; o.draw = m.fc.p[1]; o.loss = m.fc.p[home ? 2 : 0];
      o.txt = TE.pcts(m.fc.p); if (!home) o.txt.reverse(); // ganar, empatar y perder, ya redondeados
      o.xf = m.fc.xg[home ? 0 : 1]; o.xa = m.fc.xg[home ? 1 : 0];
    }
    return o;
  };
  /* Los tres objetivos. Donde solo cabe uno se usa el principal: el título si está a tiro y, si no, el top 3. */
  TE.GOALS = { title: { n: 1, slug: 'campeones', name: 'Campeones', of: 'título', be: 'ser campeones' }, podium: { n: 3, slug: 'top-3', name: 'Top 3', of: 'top 3', be: 'acabar en el top 3' }, top5: { n: 5, slug: 'top-5', name: 'Top 5', of: 'top 5', be: 'acabar en el top 5' } };
  TE.goalKey = () => D.analysis.race.goal === 'title' ? 'title' : 'podium';
  TE.goalName = (g = TE.goalKey()) => TE.GOALS[g].of;
  TE.goalP = (r, g = TE.goalKey()) => g === 'title' ? r.p_title : g === 'podium' ? r.p_podium : Math.min(1, sum(r.pos_probs.slice(0, TE.GOALS[g].n)));
  /* Opciones tras cada jornada. La última es la predicción publicada: la misma cifra que se lee en las demás pantallas. */
  TE.oddsRounds = () => { const R = D.history?.predictions?.rounds || {}; return Object.keys(R).map(Number).filter(k => R[k].teams[TE.FOCUS]?.pos_probs).sort((a, b) => a - b); };
  TE.oddsAt = (k, g) => TE.goalP(k === TE.oddsRounds().pop() && TE.pred(TE.FOCUS) || D.history.predictions.rounds[k].teams[TE.FOCUS], g);
  /* Enteros que suman 100 y que cuadran con el título, el top 3 y el top 5 que se leen al lado. */
  TE.wholePos = r => {
    const cut = ['title', 'podium', 'top5'].map(g => Math.round(TE.goalP(r, g) * 100)), p = r.pos_probs;
    return [cut[0], ...TE.split(p.slice(1, 3), cut[1] - cut[0]), ...TE.split(p.slice(3, 5), cut[2] - cut[1]), ...TE.split(p.slice(5), 100 - cut[2])];
  };
  /* Qué toca hoy: preparar el partido, seguir la jornada o leer lo que ha pasado. */
  TE.now = () => new Date();
  TE.days = d => Math.round((new Date(d + 'T12:00:00') - new Date(TE.now().toDateString() + ' 12:00')) / 864e5);
  TE.phase = () => {
    const nm = D.analysis.next_match, d = nm && TE.match(nm.match.id).date, m = TE.lastOurs();
    if (m && m.date && TE.days(m.date) >= -1) return 'after'; // el día del partido y el siguiente
    return d && TE.days(d) <= 0 ? 'matchday' : 'week';
  };
  TE.wide = () => window.innerWidth >= 900;
  TE.forecast = id => D.history?.matches?.matches?.[id];
  /* Reparte `total` según unos pesos sin pasar del tope de cada parte. */
  TE.shareOut = (total, w, cap) => {
    const out = w.map(() => null); let left = total, open = w.map((_, i) => i);
    while (open.length) {
      const s = sum(open.map(i => w[i])), over = open.filter(i => left * w[i] / s > cap[i]);
      if (!over.length) { TE.split(open.map(i => w[i]), left).forEach((v, j) => { out[open[j]] = v; }); break; }
      over.forEach(i => { out[i] = cap[i]; left -= cap[i]; }); open = open.filter(i => out[i] == null);
    }
    return out;
  };
  /* Título o top 3 sin predicciones: se calcula una vez por cada actualización de datos. */
  let exact;
  TE.exact = () => {
    const at = D.league.meta.generated_at; if (exact && exact.at === at) return exact;
    const P = D.model.sim_params, base = Object.fromEntries(Object.entries(P.base).filter(([t]) => TE.teams().includes(t)).map(([t, b]) => [t, b.points]));
    return exact = { at, podium: window.Exact.race(base, P.remaining, TE.FOCUS, 3), title: window.Exact.race(base, P.remaining, TE.FOCUS, 1) };
  };
  TE.ours = () => D.league.matches.filter(m => TE.isUs(m) && m.status === 'scheduled').sort((a, b) => a.round - b.round);

  /* Qué nos conviene en un partido ajeno: los desenlaces que suben nuestras opciones y lo probables que son.
     Se descarta lo que casi nunca pasa (menos de una vez de cada cuatro) y lo que no movería la cifra que se ve. */
  TE.wish = (m, g = TE.goalKey()) => {
    const x = TE.impact(m.id); if (!x || !m.fc) return null;
    const now = TE.goalP(TE.pred(TE.FOCUS), g), whole = TE.split(m.fc.p);
    const good = ['home', 'draw', 'away'].map((k, i) => ({ k, n: x['n_' + k], p: x[`${g}_if_${k}`], odds: m.fc.p[i], shown: whole[i] })).filter(o => o.p != null && o.p > now);
    if (!good.length || good.length === 3) return null;
    const n = sum(good.map(o => o.n)), then = sum(good.map(o => o.n * o.p)) / n, odds = sum(good.map(o => o.odds)), gain = then - now;
    // si la mejora cabe en el error de la simulación, no hay nada que recomendar
    if (odds < TE.MIN_ODDS || gain < 3 * Math.sqrt(then * (1 - then) / n) || TE.pct(then) === TE.pct(now)) return null;
    const h = TE.short(m.home), a = TE.short(m.away);
    const txt = { home: `gane ${h}`, draw: 'empaten', away: `gane ${a}`, 'home+draw': `no gane ${a}`, 'draw+away': `no gane ${h}`, 'home+away': 'no empaten' }[good.map(o => o.k).join('+')];
    return { m, now, then, odds, value: odds * gain, txt, shown: sum(good.map(o => o.shown)) + '\u00a0%' };
  };
  TE.MIN_ODDS = 0.25;
  TE.wishRow = (x, round) => `<li><span class="grow">${esc(TE.short(x.m.home))} – ${esc(TE.short(x.m.away))}<small class="b">${round ? `J${x.m.round} · que` : 'Que'} ${esc(x.txt)} <span class="nb">(posible al ${x.shown})</span></small></span><span class="ft"><small>${TE.pct(x.now)}</small>${TE.ico('right')}<b>${TE.pct(x.then)}</b></span></li>`;
  TE.wishes = (ms, n, g) => ms.filter(m => m.status === 'scheduled' && !TE.isUs(m)).map(m => TE.wish(m, g)).filter(Boolean).sort((a, b) => b.value - a.value).slice(0, n);

  // ------------------------------------------------------------ comparación con la liga
  const TRAITS = [
    { k: 'nivel', label: 'Nivel general', words: ['Alto', 'Medio', 'Bajo'], low: true, val: t => D.analysis.ranks.overall[t], txt: () => 'según el modelo de predicción' },
    { k: 'ataque', label: 'Ataque', val: t => D.analysis.team_stats[t].gf_pm, txt: v => `${TE.f1(v)} goles por partido` },
    { k: 'defensa', label: 'Defensa', low: true, val: t => D.analysis.team_stats[t].ga_pm, txt: v => `${TE.f1(v)} encajados por partido` },
    { k: 'forma', label: 'Forma', words: ['Buena', 'Normal', 'Mala'], val: t => D.analysis.team_stats[t].form_pts, txt: v => `${v} de 15 puntos` },
    { k: 'final', label: 'Tramo final', val: t => { const a = agg(t); return a ? (last(a.gf_bucket) - last(a.ga_bucket)) / a.matches_with_acta : null; }, txt: v => `${v > 0 ? '+' : ''}${TE.f1(v)} goles por partido desde el 41’` },
    { k: 'disciplina', label: 'Disciplina', words: ['Pocas tarjetas', 'Normal', 'Muchas tarjetas'], low: true, val: t => { const a = agg(t); return a ? (a.yellow + a.red) / a.matches_with_acta : null; }, txt: v => `${TE.f1(v)} tarjetas por partido` },
  ];
  const last = a => a[a.length - 1];
  const sum = a => a.reduce((x, y) => x + y, 0);
  const agg = TE.agg = t => { const a = D.analysis.team_agg?.teams[t]; return a && a.matches_with_acta ? a : null; };
  TE.trait = (tr, t) => {
    const v = tr.val(t); if (v == null || isNaN(v)) return null;
    const all = TE.teams().map(tr.val).filter(x => x != null && !isNaN(x));
    const rank = 1 + all.filter(x => tr.low ? x < v : x > v).length, third = rank <= all.length / 3 ? 0 : rank <= all.length * 2 / 3 ? 1 : 2;
    return { v, n: all.length, rank, third, word: (tr.words || ['Fuerte', 'Normal', 'Flojo'])[third], txt: tr.txt(v) };
  };
  TE.TRAITS = TRAITS;

  /* Rasgos de un equipo en frases. Cada una lleva la cifra que la sostiene; si no hay dato, no hay frase. */
  TE.reading = t => {
    const st = D.analysis.team_stats[t], a = agg(t), out = [], say = (they, we) => t === TE.FOCUS ? we : they; // de nosotros se habla en primera persona
    const add = (good, txt, why) => out.push({ good, txt, why });
    const at = TE.trait(TRAITS[1], t), de = TE.trait(TRAITS[2], t);
    if (at.rank <= 3) add(true, at.rank === 1 ? 'El ataque más goleador de la liga' : `${TE.ord(at.rank)} ataque de la liga`, at.txt);
    if (at.rank > at.n - 3) add(false, say('Le cuesta marcar', 'Nos cuesta marcar'), `${at.txt}, ${TE.ord(at.rank)} de ${at.n}`);
    if (de.rank <= 3) add(true, de.rank === 1 ? 'La defensa menos goleada' : `${de.rank}.ª mejor defensa de la liga`, de.txt);
    if (de.rank > de.n - 3) add(false, say('Encaja mucho', 'Encajamos mucho'), `${de.txt}, ${TE.ord(de.rank)} de ${de.n}`);
    if (st.form_pts >= 12) add(true, say('Llega en racha', 'Llegamos en racha'), `${st.form_pts} de los últimos 15 puntos`);
    if (st.form_pts <= 4 && st.form.length >= 4) add(false, say('Llega en mal momento', 'Llegamos en mal momento'), `${st.form_pts} de los últimos 15 puntos`);
    const hi = st.by_tier.alto;
    if (hi && hi.n >= 3 && hi.ppg >= 1.5) add(true, say('Puntúa ante los de arriba', 'Puntuamos ante los de arriba'), `${TE.f1(hi.ppg)} puntos por partido en ${hi.n} partidos`);
    if (hi && hi.n >= 3 && hi.ppg <= 0.5) add(false, say('Sufre ante los de arriba', 'Sufrimos ante los de arriba'), `${TE.f1(hi.ppg)} puntos por partido en ${hi.n} partidos`);
    if (a) {
      const di = TE.trait(TRAITS[5], t);
      if (di.rank > di.n - 2 && di.v >= 1) add(false, di.rank === di.n ? 'El equipo con más tarjetas' : say('Ve muchas tarjetas', 'Vemos muchas tarjetas'), di.txt);
      if (a.top_scorer_share < 0.22 && a.distinct_scorers >= 8) add(true, 'Marca cualquiera', `${a.distinct_scorers} goleadores distintos`);
      if (a.top_scorer_share >= 0.35) add(false, say('Depende de un goleador', 'Dependemos de un goleador'), `marca el ${TE.pct(a.top_scorer_share)} de ${say('sus', 'nuestros')} goles`);
      if (a.scored_first.n >= 4 && a.scored_first.w === a.scored_first.n) add(true, say('Si marca primero, gana', 'Si marcamos primero, ganamos'), `${a.scored_first.w} de ${a.scored_first.n} partidos`);
      if (a.conceded_first.n >= 3 && a.conceded_first.w === 0) add(false, say('Si encaja primero, no remonta', 'Si encajamos primero, no remontamos'), `0 victorias en ${a.conceded_first.n} partidos`);
      const gf = sum(a.gf_bucket), ga = sum(a.ga_bucket);
      const late = TE.teams().map(agg).filter(Boolean).map(x => last(x.gf_bucket) / x.matches_with_acta);
      if (gf >= 10 && last(a.gf_bucket) / gf >= 0.33 && last(a.gf_bucket) / a.matches_with_acta >= sum(late) / late.length) add(true, 'Peligro al final', `el ${TE.pct(last(a.gf_bucket) / gf)} de ${say('sus', 'nuestros')} goles llega desde el 41’`);
      if (ga >= 10 && last(a.ga_bucket) / ga >= 0.33) add(false, say('Se cae al final', 'Nos caemos al final'), `el ${TE.pct(last(a.ga_bucket) / ga)} de lo que ${say('encaja', 'encajamos')} llega desde el 41’`);
    }
    const gap = TE.trait(TRAITS[0], t).rank - TE.row(t).pos;
    if (gap >= 3) add(false, say('Va por encima de su nivel', 'Vamos por encima de nuestro nivel'), `${TE.ord(TE.row(t).pos)} en la tabla, ${TE.ord(TE.row(t).pos + gap)} según el modelo`);
    if (gap <= -3) add(true, say('Es mejor de lo que dice la tabla', 'Somos mejores de lo que dice la tabla'), `${TE.ord(TE.row(t).pos)} en la tabla, ${TE.ord(TE.row(t).pos + gap)} según el modelo`);
    return out;
  };

  // ------------------------------------------------------------ componentes
  const SRC = { off: ['Oficial', 'Dato publicado por la Federación'], calc: ['Calculado', 'Calculado a partir de resultados y actas oficiales'], pred: ['Predicción', 'Estimación del modelo, no es un hecho'] };
  TE.src = k => `<span class="src" data-tip="${SRC[k][1]}">${SRC[k][0]}</span>`;
  /* Tarjeta: título, de dónde sale el dato y, si hace falta, un control a la derecha. */
  TE.section = (title, body, o = {}) => `<section class="sec ${o.cls || ''}"><header><h2>${title}</h2>${o.side || (o.src ? TE.src(o.src) : '')}</header>${body}</section>`;
  /* Dos columnas independientes: cada una apila sus tarjetas y no quedan huecos. En el móvil, una debajo de otra. */
  TE.cols = (a, b) => `<div class="cols"><div class="col">${a}</div><div class="col">${b}</div></div>`;
  TE.more = (label, body) => `<details class="more"><summary>${label}</summary><div>${body}</div></details>`;
  TE.empty = t => `<p class="empty">${t}</p>`;
  /* Cabecera de una ficha: volver, escudo o dorsal, nombre y botones. */
  TE.head = ({ up, icon = '', title, sub, right = '' }) => `<header class="ph"><a class="ib back" href="${(TE.from && TE.from()) || up}" aria-label="Volver">${TE.ico('left')}</a>${icon}<div class="grow"><h1>${title}</h1>${sub ? `<p>${sub}</p>` : ''}</div>${right}</header>`;
  const RES = { G: 'Ganado', E: 'Empatado', P: 'Perdido' };
  TE.res = s => s.gf > s.ga ? 'G' : s.gf < s.ga ? 'P' : 'E';
  TE.f = r => `<i class="f ${r}" title="${RES[r]}">${r}</i>`;
  TE.form = arr => `<span class="form" role="img" aria-label="Últimos resultados: ${arr.map(r => RES[r]).join(', ')}">${arr.map(r => `<i class="f ${r}">${r}</i>`).join('')}</span>`;

  /* Pestañas de una sección: [dirección, nombre]. Caben todas sin deslizar y se quedan a la vista al bajar. */
  TE.tabs = (label, base, tabs, cur, cls = '') => `<nav class="subnav ${cls}" aria-label="${label}">${tabs.map(([k, l]) => `<a href="#/${base}${k ? '/' + k : ''}" ${k === cur ? 'aria-current="page"' : ''}>${l}</a>`).join('')}</nav>`;
  /* Una fila por equipo y la raya tras el tercero. head: [título, clase, nombre completo]. moved: cambio de puesto. */
  TE.table = (head, rows, o = {}) => `<table class="t league"><thead><tr><th class="ps">#</th>${o.moved ? '<th class="mv"><span class="sr">Cambio</span></th>' : ''}<th>Equipo</th>${head.map(([l, c, full]) => `<th class="n ${c || ''}" ${full ? `aria-label="${full}"` : ''}>${l}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(([i, t, cells]) => `<tr class="tap ${t === TE.FOCUS ? 'me' : ''} ${i === 3 ? 'cut' : ''}"><td class="ps">${i}</td>${o.moved ? `<td class="mv">${TE.moved(t)}</td>` : ''}<td><a class="who" href="${TE.teamHref(t)}">${TE.badge(t, 'sm')}<span>${esc(TE.short(t))}</span></a></td>${cells.map((c, j) => `<td class="n ${head[j][1] || ''}">${c}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
  /* Puestos ganados o perdidos en la última jornada. */
  TE.moved = t => { const e = D.league.evolution?.[t] || [], d = e.length > 1 ? e[e.length - 2].pos - e[e.length - 1].pos : 0; return d ? `<span class="${d > 0 ? 'up' : 'down'}" role="img" aria-label="${d > 0 ? 'Sube' : 'Baja'} ${Math.abs(d)}" data-tip="${d > 0 ? 'Sube' : 'Baja'} ${TE.plural(Math.abs(d), 'puesto', 'puestos')}">${d > 0 ? '▲' : '▼'}</span>` : ''; };

  TE.day = d => d ? new Date(d + 'T12:00:00').toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }) : '–';
  TE.field = v => v ? esc(v.replace(/\s*-\s*Hierba Artificial/i, '').replace(/^NARANJO/, 'Naranjo')) : 'Campo por confirmar';
  /* Partidos de un equipo, uno por línea y siempre con las mismas columnas: jornada, fecha, rival y resultado o pronóstico. */
  TE.games = (ms, t, last = 'Ganar') => `<ul class="gl"><li class="g hd" aria-hidden="true"><span class="j">J</span><span>Fecha</span><span></span><span>Rival</span><span class="v">${last}</span></li>${ms.map(m => {
    const s = TE.side(m, t), gone = m.status === 'fixed', done = m.hg != null && !gone, open = m.status === 'scheduled', link = open ? TE.isUs(m) : TE.report(m.id);
    const v = gone ? '<small>+3 puntos</small>' : done ? `${s.gf}–${s.ga}${TE.f(TE.res(s))}` : open && m.fc ? s.txt[0] : '–';
    const why = gone ? 'equipo retirado' : m.status === 'admin' ? 'administrativo' : m.status === 'void' ? 'sin resultado oficial' : '';
    const body = `<span class="j"><span class="sr">Jornada </span>${m.round}</span><span class="dt">${TE.day(m.date)}${open && m.time ? `<small>${m.time}</small>` : ''}</span>${TE.badge(s.opp, 'sm')}<span class="nm">${esc(TE.short(s.opp))}${why ? `<small>${why}</small>` : ''}</span><span class="v">${v}</span>`;
    return `<li>${link ? `<a class="g" href="#/partido/${encodeURIComponent(m.id)}">${body}</a>` : `<div class="g">${body}</div>`}</li>`;
  }).join('')}</ul>`;
  TE.gamesOf = t => { const xs = D.league.matches.filter(m => m.home === t || m.away === t).sort((a, b) => a.round - b.round), next = m => m.status === 'scheduled' || (m.status === 'fixed' && m.round > D.league.meta.last_round); return { next: xs.filter(next), done: xs.filter(m => !next(m)).reverse() }; };

  /* Barra victoria / empate / derrota siempre desde el punto de vista de un equipo. */
  TE.wdl = (s, flip) => { // flip: coloca nuestra victoria a la derecha, bajo nuestro nombre
    const o = [['w', 'Ganamos', s.win], ['d', 'Empate', s.draw], ['l', 'Perdemos', s.loss]]; if (flip) o.reverse();
    const v = o.map(x => x[2]), names = o.map(x => x[1]), t = TE.pcts(v);
    return `<div role="img" aria-label="${names.map((n, i) => `${n} ${t[i]}`).join(', ')}"><div class="wdl-bar">${v.map((p, i) => `<i class="${o[i][0]}" style="flex:${p}"></i>`).join('')}</div>
      <div class="wl">${v.map((_, i) => `<span><i class="${o[i][0]}"></i>${names[i]} <b>${t[i]}</b></span>`).join('')}</div></div>`;
  };
  /* Dos extremos de una probabilidad: qué queda si sale mal y si sale bien. */
  TE.swing = (lo, hi, max, a = 'si perdemos', b = 'si ganamos') => {
    const x = v => Math.min(100, v / max * 100);
    return `<div class="swing" role="img" aria-label="${TE.pct(lo)} ${a}, ${TE.pct(hi)} ${b}"><span>${TE.pct(lo)}</span><div><i style="left:${x(lo)}%;width:${x(hi) - x(lo)}%"></i></div><b>${TE.pct(hi)}</b></div>`;
  };
  TE.line = (l, v, small) => `<div><dt>${l}${small ? `<small>${small}</small>` : ''}</dt><dd>${v}</dd></div>`;
  TE.seg = (id, opts, cur, label) => `<div class="seg" id="${id}" role="group" aria-label="${label}">${opts.map(([k, l]) => `<button type="button" data-k="${k}" aria-pressed="${k === cur}">${l}</button>`).join('')}</div>`;
  TE.onSeg = (id, fn) => { const el = TE.$('#' + id); if (el) el.addEventListener('click', e => { const b = e.target.closest('button'); if (b) fn(b.dataset.k); }); };
  /* Ancho real de una tarjeta, para que el texto de los SVG no encoja ni crezca. */
  TE.chartW = () => { const w = window.innerWidth; return Math.max(270, Math.round(w >= 900 ? (Math.min(1080, w - 15) - 28 - 12) / 2 - 28 : w >= 720 ? (w - 24 - 10) / 2 - 24 : w - 48)); };

  // ------------------------------------------------------------ identidad: escudos y dorsales
  /* La Federación no publica los escudos. REAL: el que usa cada club en su perfil. DRAWN: ilustraciones nuestras mientras no
     tengamos el suyo; en su ficha y al pie se dice que no son oficiales. Al recibir uno, se guarda en assets/escudos/, se pasa
     a REAL (también en sw.js) y se sube la versión en index.html. Un equipo sin escudo lleva sus tres letras. */
  const REAL = { arsenalgas: 'webp', lortu: 'webp', malacopa: 'webp' };
  const DRAWN = ['a-d-ron-bola', 'adn-versalles-loranca', 'bubble-ham', 'calacas-y-birras', 'dallas-maverick', 'hacen-dano', 'kanayas', 'la-charca', 'matuja', 'naranjitos', 'pedalos', 'sporting-davila'];
  TE.drawn = t => DRAWN.includes(TE.slug(t));
  TE.crest = t => { const s = TE.slug(t), ext = Object.hasOwn(REAL, s) ? REAL[s] : TE.drawn(t) ? 'svg' : ''; return t === TE.FOCUS ? 'assets/escudo-512.png' : ext && `assets/escudos/${s}.${ext}?v=${TE.VERSION || 0}`; };
  TE.code = t => { const w = TE.short(t).normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase().split(/[^A-Z0-9]+/).filter(x => x && !['LA', 'EL', 'LOS', 'LAS', 'THE'].includes(x)); return (w[0] || '?').slice(0, 3); };
  TE.badge = (t, cls = '') => t === TE.FOCUS ? `<span class="badge own ${cls}"><img src="assets/escudo.png" alt=""></span>`
    : TE.crest(t) ? `<span class="badge pic ${cls}"><img src="${TE.crest(t)}" alt="" decoding="async"></span>`
    : `<span class="badge ${cls}" aria-hidden="true"><svg viewBox="0 0 40 44"><path d="M3 4h34v20c0 9-8 14-17 18C11 38 3 33 3 24z"/></svg><b>${esc(TE.code(t))}</b></span>`;
  TE.shirt = (n, t, cls = '') => `<span class="shirt ${t === TE.FOCUS ? 'us' : ''} ${cls}" role="img" aria-label="${n == null ? 'Sin dorsal' : 'Dorsal ' + esc(n)}"><svg viewBox="0 0 44 40" aria-hidden="true"><path d="M15 2 4 7 1 17l8 3v18h26V20l8-3-3-10-11-5c-2 5-12 5-14 0z"/></svg><b>${n == null ? '–' : esc(n)}</b></span>`;

  // ------------------------------------------------------------ selector (sustituye a los desplegables del sistema)
  const ICO = { swap: '<path d="M7 4 3 8l4 4M3 8h14M17 12l4 4-4 4M21 16H7"/>', down: '<path d="m6 9 6 6 6-6"/>', x: '<path d="M6 6l12 12M18 6 6 18"/>', check: '<path d="m5 12 5 5 9-10"/>', left: '<path d="m15 6-6 6 6 6"/>', image: '<path d="M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4"/><circle cx="15.5" cy="9" r="1.2"/>', save: '<path d="M12 4v11M8 11l4 4 4-4M5 20h14"/>', right: '<path d="m9 6 6 6-6 6"/>', share: '<path d="M12 15V3M8 7l4-4 4 4M5 12v8h14v-8"/>', cal: '<path d="M4 6h16v14H4zM4 10h16M8 3v4M16 3v4"/>' };
  TE.ico = k => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICO[k]}</svg>`;
  /* items: [{ id, html, text, on, group }]. Hoja inferior en el móvil y ventana en el ordenador. */
  TE.sheet = function ({ title, items, onPick, search }) {
    const d = document.createElement('dialog'); d.className = 'sheet'; d.setAttribute('aria-label', title);
    const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    const list = q => { let g; const xs = items.filter(x => !q || plain(x.text).includes(plain(q))); return xs.map(x => `${x.group && x.group !== g ? `<p class="sheet-g">${esc(g = x.group)}</p>` : ''}<button type="button" class="opt" data-id="${esc(x.id)}" ${x.on ? 'aria-current="true"' : ''}>${x.html}${x.on ? TE.ico('check') : ''}</button>`).join('') || TE.empty('Nada coincide con la búsqueda.'); };
    d.innerHTML = `<div class="sheet-in"><header><h2>${esc(title)}</h2><button type="button" class="ib" data-x aria-label="Cerrar">${TE.ico('x')}</button></header>${search ? `<input type="search" class="field" placeholder="${esc(search)}" aria-label="${esc(search)}" autocomplete="off">` : ''}<div class="sheet-l">${list('')}</div></div>`;
    const from = document.activeElement, L = d.querySelector('.sheet-l'), opts = () => [...L.querySelectorAll('.opt')];
    d.addEventListener('close', () => { d.remove(); if (from && from.isConnected) from.focus(); });
    d.addEventListener('click', e => {
      if (e.target === d || e.target.closest('[data-x]')) return d.close();
      const b = e.target.closest('.opt'); if (b) { d.close(); onPick(b.dataset.id); }
    });
    d.addEventListener('input', e => { L.innerHTML = list(e.target.value.trim()); });
    d.addEventListener('keydown', e => {
      const o = opts(), i = o.indexOf(document.activeElement), to = { ArrowDown: i + 1, ArrowUp: i < 0 ? o.length - 1 : i - 1, Home: 0, End: o.length - 1 }[e.key];
      if (to == null || (e.target.matches('input') && ['Home', 'End'].includes(e.key))) return;
      e.preventDefault(); (o[Math.max(0, Math.min(o.length - 1, to))] || document.body).focus();
    });
    document.body.appendChild(d); d.showModal();
    const cur = L.querySelector('[aria-current]') || L.querySelector('.opt'); if (cur) { cur.scrollIntoView({ block: 'center' }); cur.focus({ preventScroll: true }); }
  };
  TE.teamItems = (cur, skip, all) => {
    const nm = D.analysis.next_match, tag = t => t === TE.FOCUS ? 'Nosotros' : nm && nm.opponent === t ? 'Próximo rival' : '';
    const ts = D.league.standings.map(s => s.team).filter(t => TE.teams().includes(t) && t !== skip);
    return [...(all ? [{ id: '', text: all, on: !cur, html: `<span class="grow"><b>${esc(all)}</b></span>` }] : []),
      ...ts.map(t => ({ id: TE.slug(t), text: TE.short(t), on: t === cur, html: `<span class="ps">${TE.row(t).pos}</span>${TE.badge(t)}<span class="grow"><b>${esc(TE.short(t))}</b>${tag(t) ? `<small class="tag">${tag(t)}</small>` : ''}</span>${TE.form(D.analysis.team_stats[t].form)}` }))];
  };
  TE.pickBtn = (id, label, html, icon = 'down') => `<button type="button" class="pickbtn" id="${id}" aria-haspopup="dialog"><span class="sr">${label}: </span>${html}${TE.ico(icon)}</button>`;
  TE.on = (sel, ev, fn) => { const el = TE.$(sel); if (el) el.addEventListener(ev, fn); };
  /* Tira de jornadas: se desliza con el dedo y deja centrada la elegida. */
  TE.rounds = (id, rs, cur) => `<div class="strip-nav" id="${id}" role="group" aria-label="Jornada">${rs.map(r => `<button type="button" data-k="${r}" aria-label="Jornada ${r}" aria-pressed="${r === cur}">${r}</button>`).join('')}</div>`;
  TE.onRounds = (id, fn) => { const el = TE.$('#' + id); if (!el) return; const on = el.querySelector('[aria-pressed="true"]'); if (on) el.scrollLeft = on.offsetLeft - el.clientWidth / 2 + on.offsetWidth / 2; TE.onSeg(id, k => fn(+k)); };

  // ------------------------------------------------------------ informes de partido
  TE.report = id => D.reports?.matches[id];
  TE.matchOf = (t, x) => D.league.matches.find(m => m.round === x.round && (m.home === t || m.away === t));
  TE.lastOurs = () => D.league.matches.filter(m => TE.isUs(m) && m.status === 'played' && m.hg != null).sort((a, b) => b.round - a.round)[0];
  /* Lectura de un partido desde un equipo: descanso, ventajas y remontada, contado gol a gol. */
  TE.story = (m, t) => {
    const r = TE.report(m.id); if (!r || !r.goals.length) return null;
    const me = m.home === t ? 0 : 1; let d = 0, lo = 0, hi = 0; const ht = [0, 0];
    const steps = r.goals.map(g => { d += g[1] === me ? 1 : -1; lo = Math.min(lo, d); hi = Math.max(hi, d); if (g[0] != null && g[0] <= D.reports.half) ht[g[1] === me ? 0 : 1]++; return { min: g[0], ours: g[1] === me, pid: g[2], type: g[3], d }; });
    return { steps, ht, lo, hi, first: steps[0].ours, complete: r.complete };
  };
  TE.player = id => D.players?.players.find(p => p.id === id);

  // ------------------------------------------------------------ jugadores
  TE.players = t => (D.players?.players || []).filter(p => !t || p.team === t);
  /* Partidos de un equipo con alineación en el acta, por fecha, y quién consta en cada uno. */
  TE.sheets = t => {
    const by = {}; TE.players(t).forEach(p => p.log.forEach(l => { (by[l.j] = by[l.j] || new Map()).set(p.id, l); }));
    return Object.entries(by).map(([j, who]) => ({ round: +j, who, m: TE.matchOf(t, { round: +j }) })).filter(x => x.m).sort((a, b) => (a.m.date || '').localeCompare(b.m.date || '') || a.round - b.round);
  };
  /* Partidos ya jugados de los que la Federación no da jugadores: por eso no salen las cuentas con los de la clasificación. */
  TE.noSheet = t => {
    const has = new Set(TE.sheets(t).map(s => s.round)), js = D.league.matches.filter(m => (m.home === t || m.away === t) && m.hg != null && m.status !== 'fixed' && !has.has(m.round)).map(m => m.round).sort((a, b) => a - b);
    return js.length ? `La Federación no publica los jugadores de ${js.length > 1 ? `las jornadas ${js.slice(0, -1).join(', ')} y ${js[js.length - 1]}` : `la jornada ${js[0]}`}: ${js.length > 1 ? 'no cuentan' : 'no cuenta'} aquí.` : '';
  };
  /* Rachas de un jugador: partidos seguidos marcando (de los suyos) y seguidos sin constar (de los de su equipo). */
  TE.runs = (p, sheets = TE.sheets(p.team)) => {
    const tail = (a, f) => { let n = 0; while (n < a.length && f(a[a.length - 1 - n])) n++; return n; };
    return { scoring: tail(sheets.filter(s => s.who.has(p.id)), s => s.who.get(p.id).g > 0), away: tail(sheets, s => !s.who.has(p.id)) };
  };
  /* Una barra por partido, los diez últimos: gris si consta en el acta y dorada si marcó. */
  TE.strip = (p, sheets = TE.sheets(p.team)) => {
    const xs = sheets.slice(-10), n = xs.filter(s => s.who.has(p.id)).length, g = xs.filter(s => s.who.get(p.id)?.g).length;
    return `<span class="strip" role="img" aria-label="Consta en ${n} de los últimos ${TE.plural(xs.length, 'partido', 'partidos')} y marcó en ${g}">${xs.map(s => { const l = s.who.get(p.id); return `<i class="${l ? (l.g ? 'gol' : 'on') : ''}" data-tip="Jornada ${s.round}, ${esc(TE.short(s.m.home === p.team ? s.m.away : s.m.home))}: ${l ? (l.g ? TE.plural(l.g, 'gol', 'goles') : 'vino, sin marcar') : 'no consta'}"></i>`; }).join('')}</span>`;
  };
  TE.ruling = s => esc(String(s || '').replace(/\s*\(\d+\)/g, '')); // «Cinco (5) partidos» -> «Cinco partidos»
  TE.suspended = t => (D.players?.sanctions || []).filter(x => x.team === t && x.pending_est > 0);

  // ------------------------------------------------------------ carga
  TE.load = async function () {
    const net = download(), old = await saved();
    let got = old ? await Promise.race([net, new Promise(ok => setTimeout(ok, 6000))]) : await net; // con una copia a mano no se espera más
    if (old && (!got || got.failed)) {
      if (!got) net.then(n => { if (!n.failed) { use(n.data); if (TE.onFresh) TE.onFresh(); } });
      got = { data: await old.json(), old: true };
    }
    use(got.data, got.old);
  };
  const files = { league: 'league', model: 'model', predictions: 'pred', analysis: 'analysis', history: 'history', status: 'status', players: 'players', reports: 'reports' };
  const BOX = 'entes-datos', KEY = 'data/ultimos.json';
  const saved = async () => { try { return window.caches && await (await caches.open(BOX)).match(KEY); } catch (e) { return null; } };
  /* Baja todos los ficheros, preguntando siempre a la red: así se sabe si no hay conexión. Solo se guarda una copia si han llegado todos: nunca se mezclan dos actualizaciones. */
  async function download() {
    const v = Date.now() / 3.6e6 | 0, data = {}; let failed = false;
    await Promise.all(Object.entries(files).map(async ([f, k]) => {
      try { const r = await fetch(`data/${f}.json?v=${v}`, { cache: 'no-cache' }); data[k] = r.ok ? await r.json() : null; if (!r.ok) failed = true; } catch (e) { data[k] = null; failed = true; }
    }));
    if (!failed && window.caches) { try { await (await caches.open(BOX)).put(KEY, new Response(JSON.stringify(data))); } catch (e) { /* sin sitio o en privado: funciona igual con conexión */ } }
    return { data, failed };
  }
  function use(data, old) {
    if (!data.league || !data.pred || !data.analysis || !data.model) throw new Error('faltan datos');
    Object.assign(D, data); TE.offline = !!old; TE.loadedAt = Date.now();
    TE.FOCUS = D.league.meta.team;
    D.league.teams.forEach(t => {
      SHORT[t.name] = t.short;
      const s = t.short.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
      CODE[t.name] = s; BY_CODE[s] = t.name;
    });
  }
})();
