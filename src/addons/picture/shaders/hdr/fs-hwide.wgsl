//! FS_HWIDE: окружение: гауссиан σ ≈ 24 пикселя видео по блокам 4×4, в два прохода (по x в кадр 1/16 × 1/4, по y в кадр 1/16)
struct W { dir: vec2f, pad: vec2f };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> wu: W;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let dims = vec2f(textureDimensions(tex));
  let p0 = vin.uv * dims;
  var s = vec4f(0.0);
  var w = 0.0;
  for (var i = -6; i <= 6; i++) {
    let o = f32(i) * 1.5;
    let k = exp(-o * o / 24.5);       // σ = 3,5 блока (≈ 14 px): свечение тесное, не молочное облако на пол-экрана
    s += textureSampleLevel(tex, samp, (p0 + wu.dir * o) / dims, 0.0) * k;
    w += k;
  }
  return s / w;
}
