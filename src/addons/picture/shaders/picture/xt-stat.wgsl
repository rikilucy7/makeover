//! «Экстра»: числа плана по сетке 128×72 точек кадра (без краёв и полос): цвет a, b (среднее и разброс) и медиана яркости.
//! Считается в той же отправке, что и кадр: на склейке новые числа действуют с первого же кадра
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var<uniform> xu: vec4f;                        // x = сколько мс видео прошло (0 = тот же кадр)
@group(0) @binding(3) var<storage, read_write> acc: array<atomic<i32>, 68>;   // Σa, Σb, Σa², Σb², гистограмма яркости на 64
// sv: [0..3] сглаженные μa μb σa σb, [4] сглаженная медиана, [5] замеров в плане, [6..9] этот кадр μ σ, [16..79] его гистограмма
@group(0) @binding(4) var<storage, read_write> sv: array<f32, 80>;

const N = 9216.0;

@compute @workgroup_size(8, 8) fn sum(@builtin(global_invocation_id) g: vec3u) {
  let uv = (vec2f(g.xy) + 0.5) / vec2f(128.0, 72.0) * vec2f(0.96, 0.76) + vec2f(0.02, 0.12);
  let c = clamp(textureSampleBaseClampToEdge(src, samp, uv).rgb, vec3f(0.0), vec3f(1.0));
  let lab = oklab(toLin(c));
  atomicAdd(&acc[0], i32(round(lab.y * 10000.0)));
  atomicAdd(&acc[1], i32(round(lab.z * 10000.0)));
  atomicAdd(&acc[2], i32(round(lab.y * lab.y * 100000.0)));
  atomicAdd(&acc[3], i32(round(lab.z * lab.z * 100000.0)));
  atomicAdd(&acc[4u + min(63u, u32(luma(c) * 64.0))], 1);
}

@compute @workgroup_size(1) fn end() {
  let mu = vec2f(f32(atomicLoad(&acc[0])), f32(atomicLoad(&acc[1]))) / (10000.0 * N);
  let m2 = vec2f(f32(atomicLoad(&acc[2])), f32(atomicLoad(&acc[3]))) / (100000.0 * N);
  let sd = sqrt(max(m2 - mu * mu, vec2f(0.0)));
  var seen = 0.0;
  var med = -1.0;
  var diff = 0.0;
  for (var i = 0u; i < 64u; i++) {
    let n = f32(atomicLoad(&acc[4u + i]));
    if (med < 0.0 && seen + n >= N * 0.5) { med = (f32(i) + (N * 0.5 - seen) / max(n, 1.0)) / 64.0; }
    seen += n;
    diff += abs(n / N - sv[16u + i]);
    sv[16u + i] = n / N;
  }
  let now = vec4f(mu, sd);
  let cut = sv[5] <= 0.0 || diff > 0.6 || abs(mu.x - sv[6]) + abs(mu.y - sv[7]) > 0.03;
  for (var i = 0u; i < 4u; i++) { sv[6u + i] = now[i]; }
  if (cut) {
    for (var i = 0u; i < 4u; i++) { sv[i] = now[i]; }
    sv[4] = med;
    sv[5] = 1.0;
  } else if (xu.x > 0.0) {
    let first = 1.0 / (sv[5] + 1.0);                    // в начале плана простое среднее, дальше плавно
    let kc = max(first, 1.0 - exp(-xu.x / 2000.0));     // цвет: медленно, «на план»
    let km = max(first, 1.0 - exp(-xu.x / 500.0));
    for (var i = 0u; i < 4u; i++) { sv[i] += (now[i] - sv[i]) * kc; }
    sv[4] += (med - sv[4]) * km;
    sv[5] += 1.0;
  }
}
