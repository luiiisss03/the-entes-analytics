/* PARTIDO — informe de un partido con acta: cómo fue el marcador, quién marcó, quién jugó y qué cambió. */
(function () {
  const TE = window.TE, { D, esc, pct } = TE;

  const PLAYED = [['', 'Cómo fue'], ['goles', 'Goles'], ['equipos', 'Quién jugó'], ['pronostico', 'Pronóstico']], NEXT = [['', 'El rival'], ['goleadores', 'Quién marca'], ['bajas', 'Sancionados']];

  /* Antes de jugar, la previa del rival; después, el informe. */
  TE.views.match = function (id, tab) {
    const m = TE.match(id); if (!m) return `<h1>Partido no encontrado</h1><p><a href="#/partidos/liga">Ver el calendario</a></p>`;
    return TE.isUs(m) && m.status === 'scheduled' ? preview(m, tab) : report(m, tab);
  };
  TE.views.match.after = function (id) {
    const m = TE.match(id); if (!m) return; if (TE.isUs(m) && m.status === 'scheduled') return TE.hero.after(m);
    TE.on('#mshare', 'click', () => TE.share(TE.matchText(m)));
    TE.on('#mimg', 'click', async e => { const b = e.currentTarget; b.disabled = true; try { await TE.posterSheet(m); } catch (err) { console.error(err); b.insertAdjacentHTML('afterend', '<p role="alert">No se ha podido crear la imagen.</p>'); } b.disabled = false; });
  };
  const pick = (tabs, tab) => tabs.some(([k]) => k === tab) ? tab : '', url = m => 'partido/' + encodeURIComponent(m.id);

  function preview(m, tab) {
    tab = pick(NEXT, tab); const t = m.home === TE.FOCUS ? m.away : m.home, s = m.fc && TE.side(m, TE.FOCUS);
    return `<h1 class="sr">Previa: ${esc(TE.short(m.home))} – ${esc(TE.short(m.away))}</h1>${TE.hero(m, null, true)}${TE.tabs('Secciones de la previa', url(m), NEXT, tab)}
      ${{ '': () => TE.teamReading(t) + (s ? `<p class="note">Goles previstos por el modelo: ${TE.f1(s.xf)} nuestros y ${TE.f1(s.xa)} suyos.</p>` : ''), goleadores: () => TE.teamScorers(t, 8), bajas: () => TE.section('Quién no puede jugar', TE.banned([TE.FOCUS, t]), { src: 'calc' }) }[tab]()}`;
  }

  function report(m, tab) {
    const r = TE.report(m.id), ref = TE.isUs(m) ? TE.FOCUS : m.home, s = TE.story(m, ref), tabs = PLAYED.filter(([k]) => k !== 'pronostico' || TE.forecast(m.id)?.o != null); tab = pick(tabs, tab);
    const side = t => `<a class="side" href="${TE.teamHref(t)}">${TE.badge(t, 'lg')}<b>${esc(TE.short(t))}</b></a>`;
    return `<section class="hero match"><h1 class="sr">${esc(TE.short(m.home))} – ${esc(TE.short(m.away))}</h1><p class="when">Jornada ${m.round} <span>${TE.date(m.date, true)}</span> <span>${esc(m.venue || '')}</span></p>
        <div class="board">${side(m.home)}<strong>${m.hg != null ? `${m.hg}–${m.ag}` : m.time || 'vs.'}</strong>${side(m.away)}</div>${s ? `<p class="proj">Al descanso, ${m.home === ref ? s.ht.join('–') : s.ht.slice().reverse().join('–')}</p>` : ''}
        ${s ? `<div class="actions"><button class="btn main" type="button" id="mimg">${TE.ico('image')}Crear imagen</button><button class="btn" type="button" id="mshare">${TE.ico('share')}Compartir</button></div>` : ''}</section>
      ${r && s ? TE.tabs('Secciones del informe', url(m), tabs, tab) + { '': () => TE.section('Cómo fue el marcador', chart(m, s, ref) + facts(m, s, ref), { src: 'calc' }), goles: () => TE.section('Goles', goals(m, r), { src: 'off' }), equipos: () => TE.section('Quién jugó', squads(m, r), { src: 'off' }), pronostico: () => TE.cols(expected(m, ref), change(m)) }[tab]()
        : `<div class="sec gap">${TE.empty(m.hg != null ? 'La Federación no ha publicado los goles en el acta de este partido.' : 'Este partido aún no se ha jugado.')}</div>`}`;
  }

  /* Lo que se esperaba antes de jugar frente a lo que pasó. */
  function expected(m, ref) {
    const x = TE.forecast(m.id); if (!x || x.o == null) return '';
    const t = TE.pcts(x.p), p = x.p[x.o], word = p >= 0.5 ? 'Lo esperado' : p >= 0.3 ? 'Dentro de lo normal' : p >= 0.15 ? 'Una sorpresa' : 'Una gran sorpresa';
    const flip = m.away === ref, two = (a, b, s) => flip ? b + s + a : a + s + b, names = [`Gana ${TE.short(m.home)}`, 'Empate', `Gana ${TE.short(m.away)}`];
    return TE.section('Lo que se esperaba', `<p class="big word"><b>${word}</b></p><ul class="bars">${names.map((n, i) => `<li><span class="${i === x.o ? 'hit' : ''}">${esc(n)}${i === x.o ? '<small>es lo que pasó</small>' : ''}</span><div><i class="${i === x.o ? '' : 'g'}" style="width:${x.p[i] * 100}%"></i></div><b>${t[i]}</b></li>`).join('')}</ul>
      <p class="foot">Goles previstos para ${esc(TE.short(ref))}: ${two(TE.f1(x.xg[0]), TE.f1(x.xg[1]), ' a favor y ')} en contra. Fueron ${two(m.hg, m.ag, ' y ')}.</p>
      <p class="note">${x.source === 'en vivo' ? 'Pronóstico hecho antes del partido.' : 'Calculado después, usando solo lo que se sabía antes de jugarlo.'}</p>`, { src: 'pred' });
  }

  function facts(m, s, t) {
    const n = esc(TE.short(t)), me = m.home === t, w = me ? m.hg - m.ag : m.ag - m.hg, out = [];
    out.push(s.first ? `${n} marcó primero` : `${esc(TE.short(me ? m.away : m.home))} marcó primero`);
    if (w > 0 && s.lo < 0) out.push(`${n} remontó tras ir perdiendo por ${-s.lo}`);
    if (w < 0 && s.hi > 0) out.push(`${n} perdió después de ir ganando por ${s.hi}`);
    if (w > 0 && s.lo === 0) out.push(`${n} nunca fue por detrás`);
    if (w < 0 && s.hi === 0) out.push(`${n} nunca fue por delante`);
    return `<ul class="chips">${out.map(x => `<li>${x}</li>`).join('')}</ul>${s.complete ? '' : '<p class="note">Al acta le faltan goles: el recuento no llega al resultado oficial.</p>'}`;
  }

  /* Diferencia de goles minuto a minuto: por encima de la línea gana el equipo de referencia. */
  function chart(m, s, t) {
    const W = TE.chartW(), H = 200, pl = 6, pr = 26, pt = 14, pb = 24, end = Math.max(50, ...s.steps.map(x => x.min || 0)), hi = Math.max(1, s.hi), lo = Math.min(-1, s.lo);
    const x = v => pl + (W - pl - pr) * v / end, y = v => pt + (H - pt - pb) * (hi - v) / (hi - lo), z = y(0);
    let d = `M${x(0)},${z}`, p = 0; s.steps.forEach(g => { d += `H${x(g.min ?? 0).toFixed(1)}V${y(g.d).toFixed(1)}`; p = g.d; }); d += `H${x(end)}`;
    const opp = m.home === t ? m.away : m.home, area = `${d}V${z}H${x(0)}Z`;
    return `<svg class="chart diff" viewBox="0 0 ${W} ${H}" role="img" aria-label="Diferencia de goles durante el partido"><defs><clipPath id="cu"><rect x="0" y="0" width="${W}" height="${z}"/></clipPath><clipPath id="cd"><rect x="0" y="${z}" width="${W}" height="${H - z}"/></clipPath></defs>
      <path d="${area}" class="a-up" clip-path="url(#cu)"/><path d="${area}" class="a-dn" clip-path="url(#cd)"/><line x1="${x(25)}" x2="${x(25)}" y1="${pt}" y2="${H - pb}" class="grid" stroke-dasharray="3 4"/><line x1="${x(0)}" x2="${x(end)}" y1="${z}" y2="${z}" class="baseline"/><path d="${d}" class="ln"/>
      ${s.steps.map(g => { const q = TE.player(g.pid); return `<circle cx="${x(g.min ?? 0).toFixed(1)}" cy="${y(g.d).toFixed(1)}" r="4.5" class="${g.ours ? 'us' : 'them'}" data-tip="${g.min ?? '?'}’ ${esc(q ? TE.person(q.name) : 'Gol')} (${esc(TE.short(g.ours ? t : opp))})"/>`; }).join('')}
      ${[0, 25, end].map(v => `<text x="${x(v)}" y="${H - 6}" class="axis" text-anchor="${v === 0 ? 'start' : v === end ? 'end' : 'middle'}">${v}’</text>`).join('')}<text x="${x(end) + 7}" y="${y(p) + 4}" class="strong">${TE.sign(p)}</text></svg>
      <p class="legend"><span><i class="us"></i>gol de ${esc(TE.short(t))}</span><span><i class="them"></i>gol de ${esc(TE.short(opp))}</span></p>`;
  }

  function goals(m, r) {
    const sc = [0, 0];
    return `<ol class="tl">${r.goals.map(([min, side, pid, type]) => { sc[side]++; const p = TE.player(pid), t = side ? m.away : m.home; return `<li class="${side ? 'r' : ''}"><span class="mn">${min ?? '–'}’</span>${TE.shirt(p && p.team === t ? p.dorsal : null, t, 'sm')}<span class="grow">${p ? esc(TE.person(p.name)) : 'Sin nombre'}${type === 'penalty' ? '<small>de penalti</small>' : type === 'own_goal' ? '<small>en propia puerta</small>' : ''}</span><b class="score">${sc.join('–')}</b></li>`; }).join('')}</ol>`;
  }

  function squads(m, r) {
    return `<div class="two-c">${[m.home, m.away].map((t, i) => {
      const g = {}, c = {}; r.goals.forEach(x => { if (x[1] === i && x[3] !== 'own_goal') g[x[2]] = (g[x[2]] || 0) + 1; }); r.cards.forEach(x => { if (x[1] === i) (c[x[2]] = c[x[2]] || []).push(x[3] === 'yellow' ? 'y' : 'r'); });
      const ps = r.squads[i].slice().sort((a, b) => (a[1] ?? 999) - (b[1] ?? 999));
      return `<div><h3>${esc(TE.short(t))}<small>${TE.plural(ps.length, 'jugador', 'jugadores')}</small></h3>${ps.length ? `<ul class="rows tight">${ps.map(([id, n]) => { const p = TE.player(id); return `<li>${TE.shirt(n, t, 'sm')}<a class="grow team" href="#/jugadores/${id}">${p ? esc(TE.person(p.name)) : 'Sin nombre'}</a>${(c[id] || []).map(k => `<i class="card ${k}" role="img" aria-label="${k === 'y' ? 'Tarjeta amarilla' : 'Tarjeta roja'}"></i>`).join('')}${g[id] ? `<b class="score">${TE.plural(g[id], 'gol', 'goles')}</b>` : ''}</li>`; }).join('')}</ul>` : TE.empty('El acta no trae la alineación.')}</div>`;
    }).join('')}</div>`;
  }

  TE.oddsChange = m => { const ks = TE.oddsRounds(); return ks.includes(m.round - 1) && ks.includes(m.round) ? [TE.oddsAt(m.round - 1), TE.oddsAt(m.round)] : null; };
  function change(m) {
    const c = TE.isUs(m) && TE.oddsChange(m); if (!c) return '';
    return TE.section('Qué cambió esa jornada', `<div class="ba"><div><small>Antes</small><b>${pct(c[0])}</b></div>${TE.ico('right')}<div><small>Después</small><b class="${c[1] > c[0] ? 'up' : c[1] < c[0] ? 'down' : ''}">${pct(c[1])}</b></div><p>de opciones de ${TE.goalName()}, contando todos los resultados de la jornada</p></div>`, { src: 'pred' });
  }

  TE.scorersOf = (m, t) => { const r = TE.report(m.id), i = m.home === t ? 0 : 1, g = {}; if (!r) return []; r.goals.forEach(x => { if (x[1] === i && x[3] !== 'own_goal') g[x[2]] = (g[x[2]] || 0) + 1; }); return Object.entries(g).map(([id, n]) => ({ p: TE.player(+id), n })).filter(x => x.p).sort((a, b) => b.n - a.n); };
  TE.matchText = m => {
    const ref = TE.isUs(m) ? TE.FOCUS : m.home, s = TE.story(m, ref), c = TE.isUs(m) && TE.oddsChange(m), sc = TE.scorersOf(m, ref);
    return [`*${TE.short(m.home)} ${m.hg}–${m.ag} ${TE.short(m.away)}*`, `Jornada ${m.round}`, '', ...(sc.length ? [`Goles de ${TE.short(ref)}: ${sc.map(x => TE.person(x.p.name) + (x.n > 1 ? ` (${x.n})` : '')).join(', ')}`] : []),
      ...(s ? [`Al descanso: ${m.home === ref ? s.ht.join('–') : s.ht.slice().reverse().join('–')}`] : []), ...(c ? [`Opciones de ${TE.goalName()}: ${pct(c[0]) === pct(c[1]) ? pct(c[1]) : `${pct(c[0])} → ${pct(c[1])}`}`] : []), '', location.href.split('#')[0] + '#/partido/' + encodeURIComponent(m.id)].join('\n');
  };
  TE.share = async text => { if (navigator.share) { try { await navigator.share({ text }); } catch (e) { /* cancelado por el usuario */ } } else window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener'); };
})();
