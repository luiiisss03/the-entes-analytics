/* SIMULADOR — ¿y si…? Fija resultados y mira cómo cambia el final de liga. */
(function () {
  const TE = window.TE, { D, C, esc, pct, f1, ord } = TE;
  const N = 20000, KEY = 'entes-escenarios';
  const S = { forced: {}, done: {}, last: null, base: null, round: null, running: false, error: '', saved: [] };
  try { S.saved = JSON.parse(localStorage.getItem(KEY)) || []; } catch (e) { S.saved = []; }
  let worker, timer;

  const pending = () => D.league.matches.filter(m => m.status === 'scheduled' && m.fc);
  const count = () => Object.keys(S.forced).length;

  TE.views.sim = function () {
    // los partidos guardados que ya se han jugado dejan de poder fijarse
    const ids = new Set(pending().map(m => m.id)); Object.keys(S.forced).forEach(id => { if (!ids.has(id)) delete S.forced[id]; });
    const rounds = [...new Set(pending().filter(m => !TE.isUs(m)).map(m => m.round))].sort((a, b) => a - b);
    if (!rounds.includes(S.round)) S.round = rounds[0];
    return `<div class="page"><div><h1>Simulador</h1><p class="lede">Elige qué pasa en los partidos que quedan. El resto de la liga se simula ${N.toLocaleString('es-ES')} veces.</p></div></div>
      <div class="sim"><div class="sim-in">
        <div class="tools"><button class="btn" type="button" data-pre="fav">Ganar los que somos favoritos</button><button class="btn" type="button" data-pre="next">Ganar los 5 próximos</button><button class="btn" type="button" data-pre="none">Quitar todo</button></div>
        ${TE.section('Nuestros partidos', `<div class="picks">${TE.ours().filter(m => m.fc).map(pick).join('')}</div>`)}
        ${rounds.length ? TE.section('Otros partidos', `<label class="pick">Jornada<select id="sround">${rounds.map(r => `<option ${r === S.round ? 'selected' : ''}>${r}</option>`).join('')}</select></label><div class="picks" id="others">${others()}</div>`) : ''}
      </div><aside class="sim-out" aria-live="polite" id="sout">${out()}</aside></div><button class="simbar" type="button" id="sbar">${bar()}</button>`;
  };
  const others = () => pending().filter(m => !TE.isUs(m) && m.round === S.round).map(pick).join('');

  function pick(m) {
    const us = TE.isUs(m), s = us ? TE.side(m, TE.FOCUS) : null;
    // valor interno 0/1/2 = local/empate/visitante; en los nuestros se muestra como ganar/empatar/perder
    const o = us ? [[s.home ? 0 : 2, 'Ganar', s.win], [1, 'Empatar', s.draw], [s.home ? 2 : 0, 'Perder', s.loss]] : [[0, '1', m.fc.p[0]], [1, 'X', m.fc.p[1]], [2, '2', m.fc.p[2]]];
    const name = us ? esc(TE.short(s.opp)) : `${esc(TE.short(m.home))} – ${esc(TE.short(m.away))}`;
    return `<div class="pickrow"><span class="grow">${name}<small>Jornada ${m.round}</small></span><div class="seg" role="group" aria-label="${name}, jornada ${m.round}" data-mid="${m.id}">${o.map(([v, l, p]) => `<button type="button" data-o="${v}" aria-pressed="${S.forced[m.id] === v}">${l}<small>${pct(p)}</small></button>`).join('')}</div></div>`;
  }

  function out() {
    if (S.error) return `<p class="error"><b>No se ha podido simular.</b> ${esc(S.error)}</p><button class="btn" type="button" id="retry">Reintentar</button>`;
    const r = S.last, b = S.base, g = TE.goalName();
    const busy = S.running ? `<div class="busy"><i id="sprog"></i></div><button class="btn small" type="button" id="cancel">Cancelar</button>` : '';
    if (!r || !b) return `<h2>Resultado</h2><p class="empty">${S.running ? 'Simulando…' : 'Simulación cancelada.'}</p>${busy || '<button class="btn" type="button" id="retry">Simular</button>'}`;
    const me = r.table.find(x => x.team === TE.FOCUS), ba = b.table.find(x => x.team === TE.FOCUS), n = count();
    const delta = (x, y, u, d) => { const v = x - y, t = TE.dec(Math.abs(v), d); if (!n || +t.replace(',', '.') === 0) return ''; return `<span class="${v > 0 ? 'up' : 'down'}">${v > 0 ? '▲' : '▼'} ${t}${u}</span>`; };
    const line = (l, v, d) => `<div><dt>${l}</dt><dd>${v} ${d}</dd></div>`;
    const mx = Math.max(...me.pos_probs, ...ba.pos_probs);
    return `<h2>${n ? `Con ${TE.plural(n, 'resultado fijado', 'resultados fijados')}` : 'Tal y como está la liga'}</h2>
      <p class="big"><b>${pct(TE.goalP(me))}</b><span>de ${g}</span>${delta(Math.round(TE.goalP(me) * 100), Math.round(TE.goalP(ba) * 100), ' pt', 0)}</p>
      <dl class="lines">${line('Campeones', pct(me.p_title), delta(Math.round(me.p_title * 100), Math.round(ba.p_title * 100), ' pt', 0))}${line('Puntos finales', f1(me.exp_pts), delta(me.exp_pts, ba.exp_pts, '', 1))}${line('Puesto medio', f1(me.exp_pos), n && Math.abs(me.exp_pos - ba.exp_pos) >= 0.05 ? `<span class="${me.exp_pos < ba.exp_pos ? 'up' : 'down'}">antes ${f1(ba.exp_pos)}</span>` : '')}</dl>
      <h3>Puesto final</h3><div class="poshist" role="img" aria-label="Puesto más probable: ${ord(me.pos_probs.indexOf(Math.max(...me.pos_probs)) + 1)}">${me.pos_probs.map((p, i) => `<div data-tip="${ord(i + 1)}: ${pct(p)}${n ? '<br>Sin fijar nada: ' + pct(ba.pos_probs[i]) : ''}"><span>${p >= 0.005 ? Math.round(p * 100) : ''}</span><i class="${i < 3 ? 'pod' : ''}" style="height:${p / mx * 80}px"></i><b>${i + 1}</b></div>`).join('')}</div>
      <p class="note">Probabilidad en %. En dorado, el podio.${n ? ' Puede salir algo menos que en Inicio o Carrera: allí, ganar cuenta además como señal de que somos mejores; aquí solo se fija el resultado.' : ''}</p>
      ${busy}
      ${n && !S.running ? '<button class="btn" type="button" id="save">Guardar para comparar</button>' : ''}${saved()}
      ${TE.more('Cómo queda la tabla', `<table class="compact"><thead><tr><th>Equipo</th><th class="n">Puntos</th><th class="n">Podio</th></tr></thead><tbody>${r.table.map(x => `<tr class="${x.team === TE.FOCUS ? 'me' : ''}"><td>${TE.teamLink(x.team)}</td><td class="n">${f1(x.exp_pts)}</td><td class="n">${pct(x.p_podium)}</td></tr>`).join('')}</tbody></table>`)}`;
  }

  function bar() {
    if (S.error) return 'No se ha podido simular';
    if (!S.last || !S.base) return 'Simulando…';
    const p = r => TE.goalP(r.table.find(x => x.team === TE.FOCUS)), d = Math.round(p(S.last) * 100) - Math.round(p(S.base) * 100);
    return `<b>${pct(p(S.last))}</b> de ${TE.goalName()}${count() && d ? ` <span class="${d > 0 ? 'up' : 'down'}">${d > 0 ? '▲' : '▼'} ${Math.abs(d)} pt</span>` : ''}<span class="r">${S.running ? 'Simulando…' : 'Ver detalle'}</span>`;
  }

  function saved() {
    if (!S.saved.length) return '';
    return `<h3>Escenarios guardados</h3><table class="compact"><thead><tr><th>Escenario</th><th class="n">Podio</th><th class="n">Título</th><th><span class="sr">Acciones</span></th></tr></thead><tbody>${S.saved.map((x, i) => `<tr><td><button class="link" type="button" data-load="${i}">${esc(x.name)}</button></td>${x.at === D.league.meta.generated_at ? `<td class="n">${pct(x.podium)}</td><td class="n">${pct(x.title)}</td>` : '<td class="n" colspan="2">datos antiguos, púlsalo</td>'}<td class="n"><button class="link" type="button" data-del="${i}" aria-label="Borrar ${esc(x.name)}">Borrar</button></td></tr>`).join('')}</tbody></table>`;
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
    if (!S.base) return run({}, r => { S.base = r; S.last = r; if (count()) setTimeout(() => go(from), 0); });
    if (!count()) { if (worker) worker.terminate(); worker = null; S.running = false; S.error = ''; S.last = S.base; S.done = {}; return paint(); }
    run({ ...S.forced }, r => {
      S.last = r;
      if (from) { const me = r.table.find(x => x.team === TE.FOCUS); Object.assign(from, { podium: me.p_podium, title: me.p_title, at: D.league.meta.generated_at }); store(); }
    });
  }
  const later = () => { clearTimeout(timer); timer = setTimeout(() => go(), 350); };
  const sync = () => TE.$$('.sim-in [data-mid]').forEach(g => g.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', S.forced[g.dataset.mid] === +b.dataset.o)));

  TE.views.sim.after = function () {
    TE.$('.sim-in').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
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
    const sr = TE.$('#sround'); if (sr) sr.addEventListener('change', () => { S.round = +sr.value; TE.$('#others').innerHTML = others(); });
    TE.$('#sout').addEventListener('click', e => {
      const b = e.target.closest('button'); if (!b) return;
      if (b.id === 'retry') { S.error = ''; go(); }
      if (b.id === 'cancel') { clearTimeout(timer); if (worker) worker.terminate(); worker = null; S.running = false; S.forced = { ...S.done }; sync(); paint(); } // vuelve a lo último calculado
      if (b.id === 'save') {
        const me = S.last.table.find(x => x.team === TE.FOCUS), ks = Object.keys(S.forced), one = ks.length === 1 && TE.match(ks[0]);
        const name = one ? `Jornada ${one.round}: ${['gana ' + TE.short(one.home), 'empate', 'gana ' + TE.short(one.away)][S.forced[one.id]]}` : `Escenario ${S.saved.reduce((a, x) => Math.max(a, x.n || 0), 0) + 1} (${ks.length} resultados)`;
        S.saved = [...S.saved, { n: S.saved.reduce((a, x) => Math.max(a, x.n || 0), 0) + 1, name, forced: { ...S.forced }, podium: me.p_podium, title: me.p_title, at: D.league.meta.generated_at }].slice(-4); store(); paint();
      }
      if (b.dataset.load) { S.forced = { ...S.saved[+b.dataset.load].forced }; const ids = new Set(pending().map(m => m.id)); Object.keys(S.forced).forEach(i => { if (!ids.has(i)) delete S.forced[i]; }); const x = S.saved[+b.dataset.load]; sync(); go(x); }
      if (b.dataset.del) { S.saved.splice(+b.dataset.del, 1); store(); paint(); }
    });
    if (!S.last || S.running) go();
  };
})();
