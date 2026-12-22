/* INICIO — nuestro próximo partido y la clasificación. Nada más. */
(function () {
  const TE = window.TE, { D, esc, pct, ord } = TE;
  const res = s => s.gf > s.ga ? 'G' : s.gf < s.ga ? 'P' : 'E';

  /* El día que jugamos y el siguiente, si ya está el resultado, primero va cómo ha ido. */
  TE.views.home = function () {
    const nm = D.analysis.next_match, l = TE.lastOurs(), after = TE.phase() === 'after';
    const card = nm ? TE.hero(TE.match(nm.match.id), after ? null : l) : TE.empty('No hay más partidos programados.');
    const tile = (h, a, b) => `<a class="tile" href="#/${h}"><span>${a}</span><small>${b}</small></a>`;
    return `<h1 class="sr">Inicio</h1><div class="home"><div class="a">${after ? last(l) : ''}${card}</div><div class="b">${standings()}</div>
      <div class="c"><div class="tiles">${tile('liga/goleadores', 'Goleadores', 'los de toda la liga')}${tile('liga/sanciones', 'Sanciones', 'quién no puede jugar')}</div></div></div>`;
  };
  TE.views.home.after = function () { const nm = D.analysis.next_match; if (nm) TE.hero.after(TE.match(nm.match.id)); };

  // ------------------------------------------------------------ próximo partido
  const until = d => { const n = d ? TE.days(d) : null; return n == null ? '' : n < 0 ? 'Falta el resultado' : n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : `Faltan ${n} días`; };
  /* La tarjeta de un partido nuestro por jugar: en Inicio, con el último resultado debajo; en su previa, con el enlace al rival. */
  TE.hero = function (m, l, inside) {
    const s = TE.side(m, TE.FOCUS), t = x => `<div class="${x === TE.FOCUS ? 'us' : ''}">${TE.badge(x, 'lg')}<b>${esc(TE.short(x))}</b><small>${ord(TE.row(x).pos)}</small></div>`, x = l && TE.side(l, TE.FOCUS);
    return `<section class="hero next"><p class="kick">${m.id === D.analysis.next_match?.match.id ? 'Próximo partido · j' : 'J'}ornada ${m.round}</p>${until(m.date) ? `<p class="count">${until(m.date)}</p>` : ''}
      <div class="versus">${t(m.home)}<em>${m.time ? `<b>${m.time}</b>` : ''}${m.date ? TE.date(m.date) : 'Sin fecha'}</em>${t(m.away)}</div><p class="ven">${esc(m.venue || 'Campo por confirmar')}</p>
      ${m.fc ? TE.wdl(s, !s.home) : ''}
      <div class="actions"><a class="btn main" href="${inside ? TE.teamHref(s.opp) : `#/partido/${encodeURIComponent(m.id)}`}">${inside ? `Ficha de ${esc(TE.short(s.opp))}` : 'Ver la previa'}</a><button class="btn" type="button" id="share" aria-label="Compartir el partido">${TE.ico('share')}</button><button class="btn" type="button" id="ics" aria-label="Añadir nuestros partidos al calendario">${TE.ico('cal')}</button></div>
      ${l ? TE.matchLink(l, `<i class="f ${res(x)}">${res(x)}</i><span class="grow">Último: ${esc(TE.short(l.home))} ${l.hg}–${l.ag} ${esc(TE.short(l.away))}</span>${TE.report(l.id) ? TE.ico('right') : ''}`, 'lastl') : ''}</section>`;
  };
  TE.hero.after = m => { TE.on('#share', 'click', () => share(m)); TE.on('#ics', 'click', ics); };

  function last(m) {
    const s = TE.side(m, TE.FOCUS), sc = TE.scorersOf(m, TE.FOCUS), c = TE.oddsChange(m), r = res(s);
    return TE.section('Último partido', `<div class="lastm"><i class="f ${r}">${r}</i><span class="grow"><b>${esc(TE.short(m.home))} – ${esc(TE.short(m.away))}</b><small>Jornada ${m.round} · ${TE.date(m.date)}</small></span><strong>${m.hg}–${m.ag}</strong></div>
      ${sc.length ? `<ul class="scl">${sc.map(x => `<li>${TE.shirt(x.p.dorsal, TE.FOCUS, 'sm')}${esc(TE.person(x.p.name))}${x.n > 1 ? ` <b>×${x.n}</b>` : ''}</li>`).join('')}</ul>` : ''}
      ${c ? `<p class="foot">${pct(c[0]) === pct(c[1]) ? `Las opciones de ${TE.goalName()} siguen en el <b>${pct(c[1])}</b>` : `Las opciones de ${TE.goalName()} pasan del ${pct(c[0])} al <b>${pct(c[1])}</b>`} tras la jornada.</p>` : ''}
      ${TE.report(m.id) ? `<a class="go" href="#/partido/${encodeURIComponent(m.id)}">Ver el informe</a>` : ''}`, { src: 'off' });
  }

  // ------------------------------------------------------------ clasificación
  function standings() {
    const L = D.league, bad = L.integrity.mismatched_teams, sanc = L.standings.filter(s => s.sanction);
    return TE.section('Clasificación', TE.table([['PJ'], ['G', 1], ['E', 1], ['P', 1], ['Dif.'], ['Últimos cinco', 1], ['Puntos']],
      L.standings.map(s => [s.pos, s.team, [s.played, s.won, s.drawn, s.lost, TE.sign(s.gf - s.ga), TE.form(D.analysis.team_stats[s.team]?.form || []), `<b>${s.points}</b>`]]),
      `Jornada ${L.meta.last_round} de ${L.meta.rounds}. ${sanc.length ? `Con sanción de puntos: ${sanc.map(s => `${esc(TE.short(s.team))} ${TE.sign(s.sanction)}`).join(', ')}. ` : ''}${bad.length ? `Atención: nuestro recuento no cuadra con el oficial en ${bad.map(t => esc(TE.short(t))).join(', ')}.` : 'Comprobada con todos los resultados.'}`), { src: 'off' });
  }

  // ------------------------------------------------------------ compartir y calendario
  function share(m) {
    const s = TE.side(m, TE.FOCUS), r = TE.row(s.opp);
    TE.share([`*Jornada ${m.round}: ${TE.short(m.home)} – ${TE.short(m.away)}*`, `${TE.date(m.date, true)}${m.time ? ', ' + m.time : ''}`, m.venue || 'Campo por confirmar', '',
      `Son ${ord(r.pos)} con ${r.points} puntos.`, ...(m.fc ? [`Pronóstico: victoria ${s.txt[0]}, empate ${s.txt[1]}, derrota ${s.txt[2]}.`] : []),
      ...TE.reading(s.opp).slice(0, 3).map(x => `• ${x.txt} (${x.why})`), '', `${location.href.split('#')[0]}#/partido/${encodeURIComponent(m.id)}`].join('\n'));
  }

  /* Calendario con todos nuestros partidos pendientes que ya tienen fecha. */
  TE.icsText = function () {
    const e = s => String(s).replace(/([\\;,])/g, '\\$1'), stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, '');
    const ev = TE.ours().filter(m => m.date).map(m => {
      const d = m.date.replace(/-/g, ''), next = new Date(m.date + 'T12:00:00Z'); let when;
      if (m.time) {
        const [h, mi] = m.time.split(':').map(Number), hh = x => String(x).padStart(2, '0');
        when = [`DTSTART;TZID=Europe/Madrid:${d}T${hh(h)}${hh(mi)}00`, `DTEND;TZID=Europe/Madrid:${d}T${hh(h + 1)}${hh(mi)}00`];
      } else { next.setUTCDate(next.getUTCDate() + 1); when = [`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${next.toISOString().slice(0, 10).replace(/-/g, '')}`]; }
      return ['BEGIN:VEVENT', `UID:${m.id}@the-entes`, `DTSTAMP:${stamp}`, ...when, `SUMMARY:${e(TE.short(m.home) + ' – ' + TE.short(m.away))}`, `LOCATION:${e(m.venue || 'Por confirmar')}`, `DESCRIPTION:Jornada ${m.round}`, 'END:VEVENT'];
    });
    return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//THE ENTES//Calendario//ES', ...ev.flat(), 'END:VCALENDAR'].join('\r\n') + '\r\n';
  };
  function ics() {
    const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([TE.icsText()], { type: 'text/calendar' })); a.download = 'the-entes.ics'; a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }
})();
