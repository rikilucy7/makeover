//! сеть глубины: Depth Anything V2 Small на WGSL (перенесено из «Удара», src/addons/udar/light.js)
const F32 = new Float32Array(1), I32 = new Int32Array(F32.buffer);
function toHalf(v) {
  F32[0] = v; const x = I32[0], s = (x >> 16) & 0x8000; let e = ((x >> 23) & 255) - 112, m = x & 0x7fffff;
  if (e <= 0) { if (e < -10) return s; m |= 0x800000; const sh = 14 - e; return s | ((m + (1 << (sh - 1))) >> sh); }
  if (e >= 31) return s | 0x7bff;
  const h = s | (e << 10) | (m >> 13); return (m & 0x1000) ? h + 1 : h;
}
const fromHalf = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -14 * (m / 1024); };

// safetensors f32 → { имя: { s: форма, d: Uint16Array } }; порциями, чтобы не подвесить страницу
async function convert(u8) {
  const hl = Number(new DataView(u8.buffer, u8.byteOffset).getBigUint64(0, true)), h = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + hl)));
  const o = {}; let t = performance.now();
  for (const k in h) {
    if (k === '__metadata__' || k.includes('mask_token')) continue;
    const [a, b] = h[k].data_offsets, f = new Float32Array(u8.slice(8 + hl + a, 8 + hl + b).buffer), d = new Uint16Array(f.length);
    for (let i = 0; i < f.length; i++) { d[i] = toHalf(f[i]); if ((i & 65535) === 65535 && performance.now() - t > 6) { await new Promise((r) => setTimeout(r, 4)); t = performance.now(); } }
    o[k] = { s: h[k].shape, d };
  }
  return o;
}
// ---------- операции. Тензор = буфер vec4, порядок [место][каналы/4]. Матрицы весов: mat4x4 (столбец = вход), индекс [выход/4][окно][вход/4]
function hdr(f16) { return (f16 ? 'enable f16;\nalias H = f16; alias V = vec4<f16>; alias M = mat4x4<f16>;\n' : 'alias H = f32; alias V = vec4f; alias M = mat4x4f;\n'); }
const OPS = {
  // Y = act(X)·W + b, по желанию R + s·Y. N мест, I и O в четвёрках
  mat: (c) => `
const N = ${c.N}u; const I = ${c.I}u; const O = ${c.O}u;
@group(0) @binding(0) var<storage, read> x: array<V>;
@group(0) @binding(1) var<storage, read> w: array<M>;
@group(0) @binding(2) var<storage, read> b: array<V>;
@group(0) @binding(3) var<storage, read_write> y: array<V>;
${c.res ? '@group(0) @binding(4) var<storage, read> s: array<V>;\n' : ''}
@compute @workgroup_size(8, 4) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let o = g.x; let n = g.y * 4u; if (o >= O || n >= N) { return; }
  var a0 = V(0); var a1 = V(0); var a2 = V(0); var a3 = V(0);
  for (var i = 0u; i < I; i++) {
    let m = w[o * I + i];
    a0 += m * x[${c.xo || 0}u + n * I + i]; a1 += m * x[${c.xo || 0}u + (n + 1u) * I + i]; a2 += m * x[${c.xo || 0}u + (n + 2u) * I + i]; a3 += m * x[${c.xo || 0}u + (n + 3u) * I + i];
  }
  let bb = b[o];
  ${['a0', 'a1', 'a2', 'a3'].map((a, i) => { const at = `(n + ${i}u) * O + o`; const e = c.act === 'gelu' ? `gelu(${a} + bb)` : `${a} + bb`; return `if (n + ${i}u < N) { ${c.res ? `y[${at}] += s[o] * (${e});` : `y[${at}] = ${e};`} }`; }).join('\n  ')}
}
fn gelu(v: V) -> V {   // точный GELU через erf (Абрамовиц и Стиган 7.1.26)
  let q = vec4f(v); let z = abs(q) * 0.70710678; let t = 1.0 / (1.0 + 0.3275911 * z);
  let e = 1.0 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * exp(-z * z);
  return V(q * 0.5 * (1.0 + sign(q) * e));
}`,
  norm: (c) => `
const N = ${c.N}u; const I = ${c.I}u;
@group(0) @binding(0) var<storage, read> x: array<V>;
@group(0) @binding(1) var<storage, read> g: array<V>;
@group(0) @binding(2) var<storage, read> b: array<V>;
@group(0) @binding(3) var<storage, read_write> y: array<V>;
@compute @workgroup_size(16) fn cs(@builtin(global_invocation_id) gi: vec3u) {
  let n = gi.x; if (n >= N) { return; }
  var s = vec4f(0.0); for (var i = 0u; i < I; i++) { s += vec4f(x[n * I + i]); }
  let m = dot(s, vec4f(1.0)) / f32(I * 4u);
  var v = vec4f(0.0); for (var i = 0u; i < I; i++) { let d = vec4f(x[n * I + i]) - m; v += d * d; }
  let k = 1.0 / sqrt(dot(v, vec4f(1.0)) / f32(I * 4u) + 1e-6);
  for (var i = 0u; i < I; i++) { y[n * I + i] = V((vec4f(x[n * I + i]) - m) * k * vec4f(g[i]) + vec4f(b[i])); }
}`,
  // внимание: 6 голов по 64. x: [место][q 96 | k 96 | v 96]. Рабочая группа = одна строка одной головы
  att: (c) => `
const N = ${c.N}u;
@group(0) @binding(0) var<storage, read> x: array<V>;
@group(0) @binding(1) var<storage, read_write> y: array<V>;
var<workgroup> a: array<f32, ${Math.ceil(c.N / 16) * 16}>;
var<workgroup> r: array<vec2f, 16>;
@compute @workgroup_size(16) fn cs(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) t: u32) {
  let n = wg.x; let h = wg.y * 16u;
  var q: array<V, 16>; for (var i = 0u; i < 16u; i++) { q[i] = x[n * 288u + h + i]; }
  var mx = -1e9;
  for (var j = t; j < N; j += 16u) { var s = 0.0; let o = j * 288u + 96u + h; for (var i = 0u; i < 16u; i++) { s += f32(dot(q[i], x[o + i])); } s *= 0.125; a[j] = s; mx = max(mx, s); }
  r[t] = vec2f(mx, 0.0);
  workgroupBarrier();
  mx = r[0].x; for (var i = 1u; i < 16u; i++) { mx = max(mx, r[i].x); }
  workgroupBarrier();
  var z = 0.0; for (var j = t; j < N; j += 16u) { let e = exp(a[j] - mx); a[j] = e; z += e; }
  r[t].y = z;
  workgroupBarrier();
  z = 0.0; for (var i = 0u; i < 16u; i++) { z += r[i].y; }
  var o = vec4f(0.0); for (var j = 0u; j < N; j++) { o += a[j] * vec4f(x[j * 288u + 192u + h + t]); }
  y[n * 96u + h + t] = V(o / z);
}`,
  // свёртка 3×3 (или k=1), шаг S, relu на входе/выходе, по желанию + R
  conv: (c) => `
const W = ${c.W}; const HH = ${c.H}; const I = ${c.I}u; const O = ${c.O}u; const OW = ${c.OW || c.W}; const OH = ${c.OH || c.H};
@group(0) @binding(0) var<storage, read> x: array<V>;
@group(0) @binding(1) var<storage, read> w: array<M>;
${c.bias ? '@group(0) @binding(2) var<storage, read> b: array<V>;' : ''}
@group(0) @binding(3) var<storage, read_write> y: array<V>;
${c.res ? '@group(0) @binding(4) var<storage, read> r: array<V>;' : ''}
${c.res2 ? '@group(0) @binding(5) var<storage, read> r2: array<V>;' : ''}
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let p = vec2i(g.xy); let o = g.z; if (p.x >= OW || p.y >= OH) { return; }
  var a = V(0);
  for (var ky = 0; ky < ${c.k}; ky++) { for (var kx = 0; kx < ${c.k}; kx++) {
    let q = p * ${c.S || 1} + vec2i(kx, ky) - vec2i(${c.k >> 1});
    if (q.x < 0 || q.y < 0 || q.x >= W || q.y >= HH) { continue; }
    let e = u32(q.y * W + q.x) * I${c.xo ? ` + ${c.xo}u` : ''}; let k = (o * ${c.k * c.k}u + u32(ky * ${c.k} + kx)) * I;
    for (var i = 0u; i < I; i++) { a += w[k + i] * ${c.actIn ? 'max(x[e + i], V(0))' : 'x[e + i]'}; }
  } }
  let at = u32(p.y * OW + p.x) * O + o;
  ${c.bias ? 'a += b[o];' : ''}
  ${c.actOut ? 'a = max(a, V(0));' : ''}
  y[at] = a${c.res ? ' + r[at]' : ''}${c.res2 ? ' + r2[at]' : ''};
}`,
  // транспонированная свёртка с ядром, равным шагу S: каждая точка входа даёт блок S×S
  up: (c) => `
const W = ${c.W}u; const I = ${c.I}u; const O = ${c.O}u; const S = ${c.S}u;
@group(0) @binding(0) var<storage, read> x: array<V>;
@group(0) @binding(1) var<storage, read> w: array<M>;
@group(0) @binding(2) var<storage, read> b: array<V>;
@group(0) @binding(3) var<storage, read_write> y: array<V>;
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= W * S || g.y >= ${c.H}u * S) { return; }
  let e = ((g.y / S) * W + g.x / S) * I; let k = (g.z * S * S + (g.y % S) * S + g.x % S) * I;
  var a = b[g.z]; for (var i = 0u; i < I; i++) { a += w[k + i] * x[e + i]; }
  y[(g.y * W * S + g.x) * O + g.z] = a;
}`,
  // билинейное растяжение, align_corners
  lerp: (c) => `
@group(0) @binding(0) var<storage, read> x: array<V>;
@group(0) @binding(1) var<storage, read_write> y: array<V>;
fn X(px: vec2i, c: u32) -> V { return x[u32(px.y * ${c.W} + px.x) * ${c.O}u + c]; }
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= ${c.OW}u || g.y >= ${c.OH}u) { return; }
  let p = vec2f(g.xy) * vec2f(${((c.W - 1) / (c.OW - 1)).toFixed(7)}, ${((c.H - 1) / (c.OH - 1)).toFixed(7)});
  let i = min(vec2i(floor(p)), vec2i(${c.W - 2}, ${c.H - 2})); let f = V(vec4f(p.x - f32(i.x))); let h = V(vec4f(p.y - f32(i.y)));
  y[(g.y * ${c.OW}u + g.x) * ${c.O}u + g.z] = mix(mix(X(i, g.z), X(i + vec2i(1, 0), g.z), f), mix(X(i + vec2i(0, 1), g.z), X(i + vec2i(1, 1), g.z), f), h);
}`,
};

function bicubicPos(w, ph, pw) {      // как torch interpolate(bicubic, align_corners=False), a = -0.75
  const src = w.d, g = 37, A = -0.75, out = new Float32Array(ph * pw * 384);
  const k = (t) => { t = Math.abs(t); return t <= 1 ? (A + 2) * t ** 3 - (A + 3) * t * t + 1 : t < 2 ? A * t ** 3 - 5 * A * t * t + 8 * A * t - 4 * A : 0; };
  const F = new Float32Array(src.length); for (let i = 0; i < src.length; i++) F[i] = fromHalf(src[i]);
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const sy = (y + 0.5) * g / ph - 0.5, sx = (x + 0.5) * g / pw - 0.5, y0 = Math.floor(sy), x0 = Math.floor(sx), o = (y * pw + x) * 384;
    for (let j = -1; j < 3; j++) for (let i = -1; i < 3; i++) {
      const c = k(sy - y0 - j) * k(sx - x0 - i); if (!c) continue;
      const s = 384 + (Math.min(g - 1, Math.max(0, y0 + j)) * g + Math.min(g - 1, Math.max(0, x0 + i))) * 384;
      for (let q = 0; q < 384; q++) out[o + q] += c * F[s + q];
    }
  }
  return { cls: F.subarray(0, 384), out };
}

// собрать сеть под размер сетки ph×pw; возвращает { steps: [fn(enc)], inTex → out }
// Раскладка весов и сборка шейдеров идут порциями по ~3 мс (jobs): разом это 0,3 с, и видео замирало. Пока ready = false, глубина берётся грубая или от прежней сетки
function buildNet(g, W, pw, ph) {
  const jobs = [];
  const dev = g.device, f16 = dev.features.has('shader-f16'), head = hdr(f16), bpe = f16 ? 2 : 4;
  const ST = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC, bufs = [];
  const mk = (n4, label) => { const b = g.buf(n4 * 4 * bpe, ST, label); bufs.push(b); return b; };
  const put = (n4, d) => { const b = mk(n4); dev.queue.writeBuffer(b, 0, f16 ? d : Float32Array.from(d, fromHalf)); return b; };
  const pad = (d, n) => { const o = new Uint16Array(n); o.set(d); return o; };
  // веса [O][I][k] → mat4x4 [O/4][k][I/4], столбец = вход
  const mats = (d, O, I, K = 1, tr = false) => {
    const o4 = Math.ceil(O / 4), i4 = Math.ceil(I / 4), n16 = o4 * i4 * K * 16;
    const buf = mk(n16 / 4);
    jobs.push(function* () {
      const o = new Uint16Array(n16);
      for (let a = 0; a < O; a++) { for (let b = 0; b < I; b++) for (let k = 0; k < K; k++) o[(((a >> 2) * K + k) * i4 + (b >> 2)) * 16 + (b & 3) * 4 + (a & 3)] = d[(tr ? b * O + a : a * I + b) * K + k]; yield; }
      dev.queue.writeBuffer(buf, 0, f16 ? o : Float32Array.from(o, fromHalf));
    });
    return buf;
  };
  const vec = (n) => put(Math.ceil(W[n].d.length / 4), pad(W[n].d, Math.ceil(W[n].d.length / 4) * 4));
  const pipes = new Map(), steps = [];
  const op = (name, cfg, list, groups) => {
    const code = head + OPS[name](cfg); let p = pipes.get(code);
    if (!p) { p = { pipe: null, label: name }; pipes.set(code, p); jobs.push(async () => { p.pipe = await dev.createComputePipelineAsync({ label: name, layout: 'auto', compute: { module: dev.createShaderModule({ code, label: name }), entryPoint: 'cs' } }); }); }
    let bg = null; jobs.push(function* () { bg = g.bind(p, list); });
    steps.push({ cost: cfg.cost || 1, run: (cp) => { cp.setPipeline(p.pipe); cp.setBindGroup(0, bg); cp.dispatchWorkgroups(...groups); } });
  };
  const N = ph * pw + 1, NP = ph * pw, c8 = (v) => Math.ceil(v / 8), n4 = Math.ceil(N / 4);
  const T = mk(N * 96, 'токены'), Tn = mk(N * 96), Q = mk(N * 288), At = mk(N * 96), Mh = mk(N * 384);
  // вход: картинка → окна 14×14 → 384
  const px = mk(NP * 147, 'окна'), pe = mk(NP * 96);
  const inP = { label: 'вход', pipe: null }; jobs.push(async () => { inP.pipe = await dev.createComputePipelineAsync({ label: 'вход', layout: 'auto', compute: { entryPoint: 'cs', module: dev.createShaderModule({ code: head + `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> y: array<V>;
@group(0) @binding(3) var<uniform> cont: vec4f;
fn enc(c: vec3f) -> vec3f { let a = clamp(c, vec3f(0.0), vec3f(1.0)); return select(1.055 * pow(a, vec3f(1.0 / 2.4)) - 0.055, a * 12.92, a <= vec3f(0.0031308)); }
fn at(cell: vec2u, i: u32) -> f32 {   // порядок весов: канал, y, x
  let c = i / 196u; let q = i % 196u; let p = vec2f(cell * 14u + vec2u(q % 14u, q / 14u)) + 0.5;
  let v = enc(textureSampleLevel(tex, samp, cont.xy + cont.zw * p / vec2f(${pw * 14}.0, ${ph * 14}.0), 0.0).rgb);
  return ((v - vec3f(0.485, 0.456, 0.406)) / vec3f(0.229, 0.224, 0.225))[c];
}
@compute @workgroup_size(16) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let n = g.y; let i = g.x * 4u; if (g.x >= 147u) { return; } let cell = vec2u(n % ${pw}u, n / ${pw}u);
  y[n * 147u + g.x] = V(vec4f(at(cell, i), at(cell, i + 1u), at(cell, i + 2u), at(cell, i + 3u)));
}` }) } }); });
  const pj = 'backbone.embeddings.patch_embeddings.projection.';
  op('mat', { N: NP, I: 147, O: 96 }, [px, mats(W[pj + 'weight'].d, 384, 588), vec(pj + 'bias'), pe], [12, Math.ceil(NP / 4 / 4)]);
  const posG = mk(N * 96);
  jobs.push(function* () {
    const pos = bicubicPos(W['backbone.embeddings.position_embeddings'], ph, pw), cls = W['backbone.embeddings.cls_token'].d, posB = new Uint16Array(N * 384); yield;
    for (let i = 0; i < 384; i++) posB[i] = toHalf(fromHalf(cls[i]) + pos.cls[i]); for (let i = 0; i < NP * 384; i++) { posB[384 + i] = toHalf(pos.out[i]); if (!(i & 16383)) yield; }
    dev.queue.writeBuffer(posG, 0, f16 ? posB : Float32Array.from(posB, fromHalf));
  });
  const addP = `@group(0) @binding(0) var<storage, read> x: array<V>;\n@group(0) @binding(1) var<storage, read> p: array<V>;\n@group(0) @binding(2) var<storage, read_write> y: array<V>;
@compute @workgroup_size(64) fn cs(@builtin(global_invocation_id) g: vec3u) { let i = g.y * 96u + g.x; if (g.x >= 96u || g.y >= ${N}u) { return; } if (g.y == 0u) { y[i] = p[i]; } else { y[i] = x[i - 96u] + p[i]; } }`;
  OPS.addp = () => addP; op('addp', {}, [pe, posG, T], [2, N]);
  const outs = [];
  for (let l = 0; l < 12; l++) {
    const L = 'backbone.encoder.layer.' + l + '.', a = L + 'attention.attention.';
    op('norm', { N, I: 96 }, [T, vec(L + 'norm1.weight'), vec(L + 'norm1.bias'), Tn], [Math.ceil(N / 16)]);
    const qw = new Uint16Array(1152 * 384), qb = new Uint16Array(1152); jobs.push(function* () { ['query', 'key', 'value'].forEach((n, i) => { qw.set(W[a + n + '.weight'].d, i * 384 * 384); qb.set(W[a + n + '.bias'].d, i * 384); }); dev.queue.writeBuffer(qbB, 0, f16 ? qb : Float32Array.from(qb, fromHalf)); }); const qbB = mk(288);
    op('mat', { N, I: 96, O: 288, cost: 3 }, [Tn, mats(qw, 1152, 384), qbB, Q], [36, Math.ceil(n4 / 4)]);
    op('att', { N, cost: 3 }, [Q, At], [N, 6]);
    op('mat', { N, I: 96, O: 96, res: 1 }, [At, mats(W[L + 'attention.output.dense.weight'].d, 384, 384), vec(L + 'attention.output.dense.bias'), T, vec(L + 'layer_scale1.lambda1')], [12, Math.ceil(n4 / 4)]);
    op('norm', { N, I: 96 }, [T, vec(L + 'norm2.weight'), vec(L + 'norm2.bias'), Tn], [Math.ceil(N / 16)]);
    op('mat', { N, I: 96, O: 384, act: 'gelu', cost: 4 }, [Tn, mats(W[L + 'mlp.fc1.weight'].d, 1536, 384), vec(L + 'mlp.fc1.bias'), Mh], [48, Math.ceil(n4 / 4)]);
    op('mat', { N, I: 384, O: 96, res: 1, cost: 4 }, [Mh, mats(W[L + 'mlp.fc2.weight'].d, 384, 1536), vec(L + 'mlp.fc2.bias'), T, vec(L + 'layer_scale2.lambda1')], [12, Math.ceil(n4 / 4)]);
    if (l % 3 === 2) { const o = mk(N * 96); op('norm', { N, I: 96 }, [T, vec('backbone.layernorm.weight'), vec('backbone.layernorm.bias'), o], [Math.ceil(N / 16)]); outs.push(o); }
  }
  // пирамида признаков
  const ch = [48, 96, 192, 384], sz = [[pw * 4, ph * 4], [pw * 2, ph * 2], [pw, ph], [Math.ceil(pw / 2), Math.ceil(ph / 2)]], feat = [];
  for (let i = 0; i < 4; i++) {
    const r = `neck.reassemble_stage.layers.${i}.`, c4 = ch[i] / 4, a = mk(NP * c4); let o = a;
    op('mat', { N: NP, I: 96, O: c4, xo: 96 }, [outs[i], mats(W[r + 'projection.weight'].d, ch[i], 384), vec(r + 'projection.bias'), a], [Math.ceil(c4 / 8), Math.ceil(NP / 16)]);
    if (i < 2) { const S = [4, 2][i]; o = mk(NP * S * S * c4); op('up', { W: pw, H: ph, I: c4, O: c4, S, cost: 2 }, [a, mats(W[r + 'resize.weight'].d, ch[i], ch[i], S * S, true), vec(r + 'resize.bias'), o], [c8(pw * S), c8(ph * S), c4]); }
    if (i === 3) { o = mk(sz[3][0] * sz[3][1] * c4); op('conv', { W: pw, H: ph, OW: sz[3][0], OH: sz[3][1], I: c4, O: c4, k: 3, S: 2, bias: 1, cost: 2 }, { 0: a, 1: mats(W[r + 'resize.weight'].d, 384, 384, 9), 2: vec(r + 'resize.bias'), 3: o }, [c8(sz[3][0]), c8(sz[3][1]), c4]); }
    const f = mk(sz[i][0] * sz[i][1] * 16); op('conv', { W: sz[i][0], H: sz[i][1], I: c4, O: 16, k: 3, cost: i ? 1 : 3 }, { 0: o, 1: mats(W[`neck.convs.${i}.weight`].d, 64, ch[i], 9), 3: f }, [c8(sz[i][0]), c8(sz[i][1]), 16]); feat.push(f);
  }
  let cur = null;
  for (let i = 0; i < 4; i++) {
    const s = 3 - i, [w, h] = sz[s], r = `neck.fusion_stage.layers.${i}.`, gr = [c8(w), c8(h), 16], n = w * h * 16, cost = [1, 1, 2, 5][i];
    const cv = (x, name, y, res, res2) => op('conv', { W: w, H: h, I: 16, O: 16, k: 3, bias: 1, actIn: 1, res: !!res, res2: !!res2, cost }, { 0: x, 1: mats(W[r + name + '.weight'].d, 64, 64, 9), 2: vec(r + name + '.bias'), 3: y, ...(res ? { 4: res } : {}), ...(res2 ? { 5: res2 } : {}) }, gr);
    let z = feat[s];
    if (cur) { const a = mk(n), b = mk(n); cv(z, 'residual_layer1.convolution1', a); cv(a, 'residual_layer1.convolution2', b, z, cur); z = b; }
    const a = mk(n), b = mk(n); cv(z, 'residual_layer2.convolution1', a); cv(a, 'residual_layer2.convolution2', b, z);
    const [ow, oh] = i < 3 ? sz[s - 1] : [w * 2, h * 2], up = mk(ow * oh * 16); cur = mk(ow * oh * 16);
    op('lerp', { W: w, H: h, OW: ow, OH: oh, O: 16, cost: i > 2 ? 2 : 1 }, [b, up], [c8(ow), c8(oh), 16]);
    op('mat', { N: ow * oh, I: 16, O: 16, cost: i > 2 ? 3 : 1 }, [up, mats(W[r + 'projection.weight'].d, 64, 64), vec(r + 'projection.bias'), cur], [2, Math.ceil(ow * oh / 16)]);
  }
  const ow = pw * 8, oh = ph * 8, h1 = mk(ow * oh * 8), h2 = mk(ow * oh * 8), h3 = mk(ow * oh);
  op('conv', { W: ow, H: oh, I: 16, O: 8, k: 3, bias: 1, cost: 5 }, { 0: cur, 1: mats(W['head.conv1.weight'].d, 32, 64, 9), 2: vec('head.conv1.bias'), 3: h1 }, [c8(ow), c8(oh), 8]);
  op('conv', { W: ow, H: oh, I: 8, O: 8, k: 3, bias: 1, actOut: 1, cost: 3 }, { 0: h1, 1: mats(W['head.conv2.weight'].d, 32, 32, 9), 2: vec('head.conv2.bias'), 3: h2 }, [c8(ow), c8(oh), 8]);
  op('conv', { W: ow, H: oh, I: 8, O: 1, k: 1, bias: 1, actOut: 1 }, { 0: h2, 1: mats(W['head.conv3.weight'].d, 1, 32), 2: vec('head.conv3.bias'), 3: h3 }, [c8(ow), c8(oh), 1]);
  const tex = g.tex(ow, oh, 'rgba16float', 'глубина сети');
  let fin = null; jobs.push(async () => { fin = await g.passAsync('глубина-в-текстуру', `@group(0) @binding(0) var<storage, read> x: array<vec4<${f16 ? 'f16' : 'f32'}>>;\n@fragment fn fs(v: VO) -> @location(0) vec4f { let p = vec2u(v.pos.xy); return vec4f(f32(x[p.y * ${ow}u + p.x].x), 0.0, 0.0, 1.0); }`, 'rgba16float', f16 ? 'enable f16;\n' : ''); });
  const contU = g.uni([0, 0, 1, 1]);
  const N0 = { ready: false, dead: false, err: '' };
  N0.done = (async () => {
    const whole = !!UW.__vxDepthFast; let t = performance.now();
    for (const j of jobs) {
      if (N0.dead) return;
      const r = j(); if (r && r.then) { await r; t = performance.now(); continue; }
      while (!r.next().done) if (!whole && performance.now() - t > 3) { await new Promise((ok) => setTimeout(ok, 5)); if (N0.dead) return; t = performance.now(); }
    }
    jobs.length = 0; N0.ready = true;
  })().catch((e) => { if (!N0.dead) { N0.err = e.message || String(e); console.warn('[vx] глубина', e); } });
  return Object.assign(N0, {
    pw, ph, tex, steps, total: steps.reduce((a, s) => a + s.cost, 0) + 2, bufs: { T, outs, h3 }, bytes: () => bufs.reduce((a, b) => a + b.size, 0),
    input(enc, src, cont) { g.write(contU, cont); g.dispatch(enc, inP, [g.sampLin, src, px, contU], 10, NP); },
    // выполнить шаги начиная с i на бюджет cost; вернёт следующий индекс
    run(enc, i, budget) { const cp = enc.beginComputePass({ label: 'глубина' }); let c = 0; while (i < steps.length && c < budget) { steps[i].run(cp); c += steps[i++].cost; } cp.end(); if (i >= steps.length) g.run(enc, fin, tex, [h3]); return i; },
    destroy() { N0.dead = true; bufs.forEach((b) => b.destroy()); tex.destroy(); contU.destroy(); },
  });
}

