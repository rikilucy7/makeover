// ==UserScript==
// @name         Kinopub: нормальные цвета (тёмная и светлая)
// @namespace    rikilucy7.kinopub.colors
// @version      1.2
// @description  Строгая почти чёрная тёмная тема и более контрастная светлая; скрыта кнопка «Верни обратно» (старый интерфейс); бейдж «N дн.» показывается только при N ≤ 30
// @match        *://kino.watch/*
// @match        *://*.kino.watch/*
// @match        *://kino.pub/*
// @match        *://*.kino.pub/*
// @grant        GM_addStyle
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  GM_addStyle(`
/* ===== ТЁМНАЯ ===== */
html[data-bs-theme="dark"]:root {
  --kp-bg: #08080a !important;         /* фон страницы */
  --kp-surface: #0e0e11 !important;    /* шапка, меню слева, панели */
  --kp-surface-2: #17171b !important;  /* кнопки, выпадашки */
  --kp-surface-3: #232328 !important;  /* наведение */
  --kp-line: rgba(255, 255, 255, .075) !important;
  --kp-text: #dcdde1 !important;
  --kp-text-2: #9d9ea7 !important;
  --kp-text-3: #81828c !important;
  --kp-overlay: rgba(0, 0, 0, .72) !important;
  --kp-shadow: 0 12px 32px rgba(0, 0, 0, .6) !important;
}
html[data-bs-theme="dark"] .kp-poster:hover,
html[data-bs-theme="dark"] .kp-poster:focus-visible {
  background-color: rgba(255, 255, 255, .06) !important;
}

/* ===== СВЕТЛАЯ ===== */
html[data-bs-theme="light"]:root {
  --kp-bg: #f0f0f3 !important;
  --kp-surface: #ffffff !important;
  --kp-surface-2: #f6f6f8 !important;
  --kp-surface-3: #e2e2e7 !important;
  --kp-line: rgba(0, 0, 0, .1) !important;
  --kp-text: #101013 !important;
  --kp-text-2: #4e4f58 !important;
  --kp-text-3: #666771 !important;
  --kp-accent: #0c8350 !important;
  --kp-accent-rgb: 12, 131, 80 !important;
  --kp-accent-hover: #0a7346 !important;
  --kp-accent-active: #08613b !important;
  --kp-on-accent: #ffffff !important;
  --kp-warn: #8f5a00 !important;
  --kp-danger: #c62828 !important;
  --kp-shadow: 0 10px 28px rgba(0, 0, 0, .13) !important;
}
html[data-bs-theme="light"] .kp-poster {
  border-color: rgba(0, 0, 0, .09) !important;
  box-shadow: 0 1px 3px rgba(0, 0, 0, .06) !important;
}
html[data-bs-theme="light"] .kp-poster:hover,
html[data-bs-theme="light"] .kp-poster:focus-visible {
  box-shadow: 0 8px 22px rgba(0, 0, 0, .12) !important;
}
/* жёлтый текст на белом не читался */
html[data-bs-theme="light"] .kp-topbar .text-warning { color: #8f5a00 !important; }

/* ===== ОБЩЕЕ: рамка карточки под курсором цветом сайта (у победителя она золотая) ===== */
html .kp-poster:not(.is-winner):is(:hover, :focus-visible) { border-color: rgba(var(--kp-accent-rgb), .8) !important; }

/* ===== ОБЩЕЕ: плашки на постерах без синевы ===== */
.kp-rating-pill, .kp-flag:not(.kp-flag-accent) {
  background-color: rgba(8, 8, 10, .8) !important;
}

/* ===== Кнопка «Верни обратно» (переключение на старый интерфейс) ===== */
a[href$="ui=1"], a[href*="ui=1&"], a[href$="ui=1#"],
a[aria-label*="старый интерфейс" i], a[aria-label*="старый дизайн" i],
a[title*="на старый" i]:has(.bi-toggle-on),
a.kp-old-ui-hidden, button.kp-old-ui-hidden, a.kp-days-hidden { display: none !important; }
`);

  // запасной путь: по тексту, в том числе для элементов, добавленных позже (меню, настройки)
  var RE = /верни\s+обратно|стар(ый|ую|ая|ого|ой)\s+(дизайн|верси|интерфейс)|на\s+старый/i;
  function sweep(root) {
    var list = (root.querySelectorAll ? root.querySelectorAll('a, button') : []);
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.classList.contains('kp-old-ui-hidden')) continue;
      var txt = (e.textContent || '').trim();
      var hay = txt.length <= 60 ? txt : '';
      if (RE.test(hay + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('title') || ''))) {
        e.classList.add('kp-old-ui-hidden');
      }
    }
  }
  // бейдж «N дн.» подписки (ссылка на /donate): виден, только если осталось ≤ 30 дней
  function sweepDays(root) {
    var pills = root.querySelectorAll('a[href$="/donate"] .kp-pill');
    for (var i = 0; i < pills.length; i++) {
      var a = pills[i].closest('a');
      var m = /(\d+)\s*дн/i.exec(pills[i].textContent || '');
      if (!a || !m) continue; // не разобрали: оставляем как есть
      a.classList.toggle('kp-days-hidden', parseInt(m[1], 10) > 30);
    }
  }
  function sweepAll() { sweep(document); sweepDays(document); }
  var pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    setTimeout(function () { pending = false; sweepAll(); }, 150);
  }
  // плеер меняет свою разметку несколько раз в секунду весь фильм: такие изменения нам не нужны
  function inPlayer(r) {
    var el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
    return !!(el && el.closest('.up-root, .kp-player'));
  }
  new MutationObserver(function (records) {
    if (!pending && !records.every(inPlayer)) schedule();
  }).observe(document, { childList: true, characterData: true, subtree: true });
  document.addEventListener('DOMContentLoaded', sweepAll);
})();