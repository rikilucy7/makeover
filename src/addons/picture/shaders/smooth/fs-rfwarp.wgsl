//! FS_RFWARP: RIFE: кадр между A и B
struct WU { ds: f32, W: u32, H: u32, vw: u32, vh: u32, pw: f32, ph: f32, mode: u32, dbg: u32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tA: texture_2d<f32>;
@group(0) @binding(2) var tB: texture_2d<f32>;
@group(0) @binding(3) var<storage, read> fl: array<f32>;
@group(0) @binding(4) var<uniform> u: WU;
fn F(ch: u32, x: i32, y: i32) -> f32 {
  let cx = u32(clamp(x, 0, i32(u.vw) - 1));
  let cy = u32(clamp(y, 0, i32(u.vh) - 1));
  return fl[ch * u.W * u.H + cy * u.W + cx];
}
fn bil(ch: u32, i0: vec2i, f: vec2f) -> f32 {
  return mix(mix(F(ch, i0.x, i0.y), F(ch, i0.x + 1, i0.y), f.x), mix(F(ch, i0.x, i0.y + 1), F(ch, i0.x + 1, i0.y + 1), f.x), f.y);
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let p = vec2i(vin.pos.xy);
  if (u.mode == 1u) { return textureLoad(tA, p, 0); }
  if (u.mode == 2u) { return textureLoad(tB, p, 0); }
  let lp = (vec2f(p) + vec2f(0.5)) / u.ds - vec2f(0.5);
  let fl0 = floor(lp);
  let i0 = vec2i(fl0);
  let f = lp - fl0;
  let f0 = vec2f(bil(0u, i0, f), bil(1u, i0, f)) * u.ds;
  let f1 = vec2f(bil(2u, i0, f), bil(3u, i0, f)) * u.ds;
  let m = bil(4u, i0, f);
  let ip = vec2f(p) + vec2f(0.5);
  let dims = vec2f(u.pw, u.ph);
  let a = textureSampleLevel(tA, samp, (ip + f0) / dims, 0.0);
  let b = textureSampleLevel(tB, samp, (ip + f1) / dims, 0.0);
  var o = mix(b, a, m);
  if (u.dbg == 1u) { o = mix(o, vec4f(0.5 + 0.5 * clamp(f0 / 16.0, vec2f(-1.0), vec2f(1.0)), 0.5, 1.0), 0.6); }   // векторы потока в A: цвет = направление и длина (16 px = край)
  if (u.dbg == 2u) { o = mix(o, vec4f(vec3f(m), 1.0), 0.7); }   // маска смешения сети (1 = берём A, 0 = берём B)
  return o;
}
