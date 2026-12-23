//! RIFE 4.25 на WGSL: генераторы свёрток и сборка сети
  // ----- RIFE 4.25 на WebGPU (WGSL): генераторы свёрток IFRNet/RIFE (сверено с PyTorch: f16 62–76 дБ, f32 129–141 дБ) -----
  const WG = (() => {
  const SB = () => GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC;
  const u = (v) => (v >>> 0) + 'u';
  const hdrOf = (f16, accF32) => (f16 ? 'enable f16;\n' : '') + `alias T = ${f16 ? 'f16' : 'f32'};\nalias A = ${f16 && !accF32 ? 'f16' : 'f32'};\n`;
  const TYN = (ty) => (ty === 'f32' ? 'f32' : 'T');

  // ---------------------------------------------------------------- обычная свёртка 3x3
  // s: {OW,OH,WIN,HIN,stride, segs:[{bi,ty,nv,ps,bs,bo,c4}|{konst:true}], cin4,cout4,wo,bo,ao, prelu, res:{ty,ps,bs,bo,c4}|null,
  //     outA:{ty,ps,bs,bo,c4}, outB:{split,ty,ps,bs,bo,c4}|null, ocb, tx,ty (размер workgroup), px,py (плитка выходных пикселей на поток)}
  function genConv(s, hdr) {
    const ocb = s.ocb, NG = Math.ceil(s.cout4 / ocb), PX = s.px || 1, PY = s.py || 1, S = s.stride;
    const RR = S * (PY - 1) + 3, CC = S * (PX - 1) + 3;
    let src = hdr + '@group(0) @binding(0) var<storage, read> wts: array<vec4<T>>;\n';
    const usedIn = new Set(s.segs.filter((q) => !q.konst).map((q) => q.bi));
    const inTy = {}; s.segs.forEach((q) => { if (!q.konst) inTy[q.bi] = q.ty; });
    for (const bi of usedIn) src += `@group(0) @binding(${1 + bi}) var<storage, read> in${bi}: array<vec4<${TYN(inTy[bi])}>>;\n`;
    if (s.res) src += `@group(0) @binding(3) var<storage, read> rs: array<vec4<${TYN(s.res.ty)}>>;\n`;
    src += `@group(0) @binding(4) var<storage, read_write> oa: array<vec4<${TYN(s.outA.ty)}>>;\n`;
    if (s.outB) src += `@group(0) @binding(5) var<storage, read_write> ob_: array<vec4<${TYN(s.outB.ty)}>>;\n`;
    if (s.segs.some((q) => q.konst)) src += '@group(0) @binding(6) var<uniform> tt: vec4<f32>;\n';
    src += `const OW=${u(s.OW)}; const OH=${u(s.OH)}; const WIN=${u(s.WIN)}; const HIN=${u(s.HIN)}; const CIN4=${u(s.cin4)}; const COUT4=${u(s.cout4)};\n`;
    src += `@compute @workgroup_size(${s.tx},${s.ty},1)\nfn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {\n`;
    src += `  let ox0 = gid.x * ${PX}u; let oy0 = gid.y * ${PY}u;\n  if (ox0 >= OW || oy0 >= OH) { return; }\n  let n = wid.z / ${u(NG)};\n  let gs = (wid.z % ${u(NG)}) * ${u(ocb)};\n`;
    src += `  let iyb = i32(oy0) * ${S} - 1; let ixb = i32(ox0) * ${S} - 1;\n`;
    // патч входа RR x CC
    for (let r = 0; r < RR; r++) {
      src += `  let iy${r} = iyb + ${r}; let vy${r} = iy${r} >= 0 && iy${r} < i32(HIN);\n`;
    }
    for (let c = 0; c < CC; c++) src += `  let ix${c} = ixb + ${c}; let vx${c} = ix${c} >= 0 && ix${c} < i32(WIN);\n`;
    for (let r = 0; r < RR; r++) for (let c = 0; c < CC; c++)
      src += `  let v${r}_${c} = vy${r} && vx${c}; let p${r}_${c} = select(0u, u32(iy${r}) * WIN + u32(ix${c}), v${r}_${c});\n`;
    for (let b = 0; b < ocb; b++) {
      src += `  let g${b} = min(gs + ${b}u, COUT4 - 1u);\n  let wb${b} = (g${b} * CIN4) * 36u + ${u(s.wo)};\n`;
      for (let y = 0; y < PY; y++) for (let x = 0; x < PX; x++) src += `  var acc${b}_${y}_${x} = vec4<A>(0.0);\n`;
    }
    const fmaTap = (xexpr, ky, kx, jOff) => {
      // для всех b: weights, затем все пиксели плитки
      let o = '';
      for (let b = 0; b < ocb; b++) for (let c = 0; c < 4; c++) {
        o += `    { let w = vec4<A>(wts[${jOff(b)} + ${(ky * 3 + kx) * 4 + c}u]);\n`;
        for (let y = 0; y < PY; y++) for (let x = 0; x < PX; x++)
          o += `      acc${b}_${y}_${x} = fma(vec4<A>(${xexpr(S * y + ky, S * x + kx)}.${'xyzw'[c]}), w, acc${b}_${y}_${x});\n`;
        o += '    }\n';
      }
      return o;
    };
    let off = 0;
    s.segs.forEach((q, k) => {
      if (q.konst) {
        for (let r = 0; r < RR; r++) for (let c = 0; c < CC; c++) src += `  let k${k}_${r}_${c} = select(vec4<A>(0.0), vec4<A>(A(tt.x), A(0.0), A(0.0), A(0.0)), v${r}_${c});\n`;
        // только канал x ненулевой
        for (let ky = 0; ky < 3; ky++) for (let kx = 0; kx < 3; kx++) for (let b = 0; b < ocb; b++) {
          src += `  { let w = vec4<A>(wts[wb${b} + ${(off * 9 + ky * 3 + kx) * 4}u]);\n`;
          for (let y = 0; y < PY; y++) for (let x = 0; x < PX; x++) src += `    acc${b}_${y}_${x} = fma(vec4<A>(k${k}_${S * y + ky}_${S * x + kx}.x), w, acc${b}_${y}_${x});\n`;
          src += '  }\n';
        }
        off += 1;
      } else {
        const tn = TYN(q.ty);
        src += `  for (var j = 0u; j < ${u(q.nv)}; j = j + 1u) {\n`;
        for (let r = 0; r < RR; r++) for (let c = 0; c < CC; c++)
          src += `    let x${r}_${c} = vec4<A>(select(vec4<${tn}>(0.0), in${q.bi}[n * ${u(q.bs)} + ${u(q.bo)} + (${u(q.c4)} + j) * ${u(q.cs)} + p${r}_${c} * ${u(q.ps)}], v${r}_${c}));\n`;
        for (let b = 0; b < ocb; b++) src += `    let wj${b} = wb${b} + (${u(off)} + j) * 36u;\n`;
        for (let ky = 0; ky < 3; ky++) for (let kx = 0; kx < 3; kx++)
          src += fmaTap((r, c) => `x${r}_${c}`, ky, kx, (b) => `wj${b}`);
        src += '  }\n';
        off += q.nv;
      }
    });
    if (off !== s.cin4) throw new Error(`cin4 mismatch ${off} != ${s.cin4} (${s.name})`);
    for (let b = 0; b < ocb; b++) {
      src += `  { let gg = gs + ${b}u;\n    if (gg < COUT4) {\n      let bias = vec4<A>(wts[${u(s.bo)} + gg]);\n`;
      if (s.prelu) src += `      let al = vec4<A>(wts[${u(s.ao)} + gg]);\n`;
      for (let y = 0; y < PY; y++) for (let x = 0; x < PX; x++) {
        src += `      { let oy = oy0 + ${y}u; let ox = ox0 + ${x}u;\n        if (oy < OH && ox < OW) { let pix = oy * OW + ox;\n          var v = acc${b}_${y}_${x} + bias;\n`;
        if (s.res) src += `          v = v + vec4<A>(rs[n * ${u(s.res.bs)} + ${u(s.res.bo)} + (${u(s.res.c4)} + gg) * ${u(s.res.cs)} + pix * ${u(s.res.ps)}]);\n`;
        if (s.prelu) src += `          v = select(v * al, v, v > vec4<A>(0.0));\n`;
        const a = s.outA;
        if (s.outB) {
          const bq = s.outB;
          src += `          if (gg < ${u(bq.split)}) { oa[n * ${u(a.bs)} + ${u(a.bo)} + (${u(a.c4)} + gg) * ${u(a.cs)} + pix * ${u(a.ps)}] = vec4<${TYN(a.ty)}>(v); }\n`;
          src += `          else { ob_[n * ${u(bq.bs)} + ${u(bq.bo)} + (${u(bq.c4)} + gg - ${u(bq.split)}) * ${u(bq.cs)} + pix * ${u(bq.ps)}] = vec4<${TYN(bq.ty)}>(v); }\n`;
        } else src += `          oa[n * ${u(a.bs)} + ${u(a.bo)} + (${u(a.c4)} + gg) * ${u(a.cs)} + pix * ${u(a.ps)}] = vec4<${TYN(a.ty)}>(v);\n`;
        src += '        }\n      }\n';
      }
      src += '    }\n  }\n';
    }
    src += '}\n';
    return { src, grid: [Math.ceil(s.OW / (s.tx * PX)), Math.ceil(s.OH / (s.ty * PY)), s.nb * NG] };
  }

  // ---------------------------------------------------------------- ConvTranspose2d 4x4 stride 2 pad 1 (фазовая форма)
  // поток группа 0 -> outF (+ 2*bilinear_up(prev), если accum), группы >=1 -> outX, слот gg-1
  const DYT = [[-1, 0], [0, 1]];
  function genConvT(s, hdr) {
    const ocb = s.ocb, NG = Math.ceil(s.cout4 / ocb), q = s.seg;
    let src = hdr + '@group(0) @binding(0) var<storage, read> wts: array<vec4<T>>;\n';
    src += `@group(0) @binding(1) var<storage, read> in0: array<vec4<${TYN(q.ty)}>>;\n`;
    if (s.accum) src += '@group(0) @binding(3) var<storage, read> prev: array<vec4<f32>>;\n';
    if (!s.plain) src += '@group(0) @binding(4) var<storage, read_write> of_: array<vec4<f32>>;\n';
    if (s.plain || s.cout4 > 1) src += `@group(0) @binding(5) var<storage, read_write> ox_: array<vec4<${TYN(s.outX.ty)}>>;\n`;
    src += `const WIN=${u(s.WIN)}; const HIN=${u(s.HIN)}; const CIN4=${u(s.cin4)}; const COUT4=${u(s.cout4)}; const OWD=${u(s.WIN * 2)};\n`;
    if (s.accum) {
      src += `const HP=${u(s.accum.HP)}; const WP=${u(s.accum.WP)};\n`;
      src += `fn upflow(n: u32, oy: u32, ox: u32) -> vec4<f32> {
  let sy = max((f32(oy) + 0.5) * 0.5 - 0.5, 0.0); let sx = max((f32(ox) + 0.5) * 0.5 - 0.5, 0.0);
  let y0f = floor(sy); let x0f = floor(sx);
  let y0 = u32(y0f); let x0 = u32(x0f); let y1 = min(y0 + 1u, HP - 1u); let x1 = min(x0 + 1u, WP - 1u);
  let ly = sy - y0f; let lx = sx - x0f; let b = n * HP * WP;
  return mix(mix(prev[b + y0 * WP + x0], prev[b + y0 * WP + x1], lx), mix(prev[b + y1 * WP + x0], prev[b + y1 * WP + x1], lx), ly);
}\n`;
    }
    src += `@compute @workgroup_size(${s.tx},${s.ty},1)\nfn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {\n`;
    src += `  let mx = gid.x; let my = gid.y;\n  if (mx >= WIN || my >= HIN) { return; }\n  let n = wid.z / ${u(NG)};\n  let gs = (wid.z % ${u(NG)}) * ${u(ocb)};\n`;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const k = `${dy + 1}${dx + 1}`;
      src += `  let yy${k} = i32(my) + (${dy}); let xx${k} = i32(mx) + (${dx});\n`;
      src += `  let v${k} = yy${k} >= 0 && yy${k} < i32(HIN) && xx${k} >= 0 && xx${k} < i32(WIN);\n`;
      src += `  let p${k} = select(0u, u32(yy${k}) * WIN + u32(xx${k}), v${k});\n`;
    }
    for (let b = 0; b < ocb; b++) {
      src += `  let g${b} = min(gs + ${b}u, COUT4 - 1u);\n  let wb${b} = (g${b} * CIN4) * 64u + ${u(s.wo)};\n`;
      for (let ph = 0; ph < 4; ph++) src += `  var a${ph}_${b} = vec4<A>(0.0);\n`;
    }
    src += `  for (var j = 0u; j < CIN4; j = j + 1u) {\n`;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const k = `${dy + 1}${dx + 1}`;
      src += `    let x${k} = vec4<A>(select(vec4<${TYN(q.ty)}>(0.0), in0[n * ${u(q.bs)} + ${u(q.bo)} + (${u(q.c4)} + j) * ${u(q.cs)} + p${k} * ${u(q.ps)}], v${k}));\n`;
    }
    for (let b = 0; b < ocb; b++) src += `    let wj${b} = wb${b} + j * 64u;\n`;
    for (let py = 0; py < 2; py++) for (let px = 0; px < 2; px++) for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) {
      const dy = DYT[py][sy], dx = DYT[px][sx], k = `${dy + 1}${dx + 1}`, tap = ((py * 2 + px) * 2 + sy) * 2 + sx;
      for (let b = 0; b < ocb; b++) for (let c = 0; c < 4; c++)
        src += `    a${py * 2 + px}_${b} = fma(vec4<A>(x${k}.${'xyzw'[c]}), vec4<A>(wts[wj${b} + ${tap * 4 + c}u]), a${py * 2 + px}_${b});\n`;
    }
    src += '  }\n';
    for (let b = 0; b < ocb; b++) {
      src += `  { let gg = gs + ${b}u;\n    if (gg < COUT4) {\n      let bias = vec4<A>(wts[${u(s.bo)} + gg]);\n`;
      for (let ph = 0; ph < 4; ph++) {
        const py = ph >> 1, px = ph & 1;
        src += `      { let oy = my * 2u + ${py}u; let ox = mx * 2u + ${px}u; let pix = oy * OWD + ox;\n        var v = a${ph}_${b} + bias;\n`;
        if (s.plain) { src += `        ox_[n * ${u(s.outX.bs)} + ${u(s.outX.bo)} + (${u(s.outX.c4)} + gg) * ${u(s.outX.cs)} + pix * ${u(s.outX.ps)}] = vec4<${TYN(s.outX.ty)}>(v);\n      }\n`; continue; }
        src += '        if (gg == 0u) {\n          var f = vec4<f32>(v);\n';
        if (s.accum) src += '          f = f + 2.0 * upflow(n, oy, ox);\n';
        src += `          of_[n * ${u(s.outF.bs)} + pix] = f;\n        }`;
        if (s.cout4 > 1) src += ` else { ox_[n * ${u(s.outX.bs)} + ${u(s.outX.bo)} + (${u(s.outX.c4)} + gg - 1u) * ${u(s.outX.cs)} + pix * ${u(s.outX.ps)}] = vec4<${TYN(s.outX.ty)}>(v); }`;
        src += '\n      }\n';
      }
      src += '    }\n  }\n';
    }
    src += '}\n';
    return { src, grid: [Math.ceil(s.WIN / s.tx), Math.ceil(s.HIN / s.ty), s.nb * NG] };
  }


  const padMult = (scale) => Math.round(64 / scale);  // H/s0 должно делиться на 4, s0 = 16/scale

  // ---- вход блока 0: resize 1/S (bilinear, align_corners=False) [img0, img1, f0, f1, t] -> 4 группы (15 канала + 0)
  function genPrep0(s, hdr) {
    const P = s.PW * s.PH;
    let src = hdr + `@group(0) @binding(1) var<storage, read> img: array<vec4<T>>;
@group(0) @binding(2) var<storage, read> hf: array<vec4<T>>;
@group(0) @binding(4) var<storage, read_write> inb: array<vec4<T>>;
@group(0) @binding(6) var<uniform> tt: vec4<f32>;
const PW=${u(s.PW)}; const PH=${u(s.PH)}; const P=${u(P)}; const OW=${u(s.OW)}; const OH=${u(s.OH)};
@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {
  let x = gid.x; let y = gid.y; if (x >= OW || y >= OH) { return; }
  let n = wid.z;
  let sy = max((f32(y) + 0.5) * ${s.S.toFixed(1)} - 0.5, 0.0); let sx = max((f32(x) + 0.5) * ${s.S.toFixed(1)} - 0.5, 0.0);
  let y0f = floor(sy); let x0f = floor(sx); let y0 = u32(y0f); let x0 = u32(x0f); let y1 = min(y0 + 1u, PH - 1u); let x1 = min(x0 + 1u, PW - 1u);
  let ly = sy - y0f; let lx = sx - x0f;
  let i00 = y0 * PW + x0; let i01 = y0 * PW + x1; let i10 = y1 * PW + x0; let i11 = y1 * PW + x1;
  let b0 = (n * 2u) * P; let b1 = (n * 2u + 1u) * P;
  let a0 = mix(mix(vec4<f32>(img[b0 + i00]), vec4<f32>(img[b0 + i01]), lx), mix(vec4<f32>(img[b0 + i10]), vec4<f32>(img[b0 + i11]), lx), ly);
  let a1 = mix(mix(vec4<f32>(img[b1 + i00]), vec4<f32>(img[b1 + i01]), lx), mix(vec4<f32>(img[b1 + i10]), vec4<f32>(img[b1 + i11]), lx), ly);
  let f0 = mix(mix(vec4<f32>(hf[b0 + i00]), vec4<f32>(hf[b0 + i01]), lx), mix(vec4<f32>(hf[b0 + i10]), vec4<f32>(hf[b0 + i11]), lx), ly);
  let f1 = mix(mix(vec4<f32>(hf[b1 + i00]), vec4<f32>(hf[b1 + i01]), lx), mix(vec4<f32>(hf[b1 + i10]), vec4<f32>(hf[b1 + i11]), lx), ly);
  let o = n * ${u(s.inb.bs)} + (y * OW + x) * ${u(s.inb.ps)};
  inb[o] = vec4<T>(vec4<f32>(a0.x, a0.y, a0.z, a1.x));
  inb[o + ${u(s.inb.cs)}] = vec4<T>(vec4<f32>(a1.y, a1.z, f0.x, f0.y));
  inb[o + ${u(2 * s.inb.cs)}] = vec4<T>(vec4<f32>(f0.z, f0.w, f1.x, f1.y));
  inb[o + ${u(3 * s.inb.cs)}] = vec4<T>(vec4<f32>(f1.z, f1.w, tt.x, 0.0));
}\n`;
    return { src, grid: [Math.ceil(s.OW / 8), Math.ceil(s.OH / 8), s.N] };
  }

  // ---- вход блоков 1..4: warp на полном разрешении (PH x PW), затем resize 1/S; 7 групп = 28 каналов
  // порядок: w0(3) w1(3) wf0(4) wf1(4) t mask feat(8) flow(4)/S
  function genPrep(s, hdr) {
    const P = s.PW * s.PH, S = s.S;
    let src = hdr + `@group(0) @binding(1) var<storage, read> img: array<vec4<T>>;
@group(0) @binding(2) var<storage, read> hf: array<vec4<T>>;
@group(0) @binding(3) var<storage, read> flw: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read> mf: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read_write> inb: array<vec4<T>>;
@group(0) @binding(6) var<uniform> tt: vec4<f32>;
const PW=${u(s.PW)}; const PH=${u(s.PH)}; const P=${u(P)}; const OW=${u(s.OW)}; const OH=${u(s.OH)};
fn simg(n: u32, fr: u32, px: f32, py: f32) -> vec4<f32> {
  let cx = clamp(px, 0.0, f32(PW - 1u)); let cy = clamp(py, 0.0, f32(PH - 1u));
  let x0f = floor(cx); let y0f = floor(cy); let wx = cx - x0f; let wy = cy - y0f;
  let x0 = u32(x0f); let y0 = u32(y0f); let x1 = min(x0 + 1u, PW - 1u); let y1 = min(y0 + 1u, PH - 1u);
  let b = (n * 2u + fr) * P;
  return mix(mix(vec4<f32>(img[b + y0 * PW + x0]), vec4<f32>(img[b + y0 * PW + x1]), wx), mix(vec4<f32>(img[b + y1 * PW + x0]), vec4<f32>(img[b + y1 * PW + x1]), wx), wy);
}
fn shf(n: u32, fr: u32, px: f32, py: f32) -> vec4<f32> {
  let cx = clamp(px, 0.0, f32(PW - 1u)); let cy = clamp(py, 0.0, f32(PH - 1u));
  let x0f = floor(cx); let y0f = floor(cy); let wx = cx - x0f; let wy = cy - y0f;
  let x0 = u32(x0f); let y0 = u32(y0f); let x1 = min(x0 + 1u, PW - 1u); let y1 = min(y0 + 1u, PH - 1u);
  let b = (n * 2u + fr) * P;
  return mix(mix(vec4<f32>(hf[b + y0 * PW + x0]), vec4<f32>(hf[b + y0 * PW + x1]), wx), mix(vec4<f32>(hf[b + y1 * PW + x0]), vec4<f32>(hf[b + y1 * PW + x1]), wx), wy);
}
@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {
  let x = gid.x; let y = gid.y; if (x >= OW || y >= OH) { return; }
  let n = wid.z;
  let sy = max((f32(y) + 0.5) * ${S.toFixed(1)} - 0.5, 0.0); let sx = max((f32(x) + 0.5) * ${S.toFixed(1)} - 0.5, 0.0);
  let y0f = floor(sy); let x0f = floor(sx); let y0 = u32(y0f); let x0 = u32(x0f); let y1 = min(y0 + 1u, PH - 1u); let x1 = min(x0 + 1u, PW - 1u);
  let ly = sy - y0f; let lx = sx - x0f;
`;
    for (let g = 0; g < 7; g++) src += `  var o${g} = vec4<f32>(0.0);\n`;
    const corners = S === 1 ? [['y0', 'x0', '1.0']] : [['y0', 'x0', '(1.0 - ly) * (1.0 - lx)'], ['y0', 'x1', '(1.0 - ly) * lx'], ['y1', 'x0', 'ly * (1.0 - lx)'], ['y1', 'x1', 'ly * lx']];
    corners.forEach(([cy, cx, w], k) => {
      src += `  {\n    let qy = ${cy}; let qx = ${cx}; let wgt = ${w}; let q = n * P + qy * PW + qx;
    let fl = flw[q]; let m0 = mf[q * 3u]; let m1 = mf[q * 3u + 1u]; let m2 = mf[q * 3u + 2u];
    let fx = f32(qx); let fy = f32(qy);
    let w0 = simg(n, 0u, fx + fl.x, fy + fl.y); let w1 = simg(n, 1u, fx + fl.z, fy + fl.w);
    let e0 = shf(n, 0u, fx + fl.x, fy + fl.y); let e1 = shf(n, 1u, fx + fl.z, fy + fl.w);
    o0 = o0 + wgt * vec4<f32>(w0.x, w0.y, w0.z, w1.x);
    o1 = o1 + wgt * vec4<f32>(w1.y, w1.z, e0.x, e0.y);
    o2 = o2 + wgt * vec4<f32>(e0.z, e0.w, e1.x, e1.y);
    o3 = o3 + wgt * vec4<f32>(e1.z, e1.w, tt.x, m0.x);
    o4 = o4 + wgt * vec4<f32>(m0.y, m0.z, m0.w, m1.x);
    o5 = o5 + wgt * vec4<f32>(m1.y, m1.z, m1.w, m2.x);
    o6 = o6 + wgt * fl * ${(1 / S).toFixed(8)};
  }\n`;
    });
    src += `  let o = n * ${u(s.inb.bs)} + (y * OW + x) * ${u(s.inb.ps)};\n`;
    for (let g = 0; g < 7; g++) src += `  inb[o + ${u(g * s.inb.cs)}] = vec4<T>(o${g});\n`;
    src += '}\n';
    return { src, grid: [Math.ceil(s.OW / 8), Math.ceil(s.OH / 8), s.N] };
  }

  // ---- пост-обработка блока: PixelShuffle (раскладка группа=канал, 2x2 в компонентах), resize x S, flow*S, накопление
  function genPost(s, hdr) {
    const P = s.PW * s.PH, S = s.S, h0 = s.PH / S, w0 = s.PW / S, T_ = s.tmp;
    let src = hdr + `@group(0) @binding(1) var<storage, read> tmp: array<vec4<T>>;
@group(0) @binding(2) var<storage, read_write> flw: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read_write> mf: array<vec4<f32>>;
const PW=${u(s.PW)}; const PH=${u(s.PH)}; const P=${u(P)}; const H0=${u(h0)}; const W0=${u(w0)}; const WH=${u(w0 / 2)};
@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {
  let x = gid.x; let y = gid.y; if (x >= PW || y >= PH) { return; }
  let n = wid.z;
`;
    for (let c = 0; c < 13; c++) src += `  var a${c} = 0.0;\n`;
    if (S === 1) {
      src += '  let ly = 0.0; let lx = 0.0; let y0 = y; let x0 = x; let y1 = y; let x1 = x;\n';
    } else {
      src += `  let sy = max((f32(y) + 0.5) / ${S.toFixed(1)} - 0.5, 0.0); let sx = max((f32(x) + 0.5) / ${S.toFixed(1)} - 0.5, 0.0);
  let y0f = floor(sy); let x0f = floor(sx); let y0 = u32(y0f); let x0 = u32(x0f); let y1 = min(y0 + 1u, H0 - 1u); let x1 = min(x0 + 1u, W0 - 1u);
  let ly = sy - y0f; let lx = sx - x0f;
`;
    }
    const corners = S === 1 ? [['y0', 'x0', '1.0']] : [['y0', 'x0', '(1.0 - ly) * (1.0 - lx)'], ['y0', 'x1', '(1.0 - ly) * lx'], ['y1', 'x0', 'ly * (1.0 - lx)'], ['y1', 'x1', 'ly * lx']];
    corners.forEach(([cy, cx, w]) => {
      src += `  {\n    let cy = ${cy}; let cx = ${cx}; let wgt = ${w}; let comp = (cy & 1u) * 2u + (cx & 1u);
    let base = n * ${u(T_.bs)} + ((cy >> 1u) * WH + (cx >> 1u)) * ${u(T_.ps)};\n`;
      for (let c = 0; c < 13; c++) src += `    a${c} = a${c} + wgt * f32(tmp[base + ${u(c * T_.cs)}][comp]);\n`;
      src += '  }\n';
    });
    src += `  let q = n * P + y * PW + x;
  var fl = vec4<f32>(a0, a1, a2, a3) * ${S.toFixed(1)};
${s.first ? '' : '  fl = fl + flw[q];\n'}  flw[q] = fl;
  mf[q * 3u] = vec4<f32>(a4, a5, a6, a7);
  mf[q * 3u + 1u] = vec4<f32>(a8, a9, a10, a11);
  mf[q * 3u + 2u] = vec4<f32>(a12, 0.0, 0.0, 0.0);
}\n`;
    return { src, grid: [Math.ceil(s.PW / 8), Math.ceil(s.PH / 8), s.N] };
  }

  // ---- финал: warp кадров потоком, mask=sigmoid, смешение, clamp
  function genFinalR(s, hdr) {
    const P = s.PW * s.PH;
    const src = hdr + `@group(0) @binding(1) var<storage, read> img: array<vec4<T>>;
@group(0) @binding(3) var<storage, read> flw: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read> mf: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read_write> outb: array<vec4<f32>>;
const PW=${u(s.PW)}; const PH=${u(s.PH)}; const P=${u(P)};
fn simg(n: u32, fr: u32, px: f32, py: f32) -> vec4<f32> {
  let cx = clamp(px, 0.0, f32(PW - 1u)); let cy = clamp(py, 0.0, f32(PH - 1u));
  let x0f = floor(cx); let y0f = floor(cy); let wx = cx - x0f; let wy = cy - y0f;
  let x0 = u32(x0f); let y0 = u32(y0f); let x1 = min(x0 + 1u, PW - 1u); let y1 = min(y0 + 1u, PH - 1u);
  let b = (n * 2u + fr) * P;
  return mix(mix(vec4<f32>(img[b + y0 * PW + x0]), vec4<f32>(img[b + y0 * PW + x1]), wx), mix(vec4<f32>(img[b + y1 * PW + x0]), vec4<f32>(img[b + y1 * PW + x1]), wx), wy);
}
@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {
  let x = gid.x; let y = gid.y; if (x >= PW || y >= PH) { return; }
  let n = wid.z; let q = n * P + y * PW + x;
  let fl = flw[q]; let mk = 1.0 / (1.0 + exp(-mf[q * 3u].x));
  let w0 = simg(n, 0u, f32(x) + fl.x, f32(y) + fl.y); let w1 = simg(n, 1u, f32(x) + fl.z, f32(y) + fl.w);
  outb[q] = vec4<f32>(clamp(w0.xyz * mk + w1.xyz * (1.0 - mk), vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}\n`;
    return { src, grid: [Math.ceil(s.PW / 8), Math.ceil(s.PH / 8), s.N] };
  }

  async function create(dev, o) {   // o: {N, f16, weights | wbuf, layout, PW, PH, scale, nT, pipeCache, noFinal}
    const { N, f16, weights, layout } = o;
    const scale = o.scale || 1, nT = o.nT || 2, accF32 = o.accF32 !== false;
    const mult = padMult(scale);
    const PW = o.PW, PH = o.PH;   // уже дополненный размер
    if (PW % mult || PH % mult) throw new Error(`PW,PH кратны ${mult}`);
    const P = PW * PH;
    const hdr = hdrOf(f16, accF32);
    const TB = f16 ? 8 : 16, L = layout.layers;
    const mk = (n4, f32) => dev.createBuffer({ size: Math.max(16, n4 * (f32 ? 16 : TB)), usage: SB() });
    let wbuf = o.wbuf;
    if (!wbuf) { wbuf = dev.createBuffer({ size: weights.byteLength, usage: SB() }); dev.queue.writeBuffer(wbuf, 0, weights); }
    const planar = !!o.planar;
    const D = (Pn, C4) => (planar ? { ps: 1, cs: Pn, bs: Pn * C4 } : { ps: C4, cs: 1, bs: Pn * C4 });
    const OCB = Object.assign({ head: 2, blk: 2 }, o.ocb || {});
    const TL = Object.assign({ px: 1, py: 1 }, o.tile || {});
    const tile = (w) => (w >= 8 ? [8, 8] : [4, 4]);
    const B = {};
    B.img = mk(N * 2 * P);
    B.hx0 = mk(2 * N * (P / 4) * 4); B.hx1 = mk(2 * N * (P / 4) * 4); B.hf = mk(2 * N * P);
    B.flw = mk(N * P, true); B.mf = mk(N * P * 3, true);
    B.out = []; B.tb = [];
    for (let i = 0; i < nT; i++) {
      if (!o.noFinal) B.out.push(dev.createBuffer({ size: N * P * 16, usage: SB() }));
      B.tb.push(dev.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }));
    }
    const CS = o.CS || [192, 128, 96, 64, 32];
    const Ss = [16, 8, 4, 2, 1].map((v) => Math.round(v / scale));
    const blk = CS.map((c, b) => {
      const S = Ss[b], h0 = PH / S, w0 = PW / S, h1 = h0 / 2, w1 = w0 / 2, h2 = h0 / 4, w2 = w0 / 4;
      const g = { c, S, h0, w0, h1, w1, h2, w2, cin4: b === 0 ? 4 : 7 };
      g.inb = mk(N * h0 * w0 * g.cin4); g.a1 = mk(N * h1 * w1 * (c / 8)); g.a2 = mk(N * h2 * w2 * (c / 4));
      g.r0 = mk(N * h2 * w2 * (c / 4)); g.r1 = mk(N * h2 * w2 * (c / 4)); g.tmp = mk(N * h1 * w1 * 13);
      return g;
    });
    const jobsHead = [], jobsT = Array.from({ length: nT }, () => []);
    function conv(list, name, lay, p) {
      const ly = L[lay], [tx, ty] = tile(p.OW);
      const s = Object.assign({ name, cin4: ly.cin4, cout4: ly.cout4, wo: ly.w, bo: ly.b, ao: ly.a, prelu: true, ocb: p.ocb || OCB.blk, tx, ty, px: p.OW >= 16 ? TL.px : 1, py: p.OW >= 16 ? TL.py : 1 }, p);
      const g = genConv(s, hdr);
      list.push({ name, src: g.src, grid: g.grid, bind: p.bind });
    }
    function convT(list, name, lay, p) {
      const ly = L[lay], [tx, ty] = tile(p.WIN);
      const s = Object.assign({ cin4: ly.cin4, cout4: ly.cout4, wo: ly.w, bo: ly.b, ocb: OCB.blk, tx, ty, plain: true }, p);
      const g = genConvT(s, hdr);
      list.push({ name, src: g.src, grid: g.grid, bind: p.bind });
    }
    const T = (o2) => Object.assign({ ty: 'T', bo: 0, c4: 0 }, o2);
    // ---- Head (оба кадра: батч 2N поверх IMG [n][fr][P])
    {
      const hw = PW / 2, hh = PH / 2, Ph = hw * hh, nb = 2 * N;
      conv(jobsHead, 'h0', 'h0', { OW: hw, OH: hh, WIN: PW, HIN: PH, stride: 2, nb, ocb: OCB.head, segs: [Object.assign({ bi: 0, ty: 'T', nv: 1, bo: 0, c4: 0 }, D(P, 1))], outA: T(D(Ph, 4)), bind: { 0: wbuf, 1: B.img, 4: B.hx0 } });
      conv(jobsHead, 'h1', 'h1', { OW: hw, OH: hh, WIN: hw, HIN: hh, stride: 1, nb, ocb: OCB.head, segs: [Object.assign({ bi: 0, ty: 'T', nv: 4, bo: 0, c4: 0 }, D(Ph, 4))], outA: T(D(Ph, 4)), bind: { 0: wbuf, 1: B.hx0, 4: B.hx1 } });
      conv(jobsHead, 'h2', 'h2', { OW: hw, OH: hh, WIN: hw, HIN: hh, stride: 1, nb, ocb: OCB.head, segs: [Object.assign({ bi: 0, ty: 'T', nv: 4, bo: 0, c4: 0 }, D(Ph, 4))], outA: T(D(Ph, 4)), bind: { 0: wbuf, 1: B.hx1, 4: B.hx0 } });
      convT(jobsHead, 'h3', 'h3', { WIN: hw, HIN: hh, nb, seg: T(D(Ph, 4)), outX: T(D(P, 1)), bind: { 0: wbuf, 1: B.hx0, 5: B.hf } });
    }
    // ---- блоки
    for (let ti = 0; ti < nT; ti++) {
      const jobs = jobsT[ti];
      blk.forEach((g, b) => {
        const { c, S, h0, w0, h1, w1, h2, w2 } = g;
        // вход
        const inb = D(h0 * w0, g.cin4);
        if (b === 0) {
          const p = genPrep0({ PW, PH, OW: w0, OH: h0, S, N, inb }, hdr);
          jobs.push({ name: 'b0prep', src: p.src, grid: p.grid, bind: { 1: B.img, 2: B.hf, 4: g.inb, 6: B.tb[ti] } });
        } else {
          const p = genPrep({ PW, PH, OW: w0, OH: h0, S, N, inb }, hdr);
          jobs.push({ name: `b${b}prep`, src: p.src, grid: p.grid, bind: { 1: B.img, 2: B.hf, 3: B.flw, 5: B.mf, 4: g.inb, 6: B.tb[ti] } });
        }
        const c4a = c / 8, c4b = c / 4;
        conv(jobs, `b${b}a`, `b${b}a`, { OW: w1, OH: h1, WIN: w0, HIN: h0, stride: 2, nb: N, segs: [Object.assign({ bi: 0, ty: 'T', nv: g.cin4 }, T(inb))], outA: T(D(h1 * w1, c4a)), bind: { 0: wbuf, 1: g.inb, 4: g.a1 } });
        conv(jobs, `b${b}b`, `b${b}b`, { OW: w2, OH: h2, WIN: w1, HIN: h1, stride: 2, nb: N, segs: [Object.assign({ bi: 0, ty: 'T', nv: c4a }, T(D(h1 * w1, c4a)))], outA: T(D(h2 * w2, c4b)), bind: { 0: wbuf, 1: g.a1, 4: g.a2 } });
        const rd = T(D(h2 * w2, c4b));
        for (let k = 0; k < 8; k++) {
          const ib = k === 0 ? g.a2 : (k % 2 ? g.r0 : g.r1), ob = k % 2 ? g.r1 : g.r0;
          conv(jobs, `b${b}r${k}`, `b${b}r${k}`, { OW: w2, OH: h2, WIN: w2, HIN: h2, stride: 1, nb: N, segs: [Object.assign({ bi: 0, nv: c4b }, rd)], res: rd, outA: rd, bind: { 0: wbuf, 1: ib, 3: ib, 4: ob } });
        }
        const tmpd = T(D(h1 * w1, 13));
        convT(jobs, `b${b}t`, `b${b}t`, { WIN: w2, HIN: h2, nb: N, seg: rd, outX: tmpd, bind: { 0: wbuf, 1: g.r1, 5: g.tmp } });
        const po = genPost({ PW, PH, S, N, tmp: tmpd, first: b === 0 }, hdr);
        jobs.push({ name: `b${b}post`, src: po.src, grid: po.grid, bind: { 1: g.tmp, 2: B.flw, 4: B.mf } });
      });
      if (!o.noFinal) {
        const fg = genFinalR({ PW, PH, N }, hdr);
        jobs.push({ name: 'final', src: fg.src, grid: fg.grid, bind: { 1: B.img, 3: B.flw, 5: B.mf, 4: B.out[ti] } });
      }
    }
    const cache = o.pipeCache || new Map(), errs = [];
    const all = [...jobsHead, ...jobsT.flat()];
    for (const j of all) if (!cache.has(j.src)) {
      const mod = dev.createShaderModule({ code: j.src });
      cache.set(j.src, { mod, p: null });
      mod.getCompilationInfo().then((ci) => { for (const m of ci.messages) if (m.type === 'error') errs.push(`${j.name}: ${m.message} @${m.lineNum}`); });
    }
    await Promise.all([...cache.values()].filter((c) => !c.p).map(async (c) => { c.p = await dev.createComputePipelineAsync({ layout: 'auto', compute: { module: c.mod, entryPoint: 'main' } }); }));
    for (const j of all) {
      j.pipe = cache.get(j.src).p;
      j.bg = dev.createBindGroup({ layout: j.pipe.getBindGroupLayout(0), entries: Object.entries(j.bind).map(([b, buf]) => ({ binding: +b, resource: { buffer: buf } })) });
    }
    const run = (enc, jobs, pass, nUse) => {
      if (nUse === 0) return;
      const ps = pass || enc.beginComputePass();
      for (const j of jobs) {
        ps.setPipeline(j.pipe); ps.setBindGroup(0, j.bg);
        ps.dispatchWorkgroups(j.grid[0], j.grid[1], nUse && nUse < N ? Math.ceil(j.grid[2] * nUse / N) : j.grid[2]);
      }
      if (!pass) ps.end();
    };
    return {
      PW, PH, N, f16, scale, B, errs, jobsHead, jobsT, nPipes: cache.size, blk, wbuf,
      setT(ti, t) { dev.queue.writeBuffer(B.tb[ti], 0, new Float32Array([t, 0, 0, 0])); },
      encodeHead(enc, pass, n) { run(enc, jobsHead, pass, n); },
      encodeT(enc, ti, pass, n) { run(enc, jobsT[ti], pass, n); },
      runJobs: run, out: B.out,
    };
  }
    return { create, padMult };
  })();
