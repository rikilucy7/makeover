//! «Посмотреть позже» на постере и на странице фильма: фильм или сериал ложится в папку закладок самого Kinopub.
//! Запоминается номер папки (переименование ничего не ломает), название только для подписи; всё отдельно на аккаунт.
//! POST /favorites/change — переключатель, поэтому перед добавлением всегда свежая страница фильма: там и галочка, и список папок.
//! Уже лежит — не переключаем. Убираем через /favorites/delete-item. Запросы идут очередью catalog-seen.js, задание со своим run.
//! Память 'later:<логин>' = { f, n, m: { фильм: [лежит 1 | 0, когда] } }: только то, что попалось на глаза; сам скрипт папки не обходит.
  const WL_TTL = 30 * 86400000, WL_MAX = 500, WL_NEW = 'Посмотреть позже';
  const WL_NAME = /^(посмотреть позже|смотреть позже|позже|буду смотреть)$/i;
  const WL_OFF = 'M7 4h10v16l-5-4-5 4zM12 7v5M9.5 9.5h5', WL_ON = 'M7 4h10v16l-5-4-5 4z';
  let watchLaterOn = R.val('later'), wlUser = null, wlMenu = null;
  const wlBorn = new WeakMap();   // пункт меню, карточка или страница папки -> когда получены их данные

  // ---------- хранилище ----------
  function wlAccount() {
    const a = document.querySelector('a[href^="/watchlist/"]'), m = a && /^\/watchlist\/([^/?#]{1,64})/.exec(a.getAttribute('href'));
    if (!m) return wlUser === null ? String(GM_getValue('later.user', '') || '') : wlUser;
    if (wlUser !== m[1]) { wlUser = m[1]; if (GM_getValue('later.user') !== wlUser) GM_setValue('later.user', wlUser); }
    return wlUser;
  }
  function wlRead() {
    const o = GM_getValue('later:' + wlAccount());
    return o && /^\d+$/.test(o.f) ? { f: String(o.f), n: String(o.n || ''), m: o.m && typeof o.m === 'object' ? o.m : {} } : null;
  }
  function wlSave(d) {
    const old = Date.now() - WL_TTL;
    d.m = Object.fromEntries(Object.entries(d.m).filter(([, v]) => v && v[1] > old).sort((a, b) => a[1][1] - b[1][1]).slice(-WL_MAX));
    GM_setValue('later:' + wlAccount(), d);
  }
  // другая папка — прежняя память не годится; то же самое под новым именем — годится
  function wlSetFolder(x) {
    const d = wlRead(), same = d && d.f === x.f;
    if (same && (!x.name || d.n === x.name)) return;
    wlSave({ f: x.f, n: x.name || (same ? d.n : WL_NEW), m: same ? d.m : {} });
    wlPaintAll();
  }
  function wlForget() {
    GM_setValue('later:' + wlAccount(), { f: '' });
    wlPaintAll();
  }
  function wlRemember(id, v) {
    const d = wlRead();
    if (!d) return;
    const old = d.m[id];
    if (old && old[0] === v && Date.now() - old[1] < 86400000) return;
    d.m[id] = [v, Date.now()];
    wlSave(d);
  }
  const wlMem = (id) => { const d = wlRead(), v = d && d.m[id]; return !!v && !!v[0] && Date.now() - v[1] < WL_TTL; };

  // ---------- что видно на сайте ----------
  const wlItems = (root, f, id) => root.querySelectorAll('[data-kp-fav' + (f ? '="' + f + '"' : '') + '][data-item-id="' + id + '"]');
  const wlState = (a) => (a.querySelector('.bi-check-square') ? 1 : a.querySelector('.bi-square') ? 0 : null);
  function wlCheck(a, v) {
    const i = a.querySelector('.bi-check-square, .bi-square');
    if (!i || i.classList.contains('bi-check-square') === !!v) return;
    i.classList.toggle('bi-check-square', !!v);
    i.classList.toggle('bi-square', !v);
  }
  // папки по карточкам на /favorites
  function wlList(root) {
    const out = new Map();
    for (const a of root.querySelectorAll('a[href*="/favorites/view?id="]')) {
      const f = (/[?&]id=(\d+)/.exec(a.getAttribute('href')) || [])[1];
      const name = textOf(a.querySelector('.kp-poster-title, .kp-item-row-name') || a);
      if (f && name && !out.has(f)) out.set(f, { f, name });
    }
    return [...out.values()];
  }
  async function wlFetch(path) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), KIND_WAIT);
    try {
      const r = await fetch(new URL(path, location.origin), { credentials: 'same-origin', signal: ctl.signal });
      if (!r.ok) throw new Error(path + ': ответ ' + r.status);
      return { doc: new DOMParser().parseFromString(await r.text(), 'text/html'), redirected: r.redirected };
    } finally { clearTimeout(t); }
  }
  // папки: из меню «В закладки» на странице фильма (с галочками), иначе из «Закладок» (без них)
  async function wlFolders(id) {
    if (id) {
      const out = new Map();
      for (const a of wlItems((await wlFetch('/item/view/' + id)).doc, '', id)) {
        const f = a.getAttribute('data-kp-fav');
        if (/^\d+$/.test(f) && !out.has(f)) out.set(f, { f, name: textOf(a), state: wlState(a) });
      }
      if (out.size) return [...out.values()];
    }
    const page = await wlFetch('/favorites');
    if (page.redirected) throw new Error('закладки: переадресация');
    return wlList(page.doc);
  }

  // ---------- действия ----------
  const wlKey = (id) => 'l:' + id;
  const wlBusy = (id) => !!busy(wlKey(id));
  function wlJob(id, run) {
    jobs.push({ id: wlKey(id), run });
    wlPaint(id);
    pump();
  }
  const wlTitle = (title) => (title ? '«' + title + '»' : 'Фильм');
  // на сайте стало так: память, родная галочка, наши кнопки
  function wlSet(id, v) {
    wlRemember(id, v);
    const d = wlRead();
    if (d) for (const a of wlItems(document, d.f, id)) wlCheck(a, v);
    wlPaint(id);
  }
  function wlFail(e, text) {
    console.warn('[Kinopub: каталог] «Посмотреть позже»:', e && e.message);
    toast(e && e.unknown ? 'Не удалось проверить, обновите страницу' : text);
  }
  const wlLost = (name) => { wlForget(); toast('Папки «' + name + '» на сайте больше нет. Выберите другую'); };

  function wlAdd(id, title) {
    if (wlBusy(id)) return;
    dropToast(wlKey(id));
    wlJob(id, async () => {
      let d = wlRead(), auto = false;
      try {
        const list = await wlFolders(id);
        if (!d) {
          const hit = list.filter((x) => WL_NAME.test(x.name));
          if (hit.length !== 1) { wlPick(id, title, list); return; }
          wlSetFolder(hit[0]);
          d = wlRead();
          auto = true;
        }
        const me = list.find((x) => x.f === d.f);
        if (!me) { wlLost(d.n); wlPick(id, title, list); return; }
        wlSetFolder(me);
        const name = me.name || d.n, had = me.state === 1;
        if (!had) {
          if (me.state !== 0) throw new Error('не видно, лежит ли фильм в папке');
          await sitePost('/favorites/change', { id: d.f, item_id: id });
        }
        wlSet(id, 1);
        // «Другая папка» у взятой молча: добавленное нами переезжает
        const other = auto && ['Другая папка', () => wlChange(id, title, had ? '' : d.f)];
        if (had) toast(wlTitle(title) + ' уже в «' + name + '»', null, other);
        else undos.set(wlKey(id), toast(wlTitle(title) + ' теперь в «' + name + '»', () => wlRemove(id, title), other));
      } catch (e) { wlFail(e, d ? 'Не получилось добавить в «' + d.n + '»' : 'Не удалось проверить'); }
    });
  }
  function wlRemove(id, title) {
    if (wlBusy(id) || !wlRead()) return;
    dropToast(wlKey(id));
    wlJob(id, async () => {
      const d = wlRead();
      if (!d) return;
      try {
        await sitePost('/favorites/delete-item', { favorites_id: d.f, item_id: id });
        wlSet(id, 0);
        undos.set(wlKey(id), toast(wlTitle(title) + ' убран из «' + d.n + '»', () => wlAdd(id, title)));
      } catch (e) {
        const list = await wlFolders('').catch(() => null);
        if (list && !list.some((x) => x.f === d.f)) { wlLost(d.n); wlPick(id, title, list); return; }
        wlFail(e, 'Не получилось убрать из «' + d.n + '»');
      }
    });
  }
  function wlCreate(id, title, from) {
    if (wlBusy(id)) return;
    wlJob(id, async () => {
      try {
        const r = await sitePost('/favorites/add', { title: WL_NEW, item_id: id });
        const f = (await r.text()).trim().replace(/^"|"$/g, '');
        if (!/^[1-9]\d*$/.test(f)) throw new Error('сайт не создал папку');
        wlSetFolder({ f, name: WL_NEW });
        wlSet(id, 1);
        if (from) await sitePost('/favorites/delete-item', { favorites_id: from, item_id: id });
        toast('Создана папка «' + WL_NEW + '», ' + wlTitle(title) + ' в ней');
      } catch (e) { wlFail(e, 'Не получилось создать папку'); }
    });
  }
  const wlToggle = (id, title) => { if (wlMem(id)) wlRemove(id, title); else wlAdd(id, title); };

  async function wlChange(id, title, from) {
    try { wlPick(id, title, await wlFolders(id), from); } catch (e) { wlFail(e, 'Не удалось получить список папок'); }
  }
  // из «Настроек оформления»
  R.laterPick = () => {
    if (!watchLaterOn) return 'Сначала включите кнопку «Посмотреть позже»';
    wlChange('', '', '');
    return 'Открываю список папок';
  };

  // ---------- меню выбора папки ----------
  function wlClose(back) {
    if (!wlMenu) return;
    const { box, opener } = wlMenu;
    wlMenu = null;
    box.remove();
    if (back && opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true });
  }
  // id пуст — из настроек: только выбрать. from — папка, откуда фильм переезжает
  function wlPick(id, title, list, from) {
    wlClose();
    const box = el('div', 'kpr-pick-box'), rows = el('div', 'kpr-pick-list'), d = wlRead();
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Папка для «Посмотреть позже»');
    box.append(el('b', '', 'Папка для «Посмотреть позже»'), rows);
    const item = (text, run, cls) => {
      const b = el('button', 'btn btn-secondary btn-sm' + (cls ? ' ' + cls : ''), text);
      b.type = 'button';
      b.addEventListener('click', (e) => { if (!e.isTrusted) return; wlClose(true); if (run) run(); });
      return b;
    };
    for (const x of list) {
      const b = item(x.name, () => {
        wlSetFolder(x);
        if (!id) { toast('«Посмотреть позже» теперь складывает в «' + x.name + '»'); return; }
        if (from && from !== x.f) wlLeave(id, title, from);
        else wlAdd(id, title);
      });
      if (d && d.f === x.f) b.setAttribute('aria-current', 'true');
      rows.append(b);
    }
    if (!id && !list.length) rows.append(el('span', '', 'Папок пока нет. Нажмите кнопку с закладкой на любом постере — скрипт предложит создать.'));
    if (id && !list.some((x) => x.name.toLowerCase() === WL_NEW.toLowerCase())) rows.append(item('Создать «' + WL_NEW + '»', () => wlCreate(id, title, from)));
    box.append(item('Отмена', null, 'kpr-pick-no'));
    wlMenu = { box, opener: document.activeElement };
    document.body.appendChild(box);
    box.querySelector('button').focus({ preventScroll: true });
  }
  // переезд: убрать из прежней и, когда очередь отпустит этот фильм, добавить в новую
  function wlLeave(id, title, from) {
    wlJob(id, async () => {
      try {
        await sitePost('/favorites/delete-item', { favorites_id: from, item_id: id });
        setTimeout(() => wlAdd(id, title), 0);
      } catch (e) { wlFail(e, 'Из прежней папки убрать не получилось'); }
    });
  }
  window.addEventListener('keydown', (e) => {
    if (!wlMenu) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); wlClose(true); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const all = [...wlMenu.box.querySelectorAll('button')], at = all.indexOf(document.activeElement);
    e.preventDefault();
    e.stopImmediatePropagation();
    all[(at + (e.key === 'ArrowDown' ? 1 : all.length - 1) + all.length) % all.length].focus();
  }, true);
  window.addEventListener('pointerdown', (e) => { if (wlMenu && !wlMenu.box.contains(e.target)) wlClose(); }, true);
  document.addEventListener('kp-softnav:before', () => wlClose());

  // ---------- пункт меню, значок на постере, кнопка на странице фильма ----------
  function wlSvg(on) {
    const s = graveIcon();
    s.firstChild.setAttribute('d', on ? WL_ON : WL_OFF);
    return s;
  }
  // пункт меню на этой карточке
  function wlDress(card) {
    const b = card.querySelector('.kpr-later');
    if (!b) return;
    const id = idOf(card), d = wlRead(), on = wlMem(id), wait = wlBusy(id), state = [id, +on, +wait, d ? d.n : ''].join();
    if (b.dataset.state === state) return;
    b.dataset.state = state;
    b.firstChild.firstChild.setAttribute('d', on ? WL_ON : WL_OFF);
    b.lastChild.textContent = d ? d.n : WL_NEW;
    b.classList.toggle('kpr-wait', wait);
    b.setAttribute('aria-busy', String(wait));
    b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'Убрать из «' + d.n + '»' : d ? 'Добавить в «' + d.n + '»' : WL_NEW;
    b.setAttribute('aria-label', b.title);
  }
  // тихий значок на постере: фильм лежит в папке
  function wlBadge(card) {
    const img = card.querySelector(ACT_POSTER);
    if (!img) return;
    const mine = img.querySelector('.kpr-lmark');
    if (!watchLaterOn || card.closest('#kpr-graveyard') || !wlMem(idOf(card))) { if (mine) mine.remove(); return; }
    const title = 'В папке «' + wlRead().n + '»';
    if (mine) { if (mine.title !== title) mine.title = title; return; }
    const s = el('span', 'kpr-lmark');
    s.title = title;
    s.appendChild(wlSvg(true));
    img.appendChild(s);
  }

  function wlFilm() {
    const id = filmId(), m = main();
    let b = m && m.querySelector('.kpr-lfilm');
    if (!m || !id || !watchLaterOn) { if (b) b.remove(); return; }
    if (!b) {
      const stack = m.querySelector('.kp-stack'), after = m.querySelector('.kp-head-orig') || m.querySelector('h1');
      if (!stack && !after) return;
      b = el('button', 'btn btn-secondary kpr-lfilm');
      b.type = 'button';
      b.addEventListener('click', (e) => { if (e.isTrusted && filmId()) wlToggle(filmId(), filmInfo().title); });
      const seenButton = stack && stack.querySelector(':scope > .kpr-wseen');
      if (seenButton) seenButton.after(b); else if (stack) stack.prepend(b); else after.after(b);
    }
    const d = wlRead(), on = wlMem(id), wait = wlBusy(id), state = [+on, +wait, d ? d.n : ''].join();
    if (b.dataset.state === state) return;
    b.dataset.state = state;
    b.textContent = '';
    b.append(wlSvg(on), document.createTextNode(on ? 'В папке «' + d.n + '»' : d ? d.n : WL_NEW));
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-busy', String(wait));
    b.title = on ? 'Убрать из «' + d.n + '»' : d ? 'Добавить в «' + d.n + '»' : '';
  }

  function wlPaint(id) {
    for (const c of cardsOf(id)) { wlDress(c); wlBadge(c); }
    actState();
    if (filmId() !== id) return;
    wlFilm();
    // пока идёт наш запрос, родной пункт той же папки не нажимают: это переключатель
    const d = wlRead(), wait = wlBusy(id);
    for (const a of d ? wlItems(document, d.f, id) : []) {
      if (wait && !a.classList.contains('disabled')) { a.classList.add('disabled'); a.dataset.kprLock = '1'; }
      else if (!wait && a.dataset.kprLock) { a.classList.remove('disabled'); delete a.dataset.kprLock; }
    }
  }
  function wlPaintAll() {
    for (const c of document.querySelectorAll(CARD)) if (idOf(c)) { wlDress(c); wlBadge(c); }
    wlFilm();
  }

  // ---------- что попалось на глаза ----------
  const wlAge = (node) => { if (!wlBorn.has(node)) wlBorn.set(node, initial ? docBorn : Date.now()); return wlBorn.get(node); };
  // свежая страница важнее памяти; копия старше нашей отметки — наоборот
  function wlSync() {
    const m = main(), d = wlRead();
    if (!m || !d) return;
    const id = filmId();
    if (id) {
      for (const a of wlItems(document, d.f, id)) {
        const at = wlAge(a), v = (wlRead() || d).m[id], s = wlState(a);
        if (v && at <= v[1]) wlCheck(a, v[0]);
        else if (s !== null) { wlSetFolder({ f: d.f, name: textOf(a) }); wlRemember(id, s); }
      }
    } else if (location.pathname === '/favorites') {
      const x = wlList(m).find((y) => y.f === d.f);
      if (x) wlSetFolder(x);
    } else if (location.pathname === '/favorites/view' && new URLSearchParams(location.search).get('id') === d.f && document.readyState !== 'loading') {
      const at = wlAge(m.firstElementChild || m), here = new Set(filmCards(m).map(idOf));
      if (!at) return;
      for (const x of here) if (!d.m[x] || d.m[x][1] < at) d.m[x] = [1, at];
      // без страниц видна вся папка: чего в ней нет, то убрано
      if (!m.querySelector('.pagination')) for (const [x, v] of Object.entries(d.m)) if (v[0] && v[1] < at && !here.has(x)) delete d.m[x];
      wlSave(d);
    }
  }
  // родное меню «В закладки» переключили на месте: сменилась галочка внутри пункта
  function wlNative(node) {
    const a = node.closest('[data-kp-fav][data-item-id]'), d = wlRead();
    if (!a || !d || a.getAttribute('data-kp-fav') !== d.f) return;
    const id = a.getAttribute('data-item-id'), s = wlState(a);
    if (s === null || !/^\d+$/.test(id) || (d.m[id] && !!d.m[id][0] === !!s)) return;
    wlRemember(id, s);
    wlPaint(id);
  }