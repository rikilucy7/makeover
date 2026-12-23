//! активный фильтр по тегам
  // ----- активный фильтр по тегам: полоса над сеткой -----
  // Сайт хранит фильтр в cookie раздела (path=/, 1 час): tags<N> и tags_exclude<N> («id:название» через запятую), genres<N> и genres_exclude<N> (id жанров);
  // N: фильмы 15, сериалы 17, аниме 21 (число из filter_init(N) на странице каталога запоминается). Сервер фильтрует по cookie
  // (GET каталога), ссылка /movie/tag/X ЗАМЕНЯЕТ список тегов одним (жанры и исключения не трогает) и редиректит на каталог.
  // Полоса читает cookie, × и «Сбросить всё» правят их тем же способом, что родная select2-форма, и обновляют каталог без перезагрузки.
  const FSID = { '/movie': 15, '/series': 17, '/anime': 21 };
  const FKINDS = [['tags', 0], ['tags_exclude', 1], ['genres', 0], ['genres_exclude', 1]];
  const secOf = (p) => { const m = /^\/(movie|series|anime)(\/|$)/.exec(p || ''); return m ? '/' + m[1] : ''; };
  const fsid = (sec) => { const m = get('fsid', {}); return (m && m[sec]) || FSID[sec] || 0; };
  function learnSid(doc, sec) {
    if (!sec) return;
    try {
      for (const sc of doc.scripts) {
        const m = /filter_init\((\d+)\)/.exec(sc.textContent); if (!m) continue;
        const o = get('fsid', {}) || {}; if (o[sec] !== +m[1]) { o[sec] = +m[1]; set('fsid', o); }
        return;
      }
    } catch (e) { /* ignore */ }
  }
  const ckGet = (n) => { const m = ('; ' + document.cookie).split('; ' + n + '='); return m.length > 1 ? m.pop().split(';')[0] : ''; };
  const ckSet = (n, v) => { document.cookie = v ? n + '=' + v + '; path=/; max-age=3600' : n + '=; path=/; max-age=0'; };
  const dec = (x) => { try { return decodeURIComponent(x); } catch (e) { return x; } };
  const decU = (x) => { try { return decodeURI(x); } catch (e) { return x; } };   // как родной cookie_get сайта: «%2B» остаётся «%2B»
  function genreName(id) {
    for (const o of D.querySelectorAll('#genres option, #genres-exclude option')) if (o.value === id) return sp(o.textContent);
    return 'Жанр ' + id;
  }
  function filterState(sec) {
    const id = fsid(sec); if (!id) return [];
    const out = [];
    for (const [base, ex] of FKINDS) {
      const raw = ckGet(base + id); if (!raw) continue;
      const isTag = base.indexOf('tags') === 0;
      for (const part of raw.split(',')) {
        if (!part) continue;
        let name;
        if (isTag) { const i = part.indexOf(':'); name = dec(i >= 0 ? part.slice(i + 1) : part); } else name = genreName(part);
        out.push({ base, id, raw: part, ex, name });
      }
    }
    return out;
  }
  // родная панель «Фильтр по тегам» держит своё состояние в select2: подгоняем видимые выбранные значения под cookie (лучшее, что можно из скрипта-расширения без доступа к jQuery страницы)
  function syncNativeFilter(sec) {
    const id = fsid(sec); if (!id) return;
    try {
      for (const [elId, base] of [['filter', 'tags'], ['filter-exclude', 'tags_exclude']]) {
        const inp = D.getElementById(elId); if (!inp) continue;
        const keep = ckGet(base + id).split(',').filter(Boolean);
        inp.value = keep.map(decU).join(',');
        const names = new Set(keep.map((k) => { const i = k.indexOf(':'); return decU(i >= 0 ? k.slice(i + 1) : k); }));
        const box = D.getElementById('s2id_' + elId);
        if (box) for (const li of box.querySelectorAll('li.select2-search-choice')) if (!names.has(sp(li.textContent))) li.remove();
      }
      for (const [elId, base] of [['genres', 'genres'], ['genres-exclude', 'genres_exclude']]) {
        const sel = D.getElementById(elId); if (!sel) continue;
        const keep = new Set(ckGet(base + id).split(',').filter(Boolean));
        const names = new Set();
        for (const o of sel.options) { o.selected = keep.has(o.value); if (o.selected) names.add(sp(o.textContent)); }
        const box = D.getElementById('s2id_' + elId);
        if (box) for (const li of box.querySelectorAll('li.select2-search-choice')) if (!names.has(sp(li.textContent))) li.remove();
      }
    } catch (e) { /* ignore */ }
  }
  // где живёт каталог раздела: zseek.ru, а с фильмом поверх каталога на домене фильмов (тот же список в tools/build-redesign.py)
  const CAT_HOST = /*@addr kv.filmSections*/;
  const catHost = (sec) => (S.filmframe && S.direct && CAT_HOST[sec]) || /*@addr kv.catalogHost*/;
  const atHome = (sec) => location.hostname === catHost(sec) || location.hostname.endsWith('.' + catHost(sec));
  // число активных условий для значка у пункта сайдбара; на других доменах (ссылка ведёт на домен каталога) берём снимок, записанный там (cookie чужого домена не прочитать)
  function filterCount(sec, live) {
    if (live) return filterState(sec).length;
    const o = (get('fz', {}) || {})[sec]; return o && Date.now() - o.t < 55 * 60e3 ? o.n : 0;
  }
  function updateFilterDot() {
    const o = get('fz', {}) || {}; let ch = false;
    for (const sec of Object.keys(FSID)) { if (!atHome(sec)) continue; const n = filterState(sec).length; if (!o[sec] || o[sec].n !== n) { o[sec] = { n, t: Date.now() }; ch = true; } }
    if (ch) set('fz', o);
    const it = sideHook.filterItem; if (!it) return;
    const sec = sideHook.sec ? sideHook.sec() : '/movie';
    const n = filterCount(sec, it.tagName === 'BUTTON' || atHome(sec));
    let bd = it.querySelector('.kvs-badge');
    if (!bd) { bd = el('span', 'kvs-badge'); it.appendChild(bd); }
    bd.hidden = !n; bd.textContent = n ? String(n) : '';
    it.title = 'Фильтр по тегам' + (n ? ' (активно: ' + n + ')' : '');
  }
  function renderFilterBar() {
    try {
      const ch = D.getElementById('channels'); const sec = secOf(location.pathname);
      const items = ch && sec && root.hasAttribute('data-kvs-side') ? filterState(sec) : [];
      updateFilterDot(); if (ch && sec) syncNativeFilter(sec);
      let bar = D.getElementById('kvs-fbar');
      if (!items.length) { if (bar) bar.remove(); return; }
      if (!bar) {
        bar = el('div'); bar.id = 'kvs-fbar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Активный фильтр');
        const tabs = D.getElementById('kvs-tabs');
        if (tabs && tabs.parentNode && !tabs.classList.contains('kvs-hide')) tabs.after(bar); else ch.parentNode.insertBefore(bar, ch);
      }
      bar.textContent = '';
      bar.appendChild(el('span', 'kvs-flbl', 'Фильтр:'));
      for (const it of items) {
        const c = el('span', 'kvl-chip kvs-fch ' + (it.ex ? 'ex' : 'acc'));
        c.appendChild(el('span', 'kvs-fn', (it.ex ? 'не ' : '') + it.name));
        const x = el('button', 'kvs-fx'); x.type = 'button'; x.title = 'Убрать «' + it.name + '»'; x.setAttribute('aria-label', 'Убрать ' + it.name); x.appendChild(icon('x', 'kvs-xi'));
        x.addEventListener('click', () => {
          const keep = ckGet(it.base + it.id).split(',').filter((v) => v && v !== it.raw);
          ckSet(it.base + it.id, keep.join(','));
          filterChanged(sec);
        });
        c.appendChild(x); bar.appendChild(c);
      }
      const rs = el('button', 'kvs-freset', 'Сбросить всё'); rs.type = 'button';
      rs.addEventListener('click', () => { const id = fsid(sec); for (const [b] of FKINDS) ckSet(b + id, ''); filterChanged(sec); });
      bar.appendChild(rs);
    } catch (e) { console.error('[kvl] filter bar', e); }
  }
  // условия изменились: полоса и значок сразу (по cookie), родная панель подгоняется, каталог обновляется без перезагрузки с первой страницы
  function filterChanged(sec) {
    renderFilterBar();
    const u = new URL(location.href); u.searchParams.delete('page'); u.hash = '';
    softGo(u.href, u.href !== location.href);
  }
