//! «Моя карта»: другие виды тех же данных — «Полки», «Таблица», «Люди», «Годы». Переключатель стоит в шапке карты,
//! слой лежит поверх холста, сама карта не меняется и под ним не рисуется. Данные считает mymap-views-calc.js в том же
//! Worker, что и граф, и только пока открыт один из видов. Карточка фильма — та же, что на карте (card() из mymap.js).
//! К Kinopub отсюда запросов нет: только те, что делают кнопки карточки и задержка на фильме. Строки базы — только текстом.
function rikiViews() { return rikiViews.one || (rikiViews.one = rikiViewsMake()); }
function rikiViewsMake() {
  const NAMES = [['map', 'Карта'], ['shelves', 'Полки'], ['table', 'Таблица'], ['people', 'Люди'], ['years', 'Годы']];
  const ROW = 52, SHELF = 60, PEOPLE = 60;
  const REST = ['Разное', 'Остальное'];
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const num = (n) => Number(n).toLocaleString('ru-RU');
  const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c);
  const films = (n) => num(n) + ' ' + plural(n, 'фильм', 'фильма', 'фильмов');
  const day = (t) => (t ? new Date(t).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '');
  const flat = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е');
  const WHERE = { 0: 'только на карте', 1: 'Kinopub', 2: 'нет на Kinopub', 3: 'не отправилось' };

  let api = null, view = 'map', tabs = null, layer = null, data = null, made = null, turn = 0, unlisten = null;
  let card = null, lookTimer = 0, rows = null, sizer = null, st = null;
  // next: свежие данные, пришедшие, пока вид на экране. Порядок строк и карточек меняется только по действию человека
  let next = null, painted = false, keepTimer = 0;
  const STORE = 'kpr-mm-views';
  const fresh = () => ({
    open: new Set(), limit: new Map(), sideways: new Map(), top: new Map(),
    sort: { key: 'added', dir: -1 }, find: '', group: '', country: '', decade: '', mark: '',
    role: 'd', person: '', people: PEOPLE, missed: new Map(),
    span: null, legend: -1, ranges: new Map(), buried: new Set(),
  });
  // место прокрутки, раскрытое, сортировка и фильтры переживают «Назад» и обновление страницы (только эта вкладка)
  function keep() {
    clearTimeout(keepTimer);
    if (!st) return;
    const { find, group, country, decade, mark, role, person, people, span, legend, sort } = st;
    try {
      sessionStorage.setItem(STORE, JSON.stringify({ view, find, group, country, decade, mark, role, person, people, span, legend, sort,
        open: [...st.open], limit: [...st.limit], sideways: [...st.sideways], top: [...st.top] }));
    } catch (e) {}
  }
  const keepSoon = () => { clearTimeout(keepTimer); keepTimer = setTimeout(keep, 150); };
  // хранилище общее со страницей сайта: берём только то, что похоже на наше
  function kept() {
    const s = fresh();
    try {
      const x = JSON.parse(sessionStorage.getItem(STORE));
      if (!x || typeof x !== 'object') return s;
      for (const k of ['find', 'group', 'country', 'decade', 'mark', 'person']) if (typeof x[k] === 'string') s[k] = x[k].slice(0, 200);
      if (x.role === 'a') s.role = 'a';
      if (x.people > 0) s.people = Math.min(x.people, 800);
      if (Number.isInteger(x.legend)) s.legend = x.legend;
      if (Array.isArray(x.span) && x.span.length === 2 && x.span.every(Number.isInteger)) s.span = x.span;
      if (x.sort && typeof x.sort.key === 'string') s.sort = { key: x.sort.key.slice(0, 10), dir: x.sort.dir === -1 ? -1 : 1 };
      if (Array.isArray(x.open)) s.open = new Set(x.open.map(String));
      for (const k of ['limit', 'sideways', 'top']) if (Array.isArray(x[k])) s[k] = new Map(x[k].filter((p) => Array.isArray(p) && typeof p[1] === 'number'));
      s.view = String(x.view);
    } catch (e) {}
    return s;
  }

  const button = (cls, text, run) => {
    const b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', (e) => { if (e.isTrusted && api) run(e); });
    return b;
  };
  const S = () => api && api.S();

  // ---------- переключатель ----------
  function mount(a) {
    api = a;
    st = kept();
    window.addEventListener('pagehide', keep);
    const { frame, h1, pathB, side } = S().ui;
    tabs = el('div', 'kpr-vw-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Вид');
    for (const [id, name] of NAMES) {
      const b = button('', name, () => set(id));
      b.setAttribute('role', 'tab');
      b.dataset.view = id;
      tabs.append(b);
    }
    h1.after(tabs);
    layer = el('div', 'kpr-vw');
    layer.hidden = true;
    frame.append(layer);
    // «Путь» и подсветка из «Что из этого следует» живут на карте: уходим на неё
    pathB.addEventListener('click', () => { if (view !== 'map') set('map'); }, true);
    side.addEventListener('click', (e) => { if (view !== 'map' && S().opt.panel === 'sum' && e.target.closest('.kpr-pill')) set('map'); }, true);
    frame.addEventListener('pointerdown', (e) => { if (card && !card.box.contains(e.target) && !e.target.closest('[data-kp]')) closeCard(); }, true);
    unlisten = rikiMyFilms.listen(() => { if (card) setTimeout(paintCard, 0); });
    sizer = new ResizeObserver(() => {
      if (!data || view === 'map') return;
      if (view === 'table' && body().querySelector('table')) {
        if (columnsOff(body().clientWidth).join() !== wide.join()) render(); else window_();
      }
      placeCard();
    });
    sizer.observe(layer);
    // в этой вкладке уже смотрели какой-то вид: возвращаем его, а не тот, что выбрали в соседней
    const saved = NAMES.some((x) => x[0] === st.view) ? st.view : GM_getValue('mm.view', 'map');
    apply(NAMES.some((x) => x[0] === saved) ? saved : 'map');
  }
  function unmount() {
    keep();
    window.removeEventListener('pagehide', keep);
    if (unlisten) unlisten();
    if (rows) rows.disconnect();
    if (sizer) sizer.disconnect();
    clearTimeout(lookTimer);
    api = unlisten = rows = sizer = data = next = made = card = tabs = layer = st = null;
    painted = false;
    view = 'map';
    turn++;
  }
  function set(name) {
    if (!api || name === view) return;
    GM_setValue('mm.view', name);
    apply(name);
    keep();
  }
  function apply(name) {
    const me = S(), { frame, stage, toasts } = me.ui, away = name !== 'map';
    closeCard();
    view = name;
    for (const b of tabs.children) {
      const on = b.dataset.view === name;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on);
      b.tabIndex = on ? 0 : -1;
    }
    frame.classList.toggle('kpr-vw-on', away);
    layer.hidden = !away;
    me.away = away;
    // «Отмечено · Вернуть» должна быть видна и поверх других видов
    (away ? frame : stage).append(toasts);
    if (!away) { api.request(); return; }
    me.picked = me.hover = -1;
    build();
    compute();
  }

  // ---------- данные ----------
  function update() {
    if (api && view !== 'map') compute();
  }
  function note(text, ...more) {
    const box = el('div', 'kpr-vw-note');
    box.append(el('p', '', text), ...more);
    return box;
  }
  async function compute() {
    const me = S(), now = ++turn;
    if (!me.data) {
      // база не пришла: сообщение и «Повторить» уже нарисованы картой, повторяем их здесь
      const failed = me.ui.note.querySelector('button');
      body().replaceChildren(failed ? note('База фильмов не загрузилась. Проверьте интернет или блокировщик.', button('btn btn-primary', 'Повторить', () => failed.click())) : note('Открываю…'));
      return;
    }
    if (made === me.data) { render(); return; }
    const source = me.data;
    try {
      const mine = rikiMyFilms.all(), deny = await api.deny();
      const groups = source.groups.map((g, i) => [g.label, source.nodes.filter((n) => n.src && n.group === i).map((n) => n.kp)]);
      const r = await api.ask('views', { op: 'main', entries: mine.entries, absent: absent(), deny, skip: api.buried(), groups });
      if (!api || now !== turn) return;
      const got = prepare(r, mine, source, deny);
      made = source;
      // вид уже на экране и фильтры те же (ответ сайта, отметка из фона, своя отметка): меняем только на месте
      if (painted && data && data.films.length + data.lost.length && data.rules === got.rules) { next = got; patch(); } else { take(got); render(); }
    } catch (e) {
      if (!api || now !== turn) return;
      console.info('[Kinopub: моя карта]', e.message || e);
      body().replaceChildren(note('Не получилось посчитать.', button('btn btn-primary', 'Повторить', compute)));
    }
  }
  function take(got) {
    data = got;
    next = null;
    st.missed.clear();
    st.ranges.clear();
  }
  const latest = () => next || data;
  function patch() {
    const lost = new Map(next.lost.map((f) => [f.id, f]));
    for (const f of data.films) {
      const n = next.byKp.get(f.kp);
      f.gone = !n;
      if (n) Object.assign(f, { site: n.site, keys: n.keys, as: n.as });
    }
    for (const f of data.lost) {
      const n = lost.get(f.id);
      f.gone = !n;
      if (n) f.site = n.site;
    }
    paint();
  }
  function paint() {
    for (const b of layer.querySelectorAll('.kpr-vw-film')) mark_(b, latest().byKp.has(+b.dataset.kp));
    const tb = body().querySelector('tbody');
    if (view === 'table' && tb) {
      const at = document.activeElement, row = at && at.closest('.kpr-vw-line');
      tb.dataset.from = '';
      window_();
      const again = row && body().querySelector(`.kpr-vw-line[data-i="${row.dataset.i}"] .c-name .a`);
      if (again) again.focus({ preventScroll: true });
    }
    if (card) paintCard();
  }
  function mark_(b, seen) {
    b.classList.toggle('seen', seen);
    b.classList.toggle('no', st.buried.has(+b.dataset.kp));
    b.setAttribute('aria-label', `${b.title}: ${seen ? 'смотрели' : 'не смотрели'}`);
  }
  function prepare(r, mine, source, deny) {
    const byKp = new Map(r.films.map((f) => [f.kp, f]));
    const added = (keys) => Math.min(...keys.map((k) => mine.when[k] || Infinity));
    for (const f of r.films) { f.added = added(f.keys); if (!Number.isFinite(f.added)) f.added = 0; }
    const lost = new Set(r.lost);
    const gone = mine.entries.filter((e) => lost.has(e[0])).map(([id, title, sub, year, , site]) => ({ id, ru: title, orig: sub, year, site, added: mine.when[id] || 0, lost: true }));
    const shelves = r.groups.map((g, i) => {
      const cluster = S().clusters.get('g' + g.label);
      const list = g.kps.map((kp) => byKp.get(kp)).filter(Boolean).sort((a, b) => a.year - b.year || a.kp - b.kp);
      // советы графа: серые узлы этой же группы
      const next = i < source.groups.length ? source.nodes.filter((n) => !n.src && n.group === i && !byKp.has(n.kp)).sort((a, b) => a.rank - b.rank) : [];
      return { label: g.label, color: cluster && !REST.includes(g.label) ? cluster.color % 9 : -1, films: list, next, dir: g.dir, actor: g.actor };
    }).filter((g) => g.films.length).sort((a, b) => REST.includes(a.label) - REST.includes(b.label) || b.films.length - a.films.length);
    shelves.forEach((g, i) => { for (const f of g.films) { f.group = i; f.color = g.color; } });
    return { byKp, films: r.films, lost: gone, shelves, persons: r.persons, empty: r.empty, first: r.first, now: r.now, deny, rules: JSON.stringify(cut.get()) };
  }

  // ---------- общее ----------
  // каркас вида: строка управления (переживает пересчёт, чтобы не терять набранное) и место под содержимое
  function build() {
    if (rows) rows.disconnect();
    rows = null;
    layer.replaceChildren(el('div', 'kpr-vw-bar'), el('div', 'kpr-vw-body'));
    layer.dataset.view = view;
    painted = false;
    body().addEventListener('scroll', () => {
      st.top.set(view, body().scrollTop);
      keepSoon();
      if (view === 'table') window_();
      if (card) placeCard();
    }, { passive: true });
  }
  const body = () => layer.lastElementChild;
  const head = () => layer.firstElementChild;
  function render() {
    if (next) take(next);
    painted = true;
    const box = body(), top = st.top.get(view) || 0;
    if (!data.films.length && !data.lost.length) {
      head().replaceChildren();
      box.replaceChildren(note('Здесь появятся ваши фильмы: отметьте, что смотрели.',
        button('btn btn-primary', 'Добавить фильмы', () => api.panel('quick')),
        button('btn btn-secondary', 'Собрать из истории', () => rikiMyFilms.collect())));
      return;
    }
    if (view === 'shelves') shelves(box); else if (view === 'table') table(box); else if (view === 'people') people(box); else years(box);
    if (view === 'table') window_();
    box.scrollTop = top;
    if (view === 'table') window_();
    keep();
  }

  // плитка фильма: постер, а пока его нет — крупное название на цвете полки
  function tile(f, seen, color, note_) {
    const b = button('kpr-vw-film' + (seen ? ' seen' : ''), '', () => openCard(f, b));
    const name = f.ru || f.orig;
    b.dataset.kp = f.kp;
    if (color >= 0) b.dataset.g = color;
    if (next) seen = next.byKp.has(f.kp);
    if (st.buried.has(f.kp)) b.classList.add('no');
    const pic = el('span', 'kpr-vw-pic'), back = el('span', 'kpr-vw-noimg'), img = posterImg();
    back.append(el('b', '', name), el('small', '', f.year));
    img.loading = 'lazy';
    img.src = posterSrc(f.kp);
    pic.append(back, img);
    b.append(pic, el('span', 'kpr-vw-t', name), el('span', 'kpr-vw-s', note_ || [f.year, f.dirs && f.dirs[0]].filter(Boolean).join(' · ')));
    b.setAttribute('aria-label', `${name}, ${f.year}: ${seen ? 'смотрели' : 'не смотрели'}`);
    b.title = name;
    return b;
  }
  const dot = (color) => { const i = el('i', 'kpr-vw-dot'); if (color >= 0) i.dataset.g = color; return i; };

  // ---------- полки ----------
  function shelves(box) {
    head().replaceChildren();
    if (rows) rows.disconnect();
    rows = new IntersectionObserver((list) => {
      for (const x of list) if (x.isIntersecting) { rows.unobserve(x.target); x.target.fill(); }
    }, { root: box, rootMargin: '600px 0px' });
    const all = data.shelves.map(shelf);
    box.replaceChildren(...all.map((x) => x[0]));
    // первые полки сразу: тогда место прокрутки восстанавливается точно
    const deep = st.top.get('shelves') > 0;
    all.forEach(([, row], i) => { if (i < 4 || deep) row.fill(); else rows.observe(row); });
  }
  function shelf(g) {
    const box = el('section', 'kpr-vw-shelf'), top = el('div', 'kpr-vw-shelf-head'), h2 = el('h2', ''), wrap = el('div', 'kpr-vw-rail'), row = el('div', 'kpr-vw-row');
    if (g.color >= 0) box.dataset.g = g.color;
    box.dataset.label = g.label;
    h2.append(dot(g.color), document.createTextNode(g.label));
    // у полки режиссёра самое частое — не он сам. Два фильма из тридцати ни о чём не говорят
    const often = (x) => x && x[1] >= (g.films.length > 8 ? 3 : 2) && !g.label.includes(x[0].split(' ').pop());
    const pick = often(g.dir) ? ['режиссёр', g.dir] : often(g.actor) ? ['актёр', g.actor] : null;
    const meta = el('span', 'kpr-vw-meta', [films(g.films.length), pick ? `чаще всего ${pick[0]} ${pick[1][0]} (${pick[1][1]})` : ''].filter(Boolean).join(' · '));
    const open = st.open.has(g.label);
    const more = button('kpr-vw-link', open ? 'Свернуть' : 'Раскрыть', () => {
      if (st.open.has(g.label)) st.open.delete(g.label); else st.open.add(g.label);
      const y = body().scrollTop;
      if (next) {
        st.top.set('shelves', y);
        render();
        const again = [...body().querySelectorAll('.kpr-vw-shelf')].find((x) => x.dataset.label === g.label);
        if (again) again.querySelector('.kpr-vw-link').focus({ preventScroll: true });
        return;
      }
      const [other, otherRow] = shelf(g);
      box.replaceWith(other);
      otherRow.fill();
      body().scrollTop = y;
      other.querySelector('.kpr-vw-link').focus();
      keep();
    });
    more.setAttribute('aria-expanded', open);
    top.append(h2, meta, more);
    box.classList.toggle('open', open);
    const arrow = (dir) => {
      const b = button('kpr-vw-arrow ' + (dir < 0 ? 'prev' : 'next'), dir < 0 ? '‹' : '›', () => row.scrollBy({ left: dir * row.clientWidth * .85, behavior: still.matches ? 'auto' : 'smooth' }));
      b.setAttribute('aria-label', dir < 0 ? 'Листать назад' : 'Листать вперёд');
      b.tabIndex = -1;
      return b;
    };
    const prev = arrow(-1), next = arrow(1);
    const ends = () => {
      prev.hidden = row.scrollLeft < 4;
      next.hidden = row.scrollLeft + row.clientWidth > row.scrollWidth - 4;
    };
    row.addEventListener('scroll', () => { st.sideways.set(g.label, row.scrollLeft); keepSoon(); ends(); if (card) placeCard(); }, { passive: true });
    // мышь: колесо листает ряд, пока есть куда; дальше листается страница. Трекпад листает ряд вбок сам
    // Трекпад узнаётся по мелким шагам с боковым сдвигом или по wheelDelta = -3*delta (мышь даёт кратные 120); при сомнении мышь
    let pad = -1e9;
    row.addEventListener('wheel', (e) => {
      const now = performance.now(), small = Math.abs(e.deltaX) < 50 && Math.abs(e.deltaY) < 50;
      // посреди жеста трекпада шаги бывают крупными
      if (e.deltaMode === 0 && (now - pad < 300 || (small && (e.deltaX !== 0 || (e.deltaY !== 0 && e.wheelDeltaY === -3 * e.deltaY))))) { pad = now; return; }
      if (st.open.has(g.label) || e.ctrlKey || e.shiftKey || !e.deltaY) return;
      const left = row.scrollLeft, end = row.scrollWidth - row.clientWidth;
      if (e.deltaY > 0 ? left >= end - 1 : left <= 0) return;
      e.preventDefault();
      row.scrollLeft = left + e.deltaY * (e.deltaMode === 1 ? 24 : 1);
    }, { passive: false });
    row.fill = () => {
      const limit = st.limit.get(g.label) || SHELF, all = [...g.films.map((f) => [f, true]), ...g.next.map((f) => [f, false])];
      const out = [];
      all.slice(0, limit).forEach(([f, seen], i) => {
        if (i === g.films.length) out.push(sep());
        out.push(tile(f, seen, g.color));
      });
      if (all.length > limit) out.push(button('kpr-vw-rest', `Ещё ${num(all.length - limit)}`, () => {
        const at = row.scrollLeft, y = body().scrollTop;
        st.limit.set(g.label, limit + SHELF * 2);
        if (next) { st.top.set('shelves', y); render(); return; }
        row.fill();
        row.scrollLeft = at;
        body().scrollTop = y;
        keep();
      }));
      row.replaceChildren(...out);
      row.scrollLeft = st.sideways.get(g.label) || 0;
      requestAnimationFrame(ends);
    };
    wrap.append(prev, row, next);
    box.append(top, wrap);
    prev.hidden = next.hidden = true;
    return [box, row];
  }
  function sep() {
    const s = el('div', 'kpr-vw-sep');
    s.append(el('span', '', 'Ещё посмотреть'));
    return s;
  }

  // ---------- таблица ----------
  const COLUMNS = [
    ['name', 'Название', (f) => flat(f.ru || f.orig)], ['year', 'Год', (f) => f.year], ['dir', 'Режиссёр', (f) => flat(f.dirs && f.dirs[0])],
    ['group', 'Группа и темы', (f) => flat(groupName(f))], ['country', 'Страна', (f) => flat(f.countries && f.countries[0])], ['min', 'Длина', (f) => f.min || 0],
    ['rate', 'Оценка', (f) => f.rate || 0], ['added', 'Добавлен', (f) => f.added], ['where', 'Где отмечен', (f) => WHERE[f.site || 0]],
  ];
  const groupName = (f) => (f.lost ? '' : data.shelves[f.group] ? data.shelves[f.group].label : '');
  // в узком окне второстепенные столбцы убираются, чтобы название не сжималось
  const columnsOff = (w) => [[1280, 'country'], [1150, 'min'], [1150, 'rate'], [1000, 'where'], [880, 'group'], [700, 'added'], [560, 'dir']].filter((x) => w < x[0]).map((x) => x[1]);
  let shownRows = [], wide = [];
  function table(box) {
    const rated = data.films.some((f) => f.rate);
    if (!head().firstElementChild) tools();
    fillSelects();
    const t = el('table', 'kpr-vw-table'), cols = el('colgroup'), th = el('thead'), tr = el('tr'), tb = el('tbody');
    wide = columnsOff(box.clientWidth);
    for (const [key, title] of COLUMNS) {
      if ((key === 'rate' && !rated) || wide.includes(key)) continue;
      cols.append(el('col', 'c-' + key));
      const cell = el('th', 'c-' + key), b = button('', title, () => {
        st.sort = st.sort.key === key ? { key, dir: -st.sort.dir } : { key, dir: ['year', 'min', 'rate', 'added'].includes(key) ? -1 : 1 };
        body().scrollTop = 0;
        st.top.set('table', 0);
        render();
        body().querySelector(`th.c-${key} button`).focus();
      });
      cell.scope = 'col';
      if (st.sort.key === key) cell.setAttribute('aria-sort', st.sort.dir > 0 ? 'ascending' : 'descending');
      cell.append(b);
      tr.append(cell);
    }
    th.append(tr);
    t.append(cols, th, tb);
    box.replaceChildren(t);
    filter();
  }
  function tools() {
    const find = el('input', 'form-control form-control-sm kpr-vw-find');
    find.type = 'search';
    find.placeholder = 'Название, режиссёр, тема, страна';
    find.setAttribute('aria-label', 'Поиск по своим фильмам');
    find.value = st.find;
    find.addEventListener('input', () => { st.find = find.value; narrow(); });
    const select = (key, label) => {
      const s = el('select', 'form-select form-select-sm');
      s.dataset.key = key;
      s.setAttribute('aria-label', label);
      s.addEventListener('change', () => { st[key] = s.value; narrow(); });
      return s;
    };
    const count = el('span', 'kpr-vw-count');
    count.setAttribute('role', 'status');
    head().replaceChildren(find, select('group', 'Группа'), select('country', 'Страна'), select('decade', 'Десятилетие'), select('mark', 'Отметка'), count);
  }
  function narrow() {
    body().scrollTop = 0;
    st.top.set('table', 0);
    if (next) { render(); return; }
    filter();
    window_();
    keep();
  }
  function fillSelects() {
    const all = [...data.films, ...data.lost];
    const uniq = (list) => [...new Set(list.filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'ru'));
    const options = {
      group: [['', 'Все группы'], ...data.shelves.map((g) => [g.label, g.label])],
      country: [['', 'Все страны'], ...uniq(data.films.flatMap((f) => f.countries)).map((c) => [c, c])],
      decade: [['', 'Все годы'], ...uniq(all.map((f) => f.year && Math.floor(f.year / 10) * 10)).reverse().map((d_) => [String(d_), d_ + '-е'])],
      mark: [['', 'Любая отметка'], ['site', 'Отмечены на Kinopub'], ['local', 'Только на карте'], ['lost', 'Не нашлись в базе']],
    };
    for (const s of head().querySelectorAll('select')) {
      const list = options[s.dataset.key];
      s.replaceChildren(...list.map(([v, text]) => { const o = el('option', '', text); o.value = v; return o; }));
      if (!list.some((x) => x[0] === st[s.dataset.key])) st[s.dataset.key] = '';
      s.value = st[s.dataset.key];
    }
  }
  function filter() {
    const all = [...data.films, ...data.lost], q = flat(st.find.trim());
    const words = q.split(/\s+/).filter(Boolean);
    const list = all.filter((f) => {
      if (st.group && groupName(f) !== st.group) return false;
      if (st.country && !(f.countries || []).includes(st.country)) return false;
      if (st.decade && Math.floor(f.year / 10) * 10 !== +st.decade) return false;
      if (st.mark === 'lost' && !f.lost) return false;
      if (st.mark === 'site' && f.site !== 1) return false;
      if (st.mark === 'local' && f.site === 1) return false;
      if (!words.length) return true;
      const hay = f.hay || (f.hay = flat([f.ru, f.orig, f.year, groupName(f), ...(f.dirs || []), ...(f.themes || []), ...(f.countries || [])].join(' ')));
      return words.every((w) => hay.includes(w));
    });
    const column = COLUMNS.find((c) => c[0] === st.sort.key) || COLUMNS[0], of = column[2], dir = st.sort.dir;
    const keyed = list.map((f) => [of(f), f]);
    // пустое всегда внизу, при равенстве — по названию
    keyed.sort((a, b) => (!a[0]) - (!b[0]) || (typeof a[0] === 'number' ? a[0] - b[0] : String(a[0]).localeCompare(String(b[0]), 'ru')) * dir
      || String(a[1].ru || a[1].orig).localeCompare(String(b[1].ru || b[1].orig), 'ru'));
    shownRows = keyed.map((x) => x[1]);
    head().querySelector('.kpr-vw-count').textContent = `Показано ${num(shownRows.length)} из ${num(all.length)}`;
    const t = body().querySelector('table');
    t.tBodies[0].dataset.from = '';
    t.classList.toggle('none', !shownRows.length);
    let none = body().querySelector('.kpr-vw-note');
    if (!shownRows.length && !none) body().append(note('Ничего не подошло.', button('btn btn-secondary', 'Сбросить', () => {
      Object.assign(st, { find: '', group: '', country: '', decade: '', mark: '' });
      head().replaceChildren();
      render();
    })));
    else if (shownRows.length && none) none.remove();
  }
  // в таблице только видимые строки: остальное заменяют две пустые нужной высоты
  function window_() {
    const t = body().querySelector('table');
    if (!t) return;
    const tb = t.tBodies[0], count = Math.ceil(body().clientHeight / ROW) + 16;
    const from = Math.max(0, Math.min(shownRows.length - count, Math.floor(body().scrollTop / ROW) - 8));
    const key = from + ':' + count + ':' + shownRows.length;
    if (tb.dataset.from === key) return;
    tb.dataset.from = key;
    const gap = (n) => { const tr = el('tr', 'kpr-vw-gap'), td = el('td'); td.colSpan = t.querySelectorAll('col').length; td.style.height = n * ROW + 'px'; tr.append(td); return tr; };
    const cols = [...t.querySelectorAll('col')].map((c) => c.className.slice(2));
    const list = shownRows.slice(from, from + count).map((f, i) => line(f, from + i, cols));
    tb.replaceChildren(...(from ? [gap(from)] : []), ...list, ...(from + list.length < shownRows.length ? [gap(shownRows.length - from - list.length)] : []));
  }
  function line(f, i, cols) {
    const tr = el('tr', 'kpr-vw-line' + (f.lost ? ' lost' : '') + (f.gone ? ' off' : ''));
    tr.dataset.i = i;
    const two = (a, b) => [el('span', 'a', a), el('span', 'b', b)];
    for (const c of cols) {
      const td = el('td', 'c-' + c);
      if (c === 'name') {
        const name = f.ru || f.orig, under = f.orig && f.orig !== name ? f.orig : '';
        let main;
        if (f.lost) {
          main = el('a', 'a', name);
          main.href = /*@addr kp.search*/ + '?' + new URLSearchParams({ query: name });
          main.title = 'Этого фильма нет в базе: искать на Kinopub';
          main.target = '_blank';
          main.rel = 'noopener';
          td.append(main, el('span', 'b', ['не нашёлся в базе', under].filter(Boolean).join(' · ')));
        } else {
          main = button('a', name, () => openCard(f, main));
          main.dataset.kp = f.kp;
          td.append(main, el('span', 'b', under));
        }
        td.title = under ? name + ' · ' + under : name;
      } else if (c === 'year') td.textContent = f.year || '';
      else if (c === 'dir') td.textContent = (f.dirs || []).join(', ');
      else if (c === 'group') {
        if (!f.lost) { const a = el('span', 'a'); a.append(dot(f.color), document.createTextNode(groupName(f))); td.append(a, el('span', 'b', (f.themes || []).join(', '))); td.title = [groupName(f), ...(f.themes || [])].join(', '); }
      } else if (c === 'country') { td.textContent = (f.countries || []).join(', '); td.title = td.textContent; }
      else if (c === 'min') td.textContent = f.min ? rikiClock(f.min) : '';
      else if (c === 'rate') td.textContent = f.rate ? f.rate.toFixed(1) : '';
      else if (c === 'added') td.textContent = day(f.added);
      else td.append(...two(f.gone ? 'отметка снята' : WHERE[f.site || 0], f.as ? 'как «' + f.as[0] + '»' : ''));
      tr.append(td);
    }
    if (!f.lost) tr.addEventListener('click', (e) => { if (e.isTrusted && !e.target.closest('button, a')) openCard(f, tr.querySelector('button')); });
    return tr;
  }

  // ---------- люди ----------
  function people(box) {
    const seg = el('div', 'kpr-vw-seg');
    for (const [role, name] of [['d', 'Режиссёры'], ['a', 'Актёры']]) {
      const b = button('kpr-pill' + (st.role === role ? ' active' : ''), name, () => {
        st.role = role; st.person = ''; st.people = PEOPLE; body().scrollTop = 0; st.top.set('people', 0); render();
        head().querySelector('.kpr-pill.active').focus();
      });
      b.setAttribute('aria-pressed', st.role === role);
      seg.append(b);
    }
    head().replaceChildren(seg, el('span', 'kpr-vw-count', 'По числу фильмов, которые вы смотрели'));
    const list = data.persons.filter((p) => p.role === st.role), grid = el('div', 'kpr-vw-people');
    grid.append(...list.slice(0, st.people).map(person));
    box.replaceChildren(list.length ? grid : note(st.role === 'd' ? 'Режиссёры ваших фильмов базе неизвестны.' : 'Актёры ваших фильмов базе неизвестны.'));
    if (list.length > st.people) box.append(button('btn btn-secondary kpr-vw-morep', 'Показать ещё', () => {
      st.people += PEOPLE;
      const y = body().scrollTop;
      render();
      body().scrollTop = y;
    }));
  }
  function person(p) {
    const box = el('div', 'kpr-vw-person'), open = st.person === p.id;
    box.dataset.id = p.id;
    const head_ = button('kpr-vw-person-head', '', () => {
      st.person = open ? '' : p.id;
      const y = body().scrollTop;
      render();
      body().scrollTop = y;
      const now = body().querySelector(`.kpr-vw-person[data-id="${p.id}"]`);
      if (now) { now.querySelector('button').focus({ preventScroll: true }); now.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' }); }
    });
    head_.setAttribute('aria-expanded', open);
    const seen = p.seen.map((kp) => data.byKp.get(kp)).filter(Boolean).sort((a, b) => a.year - b.year);
    const bar = el('span', 'kpr-vw-bar-line'), fill = el('i');
    fill.style.width = Math.round(100 * p.seen.length / Math.max(p.total, 1)) + '%';
    bar.append(fill);
    head_.append(el('b', '', p.name), el('span', 'kpr-vw-meta', p.seen.length >= p.total ? `видели все: ${p.seen.length}` : `видели ${p.seen.length} из ${p.total}`), bar);
    box.append(head_);
    if (!open) {
      const strip = el('div', 'kpr-vw-minis');
      strip.setAttribute('aria-hidden', 'true');
      for (const f of seen.slice(-5).reverse()) {
        const m = el('span', 'kpr-vw-mini'), img = posterImg();
        if (f.color >= 0) m.dataset.g = f.color;
        img.loading = 'lazy';
        img.src = posterSrc(f.kp);
        m.append(el('small', '', f.ru || f.orig), img);
        strip.append(m);
      }
      head_.append(strip);
      return box;
    }
    box.classList.add('open');
    const section = (title, sub) => {
      const h = el('h3', '', title), grid = el('div', 'kpr-vw-grid');
      if (sub) h.append(el('span', 'kpr-vw-meta', sub));
      box.append(h, grid);
      return grid;
    };
    if (p.miss) {
      const grid = section('Пропустили', 'сначала самое известное');
      const show = (list) => grid.replaceChildren(...list.map((f) => tile(f, false, -1, String(f.year))));
      const known = st.missed.get(p.id);
      if (known) show(known);
      else {
        grid.append(el('p', 'kpr-vw-meta', 'Ищу…'));
        const now = data;
        api.ask('views', { op: 'person', id: p.id, entries: rikiMyFilms.all().entries, absent: absent(), deny: now.deny, skip: api.buried() }).then((list) => {
          if (data !== now) return;
          st.missed.set(p.id, list);
          show(list);
        }, () => show([]));
      }
    }
    section('Смотрели', '').append(...seen.map((f) => tile(f, true, f.color, String(f.year))));
    return box;
  }

  // ---------- годы ----------
  function years(box) {
    const perYear = new Map();
    for (const f of data.films) (perYear.get(f.year) || perYear.set(f.year, []).get(f.year)).push(f);
    const max = Math.max(1, ...[...perYear.values()].map((l) => l.length));
    const first = data.first, last = data.now;
    const perDecade = new Map();
    for (const f of data.films) { const d_ = Math.floor(f.year / 10) * 10; perDecade.set(d_, (perDecade.get(d_) || 0) + 1); }
    if (!st.span) {
      const best = [...perDecade].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
      st.span = best ? [best[0], best[0] + 9] : [first, first + 9];
    }
    const [from, to] = st.span;
    const choose = (a, b, focus) => {
      st.span = [a, b];
      const y = body().scrollTop;
      render();
      body().scrollTop = y;
      const again = body().querySelector(focus);
      if (again) again.focus({ preventScroll: true });
    };
    head().replaceChildren();
    const chart = el('div', 'kpr-vw-chart'), bars = el('div', 'kpr-vw-bars'), axis = el('div', 'kpr-vw-axis');
    for (let y = first; y <= last; y++) {
      const list = (perYear.get(y) || []).slice().sort((a, b) => a.group - b.group);
      const on = y >= from && y <= to;
      const col = button('kpr-vw-col' + (on ? ' on' : ''), '', () => choose(y, y, `.kpr-vw-col[data-year="${y}"]`));
      col.dataset.year = y;
      col.title = list.length ? `${y}: ${films(list.length)}` : String(y);
      col.setAttribute('aria-label', list.length ? `${y}: ${films(list.length)}` : `${y}: ни одного`);
      col.setAttribute('aria-pressed', on);
      col.tabIndex = y === from ? 0 : -1;
      const stack = el('span', 'kpr-vw-stack');
      stack.style.setProperty('--h', list.length ? Math.max(.03, list.length / max) : 0);
      for (const f of list) { const s = el('i'); if (f.color >= 0) s.dataset.g = f.color; s.dataset.s = f.group; stack.append(s); }
      col.append(el('span', 'kpr-vw-n', list.length || ''), stack);
      bars.append(col);
    }
    for (let d_ = Math.floor(first / 10) * 10; d_ <= last; d_ += 10) {
      const n = perDecade.get(d_) || 0, b = button('kpr-vw-dec' + (n ? '' : ' empty') + (from === d_ && to === d_ + 9 ? ' active' : ''), '', () => choose(d_, d_ + 9, `.kpr-vw-dec[data-from="${d_}"]`));
      b.dataset.from = d_;
      b.style.flexGrow = Math.min(last, d_ + 9) - Math.max(first, d_) + 1;
      b.append(el('b', '', d_ + '-е'), el('small', '', n ? num(n) : 'пусто'));
      b.setAttribute('aria-label', `${d_}-е: ${n ? films(n) : 'ни одного'}`);
      axis.append(b);
    }
    chart.append(bars, axis);
    const legend = el('div', 'kpr-vw-legend');
    // выделение по группе, а не по цвету: цветов девять, и они повторяются
    const light = () => {
      for (const s of chart.querySelectorAll('.kpr-vw-stack i')) s.classList.toggle('dim', st.legend >= 0 && +s.dataset.s !== st.legend);
      keepSoon();
      for (const x of legend.children) { const on = +x.dataset.key === st.legend; x.classList.toggle('active', on); x.setAttribute('aria-pressed', on); }
    };
    data.shelves.forEach((g, i) => {
      if (g.color < 0 || legend.children.length >= 12) return;
      const b = button('kpr-vw-key', '', () => { st.legend = st.legend === i ? -1 : i; light(); });
      b.dataset.key = i;
      b.append(dot(g.color), document.createTextNode(g.label));
      legend.append(b);
    });
    if (st.legend >= data.shelves.length) st.legend = -1;
    light();
    const picked = data.films.filter((f) => f.year >= from && f.year <= to).sort((a, b) => a.year - b.year || a.kp - b.kp);
    const title = from === to ? String(from) : `${from}-е`;
    const list = el('section', 'kpr-vw-span'), h2 = el('h2', '', title);
    h2.append(el('span', 'kpr-vw-meta', picked.length ? `смотрели ${films(picked.length)}` : 'ничего не смотрели'));
    list.append(h2);
    if (picked.length) {
      const grid = el('div', 'kpr-vw-grid');
      grid.append(...picked.slice(0, 120).map((f) => tile(f, true, f.color)));
      list.append(grid);
      if (picked.length > 120) list.append(el('p', 'kpr-vw-meta', `и ещё ${num(picked.length - 120)}: все они есть в таблице`));
    }
    const next = el('div', 'kpr-vw-suggest');
    const show = (found) => {
      if (!found.length) return next.replaceChildren();
      const grid = el('div', 'kpr-vw-grid');
      grid.append(...found.map((f) => tile(f, false, -1, String(f.year))));
      next.replaceChildren(el('h3', '', picked.length ? 'Ещё посмотреть из этих лет' : 'Известное из этих лет'), grid);
    };
    const key = from + '-' + to, known = st.ranges.get(key);
    if (known) show(known);
    else {
      const now = data;
      api.ask('views', { op: 'range', from, to, n: 12, entries: rikiMyFilms.all().entries, absent: absent(), deny: now.deny, skip: api.buried() }).then((found) => {
        if (data !== now) return;
        st.ranges.set(key, found);
        show(found);
      }, () => {});
    }
    list.append(next);
    const out = [chart, legend, list];
    const empty = data.empty.filter((x) => x.from !== from || to !== x.from + 9);
    if (empty.length) {
      const holes = el('section', 'kpr-vw-empty');
      holes.append(el('h2', '', 'Пустые десятилетия'));
      for (const x of empty) {
        const grid = el('div', 'kpr-vw-grid');
        grid.append(...x.list.map((f) => tile(f, false, -1, String(f.year))));
        holes.append(el('h3', '', x.from + '-е'), grid);
      }
      out.push(holes);
    }
    box.replaceChildren(...out);
  }

  // ---------- карточка фильма ----------
  // та же, что на карте; узел берём с карты, а если его там нет, собираем из своих данных
  function nodeOf(f) {
    const onMap = S().byKp.get(f.kp), mine = data && latest().byKp.get(f.kp);
    if (onMap && !!onMap.src === !!mine) return onMap;
    return { kp: f.kp, ru: f.ru, orig: f.orig, year: f.year, genres: f.genres || [], why: [], deg: 0, src: mine ? 1 : 0, site: mine ? mine.site : 0, keys: mine ? mine.keys : null, as: mine ? mine.as : null };
  }
  function openCard(f, anchor) {
    closeCard();
    const box = el('div', 'kpr-mm-tip kpr-vw-card');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', f.ru || f.orig);
    box.tabIndex = -1;
    S().ui.frame.append(box);
    card = { box, f, anchor, rect: anchor.getBoundingClientRect() };
    paintCard();
    box.focus({ preventScroll: true });
    const now = card;
    lookTimer = setTimeout(async () => {
      await rikiMyFilms.check({ kp: f.kp, ru: f.ru, orig: f.orig, year: f.year });
      if (card === now) paintCard();
    }, 500);
  }
  function paintCard() {
    if (!card) return;
    const { box, f } = card, n = nodeOf(f), held = box.contains(document.activeElement);
    api.card(box, n);
    const x = button('kpr-mm-x', '×', () => closeCard(true));
    x.setAttribute('aria-label', 'Закрыть');
    box.prepend(x);
    const acts = box.querySelector('.kpr-mm-tip-acts'), from = acts.querySelector(':scope > .kpr-mm-from');
    // «Путь отсюда» идёт по карте: сначала на неё
    if (from) from.addEventListener('click', () => set('map'), true);
    acts.insertBefore(button('btn btn-secondary btn-sm', 'Показать на карте', () => toMap(f.kp)), from);
    // «Неинтересно» — то же кладбище, что у постеров сайта: ему нужен номер фильма на сайте
    const there = readSite()[f.kp], id = there && there[1] ? there[2] : '';
    if (!n.src && R.bury && R.val('bury') && /^\d+$/.test(id || '')) {
      acts.insertBefore(button('btn btn-secondary btn-sm', 'Неинтересно', () => bury(f, id)), from);
    }
    if (held) box.focus({ preventScroll: true });
    placeCard();
  }
  function bury(f, id) {
    const name = f.ru || f.orig;
    R.bury(id, { title: name, sub: f.orig });
    closeCard(true);
    st.buried.add(f.kp);
    paint();
    const t = el('div', 'kpr-mm-toast');
    const redo = () => { made = null; api.refresh(); };
    t.append(el('span', '', `«${name}» в кладбище`), button('btn btn-secondary btn-sm', 'Вернуть', () => { R.bury(id, null); t.remove(); st.buried.delete(f.kp); paint(); redo(); }));
    S().ui.toasts.replaceChildren(t);
    setTimeout(() => t.remove(), 7000);
    redo();
  }
  function placeCard() {
    if (!card) return;
    const { box, f } = card, frame = S().ui.frame.getBoundingClientRect();
    if (!card.anchor.isConnected) card.anchor = layer.querySelector(`[data-kp="${f.kp}"]`) || card.anchor;
    const r = card.anchor.isConnected ? card.anchor.getBoundingClientRect() : card.rect;
    card.rect = r;
    box.classList.toggle('sheet', frame.width < 640);
    if (frame.width < 640) { box.style.left = box.style.top = ''; return; }
    const w = box.offsetWidth, h = box.offsetHeight;
    let left = r.right - frame.left + 12;
    if (left + w > frame.width - 8) left = r.left - frame.left - w - 12;
    if (left < 8) left = Math.min(Math.max(8, r.left - frame.left), frame.width - w - 8);
    box.style.left = left + 'px';
    box.style.top = Math.min(Math.max(8, r.top - frame.top), Math.max(8, frame.height - h - 8)) + 'px';
  }
  function closeCard(back) {
    clearTimeout(lookTimer);
    if (!card) return;
    const { box, anchor, f } = card;
    card = null;
    box.remove();
    if (back) { const a = anchor.isConnected ? anchor : layer && layer.querySelector(`[data-kp="${f.kp}"]`); if (a) a.focus({ preventScroll: true }); }
  }

  // «Показать на карте»: если фильма на ней сейчас нет, просим расчёт добавить его
  async function toMap(kp) {
    const me = S(), mine = !!latest().byKp.get(kp);
    set('map');
    if (!me.byKp.has(kp)) {
      if (mine) me.opt.more = Math.min(8, Math.max(me.opt.more, Math.ceil(data.films.length / 300) - 1));
      else me.want = [kp];
      await api.refresh();
    }
    if (S() !== me) return;
    const n = me.byKp.get(kp);
    if (!n) return;
    me.picked = kp;
    me.hover = -1;
    api.flyTo(n.tx, n.ty, Math.max(me.view.z, 1.3));
  }

  // ---------- клавиши ----------
  // сюда их передаёт лист (sheets.js). true — карте не отдавать
  function keys(e) {
    if (!api || e.metaKey || e.ctrlKey || e.altKey) return false;
    const t = e.target, move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key];
    const done = () => { e.preventDefault(); return true; };
    if (tabs.contains(t) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const i = NAMES.findIndex((x) => x[0] === t.dataset.view);
      const next = NAMES[(i + move + NAMES.length) % NAMES.length][0];
      set(next);
      tabs.querySelector(`[data-view="${next}"]`).focus();
      return done();
    }
    if (view === 'map') return false;
    if (e.key === 'Escape') {
      if (card) { closeCard(true); return done(); }
      return false;
    }
    if (!layer.contains(t) || !move) return true;
    const side = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
    const step = (list) => { const next = list[list.indexOf(t) + move]; if (next) { next.focus(); next.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } };
    const rail = t.closest('.kpr-vw-row, .kpr-vw-grid');
    if (rail && side) { step([...rail.querySelectorAll('.kpr-vw-film')]); return done(); }
    if (t.closest('.kpr-vw-bars') && side) {
      const year = +t.dataset.year + move, next = body().querySelector(`.kpr-vw-col[data-year="${year}"]`);
      if (next) { next.focus(); next.click(); st.span = [year, year]; const y = body().scrollTop; render(); body().scrollTop = y; body().querySelector(`.kpr-vw-col[data-year="${year}"]`).focus(); }
      return done();
    }
    const line_ = t.closest('.kpr-vw-line');
    if (line_ && !side) {
      const i = +line_.dataset.i + move;
      if (i >= 0 && i < shownRows.length) {
        const box = body();
        if (i * ROW < box.scrollTop) box.scrollTop = i * ROW;
        else if ((i + 2) * ROW > box.scrollTop + box.clientHeight) box.scrollTop = (i + 2) * ROW - box.clientHeight;
        window_();
        const next = box.querySelector(`.kpr-vw-line[data-i="${i}"] .c-name button, .kpr-vw-line[data-i="${i}"] .c-name a`);
        if (next) next.focus({ preventScroll: true });
      }
      return done();
    }
    return true;
  }

  return { mount, unmount, update, keys };
}
