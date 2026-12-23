/*
 * «Удар»: ядро. Один GPUDevice, один холст, анализ кадра, сборка слоёв модулей в итоговую добавку, панель, ⌥U.
 *
 * Как устроен кадр (раз на кадр видео, requestVideoFrameCallback):
 *   видео → srcFull (линейный свет) → src (1/4) → поток, маски, статистика (A) → analyze() модулей → encode() модулей в слои out → итог.
 * Модули не пишут в холст. Они рисуют в слои (линейный свет), а ядро одно собирает из них цель T и выводит разницу с тем, что лежит под холстом.
 *   warp  : rg = откуда взять пиксель, смещение в пикселях видео (складывается)
 *   grade : функция WGSL «цвет → цвет», вставляется прямо в итоговый шейдер (самый дешёвый способ менять цвет попиксельно)
 *   mul   : множитель освещённости (перемножается)
 *   light : половинное разрешение, мягкое: rgb прибавляется, a гасит то, что ниже (premultiplied)
 *   sharp : полное разрешение холста, чёткое: то же самое, поверх light
 */
const UDAR = (() => {
  'use strict';
  const UW = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
  const TEST = UW.__UDAR_TEST__ || null;                 // стенд: { manual: true, on, mods, settings }
  const log = (...a) => console.info('[Удар]', ...a);
  const warn = (...a) => console.warn('[Удар]', ...a);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  // ---------------------------------------------------------------- настройки
  const KEY = 'udar1';
  const DEF = { on: true, v: 3, mods: {} };       // v: какие значения по умолчанию действовали, когда запись создана (перенос в tools/build-udar.py)
  const load = () => { try { const s = GM_getValue(KEY, null); const o = typeof s === 'string' ? JSON.parse(s) : s; return { ...DEF, ...(o || {}), mods: { ...((o && o.mods) || {}) } }; } catch (e) { return { ...DEF, mods: {} }; } };
  const S = TEST ? { on: true, mods: {}, ...(TEST.settings || {}) } : load();
  let saveT = 0;
  const save = () => { if (TEST) return; clearTimeout(saveT); saveT = setTimeout(() => { try { GM_setValue(KEY, JSON.parse(JSON.stringify(S))); } catch (e) { /* без хранилища */ } }, 250); };

  // ---------------------------------------------------------------- модули
  const mods = [];
  function register(m) {
    if (mods.some((x) => x.id === m.id)) { warn('модуль уже есть', m.id); return; }
    m.params = m.params || [];
    m.order = m.order || 0;                               // меньше = раньше (глубина считается до тех, кто ею пользуется)
    m._ok = true; m._ready = false; m._err = '';
    const sv = S.mods[m.id] || (S.mods[m.id] = {});
    m.settings = new Proxy({}, {
      get(_, k) {
        if (k === 'on') return TEST && TEST.mods ? TEST.mods.includes(m.id) : (sv.on !== undefined ? sv.on : !!m.defaultOn);
        if (k in sv) return sv[k];
        if (k === 'strength') return m.strengthDef !== undefined ? m.strengthDef : 100;
        const p = m.params.find((q) => q.key === k); return p ? p.def : undefined;
      },
      set(_, k, v) { sv[k] = v; save(); return true; },
      has() { return true; },
    });
    mods.push(m);
    mods.sort((a, b) => a.order - b.order);
    if (ui) ui.stale = true;
  }
  // фишка с provides (глубина) работает, только пока её просит кто-то из включённых (needs: ['depth'])
  const active = () => {
    const a = mods.filter((m) => m._ok && !m.provides && m.settings.on && (m.settings.strength > 0 || m.provider));
    const need = new Set(a.flatMap((m) => m.needs || []));
    if (!need.size) return a;
    for (let i = 0; i < 3; i++) for (const m of mods) if (m.provides && need.has(m.provides)) (m.needs || []).forEach((n) => need.add(n));
    return mods.filter((m) => a.includes(m) || (m._ok && m.provides && need.has(m.provides)));
  };

  // ---------------------------------------------------------------- WGSL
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
  const FS_CAP = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let c = clamp(textureSampleBaseClampToEdge(src, samp, v.uv).rgb, vec3f(0.0), vec3f(1.0));      // пересвет в YUV даёт до 1,09, а браузер показывает обрезанное: иначе слой разницы темнил белое (255 → 226)
  return vec4f(toLin(c), 1.0);
}`;
  // 1/4: среднее 4×4 четырьмя билинейными выборками; a = гамма-яркость самого яркого из них (искры и лампочки не тонут в среднем)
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
  const FS_BLUR = /* wgsl */ `
struct B { dir: vec2f, s: f32, n: f32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> b: B;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let t = b.dir / vec2f(textureDimensions(tex));
  var s = vec4f(0.0); var w = 0.0; let n = i32(b.n);
  for (var i = -n; i <= n; i++) {
    let o = f32(i) * 2.0; let k = exp(-o * o / (2.0 * b.s * b.s));
    s += textureSampleLevel(tex, samp, v.uv + t * (o + 0.5 * sign(o)), 0.0) * k; w += k;
  }
  return s / w;
}`;
  // пирамида для потока: (Y, dY/dx, dY/dy)
  const FS_PYR = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
fn Y(uv: vec2f) -> f32 { return textureSampleLevel(src, samp, uv, 0.0).r; }
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let t = fwidth(v.uv);
  return vec4f(Y(v.uv), (Y(v.uv + vec2f(t.x, 0.0)) - Y(v.uv - vec2f(t.x, 0.0))) * 0.5, (Y(v.uv + vec2f(0.0, t.y)) - Y(v.uv - vec2f(0.0, t.y))) * 0.5, 1.0);
}`;
  // поток: блочный перебор на грубом уровне и обратный Лукас-Канаде выше (тот же алгоритм, что в плавности vx)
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
  // поток в пикселях видео + доверие; компонентная медиана 3×3 против выбросов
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
  // маски: r огонь, g вспышка, b источники света, a кожа. Состояние (второй выход): r медленный фон яркости, g быстрый фон, b память вспышки
  const FS_MASK = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var base: texture_2d<f32>;
@group(0) @binding(3) var state: texture_2d<f32>;
@group(0) @binding(4) var prev: texture_2d<f32>;
@group(0) @binding(5) var<uniform> f: F;
@group(0) @binding(6) var<storage, read> st: array<f32, 32>;
struct O { @location(0) m: vec4f, @location(1) s: vec4f };
@fragment fn fs(v: VO) -> O {
  let q = vec2i(v.pos.xy);
  let c = textureLoad(src, q, 0);
  let bs = textureSampleLevel(base, samp, v.uv, 0.0);
  let e = toEnc(c.rgb);
  let mx = max(e.r, max(e.g, e.b));
  let B = 0.5 * (mx + luma(e));                         // «яркость для света»: тёплое пламя по одной luma кажется тусклым
  let bB = luma(toEnc(bs.rgb));
  let lab = oklab(c.rgb);
  let ch = length(lab.yz);
  let hue = atan2(lab.z, lab.y);
  let mean = st[1];
  // огонь: горячее и насыщенное тёплое, ярче сцены; кожа слабее по цветности и не горит
  let warm = smoothstep(0.42, 0.72, hue) * (1.0 - smoothstep(1.85, 2.05, hue));
  let need = mix(0.105, 0.145, smoothstep(0.75, 0.55, B));
  // днём ржавчина и дерево на солнце такого же цвета, поэтому там огонь обязан быть почти выбитым
  let day = smoothstep(0.30, 0.45, mean);
  let hot = smoothstep(max(0.50, mean + 0.16) + 0.20 * day, max(0.68, mean + 0.34) + 0.12 * day, B);
  var fire = warm * smoothstep(need, need + 0.045, ch) * hot;
  // белое ядро огня: выбито, а вокруг тёплое
  let bl = oklab(bs.rgb);
  let around = smoothstep(0.05, 0.10, length(bl.yz)) * smoothstep(0.35, 0.65, atan2(bl.z, bl.y)) * (1.0 - smoothstep(1.85, 2.05, atan2(bl.z, bl.y)));
  fire = max(fire, smoothstep(0.90, 0.97, mx) * around * smoothstep(0.02, 0.05, ch + 0.02) * smoothstep(0.55, 0.35, mean));
  // у настоящего огня рядом есть раскалённое, почти выбитое ядро; кожа и стена, освещённые костром, того же цвета, но без него
  let px = 1.0 / vec2f(textureDimensions(src)); var core = c.a;
  for (var i = 0; i < 12; i++) { let a = f32(i) * 2.4; core = max(core, textureSampleLevel(src, samp, v.uv + px * vec2f(cos(a), sin(a)) * (3.0 + 2.2 * f32(i)), 0.0).a); }
  fire *= mix(0.05, 1.0, smoothstep(0.93, 0.985, core));
  let skin = smoothstep(0.03, 0.05, ch) * (1.0 - smoothstep(0.138, 0.172, ch)) * smoothstep(0.25, 0.45, hue) * (1.0 - smoothstep(1.12, 1.35, hue)) * smoothstep(0.18, 0.32, lab.x) * (1.0 - smoothstep(0.82, 0.93, luma(e)));
  // источник света: сильно ярче окружения и близко к пределу сцены (цвет любой: неон, лампа, фары, окно в тёмной комнате)
  let over = B - bB;
  let lamp = smoothstep(0.18, 0.36, over) * smoothstep(max(0.72, mean + 0.30), max(0.90, mean + 0.45), max(B, mix(B, c.a, 0.5)));
  let neon = smoothstep(0.15, 0.21, ch) * smoothstep(0.52, 0.70, B) * smoothstep(0.10, 0.22, over) * (1.0 - warm * 0.5);
  let window = smoothstep(0.86, 0.96, B) * smoothstep(0.42, 0.24, mean);
  var light = max(max(lamp, neon), window) * (1.0 - skin * 0.85);
  // вспышка: блок скачком ярче своего медленного фона
  let cut = max(st[0], f.k.y);
  let s0 = select(textureLoad(state, q, 0), vec4f(B, B, 0.0, 1.0), cut > 0.5);
  let up = 1.0 - exp(-f.t.y / 1.5);
  let dn = 1.0 - exp(-f.t.y / 0.35);
  let fa = 1.0 - exp(-f.t.y / 0.10);
  let jump = smoothstep(0.10, 0.28, B - s0.g) * st[14];  // st[14]: скачок по кадру в целом вверх (движущийся предмет не вспышка)
  let mem = max(jump, s0.b * exp(-f.t.y / 0.45));
  let flash = mem * smoothstep(0.10, 0.25, B - s0.r) * smoothstep(0.45, 0.70, B);
  let slow = s0.r + (B - s0.r) * select(dn, up, B > s0.r);
  var m = vec4f(fire, flash, light, skin);
  // против мерцания масок: вверх сразу, вниз за ~120 мс
  let pv = select(textureLoad(prev, q, 0), m, cut > 0.5);
  m = max(m, mix(m, pv, exp(-f.t.y / 0.06)));
  return O(m, vec4f(slow, s0.g + (B - s0.g) * fa, mem, 1.0));
}`;
  // миниатюра 32×18 для статистики: (rgb, яркость), (маски), (поток)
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
  const FS_THUMB2 = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var mk: texture_2d<f32>;
@group(0) @binding(2) var fl: texture_2d<f32>;
struct O { @location(0) m: vec4f, @location(1) f: vec4f };
@fragment fn fs(v: VO) -> O {
  let d = vec2f(1.0 / 32.0, 1.0 / 18.0);
  var s = vec4f(0.0); var g = vec4f(0.0);
  for (var j = 0; j < 4; j++) { for (var i = 0; i < 5; i++) {
    let o = v.uv + d * (vec2f((f32(i) + 0.5) / 5.0, (f32(j) + 0.5) / 4.0) - vec2f(0.5));
    s += textureSampleLevel(mk, samp, o, 0.0); let q = textureSampleLevel(fl, samp, o, 0.0); g += vec4f(q.xy * q.z, q.z, 0.0);
  } }
  return O(s / 20.0, vec4f(g.xy / max(g.z, 0.01), g.z / 20.0, 0.0));
}`;
  // склейка и скачок яркости: до масок (маскам нужна склейка в том же кадре). st: 0 cut, 1 средняя, 14 скачок вверх
  const CS_ST1 = /* wgsl */ `
@group(0) @binding(0) var a: texture_2d<f32>;
@group(0) @binding(1) var b: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> st: array<f32, 32>;
@group(0) @binding(3) var<uniform> f: F;
@group(0) @binding(4) var old: texture_2d<f32>;             // миниатюра 9 кадров назад
@compute @workgroup_size(1) fn cs() {
  var n = 0.0; var sa = 0.0; var sb = 0.0; var saa = 0.0; var sbb = 0.0; var sab = 0.0; var ad = 0.0; var ch = 0.0; var up = 0.0; var lg = 0.0; var mx = 0.0; var dn = 0.0;
  for (var j = 0; j < 18; j++) { for (var i = 0; i < 32; i++) {
    let p = textureLoad(a, vec2i(i, j), 0); let q = textureLoad(b, vec2i(i, j), 0);
    n += 1.0; sa += p.a; sb += q.a; saa += p.a * p.a; sbb += q.a * q.a; sab += p.a * q.a;
    ad += abs(p.a - q.a);
    ch += length(p.rgb / (luma(p.rgb) + 0.02) - q.rgb / (luma(q.rgb) + 0.02));
    up += smoothstep(0.04, 0.12, p.a - q.a); dn += smoothstep(0.04, 0.12, q.a - p.a);
    lg += log(luma(p.rgb) + 1e-4); mx = max(mx, p.a);
  } }
  let ma = sa / n; let mb = sb / n;
  let cov = sab / n - ma * mb; let va = saa / n - ma * ma; let vb = sbb / n - mb * mb;
  let corr = (cov + 2e-4) / sqrt((va + 2e-4) * (vb + 2e-4));
  let d = ad / n; let up1 = up / n; let dn1 = dn / n;
  // склейка: рисунок не похож на прошлый и изменилось много в обе стороны; вспышка светлеет в одну сторону и рисунок сохраняет
  let twoSided = smoothstep(0.03, 0.12, min(up1, dn1));
  let score = smoothstep(0.75, 0.35, corr) * smoothstep(0.02, 0.06, d) * mix(0.55, 1.0, twoSided) + 0.5 * smoothstep(0.35, 0.8, ch / n) * smoothstep(0.85, 0.5, corr);
  st[0] = select(0.0, 1.0, score > 0.5 || f.k.y > 0.5);
  st[1] = ma; st[2] = exp(lg / n); st[3] = mx; st[4] = corr; st[5] = score;
  st[14] = smoothstep(0.02, 0.10, up1 - 1.5 * dn1);
  st[22] = select(min(st[22] + f.t.y, 100.0), 0.0, st[0] > 0.5);     // возраст сцены, с
  st[15] = max(ma - mb, 0.0);
  // наплыв: соседние кадры похожи, а с кадром 9 назад общего уже нет
  var oa = 0.0; var oo = 0.0; var ao = 0.0; var od = 0.0;
  for (var j = 0; j < 18; j++) { for (var i = 0; i < 32; i++) { let p = textureLoad(a, vec2i(i, j), 0).a; let q = textureLoad(old, vec2i(i, j), 0).a; oa += q; oo += q * q; ao += p * q; od += abs(p - q); } }
  let mo = oa / n;
  st[23] = (ao / n - ma * mo + 2e-4) / sqrt((va + 2e-4) * (oo / n - mo * mo + 2e-4)); st[24] = od / n;
}`;
  const CS_ST2 = /* wgsl */ `
@group(0) @binding(0) var m: texture_2d<f32>;
@group(0) @binding(1) var fl: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> st: array<f32, 32>;
@compute @workgroup_size(1) fn cs() {
  var n = 0.0; var s = vec4f(0.0); var fx = vec2f(0.0); var lx = vec2f(0.0); var wx = vec2f(0.0);
  var cw = 0.0; var c = vec2f(0.0); var z = 0.0; var zz = 0.0;
  for (var j = 0; j < 18; j++) { for (var i = 0; i < 32; i++) {
    let v = textureLoad(m, vec2i(i, j), 0); let g = textureLoad(fl, vec2i(i, j), 0);
    let uv = (vec2f(f32(i), f32(j)) + 0.5) / vec2f(32.0, 18.0);
    n += 1.0; s += v; fx += uv * v.g; lx += uv * v.b; wx += uv * v.r;
    let e = max(abs(uv.x - 0.5), abs(uv.y - 0.5)) * 2.0;
    let w = g.z * smoothstep(0.35, 0.8, e);              // камера: по краям кадра, там фон
    cw += w; c += g.xy * w;
  } }
  let cm = c / max(cw, 0.01);
  for (var j = 0; j < 18; j++) { for (var i = 0; i < 32; i++) {
    let g = textureLoad(fl, vec2i(i, j), 0);
    let r = (vec2f(f32(i), f32(j)) + 0.5) / vec2f(32.0, 18.0) - vec2f(0.5);
    let w = g.z * smoothstep(0.35, 0.8, max(abs(r.x), abs(r.y)) * 2.0);
    z += dot(g.xy - cm, r) * w; zz += dot(r, r) * w;
  } }
  st[6] = s.r / n; st[7] = s.g / n; st[8] = s.b / n; st[9] = s.a / n;
  st[10] = cm.x; st[11] = cm.y; st[12] = z / max(zz, 0.01); st[13] = cw / n;
  let fc = fx / max(s.g, 1e-4); let lc = lx / max(s.b, 1e-4); let wc = wx / max(s.r, 1e-4);
  st[16] = fc.x; st[17] = fc.y; st[18] = lc.x; st[19] = lc.y; st[20] = wc.x; st[21] = wc.y;
}`;
  // вшитые полосы: максимум яркости строки
  const CS_ROWS = /* wgsl */ `
@group(0) @binding(0) var y: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> r: array<f32>;
@compute @workgroup_size(16) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let d = textureDimensions(y);
  if (g.x >= d.y) { return; }
  var m = 0.0;
  for (var i = 0u; i < d.x; i += 2u) { m = max(m, textureLoad(y, vec2u(i, g.x), 0).r); }
  r[g.x] = m;
}`;

  // ---------------------------------------------------------------- шейдеры без остановки видео
  // Новый шейдер Metal собирает 50-300 мс, а обычный createRenderPipeline держит на это время всю вкладку: после установки и каждого обновления
  // первый фильм замирал до 2 с. Поэтому init каждой фишки сперва идёт вхолостую на подставном устройстве: оно только записывает, какие конвейеры нужны.
  // Они собираются в стороне (createXPipelineAsync), и настоящий init получает готовые со склада. Самим фишкам ничего менять не надо
  function pipeStore(device) {
    const mods = new Map(), ids = new Map(), pipes = new Map(), codeOf = new WeakMap();
    const nm = device.createShaderModule.bind(device), nr = device.createRenderPipeline.bind(device), nc = device.createComputePipeline.bind(device);
    const module = (o) => { let m = mods.get(o.code); if (!m) { m = nm(o); mods.set(o.code, m); codeOf.set(m, o.code); } return m; };
    const cid = (c) => { if (!ids.has(c)) ids.set(c, ids.size); return ids.get(c); };
    const key = (kind, d) => kind + JSON.stringify(d, (k, v) => (k === 'label' ? undefined : k === 'module' ? cid(codeOf.get(v)) : v));
    device.createShaderModule = module;
    device.createRenderPipeline = (d) => pipes.get(key('r', d)) || nr(d);
    device.createComputePipeline = (d) => pipes.get(key('c', d)) || nc(d);
    const real = (x) => x && { ...x, module: module({ code: codeOf.get(x.module), label: x.module.label }) };
    const one = async ([kind, d]) => {
      const k = key(kind, d); if (pipes.has(k)) return;
      try { pipes.set(k, await (kind === 'r' ? device.createRenderPipelineAsync({ ...d, vertex: real(d.vertex), fragment: real(d.fragment) }) : device.createComputePipelineAsync({ ...d, compute: real(d.compute) }))); } catch (e) { /* ошибку покажет настоящий init */ }
    };
    // не больше двух сборок разом: остальное ждёт, чтобы не отнимать процессор у видео
    const line = []; let busy = 0;
    const pump = () => { while (busy < 2 && line.length) { busy++; const [job, ok] = line.shift(); one(job).then(() => { busy--; ok(); pump(); }); } };
    const build = (list) => Promise.all(list.map((j) => new Promise((ok) => { line.push([j, ok]); pump(); })));
    const dry = (fn) => {
      const list = [], no = () => {}, lay = { getBindGroupLayout: () => ({}) }, res = () => ({ destroy: no, createView: () => ({}), size: 0 });
      const d = { features: device.features, limits: device.limits, queue: { writeBuffer: no, writeTexture: no, submit: no }, createSampler: (o) => device.createSampler(o), createBuffer: res, createTexture: res, createBindGroup: () => ({}),
        createShaderModule: (o) => { const m = { label: o.label }; codeOf.set(m, o.code); return m; }, createRenderPipeline: (x) => { list.push(['r', x]); return lay; }, createComputePipeline: (x) => { list.push(['c', x]); return lay; } };
      const g = makeGpu(d); g.zero = g.one = g.half = res();
      try { fn(g); } catch (e) { console.warn('[Удар] холостой прогон:', e.message); }
      return list;
    };
    return { build, dry };
  }
  // ---------------------------------------------------------------- GPU-помощник
  function makeGpu(device) {
    const g = { device, modules: new Map(), pipes: new Map() };
    const mod = (code, label) => { let m = g.modules.get(code); if (!m) { m = device.createShaderModule({ code, label }); g.modules.set(code, m); } return m; };
    g.sampLin = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    g.sampRep = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' });
    // полноэкранный проход. fs: только фрагментный шейдер (fn fs(v: VO)), общие функции и вершинный подставляются; targets: формат или [{ format, blend }]
    g.pass = (label, fs, targets, o = {}) => {
      const t = (Array.isArray(targets) ? targets : [targets]).map((x) => (typeof x === 'string' ? { format: x } : x));
      const m = mod((o.pre || '') + W_COMMON + (o.vs || W_VS) + fs, label);
      return { kind: 'r', label, pipe: device.createRenderPipeline({ label, layout: 'auto', vertex: { module: m, entryPoint: 'vs', constants: o.constants }, fragment: { module: m, entryPoint: 'fs', targets: t, constants: o.constants }, primitive: { topology: o.topology || 'triangle-list' } }) };
    };
    // то же, но шейдер собирается в стороне и кадр не ждёт
    g.passAsync = async (label, fs, format, pre = '') => {
      const m = mod(pre + W_COMMON + W_VS + fs, label);
      return { kind: 'r', label, pipe: await device.createRenderPipelineAsync({ label, layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format }] }, primitive: { topology: 'triangle-list' } }) };
    };
    g.compute = (label, cs, o = {}) => ({ kind: 'c', label, pipe: device.createComputePipeline({ label, layout: 'auto', compute: { module: mod(W_COMMON + cs, label), entryPoint: o.entry || 'cs', constants: o.constants } }) });
    const res = (r) => (r instanceof GPUBuffer ? { buffer: r } : r instanceof GPUTexture ? r.createView() : r);
    g.bind = (p, list, group = 0) => device.createBindGroup({ label: p.label, layout: p.pipe.getBindGroupLayout(group), entries: (Array.isArray(list) ? list.map((r, i) => [i, r]) : Object.entries(list).map(([k, r]) => [+k, r])).filter(([, r]) => r).map(([binding, r]) => ({ binding, resource: res(r) })) });
    // выполнить полноэкранный проход: out = текстура или массив; o.load = не очищать, o.clear = цвет, o.verts/o.inst
    g.run = (enc, p, out, list, o = {}) => {
      const outs = Array.isArray(out) ? out : [out];
      const rp = enc.beginRenderPass({ label: p.label, timestampWrites: o.ts || prof.next(p.label), colorAttachments: outs.map((t) => ({ view: t instanceof GPUTexture ? t.createView() : t, loadOp: o.load ? 'load' : 'clear', clearValue: o.clear || [0, 0, 0, 0], storeOp: 'store' })) });
      rp.setPipeline(p.pipe); if (list && (list.length || Object.keys(list).length)) rp.setBindGroup(0, g.bind(p, list));
      rp.draw(o.verts || 3, o.inst || 1); rp.end();
    };
    g.dispatch = (enc, p, list, x, y = 1, z = 1) => {
      const cp = enc.beginComputePass({ label: p.label, timestampWrites: prof.next(p.label) });
      cp.setPipeline(p.pipe); cp.setBindGroup(0, g.bind(p, list)); cp.dispatchWorkgroups(x, y, z); cp.end();
    };
    const U = GPUTextureUsage;
    g.tex = (w, h, format = 'rgba16float', label = '', extra = 0) => device.createTexture({ label, size: [Math.max(1, Math.round(w)), Math.max(1, Math.round(h))], format, usage: U.TEXTURE_BINDING | U.RENDER_ATTACHMENT | U.COPY_SRC | U.COPY_DST | extra });
    g.stex = (w, h, format = 'rgba16float', label = '') => g.tex(w, h, format, label, U.STORAGE_BINDING);
    g.buf = (size, usage = GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, label = '') => device.createBuffer({ size: Math.max(16, Math.ceil(size / 4) * 4), usage, label });
    g.write = (b, arr) => device.queue.writeBuffer(b, 0, arr instanceof ArrayBuffer || ArrayBuffer.isView(arr) ? arr : new Float32Array(arr));
    g.uni = (arr) => { const b = g.buf(arr.length * 4); g.write(b, arr); return b; };
    return g;
  }

  // ---------------------------------------------------------------- замер (только стенд и отладка): timestamp на каждый проход
  // Счётчики есть, только пока prof.on: на Mac их число на все вкладки ограничено, и лишний набор отнял бы их у других (createQuerySet падает)
  const prof = {
    on: false, set: null, n: 0, names: [], owner: 'ядро', sums: {}, frames: 0, busy: false, dev: null, wait: false, err: '',
    init(device) { this.dev = device; this.set = null; this.err = ''; this.wait = this.busy = false; this.n = 0; },
    make() {
      const d = this.dev; if (!d || this.wait || this.err) return;
      if (!d.features.has('timestamp-query')) { this.err = 'нет timestamp-query'; return; }
      this.wait = true; d.pushErrorScope('validation'); d.pushErrorScope('out-of-memory'); let q = null;
      try { q = d.createQuerySet({ type: 'timestamp', count: 256 }); } catch (e) { this.err = e.message; }
      Promise.all([d.popErrorScope(), d.popErrorScope()]).then((r) => {
        const e = r.find(Boolean); this.wait = false; if (d !== this.dev) return; if (e) this.err = e.message; if (this.err || !q) { if (q) q.destroy(); warn('замер GPU недоступен:', this.err); return; }
        this.rb = d.createBuffer({ size: 2048, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }); this.mb = d.createBuffer({ size: 2048, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }); this.n = 0; this.set = q;
      }, () => { this.wait = false; });
    },
    free() { if (!this.set || this.busy) return; for (const x of [this.set, this.rb, this.mb]) x.destroy(); this.set = this.rb = this.mb = null; this.n = 0; },
    tick() { if (this.on && !this.set) this.make(); else if (!this.on && this.set) this.free(); },   // раз на кадр, до проходов
    next(label) { if (!this.on || !this.set || this.busy || this.n >= 127) return undefined; const i = this.n++; this.names[i] = this.owner + '/' + label; return { querySet: this.set, beginningOfPassWriteIndex: i * 2, endOfPassWriteIndex: i * 2 + 1 }; },
    resolve(enc) { if (!this.n || this.busy) return false; enc.resolveQuerySet(this.set, 0, this.n * 2, this.rb, 0); enc.copyBufferToBuffer(this.rb, 0, this.mb, 0, this.n * 16); this.busy = true; return true; },
    async read() {
      const n = this.n, names = this.names.slice(0, n);
      try { await this.mb.mapAsync(GPUMapMode.READ, 0, n * 16); const t = new BigUint64Array(this.mb.getMappedRange(0, n * 16)); for (let i = 0; i < n; i++) { const d = Number(t[i * 2 + 1] - t[i * 2]) / 1e6; if (d >= 0 && d < 200) this.sums[names[i]] = (this.sums[names[i]] || 0) + d; } this.frames++; this.mb.unmap(); } catch (e) { /* ignore */ }
      this.n = 0; this.busy = false;
    },
    report() { const by = {}, r = {}; for (const k in this.sums) { const v = this.sums[k] / this.frames; r[k] = +v.toFixed(3); const o = k.split('/')[0]; by[o] = +((by[o] || 0) + v).toFixed(3); } return { frames: this.frames, by, passes: r }; },
    reset() { this.sums = {}; this.frames = 0; },
  };

  // ---------------------------------------------------------------- слои модулей
  const ADD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
  const OVER = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
  const MUL = { color: { srcFactor: 'zero', dstFactor: 'src' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
  const LAYERS = {
    glow: { format: 'rgba16float', div: 4, blend: ADD, clear: [0, 0, 0, 0] },      // отсвет на полосах: без истории, поэтому виден и на кадре склейки
    light: { format: 'rgba16float', blend: OVER, div: 2, clear: [0, 0, 0, 0] },
    sharp: { format: 'rgba16float', blend: OVER, div: 1, clear: [0, 0, 0, 0] },
    mul: { format: 'rgba16float', blend: MUL, div: 2, clear: [1, 1, 1, 1] },
    warp: { format: 'rgba16float', blend: ADD, div: 2, clear: [0, 0, 0, 0] },
  };

  // ---------------------------------------------------------------- итог
  function finalCode(gr, useWarp) {
    let b = 14, decl = '', calls = '', edge = '';
    for (const m of gr) {
      decl += `@group(0) @binding(${b++}) var<uniform> U_${m.id.replace(/\W/g, '_')}: array<vec4f, ${m.grade.vec4 || 4}>;\n`;
      for (const n of Object.keys(m.grade.textures || {})) decl += `@group(0) @binding(${b++}) var ${n}: texture_2d<f32>;\n`;
      decl += m.grade.wgsl + '\n';
      calls += `    c = ${m.grade.fn || 'grade_' + m.id.replace(/\W/g, '_')}(c, p);\n`;
      if (m.grade.edge) edge += `      c = ${m.grade.fn || 'grade_' + m.id.replace(/\W/g, '_')}(c, p);\n`;     // то же самое получает полоса у самой границы
    }
    return /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> f: F;
@group(0) @binding(2) var tFull: texture_2d<f32>;
@group(0) @binding(3) var tSrc: texture_2d<f32>;
@group(0) @binding(4) var tBase: texture_2d<f32>;
@group(0) @binding(5) var tMask: texture_2d<f32>;
@group(0) @binding(6) var tFlow: texture_2d<f32>;
@group(0) @binding(7) var tDepth: texture_2d<f32>;
@group(0) @binding(8) var tLight: texture_2d<f32>;
@group(0) @binding(9) var tSharp: texture_2d<f32>;
@group(0) @binding(10) var tMul: texture_2d<f32>;
@group(0) @binding(11) var tWarp: texture_2d<f32>;
@group(0) @binding(12) var<storage, read> st: array<f32, 32>;
@group(0) @binding(40) var tGlow: texture_2d<f32>;
@group(0) @binding(13) var<uniform> md: vec4f;   // x: 1 = рисуем картинку целиком (под нами голое видео), 0 = разницу; y: шторка (0 = нет), z: плавное появление
struct Px { uv: vec2f, cuv: vec2f, o: vec3f, cut: f32 };   // uv видео (после warp), uv холста, исходный цвет (линейный), склейка в этом кадре
fn tap(uv: vec2f) -> vec3f { return textureSampleLevel(tFull, samp, uv, 0.0).rgb; }
fn aSrc(uv: vec2f) -> vec4f { return textureSampleLevel(tSrc, samp, uv, 0.0); }
fn aBase(uv: vec2f) -> vec4f { return textureSampleLevel(tBase, samp, uv, 0.0); }
fn aMask(uv: vec2f) -> vec4f { return textureSampleLevel(tMask, samp, uv, 0.0); }
fn aFlow(uv: vec2f) -> vec4f { return textureSampleLevel(tFlow, samp, uv, 0.0); }
fn aDepth(uv: vec2f) -> vec4f { return textureSampleLevel(tDepth, samp, uv, 0.0); }
${decl}
// прибавленный свет упирается в потолок плавно и начиная с исходного цвета: нетронутый пиксель не меняется совсем
fn shoulder(o: vec3f, c: vec3f, P: f32) -> vec3f {
  let r = max(vec3f(P) - o, vec3f(1e-3));
  return select(c, vec3f(P) - r * exp(-(c - o) / r), c > o);
}
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let q = (v.uv - f.view.xy) / f.view.zw;
  let inside = all(q >= vec2f(0.0)) && all(q <= vec2f(1.0));
  let keep = 1.0 - max(st[0], f.k.y);                 // кадр склейки: слои от прошлого плана не показываем
  let li = textureSampleLevel(tLight, samp, v.uv, 0.0) * keep;
  let onFilm = all(q >= f.cont.xy) && all(q <= f.cont.xy + f.cont.zw);
  let gl = select(textureSampleLevel(tGlow, samp, v.uv, 0.0).rgb, vec3f(0.0), onFilm);   // отсвет только за краем фильма
  let sh = textureSampleLevel(tSharp, samp, v.uv, 0.0) * keep;
  let P = f.k.x;
  if (md.y > 0.0 && v.uv.x < md.y) { return vec4f(0.0); }
  if (!inside) {
    var l = li.rgb * (1.0 - sh.a) + sh.rgb;
    l += gl * (1.0 - clamp(luma(l) / (luma(gl) + 1e-4), 0.0, 1.0));      // огонь и отсвет не складываются: видно то, что ярче
    let a = 1.0 - (1.0 - li.a) * (1.0 - sh.a);
    let o = shoulder(vec3f(0.0), l, P); var c = o;
    ${edge ? `// полоса у края повторяет плёнку, а плёнку рядом досветили фишки: пропускаем полосу через них же, дальше от края это сходит на нет
    let e = clamp(q, f.cont.xy + 1.5 * f.vid.zw, f.cont.xy + f.cont.zw - 1.5 * f.vid.zw);
    let far = length((q - e) * f.vid.xy) / f.vid.y;
    if (far < 0.10 && luma(o) > 0.0005) {
      // вдоль края берём среднее: маска прямо под точкой рисовала на полосе вертикальные полоски
      let al = select(vec2f(0.0, 1.0), vec2f(f.vid.y / f.vid.x, 0.0), abs(q.y - e.y) * f.vid.y >= abs(q.x - e.x) * f.vid.x);
      var sum = vec3f(0.0); var ws = 0.0;
      for (var i = -4; i <= 4; i++) {
        let p = Px(clamp(e + al * f32(i) * (0.006 + 0.10 * far), f.cont.xy, f.cont.xy + f.cont.zw), v.uv, o, 1.0 - keep); let w = exp(-0.12 * f32(i * i));
        c = o;
${edge}        sum += c * w; ws += w;
      }
      c = mix(o, sum / ws, (1.0 - smoothstep(0.0, 0.10, far)) * smoothstep(0.0005, 0.02, luma(o)));
    }` : ''}
    let T = toEnc(shoulder(o, c, P));
    // холст мельче экрана и растягивается: крайний ряд полосы наполовину ложится на крайний ряд фильма. Без прозрачности их яркости складывались
    // в светлую нить по стыку, поэтому у самой границы полоса замещает картинку настолько, насколько сама ярка
    let near = max(abs(v.uv - clamp(v.uv, f.view.xy, f.view.xy + f.view.zw)) * vec2f(textureDimensions(tSharp)), vec2f(0.0));
    let D = toEnc(tap(clamp(q, 0.5 * f.vid.zw, 1.0 - 0.5 * f.vid.zw)));
    let ae = clamp(max(T.r, max(T.g, T.b)) / max(max(D.r, max(D.g, D.b)), 0.04), 0.0, 1.0) * step(max(near.x, near.y), 1.01);
    return vec4f(T, max(a, ae)) * md.z;
  }
  let d0 = textureSampleLevel(tFull, samp, q, 0.0).rgb;
  var uv = q;
  ${useWarp ? 'let w = textureSampleLevel(tWarp, samp, v.uv, 0.0).xy * keep; if (dot(w, w) > 1e-4) { uv = clamp(q + w * f.vid.zw, f.cont.xy + 0.5 * f.vid.zw, f.cont.xy + f.cont.zw - 0.5 * f.vid.zw); }' : ''}
  let o = textureSampleLevel(tFull, samp, uv, 0.0).rgb;
  var c = o;
  let p = Px(uv, v.uv, o, 1.0 - keep);
  if (all(q >= f.cont.xy) && all(q <= f.cont.xy + f.cont.zw)) {
${calls}
    c = c * mix(vec3f(1.0), textureSampleLevel(tMul, samp, v.uv, 0.0).rgb, keep);
  }
  c = c * (1.0 - li.a) + li.rgb + gl;
  c = c * (1.0 - sh.a) + sh.rgb;
  let D = toEnc(d0);
  let T0 = mix(D, toEnc(shoulder(o, c, P)), md.z);
  // дизеринг только там, где что-то изменили: мягкий свет в тенях не идёт ступеньками
  let ch = smoothstep(0.0, 0.004, max(abs(T0.r - D.r), max(abs(T0.g - D.g), abs(T0.b - D.b))));
  let T = max(T0 + (hash21(v.pos.xy + fract(f.t.x) * 61.0) + hash21(v.pos.xy * 1.7 + 11.0 + fract(f.t.x) * 37.0) - 1.0) / 255.0 * ch, vec3f(0.0));
  if (md.x > 0.5) { return vec4f(T, 1.0); }
  // разница: точно даёт T, если под нами D; если под нами картинка после vx, её обработка сохраняется
  // прозрачность по гладкому T0 и с полом у знаменателя: иначе у чистых цветов, где один канал около нуля, она скачет 0-1 крупой
  let r = max(D - T0, vec3f(0.0)) / max(D, vec3f(0.04));
  let a = clamp(max(r.r, max(r.g, r.b)), 0.0, 1.0);
  let diff = vec4f(max(T - (1.0 - a) * D, vec3f(0.0)), a);
  // крайний ряд кадра у горящей полосы рисуем непрозрачным: холст растягивается до экрана, и между разницей (почти ноль) и полосой
  // выходил ряд вдвое темнее соседних. Полоса рядом пуста: вес ноль, под нами точные пиксели фильма
  let tx = f.cv.zw; let v1 = f.view.xy + f.view.zw;
  let step1 = select(vec2f(0.0), vec2f(-1.0), v.uv - f.view.xy < tx) + select(vec2f(0.0), vec2f(1.0), v1 - v.uv < tx);
  let nb = v.uv + step1 * tx;
  if (all(step1 == vec2f(0.0)) || any(nb < vec2f(0.0)) || any(nb > vec2f(1.0)) || (all(nb >= f.view.xy) && all(nb <= v1))) { return diff; }
  let bl = toEnc(textureSampleLevel(tLight, samp, nb, 0.0).rgb * keep + textureSampleLevel(tSharp, samp, nb, 0.0).rgb * keep + textureSampleLevel(tGlow, samp, nb, 0.0).rgb);
  let bw = clamp(max(bl.r, max(bl.g, bl.b)) / max(max(D.r, max(D.g, D.b)), 0.04), 0.0, 1.0) * md.z;
  return mix(diff, vec4f(T, 1.0), bw);
}`;
  }

  // ---------------------------------------------------------------- состояние
  let gpu = null, gpuErr = '', gpuWait = null, st = null, ui = null;
  const A = { flow: null, luma: null, base: null, mask: null, depth: null, depthK: 0, depthOk: 1, stats: {}, events: [], bass: { ok: false, hit: 0, env: 0 }, statBuf: null };
  const shared = {};                                   // модули могут класть сюда свои текстуры друг для друга

  async function getGpu() {
    if (gpu) return gpu;
    if (gpuWait) return gpuWait;
    gpuWait = (async () => {
      if (!navigator.gpu) throw new Error('в браузере нет WebGPU');
      const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!ad) throw new Error('WebGPU есть, но видеокарта недоступна');
      const feats = ['shader-f16', 'timestamp-query', 'float32-filterable', 'subgroups'].filter((f) => ad.features.has(f));
      const L = ad.limits;
      const device = await ad.requestDevice({ requiredFeatures: feats, requiredLimits: {
        maxStorageBufferBindingSize: Math.min(L.maxStorageBufferBindingSize, 1 << 28), maxBufferSize: Math.min(L.maxBufferSize, 1 << 28),
        maxSampledTexturesPerShaderStage: Math.min(L.maxSampledTexturesPerShaderStage, 32), maxComputeWorkgroupStorageSize: L.maxComputeWorkgroupStorageSize,
        maxComputeInvocationsPerWorkgroup: L.maxComputeInvocationsPerWorkgroup, maxComputeWorkgroupSizeX: L.maxComputeWorkgroupSizeX, maxComputeWorkgroupSizeY: L.maxComputeWorkgroupSizeY,
        maxStorageBuffersPerShaderStage: L.maxStorageBuffersPerShaderStage, maxColorAttachmentBytesPerSample: Math.min(L.maxColorAttachmentBytesPerSample, 64) } });
      const g = makeGpu(device);
      let nErr = 0; const seen = new Set();
      device.addEventListener('uncapturederror', (e) => { const k = e.error.message.slice(0, 80); if (!seen.has(k) && nErr++ < 12) { seen.add(k); console.error('[Удар] WebGPU:', e.error.message); } lastErr = e.error.message.slice(0, 200); });
      device.lost.then((i) => { if (gpu !== g) return; warn('видеокарта сброшена:', i.message); gpu = null; gpuWait = null; for (const m of mods) { m._ready = false; } if (st) { const v = st.video, h = st.h; stop(); if (i.reason !== 'destroyed') setTimeout(() => { if (S.on) begin({ ...h, video: v }); }, 1000); } });
      prof.init(device);
      if (!(TEST && TEST.manual)) {
        const ps = g.store = pipeStore(device), nap = () => new Promise((ok) => setTimeout(ok, 0));
        const core = ps.dry(buildCore);
        // холостой прогон всех фишек до первого настоящего init: модули одного файла держат общее состояние
        for (const m of mods) { m._cw = 0; m._pl = m.init ? ps.dry((dg) => m.init({ device: dg.device, gpu: dg, format: 'rgba16float', hdr: false, A, shared: {}, settings: m.settings, k: 1 })) : []; await nap(); }
        await ps.build(core);
      }
      buildCore(g);
      gpu = g;
      return g;
    })();
    try { return await gpuWait; } catch (e) { gpuWait = null; gpuErr = e.message || String(e); throw e; }
  }
  let lastErr = '';

  function buildCore(g) {
    const H = 'rgba16float';
    g.p = {
      cap: g.pass('захват', FS_CAP, H), quart: g.pass('1/4', FS_QUART, [H, 'r16float']), blur: g.pass('размытие', FS_BLUR, H), pyr: g.pass('пирамида', FS_PYR, H),
      flow: g.compute('поток', CS_FLOW), flowFin: g.pass('поток-медиана', FS_FLOWFIN, H), mask: g.pass('маски', FS_MASK, [H, H]),
      th1: g.pass('миниатюра', FS_THUMB, H), th2: g.pass('миниатюра2', FS_THUMB2, [H, H]), st1: g.compute('стат1', CS_ST1), st2: g.compute('стат2', CS_ST2), rows: g.compute('строки', CS_ROWS),
    };
    const t1 = (c, label) => { const t = g.tex(1, 1, 'rgba16float', label); g.device.queue.writeTexture({ texture: t }, new Uint16Array(c), { bytesPerRow: 8 }, [1, 1]); return t; };
    g.zero = t1([0, 0, 0, 0], 'нули'); g.one = t1([0x3c00, 0x3c00, 0x3c00, 0x3c00], 'единицы'); g.half = t1([0x3800, 0, 0, 0], 'глубина нет');
    g.fin = new Map();
  }

  // ---------------------------------------------------------------- размер источника
  const RING = 3;
  function sizeSrc(s, vw, vh) {
    if (s.vw === vw && s.vh === vh) return;
    freeSrc(s);
    const g = gpu, k = Math.min(1, 1920 / vw);
    s.vw = vw; s.vh = vh; s.fw = Math.round(vw * k); s.fh = Math.round(vh * k);
    const qw = s.qw = Math.ceil(s.fw / 4), qh = s.qh = Math.ceil(s.fh / 4);
    const r = s.r = {};
    r.full = Array.from({ length: RING }, (_, i) => g.tex(s.fw, s.fh, 'rgba16float', 'кадр' + i)); r.fi = 0; r.have = 0;
    r.src = g.tex(qw, qh); r.srcPrev = g.tex(qw, qh); r.y = g.tex(qw, qh, 'r16float');
    r.b1 = g.tex(qw / 4, qh / 4); r.b2 = g.tex(qw / 4, qh / 4); r.b3 = g.tex(qw / 4, qh / 4);
    r.pyr = []; r.flows = [];
    for (let l = 0; l < 4; l++) {
      const w = Math.max(8, Math.ceil(qw / (1 << l))), h = Math.max(8, Math.ceil(qh / (1 << l)));
      r.pyr.push([g.tex(w, h), g.tex(w, h)]);
      r.flows.push({ t: g.stex(Math.ceil(w / 2), Math.ceil(h / 2)), w, h, cw: Math.ceil(w / 2), ch: Math.ceil(h / 2) });
    }
    r.pi = 0;
    for (let l = 0; l < 4; l++) {
      const f = r.flows[l], c = r.flows[l + 1];
      f.u = g.uni([f.w, f.h, 0, 0, 2, l === 3 ? 3 : 2, 4, c ? 1 : 0, c ? c.cw : 1, c ? c.ch : 1, 2, 0]);
    }
    r.flow = g.tex(r.flows[0].cw, r.flows[0].ch); r.flowU = g.uni([s.vw / r.flows[0].w, s.vh / r.flows[0].h, 0, 0]);
    r.mask = [g.tex(qw, qh), g.tex(qw, qh)]; r.state = [g.tex(qw, qh), g.tex(qw, qh)]; r.mi = 0;
    r.th = Array.from({ length: 10 }, () => g.tex(32, 18)); r.thN = 0; r.th2 = g.tex(32, 18); r.th3 = g.tex(32, 18);
    r.blurU = [g.uni([1, 0, 2.2, 3]), g.uni([0, 1, 2.2, 3]), g.uni([1, 0, 5, 6]), g.uni([0, 1, 5, 6])];
    r.rows = g.buf(qh * 4 + 64, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC); r.rowsRb = g.buf(qh * 4 + 64, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ);
    s.cont = [0, 0, 1, 1]; s.barHist = [];
    s.reset = true;
    for (const m of mods) if (m._ready && m.resize) guard(m, () => m.resize(s.fw, s.fh));
  }
  function freeSrc(s) {
    const kill = (x) => { if (!x) return; if (Array.isArray(x)) x.forEach(kill); else if (x.destroy) x.destroy(); else if (x.t) { kill(x.t); kill(x.u); } };
    if (s.r) Object.values(s.r).forEach((x) => { if (typeof x === 'object') kill(x); });
    s.r = null; s.vw = 0;
  }
  function freeOut(s) { for (const k in s.layers || {}) s.layers[k].destroy(); s.layers = {}; }

  // ---------------------------------------------------------------- холст и геометрия
  const QUAL = [0.5, 0.75, 1];
  function geometry(s) {
    const c = s.canvas, v = s.video, cr = c.getBoundingClientRect();
    if (cr.width < 8 || cr.height < 8) return false;
    const vr = v.getBoundingClientRect(), ar = s.vw / s.vh;
    // object-fit: contain внутри рамки <video> (зум скрипта кадра идёт transform'ом, он уже в rect)
    let w = vr.width, h = vr.height;
    if (w / h > ar) w = h * ar; else h = w / ar;
    let x = (vr.width - w) / 2, y = (vr.height - h) / 2;
    // браузер ставит картинку внутри <video> по целым точкам экрана (округляет место и размер, подобрано по снимкам страницы);
    // без этого наш кадр сдвинут на долю пикселя: мягче и с «тиснением» на контурах
    const px = window.devicePixelRatio || 1, zx = vr.width / (v.offsetWidth || vr.width) / px, zy = vr.height / (v.offsetHeight || vr.height) / px;
    const sn = (a, z) => Math.round(a / z) * z;
    x = vr.left + sn(x, zx); y = vr.top + sn(y, zy); w = sn(w, zx); h = sn(h, zy);
    s.view = [(x - cr.left) / cr.width, (y - cr.top) / cr.height, w / cr.width, h / cr.height];
    const dpr = window.devicePixelRatio || 1, sx = cr.width * dpr;
    // картинке достаточно разрешения видео; холст на весь плеер, поэтому считаем от доли видео в нём. Потолок 2560 px
    const need = Math.min(sx, Math.max(640, s.fw / s.view[2]), 2560) * (s.under ? QUAL[s.q] : 1);   // показываем весь кадр сами: разрешение не режем, мыла не будет
    const cw = Math.max(64, Math.round(need)), ch = Math.max(36, Math.round(need * cr.height / cr.width));
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; freeOut(s); }
    return true;
  }
  const hdrMq = window.matchMedia ? matchMedia('(dynamic-range: high)') : null;
  function configure(s) {
    const hdr = !!(TEST ? TEST.hdr : (hdrMq && hdrMq.matches));
    if (s.cfg && s.hdr === hdr) return;
    s.hdr = hdr; s.format = hdr ? 'rgba16float' : navigator.gpu.getPreferredCanvasFormat();
    s.ctx.configure({ device: gpu.device, format: s.format, alphaMode: 'premultiplied', ...(hdr ? { toneMapping: { mode: 'extended' } } : {}) });
    s.cfg = true;
  }
  function vxUnder(s) {
    const c = s.video.parentElement && s.video.parentElement.querySelector('.vx-canvas');
    if (!c || !c.isConnected || c.style.visibility === 'hidden' || c.style.display === 'none') return false;
    if (s.now - (s.vxT || 0) > 0.5) { s.vxT = s.now; const cs = getComputedStyle(c); s.vxV = cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.5; }
    return s.vxV;
  }

  function guard(m, fn) {
    try { return fn(); } catch (e) { m._err = e.message || String(e); m._ok = false; console.error('[Удар] модуль ' + m.id + ' выключен:', e); return undefined; }
  }

  // поставить конвейеры фишки в очередь на сборку; true = можно звать init
  function built(m) {
    if (!gpu.store) return true;
    if (!m._cw) { m._cw = 1; gpu.store.build(m._pl || []).then(() => { m._cw = 2; }); }
    return m._cw === 2;
  }
  // ---------------------------------------------------------------- старт и стоп
  async function begin(h) {
    if (st && st.video === h.video) return;
    if (st) stop();
    const s = st = { video: h.video, root: h.root, h, q: 2, layers: {}, view: [0, 0, 1, 1], cont: [0, 0, 1, 1], barHist: [], n: 0, now: 0, reset: true, dead: false, drops: [], lat: 0, drawn: false };
    try { await getGpu(); } catch (e) { if (st === s) st = null; warn(e.message); syncUi(); return; }
    if (s.dead || st !== s) { if (!st && gpu && !TEST) { const d = gpu.device; gpu = null; gpuWait = null; d.destroy(); } if (!st) rest(); return; }   // выключили, пока открывалась видеокарта
    const c = s.canvas = document.createElement('canvas');
    c.className = 'udar-canvas';
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:14;pointer-events:none;visibility:hidden;margin:0;padding:0;background:transparent';
    h.video.parentElement.insertBefore(c, h.video.nextSibling);
    s.ctx = c.getContext('webgpu');
    configure(s);
    s.F = gpu.buf(40 * 4); s.md = gpu.uni([1, 0, 0, 0]);
    s.stat = gpu.buf(128, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST); s.rb = [0, 1, 2].map(() => ({ b: gpu.buf(128, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ), busy: false }));
    A.statBuf = s.stat;
    if (gpu.store) { const act = active(), all = act.filter((m) => m._ok && m.grade); act.forEach(built); if (all.length) { wantFin(s, all, false, true); wantFin(s, all, true, true); } }   // пока зритель смотрит на обложку
    s.onSeek = () => { s.t0 = undefined; if (!(TEST && TEST.manual)) s.reset = true; };
    // между seeking и seeked на экране ещё прежний кадр, а время уже новое: сброс надо повторить, когда приехал настоящий
    s.onSeeked = () => { if (TEST && TEST.manual) return; s.reset = true; if (s.video.paused) settle(s, true); };
    h.video.addEventListener('seeking', s.onSeek); h.video.addEventListener('emptied', s.onSeek); h.video.addEventListener('seeked', s.onSeeked);
    if (!(TEST && TEST.manual)) arm(s);
    syncUi();
  }
  function arm(s) {
    const loop = (now, meta) => {
      if (s.dead) return;
      s.vf = s.video.requestVideoFrameCallback(loop);
      try { frame(s, now / 1000, meta.mediaTime, meta); } catch (e) { s.errs = (s.errs || 0) + 1; if (s.errs < 4) console.error('[Удар] кадр:', e); lastErr = e.message; if (s.errs > 30) { stop(); gpuErr = 'остановлен: ' + e.message; syncUi(); } }
      if (s.video.paused) settle(s);
    };
    s.vf = s.video.requestVideoFrameCallback(loop);
    if (s.video.paused) settle(s);
  }
  // на паузе новых кадров нет, а фишки собираются по одной и глубина считается частями: докручиваем тот же кадр, пока всё не готово, и ещё 16 раз; потом тишина
  function settle(s, again) {
    if (again) { clearTimeout(s.setT); s.setT = 0; }
    if (s.setT) return; let left = 16, max = 200;
    const go = () => {
      s.setT = 0; if (s.dead || !s.video.paused || !max--) return;
      if (s.video.readyState >= 2 && !document.hidden && !s.video.seeking) { try { frame(s, performance.now() / 1000, s.mt === undefined || s.reset ? s.video.currentTime : s.mt, null); } catch (e) { /* следующий кадр покажет */ } if (s.warm && s.exact && (s.fade >= 1 || !s.drew)) left--; }
      if (left > 0) s.setT = setTimeout(go, 45);
    };
    s.setT = setTimeout(go, 30);
  }
  function stop() {
    const s = st; if (!s) return;
    st = null; s.dead = true;
    if (s.vf && s.video.cancelVideoFrameCallback) s.video.cancelVideoFrameCallback(s.vf);
    if (s.onSeek) { s.video.removeEventListener('seeked', s.onSeeked); s.video.removeEventListener('seeking', s.onSeek); s.video.removeEventListener('emptied', s.onSeek); }
    for (const m of mods) if (m._ready) { if (m.destroy) guard(m, () => m.destroy()); m._ready = false; if (m._u) { m._u.destroy(); m._u = null; } }
    A.depth = null; A.depthK = 0; A.events.length = 0; for (const k in shared) delete shared[k];
    if (gpu) { freeSrc(s); freeOut(s); }
    try { s.ctx && s.ctx.unconfigure(); } catch (e) { /* ignore */ }
    for (const b of [s.F, s.md, s.stat, ...(s.rb || []).map((x) => x.b)]) if (b) b.destroy();
    if (s.canvas) s.canvas.remove();
    if (gpu && !TEST) { const d = gpu.device; gpu = null; gpuWait = null; d.destroy(); }   // выключено = ни проходов, ни памяти
  }

  // выключили (не смена серии): кроме видеокарты отпускаем и то, что фишки держат вне init/destroy (загрузка и веса сети, звук)
  function rest() { stop(); for (const m of mods) if (m.off) guard(m, () => m.off()); }

  // ---------------------------------------------------------------- кадр
  const frameObj = { enc: null, src: null, srcFull: null, srcPrev: null, srcFullPrev: null, now: 0, mediaTime: 0, dt: 1 / 24, cut: false, w: 0, h: 0, view: null, A, out: null, F: null, quality: 2, canvas: null, n: 0 };
  function show(s, on) { if (s.vis !== on) { s.vis = on; s.canvas.style.visibility = on ? 'visible' : 'hidden'; } }

  function frame(s, now, mediaTime, meta) {
    const v = s.video, g = gpu;
    if (!g || !v.videoWidth || v.readyState < 2) return;
    const act = active();
    if (!act.length) { show(s, false); return; }
    sizeSrc(s, v.videoWidth, v.videoHeight);
    s.now = now;
    if (!geometry(s)) return;
    configure(s);
    let dt = mediaTime - (s.mt === undefined ? mediaTime - 1 / 24 : s.mt);
    if (dt < -0.001 || dt > 0.6) s.reset = true;
    if (Math.abs(dt) < 0.001 && !s.reset) dt = 0.0001;             // тот же кадр (перерисовка на паузе)
    if (s.reset) dt = 1 / 24;
    s.mt = mediaTime; s.n++;
    const r = s.r, P = g.p, enc = g.device.createCommandEncoder();
    let ext;
    try { ext = g.device.importExternalTexture({ source: v }); } catch (e) { throw new Error('кадр видео недоступен: ' + e.message); }
    prof.owner = 'ядро'; prof.tick();
    // захват в кольцо: при плавности vx картинка отстаёт на lagMs, берём кадр из прошлого, чтобы свет не бежал впереди
    r.fi = (r.fi + 1) % RING; if (s.reset) r.have = 0; r.have++;
    g.run(enc, P.cap, r.full[r.fi], [g.sampLin, ext]);
    const lag = Math.min(RING - 1, r.have - 1, Math.round(((UW.__vxFrc && UW.__vxFrc.lagMs) || 0) / 1000 / Math.max(0.02, s.fd || 1 / 24)));
    if (dt > 0.005) s.fd = s.fd ? s.fd + (Math.min(dt, 0.1) - s.fd) * 0.1 : dt;
    const full = r.full[(r.fi - lag + RING) % RING], fullPrev = r.full[(r.fi - Math.min(lag + 1, RING - 1, r.have - 1) + RING) % RING];
    // 1/4 (прошлый кадр сохраняем)
    [r.src, r.srcPrev] = [r.srcPrev, r.src];
    g.run(enc, P.quart, [r.src, r.y], [g.sampLin, full]);
    g.run(enc, P.blur, r.b1, [g.sampLin, r.src, r.blurU[0]]); g.run(enc, P.blur, r.b2, [g.sampLin, r.b1, r.blurU[1]]);
    g.run(enc, P.blur, r.b3, [g.sampLin, r.b2, r.blurU[2]]); g.run(enc, P.blur, r.b1, [g.sampLin, r.b3, r.blurU[3]]);
    // звук и события (с процессора)
    readBass(s, dt);
    for (const e of A.events) e.age += dt;
    while (A.events.length && A.events[0].age > 6) A.events.shift();
    const cpuCut = s.reset || s.lateCut; s.lateCut = false;
    const q = A.stats, ev = A.events[A.events.length - 1];
    // рисуем только разницу: где эффекта нет, на экране остаются точные пиксели видео или «Картинки». Весь кадр целиком нужен лишь фишкам, которые его перерисовывают (full)
    const under = s.under = (s.vxDrawn = vxUnder(s)) || s.fw < s.vw || !act.some((m) => m.full);
    const peak = s.hdr ? 2.2 : 1;
    g.write(s.F, [s.canvas.width, s.canvas.height, 1 / s.canvas.width, 1 / s.canvas.height, ...s.view, ...s.cont, s.vw, s.vh, 1 / s.vw, 1 / s.vh,
      now % 3600, dt, mediaTime, s.n, peak, cpuCut ? 1 : 0, s.q, under ? 1 : 0, ev ? ev.x : 0.5, ev ? ev.y : 0.5, ev ? ev.power : 0, ev ? ev.age : 99,
      A.bass.hit, A.bass.env, A.bass.ok ? 1 : 0, 0, q.mean || 0, q.fire || 0, q.light || 0, q.skin || 0, q.camX || 0, q.camY || 0, q.zoom || 0, q.camConf || 0]);
    // статистика 1: склейка до масок
    r.thN = s.reset ? 1 : r.thN + (dt > 0.005 ? 1 : 0); if (dt > 0.005 || s.reset) r.ti = ((r.ti || 0) + 1) % 10;
    const at = (k) => r.th[(r.ti - Math.min(k, r.thN - 1) + 10) % 10], th = at(0), thP = dt > 0.005 ? at(1) : th;      // тот же кадр на паузе сравниваем с ним самим, иначе склейка длилась бы всю паузу
    g.run(enc, P.th1, th, [g.sampLin, r.src, r.y]);
    g.dispatch(enc, P.st1, [th, thP, s.stat, s.F, at(9)], 1);
    // поток: назад, из этого кадра в прошлый
    const pi = r.pi = 1 - r.pi;
    for (let l = 0; l < 4; l++) g.run(enc, P.pyr, r.pyr[l][pi], [g.sampLin, l ? r.pyr[l - 1][pi] : r.y]);
    for (let l = 3; l >= 0; l--) { const f = r.flows[l], c = r.flows[l + 1]; g.dispatch(enc, P.flow, [g.sampLin, r.pyr[l][pi], r.pyr[l][s.reset ? pi : 1 - pi], c ? c.t : g.zero, f.u, f.t], f.cw, f.ch); }
    g.run(enc, P.flowFin, r.flow, [r.flows[0].t, r.flowU]);
    // маски
    const mi = r.mi = 1 - r.mi;
    g.run(enc, P.mask, [r.mask[mi], r.state[mi]], [g.sampLin, r.src, r.b1, r.state[1 - mi], r.mask[1 - mi], s.F, s.stat]);
    g.run(enc, P.th2, [r.th2, r.th3], [g.sampLin, r.mask[mi], r.flow]);
    g.dispatch(enc, P.st2, [r.th2, r.th3, s.stat], 1);
    if (s.n % 12 === 1 && !s.rowsBusy) { g.dispatch(enc, P.rows, [r.y, r.rows], Math.ceil(s.qh / 16)); enc.copyBufferToBuffer(r.rows, 0, r.rowsRb, 0, s.qh * 4); s.rowsNew = true; }
    const slot = s.rb.find((x) => !x.busy); if (slot) enc.copyBufferToBuffer(s.stat, 0, slot.b, 0, 128);

    A.flow = r.flow; A.luma = r.y; A.base = r.b1; A.mask = r.mask[mi]; A.statBuf = s.stat;
    const f = frameObj;
    Object.assign(f, { enc, src: r.src, srcPrev: r.srcPrev, srcFull: full, srcFullPrev: fullPrev, now, mediaTime, dt, cut: cpuCut, w: s.fw, h: s.fh, view: s.view, cont: s.cont, F: s.F, quality: s.q, canvas: s.canvas, n: s.n, hdr: s.hdr, peak });
    const used = {};
    f.out = {
      // открыть проход в слой: name = light | sharp | mul | warp. Вернёт GPURenderPassEncoder; конвейер делать с UDAR.target(name)
      begin(name, label) {
        const L = LAYERS[name]; const t = f.out.tex(name); const first = !used[name]; used[name] = true;
        return enc.beginRenderPass({ label: label || name, timestampWrites: prof.next(label || name), colorAttachments: [{ view: t.createView(), loadOp: first ? 'clear' : 'load', clearValue: L.clear, storeOp: 'store' }] });
      },
      tex(name) { const L = LAYERS[name]; return s.layers[name] || (s.layers[name] = g.tex(s.canvas.width / L.div, s.canvas.height / L.div, L.format, 'слой ' + name)); },
      // короткий путь: полноэкранный проход в слой
      run(name, p, list) { const rp = f.out.begin(name, p.label); rp.setPipeline(p.pipe); if (list) rp.setBindGroup(0, g.bind(p, list)); rp.draw(3); rp.end(); },
    };
    const ctx = { device: g.device, gpu: g, format: s.format, hdr: s.hdr, video: v, root: s.root, bars: s.view, A, shared };
    // шейдеры фишек собираются по одной фишке раз в несколько кадров: всё сразу подвешивало старт
    const slow = !(TEST && TEST.manual); let inited = false;     // порядок строгий: фишка не поднимется раньше глубины и источников, от которых зависит
    for (const m of act) if (!m._ready && m._ok && (!slow || (!inited && built(m) && s.n >= (s.nInit || 0)) || (inited = true, false))) guard(m, () => { inited = true; s.nInit = s.n + 3; m.ctx = { ...ctx, settings: m.settings, get k() { return m.settings.strength / 100; } }; if (m.init) m.init(m.ctx); if (m.resize) m.resize(s.fw, s.fh); m._ready = true; });
    let drew = false; const gr = [];
    for (const m of act) if (m._ok && m._ready && m.analyze) { prof.owner = m.id; guard(m, () => m.analyze(f)); }
    for (const m of act) if (m._ok && m._ready && m.encode) {
      prof.owner = m.id;
      const d = guard(m, () => m.encode(f));
      if (d) { drew = true; if (m.grade) gr.push(m); m._was = true; } else if (m._was) { m._was = false; if (m.idle) guard(m, () => m.idle()); }
    }
    prof.owner = 'ядро';
    // показываем, когда собрано всё, и плавно: по одной фишки выскакивали рывками
    if (!s.warm && act.every((m) => m._ready || !m._ok)) {
      const all = act.filter((m) => m._ok && m.grade);
      s.warm = !slow || !all.length || [true, false].every((w) => { const e = wantFin(s, all, w, slow); return e.p || e.err; });
    }
    const fin = drew && s.warm ? pickFin(s, gr, !!used.warp, slow) : null;
    s.exact = drew ? !!fin && s.exact : true;
    if (drew && !fin) drew = false;
    if (drew) {
      if (fin.gr !== gr) { gr.length = 0; gr.push(...fin.gr); if (!fin.warp) used.warp = false; }
      const split = TEST && TEST.split ? TEST.split : 0;
      s.fade = slow ? Math.min(1, (s.fade || 0) + clamp(now - (s.fadeT || now), 0, 0.1) / 0.9) : 1; s.fadeT = now;
      g.write(s.md, [under ? 0 : 1, split, s.fade * s.fade * (3 - 2 * s.fade), 0]);
      const L = (n, d) => (used[n] ? s.layers[n] : d);
      const list = { 0: g.sampLin, 1: s.F, 2: full, 8: L('light', g.zero), 9: L('sharp', g.zero), 10: L('mul', g.one), 40: L('glow', g.zero), 12: s.stat, 13: s.md };
      if (used.warp) list[11] = s.layers.warp;
      const code = gr.map((m) => m.grade.wgsl).join('\n');
      const opt = { 3: ['aSrc(', r.src], 4: ['aBase(', r.b1], 5: ['aMask(', r.mask[mi]], 6: ['aFlow(', r.flow], 7: ['aDepth(', A.depth || g.half] };
      for (const b in opt) if (code.includes(opt[b][0])) list[b] = opt[b][1];
      let b = 14;
      for (const m of gr) {
        if (!m._u) m._u = g.buf((m.grade.vec4 || 4) * 16);
        const un = 'U_' + m.id.replace(/\W/g, '_');       // чего шейдер не читает, того нет и в раскладке
        g.write(m._u, m.grade.uniforms(f)); if (m.grade.wgsl.includes(un)) list[b] = m._u; b++;
        for (const [nm, tx] of Object.entries(m.grade.textures || {})) { if (m.grade.wgsl.replace(/\/\/.*$/gm, '').includes(nm)) list[b] = tx(); b++; }
      }
      g.run(enc, fin.p, s.ctx.getCurrentTexture(), list);
    }
    const pr = prof.on && prof.resolve(enc);
    const tSub = performance.now();
    g.device.queue.submit([enc.finish()]);
    if (pr) prof.read();
    show(s, drew); s.drew = drew;
    if (slot) { slot.busy = true; s.pend = slot.b.mapAsync(GPUMapMode.READ).then(() => { const a = new Float32Array(slot.b.getMappedRange()).slice(); slot.b.unmap(); slot.busy = false; s.lat += (performance.now() - tSub - s.lat) * 0.1; if (!s.dead) stats(s, a, cpuCut); }, () => { slot.busy = false; }); }
    if (s.rowsNew) { s.rowsNew = false; s.rowsBusy = true; const n = s.qh; r.rowsRb.mapAsync(GPUMapMode.READ).then(() => { const a = new Float32Array(r.rowsRb.getMappedRange(0, n * 4)).slice(); r.rowsRb.unmap(); s.rowsBusy = false; if (!s.dead) bars(s, a); }, () => { s.rowsBusy = false; }); }
    s.reset = false;
    if (meta) health(s, meta, now);
  }

  // итоговый шейдер свой для каждого набора фишек, красящих кадр. Нового набора не ждём: пока он собирается, берём готовый с меньшим числом фишек
  function wantFin(s, l, w, slow) {
    const g = gpu, k = l.map((m) => m.id).join() + (w ? '+w' : '') + s.format; let e = g.fin.get(k);
    if (!e) {
      e = { p: null, gr: l.slice(), warp: w, fmt: s.format }; g.fin.set(k, e);
      if (!slow) e.p = g.pass('итог', finalCode(l, w), s.format);
      else g.passAsync('итог', finalCode(l, w), s.format).then((p) => { e.p = p; }, (x) => { e.err = 1; if (gpu !== g) return; console.error('[Удар] итоговый шейдер:', x.message); lastErr = x.message.slice(0, 200); });
    }
    return e;
  }
  function pickFin(s, gr, warp, slow) {
    const g = gpu, e = wantFin(s, gr, warp, slow); s.exact = !!e.p;
    if (e.p) return e;
    let best = null;
    for (const x of g.fin.values()) if (x.p && x.fmt === s.format && (!x.warp || warp) && x.gr.every((m) => gr.includes(m)) && (!best || x.gr.length + x.warp > best.gr.length + best.warp)) best = x;
    return best;
  }

  function stats(s, a, wasCpuCut) {
    const q = A.stats, prevFlash = q.flash || 0, missed = a[22] < (q.age || 0) - 1e-3;      // кадр склейки мог не попасть в чтение: выдаёт возраст сцены
    Object.assign(q, { cut: a[0] > 0.5, mean: a[1], logMean: a[2], max: a[3], corr: a[4], cutScore: a[5], fire: a[6], flash: a[7], light: a[8], skin: a[9], camX: a[10], camY: a[11], zoom: a[12] / Math.max(1, s.vw), camConf: a[13], jump: a[15], age: a[22], corrOld: a[23], diffOld: a[24],
      flashX: a[16], flashY: a[17], lightX: a[18], lightY: a[19], fireX: a[20], fireY: a[21] });
    q.camSpeed = Math.hypot(q.camX, q.camY);
    q.scene = q.mean < 0.10 ? 'night' : q.fire > 0.03 ? 'fire' : q.skin > 0.10 ? 'faces' : q.mean > 0.45 ? 'day' : 'mid';
    if ((q.cut || missed) && !wasCpuCut) s.lateCut = true;              // процессор узнал о склейке кадром позже: модули обнуляют историю
    if (q.cut) { s.flArm = true; return; }
    // событие «вспышка»: доля кадра со вспышкой резко выросла
    if (q.flash > 0.012 && q.flash > prevFlash * 1.6 + 0.006 && (!A.events.length || A.events[A.events.length - 1].age > 0.25)) A.events.push({ x: q.flashX, y: q.flashY, power: clamp(q.flash * 5 + q.jump * 3, 0.1, 1), age: 0, fire: q.fire, time: s.mt });
    else if (A.events.length) { const e = A.events[A.events.length - 1]; if (e.age < 0.2) { const p = clamp(q.flash * 5 + q.jump * 3, 0.1, 1); if (p > e.power) { e.power = p; e.x = q.flashX; e.y = q.flashY; } } }
  }
  // вшитые полосы: минимум за последние 6 замеров (~3 с), как в скрипте кадра; тёмная сцена ничего не решает
  function bars(s, a) {
    const n = a.length, TH = 0.055; let t = 0, b = 0;
    while (t < n * 0.3 && a[t] < TH) t++; while (b < n * 0.3 && a[n - 1 - b] < TH) b++;
    if (t >= n * 0.3 || b >= n * 0.3) return;
    const h = s.barHist; h.push([t, b]); if (h.length > 6) h.shift();
    const T = Math.min(...h.map((x) => x[0])), B = Math.min(...h.map((x) => x[1]));
    const k = h.length >= 3 || TEST ? Math.min(T, B) : 0;
    s.cont = k >= 3 ? [0, (k + 0.5) / n, 1, 1 - (2 * k + 1) / n] : [0, 0, 1, 1];
  }
  function readBass(s, dt) {
    const b = A.bass; let r = null;
    try { const k = UW.__kaSnd; r = k && typeof k.read === 'function' ? k.read(s.video) : null; } catch (e) { r = null; }
    b.ok = !!(r && r.ok); b.live = !!(r && r.live); b.hit = b.ok ? r.s || 0 : 0; b.db = r && r.db; b.lead = (r && r.lead) || 0;
    b.env = Math.max(b.hit, b.env * Math.exp(-dt / 0.25));
  }
  // снижение качества: пропуски кадров или очередь GPU длиннее 70 % интервала
  function health(s, meta, now) {
    if (s.pf !== undefined && !s.video.paused) { const miss = meta.presentedFrames - s.pf - 1; if (miss > 0 && miss < 20) s.drops.push([now, miss]); }
    s.pf = meta.presentedFrames;
    while (s.drops.length && now - s.drops[0][0] > 5) s.drops.shift();
    const d = s.drops.reduce((x, y) => x + y[1], 0);
    // старт, перемотка и сборка шейдеров роняют кадры сами по себе: первые 8 с не судим
    if (s.t0 === undefined) { s.t0 = now; s.drops.length = 0; }
    if (now - s.t0 < 8) { s.drops.length = 0; return; }
    // минута без пропусков: пробуем вернуть качество, после второй неудачи больше не пробуем
    if (s.q < 2 && d === 0 && now - s.qT > 60 && (s.ups || 0) < 2 && s.lat < 800 * (s.fd || 1 / 24)) { s.q++; s.ups = (s.ups || 0) + 1; s.qT = now; return; }
    if (now - (s.qT || 0) > 5 && s.q > 0 && (d >= 4 || s.lat > 1200 * (s.fd || 1 / 24)) && !document.hidden) { s.q--; s.qT = now; s.drops.length = 0; s.lat = 0; log('качество снижено до', s.q); }
  }

  // ---------------------------------------------------------------- интерфейс
  const CSS = `
.udar-btn{display:flex;align-items:center;justify-content:center;width:100%;height:100%;cursor:pointer}
.udar-btn svg{width:22px;height:22px;display:block}
.udar-pop{position:absolute;right:12px;bottom:calc(var(--player-bottom-height,84px) + 8px);z-index:86;width:330px;max-height:min(70%,560px);overflow:auto;display:none;box-sizing:border-box;padding:12px 14px;border-radius:12px;background:rgba(18,18,20,.94);color:#e9e9ec;font:13px/1.35 -apple-system,system-ui,sans-serif;text-align:left;text-shadow:none;box-shadow:0 8px 30px rgba(0,0,0,.5);zoom:var(--up-ui,1)}
.udar-pop.open{display:block}
.udar-pop input{accent-color:var(--up-accent,#ff8a3d)}
.udar-pop label{display:flex;align-items:center;gap:8px;cursor:pointer}
.udar-pop h4{margin:12px 0 4px;font-size:11px;font-weight:600;letter-spacing:.04em;text-transform:uppercase;color:#8f9097}
.udar-m{padding:5px 0}.udar-m .r{display:flex;align-items:center;gap:8px;margin:4px 0 0 24px;color:#b9bac0;font-size:12px}
.udar-m .r span{flex:0 0 96px}.udar-m .r input[type=range]{flex:1;min-width:0}.udar-m .r b{flex:0 0 34px;text-align:right;font-weight:500}
.udar-m.off .r{display:none}.udar-err{color:#ff8d8d;font-size:12px;margin:2px 0 0 24px}
.udar-foot{margin-top:10px;color:#8f9097;font-size:11.5px;white-space:pre-line}
.udar-toast{position:absolute;top:20px;left:50%;transform:translateX(-50%);z-index:90;padding:7px 14px;border-radius:9px;background:rgba(18,18,20,.88);color:#fff;font:600 14px/1.2 -apple-system,system-ui,sans-serif;pointer-events:none}
.udar-note{position:absolute;top:14px;right:16px;z-index:85;max-width:min(60%,420px);padding:4px 9px;border-radius:7px;background:rgba(18,18,20,.55);color:rgba(255,255,255,.72);font:12px/1.35 -apple-system,system-ui,sans-serif;pointer-events:none}`;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  function icon() {
    const s = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); s.setAttribute('viewBox', '0 0 24 24');
    const p = document.createElementNS('http://www.w3.org/2000/svg', 'path'); p.setAttribute('fill', 'currentColor');
    p.setAttribute('d', 'M12 1.5l1.9 6.2 5.2-3.9-2.6 6 6.5.7-6 2.7 4.6 4.6-6.3-1.3L14.6 23 12 17.2 8.6 22.6l.4-6.4-6.3 2L6.600 13.500 1 11.300l6.300-1.300L4 4.300l5.700 3.300z'); s.appendChild(p); return s;
  }
  function buildPop() {
    const pop = el('div', 'udar-pop up-ext');
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart']) pop.addEventListener(ev, (e) => e.stopPropagation());
    const head = el('label'); const on = el('input'); on.type = 'checkbox'; on.checked = S.on; on.onchange = () => toggle(on.checked);
    head.append(on, el('b', '', 'Удар'), el('span', '', navigator.platform.startsWith('Mac') ? '⌥U' : 'Alt+U')); head.lastChild.style.cssText = 'margin-left:auto;color:#8f9097;font-size:12px'; pop.append(head);
    // data-see: «показывать в плеере», ключи те же, что у пунктов на странице настроек (tools/build-udar.py)
    let last = null, grp = pop;
    for (const m of [...mods].filter((x) => !x.hidden).sort((a, b) => String(a.group).localeCompare(String(b.group), 'ru') || a.order - b.order)) {
      if (m.group !== last) { last = m.group; grp = el('div'); grp.dataset.seeBox = ''; grp.append(el('h4', '', m.group || 'Прочее')); pop.append(grp); }
      const box = el('div', 'udar-m' + (m.settings.on ? '' : ' off')), lb = el('label'), cb = el('input'), key = 'mod.' + m.id; box.dataset.see = key; cb.type = 'checkbox'; cb.checked = m.settings.on;
      cb.onchange = () => { m.settings.on = cb.checked; if (cb.checked) { m._ok = true; m._err = ''; } box.classList.toggle('off', !cb.checked); poke(); };
      lb.append(cb, el('span', '', m.title)); if (m.hint) lb.title = m.hint; box.append(lb);
      const row = (p) => {
        const r = el('div', 'r'); r.dataset.see = key + '.' + p.key + ' ' + key; r.append(el('span', '', p.label));
        if (p.type === 'bool') { const i = el('input'); i.type = 'checkbox'; i.checked = !!m.settings[p.key]; i.onchange = () => { m.settings[p.key] = i.checked; poke(); }; r.append(i); }
        else if (p.type === 'button') { const i = el('button', '', p.text || p.label); i.onclick = () => { try { p.run(m); } catch (e) { warn(e); } }; r.append(i); }
        else { const i = el('input'), n = el('b', '', String(m.settings[p.key])); i.type = 'range'; i.min = p.min; i.max = p.max; i.step = p.step || 1; i.value = m.settings[p.key]; i.oninput = () => { m.settings[p.key] = +i.value; n.textContent = i.value; poke(); }; r.append(i, n); }
        box.append(r);
      };
      if (!m.noStrength) row({ key: 'strength', label: 'Сила', min: 0, max: 200, step: 5 });
      m.params.forEach(row);
      if (m._err) box.append(el('div', 'udar-err', m._err));
      grp.append(box);
    }
    const ft = el('div', 'udar-foot'); ft.dataset.see = 'stat'; pop.append(ft);
    if (typeof SEE !== 'undefined') SEE.watch(pop, 'fx');
    return pop;
  }
  let pokeT = 0;
  function poke() { if (st && st.video.paused && !pokeT) pokeT = requestAnimationFrame(() => { pokeT = 0; if (st && st.F) try { frame(st, performance.now() / 1000, st.video.currentTime, null); } catch (e) { /* ignore */ } }); }
  function unmountUi(h) {
    if (!ui) return;
    ui.btn.remove(); ui.pop.remove(); for (const t of ui.root.querySelectorAll('.udar-toast,.udar-note')) t.remove(); ui = null;
    // h пуст, когда плеер ушёл с фильма (мягкий переход): кнопка всё равно должна уйти из списка Artplayer, иначе второй раз не добавится
    try { const art = h ? h.up.art : UW.__uniplayer.art; if (art.controls['a-udar']) art.controls.remove('a-udar'); } catch (e) { /* плеер уже разобран */ }
  }
  function mountUi(h) {
    if (ui && ui.root === h.root && ui.btn.isConnected) { return; }
    unmountUi(h);
    if (!document.querySelector('style[data-udar]')) { const s = el('style'); s.dataset.udar = '1'; s.textContent = CSS; (document.head || document.documentElement).append(s); }
    const btn = el('div', 'udar-btn up-btn'); btn.append(icon()); btn.setAttribute('aria-label', 'Удар'); btn.title = `Удар (${navigator.platform.startsWith('Mac') ? '⌥' : 'Alt+'}U вкл/выкл)`;
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick']) btn.addEventListener(ev, (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => { e.stopPropagation(); openPop(!ui.pop.classList.contains('open')); });
    if (!h.up.addButton) return;
    h.up.addButton({ name: 'a-udar', index: 14, html: btn });
    if (!btn.isConnected) return;
    ui = { root: h.root, btn, pop: buildPop() }; h.root.appendChild(ui.pop); syncUi();
  }
  function openPop(o) { if (!ui) return; if (o) { const p = buildPop(); ui.pop.replaceWith(p); ui.pop = p; } ui.pop.classList.toggle('open', o); foot(); }
  function foot() {
    if (!ui || !ui.pop.classList.contains('open')) return;
    const f = ui.pop.querySelector('.udar-foot'), q = A.stats, L = [];
    if (gpuErr) L.push('Не работает: ' + gpuErr);
    else if (!S.on) L.push('Выключено');
    else if (st && st.r) L.push(`Холст ${st.canvas.width}×${st.canvas.height}, качество ${['низкое', 'среднее', 'полное'][st.q]}${st.hdr ? ', HDR' : ''}, задержка GPU ${st.lat.toFixed(1)} мс`, st.drew ? 'Рисует' : 'Сейчас нечего рисовать');
    for (const m of mods) if (m.status && m._ready && m.settings.on) { const t = guard(m, () => m.status()); if (t) L.push(t); }
    if (lastErr) L.push('Ошибка: ' + lastErr);
    f.textContent = L.join('\n');
  }
  function syncUi() { if (ui) { ui.btn.classList.toggle('on', S.on && !gpuErr); const c = ui.pop.querySelector('input'); if (c) c.checked = S.on; foot(); } }
  function toast(t) {
    const r = ui ? ui.root : host() && host().root; if (!r) return;
    let e = r.querySelector('.udar-toast'); if (!e) { e = el('div', 'udar-toast'); r.append(e); } e.textContent = t; clearTimeout(toast.t); toast.t = setTimeout(() => e.remove(), 1200);
  }
  // тихая строка в углу плеера (загрузка модели). ms: убрать через столько, без него висит до следующей
  function note(t, ms) {
    clearTimeout(note.t); if (!ui || !S.on) return;
    let e = ui.root.querySelector('.udar-note'); if (!e) { e = el('div', 'udar-note'); ui.root.append(e); } if (e.textContent !== t) e.textContent = t;
    if (ms) note.t = setTimeout(() => e.remove(), ms);
  }
  function toggle(on) { S.on = on; save(); if (!on && ui) { const n = ui.root.querySelector('.udar-note'); if (n) n.remove(); } if (!on) rest(); else { gpuErr = ''; tick(); } syncUi(); toast(on ? 'Удар: вкл' : 'Удар: выкл'); }

  function host() { try { const u = UW.__uniplayer; return u && u.claimed && u.video && u.root ? { up: u, root: u.root, video: u.video } : null; } catch (e) { return null; } }
  function tick() {
    const h = host();
    if (!h) { if (st && !st.video.isConnected) stop(); return; }
    mountUi(h);
    if (st && (st.video !== h.video || !st.video.isConnected)) stop();
    if (S.on && !st && !gpuErr && h.video.requestVideoFrameCallback) begin(h);
  }
  // life: слушатели и таймеры допа (src/player/addon.js): выключили доп в настройках, они сняты; без него (стенд) обычные
  const PLAIN = { live: true, listen: (t, ev, f, o) => t.addEventListener(ev, f, o), setInterval: (f, ms) => setInterval(f, ms), hook() { /* стенд не выключают */ } };
  function start(life = PLAIN) {
    if (UW.__udar) return; UW.__udar = API;
    life.listen(window, 'keydown', (e) => {
      const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== 'range' && t.type !== 'checkbox')) return;
      if (e.code === 'Escape' && ui && ui.pop.classList.contains('open')) { openPop(false); return; }
      if (e.code !== 'KeyU' || !e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.repeat || !host()) return;
      e.preventDefault(); e.stopImmediatePropagation(); toggle(!S.on);
    }, true);
    life.listen(document, 'pointerdown', (e) => { if (ui && ui.pop.classList.contains('open') && !ui.pop.contains(e.target) && !ui.btn.contains(e.target)) openPop(false); }, true);
    life.listen(window, 'uniplayer:ready', tick); life.listen(window, 'uniplayer:source', () => { if (st) { st.reset = true; st.q = 2; } });
    life.setInterval(() => { tick(); foot(); }, 1000);
    // на паузе кадров нет: «Картинку» включили или выключили, под нами другое изображение, перерисовываем сами
    life.setInterval(() => { const s = st; if (!s || !s.F || !s.video.paused || !s.r) return; s.now = performance.now() / 1000; const v = vxUnder(s); if (s.vxDrawn !== undefined && v !== s.vxDrawn) settle(s); }, 250);
    life.hook({ off() { const h = host(); rest(); unmountUi(h); }, on: () => { gpuErr = ''; tick(); } });
    tick();
  }

  const API = {
    register, A, shared, LAYERS, start, toggle, note,
    // со страницы настроек: значение уже сохранено, только применить
    applyOn(v) { if (S.on !== v) toggle(v); }, applyMod(id, v) { (S.mods[id] || (S.mods[id] = {})).on = v; if (ui) ui.stale = true; foot(); }, applyParam(id, k, v) { (S.mods[id] || (S.mods[id] = {}))[k] = v; if (ui) ui.stale = true; poke(); },
    target: (name) => ({ format: LAYERS[name].format, blend: LAYERS[name].blend }),
    wgsl: { common: W_COMMON, vs: W_VS }, blend: { ADD, OVER, MUL },
    get state() { return st; }, get gpu() { return gpu; }, mods, prof,
    // стенд: один кадр руками
    async step(now, mediaTime) { if (!st || !st.F) return false; if (st.pend) await st.pend; frame(st, now, mediaTime, null); if (A.wait) { await A.wait; A.wait = null; st.reset = true; frame(st, now, mediaTime, null); } return st.drew; },
    // стенд: чистая цена кадра. n кадров подряд без пауз, мс GPU+CPU на кадр (часы GPU разогнаны, проходы не перекрываются с ожиданием)
    async bench(n = 90) { const s = st; await gpu.device.queue.onSubmittedWorkDone(); const t0 = performance.now(); let cpu = 0; for (let i = 0; i < n; i++) { const c = performance.now(); frame(s, 200 + i / 24, s.mt + 1 / 24, null); cpu += performance.now() - c; if (i % 6 === 5) await gpu.device.queue.onSubmittedWorkDone(); } await gpu.device.queue.onSubmittedWorkDone(); return { ms: +((performance.now() - t0) / n).toFixed(2), cpu: +(cpu / n).toFixed(2) }; },
  };
  return API;
})();
