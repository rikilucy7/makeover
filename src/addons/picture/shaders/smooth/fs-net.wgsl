//! FS_NET: кадр между A и B в положении x по потоку и маске сети (посчитаны при ½): точка вдоль пути, цвет из двух полных кадров
struct NU { a: vec4f };      // a: x, пара движется
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var ta: texture_2d<f32>;
@group(0) @binding(2) var tb: texture_2d<f32>;
@group(0) @binding(3) var tf: texture_2d<f32>;      // поток из середины пары в A (xy) и в B (zw), в долях кадра
@group(0) @binding(4) var tm: texture_2d<f32>;      // доля A
@group(0) @binding(5) var<uniform> w: NU;
@group(0) @binding(6) var<storage, read> verdict: array<u32, 4>;
fn flow(uv: vec2f) -> vec4f { return textureSampleLevel(tf, samp, uv, 0.0); }
fn cA(uv: vec2f) -> vec3f { return textureSampleLevel(ta, samp, uv, 0.0).rgb; }
fn cB(uv: vec2f) -> vec3f { return textureSampleLevel(tb, samp, uv, 0.0).rgb; }
// неподвижная надпись: сеть тащит её за фоном, поэтому буквы и кайма вокруг берутся на месте
fn held(uv: vec2f) -> f32 {
  let here = same(uv);
  if (here <= 0.0) { return 0.0; }
  return here * stillNear(uv, 1.0 / vec2f(textureDimensions(ta)));
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let uv = vin.uv;
  let x = w.a.x;
  var kind = 3u;                                     // пара без движения: ближайший настоящий кадр
  if (w.a.y > 0.5) { kind = verdict[0]; }
  // повтор показывает A, склейка и пара без движения меняют кадр на середине
  if (kind == 1u || x < 0.002) { return vec4f(cA(uv), 1.0); }
  if (kind != 0u || x > 0.998) {
    if (x < 0.5) { return vec4f(cA(uv), 1.0); }
    return vec4f(cB(uv), 1.0);
  }
  // через точку uv в момент x проходит то, что в середине пары было в q
  var q = uv;
  for (var i = 0; i < 3; i++) { let f = flow(q); q = uv + (0.5 - x) * (f.zw - f.xy); }
  let f = flow(q);
  let v = f.zw - f.xy;
  let bend = (f.xy + 0.5 * v) * (x * (1.0 - x) * 4.0);      // отклонение пути от прямой между A и B
  let m = textureSampleLevel(tm, samp, q, 0.0).r;
  let ka = m * (1.0 - x);
  let kb = (1.0 - m) * x;
  let col = mix(cB(uv + (1.0 - x) * v + bend), cA(uv - x * v + bend), ka / (ka + kb + 1e-6));
  return vec4f(mix(col, mix(cA(uv), cB(uv), x), held(uv)), 1.0);
}
