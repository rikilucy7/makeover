//! WGSL_MOT: крошечный кадр яркости (гамма) для оценки движения: 4 отсчёта уровня 1 на пиксель (${…} подставляет JS)
@group(0) @binding(0) var mt: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
fn ly(uv: vec2f) -> f32 {
  return dot(textureSampleLevel(mt, smp, uv, 1.0).rgb, vec3f(0.2126, 0.7152, 0.0722));
}
@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let dst = vec2f(${MOT_W}.0, ${MOT_H}.0);
  let uv = p.xy / dst;
  let q = 0.25 / dst;
  let y = 0.25 * (ly(uv + vec2f(-q.x, -q.y)) + ly(uv + vec2f(q.x, -q.y)) + ly(uv + vec2f(-q.x, q.y)) + ly(uv + q));
  return vec4f(pow(clamp(y, 0.0, 1.0), 1.0 / 2.2), 0.0, 0.0, 1.0);
}
