//! FS_XKV: анаморфные полосы: тонкая вертикаль по длине пробежки ядра
@group(0) @binding(0) var src: texture_2d<f32>;
fn ka(x: i32, y: i32, h: i32) -> f32 { return textureLoad(src, vec2i(x, clamp(y, 0, h - 1)), 0).a; }
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let h = i32(textureDimensions(src).y);
  let c = textureLoad(src, q, 0);
  if (c.a < 0.25) { return vec4f(0.0); }
  var up = 0; var dn = 0; var go = true;
  for (var j = 1; j <= 14; j++) { if (go && ka(q.x, q.y - j, h) > 0.25) { up++; } else { go = false; } }
  go = true;
  for (var j = 1; j <= 14; j++) { if (go && ka(q.x, q.y + j, h) > 0.25) { dn++; } else { go = false; } }
  let run = f32(up + dn + 1);
  let off = f32(up - dn) * 0.5;
  let sg = 0.55 + 0.06 * run;
  let w = exp(-0.5 * off * off / (sg * sg)) * (1.0 - smoothstep(17.0, 27.0, run));
  return c * w;
}
