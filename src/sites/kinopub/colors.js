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
  --kp-bg: #090807 !important;         /* фон страницы, шапка, меню слева */
  --kp-surface: #12110e !important;    /* карточки, меню, окна */
  --kp-surface-2: #1b1916 !important;  /* кнопки, поля */
  --kp-surface-3: #282520 !important;  /* наведение */
  --kp-line: rgba(255, 238, 208, .085) !important;
  --kp-text: #e6e2da !important;
  --kp-text-2: #a8a297 !important;
  --kp-text-3: #8b857a !important;
  --kp-overlay: rgba(0, 0, 0, .72) !important;
  --kp-shadow: 0 12px 32px rgba(0, 0, 0, .6) !important;
}
/* ===== СВЕТЛАЯ ===== */
html[data-bs-theme="light"]:root {
  --kp-bg: #f5f3ef !important;
  --kp-surface: #ffffff !important;
  --kp-surface-2: #ebe8e2 !important;
  --kp-surface-3: #dfdbd3 !important;
  --kp-line: rgba(40, 30, 10, .13) !important;
  --kp-text: #16140f !important;
  --kp-text-2: #565046 !important;
  --kp-text-3: #6c665b !important;
  --kp-warn: #8f5a00 !important;
  --kp-danger: #c62828 !important;
  --kp-shadow: 0 10px 28px rgba(0, 0, 0, .13) !important;
}
/* жёлтый текст на белом не читался */
html[data-bs-theme="light"] .kp-topbar .text-warning { color: #8f5a00 !important; }

/* ===== ОБЩЕЕ: плашки на постерах без синевы ===== */
.kp-rating-pill, .kp-flag:not(.kp-flag-accent) {
  background-color: var(--rk-over) !important;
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