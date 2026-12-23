//! tlXSrc: вход сети: кроп C×C вокруг блока из кадров A и B (повтор края кадра), vec4<T> [кроп][A/B][C·C] (${…} подставляет JS)
@group(0) @binding(0) var tA: texture_2d<f32>;
@group(0) @binding(1) var tB: texture_2d<f32>;
@group(0) @binding(2) var<storage, read> org: array<vec2<i32>>;
@group(0) @binding(3) var<storage, read_write> img: array<vec4<T>>;
const C = ${C}u; const P = ${C * C}u;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {
  if (gid.x >= C || gid.y >= C) { return; }
  let n = wid.z;
  let dm = vec2<i32>(textureDimensions(tA));
  let p = clamp(org[n] + vec2<i32>(i32(gid.x), i32(gid.y)), vec2<i32>(0), dm - vec2<i32>(1));
  let a = clamp(textureLoad(tA, p, 0).rgb, vec3<f32>(0.0), vec3<f32>(1.0));
  let b = clamp(textureLoad(tB, p, 0).rgb, vec3<f32>(0.0), vec3<f32>(1.0));
  let q = gid.y * C + gid.x;
  img[(n * 2u) * P + q] = vec4<T>(vec4<f32>(a, 1.0));
  img[(n * 2u + 1u) * P + q] = vec4<T>(vec4<f32>(b, 1.0));
}
