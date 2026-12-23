//! CS_HDBG: отладка под курсором (только при включённой маске): все множители карты и веса подъёма для пикселя под мышью, 1 поток (${…} подставляет JS)
struct DU { uv: vec2f, lo: f32, loS: f32, K: f32, sE: f32, fE: f32, zoneK: f32, inv: f32, pa: f32, pb: f32, pc: f32 };
${HC_CTX}
@group(0) @binding(6) var src8: texture_2d<f32>;
@group(0) @binding(7) var hE: texture_2d<f32>;
@group(0) @binding(8) var hS: texture_2d<f32>;
@group(0) @binding(9) var<uniform> du: DU;
@group(0) @binding(10) var<storage, read> pkr: array<u32, 4>;
@group(0) @binding(11) var<storage, read_write> outv: array<f32, 64>;
@group(0) @binding(12) var hDd: texture_2d<f32>;
${HDR_GAIN}
${HDR_W}
@compute @workgroup_size(1)
fn cs() {
  let q = clamp(vec2i(du.uv * vec2f(textureDimensions(h0t))), vec2i(0), vec2i(textureDimensions(h0t)) - vec2i(1));
  let qs = clamp(vec2i(du.uv * vec2f(textureDimensions(src8))), vec2i(0), vec2i(textureDimensions(src8)) - vec2i(1));
  let c = clamp(textureLoad(src8, qs, 0).rgb, vec3f(0.0), vec3f(1.0));
  let sl = textureLoad(hS, q, 0);
  let f = hcF(q, du.uv, sl.a, 0.0, true);
  let h0 = textureLoad(h0t, q, 0);
  let hb = textureLoad(h1t, q, 0);
  let hw = textureSampleLevel(hwt, samp, du.uv, 0.0);
  let hbw = textureSampleLevel(hbt, samp, du.uv, 0.0);
  let m = textureSampleLevel(hE, samp, du.uv, 0.0);
  let lab = oklab(toLin(c));
  let dd = textureSampleLevel(hDd, samp, du.uv, 0.0).r;
  let w = hdrW(c, du.uv, m, f32(pkr[2]) * du.inv, f32(pkr[3]) * du.inv, du.lo, du.loS, du.zoneK, dd);
  let g = hdrGain(w.wS, max(w.wFire, w.wFl), du.K, du.sE, du.fE, domeF(dd));
  let bc = 0.5 * (luma(c) + max(c.r, max(c.g, c.b)));
  var v = array<f32, 45>(
    luma(c), bc, length(lab.yz), atan2(lab.z, lab.y), max(c.r, max(c.g, c.b)),
    h0.r, h0.g, h0.b, h0.a,
    hb.r, hb.g, hb.b, hb.a,
    hw.r, hw.b, f.bg, hbw.b, hbw.g, sl.r, f.ha,
    f.th, f.pres, f.con, f.txt, f.spec, f.comp, f.mk, f.fireCtx, f.gate, f.loc, f.flash,
    m.x, m.y, m.z, m.w, w.lvl, w.lvlS, g, w.fAtt, w.fAttT, f.c1, f.ring, dd, domeF(dd), f.src);
  for (var i = 0; i < 45; i++) { outv[i] = v[i]; }
}
