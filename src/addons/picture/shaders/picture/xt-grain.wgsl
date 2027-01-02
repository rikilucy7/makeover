//! «Экстра» в итоговом проходе: меньше зерна в тенях при «HDR из кадра»
struct XT { k0: vec4f, k1: vec4f, want: vec4f };
@group(0) @binding(14) var<uniform> xt: XT;

fn xtGrain(c0: vec3f, pos: vec2f, grain: f32, frame: f32, hi: f32) -> vec3f {
  var c = c0;
  let l = clamp(luma(c0), 0.0, 1.0);
  if (grain > 0.0) {
    let n = hash(pos + vec2f(frame * 17.0, frame * 31.0)) - 0.5;
    c += vec3f(n * grain * (1.0 - 0.5 * xt.k0.x * (1.0 - smoothstep(0.15, 0.45, l))) * 4.0 * l * (1.0 - l));
  }
  return clamp(c, vec3f(0.0), vec3f(hi));
}
