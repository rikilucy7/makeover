// ==UserScript==
// @name         YouTube: боковое меню при наведении
// @namespace    rikilucy7.youtube.sidebar
// @version      1.1
// @description  Левое меню YouTube как на Kinopub: узкая полоска с иконками, при наведении поверх страницы выезжает полное меню. Кнопка «закрепить» вместо ☰ и в меню, ⌘B / Ctrl+B. Убирает из меню «Навигатор», «Другие возможности», «Жалобы» и подвал. Страница видео не меняется.
// @match        https://www.youtube.com/*
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';
  if (window !== window.top) return; // чат, встраивания и прочие iframe не трогаем

  const OPEN_DELAY = 150;    // мс — задержка перед выездом меню при наведении
  const CLOSE_DELAY = 300;   // мс — задержка перед закрытием (курсор чуть соскочил — не закрывается)
  const ANIM = 200;          // мс — длительность выезда
  const WIDE_MQ = '(min-width: 1313px)'; // выше этой ширины YouTube умеет «постоянное» меню; ниже — только оверлей

  const html = document.documentElement;
  const $ = (s) => document.querySelector(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  let pinned = !!GM_getValue('pinned', false); // true — полное меню закреплено (родная раскладка YouTube)
  let warming = false;      // идёт «прогрев»: меню рендерится только после первого открытия
  let warmTries = 0;
  let isOpen = false;       // наше наведённое меню выехало
  let openTimer = 0, closeTimer = 0, closingTimer = 0;
  let suppressUntil = 0;    // после клика по пункту не открываем заново, пока страница не сменится
  let suppressUntilLeave = false; // после Esc / клика не открываем, пока курсор не покинет полоску
  const autoToggles = [];   // метки наших автоматических нажатий на гамбургер (защита от зацикливания)

  // ======================================================================
  // Стили
  // ======================================================================
  GM_addStyle(`
    /* выезд полного меню поверх страницы: родной контейнер гида, сдвинутый на место */
    html.ysb-open tp-yt-app-drawer#guide,
    html.ysb-closing tp-yt-app-drawer#guide { z-index: 2040 !important; pointer-events: none !important; }
    html.ysb-open tp-yt-app-drawer#guide #contentContainer,
    html.ysb-closing tp-yt-app-drawer#guide #contentContainer {
      visibility: visible !important; pointer-events: auto !important;
      position: fixed !important; top: 0 !important; left: 0 !important; bottom: 0 !important;
      height: auto !important; width: 240px !important; padding: 0 !important; box-sizing: border-box !important;
      background: var(--ysb-bg, #fff) !important;
      border-right: 1px solid rgba(0, 0, 0, .1);
      box-shadow: 6px 0 24px rgba(0, 0, 0, .28);
      transition: transform ${ANIM}ms cubic-bezier(.2, 0, 0, 1) !important;
    }
    html[dark].ysb-open tp-yt-app-drawer#guide #contentContainer,
    html[dark].ysb-closing tp-yt-app-drawer#guide #contentContainer { box-shadow: 6px 0 28px rgba(0, 0, 0, .7); border-right-color: rgba(255, 255, 255, .1); }
    html.ysb-open tp-yt-app-drawer#guide #contentContainer { transform: translateX(0) !important; }
    html.ysb-closing:not(.ysb-open) tp-yt-app-drawer#guide #contentContainer { transform: translateX(-250px) !important; }
    /* затемнение родного оверлея нам не нужно */
    html.ysb-open tp-yt-app-drawer#guide #scrim,
    html.ysb-closing tp-yt-app-drawer#guide #scrim { visibility: hidden !important; }

    /* --- убираем лишнее из меню (везде, включая оверлей на странице видео). Разделы опознаём по ссылкам, не по тексту --- */
    /* «Навигатор» (обзор): игры, тренды, подкасты, магазин, новости, прямые эфиры, каналы-рубрики */
    ytd-guide-section-renderer:has(a[href^="/gaming"], a[href^="/playables"], a[href^="/feed/trending"], a[href^="/feed/explore"],
      a[href^="/feed/storefront"], a[href^="/podcasts"], a[href^="/feed/news_destination"], a[href="/live"],
      a[href^="/channel/UC-9-kyTW8ZkZNDHQJ6FgpwQ"], a[href^="/channel/UCOpNcN46UbXVtpKMrmU4Abg"], a[href^="/channel/UCEgdi0XIXXZ-qJOFPf4JSKw"]),
    /* «Другие возможности»: Premium, Music, Детям, Studio, Labs */
    ytd-guide-section-renderer:has(a[href^="/premium"], a[href*="music.youtube.com"], a[href*="youtubekids.com"],
      a[href*="studio.youtube.com"], a[href^="/labs"]),
    /* «Жалобы»: сама строка, а раздел — если кроме неё в нём ничего нет (:has внутри :has нельзя, поэтому по числу строк) */
    ytd-guide-entry-renderer:has(a[href^="/reporthistory"]),
    ytd-guide-section-renderer:has(a[href^="/reporthistory"]):not(:has(ytd-guide-entry-renderer:nth-child(2))),
    /* подвал: «О сервисе», «Прессе», «Авторские права», условия и т. д. */
    ytd-guide-renderer #footer { display: none !important; }

    /* --- кнопка «закрепить» вместо ☰ (только там, где работает наша раскладка) --- */
    .ysb-ico { display: none; width: 24px; height: 24px; fill: currentColor; flex: none; pointer-events: none; transform: rotate(45deg); transition: transform 150ms ease; }
    html.ysb-pinned .ysb-ico { transform: none; }
    html.ysb-active #guide-button yt-icon { display: none !important; }
    html.ysb-active #guide-button .ysb-ico { display: block; }
    /* пункт «закрепить» вверху меню — как обычная строка гида */
    .ysb-pin-row { display: none; }
    html.ysb-active .ysb-pin-row {
      display: flex; align-items: center; gap: 24px; box-sizing: border-box; height: 40px; margin: 12px 12px 0; padding: 0 12px;
      border-radius: 10px; cursor: pointer; user-select: none; color: #0f0f0f; font: 400 14px/20px Roboto, Arial, sans-serif;
    }
    html.ysb-active .ysb-pin-row:hover { background: rgba(0, 0, 0, .05); }
    html[dark].ysb-active .ysb-pin-row { color: #f1f1f1; }
    html[dark].ysb-active .ysb-pin-row:hover { background: rgba(255, 255, 255, .1); }
    html.ysb-active .ysb-pin-row .ysb-ico { display: block; }

    /* «прогрев»: пока YouTube первый раз рисует меню, ничего не мелькает */
    html.ysb-warm tp-yt-app-drawer#guide,
    html.ysb-warm tp-yt-app-drawer#guide * { visibility: hidden !important; transition: none !important; }
    html.ysb-warm ytd-page-manager { visibility: hidden !important; }
  `);

  // ======================================================================
  // Состояние YouTube
  // ======================================================================
  const getApp = () => $('ytd-app');
  const getDrawer = () => $('tp-yt-app-drawer#guide');
  const getBurger = () => $('ytd-masthead #guide-button button') || $('ytd-masthead #guide-button') || $('#guide-button');
  const isPersistent = (app) => app.hasAttribute('guide-persistent-and-visible');
  // страница видео и Shorts остаются родными: ни полоски, ни закрепления, ☰ работает как обычно
  const isNative = (app) => app.hasAttribute('is-watch-page') || app.hasAttribute('is-shorts-page');
  const isActive = () => html.classList.contains('ysb-active');
  const canPersist = () => window.matchMedia(WIDE_MQ).matches;
  const guideRendered = () => document.querySelectorAll('tp-yt-app-drawer#guide ytd-guide-entry-renderer').length > 3;
  const stateKey = () => {
    const a = getApp(), d = getDrawer();
    return a && d ? [isPersistent(a), a.hasAttribute('mini-guide-visible'), d.hasAttribute('opened')].join() : '';
  };

  // Программный клик по родному ☰ (isTrusted=false — наш перехватчик его пропускает)
  function clickBurger() {
    const b = getBurger();
    if (b) b.click();
    return !!b;
  }

  // ======================================================================
  // Кнопка «закрепить» (вместо ☰ и строкой вверху меню)
  // ======================================================================
  const RU = /^ru/i.test(document.documentElement.lang || navigator.language || '');
  const KEY = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘B' : 'Ctrl+B';
  const T_PIN = (RU ? 'Закрепить меню' : 'Pin menu');
  const T_UNPIN = (RU ? 'Открепить меню' : 'Unpin menu');
  // Material «push_pin»: закреплено — вертикально, не закреплено — повёрнуто.
  // Строим через DOM: YouTube запрещает innerHTML (Trusted Types).
  const SVGNS = 'http://www.w3.org/2000/svg';
  function makePinSvg() {
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'ysb-ico');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(SVGNS, 'path');
    path.setAttribute('d', 'M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z');
    svg.appendChild(path);
    return svg;
  }

  // сейчас «закреплено»: на широком экране — наш флаг, на узком (только оверлей) — открыт ли родной гид
  function effPinned() {
    if (canPersist()) return pinned;
    const d = getDrawer();
    return !!(d && d.hasAttribute('opened'));
  }

  function refreshPinUI() {
    const on = effPinned();
    html.classList.toggle('ysb-pinned', on && isActive());
    const label = on ? T_UNPIN : T_PIN;
    document.querySelectorAll('#guide-button button').forEach((b) => {
      if (isActive()) {
        if (b.dataset.ysbLabel === undefined) b.dataset.ysbLabel = b.getAttribute('aria-label') || '';
        b.setAttribute('aria-label', label);
        b.setAttribute('title', label + ' (' + KEY + ')');
      } else if (b.dataset.ysbLabel !== undefined) {
        b.setAttribute('aria-label', b.dataset.ysbLabel);
        b.removeAttribute('title');
        delete b.dataset.ysbLabel;
      }
    });
    const row = $('#ysb-pin-row');
    if (row) {
      const sp = row.querySelector('span');
      if (sp.textContent !== label) sp.textContent = label; // только при изменении: иначе наблюдатель за гидом зациклится
      if (row.title !== KEY) row.title = KEY;
    }
  }

  // иконка в обоих ☰ (шапка и заголовок выезжающего меню) и строка вверху меню
  function ensureUI() {
    document.querySelectorAll('#guide-button button').forEach((b) => {
      if (!b.querySelector('.ysb-ico')) b.appendChild(makePinSvg());
    });
    const inner = $('tp-yt-app-drawer#guide #guide-inner-content');
    if (inner && !inner.querySelector('#ysb-pin-row')) {
      const row = document.createElement('div');
      row.id = 'ysb-pin-row';
      row.className = 'ysb-pin-row';
      row.setAttribute('role', 'button');
      row.tabIndex = 0;
      row.appendChild(makePinSvg());
      row.appendChild(document.createElement('span'));
      row.addEventListener('click', (e) => { e.stopPropagation(); togglePinned(); });
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togglePinned(); } });
      inner.insertBefore(row, inner.firstChild);
    }
    refreshPinUI();
  }

  // ======================================================================
  // Закрепление: полное меню в обычной раскладке YouTube
  // ======================================================================
  function setPinned(v) {
    pinned = !!v;
    GM_setValue('pinned', pinned);
  }

  function autoToggle() {
    const now = Date.now();
    while (autoToggles.length && now - autoToggles[0] > 5000) autoToggles.shift();
    if (autoToggles.length >= 3) return; // не получается — не зацикливаемся до следующей навигации
    autoToggles.push(now);
    clickBurger();
    // если клик открыл оверлей вместо смены раскладки — закрываем его обратно
    setTimeout(() => {
      const a = getApp(), d = getDrawer();
      if (!a || !d || warming) return;
      if (d.hasAttribute('opened') && !isPersistent(a)) clickBurger();
    }, 600);
  }

  let syncTimer = 0;
  const scheduleSync = () => { clearTimeout(syncTimer); syncTimer = setTimeout(sync, 60); };

  function sync() {
    const app = getApp();
    if (!app || warming) return;
    const persistent = isPersistent(app);
    // наша раскладка работает только на страницах с постоянным или мини-гидом (не видео, не Shorts)
    const active = !isNative(app) && (persistent || app.hasAttribute('mini-guide-visible'));
    html.classList.toggle('ysb-active', active);
    ensureUI();
    if (!active) { closeMenu(); return; }
    if (persistent && isOpen) closeMenu();
    // приводим раскладку к выбранному режиму (на узком экране постоянного меню нет — ничего не трогаем)
    if (canPersist() && persistent !== pinned) autoToggle();
  }

  // ⌘B / Ctrl+B и кнопка «закрепить»: закрепить / вернуть наведение
  function togglePinned() {
    if (!isActive()) return;
    closeMenu();
    if (canPersist()) {
      setPinned(!pinned);
      sync();
    } else {
      clickBurger(); // узкое окно: «закрепить» = открыть/закрыть родной оверлей-гид
      setTimeout(refreshPinUI, 300);
    }
    refreshPinUI();
  }

  // ======================================================================
  // Выезд меню при наведении
  // ======================================================================
  const INSIDE = 'ytd-mini-guide-renderer, tp-yt-app-drawer#guide #contentContainer';

  async function openMenu() {
    const app = getApp(), d = getDrawer();
    if (!app || !d || isOpen || warming || !isActive()) return;
    if (isPersistent(app) || d.hasAttribute('opened')) return; // уже виден родной гид
    if (document.fullscreenElement || suppressUntilLeave || Date.now() < suppressUntil) return;
    if (!guideRendered()) {
      await warm();
      if (!guideRendered() || !hoverStillInside) return;
    }
    clearTimeout(closingTimer);
    // фон меню = фон страницы текущей темы (светлая / тёмная)
    let bg = getComputedStyle(app).backgroundColor;
    if (!bg || /rgba\(.*,\s*0\)$|transparent/.test(bg)) bg = html.hasAttribute('dark') ? '#0f0f0f' : '#fff';
    html.style.setProperty('--ysb-bg', bg);
    html.classList.remove('ysb-closing');
    html.classList.add('ysb-open');
    isOpen = true;
  }

  function closeMenu() {
    clearTimeout(openTimer); clearTimeout(closeTimer);
    if (!isOpen) return;
    isOpen = false;
    html.classList.remove('ysb-open');
    html.classList.add('ysb-closing'); // контейнер задвигается плавно
    clearTimeout(closingTimer);
    closingTimer = setTimeout(() => html.classList.remove('ysb-closing'), ANIM + 40);
  }

  let hoverStillInside = false;
  document.addEventListener('mouseover', (e) => {
    const t = e.target;
    const inside = !!(t && t.closest && t.closest(INSIDE));
    hoverStillInside = inside;
    if (!inside) suppressUntilLeave = false;
    if (inside) {
      clearTimeout(closeTimer);
      if (!isOpen && !e.buttons && isActive()) { clearTimeout(openTimer); openTimer = setTimeout(openMenu, OPEN_DELAY); }
    } else {
      clearTimeout(openTimer);
      if (isOpen) { clearTimeout(closeTimer); closeTimer = setTimeout(() => closeMenu(), CLOSE_DELAY); }
    }
  }, true);

  // курсор ушёл за окно
  html.addEventListener('mouseleave', () => {
    hoverStillInside = false;
    clearTimeout(openTimer);
    if (isOpen) { clearTimeout(closeTimer); closeTimer = setTimeout(() => closeMenu(), CLOSE_DELAY); }
  });

  // Клик по ☰ (шапка или заголовок меню): на наших страницах это «закрепить», родное действие не выполняется.
  // Перехватываем всю цепочку жестов, иначе Polymer успеет получить mouseup/tap.
  const swallow = (e) => {
    if (!e.isTrusted || !isActive()) return false;
    const t = e.target;
    if (!(t && t.closest && t.closest('#guide-button'))) return false;
    e.stopImmediatePropagation();
    if (e.cancelable) e.preventDefault();
    return true;
  };
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) {
    document.addEventListener(type, swallow, true);
  }
  document.addEventListener('click', (e) => {
    if (swallow(e)) { togglePinned(); return; }
    // клик по пункту меню — закрываем и не открываем заново, пока курсор не уйдёт
    const t = e.target;
    if (e.isTrusted && isOpen && t && t.closest && t.closest('tp-yt-app-drawer#guide #contentContainer a')) {
      suppressUntil = Date.now() + 800;
      suppressUntilLeave = true;
      closeMenu();
    }
  }, true);

  const onNavigate = () => {
    suppressUntil = Date.now() + 300;
    closeMenu();
    autoToggles.length = 0;
    scheduleSync();
    setTimeout(warm, 800);
  };
  document.addEventListener('yt-navigate-start', () => closeMenu(), true);
  document.addEventListener('yt-navigate-finish', onNavigate, true);
  window.addEventListener('yt-navigate-finish', onNavigate, true);
  window.addEventListener('resize', scheduleSync);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen) { suppressUntilLeave = true; closeMenu(); }
    // ⌘B / Ctrl+B — только там, где работает наша раскладка
    if (e.code !== 'KeyB' || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || !isActive()) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    e.preventDefault();
    togglePinned();
  }, true);

  GM_registerMenuCommand('📌 Меню YouTube: держать открытым / по наведению', togglePinned);

  // ======================================================================
  // «Прогрев»: полное меню YouTube рисует только после первого открытия.
  // Один раз открываем и закрываем родной гид, пока он скрыт стилями.
  // ======================================================================
  async function warm() {
    if (warming || guideRendered() || warmTries >= 3 || !isActive()) return;
    const app = getApp(), d = getDrawer();
    if (!app || !d || !getBurger()) return;
    warming = true; warmTries++;
    html.classList.add('ysb-warm');
    try {
      const snap = stateKey();
      clickBurger();
      for (let i = 0; i < 60 && !guideRendered(); i++) await sleep(50);
      await sleep(150);
      // вернуть всё как было (с повторной попыткой)
      for (let k = 0; k < 2 && stateKey() !== snap; k++) {
        clickBurger();
        for (let i = 0; i < 16 && stateKey() !== snap; i++) await sleep(50);
      }
      await sleep(200);
    } finally {
      html.classList.remove('ysb-warm');
      warming = false;
      scheduleSync();
    }
  }

  // ======================================================================
  // Запуск: ждём, пока YouTube создаст ytd-app, ☰ и гид
  // ======================================================================
  let ensureTimer = 0;
  const scheduleEnsure = () => { clearTimeout(ensureTimer); ensureTimer = setTimeout(() => { if (!warming) ensureUI(); }, 100); };

  function init() {
    const app = getApp(), drawer = getDrawer();
    if (!app || !getBurger() || !drawer) return false;
    new MutationObserver(scheduleSync).observe(app, { attributes: true, attributeFilter: ['guide-persistent-and-visible', 'mini-guide-visible', 'is-watch-page', 'is-shorts-page'] });
    // гид перерисовывается Polymer'ом: следим, чтобы наши иконка и строка не пропали; и за «opened» (узкий режим)
    new MutationObserver(scheduleEnsure).observe(drawer, { childList: true, subtree: true });
    new MutationObserver(refreshPinUI).observe(drawer, { attributes: true, attributeFilter: ['opened'] });
    scheduleSync();
    setTimeout(warm, 1200);
    return true;
  }

  if (!init()) {
    const mo = new MutationObserver(() => { if (init()) mo.disconnect(); });
    mo.observe(html, { childList: true, subtree: true });
  }
})();
