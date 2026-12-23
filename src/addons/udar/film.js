// «Удар»: всё кино, где ничего не взрывается. Объём, ночь и лампы, фактура, цвет.
// Проходы общие для всех фишек файла, их считает скрытый модуль film-core; сами фишки только задают силу.
// Яркость везде L из OKLab (0..1, ближе к глазу, чем гамма). Итог вставляется в финальный шейдер ядра функцией film_grade.
const H = 'rgba16float';
const W_SKIN = /* wgsl */ `
// кожа: оттенок OKLab около 50° (от розового до смуглого), умеренная хрома, не чёрное и не выбитое
fn fSkin(c: vec3f) -> f32 {
  let ch = length(c.yz);
  let h = atan2(c.z, c.y);
  return smoothstep(0.55, 0.15, abs(h - 0.86)) * smoothstep(0.018, 0.045, ch) * smoothstep(0.24, 0.17, ch) * smoothstep(0.25, 0.42, c.x) * smoothstep(0.97, 0.88, c.x);
}`;

// 1. Кадр 1/4 в OKLab: L, a, b и пик яркости блока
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

// 2. Гистограмма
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

// 3. Статистика сцены (ночь, туман, адаптация глаза): живёт на GPU, поэтому решение не опаздывает на кадр и меняется ровно на склейке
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

// 4. Фокус на 1/8: насколько мелкие перепады велики рядом с крупными. Резкое ~1, боке ~0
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

// размытие с шагом через пиксель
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

// то же для двух текстур сразу: на M4 лишний проход дороже лишней выборки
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

// 5. Моменты для guided filter: L, L², глубина, L·глубина; второй выход: глубина и фокус, сглаженные по времени
const FS_MOM = W_SKIN + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> f: F;
@group(0) @binding(2) var q4: texture_2d<f32>;
@group(0) @binding(3) var foc: texture_2d<f32>;
@group(0) @binding(4) var dep: texture_2d<f32>;
@group(0) @binding(5) var old: texture_2d<f32>;
@group(0) @binding(6) var<storage, read> st: array<f32, 32>;
@group(0) @binding(7) var<uniform> k: vec4f;           // x: 0 = глубина по фокусу, 1 = сеть
struct O { @location(0) m: vec4f, @location(1) z: vec4f };
@fragment fn fs(v: VO) -> O {
  let c = textureSampleLevel(q4, samp, v.uv, 0.0);
  let g = textureSampleLevel(foc, samp, v.uv, 0.0).rg;
  let fo = mix(0.35, g.x / max(g.y, 0.02), smoothstep(0.02, 0.15, g.y));
  var z = vec2f(0.0, fo);
  if (max(st[0], f.k.y) < 0.5) { z.y = mix(textureSampleLevel(old, samp, v.uv, 0.0).g, fo, 1.0 - exp(-f.t.y / 0.22)); }
  z.x = mix(z.y, textureSampleLevel(dep, samp, v.uv, 0.0).r, k.x * smoothstep(0.25, 0.40, st[22]));      // после склейки процессор ещё пару кадров отдаёт глубину прошлой сцены (st[22] = возраст сцены); глубина сети уже едет по потоку, второе сглаживание её смазало бы
  return O(vec4f(c.x, c.x * c.x, z.x, z.x * c.x), vec4f(z, 0.0, 1.0));
}`;

// коэффициенты: мелкий масштаб (форма), крупный (свет сцены), глубина по яркости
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

// 6. Накопление яркости по потоку: настоящие детали прошлых кадров, шум сжатия усредняется. r = L, g = сколько кадров набрано, b = насколько пиксель вспыхнул
const FS_ACC = W_SKIN + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> f: F;
@group(0) @binding(2) var tex: texture_2d<f32>;
@group(0) @binding(3) var old: texture_2d<f32>;
@group(0) @binding(4) var flow: texture_2d<f32>;
@group(0) @binding(5) var<storage, read> st: array<f32, 32>;
fn LL(p: vec2i) -> f32 { return oklab(textureLoad(tex, clamp(p, vec2i(0), vec2i(textureDimensions(tex)) - 1), 0).rgb).x; }
fn cr(p: vec2f) -> vec2f {                       // Catmull-Rom за 5 выборок: без него история мылится за несколько кадров
  let sz = vec2f(textureDimensions(old)); let px = 1.0 / sz;
  let q = p * sz; let c = floor(q - 0.5) + 0.5; let f = q - c;
  let w0 = f * (-0.5 + f * (1.0 - 0.5 * f)); let w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  let w2 = f * (0.5 + f * (2.0 - 1.5 * f)); let w3 = f * f * (-0.5 + 0.5 * f);
  let w12 = w1 + w2; let t0 = (c - 1.0) * px; let t3 = (c + 2.0) * px; let t12 = (c + w2 / w12) * px;
  let s = textureSampleLevel(old, samp, vec2f(t12.x, t12.y), 0.0).rg * w12.x * w12.y
    + textureSampleLevel(old, samp, vec2f(t0.x, t12.y), 0.0).rg * w0.x * w12.y + textureSampleLevel(old, samp, vec2f(t3.x, t12.y), 0.0).rg * w3.x * w12.y
    + textureSampleLevel(old, samp, vec2f(t12.x, t0.y), 0.0).rg * w12.x * w0.y + textureSampleLevel(old, samp, vec2f(t12.x, t3.y), 0.0).rg * w12.x * w3.y;
  return s / (w12.x * w12.y + (w0.x + w3.x) * w12.y + (w0.y + w3.y) * w12.x);
}
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let p = vec2i(v.pos.xy);
  let c = LL(p);
  if (max(st[0], f.k.y) > 0.5) { return vec4f(c, 1.0, 0.0, 1.0); }
  let fl = textureSampleLevel(flow, samp, v.uv, 0.0);
  let q = v.uv + fl.xy * f.vid.zw;
  if (any(q < vec2f(0.0)) || any(q > vec2f(1.0))) { return vec4f(c, 1.0, 0.0, 1.0); }
  let a = LL(p + vec2i(1, 0)); let b = LL(p - vec2i(1, 0)); let d = LL(p + vec2i(0, 1)); let e = LL(p - vec2i(0, 1));
  let mu = (c * 2.0 + a + b + d + e) / 6.0;
  let sd = sqrt(max((c * c * 2.0 + a * a + b * b + d * d + e * e) / 6.0 - mu * mu, 0.0));
  let o = cr(q);
  let lo = min(c, min(min(a, b), min(d, e))) - 0.006; let hi = max(c, max(max(a, b), max(d, e))) + 0.006;
  let r = max(max(lo - o.x, o.x - hi), 0.0);
  let ok = exp(-r * r / 0.0002) * exp(-abs(o.x - mu) * abs(o.x - mu) / (sd * sd * 6.0 + 0.0006));
  let n = min(o.y * ok * smoothstep(0.0, 0.4, fl.z), 9.0) + 1.0;
  return vec4f(mix(clamp(o.x, lo, hi), c, 1.0 / n), n, (c - o.x) * ok, 1.0);
}`;

// 7. Источники света на 1/4: линейный цвет × «это светится само»
const FS_LAMP = W_SKIN + /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var q4: texture_2d<f32>;
@group(0) @binding(2) var<storage, read> s: array<f32, 32>;
@group(0) @binding(3) var zz: texture_2d<f32>;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let c = textureSampleLevel(q4, samp, v.uv, 0.0);
  let wide = textureSampleLevel(zz, samp, v.uv, 0.0).w;
  let ch = length(c.yz);
  // светится то, что ярче своей округи и ярче почти всего кадра; насыщенный неон Гельмгольц — Кольрауш считает ярче
  let e = c.w + ch * 0.35;
  let m = smoothstep(0.16, 0.42, e - wide) * smoothstep(max(s[4], 0.74), max(s[5], 0.84) + 0.08, e);
  let sk = fSkin(c.xyz);
  // титры и субтитры: белый тонкий штрих. Нейтральный источник обязан быть шире штриха, цветной (неон) может быть тонким
  let px = 1.0 / vec2f(textureDimensions(q4));
  var mn = c.x;
  for (var i = 0; i < 4; i++) { let o = vec2f(f32(i & 1) * 2.0 - 1.0, f32(i >> 1) * 2.0 - 1.0) * 1.5; mn = min(mn, textureSampleLevel(q4, samp, v.uv + o * px, 0.0).x); }
  let own = max(oklab2lin(c.xyz), vec3f(0.0)); let mx = max(own.r, max(own.g, own.b));
  // жёлтые субтитры: r ≈ g, синего меньше; у пламени и ламп накаливания g заметно ниже r
  let yel = smoothstep(0.48, 0.34, abs(own.r - own.g) / max(mx, 1e-3)) * step(own.b, min(own.r, own.g));
  let thin = smoothstep(0.80, 0.62, mn) * max(smoothstep(0.05, 0.025, ch), yel);
  let rgb = max(oklab2lin(vec3f(c.w, c.yz * 0.8)), vec3f(0.0));
  return vec4f(rgb * m * (1.0 - 0.85 * sk) * (1.0 - thin), m);
}`;

// 8. Мелкие полосы из накопленной яркости: r = добавка фактуры, g = вся мелочь (её не считать формой), b = очистка от шума сжатия
const FS_FX = W_SKIN + /* wgsl */ `
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var acc: texture_2d<f32>;
fn AA(p: vec2i) -> f32 { return textureLoad(acc, clamp(p, vec2i(0), vec2i(textureDimensions(acc)) - 1), 0).r; }
fn soft(x: f32, t: f32) -> f32 { return x * x * x / (x * x + t * t); }
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let p = vec2i(v.pos.xy);
  let A = textureLoad(acc, p, 0);
  let raw = oklab(textureLoad(tex, p, 0).rgb).x;
  let c0 = A.r;
  let n1 = AA(p + vec2i(1, 0)) + AA(p - vec2i(1, 0)) + AA(p + vec2i(0, 1)) + AA(p - vec2i(0, 1));
  let n2 = AA(p + vec2i(1, 1)) + AA(p - vec2i(1, 1)) + AA(p + vec2i(1, -1)) + AA(p + vec2i(-1, 1));
  let m1 = c0 * 0.25 + n1 * 0.125 + n2 * 0.0625;
  let f1 = AA(p + vec2i(3, 0)) + AA(p - vec2i(3, 0)) + AA(p + vec2i(0, 3)) + AA(p - vec2i(0, 3));
  let f2 = AA(p + vec2i(2, 2)) + AA(p - vec2i(2, 2)) + AA(p + vec2i(2, -2)) + AA(p + vec2i(-2, 2));
  let m2 = m1 * 0.3 + (f1 + f2) * 0.0875;
  let conf = smoothstep(2.0, 8.0, A.g);
  let keep = smoothstep(1.0, 5.0, A.g);                  // мало кадров: оставляем пиксель фильма, иначе блики на воде мылятся
  let d1 = c0 - m1; let d2 = m1 - m2;
  let th = mix(0.010, 0.0032, conf);                     // коринг: чем больше кадров набрано, тем мельче деталь, которой можно верить
  let t = (soft(d1, th) * 2.6 + soft(d2, th) * 1.5) * smoothstep(0.03, 0.16, c0)
    * conf;                                             // брызги, снег, дым: деталь живёт один кадр, усиливать её = усиливать дрожь
  return vec4f(0.08 * tanh(t / 0.08), c0 - m2 - (c0 - raw) * (1.0 - keep), (c0 - raw) * keep, conf);
}`;

// 9. Сборка света ламп: r-выход = свечение в глазу (Spencer 1995: узкое ядро + широкая вуаль), второй = свет, который лёг на предметы
const FS_GLOW = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var a: texture_2d<f32>;
@group(0) @binding(2) var b: texture_2d<f32>;
@group(0) @binding(3) var c: texture_2d<f32>;
struct O { @location(0) g: vec4f, @location(1) i: vec4f };
@fragment fn fs(v: VO) -> O {
  let x = textureSampleLevel(a, samp, v.uv, 0.0); let y = textureSampleLevel(b, samp, v.uv, 0.0); let z = textureSampleLevel(c, samp, v.uv, 0.0);
  return O(x * 0.18 + y * 0.22 + z * 0.16, y * 0.5 + z * 0.8);
}`;

const GRADE = W_VOL + /* wgsl */ `
fn film_grade(c: vec3f, p: Px) -> vec3f {
  let k0 = U_film_core[0]; let k1 = U_film_core[1];      // объём, ночь, фактура, -; цвет, -, отладка, 1 = предметы уже освещает «Свет живёт в сцене»
  let s0 = textureLoad(film_mood, vec2i(0, 0), 0); let s1 = textureLoad(film_mood, vec2i(1, 0), 0);
  let s2 = textureLoad(film_mood, vec2i(2, 0), 0); let s3 = textureLoad(film_mood, vec2i(3, 0), 0); let s4 = textureLoad(film_mood, vec2i(4, 0), 0);
  let mean = s0.x; let med = s0.w; let night = s2.w; let fog = s3.w;
  let lab = oklab(c);
  let fx = textureSampleLevel(film_fx, samp, p.uv, 0.0);
  let co = textureSampleLevel(film_co, samp, p.uv, 0.0);
  let cz = textureSampleLevel(film_cz, samp, p.uv, 0.0);
  let skin = smoothstep(0.10, 0.60, textureSampleLevel(film_foc, samp, p.uv, 0.0).b);
  let kVol = k0.x;
  let kTex = k0.z;
  let kCol = k1.x;
  let kNig = k0.y;

  let clean = min(k0.z, 1.0);
  let L = lab.x + fx.b * clean;
  let bS = co.x * L + co.y; let bL = co.z * L + co.w;
  let z = clamp(cz.x * L + cz.y, 0.0, 1.0);
  let zr = z - s3.x;                                     // относительно средней глубины сцены
  let near = smoothstep(-0.9, 1.0, zr / max(s3.y, 0.10));

  // объём: форма (средний масштаб) сильнее у того, на что смотрят; фон отходит назад и темнеет за силуэтом
  let gForm = 1.0 + kVol * mix(0.15, 0.80, near) * (1.0 - 0.85 * skin) * select(1.0, mix(0.6, 1.0, fx.a), k0.z > 0.0);
  let sure = select(1.0, fx.a * smoothstep(0.003, 0.012, abs(fx.g)), k0.z > 0.0);              // мелочь, которую прошлые кадры не подтвердили (снег, шум сжатия) или меньше ступени видео, не усиливаем
  let gRest = 1.0 + kVol * mix(-0.12, 0.30 * sure, near) * (1.0 - 0.85 * skin);
  var bT = bL + kVol * (volD(bL, z, cz.z, skin, s3.x, s3.z, 1.0 - (1.0 - fog) * s4.z) - s4.y * volW(bL) * (1.0 - skin));

  // ночь: середина теней поднимается, чёрное остаётся чёрным
  let up = kNig * night * (1.0 - fog);
  bT += up * 0.045 * smoothstep(s0.y + 0.02, s0.y + 0.16, bT) * smoothstep(0.62, 0.36, bT);
  bT -= up * 0.040 * smoothstep(s0.y + 0.10, s0.y - 0.04, bT);

  var Lo = bT + (bS - bL) * gForm + (L - bS) * gRest;
  Lo -= (gForm - 1.0) * co.x * (fx.g - fx.b * (1.0 - clean)) * (1.0 - sure) * mix(0.6, 1.0, skin);      // на фактурном месте мелочь сидит внутри «формы»: неподтверждённую оттуда вынимаем
  Lo += kTex * fx.r * smoothstep(0.10, 0.45, near) * (1.0 - 0.80 * skin);

  // в почти чёрном одна ступень видео = 0,07 L: любое усиление рисует контуры. У белого не выбивать рисунок облаков и снега
  Lo = lab.x + (Lo - lab.x) * smoothstep(0.10, 0.30, bS) * select(1.0, smoothstep(1.0, 0.78, bS) * 0.85 + 0.15, Lo > lab.x);

  // глаз после склейки: из темноты на свет слепит и отпускает, со света в темноту тени проступают
  let ad = kNig * clamp(s4.x, -1.2, 1.2);
  Lo *= exp2(ad * 0.14);

  // цвет: плотность как у плёнки (насыщенное гуще и чуть темнее), Хант возвращает цвет теням; серое и кожа почти на месте
  let ch = length(lab.yz);
  let gradeK = smoothstep(0.010, 0.040, s1.z);           // чёрно-белый и выцветший фильм остаётся собой
  let hu = atan2(lab.z, lab.y);
  let sk2 = max(skin, smoothstep(0.35, 0.55, hu) * smoothstep(1.70, 1.48, hu) * smoothstep(0.20, 0.15, ch));     // сама маска размыта, край лица ловим по оттенку: кожу не красим совсем
  let kc = kCol * gradeK * (1.0 - sk2);
  let sat = smoothstep(0.008, 0.07, ch) * smoothstep(0.24, 0.11, ch);
  // красное (рыжие волосы, губы, кожа в красном свете) насыщать нельзя: в тёмном оно сразу читается малиновым
  let red = smoothstep(0.95, 0.65, hu) * smoothstep(-0.7, -0.3, hu);
  let gc = 1.0 + (1.0 - red) * (kc * (0.30 + 0.30 * smoothstep(0.75, 0.25, Lo)) * sat + kVol * 0.24 * (near - 0.45) * (1.0 - sk2) * smoothstep(0.24, 0.11, ch));
  // плотность считается от средней по кадру: насыщенное темнее, серое чуть светлее, кадр целиком не темнеет
  Lo -= kc * 0.075 * (smoothstep(0.03, 0.18, ch) - min(s2.x, 0.6)) * smoothstep(0.15, 0.45, Lo) * smoothstep(1.0, 0.8, Lo);
  Lo = max(Lo, 0.0);
  let ab = lab.yz * gc * clamp(mix(1.0, Lo / max(lab.x, 0.02), 0.6), 0.6, 1.5);
  if (Lo > 0.90 && Lo > lab.x) { Lo = max(lab.x, 0.90 + (Lo - 0.90) / (1.0 + (Lo - 0.90) * 6.0)); }
  // вышли за охват sRGB: сводим цвет к серому той же яркости, а не обрезаем канал (обрезка даёт кислотный красный)
  var o = oklab2lin(vec3f(Lo, ab));
  let y = max(luma(o), 0.0); let mn = min(o.r, min(o.g, o.b));
  if (mn < 0.0) { o = mix(vec3f(y), o, clamp(y / max(y - mn, 1e-5), 0.0, 1.0)); }
  o = max(o, vec3f(0.0));
  // очень насыщенное (рыжие волосы у огня, неон): у края охвата оттенок уползает в малиновый, поэтому берём каналы фильма и меняем только яркость
  let yc = max(luma(c), 1e-4);
  o = mix(o, c * min(luma(o) / yc, 1.0 / max(max(c.r, max(c.g, c.b)), 1e-3)), smoothstep(0.09, 0.16, ch));

  // лампы: свет ложится на предметы вокруг (умножение) и светится в глазу (сложение)
  let gl = textureSampleLevel(film_gl, samp, p.uv, 0.0).rgb;
  let il = textureSampleLevel(film_il, samp, p.uv, 0.0).rgb;
  let kg = kNig * (0.20 + 0.80 * smoothstep(0.62, 0.36, mean));
  let li = kg * 4.0 * il * (1.0 - 0.6 * skin) * (1.0 - k1.w);
  o = o * (1.0 + li / (1.0 + li * 1.2)) + gl * kg * 0.6 * (1.0 - 0.5 * skin) * max(vec3f(1.0) - o, vec3f(0.0));

  if (k1.z > 0.5) {
    if (k1.z < 1.5) { return vec3f(z * z); }
    if (k1.z < 2.5) { return vec3f(skin); }
    if (k1.z < 3.5) { return gl * 3.0; }
    if (k1.z < 4.5) { return vec3f(fx.a); }
    if (k1.z < 5.5) { return vec3f(0.2 + fx.r * 4.0); }
    return il * 3.0;
  }
  return o;
}`;

// ---------------------------------------------------------------- фишки
const IDS = { volume: 'film-volume', night: 'film-night', texture: 'film-texture', color: 'film-color' };
const kOf = (key) => { const m = UDAR.mods.find((x) => x.id === IDS[key]); return m && m._ok && m.settings.on ? m.settings.strength / 100 : 0; };
const G = 'Кино';
const feature = (key, title, hint, o) => UDAR.register({ id: IDS[key], title, hint, group: G, defaultOn: false, full: true, encode: () => false, ...o });
feature('volume', 'Объём', 'Лица и предметы выходят вперёд, фон отступает', { needs: ['depth'] });
feature('night', 'Ночь и лампы', 'Тени читаются, лампы светят на всё вокруг, глаз привыкает к свету после склейки');
feature('texture', 'Фактура', 'Кожа, ткань, камень: детали собираются из соседних кадров');
feature('color', 'Плотный цвет', 'Цвет гуще, как на плёнке; кожа и серое на месте');
// Пробовали и убрали: «Блеск» (блики на воде и так белые, в SDR ярче некуда; сильнее = кайма по краям металла) и «Режиссёр» (сила по типу сцены и по тишине: глазом не видно)

let T = null, P = null, B = null, ctx = null, i = 0, W = 0, HH = 0, fine = false, lit = false;
function free() { if (T) for (const k in T) T[k].destroy(); if (B) for (const k in B) (Array.isArray(B[k]) ? B[k] : [B[k]]).forEach((b) => b.destroy()); T = B = null; }
UDAR.register({
  id: 'film-core', title: 'Кино: общие проходы', group: G, hidden: true, defaultOn: true, order: -5, debug: 0,
  grade: {
    vec4: 2, fn: 'film_grade', wgsl: GRADE,
    textures: { film_fx: () => (fine ? T.fx : ctx.gpu.zero), film_foc: () => T.foc2, film_co: () => T.co2, film_cz: () => T.cz2, film_gl: () => (lit ? T.gl : ctx.gpu.zero), film_il: () => (lit ? T.il : ctx.gpu.zero), film_mood: () => T.mood },
    uniforms() { return [kOf('volume'), kOf('night'), kOf('texture'), 0, kOf('color'), 0, this.dbg || 0, UDAR.mods.some((m) => m.id === 'relight' && m._ok && m.settings.on && m.settings.strength > 0) ? 1 : 0]; },
  },
  init(c) {
    ctx = c; const g = c.gpu;
    P = { down: g.pass('кино 1/4', FS_DOWN, H), bin: g.compute('кино гист', CS_BIN), mood: g.compute('кино режиссёр', CS_MOOD), focus: g.pass('кино фокус', FS_FOCUS, H), blur: g.pass('кино размытие', FS_BLUR, H), blur2: g.pass('кино размытие 2', FS_BLUR2, [H, H]),
      mom: g.pass('кино моменты', FS_MOM, [H, H]), coef: g.pass('кино коэф', FS_COEF, [H, H]), acc: g.pass('кино накопление', FS_ACC, H), fx: g.pass('кино фактура', FS_FX, H), lamp: g.pass('кино лампы', FS_LAMP, H), glow: g.pass('кино свет', FS_GLOW, [H, H]) };
  },
  resize(w, h) {
    free(); W = w; HH = h; const g = ctx.gpu, t = (k, l) => g.tex(Math.ceil(w / k), Math.ceil(h / k), H, l);
    T = { q4: t(4), foc: t(8), foc2: t(8), mom: t(8), z0: t(8), z1: t(8), tmp: t(8), tmp2: t(8), sm: t(8), lg: t(16), sup: t(16), tmp16: t(16), co: t(8), cz: t(8), co2: t(8), cz2: t(8), a0: t(1), a1: t(1), fx: t(1), lamp: t(4), g1: t(8), g1t: t(8), g2: t(16), g2t: t(16), g3: t(32), g3t: t(32), gl: t(8), il: t(8), mood: g.stex(8, 1, 'rgba32float') };
    const SB = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
    const bl = (k, s) => [g.uni([1 / Math.ceil(w / k), 0, s, 0]), g.uni([0, 1 / Math.ceil(h / k), s, 0])];
    B = { hist: g.buf(320, SB), s: g.buf(128, SB), k: g.uni([0, 0, 0, 0]), b5: bl(8, 5), bs: bl(8, Math.max(2, w / 8 * 0.012)), bl: bl(16, Math.max(3, w / 16 * 0.05)), b3: bl(8, 3), b2: bl(8, 2), g2: bl(16, 4), g3: bl(32, 7) };
    ctx.shared.filmMood = T.mood;                         // 5 текселей: средняя, чёрное, 10%, медиана | 90%, 99%, хрома, кожа | мелочь, скорость, адаптация, ночь | глубина, разброс, яркость, туман | скачок света
  },
  encode(f) {
    const need = ['volume', 'night', 'texture', 'color'].some((k) => kOf(k) > 0);
    if (!need) return false;
    const g = ctx.gpu, e = f.enc, S = g.sampLin, st = f.A.statBuf, src = f.srcFull;
    const blur = (a, tmp, b, u) => { g.run(e, P.blur, tmp, [S, u[0], a]); g.run(e, P.blur, b, [S, u[1], tmp]); };
    i ^= 1; const cur = i ? T.a1 : T.a0, old = i ? T.a0 : T.a1, zc = i ? T.z1 : T.z0, zo = i ? T.z0 : T.z1;
    g.run(e, P.down, T.q4, [S, src]);
    g.dispatch(e, P.bin, [T.q4, B.hist], Math.ceil(W / 64), Math.ceil(HH / 64));
    g.run(e, P.focus, T.foc, [src, T.q4]);
    blur(T.foc, T.tmp, T.foc2, B.b5);
    const dep = f.A.depth, dk = dep ? Math.max(0, Math.min(1, (f.A.depthK - 0.4) / 0.5)) : 0; g.write(B.k, [dk, 0, 0, 0]);
    g.run(e, P.mom, [T.mom, zc], [S, f.F, T.q4, T.foc2, dep || g.zero, zo, st, B.k]);
    blur(T.mom, T.tmp, T.sm, B.bs); blur(T.mom, T.tmp16, T.lg, B.bl); blur(T.foc2, T.tmp16, T.sup, B.bl);
    g.dispatch(e, P.mood, [B.hist, f.F, B.s, f.A.flow, st, T.mood, T.sm, T.lg, T.foc2, T.sup], 1);
    g.run(e, P.coef, [T.co, T.cz], [S, T.sm, T.lg, T.sup, B.s]);
    g.run(e, P.blur2, [T.tmp, T.tmp2], [S, B.b3[0], T.co, T.cz]); g.run(e, P.blur2, [T.co2, T.cz2], [S, B.b3[1], T.tmp, T.tmp2]);
    // самое дорогое (два прохода во весь кадр) только когда нужно и железо успевает
    fine = kOf('texture') > 0 && f.quality > 0; lit = kOf('night') > 0;
    if (fine) { g.run(e, P.acc, cur, [S, f.F, src, old, f.A.flow, st]); g.run(e, P.fx, T.fx, [src, cur]); }
    if (!lit) return true;
    g.run(e, P.lamp, T.lamp, [S, T.q4, B.s, T.cz2]);
    blur(T.lamp, T.g1t, T.g1, B.b2); blur(T.g1, T.g2t, T.g2, B.g2); blur(T.g2, T.g3t, T.g3, B.g3);
    g.run(e, P.glow, [T.gl, T.il], [S, T.g1, T.g2, T.g3]);
    return true;
  },
  destroy() { free(); P = null; },
});
