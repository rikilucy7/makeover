//! фон обложки: бархатный рельеф на canvas
    // ---------- фон обложки: бархатный рельеф ----------
    // Один раз рисуем бесшовную плитку 256x256 device px на canvas (карта высот, свет сверху-слева, нормировка по std), кладём как
    // data-URI в CSS-переменную. Без анимации, без внешних файлов. Рисунки: velvet (замша: мелкое зерно), linen (рогожка:
    // полотняное плетение, по умолчанию), diamond (стёганые ромбы с зерном); фигурные (SHAPES): cube, waves, dunes, facets, leather, braid. Выбор рисунка: GM-ключ `coverPat`, тема: `coverTheme` (auto/dark/light).
    const COVER_PATS = ['cube', 'velvet', 'linen', 'diamond', 'waves', 'dunes', 'facets', 'leather', 'braid'];
    // base: цвет плитки; lit и shade: куда уводят цвет свет и тень. На тёмной золотой блик, на светлой золотая тень;
    // amp: размах замши, льна и ромбов в уровнях яркости (1 std); k: во столько раз сильнее размах фигурных
    const COVER_PAL = {
      dark: { base: [20, 18, 15], lit: [2.7, 2, 0.85], shade: [1, 0.92, 0.8], amp: 4.3, k: 1.6 },
      light: { base: [243, 237, 225], lit: [0.4, 0.6, 1.1], shade: [0.75, 1.35, 2.9], amp: 5, k: 1.7 },
      // лён в светлой теме: серая шерсть с мелкими золотыми вкраплениями
      wool: { base: [164, 162, 158], lit: [1, 1, 1], shade: [1, 1, 1], amp: 13, gold: [212, 160, 72] },
    };
    const coverPal = (theme, pat) => COVER_PAL[theme === 'light' && pat === 'linen' ? 'wool' : theme];
    // сторона плитки; у шерсти больше: по золоту повтор заметнее
    const coverN = (theme, pat) => (SHAPES[pat] ? SHAPES[pat].N : coverPal(theme, pat).gold ? 512 : 256);
    // поле высот (среднее 0, std 1) в картинку плитки; thread: где лежит золотая нить (0..1)
    function coverPaint(z, N, pal, amp, thread) {
      const { base, lit, shade, gold } = pal, c = D.createElement('canvas');
      c.width = c.height = N;
      const g = c.getContext('2d'), im = g.createImageData(N, N), d = im.data;
      for (let i = 0; i < N * N; i++) {
        const v = Math.max(-2.6, Math.min(2.6, z[i])) * amp, tint = v > 0 ? lit : shade, g = thread ? thread[i] : 0;
        for (let k = 0; k < 3; k++) d[i * 4 + k] = (g ? base[k] + (gold[k] - base[k]) * g : base[k]) + v * tint[k];
        d[i * 4 + 3] = 255;
      }
      g.putImageData(im, 0, 0);
      return c.toDataURL('image/png');
    }
    // ---------- фигурные рисунки: крупная форма, общий свет и нормировка ----------
    // Высота h (и тон t: свой оттенок у чешуи, полоски, грани) считаются один раз на рисунок, обе темы берут одну форму и отличаются только
    // палитрой и размахом. Старые три рисунка идут своим путём ниже и не меняются. N: сторона плитки (device px), формы кратны N.
    const SHAPES = {
      // k: свет по склону, a: затенение по высоте, c: свой тон, g: зерно; dark/light: уровни яркости на 1 std;
      // dpr: крупную гладкую форму на Retina не уменьшаем вдвое, иначе повтор плитки бросается в глаза
      cube: { N: 512, dpr: 1.6, k: 0.75, a: 0.5, c: 0.55, g: 0.1, dark: 2.6, light: 2.7 },
      waves: { N: 256, k: 0.55, a: 0.45, c: 0.75, g: 0.22, dark: 3.1, light: 3.8 },
      dunes: { N: 512, dpr: 0.8, k: 1, a: 0.35, c: 0, g: 0.22, dark: 3.4, light: 3.1 },
      facets: { N: 512, dpr: 1.25, k: 0, a: 0, c: 1, g: 0.12, dark: 2.4, light: 2.8 },
      leather: { N: 384, k: 0.9, a: 0.6, c: 0, g: 0.2, dark: 3.3, light: 2.9 },
      braid: { N: 256, k: 0.7, a: 0.55, c: 0.45, g: 0.25, dark: 3.3, light: 3.6 },
    };
    const shapeCache = {};
    const cvSmooth = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
    const cvWrap = (i, n) => ((i % n) + n) % n;
    function shapeRnd(pat) {
      let seed = 0x2545f491;
      for (let i = 0; i < pat.length; i++) seed = Math.imul(seed ^ pat.charCodeAt(i), 0x01000193);
      return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    }
    // периодический value-noise: n x n узлов на всю плитку, значения 0..1
    function shapeNoise(rnd, N, n) {
      const a = new Float32Array(n * n), out = new Float32Array(N * N), i0 = new Int32Array(N), i1 = new Int32Array(N), w = new Float32Array(N);
      for (let i = 0; i < a.length; i++) a[i] = rnd();
      for (let x = 0; x < N; x++) { const f = x / N * n, c = Math.floor(f); i0[x] = c % n; i1[x] = (c + 1) % n; w[x] = cvSmooth(f - c); }
      for (let y = 0; y < N; y++) {
        const r0 = i0[y] * n, r1 = i1[y] * n, ty = w[y];
        for (let x = 0; x < N; x++) {
          const tx = w[x], p = a[r0 + i0[x]], q = a[r1 + i0[x]];
          const top = p + (a[r0 + i1[x]] - p) * tx, bot = q + (a[r1 + i1[x]] - q) * tx;
          out[y * N + x] = top + (bot - top) * ty;
        }
      }
      return out;
    }
    const SHAPE_DRAW = {
      // куб: квадраты в квадратах, уступами вглубь; у каждой клетки своя глубина и свой оттенок
      cube(h, t, N, rnd) {
        const C = 128, n = N / C, STEPS = 5, tone = [], deep = [];
        for (let i = 0; i < n * n; i++) { tone.push(rnd() - 0.5); deep.push(rnd() < 0.5 ? 1 : -1); }
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const o = y * N + x, i = Math.floor(y / C) * n + Math.floor(x / C);
          const d = (1 - Math.max(Math.abs((x % C) + 0.5 - C / 2), Math.abs((y % C) + 0.5 - C / 2)) / (C / 2)) * STEPS, s = Math.floor(d), f = (d - s) * C / 2 / STEPS;
          h[o] = deep[i] * 5 * (s + cvSmooth(f / 2.5));   // край уступа шириной 2,5 точки
          t[o] = tone[i] * 1.2 + deep[i] * (s / STEPS - 0.5);
        }
      },
      // веера сэйгайха: круги диаметром 128, ряды через 32, нижний ряд ложится поверх верхнего
      waves(h, t, N, rnd) {
        const W = 128, R = 64, S = 32, rows = N / S, cols = N / W;
        const tone = new Float32Array(rows * cols);
        for (let i = 0; i < tone.length; i++) tone[i] = rnd() - 0.5;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          for (let j = Math.floor((y + R) / S); j >= Math.ceil((y - R) / S); j--) {
            const odd = cvWrap(j, 2), i = Math.round((x - odd * R) / W), dx = x - (i * W + odd * R), dy = y - j * S, d = Math.hypot(dx, dy) / R;
            if (d > 1) continue;
            const o = y * N + x, ring = 0.5 + 0.5 * Math.cos(d * Math.PI * 2 * 3.5);   // валики-кольца
            h[o] = 5 * Math.pow(ring, 0.7) * cvSmooth((1 - d) * 9) + 3 * (1 - d * d);
            t[o] = tone[cvWrap(j, rows) * cols + cvWrap(i, cols)] * 0.6 + (ring - 0.5) * 1.1 - 1.4 * cvSmooth((d - 0.86) / 0.14);
            break;
          }
        }
      },
      // дюны: несимметричные гребни, изогнутые крупным шумом; наветренный склон длинный, подветренный крутой
      dunes(h, t, N, rnd) {
        const a = shapeNoise(rnd, N, 3), b = shapeNoise(rnd, N, 6), c = shapeNoise(rnd, N, 5);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const o = y * N + x, p = 6 * y / N + 1 * x / N + 0.85 * a[o] + 0.35 * b[o], f = p - Math.floor(p), L = 0.76;
          const ridge = f < L ? Math.pow(f / L, 1.7) : 1 - cvSmooth((f - L) / (1 - L));
          h[o] = ridge * (21 + 13 * c[o]);
        }
      },
      // гранёный камень: треугольники по сбитой сетке, у каждого своя плоскость и своя освещённость
      facets(h, t, N, rnd) {
        const G = 7, C = N / G, vx = [], vy = [], vz = [];
        for (let i = 0; i < G * G; i++) { vx.push((rnd() - 0.5) * 0.4 * C); vy.push((rnd() - 0.5) * 0.4 * C); vz.push(rnd() * 0.6 * C); }
        const V = (i, j) => { const k = cvWrap(j, G) * G + cvWrap(i, G); return [i * C + vx[k], j * C + vy[k], vz[k]]; };
        const tri = (A, B, D2) => {
          const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = D2[0] - A[0], wy = D2[1] - A[1], wz = D2[2] - A[2];
          let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
          const l = Math.hypot(nx, ny, nz) * (nz < 0 ? -1 : 1); nx /= l; ny /= l; nz /= l;
          const shade = Math.tanh(-(nx + ny) * 1.1) + (rnd() - 0.5) * 0.25, det = ux * wy - uy * wx;
          const x0 = Math.floor(Math.min(A[0], B[0], D2[0])), x1 = Math.ceil(Math.max(A[0], B[0], D2[0]));
          const y0 = Math.floor(Math.min(A[1], B[1], D2[1])), y1 = Math.ceil(Math.max(A[1], B[1], D2[1]));
          const gx = (rnd() - 0.5) * 0.35, gy = (rnd() - 0.5) * 0.35;
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const px = x + 0.5 - A[0], py = y + 0.5 - A[1], s = (px * wy - py * wx) / det, q = (ux * py - uy * px) / det;
            if (s < -1e-6 || q < -1e-6 || s + q > 1 + 1e-6) continue;
            // расстояние до ближайшего ребра в px: тонкий скол по краю грани
            const e = Math.min(s * Math.abs(det) / Math.hypot(wx, wy), q * Math.abs(det) / Math.hypot(ux, uy), (1 - s - q) * Math.abs(det) / Math.hypot(wx - ux, wy - uy));
            const o = cvWrap(y, N) * N + cvWrap(x, N);
            t[o] = shade + gx * (px / C) + gy * (py / C) + 0.16 * (1 - cvSmooth(e / 2.2));
          }
        };
        for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
          const a = V(i, j), b = V(i + 1, j), c = V(i + 1, j + 1), d = V(i, j + 1);
          // режем по короткой диагонали: без длинных узких «осколков»
          if (Math.hypot(c[0] - a[0], c[1] - a[1]) < Math.hypot(d[0] - b[0], d[1] - b[1])) { tri(a, b, c); tri(a, c, d); } else { tri(a, b, d); tri(b, c, d); }
        }
        // мягкий потолок: ни одна грань не выбивается из соседних настолько, чтобы по ней читался повтор плитки
        cvUnit(t);
        for (let i = 0; i < t.length; i++) t[i] = Math.tanh(t[i] / 1.3);
      },
      // кожа: бугорки-многоугольники с бороздами (F2−F1 по сбитой сетке, чуть искривлённой шумом) и мягкие крупные складки
      leather(h, t, N, rnd) {
        const G = 15, C = N / G, px = new Float32Array(G * G), py = new Float32Array(G * G);
        for (let i = 0; i < G * G; i++) { px[i] = 0.1 + 0.8 * rnd(); py[i] = 0.1 + 0.8 * rnd(); }
        const a = shapeNoise(rnd, N, 32), b = shapeNoise(rnd, N, 32), big = shapeNoise(rnd, N, 4);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const o = y * N + x, u = (x + (a[o] - 0.5) * 9) / C, v = (y + (b[o] - 0.5) * 9) / C, ci = Math.floor(u), cj = Math.floor(v);
          let f1 = 9, f2 = 9;
          for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
            const k = cvWrap(j, G) * G + cvWrap(i, G), dx = i + px[k] - u, dy = j + py[k] - v, d = dx * dx + dy * dy;
            if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
          }
          h[o] = 4.6 * Math.pow(cvSmooth((Math.sqrt(f2) - Math.sqrt(f1)) / 0.55), 0.6) + 4 * big[o];
        }
      },
      // плетёнка: квадраты 64 px, в каждом две ремня то вдоль, то поперёк, ныряющие под соседей
      braid(h, t, N, rnd) {
        const C = 64, n = N / C, W = C / 2, tone = new Float32Array(n * n * 2), fib = shapeNoise(rnd, N, 128);
        for (let i = 0; i < tone.length; i++) tone[i] = rnd() - 0.5;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const i = Math.floor(x / C), j = Math.floor(y / C), flat = (i + j) & 1;
          const along = flat ? x % C : y % C, across = flat ? y % C : x % C, s = Math.floor(across / W), o = y * N + x;
          const cr = ((across % W) + 0.5) / W * 2 - 1, al = (along + 0.5) / C * 2 - 1;
          const round = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(cr), 3)), 0.6), dip = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(al), 4)), 0.5);
          h[o] = 7 * round * (0.35 + 0.65 * dip);
          // волокно вдоль ремня: шум, растянутый по длине
          const f = fib[(flat ? (across * 3) % N : y >> 3) * N + (flat ? x >> 3 : (across * 3) % N)];
          t[o] = tone[(j * n + i) * 2 + s] + (f - 0.5) * 0.9;
        }
      },
    };
    // нормированное (среднее 0, std 1) поле; пустое остаётся нулями
    function cvUnit(a) {
      let m = 0, q = 0;
      for (let i = 0; i < a.length; i++) { m += a[i]; q += a[i] * a[i]; }
      m /= a.length; const sd = Math.sqrt(Math.max(0, q / a.length - m * m));
      for (let i = 0; i < a.length; i++) a[i] = sd > 1e-6 ? (a[i] - m) / sd : 0;
      return a;
    }
    function shapeField(pat) {
      if (shapeCache[pat]) return shapeCache[pat];
      const P = SHAPES[pat], N = P.N, rnd = shapeRnd(pat), h = new Float32Array(N * N), t = new Float32Array(N * N), e = new Float32Array(N * N);
      SHAPE_DRAW[pat](h, t, N, rnd);
      for (let y = 0; y < N; y++) {   // свет сверху-слева по склону
        const r = y * N, up = ((y + N - 1) % N) * N, dn = ((y + 1) % N) * N;
        for (let x = 0; x < N; x++) e[r + x] = h[r + (x + 1) % N] - h[r + (x + N - 1) % N] + h[dn + x] - h[up + x];
      }
      cvUnit(e); cvUnit(h); cvUnit(t);
      const nz = shapeNoise(rnd, N, N / 2), v = new Float32Array(N * N);
      for (let i = 0; i < N * N; i++) v[i] = P.k * e[i] + P.a * h[i] + P.c * t[i] + P.g * ((nz[i] - 0.5) * 3 + (rnd() - 0.5) * 1.8);
      return (shapeCache[pat] = cvUnit(v));
    }
    const tileCache = {};
    function coverTile(theme, pat) {
      const key = theme + ':' + pat;
      if (tileCache[key]) return tileCache[key];
      const pal = coverPal(theme, pat), N = coverN(theme, pat);
      if (SHAPES[pat]) return (tileCache[key] = coverPaint(shapeField(pat), N, pal, SHAPES[pat][theme] * pal.k));
      let seed = 0x9e3779b1 ^ (pat.length * 7919) ^ (theme === 'light' ? 0x5bd1e995 : 0);
      const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      // периодический value-noise: решётка n x n с обёрткой, сглаженная интерполяция
      const lat = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
      const vn = (a, n, x, y) => {
        const fx = x / N * n, fy = y / N * n, x0 = Math.floor(fx), y0 = Math.floor(fy);
        let tx = fx - x0, ty = fy - y0; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const xa = x0 % n, xb = (x0 + 1) % n, ya = y0 % n, yb = (y0 + 1) % n;
        return (a[ya * n + xa] * (1 - tx) + a[ya * n + xb] * tx) * (1 - ty) + (a[yb * n + xa] * (1 - tx) + a[yb * n + xb] * tx) * ty;
      };
      const fine = [2, 4, 8, 16].map((s) => lat(N / s)), fw = [0.9, 0.6, 0.22, 0.08];
      const grain = new Float32Array(N * N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let v = 0;
        for (let k = 0; k < 4; k++) v += fw[k] * vn(fine[k], (N / 2) >> k, x, y);
        grain[y * N + x] = v + 0.25 * rnd();
      }
      let H = grain, thread = null;   // карта высот; золотая нить
      if (pat === 'linen') {
        const P = 4, th = new Float32Array(2 * (N / P)).map(() => 0.85 + 0.3 * rnd());
        H = new Float32Array(N * N);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const i = Math.floor(x / P), j = Math.floor(y / P), top = (i + j) & 1;   // какая нить сверху
          const warp = Math.cos((x % P + 0.5) / P * Math.PI * 2 - Math.PI) * 0.5 + 0.5, weft = Math.cos((y % P + 0.5) / P * Math.PI * 2 - Math.PI) * 0.5 + 0.5;
          const hv = top ? 0.65 * warp * th[i] + 0.35 * weft * th[N / P + j] * 0.6 : 0.65 * weft * th[N / P + j] + 0.35 * warp * th[i] * 0.6;
          H[y * N + x] = hv * 2.2 + 0.35 * grain[y * N + x];
        }
        if (pal.gold) {   // стежок: отрезок одной нити, виден там, где она сверху
          const M = N / P, on = new Float32Array(M * M);
          thread = new Float32Array(N * N);
          for (let s = 0; s < M * 7; s++) {
            const down = rnd() < 0.5, a = Math.floor(rnd() * M), b = Math.floor(rnd() * M), len = 2 + Math.floor(rnd() * 5), g = 0.2 + 0.65 * rnd() * rnd();
            for (let n = 0; n < len; n++) { const i = down ? a : (b + n) % M, j = down ? (b + n) % M : a; if (((i + j) & 1) === +down) on[j * M + i] = g; }
          }
          for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) thread[y * N + x] = on[Math.floor(y / P) * M + Math.floor(x / P)];
        }
      } else if (pat === 'diamond') {
        const S = 64;
        H = new Float32Array(N * N);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const u = (x + y) / S, v = (x - y) / S;
          const fu = u - Math.floor(u) - 0.5, fv = v - Math.floor(v) - 0.5;
          const d = Math.max(Math.abs(fu), Math.abs(fv)) * 2;   // 0 в центре ромба, 1 на шве
          H[y * N + x] = 14 * Math.pow(1 - d * d * d, 0.8) + 1.1 * grain[y * N + x];
        }
      }
      // свет сверху-слева: z = -(Hx*Lx + Hy*Ly), нормировка на std
      const L = pat === 'diamond' ? [-0.24, -0.97] : [-0.7071, -0.7071], z = new Float32Array(N * N);
      let m = 0, q = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const hx = H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N], hy = H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x];
        const e = -(hx * L[0] + hy * L[1]); z[y * N + x] = e; m += e; q += e * e;
      }
      m /= N * N; const sd = Math.sqrt(Math.max(1e-9, q / (N * N) - m * m));
      // добавка мелкого зерна поверх формы, чтобы бархат был и у linen/diamond
      let gm = 0, gq = 0;
      for (let i = 0; i < grain.length; i++) { gm += grain[i]; gq += grain[i] * grain[i]; }
      gm /= grain.length; const gs = Math.sqrt(Math.max(1e-9, gq / grain.length - gm * gm));
      const gk = pat === 'velvet' ? 0 : pat === 'linen' ? 0.3 : 0.7, ak = pat === 'diamond' ? 0.8 : 1;
      for (let i = 0; i < N * N; i++) z[i] = ((z[i] - m) / sd + gk * (grain[i] - gm) / gs) * ak;
      return (tileCache[key] = coverPaint(z, N, pal, pal.amp, thread));
    }
    const COVER_PAT = 'linen';   // рисунок по умолчанию
    const coverPat = () => { const v = store.get('coverPat', COVER_PAT); return COVER_PATS.indexOf(v) >= 0 ? v : COVER_PAT; };
    const coverThemePref = () => { const v = store.get('coverTheme', 'auto'); return v === 'dark' || v === 'light' ? v : 'auto'; };
    // «авто»: тема САЙТА (её ставят наши скрипты kinopub-light-theme и krasview-theme, система при этом может быть другой), иначе система
    const coverThemeNow = () => {
      const t = coverThemePref();
      if (t !== 'auto') return t;
      try { const st = S.adapter && S.adapter.siteTheme && S.adapter.siteTheme(); if (st) return st; } catch (e) { /* ignore */ }
      try { return W.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; } catch (e) { return 'dark'; }
    };
    // применить тему и рисунок к хосту; в режиме «размытый постер» палитра тёмная и плитка не нужна
    function applyCoverTheme() {
      const h = S.host;
      if (!h) return;
      const th = coverThemeNow(), blur = S.coverMode === 'blur' || h.classList.contains('up-cv-last');   // под картинкой узора нет, палитра тёмная
      const key = th + ':' + blur + ':' + coverPat();
      if (h.__cvKey === key) return;   // ничего не изменилось (вызывается из наблюдателя за атрибутами html)
      h.__cvKey = key;
      h.classList.toggle('up-cv-light', th === 'light' && !blur);
      if (blur) { h.style.removeProperty('--cv-tile'); h.style.removeProperty('--cv-base'); return; }
      try {
        const dpr = Math.max(1, Math.min(3, W.devicePixelRatio || 1));
        const pat = coverPat();
        h.style.setProperty('--cv-base', 'rgb(' + coverPal(th, pat).base + ')');
        h.style.setProperty('--cv-tile', 'url("' + coverTile(th, pat) + '")');
        h.style.setProperty('--cv-tile-px', coverN(th, pat) / (SHAPES[pat] ? Math.min(dpr, SHAPES[pat].dpr || dpr) : dpr) + 'px');
      } catch (e) { warn('cover tile', e); h.style.removeProperty('--cv-tile'); }
    }
    function setCoverTheme(v) {
      v = v === 'dark' || v === 'light' ? v : 'auto';
      store.set('coverTheme', v);
      applyCoverTheme();
      if (S.art && !S.destroyed) S.art.notice.show = 'Тема обложки: ' + (v === 'auto' ? 'авто (' + (coverThemeNow() === 'light' ? 'светлая' : 'тёмная') + ')' : v === 'light' ? 'светлая' : 'тёмная');
      return v;
    }
    function setCoverPat(v) {
      store.set('coverPat', COVER_PATS.indexOf(v) >= 0 ? v : COVER_PAT);
      applyCoverTheme();
      return coverPat();
    }
