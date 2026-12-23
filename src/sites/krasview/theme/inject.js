//! вставка стилей и защита фона

    // Добавляем префикс html[data-kvt] ко всем селекторам (чтобы стили шли выше
    // правил сайта, даже если стили сайта подгрузились позже). Правила,
    // начинающиеся с «html», остаются как есть.
    function scope(css) {
      return css
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/([^{}]+)\{/g, (m, sel) => {
          const t = sel.trim();
          if (t[0] === '@') return m;
          return sel.split(',').map((s) => {
            s = s.trim();
            return s.startsWith('html') ? s : 'html[data-kvt] ' + s;
          }).join(',') + '{';
        });
    }

    // Стиль вставляем сами и синхронно, самым первым ребёнком <html> (GM_addStyle из песочницы
    // может уйти через мост и опоздать к первой отрисовке). GM_addStyle — запасной путь.
    const styleEl = document.createElement('style');
    styleEl.id = 'kvt-style';
    styleEl.textContent = scope(CSS);
    html.prepend(styleEl);
    if (!styleEl.sheet) GM_addStyle(scope(CSS));

    // Страховка: фон html и body задаём ещё и инлайн с !important и следим, чтобы никто (скрипты сайта,
    // «скины» рекламы) его не перебил. Без этого body остаётся синим #596c84.
    const BG = 'var(--kv-bg)';
    function pin(el) {
      if (!el || el.__kvtPinned) return;
      el.__kvtPinned = true;
      const set = () => {
        const st = el.style;
        if (st.getPropertyValue('background') !== BG || st.getPropertyPriority('background') !== 'important') {
          st.setProperty('background', BG, 'important');
        }
      };
      set();
      new MutationObserver(set).observe(el, { attributes: true, attributeFilter: ['style'] });
    }
    pin(html);
    if (document.body) pin(document.body);
    else {
      const bodyWatch = new MutationObserver(() => { if (document.body) { bodyWatch.disconnect(); pin(document.body); } });
      bodyWatch.observe(html, { childList: true });
    }
