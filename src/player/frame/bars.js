//! выборка маленького кадра и поиск вшитых чёрных полос
  // ======================================================================
  // Выборка кадра
  // ======================================================================
  function sample() {
    const v = F.video;
    if (v.readyState < 2 || !v.videoWidth) return false;
    const w = SAMPLE_W, h = Math.max(2, Math.round(w * v.videoHeight / v.videoWidth));
    if (sCv.width !== w || sCv.height !== h) { sCv.width = w; sCv.height = h; }
    sCtx.drawImage(v, 0, 0, w, h);
    F.sampled = true;
    return true;
  }

  // вшитые полосы в одном образце; null = «не знаю» (тёмная сцена, весь кадр чёрный)
  function detectBars(d, w, h) {
    const dark = (i) => d[i] * 54 + d[i + 1] * 183 + d[i + 2] * 19 < DARK * 256;
    const rowDark = (y) => {
      let n = 0;
      for (let x = 0, i = y * w * 4; x < w; x++, i += 4) if (dark(i)) n++;
      return n >= w * 0.98;
    };
    let top = 0;
    while (top < h && rowDark(top)) top++;
    if (top === h) return null;
    let bot = 0;
    while (rowDark(h - 1 - bot)) bot++;
    const y0 = top, y1 = h - bot;
    const colDark = (x) => {
      let n = 0;
      for (let y = y0; y < y1; y++) if (dark((y * w + x) * 4)) n++;
      return n >= (y1 - y0) * 0.98;
    };
    let lef = 0;
    while (lef < w && colDark(lef)) lef++;
    if (lef === w) return null;
    let rig = 0;
    while (colDark(w - 1 - rig)) rig++;
    // берём меньшую из двух сторон: так тёмный край сцены не сойдёт за полосу
    const t = Math.min(top, bot), l = Math.min(lef, rig);
    if (t > h * 0.3 || l > w * 0.3) return null;
    // слишком тёмное содержимое: полосам не верим
    let sum = 0, cnt = 0;
    for (let y = y0; y < y1; y += 2) {
      for (let x = l; x < w - l; x += 2) {
        const i = (y * w + x) * 4;
        sum += (d[i] * 54 + d[i + 1] * 183 + d[i + 2] * 19) >> 8; cnt++;
      }
    }
    if (!cnt || sum / cnt < 0.05 * 255) return null;
    // +0,6 строки запаса, чтобы не осталось тонкой чёрной линии.
    // Боковые полосы не ищем: в тёмных сценах края кадра легко принять за полосы
    return { t: t ? (t + 0.6) / h : 0, l: 0 };
  }

  function detectStep(now, img) {
    const d = detectBars(img.data, sCv.width, sCv.height);
    if (!d) return;
    F.hist.push({ at: now, ...d });
    F.hist = F.hist.filter((s) => now - s.at <= WINDOW_MS);
    if (F.hist.length < 4) return;
    const cand = { t: Math.min(...F.hist.map((s) => s.t)), l: Math.min(...F.hist.map((s) => s.l)) };
    const same = (a, b) => Math.abs(a.t - b.t) < 0.005 && Math.abs(a.l - b.l) < 0.005;
    if (same(cand, F.bars)) { F.pend = null; return; }
    if (!F.pend || !same(cand, F.pend)) { F.pend = { ...cand, since: now }; return; }
    if (now - F.pend.since >= STABLE_MS) {
      F.bars = { t: cand.t, l: cand.l };
      F.pend = null;
      applyZoom();
      applyClip();
    }
  }
