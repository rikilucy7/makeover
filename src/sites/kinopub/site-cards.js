//! Карточка фильма из базы, одна на все экраны («Похожие» и «База фильмов»). Настоящая карточка сайта: что взять из
//! выдачи поиска, где это лежит и как собрать тот же a.kp-poster без запроса. Пока ответа нет — запасная в том же виде
//! и очередь к сайту, которая ставит на её место настоящую. Плашки под карточкой — chips(). Стили — card.css.
//! Сборщик ставит файл после films.js и перед similar.js; спрашивает сайт my-films.js, он же складывает сюда каждый ответ.
//! Ответ сайта недоверенный: из него берутся только текст, перечисленные теги, классы сайта и data-kp-*, картинка только
//! по http(s). Хранится разобранное, не HTML; «просмотрено» не хранится (устаревает), см. watched().
//! sm.cards = { номер КП: [когда, данные | 0 — на сайте нет | 1 — непонятно] }, данные: { id, t, s, y, p, o }.
//! o — что сайт кладёт на постер поверх картинки: строка или [тег, классы, { атрибуты }, ...дети].
const rikiSiteCards = (() => {
  const DAY = 864e5, TTL = { found: 30 * DAY, no: 7 * DAY, doubt: DAY }, LIMIT = 300;   // около 100 КБ
  const TAGS = new Set(['span', 'i', 'small', 'b', 'strong', 'em', 'progress']);
  const DROP = 'img, script, style, template, noscript, iframe, object, embed, link, meta, form, input, button, select, textarea, video, audio, svg';
  const CLASS = /^(kp-|bi$|bi-|badge$)/, ATTR = /^(data-kp-|title$|aria-|value$|max$)/;
  const store = () => R.gm('sm.');
  const text = (root, sel) => (root.querySelector(sel)?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const siteId = (href) => (String(href || '').match(/*@addr kp.viewIdRe*/) || [])[1] || '';

  // ---------- разбор ----------
  // дети узла в виде деревьев; ссылка и прочая чужая обёртка заменяется своим содержимым
  function trees(from, depth = 0) {
    const out = [];
    for (const n of from.childNodes) {
      if (n.nodeType === 3) { if (n.textContent.trim()) out.push(n.textContent.slice(0, 200)); continue; }
      if (n.nodeType !== 1 || n.matches(DROP) || n.matches('.kp-watched') || depth > 6) continue;
      const inner = trees(n, depth + 1);
      if (!TAGS.has(n.localName)) { out.push(...inner); continue; }
      const attrs = {};
      for (const a of n.attributes) if (ATTR.test(a.name)) attrs[a.name] = a.value.slice(0, 200);
      out.push([n.localName, [...n.classList].filter((c) => CLASS.test(c)).join(' '), attrs, ...inner]);
    }
    return out.slice(0, 40);
  }
  // со своего сайта только путь: зеркало может смениться
  function picture(img) {
    const raw = img && (img.getAttribute('data-src') || img.getAttribute('src'));
    if (!raw) return '';
    try {
      const u = new URL(raw, location.origin);
      if (!/^https?:$/.test(u.protocol)) return /^data:image\//.test(u.href) ? u.href : '';
      return (u.origin === location.origin ? u.pathname + u.search : u.href).replace('/small/', '/medium/');
    } catch (e) { return ''; }
  }
  // row — строка lookup(): card — карточка из выдачи. Поиск отвечает списком строк; постер берём как есть
  function parse(row) {
    const src = row.card, poster = src.matches('a.kp-poster');
    const data = { id: row.id, t: row.names[0], s: row.names[1] || '', y: row.year || 0 };
    if (poster) {
      const pic = src.querySelector('.kp-poster-img');
      data.s = text(src, '.kp-poster-sub');
      data.p = picture(pic && pic.querySelector('img'));
      data.o = pic ? trees(pic) : [];
      return data;
    }
    data.p = picture(src.querySelector('.kp-item-row-poster img'));
    data.o = [];
    const flags = src.querySelector('.kp-flags');
    if (flags) data.o.push(['span', 'kp-poster-top', {}, ['span', 'kp-flags', {}, ...trees(flags)]]);
    const pills = [...src.querySelectorAll('.kp-item-row-rating .kp-rating-pill')].flatMap((p) => {
      const box = p.ownerDocument.createElement('div');   // trees берёт детей: копия в пустой обёртке того же чужого документа
      box.append(p.cloneNode(true));
      return trees(box);
    });
    if (pills.length) data.o.push(['span', 'kp-rating', {}, ...pills]);
    return data;
  }

  // ---------- хранилище ----------
  const read = () => { const o = store().GM_getValue('cards'); return o && typeof o === 'object' ? o : {}; };
  const kind = (v) => (v === 0 ? 'no' : v === 1 ? 'doubt' : 'found');
  const alive = (x) => Array.isArray(x) && Date.now() - x[0] < TTL[kind(x[1])];
  // { state: 'yes', data } | { state: 'no' } | { state: 'doubt' } | null — не спрашивали
  function get(kp) {
    const x = read()[kp];
    if (!alive(x)) return null;
    const k = kind(x[1]);
    if (k !== 'found') return { state: k };
    return /^\d+$/.test(x[1].id) && Array.isArray(x[1].o) ? { state: 'yes', data: x[1] } : null;
  }
  function put(kp, value) {
    const list = Object.entries({ ...read(), [kp]: [Date.now(), value] }).filter((e) => alive(e[1]));
    list.sort((a, b) => b[1][0] - a[1][0]);
    store().GM_setValue('cards', Object.fromEntries(list.slice(0, LIMIT)));
  }
  // длительность из строки выдачи — туда же, где её держит durations.js: тогда тег на постере виден сразу
  function keepLength(row, kp) {
    const m = /(?:^|[^\d:])(\d{1,2}):([0-5]\d):([0-5]\d)(?![\d:])/.exec(text(row.card, '.kp-item-row-meta'));
    const lengths = R.gm('dur.');
    if (!m || row.serial || lengths.GM_getValue('v2:' + row.id)) return;
    lengths.GM_setValue('v2:' + row.id, { t: 'movie', d: m[1] * 3600 + m[2] * 60 + +m[3], kp, imdb: null });
  }
  // ответ lookup()
  function keep(kp, r) {
    if (r.state === 'yes' && r.row.card) { keepLength(r.row, kp); put(kp, parse(r.row)); }
    else if (r.state === 'no') put(kp, 0);
    else if (r.state === 'doubt') put(kp, 1);
  }

  // ---------- карточка ----------
  // подписи под постером, как у сайта: полный текст ещё и в подсказке, строка его обрезает
  function caption(meta, title, sub) {
    for (const [cls, s] of [['kp-poster-title', title], ['kp-poster-sub', sub]]) {
      const line = el('span', cls, s);
      if (s) line.title = s;
      meta.append(line);
    }
  }
  // отметка этой вкладки после since (catalog-seen.js): [1 | 0, когда] или null
  function markOf(id, since = 0) {
    try {
      const v = JSON.parse(sessionStorage.getItem('kpr-seen'))[id];
      return v && v[1] >= since ? v : null;
    } catch (e) { return null; }
  }
  // «просмотрено»: свежий ответ сайта (fresh: [да, когда спросили]), иначе только память отметок
  function watched(id, fresh) {
    const mark = markOf(id, fresh ? fresh[1] : 0);
    if (mark) return !!mark[0];
    if (fresh) return !!fresh[0];
    const own = rikiMyFilms.raw().f[id];
    return !!own && own[5] === 1;
  }
  function node(tree) {
    if (typeof tree === 'string') return D.createTextNode(tree);
    const [tag, cls, attrs, ...kids] = tree;
    const n = D.createElement(TAGS.has(tag) ? tag : 'span');
    for (const c of String(cls).split(' ')) if (CLASS.test(c)) n.classList.add(c);
    for (const [name, value] of Object.entries(attrs || {})) if (ATTR.test(name)) n.setAttribute(name, value);
    n.append(...kids.map(node));
    return n;
  }
  function build(data, fresh) {
    const a = el('a', 'kp-poster'), pic = el('span', 'kp-poster-img'), meta = el('span', 'kp-poster-meta');
    a.href = '/item/view/' + data.id;
    // сайт год на карточке не пишет; нужен years.js и «Моим фильмам», когда отметят кнопкой на постере
    if (data.y) a.dataset.year = data.y;
    if (data.p) {
      const img = el('img');
      img.alt = '';
      img.decoding = 'async';
      img.src = data.p;
      pic.append(img);
    }
    pic.append(...data.o.map(node));
    if (watched(data.id, fresh)) {
      a.classList.add('is-watched');
      const mark = el('span', 'kp-watched');
      mark.append(el('i', 'bi bi-check-lg'));
      pic.append(mark);
    }
    caption(meta, data.t, data.s);
    a.append(pic, meta);
    return a;
  }

  // ---------- что добавляет экран ----------
  // длительность в минутах: с сайта, пока она известна, иначе из базы — не два разных числа об одном фильме
  function minutes(f) {
    const hit = get(f.kp), known = readSite()[f.kp];
    const id = (hit && hit.state === 'yes' && hit.data.id) || (known && known[1] && known[2]);
    const x = id && R.gm('dur.').GM_getValue('v2:' + id);
    return x && x.t === 'movie' && x.d ? Math.round(x.d / 60) : f.min;
  }
  // как родной a.kp-poster; без постера — название на плашке
  function fallback(f) {
    const a = el('a', 'kp-poster kpr-sim-card'), pic = el('span', 'kp-poster-img'), meta = el('span', 'kp-poster-meta'), img = posterImg();
    const name = f.ru || f.orig;
    filmLink(a, f);
    img.loading = 'lazy';
    img.src = posterSrc(f.kp);
    pic.append(el('span', 'kpr-sim-noimg', name), img);
    caption(meta, name, f.orig && f.orig !== name ? f.orig : '');
    if (f.rate) {
      const row = el('span', 'kp-rating'), pill = el('span', 'kp-rating-pill');
      pill.append(el('span', 'kp-mark kp-mark-imdb', 'IMDb'), f.rate.toFixed(1));
      row.append(pill);
      pic.append(row);
    }
    a.append(pic, meta);
    return a;
  }
  // на сайте его нет: пометка, а щелчок открывает Кинопоиск (o.href — ссылка экрана, её не трогаем)
  function miss(a, f, o) {
    const pic = a.querySelector('.kp-poster-img');
    if (!pic.querySelector('.kpr-sim-miss')) pic.append(el('span', 'kpr-sim-miss', 'нет на Kinopub'));
    if (o.href) return;
    newTab(a).href = kpPage(f.kp);
    a.title = 'Открыть на Кинопоиске';
  }
  // плашка на постере. Длительность из базы: видна сразу, а когда свою допишет durations.js, эта уйдёт (card.css)
  function putFlag(a, cls, text) {
    let flags = a.querySelector('.kp-flags');
    if (!flags) {
      const top = el('span', 'kp-poster-top');
      flags = el('span', 'kp-flags');
      top.append(flags);
      a.querySelector('.kp-poster-img').append(top);
    }
    flags.append(el('span', 'kp-rating-pill ' + cls, text));
  }
  const seasons = (s) => (s.mini ? 'мини-сериал' : s.seasons ? s.seasons + ' ' + plural(s.seasons, 'сезон', 'сезона', 'сезонов') : 'сериал');
  // o: menu — меню «⋯» знает номер Кинопоиска; href — ссылка вместо фильма; ready(a) — на каждую собранную карточку
  function dress(a, f, o) {
    // у сериала вместо длительности — число сезонов
    if (f.show) putFlag(a, 'kpr-card-seasons', seasons(f.show));
    else { const min = minutes(f); if (min) putFlag(a, 'kpr-card-len', rikiClock(min)); }
    // показывает его years.js; нужен и «Моим фильмам», и меню
    a.dataset.year = f.year;
    // годы сериала «2011–2019» (years.js) и пометка: это не фильм (меню, «Мои фильмы», кнопка «Просмотрено»)
    if (f.show) {
      a.dataset.kprSerial = '1';
      if (f.show.end > f.year) a.dataset.span = f.year + '–' + f.show.end;
    }
    if (o.menu) a.dataset.kprKp = f.kp;
    if (o.href) a.setAttribute('href', o.href);
    if (o.ready) o.ready(a, f);
    return a;
  }
  // плашки под карточкой: [[подпись, тема | null]]. Плашка темы ведёт на её страницу и лежит рядом с карточкой:
  // ссылку в ссылку не кладут. link(подпись, адрес) — своя ссылка экрана
  function chips(list, link, kind) {
    const row = el('div', 'kpr-sim-chips');
    for (const [text, theme] of list) {
      let chip;
      const hash = () => baseHash(kind ? { theme, kind } : { theme });
      if (!theme || !R.val('filmbase')) chip = el('span', 'kpr-sim-chip', String(text));
      else if (link) chip = link(String(text), hash());
      else {
        chip = el('a', 'kpr-sim-chip', String(text));
        chip.href = hash();
        R.sheets.link(chip, chip.getAttribute('href'));
      }
      // длинная причина переносится, а не обрезается
      if (String(text).length > 28) chip.classList.add('kpr-sim-chip--wrap');
      row.append(chip);
    }
    return row;
  }

  // ---------- замена запасной на настоящую: очередь к сайту одна на страницу ----------
  const line = [], boxes = new WeakMap();   // line: коробки по порядку; boxes: коробка -> { f, o, d: колода }
  let running = false, shut = false;        // shut: сайт отказал, до следующей страницы не спрашиваем
  D.addEventListener('kp-softnav:load', () => { shut = false; });
  // картинка грузится до замены: постер не мигает
  const loaded = (node) => {
    const img = node.querySelector('img');
    if (!img) return null;
    return Promise.race([img.decode().catch(() => {}), new Promise((ok) => setTimeout(ok, 4000))]);
  };
  const stale = (box) => { const { d } = boxes.get(box); return d.ctl.signal.aborted || (!!d.see && !d.inView.has(box)); };
  const unline = (box) => { const at = line.indexOf(box); if (at >= 0) line.splice(at, 1); };
  async function swap(box) {
    const { f, o, d } = boxes.get(box);
    await calm();
    await idle();
    if (stale(box)) return;
    const at = Date.now();
    let r;
    try {
      r = await rikiMyFilms.find(f, d.ctl.signal);
    } catch (e) {
      if ([429, 403, 302].includes(e && e.status)) { shut = true; line.length = 0; }
      delete box.dataset.kprAsk;
      console.info('[Kinopub: карточки] поиск на сайте:', e && e.message);
      return;
    }
    if (d.ctl.signal.aborted) return;
    if (r.state === 'later') {   // пошло видео: вернёмся к этой же карточке
      await new Promise((ok) => setTimeout(ok, 500));
      if (!stale(box) && !line.includes(box)) line.unshift(box);
      return;
    }
    delete box.dataset.kprAsk;
    if (r.state === 'no') { miss(box.querySelector('a.kp-poster'), f, o); return; }
    const hit = r.state === 'yes' && get(f.kp);
    if (!hit || hit.state !== 'yes' || (o.taken && o.taken(hit.data.id, box))) return;
    const node = dress(build(hit.data, r.row && [r.row.seen, at]), f, o);
    await loaded(node);
    if (d.ctl.signal.aborted || !box.isConnected) return;
    const old = box.querySelector('a.kp-poster'), focused = old.contains(D.activeElement);
    old.replaceWith(node);
    if (focused) node.focus({ preventScroll: true });
  }
  async function run() {
    if (running) return;
    running = true;
    try {
      while (line.length && !shut) {
        const box = line.shift();
        // без kprAsk ответ уже есть: коробка ушла с экрана и вернулась, пока о ней спрашивали
        if (box.dataset.kprAsk && box.isConnected && !box.hasAttribute('data-riki-hide')) await swap(box);
      }
    } finally { running = false; }
  }
  // колода — карточки одного экрана или ряда. options — как у dress, и ещё: visible — спрашивать только о видимых
  // (иначе обо всех добавленных по go()); taken(id, box) — такая уже стоит (box — null, пока не добавлена)
  function deck(options = {}) {
    const d = { ctl: new AbortController(), inView: new Set(), waiting: [], see: null };
    const push = (box) => { if (box.dataset.kprAsk && !shut && !line.includes(box)) line.push(box); };
    if (options.visible) {
      d.see = new IntersectionObserver((list) => {
        for (const x of list) {
          if (x.isIntersecting) { d.inView.add(x.target); push(x.target); } else { d.inView.delete(x.target); unline(x.target); }
        }
        run();
      }, { rootMargin: '100px 0px' });
    }
    // коробка с карточкой или null — такая уже стоит. own — что у этой одной карточки своё
    function add(f, own) {
      const o = { ...options, ...own };
      const box = el('div', 'kpr-sim-item'), hit = get(f.kp), known = readSite()[f.kp];
      let a;
      if (hit && hit.state === 'yes') {
        if (o.taken && o.taken(hit.data.id, null)) return null;
        a = dress(build(hit.data), f, o);
        const img = a.querySelector('img');
        if (img) img.loading = 'lazy';
      } else {
        a = dress(fallback(f), f, o);
        if ((hit && hit.state === 'no') || (known && !known[1])) miss(a, f, o);
        else if (!hit) {
          box.dataset.kprAsk = '1';
          boxes.set(box, { f, o, d });
          if (d.see) d.see.observe(box); else d.waiting.push(box);
        }
      }
      box.append(a);
      return box;
    }
    // пора спрашивать обо всём добавленном (колода без visible)
    function go() {
      for (const box of d.waiting.splice(0)) push(box);
      run();
    }
    function stop() {
      d.ctl.abort();
      if (d.see) d.see.disconnect();
      for (let i = line.length - 1; i >= 0; i--) if (boxes.get(line[i]).d === d) line.splice(i, 1);
    }
    return { add, go, stop };
  }
  return { get, keep, siteId, deck, chips, minutes };
})();
