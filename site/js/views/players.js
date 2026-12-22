/* JUGADORES — quién destaca, en nuestro equipo y en la liga. Solo lo que consta en las actas. */
(function () {
  const TE = window.TE, { D, esc, pct, f1 } = TE;
  const S = { team: null, q: '', sort: 'goals', all: false, cmp: '' };
  const plain = s => s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const cards = p => p.yellow + p.red;
  const SORT = { goals: ['Goles', (a, b) => b.goals - a.goals || b.gpm - a.gpm], gpm: ['Promedio', (a, b) => (b.apps >= 3 ? b.gpm : -1) - (a.apps >= 3 ? a.gpm : -1)], apps: ['Partidos', (a, b) => b.apps - a.apps || b.goals - a.goals], cards: ['Tarjetas', (a, b) => cards(b) - cards(a) || b.red - a.red] };

  TE.views.players = function (id) {
    if (!D.players) return `<h1>Jugadores</h1>${TE.empty('Aún no hay datos de jugadores. Llegan con las actas de la Federación.')}`;
    if (id) { const p = D.players.players.find(x => x.id === +id); if (p) return player(p); }
    if (S.team == null) S.team = TE.FOCUS;
    return `<div class="page"><div><h1>Jugadores</h1><p class="lede">Goles, partidos y tarjetas según las actas de la Federación.</p></div></div>
      <div class="tools">${TE.pickBtn('pteam', 'Equipo', S.team ? `${TE.badge(S.team, 'sm')}<span>${esc(TE.short(S.team))}</span>` : '<span>Toda la liga</span>')}
        <input id="pq" class="field" type="search" autocomplete="off" placeholder="Buscar por nombre o dorsal" aria-label="Buscar por nombre o dorsal" value="${esc(S.q)}">
        ${TE.seg('psort', Object.entries(SORT).map(([k, [l]]) => [k, l]), S.sort, 'Ordenar por')}</div>
      <div id="plist">${list()}</div>`;
  };

  function list() {
    const q = plain(S.q.trim()), ps = D.players.players.filter(p => (!S.team || p.team === S.team) && (!q || (/^\d+$/.test(q) ? String(p.dorsal) === q : plain(TE.person(p.name) + ' ' + p.name).includes(q))));
    const top = (title, k, val, sub) => { const x = ps.filter(p => k !== 'gpm' || p.apps >= 3).sort(SORT[k][1]).filter(p => val(p) > 0).slice(0, 3); return x.length ? TE.section(title, `<ol class="podium">${x.map(p => `<li>${TE.shirt(p.dorsal, p.team)}<a href="#/jugadores/${p.id}">${esc(TE.person(p.name))}</a><small>${S.team ? sub(p) : esc(TE.short(p.team))}</small><b>${k === 'gpm' ? f1(val(p)) : val(p)}</b></li>`).join('')}</ol>`) : ''; };
    const sorted = ps.slice().sort(SORT[S.sort][1]), show = S.all ? sorted : sorted.slice(0, 20), e = D.players.empty_acta_rounds || [];
    return `${q ? '' : `<div class="cols three">${top('Más goles', 'goals', p => p.goals, p => `${pct(p.share)} de los del equipo`)}${top('Mejor promedio', 'gpm', p => p.gpm, p => `${p.goals} en ${TE.plural(p.apps, 'partido', 'partidos')}`)}${top('Más tarjetas', 'cards', cards, p => [p.yellow ? TE.plural(p.yellow, 'amarilla', 'amarillas') : '', p.red ? TE.plural(p.red, 'roja', 'rojas') : ''].filter(Boolean).join(', '))}</div>${streaks(ps)}`}
      ${TE.section(S.team ? esc(TE.short(S.team)) : 'Toda la liga', show.length ? `<table class="league people"><thead><tr><th>Jugador</th><th class="n">PJ</th><th class="n">Goles</th><th class="n wide-only">Por partido</th><th class="n">Tarj.</th></tr></thead><tbody>${show.map(p => `<tr class="${!S.team && p.team === TE.FOCUS ? 'me' : ''}"><td class="wrap"><a class="who" href="#/jugadores/${p.id}">${TE.shirt(p.dorsal, p.team)}<span>${esc(TE.person(p.name))}${S.team ? '' : `<small>${esc(TE.short(p.team))}</small>`}</span></a></td><td class="n">${p.apps}</td><td class="n"><b>${p.goals}</b></td><td class="n wide-only">${f1(p.gpm)}</td><td class="n">${cards(p) || '–'}</td></tr>`).join('')}</tbody></table>${sorted.length > show.length ? `<button class="btn" type="button" id="pall">Ver los ${sorted.length}</button>` : ''}
      <p class="note">PJ: partidos en los que aparece en el acta; las actas no indican minutos ni cambios. El promedio exige tres partidos.${e.length ? ` La Federación no tiene datos en las actas de la jornada ${e.join(', ')}, así que esos goles no están aquí.` : ''}${D.players.goals_differ?.length ? ` Ojo: los goles no coinciden con la lista oficial en ${D.players.goals_differ.map(n => esc(TE.person(n))).join(', ')}.` : ''}</p>` : TE.empty('Ningún jugador coincide con la búsqueda.'), { src: 'calc', cls: 'wide' })}`;
  }

  /* Rachas vivas: quién llega marcando, quién no falta nunca y quién lleva tiempo sin aparecer. */
  function streaks(ps) {
    const sh = {}, xs = ps.filter(p => p.apps >= 3).map(p => ({ p, ...TE.runs(p, sh[p.team] = sh[p.team] || TE.sheets(p.team)) })), max = S.team ? 4 : 5;
    const list = (title, a, txt) => a.length ? `<div><h3>${title}</h3><ul class="rows tight">${a.slice(0, max).map(x => `<li>${TE.shirt(x.p.dorsal, x.p.team, 'sm')}<a class="grow team" href="#/jugadores/${x.p.id}">${esc(TE.person(x.p.name))}${S.team ? '' : `<small>${esc(TE.short(x.p.team))}</small>`}</a><b class="score">${txt(x)}</b></li>`).join('')}</ul>${a.length > max ? `<p class="note">Y ${a.length - max} más.</p>` : ''}</div>` : '';
    const by = k => (a, b) => b[k] - a[k] || b.p.goals - a.p.goals, m = n => TE.plural(n, 'partido', 'partidos');
    const body = list('Marcando seguido', xs.filter(x => x.scoring >= 2 && !x.away).sort(by('scoring')), x => m(x.scoring)) +
      list('No se pierden ninguno', S.team ? xs.filter(x => x.p.apps === x.p.team_matches).sort(by('scoring')) : [], x => `${x.p.apps} de ${x.p.team_matches}`) +
      list('Llevan sin venir', S.team ? xs.filter(x => x.away >= 2).sort(by('away')) : [], x => m(x.away));
    return body ? TE.section('Rachas', `<div class="three-c">${body}</div><p class="note">Entre quienes constan en tres actas o más. «Seguido» cuenta los partidos que ha jugado cada uno.</p>`, { src: 'calc', cls: 'wide' }) : '';
  }

  /* Cómo le ha ido al equipo con y sin un jugador. Solo partidos jugados y con alineación. */
  TE.withWithout = p => {
    const out = [0, 1].map(() => ({ n: 0, g: 0, e: 0, p: 0, gf: 0, ga: 0 }));
    TE.sheets(p.team).filter(s => s.m.status === 'played' && s.m.hg != null).forEach(s => { const o = out[s.who.has(p.id) ? 0 : 1], x = TE.side(s.m, p.team); o.n++; o[x.gf > x.ga ? 'g' : x.gf < x.ga ? 'p' : 'e']++; o.gf += x.gf; o.ga += x.ga; });
    return out;
  };
  function impact(p) {
    const [a, b] = TE.withWithout(p), n = esc(TE.person(p.name).split(' ')[0]); if (!a.n) return '';
    if (!b.n) return TE.section(`El equipo con ${n}`, TE.empty('Consta en todos los partidos con acta, así que no hay con qué comparar.'), { src: 'calc' });
    const row = (l, o) => `<tr><td>${l}</td><td class="n">${o.n}</td><td class="n">${o.g}–${o.e}–${o.p}</td><td class="n"><b>${f1((3 * o.g + o.e) / o.n)}</b></td><td class="n">${f1(o.gf / o.n)}</td><td class="n">${f1(o.ga / o.n)}</td></tr>`;
    return TE.section(`El equipo con y sin ${n}`, `<table class="compact"><thead><tr><th></th><th class="n">PJ</th><th class="n">G–E–P</th><th class="n">Puntos</th><th class="n">Marca</th><th class="n">Encaja</th></tr></thead><tbody>${row('Con', a)}${row('Sin', b)}</tbody></table><p class="note">Medias por partido. ${Math.min(a.n, b.n) < 5 ? 'Son muy pocos partidos para sacar conclusiones, y' : 'Ojo:'} los rivales no son los mismos en unos y en otros.</p>`, { src: 'calc' });
  }

  function player(p) {
    const B = D.analysis.team_agg?.buckets || [], b = B.map((_, i) => p.minutes.filter(m => (m <= 10 ? 0 : m <= 20 ? 1 : m <= 30 ? 2 : m <= 40 ? 3 : 4) === i).length), mx = Math.max(1, ...b);
    const sanc = D.players.sanctions.filter(x => x.name === p.name && x.team === p.team), o = D.players.players.find(x => x.id === +S.cmp && x.id !== p.id);
    const line = (l, v) => `<div><dt>${l}</dt><dd>${v}</dd></div>`;
    const cmp = o ? `<table class="compact"><thead><tr><th></th><th class="n">${esc(TE.person(p.name))}</th><th class="n">${esc(TE.person(o.name))}</th></tr></thead><tbody>${[['Partidos', x => x.apps], ['Goles', x => x.goals], ['Goles por partido', x => f1(x.gpm)], ['Parte de los goles del equipo', x => pct(x.share)], ['Goles en los últimos cinco', x => x.last5_goals], ['Tarjetas', cards]].map(([l, v]) => `<tr><td>${l}</td><td class="n">${v(p)}</td><td class="n">${v(o)}</td></tr>`).join('')}</tbody></table>` : '';
    return `<p class="back"><a href="#/jugadores">Todos los jugadores</a></p><header class="team-h">${TE.shirt(p.dorsal, p.team, 'xl')}<div class="grow"><h1>${esc(TE.person(p.name))}</h1><p class="lede">${TE.teamLink(p.team)}${p.dorsal != null ? ` · dorsal ${p.dorsal}` : ''}</p></div></header>
      ${TE.cols(TE.section('Su temporada', `<p class="big"><b>${p.goals}</b><span>${p.goals === 1 ? 'gol' : 'goles'} en ${TE.plural(p.apps, 'partido', 'partidos')}</span></p><p class="stripline">${TE.strip(p)}<small>Consta en ${p.apps} de ${p.team_matches} actas de su equipo</small></p><dl class="lines">${line('Goles por partido', f1(p.gpm))}${line('Parte de los goles del equipo', pct(p.share))}${line('En los últimos cinco partidos', p.last5_goals)}${line('De penalti', p.pens)}${line('Amarillas y rojas', `${p.yellow} y ${p.red}`)}${p.team === TE.FOCUS ? '' : line(`Contra ${esc(TE.short(TE.FOCUS))}`, p.vs_focus.apps ? `${TE.plural(p.vs_focus.goals, 'gol', 'goles')} en ${TE.plural(p.vs_focus.apps, 'partido', 'partidos')}` : 'no ha jugado')}</dl>${p.apps < 3 ? '<p class="note">Muy pocos partidos para sacar conclusiones.</p>' : ''}`, { src: 'calc' }) + impact(p) + (p.goals ? TE.section('En qué minuto marca', `<ul class="bars">${B.map((l, i) => `<li><span>${l}</span><div><i style="width:${b[i] / mx * 100}%"></i></div><b>${b[i]}</b></li>`).join('')}</ul>`, { src: 'calc' }) : ''),
      TE.section('Partido a partido', `<table class="compact"><thead><tr><th class="n">J</th><th>Rival</th><th class="n">Res.</th><th class="n">Goles</th><th class="n">Tarj.</th></tr></thead><tbody>${p.log.slice().reverse().map(l => `<tr><td class="n">${l.j}</td><td>${TE.teamLink(l.opp)}${l.adm ? '<small>resultado administrativo</small>' : ''}</td><td class="n">${l.gf}–${l.ga}</td><td class="n"><b>${l.g || ''}</b></td><td class="n">${[l.y ? l.y + ' am.' : '', l.r ? 'roja' : ''].filter(Boolean).join('<br>')}</td></tr>`).join('')}</tbody></table>`, { src: 'off' }) + TE.section('Comparar', `${TE.pickBtn('pcmp', 'Comparar con', o ? `${TE.shirt(o.dorsal, o.team, 'sm')}<span>${esc(TE.person(o.name))}</span>` : '<span>Elegir otro jugador</span>')}${cmp}`) + (sanc.length ? TE.section('Sanciones', `<ul class="rows">${sanc.map(x => `<li><span class="grow">Jornada ${x.round}<small>${TE.ruling(x.text)}</small></span></li>`).join('')}</ul>`, { src: 'off' }) : ''))}`;
  }

  TE.views.players.after = function () {
    const refresh = () => { TE.$('#plist').innerHTML = list(); bind(); };
    const bind = () => { const a = TE.$('#pall'); if (a) a.addEventListener('click', () => { S.all = true; refresh(); }); };
    const on = (id, ev, fn) => { const el = TE.$(id); if (el) el.addEventListener(ev, () => fn(el.value)); };
    TE.on('#pteam', 'click', () => TE.sheet({ title: 'Elige un equipo', items: TE.teamItems(S.team, null, 'Toda la liga'), onPick: v => { S.team = v ? TE.teamBySlug(v) : ''; S.all = false; TE.render(true); TE.$('#pteam').focus(); } }));
    TE.onSeg('psort', k => { S.sort = k; TE.$$('#psort button').forEach(b => b.setAttribute('aria-pressed', b.dataset.k === k)); refresh(); });
    on('#pq', 'input', v => { S.q = v; refresh(); });
    TE.on('#pcmp', 'click', () => {
      const me = +location.hash.split('/')[2], mine = D.players.players.find(x => x.id === me);
      const xs = D.players.players.filter(x => x.id !== me && (x.goals || x.team === mine.team)).sort((x, y) => (y.team === mine.team) - (x.team === mine.team) || y.goals - x.goals);
      TE.sheet({ title: 'Comparar con…', search: 'Buscar por nombre o equipo', onPick: v => { S.cmp = v; TE.render(true); TE.$('#pcmp').focus(); },
        items: xs.map(x => ({ id: x.id, group: x.team === mine.team ? 'Su equipo' : 'Resto de la liga', text: TE.person(x.name) + ' ' + TE.short(x.team), on: +S.cmp === x.id, html: `${TE.shirt(x.dorsal, x.team)}<span class="grow"><b>${esc(TE.person(x.name))}</b><small>${esc(TE.short(x.team))}</small></span><span class="goals"><b>${x.goals}</b><small>${x.goals === 1 ? 'gol' : 'goles'}</small></span>` })) });
    });
    bind();
  };
})();
