//! FS_XSM: сглаживание положений и силы источников лучей по времени (${…} подставляет JS)
${XU}
@group(0) @binding(0) var<storage, read> cells: array<u32, 54>;
@group(0) @binding(1) var prv: texture_2d<f32>;
@group(0) @binding(2) var<uniform> u: XU;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let i = i32(vin.pos.x);
  let ew = f32(cells[i * 3]) / 255.0;
  var rank = 0;
  for (var j = 0; j < 18; j++) {
    let ej = f32(cells[j * 3]) / 255.0;
    if (ej > ew || (ej == ew && j < i)) { rank++; }
  }
  let wRaw = select(0.0, smoothstep(0.5, 6.0, ew), rank < 4);
  let reset = u.b.w > 0.5;
  let pv = select(textureLoad(prv, vec2i(i, 0), 0), vec4f(0.0), reset);
  var pos = pv.xy;
  if (wRaw > 0.0) {
    let np = vec2f(f32(cells[i * 3 + 1]), f32(cells[i * 3 + 2])) / max(f32(cells[i * 3]), 1.0) / 255.0;
    pos = mix(pv.xy, np, select(u.c.y, 1.0, pv.z < 0.05));
  }
  let w = pv.z + (wRaw - pv.z) * select(u.c.w, u.c.z, wRaw > pv.z);
  return vec4f(pos, w, 0.0);
}
