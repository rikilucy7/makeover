// ==UserScript==
// @name         Kinopub Light Theme
// @namespace    rikilucy7
// @version      1.0
// @description  Светлая тема для Kinopub: авто (как macOS) / светлая / тёмная — переключатель в шапке
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  const html = document.documentElement;
  const MODES = ['auto', 'light', 'dark'];
  const ICONS = { auto: 'bi-circle-half', light: 'bi-sun', dark: 'bi-moon-stars' };
  const LABELS = { auto: 'Тема: как в системе', light: 'Тема: светлая', dark: 'Тема: тёмная' };

  let mode = GM_getValue('mode', 'auto');
  if (!MODES.includes(mode)) mode = 'auto';
  const sysDark = window.matchMedia('(prefers-color-scheme: dark)');
  let btn = null;  // кнопка в шапке (появится после загрузки DOM)

  // ======================================================================
  // Светлая палитра: подменяем токены сайта (--kp-*), всё остальное
  // на сайте и в моих скриптах перекрашивается само
  // ======================================================================
  GM_addStyle(`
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

      --kp-accent: #1f9e67;
      --kp-accent-rgb: 31, 158, 103;
      --kp-accent-hover: #23b073;
      --kp-accent-active: #1a8758;
      --kp-on-accent: #ffffff;
      --kp-accent-2: #3b5fd9;
      --kp-accent-2-rgb: 59, 95, 217;
      --kp-accent-2-hover: #2c4cbd;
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
      --bs-link-color: var(--kp-accent-2);
      --bs-link-color-rgb: var(--kp-accent-2-rgb);
      --bs-link-hover-color: var(--kp-accent-2-hover);
      --bs-link-hover-color-rgb: 44, 76, 189;
      --bs-primary: var(--kp-accent);
      --bs-primary-rgb: var(--kp-accent-rgb);
      --bs-focus-ring-color: rgba(var(--kp-accent-rgb), .25);
    }

    /* --- места, где у сайта цвета вписаны напрямую (под тёмный фон) --- */
    html.tl-light .kp-poster,
    html.tl-light .kp-item-row {
      background: #fff; border-color: rgba(16, 24, 40, .07);
      box-shadow: 0 1px 2px rgba(16, 24, 40, .04);
    }
    html.tl-light .kp-poster:hover,
    html.tl-light .kp-poster:focus-visible {
      background: #fff; box-shadow: 0 10px 24px rgba(16, 24, 40, .10);
    }
    html.tl-light .kp-poster-img,
    html.tl-light .kp-cover,
    html.tl-light .kp-profile-avatar { box-shadow: 0 4px 14px rgba(16, 24, 40, .12); }

    /* плашки поверх постеров и кадров остаются тёмными — текст на них светлый */
    html.tl-light .kp-flag:not(.kp-flag-accent):not(.kp-flag-winner),
    html.tl-light .kp-rating-pill,
    html.tl-light .kp-episode:not(.is-active) .kp-episode-num,
    html.tl-light .kp-media-dur { color: #eef1f5; }
    html.tl-light .kp-item-row-rating .kp-rating-link { color: #eef1f5; }

    html.tl-light .kp-cell .form-control { background: rgba(16, 24, 40, .035); }
    html.tl-light .kp-episode:hover { border-color: rgba(16, 24, 40, .16); }
    html.tl-light .kp-segment .nav-link.active { box-shadow: 0 1px 4px rgba(16, 24, 40, .12); }
    html.tl-light .kp-typeahead { box-shadow: 0 12px 32px rgba(16, 24, 40, .12); }
    html.tl-light .kp-selection-tools .kp-iconbtn { box-shadow: 0 2px 8px rgba(16, 24, 40, .2); color: #eef1f5; }
    html.tl-light .table {
      --bs-table-striped-bg: rgba(16, 24, 40, .025);
      --bs-table-hover-bg: rgba(16, 24, 40, .045);
    }
    html.tl-light .tooltip { --bs-tooltip-bg: #1c2230; --bs-tooltip-color: #fff; }
    html.tl-light .kp-topbar { border-bottom-color: rgba(16, 24, 40, .07); }

    /* --- плавный переход при переключении (только в момент клика) --- */
    html.tl-anim, html.tl-anim *, html.tl-anim *::before, html.tl-anim *::after {
      transition: background-color .35s ease, border-color .35s ease, color .35s ease, box-shadow .35s ease !important;
    }

    /* --- кнопка в шапке --- */
    .tl-toggle { position: relative; }
    .tl-toggle .bi { transition: transform .35s cubic-bezier(.2, .9, .3, 1.3); }
    .tl-toggle.tl-spin .bi { transform: rotate(-90deg) scale(.6); }
  `);

  // ======================================================================
  // Применение темы
  // ======================================================================
  const isLight = () => mode === 'light' || (mode === 'auto' && !sysDark.matches);

  function apply(animate) {
    if (animate) {
      html.classList.add('tl-anim');
      setTimeout(() => html.classList.remove('tl-anim'), 400);
    }
    const light = isLight();
    html.classList.toggle('tl-light', light);
    html.setAttribute('data-bs-theme', light ? 'light' : 'dark');
    updateButton();
  }

  apply(false);  // сразу, до отрисовки — без вспышки тёмной темы

  // если сайт сам вернёт data-bs-theme="dark" — возвращаем как надо
  new MutationObserver(() => {
    const want = isLight() ? 'light' : 'dark';
    if (html.getAttribute('data-bs-theme') !== want) html.setAttribute('data-bs-theme', want);
  }).observe(html, { attributes: true, attributeFilter: ['data-bs-theme'] });

  // в «авто» следим за macOS: мак переключился — сайт тоже
  sysDark.addEventListener('change', () => { if (mode === 'auto') apply(true); });

  function setMode(m) {
    mode = m;
    GM_setValue('mode', mode);
    apply(true);
  }

  // ======================================================================
  // Кнопка в шапке: авто → светлая → тёмная → авто
  // ======================================================================
  function updateButton() {
    if (!btn) return;
    const i = btn.querySelector('i');
    i.className = 'bi ' + ICONS[mode];
    btn.setAttribute('aria-label', LABELS[mode]);
  }

  function mountButton() {
    if (document.querySelector('.tl-toggle')) return;
    const bar = document.querySelector('.kp-topbar .ms-auto');
    if (!bar) return;

    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kp-iconbtn tl-toggle';
    const i = document.createElement('i');
    btn.appendChild(i);

    btn.addEventListener('click', () => {
      btn.classList.add('tl-spin');
      setTimeout(() => {
        setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]);
        btn.classList.remove('tl-spin');
      }, 150);
    });

    const avatar = bar.querySelector('.dropdown');
    bar.insertBefore(btn, avatar || null);
    updateButton();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountButton);
  } else {
    mountButton();
  }

  // ======================================================================
  // Меню Tampermonkey — на всякий случай
  // ======================================================================
  GM_registerMenuCommand('🌗 Тема: как в системе', () => setMode('auto'));
  GM_registerMenuCommand('☀️ Тема: светлая', () => setMode('light'));
  GM_registerMenuCommand('🌙 Тема: тёмная', () => setMode('dark'));
})();