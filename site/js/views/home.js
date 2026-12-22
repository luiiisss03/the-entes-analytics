/* INICIO — ¿qué toca esta semana y cómo vamos? */
(function () {
  const TE = window.TE, { D, esc, pct, f1, ord } = TE;

  TE.views.home = function () {
    const nm = D.analysis.next_match;
    return `<h1 class="sr">Inicio</h1>${nm ? hero(nm) : TE.empty('No hay más partidos programados.')}
      ${TE.cols(standing() + absences(nm), stake(nm) + (nm ? others(nm.match.round) : ''))}`;
  };

  function hero(nm) {
    const m = TE.match(nm.match.id), s = TE.side(m, TE.FOCUS);
    const t = x => `<div class="${x === TE.FOCUS ? 'us' : ''}"><b>${esc(TE.short(x))}</b><small>${ord(TE.row(x).pos)} · ${TE.row(x).points} puntos</small></div>`;
    return `<section class="hero">
      <p class="when">Jornada ${m.round} <span>${TE.date(m.date, true)}${m.time ? ', ' + m.time : ''}</span> <span>${esc(m.venue || 'Campo por confirmar')}</span></p>
      <div class="versus">${t(m.home)}<em>contra</em>${t(m.away)}</div>
      ${TE.wdl(s, !s.home)}
      <p class="proj" data-tip="Media de goles que el modelo da a cada equipo a partir de los resultados. No es un xG: la Federación no publica datos de tiros.">Goles proyectados: ${f1(s.xf)} nuestros y ${f1(s.xa)} suyos</p>
      <div class="actions"><a class="btn main" href="#/equipos/${TE.slug(s.opp)}">Analizar a ${esc(TE.short(s.opp))}</a>
        <button class="btn" type="button" id="share">Compartir</button><button class="btn" type="button" id="ics">Añadir al calendario</button></div>
    </section>`;
  }

  function standing() {
    const r = TE.row(TE.FOCUS), R = D.analysis.race, all = D.league.standings.filter(x => TE.teams().includes(x.team));
    const i = all.findIndex(x => x.team === TE.FOCUS), from = Math.max(0, Math.min(i - 2, all.length - 5));
    const gap = R.gap_podium > 0 ? `a ${TE.plural(R.gap_podium, 'punto', 'puntos')} del podio` : 'en puestos de podio';
    return TE.section('Cómo vamos', `<p class="big"><b>${ord(r.pos)}</b><span>${r.points} puntos, ${gap}${R.gap_leader > 0 ? ` y a ${R.gap_leader} del líder` : ''}</span></p>
      <p class="formline">${TE.form(D.analysis.team_stats[TE.FOCUS].form)} <span>últimos cinco</span></p>
      <table class="compact"><tbody>${all.slice(from, from + 5).map(x => `<tr class="${x.team === TE.FOCUS ? 'me' : ''}"><td class="pos">${x.pos}</td><td>${TE.teamLink(x.team)}</td><td class="n">${x.points}</td></tr>`).join('')}</tbody></table>
      <a class="go" href="#/liga">Clasificación completa</a>`, { src: 'off' });
  }

  function stake(nm) {
    const g = TE.goalKey(), now = TE.goalP(TE.pred(TE.FOCUS)), tg = D.analysis.race.targets[g + '_50'];
    const x = nm && TE.impact(nm.match.id), h = nm && nm.home;
    const win = x && x[`${g}_if_${h ? 'home' : 'away'}`], loss = x && x[`${g}_if_${h ? 'away' : 'home'}`];
    return TE.section('Qué nos jugamos', `<p class="big"><b>${pct(now)}</b><span>de acabar en ${TE.goalName() === 'podio' ? 'el podio' : 'lo más alto'}</span></p>
      ${win != null && loss != null ? `<dl class="ifs"><div><dt>Si ganamos</dt><dd>${pct(win)}</dd></div><div><dt>Si perdemos</dt><dd>${pct(loss)}</dd></div></dl>` : ''}
      ${tg ? `<p>Con <b>${tg} puntos</b> al final tendríamos la mitad de las opciones. Llevamos ${TE.row(TE.FOCUS).points}.</p>` : ''}
      <a class="go" href="#/carrera">Ver la carrera por el ${TE.goalName()}</a>`, { src: 'pred' });
  }

  function others(round) {
    const w = D.league.matches.filter(m => m.round === round && m.status === 'scheduled' && !TE.isUs(m)).map(TE.wish).filter(x => x && x.swing >= 0.005).sort((a, b) => b.swing - a.swing).slice(0, 3);
    if (!w.length) return '';
    return TE.section('A quién animar esta jornada', `<ul class="rows">${w.map(x => `<li><span class="grow">${esc(TE.short(x.m.home))} – ${esc(TE.short(x.m.away))}<small>Nos conviene: ${esc(x.txt)}</small></span><b class="score" data-tip="Diferencia entre el mejor y el peor resultado para nuestra probabilidad de ${TE.goalName()}">${TE.dec(x.swing * 100, 1)} pt</b></li>`).join('')}</ul>
      <p class="note">Puntos porcentuales de ${TE.goalName()} que nos jugamos en cada partido ajeno.</p>`, { src: 'pred' });
  }

  function absences(nm) {
    if (!D.players || !nm) return '';
    const list = t => { const s = TE.suspended(t); return `<h3>${esc(TE.short(t))}</h3>` + (s.length ? `<ul class="rows">${s.map(x => `<li><span class="grow">${esc(TE.person(x.name))}<small>${esc(x.text || '')}</small></span><b class="score">${x.pending_est}</b></li>`).join('')}</ul>` : TE.empty('Nadie con partidos pendientes.')); };
    return TE.section('Sancionados', list(TE.FOCUS) + list(nm.opponent) + '<p class="note">Partidos pendientes estimados: la Federación no publica cuáles se han cumplido.</p>', { src: 'calc' });
  }

  TE.views.home.after = function () {
    const nm = D.analysis.next_match; if (!nm) return;
    TE.$('#share').addEventListener('click', () => share(nm));
    TE.$('#ics').addEventListener('click', ics);
  };

  async function share(nm) {
    const m = TE.match(nm.match.id), s = TE.side(m, TE.FOCUS), r = TE.row(s.opp);
    const text = [`*Jornada ${m.round}: ${TE.short(m.home)} – ${TE.short(m.away)}*`, `${TE.date(m.date, true)}${m.time ? ', ' + m.time : ''}`, m.venue || 'Campo por confirmar', '',
      `Son ${ord(r.pos)} con ${r.points} puntos.`, `Pronóstico: victoria ${pct(s.win)}, empate ${pct(s.draw)}, derrota ${pct(s.loss)}.`,
      ...TE.reading(s.opp).slice(0, 3).map(x => `• ${x.txt} (${x.why})`), '', location.href.split('#')[0] + '#/equipos/' + TE.slug(s.opp)].join('\n');
    if (navigator.share) { try { await navigator.share({ text }); } catch (e) { /* cancelado por el usuario */ } } else window.open('https://wa.me/?text=' + encodeURIComponent(text), '_blank', 'noopener');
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
