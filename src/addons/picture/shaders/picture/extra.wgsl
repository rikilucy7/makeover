//! «Экстра»: ручки и стили поверх кадра; вставляется в главный проход только в варианте EXTRA (xtPatchMain в extra.js)
struct XT {
  k0: vec4f,      // HDR из кадра, плотность, цвет врозь, тонирование (всё 0..1)
  k1: vec4f,      // забрать цвет, халация, спад светов, чистые тени
  k2: vec4f,      // «Глаз», память о цвете, S-кривая стиля, насыщенность стиля
  k3: vec4f,      // ч/б, подъём чёрного, 1 = включён HDR (света не сжимаем), «HDR из кадра» для зерна в тенях
  k4: vec4f,      // добавка (a, b) в тени и в света
  want: vec4f,    // запомненный цвет: μa, μb, σa, σb
  k5: vec4f,      // x = зерно стиля, y = 1: «Авто» не пускает света в белое, z = спокойный фон
};
@group(0) @binding(12) var<uniform> xt: XT;
@group(0) @binding(13) var xWide: texture_2d<f32>;   // кадр 240 px: rgb = цвет вокруг (σ 40 px), a = избыток яркости широко
@group(0) @binding(14) var xNear: texture_2d<f32>;   // избыток яркости узко (σ 12 px)
@group(0) @binding(15) var<storage, read> xsv: array<f32>;   // числа плана (xt-stat): [0..3] цвет, [4] медиана, [5] сколько замеров

fn xSkin(lab: vec3f) -> f32 {
  let hue = atan2(lab.z, lab.y);
  let ch = length(lab.yz);
  return smoothstep(0.30, 0.50, hue) * (1.0 - smoothstep(1.25, 1.45, hue))
       * smoothstep(0.015, 0.035, ch) * (1.0 - smoothstep(0.16, 0.22, ch))
       * smoothstep(0.25, 0.40, lab.x) * (1.0 - smoothstep(0.88, 0.97, lab.x));
}
// из гаммы не выходим обрезанием: цвет сжимается к серому той же яркости
fn xGamut(lin: vec3f) -> vec3f {
  let y = clamp(luma(lin), 0.0, 1.0);
  let lo = min(lin.r, min(lin.g, lin.b));
  let hi = max(lin.r, max(lin.g, lin.b));
  var kc = 1.0;
  if (lo < 0.0) { kc = min(kc, y / max(y - lo, 1e-5)); }
  if (hi > 1.0) { kc = min(kc, (1.0 - y) / max(hi - y, 1e-5)); }
  return vec3f(y) + (lin - vec3f(y)) * kc;
}
fn xRgb(lin: vec3f) -> vec3f { return toSrgb(clamp(lin, vec3f(0.0), vec3f(1.0))); }

// на сколько повернуть оттенок hue к привычному (градусы: центр, ширина захвата)
fn xPull(hue: f32, at: f32, width: f32, k: f32) -> f32 {
  let e = (hue - radians(at) + 9.4247780) % 6.2831853 - 3.1415927;
  return -e * k * (1.0 - smoothstep(radians(width * 0.5), radians(width), abs(e)));
}

// col = готовый цвет после «Тона базы»; labO, y, base = исходный пиксель и его гладкая основа (guided filter)
fn xtra(col: vec3f, uv: vec2f, labO: vec3f, y: f32, base: f32) -> vec3f {
  let hdrOn = xt.k3.z;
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
  var det = luma(c) - bx;
  // спокойный фон: мелкую рябь там, где настоящих деталей нет, гасим
  if (xt.k5.z > 0.0) {
    let drop = det * xt.k5.z * (1.0 - smoothstep(0.006, 0.030, abs(det)));
    c = clamp(c - vec3f(drop), vec3f(0.0), vec3f(1.0));
    det -= drop;
  }

  var lab = oklab(toLin(c));
  let skin = xSkin(lab);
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
  // память о цвете: зелень, небо и кожа к привычным оттенкам
  if (xt.k2.y > 0.0) {
    let ch = length(lab.yz);
    let hue = (atan2(lab.z, lab.y) + 6.2831853) % 6.2831853;
    let turn = xt.k2.y * smoothstep(0.02, 0.06, ch) * (xPull(hue, 137.0, 32.0, 0.55) + xPull(hue, 245.0, 35.0, 0.45) + xPull(hue, 55.0, 26.0, 0.35));
    lab = vec3f(lab.x, lab.y * cos(turn) - lab.z * sin(turn), lab.y * sin(turn) + lab.z * cos(turn));
  }
  // чистые тени: в темноте цвет гасим
  if (xt.k1.w > 0.0) { lab = vec3f(lab.x, lab.yz * (1.0 - xt.k1.w * (1.0 - smoothstep(0.12, 0.34, lab.x)))); }
  // раздельное тонирование
  if (xt.k0.w > 0.0) {
    let s = (1.0 - smoothstep(0.15, 0.55, lab.x)) * smoothstep(0.0, 0.12, lab.x);
    let h = smoothstep(0.50, 0.90, lab.x);
    lab += xt.k0.w * vec3f(0.0, -0.012 * s + 0.007 * h * (1.0 - skin), -0.022 * s + 0.022 * h * (1.0 - 0.6 * skin));
  }
  var lin = xGamut(fromOklab(lab));
  // халация: избыток яркости красно-оранжевым, экранным сложением в линейном свете
  if (xt.k1.y > 0.0) {
    let q = 0.6 * textureSampleLevel(xNear, samp, uv, 0.0).r + 0.4 * textureSampleLevel(xWide, samp, uv, 0.0).a;
    let e = vec3f(1.0, 0.32, 0.10) * (q * xt.k1.y * 0.9 * (1.0 - 0.8 * smoothstep(0.3, 0.8, clamp(luma(lin), 0.0, 1.0))));
    lin = vec3f(1.0) - (vec3f(1.0) - clamp(lin, vec3f(0.0), vec3f(1.0))) * (vec3f(1.0) - clamp(e, vec3f(0.0), vec3f(1.0)));
  }
  var o = xRgb(lin);
  // спад светов: плечо от 0,62, белое остаётся 0,955
  if (xt.k1.z > 0.0 && hdrOn < 0.5) {
    let m = max(o.r, max(o.g, o.b));
    if (m > 0.62) {
      let u = (m - 0.62) / 0.38;
      let s = 0.62 + 0.38 * (u - 0.26 * pow(u, 2.2));
      o *= mix(m, s, xt.k1.z) / m;
    }
  }

  // «Глаз»: как если бы сцена была ярче экрана в G раз: контраст основы вокруг медианы, цвет и детали чуть больше
  if (xt.k2.x > 0.0) {
    let lg = log2(1.0 + 99.0 * xt.k2.x * xt.k2.x);
    let med = select(0.25, clamp(xsv[4], 0.05, 0.5), xsv[5] > 0.0);
    let gam = 1.0 + 0.055 * lg;
    let chm = exp2(lg / 12.0);
    let Y = luma(o);
    let b = max(clamp(Y - det, 0.0, 1.0), 1e-4);
    var b2 = med * pow(b / med, gam);
    b2 += (b - b2) * 0.45 * (1.0 - smoothstep(0.02, 0.16, b));      // половину потери в тенях возвращаем
    if (b2 > 0.72 && hdrOn < 0.5) { b2 = 0.72 + 0.28 * (1.0 - exp(-(b2 - 0.72) / 0.28)); }   // плечо вместо упора в белое
    let lb = oklab(toLin(o));
    let sk = xSkin(lb);
    let dd = Y - b;
    let dg = select(1.0, max(0.4, 1.0 + 0.10 * lg * (1.0 - 0.7 * sk)), abs(dd) > 0.006);
    let y2 = clamp(b2 + dd * dg * clamp(b2 / b, 0.6, 1.3), 0.0, 1.0);
    // «Авто»: цветное и уже яркое не высветляем, выше по яркости такого цвета не бывает, он стал бы белым
    let full = smoothstep(0.66, 0.92, max(o.r, max(o.g, o.b))) * smoothstep(0.03, 0.07, length(lb.yz)) * xt.k5.y;
    let l2 = clamp(lb.x + min(y2 - Y, (y2 - Y) * (1.0 - full)) * 0.92, 0.0, 1.0);
    let f = max(0.5, 1.0 + (chm - 1.0) * (1.0 - 0.65 * sk) * (1.0 - 0.7 * smoothstep(0.12, 0.26, length(lb.yz))) * smoothstep(0.12, 0.3, lb.x));
    o = xRgb(xGamut(fromOklab(vec3f(l2, lb.yz * f))));
  }

  o = xStyle(o, uv);    // оттенки, кривые, виньетка стиля (style.wgsl)

  // общий тон стиля: S-кривая по яркости вокруг медианы, цветность, добавка в тени и света, подъём чёрного
  if (xt.k2.z != 0.0 || xt.k2.w != 0.0 || xt.k3.x > 0.0 || xt.k3.y > 0.0 || any(xt.k4 != vec4f(0.0))) {
    let kc = xt.k2.z;
    if (kc != 0.0) {
      let Y = luma(o);
      let m = clamp(select(0.3, xsv[4], xsv[5] > 0.0), 0.10, 0.55);
      let e = 1.0 + 1.1 * kc;
      let f = select(1.0 - (1.0 - m) * pow(max((1.0 - Y) / (1.0 - m), 1e-6), e), m * pow(max(Y / m, 1e-6), e), Y < m);
      o = select(o + vec3f(f - Y), o * (f / max(Y, 1e-4)), kc >= 0.0);
      o = clamp(o, vec3f(0.0), vec3f(1.0));
    }
    let lb = oklab(toLin(o));
    let sk = xSkin(lb);
    let sat = xt.k2.w;
    let g = (1.0 + sat * (1.0 - select(0.35, 0.6, sat > 0.0) * sk)) * (1.0 - xt.k3.x);
    let wS = (1.0 - smoothstep(0.15, 0.60, lb.x)) * smoothstep(0.03, 0.16, lb.x);
    let wL = smoothstep(0.45, 0.90, lb.x) * (1.0 - 0.5 * sk);
    o = xRgb(xGamut(fromOklab(vec3f(lb.x, lb.yz * g + xt.k4.xy * wS + xt.k4.zw * wL))));
    o = vec3f(xt.k3.y) + o * (1.0 - 1.6 * xt.k3.y);
  }
  // «Авто»: кожа остаётся кожей (цвет не сильнее 1,22 исходного, оттенок ±5°), жёлтое, оливковое и холодное бирюзовое не уходят в зелень
  if (xt.k5.y > 0.0) {
    let h0 = atan2(labO.z, labO.y);
    let c0 = length(labO.yz);
    let skinW = smoothstep(0.0, 0.2, h0) * (1.0 - smoothstep(1.2, 1.4, h0)) * smoothstep(0.015, 0.03, c0) * (1.0 - smoothstep(0.16, 0.22, c0))
              * smoothstep(0.25, 0.40, labO.x) * (1.0 - smoothstep(0.88, 0.97, labO.x));
    let yellow = smoothstep(0.95, 1.2, h0) * (1.0 - smoothstep(2.0, 2.3, h0)) * smoothstep(0.015, 0.03, c0);
    let teal = smoothstep(2.3, 2.6, h0) * smoothstep(0.015, 0.03, c0);
    if (skinW + yellow + teal > 0.0) {
      var l = oklab(toLin(o));
      let c1 = length(l.yz);
      if (c1 > 1e-4) {
        let turn = (atan2(l.z, l.y) - h0 + 9.4247780) % 6.2831853 - 3.1415927;
        let h = h0 + mix(mix(mix(turn, min(turn, radians(3.0)), yellow), max(turn, -radians(6.0)), teal), clamp(turn, -radians(5.0), radians(5.0)), skinW);
        let c2 = mix(c1, min(c1, c0 * 1.22), skinW);
        o = xRgb(xGamut(fromOklab(vec3f(l.x, c2 * cos(h), c2 * sin(h)))));
      }
    }
  }
  // «Авто»: что в исходнике не было чёрным, в чёрное не проваливается (мягкий носок от 0,10 к полу 0,05 ≈ 13/255)
  if (xt.k5.y > 0.0) {
    let src = xRgb(fromOklab(labO));
    let ms = max(src.r, max(src.g, src.b));
    let m = max(o.r, max(o.g, o.b));
    if (m < 0.10) {
      let soft = 0.05 + 0.05 * exp((m - 0.10) / 0.05);
      o += vec3f(max(0.0, soft - m) * smoothstep(0.025, 0.065, ms));
    }
  }
  // «Авто»: что в исходнике не было белым, белым не становится (мягкое плечо от 0,82; запас под зерно и резкость; белое остаётся белым)
  if (xt.k5.y > 0.0 && hdrOn < 0.5) {
    let m = max(o.r, max(o.g, o.b));
    if (m > 0.82) {
      let src = xRgb(fromOklab(labO));
      let top = clamp(max(src.r, max(src.g, src.b)), 0.955, 1.0);
      let u = min((m - 0.82) / 0.18, 1.0);
      let a = 0.18 / (top - 0.82) - 1.0;
      o *= (0.82 + (top - 0.82) * u * (1.0 + a) / (1.0 + a * u)) / m;
    }
  }
  return clamp(o, vec3f(0.0), vec3f(1.0));
}
