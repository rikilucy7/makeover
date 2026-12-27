//! кнопка «Просмотрено» на постере: тот же запрос, что у переключателя сайта (POST /item/update-watching), только для фильмов.
//! Если по карточке не видно, фильм это или сериал, по щелчку сначала читается страница фильма.
//! Запросы идут очередью по одному; пока по фильму есть запрос, второй щелчок по нему не действует. Отметка помнится в sessionStorage
//! полчаса, но только для копий страницы старше неё («Назад», bfcache, дописанные карточки): свежему ответу сервера веры больше.
  const SEEN_KEY = 'kpr-seen', SEEN_TTL = 30 * 60000, SEEN_WAIT = 30000, KIND_WAIT = 15000;
  const SERIAL_PAGES = /^\/(serial|docuserial|tvshow)(\/|$)/, FILM_PAGES = /^\/movie(\/|$)/;
  const lengths = R.gm('dur.');   // что длительности уже знают о фильме
  let seen = new Map();           // id -> [1 | 0, когда, подтверждено сервером]: то, что изменили здесь
  const jobs = [];                // { id, on }, ещё не отправленные
  let sending = null;
  const kinds = new Map(), checking = new Set(), undos = new Map();   // id -> 'film' | 'serial'; кого проверяем; плашки «Вернуть»
  const born = new WeakMap();     // карточка -> когда получены её данные
  const nav = performance.getEntriesByType('navigation')[0];
  const docBorn = nav && nav.type === 'back_forward' ? 0 : performance.timeOrigin;   // «Назад» может отдать старый HTML
  let initial = true;             // идут карточки самой страницы, не дописанные позже

  function loadSeen() {
    const m = new Map();
    try {
      for (const [id, v] of Object.entries(JSON.parse(sessionStorage.getItem(SEEN_KEY)) || {})) if (v && Date.now() - v[1] < SEEN_TTL) m.set(id, v);
    } catch (e) { /* нет записей */ }
    seen = m;
  }
  function keepSeen(id, on, sure) {
    if (on === null) seen.delete(id); else seen.set(id, [on ? 1 : 0, Date.now(), sure ? 1 : 0]);
    try { sessionStorage.setItem(SEEN_KEY, JSON.stringify(Object.fromEntries([...seen].slice(-200)))); } catch (e) { /* только до перезагрузки */ }
  }

  // 'film' | 'serial' | '' (неизвестно): отметку шлём только точному фильму
  function kindOf(card) {
    if (card.dataset.kprKp) return card.dataset.kprSerial ? 'serial' : 'film';   // карточка базы: вид известен, страница под листом ни при чём
    const id = idOf(card), type = textOf(card.querySelector('.kp-type')).toLowerCase(), x = lengths.GM_getValue('v2:' + id);
    if (kpFind.serial({ kind: type, href: hrefOf(card) }) || SERIAL_PAGES.test(location.pathname)
      || kinds.get(id) === 'serial' || (x && x.t === 'serial')) return 'serial';
    return type === 'фильм' || FILM_PAGES.test(location.pathname) || kinds.get(id) === 'film' || (x && x.t === 'movie') ? 'film' : '';
  }
  // то же по странице фильма: списки плеера, что и у длительностей. Отказ сервера — исключение с его кодом
  async function readKind(url) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), KIND_WAIT);
    try {
      const r = await fetch(url, { credentials: 'same-origin', signal: ctl.signal });
      if (!r.ok) throw Object.assign(new Error('страница фильма: ответ ' + r.status), { status: r.status });
      const html = await r.text();
      const data = (re) => { try { const x = JSON.parse((html.match(re) || [])[1]); return Array.isArray(x) ? x : []; } catch (e) { return []; } };
      const list = data(/PLAYER_PLAYLIST\s*=\s*(\[[\s\S]*?\]);\s*window\.PLAYER_START_INDEX/);
      if ([...list, ...data(/PLAYER_SEASONS\s*=\s*(\[[\s\S]*?\]);/)].some((e) => e && e.season > 0)) return 'serial';
      return list.length ? 'film' : '';
    } finally { clearTimeout(t); }
  }
  async function askKind(card) {
    try { return await readKind(new URL(hrefOf(card), location.href)); } catch (e) { return ''; }
  }
  const busy = (id) => (sending && sending.id === id) || jobs.some((j) => j.id === id);
  const cardsOf = (id) => [...document.querySelectorAll(CARD)].filter((c) => !c.closest('#kpr-graveyard') && idOf(c) === id);
  const nativeBox = (card) => card.querySelector('input[data-kp-watching]');

  function checkIcon() {
    const s = graveIcon();
    s.firstChild.setAttribute('d', 'M5 12.5l4.5 4.5L19 7.5');
    return s;
  }
  // вид пункта меню по карточке; у сериала (узнали позже) его нет
  function dressSeen(card) {
    const b = card.querySelector('.kpr-seen');
    if (!b) return;
    if (!seenOn || kindOf(card) === 'serial') { b.remove(); actState(); return; }
    const wait = checking.has(idOf(card));
    if (b.classList.contains('kpr-wait') !== wait) { b.classList.toggle('kpr-wait', wait); b.setAttribute('aria-busy', String(wait)); }
    const on = card.classList.contains('is-watched'), title = on ? 'Снять отметку' : 'Отметить просмотренным';
    if (b.title !== title) { b.title = title; b.setAttribute('aria-label', title); }
    if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on));
  }

  const dressAll = (id) => { for (const c of cardsOf(id)) dressSeen(c); actState(); };

  // запомненное применяется к копиям старше отметки; вызывается из mark()
  function recall(card, id) {
    let at = born.get(card);
    if (at === undefined) born.set(card, (at = initial ? docBorn : Date.now()));
    const v = seen.get(id);
    if (v) {
      if (at <= v[1]) paintSeen(card, !!v[0]);
      else if (v[2] && card.classList.contains('is-watched') !== !!v[0]) keepSeen(id, null);   // сервер свежее и говорит другое
    }
    // в общем списке фильм без отметки: «Моя карта» гасит его, если страница новее её записи.
    // В своих списках и похожих на странице фильма отметки на карточках может не быть
    if (R.myFilms && R.myFilms.unflagged && at && !busy(id) && !OWN_LISTS.test(location.pathname) && !filmId()
      && !card.dataset.kprKp && !card.classList.contains('is-watched')) R.myFilms.unflagged(id, at);
    dressSeen(card);
  }
  function paintSeen(card, on) {
    if (card.classList.contains('is-watched') !== on) card.classList.toggle('is-watched', on);
    // значок сайта на постере (виден, когда длительности выключены); в рядах он есть всегда и решает класс
    const img = card.matches('a.kp-poster') && card.querySelector('.kp-poster-img');
    if (img) {
      const w = img.querySelector('.kp-watched');
      if (on && !w) {
        const s = el('span', 'kp-watched');
        s.appendChild(icon('check-lg'));
        img.appendChild(s);
      } else if (!on && w) w.remove();
    }
    const cb = nativeBox(card);
    if (cb && cb.checked !== on) cb.checked = on;   // без события change: второго запроса не будет
  }
  // «просмотрено» переключил сам сайт (родной переключатель, его отказ): запоминаем как есть
  function siteChanged(card, before) {
    const id = idOf(card), v = id && seen.get(id), on = card.classList.contains('is-watched');
    if (v && /(^|\s)is-watched(\s|$)/.test(before || '') !== on && !!v[0] !== on) keepSeen(id, on, true);
  }
  // пока идёт наш запрос, родной переключатель не трогают
  function lock(id) {
    const on = busy(id);
    filmSeen();
    for (const c of cardsOf(id)) {
      const cb = nativeBox(c);
      if (!cb) continue;
      if (on && !cb.disabled) { cb.disabled = true; cb.dataset.kprLock = '1'; }
      else if (!on && cb.dataset.kprLock) { cb.disabled = false; delete cb.dataset.kprLock; }
    }
  }
  // все карточки фильма на странице; при «Скрыть просмотренное» отмеченная уходит плавно, как похороненная
  function setSeen(id, on, keep = true) {
    keepSeen(id, keep ? on : null);
    const leaving = [];
    for (const c of cardsOf(id)) {
      const unit = unitOf(c);
      if (on && hideWatched && watchedHere() && !c.dataset.kprKp && !c.hasAttribute('data-riki-hide')) { unit.classList.add('kpr-out'); leaving.push(unit); }
      paintSeen(c, on);
      dressSeen(c);
    }
    if (film && film.id === id) film.done = on;
    filmSeen();
    budget = BUDGET;
    if (leaving.length) setTimeout(() => { for (const u of leaving) u.classList.remove('kpr-out'); rescan(); }, 260);
    else rescan();
  }

  // то же, что post() в ui.js сайта; редирект (на вход) и долгое молчание — тоже отказ
  async function sitePost(path, fields) {
    const param = document.querySelector('meta[name="csrf-param"]'), token = document.querySelector('meta[name="csrf-token"]');
    if (!param || !token || !param.content || !token.content) throw new Error('нет csrf');
    const body = new URLSearchParams(fields);
    body.append(param.content, token.content);
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), SEEN_WAIT);
    let r;
    try {
      r = await csrfFetch(fetch, new URL(path, location.origin), {
        method: 'POST', credentials: 'same-origin', body, keepalive: true, signal: ctl.signal,
        headers: { 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-Token': token.content },
      });
    } catch (e) {
      throw Object.assign(new Error(e && e.message), { unknown: true });   // дошёл ли запрос, неизвестно
    } finally { clearTimeout(t); }
    if (!r.ok || r.redirected) throw Object.assign(new Error('ответ ' + r.status), { status: r.redirected ? 302 : r.status });
    return r;
  }
  const post = (job) => sitePost(/*@addr kp.updateWatching*/, { c: job.on ? 1 : 0, item_id: job.id });
  function dropToast(id) {
    const t = undos.get(id);
    if (t) t.remove();
    undos.delete(id);
  }
  // done(ошибка) есть у заданий «Моей карты»; снятое из очереди неотправленное получает { cancelled }
  const unqueue = (id) => {
    for (let i = jobs.length - 1; i >= 0; i--) {
      if (jobs[i].id !== id) continue;
      const [j] = jobs.splice(i, 1);
      if (j.done) j.done({ cancelled: true });
    }
  };
  // задание с run («Посмотреть позже», catalog-later.js) само разбирается со своим отказом
  function send(job) {
    if (job.run) return job.run().catch((e) => console.warn('[Kinopub: каталог]', e && e.message));
    return post(job).then(() => {
      if (!jobs.some((j) => j.id === job.id)) keepSeen(job.id, job.on, true);
      if (job.done) job.done();
    }, (e) => {
      console.warn('[Kinopub: каталог] отметка «просмотрено» не прошла:', e && e.message);
      unqueue(job.id);   // возврат, начатый следом, больше не нужен
      dropToast(job.id);
      const card = cardsOf(job.id)[0];
      setSeen(job.id, !job.on, false);   // обратное не запоминаем: свежая страница покажет, как есть
      toast(e.unknown ? 'Не удалось проверить, обновите страницу' : job.on ? 'Не получилось отметить' : 'Не получилось снять отметку');
      if (job.done) job.done(e); else if (card && R.myFilms && R.myFilms.card) R.myFilms.card(card, !job.on);
    });
  }
  async function pump() {
    if (sending || !jobs.length) return;
    const job = (sending = jobs.shift());
    await send(job);
    sending = null;
    if (job.run) wlPaint(job.id.slice(2)); else lock(job.id);
    pump();
  }
  // уходим со страницы: ждать очереди некогда, остаток отправляется разом (keepalive переживает уход)
  window.addEventListener('pagehide', () => { for (const job of jobs.splice(0)) send(job); });

  function request(id, on, done) {
    unqueue(id);   // из неотправленного по фильму остаётся последнее действие
    jobs.push({ id, on, done });
    setSeen(id, on);
    lock(id);
    pump();
  }
  // та же очередь для «Моей карты» (my-films.js): номер фильма на сайте вместо карточки
  R.site = {
    kind: async (id) => {
      if (kinds.get(id)) return kinds.get(id);
      const kind = await readKind(new URL('/item/view/' + id, location.origin));
      if (kind) kinds.set(id, kind);
      return kind;
    },
    mark: (id, on) => new Promise((ok, fail) => request(id, on, (e) => (e ? fail(e) : ok()))),
    // на сайте уже так: только перекрасить карточки
    painted: (id, on) => setSeen(id, on),
    busy: (id) => !!busy(id),
  };
  function undoSeen(id) {
    const card = cardsOf(id)[0], v = seen.get(id);
    // пока запрос летит, свежая страница могла прийти ещё без отметки
    if (!(busy(id) || !card ? v && v[0] : card.classList.contains('is-watched'))) return;
    const queued = jobs.find((j) => j.id === id);
    if (card && R.myFilms && R.myFilms.card) R.myFilms.card(card, false);
    if (!queued) request(id, false);
    else if (queued.on) { unqueue(id); setSeen(id, false, false); lock(id); }   // ещё не отправлен: и не отправляем
  }
  async function toggleSeen(card) {
    const id = idOf(card), cb = nativeBox(card);
    if (!id || busy(id) || checking.has(id) || (cb && cb.disabled)) return;
    const on = !card.classList.contains('is-watched'), title = cardInfo(card).title;
    dropToast(id);
    let kind = kindOf(card);
    if (!kind) {
      checking.add(id);
      dressAll(id);
      kind = await askKind(card);
      checking.delete(id);
      if (kind) kinds.set(id, kind);
    }
    dressAll(id);
    if (kind !== 'film') { toast(kind ? 'Сериалы отмечаются на своей странице' : 'Не удалось проверить'); return; }
    // на странице фильма «Моя карта» за карточками не следит: говорим ей сами
    if (R.myFilms && R.myFilms.card) R.myFilms.card(card, on);
    request(id, on);
    if (!on) return;
    goldDust(card.querySelector('.kp-poster-img') || card);
    undos.set(id, toast((title ? '«' + title + '»' : 'Фильм') + ' отмечен просмотренным', () => undoSeen(id)));
  }

  // родной переключатель в списке рядами: свой запрос шлёт сайт, мы только помним
  document.addEventListener('change', (e) => {
    const cb = e.target;
    if (!cb || !cb.matches || !cb.matches('input[data-kp-watching]')) return;
    const id = cb.getAttribute('data-item-id');
    if (id) { dropToast(id); keepSeen(id, cb.checked, true); }
  }, true);
