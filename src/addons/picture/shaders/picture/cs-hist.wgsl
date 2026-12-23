//! CS_HIST: Гистограмма яркости по центру кадра (без полос сверху/снизу) (${…} подставляет JS)
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> hist: array<atomic<u32>, ${HIST_BINS}>;
var<workgroup> lh: array<atomic<u32>, ${HIST_BINS}>;
@compute @workgroup_size(16, 16)
fn cs(@builtin(global_invocation_id) gid: vec3u, @builtin(local_invocation_index) li: u32) {
  atomicStore(&lh[li], 0u);
  workgroupBarrier();
  let sz = textureDimensions(tex);
  let x0 = sz.x / 20u;
  let y0 = sz.y * 3u / 20u;
  if (gid.x >= x0 && gid.x < sz.x - x0 && gid.y >= y0 && gid.y < sz.y - y0) {
    let v = textureLoad(tex, vec2i(gid.xy), 0).r;
    atomicAdd(&lh[min(u32(clamp(v, 0.0, 1.0) * ${HIST_BINS}.0), ${HIST_BINS - 1}u)], 1u);
  }
  workgroupBarrier();
  let n = atomicLoad(&lh[li]);
  if (n > 0u) { atomicAdd(&hist[li], n); }
}
