//! «Экстра» в итоговом проходе: зерно стиля (крупнее обычного, σ ≈ 0,8 px) и меньше обычного зерна в тенях при «HDR из кадра»
struct XT { k0: vec4f, k1: vec4f, k2: vec4f, k3: vec4f, k4: vec4f, want: vec4f, k5: vec4f };
@group(0) @binding(14) var<uniform> xt: XT;

fn xtGrain(c0: vec3f, pos: vec2f, grain: f32, frame: f32, hi: f32) -> vec3f {
  var c = c0;
  let l = clamp(luma(c0), 0.0, 1.0);
  if (grain > 0.0) {
    let n = hash(pos + vec2f(frame * 17.0, frame * 31.0)) - 0.5;
    c += vec3f(n * grain * (1.0 - 0.5 * xt.k3.w * (1.0 - smoothstep(0.15, 0.45, l))) * 4.0 * l * (1.0 - l));
  }
  if (xt.k5.x > 0.0) {
    var w = array<f32, 3>(0.2, 0.6, 0.2);
    var n = 0.0;
    for (var j = 0; j < 3; j++) {
      for (var i = 0; i < 3; i++) { n += w[i] * w[j] * (hash(pos + vec2f(f32(i - 1), f32(j - 1)) + vec2f(frame * 13.0, frame * 7.0)) - 0.5); }
    }
    c += vec3f(n * 7.87 * xt.k5.x * sqrt(l) * pow(1.0 - l, 0.7));    // 7,87: разброс n = 1
  }
  return clamp(c, vec3f(0.0), vec3f(hi));
}
