//! FS_WARP: кадр между A и B в положении x: ближайший настоящий кадр, сдвинутый по своему потоку, смешан со вторым весом по x; где фон закрыт, берётся только видимый
struct WU { a: vec4f, b: vec4f, c: vec4f };      // a: x, -, -, поток пары годен; b: пиксель уровня потока в uv, uv в поток; c: пиксель кадра в uv
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var ta: texture_2d<f32>;
@group(0) @binding(2) var tb: texture_2d<f32>;
@group(0) @binding(3) var fab: texture_2d<f32>;
@group(0) @binding(4) var fba: texture_2d<f32>;
@group(0) @binding(5) var<uniform> w: WU;
@group(0) @binding(6) var<storage, read> fst: array<f32, 16>;
@group(0) @binding(7) var cnf: texture_2d<f32>;
fn cA(uv: vec2f) -> vec3f { return textureSampleLevel(ta, samp, uv, 0.0).rgb; }
fn cB(uv: vec2f) -> vec3f { return textureSampleLevel(tb, samp, uv, 0.0).rgb; }
fn cF(uv: vec2f, back: bool) -> vec3f { if (back) { return cB(uv); } return cA(uv); }
// поток в долях кадра: от A к B, при back от B к A
fn flowAt(uv: vec2f, back: bool) -> vec2f {
  if (back) { return textureSampleLevel(fba, samp, uv * w.b.zw, 0.0).xy * w.b.xy; }
  return textureSampleLevel(fab, samp, uv * w.b.zw, 0.0).xy * w.b.xy;
}
// (годен поток от A, годен поток от B, насколько сдвигать)
fn conf(uv: vec2f) -> vec3f { return textureSampleLevel(cnf, samp, uv * w.b.zw, 0.0).xyz; }
// откуда брать цвет в точке uv на расстоянии s (в долях пары) от своего кадра: два шага по собственному потоку кадра
fn pick(uv: vec2f, s: f32, back: bool) -> vec2f {
  var v = flowAt(uv, back);
  v = flowAt(uv - s * v, back);
  v = flowAt(uv - s * v, back);
  return uv - s * v;
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let uv = vin.uv;
  let x = w.a.x;
  let back = x >= 0.5;
  let gate = w.a.w * fst[1] * (1.0 - fst[11]);
  if (gate <= 0.001) { return vec4f(cF(uv, back), 1.0); }
  let d = select(x, 1.0 - x, back);
  let stl = stillNear(uv, w.c.xy);
  let q = conf(uv).z * gate;
  // сомневаемся: меньше сдвиг, а не смесь двух кадров
  let s = d * q * (1.0 - stl);
  let y = pick(uv, s, back);
  var col = cF(y, back);
  if (s > 0.001) {
    let cy = conf(y);
    var okC = select(cy.x, cy.y, back);
    // в своём кадре под вектором надпись, а здесь её нет: не тащим букву за фоном
    if (length((y - uv) / w.c.xy) > 2.0) { okC *= 1.0 - still(y, w.c.xy) * (1.0 - stl); }
    if (okC < 0.995) {
      // точка своего кадра пропадает в соседнем или вектор ложный: берём соседний, если там поток годен
      let n = pick(uv, 1.0 - s, !back);
      let cn = conf(n);
      col = mix(col, cF(n, !back), (1.0 - okC) * select(cn.x, cn.y, !back) * q);
    }
  }
  // второй кадр весом по x, чтобы посередине пары картинка не перескакивала: сдвинутый, а если сдвига нет, на месте (кроме надписей)
  if (s > 0.001) {
    col = mix(col, cF(pick(uv, (1.0 - d) * q * (1.0 - stl), !back), !back), d);
  } else if (stl < 0.5) {
    col = mix(col, cF(uv, !back), d);
  }
  return vec4f(col, 1.0);
}
