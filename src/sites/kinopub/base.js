//! «База фильмов»: свой раздел поверх сайта (лист #riki-base): стена тем и серий, общий поиск, списки с простыми фильтрами.
//! Всё считается из локальной базы (films.js, src/shared/filmdb.js); к сайту ни одного запроса, пока не нажали на фильм.
//! Состояние целиком в хеше: #riki-base — стена, #riki-base/theme=…&genre=…&sort=… — список. Непонятный хеш — стена.
//! Виды признаков, фильтры и сортировки раздел не знает: их описания приходят из расчёта (filmdb.js).
//! Пока лист закрыт: два пункта меню и больше ничего. Открыт: Worker с разобранной базой, закрыли — отпущен.
(function () {
  'use strict';

  const NAME = 'База фильмов', PAGE = 24;
  const BETA = 'Экспериментальный раздел: пользоваться уже можно, но что-то ещё доделывается. Если страница сбилась, обновите её.';
  // источники базы в подписи внизу: [до ссылки, ссылка, её адрес, после]
  const SOURCES = [['База собрана из ', 'Wikidata', 'https://www.wikidata.org/', ' (открытые данные, CC0)']];
  const KINDS = [['', 'Фильмы'], ['series', 'Сериалы'], ['all', 'Всё']];
  let on = R.val('filmbase');
  let host = null, box = null, body = null, foot = null, input = null, hints = null, sieve = null, home = null, kinds = null;
  let open = false, drawn = 0, asked = 0, base = null, held = '', shows = 0, wall = null, lazy = null, openMulti = '';

  const num = (n) => Number(n).toLocaleString('ru-RU');

  // ---------- хеш ----------
  // pick: [вид признака или фильтр, значение]; что из этого что, знает расчёт
  const hashState = () => {
    const h = location.hash;
    if (!h.startsWith(BASE_HASH + '/')) return null;
    const all = [...new URLSearchParams(h.slice(BASE_HASH.length + 1))];
    const one = (k) => (all.find((x) => x[0] === k) || [0, ''])[1];
    if (all.every((x) => x[0] === 'kind')) return null;
    return { pick: all.filter((x) => !['sort', 'seed', 'all', 'map', 'at', 'film', 'span', 'kind'].includes(x[0])), sort: one('sort'), seed: +one('seed') || 0,
      map: all.some((x) => x[0] === 'map'), at: one('at'), film: +one('film') || 0, span: one('span') };
  };
  const hashOf = (s) => {
    const p = [...s.pick];
    if (s.sort) p.push(['sort', s.sort]);
    if (s.seed) p.push(['seed', s.seed]);
    if (s.map) p.unshift(['map', '']);
    if (s.span) p.push(['span', s.span]);
    if (s.at) p.push(['at', s.at]);
    if (s.film) p.push(['film', s.film]);
    return keepKind(baseHash(p.length ? p : [['all', '1']]));
  };
  const toMap = (pick = [], more) => hashOf({ map: true, pick, ...more });
  const to = (...pick) => hashOf({ pick });
  // то же состояние, где у ключа другие значения
  // место съёмок живёт внутри страны: сменили страну — оно сбрасывается
  const others = (pick, key) => pick.filter((x) => x[0] !== key && !(key === 'land' && x[0] === 'spot'));
  const having = (s, key, values) => hashOf({ ...s, pick: [...others(s.pick, key), ...values.map((v) => [key, v])] });
  const values = (s, key) => s.pick.filter((x) => x[0] === key).map((x) => x[1]);

  // место на странице и сколько карточек открыто — в записи истории: «Назад» и перезагрузка возвращают то же
  const place = () => { const s = history.state; return (s && s.kprb) || {}; };
  const save = (more) => {
    if (!open || !location.hash.startsWith(BASE_HASH)) return;
    history.replaceState(Object.assign({}, history.state, { kprb: Object.assign({}, place(), { y: window.scrollY }, more) }), '');
  };
  const go = (hash, replace) => {
    // replace — фильтры и сортировка: остаёмся там, где стоим, а открытые «Показать ещё» не переносятся на новый список
    save(replace ? { n: 0 } : undefined);
    R.sheets.open(keepKind(hash), replace);
  };
  // ссылка внутри раздела: щелчок без перезагрузки, ⌘ и средняя кнопка — как у любой ссылки
  function follow(a, hash) {
    a.addEventListener('click', (e) => {
      if (!e.isTrusted || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      go(hash);
    });
  }
  function link(cls, text, hash) {
    const a = el('a', cls);
    a.append(...[text ?? ''].flat());
    a.href = keepKind(hash);
    follow(a, hash);
    return a;
  }
  const BACK = () => [R.icon('left', 2.5, '.9em'), ' Все темы'];
  const PILL_X = () => R.icon('cross', 2.5, '.75em');   // крестик после слова
  // text: строка, узел или список из них
  const button = (cls, text, run) => {
    const b = el('button', cls);
    b.append(...[text ?? ''].flat());
    b.type = 'button';
    b.addEventListener('click', (e) => { if (e.isTrusted) run(e); });
    return b;
  };

  // ---------- фильмы, сериалы или всё ----------
  // тот же экран с другим видом
  function ofKind(kind) {
    const q = baseParams();
    q.delete('kind');
    if (kind) q.set('kind', kind);
    return baseHash(q);
  }
  function kindSwitch() {
    const row = el('div', 'nav nav-pills kp-segment kpr-base-kinds');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Что показывать');
    row.hidden = true;
    for (const [kind, title] of KINDS) {
      const a = el('a', 'nav-link', title);
      a.dataset.kind = kind;
      a.addEventListener('click', (e) => {
        if (!e.isTrusted || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        save();
        R.sheets.open(ofKind(kind));
      });
      row.append(a);
    }
    return row;
  }
  // переключатель и ссылка заголовка — по нынешнему адресу. Пока в базе нет сериалов, переключать нечего; карта — только фильмы
  function mark() {
    home.href = keepKind(BASE_HASH);
    kinds.hidden = (!shows && !baseKind()) || baseParams().has('map');
    for (const a of kinds.children) {
      const yes = a.dataset.kind === baseKind();
      a.href = ofKind(a.dataset.kind);
      a.classList.toggle('active', yes);
      if (yes) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    }
  }

  // ---------- база ----------
  const ORDER = 4;
  // карта — всегда про фильмы
  const wanted = () => (baseParams().has('map') ? 'film' : baseKind() || 'film');
  // один разобранный экземпляр на всё время, пока раздел открыт и вид тот же
  const hold = (kind = wanted()) => {
    if (base && held !== kind) drop();
    if (!base) {
      held = kind;
      base = engine(true, kind).then((b) => { shows = b.shows; if (open) mark(); return b; }, (e) => { if (held === kind) base = null; throw e; });
    }
    return base;
  };
  const drop = () => { const b = base; base = null; if (b) b.then((x) => x.close(), () => {}); };
  async function ask(op, arg) { return (await hold()).ask(op, arg); }
  async function loadWall() {
    const kind = wanted();   // вид берётся один раз: пока ждём кэш, его могли сменить
    let key = await markKey();
    const name = kind === 'film' ? 'wall' : 'wall:' + kind;
    if (wall && wall.kind === kind && fresh(wall, key)) return wall;   // ORDER — порядок плиток: стена из кэша с прежним пересчитывается
    const cached = await db.result(name);
    // без дополнений стену считаем заново: раз открыли раздел, их пора скачать
    if (fresh(cached, key) && cached.order === ORDER && (await extras.stamp()) && Array.isArray(cached.sections)) { shows = cached.shows; mark(); return (wall = cached); }
    const b = await hold(kind);
    key = await markKey();
    wall = Object.assign(await b.ask('wall'), { cut: key, order: ORDER, kind, shows: b.shows });
    await db.put(name, b.made, wall);
    return wall;
  }

  // ---------- общее ----------
  function node() {
    style();
    host = el('div', 'kp-main');
    box = el('div', 'kp-page kp-page--wide kpr-base');
    const head = el('div', 'kp-page-head'), group = el('div', 'kp-title-group'), h1 = el('h1');
    h1.tabIndex = -1;
    home = link('kpr-base-home', NAME, BASE_HASH);
    h1.append(home);
    const beta = el('span', 'kpr-base-beta', 'Бета');
    beta.title = BETA;
    group.append(h1, beta);
    group.classList.add('kpr-base-name');
    sieve = cutPanel();
    kinds = kindSwitch();
    head.append(group, kinds, sieve.node, searchBox());
    body = el('div', 'kpr-base-body');
    foot = el('p', 'kpr-base-foot');
    box.append(head, body, foot);
    host.append(box);
    return host;
  }
  function note(title, text, extra) {
    const n = el('div', 'kpr-base-note');
    n.setAttribute('role', 'status');
    n.append(el('h2', 'kp-section-title', title));
    if (text) n.append(el('p', '', text));
    if (extra) n.append(extra);
    return n;
  }
  function source(made, total) {
    const date = String(made).slice(0, 10).split('-').reverse().join('.');
    foot.textContent = '';
    for (const [before, text, url, after] of SOURCES) {
      const a = el('a', '', text);
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      foot.append(before, a, after);
    }
    const what = { film: 'Фильмов', series: 'Сериалов', all: 'Фильмов и сериалов' }[wanted()];   // на карте только фильмы
    foot.append(`, обновлена ${date}. ${what}: ${num(total)}. Подробные темы и «ощущения»: Википедия (CC BY-SA 4.0), OMDb.org (CC BY 2.0 DE), Tag Genome (CC BY-NC 3.0). Места съёмок, возраст и первоисточники: Wikidata (CC0). Пометки о содержимом: Données Québec (CC0). Переходы читателей: Wikipedia Clickstream (CC0). Постеры: Кинопоиск. Не все фильмы есть на Kinopub. `);
    foot.append(link('kpr-base-about', 'О базе', ideas.to('about')));
    if (extras.rated) foot.append(el('br'), IMDB_CREDIT);
  }

  // ---------- стена ----------
  // постеры плиток грузятся только у тех, что на экране или рядом
  function watch() {
    if (lazy) lazy.disconnect();
    lazy = new IntersectionObserver((list) => {
      for (const x of list) {
        if (!x.isIntersecting) continue;
        lazy.unobserve(x.target);
        for (const img of x.target.querySelectorAll('img[data-kp]')) { img.src = posterSrc(+img.dataset.kp); img.removeAttribute('data-kp'); }
      }
    }, { rootMargin: '200px 0px' });
  }
  function tile(x) {
    const a = link('kpr-tile' + (x.big ? ' kpr-tile--big' : ''), undefined, to([x.kind, x.t])), pics = el('span', 'kpr-tile-pics'), text = el('span', 'kpr-tile-text');
    for (const kp of x.kps) { const img = posterImg(); img.dataset.kp = kp; pics.append(img); }
    const name = el('span', 'kpr-tile-name', x.t);
    name.lang = 'ru';   // перенос по слогам
    text.append(name, el('span', 'kpr-tile-n', num(x.n)));
    a.append(pics, text);
    lazy.observe(a);
    return a;
  }
  // неполный последний ряд прячем: эти темы есть в списке под плитками
  const evenRows = new ResizeObserver((list) => {
    for (const { target: grid } of list) {
      const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length, tiles = [...grid.children];
      const cells = tiles.reduce((n, t) => n + (t.classList.contains('kpr-tile--big') ? 4 : 1), 0), extra = cells > cols * 2 ? cells % cols : 0;
      tiles.forEach((t, i) => { t.hidden = i >= tiles.length - extra; });
    }
  });
  function wallView(w) {
    evenRows.disconnect();
    watch();
    const nav = el('nav', 'kpr-base-nav'), main = el('div', 'kpr-base-groups');
    nav.setAttribute('aria-label', 'Разделы');
    nav.append(link('kpr-base-jump kpr-base-all', kindWords().all, to()));
    for (const x of w.sections) {
      const s = el('section', 'kpr-base-group'), h = el('h2', 'kp-section-title', x.name), grid = el('div', 'kpr-tiles');
      h.tabIndex = -1;
      grid.append(...x.tiles.map(tile));
      s.append(h, grid);
      if (x.all) {
        evenRows.observe(grid);
        const more = el('div'), list = el('div', 'kpr-base-series');
        const toggle = button('btn btn-secondary', `${x.allLabel} (${num(x.all.length)})`, () => {
          for (const [kind, v, n] of x.all) list.append(link('kpr-pill', `${v} · ${n}`, to([kind, v])));
          toggle.remove();
        });
        more.append(toggle, list);
        s.append(more);
      }
      nav.append(button('kpr-base-jump', x.name, () => { h.scrollIntoView({ block: 'start', behavior: 'instant' }); h.focus({ preventScroll: true }); }));
      main.append(s);
    }
    if (w.sections.length) {
      main.prepend(el('h2', 'kpr-base-title', 'Темы всей базы'), el('p', 'kpr-base-own', 'Общий список, на ваши просмотры не смотрит'));
    }
    main.prepend(el('p', 'kpr-base-own', BETA), ideas.tiles());
    const layout = el('div', 'kpr-base-wall');
    layout.append(nav, main);
    if (w.sections.length || !cutKey()) body.replaceChildren(layout);
    else body.replaceChildren(cutNote('«Скрыть лишнее» убрало все темы.'));
  }

  // ---------- карточки ----------
  // карточки одного экрана (site-cards.js): сайт спрашиваем только о видимых, с уходом с экрана всё отменяется
  let deck = null;
  const cards = () => deck || (deck = rikiSiteCards.deck({ visible: true, menu: true }));
  const dropCards = () => { if (deck) deck.stop(); deck = null; };
  // коробка: карточка и под ней .kpr-card-under для плашек и пояснений экрана. own — своё у этой карточки (site-cards.js)
  function filmCard(f, own = {}) {
    const box = cards().add(f, { ...own, ready(a) {
      // перед уходом на фильм: «Назад» вернёт на это же место
      for (const type of ['click', 'auxclick']) a.addEventListener(type, () => save());
      if (own.ready) own.ready(a);
    } });
    box.classList.add('kpr-base-card');
    box.append(el('div', 'kpr-card-under'));
    return box;
  }
  // пункты меню «⋯» уводят с экрана мимо наших ссылок
  D.addEventListener('kpr-base:leave', () => save());
  function select(label, value, options, pick) {
    const s = el('select', 'form-select kpr-base-select');
    s.setAttribute('aria-label', label);
    for (const [v, text, n] of options) {
      const o = el('option', '', n === undefined ? text : `${text} (${num(n)})`);
      o.value = v;
      o.disabled = n === 0 && v !== value;
      s.append(o);
    }
    s.value = value;
    s.dataset.key = label;
    s.addEventListener('change', () => pick(s.value));
    return s;
  }
  // строка фильтров строится по описанию из расчёта
  function filters(s, r, set = (key, list) => go(having(s, key, list), true)) {
    const row = el('div', 'kpr-base-filters');
    for (const f of r.filters) {
      const picked = values(s, f.id);
      let choice = f.options;
      if (f.id === 'spot') {   // места — только выбранной страны
        const land = values(s, 'land')[0];
        if (!land && !picked.length) continue;
        if (land) choice = choice.filter((o) => o[0].startsWith(land + '|'));
      }
      if (!picked.length && !choice.some((o) => o[2] !== 0)) continue;
      if (f.multi) {
        const box_ = el('details', 'kpr-base-multi'), list = el('div', 'kpr-base-drop');
        box_.open = openMulti === f.id;
        box_.addEventListener('toggle', () => { if (box_.open) openMulti = f.id; else if (openMulti === f.id) openMulti = ''; });
        for (const [v, label, n] of f.options) {
          const yes = picked.includes(v);
          const b = button('kpr-pill' + (yes ? ' active' : ''), `${label} · ${num(n)}`, () => set(f.id, yes ? picked.filter((x) => x !== v) : [...picked, v]));
          b.setAttribute('aria-pressed', yes);
          b.disabled = !n && !yes;
          b.dataset.key = f.id + ':' + v;
          list.append(b);
        }
        const sum = el('summary', 'form-select kpr-base-select', picked.length ? `${f.title}: ${picked.length}` : f.title);
        sum.dataset.key = f.id;
        box_.append(sum, list);
        row.append(box_);
        continue;
      }
      const value = picked[0] || '', own = f.custom === 'years' && value.includes('-');
      const options = [['', f.any], ...choice];
      if (f.custom === 'years') options.push(['own', 'Свои…']);
      row.append(select(f.title, own ? 'own' : value, options, (v) => set(f.id, v === 'own' ? ['1990-'] : v ? [v] : [])));
      if (!own) continue;
      const [from, till] = value.split('-');
      const field = (label, x) => {
        const i = el('input', 'form-control kpr-base-year');
        i.type = 'number'; i.min = 1900; i.max = 2100; i.placeholder = label; i.value = x; i.dataset.key = label;
        i.setAttribute('aria-label', 'Год ' + label);
        return i;
      };
      const a = field('от', from), b = field('до', till);
      const good = (x) => (/^\d{4}$/.test(x) ? x : '');
      const apply = () => {
        let [x, y] = [good(a.value), good(b.value)];
        if (x && y && x > y) [x, y] = [y, x];
        set(f.id, x || y ? [x + '-' + y] : []);
      };
      a.addEventListener('change', apply);
      b.addEventListener('change', apply);
      row.append(a, b);
    }
    if (!r.sorts) return row;
    const sorts = el('div', 'kpr-base-sorts');
    sorts.setAttribute('role', 'group');
    sorts.setAttribute('aria-label', 'Сортировка');
    for (const [id, title, seeded] of r.sorts) {
      // повторный щелчок по «Вперемешку» мешает заново
      const b = button('kpr-pill' + (r.sort === id ? ' active' : ''), title, () => go(hashOf({ ...s, sort: id, seed: seeded ? 1 + Math.floor(Math.random() * 1e6) : 0 }), true));
      b.setAttribute('aria-pressed', r.sort === id);
      b.dataset.key = 'sort:' + id;
      sorts.append(b);
    }
    row.append(sorts);
    return row;
  }
  const filtered = (s, r) => r.filters.some((f) => values(s, f.id).length);
  // то же состояние без фильтров: остаётся только то, что выбрано как список
  const unfiltered = (s, r) => hashOf({ ...s, pick: s.pick.filter((x) => !r.filters.some((f) => f.id === x[0])) });
  function chosen(s, r, set = (key, list) => go(having(s, key, list), true), reset = () => go(unfiltered(s, r), true)) {
    const row = el('div', 'kpr-base-chosen');
    for (const f of r.filters) {
      const picked = values(s, f.id);
      for (const v of picked) {
        const known = f.options.find((o) => o[0] === v);
        const text = known ? known[1] : v.replace(/^-/, 'по ').replace(/-$/, ' и позже').replace('-', '–');
        const b = button('kpr-pill active', [text, ' ', PILL_X()], () => set(f.id, picked.filter((x) => x !== v)));
        b.setAttribute('aria-label', 'Убрать: ' + text);
        row.append(b);
      }
    }
    if (filtered(s, r)) row.append(button('btn btn-secondary btn-sm', 'Сбросить', reset));
    const found = el('span', 'kpr-base-found', 'Подходит: ' + num(r.found));
    found.setAttribute('role', 'status');
    row.append(found);
    return row;
  }
  function listHead(s, r) {
    const head = el('div', 'kpr-base-listhead');
    head.append(link('kpr-base-back', BACK(), BASE_HASH));
    if (baseKind() !== 'series') head.append(' · ', link('kpr-base-back', 'Показать на карте', toMap(s.pick)));
    const title = el('h2', 'kpr-base-title');
    const without = (kind, v) => hashOf({ ...s, pick: s.pick.filter((x) => x[0] !== kind || x[1] !== v) });
    for (const [kind, v, label] of r.subjects) {
      const part = el('span', 'kpr-base-subject', label);
      if (r.subjects.length > 1) {
        const x = link('kpr-base-x', PILL_X(), without(kind, v));
        x.setAttribute('aria-label', 'Убрать: ' + v);
        part.append(x);
      }
      title.append(part);
    }
    if (!r.subjects.length) title.textContent = kindWords().all;
    head.append(title);
    const with_ = (kind, v) => hashOf({ ...s, pick: [...s.pick, [kind, v]] });
    if (r.near.length || r.add.length) {
      const near = el('div', 'kpr-base-near');
      near.append(el('span', 'kpr-base-label', 'Рядом'));
      for (const [kind, v, n] of r.near) {
        const pair = el('span', 'kpr-base-pair'), add = link('kpr-base-plus', R.icon('plus', 2.5, '.9em'), with_(kind, v));
        add.setAttribute('aria-label', 'Добавить: ' + v);
        add.title = 'Обе темы сразу';
        const name = link('kpr-base-neigh', `${v} · ${num(n)}`, to([kind, v]));
        name.title = 'Общих фильмов: ' + num(n);
        pair.append(name, add);
        near.append(pair);
      }
      if (r.add.length) {
        near.append(select('Добавить тему', '', [['', 'Добавить тему…'], ...r.add.map(([, v, n], i) => [String(i), v, n])],
          (i) => { const x = r.add[+i]; if (i !== '' && x) go(with_(x[0], x[1])); }));
      }
      head.append(near);
    }
    return head;
  }
  function listView(s, r, dropped) {
    const grid = el('div', 'kp-grid kpr-base-grid'), tail = el('div', 'kpr-base-tail');
    // отобрали по месту съёмок — под карточкой видно, где именно снимали
    const card = (f) => {
      const box = filmCard(f);
      if (f.spots && values(s, 'land').length) box.lastChild.append(el('p', 'kpr-base-spots', 'Снимали: ' + f.spots.join(', ')));
      return box;
    };
    grid.append(...r.items.map(card));
    // подпись под списком «Ещё»
    const more = button('btn btn-secondary', 'Показать ещё', async () => {
      more.disabled = true;
      const limit = grid.childElementCount + PAGE, turn = drawn;
      const next = await ask('list', { ...s, limit }).catch(() => null);
      if (turn !== drawn || !open) return;
      more.disabled = false;
      if (!next) return;
      const items = next.items.slice(grid.childElementCount).map(card);
      grid.append(...items);
      save({ n: grid.childElementCount });
      if (grid.childElementCount >= next.found) more.remove();
    });
    if (r.found > r.items.length) tail.append(more);
    const narrowed = filtered(s, r);
    const empty = !r.found && (r.hidden ? cutNote(`«Скрыть лишнее» убрало все подходящие ${kindWords().title.toLowerCase()}: ` + num(r.hidden) + '.') : note('Ничего не нашлось', narrowed ? `Под выбранные фильтры не подходит ни один ${kindWords().one}.` : `В этом списке пока нет ${kindWords().many}.`,
      narrowed ? button('btn btn-primary', 'Сбросить', () => go(unfiltered(s, r), true)) : link('btn btn-primary', 'К темам', BASE_HASH)));
    // перерисовка не должна ронять фокус с того, чем только что пользовались
    const focus = body.contains(D.activeElement) ? D.activeElement.dataset.key : '';
    const lost = dropped.length ? [el('p', 'kpr-base-dropped', 'Не получилось применить и убрано из отбора: ' + dropped.map((x) => x[1].slice(x[1].indexOf('|') + 1)).join(', ') + '.')] : [];
    body.replaceChildren(listHead(s, r), ...lost, filters(s, r), chosen(s, r), empty || grid, tail);
    if (focus) { const again = [...body.querySelectorAll('[data-key]')].find((x) => x.dataset.key === focus); if (again) again.focus({ preventScroll: true }); }
  }

  // те же фильтры для других экранов («Как этот, но…»). pick — пары из адреса, put(новые пары) — перейти с ними
  function filterBar(pick, r, put) {
    const s = { pick }, ids = r.filters.map((f) => f.id);
    const set = (key, list) => put([...others(pick, key), ...list.map((v) => [key, v])]);
    const reset = () => put(pick.filter((x) => !ids.includes(x[0])));
    const picked = chosen(s, r, set, reset);
    picked.querySelector('.kpr-base-found').remove();   // своё число у экрана уже есть
    return { nodes: [filters(s, r, set), picked], count: ids.reduce((n, id) => n + values(s, id).length, 0), reset };
  }

  // ---------- карта ----------
  let chart = null, flown = 0, shownState = null, mapPanel = false;
  // шкала лет на карте тоже в адресе: «Назад» с фильма её возвращает
  function spanned(span) {
    if (shownState) shownState.span = span;
    const s = hashState();
    if (!open || !chart || !s || !s.map) return;
    history.replaceState(history.state, '', location.pathname + location.search + hashOf({ ...s, span }));
  }
  // место на карте живёт в адресе: «Назад» с фильма возвращает на него
  function seen(at) {
    // фильтры над картой строят новый адрес из этого же объекта: место в нём должно быть нынешним
    if (shownState) Object.assign(shownState, { at, film: 0 });
    const s = hashState();
    if (!open || !chart || !s || !s.map) return;
    chart.wrote(at);
    history.replaceState(history.state, '', location.pathname + location.search + hashOf({ ...s, at, film: 0 }));
  }
  function dropMap() {
    if (!chart) return;
    chart.destroy();
    chart = null;
    shownState = null;
    flown = 0;
    box.classList.remove('kpr-base--map');
  }
  async function mapView(s, turn) {
    if (!chart) {
      chart = rikiFilmMap({ films: (kps) => ask('mapFilms', kps), peek: (kps) => ask('peek', kps), href: searchHref, onView: seen, onSpan: spanned, onLeave: (at) => { seen(at); save(); } });
      box.classList.add('kpr-base--map');
    }
    if (!chart.el.isConnected) body.replaceChildren(chart.el);
    const mine = chart;
    shownState = s;
    // просмотренные из «Моей карты» обведены и здесь
    ask('graph', { seen: true, entries: rikiMyFilms.all().entries, absent: absent() }).then((ids) => { if (mine === chart) mine.setSeen(ids); },
      (e) => console.info('[Kinopub: карта] просмотренные:', e && e.message));
    const r = await ask('list', { pick: s.pick, limit: 1, all: !!s.pick.length });
    if (turn !== drawn || !open || mine !== chart) return;
    if (!r) { go(toMap(), true); return; }   // в адресе незнакомое
    const row = el('div', 'kpr-base-chosen');
    row.append(link('kpr-pill', BACK(), BASE_HASH));
    for (const [kind, v] of r.subjects) {
      const x = button('kpr-pill active', [v, ' ', PILL_X()], () => go(hashOf({ ...s, pick: s.pick.filter((p) => p[0] !== kind || p[1] !== v) }), true));
      x.setAttribute('aria-label', 'Убрать: ' + v);
      row.append(x);
    }
    const bar = chosen(s, r);
    if (!s.pick.length) bar.querySelector('.kpr-base-found').remove();
    // фильтры — за одной кнопкой с числом включённых; годы здесь выбирает шкала внизу
    const panel = filters(s, { ...r, filters: r.filters.filter((f) => f.id !== 'years') });
    const count = r.filters.reduce((n, f) => n + values(s, f.id).length, 0);
    const toggle = button('kpr-map-filters' + (count ? ' active' : ''), count ? `Фильтры · ${count}` : 'Фильтры', () => {
      mapPanel = !mapPanel;
      panel.hidden = !mapPanel;
      toggle.setAttribute('aria-expanded', mapPanel);
    });
    toggle.setAttribute('aria-expanded', mapPanel);
    toggle.dataset.key = 'map-filters';
    panel.classList.add('kpr-map-panel');
    panel.hidden = !mapPanel;
    row.firstChild.after(toggle);
    row.append(...bar.childNodes);
    chart.top.replaceChildren(row, panel);
    window.scrollTo({ top: 0, behavior: 'instant' });
    await mine.show({ at: s.at, span: s.span, kps: s.pick.length ? r.kps : null, key: JSON.stringify(s.pick), cut: cutKey() });
    if (turn !== drawn || !open || mine !== chart) return;
    if (s.film && s.film !== flown) { flown = s.film; await mine.flyFilm(s.film); }
    source(r.made, r.total);
  }

  // ---------- отсечка ----------
  const cutNote = (text) => note('Всё скрыто', text, button('btn btn-primary', 'Показать скрытое', () => cut.set({ on: false })));
  cut.on((state) => {
    wall = null;
    if (base) base.then((b) => b.ask('cut', state)).catch(() => {});
    if (!open) return;
    sieve.sync();
    hints.textContent = '';
    hideHints();
    save({ n: 0 });
    draw();
  });
/*@include cut-panel.js*/

  // ---------- «идеи» ----------
  const hashTool = () => {
    const h = location.hash;
    if (!h.startsWith(BASE_HASH + '/')) return null;
    const q = new URLSearchParams(h.slice(BASE_HASH.length + 1));
    return ideas.title(q) ? q : null;
  };
  const ideas = rikiIdeasUI({
    link, follow, button, go, ask, note, num, BACK, filterBar, filmCard: (f, own) => filmCard(f, own),
    redraw: () => { wall = null; if (sieve) sieve.sync(); draw(); },
    unrate: () => { if (cut.get().rate) cut.set({ rate: '' }); },
    made: () => (wall && wall.made) || '',
    shown: () => +place().n || 0, keep: (n) => save({ n }),
  });

  // ---------- ошибки ----------
  // не скачалось (сеть, сервер, кэш) — одно; сломалось внутри (битый адрес, расчёт) — другое, и интернет тут ни при чём
  const loadError = (e) => /^(films|details|map|map-labels|plus|feel)\.(json|bin): |^filmdb: (недавно|кэш не|в прошлый|на сервере)/.test((e && e.message) || '');
  const again = () => button('btn btn-primary', 'Повторить', () => { body.textContent = ''; Promise.all([db.retry(), extras.retry()]).then(draw); });
  const broken = () => note('Что-то пошло не так', 'Это не связь: сломалось при открытии этой страницы раздела.',
    location.hash === keepKind(BASE_HASH) ? again() : button('btn btn-primary', 'К началу раздела', () => go(BASE_HASH, true)));

  // ---------- рисование ----------
  // в этом виде такого нет или фильтр не загрузился: убираем только непригодное и говорим об этом.
  // Адрес не трогаем: в другом виде выбор вернётся
  async function usable(s, limit) {
    const pick = [], dropped = [];
    for (const x of s.pick) (await ask('list', { pick: [x], limit: 1 }) ? pick : dropped).push(x);
    for (const sort of [s.sort, '']) {   // сортировка могла держаться на убранном
      const list = { ...s, pick, sort }, r = await ask('list', { ...list, limit });
      if (r) return { list, r, dropped };
    }
    return { list: s, r: null, dropped: [] };
  }
  async function draw() {
    open = true;
    R.sheets.light(BASE_HASH);
    hideHints();
    mark();
    const turn = ++drawn, at = place();
    const tool = hashTool();
    if (tool && ideas.complete(tool)) { history.replaceState(history.state, '', location.pathname + location.search + ideas.complete(tool)); return draw(); }
    const s = tool ? null : hashState();
    dropCards();
    if (s && s.map) {
      body.removeAttribute('aria-busy');
      try { await mapView(s, turn); } catch (e) {
        if (turn !== drawn || !open) return;
        console.info('[Kinopub: карта]', e.message || e);
        dropMap();
        body.replaceChildren(loadError(e) ? note('Карта не открылась', 'Нет связи с сервером базы или карта ещё не опубликована.', again()) : broken());
      }
      return;
    }
    dropMap();
    // прежний экран остаётся, пока считается новый: пустоты нет
    const wait = setTimeout(() => {
      if (turn === drawn && !body.childElementCount) body.replaceChildren(note('Загружаю базу фильмов…', 'Около 3,5 МБ, один раз: дальше она лежит в браузере.'));
    }, 150);
    body.setAttribute('aria-busy', 'true');
    try {
      if (tool) {
        const nodes = await ideas.draw(tool, () => turn === drawn && open);
        if (turn !== drawn || !open) return;
        if (nodes) {
          const focus = body.contains(D.activeElement) ? D.activeElement.dataset.key : '';
          body.replaceChildren(...nodes);
          if (focus) { const again = [...body.querySelectorAll('[data-key]')].find((x) => x.dataset.key === focus); if (again) again.focus({ preventScroll: true }); }
          const about = await ask('about');
          if (turn !== drawn || !open) return;
          source(about.made, about.films);
          window.scrollTo({ top: at.y || 0, behavior: 'instant' });
          return;
        }
      }
      const limit = Math.min(Math.max(at.n || 0, PAGE), 480);
      let list = s, dropped = [], r = s && await ask('list', { ...s, limit });
      if (s && !r) ({ list, r, dropped } = await usable(s, limit));
      const w = s && r ? null : await loadWall();
      if (turn !== drawn || !open) return;
      if (r) { listView(list, r, dropped); source(r.made, r.total); }
      else { wallView(w); source(w.made, w.total); }
      // место на странице: при «Назад» и перезагрузке — прежнее, на новой странице раздела — начало
      window.scrollTo({ top: at.y || 0, behavior: 'instant' });
    } catch (e) {
      if (turn !== drawn || !open) return;
      console.info('[Kinopub: база фильмов]', e.message || e);
      // сервер ответил ошибкой — связь есть, дело не в интернете человека
      const down = /ответ \d{3}/.test(e.message || '');
      body.replaceChildren(loadError(e) ? note(down ? 'База пока недоступна' : 'База фильмов не загрузилась',
        down ? 'Сервер базы не отдаёт файлы. Повторите позже.' : 'Нет связи с сервером базы. Проверьте интернет или блокировщик и повторите.', again()) : broken());
      foot.textContent = '';
    } finally {
      clearTimeout(wait);
      if (turn === drawn) body.removeAttribute('aria-busy');
    }
  }
  function closed() {
    open = false;
    drawn++;
    asked++;
    R.sheets.light('');
    sieve.shut();
    if (lazy) lazy.disconnect();
    // всё, что держит фильмы, отпускаем
    dropCards();
    dropMap();
    body.textContent = '';
    input.value = '';
    hideHints();
    wall = null;
    drop();
  }

  // ---------- поиск ----------
  function searchBox() {
    const form = el('form', 'kpr-base-search');
    input = el('input', 'form-control');
    input.type = 'search';
    input.placeholder = 'Фильм, режиссёр, актёр, тема, серия';
    input.autocomplete = 'off';
    input.setAttribute('aria-label', 'Поиск по базе фильмов');
    hints = el('div', 'kpr-base-hints');
    hints.hidden = true;
    // указатель строится заранее, пока набирают первые буквы
    input.addEventListener('focus', () => { ask('search', '').catch(() => {}); if (hints.childElementCount) hints.hidden = false; });
    input.addEventListener('input', suggest);
    form.addEventListener('submit', (e) => { e.preventDefault(); const first = !hints.hidden && hints.querySelector('a'); if (first) first.click(); });
    // отправка по Enter — не нажатие мышью: переходим по первой подсказке сами
    form.addEventListener('focusout', (e) => { if (!form.contains(e.relatedTarget)) hints.hidden = true; });
    form.append(input, hints);
    return form;
  }
  function hideHints() { if (hints) hints.hidden = true; }
  async function suggest() {
    const turn = ++asked, text = input.value;
    const r = await ask('search', text).catch(() => null);
    if (turn !== asked || !open || input.value !== text) return;
    hints.textContent = '';
    hints.hidden = text.trim().length < 2;
    if (!r) { hints.append(el('p', '', 'База не загрузилась')); return; }
    const group = (title, items) => {
      if (!items.length) return;
      const s = el('div', 'kpr-base-hint-group');
      s.append(el('span', 'kpr-base-label', title), ...items);
      hints.append(s);
    };
    group(kindWords().title, r.films.map((f) => {
      const a = el('a', '', `${f.ru || f.orig} · ${f.year}`);
      filmLink(a, f);
      if (f.cut) a.append(el('span', 'kpr-base-cutmark', 'скрыт настройкой'));
      a.addEventListener('click', (e) => {
        // на карте — летим к нему; ⌘ и средняя кнопка открывают фильм как обычно
        if (!chart || f.cut || !e.isTrusted || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) { save(); return; }
        e.preventDefault();
        e.stopPropagation();
        asked++;
        hideHints();
        input.value = '';
        chart.flyFilm(f.kp).then((found) => { if (!found) location.assign(a.href); });
      });
      return a;
    }));
    for (const g of r.groups) group(g.title, g.items.map(([v, n]) => link('', `${v} · ${num(n)}`, chart ? toMap([[g.kind, v]]) : to([g.kind, v]))));
    if (!hints.childElementCount) hints.append(el('p', '', 'Ничего не нашлось'));
  }
  // открытый выпадающий список фильтра («Жанр»): закрыть и вернуть его
  function shutList() {
    const list = body && body.querySelector('.kpr-base-multi[open]');
    if (list) { list.open = false; openMulti = ''; }
    return list;
  }
  D.addEventListener('pointerdown', (e) => {
    const list = open && body && body.querySelector('.kpr-base-multi[open]');
    if (list && e.isTrusted && !list.contains(e.target)) shutList();
    if (open && sieve && e.isTrusted && !sieve.node.contains(e.target)) sieve.shut();
  }, true);
  // стрелки по подсказкам и Escape; Enter по ссылке и Tab браузер делает сам
  function keys(e) {
    if (e.key === 'Escape') {
      if (sieve.shut()) { e.preventDefault(); sieve.button.focus({ preventScroll: true }); return; }
      const list = shutList();
      if (list) { e.preventDefault(); list.querySelector('summary').focus({ preventScroll: true }); return; }
      const toggle = chart && mapPanel && chart.top.contains(e.target) && chart.top.querySelector('.kpr-map-filters');
      if (toggle) { e.preventDefault(); toggle.click(); mapPanel = false; chart.top.querySelector('.kpr-map-panel').hidden = true; toggle.focus(); return; }
    }
    if (chart && chart.keys(e)) return;
    if (ideas.keys(e)) return;
    const form = input.parentElement;
    if (!form.contains(e.target) || hints.hidden) return;
    const links = [...hints.querySelectorAll('a')], at = links.indexOf(e.target);
    if (e.key === 'Escape') { e.preventDefault(); asked++; hints.textContent = ''; hints.hidden = true; input.focus(); }
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && links.length) {
      e.preventDefault();
      const next = e.key === 'ArrowDown' ? at + 1 : at - 1;
      (next < 0 || next >= links.length ? input : links[next]).focus();
    }
  }

  R.sheets.add({
    hash: BASE_HASH, title: NAME, enabled: () => on,
    match: (h) => h === BASE_HASH || h.startsWith(BASE_HASH + '/'),
    node, draw, closed, keys, heading: () => (chart ? chart.stage : host.querySelector('h1')),
  });

  // ---------- входы: меню слева и под аватаркой ----------
  const menus = () => R.sheets.menus(BASE_HASH, NAME, 'bi-bookshelf', { on, beta: true });
  function start() { menus(); if (open) R.sheets.light(BASE_HASH); }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start, { once: true }); else start();
  D.addEventListener('kp-softnav:load', start);
  window.addEventListener('pagehide', () => save());
  R.on('filmbase', (v) => { on = v; menus(); R.sheets.check(); });
})();
