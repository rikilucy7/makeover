//! единый вид мелочей сайта: плашки, вкладки, меню, фокус, лента серий, ряды; почти только CSS, цвета и скругления через токены --kp-*
// Стили вставляются раньше CSS сайта, поэтому у каждого правила в начале html: иначе при равном весе победит сайт.
(function () {
  'use strict';
  /*@include ../../shared/tip.js*/
  rikiTips(document);
  // подсказка на странице одна, наша: Bootstrap свою не показывает. Кроме «скопировано» — это ответ на щелчок, а не подпись
  document.addEventListener('show.bs.tooltip', (e) => { if (!e.target.hasAttribute('data-kp-copied')) e.preventDefault(); });
  GM_addStyle(`
    /* --- плашки под названием: спокойный тон без рамок; важное (4K, HDR, AC3) темнее и жирнее, а не цветом --- */
    html .kp-chips { gap: var(--rk-s-6); }
    html .kp-chip {
      height: 26px; padding: 0 10px; border: 0; border-radius: var(--kp-radius-xs);
      background: color-mix(in srgb, var(--kp-text) 8%, transparent);
      color: var(--kp-text-2); font-size: var(--rk-fs-sm); font-weight: var(--rk-fw-medium); line-height: 1; font-variant-numeric: tabular-nums;
    }
    html .kp-chip.kp-chip-accent { color: var(--kp-text); font-weight: var(--rk-fw-bold); }
    html a.kp-chip:hover { background: color-mix(in srgb, var(--kp-text) 14%, transparent); color: var(--kp-text); }

    /* --- фокус с клавиатуры: одна рамка цвета сайта вместо синей браузерной --- */
    /* блоки названы поимённо, чтобы правило не касалось плеера: он меняет разметку всё время, пока идёт фильм */
    html :is(.kp-topbar, .kp-sidebar, .kp-tabbar, .kp-page-head, .kp-seasons, .kp-tabs, .kp-dl, .kp-strip, .kp-grid, .kp-episode-grid, .kp-item-rows, .kp-section-title, .kp-cats-side) :is(a, button):focus-visible:not(.btn) { outline: 2px solid var(--kp-accent); outline-offset: 2px; }
    html .kp-sidebar .kp-nav-link:focus-visible, html .dropdown-item:focus-visible, html .nav-tabs .nav-link:focus-visible, html .kp-cats-side .nav-link:focus-visible { outline-offset: -2px; }

    /* --- вкладки: подчёркивание вместо «папок» --- */
    html .nav-tabs { gap: var(--rk-s-24); border-bottom: 1px solid var(--kp-line); }
    html .nav-tabs .nav-link { margin: 0 0 -1px; padding: 10px 0; border: 0; border-radius: 0; background: none; color: var(--kp-text-2); font-weight: var(--rk-fw-normal); }
    html .nav-tabs .nav-link:hover { color: var(--kp-text); }
    html .nav-tabs .nav-link.active { background: none; color: var(--kp-text); box-shadow: inset 0 -2px 0 var(--kp-accent); }

    /* --- страница фильма: линия и заголовок как в остальных разделах, «Добавить» без яркой рамки --- */
    html .kp-main hr:not(.dropdown-divider) { border-top: 1px solid var(--kp-line); opacity: 1; }
    /* без :has() по странице с плеером: с ним браузер пересчитывал лишние стили при каждом изменении внутри плеера */
    html .kp-main hr + .lead { font-size: var(--rk-fs-xl); font-weight: var(--rk-fw-head); line-height: 1.2; }
    html .kp-dl .btn-outline-primary { --bs-btn-border-color: transparent; --bs-btn-bg: rgba(var(--kp-accent-rgb), .1); --bs-btn-hover-border-color: transparent; --bs-btn-border-radius: var(--kp-radius-xs); }

    /* --- выпадающие меню: пункт внутри скруглённой панели сам скруглён --- */
    html .dropdown-menu { --bs-dropdown-padding-x: 6px; --bs-dropdown-padding-y: 6px; --bs-dropdown-item-padding-x: 10px; --bs-dropdown-divider-margin-y: 6px; --bs-dropdown-link-active-bg: rgba(var(--kp-accent-rgb), .12); --bs-dropdown-link-active-color: var(--kp-text); }
    html .dropdown-item { border-radius: var(--kp-radius-sm); }
    html .dropdown-item.active { font-weight: var(--rk-fw-medium); }

    /* --- сообщение сайта: в палитре сайта, а не голубое из Bootstrap --- */
    html .alert-info { --bs-alert-bg: rgba(var(--kp-accent-rgb), .1); --bs-alert-border-color: transparent; --bs-alert-color: var(--kp-text); --bs-alert-link-color: var(--kp-accent); }

    /* --- одна высота и одно скругление у соседей в шапке страницы и у страниц --- */
    html .kp-segment { border-radius: var(--kp-radius-sm); --bs-nav-pills-border-radius: var(--rk-r-xs); --bs-nav-pills-link-active-bg: var(--kpr-on-bg); --bs-nav-pills-link-active-color: var(--kpr-on-fg); }
    html .kp-filter-toggle { --bs-btn-border-radius: var(--kp-radius-sm); }
    html .pagination { --bs-pagination-border-radius: var(--kp-radius-sm); }

    /* --- лента серий: рамка текущей не срезается, погашенная стрелка не висит поверх первой карточки --- */
    html .kp-strip:not(.kp-strip--posters) > .kp-strip-track { padding-block: 3px; margin-block: -3px; }
    html .kp-strip-arrow[disabled] { opacity: 0; }   /* элемент остаётся: иначе двойной клик по стрелке попадёт в карточку под ней */
    html .kp-episode .kp-watched { color: #fff; }   /* зелёная галочка на тёмном круге в светлой теме не читалась */
    html .kp-strip-track > .kp-episode .kp-watched { display: none; }   /* в ленте сезона то же говорит уголок */

    /* --- название под постером: одна строка, карточки в ряду одной высоты; целиком — в подсказке при наведении на него --- */
    html .kp-poster .kp-poster-title { display: block; white-space: nowrap; text-overflow: ellipsis; }

    /* --- поиск и папки закладок: длинное название в две строки, переключатель и корзина на его линии --- */
    html .kp-item-row.tr-row .kp-item-row-title { flex-wrap: wrap; align-items: center; gap: var(--rk-s-4) var(--kp-space-2); }
    html .kp-item-row.tr-row .kp-item-row-name { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; white-space: normal; }
    html .kp-item-row.tr-row :is(.kp-item-row-check, .kp-item-row-actions) { margin: -12px -8px 0 calc(-1 * var(--kp-space-2)); }

    /* --- поиск в шапке: в покое незаметный и узкий, при фокусе растёт вправо --- */
    html .kp-topbar .kp-search :is(.form-control, .kp-search-btn) { border-radius: var(--kp-radius-sm); }
    /* только сетка шапки (от 992px): там правые кнопки стоят в своей колонке и не сдвигаются; уже поле и так делит строку с кнопками */
    @media (min-width: 992px) {
      /* поле сдвинуто влево на отступ значка внутри кнопки: сама лупа стоит на одной линии с названием и не двигается,
         а фон при наведении и фокусе проявляется вокруг неё */
      html .kp-topbar .kp-search { left: calc((1.05rem - var(--kp-tap)) / 2); max-width: 210px; transition: max-width var(--rk-t-fast) ease; }
      /* правый отступ меньше: иначе подсказка «Название или имя...» обрезается в 210px */
      html .kp-topbar .kp-search .form-control { padding-right: var(--kp-space-2); background-color: transparent; transition: background-color var(--rk-t-fast) ease; }
      html .kp-topbar .kp-search .form-control::placeholder, html .kp-topbar .kp-search .kp-search-btn { color: var(--kp-text-3); }
      html .kp-topbar .kp-search:hover .form-control { background-color: color-mix(in srgb, var(--kp-text) 5%, transparent); }
      /* развёрнуто и в обычном виде, пока фокус где-то в форме (поле, лупа, очистка, подсказка) или в поле остался текст;
         без текста подсказки не открываются */
      html .kp-topbar .kp-search:is(:focus-within, :has(.form-control:not(:placeholder-shown))) { max-width: 560px; }
      html .kp-topbar .kp-search:is(:focus-within, :has(.form-control:not(:placeholder-shown))) .form-control { background-color: var(--kp-bg); }
      html .kp-topbar .kp-search:is(:focus-within, :has(.form-control:not(:placeholder-shown))) .form-control::placeholder,
      html .kp-topbar .kp-search:is(:focus-within, :has(.form-control:not(:placeholder-shown))) .kp-search-btn { color: var(--kp-text-2); }
    }
    @media (prefers-reduced-motion: reduce) { html .kp-topbar .kp-search, html .kp-topbar .kp-search .form-control { transition: none; } }

    /* --- корзина в рядах списков и крестик на карточке серии: тихая круглая кнопка, красная только под курсором; на сенсорном 44px --- */
    /* color с !important: у кнопки сайта класс text-body-secondary, он сам с !important */
    html :is(.kp-item-row-actions .kp-iconbtn, .kp-iconbtn:is(.kp-episode-action, [data-kp-history-delete], [data-kp-fav-del], [data-kp-sel-del], [data-kp-notification-delete], [data-kp-wish-delete])) {
      border-radius: 50%; font-size: var(--rk-fs-lg); color: var(--kp-text-3) !important; transition: opacity var(--rk-t-fast) ease, color var(--rk-t-fast) ease, background-color var(--rk-t-fast) ease;
    }
    html :is(.kp-item-row-actions .kp-iconbtn, .kp-iconbtn:is(.kp-episode-action, [data-kp-history-delete], [data-kp-fav-del], [data-kp-sel-del], [data-kp-notification-delete], [data-kp-wish-delete])):is(:hover, :focus-visible) {
      color: var(--kp-danger) !important; background: color-mix(in srgb, var(--kp-danger) 14%, transparent);
    }
    html .kp-item-row .kp-item-row-actions { margin: -12px -8px 0 calc(-1 * var(--kp-space-2)); }
    @media (hover: hover) and (pointer: fine) {
      html :is(.kp-item-row-actions .kp-iconbtn, .kp-iconbtn:is(.kp-episode-action, [data-kp-history-delete], [data-kp-fav-del], [data-kp-sel-del], [data-kp-notification-delete], [data-kp-wish-delete])) { width: 32px; height: 32px; }
      /* по внутреннему отступу карточки, середина кнопки на первой строке названия */
      html .kp-item-row .kp-item-row-actions { margin: -5px 0 0 calc(-1 * var(--kp-space-2)); }
      html .kp-item-row.tr-row .kp-item-row-actions { margin: -6px 0 0 calc(-1 * var(--kp-space-2)); }
      html .kp-episode .kp-episode-action { right: var(--kp-space-1); bottom: var(--kp-space-1); }
      html :is(.kp-item-row, .kp-episode) :is(.kp-item-row-actions .kp-iconbtn, .kp-iconbtn:is(.kp-episode-action, [data-kp-history-delete])) { opacity: .4; }
      html :is(.kp-item-row, .kp-episode):is(:hover, :focus-within) :is(.kp-item-row-actions .kp-iconbtn, .kp-iconbtn:is(.kp-episode-action, [data-kp-history-delete])) { opacity: 1; }
    }

    /* --- кнопки поверх обложек папок и подборок: вид как у «убрать» на постере --- */
    html main#content .kp-selection-tools { top: 4px; left: 4px; }   /* в углу картинки, отступ как у плашек */
    html main#content .kp-selection-tools .kp-iconbtn {
      position: relative; width: 30px; height: 30px; background: var(--rk-over); box-shadow: none; color: var(--rk-on-over); font-size: var(--rk-fs-md); transition: opacity var(--rk-t-fast) ease, background-color var(--rk-t-fast) ease;
    }
    html main#content .kp-selection-tools .kp-iconbtn:is(:hover, :focus-visible) { background: var(--rk-over-hi); color: #fff; }
    html main#content .kp-selection-tools .kp-iconbtn[data-method]:is(:hover, :focus-visible) { background: color-mix(in srgb, var(--kp-danger) 55%, var(--rk-over-hi)); }
    @media (hover: hover) {
      html main#content .kp-selection-tools .kp-iconbtn { opacity: 0; }
      html main#content .kp-selection:is(:hover, :focus-within) .kp-selection-tools .kp-iconbtn,
      html main#content .kp-selection-tools .kp-iconbtn:focus-visible { opacity: 1; }
    }
    /* сенсорный экран: кнопки видны всегда, цель под палец 44px при том же круге 30px */
    @media (hover: none) {
      html main#content .kp-selection-tools { gap: var(--rk-s-12); }
      html main#content .kp-selection-tools .kp-iconbtn::after { content: ""; position: absolute; inset: -7px; }
    }
  `);

  // --- пункт меню не гаснет на соседних вкладках: сайт и softnav подсвечивают только точный адрес ---
  const NAVS = ['.kp-sidebar a.kp-nav-link[href]', 'nav.kp-tabbar a.kp-tab[href]'];
  const trim = (p) => p.replace(/\/+$/, '') || '/';
  const family = (p) => {
    if (/^\/(popular|new|hot)$/.test(p)) return '/popular';
    if (p === '/3d') return '/movie';
    const m = /^\/(history|selection|kinoblog|watchlist)(\/|$)/.exec(p);   // в закладках сервер подсвечивает сам
    return m ? '/' + m[1] : p;
  };
  // в меню есть и чужие сайты (их путь тоже «/»), и наши пункты с «#»: это не страницы раздела
  const linkPath = (a) => {
    const u = new URL(a.getAttribute('href'), location.href);
    return u.origin === location.origin && !u.hash ? trim(u.pathname) : '';
  };
  // data-kpr-nav = подсветили мы; подсвеченный сервером пункт не трогаем
  const off = (a) => { a.classList.remove('active'); a.removeAttribute('aria-current'); a.removeAttribute('data-kpr-nav'); };
  function lightNav() {
    const here = trim(location.pathname), want = family(here);
    for (const sel of NAVS) {
      const links = [...document.querySelectorAll(sel)];
      let pick = null;
      if (!links.some((a) => a.classList.contains('active') && !a.hasAttribute('data-kpr-nav'))) {
        const kin = links.filter((a) => family(linkPath(a)) === want);
        pick = kin.find((a) => linkPath(a) === here) || kin[0];
      }
      for (const a of links) if (a !== pick && a.hasAttribute('data-kpr-nav')) off(a);
      if (pick && !pick.classList.contains('active')) { pick.classList.add('active'); pick.setAttribute('aria-current', 'page'); pick.setAttribute('data-kpr-nav', ''); }
    }
  }

  // корзины без подписи получают её (подсказку рисует сам сайт); без наблюдателя: при загрузке, переходе и наведении
  const LABELS = [['data-kp-history-delete', 'Убрать из истории'], ['data-kp-sel-del', 'Убрать из подборки']];   // у корзины в закладках подпись есть у сайта
  const DEL = LABELS.map(([at]) => '[' + at + ']').join();
  function label(el) {
    if (el.textContent.trim() || ['title', 'aria-label', 'data-bs-original-title'].some((n) => el.hasAttribute(n))) return;
    const text = LABELS.find(([at]) => el.hasAttribute(at))[1];
    el.title = text;
    el.setAttribute('aria-label', text);
  }
  const labelAll = () => { for (const el of document.querySelectorAll(DEL)) label(el); };
  const labelAt = (e) => { const el = e.target.closest && e.target.closest(DEL); if (el) label(el); };
  document.addEventListener('pointerover', labelAt, { capture: true, passive: true });
  document.addEventListener('focusin', labelAt, true);

  // пока страница разбирается, меню подсвечивается сразу по мере появления (до первой отрисовки); потом наблюдатель выключен
  const ready = () => { lightNav(); labelAll(); };
  if (document.readyState === 'loading') {
    const mo = new MutationObserver(lightNav);
    mo.observe(document, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', () => { mo.disconnect(); ready(); }, { once: true });
  } else ready();
  // мягкий переход: свою подсветку снимаем до того, как softnav перенесёт серверную, и ставим в той же задаче после него
  document.addEventListener('kp-softnav:before', () => { for (const a of document.querySelectorAll('a[data-kpr-nav]')) off(a); });
  document.addEventListener('kp-softnav:load', ready);

  // Мягкий переход оставляет меню на месте, и пункт после клика мышью держит фокус: первая же клавиша (Shift, стрелка, Esc)
  // зажигала на нём рамку. После клика мышью фокус снимаем; у нажатия с клавиатуры detail = 0, там он остаётся.
  window.addEventListener('click', (e) => {
    if (!e.detail || !e.target.closest) return;
    const el = e.target.closest(':is(.kp-sidebar, .kp-tabbar) :is(a, button), .tl-theme button');
    if (el && el === document.activeElement) el.blur();
  });
})();
