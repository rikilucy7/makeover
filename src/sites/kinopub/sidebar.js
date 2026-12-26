// ==UserScript==
// @name         Kinopub Sidebar
// @namespace    rikilucy7
// @version      1.5
// @description  Левое меню: узкая полоска с иконками, раскрывается при наведении. Кнопка «держать открытым» (как в VS Code), Cmd/Ctrl+B. Закладки — 3 в ряд. В свёрнутом виде полоска полупрозрачная и лежит поверх страницы (пункт меню VM переключает).
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  const RAIL = 56;          // px — ширина свёрнутого меню (только иконки)
  const OPEN = 208;         // px — ширина раскрытого (у сайта было 248)
  const HOVER_DELAY = 80;   // мс — задержка перед раскрытием при наведении
  const LEAVE_DELAY = 200;  // мс — задержка перед сворачиванием (курсор чуть соскочил — не закрывается)
  const ANIM = 220;         // мс — длительность раскрытия/сворачивания
  const ROW_MIN = 420;      // px — минимальная ширина карточки в закладках/поиске (влезает 3 в ряд)
  const RAIL_ALPHA = 62;    // % — непрозрачность свёрнутой полоски в режиме «поверх контента»
  const GUTTER = 12;        // px — зазор между полоской и текстом страницы (текст не уходит под полоску)

  const html = document.documentElement;
  let animTimer = null;
  const setPinned = (v) => {
    GM_setValue('pinned', v);
    if (typeof R !== 'undefined' && R.changed) R.changed();
    // анимация сдвига страницы — только при переключении кнопкой, не при загрузке
    html.classList.add('ks-anim');
    clearTimeout(animTimer);
    animTimer = setTimeout(() => html.classList.remove('ks-anim'), ANIM + 100);
    html.classList.toggle('ks-pinned', v);
    updateBtn();
  };

  // режим «полупрозрачная полоска поверх контента» (по умолчанию вкл), ключ GM `overlay`
  const setOverlay = (v) => {
    GM_setValue('overlay', v);
    if (typeof R !== 'undefined' && R.changed) R.changed();
    html.classList.add('ks-anim');
    clearTimeout(animTimer);
    animTimer = setTimeout(() => html.classList.remove('ks-anim'), ANIM + 100);
    html.classList.toggle('ks-ov', v);
    regOverlayCmd();
  };

  html.classList.add('ks-on');
  html.classList.toggle('ks-pinned', GM_getValue('pinned', false));
  html.classList.toggle('ks-ov', GM_getValue('overlay', true) !== false);

  GM_addStyle(`
    @media (min-width: 992px) {
      html.ks-on { --kp-sidebar-w: ${RAIL}px; }
      html.ks-on.ks-pinned { --kp-sidebar-w: ${OPEN}px; }

      /* --- шапка: логотип по ширине полоски --- */
      /* ссылка логотипа 44px (--kp-tap), значок 28px: ссылка по центру полоски, значок прижат к левому краю своего поля,
         поэтому стоит на месте и в узком, и в закреплённом меню */
      html.ks-on .kp-topbar .kp-brand { justify-content: flex-start; margin-left: ${(RAIL - 44) / 2}px; padding-left: ${(44 - 28) / 2}px; }
      html.ks-on:not(.ks-pinned) .kp-topbar .kp-brand span { display: none; }
      html.ks-anim .kp-topbar > .container-fluid { transition: grid-template-columns ${ANIM}ms ease; }
      html.ks-anim .kp-main { transition: margin-left ${ANIM}ms ease; }

      /* --- само меню --- */
      /* фон и граница — на самом меню, а внутренности всегда полной ширины и просто обрезаются:
         так сворачивание плавное, а не «щёлк» */
      html.ks-on .kp-sidebar {
        width: var(--kp-sidebar-w);
        overflow-x: hidden; overflow-y: auto;
        background: var(--kp-surface) !important;
        border-right: 1px solid var(--kp-line);
        transition: width ${ANIM}ms cubic-bezier(.4, 0, .2, 1) ${LEAVE_DELAY}ms,
                    box-shadow ${ANIM}ms ease ${LEAVE_DELAY}ms;
      }
      html.ks-on:not(.ks-pinned) .kp-sidebar:hover {
        width: ${OPEN}px;
        transition-delay: ${HOVER_DELAY}ms;
        box-shadow: 8px 0 24px rgba(0, 0, 0, .28);
      }
      html.ks-on.ks-pinned .kp-sidebar { transition: none; }
      html.ks-on.ks-anim .kp-sidebar { transition: width ${ANIM}ms ease; }
      html.ks-on .kp-nav { background: transparent; }

      /* пока страница грузится — никаких анимаций (иначе меню раскрывается и схлопывается при загрузке) */
      html.ks-on:not(.ks-ready) .kp-sidebar,
      html.ks-on:not(.ks-ready) .kp-sidebar *,
      html.ks-on:not(.ks-ready) .kp-sidebar *::after { transition: none !important; }

      /* пункты сужаются вместе с меню: подсветка текущего раздела — аккуратная плашка, а не обрезок;
         иконки стоят на месте, текст просто проявляется */
      html.ks-on .kp-nav-link { overflow: hidden; padding-left: ${(RAIL - 16 - 20) / 2}px; padding-right: ${(RAIL - 16 - 20) / 2}px; }
      html.ks-on .kp-nav-link span { flex: 1 1 auto; text-overflow: clip; }
      html.ks-on .kp-nav-link .kp-badge { flex: none; }
      html.ks-on .kp-nav-link span,
      html.ks-on .kp-nav-link .kp-badge { transition: opacity ${ANIM}ms ease ${LEAVE_DELAY}ms; }
      html.ks-on .kp-nav-title { transition: color ${ANIM}ms ease ${LEAVE_DELAY}ms; }
      html.ks-on .kp-sidebar:hover .kp-nav-link span,
      html.ks-on .kp-sidebar:hover .kp-nav-link .kp-badge,
      html.ks-on .kp-sidebar:hover .kp-nav-title,
      html.ks-on .kp-sidebar:hover .kp-nav-title::after,
      html.ks-on .kp-sidebar:hover .kp-nav-link::after { transition-delay: ${HOVER_DELAY}ms; }
      html.ks-on .kp-nav-title { position: relative; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

      html.ks-on:not(.ks-pinned) .kp-sidebar:not(:hover) .kp-nav-link span,
      html.ks-on:not(.ks-pinned) .kp-sidebar:not(:hover) .kp-nav-link .kp-badge { opacity: 0; }
      html.ks-on:not(.ks-pinned) .kp-sidebar:not(:hover) .kp-nav-title { color: transparent; }   /* не opacity: она прятала и черту ::after */

      /* в свёрнутом виде вместо заголовков разделов — тонкая черта */
      html.ks-on .kp-nav-title::after {
        content: ""; position: absolute; left: 12px; right: 12px; bottom: 8px;
        border-top: 1px solid var(--kp-line); opacity: 0; transition: opacity ${ANIM}ms ease ${LEAVE_DELAY}ms;
      }
      html.ks-on:not(.ks-pinned) .kp-sidebar:not(:hover) .kp-nav-title::after { opacity: 1; }
      html.ks-on .kp-nav > .kp-nav-title:first-child::after { display: none; }

      /* у «Я смотрю» в свёрнутом — точка вместо числа */
      html.ks-on .kp-nav-link { position: relative; }
      html.ks-on .kp-nav-link:has(.kp-badge)::after {
        content: ""; position: absolute; top: 7px; left: ${(RAIL - 16 - 20) / 2 + 17}px;
        width: 7px; height: 7px; border-radius: 50%; background: var(--kp-accent);
        opacity: 0; transition: opacity ${ANIM}ms ease ${LEAVE_DELAY}ms;
      }
      html.ks-on:not(.ks-pinned) .kp-sidebar:not(:hover) .kp-nav-link:has(.kp-badge)::after { opacity: 1; }

      /* --- кнопка «держать открытым» внизу меню — обычный пункт меню под чертой --- */
      .ks-pin-wrap {
        position: sticky; bottom: 0; z-index: 1;
        margin: auto calc(-1 * var(--kp-space-2)) calc(-1 * var(--kp-space-2));
        padding: var(--kp-space-2);
        border-top: 1px solid var(--kp-line);
        background: var(--kp-surface);
      }
      .ks-pin { width: 100%; border: 0; background: none; font: inherit; font-size: .9375rem; text-align: left; }

      /* --- «поверх контента»: свёрнутая полоска полупрозрачная и не занимает место (закреплённое меню — как раньше) ---
         цвета берутся из токенов сайта (--kp-surface), поэтому светлая и тёмная темы (kinopub-colors, kinopub-light-theme)
         работают сами */
      @supports (background: color-mix(in srgb, red 50%, transparent)) {
        html.ks-on.ks-ov:not(.ks-pinned) .kp-sidebar {
          background: color-mix(in srgb, var(--kp-surface) ${RAIL_ALPHA}%, transparent) !important;
          -webkit-backdrop-filter: blur(14px) saturate(1.35); backdrop-filter: blur(14px) saturate(1.35);
          transition: width ${ANIM}ms cubic-bezier(.4, 0, .2, 1) ${LEAVE_DELAY}ms,
                      box-shadow ${ANIM}ms ease ${LEAVE_DELAY}ms,
                      background-color 170ms ease ${LEAVE_DELAY}ms;
        }
        /* наведение: сразу непрозрачная (без задержки), меню выдвигается как обычно */
        html.ks-on.ks-ov:not(.ks-pinned) .kp-sidebar:hover {
          background: var(--kp-surface) !important;
          transition: width ${ANIM}ms cubic-bezier(.4, 0, .2, 1) ${HOVER_DELAY}ms,
                      box-shadow ${ANIM}ms ease ${HOVER_DELAY}ms,
                      background-color 150ms ease 0ms;
        }
        html.ks-on.ks-ov.ks-anim:not(.ks-pinned) .kp-sidebar {
          transition: width ${ANIM}ms ease, background-color 170ms ease;
        }
        /* непрозрачный фон того же оттенка, что полоска: иначе пункты меню просвечивают сквозь кнопку */
        html.ks-on.ks-ov:not(.ks-pinned) .kp-sidebar:not(:hover) .ks-pin-wrap { background: color-mix(in srgb, var(--kp-surface) ${RAIL_ALPHA}%, var(--kp-bg)); }
        html.ks-on.ks-ov .kp-nav-link .bi { transition: opacity 170ms ease; }
        html.ks-on.ks-ov:not(.ks-pinned) .kp-sidebar:not(:hover) .kp-nav-link .bi { opacity: .7; }
        html.ks-on.ks-ov:not(.ks-pinned) .kp-sidebar:not(:hover) .kp-nav-link.active .bi { opacity: .85; }

        /* страница начинается от левого края окна: полоска лежит поверх, место под неё не резервируется. Левый отступ
           контента — только ${GUTTER}px от полоски, чтобы под ней не оказались заголовки, кнопки и подписи постеров
           первого столбца (проверено на стенде: если пустить сетку постеров под полоску, подписи первого столбца режутся) */
        html.ks-on.ks-ov:not(.ks-pinned) .kp-main { margin-left: 0; padding-left: ${RAIL + GUTTER}px; }
        /* поиск в шапке встаёт ровно над текстом страницы */
        html.ks-on.ks-ov:not(.ks-pinned) .kp-topbar .kp-search { margin-left: calc(${GUTTER}px - var(--kp-space-2)); }
        html.ks-anim .kp-main { transition: margin-left ${ANIM}ms ease, padding-left ${ANIM}ms ease; }
      }

      /* --- закладки и поиск: сколько влезет, а не жёстко 2 --- */
      html.ks-on .kp-item-rows { grid-template-columns: repeat(auto-fill, minmax(${ROW_MIN}px, 1fr)); }
    }
    @media (max-width: 991.98px) { .ks-pin-wrap { display: none !important; } }
  `);

  // ======================================================================
  // Кнопка внизу меню
  // ======================================================================
  let btn = null;

  function updateBtn() {
    if (!btn) return;
    const pinned = html.classList.contains('ks-pinned');
    btn.querySelector('i').className = 'bi ' + (pinned ? 'bi-layout-sidebar-inset' : 'bi-layout-sidebar');
    btn.querySelector('span').textContent = pinned ? 'Сворачивать' : 'Держать открытым';
    btn.title = (pinned ? 'Сворачивать меню' : 'Держать меню открытым') + ' (⌘B / Ctrl+B)';
  }

  function mount() {
    const nav = document.querySelector('.kp-sidebar .kp-nav');
    if (!nav || nav.querySelector('.ks-pin')) return;
    const wrap = document.createElement('div');
    wrap.className = 'ks-pin-wrap';
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kp-nav-link ks-pin';
    btn.append(document.createElement('i'), document.createElement('span'));
    btn.addEventListener('click', () => setPinned(!html.classList.contains('ks-pinned')));
    wrap.appendChild(btn);
    nav.appendChild(wrap);
    updateBtn();
    // анимации включаем, только когда всё уже встало на место
    requestAnimationFrame(() => requestAnimationFrame(() => html.classList.add('ks-ready')));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();

  // ======================================================================
  // Cmd/Ctrl+B — как в VS Code
  // ======================================================================
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyB' || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
    const t = e.target;
    if (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    e.preventDefault();
    setPinned(!html.classList.contains('ks-pinned'));
  });

  GM_registerMenuCommand('📌 Меню: держать открытым / сворачивать', () =>
    setPinned(!html.classList.contains('ks-pinned')));

  let ovCmd = null;
  function regOverlayCmd() {
    const on = html.classList.contains('ks-ov');
    if (ovCmd != null && typeof GM_unregisterMenuCommand === 'function') { try { GM_unregisterMenuCommand(ovCmd); } catch (e) { /* ignore */ } }
    ovCmd = GM_registerMenuCommand(
      'Сайдбар: ' + (on ? 'полупрозрачный поверх контента ✓ (переключить на «как раньше»)' : 'как раньше ✓ (переключить на «полупрозрачный поверх контента»)'),
      () => setOverlay(!html.classList.contains('ks-ov')));
  }
  regOverlayCmd();
})();