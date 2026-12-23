// «Удар», phys.js: огонь-жидкость, искры, свет взрыва, бас.
// Фильм задаёт начальные условия (где горит, цвет, скорость), дальше считает видеокарта: Навье — Стокс на сетке холста вместе с чёрными полосами.
// Порядок на кадр: разбор огня (compute 320×N + плитки 48×N) → решение на CPU, что из тёплого действительно горит (мерцание, ход цвета) →
// скорость, давление → перенос цвета и температуры → искры → рисование в накопитель кадра (линейный свет) и в карту смещений.
(() => {
  'use strict';
  const SW = 320, TW = 48, GW = 256, DW = 640, NP = 2048, JAC = 12;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---------- WGSL ----------
  const COMMON = /* wgsl */ `
struct U {
  view: vec4f,                                             // прямоугольник картинки в холсте, uv: x0, y0, x1, y1
  asp: f32, dt: f32, t: f32, rst: f32,                     // пропорции холста, шаг, время, обнулить
  fire: f32, bars: f32, inside: f32, cap: f32,             // сила, в полосах, поверх картинки, потолок яркости
  cool: f32, buoy: f32, vort: f32, turb: f32,
  burst: vec4f,                                            // центр (H), радиус (H), сила: только в кадр рождения взрыва
  cam: vec2f, spark: f32, smoke: f32,                      // движение камеры (H/с), доля искр
  fr: f32, gate: f32, hdr: f32, frag: f32,                 // gate: после склейки пламя в полосах держится только у горячего края нового плана
  lc: vec2f, sm: f32, pad3: f32, pad4: array<vec4f, 3>,           // lc: откуда светит взрыв сейчас, H
  px: vec4f,                                               // x: доля искр взрыва (гаснет за ~6 кадров)
                                                           // y: пикселей видео в одной высоте холста, z: высота холста, px
  bl: vec4f,                                               // последний взрыв: центр (H), радиус (H), сила
  bt: vec4f,                                               // его ход: время с начала, вспышка света, напор газа, _
};
fn enc(c: vec3f) -> vec3f { let x = max(c, vec3f(0.0)); return select(1.055 * pow(x, vec3f(1.0 / 2.4)) - 0.055, x * 12.92, x <= vec3f(0.0031308)); }
fn luma(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
// излучение чёрного тела (приближение Вина) относительно исходного: B(λ, τT0)/B(λ, T0), T0 = 1900 К, λ = 610/550/465 нм.
// 14388 мкм·К / (λ·T0) = 12.4 / 13.8 / 16.3: синий гаснет первым, потом зелёный, поэтому остывающее пламя само краснеет
fn wien(tau: f32) -> vec3f { return exp(-vec3f(12.4, 13.8, 16.3) * (1.0 / clamp(tau, 0.05, 1.3) - 1.0)); }
fn hash4(s: vec4u) -> vec4f {
  var v = s * 1664525u + 1013904223u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  v = v ^ (v >> vec4u(16u));
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  return vec4f(v >> vec4u(8u)) / 16777216.0;
}
`;
  const NEAR = /* wgsl */ `
// рядом с недавним взрывом (0..1): там газ остывает медленнее, и шар на глазах вырастает за границы снятого
fn nearBlast(P: vec2f) -> f32 { let d = (P - u.bl.xy) / max(2.4 * u.bl.z, 1e-3); return u.sm * u.bt.z * exp(-dot(d, d)); }
`;
  const VS = /* wgsl */ `
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  var o: VO; o.pos = vec4f(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0); o.uv = p; return o;
}`;

  // 1) классы пикселя: L (sRGB), оранжевая кайма пламени, белое или жёлтое ядро, мелкие перепады (текст, решётки)
  const CS_RAW = COMMON + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var outT: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = vec2f(textureDimensions(outT));
  if (any(vec2f(id.xy) >= n)) { return; }
  let uv = (vec2f(id.xy) + 0.5) / n;
  let e = 0.25 / n;
  let a = textureSampleLevel(src, samp, uv + e * vec2f(-1.0, -1.0), 0.0).rgb;
  let b = textureSampleLevel(src, samp, uv + e * vec2f(1.0, -1.0), 0.0).rgb;
  let c = textureSampleLevel(src, samp, uv + e * vec2f(-1.0, 1.0), 0.0).rgb;
  let d = textureSampleLevel(src, samp, uv + e * vec2f(1.0, 1.0), 0.0).rgb;
  let s = enc((a + b + c + d) * 0.25);
  let L = luma(s);
  let warm = smoothstep(-0.02, 0.03, s.g - s.b) * smoothstep(0.22, 0.34, s.g / max(s.r, 0.01)) * (1.0 - smoothstep(0.94, 1.0, s.g / max(s.r, 0.01)));
  let rim = smoothstep(0.55, 0.72, s.r) * smoothstep(0.20, 0.34, s.r - s.b) * warm;
  // раскалённое тело с таким отношением G/R не бывает без синего: чистый жёлтый это краска, такси, мультфильм
  let core = smoothstep(0.86, 0.94, min(s.r, s.g)) * smoothstep(-0.03, 0.01, s.r - s.b) * smoothstep(0.22, 0.42, s.b);
  // в альфе ход цвета: G/R. У пламени он растёт вместе с яркостью (закон Планка), у лампы, ткани и заката нет
  textureStore(outT, id.xy, vec4f(L, rim, core, s.g / max(s.r, 0.02)));
}`;

  // 2) плитка: сколько каймы и ядра, контраст, движение (лучший сдвиг из 5×5) и остаток после него: пламя нельзя объяснить сдвигом, лампу и закат можно
  const CS_TILE = COMMON + /* wgsl */ `
@group(0) @binding(0) var cur: texture_2d<f32>;
@group(0) @binding(1) var prv: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> o: array<vec4f>;
@group(0) @binding(3) var<uniform> g: vec4u;               // плиток по x, по y
@compute @workgroup_size(4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= g.x || id.y >= g.y) { return; }
  let dim = vec2i(textureDimensions(cur));
  let a = vec2i(vec2f(id.xy) * vec2f(dim) / vec2f(g.xy));
  let N = 7;
  var m = vec4f(0.0);
  var L: array<f32, 49>;
  var lit = 0.0; var h = vec4f(0.0); var h2 = 0.0;
  for (var i = 0; i < 49; i++) {
    let v = textureLoad(cur, min(a + vec2i(i % N, i / N), dim - 1), 0);
    m += v; L[i] = v.x;
    let w = max(v.y, v.z); lit += w; h += w * vec4f(v.x, v.w, v.x * v.w, v.x * v.x); h2 += w * v.w * v.w;
  }
  var ed = 0.0;                                            // доля резких перепадов между соседями: титры, решётки, схемы
  for (var i = 0; i < 48; i++) { if (i % N < 6) { ed += smoothstep(0.22, 0.4, abs(L[i] - L[i + 1])); } }
  ed /= 42.0;
  m /= 49.0;
  var con = 0.0;
  for (var i = 0; i < 49; i++) { con += abs(L[i] - m.x); }
  con /= 49.0;
  var best = 1e9; var bs = vec2i(0); var zero = 0.0;
  for (var sy = -3; sy <= 3; sy++) { for (var sx = -3; sx <= 3; sx++) {
    let sh = vec2i(sx, sy) * 2;
    var sad = 0.0;
    for (var i = 0; i < 49; i += 2) {
      sad += abs(L[i] - textureLoad(prv, clamp(a + vec2i(i % N, i / N) - sh, vec2i(0), dim - 1), 0).x);
    }
    sad = sad / 25.0;
    if (sx == 0 && sy == 0) { zero = sad; }
    let pen = sad + 0.002 * length(vec2f(sh));
    if (pen < best) { best = pen; bs = sh; }
  } }
  let k = id.y * g.x + id.x;
  o[k * 4u] = vec4f(m.y, m.z, ed, con);
  o[k * 4u + 2u] = h / 49.0;
  o[k * 4u + 3u] = vec4f(h2 / 49.0, lit / 49.0, m.x, 0.0);
  o[k * 4u + 1u] = vec4f(zero, best, vec2f(bs) / f32(dim.y));   // сдвиг в долях высоты видео за кадр
}`;

  // 3) топливо: цвет плёнки (выбитые каналы разогнаны: настоящая яркость ядра выше белого) и маска горения
  const CS_SEED = COMMON + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var raw: texture_2d<f32>;
@group(0) @binding(3) var conf: texture_2d<f32>;
@group(0) @binding(4) var outT: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = vec2f(textureDimensions(outT));
  if (any(vec2f(id.xy) >= n)) { return; }
  let uv = (vec2f(id.xy) + 0.5) / n;
  let c = textureSampleLevel(src, samp, uv, 0.0).rgb;
  let k = textureLoad(raw, id.xy, 0);
  let cf = textureSampleLevel(conf, samp, uv, 0.0).x;
  let clip = smoothstep(vec3f(0.80), vec3f(1.0), c);
  let hot = c * (1.0 + clip * vec3f(2.2, 1.6, 0.9));
  textureStore(outT, id.xy, vec4f(hot, clamp(max(k.y, k.z) * smoothstep(0.05, 0.75, cf), 0.0, 1.0)));
}`;

  // край кадра: сколько огня у рамы вдоль каждой стороны, сразу размытое на три ширины (редкие выборки давали в полосе «расчёску»)
  // строки: верх, низ, левый, правый край; x, y, z: ширина 0,03 / 0,09 / 0,2 стороны, w: горячее в новом кадре без решения судьи
  const CS_RIM = COMMON + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var seedT: texture_2d<f32>;
@group(0) @binding(2) var raw: texture_2d<f32>;
@group(0) @binding(3) var outT: texture_storage_2d<rgba16float, write>;
@group(0) @binding(4) var src: texture_2d<f32>;
@group(0) @binding(5) var conf: texture_2d<f32>;
@compute @workgroup_size(8, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = f32(textureDimensions(outT).x); let c = (f32(id.x) + 0.5) / n; let far = (id.y & 1u) == 1u;
  var e = vec4f(0.0); var w = vec4f(0.0); var A = vec3f(0.0); var B = vec3f(0.0); var wa = 1e-3; var wb = 1e-3;
  for (var k = -24; k <= 24; k++) {
    let x = f32(k) * 0.008; let t = c + x; if (t < 0.0 || t > 1.0) { continue; }
    let q = select(vec2f(t, select(0.02, 0.98, far)), vec2f(select(0.02, 0.98, far), t), id.y > 1u);
    let q1 = select(vec2f(t, select(0.006, 0.994, far)), vec2f(select(0.006, 0.994, far), t), id.y > 1u);
    let a = textureSampleLevel(seedT, samp, q, 0.0).a; let h = textureSampleLevel(raw, samp, q, 0.0);
    let g = vec4f(max(1.0 - abs(x) / 0.03, 0.0), exp(-x * x / 0.0040), exp(-x * x / 0.018), exp(-x * x / 0.0008));
    e += g * vec4f(a, a, a, max(h.y, h.z)); w += g;
    let s = textureSampleLevel(src, samp, q1, 0.0).rgb; let hot = s * smoothstep(1.3, 2.6, s.r / max(s.b, 1e-3));
    let ga = exp(-x * x / 0.0009); let gb = exp(-x * x / 0.006);
    A += ga * hot * smoothstep(0.1, 0.6, textureSampleLevel(conf, samp, q1, 0.0).x); wa += ga; B += gb * hot; wb += gb;
  }
  textureStore(outT, id.xy, e / max(w, vec4f(1e-3)));
  textureStore(outT, id.xy + vec2u(0u, 4u), vec4f(A / wa, 0.0));        // зарево подтверждённого огня
  textureStore(outT, id.xy + vec2u(0u, 8u), vec4f(B / wb, 0.0));        // то же без решения судьи: только для склейки
}`;
  const RIM = /* wgsl */ `
fn rimAt(q: vec2f, ov: vec2f, row: f32) -> vec4f {
  let v = abs(ov.y) > abs(ov.x);
  return textureSampleLevel(rimT, samp, vec2f(clamp(select(q.y, q.x, v), 0.004, 0.996), (select(2.5, 0.5, v) + select(0.0, 1.0, select(ov.x, ov.y, v) > 0.0) + row) / 12.0), 0.0);
}`;
  // выборка топлива для точки холста: внутри картинки как есть, в полосе зеркально от края и слабее с расстоянием
  const SEEDAT = RIM + /* wgsl */ `
struct SD { c: vec3f, m: f32, vf: vec2f, ins: f32, tc: f32, seam: f32, hot: f32 };
fn seedAt(uv: vec2f) -> SD {
  let sz = u.view.zw - u.view.xy;
  let q = (uv - u.view.xy) / sz;
  let cl = clamp(q, vec2f(0.0), vec2f(1.0));
  let over = (q - cl) * sz * vec2f(u.asp, 1.0);            // насколько вышли за край, H
  let d = length(over);
  let jz = textureSampleLevel(noi, rep, uv * vec2f(u.asp, 1.0) * 3.1 + vec2f(0.11, 0.7) * u.t, 0.0).xy;
  let mir = clamp(cl - (q - cl) + jz * min(d * 0.5, 0.05), vec2f(0.0), vec2f(1.0));
  let s = textureSampleLevel(seedT, samp, mir, 0.0);
  let cf = textureSampleLevel(conf, samp, cl, 0.0);
  var r: SD;
  r.c = s.rgb; r.ins = select(0.0, 1.0, d <= 0.0);
  r.m = s.a; r.tc = 1.0; r.seam = 0.0; r.hot = 1.0;
  if (d > 0.0) {
    // в полосе продолжается и слабое зарево рядом с огнём: иначе на стыке видна ступенька. Дальше от края топливо холоднее, граница рваная
    let warm = smoothstep(0.015, 0.10, s.r) * smoothstep(1.3, 2.2, s.r / max(s.b, 1e-3)) * smoothstep(0.2, 0.7, cf.x);
    let z = textureSampleLevel(noi, rep, uv * vec2f(u.asp, 1.0) * 1.9 + vec2f(0.23, 0.9) * u.t, 0.0).x + 0.5 * textureSampleLevel(noi, rep, uv * vec2f(u.asp, 1.0) * 4.7 + vec2f(-0.4, 1.7) * u.t, 0.0).z;
    let D = d / (0.16 * (1.0 + 1.5 * u.bt.z) * (1.0 + clamp(0.8 * z, -0.6, 0.6)));
    r.m = max(s.a, warm * (1.0 - smoothstep(0.1, 0.6, D))) * (1.0 - smoothstep(0.55, 1.0, D));
    // в полосе горит только там, где горит сам край кадра: иначе зеркало вешает в полосе оторванные языки
    // край берём размыто вдоль рамы и с дрожанием, чем дальше от рамы, тем шире: без этого пламя режется столбиками
    let R = rimAt(q + (jz.x + jz.y) * min(1.2 * d, 0.09), over, 0.0);
    let eg = mix(mix(R.x, R.y, smoothstep(0.0, 0.05, d)), R.z, smoothstep(0.05, 0.16, d));
    r.hot = smoothstep(0.08, 0.35, R.w);
    r.m *= smoothstep(0.03, 0.30 - 0.14 * u.bt.z, eg + 0.5 * warm * (1.0 - smoothstep(0.0, 0.03, d)));
    r.tc = 1.0 - 0.22 * D * D; r.seam = exp(-d * d * 3500.0);
  }
  r.vf = cf.yz * 4.0;
  return r;
}
`;

  // 4) скорость: перенос, плавучесть, завихрённость, тяга к движению в кадре. (u, v, горячий газ, дым), H/с
  const CS_VEL = COMMON + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> u: U;
@group(0) @binding(2) var velT: texture_2d<f32>;
@group(0) @binding(3) var seedT: texture_2d<f32>;
@group(0) @binding(4) var conf: texture_2d<f32>;
@group(0) @binding(5) var noi: texture_2d<f32>;
@group(0) @binding(6) var rep: sampler;
@group(0) @binding(7) var outT: texture_storage_2d<rgba16float, write>;
@group(0) @binding(8) var rimT: texture_2d<f32>;
${SEEDAT}
fn L(p: vec2i) -> vec4f { return textureLoad(velT, clamp(p, vec2i(0), vec2i(textureDimensions(velT)) - 1), 0); }
fn curl(p: vec2i) -> f32 { return (L(p + vec2i(1, 0)).y - L(p - vec2i(1, 0)).y) - (L(p + vec2i(0, 1)).x - L(p - vec2i(0, 1)).x); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = vec2f(textureDimensions(outT));
  if (any(vec2f(id.xy) >= n)) { return; }
  let p = vec2i(id.xy);
  let uv = (vec2f(id.xy) + 0.5) / n;
  let ia = vec2f(1.0 / u.asp, 1.0);
  if (u.rst > 0.5) { let s0 = seedAt(uv); if (u.rst < 1.5 || s0.ins > 0.5) { textureStore(outT, p, vec4f(0.0, 0.0, s0.m, 0.0)); return; } }   // 2: новый план, в полосах догорает прежний газ
  let v0 = L(p).xy + u.cam;
  let mid = textureSampleLevel(velT, samp, uv - 0.5 * u.dt * v0 * ia, 0.0).xy + u.cam;
  var q = textureSampleLevel(velT, samp, uv - u.dt * mid * ia, 0.0);
  let s = seedAt(uv);
  // завихрённость (Fedkiw, Stam, Jensen 2001): возвращает мелкие вихри, которые съедает сетка
  let w = curl(p) * n.y * 0.5;
  let gr = vec2f(abs(curl(p + vec2i(1, 0))) - abs(curl(p - vec2i(1, 0))), abs(curl(p + vec2i(0, 1))) - abs(curl(p - vec2i(0, 1))));
  let N = gr / (length(gr) + 1e-4);
  var v = q.xy + u.dt * u.vort * vec2f(N.y, -N.x) * w * 0.02;
  let T = max(q.z * exp(-u.dt * 1.1), s.m);
  v.y -= u.dt * u.buoy * T;
  // мелкое волнение воздуха у пламени: без него столб поднимается ровной колонной
  let P = uv * vec2f(u.asp, 1.0);
  let z = textureSampleLevel(noi, rep, P * 1.6 + vec2f(0.13, 0.37) * u.t, 0.0).xy + textureSampleLevel(noi, rep, P * 3.7 - vec2f(0.21, -0.55) * u.t, 0.0).zw;
  v += u.dt * u.turb * z * T;
  v = mix(v, s.vf + vec2f(0.0, -0.25 * u.buoy * 0.3), s.m * s.ins * 0.25);
  // взрыв: толчок наружу
  if (u.burst.w > 0.0) {
    let d = P - u.burst.xy; let r = length(d);
    v += d / max(r, 1e-3) * u.burst.w * 1.6 * smoothstep(0.0, u.burst.z * 0.4, r) * exp(-r * r / (u.burst.z * u.burst.z * 2.0));
  }
  v *= exp(-u.dt * 0.7);
  let sp = length(v);
  v *= min(1.0, 3.0 / max(sp, 1e-3));
  let smoke = clamp(q.w * exp(-u.dt * 0.45) + u.dt * 1.6 * s.m, 0.0, 1.0);
  textureStore(outT, p, vec4f(v, T, smoke));
}`;
  // 5) дивергенция с источником: горящий газ расширяется
  const CS_DIV = COMMON + /* wgsl */ `
@group(0) @binding(0) var velT: texture_2d<f32>;
@group(0) @binding(1) var outT: texture_storage_2d<r32float, write>;
fn L(p: vec2i) -> vec4f { return textureLoad(velT, clamp(p, vec2i(0), vec2i(textureDimensions(velT)) - 1), 0); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = vec2f(textureDimensions(outT));
  if (any(vec2f(id.xy) >= n)) { return; }
  let p = vec2i(id.xy);
  let d = 0.5 * (L(p + vec2i(1, 0)).x - L(p - vec2i(1, 0)).x + L(p + vec2i(0, 1)).y - L(p - vec2i(0, 1)).y);
  let T = L(p).z;
  textureStore(outT, p, vec4f(d - 1.2 * smoothstep(0.75, 1.0, T) / n.y, 0.0, 0.0, 0.0));
}`;
  const CS_JAC = /* wgsl */ `
@group(0) @binding(0) var pT: texture_2d<f32>;
@group(0) @binding(1) var dT: texture_2d<f32>;
@group(0) @binding(2) var outT: texture_storage_2d<r32float, write>;
fn P(p: vec2i) -> f32 { let n = vec2i(textureDimensions(pT)); if (any(p < vec2i(0)) || any(p >= n)) { return 0.0; } return textureLoad(pT, p, 0).x; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (any(p >= vec2i(textureDimensions(outT)))) { return; }
  textureStore(outT, p, vec4f((P(p + vec2i(1, 0)) + P(p - vec2i(1, 0)) + P(p + vec2i(0, 1)) + P(p - vec2i(0, 1)) - textureLoad(dT, p, 0).x) * 0.25, 0.0, 0.0, 0.0));
}`;
  const CS_PROJ = /* wgsl */ `
@group(0) @binding(0) var pT: texture_2d<f32>;
@group(0) @binding(1) var velT: texture_2d<f32>;
@group(0) @binding(2) var outT: texture_storage_2d<rgba16float, write>;
fn P(p: vec2i) -> f32 { let n = vec2i(textureDimensions(pT)); if (any(p < vec2i(0)) || any(p >= n)) { return 0.0; } return textureLoad(pT, p, 0).x; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (any(p >= vec2i(textureDimensions(outT)))) { return; }
  // чуть сглаживаем самую высокую частоту: на совмещённой сетке давление не видит «шахматку» скорости
  let hi = vec2i(textureDimensions(velT)) - 1;
  let a4 = (textureLoad(velT, clamp(p + vec2i(1, 0), vec2i(0), hi), 0) + textureLoad(velT, clamp(p - vec2i(1, 0), vec2i(0), hi), 0) + textureLoad(velT, clamp(p + vec2i(0, 1), vec2i(0), hi), 0) + textureLoad(velT, clamp(p - vec2i(0, 1), vec2i(0), hi), 0)) * 0.25;
  let v = mix(textureLoad(velT, p, 0), a4, vec4f(0.25, 0.25, 0.0, 0.0));
  let g = 0.5 * vec2f(P(p + vec2i(1, 0)) - P(p - vec2i(1, 0)), P(p + vec2i(0, 1)) - P(p - vec2i(0, 1)));
  textureStore(outT, p, vec4f(v.xy - g, v.zw));
}`;

  // 6) перенос цвета плёнки и температуры на мелкой сетке: Catmull — Rom, мелкие вихри из заранее посчитанного безвихревого шума (идея Wavelet Turbulence, Kim 2008)
  const CS_DYE = COMMON + NEAR + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> u: U;
@group(0) @binding(2) var velT: texture_2d<f32>;
@group(0) @binding(3) var dyeT: texture_2d<f32>;
@group(0) @binding(4) var seedT: texture_2d<f32>;
@group(0) @binding(5) var conf: texture_2d<f32>;
@group(0) @binding(6) var noi: texture_2d<f32>;
@group(0) @binding(7) var rep: sampler;
@group(0) @binding(8) var outT: texture_storage_2d<rgba16float, write>;
@group(0) @binding(9) var rimT: texture_2d<f32>;
${SEEDAT}
fn cr(uv: vec2f, n: vec2f) -> vec4f {
  let x = uv * n - 0.5; let i = floor(x); let f = x - i;
  let w0 = f * (-0.5 + f * (1.0 - 0.5 * f)); let w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  let w2 = f * (0.5 + f * (2.0 - 1.5 * f)); let w3 = f * f * (-0.5 + 0.5 * f);
  let w12 = w1 + w2; let o = w2 / w12;
  let t0 = (i - 0.5) / n; let t1 = (i + 0.5 + o) / n; let t3 = (i + 2.5) / n;
  var r = textureSampleLevel(dyeT, samp, t1, 0.0) * w12.x * w12.y;
  r += textureSampleLevel(dyeT, samp, vec2f(t0.x, t1.y), 0.0) * w0.x * w12.y + textureSampleLevel(dyeT, samp, vec2f(t3.x, t1.y), 0.0) * w3.x * w12.y;
  r += textureSampleLevel(dyeT, samp, vec2f(t1.x, t0.y), 0.0) * w12.x * w0.y + textureSampleLevel(dyeT, samp, vec2f(t1.x, t3.y), 0.0) * w12.x * w3.y;
  let W = w12.x * w12.y + w0.x * w12.y + w3.x * w12.y + w12.x * w0.y + w12.x * w3.y;
  let a = textureLoad(dyeT, clamp(vec2i(i), vec2i(0), vec2i(n) - 1), 0); let b = textureLoad(dyeT, clamp(vec2i(i) + 1, vec2i(0), vec2i(n) - 1), 0);
  let c = textureLoad(dyeT, clamp(vec2i(i) + vec2i(1, 0), vec2i(0), vec2i(n) - 1), 0); let d = textureLoad(dyeT, clamp(vec2i(i) + vec2i(0, 1), vec2i(0), vec2i(n) - 1), 0);
  return clamp(r / W, min(min(a, b), min(c, d)), max(max(a, b), max(c, d)));
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = vec2f(textureDimensions(outT));
  if (any(vec2f(id.xy) >= n)) { return; }
  let uv = (vec2f(id.xy) + 0.5) / n;
  let s = seedAt(uv);
  let m = s.m;
  if (u.rst > 0.5 && (u.rst < 1.5 || s.ins > 0.5)) { textureStore(outT, id.xy, vec4f(s.c * step(0.02, m), m * s.ins)); return; }
  let ia = vec2f(1.0 / u.asp, 1.0);
  let P = uv * vec2f(u.asp, 1.0);
  let v = textureSampleLevel(velT, samp, uv, 0.0);
  let sp = length(v.xy);
  let z = textureSampleLevel(noi, rep, P * 5.0 + vec2f(0.07, 0.9) * u.t, 0.0).xy + 0.6 * textureSampleLevel(noi, rep, P * 11.0 + vec2f(-0.3, 1.7) * u.t, 0.0).zw;
  let vv = v.xy + u.cam + z * (0.04 + 0.16 * sp) * u.turb * 0.12;
  let bk = uv - u.dt * vv * ia;
  if (m < 0.004 && s.seam < 0.01 && max(textureSampleLevel(dyeT, samp, bk, 0.0).a, textureLoad(dyeT, id.xy, 0).a) < 0.02) { textureStore(outT, id.xy, vec4f(0.0)); return; }   // холодный воздух
  var d = cr(bk, n);
  let far = max(abs(bk - 0.5) - 0.5 + 0.5 / n, vec2f(0.0)) * n;       // из-за экрана приходит холодный воздух, а не повтор крайнего ряда
  d *= 1.0 - smoothstep(0.0, 1.5, max(far.x, far.y));
  if (u.rst > 1.5) { d.a *= s.hot; }                     // новый план: у холодного края прежний газ пропадает сразу
  if (any(uv < 2.0 / n) || any(uv > 1.0 - 2.0 / n)) { d.a = min(d.a, 0.9 * d.a); }
  // остывание: излучение ~T⁴ плюс подмешивание холодного воздуха, неравномерно
  let k = 0.55 + 0.9 * (0.5 + 0.5 * textureSampleLevel(noi, rep, P * 2.3 + vec2f(0.0, 0.6) * u.t, 0.0).z);
  let t4 = d.a * d.a * d.a * d.a;
  d.a = max(d.a - u.dt * u.cool * (1.0 - 0.45 * u.bt.z) * k * (0.35 + t4) * mix(1.0, mix(4.0, 1.1, min(1.6 * nearBlast(P), 1.0)), s.ins), 0.0);
  let a = smoothstep(0.05, 0.6, m);
  let T = mix(max(d.a, a * s.tc), a, s.seam);
  let c = mix(d.rgb, s.c, max(clamp(a / max(T, 0.05), 0.0, 1.0) * a, s.seam));
  textureStore(outT, id.xy, vec4f(c, T));
}`;

  // 6б) свечение газа: один раз на ячейку, а не на каждую выборку при рисовании
  const CS_EMIT = COMMON + /* wgsl */ `
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var dyeT: texture_2d<f32>;
@group(0) @binding(2) var outT: texture_storage_2d<rgba16float, write>;
// цвет: в топливе как на плёнке, при остывании уходит к чёрному телу той же силы (на плёнке ядро выбито в белое, его отношение каналов врёт)
fn glow(d: vec4f) -> vec3f {
  let x = 1.0 / clamp(d.a, 0.05, 1.3) - 1.0;
  let I = max(d.r, max(d.g, d.b));
  let white = smoothstep(0.55, 0.95, d.b / max(I, 1e-3)) * smoothstep(0.5, 1.0, I);
  let body = I * mix(d.rgb / max(I, 1e-3), vec3f(1.0, 0.46, 0.11), max(white, 0.35)) * vec3f(1.0, exp(-1.4 * x), exp(-3.9 * x));
  return min(mix(body, d.rgb, smoothstep(0.90, 0.995, d.a)) * exp(-12.4 * x) * smoothstep(0.05, 0.25, d.a), vec3f(u.cap));
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= textureDimensions(outT))) { return; }
  let d = textureLoad(dyeT, id.xy, 0);
  if (d.a < 0.05) { textureStore(outT, id.xy, vec4f(0.0)); return; }
  textureStore(outT, id.xy, vec4f(glow(d), d.a));
}`;

  // 7) рисование огня: прибавка сверх того, что уже есть в кадре
  const FS_FIRE = COMMON + NEAR + VS + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> u: U;
@group(0) @binding(2) var dyeT: texture_2d<f32>;
@group(0) @binding(3) var velT: texture_2d<f32>;
@group(0) @binding(4) var src: texture_2d<f32>;
@group(0) @binding(5) var conf: texture_2d<f32>;
@group(0) @binding(6) var<uniform> K: array<vec4f, 10>;      // общие данные ядра: K[5].x = потолок яркости
@group(0) @binding(7) var rimT: texture_2d<f32>;
@group(0) @binding(8) var<storage, read> st: array<f32, 32>;
fn hotc(E: vec3f) -> vec3f { let I = max(E.r, max(E.g, E.b)); return I * vec3f(1.0, mix(0.17, 0.72, smoothstep(0.25, 1.7, I)), mix(0.015, 0.36, smoothstep(0.7, 2.4, I))); }
override BAR: bool = false;
override CUT: bool = false;
${RIM}
// кадр склейки: ядро гасит обычные слои, поэтому полосы на нём (и только на нём) рисуются в слой без истории
@vertex fn vsCut(@builtin(vertex_index) i: u32) -> VO {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); var o: VO; o.pos = vec4f(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0); o.uv = p;
  if (max(st[0], K[5].y) < 0.5) { o.pos = vec4f(9.0, 9.0, 0.0, 1.0); } return o; }
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let q = (i.uv - u.view.xy) / (u.view.zw - u.view.xy);
  let ins = all(q >= vec2f(0.0)) && all(q <= vec2f(1.0));
  let ov = (q - clamp(q, vec2f(0.0), vec2f(1.0))) * (u.view.zw - u.view.xy) * vec2f(u.asp, 1.0);
  // видео на экране браузер прижимает к целым пикселям (проверено снимком страницы): частично закрытых рядов нет, стык ровно по пикселю
  if (ins == BAR) { return vec4f(0.0); }
  let g = textureSampleLevel(velT, samp, i.uv, 0.0);
  // выдержка 180°: пламя смазано вдоль собственной скорости, как снятое камерой
  let st = g.xy * vec2f(1.0 / u.asp, 1.0) * (0.5 / 24.0);
  let px = 1.0 / vec2f(textureDimensions(dyeT));
  let dir = st / 6.0; let nrm = normalize(vec2f(-st.y, st.x) + 1e-6) * px * 0.7;
  let d = length(ov);
  var E = vec3f(0.0);
  if (!BAR) {
    // в самом кадре пламя не дорисовываем: оно ложилось рваными пятнами на тёмную фигуру перед огнём. Остаётся узкая кайма у полосы, чтобы стык был ровным
    let far = select(vec4f(9.0), vec4f(i.uv - u.view.xy, u.view.zw - i.uv) * vec4f(u.asp, 1.0, u.asp, 1.0), vec4f(u.view.xy, 1.0 - u.view.zw) > vec4f(0.004));
    let edge = 1.0 - smoothstep(0.0, 0.035, min(min(far.x, far.y), min(far.z, far.w)));
    if (edge <= 0.0) { return vec4f(0.0); }
    if (max(textureSampleLevel(dyeT, samp, i.uv, 0.0).a, max(textureSampleLevel(dyeT, samp, i.uv - dir * 3.0, 0.0).a, textureSampleLevel(dyeT, samp, i.uv + dir * 3.0, 0.0).a)) < 0.05) { return vec4f(0.0); }
    for (var k = 0; k < 7; k++) { E += textureSampleLevel(dyeT, samp, i.uv + dir * (f32(k) - 3.0) + nrm * f32((k & 1) * 2 - 1), 0.0).rgb; }
    let s = textureSampleLevel(src, samp, q, 0.0).rgb;
    return vec4f(max(E / 7.0 - s, vec3f(0.0)) * mix(u.inside, 1.0, min(2.0 * nearBlast(i.uv * vec2f(u.asp, 1.0)), 1.0)) * edge * u.fire, 0.0);
  }
  // за рамой: чем дальше, тем мягче и слабее, как свет вне фокуса; резкий край пламени рядом с кадром выглядит вырезанным
  let R = min(0.0022 + 0.16 * d, 0.022); let rot = 6.2832 * fract(52.9829 * fract(dot(i.pos.xy, vec2f(0.06711, 0.00584))));
  let N = select(16, 8, d < 0.008); var am = 0.0;            // у самой рамы круг в пару пикселей: восьми выборок хватает
  for (var k = 0; k < N; k++) {
    if (k == 6 && am < 0.05) { break; }
    let a = 2.39996 * f32(k) + rot; let r = R * sqrt((f32((k * 5) % N) + 0.5) / f32(N));
    let s = textureSampleLevel(dyeT, samp, i.uv + dir * (f32(k % 7) - 3.0) + vec2f(cos(a) / u.asp, sin(a)) * r, 0.0);
    am = max(am, s.a); E += s.rgb;
  }
  E /= f32(N);
  // за раму выходит только раскалённое: серый дым и куски фона, попавшие в плитку огня, дают прямой край
  { let m = max(E.r, max(E.g, E.b)); E *= max(smoothstep(1.25, 2.1, E.r / max(E.b, 1e-3)), smoothstep(0.35, 0.8, m)); }
  // у края цвет как на плёнке, дальше уходит к цвету раскалённого газа: размытая плёнка сама по себе бежевая
  E = mix(E, hotc(E), 0.6 * smoothstep(0.0, 0.07, d)) * exp(-d * mix(9.0, 5.0, u.bt.z));
  // зарево: у самой рамы полоса повторяет цвет края кадра рядом с огнём и плавно гаснет, поэтому ступеньки на стыке нет.
  // Ширина размытия постоянна: растущая с расстоянием рисует веер лучей от каждой яркой точки. Дальше 0,02 от рамы хватает готовой размытой строки
  let cl = clamp(q, vec2f(0.0), vec2f(1.0));
  let al = select(vec2f(0.0, 1.0), vec2f(1.0, 0.0), abs(ov.y) > abs(ov.x));
  var h = vec3f(0.0);
  if (d < 0.15) { h = rimAt(cl, ov, 4.0).rgb; }
  if (d < 0.02) { var n = vec3f(0.0); var ws = 0.0; for (var k = -8; k <= 8; k++) {
    let p = clamp(cl + al * f32(k) * mix(0.0012, 0.006, smoothstep(0.0, 0.03, d)), vec2f(0.003), vec2f(0.997)); let w = exp(-0.04 * f32(k * k));
    let c = textureSampleLevel(src, samp, p, 0.0).rgb;
    n += w * c * smoothstep(1.3, 2.6, c.r / max(c.b, 1e-3)) * smoothstep(0.1, 0.6, textureSampleLevel(conf, samp, p, 0.0).x); ws += w;
  } h = mix(n / ws, h, smoothstep(0.01, 0.02, d)); }
  h *= exp(-d / 0.03);
  // склейка: пока судья не ответил про новый план, у его горячего края держится зарево от самого нового кадра, прежнее пламя уходит.
  // На тёмном плане горячего края нет, и всё гаснет в тот же кадр
  let gt = select(u.gate, 1.0, CUT || K[5].y > 0.5);
  if (gt > 0.0) {
    let g = smoothstep(0.08, 0.35, rimAt(q, ov, 0.0).w); let c = rimAt(cl, ov, 8.0).rgb;
    E *= mix(1.0, g * (1.0 - gt), gt);
    h = max(h, gt * mix(c, hotc(c * 1.2), smoothstep(0.0, 0.05, d)) * exp(-d / 0.07));
  }
  let P = K[5].x; let t = min(max(E, h) * mix(min(1.0, u.fire * 1.25), u.fire, smoothstep(0.0, 0.08, d)) * u.bars, vec3f(0.97 * P));
  return vec4f(-P * log(1.0 - t / P), 0.0);
}`;

  // 7б) вспышка взрыва освещает сцену: множитель на саму картинку, поэтому видна фактура земли и стен, а не пятно поверх; чёрное остаётся чёрным
  const FS_LIT = COMMON + VS + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> u: U;
@group(0) @binding(2) var src: texture_2d<f32>;
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let q = clamp((i.uv - u.view.xy) / (u.view.zw - u.view.xy), vec2f(0.0), vec2f(1.0));
  let c = textureSampleLevel(src, samp, q, 0.0).rgb;
  let d = max(length(i.uv * vec2f(u.asp, 1.0) - u.lc) - 0.7 * u.bl.z, 0.0) / (2.2 * u.bl.z + 0.08);
  return vec4f(1.0 + u.bt.y * u.fire * vec3f(1.0, 0.60, 0.27) / (1.0 + d * d) * (1.0 - smoothstep(0.25, 0.8, max(c.r, c.g))), 1.0);
}`;

  // 8) искры: рождаются там, где горит, и при взрыве; тяжесть, сопротивление воздуха из той же жидкости, остывание, полёт к зрителю
  const PST = /* wgsl */ `struct P { p: vec4f, v: vec4f, k: vec4f };   // (x, y, z, жар) H; (vx, vy, vz, жизнь); (размер, тяжесть, цепкость воздуха, зерно)\n`;
  const CS_SPK = COMMON + PST + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> u: U;
@group(0) @binding(2) var velT: texture_2d<f32>;
@group(0) @binding(3) var seedT: texture_2d<f32>;
@group(0) @binding(4) var noi: texture_2d<f32>;
@group(0) @binding(5) var rep: sampler;
@group(0) @binding(6) var<storage, read_write> ps: array<P>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  var a = ps[id.x];
  if (u.rst > 0.5) { a.v.w = 0.0; }
  let h = hash4(vec4u(id.x, u32(u.fr), 17u, 91u));
  let h2 = hash4(vec4u(id.x, u32(u.fr), 57u, 3u));
  if (a.v.w <= 0.0) {
    a.p.w = 0.0;
    if (u.px.x > 0.0 && h.x < 0.2 * sqrt(u.px.x) * u.frag) {
      let th = h.y * 6.2832; let cz = h.z * 1.6 - 0.6; let sr = sqrt(max(1.0 - cz * cz, 0.0));
      let sp = (0.45 + 0.75 * u.px.x) * mix(0.5, 2.4, h2.x * h2.x);
      let dir = vec3f(cos(th) * sr, sin(th) * sr - 0.25, cz * 0.55);
      let jr = u.burst.z * (0.7 + 0.5 * h2.y);                  // с поверхности огненного шара, а не из белого ядра, где их не видно
      let ja = th;
      a.p = vec4f(u.burst.xy + vec2f(cos(ja), sin(ja)) * jr, 0.0, mix(0.8, 1.05, h.z));
      a.v = vec4f(dir * sp, 0.5 + 1.8 * h2.z * h2.z);
      a.k = vec4f(mix(0.8, 2.0, h2.w * h2.w), 0.9, 0.9 + h.w, h.w);
    } else {
      let q = h.xy;
      let s = textureSampleLevel(seedT, samp, q, 0.0);
      if (s.a > 0.35 && h.z < u.spark * u.dt * mix(0.12, 1.5, 1.0 - smoothstep(0.6, 1.0, s.a))) {
        let uv = u.view.xy + q * (u.view.zw - u.view.xy);
        let va = textureSampleLevel(velT, samp, uv, 0.0).xy;
        let th = h2.x * 6.2832;
        a.p = vec4f(uv * vec2f(u.asp, 1.0), 0.0, 1.0);
        a.v = vec4f(va * mix(0.6, 1.8, h2.z) + vec2f(cos(th), sin(th) - 0.3) * 0.55 * h2.y * h2.y, (h2.z - 0.35) * 0.5, 0.7 + 2.0 * h2.w * h2.w);
        a.k = vec4f(mix(0.45, 1.6, h.w * h.w * h.w), 0.10, mix(1.5, 6.0, h2.y), h.w);
      }
    }
    ps[id.x] = a; return;
  }
  let uv = a.p.xy / vec2f(u.asp, 1.0);
  let air = textureSampleLevel(velT, samp, clamp(uv, vec2f(0.0), vec2f(1.0)), 0.0).xy;
  let z = textureSampleLevel(noi, rep, a.p.xy * 2.1 + vec2f(a.k.w * 3.0, u.t * 0.35), 0.0).xy + 0.8 * textureSampleLevel(noi, rep, a.p.xy * 6.3 + vec2f(u.t * 0.6, a.k.w * 5.0), 0.0).zw;
  let wind = vec3f(air * 0.8 + z * 0.8, 0.0);
  let nv = wind + (a.v.xyz - wind) * exp(-u.dt * a.k.z) + vec3f(0.0, a.k.y * u.dt, 0.0);
  a.v = vec4f(nv, a.v.w - u.dt);
  a.p = vec4f(a.p.xyz + nv * u.dt + vec3f(u.cam * u.dt, 0.0), max(a.p.w - u.dt * (0.05 + 0.12 * a.p.w * a.p.w * a.p.w * a.p.w), 0.0));
  if (a.p.z > 0.9 || uv.x < -0.3 || uv.x > 1.3 || uv.y > 1.3 || uv.y < -0.4) { a.v.w = 0.0; }
  ps[id.x] = a;
}`;
  const SH_SPK = COMMON + PST + /* wgsl */ `
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> ps: array<P>;
struct SO { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) c: vec3f, @location(2) @interpolate(flat) hl: f32 };
fn proj(p: vec3f) -> vec3f { let s = 1.0 / (1.0 - 0.75 * clamp(p.z, -0.6, 1.0)); let c = vec2f(u.asp * 0.5, 0.5); return vec3f(c + (p.xy - c) * s, s); }
@vertex fn vs(@builtin(vertex_index) i: u32, @builtin(instance_index) k: u32) -> SO {
  var o: SO;
  let a = ps[k];
  if (a.v.w <= 0.0) { o.pos = vec4f(9.0, 9.0, 0.0, 1.0); return o; }
  let e = proj(a.p.xyz);
  let b = proj(a.p.xyz - a.v.xyz * 0.5 / 24.0);            // выдержка 180° при 24 к/с
  let d = e.xy - b.xy; let len = length(d);
  let dir = select(vec2f(1.0, 0.0), d / max(len, 1e-6), len > 1e-5);
  let r = 0.00135 * a.k.x * e.z;
  let ext = r * 3.2;
  let sx = select(-1.0, 1.0, (i & 1u) == 1u); let sy = select(-1.0, 1.0, i == 2u || i == 4u || i == 5u);
  let mid = (e.xy + b.xy) * 0.5;
  let loc = vec2f(sx * (len * 0.5 + ext), sy * ext);
  let P = mid + dir * loc.x + vec2f(-dir.y, dir.x) * loc.y;
  o.pos = vec4f(P.x / u.asp * 2.0 - 1.0, 1.0 - P.y * 2.0, 0.0, 1.0);
  o.q = loc / r; o.hl = len * 0.5 / r;
  let fade = smoothstep(0.0, 0.25, a.v.w);
  let tw = 0.75 + 0.25 * sin(u.t * (20.0 + 30.0 * a.k.w) + a.k.w * 40.0);
  // 2300 К в начале; яркость делится на длину следа: та же энергия за выдержку
  o.c = vec3f(1.0, 0.50, 0.16) * wien(a.p.w) * fade * tw * mix(3.0, 6.0, u.hdr) / sqrt(1.0 + o.hl * 0.35);
  return o;
}
@fragment fn fs(i: SO) -> @location(0) vec4f {
  let x = max(abs(i.q.x) - i.hl, 0.0);
  let t = clamp(0.5 + 0.5 * i.q.x / max(i.hl, 0.5), 0.0, 1.0);   // 0 хвост, 1 голова
  let y = i.q.y / mix(0.35, 1.0, t);
  let r2 = x * x + y * y;
  return mix(0.25, 1.15, t * t) * vec4f(i.c * (exp(-r2 * 1.1) + 0.10 * exp(-r2 * 0.28)) * u.frag, 0.0);
}`;

  // 9) карта смещений (H): фронт ударной волны и марево от градиента горячего газа
  // ---------- решение «горит или просто тёплое» (CPU, плитки) ----------
  // Возвращает уверенность по плиткам. tiles: Float32Array [кайма, ядро, перепады, контраст, sad0, sadBest, dx, dy] × n
  function makeJudge(tw, th) {
    const n = tw * th, conf = new Float32Array(n), act = new Float32Array(n), pm = new Float32Array(n), lab = new Int32Array(n), stack = new Int32Array(n);
    const J = { conf, act, blobs: [], fire: 0, center: [0.5, 0.5], radius: 0, cam: [0, 0], power: 0 };
    J.hist = []; J.rise = 0;
    J.prior = J.burnT = J.age = J.wait = J.wash = J.fire = J.show = 0;
    J.reset = () => { J.prov = null; J.hist = []; J.dv = []; J.ev = J.ev2 = J.sus = 0; J.ign = null; pm.fill(0); if (J.fire > 0.01) J.prior = J.burnT > 0.4 || J.wait > 0.2 ? 1 : 0; J.burnT = J.age = J.wait = J.wash = 0;   // горело долго или только что доказан взрыв: после склейки верим быстрее
      conf.fill(0); act.fill(0); J.fire = 0; J.power = 0; };
    J.prov = null; J.pt = 0;
    // still: первый кадр нового плана. Движения ещё нет, поэтому смотрим только на вид пятна; нужно, чтобы пламя, горевшее до склейки, не мигало
    J.step = (t, dt, boom, wit, still) => {
      lab.fill(0); J.blobs = [];
      let id = 0, tot = 0, cx = 0, cy = 0;
      const mass = (i) => Math.max(t[i * 16], t[i * 16 + 1]);
      // движение камеры: медиана сдвига по плиткам без огня с заметной фактурой
      const mx = [], my = [];
      for (let i = 0; i < n; i++) if (mass(i) < 0.05 && t[i * 16 + 3] > 0.03) { mx.push(t[i * 16 + 6]); my.push(t[i * 16 + 7]); }
      const med = (a) => a.length > 12 ? a.sort((x, y) => x - y)[a.length >> 1] : 0;
      J.cam = still ? [0, 0] : [med(mx) / dt, med(my) / dt];
      if (J.prior > 0) J.prior -= dt;
      J.age += dt; J.burnT = J.fire > 0.003 ? J.burnT + dt : 0;
      // остальной кадр: насколько он тёмный, тёплый и подвижный сам по себе
      let rr = 0, rc = 0, rn = 0, rl = 0, bright = 0; for (let i = 0; i < n; i++) { const L = t[i * 16 + 14]; if (mass(i) < 0.05) { rl += L; rn++; if (L > 0.3) bright++; if (t[i * 16 + 3] > 0.012) { rr += t[i * 16 + 5]; rc += t[i * 16 + 3]; } } }
      J.rest = rc > 0.3 ? rr / rc : 0; J.dark = rn ? rl / rn : 1; J.bright = bright / n;
      // горячее во всём кадре и насколько его прибавилось за полсекунды внутри одного плана
      let hot = 0, hotc = 0; for (let i = 0; i < n; i++) { hot += mass(i); hotc += t[i * 16 + 1]; }
      hot /= n; hotc /= n; J.time = (J.time || 0) + dt; J.hist.push([J.time, hot, hotc]); while (J.hist.length > 2 && J.time - J.hist[0][0] > 0.55) J.hist.shift();
      let h0 = 1, c0 = 1; for (const h of J.hist) { h0 = Math.min(h0, h[1]); c0 = Math.min(c0, h[2]); }
      J.hot = hot; J.hotc = hotc; J.rise = hot - h0; J.risec = hotc - c0;
      const want = new Float32Array(n), up = new Float32Array(n).fill(0.16);
      for (let s = 0; s < n; s++) {
        if (lab[s] || mass(s) < 0.05) continue;
        id++; let sp = 0; stack[sp++] = s; lab[s] = id;
        const b = { id, n: 0, rim: 0, core: 0, edge: 0, con: 0, res: 0, cw: 0, lv: 0, h: [0, 0, 0, 0, 0, 0], L: 0, w: 0, x: 0, y: 0, cells: [] };
        while (sp) {
          const i = stack[--sp], x = i % tw, y = (i / tw) | 0, m = mass(i), o = i * 16;
          b.n++; b.rim += t[o]; b.core += t[o + 1]; b.edge += t[o + 2] * m; b.con += t[o + 3] * m; b.res += t[o + 5] * m * (t[o + 3] + 0.002); b.cw += m * (t[o + 3] + 0.002); b.w += m; b.lv += t[o] * sstep(0.025, 0.06, t[o + 5]); b.h[0] += t[o + 8]; b.h[1] += t[o + 9]; b.h[2] += t[o + 10]; b.h[3] += t[o + 11]; b.h[4] += t[o + 12]; b.h[5] += t[o + 13]; b.L += t[o + 14]; b.x += x * m; b.y += y * m; b.cells.push(i);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
            const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= tw || Y >= th) continue;
            const j = Y * tw + X; if (!lab[j] && mass(j) >= 0.05) { lab[j] = id; stack[sp++] = j; }
          }
        }
        b.res /= b.cw; b.con /= b.w; b.edge /= b.w; b.lv /= b.rim + 0.01; b.x /= b.w; b.y /= b.w;
        const W = b.h[5] + 1e-6, mL = b.h[0] / W, mG = b.h[1] / W;
        b.sL = Math.sqrt(Math.max(b.h[3] / W - mL * mL, 0)); b.sG = Math.sqrt(Math.max(b.h[4] / W - mG * mG, 0));
        b.corr = (b.h[2] / W - mL * mG) / (b.sL * b.sG + 1e-4); b.mL = mL; b.mG = mG; b.L /= b.n;
        // кольцо вокруг пятна: пламя светлее окружения
        let rs = 0, rn = 0; for (const i of b.cells) { const x = i % tw, y = (i / tw) | 0; for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) { const X = x + dx, Y = y + dy, j = Y * tw + X; if (X >= 0 && Y >= 0 && X < tw && Y < th && lab[j] !== id && mass(j) < 0.05) { rs += t[j * 16 + 14]; rn++; } } }
        b.ring = rn ? rs / rn : 0.5; b.open = rn;
        // расширение от центра: средняя радиальная скорость каймы, высот кадра в секунду
        let dv = 0, dw = 0; for (const i of b.cells) { const X = i % tw - b.x, Y = ((i / tw) | 0) - b.y, R = Math.hypot(X, Y), m = mass(i); if (R > 0.8) { dv += m * ((t[i * 16 + 6] - J.cam[0] * dt) * X + (t[i * 16 + 7] - J.cam[1] * dt) * Y) / R; dw += m; } }
        b.div = dw ? dv / dw / dt : 0;
        // уже доказанный взрыв: дальше держим его и на свету, пока пятно остаётся похожим на пламя (темнота кадра и дрожание не нужны)
        let pr = 0; for (const i of b.cells) pr = Math.max(pr, pm[i]);
        b.hold = sstep(0.6, 0.8, b.corr) * sstep(0.05, 0.09, b.sL) * sstep(0.12, 0.22, b.mL - b.ring) * (1 - sstep(0.1, 0.2, b.edge));
        b.hold *= sstep(0.004, 0.012, b.res); if (pr > 0.5) { const q = b.res > 0.02 ? 1 : pr * Math.exp(-dt / 1.2); for (const i of b.cells) pm[i] = q; b.proof = 1; }
        b.score = Math.max(J.score(b), b.proof ? b.hold : 0);
        // пятно, которое уже горит, поджигает новые свои плитки сразу; мелкое (фонарь, вспышка оружия) доказывает дольше
        let lit = 0; for (const i of b.cells) lit = Math.max(lit, act[i] * Math.min(1, mass(i) * 3)); b.lit = lit;
        const tu = b.proof ? 0.05 : J.prior > 0 ? 0.09 : (b.w > 40 ? 0.14 : b.w > 12 ? 0.25 : 0.5) * (J.rest > 1.4 ? 3 : 1) * (J.age < 0.4 ? 2.5 : 1);   // горело до склейки: верим быстрее, секунду
          // весь кадр летит: доказательств нужно больше
        for (const i of b.cells) { want[i] = Math.max(b.score, b.score > 0.05 && lit > 0.5 ? lit * 0.97 : 0); up[i] = tu; if (lit > 0.5 && b.score > 0.2 && act[i] < lit * 0.9) act[i] = lit * 0.9; }
        J.blobs.push(b);
      }
      if (still) {
        J.prov = new Float32Array(n); J.pt = 0; let q = 0;
        for (const b of J.blobs) { const s = J.look(b); if (s > 0.3) for (const i of b.cells) { J.prov[i] = sstep(0.3, 0.5, s); q += J.prov[i] * mass(i); } }
        if (q < 1 || J.blobs.some((b) => b.w > 0.09 * n && b.core > 0.93 * b.w)) J.prov = null;
        act.fill(0); conf.fill(0); if (J.prov) conf.set(J.prov); J.show = J.prov ? q / n : 0; J.fire = 0; return J;
      }
      if (J.prov && ((J.pt += dt) > 0.25 || J.wash > 0)) J.prov = null; const pf = 1 - sstep(0.12, 0.25, J.pt);
      // монтажная засветка: большое почти сплошь выбитое пятно. У огня такого размера всегда есть оранжевая кайма (замер: огонь до 0,90, засветка 0,94-0,99)
      J.wash = J.blobs.some((b) => b.w > 0.09 * n && b.core > 0.93 * b.w && !b.proof) ? 0.4 : Math.max(0, J.wash - dt);
      if (J.wash > 0) { want.fill(0); J.ev = J.ev2 = 0; J.burnT = 0; } else birth(t, dt, wit, want, up);
      J.fire = 0; let pw = 0, sh = 0;
      for (let i = 0; i < n; i++) {
        const k = want[i] > act[i] ? 1 - Math.exp(-dt / up[i]) : 1 - Math.exp(-dt / (want[i] > 0 || mass(i) > 0.05 ? 1.0 : 0.25));
        act[i] += (want[i] - act[i]) * k;
        if (boom && want[i] > 0.4) act[i] = Math.max(act[i], 0.6);
        conf[i] = sstep(0.45, 0.62, act[i]);
        const m = mass(i) * conf[i]; if (J.prov) conf[i] = Math.max(conf[i], J.prov[i] * pf); sh += mass(i) * conf[i]; tot += m; cx += (i % tw + 0.5) * m; cy += (((i / tw) | 0) + 0.5) * m; pw += m * t[i * 16 + 5];
      }
      J.fire = tot / n; J.show = sh / n; if (tot > 0.01) J.center = [cx / tot / tw, cy / tot / th];
      J.radius = Math.sqrt(tot / Math.PI) / th; J.power = pw / Math.max(tot, 0.01);
      return J;
    };
    // Рождение взрыва узнаётся по поведению, а не по темноте кадра: за полсекунды внутри плана появилось добела раскалённое пятно,
    // которого не было; остальной кадр стоит; пятно ярче окружения и расширяется от центра, форма кипит.
    // Свидетель: вспышка в кадре вместе с ударом в басу (window.__kaSnd). Копится два-три кадра: один кадр ничего не доказывает.
    function birth(t, dt, wit, want, up) {
      for (let i = 0; i < n; i++) if (t[i * 16] < 0.02 && t[i * 16 + 1] < 0.02) pm[i] *= Math.exp(-dt / 0.4);
      const b = J.blobs.reduce((x, y) => (!x || y.w > x.w ? y : x), null); J.wait = Math.max(0, J.wait - dt);
      if (!b || b.w < 3) { J.dv = []; J.ev *= 0.7; J.ev2 *= 0.9; return; }
      J.dv.push(b.div); if (J.dv.length > 3) J.dv.shift(); const d3 = J.dv.reduce((x, y) => x + y, 0) / 3;
      // только в тёмном кадре: днём за взрыв сходила рыжая улица на солнце, а у настоящего пламени (ракета) полосы выходили бурыми комками и на кадр ложилась пелена
      const sure = 1 - sstep(0.22, 0.32, J.dark);
      const e = sure * sstep(0.45, 0.65, J.rise / Math.max(J.hot, 1e-3)) * Math.max(sstep(0.008, 0.02, J.risec), sstep(0.015, 0.03, J.rise) * sstep(0.003, 0.006, J.risec)) * sstep(0.10, 0.14, b.sL) * sstep(0.7, 0.85, b.corr)
        * sstep(0.15, 0.25, b.mL - b.ring) * sstep(0.10, 0.22, b.core / b.w) * (1 - sstep(0.92, 0.97, b.core / b.w)) * (1 - sstep(0.04, 0.12, b.edge)) * (1 - sstep(0.6, 1.0, J.rest));
      const q = b.res / (b.con + 1e-4), boil = sstep(0.02, 0.04, b.res) * sstep(0.35, 0.6, q) * sstep(0.25, 0.45, b.lv) * sstep(0.05, 0.12, Math.max(b.div, d3));
      J.sus = e > 0.6 ? J.sus + dt : 0;
      J.ev = J.ev * Math.pow(0.75, dt * 24) + e * Math.max(boil, sstep(0.25, 0.4, d3), wit && J.sus > 0.12 ? 1 : 0) * dt * 24;
      // дальний или медленный взрыв: расширение на плитках не видно, но форма кипит, а пятно всё растёт. Доказывается вчетверо дольше
      J.ev2 = J.ev2 * Math.pow(0.92, dt * 24) + e * sstep(0.02, 0.032, b.res) * sstep(0.35, 0.5, q) * sstep(0.03, 0.15, b.lv) * dt * 24;
      if ((J.ev < 0.9 && J.ev2 < 3) || J.wait > 0) return;
      J.wait = 1.2;
      for (const i of b.cells) { pm[i] = 1; act[i] = Math.max(act[i], 0.8); want[i] = Math.max(want[i], 0.8); up[i] = 0.05; } b.proof = 1;
      J.ign = { x: (b.x + 0.5) / tw, y: (b.y + 0.5) / th, power: clamp(0.35 + 3 * J.risec, 0.35, 1), r: Math.sqrt(b.w / Math.PI) / th };
    }
    // Пороги по замерам: огонь (Sintel) против заката, ламп, рыжих волос, пустыни, голограмм, драки роботов и титров (Sintel, Tears of Steel)
    J.look = (b) => sstep(0.6, 0.85, b.corr) * sstep(0.05, 0.10, b.sL) * sstep(0.02, 0.10, b.core / b.w) * (1 - sstep(0.92, 0.97, b.core / b.w))
      * sstep(0.25, 0.42, b.mL - b.ring) * (1 - sstep(0.04, 0.12, b.edge)) * (1 - sstep(0.18, 0.2, J.dark)) * (1 - sstep(0.12, 0.18, J.bright));
    J.score = (b) => sstep(0.7, 1.3, b.res / (b.con + 1e-4)) * sstep(0.04, 0.075, b.res)   // форма меняется, сдвигом не объяснить
      * sstep(0.6, 0.85, b.corr) * sstep(0.05, 0.10, b.sL)      // ярче = желтее, и перепад яркости внутри большой
      * sstep(0.02, 0.10, b.core / b.w) * (1 - sstep(0.92, 0.97, b.core / b.w))   // есть добела раскалённое ядро, но не сплошь белое пятно (засветка, переход)
      * sstep(0.5, 0.75, b.lv)                                  // меняется почти вся кайма, а не один край
      * sstep(0.25, 0.42, b.mL - b.ring) * (1 - sstep(0.04, 0.12, b.edge))
      * (1 - sstep(0.18, 0.2, J.dark)) * (1 - sstep(0.12, 0.18, J.bright));   // остальной кадр тёмный: на полных фильмах так отсекаются закаты и проезды в тёплом свете (днём огонь не продолжаем)
    return J;
  }

  // ---------- движок: один на все фишки файла ----------
  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  const M = {};                                            // фишки по короткому имени
  const E = { after: [], live: 0, f: 0, gen: 0 };
  const PAR = { cool: 1.0, buoy: 2.6, vort: 6, turb: 2.2 };
  const k = (id) => (M[id] && M[id]._ok && M[id].settings.on ? M[id].settings.strength / 100 : 0);
  function create(ctx) {
    if (E.dev === ctx.device) return;
    const dev = E.dev = ctx.device, g = ctx.gpu, B = GPUBufferUsage;
    E.key = null; E.texs = E.bufs = null; E.gp = g;
    const cp = (code, name) => dev.createComputePipeline({ label: 'phys ' + name, layout: 'auto', compute: { module: dev.createShaderModule({ code, label: 'phys ' + name }), entryPoint: 'main' } });
    const rp = (code, name, target, constants, vs = 'vs') => { const m = dev.createShaderModule({ code, label: 'phys ' + name }); return dev.createRenderPipeline({ label: 'phys ' + name, layout: 'auto', vertex: { module: m, entryPoint: vs }, fragment: { module: m, entryPoint: 'fs', targets: [target], ...(constants ? { constants } : {}) }, primitive: { topology: 'triangle-list' } }); };
    E.p = {
      raw: cp(CS_RAW, 'raw'), tile: cp(CS_TILE, 'tile'), seed: cp(CS_SEED, 'seed'), rim: cp(CS_RIM, 'rim'), vel: cp(CS_VEL, 'vel'), div: cp(CS_DIV, 'div'), jac: cp(CS_JAC, 'jac'), proj: cp(CS_PROJ, 'proj'), dye: cp(CS_DYE, 'dye'), emit: cp(CS_EMIT, 'emit'), spk: cp(CS_SPK, 'spk'),
      fire: rp(FS_FIRE, 'fire', UDAR.target('light')), bar: rp(FS_FIRE, 'fire-bar', UDAR.target('sharp'), { BAR: 1 }), barC: rp(FS_FIRE, 'fire-cut', UDAR.target('glow'), { BAR: 1, CUT: 1 }, 'vsCut'), lit: rp(FS_LIT, 'fire-lit', UDAR.target('mul')), spkR: rp(SH_SPK, 'sparks', UDAR.target('sharp')),
    };
    E.samp = g.sampLin; E.rep = g.sampRep;
    E.ub = dev.createBuffer({ size: 224, usage: B.UNIFORM | B.COPY_DST }); E.uf = new Float32Array(56);
    E.gb = dev.createBuffer({ size: 16, usage: B.UNIFORM | B.COPY_DST });
    E.ps = dev.createBuffer({ size: NP * 48, usage: B.STORAGE | B.COPY_DST });
    // безвихревой шум, плитка 128×128: ротор суммы синусоид с целыми частотами
    const S = 128, a = new Int8Array(S * S * 4); let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let c = 0; c < 2; c++) {
      const w = Array.from({ length: 22 }, () => { const kx = Math.round((rnd() * 2 - 1) * 7), ky = Math.round((rnd() * 2 - 1) * 7); return [kx, ky || 1, rnd() * 6.283]; });
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        let u = 0, v = 0;
        for (const [kx, ky, ph] of w) { const q = Math.cos((kx * x + ky * y) / S * 6.28318 + ph) / Math.hypot(kx, ky); u += ky * q; v -= kx * q; }
        const i = (y * S + x) * 4 + c * 2; a[i] = clamp(u / 7 * 127, -127, 127); a[i + 1] = clamp(v / 7 * 127, -127, 127);
      }
    }
    E.noi = dev.createTexture({ size: [S, S], format: 'rgba8snorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    dev.queue.writeTexture({ texture: E.noi }, a, { bytesPerRow: S * 4 }, [S, S]);
  }
  function size(f) {
    const v = f.view, cw = f.canvas.width, ch = f.canvas.height, key = [cw, ch, ...v].map((x) => (+x).toFixed(3)).join();
    if (E.key === key) return;
    E.key = key;
    for (const t of E.texs || []) t.destroy(); for (const b of E.bufs || []) b.destroy();
    const cv = cw / ch, va = cv * v[2] / v[3], t = E.gp.stex;
    const sh = Math.round(SW / va), th = Math.max(8, Math.round(TW / va)), gh = Math.round(GW / cv), dh = Math.round(DW / cv);
    E.asp = cv; E.g = { sh, th, gh, dh }; E.vh = v[3];
    E.raw = [t(SW, sh), t(SW, sh)]; E.seed = t(SW, sh); E.rim = t(128, 12);
    E.conf = E.dev.createTexture({ size: [TW, th], format: 'rgba8snorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    E.vel = [t(GW, gh), t(GW, gh)]; E.pr = [t(GW, gh, 'r32float'), t(GW, gh, 'r32float')]; E.dv = t(GW, gh, 'r32float'); E.dye = [t(DW, dh), t(DW, dh)]; E.em = t(DW, dh);
    E.texs = [...E.raw, E.seed, E.rim, E.conf, ...E.vel, ...E.pr, E.dv, E.em, ...E.dye];
    E.tb = E.dev.createBuffer({ size: TW * th * 64, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    E.rb = [0, 1, 2].map(() => ({ b: E.dev.createBuffer({ size: TW * th * 64, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), busy: false }));
    E.bufs = [E.tb, ...E.rb.map((r) => r.b)];
    E.dev.queue.writeBuffer(E.gb, 0, new Uint32Array([TW, th, 0, 0]));
    E.judge = makeJudge(TW, th); E.cd = new Int8Array(TW * th * 4);
    E.bg = {}; E.ids = new Map(); E.live = 0; E.rst = 1; E.hold = 0; E.still = false; E.hist = 0; E.vi = E.di = 0; E.gen++;
  }
  // привязки кэшируются; кадр приходит в одной из двух текстур, поэтому его номер входит в ключ
  const sid = (t) => { if (!E.ids.has(t)) { if (E.ids.size > 6) { E.ids.clear(); E.bg = {}; } E.ids.set(t, E.ids.size); } return 's' + E.ids.get(t); };
  const bg = (p, key, list) => E.bg[key] || (E.bg[key] = E.dev.createBindGroup({ layout: p.getBindGroupLayout(0), entries: list.map((r, i) => ({ binding: i, resource: r instanceof GPUTexture ? r.createView() : r instanceof GPUBuffer ? { buffer: r } : r })) }));

  // разбор кадра: дёшево и всегда, пока включена хоть одна фишка файла
  function analyze(f) {
    if (E.anaN === f.n) return; E.anaN = f.n;
    size(f);
    if (f.cut) {
      E.judge.reset(); E.hist = 0; E.bl = E.burst = E.ign = null; E.gl = E.gk = 0; E.gen++;
      // до склейки горело: газ в полосах не пропадает, а ждёт первого взгляда на новый план
      E.hold = E.judge.prior > 0 && E.live > 0 && f.dt >= 0.005 && Math.abs(f.mediaTime - E.mt) < 0.2 ? 1 : 0; E.still = E.hold > 0; E.rst = E.hold ? 2 : 1;
      if (!E.hold) { E.live = 0; E.dev.queue.writeTexture({ texture: E.conf }, new Int8Array(TW * E.g.th * 4), { bytesPerRow: TW * 4 }, [TW, E.g.th]); } else E.live = 8;
    }
    E.mt = f.mediaTime;
    if (f.dt < 0.005) return;                              // тот же кадр (пауза)
    E.f++;
    const c = E.f & 1, src = f.src, q = sid(src);
    const ps = f.enc.beginComputePass({ label: 'огонь: разбор', timestampWrites: UDAR.prof.next('огонь: разбор') });
    ps.setPipeline(E.p.raw); ps.setBindGroup(0, bg(E.p.raw, q + 'raw' + c, [E.samp, src, E.raw[c]])); ps.dispatchWorkgroups(SW / 8, Math.ceil(E.g.sh / 8));
    const r = (E.hist > 0 || E.still) && E.rb.find((x) => !x.busy);
    if (r) { ps.setPipeline(E.p.tile); ps.setBindGroup(0, bg(E.p.tile, 'tile' + c, [E.raw[c], E.raw[1 - c], E.tb, E.gb])); ps.dispatchWorkgroups(TW / 4, Math.ceil(E.g.th / 4)); }
    ps.end();
    if (r) { r.busy = true; f.enc.copyBufferToBuffer(E.tb, 0, r.b, 0, r.b.size); const gen = E.gen, dt = f.dt, still = E.still; E.still = false; queueMicrotask(() => read(r, gen, dt, f, still)); }   // после submit ядра
    E.hist++;
  }
  function read(r, gen, dt, f, still) {
    E.pending = r.b.mapAsync(GPUMapMode.READ).then(() => {
      const t = new Float32Array(r.b.getMappedRange().slice(0)); r.b.unmap(); r.busy = false;
      if (gen !== E.gen) return;
      if (f.A.stats.cut && !still) { E.judge.reset(); return; }
      const J = E.judge.step(t, clamp(dt, 0.01, 0.1), E.boom > 0, f.A.bass && f.A.bass.ok && f.A.bass.env > 0.3 && f.A.events.some((e) => e.age < 0.4 && e.power > 0.2), still);
      if (still && !J.prov) E.live = E.hold = 0;             // новый план не горит
      if (J.ign) { E.ign = J.ign; J.ign = null; } if (E.boom > 0) E.boom--;
      const kv = E.vh / (4 * dt);
      // край пятна проходит по самой картинке, а не по плиткам: уверенность расширяется на две плитки наружу
      const W = TW, H = E.g.th; let a = J.conf;
      if (J.show > 0) for (let q = 0; q < 2; q++) { const o = new Float32Array(a); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (a[i] > 0.05) for (const [dx, dy] of NB) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H) o[Y * W + X] = Math.max(o[Y * W + X], a[i] * 0.85); } } a = o; }
      for (let i = 0; i < a.length; i++) { E.cd[i * 4] = a[i] * 127; E.cd[i * 4 + 1] = clamp(t[i * 16 + 6] * kv, -1, 1) * 127; E.cd[i * 4 + 2] = clamp(t[i * 16 + 7] * kv, -1, 1) * 127; }
      E.dev.queue.writeTexture({ texture: E.conf }, E.cd, { bytesPerRow: TW * 4 }, [TW, E.g.th]);
      if (J.fire > 0.0004) E.live = 60; else if (J.prov) E.live = Math.max(E.live, 8);   // ~2,5 с после последнего огня догорает и гаснет
      f.A.phys = { fire: J.show, center: J.center, radius: J.radius, power: J.power, tempK: 1900, tex: J.show > 0.0004 ? E.dye[E.di] : null };
    }).catch(() => { r.busy = false; });
  }

  // взрыв из событий ядра. Доверяем, только если вспышка сильная и есть чем подтвердить: огонь на месте или удар в басу
  function blast(e, f) {
    if (E.bl && E.bl.t < 0.6) return;                      // один взрыв = одно событие, кто бы его ни заметил первым
    const v = f.view, x = (v[0] + e.x * v[2]) * E.asp, y = v[1] + e.y * v[3], p = clamp(e.power, 0.2, 1), r = clamp((e.r || 0.05 + 0.16 * p) * v[3], 0.04, 0.3);
    E.burst = { x, y, r, p, n: 0 }; E.bl = { x, y, r, p, t: 0 }; E.boom = 6; E.live = 60;
  }
  const isBlast = (e) => e.power > 0.3 && E.judge.fire > 0.003;   // только там, где судья уже признал огонь: белая вспышка, голограмма и жёлтая краска взрывом не считаются

  // шаг симуляции: один раз на кадр, кто бы из фишек ни позвал первым. true = есть что рисовать
  function sim(f) {
    if (E.simN === f.n) return E.act; E.simN = f.n;
    if (!E.g) return (E.act = false);
    const v = f.view, enc = f.enc, on = { fire: k('fire'), sparks: k('sparks') };
    E.on = on;
    if (f.dt < 0.005) return E.act;                        // пауза: рисуем то же состояние
    const dt = clamp(f.dt, 0.008, 0.06);
    for (const e of f.A.events) if (!e._phys && e.age < 0.2 && isBlast(e)) { e._phys = true; blast(e, f); if (M.bass) boom(e, f); }
    if (E.ign) { const e = E.ign; E.ign = null; blast(e, f); if (M.bass) boom(e, f); }
    if (E.live <= 0) { E.rst = 1; E.bl = E.burst = null; E.gl = E.gk = 0; return (E.act = false); }
    E.live--; if (E.hold && !E.still && E.judge.prov) E.hold = Math.max(0, E.hold - dt / 0.25); else if (E.judge.fire > 0) E.hold = 0;
    const u = E.uf, J = E.judge;
    u.set([v[0], v[1], v[0] + v[2], v[1] + v[3], E.asp, dt, (f.now || 0) % 100, E.rst,
      on.fire, 1, 0.4, f.peak > 1 ? 1.5 : 1.0, PAR.cool, PAR.buoy, PAR.vort, PAR.turb]);
    const b = E.burst; u.set(b ? [b.x, b.y, b.r, b.p * dt * 24 * Math.exp(-b.n / 2.5) * 0.55] : [0, 0, 0, 0], 16); u[44] = b ? b.p * Math.exp(-b.n * 0.35) : 0; if (b && ++b.n > 6) E.burst = null;
    u.set([clamp(J.cam[0] * E.vh, -2, 2), clamp(J.cam[1] * E.vh, -2, 2), on.sparks, 0, E.f % 65536, E.hold, f.peak > 1 ? 1 : 0, Math.min(on.sparks, 1.5)], 20);
    // ход взрыва по времени: толчок и искры (~0,2 с) → напор газа за раму (рост 0,1 с, спад ~0,6 с) → обычное остывание
    const B = E.bl; if (B) {
      const t = B.t; B.m = Math.max(B.m || 1e-3, J.show);
      // свет держится, пока шар виден в фильме, и мерцает вместе с ним; большой взрыв освещает сцену сам
      if (B.g === undefined) B.g = E.gk || 0; B.g += (Math.min(1, J.show / B.m) - B.g) * (1 - Math.exp(-dt / 0.05));
      B.w = Math.max(B.w || 0, J.radius); const sm = 1 - sstep(0.36, 0.52, B.w);   // огонь на полкадра светит сам
      // Судья узнаёт взрыв позже, чем он виден: свет вставал на весь кадр одним скачком, а следующий взрыв со своим размером его дёргал.
      // Поэтому сила (по корню: начало мягкое), размер и место пятна идут к цели за ~0,25 с
      const gt = (0.6 + 0.4 * B.p) * B.g * (1 - sstep(1.4, 2.3, t)) * sm, a0 = E.gl || 0, ga = E.gl = a0 + clamp(Math.sqrt(gt) - a0, -dt / 0.3, dt / 0.25), glare = 4 * ga * ga; E.gk = B.g;
      const at = [(v[0] + J.center[0] * v[2]) * E.asp, v[1] + J.center[1] * v[3], B.r], gp = E.gp3 = a0 > 0 && E.gp3 ? E.gp3.map((x, i) => x + (at[i] - x) * (1 - Math.exp(-dt / 0.2))) : at;
      u.set([gp[0], gp[1], sm], 28);   // последнее: маленький взрыв (1) или большой (0)
      u.set([B.x, B.y, gp[2], B.p, t, glare, B.p * Math.min(1, t / 0.10) * Math.exp(-Math.max(0, t - 0.25) / 0.6), 0], 48);
      B.t += dt; if (B.t > 2.5) E.bl = null;
    } else { u.fill(0, 48); E.gl = E.gk = 0; }
    u[46] = f.canvas.height;
    E.dev.queue.writeBuffer(E.ub, 0, u);
    if (on.fire || on.sparks) {
      const c = E.f & 1, i0 = E.vi, d0 = E.di, g = E.g, src = f.src, q = sid(src), jac = [6, 8, JAC][f.quality];
      const ps = enc.beginComputePass({ label: 'огонь: жидкость', timestampWrites: UDAR.prof.next('огонь: жидкость') });
      const run = (p, key, list, w, h) => { ps.setPipeline(p); ps.setBindGroup(0, bg(p, key, list)); ps.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8)); };
      run(E.p.seed, q + 'seed' + c, [E.samp, src, E.raw[c], E.conf, E.seed], SW, g.sh);
      run(E.p.rim, q + 'rim' + c, [E.samp, E.seed, E.raw[c], E.rim, src, E.conf], 128, 4);
      run(E.p.vel, 'vel' + i0, [E.samp, E.ub, E.vel[i0], E.seed, E.conf, E.noi, E.rep, E.vel[1 - i0], E.rim], GW, g.gh);
      run(E.p.div, 'div' + i0, [E.vel[1 - i0], E.dv], GW, g.gh);
      for (let n = 0; n < jac; n++) run(E.p.jac, 'jac' + (n & 1), [E.pr[n & 1], E.dv, E.pr[1 - (n & 1)]], GW, g.gh);
      run(E.p.proj, 'proj' + i0, [E.pr[0], E.vel[1 - i0], E.vel[i0]], GW, g.gh);
      run(E.p.dye, 'dye' + i0 + d0, [E.samp, E.ub, E.vel[i0], E.dye[d0], E.seed, E.conf, E.noi, E.rep, E.dye[1 - d0], E.rim], DW, g.dh);
      E.di = 1 - d0;
      if (on.fire) run(E.p.emit, 'emit' + d0, [E.ub, E.dye[1 - d0], E.em], DW, g.dh);
      if (on.sparks) { ps.setPipeline(E.p.spk); ps.setBindGroup(0, bg(E.p.spk, 'spk' + i0, [E.samp, E.ub, E.vel[i0], E.seed, E.noi, E.rep, E.ps])); ps.dispatchWorkgroups(NP / 64); }
      ps.end();
    }
    E.rst = 0;
    return (E.act = true);
  }
  const base = (id, o) => { const m = { group: 'Огонь и взрывы', order: 40, defaultOn: true, init(c) { create(c); E.ctx = c; }, analyze, idle() {}, ...o }; M[id] = m; UDAR.register(m); };
  base('fire', { id: 'phys-fire', title: 'Огонь за рамой', hint: 'Пламя из фильма продолжается на чёрных полосах, движется и гаснет, как настоящее',
    params: [{ key: 'glare', type: 'bool', label: 'Взрыв освещает весь кадр', hint: 'Эксперимент: тёмные места и фигуры перед огнём бледнеют.', def: false }],
    encode(f) {
      if (!sim(f) || E.live <= 0) return false;
      const rp = f.out.begin('light', 'огонь'); rp.setPipeline(E.p.fire); rp.setBindGroup(0, bg(E.p.fire, sid(f.src) + 'fire' + (E.f & 1) + E.di, [E.samp, E.ub, E.em, E.vel[E.vi], f.src, E.conf, f.F, E.rim])); rp.draw(3); rp.end();
      if (this.settings.glare && E.bl && E.bl.t < 2.3) { const l = f.out.begin('mul', 'свет взрыва'); l.setPipeline(E.p.lit); l.setBindGroup(0, bg(E.p.lit, sid(f.src) + 'lit', [E.samp, E.ub, f.src])); l.draw(3); l.end(); }
      // полосы: в полном разрешении (стык с картинкой ровно по пикселю), только там, где они есть
      const v = f.view, W = f.canvas.width, H = f.canvas.height, x0 = Math.floor(v[0] * W), y0 = Math.floor(v[1] * H), x1 = Math.ceil((v[0] + v[2]) * W), y1 = Math.ceil((v[1] + v[3]) * H);
      const R = [[0, 0, W, y0 + 1], [0, y1 - 1, W, H - y1 + 1], [0, y0, x0 + 1, y1 - y0], [x1 - 1, y0, W - x1 + 1, y1 - y0]].filter((a, i) => (i < 2 ? a[3] : a[2]) > 3);
      if (R.length) { const b = f.out.begin('sharp', 'огонь в полосах'); b.setPipeline(E.p.bar); b.setBindGroup(0, bg(E.p.bar, sid(f.src) + 'bar' + (E.f & 1) + E.di, [E.samp, E.ub, E.em, E.vel[E.vi], f.src, E.conf, f.F, E.rim])); for (const a of R) { b.setScissorRect(...a.map((x) => Math.max(0, x))); b.draw(3); } b.end();
        // на кадре склейки полосы пустые: прежнее пламя рядом с новым планом, где огня нет, видно как чужую вспышку
      }
      return true;
    },
    status() { const J = E.judge; return J ? `огонь ${(J.fire * 100).toFixed(1)} % кадра` : ''; } });
  base('sparks', { id: 'phys-sparks', title: 'Искры', hint: 'Летят из огня и взрывов по физике: тяжесть, воздух, остывание; вылетают за кадр', defaultOn: false,      // выглядят наклейкой: разлетаются кругом из одной точки, в том числе поверх фигур перед огнём
    encode(f) {
      if (!sim(f)) return false;
      const rp = f.out.begin('sharp', 'искры'); rp.setPipeline(E.p.spkR); rp.setBindGroup(0, bg(E.p.spkR, 'spkR', [E.ub, E.ps])); rp.draw(6, NP); rp.end(); return true;
    } });

  // ---------- бас в тело: свой низ в момент взрыва ----------
  // Удар: синус с падением 72 → 34 Гц, под ним гул. Маленькие динамики 34 Гц не играют, поэтому есть обертоны 2f…5f:
  // ухо достраивает отсутствующую основную. Выше 250 Гц почти пусто, речь (300…3000 Гц) не задета. Пик ровно 1, громкость задаётся снаружи.
  function boomWave(sr, power, seed) {
    const len = 0.9 + 0.9 * power, n = Math.round(sr * len), o = new Float32Array(n); let ph = 0, r1 = 0, r2 = 0, l1 = 0, l2 = 0, l3 = 0, sd = seed || 7;
    const kn = 1 - Math.exp(-6.2832 * 55 / sr), kl = 1 - Math.exp(-6.2832 * 230 / sr);
    for (let i = 0; i < n; i++) {
      const t = i / sr; ph += (34 + 38 * Math.exp(-t / 0.10)) / sr;
      const at = 1 - Math.exp(-t / 0.004), e = at * Math.exp(-t / (0.16 + 0.16 * power)), w = 6.28318 * ph;
      sd = (sd * 16807) % 2147483647; const z = sd / 1073741823.5 - 1; r1 += (z - r1) * kn; r2 += (r1 - r2) * kn;
      let x = e * (Math.sin(w) + 0.55 * Math.sin(2 * w) + 0.42 * Math.sin(3 * w) + 0.25 * Math.sin(4 * w) + 0.14 * Math.sin(5 * w));
      x += r2 * 7 * at * Math.exp(-t / (0.35 + 0.35 * power)) * Math.min(1, t / 0.05);
      x = Math.tanh(x * 1.1); l1 += (x - l1) * kl; l2 += (l1 - l2) * kl; l3 += (l2 - l3) * kl; o[i] = l3 * Math.min(1, (n - i) / (sr * 0.12));
    }
    let m = 0; for (const x of o) m = Math.max(m, Math.abs(x)); for (let i = 0; i < n; i++) o[i] /= m; return o;
  }
  const PEAK = 0.355;                                      // −9 dBFS: предел при полной силе и громкости 100 %
  const boomBuf = (ac, q) => { const c = E.wavs || (E.wavs = {}); if (!c[q] || c[q].sampleRate !== ac.sampleRate) { const w = boomWave(ac.sampleRate, q, 7 + q * 100 | 0); c[q] = ac.createBuffer(1, w.length, ac.sampleRate); c[q].copyToChannel(w, 0); } return c[q]; };
  function boom(e, f) {
    const K = k('bass'), v = E.ctx.video, A = f.A.bass; if (!K || v.paused || v.muted || !v.volume || v.playbackRate > 1.5) return;
    if (A.ok ? A.env < 0.3 : e.power < 0.6) return;        // фильм в этот момент молчит: наш удар был бы чужим
    const t = performance.now(); if (E.boomT && t - E.boomT < 700) return; E.boomT = t;
    try {
      const ac = E.ac || (E.ac = new AudioContext({ latencyHint: 'interactive' })); if (ac.state === 'suspended') ac.resume();
      const p = clamp(e.power, 0.3, 1);
      // волна считается один раз на силу: расчёт на месте занял бы главный поток ровно в кадр взрыва. Разнообразие даёт высота (±4 %)
      const q = p > 0.75 ? 1 : p > 0.5 ? 0.7 : 0.45, b = boomBuf(ac, q);
      const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.playbackRate.value = 0.96 + 0.08 * Math.random(); g.gain.value = Math.min(PEAK, PEAK * p * K) * v.volume; s.connect(g).connect(ac.destination);
      let lag = 0; try { lag = (window.__vxFrc && +window.__vxFrc.lagMs) || 0; } catch (x) { /* нет плавности */ }
      s.start(ac.currentTime + clamp(lag, 0, 200) / 1000);
      const stop = () => { g.gain.setTargetAtTime(0, ac.currentTime, 0.02); s.stop(ac.currentTime + 0.12); }, vol = () => { if (v.muted || !v.volume) stop(); };
      v.addEventListener('pause', stop); v.addEventListener('seeking', stop); v.addEventListener('volumechange', vol);
      s.onended = () => { v.removeEventListener('pause', stop); v.removeEventListener('seeking', stop); v.removeEventListener('volumechange', vol); clearTimeout(E.acT); E.acT = setTimeout(() => ac.state === 'running' && ac.suspend(), 5000); };
      clearTimeout(E.acT);
    } catch (x) { console.warn('[Удар] бас:', x); }
  }
  E.boomWave = boomWave; E.boom = boom;
  base('bass', { id: 'phys-bass', title: 'Бас от взрыва', hint: 'В момент взрыва добавляет низкий удар; громкость плеера и «без звука» учитываются', defaultOn: false,
    encode(f) {
      // звуковой контекст создаётся заранее, в простое: на месте это сотни миллисекунд ровно в кадр взрыва
      if (!E.ac && !E.acW) { E.acW = 1; (window.requestIdleCallback || setTimeout)(() => { if (!E.acW) return; try { E.ac = new AudioContext({ latencyHint: 'interactive' }); for (const q of [0.45, 0.7, 1]) boomBuf(E.ac, q); E.ac.suspend(); } catch (x) { console.warn('[Удар] бас:', x); } }); }
      sim(f); return false;
    },
    off() { clearTimeout(E.acT); if (E.ac) E.ac.close(); E.ac = null; E.acW = 0; E.wavs = null; } });
  E.M = M; UDAR.phys = E;
})();
