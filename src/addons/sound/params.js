//! профиль (ТВ или Наушники) и параметры обработки из настроек
  // ======================================================================
  // Профиль: ТВ или Наушники (только вручную)
  // ======================================================================
  const activeProfile = () => (S.mode === 'tv' ? 'tv' : 'hp');
  const PNAME = { tv: 'Телевизор', hp: 'Наушники' };

  // ======================================================================
  // Параметры обработки из настроек (+ текущая громкость плеера)
  // ======================================================================
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  function effective(vol) {
    const prof = activeProfile();
    const P = S[prof];
    const nightOn = !!P.night.on;
    const ns = P.night.str / 100;
    const ss = P.speech.str / 100;
    const sp = P.space.str / 100;
    // Тихий режим: 0 дБ при громкости ≥ 0.8, максимум при 0.15 и ниже
    const t = clamp((0.8 - vol) / (0.8 - 0.15), 0, 1) * (P.quiet.str / 100);
    const atten = -10 + 5 * sp;       // уровень кроссфида, дБ: от −10 до −5
    return {
      prof,
      night: {
        on: nightOn,
        T: -14 - 26 * ns,             // порог, дБ: при 62% ≈ −30
        R: 1.5 + 4.17 * ns,           // степень: при 62% ≈ 4
        K: 10, att: 0.005, rel: 0.25,
        scream: nightOn && !!P.night.scream,
        scH: 18 - 8 * ns,             // запас над средней громкостью, выше которого резко гасим
      },
      speech: { on: P.speech.on, pres: 5 * ss, side: -4 * ss, hp: 35 + 45 * ss },
      quiet: { on: P.quiet.on, low: 8 * t, high: 4 * t },
      cross: { on: prof === 'hp' && P.space.on, k: Math.pow(10, atten / 20) },
      wide: { on: prof === 'tv' && P.space.on, db: 4 * sp },
      bass: { on: P.bass.on, mix: 0.7 * (P.bass.str / 100) },
    };
  }
