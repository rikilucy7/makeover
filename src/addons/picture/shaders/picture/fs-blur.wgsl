//! FS_BLUR: Гаусс по одной оси, два канала
struct B { dir: vec2f, sigma: f32, pad: f32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> bu: B;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let r = min(i32(ceil(bu.sigma * 3.0)), 40);
  let k2 = 1.0 / (2.0 * bu.sigma * bu.sigma);
  var s = vec2f(0.0);
  var w = 0.0;
  for (var i = -r; i <= r; i++) {
    let fi = f32(i);
    let k = exp(-fi * fi * k2);
    s += textureSampleLevel(tex, samp, vin.uv + bu.dir * fi, 0.0).rg * k;
    w += k;
  }
  return vec4f(s / w, 0.0, 1.0);
}
