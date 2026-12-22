/* PARTIDO — la tarjeta que se usa en toda la web, la previa de los nuestros y el informe de los jugados. Todo en una pantalla. */
(function () {
  const TE = window.TE, { D, esc, pct, ord } = TE;
  const enc = m => encodeURIComponent(m.id);

  // ------------------------------------------------------------ tarjeta
  const until = d => { const n = d ? TE.days(d) : null; return n == null ? '' : n < 0 ? 'Falta el resultado' : n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : `En ${n} días`; };
  /* act: 'next' (previa, compartir y calendario) o 'done' (informe). last: el último resultado, en una línea. */
  TE.mc = function (m, o = {}) {
    const done = m.hg != null, open = m.status === 'scheduled', s = TE.isUs(m) && m.fc && open && TE.side(m, TE.FOCUS), chip = open ? until(m.date) : m.status === 'admin' ? 'Administrativo' : '';
    const team = (t, r) => { const x = TE.row(t); return `<a class="tm ${r ? 'r' : ''} ${t === TE.FOCUS ? 'us' : ''}" href="${TE.teamHref(t)}">${TE.badge(t, 'lg')}<span><b>${esc(TE.short(t))}</b>${x ? `<small>${ord(x.pos)} · ${x.points} pts</small>` : ''}</span></a>`; };
    const st = done && TE.story(m, m.home), last = o.last && TE.side(o.last, TE.FOCUS);
    return `<section class="mc"><header><span><b>${o.kick ? o.kick : 'Jornada ' + m.round}</b> · ${[o.kick && 'jornada ' + m.round, TE.date(m.date), TE.field(m.venue)].filter(Boolean).join(' · ')}</span>${chip ? `<span class="chip">${chip}</span>` : ''}</header>
      <div class="vs">${team(m.home)}<strong class="${done ? 'score' : ''}">${done ? `${m.hg}–${m.ag}` : m.time || 'vs.'}${st ? `<small>descanso ${st.ht.join('–')}</small>` : ''}</strong>${team(m.away, 1)}</div>
      ${s ? TE.wdl(s, !s.home) : ''}${done && o.scorers !== false ? scorers(m) : ''}
      ${o.act === 'next' ? `<div class="act"><a class="btn main" href="#/partido/${enc(m)}">Ver previa</a>${last && TE.report(o.last.id) ? `<a class="btn" href="#/partido/${enc(o.last)}">Último: ${last.gf}–${last.ga} ${TE.f(TE.res(last))}</a>` : ''}<span class="grow"></span>${icons}</div>` : ''}
      ${o.act === 'done' && TE.report(m.id) ? `<div class="act"><a class="btn main" href="#/partido/${enc(m)}">Ver informe</a></div>` : ''}</section>`;
  };
  const icons = `<button class="ib" type="button" id="share" aria-label="Compartir el partido">${TE.ico('share')}</button><button class="ib" type="button" id="ics" aria-label="Añadir nuestros partidos al calendario">${TE.ico('cal')}</button>`;
  TE.mc.after = m => { TE.on('#share', 'click', () => TE.shareNext(m)); TE.on('#ics', 'click', TE.calendar); };
  /* Quién marcó y cuándo, agrupado por jugador y bajo su equipo. */
  function scorers(m) {
    const r = TE.report(m.id); if (!r || !r.goals.length) return '';
    const col = side => { const by = new Map(); r.goals.filter(g => g[1] === side).forEach(([min, , pid, type]) => { const k = type === 'own_goal' ? 'pp' + pid : pid; if (!by.has(k)) by.set(k, { p: TE.player(pid), own: type === 'own_goal', t: [] }); by.get(k).t.push((min ?? '–') + '’' + (type === 'penalty' ? ' (p)' : '')); });
      return `<ul>${[...by.values()].map(x => `<li><b>${x.p ? esc(TE.person(x.p.name)) : 'Sin nombre'}</b>${x.own ? ' (p. p.)' : ''} ${x.t.join(', ')}</li>`).join('')}</ul>`; };
    return `<div class="sco">${col(0)}${col(1)}</div>`;
  }

  // ------------------------------------------------------------ pantalla
  TE.views.match = function (id) {
    const m = TE.match(id); if (!m) return `<h1>Partido no encontrado</h1><p><a class="go" href="#/partidos">Ver nuestros partidos</a></p>`;
    return TE.isUs(m) && m.status === 'scheduled' ? preview(m) : report(m);
  };
  TE.views.match.after = function (id) {
    const m = TE.match(id); if (!m) return; if (TE.isUs(m) && m.status === 'scheduled') return TE.mc.after(m);
    TE.on('#mshare', 'click', () => TE.share(TE.matchText(m)));
    TE.on('#mimg', 'click', async e => { const b = e.currentTarget; b.disabled = true; try { await TE.posterSheet(m); } catch (err) { console.error(err); b.closest('.ph').insertAdjacentHTML('afterend', '<p class="notice" role="alert">No se ha podido crear la imagen.</p>'); } b.disabled = false; });
  };
  const title = (m, w) => `${w}<span class="sr">: ${esc(TE.short(m.home))} – ${esc(TE.short(m.away))}</span>`;

  /* Antes de jugar: el pronóstico, los datos sueltos en una línea cada uno, los dos equipos comparados y quién marca. */
  function preview(m) {
    const s = TE.side(m, TE.FOCUS), t = s.opp, x = TE.impact(m.id), g = TE.goalKey(), h = s.home, lo = x && x[`${g}_if_${h ? 'away' : 'home'}`], hi = x && x[`${g}_if_${h ? 'home' : 'away'}`];
    const past = D.reports?.h2h[t] || [], n = [0, 0, 0]; past.forEach(p => { n['GEP'.indexOf(TE.res(TE.side(p, TE.FOCUS)))]++; }); const l = past[past.length - 1], ls = l && TE.side(l, TE.FOCUS);
    const out = k => { const xs = TE.suspended(k); return xs.length ? xs.map(p => `${esc(TE.person(p.name))} <small>(${TE.plural(p.pending_est, 'partido', 'partidos')})</small>`).join('<br>') : 'nadie'; };
    const facts = `<dl class="lines">${m.fc ? TE.line('Goles previstos', `${TE.f1(s.xf)} nuestros, ${TE.f1(s.xa)} suyos`) : ''}
      ${lo != null && hi != null ? TE.line(`Opciones de ${TE.goalName()}`, `${pct(hi)} <small>si ganamos</small> · ${pct(lo)} <small>si perdemos</small>`) : ''}
      ${TE.line(`Contra ${esc(TE.short(t))}`, past.length ? `${n[0]} G, ${n[1]} E, ${n[2]} P <small>· último ${ls.gf}–${ls.ga} (${l.season.slice(2)})</small>` : 'nunca hemos jugado')}
      ${TE.line('Sancionados nuestros', out(TE.FOCUS))}${TE.line('Sancionados suyos', out(t))}</dl>`;
    return TE.head({ up: '#/partidos', title: title(m, 'Previa'), sub: '', right: icons }) + TE.mc(m) + TE.cols(
      TE.section('Antes del partido', facts, { src: 'pred' }) + TE.section('Frente a frente', TE.cmp(m.home, m.away, ['puntos', 'forma', 'gf', 'ga', 'gf2', 'ga2', 'tarjetas']), { src: 'calc' }),
      TE.section(`Así es ${esc(TE.short(t))}`, TE.reads(t), { src: 'calc' }) + TE.section('Quién marca y si suele venir', TE.squadTable(TE.players(t).filter(p => p.goals).sort((a, b) => b.goals - a.goals || b.gpm - a.gpm).slice(0, 5), t), { side: `<a class="go" href="${TE.teamHref(t)}/plantilla">Plantilla</a>` }));
  }

  /* Después de jugar: el marcador minuto a minuto, quién jugó y qué se esperaba. */
  function report(m) {
    const r = TE.report(m.id), ref = TE.isUs(m) ? TE.FOCUS : m.home, s = TE.story(m, ref);
    const right = s ? `<button class="ib" type="button" id="mimg" aria-label="Crear una imagen del partido">${TE.ico('image')}</button><button class="ib" type="button" id="mshare" aria-label="Compartir el resultado">${TE.ico('share')}</button>` : '';
    return TE.head({ up: '#/partidos/jugados', title: title(m, m.hg != null ? 'Informe' : 'Partido'), sub: '', right }) + TE.mc(m) + (r && s
      ? TE.cols(TE.section('Cómo fue el marcador', chart(m, s, ref) + facts(m, s, ref) + TE.more('Gol a gol', goals(m, r)), { src: 'calc' }) + expected(m, ref), TE.section('Quién jugó', squads(m, r), { src: 'off' }))
      : TE.section('Informe', TE.empty(m.hg != null ? 'La Federación no ha publicado los goles en el acta de este partido.' : 'Este partido aún no se ha jugado.')));
  }

  /* Lo que se esperaba antes de jugar, frente a lo que pasó, y cómo cambiaron nuestras opciones. */
  function expected(m, ref) {
    const x = TE.forecast(m.id), c = TE.isUs(m) && TE.oddsChange(m), change = c ? TE.line(`Opciones de ${TE.goalName()} tras la jornada`, `<span class="ft"><small>${pct(c[0])}</small>${TE.ico('right')}<b class="${c[1] > c[0] ? 'up' : c[1] < c[0] ? 'down' : ''}">${pct(c[1])}</b></span>`) : '';
    if (!x || x.o == null) return change ? TE.section('Qué cambió', `<dl class="lines">${change}</dl>`, { src: 'pred' }) : '';
    const t = TE.pcts(x.p), p = x.p[x.o], word = p >= 0.5 ? 'lo esperado' : p >= 0.3 ? 'dentro de lo normal' : p >= 0.15 ? 'una sorpresa' : 'una gran sorpresa', away = m.away === ref, g = away ? [1, 0] : [0, 1], fin = away ? [m.ag, m.hg] : [m.hg, m.ag];
    const names = [`Gana ${TE.short(m.home)}`, 'Empate', `Gana ${TE.short(m.away)}`];
    return TE.section(`El resultado fue ${word}`, `<ul class="bars">${names.map((n, i) => `<li><span>${i === x.o ? `<b>${esc(n)} ✓<span class="sr"> es lo que pasó</span></b>` : esc(n)}</span><div><i class="${i === x.o ? '' : 'g'}" style="width:${x.p[i] * 100}%"></i></div><b>${t[i]}</b></li>`).join('')}</ul>
      <dl class="lines">${TE.line(`Goles previstos de ${esc(TE.short(ref))}`, `${TE.f1(x.xg[g[0]])} a ${TE.f1(x.xg[g[1]])} <small>· fueron ${fin[0]} a ${fin[1]}</small>`)}${change}</dl>
      <p class="note">${x.source === 'en vivo' ? 'Pronóstico hecho antes del partido.' : 'Calculado después, solo con lo que se sabía antes de jugarlo.'}</p>`, { src: 'pred' });
  }

  function facts(m, s, t) {
    const n = esc(TE.short(t)), me = m.home === t, w = me ? m.hg - m.ag : m.ag - m.hg, out = [];
    out.push(s.first ? `${n} marcó primero` : `${esc(TE.short(me ? m.away : m.home))} marcó primero`);
    if (w > 0 && s.lo < 0) out.push(`${n} remontó tras ir perdiendo por ${-s.lo}`);
    if (w < 0 && s.hi > 0) out.push(`${n} perdió después de ir ganando por ${s.hi}`);
    if (w > 0 && s.lo === 0) out.push(`${n} nunca fue por detrás`);
    if (w < 0 && s.hi === 0) out.push(`${n} nunca fue por delante`);
    return `<p class="note">${out.join('. ')}.${s.complete ? '' : ' Al acta le faltan goles: el recuento no llega al resultado oficial.'}</p>`;
  }

  /* Diferencia de goles minuto a minuto: por encima de la línea gana el equipo de referencia. */
  function chart(m, s, t) {
    const W = TE.chartW(), H = 118, pl = 4, pr = 22, pt = 8, pb = 17, end = Math.max(50, ...s.steps.map(x => x.min || 0)), hi = Math.max(1, s.hi), lo = Math.min(-1, s.lo);
    const x = v => pl + (W - pl - pr) * v / end, y = v => pt + (H - pt - pb) * (hi - v) / (hi - lo), z = y(0);
    let d = `M${x(0)},${z}`, p = 0; s.steps.forEach(g => { d += `H${x(g.min ?? 0).toFixed(1)}V${y(g.d).toFixed(1)}`; p = g.d; }); d += `H${x(end)}`;
    const opp = m.home === t ? m.away : m.home, area = `${d}V${z}H${x(0)}Z`;
    return `<svg class="chart diff" viewBox="0 0 ${W} ${H}" role="img" aria-label="Diferencia de goles durante el partido"><defs><clipPath id="cu"><rect x="0" y="0" width="${W}" height="${z}"/></clipPath><clipPath id="cd"><rect x="0" y="${z}" width="${W}" height="${H - z}"/></clipPath></defs>
      <path d="${area}" class="a-up" clip-path="url(#cu)"/><path d="${area}" class="a-dn" clip-path="url(#cd)"/><line x1="${x(25)}" x2="${x(25)}" y1="${pt}" y2="${H - pb}" class="grid" stroke-dasharray="3 4"/><line x1="${x(0)}" x2="${x(end)}" y1="${z}" y2="${z}" class="baseline"/><path d="${d}" class="ln"/>
      ${s.steps.map(g => { const q = TE.player(g.pid); return `<circle cx="${x(g.min ?? 0).toFixed(1)}" cy="${y(g.d).toFixed(1)}" r="4" class="${g.ours ? 'us' : 'them'}" data-tip="${g.min ?? '?'}’ ${esc(q ? TE.person(q.name) : 'Gol')} (${esc(TE.short(g.ours ? t : opp))})"/>`; }).join('')}
      ${[0, 25, end].map(v => `<text x="${x(v)}" y="${H - 4}" class="axis" text-anchor="${v === 0 ? 'start' : v === end ? 'end' : 'middle'}">${v}’</text>`).join('')}<text x="${x(end) + 5}" y="${y(p) + 4}" class="strong">${TE.sign(p)}</text></svg>
      <p class="legend"><span><i class="us"></i>gol de ${esc(TE.short(t))}</span><span><i class="them"></i>gol de ${esc(TE.short(opp))}</span></p>`;
  }

  function goals(m, r) {
    const sc = [0, 0];
    return `<ol class="tl">${r.goals.map(([min, side, pid, type]) => { sc[side]++; const p = TE.player(pid); return `<li><span class="mn">${min ?? '–'}’</span><b class="score">${sc.join('–')}</b><span class="grow">${p ? esc(TE.person(p.name)) : 'Sin nombre'}${type === 'penalty' ? ' (penalti)' : type === 'own_goal' ? ' (propia puerta)' : ''}</span></li>`; }).join('')}</ol>`;
  }

  function squads(m, r) {
    return `<div class="two-c">${[m.home, m.away].map((t, i) => {
      const g = {}, c = {}; r.goals.forEach(x => { if (x[1] === i && x[3] !== 'own_goal') g[x[2]] = (g[x[2]] || 0) + 1; }); r.cards.forEach(x => { if (x[1] === i) (c[x[2]] = c[x[2]] || []).push(x[3] === 'yellow' ? 'y' : 'r'); });
      const ps = r.squads[i].slice().sort((a, b) => (a[1] ?? 999) - (b[1] ?? 999));
      return `<div><h3>${esc(TE.short(t))}</h3>${ps.length ? `<ul class="squad">${ps.map(([id, n]) => { const p = TE.player(id); return `<li>${TE.shirt(n, t)}<a href="#/jugadores/${id}">${p ? esc(TE.person(p.name)) : 'Sin nombre'}</a>${(c[id] || []).map(k => `<i class="card ${k}" role="img" aria-label="${k === 'y' ? 'Tarjeta amarilla' : 'Tarjeta roja'}"></i>`).join('')}${g[id] ? `<span class="gls" role="img" aria-label="${TE.plural(g[id], 'gol', 'goles')}">${g[id]}</span>` : ''}</li>`; }).join('')}</ul>` : TE.empty('El acta no trae la alineación.')}</div>`;
    }).join('')}</div><p class="legend"><span><i class="us"></i>goles</span><span><i class="card key"></i>tarjeta amarilla</span><span><i class="card r key"></i>tarjeta roja</span></p>`;
  }

  // ------------------------------------------------------------ compartir
  TE.oddsChange = m => { const ks = TE.oddsRounds(); return ks.includes(m.round - 1) && ks.includes(m.round) ? [TE.oddsAt(m.round - 1), TE.oddsAt(m.round)] : null; };
  TE.scorersOf = (m, t) => { const r = TE.report(m.id), i = m.home === t ? 0 : 1, g = {}; if (!r) return []; r.goals.forEach(x => { if (x[1] === i && x[3] !== 'own_goal') g[x[2]] = (g[x[2]] || 0) + 1; }); return Object.entries(g).map(([id, n]) => ({ p: TE.player(+id), n })).filter(x => x.p).sort((a, b) => b.n - a.n); };
  TE.matchText = m => {
    const ref = TE.isUs(m) ? TE.FOCUS : m.home, s = TE.story(m, ref), c = TE.isUs(m) && TE.oddsChange(m), sc = TE.scorersOf(m, ref);
    return [`*${TE.short(m.home)} ${m.hg}–${m.ag} ${TE.short(m.away)}*`, `Jornada ${m.round}`, '', ...(sc.length ? [`Goles de ${TE.short(ref)}: ${sc.map(x => TE.person(x.p.name) + (x.n > 1 ? ` (${x.n})` : '')).join(', ')}`] : []),
      ...(s ? [`Al descanso: ${m.home === ref ? s.ht.join('–') : s.ht.slice().reverse().join('–')}`] : []), ...(c ? [`Opciones de ${TE.goalName()}: ${pct(c[0]) === pct(c[1]) ? pct(c[1]) : `${pct(c[0])} → ${pct(c[1])}`}`] : []), '', location.href.split('#')[0] + '#/partido/' + encodeURIComponent(m.id)].join('\n');
  };
  TE.share = async text => { if (navigator.share) { try { await navigator.share({ text }); } catch (e) { /* cancelado por el usuario */ } } else window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener'); };
})();
