//! «Авто»: одна проявка вместо цепочки света и цвета: ресурсы, проходы и место в главном проходе
  const SHARED = `
/*@include shared.wgsl*/`;
  const ANA = `
/*@include ana.wgsl*/`;
  const FILTER = `
/*@include filter.wgsl*/`;
  const RELIEF = `
/*@include relief.wgsl*/`;
  const PLAN = `
/*@include plan.wgsl*/`;
  const PALETTE = `
/*@include palette.wgsl*/`;
  const APPLY = `
/*@include apply.wgsl*/`;

  const AMP = [0.63, 1.4, 1.36, 1.78, 1.69, 0.78];  // сила полос рельефа, мелкая первой: эталонные 0.5 1.1 1.3 1.35 1.55 1.7, пересчитанные под пирамиду; первые три после силы 1 не растут
  const N = 96;                                 // клеток поля палитры по стороне
  const OLD = ['detail', 'shadowK', 'blackPt', 'sharp', 'debandThr', 'chromaK', 'vibr', 'fine', 'coarse', 'bgamma', 'bcontrast', 'bsat'];

  const on = () => !!S.pilot;
  // старые шаги света и цвета не работают вовсе; P.look = сила (0: кадр как есть)
  function params(P) {
    for (const k of OLD) P[k] = 0;
    P.xt = null;
    P.look = S.pilotK / 100;
    return P;
  }
  // главный проход: проявка вместо прежней цепочки, до «всё по нулям» (дымка и шторка работают как раньше)
  function patch(src) {
    src = rep1(src, '@fragment fn fs(vin: VO)', SHARED + APPLY + '\n@fragment fn fs(vin: VO)');
    return rep1(src, '  // всё по нулям', '  c = lookApply(c, vin.uv);\n\n  // всё по нулям');
  }

  // late: вход не <video>, а готовая текстура (сети «Аниме», чистка зерна)
  function pipes(late) {
    const cache = gpu.look || (gpu.look = new Map());
    let p = cache.get(late);
    if (p) return p;
    const { device } = gpu;
    const mod = (code) => gpu.mod(SHARED + code);
    const rp = (module, entryPoint, ...formats) => device.createRenderPipeline({
      layout: 'auto',
      vertex: { module, entryPoint: 'vs' },
      fragment: { module, entryPoint, targets: formats.map((format) => ({ format })) },
      primitive: { topology: 'triangle-list' },
    });
    const cp = (module, entryPoint) => device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint } });
    const HALF = 'rgba16float', FULL = 'rgba32float';
    const ana = mod(late ? texPatchMain(ANA) : ANA), f = mod(FILTER), r = mod(RELIEF), pl = mod(PLAN), pa = mod(PALETTE);
    p = {
      ana: rp(ana, 'ana', HALF, HALF), mixed: rp(ana, 'mixed', HALF),
      moments: rp(f, 'moments', FULL), down: rp(f, 'down', FULL), pairs: rp(f, 'pairs', FULL), blurFull: rp(f, 'blur', FULL),
      blur: rp(f, 'blur', HALF), coef: rp(f, 'coef', HALF), soft: rp(f, 'soft', HALF), fit: rp(f, 'fit', HALF), join: rp(f, 'join', HALF), pack: rp(f, 'pack', HALF),
      lift: rp(r, 'lift', HALF, HALF, HALF), shrink: rp(r, 'shrink', HALF, HALF, HALF), collapse: rp(r, 'collapse', 'r16float'),
      gather: cp(pl, 'gather'), head: cp(pl, 'head'), finish: cp(pl, 'finish'),
      pal: Object.fromEntries(['gather', 'rows', 'norm', 'wideX', 'wideY', 'shift', 'softX', 'softY', 'mean', 'store'].map((e) => [e, cp(pa, e)])),
    };
    cache.set(late, p);
    return p;
  }

  function free(s) {
    if (!s.look) return;
    for (const x of s.look.res) x.destroy();
    s.look = null;
  }
  const reset = (s) => { if (s.look) s.look.frame = -9; };

  // всё под один размер кадра. Сетка анализа: 1080p и 4K дают 480×270 (широкий кадр — меньше строк), мелкое видео так же по кадру
  function ensure(s, late) {
    const key = s.vw + 'x' + s.vh + (late ? 'l' : '');
    if (s.look && s.look.key === key) return s.look;
    free(s);
    const { device, sampler } = gpu, P = pipes(late), res = [];
    const keep = (x) => { res.push(x); return x; };
    const scale = Math.max(s.vw / 1920, s.vh / 1080);
    const W = Math.max(16, Math.round(s.vw / scale / 4)), H = Math.max(16, Math.round(s.vh / scale / 4));
    const half = (n) => Math.ceil(n / 2);
    const tex = (w, h, format = 'rgba16float', usage = GPUTextureUsage.RENDER_ATTACHMENT) => keep(device.createTexture({ size: [w, h], format, usage: usage | GPUTextureUsage.TEXTURE_BINDING }));
    const buf = (size, usage) => keep(device.createBuffer({ size, usage }));
    const uni = (data) => {
      const b = buf(data.byteLength, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
      device.queue.writeBuffer(b, 0, data);
      return b;
    };
    // bindings: { номер: ресурс }
    const bind = (pipe, bindings) => device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: Object.entries(bindings).map(([binding, r]) => ({ binding: +binding, resource: r instanceof GPUTexture ? r.createView() : r instanceof GPUBuffer ? { buffer: r } : r })),
    });
    const draws = [];                                  // [конвейер, привязки, цели] по порядку
    const draw = (pipe, bindings, ...targets) => draws.push([pipe, bind(pipe, bindings), targets]);
    // параметры фильтра: направление, eps, ширина по каналам
    const fu = (dx, dy, sigma, eps = 0) => {
      const data = new ArrayBuffer(32);
      new Int32Array(data, 0, 2).set([dx, dy]);
      new Float32Array(data, 8, 1)[0] = eps;
      new Float32Array(data, 16, 4).set(sigma);
      return uni(data);
    };
    const all = (x) => [x, x, x, x];
    // гаусс по двум осям: from -> новая текстура
    const blur = (from, sigma, format = 'rgba16float') => {
      const pipe = format === 'rgba32float' ? P.blurFull : P.blur;
      const a = tex(from.width, from.height, format), b = tex(from.width, from.height, format);
      draw(pipe, { 0: from, 1: fu(1, 0, sigma) }, a);
      draw(pipe, { 0: a, 1: fu(0, 1, sigma) }, b);
      return b;
    };

    const anaX = tex(W, H), anaC = tex(W, H);
    const cell = uni(new Float32Array([1 / W, 1 / H, 0, 0]));
    // основы кадра (guided filter сам по себе): σ 5 и σ 22 точек сетки считаются на уменьшенных вдвое и вчетверо
    const mom = tex(half(W), half(H), 'rgba32float');
    draw(P.moments, { 0: anaX }, mom);
    const quarter = tex(half(mom.width), half(mom.height), 'rgba32float');
    draw(P.down, { 0: mom }, quarter);
    const moments = (from, sigma) => blur(from, all(sigma), 'rgba32float');
    const own = (m, sigma, eps) => {
      const ab = tex(m.width, m.height);
      draw(P.coef, { 0: m, 1: fu(0, 0, all(0), eps) }, ab);
      return blur(ab, all(sigma));
    };
    const base = tex(mom.width, mom.height), mom5 = moments(mom, 2.5);
    draw(P.join, { 0: own(mom5, 2.5, 0.12), 2: own(moments(quarter, 5.5), 5.5, 0.5), 3: sampler }, base);
    // кожа и расфокус (кожа размывается ещё, расфокус уже гладкий)
    const raw = tex(mom.width, mom.height);
    draw(P.soft, { 0: mom5, 2: anaC, 3: sampler }, raw);
    const soft = blur(raw, [1.5, 0.01, 0.01, 0.01]);
    const near = blur(mom, all(6));                    // яркость вокруг для «источник света»

    // рельеф
    const lv = [];
    for (let k = 0, w = W, h = H; k <= AMP.length; k++, w = half(w), h = half(h)) lv.push([tex(w, h), tex(w, h), tex(w, h)]);
    draw(P.lift, { 1: anaX }, ...lv[0]);
    for (let k = 1; k < lv.length; k++) draw(P.shrink, { 0: sampler, 4: lv[k - 1][0], 5: lv[k - 1][1], 6: lv[k - 1][2] }, ...lv[k]);
    let prev = tex(1, 1, 'r16float');                  // нули: крупнее последней полосы ничего
    const amps = [];
    for (let k = AMP.length - 1; k >= 0; k--) {
      const d = tex(lv[k][0].width, lv[k][0].height, 'r16float');
      draw(P.collapse, { 0: sampler, 1: lv[k + 1][0], 2: lv[k + 1][1], 3: lv[k + 1][2], 4: lv[k][0], 5: lv[k][1], 6: lv[k][2], 7: prev, 8: (amps[k] = uni(new Float32Array(4))), 9: soft }, d);
      prev = d;
    }
    // рельеф на полный размер по контурам: D ≈ a·p + b
    const pairs = tex(mom.width, mom.height, 'rgba32float');
    draw(P.pairs, { 0: anaX, 2: prev }, pairs);
    const ab = tex(mom.width, mom.height);
    draw(P.fit, { 0: blur(pairs, all(1.5), 'rgba32float'), 1: fu(0, 0, all(0), 0.045) }, ab);
    const guide = blur(ab, all(1.5));
    // мелкая деталь и ядра источников (нужен кадр: привязка собирается на каждом кадре)
    const mix0 = tex(W, H), mixedAt = draws.length;
    const mixB = blur(mix0, [1.5, 1, 1, 1]);
    const map = tex(W, H);
    draw(P.pack, { 0: guide, 2: mixB, 3: sampler }, map);

    const lk = buf(32, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    const plan = buf(81 * 4 + 12, GPUBufferUsage.STORAGE);
    const acc = buf(1665 * 4, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    const bins = buf(N * N * 4, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    const work = buf((5 * N * N + 1) * 8, GPUBufferUsage.STORAGE);
    const field = tex(N, N, 'rgba16float', GPUTextureUsage.STORAGE_BINDING);
    const grid = [Math.ceil(W / 8), Math.ceil(H / 8)], cells = [N / 8, N / 8], one = [1, 1];
    const stat = [
      [P.gather, bind(P.gather, { 0: lk, 1: anaX, 2: mix0, 3: map, 5: acc }), grid],
      [P.head, bind(P.head, { 0: lk, 4: plan, 5: acc }), one],
      [P.finish, bind(P.finish, { 4: plan, 5: acc }), one],
      [P.pal.gather, bind(P.pal.gather, { 0: lk, 1: anaX, 2: anaC, 3: map, 4: base, 5: plan, 6: bins, 9: sampler }), grid],
      [P.pal.rows, bind(P.pal.rows, { 6: bins, 7: work }), [N / 32, 1]],
      [P.pal.norm, bind(P.pal.norm, { 6: bins, 7: work }), cells],
      ...['wideX', 'wideY', 'shift', 'softX', 'softY'].map((e) => [P.pal[e], bind(P.pal[e], { 7: work }), cells]),
      [P.pal.mean, bind(P.pal.mean, { 7: work }), one],
      [P.pal.store, bind(P.pal.store, { 5: plan, 7: work, 8: field }), cells],
    ];
    const out = [lk, plan, base, map, field, soft].map((r, i) => ({ binding: 6 + i, resource: r instanceof GPUBuffer ? { buffer: r } : r.createView() }));
    return (s.look = { key, res, P, bind, cell, anaX, anaC, base, near, amps, mix0, mixedAt, draws, stat, lk, acc, bins, out, frame: -9, strength: -1 });
  }

  // перед главным проходом: разбор этого кадра и числа плана. Возвращает привязки 6..11 главного шейдера
  // src: кадр <video> или, с late, готовая текстура; ts: метка начала цепочки, если её ещё никто не взял
  function encode(enc, s, src, late, newFrame, ts) {
    const { device, sampler } = gpu;
    const L = ensure(s, late), P = L.P;
    // заново: после пропуска кадров, перемотки и смены силы
    const fresh = s.frame - L.frame > 1 || L.strength !== S.pilotK;
    const dt = newFrame ? s.fi : 0;
    L.frame = s.frame;
    if (L.strength !== S.pilotK) {
      const k100 = Math.max(1, S.pilotK / 100);
      L.amps.forEach((b, k) => device.queue.writeBuffer(b, 0, new Float32Array([k < 3 ? AMP[k] / k100 : AMP[k], k < 3 ? 1 : 0, k === 0 ? 1 : 0, 0])));
    }
    L.strength = S.pilotK;
    const box = s.bars ? s.bars.rect : barsAll();      // рамка без чёрных полос (bars.js)
    device.queue.writeBuffer(L.lk, 0, new Float32Array([S.pilotK / 100, dt, fresh ? 1 : 0, 0,
      box[0] / BARS_W, box[1] / BARS_H, box[2] / BARS_W, box[3] / BARS_H]));
    enc.clearBuffer(L.acc);
    enc.clearBuffer(L.bins);
    pass(enc, P.ana, L.bind(P.ana, { 0: sampler, 1: src, 2: L.cell }), [L.anaX, L.anaC], ts);
    const mixed = L.bind(P.mixed, { 0: sampler, 1: src, 2: L.cell, 3: L.base, 4: L.near });
    L.draws.forEach(([pipe, bg, targets], i) => {
      if (i === L.mixedAt) pass(enc, P.mixed, mixed, L.mix0);
      pass(enc, pipe, bg, targets);
    });
    const cp = enc.beginComputePass();
    for (const [pipe, bg, [x, y]] of L.stat) {
      cp.setPipeline(pipe);
      cp.setBindGroup(0, bg);
      cp.dispatchWorkgroups(x, y);
    }
    cp.end();
    return L.out;
  }

  return { on, params, patch, encode, free, reset };
