//! CS_ZSEL: отбор тайлов по приоритету (${…} подставляет JS)
${ZN_SU}
@group(0) @binding(0) var<storage, read> tstat: array<vec2f>;
@group(0) @binding(1) var<storage, read_write> twb: array<f32>;
@group(0) @binding(2) var<storage, read_write> selb: array<u32>;
@group(0) @binding(3) var<storage, read_write> lst: array<u32>;
@group(0) @binding(4) var<storage, read_write> args: array<u32>;
@group(0) @binding(5) var<uniform> su: SU;
var<workgroup> hist: array<atomic<u32>, 256>;
var<workgroup> thr: u32;
var<workgroup> cnt: atomic<u32>;
var<workgroup> nsel: atomic<u32>;
fn prio(t: u32) -> f32 {
  let s = tstat[t];
  let was = select(selb[t], 0u, su.hard != 0u);
  return select(-1.0, s.x + 0.1 * f32(was), s.y > 0.05);
}
@compute @workgroup_size(256) fn sel(@builtin(local_invocation_index) li: u32) {
  let N = su.cols * su.rows;
  atomicStore(&hist[li], 0u);
  if (li == 0u) { atomicStore(&cnt, 0u); atomicStore(&nsel, 0u); thr = 256u; }
  workgroupBarrier();
  for (var t = li; t < N; t += 256u) {
    let pr = prio(t);
    if (pr >= 0.0) { atomicAdd(&hist[min(255u, u32(pr * 230.0))], 1u); }
  }
  workgroupBarrier();
  if (li == 0u) {
    var acc = 0u;
    var th = 256u;
    for (var b = 255; b >= 0; b--) {
      let c = atomicLoad(&hist[u32(b)]);
      if (c == 0u) { continue; }
      if (acc + c <= su.K || (acc == 0u && c <= su.cap)) { acc += c; th = u32(b); } else { break; }
    }
    thr = th;
  }
  workgroupBarrier();
  // 1) выбранные
  for (var t = li; t < N; t += 256u) {
    let pr = prio(t);
    let tw0 = select(twb[t], 0.0, su.hard != 0u);
    if (pr >= 0.0 && min(255u, u32(pr * 230.0)) >= thr) {
      let slot = atomicAdd(&cnt, 1u);
      atomicAdd(&nsel, 1u);
      lst[1u + 2u * slot] = t % su.cols;
      lst[2u + 2u * slot] = t / su.cols;
      twb[t] = min(1.0, tw0 + su.up);
      selb[t] = 1u;
    }
  }
  workgroupBarrier();
  // 2) затухающие (не выбранные, вес ещё есть)
  for (var t = li; t < N; t += 256u) {
    let pr = prio(t);
    let tw0 = select(twb[t], 0.0, su.hard != 0u);
    if (!(pr >= 0.0 && min(255u, u32(pr * 230.0)) >= thr)) {
      let tw1 = tw0 - su.down;
      selb[t] = 0u;
      if (tw1 > 0.01) {
        let slot = atomicAdd(&cnt, 1u);
        if (slot < su.cap) {
          lst[1u + 2u * slot] = t % su.cols;
          lst[2u + 2u * slot] = t / su.cols;
          twb[t] = tw1;
        } else { twb[t] = 0.0; }
      } else { twb[t] = 0.0; }
    }
  }
  workgroupBarrier();
  if (li == 0u) {
    let n = min(atomicLoad(&cnt), su.cap);
    lst[0] = n;
    args[0] = (su.S + 8u * su.p1 - 1u) / (8u * su.p1); args[1] = (n * su.S + 7u) / 8u; args[2] = 1u;
    args[4] = (su.S + 7u) / 8u;   args[5] = (n * su.S + 7u) / 8u; args[6] = 1u;
    args[8] = 4u; args[9] = n; args[10] = 0u; args[11] = 0u;
    args[12] = n; args[13] = atomicLoad(&nsel);
  }
}
