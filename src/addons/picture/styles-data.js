//! «Экстра»: стили числами. Номер стиля = eStyle (не переставлять); смешиваются по весам (xtBlend)
  // ручки: eye dense sep nature clean hal film grain, тон: con sat bw fade tS tL tM, кривые: blk shd hil vig, оттенки r y g b = [поворот°, насыщенность %, светлота %]
  const XT_GROUPS = ['Плёнка', 'Кино', 'Жёсткие', 'Ч/б'];
  const XT_STYLES = [null,
    { name: 'Плёнка', group: 0, eye: 16, dense: 80, film: 80, sep: 30, grain: 45, hal: 60, clean: 30, con: 0.16, tS: [-0.010, -0.012], tL: [0.006, 0.024] },
    { name: 'Серебро', group: 0, eye: 20, film: 60, grain: 60, clean: 60, con: 0.42, sat: -0.58, tS: [-0.004, -0.010], tL: [0, 0.006] },
    { name: 'Огонь и лёд', group: 1, eye: 18, sep: 70, dense: 60, hal: 40, con: 0.26, sat: 0.10, tS: [-0.036, -0.052], tM: [-0.006, -0.008], tL: [0.026, 0.052], blk: 26, r: [8, 25, 0], y: [-14, 25, 0], g: [45, -40, -10] },
    { name: 'Трёхцветка', group: 0, eye: 14, sep: 100, dense: 100, nature: 50, con: 0.18, sat: 0.34, tS: [0.004, -0.004], tL: [0.004, 0.014] },
    { name: 'Лунный холод', group: 1, eye: 10, clean: 50, film: 50, hal: 40, con: 0.10, sat: -0.30, tS: [-0.012, -0.034], tL: [-0.010, -0.010] },
    { name: 'Неон', group: 2, eye: 24, sep: 100, hal: 100, clean: 20, con: 0.26, sat: 0.38, tS: [0.012, -0.044], tL: [0.010, 0] },
    { name: 'Старая киноплёнка', group: 0, film: 90, grain: 80, hal: 70, con: 0.28, sat: -0.22, tS: [0.002, 0.012], tM: [0.008, 0.024], tL: [0.006, 0.036], blk: 22, vig: 55, b: [0, -45, -10] },
    { name: 'Нуар', group: 3, eye: 26, film: 50, grain: 70, hal: 50, con: 0.52, bw: 1 },
    { name: 'Холодный триллер', group: 1, dense: 50, grain: 25, con: 0.30, sat: -0.28, tS: [-0.026, -0.026], tL: [-0.008, -0.008], blk: 28, vig: 35, r: [0, -10, 0], y: [0, -45, 0], g: [25, -50, -10] },
    { name: 'Грязный криминал', group: 1, dense: 70, film: 50, grain: 55, con: 0.36, sat: -0.22, tS: [-0.018, 0.020], tM: [-0.010, 0.020], tL: [0.002, 0.032], blk: 35, shd: -15, vig: 40, g: [-25, -20, -10], b: [-40, -60, -20] },
    { name: 'Военная хроника', group: 1, eye: 20, film: 40, grain: 90, clean: 30, con: 0.50, sat: -0.62, tS: [-0.008, 0.016], tM: [-0.004, 0.012], tL: [0, 0.012], blk: 15, r: [0, 20, -5], g: [-30, 0, -10], b: [0, -40, 0] },
    { name: 'Пустынный зной', group: 1, dense: 40, film: 60, hal: 60, con: 0.38, sat: -0.20, tS: [0.012, 0.020], tM: [0.012, 0.050], tL: [0.004, 0.054], hil: 15, vig: 15, g: [-45, -30, 0], b: [-25, -45, -15] },
    { name: 'Подводная глубина', group: 1, hal: 30, con: 0.18, sat: -0.05, tS: [-0.046, -0.040], tM: [-0.044, -0.024], tL: [-0.032, -0.010], blk: 20, shd: -20, hil: -20, vig: 55, r: [0, -55, -20], y: [40, -35, -10] },
    { name: 'Ночной город', group: 2, dense: 40, hal: 80, con: 0.34, sat: 0.12, tS: [-0.010, -0.052], tL: [0.032, 0.044], blk: 42, shd: -10, vig: 30, r: [0, 20, 10], y: [-15, 30, 10], g: [40, -30, -10] },
    { name: 'Северный холод', group: 1, clean: 30, grain: 15, con: 0.20, sat: -0.45, tS: [-0.004, -0.040], tM: [-0.014, -0.032], tL: [-0.010, -0.012], blk: 20, hil: 12, r: [0, -20, 0], y: [0, -60, 0], b: [0, 35, -10] },
    { name: 'Ржавчина и сталь', group: 2, dense: 100, sep: 30, grain: 40, con: 0.40, sat: -0.10, tS: [-0.012, -0.024], tL: [0.006, 0.012], blk: 25, r: [10, 35, -10], y: [-30, 10, -15], g: [-50, -70, -10], b: [0, -45, -10] },
    { name: 'Кровь и чернила', group: 2, dense: 60, grain: 40, con: 0.46, tS: [0, -0.010], blk: 40, vig: 45, r: [0, 45, -18], y: [0, -92, 0], g: [0, -95, -30], b: [0, -90, -35] },
    { name: 'Готика', group: 1, dense: 50, hal: 30, con: 0.34, sat: -0.40, tS: [0.022, -0.046], tM: [0.006, -0.018], tL: [-0.004, -0.004], blk: 45, shd: -25, hil: -10, vig: 70, r: [-8, 30, -10] },
    { name: 'Золотой час', group: 1, film: 80, hal: 80, con: 0.14, sat: 0.18, tS: [0.006, -0.010], tM: [0.018, 0.032], tL: [0.022, 0.054], blk: 15, hil: 10, vig: 25, r: [10, 10, 0], g: [-45, 0, 0], b: [0, -20, -10] },
    { name: 'Киберпанк', group: 2, sep: 70, hal: 70, con: 0.30, sat: 0.30, tS: [-0.034, -0.055], tM: [0.034, -0.034], tL: [0.050, -0.016], blk: 35, y: [-40, -20, 0], g: [50, 20, 0], b: [20, 40, 0] },
    { name: 'Кислота', group: 2, dense: 50, grain: 20, con: 0.40, sat: 0.25, tS: [-0.012, 0.004], tM: [-0.050, 0.044], tL: [-0.038, 0.064], blk: 35, r: [-25, 30, 0], b: [-30, 0, -20] },
    { name: 'Раскалённый металл', group: 2, hal: 100, con: 0.42, sat: -0.35, tS: [0.044, 0.016], tM: [0.054, 0.046], tL: [0.022, 0.064], blk: 40, shd: -10, vig: 40, g: [-60, -70, -15], b: [0, -100, -30] },
    { name: 'Беспощадный чёрно-белый', group: 3, eye: 28, clean: 30, grain: 100, con: 0.85, bw: 1, blk: 50, shd: 12, hil: 22, r: [0, 0, 22], b: [0, 0, -40] },
    { name: 'Графит', group: 3, film: 80, grain: 25, con: 0.10, bw: 1, tS: [-0.004, -0.012], blk: 20, shd: -30, hil: -32, vig: 60, r: [0, 0, -15], g: [0, 0, -20], b: [0, 0, 25] },
  ];
  const XT_NUM = ['eye', 'dense', 'sep', 'nature', 'clean', 'hal', 'film', 'grain', 'con', 'sat', 'bw', 'fade', 'blk', 'shd', 'hil', 'vig'];
  const XT_VEC = ['tS', 'tL', 'tM', 'r', 'y', 'g', 'b'];
  // смесь стилей по весам: [[номер, вес 0..1], …]; сумма весов меньше 1 = слабее, больше 1 = делится на сумму
  function xtBlend(list) {
    const sum = Math.max(1, list.reduce((a, [, w]) => a + w, 0));
    const out = {};
    for (const [i, w] of list) {
      const s = XT_STYLES[i];
      if (!s || !(w > 0)) continue;
      for (const n of XT_NUM) if (s[n]) out[n] = (out[n] || 0) + s[n] * w / sum;
      for (const n of XT_VEC) if (s[n]) out[n] = s[n].map((v, j) => (out[n] ? out[n][j] : 0) + v * w / sum);
    }
    return out;
  }
  // числа для style.wgsl при силе k
  function xtStyleU(s, k) {
    const u = new Float32Array(24);
    const n = (v) => (v || 0) * k;
    u.set([n(s.blk) / 100, n(s.shd) / 100, n(s.hil) / 100, n(s.vig) / 100, n(s.tM && s.tM[0]), n(s.tM && s.tM[1])], 0);
    ['r', 'y', 'g', 'b'].forEach((h, i) => { const v = s[h]; if (v) u.set([n(v[0]) * Math.PI / 180, n(v[1]) / 100, n(v[2]) / 100], 8 + i * 4); });
    return u;
  }
  // параметр «Авто» → число стиля
  const XT_PILOT = [['eEye', 'eye'], ['eDense', 'dense'], ['eApart', 'sep'], ['hal', 'hal'], ['film', 'film'], ['clean', 'clean'], ['nature', 'nature'], ['grain', 'grain'], ['con', 'con'], ['sat', 'sat'], ['toneS', 'tS'], ['toneL', 'tL']];
  // проба наведением (не сохраняется): номер стиля или null
  let xtHover = null;
  // что действует сейчас: проба, выбранный стиль или смесь, которую поставил «Авто» (st.xtMix). s = числа, k = сила
  function xtStyleNow() {
    const id = xtHover !== null ? xtHover : S.eStyle;
    if (XT_STYLES[id]) return { s: XT_STYLES[id], k: (xtHover !== null && !S.eStyleK ? DEFAULTS.eStyleK : S.eStyleK) / 100 };
    if (xtHover === null && st && st.xtMix && st.xtMix.length) {
      const s = xtBlend(st.xtMix);
      for (const [name, field] of XT_PILOT) if (!pilotOn(name)) delete s[field];      // выключенное в «Что крутит «Авто»»
      return { s, k: st.xtMixK ?? 1 };
    }
    return { s: {}, k: 0 };
  }
