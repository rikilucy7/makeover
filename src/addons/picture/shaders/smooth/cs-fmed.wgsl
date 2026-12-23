//! CS_FMED: медиана потока 3×3 только по выбросам
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<rgba16float, write>;
fn L(p: vec2i, d: vec2i) -> vec4f { return textureLoad(src, clamp(p, vec2i(0), d - vec2i(1)), 0); }
fn med9(a0: f32, a1: f32, a2: f32, a3: f32, a4: f32, a5: f32, a6: f32, a7: f32, a8: f32) -> f32 {
  var p0 = a0; var p1 = a1; var p2 = a2; var p3 = a3; var p4 = a4; var p5 = a5; var p6 = a6; var p7 = a7; var p8 = a8;
  var t = 0.0;
  t = min(p1, p2); p2 = max(p1, p2); p1 = t;
  t = min(p4, p5); p5 = max(p4, p5); p4 = t;
  t = min(p7, p8); p8 = max(p7, p8); p7 = t;
  t = min(p0, p1); p1 = max(p0, p1); p0 = t;
  t = min(p3, p4); p4 = max(p3, p4); p3 = t;
  t = min(p6, p7); p7 = max(p6, p7); p6 = t;
  t = min(p1, p2); p2 = max(p1, p2); p1 = t;
  t = min(p4, p5); p5 = max(p4, p5); p4 = t;
  t = min(p7, p8); p8 = max(p7, p8); p7 = t;
  t = min(p0, p3); p3 = max(p0, p3); p0 = t;
  t = min(p5, p8); p8 = max(p5, p8); p5 = t;
  t = min(p4, p7); p7 = max(p4, p7); p4 = t;
  t = min(p3, p6); p6 = max(p3, p6); p3 = t;
  t = min(p1, p4); p4 = max(p1, p4); p1 = t;
  t = min(p2, p5); p5 = max(p2, p5); p2 = t;
  t = min(p4, p7); p7 = max(p4, p7); p4 = t;
  t = min(p4, p2); p2 = max(p4, p2); p4 = t;
  t = min(p6, p4); p4 = max(p6, p4); p6 = t;
  t = min(p4, p2); p2 = max(p4, p2); p4 = t;
  return p4;
}
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let d = vec2i(textureDimensions(src));
  if (i32(g.x) >= d.x || i32(g.y) >= d.y) { return; }
  let p = vec2i(g.xy);
  let c = L(p, d);
  let n0 = L(p + vec2i(-1, -1), d); let n1 = L(p + vec2i(0, -1), d); let n2 = L(p + vec2i(1, -1), d);
  let n3 = L(p + vec2i(-1, 0), d);                                    let n5 = L(p + vec2i(1, 0), d);
  let n6 = L(p + vec2i(-1, 1), d); let n7 = L(p + vec2i(0, 1), d); let n8 = L(p + vec2i(1, 1), d);
  let tol = 1.0 + 0.15 * length(c.xy);
  let agree = select(0.0, 1.0, length(n0.xy - c.xy) < tol) + select(0.0, 1.0, length(n1.xy - c.xy) < tol) + select(0.0, 1.0, length(n2.xy - c.xy) < tol)
            + select(0.0, 1.0, length(n3.xy - c.xy) < tol) + select(0.0, 1.0, length(n5.xy - c.xy) < tol)
            + select(0.0, 1.0, length(n6.xy - c.xy) < tol) + select(0.0, 1.0, length(n7.xy - c.xy) < tol) + select(0.0, 1.0, length(n8.xy - c.xy) < tol);
  var o = c;
  if (agree < 2.5) {
    o = vec4f(med9(n0.x, n1.x, n2.x, n3.x, c.x, n5.x, n6.x, n7.x, n8.x), med9(n0.y, n1.y, n2.y, n3.y, c.y, n5.y, n6.y, n7.y, n8.y), c.z, c.w);
  }
  textureStore(dst, p, o);
}
