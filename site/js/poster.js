/* Imagen de un partido para compartir: marcador y goleadores, dibujada en el propio dispositivo. */
(function () {
  const TE = window.TE, { esc } = TE;
  const W = 1080, H = 1350, SANS = '"Segoe UI", system-ui, -apple-system, Roboto, "Helvetica Neue", Arial, sans-serif';
  const crest = t => new Promise(ok => { const src = TE.crest(t); if (!src) return ok(null); const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = src; });

  TE.poster = async function (m) {
    const c = document.createElement('canvas'), g = c.getContext('2d'); c.width = W; c.height = H;
    const teams = [m.home, m.away], imgs = await Promise.all(teams.map(crest)), us = TE.isUs(m) && TE.side(m, TE.FOCUS);
    /* Escribe en una línea, reduciendo la letra hasta que quepa. */
    const put = (t, x, y, size, { w = W - 120, weight = 700, color = '#fff', align = 'center' } = {}) => {
      g.textAlign = align; g.fillStyle = color; do { g.font = `${weight} ${size}px ${SANS}`; size -= 2; } while (g.measureText(t).width > w && size > 18); g.fillText(t, x, y);
    };
    const bg = g.createRadialGradient(W, 0, 0, W, 0, 1250); bg.addColorStop(0, '#3a2f16'); bg.addColorStop(0.75, '#0b0b0c');
    g.fillStyle = bg; g.fillRect(0, 0, W, H);
    [['#e01e26', 0, 0.55], ['#f7c600', 0.55, 0.18], ['#e01e26', 0.73, 0.27]].forEach(([k, x, w]) => { g.fillStyle = k; g.fillRect(W * x, 0, W * w + 1, 16); });
    put(`Jornada ${m.round}`, W / 2, 104, 44, { weight: 800 }); put(TE.date(m.date, true), W / 2, 156, 34, { weight: 500, color: '#c9cbcd' });

    teams.forEach((t, i) => {
      const x = i ? 820 : 260, y = 230, own = t === TE.FOCUS, img = imgs[i];
      if (own && img) { g.fillStyle = '#fff'; g.beginPath(); g.roundRect(x - 95, y, 190, 206, 44); g.fill(); const k = Math.min(160 / img.width, 176 / img.height); g.drawImage(img, x - img.width * k / 2, y + 103 - img.height * k / 2, img.width * k, img.height * k); } else if (img) g.drawImage(img, x - 106, y - 3, 212, 212); else {
        g.save(); g.translate(x - 95, y - 14); g.scale(4.75, 4.75); g.fillStyle = '#4f6f96'; g.fill(new Path2D('M3 4h34v20c0 9-8 14-17 18C11 38 3 33 3 24z')); g.restore(); put(TE.code(t), x, y + 112, 60, { weight: 800, w: 140 });
      }
      put(TE.short(t), x, 506, 44, { weight: 800, w: 440, color: own ? '#f0b92d' : '#fff' });
    });
    put(`${m.hg}–${m.ag}`, W / 2, 720, 210, { weight: 800 });
    if (us) { const r = us.gf > us.ga ? ['VICTORIA', '#178048'] : us.gf < us.ga ? ['DERROTA', '#cf4040'] : ['EMPATE', '#6b7077']; g.fillStyle = r[1]; g.beginPath(); g.roundRect(W / 2 - 140, 766, 280, 62, 31); g.fill(); put(r[0], W / 2, 809, 32, { weight: 800 }); }

    const cols = teams.map(t => TE.scorersOf(m, t)), max = 7;
    if (cols.some(x => x.length)) {
      g.fillStyle = '#2c2e32'; g.fillRect(70, 872, W - 140, 2); put('Goles', W / 2, 924, 30, { weight: 600, color: '#c9cbcd' });
      cols.forEach((xs, i) => {
        const left = i === 0, x = left ? 70 : W - 70, align = left ? 'left' : 'right', show = xs.length > max ? xs.slice(0, max - 1) : xs;
        show.forEach((o, j) => put(TE.person(o.p.name) + (o.n > 1 ? `  ×${o.n}` : ''), x, 980 + j * 42, 31, { weight: 600, w: 450, align }));
        if (xs.length > show.length) put(`y ${xs.length - show.length} más`, x, 980 + show.length * 42, 31, { weight: 500, w: 450, align, color: '#c9cbcd' });
      });
    }
    put(`THE ENTES · Temporada ${TE.D.league.meta.season}${teams.some((t, i) => imgs[i] && TE.drawn(t)) ? ' · Escudo del rival no oficial' : ''}`, W / 2, H - 42, 28, { weight: 600, color: '#c9cbcd' });
    return c;
  };

  /* Vista previa con los botones: así se ve lo que se va a enviar. */
  TE.posterSheet = async function (m) {
    const c = await TE.poster(m), blob = await new Promise(ok => c.toBlob(ok, 'image/png')), url = URL.createObjectURL(blob);
    const name = `jornada-${m.round}-${TE.slug(m.home)}-${TE.slug(m.away)}.png`, file = new File([blob], name, { type: 'image/png' }), can = !!(navigator.canShare && navigator.canShare({ files: [file] }));
    const d = document.createElement('dialog'), from = document.activeElement; d.className = 'sheet poster'; d.setAttribute('aria-label', 'Imagen del partido');
    d.innerHTML = `<div class="sheet-in"><header><h2>Imagen del partido</h2><button type="button" class="round" data-x aria-label="Cerrar">${TE.ico('x')}</button></header>
      <img src="${url}" width="${W}" height="${H}" alt="${esc(TE.short(m.home))} ${m.hg}, ${esc(TE.short(m.away))} ${m.ag}, con los goleadores">
      <div class="actions">${can ? `<button class="btn main" type="button" data-share>${TE.ico('share')}Compartir</button>` : ''}<a class="btn ${can ? '' : 'main'}" href="${url}" download="${esc(name)}">${TE.ico('save')}Guardar</a></div></div>`;
    d.addEventListener('close', () => { d.remove(); setTimeout(() => URL.revokeObjectURL(url), 2e4); if (from && from.isConnected) from.focus(); });
    d.addEventListener('click', e => {
      if (e.target === d || e.target.closest('[data-x]')) return d.close();
      if (e.target.closest('[data-share]')) navigator.share({ files: [file] }).catch(() => { /* cancelado por el usuario */ });
    });
    document.body.appendChild(d); d.showModal();
  };
})();
