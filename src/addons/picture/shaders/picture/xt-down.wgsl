//! «Экстра»: кадр 240 px по ширине: средний цвет
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;

@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let st = vec2f(dpdx(vin.uv.x), dpdy(vin.uv.y)) / 4.0;
  var rgb = vec3f(0.0);
  for (var j = 0; j < 4; j++) {
    for (var i = 0; i < 4; i++) {
      rgb += clamp(textureSampleBaseClampToEdge(src, samp, vin.uv + (vec2f(f32(i), f32(j)) - 1.5) * st).rgb, vec3f(0.0), vec3f(1.0));
    }
  }
  return vec4f(rgb / 16.0, 1.0);
}
