//! CS пары для нейросети: вход сети из двух кадров очереди, решение пары (повтор, склейка) и поток с маской в текстуры
// Размеры сети приходят заголовком: W, H (картинка), PW, PH (дополненные краем до кратных 64), N (отсчётов на сторону точки), T (f16 или f32)
const SIZE = vec2u(W, H);
const AREA = W * H;
const REPEAT = 0.15;          // средняя разница кадров в уровнях 0–255 ниже этой: тот же кадр
const CUT_DIFF = 33.0;        // склейка: кадры разные, и даже сдвинутые сетью не сходятся (1 % худших точек)
const CUT_ERR = 115.0;
const FIXED = 8.0;            // дробные доли уровня в целых суммах

@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tA: texture_2d<f32>;
@group(0) @binding(2) var tB: texture_2d<f32>;
@group(0) @binding(3) var<storage, read_write> img: array<vec4<T>>;
@group(0) @binding(4) var<storage, read_write> acc: array<atomic<u32>, 257>;      // [0] сумма разниц кадров, дальше гистограмма расхождения
@group(0) @binding(5) var<storage, read> grids: array<u32>;
@group(0) @binding(6) var<storage, read_write> ind: array<u32>;
@group(0) @binding(7) var<storage, read> flw: array<vec4f>;
@group(0) @binding(8) var<storage, read> mf: array<vec4f>;
@group(0) @binding(9) var oF: texture_storage_2d<rgba16float, write>;
@group(0) @binding(10) var oM: texture_storage_2d<rgba16float, write>;
@group(0) @binding(11) var<storage, read_write> err: array<f32>;
@group(0) @binding(12) var<storage, read_write> verdict: array<u32, 4>;        // [0] 0 = движение, 1 = повтор, 2 = склейка; [1] разница; [2] расхождение

// точка сети из кадра: N×N выборок по своему пятну
fn reduce(t: texture_2d<f32>, p: vec2u) -> vec4<T> {
  var c = vec3f(0.0);
  for (var j = 0u; j < N; j++) {
    for (var i = 0u; i < N; i++) {
      c += textureSampleLevel(t, samp, (vec2f(p) + (vec2f(f32(i), f32(j)) + 0.5) / f32(N)) / vec2f(SIZE), 0.0).rgb;
    }
  }
  return vec4<T>(vec4f(c / f32(N * N), 1.0));
}
@compute @workgroup_size(8, 8) fn input(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= PW || g.y >= PH) { return; }
  let p = min(g.xy, SIZE - 1u);
  let q = g.y * PW + g.x;
  img[q] = reduce(tA, p);
  img[q + PW * PH] = reduce(tB, p);
}

fn levels(a: vec3f, b: vec3f) -> f32 { return dot(abs(a - b), vec3f(85.0)); }     // среднее по каналам × 255
var<workgroup> part: array<f32, 64>;
@compute @workgroup_size(8, 8) fn diff(@builtin(global_invocation_id) g: vec3u, @builtin(local_invocation_index) li: u32) {
  var d = 0.0;
  if (all(g.xy < SIZE)) {
    let q = g.y * PW + g.x;
    d = levels(vec4f(img[q]).rgb, vec4f(img[q + PW * PH]).rgb);
  }
  part[li] = d;
  workgroupBarrier();
  if (li != 0u) { return; }
  var s = 0.0;
  for (var i = 0; i < 64; i++) { s += part[i]; }
  atomicAdd(&acc[0], u32(s * FIXED + 0.5));
}
// повтор: сеть не считается (все её проходы получают пустую сетку)
@compute @workgroup_size(1) fn gate() {
  let d = f32(atomicLoad(&acc[0])) / FIXED / f32(AREA);
  let same = d < REPEAT;
  verdict[0] = select(0u, 1u, same);
  verdict[1] = bitcast<u32>(d);
  verdict[2] = 0u;
  for (var i = 0u; i < arrayLength(&grids); i++) { ind[i] = select(grids[i], 0u, same); }
}

@compute @workgroup_size(8, 8) fn output(@builtin(global_invocation_id) g: vec3u) {
  if (any(g.xy >= SIZE)) { return; }
  let q = g.y * PW + g.x;
  textureStore(oF, g.xy, flw[q] / vec4f(vec2f(SIZE), vec2f(SIZE)));      // поток в долях кадра
  textureStore(oM, g.xy, vec4f(1.0 / (1.0 + exp(-mf[q * 3u].x)), 0.0, 0.0, 1.0));
}

// расхождение кадров, сдвинутых потоком в середину пары
fn at(fr: u32, p: vec2f) -> vec3f {
  let c = clamp(p, vec2f(0.0), vec2f(SIZE - 1u));
  let a = vec2u(c);
  let b = min(a + 1u, SIZE - 1u);
  let f = c - vec2f(a);
  let o = fr * PW * PH;
  let top = mix(vec4f(img[o + a.y * PW + a.x]), vec4f(img[o + a.y * PW + b.x]), f.x);
  let bot = mix(vec4f(img[o + b.y * PW + a.x]), vec4f(img[o + b.y * PW + b.x]), f.x);
  return mix(top, bot, f.y).rgb;
}
@compute @workgroup_size(8, 8) fn warped(@builtin(global_invocation_id) g: vec3u) {
  if (any(g.xy >= SIZE)) { return; }
  let f = flw[g.y * PW + g.x];
  err[g.y * W + g.x] = levels(at(0u, vec2f(g.xy) + f.xy), at(1u, vec2f(g.xy) + f.zw));
}
@compute @workgroup_size(8, 8) fn hist(@builtin(global_invocation_id) g: vec3u) {
  if (any(g.xy >= SIZE)) { return; }
  var s = 0.0;
  for (var j = -1; j <= 1; j++) {
    for (var i = -1; i <= 1; i++) {
      let p = vec2u(clamp(vec2i(g.xy) + vec2i(i, j), vec2i(0), vec2i(SIZE) - 1));
      s += err[p.y * W + p.x];
    }
  }
  atomicAdd(&acc[1u + min(u32(s / 9.0), 255u)], 1u);
}
@compute @workgroup_size(1) fn decide() {
  let need = max(AREA / 100u, 1u);
  var got = 0u;
  var sum = 0.0;
  for (var b = 255; b >= 0 && got < need; b--) {
    let n = min(atomicLoad(&acc[1 + b]), need - got);
    got += n;
    sum += f32(n) * (f32(b) + 0.5);
  }
  let e = sum / f32(need);
  verdict[2] = bitcast<u32>(e);
  if (bitcast<f32>(verdict[1]) >= CUT_DIFF && e >= CUT_ERR) { verdict[0] = 2u; }
}
