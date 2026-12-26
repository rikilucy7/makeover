//! загрузка onnxruntime-web и хранение моделей в IndexedDB (__vxML)
  // ======================================================================
  // ML: загрузка onnxruntime-web и хранение моделей (переиспользуемая часть; через UW.__vxML доступна и другим модулям, например «сетевой резкости»)
  // ----------------------------------------------------------------------
  // ORT-web 1.31.1 (WebGPU EP) тянется с jsdelivr обычным fetch без cookie (jsdelivr разрешает чтение с любого сайта): модуль, загрузчик wasm и сам wasm (~29 МБ, кэшируется в IndexedDB).
  // Каждый файл сверяется с вписанной SHA-256 и только потом исполняется из blob:-адреса; другой файл не запускается. Модели (.onnx) лежат в IndexedDB
  // страницы (база «vx-ml», хранилище «blobs»), пользователь выбирает файл один раз. ORT создаёт СВОЁ устройство WebGPU: общее с vx устройство
  // ORT 1.31 для GPU-тензоров не принимает (id устройства у тензоров всегда 0), поэтому вход и выход идут через CPU (см. ниже в RIFE).
  // API: ML.store {get, put, del, list}; ML.loadOrt() → модуль ort; ML.session(bytes, freeDims) → InferenceSession; ML.device() → GPUDevice самого ORT.
  // ======================================================================
  const ML = (() => {
    const ORT_VER = '1.31.1';
    const base = () => (UW.__vxMLBase || 'https://cdn.jsdelivr.net/npm/onnxruntime-web@' + ORT_VER + '/dist/');
    const SHA = {   // суммы файлов этой версии; меняется ORT_VER — меняются и они
      'ort.webgpu.min.mjs': '329cd956772397a1aedd668e911195d39afefb182f6fc14aafa4f08ac8d8f379',
      'ort-wasm-simd-threaded.asyncify.mjs': '59cf781530e1a16df2a291d78798e3ec1152467edaec402d6f9599d85047c302',
      'ort-wasm-simd-threaded.asyncify.wasm': 'ca319e9539cd0f1e291cf56074760121eaf39650f5dbf84b6e52c07f4b2944ec',
    };
    const good = async (name, buf) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)), (b) => b.toString(16).padStart(2, '0')).join('') === SHA[name];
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
    // убранная третья сеть чёткости: скачанный файл с этого сайта удаляется один раз. Только свой ключ; пустое хранилище ради этого не заводим
    (async () => {
      const done = 'vx-ml:no-huge';
      if (localStorage.getItem(done)) return;
      if ((await indexedDB.databases()).some((d) => d.name === 'vx-ml')) await store.del('sr:efrlfn-2x');
      localStorage.setItem(done, '1');
    })().catch(() => { /* хранилище недоступно: попробуем в следующий раз */ });
    // обычный fetch: модуль работает в мире страницы, функций GM здесь нет
    const download = async (url) => {
      let r;
      try { r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(180000) }); } catch (e) { throw new Error((e.name === 'TimeoutError' ? 'таймаут: ' : 'сеть: ') + url); }
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
      return r.arrayBuffer();
    };
    let ortP = null;
    const state = { how: '', err: '' };
    function loadOrt() {
      if (ortP) return ortP;
      ortP = (async () => {
        const b = base();
        const fetched = async (name) => {
          const buf = await download(b + name);
          if (!(await good(name, buf))) throw new Error(name + ': контрольная сумма не совпала, код не запущен');
          return buf;
        };
        const burl = (x, type) => URL.createObjectURL(new Blob([x], { type }));
        const js = await fetched('ort.webgpu.min.mjs'), loader = await fetched('ort-wasm-simd-threaded.asyncify.mjs');
        const name = 'ort-wasm-simd-threaded.asyncify.wasm', wkey = 'ort-wasm:' + ORT_VER;
        let wasm = await store.get(wkey);
        if (!wasm || !(await good(name, wasm))) { wasm = await fetched(name); await store.put(wkey, wasm); }
        const mod = await import(/* @vite-ignore */ burl(js, 'text/javascript'));
        mod.env.wasm.wasmPaths = { mjs: burl(loader, 'text/javascript'), wasm: burl(wasm, 'application/wasm') };
        state.how = 'суммы проверены';
        mod.env.wasm.numThreads = 1;
        return mod;
      })();
      ortP.catch((e) => { ortP = null; state.err = String(e && e.message || e); });
      return ortP;
    }
    async function session(bytes, freeDims) {
      const ort = await loadOrt();
      return ort.InferenceSession.create(new Uint8Array(bytes), { executionProviders: ['webgpu'], freeDimensionOverrides: freeDims, graphOptimizationLevel: 'all' });
    }
    const device = async () => (await loadOrt()).env.webgpu.device;
    return { ORT_VER, store, loadOrt, session, device, state };
  })();
