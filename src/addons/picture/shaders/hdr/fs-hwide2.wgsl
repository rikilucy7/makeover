//! FS_HWIDE2: как FS_HWIDE, но размывает две текстуры за проход
struct W { dir: vec2f, pad: vec2f };
struct WO { @location(0) a: vec4f, @location(1) b: vec4f };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var ta: texture_2d<f32>;
@group(0) @binding(2) var tb: texture_2d<f32>;
@group(0) @binding(3) var<uniform> wu: W;
@fragment fn fs(vin: VO) -> WO {
  let dims = vec2f(textureDimensions(ta));
  let p0 = vin.uv * dims;
  var sa = vec4f(0.0);
  var sb = vec4f(0.0);
  var w = 0.0;
  for (var i = -6; i <= 6; i++) {
    let o = f32(i) * 2.0;
    let k = exp(-o * o / 72.0);       // σ = 6 блоков для карты 0
    sa += textureSampleLevel(ta, samp, (p0 + wu.dir * o) / dims, 0.0) * k;
    // карта 1 (плотность огня) шире, σ = 12 блоков ≈ 48 px: белое ядро большого огненного шара (оно не тёплое по цвету) попадает внутрь пятна
    sb += textureSampleLevel(tb, samp, (p0 + wu.dir * o * 2.0) / dims, 0.0) * k;
    w += k;
  }
  var r: WO;
  r.a = sa / w;
  r.b = sb / w;
  return r;
}
