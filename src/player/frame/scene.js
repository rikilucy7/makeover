//! «под сцену»: подстройка подсветки под содержимое кадра, рисование мягкого слоя
  // ======================================================================
  // «Под сцену»: яркость и насыщенность подсветки по содержимому кадра
  // ======================================================================
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // склейка: подсветка переходит к новой сцене вместе с фильмом. Зовёт оценка движения (motionStep, ~14 раз/с по данным GPU):
  // один образец кадра, сразу новая яркость «Под сцену» и новый мягкий слой, без перетекания. flow: быстрое движение, перетекаем за CUT_FADE
  function cutNow(now, flow = false) {
    if (!F || !S.ambi || document.hidden || F.video.paused) return;
    if (now - F.cutAt < CUT_GAP) { if (!flow || !F.cutWait) F.cutWait = flow ? 'flow' : 'cut'; return; }   // дорисует главный цикл
    F.cutWait = '';
    F.cutAt = now;
    F.ad.fastUntil = now + 600;
    const L = layers(), V = vis();
    if (!V || V.full) return;
    if (!sample()) { F.cutWait = flow ? 'flow' : 'cut'; return; }
    F.sampT = now;
    if (!F.cors) {
      try { statStep(sCtx.getImageData(0, 0, sCv.width, sCv.height).data, sCv.width, sCv.height, now, !flow); }
      catch (e) { F.cors = true; }
    }
    if (L.basic) drawAmbi(now, !flow);
    if (L.soft) drawSoft(now, !flow, CUT_FADE);
    applyLook(now);
  }

  function statStep(d, w, h, now, instant) {
    F.statT = now;
    const t0 = Math.min(Math.round(F.bars.t * h), (h >> 1) - 1);
    const y0 = t0, y1 = h - t0, ch = y1 - y0;
    if (ch < 4) return;
    const eh = Math.max(1, ch * 0.12), ew = w * 0.12;
    const grid = new Float32Array(27), gn = new Float32Array(9);
    const strip = [0, 0, 0, 0], sn = [0, 0, 0, 0];
    let sY = 0, sC = 0, n = 0;
    for (let y = y0; y < y1; y += 2) {
      const gy = Math.min(2, ((y - y0) * 3 / ch) | 0);
      const top = y - y0 < eh, bot = y1 - 1 - y < eh;
      for (let x = 0; x < w; x += 2) {
        const i = (y * w + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
        const Y = (r * 54 + g * 183 + b * 19) >> 8;
        sY += Y; sC += Math.max(r, g, b) - Math.min(r, g, b); n++;
        const k = gy * 3 + Math.min(2, (x * 3 / w) | 0);
        grid[k * 3] += r; grid[k * 3 + 1] += g; grid[k * 3 + 2] += b; gn[k]++;
        if (top) { strip[0] += Y; sn[0]++; }
        if (bot) { strip[1] += Y; sn[1]++; }
        if (x < ew) { strip[2] += Y; sn[2]++; }
        if (w - 1 - x < ew) { strip[3] += Y; sn[3]++; }
      }
    }
    if (!n) return;
    for (let k = 0; k < 9; k++) for (let c = 0; c < 3; c++) grid[k * 3 + c] /= Math.max(1, gn[k]) * 255;
    const Y = sY / n / 255, C = sC / n / 255;
    // склейка: заметно сменилась раскладка цветов по кадру
    if (F.grid) {
      let diff = 0;
      for (let i = 0; i < 27; i++) diff += Math.abs(grid[i] - F.grid[i]);
      if (diff / 27 > 0.1 && now - F.cutAt > CUT_GAP + STAT_MS) { F.cutAt = now; F.softCut = true; F.ad.fastUntil = now + 600; }
    }
    F.grid = grid;
    // яркость краёв, которые видны рядом с пустыми полями
    const V = vis();
    let eS = 0, eN = 0;
    const side = V ? [V.y0 > 2, V.y1 < V.g.ph - 2, V.x0 > 2, V.x1 < V.g.pw - 2] : [true, true, false, false];
    for (let i = 0; i < 4; i++) if (side[i] && sn[i]) { eS += strip[i] / sn[i] / 255; eN++; }
    const Ye = eN ? eS / eN : Y;
    const ad = F.ad;
    // в тёмной сцене подсветка заметно тусклее; и никогда не ярче среднего по кадру
    const b = S.bright / 100;
    const dark = 0.3 + 0.7 * smooth(0.03, 0.3, Y);
    const cap = Ye * b > 0.005 ? 0.9 * Y / (Ye * b) : 1;
    ad.tg = Math.min(1, Math.max(0.12, Math.min(dark, cap)));
    // кислотные цвета чуть приглушаем
    ad.ts = 1 - 0.4 * smooth(0.15, 0.45, C);
    ad.Y = Y; ad.C = C;
    if (instant || !ad.t) { ad.g = ad.tg; ad.s = ad.ts; ad.Ys = Y; ad.t = now; }
  }

  function adaptTick(now) {
    const ad = F.ad;
    if (!ad.t) return;
    const dt = Math.min(1000, now - ad.t);
    const a = 1 - Math.exp(-dt / (now < ad.fastUntil ? ADAPT_TAU_CUT : ADAPT_TAU));
    ad.g += (ad.tg - ad.g) * a;
    ad.s += (ad.ts - ad.s) * a;
    ad.Ys += (ad.Y - ad.Ys) * a;
    ad.t = now;
  }

  // итоговые множители (с учётом переключателя «Под сцену»)
  const lookGain = () => (S.bright / 100) * (S.adapt ? F.ad.g : 1);
  const lookSat = () => (S.adapt ? F.ad.s : 1);
  const spillOn = () => S.spill && S.spillK > 0;
  // потолок яркости полос (гамма-яркость): «Под сцену» не даёт им стать заметно ярче среднего по кадру (запас 25 %)
  const spillCap = () => (S.adapt && F.ad.t ? Math.max(0.04, F.ad.Ys * 1.25 + 0.03) : 0);
  // насыщенность слоя: базовая × подстройка, но не серее 0,85
  const layerSat = (base) => Math.max(0.85, base * lookSat());

  // Итоговые картинки 2D-слоёв. До 2.4 размытие, насыщенность и яркость были CSS-свойствами слоя (filter: blur(64px) saturate(),
  // opacity с переходом .3 с, у мягкого слоя ещё переход прозрачности 1 с между двумя холстами). Переход идёт почти всегда, и
  // композитор каждые ~16 мс заново размывал слой во весь плеер: замер в полный экран на M4 — 59 кадров композиции/с вместо 27
  // и ~11 млн пикселей на кадр вместо 0 (видео шло отдельным слоем CoreAnimation без перерисовки). Теперь всё это делает
  // холст PAINT_W×N (ctx.filter на крошечной картинке), CSS только растягивает его билинейно. Перерисовка лишь при изменении:
  // перетекание мягкого слоя по кадрам видео (rVFC), яркость/насыщенность «Под сцену» шагом 0,01/0,04, базовый слой на тике.
  const q = (x, st) => Math.round(x / st) * st;
  function paintTo(cv, x, W, H, srcs, sigma, sat, g) {
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, W, H);
    x.filter = `blur(${sigma.toFixed(2)}px) saturate(${sat.toFixed(2)})`;
    for (const [src, a] of srcs) { if (a <= 0) continue; x.globalAlpha = a; x.drawImage(src, 0, 0, W, H); }
    x.filter = 'none';
    x.globalAlpha = 1;
    // яркость (бывшая opacity слоя): умножаем альфу всей картинки
    x.globalCompositeOperation = 'destination-in';
    x.fillStyle = `rgba(0,0,0,${Math.max(0, Math.min(1, g)).toFixed(3)})`;
    x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'source-over';
  }
  function paintSoft(now, force) {
    const sf = F.soft;
    if (!sf.t) return;
    if (!force && now - sf.pt < (sf.fadeAt ? (sf.fade < SOFT_FADE ? 0 : FADE_STEP_MS) : now < F.ad.fastUntil ? 100 : LOOK_STEP_MS)) return;
    const c0 = sf.cv[0];
    const W = PAINT_W, H = Math.max(2, Math.round(W * c0.height / c0.width));
    const p = sf.fadeAt ? Math.min(1, (now - sf.fadeAt) / sf.fade) : 1;
    if (p >= 1) sf.fadeAt = 0;
    const g = q(0.7 * lookGain(), 0.01), sat = q(layerSat(SAT.soft), 0.04), pq = q(p, 0.01);
    const key = `${pq}|${g}|${sat}|${sf.top}|${W}x${H}`;
    if (key === sf.key) return;
    sf.key = key;
    sf.pt = now;
    const cur = sf.top ? 1 : 0;   // новый кадр
    paintTo(sf.el, sf.ex, W, H, pq < 1 ? [[sf.cv[1 - cur], 1], [sf.cv[cur], pq]] : [[sf.cv[cur], 1]], softBlur() * W / sf.Wb, sat, g);
    if (F.seam.g) paintSeam();
  }
  function paintBasic() {
    if (!F.ambT) return;
    const A = F.acc;
    const W = PAINT_W, H = Math.max(2, Math.round(W * A.height / A.width));
    const g = q(lookGain(), 0.01), sat = q(layerSat(SAT.basic), 0.04);
    const key = `${F.ambT}|${g}|${sat}|${W}x${H}`;
    if (key === F.bkey) return;
    F.bkey = key;
    const V = vis();
    const Wb = V ? V.g.pw + 4 * S.blur : 1000;
    paintTo(F.canvas, F.cctx, W, H, [[A, 1]], S.blur * W / Wb, sat, g);
    if (F.seam.g) paintSeam();
  }
  function applyLook(now) {
    if (!F || !S.ambi) return;
    const L = layers();
    if (L.soft) paintSoft(now || performance.now());
    if (L.basic) paintBasic();
  }
  // перетекание мягкого слоя по кадрам видео: обновления совпадают с кадрами, лишних кадров композиции нет
  function paintHook(cur) {
    const v = cur.video;
    if (!v.requestVideoFrameCallback) return;
    const onVF = (now) => {
      if (F !== cur) return;
      cur.pvfc = v.requestVideoFrameCallback(onVF);
      if (S.ambi && cur.soft.fadeAt && !document.hidden) safe(() => paintSoft(now));
    };
    cur.pvfc = v.requestVideoFrameCallback(onVF);
  }
