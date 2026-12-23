//! znGatherSrc: сбор выбранных тайлов видео на вход сети (${…} подставляет JS)
@group(0) @binding(0) var src: texture_external;
@group(0) @binding(1) var<storage, read> lst: array<u32>;
@group(0) @binding(2) var<storage, read_write> xin: array<vec4<${f16 ? 'f16' : 'f32'}>>;
@group(0) @binding(3) var<uniform> gu: vec4u;   // S, поле
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let S = gu.x;
  let n = lst[0];
  if (g.y >= n * S || g.x >= S) { return; }
  let t = g.y / S;
  let yy = g.y - t * S;
  let tx = lst[1u + 2u * t];
  let ty = lst[2u + 2u * t];
  let sz = vec2i(textureDimensions(src));
  let q = clamp(vec2i(i32(tx * 128u + g.x) - i32(gu.y), i32(ty * 128u + yy) - i32(gu.y)), vec2i(0), sz - vec2i(1));
  xin[g.y * S + g.x] = vec4<${f16 ? 'f16' : 'f32'}>(vec4f(textureLoad(src, q).rgb, 0.0));
}
