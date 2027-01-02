//! «Авто»: служебные фильтры: уменьшение вдвое, гаусс, guided filter (основы кадра и перенос рельефа по контурам)
struct F { dir: vec2i, eps: f32, pad: f32, sigma: vec4f };
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var<uniform> f: F;
@group(0) @binding(2) var tex2: texture_2d<f32>;
@group(0) @binding(3) var samp: sampler;
const MID: f32 = 4.5;          // яркость в стопах хранится около нуля: так квадраты не теряют точность
const PMID: f32 = 4.0;

fn at(t: texture_2d<f32>, q: vec2i) -> vec4f { return textureLoad(t, clamp(q, vec2i(0), vec2i(textureDimensions(t)) - 1), 0); }

// гаусс по одной оси, у каждого канала своя ширина
@fragment fn blur(vin: VO) -> @location(0) vec4f {
  let p = vec2i(vin.pos.xy);
  let r = i32(ceil(max(f.sigma.x, max(f.sigma.y, max(f.sigma.z, f.sigma.w))) * 3.0));
  let k = vec4f(0.5) / max(f.sigma * f.sigma, vec4f(1e-4));
  var s = vec4f(0.0);
  var w = vec4f(0.0);
  for (var i = -r; i <= r; i++) {
    let g = exp(-f32(i * i) * k);
    s += at(tex, p + f.dir * i) * g;
    w += g;
  }
  return s / w;
}
@fragment fn down(vin: VO) -> @location(0) vec4f {
  let p = vec2i(vin.pos.xy) * 2;
  return (at(tex, p) + at(tex, p + vec2i(1, 0)) + at(tex, p + vec2i(0, 1)) + at(tex, p + vec2i(1, 1))) * 0.25;
}
// вдвое меньше кадра анализа: (x, x², гамма-яркость, разброс x внутри клетки)
@fragment fn moments(vin: VO) -> @location(0) vec4f {
  let p = vec2i(vin.pos.xy) * 2;
  var s = vec4f(0.0);
  for (var i = 0; i < 4; i++) {
    let v = at(tex, p + vec2i(i & 1, i >> 1));
    let x = v.r + MID;
    s += vec4f(x, x * x, v.a, v.g);
  }
  return s * 0.25;
}
// коэффициенты guided filter самого по себе: основа = a·x + b
@fragment fn coef(vin: VO) -> @location(0) vec4f {
  let m = textureLoad(tex, vec2i(vin.pos.xy), 0).rg;
  let v = max(m.y - m.x * m.x, 0.0);
  let a = v / (v + f.eps);
  return vec4f(a, (1.0 - a) * (m.x - MID), 0.0, 1.0);
}
// основы σ 5 и σ 22 в одной текстуре
@fragment fn join(vin: VO) -> @location(0) vec4f {
  return vec4f(textureSampleLevel(tex, samp, vin.uv, 0.0).rg, textureSampleLevel(tex2, samp, vin.uv, 0.0).rg);
}
// где рельеф и мелкое гасятся: r = кожа (по среднему цвету), g = расфокус. tex = моменты, размытые σ5; tex2 = средний цвет
@fragment fn soft(vin: VO) -> @location(0) vec4f {
  let m = textureLoad(tex, vec2i(vin.pos.xy), 0);
  let wide = max(m.g - m.r * m.r, 0.0);                 // разброс вокруг
  let inside = m.a / (m.a + wide + 1e-4);               // какая его доля внутри клетки: в расфокусе почти никакой
  let far = (1.0 - smoothstep(0.01, 0.05, inside)) * smoothstep(0.002, 0.01, wide);
  return vec4f(skinOf(oklab(toLin(textureSampleLevel(tex2, samp, vin.uv, 0.0).rgb))), far, 0.0, 1.0);
}
// перенос рельефа по контурам: tex = разбор кадра, tex2 = рельеф; моменты (p, D, p·D, p²)
@fragment fn pairs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy) * 2;
  var s = vec4f(0.0);
  for (var i = 0; i < 4; i++) {
    let o = q + vec2i(i & 1, i >> 1);
    let p = log2(at(tex, o).b + TOE) + PMID;
    let d = at(tex2, o).r;
    s += vec4f(p, d, p * d, p * p);
  }
  return s * 0.25;
}
// D ≈ a·p + b
@fragment fn fit(vin: VO) -> @location(0) vec4f {
  let m = textureLoad(tex, vec2i(vin.pos.xy), 0);
  let a = (m.z - m.x * m.y) / (max(m.w - m.x * m.x, 0.0) + f.eps);
  return vec4f(a, m.y - a * m.x + a * PMID, 0.0, 1.0);
}
// всё, что главному проходу нужно на сетке анализа: перенос рельефа, сила мелкой детали, ядро источника
@fragment fn pack(vin: VO) -> @location(0) vec4f {
  let ab = textureSampleLevel(tex, samp, vin.uv, 0.0).rg;
  let m = textureSampleLevel(tex2, samp, vin.uv, 0.0).rg;
  return vec4f(ab, sqrt(max(m.x, 0.0)), clamp(m.y * 1.6, 0.0, 1.0));
}
