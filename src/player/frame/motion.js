//! движение камеры для продолжения кадра
  // ======================================================================
  // Движение камеры в полосах: общий сдвиг между соседними крошечными кадрами яркости
  // (96×48, их отдаёт GPU вместе с продолжением). Дальняя часть продолжения смещается вдоль движения
  // и плавно возвращается на место, когда камера останавливается (см. flowTick и WGSL_FINAL)
  // ======================================================================
  function newMo() {
    return { m: [0, 0], O: [0, 0], prev: null, pmt: 0, issueMt: -1, t: 0, wall: 0, conf: 0, hl: 0, state: '', mads: [0, 0] };
  }
  function resetMo() {
    if (!F) return;
    const mo = F.mo;
    mo.m = [0, 0]; mo.O = [0, 0]; mo.prev = null; mo.issueMt = -1; mo.conf = 0; mo.state = ''; mo.mads = [0, 0];
  }

  const MCW = MOT_W >> 1, MCH = MOT_H >> 1;
  const mA = new Uint8Array(MCW * MCH), mB = new Uint8Array(MCW * MCH);
  const down2 = (a, o) => {
    for (let y = 0; y < MCH; y++) {
      for (let x = 0, i = 2 * y * MOT_W; x < MCW; x++, i += 2) o[y * MCW + x] = (a[i] + a[i + 1] + a[i + MOT_W] + a[i + MOT_W + 1] + 2) >> 2;
    }
  };
  // кривая ярких мест (как в WGSL_FINAL) в зависимости от гамма-яркости 0..255
  const HL_LUT = new Float32Array(256);
  for (let i = 0; i < 256; i++) HL_LUT[i] = smooth(0.08, 0.5, Math.pow(i / 255, 2.2));

  // сдвиг содержимого a→b: b(x, y) ≈ a(x−dx, y−dy). Грубый перебор по 48×24, уточнение ±1 и парабола
  function estimateShift(a, b) {
    down2(a, mA); down2(b, mB);
    const RX = 4, RY = 3, nC = (MCW - 2 * RX) * (MCH - 2 * RY);
    let best = 1e12, bx = 0, by = 0, sum = 0, n = 0;
    for (let dy = -RY; dy <= RY; dy++) {
      for (let dx = -RX; dx <= RX; dx++) {
        let sad = 0;
        for (let y = RY; y < MCH - RY; y++) {
          let i = y * MCW + RX, j = (y - dy) * MCW + RX - dx;
          for (let x = RX; x < MCW - RX; x++, i++, j++) sad += Math.abs(mB[i] - mA[j]);
        }
        sum += sad; n++;
        const adj = sad * (1 + 0.003 * (Math.abs(dx) + Math.abs(dy)));   // при равенстве — к покою
        if (adj < best) { best = adj; bx = dx; by = dy; }
      }
    }
    const meanC = sum / n / nC;
    const FX = 10, FY = 8, nF = (MOT_W - 2 * FX) * (MOT_H - 2 * FY), memo = new Map();
    const sadAt = (dx, dy) => {
      const key = dx * 64 + dy;
      let v = memo.get(key);
      if (v === undefined) {
        let sad = 0;
        for (let y = FY; y < MOT_H - FY; y++) {
          let i = y * MOT_W + FX, j = (y - dy) * MOT_W + FX - dx;
          for (let x = FX; x < MOT_W - FX; x++, i++, j++) sad += Math.abs(b[i] - a[j]);
        }
        v = sad / nF;
        memo.set(key, v);
      }
      return v;
    };
    const cx = 2 * bx, cy = 2 * by;
    let fb = 1e9, fx = cx, fy = cy;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const v = sadAt(cx + dx, cy + dy);
      if (v < fb) { fb = v; fx = cx + dx; fy = cy + dy; }
    }
    const par = (m, c, p) => { const d = m - 2 * c + p; return d > 1e-6 ? Math.max(-0.5, Math.min(0.5, 0.5 * (m - p) / d)) : 0; };
    const sx = fx + par(sadAt(fx - 1, fy), fb, sadAt(fx + 1, fy));
    const sy = fy + par(sadAt(fx, fy - 1), fb, sadAt(fx, fy + 1));
    // текстура: средний горизонтальный градиент (плоский кадр → оценка бессмысленна)
    let tex = 0, avg = 0;
    for (let y = FY; y < MOT_H - FY; y += 2) for (let x = FX; x < MOT_W - FX; x += 2) { tex += Math.abs(b[y * MOT_W + x + 1] - b[y * MOT_W + x]); avg += b[y * MOT_W + x]; }
    const nT = ((MOT_H - 2 * FY) >> 1) * ((MOT_W - 2 * FX) >> 1);
    tex /= nT; avg /= nT;
    return { sx, sy, mad: fb, conf: meanC > 0 ? 1 - (best / nC) / meanC : 0, tex, avg, edge: Math.abs(bx) === RX || Math.abs(by) === RY };
  }

  function motionStep(img, mt) {
    const mo = F.mo, now = performance.now();
    // яркие места у кромок кадра (для панели): 8 блоков вдоль верха и низа, 4 вдоль боков
    let hl = 0;
    const blk = (x0, x1, y0, y1) => {
      let sm = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) sm += HL_LUT[img[y * MOT_W + x]];
      hl = Math.max(hl, sm / ((x1 - x0) * (y1 - y0)));
    };
    for (let k = 0; k < 8; k++) { blk(k * 12, k * 12 + 12, 0, 4); blk(k * 12, k * 12 + 12, MOT_H - 4, MOT_H); }
    for (let k = 0; k < 4; k++) { blk(0, 4, k * 12, k * 12 + 12); blk(MOT_W - 4, MOT_W, k * 12, k * 12 + 12); }
    mo.hl += (hl - mo.hl) * 0.3;

    const prev = mo.prev, dtm = mt - mo.pmt, dtw = Math.min(0.5, mo.wall ? (now - mo.wall) / 1000 : 0.1);
    mo.prev = img; mo.pmt = mt; mo.wall = now;
    const rate = F.video.playbackRate || 1;
    let meas = null;
    mo.state = '';
    if (prev && dtm > 0.03 && dtm < 0.4) {
      const e = estimateShift(prev, img);
      mo.conf = e.conf;
      // склейка: никакой сдвиг не совмещает кадры (на настоящем фильме уверенность 0,04–0,21 против 0,53+ внутри сцены),
      // и разница заметна относительно яркости кадра: так ловятся и тёмные сцены. Быстрое движение (бой, погоня) даёт то же самое, но подряд,
      // а склейка — одиночный всплеск: разница в 1,5 раза больше двух предыдущих. Подряд — полосы перетекают за CUT_FADE.
      // Tears of Steel и Sintel целиком: склейки резко 238 из 249, движение резко 138 вместо 666
      const jump = e.conf < 0.35 && e.mad > Math.max(2.5, 0.2 * e.avg), lone = e.mad > 1.5 * Math.max(mo.mads[0], mo.mads[1]);
      mo.mads = [mo.mads[1], e.mad];
      if (jump && lone) {
        mo.m = [0, 0]; mo.O = [0, 0]; mo.state = 'cut';
        cutNow(now);
      } else if (jump) {
        mo.state = 'weak';
        cutNow(now, true);
      } else if (e.conf >= 0.3 && e.tex >= 1.2 && !e.edge) {
        meas = [e.sx / MOT_W / dtm * rate, e.sy / MOT_H / dtm * rate];
      } else mo.state = 'weak';
    }
    if (!S.motion) return;
    if (meas) {
      const a = 1 - Math.exp(-dtw / MOT_TAU);
      mo.m[0] += (meas[0] - mo.m[0]) * a;
      mo.m[1] += (meas[1] - mo.m[1]) * a;
    } else {
      const k = Math.exp(-dtw / 0.5);
      mo.m[0] *= k; mo.m[1] *= k;
    }
  }

  // смещение продолжения: утекающий интегратор скорости (с мёртвой зоной), на паузе и без движения → 0
  function flowTick(now) {
    const mo = F.mo, dt = mo.t ? Math.min(0.1, (now - mo.t) / 1000) : 0;
    mo.t = now;
    if (!S.motion || F.video.paused) { mo.O = [0, 0]; if (F.video.paused) mo.m = [0, 0]; return; }
    const k = Math.exp(-dt / FLOW_TAU);
    for (let i = 0; i < 2; i++) {
      const m = mo.m[i], dz = Math.max(0, Math.abs(m) - 0.015) * Math.sign(m);
      mo.O[i] = Math.max(-FLOW_MAX, Math.min(FLOW_MAX, mo.O[i] * k + dz * FLOW_K * dt));
    }
  }

  const uiOpen = () => !!ui && ui.pop.classList.contains('open');
