//! лист «Кладбище» (поверх любой страницы + #riki-graveyard, общий код sheets.js) и вход из меню под аватаркой. Названия только текстом
  // ---------- страница «Кладбище» ----------
  function graveItem(id, x) {
    const item = el('div', 'kpr-grave-item'), a = el('a', 'kp-poster'), pic = el('span', 'kp-poster-img'), meta = el('span', 'kp-poster-meta'), back = el('button', 'btn btn-secondary btn-sm', 'Вернуть');
    a.href = /*@addr kp.view*/ + encodeURIComponent(id);
    let src = '';
    try { const u = new URL(x.poster, location.href); if (x.poster && /^https?:$/.test(u.protocol)) src = u.href; } catch (e) { /* без постера */ }
    if (src) { const img = el('img'); img.loading = 'lazy'; img.alt = ''; img.src = src; pic.appendChild(img); }
    meta.append(el('span', 'kp-poster-title', String(x.title || 'Без названия')), el('span', 'kp-poster-sub', String(x.sub || '')));
    for (const line of meta.children) if (line.textContent) line.title = line.textContent;   // строка обрезается
    a.append(pic, meta);
    back.type = 'button';
    back.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      writeDead(id, null);
      drawGrave();
    });
    item.append(a, back);
    item.dataset.q = (String(x.title || '') + ' ' + String(x.sub || '')).toLowerCase().replace(/ё/g, 'е');
    return item;
  }

  // список заново; поле поиска остаётся на месте
  function drawGrave() {
    const page = sheet;
    if (!page) return;
    const grid = page.querySelector('.kp-grid'), none = page.querySelector('.kp-empty'), count = page.querySelector('.kp-count');
    const q = page.querySelector('input').value.trim().toLowerCase().replace(/ё/g, 'е');
    const list = [...dead].sort((a, b) => b[1].t - a[1].t);
    grid.textContent = '';
    for (const [id, x] of list) {
      const item = graveItem(id, x);
      if (!q || item.dataset.q.includes(q)) grid.appendChild(item);
    }
    count.textContent = String(list.length);
    none.hidden = !!grid.children.length;
    none.textContent = list.length ? 'Ничего не нашлось.' : 'Здесь пусто. Кнопка «Неинтересно» на постере отправляет фильм сюда.';
  }

  let sheet = null;   // содержимое листа строится один раз: поиск и постеры не перерисовываются зря
  function makeGrave() {
    const host = el('div', 'kp-main'), page = el('div', 'kp-page kp-page--wide'), head = el('div', 'kp-page-head'), group = el('div', 'kp-title-group'), search = el('input', 'form-control kpr-grave-search'), h1 = el('h1', '', 'Кладбище');
    host.id = 'kpr-graveyard';
    h1.tabIndex = -1;
    group.append(h1, el('span', 'kp-count'));
    search.type = 'search';
    search.placeholder = 'Поиск по названию';
    search.setAttribute('aria-label', 'Поиск по названию');
    search.addEventListener('input', drawGrave);
    head.append(group, search);
    page.append(head, el('div', 'kp-empty'), el('div', 'kp-grid'));
    host.appendChild(page);
    return host;
  }

  // пункт под аватаркой, над «Выходом»
  function menuItem() {
    const av = document.querySelector('.kp-avatar'), menu = av && av.parentElement.querySelector('.dropdown-menu');
    if (!menu) return;
    let li = menu.querySelector('li[data-kpr-grave]');
    if (!buryOn) { if (li) li.remove(); return; }
    if (li) return;
    li = el('li');
    li.setAttribute('data-kpr-grave', '');
    const a = el('a', 'dropdown-item kpr-grave-link');
    a.href = GRAVE_HASH;
    R.sheets.link(a, GRAVE_HASH);
    a.append(R.icon('grave'), el('span', '', 'Кладбище'));
    li.appendChild(a);
    const last = [...menu.children].filter((x) => x.querySelector(':scope > hr, :scope > .dropdown-divider')).pop();
    menu.insertBefore(li, last || null);
  }

  function startGrave() {
    R.sheets.add({
      hash: GRAVE_HASH, title: 'Кладбище', enabled: () => buryOn,
      node: () => (sheet || (sheet = makeGrave())), draw: drawGrave, heading: () => sheet.querySelector('h1'),
    });
    // после menu.js: он достраивает меню на DOMContentLoaded
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', menuItem, { once: true }); else menuItem();
    window.addEventListener('hashchange', () => { rescan(); filmButton(); });
    document.addEventListener('kp-softnav:load', menuItem);
    R.on('bury', () => { menuItem(); R.sheets.check(); });
  }
