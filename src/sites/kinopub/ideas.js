//! «Идеи» раздела «База фильмов»: плитки на стене и экраны «Как этот, но…», «Смешать два», «Дикая смесь»,
//! «Спрятанное золото», «О базе». Считает расчёт (filmideas.js) в том же Worker, здесь только экран.
//! Состояние в хеше: #riki-base/tool=like&kp=301&k=dark,funny. ui даёт раздел (base.js): общие ссылки, кнопки и карточки.
//! Строки из базы — только через textContent, ссылки — свои и на перечисленные источники.
const rikiIdeasUI = (ui) => {
  const { link, button, go, ask, note, num, BACK } = ui;
  // входы на стене: новые (карты) добавляются строкой
  const TOOLS = [
    { tool: 'mymap', hash: MY_HASH, icon: 'diagram-3', title: 'Моя карта', sub: 'ваши фильмы и связи между ними' },
    { tool: 'map', hash: baseHash([['map', '']]), icon: 'map', title: 'Карта кино', sub: 'все фильмы на одном поле' },
    { tool: 'like', icon: 'sliders', title: 'Как этот, но…', sub: 'мрачнее, смешнее, новее' },
    { tool: 'mix', icon: 'intersect', title: 'Смешать два', sub: 'что-то между двумя фильмами' },
    { tool: 'wild', icon: 'shuffle', title: 'Дикая смесь', sub: 'редкие сочетания тем' },
    { tool: 'gems', icon: 'star', title: 'Спрятанное золото', sub: 'высокая оценка, мало кто знает' },
  ];
  const to = (tool, params = {}) => keepKind(baseHash({ tool, ...params }));
  const count = (n) => num(n) + ' ' + plural(n, kindWords().one, kindWords().few, kindWords().many);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const rnd = () => 1 + Math.floor(Math.random() * 1e6);
  // число из адреса: целое и не меньше нуля, иначе 0
  const whole = (s) => { const n = Math.floor(+s); return n > 0 && n <= 1e9 ? n : 0; };
  let asked = 0;

  // ---------- плитки ----------
  function tiles() {
    const row = el('nav', 'kpr-tools');
    row.setAttribute('aria-label', 'Способы поиска');
    for (const t of TOOLS) {
      const a = link('kpr-tool kpr-tool--' + t.tool, undefined, t.hash || to(t.tool));
      const icon = el('i', 'bi bi-' + t.icon), text = el('span', 'kpr-tool-text');
      icon.setAttribute('aria-hidden', 'true');
      text.append(el('b', '', t.title), el('span', '', t.sub));
      a.append(icon, text);
      row.append(a);
    }
    return row;
  }
  // плашки под карточкой и в шапке; themes — какие из слов темы: они ведут на свою страницу
  function words(list, themes, label) {
    const row = rikiSiteCards.chips(list.map((t) => [t, themes.has(t) ? t : null]), (text, hash) => link('kpr-sim-chip', text, hash));
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', label);
    row.title = label;
    return row;
  }
  // карточка и под ней: плашки, потом пояснения [класс, текст]; own — своё у карточки (site-cards.js)
  function withText(f, rows, lines = [], own = {}) {
    const box = ui.filmCard(f, own);
    box.lastChild.append(...rows, ...lines.map(([cls, text]) => el('p', 'kpr-idea-why ' + cls, text)));
    return box;
  }
  function head(title, sub) {
    const h = el('div', 'kpr-base-listhead');
    h.append(link('kpr-base-back', BACK(), BASE_HASH));
    if (title) h.append(el('h2', 'kpr-base-title', title));
    if (sub) h.append(el('p', 'kpr-idea-sub', sub));
    return h;
  }
  const grid = (items) => { const g = el('div', 'kp-grid kpr-base-grid'); g.append(...items); return g; };

  // ---------- поиск фильма с подсказками ----------
  function picker(label, pick, value = '') {
    const box = el('div', 'kpr-pick'), input = el('input', 'form-control'), list = el('div', 'kpr-base-hints');
    input.type = 'search';
    input.value = value;
    input.placeholder = label;
    input.autocomplete = 'off';
    input.dataset.key = 'pick:' + label;
    input.setAttribute('aria-label', label);
    list.hidden = true;
    const run = async () => {
      const turn = ++asked, text = input.value;
      const found = await ask('pick', text).catch(() => null);
      if (turn !== asked || input.value !== text || !found) return;
      list.textContent = '';
      list.hidden = text.trim().length < 3;
      for (const f of found) {
        const b = button('kpr-pick-item', `${f.ru || f.orig} · ${f.year}` + (f.ru && f.orig && f.ru !== f.orig ? ` · ${f.orig}` : ''), () => pick(f));
        list.append(b);
      }
      if (!found.length) list.append(el('p', '', 'Ничего не нашлось'));
    };
    input.addEventListener('focus', () => { if (!input.value) ask('pick', '').catch(() => {}); else if (list.childElementCount) list.hidden = false; });
    input.addEventListener('input', run);
    box.addEventListener('focusout', (e) => { if (!box.contains(e.relatedTarget)) list.hidden = true; });
    box.append(input, list);
    if (value) run();   // название уже вписано: сразу показываем, что на него есть
    return box;
  }
  // стрелки, Enter и Escape в подсказках (клавиши приходят от листа)
  function keys(e) {
    const box = e.target.closest && e.target.closest('.kpr-pick');
    if (!box) return false;
    const list = box.querySelector('.kpr-base-hints'), input = box.querySelector('input'), items = [...list.querySelectorAll('button')];
    if (list.hidden) return false;
    const at = items.indexOf(e.target);
    if (e.key === 'Escape') { list.hidden = true; input.focus(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const next = e.key === 'ArrowDown' ? at + 1 : at - 1;
      (next < 0 || next >= items.length ? input : items[next]).focus();
    } else if (e.key === 'Enter' && at < 0 && items[0]) items[0].click();
    else return false;
    e.preventDefault();
    return true;
  }

  // ---------- как этот, но… ----------
  const PAIRS = [['slow', 'fast']];
  const OWN = ['tool', 'kp', 'k', 't', 'o', 'y', 'kind'];   // всё остальное в адресе — фильтры стены
  let opened = false;   // панель фильтров раскрыта
  // название из адреса: он приходит извне, поэтому только короткий текст
  const said = (q, key) => (q.get(key) || '').slice(0, 200).trim();
  function lost(name) {
    const box = picker(`Название ${kindWords().few}`, (f) => go(to('like', { kp: f.kp })), name);
    return [head('Как этот, но…'), note(name ? `Этого ${kindWords().few} в нашей базе пока нет` : `Этого ${kindWords().few} нет в базе`, '', box)];
  }
  // пришли с постера сайта: ищем фильм в базе по названию и году, к сайту не ходим
  async function arrive(q, on) {
    const t = said(q, 't'), o = said(q, 'o'), y = whole(q.get('y'));
    const r = await ask('find', { t, o, y: y >= 1870 && y <= 2200 ? y : 0 });
    if (!on()) return null;
    if (r.kp) { go(to('like', { kp: r.kp }), true); return null; }
    if (!r.list) return lost(t || o);
    // та же карточка, только ведёт не в фильм, а к похожим на него; тёзок различает год под ней
    const items = r.list.map((f) => {
      const href = to('like', { kp: f.kp });
      return withText(f, [rikiSiteCards.chips([[f.year, null]])], [], { href, ready: (a) => ui.follow(a, href) });
    });
    return [head(items.length > 1 ? 'Какой из них?' : 'Это он?', `«${t || o}»: выберите ${kindWords().one}, от которого отталкиваться.`), grid(items)];
  }
  // случайная пара из базы; подходящей нет — кнопка говорит об этом
  function randomButton(text, on, use) {
    const b = button('btn btn-secondary', text, async () => {
      b.disabled = true;
      const pair = await ask('mixRandom', rnd()).catch(() => null);
      if (!on()) return;
      if (!pair) { b.textContent = 'Подходящих не нашлось'; return; }
      b.disabled = false;
      use(pair);
    });
    b.dataset.key = 'random';
    return b;
  }
  async function like(q, on) {
    const kp = +q.get('kp') || 0;
    if (!kp && (said(q, 't') || said(q, 'o'))) return arrive(q, on);
    if (!kp) {
      const random = randomButton(`Случайный ${kindWords().one}`, on, (pair) => go(to('like', { kp: pair.a })));
      return [head('Как этот, но…', `Выберите ${kindWords().one}, а потом, чем должно отличаться: мрачнее, смешнее, медленнее, новее.`),
        picker(`Название ${kindWords().few}`, (f) => go(to('like', { kp: f.kp }))), random];
    }
    const k = (q.get('k') || '').split(',').filter(Boolean);
    const pick = [...q].filter((x) => !OWN.includes(x[0])).slice(0, 60).map(([key, v]) => [key, v.slice(0, 100)]);
    // адрес этого экрана с такими «но» и фильтрами
    const at = (knobbed, filtered) => baseHash([['tool', 'like'], ['kp', kp], ...(knobbed.length ? [['k', knobbed.join(',')]] : []), ...filtered]);
    // сколько было открыто кнопкой «Показать ещё»: «Назад» с фильма возвращает столько же
    const r = await ask('like', { kp, on: k, pick, limit: Math.min(Math.max(ui.shown(), 24), 400) });
    if (!r) return lost(said(q, 't') || said(q, 'o'));
    const top = el('div', 'kp-grid kpr-idea-seed'), info = el('div', 'kpr-idea-info'), knobs = el('div', 'kpr-idea-knobs');
    knobs.setAttribute('role', 'group');
    knobs.setAttribute('aria-label', 'Чем отличаться');
    for (const [id, label] of r.knobs) {
      const yes = k.includes(id);
      const b = button('kpr-pill' + (yes ? ' active' : ''), label, () => {
        const other = PAIRS.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : []));
        const next = yes ? k.filter((x) => x !== id) : [...k.filter((x) => !other.includes(x)), id];
        go(at(next, pick), true);
      });
      b.setAttribute('aria-pressed', yes);
      b.dataset.key = 'k:' + id;
      knobs.append(b);
    }
    const sieve = ui.filterBar(pick, r, (next) => go(at(k, next), true)), panel = el('div', 'kpr-idea-panel'), bar = el('div', 'kpr-idea-bar');
    const toggle = button('kpr-pill kpr-idea-filters' + (sieve.count ? ' active' : ''), sieve.count ? `Фильтры · ${sieve.count}` : 'Фильтры', () => {
      opened = !opened;
      panel.hidden = !opened;
      toggle.setAttribute('aria-expanded', opened);
    });
    toggle.setAttribute('aria-expanded', opened);
    toggle.dataset.key = 'filters';
    panel.hidden = !opened;
    panel.append(...sieve.nodes);
    bar.append(knobs, toggle);
    const narrowed = k.length || sieve.count;
    const found = el('p', 'kpr-idea-sub', narrowed ? 'Подходит: ' + num(Math.min(r.total, 400)) + (r.total >= 400 ? '+' : '') : 'Пока просто похожие. Нажмите, чем должно отличаться.');
    found.setAttribute('role', 'status');
    const seed = r.seed, name = seed.ru || seed.orig, meta = el('p', 'kpr-idea-meta');
    // длительность здесь та же, что в углу карточки: с сайта, как только он о фильме ответил
    const facts = () => {
      const min = rikiSiteCards.minutes(seed);
      meta.textContent = [min && !seed.show ? rikiClock(min) : '', seed.genres.join(', '), seed.dir && 'режиссёр ' + seed.dir].filter(Boolean).join(' · ');
    };
    info.append(el('h2', 'kpr-idea-title', `${name} (${seed.year})`));
    if (seed.ru && seed.orig && seed.ru !== seed.orig) info.append(el('p', 'kpr-idea-orig', seed.orig));
    facts();
    info.append(meta);
    if (seed.spots) info.append(el('p', 'kpr-idea-meta', 'Где снимали: ' + seed.spots.join(', ')));
    if (seed.tags.length) info.append(words(seed.tags, new Set(seed.tags), `Темы «${name}»`));
    info.append(el('p', 'kpr-idea-label', 'Похожее, но…'), bar, panel, found);
    if (r.approx) info.append(el('p', 'kpr-idea-sub', 'Про настроение этого названия данных нет, подбираю по жанрам и темам.'));
    info.append(link('kpr-base-back', `Выбрать другой ${kindWords().one}`, to('like')));
    top.append(ui.filmCard(seed, { ready: facts }), info);
    const item = (themes) => (f) => {
      const lines = f.why.map((w) => ['kpr-idea-shift', w]);
      if (f.approx && k.some((x) => x !== 'newer' && x !== 'quiet')) lines.push(['kpr-idea-approx', 'приблизительно']);
      return withText(f, f.share.length ? [words(f.share, themes, `Общее с «${name}»`)] : [], lines);
    };
    const out = [head(), top];
    if (!r.items.length) {
      out.push(sieve.count
        ? note('Ничего не нашлось', `Среди похожих под выбранные фильтры не подходит ни один ${kindWords().one}.`, button('btn btn-primary', 'Сбросить фильтры', sieve.reset))
        : note('Ничего не нашлось', 'С такими «но» похожих нет. Уберите одно из условий.', button('btn btn-primary', 'Сбросить', () => go(to('like', { kp }), true))));
      return out;
    }
    const list = grid(r.items.map(item(new Set(r.themes))));
    out.push(list);
    if (r.total > r.items.length) {
      const more = button('btn btn-secondary kpr-idea-more', 'Показать ещё', async () => {
        more.disabled = true;
        const have = list.childElementCount;
        const next = await ask('like', { kp, on: k, pick, limit: have + 24 }).catch(() => null);
        if (!on()) return;
        more.disabled = false;
        if (!next) return;
        list.append(...next.items.slice(have).map(item(new Set(next.themes))));
        ui.keep(list.childElementCount);
        if (list.childElementCount >= next.total) more.remove();
      });
      more.dataset.key = 'more';
      out.push(more);
    }
    return out;
  }

  // ---------- смешать два ----------
  async function mix(q, on) {
    const a = +q.get('a') || 0, b = +q.get('b') || 0;
    const [fa, fb, r] = await Promise.all([a ? ask('one', a) : null, b ? ask('one', b) : null, a && b && a !== b ? ask('mix', { a, b, limit: 18 }) : null]);
    const at = (x, y) => to('mix', Object.assign({}, x ? { a: x } : {}, y ? { b: y } : {}));
    const slot = (name, f, label, pick) => {
      const s = el('div', 'kpr-idea-slot kpr-idea-slot--' + name);
      if (!f) s.append(el('p', 'kpr-idea-title', label), picker(label, (x) => go(pick(x.kp), true)));
      else {
        const drop = button('kpr-pill', 'Другой', () => go(pick(0), true));
        drop.dataset.key = 'drop:' + name;
        s.append(ui.filmCard(f), drop);
      }
      return s;
    };
    const slots = el('div', 'kpr-idea-slots'), swap = button('kpr-pill kpr-idea-swap', '⇄', () => go(at(b, a), true));
    swap.setAttribute('aria-label', 'Поменять местами');
    swap.title = 'Поменять местами';
    swap.dataset.key = 'swap';
    swap.disabled = !a && !b;
    slots.append(slot('a', fa, `Первый ${kindWords().one}`, (kp) => at(kp, b)), swap, slot('b', fb, `Второй ${kindWords().one}`, (kp) => at(a, kp)));
    const random = randomButton('Случайная пара', on, (pair) => go(to('mix', pair), true));
    const out = [head(`Смешать два ${kindWords().few}`, 'Не «похожие на один», а то, что стоит между ними.'), slots, random];
    if (fa && a === b) out.push(note(`Выберите два разных ${kindWords().few}`, `Сейчас на обоих местах один и тот же ${kindWords().one}.`));
    if (!r) return out;
    const names = [r.a, r.b].map((x) => x.ru || x.orig);
    if (!r.items.length) out.push(note('Между ними ничего не нашлось', 'У этих двух нет общих тропинок. Попробуйте другую пару.'));
    else {
      const themes = new Set(r.themes);
      // ряд плашек со своей подписью: от кого это
      const from = (cls, label, list, said = `Общее с ${label}`) => {
        const row = words(list, themes, said);
        row.classList.add(cls);
        row.prepend(el('b', '', 'от ' + label));
        return row;
      };
      out.push(grid(r.items.map((f) => {
        const rows = [from('kpr-idea-a', `«${names[0]}»`, f.from[0]), from('kpr-idea-b', `«${names[1]}»`, f.from[1])];
        if (f.both.length) rows.push(from('kpr-idea-both', 'обоих', f.both, 'Общее с обоими'));
        return withText(f, rows);
      })));
    }
    return out;
  }

  // ---------- дикая смесь ----------
  async function wild(q) {
    const seed = whole(q.get('seed')), at = whole(q.get('at'));
    const r = await ask('wild', { seed, at });
    if (!r.items.length) return [head('Дикая смесь'), note('Редких сочетаний не нашлось', 'Для них нужны дополнения базы, или меньше скрывайте кнопкой «Скрыть лишнее».')];
    const next = button('btn btn-primary kpr-idea-next', 'Ещё', () => go(to('wild', { seed, at: at + 1 })));
    next.dataset.key = 'next';
    const title = head('Дикая смесь');
    const big = el('p', 'kpr-idea-wild');
    big.setAttribute('role', 'status');
    big.textContent = `${cap(r.keys.join(' × '))}: ${count(r.n)}`;
    title.append(big, el('p', 'kpr-idea-sub', `Всего редких сочетаний: ${num(r.total)}. Метки из открытых источников, изредка промахиваются.`), next);
    return [title, grid(r.items.map((f) => ui.filmCard(f)))];
  }

  // ---------- спрятанное золото ----------
  async function gems(q, on) {
    const genre = q.get('g') || '', page = +q.get('p') || 0;
    const r = extras.rated ? await ask('gems', { genre, page }) : null;
    if (!r || !r.ready) {
      const title = head('Спрятанное золото', `${kindWords().title} с высокой оценкой, о которых мало кто знает.`);
      const box = el('div', 'kpr-idea-offer');
      box.append(el('p', '', 'Для этого нужны оценки IMDb. Ваш браузер сам скачает их с datasets.imdbws.com (около 9 МБ) и будет держать у себя; раз в две недели обновит. Без них показывать нечего: выдумывать «золото» мы не станем.'),
        el('p', 'kpr-idea-sub', 'Только для личного использования. ' + IMDB_CREDIT));
      const status = el('p', 'kpr-idea-sub');
      status.setAttribute('role', 'status');
      const b = button('btn btn-primary', 'Включить оценки IMDb (около 9 МБ)', async () => {
        b.disabled = true;
        status.textContent = 'Скачиваю оценки…';
        const ok = await extras.enable(ui.made()).catch((e) => { console.info('[Kinopub: база]', e.message || e); return false; });
        const rec = ok === true ? await extras.ratings() : null;
        if (rec) await ask('ratings', rec);
        if (!on()) return;
        if (rec) { ui.redraw(); return; }
        b.disabled = false;
        status.textContent = ok === 'full' ? 'Не хватило места: оценки не сохранились в браузере, поэтому не включены. Освободите место и нажмите ещё раз.'
          : 'Не получилось скачать. Нужны связь с datasets.imdbws.com и дополнения базы (они скачиваются вместе с ней).';
      });
      b.dataset.key = 'imdb';
      box.append(b, status);
      return [title, box];
    }
    const select = el('select', 'form-select kpr-base-select');
    select.setAttribute('aria-label', 'Жанр');
    select.dataset.key = 'genre';
    for (const [v, text] of [['', 'Любой жанр'], ...r.genres.map((g) => [g, g])]) { const o = el('option', '', text); o.value = v; select.append(o); }
    select.value = genre;
    select.addEventListener('change', () => go(to('gems', select.value ? { g: select.value } : {}), true));
    const bar = el('div', 'kpr-base-filters');
    const next = button('kpr-pill', 'Ещё', () => go(to('gems', Object.assign({ p: (r.page + 1) % r.pages }, genre ? { g: genre } : {}))));
    next.dataset.key = 'next';
    next.disabled = r.pages < 2;
    bar.append(select, el('span', 'kpr-base-found', `Нашлось: ${num(r.found)} · страница ${r.page + 1} из ${r.pages}`), next);
    const off = button('btn btn-secondary btn-sm', 'Выключить оценки IMDb', async () => {
      await extras.disable();
      await ask('ratings', null).catch(() => {});
      ui.unrate();
      if (on()) ui.redraw();
    });
    off.dataset.key = 'off';
    const out = [head('Спрятанное золото', 'Высокая оценка IMDb при малой известности. Оценки с поправкой на число голосов и на щедрость зрителей страны.'), bar];
    out.push(r.items.length ? grid(r.items.map((f) => ui.filmCard(f))) : note('Ничего не нашлось', 'В этом жанре таких нет.'), off);
    return out;
  }

  // ---------- о базе ----------
  const SOURCES = [
    ['Wikidata', 'https://www.wikidata.org/', 'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/', 'Фильмы и сериалы, жанры, люди, серии, места съёмок, часть тем, возраст по странам и первоисточники.',
      'Отдана в общественное достояние: можно всё, без условий.'],
    ['TVmaze', 'https://www.tvmaze.com/', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'Оценки и названия серий на странице сериала.',
      'Можно брать, если назвать источник и отдать результат на той же лицензии.'],
    ['Википедия, английская и русская', 'https://ru.wikipedia.org/', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'Темы из категорий статей о фильмах и из статей-списков, в том числе сцены после титров. Авторы — участники Википедии.',
      'Можно брать, если назвать источник и отдать результат на той же лицензии.'],
    ['Données Québec: Classement des long-métrages', 'https://www.donneesquebec.ca/', 'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/',
      'Пометки о содержимом фильмов (насилие, ужасы, грубый язык) от комиссии Квебека.', 'Отдана в общественное достояние: можно всё, без условий.'],
    ['OMDb.org', 'https://www.omdb.org/', 'CC BY 2.0 DE', 'https://creativecommons.org/licenses/by/2.0/de/', 'Категории и ключевые слова.',
      'Можно брать и переделывать, если назвать источник.'],
    ['Tag Genome 2021, MovieLens (GroupLens)', 'https://grouplens.org/datasets/movielens/tag-genome-2021/', 'CC BY-NC 3.0', 'https://creativecommons.org/licenses/by-nc/3.0/',
      '«Ощущения» фильмов. Dmitrii Kotkov, Alexandr Maslov, Mats Neovius (2021); Jesse Vig, Shilad Sen, John Riedl (2012).',
      'Только некоммерческое использование: эта база бесплатна, и на ней никто не зарабатывает.'],
    ['Wikipedia Clickstream', 'https://dumps.wikimedia.org/other/clickstream/', 'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/',
      'Обезличенные переходы читателей между статьями Википедии: из них «Читатели Википедии переходят отсюда».',
      'Отдана в общественное достояние: можно всё, без условий.'],
    ['IntroDB', 'https://introdb.app/', 'ODbL 1.0', 'https://opendatacommons.org/licenses/odbl/1-0/', 'Пропуск заставок в плеере: где начинаются заставка, пересказ и титры.',
      'Contains data from IntroDB (introdb.app), available under the ODbL.'],
    ['SkipDB', 'https://skipdb.tv/', 'ODbL 1.0', 'https://opendatacommons.org/licenses/odbl/1-0/', 'Пропуск заставок в плеере: те же метки для разных версий серии.',
      'Contains data from SkipDB (skipdb.tv), available under the ODbL.'],
  ];
  function outer(text, url) {
    const a = el('a', '', text);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  async function about() {
    const r = await ask('about');
    const roll = el('div', 'kpr-about'), date = String(r.made).slice(0, 10).split('-').reverse().join('.');
    const figures = el('dl', 'kpr-about-figures');
    const figure = (n, label) => { const d = el('div'); d.append(el('dt', '', label), el('dd', '', num(n))); figures.append(d); };
    figure(r.films, baseKind() === 'all' ? 'фильмов и сериалов' : kindWords().many);
    figure(r.topics, 'тем');
    if (r.feels) figure(r.feels, 'ощущений');
    figure(r.people, 'людей');
    figure(r.links, 'связей между ними');
    roll.append(el('p', 'kpr-about-kicker', 'База фильмов'), figures, el('p', 'kpr-idea-sub', 'Собрана ' + date + (r.plus ? '' : '. Дополнения (подробные темы и ощущения) сейчас не скачаны.')),
      el('h3', 'kpr-about-h', 'В ролях источников'));
    for (const [name, url, lic, licUrl, what, why] of SOURCES) {
      const block = el('section', 'kpr-about-source'), title = el('h4'), line = el('p', 'kpr-about-lic');
      title.append(outer(name, url));
      line.append('Лицензия: ', outer(lic, licUrl));
      block.append(title, el('p', '', what), line, el('p', 'kpr-about-why', why));
      roll.append(block);
    }
    const imdb = el('section', 'kpr-about-source'), t = el('h4'), line = el('p', 'kpr-about-lic');
    t.append(outer('IMDb, отдельно', 'https://developer.imdb.com/non-commercial-datasets/'));
    line.append(IMDB_CREDIT);
    imdb.append(t, el('p', '', 'Оценки — только после кнопки в «Спрятанном золоте».' + (r.rated ? ` Сейчас включены: ${count(r.rated)} с оценкой.` : '')), line,
      el('p', 'kpr-about-why', 'Для личного некоммерческого использования: файл ваш браузер берёт у самого IMDb и хранит только у себя.'));
    const map = el('section', 'kpr-about-source'), mt = el('h4'), ml = el('p', 'kpr-about-lic');
    mt.textContent = 'Карта кино';
    ml.append('Лицензия: ', outer('CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'));
    map.append(mt, el('p', '', 'Раскладка построена по темам из тех же источников (Википедия, OMDb.org, Wikidata).'), ml);
    roll.append(map, imdb, el('h3', 'kpr-about-h', 'А ещё'),
      el('p', '', 'Постеры показываются с Кинопоиска по номеру фильма. Данные отобраны, переведены, объединены и переупакованы; авторы источников это не проверяли и не одобряли. Гарантий нет.'),
      el('p', 'kpr-about-end', 'Конец'));
    return [head('О базе'), roll];
  }

  // on(): экран всё ещё тот, ради которого считали
  async function draw(q, on) {
    const run = { like, mix, wild, gems, about }[q.get('tool')];
    if (!run) return null;
    return run(q, on);
  }
  // дикой смеси нужно зерно: ставим его в адрес, чтобы «Назад» показывал то же
  const complete = (q) => (q.get('tool') === 'wild' && !whole(q.get('seed')) ? to('wild', { seed: rnd() }) : '');
  const title = (q) => ({ like: 'Как этот, но…', mix: 'Смешать два', wild: 'Дикая смесь', gems: 'Спрятанное золото', about: 'О базе' })[q.get('tool')];

  return { tiles, draw, keys, complete, title, to };
};
