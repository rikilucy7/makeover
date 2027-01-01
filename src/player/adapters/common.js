//! общее для адаптеров сайтов: хранилище страницы, «вернуть родной плеер», стили, спрятанная шапка фильма
  const siteStore = (area, key, value) => {
    try {
      if (value === undefined) return window[area].getItem(key);
      window[area].setItem(key, value);
    } catch (e) { /* хранилище закрыто */ }
    return null;
  };
  const nativeKey = (path) => 'up-native:' + path;   // «вернуть родной плеер» на этой странице
  const nativeChosen = (path = location.pathname) => !!siteStore('sessionStorage', nativeKey(path));
  const SITE_FALLBACK = {
    label: 'Вернуть родной плеер',
    run() { siteStore('sessionStorage', nativeKey(location.pathname), '1'); location.reload(); },
  };
  const addStyle = (css) => {
    const node = document.createElement('style');
    node.textContent = css;
    (document.head || document.documentElement).appendChild(node);
    return node;
  };
  // «Обложка: авто» идёт за темой сайта, а где он молчит, за системной; когда ответ меняется, плеер перерисует обложку
  const pageScheme = (read, attributes) => {
    const system = matchMedia('(prefers-color-scheme: light)');
    return {
      scheme: () => read() || (system.matches ? 'light' : 'dark'),
      onSchemeChange(changed) {
        const observer = new MutationObserver(changed);
        observer.observe(document.documentElement, { attributeFilter: attributes });
        system.addEventListener('change', changed);
        return () => { observer.disconnect(); system.removeEventListener('change', changed); };
      },
    };
  };
  const plain = (n) => (n ? n.textContent.replace(/\s+/g, ' ').trim() : '');
  // то, что уехало на плеер, остаётся в документе (его читают другие скрипты), но не видно
  const UNSEEN = '{position:absolute!important;width:1px!important;height:1px!important;min-height:0!important;margin:-1px!important;'
    + 'padding:0!important;border:0!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important}';
