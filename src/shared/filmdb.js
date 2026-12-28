//! База фильмов (Wikidata, CC0) для «Ещё похожие» и тем на Kinopub: films.json и details.json.
//! Файлы и формат делает tools/filmdb/. Подключать через L.filmdb() из tools/rikilib.py: он подставляет адрес.
//! Скрипту нужны @grant GM_xmlhttpRequest и @connect raw.githubusercontent.com (и этот адрес в limit_xhr, если он стоит).
//! Две части. rikiFilmCore — разбор и расчёт: функция ни на что снаружи не ссылается, её текст целиком уходит в Worker.
//! rikiFilmDb — хранение: качает файлы, держит их и готовые ответы по фильмам в IndexedDB страницы (не в GM: значения GM
//! Violentmonkey передаёт целиком на каждую страницу). Сам он ничего не разбирает и без вызова ничего не грузит.
//! Данные недоверенные (их может подменить и сеть, и сама страница): всё проверяется, строки выводить только текстом.
//! kind — что отдавать: 'film' (по умолчанию), 'series' или 'all'. Сериалы лежат в films.json отдельным списком shows;
//! строка та же, что у фильма, и дальше вид (1 — сериал, 2 — мини-сериал), год окончания, сезоны, серии (0 — неизвестно).
//! «Похожие» можно спросить и о том, чего в выбранном виде нет (о сериале при 'film'): ответ из выбранного вида.
  const rikiFilmCore = (filmsText, detailsText, thisYear, cutRule, ext, kind = 'film') => {
    // ------------------------------------------------------------ разбор и проверка
    const need = (cond, what) => { if (!cond) throw new Error('filmdb: ' + what); };
    const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
    const str = (x, max) => typeof x === 'string' && x.length <= max;
    const names = (x, max) => Array.isArray(x) && x.length <= max && x.every((s) => str(s, 100));
    const ids = (x, max) => Array.isArray(x) && x.length <= 64 && x.every((i) => int(i, 0, max - 1));

    const d = JSON.parse(filmsText);
    need(d && d.v === 1 && names(d.genres, 64) && names(d.countries, 1000), 'нет обязательных полей в films');
    need(Array.isArray(d.f) && d.f.length >= 1000 && d.f.length <= 100000, 'подозрительное число фильмов');
    // длительность сериала (это одна серия) бывает неизвестна
    const good = (r, minMin) => Array.isArray(r) && r.length >= 8 && int(r[0], 1, 2147483647) && int(r[1], 1870, 2200) && int(r[2], minMin, 900)
      && ids(r[3], d.genres.length) && ids(r[4], d.countries.length) && int(r[5], 0, 10000) && str(r[6], 300) && str(r[7], 300);
    const movies = d.f.filter((r) => good(r, 1));
    need(movies.length >= d.f.length * 0.99, 'много негодных записей в films');
    const extra = d.shows === undefined ? [] : d.shows;
    need(Array.isArray(extra) && extra.length <= 100000, 'негодный список сериалов');
    const shows = extra.filter((r) => good(r, 0) && int(r[9], 1, 2) && (r[10] === 0 || int(r[10], 1870, 2200)) && int(r[11], 0, 1000) && int(r[12], 0, 100000));
    need(shows.length >= extra.length * 0.99, 'много негодных записей в сериалах');
    const every = movies.concat(shows);
    const films = kind === 'all' ? every : kind === 'series' ? shows : movies;   // из этого всё и отбирается

    const more = JSON.parse(detailsText);
    need(more && more.v === 1 && names(more.tags, 512) && names(more.why, 512) && more.why.length === more.tags.length
      && Array.isArray(more.weights) && more.weights.length === more.tags.length && more.weights.every((w) => w >= 0 && w <= 2)
      && names(more.people, 300000) && names(more.series, 50000) && names(more.langs, 1000) && more.f && typeof more.f === 'object', 'нет обязательных полей в details');
    const by = new Map();
    let all = 0;
    for (const k of Object.keys(more.f)) {
      const r = more.f[k];
      all++;
      if (+k > 0 && Array.isArray(r) && r.length >= 8 && ids(r[0], more.tags.length) && ids(r[1], more.people.length) && ids(r[2], more.people.length)
        && ids(r[3], more.series.length) && ids(r[4], more.langs.length) && int(r[5], 0, 2147483647) && int(r[6], 0, 2147483647) && int(r[7], 0, 100)) by.set(+k, r);
    }
    need(all >= 1000 && all <= 100000 && by.size >= all * 0.99, 'много негодных записей в details');
    if (ext) ext.merge(more, by);   // дополнения (filmideas.js): новые темы встают в те же списки до подсчёта весов

    // ------------------------------------------------------------ веса
    // Причина должна что-то говорить о фильме. Частые и формальные метки («по роману», «тоже про полицию», место, эпоха, награда)
    // сами по себе не причина: лучше не показать фильм, чем показать с такой
    const VAGUE = ['по роману', 'по рассказу', 'по пьесе', 'реальные события', 'ремейк', 'артхаус и эксперимент', 'немое кино', 'полиция', 'убийство',
      'дети', 'семья', 'дружба', 'путешествие', 'взросление', 'отцы и дети', 'матери', 'брак и развод', 'природа и экология', 'сны и галлюцинации', 'супергерои'];
    // тяжёлые темы на виду не держим, пока у фильма есть другие; в поиске тем они остаются
    const HEAVY = ['сексуальное насилие', 'самоубийство', 'проституция'];
    // темы второстепенной линии: отмечены у множества известных сериалов, которые не о них. Плиткой на стене не стоят, сериал в «Похожие» не приводят
    const SIDE = ['предрассудки', 'измена', 'психика', 'болезнь'];
    // веса всегда считаются по фильмам: от сериалов и выбранного вида ответы о фильмах не зависят
    const n = movies.length;
    // «Похожие» отбирают по темам основной базы: у дополнений связей много и они шумнее (ext.base отдаёт темы до дополнения)
    const own0 = (kp, tags) => (ext ? ext.base(kp, tags) : tags);
    const tagCount = more.tags.map(() => 0), baseCount = more.tags.map(() => 0), genreCount = d.genres.map(() => 0), row = new Map();
    for (const r of every) row.set(r[0], r);
    for (const r of movies) {
      for (const g of r[3]) genreCount[g]++;
      const x = by.get(r[0]);
      if (x) { for (const i of x[0]) tagCount[i]++; for (const i of own0(r[0], x[0])) baseCount[i]++; }
    }
    // редкое совпадение весит больше частого
    const wTag = tagCount.map((c, i) => Math.log(n / (c + 1)) * more.weights[i]);
    const wNear = baseCount.map((c, i) => Math.log(n / (c + 1)) * more.weights[i]);
    const telling = more.tags.map((t, i) => more.weights[i] >= 0.5 && more.why[i].startsWith('тоже') && !VAGUE.includes(t));
    const wGenre = genreCount.map((c) => Math.log(n / (c + 1)) + 0.3);
    const cartoonId = d.genres.indexOf('мультфильм'), docuId = d.genres.indexOf('документальный');
    // сила связи фильма с темой (дополнения): слабая не причина и весит меньше
    const POWER = [0, 0.5, 1, 1.2];
    const pw = (kp, i) => (ext && ext.power ? ext.power(kp, i) : 2);
    const calm = (list) => { const a = list.filter((i) => !HEAVY.includes(more.tags[i])); return a.length ? a : list; };
    const isShow = (r) => r.length > 9;
    const brief = (r) => {
      const card = { kp: r[0], year: r[1], ru: r[6], orig: r[7], min: r[2], countries: r[4].map((i) => d.countries[i]) };
      if (isShow(r)) card.show = { mini: r[9] === 2, end: r[10], seasons: r[11], episodes: r[12] };
      return card;
    };
    // правило отсечки о длине фильма: серии сериала она не касается
    const fits = (rule, r, countries) => rule(r[1], countries, isShow(r) ? 0 : r[2], scoreOf(r)[0], scoreOf(r)[1]);
    // «Отсечка» (films-cut.js): спрятанные ею фильмы считаются один раз на настройку; null — ничего не режется
    let gone = null, cutNo = 0;
    const shown = (r) => !gone || !gone.has(r);

    // ------------------------------------------------------------ похожие
    const KEEP = 18, MAIN = 3;
    // О фильме и о сериале считает один расчёт, различаются только эти числа.
    // close: порог очков за настоящее сходство (без года, страны и известности). У сериалов тем и людей в базе меньше, поэтому есть
    // второй порог, weak: ниже close проходят только с веской уликой — те же авторы, актёр и общий жанр (actorGenre — доля),
    // две общие темы или одна редкая (rare — очки за темы). side: темы второстепенной линии: сериал они не приводят, в подписи
    // не идут и весят меньше (sideK). lang: прибавка за общий язык
    // weak действует только между сериалами: к фильмам мерка прежняя.
    // LINK — связь по переходам читателей Википедии: lift очков за удвоение веса сверх unit, не больше max. От strong она сама
    // приводит фильм, если с ним есть общая тема, не больше most на список. safe: столько первых из списка без связей
    // связи не выбрасывают; новое занимает только хвост
    const rule = (o) => {
      const side = new Set(o.side.map((t) => more.tags.indexOf(t)));
      return { ...o, side, w: wNear.map((w, i) => (side.has(i) ? w * o.sideK : w)) };
    };
    const FILM = rule({ close: 12.5, weak: Infinity, side: [], sideK: 1, lang: 1, strong: 100 });
    const SHOW = rule({ close: 12.5, weak: 7, rare: 7, actorGenre: 0.3, side: SIDE, sideK: 0.4, lang: 3, strong: 40 });
    const LINK = { unit: 20, lift: 2.5, max: 10, most: 3, safe: 12 };
    // дополнения (filmideas.js) могут поднять фильм за хорошую оценку и опустить слабый: { add, low }
    const scoreOf = (r) => (ext && ext.score && ext.score(r[0])) || [];
    const rank = (r) => (ext && ext.rank ? ext.rank(r) : { add: 0, low: 0 });
    const near18 = (kp) => {
      const base = row.get(kp), a = base && by.get(kp);
      if (!a) return [];
      const [, aDirs, aCast, aSeries, aLangs] = a.map((x) => new Set(Array.isArray(x) ? x : []));
      const aTags = new Set(own0(kp, a[0]));
      const p = isShow(base) ? SHOW : FILM;
      const links = ext && ext.linked && ext.linked(kp);   // Map(кп -> вес) или ничего, пока связи не загружены
      const aGenres = new Set(base[3]), aCountries = new Set(base[4]);
      let own = 0;
      for (const i of aGenres) own += wGenre[i];
      const cartoon = aGenres.has(cartoonId), docu = aGenres.has(docuId);
      // без промежуточных массивов и замыканий: проход по десяткам тысяч фильмов
      const has = (list, set) => { for (let i = 0; i < list.length; i++) if (set.has(list[i])) return true; return false; };
      const found = [];
      for (const r of films) {
        const b = r[0] !== kp && r[1] <= thisYear && shown(r) && by.get(r[0]);
        if (!b) continue;
        const series = has(b[3], aSeries), near = r[0] === a[5] || r[0] === a[6];
        const director = has(b[1], aDirs);
        let shared = 0, sum = own, tagScore = 0, casts = 0, actor = -1, common = false;
        const told = [];
        for (const i of r[3]) { if (aGenres.has(i)) shared += wGenre[i]; else sum += wGenre[i]; }
        // причиной годится только актёр на главных ролях (первые трое в титрах) в обоих фильмах, первый из них
        for (let j = 0; j < b[2].length; j++) if (aCast.has(b[2][j])) { casts++; if (actor < 0 && j < MAIN && a[2].indexOf(b[2][j]) < MAIN) actor = b[2][j]; }
        const bTags = own0(r[0], b[0]);
        for (const i of bTags) {
          if (!aTags.has(i)) continue;
          const s = pw(kp, i), o = pw(r[0], i);
          tagScore += p.w[i] * POWER[s] * POWER[o];
          if (!telling[i] || s < 2 || o < 2) continue;
          common = true;
          if (!p.side.has(i)) told.push(i);
        }
        const linked = (links && links.get(r[0])) || 0;
        const fits = series || near || director || actor >= 0 || told.length > 0;
        // сильная связь приводит и то, что отбор не нашёл, но только с общей темой
        const brought = linked >= p.strong && common;
        if (!(fits || brought)) continue;
        tagScore /= Math.sqrt(1 + bTags.length / 6);   // у фильма с десятком тегов совпадения случайнее
        let close = (series ? 11 : 0) + (near ? 3 : 0) + (director ? 7 : 0) + 2.2 * Math.min(casts, 3) + tagScore + (shared ? 9 * shared / sum : 0);
        // мультфильм к игровому и документальный к художественному — плохая пара даже при общих темах
        const odd = !series && (r[3].includes(cartoonId) !== cartoon || r[3].includes(docuId) !== docu) ? 0.45 : 1;
        close *= odd;
        const enough = fits && (close >= p.close || (close >= p.weak && isShow(r) && (series || near || director
          || (actor >= 0 && shared >= p.actorGenre * sum) || told.length > 1 || tagScore >= p.rare)));
        if (!enough) { if (!brought) continue; close = Math.max(close, p.close); }
        const score = close + odd * (3 * Math.exp(-Math.abs(r[1] - base[1]) / 10) + (has(b[4], aLangs) ? p.lang : 0) + (has(r[4], aCountries) ? 1 : 0)
          + 0.3 * Math.log(1 + r[5])) + (ext ? ext.close(base, r) : 0);   // известность только разводит близкие по очкам; дополнения — тоже
        const lift = linked ? Math.min(LINK.max, LINK.lift * Math.log2(1 + linked / LINK.unit)) : 0;
        told.sort((x, y) => p.w[y] - p.w[x]);
        const q = rank(r);
        found.push({ score: score + q.add - 6 * q.low, low: q.low, r, series: series || near, director, actor, told, linked, lift, added: !enough, sers: b[3], dirs: b[1] });
      }
      // разнообразие: чтобы один режиссёр или один тег не занял весь список, повторы дешевеют
      const select = (list) => {
        list.sort((x, y) => y.score - x.score || y.r[5] - x.r[5]);
        const pool = list.slice(0, 200), chosen = [], said = new Map();
        let directed = 0, added = 0;
        // не больше восьми из одной серии и трёх одного режиссёра, пока есть чем заменить
        const bySer = new Map(), byDir = new Map(), bump = (m, list) => { for (const x of list) m.set(x, (m.get(x) || 0) + 1); };
        const excess = (c) => (c.sers.some((x) => bySer.get(x) >= 8) ? 1 : 0) + (c.dirs.some((x) => byDir.get(x) >= 3) ? 1 : 0) + (c.added && added >= LINK.most ? 1 : 0);
        while (chosen.length < KEEP && pool.length) {
          let at = 0, top = -Infinity;
          pool.forEach((c, i) => {
            const s = c.score - 1000 * excess(c) - (c.director && !c.series ? 2.5 * Math.max(0, directed - 1) : 0) - (c.told.length && !c.series ? 0.8 * (said.get(c.told[0]) || 0) : 0);
            if (s > top) { top = s; at = i; }
          });
          const c = pool.splice(at, 1)[0];
          chosen.push(c);
          bump(bySer, c.sers);
          bump(byDir, c.dirs);
          if (c.director && !c.series) directed++;
          if (c.added) added++;
          if (c.told.length) said.set(c.told[0], (said.get(c.told[0]) || 0) + 1);
        }
        return chosen;
      };
      // сначала отбор по сходству, внутри него самые новые первыми; слабые — в конце, как бы новы ни были
      const order = (x, y) => x.low - y.low || y.r[1] - x.r[1];
      // плашки под карточкой: [подпись, тема | null]
      const chips = (c) => {
        const out = [];
        if (c.series) out.push(['из той же серии', null]);
        else if (c.director) out.push([isShow(base) ? 'те же авторы' : 'тот же режиссёр', null]);
        else if (c.actor >= 0 && !c.told.length) out.push(['играет ' + more.people[c.actor], null]);
        for (const i of calm(c.told)) { if (out.length >= 2) break; out.push([more.tags[i], more.tags[i]]); }
        if (ext && out.length === 1) out.push(...ext.why(base, c.r, out[0][0]));
        return out;
      };
      let chosen = select(found.filter((c) => !c.added));
      if (links) {
        // первые из списка без связей (и по сходству, и на экране) остаются на месте
        const seen = [...chosen].sort(order).filter((c) => chips(c).length);
        const safe = new Set([...chosen.slice(0, LINK.safe), ...seen.slice(0, LINK.safe)].map((c) => c.r));
        const had = new Set(chosen.map((c) => c.r)), keep = chosen.filter((c) => safe.has(c.r));
        const lifted = (c) => c.score + c.lift;
        const fresh = select(found.map((c) => ({ ...c, score: lifted(c) }))).filter((c) => c.linked && !had.has(c.r));
        const rest = chosen.filter((c) => !safe.has(c.r)).sort((x, y) => lifted(y) - lifted(x));
        chosen = [...keep, ...fresh.slice(0, KEEP - keep.length), ...rest].slice(0, KEEP);
      }
      // linked — вес связи по читателям Википедии: раздел подписывает «Читатели Википедии переходят отсюда»
      return chosen.sort(order)
        .map((c) => ({ ...brief(c.r), chips: chips(c), ...(c.linked ? { linked: c.linked } : {}) })).filter((x) => x.chips.length || x.linked);
    };

    // ------------------------------------------------------------ раздел «База фильмов»
    // Раздел ни про темы, ни про жанры не знает: он работает со списками «видов признаков» (KINDS), фильтров (FILTERS)
    // и сортировок (SORTS). Новые данные базы — новая строка здесь, а не новый код в разделе.
    // группы тем: каждая тема ровно в одной; новая в базе, которой здесь нет, попадёт в «Прочее»
    const GROUPS = [
      ['Преступления', 'ограбление|мафия|убийство|серийные убийцы|похищение|тюрьма|суд|полиция|наркотики|месть|терроризм|шпионы|азартные игры'],
      ['Фантастика', 'космос|пришельцы|роботы и ИИ|путешествия во времени|антиутопия|постапокалипсис|киберпанк|супергерои|динозавры|сказка|эксперименты и наука|эпидемия|драконы и чудовища'],
      ['Ужасы и мистика', 'зомби|вампиры|оборотни|привидения|демоны и одержимость|ведьмы и магия|слэшер|сны и галлюцинации'],
      ['Война и история', 'Первая мировая|Вторая мировая|Вьетнамская война|гражданская война|Античность и древний мир|гладиаторы и Античность|Средневековье|ниндзя и самураи|дикий Запад|XVI–XVIII века|XIX век|1900–1910-е|1920-е|1930-е|1940-е|1950-е|1960-е|1970-е|1980-е|1990-е'],
      ['Семья и отношения', 'семья|братья и сёстры|дружба|брак и развод|взросление|дети|подростки и школа|старость|Рождество и Новый год|каникулы и лето'],
      ['Внутренний мир', 'одиночество|смерть и горе|болезнь|психика|потеря памяти|самоубийство|алкоголь|сексуальное насилие'],
      ['Приключения и выживание', 'путешествие|выживание|катастрофы|море и корабли|пираты|авиация|гонки и машины|животные|лошади|природа и экология|остров|Арктика и Антарктика'],
      ['Общество', 'бедность|деньги и бизнес|работа|расизм|рабство|иммиграция|проституция|религия|политика|революция|нацизм и Холокост|холодная война|диктатура'],
      ['Искусство, спорт и награды', 'музыканты|танцы|кино и театр|бокс и единоборства|футбол|черная комедия|пародия|сатира|немое кино|артхаус и эксперимент|по роману|по пьесе|по комиксу|по игре|по сериалу|по мюзиклу или опере|реальные события|«Оскар» за лучший фильм|«Оскар»|Каннский фестиваль|Венецианский фестиваль|Берлинале|«Золотой глобус»|BAFTA|«Сезар»|«Ника» и «Золотой орёл»|«Сандэнс»'],
      ['Места', 'Нью-Йорк|Лос-Анджелес|Чикаго|Сан-Франциско|Бостон|Лас-Вегас|Техас|Калифорния|США|Лондон|Великобритания|Ирландия|Париж|Франция|Италия|Рим|Испания|Германия|Берлин|Австрия|Швеция и Скандинавия|Польша|Греция|Россия|Москва|Петербург|Япония|Токио|Китай|Гонконг|Корея|Индия|Африка|Ближний Восток|Латинская Америка|Канада|Австралия'],
    ].map(([name, list]) => [name, list.split('|')]);
    // награды и «по роману» — не соседи: они есть у всего подряд
    const FORMAL = /^(по |реальные события|«|Каннский|Венецианский|Берлинале|BAFTA)/;

    const made = d.made;
    const live = films.filter((r) => r[1] <= thisYear);
    const info = () => ({ made, total: live.length });
    const once = (f) => { let v; return () => (v === undefined ? (v = f()) : v); };
    const famous = once(() => [...live].sort((x, y) => y[5] - x[5] || y[1] - x[1]));
    const NONE = [];

    // виды признаков: of(фильм) — значения; group — заголовок подсказок поиска; near — считать соседей («Рядом»)
    const feature = (i, names) => (r) => { const x = by.get(r[0]); return x ? x[i].map((j) => names[j]) : NONE; };
    const KINDS = {
      theme: { group: 'Темы', of: feature(0, more.tags), near: true, hidden: (v) => HEAVY.includes(v), formal: (v) => FORMAL.test(v) },
      person: { group: 'Люди', of: (r) => { const x = by.get(r[0]); return x ? [...new Set([...x[1], ...x[2]].map((j) => more.people[j]))] : NONE; } },
      series: { group: 'Серии', of: feature(3, more.series), order: 'order', min: 2 },
    };
    // значение -> фильмы, самые известные первыми; строится при первом вопросе про этот вид
    const tables = {};
    const table = (kind) => tables[kind] || (tables[kind] = (() => {
      const m = new Map(), k = KINDS[kind];
      for (const r of famous()) for (const v of new Set(k.of(r))) { const a = m.get(v); if (a) a.push(r); else m.set(v, [r]); }
      if (k.min) for (const [v, a] of m) if (a.length < k.min) m.delete(v);
      return m;
    })());

    // то же без спрятанного отсечкой: пустые значения (и серии из одного фильма) исчезают
    const left = {};
    const cutTable = (kind) => {
      if (!gone) return table(kind);
      if (left[kind] && left[kind].no === cutNo) return left[kind].m;
      const m = new Map(), min = KINDS[kind].min || 1;
      for (const [v, a] of table(kind)) { const b = a.filter(shown); if (b.length >= min) m.set(v, b); }
      left[kind] = { no: cutNo, m };
      return m;
    };

    // фильтры: of(фильм) — ключи вариантов, к которым он относится; test(выбранное) — проверка, null — значение непонятно
    const byKeys = (of) => (picked, known) => (picked.every((v) => known.includes(v)) ? (r) => of(r).some((k) => picked.includes(k)) : null);
    const YEARS = [['now', 'Этот год', thisYear, thisYear], ['2020', '2020-е', 2020, 2029], ['2010', '2010-е', 2010, 2019], ['2000', '2000-е', 2000, 2009], ['old', 'До 2000', 0, 1999]];
    const MINS = [['s', 'До 1:30', 1, 90], ['m', 'До 2 ч', 1, 120], ['l', 'Дольше 2 ч', 121, 9999]];
    const buckets = (list, at) => (r) => { const out = []; for (const b of list) if (r[at] >= b[2] && r[at] <= b[3]) out.push(b[0]); return out; };
    const yearOf = buckets(YEARS, 1), minOf = buckets(MINS, 2);
    const genreOf = (r) => r[3].map((i) => d.genres[i]), countryOf = (r) => r[4].map((i) => d.countries[i]);
    const FILTERS = [
      { id: 'genre', title: 'Жанр', multi: true, of: genreOf, options: () => d.genres.map((g) => [g, g]), test: byKeys(genreOf) },
      { id: 'years', title: 'Годы', any: 'Любые годы', custom: 'years', of: yearOf, options: () => YEARS,
        test: ([v]) => {
          const m = /^(\d{4})?-(\d{4})?$/.exec(v), b = YEARS.find((x) => x[0] === v);
          if (!b && !(m && (m[1] || m[2]))) return null;
          let from = b ? b[2] : +m[1] || 0, till = b ? b[3] : +m[2] || 9999;
          if (from > till) [from, till] = [till, from];   // перевёрнутые границы меняем местами
          return (r) => r[1] >= from && r[1] <= till;
        } },
      { id: 'country', title: 'Страна', any: 'Любая страна', byCount: true, of: countryOf, options: () => d.countries.map((c) => [c, c]), test: byKeys(countryOf) },
      { id: 'mins', title: 'Длительность', any: 'Любая длина', of: minOf, options: () => MINS, test: byKeys(minOf) },
    ];
    const mix = (kp, seed) => Math.imul(kp ^ (seed * 2654435761), 2246822519) >>> 0;
    const SORTS = [
      { id: 'order', title: 'По порядку', only: 'series', by: () => (x, y) => x[1] - y[1] || y[5] - x[5] },
      { id: 'new', title: 'Новые', by: () => (x, y) => y[1] - x[1] || y[5] - x[5] },
      { id: 'fame', title: 'Известные', by: () => (x, y) => y[5] - x[5] || y[1] - x[1] },
      { id: 'mix', title: 'Вперемешку', seeded: true, by: (seed) => (x, y) => mix(x[0], seed) - mix(y[0], seed) },
    ];

    const weightOrder = (list, kp) => calm([...list].sort((x, y) => wTag[y] * POWER[pw(kp, y)] - wTag[x] * POWER[pw(kp, x)]));
    const full = (r) => {
      const x = by.get(r[0]);
      const card = { ...brief(r), genres: genreOf(r).slice(0, 2), dir: x && x[1].length ? more.people[x[1][0]] : '',
        tags: x ? weightOrder(x[0], r[0]).slice(0, 3).map((i) => more.tags[i]) : [] };
      if (ext) ext.card(card, r);
      return card;
    };

    // известность темы — по самым известным её фильмам (список уже идёт от известных), а не по их числу
    const renown = (list) => list.slice(0, 25).reduce((s, r) => s + r[5], 0);

    // стена: разделы плиток (по четыре постера, ни один не повторяется); all — весь список раздела без плиток
    function wall() {
      const used = new Set();
      const covers = (list) => {
        const out = [];
        for (const r of list) { if (!used.has(r[0])) { used.add(r[0]); out.push(r[0]); if (out.length === 4) break; } }
        return out;
      };
      const themes = cutTable('theme'), tiles = new Map();
      // маленькие темы выбирают первыми: у них меньше из чего
      for (const [t, list] of [...themes].sort((x, y) => x[1].length - y[1].length)) tiles.set(t, { kind: 'theme', t, n: list.length, fame: renown(list), kps: covers(list) });
      const grouped = new Set(GROUPS.flatMap((g) => g[1]));
      const sections = [...GROUPS, ['Прочее', more.tags.filter((t) => !grouped.has(t))]].map(([name, tags]) => {
        const own = tags.map((t) => tiles.get(t)).filter(Boolean).sort((x, y) => SIDE.includes(x.t) - SIDE.includes(y.t) || y.fame - x.fame);
        // крупные — четверть самых известных тем группы
        own.forEach((x, i) => { x.big = i < Math.ceil(own.length / 4); });
        return { name, tiles: own };
      }).filter((s) => s.tiles.length);
      const series = [...cutTable('series')].map(([t, list]) => ({ t, list, fame: list.slice(0, 6).reduce((s, r) => s + r[5], 0) })).sort((x, y) => y.fame - x.fame);
      const top = [], taken = new Set();
      for (const s of series) {
        if (top.length === 24) break;
        // та же серия под вторым названием
        if (s.list.filter((r) => taken.has(r[0])).length * 2 > s.list.length) continue;
        for (const r of s.list) taken.add(r[0]);
        top.push({ kind: 'series', t: s.t, n: s.list.length, kps: covers(s.list) });
      }
      if (series.length) sections.push({ name: 'Серии', tiles: top, allLabel: 'Показать все серии',
        all: series.map((s) => ['series', s.t, s.list.length]).sort((x, y) => x[1].localeCompare(y[1], 'ru')) });
      return { ...info(), sections };
    }

    // фильтры стены над набором фильмов. chosen: Map(фильтр -> значения). Ответ: out — подходящие, filters — описания
    // с числом у каждого варианта. Непонятное значение — null, а при lax такой фильтр просто не действует
    function sift(set, chosen, lax) {
      const active = [];
      for (const f of FILTERS) {
        const picked = chosen.get(f.id);
        if (!picked) continue;
        const test = f.test(picked, f.options().map((o) => o[0]));
        if (!test) { if (lax) continue; return null; }
        active.push({ f, test });
      }
      // число у каждого варианта — сколько останется при остальных выбранных
      const counts = FILTERS.map(() => new Map());
      const out = [];
      for (const r of set) {
        let failed = null, fails = 0;
        for (const a of active) if (!a.test(r)) { failed = a.f; if (++fails > 1) break; }
        if (fails > 1) continue;
        for (let i = 0; i < FILTERS.length; i++) {
          if (failed && failed !== FILTERS[i]) continue;
          for (const k of FILTERS[i].of(r)) counts[i].set(k, (counts[i].get(k) || 0) + 1);
        }
        if (!fails) out.push(r);
      }
      const filters = FILTERS.map((f, i) => {
        let options = f.options().map(([v, label]) => [v, label, counts[i].get(v) || 0]);
        // длинный список (страны): без пустых, самые большие первыми
        if (f.byCount) options = options.filter((o) => o[2] || (chosen.get(f.id) || []).includes(o[0])).sort((x, y) => y[2] - x[2]);
        return { id: f.id, title: f.title, any: f.any, multi: !!f.multi, custom: f.custom || '', options };
      });
      return { out, filters, active };
    }

    // список. pick: [[вид или фильтр, значение]]; незнакомое — null: раздел покажет стену
    function list(q) {
      const subjects = [], chosen = new Map();
      for (const [k, v] of q.pick || []) {
        if (Object.prototype.hasOwnProperty.call(KINDS, k)) { if (!table(k).has(v)) return null; subjects.push([k, v]); }
        else if (FILTERS.some((f) => f.id === k)) (chosen.get(k) || chosen.set(k, []).get(k)).push(v);
        else return null;
      }
      let all = live;
      for (const [k, v] of subjects) { const own = new Set(table(k).get(v)); all = all.filter((r) => own.has(r)); }
      const set = gone ? all.filter(shown) : all;

      const sifted = sift(set, chosen);
      if (!sifted) return null;
      const { out, filters, active } = sifted;
      // сколько подходящих под те же фильтры прячет отсечка: пустой список из-за неё называется так
      const hidden = gone ? all.filter((r) => gone.has(r) && active.every((a) => a.test(r))).length : 0;
      const sorts = SORTS.filter((s) => (!s.only || subjects.some((x) => x[0] === s.only)) && (!s.when || s.when()));
      const sort = sorts.find((s) => s.id === q.sort) || (q.sort ? null : sorts.find((s) => s.id !== 'order' || subjects.some((x) => KINDS[x[0]].order)));
      if (!sort) return null;
      out.sort(sort.by(+q.seed || 1, subjects));

      // «Рядом» и «Добавить» — по каждому выбранному виду, у которого они есть
      const near = [], add = [];
      for (const [kind, k] of Object.entries(KINDS)) {
        const mine = subjects.filter((x) => x[0] === kind).map((x) => x[1]);
        if (!k.near || !mine.length) continue;
        const shared = new Map(), here = new Map();
        const count = (into, list) => { for (const r of list) for (const v of k.of(r)) into.set(v, (into.get(v) || 0) + 1); };
        count(shared, set);
        count(here, out);
        const formal = !!k.formal && mine.some((v) => k.formal(v));
        // соседи по совместной встречаемости с поправкой на размер, иначе везде были бы самые большие
        near.push(...[...shared].filter(([v, n]) => n >= 2 && !mine.includes(v) && !(k.hidden && k.hidden(v)) && (formal || !(k.formal && k.formal(v))))
          .map(([v, n]) => [kind, v, n, n / Math.pow((cutTable(kind).get(v) || []).length + 20, 0.6)]).sort((x, y) => y[3] - x[3]).slice(0, 10).map((x) => x.slice(0, 3)));
        add.push(...[...here].filter(([v]) => !mine.includes(v)).sort((x, y) => y[1] - x[1]).map(([v, n]) => [kind, v, n]));
      }
      return {
        ...info(), hidden, found: out.length, items: out.slice(0, q.limit || 24).map(full), near, add,
        // третье — как назвать выбранное в заголовке
        subjects: subjects.map(([k, v]) => [k, v, KINDS[k].label ? KINDS[k].label(v) : v]),
        kps: q.all ? Int32Array.from(out, (r) => r[0]) : undefined,   // «Карта кино»: что подсветить
        sort: sort.id, sorts: sorts.map((s) => [s.id, s.title, !!s.seeded]), filters,
      };
    }

    // ------------------------------------------------------------ поиск
    const words = (s) => ' ' + String(s).toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    // указатель строится один раз, при первом вопросе
    const index = once(() => ({
      films: famous().map((r) => ({ r, ru: words(r[6]), orig: words(r[7]), w: words(r[6] + ' ' + r[7] + ' ' + (r[8] || '') + ' ' + r[1]) })),   // r[8]: длинное название, когда показываем короткое
      kinds: Object.entries(KINDS).map(([kind, k]) => ({ kind, title: k.group,
        all: [...table(kind)].map(([v, l]) => ({ v, l, w: words(v) })) })),
    }));
    // подсказки по темам и людям — по тому, что осталось после отсечки
    let hinted = null;
    const groups = () => {
      if (hinted && hinted.no === cutNo) return hinted.list;
      const list = index().kinds.map((g) => ({ kind: g.kind, title: g.title, list: g.all.reduce((out, x) => {
        const l = gone ? cutTable(g.kind).get(x.v) : x.l;
        if (l) out.push({ v: x.v, w: x.w, n: l.length, fame: l.reduce((s, r) => s + r[5], 0) });
        return out;
      }, []).sort((x, y) => y.fame - x.fame) }));
      hinted = { no: cutNo, list };
      return list;
    };
    // регистр, ё/е и порядок слов не важны: каждое набранное слово — начало какого-то слова в названии
    function search(text) {
      const q = words(text), tokens = q.split(' ').filter(Boolean);
      const ix = index();
      if (q.length < 3) return { films: [], groups: [] };
      const has = (w) => tokens.every((t) => w.includes(' ' + t));
      const first = (l, n) => { const out = []; for (const x of l) { if (has(x.w)) { out.push(x); if (out.length === n) break; } } return out; };
      // точное название вперёд известности
      const exact = ix.films.filter((x) => x.ru === q || x.orig === q).slice(0, 4);
      const others = [];
      for (const x of ix.films) {
        if (others.length === 4) break;
        if (has(x.w) && shown(x.r) && !exact.includes(x)) others.push(x);
      }
      // набранное точное название находит и спрятанный отсечкой фильм, с пометкой
      const found = [...exact, ...others].slice(0, 4);
      return {
        films: found.map((x) => (shown(x.r) ? brief(x.r) : { ...brief(x.r), cut: true })),
        groups: groups().map((g) => ({ kind: g.kind, title: g.title, items: first(g.list, 4).map((x) => [x.v, x.n]) })).filter((g) => g.items.length),
      };
    }

    const api = {
      // всё, что нужно странице фильма
      film: (kp) => ({ items: near18(+kp) }),
      wall, list, search,
      // «Карта кино»: известность, год, длина и набор стран по списку номеров (год 0 — нет в базе или ещё не вышел),
      // карточки для подписей. Наборы стран повторяются, поэтому land — номер в lands
      mapFilms: (kps) => {
        const fame = new Uint16Array(kps.length), year = new Uint16Array(kps.length), min = new Uint16Array(kps.length), land = new Uint16Array(kps.length);
        const lands = [[]], at = new Map([['', 0]]);
        // оценка и голоса — для отсечки по оценке; 0 — оценки нет
        const rate = new Float32Array(kps.length), votes = new Uint32Array(kps.length);
        for (let i = 0; i < kps.length; i++) {
          const r = row.get(kps[i]);
          if (!r || r[1] > thisYear) continue;
          const score = scoreOf(r);
          if (score.length) { rate[i] = score[0]; votes[i] = score[1]; }
          fame[i] = r[5];
          year[i] = r[1];
          min[i] = r[2];
          const key = r[4].join(',');
          let n = at.get(key);
          if (n === undefined && lands.length < 65536) { n = lands.push(countryOf(r)) - 1; at.set(key, n); }
          land[i] = n || 0;
        }
        return { fame, year, min, land, lands, rate, votes };
      },
      peek: (kps) => kps.map((kp) => { const r = row.get(kp); return r ? full(r) : null; }),
      // внутренности для расчётов снаружи («Моя карта»): pw — сила связи фильма с темой 1–3, scoreOf — [оценка, голоса]
      internals: () => ({ row, by, more, d, wTag, telling, pw, scoreOf, year: thisYear }),
      // настройка отсечки (films-cut.js) или null
      cut: (s) => {
        const rule = s && s.on && cutRule ? cutRule(s) : null;
        gone = rule ? new Set(live.filter((r) => !fits(rule, r, countryOf(r)))) : null;
        if (gone && !gone.size) gone = null;
        cutNo++;
        return true;
      },
      // для окна отсечки: сколько осталось бы с этой настройкой и сколько фильмов у каждой страны
      cutInfo: (s) => {
        const rule = s && cutRule ? cutRule({ ...s, on: true }) : null, counts = d.countries.map(() => 0);
        let rest = 0;
        for (const r of live) {
          if (!rule || fits(rule, r, countryOf(r))) rest++;
          for (const i of r[4]) counts[i]++;
        }
        return { left: rest, total: live.length, countries: d.countries.map((c, i) => [c, counts[i]]).filter((x) => x[1]) };
      },
    };
    if (ext) ext.hook({ ops: api, d, more, films, by, row, live, thisYear, wTag, wGenre, calm, shown, brief, full, famous, renown, table, cutTable, info,
      cutNo: () => cutNo, plain: words, sift, isShow, KINDS, FILTERS, SORTS, GROUPS, HEAVY, SIDE });
    return api;
  };

  const rikiFilmDb = (opt) => {
    const o = opt || {};
    const BASE = o.base || '__FILMDB__';
    const DAY = 864e5, WEEK = 7 * DAY, HOUR = 36e5, KEEP = 400, RESULT = 'r2:';   // RESULT: поменять, если поменялся расчёт
    const now = o.now || (() => Date.now());
    const xhr = o.xhr || (typeof rikiXhr === 'function' ? rikiXhr : GM_xmlhttpRequest);
    const calm = o.calm || (() => {});   // ждём его перед скачиванием: вызывающий откладывает, пока идёт фильм

    /*@include idb.js*/
    const store = o.store || rikiIdb('riki-filmdb');
    // кэш не обязателен: запрещён или переполнен — просто скачаем ещё раз
    const read = async (k) => { try { return await store.get(k); } catch (e) { return undefined; } };
    const write = async (k, v) => { try { await store.set(k, v); return true; } catch (e) { console.warn('[filmdb] кэш не записан:', e); return false; } };

    // метка «уже качали без кэша» вне IndexedDB: иначе без него 2 МБ на каждой странице
    const guard = o.guard || {
      get: (k) => { try { return +(typeof GM_getValue === 'function' ? GM_getValue(k, 0) : localStorage.getItem(k)) || 0; } catch (e) { return NaN; } },
      set: (k, v) => { try { if (typeof GM_setValue === 'function') GM_setValue(k, v); else localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    };

    const download = (name, limit) => new Promise((ok, fail) => {
      let req = null;
      const bad = (why) => fail(new Error(name + ': ' + why));
      req = xhr({
        method: 'GET', url: BASE + name, responseType: 'text', anonymous: true, timeout: 90000,
        onload: (r) => {
          const t = r.response;
          // целиком разбирает тот, кто считает; здесь — дешёвая проверка на обрыв и чужой файл
          const head = typeof t === 'string' && t.length <= limit && /^\{"v":1,"made":"(\d{4}-\d\d-\d\d)"/.exec(t.slice(0, 60));
          if (r.status !== 200) bad('ответ ' + r.status); else if (!head || !t.trimEnd().endsWith('}')) bad('негодный файл'); else ok({ text: t, made: head[1] });
        },
        onprogress: (r) => { if (r.loaded > limit * 2 && req) { req.abort(); bad('слишком большой'); } },
        onerror: () => bad('сеть'), ontimeout: () => bad('время вышло'), onabort: () => bad('прервано'),
      });
    });

    // mark: что ещё записать в meta
    const fetchBoth = async (old, mark) => {
      await calm();
      const films = await download('films.json', 8e6);
      const details = await download('details.json', 12e6);
      // метка базы: две даты и размеры, чтобы другая сборка той же даты не сошла за прежнюю
      const made = [films.made, details.made, films.text.length, details.text.length].join('|');
      const dates = (m) => m.slice(0, 21);
      if (old && dates(made) < dates(old)) throw new Error('filmdb: на сервере версия старше, чем в кэше');
      // не записалось (переполнено, запрещено) — ставим метку, записалось — снимаем
      const kept = (await write('films.json', films.text)) && (await write('details.json', details.text)) && (await write('meta', { made, checked: now(), ...mark }));
      guard.set('filmdb.try', kept ? 0 : now());
      return { films: films.text, details: details.text, made };
    };

    // не чаще раза в неделю, в фоне. Отметка заранее: другие вкладки не пойдут следом
    const refresh = async (meta) => {
      if (now() - meta.checked <= WEEK) return;
      await write('meta', { made: meta.made, checked: now() - WEEK + DAY });
      fetchBoth(meta.made).catch((e) => console.warn('[filmdb] не обновлено:', e));
    };

    // обновить базу, не дожидаясь недели: кэш от прежнего скрипта или на сервере дополнения новее. Не чаще раза в час
    let catching = null;
    const catchUp = () => catching || (catching = (async () => {
      const meta = await read('meta');
      if (!meta || !meta.made || now() - (meta.tried || 0) < HOUR) return null;
      await write('meta', { ...meta, tried: now() });
      try { return await fetchBoth(meta.made, { tried: now() }); } catch (e) { console.warn('[filmdb] не обновлено:', e); return null; }
    })().finally(() => { catching = null; }));
    // читалка дополнений (filmdb-plus.js) увидела на сервере сборку новее нашей
    rikiFilmDb.newer = async (date) => { const meta = await read('meta'); if (meta && meta.made && meta.made.slice(0, 10) < date) await catchUp(); };

    // тексты обоих файлов: из кэша или из сети
    let loading = null;
    const texts = () => loading || (loading = (async () => {
      const meta = await read('meta');
      if (meta && meta.made) {
        const films = await read('films.json'), details = await read('details.json');
        if (films && details) {
          // база без сериалов осталась от прежнего скрипта
          if (!films.includes('"shows":')) { const got = await catchUp(); if (got) return got; } else refresh(meta);
          return { films, details, made: meta.made };
        }
      }
      if (meta && meta.failed && now() - meta.failed < HOUR) throw new Error('filmdb: недавно не скачалось, повтор позже. ' + (meta.why || ''));
      const last = guard.get('filmdb.try'), blocked = Math.abs(now() - last) < DAY;
      // кэш не работает: метка ставится до скачивания, а если её некуда записать, не качаем вовсе
      if (!(await write('probe', now()))) {
        if (blocked || Number.isNaN(last) || !guard.set('filmdb.try', now())) throw new Error('filmdb: кэш не работает, чаще раза в сутки не качаем');
      } else if (blocked) throw new Error('filmdb: в прошлый раз не сохранилось, повтор через сутки');
      try { return await fetchBoth(null); } catch (e) { await write('meta', { failed: now(), why: String(e.message) }); throw e; }
    })().finally(() => { loading = null; }));

    return {
      base: BASE,   // откуда качать: тем же путём ходит «Карта кино» за своими файлами
      texts,
      // файлы в кэше не разобрались
      drop: () => write('meta', { failed: now() }),
      // «Повторить» по щелчку человека: забыть, что недавно не скачалось
      // метка вне IndexedDB снимается всегда: без кэша другой нет
      retry: async () => { guard.set('filmdb.try', 0); const m = await read('meta'); if (m && m.failed) await write('meta', { failed: 0 }); },
      // готовый ответ (по номеру фильма или 'wall') от той же базы, что лежит в кэше, или null. База сама не читается
      async result(key) {
        const meta = await read('meta');
        if (!meta || !meta.made) return null;
        refresh(meta);
        const r = await read(RESULT + key);
        return r && r.made === meta.made ? r : null;
      },
      // стена тем: одна, из очереди ответов по фильмам не вытесняется
      put: (key, made, r) => write(RESULT + key, { ...r, made }),
      async keep(kp, made, r) {
        const list = (await read('results')) || [], next = list.filter((x) => x !== kp);
        next.push(kp);
        while (next.length > KEEP) { try { await store.del(RESULT + next.shift()); } catch (e) { break; } }
        await write(RESULT + kp, { ...r, made });
        await write('results', next);
      },
    };
  };
