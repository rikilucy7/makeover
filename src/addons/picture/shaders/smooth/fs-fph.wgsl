//! FS_FPH: уровень 1/2 кадра («Классика+»): (I, Ix, Iy) прямо из видео
struct HU { texel: vec2f, pad: vec2f };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var<uniform> hu: HU;
fn yy(uv: vec2f) -> f32 { return luma(textureSampleBaseClampToEdge(src, samp, uv).rgb); }
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let t = hu.texel;
  return vec4f(yy(vin.uv), (yy(vin.uv + vec2f(t.x, 0.0)) - yy(vin.uv - vec2f(t.x, 0.0))) * 0.5, (yy(vin.uv + vec2f(0.0, t.y)) - yy(vin.uv - vec2f(0.0, t.y))) * 0.5, 0.0);
}
