/* Gráficos SVG ligeros con tooltip. Cada marca lleva data-tip; un único manejador global lo muestra. */
(function () {
  const C = {};
  const esc = s => String(s).replace(/[&<>"]/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  C.esc = esc;

  // ---- tooltip global
  let tip;
  function ensureTip() {
    if (tip) return tip;
    tip = document.createElement('div'); tip.className = 'tip'; document.body.appendChild(tip);
    const show = e => {
      const el = e.target.closest('[data-tip]'); if (!el) { tip.style.opacity = 0; return; }
      // el texto del atributo ya llega sin escapar: se pinta como texto (solo se admiten saltos <br>)
      tip.replaceChildren(...el.getAttribute('data-tip').split(/<br\s*\/?>/i).flatMap((l, i) => i ? [document.createElement('br'), l] : [l]));
      tip.style.opacity = 1;
      const x = (e.touches ? e.touches[0].clientX : e.clientX), y = (e.touches ? e.touches[0].clientY : e.clientY);
      const w = tip.offsetWidth, h = tip.offsetHeight;
      tip.style.left = Math.min(window.innerWidth - w - 8, Math.max(8, x - w / 2)) + 'px';
      tip.style.top = (y - h - 14 < 8 ? y + 18 : y - h - 14) + 'px';
    };
    document.addEventListener('mousemove', show);
    document.addEventListener('touchstart', show, { passive: true });
    document.addEventListener('scroll', () => tip.style.opacity = 0, { passive: true });
    return tip;
  }
  C.init = ensureTip;

  function niceTicks(min, max, n) {
    const span = max - min || 1, step0 = span / n, mag = Math.pow(10, Math.floor(Math.log10(step0)));
    const step = [1, 2, 2.5, 5, 10].map(s => s * mag).find(s => span / s <= n) || mag * 10;
    const out = []; for (let v = Math.ceil(min / step) * step; v <= max + 1e-9; v += step) out.push(+v.toFixed(6));
    return out;
  }

  /* Líneas. series: [{name, color, points:[{x,y,tip}], width, dashed}] */
  C.lines = function (series, o = {}) {
    const W = o.width || 640, H = o.height || 240, pl = o.pl || 34, pr = o.pr || 92, pt = 8, pb = 18;
    const xs = series.flatMap(s => s.points.map(p => p.x)), ys = series.flatMap(s => s.points.map(p => p.y));
    if (!xs.length) return '<p class="muted">Sin datos</p>';
    const xmin = o.xmin ?? Math.min(...xs), xmax = o.xmax ?? Math.max(...xs);
    const ymin = o.ymin ?? Math.min(...ys), ymax = o.ymax ?? Math.max(...ys);
    const X = x => pl + (W - pl - pr) * ((x - xmin) / ((xmax - xmin) || 1));
    const Y = y => o.invert ? pt + (H - pt - pb) * ((y - ymin) / ((ymax - ymin) || 1)) : pt + (H - pt - pb) * (1 - (y - ymin) / ((ymax - ymin) || 1));
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(o.label || '')}">`;
    const yt = o.yticks || niceTicks(ymin, ymax, 4);
    for (const t of yt) s += `<line x1="${pl}" x2="${W - pr}" y1="${Y(t)}" y2="${Y(t)}" class="grid"/><text x="${pl - 6}" y="${Y(t) + 3}" class="axis" text-anchor="end">${o.yfmt ? o.yfmt(t) : t}</text>`;
    const xt = o.xticks || niceTicks(xmin, xmax, Math.min(10, xmax - xmin || 1)).filter(Number.isInteger);
    for (const t of xt) s += `<text x="${X(t)}" y="${H - pb + 14}" class="axis" text-anchor="middle">${o.xfmt ? o.xfmt(t) : t}</text>`;
    if (o.band) { const [a, b] = o.band; s += `<rect x="${pl}" width="${W - pl - pr}" y="${Math.min(Y(a), Y(b))}" height="${Math.abs(Y(a) - Y(b))}" class="band"/>`; }
    const labels = [];
    for (const se of series) {
      if (!se.points.length) continue;
      const d = se.points.map((p, i) => (i ? 'L' : 'M') + X(p.x).toFixed(1) + ',' + Y(p.y).toFixed(1)).join(' ');
      s += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="${se.width || 2}" ${se.dashed ? 'stroke-dasharray="4 4"' : ''} stroke-linejoin="round" stroke-linecap="round" ${se.muted ? 'opacity=".55"' : ''}/>`;
      for (const p of se.points) {
        s += `<g data-tip="${esc(p.tip || (se.name + ': ' + p.y))}"><circle cx="${X(p.x)}" cy="${Y(p.y)}" r="10" fill="transparent"/>`;
        if (se.dots !== false) s += `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${se.width > 2 ? 3.2 : 2.6}" fill="${se.color}" stroke="var(--surface)" stroke-width="1.5"/>`;
        s += '</g>';
      }
      const last = se.points[se.points.length - 1];
      if (se.label !== false) labels.push({ y: Y(last.y), x: X(last.x), name: se.name, color: se.color, strong: se.width > 2 });
    }
    // etiquetas directas en el extremo, separadas para no solaparse
    labels.sort((a, b) => a.y - b.y);
    for (let i = 1; i < labels.length; i++) if (labels[i].y - labels[i - 1].y < 12) labels[i].y = labels[i - 1].y + 12;
    for (const l of labels) s += `<text x="${l.x + 8}" y="${l.y + 4}" class="dlabel${l.strong ? ' strong' : ''}">${esc(l.name)}</text>`;
    s += `<line x1="${pl}" x2="${W - pr}" y1="${H - pb}" y2="${H - pb}" class="baseline"/></svg>`;
    return s;
  };

  window.Charts = C;
})();
