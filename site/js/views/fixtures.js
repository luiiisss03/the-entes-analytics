/* PARTIDOS — los que nos quedan, los que hemos jugado y el calendario de toda la liga. */
(function () {
  const TE = window.TE, { D, esc } = TE;
  const S = { round: null };
  const TABS = [['', 'Próximos'], ['jugados', 'Jugados'], ['liga', 'Toda la liga']], opp = m => m.home === TE.FOCUS ? m.away : m.home;

  TE.views.fixtures = function (tab) {
    const cur = TABS.some(([k]) => k === tab) ? tab : '';
    return `<h1>Partidos</h1>${TE.tabs('Secciones de los partidos', 'partidos', TABS, cur)}${{ '': next, jugados: played, liga: calendar }[cur]()}`;
  };
  TE.views.fixtures.after = function () { TE.onRounds('rsel', r => { S.round = r; TE.render(true); TE.$(`#rsel [data-k="${r}"]`).focus({ preventScroll: true }); }); };

  const row = (m, right, note) => `<li>${m.status === 'scheduled' || TE.report(m.id) ? `<a class="rowlink" href="#/partido/${encodeURIComponent(m.id)}">` : '<div class="rowlink">'}${TE.badge(opp(m))}<span class="grow">${esc(TE.short(opp(m)))}<small>${[`Jornada ${m.round}`, note].filter(Boolean).join(' · ')}</small></span>${right}${m.status === 'scheduled' || TE.report(m.id) ? '</a>' : '</div>'}</li>`;
  function next() {
    const ms = D.league.matches.filter(m => TE.isUs(m) && (m.status === 'scheduled' || (m.status === 'fixed' && m.round > D.league.meta.last_round))).sort((a, b) => a.round - b.round);
    const li = xs => `<ul class="rows">${xs.map(m => m.status === 'fixed' ? row(m, `<span class="goals"><b>3</b><small>puntos</small></span>`, 'equipo retirado') : row(m, m.fc ? `<span class="goals"><b>${TE.side(m, TE.FOCUS).txt[0]}</b><small>de ganar</small></span>` : '', `${TE.date(m.date)}${m.time ? ', ' + m.time : ''}`)).join('')}</ul>`;
    return TE.section('Los que nos quedan', ms.length ? `${li(ms.slice(0, 6))}${ms.length > 6 ? TE.more(ms.length === 7 ? 'El otro partido' : `Los otros ${ms.length - 6} partidos`, li(ms.slice(6))) : ''}<p class="note">Toca un partido para ver su previa.</p>` : TE.empty('No quedan partidos.'), { src: 'pred' });
  }
  function played() {
    const ms = D.league.matches.filter(m => TE.isUs(m) && m.hg != null && m.status !== 'fixed').sort((a, b) => b.round - a.round);
    return TE.section('Los que hemos jugado', ms.length ? `<ul class="rows">${ms.map(m => { const s = TE.side(m, TE.FOCUS), r = s.gf > s.ga ? 'G' : s.gf < s.ga ? 'P' : 'E'; return row(m, `<b class="score">${s.gf}–${s.ga}</b><i class="f ${r}">${r}</i>`, m.status === 'admin' ? 'resultado administrativo' : TE.date(m.date)); }).join('')}</ul><p class="note">Primero nuestros goles. Toca un partido para ver su informe.</p>` : TE.empty('Todavía no hemos jugado ninguno.'), { src: 'off' });
  }

  // ------------------------------------------------------------ toda la liga
  function odds(m) {
    const t = TE.pcts(m.fc.p), mx = Math.max(...m.fc.p);
    return `<div class="odds" role="img" aria-label="Gana ${esc(TE.short(m.home))} ${t[0]}, empate ${t[1]}, gana ${esc(TE.short(m.away))} ${t[2]}"><div>${m.fc.p.map(p => `<i style="flex:${p}" class="${p === mx ? 'fav' : ''}"></i>`).join('')}</div>${t.map((x, i) => `<span class="${m.fc.p[i] === mx ? 'fav' : ''}">${i === 1 ? 'Empate ' : ''}<b>${x}</b></span>`).join('')}</div>`;
  }
  function calendar() {
    const L = D.league, rs = [...new Set(L.matches.map(m => m.round))].sort((a, b) => a - b), today = D.analysis.next_match && TE.phase() !== 'after' ? D.analysis.next_match.match.round : L.meta.last_round;
    if (S.round == null) S.round = rs.includes(today) ? today : rs[rs.length - 1];
    const ms = L.matches.filter(m => m.round === S.round).sort((a, b) => ((a.date || '9') + (a.time || '99')).localeCompare((b.date || '9') + (b.time || '99')));
    const why = m => m.status === 'fixed' ? 'Rival retirado' : m.status === 'void' ? 'Sin resultado oficial' : m.status === 'admin' ? 'Resultado administrativo' : m.admin_reason && m.status === 'scheduled' ? m.admin_reason : '';
    const line = m => {
      const w = m.status === 'scheduled' && !TE.isUs(m) && TE.wish(m), open = m.fc && m.status === 'scheduled';
      return `<li class="fx ${TE.isUs(m) ? 'me' : ''}"><a class="h team" href="${TE.teamHref(m.home)}">${esc(TE.short(m.home))}${TE.badge(m.home, 'sm')}</a><b class="s">${m.hg != null ? (TE.report(m.id) ? `<a href="#/partido/${encodeURIComponent(m.id)}" aria-label="Informe: ${m.hg} a ${m.ag}">${m.hg}–${m.ag}</a>` : `${m.hg}–${m.ag}`) : m.time || '–'}</b><a class="team" href="${TE.teamHref(m.away)}">${TE.badge(m.away, 'sm')}${esc(TE.short(m.away))}</a>
      <small>${[TE.date(m.date), m.venue && esc(m.venue), esc(why(m))].filter(Boolean).join(' · ')}</small>${open ? odds(m) : ''}${w ? `<small class="want">Nos conviene que ${esc(w.txt)}</small>` : ''}</li>`;
    };
    return `${TE.rounds('rsel', rs, S.round)}<ul class="fixtures">${ms.map(line).join('')}</ul>${ms.some(m => m.fc && m.status === 'scheduled') ? '<p class="note">Bajo cada partido, lo que da el modelo a la victoria de cada equipo y al empate.</p>' : ms.some(m => TE.report(m.id)) ? '<p class="note">Toca un marcador para ver el informe del partido.</p>' : ''}`;
  }
})();
