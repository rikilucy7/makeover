//! пункты бокового меню: что скрыть (настройка menu.hidden), какие пункты есть на сайте (ключ items, из него страница настроек строит список) и убранное под аватаркой
(function () {
  'use strict';

  const NAV = '.kp-sidebar .kp-nav';
  // имя в адресе «Я смотрю» у каждого своё: ключ без него, имя нигде не сохраняется
  const norm = (k) => k.replace(/^\/watchlist\/.*/, '/watchlist');
  // прежний ключ внешней ссылки был путём, один на обе
  const fix = (list) => [...new Set(list.flatMap((k) => (k.startsWith('ext:/') ? ['ext:Спидтест', 'ext:Статус сайта'] : [norm(k)])))];
  let hidden = new Set(fix(R.val('menu.hidden')));
  (function migrate() {   // прежние версии записали адрес с именем и внешние ссылки путём
    const at = 'riki:i:kinopub-redesign/menu.hidden', x = R.rawGet(at);
    if (x && Array.isArray(x.v) && x.v.some((k) => k !== norm(k) || k.startsWith('ext:/'))) R.rawSet(at, { v: fix(x.v), t: x.t + 1 });
  })();

  GM_addStyle('.kp-sidebar .kp-nav [data-kpr-off]{display:none!important}.kp-sidebar .kp-nav .kp-nav-title[data-kpr-top]::after{display:none!important}');

  function urlOf(a) {
    const raw = a.getAttribute('href') || '';
    if (!raw || raw[0] === '#' || /^javascript:/i.test(raw)) return null;
    try { return new URL(raw, location.href); } catch (e) { return null; }
  }
  const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  const nameOf = (a) => text(a.querySelector('span:not(.kp-badge):not(.badge)')) || text(a) || a.title || a.getAttribute('aria-label') || '';
  // ключ пункта: путь без домена (адрес зеркала не сохраняется нигде), у внешней ссылки название; '' = не пункт-страница
  function keyOf(a) {
    const u = urlOf(a);
    if (!u) return '';
    if (u.host !== location.host) return 'ext:' + nameOf(a);
    if (/^#riki-/.test(u.hash)) return u.hash;   // наши листы поверх страницы: не путать с пунктом этой страницы
    const q = u.search.includes(location.hostname) ? '' : u.search;   // «вернуться на …» с адресом внутри
    return norm((u.pathname.replace(/\/+$/, '') || '/') + q);
  }
  const isHidden = (a) => hidden.has(keyOf(a));
  // ссылки, заголовки групп и черты по порядку; наша кнопка «держать открытым» не пункт
  const parts = (nav) => [...nav.querySelectorAll('a[href], .kp-nav-title, hr')].filter((e) => !e.closest('.ks-pin-wrap'));

  // скрытые ссылки и заголовки, под которыми не осталось видимых
  function apply(nav) {
    let seps = [], links = false, shown = false, first = null;
    const flush = () => {
      const off = links && !shown;
      for (const s of seps) { s.toggleAttribute('data-kpr-off', off); s.removeAttribute('data-kpr-top'); if (!off && !first) first = s; }
    };
    for (const e of parts(nav)) {
      if (e.tagName === 'A') {
        const off = isHidden(e);
        e.toggleAttribute('data-kpr-off', off);
        links = true;
        if (!off) { if (!shown) { shown = true; flush(); } first = first || e; }
      } else {
        if (links) { if (!shown) flush(); seps = []; links = shown = false; }
        seps.push(e);
      }
    }
    if (!shown) flush();
    // черта над первым видимым заголовком в узком меню не нужна
    if (first && first.tagName !== 'A') first.setAttribute('data-kpr-top', '');
  }

  // запомнить увиденные пункты; пропавший с сайта остаётся в списке, только пока скрыт
  function remember(nav) {
    const now = [], seen = new Set();
    let group = '';
    for (const e of parts(nav)) {
      if (e.tagName !== 'A') { group = e.tagName === 'HR' ? '' : text(e); continue; }
      const k = keyOf(e), n = nameOf(e);
      if (k && n && !seen.has(k)) { seen.add(k); now.push([k, n, group]); }
    }
    if (!now.length) return;
    let old = GM_getValue('items', []);
    old = Array.isArray(old) ? old.map((o) => [norm(String(o[0])), o[1], o[2]]).filter((o) => !o[0].startsWith('ext:/')) : [];
    old.forEach((o, i) => { if (hidden.has(o[0]) && !seen.has(o[0])) now.splice(Math.min(i, now.length), 0, o); });
    if (JSON.stringify(now) !== JSON.stringify(GM_getValue('items', []))) GM_setValue('items', now);
  }

  // ---- убранное из меню: под аватаркой ----------------------------------------------------------------------------
  // Названия, значки, адреса и счётчик берутся из ссылок сайта. Порядок здесь: куда и после чего
  const DIRECT = ['/donate', '/plugin', '/kinoblog'];
  const GROUPS = [
    { name: 'Библиотека', icon: 'bi-collection-play', order: ['/watchlist', '/media/new-serial-episodes', '/concert', '/documovie', '/docuserial', '/tvshow', '/sport'] },
    { name: 'Контакты', icon: 'bi-chat-dots', order: ['/contact', '/telegram'] },
  ];
  const contact = (k) => k.startsWith('ext:') || GROUPS[1].order.includes(k);
  const open = new Set();
  let avatarOn = R.val('avatar'), drawn = '';

  GM_addStyle('.dropdown-menu[data-kpr-avm]{max-height:calc(100vh - 72px);overflow-y:auto;overscroll-behavior:contain}'
    + '.dropdown-item[data-kpr-row]{display:flex;align-items:center}.dropdown-item[data-kpr-row]>span{margin-right:auto;padding-right:.75em}'
    + '.kpr-chev{transition:transform var(--rk-t-fast)}[aria-expanded=true]>.kpr-chev{transform:rotate(180deg)}'
    + '.kpr-sub{list-style:none;margin:0;padding:0}.kpr-sub .dropdown-item{padding-left:2.2rem}'
    + '.kpr-note{padding:.2rem 1rem .45rem 2.2rem;max-width:17rem;font-size:var(--rk-fs-xs);line-height:1.35;white-space:normal;opacity:.65}.kpr-note a{color:inherit;text-decoration:underline}');

  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };
  const icon = (i) => { const e = i ? i.cloneNode(false) : el('i', 'bi bi-dot'); e.classList.add('me-2'); return e; };
  const rank = (list, k) => (list.indexOf(k) + 1) || list.length + 1;

  function link(x) {
    const li = el('li'), a = el('a', 'dropdown-item' + (x.here ? ' active' : ''));
    li.setAttribute('data-kpr-av', '');
    a.setAttribute('data-kpr-row', '');
    a.setAttribute('href', x.href);
    if (x.here) a.setAttribute('aria-current', 'page');
    if (x.ext) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    a.append(icon(x.icon), el('span', '', x.name));
    if (x.badge) a.append(el('b', 'kp-badge', x.badge));
    li.append(a);
    return li;
  }

  function group(g, list) {
    const li = el('li'), b = el('button', 'dropdown-item'), sub = el('ul', 'kpr-sub'), note = el('li', 'kpr-note'), to = el('a', '', 'в\u00a0настройках');
    li.setAttribute('data-kpr-av', '');
    b.type = 'button';
    b.setAttribute('data-kpr-row', '');
    const show = () => { sub.hidden = note.hidden = !open.has(g.name); b.setAttribute('aria-expanded', String(open.has(g.name))); };
    b.append(icon(el('i', 'bi ' + g.icon)), el('span', '', g.name), el('i', 'bi bi-chevron-down kpr-chev'));
    // щелчок не должен доходить до Bootstrap: он закрыл бы меню
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (!open.delete(g.name)) open.add(g.name); show(); note.hidden = sub.hidden; });
    to.href = R.url + '#riki/kinopub-redesign/menu';
    to.target = '_blank';
    to.rel = 'noopener';
    note.append('Вернуть в меню слева можно ', to);
    sub.append(...list.map(link));
    li.append(b, sub);
    sub.append(note);
    show();
    return li;
  }

  function avatar() {
    const a = document.querySelector('.kp-avatar'), menu = a && a.parentElement.querySelector('.dropdown-menu'), nav = document.querySelector(NAV);
    if (!menu) return;
    const items = [];
    if (avatarOn && nav) {
      const own = new Set([...menu.querySelectorAll('a[href]')].filter((x) => !x.closest('[data-kpr-av]')).map(keyOf));
      for (const x of nav.querySelectorAll('a[href]')) {
        const k = keyOf(x), name = nameOf(x), u = urlOf(x);
        if (!k || !name || own.has(k) || !isHidden(x) || items.some((y) => y.k === k)) continue;
        items.push({ k, name, href: x.getAttribute('href'), ext: u.host !== location.host, icon: x.querySelector('i'), badge: text(x.querySelector('.kp-badge, .badge')),
          here: u.host === location.host && u.pathname.replace(/\/+$/, '') === location.pathname.replace(/\/+$/, '') });
      }
    }
    const sign = JSON.stringify(items.map((x) => [x.k, x.name, x.href, x.badge, x.here]));
    if (sign === drawn && (menu.querySelector('[data-kpr-av]') || !items.length)) return;
    drawn = sign;
    for (const e of menu.querySelectorAll(':scope > [data-kpr-av]')) e.remove();
    menu.toggleAttribute('data-kpr-avm', !!items.length);
    if (!items.length) return;
    const sort = (list, order) => list.sort((x, y) => rank(order, x.k) - rank(order, y.k));
    const direct = sort(items.filter((x) => DIRECT.includes(x.k)), DIRECT).map(link);
    const rest = items.filter((x) => !DIRECT.includes(x.k));
    const groups = [[GROUPS[0], rest.filter((x) => !contact(x.k))], [GROUPS[1], rest.filter((x) => contact(x.k))]]
      .filter(([, list]) => list.length).map(([g, list]) => group(g, sort(list, g.order)));
    // после «Подарочных карт»; на другой разметке перед последней чертой (над «Выходом»)
    const row = (path) => [...menu.querySelectorAll(':scope > li')].find((li) => { const x = li.querySelector(':scope > a[href]'); return x && keyOf(x) === path; });
    const after = row('/prepay') || row('/payment');
    const last = [...menu.querySelectorAll(':scope > li')].filter((li) => li.querySelector(':scope > hr')).pop() || null;
    let at = after ? after.nextSibling : last;
    for (const e of direct) menu.insertBefore(e, at);
    if (groups.length) {
      const line = el('li'), hr = el('hr', 'dropdown-divider');
      line.setAttribute('data-kpr-av', '');
      line.append(hr);
      for (const e of [line, ...groups]) menu.insertBefore(e, at);
    }
  }

  const find = () => document.querySelector(NAV);
  const update = () => { const nav = find(); if (nav) apply(nav); };

  // пока страница разбирается, помечаем пункты до первой отрисовки
  const early = new MutationObserver(update);
  function ready() {
    early.disconnect();
    const nav = find();
    if (!nav) return;
    const all = () => { apply(nav); remember(nav); avatar(); };
    all();
    new MutationObserver(all).observe(nav, { childList: true, subtree: true, characterData: true });
  }
  if (document.readyState === 'loading') {
    early.observe(document, { childList: true, subtree: true });
    update();
    document.addEventListener('DOMContentLoaded', ready, { once: true });
  } else ready();

  document.addEventListener('kp-softnav:load', () => { update(); avatar(); });
  R.on('menu.hidden', (v) => { hidden = new Set(fix(v)); update(); avatar(); });
  R.on('avatar', (v) => { avatarOn = v; drawn = ''; avatar(); });
})();
