//! палитры: как цвет сайта переходит в тёмную и светлую тему
  // ======================================================================
  // Палитры (всё в OKLab-светлоте L: 0 — чёрный, 1 — белый)
  // ======================================================================
  const TINT_A = -0.0035, TINT_B = -0.0085;     // лёгкий холодный оттенок нейтралей светлой темы
  const TONES = {
    // тёмная тема: светлые поверхности -> тёмные (фон страницы почти чёрный)
    darkBg: [[0.5, 0.5], [0.65, 0.42], [0.8, 0.32], [0.88, 0.25], [0.93, 0.205], [0.97, 0.17], [1, 0.14]],
    // тёмная тема: тёмный текст -> светлый
    darkFg: [[0, 0.935], [0.15, 0.89], [0.3, 0.82], [0.45, 0.745], [0.57, 0.68], [0.7, 0.63], [0.78, 0.6]],
    // светлая тема: тёмные поверхности -> светлые
    lightBgFromDark: [[0, 1], [0.14, 0.99], [0.2, 0.972], [0.26, 0.948], [0.32, 0.925], [0.4, 0.885], [0.5, 0.84], [0.6, 0.79]],
    // светлая тема: светлый текст -> тёмный
    lightFgFromDark: [[0.5, 0.5], [0.6, 0.47], [0.7, 0.4], [0.8, 0.31], [0.9, 0.24], [1, 0.19]],
    // светлая тема: собственный тёмный текст — мягче и контрастнее серый
    lightFg: [[0, 0.19], [0.3, 0.34], [0.45, 0.42], [0.57, 0.47], [0.7, 0.5], [0.78, 0.52]],
  };
  const INK_DARK = 0.93;   // текст в тёмной теме поверх альфы
  const INK_LIGHT = 0.19;  // текст в светлой теме поверх альфы

  // Возвращает [r,g,b,a] — во что превратить цвет, либо null (оставить как есть)
  // Полупрозрачный текст (подписи, даты, «отключённые» пункты) на тёмном/светлом фоне часто даёт контраст ниже 4,5:1:
  // подтягиваем только прозрачность текста, цвет не трогаем
  function mapColor(T, region, cls, r, g, b, a) {
    const o = mapColor0(T, region, cls, r, g, b, a);
    if (cls !== 'f' || (region !== 'l' && region !== 'd')) return o;
    const c = o || [r, g, b, a];
    if (c[3] < 0.15) return o;
    const [L, A, B] = toOK(c[0], c[1], c[2]);
    if ((T === 'dark' ? L >= 0.5 : L < 0.62) === false) return o;   // нужен только «чернильный» цвет темы: светлый в тёмной, тёмный в светлой
    const neutral = Math.hypot(A, B) < 0.045;
    const floor = T === 'dark' ? (neutral ? 0.5 : 0.75) : (neutral ? 0.8 : 0.85);
    if (c[3] >= floor) return o;
    return [c[0], c[1], c[2], floor];
  }
  function mapColor0(T, region, cls, r, g, b, a) {
    if (a < 0.02) return null;
    const [L, A, B] = toOK(r, g, b);
    const C = Math.hypot(A, B);
    const neutral = C < 0.045;
    // нейтраль светлой темы получает лёгкий холодный оттенок (чистый белый остаётся белым)
    const mk = (l, aa = a) => (neutral
      ? [...fromOK(l, l >= 0.999 ? 0 : TINT_A, l >= 0.999 ? 0 : TINT_B), aa]
      : [...fromOK(l, A, B), aa]);
    const flat = (l, aa = a) => [...fromOK(l, 0, 0), aa];

    if (T === 'dark' && region === 'l') {
      if (cls === 'b') {
        if (!neutral) return null;
        if (a >= 0.85) return L >= 0.5 ? flat(pw(TONES.darkBg, L), a) : null;
        if (L < 0.35) return a <= 0.4 ? [255, 255, 255, a] : null;   // тонкие чёрные заливки/линии -> белые
        if (L >= 0.7) return flat(pw(TONES.darkBg, L), a);
        return null;
      }
      if (cls === 'f') {
        if (!neutral) return L < 0.74 ? [...fromOK(0.74, A, B), a] : null;
        if (L >= 0.78) return null;
        return flat(a >= 0.85 ? pw(TONES.darkFg, L) : (L < 0.35 ? INK_DARK : pw(TONES.darkFg, L)), a);
      }
    }
    if (T === 'dark' && region === 'd') {
      if (cls === 'b' && neutral && a >= 0.85 && L < 0.14) return flat(0.14, a);   // чисто чёрный -> фон темы
      return null;
    }
    if (T === 'light' && region === 'l') {
      if (cls === 'b') {
        if (!neutral || a < 0.85 || L < 0.8 || L >= 0.999) return null;
        return mk(Math.max(0.66, 1 - (1 - L) * 1.6), a);
      }
      if (cls === 'f') {
        if (!neutral) return L > 0.45 ? [...fromOK(0.45, A, B), a] : null;
        if (L >= 0.78) return null;
        return mk(pw(TONES.lightFg, L), a);
      }
    }
    if (T === 'light' && region === 'd') {
      if (cls === 'b') {
        if (!neutral) return null;
        if (a >= 0.85) return L < 0.6 ? mk(pw(TONES.lightBgFromDark, L), a) : null;
        if (L >= 0.7) return mk(INK_LIGHT, a);                           // полупрозрачный белый -> полупрозрачный тёмный
        if (L < 0.35) return [255, 255, 255, a];                         // чёрные виньетки/подложки -> белые, под цвет новой поверхности
        return null;
      }
      if (cls === 'f') {
        if (!neutral) return L > 0.55 ? [...fromOK(0.55, A, B), a] : null;
        if (L < 0.5) return null;
        return mk(pw(TONES.lightFgFromDark, L), a);
      }
    }
    return null;
  }
