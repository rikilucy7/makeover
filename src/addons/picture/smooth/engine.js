//! плавность: ресурсы, поток, показ на частоте экрана, задержка звука (__vxFrc)
  // ======================================================================
  // Плавность (интерполяция кадров): ресурсы, кадр, показ на частоте экрана, авто-облегчение
  // Уровни: 0 Выкл · 2 «Обычная» (классика) · 6 «С нейросетью»: классика с уточнением на 1/2 кадра (3, на нём же уровень стоит без модели и на слабом
  // компьютере) плюс куски RIFE на трудных тайлах.
  // Выкл = ровно прежний путь (ни ресурсов, ни проходов, ни rAF-цикла). Включено: цепочка vx считается на кадр видео, как раньше; результат
  // ложится в очередь из четырёх кадров, для каждой соседней пары считается поток движения туда и обратно на кадре 1/4. Что показывать,
  // решают свои часы (clock.js): на каждый кадр экрана варп берёт из очереди пару вокруг этого времени и строит кадр из ближайшего настоящего.
  // Картинка идёт с отставанием FRC_DELAY кадров фильма; на столько же задерживает звук «Плеер: звук».
  // ======================================================================
  const FRC_S0 = 4;                      // шаг ячеек потока на уровне 1/4 (пиксели этого уровня)
  const FRC_R = 4;                       // радиус перебора на грубейшем уровне
  const FRC_GATE = 0.035;                // уточнение: тонкий уровень считается только там, где остаток грубого потока выше
  const FRC_QUEUE = 4;                   // кадров в очереди: с отставанием 2,5 кадра показывается пара на 2–3 кадра старше пришедшего
  const FRC_FMT = 'rgb10a2unorm';        // кадры очереди и собранный кадр: вдвое меньше памяти, чем rgba16float (4K: 33 МБ на кадр)
  const FRC_HDR_BIND = [3, 4, 6, 9];     // привязки итогового прохода с картами HDR: у каждого кадра очереди свои
  const FRC_NAMES = { 0: 'Выкл', 2: 'Обычная', 3: 'Обычная с уточнением', 6: 'С нейросетью' };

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
      flow: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_FLOW), entryPoint: 'cs' } }), warp: mk(FS_WARP, FRC_FMT), copy: mk(FS_FCOPY, FRC_FMT),
      conf: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_FCONF), entryPoint: 'cs' } }),
      stat: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_FSTAT), entryPoint: 'cs' } }),
      med: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_FMED), entryPoint: 'cs' } }),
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
    hz: 60, rafDt: 16.7, lastRaf: 0, rafId: 0, lastDraw: 0, miss: [], cap: 99, back: [], hold: BACK_HOLD, backT: -1e9, calmT: 0, have: false,
    q: [], iq: 0, clock: frcClockNew(), n: 0, next: 0, seen: [], lastKey: '', drawnOn: '',
    srcN: 0, drawN: 0, srcFps: 0, outFps: 0, msFlow: 0, msDraw: 0, easeT: 0, key: '', fin: null, post: [], stat: null, pressure: '', skipped: 0,
    res: null, tl: null, tlOn: false, tlStep: 0, tlWin: null,
  });

  function frcFreeRes(fr) {
    tlFreeFrame(fr);
    const r = fr.res;
    if (!r) return;
    for (const t of [r.out, r.dummy, ...r.Q.flat(), ...r.F[0], ...r.F[1], ...r.P, ...r.slot.flatMap((x) => [x.R, ...x.M, x.conf, ...x.hdr])]) t.destroy();
    for (const b of [r.fst, ...r.slot.flatMap((x) => [x.st, x.rb]), ...r.ubFP, r.ubWarp, r.ubStat, r.ubConf, r.ubHalf]) b.destroy();
    for (const t of r.timers) { t.qs.destroy(); t.buf.destroy(); t.rb.destroy(); }
    fr.res = null; fr.fin = null; fr.have = false; fr.q.length = 0;
  }

  function frcFree(s) { if (s.frc) { s.frc.dead = true; frcFreeRes(s.frc); } }

  // ресурсы под размеры обработки (pw×ph), кадра 1/4 (qw×qh) и режим (plus = есть уточнение на 1/2 кадра)
  function frcEnsure(s, plus) {
    const fr = s.frc;
    const key = [s.pw, s.ph, s.qw, s.qh, s.vw, s.vh, plus ? 1 : 0].join();
    if (fr.res && fr.key === key) return fr.res;
    frcFreeRes(fr);
    fr.key = key;
    const { device, sampler } = gpu;
    const P = gpu.frcP;
    const T = (w, h, extra = 0, format = 'rgba16float') => device.createTexture({ size: [Math.max(1, w), Math.max(1, h)], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | extra });
    const L = [];
    if (plus) L.push({ half: true, w: Math.max(1, Math.round(s.vw / 2)), h: Math.max(1, Math.round(s.vh / 2)), stride: 4, iters: 3 });
    let w = s.qw, h = s.qh;
    const strides = [FRC_S0, 4, 4], its = [2, 3, 3];
    for (let i = 0; i < 3; i++) { L.push({ q: i, w, h, stride: strides[i], iters: its[i] }); w = Math.ceil(w / 2); h = Math.ceil(h / 2); }
    for (const l of L) { l.cw = Math.ceil(l.w / l.stride); l.ch = Math.ceil(l.h / l.stride); }
    const cells = (l, extra = 0) => device.createTexture({ size: [l.cw, l.ch], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING | extra });
    const small = (size, usage) => device.createBuffer({ size, usage });
    const ub = (size) => small(size, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    const r = {
      L, plus,
      slot: Array.from({ length: FRC_QUEUE }, () => ({
        R: T(s.pw, s.ph, 0, FRC_FMT),
        M: [cells(L[0]), cells(L[0])],                                     // поток пары с предыдущим кадром (A→B, B→A) после медианы выбросов
        conf: cells(L[0]),
        st: small(64, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST),   // статистика этой пары
        rb: small(64, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST), rbBusy: false,
        hdr: [],                                                           // карты HDR этого кадра (создаются по первой копии)
      })),
      out: T(s.pw, s.ph, 0, FRC_FMT),
      dummy: T(1, 1),
      Q: [0, 1].map(() => L.map((l) => T(l.w, l.h))),
      F: [0, 1].map(() => L.map((l) => cells(l, GPUTextureUsage.COPY_SRC))),       // [0] = A→B, [1] = B→A
      P: [0, 1].map(() => device.createTexture({ size: [L[L.length - 1].cw, L[L.length - 1].ch], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST })),   // поток грубейшего уровня прошлой пары: предсказатель
      fst: small(64, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC),
      ubFP: L.map(() => ub(64)), ubWarp: ub(48), ubStat: ub(48), ubConf: ub(16), ubHalf: ub(16),
      bgWarp: new Map(),
      timers: gpu.ts ? [0, 1, 2].map(() => ({
        qs: device.createQuerySet({ type: 'timestamp', count: 2 }),
        buf: small(16, GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC),
        rb: small(16, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST), busy: false,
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
    // чётность: iq = буфер пирамиды самого нового кадра
    r.bgFlow = [0, 1].map((dir) => [0, 1].map((b) => L.map((l, i) => {
      const tm = dir === 0 ? 1 - b : b, tg = dir === 0 ? b : 1 - b;
      return bg(P.flow, [sampler, V(r.Q[tm][i]), V(r.Q[tg][i]), V(i + 1 < L.length ? r.F[dir][i + 1] : r.P[dir]), { buffer: r.ubFP[i] }, V(r.F[dir][i])]);
    })));
    r.bgStat = [0, 1].map((b) => bg(P.stat, [V(r.F[0][si]), V(r.Q[1 - b][si + 1]), V(r.Q[b][si + 1]), { buffer: r.fst }, { buffer: r.ubStat }, V(r.F[1][si])]));
    r.bgMed = r.slot.map((x) => [0, 1].map((dir) => bg(P.med, [V(r.F[dir][0]), V(x.M[dir])])));
    r.bgConf = r.slot.map((x) => bg(P.conf, [V(x.M[0]), V(x.M[1]), { buffer: r.ubConf }, V(x.conf)]));
    r.outView = V(r.out);
    fr.res = r;
    fr.have = false;
    return r;
  }

  // источник вместо ресурсов, пока шейдеры строятся или сломаны
  const frcErr = () => (gpu && gpu.frcErr) || '';

  // эффективный уровень (ползунок и облегчение) и можно ли им пользоваться сейчас: источник заметно медленнее экрана
  const frcEff = (s) => Math.min(S.frc | 0, s.frc ? s.frc.cap : 99);
  function frcPlan(s) {
    const fr = s.frc;
    frcBySize(s);
    const lvl = frcEff(s);
    if (!S.on || lvl <= 0 || !gpu || frcErr()) return 0;
    if (!frcInit()) return 0;
    const fps = 1000 / s.fi;
    const target = S.frcFps ? Math.min(S.frcFps, fr.hz * 1.05) : fr.hz;
    if (fps < 8 || fps > target * 0.85) return 0;
    // «С нейросетью»: уточнённая классика везде, куски RIFE на трудных тайлах; пока сеть не готова (нет весов, строится, ошибка) — только классика
    const tlOn = lvl === 6 && tlReady(s);
    const built = tlOn && !fr.tlOn;
    fr.tlOn = tlOn;
    if (built) frcSettle(s);                       // сеть только что построена: рывки сборки не в счёт
    return lvl === 6 ? 3 : lvl;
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

  // что стоит на экране в кадр с меткой now: пара из очереди вокруг времени часов и положение x в ней
  function frcPosition(s, now) {
    const fr = s.frc, q = fr.q, last = q[q.length - 1];
    const newest = { a: last, b: last, x: 0 };
    if (s.video.paused || s.video.seeking) return newest;
    const rate = s.video.playbackRate || 1;
    const t = frcClockTick(fr.clock, now, fr.rafDt, rate, s.fi * rate / 1000, last.mt);
    const i = q.findIndex((e) => e.mt > t);
    if (i < 0) return newest;
    if (!i) return { a: q[0], b: q[0], x: 0 };
    return { a: q[i - 1], b: q[i], x: (t - q[i - 1].mt) / (q[i].mt - q[i - 1].mt) };
  }

  // счётчик для Плеера: разные кадры на экране за последнюю секунду. Достроенный считается, только пока паре верят (не склейка и не хаос)
  function frcSeen(fr, pos, pairOK) {
    const built = pairOK && pos.b.gate > 0.001 && pos.x > 0.02 && pos.x < 0.98;
    const key = built ? pos.b.mt + ':' + pos.x.toFixed(2) : String((pos.x < 0.5 ? pos.a : pos.b).mt);
    if (key === fr.lastKey) return;
    fr.lastKey = key;
    fr.seen.push({ t: performance.now(), built });
  }
  // 0, если «Плавность» выключена или сейчас ничего не достраивает
  function frcShownFps(s) {
    const fr = s.frc, from = performance.now() - 1000;
    while (fr.seen.length && fr.seen[0].t <= from) fr.seen.shift();
    return S.frc > 0 && fr.seen.some((x) => x.built) ? fr.seen.length : 0;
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

  const frcCopy = (enc, src, slot) => pass(enc, gpu.frcP.copy,
    gpu.device.createBindGroup({ layout: gpu.frcP.copy.getBindGroupLayout(0), entries: [{ binding: 0, resource: src.createView() }] }), slot.R);

  // карты HDR считаются на пришедший кадр, а на экран он попадёт позже: кадр очереди уносит свои
  function frcKeepHdr(enc, fr, slot) {
    const maps = fr.fin && fr.fin.hdr;
    if (!maps) return;
    maps.forEach((t, i) => {
      let c = slot.hdr[i];
      if (!c || c.width !== t.width || c.height !== t.height) { c?.destroy(); c = slot.hdr[i] = mkTex(t.width, t.height, t.format, GPUTextureUsage.COPY_DST); }
      enc.copyTextureToTexture({ texture: t }, { texture: c }, [t.width, t.height]);
    });
  }

  // новый кадр видео: обработанный кадр в очередь, пирамида, поток вперёд и назад, статистика и доверие пары.
  // src = результат цепочки (резкость или главный проход), ext = внешняя текстура видео (для уточнения на 1/2)
  function frcFrame(enc, s, src, ext, hard) {
    const fr = s.frc, r = fr.res, P = gpu.frcP, { device, sampler } = gpu;
    const rate = s.video.playbackRate || 1;
    const mt = s.lastMT >= 0 ? s.lastMT : s.video.currentTime;
    const first = !fr.have || hard;
    const prev = first ? null : fr.q[fr.q.length - 1];
    if (prev && mt < prev.mt + 1e-4) { frcRefresh(enc, s, src); return; }       // тот же кадр пришёл ещё раз
    if (first) { fr.q.length = 0; fr.clock = frcClockNew(); }
    const n = prev ? (prev.n + 1) % FRC_QUEUE : 0;
    const slot = r.slot[n];
    if (fr.q.length === FRC_QUEUE) fr.q.shift();
    const e = { n, mt, ok: false, gate: 1 };
    fr.q.push(e);
    frcClockFrame(fr.clock, s.frameShown || performance.now(), mt, rate, s.fi);
    frcCopy(enc, src, slot);
    frcKeepHdr(enc, fr, slot);
    const a = 1 - fr.iq;                           // буфер пирамиды позапрошлого кадра: в него пишем новый
    const tm = first ? null : frcTimer(fr);
    let tb = tm ? tm.b : null;
    const take = () => { const t = tb; tb = null; return t; };
    r.L.forEach((l, i) => {
      if (l.half) {
        const bg = device.createBindGroup({ layout: P.half.getBindGroupLayout(0), entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: ext }, { binding: 2, resource: { buffer: r.ubHalf } }] });
        pass(enc, P.half, bg, r.Q[a][i], take());
      } else pass(enc, l.q === 0 ? P.fp0 : P.fpn, r.bgPyr[a][i], r.Q[a][i], take());
    });
    fr.iq = a;
    if (first) { fr.have = true; fr.prevOK = false; tlReset(fr); return; }
    e.ok = true;
    const lastL = r.L.length - 1;
    device.queue.writeBuffer(r.ubFP[lastL], 48, new Float32Array([fr.prevOK ? 1 : 0, 0, 0, 0]));
    device.queue.writeBuffer(r.ubStat, 0, new Float32Array([r.L[r.plus ? 1 : 0].stride, S.frcClean / 100, 0, 0, ...frcWeights()]));
    device.queue.writeBuffer(r.ubConf, 0, new Float32Array([r.L[0].stride, S.frcClean / 100, 0, 0]));
    const fp = enc.beginComputePass();
    fp.setPipeline(P.flow);
    for (let i = r.L.length - 1; i >= 0; i--) {
      for (const dir of [0, 1]) { fp.setBindGroup(0, r.bgFlow[dir][a][i]); fp.dispatchWorkgroups(r.L[i].cw, r.L[i].ch); }
    }
    fp.end();
    const cells = [Math.ceil(r.L[0].cw / 8), Math.ceil(r.L[0].ch / 8)];
    const mp = enc.beginComputePass();               // медиана выбросов потока тонкого уровня, по нему доверие; поток грубейшего уровня запоминается как предсказатель следующей пары
    mp.setPipeline(P.med);
    for (const dir of [0, 1]) { mp.setBindGroup(0, r.bgMed[n][dir]); mp.dispatchWorkgroups(...cells); }
    mp.setPipeline(P.conf);
    mp.setBindGroup(0, r.bgConf[n]);
    mp.dispatchWorkgroups(...cells);
    mp.end();
    for (const dir of [0, 1]) enc.copyTextureToTexture({ texture: r.F[dir][lastL] }, { texture: r.P[dir] }, [r.L[lastL].cw, r.L[lastL].ch]);
    fr.prevOK = true;
    const cp = enc.beginComputePass();
    cp.setPipeline(P.stat);
    cp.setBindGroup(0, r.bgStat[a]);
    cp.dispatchWorkgroups(1);
    cp.end();
    enc.copyBufferToBuffer(r.fst, 0, slot.st, 0, 64);
    if (!slot.rbBusy) {                             // для счётчика и панели: пошла ли пара в дело
      enc.copyBufferToBuffer(r.fst, 0, slot.rb, 0, 64);
      slot.rbBusy = true;
      fr.post.push(() => slot.rb.mapAsync(GPUMapMode.READ).then(() => {
        fr.stat = new Float32Array(slot.rb.getMappedRange().slice(0));
        e.gate = fr.stat[1] * (1 - fr.stat[11]);
        slot.rb.unmap();
        slot.rbBusy = false;
      }).catch(() => { slot.rbBusy = false; }));
    }
    if (fr.tlOn) tlFrame(enc, s, prev.n, n);        // куски RIFE (уровень 6): карта трудности и чтение тайлов
    if (tm) {                                       // метка конца: крошечный проход (метки на compute-проходах Dawn/Metal портят соседние результаты)
      pass(enc, P.fp0, r.bgPyr[a][r.plus ? 1 : 0], r.dummy, tm.e);
      frcTimerEnd(enc, tm);
      fr.post.push(() => frcTimerRead(fr, tm, 'flow'));
    }
  }

  // кадр уже посчитан заново (ползунок, размер) без нового кадра видео: обновляем только самый новый в очереди
  function frcRefresh(enc, s, src) {
    const fr = s.frc, slot = fr.res.slot[fr.q[fr.q.length - 1].n];
    frcCopy(enc, src, slot);
    frcKeepHdr(enc, fr, slot);
  }

  // варп: кадр между A и B в фазе t в fr.res.out
  // веса признаков доверия по ползунку «Чистота»: [несогласие вперёд/назад, шероховатость поля, снижение порога разницы цвета, -]
  function frcWeights() {
    const k = S.frcClean / 100;
    return [k * 0.8, k, k * 0.5, 0, 3, 8, 4, 10];   // веса и пороги признаков
  }
  // кадр экрана в fr.res.out; возвращает, что показано
  function frcWarp(enc, s, now, ts) {
    const fr = s.frc, r = fr.res, L0 = r.L[0];
    const pos = frcPosition(s, now);
    const pairOK = pos.a !== pos.b && pos.b.ok;
    frcSeen(fr, pos, pairOK);
    if (fr.tlOn && fr.tl && fr.tl.res === r) { tlWarp(enc, s, pos, pairOK, ts); return pos; }
    gpu.device.queue.writeBuffer(r.ubWarp, 0, frcWarpU(s, pos.x, 0, pairOK));
    const key = pos.a.n * FRC_QUEUE + pos.b.n;
    let bg = r.bgWarp.get(key);
    if (!bg) r.bgWarp.set(key, bg = frcWarpBind(s, gpu.frcP.warp, r.ubWarp, pos.a.n, pos.b.n));
    pass(enc, gpu.frcP.warp, bg, r.out, ts);
    return pos;
  }
  // uniform и привязки FS_WARP (общие с кусками сети); score: не кадр, а карта трудности
  function frcWarpU(s, x, score, pairOK) {
    const L0 = s.frc.res.L[0];
    return new Float32Array([
      x, 0, score, pairOK ? 1 : 0,
      1 / L0.w, 1 / L0.h, L0.w / (L0.cw * L0.stride), L0.h / (L0.ch * L0.stride),
      1 / s.pw, 1 / s.ph, 0, 0,
    ]);
  }
  function frcWarpBind(s, pipe, ub, a, b) {
    const r = s.frc.res, A = r.slot[a], B = r.slot[b], V = (t) => t.createView();
    return gpu.device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [gpu.sampler, V(A.R), V(B.R), V(B.M[0]), V(B.M[1]), { buffer: ub }, { buffer: B.st }, V(B.conf)]
      .map((resource, binding) => ({ binding, resource })) });
  }

  // показ без нового кадра видео (кадр экрана между кадрами видео): варп + итоговый проход
  function frcDrawOnly(s, now) {
    const fr = s.frc;
    if (!fr.fin || !fr.have || !fr.res || s.dead) return;
    const { device } = gpu;
    const tm = frcTimer(fr);
    const enc = device.createCommandEncoder();
    const pos = frcWarp(enc, s, now, tm ? tm.b : null);
    const maps = fr.res.slot[(pos.x < 0.5 ? pos.a : pos.b).n].hdr;
    const entries = fr.fin.hdr ? fr.fin.entries.map((e) => {
      const m = maps[FRC_HDR_BIND.indexOf(e.binding)];
      return m ? { binding: e.binding, resource: m.createView() } : e;
    }) : fr.fin.entries;
    const bg = device.createBindGroup({ layout: fr.fin.pipe.getBindGroupLayout(0), entries });
    pass(enc, fr.fin.pipe, bg, s.ctx.getCurrentTexture(), tm ? tm.e : null);
    if (tm) frcTimerEnd(enc, tm);
    device.queue.submit([enc.finish()]);
    if (tm) frcTimerRead(fr, tm, 'draw');
    frcDrawn(s);
    if (s.vis) canvasFrames++;
  }
  function frcDrawn(s) { const fr = s.frc; fr.drawN++; fr.lastDraw = performance.now(); fr.drawnOn = frcCanvas(s); }
  // пока идёт цикл экрана, холст рисует только он: лишняя отрисовка на приходе кадра фильма ломала бы заданную частоту.
  // Сменили размер или формат холста (он при этом очищается): рисуем сразу
  const frcCanvas = (s) => s.outW + 'x' + s.outH + (s.hdrCfg ? ' hdr' : '');
  const frcOwns = (s) => !!s.frc.rafId && s.vis && !s.video.paused && !document.hidden && s.frc.drawnOn === frcCanvas(s);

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
    fr.n += dt > 3 && dt < 200 ? Math.max(1, Math.round(dt / fr.rafDt)) : 1;
    if (dt > 3 && dt < 60 && !s.video.seeking) {
      const late = dt > fr.rafDt * 1.7;
      fr.rafDt += (dt - fr.rafDt) * (late ? 0.01 : 0.05);   // пропуски интервал экрана почти не двигают: иначе при перегрузке они перестают считаться
      fr.hz = 1000 / fr.rafDt;
      if (late && fr.have) { fr.miss.push(now); fr.skipped++; }
    }
    fr.rafId = requestAnimationFrame((t) => frcRaf(t, fr));
    if (!fr.have || !fr.fin || !frcPlan(s)) return;
    // ручная частота ниже экрана: рисуем каждый k-й кадр экрана (при кратных частотах ровно, иначе с чередованием); равная экрану и выше = как «Авто»
    const every = S.frcFps ? fr.hz / S.frcFps : 1;
    if (every > 1.07) {
      const k = Math.abs(every - Math.round(every)) < 0.03 * every ? Math.round(every) : every;
      if (fr.n < fr.next - 0.01) return;
      fr.next = fr.next + k > fr.n ? fr.next + k : fr.n + k;
    }
    try { frcDrawOnly(s, now); } catch (e) { fail(e); }
  }

  // снятые ступени плавности возвращаются так же, как шаги в ease.js: спокойно дольше hold — на ступень назад;
  // снова тяжело вскоре после возврата — ждём вдвое дольше
  // пропущенные показы за 5 с как доля обновлений экрана. Редкие бывают и без плавности (браузер, чужие программы): ступень из-за них не снимаем
  const MISS_MANY = 0.1, MISS_CALM = 0.06, FRC_COSTLY = 0.75;   // FRC_COSTLY: доля времени, при которой своей работе уже почти не хватает экрана
  const missShare = (fr) => fr.miss.length / (5 * fr.hz);
  function frcBack(s, now) {
    const fr = s.frc;
    if (!fr.back.length) return;
    if (missShare(fr) >= MISS_CALM || fr.pressure === 'serious' || fr.pressure === 'critical'
      || droppedRecent(s) >= DROP_LIMIT || (s.lagLog.length >= CALM_MIN && lagShare(s, calmLimit(s)) > CALM_SHARE)
      || (fr.tlOn && TL.ms > 0.85 * s.fi)) { fr.calmT = now; return; }
    if (now - fr.calmT < fr.hold) return;
    const cap = fr.cap;
    Object.assign(fr, fr.back.pop());
    fr.backT = fr.calmT = now;
    frcSettle(s);
    if (fr.cap !== cap) fr.have = false;          // доля кусков растёт на ходу, без перезапуска часов
    easeNote('возвращено: плавность', { уровень: frcEff(s), wait: Math.round(fr.hold / 1000) });
    frcSyncUi();
    kick();
  }
  // доля или уровень только что изменились: старые промахи, потери и пары в очереди о новой ступени ничего не говорят
  const FRC_SETTLE = 4000;
  function frcSettle(s) {
    const fr = s.frc, now = performance.now();
    s.quietUntil = Math.max(s.quietUntil, now + FRC_SETTLE);
    easeFresh(s, now);
    fr.easeT = TL.from = now;
    fr.miss.length = 0;
    fr.msFlow = 0; fr.msDraw = 0; fr.tlWin = null; TL.ms = 0;
  }
  // настройку плавности или фильм сменили: облегчение начинается с чистого листа
  function frcFresh(fr) { fr.cap = 99; fr.tlStep = 0; fr.back.length = 0; fr.hold = BACK_HOLD; fr.big = undefined; fr.no4k = false; }
  // настоящее 4K важнее кусков сети: выше 1440 строк сначала «Классика»; сеть вернётся обычным порядком после спокойствия, если на
  // меньшем размере укладывалась с запасом и на этом фильме в 4K ещё не подводила. Ниже 1440 сеть возвращается сразу
  const FRC_BIG = 1440, FRC_BIG_ROOM = 0.6;
  function frcBySize(s) {
    const fr = s.frc, big = s.video.videoHeight > FRC_BIG;
    if (big === fr.big || !s.video.videoHeight) return;
    const switched = fr.big !== undefined, slow = fr.msSmall > FRC_BIG_ROOM * s.fi;
    if (big) fr.small = { cap: fr.cap, tlStep: fr.tlStep, back: fr.back };   // как было на меньшем размере, вместе с тем, что ещё вернуть
    const trial = !fr.no4k && !slow ? [{ cap: 99, tlStep: TL_STEPS.length - 1 }] : [];
    Object.assign(fr, big ? { cap: 3, tlStep: 0, back: trial } : fr.small || { cap: 99, tlStep: 0, back: [] }, { big, hold: BACK_HOLD, calmT: performance.now() });
    if (switched) frcSettle(s);
  }

  // ступенью ниже (судья самой плавности и общее облегчение)
  function frcLower(s) {
    const fr = s.frc, now = performance.now();
    if (fr.big && fr.tlOn && fr.cap > 3) {          // сеть не потянула 4K: без неё до конца фильма в этом размере
      fr.no4k = true; fr.cap = 3; fr.back.length = 0;
      frcSettle(s); fr.have = false; frcSyncUi();
      easeNote('облегчено: плавность', { уровень: frcEff(s) });
      return;
    }
    const cur = frcEff(s);
    if (now - fr.backT < BACK_HOLD) fr.hold = Math.min(BACK_HOLD_MAX, fr.hold * 2);
    else if (now - fr.backT > BACK_FORGET) fr.hold = BACK_HOLD;
    fr.back.push({ cap: fr.cap, tlStep: fr.tlStep });
    fr.calmT = now;
    if (fr.tlOn && fr.cap > 3) tlEaseNext(fr);   // куски RIFE: сначала меньшая доля тайлов, потом без кусков
    else fr.cap = cur === 6 ? 3 : cur === 3 ? 2 : 0;
    frcSettle(s);
    fr.have = false;
    frcSyncUi();
    easeNote('облегчено: плавность', { уровень: frcEff(s) });
  }

  // раз в секунду: скорость входа и выхода, цена, облегчение
  const FRC_EASE_COOLDOWN = 4000;
  function frcSecond() {
    const s = st;
    if (!s || s.dead || !s.frc) return;
    const fr = s.frc;
    fr.srcFps = fr.srcN; fr.srcN = 0;
    fr.outFps = fr.drawN; fr.drawN = 0;
    TL.drawWin.push([TL.drawN, TL.drawOn]); TL.drawN = 0; TL.drawOn = 0;
    if (TL.drawWin.length > 5) TL.drawWin.shift();
    const now = performance.now();
    if (s.video.currentSrc !== fr.film) { fr.film = s.video.currentSrc; frcFresh(fr); }
    while (fr.miss.length && now - fr.miss[0] > 5000) fr.miss.shift();
    if (S.frc > 0) frcPublish(frcPlan(s) && fr.have ? fr.clock.D : 0);
    if (s.video.paused || document.hidden || now < s.quietUntil || !S.autoEase) { fr.calmT = now; fr.miss.length = 0; return; }
    if (!fr.big && fr.tlOn && TL.ms) fr.msSmall = TL.ms;   // прогноз для 4K: кусков там столько же
    if (!frcPlan(s)) { frcBack(s, now); return; }        // облегчение убавило плавность до нуля: ждём спокойствия без неё
    if (!fr.have) return;
    if (now - fr.easeT < FRC_EASE_COOLDOWN) return;
    const util = (fr.msFlow * fr.srcFps + fr.msDraw * fr.outFps) / 1000;
    // одно время видеокарты не повод: свободная сбавляет частоту, и метки завышены. Нужны и пропущенные показы
    let heavy = fr.miss.length >= 4 && (util > FRC_COSTLY || fr.msFlow > s.fi * 0.6 || droppedRecent(s) >= dropLimit(s));   // потери видео вместе с пропусками: перегрузка настоящая
    if (fr.tlOn) {                               // куски RIFE: сеть не укладывается в интервал пары или не успевает брать пары (скользящее окно ~5 с)
      const w = fr.tlWin || (fr.tlWin = []);
      w.push([TL.jobs, TL.skipped]);
      if (w.length > 6) w.shift();
      const dj = w[w.length - 1][0] - w[0][0], dd = w[w.length - 1][1] - w[0][1];
      heavy = heavy || TL.ms > 0.95 * s.fi || (dj + dd >= 24 && dd / (dj + dd) > 0.3);   // TL.ms — время с ожиданием очереди (не чистая цена), поэтому порог высокий: ступень вниз при задержке, не успевающей за парой
    } else fr.tlWin = null;
    if (heavy || missShare(fr) >= MISS_MANY || fr.pressure === 'serious' || fr.pressure === 'critical') {
      frcLower(s);
    } else frcBack(s, now);
  }
