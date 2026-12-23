//! FS_COEFT: guided filter для пропускания: гайд = Y, p = тёмный канал
@group(0) @binding(0) var tex: texture_2d<f32>;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let m = textureLoad(tex, vec2i(vin.pos.xy), 0);
  let v = max(m.y - m.x * m.x, 0.0);
  let cv = m.w - m.x * m.z;
  let a = cv / (v + 0.01);
  return vec4f(a, m.z - a * m.x, 0.0, 1.0);
}
