/* SIMULADOR — ¿y si…? Fija resultados y mira cómo cambia el final de liga. */
(function () {
  const TE = window.TE, { D, C, esc, pct, f1, ord } = TE;
  const N = 20000, KEY = 'entes-escenarios';
  const S = { forced: {}, done: {}, last: null, base: null, round: null, running: false, error: '', saved: [] };
  try { S.saved = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { S.saved = []; }
  let worker, timer;

  /* El navegador hace menos simulaciones que la predicción publicada y su punto de partida bailaba un punto respecto a
     las demás pantallas. Se corrige con la proporción entre ambas: sin fijar nada sale exactamente la cifra publicada, y
     con resultados fijados solo se ve el efecto de fijarlos. */
  TE.align = function (r, raw) {
    const total = a => a.reduce((x, y) => x + y, 0);
    const table = r.table.map(x => {
      const o = TE.pred(x.team), b = raw.table.find(y => y.team === x.team); if (!o || !b) return x;
      let p = r === raw ? o.pos_probs.slice() : x.pos_probs.map((v, i) => b.pos_probs[i] * N >= 50 ? v * o.pos_probs[i] / b.pos_probs[i] : v);
      const s = total(p); p = p.map(v => v / s);
      return { ...x, pos_probs: p, p_title: p[0], p_podium: p[0] + p[1] + p[2], exp_pos: total(p.map((v, i) => v * (i + 1))), exp_pts: x.exp_pts + o.exp_pts - b.exp_pts };
    }).sort((a, b) => a.exp_pos - b.exp_pos);
    return { ...r, table };
  };

  const pending = () => D.league.matches.filter(m => m.status === 'scheduled' && m.fc);
  const count = () => Object.keys(S.forced).length;

  /* Un escenario cabe en un enlace: jornada y equipos de cada partido con su resultado (0 local, 1 empate, 2 visitante). */
  TE.packSim = forced => Object.entries(forced).map(([id, v]) => id.slice(5) + v).join('~');
  TE.unpackSim = code => {
    const by = Object.fromEntries(pending().map(m => [m.id.slice(5), m.id])), forced = {}; let lost = 0;
    String(code).split('~').filter(Boolean).forEach(x => { const id = by[x.slice(0, -1)], v = +x.slice(-1); if (id && [0, 1, 2].includes(v)) forced[id] = v; else lost++; });
    return { forced, lost };
  };

  TE.views.sim = function (code) {
    if (S.at !== D.league.meta.generated_at) { S.at = D.league.meta.generated_at; S.base = S.last = S.raw = null; S.done = {}; } // han llegado datos nuevos
    if (code) {
      const x = TE.unpackSim(code), n = Object.keys(x.forced).length; S.forced = x.forced; S.stale = true;
      S.note = !n ? 'Los partidos de este enlace ya se han jugado.' : `Escenario recibido: ${TE.plural(n, 'resultado fijado', 'resultados fijados')}.${x.lost ? ` ${x.lost === 1 ? 'Otro ya se ha jugado' : `Otros ${x.lost} ya se han jugado`}.` : ''}`;
    }
    // los partidos guardados que ya se han jugado dejan de poder fijarse
    const ids = new Set(pending().map(m => m.id)); Object.keys(S.forced).forEach(id => { if (!ids.has(id)) delete S.forced[id]; });
    const rounds = [...new Set(pending().filter(m => !TE.isUs(m)).map(m => m.round))].sort((a, b) => a - b);
    if (!rounds.includes(S.round)) S.round = rounds.find(r => r > D.league.meta.last_round) || rounds[0]; // los aplazados quedan a la izquierda
    const ours = TE.ours().filter(m => m.fc), near = ours.slice(0, 5), far = ours.slice(5);
    const head = '<p class="pickhd" aria-hidden="true"><span>Rival</span><span><span>Ganar</span><span>Empatar</span><span>Perder</span></span></p>';
    return `${S.note ? `<p class="notice" role="status">${S.note}</p>` : ''}<div class="sim"><div class="sim-in">
        <div class="tools"><button class="btn" type="button" data-pre="fav">Ganar de favoritos</button><button class="btn" type="button" data-pre="next">Ganar 5 próximos</button><button class="btn" type="button" data-pre="none">Borrar</button></div>
        ${TE.section('¿Qué pasa si…? Nuestros partidos', `${head}<div class="picks">${near.map(pick).join('')}</div>${far.length ? TE.more(far.length === 1 ? 'El otro partido' : `Los otros ${far.length} partidos`, `<div class="picks">${far.map(pick).join('')}</div>`) : ''}`)}
        ${rounds.length ? TE.section('Partidos de los demás', `${TE.rounds('sround', rounds, S.round)}<div class="picks" id="others">${others()}</div>`) : ''}
      </div><aside class="sim-out" aria-live="polite" id="sout">${out()}</aside></div><button class="simbar" type="button" id="sbar">${bar()}</button>`;
  };
  const others = () => pending().filter(m => !TE.isUs(m) && m.round === S.round).map(pick).join('');

  /* Los nuestros: ganar, empatar o perder. Los demás: se toca al que gana, o la X. */
  function pick(m) {
    const on = v => `type="button" data-o="${v}" aria-pressed="${S.forced[m.id] === v}"`; // valor interno 0/1/2 = local/empate/visitante
    if (TE.isUs(m)) {
      const s = TE.side(m, TE.FOCUS), name = esc(TE.short(s.opp)), o = [[s.home ? 0 : 2, 'Ganar', s.txt[0]], [1, 'Empatar', s.txt[1]], [s.home ? 2 : 0, 'Perder', s.txt[2]]];
      return `<div class="pickrow"><span class="who">${TE.badge(s.opp, 'sm')}<span>${name} <small>J${m.round}</small></span></span><div class="seg" role="group" aria-label="${name}, jornada ${m.round}" data-mid="${m.id}">${o.map(([v, l, p]) => `<button ${on(v)}><span class="sr">${l}, </span>${p}</button>`).join('')}</div></div>`;
    }
    const t = TE.pcts(m.fc.p), h = esc(TE.short(m.home)), a = esc(TE.short(m.away));
    return `<div class="pickrow all"><div class="seg" role="group" aria-label="${h} – ${a}, jornada ${m.round}" data-mid="${m.id}"><button ${on(0)}><span class="sr">Gana </span>${h}<small>${t[0]}</small></button><button ${on(1)}>X<small>${t[1]}</small></button><button ${on(2)}><span class="sr">Gana </span>${a}<small>${t[2]}</small></button></div></div>`;
  }

  function out() {
    if (S.error) return `<p class="error"><b>No se ha podido simular.</b> ${esc(S.error)}</p><button class="btn" type="button" id="retry">Reintentar</button>`;
    const r = S.last, b = S.base, g = TE.goalName();
    const busy = S.running ? `<div class="busy"><i id="sprog"></i></div><button class="btn" type="button" id="cancel">Cancelar</button>` : '';
    if (!r || !b) return `<h2>Resultado</h2><p class="empty">${S.running ? 'Simulando…' : 'Simulación cancelada.'}</p>${busy || '<button class="btn" type="button" id="retry">Simular</button>'}`;
    const me = r.table.find(x => x.team === TE.FOCUS), ba = b.table.find(x => x.team === TE.FOCUS), n = count();
    const delta = (x, y, u, d) => { const v = x - y, t = TE.dec(Math.abs(v), d); if (!n || +t.replace(',', '.') === 0) return ''; return `<span class="${v > 0 ? 'up' : 'down'}">${v > 0 ? '▲' : '▼'} ${t}${u}</span>`; };
    const was = (x, y) => n && TE.prob(x) !== TE.prob(y) ? `<span class="${x > y ? 'up' : 'down'}">antes ${TE.prob(y)}</span>` : '';
    const line = (l, v, d) => `<div><dt>${l}</dt><dd>${v} ${d}</dd></div>`;
    const mx = Math.max(...me.pos_probs, ...ba.pos_probs), bars = TE.wholePos(me), bars0 = TE.wholePos(ba);
    return `<h2>${n ? `Con ${TE.plural(n, 'resultado fijado', 'resultados fijados')}` : 'Tal y como está la liga'}</h2>
      <p class="big"><b>${TE.prob(TE.goalP(me))}</b><span>de opciones de ${g}</span>${was(TE.goalP(me), TE.goalP(ba))}</p>
      <dl class="lines">${['title', 'podium', 'top5'].filter(k => k !== TE.goalKey()).map(k => line(TE.GOALS[k].name, TE.prob(TE.goalP(me, k)), was(TE.goalP(me, k), TE.goalP(ba, k)))).join('')}${line('Puntos finales', f1(me.exp_pts), delta(me.exp_pts, ba.exp_pts, '', 1))}${line('Puesto medio', f1(me.exp_pos), n && Math.abs(me.exp_pos - ba.exp_pos) >= 0.05 ? `<span class="${me.exp_pos < ba.exp_pos ? 'up' : 'down'}">antes ${f1(ba.exp_pos)}</span>` : '')}</dl>
      <h3>Puesto final</h3><div class="poshist" role="img" aria-label="Puesto más probable: ${ord(me.pos_probs.indexOf(Math.max(...me.pos_probs)) + 1)}">${me.pos_probs.map((p, i) => `<div data-tip="${ord(i + 1)}: ${bars[i] || p <= 0 ? bars[i] : '<1'} %${n ? `<br>Sin fijar nada: ${bars0[i] || ba.pos_probs[i] <= 0 ? bars0[i] : '<1'} %` : ''}"><span>${bars[i] || ''}</span><i class="${i < 3 ? 'pod' : ''}" style="height:${p / mx * 56}px"></i><b>${i + 1}</b></div>`).join('')}</div>
      <p class="note">Probabilidad en %. En dorado, el top 3.${n ? ' Puede salir algo menos que en «Claves»: allí ganar cuenta además como señal de que somos mejores.' : ''}</p>
      ${busy}
      ${movers(r, b)}${n && !S.running ? `<div class="actions"><button class="btn main" type="button" id="sshare">${TE.ico('share')}Compartir</button><button class="btn" type="button" id="save">Guardar para comparar</button></div>` : ''}${saved()}
      ${TE.more('Cómo queda la tabla', `<table class="t low"><thead><tr><th>Equipo</th><th class="n">Puntos</th><th class="n">Top 3</th></tr></thead><tbody>${r.table.map(x => `<tr class="${x.team === TE.FOCUS ? 'me' : ''}"><td><a class="who" href="${TE.teamHref(x.team)}">${TE.badge(x.team, 'sm')}<span>${esc(TE.short(x.team))}</span></a></td><td class="n">${f1(x.exp_pts)}</td><td class="n">${TE.prob(x.p_podium)}</td></tr>`).join('')}</tbody></table>`)}`;
  }

  /* A quién más le cambia el final de liga lo que hemos fijado. Por debajo de punto y medio es ruido del sorteo. */
  function movers(r, b) {
    if (!count()) return '';
    const xs = r.table.filter(x => x.team !== TE.FOCUS).map(x => ({ t: x.team, z: TE.goalP(x), a: TE.goalP(b.table.find(y => y.team === x.team)) })).filter(x => Math.abs(x.z - x.a) >= 0.015 && TE.prob(x.z) !== TE.prob(x.a)).sort((x, y) => Math.abs(y.z - y.a) - Math.abs(x.z - x.a)).slice(0, 6);
    const list = (l, a) => a.length ? `<h3>${l}</h3><ul class="rows">${a.map(x => `<li><span class="grow">${TE.teamLink(x.t)}</span><span class="ft"><small>${TE.prob(x.a)}</small>${TE.ico('right')}<b>${TE.prob(x.z)}</b></span></li>`).join('')}</ul>` : '';
    return list('Pierden opciones', xs.filter(x => x.z < x.a)) + list('Ganan opciones', xs.filter(x => x.z > x.a));
  }
  function shareText() {
    const p = r => TE.prob(TE.goalP(r.table.find(x => x.team === TE.FOCUS))), ks = Object.keys(S.forced).map(TE.match).sort((a, b) => a.round - b.round);
    const say = m => { const v = S.forced[m.id]; if (!TE.isUs(m)) return v === 1 ? `empatan ${TE.short(m.home)} y ${TE.short(m.away)}` : `${TE.short(v ? m.away : m.home)} gana a ${TE.short(v ? m.home : m.away)}`; const s = TE.side(m, TE.FOCUS); return v === 1 ? `empatamos con ${TE.short(s.opp)}` : (v === 0) === s.home ? `ganamos a ${TE.short(s.opp)}` : `perdemos con ${TE.short(s.opp)}`; };
    return ['*¿Y si…?*', ...ks.slice(0, 6).map(m => `• ${say(m)}`), ...(ks.length > 6 ? [`• y ${ks.length - 6} más`] : []), '', `Opciones de ${TE.goalName()}: ${p(S.last)} (hoy, ${p(S.base)})`, '', `${location.href.split('#')[0]}#/prediccion/simulador/${encodeURIComponent(TE.packSim(S.forced))}`].join('\n');
  }
  TE.simText = (forced, last, base) => { const k = [S.forced, S.last, S.base]; [S.forced, S.last, S.base] = [forced, last, base]; const t = shareText(); [S.forced, S.last, S.base] = k; return t; };

  function bar() {
    if (S.error) return 'No se ha podido simular';
    if (!S.last || !S.base) return 'Simulando…';
    const p = r => TE.goalP(r.table.find(x => x.team === TE.FOCUS)), d = p(S.last) - p(S.base);
    return `<b>${TE.prob(p(S.last))}</b> de ${TE.goalName()}${count() && TE.prob(p(S.last)) !== TE.prob(p(S.base)) ? ` <span class="${d > 0 ? 'up' : 'down'}">antes ${TE.prob(p(S.base))}</span>` : ''}<span class="r">${S.running ? 'Simulando…' : 'Ver detalle'}</span>`;
  }

  function saved() {
    if (!S.saved.length) return '';
    return `<h3>Escenarios guardados</h3><table class="t low"><thead><tr><th>Escenario</th><th class="n">Top 3</th><th class="n">Campeón</th><th><span class="sr">Acciones</span></th></tr></thead><tbody>${S.saved.map((x, i) => `<tr><td><button class="link" type="button" data-load="${i}">${esc(x.name)}</button></td>${x.at === D.league.meta.generated_at ? `<td class="n">${TE.prob(x.podium)}</td><td class="n">${TE.prob(x.title)}</td>` : '<td class="n" colspan="2">datos antiguos, púlsalo</td>'}<td class="n"><button class="link" type="button" data-del="${i}" aria-label="Borrar ${esc(x.name)}">Borrar</button></td></tr>`).join('')}</tbody></table>`;
  }
  function store() { try { localStorage.setItem(KEY, JSON.stringify(S.saved)); } catch (e) { /* sin almacenamiento: se conservan hasta cerrar */ } }

  function paint() { const el = TE.$('#sout'); if (el) { const open = el.querySelector('details')?.open; el.innerHTML = out(); if (open && el.querySelector('details')) el.querySelector('details').open = true; TE.$('#sbar').innerHTML = bar(); } }

  function run(forced, done) {
    if (worker) worker.terminate();
    S.running = true; S.error = ''; paint();
    const fail = msg => { S.running = false; S.error = msg; worker = null; paint(); };
    try { worker = new Worker('js/sim-worker.js?v=' + TE.VERSION); } catch (e) { return fail('Este navegador no permite cálculos en segundo plano.'); }
    worker.onerror = e => { e.preventDefault(); fail('El cálculo se ha interrumpido.'); };
    worker.onmessage = e => {
      if (e.data.progress) { const p = TE.$('#sprog'); if (p) p.style.width = e.data.progress * 100 + '%'; return; }
      S.running = false; worker = null; S.done = { ...forced }; done(e.data.result); paint();
    };
    worker.postMessage({ params: D.model.sim_params, hyper: D.model.hyper, forced, n: N, seed: 20260101, focus: TE.FOCUS });
  }
  function go(from) {
    // la referencia usa la misma semilla y el mismo número de simulaciones que el escenario
    if (!S.base) return run({}, r => { S.raw = r; S.base = S.last = TE.align(r, S.raw); if (count()) setTimeout(() => go(from), 0); });
    if (!count()) { if (worker) worker.terminate(); worker = null; S.running = false; S.error = ''; S.last = S.base; S.done = {}; return paint(); }
    run({ ...S.forced }, r => {
      S.last = TE.align(r, S.raw);
      if (from) { const me = S.last.table.find(x => x.team === TE.FOCUS); Object.assign(from, { podium: me.p_podium, title: me.p_title, at: D.league.meta.generated_at }); store(); }
    });
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(() => go(), 350); };
  const sync = () => TE.$$('.sim-in [data-mid]').forEach(g => g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', S.forced[g.dataset.mid] === +b.dataset.o)));

  TE.views.sim.after = function (code) {
    if (code) history.replaceState(null, '', '#/prediccion/simulador'); // el enlace se aplica una vez: después manda lo que se toque
    S.note = '';
    TE.$('.sim-in').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b || b.closest('#sround')) return;
      if (b.dataset.pre) {
        S.forced = {};
        const win = (m, s) => S.forced[m.id] = s.home ? 0 : 2, ours = TE.ours().filter(m => m.fc).map(m => [m, TE.side(m, TE.FOCUS)]);
        if (b.dataset.pre === 'fav') ours.filter(([, s]) => s.win > 0.5).forEach(x => win(...x));
        if (b.dataset.pre === 'next') ours.slice(0, 5).forEach(x => win(...x));
      } else {
        const id = b.parentNode.dataset.mid, v = +b.dataset.o; if (!id) return;
        if (S.forced[id] === v) delete S.forced[id]; else S.forced[id] = v;
      }
      sync(); later();
    });
    TE.$('#sbar').addEventListener('click', () => TE.$('#sout').scrollIntoView({ block: 'center' }));
    TE.onRounds('sround', r => { S.round = r; TE.$$('#sround button').forEach(b => b.setAttribute('aria-pressed', +b.dataset.k === r)); TE.$('#others').innerHTML = others(); });
    TE.$('#sout').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'retry') { S.error = ''; go(); }
      if (b.id === 'sshare') TE.share(shareText());
      if (b.id === 'cancel') { clearTimeout(timer); if (worker) worker.terminate(); worker = null; S.running = false; S.forced = { ...S.done }; sync(); paint(); } // vuelve a lo último calculado
      if (b.id === 'save') {
        const me = S.last.table.find(x => x.team === TE.FOCUS), ks = Object.keys(S.forced), one = ks.length === 1 && TE.match(ks[0]);
        const name = one ? `Jornada ${one.round}: ${['gana ' + TE.short(one.home), 'empate', 'gana ' + TE.short(one.away)][S.forced[one.id]]}` : `Escenario ${S.saved.reduce((a, x) => Math.max(a, x.n || 0), 0) + 1} (${ks.length} resultados)`;
        S.saved = [...S.saved, { n: S.saved.reduce((a, x) => Math.max(a, x.n || 0), 0) + 1, name, forced: { ...S.forced }, podium: me.p_podium, title: me.p_title, at: D.league.meta.generated_at }].slice(-4); store(); paint();
      }
      if (b.dataset.load) { S.forced = { ...S.saved[+b.dataset.load].forced }; const ids = new Set(pending().map(m => m.id)); Object.keys(S.forced).forEach(i => { if (!ids.has(i)) delete S.forced[i]; }); const x = S.saved[+b.dataset.load]; sync(); go(x); }
      if (b.dataset.del) { S.saved.splice(+b.dataset.del, 1); store(); paint(); }
    });
    if (!S.last || S.running || S.stale) { S.stale = false; go(); }
  };
})();
