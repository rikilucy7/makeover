//! Оценки IMDb для фильмов базы. Только личное некоммерческое использование (условия IMDb): файл каждый качает себе сам
//! прямо с IMDb, ни он, ни выжимка из него не входят ни в репозиторий, ни в открытую базу. Где оценки видны, показывать IMDB_CREDIT.
//! Скрипту нужны @grant GM_xmlhttpRequest и @connect datasets.imdbws.com (и этот адрес в limit_xhr, если он стоит).
//! Сам ничего не качает: только по load(). Номера фильмов даёт вызывающий: rikiImdbLayer({ ids: () => plus.imdbIds() }).
  const IMDB_CREDIT = 'Information courtesy of IMDb (https://www.imdb.com). Used with permission.';

  const rikiImdbLayer = (opt) => {
    const o = opt || {};
    const URL_ = o.url || 'https://datasets.imdbws.com/title.ratings.tsv.gz';
    const DAY = 864e5, FRESH = 14 * DAY, HOUR = 36e5;
    const now = o.now || (() => Date.now());
    const xhr = o.xhr || (typeof rikiXhr === 'function' ? rikiXhr : GM_xmlhttpRequest);
    const limits = Object.assign({ packed: 40e6, unpacked: 200e6, line: 100, rows: 500000 }, o.limits);

    const idbStore = () => {
      let open = null;
      const db = () => open || (open = new Promise((ok, fail) => {
        const r = indexedDB.open('riki-imdb', 1);
        r.onupgradeneeded = () => r.result.createObjectStore('files');
        r.onsuccess = () => ok(r.result);
        r.onerror = () => { open = null; fail(r.error); };
      }));
      const run = (mode, f) => db().then((d) => new Promise((ok, fail) => {
        const t = d.transaction('files', mode), r = f(t.objectStore('files'));
        t.oncomplete = () => ok(r.result);
        t.onerror = t.onabort = () => fail(t.error);
      }));
      return {
        get: (k) => run('readonly', (s) => s.get(k)), set: (k, v) => run('readwrite', (s) => s.put(v, k)),
        del: (k) => run('readwrite', (s) => s.delete(k)),
      };
    };
    const store = o.store || idbStore();

    // Разбор: выполняется в Worker (функция переносится туда текстом), поэтому ни на что снаружи не ссылается.
    // ids: Uint32Array [кп, imdb, кп, imdb, ...]; ответ: три массива по найденным фильмам.
    const parseRatings = async (buf, ids, lim) => {
      const want = new Map();
      for (let i = 0; i < ids.length; i += 2) {
        const a = want.get(ids[i + 1]);
        if (a) a.push(ids[i]); else want.set(ids[i + 1], [ids[i]]);
      }
      const reader = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip')).pipeThrough(new TextDecoderStream()).getReader();
      const kp = [], rate = [], votes = [];
      let tail = '', size = 0, rows = 0, head = false, bad = 0;
      const line = (s) => {
        if (!head) {
          if (s !== 'tconst\taverageRating\tnumVotes') throw new Error('не тот файл');
          head = true;
          return;
        }
        rows++;
        const m = s.length <= lim.line && /^tt(\d{7,9})\t(\d{1,2}(?:\.\d)?)\t(\d{1,9})$/.exec(s);
        if (!m || +m[2] < 1 || +m[2] > 10) { bad++; return; }
        const list = want.get(+m[1]);
        if (list) for (const k of list) { kp.push(k); rate.push(Math.round(+m[2] * 10)); votes.push(+m[3]); }
      };
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > lim.unpacked) { await reader.cancel(); throw new Error('слишком большой'); }
        const parts = (tail + value).split('\n');
        tail = parts.pop();
        if (tail.length > lim.line) throw new Error('слишком длинная строка');
        parts.forEach(line);
      }
      if (tail) line(tail);
      if (rows < lim.rows || bad > rows / 100) throw new Error('файл неполный или испорчен: строк ' + rows + ', негодных ' + bad);
      return { kp: Uint32Array.from(kp), rate: Uint8Array.from(rate), votes: Uint32Array.from(votes) };
    };

    // Worker может быть запрещён правилами страницы: тогда разбор идёт здесь же (кусками, поток не встаёт надолго)
    const inWorker = (buf, ids) => new Promise((ok, fail) => {
      let w, url;
      try {
        url = URL.createObjectURL(new Blob(['const parse = ' + parseRatings.toString()
          + ';\nonmessage = (e) => parse(e.data.buf, e.data.ids, e.data.lim).then((r) => postMessage({ r }), (x) => postMessage({ x: String(x.message || x) }));'],
        { type: 'text/javascript' }));
        w = new Worker(url);
      } catch (e) { if (url) URL.revokeObjectURL(url); ok(null); return; }
      const end = () => { w.terminate(); URL.revokeObjectURL(url); clearTimeout(timer); };
      const timer = setTimeout(() => { end(); fail(new Error('разбор завис')); }, 60000);
      w.onmessage = (e) => { end(); if (e.data.r) ok(e.data.r); else fail(new Error(e.data.x)); };
      w.onerror = (e) => { e.preventDefault(); end(); ok(null); };
      w.postMessage({ buf, ids, lim: limits });
    });
    const parse = async (buf, ids) => (typeof Worker === 'function' && await inWorker(buf, ids)) || parseRatings(buf, ids, limits);

    const download = () => new Promise((ok, fail) => {
      let req = null;
      const bad = (why) => fail(new Error('IMDb: ' + why));
      req = xhr({
        method: 'GET', url: URL_, responseType: 'arraybuffer', anonymous: true, timeout: 180000,
        onload: (r) => {
          const n = r.response ? r.response.byteLength : 0;
          if (r.status !== 200) bad('ответ ' + r.status); else if (!n || n > limits.packed) bad('размер ' + n); else ok(r.response);
        },
        onprogress: (r) => { if (r.loaded > limits.packed && req) { req.abort(); bad('слишком большой'); } },
        onerror: () => bad('сеть'), ontimeout: () => bad('время вышло'), onabort: () => bad('прервано'),
      });
    });

    let by = null, pending = null, state = 'idle', checked = 0, full = false;

    const use = (rec) => {
      const m = new Map();
      for (let i = 0; i < rec.kp.length; i++) m.set(rec.kp[i], [rec.rate[i], rec.votes[i]]);
      by = m;
      checked = rec.at;
    };
    const valid = (rec) => rec && rec.kp instanceof Uint32Array && rec.rate instanceof Uint8Array && rec.votes instanceof Uint32Array
      && rec.kp.length === rec.rate.length && rec.kp.length === rec.votes.length && Number.isFinite(rec.at);

    const run = async () => {
      let rec;
      try { rec = await store.get('ratings'); } catch (e) { rec = undefined; }
      if (valid(rec)) {
        use(rec);
        if (now() - rec.at < FRESH) return true;
      }
      // неудачная попытка не повторяется чаще раза в час; без рабочего кэша не качаем вовсе
      let tried;
      try { tried = await store.get('tried'); await store.set('probe', now()); } catch (e) {
        console.warn('[imdb] кэш не работает, не качаем:', e);
        return !!by;
      }
      if (tried && now() - tried < HOUR) return !!by;
      let fresh;
      try {
        const list = (await o.ids()) || [];
        if (!list.length) throw new Error('нет номеров IMDb: сначала plus.load()');
        const ids = new Uint32Array(list.length * 2);
        list.forEach(([k, t], i) => { ids[2 * i] = k; ids[2 * i + 1] = t; });
        const res = await parse(await download(), ids);
        if (res.kp.length < list.length / 2) throw new Error('совпадений слишком мало: ' + res.kp.length);
        fresh = { at: now(), kp: res.kp, rate: res.rate, votes: res.votes };
      } catch (e) {
        // метка часа — только после ошибки: закрытая посреди загрузки вкладка ею не считается
        try { await store.set('tried', now()); } catch (x) { /* кэш переполнен */ }
        throw e;
      }
      use(fresh);
      // не записалось или не читается обратно — вызывающий узнает по full и не будет включать настройку и качать сам
      full = false;
      try {
        await store.set('ratings', fresh);
        if (!valid(await store.get('ratings'))) throw new Error('записанное не читается');
        await store.del('tried');
      } catch (e) { full = true; console.warn('[imdb] кэш не записан:', e); }
      return true;
    };

    /** true, когда оценки есть (пусть и старые, если обновить не вышло). */
    const load = () => {
      if (by && now() - checked < FRESH) return Promise.resolve(true);
      if (pending) return pending;
      state = 'loading';
      pending = run().then((ok) => { state = ok ? 'ready' : 'error'; return ok; },
        (e) => { console.warn('[imdb]', e); state = by ? 'ready' : 'error'; return !!by; }).finally(() => { pending = null; });
      return pending;
    };

    const get = (kp) => {
      const r = by && by.get(+kp);
      return r ? { rate: r[0] / 10, votes: r[1] } : null;
    };

    const clear = async () => {
      if (pending) await pending;
      by = null; checked = 0; state = 'idle';
      try { await store.del('ratings'); await store.del('tried'); } catch (e) { console.warn('[imdb] кэш не очищен:', e); }
    };

    return { load, get, clear, credit: IMDB_CREDIT, get state() { return state; }, get size() { return by ? by.size : 0; }, get full() { return full; }, get updated() { return checked; } };
  };
