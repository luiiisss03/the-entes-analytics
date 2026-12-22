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

  /* Barras verticales. data: [{label, value, tip, color, highlight}] */
  C.bars = function (data, o = {}) {
    const W = o.width || 640, H = o.height || 200, pl = 34, pr = 8, pt = 14, pb = 26;
    const max = o.max || Math.max(...data.map(d => d.value), 1e-9);
    const bw = (W - pl - pr) / data.length;
    const ticks = niceTicks(0, max, 4);
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(o.label || '')}">`;
    for (const t of ticks) {
      const y = pt + (H - pt - pb) * (1 - t / max);
      s += `<line x1="${pl}" x2="${W - pr}" y1="${y}" y2="${y}" class="grid"/><text x="${pl - 6}" y="${y + 3}" class="axis" text-anchor="end">${o.fmt ? o.fmt(t) : t}</text>`;
    }
    data.forEach((d, i) => {
      const h = (H - pt - pb) * (d.value / max), x = pl + i * bw + Math.max(1, bw * 0.12), w = Math.max(2, bw * 0.76);
      const y = H - pb - h, r = Math.min(4, w / 2, h);
      s += `<g data-tip="${esc(d.tip || d.label + ': ' + d.value)}"><rect x="${pl + i * bw}" y="${pt}" width="${bw}" height="${H - pt - pb}" fill="transparent"/>`;
      if (h > 0.5) s += `<path d="M${x},${H - pb} V${y + r} q0,-${r} ${r},-${r} H${x + w - r} q${r},0 ${r},${r} V${H - pb} Z" fill="${d.color || 'var(--s1)'}" ${d.highlight ? '' : 'opacity="0.9"'}/>`;
      if (o.valueLabels && d.value / max > 0.04) s += `<text x="${x + w / 2}" y="${y - 4}" class="vlabel" text-anchor="middle">${o.valueLabels(d.value)}</text>`;
      s += `</g><text x="${x + w / 2}" y="${H - pb + 15}" class="axis" text-anchor="middle">${esc(d.label)}</text>`;
    });
    s += `<line x1="${pl}" x2="${W - pr}" y1="${H - pb}" y2="${H - pb}" class="baseline"/></svg>`;
    return s;
  };

  /* Líneas. series: [{name, color, points:[{x,y,tip}], width, dashed}] */
  C.lines = function (series, o = {}) {
    const W = o.width || 640, H = o.height || 240, pl = 34, pr = o.pr || 92, pt = 12, pb = 26;
    const xs = series.flatMap(s => s.points.map(p => p.x)), ys = series.flatMap(s => s.points.map(p => p.y));
    if (!xs.length) return '<p class="muted">Sin datos</p>';
    const xmin = o.xmin ?? Math.min(...xs), xmax = o.xmax ?? Math.max(...xs);
    const ymin = o.ymin ?? Math.min(...ys), ymax = o.ymax ?? Math.max(...ys);
    const X = x => pl + (W - pl - pr) * ((x - xmin) / ((xmax - xmin) || 1));
    const Y = y => o.invert ? pt + (H - pt - pb) * ((y - ymin) / ((ymax - ymin) || 1)) : pt + (H - pt - pb) * (1 - (y - ymin) / ((ymax - ymin) || 1));
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(o.label || '')}">`;
    const yt = o.yticks || niceTicks(ymin, ymax, 4);
    for (const t of yt) s += `<line x1="${pl}" x2="${W - pr}" y1="${Y(t)}" y2="${Y(t)}" class="grid"/><text x="${pl - 6}" y="${Y(t) + 3}" class="axis" text-anchor="end">${o.yfmt ? o.yfmt(t) : t}</text>`;
    const xt = o.xticks || niceTicks(xmin, xmax, Math.min(10, xmax - xmin || 1));
    for (const t of xt) s += `<text x="${X(t)}" y="${H - pb + 15}" class="axis" text-anchor="middle">${o.xfmt ? o.xfmt(t) : t}</text>`;
    if (o.band) { const [a, b] = o.band; s += `<rect x="${pl}" width="${W - pl - pr}" y="${Math.min(Y(a), Y(b))}" height="${Math.abs(Y(a) - Y(b))}" class="band"/>`; }
    const labels = [];
    for (const se of series) {
      if (!se.points.length) continue;
      const d = se.points.map((p, i) => (i ? 'L' : 'M') + X(p.x).toFixed(1) + ',' + Y(p.y).toFixed(1)).join(' ');
      s += `<path d="${d}" fill="none" stroke="${se.color}" stroke-width="${se.width || 2}" ${se.dashed ? 'stroke-dasharray="4 4"' : ''} stroke-linejoin="round" stroke-linecap="round" ${se.muted ? 'opacity=".55"' : ''}/>`;
      for (const p of se.points) {
        s += `<g data-tip="${esc(p.tip || (se.name + ': ' + p.y))}"><circle cx="${X(p.x)}" cy="${Y(p.y)}" r="10" fill="transparent"/>`;
        if (se.dots !== false) s += `<circle cx="${X(p.x)}" cy="${Y(p.y)}" r="${se.width > 2 ? 4 : 3}" fill="${se.color}" stroke="var(--surface)" stroke-width="1.5"/>`;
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

  /* Mapa de calor. rows: [{label, values:[...], strong}], cols: etiquetas */
  C.heat = function (rows, cols, o = {}) {
    const cw = o.cell || 30, lw = o.labelWidth || 120, ch = o.rowH || 24, top = 22;
    const W = lw + cw * cols.length + 4, H = top + ch * rows.length + 4;
    const max = o.max || Math.max(...rows.flatMap(r => r.values), 1e-9);
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart heat" role="img" aria-label="${esc(o.label || '')}" style="min-width:${Math.min(W, 520)}px">`;
    cols.forEach((c, j) => s += `<text x="${lw + j * cw + cw / 2}" y="14" class="axis" text-anchor="middle">${esc(c)}</text>`);
    rows.forEach((r, i) => {
      const y = top + i * ch;
      s += `<text x="${lw - 8}" y="${y + ch / 2 + 4}" class="rlabel${r.strong ? ' strong' : ''}" text-anchor="end">${esc(r.label)}</text>`;
      r.values.forEach((v, j) => {
        const a = v / max;
        const tipTxt = o.tip ? o.tip(r, j, v) : `${r.label} · ${cols[j]}: ${v}`;
        s += `<g data-tip="${esc(tipTxt)}"><rect x="${lw + j * cw + 1}" y="${y + 1}" width="${cw - 2}" height="${ch - 2}" rx="3" fill="${v > 0 ? 'var(--seq)' : 'var(--surface-2)'}" fill-opacity="${v > 0 ? (0.08 + 0.92 * Math.pow(a, 0.7)).toFixed(3) : 1}"/>`;
        if (o.cellText) { const t = o.cellText(v); if (t) s += `<text x="${lw + j * cw + cw / 2}" y="${y + ch / 2 + 4}" text-anchor="middle" class="ctext ${a > 0.55 ? 'on' : ''}">${t}</text>`; }
        s += '</g>';
      });
      if (r.strong) s += `<rect x="${lw}" y="${y}" width="${cw * cols.length}" height="${ch}" fill="none" stroke="var(--accent)" stroke-width="1.5" rx="4"/>`;
    });
    return s + '</svg>';
  };

  /* Intervalos: rows [{label, lo, q1, mid, q3, hi, strong, tip}] */
  C.ranges = function (rows, o = {}) {
    const W = o.width || 640, lw = 120, pr = 40, rh = 22, top = 18;
    const H = top + rows.length * rh + 18;
    const min = o.min ?? Math.min(...rows.map(r => r.lo)), max = o.max ?? Math.max(...rows.map(r => r.hi));
    const X = v => lw + (W - lw - pr) * ((v - min) / ((max - min) || 1));
    let s = `<svg viewBox="0 0 ${W} ${H}" class="chart" role="img" aria-label="${esc(o.label || '')}">`;
    for (const t of niceTicks(min, max, 6)) s += `<line x1="${X(t)}" x2="${X(t)}" y1="${top - 6}" y2="${H - 18}" class="grid"/><text x="${X(t)}" y="${H - 4}" class="axis" text-anchor="middle">${t}</text>`;
    rows.forEach((r, i) => {
      const y = top + i * rh + rh / 2;
      const col = r.strong ? 'var(--accent)' : 'var(--s1)';
      s += `<g data-tip="${esc(r.tip || '')}"><rect x="${lw}" y="${y - rh / 2}" width="${W - lw - pr}" height="${rh}" fill="transparent"/>`;
      s += `<text x="${lw - 8}" y="${y + 4}" class="rlabel${r.strong ? ' strong' : ''}" text-anchor="end">${esc(r.label)}</text>`;
      s += `<line x1="${X(r.lo)}" x2="${X(r.hi)}" y1="${y}" y2="${y}" stroke="${col}" stroke-opacity=".35" stroke-width="2" stroke-linecap="round"/>`;
      s += `<line x1="${X(r.q1)}" x2="${X(r.q3)}" y1="${y}" y2="${y}" stroke="${col}" stroke-opacity=".75" stroke-width="6" stroke-linecap="round"/>`;
      s += `<circle cx="${X(r.mid)}" cy="${y}" r="5" fill="${col}" stroke="var(--surface)" stroke-width="2"/>`;
      s += `<text x="${X(r.hi) + 6}" y="${y + 4}" class="axis">${o.fmt ? o.fmt(r.mid) : r.mid.toFixed(0)}</text></g>`;
    });
    return s + '</svg>';
  };

  /* Barra 1X2 apilada */
  /* side: 'home' si el equipo propio juega en casa, 'away' si fuera, null si no juega (colores neutros) */
  C.outcomeBar = function (p, labels, side) {
    const cls = side === 'home' ? ['w', 'd', 'l'] : side === 'away' ? ['l', 'd', 'w'] : ['h', 'd', 'a'];
    const seg = (v, c, lab) => v > 0 ? `<div class="ob ${c}" style="flex:${v}" data-tip="${esc(lab)}: ${(v * 100).toFixed(1)}%"><span>${v >= 0.09 ? Math.round(v * 100) + '%' : ''}</span></div>` : '';
    return `<div class="obar">${seg(p[0], cls[0], labels[0])}${seg(p[1], cls[1], labels[1])}${seg(p[2], cls[2], labels[2])}</div>`;
  };

  /* Comparativa espejo: rows [{label, a, b, fmt, better:'high'|'low'}] */
  C.compare = function (rows, nameA, nameB) {
    let s = `<div class="cmp"><div class="cmp-h"><span>${esc(nameA)}</span><span></span><span>${esc(nameB)}</span></div>`;
    for (const r of rows) {
      const max = Math.max(Math.abs(r.a), Math.abs(r.b), 1e-9);
      const aBetter = r.better === 'low' ? r.a < r.b : r.a > r.b, bBetter = r.better === 'low' ? r.b < r.a : r.b > r.a;
      const f = r.fmt || (v => v);
      s += `<div class="cmp-r"><div class="cmp-a"><b class="${aBetter ? 'win' : ''}">${f(r.a)}</b><i style="width:${(Math.abs(r.a) / max * 100).toFixed(1)}%" class="${aBetter ? 'win' : ''}"></i></div>
        <div class="cmp-l">${esc(r.label)}</div>
        <div class="cmp-b"><i style="width:${(Math.abs(r.b) / max * 100).toFixed(1)}%" class="${bBetter ? 'win' : ''}"></i><b class="${bBetter ? 'win' : ''}">${f(r.b)}</b></div></div>`;
    }
    return s + '</div>';
  };

  /* Medidor de dificultad 0-100 */
  C.meter = function (v, label) {
    if (v == null) return '<span class="muted">—</span>';
    const lvl = v >= 60 ? 'crit' : v >= 50 ? 'ser' : v >= 40 ? 'warn' : 'good';
    const txt = v >= 60 ? 'Muy difícil' : v >= 50 ? 'Difícil' : v >= 40 ? 'Media' : 'Asequible';
    return `<span class="meter" data-tip="${esc((label || 'Dificultad') + ': ' + v.toFixed(0) + '/100 · ' + txt)}"><i class="${lvl}" style="width:${Math.min(100, v)}%"></i></span><span class="meter-t ${lvl}">${v.toFixed(0)}</span>`;
  };

  window.Charts = C;
})();
