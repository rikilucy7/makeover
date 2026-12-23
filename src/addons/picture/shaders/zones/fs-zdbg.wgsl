//! FS_ZDBG: отладка: зоны цветом или разница ×8
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var zt: texture_2d<f32>;
@group(0) @binding(2) var dt: texture_2d<f32>;
@group(0) @binding(3) var samp: sampler;
@group(0) @binding(4) var<uniform> mode: vec4f;
@group(0) @binding(5) var zm: texture_2d<f32>;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let c = textureLoad(tex, q, 0).rgb;
  let z = textureSampleLevel(zt, samp, vin.uv, 0.0);
  let d = textureSampleLevel(dt, samp, vin.uv, 0.0);
  if (mode.x > 1.5) { return vec4f(vec3f(0.5) + d.rgb * 8.0, 1.0); }
  var col = c * 0.55 + vec3f(0.5 * (1.0 - z.r), 0.5 * z.r, 0.0) * 0.6;
  col = mix(col, vec3f(1.0, 0.0, 1.0), 0.45 * z.g);
  col = mix(col, vec3f(0.0, 1.0, 1.0), 0.35 * z.b);
  col = mix(col, vec3f(1.0, 0.55, 0.0), 0.35 * z.a);
  col = col + vec3f(0.0, 0.0, 0.7) * clamp(d.a, 0.0, 1.0);
  if (mode.y > 0.5) {   // «Задний план»: боке и ровное (синее, не трогаем), каша (жёлтое, поднимаем)
    let zmv = textureSampleLevel(zm, samp, vin.uv, 0.0);
    col = mix(col, vec3f(0.15, 0.35, 1.0), 0.6 * (1.0 - smoothstep(0.002, 0.006, zmv.a + zmv.b)));
    col = mix(col, vec3f(1.0, 0.9, 0.0), 0.75 * zmv.r);
  }
  return vec4f(col, 1.0);
}
