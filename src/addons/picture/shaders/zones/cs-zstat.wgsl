//! CS_ZSTAT: тайлы: среднее и максимум веса по тайлу 128 px (одна рабочая группа на тайл) (${…} подставляет JS)
${ZN_SU}
@group(0) @binding(0) var wm: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> tstat: array<vec2f>;
@group(0) @binding(2) var<uniform> su: SU;
var<workgroup> rs: array<f32, 64>;
var<workgroup> rm: array<f32, 64>;
@compute @workgroup_size(64) fn stat(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) li: u32) {
  let fw = f32(su.wmW) / f32(su.vw);
  let fh = f32(su.wmH) / f32(su.vh);
  let x0 = u32(floor(f32(wg.x * 128u) * fw));
  let y0 = u32(floor(f32(wg.y * 128u) * fh));
  let x1 = max(x0 + 1u, min(su.wmW, u32(ceil(f32(min((wg.x + 1u) * 128u, su.vw)) * fw))));
  let y1 = max(y0 + 1u, min(su.wmH, u32(ceil(f32(min((wg.y + 1u) * 128u, su.vh)) * fh))));
  let nx = x1 - x0;
  let n = nx * (y1 - y0);
  var s = 0.0;
  var m = 0.0;
  for (var i = li; i < n; i += 64u) {
    let v = dot(textureLoad(wm, vec2i(vec2u(x0 + i % nx, y0 + i / nx)), 0), su.chan);
    s += v;
    m = max(m, v);
  }
  rs[li] = s;
  rm[li] = m;
  workgroupBarrier();
  for (var k = 32u; k > 0u; k = k >> 1u) {
    if (li < k) { rs[li] += rs[li + k]; rm[li] = max(rm[li], rm[li + k]); }
    workgroupBarrier();
  }
  if (li == 0u) { tstat[wg.y * su.cols + wg.x] = vec2f(rs[0] / f32(n), rm[0]); }
}
