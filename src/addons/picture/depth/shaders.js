//! шейдеры «Глубины»: захват и поток (из «Удара» core.js), перенос глубины (light.js), подгонка к контурам и краска (film.js)
const W_COMMON = /* wgsl */ `
struct F {
cv: vec4f,     // холст: w, h, 1/w, 1/h (px)
view: vec4f,   // прямоугольник видео внутри холста (uv холста): x, y, w, h
cont: vec4f,   // содержимое без вшитых полос (uv видео): x, y, w, h
vid: vec4f,    // видео: w, h, 1/w, 1/h (px)
t: vec4f,      // время в секундах (мод 3600), dt, mediaTime, номер кадра
k: vec4f,      // потолок яркости (1 = SDR, >1 = HDR), cut (с процессора: перемотка и опоздавшая склейка), качество 0..2, 1 = под нами холст vx
ev: vec4f,     // последняя вспышка: x, y (uv видео), сила 0..1, возраст в секундах
snd: vec4f,    // бас: удар 0..1, огибающая 0..1, есть ли звук, 0
st: vec4f,     // кадр (прошлый): средняя яркость, доля огня, доля источников, доля кожи
cam: vec4f,    // камера: dx, dy (px видео за кадр), масштаб за кадр (0 = нет), доверие
};
const PI = 3.14159265;
fn luma(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn toLin(c: vec3f) -> vec3f { let a = max(c, vec3f(0.0)); return select(pow((a + 0.055) / 1.055, vec3f(2.4)), a / 12.92, a <= vec3f(0.04045)); }
fn toEnc(c: vec3f) -> vec3f { let a = max(c, vec3f(0.0)); return select(1.055 * pow(a, vec3f(1.0 / 2.4)) - 0.055, a * 12.92, a <= vec3f(0.0031308)); }
fn oklab(c: vec3f) -> vec3f {
let l = pow(max(dot(c, vec3f(0.4122214708, 0.5363325363, 0.0514459929)), 0.0), 1.0 / 3.0);
let m = pow(max(dot(c, vec3f(0.2119034982, 0.6806995451, 0.1073969566)), 0.0), 1.0 / 3.0);
let s = pow(max(dot(c, vec3f(0.0883024619, 0.2817188376, 0.6299787005)), 0.0), 1.0 / 3.0);
return vec3f(0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s);
}
fn oklab2lin(c: vec3f) -> vec3f {
let l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
let m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
let s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
let v = vec3f(l * l * l, m * m * m, s * s * s);
return vec3f(4.0767416621 * v.x - 3.3077115913 * v.y + 0.2309699292 * v.z, -1.2684380046 * v.x + 2.6097574011 * v.y - 0.3413193965 * v.z, -0.0041960863 * v.x - 0.7034186147 * v.y + 1.7076147010 * v.z);
}
fn hash21(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn hash22(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
fn vnoise(p: vec2f) -> f32 {
let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
return mix(mix(hash21(i), hash21(i + vec2f(1.0, 0.0)), u.x), mix(hash21(i + vec2f(0.0, 1.0)), hash21(i + vec2f(1.0, 1.0)), u.x), u.y);
}
fn fbm(p0: vec2f) -> f32 { var p = p0; var a = 0.5; var s = 0.0; for (var i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec2f(17.1, 9.2); a *= 0.5; } return s; }
// цвет чёрного тела (линейный sRGB, яркость нормирована к 1), T в кельвинах, 1000..12000
fn blackbody(T: f32) -> vec3f {
let t = clamp(T, 1000.0, 12000.0) / 100.0;
var c: vec3f;
c.r = select(329.698727446 * pow(max(t - 60.0, 0.01), -0.1332047592), 255.0, t <= 66.0);
c.g = select(288.1221695283 * pow(max(t - 60.0, 0.01), -0.0755148492), 99.4708025861 * log(t) - 161.1195681661, t <= 66.0);
c.b = select(select(138.5177312231 * log(max(t - 10.0, 0.01)) - 305.0447927307, 0.0, t <= 19.0), 255.0, t >= 66.0);
let l = toLin(clamp(c / 255.0, vec3f(0.0), vec3f(1.0)));
return l / max(luma(l), 1e-3);
}
`;
const W_VS = /* wgsl */ `
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
return VO(vec4f(p * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), 0.0, 1.0), p);
}
`;
const capSrc = (type) => /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: ${type};
@fragment fn fs(v: VO) -> @location(0) vec4f {
let c = clamp(textureSampleBaseClampToEdge(src, samp, v.uv).rgb, vec3f(0.0), vec3f(1.0));      // пересвет в YUV даёт до 1,09, а браузер показывает обрезанное: иначе слой разницы темнил белое (255 → 226)
return vec4f(toLin(c), 1.0);
}`;
const FS_QUART = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
struct Q { @location(0) c: vec4f, @location(1) y: vec4f };
@fragment fn fs(v: VO) -> Q {
let t = 1.0 / vec2f(textureDimensions(src));
let a = textureSampleLevel(src, samp, v.uv + t * vec2f(-1.0, -1.0), 0.0).rgb;
let b = textureSampleLevel(src, samp, v.uv + t * vec2f(1.0, -1.0), 0.0).rgb;
let c = textureSampleLevel(src, samp, v.uv + t * vec2f(-1.0, 1.0), 0.0).rgb;
let d = textureSampleLevel(src, samp, v.uv + t * vec2f(1.0, 1.0), 0.0).rgb;
let m = (a + b + c + d) * 0.25;
let mx = max(max(max(a.r, a.g), max(b.r, b.g)), max(max(c.r, c.g), max(d.r, d.g)));
let y = luma(toEnc(m));
return Q(vec4f(m, toEnc(vec3f(mx)).r), vec4f(y, 0.0, 0.0, 0.0));
}`;
const FS_PYR = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
fn Y(uv: vec2f) -> f32 { return textureSampleLevel(src, samp, uv, 0.0).r; }
@fragment fn fs(v: VO) -> @location(0) vec4f {
let t = fwidth(v.uv);
return vec4f(Y(v.uv), (Y(v.uv + vec2f(t.x, 0.0)) - Y(v.uv - vec2f(t.x, 0.0))) * 0.5, (Y(v.uv + vec2f(0.0, t.y)) - Y(v.uv - vec2f(0.0, t.y))) * 0.5, 1.0);
}`;
const CS_FLOW = /* wgsl */ `
struct FP { lv: vec4f, a: vec4f, b: vec4f };   // lv.xy размер уровня; a: шаг ячеек, итерации, радиус перебора, 1 = есть грубый поток; b.xy ячейки грубого потока, b.z их шаг
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tm: texture_2d<f32>;
@group(0) @binding(2) var tg: texture_2d<f32>;
@group(0) @binding(3) var cf: texture_2d<f32>;
@group(0) @binding(4) var<uniform> fp: FP;
@group(0) @binding(5) var outT: texture_storage_2d<rgba16float, write>;
var<workgroup> sh: array<vec4f, 64>;
var<workgroup> wgC: vec4f;
fn T(p: vec2i) -> vec4f { let d = vec2i(textureDimensions(tm)); return textureLoad(tm, clamp(p, vec2i(0), d - vec2i(1)), 0); }
fn G(p: vec2f) -> f32 { return textureSampleLevel(tg, samp, p / fp.lv.xy, 0.0).r; }
fn red(tid: u32, v: vec4f) -> vec4f {
sh[tid] = v;
for (var s = 32u; s > 0u; s = s >> 1u) { workgroupBarrier(); if (tid < s) { sh[tid] += sh[tid + s]; } }
workgroupBarrier();
let r = sh[0];
workgroupBarrier();
return r;
}
@compute @workgroup_size(8, 8) fn cs(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_id) lid: vec3u, @builtin(local_invocation_index) tid: u32) {
let cell = vec2i(wg.xy);
let stride = i32(fp.a.x);
let ac = cell * stride + vec2i(stride / 2);
let p = ac + vec2i(lid.xy) - vec2i(4);
let t = T(p);
let pc = vec2f(p) + vec2f(0.5);
if (tid == 0u) {
  var c = vec4f(0.0);
  if (fp.a.w > 0.5) { c = textureSampleLevel(cf, samp, (vec2f(ac) * 0.5) / (fp.b.xy * fp.b.z), 0.0); }
  wgC = c;
}
let cs0 = workgroupUniformLoad(&wgC);
var u = vec2f(0.0);
if (fp.a.w > 0.5) {
  u = cs0.xy * 2.0;
  let r2 = red(tid, vec4f(abs(G(pc) - t.r), abs(G(pc + u) - t.r), 0.0, 0.0));
  if (r2.x < r2.y * 0.85) { u = vec2f(0.0); }
} else {
  var best = vec4f(1e9, 0.0, 0.0, 0.0);
  let R = i32(fp.a.z);
  let W = 2 * R + 1;
  for (var k = 0; k < 2; k++) {
    let c = i32(tid) + k * 64;
    if (c < W * W) {
      let uu = vec2f(f32(c % W - R), f32(c / W - R));
      var s = 0.0;
      for (var j = 0; j < 8; j++) { for (var i = 0; i < 8; i++) {
        let q = ac + vec2i(i - 4, j - 4);
        s += abs(G(vec2f(q) + vec2f(0.5) + uu) - T(q).r);
      } }
      s = s * (1.0 / 64.0) + 0.003 * length(uu);
      if (s < best.x) { best = vec4f(s, uu, 0.0); }
    }
  }
  sh[tid] = best;
  for (var s = 32u; s > 0u; s = s >> 1u) { workgroupBarrier(); if (tid < s && sh[tid + s].x < sh[tid].x) { sh[tid] = sh[tid + s]; } }
  workgroupBarrier();
  let bb = sh[0];
  workgroupBarrier();
  u = bb.yz;
}
let hh = red(tid, vec4f(t.g * t.g, t.g * t.b, t.b * t.b, 0.0));
let hxx = hh.x + 0.004; let hyy = hh.z + 0.004; let hxy = hh.y;
let det = hxx * hyy - hxy * hxy;
let iters = i32(fp.a.y);
for (var it = 0; it < 6; it++) {
  if (it >= iters) { break; }
  let e = G(pc + u) - t.r;
  let bb = red(tid, vec4f(t.g * e, t.b * e, 0.0, 0.0));
  var d = vec2f(hyy * bb.x - hxy * bb.y, hxx * bb.y - hxy * bb.x) / det;
  let m = length(d);
  if (m > 1.5) { d = d * (1.5 / m); }
  u = u - d;
}
u = clamp(u, vec2f(-40.0), vec2f(40.0));
let fin = red(tid, vec4f(abs(G(pc + u) - t.r), 0.0, 0.0, 0.0));
if (tid == 0u) { textureStore(outT, cell, vec4f(u, fin.x * (1.0 / 64.0), hh.x + hh.z)); }
}`;
const FS_FLOWFIN = /* wgsl */ `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var<uniform> sc: vec4f;
fn L(p: vec2i) -> vec4f { return textureLoad(src, clamp(p, vec2i(0), vec2i(textureDimensions(src)) - vec2i(1)), 0); }
fn s2(a: ptr<function, array<vec2f, 9>>, i: i32, j: i32) { let x = (*a)[i]; let y = (*a)[j]; (*a)[i] = min(x, y); (*a)[j] = max(x, y); }
@fragment fn fs(v: VO) -> @location(0) vec4f {
let p = vec2i(v.pos.xy);
var a: array<vec2f, 9>;
for (var i = 0; i < 9; i++) { a[i] = L(p + vec2i(i % 3 - 1, i / 3 - 1)).xy; }
let c = L(p);
s2(&a,1,2); s2(&a,4,5); s2(&a,7,8); s2(&a,0,1); s2(&a,3,4); s2(&a,6,7); s2(&a,1,2); s2(&a,4,5); s2(&a,7,8);
s2(&a,0,3); s2(&a,5,8); s2(&a,4,7); s2(&a,3,6); s2(&a,1,4); s2(&a,2,5); s2(&a,4,7); s2(&a,4,2); s2(&a,6,4); s2(&a,4,2);
let m = a[4];
let bad = length(c.xy - m) > 1.0 + 0.15 * length(m);
let u = select(c.xy, m, bad);
let conf = (1.0 - smoothstep(0.02, 0.07, c.z)) * select(1.0, 0.5, bad);
return vec4f(u * sc.xy, conf, c.z);
}`;
const FS_THUMB = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var y: texture_2d<f32>;
@fragment fn fs(v: VO) -> @location(0) vec4f {
let d = vec2f(1.0 / 32.0, 1.0 / 18.0);
var s = vec4f(0.0); var l = 0.0;
for (var j = 0; j < 4; j++) { for (var i = 0; i < 5; i++) {
  let o = v.uv + d * (vec2f((f32(i) + 0.5) / 5.0, (f32(j) + 0.5) / 4.0) - vec2f(0.5));
  s += textureSampleLevel(src, samp, o, 0.0); l += textureSampleLevel(y, samp, o, 0.0).r;
} }
return vec4f(s.rgb / 20.0, l / 20.0);
}`;
const FS_SHIFT = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var flow: texture_2d<f32>;
@group(0) @binding(2) var acc: texture_2d<f32>;
@group(0) @binding(3) var<uniform> f: F;
@group(0) @binding(4) var<uniform> o: vec4f;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let fl = textureSampleLevel(flow, samp, v.uv, 0.0); let w = fl.xy * smoothstep(0.15, 0.5, fl.z) * f.vid.zw;   // в дыму и взрыве поток врёт: стоим на месте
  return vec4f(select(w + textureSampleLevel(acc, samp, v.uv + w, 0.0).xy, vec2f(0.0), o.x > 0.5), 0.0, 1.0);
}`;
const FS_DWARP = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var flow: texture_2d<f32>;
@group(0) @binding(2) var prev: texture_2d<f32>;
@group(0) @binding(3) var src: texture_2d<f32>;
@group(0) @binding(4) var srcP: texture_2d<f32>;
@group(0) @binding(5) var<uniform> f: F;
@group(0) @binding(6) var<uniform> o: vec4f;                // x: доля шага к новой глубине
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let w = textureSampleLevel(flow, samp, v.uv, 0.0);
  let q = v.uv + w.xy * smoothstep(0.15, 0.5, w.z) * f.vid.zw;
  let t = 1.0 / vec2f(textureDimensions(prev));
  let c = sqrt(textureSampleLevel(src, samp, v.uv, 0.0).rgb);
  // пять точек вокруг адреса, вес по сходству цвета: край глубины держится за край предмета, а не расползается
  var s = vec4f(0.0); var n = 0.0;
  let ofs = array<vec2f, 5>(vec2f(0.0), vec2f(1.5, 0.5), vec2f(-0.5, 1.5), vec2f(-1.5, -0.5), vec2f(0.5, -1.5));
  for (var i = 0; i < 5; i++) {
    let p = q + ofs[i] * t; let d = sqrt(textureSampleLevel(srcP, samp, p, 0.0).rgb) - c;
    let k = exp(-dot(d, d) * 180.0) * select(0.35, 1.0, i == 0) + 1e-4;
    s += textureSampleLevel(prev, samp, p, 0.0) * k; n += k;
  }
  s = s / n;
  s.r += (s.g - s.r) * o.x;
  return s;
}`;
const FS_DNEW = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var raw: texture_2d<f32>;
@group(0) @binding(2) var acc: texture_2d<f32>;
@group(0) @binding(3) var prev: texture_2d<f32>;
@group(0) @binding(4) var<storage, read> n: array<f32, 8>;
@group(0) @binding(5) var<uniform> f: F;
@group(0) @binding(6) var<uniform> o: vec4f;                // x: 1 = принять сразу (первый ответ после склейки)
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let q = v.uv + textureSampleLevel(acc, samp, v.uv, 0.0).xy;
  let u = clamp((q - f.cont.xy) / f.cont.zw, vec2f(0.0), vec2f(1.0));
  let d = clamp((textureSampleLevel(raw, samp, u, 0.0).r - n[0]) / max(n[1] - n[0], 1e-3), 0.0, 1.0);
  let p = textureLoad(prev, vec2i(v.pos.xy), 0);
  if (o.x > 0.5) { return vec4f(d, d, 0.0, 1.0); }
  // на одинаковых кадрах сеть отвечает чуть по-разному (фон вокруг свечи гулял вдвое), и свет дышал. Мелкое расхождение усредняем, крупное (предмет сдвинулся) берём сразу
  return vec4f(p.r, mix(p.g, d, mix(0.35, 1.0, smoothstep(0.12, 0.30, abs(d - p.g)))), 0.0, 1.0);
}`;
const CS_DNORM = /* wgsl */ `
@group(0) @binding(0) var raw: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> n: array<f32, 8>;
@group(0) @binding(2) var<uniform> o: vec4f;
var<private> h: array<f32, 128>;
@compute @workgroup_size(1) fn cs() {
  let d = vec2i(textureDimensions(raw)); var lo = 1e9; var hi = -1e9; var c = 0.0;
  for (var y = 3; y < d.y - 2; y += 4) { for (var x = 3; x < d.x - 2; x += 4) { let v = textureLoad(raw, vec2i(x, y), 0).r; lo = min(lo, v); hi = max(hi, v); c += 1.0; } }
  let k = 127.0 / max(hi - lo, 1e-4);
  for (var y = 3; y < d.y - 2; y += 4) { for (var x = 3; x < d.x - 2; x += 4) { h[u32((textureLoad(raw, vec2i(x, y), 0).r - lo) * k)] += 1.0; } }
  var a = 0.0; var p2 = 0.0; var p98 = 127.0; var f2 = false; var f98 = false;
  for (var i = 0; i < 128; i++) { a += h[i]; if (!f2 && a > c * 0.02) { p2 = f32(i); f2 = true; } if (!f98 && a > c * 0.98) { p98 = f32(i) + 1.0; f98 = true; } }
  let L = lo + p2 / k; let H = max(lo + p98 / k, L + 0.35 * max(L, 0.4));    // плоская сцена (титры) не растягивается на всю шкалу
  let e = select(0.5, 1.0, o.x > 0.5);
  n[0] = mix(n[0], L, e); n[1] = mix(n[1], H, e); n[2] = lo; n[3] = hi;
}`;
const W_SKIN = /* wgsl */ `
// кожа: оттенок OKLab около 50° (от розового до смуглого), умеренная хрома, не чёрное и не выбитое
fn fSkin(c: vec3f) -> f32 {
  let ch = length(c.yz);
  let h = atan2(c.z, c.y);
  return smoothstep(0.55, 0.15, abs(h - 0.86)) * smoothstep(0.018, 0.045, ch) * smoothstep(0.24, 0.17, ch) * smoothstep(0.25, 0.42, c.x) * smoothstep(0.97, 0.88, c.x);
}`;
const FS_DOWN = W_SKIN + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let px = 1.0 / vec2f(textureDimensions(tex));
  let a = textureSampleLevel(tex, samp, v.uv + vec2f(-1.0, -1.0) * px, 0.0).rgb;
  let b = textureSampleLevel(tex, samp, v.uv + vec2f(1.0, -1.0) * px, 0.0).rgb;
  let c = textureSampleLevel(tex, samp, v.uv + vec2f(-1.0, 1.0) * px, 0.0).rgb;
  let d = textureSampleLevel(tex, samp, v.uv + vec2f(1.0, 1.0) * px, 0.0).rgb;
  let pk = max(max(luma(a), luma(b)), max(luma(c), luma(d)));
  return vec4f(oklab((a + b + c + d) * 0.25), pow(max(pk, 0.0), 1.0 / 3.0));
}`;
const CS_BIN = W_SKIN + /* wgsl */ `
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> h: array<atomic<u32>, 80>;
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let d = textureDimensions(tex);
  let p = g.xy * 2u;
  if (p.x >= d.x || p.y >= d.y) { return; }
  let c = textureLoad(tex, p, 0);
  if (c.x < 0.02 && (p.y < d.y / 7u || p.y > d.y * 6u / 7u)) { return; }   // вшитые полосы в статистику не идут
  atomicAdd(&h[min(u32(c.x * 64.0), 63u)], 1u);
  atomicAdd(&h[64], 1u);
  let ch = length(c.yz);
  atomicAdd(&h[65], u32(ch * 1000.0));
  atomicAdd(&h[66], u32(fSkin(c.xyz) * 100.0));
  // «Плотный цвет»: на сколько он в среднем затемнил бы кадр (вычитается в grade, чтобы кадр не темнел)
  let w = smoothstep(0.15, 0.45, c.x) * smoothstep(1.0, 0.8, c.x) * (1.0 - fSkin(c.xyz));
  atomicAdd(&h[67], u32(w * smoothstep(0.03, 0.18, ch) * 1000.0));
  atomicAdd(&h[68], u32(w * 1000.0));
}`;
const W_VOL = /* wgsl */ `
// ровное место: мелкие «планы» сети стягиваются к общей глубине ровных мест zf (стена на другом плане остаётся на своём); g = есть ли опора во всём кадре
fn volZ(z: f32, u: f32, zf: f32, zb: f32, g: f32) -> f32 { let d = (z - zf) / 0.16; return mix(zb, mix(z, zf, (1.0 - u) * exp(-d * d)), g); }
fn volSup(a: f32) -> f32 { return smoothstep(0.06, 0.40, a); }                                 // сколько вокруг краёв и фактуры
fn volW(l: f32) -> f32 { return smoothstep(0.05, 0.30, l) * smoothstep(0.92, 0.52, l); }          // небо и белое почти не темнеют
fn volS(l: f32) -> f32 { return smoothstep(0.0, 0.25, l) * smoothstep(1.0, 0.72, l); }
// сдвиг яркости места: ближе светлее, дальше темнее (от соседей и от средней по сцене) плюс пологая S вокруг середины плана; туман и выцветшее не трогаем
fn volD(l: f32, z: f32, zl: f32, sk: f32, zb: f32, pv: f32, fog: f32) -> f32 {
  return volW(l) * ((z - zl) * 0.14 + clamp(z - zb, -0.35, 0.35) * 0.24 * (1.0 - sk)) + 0.16 * (1.0 - fog) * (1.0 - 0.6 * sk * step(pv, l)) * (l - pv) * volS(l);
}`;
const CS_MOOD = W_SKIN + W_VOL + /* wgsl */ `
@group(0) @binding(0) var<storage, read_write> h: array<atomic<u32>, 80>;
@group(0) @binding(1) var<uniform> f: F;
@group(0) @binding(2) var<storage, read_write> s: array<f32, 32>;
@group(0) @binding(3) var flow: texture_2d<f32>;
@group(0) @binding(4) var<storage, read> st: array<f32, 32>;
@group(0) @binding(5) var outT: texture_storage_2d<rgba32float, write>;
@group(0) @binding(6) var sm: texture_2d<f32>;
@group(0) @binding(7) var lg: texture_2d<f32>;
@group(0) @binding(8) var foc: texture_2d<f32>;
@group(0) @binding(9) var sup: texture_2d<f32>;
fn supAt(i: i32) -> f32 { let u = (vec2f(f32(i % 24), f32(i / 24)) + 0.5) / vec2f(24.0, 14.0); return volSup(textureLoad(sup, vec2i(u * vec2f(textureDimensions(sup))), 0).a); }
fn smp(i: i32) -> vec4f {                          // яркость, глубина, глубина вокруг, кожа
  let u = (vec2f(f32(i % 24), f32(i / 24)) + 0.5) / vec2f(24.0, 14.0);
  let a = textureLoad(sm, vec2i(u * vec2f(textureDimensions(sm))), 0);
  return vec4f(a.x, a.z, textureLoad(lg, vec2i(u * vec2f(textureDimensions(lg))), 0).z, smoothstep(0.10, 0.60, textureLoad(foc, vec2i(u * vec2f(textureDimensions(foc))), 0).b));
}
fn pct(n: f32, q: f32) -> f32 {
  var acc = 0.0;
  for (var i = 0u; i < 64u; i++) {
    let c = f32(atomicLoad(&h[i]));
    if (acc + c >= n * q) { return (f32(i) + (n * q - acc) / max(c, 1.0)) / 64.0; }
    acc += c;
  }
  return 1.0;
}
@compute @workgroup_size(1) fn cs() {
  let n = max(f32(atomicLoad(&h[64])), 1.0);
  var t: array<f32, 12>;
  var mean = 0.0;
  for (var i = 0u; i < 64u; i++) { mean += f32(atomicLoad(&h[i])) * (f32(i) + 0.5) / 64.0; }
  t[0] = mean / n;
  t[1] = pct(n, 0.01);
  t[2] = pct(n, 0.10);
  t[3] = pct(n, 0.50);
  t[4] = pct(n, 0.90);
  t[5] = pct(n, 0.99);
  t[6] = f32(atomicLoad(&h[65])) / n / 1000.0;
  t[7] = f32(atomicLoad(&h[66])) / n / 100.0;
  t[8] = f32(atomicLoad(&h[67])) / max(f32(atomicLoad(&h[68])), 1.0);
  // скорость кадра: средняя длина вектора в долях ширины
  var sp = 0.0;
  {
    let d = vec2f(textureDimensions(flow));
    for (var y = 0; y < 8; y++) { for (var x = 0; x < 12; x++) {
      let g = textureLoad(flow, vec2i((vec2f(f32(x), f32(y)) + 0.5) / vec2f(12.0, 8.0) * d), 0);
      sp += min(length(g.xy) * g.z / f.vid.x, 0.1);
    } }
    sp = sp / 96.0;
  }
  t[9] = sp;
  let cut = max(st[0], f.k.y) > 0.5 || s[31] < 0.5;
  let k = select(1.0 - exp(-f.t.y / 1.2), 1.0, cut);
  for (var i = 0u; i < 10u; i++) { s[i] = mix(s[i], t[i], select(k, 1.0 - exp(-f.t.y / 0.5), i == 9u && !cut)); }
  // адаптация глаза: помнит прошлую сцену через склейку, к свету привыкает быстро, к темноте медленно
  if (s[31] < 0.5) { s[10] = t[0]; }
  let tau = select(1.6, 0.45, t[0] > s[10]);
  s[10] = mix(s[10], t[0], 1.0 - exp(-f.t.y / tau));
  // типы сцены, 0..1
  let night = smoothstep(0.50, 0.34, s[3]) * smoothstep(0.60, 0.44, s[0]);
  let fog = smoothstep(0.27, 0.42, s[1]);                                       // чёрного нет вообще: туман или выцветшая плёнка нарочно
  s[11] = night; s[15] = fog;
  // планы. Проход 1: средняя глубина, разброс, средняя яркость. Проход 2: на сколько «Объём» в среднем сдвинул бы кадр; grade это вычитает.
  // Без сглаживания по времени: глубина сети прыгает, и отставшая поправка качала бы яркость всего кадра
  {
    var a = vec4f(0.0); var wl = 1e-4;
    for (var i = 0; i < 336; i++) {
      let q = smp(i); let w = volW(q.x) * (1.0 - q.w); let v = volS(q.x);
      a += vec4f(q.y * w, q.y * q.y * w, w, q.x * v); wl += v;
    }
    let n1 = max(a.z, 1e-3); let zb = a.x / n1;
    s[12] = zb; s[13] = mix(s[13], sqrt(max(a.y / n1 - zb * zb, 0.0)), k); s[14] = mix(s[14], a.w / wl, k);
    var fz = vec2f(zb, 1.0) * 1e-2; var us = 0.0;
    for (var i = 0; i < 336; i++) { let u = supAt(i); us += u / 336.0; let q = smp(i); fz += vec2f(q.y, 1.0) * (1.0 - u) * volW(q.x) * (1.0 - q.w); }
    s[19] = fz.x / fz.y;
    let sg = smoothstep(0.08, 0.30, us) * smoothstep(0.02, 0.06, s[13]);              // почти весь кадр ровный или в одном плане: делить нечего
    s[18] = mix(s[18], sg, k);
    var d = 0.0; var dw = 1e-3;
    for (var i = 0; i < 336; i++) {
      let q = smp(i); let w = volW(q.x) * (1.0 - q.w);
      let u = supAt(i);
      d += volD(q.x, volZ(q.y, u, s[19], zb, s[18]), volZ(q.z, u, s[19], zb, s[18]), q.w, zb, s[14], 1.0 - (1.0 - fog) * s[18]); dw += w;
    }
    s[17] = d / dw;
  }
  s[16] = log2(max(t[0], 0.03) / max(s[10], 0.03));                              // > 0: из темноты на свет
  s[31] = 1.0;
  for (var i = 0; i < 5; i++) { textureStore(outT, vec2i(i, 0), vec4f(s[i * 4], s[i * 4 + 1], s[i * 4 + 2], s[i * 4 + 3])); }
  for (var i = 0u; i < 80u; i++) { atomicStore(&h[i], 0u); }
}`;
const FS_FOCUS = W_SKIN + /* wgsl */ `
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var q4: texture_2d<f32>;
fn Y(p: vec2i) -> f32 { return sqrt(max(luma(textureLoad(tex, clamp(p, vec2i(0), vec2i(textureDimensions(tex)) - 1), 0).rgb), 0.0)); }
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let o = vec2i(vec2f(v.pos.xy) * 8.0);
  var fine = 0.0; var crs = 0.0; var hi = 0.0; var lo = 1.0;
  for (var j = 0; j < 3; j++) { for (var i = 0; i < 3; i++) {
    let p = o + vec2i(i - 1, j - 1) * 3;
    let c = Y(p); hi = max(hi, c); lo = min(lo, c);
    let gx = abs(Y(p + vec2i(1, 0)) - c); let gy = abs(Y(p + vec2i(0, 1)) - c);
    let hx = abs(Y(p + vec2i(5, 0)) - c); let hy = abs(Y(p + vec2i(0, 5)) - c);
    fine = max(fine, max(gx, gy)); crs = max(crs, max(hx, hy));
  } }
  let w = smoothstep(0.02, 0.10, crs);
  let f = smoothstep(0.24, 0.52, fine / (crs + 0.01));
  let q = vec2i(v.pos.xy) * 2; let m = vec2i(textureDimensions(q4)) - 1;
  let sk = fSkin(textureLoad(q4, min(q, m), 0).xyz) + fSkin(textureLoad(q4, min(q + vec2i(1, 0), m), 0).xyz) + fSkin(textureLoad(q4, min(q + vec2i(0, 1), m), 0).xyz) + fSkin(textureLoad(q4, min(q + 1, m), 0).xyz);
  let cap = smoothstep(0.75, 0.88, hi) * smoothstep(0.25, 0.12, lo);              // белая буква с чёрной обводкой: титры не опора
  return vec4f(f * w, w, sk * 0.25, smoothstep(0.012, 0.05, crs) * (1.0 - cap));                 // b: кожа, дальше размывается вместе с фокусом: у маски не должно быть краёв
}`;
const FS_BLUR = W_SKIN + /* wgsl */ `
struct BB { d: vec2f, s: f32, p: f32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> b: BB;
@group(0) @binding(2) var tex: texture_2d<f32>;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let k2 = 0.5 / (b.s * b.s);
  var c = textureSampleLevel(tex, samp, v.uv, 0.0);
  var w = 1.0;
  let r = i32(ceil(b.s * 2.6));
  for (var i = 1; i <= r; i += 2) {
    let x = f32(i);
    let g0 = exp(-x * x * k2); let g1 = exp(-(x + 1.0) * (x + 1.0) * k2);
    let g = g0 + g1; let o = b.d * (x + g1 / g);
    c += (textureSampleLevel(tex, samp, v.uv + o, 0.0) + textureSampleLevel(tex, samp, v.uv - o, 0.0)) * g;
    w += 2.0 * g;
  }
  return c / w;
}`;
const FS_BLUR2 = /* wgsl */ `
struct BB { d: vec2f, s: f32, p: f32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> b: BB;
@group(0) @binding(2) var ta: texture_2d<f32>;
@group(0) @binding(3) var tb: texture_2d<f32>;
struct O { @location(0) a: vec4f, @location(1) b: vec4f };
@fragment fn fs(v: VO) -> O {
  let k2 = 0.5 / (b.s * b.s);
  var x = textureSampleLevel(ta, samp, v.uv, 0.0); var y = textureSampleLevel(tb, samp, v.uv, 0.0); var w = 1.0;
  let r = i32(ceil(b.s * 2.6));
  for (var i = 1; i <= r; i += 2) {
    let t = f32(i); let g0 = exp(-t * t * k2); let g1 = exp(-(t + 1.0) * (t + 1.0) * k2);
    let g = g0 + g1; let o = b.d * (t + g1 / g);
    x += (textureSampleLevel(ta, samp, v.uv + o, 0.0) + textureSampleLevel(ta, samp, v.uv - o, 0.0)) * g;
    y += (textureSampleLevel(tb, samp, v.uv + o, 0.0) + textureSampleLevel(tb, samp, v.uv - o, 0.0)) * g;
    w += 2.0 * g;
  }
  return O(x / w, y / w);
}`;
const FS_MOM = W_SKIN + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> f: F;
@group(0) @binding(2) var q4: texture_2d<f32>;
@group(0) @binding(3) var foc: texture_2d<f32>;
@group(0) @binding(4) var dep: texture_2d<f32>;
@group(0) @binding(5) var old: texture_2d<f32>;
@group(0) @binding(6) var<storage, read> st: array<f32, 32>;
@group(0) @binding(7) var<uniform> k: vec4f;           // x: 0 = глубина по фокусу, 1 = сеть; y: 1 = глубина посчитана по этому стоящему кадру
struct O { @location(0) m: vec4f, @location(1) z: vec4f };
@fragment fn fs(v: VO) -> O {
  let c = textureSampleLevel(q4, samp, v.uv, 0.0);
  let g = textureSampleLevel(foc, samp, v.uv, 0.0).rg;
  let fo = mix(0.35, g.x / max(g.y, 0.02), smoothstep(0.02, 0.15, g.y));
  var z = vec2f(0.0, fo);
  if (max(st[0], f.k.y) < 0.5) { z.y = mix(textureSampleLevel(old, samp, v.uv, 0.0).g, fo, 1.0 - exp(-f.t.y / 0.22)); }
  z.x = mix(z.y, textureSampleLevel(dep, samp, v.uv, 0.0).r, k.x * max(smoothstep(0.25, 0.40, st[22]), k.y));      // после склейки процессор ещё пару кадров отдаёт глубину прошлой сцены (st[22] = возраст сцены); глубина сети уже едет по потоку, второе сглаживание её смазало бы
  return O(vec4f(c.x, c.x * c.x, z.x, z.x * c.x), vec4f(z, 0.0, 1.0));
}`;
const FS_COEF = W_SKIN + W_VOL + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var sm: texture_2d<f32>;
@group(0) @binding(2) var lg: texture_2d<f32>;
@group(0) @binding(3) var sup: texture_2d<f32>;
@group(0) @binding(4) var<storage, read> s: array<f32, 32>;
struct O { @location(0) m: vec4f, @location(1) z: vec4f };
@fragment fn fs(v: VO) -> O {
  let a = textureSampleLevel(sm, samp, v.uv, 0.0);
  let b = textureSampleLevel(lg, samp, v.uv, 0.0);
  let va = max(a.y - a.x * a.x, 0.0); let vb = max(b.y - b.x * b.x, 0.0);
  let ka = va / (va + 0.0009); let kb = vb / (vb + 0.010);
  let kz = clamp((a.w - a.z * a.x) / (va + 0.0006), -4.0, 4.0);
  // на ровном месте сеть выдумывает планы: там глубина стягивается к средней по сцене, и объём гаснет сам, без границы
  // резкий перепад яркости рядом (чёрное поле, стена против неба) сам по себе опора: там глубина держится за край, как раньше
  let u = max(volSup(textureSampleLevel(sup, samp, v.uv, 0.0).a), smoothstep(0.0006, 0.004, max(va, vb)));
  let zz = volZ(a.z, u, s[19], s[12], s[18]); let q = u * s[18];
  return O(vec4f(ka, a.x - ka * a.x, kb, b.x - kb * b.x), vec4f(kz * q, zz - kz * q * a.x, volZ(b.z, u, s[19], s[12], s[18]), b.x));
}`;
const PL_NF = /* wgsl */ `
fn planes_nf(L: f32, cz: vec4f, foc: vec4f) -> vec2f {
  let z = clamp(cz.x * L + cz.y, 0.0, 1.0);
  let sharp = mix(0.35, foc.r / max(foc.g, 0.02), smoothstep(0.02, 0.15, foc.g));
  let near = smoothstep(0.45, 0.85, z) * mix(0.25, 1.0, smoothstep(0.15, 0.55, sharp));   // размытое у самой камеры не подчёркиваем
  return vec2f(near, 1.0 - smoothstep(0.10, 0.50, z));
}
`;
const CS_AIR = PL_NF + /* wgsl */ `
@group(0) @binding(0) var q4: texture_2d<f32>;
@group(0) @binding(1) var<uniform> f: F;
@group(0) @binding(2) var<storage, read_write> s: array<f32, 8>;
@group(0) @binding(3) var outT: texture_storage_2d<rgba16float, write>;
@group(0) @binding(4) var<storage, read> st: array<f32, 32>;
@group(0) @binding(5) var<uniform> o: vec4f;                 // x: 1 = начать заново, y: вес новых средних, z: 1 = средние взять сразу, w: глубина сети есть (даже при быстрой камере)
@group(0) @binding(6) var czT: texture_2d<f32>;
@group(0) @binding(7) var focT: texture_2d<f32>;
@group(0) @binding(8) var mood: texture_2d<f32>;
@compute @workgroup_size(1) fn cs() {
  // цвет воздуха = средний цвет светлой половины кадра (близко к 70-му процентилю по каналам), в гамме
  let d = vec2f(textureDimensions(q4));
  var all = 0.0; var n = 0.0;
  for (var i = 0; i < 336; i++) { let l = textureLoad(q4, vec2i((vec2f(f32(i % 24), f32(i / 24)) + 0.5) / vec2f(24.0, 14.0) * d), 0).x; if (l > 0.02) { all += l; n += 1.0; } }
  let mid = all / max(n, 1.0);
  var c = vec3f(0.0); var m = 0.0;
  for (var i = 0; i < 336; i++) { let q = textureLoad(q4, vec2i((vec2f(f32(i % 24), f32(i / 24)) + 0.5) / vec2f(24.0, 14.0) * d), 0); if (q.x >= mid && q.x > 0.02) { c += toEnc(oklab2lin(q.xyz)); m += 1.0; } }
  let air = select(vec3f(0.0), c / max(m, 1.0) * 0.9, m > 0.0);
  let k = select(1.0 - exp(-f.t.y / 1.0), 1.0, o.x > 0.5 || max(st[0], f.k.y) > 0.5);
  let v = mix(vec3f(s[0], s[1], s[2]), air, k);
  s[0] = v.x; s[1] = v.y; s[2] = v.z;
  textureStore(outT, vec2i(0), vec4f(v, 1.0));
  // средние «ближнее», «дальнее» и «кадр не плоский»: пока карте не верим (склейка, быстрая камера), держим прежние, потом ведём около секунды
  var nf = vec2f(0.0);
  for (var i = 0; i < 336; i++) {
    let u = (vec2f(f32(i % 24), f32(i / 24)) + 0.5) / vec2f(24.0, 14.0);
    nf += planes_nf(textureLoad(q4, vec2i(u * d), 0).x, textureLoad(czT, vec2i(u * vec2f(textureDimensions(czT))), 0), textureLoad(focT, vec2i(u * vec2f(textureDimensions(focT))), 0));
  }
  let cur = vec3f(nf / 336.0, smoothstep(0.08, 0.20, textureLoad(mood, vec2i(3, 0), 0).y));
  let step = (1.0 - exp(-f.t.y / 1.0)) * select(1.0, 0.0, max(st[0], f.k.y) > 0.5);
  let a = select(step * vec3f(o.y, o.y, o.w), vec3f(1.0), o.z > 0.5);
  let pm = mix(vec3f(s[3], s[4], s[5]), cur, a);
  s[3] = pm.x; s[4] = pm.y; s[5] = pm.z;
  textureStore(outT, vec2i(1, 0), vec4f(pm, o.w));
}`;
const GRADE_PL = PL_NF + /* wgsl */ `
fn planes_grade(c: vec3f, p: Px) -> vec3f {
  let u = U_film_planes[0];                               // сила, уже занятое воздухом (haze), доверие к карте, сила «Объёма»
  var k = u.x;
  if (k <= 0.0) { return c; }
  let s0 = textureLoad(film_mood, vec2i(0, 0), 0); let s3 = textureLoad(film_mood, vec2i(3, 0), 0);
  // нет доверия карте (склейка, быстрая камера): пропадает только распределение по глубине, общий вид держится на средних
  let tr = u.z * (1.0 - p.cut); let m = textureLoad(film_air, vec2i(1, 0), 0);
  k *= mix(m.z, smoothstep(0.08, 0.20, s3.y), m.w * (1.0 - p.cut)) * smoothstep(0.02, 0.10, s0.w);   // плоский кадр (стена) или почти весь чёрный (титры): делить нечего
  k *= 1.0 - smoothstep(0.94, 0.99, oklab(p.o).x);        // чисто белое (надписи, вшитые субтитры) не тускнеет
  let co = textureSampleLevel(film_co, samp, p.uv, 0.0);
  let cz = textureSampleLevel(film_cz, samp, p.uv, 0.0);
  let foc = textureSampleLevel(film_foc, samp, p.uv, 0.0);
  let o = oklab(p.o);
  let lab = oklab(c);
  let bS = clamp(co.x * o.x + co.y, 0.0, 1.0);
  let z = clamp(cz.x * o.x + cz.y, 0.0, 1.0);
  // сама маска кожи размыта и теряет тени и царапины на лице: добираем по оттенку, иначе они рыжеют и грубеют
  let ch = length(o.yz); let hu = atan2(o.z, o.y);
  let skin = max(smoothstep(0.10, 0.60, foc.b), smoothstep(0.02, 0.04, ch) * smoothstep(0.35, 0.55, hu) * smoothstep(1.70, 1.48, hu) * smoothstep(0.20, 0.15, ch));
  let nf = mix(m.xy, planes_nf(o.x, cz, foc), tr); let near = nf.x; let far = nf.y;

  // свет сцены: вблизи светлее и контрастнее, вдали тусклее и ровнее
  var b = bS * (1.0 + k * (0.10 * near * (1.0 - 0.5 * skin) - 0.10 * far));
  b = s0.w + (b - s0.w) * (1.0 + k * (0.22 * near * (1.0 - 0.5 * skin) - 0.12 * far));
  if (bS < 0.12) { b = bS + (b - bS) * bS / 0.12; }
  // краевой свет по границе глубины; часть уже даёт «Объём», остальное добавляем; на коже почти нет
  b += k * tr * (0.54 - 0.36 * min(u.w, 1.0)) * clamp(z - cz.z, -0.35, 0.35) * sqrt(bS) * (1.0 - bS) * mix(1.0, 0.3, skin);
  // фактура вблизи, спокойные детали вдали
  let det = o.x - bS;
  let dg = k * tr * (1.1 * near * (1.0 - 0.85 * skin) * smoothstep(0.10, 0.30, bS) - 0.45 * far);
  var Lo = lab.x + (b - bS) + det * dg;

  // цвет: вблизи гуще и теплее, вдали бледнее и холоднее
  let g = 1.0 + k * (0.38 * near * (1.0 - skin) * (1.0 - smoothstep(0.12, 0.26, ch)) - 0.30 * far);
  Lo *= 1.0 - k * 0.10 * near * smoothstep(0.04, 0.18, ch) * (1.0 - skin);
  if (Lo > 0.90 && Lo > lab.x) { Lo = max(lab.x, 0.90 + (Lo - 0.90) / (1.0 + (Lo - 0.90) * 6.0)); }
  let lit = smoothstep(0.12, 0.35, lab.x);
  let ab = lab.yz * g + k * lit * vec2f(0.004 * near - 0.006 * far, 0.010 * near * (1.0 - 0.6 * skin) - 0.016 * far);
  var r = oklab2lin(vec3f(clamp(Lo, 0.0, 1.0), ab));
  let y = max(luma(r), 0.0); let mn = min(r.r, min(r.g, r.b));
  if (mn < 0.0) { r = mix(vec3f(y), r, clamp(y / max(y - mn, 1e-5), 0.0, 1.0)); }
  // воздух цвета сцены (в гамме, как в прототипе)
  let t = k * (1.0 - u.y) * 0.10 * far * smoothstep(0.0, 0.25, bS);
  let e = toEnc(min(max(r, vec3f(0.0)), vec3f(1.0)));
  return toLin(mix(e, textureLoad(film_air, vec2i(0), 0).rgb, t));
}`;
