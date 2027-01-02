//! COMMON: общие функции всех шейдеров: цвет, OKLab, выборки
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var o: VO;
  o.pos = vec4f(p[i], 0.0, 1.0);
  o.uv = vec2f((p[i].x + 1.0) * 0.5, (1.0 - p[i].y) * 0.5);
  return o;
}
fn luma(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn hash(q: vec2f) -> f32 { return fract(sin(dot(q, vec2f(127.1, 311.7))) * 43758.5453); }
// зерно (сильнее в полутонах) и итоговое ограничение
fn addGrain(c0: vec3f, pos: vec2f, grain: f32, frame: f32, hi: f32) -> vec3f {
  var c = c0;
  if (grain > 0.0) {
    let l = clamp(luma(c), 0.0, 1.0);
    let n = hash(pos + vec2f(frame * 17.0, frame * 31.0)) - 0.5;
    c = c + vec3f(n * grain * 4.0 * l * (1.0 - l));
  }
  return clamp(c, vec3f(0.0), vec3f(hi));
}
// пятно зерна σ ≈ 0,8 точки с разбросом 1: гаусс 3×3 по белому шуму
fn softGrain(pos: vec2f, shift: vec2f) -> f32 {
  var n = 0.0;
  for (var j = 0; j < 3; j++) {
    for (var i = 0; i < 3; i++) { n += select(0.2, 0.6, i == 1) * select(0.2, 0.6, j == 1) * (hash(pos + vec2f(f32(i - 1), f32(j - 1)) + shift) - 0.5); }
  }
  return n * 7.87;
}
/*@include color.wgsl*/
fn toSrgb(c: vec3f) -> vec3f { return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308)); }
fn fromOklab(o: vec3f) -> vec3f {
  let l = o.x + 0.3963377774 * o.y + 0.2158037573 * o.z;
  let m = o.x - 0.1055613458 * o.y - 0.0638541728 * o.z;
  let s = o.x - 0.0894841775 * o.y - 1.2914855480 * o.z;
  let l3 = l * l * l;
  let m3 = m * m * m;
  let s3 = s * s * s;
  return vec3f( 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
               -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
               -0.0041960771 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3);
}
// из гаммы не выходим обрезанием: цвет сжимается к серому той же яркости
fn toGamut(lin: vec3f) -> vec3f {
  let y = clamp(luma(lin), 0.0, 1.0);
  let lo = min(lin.r, min(lin.g, lin.b));
  let hi = max(lin.r, max(lin.g, lin.b));
  var kc = 1.0;
  if (lo < 0.0) { kc = min(kc, y / max(y - lo, 1e-5)); }
  if (hi > 1.0) { kc = min(kc, (1.0 - y) / max(hi - y, 1e-5)); }
  return vec3f(y) + (lin - vec3f(y)) * kc;
}
struct P {
  detail: f32, sharp: f32, grain: f32, frame: f32,
  split: f32, shadowK: f32, blackPt: f32, debandThr: f32,
  texel: vec2f, debandRange: f32, chromaK: f32,
  vibr: f32, _free: f32, coarse: f32, dhOmega: f32,
  dhA: vec4f,                       // rgb = свет атмосферы, a = t0
  tone: vec4f,                      // x = гамма, y = контраст, z = насыщенность базы (0 = без изменений)
  scl: vec4f,                       // x = фильтр масштабирования (0 билинейный, 2 Lanczos-2, 4 RAVU), z = ширина вывода
  hdr: vec4f,                       // x = сила HDR 0..1, y = потолок (линейный множитель), z = защита нижней зоны, w = шторка «без HDR» (слева обрабатываем так же, как справа)
  hdr2: vec4f,                      // x = показать маску, y = нижняя граница «верхней яркости» (относительно сцены), z = сила «Огня» после кривой, w = усиление свечения
  hdr3: vec4f,                      // x = 1 / число блоков карты (для доли площади огня и вспышки), y = порог «блика» (близко к белому, не ниже 0,84)
  hdr4: vec4f,                      // x = противотень, y = потолок огня и вспышки при ударе в звуке, z = множитель свечения, w = множитель вспышки (без удара < 1)
  hdr5: vec4f,                      // x = предвспышка (затемнение окружения), y = 1: звук ↔ вспышка работает, zw = поправка размера холста к размеру картинки в <video>
};
