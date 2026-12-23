// ==UserScript==
// @name         YouTube: тема следует за системой (вживую)
// @namespace    rikilucy7.youtube.theme-sync
// @version      1.1.0
// @description  Тема YouTube (светлая/тёмная) всегда совпадает с темой системы и переключается на лету, без перезагрузки страницы и без остановки видео. Не зависит от выбора в настройках YouTube. Меню Violentmonkey: «Синхронизация темы: вкл/выкл».
// @match        https://www.youtube.com/*
// @exclude      https://www.youtube.com/embed/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @grant        unsafeWindow
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';
  if (window !== window.top) return; // чат, встраивания и прочие iframe не трогаем

  // YouTube сам переключает тему только перезагрузкой страницы (themeRefresh). Здесь то же самое,
  // но на месте. Что именно нужно поменять, выяснено сравнением страницы, загруженной родной
  // тёмной темой, и той же страницы с переключением вручную:
  //   1) атрибут `dark` на <html>: от него зависят все переменные --yt-spec-* и стили;
  //   2) свойства компонентов Polymer, у которых своя копия флага темы (шапка, значки, страница
  //      видео, комментарии, плейлист, описание), у части из них есть отражение в атрибут;
  //   3) <meta name="theme-color"> (цвет вкладки/адресной строки);
  //   3а) тема в контексте запросов (ytcfg INNERTUBE_CONTEXT.client.userInterfaceTheme): по ней сервер
  //      вшивает цвета в данные (описание видео: inline-стили color/background у ytAttributedString*),
  //      поэтому новые страницы после смены темы приходят уже правильными, а уже нарисованные
  //      цвета описания переводятся по таблице соответствий (PAIRS);
  //   4) сам CSS: главная таблица стилей YouTube (`/_/ss/k=…/am=…`) отдаётся сервером в двух
  //      вариантах, светлом и тёмном, и ~120 переменных-«токенов» (--t….), среди них цвет ВСЕГО
  //      текста, плюс пара градиентов вшиты в неё по теме. Атрибутом `dark` они не переключаются.
  //      Без этого пункта выходит «тёмный фон, тёмный текст».
  //
  // Как работает пункт 4 (версия 1.1.0). Версия 1.0.0 искала «таблицу другой темы» по равенству
  // адреса с тем, что отдаёт `/?theme=…`, и подменяла правила живой таблицы по номерам. Но в адресе
  // `am=…` часть битов случайна на каждый запрос (содержимое при этом то же), а набор модулей
  // зависит от аккаунта и экспериментов: адрес живой таблицы не совпадал с полученным, подмена
  // молча не происходила, и текст оставался от старой темы при уже тёмном фоне («тёмный на тёмном»).
  // Теперь адрес не сравнивается совсем:
  //   — берём у сервера обе таблицы (светлую и тёмную) и сравниваем их по селектору и свойству
  //     (не по номерам и не по адресу): получаем короткий список «селектор → свойство: тёмное/светлое
  //     значение» (токены и градиенты, около сотни свойств); тема таблицы определяется по атрибуту
  //     `dark` у <html> в ответе сервера, а не по параметру запроса;
  //   — тему ЖИВОЙ таблицы определяем по содержимому: сверяем значения этих свойств в ней;
  //   — если нужна другая тема, правим значения в правилах живой таблицы (CSSOM), а каждую правку
  //     пишем в журнал: возврат в родную тему = откат по журналу, всегда от нетронутого состояния;
  //     правило ищем по содержимому (где больше совпадений), а не по номеру;
  //   — список отличий кэшируется в GM по версии сборки (`k=…`) и готовится заранее, в простое после
  //     загрузки, так что смена темы системой проходит без запросов; неверный кэш определяется
  //     голосованием и один раз пересобирается;
  //   — если перевести таблицу не удалось (нет сети, согласие на cookies, другая сборка), атрибут
  //     `dark` НЕ ставится: страница остаётся целой в родной теме (читаемой), а не «наполовину»
  //     переключённой; повтор не чаще раза в минуту.
  // PREF (cookie f6) не трогаем: это настройка аккаунта, запись в неё небезопасна.

  let html = document.documentElement; // на самом раннем старте может ещё не быть
  const MQ = window.matchMedia('(prefers-color-scheme: dark)');
  const FLAG_PROPS = ['isDarkTheme', 'isDark', 'isDarkMode', 'pageDarkTheme']; // булевы флаги темы в компонентах
  const PW = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window; // страница (ytcfg живёт там)
  // Inline-цвета, которые сервер вшивает в текст описания: [светлая тема, тёмная тема].
  const PAIRS = [
    ['color: rgb(19, 19, 19)', 'color: rgb(255, 255, 255)'],
    ['color: rgb(96, 96, 96)', 'color: rgb(170, 170, 170)'],
    ['color: rgb(6, 95, 212)', 'color: rgb(62, 166, 255)'],
    ['color: rgb(15, 15, 15)', 'color: rgb(241, 241, 241)'],
    ['background-color: rgba(0, 0, 0, 0.05)', 'background-color: rgba(255, 255, 255, 0.1)'],
  ];
  const INLINE_SCOPE = [
    '[class*="ytAttributedString"]', '[class*="ytListItemViewModel"]', '[class*="ytContentMetadata"]',
    '[class*="ytIconWrapperHost"]', '[class*="ytSpecTouchFeedbackShape"]', 'ytd-text-inline-expander span',
  ].map((x) => x + '[style]').join(', ');
  const META_COLOR = { dark: 'rgba(33, 33, 33, 0.98)', light: 'rgba(255, 255, 255, 0.98)' };

  const DEBUG = !!GM_getValue('debug', false);
  const log = (...a) => { if (DEBUG) console.log('[yt-theme-sync]', ...a); };
  let enabled = !!GM_getValue('enabled', true);
  let menuId = null;
  let obs = null;
  let fixes = [];       // метки времени наших исправлений атрибута (защита от драки с YouTube)
  let gaveUp = false;
  let syncTimer = 0;
  let lastShown = null; // тема, показанная в прошлый раз (null — ещё не применяли)
  let initialDark = null; // какую тему выбрал YouTube при загрузке (до нашего вмешательства): считаем, что в CSS вшита она, пока не проверим по содержимому

  const wantDark = () => MQ.matches;
  const themeName = (dark) => (dark ? 'dark' : 'light');

  /*@include stylesheet.js*/

  // ---------------------------------------------------------------- применение
  function setHtmlAttr(dark) {
    if (!html) return;
    if (html.hasAttribute('dark') !== dark) html.toggleAttribute('dark', dark);
  }

  function syncMeta(dark) {
    const m = document.head && document.head.querySelector('meta[name="theme-color"]');
    if (!m) return;
    const v = dark ? META_COLOR.dark : META_COLOR.light;
    if (m.getAttribute('content') !== v) m.setAttribute('content', v);
  }

  function syncComponents(dark) {
    // Свойства Polymer-компонентов: присваиваем только булевым флагам, которые уже есть и отличаются.
    for (const el of document.querySelectorAll('*')) {
      if (el.tagName.indexOf('-') < 0) continue;
      for (const k of FLAG_PROPS) {
        let v;
        try { v = el[k]; } catch (e) { continue; }
        if (typeof v === 'boolean' && v !== dark) {
          try { el[k] = dark; } catch (e) { /* только для чтения: пропускаем */ }
        }
      }
    }
    // Шапка: родной пересчёт (учитывает, например, режим кинотеатра, где шапка всегда тёмная).
    const app = document.querySelector('ytd-app');
    if (app && typeof app.setMastheadTheme === 'function') {
      try { app.setMastheadTheme(); } catch (e) { /* внутренности YouTube изменились: остаётся прямое присваивание выше */ }
    }
    syncMeta(dark);
    syncContext(dark);
    syncInlineColors(dark);
  }

  function syncInlineColors(dark) {
    const from = dark ? 0 : 1, to = dark ? 1 : 0;
    for (const el of document.querySelectorAll(INLINE_SCOPE)) {
      const st = el.getAttribute('style');
      let n = st;
      for (const pr of PAIRS) {
        const i = n.indexOf(pr[from]);
        if (i >= 0 && (i === 0 || /[;\s]/.test(n[i - 1]))) n = n.slice(0, i) + pr[to] + n.slice(i + pr[from].length);
      }
      if (typeof el.className === 'string' && el.className.indexOf('ytSpecTouchFeedbackShape') >= 0) {
        // цветные «подсветки» аватаров: прозрачность 0.13 в светлой теме и 0.17 в тёмной
        n = n.replace(/(rgba\([^)]*, )0\.1[37]\)/g, '$1' + (dark ? '0.17' : '0.13') + ')');
      }
      if (n !== st) el.setAttribute('style', n);
    }
  }

  function syncContext(dark) {
    try {
      const ctx = PW.ytcfg && PW.ytcfg.get && PW.ytcfg.get('INNERTUBE_CONTEXT');
      if (ctx && ctx.client) ctx.client.userInterfaceTheme = dark ? 'USER_INTERFACE_THEME_DARK' : 'USER_INTERFACE_THEME_LIGHT';
    } catch (e) { /* ytcfg ещё нет: следующий проход */ }
  }

  function applyAll() {
    if (!enabled) return;
    cssSync();
    const dark = shownTheme() === 'dark';
    setHtmlAttr(dark);
    syncComponents(dark);
    if (lastShown !== null && lastShown !== dark) rescroll();
    lastShown = dark;
  }

  // Подложка шапки на странице видео/Shorts включается обработчиком прокрутки (inline opacity у
  // #background) и зависит от темы: после смены темы даём ему отработать ещё раз.
  function rescroll() {
    requestAnimationFrame(() => window.dispatchEvent(new Event('scroll')));
  }

  // Несколько проходов: компоненты создаются и получают свои флаги из данных страницы уже после старта.
  function scheduleSync() {
    if (!enabled) return;
    clearTimeout(syncTimer);
    let n = 0;
    const run = () => {
      applyAll();
      if (++n < 4) syncTimer = setTimeout(run, [0, 400, 1500, 4000][n]);
    };
    run();
  }

  // ---------------------------------------------------------------- наблюдатель за атрибутом
  function startObserver() {
    if (obs || !html) return;
    obs = new MutationObserver(() => {
      if (!enabled || gaveUp) return;
      const dark = shownTheme() === 'dark';
      if (html.hasAttribute('dark') === dark) return;
      // YouTube сам вернул старое значение (например, при навигации): ставим своё и синхронизируем компоненты.
      const now = Date.now();
      fixes = fixes.filter((t) => now - t < 2000);
      fixes.push(now);
      if (fixes.length > 20) { gaveUp = true; console.warn('[yt-theme-sync] YouTube постоянно меняет тему, синхронизация остановлена до перезагрузки'); return; }
      setHtmlAttr(dark);
      syncComponents(dark);
    });
    obs.observe(html, { attributes: true, attributeFilter: ['dark'] });
  }

  function stopObserver() {
    if (obs) { obs.disconnect(); obs = null; }
  }

  // ---------------------------------------------------------------- события
  MQ.addEventListener('change', () => { fixes = []; gaveUp = false; scheduleSync(); });
  for (const ev of ['yt-navigate-finish', 'yt-page-data-updated']) window.addEventListener(ev, () => scheduleSync(), true);
  document.addEventListener('DOMContentLoaded', () => { optimistic = false; scheduleSync(); });
  window.addEventListener('load', () => { scheduleSync(); prefetchSoon(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleSync(); }); // вкладка могла проспать смену темы системы
  window.addEventListener('pageshow', () => scheduleSync()); // возврат из bfcache мог быть при другой теме системы

  // ---------------------------------------------------------------- меню
  function registerMenu() {
    if (menuId != null && typeof GM_unregisterMenuCommand === 'function') {
      try { GM_unregisterMenuCommand(menuId); } catch (e) { /* ignore */ }
    }
    menuId = GM_registerMenuCommand('Синхронизация темы: ' + (enabled ? 'вкл' : 'выкл'), () => {
      enabled = !enabled;
      GM_setValue('enabled', enabled);
      if (enabled) { fixes = []; gaveUp = false; startObserver(); scheduleSync(); }
      else { stopObserver(); clearTimeout(syncTimer); } // выключено: тему больше не трогаем
      registerMenu();
    });
  }
  registerMenu();
  GM_registerMenuCommand('Тема: состояние (в консоль)', () => {
    const link = mainLink();
    const k = link ? kOf(link.href) : '';
    console.info('[yt-theme-sync] состояние', {
      версия: '1.1.0', система: themeName(wantDark()), показываем: shownTheme(), атрибутDark: document.documentElement.hasAttribute('dark'),
      темаТаблицы: cssNative, применено: appliedNow, исходнаяТемаСтраницы: themeName(initialDark), сборка: k, вКэше: !!cssMap.byK[k],
      сбой: cssFailed, строитсяСейчас: building.has(k), таблиц: ssLinks().length,
    });
  });

  // ---------------------------------------------------------------- старт
  function boot() {
    html = document.documentElement;
    initialDark = html.hasAttribute('dark');
    if (!enabled) return;
    // Если список отличий для последней сборки уже в кэше, таблица будет переведена, как только она загрузится
    // (до первой отрисовки), поэтому нужную тему ставим сразу; иначе остаёмся в родной, пока таблица не переведена.
    optimistic = !!(cssMap.last && cssMap.byK[cssMap.last]);
    setHtmlAttr(shownTheme() === 'dark'); // до первой отрисовки
    startObserver();
    watchLinks();
  }
  if (html) boot();
  else {
    const w = new MutationObserver(() => {
      if (!document.documentElement) return;
      w.disconnect();
      boot();
    });
    w.observe(document, { childList: true });
  }
})();
