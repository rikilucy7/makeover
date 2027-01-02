//! CS_BARS: где в кадре вшитые чёрные полосы: сетка 160×90 точек прямо из видео (разбор буфера: bars.js)
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var<uniform> thr: vec4f;        // x = порог «не полоса»
// 0 максимум Y · 1 максимум (1 − Y), то есть самая тёмная точка · 2 строки · 92 столбцы: сколько точек ярче порога
@group(0) @binding(3) var<storage, read_write> o: array<atomic<u32>, 252>;
@compute @workgroup_size(8, 8)
fn cs(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= 160u || g.y >= 90u) { return; }
  let c = clamp(textureSampleBaseClampToEdge(src, samp, (vec2f(g.xy) + 0.5) / vec2f(160.0, 90.0)).rgb, vec3f(0.0), vec3f(1.0));
  let y = luma(c);
  atomicMax(&o[0], u32(y * 4096.0));
  atomicMax(&o[1], u32((1.0 - y) * 4096.0));
  if (y > thr.x) {
    atomicAdd(&o[2u + g.y], 1u);
    atomicAdd(&o[92u + g.x], 1u);
  }
}
