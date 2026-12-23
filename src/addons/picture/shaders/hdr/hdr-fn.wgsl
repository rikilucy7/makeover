//! HDR_FN: общие функции HDR: чтение карты и подъём яркости (${…} подставляет JS)
@group(0) @binding(3) var hm: texture_2d<f32>;
@group(0) @binding(4) var hg: texture_2d<f32>;
@group(0) @binding(5) var<storage, read> pkr: array<u32, 4>;
@group(0) @binding(6) var hD: texture_2d<f32>;
@group(0) @binding(9) var hC: texture_2d<f32>;
//@XDECL
${HDR_GAIN}
${HDR_W}
fn hdrLift(c: vec3f, uv: vec2f, left: bool) -> vec3f {
  if (left) { return c; }
  let m = textureSampleLevel(hm, samp, uv, 0.0);
  let dd = textureSampleLevel(hD, samp, uv, 0.0).r;     // глубина внутри яркого пятна (блоки от края)
  let w = hdrW(c, uv, m, f32(pkr[2]) * p.hdr3.x, f32(pkr[3]) * p.hdr3.x, p.hdr2.y, p.hdr3.y, p.hdr.z, dd);
  if (p.hdr2.x > 0.5) {
    // маска: серая картинка + красное = что поднимается блик-путём, жёлтое = огонь, голубое = вспышка (рост яркости),
    // синее = «разрешено контекстом, но пиксель ещё не в верхних яркостях»
    let ctxAny = clamp(max(max(m.x * m.y * HDR_BOOST, m.w), m.z) * w.zone, 0.0, 1.0);
    return vec3f(luma(c) * 0.3) + vec3f(0.95, 0.12, 0.05) * w.wS + vec3f(0.9, 0.7, 0.0) * w.wFire + vec3f(0.0, 0.85, 0.8) * w.wFl
      + vec3f(0.0, 0.18, 0.45) * ctxAny * (1.0 - max(w.lvl, w.lvlS));
  }
  var g = hdrGain(w.wS, max(w.wFire, w.wFl), p.hdr.y, p.hdr.x, p.hdr2.z, domeF(dd));
  var gl = textureSampleLevel(hg, samp, uv, 0.0).rgb * (p.hdr2.w * w.zone * min(w.fAtt, w.fAttT));
  var Kc = p.hdr.y;
  if (p.hdr5.y > 0.5) {
    // звук ↔ вспышка: только канал «Вспышка» (резкий рост яркости): при ударе в звуке свой потолок выше и свечение у вспышки сильнее,
    // без удара вспышка слабее. Блики и огонь (ровный, костёр) не трогаются: иначе огонь «дышал» бы под речь и музыку
    let dmF = domeF(dd);
    g = max(hdrGain(w.wS, w.wFire, p.hdr.y, p.hdr.x, p.hdr2.z, dmF), hdrGain(0.0, w.wFl * p.hdr4.w, p.hdr4.y, p.hdr.x, p.hdr2.z, dmF));
    gl *= 1.0 + (p.hdr4.z - 1.0) * clamp(m.z * 2.0 * w.zone, 0.0, 1.0);
    Kc = max(Kc, p.hdr4.y);
  }
  // противотень и предвспышка: окружение (неподнятые пиксели) темнее; поле hC = размытый подъём вокруг (σ ≈ 50 px видео)
  var dk = 0.0;
  if (p.hdr4.x > 0.0 || p.hdr5.x > 0.0) {
    let lf = clamp((g - 1.0) * 8.0, 0.0, 1.0);
    let fc = textureSampleLevel(hC, samp, uv, 0.0).r / max(p.hdr.y - 1.0, 0.1);
    dk = (p.hdr4.x * smoothstep(0.002, 0.06, fc) * (1.0 - smoothstep(0.55, 0.95, luma(c))) * w.zone + p.hdr5.x) * (1.0 - lf);
  }
  var xl = vec3f(0.0);
  //@XL
  let any = gl.r + gl.g + gl.b + xl.r + xl.g + xl.b;
  if (g <= 1.0001 && any < 1e-4) {
    if (dk > 0.0) { return toSrgb(toLin(c) * (1.0 - dk)); }
    return c;
  }
  var lin = toLin(c) * g;
  // цвет в середине купола уходит от тёплого края к белому: слабые каналы подтягиваются к сильному (яркость по сильному каналу не меняется)
  let wh = DOME_WHITE * domeD(dd) * clamp(max(w.wFire, w.wFl) * 1.5, 0.0, 1.0);
  lin = mix(lin, vec3f(max(lin.r, max(lin.g, lin.b))), wh);
  //@XHEAT
  let bl = lin + gl;
  // свечение не уводит в HDR диффузные пиксели: у неподнятых пикселей итог не выше 1.0 (или их собственного значения)
  let lifted = clamp((g - 1.0) * 8.0, 0.0, 1.0);
  var res = mix(min(bl, max(lin, vec3f(1.0))), min(bl, vec3f(Kc)), lifted);
  //@XADD
  return toSrgb(res * (1.0 - dk));
}
