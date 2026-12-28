//! маленькое хранилище «ключ → значение» в IndexedDB: одна база, одна таблица files
    const rikiIdb = (name) => {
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
      // всё содержимое заменяется одной транзакцией: читатели видят старое, пока не записано новое
      const replace = (entries) => run('readwrite', (s) => { s.clear(); for (const [k, v] of entries) s.put(v, k); return s.count(); });
      return { replace, get: (k) => run('readonly', (s) => s.get(k)), set: (k, v) => run('readwrite', (s) => s.put(v, k)), del: (k) => run('readwrite', (s) => s.delete(k)) };
    };
