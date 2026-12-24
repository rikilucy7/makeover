//! «Цвет сайта» (готовый или свой) и «Перекрывать цвет плеера». Зелёный = цвета самого сайта, для него ни одного правила сайту не добавляется
//! Из одного цвета считаются оттенки обеих тем (OKLCH: тон тот же, двигается светлота): текст не ниже 4,5:1
//! Плееру цвет передаётся переменными CSS на <html>: порядок запуска двух скриптов любой, смена действует сразу (см. core/look.js)
(function () {
  'use strict';
  // у оранжевого оттенки подобраны руками
  const ORANGE = {
    dark: { accent: '#ff7a1a', hover: '#ff8f3d', active: '#e86a0c', on: '#1c0f05' },
    light: { accent: '#a04400', hover: '#8f3c00', active: '#7d3400', on: '#ffffff' },
  };
  const BASE = { orange: '#ff7a1a', blue: '#7ab0ff', red: '#ef4136', white: '#ffffff', gray: '#9aa0a8' };
  const GREEN = '#2ac07f';

  // ---------- цвет ----------
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = (a) => '#' + a.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('');
  const lin = (x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
  const gam = (x) => 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
  const lum = (h) => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const mix = (c, bg, k) => { const a = rgb(c), b = rgb(bg); return hex(a.map((x, i) => x * k + b[i] * (1 - k))); };
  function toLch(h) {
    const [r, g, b] = rgb(h).map(lin);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)];
  }
  // не помещается в sRGB: убираем насыщенность, тон и светлота те же
  function fromLch(L, C, h) {
    for (;; C -= 0.004) {
      const A = Math.max(0, C) * Math.cos(h), B = Math.max(0, C) * Math.sin(h);
      const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3), m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3), s = Math.pow(L - 0.0894841775 * A - 1.291485548 * B, 3);
      const c = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
      if (C <= 0 || c.every((x) => x >= -0.001 && x <= 1.001)) return hex(c.map((x) => gam(Math.min(1, Math.max(0, x)))));
    }
  }
  // двигать светлоту от L с шагом, пока цвет не подойдёт
  function fit(L, C, h, step, good) {
    let c = fromLch(L, C, h);
    while (!good(c) && L + step >= 0 && L + step <= 1) { L += step; c = fromLch(L, C, h); }
    return c;
  }
  const onFor = (c) => (ratio(c, '#ffffff') >= ratio(c, '#121212') ? '#ffffff' : '#121212');
  // наведение и нажатие: дальше от цвета текста на акценте; упёрлись в чёрное или белое — в другую сторону, не теряя читаемости
  function states(accent) {
    const [L, C, h] = toLch(accent), on = onFor(accent);
    let d = on === '#ffffff' ? -0.05 : 0.05;
    if (L + 2 * d < 0.1 || L + 2 * d > 0.98) d = -d;
    if (L < 0.2 && d > 0) d = 0.18;   // у самого чёрного мелкий шаг на глаз не виден
    const at = (k) => { for (let x = L + d * k; Math.abs(x - L) > 0.005; x -= d / 5) { const c = fromLch(x, C, h); if (ratio(on, c) >= 4.5) return c; } return accent; };
    return { accent, hover: at(1), active: at(2), on };
  }
  // тёмная тема: не темнее 0,65 и читается на тонированной подложке самого светлого из тёмных фонов страницы
  function dark(base) {
    const [L, C, h] = toLch(base);
    return states(fit(Math.max(L, 0.65), C, h, 0.005, (c) => ratio(c, mix(c, '#1c202b', 0.14)) >= 4.6));
  }
  // светлая: то же на светлом фоне. Белый и серый уводим в графит: средне-серый акцент не отличить от обычных подписей
  function light(base) {
    const [L, C, h] = toLch(base);
    return states(fit(C < 0.04 ? Math.min(L, 0.3 + (1 - L) * 0.25) : L, C, h, -0.005, (c) => ratio(c, mix(c, '#f0f0f3', 0.14)) >= 4.6));
  }
  // плеер всегда на тёмном кадре: слишком тёмный цвет осветляем
  function video(base) { const [L, C, h] = toLch(base); return fit(L, C, h, 0.005, (c) => ratio(c, '#121212') >= 4.5); }

  // ---------- правила сайта ----------
  const vars = (s) => `--kp-accent: ${s.accent} !important; --kp-accent-rgb: ${rgb(s.accent).join(', ')} !important;
      --kp-accent-hover: ${s.hover} !important; --kp-accent-active: ${s.active} !important; --kp-on-accent: ${s.on} !important;`;
  // белые галочки, точки и бегунки выключателей Bootstrap на почти белом акценте не видны
  const icon = (body) => `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='${body}%3c/svg%3e")`;
  const DARK_MARKS = `
    html:root .form-check-input:checked[type=checkbox] { --bs-form-check-bg-image: ${icon("0 0 20 20'%3e%3cpath fill='none' stroke='%23121212' stroke-linecap='round' stroke-linejoin='round' stroke-width='3' d='m6 10 3 3 6-6'/%3e")}; }
    html:root .form-check-input:checked[type=radio] { --bs-form-check-bg-image: ${icon("-4 -4 8 8'%3e%3ccircle r='2' fill='%23121212'/%3e")}; }
    html:root .form-switch .form-check-input:checked { --bs-form-switch-bg: ${icon("-4 -4 8 8'%3e%3ccircle r='3' fill='%23121212'/%3e")}; }`;
  function site(d, l, mark) {
    // селекторы с запасом по весу: colors.js задаёт свой зелёный светлой темы тоже с !important
    return `
    html:root:root { ${vars(d)} --bs-primary: var(--kp-accent) !important; --bs-primary-rgb: var(--kp-accent-rgb) !important; }
    html:root:root[data-bs-theme="light"] { ${vars(l)} }
    /* кнопки бегунков пишут по акценту белым */
    html:root .qp-chip.is-on, html:root .qp-chip.is-reset.is-on { color: var(--kp-on-accent) !important; }
    /* значок «просмотрено» стоит на тёмном круге и в светлой теме: ему яркий оттенок */
    html .kp-watched { color: ${mark}; }`
      + (ratio(d.accent, '#ffffff') < 2 ? DARK_MARKS.replace(/html:root /g, 'html:root[data-bs-theme="dark"] ') : '');
  }

  const HEX = /^#[0-9a-f]{6}$/i;
  const st = document.createElement('style');
  st.id = 'kpr-accent';
  const paint = () => {
    const name = R.val('accent'), own = String(R.val('accentOwn'));
    const base = name === 'own' ? (HEX.test(own) ? own : '') : BASE[name] || '';   // пусто = зелёный сайта
    const player = base ? video(base) : GREEN;
    let css = '';
    if (base) css = name === 'orange' ? site(ORANGE.dark, ORANGE.light, player) : site(dark(base), light(base), player);
    if (R.val('paintPlayer')) css += `\n    html:root { --kpr-player-accent: ${player}; --kpr-player-on-accent: #121212; }`;
    st.textContent = css;
    if (!css) st.remove(); else if (!st.isConnected) document.documentElement.appendChild(st);
  };
  R.on('accent', paint);
  R.on('accentOwn', paint);
  R.on('paintPlayer', paint);
  paint();
})();
