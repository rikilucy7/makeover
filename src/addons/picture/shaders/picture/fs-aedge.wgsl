//! FS_AEDGE: Adaptive Sharpen (bacondither), порт без изменения алгоритма, версия 2018-04-14
@group(0) @binding(0) var tex: texture_2d<f32>;
fn g(q: vec2i, o: vec2i) -> vec3f {
  let sz = vec2i(textureDimensions(tex));
  return clamp(textureLoad(tex, clamp(q + o, vec2i(0), sz - vec2i(1)), 0).rgb, vec3f(0.0), vec3f(1.0));
}
fn ctl(c: vec3f) -> f32 { return sqrt(dot(vec3f(0.2558, 0.6511, 0.0931), clamp(c * abs(c), vec3f(0.0), vec3f(1.0)))); }
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let c0 = g(q, vec2i(0, 0));
  let c1 = g(q, vec2i(-1, -1));
  let c2 = g(q, vec2i(0, -1));
  let c3 = g(q, vec2i(1, -1));
  let c4 = g(q, vec2i(-1, 0));
  let c5 = g(q, vec2i(1, 0));
  let c6 = g(q, vec2i(-1, 1));
  let c7 = g(q, vec2i(0, 1));
  let c8 = g(q, vec2i(1, 1));
  let c9 = g(q, vec2i(0, -2));
  let c10 = g(q, vec2i(-2, 0));
  let c11 = g(q, vec2i(2, 0));
  let c12 = g(q, vec2i(0, 2));
  // Blur, gauss 3x3
  let blur = (2.0 * (c2 + c4 + c5 + c7) + (c1 + c3 + c6 + c8) + 4.0 * c0) / 16.0;
  // Contrast compression, center = 0.5, scaled to 1/3
  let cComp = saturate(4.0 / 15.0 + 0.9 * exp2(dot(blur, vec3f(-37.0 / 15.0))));
  // Edge detection
  let edge = length(1.38 * abs(blur - c0)
                  + 1.15 * (abs(blur - c2) + abs(blur - c4) + abs(blur - c5) + abs(blur - c7))
                  + 0.92 * (abs(blur - c1) + abs(blur - c3) + abs(blur - c6) + abs(blur - c8))
                  + 0.23 * (abs(blur - c9) + abs(blur - c10) + abs(blur - c11) + abs(blur - c12)));
  return vec4f(ctl(c0), edge * cComp, 0.0, 1.0);
}
