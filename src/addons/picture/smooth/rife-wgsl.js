//! RIFE 4.25 на WGSL: генераторы свёрток и сборка сети
  // ----- RIFE 4.25 на WebGPU (WGSL): генераторы свёрток IFRNet/RIFE (сверено с PyTorch). Сеть (hzwer/Practical-RIFE, MIT): одна пара кадров, t = ½ -----
  // Тензоры лежат по каналам: группа из четырёх каналов c, пиксель p → [(n·C + c)·P + p], n = номер кадра (только в Head)
  const RIFE = (() => {
  const u = (v) => (v >>> 0) + 'u';
  const OCB = 2;                       // групп выходных каналов на поток
  const CHANNELS = [192, 128, 96, 64, 32], SCALES = [16, 8, 4, 2, 1];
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

  // ---- вход блока 0: resize 1/S [img0, img1, f0, f1, t = ½] -> 4 группы (15 каналов + 0)
  function genPrep0(s, hdr) {
    const P = s.PW * s.PH, OP = s.OW * s.OH;
    const mix4 = (buf, base) => `mix(mix(vec4<f32>(${buf}[${base} + i00]), vec4<f32>(${buf}[${base} + i01]), lx), mix(vec4<f32>(${buf}[${base} + i10]), vec4<f32>(${buf}[${base} + i11]), lx), ly)`;
    const src = hdr + `@group(0) @binding(1) var<storage, read> img: array<vec4<T>>;
@group(0) @binding(2) var<storage, read> hf: array<vec4<T>>;
@group(0) @binding(4) var<storage, read_write> inb: array<vec4<T>>;
const PW=${u(s.PW)}; const PH=${u(s.PH)}; const P=${u(P)}; const OW=${u(s.OW)}; const OH=${u(s.OH)};
@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let x = gid.x; let y = gid.y; if (x >= OW || y >= OH) { return; }
  let sy = max((f32(y) + 0.5) * ${s.S.toFixed(1)} - 0.5, 0.0); let sx = max((f32(x) + 0.5) * ${s.S.toFixed(1)} - 0.5, 0.0);
  let y0f = floor(sy); let x0f = floor(sx); let y0 = u32(y0f); let x0 = u32(x0f); let y1 = min(y0 + 1u, PH - 1u); let x1 = min(x0 + 1u, PW - 1u);
  let ly = sy - y0f; let lx = sx - x0f;
  let i00 = y0 * PW + x0; let i01 = y0 * PW + x1; let i10 = y1 * PW + x0; let i11 = y1 * PW + x1;
  let a0 = ${mix4('img', '0u')};
  let a1 = ${mix4('img', 'P')};
  let f0 = ${mix4('hf', '0u')};
  let f1 = ${mix4('hf', 'P')};
  let o = y * OW + x;
  inb[o] = vec4<T>(vec4<f32>(a0.x, a0.y, a0.z, a1.x));
  inb[o + ${u(OP)}] = vec4<T>(vec4<f32>(a1.y, a1.z, f0.x, f0.y));
  inb[o + ${u(2 * OP)}] = vec4<T>(vec4<f32>(f0.z, f0.w, f1.x, f1.y));
  inb[o + ${u(3 * OP)}] = vec4<T>(vec4<f32>(f1.z, f1.w, 0.5, 0.0));
}\n`;
    return { src, grid: [Math.ceil(s.OW / 8), Math.ceil(s.OH / 8), 1] };
  }

  // ---- вход блоков 1..4: warp на полном разрешении (PH x PW), затем resize 1/S; 7 групп = 28 каналов
  // порядок: w0(3) w1(3) wf0(4) wf1(4) t mask feat(8) flow(4)/S
  function genPrep(s, hdr) {
    const P = s.PW * s.PH, S = s.S, OP = s.OW * s.OH;
    const sample = (name, buf) => `fn ${name}(fr: u32, px: f32, py: f32) -> vec4<f32> {
  let cx = clamp(px, 0.0, f32(PW - 1u)); let cy = clamp(py, 0.0, f32(PH - 1u));
  let x0f = floor(cx); let y0f = floor(cy); let wx = cx - x0f; let wy = cy - y0f;
  let x0 = u32(x0f); let y0 = u32(y0f); let x1 = min(x0 + 1u, PW - 1u); let y1 = min(y0 + 1u, PH - 1u);
  let b = fr * P;
  return mix(mix(vec4<f32>(${buf}[b + y0 * PW + x0]), vec4<f32>(${buf}[b + y0 * PW + x1]), wx), mix(vec4<f32>(${buf}[b + y1 * PW + x0]), vec4<f32>(${buf}[b + y1 * PW + x1]), wx), wy);
}\n`;
    let src = hdr + `@group(0) @binding(1) var<storage, read> img: array<vec4<T>>;
@group(0) @binding(2) var<storage, read> hf: array<vec4<T>>;
@group(0) @binding(3) var<storage, read> flw: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read> mf: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read_write> inb: array<vec4<T>>;
const PW=${u(s.PW)}; const PH=${u(s.PH)}; const P=${u(P)}; const OW=${u(s.OW)}; const OH=${u(s.OH)};
${sample('simg', 'img')}${sample('shf', 'hf')}@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let x = gid.x; let y = gid.y; if (x >= OW || y >= OH) { return; }
  let sy = max((f32(y) + 0.5) * ${S.toFixed(1)} - 0.5, 0.0); let sx = max((f32(x) + 0.5) * ${S.toFixed(1)} - 0.5, 0.0);
  let y0f = floor(sy); let x0f = floor(sx); let y0 = u32(y0f); let x0 = u32(x0f); let y1 = min(y0 + 1u, PH - 1u); let x1 = min(x0 + 1u, PW - 1u);
  let ly = sy - y0f; let lx = sx - x0f;
`;
    for (let g = 0; g < 7; g++) src += `  var o${g} = vec4<f32>(0.0);\n`;
    corners(S).forEach(([cy, cx, w]) => {
      src += `  {\n    let qy = ${cy}; let qx = ${cx}; let wgt = ${w}; let q = qy * PW + qx;
    let fl = flw[q]; let m0 = mf[q * 3u]; let m1 = mf[q * 3u + 1u]; let m2 = mf[q * 3u + 2u];
    let fx = f32(qx); let fy = f32(qy);
    let w0 = simg(0u, fx + fl.x, fy + fl.y); let w1 = simg(1u, fx + fl.z, fy + fl.w);
    let e0 = shf(0u, fx + fl.x, fy + fl.y); let e1 = shf(1u, fx + fl.z, fy + fl.w);
    o0 = o0 + wgt * vec4<f32>(w0.x, w0.y, w0.z, w1.x);
    o1 = o1 + wgt * vec4<f32>(w1.y, w1.z, e0.x, e0.y);
    o2 = o2 + wgt * vec4<f32>(e0.z, e0.w, e1.x, e1.y);
    o3 = o3 + wgt * vec4<f32>(e1.z, e1.w, 0.5, m0.x);
    o4 = o4 + wgt * vec4<f32>(m0.y, m0.z, m0.w, m1.x);
    o5 = o5 + wgt * vec4<f32>(m1.y, m1.z, m1.w, m2.x);
    o6 = o6 + wgt * fl * ${(1 / S).toFixed(8)};
  }\n`;
    });
    src += '  let o = y * OW + x;\n';
    for (let g = 0; g < 7; g++) src += `  inb[o + ${u(g * OP)}] = vec4<T>(o${g});\n`;
    src += '}\n';
    return { src, grid: [Math.ceil(s.OW / 8), Math.ceil(s.OH / 8), 1] };
  }

  // ---- пост-обработка блока: PixelShuffle (раскладка группа=канал, 2x2 в компонентах), resize x S, flow*S, накопление
  function genPost(s, hdr) {
    const P = s.PW * s.PH, S = s.S, h0 = s.PH / S, w0 = s.PW / S, TP = (h0 / 2) * (w0 / 2);
    let src = hdr + `@group(0) @binding(1) var<storage, read> tmp: array<vec4<T>>;
@group(0) @binding(2) var<storage, read_write> flw: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read_write> mf: array<vec4<f32>>;
const PW=${u(s.PW)}; const PH=${u(s.PH)}; const H0=${u(h0)}; const W0=${u(w0)}; const WH=${u(w0 / 2)};
@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>) {
  let x = gid.x; let y = gid.y; if (x >= PW || y >= PH) { return; }
`;
    for (let c = 0; c < 13; c++) src += `  var a${c} = 0.0;\n`;
    if (S === 1) {
      src += '  let y0 = y; let x0 = x;\n';
    } else {
      src += `  let sy = max((f32(y) + 0.5) / ${S.toFixed(1)} - 0.5, 0.0); let sx = max((f32(x) + 0.5) / ${S.toFixed(1)} - 0.5, 0.0);
  let y0f = floor(sy); let x0f = floor(sx); let y0 = u32(y0f); let x0 = u32(x0f); let y1 = min(y0 + 1u, H0 - 1u); let x1 = min(x0 + 1u, W0 - 1u);
  let ly = sy - y0f; let lx = sx - x0f;
`;
    }
    corners(S).forEach(([cy, cx, w]) => {
      src += `  {\n    let cy = ${cy}; let cx = ${cx}; let wgt = ${w}; let comp = (cy & 1u) * 2u + (cx & 1u);
    let base = (cy >> 1u) * WH + (cx >> 1u);\n`;
      for (let c = 0; c < 13; c++) src += `    a${c} = a${c} + wgt * f32(tmp[base + ${u(c * TP)}][comp]);\n`;
      src += '  }\n';
    });
    src += `  let q = y * PW + x;
  var fl = vec4<f32>(a0, a1, a2, a3) * ${S.toFixed(1)};
${s.first ? '' : '  fl = fl + flw[q];\n'}  flw[q] = fl;
  mf[q * 3u] = vec4<f32>(a4, a5, a6, a7);
  mf[q * 3u + 1u] = vec4<f32>(a8, a9, a10, a11);
  mf[q * 3u + 2u] = vec4<f32>(a12, 0.0, 0.0, 0.0);
}\n`;
    return { src, grid: [Math.ceil(s.PW / 8), Math.ceil(s.PH / 8), 1] };
  }

  // o: {f16, wbuf, layout, PW, PH (кратны 64), pipeCache}. Вход B.img [кадр][PW·PH] vec4<T>, выход B.flw (поток в A и в B, в точках входа) и B.mf.
  // jobs: {pipe, bg, grid} по порядку; buffers: всё созданное здесь
  async function create(dev, o) {
    const { f16, wbuf, PW, PH } = o, L = o.layout.layers, P = PW * PH;
    const hdr = (f16 ? 'enable f16;\n' : '') + `alias T = ${f16 ? 'f16' : 'f32'};\nalias A = f32;\n`;
    const buffers = [], jobs = [];
    const mk = (n4, f32) => {
      const b = dev.createBuffer({ size: Math.max(16, n4 * (f32 || !f16 ? 16 : 8)), usage: GPUBufferUsage.STORAGE });
      buffers.push(b);
      return b;
    };
    const add = (g, bind) => jobs.push({ ...g, bind });
    const weights = (lay) => { const l = L[lay]; return { cin4: l.cin4, cout4: l.cout4, wo: l.w, bo: l.b, ao: l.a }; };
    const conv = (lay, s, inp, out) => add(genConv({ ...weights(lay), nb: 1, ...s }, hdr), { 0: wbuf, 1: inp, 4: out });
    const convT = (lay, s, inp, out) => add(genConvT({ ...weights(lay), nb: 1, ...s }, hdr), { 0: wbuf, 1: inp, 4: out });
    const B = { img: mk(2 * P), flw: mk(P, true), mf: mk(P * 3, true) };
    // ---- Head: признаки обоих кадров
    const hx0 = mk(2 * P), hx1 = mk(2 * P), hf = mk(2 * P), half = { OW: PW / 2, OH: PH / 2, WIN: PW / 2, HIN: PH / 2, stride: 1, nb: 2 };
    conv('h0', { ...half, WIN: PW, HIN: PH, stride: 2 }, B.img, hx0);
    conv('h1', half, hx0, hx1);
    conv('h2', half, hx1, hx0);
    convT('h3', { WIN: PW / 2, HIN: PH / 2, nb: 2 }, hx0, hf);
    // ---- блоки
    CHANNELS.forEach((c, b) => {
      const S = SCALES[b], h0 = PH / S, w0 = PW / S, h1 = h0 / 2, w1 = w0 / 2, h2 = h0 / 4, w2 = w0 / 4;
      const c4a = c / 8, c4b = c / 4;
      const inb = mk(h0 * w0 * (b ? 7 : 4)), a1 = mk(h1 * w1 * c4a), a2 = mk(h2 * w2 * c4b), r0 = mk(h2 * w2 * c4b), r1 = mk(h2 * w2 * c4b), tmp = mk(h1 * w1 * 13);
      const dim = { PW, PH, OW: w0, OH: h0, S };
      if (b) add(genPrep(dim, hdr), { 1: B.img, 2: hf, 3: B.flw, 5: B.mf, 4: inb });
      else add(genPrep0(dim, hdr), { 1: B.img, 2: hf, 4: inb });
      conv(`b${b}a`, { OW: w1, OH: h1, WIN: w0, HIN: h0, stride: 2 }, inb, a1);
      conv(`b${b}b`, { OW: w2, OH: h2, WIN: w1, HIN: h1, stride: 2 }, a1, a2);
      for (let k = 0; k < 8; k++)
        conv(`b${b}r${k}`, { OW: w2, OH: h2, WIN: w2, HIN: h2, stride: 1, res: true }, k === 0 ? a2 : k % 2 ? r0 : r1, k % 2 ? r1 : r0);
      convT(`b${b}t`, { WIN: w2, HIN: h2 }, r1, tmp);
      add(genPost({ PW, PH, S, first: b === 0 }, hdr), { 1: tmp, 2: B.flw, 4: B.mf });
    });
    const cache = o.pipeCache;
    for (const j of jobs) if (!cache.has(j.src)) cache.set(j.src, dev.createComputePipelineAsync({ layout: 'auto', compute: { module: dev.createShaderModule({ code: j.src }), entryPoint: 'main' } }));
    await Promise.all(jobs.map(async (j) => {
      j.pipe = await cache.get(j.src);
      j.bg = dev.createBindGroup({ layout: j.pipe.getBindGroupLayout(0), entries: Object.entries(j.bind).map(([b, buffer]) => ({ binding: +b, resource: { buffer } })) });
    }));
    return { B, jobs, buffers };
  }
    return { create };
  })();
