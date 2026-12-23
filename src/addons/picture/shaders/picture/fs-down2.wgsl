//! FS_DOWN2: Крупная яркость для «Объёма»: кадр 1/16 (Y, Y²) из qY
struct D { texel: vec2f, pad: vec2f };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> d: D;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let t = d.texel;
  let a = textureSampleLevel(tex, samp, vin.uv + vec2f(-t.x, -t.y), 0.0).rg;
  let b = textureSampleLevel(tex, samp, vin.uv + vec2f( t.x, -t.y), 0.0).rg;
  let c = textureSampleLevel(tex, samp, vin.uv + vec2f(-t.x,  t.y), 0.0).rg;
  let e = textureSampleLevel(tex, samp, vin.uv + vec2f( t.x,  t.y), 0.0).rg;
  return vec4f((a + b + c + e) * 0.25, 0.0, 1.0);
}
