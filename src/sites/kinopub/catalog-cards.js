//! карточки: пометка data-riki-hide (grave | watched) до отрисовки, кнопка «Неинтересно», полоса над списком, страница фильма
  // ---------- какие карточки прятать ----------
  const hrefOf = (card) => {
    const a = card.matches('a') ? card : card.querySelector('a.kp-item-row-poster[href], a[href*="/item/view/"]');
    return (a && a.getAttribute('href')) || '';
  };
  const idOf = (card) => (hrefOf(card).match(ID_RE) || [])[1] || card.getAttribute('data-kp-item') || null;
  // то, что убирать из ряда: прямой потомок сетки (карточка может лежать в обёртке)
  function unitOf(card) {
    let n = card;
    while (n.parentElement && !n.parentElement.matches(BOX)) n = n.parentElement;
    return n.parentElement ? n : card;
  }
  function setMark(node, v) {
    if (v) { if (node.getAttribute('data-riki-hide') !== v) node.setAttribute('data-riki-hide', v); }
    else if (node.hasAttribute('data-riki-hide')) node.removeAttribute('data-riki-hide');
  }
  function mark(card) {
    if (card.closest('#kpr-graveyard')) return;
    const id = idOf(card);
    if (!id) return;
    recall(card, id);
    wlBadge(card);
    const v = buryHere() && dead.has(id) ? 'grave' : watchedHere() && hideWatched && !card.dataset.kprKp && card.classList.contains('is-watched') ? 'watched' : '';
    const unit = unitOf(card);
    if (unit.classList.contains('kpr-out')) return;   // идёт плавный уход: display:none поставим после него
    setMark(card, v);
    if (unit !== card) setMark(unit, v);
  }
  // подсказки поиска: похороненный пункт убираем совсем, чтобы стрелки и Enter не выбирали невидимое
  function dropSuggest(a) {
    const m = (a.getAttribute('href') || '').match(ID_RE);
    if (m && buryHere() && dead.has(m[1])) (a.closest('li') || a).remove();
  }
  function scan(root) {
    if (root.matches && root.matches(CARD)) mark(root);
    for (const c of root.querySelectorAll(CARD)) mark(c);
    for (const a of root.querySelectorAll('.kp-typeahead a[href]')) dropSuggest(a);
  }
  const rescan = () => { scan(document); refresh(); };

  // ---------- кнопки над списком: «Скрыть просмотренное» и кладбище, в шапке страницы у вкладок ----------
  const main = () => document.querySelector('main#content');
  const filmCards = (root) => [...root.querySelectorAll(CARD)].filter((c) => idOf(c) && !c.closest('#kpr-graveyard'));
  let tools = null, empty = null;   // { toggle, tomb, box: своя обёртка, если вкладок нет }

  const icon = (name) => { const i = el('i', 'bi bi-' + name); i.setAttribute('aria-hidden', 'true'); return i; };
  function makeTools() {
    const toggle = el('button', 'kpr-hide'), tomb = el('a', 'kpr-tomb');
    toggle.type = 'button';
    const label = el('span');
    label.append(el('span', 'kpr-w', 'Скрыть '), el('span', 'kpr-l', 'просмотренное'));   // на телефоне остаётся одно слово
    toggle.append(icon('eye-slash'), label, el('span', 'kpr-n'));
    toggle.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      hideWatched = !hideWatched;
      GM_setValue('hideWatched', hideWatched);
      R.changed();
      budget = BUDGET;
      rescan();
    });
    tomb.href = GRAVE_HASH;
    R.sheets.link(tomb, GRAVE_HASH);
    tomb.append(R.icon('grave'), el('span'));
    return { toggle, tomb, box: null, at: null };
  }
  // рядом с вкладками; без них в шапке справа (перед кнопкой фильтра); на главной справа от заголовка первого раздела; иначе отдельной строкой
  function place(m, t, cards) {
    const head = m.querySelector('.kp-page-head');
    const controls = head && head.querySelector(':scope > div.kp-controls');   // форму с полями не трогаем
    if (controls) {
      controls.classList.add('kpr-host');
      controls.prepend(t.tomb, t.toggle);   // растут влево, вкладки стоят на месте
      t.at = controls;
      return;
    }
    const section = !head && cards[0].closest('.kp-section'), title = section && section.querySelector(':scope > .kp-section-title');
    t.box = el('div', head || title ? 'kpr-bar kpr-in-head' : 'kpr-bar');
    t.box.append(t.tomb, t.toggle);
    if (head) {
      let filter = head.querySelector('[data-bs-target="#kpFilters"]');
      while (filter && filter.parentElement !== head) filter = filter.parentElement;
      head.insertBefore(t.box, filter);
    } else if (title) {
      section.classList.add('kpr-titled');
      title.after(t.box);
    } else (cards[0].closest(BOX) || unitOf(cards[0])).before(t.box);
    t.at = t.box;
  }
  function drop() {
    if (tools) {
      tools.toggle.remove();
      tools.tomb.remove();
      if (tools.box) { if (tools.box.parentElement) tools.box.parentElement.classList.remove('kpr-titled'); tools.box.remove(); } else if (tools.at) tools.at.classList.remove('kpr-host');
    }
    if (empty) empty.remove();
    tools = empty = null;
  }

  function refresh() {
    const m = main();
    if (!m || filmId() || OWN_LISTS.test(location.pathname)) { drop(); later(); return; }
    const cards = filmCards(m);
    let watched = 0, grave = 0;
    for (const c of cards) {
      const v = c.getAttribute('data-riki-hide');
      if (v === 'watched') watched++; else if (v === 'grave') grave++;
    }
    if (!cards.length || (!watchedOn && !grave)) { drop(); later(); return; }
    // вкладки могли дойти позже карточек: переставляем
    const head = m.querySelector('.kp-page-head'), controls = head && head.querySelector(':scope > div.kp-controls');
    if (!tools || !tools.toggle.isConnected || !m.contains(tools.toggle) || (controls && tools.at !== controls) || (head && !head.contains(tools.at))) {
      drop();
      tools = makeTools();
      place(m, tools, cards);
    }
    const { toggle, tomb } = tools;
    toggle.hidden = !watchedOn;
    const n = hideWatched && watched ? String(watched) : '';
    const count = toggle.lastChild;
    if (count.textContent !== n) count.textContent = n;
    const title = 'Скрыть просмотренное' + (n ? '. Скрыто просмотренных: ' + n : '');
    if (toggle.title !== title) { toggle.title = title; toggle.setAttribute('aria-label', title); }
    if (toggle.getAttribute('aria-pressed') !== String(hideWatched)) toggle.setAttribute('aria-pressed', String(hideWatched));
    tomb.hidden = !grave;
    if (grave && tomb.lastChild.textContent !== String(grave)) {
      tomb.lastChild.textContent = String(grave);
      tomb.title = 'В кладбище на этой странице: ' + grave;
      tomb.setAttribute('aria-label', tomb.title);
    }
    // всё скрыто: пустое место не должно выглядеть поломкой
    if (watched + grave === cards.length && document.readyState !== 'loading') {
      if (!empty || !empty.isConnected) {
        empty = el('div', 'kp-empty kpr-empty', 'Всё на этой странице скрыто.');
        (cards[0].closest(BOX) || unitOf(cards[0])).before(empty);
      }
    } else if (empty) { empty.remove(); empty = null; }
    later();
  }

  // ---------- «Неинтересно» ----------
  // постер в хранилище: со своего сайта только путь (зеркало может смениться)
  function posterOf(img) {
    const raw = img && (img.getAttribute('src') || img.getAttribute('data-src'));
    if (!raw) return '';
    try {
      const u = new URL(raw, location.href);
      if (!/^https?:$/.test(u.protocol)) return '';
      return u.origin === location.origin ? u.pathname + u.search : u.href;
    } catch (e) { return ''; }
  }
  const textOf = (n) => (n ? n.textContent.replace(/\s+/g, ' ').trim().slice(0, 300) : '');
  const cardInfo = (card) => ({
    title: textOf(card.querySelector('.kp-poster-title, .kp-item-row-name')),
    sub: textOf(card.querySelector('.kp-poster-sub, .kp-item-row-sub')),
    poster: posterOf(card.querySelector('.kp-poster-img img, .kp-item-row-poster img')),
  });

  function bury(card) {
    const id = idOf(card);
    if (!id) return;
    const info = cardInfo(card), unit = unitOf(card);
    dropToast(id);
    unit.classList.add('kpr-out');
    writeDead(id, info);
    toast((info.title ? '«' + info.title + '»' : 'Фильм') + ' в кладбище', () => {
      writeDead(id, null);
      rescan();
      filmButton();
      drawGrave();
    });
    budget = BUDGET;
    setTimeout(() => { unit.classList.remove('kpr-out'); rescan(); if (filmId()) filmButton(); }, 260);
  }

  // несколько секунд с кнопкой «Вернуть» (если есть что возвращать); под курсором не пропадает
  let toasts = null;
  // other: [подпись, действие] — вторая кнопка
  function toast(text, undo, other) {
    if (!toasts || !toasts.isConnected) { toasts = el('div', 'kpr-toasts'); toasts.setAttribute('role', 'status'); document.body.appendChild(toasts); }
    const t = el('div', 'kpr-toast');
    t.append(el('span', '', text));
    let timer = 0;
    const arm = () => { clearTimeout(timer); timer = setTimeout(() => t.remove(), 7000); };
    for (const [label, run] of [undo && ['Вернуть', undo], other].filter(Boolean)) {
      const b = el('button', 'btn btn-secondary btn-sm', label);
      b.type = 'button';
      b.addEventListener('click', (e) => {
        if (!e.isTrusted) return;
        clearTimeout(timer);
        t.remove();
        run();
      });
      t.append(b);
    }
    t.addEventListener('mouseenter', () => clearTimeout(timer));
    t.addEventListener('mouseleave', arm);
    toasts.appendChild(t);
    while (toasts.children.length > 3) toasts.firstChild.remove();
    arm();
    return t;
  }

  // ---------- страница фильма ----------
  function filmButton() {
    const id = filmId(), m = main();
    let b = m && m.querySelector('.kpr-film');
    if (!m || !id || !buryOn) { if (b) b.remove(); return; }
    if (!b) {
      // разметка страницы фильма может отличаться: запасное место сразу после h1
      const stack = m.querySelector('.kp-stack'), head = m.querySelector('.kp-page-head'), h1 = m.querySelector('h1');
      if (!stack && !head && !h1) return;
      b = el('button', 'btn btn-secondary kpr-film');
      b.type = 'button';
      b.addEventListener('click', (e) => {
        if (!e.isTrusted) return;
        const cur = filmId(), root = main();
        if (!cur || !root) return;
        if (dead.has(cur)) writeDead(cur, null);
        else {
          const og = document.querySelector('meta[property="og:image"]');
          writeDead(cur, {
            title: textOf(root.querySelector('.kp-page-head h1') || root.querySelector('h1')),
            sub: textOf(root.querySelector('.kp-head-orig')),
            poster: posterOf(root.querySelector('img.kp-cover')) || posterOf(og && { getAttribute: (n) => (n === 'src' ? og.getAttribute('content') : null) }),
          });
        }
        rescan();
        filmButton();
      });
      if (stack) stack.appendChild(b); else if (head) head.appendChild(b); else h1.after(b);
    }
    const state = dead.has(id) ? '1' : '0';
    if (b.dataset.dead !== state) {
      b.dataset.dead = state;
      b.textContent = '';
      b.append(R.icon('grave'), document.createTextNode(state === '1' ? 'В кладбище, вернуть' : 'Неинтересно'));
    }
  }

  // ---------- наблюдение ----------
  function startCards() {
    new MutationObserver((records) => {
      let changed = false;
      for (const r of records) {
        const t = r.target;
        if (r.type === 'attributes') {
          // «просмотрено» переключили на месте
          if (t.matches(CARD)) { siteChanged(t, r.oldValue); mark(t); changed = true; }
          else if (t.closest('[data-kp-fav]') && !t.matches('[data-kp-fav]')) wlNative(t);
          continue;
        }
        if (!r.addedNodes.length || t.closest(PLAYER)) continue;   // плеер меняет разметку весь фильм
        if (document.readyState !== 'loading' && t.closest('[data-kp-fav]')) wlNative(t);
        for (const n of r.addedNodes) {
          if (n.nodeType !== 1 || /^kpr-(bar|hide|tomb|n|bury|seen|later|like|llike|lfilm|lmark|act|item|lbl|pick|empty|toast|toasts|film|wseen|more|gi)\b/.test(n.getAttribute('class') || '')) continue;
          const card = t.closest(CARD);   // карточку разбор страницы мог дать раньше её ссылки
          if (card) mark(card);
          else if (n.matches('a[href]') && t.closest('.kp-typeahead')) dropSuggest(n);
          else scan(n);
          if (!card && (n.matches(CARD) || n.querySelector(CARD))) changed = true;
        }
      }
      if (changed) refresh();
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });

    startActs();

    const whole = () => { rescan(); filmButton(); filmSeen(); wlSync(); wlFilm(); likeFilm(); };
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', () => { whole(); initial = false; }, { once: true }); whole(); }
    else { whole(); initial = false; }
    // мягкий переход: пометить новую страницу сразу, раньше прыжка из поиска (он слушает то же событие позже нас)
    document.addEventListener('kp-softnav:before', leavePage);
    document.addEventListener('kp-softnav:load', () => { whole(); enterPage(); });

    R.on('watched', (v) => { watchedOn = v; whole(); });
    R.on('bury', (v) => { buryOn = v; actRefresh(); whole(); });
    R.on('seen', (v) => { seenOn = v; actRefresh(); filmSeen(); });
    R.on('filmbase', (v) => { likeOn = v; actRefresh(); likeFilm(); });
    R.on('later', (v) => { watchLaterOn = v; if (!v) wlClose(); actRefresh(); wlPaintAll(); });
    // другие вкладки
    let rev = (GM_getValue('rev') || {}).t || 0;
    GM_addValueChangeListener('rev', (k, o, v, remote) => {
      if (!remote || !v || !v.id) return;
      rev = v.t;
      if (v.id === '*') loadDead(); else readOne(String(v.id));   // '*': загрузили копию, изменилось многое
      whole();
      drawGrave();
    });
    R.graveReload = () => { loadDead(); whole(); drawGrave(); };   // то же в этой вкладке
    GM_addValueChangeListener('hideWatched', (k, o, v, remote) => { if (remote) { hideWatched = v === true; rescan(); } });
    // вкладка вернулась (в том числе кнопкой «Назад» из bfcache): пока её не было, список мог измениться
    const back = (force) => {
      const now = (GM_getValue('rev') || {}).t || 0, hw = GM_getValue('hideWatched', false) === true;
      if (!force && now === rev && hw === hideWatched) return;
      rev = now;
      hideWatched = hw;
      loadDead();
      whole();
      drawGrave();
    };
    // изменения из других вкладок и из панели видны при следующей загрузке: ставим метку для вкладок, что ждут в bfcache
    const sig = [rev, hideWatched, ...Object.entries(R._.doc.items).map(([k, x]) => k + ':' + (+x.t || 0)).sort()].join();
    try { if (localStorage.getItem('kpr-sig') !== sig) { localStorage.setItem('kpr-sig', sig); R.changed(); } } catch (err) { /* без метки */ }
    // «Назад» из bfcache: значения GM здесь старые (VM 2.50.0 их не досылает), перечитываем перезагрузкой, но только если метка изменилась.
    // Запущенный плеер ради этого не трогаем: свежее придёт с любым следующим переходом.
    window.addEventListener('pageshow', (e) => {
      if (!e.persisted) return;
      loadSeen();   // пока страница лежала в памяти, отмечали на других
      rescan();
      filmSeen();
      wlPaintAll();
      if (!R.stale()) { later(); return; }
      if (filmId() && [...document.querySelectorAll('video')].some((v) => !v.paused || v.currentTime > 0)) { back(true); return; }
      location.reload();
    });
    // вкладка показана: могло измениться хранилище, и в фоне догрузка не шла
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { back(false); later(); } });
  }
