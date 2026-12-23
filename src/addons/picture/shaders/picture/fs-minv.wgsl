//! FS_MINV: второй проход минимума (по вертикали) = тёмный канал D
@group(0) @binding(0) var tmp: texture_2d<f32>;
@group(0) @binding(1) var qy: texture_2d<f32>;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let hi = vec2i(textureDimensions(tmp)) - vec2i(1);
  var m = 1.0;
  for (var i = -7; i <= 7; i++) {
    m = min(m, textureLoad(tmp, clamp(q + vec2i(0, i), vec2i(0), hi), 0).r);
  }
  let yy = textureLoad(qy, q, 0).rg;
  return vec4f(yy.x, yy.y, m, yy.x * m);
}
