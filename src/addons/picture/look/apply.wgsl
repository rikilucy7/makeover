//! «Авто»: проявка пикселя одним шагом; вставляется в главный проход (LOOK.patch)
@group(0) @binding(6) var<uniform> lk: LK;
@group(0) @binding(7) var<storage, read> plan: Plan;
@group(0) @binding(8) var lkBase: texture_2d<f32>;       // основы (a1, b1, a2, b2)
@group(0) @binding(9) var lkMap: texture_2d<f32>;        // рельеф (a, b), сила мелкой детали, ядро источника
@group(0) @binding(10) var lkField: texture_2d<f32>;     // сдвиги палитры по (a, b)
@group(0) @binding(11) var lkSoft: texture_2d<f32>;      // (кожа, расфокус)

// шум этой ступени света: середины ступеней −8,5 … −0,5
fn noiseAt(x: f32) -> f32 {
  let t = clamp(x + 8.5, 0.0, 8.0);
  let i = min(u32(t), 7u);
  return mix(plan.noise[i], plan.noise[i + 1u], t - f32(i));
}
// «Краска»: свет убирается из слабых каналов, как в плёнке; самый сильный не растёт
fn dye(l: vec3f, s: f32) -> vec3f {
  let lab = oklab(l);
  let c = length(lab.yz);
  let m = max(l.r, max(l.g, l.b)) + 1e-5;
  let amt = s * smoothstep(0.15, 0.38, lab.x) * smoothstep(0.008, 0.05, c) * (1.0 - 0.75 * smoothstep(0.10, 0.24, c)) * (1.0 - 0.65 * skinOf(lab));
  let o = m * pow(max(l, vec3f(0.0)) / m + 1e-4, vec3f(1.0 + amt));
  return o * min(sqrt((luma(l) + 1e-5) / (luma(o) + 1e-5)), max(1.0 / m, 1.0));
}
// против исходника: оттенок не дальше 5°, плотность цвета не больше 1,22
fn keepColour(a: vec3f, o: vec3f) -> vec3f {
  let b = oklab(clamp(o, vec3f(0.0), vec3f(1.0)));
  let ca = length(a.yz);
  let cb = length(b.yz);
  let ha = atan2(a.z, a.y);
  let turn = (atan2(b.z, b.y) - ha + 9.4247780) % 6.2831853 - 3.1415927;
  let lim = radians(5.0);
  let h = ha + lim * tanh(turn / lim);
  // холодные и пурпурные слабые цвета это чаще кожа и стены в синем свете: им плотности не добавляется
  let warm = smoothstep(0.15, 0.6, 0.5 + 0.5 * cos(ha - 1.3));
  let top = 1.0 + 0.22 * warm;
  let dens = cb / max(b.x, 0.05) / max(ca / max(a.x, 0.05), 1e-4);
  var c = cb * min(1.0, top / max(dens, 1e-4));
  // поднятый контрастом свет не превращает бледный оттенок в краску
  let lifted = max(b.x / max(a.x, 0.05) - 1.0, 0.0);
  c /= 1.0 + 1.1 * lifted * (1.0 - smoothstep(0.08, 0.16, ca)) * (1.0 - 0.6 * warm);
  return toGamut(fromOklab(vec3f(b.x, c * cos(h), c * sin(h))));
}

fn lookApply(src: vec3f, uv: vec2f) -> vec3f {
  let s = lk.k.x;
  let lin = toLin(src);
  let Y = luma(lin);
  let x = log2(Y + EPS);
  let b = textureSampleLevel(lkBase, samp, uv, 0.0);
  let m = textureSampleLevel(lkMap, samp, uv, 0.0);
  let lab = oklab(lin);
  let soft = textureSampleLevel(lkSoft, samp, uv, 0.0).rg;
  let skin = soft.x;                                   // кожа по размытому цвету: без цветной крупы
  let base2 = b.z * x + b.w;
  // деталь или зерно: во сколько раз мелкое здесь сильнее шума этой яркости; граница крутая
  let d2 = x - b.x * x - b.y;
  let e2 = m.z * m.z;
  let ns = 1.8 * noiseAt(x);
  let r = e2 / (ns * ns + 1e-6);
  let w = r * r / (r * r + 1.0);
  let rel = m.x * (log2(Y + TOE) - (1.0 - w) * d2) + m.y;        // рельеф зерно не усиливает
  var big = planTone(base2, plan.piv, plan.top) + rel;
  if (big < 0.0) { big *= 1.0 - 0.5 * skin; }          // свет на лице растёт как везде, тень на нём мягче
  // мелкая деталь: в тёмных местах чуть сильнее; после силы 1 не растёт
  let fine = w * (1.0 + 0.4 * (1.0 - smoothstep(-5.5, -3.5, base2))) / (1.0 + e2 / 0.09) * softKeep(soft) * 0.35 * tanh(d2 / 0.35);
  var add = s * big + 1.5 * min(1.6 * s / (1.0 + 0.6 * s), 1.0) * fine;
  add = headroom(add * smoothstep(0.0, 0.012, toSrgb(vec3f(Y)).x), lin);       // чёрное остаётся чёрным
  var o = lin * exp2(add);

  // свет рельефа чуть теплее, тень чуть холоднее
  let lit = oklab(o);
  let t = tanh(rel / 0.5) * 0.014 * s * (1.0 - 0.7 * skin) * smoothstep(0.12, 0.35, lit.x) * smoothstep(0.008, 0.04, length(lit.yz));
  o = max(toGamut(fromOklab(lit + vec3f(0.0, 0.35 * t, t))), vec3f(0.0));

  let l = oklab(o);
  let shift = textureSampleLevel(lkField, samp, (l.yz + 0.24) / 0.48, 0.0).rg;
  let k = 0.9 * s * smoothstep(0.10, 0.30, l.x) * (1.0 - smoothstep(0.90, 0.98, l.x)) * (1.0 - 0.7 * skinOf(l));
  o = toGamut(fromOklab(vec3f(l.x, l.yz + shift * k)));
  o = dye(max(o, vec3f(0.0)), 0.6 * s);
  var out = toSrgb(clamp(keepColour(lab, o), vec3f(0.0), vec3f(1.0)));

  // рассеянное белое чуть отступает, только когда в кадре есть маленький настоящий источник
  let yo = luma(out);
  if (yo > 0.62) {
    let roll = 0.62 + 0.26 * tanh((yo - 0.62) / 0.26);
    out *= 1.0 + (roll / yo - 1.0) * plan.res * min(s, 1.0) * (1.0 - m.w);
  }
  return clamp(out, vec3f(0.0), vec3f(1.0));
}
