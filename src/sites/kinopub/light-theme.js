// ==UserScript==
// @name         Kinopub Light Theme
// @namespace    rikilucy7
// @version      2.0
// @description  Тема Kinopub: как в системе / светлая / тёмная / «Закат», выбор из меню у кнопки в шапке
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addStyle
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  const html = document.documentElement;
  const MODES = ['auto', 'light', 'dark', 'sunset'];
  const ICONS = { auto: 'bi-circle-half', light: 'bi-sun', dark: 'bi-moon-stars', sunset: 'bi-sunset' };
  const LABELS = { auto: 'Тема: как в системе', light: 'Тема: светлая', dark: 'Тема: тёмная', sunset: 'Тема: «Закат» (опыт)' };
  // метка своего стиля: по ней отличаем себя от старого отдельного скрипта темы и узнаём вторую копию
  const OURS = '/* kinopub-redesign: тема */';

  let mode = GM_getValue('mode', 'auto');
  if (!MODES.includes(mode)) mode = 'auto';
  const sysDark = window.matchMedia('(prefers-color-scheme: dark)');
  let box = null, btn = null;   // кнопка с меню в шапке (появится после загрузки DOM)
  let closeT = 0, clockT = 0, stepT = 0;
  // Старый отдельный light-theme рядом: он возвращает свой data-bs-theme сразу после любой чужой записи. Два таких наблюдателя с разными
  // режимами зациклили бы вкладку, поэтому, пока он включён, темой управляет он, а мы молчим (yieldTo). Узнаём его по стилю с `html.tl-light`.
  let yielded = false, writes = [];
  const foreign = () => [...document.querySelectorAll('style')].some((s) => s.textContent.includes('html.tl-light {') && !s.textContent.includes(OURS));

  // ======================================================================
  // Светлая палитра: подменяем токены сайта (--kp-*), всё остальное
  // на сайте и в моих скриптах перекрашивается само
  // ======================================================================
  if (foreign()) yielded = true;
  else GM_addStyle(OURS + `
    html.tl-light {
      --kp-bg: #f4f5f7;
      --kp-surface: #ffffff;
      --kp-surface-2: #f0f2f5;
      --kp-surface-3: #e4e7ec;
      --kp-line: rgba(16, 24, 40, .08);
      --kp-overlay: rgba(10, 12, 18, .55);

      --kp-text: #1c2230;
      --kp-text-2: #5a6272;
      --kp-text-3: #7b8394;

      --kp-warn: #b97c00;
      --kp-warn-rgb: 185, 124, 0;
      --kp-danger: #d63a3a;

      --kp-shadow: 0 8px 24px rgba(16, 24, 40, .07);
      --kp-select-chevron: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3e%3cpath fill='none' stroke='%235a6272' stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M2 5l6 6 6-6'/%3e%3c/svg%3e");
      --kp-select-chevron-up: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3e%3cpath fill='none' stroke='%235a6272' stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M2 11l6-6 6 6'/%3e%3c/svg%3e");
      color-scheme: light;
    }

    /* Bootstrap в светлом режиме — те же связки, что сайт делает для тёмного */
    html.tl-light[data-bs-theme=light] {
      --bs-body-bg: var(--kp-bg);
      --bs-body-color: var(--kp-text);
      --bs-body-font-family: var(--kp-font);
      --bs-emphasis-color: var(--kp-text);
      --bs-secondary-color: var(--kp-text-2);
      --bs-tertiary-color: var(--kp-text-3);
      --bs-secondary-bg: var(--kp-surface);
      --bs-tertiary-bg: var(--kp-surface-2);
      --bs-border-color: var(--kp-line);
      --bs-border-color-translucent: var(--kp-line);
      --bs-border-radius: var(--kp-radius-sm);
      --bs-border-radius-lg: var(--kp-radius);
      --bs-border-radius-xl: var(--kp-radius-lg);
      --bs-primary: var(--kp-accent);
      --bs-primary-rgb: var(--kp-accent-rgb);
      --bs-focus-ring-color: rgba(var(--kp-accent-rgb), .25);
    }

    /* --- места, где у сайта цвета вписаны напрямую (под тёмный фон) --- */
    html.tl-light .kp-item-row {
      background: var(--kp-surface); border-color: rgba(16, 24, 40, .07);
      box-shadow: var(--rk-shadow-1);
    }
    html.tl-light .kp-profile-avatar { box-shadow: var(--rk-shadow-1); }

    /* плашки поверх постеров и кадров остаются тёмными — текст на них светлый */
    html.tl-light .kp-flag:not(.kp-flag-accent):not(.kp-flag-winner),
    html.tl-light .kp-rating-pill,
    html.tl-light .kp-episode:not(.is-active) .kp-episode-num,
    html.tl-light .kp-media-dur { color: var(--rk-on-over); }
    html.tl-light .kp-item-row-rating .kp-rating-link { color: var(--rk-on-over); }

    html.tl-light .kp-cell .form-control { background: rgba(16, 24, 40, .035); }
    html.tl-light .kp-episode:hover { border-color: rgba(16, 24, 40, .16); }
    html.tl-light .kp-typeahead { box-shadow: var(--rk-shadow-3); }
    html.tl-light .kp-selection-tools .kp-iconbtn { box-shadow: var(--rk-shadow-2); color: var(--rk-on-over); }
    html.tl-light .table {
      --bs-table-striped-bg: rgba(16, 24, 40, .025);
      --bs-table-hover-bg: rgba(16, 24, 40, .045);
    }
    html.tl-light .tooltip { --bs-tooltip-bg: #1c2230; --bs-tooltip-color: #fff; }

    /* --- плавный переход при смене темы (только в момент смены) --- */
    @media (prefers-reduced-motion: no-preference) {
      html.tl-anim, html.tl-anim *, html.tl-anim *::before, html.tl-anim *::after {
        transition: background-color var(--rk-t-base) ease, border-color var(--rk-t-base) ease, color var(--rk-t-base) ease, box-shadow var(--rk-t-base) ease !important;
      }
    }

    /* --- кнопка в шапке и выезжающие из неё варианты --- */
    .tl-theme { position: relative; display: flex; flex: none; }
    .tl-menu {
      position: absolute; z-index: 1050; top: 100%; right: 0; display: flex; gap: var(--rk-s-2); padding: var(--rk-s-4);
      border: 1px solid var(--kp-line); border-radius: var(--rk-r-sm); background: var(--kp-surface); box-shadow: var(--rk-shadow-2);
      visibility: hidden; opacity: 0; transform: translateY(calc(-1 * var(--rk-s-8)));
      transition: opacity var(--rk-t-fast) var(--rk-ease), transform var(--rk-t-fast) var(--rk-ease), visibility 0s var(--rk-t-fast);
    }
    .tl-open > .tl-menu { visibility: visible; opacity: 1; transform: none; transition-delay: 0s; }
    .tl-menu > .kp-iconbtn[aria-pressed="true"] { background: var(--kpr-on-bg); color: var(--kpr-on-fg); }
    .tl-clock {
      position: absolute; top: 100%; right: -1px; width: min(300px, calc(100vw - 16px)); padding: var(--rk-s-12);
      border: 1px solid var(--kp-line); border-radius: var(--rk-r-md); background: var(--kp-surface); box-shadow: var(--rk-shadow-2);
      color: var(--kp-text); font-size: var(--rk-fs-xs); line-height: 1.4; font-variant-numeric: tabular-nums; cursor: default;
      visibility: hidden; opacity: 0; transform: translateY(calc(-1 * var(--rk-s-8)));
      transition: opacity var(--rk-t-fast) var(--rk-ease), transform var(--rk-t-fast) var(--rk-ease), visibility 0s var(--rk-t-fast);
    }
    .tl-open.tl-clocked .tl-clock { visibility: visible; opacity: 1; transform: none; transition-delay: 0s; }
    .tl-times, .tl-caps, .tl-foot { display: flex; align-items: baseline; justify-content: space-between; gap: var(--rk-s-8); }
    .tl-times b { font-size: var(--rk-fs-2xl); font-weight: var(--rk-fw-head); }
    .tl-times small, .tl-caps, .tl-steps, .tl-foot { color: var(--kp-text-2); font-size: var(--rk-fs-xs); }
    .tl-clock .tr-wrap { margin-top: var(--rk-s-8); }
    .tl-mark, .tl-now { position: absolute; top: 50%; width: 2px; margin-left: -1px; pointer-events: none; }
    .tl-mark { z-index: 1; height: 10px; margin-top: -5px; background: var(--kp-text-2); }
    .tl-now { z-index: 2; height: 20px; margin-top: -10px; background: var(--kp-text); }
    .tl-steps { margin-top: var(--rk-s-8); }
    .tl-foot { align-items: center; min-height: var(--rk-h-sm); margin-top: var(--rk-s-4); }
    .tl-reset { flex: none; padding: var(--rk-s-4) var(--rk-s-8); border: 0; border-radius: var(--rk-r-sm); background: var(--kp-surface-2); color: var(--kp-text); font: inherit; cursor: pointer; }
    .tl-reset:is(:hover, :focus-visible) { background: var(--kp-surface-3); }
    .tl-clock [hidden] { display: none; }
    @media (prefers-reduced-motion: reduce) { .tl-menu, .tl-clock { transform: none; transition: none; } }
  `);

  // ======================================================================
  // «Закат»: светлая шагами переходит в тёмную, каждый раз проходя половину оставшегося времени
  // ======================================================================
  // шаг 0 (светлая) .. 4 (тёмная). now, from (светлая с), to (тёмная с) в минутах суток; dark: что говорит система, null = решают только часы
  function duskStep(now, from, to, dark) {
    if (dark === true) return 4;
    const mod = (m) => ((m % 1440) + 1440) % 1440, day = mod(to - from) || 1440, t = mod(now - from);
    if (t < day) return t * 2 < day ? 0 : t * 4 < day * 3 ? 1 : t * 8 < day * 7 ? 2 : 3;
    if (dark === null) return 4;
    // ночь по часам, а система светлая: она припозднилась с тёмной (держим шаг 3) или уже посветлела
    return t - day < 1440 - t ? 3 : 0;
  }
  let preview = null;   // часы под бегунком, пока ручку не отпустили
  let clock = null;     // блок часов в меню тем: { range, from, to, now, steps, mark[], nowMark, note, reset }
  // часы: заданные руками или время, когда система переключалась в прошлый раз
  function hours() {
    const [light, dark] = preview || [GM_getValue('duskLight', -1), GM_getValue('duskDark', -1)];
    const atLight = GM_getValue('sysLightAt', -1), atDark = GM_getValue('sysDarkAt', -1);   // -1: такого переключения ещё не видели
    return {
      from: light >= 0 ? light : atLight >= 0 ? atLight : 600, to: dark >= 0 ? dark : atDark >= 0 ? atDark : 1320,
      bySystem: light < 0 && dark < 0, seenLight: atLight >= 0, seenDark: atDark >= 0,
    };
  }
  const minutes = () => { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; };
  function dusk() {
    const { from, to, bySystem } = hours(), now = minutes();
    const step = duskStep(now, from, to, bySystem ? sysDark.matches : null);
    // минуты до ближайшей границы: начала шагов, начала ночи и её середины
    const day = ((to - from + 1440) % 1440) || 1440;
    const next = Math.min(...[0, day / 2, day * .75, day * .875, day, (day + 1440) / 2].map((b) => (from + b - now + 2880) % 1440 || 1440));
    return { step, next };
  }

  // ======================================================================
  // Применение темы
  // ======================================================================
  let step = 0;
  const isLight = () => mode === 'light' || (mode === 'auto' && !sysDark.matches) || (mode === 'sunset' && step < 2);
  // идёт фильм: плавная смена цветов дёргала бы его
  const watching = () => !!document.fullscreenElement || [...document.querySelectorAll('video')].some((v) => !v.paused && !v.ended);

  // старый скрипт рядом (или кто-то ещё упорно ставит свою тему): отдаём управление, свою кнопку убираем
  function yieldTo() {
    if (yielded) return;
    yielded = true;
    watcher.disconnect();
    clearTimeout(stepT);
    dropButton();
    html.removeAttribute('data-kpr-dusk');
    html.classList.toggle('tl-light', html.getAttribute('data-bs-theme') === 'light');
    adopt();
  }
  // режим старого скрипта (подпись его кнопки) запоминаем, пока свой не выбирали: после его выключения тема не изменится
  function adopt() {
    const old = document.querySelector('.tl-toggle'), own = GM_getValue('mode', null);
    if (!old || (own !== null && own !== GM_getValue('adopted', null))) return;
    const m = MODES.find((k) => LABELS[k] === old.getAttribute('aria-label'));
    if (m && m !== own) { mode = m; GM_setValue('adopted', m); GM_setValue('mode', m); }
  }

  function apply(animate) {
    if (yielded) return;
    clearTimeout(stepT);
    step = 0;
    if (mode === 'sunset') {
      const d = dusk();
      step = d.step;
      stepT = setTimeout(() => apply(true), d.next * 60000 + 500);
    }
    const light = isLight(), mid = step > 0 && step < 4 ? String(step) : null;
    if (animate && (light !== html.classList.contains('tl-light') || mid !== html.getAttribute('data-kpr-dusk')) && !watching()) {
      html.classList.add('tl-anim');
      setTimeout(() => html.classList.remove('tl-anim'), 400);
    }
    html.classList.toggle('tl-light', light);
    if (mid) html.setAttribute('data-kpr-dusk', mid); else html.removeAttribute('data-kpr-dusk');
    html.setAttribute('data-bs-theme', light ? 'light' : 'dark');
    updateButton();
    if (!preview) paintClock();
  }

  apply(false);  // сразу, до отрисовки — без вспышки чужой темы

  // если сайт сам вернёт data-bs-theme="dark" — возвращаем как надо
  const watcher = new MutationObserver(() => {
    const want = isLight() ? 'light' : 'dark';
    if (html.getAttribute('data-bs-theme') === want) return;
    const now = performance.now();
    writes = writes.filter((t) => now - t < 2000); writes.push(now);
    if (foreign() || writes.length > 5) return yieldTo();
    html.setAttribute('data-bs-theme', want);
  });
  if (!yielded) watcher.observe(html, { attributes: true, attributeFilter: ['data-bs-theme'] });

  // мак переключился: время запоминаем в любом режиме (по нему считает «Закат»), «как в системе» и «Закат» сразу меняются
  sysDark.addEventListener('change', () => {
    GM_setValue(sysDark.matches ? 'sysDarkAt' : 'sysLightAt', Math.floor(minutes()));
    if (mode === 'auto' || mode === 'sunset') apply(true);
  });
  // во сне и в фоне таймер опаздывает
  document.addEventListener('visibilitychange', () => { if (mode === 'sunset' && !document.hidden) apply(true); });

  function setMode(m) {
    mode = m;
    GM_setValue('mode', mode);
    R.changed();
    apply(true);
  }
  R.on('mode', (m) => { if (m !== mode) { mode = m; apply(true); } });
  R.on('duskLight', () => apply(true));
  R.on('duskDark', () => apply(true));
  R.on('themeBtn', (v) => { if (v) mountButton(); else dropButton(); });

  // ======================================================================
  // Кнопка в шапке: варианты выезжают при наведении, щелчке, касании и фокусе с клавиатуры
  // ======================================================================
  function updateButton() {
    if (!box) return;
    btn.firstChild.className = 'bi ' + ICONS[mode];
    btn.setAttribute('aria-label', LABELS[mode]);
    btn.title = LABELS[mode];
    for (const b of box.querySelectorAll('[data-mode]')) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
  }

  // ----- часы «Заката»: выезжают под значками -----
  const GAP = 120;   // меньше двух часов между ручками не бывает
  const hm = (m) => String(Math.floor(m / 60)).padStart(2, '0') + ':' + String(Math.floor(m % 60)).padStart(2, '0');
  function elem(tag, cls, text) {
    const n = document.createElement(tag);
    n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  // числа и отметки по паре часов
  function drawHours(a, b) {
    if (!clock) return;
    const day = ((b - a + 1440) % 1440) || 1440;   // из настроек день может идти и через полночь
    const { range, mark, nowMark } = clock, at = [.5, .75, .875].map((p) => (a + day * p) % 1440);
    clock.from.textContent = hm(a);
    clock.to.textContent = hm(b || 1440);
    at.forEach((m, i) => { mark[i].style.left = range.left(m); });
    clock.steps.textContent = 'Шаги: ' + at.map(hm).join(' · ');
    const now = minutes();
    clock.now.textContent = 'сейчас ' + hm(now);
    nowMark.style.left = range.left(now);
    range.from.setAttribute('aria-valuetext', hm(a));
    range.to.setAttribute('aria-valuetext', hm(b));
  }
  // откуда взялись часы: пока система при нас не меняла тему, они примерные
  function noteOf({ bySystem, seenLight, seenDark }) {
    if (!bySystem) return 'Часы заданы вручную';
    if (seenLight && seenDark) return 'Как система сменила тему в прошлый раз';
    if (seenLight || seenDark) return seenDark ? '«Тёмная с» по системе, «Светлая с» примерно' : '«Светлая с» по системе, «Тёмная с» примерно';
    return 'Часы примерные: смены темы в системе ещё не было';
  }
  // ручки по тому, что записано: в настройках можно задать и обратный порядок, тогда показываем ближайшее допустимое
  function paintClock() {
    if (!clock) return;
    const h = hours(), a = Math.min(h.from, 1440 - GAP), b = Math.max(h.to || 1440, a + GAP);
    clock.range.set(a, b);
    drawHours(h.from, h.to);   // подписи точные: ручки стоят по получасам, а система могла переключиться в 18:40
    clock.note.textContent = noteOf(h);
    clock.reset.hidden = h.bySystem;
  }
  // часы в настройки: обе стороны сразу, -1 = как в системе
  function saveHours(light, dark) {
    preview = [light, dark];   // пока пишутся два ключа, тема не видит половину пары
    GM_setValue('duskLight', light);
    GM_setValue('duskDark', dark);
    preview = null;
    R.changed();
    apply(true);
  }

  function buildClock() {
    const wrap = elem('div', 'tl-clock');
    wrap.setAttribute('role', 'group');
    wrap.setAttribute('aria-label', 'Часы темы «Закат»');
    const times = elem('div', 'tl-times'), from = elem('b', ''), to = elem('b', ''), now = elem('small', '');
    times.append(from, now, to);
    const caps = elem('div', 'tl-caps');
    caps.append(elem('span', '', 'Светлая с'), elem('span', '', 'Тёмная с'));
    const range = R.dualRange({
      min: 0, max: 1440, step: 30, a: 600, b: 1320, gap: GAP,
      draw(a, b) {
        if (!preview) return;   // ручки не трогают: подписи ставит paintClock
        preview = [a, b % 1440];
        drawHours(a, b);
        apply(true);
      },
      change() { const [a, b] = preview || [+range.from.value, +range.to.value % 1440]; saveHours(a, b); },
    });
    [[range.from, 'Светлая с'], [range.to, 'Тёмная с']].forEach(([r, name]) => {
      r.removeAttribute('tabindex');
      r.setAttribute('aria-label', name);
      // до обработчика бегунка: с этого движения часы берутся из-под ручек
      r.addEventListener('input', () => { preview = [+range.from.value, +range.to.value % 1440]; }, true);
    });
    const mark = [1, 2, 3].map(() => elem('i', 'tl-mark')), nowMark = elem('i', 'tl-now');
    range.el.prepend(...mark, nowMark);
    const scale = elem('div', 'tl-caps');
    scale.append(elem('span', '', '00:00'), elem('span', '', '12:00'), elem('span', '', '24:00'));
    const steps = elem('div', 'tl-steps'), note = elem('span', 'tl-note'), reset = elem('button', 'tl-reset', 'Автоматически');
    reset.type = 'button';
    reset.addEventListener('click', () => saveHours(-1, -1));
    const foot = elem('div', 'tl-foot');
    foot.append(note, reset);
    wrap.append(times, caps, range.el, scale, steps, foot);
    clock = { range, from, to, now, steps, mark, nowMark, note, reset };
    return wrap;
  }
  // часы видны только у «Заката». Прячутся не сразу: путь от его значка к дальней ручке идёт через соседние
  function clockFor(m, wait) {
    clearTimeout(clockT);
    if (m === 'sunset') showClock();
    else if (!dragging) clockT = setTimeout(() => box && box.classList.remove('tl-clocked'), wait);
  }
  function showClock() {
    paintClock();
    // под правым краем меню; на узком экране сдвигаем, чтобы левый край не уехал
    const panel = box.querySelector('.tl-clock'), edge = box.querySelector('.tl-menu').getBoundingClientRect().right + 1;
    panel.style.right = -1 - Math.max(0, panel.offsetWidth + 8 - edge) + 'px';
    box.classList.add('tl-clocked');
  }

  // ----- открытие и закрытие -----
  let dragging = false;
  // уход курсора: пока тянут ручку или внутри фокус с клавиатуры, меню остаётся
  const leave = () => { clearTimeout(closeT); closeT = setTimeout(() => { if (!dragging && !box.querySelector(':focus-visible')) show(false); }, 300); };
  function drop(e) {
    if (!dragging) return;
    dragging = false;
    removeEventListener('pointerup', drop, true);
    removeEventListener('pointercancel', drop, true);
    if (!box || e.pointerType === 'touch') return;
    const held = document.activeElement;
    // стрелки снова у страницы; после события change, оно приходит следом за отпусканием
    if (held && box.contains(held)) setTimeout(() => held.blur(), 0);
    if (!box.contains(document.elementFromPoint(e.clientX, e.clientY))) leave();
  }
  function grab(e) {
    if (e.target.type !== 'range') return;
    dragging = true;
    clearTimeout(closeT);
    addEventListener('pointerup', drop, true);
    addEventListener('pointercancel', drop, true);
  }

  const outside = (e) => { if (!box.contains(e.target)) show(false); };
  function escape(e) {
    if (e.key !== 'Escape') return;
    e.preventDefault(); e.stopPropagation();
    if (box.contains(document.activeElement)) btn.focus();
    show(false);
  }
  function show(on) {
    clearTimeout(closeT);
    box.classList.toggle('tl-open', on);
    if (!on) clockFor(null, 0);
    btn.setAttribute('aria-expanded', String(on));
    const listen = on ? 'addEventListener' : 'removeEventListener';
    document[listen]('pointerdown', outside, true);
    document[listen]('keydown', escape, true);
  }
  function dropButton() {
    if (!box) return;
    show(false);
    box.remove();
    box = btn = clock = null;
  }

  function iconButton(cls, icon) {
    const b = document.createElement('button'), i = document.createElement('i');
    b.type = 'button';
    b.className = cls;
    i.className = 'bi ' + icon;
    b.appendChild(i);
    return b;
  }

  function mountButton() {
    if (!yielded && foreign()) yieldTo();   // старый скрипт запустился позже нас с той же темой: наблюдатель этого не видел
    if (yielded) { setTimeout(adopt, 0); return; }
    if (!R.val('themeBtn') || document.querySelector('.tl-toggle')) return;
    const bar = document.querySelector('.kp-topbar .ms-auto');
    if (!bar) return;

    dropButton();   // сайт перерисовал шапку: прежняя кнопка осталась вне страницы
    box = document.createElement('div');
    box.className = 'tl-theme';
    btn = iconButton('kp-iconbtn tl-toggle', ICONS[mode]);
    btn.setAttribute('aria-expanded', 'false');
    btn.addEventListener('click', () => show(true));

    const menu = document.createElement('div');
    menu.className = 'tl-menu';
    menu.setAttribute('role', 'group');
    menu.setAttribute('aria-label', 'Тема сайта');
    for (const m of MODES) {
      const b = iconButton('kp-iconbtn', ICONS[m]);
      b.dataset.mode = m;
      b.setAttribute('aria-label', LABELS[m]);
      b.title = LABELS[m];
      b.addEventListener('click', () => { setMode(m); clockFor(m, 0); });
      // наведение и фокус только показывают часы, режим включает щелчок
      b.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') clockFor(m, 200); });
      b.addEventListener('focus', () => { if (b.matches(':focus-visible')) clockFor(m, 0); });
      menu.appendChild(b);
    }
    const panel = buildClock();
    panel.addEventListener('pointerenter', () => clearTimeout(clockT));
    menu.appendChild(panel);
    box.append(btn, menu);

    // касание тоже шлёт pointerleave, сразу после щелчка: такие уходы не считаем
    box.addEventListener('pointerenter', (e) => { if (e.pointerType !== 'touch') show(true); });
    box.addEventListener('pointerleave', (e) => { if (e.pointerType !== 'touch') leave(); });
    box.addEventListener('pointerdown', grab);
    box.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible') && !box.contains(e.relatedTarget)) show(true); });
    // relatedTarget пуст, когда фокус после щелчка просто снят: тогда закрывают уход курсора и щелчок мимо
    box.addEventListener('focusout', (e) => { if (e.relatedTarget && !box.contains(e.relatedTarget)) show(false); });

    let avatar = bar.querySelector('.dropdown');
    while (avatar && avatar.parentNode !== bar) avatar = avatar.parentNode;   // меню может лежать глубже
    bar.insertBefore(box, avatar || null);
    updateButton();
  }

  document.addEventListener('kp-softnav:load', mountButton);   // шапку softnav не трогает, это на случай, если сайт её перерисовал
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountButton);
  } else {
    mountButton();
  }
})();
