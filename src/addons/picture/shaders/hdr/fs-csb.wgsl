//! FS_CSB: противотень: поле «подъём вокруг» на кадре 1/16 из размытого свечения (альфа = усиление блока), σ = 3 блока 1/16 (≈ 48 px видео) по каждой оси
struct W { dir: vec2f, pad: vec2f };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> wu: W;
@group(0) @binding(3) var prev: texture_2d<f32>;
@group(0) @binding(4) var<storage, read> cutc: array<u32, 4>;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let dims = vec2f(textureDimensions(tex));
  let p0 = vin.uv * dims;
  var s = 0.0;
  var w = 0.0;
  for (var i = -9; i <= 9; i++) {
    let o = f32(i);
    let k = exp(-o * o / 18.0);
    let v = textureSampleLevel(tex, samp, (p0 + wu.dir * o) / dims, 0.0);
    s += select(v.r, max(v.a - 1.0, 0.0), wu.pad.x > 0.5) * k;
    w += k;
  }
  // второй проход сглаживает поле во времени (pad.y = доля нового кадра): мигающая лампа не «качает» затемнение вокруг; на новом плане берём новое
  let pv = textureLoad(prev, vec2i(vin.pos.xy), 0).r;
  return vec4f(mix(pv, s / w, select(wu.pad.y, 1.0, cutc[2] > 0u)), 0.0, 0.0, 1.0);
}
