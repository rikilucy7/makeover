//! FS_FPN: следующий уровень пирамиды: среднее 2×2 родителя + градиент
@group(0) @binding(0) var src: texture_2d<f32>;
fn Yb(c0: vec2i) -> f32 {
  let d = vec2i(textureDimensions(src));
  let dl = (d + vec2i(1)) / 2;
  let c = clamp(c0, vec2i(0), dl - vec2i(1)) * 2;
  let m = d - vec2i(1);
  return (textureLoad(src, clamp(c, vec2i(0), m), 0).r + textureLoad(src, clamp(c + vec2i(1, 0), vec2i(0), m), 0).r
        + textureLoad(src, clamp(c + vec2i(0, 1), vec2i(0), m), 0).r + textureLoad(src, clamp(c + vec2i(1, 1), vec2i(0), m), 0).r) * 0.25;
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let c = vec2i(vin.pos.xy);
  return vec4f(Yb(c), (Yb(c + vec2i(1, 0)) - Yb(c - vec2i(1, 0))) * 0.5, (Yb(c + vec2i(0, 1)) - Yb(c - vec2i(0, 1))) * 0.5, 0.0);
}
