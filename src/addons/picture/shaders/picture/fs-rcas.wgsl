//! FS_RCAS: RCAS только по яркости + подавление шума (как в FSR 1)
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var<uniform> p: P;
fn ld(q: vec2i) -> vec3f {
  let sz = vec2i(textureDimensions(tex));
  return textureLoad(tex, clamp(q, vec2i(0), sz - vec2i(1)), 0).rgb;
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let e = ld(q);
  if (vin.uv.x < p.split && p.hdr.w < 0.5) { return vec4f(e, 1.0); }

  let ey = luma(e);
  let yn = luma(ld(q + vec2i(0, -1)));
  let yw = luma(ld(q + vec2i(-1, 0)));
  let ye = luma(ld(q + vec2i(1, 0)));
  let ys = luma(ld(q + vec2i(0, 1)));
  let mn = min(min(yn, yw), min(ye, ys));
  let mx = max(max(yn, yw), max(ye, ys));
  let hitMin = min(mn, ey) / (4.0 * mx + 1e-4);
  let hitMax = (1.0 - max(mx, ey)) / (4.0 * mn - 4.0 - 1e-4);
  let skin = textureLoad(tex, q, 0).a;
  var lobe = max(-0.1875, min(max(-hitMin, hitMax), 0.0)) * p.sharp * (1.0 - 0.6 * skin);
  // одиночные выбросы (шум, мусор сжатия) режем слабее
  let nz0 = 0.25 * (yn + yw + ye + ys) - ey;
  let rng = max(max(mx, ey) - min(mn, ey), 1e-4);
  lobe *= 1.0 - 0.5 * clamp(abs(nz0) / rng, 0.0, 1.0);
  let ysh = (lobe * (yn + yw + ye + ys) + ey) / (4.0 * lobe + 1.0);
  return vec4f(e + vec3f(ysh - ey), 1.0);
}
