/* JUGADORES — los goleadores de la liga y la ficha de cada uno, en una pantalla. Solo lo que consta en las actas. */
(function () {
  const TE = window.TE, { D, esc, pct, f1 } = TE;
  const S = { team: '', q: '', sort: 'goals', all: false, cmp: '' };
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase(), cards = p => p.yellow + p.red;
  /* Partidos seguidos marcando, solo de quien no se ha perdido el último de su equipo. Se calcula una vez por actualización. */
  let runs, at; const run = p => { if (at !== D.league.meta.generated_at) { at = D.league.meta.generated_at; runs = new Map(); const sh = {}; TE.players().forEach(q => { const r = TE.runs(q, sh[q.team] = sh[q.team] || TE.sheets(q.team)); runs.set(q.id, r.away ? 0 : r.scoring); }); } return runs.get(p.id) || 0; };
  const by = f => (a, b) => f(b) - f(a) || b.goals - a.goals || b.gpm - a.gpm;
  const SORT = { goals: ['Goles', by(p => p.goals), 'Máximos goleadores'], gpm: ['Media', by(p => p.apps >= 3 ? p.gpm : -1), 'Mejor media de goles'], run: ['Racha', by(run), 'Partidos seguidos marcando'], apps: ['Partidos', by(p => p.apps), 'Quién juega más'], cards: ['Tarjetas', by(p => cards(p) + p.red / 100), 'Más tarjetas'] };

  // ------------------------------------------------------------ goleadores
  TE.scorers = function () {
    if (!D.players) return TE.empty('Aún no hay datos de jugadores. Llegan con las actas de la Federación.');
    return `<div class="tools">${TE.pickBtn('pteam', 'Equipo', S.team ? `${TE.badge(S.team, 'sm')}<span>${esc(TE.short(S.team))}</span>` : '<span>Todos</span>')}<input id="pq" class="field" type="search" autocomplete="off" placeholder="Nombre o dorsal" aria-label="Buscar por nombre o dorsal" value="${esc(S.q)}">${TE.seg('psort', Object.entries(SORT).map(([k, [l]]) => [k, l]), S.sort, 'Ordenar por')}</div><div id="plist">${list()}</div>`;
  };
  function list() {
    const q = plain(S.q.trim()), ps = D.players.players.filter(p => (!S.team || p.team === S.team) && (!q || (/^\d+$/.test(q) ? String(p.dorsal) === q : plain(TE.person(p.name) + ' ' + p.name).includes(q))) && (S.sort !== 'run' || q || run(p) >= 2));
    const xs = ps.sort(SORT[S.sort][1]), show = S.all ? xs : xs.slice(0, 20), e = D.players.empty_acta_rounds || [];
    // la última columna es la del orden elegido; las demás, solo donde caben
    const extra = [['gpm', 'Media', p => f1(p.gpm)], ['run', 'Racha', p => run(p) || '–'], ['cards', 'Tarj.', p => cards(p) || '–']], on = ['goals', 'apps'].includes(S.sort) ? 'gpm' : S.sort;
    const note = [S.sort === 'gpm' && 'Para la media hacen falta tres partidos.', S.sort === 'run' && 'Cuenta los partidos que ha jugado cada uno, hasta el último de su equipo.', e.length && `La Federación no tiene datos en las actas de la jornada ${e.join(', ')}, así que esos goles no están aquí.`, D.players.goals_differ?.length && `Los goles no coinciden con la lista oficial en ${D.players.goals_differ.map(n => esc(TE.person(n))).join(', ')}.`].filter(Boolean).join(' ');
    return TE.section(SORT[S.sort][2], show.length ? `<table class="t"><thead><tr><th class="ps">#</th><th>Jugador</th><th class="n" aria-label="Partidos jugados">PJ</th><th class="n">Goles</th>${extra.map(([k, l]) => `<th class="n ${k === on ? '' : 'wide'}">${l}</th>`).join('')}</tr></thead><tbody>${show.map((p, i) => `<tr class="tap ${!S.team && p.team === TE.FOCUS ? 'me' : ''}"><td class="ps">${i + 1}</td><td><a class="who" href="#/jugadores/${p.id}">${TE.shirt(p.dorsal, p.team)}<span>${esc(TE.person(p.name))}${S.team ? '' : `<small>${esc(TE.short(p.team))}</small>`}</span></a></td><td class="n">${p.apps}</td><td class="n"><b>${p.goals}</b></td>${extra.map(([k, , v]) => `<td class="n ${k === on ? '' : 'wide'}">${v(p)}</td>`).join('')}</tr>`).join('')}</tbody></table>${xs.length > show.length ? `<button class="btn" type="button" id="pall">Ver los ${xs.length}</button>` : ''}${note ? `<p class="note">${note}</p>` : ''}` : TE.empty(S.sort === 'run' && !q ? 'Ahora mismo nadie lleva dos partidos seguidos marcando.' : 'Ningún jugador coincide con la búsqueda.'), { src: 'calc' });
  }
  TE.scorers.after = function () {
    const bind = () => TE.on('#pall', 'click', () => { S.all = true; refresh(); }), refresh = () => { TE.$('#plist').innerHTML = list(); bind(); };
    TE.on('#pteam', 'click', () => TE.sheet({ title: 'Elige un equipo', items: TE.teamItems(S.team, null, 'Todos los equipos'), onPick: v => { S.team = v ? TE.teamBySlug(v) : ''; S.all = false; TE.render(true); TE.$('#pteam').focus({ preventScroll: true }); } }));
    TE.onSeg('psort', k => { S.sort = k; TE.$$('#psort button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); refresh(); });
    TE.on('#pq', 'input', e => { S.q = e.target.value; refresh(); });
    bind();
  };
  /* Desde un enlace antiguo a «Rachas». */
  TE.scorers.sort = k => { if (SORT[k]) S.sort = k; };

  // ------------------------------------------------------------ ficha
  TE.views.players = function (id) { const p = TE.player(+id); return p ? player(p) : `<h1>Jugador no encontrado</h1><p><a class="go" href="#/liga/goleadores">Ver los goleadores de la liga</a></p>`; };

  function player(p) {
    const B = D.analysis.team_agg?.buckets || [], b = B.map((_, i) => p.minutes.filter(m => (m <= 10 ? 0 : m <= 20 ? 1 : m <= 30 ? 2 : m <= 40 ? 3 : 4) === i).length), mx = Math.max(1, ...b), n = (v, l) => `<div><b>${v}</b><small>${l}</small></div>`;
    const sanc = D.players.sanctions.filter(x => x.name === p.name && x.team === p.team), r = TE.runs(p), say = r.away >= 2 ? `lleva ${r.away} partidos sin venir` : r.scoring >= 2 ? `ha marcado en sus ${r.scoring} últimos partidos` : '';
    const log = `<table class="t low"><thead><tr><th class="ps">J</th><th>Rival</th><th class="n">Resultado</th><th class="n">Goles</th></tr></thead><tbody>${p.log.slice().reverse().map(l => { const m = TE.matchOf(p.team, { round: l.j }), link = m && TE.report(m.id), name = `${TE.badge(l.opp, 'sm')}<span>${esc(TE.short(l.opp))}${l.adm ? '<small>administrativo</small>' : ''}</span>`;
      return `<tr class="${link ? 'tap' : ''}"><td class="ps">${l.j}</td><td>${link ? `<a class="who" href="#/partido/${encodeURIComponent(m.id)}">${name}</a>` : `<span class="who">${name}</span>`}</td><td class="n"><span class="ft"><b>${l.gf}–${l.ga}</b>${TE.f(TE.res(l))}</span></td><td class="n">${l.y ? '<i class="card" role="img" aria-label="Tarjeta amarilla"></i> ' : ''}${l.r ? '<i class="card r" role="img" aria-label="Tarjeta roja"></i> ' : ''}${l.g ? `<span class="gls" style="display:inline-block">${l.g}</span>` : l.y || l.r ? '' : '–'}</td></tr>`; }).join('')}</tbody></table>`;
    const when = p.goals ? TE.section('En qué minutos marca', `<ul class="bars">${B.map((l, i) => `<li><span>${l}</span><div><i style="width:${b[i] / mx * 100}%"></i></div><b>${b[i]}</b></li>`).join('')}</ul>`, { src: 'calc' }) : '';
    return TE.head({ up: TE.teamHref(p.team) + '/plantilla', icon: TE.shirt(p.dorsal, p.team, 'lg'), title: esc(TE.person(p.name)), sub: `${TE.teamLink(p.team)}${say ? ` · ${say}` : ''}` })
      + TE.section('Temporada ' + D.league.meta.season, `<div class="nums">${n(p.goals, p.goals === 1 ? 'gol' : 'goles')}${n(`${p.apps}<small style="display:inline">/${p.team_matches}</small>`, 'partidos')}${n(f1(p.gpm), 'por partido')}${n(pct(p.share), 'del equipo')}${n(cards(p), cards(p) === 1 ? 'tarjeta' : 'tarjetas')}</div>`, { src: 'calc' })
      + TE.cols(TE.section('Partido a partido', log + (TE.noSheet(p.team) ? `<p class="note">${TE.noSheet(p.team)}</p>` : ''), { src: 'off' }), when + impact(p) + `<div id="pcmpbox">${compare(p)}</div>` + (sanc.length ? TE.section('Sanciones', `<ul class="rows">${sanc.map(x => `<li><span class="grow">Jornada ${x.round}<small class="b">${TE.ruling(x.text)}</small></span></li>`).join('')}</ul>`, { src: 'off' }) : ''));
  }
  function compare(p) {
    const o = D.players.players.find(x => x.id === +S.cmp && x.id !== p.id), side = `<button type="button" class="pickbtn mini" id="pcmp" aria-haspopup="dialog">${o ? 'Cambiar' : 'Elegir'}${TE.ico('down')}</button>`;
    const rows = [['Partidos', x => x.apps], ['Goles', x => x.goals], ['Goles por partido', x => f1(x.gpm)], ['Goles en los últimos 5', x => x.last5_goals], ['Parte de los goles del equipo', x => pct(x.share)], ['De penalti', x => x.pens], ['Tarjetas', cards], ...(p.team === TE.FOCUS ? [] : [[`Goles contra ${esc(TE.short(TE.FOCUS))}`, x => x.vs_focus?.goals ?? '–']])];
    return TE.section(o ? 'Comparado con otro jugador' : 'Más datos', `<table class="t low"><thead><tr><th><span class="sr">Dato</span></th><th class="n">${o ? esc(TE.person(p.name).split(' ')[0]) : ''}</th>${o ? `<th class="n">${esc(TE.person(o.name).split(' ').slice(0, 2).join(' '))}</th>` : ''}</tr></thead><tbody>${rows.map(([l, v]) => `<tr><td>${l}</td><td class="n"><b>${v(p)}</b></td>${o ? `<td class="n"><b>${v(o)}</b></td>` : ''}</tr>`).join('')}</tbody></table>${o ? '' : '<p class="note">Elige a otro jugador para compararlos.</p>'}`, { side });
  }

  /* Cómo le ha ido al equipo con y sin un jugador. Solo partidos jugados y con alineación. */
  TE.withWithout = p => {
    const out = [0, 1].map(() => ({ n: 0, g: 0, e: 0, p: 0, gf: 0, ga: 0 }));
    TE.sheets(p.team).filter(s => s.m.status === 'played' && s.m.hg != null).forEach(s => { const o = out[s.who.has(p.id) ? 0 : 1], x = TE.side(s.m, p.team); o.n++; o[x.gf > x.ga ? 'g' : x.gf < x.ga ? 'p' : 'e']++; o.gf += x.gf; o.ga += x.ga; });
    return out;
  };
  function impact(p) {
    const [a, b] = TE.withWithout(p), n = esc(TE.person(p.name).split(' ')[0]); if (!a.n || !b.n) return '';
    const row = (l, o) => `<tr><td>${l}</td><td class="n">${o.n}</td><td class="n">${o.g}–${o.e}–${o.p}</td><td class="n"><b>${f1((3 * o.g + o.e) / o.n)}</b></td><td class="n">${f1(o.gf / o.n)}</td><td class="n">${f1(o.ga / o.n)}</td></tr>`;
    return TE.section(`El equipo con y sin ${n}`, `<table class="t low"><thead><tr><th><span class="sr">Caso</span></th><th class="n">PJ</th><th class="n">G–E–P</th><th class="n">Puntos</th><th class="n">Marca</th><th class="n">Encaja</th></tr></thead><tbody>${row('Con', a)}${row('Sin', b)}</tbody></table><p class="note">Medias por partido. ${Math.min(a.n, b.n) < 5 ? 'Son muy pocos partidos para sacar conclusiones.' : 'Los rivales no son los mismos en unos y en otros.'}</p>`, { src: 'calc' });
  }
  TE.views.players.after = function () {
    TE.on('#pcmp', 'click', () => {
      const me = +location.hash.split('/')[2], mine = D.players.players.find(x => x.id === me);
      const xs = D.players.players.filter(x => x.id !== me && (x.goals || x.team === mine.team)).sort((x, y) => (y.team === mine.team) - (x.team === mine.team) || y.goals - x.goals);
      TE.sheet({ title: 'Comparar con…', search: 'Buscar por nombre o equipo', onPick: v => { S.cmp = v; TE.render(true); TE.$('#pcmp').focus({ preventScroll: true }); },
        items: xs.map(x => ({ id: x.id, group: x.team === mine.team ? 'Su equipo' : 'Resto de la liga', text: TE.person(x.name) + ' ' + TE.short(x.team), on: +S.cmp === x.id, html: `${TE.shirt(x.dorsal, x.team)}<span class="grow"><b>${esc(TE.person(x.name))}</b>${x.team === mine.team ? '' : `<small>${esc(TE.short(x.team))}</small>`}</span><b class="score">${x.goals}</b>` })) });
    });
  };
})();
