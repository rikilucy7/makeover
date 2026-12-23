//! CS_HPK: «пик»: максимум усиления по блокам и число поднятых блоков (для строки состояния)
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var hmap: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> pk: array<atomic<u32>, 4>;
var<workgroup> wm: atomic<u32>;
var<workgroup> wc: atomic<u32>;
var<workgroup> wf: atomic<u32>;
var<workgroup> wt: atomic<u32>;
@compute @workgroup_size(16, 16)
fn cs(@builtin(global_invocation_id) gid: vec3u, @builtin(local_invocation_index) li: u32) {
  if (li == 0u) { atomicStore(&wm, 0u); atomicStore(&wc, 0u); atomicStore(&wf, 0u); atomicStore(&wt, 0u); }
  workgroupBarrier();
  let sz = textureDimensions(tex);
  if (gid.x < sz.x && gid.y < sz.y) {
    let g = textureLoad(tex, vec2i(gid.xy), 0).a;
    atomicMax(&wm, u32(clamp(g, 0.0, 16.0) * 1000.0));
    if (g > 1.1) { atomicAdd(&wc, 1u); }
    let hv = textureLoad(hmap, vec2i(gid.xy), 0);
    if (hv.a > 0.2) { atomicAdd(&wf, 1u); }   // блоки «огня» (по карте, до ослабления по площади)
    if (hv.b > 0.2) { atomicAdd(&wt, 1u); }   // блоки «вспышки»
  }
  workgroupBarrier();
  if (li == 0u) { atomicMax(&pk[0], atomicLoad(&wm)); atomicAdd(&pk[1], atomicLoad(&wc)); atomicAdd(&pk[2], atomicLoad(&wf)); atomicAdd(&pk[3], atomicLoad(&wt)); }
}
