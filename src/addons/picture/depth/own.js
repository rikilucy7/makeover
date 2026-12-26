//! шейдеры, которых нет в «Ударе»: склейка с ходом камеры и проход краски по кадру «Картинки»
  // склейка: рисунок не похож на прошлый и изменилось много в обе стороны. Ход камеры: средний поток у краёв кадра. st: 0 cut, 10-11 камера, 22 возраст сцены
  // наплыв: соседние кадры похожи (4), а с кадром, по которому посчитана карта, общего уже нет (23 сходство, 24 разница)
  const CS_CUT = /* wgsl */ `
@group(0) @binding(0) var a: texture_2d<f32>;
@group(0) @binding(1) var b: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> st: array<f32, 32>;
@group(0) @binding(3) var<uniform> f: F;
@group(0) @binding(4) var fl: texture_2d<f32>;
@group(0) @binding(5) var old: texture_2d<f32>;             // миниатюра кадра карты
@group(0) @binding(6) var sm: texture_2d<f32>;              // этого кадра, такая же сглаженная
@compute @workgroup_size(1) fn cs() {
  var n = 0.0; var sa = 0.0; var sb = 0.0; var saa = 0.0; var sbb = 0.0; var sab = 0.0; var ad = 0.0; var ch = 0.0; var up = 0.0; var dn = 0.0;
  var c = vec2f(0.0); var cw = 0.0;
  let d2 = vec2f(textureDimensions(fl));
  for (var j = 0; j < 18; j++) { for (var i = 0; i < 32; i++) {
    let p = textureLoad(a, vec2i(i, j), 0); let q = textureLoad(b, vec2i(i, j), 0);
    n += 1.0; sa += p.a; sb += q.a; saa += p.a * p.a; sbb += q.a * q.a; sab += p.a * q.a;
    ad += abs(p.a - q.a);
    ch += length(p.rgb / (luma(p.rgb) + 0.02) - q.rgb / (luma(q.rgb) + 0.02));
    up += smoothstep(0.04, 0.12, p.a - q.a); dn += smoothstep(0.04, 0.12, q.a - p.a);
    let uv = (vec2f(f32(i), f32(j)) + 0.5) / vec2f(32.0, 18.0);
    let g = textureLoad(fl, vec2i(uv * d2), 0);
    let w = g.z * smoothstep(0.35, 0.8, max(abs(uv.x - 0.5), abs(uv.y - 0.5)) * 2.0);
    cw += w; c += g.xy * w;
  } }
  let ma = sa / n; let mb = sb / n;
  let cov = sab / n - ma * mb; let va = saa / n - ma * ma; let vb = sbb / n - mb * mb;
  let corr = (cov + 2e-4) / sqrt((va + 2e-4) * (vb + 2e-4));
  let twoSided = smoothstep(0.03, 0.12, min(up / n, dn / n));
  let score = smoothstep(0.75, 0.35, corr) * smoothstep(0.02, 0.06, ad / n) * mix(0.55, 1.0, twoSided) + 0.5 * smoothstep(0.35, 0.8, ch / n) * smoothstep(0.85, 0.5, corr);
  st[0] = select(0.0, 1.0, score > 0.5 || f.k.y > 0.5);
  st[1] = ma; st[4] = corr;
  var ms = 0.0; var ss = 0.0; var oa = 0.0; var oo = 0.0; var ao = 0.0; var od = 0.0;
  for (var j = 0; j < 18; j++) { for (var i = 0; i < 32; i++) { let p = textureLoad(sm, vec2i(i, j), 0).a; let q = textureLoad(old, vec2i(i, j), 0).a; ms += p; ss += p * p; oa += q; oo += q * q; ao += p * q; od += abs(p - q); } }
  let mo = oa / n; ms /= n;
  st[23] = (ao / n - ms * mo + 2e-4) / sqrt((ss / n - ms * ms + 2e-4) * (oo / n - mo * mo + 2e-4)); st[24] = od / n;
  let cm = c / max(cw, 0.01);
  st[10] = cm.x; st[11] = cm.y;
  st[22] = select(min(st[22] + f.t.y, 100.0), 0.0, st[0] > 0.5);
}`;
  // краска по кадру после главного прохода «Картинки» (mid в гамме, в альфе маска кожи). cap: исходный кадр в линейном цвете
  const FS_PAINT = /* wgsl */ `
struct Px { uv: vec2f, o: vec3f, cut: f32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var mid: texture_2d<f32>;
@group(0) @binding(2) var cap: texture_2d<f32>;
@group(0) @binding(3) var film_co: texture_2d<f32>;
@group(0) @binding(4) var film_cz: texture_2d<f32>;
@group(0) @binding(5) var film_foc: texture_2d<f32>;
@group(0) @binding(6) var film_mood: texture_2d<f32>;
@group(0) @binding(7) var film_air: texture_2d<f32>;
@group(0) @binding(8) var<uniform> U_film_planes: array<vec4f, 1>;
@group(0) @binding(9) var<storage, read> st: array<f32, 32>;
@group(0) @binding(10) var<uniform> f: F;
` + GRADE_PL + /* wgsl */ `
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let m = textureLoad(mid, vec2i(v.pos.xy), 0);
  // на паузе склейка не действует: кадр один, карта по нему (f.cam.x = 1)
  let p = Px(v.uv, textureSampleLevel(cap, samp, v.uv, 0.0).rgb, max(st[0], f.k.y) * (1.0 - f.cam.x));
  return vec4f(toEnc(planes_grade(toLin(m.rgb), p)), m.a);
}`;
