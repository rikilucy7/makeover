//! CS_FCONF: насколько верить потоку пары, по ячейкам: годен ли вектор от A и от B (сходится ли туда и обратно) и гладкая сила сдвига
struct CU { a: vec4f };      // a: шаг ячеек, чистота
@group(0) @binding(0) var fab: texture_2d<f32>;
@group(0) @binding(1) var fba: texture_2d<f32>;
@group(0) @binding(2) var<uniform> cu: CU;
@group(0) @binding(3) var outT: texture_storage_2d<rgba16float, write>;
fn valid(p: vec2i, d: vec2i, f: texture_2d<f32>, b: texture_2d<f32>) -> f32 {
  let c = clamp(p, vec2i(0), d - vec2i(1));
  let v = textureLoad(f, c, 0);
  let stride = cu.a.x;
  let there = clamp(vec2i(floor((vec2f(c) * stride + vec2f(stride * 0.5) + v.xy) / stride)), vec2i(0), d - vec2i(1));
  let e = length(v.xy + textureLoad(b, there, 0).xy);
  let t = 1.0 + 0.1 * length(v.xy);
  let k = cu.a.y;
  // и остаток патча: вектор может сходиться сам с собой и всё равно показывать не туда
  return (1.0 - smoothstep(t * (1.0 - 0.4 * k), 3.0 * t, e)) * (1.0 - smoothstep(0.06 - 0.03 * k, 0.16 - 0.06 * k, v.z));
}
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let d = vec2i(textureDimensions(fab));
  if (i32(g.x) >= d.x || i32(g.y) >= d.y) { return; }
  let p = vec2i(g.xy);
  var sum = 0.0;
  var n = 0.0;
  for (var j = -2; j <= 2; j++) {
    for (var i = -2; i <= 2; i++) {
      let o = p + vec2i(i, j);
      let wt = f32((3 - abs(i)) * (3 - abs(j)));
      sum += wt * max(valid(o, d, fab, fba), valid(o, d, fba, fab));
      n += wt;
    }
  }
  textureStore(outT, p, vec4f(valid(p, d, fab, fba), valid(p, d, fba, fab), smoothstep(0.25, 0.75, sum / n), 1.0));
}
