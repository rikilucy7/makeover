//! «Эксперименты»: ресурсы и проходы
  // ---- «Эксперименты»: ресурсы и проходы ------------------------------------------------------------------------------------------
  // процедурная грязь линзы (один раз): пятна, мазки, пыль, капли; r8unorm 256×128, без внешних файлов
  function makeDirt(W, H) {
    let seed = 20261218;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const a = new Float32Array(W * H);
    const blob = (cx, cy, r, v) => {
      const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x - cx, y - cy) / r;
        if (d < 1) { const f = 1 - d * d; a[y * W + x] += v * f * f; }
      }
    };
    for (let i = 0; i < 70; i++) blob(rnd() * W, rnd() * H, 3 + rnd() * 13, 0.25 + rnd() * 0.6);                  // пятна
    for (let i = 0; i < 16; i++) {                                                                               // мазки
      const x = rnd() * W, y = rnd() * H, ang = rnd() * 6.283, len = 20 + rnd() * 50;
      for (let s = 0; s < len; s++) blob(x + Math.cos(ang) * s, y + Math.sin(ang) * s * 0.6, 2 + rnd() * 1.5, 0.09);
    }
    for (let i = 0; i < 420; i++) blob(rnd() * W, rnd() * H, 0.8 + rnd() * 1.4, 0.5 + rnd() * 0.5);               // пыль
    for (let i = 0; i < 14; i++) {                                                                               // капли: яркое кольцо
      const cx = rnd() * W, cy = rnd() * H, r = 4 + rnd() * 8;
      for (let y = Math.max(0, Math.floor(cy - r - 2)); y <= Math.min(H - 1, Math.ceil(cy + r + 2)); y++) for (let x = Math.max(0, Math.floor(cx - r - 2)); x <= Math.min(W - 1, Math.ceil(cx + r + 2)); x++) {
        const d = Math.abs(Math.hypot(x - cx, y - cy) / r - 1);
        if (d < 0.22) a[y * W + x] += 0.55 * (1 - d / 0.22);
      }
    }
    const u = new Uint8Array(W * H);
    for (let i = 0; i < u.length; i++) u[i] = Math.round(Math.min(1, a[i]) * 255);
    return u;
  }

  // текстуры, группы привязок и буферы «Экспериментов» (создаются при первом включении; при смене размера кадра пересоздаются)
  function xpEnsure(s) {
    const { device, sampler } = gpu;
    const key = s.qw + 'x' + s.qh;
    if (s.xp && s.xp.key === key && s.xp.h0 === s.hH0) return s.xp;
    s.xp?.destroy();
    const pp = gpu.xpPipes();
    const x = { key, h0: s.hH0, tex: [], buf: [], active: false, agI: 0, smI: 0 };
    const c2 = (n, k) => Math.max(1, Math.ceil(n / k));
    const T = (w, h, f) => { const t = mkTex(Math.max(1, w), Math.max(1, h), f || 'rgba16float'); x.tex.push(t); return t; };
    const qw = s.qw, qh = s.qh;
    x.xF = T(qw, qh); x.xS = T(qw, qh); x.xE = T(qw, qh);
    x.bl = [2, 4, 8, 16].map((k) => T(c2(qw, k), c2(qh, k)));
    x.u3 = T(c2(qw, 8), c2(qh, 8)); x.u2 = T(c2(qw, 4), c2(qh, 4)); x.u1 = T(c2(qw, 2), c2(qh, 2));
    x.e1 = T(c2(qw, 2), c2(qh, 2)); x.e2 = T(c2(qw, 4), c2(qh, 4));
    x.xK = T(qw, qh); x.xV = T(qw, qh);
    x.sk = mkTex(qw, qh, 'rgba16float', GPUTextureUsage.STORAGE_BINDING); x.tex.push(x.sk);   // слой полос (линейный свет)
    x.skOk = qw <= 1024;
    x.ag = [T(qw, qh), T(qw, qh)];
    x.sm = [T(18, 1), T(18, 1)];
    x.xr = T(c2(qw, 2), c2(qh, 2));
    x.xC = T(qw, qh);
    x.xCView = x.xC.createView();
    const B = (size, usage) => { const b = device.createBuffer({ size, usage }); x.buf.push(b); return b; };
    x.ubU = B(48, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    x.ubL = B(32, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);   // веса уровней полос f_0..f_6
    x.cells = B(256, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    x.dirt = device.createTexture({ size: [256, 128], format: 'r8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    x.tex.push(x.dirt);
    device.queue.writeTexture({ texture: x.dirt }, makeDirt(256, 128), { bytesPerRow: 256 }, [256, 128]);
    const V = (t) => t.createView();
    const bg = (pipe, entries) => device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: entries.map((resource, binding) => ({ binding, resource })) });
    x.bgSrc = [0, 1].map((i) => bg(pp.src, [V(s.hE[i]), V(s.hHC), V(s.hH1), V(s.hH0), V(s.hW)]));
    x.bgDown = [[x.xF, x.bl[0]], [x.bl[0], x.bl[1]], [x.bl[1], x.bl[2]], [x.bl[2], x.bl[3]]].map(([a]) => bg(pp.down, [sampler, V(a)]));
    x.bgUp = [[x.bl[3], x.bl[2]], [x.u3, x.bl[1]], [x.u2, x.bl[0]]].map(([a, b]) => bg(pp.up, [sampler, V(a), V(b)]));
    x.bgRDown = [x.xE, x.e1].map((a) => bg(pp.down, [sampler, V(a)]));
    x.bgKs = [0, 1].map((i) => bg(pp.ks, [V(s.hE[i]), V(s.hHC), V(s.hH1), V(s.hH0)]));
    x.bgKv = bg(pp.kv, [V(x.xK)]);
    x.bgSk = bg(pp.sk, [V(x.xV), V(x.sk), { buffer: x.ubL }]);
    x.bgAg = [0, 1].map((i) => bg(pp.ag, [V(x.xS), V(x.ag[i]), { buffer: x.ubU }]));
    x.bgPt = bg(pp.pt, [V(x.xE), { buffer: x.cells }]);
    x.bgSm = [0, 1].map((i) => bg(pp.sm, [{ buffer: x.cells }, V(x.sm[i]), { buffer: x.ubU }]));
    x.bgRay = [0, 1].map((i) => bg(pp.ray, [sampler, V(x.e2), V(s.hH0), V(x.sm[i]), { buffer: x.ubU }]));
    x.bgComp = [0, 1].map((i) => bg(pp.comp, [sampler, V(x.u1), V(x.u2), V(x.dirt), V(x.sk), V(x.ag[i]), V(x.xS), V(x.xr), { buffer: x.ubU }, V(s.hW)]));
    x.destroy = () => { for (const t of x.tex) t.destroy(); for (const b of x.buf) b.destroy(); };
    s.xp = x;
    return x;
  }

  // веса уровней горизонтальной пирамиды полос f_k (k = 0..6; f_0 = 0: само ядро в слой не добавляем): степенной хвост f_k = 2^(k(1−q)), q = 1,25 (чуть круче 1/d),
  // «Длина» двигает мягкий срез по уровням (от ~3 до ~7 уровней; уровень 6 ≈ ±64 блока кадра 1/4); срез плавный, без обрыва ядра
  function xsWeights(L) {
    const kL = 2.6 + 4.2 * L / 100;
    const f = [0];
    for (let k = 1; k <= 6; k++) f.push(Math.pow(2, k * (1 - 1.0)) * (1 - smooth(kL - 1.4, kL + 0.9, k)));
    return f;
  }

  // проходы источников и обработки на каждый новый кадр карты (после FS_HCM); f = какие эффекты включены
  function xpSources(enc, s, x, f, hI) {
    const pp = gpu.xpPipes();
    pass(enc, pp.src, x.bgSrc[hI], [x.xF, x.xS, x.xE]);
    if (f.bloom) {
      const dn = [x.bl[0], x.bl[1], x.bl[2], x.bl[3]];
      for (let i = 0; i < 4; i++) pass(enc, pp.down, x.bgDown[i], dn[i]);
      pass(enc, pp.up, x.bgUp[0], x.u3);
      pass(enc, pp.up, x.bgUp[1], x.u2);
      pass(enc, pp.up, x.bgUp[2], x.u1);
    }
    if (f.streak) {
      pass(enc, pp.ks, x.bgKs[hI], x.xK);
      pass(enc, pp.kv, x.bgKv, x.xV);
      if (x.skOk) {
        const cp = enc.beginComputePass();
        cp.setPipeline(pp.sk);
        cp.setBindGroup(0, x.bgSk);
        cp.dispatchWorkgroups(1, s.qh);
        cp.end();
      }
    }
    if (f.after) { pass(enc, pp.ag, x.bgAg[x.agI], x.ag[1 - x.agI]); x.agI = 1 - x.agI; }
    if (f.rays) {
      pass(enc, pp.down, x.bgRDown[0], x.e1);
      pass(enc, pp.down, x.bgRDown[1], x.e2);
      enc.clearBuffer(x.cells);
      const cp = enc.beginComputePass();
      cp.setPipeline(pp.pt);
      cp.setBindGroup(0, x.bgPt);
      cp.dispatchWorkgroups(Math.ceil(s.qw / 16), Math.ceil(s.qh / 16));
      cp.end();
      pass(enc, pp.sm, x.bgSm[x.smI], x.sm[1 - x.smI]);
      x.smI = 1 - x.smI;
      pass(enc, pp.ray, x.bgRay[x.smI], x.xr);
    }
  }
