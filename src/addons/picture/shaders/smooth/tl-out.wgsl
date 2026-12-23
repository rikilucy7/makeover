//! tlESrc: выход сети: поток (в A и в B) и маска (сигмоида) внутренней области блока в слой атласа (${…} подставляет JS)
@group(0) @binding(0) var<storage, read> flw: array<vec4<f32>>;
@group(0) @binding(1) var<storage, read> mf: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> dst: array<vec4<i32>>;
@group(0) @binding(3) var aF: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(4) var aM: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(5) var<uniform> ek: vec4<u32>;
const C = ${C}u; const P = ${C * C}u;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {
  let n = wid.z;
  let d = dst[n];
  if (i32(gid.x) >= d.z || i32(gid.y) >= d.w) { return; }
  let q = n * P + (gid.y + 32u) * C + gid.x + 32u;
  let fl = clamp(flw[q], vec4<f32>(-600.0), vec4<f32>(600.0));
  let m = 1.0 / (1.0 + exp(-mf[q * 3u].x));
  let at = vec2<i32>(d.x + i32(gid.x), d.y + i32(gid.y));
  textureStore(aF, at, ek.x, fl);
  textureStore(aM, at, ek.x, vec4<f32>(m, 0.0, 0.0, 1.0));
}
