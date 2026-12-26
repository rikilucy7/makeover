//! «Авто»: сам ставит бегунки ✦ по сцене. PILOT — расчёты без DOM и видеокарты; ниже замер кадра и связь с плеером
  const PILOT = (() => {
    const c01 = (x) => Math.min(1, Math.max(0, x));
    const ss = (a, b, x) => { const t = c01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
    const KEYS = ['detail', 'sharp', 'shadows', 'vibrance', 'volume', 'bgamma', 'bcontrast'];
    const XKEYS = ['eEye', 'eHdr', 'eDense', 'eApart'];          // ручки «Экстра»: ведутся так же, но своей группой
    const ZERO = Object.fromEntries([...KEYS, ...XKEYS].map((k) => [k, 0]));

    // ---- вид сцены ----
    function kind(s, film) {
      const black = film ? film.black : 0;
      const night = 1 - ss(0.07, 0.24, s.p50 - black);
      const lamps = night * ss(0.45, 0.75, s.p99);                     // темно, но есть яркие огни: контраст задуман
      const haze = ss(0.10, 0.28, s.p1 - black) * (1 - ss(0.17, 0.24, s.std));   // весь кадр поднят над чёрным: туман, снег, дым
      const flat = c01((0.225 - s.std) / 0.10);
      const bw = 1 - ss(0.006, 0.016, s.C);
      const mono = film && film.mono ? ss(2.4, 2.9, film.mono) : 0;     // один оттенок на ВЕСЬ ФИЛЬМ (по одному кадру сепию от закатного света не отличить)
      return { night, lamps, haze, flat, bw, mono };
    }

    // S-кривая шейдера: y = x + (x²(3−2x) − x)·k; обратная — Ньютоном
    const curve = (x, k) => x + (x * x * (3 - 2 * x) - x) * k;
    function uncurve(y, k) { let x = y; for (let i = 0; i < 8; i++) x -= (curve(x, k) - y) / (1 + (6 * x - 6 * x * x - 1) * k); return x; }

    // ---- кадр -> бегунки при силе 100 % ----
    function target(s, film, fix = {}) {
      const q = kind(s, film), bp = fix.black ?? (film ? film.black : 0);
      const m = Math.min(0.95, Math.max(0.02, (s.p50 - bp) / (1 - bp)));                      // медиана после чёрной точки; потолок тот же, что у x ниже
      const own = 0.22 * q.flat * (1 - 0.75 * q.haze) * (1 - 0.8 * q.night), contrast = fix.con ?? own;
      // медиану ставим туда, где она была в исходнике (чёрная точка и S-кривая её не сдвигают); сумерки приоткрываем на 0,012
      const open = 0.012 * ss(0.05, 0.15, s.p50) * (1 - ss(0.30, 0.50, s.p50)) * (1 - q.lamps);
      const x = uncurve(Math.min(0.95, Math.max(0.02, s.p50 + open)), contrast);
      const g = Math.log(x) / Math.log(m);
      const ref = Math.max(0.045, film && film.C ? film.C : 0);                               // обычная цветность этого фильма
      const pale = c01((ref - s.C) / ref);
      const colour = (1 - q.bw) * (1 - q.mono);
      return {
        detail: Math.max(0, 26 + 14 * q.flat - 10 * q.night - 25 * (contrast - own)),
        sharp: 36 - 18 * q.night,
        shadows: 8 + 26 * q.night * (1 - 0.5 * q.lamps),
        vibrance: (14 + 30 * pale) * colour * (1 - 0.4 * q.night) * (1 - 0.5 * q.haze) * (1 - 0.6 * ss(0.55, 0.72, s.p50)),
        volume: 32 + 12 * q.flat * (1 - q.haze) - 14 * q.night,
        bgamma: Math.max(-30, Math.min(30, -Math.log2(g) / 0.6 * 100)),
        bcontrast: 100 * contrast,
        eEye: 34 * (1 - 0.4 * q.night) * (1 - 0.4 * q.haze),
        eHdr: 30 * q.night * (1 - 0.5 * q.lamps) + 25 * (1 - q.night) * ss(0.22, 0.30, s.std),     // ночь; или тёмное лицо при ярком окне
        eDense: 35 * colour * (1 - 0.5 * q.night) * (1 - 0.6 * ss(0.55, 0.72, s.p50)),
        eApart: 36 * colour * (1 - 0.4 * q.night) * (1 - 0.7 * ss(0.55, 0.72, s.p50)),
      };
    }

    // ---- сцена: признаки для «режиссёра» (0..1, warm −1..1) ----
    function feat(a, film) {
      const q = kind(a, film), coh = Math.hypot(a.ma, a.mb) / Math.max(a.C, 0.004);      // coh: 1 = один оттенок
      const high = ss(0.55, 0.72, a.p50);      // весь кадр светлый: цвет там быстро становится грязью
      return {
        high, night: q.night, lamps: q.lamps, haze: q.haze, flat: q.flat, bw: q.bw, mono: q.mono,
        // «кожи» больше полкадра = это тёплый свет, а не лицо
        face: ss(0.04, 0.18, a.skin) * (1 - ss(0.35, 0.65, a.skin)) * (1 - high), fire: ss(0.005, 0.07, a.fire), nature: ss(0.08, 0.35, a.green) * (1 - 0.5 * q.night),
        warm: Math.max(-1, Math.min(1, (a.bS + a.bL) / 2 / 0.04)), neon: ss(0.10, 0.30, a.vivid) * (1 - ss(0.35, 0.75, coh)),
        grey: (1 - q.night) * (1 - q.haze) * (1 - ss(0.02, 0.05, a.C)) * (1 - q.bw),
      };
    }
    const apart = (a, b) => Math.max(...Object.keys(a).map((k) => Math.abs(a[k] - b[k]) * (k === 'warm' ? 0.5 : 1)));
    // вес каждого стиля «Экстра» по сцене; выключенные отдают свой вес остальным подходящим
    function weights(F, off) {
      // туман цветом не трогаем; в светлом кадре цвет быстро становится грязью
      const colour = (1 - F.bw) * (1 - F.mono) * (1 - 0.8 * F.haze) * (1 - 0.4 * F.high), nl = F.night * F.lamps;
      const warm = ss(0.2, 0.8, F.warm), cold = ss(0.2, 0.8, -F.warm), day = (1 - F.night) * colour;
      const w = {
        'Лунный холод': F.night * (1 - F.fire) * c01(0.8 - F.warm) * (1 - 0.6 * F.neon) * colour,
        'Огонь и лёд': Math.max(F.fire, 0.6 * nl) * colour,
        'Золотой час': 0.6 * warm * (1 - F.fire) * (1 - 0.5 * F.face) * (1 - F.high) * day,
        'Пустынный зной': 0.5 * warm * F.high * day,
        'Северный холод': 0.7 * cold * F.high * (1 - F.nature) * day,
        'Холодный триллер': 0.7 * cold * (1 - F.high) * (1 - F.nature) * (1 - F.neon) * day,
        'Неон': 0.8 * F.neon * (1 - F.night) * colour,
        'Ночной город': F.neon * F.night * colour,
        'Трёхцветка': F.nature * colour,
        'Плёнка': (0.3 + 0.5 * F.face * (1 - 0.5 * F.night)) * (1 - F.bw),
        'Серебро': F.bw,
      };
      const sum = Object.values(w).reduce((x, y) => x + y, 0);
      if (sum > 1) for (const n in w) w[n] /= sum;
      const all = Math.min(1, sum);
      for (const n of off) if (n in w) w[n] = 0;
      const left = Object.values(w).reduce((x, y) => x + y, 0);
      if (left > 0.01) for (const n in w) w[n] *= all / left;
      return w;
    }
    // смесь стилей (веса) плюс то, что сцена просит сама: чистые тени, ореол у ламп, разные цвета теней и светов
    function mix(F, off, own) {
      const colour = (1 - F.bw) * (1 - F.mono), nl = F.night * F.lamps, soft = 1 - 0.7 * F.high;
      const split = nl * colour * (1 - 0.5 * F.fire) * soft;
      return {
        w: own ? {} : weights(F, off),
        eye: 0, nature: 0, grain: 0,
        clean: Math.max(60 * nl, 25 * F.night),
        hal: Math.max(70 * nl, 25 * F.fire),
        film: Math.max(40 * F.face, 30 * F.haze),
        con: 0.06 + 0.14 * nl + 0.16 * F.grey,
        dense: 30 * F.grey * soft,
        sep: 40 * F.grey * colour * soft,
        sat: 0,
        tS: [-0.006 * split, -0.022 * split],
        tL: [0.004 * split, 0.016 * split],
        fine: 40 * (1 - F.night) * (1 - F.haze),
        calm: 60 * (1 - 0.5 * F.haze),
        deband: F.night > 0.5 || F.flat > 0.5,
      };
    }
    function label(F) {
      if (F.bw > 0.5) return 'чёрно-белое';
      const l = [['туман', F.haze], ['ночь с огнями', F.night * F.lamps * 1.3], ['ночь', F.night], ['огонь и закат', F.fire], ['неон', F.neon], ['природа', F.nature],
        ['лицо крупно', F.face], ['пасмурно', F.grey * 0.8]].sort((x, y) => y[1] - x[1])[0];
      return l[1] > 0.3 ? l[0] : 'обычная сцена';
    }

    // ---- во времени ----
    const CFG = { cut: 0.6, same: 0.30, win: 9, band: 3, near: 0.8, tFast: 0.10, tSlow: 2.0, fastMs: 450, mem: 16, lay: 0.85, dl: 0.05, hold: 3 };
    const dist = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); return d; };
    // похожесть раскладки света (сетка 16x9 средних яркостей): 1 = та же картинка, пусть и светлее или темнее
    function ncc(a, b) { let ma = 0, mb = 0; const n = a.length; for (let i = 0; i < n; i++) { ma += a[i]; mb += b[i]; } ma /= n; mb /= n; let x = 0, y = 0, z = 0; for (let i = 0; i < n; i++) { const p = a[i] - ma, q = b[i] - mb; x += p * q; y += p * p; z += q * q; } return x / Math.sqrt(y * z + 1e-9); }
    const med = (a) => { const b = [...a].sort((x, y) => x - y), n = b.length; return n & 1 ? b[n >> 1] : (b[n / 2 - 1] + b[n / 2]) / 2; };
    const STAT = ['mean', 'std', 'p1', 'p10', 'p50', 'p90', 'p99', 'C', 'ma', 'mb', 'csd', 'skin', 'green', 'fire', 'vivid', 'bS', 'bL'];

    // яркость ведётся на сцену, а не на план: иначе в диалоге свет прыгает на каждой склейке
    const LIGHT = ['bgamma', 'bcontrast', 'shadows', 'eHdr'];

    class Auto {
      constructor(cfg) { this.cfg = { ...CFG, ...cfg }; this.reset(); }
      // другой фильм: забываем всё
      reset() { this.cur = { ...ZERO }; this.have = false; this.shots = []; this.cuts = 0; this.hits = 0; this.lights = 0; this.film = { black: 0, C: 0, lo: [], Cs: [], Ms: [] }; this.q = null; this.F = null; this.B = null; this.past = []; this.fix = {}; this.go = [false, false]; this.newShot(); }
      // перемотка: план начинается заново, память фильма и значения остаются
      newShot() { this.t = -1; this.cutT = -1e9; this.buf = []; this.ref = []; this.prev = null; this.sig = null; this.known = null; this.light = 0; this.empty = false; this.e0 = this.em = undefined; }
      // память на фильм: пол чёрного и обычная цветность
      learn(s) {
        const f = this.film;
        if (s.p1 < 0.09 && s.floor > 0.004) {                       // на самом тёмном уровне лежит заметная доля кадра
          f.lo.push(s.p1); if (f.lo.length > 400) f.lo.shift();
          if (f.lo.length >= 24) { const b = [...f.lo].sort((a, c) => a - c); f.floor = b[Math.floor(b.length * 0.03)]; }
        }
        if (s.C > 0.012 && s.p50 > 0.05) { f.Ms.push(Math.hypot(s.ma, s.mb) / Math.max(s.csd, 1e-4)); if (f.Ms.length > 1200) f.Ms.shift(); if (f.Ms.length % 40 === 0) f.mono = med(f.Ms); }
        if (s.C > 0.008 && s.p50 > 0.05) { f.Cs.push(s.C); if (f.Cs.length > 1200) f.Cs.shift(); if (f.Cs.length % 40 === 0) f.C = med(f.Cs); }
      }
      // t: время в секундах, s: статистика, s.H: гистограмма 256 (доли)
      push(t, s) {
        const c = this.cfg, dt = this.t < 0 ? 1 : Math.min(1, Math.max(0, t - this.t)); this.t = t;
        const empty = s.p99 < 0.10 || s.p90 - s.p1 < 0.02;          // затемнение, титры на чёрном: ничего не меняем и не запоминаем
        // совсем пустой чёрный кадр показывает настоящий ноль файла: 0,06 — чёрное поднято при кодировании, 0 — серый чёрный в сценах сделан нарочно
        if (empty && s.std < 0.004 && s.p50 < 0.08) this.film.zero = Math.min(this.film.zero ?? 1, s.p50 < 0.006 ? 0 : s.p50);
        if (empty) { this.empty = true; return this.cur; }
        // «свет, а не склейка»: раскладка кадра та же, что ~1 с назад, а яркость другая (вспышка, взрыв, затемнение, включили лампу) -> ждём до 3 с
        const r0 = this.ref[0];
        if (r0 && !this.empty && ncc(s.g, r0.g) > c.lay && Math.abs(s.mean - r0.mean) > c.dl) {
          if (!this.light) { this.light = t; this.lights++; }
          // раскладку дальше сверяем с соседним замером (план движется, пока гаснет), яркость — с той, что была до события
          if (t - this.light < c.hold) { this.prev = s.H; this.ref = [{ g: s.g, mean: r0.mean }]; return this.cur; }
        }
        if (this.empty) { const grow = s.mean - (this.em ?? 0); this.em = s.mean; this.e0 = this.e0 ?? t; if (grow > 0.012 && t - this.e0 < 2) return this.cur; this.e0 = this.em = undefined; }   // выход из затемнения: ждём, пока кадр разгорится
        if (this.light) { this.light = 0; this.ref = []; }
        const cut = !this.prev || dist(s.H, this.prev) > c.cut || this.empty; this.prev = s.H; this.empty = false;
        if (cut) {
          this.cuts++; this.cutT = t; this.buf = []; this.go = [true, true];
          this.sig = s.H; const k = this.shots.find((z) => dist(z.H, s.H) < c.same);
          this.known = k || null; if (k) this.hits++;
        }
        if (cut) this.ref = []; this.ref.push(s); if (this.ref.length > 8) this.ref.shift();
        this.learn(s);
        this.buf.push(s); if (this.buf.length > c.win) this.buf.shift();
        const a = {}; for (const k of STAT) a[k] = med(this.buf.map((z) => z[k]));       // медиана за последние ~1,1 с плана: вспышки не проходят
        const f = this.film, want = f.zero !== undefined ? 0.95 * Math.min(0.075, f.zero > 0.02 ? f.zero : 0) : 0.5 * Math.min(0.07, Math.max(0, (f.floor || 0) - 0.004)), step = dt / 6 * 0.06;                  // чёрная точка фильма едет не быстрее 0,06 за 6 с, на склейке сразу
        f.black = cut ? want : f.black + Math.max(-step, Math.min(step, want - f.black));
        this.q = kind(a, f);
        // вид сцены держится на СЦЕНУ: внутри плана почти стоит, на склейке шагает не больше 0,15; новое место (не было за 30 с) — сразу
        const now = feat(a, f);
        let fresh = false;
        while (this.past.length && Math.abs(t - this.past[0].t) > 30) this.past.shift();
        if (!this.F) this.F = { ...now };
        else {
          fresh = cut && this.past.length > 0 && this.past.every((z) => apart(z.f, now) > 0.6);
          const max = fresh ? 9 : cut ? 0.15 : 0.02 * dt, part = fresh || cut ? 1 : dt / 10;
          for (const k in now) this.F[k] += Math.max(-max, Math.min(max, (now[k] - this.F[k]) * part));
        }
        if (t - this.cutT > 1 && !(this.past.length && t - this.past[this.past.length - 1].t < 1)) this.past.push({ t, f: now });
        let T = target(a, f, this.fix);
        // на склейке яркость шагает к новому плану на пятую часть, внутри плана догоняет за ~10 с; новое место берём сразу.
        // В начале это простое среднее по замерам, чтобы первый случайный кадр не задавал свет на десять секунд
        const jump = !this.B || fresh || (cut && !this.past.length), part = jump ? 1 : Math.max(cut ? 0.2 : dt / 10, 1 / (this.bn + 1));
        this.bn = jump ? 1 : this.bn + 1;
        this.B = this.B || {};
        for (const k of LIGHT) this.B[k] = jump ? T[k] : this.B[k] + (T[k] - this.B[k]) * part;
        if (this.known && t - this.cutT < 1.5) T = this.known.T;                          // план уже видели (восьмёрка в диалоге): те же значения без подстройки
        T = { ...T, ...this.B };
        if (!this.have) { this.cur = { ...T }; this.have = true; }
        const fast = t - this.cutT < c.fastMs / 1000, step2 = 1 - Math.exp(-dt / (fast ? c.tFast : c.tSlow));
        // гистерезис: трогаемся при отличии > 3, останавливаемся при < 0,8. «Экстра» отдельно: на семь бегунков она не влияет
        [KEYS, XKEYS].forEach((keys, n) => {
          let far = 0; for (const k of keys) far = Math.max(far, Math.abs(T[k] - this.cur[k]));
          if (far > c.band) this.go[n] = true;
          if (far < c.near && !fast) this.go[n] = false;
          if (this.go[n]) for (const k of keys) this.cur[k] += (T[k] - this.cur[k]) * step2;
        });
        if (this.sig && t - this.cutT > 1.0) {                                            // план устоялся: запоминаем
          const o = this.shots.find((z) => z.H === this.sig); const e = o || { H: this.sig }; e.T = { ...this.cur };
          if (!o) { this.shots.push(e); if (this.shots.length > c.mem) this.shots.shift(); }
        }
        return this.cur;
      }
    }
    return { KEYS, XKEYS, ZERO, kind, target, dist, feat, weights, mix, label, Auto };
  })();

  // ---- замер кадра -----------------------------------------------------------------------------------------------
  const PILOT_W = 160, PILOT_H = 90, PILOT_N = 808;      // сетка точек и длина буфера CS_ASTAT
  const CS_ASTAT = `
/*@include shaders/picture/cs-astat.wgsl*/
`;
  const PILOT_A = { detailMul: 1, shadowMul: 1, blackPt: 0, sharpMul: 1, debandMul: 1 };   // в «Авто» поправки «Учитывать сцену» не действуют
  const PILOT_NONE = { night: 0, haze: 0, flat: 0, bw: 0, mono: 0, lamps: 0 };

  const pilotOn = (name) => !S.pilotOff.includes(name);
  const manualV = (k) => (k === 'vibrance' ? (S.vibr ? S.vibrance : 0) : k === 'volume' ? (S.ml ? S.volume : 0) : k[0] === 'b' ? (S.tone ? S[k] : 0) : S[k]);
  const manualBlack = (s) => (S.auto && s ? s.A.blackPt * Math.min(1, S.detail / 40) : 0);
  // какие значения бегунков действуют сейчас: свои (S) или подобранные; сохранённые настройки не меняются
  function pilotNow(s) {
    if (!S.pilot) return S;
    const k = S.pilotK / 100, m = s && s.pilotMem, cur = m ? m.cur : PILOT.ZERO;
    const V = { vibr: true, ml: true, tone: true, bsat: pilotOn('bsat') ? 0 : manualV('bsat'), black: m ? m.film.black * k : 0 };
    for (const q of PILOT.KEYS) V[q] = pilotOn(q) ? cur[q] * k : manualV(q);
    return V;
  }

  // буфер CS_ASTAT -> статистика кадра
  function pilotStats(u) {
    const H = new Array(256);
    let n = 0;
    for (let i = 0; i < 256; i++) n += u[i];
    if (n < 200) return null;
    let mean = 0, sq = 0, acc = 0;
    const cdf = new Array(256);
    for (let i = 0; i < 256; i++) {
      const v = (i + 0.5) / 256, f = u[i] / n;
      H[i] = f; mean += v * f; sq += v * v * f; cdf[i] = acc += f;
    }
    const at = (p) => { const i = cdf.findIndex((x) => x >= p); return ((i < 0 ? 255 : i) + 0.5) / 256; };
    const signed = new Int32Array(u.buffer, u.byteOffset, u.length);
    const W = Math.max(u[256] / 65536, 1), ma = signed[258] / 65536 / W, mb = signed[259] / 65536 / W;
    const p1 = at(0.01), lo = Math.floor(p1 * 256);
    const g = [];
    for (let i = 0; i < 144; i++) g.push(u[262 + i] / Math.max(1, u[406 + i]) / 4096);
    return {
      H, g, mean, std: Math.sqrt(Math.max(0, sq - mean * mean)), p1, p10: at(0.10), p50: at(0.50), p90: at(0.90), p99: at(0.99),
      C: u[257] / 65536 / W, ma, mb, csd: Math.sqrt(Math.max(0, u[260] / 65536 / W - ma * ma - mb * mb)),
      floor: H.slice(Math.max(0, lo - 1), lo + 2).reduce((a, b) => a + b, 0),
      skin: u[800] / n, green: u[801] / n, fire: u[802] / n, vivid: u[807] / n,
      bS: signed[803] / 65536 / Math.max(1, u[804]), bL: signed[805] / 65536 / Math.max(1, u[806]),
    };
  }

  // рамка без чёрных полос: полосы симметричные (меньшая из двух) и не больше 30 %
  function pilotBox(u) {
    const side = (from, len, across) => {
      let a = 0, b = 0;
      while (a < len && u[from + a] <= 0.02 * across) a++;
      while (b < len && u[from + len - 1 - b] <= 0.02 * across) b++;
      const t = Math.min(a, b);
      return t < len * 0.3 ? t : 0;
    };
    const y = side(550, PILOT_H, PILOT_W), x = side(640, PILOT_W, PILOT_H);
    return [x, y, PILOT_W - x, PILOT_H - y];
  }

  function pilotMake(s) {
    const buf = (size, usage) => gpu.device.createBuffer({ size, usage });
    const mem = s.pilotMem || (s.pilotMem = new PILOT.Auto());
    mem.newShot();
    return (s.pilot = {
      ...PILOT_NONE, n: 0, fresh: true, epoch: 0, box: [0, 0, PILOT_W, PILOT_H],
      ub: buf(48, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST),
      out: buf(PILOT_N * 4, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST),
      rb: [0, 1].map(() => ({ busy: false, buf: buf(PILOT_N * 4, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST) })),
    });
  }
  function pilotFree(s) {
    const p = s.pilot;
    if (!p) return;
    p.ub.destroy(); p.out.destroy();
    for (const r of p.rb) r.buf.destroy();
    s.pilot = null;
  }
  // перемотка: план заново. Другое видео (all): заново и память фильма
  function pilotReset(s, all) {
    if (s.pilotMem) { if (all) s.pilotMem.reset(); else s.pilotMem.newShot(); }
    const p = s.pilot;
    if (!p) return;
    p.epoch++; p.fresh = true;
    if (all) Object.assign(p, PILOT_NONE, { box: [0, 0, PILOT_W, PILOT_H] });
  }

  // раз в STATS_EVERY кадров фильма (и сразу после включения и перемотки). Свой командный буфер: идёт и тогда, когда играет само видео
  function pilotSample(newFrame) {
    const cur = st, v = cur.video, { device } = gpu;
    const p = cur.pilot || pilotMake(cur);
    if (newFrame) p.n++;
    if (!p.fresh && !(newFrame && p.n % STATS_EVERY === 0)) return;
    const rb = p.rb.find((r) => !r.busy);
    if (!rb) return;
    const pipe = gpu.astat || (gpu.astat = device.createComputePipeline({ layout: 'auto', compute: { module: gpu.mod(CS_ASTAT), entryPoint: 'cs' } }));
    const [x0, y0, x1, y1] = p.box, mx = Math.floor((x1 - x0) / 20), my = Math.floor((y1 - y0) / 25);
    const data = new ArrayBuffer(48);
    new Uint32Array(data).set([x0, y0, x1, y1, x0 + mx, y0 + my, x1 - mx, y1 - my]);
    new Float32Array(data, 32)[0] = cur.pilotMem.film.black + 0.035;
    device.queue.writeBuffer(p.ub, 0, data);
    const bg = device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: [gpu.sampler, device.importExternalTexture({ source: v }), { buffer: p.ub }, { buffer: p.out }].map((resource, binding) => ({ binding, resource })),
    });
    const enc = device.createCommandEncoder();
    enc.clearBuffer(p.out);
    const cp = enc.beginComputePass();
    cp.setPipeline(pipe);
    cp.setBindGroup(0, bg);
    cp.dispatchWorkgroups(PILOT_W / 8, Math.ceil(PILOT_H / 8));
    cp.end();
    enc.copyBufferToBuffer(p.out, 0, rb.buf, 0, PILOT_N * 4);
    device.queue.submit([enc.finish()]);
    const t = v.currentTime, epoch = p.epoch;
    rb.busy = true;
    rb.buf.mapAsync(GPUMapMode.READ).then(() => {
      const u = new Uint32Array(rb.buf.getMappedRange().slice(0));
      rb.buf.unmap();
      rb.busy = false;
      if (cur.dead || cur.pilot !== p || p.epoch !== epoch) return;
      pilotRead(cur, p, t, u);
    }).catch(() => { rb.busy = false; });
  }

  function pilotRead(cur, p, t, u) {
    const mem = cur.pilotMem;
    if (u[261] > 0.2 * 4096) {                    // совсем тёмный кадр рамку не меняет
      const box = pilotBox(u);
      if (String(box) !== String(p.box)) {
        p.box = box;
        // первый замер плана сделан с чужой рамкой (с полосами): берём только рамку и меряем ещё раз
        if (p.fresh) { if (cur === st && cur.video.paused) kick(); return; }
      }
    }
    p.fresh = false;
    const s = pilotStats(u);
    if (!s) return;
    const before = JSON.stringify([mem.cur, mem.film.black]), k = S.pilotK / 100 || 1;
    mem.fix = {};
    if (!pilotOn('bcontrast')) mem.fix.con = manualV('bcontrast') / 100 / k;
    if (!pilotOn('black')) mem.fix.black = manualBlack(cur) / k;
    mem.push(t, s);
    Object.assign(p, mem.q);
    if (cur === st && cur.video.paused && before !== JSON.stringify([mem.cur, mem.film.black])) kick();
  }
