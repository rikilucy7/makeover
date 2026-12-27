//! Кнопка «⋯» на постере и меню над ней: «Как этот, но…» (переход в «Базу фильмов»), «Просмотрено», «Посмотреть позже», «Неинтересно». Узел один на страницу и переезжает
//! в карточку под мышью или фокусом (в саму карточку, а не в постер: постер обрезает). Остался один пункт — вместо «⋯» его кнопка.
//! Мышь: меню открывается наведением на «⋯», палец: первое касание открывает, второе выбирает.
  const ACT_DOTS = 'M5 12h.01M12 12h.01M19 12h.01', ACT_NARROW = 128, ACT_LEAVE = 300, ACT_BOTTOM = 62;
  const ACT_POSTER = '.kp-poster-img, .kp-item-row-poster';
  const ACT_LIKE = 'M4 7h10M18 7h2M4 12h2M10 12h10M4 17h8M16 17h4M14 5v4M8 10v4M14 15v4';
  const ACT_MAP = 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14';
  let act = null, actTimer = 0, actQuiet = false;   // { node, dots, menu, items: { like, seen, later, bury } }
  let likeOn = R.val('filmbase');

  // ---------- «Как этот, но…» ----------
  // адрес раздела «База фильмов» (состояние в хеше, как baseHash в films.js): по номеру Кинопоиска, а без него по названию
  function likeHash(id, info) {
    const x = lengths.GM_getValue('v2:' + id), kp = info.kp || (x && x.kp);
    const p = kp ? { kp } : Object.fromEntries(Object.entries({ t: info.title, o: info.sub, y: info.year }).filter(([, v]) => v));
    return '#riki-base/' + new URLSearchParams({ tool: 'like', ...p });
  }
  function likeInfo(card) {
    const info = cardInfo(card), title = info.title.replace(/\s*\((?:19|20)\d\d\)$/, '');
    // подзаголовок бывает и годом со страной: в оригинальное название идёт только не русское и не начинающееся с года
    const sub = info.sub === title || /[а-яё]/i.test(info.sub) || /^(?:19|20)\d\d(?:\D|$)/.test(info.sub) ? '' : info.sub;
    const year = /\b(?:19|20)\d\d\b/.exec([textOf(card.querySelector('.kp-item-row-meta, [class*="year"]')), sub ? '' : info.sub, info.title.slice(title.length)].join(' '));
    return { title, sub, year: card.dataset.year || (year ? year[0] : '') };
  }
  function likeHref() {
    const card = act.node.parentNode;
    if (!card) return;
    const kp = card.dataset.kprKp, { like, map } = act.items;   // data-kpr-kp: карточка «Базы фильмов», номер Кинопоиска известен
    if (like.parentNode && !like.hasAttribute('href')) like.href = likeHash(idOf(card), kp ? { ...likeInfo(card), kp } : likeInfo(card));
    if (map.parentNode && !map.hasAttribute('href')) map.href = '#riki-base/' + new URLSearchParams({ map: '', film: kp });
  }
  // обычный щелчок открывает раздел на месте; средняя кнопка и ⌘ оставлены браузеру
  const likeHere = (e) => !e.button && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
  // такая же ссылка под постером на странице фильма
  function likeFilm() {
    const id = filmId(), m = main();
    let a = m && m.querySelector('.kpr-llike');
    const stack = m && m.querySelector('.kp-stack'), h1 = m && m.querySelector('h1');
    const x = id && lengths.GM_getValue('v2:' + id), data = id && readFilm(id);
    if (!id || !likeOn || (data && data.serial) || (x && x.t === 'serial') || (!stack && !h1)) { if (a) a.remove(); return; }
    if (!a) {
      a = el('a', 'btn btn-secondary kpr-llike');
      a.addEventListener('click', (e) => { if (!e.isTrusted || !likeHere(e)) return; e.preventDefault(); R.sheets.open(a.getAttribute('href')); });
      a.append(graveIcon(), document.createTextNode('Как этот, но…'));
      a.firstChild.firstChild.setAttribute('d', ACT_LIKE);
      const before = m.querySelector('.kpr-lfilm') || m.querySelector('.kpr-wseen');
      if (stack) { if (before) before.after(a); else stack.prepend(a); } else (m.querySelector('.kp-head-orig') || h1).after(a);
    }
    const link = m.querySelector('a[href*="kinopoisk.ru/film/"]'), info = filmInfo();
    const href = likeHash(id, { title: info.title, sub: info.sub === info.title ? '' : info.sub, year: info.year || '', kp: link && (link.getAttribute('href').match(/film\/(\d+)/) || [])[1] });
    if (a.getAttribute('href') !== href) a.setAttribute('href', href);
  }

  const actKinds = (card) => {
    // на карточке «Базы» без номера на сайте остаётся то, что идёт по номеру Кинопоиска
    const film = kindOf(card) !== 'serial', known = !!idOf(card);
    return [likeOn && film && 'like', card.dataset.kprKp && film && 'map', known && seenOn && film && 'seen', known && watchLaterOn && 'later',
      known && buryHere() && 'bury'].filter(Boolean);
  };

  function actButton(cls, label) {
    const b = el('button', cls);
    b.type = 'button';
    b.append(graveIcon(), el('span', 'kpr-lbl', label));
    return b;
  }
  function actBuild() {
    const node = el('div', 'kpr-act'), dots = el('button', 'kpr-dots'), menu = el('div', 'kpr-menu');
    dots.type = 'button';
    dots.title = 'Действия';
    dots.setAttribute('aria-label', 'Действия');
    dots.setAttribute('aria-haspopup', 'true');
    dots.setAttribute('aria-expanded', 'false');
    dots.appendChild(graveIcon()).firstChild.setAttribute('d', ACT_DOTS);
    const like = el('a', 'kpr-item kpr-like');
    like.append(graveIcon(), el('span', 'kpr-lbl', 'Как этот, но…'));
    like.firstChild.firstChild.setAttribute('d', ACT_LIKE);
    like.title = 'Как этот, но…';
    const map = el('a', 'kpr-item kpr-onmap');
    map.append(graveIcon(), el('span', 'kpr-lbl', 'На карте'));
    map.firstChild.firstChild.setAttribute('d', ACT_MAP);
    map.title = 'На карте';
    const items = { like, map, seen: actButton('kpr-item kpr-seen', 'Просмотрено'), later: actButton('kpr-item kpr-later', WL_NEW), bury: actButton('kpr-item kpr-bury', 'Неинтересно') };
    items.seen.firstChild.firstChild.setAttribute('d', 'M5 12.5l4.5 4.5L19 7.5');
    items.bury.title = 'Неинтересно: убрать из всех списков';
    items.bury.setAttribute('aria-label', 'Неинтересно');
    node.append(dots, menu);
    node.addEventListener('focusout', (e) => { if (!node.contains(e.relatedTarget)) actShut(); });
    return { node, dots, menu, items };
  }

  function actOpen(on) {
    if (!act) return;
    clearTimeout(actTimer);
    act.node.classList.toggle('kpr-open', on);
    act.dots.setAttribute('aria-expanded', String(on));
    if (on) { likeHref(); actPlace(); }
  }
  const actShut = () => actOpen(false);
  // сколько пунктов и идёт ли запрос
  function actState() {
    if (!act) return;
    act.node.classList.toggle('kpr-solo', act.menu.children.length === 1);
    act.node.classList.toggle('kpr-busy', !!act.menu.querySelector('.kpr-wait'));
  }
  // коробка узла = постер; меню над «⋯», но не выше самой карточки (низкий постер — меню накрывает кнопку)
  function actPlace() {
    const card = act.node.parentNode, img = card && card.querySelector(ACT_POSTER);
    if (!img) return;
    const c = card.getBoundingClientRect(), p = img.getBoundingClientRect(), s = act.node.style;
    s.left = p.left - c.left - card.clientLeft + 'px';
    s.top = p.top - c.top - card.clientTop + 'px';
    s.width = p.width + 'px';
    s.height = p.height + 'px';
    act.node.classList.toggle('kpr-narrow', p.width < ACT_NARROW);
    // совсем маленький постер (телефон): значки в два столбца
    act.node.classList.remove('kpr-square');
    if (p.width < ACT_NARROW && act.menu.offsetHeight + 4 > p.bottom - c.top) act.node.classList.add('kpr-square');
    act.menu.style.bottom = act.node.classList.contains('kpr-solo') ? '' : Math.max(4, Math.min(ACT_BOTTOM, p.bottom - c.top - act.menu.offsetHeight - 2)) + 'px';
  }

  function actAttach(card) {
    if (card.closest('#kpr-graveyard') || !(idOf(card) || card.dataset.kprKp) || !card.querySelector(ACT_POSTER)) return;
    const kinds = actKinds(card);
    if (!kinds.length) { if (act && act.node.parentNode === card) act.node.remove(); return; }
    if (!act) act = actBuild();
    if (act.node.parentNode !== card) { actShut(); act.items.like.removeAttribute('href'); act.items.map.removeAttribute('href'); card.appendChild(act.node); }
    const want = kinds.map((k) => act.items[k]);
    if (want.length !== act.menu.children.length || want.some((b, i) => act.menu.children[i] !== b)) act.menu.replaceChildren(...want);
    dressSeen(card);
    wlDress(card);
    actState();
    if (kinds.length === 1) likeHref();   // одна кнопка: раскрывать нечего
    actPlace();
  }
  // настройка сменилась на ходу
  function actRefresh() {
    if (!act || !act.node.isConnected) return;
    const card = act.node.parentNode;
    act.node.remove();
    actAttach(card);
  }

  function startActs() {
    const cardOf = (e) => (e.target && e.target.closest ? e.target.closest(CARD) : null);
    const inAct = (n) => !!(act && n && act.node.contains(n));
    document.addEventListener('pointerover', (e) => {
      const c = cardOf(e);
      if (c) actAttach(c);
      if (e.pointerType !== 'mouse' || !inAct(e.target)) return;
      clearTimeout(actTimer);
      if (e.target.closest('.kpr-dots, .kpr-menu')) actOpen(true);
    }, { capture: true, passive: true });
    document.addEventListener('pointerout', (e) => {
      if (e.pointerType !== 'mouse' || !inAct(e.target) || inAct(e.relatedTarget)) return;
      clearTimeout(actTimer);
      actTimer = setTimeout(actShut, ACT_LEAVE);
    }, { capture: true, passive: true });
    document.addEventListener('focusin', (e) => {
      const c = cardOf(e);
      if (c) actAttach(c);
      if (inAct(e.target) && !actQuiet) actOpen(true);
    }, true);

    // на window и на перехвате: раньше перехода по карточке и предзагрузки страницы фильма
    let touch = null;   // палец и перо: { open: меню было открыто в момент касания }
    window.addEventListener('pointerdown', (e) => {
      const mine = inAct(e.target);
      touch = e.pointerType === 'mouse' ? null : { open: !!act && act.node.classList.contains('kpr-open') };
      if (mine) e.stopPropagation(); else actShut();
    }, true);
    window.addEventListener('keydown', (e) => {
      touch = null;
      if (e.key !== 'Escape' || !act || !act.node.classList.contains('kpr-open')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (inAct(document.activeElement)) { actQuiet = true; act.dots.focus(); actQuiet = false; }
      actShut();
    }, true);
    const swallow = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
    window.addEventListener('auxclick', (e) => { if (inAct(e.target) && !e.target.closest('a.kpr-item')) swallow(e); }, true);
    window.addEventListener('click', (e) => {
      if (!act) return;
      if (!inAct(e.target)) {
        // касание угла, где «⋯» появилась прямо под пальцем: щелчок достался ещё постеру
        const r = touch && act.node.isConnected && act.dots.offsetParent && act.dots.getBoundingClientRect();
        if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { swallow(e); actOpen(true); }
        return;
      }
      const b = e.target.closest('.kpr-item'), c = act.node.parentNode;
      if ((b === act.items.like || b === act.items.map) && (!touch || touch.open)) {
        e.stopImmediatePropagation();
        if (!likeHere(e)) return;   // новую вкладку открывает браузер
        e.preventDefault();
        if (!e.isTrusted) return;
        actShut();
        document.dispatchEvent(new CustomEvent('kpr-base:leave'));   // «База» запоминает место для «Назад»
        R.sheets.open(b.getAttribute('href'));
        return;
      }
      swallow(e);
      if (!b) { actOpen(!(touch && touch.open)); return; }
      if (touch && !touch.open) { actOpen(true); return; }
      if (!e.isTrusted || !c) return;
      actShut();
      if (e.detail === 0) { actQuiet = true; (act.dots.offsetParent ? act.dots : b).focus(); actQuiet = false; }
      else b.blur();
      if (b === act.items.seen) toggleSeen(c);
      else if (b === act.items.bury) bury(c);
      else wlToggle(idOf(c), cardInfo(c).title);
      actState();
    }, true);
    document.addEventListener('kp-softnav:before', () => actShut());
  }