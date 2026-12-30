//! вычитание английской речи из куска озвучки: порт tools/voiceover/chunk.py число в число (тело Worker)
// Функция самодостаточна: в Worker уходит её текст. Всё моно, 48 кГц, Float32Array или Float64Array.
// clean(dub, orig, speech, left, right) -> { out, tail, sure, fit, matched }: dub = [сосед | кусок | сосед], orig то же место оригинала,
// speech речь, найденная сетью в orig; left, right отсчёты соседей. tail: ещё FADE отсчётов после куска, для стыка со следующим.
// fit 0..1: какая доля оригинала узнаётся в озвучке, пока в нём говорят; выше 0,9 речь убрана, ниже дорожки совпадают лишь местами.
// Убирать нечего или дорожки не совпали: matched = false, out и tail как были.
function voiceDsp() {
  const SR = 48000, WIN = 2048, HOP = 512, BINS = WIN / 2 + 1;
  const DOWN = 4, TAPS = 63, FAR = SR / DOWN, LOOK = 6 * SR / DOWN, LOOK_STEP = SR / DOWN, LOOK_FFT = 2 ** 17, LOOK_BAND = [150, 5000], SURE = 8, SAME = 1200;
  const FINE = 8192, FINE_STEP = 1024, NEAR = 1200, FINE_BAND = [200, 6000], JUMP = 3, JUMP_COST = 0.1, LEAP = 12, CALM = 4, TAPS_AT = 16, PHASES = 64;
  const HALF = 12, BAND_MIN = 8, BAND_GROW = 0.1, PASSES = 2, LOUDEST = 8;
  const LOW = 0.05, FULL = 0.5, VOICE = [200, 4000], SAID = [0.3, 0.7], HISS = [3000, 4000], AROUND = 14, BODY = [60, 2000];
  const SHOT = [0.1, 0.4], BEFORE = 40, STILL = 4;
  const TIE = [0.12, 0.25], SILENT = 1e-8, REACH = 64, FADE = 1024;
  const DIRT = [0.08, 3], FLOOR = [0.25, 0.03], TALK = [200, 3000], TALKS = [0.2, 0.6];
  const hann = (n, div) => Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / div));
  const HANN = hann(WIN, WIN), HZ = Float64Array.from({ length: BINS }, (_, k) => k * SR / WIN);
  const clip = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const ramp = (x, lo, hi) => clip((x - lo) / (hi - lo), 0, 1);

  // ---------- БПФ ----------
  const tables = new Map();
  function table(n) {
    let t = tables.get(n);
    if (t) return t;
    const rev = new Uint32Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
    for (let i = 1; i < n; i++) rev[i] = (rev[i >> 1] >> 1) | (i & 1 ? n >> 1 : 0);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
    tables.set(n, t = { rev, cos, sin });
    return t;
  }
  function fft(re, im) {
    const n = re.length, { rev, cos, sin } = table(n);
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) { let v = re[i]; re[i] = re[j]; re[j] = v; v = im[i]; im[i] = im[j]; im[j] = v; }
    }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2, step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let j = i, k = 0; j < i + half; j++, k += step) {
          const a = re[j + half] * cos[k] - im[j + half] * sin[k], b = re[j + half] * sin[k] + im[j + half] * cos[k];
          re[j + half] = re[j] - a; im[j + half] = im[j] - b;
          re[j] += a; im[j] += b;
        }
      }
    }
  }
  // x длиной до n (дальше нули) -> [re, im] длиной n/2+1
  function rfft(x, n) {
    const m = n / 2, zr = new Float64Array(m), zi = new Float64Array(m), { cos, sin } = table(n);
    for (let i = 0; i < x.length; i++) if (i & 1) zi[i >> 1] = x[i]; else zr[i >> 1] = x[i];
    fft(zr, zi);
    const re = new Float64Array(m + 1), im = new Float64Array(m + 1);
    for (let k = 0; k <= m; k++) {
      const a = k % m, b = (m - k) % m;
      const er = (zr[a] + zr[b]) / 2, ei = (zi[a] - zi[b]) / 2, or = (zi[a] + zi[b]) / 2, oi = (zr[b] - zr[a]) / 2;
      const c = k < m ? cos[k] : -1, s = k < m ? sin[k] : 0;
      re[k] = er + c * or - s * oi; im[k] = ei + c * oi + s * or;
    }
    return [re, im];
  }
  // обратное: мнимые части нулевой и последней клетки не считаются, как в numpy
  function irfft(re, im) {
    const m = re.length - 1, n = 2 * m, zr = new Float64Array(m), zi = new Float64Array(m), { cos, sin } = table(n);
    for (let k = 0; k < m; k++) {
      const b = m - k, xi = k ? im[k] : 0, yi = b < m ? im[b] : 0;
      const er = (re[k] + re[b]) / 2, ei = (xi - yi) / 2, dr = (re[k] - re[b]) / 2, di = (xi + yi) / 2;
      const or = dr * cos[k] + di * sin[k], oi = di * cos[k] - dr * sin[k];
      zr[k] = er - oi; zi[k] = -(ei + or);        // сопряжение: прямое БПФ вместо обратного
    }
    fft(zr, zi);
    const x = new Float64Array(n);
    for (let k = 0; k < m; k++) { x[2 * k] = zr[k] / m; x[2 * k + 1] = -zi[k] / m; }
    return x;
  }

  // ---------- общее ----------
  // n отсчётов с места a, за краями нули; window: сразу умножить на окно
  function cut(x, a, n, window) {
    const out = new Float64Array(n), lo = Math.max(a, 0), hi = Math.min(a + n, x.length);
    for (let i = lo; i < hi; i++) out[i - a] = x[i];
    if (window) for (let i = 0; i < n; i++) out[i] *= window[i];
    return out;
  }
  // среднее по 2k+1 кадрам вдоль времени, у краёв короче; x: кадры подряд по w чисел
  function smooth(x, w, k) {
    const T = x.length / w, out = new Float64Array(x.length), sum = new Float64Array((T + 1) * w);
    for (let i = 0; i < x.length; i++) sum[i + w] = sum[i] + x[i];
    for (let t = 0; t < T; t++) {
      const hi = Math.min(t + k + 1, T), lo = Math.max(t - k, 0);
      for (let c = 0; c < w; c++) out[t * w + c] = (sum[hi * w + c] - sum[lo * w + c]) / (hi - lo);
    }
    return out;
  }
  // взаимная корреляция с выравниванием спектра, сдвиги -far..far, в долях разброса
  function gcc(d, o, size, band, sr, far, power) {
    const [dr, di] = rfft(d, size), [or, oi] = rfft(o, size), re = new Float64Array(dr.length), im = new Float64Array(dr.length);
    for (let k = 0; k < dr.length; k++) {
      const f = k * sr / size;
      if (!(f > band[0] && f < band[1])) continue;
      const a = dr[k] * or[k] + di[k] * oi[k], b = di[k] * or[k] - dr[k] * oi[k], g = 1 / (Math.pow(Math.hypot(a, b), power) + 1e-9);
      re[k] = a * g; im[k] = b * g;
    }
    const c = irfft(re, im), out = new Float64Array(2 * far + 1);
    out.set(c.subarray(c.length - far), 0);
    out.set(c.subarray(0, far + 1), far);
    let mean = 0, dev = 0;
    for (const v of out) mean += v;
    mean /= out.length;
    for (const v of out) dev += (v - mean) ** 2;
    const k = 1 / (Math.sqrt(dev / out.length) + 1e-12);
    for (let i = 0; i < out.length; i++) out[i] *= k;
    return out;
  }
  const argmax = (x) => { let k = 0; for (let i = 1; i < x.length; i++) if (x[i] > x[k]) k = i; return k; };
  const median = (list) => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  // ---------- 1. грубый сдвиг ----------
  const FIR = (() => {
    const fir = new Float64Array(TAPS);
    let sum = 0;
    for (let i = 0; i < TAPS; i++) {
      const t = i - (TAPS >> 1), x = 2 * LOOK_BAND[1] / SR * t;
      fir[i] = (x ? Math.sin(Math.PI * x) / (Math.PI * x) : 1) * (0.5 + 0.5 * Math.cos(2 * Math.PI * t / (TAPS + 1)));
      sum += fir[i];
    }
    for (let i = 0; i < TAPS; i++) fir[i] /= sum;
    return fir;
  })();
  function thin(x) {
    const out = new Float64Array(Math.ceil(x.length / DOWN)), half = TAPS >> 1;
    for (let i = 0; i < out.length; i++) {
      const at = i * DOWN + half;
      let s = 0;
      for (let k = Math.max(0, at - x.length + 1); k < Math.min(TAPS, at + 1); k++) s += FIR[k] * x[at - k];
      out[i] = s;
    }
    return out;
  }
  // раз в секунду: [место, сдвиг, уверенность], отсчёты 48 кГц
  function anchors(dub, orig) {
    const d = thin(dub), o = thin(orig), w = hann(LOOK, LOOK - 1), out = [];
    for (let a = 0; a < Math.max(1, d.length - LOOK + 1); a += LOOK_STEP) {
      const c = gcc(cut(d, a, LOOK, w), cut(o, a, LOOK, w), LOOK_FFT, LOOK_BAND, SR / DOWN, FAR, 1), k = argmax(c);
      out.push([(a + LOOK / 2) * DOWN, (k - FAR) * DOWN, c[k]]);
    }
    return out;
  }
  // куски одного монтажа: подряд идущие уверенные точки с близким сдвигом, не меньше двух (в коротком хвосте хватит одной) -> [от, до, сдвиг]
  function scenes(points) {
    const runs = [];
    for (const [at, lag, sure] of points) {
      if (sure < SURE) continue;
      const last = runs[runs.length - 1];
      if (last && Math.abs(lag - last[last.length - 1][1]) <= SAME) last.push([at, lag]); else runs.push([[at, lag]]);
    }
    return runs.filter((r) => r.length > 1 || points.length === 1).map((r) => [r[0][0], r[r.length - 1][0], Math.trunc(median(r.map((x) => x[1])))]);
  }

  // ---------- 2. точный сдвиг (Витерби) ----------
  // Для каждого отсчёта [a, b). Между скачками сдвиг плывёт плавно. Скачки бывают, если озвучку растягивали под другую скорость фильма:
  // она склеена из блоков 0,1-0,2 с, и у каждого свой сдвиг
  function track(dub, orig, base, a, b) {
    const at = [], C = [], w = hann(FINE, FINE - 1), size = 2 * NEAR + 1;
    for (let t = a; t < Math.max(a + 1, b); t += FINE_STEP) {
      at.push(t);
      C.push(gcc(cut(dub, t - FINE / 2, FINE, w), cut(orig, t - FINE / 2 - base, FINE, w), 2 * FINE, FINE_BAND, SR, NEAR, 0.8));
    }
    let cost = C[0];
    const back = [];
    for (let i = 1; i < C.length; i++) {
      const next = new Float64Array(size), from = new Int16Array(size), top = argmax(cost), leap = cost[top] - LEAP;
      for (let n = 0; n < size; n++) {
        let best = leap, arg = top;
        for (let s = Math.max(-JUMP, -n); s <= JUMP && n + s < size; s++) {
          const v = cost[n + s] - JUMP_COST * s * s;
          if (v >= best) { best = v; arg = n + s; }
        }
        from[n] = arg; next[n] = best + C[i][n];
      }
      back.push(from); cost = next;
    }
    const path = [argmax(cost)];
    for (let i = back.length - 1; i >= 0; i--) path.push(back[i][path[path.length - 1]]);
    path.reverse();
    const peak = Float64Array.from(path, (k, i) => {      // вершина между отсчётами: парабола по трём точкам
      const p = clip(k, 1, size - 2), l = C[i][p - 1], m = C[i][p], r = C[i][p + 1];
      return base - NEAR + p + clip(0.5 * (l - r) / Math.min(l - 2 * m + r, -1e-9), -0.5, 0.5);
    });
    const runs = [];
    for (let i = 0, from = 0; i < path.length; i++) {
      if (i + 1 < path.length && Math.abs(path[i + 1] - path[i]) <= JUMP) continue;
      runs.push({ at: at.slice(from, i + 1), lag: smooth(peak.subarray(from, i + 1), 1, CALM) });
      from = i + 1;
    }
    const delay = new Float64Array(b - a);
    let start = a;
    runs.forEach((run, j) => {
      const next = runs[j + 1], n = run.at.length - 1;
      const end = next ? border(dub, orig, Math.max(start, run.at[n] - FINE / 4), next.at[0] + FINE / 4, run.lag[n], next.lag[0]) : b;
      for (let i = start, k = 0; i < end; i++) {
        while (k < n && run.at[k + 1] < i) k++;
        const u = k < n ? clip((i - run.at[k]) / FINE_STEP, 0, 1) : 0;
        delay[i - a] = u ? run.lag[k] * (1 - u) + run.lag[k + 1] * u : run.lag[k];
      }
      start = end;
    });
    return delay;
  }
  // где внутри [a, b) сдвиг before сменяется на after: слева больше похоже одно, справа другое
  function border(dub, orig, a, b, before, after) {
    // разность соседних отсчётов: иначе решают одни низы
    const step = (x, lag) => { const c = cut(x, a - 1 - Math.round(lag), b - a + 1); return c.subarray(1).map((v, i) => v - c[i]); };
    const d = step(dub, 0), x = step(orig, before), y = step(orig, after), power = (v) => v.reduce((s, q) => s + q * q, 0);
    const g = Math.sqrt(power(d) / (power(x) + power(y) + 1e-12) * 2);
    let sum = 0, top = 0, at = 0;
    for (let i = 0; i < d.length; i++) {
      sum += (d[i] - g * y[i]) ** 2 - (d[i] - g * x[i]) ** 2;
      if (sum > top) { top = sum; at = i + 1; }
    }
    return a + at;
  }
  const SINC = Array.from({ length: PHASES + 1 }, (_, p) => {
    const f = Float64Array.from({ length: TAPS_AT }, (_, i) => {
      const t = i - TAPS_AT / 2 + 1 - p / PHASES;
      return (t ? Math.sin(Math.PI * t) / (Math.PI * t) : 1) * (0.5 + 0.5 * Math.cos(2 * Math.PI * t / (TAPS_AT + 1)));
    });
    const sum = f.reduce((s, v) => s + v, 0);
    return f.map((v) => v / sum);
  });
  // x, сдвинутый на delay отсчётов, на участке с места a; вне участка нули, длина как у x
  function moved(x, a, delay) {
    const out = new Float64Array(x.length);
    for (let i = 0; i < delay.length; i++) {
      const where = a + i - delay[i], whole = Math.floor(where), f = SINC[Math.round((where - whole) * PHASES)], from = whole - TAPS_AT / 2 + 1;
      let sum = 0;
      for (let k = Math.max(0, -from), n = Math.min(TAPS_AT, x.length - from); k < n; k++) sum += x[from + k] * f[k];
      out[a + i] = sum;
    }
    return out;
  }

  // ---------- 3. передача ----------
  // кадры спектра подряд
  function spectra(x, starts) {
    const re = new Float64Array(starts.length * BINS), im = new Float64Array(starts.length * BINS);
    starts.forEach((s, t) => {
      const [r, i] = rfft(cut(x, s, WIN, HANN), WIN);
      re.set(r, t * BINS); im.set(i, t * BINS);
    });
    return { re, im };
  }
  const EDGES = (() => {
    const e = [0];
    while (e[e.length - 1] < BINS) { const last = e[e.length - 1]; e.push(Math.min(BINS, last + Math.max(BAND_MIN, Math.floor(BAND_GROW * last)))); }
    if (e[e.length - 1] - e[e.length - 2] < BAND_MIN) e.splice(e.length - 2, 1);
    return e;
  })();
  const BANDS = EDGES.length - 1, MIDS = Float64Array.from({ length: BANDS }, (_, i) => (EDGES[i] + EDGES[i + 1] - 1) / 2);
  const NEXT = new Int32Array(BINS), PART = new Float64Array(BINS);      // для клетки: левая полоса и доля до следующей
  for (let k = 0, j = 0; k < BINS; k++) {
    while (j < BANDS - 2 && MIDS[j + 1] <= k) j++;
    NEXT[k] = j; PART[k] = clip((k - MIDS[j]) / (MIDS[j + 1] - MIDS[j]), 0, 1);
  }
  // суммы клеток по полосам: [кадры, клетки] -> [кадры, полосы]; value(n): что суммировать
  function byBand(T, value) {
    const out = new Float64Array(T * BANDS);
    for (let t = 0, n = 0; t < T; t++) for (let b = 0; b < BANDS; b++) for (let k = EDGES[b]; k < EDGES[b + 1]; k++, n++) out[t * BANDS + b] += value(n);
    return out;
  }
  // и обратно, прямыми между серединами полос: значение клетки k кадра t
  const between = (x, t, k) => { const j = t * BANDS + NEXT[k], u = PART[k]; return x[j] * (1 - u) + x[j + 1] * u; };
  // H(время, частота): озвучка = H * оригинал + остальное. И связь дорожек 0..1 по полосам
  function transfer(X, Y) {
    const N = X.re.length, T = N / BINS, w = new Float64Array(N).fill(1), H = { re: new Float64Array(N), im: new Float64Array(N) };
    const rest = new Float64Array(N), mag = new Float64Array(N);
    let tie;
    for (let pass = 0; pass < PASSES; pass++) {
      let xr = byBand(T, (n) => w[n] * (X.re[n] * Y.re[n] + X.im[n] * Y.im[n]));
      let xi = byBand(T, (n) => w[n] * (X.im[n] * Y.re[n] - X.re[n] * Y.im[n]));
      let yy = byBand(T, (n) => w[n] * (Y.re[n] ** 2 + Y.im[n] ** 2));
      xr = smooth(xr, BANDS, HALF); xi = smooth(xi, BANDS, HALF); yy = smooth(yy, BANDS, HALF);
      if (pass === PASSES - 1) {
        const xx = smooth(byBand(T, (n) => w[n] * (X.re[n] ** 2 + X.im[n] ** 2)), BANDS, HALF);
        tie = Float64Array.from(xx, (v, j) => (xr[j] ** 2 + xi[j] ** 2) / (v * yy[j] + 1e-20));
      }
      for (let j = 0; j < xr.length; j++) {
        const g = 1 / (yy[j] + 1e-12), a = xr[j] * g, b = xi[j] * g, k = Math.min(1, LOUDEST / (Math.hypot(a, b) + 1e-12));
        xr[j] = a * k; xi[j] = b * k;
      }
      for (let t = 0, n = 0; t < T; t++) {
        for (let k = 0; k < BINS; k++, n++) {
          const hr = between(xr, t, k), hi = between(xi, t, k);
          H.re[n] = hr; H.im[n] = hi;
          const pr = hr * Y.re[n] - hi * Y.im[n], pi = hr * Y.im[n] + hi * Y.re[n];
          rest[n] = (X.re[n] - pr) ** 2 + (X.im[n] - pi) ** 2;
          mag[n] = pr * pr + pi * pi;
        }
      }
      if (pass === PASSES - 1) break;
      const calm = smooth(rest, BINS, 1);
      for (let n = 0; n < N; n++) w[n] = 1 / (calm[n] + 1e-3 * mag[n] + 1e-9);
    }
    return { H, tie };
  }

  // наибольшее по ±AROUND кадрам
  const nearby = (x) => Float64Array.from(x, (_, t) => {
    let top = -Infinity;
    for (let i = Math.max(0, t - AROUND); i < Math.min(x.length, t + AROUND + 1); i++) top = Math.max(top, x[i]);
    return top;
  });
  // ---------- 4. маска речи ----------
  function speechMask(Y, Z) {
    const N = Y.re.length, T = N / BINS, m = new Float64Array(N), said = new Float64Array(T), voice = new Float64Array(T), rest = new Float64Array(T);
    for (let t = 0, n = 0; t < T; t++) {
      let speech = 0, all = 0;
      for (let k = 0; k < BINS; k++, n++) {
        const z = Z.re[n] ** 2 + Z.im[n] ** 2, y = Y.re[n] ** 2 + Y.im[n] ** 2;
        m[n] = ramp(Math.sqrt(z) / (Math.sqrt(y) + 1e-9), LOW, FULL);
        if (HZ[k] > VOICE[0] && HZ[k] < VOICE[1]) { speech += z; all += y; }
        if (HZ[k] > BODY[0] && HZ[k] < BODY[1]) { voice[t] += z; rest[t] += y; }
      }
      said[t] = ramp(speech / (all + 1e-9), SAID[0], SAID[1]);
    }
    // верха берём рядом с речью, только если в них всплески, а не ровный фон, и это не выстрел: у него громкий низ, который сеть речью не считает
    const around = nearby(voice);
    const near = smooth(nearby(said).map((v, t) => v * (1 - ramp(Math.max(0, rest[t] - voice[t]) / (around[t] + 1e-9), SHOT[0], SHOT[1]))), 1, 2);
    const loud = smooth(byBand(T, (n) => Y.re[n] ** 2 + Y.im[n] ** 2), BANDS, 2), extra = new Float64Array(loud.length);
    for (let t = 0; t < T; t++) {
      for (let band = 0; band < BANDS; band++) {
        let still = Infinity;
        for (let i = Math.max(0, t - BEFORE); i < Math.min(T, t + BEFORE + 1); i++) still = Math.min(still, loud[i * BANDS + band]);
        extra[t * BANDS + band] = Math.sqrt(Math.max(0, 1 - STILL * still / (loud[t * BANDS + band] + 1e-12)));
      }
    }
    const out = smooth(m, BINS, 1), hiss = Float64Array.from(HZ, (f) => ramp(f, HISS[0], HISS[1]));
    for (let n = 0; n < N; n++) {
      const t = (n / BINS) | 0, k = n % BINS;
      out[n] = Math.max(out[n], near[t] * hiss[k] * between(extra, t, k));
    }
    return out;
  }
  // ---------- 5. доверие: 0..1 на кадр, какая доля оригинала слышна внутри озвучки ----------
  const HEARD = [...MIDS.keys()].filter((b) => MIDS[b] * SR / WIN > VOICE[0] && MIDS[b] * SR / WIN < VOICE[1]);
  function shared(tie, Y) {
    const T = Y.re.length / BINS, p = byBand(T, (n) => Y.re[n] ** 2 + Y.im[n] ** 2);
    const share = Float64Array.from({ length: T }, (_, t) => {
      let got = 0, all = 0;
      for (const b of HEARD) { got += tie[t * BANDS + b] * p[t * BANDS + b]; all += p[t * BANDS + b]; }
      return got / (all + 1e-9);
    });
    return smooth(share, 1, HALF);
  }
  // та же доля, пока в оригинале говорят
  function whileSaid(share, Z) {
    const power = share.map((_, t) => {
      let v = 0;
      for (let k = 0; k < BINS; k++) if (HZ[k] > VOICE[0] && HZ[k] < VOICE[1]) v += Z.re[t * BINS + k] ** 2 + Z.im[t * BINS + k] ** 2;
      return v;
    }), top = power.reduce((a, b) => Math.max(a, b), 0);
    return [...share].filter((_, t) => power[t] > 0.1 * top);
  }

  // ---------- 6. что вычесть: речь и шум сжатия, который остался на её месте ----------
  // 0..1 на кадр: говорит ли рядом переводчик; r остаток, s вычитаемая речь, по энергии
  function talking(r, s) {
    const T = r.length / BINS, sum = (x) => smooth(Float64Array.from({ length: T }, (_, t) => {
      let v = 0;
      for (let k = 0; k < BINS; k++) if (HZ[k] > TALK[0] && HZ[k] < TALK[1]) v += x[t * BINS + k];
      return v;
    }), 1, 2);
    const a = sum(r), b = sum(s);
    return smooth(nearby(a.map((v, t) => ramp(v / (b[t] + 1e-9), TALKS[0], TALKS[1]))), 1, 2);
  }
  function removed(X, Y, Z, H) {
    const N = X.re.length, mask = speechMask(Y, Z), sr = new Float64Array(N), si = new Float64Array(N), rr = new Float64Array(N), ri = new Float64Array(N);
    const sp = new Float64Array(N), rp = new Float64Array(N);
    for (let n = 0; n < N; n++) {
      const pr = H.re[n] * Y.re[n] - H.im[n] * Y.im[n], pi = H.re[n] * Y.im[n] + H.im[n] * Y.re[n];
      sr[n] = mask[n] * pr; si[n] = mask[n] * pi;
      rr[n] = X.re[n] - pr; ri[n] = X.im[n] - pi;               // переводчик и всё, чего нет в оригинале
      sp[n] = sr[n] ** 2 + si[n] ** 2; rp[n] = rr[n] ** 2 + ri[n] ** 2;
    }
    const talk = talking(rp, sp), a = smooth(sp, BINS, 1), b = smooth(rp, BINS, 1), out = { re: new Float64Array(N), im: new Float64Array(N) };
    for (let n = 0; n < N; n++) {
      const v = talk[(n / BINS) | 0], limit = DIRT[0] * v + DIRT[1] * (1 - v), floor = FLOOR[0] * v + FLOOR[1] * (1 - v);
      const less = Math.min(1 - floor, limit * a[n] / (b[n] + 1e-12));
      out.re[n] = sr[n] + less * rr[n];
      out.im[n] = si[n] + less * ri[n];
    }
    return out;
  }

  function clean(dub, orig, speech, left, right) {
    const n = dub.length - left - right, size = n + Math.min(FADE, right);
    const said = [], done = (y, sure, matched) => ({ out: y.slice(0, n), tail: y.slice(n, size), sure, fit: said.length ? median(said) : 0, matched });
    const asIs = (sure) => done(Float64Array.from(dub.subarray(left, left + size)), sure, false);
    let power = 0;
    for (const v of speech) power += v * v;
    if (power / speech.length < SILENT) return asIs(0);
    const points = anchors(dub, orig), parts = scenes(points), sure = median(points.map((p) => p[2]));
    const first = Math.max(Math.floor((left - WIN) / HOP) + 1 - REACH, 1 - WIN / HOP), last = Math.floor((left + size - 1) / HOP) + REACH;
    const starts = Array.from({ length: last - first + 1 }, (_, i) => (first + i) * HOP);
    const X = spectra(dub, starts), trust = new Float64Array(starts.length), take = { re: new Float64Array(X.re.length), im: new Float64Array(X.im.length) };
    parts.forEach(([, , base], i) => {
      const lo = i === 0 ? 0 : parts[i - 1][1];                 // до последней точки соседнего монтажа: где связь сильнее, тот и прав
      const hi = i === parts.length - 1 ? dub.length : parts[i + 1][0];
      const mine = [];
      starts.forEach((s, t) => { if (s + WIN > lo && s < hi) mine.push(t); });
      if (!mine.length) return;
      const where = mine.map((t) => starts[t]), delay = track(dub, orig, base, lo, hi);
      // кадры монтажа идут подряд
      const from0 = mine[0] * BINS, to0 = from0 + mine.length * BINS;
      const own = { re: X.re.subarray(from0, to0), im: X.im.subarray(from0, to0) };
      const [Y, Z] = [orig, speech].map((x) => spectra(moved(x, lo, delay), where)), { H, tie } = transfer(own, Y);
      const share = shared(tie, Y), seen = share.map((v) => ramp(v, TIE[0], TIE[1])), got = removed(own, Y, Z, H);
      said.push(...whileSaid(share, Z));
      mine.forEach((t, j) => {
        if (seen[j] <= trust[t]) return;
        trust[t] = seen[j];
        take.re.set(got.re.subarray(j * BINS, (j + 1) * BINS), t * BINS);
        take.im.set(got.im.subarray(j * BINS, (j + 1) * BINS), t * BINS);
      });
    });
    if (!trust.some((v) => v > 0)) return asIs(sure);
    const y = new Float64Array(size), norm = new Float64Array(size);
    starts.forEach((s, t) => {
      const lo = Math.max(s, left), hi = Math.min(s + WIN, left + size);
      if (hi <= lo) return;
      const at = t * BINS, v = trust[t];
      const f = irfft(X.re.subarray(at, at + BINS).map((x, k) => x - v * take.re[at + k]), X.im.subarray(at, at + BINS).map((x, k) => x - v * take.im[at + k]));
      for (let i = lo; i < hi; i++) { y[i - left] += f[i - s] * HANN[i - s]; norm[i - left] += HANN[i - s] ** 2; }
    });
    for (let i = 0; i < size; i++) y[i] /= norm[i];
    return done(y, sure, true);
  }
  return { clean };
}
