/* JUGADORES — quién destaca, en nuestro equipo y en la liga. Solo lo que consta en las actas. */
(function () {
  const TE = window.TE, { D, esc, pct, f1 } = TE;
  const S = { team: null, q: '', sort: 'goals', all: false, cmp: '' };
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const cards = p => p.yellow + p.red;
  const SORT = { goals: ['Goles', (a, b) => b.goals - a.goals || b.gpm - a.gpm], gpm: ['Goles por partido', (a, b) => (b.apps >= 3 ? b.gpm : -1) - (a.apps >= 3 ? a.gpm : -1)], apps: ['Partidos', (a, b) => b.apps - a.apps || b.goals - a.goals], cards: ['Tarjetas', (a, b) => cards(b) - cards(a) || b.red - a.red] };

  TE.views.players = function (id) {
    if (!D.players) return `<h1>Jugadores</h1>${TE.empty('Aún no hay datos de jugadores. Llegan con las actas de la Federación.')}`;
    if (id) { const p = D.players.players.find(x => x.id === +id); if (p) return player(p); }
    if (S.team == null) S.team = TE.FOCUS;
    const teams = [...new Set(D.players.players.map(p => p.team))].sort((a, b) => TE.short(a).localeCompare(TE.short(b), 'es'));
    return `<div class="page"><div><h1>Jugadores</h1><p class="lede">Goles, partidos y tarjetas según las actas de la Federación.</p></div></div>
      <div class="tools"><label class="pick">Equipo<select id="pteam"><option value="">Toda la liga</option>${teams.map(t => `<option value="${esc(t)}" ${t === S.team ? 'selected' : ''}>${esc(TE.short(t))}</option>`).join('')}</select></label>
        <label class="pick">Ordenar por<select id="psort">${Object.entries(SORT).map(([k, [l]]) => `<option value="${k}" ${k === S.sort ? 'selected' : ''}>${l}</option>`).join('')}</select></label>
        <label class="pick">Buscar<input id="pq" type="search" autocomplete="off" placeholder="Nombre" value="${esc(S.q)}"></label></div>
      <div id="plist">${list()}</div>`;
  };

  function list() {
    const q = plain(S.q.trim()), ps = D.players.players.filter(p => (!S.team || p.team === S.team) && (!q || plain(TE.person(p.name) + ' ' + p.name).includes(q)));
    const top = (title, k, val, sub) => { const x = ps.filter(p => k !== 'gpm' || p.apps >= 3).sort(SORT[k][1]).filter(p => val(p) > 0).slice(0, 3); return x.length ? TE.section(title, `<ol class="podium">${x.map(p => `<li><a href="#/jugadores/${p.id}">${esc(TE.person(p.name))}</a><small>${S.team ? sub(p) : esc(TE.short(p.team))}</small><b>${k === 'gpm' ? f1(val(p)) : val(p)}</b></li>`).join('')}</ol>`) : ''; };
    const sorted = ps.slice().sort(SORT[S.sort][1]), show = S.all ? sorted : sorted.slice(0, 20), e = D.players.empty_acta_rounds || [];
    return `${q ? '' : `<div class="cols three">${top('Más goles', 'goals', p => p.goals, p => `${pct(p.share)} de los del equipo`)}${top('Mejor promedio', 'gpm', p => p.gpm, p => `${p.goals} en ${TE.plural(p.apps, 'partido', 'partidos')}`)}${top('Más tarjetas', 'cards', cards, p => [p.yellow ? TE.plural(p.yellow, 'amarilla', 'amarillas') : '', p.red ? TE.plural(p.red, 'roja', 'rojas') : ''].filter(Boolean).join(', '))}</div>`}
      ${TE.section(S.team ? esc(TE.short(S.team)) : 'Toda la liga', show.length ? `<table class="league"><thead><tr><th>Jugador</th><th class="n">PJ</th><th class="n">Goles</th><th class="n wide-only">Por partido</th><th class="n">Tarj.</th></tr></thead><tbody>${show.map(p => `<tr class="${!S.team && p.team === TE.FOCUS ? 'me' : ''}"><td class="wrap"><a class="team" href="#/jugadores/${p.id}">${esc(TE.person(p.name))}</a>${S.team ? '' : `<small>${esc(TE.short(p.team))}</small>`}</td><td class="n">${p.apps}</td><td class="n"><b>${p.goals}</b></td><td class="n wide-only">${f1(p.gpm)}</td><td class="n">${cards(p) || '–'}</td></tr>`).join('')}</tbody></table>${sorted.length > show.length ? `<button class="btn" type="button" id="pall">Ver los ${sorted.length}</button>` : ''}
      <p class="note">PJ: partidos en los que aparece en el acta; las actas no indican minutos ni cambios. El promedio exige tres partidos.${e.length ? ` La Federación no tiene datos en las actas de la jornada ${e.join(', ')}, así que esos goles no están aquí.` : ''}</p>` : TE.empty('Ningún jugador coincide con la búsqueda.'), { src: 'calc', cls: 'wide' })}`;
  }

  function player(p) {
    const B = D.analysis.team_agg?.buckets || [], b = B.map((_, i) => p.minutes.filter(m => (m <= 10 ? 0 : m <= 20 ? 1 : m <= 30 ? 2 : m <= 40 ? 3 : 4) === i).length), mx = Math.max(1, ...b);
    const sanc = D.players.sanctions.filter(x => x.name === p.name && x.team === p.team), o = D.players.players.find(x => x.id === +S.cmp && x.id !== p.id);
    const line = (l, v) => `<div><dt>${l}</dt><dd>${v}</dd></div>`;
    const others = D.players.players.filter(x => x.id !== p.id && x.goals).sort((x, y) => (y.team === p.team) - (x.team === p.team) || y.goals - x.goals).slice(0, 60);
    const cmp = o ? `<table class="compact"><thead><tr><th></th><th class="n">${esc(TE.person(p.name))}</th><th class="n">${esc(TE.person(o.name))}</th></tr></thead><tbody>${[['Partidos', x => x.apps], ['Goles', x => x.goals], ['Goles por partido', x => f1(x.gpm)], ['Parte de los goles del equipo', x => pct(x.share)], ['Goles en los últimos cinco', x => x.last5_goals], ['Tarjetas', cards]].map(([l, v]) => `<tr><td>${l}</td><td class="n">${v(p)}</td><td class="n">${v(o)}</td></tr>`).join('')}</tbody></table>` : '';
    return `<p class="back"><a href="#/jugadores">Todos los jugadores</a></p><div class="page"><div><h1>${esc(TE.person(p.name))}</h1><p class="lede">${TE.teamLink(p.team)}${p.dorsal != null ? ` · dorsal ${p.dorsal}` : ''}</p></div></div>
      ${TE.cols(TE.section('Su temporada', `<p class="big"><b>${p.goals}</b><span>${p.goals === 1 ? 'gol' : 'goles'} en ${TE.plural(p.apps, 'partido', 'partidos')}</span></p><dl class="lines">${line('Goles por partido', f1(p.gpm))}${line('Parte de los goles del equipo', pct(p.share))}${line('En los últimos cinco partidos', p.last5_goals)}${line('De penalti', p.pens)}${line('Amarillas y rojas', `${p.yellow} y ${p.red}`)}${p.team === TE.FOCUS ? '' : line(`Contra ${esc(TE.short(TE.FOCUS))}`, p.vs_focus.apps ? `${TE.plural(p.vs_focus.goals, 'gol', 'goles')} en ${TE.plural(p.vs_focus.apps, 'partido', 'partidos')}` : 'no ha jugado')}</dl>${p.apps < 3 ? '<p class="note">Muy pocos partidos para sacar conclusiones.</p>' : ''}`, { src: 'calc' }) + (p.goals ? TE.section('En qué minuto marca', `<ul class="bars">${B.map((l, i) => `<li><span>${l}</span><div><i style="width:${b[i] / mx * 100}%"></i></div><b>${b[i]}</b></li>`).join('')}</ul>`, { src: 'calc' }) : ''),
      TE.section('Partido a partido', `<table class="compact"><thead><tr><th class="n">J</th><th>Rival</th><th class="n">Res.</th><th class="n">Goles</th><th class="n">Tarj.</th></tr></thead><tbody>${p.log.slice().reverse().map(l => `<tr><td class="n">${l.j}</td><td>${TE.teamLink(l.opp)}</td><td class="n">${l.gf}–${l.ga}</td><td class="n"><b>${l.g || ''}</b></td><td class="n">${[l.y ? l.y + ' am.' : '', l.r ? 'roja' : ''].filter(Boolean).join('<br>')}</td></tr>`).join('')}</tbody></table>`, { src: 'off' }) + TE.section('Comparar', `<label class="pick">Con otro goleador<select id="pcmp"><option value="">Elegir…</option>${others.map(x => `<option value="${x.id}" ${o && x.id === o.id ? 'selected' : ''}>${esc(TE.person(x.name))} (${esc(TE.short(x.team))})</option>`).join('')}</select></label>${cmp}`) + (sanc.length ? TE.section('Sanciones', `<ul class="rows">${sanc.map(x => `<li><span class="grow">Jornada ${x.round}<small>${esc(x.text || '')}</small></span></li>`).join('')}</ul>`, { src: 'off' }) : ''))}`;
  }

  TE.views.players.after = function () {
    const refresh = () => { TE.$('#plist').innerHTML = list(); bind(); };
    const bind = () => { const a = TE.$('#pall'); if (a) a.addEventListener('click', () => { S.all = true; refresh(); }); };
    const on = (id, ev, fn) => { const el = TE.$(id); if (el) el.addEventListener(ev, () => fn(el.value)); };
    on('#pteam', 'change', v => { S.team = v; S.all = false; refresh(); });
    on('#psort', 'change', v => { S.sort = v; refresh(); });
    on('#pq', 'input', v => { S.q = v; refresh(); });
    on('#pcmp', 'change', v => { S.cmp = v; TE.render(true); TE.$('#pcmp').focus(); });
    bind();
  };
})();
