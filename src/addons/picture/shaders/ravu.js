//! увеличение «RAVU, резче»: RAVU-Lite r2, шейдер и готовые веса
  /*
   * RAVU-Lite r2 (Rapid and Accurate Video Upscaling), bjin/mpv-prescalers, GNU LGPL v3 или новее.
   * Анализ градиента и таблица весов (официальные веса ravu-lite-r2, сжаты до f16) перенесены с GLSL на WGSL без изменения алгоритма.
   * Исходник и текст лицензии: https://github.com/bjin/mpv-prescalers . Copyright (C) bjin и участники проекта.
   * Эта часть распространяется на условиях LGPL-3.0-or-later: https://www.gnu.org/licenses/lgpl-3.0.html
   */
  // шаг 2 (выбор из сетки 2x) в итоговом проходе, вместо scaled(); сетка лежит в binding 10
  const SC_RAVU = /* wgsl */ `
@group(0) @binding(10) var rv: texture_2d<f32>;
fn vg(ix: i32, iy: i32) -> f32 {
  let sz = vec2i(textureDimensions(tex));
  let cx = clamp(ix, 0, 2 * sz.x - 1);
  let cy = clamp(iy, 0, 2 * sz.y - 1);
  let v = textureLoad(rv, vec2i(cx >> 1, cy >> 1), 0);
  let k = (cx & 1) * 2 + (cy & 1);
  return select(select(select(v.x, v.y, k == 1), v.z, k == 2), v.w, k == 3);
}
fn scaled(uv: vec2f) -> vec3f {
  let ws = vec2f(textureDimensions(tex));
  let cb = tx(uv);
  let v = uv * ws * 2.0 - vec2f(0.5);
  let fl = floor(v);
  let f = v - fl;
  let ix = i32(fl.x);
  let iy = i32(fl.y);
  var yr = 0.0;
  if (max(f.x, f.y) < 0.002) {
    yr = vg(ix, iy);
  } else {
    let wx = wts(f.x, 1.0);
    let wy = wts(f.y, 1.0);
    for (var j = 0; j < 4; j++) {
      var row = 0.0;
      for (var i = 0; i < 4; i++) { row += vg(ix - 1 + i, iy - 1 + j) * wx[i]; }
      yr += row * wy[j];
    }
  }
  yr = clamp(yr, 0.0, 1.0);
  return mix(cb, cb + vec3f(yr - luma(cb)), p.scl.y);
}`;

  const RAVU_ROWS = 288;
  const RAVU = { cols: 5, lut: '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' };
  // шаг 1: четыре подпикселя 2x на каждый пиксель кадра
  const RAVU_WGSL = /* wgsl */ `
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var lut: texture_2d<f32>;
fn ld(q: vec2i, o: vec2i) -> f32 {
  let sz = vec2i(textureDimensions(tex));
  return luma(clamp(textureLoad(tex, clamp(q + o, vec2i(0), sz - vec2i(1)), 0).rgb, vec3f(0.0), vec3f(1.0)));
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let luma0 = ld(q, vec2i(-1, -1));
  let luma1 = ld(q, vec2i(-1, 0));
  let luma2 = ld(q, vec2i(-1, 1));
  let luma3 = ld(q, vec2i(0, -1));
  let luma4 = ld(q, vec2i(0, 0));
  let luma5 = ld(q, vec2i(0, 1));
  let luma6 = ld(q, vec2i(1, -1));
  let luma7 = ld(q, vec2i(1, 0));
  let luma8 = ld(q, vec2i(1, 1));
  var abd = vec3f(0.0);
  var gx = 0.0;
  var gy = 0.0;
  gx = (luma3-luma0);
  gy = (luma1-luma0);
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.1018680644198163;
  gx = (luma4-luma1);
  gy = (luma2-luma0)/2.0;
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.11543163961422666;
  gx = (luma5-luma2);
  gy = (luma2-luma1);
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.1018680644198163;
  gx = (luma6-luma0)/2.0;
  gy = (luma4-luma3);
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.11543163961422666;
  gx = (luma7-luma1)/2.0;
  gy = (luma5-luma3)/2.0;
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.13080118386382833;
  gx = (luma8-luma2)/2.0;
  gy = (luma5-luma4);
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.11543163961422666;
  gx = (luma6-luma3);
  gy = (luma7-luma6);
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.1018680644198163;
  gx = (luma7-luma4);
  gy = (luma8-luma6)/2.0;
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.11543163961422666;
  gx = (luma8-luma5);
  gy = (luma8-luma7);
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.1018680644198163;
  let a = abd.x;
  let b = abd.y;
  let d = abd.z;
  let T = a + d;
  let D = a * d - b * b;
  let delta = sqrt(max(T * T / 4.0 - D, 0.0));
  let L1 = T / 2.0 + delta;
  let L2 = max(T / 2.0 - delta, 0.0);
  let sqrtL1 = sqrt(L1);
  let sqrtL2 = sqrt(L2);
  let th = atan2(L1 - a, b) + 3.141592653589793;
  let theta = select(th - 3.141592653589793 * floor(th / 3.141592653589793), 0.0, abs(b) < 1.192092896e-7);
  let lambda = sqrtL1;
  let mu = select((sqrtL1 - sqrtL2) / (sqrtL1 + sqrtL2), 0.0, sqrtL1 + sqrtL2 < 1.192092896e-7);
  let angle = min(floor(theta * 24.0 / 3.141592653589793), 23.0);
  let strength = select(select(0.0, 1.0, lambda >= 0.004), select(2.0, 3.0, lambda >= 0.05), lambda >= 0.016);
  let coherence = select(select(0.0, 1.0, mu >= 0.25), 2.0, mu >= 0.5);
  let row = i32((angle * 4.0 + strength) * 3.0 + coherence);
  var res = vec4f(0.0);
  var w = vec4f(0.0);
  w = textureLoad(lut, vec2i(0, row), 0);
  res += luma0 * w + luma8 * w.wzyx;
  w = textureLoad(lut, vec2i(1, row), 0);
  res += luma1 * w + luma7 * w.wzyx;
  w = textureLoad(lut, vec2i(2, row), 0);
  res += luma2 * w + luma6 * w.wzyx;
  w = textureLoad(lut, vec2i(3, row), 0);
  res += luma3 * w + luma5 * w.wzyx;
  w = textureLoad(lut, vec2i(4, row), 0);
  res += luma4 * w;
  res = clamp(res, vec4f(0.0), vec4f(1.0));
  return res;
}`;
  const b64 = (s) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
  function ravuTable(device) {
    const t = device.createTexture({ size: [RAVU.cols, RAVU_ROWS], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    device.queue.writeTexture({ texture: t }, b64(RAVU.lut), { bytesPerRow: RAVU.cols * 8 }, [RAVU.cols, RAVU_ROWS]);
    return t;
  }
