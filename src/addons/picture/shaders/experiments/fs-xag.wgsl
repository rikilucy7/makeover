//! FS_XAG: послесвечение: максимум из текущей карты бликов и затухающего прошлого (${…} подставляет JS)
${XU}
@group(0) @binding(0) var cur: texture_2d<f32>;
@group(0) @binding(1) var prv: texture_2d<f32>;
@group(0) @binding(2) var<uniform> u: XU;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let k = select(u.c.x, 0.0, u.b.w > 0.5);
  return vec4f(max(textureLoad(cur, q, 0).rgb, textureLoad(prv, q, 0).rgb * k), 1.0);
}
