//! «Моя карта»: расчёт графа по базе фильмов. Функция ни на что снаружи не ссылается: её текст целиком уходит в Worker
//! рядом с rikiFilmCore (films.js), а внутренности базы получает из core.internals().
//! q: { entries: [[id, название, подзаголовок, год, номер КП, сайт]] новые первыми,
//!      mode: 'all'|'dir'|'act'|'theme', far: 0..100, maxSeen, maxGrey, skip: [названия из кладбища] }
function rikiMyGraph(it, q) {
  const { row, by, more, d, wTag, telling, pw, scoreOf, year: thisYear } = it;
  const MAIN = 4, THEME_MAX = 1000;
  const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');

  // ---------- указатели, один раз ----------
  const ix = row.myIndex || (row.myIndex = (() => {
    const names = new Map(), reasons = new Map(), tagCount = more.tags.map(() => 0);
    const push = (m, k, v) => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };
    for (const r of row.values()) {
      for (const t of new Set([norm(r[6]), norm(r[7])])) if (t) push(names, t, r);
      const x = by.get(r[0]);
      if (x) for (const i of x[0]) tagCount[i]++;
    }
    // из дополнений приходят и ярлыки формы и обстановки: в скопление и причину они не годятся
    const SHAPE = ['эпик', 'говорящие животные', 'эксцентрическая комедия', 'в кинотеатре и на съёмках', 'в школе', 'пустыня', 'поезда', 'корабли и море', 'острова', 'необитаемый остров',
      'инвалидность', 'болезнь', 'приятельское кино', 'братья и сёстры', 'смерть и горе', 'отель', 'усыновление и сироты', 'принцессы и принцы', 'медведи, волки и хищники', 'собаки', 'кошки', 'лошади', 'животные', 'праздники', 'рождество', 'свадьба',
      'предрассудки и гомофобия', 'любовный треугольник', 'соперничество', 'предательство', 'музыканты', 'знаменитости и слава', 'деньги и долги', 'бедность', 'богачи'];
    const theme = more.tags.map((t, i) => !!telling[i] && !SHAPE.includes(t) && tagCount[i] <= THEME_MAX && wTag[i] >= 3);
    const keys = (kp) => {
      const x = by.get(kp);
      if (!x) return [];
      const out = [];
      for (const p of x[1]) out.push('d' + p);
      for (let j = 0; j < x[2].length && j < MAIN; j++) out.push('a' + x[2][j]);
      for (const s of x[3]) out.push('s' + s);
      // тема — причина, только если связь фильма с ней не слабая (сила 2–3 в дополнениях)
      for (const t of x[0]) if (theme[t] && pw(kp, t) > 1) out.push('t' + t);
      return out;
    };
    for (const r of row.values()) if (r[1] <= thisYear) for (const k of keys(r[0])) push(reasons, k, r);
    return { names, reasons, keys, series: new Map() };
  })());

  // таблица для отсечки: её правила проверяет основной поток
  if (q.table) return [...row.values()].map((r) => ({ kp: r[0], year: r[1], min: r[2], countries: r[4].map((i) => d.countries[i]), rate: scoreOf(r)[0], votes: scoreOf(r)[1] }));

  // серия по-русски и коротко: «серия фильмов о Человеке-пауке» называется по общему началу названий её фильмов
  const seriesName = (i) => {
    const known = ix.series.get(i);
    if (known) return known;
    let name = more.series[i];
    const about = /^(?:(?:серия|цикл|трилогия|дилогия|тетралогия)(?: [а-яё-]*фильмов)?|(?:мульт)?фильмы) (?:о|об|про|по вселенной) /i;
    if (about.test(name)) {
      const heads = new Map(), films = ix.reasons.get('s' + i) || [];
      for (const r of films) {
        const head = String(r[6] || '').split(/\s*[:.(]|\s+\d|\s+[—–]\s/)[0].trim();
        if (head.length > 3) heads.set(head, (heads.get(head) || 0) + 1);
      }
      const best = [...heads].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0];
      if (best && best[1] >= 2 && best[1] >= films.length * .3) name = best[0];
    } else name = name.replace(/^(серия фильмов|цикл фильмов|фильмы)\s+/i, '').replace(/^«(.*)»$/, '$1');
    name = name.replace(/^Кинематографическая вселенная /i, 'Вселенная ');
    if (/ о Средиземье$/.test(name)) name = 'Средиземье';
    name = name.charAt(0).toUpperCase() + name.slice(1);
    ix.series.set(i, name);
    return name;
  };

  const yo = (s) => s.replace(/([Чч])ерн(ая|ый|ое|ые|ой|ую|ого)(?![а-яё])/g, '$1ёрн$2');

  if (q.path) {
    const [from, to] = q.path, deny = new Set(q.deny || []);
    if (!row.has(from) || !row.has(to)) return null;
    const why = (k) => (k[0] === 'd' ? 'режиссёр ' + more.people[+k.slice(1)] : k[0] === 'a' ? 'играет ' + more.people[+k.slice(1)]
      : k[0] === 's' ? 'серия «' + seriesName(+k.slice(1)) + '»' : 'тема «' + yo(more.tags[+k.slice(1)]) + '»');
    for (const kinds of ['das', 'dast']) {
      const came = new Map([[from, null]]), done = new Set();
      let front = [from];
      for (let depth = 0; depth < 6 && front.length && !came.has(to); depth++) {
        const next = [];
        for (const kp of front) {
          for (const k of ix.keys(kp)) {
            if (!kinds.includes(k[0]) || done.has(k)) continue;
            done.add(k);
            for (const r of ix.reasons.get(k) || []) if (!came.has(r[0]) && (r[0] === to || !deny.has(r[0]))) { came.set(r[0], [kp, k]); next.push(r[0]); }
          }
        }
        // дальше идём сначала через известные фильмы
        front = next.sort((a, b) => row.get(b)[5] - row.get(a)[5] || a - b);
      }
      if (!came.has(to)) continue;
      const chain = [];
      for (let kp = to; kp; kp = came.get(kp) && came.get(kp)[0]) {
        const r = row.get(kp), link = came.get(kp);
        chain.unshift({ kp, ru: r[6], orig: r[7], year: r[1], label: link ? why(link[1]) : '' });
      }
      return chain;
    }
    return null;
  }

  // ---------- сопоставление с базой ----------
  // Тёзок по русскому названию много («Круг» — четыре фильма), поэтому неуверенное совпадение идёт в «не найдено».
  // Главное правило: название и точный год. Год ±1 — только с совпавшим оригиналом. Без года — только с обоими названиями
  const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9 };
  const plain = (s) => String(s).normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/&/g, ' and ')
    .trim().replace(/^(?:(?:the|an?|le|la|les|un|une|der|die|das|el|los|las|il|lo) |l['’])/, '')
    .split(/[^\p{L}\p{N}]+/u).map((w) => ROMAN[w] || w).join('');
  const head = (s) => s.split(/:|\s[-–—]\s/)[0];
  // подзаголовок после двоеточия или тире может быть только у одной стороны
  const sameTitle = (a, b) => plain(a) === plain(b) || (head(a) !== a && plain(head(a)) === plain(b)) || (head(b) !== b && plain(head(b)) === plain(a));
  const cut = (s) => {
    let year = 0;
    const list = String(s || '').split(/\s+\/\s+/).map((p) => p.replace(/\s*\(((?:19|20)\d\d)\)\s*$/, (m0, v) => { year = year || +v; return ''; }).trim())
      .filter((p) => p && !/^(?:19|20)\d\d$/.test(p));
    return { list, year };
  };
  const away = new Set(q.absent || []);
  function match(e) {
    const [, , , , kp, site] = e, found = kp && row.has(kp) ? kp : guess(e);
    // отмечен на сайте, а такого фильма на сайте не нашлось: значит, это не он
    return site === 1 && away.has(found) ? 0 : found;
  }
  function guess(e) {
    const [, title, sub, year] = e;
    const main = cut(title), extra = cut(sub), y = year || main.year || extra.year, all = [...main.list, ...extra.list];
    const look = (list) => { const set = new Set(); for (const n of list) for (const r of ix.names.get(norm(n)) || []) set.add(r); return [...set]; };
    let c = look(main.list);
    if (!c.length) c = look(extra.list);
    const orig = (r) => cut(r[7]).list.some((t) => all.some((m) => sameTitle(m, t)));
    const only = (list) => (list.length === 1 ? list[0][0] : 0);
    if (!y) return only(c.filter((r) => r[6] && main.list.some((t) => norm(t) === norm(r[6])) && orig(r)));
    const exact = c.filter((r) => r[1] === y), agree = exact.filter(orig);
    if (agree.length) return only(agree);
    const near = c.filter((r) => Math.abs(r[1] - y) === 1 && orig(r));
    if (near.length) return only(near);
    // год точный и фильм с таким названием в этот год один: разный оригинал тут почти всегда другое написание, а не другой фильм
    return only(exact);
  }
  // как фильм называется на сайте, если не так, как покажет карта
  const siteName = (e, kp) => {
    if (String(e[0])[0] === 'k') return null;
    const r = row.get(kp), main = cut(e[1]), y = e[3] || main.year, t = main.list[0];
    return (t && norm(t) !== norm(r[6] || r[7])) || (y && y !== r[1]) ? [t || r[6] || r[7], y] : null;
  };
  const seenSrc = new Map(), seeds = [];   // номер КП -> { keys: записи хранилища, site }
  let miss = 0;
  const lost = [];   // записи, которых в базе не нашлось
  for (const e of q.entries) {
    const kp = match(e);
    if (!kp) { miss++; lost.push(e[0]); continue; }
    let old = seenSrc.get(kp);
    if (!old) { seenSrc.set(kp, (old = { keys: [], site: e[5] })); seeds.push(kp); } else if (e[5] === 1) old.site = 1;
    old.keys.push(e[0]);
    old.as = old.as || siteName(e, kp);
  }

  if (q.seen) return seeds;   // только номера просмотренных: «Карта кино» обводит их
  // то же с записями хранилища: для «Полок», «Таблицы» и остальных (mymap-views-calc.js)
  if (q.matched) return { list: seeds.map((kp) => { const s = seenSrc.get(kp); return [kp, s.keys, s.site, s.as || null]; }), lost };

  // ---------- «Что вы смотрели?»: порция известных фильмов, дальше — по уже отмеченным ----------
  if (q.quick) {
    const famous = row.myFamous || (row.myFamous = [...row.values()].filter((r) => r[1] <= thisYear).sort((x, y) => y[5] - x[5] || x[0] - y[0]).slice(0, 2000));
    const deny = new Set(q.deny || []), offered = new Set(q.quick.offered || []);
    const taste = new Map(), genres = new Map(), series = new Set(), dirs = new Map();
    for (const kp of [...seeds, ...offered]) { const x = by.get(kp); if (x) for (const s of x[3]) series.add(s); }
    for (const kp of seeds) {
      for (const k of ix.keys(kp)) taste.set(k, (taste.get(k) || 0) + 1);
      for (const g of row.get(kp)[3]) genres.set(g, (genres.get(g) || 0) + 1 / seeds.length);
    }
    const doc = d.genres.indexOf('документальный'), local = [d.countries.indexOf('СССР'), d.countries.indexOf('Россия')];
    const list = [];
    famous.forEach((r, i) => {
      if (seenSrc.has(r[0]) || offered.has(r[0]) || deny.has(r[0]) || r[1] < 1950 || r[3].includes(doc)) return;
      let near = 0;
      if (seeds.length) {
        for (const k of ix.keys(r[0])) near += (k[0] === 'd' ? 2 : k[0] === 't' ? .6 : .9) * Math.sqrt(Math.min(taste.get(k) || 0, 6));
        for (const g of r[3]) near += 1.5 * (genres.get(g) || 0);
      }
      list.push({ r, v: (1 - i / 2400) * 3 + Math.min(near, 6) });
    });
    list.sort((x, y) => y.v - x.v);
    const n = q.quick.n || 30, out = [], count = new Map();
    const over = (k, max) => (count.get(k) || 0) >= max, bump = (k) => count.set(k, (count.get(k) || 0) + 1);
    const young = ['мультфильм', 'семейный', 'детский', 'аниме'].map((g) => d.genres.indexOf(g)).filter((i) => i >= 0);
    const kid = (r) => r[3].some((i) => young.includes(i)), kids = Math.floor(n / 12);
    const home = (r) => r[4].some((c) => local.includes(c));
    const pick = (ok, max) => {
      for (const c of list) {
        if (out.length >= max) break;
        const r = c.r, x = by.get(r[0]);
        if (c.used || !ok(r) || over('y' + Math.floor(r[1] / 10), Math.ceil(n / 4)) || over('g' + r[3][0], Math.ceil(n / 4))) continue;
        if (x && (x[3].some((s) => series.has(s)) || x[1].some((p) => dirs.has(p)))) continue;
        if (kid(r)) { if (over('kid', kids)) continue; bump('kid'); }
        c.used = true;
        if (x) { for (const s of x[3]) series.add(s); for (const p of x[1]) dirs.set(p, 1); }
        bump('y' + Math.floor(r[1] / 10)); bump('g' + r[3][0]);
        out.push({ kp: r[0], year: r[1], ru: r[6], orig: r[7] });
      }
    };
    pick(home, Math.round(n / 6));
    pick((r) => !home(r), n);
    // не по рядам «свои, потом чужие»: перемешать устойчиво
    return out.sort((a, b) => (Math.imul(a.kp, 2654435761) >>> 0) - (Math.imul(b.kp, 2654435761) >>> 0));
  }

  // ---------- причины ----------
  const TYPE = { d: 0, a: 1, s: 2, t: 3 };
  const allow = { all: 'dast', dir: 'd', act: 'a', theme: 't' }[q.mode] || 'dast';
  const far = Math.min(1, Math.max(0, (q.far === undefined ? 30 : q.far) / 100));
  const nameOf = (k) => (k[0] === 's' ? seriesName(+k.slice(1)) : k[0] === 't' ? yo(more.tags[+k.slice(1)]) : more.people[+k.slice(1)]);
  const weight = (k) => (k[0] === 'd' ? 7 * (1 - .5 * far) : k[0] === 's' ? 9 * (1 - .4 * far) : k[0] === 'a' ? 3 : .6 * wTag[+k.slice(1)] * (1 + .6 * far));
  const keysOf = (kp) => ix.keys(kp).filter((k) => allow.includes(k[0]));
  const shown = seeds.slice(0, q.maxSeen), shownAt = new Map(shown.map((kp, i) => [kp, i]));
  const mine = new Map();   // причина -> мои фильмы
  for (const kp of seeds) for (const k of keysOf(kp)) { const a = mine.get(k); if (a) a.push(kp); else mine.set(k, [kp]); }

  // ---------- серые: что связано с моими ----------
  const skip = new Set((q.skip || []).map(norm).filter(Boolean));
  // отсечка (посчитана снаружи) и выбранные темы: только для серых
  const deny = new Set(q.deny || []), hold = new Set(q.hold || []), keep = new Set(q.keep || []);
  const themes = new Set((q.themes || []).map((t) => more.tags.indexOf(t)));
  const fits = (kp) => !deny.has(kp) && (!themes.size || (by.get(kp) ? by.get(kp)[0] : []).some((t) => themes.has(t)));
  const found = new Map();
  for (const [k, own] of mine) {
    for (const r of ix.reasons.get(k) || []) {
      if (seenSrc.has(r[0]) || !(hold.has(r[0]) || fits(r[0]))) continue;
      let c = found.get(r[0]);
      if (!c) found.set(r[0], (c = { r, keys: [], score: 0, deg: 0 }));
      c.keys.push(k);
    }
  }
  const cartoon = d.genres.indexOf('мультфильм'), docu = d.genres.indexOf('документальный');
  let myCartoon = 0, myDocu = 0;
  for (const kp of seeds) { const g = row.get(kp)[3]; if (g.includes(cartoon)) myCartoon++; if (g.includes(docu)) myDocu++; }
  const breadth = .55 - .8 * far;
  let list = [];
  for (const c of found.values()) {
    if (skip.size && (skip.has(norm(c.r[6])) || skip.has(norm(c.r[7])))) continue;
    const parts = c.keys.map((k) => [k, weight(k) * Math.sqrt(Math.min(mine.get(k).length, 9))]).sort((x, y) => y[1] - x[1]);
    const used = { d: 0, a: 0, s: 0, t: 0 }, link = new Set();
    let sum = 0;
    for (const [k, w] of parts) {
      if (used[k[0]]++ >= (k[0] === 't' || k[0] === 'a' ? 2 : 1)) continue;   // десяток тегов одного рода — не десять причин
      sum += k[0] === 't' && pw(c.r[0], +k.slice(1)) > 2 ? w * 1.2 : w;   // тема — главное в этом фильме
      for (const s of mine.get(k)) if (link.size < 40) link.add(s);
    }
    c.deg = link.size;
    c.keys = parts.map((p) => p[0]);
    const odd = (c.r[3].includes(cartoon) && myCartoon < seeds.length * .08) || (c.r[3].includes(docu) && myDocu < seeds.length * .08) ? .35 : 1;
    c.score = sum * Math.max(.3, 1 + breadth * Math.log2(Math.max(1, c.deg))) * (.35 + Math.log(1 + c.r[5]) * (.2 + .06 * far)) * odd;
    list.push(c);
  }
  list.sort((x, y) => y.score - x.score || y.r[5] - x.r[5] || x.r[0] - y.r[0]);
  // разнообразие: следующий из-за той же причины стоит дешевле
  const grey = [], said = new Map();
  const take = (c, v) => { c.final = v; said.set(c.keys[0], (said.get(c.keys[0]) || 0) + 1); grey.push(c); };
  // только что отмеченный тянет своих соседей; снятый остаётся на месте; прежние серые по возможности остаются
  const at_ = new Map(list.map((c, i) => [c.r[0], i]));
  for (const kp of hold) if (found.has(kp)) take(found.get(kp), found.get(kp).score);
  if (q.focus && mine.size) {
    const own = new Set(keysOf(q.focus));
    let n = 0;
    for (const c of list) if (!keep.has(c.r[0]) && !hold.has(c.r[0]) && c.keys.some((k) => own.has(k))) { take(c, c.score); if (++n === 6) break; }
  }
  const room = q.maxGrey + (q.focus ? 6 : 0), taken_ = new Set(grey.map((c) => c.r[0]));
  for (const kp of q.keep || []) if (grey.length < room && !taken_.has(kp) && at_.has(kp)) { const c = list[at_.get(kp)]; take(c, c.score); taken_.add(kp); }
  const pool = list.filter((c) => !taken_.has(c.r[0])).slice(0, Math.max(600, q.maxGrey * 3));
  while (grey.length < q.maxGrey && pool.length) {
    let at = 0, top = -1;
    for (let i = 0; i < pool.length; i++) {
      if (pool[i].score <= top) break;   // дальше только меньше
      const s = pool[i].score / (1 + .22 * (said.get(pool[i].keys[0]) || 0));
      if (s > top) { top = s; at = i; }
    }
    take(pool.splice(at, 1)[0], top);
  }

  const on = new Set(grey.map((c) => c.r[0]));
  for (const kp of q.show || []) {
    if (seenSrc.has(kp) || on.has(kp) || !row.has(kp)) continue;
    const c = found.get(kp) || { r: row.get(kp), keys: [], score: 0, deg: 0 };
    c.final = c.final || c.score;
    grey.push(c);
  }

  // ---------- узлы ----------
  const info = (kp, src) => {
    const r = row.get(kp);
    return { kp, ru: r[6], orig: r[7], year: r[1], genres: r[3].slice(0, 2).map((i) => d.genres[i]), src, deg: 0, score: 0, rank: -1, group: -1, why: [] };
  };
  const nodes = shown.map((kp) => Object.assign(info(kp, 1), { site: seenSrc.get(kp).site, keys: seenSrc.get(kp).keys, as: seenSrc.get(kp).as }));
  const films = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'фильм' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 > 20) ? 'фильма' : 'фильмов');
  const label = (k) => (k[0] === 'd' ? 'режиссёр ' + nameOf(k) : k[0] === 'a' ? 'играет ' + nameOf(k) : k[0] === 's' ? 'серия «' + nameOf(k) + '»' : 'тема «' + nameOf(k) + '»');
  const titles = (kps) => kps.slice(0, 3).map((kp) => row.get(kp)[6] || row.get(kp)[7]).join(', ') + (kps.length > 3 ? '…' : '');
  const why = (keys, self) => {
    const out = [];
    for (const k of keys) {
      const own = mine.get(k).filter((x) => x !== self);
      if (own.length) out.push([label(k), `у вас ${own.length} ${films(own.length)}: ${titles(own)}`]);
      if (out.length === 3) break;
    }
    return out;
  };
  nodes.forEach((n) => {
    const keys = keysOf(n.kp).filter((k) => mine.get(k).length > 1).sort((x, y) => weight(y) * mine.get(y).length - weight(x) * mine.get(x).length);
    n.why = why(keys, n.kp);
    const link = new Set();
    for (const k of keys) for (const s of mine.get(k)) if (s !== n.kp) link.add(s);
    n.deg = link.size;
  });

  // ---------- связи ----------
  const pairs = new Map();   // 'a b' -> { a, b, w, keys }
  const tie = (a, b, k) => {
    if (a === b) return;
    const id = a < b ? a + ' ' + b : b + ' ' + a;
    let p = pairs.get(id);
    if (!p) pairs.set(id, (p = { a: Math.min(a, b), b: Math.max(a, b), w: 0, keys: [] }));
    if (!p.keys.includes(k)) { p.keys.push(k); p.w += weight(k); }
  };
  const yearAt = (i) => nodes[i].year;
  for (const [k, own] of mine) {
    const at = own.map((kp) => shownAt.get(kp)).filter((x) => x !== undefined);
    if (at.length < 2) continue;
    // большая группа — не клика: каждый со своими соседями по годам
    at.sort((x, y) => yearAt(x) - yearAt(y) || x - y);
    if (at.length <= 5) { for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) tie(at[i], at[j], k); }
    else for (let i = 0; i < at.length; i++) { tie(at[i], at[(i + 1) % at.length], k); if (i + 2 < at.length) tie(at[i], at[i + 2], k); }
  }
  const edges = [], used = new Array(nodes.length).fill(0);
  const sorted = [...pairs.values()].sort((x, y) => y.w - x.w || x.a - y.a || x.b - y.b);
  const addEdge = (p) => {
    p.keys.sort((x, y) => weight(y) - weight(x));
    edges.push([p.a, p.b, TYPE[p.keys[0][0]], p.keys.slice(0, 2).map(label).join(' · '), Math.round(p.w * 10) / 10]);
    used[p.a]++; used[p.b]++;
  };
  for (const p of sorted) if (used[p.a] < 3 && used[p.b] < 3) addEdge(p);
  // у каждого, у кого есть хоть одна связь, она остаётся
  for (const p of sorted) if (!used[p.a] || !used[p.b]) addEdge(p);

  // серые: не больше трёх связей, по одной на каждый мой фильм, сначала по разным причинам
  const rankSorted = [...grey].sort((x, y) => y.final - x.final);
  grey.forEach((c) => {
    const n = info(c.r[0], 0), at = nodes.length;
    n.score = c.final; n.deg = c.deg; n.rank = rankSorted.indexOf(c);
    n.why = why(c.keys, c.r[0]);
    nodes.push(n);
    const picked = new Map(), want = Math.min(3, 1 + Math.floor(Math.log2(Math.max(1, c.deg))));
    for (let round = 0; round < 3 && picked.size < want; round++) {
      for (const k of c.keys) {
        if (picked.size >= want) break;
        // из моих с этой причиной берём наименее занятого: связи расходятся, а не в одну точку
        let best = -1;
        for (const kp of mine.get(k)) { const i = shownAt.get(kp); if (i !== undefined && !picked.has(i) && (best < 0 || used[i] < used[best])) best = i; }
        if (best >= 0) picked.set(best, k);
      }
    }
    for (const [i, k] of picked) { used[i]++; edges.push([i, at, TYPE[k[0]], label(k), Math.round(weight(k) * 10) / 10]); }
  });

  // ---------- скопления и подписи ----------
  const female = (full) => { const f = full.split(' ')[0]; return /[ая]$/.test(f) && !/^(Никита|Илья|Лука|Саша|Женя|Миша|Паша|Коста|Джошуа|Эзра|Акира|Гильермо|Андреа|Микеланджело)$/.test(f); };
  const surname = (full) => { const p = full.split(' '); return p.length > 2 && /^(фон|ван|де|дель|ди|да|ле|ла)$/i.test(p[p.length - 2]) ? p.slice(-2).join(' ') : p[p.length - 1]; };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  // однофамильцы среди заметных режиссёров: тогда имя пишем целиком
  const twins = ix.twins || (ix.twins = (() => {
    const all = new Map();
    for (const [k, films] of ix.reasons) {
      if (k[0] !== 'd' || films.length < 3) continue;
      const s = surname(more.people[+k.slice(1)]);
      all.set(s, (all.get(s) || 0) + 1);
    }
    return new Set([...all].filter((x) => x[1] > 1).map((x) => x[0]));
  })());
  // имя зрителю знакомо: много заметных игровых фильмов (постановщиков мультфильмов по имени не знают) или классик из списка
  const CLASSIC = /(Миядзаки|Гайдай|Рязанов|Данелия|Балабанов|Тарковский|Хичкок|Кубрик|Нолан|Тарантино|Финчер|Бёртон|Бертон|Кэмерон|Вильнёв)$/;
  const known = (k) => {
    if (CLASSIC.test(more.people[+k.slice(1)])) return true;
    const cartoon = d.genres.indexOf('мультфильм');
    return (ix.reasons.get(k) || []).filter((r) => r[5] >= 33 && !r[3].includes(cartoon)).length >= 9;
  };
  const title = (k) => {
    const n = nameOf(k);
    if (k[0] === 'd') return (female(n) ? 'Ваша ' : 'Ваш ') + (twins.has(surname(n)) ? n : surname(n));
    if (k[0] === 's' || k[0] === 'a') return n;
    return cap(n);
  };
  const groups = [], taken = new Set(), named = new Set();
  // чем больше набор, тем крупнее должно быть скопление, чтобы получить своё название
  const least = shown.length > 150 ? 5 : shown.length > 60 ? 3 : 2;
  const put = (label, type, list) => {
    let text = label;
    for (let i = 2; named.has(text); i++) text = label + ' · ' + i;
    named.add(text);
    for (const i of list) { taken.add(i); nodes[i].group = groups.length; }
    groups.push({ label: text, n: list.length, type });
  };
  const cands = [...mine].map(([k, own]) => {
    const at = own.map((kp) => shownAt.get(kp)).filter((x) => x !== undefined);
    return { k, at, v: at.length * ({ d: 1.6, s: 2, a: .7, t: 1 })[k[0]] };
  }).filter((c) => c.at.length >= Math.max(least, c.k[0] === 'a' ? 3 : 2) && (c.k[0] !== 'd' || known(c.k))).sort((x, y) => y.v - x.v || (x.k < y.k ? -1 : 1));
  for (const c of cands) {
    const free = c.at.filter((i) => !taken.has(i));
    if (free.length < least || free.length < c.at.length * .5) continue;
    // слишком большая тема — это уже не скопление
    put(title(c.k), TYPE[c.k[0]], free.slice(0, 40));
  }
  // остальные не общей кучей: жанр и десятилетие, потом жанр, потом десятилетие
  const PLURAL = { драма: 'Драмы', комедия: 'Комедии', боевик: 'Боевики', триллер: 'Триллеры', ужасы: 'Ужасы', фантастика: 'Фантастика', фэнтези: 'Фэнтези',
    мультфильм: 'Мультфильмы', мелодрама: 'Мелодрамы', детектив: 'Детективы', приключения: 'Приключения', криминал: 'Криминал', военный: 'Военные', вестерн: 'Вестерны',
    исторический: 'Историческое', 'музыка и мюзикл': 'Мюзиклы', биография: 'Биографии', спорт: 'Про спорт', семейный: 'Семейные', документальный: 'Документальные',
    аниме: 'Аниме', нуар: 'Нуар', катастрофа: 'Катастрофы', эротика: 'Эротика' };
  const drama = d.genres.indexOf('драма');
  const genreOf = (i) => { const g = row.get(shown[i])[3], x = g.find((v) => v !== drama); const at = x === undefined ? g[0] : x; return at === undefined ? '' : PLURAL[d.genres[at]] || cap(d.genres[at]); };
  const era = (i) => { const y = nodes[i].year; return y < 1970 ? 'до 1970-го' : Math.floor(y / 10) * 10 + '-х'; };
  // распустить лишние скопления: одиночные всегда, дальше самые мелкие, пока не останется max.
  // Фильм уходит туда, где у него больше связей; без связей — к своему жанру, иначе в «Разное» (или в самое большое)
  const merge = (max) => {
    const of = groups.map(() => []);
    for (let i = 0; i < shown.length; i++) if (nodes[i].src && nodes[i].group >= 0) of[nodes[i].group].push(i);
    const alive = () => of.map((l, g) => g).filter((g) => of[g].length);
    const move = (i, from) => {
      const ties = new Map();
      for (const [a, b, , , w] of edges) {
        const j = a === i ? b : b === i ? a : -1;
        if (j < 0 || !nodes[j].src) continue;
        const g = nodes[j].group;
        if (g >= 0 && g !== from && of[g].length) ties.set(g, (ties.get(g) || 0) + w);
      }
      let to = [...ties].sort((x, y) => y[1] - x[1] || x[0] - y[0]).map((x) => x[0])[0];
      const rest = alive().filter((g) => g !== from);
      if (to === undefined) to = rest.find((g) => groups[g].type === 4 && genreOf(i) && groups[g].label.startsWith(genreOf(i)));
      if (to === undefined) to = rest.find((g) => groups[g].label === 'Разное');
      if (to === undefined) to = rest.sort((x, y) => of[y].length - of[x].length)[0];
      if (to === undefined) return false;
      of[to].push(i);
      nodes[i].group = to;
      return true;
    };
    for (;;) {
      const list = alive();
      const small = list.filter((g) => groups[g].label !== 'Разное').sort((x, y) => of[x].length - of[y].length || (groups[y].type === 4) - (groups[x].type === 4) || x - y)[0];
      const lone = list.find((g) => of[g].length === 1);
      const g = lone !== undefined ? lone : list.length > max ? small : undefined;
      if (g === undefined || list.length < 2) break;
      const films = of[g].filter((i) => move(i, g));
      if (films.length < of[g].length) break;
      of[g] = [];
    }
    // пустые убираются, номера скоплений идут подряд
    const map = new Map(alive().map((g, at) => [g, at]));
    const kept = [...map.keys()].map((g) => Object.assign(groups[g], { n: of[g].length }));
    for (const n of nodes) n.group = map.has(n.group) ? map.get(n.group) : -1;
    groups.splice(0, groups.length, ...kept);
  };
  const bucket = (key, min) => {
    const by_ = new Map();
    for (let i = 0; i < shown.length; i++) {
      if (taken.has(i)) continue;
      const k = key(i);
      if (k) { const a = by_.get(k); if (a) a.push(i); else by_.set(k, [i]); }
    }
    for (const [label, list] of [...by_].sort((x, y) => y[1].length - x[1].length)) {
      if (list.length < min) continue;
      for (let at = 0; at < list.length; at += 40) put(label, 4, list.slice(at, at + 40));
    }
  };
  const big = shown.length > 150 ? 10 : shown.length > 60 ? 6 : 3;
  bucket((i) => genreOf(i) && genreOf(i) + ' ' + era(i), big);
  bucket(genreOf, big > 6 ? 5 : 3);
  bucket(() => 'Разное', 1);
  merge(shown.length > 60 ? 22 : 30);
  for (const [a, b] of edges) if (!nodes[b].src && nodes[b].group < 0 && nodes[a].group >= 0) nodes[b].group = nodes[a].group;

  // ---------- что из этого следует ----------
  // сводка не зависит от выбранного режима связей
  const full = new Map();
  for (const kp of seeds) for (const k of ix.keys(kp)) { const a = full.get(k); if (a) a.push(kp); else full.set(k, [kp]); }
  const sumTop = (letter) => [...full].filter(([k, v]) => k[0] === letter && v.length >= 2)
    .sort((x, y) => y[1].length - x[1].length || (x[0] < y[0] ? -1 : 1)).slice(0, 6)
    .map(([k, v]) => [nameOf(k), v.length, v.map((kp) => shownAt.get(kp)).filter((i) => i !== undefined)]);
  const holes = [];
  if (seeds.length >= 10) {
    const famous = row.myFamous || (row.myFamous = [...row.values()].filter((r) => r[1] <= thisYear).sort((x, y) => y[5] - x[5]).slice(0, 2000));
    const mineRows = seeds.map((kp) => row.get(kp));
    const share = (list, has) => list.reduce((s, r) => s + (has(r) ? 1 : 0), 0) / list.length;
    const test = (text, filter, value, has) => {
      const all = share(famous, has), own = share(mineRows, has);
      if (all >= .06 && own < all / 3.5) holes.push({ text, filter, value, n: mineRows.filter(has).length, gap: all - own });
    };
    d.genres.forEach((g, i) => test(g, 'genre', g, (r) => r[3].includes(i)));
    d.countries.forEach((c, i) => test('кино: ' + c, 'country', c, (r) => r[4].includes(i)));
    for (const from of [1950, 1960, 1970, 1980, 1990, 2000, 2010]) test(`фильмы ${from}-х`, 'years', from + '-' + (from + 9), (r) => r[1] >= from && r[1] < from + 10);
    holes.sort((x, y) => y.gap - x.gap);
  }

  return {
    made: d.made, matched: seeds.length, miss, lost, shown: shown.length, more: found.size - grey.length,
    nodes, edges, groups,
    summary: { themes: sumTop('t'), dirs: sumTop('d'), actors: sumTop('a'), holes: holes.slice(0, 5) },
  };
}
