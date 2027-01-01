//! плавность: ресурсы, поток, показ на частоте экрана, задержка звука (__vxFrc)
  // ======================================================================
  // Плавность (интерполяция кадров): ресурсы, кадр, показ на частоте экрана, авто-облегчение
  // Уровни: 0 Выкл · 1 Только проезды · 2 Классика · 3 Классика+ (уточнение на 1/2 в местах, где поток неуверен) · 4 и 5 RIFE (отдельной версией).
  // Выкл = ровно прежний путь (ни ресурсов, ни проходов, ни rAF-цикла). Включено: цепочка vx считается на кадр видео, как раньше; результат
  // копируется в кольцо из двух кадров (A, B), считается поток A↔B на кадре 1/4, а на каждый кадр экрана варп рисует кадр между A и B
  // (фаза t по времени показа) и отдаёт итоговому проходу vx. Картинка идёт с отставанием на один интервал кадров видео (звук задерживает kinopub-audio).
  // ======================================================================
  const FRC_S0 = 4;                      // шаг ячеек потока на уровне 1/4 (пиксели этого уровня)
  const FRC_R = 4;                       // радиус перебора на грубейшем уровне
  const FRC_GATE = 0.035;                // «Классика+»: тонкий уровень считается только там, где остаток грубого потока выше
  const FRC_MAX = 6;                     // самый высокий уровень (4 и 5 = RIFE через ORT, если загружена модель; 6 = RIFE на кусках; иначе считаются как 3)
  const FRC_THR = [0.08, 0.22];          // разница цвета, при которой доверие к потоку падает с 1 до 0
  const FRC_NAMES = ['Выкл', 'Только проезды камеры', 'Обычная', 'Тщательная', 'Нейросеть на весь кадр: быстрая', 'Нейросеть на весь кадр: подробная', 'С нейросетью'];

  // секции панели плавности: другие модули (RIFE, потом «сетевая резкость по зонам») добавляют свои через frcAddSection / UW.__vxPanel.addSection
  // секция = { id, html, bind(el) (один раз), sync(el) (при обновлении панели) }
  const FRC_SECTIONS = [];
  function frcAddSection(sec) {
    if (FRC_SECTIONS.some((x) => x.id === sec.id)) return;
    FRC_SECTIONS.push(sec);
    if (POP.smooth) frcMountSection(sec);
  }
  // выставить наружу (UW объявлен ниже по файлу, поэтому вызывается из mountPanels, а не при разборе)
  let frcExposed = false;
  function frcExpose() {
    if (frcExposed) return;
    frcExposed = true;
    try { UW.__vxPanel = { addSection: frcAddSection, sync: () => frcSyncUi() }; UW.__vxML = ML; } catch (e) { /* без доступа извне */ }
  }

  // шейдеры и конвейеры создаются один раз на устройство; ошибка шейдера не роняет vx, плавность просто не включается
  function frcInit() {
    const g = gpu;
    if (g.frcP) return g.frcP;
    if (g.frcBuilding || g.frcErr) return null;
    g.frcBuilding = true;
    const { device, mk, mod } = g;
    device.pushErrorScope('validation');
    const p = {
      fp0: mk(FS_FP0, 'rgba16float'), fpn: mk(FS_FPN, 'rgba16float'), half: mk(FS_FPH, 'rgba16float'),
      flow: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_FLOW), entryPoint: 'cs' } }), warp: mk(FS_WARP, 'rgba16float'),
      stat: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_FSTAT), entryPoint: 'cs' } }),
      med: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_FMED), entryPoint: 'cs' } }),
      rfin: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_RFIN), entryPoint: 'cs' } }), rfwarp: mk(FS_RFWARP, 'rgba16float'),
    };
    device.popErrorScope().then((e) => {
      g.frcBuilding = false;
      if (e) { g.frcErr = e.message; console.error('[vx] плавность: шейдеры:', e.message); } else g.frcP = p;
      frcSyncUi();
      kick();
    });
    return null;
  }

  const frcNew = () => ({
    hz: 60, rafDt: 16.7, lastRaf: 0, rafId: 0, lastDraw: 0, miss: [], cap: 99, back: [], hold: BACK_HOLD, backT: -1e9, calmT: 0, have: false, iB: 0, pairOK: 0, tB: 0, pairDt: 41.7,
    rf: null, rfOn: false, srcN: 0, drawN: 0, srcFps: 0, outFps: 0, msFlow: 0, msDraw: 0, easeT: 0, key: '', fin: null, post: [], stat: null, statN: 0, pressure: '', skipped: 0,
    res: null, tl: null, tlOn: false, tlWant: false, tlStep: 0, tlWin: null,
  });

  function frcFreeRes(fr) {
    rfFreeStream(fr);
    tlFreeFrame(fr);
    const r = fr.res;
    if (!r) return;
    for (const t of [...r.R, r.out, r.dummy, ...r.Q.flat(), ...r.F[0], ...r.F[1], ...r.M, ...r.P]) t.destroy();
    for (const b of [r.fst, r.stRb, ...r.ubFP, r.ubWarp, r.ubStat, r.ubHalf]) b.destroy();
    for (const t of r.timers) { t.qs.destroy(); t.buf.destroy(); t.rb.destroy(); }
    fr.res = null; fr.fin = null; fr.have = false;
  }

  function frcFree(s) { if (s.frc) { s.frc.dead = true; frcFreeRes(s.frc); } }

  // ресурсы под размеры обработки (pw×ph), кадра 1/4 (qw×qh) и режим (plus = есть уровень 1/2 кадра)
  function frcEnsure(s, plus) {
    const fr = s.frc;
    const key = [s.pw, s.ph, s.qw, s.qh, s.vw, s.vh, plus ? 1 : 0].join();
    if (fr.res && fr.key === key) return fr.res;
    frcFreeRes(fr);
    fr.key = key;
    const { device, sampler } = gpu;
    const P = gpu.frcP;
    const T = (w, h, extra = 0) => device.createTexture({ size: [Math.max(1, w), Math.max(1, h)], format: 'rgba16float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | extra });
    const L = [];
    if (plus) L.push({ half: true, w: Math.max(1, Math.round(s.vw / 2)), h: Math.max(1, Math.round(s.vh / 2)), stride: 4, iters: 3 });
    let w = s.qw, h = s.qh;
    const strides = [FRC_S0, 4, 4], its = [2, 3, 3];
    for (let i = 0; i < 3; i++) { L.push({ q: i, w, h, stride: strides[i], iters: its[i] }); w = Math.ceil(w / 2); h = Math.ceil(h / 2); }
    for (const l of L) { l.cw = Math.ceil(l.w / l.stride); l.ch = Math.ceil(l.h / l.stride); }
    const r = {
      L, plus,
      R: [0, 1].map(() => T(s.pw, s.ph, GPUTextureUsage.COPY_DST)),
      out: T(s.pw, s.ph),
      dummy: T(1, 1),
      Q: [0, 1].map(() => L.map((l) => T(l.w, l.h))),
      F: [L.map((l) => T(l.cw, l.ch, GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC)), L.map((l) => T(l.cw, l.ch, GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC))],       // [0] = A→B, [1] = B→A
      M: [0, 1].map(() => T(L[0].cw, L[0].ch, GPUTextureUsage.STORAGE_BINDING)),                    // поток тонкого уровня после медианы выбросов (0.11.2)
      P: [0, 1].map(() => T(L[L.length - 1].cw, L[L.length - 1].ch, GPUTextureUsage.COPY_DST)),     // поток грубейшего уровня прошлой пары: предсказатель (0.11.2)
      fst: device.createBuffer({ size: 64, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }),
      stRb: device.createBuffer({ size: 64, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), stBusy: false,
      ubFP: L.map(() => device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })),
      ubWarp: device.createBuffer({ size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      ubStat: device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      ubHalf: device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      timers: gpu.ts ? [0, 1, 2].map(() => ({
        qs: device.createQuerySet({ type: 'timestamp', count: 2 }),
        buf: device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }),
        rb: device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), busy: false,
      })) : [],
    };
    for (const t of r.timers) { t.b = { querySet: t.qs, beginningOfPassWriteIndex: 0 }; t.e = { querySet: t.qs, endOfPassWriteIndex: 1 }; }
    L.forEach((l, i) => {
      const c = L[i + 1];
      device.queue.writeBuffer(r.ubFP[i], 0, new Float32Array([l.w, l.h, l.cw, l.ch, l.stride, l.iters, FRC_R, c ? 1 : 0,
        c ? c.cw : 1, c ? c.ch : 1, c ? c.stride : 4, l.half ? FRC_GATE : 0, 0, 0, 0, 0]));
    });
    const si = plus ? 1 : 0;                          // уровень 1/4 (по нему считаем статистику пары)
    device.queue.writeBuffer(r.ubStat, 0, new Float32Array([L[si].stride, 0, 0, 0]));
    device.queue.writeBuffer(r.ubHalf, 0, new Float32Array([1 / L[0].w, 1 / L[0].h, 0, 0]));
    const bg = (pipe, entries) => device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: entries.map((resource, binding) => ({ binding, resource })) });
    const V = (t) => t.createView();
    r.bgPyr = [0, 1].map((sl) => L.map((l, i) => (l.half ? null : bg(l.q === 0 ? P.fp0 : P.fpn, [V(l.q === 0 ? s.qY : r.Q[sl][i - 1])]))));
    // чётность: iB = слот самого нового кадра; A = 1 - iB
    r.bgFlow = [0, 1].map((dir) => [0, 1].map((b) => L.map((l, i) => {
      const tm = dir === 0 ? 1 - b : b, tg = dir === 0 ? b : 1 - b;
      return bg(P.flow, [sampler, V(r.Q[tm][i]), V(r.Q[tg][i]), V(i + 1 < L.length ? r.F[dir][i + 1] : r.P[dir]), { buffer: r.ubFP[i] }, V(r.F[dir][i])]);
    })));
    r.bgStat = [0, 1].map((b) => bg(P.stat, [V(r.F[0][si]), V(r.Q[1 - b][si + 1]), V(r.Q[b][si + 1]), { buffer: r.fst }, { buffer: r.ubStat }, V(r.F[1][si])]));
    r.bgMed = [0, 1].map((dir) => bg(P.med, [V(r.F[dir][0]), V(r.M[dir])]));
    r.bgWarp = [0, 1].map((b) => bg(P.warp, [sampler, V(r.R[1 - b]), V(r.R[b]), V(r.F[0][0]), V(r.F[1][0]), { buffer: r.ubWarp }, { buffer: r.fst }]));
    r.bgWarpM = [0, 1].map((b) => bg(P.warp, [sampler, V(r.R[1 - b]), V(r.R[b]), V(r.M[0]), V(r.M[1]), { buffer: r.ubWarp }, { buffer: r.fst }]));
    r.outView = V(r.out);
    fr.res = r;
    fr.have = false;
    return r;
  }

  // источник вместо ресурсов, пока шейдеры строятся или сломаны
  const frcErr = () => (gpu && gpu.frcErr) || '';

  // эффективный уровень (ползунок и облегчение) и можно ли им пользоваться сейчас: источник заметно медленнее экрана
  const frcEff = (s) => Math.min(S.frc | 0, FRC_MAX, s.frc ? s.frc.cap : 99);
  function frcPlan(s) {
    const fr = s.frc;
    const lvl = frcEff(s);
    if (!S.on || lvl <= 0 || !gpu || frcErr()) return 0;
    if (!frcInit()) return 0;
    const fps = 1000 / s.fi;
    const target = S.frcFps ? Math.min(S.frcFps, fr.hz * 1.05) : fr.hz;
    if (fps < 8 || fps > target * 0.85) return 0;
    fr.tlWant = lvl === 6;
    if (fr.tlWant) {                           // куски RIFE: классика+ везде, нейросеть только на трудных тайлах; пока не готова (нет весов, строится, ошибка) — просто «Классика+»
      fr.tlOn = tlReady(s);
      if (fr.rfOn) { fr.rfOn = false; fr.have = false; }
      return 3;
    }
    fr.tlOn = false;
    const rifeWanted = lvl >= 4;
    const useRf = rifeWanted && rfReady(s, lvl);
    if (useRf !== fr.rfOn) {
      fr.rfOn = useRf; fr.have = false; fr.msFlow = 0; fr.rfWin = null;
      if (useRf) fr.easeT = performance.now() + RF_WARM;      // запуск сети сам нагружает процессор: по первым секундам не судим
    }
    return rifeWanted && !useRf ? 3 : lvl;     // RIFE ещё не готова (нет модели, грузится, ошибка): считаем «Классикой+»
  }

  function frcOff(s) {
    const fr = s.frc;
    if (!fr) return;
    fr.have = false; fr.fin = null;
    frcPublish(0);
  }

  // видео отстаёт от нормы на один интервал кадров источника: звук должен быть задержан на столько же (его читает kinopub-audio)
  let lagPub = 0;
  function lagPublish(ms) {          // тот же мост у «Пыли и царапин»: у них отставание на кадр
    const v = ms > 0 ? Math.round(ms) : 0;
    if (v === lagPub || (v && lagPub && Math.abs(v - lagPub) < 2)) return;
    lagPub = v;
    try { UW.__vxFrc = { lagMs: v, level: S.frc }; UW.dispatchEvent(new UW.Event('vx-frc')); } catch (e) { /* без события */ }
  }
  const frcPublish = (ms) => lagPublish(ms > 0 ? ms + S.frcAdj : 0);      // со своей поправкой пользователя

  // фаза между A и B по времени показа: B (новый кадр) показывается в tB, A занимает [tB, tB + интервал пары), потом приходит следующий
  function frcT(s) {
    const fr = s.frc;
    if (s.video.paused || s.video.seeking || !fr.have) return 1;
    return clamp01((performance.now() + fr.rafDt - fr.tB) / fr.pairDt);
  }

  function frcTimer(fr) {
    const r = fr.res;
    return r && r.timers.find((t) => !t.busy) || null;
  }
  function frcTimerEnd(enc, t) { enc.resolveQuerySet(t.qs, 0, 2, t.buf, 0); enc.copyBufferToBuffer(t.buf, 0, t.rb, 0, 16); }
  function frcTimerRead(fr, t, kind) {
    t.busy = true;
    t.rb.mapAsync(GPUMapMode.READ).then(() => {
      const a = new BigUint64Array(t.rb.getMappedRange().slice(0));
      t.rb.unmap();
      t.busy = false;
      const ms = Number(a[1] - a[0]) / 1e6;
      if (ms > 0 && ms < 500) { const k = kind === 'flow' ? 'msFlow' : 'msDraw'; fr[k] = fr[k] ? fr[k] * 0.9 + ms * 0.1 : ms; }
    }).catch(() => { t.busy = false; });
  }
  // чтение того, что нужно после submit (таймеры, статистика пары)
  function frcPost(s) {
    const fr = s.frc;
    for (const f of fr.post) f();
    fr.post.length = 0;
  }

  // новый кадр видео: копия обработанного кадра в кольцо, пирамида, поток вперёд и назад, статистика пары.
  // src = результат цепочки (резкость или главный проход), ext = внешняя текстура видео (для уровня 1/2)
  function frcFrame(enc, s, src, ext, hard) {
    if (s.frc.rfOn) { rfFrame(enc, s, src, hard); return; }
    const fr = s.frc, r = fr.res, P = gpu.frcP, { device, sampler } = gpu;
    const a = 1 - fr.iB;                           // слот старого кадра: в него пишем новый
    const first = !fr.have || hard;
    enc.copyTextureToTexture({ texture: src }, { texture: r.R[a] }, [s.pw, s.ph]);
    if (first) enc.copyTextureToTexture({ texture: src }, { texture: r.R[fr.iB] }, [s.pw, s.ph]);
    const tm = first ? null : frcTimer(fr);
    let tb = tm ? tm.b : null;
    const take = () => { const t = tb; tb = null; return t; };
    r.L.forEach((l, i) => {
      if (l.half) {
        const bg = device.createBindGroup({ layout: P.half.getBindGroupLayout(0), entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: ext }, { binding: 2, resource: { buffer: r.ubHalf } }] });
        pass(enc, P.half, bg, r.Q[a][i], take());
      } else pass(enc, l.q === 0 ? P.fp0 : P.fpn, r.bgPyr[a][i], r.Q[a][i], take());
    });
    fr.iB = a;
    if (first) { fr.have = true; fr.pairOK = 0; fr.prevOK = false; if (fr.tl) { fr.tl.pairId++; fr.tl.ready = false; fr.tl.nBlocks = 0; fr.tl.W.fill(0); } return; }
    fr.pairOK = 1;
    const lastL = r.L.length - 1;
    device.queue.writeBuffer(r.ubFP[lastL], 48, new Float32Array([S.frcVec && fr.prevOK ? 1 : 0, 0, 0, 0]));
    device.queue.writeBuffer(r.ubStat, 0, new Float32Array([r.L[r.plus ? 1 : 0].stride, S.frcClean / 100, S.frcChaos ? 1 : 0, 0, ...frcWeights()]));
    const fp = enc.beginComputePass();
    fp.setPipeline(P.flow);
    for (let i = r.L.length - 1; i >= 0; i--) {
      for (const dir of [0, 1]) { fp.setBindGroup(0, r.bgFlow[dir][a][i]); fp.dispatchWorkgroups(r.L[i].cw, r.L[i].ch); }
    }
    fp.end();
    if (S.frcVec) {                                 // медиана выбросов потока тонкого уровня; поток грубейшего уровня запоминается как предсказатель следующей пары
      const mp = enc.beginComputePass();
      mp.setPipeline(P.med);
      for (const dir of [0, 1]) { mp.setBindGroup(0, r.bgMed[dir]); mp.dispatchWorkgroups(Math.ceil(r.L[0].cw / 8), Math.ceil(r.L[0].ch / 8)); }
      mp.end();
      for (const dir of [0, 1]) enc.copyTextureToTexture({ texture: r.F[dir][lastL] }, { texture: r.P[dir] }, [r.L[lastL].cw, r.L[lastL].ch]);
    }
    fr.prevOK = !!S.frcVec;
    const cp = enc.beginComputePass();
    cp.setPipeline(P.stat);
    cp.setBindGroup(0, r.bgStat[a]);
    cp.dispatchWorkgroups(1);
    cp.end();
    if (fr.tlOn) tlFrame(enc, s);                   // куски RIFE (уровень 6): карта трудности и чтение тайлов
    if (tm) {                                       // метка конца: крошечный проход (метки на compute-проходах Dawn/Metal портят соседние результаты)
      pass(enc, P.fp0, r.bgPyr[a][r.plus ? 1 : 0], r.dummy, tm.e);
      frcTimerEnd(enc, tm);
      fr.post.push(() => frcTimerRead(fr, tm, 'flow'));
    }
    if (++fr.statN % 12 === 0 && !r.stBusy) {       // раз в ~0,5 с снимок статистики для панели
      enc.copyBufferToBuffer(r.fst, 0, r.stRb, 0, 64);
      r.stBusy = true;
      fr.post.push(() => r.stRb.mapAsync(GPUMapMode.READ).then(() => {
        fr.stat = new Float32Array(r.stRb.getMappedRange().slice(0));
        r.stRb.unmap();
        r.stBusy = false;
      }).catch(() => { r.stBusy = false; }));
    }
  }

  // кадр уже посчитан заново (ползунок, размер) без нового кадра видео: обновляем только последний слот кольца
  function frcRefresh(enc, s, src) {
    const fr = s.frc;
    if (fr.rfOn) { rfRefresh(enc, s, src); return; }
    enc.copyTextureToTexture({ texture: src }, { texture: fr.res.R[fr.iB] }, [s.pw, s.ph]);
  }

  // варп: кадр между A и B в фазе t в fr.res.out
  // веса признаков доверия по ползунку «Чистота»: [несогласие вперёд/назад, шероховатость поля, снижение порога разницы цвета, -]
  function frcWeights() {
    const k = S.frcClean / 100, w = S.frcW || [0.8, 1, 0.5];
    const t = S.frcT || [3, 8, 4, 10];
    return [k * w[0], k * w[1], k * w[2], 0, t[0], t[1], t[2], t[3]];
  }
  function frcWarp(enc, s, t, ts) {
    if (s.frc.rfOn && s.frc.rf) { rfWarp(enc, s, ts); return; }
    if (s.frc.tlOn && s.frc.tl && s.frc.tl.res === s.frc.res) { tlWarp(enc, s, t, ts); return; }
    const fr = s.frc, r = fr.res, L0 = r.L[0];
    gpu.device.queue.writeBuffer(r.ubWarp, 0, new Float32Array([
      t, frcEff(s), (S.frcDbg | 0) === 5 ? 0 : S.frcDbg | 0, fr.pairOK,
      1 / L0.w, 1 / L0.h, L0.w / (L0.cw * L0.stride), L0.h / (L0.ch * L0.stride),
      1 / s.pw, 1 / s.ph, FRC_THR[0], FRC_THR[1],
      ...frcWeights(),
    ]));
    pass(enc, gpu.frcP.warp, (S.frcVec ? r.bgWarpM : r.bgWarp)[fr.iB], r.out, ts);
  }

  // показ без нового кадра видео (кадр экрана между кадрами видео): варп + итоговый проход
  function frcDrawOnly(s) {
    const fr = s.frc;
    if (!fr.fin || !fr.have || !fr.res || s.dead) return;
    const { device } = gpu;
    const tm = frcTimer(fr);
    const enc = device.createCommandEncoder();
    frcWarp(enc, s, frcT(s), tm ? tm.b : null);
    const bg = device.createBindGroup({ layout: fr.fin.pipe.getBindGroupLayout(0), entries: fr.fin.entries });
    pass(enc, fr.fin.pipe, bg, s.ctx.getCurrentTexture(), tm ? tm.e : null);
    if (tm) frcTimerEnd(enc, tm);
    device.queue.submit([enc.finish()]);
    if (tm) frcTimerRead(fr, tm, 'draw');
    frcDrawn(fr);
    if (s.vis) canvasFrames++;
  }
  // кадр показан, на новом кадре видео или между ними: любой тратит долю ручной частоты, иначе при «48» выходило почти 60
  function frcDrawn(fr) { fr.drawN++; fr.lastDraw = performance.now(); fr.limPh = Math.max((fr.limPh || 0) - 1, -1); }

  // цикл на частоте экрана: рисует варп между кадрами видео. Не крутится на паузе, в скрытой вкладке и при выключенной плавности
  function frcKick(s) {
    const fr = s.frc;
    if (fr && !fr.rafId && !fr.dead) fr.rafId = requestAnimationFrame((t) => frcRaf(t, fr));
  }
  function frcRaf(now, my) {
    const s = st;
    if (!s || s.dead || !s.frc || s.frc !== my) return;      // цикл прошлого подключения: у нового свой
    const fr = s.frc;
    fr.rafId = 0;
    if (!S.on || S.frc <= 0 || s.video.paused || document.hidden) return;
    const dt = now - fr.lastRaf;
    fr.lastRaf = now;
    if (dt > 3 && dt < 60 && !s.video.seeking) {
      fr.rafDt += (dt - fr.rafDt) * 0.05;
      fr.hz = 1000 / fr.rafDt;
      if (dt > fr.rafDt * 1.7 && fr.have) { fr.miss.push(now); fr.skipped++; }
    }
    fr.rafId = requestAnimationFrame((t) => frcRaf(t, fr));
    if (S.frcFps && S.frcFps < fr.hz * 0.93) fr.limPh = Math.min((fr.limPh || 0) + S.frcFps / fr.hz, 2); else fr.limPh = 1;
    if (!fr.have || !fr.fin || !frcPlan(s)) return;
    // ручная частота ниже экрана: кадры rAF выбираются по накопленной фазе (без дрейфа и порога по времени: джиттер rAF ±1-2 мс раньше съедал ~10% кадров при «60» на 60 Гц);
    // равная частоте экрана или выше = как «Авто»
    if (fr.limPh < 1 - 1e-6) return;
    if (now - fr.lastDraw < fr.rafDt * 0.5) return;
    try { frcDrawOnly(s); } catch (e) { fail(e); }
  }

  // снятые ступени плавности возвращаются так же, как шаги в ease.js: спокойно дольше hold — на ступень назад;
  // снова тяжело вскоре после возврата — ждём вдвое дольше
  function frcBack(s, now) {
    const fr = s.frc;
    if (!fr.back.length) return;
    if (fr.miss.length >= 3 || fr.pressure === 'serious' || fr.pressure === 'critical'
      || droppedRecent(s) >= DROP_LIMIT || (s.lagLog.length >= CALM_MIN && lagShare(s, calmLimit(s)) > CALM_SHARE)) { fr.calmT = now; return; }
    if (now - fr.calmT < fr.hold) return;
    Object.assign(fr, fr.back.pop());
    fr.backT = fr.calmT = fr.easeT = now;
    fr.miss.length = 0;
    fr.msFlow = 0; fr.msDraw = 0; fr.rfWin = null; fr.tlWin = null; TL.ms = 0;
    fr.have = false;
    easeNote('возвращено: плавность', { уровень: frcEff(s), wait: Math.round(fr.hold / 1000) });
    frcSyncUi();
    kick();
  }
  // настройку плавности сменили: облегчение начинается с чистого листа
  function frcFresh(fr) { fr.cap = 99; fr.tlStep = 0; fr.back.length = 0; fr.hold = BACK_HOLD; }

  // ступенью ниже (судья самой плавности и общее облегчение)
  function frcLower(s) {
    const fr = s.frc, now = performance.now();
    const cur = frcEff(s);
    if (now - fr.backT < BACK_HOLD) fr.hold = Math.min(BACK_HOLD_MAX, fr.hold * 2);
    else if (now - fr.backT > BACK_FORGET) fr.hold = BACK_HOLD;
    fr.back.push({ cap: fr.cap, tlStep: fr.tlStep });
    fr.calmT = now;
    if (fr.tlOn && fr.cap > 3) tlEaseNext(fr);   // кусков RIFE: сначала доля тайлов 20→10→5→2%, потом один прогон на пару, потом «Классика+»
    else fr.cap = Math.max(0, cur - 1);
    fr.easeT = now;
    fr.miss.length = 0;
    fr.msFlow = 0; fr.msDraw = 0; fr.rfWin = null; fr.tlWin = null; TL.ms = 0;
    fr.have = false;
    frcSyncUi();
    easeNote('облегчено: плавность', { уровень: frcEff(s) });
  }

  // раз в секунду: скорость входа и выхода, цена, облегчение
  const FRC_EASE_COOLDOWN = 4000, RF_WARM = 6000;
  function frcSecond() {
    const s = st;
    if (!s || s.dead || !s.frc) return;
    const fr = s.frc;
    fr.srcFps = fr.srcN; fr.srcN = 0;
    fr.outFps = fr.drawN; fr.drawN = 0;
    TL.drawWin.push([TL.drawN, TL.drawOn]); TL.drawN = 0; TL.drawOn = 0;
    if (TL.drawWin.length > 5) TL.drawWin.shift();
    const now = performance.now();
    while (fr.miss.length && now - fr.miss[0] > 5000) fr.miss.shift();
    if (S.frc > 0) frcPublish(frcPlan(s) && fr.have ? s.fi + (fr.rfOn ? RF.D : 0) : 0);
    if (s.video.paused || document.hidden || now < s.quietUntil || !S.autoEase) { fr.calmT = now; return; }
    if (!frcPlan(s)) { frcBack(s, now); return; }        // облегчение убавило плавность до нуля: ждём спокойствия без неё
    if (!fr.have) return;
    if (now - fr.easeT < FRC_EASE_COOLDOWN) return;
    const util = (fr.msFlow * fr.srcFps + fr.msDraw * fr.outFps) / 1000;
    // у RIFE целым кадром время с ожиданием очереди и чтением через CPU, эти пороги для него всегда превышены: его судит доля пропущенных пар ниже
    // одно время видеокарты не повод: свободная сбавляет частоту, и метки завышены. Нужны и пропущенные показы
    let heavy = !fr.rfOn && fr.miss.length >= 4 && (util > 0.45 || fr.msFlow > s.fi * 0.6);
    if (fr.tlOn) {                               // куски RIFE: сеть не укладывается в интервал пары или не успевает брать пары (скользящее окно ~5 с)
      const w = fr.tlWin || (fr.tlWin = []);
      w.push([TL.jobs, TL.skipped]);
      if (w.length > 6) w.shift();
      const dj = w[w.length - 1][0] - w[0][0], dd = w[w.length - 1][1] - w[0][1];
      heavy = heavy || TL.ms > 0.95 * fr.pairDt || (dj + dd >= 24 && dd / (dj + dd) > 0.3);   // TL.ms — время с ожиданием очереди (не чистая цена), поэтому порог высокий: ступень вниз при задержке, не успевающей за парой
    } else fr.tlWin = null;
    if (fr.rfOn) {                               // RIFE: доля пар, которые сеть не успела взять за последние ~5 с (скользящее окно из секундных отсчётов)
      const w = fr.rfWin || (fr.rfWin = []);
      w.push([RF.jobs, RF.dropped]);
      if (w.length > 6) w.shift();
      const dj = w[w.length - 1][0] - w[0][0], dd = w[w.length - 1][1] - w[0][1];
      heavy = heavy || (dj + dd >= 24 && dd / (dj + dd) > 0.3);
    } else fr.rfWin = null;
    if (heavy || fr.miss.length >= 8 || fr.pressure === 'serious' || fr.pressure === 'critical') {
      frcLower(s);
    } else frcBack(s, now);
  }
