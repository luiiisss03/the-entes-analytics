/* INICIO — nuestro próximo partido y la clasificación. Debajo, nuestras opciones y lo que viene después. */
(function () {
  const TE = window.TE, { D, esc, ord } = TE;

  /* El día que jugamos y el siguiente, si ya está el resultado, primero va cómo ha ido. */
  TE.views.home = function () {
    const nm = D.analysis.next_match, m = nm && TE.match(nm.match.id), l = TE.lastOurs(), after = TE.phase() === 'after', later = TE.ours().filter(x => !m || x.id !== m.id).slice(0, 4);
    return `<h1 class="sr">Inicio</h1><div class="home"><div class="stack">${changed(m)}${after ? TE.mc(l, { kick: 'Último partido', act: 'done' }) : ''}
        ${m ? TE.mc(m, { act: 'next', last: after ? null : l }) : TE.section('Próximo partido', TE.empty('No hay más partidos programados.'))}</div>
      <div class="b">${standings()}</div>
      <div class="stack">${TE.section('Hasta dónde podemos llegar', TE.aims(), { src: 'pred' })}${later.length ? TE.section('Después', TE.games(later, TE.FOCUS), { side: '<a class="go" href="#/partidos">Ver todos</a>' }) : ''}</div></div>`;
  };
  TE.views.home.after = function () { const nm = D.analysis.next_match; if (nm) TE.mc.after(TE.match(nm.match.id)); };

  /* La Federación ha movido nuestro próximo partido en la última semana. */
  function changed(m) {
    const xs = (D.status?.changes || []).filter(c => c.kind === 'horario' && m && c.msg && c.msg.startsWith(`J${m.round} `) && c.msg.includes(TE.short(TE.FOCUS)) && (TE.now() - new Date(c.at)) / 864e5 < 7);
    return xs.length ? `<p class="notice" role="status"><b>Ojo, cambio de horario o de campo.</b> Jugamos el ${TE.date(m.date, true)}${m.time ? ` a las ${m.time}` : ''} en ${TE.field(m.venue)}.</p>` : '';
  }

  // ------------------------------------------------------------ clasificación
  function standings() {
    const L = D.league, bad = L.integrity.mismatched_teams, sanc = L.standings.filter(s => s.sanction);
    const note = [sanc.length ? `Con sanción de puntos: ${sanc.map(s => `${esc(TE.short(s.team))} (${TE.sign(s.sanction)})`).join(', ')}.` : '', bad.length ? `Atención: nuestro recuento no cuadra con el oficial en ${bad.map(t => esc(TE.short(t))).join(', ')}.` : ''].filter(Boolean).join(' ');
    return TE.section('Clasificación', TE.table([['PJ', '', 'Partidos jugados'], ['G', 'wide', 'Ganados'], ['E', 'wide', 'Empatados'], ['P', 'wide', 'Perdidos'], ['Dif.', '', 'Diferencia de goles'], ['Últimos 5', 'wide'], ['Pts', '', 'Puntos']],
      L.standings.map(s => [s.pos, s.team, [s.played, s.won, s.drawn, s.lost, TE.sign(s.gf - s.ga), TE.form(D.analysis.team_stats[s.team]?.form || []), `<b>${s.points}</b>`]]), { moved: true }) + (note ? `<p class="note">${note}</p>` : ''), { side: `<span class="src" data-tip="Dato publicado por la Federación">Jornada ${L.meta.last_round} de ${L.meta.rounds} · Oficial</span>` });
  }

  // ------------------------------------------------------------ compartir y calendario
  TE.shareNext = function (m) {
    const s = TE.side(m, TE.FOCUS), r = TE.row(s.opp);
    TE.share([`*Jornada ${m.round}: ${TE.short(m.home)} – ${TE.short(m.away)}*`, `${TE.date(m.date, true)}${m.time ? ', ' + m.time : ''}`, m.venue || 'Campo por confirmar', '',
      `Son ${ord(r.pos)} con ${r.points} puntos.`, ...(m.fc ? [`Pronóstico: victoria ${s.txt[0]}, empate ${s.txt[1]}, derrota ${s.txt[2]}.`] : []),
      ...TE.reading(s.opp).slice(0, 3).map(x => `• ${x.txt} (${x.why})`), '', `${location.href.split('#')[0]}#/partido/${encodeURIComponent(m.id)}`].join('\n'));
  };

  /* Suscribirse (el fichero lo publica la actualización diaria y cambia solo) o bajar una copia de hoy. */
  TE.calendar = function () {
    const path = D.league.meta.calendar; if (!path) return ics();
    const feed = new URL(path, location.href.split('#')[0]).href.replace(/^https?:/, 'webcal:'), opt = (id, a, b) => ({ id, text: a, html: `<span class="grow"><b>${a}</b><small>${b}</small></span>${TE.ico('right')}` });
    TE.sheet({ title: 'Nuestros partidos en tu calendario', onPick: id => { if (id === 'copy') ics(); else if (id === 'google') window.open('https://calendar.google.com/calendar/r?cid=' + encodeURIComponent(feed), '_blank', 'noopener'); else location.href = feed; },
      items: [opt('feed', 'iPhone, Mac u Outlook', 'Te suscribes una vez y los cambios de hora o de campo llegan solos'), opt('google', 'Google Calendar', 'También se actualiza solo. Hazlo desde el navegador de un ordenador'), opt('copy', 'Descargar una copia', 'Con los partidos tal y como están hoy')] });
  };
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
