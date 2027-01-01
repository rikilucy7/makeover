//! общее для адаптеров сайтов: хранилище страницы, «вернуть родной плеер», стили, спрятанная шапка фильма, факты о фильме
  /*@include ../../shared/imdb-id.js*/
  const imdbOnPage = () => rikiImdbId(document.querySelector('a[href*="imdb.com/title/tt"]')?.href) || undefined;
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
  // Факты о фильме из списков «название — значение» на странице
  const factOf = (list, name) => [...document.querySelectorAll(list + ' dt')].find((n) => plain(n) === name)?.nextElementSibling;
  // Строка «Страна» → коды ISO 3166: по ним плеер узнаёт язык оригинала. Названную, но незнакомую страну отдаём как ZZ:
  // иначе фильм сошёл бы за фильм неизвестной страны, а у такого английская дорожка считается оригиналом
  const COUNTRIES = [['RU', /росси/i], ['SU', /ссср/i], ['US', /сша/i], ['GB', /великобритани/i], ['AU', /австрали/i], ['CA', /канада/i],
    ['IE', /ирланди/i], ['NZ', /новая зеландия/i], ['ZA', /юар/i], ['FR', /франци/i], ['DE', /германи|фрг|гдр/i], ['AT', /австрия/i],
    ['ES', /испани/i], ['MX', /мексик/i], ['AR', /аргентин/i], ['CL', /чили/i], ['CO', /колумби/i], ['IT', /итали/i], ['JP', /япони/i],
    ['KR', /корея/i], ['CN', /китай/i], ['HK', /гонконг/i], ['TW', /тайвань/i], ['DK', /^дани[яи]/i], ['SE', /швеци/i], ['NO', /норвеги/i],
    ['PL', /польша/i], ['TR', /турци/i], ['IN', /инди[яи]/i], ['BR', /бразили/i], ['PT', /португали/i], ['UA', /украин/i], ['CZ', /чехи/i],
    ['FI', /финлянди/i], ['NL', /нидерланд/i], ['IR', /иран/i], ['TH', /таиланд/i], ['HU', /венгри/i], ['RO', /румыни/i], ['GR', /греци/i],
    ['IL', /израил/i], ['IS', /исланди/i], ['RS', /серби/i], ['HR', /хорвати/i], ['SK', /словаки/i], ['SI', /словени/i], ['BG', /болгари/i],
    ['EE', /эстони/i], ['LV', /латви/i], ['LT', /литва/i], ['KZ', /казахстан/i], ['GE', /грузи/i], ['AM', /армени/i], ['VN', /вьетнам/i],
    ['ID', /индонези/i]];
  function countriesIn(value) {
    if (!value) return undefined;
    // страны ссылками берём по одной: их общий текст может слипнуться
    const links = [...value.querySelectorAll('a')];
    const names = (links.length ? links.map(plain) : plain(value).split(/[,;/·|]+/)).map((s) => s.trim()).filter((s) => s.length > 1);
    const codes = [...new Set(names.map((name) => COUNTRIES.find(([, re]) => re.test(name))?.[0] ?? 'ZZ'))];
    return codes.length ? codes : undefined;
  }
  // то, что уехало на плеер, остаётся в документе (его читают другие скрипты), но не видно
  const UNSEEN = '{position:absolute!important;width:1px!important;height:1px!important;min-height:0!important;margin:-1px!important;'
    + 'padding:0!important;border:0!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important}';
