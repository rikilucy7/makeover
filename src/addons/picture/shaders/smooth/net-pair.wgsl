//! CS пары для нейросети: вход сети из двух кадров очереди, решение пары (повтор, склейка) и поток с маской в текстуры
// Размеры приходят заголовком: W, H (картинка пары), PW, PH (дополненные краем до кратных 64), N (отсчётов на сторону точки), T (f16 или f32),
// GW, GH, GN (яркостный вход RIFE-Next: свой размер, кадр растянут на него), MOVE и FAST (сдвиги «точка сдвинулась» и «быстро», в точках пары)
const SIZE = vec2u(W, H);
const AREA = W * H;
const REPEAT = 0.15;          // средняя разница кадров в уровнях 0–255 ниже этой: тот же кадр
const CUT_DIFF = 33.0;        // склейка: кадры разные, и даже сдвинутые сетью не сходятся (1 % худших точек)
const CUT_ERR = 115.0;
const FIXED = 8.0;            // дробные доли уровня в целых суммах
const CELL = 8u;              // сомнение сети считается по блокам CELL×CELL точек: один блок на рабочую группу
const DOUBT_FROM = 10.0;      // расхождение сдвинутых кадров, взвешенное их смешением: с этого сомневаемся,
const DOUBT_FULL = 20.0;      // с этого полностью
const WIDEN = 3;              // сомнение расширяется на столько блоков в каждую сторону
const SPREAD = 4;             // и смягчается по стольким же, чтобы не было края
const CW = (W + CELL - 1u) / CELL;
const CH = (H + CELL - 1u) / CELL;
const CELLS = CW * CH;

@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tA: texture_2d<f32>;
@group(0) @binding(2) var tB: texture_2d<f32>;
@group(0) @binding(3) var<storage, read_write> img: array<vec4<T>>;
@group(0) @binding(4) var<storage, read_write> acc: array<atomic<u32>, 259>;      // [0] сумма разниц кадров, дальше гистограмма расхождения, [257] сдвинувшиеся точки, [258] быстрые
@group(0) @binding(5) var<storage, read> grids: array<u32>;
@group(0) @binding(6) var<storage, read_write> ind: array<u32>;
@group(0) @binding(7) var<storage, read> flw: array<vec4f>;
@group(0) @binding(8) var<storage, read> mf: array<vec4<T>>;
@group(0) @binding(9) var oF: texture_storage_2d<rgba16float, write>;
@group(0) @binding(10) var oM: texture_storage_2d<rgba16float, write>;
@group(0) @binding(11) var<storage, read_write> err: array<f32>;
@group(0) @binding(12) var<storage, read_write> verdict: array<u32, 4>;        // [0] 0 = движение, 1 = повтор, 2 = склейка; [1] разница; [2] быстрых точек из 1000; [3] сдвинувшихся
@group(0) @binding(13) var<storage, read_write> cell: array<f32>;              // четыре слоя по CELLS: среднее блока, порог, расширенное, смягчённое
@group(0) @binding(14) var<storage, read_write> gray: array<vec4<T>>;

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

// яркость кадра для RIFE-Next: кадр растянут на GW×GH, GN×GN выборок по пятну точки
fn luma(t: texture_2d<f32>, p: vec2u) -> vec4<T> {
  var s = 0.0;
  for (var j = 0u; j < GN; j++) {
    for (var i = 0u; i < GN; i++) {
      s += dot(textureSampleLevel(t, samp, (vec2f(p) + (vec2f(f32(i), f32(j)) + 0.5) / f32(GN)) / vec2f(vec2u(GW, GH)), 0.0).rgb, vec3f(0.2126, 0.7152, 0.0722));
    }
  }
  return vec4<T>(vec4f(s / f32(GN * GN), 0.0, 0.0, 0.0));
}
@compute @workgroup_size(8, 8) fn grays(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= GW || g.y >= GH) { return; }
  let q = g.y * GW + g.x;
  gray[q] = luma(tA, g.xy);
  gray[q + GW * GH] = luma(tB, g.xy);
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

// сомнение: где сдвинутые A и B расходятся, а маска их смешивает, там две позы друг на друге. Заслонения не в счёт: там маска уверена
@compute @workgroup_size(8, 8) fn cells(@builtin(workgroup_id) w: vec3u, @builtin(global_invocation_id) g: vec3u, @builtin(local_invocation_index) li: u32) {
  let p = min(g.xy, SIZE - 1u);
  let m = 1.0 / (1.0 + exp(-f32(mf[(p.y * PW + p.x) * 3u].x)));
  part[li] = err[p.y * W + p.x] * 4.0 * m * (1.0 - m);
  workgroupBarrier();
  if (li != 0u) { return; }
  var s = 0.0;
  for (var i = 0; i < 64; i++) { s += part[i]; }
  cell[w.y * CW + w.x] = s / 64.0;
}
fn cellAt(layer: u32, p: vec2i) -> f32 {
  let c = vec2u(clamp(p, vec2i(0), vec2i(vec2u(CW, CH)) - 1));
  return cell[layer * CELLS + c.y * CW + c.x];
}
// дальше по точке на блок
@compute @workgroup_size(8, 8) fn doubt(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= CW || g.y >= CH) { return; }
  var s = 0.0;
  for (var j = -1; j <= 1; j++) {
    for (var i = -1; i <= 1; i++) { s += cellAt(0u, vec2i(g.xy) + vec2i(i, j)); }
  }
  cell[CELLS + g.y * CW + g.x] = clamp((s / 9.0 - DOUBT_FROM) / (DOUBT_FULL - DOUBT_FROM), 0.0, 1.0);
}
@compute @workgroup_size(8, 8) fn widen(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= CW || g.y >= CH) { return; }
  var m = 0.0;
  for (var j = -WIDEN; j <= WIDEN; j++) {
    for (var i = -WIDEN; i <= WIDEN; i++) { m = max(m, cellAt(1u, vec2i(g.xy) + vec2i(i, j))); }
  }
  cell[2u * CELLS + g.y * CW + g.x] = m;
}
@compute @workgroup_size(8, 8) fn spread(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= CW || g.y >= CH) { return; }
  var s = 0.0;
  for (var j = -SPREAD; j <= SPREAD; j++) {
    for (var i = -SPREAD; i <= SPREAD; i++) { s += cellAt(2u, vec2i(g.xy) + vec2i(i, j)); }
  }
  cell[3u * CELLS + g.y * CW + g.x] = s / f32((2 * SPREAD + 1) * (2 * SPREAD + 1));
}
// сомнение в точке сети: плавно между центрами блоков
fn hold(p: vec2u) -> f32 {
  let c = (vec2f(p) + 0.5) / f32(CELL) - 0.5;
  let f = fract(c);
  let i = vec2i(floor(c));
  return mix(mix(cellAt(3u, i), cellAt(3u, i + vec2i(1, 0)), f.x), mix(cellAt(3u, i + vec2i(0, 1)), cellAt(3u, i + 1), f.x), f.y);
}

@compute @workgroup_size(8, 8) fn output(@builtin(global_invocation_id) g: vec3u) {
  if (any(g.xy >= SIZE)) { return; }
  let q = g.y * PW + g.x;
  textureStore(oF, g.xy, flw[q] / vec4f(vec2f(SIZE), vec2f(SIZE)));      // поток в долях кадра
  textureStore(oM, g.xy, vec4f(1.0 / (1.0 + exp(-f32(mf[q * 3u].x))), hold(g.xy), 0.0, 1.0));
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
  let f = flw[g.y * PW + g.x];
  let d = length(f.zw - f.xy);
  if (d > MOVE) { atomicAdd(&acc[257], 1u); }
  if (d > FAST) { atomicAdd(&acc[258], 1u); }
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
  verdict[2] = atomicLoad(&acc[258]) * 1000u / AREA;
  verdict[3] = atomicLoad(&acc[257]) * 1000u / AREA;
  if (bitcast<f32>(verdict[1]) >= CUT_DIFF && e >= CUT_ERR) { verdict[0] = 2u; }
}
