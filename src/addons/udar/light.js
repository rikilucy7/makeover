/*
 * «Удар»: глубина и свет.
 * 1) Глубина: Depth Anything V2 Small (Apache-2.0, веса с официальной страницы huggingface.co/depth-anything/Depth-Anything-V2-Small-hf), своя реализация на WGSL.
 *    Сеть режется на мелкие порции и считается фоном по порции на кадр; между запусками глубина едет вместе с картинкой по потоку.
 */

// ====================================================================== сеть
const HF = 'https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf/resolve/main/model.safetensors';
const DB = 'udar-ml', DB_KEY = 'da2s-f16-v1';
const net = { state: 'нет', pct: 0, err: '', w: null, job: null };   // w: { имя: { s: форма, d: Uint16Array } }, пока «Удар» включён; job: текущая загрузка (AbortController)

const F32 = new Float32Array(1), I32 = new Int32Array(F32.buffer);
function toHalf(v) {
  F32[0] = v; const x = I32[0], s = (x >> 16) & 0x8000; let e = ((x >> 23) & 255) - 112, m = x & 0x7fffff;
  if (e <= 0) { if (e < -10) return s; m |= 0x800000; const sh = 14 - e; return s | ((m + (1 << (sh - 1))) >> sh); }
  if (e >= 31) return s | 0x7bff;
  const h = s | (e << 10) | (m >> 13); return (m & 0x1000) ? h + 1 : h;
}
const fromHalf = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -14 * (m / 1024); };

function idb() { return new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('w'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
async function dbGet(k) { const d = await idb(); try { return await new Promise((ok, no) => { const q = d.transaction('w').objectStore('w').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); } finally { d.close(); } }
async function dbPut(k, v) { const d = await idb(); try { await new Promise((ok, no) => { const t = d.transaction('w', 'readwrite'); t.objectStore('w').put(v, k); t.oncomplete = ok; t.onerror = () => no(t.error); }); } finally { d.close(); } }

// строка в плеере, только пока веса качаются в первый раз: из хранилища страницы они читаются молча
let sayT = 0;
function say() { const t = performance.now(); if (t - sayT < 400) return; sayT = t; UDAR.note(`Удар: скачиваю модель глубины, ${net.pct} % из 99 МБ (один раз)`); }
const why = (e) => (/^HTTP/.test(e.message) ? 'сервер ответил ' + e.message.slice(5) : e.name === 'TypeError' ? 'нет связи с huggingface.co' : e.message || String(e));
async function download(signal) {
  say();
  const url = window.__UDAR_TEST__ ? '/depth-dl/model.safetensors' : HF;
  // обычный fetch: Hugging Face и его CDN разрешают чтение с любого сайта, поэтому GM_xmlhttpRequest (запросы мимо защиты браузера) скрипту не нужен
  const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const len = +r.headers.get('content-length'), all = len || 99173660, rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; net.pct = Math.min(100, Math.round(n / all * 100)); say(); }
  if (n < len) throw new Error('загрузка оборвалась');
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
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
async function loadWeights() {
  if (net.state === 'грузится' || net.w || net.state === 'готово') return;
  const job = net.job = new AbortController(), off = () => job.signal.aborted;
  net.state = 'грузится'; net.err = ''; let first = false, kept = true;
  try {
    let w = null; try { w = await dbGet(DB_KEY); } catch (e) { /* хранилище недоступно: каждый раз заново */ }
    if (off()) return;
    if (!w) { first = true; const raw = await download(job.signal); net.pct = 100; w = await convert(raw); try { await dbPut(DB_KEY, w); } catch (e) { kept = false; console.warn('[Удар] веса не сохранились:', e.message); } }
    if (off()) return;   // выключили, пока сохраняли: скачанное не пропало
    net.w = w; net.state = 'готово';
    if (first) UDAR.note(kept ? 'Удар: модель глубины готова' : 'Удар: модель глубины готова, но браузер её не сохранил: в следующий раз скачается снова', kept ? 3000 : 7000);
  } catch (e) { if (off()) return; net.state = 'ошибка'; net.err = why(e); if (first) UDAR.note(`Удар: модель глубины не скачалась (${net.err}). Свет пока упрощённый, следующая попытка после перезагрузки страницы`, 9000); }
}

// «Удар» выключили: загрузку прервать, 50 МБ весов из памяти убрать
function dropWeights() { if (net.job) net.job.abort(); net.job = null; net.w = null; net.state = 'нет'; net.pct = 0; net.err = ''; }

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
    const whole = !!(window.__UDAR_TEST__ && window.__UDAR_TEST__.manual); let t = performance.now();
    for (const j of jobs) {
      if (N0.dead) return;
      const r = j(); if (r && r.then) { await r; t = performance.now(); continue; }
      while (!r.next().done) if (!whole && performance.now() - t > 3) { await new Promise((ok) => setTimeout(ok, 5)); if (N0.dead) return; t = performance.now(); }
    }
    jobs.length = 0; N0.ready = true;
  })().catch((e) => { if (!N0.dead) { N0.err = e.message || String(e); console.error('[Удар] глубина:', e); } });
  return Object.assign(N0, {
    pw, ph, tex, steps, total: steps.reduce((a, s) => a + s.cost, 0) + 2, bufs: { T, outs, h3 }, bytes: () => bufs.reduce((a, b) => a + b.size, 0),
    input(enc, src, cont) { g.write(contU, cont); g.dispatch(enc, inP, [g.sampLin, src, px, contU], 10, NP); },
    // выполнить шаги начиная с i на бюджет cost; вернёт следующий индекс
    run(enc, i, budget) { const cp = enc.beginComputePass({ label: 'глубина', timestampWrites: UDAR.prof.next('глубина') }); let c = 0; while (i < steps.length && c < budget) { steps[i].run(cp); c += steps[i++].cost; } cp.end(); if (i >= steps.length) g.run(enc, fin, tex, [h3]); return i; },
    destroy() { N0.dead = true; bufs.forEach((b) => b.destroy()); tex.destroy(); contU.destroy(); },
  });
}

// ====================================================================== глубина как общий ресурс A.depth
// D: r = глубина сейчас (0 далеко .. 1 близко), g = к чему она плывёт (последний ответ сети), оба едут по потоку. acc = накопленный сдвиг с момента запуска сети
const FS_ACC = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var flow: texture_2d<f32>;
@group(0) @binding(2) var acc: texture_2d<f32>;
@group(0) @binding(3) var<uniform> f: F;
@group(0) @binding(4) var<uniform> o: vec4f;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let fl = textureSampleLevel(flow, samp, v.uv, 0.0); let w = fl.xy * smoothstep(0.15, 0.5, fl.z) * f.vid.zw;   // в дыму и взрыве поток врёт: стоим на месте
  return vec4f(select(w + textureSampleLevel(acc, samp, v.uv + w, 0.0).xy, vec2f(0.0), o.x > 0.5), 0.0, 1.0);
}`;
const FS_DWARP = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var flow: texture_2d<f32>;
@group(0) @binding(2) var prev: texture_2d<f32>;
@group(0) @binding(3) var src: texture_2d<f32>;
@group(0) @binding(4) var srcP: texture_2d<f32>;
@group(0) @binding(5) var<uniform> f: F;
@group(0) @binding(6) var<uniform> o: vec4f;                // x: доля шага к новой глубине
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let w = textureSampleLevel(flow, samp, v.uv, 0.0);
  let q = v.uv + w.xy * smoothstep(0.15, 0.5, w.z) * f.vid.zw;
  let t = 1.0 / vec2f(textureDimensions(prev));
  let c = sqrt(textureSampleLevel(src, samp, v.uv, 0.0).rgb);
  // пять точек вокруг адреса, вес по сходству цвета: край глубины держится за край предмета, а не расползается
  var s = vec4f(0.0); var n = 0.0;
  let ofs = array<vec2f, 5>(vec2f(0.0), vec2f(1.5, 0.5), vec2f(-0.5, 1.5), vec2f(-1.5, -0.5), vec2f(0.5, -1.5));
  for (var i = 0; i < 5; i++) {
    let p = q + ofs[i] * t; let d = sqrt(textureSampleLevel(srcP, samp, p, 0.0).rgb) - c;
    let k = exp(-dot(d, d) * 180.0) * select(0.35, 1.0, i == 0) + 1e-4;
    s += textureSampleLevel(prev, samp, p, 0.0) * k; n += k;
  }
  s = s / n;
  s.r += (s.g - s.r) * o.x;
  return s;
}`;
const FS_DNEW = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var raw: texture_2d<f32>;
@group(0) @binding(2) var acc: texture_2d<f32>;
@group(0) @binding(3) var prev: texture_2d<f32>;
@group(0) @binding(4) var<storage, read> n: array<f32, 8>;
@group(0) @binding(5) var<uniform> f: F;
@group(0) @binding(6) var<uniform> o: vec4f;                // x: 1 = принять сразу (первый ответ после склейки)
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let q = v.uv + textureSampleLevel(acc, samp, v.uv, 0.0).xy;
  let u = clamp((q - f.cont.xy) / f.cont.zw, vec2f(0.0), vec2f(1.0));
  let d = clamp((textureSampleLevel(raw, samp, u, 0.0).r - n[0]) / max(n[1] - n[0], 1e-3), 0.0, 1.0);
  let p = textureLoad(prev, vec2i(v.pos.xy), 0);
  if (o.x > 0.5) { return vec4f(d, d, 0.0, 1.0); }
  // на одинаковых кадрах сеть отвечает чуть по-разному (фон вокруг свечи гулял вдвое), и свет дышал. Мелкое расхождение усредняем, крупное (предмет сдвинулся) берём сразу
  return vec4f(p.r, mix(p.g, d, mix(0.35, 1.0, smoothstep(0.12, 0.30, abs(d - p.g)))), 0.0, 1.0);
}`;
// 2-й и 98-й процентили ответа сети; от запуска к запуску шкала меняется плавно
const CS_DNORM = /* wgsl */ `
@group(0) @binding(0) var raw: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> n: array<f32, 8>;
@group(0) @binding(2) var<uniform> o: vec4f;
var<private> h: array<f32, 128>;
@compute @workgroup_size(1) fn cs() {
  let d = vec2i(textureDimensions(raw)); var lo = 1e9; var hi = -1e9; var c = 0.0;
  for (var y = 3; y < d.y - 2; y += 4) { for (var x = 3; x < d.x - 2; x += 4) { let v = textureLoad(raw, vec2i(x, y), 0).r; lo = min(lo, v); hi = max(hi, v); c += 1.0; } }
  let k = 127.0 / max(hi - lo, 1e-4);
  for (var y = 3; y < d.y - 2; y += 4) { for (var x = 3; x < d.x - 2; x += 4) { h[u32((textureLoad(raw, vec2i(x, y), 0).r - lo) * k)] += 1.0; } }
  var a = 0.0; var p2 = 0.0; var p98 = 127.0; var f2 = false; var f98 = false;
  for (var i = 0; i < 128; i++) { a += h[i]; if (!f2 && a > c * 0.02) { p2 = f32(i); f2 = true; } if (!f98 && a > c * 0.98) { p98 = f32(i) + 1.0; f98 = true; } }
  let L = lo + p2 / k; let H = max(lo + p98 / k, L + 0.35 * max(L, 0.4));    // плоская сцена (титры) не растягивается на всю шкалу
  let e = select(0.5, 1.0, o.x > 0.5);
  n[0] = mix(n[0], L, e); n[1] = mix(n[1], H, e); n[2] = lo; n[3] = hi;
}`;
// пока сети нет: низ кадра ближе, лица ближе, резкое ближе. Грубо, поэтому свет опирается на неё слабее (A.depthK)
const FS_DFALL = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var mask: texture_2d<f32>;
@group(0) @binding(2) var base: texture_2d<f32>;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  var s = 0.0; for (var i = 0; i < 8; i++) { let a = f32(i) * 0.785; s += textureSampleLevel(mask, samp, v.uv + vec2f(cos(a), sin(a) * 1.8) * 0.02, 0.0).a; }
  let d = 0.2 + 0.45 * smoothstep(0.35, 1.0, v.uv.y) + 0.35 * s / 8.0;
  return vec4f(d, d, 0.0, 1.0);
}`;
const Dp = { net: null, i: -1, run: 0, got: false, first: true, n: 0, key: '', env: 0, age: 0, reset: true };
UDAR.register({
  id: 'depth', provides: 'depth', hidden: true, noStrength: true, title: 'Глубина', group: 'Свет', defaultOn: true, order: -100, params: [],
  init(ctx) {
    const g = this.g = ctx.gpu; this.ctx = ctx; loadWeights();
    this.p = { acc: g.pass('глуб-сдвиг', FS_ACC, 'rg16float'), warp: g.pass('глуб-перенос', FS_DWARP, 'rgba16float'), neu: g.pass('глуб-приём', FS_DNEW, 'rgba16float'), norm: g.compute('глуб-шкала', CS_DNORM), fall: g.pass('глуб-запас', FS_DFALL, 'rgba16float') };
    this.o = [g.uni([0, 0, 0, 0]), g.uni([0, 0, 0, 0]), g.uni([0, 0, 0, 0])]; this.nrm = g.buf(32, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
  },
  resize(w, h) {
    this.free(); const g = this.g, W = Math.ceil(w / 4), H = Math.ceil(h / 4);
    this.D = [g.tex(W, H), g.tex(W, H), g.tex(W, H)]; this.acc = [g.tex(W / 2, H / 2, 'rg16float'), g.tex(W / 2, H / 2, 'rg16float')]; this.di = 0; this.ai = 0;
    Dp.i = -1; Dp.got = false; Dp.first = true;
  },
  free() { for (const t of [...(this.D || []), ...(this.acc || [])]) t.destroy(); this.D = this.acc = null; },
  // сетка ≈ 680 окон под форму кадра: меньше (28×12) сеть заметно хуже, проверено на эталоне
  grid(f) { const ar = (f.w * f.cont[2]) / (f.h * f.cont[3]); let ph = Math.max(8, Math.round(Math.sqrt(690 / ar))), pw = Math.max(8, Math.round(690 / ph)); if (pw & 1) pw++; return [pw, ph]; },
  analyze(f) {
    const g = this.g, A = f.A, P = this.p;
    if (f.cut) { Dp.i = -1; Dp.got = false; Dp.first = true; Dp.wait = 0; Dp.env = 0; Dp.age = 0; }
    // наплыв: склейки не было, а план уже другой. Карта ещё от прошлого, и в небе проступал силуэт чужой головы. Глубину гасим и берём заново.
    // Камера тоже уводит кадр от себя прежнего, но её путь мы знаем: чем он длиннее, тем меньше должно быть сходство (сам наплыв поток тоже принимает за езду). Разгорелось пламя: кадр тоже другой, но план тот же
    const q = A.stats; this.path = (this.path || 0) * Math.exp(-f.dt / 0.25) + Math.min(0.2, Math.hypot(q.camX || 0, q.camY || 0) / f.h); if (f.cut) { this.path = 0; Dp.soft = false; }
    if (!f.cut && Dp.got && !Dp.first && Dp.age > 0.6 && q.corrOld < 0.45 - this.path && q.diffOld > 0.04 && q.corr > 0.85 && this.path < 0.35 && !UDAR.shared.lit) { Dp.i = -1; Dp.first = true; Dp.wait = 0; Dp.age = 0; Dp.soft = true; Dp.softN = (Dp.softN || 0) + 1; }
    Dp.reset = f.cut; Dp.age += f.dt;
    if (net.w) {
      const [pw, ph] = this.grid(f), key = pw + 'x' + ph;
      if (Dp.key !== key) { if (Dp.next) Dp.next.destroy(); Dp.next = buildNet(g, net.w, pw, ph); Dp.key = key; A.wait = Dp.next.done; }
      if (Dp.next && Dp.next.ready) { if (Dp.net) Dp.net.destroy(); Dp.net = Dp.next; Dp.next = null; Dp.i = -1; Dp.first = true; net.size = key; }
    }
    const n = Dp.net, D = this.D;
    // глубину сейчас никто не показывает (нет огня, «Кино» и заход полос выключены): карту держим наготове, но обновляем раз в 2 с
    const fr = mod('frame').settings, use = UDAR.shared.lit || mod('relight').settings.lamps || UDAR.mods.some((m) => m.full && m._ready && m.settings.on && (m.needs || []).includes('depth')) || (fr.on && (fr.inset > 0 || fr.fly));
    if (use) Dp.wait = Math.min(Dp.wait || 0, 6); else if (Dp.wait === 6) Dp.wait = 48;
    if (n && Dp.i < 0 && (Dp.first || (Dp.wait = (Dp.wait || 0) - 1) <= 0)) { n.input(f.enc, f.src, f.cont); Dp.i = 0; this.pend = 0; g.write(this.o[0], [1, 0, 0, 0]); Dp.fresh = true; } else if (Dp.fresh) { g.write(this.o[0], [0, 0, 0, 0]); Dp.fresh = false; }
    // сдвиг с момента запуска
    this.ai ^= 1; g.run(f.enc, P.acc, this.acc[this.ai], [g.sampLin, A.flow, this.acc[this.ai ^ 1], f.F, this.o[0]]);
    // глубина едет за картинкой
    g.write(this.o[1], [Dp.got ? 1 - Math.exp(-f.dt / 0.45) : 0, 0, 0, 0]);      // быстрее нельзя: каждый ответ сети чуть другой, и свет у ламп пульсировал раз в секунду
    let a = this.di, b = a ^ 1;
    if (Dp.got) { g.run(f.enc, P.warp, D[b], [g.sampLin, A.flow, D[a], f.src, f.srcPrev, f.F, this.o[1]]); this.di = b; }
    else { g.run(f.enc, P.fall, D[b], [g.sampLin, A.mask]); this.di = b; }
    if (n && Dp.i >= 0) {
      // после склейки быстро (глубина нужна сразу), дальше понемногу
      const budget = window.__UDAR_TEST__ && window.__UDAR_TEST__.fastDepth ? 1e9 : Dp.first ? [26, 34, 48][f.quality] : [7, 9, 12][f.quality];
      Dp.i = n.run(f.enc, Dp.i, budget);
      // первый ответ меняет карту целиком. Свет к этому моменту погашен (Dp.env), иначе стены у ламп прыгали на 10-27 уровней после каждой склейки
      if (Dp.i >= n.steps.length && !(Dp.first && Dp.env > 0.01)) {
        g.write(this.o[2], [Dp.first ? 1 : 0, 0, 0, 0]);
        g.dispatch(f.enc, P.norm, [n.tex, this.nrm, this.o[2]], 1);
        a = this.di; b = a ^ 1; g.run(f.enc, P.neu, D[b], [g.sampLin, n.tex, this.acc[this.ai], D[a], this.nrm, f.F, this.o[2]]); this.di = b;
        Dp.i = -1; Dp.wait = 6; this.drift = this.pend; Dp.got = true; if (Dp.first) Dp.reset = true; Dp.first = false; Dp.n++;
      }
    }
    // камера летит, а ответ сети старый: перенос рвёт глубину, и свет ложится «облаками». Путь камеры копится в долях кадра, свет на это время слабеет
    const go = f.cut ? 0 : Math.min(0.2, Math.hypot(A.stats.camX || 0, A.stats.camY || 0) / f.h);
    if (f.cut) this.drift = this.pend = 0;
    this.drift = (this.drift || 0) + go; this.pend = (this.pend || 0) + go;
    const x = Math.min(1, Math.max(0, (this.drift - 0.12) / 0.30)); A.depthOk = f.cut ? 1 : A.depthOk + (1 - x * x * (3 - 2 * x) - A.depthOk) * 0.3;
    A.depth = D[this.di]; 
    // сила всего, что опирается на глубину: после склейки ноль, дальше плавно. Нет сети: слабый свет по грубой замене, есть, но ещё считает: ждём её
    const to = Dp.age < 0.4 ? 0 : Dp.got ? 1 : n || Dp.next ? 0 : 0.35, st = f.dt / (to > Dp.env ? 0.7 : Dp.soft && Dp.first ? 0.15 : 1.2); Dp.env += Math.max(-st, Math.min(st, to - Dp.env)); A.depthK = Dp.env * Dp.env * (3 - 2 * Dp.env);
  },
  destroy() { this.free(); for (const k of ['net', 'next']) if (Dp[k]) { Dp[k].destroy(); Dp[k] = null; } Dp.key = ''; Dp.i = -1; Dp.got = false; Dp.first = true; },
  off: dropWeights,
  status() { return net.state === 'готово' ? `Глубина: сеть ${net.size || ''}, ответов ${Dp.n}` : net.state === 'грузится' ? `Глубина: загрузка весов ${net.pct}% (один раз, 99 МБ)` : net.state === 'ошибка' ? 'Глубина: веса не загрузились (' + net.err + '), работает грубая замена' : ''; },
});

// ====================================================================== источники света в кадре
// Пространство сцены: P = (X·z, Y·z, 1,2·z), z из глубины; единица ≈ высота кадра на расстоянии 1
const GEO = /* wgsl */ `
fn zOf(d: f32) -> f32 { return 1.0 / (0.42 + 1.1 * d); }
fn posOf(uv: vec2f, d: f32, ar: f32) -> vec3f { let z = zOf(d); return vec3f((uv.x - 0.5) * ar * z, (uv.y - 0.5) * z, 1.2 * z); }
fn uvOf(p: vec3f, ar: f32) -> vec2f { let z = p.z / 1.2; return vec2f(p.x / (z * ar) + 0.5, p.y / z + 0.5); }
struct Lt { p: vec4f, c: vec4f };        // p: u, v, глубина, размер пятна (доля высоты кадра); c: свет, сила
`;
const NL = 16, GX = 12, GY = 6;
// излучение: цвет источников, выбитое до белого светит сильнее, чем видно на плёнке. a = сила
const FS_EMIT = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var mask: texture_2d<f32>;
@group(0) @binding(3) var<uniform> o: vec4f;                // x: 1 = светят и лампы, окна, экраны
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(src)); var s = vec4f(0.0);
  for (var i = 0; i < 4; i++) {
    let u = v.uv + t * (vec2f(f32(i & 1), f32(i >> 1)) * 2.0 - 1.0);
    let c = textureSampleLevel(src, samp, u, 0.0); let m = textureSampleLevel(mask, samp, u, 0.0);
    let hot = 1.0 + 3.0 * smoothstep(0.80, 1.0, max(c.r, max(c.g, c.b)));
    // титры и субтитры: белый или жёлтый штрих уже ~20 px кадра 1080p. Лампа такого цвета шире, а цветной неон может быть тонким
    var mn = 1.0;
    for (var j = 0; j < 8; j++) { let a = f32(j) * 0.7854; mn = min(mn, luma(textureSampleLevel(src, samp, u + vec2f(cos(a), sin(a)) * 0.0105 * vec2f(t.x / t.y, 1.0), 0.0).rgb)); }
    let mx = max(c.r, max(c.g, c.b));
    let ink = smoothstep(0.48, 0.34, abs(c.r - c.g) / max(mx, 0.01)) * smoothstep(1.25, 1.10, c.b / max(max(c.r, c.g), 0.01)) * smoothstep(0.45, 0.28, mn / max(mx, 0.01));
    let w = max(max(m.r * 1.5, m.g * 1.8), m.b * o.x) * (1.0 - m.a) * (1.0 - m.a) * (1.0 - ink * (1.0 - m.r));
    var e = c.rgb * w * hot;
    // белое ядро огня берёт цвет пламени, а не белый
    e = mix(e, luma(e) * blackbody(2300.0), max(m.r, m.g * 0.8) * 0.6);
    s += vec4f(e, w);
  }
  return s * 0.25;
}`;
// сетка 12×6 перекрывающихся окон: в каждом центр тяжести, глубина и сумма света; потом 16 сильнейших. Сетка неподвижна, поэтому свет не прыгает
const CS_GRID = GEO + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var em: texture_2d<f32>;
@group(0) @binding(2) var depth: texture_2d<f32>;
@group(0) @binding(3) var<storage, read_write> gr: array<Lt, ${GX * GY}>;
@group(0) @binding(4) var<storage, read> st: array<f32, 32>;
@group(0) @binding(5) var<uniform> f: F;
@group(0) @binding(6) var<uniform> o: vec4f;                // x: 1 = карта глубины сменилась целиком, историю забыть
@compute @workgroup_size(1) fn cs(@builtin(global_invocation_id) id: vec3u) {
  let g = vec2f(f32(${GX}), f32(${GY})); let c = (vec2f(id.xy) + 0.5) / g; let ar = f.vid.x / f.vid.y;
  var s = vec3f(0.0); var pw = vec3f(0.0); var w = 0.0; var rr = 0.0; var n = 0.0;
  for (var j = 0; j < 12; j++) { for (var i = 0; i < 12; i++) {
    let o = (vec2f(f32(i), f32(j)) + 0.5) / 6.0 - 1.0; let u = c + o / g;
    if (any(u < vec2f(0.0)) || any(u > vec2f(1.0))) { continue; }
    let k = (1.0 - abs(o.x)) * (1.0 - abs(o.y)); let e = textureSampleLevel(em, samp, u, 0.0);
    let l = luma(e.rgb) * k; s += e.rgb * k; w += l; pw += vec3f(u, textureSampleLevel(depth, samp, u, 0.0).r) * l;
  } }
  let i = id.y * ${GX}u + id.x; let area = 4.0 / (g.x * g.y) / 144.0 * ar;     // интеграл по площади кадра (в высотах²)
  var r: Lt; r.p = vec4f(pw / max(w, 1e-5), 0.0); r.c = vec4f(s * area, w * area);
  let old = gr[i]; let cut = max(max(st[0], f.k.y), o.x) > 0.5;
  if (!cut && old.c.a > 1e-6) {
    // вспышка загорается сразу, лампа и костёр меняются плавно: порог маски не должен «дышать» на лицах
    let fl = smoothstep(0.004, 0.02, st[7]); let up = mix(0.35, 0.015, fl); let dn = mix(0.55, 0.09, fl);
    let b = 1.0 - exp(-f.t.y / select(dn, up, r.c.a > old.c.a));
    let k = r.c.a * b / max(r.c.a * b + old.c.a * (1.0 - b), 1e-7);
    r.p = mix(old.p, r.p, k); r.c = mix(old.c, r.c, b);
  }
  gr[i] = r;
}`;
const CS_TOP = GEO + /* wgsl */ `
@group(0) @binding(0) var<storage, read> gr: array<Lt, ${GX * GY}>;
@group(0) @binding(1) var<storage, read_write> top: array<Lt, ${NL + 1}>;
@compute @workgroup_size(1) fn cs() {
  var used: array<bool, ${GX * GY}>; var tot = vec4f(0.0);
  for (var i = 0; i < ${GX * GY}; i++) { tot += gr[i].c; }
  for (var k = 0; k < ${NL}; k++) {
    var b = -1; var m = 1e-6;
    for (var i = 0; i < ${GX * GY}; i++) { if (!used[i] && gr[i].c.a > m) { m = gr[i].c.a; b = i; } }
    if (b < 0) { top[k].p = vec4f(0.5, 0.5, 0.0, 0.0); top[k].c = vec4f(0.0); continue; }
    used[b] = true; top[k] = gr[b];
  }
  top[${NL}].c = tot;
}`;
// освещённость: 16 источников, нормаль из глубины с мелким рельефом из яркости, тени лучом по глубине у шести сильнейших
const FS_IRR = GEO + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var depth: texture_2d<f32>;
@group(0) @binding(2) var luT: texture_2d<f32>;
@group(0) @binding(3) var<storage, read> top: array<Lt, ${NL + 1}>;
@group(0) @binding(4) var<uniform> f: F;
fn D(u: vec2f) -> f32 { return textureSampleLevel(depth, samp, u, 0.0).r; }
fn DS(u: vec2f, t: vec2f) -> f32 { return 0.25 * (D(u + t * vec2f(1.5, 0.7)) + D(u + t * vec2f(-0.7, 1.5)) + D(u + t * vec2f(-1.5, -0.7)) + D(u + t * vec2f(0.7, -1.5))); }
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let ar = f.vid.x / f.vid.y; let t = 1.0 / vec2f(textureDimensions(depth));
  let d = D(v.uv); let P = posOf(v.uv, d, ar);
  // нормаль: из двух сторон берём ту, где перепад меньше (на краю предмета не заворачивается)
  let e = t * 5.0; let d0 = DS(v.uv, t); let P0 = posOf(v.uv, d0, ar);
  let xa = posOf(v.uv + vec2f(e.x, 0.0), DS(v.uv + vec2f(e.x, 0.0), t), ar) - P0; let xb = P0 - posOf(v.uv - vec2f(e.x, 0.0), DS(v.uv - vec2f(e.x, 0.0), t), ar);
  let ya = posOf(v.uv + vec2f(0.0, e.y), DS(v.uv + vec2f(0.0, e.y), t), ar) - P0; let yb = P0 - posOf(v.uv - vec2f(0.0, e.y), DS(v.uv - vec2f(0.0, e.y), t), ar);
  // плавный выбор стороны: жёсткий давал «мраморные» границы на ровной стене
  let wx = xb.z * xb.z / max(xa.z * xa.z + xb.z * xb.z, 1e-9); let wy = yb.z * yb.z / max(ya.z * ya.z + yb.z * yb.z, 1e-9);
  let dx = mix(xb, xa, mix(0.5, wx, smoothstep(0.0, 0.03, abs(xa.z - xb.z)))); let dy = mix(yb, ya, mix(0.5, wy, smoothstep(0.0, 0.03, abs(ya.z - yb.z))));
  // пол виден почти вскользь, и из-за шума глубины n.z скачет через ноль. Переворачивать нельзя: нормаль смотрела вниз, и на полу были тёмные кляксы
  var n = cross(dy, dx); n = n / max(length(n), 1e-9); n = normalize(vec3f(n.xy, min(n.z, -0.08)));
  let l0 = textureSampleLevel(luT, samp, v.uv, 0.0).r;
  let g = vec2f(textureSampleLevel(luT, samp, v.uv + vec2f(t.x, 0.0), 0.0).r - textureSampleLevel(luT, samp, v.uv - vec2f(t.x, 0.0), 0.0).r,
                textureSampleLevel(luT, samp, v.uv + vec2f(0.0, t.y), 0.0).r - textureSampleLevel(luT, samp, v.uv - vec2f(0.0, t.y), 0.0).r) / (l0 + 0.15);
  n = normalize(n + vec3f(clamp(g, vec2f(-0.35), vec2f(0.35)), 0.0));
  let jit = fract(52.9829189 * fract(dot(v.pos.xy, vec2f(0.06711056, 0.00583715))));    // неподвижный узор, его снимает сглаживание
  var s = vec3f(0.0);
  for (var i = 0; i < ${NL}; i++) {
    let L = top[i]; if (L.c.a < 1e-6) { break; }
    var Q = posOf(L.p.xy, L.p.z, ar); Q.z -= 0.16;       // пламя и лампа стоят чуть перед тем, что за ними
    let R = Q - P; let r2 = dot(R, R); let r = sqrt(r2); let l = R / r;
    let nl = clamp((dot(n, l) + 0.18) / 1.18, 0.0, 1.0);
    var k = nl / (r2 + 0.02) * (1.0 - smoothstep(0.03, 0.14, d - L.p.z));      // кто стоит перед источником, к нам повёрнут тёмной стороной
    if (k * L.c.a < 0.0015) { continue; }
    if (i < 6) {
      var sh = 1.0;
      for (var q = 0; q < 8; q++) {
        let a = (f32(q) + 0.35 + 0.65 * jit) / 8.0; let S = P + R * a * 0.92 + n * 0.012;
        let u = uvOf(S, ar); if (any(u < vec2f(0.0)) || any(u > vec2f(1.0))) { break; }
        let gap = S.z - 1.2 * zOf(D(u));                  // >0: перед лучом что-то стоит
        sh = min(sh, 1.0 - 0.85 * smoothstep(0.03, 0.09, gap) * (1.0 - smoothstep(0.35, 0.7, gap)));
      }
      k *= sh;
    }
    s += L.c.rgb * k;
  }
  return vec4f(s, top[${NL}].c.a);     // a: сила всех источников кадра, уже без титров и лиц
}`;
// сглаживание освещённости с оглядкой на глубину: свет не перетекает с лица на стену за ним
const FS_IBLUR = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var irr: texture_2d<f32>;
@group(0) @binding(2) var depth: texture_2d<f32>;
@group(0) @binding(3) var<uniform> o: vec4f;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let t = o.xy / vec2f(textureDimensions(irr)); let d = textureSampleLevel(depth, samp, v.uv, 0.0).r;
  var s = vec4f(0.0); var n = 0.0;
  for (var i = -4; i <= 4; i++) {
    let u = v.uv + t * f32(i); let g = textureSampleLevel(depth, samp, u, 0.0).r - d;
    let k = exp(-f32(i * i) * 0.09 - g * g * 500.0);
    s += textureSampleLevel(irr, samp, u, 0.0) * k; n += k;
  }
  return s / n;
}`;
// освещённость едет за картинкой и меняется плавно: на лампе дрожат маска, тени и ответы сети, и стена вокруг мигала сильнее, чем на плёнке. Огонь и вспышки идут без задержки
const FS_ISTAB = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var irr: texture_2d<f32>;
@group(0) @binding(2) var old: texture_2d<f32>;
@group(0) @binding(3) var flow: texture_2d<f32>;
@group(0) @binding(4) var<uniform> f: F;
@group(0) @binding(5) var<storage, read> st: array<f32, 32>;
@group(0) @binding(6) var<uniform> o: vec4f;                // x: 1 = истории нет
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let c = textureSampleLevel(irr, samp, v.uv, 0.0); if (max(max(st[0], f.k.y), o.x) > 0.5) { return c; }
  let w = textureSampleLevel(flow, samp, v.uv, 0.0); let tr = smoothstep(0.15, 0.5, w.z);
  let p = textureSampleLevel(old, samp, v.uv + w.xy * tr * f.vid.zw, 0.0);
  let tau = mix(0.5, 0.01, smoothstep(0.003, 0.012, st[6] + st[7])) * mix(0.35, 1.0, tr);
  return mix(p, c, 1.0 - exp(-f.t.y / tau));
}`;
UDAR.register({
  id: 'lights', provides: 'lights', needs: ['depth'], hidden: true, noStrength: true, title: 'Источники', group: 'Свет', defaultOn: true, order: -90, params: [],
  init(ctx) {
    const g = this.g = ctx.gpu;
    this.p = { emit: g.pass('источники', FS_EMIT, 'rgba16float'), grid: g.compute('сетка света', CS_GRID), top: g.compute('сильнейшие', CS_TOP) };
    const ST = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
    this.gr = g.buf(GX * GY * 32, ST); this.top = g.buf((NL + 1) * 32, ST); ctx.shared.top = this.top; this.o = g.uni([0, 0, 0, 0]); this.lo = g.uni([0, 0, 0, 0]);
  },
  resize(w, h) { if (this.em) this.em.destroy(); this.em = this.g.tex(w / 8, h / 8); },
  analyze(f) {
    const g = this.g, A = f.A; const lamps = !!mod('relight').settings.lamps; g.write(this.lo, [+lamps, 0, 0, 0]); g.run(f.enc, this.p.emit, this.em, [g.sampLin, f.src, A.mask, this.lo]);
    g.write(this.o, [Dp.reset ? 1 : 0, 0, 0, 0]);
    g.dispatch(f.enc, this.p.grid, [g.sampLin, this.em, A.depth, this.gr, A.statBuf, f.F, this.o], GX, GY); g.dispatch(f.enc, this.p.top, [this.gr, this.top], 1);
    UDAR.shared.emit = this.em; UDAR.shared.top = this.top;
    // «есть чем светить»: без источников фишки не рисуют; порог с запасом против дребезга
    // огонь признаёт судья из phys.js: по одной маске за пламя сходили въезжающее окно, жёлтая краска и закат
    if (f.cut) A.phys = null;
    const judge = ['phys-fire', 'phys-sparks'].some((id) => { const m = mod(id); return m && m._ready && m.settings.on; });
    const q = A.stats, p = (judge ? (A.phys ? A.phys.fire : 0) : (q.fire || 0) * 1.5) + (lamps ? (q.light || 0) : 0); this.want = p > (this.want ? 0.0008 : 0.002); UDAR.shared.power = p;
    // и плавно: лампа у самого порога включала и гасила свет на стене целиком
    const st = f.dt / (this.want ? 0.6 : 0.2); this.on = f.cut ? +this.want : Math.max(0, Math.min(1, (this.on || 0) + (this.want ? st : -st))); UDAR.shared.lit = this.want || this.on > 0; UDAR.shared.litK = this.on * this.on * (3 - 2 * this.on);
  },
  destroy() { if (this.em) this.em.destroy(); this.em = null; this.gr.destroy(); this.top.destroy(); },
});

const mod = (id) => UDAR.mods.find((m) => m.id === id);
// ---------------------------------------------------------------------- Свет живёт в сцене
UDAR.register({
  id: 'relight', needs: ['depth', 'lights'], order: -20, group: 'Свет', title: 'Свет живёт в сцене', hint: 'Огонь и взрывы в кадре освещают лица, стены и предметы вокруг по глубине, с тенями',
  defaultOn: true, params: [{ key: 'lamps', type: 'bool', label: 'Светить и от ламп, окон и экранов', hint: 'Эксперимент: вокруг тёмных фигур бывает дымка.', def: false }, { key: 'amb', label: 'Контраст с тенью', min: 0, max: 100, step: 5, def: 50 }],
  init(ctx) { const g = this.g = ctx.gpu; this.ctx = ctx; this.pI = g.pass('освещённость', FS_IRR, 'rgba16float'); this.pB = g.pass('свет-гладко', FS_IBLUR, 'rgba16float'); this.pS = g.pass('свет-ровно', FS_ISTAB, 'rgba16float'); this.o = g.uni([1, 0, 0, 0]); this.bu = [g.uni([1, 0, 0, 0]), g.uni([0, 1, 0, 0])]; },
  resize(w, h) { this.free(); this.I = [0, 1, 2, 3].map(() => this.g.tex(w / 4, h / 4)); this.i = 2; this.new = true; },
  free() { if (this.I) this.I.forEach((t) => t.destroy()); this.I = null; },
  encode(f) {
    if (!UDAR.shared.lit) { this.new = true; return false; }
    const g = this.g, A = f.A, I = this.I;
    g.run(f.enc, this.pI, I[0], [g.sampLin, A.depth, A.luma, UDAR.shared.top, f.F]);
    g.run(f.enc, this.pB, I[1], [g.sampLin, I[0], A.depth, this.bu[0]]); g.run(f.enc, this.pB, I[0], [g.sampLin, I[1], A.depth, this.bu[1]]);
    g.write(this.o, [this.new || Dp.reset ? 1 : 0, 0, 0, 0]); this.new = false; this.i ^= 1; g.run(f.enc, this.pS, I[this.i], [g.sampLin, I[0], I[this.i ^ 1], A.flow, f.F, A.statBuf, this.o]);
    return true;
  },
  grade: {
    vec4: 1, edge: true, textures: { tIrr: () => { const m = mod('relight'); return m.I[m.i]; } },
    uniforms(f) { const m = UDAR.mods.find((x) => x.id === 'relight'); return [m.ctx.k, m.settings.amb / 100, UDAR.A.depthK * (0.12 + 0.88 * UDAR.A.depthOk) * UDAR.shared.litK, 0]; },
    wgsl: /* wgsl */ `
fn grade_relight(c: vec3f, p: Px) -> vec3f {
  let I = textureSampleLevel(tIrr, samp, p.uv, 0.0); let m = aMask(p.uv); let b = aBase(p.uv).rgb;
  let bl = luma(b); let q = st[7];
  // при дневном свете лампа ничего не добавляет к солнцу, вспышка добавляет
  // st[22]: процессор узнаёт о склейке на пару кадров позже, до этого карта глубины ещё от прошлой сцены
  let k = U_relight[0].x * U_relight[0].z * smoothstep(0.25, 0.40, st[22]) * mix(1.0 - 0.85 * smoothstep(0.30, 0.50, st[1]), 1.0, smoothstep(0.02, 0.15, q));
  // отражающая способность: цвет пикселя относительно света вокруг. В чёрном провале её не узнать, поэтому пол
  // свет вокруг не считаем больше, чем вчетверо ярче самой точки: рядом с пламенем в среднее попадало само пламя, и вокруг огня ложилась бурая кайма
  let bn = min(bl, luma(c) * 4.0 + 0.010);
  let refl = clamp((c + 0.0015) / (bn * 0.8 + luma(c) * 0.2 + 0.018), vec3f(0.0), vec3f(1.6));
  let src = max(m.r, max(m.g, m.b));
  // самое дальнее (небо, провал улицы) почти не отвечает на свет
  let E = I.rgb * 2.6 * k * mix(0.4, 1.0, smoothstep(0.0, 0.10, aDepth(p.uv).r));
  // в провале, где плёнка ничего не записала, светить не на что: иначе всплывают шум и квадраты сжатия
  let known = mix(0.06, 1.0, smoothstep(0.0025, 0.022, bl * 0.5 + luma(c) * 0.5));
  var add = refl * E * known / (1.0 + 0.55 * luma(E)) * (1.0 - src);
  // тёмное вплотную к яркому: это силуэт на фоне источника. Карта глубины грубее контура, и без этого рубашка светилась цветной каймой
  add *= 1.0 - smoothstep(1.5, 5.0, bl / (luma(c) + 0.004));
  // тёмный предмет остаётся тёмным относительно соседей: дым не превращается в кисель
  add /= 1.0 + luma(add) / (luma(c) * 2.0 + 0.0018);
  // остальная сцена уходит в тень: светлее становится только то, что повернулось к источнику
  let lit = clamp(luma(E) / (bn + 0.03) * 1.2, 0.0, 1.0);
  let pw = smoothstep(0.0006, 0.014, I.a);       // не доля «ламп» в маске: туда попадают субтитры, и серая сцена темнела от строки текста
  let shade = 1.0 - 0.55 * U_relight[0].y * min(k, 1.5) * pw * (1.0 - lit) * (1.0 - src) * (1.0 - 0.45 * m.a) * smoothstep(0.55, 0.30, st[1]);
  return c * shade + add;
}`,
  },
  destroy() { this.free(); },
});

// Опыт «дневной свет» (направление солнца по ковариации наклонов и яркости, множитель по нормалям с мягкой тенью) убран: чистым он не виден,
// а при заметной силе карта глубины даёт грязные ореолы у голов и пятна на лицах.
// ---------------------------------------------------------------------- Лучи в воздухе
// Свет рассеивается на дыму и пыли: шагаем от точки к четырём сильнейшим источникам по карте излучения; что стоит на пути, отбрасывает тень в воздухе.
// Чем дальше точка, тем больше перед ней светящегося воздуха, поэтому близкие фигуры остаются тёмными силуэтами
const FS_AIR = GEO + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var em: texture_2d<f32>;
@group(0) @binding(2) var depth: texture_2d<f32>;
@group(0) @binding(3) var<storage, read> top: array<Lt, ${NL + 1}>;
@group(0) @binding(4) var<uniform> f: F;
@group(0) @binding(5) var prev: texture_2d<f32>;
@group(0) @binding(6) var<storage, read> st: array<f32, 32>;
fn vn(p: vec2f) -> f32 { let i = floor(p); let q = fract(p); let u = q * q * (3.0 - 2.0 * q); return mix(mix(hash21(i), hash21(i + vec2f(1.0, 0.0)), u.x), mix(hash21(i + vec2f(0.0, 1.0)), hash21(i + vec2f(1.0, 1.0)), u.x), u.y); }
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let ar = f.vid.x / f.vid.y; let d = textureSampleLevel(depth, samp, v.uv, 0.0).r;
  let jit = fract(52.9829189 * fract(dot(v.pos.xy, vec2f(0.06711056, 0.00583715))));
  var s = vec3f(0.0);
  for (var i = 0; i < 4; i++) {
    let L = top[i]; if (L.c.a < 1e-5) { break; }
    let dir = L.p.xy - v.uv; let len = length(dir * vec2f(ar, 1.0));
    var a = vec3f(0.0); var tr = 1.0;
    for (var q = 0; q < 16; q++) {
      let u = v.uv + dir * (f32(q) + jit) / 16.0 * 1.06;
      let e = textureSampleLevel(em, samp, u, 0.0);
      // предмет ближе источника гасит луч
      tr *= 1.0 - 0.22 * smoothstep(0.06, 0.22, textureSampleLevel(depth, samp, u, 0.0).r - L.p.z) * (1.0 - e.a);
      a += e.rgb * tr;
    }
    s += a / 16.0 * exp(-len * 1.2) * min(1.0, 1.6 * sqrt(L.c.a) / (len + 0.03));    // малый огонёк не зальёт всё небо
  }
  // воздух неоднороден: медленные клубы
  let P = v.uv * vec2f(ar, 1.0) * 3.2; let t = f.t.x * 0.10;
  let n = vn(P + vec2f(t, -t * 0.6)) * 0.55 + vn(P * 2.3 + vec2f(-t * 1.4, t)) * 0.3 + vn(P * 5.1 + vec2f(t * 2.0, t)) * 0.15;
  s = s * (0.45 + 1.1 * n) * mix(1.0, 0.22, smoothstep(0.15, 0.85, d));
  // дым не загорается за кадр: без вспышки свет в воздухе нарастает и тает плавно
  let k = select(1.0 - exp(-f.t.y / mix(0.40, 0.05, smoothstep(0.01, 0.06, st[7]))), 1.0, max(st[0], f.k.y) > 0.5);
  return vec4f(mix(textureSampleLevel(prev, samp, v.uv, 0.0).rgb, s, k), 1.0);
}`;
UDAR.register({
  id: 'air', needs: ['depth', 'lights'], order: -15, group: 'Свет', title: 'Лучи в воздухе', hint: 'Свет огня виден в дыму и пыли, близкие фигуры режут его тенями',
  defaultOn: true, params: [],
  init(ctx) { const g = this.g = ctx.gpu; this.ctx = ctx; this.p = g.pass('воздух', FS_AIR, 'rgba16float'); this.b = g.pass('воздух-гладко', FS_IBLUR, 'rgba16float'); this.bu = [g.uni([1, 0, 0, 0]), g.uni([0, 1, 0, 0])]; },
  resize(w, h) { this.free(); this.T = [0, 1, 2].map(() => this.g.tex(w / 6, h / 6)); },
  free() { if (this.T) this.T.forEach((t) => t.destroy()); this.T = null; },
  encode(f) {
    if (!UDAR.shared.lit) return false;
    const g = this.g, T = this.T, A = f.A;
    g.run(f.enc, this.p, T[0], [g.sampLin, UDAR.shared.emit, A.depth, UDAR.shared.top, f.F, T[2], A.statBuf]);
    g.run(f.enc, this.b, T[1], [g.sampLin, T[0], A.depth, this.bu[0]]); g.run(f.enc, this.b, T[2], [g.sampLin, T[1], A.depth, this.bu[1]]);
    return true;
  },
  grade: {
    vec4: 1, textures: { tAir: () => mod('air').T[2] }, uniforms: () => [mod('air').ctx.k * UDAR.A.depthK * UDAR.shared.litK, 0, 0, 0],
    wgsl: /* wgsl */ `
fn grade_air(c: vec3f, p: Px) -> vec3f {
  var a = textureSampleLevel(tAir, samp, p.uv, 0.0).rgb * 0.14 * U_air[0].x * smoothstep(0.25, 0.40, st[22]) * mix(1.0, 0.25, smoothstep(0.28, 0.50, st[1]));
  let l = luma(a); a = mix(vec3f(l), a, 1.35);                     // дымка держит цвет источника, а не сереет
  let m = aMask(p.uv);
  // потолок: воздух светится, но не заливает кадр молоком; сам источник не трогаем
  // потолок зависит от света вокруг точки: у лампы дымка видна, а чёрное вдали от неё остаётся чёрным (общий потолок давал рыжую пелену на весь кадр)
  let cap = min(0.0003 + 0.06 * luma(aBase(p.uv).rgb), 0.024) * mix(1.0, 0.35, smoothstep(0.03, 0.20, st[6] + st[7]));   // большой огонь светит сам, дымка вокруг него только мутит
  a = max(a, vec3f(0.0)) / (1.0 + l / cap) * (1.0 - max(m.r, max(m.g, m.b)));
  return c + a * (1.0 - clamp(luma(c), 0.0, 1.0));
}`,
  },
  destroy() { this.free(); },
});

// ---------------------------------------------------------------------- За раму
// 1) Опыт, выключен: близкие предметы, уходящие за край фильма, продолжают лететь по чёрной полосе (кадр едет наружу по потоку и тает).
// 2) Раздвоенная глубина: когда у верхнего или нижнего края стоит близкий предмет, полосы заходят на фильм на несколько процентов, а предмет остаётся поверх них.
// 3) Источники у края освещают полосы.
const EXT = 1.5;
const FS_OUT = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var prevOut: texture_2d<f32>;
@group(0) @binding(2) var film: texture_2d<f32>;
@group(0) @binding(3) var flow: texture_2d<f32>;
@group(0) @binding(4) var depth: texture_2d<f32>;
@group(0) @binding(5) var<uniform> f: F;
@group(0) @binding(6) var<storage, read> st: array<f32, 32>;
@group(0) @binding(7) var mask: texture_2d<f32>;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let s = (v.uv - 0.5) * ${EXT} + 0.5;                                    // координаты полезной части кадра
  if ((all(s > vec2f(0.0)) && all(s < vec2f(1.0))) || max(st[0], f.k.y) > 0.5) { return vec4f(0.0); }
  let e = clamp(s, vec2f(0.012, 0.02), vec2f(0.988, 0.98)); let eu = f.cont.xy + e * f.cont.zw;
  var fl = vec4f(0.0); var d = 0.0; var hot = 0.0; var f2 = vec2f(0.0);
  for (var i = -4; i <= 4; i++) { let u = eu + select(vec2f(f32(i) * 0.012, 0.0), vec2f(0.0, f32(i) * 0.02), s.y > 0.0 && s.y < 1.0); let w = textureSampleLevel(flow, samp, u, 0.0); fl += w; f2 += w.xy * w.xy; d += textureSampleLevel(depth, samp, u, 0.0).r; let m = textureSampleLevel(mask, samp, u, 0.0); hot = max(hot, max(m.r, max(m.g, m.b))); }
  fl /= 9.0; d /= 9.0; f2 = f2 / 9.0 - fl.xy * fl.xy;
  // продолжаем только твёрдое: поток у края ровный и надёжный. Огнём и дымом за рамой занимается физика, их обрывки смотрелись дёшево
  let solid = smoothstep(0.45, 0.75, fl.z) * (1.0 - smoothstep(0.15, 0.5, hot)) * (1.0 - smoothstep(0.3, 1.2, sqrt(max(f2.x + f2.y, 0.0)) / (1.0 + 0.3 * length(fl.xy))));
  let q = s + fl.xy * smoothstep(0.15, 0.5, fl.z) * f.vid.zw / f.cont.zw;
  if (all(q > vec2f(0.0)) && all(q < vec2f(1.0))) {
    let c = textureSampleLevel(film, samp, f.cont.xy + clamp(q, vec2f(0.004), vec2f(0.996)) * f.cont.zw, 0.0).rgb;
    let a = smoothstep(0.62, 0.76, d) * solid;
    return vec4f(c * a, a);
  }
  return textureSampleLevel(prevOut, samp, (q - 0.5) / ${EXT} + 0.5, 0.0) * exp(-f.t.y / 0.32);
}`;
// сколько близкого у верхнего/нижнего края: [верх, низ]
const CS_EDGE = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var depth: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> e: array<f32, 4>;
@group(0) @binding(3) var<storage, read> st: array<f32, 32>;
@group(0) @binding(4) var<uniform> f: F;
@compute @workgroup_size(1) fn cs() {
  let cut = max(st[0], f.k.y) > 0.5;
  for (var k = 0; k < 2; k++) {
    var near = 0.0; var far = 0.0; var turns = 0.0; var last = -1.0; var touch = 0.0;
    for (var i = 0; i < 48; i++) { for (var j = 0; j < 3; j++) {
      let y = 0.02 + 0.03 * f32(j); let d = textureSampleLevel(depth, samp, f.cont.xy + vec2f((f32(i) + 0.5) / 48.0, select(y, 1.0 - y, k == 1)) * f.cont.zw, 0.0).r;
      let n1 = smoothstep(0.62, 0.78, d); if (j == 0) { if (last >= 0.0) { turns += abs(n1 - last); } last = n1; }
      if (j == 0) { touch += smoothstep(0.60, 0.72, textureSampleLevel(depth, samp, f.cont.xy + vec2f((f32(i) + 0.5) / 48.0, select(0.004, 0.996, k == 1)) * f.cont.zw, 0.0).r) / 48.0; }
      near += smoothstep(0.68, 0.78, d) / 144.0; far += (1.0 - smoothstep(0.35, 0.5, d)) / 144.0;
    } }
    // один-два крупных предмета, а не решётка: у перил и ног полоса выходила рваной
    // и только если предмет не разрезан краем фильма: срез лампы над полосой выглядел ступенькой
    let want = (1.0 - smoothstep(0.01, 0.04, touch)) * (1.0 - smoothstep(2.6, 3.6, turns)) * smoothstep(0.05, 0.14, near) * smoothstep(0.22, 0.40, far) * (1.0 - smoothstep(10.0, 24.0, length(vec2f(st[10], st[11]))));
    let g = 1.0 - exp(-f.t.y / select(0.5, 0.25, want > e[k]));
    e[k] = select(e[k] + (want - e[k]) * g, 0.0, cut);
  }
}`;
const FS_OUTD = GEO + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var outT: texture_2d<f32>;
@group(0) @binding(2) var<uniform> f: F;
@group(0) @binding(3) var<uniform> o: vec4f;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let s = ((v.uv - f.view.xy) / f.view.zw - f.cont.xy) / f.cont.zw;
  if (all(s >= vec2f(0.0)) && all(s <= vec2f(1.0))) { discard; }
  let u = (s - 0.5) / ${EXT} + 0.5; if (any(u < vec2f(0.0)) || any(u > vec2f(1.0))) { discard; }
  let far = max(max(-s.y, s.y - 1.0), max(-s.x, s.x - 1.0) * 1.4);
  return textureSampleLevel(outT, samp, u, 0.0) * (1.0 - smoothstep(0.01, 0.15, far)) * min(o.x, 1.0);
}`;
const FS_OUTL = GEO + /* wgsl */ `
@group(0) @binding(0) var<storage, read> top: array<Lt, ${NL + 1}>;
@group(0) @binding(1) var<uniform> f: F;
@group(0) @binding(2) var<uniform> o: vec4f;
@group(0) @binding(3) var edge: texture_2d<f32>;
@group(0) @binding(4) var samp: sampler;
@group(0) @binding(5) var base: texture_2d<f32>;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let q = (v.uv - f.view.xy) / f.view.zw; let s = (q - f.cont.xy) / f.cont.zw; let ea = textureLoad(edge, vec2i(0, 0), 0).r * o.y; let eb = 1.0 - textureLoad(edge, vec2i(1, 0), 0).r * o.y;
  // рисуем с запасом внутрь фильма, ровно по границе обрезает итог: слой мелкий, и без запаса у края лежала тёмная линия
  if (all(s > vec2f(0.03, ea + 0.05)) && all(s < vec2f(0.97, eb - 0.05))) { discard; }
  let ar = f.vid.x / f.vid.y; var c = vec3f(0.0);
  for (var i = 0; i < 10; i++) { let L = top[i]; if (L.c.a < 1e-6) { break; } let r = (q - L.p.xy) * vec2f(ar, 1.0); let h = 0.10; let r2 = dot(r, r) + h * h; c += L.c.rgb * h / (r2 * sqrt(r2)); }
  c *= 0.055 * o.x; let lc = luma(c);
  // у самой границы полоса продолжает край фильма (его размытый цвет), дальше остаётся свет источника: ровная заливка читалась полосой другого цвета
  let e = vec2f(clamp(s.x, 0.0, 1.0), clamp(s.y, ea, eb)); let far = length((s - e) * vec2f(ar, 1.0) * f.cont.w); let wd = 0.012 + 0.55 * far;
  let inn = vec2f(clamp(e.x, 0.01, 0.99), clamp(e.y, ea + 0.018, eb - 0.018));
  var b = vec3f(0.0); var n = 0.0;
  for (var i = -5; i <= 5; i++) { let t = f32(i) / 5.0; let k = exp(-2.5 * t * t); let off = select(vec2f(0.0, t * wd), vec2f(t * wd / ar, 0.0), s.x >= 0.0 && s.x <= 1.0); b += textureSampleLevel(base, samp, f.cont.xy + clamp(inn + off, vec2f(0.005), vec2f(0.995)) * f.cont.zw, 0.0).rgb * k; n += k; }
  b /= n;
  let m = lc / (lc + 0.045);
  var g = mix(b, c / max(lc, 1e-5) * luma(b), smoothstep(0.0, 0.16, far) * 0.6) * m * exp(-far / 0.13) * 0.42;
  g.g *= 1.0 - 0.26 * clamp((g.r - g.b) / max(g.r, 1e-5) * 1.6, 0.0, 1.0);     // тёмно-жёлтый глаз видит оливковым, поэтому тёплое уводим в янтарь
  return vec4f(max(mix(vec3f(luma(g)), g, 1.45), vec3f(0.0)), 0.0);    // тусклее и сочнее края: матовая рама, а не продолжение экрана
}`;
UDAR.register({
  // после всей обработки кадра: иначе «Кино» усиливает детали под полосой, и из чёрного лезет крупа
  id: 'frame', needs: ['depth', 'lights'], order: 50, group: 'Свет', title: 'Выход за раму', hint: 'Огонь освещает чёрные полосы. По желанию полосы заходят на фильм, а близкие предметы остаются поверх них',
  defaultOn: true, params: [{ key: 'inset', label: 'Полосы заходят на фильм, % высоты', min: 0, max: 10, step: 1, def: 0 }, { key: 'always', type: 'bool', label: 'И без чёрных полос', def: false }, { key: 'fly', type: 'bool', label: 'Вылет за край', hint: 'Эксперимент: при резком движении рвётся.', def: false }],
  init(ctx) {
    const g = this.g = ctx.gpu; this.ctx = ctx;
    this.p = { out: g.pass('вылет', FS_OUT, 'rgba16float'), edge: g.compute('край', CS_EDGE), draw: g.pass('вылет-показ', FS_OUTD, [UDAR.target('sharp')]), light: g.pass('свет-на-полосы', FS_OUTL, [UDAR.target('glow')]) };
    this.u = g.uni([1, 0, 0, 0]); this.e = g.buf(16, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC);
    this.eT = g.tex(2, 1); this.pe = g.pass('край-текстура', '@group(0) @binding(0) var<storage, read> e: array<f32, 4>;\n@fragment fn fs(v: VO) -> @location(0) vec4f { return vec4f(e[i32(v.pos.x)]); }', 'rgba16float');
  },
  resize(w, h) { this.free(); this.T = [this.g.tex(w * 0.75, h * 0.75), this.g.tex(w * 0.75, h * 0.75)]; this.i = 0; },
  free() { if (this.T) this.T.forEach((t) => t.destroy()); this.T = null; },
  // полосы есть, если фильм занимает не всю высоту или ширину плеера
  bars(f) { const y = f.view[3] * f.cont[3], x = f.view[2] * f.cont[2]; return y < 0.94 ? 1 : x < 0.94 ? 2 : 0; },
  encode(f) {
    const g = this.g, P = this.p, A = f.A, b = this.bars(f); this.has = b;
    if (!b && !this.settings.always) return false;
    if (!UDAR.shared.lit && !this.settings.inset && !this.settings.fly) return false;      // рисовать нечего: геометрия полос по умолчанию не меняется
    g.write(this.u, [this.ctx.k * (UDAR.shared.litK || 0), UDAR.A.depthK > 0.8 ? this.settings.inset / 100 : 0, 0, 0]);
    g.dispatch(f.enc, P.edge, [g.sampLin, A.depth, this.e, A.statBuf, f.F], 1); g.run(f.enc, this.pe, this.eT, [this.e]);
    if (b) {
      if (this.settings.fly) { this.i ^= 1; g.run(f.enc, P.out, this.T[this.i], [g.sampLin, this.T[this.i ^ 1], f.srcFullPrev || f.srcFull, A.flow, A.depth, f.F, A.statBuf, A.mask]);
      f.out.run('sharp', P.draw, [g.sampLin, this.T[this.i], f.F, this.u]); }
      if (UDAR.shared.lit) f.out.run('glow', P.light, [UDAR.shared.top, f.F, this.u, this.eT, g.sampLin, A.base]);
    }
    return true;
  },
  grade: {
    vec4: 1, textures: { tEdge: () => mod('frame').eT }, uniforms: () => { const m = mod('frame'); return [m.settings.inset / 100, UDAR.A.depthK > 0.8 ? 1 : 0, 0, 0]; },
    wgsl: /* wgsl */ `
fn grade_frame(c: vec3f, p: Px) -> vec3f {
  let y = (p.uv.y - f.cont.y) / f.cont.w; let H = U_frame[0].x * U_frame[0].y;
  let a = H * textureLoad(tEdge, vec2i(0, 0), 0).r; let b = H * textureLoad(tEdge, vec2i(1, 0), 0).r;
  let px = 1.2 / (f.vid.y * f.cont.w);
  let bar = max(1.0 - smoothstep(a - px, a + px, y), smoothstep(1.0 - b - px, 1.0 - b + px, y)) * step(0.0005, max(a, b));
  // тень предмета на полосе: приподнимает его над рамой
  let d = aDepth(p.uv).r; let near = smoothstep(0.66, 0.74, d) * smoothstep(0.018, 0.050, luma(aBase(p.uv).rgb));    // тёмный край (виньетка, прицел) над полосой не держим: выходила ступенька
  return c * (1.0 - bar * (1.0 - near)) + textureSampleLevel(tGlow, samp, p.cuv, 0.0).rgb * bar * (1.0 - near);
}`,
  },
  destroy() { this.free(); this.e.destroy(); },
});
if (window.__UDAR_TEST__) UDAR.shared0 = { net, loadWeights, Dp };
UDAR.register({
  id: 'dbg-depth', needs: ['depth'], hidden: true, title: 'Отладка: глубина', group: 'Отладка', defaultOn: false, params: [], noStrength: true,
  grade: { vec4: 1, fn: 'grade_dd', wgsl: `fn grade_dd(c: vec3f, p: Px) -> vec3f { return toLin(vec3f(aDepth(p.uv).r)); }`, uniforms: () => [0, 0, 0, 0] }, encode() { return true; },
});
UDAR.register({
  id: 'dbg-mask', hidden: true, title: 'Отладка: маски', group: 'Отладка', defaultOn: false, params: [], noStrength: true,
  grade: { vec4: 1, wgsl: `fn grade_dbg_mask(c: vec3f, p: Px) -> vec3f { let m = aMask(p.uv); let g = vec3f(luma(c)) * 0.3;
    return g + vec3f(1.0, 0.1, 0.0) * m.r + vec3f(0.0, 1.0, 0.2) * m.g + vec3f(0.0, 0.3, 1.0) * m.b + vec3f(0.3, 0.0, 0.3) * m.a * 0.6; }`, uniforms: () => [0, 0, 0, 0] },
  encode() { return true; },
});
