//! анализ сцены по гистограмме и автоподстройка
  // ======================================================================
  // Анализ сцены → автоподстройка
  // ======================================================================
  const MANUAL = { detailMul: 1, shadowMul: 0.4, blackPt: 0, sharpMul: 1, debandMul: 1 };
  const AUTO_START = { detailMul: 1, shadowMul: 0.5, blackPt: 0, sharpMul: 1, debandMul: 1 };
  const clamp01 = (x) => Math.min(1, Math.max(0, x));

  function sceneStats(h) {
    let total = 0;
    for (let i = 0; i < HIST_BINS; i++) total += h[i];
    if (total < 200) return null;
    let mean = 0, sq = 0, acc = 0, p1 = -1, p99 = -1;
    for (let i = 0; i < HIST_BINS; i++) {
      const v = (i + 0.5) / HIST_BINS, f = h[i] / total;
      mean += v * f; sq += v * v * f;
      acc += f;
      if (p1 < 0 && acc >= 0.01) p1 = v;
      if (p99 < 0 && acc >= 0.99) p99 = v;
    }
    const norm = Array.from(h, (x) => x / total);
    return { mean, std: Math.sqrt(Math.max(0, sq - mean * mean)), p1, p99, norm };
  }

  // что хотим для этой сцены
  function targetsFor(s) {
    const dark = clamp01((0.28 - s.mean) / 0.22);      // тёмная сцена
    const flat = clamp01((0.17 - s.std) / 0.10);       // мутная, малоконтрастная
    // «молочный» чёрный: самое тёмное в кадре заметно выше нуля. Не трогаем почти однотонные кадры
    const blackPt = s.p99 - s.p1 > 0.25 ? Math.min(0.06, Math.max(0, s.p1 - 0.015)) * 0.5 : 0;
    return {
      detailMul: 0.8 + 0.4 * flat,
      shadowMul: 0.15 + 1.0 * dark,   // в светлых сценах тени почти не трогаем
      blackPt,
      sharpMul: 1 - 0.45 * dark,      // в темноте шум, резкость слабее
      debandMul: 1 + 1.2 * dark,      // в темноте ступеньки, deband сильнее
    };
  }

  function onStats(cur, h) {
    const s = sceneStats(h);
    if (!s) return;
    const now = performance.now();
    let cut = false;
    if (cur.prevNorm) {
      let d = 0;
      for (let i = 0; i < HIST_BINS; i++) d += Math.abs(s.norm[i] - cur.prevNorm[i]);
      cut = d > 0.6;                  // склейка: подстраиваемся быстро
      if (cut) cur.cutT = now;
    }
    cur.prevNorm = s.norm;
    const dt = cur.statsT ? (now - cur.statsT) / 1000 : 1;
    cur.statsT = now;
    // ключ сцены для HDR: вспышка поднимает среднюю яркость кадра, но ключ догоняет её медленно (τ 2 с), а падает быстро (τ 0,5 с)
    if (!cur.Tset) { cur.T = s.mean; cur.Tset = true; }
    else cur.T += (s.mean - cur.T) * (1 - Math.exp(-dt / (s.mean > cur.T ? (cut ? 0.8 : 2.0) : (cut ? 0.12 : 0.5))));
    const k = 1 - Math.exp(-dt / (cut ? 0.12 : 1.2));
    const t = targetsFor(s);
    for (const key in t) cur.A[key] += (t[key] - cur.A[key]) * k;
    cur.scene = s;
    if (cut) cur.cuts++;
  }

  // свет атмосферы и «насколько дымка применима» из гистограммы тёмного канала
  const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lum3 = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

  function onDehaze(cur, u) {
    const N = cur.qw * cur.qh;
    const dh = cur.dh;
    if (!N || !dh) return;
    const now = performance.now();
    // 0,1% самых светлых пикселей тёмного канала (бины с D >= 1/8)
    const target = Math.max(8, Math.round(N * 0.001));
    let acc = 0;
    const sum = [0, 0, 0];
    for (let b = 255; b >= 32 && acc < target; b--) {
      acc += u[b]; sum[0] += u[256 + b]; sum[1] += u[512 + b]; sum[2] += u[768 + b];
    }
    const valid = acc >= target * 0.5 && acc > 0;
    const est = valid ? sum.map((x) => Math.min(0.97, Math.max(0.2, x / acc / 255))) : dh.A;
    const al = lum3(est);
    // тёмные сцены и сцены без светлой «воздушной» точки дымкой не портим
    const sc = cur.scene ? cur.scene.mean : 0.3;
    const mulT = valid ? smooth(0.12, 0.30, sc) * smooth(0.35, 0.55, al) : 0;
    const cut = cur.cutT && now - cur.cutT < 500;
    const dt = dh.t ? (now - dh.t) / 1000 : 1;
    dh.t = now;
    const k = cur.video.paused ? 1 : 1 - Math.exp(-dt / (cut ? 0.12 : 1.0));      // на паузе замер один: берём целиком
    if (!dh.have && valid) { dh.A = est.slice(); dh.have = true; }
    else if (valid) for (let i = 0; i < 3; i++) dh.A[i] += (est[i] - dh.A[i]) * k;
    dh.mul += (mulT - dh.mul) * k;
    // средняя прозрачность (по гистограмме, до уточнения) — для строки состояния
    const omega = 0.9 * S.dehaze / 100 * dh.mul, aL = Math.max(lum3(dh.A), 0.2);
    let tm = 0;
    for (let b = 0; b < 256; b++) tm += u[b] * Math.min(1, Math.max(0.25, 1 - omega * ((b + 0.5) / 256) / aL));
    dh.tmean = tm / N;
  }
