//! «Мои фильмы»: что человек отметил просмотренным, для «Моей карты». Всё лежит в хранилище скрипта.
//! Единственный признак — флаг «просмотрено». Источники: карточки с ним на страницах, которые человек сам открывает (без
//! запросов), наша галочка на постере (R.myFilms.add / remove) и отметки на самой карте.
//! Отметка с карты уходит и на сайт: по щелчку человека, по одной, с паузой. Только при точном совпадении названия и года.
//! Сам запрос, проверка «фильм или сериал» и перекраска карточек общие с кнопкой «Просмотрено» (R.site из catalog-seen.js).
//! Ключ mf:<логин> = { f: { ключ: [название, подзаголовок, год, номер КП, когда, сайт, когда подтверждено сайтом] }, x: { id: 1 } — снятые,
//! s: { id: 1 } — сериалы (только счёт) }. Ключ — номер фильма на сайте, а пока он неизвестен, 'k<номер КП>'.
//! «сайт»: 1 отмечен на сайте, 0 только на карте, 2 на сайте не нашёлся, 3 не отправилось (можно повторить).
const rikiMyFilms = (() => {
  // вся разметка сайта, на которую мы смотрим, здесь
  const SEL = {
    card: 'a.kp-poster, .kp-item-row',
    link: 'a[href*="/item/view/"]',
    title: '.kp-item-row-name, .kp-poster-title',
    sub: '.kp-item-row-sub, .kp-poster-sub',
    meta: '.kp-item-row-meta, .kp-poster-sub, time, [class*="year"]',
    kind: '.kp-type',
    user: 'a[href^="/watchlist/"]',
  };
  const ID = /\/item\/view\/(\d+)/;
  const PAUSE = 1200, WAIT = 20000;

  const text = (n) => (n ? n.textContent.replace(/\s+/g, ' ').trim().slice(0, 200) : '');
  // у сериала «2011-2019» и «2011-...» год — первый
  const yearIn = (s) => { const m = /(?:^|[^\d])((?:19|20)\d\d)(?![\d.:-])/.exec(String(s || '').replace(/((?:19|20)\d\d)\s*[-–—]\s*(?:(?:19|20)\d\d(?![-.]\d)|\.{3}|…)/g, '$1')); return m ? +m[1] : 0; };

  // в сетке постеров года текстом нет; берём его из атрибутов, если сайт его туда положил. Голое число в подсказке не год: это может быть название
  const ATTRS = ['title', 'data-bs-title', 'data-bs-content', 'data-original-title', 'aria-label', 'alt'];
  function yearAttr(card) {
    for (const n of [card, ...card.querySelectorAll('*')]) {
      const own = /^(?:19|20)\d\d$/.exec(n.getAttribute('data-year') || '');
      if (own) return +own[0];
      // наши кнопки на обложке год не несут
      if (String(n.className).includes('kpr-')) continue;
      for (const a of ATTRS) {
        const m = /\(((?:19|20)\d\d)\)|(?:^|[^\d])((?:19|20)\d\d)\s*(?:г\.|год)|Год(?: выхода)?:?\s*((?:19|20)\d\d)/.exec(n.getAttribute(a) || '');
        if (m) return +(m[1] || m[2] || m[3]);
      }
    }
    return 0;
  }

  // ---------- хранилище ----------
  // отдельно на каждый аккаунт, если его видно по странице (ссылка «Я смотрю»); иначе общее
  let user = null;
  function account() {
    const a = D.querySelector(SEL.user), m = a && /^\/watchlist\/([^/?#]{1,64})/.exec(a.getAttribute('href'));
    if (m) { if (user !== m[1]) { user = m[1]; if (GM_getValue('mf.user') !== user) GM_setValue('mf.user', user); } }
    if (user === null) user = String(GM_getValue('mf.user', '') || '');
    return user;
  }
  const key = () => 'mf:' + account();
  const obj = (x) => (x && typeof x === 'object' ? x : {});
  const read = () => { const o = obj(GM_getValue(key(), null)); return { f: obj(o.f), x: obj(o.x), s: obj(o.s) }; };
  const listeners = new Set();
  let reason = '';   // откуда изменение: 'check' — ответ сайта на наведение, 'collected' — конец сбора
  const tell = (why = reason) => { for (const f of listeners) f(why); };
  // каждое изменение — чтение, правка, запись: соседняя вкладка могла успеть своё
  function change(run) {
    rikiBackup.touch();   // снимок прежнего, первый раз за день
    const data = read();
    if (run(data) === false) return false;
    GM_setValue(key(), data);
    tell();
    return true;
  }
  // запись о фильме; true, если что-то изменилось
  function put(data, k, info, site) {
    const old = data.f[k];
    delete data.x[k];
    if (info.kp) delete data.x['k' + info.kp];
    // тот же фильм, отмеченный раньше только на карте, теперь виден и на сайте
    if (info.kp && k !== 'k' + info.kp) delete data.f['k' + info.kp];
    const next = [info.title || (old && old[0]) || '', info.sub || (old && old[1]) || '', info.year || (old && old[2]) || 0,
      info.kp || (old && old[3]) || 0, (old && old[4]) || Date.now(), site];
    if (!next[0] && !next[3]) return false;
    // old[6] < 0: пришёл из копии, этот сайт его ещё не подтверждал
    if (old && old.slice(0, 6).join('\u0001') === next.join('\u0001') && !(site === 1 && old[6] < 0)) return false;
    next.push(site === 1 ? (old && old[5] === 1 && old[6] > 0 && old[6]) || Date.now() : 0);
    if (old && old[7]) next.push(old[7]);
    data.f[k] = next;
    return true;
  }
  const drop = (data, k) => {
    if (!data.f[k]) return false;
    const kp = data.f[k][3];
    delete data.f[k];
    data.x[k] = Date.now();   // когда снято: старая копия из файла это не вернёт
    if (kp) data.x['k' + kp] = data.x[k];   // сайт потом скажет «просмотрен»: снятое человеком не возвращаем
    return true;
  };
  // для кнопки «Просмотрено» на постере
  const add = (id, info = {}) => change((d) => put(d, String(id), info, 1));
  // сайт говорит «просмотрен» (проверка или история): фильм становится «вашим», кроме снятых человеком
  const seenOnSite = (id, info) => change((d) => (d.x[String(id)] || (info.kp && d.x['k' + info.kp]) ? false : put(d, String(id), info, 1)));
  const remove = (id) => change((d) => {
    if (drop(d, String(id))) return true;
    if (d.x[String(id)]) return false;
    d.x[String(id)] = Date.now();
  });
  // снимок берёт данные сразу, до очистки
  const clear = () => { stopBulk(); jobs.length = 0; rikiBackup.snapshot('перед очисткой'); GM_setValue(key(), { f: {}, x: {}, s: {} }); tell(); };

  // всё для карты: записи, новые первыми
  function all() {
    const d = read();
    const list = Object.entries(d.f).filter((x) => Array.isArray(x[1])).sort((a, b) => b[1][4] - a[1][4]);
    return { entries: list.map(([k, x]) => [k, x[0], x[1], x[2], x[3], x[5]]), serials: Object.keys(d.s).length,
      when: Object.fromEntries(list.map(([k, x]) => [k, x[4]])) };   // когда добавлен: для «Таблицы»
  }

  // ---------- карточка сайта ----------
  function cardInfo(card) {
    const link = card.matches('a') ? card : card.querySelector(SEL.link);
    const href = (link && link.getAttribute('href')) || '';
    const id = (ID.exec(href) || [])[1] || card.getAttribute('data-kp-item');
    if (!id || !/^\d+$/.test(id)) return null;
    const title = text(card.querySelector(SEL.title)), sub = text(card.querySelector(SEL.sub));
    const meta = [...card.querySelectorAll(SEL.meta)].map(text).join(' · ');
    const year = yearIn(meta) || yearIn((/\((?:19|20)\d\d\)\s*$/.exec(title) || [''])[0]) || yearAttr(card);
    const serial = card.dataset.kprSerial === '1' || kpFind.serial({ kind: text(card.querySelector(SEL.kind)), href, meta });
    return { id, title, sub, year, serial };
  }
  const seenOn = (card) => card.classList.contains('is-watched') || !!card.querySelector('input[data-kp-watching]:checked');
  const serialPath = () => /^\/(serial|docuserial|tvshow)(\/|$)/.test(location.pathname);

  // ---------- попутный сбор, без запросов ----------
  let watcher = null, timer = 0;
  const marked = new Map(), unmarked = new Set(), unflag = new Map();
  const own = new Set();   // фильмы, чьи карточки сейчас перекрашивает наша же отметка с карты
  function flush() {
    clearTimeout(timer);
    timer = 0;
    if (!marked.size && !unmarked.size && !unflag.size) return;
    change((d) => {
      let yes = false;
      for (const [id, x] of marked) {
        if (x.serial) { if (!d.s[id]) { d.s[id] = 1; delete d.f[id]; yes = true; } } else if (put(d, id, x, 1)) yes = true;
      }
      for (const id of unmarked) if (drop(d, id)) yes = true;
      // свежая страница сервера важнее памяти: фильм был отмечен на сайте, а теперь в списке без отметки — гаснет.
      // Без записи в x: отметят снова (например, с телефона) — вернётся
      for (const [id, at] of unflag) {
        const x = d.f[id];
        if (x && x[5] === 1 && !(x[6] < 0) && (x[6] || x[4]) < at && !marked.has(id) && !own.has(id) && !busy(id)) { delete d.f[id]; yes = true; }
      }
      marked.clear();
      unmarked.clear();
      unflag.clear();
      return yes;
    });
  }
  const later = () => { if (!timer) timer = setTimeout(flush, 600); };
  // fresh: отметку поставили сейчас. Иначе это то, что нарисовал сервер: снятое здесь старой копией страницы не вернётся
  function note(card, fresh) {
    if (!seenOn(card)) return;
    const x = cardInfo(card);
    if (!x || own.has(x.id) || (!fresh && read().x[x.id])) return;
    if (serialPath()) x.serial = true;
    unmarked.delete(x.id);
    marked.set(x.id, x);
    later();
  }
  function unmark(card) {
    const x = cardInfo(card);
    if (!x || own.has(x.id)) return;
    marked.delete(x.id);
    unmarked.add(x.id);
    later();
  }
  // на странице фильма не смотрим вовсе: там плеер всё время меняет разметку
  function watch() {
    if (watcher) { watcher.disconnect(); watcher = null; }
    if (!R.val('filmbase') || FILM_PAGE.test(location.pathname)) return;
    const main = D.querySelector('main#content');
    if (!main) return;
    for (const c of main.querySelectorAll(SEL.card)) note(c);
    watcher = new MutationObserver((list) => {
      for (const r of list) {
        const t = r.target;
        if (r.type === 'attributes') {
          if (!t.matches(SEL.card)) continue;
          if (t.classList.contains('is-watched')) note(t, true);
          else if (/(^|\s)is-watched(\s|$)/.test(r.oldValue || '')) unmark(t);
          continue;
        }
        for (const n of r.addedNodes) {
          if (n.nodeType !== 1) continue;
          if (n.matches(SEL.card)) note(n);
          else for (const c of n.querySelectorAll(SEL.card)) note(c);
        }
      }
    });
    watcher.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  }

  // ---------- отметка на сайте ----------
  // stop: сигнал того, кто спрашивал (ушли со страницы) — обрывает и чтение ответа
  async function timed(run, stop) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), WAIT), off = () => ctl.abort();
    if (stop) { if (stop.aborted) off(); else stop.addEventListener('abort', off); }
    try { return await run(ctl.signal); } finally { clearTimeout(t); if (stop) stop.removeEventListener('abort', off); }
  }
  // один запрос поиска сайта: фильмы из выдачи, а при serial — только то, что точно сериал (3D не берём никогда).
  // card — сама карточка из ответа (чужой документ)
  async function search(query, stop, serial) {
    const html = await timed(async (signal) => {
      const r = await fetch(new URL(/*@addr kp.search*/ + '?' + new URLSearchParams({ query }), location.origin),
        { credentials: 'same-origin', redirect: 'manual', signal });
      if (!r.ok) throw Object.assign(new Error('поиск: ответ ' + r.status), { status: r.status || 302 });
      return r.text();
    }, stop);
    const main = new DOMParser().parseFromString(html, 'text/html').querySelector('main#content');
    if (!main) throw new Error('поиск: незнакомая страница');
    const rows = [];
    for (const card of main.querySelectorAll(SEL.card)) {
      const c = cardInfo(card);
      if (!c || c.serial !== serial || /3d/i.test(text(card.querySelector(SEL.kind)))) continue;
      rows.push({ id: c.id, names: [c.title, /^[\s\d·,.-]*$/.test(c.sub) ? '' : c.sub], year: c.year, seen: seenOn(card), serial, card });
    }
    return { rows, more: !!main.querySelector('.pagination') };
  }
  // есть ли фильм на сайте: { state: 'yes', row: { id, seen, card } } | 'no' | 'doubt'. Не нашёлся сразу — одна попытка только по русскому.
  // stop — сигнал отмены; тогда же, если пошло видео, вторая попытка не делается: { state: 'later' }
  async function lookup(film, stop) {
    const query = kpFind.query(film.ru, film.orig);
    if (!query || !film.year) return { state: 'doubt' };
    const ask = async (q) => {
      const page = await search(q, stop, !!film.show), r = kpFind.pick(page.rows, film);
      return r.state === 'no' && page.more ? { state: 'doubt' } : r;
    };
    const first = await ask(query);
    if (first.state === 'yes' || !film.ru || query === film.ru) return first;
    await new Promise((ok) => setTimeout(ok, PAUSE));
    if (stop && (stop.aborted || playing())) return { state: 'later' };
    const second = await ask(film.ru);
    return second.state === 'no' ? first : second;
  }
  async function findOnSite(x) {
    const [title, sub, year] = x;
    const r = await lookup({ ru: title, orig: sub || title, year });
    return r.state === 'yes' ? { id: r.row.id, seen: r.row.seen } : null;
  }

  // ---------- есть ли на сайте: по задержке на фильме, по одному запросу за раз, с паузой ----------
  let shut = false, checks = Promise.resolve(), checkedAt = 0;   // shut: сайт просит притормозить или не пускает
  const unsure = new Set();
  const playing = () => [...D.querySelectorAll('video')].some((v) => !v.paused);
  // очередь общая: проверки на карте и карточки «Похожих» — по одной, с паузой
  function queued(run) {
    const next = checks.then(async () => {
      const wait = checkedAt + PAUSE - Date.now();
      if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
      return run();
    });
    checks = next.catch(() => {});
    return next;
  }
  // спросить сайт и запомнить ответ. absent: «нет на сайте» запоминать и для базы — тогда месяц «Моя карта» фильм не советует
  async function ask(film, stop, absent) {
    const r = await lookup(film, stop);
    rikiSiteCards.keep(film.kp, r);
    reason = 'check';
    try {
      if (r.state === 'yes') {
        noteSite(film.kp, true, r.row.id, r.row.seen);
        // «Моя карта» только про фильмы: у части сериалов есть фильм с тем же названием и годом
        if (r.row.seen && !film.show && R.val('filmbase')) seenOnSite(r.row.id, { title: film.ru || film.orig, sub: film.orig, year: film.year, kp: film.kp });
      } else if (r.state === 'no' && absent) noteSite(film.kp, false);
      else if (r.state === 'doubt') unsure.add(film.kp);
    } finally { reason = ''; }
    return r;
  }
  function check(film) {
    return queued(async () => {
      if (shut || !film.kp || !film.year || unsure.has(film.kp) || readSite()[film.kp] || playing()) return;
      try {
        await ask(film, undefined, true);
      } catch (e) {
        if (e && [429, 403, 302].includes(e.status)) shut = true; else unsure.add(film.kp);
        console.warn('[Kinopub: мои фильмы] проверка на сайте:', e && e.message);
      }
      checkedAt = Date.now();
    });
  }
  // для карточки сайта (similar.js): ответ из кеша site-cards.js, иначе lookup, или { state: 'later' } — сейчас не спрашивали
  // (видео, отмена). Отказ сайта — исключением: когда спрашивать снова, решает вызывающий. Один фильм дважды сразу не спрашиваем
  const pending = new Map();   // номер КП -> [обещание, сигнал спросившего]
  function find(film, stop) {
    const same = pending.get(film.kp);
    if (same && !same[1].aborted) return same[0];
    const next = queued(async () => {
      if (stop.aborted) return { state: 'later' };
      const kept = rikiSiteCards.get(film.kp);
      if (kept) return kept;
      if (playing()) return { state: 'later' };
      if (unsure.has(film.kp)) return { state: 'doubt' };
      try {
        return await ask(film, stop);
      } catch (e) {
        if (stop.aborted) return { state: 'later' };
        if (![429, 403, 302].includes(e && e.status)) unsure.add(film.kp);
        throw e;
      } finally { checkedAt = Date.now(); }
    });
    pending.set(film.kp, [next, stop]);
    const done = () => { const x = pending.get(film.kp); if (x && x[0] === next) pending.delete(film.kp); };
    next.then(done, done);
    return next;
  }
  // строка для карточки
  function onSite(kp) {
    const v = readSite()[kp];
    if (v) return 'На Kinopub: ' + (v[1] ? (v[3] ? 'есть, просмотрен' : 'есть, не просмотрен') : 'нет');
    return unsure.has(kp) ? 'На Kinopub: не удалось определить' : shut ? 'На Kinopub: сайт пока не отвечает на проверки' : '';
  }

  // ---------- сбор из истории: только чтение, по странице за раз ----------
  // Берутся только карточки фильмов с отметкой «просмотрено». Сама запись в истории, дата и позиция ничего не значат и не хранятся.
  // col:<логин> = { next: с какой страницы продолжать, page, total, n: собрано, ids, again: повторный обход } | { done, n, ids }
  const colKey = () => 'col:' + account();
  let col = null, stopCol = false;
  const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const pageOf = (u) => +u.searchParams.get('page') || 1;
  const STOPPED = {
    429: 'Сайт просит подождать. Нажмите позже — продолжим с того же места.',
    403: 'Сайт не пускает. Нажмите позже — продолжим с того же места.',
    302: 'Сайт просит войти. Войдите на Kinopub и нажмите ещё раз.',
  };
  async function collect() {
    if (col && col.running) return;
    const saved = obj(GM_getValue(colKey(), null));
    const st = saved.next ? saved : { next: '/history', page: 0, total: 0, n: 0, ids: [], again: !!saved.done };
    let message = '';
    stopCol = false;
    col = { ...st, running: true };
    tell();
    try {
      while (st.next && !stopCol) {
        if (playing()) { col.note = 'пауза: идёт фильм'; tell(); await pause(2000); continue; }
        const url = new URL(st.next, location.origin);
        const r = await timed((signal) => fetch(url, { credentials: 'same-origin', redirect: 'manual', signal }));
        if (!r.ok) throw Object.assign(new Error('история: ответ ' + r.status), { status: r.status || 302 });
        const main = new DOMParser().parseFromString(await r.text(), 'text/html').querySelector('main#content');
        if (!main) throw new Error('история: незнакомая страница');
        // у истории есть отдельная вкладка фильмов: сериалы не листаем
        if (!st.page && !url.pathname.endsWith('/movie')) {
          const tab = main.querySelector('a[href^="/history/index/"][href$="/movie"]');
          if (tab) { st.next = tab.getAttribute('href'); await pause(PAUSE); continue; }
        }
        const cards = [...main.querySelectorAll(SEL.card)], marked = cards.filter(seenOn);
        if (!st.page && cards.length && !marked.length) {
          message = 'На странице истории есть фильмы, но ни одной отметки «просмотрено». Собирать по этой странице нечего.';
          break;
        }
        let fresh = 0;
        for (const card of marked) {
          const c = cardInfo(card);
          if (!c || c.serial) continue;
          const d = read();
          if (d.f[c.id] || d.x[c.id]) continue;   // уже есть или снято человеком
          fresh++;
          if (seenOnSite(c.id, { title: c.title, sub: c.sub, year: c.year })) { st.n++; st.ids.push(c.id); }
        }
        const links = [...main.querySelectorAll('.pagination a[href]')].map((a) => new URL(a.getAttribute('href'), url));
        const cur = pageOf(url), after = links.find((u) => u.pathname.startsWith('/history') && pageOf(u) === cur + 1);
        st.page++;
        st.total = Math.max(st.total, cur, ...links.map(pageOf));
        // повторный обход: целая страница отмеченного уже известна — дальше только старое
        st.next = after && !(st.again && marked.length && !fresh) ? after.pathname + after.search : '';
        GM_setValue(colKey(), st.next ? st : { done: 1, n: st.n, ids: st.ids });
        col = { ...st, running: true };
        tell();
        if (st.next) await pause(PAUSE);
      }
    } catch (e) {
      message = STOPPED[e && e.status] || 'Не получилось прочитать страницу истории. Нажмите ещё раз — продолжим.';
      console.warn('[Kinopub: мои фильмы] сбор из истории:', e && e.message);
    }
    col = { ...st, running: false, message, finished: !st.next && !message };
    if (st.n) rikiBackup.touch(true);   // после сбора сегодняшний снимок должен быть полным
    tell('collected');
  }
  const stopCollect = () => { stopCol = true; };
  const collecting = () => col;

  // ---------- очередь к сайту ----------
  // на сайт пишем только по щелчку человека; по одному фильму за раз, с паузой
  const jobs = [];   // { k, on, entry, bulk }
  let working = null, bulk = null;   // bulk: { done, total }
  const busy = (k) => (working && working.k === k) || jobs.some((j) => j.k === k);
  const setSite = (k, site) => change((d) => { if (!d.f[k]) return false; d.f[k][5] = site; d.f[k][6] = site === 1 ? Date.now() : 0; });
  async function send(job) {
    let { k } = job;
    const entry = job.entry;
    let id = k[0] === 'k' ? '' : k, seen = null;
    try {
      if (!id) {
        const found = await findOnSite(entry);
        if (!found) { setSite(k, 2); return; }
        ({ id, seen } = found);
      }
      // отметку шлём только точному фильму
      const kind = await R.site.kind(id);
      if (kind === 'serial') { if (job.on) setSite(k, 2); return; }
      if (kind !== 'film') throw new Error('тип неизвестен');
      // пока искали и проверяли, отметку могли снять
      if (job.gone) return;
      if (k !== id) {
        change((d) => { const x = d.f[k]; if (!x) return false; d.f[id] = x; delete d.f[k]; delete d.x[id]; });
        k = job.k = id;
      }
      own.add(id);
      try {
        if (seen !== job.on) await R.site.mark(id, job.on); else R.site.painted(id, job.on);
      } finally { setTimeout(() => own.delete(id), 0); }   // после того как наблюдатель увидит перекраску
      if (job.on) setSite(k, 1);
      R.changed();
    } catch (e) {
      if (e && e.cancelled) return;
      // снять не получилось: свежая страница сайта вернёт фильм на карту
      if (!job.on && k[0] !== 'k') change((d) => { if (!d.x[k]) return false; delete d.x[k]; });
      console.warn('[Kinopub: мои фильмы] отметка на сайт не прошла:', e && e.message);
      if (job.on) setSite(k, 3);
      // сайт просит притормозить или не пускает: остальное не шлём
      if (e && (e.status === 429 || e.status === 403 || e.status === 302)) { for (const j of jobs.splice(0)) if (j.on) setSite(j.k, 3); bulk = null; }
    }
  }
  async function pump() {
    if (working || !jobs.length) return;
    working = jobs.shift();
    tell();
    await send(working);
    if (working.bulk && bulk) { bulk.done++; if (!jobs.some((j) => j.bulk)) bulk = null; }
    await new Promise((ok) => setTimeout(ok, PAUSE));
    working = null;
    tell();
    pump();
  }
  function unqueue(k) {
    for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].k === k) jobs.splice(i, 1);
    if (working && working.k === k) working.gone = true;
  }
  // отметка с карты. send: уходит ли она на сайт (в быстром старте — нет, только общей кнопкой)
  function mark(film, toSite) {
    const k = 'k' + film.kp;
    change((d) => put(d, k, { title: film.ru || film.orig, sub: film.orig, year: film.year, kp: film.kp }, 0));
    if (toSite) queue([k]);
  }
  function queue(keys, asBulk) {
    const d = read();
    let n = 0;
    for (const k of keys) {
      const x = d.f[k];
      if (!x || x[5] === 1 || busy(k)) continue;
      jobs.push({ k, on: true, entry: x, bulk: !!asBulk });
      n++;
    }
    if (asBulk && n) bulk = { done: bulk ? bulk.done : 0, total: (bulk ? bulk.total : 0) + n };
    pump();
  }
  // снять отметку по всем записям фильма; что было на сайте, снимается и там. Возвращает «вернуть»
  function unmarkKeys(keys) {
    const d = read(), was = keys.map((k) => [k, d.f[k]]).filter((x) => x[1]);
    const sent = [];
    for (const [k, x] of was) {
      const flying = working && working.k === k;
      unqueue(k);
      if (k[0] !== 'k' && (x[5] === 1 || flying)) sent.push([k, x]);
    }
    change((data) => { for (const [k] of was) drop(data, k); });
    for (const [k, x] of sent) jobs.push({ k, on: false, entry: x });
    pump();
    return () => {
      for (const [k] of sent) unqueue(k);
      // [7]: когда вернули. Без этого копия, снятая между «снял» и «вернул», считалась бы новее
      change((data) => { for (const [k, x] of was) { const y = x.slice(); while (y.length < 7) y.push(0); y[7] = Date.now(); data.f[k] = y; delete data.x[k]; } });
      for (const [k, x] of sent) jobs.push({ k, on: true, entry: x });
      pump();
    };
  }
  function stopBulk() {
    for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].bulk) jobs.splice(i, 1);
    bulk = null;
    tell();
  }
  const waiting = () => Object.entries(read().f).filter(([k, x]) => x[5] === 0 && !busy(k)).map((x) => x[0]);

  function start() { if (!R.val('filmbase')) { watch(); return; } account(); watch(); }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start, { once: true }); else start();
  D.addEventListener('kp-softnav:before', () => { flush(); if (watcher) { watcher.disconnect(); watcher = null; } });
  D.addEventListener('kp-softnav:load', start);
  window.addEventListener('pagehide', flush);
  R.on('filmbase', start);

  // для кнопки «Просмотрено» и разбора карточек (catalog-seen.js)
  R.myFilms = {
    add, remove,
    card: (card, on) => { const x = cardInfo(card); if (x && !x.serial) { if (on) add(x.id, x); else remove(x.id); } },
    unflagged: (id, at) => { if (R.val('filmbase')) { unflag.set(String(id), at); later(); } },
  };
  return {
    account, raw: read, change, tell, add, remove, clear, all, mark,cardInfo, seenOn, lookup, check, find, onSite, seenOnSite, collect, stopCollect, collecting, unmark: unmarkKeys, queue, waiting, stopBulk, busy,
    progress: () => bulk && { done: bulk.done, total: bulk.total },
    listen: (f) => { listeners.add(f); return () => listeners.delete(f); },
  };
})();
