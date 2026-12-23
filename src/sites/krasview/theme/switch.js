//! переключение темы, шапка и подвал, меню
    // ======================================================================
    // Применение темы
    // ======================================================================
    const isDark = () => mode === 'dark' || (mode === 'auto' && sysDark.matches);

    function apply(animate) {
      if (animate) {
        html.classList.add('kvt-anim');
        setTimeout(() => html.classList.remove('kvt-anim'), 400);
      }
      html.setAttribute('data-kvt', isDark() ? 'dark' : 'light');
      html.setAttribute('data-kvt-mode', mode);
      updateButton();
    }

    function setMode(m, animate) {
      if (!MODES.includes(m)) return;
      mode = m;
      GM_setValue(KEY, mode);
      apply(animate !== false);
    }

    const cycle = () => setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]);

    // сразу, до первой отрисовки: никакой вспышки не той темы
    apply(false);

    // шапка (#user-bar) и подвал скрыты; в них только логин, «отключить рекламу» и справочные ссылки
    let chromeHidden = GM_getValue('hideChrome', true) !== false;
    const applyChrome = () => html.setAttribute('data-kvt-chrome', chromeHidden ? 'hidden' : 'shown');
    applyChrome();

    sysDark.addEventListener('change', () => { if (mode === 'auto') apply(true); });

    // выбор, сделанный в другой вкладке или на другом домене
    if (typeof GM_addValueChangeListener === 'function') {
      GM_addValueChangeListener(KEY, (name, oldVal, newVal, remote) => {
        if (remote && MODES.includes(newVal) && newVal !== mode) { mode = newVal; apply(true); }
      });
    }

    // меню Violentmonkey
    GM_registerMenuCommand('Тема: Авто (как в системе)', () => setMode('auto'));
    GM_registerMenuCommand('Тема: Тёмная', () => setMode('dark'));
    GM_registerMenuCommand('Тема: Светлая', () => setMode('light'));
    GM_registerMenuCommand('Тема: переключить по кругу', cycle);
    GM_registerMenuCommand('Шапка и подвал сайта: показать / скрыть', () => {
      chromeHidden = !chromeHidden;
      GM_setValue('hideChrome', chromeHidden);
      applyChrome();
    });
