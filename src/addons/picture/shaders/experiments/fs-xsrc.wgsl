//! FS_XSRC: источники: (энергия огня и вспышки, энергия бликов, излучатели для лучей: огонь, блики, вспышка и очень яркие крупные зоны (небо, окна))
struct XO { @location(0) f: vec4f, @location(1) s: vec4f, @location(2) e: vec4f };
@group(0) @binding(0) var hE: texture_2d<f32>;
@group(0) @binding(1) var hct: texture_2d<f32>;
@group(0) @binding(2) var h1t: texture_2d<f32>;
@group(0) @binding(3) var h0t: texture_2d<f32>;
@group(0) @binding(4) var hwt: texture_2d<f32>;      // окружение σ ≈ 24 px: (средняя яркость, …)
@fragment fn fs(vin: VO) -> XO {
  let q = vec2i(vin.pos.xy);
  let m = textureLoad(hE, q, 0);                      // (блики, купол, вспышка, огонь)
  let hc = textureLoad(hct, q, 0).rgb;
  let h1 = textureLoad(h1t, q, 0);
  let h0 = textureLoad(h0t, q, 0);
  let mx = max(hc.r, max(hc.g, hc.b));
  let col = toLin(hc / max(mx, 1e-3));                // цвет горячих пикселей блока, нормирован
  let eF = max(m.z, m.w);
  let eS = clamp(m.x * m.y * 1.6, 0.0, 1.0);
  // очень яркая крупная зона заметно ярче окружения (окно в тёмной комнате, просвет неба над горизонтом); белая стена и сплошное небо излучателем не считаются
  let zb = smoothstep(0.78, 0.90, h0.r) * smoothstep(0.88, 0.96, h1.r) * smoothstep(0.15, 0.35, h0.r - textureLoad(hwt, q, 0).r) * 0.45;
  let eE = max(max(eF, eS), zb);
  var o: XO;
  o.f = vec4f(col * eF * 3.0, eF);
  o.s = vec4f(col * eS * 3.0, eS);
  o.e = vec4f(col * eE * 3.0, eE);
  return o;
}
