//! таблицы стилей сайта: найти, скачать без CORS, перекрасить
  // ======================================================================
  // Таблицы стилей
  // ======================================================================
  let pendingSheets = 0;
  let scanTimer = 0, fullScanNeeded = true;
  const ownNode = (n) => n.id === 'kt-base' || n.id === 'kt-palette' || n.id === 'kt-clean-css' || (n.id && n.id.startsWith('rikilucy7')) || n.hasAttribute('data-kt-copy');

  // Сначала собираем переменные :root со всех таблиц, потом красим (порядок загрузки таблиц случаен)
  const toRewrite = [];
  const foreignQueue = [];   // скачанные таблицы без CORS: { link, url, cs, rv }
  function afterSheet() {
    // пока <body> не начался, не все <link> шапки ещё разобраны: красить рано (переменные :root могут оказаться в следующей таблице)
    if (pendingSheets === 0 && document.body && (toRewrite.length || foreignQueue.length)) {
      while (toRewrite.length) rewriteRules(toRewrite.shift().cssRules);
      // скачанные таблицы красим тоже только когда известны переменные :root из всех таблиц
      while (foreignQueue.length) {
        const f = foreignQueue.shift();
        rewriteRules(f.cs.cssRules);
        const css = Array.from(f.cs.cssRules).map((r) => r.cssText).join('\n');
        cachePut(f.url, { at: Date.now(), css, rv: [...f.rv] });
        installCopy(f.link, css);
      }
    }
    if (document.body && retryRules.size && rootVars.size !== retryRootSize) { retryRootSize = rootVars.size; retryUnresolved(); }
    if (paletteDirty) buildPalette();
    fullScanNeeded = true;
    // пока страница скрыта (kt-pending), каждая лишняя миллисекунда задерживает первую отрисовку
    scheduleScan(DOC.classList.contains('kt-pending') ? 0 : 60);
  }
  let retryRootSize = -1;

  function processSheetInPlace(sheet) {
    try {
      collectRootVars(sheet.cssRules);
      toRewrite.push(sheet);
      return true;
    } catch (e) {
      return false;   // SecurityError — таблица с чужого домена без CORS
    }
  }

  const CACHE_KEY = (u) => 'css3:' + u;   // css3: в копиях css2: были испорчены ссылки внутри svg из data: (их удаляем)
  // Адреса прокси (clstorage.net, им Яндекс раздаёт стили при блокировщике) со временем меняются, а копии большие
  // (до 1,5 МБ) и Violentmonkey передаёт все значения в скрипт на каждой странице: держим только свежие.
  // На одной старой странице бывает 12 чужих таблиц, на разных типах страниц около 18: предел с запасом.
  const CACHE_MAX = 6e6, CACHE_COUNT = 40, CACHE_AGE = 14 * 864e5;
  function cachePut(url, value) {
    GM_setValue(CACHE_KEY(url), value);
    let size = 0, n = 0;
    GM_listValues().filter((k) => k.startsWith('css2:')).forEach((k) => GM_deleteValue(k));
    GM_listValues().filter((k) => k.startsWith('css3:'))
      .map((k) => { const v = GM_getValue(k); return { k, at: (v && v.at) || 0, size: (v && v.css && v.css.length) || 0 }; })
      .sort((a, b) => b.at - a.at)
      .forEach((e) => {
        if (Date.now() - e.at > CACHE_AGE) { GM_deleteValue(e.k); return; }
        size += e.size;
        if (++n > 1 && (size > CACHE_MAX || n > CACHE_COUNT)) GM_deleteValue(e.k);
      });
  }
  // url(…) разбираем целиком, вместе с кавычками: внутри data:-картинок свои url(%23id), трогать их нельзя
  const absolutizeUrls = (text, base) =>
    text.replace(/url\(\s*(?:"((?:\\[\s\S]|[^"\\])*)"|'((?:\\[\s\S]|[^'\\])*)'|([^)'"\s]+))\s*\)/gi, (m, d, q, bare) => {
      const u = d !== undefined ? d : q !== undefined ? q : bare;
      if (!u || /^(data:|https?:|\/\/|#|%23)/i.test(u)) return m;
      try { return `url("${new URL(u, base).href}")`; } catch (e) { return m; }
    });

  function parseForeign(text, href) {
    const cs = new CSSStyleSheet();
    cs.replaceSync(absolutizeUrls(text, href));
    const rv = new Map();
    collectRootVars(cs.cssRules, rv);
    for (const [k, v] of rv) rootVars.set(k, v);
    return { cs, rv };
  }
  // для фонового обновления кэша: к этому моменту переменные всех таблиц уже известны
  function processCssText(text, href) {
    const { cs, rv } = parseForeign(text, href);
    rewriteRules(cs.cssRules);
    return { css: Array.from(cs.cssRules).map((r) => r.cssText).join('\n'), rv: [...rv] };
  }

  function installCopy(link, css) {
    const st = document.createElement('style');
    st.setAttribute('data-kt-copy', '');
    st.textContent = css;
    link.after(st);
    link.disabled = true;
    return st;
  }

  // при блокировщике Яндекс отдаёт стили через этот прокси (без CORS)
  const PROXY = 'https://kinopoisk-ru.clstorage.net/';
  // Violentmonkey 2.50.0 не сверяет @connect после переадресации, поэтому конечный адрес проверяем сами
  const trustedFinal = (u) => /^https:\/\/([a-z0-9.-]+\.)?(yastatic\.net|yandex\.net|kinopoisk\.ru)\//.test(u || '') || String(u || '').startsWith(PROXY);
  // только настоящая таблица стилей: страница проверки Яндекса с кодом 200 не должна лечь в кэш
  const isCss = (r) => r.status >= 200 && r.status < 300 && trustedFinal(r.finalUrl) && /^content-type:\s*text\/css/im.test(r.responseHeaders);
  // base — конечный адрес после переадресации: от него разворачиваются относительные url()
  function request(url, anonymous) {
    return new Promise((resolve, reject) => {
      GM_xmlhttpRequest({
        method: 'GET', url, anonymous,
        onload: (r) => (isCss(r) ? resolve({ text: r.responseText, base: r.finalUrl }) : reject(new Error('http ' + r.status))),
        onerror: () => reject(new Error('net')),
        ontimeout: () => reject(new Error('timeout')),
      });
    });
  }
  // cookie стилям обычно не нужны; если без них не отдали (прокси это может), один раз повторяем обычным запросом
  const fetchText = (url) => request(url, true).catch(() => request(url, false));

  // из готовой (кэшированной) копии вспоминаем, какие переменные палитры в ней используются
  function restoreTokens(css) {
    const re = /var\(--kt-([fb])-([0-9a-f]{8})/g;
    let m;
    while ((m = re.exec(css))) usedTokens.add(m[1] + '|' + m[2]);
    if (css.indexOf('--kt-pi-') >= 0) usesPI = true;
    if (css.indexOf('--kt-inv') >= 0) usesInv = true;
    paletteDirty = true;
  }

  // таблица без CORS: скачиваем, красим (когда загрузятся все таблицы), подключаем копией и кладём в кэш
  function handleForeignLink(link) {
    link.__ktForeign = true;
    const url = link.href;
    const cached = GM_getValue(CACHE_KEY(url));
    if (cached && cached.css) {
      restoreTokens(cached.css);   // без этого палитра не знает цветов из кэшированной копии и страница остаётся светлой
      if (cached.rv) for (const [k, v] of cached.rv) rootVars.set(k, v);
      const st = installCopy(link, cached.css);
      afterSheet();
      // у кэша один суточный срок — потом тихо обновим
      if (Date.now() - cached.at > 864e5) refresh(link, url, st);
      return;
    }
    pendingSheets++;
    link.disabled = true;   // на время загрузки, чтобы не мигала нестилизованная копия
    fetchText(url).then(({ text, base }) => {
      const { cs, rv } = parseForeign(text, base);
      foreignQueue.push({ link, url, cs, rv });
    }).catch(() => { link.disabled = false; }).finally(() => { pendingSheets--; afterSheet(); });
  }
  function refresh(link, url, st) {
    fetchText(url).then(({ text, base }) => {
      const { css, rv } = processCssText(text, base);
      cachePut(url, { at: Date.now(), css, rv });
      if (st.isConnected && st.textContent !== css) { st.textContent = css; afterSheet(); }
    }).catch(() => {});
  }

  function handleLink(link) {
    if (!link.href || !/stylesheet/i.test(link.rel) || ownNode(link)) return;
    if (link.__kt) {
      // Next.js при смене страницы переставляет <link>/<style>: браузер создаёт новую таблицу из исходного текста,
      // и наши правки (var(--kt-…)) пропадают. Узнаём по смене объекта таблицы и красим заново.
      if (link.__ktForeign) return;
      if (link.sheet && link.sheet !== link.__ktSheet) { if (!processSheetInPlace(link.sheet)) return; link.__ktSheet = link.sheet; afterSheet(); }
      else if (!link.sheet && !link.__ktWait) {
        link.__ktWait = true;
        link.addEventListener('load', () => {
          link.__ktWait = false;
          if (link.sheet && link.sheet !== link.__ktSheet && processSheetInPlace(link.sheet)) { link.__ktSheet = link.sheet; afterSheet(); }
        }, { once: true });
      }
      return;
    }
    link.__kt = true;
    let cross = true;
    try { cross = new URL(link.href).origin !== location.origin; } catch (e) { return; }
    if (cross && link.crossOrigin === null) { handleForeignLink(link); return; }
    // своя таблица или чужая с CORS: правим правила на месте, когда загрузится
    const finish = () => {
      if (link.sheet && !processSheetInPlace(link.sheet)) handleForeignLink(link);   // CORS не сработал
      else link.__ktSheet = link.sheet;
      afterSheet();
    };
    if (link.sheet) { finish(); return; }
    pendingSheets++;
    // таблица, которая так и не сообщила о загрузке (alternate, расширение/блокировщик), не должна навсегда останавливать тему
    let settled = false;
    const release1 = () => { if (!settled) { settled = true; clearTimeout(guard); pendingSheets--; } };
    const guard = setTimeout(() => { release1(); afterSheet(); }, 5000);
    link.addEventListener('load', () => { release1(); finish(); }, { once: true });   // опоздавшая таблица всё равно будет обработана
    link.addEventListener('error', () => { release1(); afterSheet(); }, { once: true });
  }

  function handleStyle(st, force) {
    if (ownNode(st)) return;
    // та же <style>, но таблица уже другая (элемент переставили при смене страницы) — красим заново
    if (st.__kt && !force && (!st.sheet || st.sheet === st.__ktSheet)) return;
    st.__kt = true;
    const run = () => { if (st.sheet && (force || st.sheet !== st.__ktSheet) && processSheetInPlace(st.sheet)) { st.__ktSheet = st.sheet; afterSheet(); } };
    if (st.sheet) run(); else queueMicrotask(run);
  }
