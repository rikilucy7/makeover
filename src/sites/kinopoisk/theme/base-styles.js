//! базовые стили, «Убрать лишнее», переключение палитры
  // ======================================================================
  // Базовые стили, палитры, переключатель
  // ======================================================================
  const baseStyle = document.createElement('style');
  baseStyle.id = 'kt-base';
  const palStyle = document.createElement('style');
  palStyle.id = 'kt-palette';
  const BG_DARK = hexOf(fromOK(0.14, 0, 0));
  const BG_LIGHT = hexOf(fromOK(0.955, TINT_A, TINT_B));
  baseStyle.textContent = `
/*@include base.css*/
/*@include legacy-stars.css*/
/*@include legacy.css*/
`;
  // «Убрать лишнее»: прячем всё, что не про кино. Опознаём по href, data-tid и устойчивым префиксам классов;
  // обёртки пустых блоков сворачиваем через :has(), чтобы не оставалось дыр.
  const H = 'html.kt-clean';
  // Только точечные правила: реклама, вход/подписка/Плюс, онлайн-кинотеатр, подвал, cookies.
  // Нельзя скрывать общие обёртки (data-tid="517927c6" — это ЛЮБАЯ секция страницы, в т. ч. фильмография и биография)
  // и нельзя опираться на :has() по ссылкам (в фильмографии есть ссылки на hd.kinopoisk.ru, в «Материалах» — на /media/).
  // Страховка NC: что бы ни совпало, блок со ссылками на фильмы/персоны/сериалы остаётся.
  const NC = ':not(:has(a[href*="/name/"], a[href*="/film/"], a[href*="/series/"]))';
  const HIDE = [
    // --- шапка: онлайн-кинотеатр, «Установить на ТВ», бургер-меню сервисов, Плюс/«Смотреть кино», «Войти»
    'header [class*="styles_featureMenuContainer__"]', 'header [class*="kinopoisk-header-featured-menu"]',
    'header [class*="styles_userContainer__"]', 'header [class*="styles_burger__"]',
    'header [class*="styles_navigationWithSidebar__"]',
    // у старых страниц (поиск и т. п.) хэш-классы шапки другие: опираемся на устойчивое имя и положение — первая колонка (бургер), последняя (Плюс/«Войти»)
    'header [class~="header-navigation"] > :first-child button', 'header [class~="header-navigation"] > :last-child:not(:first-child)',
    '[class*="header-v4__user-bar"]', '[class*="header-v4__plus"]',
    'header a[href*="hd.kinopoisk.ru"]', 'header a[href*="plus.yandex"]', 'header a[href*="passport.yandex"]',
    // --- боковое меню главной: онлайн-кинотеатр, билеты, медиа (только пункты меню внутри <nav>)
    '[class*="styles_sidebarContainer__"] nav a[href*="hd.kinopoisk.ru"]',
    '[class*="styles_sidebarContainer__"] nav a[href*="/media/"]',
    '[class*="styles_sidebarContainer__"] nav a[href*="movies-in-cinema"]',
    '[class*="styles_sidebarContainer__"] nav a[href*="/mykp"]',
    // --- реклама (сами рекламные узлы, без обёрток)
    `[class*="adfox"]${NC}`, `[id*="adfox"]${NC}`, `[class*="foxad"]${NC}`, `[id*="foxad"]${NC}`, '[id*="superbanner"]', '.underheader-superbanner-wrapper', '[id^="promo-partial"]',
    '#footer_wrapper', '[id^="toaster-container"]', 'iframe[src*="ads."]', 'iframe[src*="yabs.yandex"]',
    // --- cookies, модальные окна, всплывашки
    '[id^="gdpr-popup"]', '[class*="gdpr-popup"]', '#modal-container', '[class*="promoPopover"]', '[class*="adfoxSpecialPopup"]',
    // --- подвал: приложения, соцсети, юридическое
    '[class*="styles_footerContainer__"]', 'footer#footer',
    // --- промо-карусели и «Билеты в кино» по устойчивым id
    '#trailer-promo-block', '#today-in-cinema-block', '#editors-choice-block', '#media-preview-block',
    // --- страница фильма: кнопки «Смотреть»/«Буду смотреть», подписка Плюс, HD-таблица (дорожки/субтитры/качество), шаринг/«Нашли ошибку», «Друзья»
    `[data-tid="bda26fa2"]${NC}`, `[data-tid="14985c6b"]${NC}`, `[class*="styles_watchOnlineBlock__"]${NC}`, '[class*="styles_hdMetaTableContainer__"]',
    '[class*="styles_subscriptionOffer__"]', '[class*="styles_userControlsContainer__"]', '[class*="styles_socialControlsContainer__"]',
    // --- «Саундтреки»: виджет Яндекс Музыки (чужой iframe, внутри белый — перекрасить нельзя); сам iframe, без обёрток
    'iframe[src*="music.yandex"]',
    // --- ссылки-промо Плюса и ТВ
    'a[href*="/special/smarttv_instruction"]',
  ];
  // Правила только для главной страницы (html.kt-home): там блоки соседствуют с промо и опознаются по соседям/ссылкам
  const HIDE_HOME = [
    '[data-tid="90689bfb"]', '[data-tid="940b8599"]',
    '#trailer-promo-block + *', '#today-in-cinema-block + *', '#editors-choice-block + *', '#media-preview-block + *',
    '[data-tid="517927c6"]:has(a[href*="hd.kinopoisk.ru"])', '[data-tid="517927c6"]:has(a[href*="/special/smarttv"])',
    '[data-tid="517927c6"]:has(a[href*="movies-in-cinema"])', '[data-tid="517927c6"]:has(a[href*="plus.yandex"])',
  ];
  const cleanStyle = document.createElement('style');
  cleanStyle.id = 'kt-clean-css';
  cleanStyle.textContent = HIDE.map((x) => `${H} ${x}`).join(',\n') + ' { display: none !important; }\n'
    + HIDE_HOME.map((x) => `${H}.kt-home ${x}`).join(',\n') + ' { display: none !important; }\n';
  (document.head || DOC).append(baseStyle, palStyle, cleanStyle);

  function setTheme(animate) {
    const T = theme();
    if (animate) {
      DOC.classList.add('kt-anim');
      setTimeout(() => DOC.classList.remove('kt-anim'), 350);
    }
    DOC.classList.toggle('kt-dark', T === 'dark');
    DOC.classList.toggle('kt-light', T === 'light');
    DOC.classList.toggle('kt-clean', clean);
    DOC.classList.toggle('kt-home', location.pathname === '/');
    DOC.setAttribute('data-kt', 'l');   // страница по умолчанию — «светлая» (белый холст)
    updateButton();
  }

  function buildPalette() {
    paletteDirty = false;
    const names = [];
    const defs = { 'dark|l': {}, 'dark|d': {}, 'light|l': {}, 'light|d': {} };
    for (const t of usedTokens) {
      const [cls, key] = t.split('|');
      const [r, g, b, a] = fromKey(key);
      const name = `--kt-${cls}-${key}`;
      names.push(name);
      for (const T of ['dark', 'light']) {
        for (const R of ['l', 'd']) {
          const o = mapColor(T, R, cls, r, g, b, a);
          if (o) defs[T + '|' + R][name] = cssRgba(o);
        }
      }
    }
    // переменные наследуются: там, где цвет не меняется, их надо явно сбросить,
    // иначе внутрь «тёмной» поверхности протечёт палитра внешней «светлой»
    if (usesPI) {
      names.push('--kt-pi-d', '--kt-pi-l');
      defs['dark|l']['--kt-pi-d'] = 'invert(1)';
      defs['light|d']['--kt-pi-l'] = 'invert(1)';
    }
    if (usesInv) {
      names.push('--kt-inv');
      defs['dark|l']['--kt-inv'] = 'none';
      defs['light|d']['--kt-inv'] = 'none';
    }
    let css = '';
    for (const T of ['dark', 'light']) {
      for (const R of ['l', 'd']) {
        const d = defs[T + '|' + R];
        const body = names.map((n) => `${n}:${d[n] || 'initial'}`).join(';');
        if (!body) continue;
        const pre = `html.kt-${T}:not(.kt-off)`;
        css += `${pre} [data-kt="${R}"],${pre}[data-kt="${R}"]{${body}}\n`;
      }
    }
    if (names.length) css += `html [data-kt="c"],html [data-kt="k"]{${names.map((n) => n + ':initial').join(';')}}\n`;
    palStyle.textContent = css;
  }
