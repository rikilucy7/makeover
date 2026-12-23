//! WGSL_SRC: кадр видео (содержимое без вшитых полос) → уровень 0, в линейном свете, 4 отсчёта против ряби
struct SU { crop: vec4f, dst: vec4f }
@group(0) @binding(0) var vt: texture_external;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var<uniform> su: SU;
fn lin(c: vec3f) -> vec3f { return pow(max(c, vec3f(0.0)), vec3f(2.2)); }
fn tapv(uv: vec2f) -> vec3f {
  return lin(textureSampleBaseClampToEdge(vt, smp, su.crop.xy + clamp(uv, vec2f(0.0), vec2f(1.0)) * su.crop.zw).rgb);
}
@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let uv = p.xy / su.dst.xy;
  let q = 0.25 / su.dst.xy;
  let c = tapv(uv + vec2f(-q.x, -q.y)) + tapv(uv + vec2f(q.x, -q.y)) + tapv(uv + vec2f(-q.x, q.y)) + tapv(uv + q);
  return vec4f(c * 0.25, 1.0);
}
