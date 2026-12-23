//! RIFE 4.25 целым кадром через onnxruntime-web (уровни 4 и 5)
  // ======================================================================
  // RIFE 4.25 (hzwer/Practical-RIFE, MIT), ONNX с входами (img0, img1, t, grid, norm) и выходом (поток в A, поток в B, маска) на сетке 1/ds.
  // Кадры A и B (кольцо плавности) уменьшаются шейдером до 1/ds (уровни: 4 = 1/4, 5 = 1/2) и кладутся в буфер NCHW f32; через CPU (mapAsync) уходят в ORT,
  // поток и маска приходят обратно и пишутся в буфер vx (writeBuffer), а в полном размере кадр собирает FS_RFWARP. На одну пару кадров считается
  // K промежуточных положений t = j/(K+1) (K по отношению частоты экрана к источнику); для кадра экрана берётся ближайшее готовое положение,
  // иначе повтор ближайшего кадра. Чтобы сеть успела, показ откладывается на D мс (задержку берёт звук). Не успевает: пары пропускаются (повтор),
  // а при включённом авто-облегчении уровень падает до «Классики+».
  // ======================================================================
  const RF = {
    status: 'idle',          // idle | loading | ready | none (нет модели) | error
    err: '', key: '', model: '', models: [], sess: null, ort: null, dev: null, grid: null, norm: null, dims: null,
    preparing: false, tau: 0, D: 8, K: 1, dropped: 0, jobs: 0, cuts: 0, busy: false, gen: 0, errKey: '',
  };
  const RF_CUT = 0.45;       // доля пикселей с разницей яркости > 0,2, выше которой пара считается склейкой

  function rfDims(s, lvl) {
    const ds = S.rfDs >= 1 ? S.rfDs : lvl >= 5 ? 2 : 4;   // rfDs: 0 = по уровню, иначе 1 (полный кадр), 2, 4
    const vw = Math.ceil(s.pw / ds), vh = Math.ceil(s.ph / ds);
    return { ds, vw, vh, W: Math.ceil(vw / 128) * 128, H: Math.ceil(vh / 128) * 128 };
  }
  const rfDimKey = (d) => d.W + 'x' + d.H;

  // Нейросеть показывается только тому, у кого она есть: модель лежит в этом браузере, уровень с ней уже выбирали или на сайте
  // стоит localStorage vx-rife=1 (так загружают модель в новом браузере)
  const rfWanted = () => { try { return window.localStorage.getItem('vx-rife') === '1'; } catch (e) { return false; } };
  const rfShown = () => RF.models.length > 0 || S.frc >= 4 || S.frcLast >= 4 || rfWanted();
  async function rfRefreshModels() {
    try { RF.models = (await ML.store.list()).filter((m) => !m.key.startsWith('ort-wasm:')); } catch (e) { RF.models = []; }
    TL.models = RF.models.filter((m) => m.key.startsWith('wgsl:'));
    if (RF.models.length) { try { GM_setValue('rife:have', 1); } catch (e) { /* без хранилища страница настроек узнаёт по выбранному уровню */ } }
    frcSyncUi();
  }
  // подготовка сессии под размер сетки (один раз на размер); во время подготовки плавность работает как «Классика+»
  async function rfPrepare(d) {
    if (RF.preparing) return;
    RF.preparing = true; RF.status = 'loading'; RF.err = '';
    const epoch = RF.epoch | 0;
    frcSyncUi();
    try {
      await rfRefreshModels();
      const names = RF.models.map((m) => m.key).filter((k) => !k.startsWith('wgsl:'));
      const pref = ['rife425_h', 'rife425'];
      const picks = pref.filter((k) => names.includes(k)).concat(names.filter((k) => /rife/i.test(k) && !pref.includes(k)));
      if (!picks.length) { RF.status = 'none'; return; }
      const ort = await ML.loadOrt();
      if (RF.sess) { try { await RF.sess.release(); } catch (e) { /* уже освобождена */ } RF.sess = null; }
      let sess = null, pick = '', lastErr = null;
      for (const k of picks) {                 // fp16 первой (вдвое меньше, на ряде GPU быстрее), не поднялась — fp32
        try { sess = await ML.session(await ML.store.get(k), { h: d.H, w: d.W }); pick = k; break; } catch (e) { lastErr = e; }
      }
      if (!sess) throw lastErr || new Error('модель не открылась');
      const dev = await ML.device();
      if (epoch !== (RF.epoch | 0)) { await sess.release(); return; }
      if (RF.grid) { try { RF.grid.dispose(); } catch (e) { /* ок */ } }
      const g = new Float32Array(2 * d.H * d.W);
      const pl = d.H * d.W;
      for (let y = 0; y < d.H; y++) for (let x = 0; x < d.W; x++) { g[y * d.W + x] = x / (d.W - 1) * 2 - 1; g[pl + y * d.W + x] = y / (d.H - 1) * 2 - 1; }
      const gb = dev.createBuffer({ size: g.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
      dev.queue.writeBuffer(gb, 0, g);
      RF.ort = ort; RF.sess = sess; RF.dev = dev; RF.model = pick;
      RF.grid = ort.Tensor.fromGpuBuffer(gb, { dataType: 'float32', dims: [1, 2, d.H, d.W] });
      RF.norm = new ort.Tensor('float32', new Float32Array([(d.W - 1) / 2, (d.H - 1) / 2]), [1, 2, 1, 1]);
      RF.dims = rfDimKey(d); RF.status = 'ready'; RF.tau = 0;
    } catch (e) {
      if (epoch !== (RF.epoch | 0)) return;
      RF.status = 'error'; RF.err = String(e && e.message || e).slice(0, 300); RF.errKey = rfDimKey(d);
      console.error('[vx] RIFE:', e);
    } finally {
      RF.preparing = false;
      frcSyncUi();
      if (st && st.frc) st.frc.have = false;
      kick();
    }
  }

  // можно ли сейчас считать RIFE на этом кадре (иначе plan отдаст «Классику+»)
  function rfReady(s, lvl) {
    const d = rfDims(s, lvl);
    if (RF.status === 'ready' && RF.dims === rfDimKey(d) && RF.sess) return true;
    if (RF.preparing) return false;
    if (RF.status === 'error' && RF.errKey === rfDimKey(d)) return false;
    if (RF.status === 'none' && RF.models.length === 0 && RF.noneChecked) return false;
    RF.noneChecked = true;
    rfPrepare(d);
    return false;
  }

  // «Плавность» убрали: сессию ORT закрываем, при возврате она откроется заново
  function rfStop() {
    const s = RF.sess, g = RF.grid;
    RF.epoch = (RF.epoch | 0) + 1;
    RF.sess = null; RF.grid = null; RF.dims = null; RF.status = 'idle'; RF.err = '';
    try { g?.dispose(); } catch (e) { /* ок */ }
    if (s) Promise.resolve(s.release()).catch(() => {});
  }

  function rfFreeStream(fr) {
    const rf = fr.rf;
    if (!rf) return;
    rf.gen = ++RF.gen;
    for (const t of rf.ring) t.destroy();
    for (const b of [rf.inBuf, rf.inRb, rf.cutBuf, rf.cutRb, rf.ubIn, rf.ubWarp, ...rf.slots.flat()]) b.destroy();
    fr.rf = null;
  }

  function rfEnsure(s, fr, lvl) {
    const d = rfDims(s, lvl);
    const key = [s.pw, s.ph, d.ds, d.W, d.H].join();
    if (fr.rf && fr.rf.key === key) return fr.rf;
    rfFreeStream(fr);
    const { device, sampler } = gpu, P = gpu.frcP;
    const U = GPUBufferUsage, bsz = (n) => Math.max(16, n);
    const ring = [0, 1, 2].map(() => device.createTexture({ size: [s.pw, s.ph], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }));
    const rf = {
      key, d, ring, n: 0, pairs: [], gen: ++RF.gen,
      inBuf: device.createBuffer({ size: bsz(6 * d.W * d.H * 4), usage: U.STORAGE | U.COPY_SRC }),
      inRb: device.createBuffer({ size: bsz(6 * d.W * d.H * 4), usage: U.MAP_READ | U.COPY_DST }),
      cutBuf: device.createBuffer({ size: 16, usage: U.STORAGE | U.COPY_SRC | U.COPY_DST }),
      cutRb: device.createBuffer({ size: 16, usage: U.MAP_READ | U.COPY_DST }),
      ubIn: device.createBuffer({ size: 32, usage: U.UNIFORM | U.COPY_DST }),
      ubWarp: device.createBuffer({ size: 48, usage: U.UNIFORM | U.COPY_DST }),
      slots: [0, 1].map(() => [0, 1, 2].map(() => device.createBuffer({ size: bsz(5 * d.W * d.H * 4), usage: U.STORAGE | U.COPY_DST }))),
    };
    const un = new ArrayBuffer(32), uf = new Float32Array(un), uu = new Uint32Array(un);
    uf[0] = d.ds; uu[1] = d.W; uu[2] = d.H; uu[3] = d.vw; uu[4] = d.vh; uf[5] = s.pw; uf[6] = s.ph; uu[7] = d.ds >= 4 ? 2 : 1;
    device.queue.writeBuffer(rf.ubIn, 0, un);
    rf.bgIn = (a, b) => device.createBindGroup({ layout: P.rfin.getBindGroupLayout(0), entries: [
      { binding: 0, resource: sampler }, { binding: 1, resource: a.createView() }, { binding: 2, resource: b.createView() },
      { binding: 3, resource: { buffer: rf.inBuf } }, { binding: 4, resource: { buffer: rf.cutBuf } }, { binding: 5, resource: { buffer: rf.ubIn } }] });
    fr.rf = rf;
    return rf;
  }

  function rfK(fr) {
    const r = fr.hz / Math.max(1, 1000 / Math.max(8, fr.pairDt));
    let K = r < 1.7 ? 1 : r < 3.4 ? 2 : 3;
    while (K > 1 && RF.tau * K > 0.85 * fr.pairDt) K--;
    return K;
  }
  // на сколько отложить показ, чтобы k-е положение успело: кадр k готов через ~6 мс + k·τ после прихода B, нужен в D + k·интервал/(K+1)
  function rfD(fr, K) {
    let need = 6;
    for (let j = 1; j <= K; j++) need = Math.max(need, 6 + j * (RF.tau - fr.pairDt / (K + 1)) + 4);
    const cap = 0.9 * fr.pairDt;
    const d = Math.min(cap, Math.max(8, need));
    RF.D = Math.abs(d - RF.D) >= 5 ? d : RF.D;
    return RF.D;
  }

  // новый кадр видео (в кодировщике кадра vx): копия в кольцо, пара (A,B), при свободной сети вход в сеть и склейка
  function rfFrame(enc, s, src, hard) {
    const fr = s.frc, P = gpu.frcP;
    const rf = rfEnsure(s, fr, frcEff(s));
    const n = rf.n++;
    enc.copyTextureToTexture({ texture: src }, { texture: rf.ring[n % 3] }, [s.pw, s.ph]);
    if (hard || n === 0) {
      rf.gen = ++RF.gen; rf.pairs.length = 0; rf.n = 1;
      if (n % 3 !== 0) enc.copyTextureToTexture({ texture: src }, { texture: rf.ring[0] }, [s.pw, s.ph]);
      fr.have = true;
      return;
    }
    const slot = n % 3, prev = (n - 1 + 3) % 3;
    const K = rfK(fr);
    RF.K = K;
    const D = rfD(fr, K);
    const pair = { n, A: rf.ring[prev], B: rf.ring[slot], tStart: fr.tB + D, dur: fr.pairDt, par: n % 2, K, ready: [false, false, false], cut: false, job: false };
    for (const o of rf.pairs) if (o.par === pair.par) o.ready.fill(false);
    rf.pairs.push(pair);
    if (rf.pairs.length > 3) rf.pairs.shift();
    fr.have = true;
    if (RF.busy) { RF.dropped++; return; }
    RF.busy = true; pair.job = true;
    enc.clearBuffer(rf.cutBuf);
    const cp = enc.beginComputePass();
    cp.setPipeline(P.rfin);
    cp.setBindGroup(0, rf.rfBg = rf.bgIn(pair.A, pair.B));
    cp.dispatchWorkgroups(Math.ceil(rf.d.W / 8), Math.ceil(rf.d.H / 8));
    cp.end();
    enc.copyBufferToBuffer(rf.inBuf, 0, rf.inRb, 0, 6 * rf.d.W * rf.d.H * 4);
    enc.copyBufferToBuffer(rf.cutBuf, 0, rf.cutRb, 0, 16);
    fr.post.push(() => rfJob(s, rf, pair));
  }

  async function rfJob(s, rf, pair) {
    const gen = rf.gen, d = rf.d, HW = d.W * d.H;
    try {
      await Promise.all([rf.inRb.mapAsync(GPUMapMode.READ), rf.cutRb.mapAsync(GPUMapMode.READ)]);
      const all = new Float32Array(rf.inRb.getMappedRange().slice(0));
      const cutN = new Uint32Array(rf.cutRb.getMappedRange().slice(0))[0];
      rf.inRb.unmap(); rf.cutRb.unmap();
      if (gen !== rf.gen || !RF.sess) return;
      if (cutN > RF_CUT * d.vw * d.vh) { pair.cut = true; RF.cuts++; return; }
      const ort = RF.ort, A = all.subarray(0, 3 * HW), B = all.subarray(3 * HW);
      for (let j = 0; j < pair.K; j++) {
        if (gen !== rf.gen || !RF.sess) return;
        const t0 = performance.now();
        const o = await RF.sess.run({
          img0: new ort.Tensor('float32', A, [1, 3, d.H, d.W]), img1: new ort.Tensor('float32', B, [1, 3, d.H, d.W]),
          t: new ort.Tensor('float32', Float32Array.of((j + 1) / (pair.K + 1)), [1, 1, 1, 1]), grid: RF.grid, norm: RF.norm });
        const data = await o.out.getData();
        if (gen !== rf.gen) { try { o.out.dispose(); } catch (e) { /* ок */ } return; }
        gpu.device.queue.writeBuffer(rf.slots[pair.par][j], 0, data, 0, 5 * HW);
        try { o.out.dispose(); } catch (e) { /* ок */ }
        pair.ready[j] = true;
        const ms = performance.now() - t0;
        RF.tau = RF.tau ? RF.tau * 0.8 + ms * 0.2 : ms;
        s.frc.msFlow = RF.tau * pair.K;
      }
      RF.jobs++;
    } catch (e) {
      if (gen !== rf.gen) return;               // кадры сброшены (перемотка, смена размера): ошибка отмены не в счёт
      RF.status = 'error'; RF.err = String(e && e.message || e).slice(0, 300); RF.errKey = rfDimKey(d);
      console.error('[vx] RIFE: вывод:', e);
      frcSyncUi();
    } finally {
      try { if (rf.inRb.mapState === 'mapped') rf.inRb.unmap(); if (rf.cutRb.mapState === 'mapped') rf.cutRb.unmap(); } catch (e) { /* ок */ }
      RF.busy = false;
    }
  }

  function rfT(s, pair, now) { return s.video.paused || s.video.seeking ? 1 : Math.min(1, Math.max(0, (now - pair.tStart) / pair.dur)); }

  // кадр экрана: пара по времени, положение по фазе, результат в fr.res.out
  function rfWarp(enc, s, ts) {
    const fr = s.frc, rf = fr.rf, r = fr.res, d = rf.d;
    const now = performance.now() + fr.rafDt;
    let pair = null;
    for (const p of rf.pairs) if (p.tStart <= now) pair = p;
    if (!pair && rf.pairs.length) pair = rf.pairs[0];
    let mode = 1, A, B, buf = rf.slots[0][0];
    if (!pair) { A = B = rf.ring[(Math.max(rf.n, 1) - 1) % 3]; }
    else {
      A = pair.A; B = pair.B;
      const t = rfT(s, pair, now);
      const j = Math.round(t * (pair.K + 1));
      if (j >= pair.K + 1) mode = 2;
      else if (j === 0) mode = 1;
      else if (pair.ready[j - 1] && !pair.cut) { mode = 0; buf = rf.slots[pair.par][j - 1]; }
      else mode = t < 0.5 ? 1 : 2;
    }
    const un = new ArrayBuffer(32), uf = new Float32Array(un), uu = new Uint32Array(un);
    uf[0] = d.ds; uu[1] = d.W; uu[2] = d.H; uu[3] = d.vw; uu[4] = d.vh; uf[5] = s.pw; uf[6] = s.ph; uu[7] = mode;
    const un2 = new Uint32Array(12); un2.set(new Uint32Array(un)); un2[8] = (S.frcDbg | 0) === 1 || (S.frcDbg | 0) === 2 ? (S.frcDbg | 0) : 0;
    gpu.device.queue.writeBuffer(rf.ubWarp, 0, un2);
    const bg = gpu.device.createBindGroup({ layout: gpu.frcP.rfwarp.getBindGroupLayout(0), entries: [
      { binding: 0, resource: gpu.sampler }, { binding: 1, resource: A.createView() }, { binding: 2, resource: B.createView() },
      { binding: 3, resource: { buffer: buf } }, { binding: 4, resource: { buffer: rf.ubWarp } }] });
    pass(enc, gpu.frcP.rfwarp, bg, r.out, ts);
  }
  function rfRefresh(enc, s, src) {
    const rf = s.frc.rf;
    if (rf && rf.n > 0) enc.copyTextureToTexture({ texture: src }, { texture: rf.ring[(rf.n - 1) % 3] }, [s.pw, s.ph]);
  }

  // панель: секция «Нейросеть RIFE»
  frcAddSection({
    id: 'rife',
    html: `<div data-see="rife frc"><div class="vx-lab"><span>Нейросеть RIFE (уровни 4 и 5), загрузка весов для кусков</span></div>
      <div class="vx-note" data-rf-note></div></div>
      <div data-see="rfDs frc"><div class="vx-lab"><span>Разрешение сети</span></div>
      <div class="vx-seg" data-rf-ds><button type="button" data-v="0">По уровню</button><button type="button" data-v="4">1/4</button><button type="button" data-v="2">1/2</button><button type="button" data-v="1">Полное</button></div></div>
      <div class="vx-seg" data-see="rife frc"><button type="button" data-rf-load>Загрузить модель…</button><button type="button" data-rf-del>Удалить модели</button></div>
      <input type="file" accept=".onnx,.bin" multiple hidden data-rf-file>`,
    bind(el) {
      const fi = el.querySelector('[data-rf-file]');
      el.querySelectorAll('[data-rf-ds] button').forEach((b) => b.addEventListener('click', () => { frcSet('rfDs', +b.dataset.v); if (st && st.frc) st.frc.have = false; kick(); }));
      el.querySelector('[data-rf-load]').addEventListener('click', () => fi.click());
      fi.addEventListener('change', async () => {
        for (const f of fi.files) {
          const wg = /\.bin$/i.test(f.name);       // .bin = веса WGSL для «кусков» (rife425_wgsl_f16.bin), .onnx = модели ORT
          try { await ML.store.put(wg ? 'wgsl:' + f.name.replace(/\.bin$/i, '').toLowerCase() : f.name.replace(/\.onnx$/i, '').toLowerCase(), await f.arrayBuffer()); } catch (e) { RF.err = 'не удалось сохранить: ' + (e && e.message || e); RF.status = 'error'; }
        }
        fi.value = '';
        TL.status = 'idle'; TL.noneChecked = false; TL.errKey = ''; TL.wname = '';
        RF.status = 'idle'; RF.noneChecked = false; RF.errKey = ''; RF.dims = null;
        await rfRefreshModels();
        if (st && st.frc) st.frc.have = false;
        kick();
      });
      el.querySelector('[data-rf-del]').addEventListener('click', async () => {
        if (!confirm('Удалить загруженные модели RIFE из хранилища страницы?')) return;
        for (const m of RF.models) await ML.store.del(m.key);
        if (RF.sess) { try { await RF.sess.release(); } catch (e) { /* ок */ } RF.sess = null; }
        RF.status = 'idle'; RF.noneChecked = false; RF.dims = null;
        TL.status = 'idle'; TL.noneChecked = false; TL.errKey = ''; TL.wname = '';
        tlFreeNets(); if (TL.wbuf) { TL.wbuf.destroy(); TL.wbuf = null; }
        await rfRefreshModels();
        if (st && st.frc) st.frc.have = false;
        kick();
      });
    },
    sync(el) {
      const mb = (n) => (n / 1048576).toFixed(1) + ' МБ';
      const lines = [];
      lines.push('Модели: ' + (RF.models.length ? RF.models.map((m) => m.key + ' ' + mb(m.size)).join(', ') : 'нет (кнопка ниже: rife425_h.onnx или rife425.onnx для уровней 4 и 5; rife425_wgsl_f16.bin для кусков)'));
      if (RF.status === 'loading') lines.push('Загрузка ORT и модели…');
      if (RF.status === 'none') lines.push('Модель не загружена: «Быстрая» и «Подробная» работают как «Тщательная».');
      if (RF.status === 'error') lines.push('Ошибка: ' + RF.err + ' (пока работает «Тщательная»)');
      if (RF.status === 'ready') lines.push(`Готово: ${RF.model}, сетка ${RF.dims}, ORT ${ML.ORT_VER} (${ML.state.how || 'не загружен'}).`);
      el.querySelector('[data-rf-note]').textContent = lines.join('\n');
      el.querySelector('[data-rf-del]').disabled = !RF.models.length;
      el.querySelectorAll('[data-rf-ds] button').forEach((b) => b.classList.toggle('on', +b.dataset.v === (S.rfDs | 0)));
    },
  });
