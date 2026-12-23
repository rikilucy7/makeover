//! FS_XRAY: лучи: для каждого из источников радиальное накопление излучателей от пикселя в сторону источника (Mitchell, GPU Gems 3), тёмные блоки гасят луч (${…} подставляет JS)
${XU}
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var em: texture_2d<f32>;      // размытые излучатели
@group(0) @binding(2) var h0t: texture_2d<f32>;     // блок: средняя яркость (тёмное перекрывает)
@group(0) @binding(3) var srcs: texture_2d<f32>;
@group(0) @binding(4) var<uniform> u: XU;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  var acc = vec3f(0.0);
  for (var s = 0; s < 18; s++) {
    let sp = textureLoad(srcs, vec2i(s, 0), 0);
    if (sp.z < 0.02) { continue; }
    let d = (sp.xy - vin.uv) * (u.b.z / 24.0);
    var T = 1.0;
    var f = 1.0;
    var a = vec3f(0.0);
    for (var j = 0; j < 24; j++) {
      let p = vin.uv + d * f32(j);
      a += textureSampleLevel(em, samp, p, 0.0).rgb * T * f;
      let dark = 1.0 - smoothstep(0.08, 0.40, textureSampleLevel(h0t, samp, p, 0.0).r);
      T *= 1.0 - 0.14 * dark;
      f *= 0.94;
    }
    acc += a * (sp.z / 80.0);
  }
  return vec4f(acc, 1.0);
}
