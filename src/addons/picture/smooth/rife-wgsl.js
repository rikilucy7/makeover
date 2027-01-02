//! RIFE 4.25 и RIFE-Next на WGSL: генераторы свёрток и сборка сети
  // ----- RIFE на WebGPU (WGSL): генераторы свёрток (сверено с PyTorch). Одна пара кадров, t = ½ -----
  // Сети: RIFE 4.25 (hzwer/Practical-RIFE, MIT) и RIFE-Next (playeriv65/RIFE-Next, MIT, Copyright (c) 2026 playeriv65: та же основа, дообучена). Устройство слоёв общее, различия в arch:
  // img = каналов картинки (3 цвет, 1 яркость), scales и chans = сетка и ширина блоков, half = признаки вдвое меньше картинки
  // Тензоры лежат по каналам: группа из четырёх каналов c, пиксель p → [(n·C + c)·P + p], n = номер кадра (только в Head)
  const RIFE = (() => {
  const u = (v) => (v >>> 0) + 'u';
  const OCB = 2;                       // групп выходных каналов на поток
  const groupOf = (w) => (w >= 8 ? 8 : 4);

  // ---------------------------------------------------------------- свёртка 3x3 с PReLU; res: прибавить вход в той же точке
  function genConv(s, hdr) {
    const NG = Math.ceil(s.cout4 / OCB), S = s.stride, T = groupOf(s.OW), IP = s.WIN * s.HIN, OP = s.OW * s.OH;
    let src = hdr + '@group(0) @binding(0) var<storage, read> wts: array<vec4<T>>;\n';
    src += '@group(0) @binding(1) var<storage, read> in0: array<vec4<T>>;\n';
    src += '@group(0) @binding(4) var<storage, read_write> oa: array<vec4<T>>;\n';
    src += `const OW=${u(s.OW)}; const OH=${u(s.OH)}; const WIN=${u(s.WIN)}; const HIN=${u(s.HIN)}; const CIN4=${u(s.cin4)}; const COUT4=${u(s.cout4)};\n`;
    src += `@compute @workgroup_size(${T},${T},1)\nfn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {\n`;
    src += `  let ox = gid.x; let oy = gid.y;\n  if (ox >= OW || oy >= OH) { return; }\n  let n = wid.z / ${u(NG)};\n  let gs = (wid.z % ${u(NG)}) * ${u(OCB)};\n`;
    src += `  let iyb = i32(oy) * ${S} - 1; let ixb = i32(ox) * ${S} - 1;\n`;
    // патч входа 3x3
    for (let r = 0; r < 3; r++) src += `  let iy${r} = iyb + ${r}; let vy${r} = iy${r} >= 0 && iy${r} < i32(HIN);\n`;
    for (let c = 0; c < 3; c++) src += `  let ix${c} = ixb + ${c}; let vx${c} = ix${c} >= 0 && ix${c} < i32(WIN);\n`;
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++)
      src += `  let v${r}_${c} = vy${r} && vx${c}; let p${r}_${c} = select(0u, u32(iy${r}) * WIN + u32(ix${c}), v${r}_${c});\n`;
    for (let b = 0; b < OCB; b++)
      src += `  let g${b} = min(gs + ${b}u, COUT4 - 1u);\n  let wb${b} = (g${b} * CIN4) * 36u + ${u(s.wo)};\n  var acc${b} = vec4<A>(0.0);\n`;
    src += '  for (var j = 0u; j < CIN4; j = j + 1u) {\n';
    for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++)
      src += `    let x${r}_${c} = vec4<A>(select(vec4<T>(0.0), in0[(n * CIN4 + j) * ${u(IP)} + p${r}_${c}], v${r}_${c}));\n`;
    for (let b = 0; b < OCB; b++) src += `    let wj${b} = wb${b} + j * 36u;\n`;
    for (let ky = 0; ky < 3; ky++) for (let kx = 0; kx < 3; kx++) for (let b = 0; b < OCB; b++) for (let c = 0; c < 4; c++)
      src += `    acc${b} = fma(vec4<A>(x${ky}_${kx}.${'xyzw'[c]}), vec4<A>(wts[wj${b} + ${(ky * 3 + kx) * 4 + c}u]), acc${b});\n`;
    src += '  }\n';
    for (let b = 0; b < OCB; b++) {
      src += `  { let gg = gs + ${b}u;\n    if (gg < COUT4) {\n      let pix = oy * OW + ox;\n      var v = acc${b} + vec4<A>(wts[${u(s.bo)} + gg]);\n`;
      if (s.res) src += `      v = v + vec4<A>(in0[(n * COUT4 + gg) * ${u(OP)} + pix]);\n`;
      src += `      v = select(v * vec4<A>(wts[${u(s.ao)} + gg]), v, v > vec4<A>(0.0));\n      oa[(n * COUT4 + gg) * ${u(OP)} + pix] = vec4<T>(v);\n    }\n  }\n`;
    }
    src += '}\n';
    return { src, grid: [Math.ceil(s.OW / T), Math.ceil(s.OH / T), s.nb * NG] };
  }

  // ---------------------------------------------------------------- ConvTranspose2d 4x4 stride 2 pad 1 (фазовая форма)
  const DYT = [[-1, 0], [0, 1]];
  function genConvT(s, hdr) {
    const NG = Math.ceil(s.cout4 / OCB), T = groupOf(s.WIN), IP = s.WIN * s.HIN;
    let src = hdr + '@group(0) @binding(0) var<storage, read> wts: array<vec4<T>>;\n';
    src += '@group(0) @binding(1) var<storage, read> in0: array<vec4<T>>;\n';
    src += '@group(0) @binding(4) var<storage, read_write> oa: array<vec4<T>>;\n';
    src += `const WIN=${u(s.WIN)}; const HIN=${u(s.HIN)}; const CIN4=${u(s.cin4)}; const COUT4=${u(s.cout4)}; const OWD=${u(s.WIN * 2)};\n`;
    src += `@compute @workgroup_size(${T},${T},1)\nfn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {\n`;
    src += `  let mx = gid.x; let my = gid.y;\n  if (mx >= WIN || my >= HIN) { return; }\n  let n = wid.z / ${u(NG)};\n  let gs = (wid.z % ${u(NG)}) * ${u(OCB)};\n`;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const k = `${dy + 1}${dx + 1}`;
      src += `  let yy${k} = i32(my) + (${dy}); let xx${k} = i32(mx) + (${dx});\n`;
      src += `  let v${k} = yy${k} >= 0 && yy${k} < i32(HIN) && xx${k} >= 0 && xx${k} < i32(WIN);\n`;
      src += `  let p${k} = select(0u, u32(yy${k}) * WIN + u32(xx${k}), v${k});\n`;
    }
    for (let b = 0; b < OCB; b++) {
      src += `  let g${b} = min(gs + ${b}u, COUT4 - 1u);\n  let wb${b} = (g${b} * CIN4) * 64u + ${u(s.wo)};\n`;
      for (let ph = 0; ph < 4; ph++) src += `  var a${ph}_${b} = vec4<A>(0.0);\n`;
    }
    src += '  for (var j = 0u; j < CIN4; j = j + 1u) {\n';
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const k = `${dy + 1}${dx + 1}`;
      src += `    let x${k} = vec4<A>(select(vec4<T>(0.0), in0[(n * CIN4 + j) * ${u(IP)} + p${k}], v${k}));\n`;
    }
    for (let b = 0; b < OCB; b++) src += `    let wj${b} = wb${b} + j * 64u;\n`;
    for (let py = 0; py < 2; py++) for (let px = 0; px < 2; px++) for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) {
      const dy = DYT[py][sy], dx = DYT[px][sx], k = `${dy + 1}${dx + 1}`, tap = ((py * 2 + px) * 2 + sy) * 2 + sx;
      for (let b = 0; b < OCB; b++) for (let c = 0; c < 4; c++)
        src += `    a${py * 2 + px}_${b} = fma(vec4<A>(x${k}.${'xyzw'[c]}), vec4<A>(wts[wj${b} + ${tap * 4 + c}u]), a${py * 2 + px}_${b});\n`;
    }
    src += '  }\n';
    for (let b = 0; b < OCB; b++) {
      src += `  { let gg = gs + ${b}u;\n    if (gg < COUT4) {\n      let bias = vec4<A>(wts[${u(s.bo)} + gg]);\n`;
      for (let ph = 0; ph < 4; ph++)
        src += `      oa[(n * COUT4 + gg) * ${u(4 * IP)} + (my * 2u + ${ph >> 1}u) * OWD + mx * 2u + ${ph & 1}u] = vec4<T>(a${ph}_${b} + bias);\n`;
      src += '    }\n  }\n';
    }
    src += '}\n';
    return { src, grid: [Math.ceil(s.WIN / T), Math.ceil(s.HIN / T), s.nb * NG] };
  }

  // четыре соседа для bilinear (align_corners=False); при масштабе 1 берётся сама точка
  const corners = (S) => (S === 1 ? [['y0', 'x0', '1.0']]
    : [['y0', 'x0', '(1.0 - ly) * (1.0 - lx)'], ['y0', 'x1', '(1.0 - ly) * lx'], ['y1', 'x0', 'ly * (1.0 - lx)'], ['y1', 'x1', 'ly * lx']]);

  // ---- вход блока: warp на полном разрешении (PH x PW), затем resize 1/S; первый блок без потока и маски
  // порядок каналов: w0 w1 f0(4) f1(4) t [mask feat(8) flow(4)/S]
  function genPrep(s, hdr) {
    const P = s.PW * s.PH, S = s.S, OP = s.OW * s.OH, k = s.half ? 2 : 1, FW = s.PW / k, FH = s.PH / k;
    const sample = (name, buf, w, h) => `fn ${name}(fr: u32, px: f32, py: f32) -> vec4<f32> {
  let cx = clamp(px, 0.0, ${(w - 1).toFixed(1)}); let cy = clamp(py, 0.0, ${(h - 1).toFixed(1)});
  let x0f = floor(cx); let y0f = floor(cy); let wx = cx - x0f; let wy = cy - y0f;
  let x0 = u32(x0f); let y0 = u32(y0f); let x1 = min(x0 + 1u, ${u(w - 1)}); let y1 = min(y0 + 1u, ${u(h - 1)});
  let b = fr * ${u(w * h)};
  return mix(mix(vec4<f32>(${buf}[b + y0 * ${u(w)} + x0]), vec4<f32>(${buf}[b + y0 * ${u(w)} + x1]), wx), mix(vec4<f32>(${buf}[b + y1 * ${u(w)} + x0]), vec4<f32>(${buf}[b + y1 * ${u(w)} + x1]), wx), wy);
}\n`;
    const four = (v) => [...'xyzw'].map((c) => `${v}.${c}`);
    const img = s.img === 3 ? ['w0.x', 'w0.y', 'w0.z', 'w1.x', 'w1.y', 'w1.z'] : ['w0.x', 'w1.x'];
    const list = [...img, ...four('e0'), ...four('e1'), '0.5'];
    if (!s.first) list.push('m0.x', 'm0.y', 'm0.z', 'm0.w', ...four('m1'), 'm2.x', ...four('fl').map((c) => `${c} * ${(1 / S).toFixed(8)}`));
    const groups = [];
    for (let i = 0; i < list.length; i += 4) groups.push(`vec4<f32>(${[0, 1, 2, 3].map((c) => list[i + c] || '0.0').join(', ')})`);
    // точка картинки → точка признаков
    const at = (v) => (s.half ? `(${v}) * 0.5 - 0.25` : v);
    let src = hdr + `@group(0) @binding(1) var<storage, read> img: array<vec4<T>>;
@group(0) @binding(2) var<storage, read> hf: array<vec4<T>>;
${s.first ? '' : `@group(0) @binding(3) var<storage, read> flw: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read> mf: array<vec4<T>>;
`}@group(0) @binding(4) var<storage, read_write> inb: array<vec4<T>>;
const PW=${u(s.PW)}; const PH=${u(s.PH)}; const P=${u(P)}; const OW=${u(s.OW)}; const OH=${u(s.OH)};
${sample('simg', 'img', s.PW, s.PH)}${sample('shf', 'hf', FW, FH)}@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let x = gid.x; let y = gid.y; if (x >= OW || y >= OH) { return; }
  let sy = max((f32(y) + 0.5) * ${S.toFixed(1)} - 0.5, 0.0); let sx = max((f32(x) + 0.5) * ${S.toFixed(1)} - 0.5, 0.0);
  let y0f = floor(sy); let x0f = floor(sx); let y0 = u32(y0f); let x0 = u32(x0f); let y1 = min(y0 + 1u, PH - 1u); let x1 = min(x0 + 1u, PW - 1u);
  let ly = sy - y0f; let lx = sx - x0f;
`;
    groups.forEach((_, g) => { src += `  var o${g} = vec4<f32>(0.0);\n`; });
    corners(S).forEach(([cy, cx, w]) => {
      src += `  {\n    let qy = ${cy}; let qx = ${cx}; let wgt = ${w}; let q = qy * PW + qx;
${s.first ? '    let fl = vec4<f32>(0.0);\n' : '    let fl = flw[q]; let m0 = vec4<f32>(mf[q * 3u]); let m1 = vec4<f32>(mf[q * 3u + 1u]); let m2 = vec4<f32>(mf[q * 3u + 2u]);\n'}    let fx = f32(qx); let fy = f32(qy);
    let w0 = simg(0u, fx + fl.x, fy + fl.y); let w1 = simg(1u, fx + fl.z, fy + fl.w);
    let e0 = shf(0u, ${at('fx + fl.x')}, ${at('fy + fl.y')}); let e1 = shf(1u, ${at('fx + fl.z')}, ${at('fy + fl.w')});
`;
      groups.forEach((v, g) => { src += `    o${g} = o${g} + wgt * ${v};\n`; });
      src += '  }\n';
    });
    src += '  let o = y * OW + x;\n';
    groups.forEach((_, g) => { src += `  inb[o + ${u(g * OP)}] = vec4<T>(o${g});\n`; });
    src += '}\n';
    return { src, grid: [Math.ceil(s.OW / 8), Math.ceil(s.OH / 8), 1] };
  }

  // ---- пост-обработка блока: PixelShuffle (раскладка группа=канал, 2x2 в компонентах), resize x S, flow*S, накопление.
  // out (только у последнего блока): другая сетка {W, H, PW} поверх той же картинки; накопленный поток читается из prev, выход в точках этой сетки
  function genPost(s, hdr) {
    const { S, out } = s, h0 = s.PH / S, w0 = s.PW / S, TP = (h0 / 2) * (w0 / 2);
    const W = out ? out.W : s.PW, H = out ? out.H : s.PH, stride = out ? out.PW : s.PW;
    const num = (v) => v.toFixed(8);
    let src = hdr + `@group(0) @binding(1) var<storage, read> tmp: array<vec4<T>>;
@group(0) @binding(2) var<storage, read_write> flw: array<vec4<f32>>;
${out ? '@group(0) @binding(3) var<storage, read> prev: array<vec4<f32>>;\n' : ''}@group(0) @binding(4) var<storage, read_write> mf: array<vec4<T>>;
const W=${u(W)}; const H=${u(H)}; const STRIDE=${u(stride)}; const H0=${u(h0)}; const W0=${u(w0)}; const WH=${u(w0 / 2)};
@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let x = gid.x; let y = gid.y; if (x >= W || y >= H) { return; }
`;
    for (let c = 0; c < 13; c++) src += `  var a${c} = 0.0;\n`;
    const same = S === 1 && !out;
    if (same) {
      src += '  let y0 = y; let x0 = x;\n';
    } else {
      src += `  let sy = max((f32(y) + 0.5) * ${num(h0 / H)} - 0.5, 0.0); let sx = max((f32(x) + 0.5) * ${num(w0 / W)} - 0.5, 0.0);
  let y0f = floor(sy); let x0f = floor(sx); let y0 = min(u32(y0f), H0 - 1u); let x0 = min(u32(x0f), W0 - 1u); let y1 = min(y0 + 1u, H0 - 1u); let x1 = min(x0 + 1u, W0 - 1u);
  let ly = sy - y0f; let lx = sx - x0f;
`;
    }
    (same ? corners(1) : corners(2)).forEach(([cy, cx, w]) => {
      src += `  {\n    let cy = ${cy}; let cx = ${cx}; let wgt = ${w}; let comp = (cy & 1u) * 2u + (cx & 1u);
    let base = (cy >> 1u) * WH + (cx >> 1u);\n`;
      for (let c = 0; c < 13; c++) src += `    a${c} = a${c} + wgt * f32(tmp[base + ${u(c * TP)}][comp]);\n`;
      src += '  }\n';
    });
    src += `  let q = y * STRIDE + x;
  var fl = vec4<f32>(a0, a1, a2, a3) * ${S.toFixed(1)};
`;
    if (out) {      // накопленный поток в той же точке картинки
      src += `  {
    let py = clamp((f32(y) + 0.5) * ${num(s.PH / H)} - 0.5, 0.0, ${(s.PH - 1).toFixed(1)}); let px = clamp((f32(x) + 0.5) * ${num(s.PW / W)} - 0.5, 0.0, ${(s.PW - 1).toFixed(1)});
    let b0 = u32(py); let a0x = u32(px); let b1 = min(b0 + 1u, ${u(s.PH - 1)}); let a1x = min(a0x + 1u, ${u(s.PW - 1)}); let ty = py - f32(b0); let tx = px - f32(a0x);
    let up = mix(mix(prev[b0 * ${u(s.PW)} + a0x], prev[b0 * ${u(s.PW)} + a1x], tx), mix(prev[b1 * ${u(s.PW)} + a0x], prev[b1 * ${u(s.PW)} + a1x], tx), ty);
    fl = (fl + up) * vec2<f32>(${num(W / s.PW)}, ${num(H / s.PH)}).xyxy;
  }
`;
    } else if (!s.first) src += '  fl = fl + flw[q];\n';
    src += `  flw[q] = fl;
  mf[q * 3u] = vec4<T>(vec4f(a4, a5, a6, a7));
  mf[q * 3u + 1u] = vec4<T>(vec4f(a8, a9, a10, a11));
  mf[q * 3u + 2u] = vec4<T>(vec4f(a12, 0.0, 0.0, 0.0));
}\n`;
    return { src, grid: [Math.ceil(W / 8), Math.ceil(H / 8), 1] };
  }

  // каналов на входе блока: картинки и признаки обоих кадров, t; дальше ещё маска, 8 признаков и поток
  const inputs = (arch, b) => 2 * arch.img + 9 + (b ? 13 : 0);

  // где в файле весов что лежит (в vec4): подряд по слоям, у слоя веса, смещение, наклон PReLU. Тот же порядок пишет tools/rife
  function layers(arch) {
    const list = {};
    let at = 0;
    const add = (name, cin4, cout4, taps = 36) => {
      const w = at, bo = w + cin4 * cout4 * taps, ao = bo + cout4;
      list[name] = { cin4, cout4, wo: w, bo, ao };
      at = ao + cout4;
    };
    add('h0', 1, 4); add('h1', 4, 4); add('h2', 4, 4); add('h3', 4, 1, arch.half ? 36 : 64);
    arch.chans.forEach((c, b) => {
      add(`b${b}a`, Math.ceil(inputs(arch, b) / 4), c / 8);
      add(`b${b}b`, c / 8, c / 4);
      for (let k = 0; k < 8; k++) add(`b${b}r${k}`, c / 4, c / 4);
      add(`b${b}t`, c / 4, 13, 64);
    });
    return { list, vec4: at };
  }

  // o: {f16, wbuf, arch, PW, PH (кратны 64, у RIFE-Next 128), out (сетка потока и маски, если не сетка сети), pipeCache}.
  // Вход B.img [кадр][PW·PH] vec4<T>, выход B.flw (поток в A и в B, в точках выхода) и B.mf. jobs: {pipe, bg, grid} по порядку; buffers: всё созданное здесь
  async function create(dev, o) {
    const { f16, wbuf, arch, PW, PH, out } = o, L = layers(arch).list, P = PW * PH;
    const hdr = (f16 ? 'enable f16;\n' : '') + `alias T = ${f16 ? 'f16' : 'f32'};\nalias A = T;\n`;
    const buffers = [], jobs = [];
    const mk = (n4, f32) => {
      const b = dev.createBuffer({ size: Math.max(16, n4 * (f32 || !f16 ? 16 : 8)), usage: GPUBufferUsage.STORAGE });
      buffers.push(b);
      return b;
    };
    const add = (g, bind) => jobs.push({ ...g, bind });
    const conv = (lay, s, inp, into) => add(genConv({ ...L[lay], nb: 1, ...s }, hdr), { 0: wbuf, 1: inp, 4: into });
    const convT = (lay, s, inp, into) => add(genConvT({ ...L[lay], nb: 1, ...s }, hdr), { 0: wbuf, 1: inp, 4: into });
    const OP = out ? out.PW * out.PH : P;
    const B = { img: mk(2 * P), flw: mk(OP, true), mf: mk(OP * 3) };
    const acc = out ? { flw: mk(P, true), mf: mk(P * 3) } : B;      // поток и маска между блоками
    // ---- Head: признаки обоих кадров
    const hx0 = mk(2 * P), hx1 = mk(2 * P), hf = mk(2 * P), half = { OW: PW / 2, OH: PH / 2, WIN: PW / 2, HIN: PH / 2, stride: 1, nb: 2 };
    conv('h0', { ...half, WIN: PW, HIN: PH, stride: 2 }, B.img, hx0);
    conv('h1', half, hx0, hx1);
    conv('h2', half, hx1, hx0);
    if (arch.half) conv('h3', half, hx0, hf);
    else convT('h3', { WIN: PW / 2, HIN: PH / 2, nb: 2 }, hx0, hf);
    // ---- блоки
    arch.chans.forEach((c, b) => {
      const S = arch.scales[b], h0 = PH / S, w0 = PW / S, h1 = h0 / 2, w1 = w0 / 2, h2 = h0 / 4, w2 = w0 / 4;
      const c4a = c / 8, c4b = c / 4, last = b === arch.chans.length - 1;
      const inb = mk(h0 * w0 * L[`b${b}a`].cin4), a1 = mk(h1 * w1 * c4a), a2 = mk(h2 * w2 * c4b), r0 = mk(h2 * w2 * c4b), r1 = mk(h2 * w2 * c4b), tmp = mk(h1 * w1 * 13);
      add(genPrep({ PW, PH, OW: w0, OH: h0, S, first: !b, img: arch.img, half: arch.half }, hdr),
        b ? { 1: B.img, 2: hf, 3: acc.flw, 5: acc.mf, 4: inb } : { 1: B.img, 2: hf, 4: inb });
      conv(`b${b}a`, { OW: w1, OH: h1, WIN: w0, HIN: h0, stride: 2 }, inb, a1);
      conv(`b${b}b`, { OW: w2, OH: h2, WIN: w1, HIN: h1, stride: 2 }, a1, a2);
      for (let k = 0; k < 8; k++)
        conv(`b${b}r${k}`, { OW: w2, OH: h2, WIN: w2, HIN: h2, stride: 1, res: true }, k === 0 ? a2 : k % 2 ? r0 : r1, k % 2 ? r1 : r0);
      convT(`b${b}t`, { WIN: w2, HIN: h2 }, r1, tmp);
      const post = genPost({ PW, PH, S, first: !b, out: last ? out : null }, hdr);
      add(post, last && out ? { 1: tmp, 2: B.flw, 3: acc.flw, 4: B.mf } : { 1: tmp, 2: acc.flw, 4: acc.mf });
    });
    const cache = o.pipeCache;
    for (const j of jobs) if (!cache.has(j.src)) cache.set(j.src, dev.createComputePipelineAsync({ layout: 'auto', compute: { module: dev.createShaderModule({ code: j.src }), entryPoint: 'main' } }));
    await Promise.all(jobs.map(async (j) => {
      j.pipe = await cache.get(j.src);
      j.bg = dev.createBindGroup({ layout: j.pipe.getBindGroupLayout(0), entries: Object.entries(j.bind).map(([b, buffer]) => ({ binding: +b, resource: { buffer } })) });
    }));
    return { B, jobs, buffers };
  }
    return { create, layers };
  })();
