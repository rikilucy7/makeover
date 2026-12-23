//! FS_XDOWN: dual Kawase: вниз (в два раза меньше), 5 выборок
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(src));
  let uv = vin.uv;
  let s = textureSampleLevel(src, samp, uv, 0.0) * 4.0
    + textureSampleLevel(src, samp, uv + vec2f(-t.x, -t.y), 0.0) + textureSampleLevel(src, samp, uv + vec2f(t.x, -t.y), 0.0)
    + textureSampleLevel(src, samp, uv + vec2f(-t.x, t.y), 0.0) + textureSampleLevel(src, samp, uv + vec2f(t.x, t.y), 0.0);
  return s * 0.125;
}
