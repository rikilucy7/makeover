//! CS_ASTAT: статистика кадра для «Авто»: сетка 160×90 точек прямо из видео (разбор буфера: pilotStats в auto.js)
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
struct Box { all: vec4u, inner: vec4u, thr: vec4f };      // рамка без чёрных полос и она же без полей (x0, y0, x1, y1 в точках сетки); thr.x = порог «не полоса»
@group(0) @binding(2) var<uniform> box: Box;
// 0..255 гистограмма Y · 256 вес · 257 цветность · 258 a · 259 b · 260 a²+b² · 261 максимум Y · 262 суммы Y по клеткам 16×9 · 406 точек в клетке · 550 строки · 640 столбцы
@group(0) @binding(3) var<storage, read_write> o: array<atomic<u32>, 808>;   // 800 кожа · 801 зелень · 802 огонь · 803, 804 b в тенях и точек · 805, 806 то же в светах · 807 насыщенные
fn add(i: u32, v: f32) { atomicAdd(&o[i], bitcast<u32>(i32(round(v * 65536.0)))); }
@compute @workgroup_size(8, 8)
fn cs(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= 160u || g.y >= 90u) { return; }
  let c = clamp(textureSampleBaseClampToEdge(src, samp, (vec2f(g.xy) + 0.5) / vec2f(160.0, 90.0)).rgb, vec3f(0.0), vec3f(1.0));
  let y = luma(c);
  atomicMax(&o[261], u32(y * 4096.0));
  if (y > box.thr.x) {
    atomicAdd(&o[550u + g.y], 1u);
    atomicAdd(&o[640u + g.x], 1u);
  }
  let a = box.all;
  if (all(g.xy >= a.xy) && all(g.xy < a.zw)) {
    let q = (g.xy - a.xy) * vec2u(16u, 9u) / (a.zw - a.xy);
    atomicAdd(&o[262u + q.y * 16u + q.x], u32(y * 4096.0 + 0.5));
    atomicAdd(&o[406u + q.y * 16u + q.x], 1u);
  }
  let b = box.inner;
  if (all(g.xy >= b.xy) && all(g.xy < b.zw)) {
    atomicAdd(&o[min(u32(y * 256.0), 255u)], 1u);
    let lab = oklab(toLin(c));
    let w = smoothstep(0.12, 0.25, lab.x);       // почти чёрное цвета не имеет
    add(256u, w);
    add(257u, w * length(lab.yz));
    add(258u, w * lab.y);
    add(259u, w * lab.z);
    add(260u, w * dot(lab.yz, lab.yz));
    let ch = length(lab.yz);
    let hue = atan2(lab.z, lab.y);
    if (ch > 0.03 && ch < 0.17 && hue > 0.35 && hue < 1.3 && lab.x > 0.3 && lab.x < 0.9) { atomicAdd(&o[800], 1u); }
    if (ch > 0.04 && hue > 1.75 && hue < 2.75) { atomicAdd(&o[801], 1u); }
    if (c.r > 0.75 && ch > 0.1 && hue > 0.3 && hue < 1.7) { atomicAdd(&o[802], 1u); }
    if (lab.x > 0.12 && lab.x < 0.45) { add(803u, lab.z); atomicAdd(&o[804], 1u); }
    if (lab.x > 0.65) { add(805u, lab.z); atomicAdd(&o[806], 1u); }
    if (ch > 0.11) { atomicAdd(&o[807], 1u); }
  }
}
