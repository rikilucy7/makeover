//! «Продолжение кадра» на WebGPU: конвейер, текстуры, рендер
  // ======================================================================
  // Продолжение кадра (WebGPU): кадр → текстура ~480 px с мип-цепочкой,
  // снаружи кадра зеркальное продолжение, размытие растёт с расстоянием (LOD), к краям затухает
  // ======================================================================
  const WGSL_VS = `
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4f(p * 2.0 - 1.0, 0.0, 1.0);
}
`;
  // кадр видео (содержимое без вшитых полос) → уровень 0, в линейном свете, 4 отсчёта против ряби
  const WGSL_SRC = WGSL_VS + `
/*@include shaders/source.wgsl*/
`;
  // уровень L из уровня L-1: среднее 2×2 (билинейная выборка в центре)
  const WGSL_DOWN = WGSL_VS + `
@group(0) @binding(0) var lt: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let dst = vec2f(max(textureDimensions(lt) / 2u, vec2u(1u)));
  return textureSampleLevel(lt, smp, p.xy / dst, 0.0);
}
`;
  // крошечный кадр яркости (гамма) для оценки движения: 4 отсчёта уровня 1 на пиксель
  const WGSL_MOT = WGSL_VS + `
/*@include shaders/motion.wgsl*/
`;
  // итог: снаружи кадра — зеркальное продолжение, LOD растёт с расстоянием, к краям плеера затухание.
  // Свет от ярких мест: размытая энергия ярких мест у кромки, спадает с расстоянием.
  // Движение: выборка смещается вдоль движения камеры тем сильнее, чем дальше от кадра
  const WGSL_FINAL = WGSL_VS + `
/*@include shaders/final.wgsl*/
`;

  function gpuDestroy(f) {
    const G = f.gpu;
    f.gpu = null;
    if (!G) return;
    try { G.ctx.unconfigure(); } catch (e) { /* молча */ }
    try { G.device.destroy(); } catch (e) { /* молча */ }
  }

  // устройство пропало уже после запуска (сон, сброс видеокарты, упал процесс GPU): пока работает запасной слой, пробуем снова через
  // 2, 10, 30, 120, 300 секунд. Если WebGPU не было с самого начала, не пробуем
  const GPU_AGAIN = [2, 10, 30, 120, 300];
  function gpuAgain(cur) {
    const now = performance.now();
    if (now - cur.gpuLostT > 600000) cur.gpuTry = 0;
    if (!cur.gpuHad || cur.gpuTry >= GPU_AGAIN.length) { cur.gpuState = 'fail'; return; }
    cur.gpuLostT = now;
    cur.gpuState = 'wait';
    setTimeout(() => {
      if (F !== cur || cur.gpuState !== 'wait') return;
      cur.gpuState = 'off';                           // дальше refresh запустит сам, если «Продолжение» включено
      safe(refresh);
    }, GPU_AGAIN[cur.gpuTry++] * 1000);
  }

  function initGpu() {
    const cur = F;
    cur.gpuState = 'init';
    (async () => {
      if (!navigator.gpu) throw new Error('no webgpu');
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) throw new Error('no adapter');
      const ts = adapter.features.has('timestamp-query');
      const device = await adapter.requestDevice({ requiredFeatures: ts ? ['timestamp-query'] : [] });
      if (F !== cur) { device.destroy(); return; }
      device.addEventListener('uncapturederror', (e) => e.preventDefault());
      const ctx = cur.cont.getContext('webgpu');
      const format = navigator.gpu.getPreferredCanvasFormat();
      ctx.configure({ device, format, alphaMode: 'premultiplied' });
      const mod = (code) => device.createShaderModule({ code });
      const mSrc = mod(WGSL_SRC), mDown = mod(WGSL_DOWN), mFin = mod(WGSL_FINAL), mMot = mod(WGSL_MOT);
      const T = 'rgba16float';
      const pipe = (m, fmt, blend) => device.createRenderPipelineAsync({
        layout: 'auto',
        vertex: { module: m, entryPoint: 'vs' },
        fragment: { module: m, entryPoint: 'fs', targets: [blend ? { format: fmt, blend } : { format: fmt }] },
        primitive: { topology: 'triangle-list' },
      });
      const emaBlend = { srcFactor: 'constant', dstFactor: 'one-minus-constant', operation: 'add' };
      const [pSrc, pDown, pEma, pFin, pMot] = await Promise.all([
        pipe(mSrc, T), pipe(mDown, T), pipe(mDown, T, { color: emaBlend, alpha: emaBlend }), pipe(mFin, format),
        pipe(mMot, 'r8unorm'),
      ]);
      if (F !== cur) { device.destroy(); return; }
      const G = {
        device, ctx, format, pSrc, pDown, pEma, pFin, pMot,
        smp: device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' }),
        srcU: device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
        finU: device.createBuffer({ size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
        srcA: new Float32Array(8), finA: new Float32Array(20),
        motTex: null,
        motBuf: device.createBuffer({ size: 256 * MOT_H, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }),
        motBusy: false,
        tex: null, fresh: true, lastT: 0, frames: 0,
        ts, tsBusy: false, gpuMs: 0, cpuMs: 0, fps: 0, fpsN: 0, fpsT: performance.now(),
      };
      if (ts) {
        G.qs = device.createQuerySet({ type: 'timestamp', count: 2 });
        G.qRes = device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
        G.qRead = device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
      }
      G.motTex = device.createTexture({ size: [MOT_W, MOT_H], format: 'r8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
      G.motView = G.motTex.createView();
      cur.gpu = G;
      cur.gpuState = 'ok';
      cur.gpuHad = true;
      device.lost.then(() => {
        if (cur.gpu !== G) return;   // уничтожили сами
        cur.gpu = null;
        if (F !== cur) return;
        gpuAgain(cur);
        safe(refresh);
      });
      if (F === cur) safe(refresh);
    })().catch(() => {
      if (F !== cur) return;
      gpuDestroy(cur);
      gpuAgain(cur);
      safe(refresh);
    });
  }

  // текстура-источник с мип-цепочкой под пропорции содержимого
  function gpuTex(G, W, H) {
    if (G.tex) G.tex.destroy();
    const levels = Math.floor(Math.log2(Math.max(W, H))) + 1;
    const tex = G.device.createTexture({
      size: [W, H], format: 'rgba16float', mipLevelCount: levels,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
    });
    const lv = [];
    for (let i = 0; i < levels; i++) lv.push(tex.createView({ baseMipLevel: i, mipLevelCount: 1 }));
    const dl = G.pDown.getBindGroupLayout(0), el = G.pEma.getBindGroupLayout(0);
    const down = [null];
    for (let i = 1; i < levels; i++) {
      down.push(G.device.createBindGroup({
        layout: i === 2 ? el : dl,
        entries: [{ binding: 0, resource: lv[i - 1] }, { binding: 1, resource: G.smp }],
      }));
    }
    const motBg = G.device.createBindGroup({
      layout: G.pMot.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: tex.createView() }, { binding: 1, resource: G.smp }],
    });
    const fin = G.device.createBindGroup({
      layout: G.pFin.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: tex.createView() }, { binding: 1, resource: G.smp }, { binding: 2, resource: { buffer: G.finU } }],
    });
    Object.assign(G, { tex, W, H, levels, lv, down, fin, fresh: true, motBg });
  }

  function contTick(force) {
    if (!F || !F.gpu || document.hidden || !layers().cont) return;
    const now = performance.now();
    if (!force && now - F.contT < 1000 / CONT_FPS - 3) return;
    F.contT = now;
    contRender(now);
  }

  function contRender(now) {
    const G = F.gpu, v = F.video, cv = F.cont;
    if (v.readyState < 2 || !v.videoWidth) return;
    const V = vis();
    if (!V || V.full) return;
    const t0 = performance.now();
    const { g } = V;
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.max(8, Math.min(2048, Math.round(g.pw * dpr / 4)));
    const ch = Math.max(8, Math.min(2048, Math.round(g.ph * dpr / 4)));
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    const { l: bl, t: bt } = F.bars;
    const ar = (v.videoWidth * (1 - 2 * bl)) / (v.videoHeight * (1 - 2 * bt));
    const W = ar >= 1 ? CONT_SRC : Math.max(8, Math.round(CONT_SRC * ar));
    const H = ar >= 1 ? Math.max(8, Math.round(CONT_SRC / ar)) : CONT_SRC;
    if (!G.tex || G.W !== W || G.H !== H) gpuTex(G, W, H);
    const ext = G.device.importExternalTexture({ source: v });

    const spillA = spillOn();
    const mo = F.mo;
    flowTick(now);
    G.srcA.set([bl, bt, 1 - 2 * bl, 1 - 2 * bt, W, H, 0, 0]);
    G.device.queue.writeBuffer(G.srcU, 0, G.srcA);
    const kx = cw / g.pw, ky = ch / g.ph;
    G.finA.set([
      cw, ch, V.rx * kx, V.ry * ky, g.w * kx, g.h * ky, W, H,
      0.6 * S.blur / 50, 0, G.levels - 1, S.fall / 100,
      lookGain(), layerSat(SAT.cont), spillA ? S.spillK / 100 : 0, spillA ? spillCap() : 0,
      mo.O[0], mo.O[1], 0, 0,
    ]);
    G.device.queue.writeBuffer(G.finU, 0, G.finA);

    // дальние зоны сглаживаем во времени: уровень 2 смешивается с прошлым (уровни выше считаются из него)
    const ema = G.fresh || F.cutAt > G.lastT ? 1 : 1 - Math.exp(-(now - G.lastT) / CONT_EMA_TAU);
    G.fresh = false;
    G.lastT = now;
    // крошечный кадр яркости для оценки движения и поиска склеек (и для панели): не чаще раза в MOT_DT секунд видео
    const mt = F.mt || v.currentTime;
    const wantMot = !v.paused && !G.motBusy
      && (mt - mo.issueMt >= MOT_DT || mt < mo.issueMt);
    if (wantMot) mo.issueMt = mt;

    const timed = G.ts && !G.tsBusy && G.frames % 15 === 0;
    G.frames++;
    const enc = G.device.createCommandEncoder();
    const pass = (view, pipeline, bg, load, tw, blendK) => {
      const desc = { colorAttachments: [{ view, loadOp: load ? 'load' : 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] };
      if (tw) desc.timestampWrites = tw;
      const p = enc.beginRenderPass(desc);
      p.setPipeline(pipeline);
      p.setBindGroup(0, bg);
      if (blendK != null) p.setBlendConstant([blendK, blendK, blendK, blendK]);
      p.draw(3);
      p.end();
    };
    const srcBg = G.device.createBindGroup({
      layout: G.pSrc.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: ext }, { binding: 1, resource: G.smp }, { binding: 2, resource: { buffer: G.srcU } }],
    });
    pass(G.lv[0], G.pSrc, srcBg, false, timed ? { querySet: G.qs, beginningOfPassWriteIndex: 0 } : null);
    for (let i = 1; i < G.levels; i++) {
      if (i === 2) pass(G.lv[i], G.pEma, G.down[i], true, null, ema);
      else pass(G.lv[i], G.pDown, G.down[i], false, null);
    }
    if (wantMot) {
      pass(G.motView, G.pMot, G.motBg, false, null);
      enc.copyTextureToBuffer({ texture: G.motTex }, { buffer: G.motBuf, bytesPerRow: 256 }, [MOT_W, MOT_H]);
    }
    pass(G.ctx.getCurrentTexture().createView(), G.pFin, G.fin, false, timed ? { querySet: G.qs, endOfPassWriteIndex: 1 } : null);
    if (timed) {
      enc.resolveQuerySet(G.qs, 0, 2, G.qRes, 0);
      enc.copyBufferToBuffer(G.qRes, 0, G.qRead, 0, 16);
    }
    G.device.queue.submit([enc.finish()]);
    if (F.seam.g) paintSeam(true);   // шов берёт свежий кадр продолжения (в этой же задаче холст WebGPU ещё читается)
    if (timed) {
      G.tsBusy = true;
      G.qRead.mapAsync(GPUMapMode.READ).then(() => {
        const a = new BigUint64Array(G.qRead.getMappedRange());
        const ms = Number(a[1] - a[0]) / 1e6;
        G.qRead.unmap();
        if (ms >= 0 && ms < 100) G.gpuMs = G.gpuMs ? G.gpuMs * 0.7 + ms * 0.3 : ms;
        G.tsBusy = false;
      }).catch(() => { /* устройство уничтожено: больше не меряем */ });
    }
    if (wantMot) {
      G.motBusy = true;
      const cur = F;
      G.motBuf.mapAsync(GPUMapMode.READ).then(() => {
        const raw = new Uint8Array(G.motBuf.getMappedRange());
        const img = new Uint8Array(MOT_W * MOT_H);
        for (let y = 0; y < MOT_H; y++) img.set(raw.subarray(y * 256, y * 256 + MOT_W), y * MOT_W);
        G.motBuf.unmap();
        G.motBusy = false;
        if (F === cur) safe(() => motionStep(img, mt));
      }).catch(() => { G.motBusy = false; });
    }
    const dt = performance.now() - t0;
    G.cpuMs = G.cpuMs ? G.cpuMs * 0.9 + dt * 0.1 : dt;
    G.fpsN++;
    if (now - G.fpsT >= 1000) { G.fps = Math.round(G.fpsN * 1000 / (now - G.fpsT)); G.fpsN = 0; G.fpsT = now; }
    cv.style.visibility = 'visible';
  }
