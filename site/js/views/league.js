/* LIGA — todos los equipos, los goleadores, las jornadas y las sanciones. */
(function () {
  const TE = window.TE, { D, esc, f1 } = TE;
  const TABS = [['', 'Equipos'], ['goleadores', 'Goleadores'], ['jornadas', 'Jornadas'], ['sanciones', 'Sanciones']], S = { round: null };
  const pick = tab => TABS.some(([k]) => k === tab) ? tab : '';

  TE.views.league = function (tab) {
    const cur = pick(tab);
    return `<h1>Liga</h1>${TE.tabs('Secciones de la liga', 'liga', TABS, cur)}${{ '': teams, goleadores: TE.scorers, jornadas: rounds, sanciones }[cur]()}`;
  };
  TE.views.league.after = tab => {
    if (tab === 'goleadores') TE.scorers.after();
    if (tab === 'jornadas') TE.onRounds('rsel', r => { S.round = r; TE.render(true); TE.$(`#rsel [data-k="${r}"]`).focus({ preventScroll: true }); });
  };

  // ------------------------------------------------------------ equipos
  /* Cómo llega cada uno y cuánto marca y encaja: tres mejores en verde y tres peores en rojo. */
  function teams() {
    const L = D.league, ts = L.standings.filter(s => TE.teams().includes(s.team)), st = t => D.analysis.team_stats[t];
    const tone = (t, f, low) => { const v = f(t), xs = ts.map(s => f(s.team)), r = xs.filter(x => low ? x < v : x > v).length; return `<span class="${r < 3 ? 'up' : r >= xs.length - 3 ? 'down' : ''}">${f1(v)}</span>`; };
    const top = t => { const p = TE.players(t).slice().sort((a, b) => b.goals - a.goals)[0]; return p && p.goals ? `${esc(TE.person(p.name))} <b>${p.goals}</b>` : '–'; };
    return TE.section('Cómo llega cada equipo', TE.table([['Últimos 5', 'fm'], ['Marca', '', 'Goles a favor por partido'], ['Encaja', '', 'Goles en contra por partido'], ['Puntos', 'wide'], ['Tarjetas', 'wide', 'Tarjetas por partido'], ['Máximo goleador', 'wide']],
      ts.map(s => { const a = TE.agg(s.team); return [s.pos, s.team, [TE.form(st(s.team).form), tone(s.team, t => st(t).gf_pm), tone(s.team, t => st(t).ga_pm, true), s.points, a ? f1((a.yellow + a.red) / a.matches_with_acta) : '–', top(s.team)]]; })) +
      '<p class="note">Goles por partido. Toca un equipo para ver su plantilla, sus partidos y compararlo con otro.</p>', { src: 'calc' });
  }

  // ------------------------------------------------------------ jornadas
  function rounds() {
    const L = D.league, rs = [...new Set(L.matches.map(m => m.round))].sort((a, b) => a - b), today = D.analysis.next_match && TE.phase() !== 'after' ? D.analysis.next_match.match.round : L.meta.last_round;
    if (S.round == null || !rs.includes(S.round)) S.round = rs.includes(today) ? today : rs[rs.length - 1];
    const ms = L.matches.filter(m => m.round === S.round), by = new Map(), key = m => m.status === 'fixed' ? 'z' : [m.date || 'y', m.venue || ''].join('|');
    ms.sort((a, b) => key(a).localeCompare(key(b)) || (a.time || '99').localeCompare(b.time || '99')).forEach(m => { const k = key(m); if (!by.has(k)) by.set(k, []); by.get(k).push(m); });
    const why = m => m.status === 'void' ? 'Sin resultado oficial' : m.status === 'admin' ? 'Resultado administrativo' : m.admin_reason && m.status === 'scheduled' ? m.admin_reason : '';
    const line = m => {
      const open = m.fc && m.status === 'scheduled', w = open && !TE.isUs(m) && TE.wish(m), t = open && TE.pcts(m.fc.p), mx = open && Math.max(...m.fc.p), p = (i, c) => `<span class="p ${c} ${m.fc.p[i] === mx ? 'fav' : ''}"><span class="sr">${['Gana ' + esc(TE.short(m.home)), 'Empate, ', 'Gana ' + esc(TE.short(m.away))][i]} </span>${i === 1 ? 'X ' : ''}${t[i]}</span>`;
      const id = encodeURIComponent(m.id), s = m.hg != null ? (TE.report(m.id) ? `<a href="#/partido/${id}" aria-label="Informe: ${m.hg} a ${m.ag}">${m.hg}–${m.ag}</a>` : `${m.hg}–${m.ag}`) : TE.isUs(m) && open ? `<a href="#/partido/${id}" aria-label="Previa, a las ${m.time || 'hora por confirmar'}">${m.time || 'vs.'}</a>` : m.time || '–';
      return `<li class="${TE.isUs(m) ? 'me' : ''}"><a class="tmx h" href="${TE.teamHref(m.home)}">${esc(TE.short(m.home))}${TE.badge(m.home, 'sm')}</a><span class="s">${s}</span><a class="tmx" href="${TE.teamHref(m.away)}">${TE.badge(m.away, 'sm')}${esc(TE.short(m.away))}</a>
        ${open ? p(0, 'a') + p(1, 'x') + p(2, '') : ''}${why(m) ? `<small class="full">${esc(why(m))}</small>` : ''}${w ? `<small class="full want">Nos conviene que ${esc(w.txt)}</small>` : ''}</li>`;
    };
    const head = xs => xs[0].status === 'fixed' ? 'Contra el equipo retirado' : `${TE.date(xs[0].date, true)}${xs[0].venue ? ' · ' + TE.field(xs[0].venue) : ''}`;
    return `${TE.rounds('rsel', rs, S.round)}${TE.section(`Jornada ${S.round}`, `<div class="fx">${[...by.values()].map(xs => `<h3>${head(xs)}</h3><ul>${xs.map(line).join('')}</ul>`).join('')}</div>`, { src: ms.some(m => m.fc && m.status === 'scheduled') ? 'pred' : 'off' })}`;
  }

  // ------------------------------------------------------------ sanciones
  function sanciones() {
    const L = D.league, adm = L.matches.filter(m => m.status === 'admin' || m.status === 'void'), ret = L.teams.filter(t => t.retired);
    const pl = (D.players?.sanctions || []).slice().sort((a, b) => b.pending_est - a.pending_est || b.round - a.round), tb = L.meta.tiebreak;
    const cs = L.club_sanctions.filter(s => !/^\s*sin sanci/i.test(s.type)); // «Sin sanción. Reprogramar el partido» no es una sanción
    const names = { points: 'puntos', h2h_points: 'puntos entre los empatados', h2h_goal_diff: 'diferencia de goles entre ellos', goal_diff: 'diferencia de goles general', goals_for: 'goles a favor', fair_play: 'deportividad' };
    const who = xs => `<ul class="rows">${xs.map(x => { const p = TE.players(x.team).find(q => q.name === x.name); return `<li>${TE.shirt(p?.dorsal, x.team)}<span class="grow">${esc(TE.person(x.name))}<small class="b">${esc(TE.short(x.team))} · jornada ${x.round} · ${TE.ruling(x.text).replace(/\.$/, '')}</small></span>${x.pending_est > 0 ? `<b class="score">${TE.plural(x.pending_est, 'partido', 'partidos')}</b>` : ''}</li>`; }).join('')}</ul>`;
    const now = pl.filter(x => x.pending_est > 0), done = pl.filter(x => !(x.pending_est > 0));
    // el perdedor de un partido decidido en los despachos es el que no se presentó o el sancionado
    const why = m => { const t = esc(TE.short(m.hg < m.ag ? m.home : m.away)); return m.hg == null ? 'sin resultado oficial' : /incomparecencia/i.test(m.admin_reason || '') ? `no se presentó ${t}` : /retirado/i.test(m.admin_reason || '') ? `${t} se retiró` : `sanción a ${t}`; };
    const gone = new Set(ret.map(t => t.name)), off = xs => `<ul class="rows">${xs.map(m => `<li><span class="grow">${esc(TE.short(m.home))} – ${esc(TE.short(m.away))}<small class="b">Jornada ${m.round} · ${why(m)}</small></span><b class="score">${m.hg != null ? `${m.hg}–${m.ag}` : '–'}</b></li>`).join('')}</ul>`;
    const out = adm.filter(m => gone.has(m.home) || gone.has(m.away)), rest = adm.filter(m => !out.includes(m));
    const adms = (rest.length ? off(rest) : '') + (ret.length ? `<p class="note">${ret.map(t => esc(t.short)).join(', ')} se ha retirado: sus partidos se dan por ganados 3–0 al rival.</p>${out.length ? TE.more(`Sus ${out.length} partidos`, off(out)) : ''}` : '') + (adm.length ? '' : TE.empty('Ninguno.'));
    return TE.cols(TE.section('Quién no puede jugar', (now.length ? who(now) : TE.empty('Nadie con partidos pendientes.')) + '<p class="note">Partidos pendientes estimados: contamos los que ha jugado su equipo desde la sanción.</p>' + (done.length ? TE.more(done.length === 1 ? 'Una sanción ya cumplida' : `${done.length} sanciones ya cumplidas`, who(done)) : ''), { src: 'calc' }),
      TE.section('Sanciones a equipos', cs.length ? `<ul class="rows">${cs.map(s => `<li>${TE.badge(s.team, 'sm')}<details class="clip grow"><summary>${esc(TE.short(s.team))}<small class="b">Jornada ${s.round} · ${esc(s.type)}</small></summary></details></li>`).join('')}</ul><p class="note">Toca una para leerla entera.</p>` : TE.empty('Ninguna.'), { src: 'off' }) +
      TE.section('Partidos decididos en los despachos', adms, { src: 'off' }) +
      TE.more('Cómo se deshacen los empates', `<ol class="crit">${tb.order.map(k => `<li>${names[k] || k}</li>`).join('')}</ol>${tb.confirmed ? '' : '<p class="note"><b>Orden provisional.</b> No hemos localizado el reglamento. Los dos primeros criterios coinciden con las clasificaciones oficiales de cuatro temporadas; el resto es lo habitual en las ligas españolas.</p>'}`));
  }
})();
