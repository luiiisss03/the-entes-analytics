/* THE ENTES ANALYTICS · aplicación de una sola página sin dependencias. */
(function () {
  const C = window.Charts, esc = C.esc;
  const $ = s => document.querySelector(s);
  const D = {};
  let FOCUS = 'THE ENTES';

  // ------------------------------------------------------------ utilidades
  const dec = (v, d) => (+v).toFixed(d).replace('.', ',');
  const pct = (p, d = 0) => p == null ? '—' : p > 0 && p < 0.005 ? '<1%' : p > 0.995 && p < 1 ? '>99%' : dec(p * 100, d) + '%';
  const f1 = v => v == null ? '—' : dec(v, 1);
  const sign = v => (v > 0 ? '+' : '') + v;
  const ord = n => n + 'º';
  const SHORT = {};
  const short = t => SHORT[t] || t;
  const initials = t => short(t).split(/\s+/).filter(Boolean).slice(0, 2).map(w => w[0]).join('').toUpperCase();
  const crestStyle = t => t === FOCUS ? 'background:var(--accent);border-color:var(--accent);color:var(--accent-ink)' : 'color:var(--text-2)';
  const mini = t => `<span class="mini" style="${crestStyle(t)}">${esc(initials(t))}</span>`;
  const tname = t => `<span class="tname">${mini(t)}<span>${esc(short(t))}</span></span>`;
  const fmtDate = d => { if (!d) return '—'; const x = new Date(d + 'T12:00:00'); return x.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric', month: 'short' }); };
  const fmtDT = s => s ? new Date(s).toLocaleString('es-ES', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '—';
  const form = arr => `<span class="form">${arr.map(r => `<span class="f ${r}">${r}</span>`).join('')}</span>`;
  const SRC = { off: 'Oficial', calc: 'Calculado', pred: 'Predicción', na: 'No disponible' };
  const badge = k => `<span class="src ${k}">${SRC[k]}</span>`;
  // La marca de procedencia que venga en el título se coloca a la derecha de la cabecera.
  const SRC_RE = /\s*<span class="src [a-z]+">[^<]*<\/span>/g;
  const card = (title, body, opts = {}) => {
    const marks = (title.match(SRC_RE) || []).map(x => x.trim()).join('');
    const tag = (opts.tag ? `<span>${opts.tag}</span>` : '') + marks;
    return `<section class="card ${opts.cls || 'c12'}" ${opts.id ? `id="${opts.id}"` : ''}><div class="card-h"><h2>${title.replace(SRC_RE, '')}</h2>${tag ? `<span class="tag">${tag}</span>` : ''}</div>${body}</section>`;
  };
  const SERIES = ['var(--s2)', 'var(--s3)', 'var(--s4)', 'var(--s5)', 'var(--s7)'];

  let PRIV = null;
  function predRow(t) { return D.pred.table.find(r => r.team === t); }
  function tableRow(t) { return D.league.standings.find(r => r.team === t); }
  function activeTeams() { return D.league.teams.filter(t => !t.retired).map(t => t.name); }

  // ------------------------------------------------------------ carga
  async function load() {
    const files = ['league', 'model', 'predictions', 'analysis', 'history', 'status'];
    const res = await Promise.all(files.map(f => fetch(`data/${f}.json?v=${Date.now() / 3.6e6 | 0}`).then(r => r.ok ? r.json() : null).catch(() => null)));
    files.forEach((f, i) => D[f === 'predictions' ? 'pred' : f] = res[i]);
    if (!D.league || !D.pred) throw new Error('No se han podido cargar los datos');
    FOCUS = D.league.meta.team;
    PRIV = await fetch(`data/players.json?v=${Date.now() / 3.6e6 | 0}`).then(r => r.ok ? r.json() : null).catch(() => null);
    D.league.teams.forEach(t => SHORT[t.name] = t.short);
    if (D.league.meta.colors?.primary) document.documentElement.style.setProperty('--accent', D.league.meta.colors.primary);
    // escudo opcional: site/assets/escudo.png
    const img = new Image();
    img.onload = () => { document.querySelectorAll('.crest').forEach(c => c.innerHTML = '<img src="assets/escudo.png" alt="Escudo">'); D.crest = true; };
    img.src = 'assets/escudo.png';
    $('#comp').textContent = `Fútbol 7 · Fuenlabrada · ${D.league.meta.season}`;
    const st = D.status || {};
    const upd = st.updated_at || D.league.meta.generated_at;
    const stale = st.checked_at && (Date.now() - new Date(st.checked_at)) > 1000 * 3600 * 8;
    $('#upd').classList.toggle('stale', !!stale || st.ok === false);
    $('#upd span').textContent = 'Datos ' + fmtDT(upd);
    $('#upd').setAttribute('data-tip', `Datos actualizados: ${fmtDT(upd)}<br>Última comprobación: ${fmtDT(st.checked_at)}${st.ok === false ? '<br>Fuente no disponible: se muestran los últimos datos válidos' : ''}`);
    $('#foot').innerHTML = `<span>THE ENTES ANALYTICS · Fuente: Federación de Fútbol de Madrid · Delegación de Fuenlabrada</span><span class="keys">${['off', 'calc', 'pred', 'na'].map(badge).join('')}</span>`;
  }

  // ------------------------------------------------------------ navegación
  const ICON = {
    home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
    rival: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 3"/>',
    race: '<path d="M4 20V10M10 20V4M16 20v-7M22 20H2"/>',
    sim: '<path d="M4 6h16M4 12h10M4 18h6"/><circle cx="18" cy="12" r="2"/><circle cx="14" cy="18" r="2"/>',
    liga: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M9 4v16"/>',
    players: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4-6 8-6s7 2 8 6"/>',
  };
  const ROUTES = [
    ['', 'Inicio', 'home', viewHome], ['rival', 'Rival', 'rival', viewRival], ['carrera', 'Carrera', 'race', viewRace],
    ['simulador', 'Simulador', 'sim', viewSim], ['liga', 'Liga', 'liga', viewLeague], ['jugadores', 'Jugadores', 'players', viewPlayers],
  ];
  function nav() {
    const cur = location.hash.replace(/^#\/?/, '').split('/')[0];
    if (PRIV && document.activeElement && document.activeElement.id === 'pq') { /* conserva el foco del buscador */ }
    const html = ROUTES.map(([k, lab, ic]) => `<a href="#/${k}" class="${k === cur ? 'on' : ''}"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${ICON[ic]}</svg>${lab}</a>`).join('');
    $('#bnav').innerHTML = html;
    $('#tabs').innerHTML = ROUTES.map(([k, lab]) => `<a href="#/${k}" class="${k === cur ? 'on' : ''}">${lab}</a>`).join('');
    const r = ROUTES.find(x => x[0] === cur) || ROUTES[0];
    document.title = (r[0] ? r[1] + ' · ' : '') + 'THE ENTES ANALYTICS';
    try { $('#app').innerHTML = r[3](); } catch (e) { console.error(e); $('#app').innerHTML = `<div class="card">Error al mostrar la sección: ${esc(e.message)}</div>`; }
    if (r[3].after) r[3].after();
    bindSort();
    window.scrollTo(0, 0);
  }

  // ------------------------------------------------------------ INICIO
  function viewHome() {
    const t = tableRow(FOCUS), p = predRow(FOCUS), A = D.analysis, st = A.team_stats[FOCUS];
    const n = activeTeams().length;
    const mode = p.pos_probs.indexOf(Math.max(...p.pos_probs)) + 1;
    const gd = t.gf - t.ga;
    let h = `<div class="grid">`;
    const tstat = (lab, val, sub) => `<div class="tstat"><span>${lab}</span><b>${val}</b><small>${sub}</small></div>`;
    h += `<section class="card c12 team-h"><div class="team-top"><div class="crest">${D.crest ? '<img src="assets/escudo.png" alt="">' : 'TE'}</div>
      <div style="min-width:0"><h1>${esc(FOCUS)}</h1><div class="sub">${esc(D.league.meta.competition.name)} · Jornada ${D.league.meta.last_round} de ${D.league.meta.rounds}</div>
      <div class="formrow">${form(st.form)}<span>${streakTxt(st.streak)}</span></div></div>
      <div class="bigpos"><b>${ord(t.pos)}</b><span>Posición</span></div></div>
      <div class="tstrips">
        <div class="tstrip"><div class="tstrip-h"><h3>Temporada</h3>${badge('off')}</div>
          ${tstat('Puntos', t.points, `${t.won}G · ${t.drawn}E · ${t.lost}P`)}
          ${tstat('Goles', `${t.gf}–${t.ga}`, `Diferencia ${sign(gd)}`)}
          ${tstat('Partidos', t.played, `de ${D.league.meta.rounds} jornadas`)}
          ${tstat('Últimos 5', `${st.form_pts}/15`, 'puntos')}</div>
        <div class="tstrip"><div class="tstrip-h"><h3>Proyección final</h3>${badge('pred')}</div>
          ${tstat('Posición', ord(mode), `90%: ${ord(p.pos_p5)}–${ord(p.pos_p95)}`)}
          ${tstat('Puntos', Math.round(p.exp_pts), `90%: ${p.pts_q[0].toFixed(0)}–${p.pts_q[4].toFixed(0)}`)}
          ${tstat('Campeón', pct(p.p_title, p.p_title < 0.1 ? 1 : 0), `${D.pred.n_sims.toLocaleString('es-ES')} simulaciones`)}
          ${tstat('Podio', pct(p.p_podium), `Top 4: ${pct(p.p_top4)}`)}</div>
      </div></section>`;
    // próximo partido
    h += nextMatchCard('c6');
    // probabilidades por posición
    const bars = p.pos_probs.map((v, i) => ({ label: String(i + 1), value: v, tip: `${ord(i + 1)} puesto: ${pct(v, 1)}`, color: i < 3 ? 'var(--accent)' : 'var(--surface-3)' }));
    h += card(`Probabilidad de cada posición final ${badge('pred')}`, C.bars(bars, { height: 190, fmt: v => Math.round(v * 100) + '%', valueLabels: v => v >= 0.01 ? Math.round(v * 100) + '%' : '', label: 'Probabilidad por posición' }) +
      `<div class="legend"><span><i style="background:var(--accent)"></i>Podio</span><span><i style="background:var(--surface-3)"></i>Resto</span></div>`, { cls: 'c6' });
    // forma y rendimiento reciente
    const last = st.matches.slice(-5).reverse();
    h += card(`Últimos cinco partidos ${badge('off')}`, `<div class="pill-row" style="margin-bottom:10px">
        <div class="stat"><span>Puntos</span><b>${st.form_pts}/15</b></div>
        <div class="stat"><span>Goles a favor</span><b>${f1(st.gf_last5)}</b><span>por partido</span></div>
        <div class="stat"><span>Goles en contra</span><b>${f1(st.ga_last5)}</b><span>por partido</span></div></div>
      <div class="list">${last.map(m => `<div class="li"><span class="f ${m.r} ${m.admin ? 'adm' : ''}">${m.r}</span><div class="grow">${m.home ? 'vs' : 'en'} ${esc(short(m.opp))}<div class="meta">J${m.round} · ${fmtDate(m.date)}${m.admin ? ' · ' + esc(m.reason || 'administrativo') : ''}</div></div><b class="num">${m.gf}-${m.ga}</b></div>`).join('')}</div>`, { cls: 'c6' });
    // rachas
    h += card(`Rachas y regularidad ${badge('calc')}`, `<div class="pill-row">
        <div class="stat"><span>Racha actual</span><b>${st.streak.len}</b><span>${({ G: 'victorias', E: 'empates', P: 'derrotas' })[st.streak.type] || ''}</span></div>
        <div class="stat"><span>Sin perder</span><b>${st.unbeaten}</b><span>partidos</span></div>
        <div class="stat"><span>Marcando</span><b>${st.scoring_run}</b><span>partidos seguidos</span></div>
        <div class="stat"><span>Porterías a cero</span><b>${st.clean_sheets}</b></div>
        <div class="stat"><span>Goleadas (+5)</span><b>${st.big_wins}</b></div>
        <div class="stat"><span>Goles/partido</span><b>${f1(st.gf_pm)}</b><span>encajados ${f1(st.ga_pm)}</span></div></div>
        ${tierBlock(st)}`, { cls: 'c6' });
    // evolución clasificación
    h += card(`Evolución en la clasificación ${badge('off')}`, evolutionChart(), { cls: 'c6' });
    h += card(`Evolución de las predicciones ${badge('pred')}`, predEvolutionChart(), { cls: 'c6', tag: 'tras cada jornada' });
    h += card('Alertas deportivas', alertsList(8), { cls: 'c6' });
    return h + '</div>';
  }
  function streakTxt(s) { if (!s || !s.type) return ''; const w = { G: ['victoria', 'victorias'], E: ['empate', 'empates'], P: ['derrota', 'derrotas'] }[s.type]; return `${s.len} ${w[s.len === 1 ? 0 : 1]} seguid${s.type === 'E' ? 'o' : 'a'}${s.len === 1 ? '' : 's'}`; }
  function tierBlock(st) {
    const rows = ['alto', 'medio', 'bajo'].filter(k => st.by_tier[k]).map(k => { const x = st.by_tier[k]; return `<tr><td>Tercio ${k}</td><td class="n">${x.n}</td><td class="n">${f1(x.ppg)}</td><td class="n">${f1(x.gf)}</td><td class="n">${f1(x.ga)}</td></tr>`; }).join('');
    return `<h3 class="sub-h">Rendimiento según el nivel del rival</h3><table><thead><tr><th>Rival</th><th class="n">PJ</th><th class="n">Pts/p</th><th class="n">GF/p</th><th class="n">GC/p</th></tr></thead><tbody>${rows}</tbody></table><div class="tiny">Niveles según la clasificación actual. Excluye resultados administrativos.</div>`;
  }
  function directRivals() { return (D.analysis.race.direct_rivals || []).map(r => r.team); }
  function evolutionChart() {
    const ev = D.league.evolution, rivals = directRivals().slice(0, 3);
    const series = [];
    rivals.forEach((t, i) => series.push({ name: short(t), color: SERIES[i], points: (ev[t] || []).map(x => ({ x: x.r, y: x.pos, tip: `${short(t)} · J${x.r}: ${ord(x.pos)} (${x.pts} pts)` })) }));
    series.push({ name: short(FOCUS), color: 'var(--accent)', width: 3, points: (ev[FOCUS] || []).map(x => ({ x: x.r, y: x.pos, tip: `${short(FOCUS)} · J${x.r}: ${ord(x.pos)} (${x.pts} pts)` })) });
    const n = activeTeams().length;
    return C.lines(series, { invert: true, ymin: 1, ymax: n, yticks: [1, 3, 5, 8, 11, 15].filter(v => v <= n), yfmt: v => ord(v), xfmt: v => 'J' + v, band: [0.5, 3.5], label: 'Posición por jornada' }) +
      `<div class="legend"><span><i style="background:var(--accent)"></i>${esc(short(FOCUS))}</span>${rivals.map((t, i) => `<span><i style="background:${SERIES[i]}"></i>${esc(short(t))}</span>`).join('')}<span><i style="background:color-mix(in srgb,var(--good) 25%,transparent)"></i>Podio</span></div>`;
  }
  function predEvolutionChart() {
    const R = D.history?.predictions?.rounds || {};
    const ks = Object.keys(R).map(Number).sort((a, b) => a - b);
    if (!ks.length) return '<p class="muted">Aún no hay histórico.</p>';
    const pts = k => ks.map(r => ({ x: r, y: R[r].teams[FOCUS]?.[k] ?? 0 }));
    const series = [
      { name: 'Podio', color: 'var(--accent)', width: 3, points: pts('p_podium').map(p => ({ ...p, tip: `Tras J${p.x}: podio ${pct(p.y, 1)}` })) },
      { name: 'Título', color: 'var(--s2)', points: pts('p_title').map(p => ({ ...p, tip: `Tras J${p.x}: título ${pct(p.y, 1)}` })) },
    ];
    return C.lines(series, { ymin: 0, ymax: Math.max(0.5, ...series.flatMap(s => s.points.map(p => p.y))) , yfmt: v => Math.round(v * 100) + '%', xfmt: v => 'J' + v, label: 'Evolución de probabilidades' }) +
      `<div class="legend"><span><i style="background:var(--accent)"></i>Probabilidad de podio</span><span><i style="background:var(--s2)"></i>Probabilidad de título</span></div><div class="tiny">Reconstruido con la información disponible tras cada jornada (sin usar resultados posteriores).</div>`;
  }
  function alertsList(max) {
    const al = (D.analysis.alerts || []).slice(0, max);
    if (!al.length) return '<p class="muted">Sin alertas.</p>';
    const ic = { info: '', warning: '!', serious: '!', critical: '!!' };
    return `<div class="list">${al.map(a => `<div class="li"><span class="ico ${a.level}${a.level === 'info' ? ' dot' : ''}">${ic[a.level]}</span><div class="grow">${esc(a.txt)}</div></div>`).join('')}</div>`;
  }
  function nextMatchCard(cls) {
    const nm = D.analysis.next_match;
    if (!nm) return card('Próximo partido', '<p class="muted">No hay partidos pendientes.</p>', { cls });
    const m = nm.match, fc = nm.forecast;
    const H = m.home, A = m.away;
    const cr = t => `<span class="tcrest" style="${crestStyle(t)}">${esc(initials(t))}</span>`;
    return card(`Próximo partido · J${m.round} ${badge('pred')}`, `<div class="match"><div class="t">${cr(H)}${esc(short(H))}</div>
      <div class="mid"><b>${m.time || 'vs'}</b>${fmtDate(m.date)}<br>${esc(m.venue || 'Campo por confirmar')}</div><div class="t">${cr(A)}${esc(short(A))}</div></div>
      ${C.outcomeBar([fc.p_home, fc.p_draw, fc.p_away], ['Gana ' + short(H), 'Empate', 'Gana ' + short(A)], H === FOCUS ? 'home' : 'away')}
      <div class="oleg"><span>${esc(short(H))}</span><span>Empate</span><span>${esc(short(A))}</span></div>
      <div class="scores">${fc.scores.slice(0, 4).map(s => `<span class="sc"><b>${s.h}-${s.a}</b>${pct(s.p, 1)}</span>`).join('')}</div>
      <div class="match-foot"><span data-tip="Goles que el modelo proyecta para cada equipo a partir de los resultados de la temporada. No es un xG: la Federación no publica datos de tiros.">Goles proyectados ${f1(fc.xg_home)} – ${f1(fc.xg_away)}</span>${location.hash.startsWith('#/rival') ? '' : '<a href="#/rival">Análisis del rival</a>'}</div>`, { cls });
  }

  // ------------------------------------------------------------ RIVAL
  function viewRival() {
    const nm = D.analysis.next_match;
    if (!nm) return '<div class="card">No hay próximo partido programado.</div>';
    const opp = nm.opponent, A = D.analysis, so = A.team_stats[opp], su = A.team_stats[FOCUS];
    const to = nm.opp_table, tu = nm.our_table, fc = nm.forecast;
    let h = `<h1 class="section-title">Próximo rival: ${esc(short(opp))}</h1><div class="grid">`;
    h += nextMatchCard('c6');
    // marcadores
    const heat = fc.heat;
    const H = nm.match.home, Aw = nm.match.away;
    const rows = heat.map((row, i) => ({ label: `${short(H)} ${i}`, values: row }));
    h += card(`Marcadores más probables ${badge('pred')}`, `<div class="scroll-x">${C.heat(rows, heat[0].map((_, j) => String(j)), { cell: 34, labelWidth: 112, tip: (r, j, v) => `${r.label} – ${j} ${short(Aw)}: ${pct(v, 1)}`, cellText: v => v >= 0.015 ? Math.round(v * 100) + '' : '', label: 'Probabilidad de cada marcador' })}</div>
      <div class="tiny">Filas: goles de ${esc(short(H))} · columnas: goles de ${esc(short(Aw))} · valores en %. Incluye la incertidumbre del modelo.</div>`, { cls: 'c6' });
    // comparativa
    const ru = nm.ratings.us, rt = nm.ratings.them;
    const cmp = [
      { label: 'Posición', a: tu.pos, b: to.pos, better: 'low', fmt: ord },
      { label: 'Puntos', a: tu.points, b: to.points },
      { label: 'Goles a favor / partido', a: su.gf_pm, b: so.gf_pm, fmt: f1 },
      { label: 'Goles en contra / partido', a: su.ga_pm, b: so.ga_pm, better: 'low', fmt: f1 },
      { label: 'Puntos últimos 5', a: su.form_pts, b: so.form_pts },
      { label: 'Ataque (goles proyectados vs rival medio)', a: ru.gf_exp, b: rt.gf_exp, fmt: f1 },
      { label: 'Defensa (encajados esperados)', a: ru.ga_exp, b: rt.ga_exp, better: 'low', fmt: f1 },
      { label: 'Rating Elo', a: nm.elo.us || 1500, b: nm.elo.them || 1500, fmt: v => Math.round(v) },
    ];
    h += card(`Comparativa directa ${badge('calc')}`, C.compare(cmp, short(FOCUS), short(opp)), { cls: 'c6' });
    // estado del rival
    const sr = A.schedule_difficulty[opp];
    h += card(`${esc(short(opp))}: situación ${badge('off')}`, `<div class="pill-row">
      <div class="stat"><span>Clasificación</span><b>${ord(to.pos)}</b><span>${to.points} pts</span></div>
      <div class="stat"><span>Balance</span><b>${to.won}-${to.drawn}-${to.lost}</b><span>G-E-P</span></div>
      <div class="stat"><span>Goles</span><b>${to.gf}:${to.ga}</b></div>
      <div class="stat"><span>Forma</span><div style="margin-top:4px">${form(so.form)}</div></div></div>
      <h3 class="sub-h">Resultados recientes</h3><div class="list">${so.matches.slice(-6).reverse().map(m => `<div class="li"><span class="f ${m.r} ${m.admin ? 'adm' : ''}">${m.r}</span><div class="grow">${m.home ? 'vs' : 'en'} ${esc(short(m.opp))}<div class="meta">J${m.round} · ${fmtDate(m.date)}${m.admin ? ' · ' + esc(m.reason || '') : ''}</div></div><b class="num">${m.gf}-${m.ga}</b></div>`).join('')}</div>
      ${tierBlock(so)}`, { cls: 'c6' });
    // fortalezas y debilidades
    const ins = (nm.insights || []);
    h += card(`Puntos fuertes y débiles ${badge('calc')}`, (ins.length ? `<div class="list">${ins.map(x => `<div class="li"><span class="ico ${x.kind}">${x.kind === 'fuerte' ? '+' : '−'}</span><div class="grow">${esc(x.txt)}<div class="meta">${esc(x.metric)}</div></div></div>`).join('')}</div>` : '<p class="muted">Sin rasgos estadísticamente destacados.</p>') +
      `<h3 class="sub-h">Recomendaciones</h3><div class="list">${nm.recommendations.map(r => `<div class="li"><span class="ico info dot"></span><div class="grow">${esc(r)}</div></div>`).join('')}</div>
      <div class="tiny" style="margin-top:8px">Solo se muestran conclusiones derivadas de resultados y del modelo; no se infieren aspectos tácticos que los datos no permiten conocer.</div>`, { cls: 'c6' });
    // historial
    const hs = nm.h2h_summary;
    h += card(`Enfrentamientos históricos ${badge('off')}`, nm.h2h.length ? `<div class="pill-row" style="margin-bottom:10px"><div class="stat"><span>Partidos</span><b>${hs.n}</b></div><div class="stat"><span>${esc(short(FOCUS))}</span><b>${hs.w}G ${hs.d}E ${hs.l}P</b></div><div class="stat"><span>Goles</span><b>${hs.gf}:${hs.ga}</b></div></div>
      <table><thead><tr><th>Temporada</th><th>J</th><th>Partido</th><th class="n">Res.</th></tr></thead><tbody>${nm.h2h.slice().reverse().map(m => `<tr><td>${m.season}</td><td>${m.round}</td><td>${esc(short(m.home))} – ${esc(short(m.away))}</td><td class="n"><b>${m.hg}-${m.ag}</b>${m.status === 'admin' ? ' <span class="badge">ADM</span>' : ''}</td></tr>`).join('')}</tbody></table>`
      : `<p class="muted">No hay enfrentamientos previos registrados en las temporadas disponibles (2023/24 – actual).</p>`, { cls: 'c6' });
    // jugadores
    h += card(`Cuándo marca y encaja ${esc(short(opp))} ${badge('calc')}`, timingCard(opp), { cls: 'c6' });
    h += card(`Jugadores de ${esc(short(opp))} ${badge('off')}`, PRIV ? rivalPlayers(opp) : lockedNotice('Goleadores, jugadores habituales y sancionados del rival.'), { cls: 'c6' });
    h += card('Alertas', alertsList(10), { cls: 'c6' });
    return h + '</div>';
  }
  function timingCard(team) {
    const T = D.analysis.team_agg, a = T && T.teams[team], u = T && T.teams[FOCUS];
    if (!a || !a.matches_with_acta) return '<p class="muted">Sin actas suficientes.</p>';
    const gmax = Math.max(1, ...a.gf_bucket, ...a.ga_bucket);
    const rows = T.buckets.map((b, i) => `<tr><td class="small">Min. ${b}</td>
      <td class="n" style="width:36px">${a.gf_bucket[i]}</td><td style="width:38%"><div class="pbar"><i style="width:${a.gf_bucket[i] / gmax * 100}%;background:var(--win)"></i></div></td>
      <td class="n" style="width:36px">${a.ga_bucket[i]}</td><td style="width:38%"><div class="pbar"><i style="width:${a.ga_bucket[i] / gmax * 100}%;background:var(--loss)"></i></div></td></tr>`).join('');
    const rec = x => x.n ? `${x.w}G ${x.d}E ${x.l}P` : '—';
    const tot = arr => arr.reduce((p, c) => p + c, 0);
    const late = tot(a.gf_bucket) ? a.gf_bucket[a.gf_bucket.length - 1] / tot(a.gf_bucket) : 0;
    return `<table><thead><tr><th>Tramo</th><th class="n" colspan="2">Marca</th><th class="n" colspan="2">Encaja</th></tr></thead><tbody>${rows}</tbody></table>
      <div class="pill-row" style="margin-top:12px">
        <div class="stat"><span>Marcando primero</span><b>${rec(a.scored_first)}</b></div>
        <div class="stat"><span>Encajando primero</span><b>${rec(a.conceded_first)}</b></div>
        <div class="stat"><span>Tarjetas</span><b>${a.yellow}<span class="muted" style="font-size:13px"> am.</span> ${a.red}<span class="muted" style="font-size:13px"> roj.</span></b></div>
        <div class="stat"><span>Goleadores distintos</span><b>${a.distinct_scorers}</b><span>máx. ${pct(a.top_scorer_share)} del total</span></div></div>
      <div class="tiny" style="margin-top:8px">Desde ${a.matches_with_acta} actas oficiales con datos${T.empty_acta_rounds && T.empty_acta_rounds.length ? ` (sin datos en J${T.empty_acta_rounds.join(', J')})` : ''}. ${pct(late)} de sus goles llegan a partir del minuto 41${u ? ` (${esc(short(FOCUS))}: ${pct(tot(u.gf_bucket) ? u.gf_bucket[u.gf_bucket.length - 1] / tot(u.gf_bucket) : 0)})` : ''}.</div>`;
  }
  function rivalPlayers(team) {
    const ps = PRIV.players.filter(p => p.team === team);
    if (!ps.length) return '<p class="muted">Sin jugadores en las actas.</p>';
    const lastR = Math.max(...ps.map(p => p.last_round || 0));
    const regular = ps.slice().sort((a, b) => b.apps - a.apps).slice(0, 10);
    const sanc = (PRIV.sanctions || []).filter(x => x.team === team && x.pending_est > 0);
    return `<h3 class="sub-h" style="margin-top:0">Goleadores</h3>${playerMiniTable(ps.filter(p => p.goals).slice(0, 6))}
      <h3 class="sub-h">Más habituales</h3><div class="small" style="line-height:1.9">${regular.map(p => `<span class="badge" style="margin-right:4px">${p.dorsal ?? '–'}</span>${esc(p.name)} <span class="muted">(${p.apps} PJ${p.last_round === lastR ? '' : ', últ. J' + p.last_round})</span>`).join('<br>')}</div>
      <h3 class="sub-h">Sancionados con partidos pendientes</h3>${sanc.length ? sanctionsTable(sanc) : '<p class="muted small">Ninguno según la estimación.</p>'}`;
  }
  function playerMiniTable(ps) {
    return ps.length ? `<div class="scroll-x"><table><thead><tr><th>Jugador</th><th class="n">PJ</th><th class="n">Goles</th><th class="n">G/P</th><th class="n">% eq.</th><th class="n">Últ. 5</th></tr></thead><tbody>${ps.map(p => `<tr><td><a href="#/jugadores/${p.id}">${esc(p.name)}</a></td><td class="n">${p.apps}</td><td class="n"><b>${p.goals}</b></td><td class="n">${f1(p.gpm)}</td><td class="n">${pct(p.share)}</td><td class="n">${p.last5_goals}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted small">Sin goles registrados.</p>';
  }
  function sanctionsTable(rows) {
    if (!rows || !rows.length) return '<p class="muted small">Sin sanciones a jugadores esta temporada.</p>';
    return `<div class="scroll-x"><table><thead><tr><th>Jugador</th><th>Equipo</th><th class="n">J</th><th class="n">Partidos</th><th class="n">Pendientes*</th></tr></thead><tbody>${rows.map(x => `<tr><td style="white-space:normal">${esc(x.name || '')}<div class="tiny">${esc(x.text || '')}</div></td><td>${esc(short(x.team))}</td><td class="n">${x.round}</td><td class="n">${x.games ?? '—'}</td><td class="n"><b>${x.pending_est ?? '—'}</b></td></tr>`).join('')}</tbody></table></div>
      <div class="tiny">* Estimación: partidos del equipo disputados después de la jornada de la sanción. La Federación no publica el estado de cumplimiento.</div>`;
  }
  function lockedNotice(what) {
    return `<div class="notice"><b>Sin datos</b>${esc(what)} Se completan con las actas de la Federación en la próxima actualización.</div>`;
  }

  // ------------------------------------------------------------ CARRERA
  function viewRace() {
    const R = D.analysis.race, p = predRow(FOCUS), t = tableRow(FOCUS);
    const goalTxt = R.goal === 'title' ? 'título' : 'podio';
    let h = `<h1 class="section-title">Carrera por el ${goalTxt}</h1><div class="grid">`;
    const tg = R.targets;
    h += card(`Objetivos de puntos ${badge('pred')}`, `<div class="pill-row">
      <div class="stat"><span>Distancia al líder</span><b>${R.gap_leader > 0 ? '-' + R.gap_leader : R.gap_leader}</b><span>pts</span></div>
      <div class="stat"><span>Distancia al podio</span><b>${R.gap_podium > 0 ? '-' + R.gap_podium : sign(-R.gap_podium)}</b><span>pts</span></div>
      <div class="stat"><span>Podio al 50%</span><b>${tg.podium_50 ?? '—'}</b><span>pts finales</span></div>
      <div class="stat"><span>Podio al 80%</span><b>${tg.podium_80 ?? '—'}</b><span>pts finales</span></div>
      <div class="stat"><span>Título al 50%</span><b>${tg.title_50 ?? '—'}</b><span>pts finales</span></div></div>
      <div style="margin-top:12px">${pointsCurve()}</div>
      <div class="tiny">Ahora ${t.points} pts · faltan ${D.league.meta.rounds - D.league.meta.last_round} jornadas. Probabilidad de acabar en el podio según los puntos finales de ${esc(short(FOCUS))}.</div>`, { cls: 'c6' });
    // rivales directos
    h += card(`Rivales directos ${badge('pred')}`, `<div class="scroll-x"><table><thead><tr><th>Equipo</th><th class="n">Pts</th><th class="n">Dif.</th><th class="n">Pts esp.</th><th class="n">Podio</th><th class="n" data-tip="Probabilidad de que ${esc(short(FOCUS))} termine por delante">Adelantarle</th><th>Calendario</th><th>Forma</th></tr></thead><tbody>
      ${R.direct_rivals.map(r => `<tr><td>${tname(r.team)}</td><td class="n">${r.pts}</td><td class="n">${sign(r.gap)}</td><td class="n">${f1(r.exp_pts)}</td><td class="n">${pct(r.p_podium)}</td><td class="n"><b>${pct(r.p_entes_ahead)}</b></td><td>${C.meter(r.difficulty, 'Dificultad del calendario restante')}</td><td>${form(r.form)}</td></tr>`).join('')}
      <tr class="me"><td>${tname(FOCUS)}</td><td class="n">${t.points}</td><td class="n">—</td><td class="n">${f1(p.exp_pts)}</td><td class="n">${pct(p.p_podium)}</td><td class="n">—</td><td>${C.meter(D.analysis.schedule_difficulty[FOCUS].index)}</td><td>${form(D.analysis.team_stats[FOCUS].form)}</td></tr>
      </tbody></table></div><div class="tiny">Rivales directos: equipos cuya distribución de posición final más se solapa con la de ${esc(short(FOCUS))} (se recalcula en cada actualización).</div>`, { cls: 'c6' });
    // jornadas decisivas
    h += card(`Jornadas decisivas para ${esc(short(FOCUS))} ${badge('pred')}`, `<div class="list">${R.decisive.slice(0, 6).map(d => `<div class="li"><span class="ico info">J${d.round}</span><div class="grow">${d.home ? 'vs' : 'en'} ${esc(short(d.opp))}<div class="meta">${fmtDate(d.date)} · podio si gana ${pct(d.podium_if_win)} · si pierde ${pct(d.podium_if_loss)}</div></div><b class="num" data-tip="Diferencia en la probabilidad de ${goalTxt} entre ganar y perder">±${Math.round((R.goal === 'title' ? d.swing_title : d.swing_podium) * 100)}</b></div>`).join('')}</div>`, { cls: 'c6' });
    // resultados favorables
    const lab = { home: 'gane', draw: 'empate', away: 'gane' };
    h += card(`Resultados que nos favorecen ${badge('pred')}`, `<div class="list">${R.favorable_results.slice(0, 8).map(f => {
      const who = f.prefer === 'draw' ? 'Empate' : f.prefer === 'not_home' ? `Que no gane ${short(f.home)}` : f.prefer === 'not_away' ? `Que no gane ${short(f.away)}` : `Que ${lab[f.prefer]} ${short(f.prefer === 'home' ? f.home : f.away)}`;
      return `<div class="li"><span class="ico">J${f.round}</span><div class="grow">${esc(short(f.home))} – ${esc(short(f.away))}<div class="meta">${esc(who)} · ${goalTxt}: ${pct(f.p_best)} frente a ${pct(f.p_worst)}</div></div><b class="num">±${Math.round(f.swing * 100)}</b></div>`;
    }).join('')}</div><div class="tiny">Partidos de otros equipos ordenados por su impacto en nuestra probabilidad de ${goalTxt} (puntos porcentuales).</div>`, { cls: 'c6' });
    // dificultad del calendario de todos
    const diff = D.analysis.schedule_difficulty;
    const rows = activeTeams().filter(x => diff[x]?.index != null).sort((a, b) => diff[b].index - diff[a].index);
    h += card(`Dificultad del calendario restante ${badge('calc')}`, `<div class="scroll-x"><table><thead><tr><th>Equipo</th><th>Restante</th><th>Próximos 5</th><th class="n">Partidos</th><th class="n">Ante retirado</th></tr></thead><tbody>${rows.map(x => `<tr class="${x === FOCUS ? 'me' : ''}"><td>${tname(x)}</td><td>${C.meter(diff[x].index)}</td><td>${C.meter(diff[x].next5_index, 'Próximos 5')}</td><td class="n">${diff[x].n}</td><td class="n">${diff[x].fixed_wins}</td></tr>`).join('')}</tbody></table></div>
      <div class="tiny">Índice 0–100: 100 − puntos que obtendría un equipo medio ante esos rivales (en % de los posibles). Los partidos ante el equipo retirado son victorias 3-0 ya determinadas y no cuentan en la dificultad.</div>`, { cls: 'c6' });
    // puntos esperados
    h += card(`Puntos finales esperados ${badge('pred')}`, C.ranges(D.pred.table.map(r => ({ label: short(r.team), lo: r.pts_q[0], q1: r.pts_q[1], mid: r.exp_pts, q3: r.pts_q[3], hi: r.pts_q[4], strong: r.team === FOCUS, tip: `${short(r.team)}: ${f1(r.exp_pts)} pts esperados · 50%: ${r.pts_q[1]}–${r.pts_q[3]} · 90%: ${r.pts_q[0]}–${r.pts_q[4]}` })), { label: 'Intervalos de puntos finales' }) +
      `<div class="legend"><span>Punto: media</span><span>Barra: 50% central</span><span>Línea: 90%</span></div>`, { cls: 'c6' });
    return h + '</div>';
  }
  function pointsCurve() {
    const c = D.analysis.race.points_curve || [];
    if (!c.length) return '';
    return C.lines([{ name: 'Podio', color: 'var(--accent)', width: 3, dots: false, label: false, points: c.map(x => ({ x: x.pts, y: x.p_podium, tip: `Con ${x.pts} pts: podio ${pct(x.p_podium)} · título ${pct(x.p_title)}` })) },
      { name: 'Título', color: 'var(--s2)', dots: false, label: false, points: c.map(x => ({ x: x.pts, y: x.p_title, tip: `Con ${x.pts} pts: título ${pct(x.p_title)}` })) }],
      { ymin: 0, ymax: 1, pr: 12, height: 200, yfmt: v => Math.round(v * 100) + '%', xfmt: v => v, label: 'Probabilidad según puntos finales' }) +
      `<div class="legend"><span><i style="background:var(--accent)"></i>Podio</span><span><i style="background:var(--s2)"></i>Título</span><span class="muted">eje X: puntos finales</span></div>`;
  }

  // ------------------------------------------------------------ SIMULADOR
  const SIM = { forced: {}, onlyRelevant: true, n: 20000, last: null };
  function viewSim() {
    const P = D.model.sim_params, rel = new Set([FOCUS, ...directRivals()]);
    const fcs = {}; D.league.matches.forEach(m => { if (m.fc) fcs[m.id] = m.fc; });
    const rem = P.remaining.filter(m => m.status === 'scheduled' && (!SIM.onlyRelevant || rel.has(m.home) || rel.has(m.away)));
    const byR = {}; rem.forEach(m => (byR[m.round] = byR[m.round] || []).push(m));
    let h = `<h1 class="section-title">Simulador de escenarios</h1><div class="grid">`;
    h += card('Escenarios', `<div class="toolbar">
        <button class="btn" data-preset="real">Realista</button><button class="btn" data-preset="opt">Optimista</button><button class="btn" data-preset="pes">Pesimista</button>
        <span class="sp"></span>
        <label class="small muted">Simulaciones <select id="simn" class="btn">${[10000, 20000, 60000].map(n => `<option ${n === SIM.n ? 'selected' : ''} value="${n}">${n.toLocaleString('es-ES')}</option>`).join('')}</select></label>
        <button class="btn primary" id="simrun">Recalcular</button></div>
      <div class="progress"><i id="simprog"></i></div>
      <div class="tiny" style="margin-top:8px"><b>Realista</b>: sin imponer resultados. <b>Optimista</b>: ${esc(short(FOCUS))} gana todos los partidos en los que el modelo le da ≥35% de victoria. <b>Pesimista</b>: pierde todos aquellos en los que su derrota tiene ≥35%. Los resultados impuestos se simulan con marcadores realistas condicionados al signo.</div>
      <div id="simres" style="margin-top:14px">${SIM.last ? simResult(SIM.last) : '<p class="muted">Elige resultados y pulsa «Recalcular».</p>'}</div>`, { cls: 'c12', id: 'simcard' });
    h += card(`Partidos pendientes (${Object.keys(SIM.forced).length} fijados)`, `<label class="small"><input type="checkbox" id="simrel" ${SIM.onlyRelevant ? 'checked' : ''}> Solo partidos de ${esc(short(FOCUS))} y rivales directos</label>
      ${Object.keys(byR).sort((a, b) => a - b).map(r => `<h3 class="sub-h">Jornada ${r}</h3>${byR[r].map(m => {
        const f = SIM.forced[m.id], p = fcs[m.id]?.p;
        return `<div class="simrow ${m.home === FOCUS || m.away === FOCUS ? 'me' : ''}"><div>${esc(short(m.home))} – ${esc(short(m.away))}${p ? `<div class="tiny">${pct(p[0])} · ${pct(p[1])} · ${pct(p[2])}</div>` : ''}</div>
          <div class="segbtn" data-mid="${m.id}">${['1', 'X', '2'].map((l, i) => `<button class="${f === i ? 'on' : ''}" data-o="${i}">${l}</button>`).join('')}</div></div>`;
      }).join('')}`).join('')}`, { cls: 'c12' });
    return h + '</div>';
  }
  viewSim.after = function () {
    document.querySelectorAll('.segbtn').forEach(g => g.addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      const id = g.dataset.mid, o = +b.dataset.o;
      if (SIM.forced[id] === o) delete SIM.forced[id]; else SIM.forced[id] = o;
      g.querySelectorAll('button').forEach(x => x.classList.toggle('on', SIM.forced[id] === +x.dataset.o));
    }));
    $('#simrel').addEventListener('change', e => { SIM.onlyRelevant = e.target.checked; nav(); });
    $('#simn').addEventListener('change', e => SIM.n = +e.target.value);
    document.querySelectorAll('[data-preset]').forEach(b => b.addEventListener('click', () => { preset(b.dataset.preset); nav(); runSim(); }));
    $('#simrun').addEventListener('click', runSim);
  };
  function preset(kind) {
    SIM.forced = {};
    if (kind === 'real') return;
    D.league.matches.forEach(m => {
      if (!m.fc || (m.home !== FOCUS && m.away !== FOCUS)) return;
      const home = m.home === FOCUS, pw = home ? m.fc.p[0] : m.fc.p[2], pl = home ? m.fc.p[2] : m.fc.p[0];
      if (kind === 'opt' && pw >= 0.35) SIM.forced[m.id] = home ? 0 : 2;
      if (kind === 'pes' && pl >= 0.35) SIM.forced[m.id] = home ? 2 : 0;
    });
  }
  let worker;
  function runSim() {
    const btn = $('#simrun'); if (!btn) return;
    btn.disabled = true;
    if (worker) worker.terminate();
    worker = new Worker('js/sim-worker.js');
    worker.onmessage = e => {
      if (e.data.progress) { const p = $('#simprog'); if (p) p.style.width = (e.data.progress * 100) + '%'; return; }
      SIM.last = e.data.result; btn.disabled = false;
      const pr = $('#simprog'); if (pr) pr.style.width = '100%';
      $('#simres').innerHTML = simResult(SIM.last);
    };
    worker.postMessage({ params: D.model.sim_params, hyper: D.model.hyper, forced: SIM.forced, n: SIM.n, seed: 20260101, focus: FOCUS });
  }
  function simResult(res) {
    const me = res.table.find(r => r.team === FOCUS), base = predRow(FOCUS);
    const d = (a, b, fmt) => { const x = a - b; const cls = Math.abs(x) < 0.005 ? '' : x > 0 ? 'up' : 'down'; return `<span class="delta ${cls} small">${x > 0 ? '+' : ''}${fmt(x)}</span>`; };
    const bars = me.pos_probs.map((v, i) => ({ label: String(i + 1), value: v, tip: `${ord(i + 1)}: ${pct(v, 1)}`, color: i < 3 ? 'var(--accent)' : 'var(--surface-3)' }));
    return `<div class="kpis" style="margin-top:0">
      <div class="kpi pred"><span>Título</span><b>${pct(me.p_title, 1)}</b>${d(me.p_title, base.p_title, x => (x * 100).toFixed(1) + ' pp')}</div>
      <div class="kpi pred"><span>Podio</span><b>${pct(me.p_podium)}</b>${d(me.p_podium, base.p_podium, x => (x * 100).toFixed(0) + ' pp')}</div>
      <div class="kpi pred"><span>Puntos esperados</span><b>${f1(me.exp_pts)}</b>${d(me.exp_pts, base.exp_pts, x => x.toFixed(1))}</div>
      <div class="kpi pred"><span>Posición media</span><b>${f1(me.exp_pos)}</b>${d(base.exp_pos, me.exp_pos, x => x.toFixed(1))}</div></div>
      <div class="grid" style="margin-top:12px"><div class="c6">${C.bars(bars, { height: 170, fmt: v => Math.round(v * 100) + '%', valueLabels: v => v >= 0.02 ? Math.round(v * 100) + '%' : '' })}</div>
      <div class="c6 scroll-x"><table><thead><tr><th>Equipo</th><th class="n">Pts esp.</th><th class="n">Título</th><th class="n">Podio</th><th class="n">Adelantarle</th></tr></thead><tbody>
      ${res.table.slice(0, 8).map(r => `<tr class="${r.team === FOCUS ? 'me' : ''}"><td>${tname(r.team)}</td><td class="n">${f1(r.exp_pts)}</td><td class="n">${pct(r.p_title)}</td><td class="n">${pct(r.p_podium)}</td><td class="n">${r.p_ahead == null ? '—' : pct(r.p_ahead)}</td></tr>`).join('')}</tbody></table></div></div>
      <div class="tiny">${res.n.toLocaleString('es-ES')} simulaciones en tu navegador con el mismo modelo que la predicción oficial. Diferencias frente al escenario base entre paréntesis de color.</div>`;
  }

  // ------------------------------------------------------------ LIGA
  let leagueTab = 'clas', roundSel = null;
  function viewLeague() {
    const tabs = [['clas', 'Clasificación'], ['prev', 'Previsión'], ['cal', 'Calendario'], ['inc', 'Sanciones e incidencias']];
    let h = `<h1 class="section-title">Liga</h1><div class="subnav" id="ltabs">${tabs.map(([k, l]) => `<button data-k="${k}" class="${leagueTab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div class="grid" style="margin-top:10px">`;
    if (leagueTab === 'clas') h += standingsCard();
    if (leagueTab === 'prev') h += forecastCard();
    if (leagueTab === 'cal') h += calendarCard();
    if (leagueTab === 'inc') h += incidentsCard();
    return h + '</div>';
  }
  viewLeague.after = function () {
    $('#ltabs').addEventListener('click', e => { const b = e.target.closest('button'); if (b) { leagueTab = b.dataset.k; nav(); } });
    const rs = $('#rsel'); if (rs) rs.addEventListener('click', e => { const b = e.target.closest('button'); if (b) { roundSel = +b.dataset.r; nav(); } });
  };
  function standingsCard() {
    const st = D.analysis.team_stats;
    const rows = D.league.standings.map(s => {
      const f = st[s.team]?.form || [];
      return `<tr class="${s.team === FOCUS ? 'me' : ''} ${s.pos <= 3 ? 'zone-1' : ''}"><td class="pos" data-v="${s.pos}">${s.pos}</td><td data-v="${esc(short(s.team))}">${tname(s.team)}</td><td class="n" data-v="${s.points}"><b>${s.points}</b></td><td class="n" data-v="${s.played}">${s.played}</td><td class="n" data-v="${s.won}">${s.won}</td><td class="n" data-v="${s.drawn}">${s.drawn}</td><td class="n" data-v="${s.lost}">${s.lost}</td><td class="n" data-v="${s.gf}">${s.gf}</td><td class="n" data-v="${s.ga}">${s.ga}</td><td class="n" data-v="${s.gf - s.ga}">${sign(s.gf - s.ga)}</td><td class="n" data-v="${s.sanction}">${s.sanction || ''}</td><td>${form(f)}</td></tr>`;
    }).join('');
    return card(`Clasificación oficial ${badge('off')}`, `<div class="scroll-x"><table class="sortable"><thead><tr><th class="sort">#</th><th class="sort">Equipo</th><th class="n sort">Pts</th><th class="n sort">PJ</th><th class="n sort">G</th><th class="n sort">E</th><th class="n sort">P</th><th class="n sort">GF</th><th class="n sort">GC</th><th class="n sort">DG</th><th class="n sort">San.</th><th>Forma</th></tr></thead><tbody>${rows}</tbody></table></div>
      <div class="tiny">Fuente: Federación de Fútbol de Madrid (jornada ${D.league.meta.last_round}). Pulsa una cabecera para ordenar. ${D.league.integrity.mismatched_teams.length ? 'Atención: la clasificación recalculada no cuadra para ' + D.league.integrity.mismatched_teams.map(short).join(', ') + '.' : 'Verificada: la clasificación recalculada a partir de los resultados coincide con la oficial.'}</div>
`);
  }
  function forecastCard() {
    const n = activeTeams().length;
    const rows = D.pred.table.map(r => ({ label: short(r.team), values: r.pos_probs, strong: r.team === FOCUS }));
    const cols = Array.from({ length: n }, (_, i) => String(i + 1));
    return card(`Clasificación final prevista ${badge('pred')}`, `<div class="scroll-x">${C.heat(rows, cols, { cell: 32, labelWidth: 120, tip: (r, j, v) => `${r.label} · ${ord(j + 1)}: ${pct(v, 1)}`, cellText: v => v >= 0.05 ? Math.round(v * 100) : '', label: 'Probabilidad de cada posición final' })}</div>
      <div class="tiny">Probabilidad (%) de terminar en cada posición · ${D.pred.n_sims.toLocaleString('es-ES')} simulaciones · ordenado por posición media.</div>
      <div class="scroll-x" style="margin-top:12px"><table class="sortable"><thead><tr><th class="sort">Equipo</th><th class="n sort">Pts esp.</th><th class="n sort">Pos. media</th><th class="n sort">Título</th><th class="n sort">Podio</th><th class="n sort">Top 4</th><th class="n sort">DG esp.</th></tr></thead><tbody>
      ${D.pred.table.map(r => `<tr class="${r.team === FOCUS ? 'me' : ''}"><td data-v="${esc(short(r.team))}">${tname(r.team)}</td><td class="n" data-v="${r.exp_pts}">${f1(r.exp_pts)}</td><td class="n" data-v="${r.exp_pos}">${f1(r.exp_pos)}</td><td class="n" data-v="${r.p_title}">${pct(r.p_title, 1)}</td><td class="n" data-v="${r.p_podium}">${pct(r.p_podium)}</td><td class="n" data-v="${r.p_top4}">${pct(r.p_top4)}</td><td class="n" data-v="${r.exp_gd}">${sign(Math.round(r.exp_gd))}</td></tr>`).join('')}</tbody></table></div>`);
  }
  function calendarCard() {
    const ms = D.league.matches;
    const rounds = [...new Set(ms.map(m => m.round))].sort((a, b) => a - b);
    if (roundSel == null) roundSel = Math.min(D.league.meta.last_round + 1, rounds[rounds.length - 1]);
    const list = ms.filter(m => m.round === roundSel).sort((a, b) => (a.time || '99').localeCompare(b.time || '99'));
    const st = { played: '', admin: 'Resultado administrativo', void: 'Sin resultado oficial', fixed: 'Rival retirado: 3-0', scheduled: '' };
    const rows = list.map(m => {
      const score = m.hg != null ? `${m.hg}-${m.ag}` : (m.time || 'vs');
      const side = m.home === FOCUS ? 'home' : m.away === FOCUS ? 'away' : 'n';
      const fc = m.fc ? `<div class="mbar ${side}" data-tip="${esc(short(m.home))} ${pct(m.fc.p[0])} · Empate ${pct(m.fc.p[1])} · ${esc(short(m.away))} ${pct(m.fc.p[2])}"><i style="flex:${m.fc.p[0]}"></i><i style="flex:${m.fc.p[1]}"></i><i style="flex:${m.fc.p[2]}"></i></div>` : '';
      return `<div class="fx ${m.home === FOCUS || m.away === FOCUS ? 'me' : ''}"><div class="h">${esc(short(m.home))}</div><div class="s">${score}</div><div>${esc(short(m.away))}</div>${fc}
        <div class="info"><span>${fmtDate(m.date)}${m.venue ? ' · ' + esc(m.venue) : ''}</span><span>${esc(m.admin_reason && m.status !== 'played' ? m.admin_reason : st[m.status] || '')}${m.fc ? ' · más probable ' + m.fc.scores[0].h + '-' + m.fc.scores[0].a : ''}</span></div></div>`;
    }).join('');
    return card(`Calendario y resultados`, `<div class="rounds" id="rsel">${rounds.map(r => `<button data-r="${r}" class="${r === roundSel ? 'on' : ''}">J${r}</button>`).join('')}</div>${rows}
      <div class="tiny" style="margin-top:8px">Resultados ${badge('off')} · barras de probabilidad ${badge('pred')}. Fechas, horarios y campos según la Federación.</div>`);
  }
  function incidentsCard() {
    const cs = D.league.club_sanctions;
    const adm = D.league.matches.filter(m => m.status === 'admin' || m.status === 'void');
    let h = card(`Sanciones a clubes ${badge('off')}`, cs.length ? `<table><thead><tr><th>Equipo</th><th>J</th><th>Fecha</th><th>Resolución</th><th>Art.</th></tr></thead><tbody>${cs.map(s => `<tr><td>${tname(s.team)}</td><td>${s.round}</td><td>${fmtDate(s.date)}</td><td class="small" style="white-space:normal">${esc(s.type)}</td><td class="small muted">${esc(s.article || '')}</td></tr>`).join('')}</tbody></table>` : '<p class="muted">Sin sanciones de club esta temporada.</p>', { cls: 'c6' });
    h += card(`Sanciones a jugadores ${badge('off')}`, PRIV ? sanctionsTable(PRIV.sanctions) : lockedNotice('Sanciones a jugadores.'), { cls: 'c6', id: 'sanc' });
    h += card(`Resultados administrativos, incomparecencias y anulados ${badge('off')}`, `<table><thead><tr><th>J</th><th>Partido</th><th class="n">Res.</th><th>Motivo</th></tr></thead><tbody>${adm.map(m => `<tr><td>${m.round}</td><td>${esc(short(m.home))} – ${esc(short(m.away))}</td><td class="n">${m.hg != null ? m.hg + '-' + m.ag : '—'}</td><td class="small">${esc(m.admin_reason || '')}</td></tr>`).join('')}</tbody></table>
      <div class="tiny">Estos partidos cuentan en la clasificación oficial, pero no se usan para estimar la fuerza de los equipos. El partido anulado no suma ni se simula salvo indicación en config/config.json.</div>`, { cls: 'c6' });
    const ret = D.league.teams.filter(t => t.retired);
    h += card('Retiradas de equipos', ret.length ? `<div class="list">${ret.map(t => `<div class="li"><span class="ico serious">!</span><div class="grow">${esc(t.name)}<div class="meta">Sus partidos se adjudican 3-0 al rival (también los pendientes).</div></div></div>`).join('')}</div>` : '<p class="muted">Ninguna.</p>', { cls: 'c6' });
    h += card('Reglamento y desempates', `<p class="small">Orden aplicado: ${D.league.meta.tiebreak.order.map(x => ({ points: 'puntos', h2h_points: 'puntos en el enfrentamiento directo', h2h_goal_diff: 'diferencia de goles en el directo', goal_diff: 'diferencia de goles general', goals_for: 'goles a favor', fair_play: 'deportividad' }[x])).join(' → ')}.</p>
      ${D.league.meta.tiebreak.confirmed ? '' : `<div class="notice"><b>Pendiente de confirmar ${badge('na')}</b>${esc(D.league.meta.tiebreak.note)}</div>`}`, { cls: 'c6' });
    return h;
  }

  // ------------------------------------------------------------ JUGADORES
  const PL = { q: '', team: '', sort: 'goals', cmp: [] };
  function viewPlayers() {
    if (!PRIV) return `<h1 class="section-title">Jugadores</h1><div class="grid">` + card('Datos de jugadores', lockedNotice('Aún no hay datos de jugadores.')) + '</div>';
    const id = +(location.hash.split('/')[2] || 0);
    const teams = [...new Set(PRIV.players.map(p => p.team))].sort((a, b) => short(a).localeCompare(short(b)));
    const key = { goals: p => -p.goals * 1000 - p.gpm, gpm: p => -(p.apps >= 3 ? p.gpm : 0), apps: p => -p.apps, cards: p => -(p.yellow + 3 * p.red), share: p => -p.share };
    const q = PL.q.trim().toLowerCase();
    const list = PRIV.players.filter(p => (!PL.team || p.team === PL.team) && (!q || p.name.toLowerCase().includes(q))).sort((a, b) => key[PL.sort](a) - key[PL.sort](b));
    let h = `<h1 class="section-title">Jugadores</h1><div class="grid">`;
    if (id) h += playerCard(PRIV.players.find(p => p.id === id));
    h += card(`Estadísticas individuales ${badge('calc')}`, `<div class="toolbar" style="margin-bottom:10px">
        <input id="pq" class="btn" style="text-align:left;font-weight:500;min-width:200px" placeholder="Buscar jugador" value="${esc(PL.q)}">
        <select id="pteam" class="btn"><option value="">Todos los equipos</option>${teams.map(t => `<option value="${esc(t)}" ${t === PL.team ? 'selected' : ''}>${esc(short(t))}</option>`).join('')}</select>
        <select id="psort" class="btn">${[['goals', 'Goles'], ['gpm', 'Goles por partido (mín. 3 PJ)'], ['share', '% de goles del equipo'], ['apps', 'Partidos'], ['cards', 'Tarjetas']].map(([k, l]) => `<option value="${k}" ${k === PL.sort ? 'selected' : ''}>${l}</option>`).join('')}</select>
        <span class="sp"></span><span class="small muted">${list.length} jugadores · marca dos para comparar</span></div>
      <div class="scroll-x" style="max-height:640px;overflow-y:auto"><table><thead><tr><th></th><th>#</th><th>Jugador</th><th>Equipo</th><th class="n">PJ</th><th class="n">Goles</th><th class="n">Pen.</th><th class="n">G/P</th><th class="n">% eq.</th><th class="n">Últ. 5</th><th class="n">TA</th><th class="n">TR</th></tr></thead><tbody>
      ${list.slice(0, 300).map((p, i) => `<tr class="${p.team === FOCUS ? 'me' : ''}"><td><input type="checkbox" data-cmp="${p.id}" ${PL.cmp.includes(p.id) ? 'checked' : ''} aria-label="Comparar"></td><td class="pos">${i + 1}</td><td><a href="#/jugadores/${p.id}">${esc(p.name)}</a></td><td>${tname(p.team)}</td><td class="n">${p.apps}</td><td class="n"><b>${p.goals}</b></td><td class="n">${p.pens || ''}</td><td class="n">${f1(p.gpm)}</td><td class="n">${pct(p.share)}</td><td class="n">${p.last5_goals}</td><td class="n">${p.yellow || ''}</td><td class="n">${p.red || ''}</td></tr>`).join('')}</tbody></table></div>
      <div class="tiny" style="margin-top:8px">Calculado a partir de las actas oficiales. PJ = partidos en el acta (estas actas no distinguen titulares y suplentes). Los goles en propia puerta no cuentan para el jugador.${PRIV.empty_acta_rounds && PRIV.empty_acta_rounds.length ? ` <b>Actas sin datos en la Federación: J${PRIV.empty_acta_rounds.join(', J')}</b> (esos partidos no suman partidos ni goles individuales; la tabla oficial de goleadores sí los incluye).` : ''}</div>`, { cls: 'c12' });
    h += card('Comparador', comparePlayers(), { cls: 'c6', id: 'cmp' }) + card(`Goleadores oficiales ${badge('off')}`, officialScorers(), { cls: 'c6' });
    h += card(`Sanciones ${badge('off')}`, sanctionsTable(PRIV.sanctions), { cls: 'c12' });
    return h + '</div>';
  }
  viewPlayers.after = function () {
    const pq = $('#pq'); if (pq) pq.addEventListener('input', debounce(e => { PL.q = e.target.value; nav(); setTimeout(() => { const x = $('#pq'); if (x) { x.focus(); x.setSelectionRange(x.value.length, x.value.length); } }, 0); }, 250));
    const pt = $('#pteam'); if (pt) pt.addEventListener('change', e => { PL.team = e.target.value; nav(); });
    const ps = $('#psort'); if (ps) ps.addEventListener('change', e => { PL.sort = e.target.value; nav(); });
    document.querySelectorAll('[data-cmp]').forEach(c => c.addEventListener('change', () => {
      const id = +c.dataset.cmp; PL.cmp = c.checked ? [...PL.cmp.filter(x => x !== id), id].slice(-2) : PL.cmp.filter(x => x !== id); nav();
    }));
  };
  function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }
  function playerCard(p) {
    if (!p) return '';
    const T = D.analysis.team_agg ? D.analysis.team_agg.buckets : [];
    const b = T.map(() => 0); p.minutes.forEach(m => { const i = m <= 10 ? 0 : m <= 20 ? 1 : m <= 30 ? 2 : m <= 40 ? 3 : 4; b[i]++; });
    const sanc = (PRIV.sanctions || []).filter(x => x.name === p.name && x.team === p.team);
    return card(`${esc(p.name)} · ${esc(short(p.team))} ${badge('calc')}`, `<div class="pill-row">
        <div class="stat"><span>Dorsal</span><b>${p.dorsal ?? '—'}</b></div>
        <div class="stat"><span>Partidos</span><b>${p.apps}</b><span>de ${p.team_matches} del equipo</span></div>
        <div class="stat"><span>Goles</span><b>${p.goals}</b><span>${p.pens ? p.pens + ' de penalti' : '&nbsp;'}</span></div>
        <div class="stat"><span>Goles/partido</span><b>${f1(p.gpm)}</b></div>
        <div class="stat"><span>% goles del equipo</span><b>${pct(p.share)}</b></div>
        <div class="stat"><span>Tarjetas</span><b>${p.yellow} / ${p.red}</b><span>amarillas / rojas</span></div>
        <div class="stat"><span>Ante ${esc(short(FOCUS))}</span><b>${p.vs_focus.goals}</b><span>goles en ${p.vs_focus.apps} PJ</span></div></div>
      <div class="grid" style="margin-top:12px"><div class="c6"><h3 class="sub-h" style="margin-top:0">Goles por tramo</h3>${!p.goals ? '<p class="muted small">Sin goles esta temporada.</p>' : C.bars(T.map((l, i) => ({ label: l, value: b[i], tip: `Min. ${l}: ${b[i]} goles`, color: 'var(--accent)' })), { height: 150, valueLabels: v => v ? v : '', fmt: v => v, label: 'Goles por tramo' })}</div>
      <div class="c6"><h3 class="sub-h" style="margin-top:0">Partido a partido</h3><div class="scroll-x" style="max-height:220px;overflow-y:auto"><table><thead><tr><th>J</th><th>Rival</th><th class="n">Res.</th><th class="n">Goles</th><th class="n">Tarj.</th></tr></thead><tbody>${p.log.slice().reverse().map(l => `<tr><td>${l.j}</td><td>${esc(short(l.opp))}</td><td class="n">${l.gf}-${l.ga}</td><td class="n">${l.g || ''}</td><td class="n">${l.y ? 'A'.repeat(l.y) : ''}${l.r ? ' R' : ''}</td></tr>`).join('')}</tbody></table></div></div></div>
      ${sanc.length ? `<h3 class="sub-h">Sanciones</h3>${sanctionsTable(sanc)}` : ''}`, { cls: 'c12', id: 'pcard' });
  }
  function comparePlayers() {
    const [a, b] = PL.cmp.map(id => PRIV.players.find(p => p.id === id));
    if (!a || !b) return '<p class="muted small">Marca dos jugadores en la tabla para compararlos.</p>';
    return C.compare([
      { label: 'Partidos', a: a.apps, b: b.apps }, { label: 'Goles', a: a.goals, b: b.goals },
      { label: 'Goles por partido', a: a.gpm, b: b.gpm, fmt: f1 }, { label: '% goles del equipo', a: a.share, b: b.share, fmt: v => pct(v) },
      { label: 'Goles últimos 5', a: a.last5_goals, b: b.last5_goals }, { label: 'Tarjetas', a: a.yellow + a.red, b: b.yellow + b.red, better: 'low' },
    ], a.name.split(',')[0], b.name.split(',')[0]);
  }
  function officialScorers() {
    const o = (PRIV.official_scorers || []).slice(0, 12);
    if (!o.length) return '<p class="muted small">Sin tabla oficial.</p>';
    return `<table><thead><tr><th>Jugador</th><th class="n">PJ</th><th class="n">Goles</th></tr></thead><tbody>${o.map(x => `<tr class="${x.team === FOCUS ? 'me' : ''}"><td style="white-space:normal">${esc(x.name)}<div class="tiny">${esc(short(x.team))}</div></td><td class="n">${x.played}</td><td class="n"><b>${x.goals}</b></td></tr>`).join('')}</tbody></table>`;
  }

  // ------------------------------------------------------------ INFORMES
  // ------------------------------------------------------------ MODELO Y ESTADO
  // ------------------------------------------------------------ tablas ordenables
  function bindSort() {
    document.querySelectorAll('table.sortable').forEach(tb => {
      tb.querySelectorAll('th.sort').forEach((th, i) => th.onclick = () => {
        const body = tb.tBodies[0], rows = [...body.rows], dir = th.dataset.dir === 'asc' ? 'desc' : 'asc';
        tb.querySelectorAll('th').forEach(x => delete x.dataset.dir); th.dataset.dir = dir;
        const val = r => { const c = r.cells[i]; const v = c?.dataset.v ?? c?.textContent; return isNaN(+v) ? v : +v; };
        rows.sort((a, b) => { const x = val(a), y = val(b); return (x > y ? 1 : x < y ? -1 : 0) * (dir === 'asc' ? 1 : -1); });
        rows.forEach(r => body.appendChild(r));
      });
    });
  }

  // ------------------------------------------------------------ arranque
  $('#theme').addEventListener('click', () => {
    const t = document.documentElement.getAttribute('data-theme') === 'light' ? 'dark' : 'light';
    document.documentElement.setAttribute('data-theme', t); localStorage.setItem('theme', t);
  });
  C.init();
  load().then(() => { nav(); window.addEventListener('hashchange', nav); })
    .catch(e => { $('#app').innerHTML = `<div class="card">No se han podido cargar los datos (${esc(e.message)}). Si abres el archivo directamente, sírvelo con un servidor web.</div>`; });
})();
