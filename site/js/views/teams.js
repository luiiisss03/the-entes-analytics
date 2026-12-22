/* EQUIPOS — ¿cómo es este rival y por dónde se le gana? Sirve para cualquier equipo de la liga. */
(function () {
  const TE = window.TE, { D, C, esc, pct, f1, ord } = TE;

  TE.views.teams = function (slug) {
    const nm = D.analysis.next_match;
    const t = TE.teamBySlug(slug) && TE.teams().includes(TE.teamBySlug(slug)) ? TE.teamBySlug(slug) : (nm ? nm.opponent : TE.teams().find(x => x !== TE.FOCUS));
    const r = TE.row(t), us = t === TE.FOCUS;
    const opts = TE.teams().slice().sort((a, b) => TE.short(a).localeCompare(TE.short(b), 'es'));
    return `<div class="page"><div><h1>${esc(TE.short(t))}</h1><p class="lede">${ord(r.pos)} con ${r.points} puntos · ${r.won} ganados, ${r.drawn} empatados, ${r.lost} perdidos${r.sanction ? ` · ${TE.sign(r.sanction)} por sanción` : ''}</p></div>
      <label class="pick">Cambiar de equipo<select id="tsel">${opts.map(x => `<option value="${TE.slug(x)}" ${x === t ? 'selected' : ''}>${esc(TE.short(x))}</option>`).join('')}</select></label></div>
      ${TE.cols(reading(t) + (us ? '' : duel(t)) + timing(t), traits(t) + scorers(t) + recent(t))}${us ? '' : detail(t)}`;
  };
  TE.views.teams.after = function () { TE.$('#tsel').addEventListener('change', e => { location.hash = '#/equipos/' + e.target.value; }); };

  function reading(t) {
    const x = TE.reading(t), li = a => `<ul class="reads">${a.map(o => `<li><b>${esc(o.txt)}</b><small>${esc(o.why)}</small></li>`).join('')}</ul>`;
    const g = x.filter(o => o.good), b = x.filter(o => !o.good), us = t === TE.FOCUS;
    return TE.section('Lo que hay que saber', x.length ? `${g.length ? `<h3 class="plus">${us ? 'A favor' : 'Cuidado con'}</h3>${li(g)}` : ''}${b.length ? `<h3 class="minus">${us ? 'A mejorar' : 'Por dónde atacarle'}</h3>${li(b)}` : ''}` : TE.empty('Ningún rasgo destaca con los datos que hay: es un equipo de media tabla en todo.'), { src: 'calc' });
  }

  function traits(t) {
    const us = t === TE.FOCUS, name = esc(TE.short(t));
    const rows = TE.TRAITS.map(tr => {
      const a = TE.trait(tr, t), b = us ? null : TE.trait(tr, TE.FOCUS); if (!a) return '';
      const x = o => (o.rank - 1) / (o.n - 1) * 100;
      return `<div class="trait"><div><b>${tr.label}</b><small>${a.txt}</small></div>
        <div class="strip" role="img" aria-label="${name}: ${a.rank} de ${a.n}${b ? `. ${esc(TE.short(TE.FOCUS))}: ${b.rank} de ${b.n}` : ''}">${b ? `<i class="us" style="left:${x(b)}%"></i>` : ''}<i class="${us ? 'us' : 'them'}" style="left:${x(a)}%"></i></div>
        <span class="rk">${ord(a.rank)}</span></div>`;
    }).join('');
    return TE.section('Puesto en la liga', `<div class="legend">${us ? '' : `<span><i class="them"></i>${name}</span>`}<span><i class="us"></i>${esc(TE.short(TE.FOCUS))}</span><span class="ends">Izquierda: el mejor</span></div>${rows}`, { src: 'calc' });
  }

  function duel(t) {
    const ms = D.league.matches.filter(m => TE.isUs(m) && (m.home === t || m.away === t)).sort((a, b) => a.round - b.round);
    const body = ms.map(m => {
      const s = TE.side(m, TE.FOCUS), head = `<h3>Jornada ${m.round} · ${TE.date(m.date)}${m.time ? ', ' + m.time : ''}</h3>`;
      if (m.status === 'scheduled' && m.fc) return head + TE.wdl(s) + `<p class="note">Goles proyectados: ${f1(s.xf)} nuestros y ${f1(s.xa)} suyos.</p>`;
      if (m.hg != null) return head + `<p class="big"><b>${s.gf}–${s.ga}</b><span>${s.gf > s.ga ? 'Ganamos' : s.gf < s.ga ? 'Perdimos' : 'Empatamos'}${m.status === 'played' ? '' : ' (resultado administrativo)'}</span></p>`;
      return head + TE.empty('Pendiente de nueva fecha.');
    }).join('');
    const ahead = D.pred.ahead[t];
    return TE.section('Contra nosotros', body + (ahead != null ? `<p>Acabamos por delante de ellos en el <b>${pct(ahead)}</b> de las simulaciones.</p>` : ''), { src: 'pred' });
  }

  function scorers(t) {
    if (!D.players) return TE.section('Quién marca', TE.empty('Aún no hay datos de jugadores.'));
    const ps = TE.players(t).filter(p => p.goals).sort((a, b) => b.goals - a.goals).slice(0, 5), mx = ps[0]?.goals || 1, su = TE.suspended(t);
    return TE.section('Quién marca', (ps.length ? `<ul class="bars">${ps.map(p => `<li><a href="#/jugadores/${p.id}">${esc(TE.person(p.name))}</a><div><i style="width:${p.goals / mx * 100}%"></i></div><b>${p.goals}</b></li>`).join('')}</ul>` : TE.empty('Sin goles en las actas.')) +
      (su.length ? `<h3>Sancionados</h3><ul class="rows">${su.map(x => `<li><span class="grow">${esc(TE.person(x.name))}</span><b class="score">${TE.plural(x.pending_est, 'partido', 'partidos')}</b></li>`).join('')}</ul><p class="note">Pendientes estimados.</p>` : ''), { src: 'off' });
  }

  function timing(t) {
    const a = TE.agg(t), T = D.analysis.team_agg; if (!a) return TE.section('Cuándo marca y encaja', TE.empty('Sin actas suficientes.'));
    const mx = Math.max(1, ...a.gf_bucket, ...a.ga_bucket), rec = x => x.n ? `${x.w} de ${x.n}` : '—';
    return TE.section('Cuándo marca y encaja', `<table class="time"><thead><tr><th class="n">Marca</th><th>Minuto</th><th>Encaja</th></tr></thead><tbody>${T.buckets.map((b, i) => `<tr><td><div class="tb l"><b>${a.gf_bucket[i]}</b><i class="w" style="width:${a.gf_bucket[i] / mx * 78}%"></i></div></td><th scope="row">${b}</th><td><div class="tb"><i class="l" style="width:${a.ga_bucket[i] / mx * 78}%"></i><b>${a.ga_bucket[i]}</b></div></td></tr>`).join('')}</tbody></table>
      <dl class="ifs"><div><dt>Gana si marca primero</dt><dd>${rec(a.scored_first)}</dd></div><div><dt>Gana si encaja primero</dt><dd>${rec(a.conceded_first)}</dd></div></dl>
      <p class="note">De ${a.matches_with_acta} actas con datos.</p>`, { src: 'calc' });
  }

  function recent(t) {
    const ms = D.analysis.team_stats[t].matches.slice().reverse();
    return TE.section('Últimos partidos', TE.results(ms.slice(0, 5)) + (ms.length > 5 ? TE.more('Ver el resto de la temporada', TE.results(ms.slice(5))) : ''), { src: 'off' });
  }

  function detail(t) {
    const st = D.analysis.team_stats[t], fin = D.analysis.finishes[t] || [];
    const m = TE.ours().find(x => (x.home === t || x.away === t) && x.fc && x.fc.heat);
    const tier = ['alto', 'medio', 'bajo'].filter(k => st.by_tier[k]).map(k => { const x = st.by_tier[k]; return `<tr><td>Tercio ${k}</td><td class="n">${x.n}</td><td class="n">${f1(x.ppg)}</td><td class="n">${f1(x.gf)}</td><td class="n">${f1(x.ga)}</td></tr>`; }).join('');
    let heat = '';
    if (m) heat = `<h3>Probabilidad de cada marcador (%)</h3><div class="scroll">${C.heat(m.fc.heat.map((r, i) => ({ label: `${TE.short(m.home)} ${i}`, values: r })), m.fc.heat[0].map((_, j) => String(j)), { cell: 36, labelWidth: 140, tip: (r, j, v) => `${r.label} – ${j} ${TE.short(m.away)}: ${pct(v, 1)}`, cellText: v => v >= 0.015 ? Math.round(v * 100) + '' : '', label: 'Probabilidad de cada marcador' })}</div><p class="note">Filas: goles de ${esc(TE.short(m.home))}. Columnas: goles de ${esc(TE.short(m.away))}.</p>`;
    const nm = D.analysis.next_match, h2h = nm && nm.opponent === t ? nm.h2h : [];
    return TE.more('Más datos: nivel del rival, marcadores e historial', `<div class="cols"><div><h3>Según a quién se enfrenta</h3><div class="scroll"><table><thead><tr><th>Rival</th><th class="n">PJ</th><th class="n">Pts</th><th class="n">GF</th><th class="n">GC</th></tr></thead><tbody>${tier}</tbody></table></div><p class="note">Medias por partido. Sin resultados administrativos.</p>
      ${h2h.length ? `<h3>Enfrentamientos de otras temporadas</h3><ul class="rows">${h2h.slice().reverse().map(x => `<li><span class="grow">${esc(TE.short(x.home))} – ${esc(TE.short(x.away))}<small>${x.season}</small></span><b class="score">${x.hg}–${x.ag}</b></li>`).join('')}</ul>` : ''}</div>
      <div>${heat}<h3>Temporadas anteriores</h3><ul class="rows">${fin.slice(0, -1).reverse().map(x => `<li><span class="grow">${x.season}</span><b class="score">${ord(x.pos)}, ${x.points} puntos</b></li>`).join('') || '<li>Sin registros en este grupo.</li>'}</ul></div></div>`);
  }
})();
