//! Читалка plus.json (подробные темы, награды, сценаристы/операторы/композиторы, сборы и бюджет, номера IMDb) и
//! feel.json («ощущения»: атмосферный, неожиданный финал…). Дополнение к filmdb.js, файлы делает tools/filmdb/plus.py.
//! Там, где данные показываются, подписать источники: plus.json — Wikidata, Википедия, OMDb.org (CC BY-SA 4.0),
//! feel.json — Tag Genome, GroupLens (CC BY-NC 3.0, только некоммерческое использование).
//! links.json (Wikipedia Clickstream, CC0; делает tools/filmdb/links.py) — к каким фильмам переходят читатели статьи.
//! facts.json (возраст по странам, первоисточник, пометки о содержимом; Wikidata и Données Québec, CC0) и
//! after-credits.json (сцены после титров; Википедия, CC BY-SA 4.0) тоже отдельные, делают tools/filmdb/facts.py и after_credits.py.
//! places.json (где снимали, Wikidata CC0) грузится отдельно, ему plus.json не нужен. Сериалы в plus.json лежат
//! отдельными списками shows и showsStrength; строка та же, что у фильма.
//! Скрипту нужны @grant GM_xmlhttpRequest и @connect raw.githubusercontent.com. Пока load() не вызван, ничего не грузится.
//! Данные недоверенные: всё проверяется, строки выводить только текстом.
  const rikiFilmPlus = (opt) => {
    const o = opt || {};
    const BASE = o.base || '__FILMDB__';
    const DAY = 864e5, WEEK = 7 * DAY, HOUR = 36e5;
    const now = o.now || (() => Date.now());
    const xhr = o.xhr || (typeof rikiXhr === 'function' ? rikiXhr : GM_xmlhttpRequest);
    const LIMIT = 16e6;
    const REV = 2;   // поднять, если файлы дополнились без новой даты made: кэш обновится сразу, а не через неделю

    /*@include idb.js*/
    const store = o.store || rikiIdb('riki-filmdb-plus');
    const read = async (k) => { try { return await store.get(k); } catch (e) { return undefined; } };
    const write = async (k, v) => { try { await store.set(k, v); return true; } catch (e) { console.warn('[filmdb+] кэш не записан:', e); return false; } };

    const download = (file) => new Promise((ok, fail) => {
      let req = null;
      const bad = (why) => fail(new Error(file + ': ' + why));
      req = xhr({
        method: 'GET', url: BASE + file, responseType: 'text', anonymous: true, timeout: 90000,
        onload: (r) => { if (r.status !== 200) bad('ответ ' + r.status); else if (!r.response || r.response.length > LIMIT) bad('размер'); else ok(r.response); },
        onprogress: (r) => { if (r.loaded > LIMIT * 2 && req) { req.abort(); bad('слишком большой'); } },
        onerror: () => bad('сеть'), ontimeout: () => bad('время вышло'), onabort: () => bad('прервано'),
      });
    });

    // ------------------------------------------------------------ разбор и проверка
    const need = (cond, what) => { if (!cond) throw new Error('filmdb+: ' + what); };
    const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
    const str = (x, max) => typeof x === 'string' && x.length <= max;
    const names = (x, max) => Array.isArray(x) && x.length <= max && x.every((s) => str(s, 120));

    // строка: [кп, темы, победы, номинации, imdb, сценаристы, операторы, композиторы, пометки, сборы, бюджет, название]; хвост нулей отрезан
    const parse = (text) => {
      const j = JSON.parse(text);
      need(j && j.v === 1, 'незнакомая версия');
      need(str(j.made, 10) && /^\d{4}-\d\d-\d\d$/.test(j.made) && names(j.kinds, 16) && names(j.awards, 30) && names(j.people, 100000)
        && Array.isArray(j.topics) && j.topics.length <= 5000
        && j.topics.every((t) => Array.isArray(t) && str(t[0], 120) && int(t[1], 0, j.kinds.length - 1))
        && Array.isArray(j.f) && j.f.length >= 1000 && j.f.length <= 100000, 'нет обязательных полей');
      const ids = (x, max) => x === 0 || (Array.isArray(x) && x.length <= 300 && x.every((i) => int(i, 0, max - 1)));
      const mask = (1 << j.awards.length) - 1;
      const num = (x, max) => x === undefined || int(x, 0, max);
      const by = new Map(), power = new Map(), shows = new Set();
      const extra = j.shows === undefined ? [] : j.shows;
      need(Array.isArray(extra) && extra.length <= 100000, 'негодный список сериалов');
      // s: по строке цифр 1–3 на фильм, в порядке его тем (сколько источников подтвердили связь)
      for (const [rows, strong, isShow] of [[j.f, j.s, false], [extra, j.showsStrength, true]]) {
        const s = Array.isArray(strong) && strong.length === rows.length ? strong : null;
        let good = 0;
        rows.forEach((r, n) => {
          if (Array.isArray(r) && int(r[0], 1, 2147483647) && ids(r[1] || 0, j.topics.length) && num(r[2], mask) && num(r[3], mask) && num(r[4], 999999999)
            && ids(r[5] || 0, j.people.length) && ids(r[6] || 0, j.people.length) && ids(r[7] || 0, j.people.length)
            && num(r[8], 255) && num(r[9], 1e8) && num(r[10], 1e8) && str(r[11] || '', 300)) {
            good++;
            by.set(r[0], r);
            if (isShow) shows.add(r[0]);
            if (s && typeof s[n] === 'string' && s[n].length === (r[1] || []).length && /^[1-3]*$/.test(s[n])) power.set(r[0], s[n]);
          }
        });
        need(good >= rows.length * 0.99, 'много негодных записей');
      }
      return { made: j.made, src: j.src, kinds: j.kinds, topics: j.topics, awards: j.awards, people: j.people, by, power, shows };
    };

    // places.json: { countries, places: [[название, номер страны | -1, широта, долгота]], f: { кп: [номера мест] } }
    const parsePlaces = (text) => {
      const j = JSON.parse(text);
      need(j && j.v === 1, 'незнакомая версия');
      need(str(j.made, 10) && names(j.countries, 1000) && Array.isArray(j.places) && j.places.length <= 100000 && j.f && typeof j.f === 'object', 'нет обязательных полей');
      const coord = (x, max) => x === undefined || (typeof x === 'number' && Math.abs(x) <= max);
      need(j.places.every((p) => Array.isArray(p) && str(p[0], 200) && int(p[1], -1, j.countries.length - 1) && coord(p[2], 90) && coord(p[3], 180)), 'негодные места');
      const by = new Map();
      let all = 0;
      for (const k of Object.keys(j.f)) {
        const a = j.f[k];
        all++;
        if (+k > 0 && Array.isArray(a) && a.length <= 64 && a.every((i) => int(i, 0, j.places.length - 1))) by.set(+k, a);
      }
      need(all >= 500 && all <= 200000 && by.size >= all * 0.99, 'много негодных записей');
      return { made: j.made, src: j.src, countries: j.countries, places: j.places, by };
    };

    // links.json: { f: { кп: [кп, вес, кп, вес, …] }, s: { кп: [кп той же серии] } }
    const parseLinks = (text) => {
      const j = JSON.parse(text);
      need(j && j.v === 1, 'незнакомая версия');
      need(str(j.made, 10) && j.f && typeof j.f === 'object' && j.s && typeof j.s === 'object', 'нет обязательных полей');
      const id = (x) => int(x, 1, 2147483647);
      const table = (from, check) => {
        const by = new Map();
        let all = 0;
        for (const k of Object.keys(from)) {
          const a = from[k];
          all++;
          if (+k > 0 && Array.isArray(a) && a.length <= 64 && check(a)) by.set(+k, a);
        }
        need(all <= 200000 && by.size >= all * 0.99, 'много негодных записей');
        return by;
      };
      const f = table(j.f, (a) => a.length % 2 === 0 && a.every((x, i) => (i % 2 ? int(x, 1, 1e6) : id(x))));
      need(f.size >= 500, 'связей подозрительно мало');
      return { made: j.made, src: j.src, f, s: table(j.s, (a) => a.every(id)) };
    };

    // строка feel.json: [кп, [тег, сила 1–3, тег, сила, …]]
    const parseFeel = (text) => {
      const j = JSON.parse(text);
      need(j && j.v === 1, 'незнакомая версия');
      need(str(j.made, 10) && names(j.tags, 500) && Array.isArray(j.f) && j.f.length >= 500 && j.f.length <= 100000, 'нет обязательных полей');
      const by = new Map();
      for (const r of j.f) {
        if (Array.isArray(r) && int(r[0], 1, 2147483647) && Array.isArray(r[1]) && r[1].length % 2 === 0 && r[1].length <= 2 * j.tags.length
          && r[1].every((x, i) => (i % 2 ? int(x, 1, 3) : int(x, 0, j.tags.length - 1)))) by.set(r[0], r[1]);
      }
      need(by.size >= j.f.length * 0.99, 'много негодных записей');
      return { made: j.made, src: j.src, tags: j.tags, by };
    };

    // facts.json: берём только возраст (a), первоисточник (src) и пометки Квебека (q); остальное не держим в памяти
    const AGE = { us: /^(G|PG|PG-13|R|NC-17)$/, gb: /^(U|PG|12A?|15|18)$/, de: /^(0|6|12|16|18)$/, ru: /^(0|6|12|16|18)\+$/,
      fr: /^(0|12|16|18)$/, nl: /^(0|6|9|12|14|16|18)$/, jp: /^(G|PG12|R15\+|R18\+)$/, se: /^(0|7|11|12|15|16)$/, hu: /^(0|12|16|18)$/ };
    const parseFacts = (text) => {
      const j = JSON.parse(text);
      need(j && j.v === 1, 'незнакомая версия');
      need(str(j.made, 10) && names(j.names, 200000) && names(j.kinds, 100) && names(j.flags, 100) && j.f && typeof j.f === 'object', 'нет обязательных полей');
      const obj = (x) => x && typeof x === 'object' && !Array.isArray(x);
      const ageOk = (a) => a === undefined || (obj(a) && Object.entries(a).every(([c, v]) => Object.prototype.hasOwnProperty.call(AGE, c) && typeof v === 'string' && AGE[c].test(v)));
      const srcOk = (a) => a === undefined || (Array.isArray(a) && a.length <= 8 && a.every((s) => Array.isArray(s) && int(s[0], -1, j.kinds.length - 1)
        && str(s[1], 300) && Array.isArray(s[2]) && s[2].length <= 20 && s[2].every((i) => int(i, 0, j.names.length - 1))));
      const qOk = (q) => q === undefined || (Array.isArray(q) && Array.isArray(q[1]) && q[1].length <= 16 && q[1].every((i) => int(i, 0, j.flags.length - 1)));
      const by = new Map();
      let all = 0;
      for (const k of Object.keys(j.f)) {
        const r = j.f[k];
        all++;
        if (+k > 0 && obj(r) && ageOk(r.a) && srcOk(r.src) && qOk(r.q) && (r.a || r.src || r.q)) by.set(+k, [r.a, r.src, r.q && r.q[1]]);
      }
      // записи без наших полей (только студия, «Оскар»…) не ошибка
      need(all >= 1000 && all <= 200000 && by.size >= all * 0.5, 'много негодных записей');
      return { made: j.made, src: j.src, names: j.names, kinds: j.kinds, flags: j.flags, by };
    };

    // after-credits.json: { f: { кп: 0–3 } } — сцена есть; число говорит где, нам это не нужно
    const parseScenes = (text) => {
      const j = JSON.parse(text);
      need(j && j.v === 1, 'незнакомая версия');
      need(str(j.made, 10) && j.f && typeof j.f === 'object', 'нет обязательных полей');
      const all = Object.entries(j.f), good = all.filter(([k, v]) => +k > 0 && int(v, 0, 3));
      need(all.length >= 100 && all.length <= 100000 && good.length >= all.length * 0.99, 'много негодных записей');
      return { made: j.made, src: j.src, by: new Set(good.map(([k]) => +k)) };
    };

    // episodes-NN.json: часть = номер КП % parts; записи сериала проверяются, когда его спросили
    const parseEpisodes = (text) => {
      const j = JSON.parse(text);
      need(j && j.v === 1, 'незнакомая версия');
      need(str(j.made, 10) && int(j.parts, 1, 100) && j.s && typeof j.s === 'object', 'нет обязательных полей');
      return { made: j.made, src: j.src, parts: j.parts, s: j.s };
    };
    const episodeParts = new Map();   // номер части -> разобранная
    const episodePart = async (i) => {
      let part = episodeParts.get(i);
      if (!part) {
        part = await open('episodes-' + String(i).padStart(2, '0') + '.json', parseEpisodes);
        if (part) episodeParts.set(i, part);
      }
      return part;
    };
    /** { id: номер TVmaze, seasons: Map(сезон -> [[серия, ГГГГММДД|0, оценка×10|0, название]]) } или null. */
    const episodesOf = async (kp) => {
      try {
        // число частей знает любая часть: спрашиваем нулевую
        let part = await episodePart(0);
        if (part && kp % part.parts) {
          const parts = part.parts;
          part = await episodePart(kp % parts);
          if (part && part.parts !== parts) return null;
        }
        const show = part && part.s[kp];
        if (!Array.isArray(show) || !int(show[0], 1, 1e9) || !show[1] || typeof show[1] !== 'object') return null;
        let left = 5000;
        const row = (r) => Array.isArray(r) && int(r[0], 1, 10000) && int(r[1], 0, 99999999) && int(r[2], 0, 100) && str(r[3], 200) && left-- > 0;
        const seasons = new Map();
        for (const [key, rows] of Object.entries(show[1])) {
          const n = +key, good = int(n, 1, 2100) && Array.isArray(rows) ? rows.filter(row) : [];
          if (good.length) seasons.set(n, good.sort((a, b) => a[0] - b[0]));
        }
        return seasons.size ? { id: show[0], seasons: new Map([...seasons].sort((a, b) => a[0] - b[0])) } : null;
      } catch (e) { console.warn('[filmdb+]', e); return null; }
    };

    // ------------------------------------------------------------ загрузка
    let data = null, feel = null, spots = null, web = null, facts = null, scenes = null, topicIndex = null;
    const facetCache = new Map();
    const pending = {}, states = { 'plus.json': 'idle', 'feel.json': 'idle', 'places.json': 'idle', 'links.json': 'idle', 'facts.json': 'idle', 'after-credits.json': 'idle' };

    const fetchNew = async (file, check, old) => {
      const raw = await download(file);
      const value = check(raw);
      need(!old || value.made >= old.made, 'на сервере версия старше, чем в кэше');
      await write(file, { data: raw, made: value.made, checked: now(), rev: REV });
      return value;
    };

    const open = async (file, check, baseMade) => {
      const rec = await read(file);
      let value = null;
      if (rec && rec.data) { try { value = check(rec.data); } catch (e) { console.warn('[filmdb+] кэш негоден:', e); } }
      // в кэше та же сборка, что у основной базы, или новее (тогда отстала база): раз в неделю проверить в фоне
      if (value && rec.rev === REV && (!baseMade || value.made >= baseMade)) {
        if (now() - rec.checked > WEEK) {
          await write(file, Object.assign({}, rec, { checked: now() - WEEK + DAY }));
          fetchNew(file, check, value).catch((e) => console.warn('[filmdb+] не обновлено:', e));
        }
        return value;
      }
      // прежняя сборка, прежний REV или пусто: качаем, но не чаще раза в час
      if (rec && rec.tried && now() - rec.tried < HOUR) return value;
      // метка часа ставится только после неудачи: закрытая посреди загрузки вкладка ею не считается
      try {
        const got = await fetchNew(file, check, value);
        // на сервере всё ещё прежняя сборка
        if (baseMade && got.made < baseMade) await write(file, Object.assign({}, await read(file), { tried: now() }));
        return got;
      } catch (e) {
        await write(file, Object.assign({}, rec, { tried: now() }));
        if (value) return value;
        throw e;
      }
    };

    const loadFile = (file, check, have, keep, baseMade) => {
      if (have() && (!baseMade || have().made === baseMade)) return Promise.resolve(true);
      if (pending[file]) return pending[file].then(() => loadFile(file, check, have, keep, baseMade));
      states[file] = 'loading';
      pending[file] = open(file, check, baseMade).then((v) => {
        if (!v || (baseMade && v.made !== baseMade)) {
          // обновить основную базу (filmdb.js); ответа не ждём
          if (v && v.made > baseMade && typeof rikiFilmDb === 'function' && rikiFilmDb.newer) rikiFilmDb.newer(v.made).catch((e) => console.warn('[filmdb+]', e));
          states[file] = 'mismatch';
          return false;
        }
        keep(v); facetCache.clear(); topicIndex = null; states[file] = 'ready'; return true;
      }, (e) => { console.warn('[filmdb+]', e); states[file] = 'error'; return false; }).finally(() => { pending[file] = null; });
      return pending[file];
    };

    /** baseMade: дата films.json (db.made.films). Файл от другой сборки не используется, load() вернёт false. */
    const load = (baseMade) => loadFile('plus.json', parse, () => data, (v) => { data = v; }, baseMade);
    /** «Ощущения» грузятся отдельно: у них своя, некоммерческая лицензия. Нужен и load(). */
    const loadFeel = (baseMade) => loadFile('feel.json', parseFeel, () => feel, (v) => { feel = v; }, baseMade);
    const loadPlaces = (baseMade) => loadFile('places.json', parsePlaces, () => spots, (v) => { spots = v; }, baseMade);
    const loadLinks = (baseMade) => loadFile('links.json', parseLinks, () => web, (v) => { web = v; }, baseMade);
    const loadFacts = (baseMade) => loadFile('facts.json', parseFacts, () => facts, (v) => { facts = v; }, baseMade);
    const loadScenes = (baseMade) => loadFile('after-credits.json', parseScenes, () => scenes, (v) => { scenes = v; }, baseMade);

    // ------------------------------------------------------------ ответы
    const bits = (mask) => data.awards.filter((_, i) => mask & (1 << i));
    const who = (a) => (a || []).map ? (a || []).map((i) => data.people[i]) : [];

    const feelOf = (kp) => {
      const a = feel && feel.by.get(+kp), out = [];
      if (a) for (let i = 0; i < a.length; i += 2) out.push({ name: feel.tags[a[i]], power: a[i + 1] });
      return out.sort((x, y) => y.power - x.power);
    };

    const powerAt = (kp, n) => { const s = data.power.get(kp); return s ? +s[n] : 1; };
    /** Сила связи фильма с темой: 0 — темы у фильма нет, 1–3. Для сортировки: сначала сильные, потом по известности. */
    const strength = (kp, name) => {
      const r = data && data.by.get(+kp);
      const n = r && r[1] ? r[1].indexOf(topicId(name)) : -1;
      return n < 0 ? 0 : powerAt(r[0], n);
    };

    const of = (kp) => {
      const r = data && data.by.get(+kp);
      if (!r) return null;
      const [, topics, wins, noms, imdb, writers, camera, composers, flags, box, budget, ru] = r;
      return {
        // power 1–3: сколько источников подтвердили; в порядке убывания
        topics: (topics || []).map((i, n) => ({ name: data.topics[i][0], kind: data.kinds[data.topics[i][1]], power: powerAt(r[0], n) }))
          .sort((a, b) => b.power - a.power),
        won: bits(wins || 0), nominated: bits(noms || 0),
        imdb: imdb ? 'tt' + String(imdb).padStart(7, '0') : '',
        writers: who(writers || []), camera: who(camera || []), composers: who(composers || []),
        bw: !!(flags & 1), silent: !!(flags & 2),
        box: (box || 0) * 1000, budget: (budget || 0) * 1000,   // доллары США, 0 = неизвестно
        ru: ru || '',   // русское название, если в основной базе его нет
        feel: feelOf(kp),   // пусто, пока не было loadFeel()
      };
    };

    /** Где снимали: [{ name, country, lat, lon }], координат может не быть (null). Пусто, пока не было loadPlaces(). */
    const places = (kp) => ((spots && spots.by.get(+kp)) || []).map((i) => {
      const [name, c, lat, lon] = spots.places[i];
      return { name, country: c < 0 ? '' : spots.countries[c], lat: lat === undefined ? null : lat, lon: lon === undefined ? null : lon };
    });

    /** Куда переходят читатели статьи о фильме: [{ kp, weight }] по убыванию веса. Пусто, пока не было loadLinks(). */
    const linked = (kp) => {
      const a = (web && web.f.get(+kp)) || [], out = [];
      for (let i = 0; i < a.length; i += 2) out.push({ kp: a[i], weight: a[i + 1] });
      return out.sort((x, y) => y.weight - x.weight);
    };
    /** Очевидные соседи из тех же переходов: та же серия, франшиза, продолжение, экранизация того же. */
    const sequels = (kp) => ((web && web.s.get(+kp)) || []).slice();

    /** [{ type: 'topic' | 'award' | 'flag' | 'feel', kind, name, n }] по убыванию числа фильмов внутри вида.
     * of: 'film' (по умолчанию), 'series' или 'all' — что считать. */
    const facets = (of = 'film') => {
      if (!data) return [];
      const copy = () => facetCache.get(of).map((x) => Object.assign({}, x));
      if (facetCache.has(of)) return copy();
      const topic = data.topics.map(() => 0), won = data.awards.map(() => 0), any = data.awards.map(() => 0);
      let bw = 0, silent = 0;
      for (const r of data.by.values()) {
        if (of !== 'all' && data.shows.has(r[0]) !== (of === 'series')) continue;
        for (const i of r[1] || []) topic[i]++;
        const w = r[2] || 0, a = w | (r[3] || 0);
        for (let i = 0; i < data.awards.length; i++) { if (w & (1 << i)) won[i]++; if (a & (1 << i)) any[i]++; }
        if (r[8] & 1) bw++;
        if (r[8] & 2) silent++;
      }
      const out = data.topics.map((t, i) => ({ type: 'topic', kind: data.kinds[t[1]], name: t[0], n: topic[i] }))
        .filter((x) => x.n).sort((a, b) => data.kinds.indexOf(a.kind) - data.kinds.indexOf(b.kind) || b.n - a.n);
      data.awards.forEach((name, i) => out.push({ type: 'award', kind: 'награды', name, n: any[i], won: won[i] }));
      out.push({ type: 'flag', kind: 'особенность', name: 'bw', n: bw }, { type: 'flag', kind: 'особенность', name: 'silent', n: silent });
      if (feel) {
        const n = feel.tags.map(() => 0);
        // «ощущения» есть только у фильмов
        if (of !== 'series') for (const a of feel.by.values()) for (let i = 0; i < a.length; i += 2) n[a[i]]++;
        out.push(...feel.tags.map((name, i) => ({ type: 'feel', kind: 'ощущение', name, n: n[i] })).filter((x) => x.n).sort((a, b) => b.n - a.n));
      }
      facetCache.set(of, out);
      return copy();
    };

    const topicId = (name) => {
      if (!topicIndex) topicIndex = new Map(data.topics.map((t, i) => [t[0], i]));
      const i = topicIndex.get(name);
      return i === undefined ? -1 : i;
    };
    const inRange = (v, range) => !range || (v > 0 && v >= (range[0] || 0) * 1 && v <= (range[1] == null ? Infinity : range[1]));

    /**
     * Условия (все должны выполняться):
     *  all: [темы] — все; any: [темы] — хотя бы одна; none: [темы] — ни одной;
     *  strength: 1–3 — для all и any связь не слабее этой;
     *  award: название или [названия] — любая из них; won: true — только победы;
     *  person: имя сценариста, оператора или композитора; bw, silent: true/false;
     *  box, budget: [от, до] в долларах (фильм без суммы не проходит);
     *  place: название места или страны съёмок (после loadPlaces());
     *  feel: название или [названия] — все из них (после loadFeel()); power: 1–3 — не слабее этой силы.
     */
    const match = (kp, q) => {
      const r = data && data.by.get(+kp);
      if (!r) return false;
      const c = q || {}, topics = r[1] || [];
      const has = (name) => topics.includes(topicId(name));
      const hasStrong = c.strength > 1 ? (name) => strength(r[0], name) >= c.strength : has;
      if (c.all && !c.all.every(hasStrong)) return false;
      if (c.any && c.any.length && !c.any.some(hasStrong)) return false;
      if (c.none && c.none.some(has)) return false;
      if (c.award) {
        const have = c.won ? r[2] || 0 : (r[2] || 0) | (r[3] || 0);
        if (![].concat(c.award).some((n) => { const i = data.awards.indexOf(n); return i >= 0 && have & (1 << i); })) return false;
      }
      if (c.person && ![r[5], r[6], r[7]].some((a) => a && a.some((i) => data.people[i] === c.person))) return false;
      if (c.bw !== undefined && !!(r[8] & 1) !== c.bw) return false;
      if (c.silent !== undefined && !!(r[8] & 2) !== c.silent) return false;
      if (c.place && !places(r[0]).some((p) => p.name === c.place || p.country === c.place)) return false;
      if (c.feel && c.feel.length) {
        const have = feelOf(r[0]);
        if (![].concat(c.feel).every((name) => have.some((x) => x.name === name && x.power >= (c.power || 1)))) return false;
      }
      return inRange((r[9] || 0) * 1000, c.box) && inRange((r[10] || 0) * 1000, c.budget);
    };

    // одно число возраста: российское, а без него медиана числовых стран (у чётного числа — старшая из двух средних)
    const ageNumber = (a) => {
      if (a.ru) return parseInt(a.ru, 10);
      const list = ['de', 'fr', 'nl', 'se', 'hu', 'gb'].map((c) => a[c]).filter((v) => /^\d+A?$/.test(v || '')).map((v) => parseInt(v, 10)).sort((x, y) => x - y);
      return list.length ? list[list.length >> 1] : null;
    };
    // о чём стоит предупреждать; пометки «для детей» и «не для маленьких детей» сюда не входят
    const CAUTION = ['насилие', 'ужасы', 'грубый язык', 'эротика', 'откровенный секс'];
    /** { age: число | null, ages: { страна: строка }, sources: [{ kind, title, authors }], caution: [пометки] | null (нет данных) }.
     * Пусто (null), пока не было loadFacts() или о фильме ничего нет. */
    const factsOf = (kp) => {
      const r = facts && facts.by.get(+kp);
      if (!r) return null;
      const [a, src, q] = r;
      const flags = q && q.map((i) => facts.flags[i]);
      return {
        age: a ? ageNumber(a) : null,
        ages: Object.assign({}, a),
        sources: (src || []).map(([k, title, who]) => ({ kind: k < 0 ? '' : facts.kinds[k], title, authors: who.map((i) => facts.names[i]) }))
          .filter((s) => s.title || s.authors.length),
        caution: flags ? CAUTION.filter((f) => flags.includes(f)) : null,
      };
    };
    /** Есть ли сцена в титрах или после них. */
    const hasScene = (kp) => !!(scenes && scenes.by.has(+kp));

    /** [[номер КП, номер IMDb числом]] для imdb-layer.js. */
    const imdbIds = () => (data ? [...data.by.values()].filter((r) => r[4]).map((r) => [r[0], r[4]]) : []);

    const release = () => {
      data = feel = spots = web = facts = scenes = topicIndex = null;
      facetCache.clear();
      for (const k of Object.keys(states)) states[k] = 'idle';
    };

    return {
      load, loadFeel, loadPlaces, loadLinks, loadFacts, loadScenes, episodesOf, factsOf,hasScene, of, places, linked, sequels, facets, match, strength, imdbIds, release,
      get state() { return states['plus.json']; },
      get feelState() { return states['feel.json']; },
      get placesState() { return states['places.json']; },
      get linksState() { return states['links.json']; },
      get feelSrc() { return feel ? feel.src : null; },
      get made() { return data ? data.made : null; },
      get src() { return data ? data.src : null; },
      get awards() { return data ? data.awards.slice() : []; },
    };
  };
