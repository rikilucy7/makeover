//! FS_ZW: огонь/вспышка (карта HDR, кадр 1/4) → вес 0..1, усреднённый 5×5 (≈ 20 px): перо
@group(0) @binding(0) var he: texture_2d<f32>;
@group(0) @binding(1) var<uniform> zw: vec4f;   // T0, T1, блики (0/1), вес вспышки
fn wv(q: vec2i, sz: vec2i) -> f32 {
  let e = textureLoad(he, clamp(q, vec2i(0), sz - vec2i(1)), 0);
  var v = max(e.a, zw.w * e.b);
  if (zw.z > 0.5) { v = max(v, e.r); }
  return clamp((v - zw.x) / (zw.y - zw.x), 0.0, 1.0);
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let sz = vec2i(textureDimensions(he));
  var s = 0.0;
  for (var j = -2; j <= 2; j++) { for (var i = -2; i <= 2; i++) { s += wv(q + vec2i(i, j), sz); } }
  return vec4f(s / 25.0, 0.0, 0.0, 1.0);
}
