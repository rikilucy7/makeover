//! Дополнения к базе со стороны страницы: plus.json, feel.json, places.json, links.json, facts.json, after-credits.json (читалка filmdb-plus.js) и оценки IMDb
//! (imdb-layer.js).
//! Стоит перед films.js: тот берёт отсюда тексты для расчёта и метку готовых ответов.
//! Качает по запросу раздела «База фильмов» (а факты и сцены после титров — и по странице фильма); «Похожим» на странице
//! фильма достаётся лишь уже скачанное.
//! Оценки IMDb — только после кнопки в разделе (настройка imdb), дальше обновляются раз в две недели.
const extras = (() => {
  const WAIT = 12000, RATE_WAIT = 6000;
  const idb = (name) => {
    let open = null;
    const db = () => open || (open = new Promise((ok, fail) => {
      const r = indexedDB.open(name, 1);
      r.onupgradeneeded = () => r.result.createObjectStore('files');
      r.onsuccess = () => ok(r.result);
      r.onerror = () => { open = null; fail(r.error); };
    }));
    const run = (mode, f) => db().then((d) => new Promise((ok, fail) => {
      const t = d.transaction('files', mode), r = f(t.objectStore('files'));
      t.oncomplete = () => ok(r.result);
      t.onerror = t.onabort = () => fail(t.error);
    }));
    return { get: (k) => run('readonly', (s) => s.get(k)), set: (k, v) => run('readwrite', (s) => s.put(v, k)), del: (k) => run('readwrite', (s) => s.delete(k)) };
  };
  // те же базы IndexedDB, что читалки открыли бы сами: нам нужны их сырые записи
  const files = idb('riki-filmdb-plus'), marks = idb('riki-imdb');
  const read = async (store, k) => { try { return await store.get(k); } catch (e) { return undefined; } };
  const within = (ms, p) => Promise.race([p, new Promise((ok) => setTimeout(() => ok(false), ms))]);
  const gm = () => R.gm('sm.');
  const plusLib = () => rikiFilmPlus({ store: files });
  const madeOf = (made) => String(made).split('|')[0];
  const cached = async (file, made) => { const r = await read(files, file); return r && (!made || r.made === made) && typeof r.data === 'string' ? r.data : null; };
  let lastMade = '', shelf = null;
  return {
    // читалка с фактами и сценами после титров для страницы фильма: одна на всю жизнь страницы, разбор один раз
    async facts() {
      shelf = shelf || plusLib();
      await Promise.all([shelf.loadFacts(), shelf.loadScenes()]);
      return shelf;
    },
    // серии сериала для его страницы: той же читалкой
    episodes(kp) {
      shelf = shelf || plusLib();
      return shelf.episodesOf(kp);
    },
    // made: метка основной базы; more — можно качать
    async texts(made, more) {
      const day = (lastMade = madeOf(made));
      if (more) {
        const plus = plusLib();
        try {
          await within(WAIT, Promise.all([
            (async () => { if (await plus.load(day)) await plus.loadFeel(day); })(),
            plus.loadPlaces(day),
            plus.loadLinks(day),
            plus.loadFacts(day),
          ]));
        } catch (e) { console.info('[Kinopub: база] дополнения:', e.message || e); }
        plus.release();
      }
      const p = await cached('plus.json', day), f = p ? await cached('feel.json', day) : null;
      const places = await cached('places.json', day), links = await cached('links.json', day), facts = await cached('facts.json', day);
      if (p || places || links || facts) { try { await files.set('stamp', 'p' + day + (f ? 'f' : '') + (places ? 's' : '') + (links ? 'l' : '') + (facts ? 'a' : '')); } catch (e) { /* без метки */ } }
      return { plus: p, feel: f, places, links, facts, made: day };
    },
    // метка готовых ответов: какие дополнения взяты и участвуют ли оценки (они меняют порядок и отсечку)
    async stamp() { return ((await read(files, 'stamp')) || '') + (this.rated ? 'r' : ''); },
    // уже скачанные оценки, без сети: «Похожим» на странице фильма
    async cached() {
      if (!this.rated) return null;
      const r = await read(marks, 'ratings');
      return r && r.kp ? { kp: r.kp, rate: r.rate, votes: r.votes } : null;
    },

    // ---------- оценки IMDb ----------
    get rated() { return !!gm().GM_getValue('imdb'); },
    // запись оценок {kp, rate, votes} или null. Без включённой настройки даже не смотрит
    async ratings() {
      if (!this.rated) return null;
      // не хватило места на обновление: сами больше не качаем, только по щелчку
      if (!gm().GM_getValue('imdbFull')) {
        const l = layer();
        await within(RATE_WAIT, l.load().then(() => { if (l.full) gm().GM_setValue('imdbFull', true); }));
      }
      return this.cached();
    },
    // человек нажал «Повторить»: прошлые неудачи не держат загрузку час
    async retry() {
      for (const [store, key] of ['plus.json', 'feel.json', 'places.json', 'links.json', 'facts.json', 'after-credits.json'].map((name) => [files, name])) {
        const rec = await read(store, key);
        if (rec && rec.tried) { try { await store.set(key, Object.assign({}, rec, { tried: 0 })); } catch (e) { /* без кэша метки и нет */ } }
      }
      try { await marks.del('tried'); } catch (e) { /* без кэша слой не качает вовсе */ }
    },
    // по щелчку человека: скачать (или взять из кэша). true, когда оценки записаны и читаются; 'full' — не хватило места
    async enable(made) {
      if (made) lastMade = madeOf(made);
      await this.retry();
      gm().GM_setValue('imdbFull', false);
      const l = layer();
      const ok = await l.load();
      if (l.full) return 'full';
      const rec = ok ? await read(marks, 'ratings') : null;
      if (!rec || !rec.kp) return false;
      gm().GM_setValue('imdb', true);
      return true;
    },
    async disable() {
      gm().GM_setValue('imdb', false);
      await layer().clear();
    },
  };
  function layer() {
    return rikiImdbLayer({
      store: marks,
      ids: async () => {
        const plus = plusLib();
        if (!(await plus.load(lastMade))) return [];
        const list = plus.imdbIds();
        plus.release();
        return list;
      },
    });
  }
})();
