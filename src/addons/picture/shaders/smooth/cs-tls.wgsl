//! CS_TLS: карта трудности по тайлам: среднее по 16×16 отсчётам карты 1/4 кадра (тайл 64 px)
@group(0) @binding(0) var cm: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> sc: array<f32>;
@group(0) @binding(2) var<uniform> su: vec4<u32>;
var<workgroup> ws: array<f32, 256>;
var<workgroup> wn: array<f32, 256>;
@compute @workgroup_size(16, 16, 1)
fn cs(@builtin(local_invocation_index) li: u32, @builtin(local_invocation_id) lid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {
  let d = vec2<u32>(textureDimensions(cm));
  let p = wid.xy * 16u + lid.xy;
  var v = 0.0;
  var c = 0.0;
  if (p.x < d.x && p.y < d.y) { v = textureLoad(cm, vec2<i32>(p), 0).x; c = 1.0; }
  ws[li] = v;
  wn[li] = c;
  workgroupBarrier();
  for (var s = 128u; s > 0u; s = s >> 1u) {
    if (li < s) { ws[li] = ws[li] + ws[li + s]; wn[li] = wn[li] + wn[li + s]; }
    workgroupBarrier();
  }
  if (li == 0u) { sc[wid.y * su.x + wid.x] = ws[0] / max(wn[0], 1.0); }
}
