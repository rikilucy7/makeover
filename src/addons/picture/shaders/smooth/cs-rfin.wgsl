//! CS_RFIN: вход сети
struct RU { ds: f32, W: u32, H: u32, vw: u32, vh: u32, pw: f32, ph: f32, n: u32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tA: texture_2d<f32>;
@group(0) @binding(2) var tB: texture_2d<f32>;
@group(0) @binding(3) var<storage, read_write> buf: array<f32>;
@group(0) @binding(4) var<storage, read_write> cutc: array<atomic<u32>, 2>;
@group(0) @binding(5) var<uniform> u: RU;
var<workgroup> wc: atomic<u32>;
fn tap(t: texture_2d<f32>, c: vec2f) -> vec3f {
  var s = vec3f(0.0);
  let n = i32(u.n);
  for (var j = 0; j < n; j++) {
    for (var i = 0; i < n; i++) {
      let o = (vec2f(f32(i), f32(j)) + vec2f(0.5)) / f32(n) - vec2f(0.5);
      s += textureSampleLevel(t, samp, (c + o * u.ds) / vec2f(u.pw, u.ph), 0.0).rgb;
    }
  }
  return s / f32(n * n);
}
@compute @workgroup_size(8, 8)
fn cs(@builtin(global_invocation_id) g: vec3u, @builtin(local_invocation_index) li: u32) {
  if (li == 0u) { atomicStore(&wc, 0u); }
  workgroupBarrier();
  if (g.x < u.W && g.y < u.H) {
    let x = min(g.x, u.vw - 1u);
    let y = min(g.y, u.vh - 1u);
    let c = (vec2f(f32(x), f32(y)) + vec2f(0.5)) * u.ds;
    let a = clamp(tap(tA, c), vec3f(0.0), vec3f(1.0));
    let b = clamp(tap(tB, c), vec3f(0.0), vec3f(1.0));
    let pl = u.W * u.H;
    let idx = g.y * u.W + g.x;
    buf[idx] = a.r; buf[idx + pl] = a.g; buf[idx + 2u * pl] = a.b;
    buf[3u * pl + idx] = b.r; buf[4u * pl + idx] = b.g; buf[5u * pl + idx] = b.b;
    if (g.x < u.vw && g.y < u.vh && abs(luma(a) - luma(b)) > 0.2) { atomicAdd(&wc, 1u); }
  }
  workgroupBarrier();
  if (li == 0u) { atomicAdd(&cutc[0], atomicLoad(&wc)); }
}
