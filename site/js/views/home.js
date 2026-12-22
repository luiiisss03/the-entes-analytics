/* INICIO — ¿qué toca esta semana y cómo vamos? */
(function () {
  const TE = window.TE, { D, esc, pct, f1, ord } = TE;

  /* La portada cambia con la semana: antes, el partido; el día de partido, la jornada; después, cómo ha ido. */
  TE.views.home = function () {
    const nm = D.analysis.next_match, m = TE.lastOurs(), ph = TE.phase(), h1 = '<h1 class="sr">Inicio</h1>', next = nm ? hero(nm) : TE.empty('No hay más partidos programados.');
    if (ph === 'after') return `${h1}${last(m)}${TE.cols(state(nm), jornada(m.round, 'El resto de la jornada'))}${next}${TE.cols(others(nm), absences(nm))}`;
    if (ph === 'matchday') return `${h1}${next}${TE.cols(jornada(nm.match.round, 'Los otros partidos de la jornada') + others(nm), state(nm) + absences(nm))}`;
    return `${h1}${next}${TE.cols(state(nm), others(nm) + lastFold(m) + absences(nm))}`;
  };
  const until = d => { const n = d ? TE.days(d) : null; return n == null ? '' : n < 0 ? 'Falta el resultado' : n === 0 ? 'Hoy' : n === 1 ? 'Mañana' : `Faltan ${n} días`; };

  function report(m) {
    const s = TE.side(m, TE.FOCUS), sc = TE.scorersOf(m, TE.FOCUS), c = TE.oddsChange(m), r = s.gf > s.ga ? 'G' : s.gf < s.ga ? 'P' : 'E';
    return `<div class="lastm"><i class="f ${r}">${r}</i><span class="grow"><b>${esc(TE.short(m.home))} – ${esc(TE.short(m.away))}</b><small>Jornada ${m.round} · ${TE.date(m.date)}</small></span><strong>${m.hg}–${m.ag}</strong></div>
      ${sc.length ? `<ul class="scl">${sc.map(x => `<li>${TE.shirt(x.p.dorsal, TE.FOCUS, 'sm')}${esc(TE.person(x.p.name))}${x.n > 1 ? ` <b>×${x.n}</b>` : ''}</li>`).join('')}</ul>` : ''}
      ${c ? `<p class="foot">${pct(c[0]) === pct(c[1]) ? `Las opciones de ${TE.goalName()} siguieron en el <b>${pct(c[1])}</b>` : `Las opciones de ${TE.goalName()} pasaron del ${pct(c[0])} al <b>${pct(c[1])}</b>`} esa jornada.</p>` : ''}
      ${TE.report(m.id) ? `<a class="go" href="#/partido/${encodeURIComponent(m.id)}">Ver el informe</a>` : ''}`;
  }
  const last = m => TE.section('Último partido', report(m), { src: 'off', cls: 'wide' });
  function lastFold(m) {
    if (!m) return '';
    const s = TE.side(m, TE.FOCUS);
    return TE.fold('Último partido', `${s.gf > s.ga ? 'Ganamos' : s.gf < s.ga ? 'Perdimos' : 'Empatamos'} ${s.gf}–${s.ga}`, report(m), { src: 'off' });
  }

  /* Los demás partidos de una jornada: marcador si ya está publicado y, si no, la hora y lo que nos conviene. */
  function jornada(round, title) {
    const ms = D.league.matches.filter(m => m.round === round && !TE.isUs(m) && m.status !== 'fixed').sort((a, b) => ((a.date || '9') + (a.time || '99')).localeCompare((b.date || '9') + (b.time || '99')));
    if (!ms.length) return '';
    const row = m => {
      const w = m.status === 'scheduled' && TE.wish(m), far = m.date && m.date !== ms[0].date ? TE.date(m.date) : '';
      const sub = [far, w ? `nos conviene que ${esc(w.txt)}` : m.status === 'admin' ? 'resultado administrativo' : ''].filter(Boolean).join(' · ');
      return `<li>${TE.matchLink(m, `<span class="grow">${esc(TE.short(m.home))} – ${esc(TE.short(m.away))}${sub ? `<small>${sub}</small>` : ''}</span><b class="score ${m.hg == null ? 'mut' : ''}">${m.hg != null ? `${m.hg}–${m.ag}` : m.time || 'sin hora'}</b>${TE.report(m.id) ? TE.ico('right') : ''}`, 'rowlink')}</li>`;
    };
    const wait = ms.some(m => m.hg == null);
    return TE.section(title, `<ul class="rows">${ms.map(row).join('')}</ul>${wait ? '<p class="note">Los resultados aparecen cuando la Federación los publica. Los domingos se comprueba cada hora.</p>' : ''}`, { src: 'off' });
  }

  function hero(nm) {
    const m = TE.match(nm.match.id), s = TE.side(m, TE.FOCUS);
    const t = x => `<div class="${x === TE.FOCUS ? 'us' : ''}">${TE.badge(x, 'lg')}<b>${esc(TE.short(x))}</b><small>${ord(TE.row(x).pos)} · ${TE.row(x).points} puntos</small></div>`;
    return `<section class="hero">
      ${until(m.date) ? `<p class="count">${until(m.date)}</p>` : ''}<p class="when">Jornada ${m.round} <span>${TE.date(m.date, true)}${m.time ? ', ' + m.time : ''}</span> <span>${esc(m.venue || 'Campo por confirmar')}</span></p>
      <div class="versus">${t(m.home)}<em>contra</em>${t(m.away)}</div>
      ${TE.wdl(s, !s.home)}
      <p class="proj" data-tip="Media de goles que el modelo da a cada equipo a partir de los resultados. No es un xG: la Federación no publica datos de tiros.">Goles proyectados: ${f1(s.xf)} nuestros y ${f1(s.xa)} suyos</p>
      <div class="actions"><a class="btn main" href="#/equipos/${TE.slug(s.opp)}">Analizar a ${esc(TE.short(s.opp))}</a>
        <button class="btn" type="button" id="share">${TE.ico('share')}Compartir</button><button class="btn" type="button" id="ics">${TE.ico('cal')}<span class="sr">Añadir al </span>Calendario</button></div>
    </section>`;
  }

  /* Puesto y opciones de un vistazo, con los equipos que tenemos alrededor. */
  function state(nm) {
    const r = TE.row(TE.FOCUS), R = D.analysis.race, all = D.league.standings.filter(x => TE.teams().includes(x.team)), n = TE.wide() ? 5 : 3;
    const i = all.findIndex(x => x.team === TE.FOCUS), from = Math.max(0, Math.min(i - (n >> 1), all.length - n)), g = TE.goalKey();
    const gap = R.gap_podium > 0 ? `a ${R.gap_podium} del podio` : 'en puestos de podio';
    const x = nm && TE.impact(nm.match.id), h = nm && nm.home, win = x && x[`${g}_if_${h ? 'home' : 'away'}`], loss = x && x[`${g}_if_${h ? 'away' : 'home'}`];
    const tile = (href, big, l, sub, src) => `<a class="tile" href="${href}"><b>${big}</b><span>${l}</span><small>${sub}</small>${TE.src(src)}</a>`;
    return TE.section('Cómo vamos', `<div class="tiles">${tile('#/liga', ord(r.pos), `con ${r.points} puntos`, gap, 'off')}${tile('#/carrera', pct(TE.goalP(TE.pred(TE.FOCUS))), g === 'title' ? 'de ser campeones' : 'de acabar en el podio', win != null && loss != null ? `${pct(win)} si ganamos el próximo, ${pct(loss)} si perdemos` : 'ver qué necesitamos', 'pred')}</div>
      <p class="formline">${TE.form(D.analysis.team_stats[TE.FOCUS].form)} <span>últimos cinco</span></p>
      <table class="compact"><tbody>${all.slice(from, from + n).map(x => `<tr class="${x.team === TE.FOCUS ? 'me' : ''}"><td class="pos">${x.pos}</td><td>${TE.teamLink(x.team)}</td><td class="n">${x.points}</td></tr>`).join('')}</tbody></table>`);
  }

  function others(nm) {
    const w = nm ? TE.wishes(D.league.matches.filter(m => m.round === nm.match.round), 3) : []; if (!w.length) return '';
    const d = TE.match(nm.match.id).date;
    return TE.fold('A quién animar', TE.plural(w.length, 'partido', 'partidos'), `<ul class="rows">${w.map(x => TE.wishRow(x)).join('')}</ul>
      <p class="note">A la derecha, nuestras opciones de ${TE.goalName()} hoy y si ocurre.</p>`, { src: 'pred', open: d && TE.days(d) <= 3 });
  }

  function absences(nm) {
    if (!D.players || !nm) return '';
    const n = TE.suspended(TE.FOCUS).length + TE.suspended(nm.opponent).length;
    const list = t => { const s = TE.suspended(t); return `<h3>${esc(TE.short(t))}</h3>` + (s.length ? `<ul class="rows">${s.map(x => `<li>${TE.shirt((TE.players(t).find(p => p.name === x.name) || {}).dorsal, t)}<span class="grow">${esc(TE.person(x.name))}<small>${TE.ruling(x.text)}</small></span><b class="score">${TE.plural(x.pending_est, 'partido', 'partidos')}</b></li>`).join('')}</ul>` : TE.empty('Nadie con partidos pendientes.')); };
    return TE.fold('Sancionados', n ? TE.plural(n, 'jugador', 'jugadores') : 'Nadie', list(TE.FOCUS) + list(nm.opponent) + '<p class="note">Partidos pendientes estimados: la Federación no publica cuáles se han cumplido.</p>', { src: 'calc' });
  }

  TE.views.home.after = function () {
    const nm = D.analysis.next_match; if (!nm) return;
    TE.$('#share').addEventListener('click', () => share(nm));
    TE.$('#ics').addEventListener('click', ics);
  };

  function share(nm) {
    const m = TE.match(nm.match.id), s = TE.side(m, TE.FOCUS), r = TE.row(s.opp);
    const text = [`*Jornada ${m.round}: ${TE.short(m.home)} – ${TE.short(m.away)}*`, `${TE.date(m.date, true)}${m.time ? ', ' + m.time : ''}`, m.venue || 'Campo por confirmar', '',
      `Son ${ord(r.pos)} con ${r.points} puntos.`, `Pronóstico: victoria ${s.txt[0]}, empate ${s.txt[1]}, derrota ${s.txt[2]}.`,
      ...TE.reading(s.opp).slice(0, 3).map(x => `• ${x.txt} (${x.why})`), '', location.href.split('#')[0] + '#/equipos/' + TE.slug(s.opp)].join('\n');
    TE.share(text);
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
