//! «Авто»: числа плана по сетке анализа, на видеокарте в той же отправке, что и кадр: на склейке действуют с первого кадра
@group(0) @binding(0) var<uniform> lk: LK;
@group(0) @binding(1) var anaT: texture_2d<f32>;
@group(0) @binding(2) var mixT: texture_2d<f32>;
@group(0) @binding(3) var mapT: texture_2d<f32>;
@group(0) @binding(4) var<storage, read_write> plan: Plan;
// [0..511] гистограмма яркости в стопах · 512 точек в ядрах источников · 513.. мелкая деталь клеток 8×8: 9 ступеней света по 128 ступеней силы
@group(0) @binding(5) var<storage, read_write> acc: array<atomic<u32>, 1665>;
const LOW: f32 = -8.965784;              // log2(EPS)
const STEP: f32 = 8.965784 / 512.0;

fn inside(g: vec2u, dim: vec2u) -> bool {
  let u = (vec2f(g) + 0.5) / vec2f(dim);
  return all(u >= lk.box.xy) && all(u <= lk.box.zw);
}

@compute @workgroup_size(8, 8) fn gather(@builtin(global_invocation_id) g: vec3u) {
  let dim = textureDimensions(anaT);
  if (any(g.xy >= dim) || !inside(g.xy, dim)) { return; }
  let p = vec2i(g.xy);
  let m = textureLoad(anaT, p, 0).r;
  atomicAdd(&acc[min(u32(max(m - LOW, 0.0) / STEP), 511u)], 1u);
  if (textureLoad(mapT, p, 0).a > 0.3) { atomicAdd(&acc[512], 1u); }
  if ((g.x & 1u) == 0u && (g.y & 1u) == 0u) {
    let top = vec2i(dim) - 1;
    var t = 0.0;
    var x = 0.0;
    for (var i = 0; i < 4; i++) {
      let q = min(p + vec2i(i & 1, i >> 1), top);
      t += textureLoad(mixT, q, 0).r;
      x += textureLoad(anaT, q, 0).r;
    }
    let bin = u32(clamp(floor(x * 0.25 + 9.0), 0.0, 8.0));
    let s = u32(clamp((0.5 * log2(t * 0.25 + 1e-12) + 10.0) / 14.0 * 128.0, 0.0, 127.0));
    atomicAdd(&acc[513u + bin * 128u + s], 1u);
  }
}

var<private> h: array<f32, 512>;

// значение, ниже которого лежит доля q
fn quantile(q: f32, n: f32) -> f32 {
  var seen = 0.0;
  let goal = q * n;
  for (var i = 0; i < 512; i++) {
    if (seen + h[i] >= goal && h[i] > 0.0) { return LOW + (f32(i) + (goal - seen) / h[i]) * STEP; }
    seen += h[i];
  }
  return 0.0;
}
// в один поток на видеокарте долго, поэтому два прохода: опора и света, затем шум
@compute @workgroup_size(1) fn head() {
  var n = 0.0;
  for (var i = 0; i < 512; i++) {
    h[i] = f32(atomicLoad(&acc[i]));
    n += h[i];
  }
  if (n < 100.0) { plan.alpha = 0.0; return; }
  var diff = 0.0;
  for (var i = 0; i < 64; i++) {
    var s = 0.0;
    for (var j = 0; j < 8; j++) { s += h[i * 8 + j]; }
    diff += abs(s / n - plan.hist[i]);
    plan.hist[i] = s / n;
  }
  let cut = lk.k.z > 0.0 || plan.age <= 0.0 || diff > 0.6;
  var al = 0.0;
  if (cut) {
    al = 1.0;
    plan.age = 1.0;
  } else if (lk.k.y > 0.0) {
    al = max(1.0 / (plan.age + 1.0), 1.0 - exp(-lk.k.y / 1000.0));     // в начале плана простое среднее, дальше около секунды
    plan.age += 1.0;
  }
  plan.alpha = al;

  let piv = clamp(quantile(0.5, n), -5.5, -2.0);
  let top = max(quantile(0.995, n), piv + 1.5);
  plan.piv = mix(plan.piv, piv, al);
  plan.top = mix(plan.top, top, al);
}

@compute @workgroup_size(1) fn finish() {
  var n = 0.0;
  for (var i = 0u; i < 512u; i++) { n += f32(atomicLoad(&acc[i])); }
  if (n < 100.0) { return; }
  let al = plan.alpha;

  let area = f32(atomicLoad(&acc[512])) / n;
  plan.res = mix(plan.res, smoothstep(0.0005, 0.004, area) * (1.0 - smoothstep(0.06, 0.2, area)), al);

  // шум по ступеням света: тихая четверть клеток; пустые ступени берут у соседних
  var val: array<f32, 9>;
  var have: array<bool, 9>;
  for (var b = 0u; b < 9u; b++) {
    var c = 0.0;
    for (var s = 0u; s < 128u; s++) { c += f32(atomicLoad(&acc[513u + b * 128u + s])); }
    have[b] = c > 40.0;
    var seen = 0.0;
    for (var s = 0u; s < 128u && have[b]; s++) {
      let m = f32(atomicLoad(&acc[513u + b * 128u + s]));
      if (seen + m >= c * 0.25 && m > 0.0) {
        val[b] = exp2((f32(s) + (c * 0.25 - seen) / m) / 128.0 * 14.0 - 10.0);
        break;
      }
      seen += m;
    }
  }
  for (var b = 0; b < 9; b++) {
    var l = b;
    while (l >= 0 && !have[l]) { l--; }
    var r = b;
    while (r < 9 && !have[r]) { r++; }
    var v = 0.0;
    if (l >= 0 && r < 9) { v = mix(val[l], val[r], f32(b - l) / f32(max(r - l, 1))); }
    else if (l >= 0) { v = val[l]; }
    else if (r < 9) { v = val[r]; }
    val[b] = v;                          // пустые ступени при заполнении не читаются, поэтому можно на месте
  }
  // у чёрного оценка занижена: шум ступени не ниже 0,7 шума соседней светлой
  for (var b = 0; b < 9; b++) { plan.noise[b] = mix(plan.noise[b], max(val[b], 0.7 * val[min(b + 1, 8)]), al); }
}
