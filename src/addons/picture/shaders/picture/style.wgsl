//! Стили: работа с отдельными оттенками, кривые теней и светов, глубина чёрного, тон середины, виньетка (до общего тона в extra.wgsl)
struct XS {
  c0: vec4f,      // глубина чёрного, кривая теней, кривая светов, виньетка
  c1: vec4f,      // добавка (a, b) в середину
  h0: vec4f,      // красные: поворот (рад), насыщенность, светлота
  h1: vec4f,      // жёлтые
  h2: vec4f,      // зелёные
  h3: vec4f,      // голубые и синие
};
@group(0) @binding(16) var<uniform> xs: XS;

fn xBand(hue: f32, at: f32, width: f32) -> f32 {
  let d = abs((hue - radians(at) + 9.4247780) % 6.2831853 - 3.1415927);
  return 1.0 - smoothstep(radians(width * 0.5), radians(width), d);
}

fn xStyle(col: vec3f, uv: vec2f) -> vec3f {
  var o = col;
  let hues = any(xs.h0 != vec4f(0.0)) || any(xs.h1 != vec4f(0.0)) || any(xs.h2 != vec4f(0.0)) || any(xs.h3 != vec4f(0.0));
  if (hues) {
    var lab = oklab(toLin(o));
    let sk = skinOf(lab);
    let ch = length(lab.yz);
    let hue = atan2(lab.z, lab.y);
    let w = smoothstep(0.015, 0.06, ch) * vec4f(xBand(hue, 25.0, 45.0), xBand(hue, 90.0, 48.0), xBand(hue, 145.0, 55.0), xBand(hue, 262.0, 95.0));
    let turn = dot(w, vec4f(xs.h0.x, xs.h1.x, xs.h2.x, xs.h3.x)) * (1.0 - 0.85 * sk);
    let sat = dot(w, vec4f(xs.h0.y, xs.h1.y, xs.h2.y, xs.h3.y));
    let lum = dot(w, vec4f(xs.h0.z, xs.h1.z, xs.h2.z, xs.h3.z)) * (1.0 - 0.8 * sk);
    let g = max(0.0, 1.0 + sat * (1.0 - 0.65 * sk));
    let ab = vec2f(lab.y * cos(turn) - lab.z * sin(turn), lab.y * sin(turn) + lab.z * cos(turn)) * g;
    lab = vec3f(clamp(lab.x * (1.0 + lum), 0.0, 1.0), ab);
    o = xRgb(xGamut(fromOklab(lab)));
  }
  if (any(xs.c0.xyz != vec3f(0.0))) {
    let Y = luma(o);
    if (Y > 1e-4) {
      var f = Y * (1.0 - xs.c0.x * (1.0 - smoothstep(0.0, 0.35, Y)));   // чёрный глубже: множителем, детали не срезаются
      f += xs.c0.y * f * pow(max(1.0 - f, 0.0), 3.0);
      f += xs.c0.z * 1.6 * f * f * max(1.0 - f, 0.0);
      o = clamp(o * (f / Y), vec3f(0.0), vec3f(1.0));
    }
  }
  if (any(xs.c1.xy != vec2f(0.0))) {
    let lab = oklab(toLin(o));
    let m = smoothstep(0.12, 0.45, lab.x) * (1.0 - smoothstep(0.62, 0.95, lab.x)) * (1.0 - 0.7 * skinOf(lab));
    o = xRgb(xGamut(fromOklab(vec3f(lab.x, lab.yz + xs.c1.xy * m))));
  }
  if (xs.c0.w > 0.0) {
    let r = length((uv - vec2f(0.5)) * vec2f(2.0, 1.7));
    o *= 1.0 - xs.c0.w * 0.7 * smoothstep(0.45, 1.45, r);
  }
  return o;
}
