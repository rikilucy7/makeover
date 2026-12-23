//! FS_SNAP: Снимок для пометок («тут лажа»): три панели одной шириной подряд: [кадр | маска | контекст], каждая усреднена по 4×4 выборкам (без муара) (${…} подставляет JS)
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var tex: texture_2d<f32>;
@group(0) @binding(3) var hm: texture_2d<f32>;
@group(0) @binding(4) var<storage, read> pkr: array<u32, 4>;
@group(0) @binding(5) var<uniform> p: P;
@group(0) @binding(6) var<uniform> sn: vec4f;
@group(0) @binding(7) var hD: texture_2d<f32>;
${HDR_GAIN}
${HDR_W}
const NF: i32 = 2;   // выборок на сторону для панели кадра (усреднение по пикселю; 4 выборки вместо 16: цена прохода ÷ 1,5)
const NM: i32 = 2;   // то же для масок (маска усредняется по 4 точкам внутри пикселя полотна)
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let fx = floor(vin.pos.x);
  let pan = floor(fx / sn.x);
  let org = vec2f(fx - pan * sn.x, floor(vin.pos.y));
  if (pan < 0.5) {
    var acc = vec3f(0.0);
    for (var j = 0; j < NF; j++) {
      for (var i = 0; i < NF; i++) {
        let uv = (org + (vec2f(f32(i), f32(j)) + vec2f(0.5)) / f32(NF)) / sn.xy;
        acc += textureSampleBaseClampToEdge(src, samp, uv).rgb;
      }
    }
    return vec4f(acc / f32(NF * NF), 1.0);
  }
  let fa = f32(pkr[2]) * p.hdr3.x;
  let ta = f32(pkr[3]) * p.hdr3.x;
  var acc = vec3f(0.0);
  for (var j = 0; j < NM; j++) {
    for (var i = 0; i < NM; i++) {
      let uv = (org + (vec2f(f32(i), f32(j)) + vec2f(0.5)) / f32(NM)) / sn.xy;
      let c = clamp(textureSampleLevel(tex, samp, uv, 0.0).rgb, vec3f(0.0), vec3f(1.0));
      let m = textureSampleLevel(hm, samp, uv, 0.0);
      let w = hdrW(c, uv, m, fa, ta, p.hdr2.y, p.hdr3.y, p.hdr.z, textureSampleLevel(hD, samp, uv, 0.0).r);
      if (pan < 1.5) {
        acc += vec3f(w.wS, w.wFire, w.wFl);
      } else {
        acc += vec3f(clamp(max(max(m.x * m.y * HDR_BOOST, m.w), m.z) * w.zone, 0.0, 1.0), w.lvl, w.lvlS);
      }
    }
  }
  return vec4f(acc / f32(NM * NM), 1.0);
}
