//! znScatterSrc: добавка по тайлам: instanced-четырёхугольники по списку активных тайлов (${…} подставляет JS)
${ZN_SU}
@group(0) @binding(0) var src: texture_external;
@group(0) @binding(1) var<storage, read> lst: array<u32>;
@group(0) @binding(2) var<storage, read> act: array<vec4<${f16 ? 'f16' : 'f32'}>>;
@group(0) @binding(3) var<storage, read> twb: array<f32>;
@group(0) @binding(4) var wm: texture_2d<f32>;
@group(0) @binding(5) var samp: sampler;
@group(0) @binding(6) var<uniform> su: SU;
struct VS { @builtin(position) pos: vec4f, @location(0) @interpolate(flat) slot: u32, @location(1) @interpolate(flat) tile: vec2u };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VS {
  let tx = lst[1u + 2u * ii];
  let ty = lst[2u + 2u * ii];
  let c = vec2f(f32(vi & 1u), f32(vi >> 1u));
  let px = (vec2f(f32(tx), f32(ty)) + c) * 128.0;
  var o: VS;
  o.pos = vec4f(px.x / f32(su.vw) * 2.0 - 1.0, 1.0 - px.y / f32(su.vh) * 2.0, 0.0, 1.0);
  o.slot = ii;
  o.tile = vec2u(tx, ty);
  return o;
}
fn ntw(x: i32, y: i32) -> f32 {
  if (x < 0 || y < 0 || x >= i32(su.cols) || y >= i32(su.rows)) { return -1.0; }
  return twb[u32(y) * su.cols + u32(x)];
}
fn axis(sv: f32, nb: f32, d: f32) -> f32 {
  if (nb < 0.0 || d >= 8.0) { return sv; }
  if (nb > 0.005) { return mix(sv, nb, 0.5 * (1.0 - d / 8.0)); }
  return sv * smoothstep(0.0, 8.0, d);
}
@fragment fn fs(v: VS) -> @location(0) vec4f {
  let p = vec2i(v.pos.xy);
  let tile = vec2i(v.tile);
  let lp = v.pos.xy - vec2f(tile * 128);
  let tw = twb[v.tile.y * su.cols + v.tile.x];
  let wx = min(axis(tw, ntw(tile.x - 1, tile.y), lp.x), axis(tw, ntw(tile.x + 1, tile.y), 128.0 - lp.x));
  let wy = min(axis(tw, ntw(tile.x, tile.y - 1), lp.y), axis(tw, ntw(tile.x, tile.y + 1), 128.0 - lp.y));
  let te = min(wx, wy);
  let ax = u32(p.x - tile.x * 128 + i32(su.halo));
  let ay = v.slot * ${S}u + u32(p.y - tile.y * 128 + i32(su.halo));
  let r = vec3f(act[${net.n * net.co}u * ${PT}u + ay * ${S}u + ax].rgb);
  let s = textureLoad(src, p).rgb;
  let d = clamp(s + r, vec3f(0.0), vec3f(1.0)) - s;
  let wmv = dot(textureSampleLevel(wm, samp, (vec2f(p) + 0.5) / vec2f(f32(su.vw), f32(su.vh)), 0.0), su.chan);
  let w = clamp(wmv, 0.0, 1.0) * te * su.blend;
  return vec4f(d * w, w);
}
