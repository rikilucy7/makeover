//! «Экстра»: ручки поверх кадра; вставляется в главный проход только в варианте EXTRA (xtPatchMain в extra.js)
struct XT {
  k0: vec4f,      // HDR из кадра, плотность, цвет врозь, тонирование (всё 0..1)
  k1: vec4f,      // забрать цвет, «Глаз», 1 = включён HDR (света не сжимаем)
  want: vec4f,    // запомненный цвет: μa, μb, σa, σb
};
@group(0) @binding(12) var<uniform> xt: XT;
@group(0) @binding(13) var xWide: texture_2d<f32>;   // кадр 240 px: rgb = цвет вокруг (σ 40 px)
@group(0) @binding(15) var<storage, read> xsv: array<f32>;   // числа плана (xt-stat): [0..3] цвет, [4] медиана, [5] сколько замеров

fn xRgb(lin: vec3f) -> vec3f { return toSrgb(clamp(lin, vec3f(0.0), vec3f(1.0))); }

// col = готовый цвет после «Тона базы»; labO, y, base = исходный пиксель и его гладкая основа (guided filter)
fn xtra(col: vec3f, uv: vec2f, labO: vec3f, y: f32, base: f32) -> vec3f {
  let hdrOn = xt.k1.z;
  var c = clamp(col, vec3f(0.0), vec3f(1.0));
  var bx = clamp(luma(c) - (y - base), 0.0, 1.0);    // основа того цвета, что есть сейчас

  // HDR из одного кадра: тени приподнять, света придержать (на HDR-экране света не трогаем: их поднимет HDR)
  let hk = xt.k0.x;
  if (hk > 0.0) {
    let g = exp2(hk * (0.9 * smoothstep(0.02, 0.10, bx) * (1.0 - smoothstep(0.16, 0.42, bx)) - 0.45 * (1.0 - hdrOn) * smoothstep(0.60, 0.95, bx)));
    c = clamp(vec3f(bx) + (c - vec3f(bx)) * (1.0 + 0.35 * hk), vec3f(0.0), vec3f(1.0));
    c = xRgb(toLin(c) * g);
    bx = xRgb(toLin(vec3f(bx)) * g).x;
  }
  let det = luma(c) - bx;

  var lab = oklab(toLin(c));
  let skin = skinOf(lab);
  // цвет врозь: цвет пикселя отталкивается от цвета вокруг (разница берётся по исходному кадру)
  // в самых светлых местах выключено: у почти выбитого белого отталкивание давало зелёные пятна
  if (xt.k0.z > 0.0) {
    let around = oklab(toLin(textureSampleLevel(xWide, samp, uv, 0.0).rgb));
    let d = labO.yz - around.yz;
    let m = xt.k0.z * 0.9 * (1.0 - 0.75 * skin) * smoothstep(0.10, 0.30, lab.x) * (1.0 - smoothstep(0.80, 0.90, lab.x)) * (1.0 - smoothstep(0.06, 0.20, length(d)));
    lab = vec3f(lab.x, lab.yz + d * m);
  }
  // забрать цвет (Рейнхард только по a, b): числа текущего плана переходят в запомненные
  if (xt.k1.x > 0.0 && xsv[5] > 0.0) {
    let mu = vec2f(xsv[0], xsv[1]);
    let sd = max(vec2f(xsv[2], xsv[3]), vec2f(1e-4));
    let goal = (lab.yz - mu) * clamp(xt.want.zw / sd, vec2f(0.7), vec2f(1.4)) + xt.want.xy;
    lab = vec3f(lab.x, mix(lab.yz, goal, xt.k1.x * (1.0 - 0.5 * skin)));
  }
  // плотность: насыщенные цвета темнее, бледные чуть цветнее
  if (xt.k0.y > 0.0) {
    let ch = length(lab.yz);
    let g = 1.0 + xt.k0.y * 0.25 * smoothstep(0.02, 0.08, ch) * (1.0 - smoothstep(0.12, 0.24, ch)) * (1.0 - skin);
    lab = vec3f(lab.x * (1.0 - xt.k0.y * 0.28 * smoothstep(0.03, 0.20, ch) * (1.0 - 0.75 * skin)), lab.yz * g);
  }
  // раздельное тонирование
  if (xt.k0.w > 0.0) {
    let s = (1.0 - smoothstep(0.15, 0.55, lab.x)) * smoothstep(0.0, 0.12, lab.x);
    let h = smoothstep(0.50, 0.90, lab.x);
    lab += xt.k0.w * vec3f(0.0, -0.012 * s + 0.007 * h * (1.0 - skin), -0.022 * s + 0.022 * h * (1.0 - 0.6 * skin));
  }
  var o = xRgb(toGamut(fromOklab(lab)));

  // «Глаз»: как если бы сцена была ярче экрана в G раз: контраст основы вокруг медианы, цвет и детали чуть больше
  if (xt.k1.y > 0.0) {
    let lg = log2(1.0 + 99.0 * xt.k1.y * xt.k1.y);
    let med = select(0.25, clamp(xsv[4], 0.05, 0.5), xsv[5] > 0.0);
    let gam = 1.0 + 0.055 * lg;
    let chm = exp2(lg / 12.0);
    let Y = luma(o);
    let b = max(clamp(Y - det, 0.0, 1.0), 1e-4);
    var b2 = med * pow(b / med, gam);
    b2 += (b - b2) * 0.45 * (1.0 - smoothstep(0.02, 0.16, b));      // половину потери в тенях возвращаем
    if (b2 > 0.72 && hdrOn < 0.5) { b2 = 0.72 + 0.28 * (1.0 - exp(-(b2 - 0.72) / 0.28)); }   // плечо вместо упора в белое
    let lb = oklab(toLin(o));
    let sk = skinOf(lb);
    let dd = Y - b;
    let dg = select(1.0, max(0.4, 1.0 + 0.10 * lg * (1.0 - 0.7 * sk)), abs(dd) > 0.006);
    let y2 = clamp(b2 + dd * dg * clamp(b2 / b, 0.6, 1.3), 0.0, 1.0);
    let l2 = clamp(lb.x + (y2 - Y) * 0.92, 0.0, 1.0);
    let f = max(0.5, 1.0 + (chm - 1.0) * (1.0 - 0.65 * sk) * (1.0 - 0.7 * smoothstep(0.12, 0.26, length(lb.yz))) * smoothstep(0.12, 0.3, lb.x));
    o = xRgb(toGamut(fromOklab(vec3f(l2, lb.yz * f))));
  }
  return clamp(o, vec3f(0.0), vec3f(1.0));
}
