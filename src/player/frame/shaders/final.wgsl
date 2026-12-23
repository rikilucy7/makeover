//! WGSL_FINAL: итог: снаружи кадра — зеркальное продолжение, LOD растёт с расстоянием, к краям плеера затухание
struct FU {
  canvas: vec2f, rpos: vec2f, rsize: vec2f, src: vec2f,
  lodK: f32, lodB: f32, maxLod: f32, fall: f32,
  gain: f32, sat: f32, spill: f32, cap: f32,
  flow: vec2f, pad0: f32, pad1: f32,
}
@group(0) @binding(0) var mt: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var<uniform> u: FU;
fn mir(x: f32) -> f32 {
  let t = abs(x);
  let f = t - 2.0 * floor(t * 0.5);
  return select(f, 2.0 - f, f > 1.0);
}
fn tap(uv: vec2f, lod: f32) -> vec3f {
  return textureSampleLevel(mt, smp, vec2f(mir(uv.x), mir(uv.y)), lod).rgb;
}
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn hl(uv: vec2f, lod: f32) -> vec3f {
  let c = tap(uv, lod);
  return c * smoothstep(0.08, 0.5, lum(c));
}
@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let uv0 = (p.xy - u.rpos) / u.rsize;
  let o = max(max(-uv0, uv0 - vec2f(1.0)), vec2f(0.0));
  let d = length(o * u.src);
  let uv = uv0 - u.flow * smoothstep(0.0, 36.0, d);
  let lod = clamp(u.lodB + log2(1.0 + d * u.lodK), 0.0, u.maxLod);
  let r = 0.6 * exp2(lod) / u.src;
  var c = 0.25 * (tap(uv + vec2f(r.x, 0.35 * r.y), lod) + tap(uv + vec2f(-0.35 * r.x, r.y), lod)
                + tap(uv + vec2f(-r.x, -0.35 * r.y), lod) + tap(uv + vec2f(0.35 * r.x, -r.y), lod));
  if (u.spill > 0.0) {
    // тёмные места почти не светят
    c = c * mix(1.0, 0.25 + 0.75 * smoothstep(0.01, 0.3, lum(c)), 0.6 * u.spill);
    if (d > 0.0) {
      // окно размытия растёт с расстоянием и прижато к кромке изнутри кадра;
      // мягкий порог по яркости берём от уже размытых отсчётов (цепочка и так есть, лишних проходов нет)
      let ls = clamp(2.0 + log2(1.0 + d / 6.0), 2.0, u.maxLod);
      let ed = clamp(uv0, vec2f(0.0), vec2f(1.0));
      let hr = 0.5 * exp2(ls) / u.src;
      let inward = select(vec2f(0.0), sign(vec2f(0.5) - ed), o > vec2f(0.0));
      let ec = clamp(ed + inward * hr, vec2f(0.0), vec2f(1.0));
      let em = 0.5 * (hl(ec + vec2f(0.5 * hr.x, 0.2 * hr.y), ls) + hl(ec - vec2f(0.5 * hr.x, 0.2 * hr.y), ls));
      let lam = 0.09 * max(u.src.x, u.src.y);
      let s = em * (u.spill * 1.4 * exp(-d / lam));
      // у самой кромки свет не складываем с зеркалом (иначе ступенька), дальше добавляем
      c = max(c, s) + 0.25 * smoothstep(0.0, 12.0, d) * min(c, s);
    }
  }
  let gl = max(u.rpos, vec2f(1.0));
  let gh = max(u.canvas - u.rpos - u.rsize, vec2f(1.0));
  let q = max(max((u.rpos - p.xy) / gl, (p.xy - u.rpos - u.rsize) / gh), vec2f(0.0));
  let dn = min(length(q), 1.0);
  let y = lum(c);
  let cs = max(mix(vec3f(y), c, u.sat), vec3f(0.0));
  let near = min(1.0, u.gain * 1.35);
  let g = mix(near, u.gain, smoothstep(0.0, 0.25, dn)) * (1.0 - 0.35 * u.fall * dn);
  let a = 1.0 - u.fall * smoothstep(0.0, 1.0, dn);
  var e = min(pow(cs, vec3f(1.0 / 2.2)) * g, vec3f(1.0));
  if (u.cap > 0.0) {
    // «Под сцену»: мягкий потолок яркости полос, не выше среднего по кадру
    e = e / pow(1.0 + pow(lum(e) / u.cap, 4.0), 0.25);
  }
  return vec4f(e * a, a);
}
