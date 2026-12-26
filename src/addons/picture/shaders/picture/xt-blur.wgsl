//! «Экстра»: гаусс по одной оси в два слоя: широкий (σ 5 точек = 40 px при 1080p) для цвета и халации, узкий (σ 1,5) для халации
@group(0) @binding(0) var wide: texture_2d<f32>;
@group(0) @binding(1) var near: texture_2d<f32>;
@group(0) @binding(2) var<uniform> u: vec4f;      // xy = ось, z = 1: узкий слой берётся из альфы широкого (первый проход)

struct Out { @location(0) w: vec4f, @location(1) n: vec4f };

@fragment fn fs(vin: VO) -> Out {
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
  var n = 0.0;
  var nn = 0.0;
  for (var i = -4; i <= 4; i++) {
    let k = exp(-f32(i * i) / 4.5);
    let p = clamp(q + d * i, vec2i(0), top);
    n += k * select(textureLoad(near, p, 0).r, textureLoad(wide, p, 0).a, u.z > 0.5);
    nn += k;
  }
  return Out(w / wn, vec4f(n / nn));
}
