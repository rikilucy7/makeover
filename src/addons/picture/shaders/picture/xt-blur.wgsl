//! «Экстра»: гаусс по одной оси (σ 5 точек = 40 px при 1080p) для «Цвета врозь»
@group(0) @binding(0) var wide: texture_2d<f32>;
@group(0) @binding(1) var<uniform> u: vec4f;      // xy = ось

@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let d = vec2i(u.xy);
  let top = vec2i(textureDimensions(wide)) - 1;
  var w = vec4f(0.0);
  var wn = 0.0;
  for (var i = -12; i <= 12; i++) {
    let k = exp(-f32(i * i) / 50.0);
    w += textureLoad(wide, clamp(q + d * i, vec2i(0), top), 0) * k;
    wn += k;
  }
  return w / wn;
}
