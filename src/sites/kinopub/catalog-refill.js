//! догрузка: после скрытия на странице списка осталось мало — дописываем следующие страницы того же списка (адрес берётся из «›»
//! пагинации, поэтому фильтры и сортировка те же). Пока ничего не скрыто, запросов нет.
  // ---------- догрузка ----------
  const MIN = 18, BUDGET = 3, PAUSE = 800;
  let budget = BUDGET, gen = 0, timer = 0, loading = false, ctl = null, failed = false;
  let first = 0;          // сколько карточек было на самой странице
  let added = [];         // дописанные нами узлы
  let more = null;

  const PLACE = 'kpr-scroll', PLACES = 8, DEEP = 10, WAIT = 15000;   // место: сколько адресов помним, страниц и мс на возврат
  let want = 0, giveUp = 0;   // куда вернуться, пока не 0

  const NEXT = '.pagination li.next:not(.disabled) > a[href], .pagination a[rel="next"][href]';
  const nextLink = (root) => root.querySelector(NEXT);
  // одна сетка с фильмами на странице; разделы (награды, история по дням) не дописываем
  function onlyBox(root) {
    const boxes = [...root.querySelectorAll('.kp-grid, .kp-item-rows')].filter((b) => !b.closest('#kpr-graveyard') && b.querySelector('a[href*="/item/view/"]'));
    return boxes.length === 1 ? boxes[0] : null;
  }
  function need() {
    const m = main();
    if (!m || document.documentElement.classList.contains('kpr-set') || filmId() || OWN_LISTS.test(location.pathname) || document.readyState === 'loading') return null;
    const box = onlyBox(m), link = box && nextLink(m);
    if (!link) return null;
    let total = 0, hidden = 0;
    for (const c of filmCards(box)) { total++; if (c.hasAttribute('data-riki-hide')) hidden++; }
    if (!first) first = total;
    const short = want && document.documentElement.scrollHeight < want + window.innerHeight;   // возврат места: высоты ещё мало
    if (!short && (!hidden || total - hidden >= Math.min(MIN, first))) return null;
    let url;
    try { url = new URL(link.getAttribute('href'), location.href); } catch (e) { return null; }
    if (url.origin !== location.origin || url.pathname !== location.pathname) return null;
    return { box, link, url };
  }
  function moreButton(n) {
    if (!n || loading || (budget > 0 && !failed)) { if (more) { more.remove(); more = null; } return; }
    if (more && more.isConnected) return;
    more = el('div', 'kpr-more');
    const b = el('button', 'btn btn-secondary', 'Ещё');
    b.type = 'button';
    b.addEventListener('click', (e) => { if (!e.isTrusted) return; budget = BUDGET; failed = false; more.remove(); more = null; later(); });
    more.appendChild(b);
    n.box.after(more);
  }
  function later() {
    if (want) hold();
    if (timer || loading) return;
    let n = need();
    if (want && (!n || budget <= 0 || failed)) { settle(); n = need(); }
    if (!n || budget <= 0 || failed) { moreButton(n); return; }
    if (more) { more.remove(); more = null; }
    const g = gen;
    timer = setTimeout(() => { timer = 0; if (g === gen) load(); }, want ? 150 : PAUSE);
  }
  // по одному запросу за раз
  async function load() {
    const n = !loading && document.visibilityState === 'visible' && need();
    if (!n) return;
    const g = gen;
    loading = true;
    budget--;
    ctl = new AbortController();
    try {
      const r = await fetch(n.url.href, { credentials: 'same-origin', signal: ctl.signal });
      if (!r.ok || new URL(r.url).pathname !== n.url.pathname) throw new Error('ответ ' + r.status);
      // видео прячем от разбора: настоящий <video> в разобранном документе начал бы качаться
      const doc = new DOMParser().parseFromString((await r.text()).replace(/<(\/?)video(?=[\s/>])/gi, '<$1kpr-video'), 'text/html');
      if (g !== gen || !n.box.isConnected) return;
      const root = doc.querySelector('main#content'), box = root && onlyBox(root);
      if (!box) throw new Error('на следующей странице нет списка');
      const have = new Set(filmCards(n.box).map(idOf));
      for (const c of filmCards(box)) {
        const id = idOf(c);
        if (have.has(id)) continue;
        have.add(id);
        let unit = c;
        while (unit.parentElement && unit.parentElement !== box) unit = unit.parentElement;
        const node = document.importNode(unit, true);
        for (const x of node.querySelectorAll('script')) x.remove();
        for (const card of node.matches(CARD) ? [node] : node.querySelectorAll(CARD)) mark(card);   // до вставки: не мелькнёт
        const inner = node.querySelector('[data-riki-hide]');   // карточка в обёртке: прячем и обёртку
        if (inner) setMark(node, inner.getAttribute('data-riki-hide'));
        n.box.appendChild(node);
        added.push(node);
      }
      // «›» ведёт дальше уже показанного; на последней странице гаснет
      const next = nextLink(root);
      if (next) n.link.setAttribute('href', next.getAttribute('href'));
      else { const li = n.link.closest('li'); if (li) li.classList.add('disabled'); }
    } catch (e) {
      if (g === gen) { failed = true; console.warn('[Kinopub: каталог] следующая страница не загрузилась:', e && e.message); }
    } finally {
      if (g === gen) { loading = false; refresh(); }
    }
  }
  // прокрутка в самом низу даёт ещё три страницы
  window.addEventListener('wheel', (e) => {
    if (!e.isTrusted || e.deltaY <= 0 || budget > 0) return;
    if (window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 200) return;
    budget = BUDGET;
    later();
  }, { passive: true });

  // ---------- место после «Назад» и перезагрузки: браузер прокручивает раньше, чем догрузка вернёт высоту ----------
  const places = () => { try { const x = JSON.parse(sessionStorage.getItem(PLACE)); return Array.isArray(x) ? x : []; } catch (e) { return []; } };
  window.addEventListener('pagehide', () => {
    if (filmId()) return;
    const list = places().filter((p) => p[0] !== location.href);
    list.push([location.href, Math.round(window.scrollY)]);
    try { sessionStorage.setItem(PLACE, JSON.stringify(list.slice(-PLACES))); } catch (e) { /* без места прокрутки */ }
  });
  const TOUCHED = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  const byHand = (e) => { if (e.isTrusted) settle(); };   // человек сам прокручивает или щёлкает: не мешаем
  function settle() {
    if (!want) return;
    want = 0;
    clearTimeout(giveUp);
    budget = BUDGET;
    for (const t of TOUCHED) window.removeEventListener(t, byHand, true);
  }
  function hold() {
    window.scrollTo({ top: want, behavior: 'instant' });
    if (document.documentElement.scrollHeight >= want + window.innerHeight) settle();
  }
  window.addEventListener('load', () => {
    const nav = performance.getEntriesByType('navigation')[0];
    const saved = nav && (nav.type === 'back_forward' || nav.type === 'reload') && places().find((p) => p[0] === location.href);
    if (!saved || !(saved[1] > 0) || filmId() || document.documentElement.classList.contains('kpr-set')) return;
    want = saved[1];
    budget = DEEP;
    for (const t of TOUCHED) window.addEventListener(t, byHand, { capture: true, passive: true });
    giveUp = setTimeout(settle, WAIT);
    later();
  }, { once: true });

  // ---------- мягкие переходы: дописанное переживает «Назад» и «Вперёд» ----------
  const kept = new Map();   // адрес -> { nodes, next, last, first, y }
  let pageUrl = location.pathname + location.search, popped = false;
  window.addEventListener('popstate', () => { popped = true; });
  window.addEventListener('click', () => { popped = false; }, true);   // щелчок = новый переход, а не «Назад»
  function leavePage() {
    const m = main(), link = m && m.querySelector('.pagination li.next > a[href]');
    if (added.length) {
      kept.set(pageUrl, { nodes: added, next: link && link.getAttribute('href'), last: !!link && link.parentElement.classList.contains('disabled'), first, y: window.scrollY });
      if (kept.size > 5) kept.delete(kept.keys().next().value);
    } else kept.delete(pageUrl);
    gen++;
    clearTimeout(timer);
    timer = 0;
    if (ctl) ctl.abort();
    loading = failed = false;
    budget = BUDGET;
    first = 0;
    added = [];
  }
  function enterPage() {
    pageUrl = location.pathname + location.search;
    const k = popped && kept.get(pageUrl), m = main(), box = k && m && onlyBox(m);
    popped = false;
    if (!box) return;
    first = k.first;
    const have = new Set(filmCards(box).map(idOf));
    for (const node of k.nodes) {
      const card = node.matches(CARD) ? node : node.querySelector(CARD);
      if (!card || have.has(idOf(card))) continue;
      mark(card);
      box.appendChild(node);
      added.push(node);
    }
    const link = m.querySelector('.pagination li.next > a[href]');
    if (link && k.next) { link.setAttribute('href', k.next); link.parentElement.classList.toggle('disabled', k.last); }
    refresh();
    window.scrollTo({ top: k.y, behavior: 'instant' });
  }
