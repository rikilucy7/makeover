//! рамка кадра без вшитых чёрных полос: замер на видеокарте. Нужна «Авто» (look/) и вуали стилей «Экстра»
  const BARS_W = 160, BARS_H = 90, BARS_N = 2 + BARS_H + BARS_W;      // сетка точек и длина буфера CS_BARS
  const BARS_THR = 0.035;                                             // порог «не полоса» для обычных чёрных полос
  const CS_BARS = `
/*@include shaders/picture/cs-bars.wgsl*/
`;
  const barsAll = () => [0, 0, BARS_W, BARS_H];
  // у фильмов с поднятым чёрным полосы не нулевые: порог чуть выше самой тёмной точки кадра, но не выше 0,09
  const barsThr = (dark) => Math.max(BARS_THR, Math.min(0.075, dark) + 0.015);

  // буфер CS_BARS -> рамка: полосы симметричные (меньшая из двух) и не больше 30 %
  function barsRect(u) {
    const side = (from, len, across) => {
      let a = 0, b = 0;
      while (a < len && u[from + a] <= 0.02 * across) a++;
      while (b < len && u[from + len - 1 - b] <= 0.02 * across) b++;
      const t = Math.min(a, b);
      return t < len * 0.3 ? t : 0;
    };
    const y = side(2, BARS_H, BARS_W), x = side(2 + BARS_H, BARS_W, BARS_H);
    return [x, y, BARS_W - x, BARS_H - y];
  }

  function barsMake(s) {
    const buf = (size, usage) => gpu.device.createBuffer({ size, usage });
    return (s.bars = {
      n: 0, fresh: true, epoch: 0, thr: null, found: false, rect: barsAll(),
      ub: buf(16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST),
      out: buf(BARS_N * 4, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST),
      rb: [0, 1].map(() => ({ busy: false, buf: buf(BARS_N * 4, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST) })),
    });
  }
  function barsFree(s) {
    const p = s.bars;
    if (!p) return;
    p.ub.destroy(); p.out.destroy();
    for (const r of p.rb) r.buf.destroy();
    s.bars = null;
  }
  // перемотка: замер заново. Другое видео (all): заново и порог, и рамка
  function barsReset(s, all) {
    const p = s.bars;
    if (!p) return;
    p.epoch++; p.fresh = true;
    if (all) Object.assign(p, { thr: null, found: false, rect: barsAll() });
  }

  // раз в STATS_EVERY кадров фильма (и сразу после включения и перемотки). Свой командный буфер: идёт и тогда, когда играет само видео
  function barsSample(newFrame) {
    const cur = st, v = cur.video, { device } = gpu;
    const p = cur.bars || barsMake(cur);
    if (newFrame) p.n++;
    if (!p.fresh && !(newFrame && p.n % STATS_EVERY === 0)) return;
    const rb = p.rb.find((r) => !r.busy);
    if (!rb) return;
    const pipe = gpu.barsPipe || (gpu.barsPipe = device.createComputePipeline({ layout: 'auto', compute: { module: gpu.mod(CS_BARS), entryPoint: 'cs' } }));
    device.queue.writeBuffer(p.ub, 0, new Float32Array([p.thr ?? BARS_THR, 0, 0, 0]));
    const bg = device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: [gpu.sampler, device.importExternalTexture({ source: v }), { buffer: p.ub }, { buffer: p.out }].map((resource, binding) => ({ binding, resource })),
    });
    const enc = device.createCommandEncoder();
    enc.clearBuffer(p.out);
    const cp = enc.beginComputePass();
    cp.setPipeline(pipe);
    cp.setBindGroup(0, bg);
    cp.dispatchWorkgroups(BARS_W / 8, Math.ceil(BARS_H / 8));
    cp.end();
    enc.copyBufferToBuffer(p.out, 0, rb.buf, 0, BARS_N * 4);
    device.queue.submit([enc.finish()]);
    const epoch = p.epoch;
    rb.busy = true;
    rb.buf.mapAsync(GPUMapMode.READ).then(() => {
      const u = new Uint32Array(rb.buf.getMappedRange().slice(0));
      rb.buf.unmap();
      rb.busy = false;
      if (cur.dead || cur.bars !== p || p.epoch !== epoch) return;
      barsRead(cur, p, u);
    }).catch(() => { rb.busy = false; });
  }

  function barsRead(cur, p, u) {
    const paused = () => cur === st && cur.video.paused;
    if (u[0] <= 0.2 * 4096) { p.fresh = false; return; }      // совсем тёмный кадр порог и рамку не меняет
    const first = p.thr === null;
    p.thr = barsThr(1 - u[1] / 4096);
    // первый замер шёл с обычным порогом, а чёрное у фильма поднято: рамку берём со следующего
    if (first && p.thr > BARS_THR) { if (paused()) kick(); return; }
    p.fresh = false;
    const rect = barsRect(u), changed = !p.found || String(rect) !== String(p.rect);
    p.rect = rect; p.found = true;
    if (changed && paused()) kick();
  }
