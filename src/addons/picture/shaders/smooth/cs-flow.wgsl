//! CS_FLOW: поток: один рабочий блок (8×8 потоков) = одна ячейка потока, поток = пиксель патча 8×8 вокруг центра ячейки
struct FP { lv: vec4f, a: vec4f, b: vec4f, c: vec4f };   // c.x = 1: у грубейшего уровня есть поток прошлой пары (cf)
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tm: texture_2d<f32>;
@group(0) @binding(2) var tg: texture_2d<f32>;
@group(0) @binding(3) var cf: texture_2d<f32>;
@group(0) @binding(4) var<uniform> fp: FP;
@group(0) @binding(5) var outT: texture_storage_2d<rgba16float, write>;
var<workgroup> sh: array<vec4f, 64>;
var<workgroup> wgC: vec4f;
fn T(p: vec2i) -> vec4f {
  let d = vec2i(textureDimensions(tm));
  return textureLoad(tm, clamp(p, vec2i(0), d - vec2i(1)), 0);
}
fn G(p: vec2f) -> f32 { return textureSampleLevel(tg, samp, p / fp.lv.xy, 0.0).r; }
fn red(tid: u32, v: vec4f) -> vec4f {
  sh[tid] = v;
  for (var s = 32u; s > 0u; s = s >> 1u) {
    workgroupBarrier();
    if (tid < s) { sh[tid] += sh[tid + s]; }
  }
  workgroupBarrier();
  let r = sh[0];
  workgroupBarrier();
  return r;
}
@compute @workgroup_size(8, 8) fn cs(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_id) lid: vec3u, @builtin(local_invocation_index) tid: u32) {
  let cell = vec2i(wg.xy);
  let stride = i32(fp.a.x);
  let ac = cell * stride + vec2i(stride / 2);
  let p = ac + vec2i(lid.xy) - vec2i(4);
  let t = T(p);
  let lim = fp.lv.x * 0.12;      // предел вектора: 12 % ширины кадра на этом уровне
  let pc = vec2f(p) + vec2f(0.5);
  if (tid == 0u) {
    var c = vec4f(0.0);
    if (fp.a.w > 0.5) { c = textureSampleLevel(cf, samp, (vec2f(ac) * 0.5) / (fp.b.xy * fp.b.z), 0.0); }
    wgC = c;
  }
  let cs0 = workgroupUniformLoad(&wgC);
  // «Классика+»: тонкий уровень считаем только там, где остаток грубого потока выше порога; в остальных ячейках берём грубый поток
  if (fp.a.w > 0.5 && fp.b.w > 0.0 && cs0.z < fp.b.w) {
    if (tid == 0u) { textureStore(outT, cell, vec4f(cs0.xy * 2.0, cs0.z, cs0.w)); }
    return;
  }
  var u = vec2f(0.0);
  if (fp.a.w > 0.5) {
    u = cs0.xy * 2.0;
    let r2 = red(tid, vec4f(abs(G(pc) - t.r), abs(G(pc + u) - t.r), 0.0, 0.0));
    if (r2.x < r2.y * 0.85) { u = vec2f(0.0); }
  } else {
    var best = vec4f(1e9, 0.0, 0.0, 0.0);
    let R = i32(fp.a.z);
    let W = 2 * R + 1;
    for (var k = 0; k < 2; k++) {
      let c = i32(tid) + k * 64;
      if (c < W * W + select(0, 1, fp.c.x > 0.5)) {
        var uu = vec2f(f32(c % W - R), f32(c / W - R));
        // предсказатель: поток этой ячейки в прошлой паре (постоянное движение): лишний кандидат без штрафа за длину, дальше радиуса перебора
        if (c == W * W) { uu = clamp(textureLoad(cf, cell, 0).xy, vec2f(-lim), vec2f(lim)); }
        var s = 0.0;
        for (var j = 0; j < 8; j++) {
          for (var i = 0; i < 8; i++) {
            let q = ac + vec2i(i - 4, j - 4);
            s += abs(G(vec2f(q) + vec2f(0.5) + uu) - T(q).r);
          }
        }
        s = s * (1.0 / 64.0) + 0.003 * length(uu);
        if (s < best.x) { best = vec4f(s, uu, 0.0); }
      }
    }
    sh[tid] = best;
    for (var s = 32u; s > 0u; s = s >> 1u) {
      workgroupBarrier();
      if (tid < s && sh[tid + s].x < sh[tid].x) { sh[tid] = sh[tid + s]; }
    }
    workgroupBarrier();
    let bb = sh[0];
    workgroupBarrier();
    u = bb.yz;
  }
  let hh = red(tid, vec4f(t.g * t.g, t.g * t.b, t.b * t.b, 0.0));
  let hxx = hh.x + 0.004;
  let hyy = hh.z + 0.004;
  let hxy = hh.y;
  let det = hxx * hyy - hxy * hxy;
  let iters = i32(fp.a.y);
  for (var it = 0; it < 8; it++) {
    if (it >= iters) { break; }
    let e = G(pc + u) - t.r;
    let bb = red(tid, vec4f(t.g * e, t.b * e, 0.0, 0.0));
    var d = vec2f(hyy * bb.x - hxy * bb.y, hxx * bb.y - hxy * bb.x) / det;
    let m = length(d);
    if (m > 1.5) { d = d * (1.5 / m); }
    u = u - d;
  }
  u = clamp(u, vec2f(-lim), vec2f(lim));
  let fin = red(tid, vec4f(abs(G(pc + u) - t.r), 0.0, 0.0, 0.0));
  if (tid == 0u) { textureStore(outT, cell, vec4f(u, fin.x * (1.0 / 64.0), hh.x + hh.z)); }
}
