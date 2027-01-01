//! хранилище скачанных моделей в IndexedDB
  // ======================================================================
  // Модели лежат в IndexedDB страницы (база «vx-ml», хранилище «blobs»): STORE {get, put, del, list}.
  // ======================================================================
  const STORE = (() => {
    let dbP = null;
    const db = () => dbP || (dbP = new Promise((res, rej) => {
      const r = indexedDB.open('vx-ml', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('blobs');
      r.onsuccess = () => res(r.result);
      r.onerror = () => { dbP = null; rej(r.error); };
    }));
    const tx = async (mode, fn) => {
      const d = await db();
      return new Promise((res, rej) => {
        const t = d.transaction('blobs', mode), s = t.objectStore('blobs');
        const q = fn(s);
        t.oncomplete = () => res(q && q.result);
        t.onerror = t.onabort = () => rej(t.error);
      });
    };
    const store = {
      get: (k) => tx('readonly', (s) => s.get(k)),
      put: (k, buf) => tx('readwrite', (s) => s.put(buf, k)),
      del: (k) => tx('readwrite', (s) => s.delete(k)),
      list: async () => {
        const d = await db();
        return new Promise((res, rej) => {
          const out = [], t = d.transaction('blobs', 'readonly'), c = t.objectStore('blobs').openCursor();
          c.onsuccess = () => { const cur = c.result; if (cur) { out.push({ key: cur.key, size: cur.value.byteLength }); cur.continue(); } else res(out); };
          c.onerror = () => rej(c.error);
        });
      },
    };
    // убранные сети (третья сеть чёткости, RIFE на весь кадр и её движок): скачанное с этого сайта удаляется один раз. Только свои ключи;
    // пустое хранилище ради этого не заводим
    (async () => {
      const done = 'vx-ml:no-full';
      if (localStorage.getItem(done)) return;
      if ((await indexedDB.databases()).some((d) => d.name === 'vx-ml')) {
        for (const { key } of await store.list()) if (/^(sr:efrlfn-2x$|rife425(_h)?$|ort-wasm:)/.test(key)) await store.del(key);
      }
      localStorage.setItem(done, '1');
    })().catch(() => { /* хранилище недоступно: попробуем в следующий раз */ });
    return store;
  })();
