//! CS_XPT: положения источников для лучей: ячейки 6×3, в каждой сумма w = e² и центр масс (взвешенный по e²)
@group(0) @binding(0) var xe: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> cells: array<atomic<u32>, 54>;
var<workgroup> wc: array<atomic<u32>, 54>;
@compute @workgroup_size(16, 16)
fn cs(@builtin(global_invocation_id) gid: vec3u, @builtin(local_invocation_index) li: u32) {
  if (li < 54u) { atomicStore(&wc[li], 0u); }
  workgroupBarrier();
  let sz = textureDimensions(xe);
  if (gid.x < sz.x && gid.y < sz.y) {
    let e = clamp(textureLoad(xe, vec2i(gid.xy), 0).a, 0.0, 1.0);
    if (e > 0.05) {
      let uvp = (vec2f(gid.xy) + 0.5) / vec2f(sz);
      let ci = min(u32(uvp.y * 3.0), 2u) * 6u + min(u32(uvp.x * 6.0), 5u);
      let ew = u32(e * e * 255.0 + 0.5);
      atomicAdd(&wc[ci * 3u], ew);
      atomicAdd(&wc[ci * 3u + 1u], ew * u32(uvp.x * 255.0));
      atomicAdd(&wc[ci * 3u + 2u], ew * u32(uvp.y * 255.0));
    }
  }
  workgroupBarrier();
  if (li < 54u) {
    let n = atomicLoad(&wc[li]);
    if (n > 0u) { atomicAdd(&cells[li], n); }
  }
}
