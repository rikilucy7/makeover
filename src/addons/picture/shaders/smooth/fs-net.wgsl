//! FS_NET: кадр между A и B в положении t по потоку и маске сети (посчитаны при ½): точка вдоль пути, цвет из двух полных кадров.
//! Где сеть сомневается (сдвинутые кадры расходятся), движение короче и видна одна поза: иначе рука накладывается сама на себя
struct NU { a: vec4f };      // a: t, пара движется, смаз, точная выборка 0…1
// доля сомнения сети в расчёте кадра: с целым быстрые сцены дальше от настоящего кадра. Смаз берёт сомнение целиком
const DOUBT = 0.5;
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var ta: texture_2d<f32>;
@group(0) @binding(2) var tb: texture_2d<f32>;
@group(0) @binding(3) var tf: texture_2d<f32>;      // поток из середины пары в A (xy) и в B (zw), в долях кадра
@group(0) @binding(4) var tm: texture_2d<f32>;      // доля A (r) и сомнение сети 0…1 (g)
@group(0) @binding(5) var<uniform> w: NU;
@group(0) @binding(6) var<storage, read> verdict: array<u32, 4>;
fn flow(uv: vec2f) -> vec4f { return textureSampleLevel(tf, samp, uv, 0.0); }
fn cA(uv: vec2f) -> vec3f { return textureSampleLevel(ta, samp, uv, 0.0).rgb; }
fn cB(uv: vec2f) -> vec3f { return textureSampleLevel(tb, samp, uv, 0.0).rgb; }
// цвет по сдвигу: доля f от точной выборки, обычная между точками мылит. Где сеть сомневается, f мало: резкая ошибка заметнее мягкой
fn moved(img: texture_2d<f32>, uv: vec2f, f: f32) -> vec3f {
  if (f >= 1.0) { return sharp(img, uv * vec2f(textureDimensions(img))).rgb; }
  let plain = textureSampleLevel(img, samp, uv, 0.0).rgb;
  if (f <= 0.0) { return plain; }
  return mix(plain, sharp(img, uv * vec2f(textureDimensions(img))).rgb, f);
}
// неподвижная надпись: сеть тащит её за фоном, поэтому буквы и кайма вокруг берутся на месте
fn held(uv: vec2f) -> f32 {
  let here = same(uv);
  if (here <= 0.0) { return 0.0; }
  return here * stillNear(uv, 1.0 / vec2f(textureDimensions(ta)));
}
// смаз: среднее 9 проб вдоль движения, step = вся длина в долях кадра
fn smear(src: texture_2d<f32>, uv: vec2f, step: vec2f) -> vec3f {
  var c = vec3f(0.0);
  for (var i = 0; i < 9; i++) { c += textureSampleLevel(src, samp, uv + (f32(i) / 8.0 - 0.5) * step, 0.0).rgb; }
  return c / 9.0;
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let uv = vin.uv;
  let t = w.a.x;
  var kind = 3u;                                     // пара без движения: ближайший настоящий кадр
  if (w.a.y > 0.5) { kind = verdict[0]; }
  // повтор показывает A, склейка и пара без движения меняют кадр на середине
  if (kind == 1u || t < 0.002) { return vec4f(cA(uv), 1.0); }
  if (kind != 0u || t > 0.998) {
    if (t < 0.5) { return vec4f(cA(uv), 1.0); }
    return vec4f(cB(uv), 1.0);
  }
  let doubt = textureSampleLevel(tm, samp, uv, 0.0).g;  // сомнение сети
  let k = doubt * DOUBT;
  // положение в этой точке: при сомнении ближе к настоящему кадру
  let x = select(1.0 - (1.0 - t) * (1.0 - 0.5 * k), t * (1.0 - 0.5 * k), t < 0.5);
  // через точку uv в момент x проходит то, что в середине пары было в q
  var q = uv;
  for (var i = 0; i < 3; i++) { let f = flow(q); q = uv + (0.5 - x) * (f.zw - f.xy); }
  let f = flow(q);
  let v = f.zw - f.xy;
  let bend = (f.xy + 0.5 * v) * (x * (1.0 - x) * 4.0);      // отклонение пути от прямой между A и B
  let m = textureSampleLevel(tm, samp, q, 0.0).r;
  let ka = m * (1.0 - x);
  let kb = (1.0 - m) * x;
  var share = ka / (ka + kb + 1e-6);
  // при сомнении поза выбирается одна: чем оно сильнее, тем круче переход от A к B. У самой середины пары сторона тоже одна (0,54)
  if (k > 0.0) {
    let y = select(t, mix(t, 0.54, k), abs(t - 0.5) < 0.04);
    let c = clamp(m, 0.001, 0.999);
    share = 1.0 / (1.0 + (1.0 - c) / c * pow((y + 0.001) / (1.001 - y), 1.0 + 11.0 * k));
  }
  let pa = uv - x * v + bend;
  let pb = uv + (1.0 - x) * v + bend;
  var col: vec3f;
  if (w.a.z > 0.0 && k > 0.0) {      // где сеть сомневается, край размыт вдоль пути: до половины пути за пару, не длиннее 64 точек
    let dims = vec2f(textureDimensions(ta));
    let path = v * dims;
    let len = length(path);
    let step = path / max(len, 0.001) * min(0.5 * len * doubt, 64.0) / dims;
    col = mix(smear(tb, pb, step), smear(ta, pa, step), share);
  } else {
    let fine = w.a.w * (1.0 - k);
    col = mix(moved(tb, pb, fine), moved(ta, pa, fine), share);
  }
  return vec4f(mix(col, mix(cA(uv), cB(uv), t), held(uv)), 1.0);
}
