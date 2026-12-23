//! пометки «тут лажа» (⌥B): кольцо кадров, снимок, IndexedDB, выгрузка
  // ======================================================================
  // Пометки «тут лажа» (⌥B): кольцевой буфер последних ~2 с + снимок в IndexedDB + выгрузка .json
  // ======================================================================
  // Пока HDR работает, каждый ~3-й новый кадр в маленькую текстуру (короткая сторона SNAP_SHORT) рисуется [кадр | маска | контекст] (FS_SNAP) и
  // асинхронно (copyTextureToBuffer + mapAsync, пул из SNAP_POOL буферов, без ожидания в кадре) копируется в кольцо в памяти. ⌥B забирает кольцо,
  // снимает кадр покрупнее (SNAP_BIG_W) и данные под курсором, кодирует PNG и кладёт запись в IndexedDB страницы; выгрузка собирает всё в один .json.
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 10000) / 10000 : null);

  function snapGeom(vw, vh) {
    const [W, H] = vw >= vh ? [Math.round(SNAP_SHORT * vw / vh), SNAP_SHORT] : [SNAP_SHORT, Math.round(SNAP_SHORT * vh / vw)];
    return [Math.max(8, W), Math.max(8, H)];
  }
  const snapBpr = (W) => Math.ceil(W * 12 / 256) * 256;     // три панели по W пикселей, 4 байта; строка кратна 256

  function snapFree(s) {
    const sn = s.snap;
    sn.tex?.destroy();
    for (const x of sn.pool) x.buf.destroy();
    sn.tex = null; sn.pool = []; sn.ring.length = 0; sn.key = '';
  }

  function snapEnsure(s) {
    const sn = s.snap, key = s.vw + 'x' + s.vh;
    if (sn.key === key) return;
    snapFree(s);
    const { device } = gpu;
    [sn.W, sn.H] = snapGeom(s.vw, s.vh);
    sn.bpr = snapBpr(sn.W);
    sn.key = key;
    sn.tex = device.createTexture({ size: [sn.W * 3, sn.H], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
    sn.pool = Array.from({ length: SNAP_POOL }, () => ({ busy: false, buf: device.createBuffer({ size: sn.bpr * sn.H, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }) }));
  }

  // общий проход снимка; s.srcView и карта берутся из последнего render()
  function snapPass(enc, s, tex, W, H, ubo, ext) {
    const { device, pipes, sampler } = gpu;
    device.queue.writeBuffer(ubo, 0, new Float32Array([W, H, 0, 0]));
    const bg = device.createBindGroup({
      layout: pipes.snap.getBindGroupLayout(0),
      entries: [sampler, ext, s.srcView, s.hEView[s.hI], { buffer: s.hpkBuf }, { buffer: s.ubP }, { buffer: ubo }, s.hDView].map((resource, binding) => ({ binding, resource })),
    });
    pass(enc, pipes.snap, bg, tex);
  }

  // числа из строки состояния и около них (на момент снимка)
  function hdrStats(s) {
    const pk = s.hPeak.reduce((m, [, g]) => Math.max(m, g), 1);
    return {
      peak: r3(pk), ceil: r3(hdrCeil()), liftedArea: r4(s.hArea), fireArea: r4(s.hFire), flashArea: r4(s.hFlash),
      thrFireFlash: r3(hdrLo(s.T)), thrSpark: HDR_LOS, sceneT: r3(s.T), sceneMean: s.scene ? r3(s.scene.mean) : null,
      frame: s.frame, mediaTime: r3(s.lastMT >= 0 ? s.lastMT : s.video.currentTime),
    };
  }

  function snapCapture(enc, s, ext) {
    snapEnsure(s);
    const sn = s.snap;
    const slot = sn.pool.find((x) => !x.busy);
    if (!slot) return null;                      // все буферы чтения заняты: кадр пропускаем, кадр не ждёт
    slot.busy = true;
    snapPass(enc, s, sn.tex, sn.W, sn.H, s.ubSnap, ext);
    enc.copyTextureToBuffer({ texture: sn.tex }, { buffer: slot.buf, bytesPerRow: sn.bpr }, [sn.W * 3, sn.H]);
    sn.mt = s.video.currentTime;
    return { slot, mt: sn.mt, W: sn.W, H: sn.H, bpr: sn.bpr, stats: hdrStats(s), data: null };
  }

  function snapSubmitted(cur, job) {
    const { slot } = job;
    delete job.slot;
    slot.buf.mapAsync(GPUMapMode.READ).then(() => {
      if (!cur.dead) {
        job.data = slot.buf.getMappedRange().slice(0);
        const ring = cur.snap.ring, last = ring[ring.length - 1];
        if (last && (job.mt < last.mt - 0.02 || job.mt - last.mt > 1.5)) ring.length = 0;     // была перемотка
        ring.push(job);
        while (ring.length > 1 && job.mt - ring[0].mt > RING_MS / 1000 + 0.3) ring.shift();
      }
      slot.buf.unmap();
    }).catch(() => {}).finally(() => { slot.busy = false; });
  }

  // кадр покрупнее в момент пометки (отдельная текстура, одноразово)
  async function snapBig(s) {
    const { device } = gpu;
    const W = SNAP_BIG_W, H = Math.max(8, Math.round(W * s.vh / s.vw)), bpr = snapBpr(W);
    const tex = device.createTexture({ size: [W * 3, H], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
    const buf = device.createBuffer({ size: bpr * H, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const enc = device.createCommandEncoder();
    snapPass(enc, s, tex, W, H, s.ubSnapBig, device.importExternalTexture({ source: s.video }));
    enc.copyTextureToBuffer({ texture: tex }, { buffer: buf, bytesPerRow: bpr }, [W * 3, H]);
    device.queue.submit([enc.finish()]);
    await buf.mapAsync(GPUMapMode.READ);
    const data = buf.getMappedRange().slice(0);
    buf.unmap(); buf.destroy(); tex.destroy();
    return { W, H, bpr, data };
  }

  // разбор одного пикселя (compute в 1 поток): общий код для «Показать маску» и для пометки под курсором
  function dbgEncode(enc, s, uv, srcView, dst) {
    const { device, pipes, sampler } = gpu;
    device.queue.writeBuffer(s.ubHDbg, 0, new Float32Array([uv[0], uv[1], hdrLo(s.T), HDR_LOS, hdrCeil(), hdrCurve(S.hdrStr), hdrCurve(S.hdrFire), S.hdrZone ? 1 : 0,
      1 / Math.max(1, s.qw * s.qh), 0, 0, 0]));
    const bgD = device.createBindGroup({
      layout: pipes.hdbg.getBindGroupLayout(0),
      entries: [sampler, s.hH0.createView(), s.hW.createView(), s.hMB.createView(), s.hH1.createView(), s.hW1.createView(), srcView,
        s.hEView[s.hI], s.hSView[s.hI], { buffer: s.ubHDbg }, { buffer: s.hpkBuf }, { buffer: s.dbgBuf }, s.hDView].map((resource, binding) => ({ binding, resource })),
    });
    const cpd = enc.beginComputePass();
    cpd.setPipeline(pipes.hdbg);
    cpd.setBindGroup(0, bgD);
    cpd.dispatchWorkgroups(1);
    cpd.end();
    enc.copyBufferToBuffer(s.dbgBuf, 0, dst, 0, 256);
  }

  async function dbgAt(s, uv) {
    const { device } = gpu;
    s.dbgRbM ||= device.createBuffer({ size: 256, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const enc = device.createCommandEncoder();
    dbgEncode(enc, s, uv, s.srcView, s.dbgRbM);
    device.queue.submit([enc.finish()]);
    await s.dbgRbM.mapAsync(GPUMapMode.READ);
    const vals = new Float32Array(s.dbgRbM.getMappedRange().slice(0, 180));
    s.dbgRbM.unmap();
    return vals;
  }

  // PNG из полосы [кадр | маска | контекст] (строки в буфере выровнены по 256 байт)
  async function pngOf(data, W3, H, bpr) {
    const img = new ImageData(W3, H), src = new Uint8Array(data);
    for (let y = 0; y < H; y++) img.data.set(src.subarray(y * bpr, y * bpr + W3 * 4), y * W3 * 4);
    const cv = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(W3, H) : Object.assign(document.createElement('canvas'), { width: W3, height: H });
    cv.getContext('2d').putImageData(img, 0, 0);
    return cv.convertToBlob ? cv.convertToBlob({ type: 'image/png' }) : new Promise((r) => cv.toBlob(r, 'image/png'));
  }

  function pageTitle() {
    const h1 = (document.querySelector('h1')?.textContent || '').replace(/\s+/g, ' ').trim();
    const og = document.querySelector('meta[property="og:title"]')?.content || '';
    return { title: h1 || og || document.title, titleSrc: { h1, og, doc: document.title } };
  }

  let lastMouse = null;
  // слушатели вешает группа «Эффекты HDR» (groups.js)
  const marksMouse = (e) => { lastMouse = [e.clientX, e.clientY]; };
  const marksLeave = () => { lastMouse = null; };
  function cursorInfo(s) {
    if (!lastMouse) return null;
    const r = s.canvas.getBoundingClientRect(), [x, y] = lastMouse;
    if (r.width < 2 || r.height < 2 || x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
    return { client: [x, y], uv: [(x - r.left) / r.width, (y - r.top) / r.height] };
  }

  // ---- IndexedDB страницы ----------------------------------------------------------------------------------------
  let dbP = null;
  function idb() {
    return dbP || (dbP = new Promise((res, rej) => {
      const rq = indexedDB.open(MARKS_DB, 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('marks', { keyPath: 'id', autoIncrement: true });
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => { dbP = null; rej(rq.error); };
    }));
  }
  async function idbTx(mode, fn) {
    const db = await idb();
    return new Promise((res, rej) => {
      const tx = db.transaction('marks', mode);
      const rq = fn(tx.objectStore('marks'));
      tx.oncomplete = () => res(rq ? rq.result : undefined);
      tx.onerror = tx.onabort = () => rej(tx.error);
    });
  }

  let markCount = 0, marking = false, menuId = null, clearAsk = false;
  function setMarkCount(n) {
    markCount = n;
    if (typeof GM_registerMenuCommand === 'function') {
      try { if (menuId != null && typeof GM_unregisterMenuCommand === 'function') GM_unregisterMenuCommand(menuId); } catch (e) { /* старая версия: пункт обновится после перезагрузки */ }
      menuId = GM_registerMenuCommand(`Выгрузить пометки (${n})`, exportMarks);
    }
    syncUi();
  }
  function marksMenuOff() {
    try { if (menuId != null && typeof GM_unregisterMenuCommand === 'function') { GM_unregisterMenuCommand(menuId); menuId = null; } } catch (e) { /* пункт уйдёт после перезагрузки */ }
  }
  const refreshMarks = () => idbTx('readonly', (o) => o.count()).then(setMarkCount, (e) => console.error('[vx] пометки:', e));

  async function markNow() {
    const s = st;
    if (!s || s.dead || !gpu || !S.on) { toast('Пометка: нет кадра'); return; }
    if (!S.hdr || !s.hdrCfg || !s.hdrHave) { toast(`Пометка: нужен включённый HDR (${MOD}H)`); return; }
    if (marking) return;
    marking = true;
    try {
      const v = s.video, t = v.currentTime, cur = cursorInfo(s);
      const ring = s.snap.ring.filter((e) => e.data && e.mt <= t + 0.3 && t - e.mt <= RING_MS / 1000 + 0.3).slice();
      const [big, dbg] = await Promise.all([snapBig(s), cur ? dbgAt(s, cur.uv) : null]);
      const stats = hdrStats(s);
      const pngs = await Promise.all([pngOf(big.data, big.W * 3, big.H, big.bpr), ...ring.map((e) => pngOf(e.data, e.W * 3, e.H, e.bpr))]);
      const rec = {
        format: 1, ts: Date.now(), iso: new Date().toISOString(), script: VERSION,
        ...pageTitle(), url: location.origin + location.pathname,
        videoTime: r3(t), duration: r3(v.duration), paused: v.paused, playbackRate: v.playbackRate,
        video: [s.vw, s.vh], canvas: [s.outW, s.outH], dpr: window.devicePixelRatio || 1, ringFrames: ring.length,
        settings: { ...S }, stats,
        cursor: cur && {
          client: cur.client.map(Math.round), uv: cur.uv.map(r4), videoPx: [Math.round(cur.uv[0] * s.vw), Math.round(cur.uv[1] * s.vh)],
          dbg: { values: Object.fromEntries(DBG_NAMES.map((n, i) => [n, r4(dbg[i])])), lines: dbgLines(s, dbg) },
        },
        big: { w: big.W, h: big.H, stats, png: pngs[0] },
        ring: ring.map((e, i) => ({ dt: r3(e.mt - t), mediaTime: r3(e.mt), w: e.W, h: e.H, stats: e.stats, png: pngs[i + 1] })),
      };
      await idbTx('readwrite', (o) => o.add(rec));
      await refreshMarks();
      toast(`Помечено · всего ${markCount}`);
    } catch (e) {
      console.error('[vx] пометка не сохранена:', e);
      toast('Пометка не сохранилась: ' + ((e && e.message) || e));
    } finally { marking = false; }
  }

  const blobB64 = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).slice(String(r.result).indexOf(',') + 1)); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
  const LEGEND = 'Каждый PNG: три панели одной ширины подряд (w пикселей) [кадр | маска | контекст]. Кадр: исходное видео до обработки. Маска: R = блики, G = огонь, B = вспышка '
    + '(вес подъёма 0..1 = то, что рисует «Показать маску»). Контекст: R = карта разрешает (до порога яркости), G = уровень пикселя для огня и вспышки, B = уровень для бликов. '
    + 'ring: кадры за последние ~2 с до нажатия (dt, с: относительно момента нажатия, ≤ 0), big: кадр в момент нажатия крупнее. cursor: данные разбора под курсором, если он был над видео. '
    + 'Метки: негатив = «тут лажа» (ложный подъём HDR) в тех областях, где маска ненулевая и кадр не похож на настоящий источник света.';

  async function exportMarks() {
    try {
      const all = await idbTx('readonly', (o) => o.getAll());
      if (!all.length) { toast('Пометок нет'); return; }
      const parts = [`{"format":"vx-marks/1","script":${JSON.stringify(VERSION)},"exported":${JSON.stringify(new Date().toISOString())},"count":${all.length},"legend":${JSON.stringify(LEGEND)},"marks":[`];
      for (let i = 0; i < all.length; i++) {
        const m = all[i];
        const out = {
          ...m,
          big: { ...m.big, png: undefined, pngBase64: await blobB64(m.big.png) },
          ring: await Promise.all(m.ring.map(async (f) => ({ ...f, png: undefined, pngBase64: await blobB64(f.png) }))),
        };
        parts.push(new Blob([(i ? ',' : '') + JSON.stringify(out)]));
      }
      parts.push(']}');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(parts, { type: 'application/json' }));
      a.download = 'vx-marks-' + new Date().toISOString().replace(/[-:]/g, '').replace(/\..*/, '').replace('T', '-') + `-${all.length}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      toast(`Выгружено пометок: ${all.length}`);
    } catch (e) {
      console.error('[vx] выгрузка:', e);
      toast('Выгрузка не удалась: ' + ((e && e.message) || e));
    }
  }

  async function clearMarks() {
    try { await idbTx('readwrite', (o) => o.clear()); } catch (e) { console.error('[vx] очистка:', e); }
    clearAsk = false;
    await refreshMarks();
    toast('Пометки очищены');
  }
