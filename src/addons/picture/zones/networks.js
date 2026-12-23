//! сборка сетей Anime4K и правка главного шейдера под веса зон
  // ---- свёртка Anime4K (NHWC по атласу тайлов, 2 пикселя на поток, всё развёрнуто на этапе сборки шейдера) --------------------------------------
  function znNetDesc(key) {
    const d = NN_W[key];
    const co = d.co, n = d.n, nF = d.f1 - d.f0;
    const layers = [];
    let off = 0;
    for (let l = 0; l < n; l++) {
      const first = l === 0, cin = first ? 1 : co, nw = first ? 1 : 2;
      const wn = co * 9 * cin * nw * 4;
      layers.push({ kind: first ? 0 : 1, K: 3, cin, nw, wb: off, bb: off + wn, inS: first ? 0 : (l - 1) * co, outS: l * co });
      off += wn + co;
    }
    const cinF = nF * co, wnF = cinF * 2 * 4;
    layers.push({ kind: 2, K: 1, cin: cinF, nw: 2, wb: off, bb: off + wnF, inS: d.f0 * co, outS: n * co });
    off += wnF + 1;
    const halo = n + 1;
    return { key, co, n, layers, cat: n * co + 1, total: off, halo, S: ZN_TILE + 2 * halo };
  }

  function znConvSrc(net, L, f16) {
    const T = f16 ? 'f16' : 'f32', V = `vec4<${T}>`, CO = L.kind === 2 ? 1 : net.co, K = L.K, R = K >> 1, KK = K * K, NW = L.nw, CIN = L.cin, S = net.S, PT = net.PT, PX = net.PX;
    const o = [];
    if (f16) o.push('enable f16;');
    if (L.kind === 0) o.push(`@group(0) @binding(0) var<storage, read> xin: array<${V}>;`);
    o.push(`@group(0) @binding(1) var<storage, read> wts: array<${V}>;`);
    o.push(`@group(0) @binding(2) var<storage, read_write> act: array<${V}>;`);
    o.push('@group(0) @binding(3) var<storage, read> lst: array<u32>;');
    o.push('@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) g: vec3u) {');
    o.push(`  let rows = lst[0] * ${S}u;`);
    o.push(`  let x0 = g.x * ${PX}u;`);
    o.push(`  if (g.y >= rows || x0 >= ${S}u) { return; }`);
    o.push('  let y = i32(g.y);');
    for (let p = 0; p < PX; p++) for (let q = 0; q < CO; q++) o.push(`  var a${p}_${q} = wts[${L.bb + q}u];`);
    // обход по окну свёртки циклом (не развёрнут: полностью развёрнутый код на Apple GPU в 6-8 раз медленнее), каналы внутри развёрнуты
    const QS = KK * CIN * NW * 4, TS = CIN * NW * 4;
    o.push(`  for (var ky = 0; ky < ${K}; ky++) {`);
    o.push(`    let iy = u32(clamp(y + ky - ${R}, 0, i32(rows) - 1));`);
    o.push(`    for (var kx = 0; kx < ${K}; kx++) {`);
    o.push(`      let tb = ${L.wb}u + u32(ky * ${K} + kx) * ${TS}u;`);
    for (let p = 0; p < PX; p++) {
      o.push(`      let ix${p} = u32(clamp(i32(x0) + ${p} + kx - ${R}, 0, ${S - 1}));`);
      o.push(L.kind === 0 ? `      let b${p} = iy * ${S}u + ix${p};` : `      let b${p} = ${L.inS}u * ${PT}u + iy * ${S}u + ix${p};`);
    }
    for (let ci = 0; ci < CIN; ci++) {
      for (let p = 0; p < PX; p++) {
        o.push(`      let v${p}_${ci} = ${L.kind === 0 ? 'xin[b' + p + ']' : 'act[b' + p + ' + ' + ci * PT + 'u]'};`);
        if (NW === 2) { o.push(`      let vp${p}_${ci} = max(v${p}_${ci}, ${V}(0));`); o.push(`      let vn${p}_${ci} = max(-v${p}_${ci}, ${V}(0));`); }
      }
      for (let q = 0; q < CO; q++) {
        for (let h = 0; h < NW; h++) {
          const base = q * QS + (ci * NW + h) * 4;
          o.push('      {');
          for (let j = 0; j < 4; j++) o.push(`        let w${j} = wts[tb + ${base + j}u];`);
          for (let p = 0; p < PX; p++) {
            const x = NW === 2 ? (h === 0 ? `vp${p}_${ci}` : `vn${p}_${ci}`) : `v${p}_${ci}`;
            o.push(`        a${p}_${q} += ${V}(dot(w0, ${x}), dot(w1, ${x}), dot(w2, ${x}), dot(w3, ${x}));`);
          }
          o.push('      }');
        }
      }
    }
    o.push('    }');
    o.push('  }');
    for (let p = 0; p < PX; p++) {
      o.push(`  if (x0 + ${p}u < ${S}u) {`);
      o.push(`    let ob = ${L.outS}u * ${PT}u + g.y * ${S}u + x0 + ${p}u;`);
      for (let q = 0; q < CO; q++) o.push(`    act[ob + ${q * PT}u] = a${p}_${q};`);
      o.push('  }');
    }
    o.push('}');
    return o.join('\n');
  }

  // конвейеры сети на устройство (кэш): стат, отбор, сборка, слои, добавка
  const ZN_PX = {};   // пикселей на поток по сетям (по умолчанию 2; 4 на M4 не выиграло)
  function znNetPipes(key, cap) {
    const g = gpu, { device } = g;
    const ck = key + (g.f16 ? 'h' : 'f') + cap;
    g.znNet ||= {};
    if (g.znNet[ck]) return g.znNet[ck];
    const net = znNetDesc(key);
    net.PX = ZN_PX[key] || 2;
    net.PT = cap * net.S * net.S;   // слои лежат плоско (слой за слоем), а не вперемешку по пикселям: иначе чтение шагом 64 байта, ×6-8 по времени
    const mkc = (code) => device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint: 'main' } });
    const P = {
      net,
      gather: device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code: znGatherSrc(g.f16) }), entryPoint: 'main' } }),
      conv: net.layers.map((L) => mkc(znConvSrc(net, L, g.f16))),
    };
    const sm = device.createShaderModule({ code: znScatterSrc(g.f16, net, net.S, net.PT) });
    const add = { srcFactor: 'one', dstFactor: 'one', operation: 'add' };
    P.scatter = device.createRenderPipeline({
      layout: 'auto', vertex: { module: sm, entryPoint: 'vs' },
      fragment: { module: sm, entryPoint: 'fs', targets: [{ format: 'rgba16float', blend: { color: add, alpha: add } }] },
      primitive: { topology: 'triangle-strip' },
    });
    // вес сети: f16 как есть, иначе f32
    const bin = atob(NN_W[key].b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const half = new Uint16Array(u8.buffer);
    const data = g.f16 ? half : Float32Array.from(half, h2f);
    P.wts = device.createBuffer({ size: Math.ceil(data.byteLength / 16) * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(P.wts, 0, data);
    g.znNet[ck] = P;
    return P;
  }

  // общие конвейеры зон (один раз): зоны, вес огня, статистика, отбор, отладка, варианты главного шейдера, RCAS и Adaptive с зонами
  function znGlobalPipes() {
    const g = gpu;
    if (g.znG) return g.znG;
    const { device, mk, mod } = g;
    g.znG = {
      zone: mk(FS_ZONE, 'rgba16float'), mush: mk(FS_ZMUSH, 'rgba16float'), zw: mk(FS_ZW, 'rgba16float'), dbg: mk(FS_ZDBG, 'rgba16float'),
      stat: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_ZSTAT), entryPoint: 'stat' } }),
      sel: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_ZSEL), entryPoint: 'sel' } }),
      rcas: mk(znPatchRcas(FS_RCAS), 'rgba16float'),
      adapt: mk(znPatchAdapt(FS_ADAPT), 'rgba16float'),
    };
    const px = (v) => { const t = device.createTexture({ size: [1, 1], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }); device.queue.writeTexture({ texture: t }, new Uint16Array(v), { bytesPerRow: 8 }, [1, 1]); return t.createView(); };
    g.znG.dummyZ = px([0x3c00, 0, 0, 0]);       // (1, 0, 0, 0): вес резкости 1 = без зон
    g.znG.dummyD = px([0, 0, 0, 0]);            // нет добавки сети
    return g.znG;
  }

  const rep1 = (src, a, b) => { if (!src.includes(a)) throw new Error('vx: нет якоря для зон: ' + a.slice(0, 50)); return src.replace(a, b); };
  function znPatchMain(src, mush) {
    src = rep1(src, '@group(0) @binding(5) var big: texture_2d<f32>;', '@group(0) @binding(5) var big: texture_2d<f32>;\n@group(0) @binding(6) var zt: texture_2d<f32>;\n@group(0) @binding(7) var dt: texture_2d<f32>;'
      + (mush ? '\n@group(0) @binding(8) var zm: texture_2d<f32>;\n@group(0) @binding(9) var<uniform> zmu: vec4f;   // сила, deblock возможен (сетка совпадает с пикселями), ширина и высота видео' : ''));
    // «Задний план»: deblock только там, где есть блочность и скачок мал (настоящие края не трогаем), и подъём средних частот (разность от кольца r=2 px) с ограничителем по локальным min/max
    const back = !mush ? '' : `
  {
    let zmv = textureSampleLevel(zm, samp, vin.uv, 0.0);
    let mw = zmv.r * zmu.x;
    if (mw > 0.06) {
      let yc0 = luma(c);
      if (zmu.y > 0.5) {
        let ip = vec2u(floor(vin.uv * zmu.zw));
        let mx = ip.x & 7u;
        let my = ip.y & 7u;
        let dw = mw * clamp(zmv.g + 0.25, 0.0, 1.0);
        var acc = vec3f(0.0);
        if (mx < 2u || mx > 5u) {
          let l = px(vin.uv - vec2f(p.texel.x, 0.0));
          let r = px(vin.uv + vec2f(p.texel.x, 0.0));
          let j = max(abs(luma(l) - yc0), abs(luma(r) - yc0));
          acc += (0.25 * l + 0.5 * c + 0.25 * r - c) * (1.0 - smoothstep(0.035, 0.07, j));
        }
        if (my < 2u || my > 5u) {
          let u = px(vin.uv - vec2f(0.0, p.texel.y));
          let d = px(vin.uv + vec2f(0.0, p.texel.y));
          let j = max(abs(luma(u) - yc0), abs(luma(d) - yc0));
          acc += (0.25 * u + 0.5 * c + 0.25 * d - c) * (1.0 - smoothstep(0.035, 0.07, j));
        }
        c = clamp(c + acc * dw * 1.6, vec3f(0.0), vec3f(1.0));
      }
      let t2 = 2.0 * p.texel;
      let s0 = luma(px(vin.uv + vec2f(t2.x, 0.0)));
      let s1 = luma(px(vin.uv - vec2f(t2.x, 0.0)));
      let s2 = luma(px(vin.uv + vec2f(0.0, t2.y)));
      let s3 = luma(px(vin.uv - vec2f(0.0, t2.y)));
      let yc = luma(c);
      let ring = 0.25 * (s0 + s1 + s2 + s3);
      let lo = min(min(s0, s1), min(s2, s3));
      let hi = max(max(s0, s1), max(s2, s3));
      var yb = yc + 0.6 * mw * (yc - ring);
      yb = clamp(yb, min(lo, yc) - 0.02, max(hi, yc) + 0.02);
      c = clamp(c + vec3f(yb - yc), vec3f(0.0), vec3f(1.0));
    }
  }
`;
    src = rep1(src, '  c = clamp(c, vec3f(0.0), vec3f(1.0));\n\n  // всё по нулям',
      '  c = clamp(c, vec3f(0.0), vec3f(1.0));\n  let zk = textureSampleLevel(zt, samp, vin.uv, 0.0).r;\n  c = clamp(c + textureSampleLevel(dt, samp, vin.uv, 0.0).rgb, vec3f(0.0), vec3f(1.0));' + back + '\n  // всё по нулям');
    src = rep1(src, 'let gain = p.detail * core * (1.0 - 0.8 * skin) * range;', 'let gain = p.detail * core * (1.0 - 0.8 * skin) * range * zk;');
    src = rep1(src, 'yn += p.fine * d1 * smoothstep(0.004, 0.02, abs(d1)) * (1.0 - 0.9 * skin) * range;', 'yn += p.fine * d1 * smoothstep(0.004, 0.02, abs(d1)) * (1.0 - 0.9 * skin) * range * zk;');
    return src;
  }
  function znPatchRcas(src) {
    src = rep1(src, '@group(0) @binding(1) var<uniform> p: P;', '@group(0) @binding(1) var<uniform> p: P;\n@group(0) @binding(2) var zt: texture_2d<f32>;\n@group(0) @binding(3) var dt: texture_2d<f32>;\n@group(0) @binding(4) var zsamp: sampler;');
    return rep1(src, '  lobe *= 1.0 - 0.5 * clamp(abs(nz0) / rng, 0.0, 1.0);',
      '  lobe *= 1.0 - 0.5 * clamp(abs(nz0) / rng, 0.0, 1.0);\n  let zuv = (vec2f(q) + 0.5) / vec2f(textureDimensions(tex));\n  lobe *= textureSampleLevel(zt, zsamp, zuv, 0.0).r * (1.0 - clamp(textureSampleLevel(dt, zsamp, zuv, 0.0).a, 0.0, 1.0));');
  }
  function znPatchAdapt(src) {
    src = rep1(src, '@group(0) @binding(2) var<uniform> p: P;', '@group(0) @binding(2) var<uniform> p: P;\n@group(0) @binding(3) var zt: texture_2d<f32>;\n@group(0) @binding(4) var dt: texture_2d<f32>;\n@group(0) @binding(5) var zsamp: sampler;');
    return rep1(src, '  sharpdiff *= 1.0 - 0.6 * skin;',
      '  sharpdiff *= 1.0 - 0.6 * skin;\n  { let zuv = (vec2f(q) + 0.5) / vec2f(textureDimensions(tex)); sharpdiff *= textureSampleLevel(zt, zsamp, zuv, 0.0).r * (1.0 - clamp(textureSampleLevel(dt, zsamp, zuv, 0.0).a, 0.0, 1.0)); }');
  }
