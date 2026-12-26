//! Читалка plus.json (подробные темы, награды, сценаристы/операторы/композиторы, сборы и бюджет, номера IMDb) и
//! feel.json («ощущения»: атмосферный, неожиданный финал…). Дополнение к filmdb.js, файлы делает tools/filmdb/plus.py.
//! Там, где данные показываются, подписать источники: plus.json — Wikidata, Википедия, OMDb.org (CC BY-SA 4.0),
//! feel.json — Tag Genome, GroupLens (CC BY-NC 3.0, только некоммерческое использование).
//! Скрипту нужны @grant GM_xmlhttpRequest и @connect raw.githubusercontent.com. Пока load() не вызван, ничего не грузится.
//! Данные недоверенные: всё проверяется, строки выводить только текстом.
  const rikiFilmPlus = (opt) => {
    const o = opt || {};
    const BASE = o.base || '__FILMDB__';
    const DAY = 864e5, WEEK = 7 * DAY, HOUR = 36e5;
    const now = o.now || (() => Date.now());
    const xhr = o.xhr || (typeof rikiXhr === 'function' ? rikiXhr : GM_xmlhttpRequest);
    const LIMIT = 16e6;

    const idbStore = () => {
      let open = null;
      const db = () => open || (open = new Promise((ok, fail) => {
        const r = indexedDB.open('riki-filmdb-plus', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('files');
        r.onsuccess = () => ok(r.result);
        r.onerror = () => { open = null; fail(r.error); };
      }));
      const run = (mode, f) => db().then((d) => new Promise((ok, fail) => {
        const t = d.transaction('files', mode), r = f(t.objectStore('files'));
        t.oncomplete = () => ok(r.result);
        t.onerror = t.onabort = () => fail(t.error);
      }));
      return { get: (k) => run('readonly', (s) => s.get(k)), set: (k, v) => run('readwrite', (s) => s.put(v, k)) };
    };
    const store = o.store || idbStore();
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
      // s: по строке цифр 1–3 на фильм, в порядке его тем (сколько источников подтвердили связь)
      const s = Array.isArray(j.s) && j.s.length === j.f.length ? j.s : null;
      const by = new Map(), power = new Map();
      j.f.forEach((r, n) => {
        if (Array.isArray(r) && int(r[0], 1, 2147483647) && ids(r[1] || 0, j.topics.length) && num(r[2], mask) && num(r[3], mask) && num(r[4], 999999999)
          && ids(r[5] || 0, j.people.length) && ids(r[6] || 0, j.people.length) && ids(r[7] || 0, j.people.length)
          && num(r[8], 255) && num(r[9], 1e8) && num(r[10], 1e8) && str(r[11] || '', 300)) {
          by.set(r[0], r);
          if (s && typeof s[n] === 'string' && s[n].length === (r[1] || []).length && /^[1-3]*$/.test(s[n])) power.set(r[0], s[n]);
        }
      });
      need(by.size >= j.f.length * 0.99, 'много негодных записей');
      return { made: j.made, src: j.src, kinds: j.kinds, topics: j.topics, awards: j.awards, people: j.people, by, power };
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

    // ------------------------------------------------------------ загрузка
    let data = null, feel = null, facetCache = null, topicIndex = null;
    const pending = {}, states = { 'plus.json': 'idle', 'feel.json': 'idle' };

    const fetchNew = async (file, check, old) => {
      const raw = await download(file);
      const value = check(raw);
      need(!old || value.made >= old.made, 'на сервере версия старше, чем в кэше');
      await write(file, { data: raw, made: value.made, checked: now() });
      return value;
    };

    const open = async (file, check, baseMade) => {
      const rec = await read(file);
      let value = null;
      if (rec && rec.data) { try { value = check(rec.data); } catch (e) { console.warn('[filmdb+] кэш негоден:', e); } }
      // в кэше та же сборка, что у основной базы: раз в неделю проверить в фоне
      if (value && (!baseMade || value.made === baseMade)) {
        if (now() - rec.checked > WEEK) {
          await write(file, { data: rec.data, made: rec.made, checked: now() - WEEK + DAY });
          fetchNew(file, check, value).catch((e) => console.warn('[filmdb+] не обновлено:', e));
        }
        return value;
      }
      // другая сборка или пусто: качаем, но не чаще раза в час
      if (rec && rec.tried && now() - rec.tried < HOUR) return value;
      // метка часа ставится только после ошибки: закрытая посреди загрузки вкладка ошибкой не считается
      try { return await fetchNew(file, check, value); } catch (e) {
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
        if (!v || (baseMade && v.made !== baseMade)) { states[file] = 'mismatch'; return false; }
        keep(v); facetCache = topicIndex = null; states[file] = 'ready'; return true;
      }, (e) => { console.warn('[filmdb+]', e); states[file] = 'error'; return false; }).finally(() => { pending[file] = null; });
      return pending[file];
    };

    /** baseMade: дата films.json (db.made.films). Файл от другой сборки не используется, load() вернёт false. */
    const load = (baseMade) => loadFile('plus.json', parse, () => data, (v) => { data = v; }, baseMade);
    /** «Ощущения» грузятся отдельно: у них своя, некоммерческая лицензия. Нужен и load(). */
    const loadFeel = (baseMade) => loadFile('feel.json', parseFeel, () => feel, (v) => { feel = v; }, baseMade);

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

    /** [{ type: 'topic' | 'award' | 'flag' | 'feel', kind, name, n }] по убыванию числа фильмов внутри вида. */
    const facets = () => {
      if (!data) return [];
      if (facetCache) return facetCache.map((x) => Object.assign({}, x));
      const topic = data.topics.map(() => 0), won = data.awards.map(() => 0), any = data.awards.map(() => 0);
      let bw = 0, silent = 0;
      for (const r of data.by.values()) {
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
        for (const a of feel.by.values()) for (let i = 0; i < a.length; i += 2) n[a[i]]++;
        out.push(...feel.tags.map((name, i) => ({ type: 'feel', kind: 'ощущение', name, n: n[i] })).filter((x) => x.n).sort((a, b) => b.n - a.n));
      }
      facetCache = out;
      return facets();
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
      if (c.feel && c.feel.length) {
        const have = feelOf(r[0]);
        if (![].concat(c.feel).every((name) => have.some((x) => x.name === name && x.power >= (c.power || 1)))) return false;
      }
      return inRange((r[9] || 0) * 1000, c.box) && inRange((r[10] || 0) * 1000, c.budget);
    };

    /** [[номер КП, номер IMDb числом]] для imdb-layer.js. */
    const imdbIds = () => (data ? [...data.by.values()].filter((r) => r[4]).map((r) => [r[0], r[4]]) : []);

    const release = () => { data = feel = facetCache = topicIndex = null; states['plus.json'] = states['feel.json'] = 'idle'; };

    return {
      load, loadFeel, of, facets, match, strength, imdbIds, release,
      get state() { return states['plus.json']; },
      get feelState() { return states['feel.json']; },
      get feelSrc() { return feel ? feel.src : null; },
      get made() { return data ? data.made : null; },
      get src() { return data ? data.src : null; },
      get awards() { return data ? data.awards.slice() : []; },
    };
  };
