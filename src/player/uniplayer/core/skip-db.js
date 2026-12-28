//! база меток пропуска (skip.json, делает tools/skipdb/): скачивание в Worker, хранение в IndexedDB по номеру IMDb
    // ---------- пропуск: база меток ----------
    // Без GM: raw.githubusercontent отдаёт CORS *. Файл качается раз в неделю целиком, на серию читается одна запись.
    const SKIP_DATA = '__SKIPDATA__', SKIP_AGE = 7 * 864e5, SKIP_RETRY = 36e5;
    const skipStore = rikiIdb('riki-skip');

    // разбор недоверенного файла -> пары [ключ, запись]; негодное отбрасывается, не тот файл — ошибка
    function skipPack(text) {
      const d = JSON.parse(text), titles = d && d.v === 1 && d.t, out = [];
      const num = (x) => Number.isInteger(x) && x >= 0 && x <= 864000;
      const version = (v) => Array.isArray(v) && v.length >= 4 && v.length % 3 === 1 && v.length <= 61 && v.every(num);
      for (const id in (typeof titles === 'object' && titles) || {}) {
        if (!/^\d{5,10}$/.test(id)) continue;
        const rec = {};
        for (const ep in titles[id]) {
          const list = titles[id][ep];
          if (/^\d{1,3}\.\d{1,4}$/.test(ep) && Array.isArray(list)) rec[ep] = list.filter(version).slice(0, 20);
        }
        out.push(['tt' + id, rec]);
      }
      if (!out.length) throw new Error('skip.json не разобран');
      return out;
    }

    // сцены после титров (другая лицензия, поэтому отдельный файл) -> пары ['after:tt…', 0…3]
    function afterPack(text) {
      const d = JSON.parse(text), films = d && d.v === 1 && d.f;
      return Object.entries(typeof films === 'object' && films ? films : {}).filter(([id, n]) => /^\d{5,10}$/.test(id) && [0, 1, 2, 3].includes(n)).map(([id, n]) => ['after:tt' + id, n]);
    }

    // тело Worker: большой файл не трогает страницу, где идёт фильм
    async function skipJob(base) {
      const get = async (name) => {
        const r = await fetch(base + name, { cache: 'no-cache' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      };
      try {
        const entries = skipPack(await get('skip.json'));
        try { entries.push(...afterPack(await get('after-credits-imdb.json'))); } catch (e) { /* без него метки всё равно нужны */ }
        entries.push(['meta', { at: Date.now() }]);
        await rikiIdb('riki-skip').replace(entries);
        postMessage('');
      } catch (e) { postMessage(String((e && e.message) || e)); }
    }
    function skipWorker() {
      const code = 'const rikiIdb = ' + rikiIdb + ';\n' + skipPack + '\n' + afterPack + '\n(' + skipJob + ')(' + JSON.stringify(SKIP_DATA) + ');';
      return new Promise((ok, fail) => {
        const job = blobWorker(code);
        const end = (err) => { job.end(); if (err) fail(new Error(err)); else ok(); };
        job.worker.onmessage = (e) => end(e.data);
        job.worker.onerror = (e) => end(e.message || 'Worker не запустился');
      });
    }

    // обновить, если пора; true: в хранилище свежий файл. Ошибки молчат: без меток плеер работает как раньше
    let skipBusy = null;
    function skipUpdate() {
      return skipBusy || (skipBusy = (async () => {
        const meta = (await skipStore.get('meta')) || {}, now = Date.now();
        if (now - (meta.at || 0) < SKIP_AGE || now - (meta.tried || 0) < SKIP_RETRY) return false;
        await skipStore.set('meta', { ...meta, tried: now });
        await skipWorker();
        return true;
      })().catch((e) => { log('метки пропуска:', e && e.message); return false; }).finally(() => { skipBusy = null; }));
    }
    const skipGet = (imdb, ep) => skipStore.get(imdb).then((r) => (r && r[ep]) || null).catch(() => null);
    const skipAfter = (imdb) => skipStore.get('after:' + imdb).then((n) => n ?? null).catch(() => null);
