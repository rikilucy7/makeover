//! плавность: ресурсы, поток, показ на частоте экрана, задержка звука (__vxFrc)
  // ======================================================================
  // Плавность (интерполяция кадров): ресурсы, кадр, показ на частоте экрана, авто-облегчение
  // Промежуточные кадры строит нейросеть RIFE (net.js): поток и маску на каждую соседнюю пару. Пока она не работает (веса грузятся, строится,
  // нет файла, ошибка, компьютер не успевает), идут кадры фильма как есть тем же путём, с теми же часами и задержкой: включение и отключение
  // сети картинку и звук не дёргает.
  // Выкл = ровно прежний путь (ни ресурсов, ни проходов, ни rAF-цикла). Включено: цепочка vx считается на кадр видео, как раньше; результат
  // ложится в очередь кадров (FRC_QUEUE, с «Отладкой плавности» длиннее). Что показывать, решают свои часы (clock.js): на каждый кадр экрана
  // берётся пара из очереди вокруг этого времени и по ней строится кадр. Картинка идёт с отставанием FRC_DELAY кадров фильма; на столько же
  // задерживает звук «Плеер: звук».
  // ======================================================================
  const FRC_QUEUE = 5;                   // кадров в очереди: к отставанию 2,5 кадра добавляется до кадра запаса, с которым Chrome отдаёт кадр до показа
  const FRC_FMT = 'rgb10a2unorm';        // кадры очереди и собранный кадр: вдвое меньше памяти, чем rgba16float (4K: 33 МБ на кадр)
  const FRC_HDR_BIND = [3, 4, 6, 9];     // привязки итогового прохода с картами HDR: у каждого кадра очереди свои

  // шейдеры и конвейеры создаются один раз на устройство; ошибка шейдера не роняет vx, плавность просто не включается
  function frcInit() {
    const g = gpu;
    if (g.frcP) return g.frcP;
    if (g.frcBuilding || g.frcErr) return null;
    g.frcBuilding = true;
    const { device, mk } = g;
    device.pushErrorScope('validation');
    const p = { copy: mk(FS_FCOPY, FRC_FMT), net: mk(FS_NET, FRC_FMT) };
    device.popErrorScope().then((e) => {
      g.frcBuilding = false;
      if (e) { g.frcErr = e.message; console.error('[vx] плавность: шейдеры:', e.message); } else g.frcP = p;
      frcSyncUi();
      kick();
    });
    return null;
  }

  const frcNew = () => ({
    hz: 60, rafDt: 16.7, lastRaf: 0, rafId: 0, lastDraw: 0, miss: [], off: false, back: [], hold: BACK_HOLD, backT: -1e9, calmT: 0, have: false,
    q: [], iq: 0, clock: frcClockNew(), n: 0, next: 0, seen: [], lastKey: '', drawnOn: '',
    srcN: 0, drawN: 0, srcFps: 0, outFps: 0, msDraw: 0, easeT: 0, key: '', fin: null, post: [], skipped: 0, why: '',
    res: null, netOn: false, soft: false, fine: 1, fineT: 0, netLow: false, calm: false, netWin: null, stillMt: null,      // calm: прошлая пара почти стояла
    log: [], at: null,      // «Отладка плавности»: журнал показов и выбранный на паузе (step.js)
    gone: [],               // показы, чьих кадров в очереди уже нет: { kind, ticks }, только для ленты
  });

  function frcFreeRes(fr) {
    const r = fr.res;
    if (!r) return;
    for (const t of [...r.own, ...r.slot.flatMap((x) => [...x.hdr, ...(x.net || [])])]) t?.destroy?.();
    for (const t of r.timers) { t.qs.destroy(); t.buf.destroy(); t.rb.destroy(); }
    fr.res = null; fr.fin = null; fr.have = false; fr.q.length = 0; fr.log.length = 0; fr.at = null;
  }

  function frcFree(s) { if (s.frc) { s.frc.dead = true; frcFreeRes(s.frc); } }

  // ресурсы под размеры обработки (pw×ph) и кадра 1/4 (qw×qh). Очередь кадров от сети не зависит: её поток и маску подгоняет frcNetFit
  function frcEnsure(s) {
    const fr = s.frc;
    const n = stepQueue(s, netSize(s.pw, s.ph), fr.res?.slot.length);
    const key = [s.pw, s.ph, s.qw, s.qh, s.vw, s.vh, n].join();
    if (fr.res && fr.key === key) { frcNetFit(fr); return fr.res; }
    frcFreeRes(fr);
    fr.key = key;
    const { device } = gpu;
    const own = [];
    const keep = (x) => { own.push(x); return x; };
    const T = (w, h, extra = 0, format = 'rgba16float') => keep(device.createTexture({ size: [Math.max(1, w), Math.max(1, h)], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | extra }));
    const small = (size, usage) => device.createBuffer({ size, usage });
    const buf = (size, usage) => keep(small(size, usage));
    const r = {
      own, net: null,
      slot: Array.from({ length: n }, () => ({
        R: T(s.pw, s.ph, 0, FRC_FMT),
        st: buf(64, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC),      // решение сети об этой паре
        rb: buf(64, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST), rbBusy: false,
        hdr: [],                                                           // карты HDR этого кадра (создаются по первой копии)
      })),
      out: T(s.pw, s.ph, 0, FRC_FMT),
      dummy: T(1, 1),
      ubWarp: buf(48, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST),
      fix: fixRes(s.pw, s.ph, T, buf),
      bgWarp: new Map(),
      timers: gpu.ts ? [0, 1, 2].map(() => ({
        qs: device.createQuerySet({ type: 'timestamp', count: 2 }),
        buf: small(16, GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC),
        rb: small(16, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST), busy: false,
      })) : [],
    };
    for (const t of r.timers) { t.b = { querySet: t.qs, beginningOfPassWriteIndex: 0 }; t.e = { querySet: t.qs, endOfPassWriteIndex: 1 }; }
    r.outView = r.out.createView();
    fr.res = r;
    fr.have = false;
    frcNetFit(fr);
    return r;
  }

  // сменился размер готовой сети: посчитанное пропало, эти пары идут без движения, очередь и часы те же
  function frcNetFit(fr) {
    const r = fr.res, net = NET.net, was = r.net;
    r.net = net;
    if (was?.W === net?.W && was?.H === net?.H) return;
    for (const x of r.slot) { x.net?.forEach((t) => t.destroy()); x.net = null; }
    r.bgWarp.clear();
    for (const e of fr.q) { e.ready = false; if (e.move) e.move = false; }
    fr.log = fr.log.filter((x) => !x.moves);
    fr.at = null;
  }

  // поток и маска пары: под размер той сети, что её считает
  function frcSlotNet(slot, { W, H }) {
    if (slot.net?.[0].width === W && slot.net[0].height === H) return slot.net;
    slot.net?.forEach((t) => t.destroy());
    const usage = GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING;
    return (slot.net = [0, 1].map(() => gpu.device.createTexture({ size: [W, H], format: 'rgba16float', usage })));
  }

  // источник вместо ресурсов, пока шейдеры строятся или сломаны
  const frcErr = () => (gpu && gpu.frcErr) || '';

  // включена и не снята из-за нагрузки
  const frcRuns = (s) => S.smooth && !s.frc?.off;
  // идёт ли путь плавности (очередь и часы): источник заметно медленнее экрана. Сеть при этом может ещё не работать (netOn)
  function frcPlan(s) {
    const fr = s.frc;
    if (!S.on || !S.smooth || !gpu || frcErr() || !frcInit()) return false;
    const fps = 1000 / s.fi;
    const target = S.frcFps ? Math.min(S.frcFps, fr.hz * 1.05) : fr.hz;
    if (fps < 8 || fps > target * 0.85) return false;
    const netOn = !fr.off && netReady(s), built = netOn && !fr.netOn;
    fr.netOn = netOn;
    if (built) frcSettle(s);                       // сеть только что построена: рывки сборки не в счёт
    return true;
  }
  // есть что сбавить: плавность идёт и сеть считает
  const frcCanLower = (s) => frcPlan(s) && s.frc.netOn;
  // есть RIFE-Next: она и первая ступень облегчения, зрителю о ней не говорим (разницы на глаз почти нет)
  const frcNext = (s) => !!s.frc?.res?.net?.light?.gray;
  // что снято с плавности из-за нагрузки, словами зрителя
  const frcEased = (s) => (!S.smooth || !(s.frc?.off || (s.frc?.netLow && !frcNext(s))) ? '' : `Плавность ${frcRuns(s) ? 'уменьшена' : 'выключена'}: ${s.frc.why}`);
  // почему между кадрами фильма ничего не достроено
  function frcWhy(s) {
    if (!frcRuns(s)) return 'плавность выключена: ' + s.frc.why;
    return s.frc.netOn ? 'плавность не успела' : netState().toLowerCase();
  }

  function frcOff(s) {
    const fr = s.frc;
    if (!fr) return;
    fr.have = false; fr.fin = null; fr.log.length = 0; fr.at = null;
    frcPublish(0);
  }

  // видео отстаёт от нормы на один интервал кадров источника: звук должен быть задержан на столько же (его читает kinopub-audio)
  let lagPub = 0;
  function lagPublish(ms) {          // тот же мост у «Пыли и царапин»: у них отставание на кадр
    const v = ms > 0 ? Math.round(ms) : 0;
    if (v === lagPub || (v && lagPub && Math.abs(v - lagPub) < 2)) return;
    lagPub = v;
    try { UW.__vxFrc = { lagMs: v, level: S.smooth }; UW.dispatchEvent(new UW.Event('vx-frc')); } catch (e) { /* без события */ }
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
    return S.smooth && fr.seen.some((x) => x.built) ? fr.seen.length : 0;
  }

  function frcTimer(fr) {
    const r = fr.res;
    return r && r.timers.find((t) => !t.busy) || null;
  }
  function frcTimerEnd(enc, t) { enc.resolveQuerySet(t.qs, 0, 2, t.buf, 0); enc.copyBufferToBuffer(t.buf, 0, t.rb, 0, 16); }
  function frcTimerRead(fr, t) {
    t.busy = true;
    t.rb.mapAsync(GPUMapMode.READ).then(() => {
      const a = new BigUint64Array(t.rb.getMappedRange().slice(0));
      t.rb.unmap();
      t.busy = false;
      const ms = Number(a[1] - a[0]) / 1e6;
      if (ms > 0 && ms < 500) fr.msDraw = fr.msDraw ? fr.msDraw * 0.9 + ms * 0.1 : ms;
    }).catch(() => { t.busy = false; });
  }
  // то, что идёт после submit (счёт сети)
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

  // новый кадр видео: обработанный кадр в очередь, пара с предыдущим уходит сети.
  // src = результат цепочки (резкость или главный проход)
  function frcFrame(enc, s, src, hard) {
    const fr = s.frc, r = fr.res;
    const rate = s.video.playbackRate || 1;
    const mt = s.lastMT >= 0 ? s.lastMT : s.video.currentTime;
    const first = !fr.have || hard;
    const prev = first ? null : fr.q[fr.q.length - 1];
    if (prev && mt < prev.mt + 1e-4) { frcRefresh(enc, s, src); return; }       // тот же кадр пришёл ещё раз
    if (first) { fr.q.length = 0; fr.log.length = 0; fr.at = null; fr.clock = frcClockNew(); fr.calm = false; }
    const n = prev ? (prev.n + 1) % r.slot.length : 0;
    const slot = r.slot[n];
    if (fr.q.length === r.slot.length) stepForget(fr, fr.q.shift());
    const e = { n, mt, ok: false, gate: 1 };
    fr.q.push(e);
    frcClockFrame(fr.clock, s.frameShown || performance.now(), mt, rate, s.fi);
    frcCopy(enc, src, slot);
    frcKeepHdr(enc, fr, slot);
    if (first) { fr.have = true; return; }
    e.ok = true;
    e.due = prev.mt * 1000 / rate + fr.clock.off + fr.clock.D;      // когда на экране первая фаза этой пары
    if (fr.netOn && r.net) fr.post.push(() => netRun(s, e, prev.n, n));      // поток и маску считает нейросеть, после отправки кадра
  }

  // кадр уже посчитан заново (ползунок, размер) без нового кадра видео: обновляем только самый новый в очереди
  function frcRefresh(enc, s, src) {
    const fr = s.frc, slot = fr.res.slot[fr.q[fr.q.length - 1].n];
    frcCopy(enc, src, slot);
    frcKeepHdr(enc, fr, slot);
  }

  // что показать в кадр экрана now: пара из очереди, положение в ней и пошло ли движение
  function frcLive(s, now) {
    const fr = s.frc;
    const show = frcPosition(s, now);
    const pairOK = show.a !== show.b && show.b.ok, e = show.b;
    // пара сети решается один раз, перед первой промежуточной фазой: не успела, значит вся без движения
    if (pairOK && e.move === undefined && show.x >= 0.002) {
      e.move = fr.netOn && !!e.ready;
      if (!e.move) { e.why = frcWhy(s); if (fr.netOn) NET.late++; }
    }
    show.moves = pairOK && !!e.move;
    show.raw = show.x;
    if (!show.moves) {                             // без движения: это настоящий кадр, а не фаза пары
      if (show.x >= 0.5) show.a = show.b; else show.b = show.a;
      show.x = 0; show.why = e.why;
    }
    frcSeen(fr, show, show.moves);
    stepNote(s, show);
    return show;
  }
  // доля точной выборки в показе: снятая из-за нагрузки уходит и возвращается за секунду, без скачка резкости
  const FRC_FINE_MS = 1000;
  function frcFine(fr, now) {
    const step = Math.min(100, Math.max(0, now - fr.fineT)) / FRC_FINE_MS;
    fr.fineT = now;
    return (fr.fine = fr.soft ? Math.max(0, fr.fine - step) : Math.min(1, fr.fine + step));
  }
  // кадр экрана в fr.res.out; show = заданный показ, иначе выбранный на паузе («Отладка плавности») или текущий. Возвращает, что показано
  function frcWarp(enc, s, now, ts, show = stepPick(s) || frcLive(s, now)) {
    const r = s.frc.res, { a, b, x, moves } = show;
    gpu.device.queue.writeBuffer(r.ubWarp, 0, new Float32Array([x, moves ? 1 : 0, S.frcBlur ? 1 : 0, frcFine(s.frc, now)]));
    const pipe = gpu.frcP.net;
    const key = a.n * r.slot.length + b.n;
    const flow = r.slot[b.n].net?.[0];      // у места очереди свои поток и маска, их размер меняется
    let hit = r.bgWarp.get(key);
    if (!hit || hit.flow !== flow) r.bgWarp.set(key, hit = { flow, bg: frcWarpBind(s, pipe, a.n, b.n) });
    pass(enc, pipe, hit.bg, r.out, ts);
    return show;
  }
  function frcWarpBind(s, pipe, a, b) {
    const r = s.frc.res, A = r.slot[a], B = r.slot[b], V = (t) => t.createView();
    const pair = [...(B.net || [r.dummy, r.dummy]).map(V), { buffer: r.ubWarp }, { buffer: B.st }];
    return gpu.device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [gpu.sampler, V(A.R), V(B.R), ...pair].map((resource, binding) => ({ binding, resource })) });
  }

  // показ без нового кадра видео (кадр экрана между кадрами видео): варп + итоговый проход
  function frcDrawOnly(s, now, show) {
    const fr = s.frc;
    if (!fr.fin || !fr.have || !fr.res || s.dead) return;
    const { device } = gpu;
    const tm = frcTimer(fr);
    const enc = device.createCommandEncoder();
    const pos = frcWarp(enc, s, now, tm ? tm.b : null, show);
    if (pos.phase !== undefined) { s.pData[3] = pos.phase; device.queue.writeBuffer(s.ubP, 12, s.pData, 3, 1); }      // зерно то же, что при этом показе
    const maps = fr.res.slot[(pos.x < 0.5 ? pos.a : pos.b).n].hdr;
    const entries = fr.fin.hdr ? fr.fin.entries.map((e) => {
      const m = maps[FRC_HDR_BIND.indexOf(e.binding)];
      return m ? { binding: e.binding, resource: m.createView() } : e;
    }) : fr.fin.entries;
    const bg = device.createBindGroup({ layout: fr.fin.pipe.getBindGroupLayout(0), entries });
    pass(enc, fr.fin.pipe, bg, s.ctx.getCurrentTexture(), tm ? tm.e : null);
    if (tm) frcTimerEnd(enc, tm);
    device.queue.submit([enc.finish()]);
    if (tm) frcTimerRead(fr, tm);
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
    if (!S.on || !S.smooth || s.video.paused || document.hidden) return;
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
    if (!fr.have || !fr.fin || !frcPlan(s)) { fr.stillMt = null; return; }
    // ручная частота ниже экрана: рисуем каждый k-й кадр экрана (при кратных частотах ровно, иначе с чередованием); равная экрану и выше = как «Авто»
    const every = S.frcFps ? fr.hz / S.frcFps : 1;
    if (every > 1.07) {
      const k = Math.abs(every - Math.round(every)) < 0.03 * every ? Math.round(every) : every;
      if (fr.n < fr.next - 0.01) return;
      fr.next = fr.next + k > fr.n ? fr.next + k : fr.n + k;
    }
    try {
      const show = frcLive(s, now);
      // сеть не работает: тот же кадр фильма уже на холсте, на частоте экрана его не перерисовываем
      const still = !fr.netOn && show.a === show.b ? show.a.mt : null;
      if (still !== null && still === fr.stillMt) return;
      fr.stillMt = still;
      frcDrawOnly(s, now, show);
    } catch (e) { fail(e); }
  }

  // снятые ступени плавности возвращаются так же, как шаги в ease.js: спокойно дольше hold — на ступень назад;
  // снова тяжело вскоре после возврата — ждём вдвое дольше
  // пропущенные показы за 5 с как доля обновлений экрана. Редкие бывают и без плавности (браузер, чужие программы): ступень из-за них не снимаем
  const MISS_MANY = 0.1, MISS_CALM = 0.06;
  const missShare = (fr) => fr.miss.length / (5 * fr.hz);
  function frcBack(s, now) {
    const fr = s.frc;
    if (!fr.back.length) return;
    if (missShare(fr) >= MISS_CALM || droppedRecent(s) >= DROP_LIMIT || (s.lagLog.length >= CALM_MIN && lagShare(s, calmLimit(s)) > CALM_SHARE)
      || (fr.netOn && NET.ms > 0.85 * s.fi)) { fr.calmT = now; return; }
    if (now - fr.calmT < fr.hold) return;
    const off = fr.off, said = frcEased(s);
    Object.assign(fr, fr.back.pop());
    fr.backT = fr.calmT = now;
    frcSettle(s);
    if (off) toast('Плавность снова включена', 3000);
    else if (said && !frcEased(s)) toast('Плавность снова в полную силу', 3000);
    easeNote('возвращено: плавность', { wait: Math.round(fr.hold / 1000) });
    frcSyncUi();
    kick();
  }
  // доля или уровень только что изменились: старые промахи, потери и пары в очереди о новой ступени ничего не говорят
  const FRC_SETTLE = 4000;
  function frcSettle(s) {
    const fr = s.frc, now = performance.now();
    s.quietUntil = Math.max(s.quietUntil, now + FRC_SETTLE);
    easeFresh(s, now);
    fr.easeT = NET.from = now;
    fr.miss.length = 0;
    fr.msDraw = 0; fr.netWin = null; NET.ms = 0;
  }
  // настройку плавности или фильм сменили: облегчение начинается с чистого листа
  function frcFresh(fr) { fr.off = false; fr.soft = false; fr.netLow = false; fr.back.length = 0; fr.hold = BACK_HOLD; fr.why = ''; }

  // ступенью ниже (судья самой плавности и общее облегчение): сначала RIFE-Next на все пары, потом точная выборка в показе и уточнение потока,
  // потом плавность снимается. Без RIFE-Next: выборка и уточнение, потом RIFE поменьше на все пары, потом снимается
  function frcLower(s, why) {
    const fr = s.frc, now = performance.now();
    fr.why = why;
    if (now - fr.backT < BACK_HOLD) fr.hold = Math.min(BACK_HOLD_MAX, fr.hold * 2);
    else if (now - fr.backT > BACK_FORGET) fr.hold = BACK_HOLD;
    fr.back.push({ off: fr.off, soft: fr.soft, netLow: fr.netLow });
    fr.calmT = now;
    if (fr.netOn && !fr.netLow && frcNext(s)) fr.netLow = true;
    else if (fr.netOn && !fr.soft) fr.soft = true;
    else if (fr.netOn && !fr.netLow) fr.netLow = true;
    else fr.off = true;
    frcSettle(s);
    frcSyncUi();
    if (frcEased(s)) toast(frcEased(s), 3000);
    easeNote('облегчено: плавность', { сеть: fr.off ? 'выключена' : !fr.netLow ? 'та же, выборка обычная' : !frcNext(s) ? 'меньше' : fr.soft ? 'RIFE-Next, выборка обычная' : 'RIFE-Next на все пары', повод: why });
  }

  // раз в секунду: скорость входа и выхода, цена, облегчение
  const FRC_EASE_COOLDOWN = 4000;
  const SOFT_LATE = 0.02;      // точная выборка мелочь: уступает видеокарту уже при редких опозданиях пар, остальные ступени ждут своего порога
  function frcSecond() {
    const s = st;
    if (!s || s.dead || !s.frc) return;
    netWarm();
    stepSync();        // полоса отладки появляется и там, где показов нет
    const fr = s.frc;
    fr.srcFps = fr.srcN; fr.srcN = 0;
    fr.outFps = fr.drawN; fr.drawN = 0;
    const now = performance.now();
    if (s.video.currentSrc !== fr.film) { fr.film = s.video.currentSrc; frcFresh(fr); }
    while (fr.miss.length && now - fr.miss[0] > 5000) fr.miss.shift();
    if (S.smooth) frcPublish(frcPlan(s) && fr.have ? fr.clock.D : 0);
    if (s.video.paused || document.hidden || now < s.quietUntil || !S.autoEase) { fr.calmT = now; fr.miss.length = 0; return; }
    if (!frcPlan(s) || fr.off) { frcBack(s, now); return; }        // облегчение убавило плавность до нуля: ждём спокойствия без неё
    if (!fr.have || !frcCanLower(s)) return;        // сеть строится или файла нет: сбавлять нечего
    if (now - fr.easeT < FRC_EASE_COOLDOWN) return;
    // судим только по тому, что видно зрителю: опоздавшие пары (скользящее окно ~5 с), пропущенные показы, потерянные кадры фильма.
    // Время видеокарты и нагрев не повод: свободная сбавляет частоту, метки растут вместе с очередью, а кадры приходят к сроку
    const w = fr.netWin || (fr.netWin = []);
    w.push([NET.jobs, NET.skipped + NET.late]);
    if (w.length > 6) w.shift();
    const dj = w[w.length - 1][0] - w[0][0], dd = w[w.length - 1][1] - w[0][1];
    const netLate = dj + dd >= 24 ? dd / (dj + dd) : 0, pct = (x) => Math.round(x * 100) + ' %';
    const why = netLate > (fr.soft ? 0.1 : SOFT_LATE) ? `нейросеть не успевала ${pct(netLate)} кадров`
      : missShare(fr) >= MISS_MANY ? `экран пропускал ${pct(missShare(fr))} показов`
        : fr.miss.length >= 4 && droppedRecent(s) >= dropLimit(s) ? `фильм терял кадры, ${droppedRecent(s)} за ${DROP_WINDOW / 1000} с` : '';
    if (why) frcLower(s, why); else frcBack(s, now);
  }
