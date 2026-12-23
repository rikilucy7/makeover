//! FS_ZONE: зоны: тайл 16×16 → (вес резкости, «буквы», лицо, огонь), сглаживание во времени
struct ZU { vw: f32, vh: f32, ema: f32, str: f32, hard: f32, p0: f32, p1: f32, p2: f32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var prevZ: texture_2d<f32>;
@group(0) @binding(3) var<uniform> zu: ZU;
fn skinOf(c: vec3f) -> f32 {
  let lab = oklab(toLin(c));
  let hue = atan2(lab.z, lab.y);
  let chroma = length(lab.yz);
  return smoothstep(0.30, 0.50, hue) * (1.0 - smoothstep(1.25, 1.45, hue))
       * smoothstep(0.015, 0.035, chroma) * (1.0 - smoothstep(0.16, 0.22, chroma))
       * smoothstep(0.25, 0.40, lab.x) * (1.0 - smoothstep(0.88, 0.97, lab.x));
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let o = vec2f(q) * 16.0;
  var Y: array<f32, 100>;
  var skinN = 0.0;
  var fireN = 0.0;
  for (var j = 0; j < 10; j++) {
    for (var i = 0; i < 10; i++) {
      let pp = o + vec2f(f32(2 * i - 2) + 0.5, f32(2 * j - 2) + 0.5);
      let c = textureSampleBaseClampToEdge(src, samp, pp / vec2f(zu.vw, zu.vh)).rgb;
      Y[j * 10 + i] = luma(c);
      if (i >= 2 && i <= 8 && j >= 2 && j <= 8 && (i & 1) == 0 && (j & 1) == 0) {
        let sk = skinOf(c);
        skinN += sk;
        let warm = c.r > c.g * 1.08 && c.g > c.b * 1.15 && (c.r - c.b) > 0.2 && luma(c) > 0.62;
        if (warm && sk < 0.3) { fireN += 1.0; }
      }
    }
  }
  var ymin = 1.0;
  var ymax = 0.0;
  for (var k = 0; k < 100; k++) { ymin = min(ymin, Y[k]); ymax = max(ymax, Y[k]); }
  var strong = 0.0;
  var hs = 0.0;
  var vs = 0.0;
  for (var j = 1; j < 9; j++) {
    for (var i = 1; i < 9; i++) {
      let gx = Y[j * 10 + i + 1] - Y[j * 10 + i - 1];
      let gy = Y[(j + 1) * 10 + i] - Y[(j - 1) * 10 + i];
      if (max(abs(gx), abs(gy)) > 0.05) { strong += 1.0; }
      if (abs(gx) > 0.10) { hs += 1.0; }
      if (abs(gy) > 0.10) { vs += 1.0; }
    }
  }
  let faceW = smoothstep(0.30, 0.70, skinN / 16.0);
  let fireW = smoothstep(0.12, 0.45, fireN / 16.0);
  let sharp = smoothstep(2.0, 8.0, strong);
  var zk = 1.0 - zu.str * (1.0 - sharp);
  zk = zk * (1.0 - 0.35 * zu.str * faceW) * (1.0 - 0.85 * zu.str * fireW);
  // «буквы»: штрихи в обе стороны, сильный контраст в тайле, но не сплошная фактура (камень, чешуя, трава дают штрихи везде)
  let text = smoothstep(1.0, 4.0, min(hs, vs)) * smoothstep(0.30, 0.50, ymax - ymin) * (1.0 - smoothstep(36.0, 50.0, strong)) * (1.0 - faceW) * (1.0 - fireW);
  let nw = vec4f(zk, text, faceW, fireW);
  if (zu.hard > 0.5) { return nw; }
  return mix(textureLoad(prevZ, q, 0), nw, zu.ema);
}
