//! CS_HISTA: свет атмосферы: по гистограмме тёмного канала (256 бинов) + суммы RGB в каждом бине для D >= 1/8 буфер: [0..255] число пикселей, [256..511] ΣR, [512..767] ΣG,…
@group(0) @binding(0) var dA: texture_2d<f32>;
@group(0) @binding(1) var dC: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> acc: array<atomic<u32>, 1024>;
var<workgroup> lc: array<atomic<u32>, 1024>;
@compute @workgroup_size(16, 16)
fn cs(@builtin(global_invocation_id) gid: vec3u, @builtin(local_invocation_index) li: u32) {
  for (var k = 0u; k < 4u; k++) { atomicStore(&lc[li + k * 256u], 0u); }
  workgroupBarrier();
  let sz = textureDimensions(dC);
  if (gid.x < sz.x && gid.y < sz.y) {
    let d = clamp(textureLoad(dC, vec2i(gid.xy), 0).b, 0.0, 0.9999);
    let bin = u32(d * 256.0);
    atomicAdd(&lc[bin], 1u);
    if (bin >= 32u) {
      let c = clamp(textureLoad(dA, vec2i(gid.xy), 0).rgb, vec3f(0.0), vec3f(1.0)) * 255.0 + vec3f(0.5);
      atomicAdd(&lc[256u + bin], u32(c.r));
      atomicAdd(&lc[512u + bin], u32(c.g));
      atomicAdd(&lc[768u + bin], u32(c.b));
    }
  }
  workgroupBarrier();
  for (var k = 0u; k < 4u; k++) {
    let n = atomicLoad(&lc[li + k * 256u]);
    if (n > 0u) { atomicAdd(&acc[li + k * 256u], n); }
  }
}
