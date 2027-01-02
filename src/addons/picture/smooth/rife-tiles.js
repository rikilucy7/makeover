//! «Классика + RIFE (куски)», уровень 6: выбор трудных тайлов, прогон сети, вклейка
  // ======================================================================
  // Куски RIFE (0.12.0): плавность «С нейросетью» (уровень 6). Классика с уточнением и маскировкой считает всё; нейросеть RIFE 4.25 (hzwer/Practical-RIFE, MIT)
  // считается только на самых трудных тайлах и вклеивается поверх (в FS_WARP_TL). Своё устройство WebGPU vx, не ORT: WGSL-порт сети (WG выше) на кропах.
  // ----------------------------------------------------------------------
  // На каждую новую пару кадров: (1) проход FS_WARP_TL в режиме 6 на 1/4 кадра при t=½ даёт «трудность» (расхождение сдвинутых кадров), CS_TLS усредняет по тайлам
  // 64 px, значения читаются на CPU (~400 float); (2) tlPlan выбирает top-N% тайлов с трудностью > 0,02 (N = 10, при облегчении 5 и 2; гистерезис: вес тайла вверх за 2 пары,
  // вниз за 3), покрывает их квадратными блоками 1×1, 2×2 или 3×3 тайла (кроп = блок + поле 32 px, размеры 128/192/256, повтор края кадра) под бюджет по площади,
  // кладёт внутренности блоков в атлас своего кадра очереди; (3) одним батчем на размер: вход (tlXSrc) → Head → IFBlock'и → выход (tlESrc) в атлас
  // (поток в A и в B, маска). Один прогон на пару, t = ½; для показа поток масштабируется линейно (F_t→0 = 2t·F_½→0, F_t→1 = 2(1−t)·F_½→1).
  // Показ (frcWarp → tlWarp) идёт на каждый кадр экрана; пока результат пары не готов (onSubmittedWorkDone), в кусках стоит классика. Перо 8 px по краю блока и по тайлам (веса).
  // ======================================================================
  const TL_LAYOUT = {"layers":{"h0":{"cin4":1,"cout4":4,"w":0,"b":144,"a":148},"h1":{"cin4":4,"cout4":4,"w":152,"b":728,"a":732},"h2":{"cin4":4,"cout4":4,"w":736,"b":1312,"a":1316},"h3":{"cin4":4,"cout4":1,"w":1320,"b":1576,"a":1577},"b0a":{"cin4":4,"cout4":24,"w":1578,"b":5034,"a":5058},"b0b":{"cin4":24,"cout4":48,"w":5082,"b":46554,"a":46602},"b0r0":{"cin4":48,"cout4":48,"w":46650,"b":129594,"a":129642},"b0r1":{"cin4":48,"cout4":48,"w":129690,"b":212634,"a":212682},"b0r2":{"cin4":48,"cout4":48,"w":212730,"b":295674,"a":295722},"b0r3":{"cin4":48,"cout4":48,"w":295770,"b":378714,"a":378762},"b0r4":{"cin4":48,"cout4":48,"w":378810,"b":461754,"a":461802},"b0r5":{"cin4":48,"cout4":48,"w":461850,"b":544794,"a":544842},"b0r6":{"cin4":48,"cout4":48,"w":544890,"b":627834,"a":627882},"b0r7":{"cin4":48,"cout4":48,"w":627930,"b":710874,"a":710922},"b0t":{"cin4":48,"cout4":13,"w":710970,"b":750906,"a":750919},"b1a":{"cin4":7,"cout4":16,"w":750932,"b":754964,"a":754980},"b1b":{"cin4":16,"cout4":32,"w":754996,"b":773428,"a":773460},"b1r0":{"cin4":32,"cout4":32,"w":773492,"b":810356,"a":810388},"b1r1":{"cin4":32,"cout4":32,"w":810420,"b":847284,"a":847316},"b1r2":{"cin4":32,"cout4":32,"w":847348,"b":884212,"a":884244},"b1r3":{"cin4":32,"cout4":32,"w":884276,"b":921140,"a":921172},"b1r4":{"cin4":32,"cout4":32,"w":921204,"b":958068,"a":958100},"b1r5":{"cin4":32,"cout4":32,"w":958132,"b":994996,"a":995028},"b1r6":{"cin4":32,"cout4":32,"w":995060,"b":1031924,"a":1031956},"b1r7":{"cin4":32,"cout4":32,"w":1031988,"b":1068852,"a":1068884},"b1t":{"cin4":32,"cout4":13,"w":1068916,"b":1095540,"a":1095553},"b2a":{"cin4":7,"cout4":12,"w":1095566,"b":1098590,"a":1098602},"b2b":{"cin4":12,"cout4":24,"w":1098614,"b":1108982,"a":1109006},"b2r0":{"cin4":24,"cout4":24,"w":1109030,"b":1129766,"a":1129790},"b2r1":{"cin4":24,"cout4":24,"w":1129814,"b":1150550,"a":1150574},"b2r2":{"cin4":24,"cout4":24,"w":1150598,"b":1171334,"a":1171358},"b2r3":{"cin4":24,"cout4":24,"w":1171382,"b":1192118,"a":1192142},"b2r4":{"cin4":24,"cout4":24,"w":1192166,"b":1212902,"a":1212926},"b2r5":{"cin4":24,"cout4":24,"w":1212950,"b":1233686,"a":1233710},"b2r6":{"cin4":24,"cout4":24,"w":1233734,"b":1254470,"a":1254494},"b2r7":{"cin4":24,"cout4":24,"w":1254518,"b":1275254,"a":1275278},"b2t":{"cin4":24,"cout4":13,"w":1275302,"b":1295270,"a":1295283},"b3a":{"cin4":7,"cout4":8,"w":1295296,"b":1297312,"a":1297320},"b3b":{"cin4":8,"cout4":16,"w":1297328,"b":1301936,"a":1301952},"b3r0":{"cin4":16,"cout4":16,"w":1301968,"b":1311184,"a":1311200},"b3r1":{"cin4":16,"cout4":16,"w":1311216,"b":1320432,"a":1320448},"b3r2":{"cin4":16,"cout4":16,"w":1320464,"b":1329680,"a":1329696},"b3r3":{"cin4":16,"cout4":16,"w":1329712,"b":1338928,"a":1338944},"b3r4":{"cin4":16,"cout4":16,"w":1338960,"b":1348176,"a":1348192},"b3r5":{"cin4":16,"cout4":16,"w":1348208,"b":1357424,"a":1357440},"b3r6":{"cin4":16,"cout4":16,"w":1357456,"b":1366672,"a":1366688},"b3r7":{"cin4":16,"cout4":16,"w":1366704,"b":1375920,"a":1375936},"b3t":{"cin4":16,"cout4":13,"w":1375952,"b":1389264,"a":1389277},"b4a":{"cin4":7,"cout4":4,"w":1389290,"b":1390298,"a":1390302},"b4b":{"cin4":4,"cout4":8,"w":1390306,"b":1391458,"a":1391466},"b4r0":{"cin4":8,"cout4":8,"w":1391474,"b":1393778,"a":1393786},"b4r1":{"cin4":8,"cout4":8,"w":1393794,"b":1396098,"a":1396106},"b4r2":{"cin4":8,"cout4":8,"w":1396114,"b":1398418,"a":1398426},"b4r3":{"cin4":8,"cout4":8,"w":1398434,"b":1400738,"a":1400746},"b4r4":{"cin4":8,"cout4":8,"w":1400754,"b":1403058,"a":1403066},"b4r5":{"cin4":8,"cout4":8,"w":1403074,"b":1405378,"a":1405386},"b4r6":{"cin4":8,"cout4":8,"w":1405394,"b":1407698,"a":1407706},"b4r7":{"cin4":8,"cout4":8,"w":1407714,"b":1410018,"a":1410026},"b4t":{"cin4":8,"cout4":13,"w":1410034,"b":1416690,"a":1416703}},"vec4":1416716};
  const TL_CLS = [128, 192, 256];                   // размер кропа = 64·k + 64, k = 1..3 (блок k×k тайлов с полем 32 px)
  const TL_STEPS = [5, 2];                          // доля тайлов, %: обычная и при облегчении
  const TL_NEED = { 1: 1, 2: 3, 3: 5 };             // минимум трудных тайлов в блоке k×k (иначе дешевле несколько мелких)
  const TL_MAXB = 96;
  const TL_GRID = 510;                                 // тайлов в кадре 1920×1080: выше кусков не больше, чем на нём, и сеть не дорожает
  const tlCount = (nt, pct) => Math.max(1, Math.round(pct / 100 * Math.min(nt, TL_GRID)));
  const TL_HYST = 0.08;                                // добавка к трудности тайла, который уже выбран (против мигания)
  const TL_FLY = 2;                                    // пар сети в очереди GPU: колбэк о готовности приходит позже кадра, ждать его до следующей пары нельзя
  // вторая пара встаёт в очередь, только пока сеть укладывается в интервал кадра: иначе очередь отнимает видеокарту у показа
  const tlFull = (s) => TL.fly >= (TL.ms > 0.85 * s.fi ? 1 : TL_FLY);
  const TL_FADE = 30;                                  // мс: плавное появление кусков, если результат пришёл посреди пары
  const TL = {
    status: 'idle',            // idle | loading | ready | none (нет весов) | error
    err: '', key: '', errKey: '', preparing: false, noneChecked: false,
    nets: null, pipeCache: new Map(), wbuf: null, wbufF16: false, wname: '', mem: 0,
    fly: 0, doneAt: 0, from: 0, jobs: 0, skipped: 0, cuts: 0, ms: 0, latRead: 0, latDone: 0, hitN: 0, hitOk: 0, drawN: 0, drawOn: 0, drawWin: [],
    last: { tiles: 0, blocks: 0, cls: [0, 0, 0], area: 0, share: 0 },
  };
  const tlGrid = (s) => { const ntx = Math.ceil(s.pw / 64), nty = Math.ceil(s.ph / 64); return { ntx, nty, nt: ntx * nty }; };
  // ёмкость под обычную долю (сети и атлас под неё, при облегчении используется меньше)
  function tlCaps(s) {
    const g = tlGrid(s);
    const nSel = tlCount(g.nt, TL_STEPS[0]);
    const A = nSel * 4096 * 2.2;
    const N = {};
    TL_CLS.forEach((c, i) => { N[c] = Math.min([48, 24, 12][i], Math.max(1, Math.ceil(A / (c * c)))); });
    return { ...g, nSel, A, N };
  }
  const tlF16 = () => !!(gpu && gpu.f16);
  const tlKey = (caps) => [tlF16() ? 16 : 32, caps.N[128], caps.N[192], caps.N[256]].join('/');

  // конвейеры карты трудности и вклейки, один раз на устройство (как frcInit)
  function tlInitGpu() {
    const g = gpu;
    if (g.tlP) return g.tlP;
    if (g.tlBuilding || g.tlErr) return null;
    g.tlBuilding = true;
    const { device, mk, mod } = g;
    device.pushErrorScope('validation');
    const p = { warp: mk(FS_WARP_TL, FRC_FMT), scs: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_TLS), entryPoint: 'cs' } }) };
    device.popErrorScope().then((e) => {
      g.tlBuilding = false;
      if (e) { g.tlErr = e.message; TL.status = 'error'; TL.err = 'шейдер: ' + e.message; console.error('[vx] куски RIFE: шейдеры:', e.message); } else g.tlP = p;
      frcSyncUi(); kick();
    });
    return null;
  }

  function tlBufs(net) {
    const out = [];
    const add = (b) => { if (b && typeof b.destroy === 'function') out.push(b); };
    for (const v of Object.values(net.B)) { if (Array.isArray(v)) v.forEach(add); else add(v); }
    for (const g of net.blk) for (const v of Object.values(g)) add(v);
    return out;
  }
  function tlDropNets(nets) {
    for (const c of TL_CLS) {
      const n = nets[c];
      if (!n) continue;
      for (const b of tlBufs(n.net)) b.destroy();
      n.orgBuf.destroy(); n.dstBuf.destroy();
    }
  }
  function tlFreeNets() {
    if (!TL.nets) return;
    tlDropNets(TL.nets);
    TL.nets = null; TL.key = ''; TL.mem = 0;
  }

  // веса: файл rife425_wgsl_f16.bin (export_rife.py), лежит в IndexedDB страницы под ключом «wgsl:имя»; сети и конвейеры строятся один раз
  async function tlPrepare(s, caps, key) {
    if (TL.preparing) return;
    TL.preparing = true; TL.status = 'loading'; TL.err = '';
    const epoch = TL.epoch | 0, nets = {}, stale = () => epoch !== (TL.epoch | 0);
    frcSyncUi();
    const dev = gpu.device, f16 = tlF16();
    let scoped = true;
    dev.pushErrorScope('validation');
    try {
      const m = (await STORE.list()).find((x) => x.key.startsWith('wgsl:'));
      if (!m) { TL.status = 'none'; return; }
      const need = TL_LAYOUT.vec4 * 8;
      if (!TL.wbuf || TL.wbufF16 !== f16 || TL.wname !== m.key) {
        const raw = await STORE.get(m.key);
        if (stale()) return;
        if (!raw || raw.byteLength !== need) throw new Error(`файл весов «${m.key.slice(5)}» не подходит: ${raw ? raw.byteLength : 0} байт, нужно ${need} (rife425_wgsl_f16.bin)`);
        const h = new Uint16Array(raw);
        let data = h;
        if (!f16) {
          const lut = new Float32Array(65536);
          for (let i = 0; i < 65536; i++) lut[i] = h2f(i);
          data = new Float32Array(h.length);
          for (let i = 0; i < h.length; i++) data[i] = lut[h[i]];
        }
        if (TL.wbuf) TL.wbuf.destroy();
        TL.wbuf = dev.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
        dev.queue.writeBuffer(TL.wbuf, 0, data);
        TL.wbufF16 = f16; TL.wname = m.key;
      }
      if (stale()) return;
      tlFreeNets();
      let mem = 0;
      const U = GPUBufferUsage;
      for (const c of TL_CLS) {
        const N = caps.N[c];
        const net = await WG.create(dev, { N, f16, wbuf: TL.wbuf, layout: TL_LAYOUT, PW: c, PH: c, scale: 1, nT: 1, noFinal: true, pipeCache: TL.pipeCache });
        if (net.errs.length) throw new Error('шейдер сети ' + c + ': ' + net.errs[0]);
        const mkp = (code) => dev.createComputePipelineAsync({ layout: 'auto', compute: { module: dev.createShaderModule({ code }), entryPoint: 'main' } });
        const [xp, ep] = await Promise.all([mkp(tlXSrc(c, f16)), mkp(tlESrc(c))]);
        nets[c] = {
          c, N, net, xp, ep,
          orgBuf: dev.createBuffer({ size: Math.max(16, N * 8), usage: U.STORAGE | U.COPY_DST }),
          dstBuf: dev.createBuffer({ size: Math.max(16, N * 16), usage: U.STORAGE | U.COPY_DST }),
        };
        for (const b of tlBufs(net)) mem += b.size;
      }
      const err = await dev.popErrorScope();
      scoped = false;
      if (err) throw new Error(err.message);
      if (stale()) { tlDropNets(nets); return; }
      TL.nets = nets; TL.key = key; TL.mem = mem; TL.status = 'ready';
    } catch (e) {
      if (stale()) { try { tlDropNets(nets); } catch (x) { /* не всё успело создаться */ } return; }
      TL.status = 'error'; TL.err = String(e && e.message || e).slice(0, 300); TL.errKey = key;
      console.error('[vx] куски RIFE:', e);
    } finally {
      if (scoped) { try { await dev.popErrorScope(); } catch (e) { /* ок */ } }
      TL.preparing = false;
      frcSyncUi();
      kick();
    }
  }

  // готово ли всё для кусков на этом кадре (иначе идёт одна классика)
  function tlReady(s) {
    if (!tlInitGpu()) return false;
    const caps = tlCaps(s), key = tlKey(caps);
    if (TL.status === 'ready' && TL.key === key) return true;
    if (TL.preparing) return false;
    if (TL.status === 'error' && TL.errKey === key) return false;
    if (TL.status === 'none' && TL.noneChecked) return false;
    TL.noneChecked = true;
    tlPrepare(s, caps, key);
    return false;
  }

  // ресурсы под размер кадра: карта трудности, оценка по тайлам; атлас и таблицы свои у каждого кадра очереди: пока сеть считает
  // новую пару, на экране ещё две прежние
  function tlEnsureFrame(s) {
    const fr = s.frc, r = fr.res;
    const caps = tlCaps(s);
    const AW = 1024;
    const AH = Math.min(4096, Math.max(256, Math.ceil(caps.A * 0.56 * 1.5 / AW / 64) * 64 + 192));
    const cw = Math.ceil(s.pw / 4), ch = Math.ceil(s.ph / 4);
    const key = [s.pw, s.ph, AH].join();
    if (fr.tl && fr.tl.key === key && fr.tl.res === r) return fr.tl;
    tlFreeFrame(fr);
    const { device } = gpu, P = gpu.tlP, U = GPUBufferUsage, TU = GPUTextureUsage;
    const nt = caps.nt;
    const buf = (size, usage) => device.createBuffer({ size: Math.max(16, size), usage });
    const tl = {
      key, res: r, ntx: caps.ntx, nty: caps.nty, nt, cw, ch, AW, AH,
      cm: device.createTexture({ size: [cw, ch], format: FRC_FMT, usage: TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING }),
      tsBuf: buf(nt * 4, U.STORAGE | U.COPY_SRC),
      tsRb: buf(nt * 4, U.MAP_READ | U.COPY_DST),
      su: buf(16, U.UNIFORM | U.COPY_DST),
      ubConf: buf(48, U.UNIFORM | U.COPY_DST),
      W: new Float32Array(nt), u: new Float32Array(8), bg0: new Map(),
      pairId: 0, rbBusy: false,
    };
    tl.slot = r.slot.map(() => {
      const x = {
        aF: device.createTexture({ size: [AW, AH], format: 'rgba16float', usage: TU.STORAGE_BINDING | TU.TEXTURE_BINDING }),
        aM: device.createTexture({ size: [AW, AH], format: 'rgba16float', usage: TU.STORAGE_BINDING | TU.TEXTURE_BINDING }),
        tT: buf(nt * 4, U.STORAGE | U.COPY_DST),
        tW: buf(nt * 4, U.STORAGE | U.COPY_DST),
        tB: buf(TL_MAXB * 32, U.UNIFORM | U.COPY_DST),
        tU: buf(32, U.UNIFORM | U.COPY_DST),
        id: 0, ready: false, readyAt: 0, nBlocks: 0,
      };
      x.bg1 = device.createBindGroup({ layout: P.warp.getBindGroupLayout(1), entries: [x.aF.createView(), x.aM.createView(), { buffer: x.tT }, { buffer: x.tW }, { buffer: x.tB }, { buffer: x.tU }]
        .map((resource, binding) => ({ binding, resource })) });
      return x;
    });
    device.queue.writeBuffer(tl.su, 0, new Uint32Array([caps.ntx, caps.nty, 0, 0]));
    tl.bgS = device.createBindGroup({ layout: P.scs.getBindGroupLayout(0), entries: [
      { binding: 0, resource: tl.cm.createView() }, { binding: 1, resource: { buffer: tl.tsBuf } }, { binding: 2, resource: { buffer: tl.su } }] });
    fr.tl = tl;
    return tl;
  }
  function tlFreeFrame(fr) {
    const tl = fr.tl;
    if (!tl) return;
    tl.dead = true;
    for (const t of [tl.cm, tl.tsBuf, tl.tsRb, tl.su, tl.ubConf, ...tl.slot.flatMap((x) => [x.aF, x.aM, x.tT, x.tW, x.tB, x.tU])]) t.destroy();
    fr.tl = null;
  }
  // очередь кадров начата заново: прежние куски и веса тайлов не годятся
  function tlReset(fr) {
    const tl = fr.tl;
    if (!tl) return;
    tl.pairId++;
    for (const x of tl.slot) { x.id = 0; x.ready = false; x.nBlocks = 0; }
    tl.W.fill(0);
  }

  function tlBg0(s, tl, ub, a, b) {
    const k = a * FRC_QUEUE + b + (ub === tl.ubConf ? ':score' : '');
    let bg = tl.bg0.get(k);
    if (!bg) tl.bg0.set(k, bg = frcWarpBind(s, gpu.tlP.warp, ub, a, b));
    return bg;
  }
  function passTL(enc, pipe, bg0, bg1, target, ts) {
    const desc = { colorAttachments: [{ view: target.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] };
    if (ts) desc.timestampWrites = ts;
    const p = enc.beginRenderPass(desc);
    p.setPipeline(pipe);
    p.setBindGroup(0, bg0);
    p.setBindGroup(1, bg1);
    p.draw(3);
    p.end();
  }

  // доля тайлов с учётом облегчения; когда ступени кончились, кусков нет совсем
  const tlPct = (fr) => TL_STEPS[Math.min(fr.tlStep | 0, TL_STEPS.length - 1)];
  function tlEaseNext(fr) {
    if (++fr.tlStep >= TL_STEPS.length) fr.cap = 3;
  }

  // новая пара (кадры очереди a → b): карта трудности (1/4 кадра) → тайлы → чтение на CPU; в кодировщике кадра vx после потока и статистики
  function tlFrame(enc, s, a, b) {
    const fr = s.frc, P = gpu.tlP;
    const tl = tlEnsureFrame(s);
    const pair = { a, b, id: ++tl.pairId, slot: tl.slot[b], t0: performance.now() };
    pair.slot.id = pair.id; pair.slot.ready = false; pair.slot.nBlocks = 0;
    // карта этой пары читается, если буфер свободен; прошлая годится, пока отстала не больше чем на две пары
    const read = !tl.rbBusy, pred = tl.lastSc && tl.lastSc.length === tl.nt && tl.lastId >= pair.id - 2;
    if (tlFull(s) || (!read && !pred)) { TL.skipped++; return; }
    if (read) {
      gpu.device.queue.writeBuffer(tl.ubConf, 0, frcWarpU(s, 0.5, 1, true));
      passTL(enc, P.warp, tlBg0(s, tl, tl.ubConf, a, b), pair.slot.bg1, tl.cm);
      const cp = enc.beginComputePass();
      cp.setPipeline(P.scs);
      cp.setBindGroup(0, tl.bgS);
      cp.dispatchWorkgroups(tl.ntx, tl.nty);
      cp.end();
      enc.copyBufferToBuffer(tl.tsBuf, 0, tl.tsRb, 0, tl.nt * 4);
      tl.rbBusy = true;
    }
    const id = pair.id;
    // выбор тайлов по карте ПРЕДЫДУЩЕЙ пары: сеть стартует сразу после кадра, не ждёт чтения карты (~10 мс из ~40 мс пары);
    // карта этой пары читается параллельно и пойдёт на следующую
    if (pred) fr.post.push(() => {
      if (s.dead || tl.dead || id !== tl.pairId || !fr.tlOn || !TL.nets || tlFull(s)) { TL.skipped++; return; }
      tl.predId = id;
      tlGo(s, tl, tl.lastSc, pair);
    });
    if (read) fr.post.push(() => {
      tl.tsRb.mapAsync(GPUMapMode.READ).then(() => {
        const sc = new Float32Array(tl.tsRb.getMappedRange().slice(0));
        tl.tsRb.unmap();
        tl.rbBusy = false;
        if (s.dead || tl.dead || !fr.tlOn || !TL.nets) { return; }
        const lr = performance.now() - pair.t0;
        TL.latRead = TL.latRead ? TL.latRead * 0.9 + lr * 0.1 : lr;
        if (tl.predId === id) {                                 // совпадение выбранного по прошлой карте с трудными тайлами этой пары (в статусе «попадание»)
          let sum = 0; for (let i = 0; i < tl.nt; i++) sum += sc[i];
          if (sum / tl.nt <= 0.6 && tl.W) {
            const nSel = tlCount(tl.nt, tlPct(fr));
            const ord = Array.from({ length: tl.nt }, (_, i) => i).sort((a, b) => sc[b] - sc[a]).slice(0, nSel).filter((i) => sc[i] > 0.02);
            let hit = 0; for (const i of ord) if (tl.W[i] > 0.03) hit++;
            if (ord.length) { TL.hitN += ord.length; TL.hitOk += hit; }
          }
        }
        tl.lastSc = sc; tl.lastId = id;
        if (pred) return;                                      // этой парой уже занята сеть по прошлой карте
        if (id !== tl.pairId) { TL.skipped++; return; }
        tlGo(s, tl, sc, pair);
      }).catch(() => { tl.rbBusy = false; });
    });
  }

  // выбор тайлов, блоки, атлас
  function tlPlan(s, tl, sc, pct) {
    const { ntx, nty, nt, W } = tl;
    let sum = 0;
    for (let i = 0; i < nt; i++) sum += sc[i];
    if (sum / nt > 0.6) return null;                             // склейка: всё «трудное», пара не считается
    const nSel = tlCount(nt, pct);
    const key = (i) => sc[i] + (W[i] > 0.4 ? TL_HYST : 0);
    const order = Array.from({ length: nt }, (_, i) => i).sort((a, b) => key(b) - key(a));
    const sel = new Uint8Array(nt);
    let ns = 0;
    for (let k = 0; k < nt && ns < nSel; k++) { const i = order[k]; if (sc[i] > 0.02) { sel[i] = 1; ns++; } }
    for (let i = 0; i < nt; i++) W[i] = sel[i] ? Math.min(1, W[i] + 0.5) : Math.max(0, W[i] - 0.34);
    const seeds = [];
    for (let i = 0; i < nt; i++) if (W[i] > 0.03) seeds.push(i);
    seeds.sort((a, b) => W[b] * (0.3 + sc[b]) - W[a] * (0.3 + sc[a]));
    const Acap = nSel * 4096 * 2.2 + 16384;
    const asg = new Uint8Array(nt), blocks = [], cnt = [0, 0, 0];
    let area = 0;
    for (const sd of seeds) {
      if (asg[sd] || blocks.length >= TL_MAXB) continue;
      const sx = sd % ntx, sy = (sd / ntx) | 0;
      for (const k of [3, 2, 1]) {
        const C = k * 64 + 64, ci = k - 1;
        if (cnt[ci] >= TL.nets[C].N || area + C * C > Acap) continue;
        let best = null, bc = 0;
        for (let oy = 0; oy < k; oy++) for (let ox = 0; ox < k; ox++) {
          const x0 = sx - ox, y0 = sy - oy;
          if (x0 < 0 || y0 < 0 || x0 + k > ntx || y0 + k > nty) continue;
          let c = 0, bad = false;
          for (let yy = 0; yy < k && !bad; yy++) for (let xx = 0; xx < k; xx++) {
            const i = (y0 + yy) * ntx + x0 + xx;
            if (asg[i]) { bad = true; break; }
            if (W[i] > 0.03) c++;
          }
          if (!bad && c > bc) { bc = c; best = [x0, y0]; }
        }
        if (best && bc >= TL_NEED[k]) {
          const [x0, y0] = best;
          for (let yy = 0; yy < k; yy++) for (let xx = 0; xx < k; xx++) asg[(y0 + yy) * ntx + x0 + xx] = 1;
          blocks.push({ x0, y0, k, C, ci });
          cnt[ci]++; area += C * C;
          break;
        }
      }
    }
    // атлас: полки по убыванию размера
    blocks.sort((a, b) => b.k - a.k);
    const placed = [];
    let px = 0, py = 0, rowH = 0;
    for (const b of blocks) {
      const x = b.x0 * 64, y = b.y0 * 64;
      b.rx = x; b.ry = y; b.rw = Math.min(b.k * 64, s.pw - x); b.rh = Math.min(b.k * 64, s.ph - y);
      if (px + b.rw > tl.AW) { px = 0; py += rowH; rowH = 0; }
      if (py + b.rh > tl.AH) continue;                        // в атлас не влез: блок отбрасывается
      b.ax = px; b.ay = py; px += b.rw; rowH = Math.max(rowH, b.rh);
      placed.push(b);
    }
    return { blocks: placed, sel, ns, nSel };
  }

  function tlGo(s, tl, sc, pair) {
    const fr = s.frc, { device } = gpu, slot = pair.slot;
    const plan = tlPlan(s, tl, sc, tlPct(fr));
    if (!plan) { tl.W.fill(0); TL.cuts++; return; }
    const { blocks } = plan;
    const nt = tl.nt;
    const tT = new Uint32Array(nt), tW = new Float32Array(nt), tB = new Float32Array(TL_MAXB * 8);
    const per = { 128: { org: [], dst: [] }, 192: { org: [], dst: [] }, 256: { org: [], dst: [] } };
    let tiles = 0;
    blocks.forEach((b, bi) => {
      for (let yy = 0; yy < b.k; yy++) for (let xx = 0; xx < b.k; xx++) {
        const i = (b.y0 + yy) * tl.ntx + b.x0 + xx;
        tT[i] = bi + 1; tW[i] = tl.W[i]; if (tl.W[i] > 0.03) tiles++;
      }
      tB.set([b.rx, b.ry, b.rw, b.rh, b.ax, b.ay, b.C, b.k], bi * 8);
      per[b.C].org.push(b.rx - 32, b.ry - 32);
      per[b.C].dst.push(b.ax, b.ay, b.rw, b.rh);
    });
    device.queue.writeBuffer(slot.tT, 0, tT);
    device.queue.writeBuffer(slot.tW, 0, tW);
    device.queue.writeBuffer(slot.tB, 0, tB);
    slot.nBlocks = blocks.length;
    if (!blocks.length) {
      TL.last = { tiles: 0, blocks: 0, cls: [0, 0, 0], area: 0, share: 0 };
      slot.ready = true;                                       // кусков нет: показывается классика, считать нечего
      return;
    }
    const A = fr.res.slot[pair.a].R, B = fr.res.slot[pair.b].R;
    const enc = device.createCommandEncoder();
    const ps = enc.beginComputePass();
    let area = 0;
    const cls = [0, 0, 0];
    TL_CLS.forEach((c, ci) => {
      const n = per[c].org.length / 2;
      if (!n) return;
      cls[ci] = n; area += n * c * c;
      const cn = TL.nets[c], net = cn.net;
      device.queue.writeBuffer(cn.orgBuf, 0, new Int32Array(per[c].org));
      device.queue.writeBuffer(cn.dstBuf, 0, new Int32Array(per[c].dst));
      net.setT(0, 0.5);
      const xbg = device.createBindGroup({ layout: cn.xp.getBindGroupLayout(0), entries: [
        { binding: 0, resource: A.createView() }, { binding: 1, resource: B.createView() },
        { binding: 2, resource: { buffer: cn.orgBuf } }, { binding: 3, resource: { buffer: net.B.img } }] });
      ps.setPipeline(cn.xp); ps.setBindGroup(0, xbg); ps.dispatchWorkgroups(c / 8, c / 8, n);
      net.encodeHead(enc, ps, n);
      net.encodeT(enc, 0, ps, n);
      const ebg = device.createBindGroup({ layout: cn.ep.getBindGroupLayout(0), entries: [
        { binding: 0, resource: { buffer: net.B.flw } }, { binding: 1, resource: { buffer: net.B.mf } }, { binding: 2, resource: { buffer: cn.dstBuf } },
        { binding: 3, resource: slot.aF.createView() }, { binding: 4, resource: slot.aM.createView() }] });
      ps.setPipeline(cn.ep); ps.setBindGroup(0, ebg); ps.dispatchWorkgroups((c - 64) / 8, (c - 64) / 8, n);
    });
    ps.end();
    TL.fly++;
    const t0 = performance.now();
    device.queue.submit([enc.finish()]);
    TL.last = { tiles, blocks: blocks.length, cls, area, share: area / (s.pw * s.ph) };
    device.queue.onSubmittedWorkDone().then(() => {
      const now = performance.now(), ms = now - Math.max(t0, TL.doneAt);   // без ожидания предыдущей пары
      TL.doneAt = now;
      if (t0 >= TL.from) TL.ms = TL.ms ? TL.ms * 0.8 + ms * 0.2 : ms;   // пары, отправленные до смены ступени, не в счёт
      const ld = now - pair.t0;
      TL.latDone = TL.latDone ? TL.latDone * 0.9 + ld * 0.1 : ld;
      TL.fly--; TL.jobs++;
      if (!tl.dead && slot.id === pair.id) { slot.ready = true; slot.readyAt = performance.now(); }
    }).catch(() => { TL.fly--; });
  }

  // кадр экрана: классика + куски (если результат пары готов)
  function tlWarp(enc, s, pos, pairOK, ts) {
    const fr = s.frc, tl = fr.tl, slot = tl.slot[pos.b.n], { device } = gpu;
    device.queue.writeBuffer(fr.res.ubWarp, 0, frcWarpU(s, pos.x, 0, pairOK));
    const state = pairOK && slot.ready && slot.nBlocks ? 1 : 0;
    const fade = state ? Math.min(1, (performance.now() - slot.readyAt) / TL_FADE) : 1;   // результат пришёл посреди пары: куски вплывают за ~30 мс, а не выскакивают
    tl.u.set([state, tl.ntx, tl.nty, fade * fade * (3 - 2 * fade), s.pw, s.ph, 0, 0]);
    device.queue.writeBuffer(slot.tU, 0, tl.u);
    TL.drawN++; if (state) TL.drawOn++;
    passTL(enc, gpu.tlP.warp, tlBg0(s, tl, fr.res.ubWarp, pos.a.n, pos.b.n), slot.bg1, fr.res.out, ts);
  }

  function tlStatLines(fr) {
    const L = [];
    const mb = (n) => (n / 1048576).toFixed(0);
    if (!fr.tlOn) {
      if (TL.status === 'none') L.push('Куски RIFE: модель не скачана (кнопка «Скачать» в «Плавности»): пока без нейросети');
      else if (TL.status === 'loading') L.push('Куски RIFE: строю сеть…');
      else if (TL.status === 'error') L.push('Куски RIFE: ошибка ' + TL.err + ' (пока без нейросети)');
      else L.push('Куски RIFE: ждём кадры…');
      return L;
    }
    const pct = tlPct(fr), l = TL.last;
    L.push(`куски RIFE: ${pct}% тайлов · ${l.tiles} тайлов в ${l.blocks} блоках (1×1: ${l.cls[0]}, 2×2: ${l.cls[1]}, 3×3: ${l.cls[2]}), кроп ${(l.share * 100).toFixed(1)}% кадра · ${tlF16() ? 'f16' : 'f32'}, память ${mb(TL.mem)} МБ`);
    const dw = TL.drawWin.length ? TL.drawWin.reduce((a, b) => a + b[1], 0) / Math.max(1, TL.drawWin.reduce((a, b) => a + b[0], 0)) : 0;
    L.push(`RIFE ${TL.ms.toFixed(1)} мс на пару (с ожиданием очереди) · результат готов через ${TL.latDone.toFixed(0)} мс после кадра (карта тайлов ${TL.latRead.toFixed(0)}), пар посчитано ${TL.jobs}, пропущено ${TL.skipped}, склеек ${TL.cuts}${TL.hitN ? ', тайлы по прошлой карте попали в трудные ' + Math.round(100 * TL.hitOk / TL.hitN) + '%' : ''} · кусками показано ${(dw * 100).toFixed(0)}% кадров экрана`);
    if (fr.tlStep) L.push(`облегчено: ${pct}% тайлов`);
    return L;
  }

  // «Плавность» убрали или модель в хранилище сменилась: буферы сетей и веса освобождаем, при нужде загрузятся из IndexedDB заново
  function tlStop() {
    TL.epoch = (TL.epoch | 0) + 1;
    tlFreeNets();
    TL.wbuf?.destroy();
    TL.wbuf = null; TL.wname = ''; TL.status = 'idle'; TL.err = ''; TL.errKey = ''; TL.noneChecked = false;
  }
