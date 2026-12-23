//! FS_COEF: Коэффициенты guided filter: a = var / (var + eps), b = mean − a·mean
struct C { eps: f32, p0: f32, p1: f32, p2: f32 };
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var<uniform> cu: C;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let m = textureLoad(tex, vec2i(vin.pos.xy), 0).rg;
  let v = max(m.y - m.x * m.x, 0.0);
  let a = v / (v + cu.eps);
  return vec4f(a, m.x - a * m.x, 0.0, 1.0);
}
