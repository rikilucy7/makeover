//! фон обложки: бархатный рельеф на canvas
    // ---------- фон обложки: бархатный рельеф ----------
    // Один раз рисуем бесшовную плитку 256x256 device px на canvas (карта высот, свет сверху-слева, нормировка по std), кладём как
    // data-URI в CSS-переменную. Без анимации, без внешних файлов. Рисунки: velvet (замша: мелкое зерно, по умолчанию), linen (рогожка:
    // полотняное плетение), diamond (стёганые ромбы с зерном). Выбор рисунка: GM-ключ `coverPat`, тема: `coverTheme` (auto/dark/light).
    const COVER_PATS = ['velvet', 'linen', 'diamond'];
    const COVER_PAL = {   // base: цвет плитки, amp: размах рельефа в уровнях яркости (1 std)
      dark: { base: [25, 24, 27], amp: 2.7, warm: 0.35 },
      light: { base: [244, 242, 238], amp: 2.5, warm: 0.25 },
    };
    const tileCache = {};
    function coverTile(theme, pat) {
      const key = theme + ':' + pat;
      if (tileCache[key]) return tileCache[key];
      const N = 256, pal = COVER_PAL[theme] || COVER_PAL.dark;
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
      const fine = [lat(128), lat(64), lat(32), lat(16)], fw = [0.9, 0.6, 0.22, 0.08];
      const grain = new Float32Array(N * N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let v = 0;
        for (let k = 0; k < 4; k++) v += fw[k] * vn(fine[k], 128 >> k, x, y);
        grain[y * N + x] = v + 0.25 * rnd();
      }
      let H = grain;   // карта высот
      if (pat === 'linen') {
        const P = 4, th = new Float32Array(2 * (N / P)).map(() => 0.85 + 0.3 * rnd());
        H = new Float32Array(N * N);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const i = Math.floor(x / P), j = Math.floor(y / P), top = (i + j) & 1;   // какая нить сверху
          const warp = Math.cos((x % P + 0.5) / P * Math.PI * 2 - Math.PI) * 0.5 + 0.5, weft = Math.cos((y % P + 0.5) / P * Math.PI * 2 - Math.PI) * 0.5 + 0.5;
          const hv = top ? 0.65 * warp * th[i] + 0.35 * weft * th[N / P + j] * 0.6 : 0.65 * weft * th[N / P + j] + 0.35 * warp * th[i] * 0.6;
          H[y * N + x] = hv * 2.2 + 0.35 * grain[y * N + x];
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
      const c = D.createElement('canvas'); c.width = c.height = N;
      const g = c.getContext('2d'), im = g.createImageData(N, N), d = im.data;
      for (let i = 0; i < N * N; i++) {
        let v = (z[i] - m) / sd + gk * (grain[i] - gm) / gs;
        v = Math.max(-2.6, Math.min(2.6, v)) * pal.amp * ak;
        d[i * 4] = pal.base[0] + v * (1 + pal.warm * 0.25); d[i * 4 + 1] = pal.base[1] + v; d[i * 4 + 2] = pal.base[2] + v * (1 - pal.warm * 0.25); d[i * 4 + 3] = 255;
      }
      g.putImageData(im, 0, 0);
      return (tileCache[key] = c.toDataURL('image/png'));
    }
    const coverPat = () => { const v = store.get('coverPat', 'velvet'); return COVER_PATS.indexOf(v) >= 0 ? v : 'velvet'; };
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
      const th = coverThemeNow(), blur = S.coverMode === 'blur';
      const key = th + ':' + blur + ':' + coverPat();
      if (h.__cvKey === key) return;   // ничего не изменилось (вызывается из наблюдателя за атрибутами html)
      h.__cvKey = key;
      h.classList.toggle('up-cv-light', th === 'light' && !blur);
      if (blur) { h.style.removeProperty('--cv-tile'); return; }
      try {
        const dpr = Math.max(1, Math.min(3, W.devicePixelRatio || 1));
        h.style.setProperty('--cv-tile', 'url("' + coverTile(th, coverPat()) + '")');
        h.style.setProperty('--cv-tile-px', (256 / dpr) + 'px');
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
      store.set('coverPat', COVER_PATS.indexOf(v) >= 0 ? v : 'velvet');
      applyCoverTheme();
      return coverPat();
    }
