//! FS_DOWN: Кадр 1/4: (Y, Y²) — 4 билинейных выборки = среднее 4×4
struct D { texel: vec2f, pad: vec2f };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var<uniform> d: D;
fn y(uv: vec2f) -> f32 { return luma(textureSampleBaseClampToEdge(src, samp, uv).rgb); }
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let t = d.texel;
  let a = y(vin.uv + vec2f(-t.x, -t.y));
  let b = y(vin.uv + vec2f( t.x, -t.y));
  let c = y(vin.uv + vec2f(-t.x,  t.y));
  let e = y(vin.uv + vec2f( t.x,  t.y));
  return vec4f((a + b + c + e) * 0.25, (a * a + b * b + c * c + e * e) * 0.25, 0.0, 1.0);
}
