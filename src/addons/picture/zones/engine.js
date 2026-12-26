//! зоны: план кадра, ресурсы, кодирование проходов, замеры
  // ---- план кадра: что включено и что уже облегчено -----------------------------------------------------------------------------------------
  const nnWanted = () => S.nnFire || S.nnText || S.nnFace;
  function znPlan(s) {
    // «Аниме» идёт по всему кадру: зоны и их сети в это время не считаются
    if (anWanted(s)) return { use: false, zones: false, mush: false, modes: [], dbg: 0, needZone: false, fire: false, nets: false, anime: true };
    const eased = s.eased;
    const nets = !eased.includes('nn') && !s.srOn;     // сеть чёткости уже прошла по кадру: вторую поверх не считаем
    const ul = S.nnUL && !eased.includes('nnUL');
    const frac = S.nnBig ? 0.30 : 0.15, fracT = S.nnBig ? 0.20 : 0.10, fracF = S.nnBig ? 0.16 : 0.08;   // огонь / текст / лица: доля кадра в тайлах (текст и лица реже, VL и UL дороже)
    const modes = [];
    if (nets && S.nnFire) modes.push({ id: 'fire', net: ul ? 'ul' : 'softM', frac, src: 'fire', chan: [1, 0, 0, 0], blend: 1 });
    if (nets && S.nnText) modes.push({ id: 'text', net: ul ? 'ul' : 'm', frac: fracT, src: 'zone', chan: [0, 1, 0, 0], blend: 1 });
    if (nets && S.nnFace) modes.push({ id: 'face', net: ul ? 'ul' : 'vl', frac: fracF, src: 'zone', chan: [0, 0, 1, 0], blend: 0.5 });
    const zones = !!S.zn;
    const dbg = S.znDbg | 0;
    const mush = !!S.zb;
    const needZone = zones || mush || modes.some((m) => m.src === 'zone') || dbg === 1;
    return { use: zones || mush || modes.length > 0 || dbg > 0, zones, mush, modes, dbg, needZone, fire: modes.some((m) => m.id === 'fire'), nets: modes.length > 0 };
  }

  // ---- ресурсы (по размеру кадра), экземпляры сетей ------------------------------------------------------------------------------------------
  function znFreeInst(it) {
    for (const b of [it.xin, it.act, it.lst, it.args, it.twb, it.selb, it.tstat, it.su, it.gu, ...it.rb.map((r) => r.buf)]) b?.destroy();
  }
  function znFree(s) {
    const z = s.zn;
    if (!z) return;
    for (const it of Object.values(z.inst)) znFreeInst(it);
    for (const t of [...z.zt, ...(z.zm || []), z.zwT, z.d, z.dbg]) t?.destroy();
    for (const b of [z.ubZ, z.ubM, z.ubZM, z.ubZW, z.ubDbg, z.qsBuf, z.qrb?.[0]?.buf, z.qrb?.[1]?.buf]) b?.destroy();
    z.qs?.destroy();
    s.zn = null;
  }
  function znEnsure(s) {
    const g = gpu, { device } = g;
    const key = `${s.vw}x${s.vh}:${s.pw}x${s.ph}`;
    if (s.zn && s.zn.key === key) return s.zn;
    znFree(s);
    znGlobalPipes();
    const T = (w, h, extra = 0) => device.createTexture({ size: [w, h], format: 'rgba16float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | extra });
    const zw = Math.ceil(s.vw / 16), zh = Math.ceil(s.vh / 16);
    const z = s.zn = {
      key, zw, zh, cols: Math.ceil(s.vw / ZN_TILE), rows: Math.ceil(s.vh / ZN_TILE),
      zt: [T(zw, zh), T(zw, zh)], zi: 0, haveZ: false, zm: [T(zw, zh, GPUTextureUsage.COPY_SRC), T(zw, zh, GPUTextureUsage.COPY_SRC)], zmi: 0, haveM: false,
      zwT: T(s.qw, s.qh), d: T(s.vw, s.vh), dbg: T(s.pw, s.ph), have: false, inst: {}, cutSeen: 0,
      ubZ: device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      ubM: device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      ubZM: device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      ubZW: device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      ubDbg: device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      ms: 0, msN: 0, tilesPct: {}, qs: null,
    };
    z.ztV = z.zt.map((t) => t.createView());
    z.zmV = z.zm.map((t) => t.createView());
    z.dV = z.d.createView();
    z.zwV = z.zwT.createView();
    z.dbgV = z.dbg.createView();
    if (g.ts) {
      z.qs = device.createQuerySet({ type: 'timestamp', count: 2 });
      z.qsBuf = device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
      z.qrb = [0, 1].map(() => ({ busy: false, buf: device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }) }));
    }
    return z;
  }

  function znInst(s, z, m) {
    const g = gpu, { device } = g;
    let it = z.inst[m.id];
    if (it && it.netKey === m.net && it.frac === m.frac) return it;
    if (it) { znFreeInst(it); delete z.inst[m.id]; }
    const net0 = znNetDesc(m.net), esz = g.f16 ? 2 : 4, nT = z.cols * z.rows;
    const maxBind = device.limits.maxStorageBufferBindingSize;
    const perTile = net0.S * net0.S * net0.cat * 4 * esz;
    let K = Math.max(1, Math.round(m.frac * nT));
    let cap = Math.min(nT, K + Math.ceil(K * 0.6) + 2);
    const lim = Math.max(2, Math.floor(Math.min(ZN_MAX_ATLAS, maxBind) / perTile));
    if (cap > lim) { cap = lim; K = Math.max(1, Math.floor(cap / 1.4)); }
    const P = znNetPipes(m.net, cap), net = P.net;
    const SB = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC;
    const buf = (size, usage = SB) => device.createBuffer({ size: Math.max(16, Math.ceil(size / 16) * 16), usage });
    it = z.inst[m.id] = {
      id: m.id, netKey: m.net, frac: m.frac, P, net, K, cap, nT,
      xin: buf(cap * net.S * net.S * 4 * esz), act: buf(cap * net.S * net.S * net.cat * 4 * esz),
      lst: buf(4 * (1 + 2 * cap)), args: buf(64, SB | GPUBufferUsage.INDIRECT),
      twb: buf(4 * nT), selb: buf(4 * nT), tstat: buf(8 * nT),
      su: device.createBuffer({ size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      gu: device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      rb: [0, 1].map(() => ({ busy: false, buf: device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }) })),
      nAct: 0, nSel: 0, n: 0, blend: m.blend, chan: m.chan,
    };
    device.queue.writeBuffer(it.gu, 0, new Uint32Array([net.S, net.halo, 0, 0]));
    // состояние тайлов нулевое
    device.queue.writeBuffer(it.twb, 0, new Float32Array(nT));
    device.queue.writeBuffer(it.selb, 0, new Uint32Array(nT));
    it.bgConv = P.conv.map((p, l) => device.createBindGroup({
      layout: p.getBindGroupLayout(0),
      entries: (net.layers[l].kind === 0 ? [{ binding: 0, resource: { buffer: it.xin } }] : [])
        .concat([{ binding: 1, resource: { buffer: P.wts } }, { binding: 2, resource: { buffer: it.act } }, { binding: 3, resource: { buffer: it.lst } }]),
    }));
    it.bgSel = device.createBindGroup({
      layout: gpu.znG.sel.getBindGroupLayout(0),
      entries: [it.tstat, it.twb, it.selb, it.lst, it.args, it.su].map((b, i) => ({ binding: i, resource: { buffer: b } })),
    });
    return it;
  }

  function znWriteSU(s, z, it, hard, wmW, wmH, chan) {
    const ab = new ArrayBuffer(80), u = new Uint32Array(ab), f = new Float32Array(ab);
    u[0] = z.cols; u[1] = z.rows; u[2] = it.K; u[3] = it.cap; u[4] = wmW; u[5] = wmH; u[6] = s.vw; u[7] = s.vh;
    f[8] = 0.6; f[9] = 0.15; u[10] = hard ? 1 : 0; u[11] = it.net.S;
    f.set(chan, 12); f[16] = it.blend; u[17] = it.net.halo; u[18] = it.net.PX;
    gpu.device.queue.writeBuffer(it.su, 0, ab);
  }

  // кодирование всех проходов модуля для кадра (в порядке: зоны, вес огня, тайлы+сети, добавка); возвращает, нужны ли привязки зон/добавки
  function znEncode(enc, s, z, ext, plan, newFrame) {
    const g = gpu, { device, sampler } = g, G = g.znG;
    const doNew = newFrame || !z.have || (plan.needZone && !z.haveZ);
    z.active = false;
    if (plan.mush) device.queue.writeBuffer(z.ubM, 0, new Float32Array([S.zbStr / 100, s.pw === s.vw && s.ph === s.vh ? 1 : 0, s.vw, s.vh]));
    if (!doNew) return;
    const cutFresh = !!s.cutT && s.cutT !== z.cutSeen;
    z.cutSeen = s.cutT || 0;
    const hard = s.znReset || cutFresh || !z.have;
    s.znReset = false;
    const steps = [];
    // зоны 16×16
    if (plan.needZone) {
      const prev = z.zi, cur = 1 - z.zi;
      device.queue.writeBuffer(z.ubZ, 0, new Float32Array([s.vw, s.vh, 0.4, S.zn ? S.znStr / 100 : 0, hard || !z.haveZ ? 1 : 0, 0, 0, 0]));
      const bg = device.createBindGroup({ layout: G.zone.getBindGroupLayout(0), entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: ext }, { binding: 2, resource: z.ztV[prev] }, { binding: 3, resource: { buffer: z.ubZ } }] });
      steps.push((tw) => pass(enc, G.zone, bg, z.zt[cur], tw));
      z.zi = cur; z.haveZ = true;
    }
    if (plan.mush && (hard || !z.haveM || s.frame % 2 === 0)) {   // детектор через кадр (EMA и так сглаживает)
      const hardM = hard || !z.haveM;
      const cm = 1 - z.zmi;
      device.queue.writeBuffer(z.ubZM, 0, new Float32Array([s.vw, s.vh, hardM ? 1 : 0, 0]));
      const bgm = device.createBindGroup({ layout: G.mush.getBindGroupLayout(0), entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: ext }, { binding: 2, resource: z.zmV[z.zmi] }, { binding: 3, resource: { buffer: z.ubZM } }, { binding: 4, resource: z.ztV[z.zi] }] });
      steps.push((tw) => pass(enc, G.mush, bgm, z.zm[cm], tw));
      z.zmi = cm; z.haveM = true;
    }
    // вес огня из карты HDR (кадр 1/4)
    if (plan.fire && s.hdrHave) {
      device.queue.writeBuffer(z.ubZW, 0, new Float32Array([ZN_FIRE_T0, ZN_FIRE_T1, S.nnBlik ? 1 : 0, ZN_FLASH_K]));
      const bg = device.createBindGroup({ layout: G.zw.getBindGroupLayout(0), entries: [{ binding: 0, resource: s.hEView[s.hI] }, { binding: 1, resource: { buffer: z.ubZW } }] });
      steps.push((tw) => pass(enc, G.zw, bg, z.zwT, tw));
    }
    // сети
    let first = true;
    for (const m of plan.modes) {
      const it = znInst(s, z, m);
      it.blend = m.blend; it.chan = m.chan;
      const wmV = m.src === 'fire' ? z.zwV : z.ztV[z.zi];
      const wmW = m.src === 'fire' ? s.qw : z.zw, wmH = m.src === 'fire' ? s.qh : z.zh;
      if (m.src === 'fire' && !s.hdrHave) continue;
      znWriteSU(s, z, it, hard, wmW, wmH, m.chan);
      const bgStat = device.createBindGroup({ layout: G.stat.getBindGroupLayout(0), entries: [{ binding: 0, resource: wmV }, { binding: 1, resource: { buffer: it.tstat } }, { binding: 2, resource: { buffer: it.su } }] });
      const bgGather = device.createBindGroup({ layout: it.P.gather.getBindGroupLayout(0), entries: [{ binding: 0, resource: ext }, { binding: 1, resource: { buffer: it.lst } }, { binding: 2, resource: { buffer: it.xin } }, { binding: 3, resource: { buffer: it.gu } }] });
      steps.push((tw) => {
        const cp = enc.beginComputePass(tw ? { timestampWrites: tw } : {});
        cp.setPipeline(G.stat); cp.setBindGroup(0, bgStat); cp.dispatchWorkgroups(z.cols, z.rows);
        cp.setPipeline(G.sel); cp.setBindGroup(0, it.bgSel); cp.dispatchWorkgroups(1);
        cp.setPipeline(it.P.gather); cp.setBindGroup(0, bgGather); cp.dispatchWorkgroupsIndirect(it.args, 16);
        for (let l = 0; l < it.P.conv.length; l++) { cp.setPipeline(it.P.conv[l]); cp.setBindGroup(0, it.bgConv[l]); cp.dispatchWorkgroupsIndirect(it.args, 0); }
        cp.end();
      });
      const bgSc = device.createBindGroup({ layout: it.P.scatter.getBindGroupLayout(0), entries: [{ binding: 0, resource: ext }, { binding: 1, resource: { buffer: it.lst } }, { binding: 2, resource: { buffer: it.act } },
        { binding: 3, resource: { buffer: it.twb } }, { binding: 4, resource: wmV }, { binding: 5, resource: sampler }, { binding: 6, resource: { buffer: it.su } }] });
      const isFirst = first;
      steps.push((tw) => {
        const desc = { colorAttachments: [{ view: z.dV, loadOp: isFirst ? 'clear' : 'load', storeOp: 'store', clearValue: [0, 0, 0, 0] }] };
        if (tw) desc.timestampWrites = tw;
        const p = enc.beginRenderPass(desc);
        p.setPipeline(it.P.scatter); p.setBindGroup(0, bgSc); p.drawIndirect(it.args, 32); p.end();
      });
      first = false;
      z.active = true;
    }
    // выполнить; метки времени на первом и последнем проходе
    const ts = z.qs && z.qrb.find((r) => !r.busy) && newFrame && s.frame % STATS_EVERY === 1 ? z.qrb.find((r) => !r.busy) : null;
    steps.forEach((fn, i) => {
      let tw = null;
      if (ts) {
        tw = {};
        if (i === 0) { tw.querySet = z.qs; tw.beginningOfPassWriteIndex = 0; }
        if (i === steps.length - 1) { tw.querySet = z.qs; tw.endOfPassWriteIndex = 1; }
        if (!tw.querySet) tw = null;
      }
      fn(tw);
    });
    if (steps.length) z.have = true;
    if (ts && steps.length) {
      enc.resolveQuerySet(z.qs, 0, 2, z.qsBuf, 0);
      enc.copyBufferToBuffer(z.qsBuf, 0, ts.buf, 0, 16);
      z.pendingTs = ts;
    }
    // счётчики тайлов (каждый 3-й кадр)
    z.pendingRb = [];
    if (newFrame && s.frame % STATS_EVERY === 2) {
      for (const m of plan.modes) {
        const it = z.inst[m.id];
        const r = it && it.rb.find((x) => !x.busy);
        if (r) { enc.copyBufferToBuffer(it.args, 48, r.buf, 0, 16); z.pendingRb.push([it, r]); }
      }
    }
    if (!plan.nets) z.active = false;
  }

  // после submit: асинхронное чтение времени и счётчиков
  function znPost(s, z) {
    const ts = z.pendingTs;
    z.pendingTs = null;
    if (ts) {
      ts.busy = true;
      ts.buf.mapAsync(GPUMapMode.READ).then(() => {
        const t = new BigUint64Array(ts.buf.getMappedRange().slice(0, 16));
        const ms = Number(t[1] - t[0]) / 1e6;
        if (ms > 0 && ms < 1000) { z.ms = z.msN ? z.ms * 0.8 + ms * 0.2 : ms; z.msN++; }
        ts.buf.unmap(); ts.busy = false;
      }).catch(() => { ts.busy = false; });
    }
    for (const [it, r] of z.pendingRb || []) {
      r.busy = true;
      r.buf.mapAsync(GPUMapMode.READ).then(() => {
        const u = new Uint32Array(r.buf.getMappedRange().slice(0, 16));
        it.nAct = u[0]; it.nSel = u[1];
        r.buf.unmap(); r.busy = false;
      }).catch(() => { r.busy = false; });
    }
    z.pendingRb = [];
  }

  // отладочный проход: зоны или разница ×8 (читает то, что уходит в итоговый шейдер, пишет в z.dbg)
  function znDbgPass(enc, s, z, srcView, mode, plan) {
    const g = gpu, G = g.znG;
    g.device.queue.writeBuffer(z.ubDbg, 0, new Float32Array([mode, plan.mush ? 1 : 0, 0, 0]));
    const bg = g.device.createBindGroup({ layout: G.dbg.getBindGroupLayout(0), entries: [{ binding: 0, resource: srcView }, { binding: 1, resource: z.ztV[z.zi] }, { binding: 2, resource: plan.nets ? z.dV : G.dummyD }, { binding: 3, resource: g.sampler }, { binding: 4, resource: { buffer: z.ubDbg } }, { binding: 5, resource: plan.mush ? z.zmV[z.zmi] : G.dummyD }] });
    pass(enc, G.dbg, bg, z.dbg);
    return z.dbgV;
  }
