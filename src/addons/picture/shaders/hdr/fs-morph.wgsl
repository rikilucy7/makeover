//! FS_MORPH: морфология по максимуму «яркости для HDR» в блоке (кадр 1/4): серая эрозия (минимум), затем дилатация (максимум) одного радиуса = открытие
struct M { dir: vec2i, r: i32, mode: i32, ch: i32, p0: i32, p1: i32, p2: i32 };
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var<uniform> mu: M;
fn rd(q: vec2i) -> f32 { let t = textureLoad(tex, q, 0); return select(t.r, t.b, mu.ch == 1); }
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let hi = vec2i(textureDimensions(tex)) - vec2i(1);
  let dil = mu.mode == 1;
  var m = select(1.0, 0.0, dil);
  for (var i = -mu.r; i <= mu.r; i++) {
    let v = rd(clamp(q + mu.dir * i, vec2i(0), hi));
    m = select(min(m, v), max(m, v), dil);
  }
  return vec4f(m, 0.0, 0.0, 1.0);
}
