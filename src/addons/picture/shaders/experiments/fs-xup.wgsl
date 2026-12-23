//! FS_XUP: dual Kawase: вверх, 8 выборок грубого уровня + тот же уровень более мелкого
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var coarse: texture_2d<f32>;
@group(0) @binding(2) var fine: texture_2d<f32>;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(coarse));
  let uv = vin.uv;
  let ax = textureSampleLevel(coarse, samp, uv + vec2f(2.0 * t.x, 0.0), 0.0) + textureSampleLevel(coarse, samp, uv - vec2f(2.0 * t.x, 0.0), 0.0)
         + textureSampleLevel(coarse, samp, uv + vec2f(0.0, 2.0 * t.y), 0.0) + textureSampleLevel(coarse, samp, uv - vec2f(0.0, 2.0 * t.y), 0.0);
  let dg = textureSampleLevel(coarse, samp, uv + vec2f(t.x, t.y), 0.0) + textureSampleLevel(coarse, samp, uv + vec2f(-t.x, t.y), 0.0)
         + textureSampleLevel(coarse, samp, uv + vec2f(t.x, -t.y), 0.0) + textureSampleLevel(coarse, samp, uv + vec2f(-t.x, -t.y), 0.0);
  return textureSampleLevel(fine, samp, uv, 0.0) * 0.45 + (ax + dg * 2.0) * (1.0 / 12.0) * 1.05;
}
