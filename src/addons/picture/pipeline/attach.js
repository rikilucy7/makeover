//! подключение к <video>: холст, текстуры, размеры, отключение
  // ======================================================================
  // Тракт для одного <video>
  // ======================================================================
  let st = null;
  let attaching = null;

  async function attach(video) {
    if (attaching === video) return;
    attaching = video;
    detach();
    let g;
    try { g = await getGpu(); } finally { attaching = null; }
    if (!video.isConnected) return;    // пока ждали видеокарту, видео убрали (выключенный доп проверяет сборка)
    const { device } = g;
    const canvas = document.createElement('canvas');
    canvas.className = 'vx-canvas';
    const ctx = canvas.getContext('webgpu');
    ctx.configure({ device, format: g.format, alphaMode: 'opaque' });
    const prov = video.parentElement;
    if (getComputedStyle(prov).position === 'static') prov.style.position = 'relative';
    video.after(canvas);

    const ub = (size) => device.createBuffer({ size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const histBytes = HIST_BINS * 4;
    st = {
      video, canvas, ctx, dead: false, frame: 0, ms: 0, msSrc: g.ts ? 'gpu' : 'wall', raf: 0, cssKey: '',
      outW: 0, outH: 0, pw: 0, ph: 0, vw: 0, cuts: 0, vis: false, pageFilter: '', pass: false,
      fi: 1000 / 24, lastMT: -1, msHist: [], born: 0, eased: [], cut: null, vain: {}, easeT: 0, dropLog: [], lagLog: [], calmT: 0, probeN: 0, probeTex: null, quietUntil: 0, base: 0, baseT: 0, fiLog: [], fiDrop: 0, lastW: 0, jump: false, trial: 0, soft: false, fadeT: 0,   // интервал кадров видео, последние замеры GPU, шаги облегчения, потерянные кадры за окно
      A: { ...AUTO_START }, scene: null, prevNorm: null, statsT: 0,
      ubDown: ub(16), ubBlurH: ub(16), ubBlurV: ub(16), ubCoef: ub(16), ubP: ub(192),
      planHead: 0, planAcc: 0, hdrKey: '',          // ресурсы HDR создаёт hdrEnsure по первой карте источников
      hPeak: [], hArea: 0, hFlash: 0, hFire: 0, T: 0.3, Tset: false, hIdle: false, hIdleAt: 0, hSeen: 0, hWake: 0, hIdleMs: 0, hIdleT: 0, snd: null,
      pollId: 0, probeId: 0, probeT: 0, slow: false, slowN: 0, iv: [], fastN: 0, pts: null, sync: false, pollErr: 0,
      dbgBusy: false, dbgVals: null, inFlight: 0, held: false, vfc: 0, waitQ: 0, relieved: false, vh: video.videoHeight, dhKey: '',
      hdrCfg: false, hdrHave: false, hdrReset: true, hI: 0, hdrCutSeen: 0,
      snap: { key: '', tex: null, W: 0, H: 0, bpr: 0, pool: [], ring: [], mt: -1 }, dbgRbM: null, srcView: null,
      ubDown2: ub(16), ubB16H: ub(16), ubB16V: ub(16), ubMinH: ub(16), ubB4H: ub(16), ubB4V: ub(16),
      dh: { A: [0.9, 0.9, 0.9], mul: 0, have: false, tmean: 1, t: 0 },
      dhHist: device.createBuffer({ size: 4096, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST }),
      rbA: [0, 1].map(() => ({ busy: false, buf: device.createBuffer({ size: 4096, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }) })),
      hist: device.createBuffer({ size: histBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST }),
      rb: [0, 1, 2].map(() => ({ busy: false, buf: device.createBuffer({ size: histBytes + 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }) })),
      qs: g.ts ? device.createQuerySet({ type: 'timestamp', count: 2 }) : null,
      qsBuf: g.ts ? device.createBuffer({ size: 256, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }) : null,
      dropped0: video.getVideoPlaybackQuality?.().droppedVideoFrames || 0,
      ro: new ResizeObserver(() => kick()),
      pilot: null, pilotMem: null,      // «Авто»: замер и память фильма
      frc: frcNew(), frcHard: false, zn: null, znReset: true, sr: null, srOn: false, srWhy: '', srErr: '', srA: null, srReset: true,
    };
    st.ro.observe(prov);
    easeTell();
    for (const ev of ['loadeddata', 'seeked', 'resize']) video.addEventListener(ev, vidEvent);
    for (const ev of JUMP_EV) video.addEventListener(ev, jumpEvent);
    // рендер только на новый кадр видео (rVFC): 24 fps видео на экране 120 Гц = 24 прогона цепочки в секунду, а не 120
    const my = st;     // цикл живёт ровно столько, сколько его подключение: на паузе запрос кадра ждёт, и после повторного подключения циклов стало бы два
    // новый кадр: mt = его время в фильме, shown = когда окажется на экране (оба могут не прийти)
    const onFrame = (mt, shown) => {
      const nowp = performance.now();
      let tB = shown;
      if (!(tB > 0) || Math.abs(tB - nowp) > 250) tB = nowp;
      st.frc.tB = tB;
      if (mt != null && !video.paused) {
        const rate = video.playbackRate || 1, dm = mt - st.lastMT, wall = (nowp - st.lastW) / 1000 * rate, was = st.lastMT >= 0 && !st.jump;
        st.lastW = nowp; st.jump = false;
        if (st.sync) {                                    // сменили источник кадров: шаг между разными часами не считаем
          st.sync = false;
          if (!was) { quiet(st); st.frcHard = true; }     // а после паузы и перемотки тишина нужна и тут
        }
        else if (was && dm > 0.004 && dm < 0.2) {
          learnFi(st, dm * 1000 / rate);
          st.frc.pairDt = Math.min(120, Math.max(8, dm * 1000 / (video.playbackRate || 1)));
        } else {
          // перемотка, пауза, скачок: потерянные кадры вокруг этого не считаем. Но если время фильма ушло на столько же, сколько прошло по часам,
          // это пропущенные кадры, та самая просадка: замеры не стираем. Пара кольца недействительна в обоих случаях
          if (!(was && dm >= 0 && dm < 3 && (dm <= 0.004 || Math.abs(dm - wall) < Math.max(0.35, wall * 0.3)))) quiet(st);
          st.frcHard = true; st.frc.pairDt = st.fi;
        }
        st.lastMT = mt;
      } else { st.lastMT = -1; quiet(st); st.frcHard = true; }
      safeRender(true);
    };
    const usePoll = () => my.slow && !video.paused && S.frc <= 0 && my.pollErr < POLL_ERR && typeof VideoFrame === 'function';
    const loop = (now, md) => {
      if (st !== my || my.dead) return;
      onFrame(md && md.mediaTime, md && md.expectedDisplayTime);
      if (my.dead) return;
      if (!video.paused && now - my.probeT > PROBE_MS) probeHz(my);
      if (!usePoll()) { my.vfc = video.requestVideoFrameCallback(loop); return; }
      my.pts = null; my.sync = true; my.iv.length = 0; my.fastN = 0;
      let last = 0;
      const poll = (t) => {
        if (st !== my || my.dead) return;
        my.pollId = 0;
        if (last) pollHz(my, t - last);
        const step = last ? Math.min(50, t - last) : 1000 / POLL_ON_HZ;
        last = t;
        if (!usePoll()) { my.sync = true; my.vfc = video.requestVideoFrameCallback(loop); return; }
        const ts = frameStamp(my, video);
        if (ts !== null && ts !== my.pts) { my.pts = ts; onFrame(ts / 1e6, t + step); }
        if (!my.dead) my.pollId = requestAnimationFrame(poll);
      };
      my.pollId = requestAnimationFrame(poll);
    };
    my.vfc = video.requestVideoFrameCallback(loop);
    kick();
  }

  // ---- откуда узнаём о новом кадре ------------------------------------------------------------------------------
  // Обычно requestVideoFrameCallback. Когда Chrome в энергосбережении держит страницу на 30 Гц, он теряет кадры (24 к/с выходят как 16–19):
  // тогда на каждом кадре страницы спрашиваем у видео отметку текущего кадра. Пороги с запасом: фильму 24 к/с нужно 48 Гц
  const POLL_ON_HZ = 43, POLL_OFF_HZ = 47, PROBE_MS = 2000, PROBE_N = 9, POLL_ERR = 30;

  const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];

  // короткий замер частоты страницы; две медленные пробы подряд = страница и правда медленная, а не занята на миг
  function probeHz(s) {
    if (s.probeId || document.hidden) return;
    s.probeT = performance.now();
    const t = [];
    const step = (now) => {
      if (st !== s || s.dead) return;
      t.push(now);
      if (t.length <= PROBE_N) { s.probeId = requestAnimationFrame(step); return; }
      s.probeId = 0;
      const hz = 1000 / median(t.slice(1).map((x, i) => x - t[i]));
      if (hz >= POLL_ON_HZ) { s.slowN = 0; if (hz > POLL_OFF_HZ) s.slow = false; return; }
      if (++s.slowN >= 2) s.slow = true; else s.probeT -= PROBE_MS - 300;
    };
    s.probeId = requestAnimationFrame(step);
  }

  // при опросе частоту видно по самому циклу: два быстрых окна подряд (зарядка, другой экран) возвращают rVFC
  function pollHz(s, dt) {
    s.iv.push(dt);
    if (s.iv.length < 12) return;
    s.fastN = 1000 / median(s.iv) > POLL_OFF_HZ ? s.fastN + 1 : 0;
    s.iv.length = 0;
    if (s.fastN >= 2) { s.slow = false; s.slowN = 0; s.probeT = performance.now(); }
  }

  // отметка кадра, который сейчас на экране (мкс); VideoFrame держит буфер декодера, поэтому закрываем сразу
  function frameStamp(s, video) {
    if (video.readyState < 2) return null;
    let f = null;
    try { f = new VideoFrame(video); s.pollErr = 0; return f.timestamp; } catch (e) { s.pollErr++; return null; } finally { f?.close(); }
  }

  function destroyRes(s) {
    s.rv?.destroy(); s.rv = null;
    DEPTH.free();
    s.dpPre?.destroy(); s.dpPre = null;
    for (const t of [s.mid, s.ae, s.sh, s.qY, s.qT, s.qM, s.qAB, s.q16A, s.q16B]) t?.destroy();
    dhFree(s);
    hdrFree(s);
    frcFree(s);
    s.xp?.destroy(); s.xp = null;
    znFree(s);
    srFree(s);
    if (s.an) { s.an.quit = false; anFree(s); }
    dgFree(s);
    r4Free(s);
    gpuTimerFree(s.anT); s.anT = null;
    s.probeTex?.destroy();
    pilotFree(s);
  }

  // всё, что осталось у <video> на видеокарте: буферы, текстуры, замеры времени. Без этого каждое выключение допа оставляло ~45 буферов
  function freeAll(s) {
    const kinds = [GPUBuffer, GPUTexture, GPUQuerySet];
    const free = (x) => {
      if (!x || typeof x !== 'object') return;
      if (kinds.some((K) => x instanceof K)) x.destroy();
      else if (Array.isArray(x)) x.forEach(free);
      else if (x.buf) free(x.buf);
    };
    Object.values(s).forEach(free);
    try { s.ctx.unconfigure(); } catch (e) { /* устройства уже нет */ }
  }

  // всё, что держит тракт живым: наблюдатель, слушатели <video>, цикл по кадрам, холст, ресурсы видеокарты
  function release(s) {
    if (s.freed) return;
    s.dead = s.freed = true;
    easeTell();
    s.ro.disconnect();
    for (const ev of ['loadeddata', 'seeked', 'resize']) s.video.removeEventListener(ev, vidEvent);
    for (const ev of JUMP_EV) s.video.removeEventListener(ev, jumpEvent);
    s.video.cancelVideoFrameCallback?.(s.vfc);
    cancelAnimationFrame(s.raf);
    cancelAnimationFrame(s.pollId);
    cancelAnimationFrame(s.probeId);
    clearTimeout(s.fadeT);
    s.canvas.remove();
    try { destroyRes(s); freeAll(s); } catch (e) { console.warn('[vx] ресурсы', e); }
  }

  function detach() {
    if (!st) return;
    srStillDrop();
    release(st);
    anSaid.clear();
    document.documentElement.classList.remove('vx-on');
    st = null;
  }

  // сбой (шейдер, видеокарта): всё освобождаем и пробуем снова через gpuAgain. st остаётся мёртвым, чтобы tick() не подключал заново сразу
  function fail(e) {
    console.error('[vx]', (e && e.message) || e);
    lastError = String((e && e.message) || e);
    // упало на только что включённой сети «Аниме»: переподключаемся уже без неё
    if (st && st.an && st.an.set && st.an.set.n < AN_WARM + AN_SAMPLES) anBroken = lastError;
    if (st && !st.freed) { release(st); gpuAgain(st, lastError); }
    document.documentElement.classList.remove('vx-on');
    syncUi();
  }

  const JUMP_EV = ['seeking', 'pause', 'emptied'];
  function jumpEvent(e) { if (st) { st.jump = true; if (e.type === 'pause' && st.dg && st.dg.set && st.dg.set.behind) kick(); if (e.type === 'emptied') { DEPTH.free(); r4Free(st); pilotReset(st, true); if (st.dg && st.dg.set) st.dg.set.have = false; dgWake(st, 'новый фильм', false); st.srHide = false; if (st.an) { st.an.quit = false; st.an.vkey = ''; st.an.want = ''; st.an.token++; }st.fi = 1000 / 24; st.fiLog.length = 0; st.base = 0; st.waitQ = 0; st.relieved = false; st.vh = 0; } } }

  // кадр сменился не по rVFC (перемотка, новый файл, смена размера): карту HDR считаем заново, без сглаживания с прошлым
  function vidEvent(e) {
    if (st) { if (e.type === 'seeked') { pilotReset(st); dgWake(st, 'перемотка', false); } easeVideo(st); st.hdrHave = false; st.snap.ring.length = 0; st.frc.have = false; if (st.sr) st.sr.have = false; if (st.an && st.an.set) st.an.set.have = false; if (st.dg && st.dg.set) st.dg.set.have = false; }       // перемотка или новый файл: старый буфер пометок к новому месту не относится
    kick();
  }

  function kick() {
    if (!st || st.raf || st.dead) return;
    st.raf = requestAnimationFrame(() => { if (st) { st.raf = 0; safeRender(false); } });
  }

  function safeRender(newFrame) {
    try { render(newFrame); } catch (e) { fail(e); }
  }

  // soft: холст растворяется в обычном видео и обратно (облегчение), остальное сразу
  const FADE = 200;
  function setVisible(on, soft) {
    if (on === st.vis) return;
    if (on) syncPageFilter();
    st.vis = on;
    if (!on) lagPublish(0);                  // играет само видео: звуку ждать нечего
    const c = st.canvas.style;
    clearTimeout(st.fadeT);
    c.transition = soft ? `opacity ${FADE}ms linear` : 'none';
    if (!soft) { c.opacity = ''; c.visibility = on ? 'visible' : 'hidden'; }
    else if (on) { c.transition = 'none'; c.opacity = '0'; c.visibility = 'visible'; void st.canvas.offsetWidth; c.transition = `opacity ${FADE}ms linear`; c.opacity = '1'; }
    else { c.opacity = '0'; st.fadeT = setTimeout(() => { c.visibility = 'hidden'; }, FADE + 30); }
    document.documentElement.classList.toggle('vx-on', on);
  }

  function mkTex(w, h, format, extra = 0) {
    return gpu.device.createTexture({ size: [w, h], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | extra });
  }

  // Зум «Кадра» растягивает холст за края плеера: при фильме 2,4:1 это четверть кадра и больше. Полноразмерные проходы считают только видимую
  // часть с запасом SEEN_PAD точек (соседи для резкости и масштабирования). Если плеер лишнее не обрезает, считаем всё
  const SEEN_PAD = 8;
  function seenRect(box, pr, clip) {
    if (!clip) return null;
    const x0 = Math.max(0, (pr.left - box.x) / box.w), x1 = Math.min(1, (pr.right - box.x) / box.w);
    const y0 = Math.max(0, (pr.top - box.y) / box.h), y1 = Math.min(1, (pr.bottom - box.y) / box.h);
    if (!(x1 > x0 && y1 > y0) || (x1 - x0) * (y1 - y0) > 0.97) return null;
    return [x0, y0, x1, y1];
  }
  function cutOf(r, w, h) {
    if (!r) return undefined;
    const x = Math.max(0, Math.floor(r[0] * w) - SEEN_PAD), y = Math.max(0, Math.floor(r[1] * h) - SEEN_PAD);
    return [x, y, Math.min(w, Math.ceil(r[2] * w) + SEEN_PAD) - x, Math.min(h, Math.ceil(r[3] * h) + SEEN_PAD) - y];
  }

  const bindOf = (pipe, entries) => gpu.device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: entries.map((resource, binding) => ({ binding, resource })) });

  // Adaptive Sharpen: полноразмерная карта (яркость, граница) и привязки. Создаются при первом проходе Adaptive
  function aeEnsure(s) {
    if (s.ae) return;
    s.ae = mkTex(s.pw, s.ph, 'rg16float');
    s.bgEdge = bindOf(gpu.pipes.aedge, [s.midView]);
    s.bgAdapt = bindOf(gpu.pipes.adapt, [s.midView, s.ae.createView(), { buffer: s.ubP }]);
  }

  // дымка: текстуры 1/4 и привязки. Создаются при первом включении «Убрать дымку» (до этого главный шейдер видит пустышку)
  function dhEnsure(s) {
    const key = s.vw + 'x' + s.vh;
    if (s.dhKey === key) return;
    dhFree(s);
    s.dhKey = key;
    const { device, pipes, sampler } = gpu, bg = bindOf;
    // дымка: (R,G,B,min) → минимум по осям → (Y,Y²,D,Y·D) → размытие → коэффициенты a,b
    s.dhA = mkTex(s.qw, s.qh, 'rgba16float');
    s.dhB = mkTex(s.qw, s.qh, 'r16float');
    s.dhC = mkTex(s.qw, s.qh, 'rgba16float');
    s.dhT = mkTex(s.qw, s.qh, 'rgba16float');
    s.dhM = mkTex(s.qw, s.qh, 'rgba16float');
    s.dhAB = mkTex(s.qw, s.qh, 'rg16float');
    const DH_SIGMA = 5;
    s.bgMinH = bg(pipes.minH, [s.dhA.createView(), { buffer: s.ubMinH }]);
    s.bgMinV = bg(pipes.minV, [s.dhB.createView(), s.qY.createView()]);
    s.bgB4H = bg(pipes.blur4, [sampler, s.dhC.createView(), { buffer: s.ubB4H }]);
    s.bgB4V = bg(pipes.blur4, [sampler, s.dhT.createView(), { buffer: s.ubB4V }]);
    s.bgCoefT = bg(pipes.coefT, [s.dhM.createView()]);
    s.bgHistA = bg(pipes.histA, [s.dhA.createView(), s.dhC.createView(), { buffer: s.dhHist }]);
    s.dhABView = s.dhAB.createView();
    device.queue.writeBuffer(s.ubMinH, 0, new Int32Array([1, 0, 0, 0]));
    device.queue.writeBuffer(s.ubB4H, 0, new Float32Array([1 / s.qw, 0, DH_SIGMA, 0]));
    device.queue.writeBuffer(s.ubB4V, 0, new Float32Array([0, 1 / s.qh, DH_SIGMA, 0]));
  }
  function dhFree(s) {
    for (const t of [s.dhA, s.dhB, s.dhC, s.dhT, s.dhM, s.dhAB]) t?.destroy();
    s.dhA = s.dhB = s.dhC = s.dhT = s.dhM = s.dhAB = s.dhABView = null;
    s.dhKey = '';
  }

  // HDR: карта источников света, свечение, противотень, отладка и пометки. Создаётся по первой карте (HDR или сеть на огне)
  function hdrEnsure(s) {
    const key = s.vw + 'x' + s.vh;
    if (s.hdrKey === key) return;
    hdrFree(s);
    s.hdrKey = key;
    const { device, pipes, sampler } = gpu, bg = bindOf;
    const ub = (size) => device.createBuffer({ size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const small = (size, usage) => device.createBuffer({ size, usage });
    Object.assign(s, {
      ubHsrc: ub(16), ubHEma: ub(64), ubHDbg: ub(48), ubHW: [ub(16), ub(16)], ubCs: [ub(16), ub(16)], ubPlan: ub(32), ubHM: [0, 1, 2, 3].map(() => ub(32)), ubHDome: [ub(16), ub(16)],
      ubSnap: ub(16), ubSnapBig: ub(16),
      hpkBuf: small(16, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST),
      cutBuf: small(16, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST),
      rbH: [0, 1].map(() => ({ busy: false, buf: small(16, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST) })),
      dbgBuf: small(256, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC),
      dbgRb: small(256, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST),
    });
    // HDR-карта: блоки 4×4 (кадр 1/4) → окружение σ ≈ 24 px (кадр 1/16) и открытие по максимуму → контекст со сглаживанием во времени
    s.hdrHave = false;
    s.hH0 = mkTex(s.qw, s.qh, 'rgba16float');       // блок: (средняя, выбитые, яркие, перепады)
    s.hH1 = mkTex(s.qw, s.qh, 'rgba16float');       // блок: (максимум B, доля горячих, огонь)
    s.hHC = mkTex(s.qw, s.qh, 'rgba16float');       // блок: энергия горячих пикселей
    s.hWA = mkTex(s.q16w, s.qh, 'rgba16float');     // размытие по x карты 0 и карты 1
    s.hWB = mkTex(s.q16w, s.qh, 'rgba16float');
    s.hW = mkTex(s.q16w, s.q16h, 'rgba16float');    // окружение (σ ≈ 24 px) карты 0
    s.hW1 = mkTex(s.q16w, s.q16h, 'rgba16float');   // окружение карты 1 (плотность огня)
    s.hMA = mkTex(s.qw, s.qh, 'r16float');
    s.hMB = mkTex(s.qw, s.qh, 'r16float');
    s.hDA = mkTex(s.qw, s.qh, 'r16float');          // купол: расстояние до не яркого блока вдоль x
    s.hD = mkTex(s.qw, s.qh, 'r16float');           // купол: глубина внутри яркого пятна (блоки)
    s.hE = [mkTex(s.qw, s.qh, 'rgba16float'), mkTex(s.qw, s.qh, 'rgba16float')];
    s.hEView = s.hE.map((t) => t.createView());
    s.hS = [mkTex(s.qw, s.qh, 'rgba16float'), mkTex(s.qw, s.qh, 'rgba16float')];   // медленный фон (рост яркости) и средняя яркость блока, по кадрам
    s.hSView = s.hS.map((t) => t.createView());
    s.hGs = mkTex(s.qw, s.qh, 'rgba16float');       // источник свечения (избыточная энергия) и усиление блока в альфе
    s.hGA = mkTex(s.q16w, s.qh, 'rgba16float');
    s.hG = mkTex(s.q16w, s.q16h, 'rgba16float');    // размытое свечение
    s.hGView = s.hG.createView();
    s.hCA = mkTex(s.q16w, s.q16h, 'r16float');     // противотень: поле подъёма вокруг (по x, затем по y)
    s.hCs = [mkTex(s.q16w, s.q16h, 'r16float'), mkTex(s.q16w, s.q16h, 'r16float')];   // по кругу: прошлое поле сглаживается с новым
    s.hCi = 0;
    s.hCViews = s.hCs.map((t) => t.createView());
    device.queue.writeBuffer(s.ubCs[0], 0, new Float32Array([1, 0, 1, 1]));
    device.queue.writeBuffer(s.ubCs[1], 0, new Float32Array([0, 1, 0, 0]));
    s.bgCs = [bg(pipes.csb, [sampler, s.hGView, { buffer: s.ubCs[0] }, s.hCViews[1], { buffer: s.cutBuf }]),
      ...[0, 1].map((i) => bg(pipes.csb, [sampler, s.hCA.createView(), { buffer: s.ubCs[1] }, s.hCViews[1 - i], { buffer: s.cutBuf }]))];
    s.bgHWide = [bg(pipes.hwide2, [sampler, s.hH0.createView(), s.hH1.createView(), { buffer: s.ubHW[0] }]), bg(pipes.hwide2, [sampler, s.hWA.createView(), s.hWB.createView(), { buffer: s.ubHW[1] }])];
    s.bgGlow = [bg(pipes.hwide, [sampler, s.hGs.createView(), { buffer: s.ubHW[0] }]), bg(pipes.hwide, [sampler, s.hGA.createView(), { buffer: s.ubHW[1] }])];
    s.bgHpk = [0, 1].map((i) => bg(pipes.hpk, [s.hGs.createView(), s.hEView[i], { buffer: s.hpkBuf }]));
    device.queue.writeBuffer(s.ubHW[0], 0, new Float32Array([1, 0, 0, 0]));
    device.queue.writeBuffer(s.ubHW[1], 0, new Float32Array([0, 1, 0, 0]));
    // открытие по максимуму B: эрозия (по x, по y) → дилатация (по x, по y); окно ≈ 4–4,5% высоты кадра: пятна меньше него исчезают
    const mr = Math.min(6, Math.max(2, Math.round(s.qh * 0.018)));
    s.bgHM = [bg(pipes.morph, [s.hH1.createView(), { buffer: s.ubHM[0] }]), bg(pipes.morph, [s.hMA.createView(), { buffer: s.ubHM[1] }]),
      bg(pipes.morph, [s.hMB.createView(), { buffer: s.ubHM[2] }]), bg(pipes.morph, [s.hMA.createView(), { buffer: s.ubHM[3] }])];
    // дилатация на 2 блока шире эрозии: у круглых пятен квадратное окно оставляет дуги на крайних точках, их нужно накрыть
    [[1, 0, 0, 0, mr], [0, 1, 0, 0, mr], [1, 0, 1, 0, mr + 2], [0, 1, 1, 0, mr + 2]].forEach(([dx, dy, mode, ch, r], i) =>
      device.queue.writeBuffer(s.ubHM[i], 0, new Int32Array([dx, dy, r, mode, ch, 0, 0, 0])));
    s.hDView = s.hD.createView();
    s.bgHDome = [bg(pipes.hdome, [s.hH0.createView(), { buffer: s.ubHDome[0] }]), bg(pipes.hdome, [s.hDA.createView(), { buffer: s.ubHDome[1] }])];
    device.queue.writeBuffer(s.ubHDome[0], 0, new Int32Array([0, 32, 0, 0]));
    device.queue.writeBuffer(s.ubHDome[1], 0, new Int32Array([1, 32, 0, 0]));
    s.bgHcm = [0, 1].map((i) => bg(pipes.hcm, [sampler, s.hH0.createView(), s.hW.createView(), s.hMB.createView(), s.hH1.createView(), s.hW1.createView(), s.hHC.createView(), s.hEView[i], { buffer: s.ubHEma }, s.hSView[i], s.hDView, { buffer: s.cutBuf }]));
    s.planN = Math.ceil(s.qw / 16) * Math.ceil(s.qh / 16);
    s.planBuf = device.createBuffer({ size: 16 + s.planN * PLAN_SLOTS * 4, usage: GPUBufferUsage.STORAGE });
    s.hdrReset = true;                                // кольцо рисунков пустое
    s.bgHcut = [0, 1].map((i) => bg(pipes.hcut, [s.hH0.createView(), s.hSView[i], { buffer: s.cutBuf }, { buffer: s.planBuf }, { buffer: s.ubPlan }]));
    s.bgHplan = bg(pipes.hplan, [{ buffer: s.cutBuf }, { buffer: s.planBuf }, { buffer: s.ubPlan }]);
    device.queue.writeBuffer(s.ubHsrc, 0, new Float32Array([s.vw / s.qw, s.vh / s.qh, 0.84, 0]));
  }
  // пока дымку не включали, в привязке 4 главного шейдера пустышка 1×1 (он читает её только при dhOmega > 0)
  const dhNone = () => (gpu.noDh ||= mkTex(1, 1, 'rg16float').createView());
  const HDR_RES = ['hH0', 'hH1', 'hHC', 'hWA', 'hWB', 'hW', 'hW1', 'hMA', 'hMB', 'hDA', 'hD', 'hGs', 'hGA', 'hG', 'hCA', 'hCs', 'hE', 'hS', 'planBuf', 'ubHsrc', 'ubHEma', 'ubHDbg', 'ubHW', 'ubCs',
    'ubPlan', 'ubHM', 'ubHDome', 'ubSnap', 'ubSnapBig', 'hpkBuf', 'cutBuf', 'rbH', 'dbgBuf', 'dbgRb', 'dbgRbM'];
  function hdrFree(s) {
    snapFree(s);
    const free = (x) => { if (Array.isArray(x)) x.forEach(free); else if (x?.buf) x.buf.destroy(); else x?.destroy?.(); };
    for (const k of HDR_RES) { free(s[k]); s[k] = null; }
    s.hEView = s.hSView = s.hGView = s.hCViews = s.hDView = null;
    s.hdrKey = ''; s.hdrHave = false; s.hCOn = false;
  }

  // где реально нарисован кадр внутри <video> (object-fit: contain)
  function layout() {
    const { video: v, canvas } = st;
    const pr = v.parentElement.getBoundingClientRect();
    const vr = v.getBoundingClientRect();
    const ar = v.videoWidth / v.videoHeight;
    let x = vr.left - pr.left, y = vr.top - pr.top, w = vr.width, h = vr.height;
    if (w / h > ar) { const nw = h * ar; x += (w - nw) / 2; w = nw; }
    else { const nh = w / ar; y += (h - nh) / 2; h = nh; }

    const dpr = window.devicePixelRatio || 1;
    let ow = Math.max(1, Math.round(w * dpr)), oh = Math.max(1, Math.round(h * dpr));
    let fw = 0, fh = 0;
    if (S.snap) {
      // холст ровно по пикселям экрана, браузер его не пересэмплирует. Где браузер рисует сам <video> (измерено снимками при
      // масштабе 1 / 1,5 / 2, с зумом и без): место и размер картинки внутри рамки округлены до целых точек ДО зума, потом
      // зум, и ещё раз округляется начало. Размер после зума дробный: холст берёт целый, а долю пикселя добирает итоговый проход
      const zoom = (r, o) => { const k = o ? r / o : 1; return (Math.abs(k - 1) < 0.002 ? 1 : k) / dpr; };
      const zx = zoom(vr.width, v.offsetWidth), zy = zoom(vr.height, v.offsetHeight);
      const rn = (n) => Math.floor(n + 0.5 + 1e-3);
      const ax = rn((vr.left + rn((x + pr.left - vr.left) / zx) * zx) * dpr), ay = rn((vr.top + rn((y + pr.top - vr.top) / zy) * zy) * dpr);
      fw = rn(w / zx) * zx * dpr; fh = rn(h / zy) * zy * dpr;
      ow = Math.max(1, Math.round(fw)); oh = Math.max(1, Math.round(fh));
      x = ax / dpr - pr.left; y = ay / dpr - pr.top; w = ow / dpr; h = oh / dpr;
    }
    // при обработке в размере экрана (видео больше экрана) итоговый проход идёт 1:1: второй раз не пересэмплируем
    st.needH = oh;
    // с «Аниме» «видео» для дальнейших проходов = кадр после сетей (обычно вдвое крупнее)
    const an = anWanted(st) && st.an && st.an.set;
    const [srcW, srcH] = an && an.w === v.videoWidth && an.h === v.videoHeight ? [an.aw, an.ah] : [v.videoWidth, v.videoHeight];
    const one = ow < srcW || oh < srcH;
    st.fitX = fw && !one ? ow / fw - 1 : 0; st.fitY = fh && !one ? oh / fh - 1 : 0;
    const key = [x, y, w, h].map((n) => Math.round(n * 64)).join();
    if (key !== st.cssKey) {
      st.cssKey = key;
      Object.assign(canvas.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    }
    const clip = getComputedStyle(v.parentElement).overflow;
    st.seen = seenRect({ x: x + pr.left, y: y + pr.top, w, h }, pr, /hidden|clip/.test(clip));
    st.needW = ow; st.baseW = Math.min(pr.width, pr.height * ar) * dpr;   // для надписи в панели: ширина кадра на экране до потолка и без увеличения
    if (ow > MAX_OUT_W) { oh = Math.round(oh * MAX_OUT_W / ow); ow = MAX_OUT_W; }
    const { device, pipes, sampler } = gpu;
    const bg = (pipe, entries) => device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: entries.map((resource, binding) => ({ binding, resource })),
    });

    if (ow !== st.outW || oh !== st.outH) {
      st.outW = ow; st.outH = oh;
      if (!st.trial) easeRemeasure(st);            // другой размер холста: замеры заново, снятое остаётся (в репетиции холст просто догоняет размер)
      canvas.width = ow; canvas.height = oh;
    }

    // разрешение обработки: родное разрешение видео; если экран меньше видео, то размер экрана (дальше только 1:1)
    const [pw, ph] = one ? [ow, oh] : [srcW, srcH];
    if (pw !== st.pw || ph !== st.ph) {
      st.pw = pw; st.ph = ph;
      for (const t of [st.mid, st.ae, st.sh]) t?.destroy();
      st.ae = null;
      st.mid = mkTex(pw, ph, 'rgba16float', GPUTextureUsage.COPY_SRC);    // результат главного шейдера (в альфе маска кожи)
      st.sh = mkTex(pw, ph, 'rgba16float', GPUTextureUsage.COPY_SRC);     // после резкости
      st.midView = st.mid.createView();
      st.shView = st.sh.createView();
      st.bgRcas = bg(pipes.rcas, [st.midView, { buffer: st.ubP }]);
    }

    if (v.videoWidth !== st.vw || v.videoHeight !== st.vh) {
      st.vw = v.videoWidth; st.vh = v.videoHeight;
      st.qw = Math.max(1, Math.round(st.vw / 4)); st.qh = Math.max(1, Math.round(st.vh / 4));
      for (const t of [st.qY, st.qT, st.qM, st.qAB, st.q16A, st.q16B]) t?.destroy();
      dhFree(st);
      hdrFree(st);
      st.qY = mkTex(st.qw, st.qh, 'rg16float');
      // основа guided filter размыта на σ ≥ 3 точек кадра 1/4: у 4K её хватает на сетке 1/8, это вчетверо дешевле (радиус в точках видео тот же)
      const gk = st.vw > 2600 ? 2 : 1, gw = Math.ceil(st.qw / gk), gh = Math.ceil(st.qh / gk);
      st.qT = mkTex(gw, gh, 'rg16float');
      st.qM = mkTex(gw, gh, 'rg16float');
      st.qAB = mkTex(gw, gh, 'rg16float');
      st.bgBlurH1 = bg(pipes.blur, [sampler, st.qY.createView(), { buffer: st.ubBlurH }]);
      st.bgBlurV = bg(pipes.blur, [sampler, st.qT.createView(), { buffer: st.ubBlurV }]);
      st.bgCoef = bg(pipes.coef, [st.qM.createView(), { buffer: st.ubCoef }]);
      st.bgBlurH2 = bg(pipes.blur, [sampler, st.qAB.createView(), { buffer: st.ubBlurH }]);
      st.bgHist = bg(pipes.hist, [st.qY.createView(), { buffer: st.hist }]);
      st.qMView = st.qM.createView();

      // «Объём»: кадр 1/16 и его размытие
      st.q16w = Math.max(1, Math.ceil(st.qw / 4)); st.q16h = Math.max(1, Math.ceil(st.qh / 4));
      st.q16A = mkTex(st.q16w, st.q16h, 'rg16float');
      st.q16B = mkTex(st.q16w, st.q16h, 'rg16float');
      st.bgDown2 = bg(pipes.down2, [sampler, st.qY.createView(), { buffer: st.ubDown2 }]);
      st.bgB16H = bg(pipes.blur, [sampler, st.q16A.createView(), { buffer: st.ubB16H }]);
      st.bgB16V = bg(pipes.blur, [sampler, st.q16B.createView(), { buffer: st.ubB16V }]);
      st.q16View = st.q16A.createView();
      device.queue.writeBuffer(st.ubDown2, 0, new Float32Array([1 / st.qw, 1 / st.qh, 0, 0]));
      device.queue.writeBuffer(st.ubB16H, 0, new Float32Array([1 / st.q16w, 0, 2.5, 0]));
      device.queue.writeBuffer(st.ubB16V, 0, new Float32Array([0, 1 / st.q16h, 2.5, 0]));

      device.queue.writeBuffer(st.ubDown, 0, new Float32Array([1 / st.vw, 1 / st.vh, 0, 0]));
      device.queue.writeBuffer(st.ubCoef, 0, new Float32Array([GUIDED_EPS, 0, 0, 0]));
    }
  }
