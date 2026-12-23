//! FS_DHDOWN: Дымка (dark channel prior), всё в кадре 1/4
struct D { texel: vec2f, pad: vec2f };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var<uniform> d: D;
fn s(uv: vec2f) -> vec4f {
  let c = textureSampleBaseClampToEdge(src, samp, uv).rgb;
  return vec4f(c, min(c.r, min(c.g, c.b)));
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let t = d.texel;
  let a = s(vin.uv + vec2f(-t.x, -t.y));
  let b = s(vin.uv + vec2f( t.x, -t.y));
  let c = s(vin.uv + vec2f(-t.x,  t.y));
  let e = s(vin.uv + vec2f( t.x,  t.y));
  return vec4f((a.rgb + b.rgb + c.rgb + e.rgb) * 0.25, min(min(a.w, b.w), min(c.w, e.w)));
}
