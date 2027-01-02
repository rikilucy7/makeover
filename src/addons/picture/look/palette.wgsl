//! «Авто»: палитра плана. По гистограмме цвета (a, b) готового света: каждая группа цветов плотнее, группы дальше друг от друга.
//! Итог: поле смещений 96×96, главный проход берёт из него сдвиг
@group(0) @binding(0) var<uniform> lk: LK;
@group(0) @binding(1) var anaT: texture_2d<f32>;
@group(0) @binding(2) var rgbT: texture_2d<f32>;
@group(0) @binding(3) var mapT: texture_2d<f32>;
@group(0) @binding(4) var baseT: texture_2d<f32>;
@group(0) @binding(5) var<storage, read> plan: Plan;
@group(0) @binding(6) var<storage, read_write> bins: array<atomic<u32>, 9216>;
// по 9216 клеток: доли · по x · (ближнее, дальнее) · сдвиг · сглаженное во времени; в самом конце среднее смещение
@group(0) @binding(7) var<storage, read_write> w: array<vec2f, 46081>;
@group(0) @binding(8) var field: texture_storage_2d<rgba16float, write>;
@group(0) @binding(9) var samp: sampler;
const N: i32 = 96;
const R: f32 = 0.24;
const CELL: f32 = 0.005;                 // 2·R / N
const H: i32 = 0;
const T: i32 = 9216;
const SOFT: i32 = 18432;
const D: i32 = 27648;
const KEEP: i32 = 36864;
const MEAN: i32 = 46080;

// цвет кадра после кривой и рельефа (мелкая деталь цвету плана не важна)
@compute @workgroup_size(8, 8) fn gather(@builtin(global_invocation_id) g: vec3u) {
  let dim = textureDimensions(anaT);
  if (any(g.xy >= dim)) { return; }
  let uv = (vec2f(g.xy) + 0.5) / vec2f(dim);
  if (any(uv < lk.box.xy) || any(uv > lk.box.zw)) { return; }
  let lin = toLin(textureLoad(rgbT, vec2i(g.xy), 0).rgb);
  let y = luma(lin);
  let x = log2(y + EPS);
  let b = textureSampleLevel(baseT, samp, uv, 0.0);
  let m = textureLoad(mapT, vec2i(g.xy), 0);
  let base2 = b.z * x + b.w;
  var add = planTone(base2, plan.piv, plan.top) + m.x * log2(textureLoad(anaT, vec2i(g.xy), 0).b + TOE) + m.y;
  add = headroom(add * lk.k.x * smoothstep(0.0, 0.012, toSrgb(vec3f(y)).x), lin);
  let lab = oklab(lin * exp2(add));
  let c = vec2i(floor((lab.yz + R) / CELL));
  if (any(c < vec2i(0)) || any(c >= vec2i(N))) { return; }
  let q = smoothstep(0.12, 0.30, lab.x) * (1.0 - smoothstep(0.93, 0.99, lab.x));
  atomicAdd(&bins[c.y * N + c.x], u32(q * 256.0 + 0.5));
}

// доли клеток в два прохода: суммы строк (на время лежат в начале T), потом каждая клетка делится на их сумму
@compute @workgroup_size(32) fn rows(@builtin(global_invocation_id) g: vec3u) {
  let y = i32(g.x);
  var s = 0.0;
  for (var x = 0; x < N; x++) { s += f32(atomicLoad(&bins[y * N + x])); }
  w[T + y] = vec2f(s, 0.0);
}
@compute @workgroup_size(8, 8) fn norm(@builtin(global_invocation_id) g: vec3u) {
  var n = 0.0;
  for (var y = 0; y < N; y++) { n += w[T + y].x; }
  let i = i32(g.y) * N + i32(g.x);
  w[H + i] = vec2f(f32(atomicLoad(&bins[i])) / max(n, 1.0), 0.0);
}

// гаусс по клеткам; σ 0,016 и 0,05 в единицах OKLab (ближняя группа и дальняя), в x и y канала
fn gauss2(i: i32) -> vec2f { let t = f32(i * i); return vec2f(exp(-t / (2.0 * 10.24)), exp(-t / 200.0)); }
fn norm2() -> vec2f {
  var s = vec2f(0.0);
  for (var i = -40; i <= 40; i++) { s += gauss2(i); }
  return s;
}
@compute @workgroup_size(8, 8) fn wideX(@builtin(global_invocation_id) g: vec3u) {
  let p = vec2i(g.xy);
  var s = vec2f(0.0);
  for (var i = -40; i <= 40; i++) {
    let x = p.x + i;
    if (x >= 0 && x < N) { s += gauss2(i) * w[H + p.y * N + x].x; }
  }
  w[T + p.y * N + p.x] = s / norm2();
}
@compute @workgroup_size(8, 8) fn wideY(@builtin(global_invocation_id) g: vec3u) {
  let p = vec2i(g.xy);
  var s = vec2f(0.0);
  for (var i = -40; i <= 40; i++) {
    let y = p.y + i;
    if (y >= 0 && y < N) { s += gauss2(i) * w[T + y * N + p.x]; }
  }
  w[SOFT + p.y * N + p.x] = s / norm2();
}
fn lp(x: i32, y: i32) -> vec2f { return log(w[SOFT + y * N + x] + 2e-5); }

// сдвиг от клетки к местным центрам групп
@compute @workgroup_size(8, 8) fn shift(@builtin(global_invocation_id) g: vec3u) {
  let p = vec2i(g.xy);
  let a = max(p - 1, vec2i(0));
  let b = min(p + 1, vec2i(N - 1));
  let gx = (lp(b.x, p.y) - lp(a.x, p.y)) / (f32(b.x - a.x) * CELL);
  let gy = (lp(p.x, b.y) - lp(p.x, a.y)) / (f32(b.y - a.y) * CELL);
  let near = vec2f(gx.x, gy.x) * (0.016 * 0.016);
  let far = vec2f(gx.y, gy.y) * (0.05 * 0.05);
  let at = (vec2f(p) + 0.5) * CELL - R;
  let ch = length(at);
  var d = 0.35 * near - 0.45 * far;
  // цвет не слабеет: отрицательная радиальная часть гасится на 80 %
  let unit = at / (ch + 1e-6);
  let rad = dot(d, unit);
  if (rad < 0.0) { d -= unit * 0.8 * rad; }
  d *= smoothstep(0.008, 0.035, ch) * (1.0 - smoothstep(0.14, 0.22, ch));
  let size = length(d);
  d *= 0.022 * tanh(size / 0.022) / max(size, 1e-9);
  w[D + p.y * N + p.x] = d;
}
fn gauss1(i: i32) -> f32 { return exp(-f32(i * i) / 4.5); }     // σ 1,5 клетки
fn smoothed(at0: i32, p: vec2i, dir: vec2i) -> vec2f {
  var s = vec2f(0.0);
  var n = 0.0;
  for (var i = -5; i <= 5; i++) {
    let q = clamp(p + dir * i, vec2i(0), vec2i(N - 1));
    s += gauss1(i) * w[at0 + q.y * N + q.x];
    n += gauss1(i);
  }
  return s / n;
}
@compute @workgroup_size(8, 8) fn softX(@builtin(global_invocation_id) g: vec3u) { let p = vec2i(g.xy); w[T + p.y * N + p.x] = smoothed(D, p, vec2i(1, 0)); }
@compute @workgroup_size(8, 8) fn softY(@builtin(global_invocation_id) g: vec3u) { let p = vec2i(g.xy); w[D + p.y * N + p.x] = smoothed(T, p, vec2i(0, 1)); }

@compute @workgroup_size(1) fn mean() {
  var s = vec2f(0.0);
  for (var i = 0; i < N * N; i++) { s += w[D + i] * w[H + i].x; }
  w[MEAN] = s;
}
@compute @workgroup_size(8, 8) fn store(@builtin(global_invocation_id) g: vec3u) {
  let p = vec2i(g.xy);
  let i = p.y * N + p.x;
  // средний цвет фильма остаётся на месте
  let d = w[D + i] - w[MEAN] * smoothstep(0.008, 0.035, length((vec2f(p) + 0.5) * CELL - R));
  let kept = mix(w[KEEP + i], d, plan.alpha);
  w[KEEP + i] = kept;
  textureStore(field, p, vec4f(kept, 0.0, 1.0));
}
