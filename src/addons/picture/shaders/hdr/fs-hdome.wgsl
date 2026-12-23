//! FS_HDOME: «купол»: расстояние внутри яркого пятна до его края (блоки 4×4, кадр 1/4)
struct DM { ax: i32, r: i32, p0: i32, p1: i32 };
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var<uniform> mu: DM;
fn ins(q: vec2i) -> bool {
  let hi = vec2i(textureDimensions(tex)) - vec2i(1);
  return textureLoad(tex, clamp(q, vec2i(0), hi), 0).b >= 0.5;
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let R = f32(mu.r);
  if (mu.ax == 0) {                                 // в строке: расстояние до первого неяркого, дальше смотреть незачем
    if (!ins(q)) { return vec4f(0.0, 0.0, 0.0, 1.0); }
    var d = R;
    for (var i = 1; i <= 32; i++) {
      if (!(ins(q + vec2i(i, 0)) && ins(q - vec2i(i, 0)))) { d = min(d, f32(i)); break; }
    }
    return vec4f(d, 0.0, 0.0, 1.0);
  }
  // в столбце: от центра наружу, и только пока j² меньше уже найденного (дальше ближе не будет)
  let hi = vec2i(textureDimensions(tex)) - vec2i(1);
  let d0 = textureLoad(tex, q, 0).r;
  var m = min(R * R * 2.0, d0 * d0);
  for (var j = 1; j <= 32; j++) {
    let j2 = f32(j * j);
    if (j2 >= m) { break; }
    let a = textureLoad(tex, clamp(q + vec2i(0, j), vec2i(0), hi), 0).r;
    let b = textureLoad(tex, clamp(q - vec2i(0, j), vec2i(0), hi), 0).r;
    m = min(m, min(a * a, b * b) + j2);
  }
  return vec4f(sqrt(m), 0.0, 0.0, 1.0);
}
