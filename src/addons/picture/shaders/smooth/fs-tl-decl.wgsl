//! FS_TL_DECL: вклейка тайлов RIFE в перенос кадра и карта трудности
struct TLB { r: vec4f, a: vec4f };
struct TLU { a: vec4f, c: vec4f };      // a: есть куски, тайлов по x и y, плавное появление; c: размер кадра
@group(1) @binding(0) var tlF: texture_2d<f32>;
@group(1) @binding(1) var tlM: texture_2d<f32>;
@group(1) @binding(2) var<storage, read> tlT: array<u32>;
@group(1) @binding(3) var<storage, read> tlW: array<f32>;
@group(1) @binding(4) var<uniform> tlB: array<TLB, 96>;
@group(1) @binding(5) var<uniform> tl: TLU;
fn tlWeight(tx: i32, ty: i32) -> f32 {
  let ntx = i32(tl.a.y);
  let nty = i32(tl.a.z);
  let i = clamp(ty, 0, nty - 1) * ntx + clamp(tx, 0, ntx - 1);
  if (tlT[i] == 0u) { return 0.0; }
  return tlW[i];
}
// вес куска в точке: внутри тайла его вес, к границе с более слабым соседом (или без куска) плавно сходит к весу соседа. С обеих сторон
// границы значение одно, поэтому между соседними кусками нет ни шва, ни полоски классики
fn tlWt(p: vec2f, tc: vec2i) -> f32 {
  let lt = p - vec2f(tc) * 64.0;
  let sx = select(-1, 1, lt.x >= 32.0);
  let sy = select(-1, 1, lt.y >= 32.0);
  let fx = 1.0 - smoothstep(0.0, 16.0, min(lt.x, 64.0 - lt.x));
  let fy = 1.0 - smoothstep(0.0, 16.0, min(lt.y, 64.0 - lt.y));
  let w = tlWeight(tc.x, tc.y);
  let wx = min(w, tlWeight(tc.x + sx, tc.y));
  let wy = min(w, tlWeight(tc.x, tc.y + sy));
  let wc = min(min(wx, wy), tlWeight(tc.x + sx, tc.y + sy));
  return mix(mix(w, wx, fx), mix(wy, wc, fx), fy);
}
fn tlRife(uv: vec2f, p: vec2f, t: f32) -> vec4f {
  let ntx = i32(tl.a.y);
  let nty = i32(tl.a.z);
  let tc = vec2i(floor(p / 64.0));
  if (tc.x < 0 || tc.y < 0 || tc.x >= ntx || tc.y >= nty) { return vec4f(0.0); }
  let bid = tlT[tc.y * ntx + tc.x];
  if (bid == 0u) { return vec4f(0.0); }
  let b = tlB[bid - 1u];
  let lp = p - b.r.xy;
  let al = tlWt(p, tc) * tl.a.w;
  if (al < 0.002) { return vec4f(0.0); }
  let ap = vec2i(floor(lp + b.a.xy));
  let fl = textureLoad(tlF, ap, 0);
  let m = textureLoad(tlM, ap, 0).x;
  let c0 = cA(uv + fl.xy * (2.0 * t) * w.c.xy);
  let c1 = cB(uv + fl.zw * (2.0 * (1.0 - t)) * w.c.xy);
  // смаз и прозрачная рука: сдвинутые сетью кадры не сходятся, их смесь легла бы бледной плиткой; там остаётся один ближайший кадр
  return vec4f(mix(c1, c0, m), al * (1.0 - smoothstep(0.05, 0.14, dist(c0, c1))));
}
