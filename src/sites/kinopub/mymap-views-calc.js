//! «Моя карта»: данные для «Полок», «Таблицы», «Людей» и «Лет». Как mymap-graph.js, функция ни на что снаружи не ссылается:
//! её текст уходит в Worker, расчёт графа приходит третьим аргументом. Считается только по запросу открытого представления.
//! q.op: 'main' — все просмотренные, их полки, люди и пустые десятилетия;
//!       'person' — что у человека не смотрели; 'range' — известное за годы, чего не смотрели.
//! q: { entries, absent: [номера КП], deny: [номера КП, отсеянные «Скрыть лишнее»], skip: [названия из кладбища],
//!      groups: [[название, [номера КП]]] — полки такие же, как на карте }
function rikiMyViews(it, q, graph) {
  const { row, by, more, d, wTag, telling, scoreOf, year: thisYear } = it;
  const CAST = 5, REST = 'Остальное';
  const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
  const skip = new Set((q.skip || []).map(norm).filter(Boolean));
  const deny = new Set(q.deny || []), away = new Set(q.absent || []);

  const matched = graph(it, { entries: q.entries, matched: true, absent: q.absent });
  const seen = new Set(matched.list.map((x) => x[0]));
  // годится в советы: не видели, не отсеяно, не в кладбище, уже вышел, на сайте он не «не нашёлся»
  const open = (r) => !seen.has(r[0]) && !deny.has(r[0]) && !away.has(r[0]) && r[1] <= thisYear
    && !(skip.size && (skip.has(norm(r[6])) || skip.has(norm(r[7]))));
  const short = (r) => ({ kp: r[0], year: r[1], ru: r[6], orig: r[7], genres: r[3].slice(0, 2).map((i) => d.genres[i]) });
  const top = (list, n) => list.sort((a, b) => b[5] - a[5] || a[0] - b[0]).slice(0, n).map(short);
  // известное: один раз, без документальных
  const famous = () => row.myViewsFamous || (row.myViewsFamous = [...row.values()]
    .filter((r) => r[1] <= thisYear && !r[3].includes(d.genres.indexOf('документальный'))).sort((a, b) => b[5] - a[5] || a[0] - b[0]));
  const range = (from, to, n) => {
    const out = [];
    for (const r of famous()) {
      if (r[1] >= from && r[1] <= to && open(r)) { out.push(short(r)); if (out.length === n) break; }
    }
    return out;
  };

  // номер человека → все его фильмы: режиссёр или одна из первых ролей
  const people = () => row.myViewsPeople || (row.myViewsPeople = (() => {
    const m = new Map();
    const add = (k, r) => { const a = m.get(k); if (a) a.push(r); else m.set(k, [r]); };
    for (const r of row.values()) {
      const x = by.get(r[0]);
      if (!x || r[1] > thisYear) continue;
      for (const p of x[1]) add('d' + p, r);
      for (let j = 0; j < x[2].length && j < CAST; j++) add('a' + x[2][j], r);
    }
    return m;
  })());

  if (q.op === 'range') return range(q.from, q.to, q.n || 12);
  if (q.op === 'person') return top((people().get(q.id) || []).filter(open), 80);

  const names = (list) => list.map((p) => more.people[p]);
  const films = matched.list.map(([kp, keys, site, as]) => {
    const r = row.get(kp), x = by.get(kp);
    return Object.assign(short(r), {
      keys, site, as, min: r[2], countries: r[4].map((i) => d.countries[i]), rate: scoreOf(r)[0] || 0,
      dirs: x ? names(x[1].slice(0, 3)) : [], cast: x ? names(x[2].slice(0, CAST)) : [],
      themes: x ? x[0].filter((t) => telling[t]).sort((a, b) => wTag[b] - wTag[a] || a - b).slice(0, 3).map((t) => more.tags[t]) : [],
    });
  });

  // ---------- полки ----------
  // группы карты берём как есть; кто на карту не поместился, идёт туда, где у него больше общего
  const groups = (q.groups || []).map(([label, kps]) => ({ label, kps: kps.filter((kp) => seen.has(kp)) }));
  const placed = new Set(groups.flatMap((g) => g.kps));
  const keysOf = (kp) => {
    const x = by.get(kp), out = [];
    if (x) {
      for (const p of x[1]) out.push(['d' + p, 7]);
      for (const p of x[2].slice(0, CAST)) out.push(['a' + p, 3]);
      for (const s of x[3]) out.push(['s' + s, 9]);
      for (const t of x[0]) if (telling[t]) out.push(['t' + t, 1.2]);
    }
    for (const g of row.get(kp)[3]) out.push(['g' + g, .5]);
    return out;
  };
  const shared = groups.map((g) => {
    const m = new Map();
    for (const kp of g.kps) for (const [k] of keysOf(kp)) m.set(k, (m.get(k) || 0) + 1);
    return m;
  });
  const rest = [];
  for (const kp of seen) {
    if (placed.has(kp)) continue;
    let best = -1, score = .34;
    const keys = keysOf(kp);
    shared.forEach((m, i) => {
      // доля фильмов полки с тем же признаком: большая полка не выигрывает одним размером
      let s = 0;
      for (const [k, w] of keys) s += w * (m.get(k) || 0) / Math.max(1, groups[i].kps.length);
      if (s > score) { score = s; best = i; }
    });
    if (best >= 0) groups[best].kps.push(kp); else rest.push(kp);
  }
  if (rest.length) {
    const own = groups.find((g) => g.label === 'Разное');
    if (own) own.kps.push(...rest); else groups.push({ label: REST, kps: rest });
  }
  // самое частое на полке: режиссёр и актёр отдельно
  const often = (kps, at, n) => {
    const m = new Map();
    for (const kp of kps) { const x = by.get(kp); if (x) for (const p of x[at].slice(0, n)) m.set(p, (m.get(p) || 0) + 1); }
    const best = [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    return best && best[1] >= 2 ? [more.people[best[0]], best[1]] : null;
  };
  for (const g of groups) { g.dir = often(g.kps, 1, 3); g.actor = often(g.kps, 2, CAST); }

  // ---------- люди ----------
  const persons = [];
  const mine = new Map();
  for (const kp of seen) {
    const x = by.get(kp);
    if (!x) continue;
    for (const p of x[1]) (mine.get('d' + p) || mine.set('d' + p, []).get('d' + p)).push(kp);
    for (const p of x[2].slice(0, CAST)) (mine.get('a' + p) || mine.set('a' + p, []).get('a' + p)).push(kp);
  }
  for (const role of ['d', 'a']) {
    let list = [...mine].filter(([k]) => k[0] === role);
    // пока повторов мало, показываем и тех, у кого видели один фильм
    const often2 = list.filter(([, v]) => v.length >= 2);
    if (often2.length >= 6) list = often2;
    const all = people();
    for (const [id, kps] of list.sort((a, b) => b[1].length - a[1].length || (all.get(b[0]) || []).reduce((s, r) => s + r[5], 0) - (all.get(a[0]) || []).reduce((s, r) => s + r[5], 0)).slice(0, 400)) {
      const films_ = all.get(id) || [];
      persons.push({ id, role, name: more.people[+id.slice(1)], seen: kps, total: Math.max(films_.length, kps.length), miss: films_.filter(open).length });
    }
  }

  // ---------- годы ----------
  const has = new Set([...seen].map((kp) => Math.floor(row.get(kp)[1] / 10) * 10));
  const first = Math.min(1950, ...has), empty = [];
  if (seen.size) {
    for (let from = first; from <= thisYear; from += 10) if (!has.has(from)) { const list = range(from, from + 9, 6); if (list.length) empty.push({ from, list }); }
  }

  return { films, lost: matched.lost, groups, persons, empty, first, now: thisYear };
}
