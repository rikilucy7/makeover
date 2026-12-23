//! FS_MINH: локальный минимум по одной оси (радиус 7 пикселей кадра 1/4 → окно 15)
struct M { dir: vec2i, pad: vec2i };
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var<uniform> mu: M;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let hi = vec2i(textureDimensions(tex)) - vec2i(1);
  var m = 1.0;
  for (var i = -7; i <= 7; i++) {
    m = min(m, textureLoad(tex, clamp(q + mu.dir * i, vec2i(0), hi), 0).a);
  }
  return vec4f(m, 0.0, 0.0, 1.0);
}
