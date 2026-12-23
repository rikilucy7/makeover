//! CS_HCUT: склейка: сколько блоков заметно изменилось; заодно крупный рисунок кадра (средняя по клетке 16×16 блоков) в кольцо
struct R { stride: u32, head: u32, back: u32, adv: u32, slots: u32, hard: u32, inv: f32, pa: u32 };
@group(0) @binding(0) var cur: texture_2d<f32>;
@group(0) @binding(1) var prv: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> cc: array<atomic<u32>, 4>;
@group(0) @binding(3) var<storage, read_write> ring: array<f32>;
@group(0) @binding(4) var<uniform> r: R;
var<workgroup> wa: atomic<u32>;
var<workgroup> wm: atomic<u32>;
var<workgroup> wn: atomic<u32>;
@compute @workgroup_size(16, 16)
fn cs(@builtin(global_invocation_id) gid: vec3u, @builtin(local_invocation_index) li: u32, @builtin(workgroup_id) wid: vec3u, @builtin(num_workgroups) nw: vec3u) {
  if (li == 0u) { atomicStore(&wa, 0u); atomicStore(&wm, 0u); atomicStore(&wn, 0u); }
  workgroupBarrier();
  let sz = textureDimensions(cur);
  if (gid.x < sz.x && gid.y < sz.y) {
    let y = textureLoad(cur, vec2i(gid.xy), 0).r;
    let d = abs(y - textureLoad(prv, vec2i(gid.xy), 0).g);
    atomicAdd(&wa, u32(smoothstep(0.04, 0.15, d) * 255.0 + 0.5));
    atomicAdd(&wm, u32(clamp(y, 0.0, 1.0) * 4095.0 + 0.5));
    atomicAdd(&wn, 1u);
  }
  workgroupBarrier();
  if (li == 0u) {
    atomicAdd(&cc[0], atomicLoad(&wa));
    ring[4u + r.head * r.stride + wid.y * nw.x + wid.x] = f32(atomicLoad(&wm)) / (4095.0 * f32(max(1u, atomicLoad(&wn))));
  }
}
