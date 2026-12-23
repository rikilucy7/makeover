//! FS_TL_DECL: вклейка тайлов RIFE в перенос кадра и карта трудности
struct TLB { r: vec4f, a: vec4f };
struct TLU { a: vec4f, b: vec4f, c: vec4f };
@group(1) @binding(0) var tlF: texture_2d_array<f32>;
@group(1) @binding(1) var tlM: texture_2d_array<f32>;
@group(1) @binding(2) var<storage, read> tlT: array<u32>;
@group(1) @binding(3) var<storage, read> tlW: array<f32>;
@group(1) @binding(4) var<uniform> tlB: array<TLB, 96>;
@group(1) @binding(5) var<uniform> tl: TLU;
fn tlWeight(tx: i32, ty: i32) -> f32 {
  let ntx = i32(tl.a.z);
  let nty = i32(tl.a.w);
  if (tx < 0 || ty < 0 || tx >= ntx || ty >= nty) { return 0.0; }
  return tlW[ty * ntx + tx];
}
// вес куска в точке: вес своего тайла, у границы тайла плавно сходится с соседним (перо 8 px)
fn tlWt(p: vec2f, tc: vec2i) -> f32 {
  let lt = p / 64.0 - vec2f(tc);
  let sx = select(-1, 1, lt.x >= 0.5);
  let sy = select(-1, 1, lt.y >= 0.5);
  let dx = select(lt.x, 1.0 - lt.x, lt.x >= 0.5) * 64.0;
  let dy = select(lt.y, 1.0 - lt.y, lt.y >= 0.5) * 64.0;
  let fx = 0.5 * (1.0 - smoothstep(0.0, 8.0, dx));
  let fy = 0.5 * (1.0 - smoothstep(0.0, 8.0, dy));
  let w00 = tlWeight(tc.x, tc.y);
  let w10 = tlWeight(tc.x + sx, tc.y);
  let w01 = tlWeight(tc.x, tc.y + sy);
  let w11 = tlWeight(tc.x + sx, tc.y + sy);
  return mix(mix(w00, w10, fx), mix(w01, w11, fx), fy);
}
fn tlRife(uv: vec2f, p: vec2f, t: f32) -> vec4f {
  let ntx = i32(tl.a.z);
  let nty = i32(tl.a.w);
  let tc = vec2i(floor(p / 64.0));
  if (tc.x < 0 || tc.y < 0 || tc.x >= ntx || tc.y >= nty) { return vec4f(0.0); }
  let bid = tlT[tc.y * ntx + tc.x];
  if (bid == 0u) { return vec4f(0.0); }
  let b = tlB[bid - 1u];
  let lp = p - b.r.xy;
  let big = 100000.0;
  let dl = select(lp.x, big, b.r.x < 0.5);
  let dr = select(b.r.z - lp.x, big, b.r.x + b.r.z > tl.c.x - 0.5);
  let dt = select(lp.y, big, b.r.y < 0.5);
  let db = select(b.r.w - lp.y, big, b.r.y + b.r.w > tl.c.y - 0.5);
  let al = smoothstep(0.0, 8.0, min(min(dl, dr), min(dt, db))) * tlWt(p, tc) * tl.b.w;
  if (al < 0.002) { return vec4f(0.0); }
  let ap = vec2i(floor(lp + b.a.xy));
  var k = 0;
  var tk = tl.b.x;
  var best = abs(t - tl.b.x);
  let K = i32(tl.a.y);
  if (K > 1 && abs(t - tl.b.y) < best) { best = abs(t - tl.b.y); k = 1; tk = tl.b.y; }
  if (K > 2 && abs(t - tl.b.z) < best) { k = 2; tk = tl.b.z; }
  let fl = textureLoad(tlF, ap, k, 0);
  let m = textureLoad(tlM, ap, k, 0).x;
  let c0 = cA(uv + fl.xy * (t / tk) * w.c.xy);
  let c1 = cB(uv + fl.zw * ((1.0 - t) / (1.0 - tk)) * w.c.xy);
  return vec4f(mix(c1, c0, m), al);
}
// отладка «Куски»: рамка блока (зелёная = RIFE готова, оранжевая = ещё считается), в блоке лёгкий тон по весу
fn tlDbg(p: vec2f) -> vec4f {
  let ntx = i32(tl.a.z);
  let nty = i32(tl.a.w);
  let tc = vec2i(floor(p / 64.0));
  if (tc.x < 0 || tc.y < 0 || tc.x >= ntx || tc.y >= nty) { return vec4f(0.0); }
  let bid = tlT[tc.y * ntx + tc.x];
  if (bid == 0u) { return vec4f(0.0); }
  let b = tlB[bid - 1u];
  let lp = p - b.r.xy;
  let d = min(min(lp.x, b.r.z - lp.x), min(lp.y, b.r.w - lp.y));
  let col = select(vec3f(1.0, 0.6, 0.1), vec3f(0.2, 1.0, 0.3), tl.a.x < 1.5);
  return vec4f(col, max((1.0 - smoothstep(1.0, 3.0, d)) * 0.9, 0.18 * tlWt(p, tc)));
}
