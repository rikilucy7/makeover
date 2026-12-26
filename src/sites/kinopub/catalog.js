//! каталог: «Скрыть просмотренное», «Просмотрено», «Посмотреть позже», «Неинтересно» и страница «Кладбище» (настройки watched, seen, later, bury)
//! Части: catalog-store.js (кладбище в хранилище), catalog-cards.js (какие карточки прятать, кнопки, счётчик),
//! catalog-refill.js (догрузка, когда на странице осталось мало), catalog-grave.js (страница кладбища и пункт меню),
//! catalog-seen.js («Просмотрено» и очередь запросов), catalog-later.js («Посмотреть позже»),
//! catalog-menu.js (кнопка «⋯» на постере и её меню).
//! Мир расширения. Прыжок из поиска живёт в мире страницы и узнаёт о кладбище по атрибуту data-riki-hide="grave" на карточке.
(function () {
  'use strict';

  const ID_RE = /*@addr kp.viewIdRe*/;
  const FILM_PAGE = /*@addr kp.viewStartIdRe*/;
  const CARD = 'a.kp-poster, .kp-item-row';
  const BOX = '.kp-grid, .kp-item-rows, .kp-strip-track';
  const PLAYER = '.up-root, .kp-player';
  const GRAVE_HASH = '#riki-graveyard';
  // свои списки пользователя: там ничего не прячем
  const OWN_LISTS = /^\/(history|favorites|watchlist|media\/new-serial-episodes)(\/|$)/;

  let watchedOn = R.val('watched'), buryOn = R.val('bury'), seenOn = R.val('seen');
  let hideWatched = GM_getValue('hideWatched', false) === true;

  const filmId = () => (location.pathname.match(FILM_PAGE) || [])[1] || null;
  // где что действует: кладбище в каталогах, поиске, подборках и похожих; «просмотренное» нигде на странице фильма
  const buryHere = () => buryOn && !OWN_LISTS.test(location.pathname);
  const watchedHere = () => watchedOn && !OWN_LISTS.test(location.pathname) && !filmId();

  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  function graveIcon() {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('class', 'kpr-gi');
    p.setAttribute('d', 'M6 21V10a6 6 0 0 1 12 0v11M4 21h16M12 8.5v7M9.5 11h5');
    s.appendChild(p);
    return s;
  }

  /*@include catalog-store.js*/

  /*@include catalog-cards.js*/

  /*@include catalog-seen.js*/

  /*@include catalog-film.js*/

  /*@include catalog-later.js*/

  /*@include catalog-menu.js*/

  /*@include catalog-refill.js*/

  /*@include catalog-grave.js*/

  // ---------- запуск ----------
  GM_addStyle(`
    [data-riki-hide] { display: none !important; }
    .kpr-gi { width: 1.1em; height: 1.1em; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    .kpr-out { opacity: 0 !important; transform: scale(.94); transition: opacity .25s ease, transform .25s ease !important; pointer-events: none; }
    /* постер: «⋯» в правом нижнем углу над оценками, меню над ней. Коробка узла лежит поверх постера и мышь не ловит */
    :is(a.kp-poster, .kp-item-row):has(> .kpr-act) { position: relative; }
    .kpr-act { position: absolute; z-index: 5; pointer-events: none; opacity: 0; transition: opacity .15s ease; text-align: left; }
    :is(.kp-poster, .kp-item-row):hover > .kpr-act, .kpr-act:focus-within, .kpr-act.kpr-open, .kpr-act.kpr-busy { opacity: 1; }
    /* сенсорный экран: «наведение» от касания ничего не показывает, только открытое меню */
    @media (hover: none) { :is(.kp-poster, .kp-item-row):hover > .kpr-act:not(.kpr-open, .kpr-busy) { opacity: 0; } }
    .kpr-dots, .kpr-act.kpr-solo .kpr-item { display: flex; align-items: center; justify-content: center; gap: 0; min-height: 0; width: 30px; height: 30px; padding: 0; border: 0; border-radius: 50%; background: rgba(8, 8, 10, .8); color: #eef1f5; font-size: 16px; cursor: pointer; pointer-events: auto; }
    .kpr-dots, .kpr-menu { position: absolute; right: 4px; bottom: 28px; }
    .kpr-dots > svg { stroke-width: 3; }
    .kpr-dots:hover, .kpr-open > .kpr-dots { background: rgba(8, 8, 10, .95); color: #fff; }
    .kpr-menu { display: flex; flex-direction: column; box-sizing: border-box; max-width: calc(100% - 8px); padding: 4px; border: 1px solid var(--kp-line); border-radius: var(--kp-radius-sm, 10px); background: var(--kp-surface, #17181d); color: var(--kp-text, #eee); box-shadow: 0 10px 28px rgba(0, 0, 0, .35); pointer-events: auto; opacity: 0; visibility: hidden; transform: translateY(6px); transition: opacity .15s ease, transform .15s ease, visibility 0s .15s; }
    .kpr-open > .kpr-menu { opacity: 1; visibility: visible; transform: none; transition: opacity .15s ease, transform .15s ease; }
    .kpr-menu::after { content: ""; position: absolute; top: 100%; right: -1px; left: -1px; height: 6px; }   /* мостик к «⋯»: щелчок в промежутке не открывает фильм */
    .kpr-item { display: flex; flex: none; align-items: center; gap: 8px; min-height: 32px; padding: 0 8px; border: 0; border-radius: 6px; background: transparent; color: inherit; font-family: inherit; font-size: .8125rem; font-weight: 600; line-height: 1.2; text-align: left; white-space: nowrap; cursor: pointer; }
    a.kpr-item { text-decoration: none; }
    .kpr-item:hover, .kpr-item:focus-visible { color: inherit; background: rgba(var(--kp-accent-rgb, 42, 192, 127), .18); }
    .kpr-item > svg { width: 16px; height: 16px; }
    .kpr-lbl { overflow: hidden; min-width: 0; text-overflow: ellipsis; }
    .kpr-item[aria-pressed="true"] > svg { color: var(--kp-accent, #2ac07f); }
    .kpr-later[aria-pressed="true"] > svg { fill: currentColor; }
    .kpr-narrow .kpr-item { justify-content: center; width: 32px; padding: 0; }
    .kpr-narrow .kpr-lbl, .kpr-solo .kpr-lbl { display: none; }
    .kpr-square > .kpr-menu { flex-flow: row wrap; width: 70px; max-width: none; padding: 2px; }
    .kpr-solo > .kpr-dots { display: none; }
    .kpr-act.kpr-solo > .kpr-menu { padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; opacity: 1; visibility: visible; transform: none; }
    .kpr-solo > .kpr-menu::after { content: none; }
    .kpr-act.kpr-solo .kpr-item[aria-pressed="true"] { background: var(--kp-accent, #2ac07f); color: var(--kp-on-accent, #fff); }
    .kpr-solo .kpr-item[aria-pressed="true"] > svg { color: inherit; }
    .kpr-wait { cursor: progress; }
    .kpr-wait > svg, .kpr-busy > .kpr-dots > svg { display: none; }
    .kpr-wait::before, .kpr-busy > .kpr-dots::after { content: ""; flex: none; box-sizing: border-box; width: 14px; height: 14px; border: 2px solid currentColor; border-top-color: transparent; border-radius: 50%; animation: kpr-wait .7s linear infinite; }
    @keyframes kpr-wait { to { transform: rotate(360deg); } }
    /* «в папке»: тихий значок в верхнем углу, рядом с уголком «просмотрено» */
    .kpr-lmark { position: absolute; z-index: 4; top: 4px; right: 4px; display: flex; align-items: center; justify-content: center; width: 18px; height: 18px; border-radius: 50%; background: rgba(8, 8, 10, .8); color: var(--kp-accent, #2ac07f); font-size: 11px; pointer-events: none; }
    .kpr-lmark > svg { fill: currentColor; }
    :is(a.kp-poster, .kp-item-row).is-watched .kpr-lmark { right: 26px; }
    /* кнопки у вкладок: той же высоты и вида, что сегментный переключатель сайта */
    .kpr-hide, .kpr-tomb { display: inline-flex; flex: none; align-items: center; justify-content: center; gap: 8px; box-sizing: border-box; height: 46px; margin: 0; padding: 0 14px; border: 1px solid var(--kp-line); border-radius: var(--kp-radius-sm, 10px); background: var(--kp-surface-2); color: var(--kp-text-2); font-size: .875rem; font-weight: 600; line-height: 1; white-space: nowrap; text-decoration: none; cursor: pointer; }
    .kpr-hide:hover, .kpr-tomb:hover { color: var(--kp-text); }
    .kpr-hide:focus-visible, .kpr-tomb:focus-visible { outline: 2px solid var(--kp-accent); outline-offset: 2px; }
    .kpr-hide[aria-pressed="true"] { border-color: var(--kp-accent); background: rgba(var(--kp-accent-rgb, 42, 192, 127), .14); color: var(--kp-accent); }
    .kpr-hide > .bi { font-size: 1.05rem; }
    .kpr-n { min-width: 1.7em; padding: 3px 5px; border-radius: 999px; background: var(--kp-accent); color: var(--kp-on-accent, #fff); font-size: .75rem; font-variant-numeric: tabular-nums; text-align: center; }
    .kpr-n:empty { display: none; }
    :is(.kpr-hide, .kpr-tomb)[hidden] { display: none; }
    .kpr-bar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: 0 0 12px; }
    .kpr-w { white-space: pre; }
    /* в шапке без вкладок: прижаты вправо и не делают шапку выше строки заголовка */
    .kp-page-head > .kpr-in-head { margin: -4px 0 -4px auto; }
    .kpr-in-head > :is(.kpr-hide, .kpr-tomb) { height: 38px; }   /* как кнопка фильтра */
    .kp-page-head > .kpr-host { margin-left: auto; justify-content: flex-end; }
    .kpr-host > .kp-segment { flex: none; max-width: 100%; }
    @media (max-width: 991.98px) { .kpr-hide, .kpr-tomb { height: 52px; } .kpr-in-head > :is(.kpr-hide, .kpr-tomb) { height: 44px; } }
    @media (max-width: 575.98px) {
      .kp-page-head > .kpr-host { margin-left: 0; justify-content: flex-start; }
      .kpr-host > .kpr-hide { order: 1; }
      .kpr-host > .kpr-tomb { order: 2; }
      .kp-page-head > .kpr-in-head { margin: 0; }
      .kpr-w { display: none; }
      .kpr-l { display: inline-block; }
      .kpr-l::first-letter { text-transform: uppercase; }
    }
    .kpr-empty { margin-bottom: 16px; }
    .kpr-more { display: flex; justify-content: center; margin-top: 24px; }
    .kpr-toasts { position: fixed; z-index: 2000; left: 50%; bottom: 72px; display: flex; flex-direction: column; gap: 8px; width: max-content; max-width: calc(100vw - 24px); transform: translateX(-50%); }
    .kpr-toast { display: flex; align-items: center; gap: 12px; padding: 8px 8px 8px 14px; border: 1px solid var(--kp-line); border-radius: var(--kp-radius-sm, 10px); background: var(--kp-surface, #17181d); color: var(--kp-text, #eee); box-shadow: 0 10px 28px rgba(0, 0, 0, .35); font-size: .875rem; }
    .kpr-toast button { flex: none; }
    .kpr-toast span { overflow: hidden; min-width: 0; max-width: 46ch; text-overflow: ellipsis; white-space: nowrap; }
    /* «Просмотрено» на странице фильма, под названием */
    .kpr-wseen { display: flex; align-items: center; gap: 8px; box-sizing: border-box; width: fit-content; max-width: 100%; min-height: 40px; margin: 10px 0; padding: 7px 16px; border: 2px solid var(--kp-accent, #2ac07f); border-radius: var(--kp-radius-sm, 10px); background: transparent; color: var(--kp-text, inherit); font-family: inherit; font-size: .9rem; font-weight: 600; line-height: 1.3; }
    .kp-stack > .kpr-wseen { width: 100%; margin: 0; justify-content: center; }
    html[data-kpr-watched] .up-root .up-head-tags::before { content: "✓ Просмотрено"; display: inline-flex; align-items: center; height: calc(20px * var(--up-ui, 1)); padding: 0 calc(6px * var(--up-ui, 1)); border-radius: calc(6px * var(--up-ui, 1)); background: #fff; color: #101013; font-size: calc(10px * var(--up-ui, 1)); font-weight: 700; line-height: 1; letter-spacing: .02em; text-transform: uppercase; white-space: nowrap; text-shadow: none; }
    button.kpr-wseen { cursor: pointer; }
    button.kpr-wseen:hover { background: rgba(var(--kp-accent-rgb, 42, 192, 127), .16); }
    button.kpr-wseen:focus-visible { outline: 2px solid var(--kp-accent, #2ac07f); outline-offset: 2px; }
    .kpr-wseen[aria-pressed="true"], button.kpr-wseen[aria-pressed="true"]:hover { background: var(--kp-accent, #2ac07f); color: var(--kp-on-accent, #fff); }
    .kpr-wseen[aria-busy="true"] { opacity: .7; cursor: progress; }
    span.kpr-wseen { background: rgba(var(--kp-accent-rgb, 42, 192, 127), .14); }
    .kpr-film, .kpr-lfilm, .kpr-llike { display: inline-flex; align-items: center; justify-content: center; gap: 8px; }
    .kp-stack > :is(.kpr-lfilm, .kpr-llike) { width: 100%; }
    .kpr-lfilm[aria-pressed="true"] > svg { fill: currentColor; color: var(--kp-accent, #2ac07f); }
    .kpr-lfilm[aria-busy="true"] { opacity: .7; cursor: progress; }
    .kpr-pick { position: fixed; z-index: 2001; top: 50%; left: 50%; display: flex; flex-direction: column; gap: 8px; box-sizing: border-box; width: min(320px, calc(100vw - 24px)); max-height: 80vh; padding: 12px; border: 1px solid var(--kp-line); border-radius: var(--kp-radius-sm, 10px); background: var(--kp-surface, #17181d); color: var(--kp-text, #eee); box-shadow: 0 10px 40px rgba(0, 0, 0, .5); font-size: .875rem; transform: translate(-50%, -50%); }
    .kpr-pick-list { display: flex; flex-direction: column; gap: 6px; overflow: auto; min-height: 0; }
    .kpr-pick-list > button { flex: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .kpr-pick button[aria-current="true"] { border-color: var(--kp-accent, #2ac07f); }
    .kpr-pick-no { align-self: flex-end; }
    .kpr-grave-item { display: flex; flex-direction: column; gap: 6px; min-width: 0; }
    .kpr-grave-item > .kp-poster { flex: 1 1 auto; }
    .kpr-grave-search { max-width: 320px; }
    .dropdown-item.kpr-grave-link { display: flex; align-items: center; }
    .dropdown-item.kpr-grave-link .kpr-gi { margin-right: .5rem; }
  `);

  loadDead();
  loadSeen();
  startCards();
  startGrave();
})();
