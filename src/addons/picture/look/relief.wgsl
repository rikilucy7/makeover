//! «Авто»: рельеф. Быстрый локальный Лаплас: пирамида p = log2(Y + TOE) и её девяти «деталей» вокруг опорных яркостей
//! (через 1 стоп от −8 до 0); три текстуры: (p, h0, h1, h2), (h3..h6), (h7, h8)
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var ca: texture_2d<f32>;          // уровень крупнее
@group(0) @binding(2) var cb: texture_2d<f32>;
@group(0) @binding(3) var cc: texture_2d<f32>;
@group(0) @binding(4) var fa: texture_2d<f32>;          // этот уровень
@group(0) @binding(5) var fb: texture_2d<f32>;
@group(0) @binding(6) var fc: texture_2d<f32>;
@group(0) @binding(7) var prev: texture_2d<f32>;        // рельеф крупнее
@group(0) @binding(8) var<uniform> amp: vec4f;          // x = сила полосы, y = 1: гасить в коже и расфокусе, z = 1: самая мелкая сетка
@group(0) @binding(9) var softT: texture_2d<f32>;       // (кожа, расфокус)

struct Pyr { @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f };
fn detail(d: vec4f) -> vec4f { return d * exp(-0.5 * d * d); }

@fragment fn lift(vin: VO) -> Pyr {
  let p = log2(textureLoad(ca, vec2i(vin.pos.xy), 0).b + TOE);
  let h = detail(vec4f(p + 8.0, p + 7.0, p + 6.0, p + 5.0));
  var o: Pyr;
  o.a = vec4f(p, h.xyz);
  o.b = detail(vec4f(p + 5.0, p + 4.0, p + 3.0, p + 2.0));
  o.c = vec4f(detail(vec4f(p + 1.0, p, 0.0, 0.0)).xy, 0.0, 0.0);
  return o;
}

// вдвое меньше: ядро [1 3 3 1] по каждой оси четырьмя билинейными выборками
@fragment fn shrink(vin: VO) -> Pyr {
  let t = 0.75 / vec2f(textureDimensions(fa));
  let q = array<vec2f, 4>(vin.uv + vec2f(-t.x, -t.y), vin.uv + vec2f(t.x, -t.y), vin.uv + vec2f(-t.x, t.y), vin.uv + vec2f(t.x, t.y));
  var o: Pyr;
  o.a = (textureSampleLevel(fa, samp, q[0], 0.0) + textureSampleLevel(fa, samp, q[1], 0.0) + textureSampleLevel(fa, samp, q[2], 0.0) + textureSampleLevel(fa, samp, q[3], 0.0)) * 0.25;
  o.b = (textureSampleLevel(fb, samp, q[0], 0.0) + textureSampleLevel(fb, samp, q[1], 0.0) + textureSampleLevel(fb, samp, q[2], 0.0) + textureSampleLevel(fb, samp, q[3], 0.0)) * 0.25;
  o.c = (textureSampleLevel(fc, samp, q[0], 0.0) + textureSampleLevel(fc, samp, q[1], 0.0) + textureSampleLevel(fc, samp, q[2], 0.0) + textureSampleLevel(fc, samp, q[3], 0.0)) * 0.25;
  return o;
}

// полоса Лапласа у двух ближайших к местной яркости опор, плюс всё, что крупнее
@fragment fn collapse(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let a = textureLoad(fa, q, 0);
  let g = clamp(a.r, -8.0, 0.0);
  let la = a - textureSampleLevel(ca, samp, vin.uv, 0.0);
  let lb = textureLoad(fb, q, 0) - textureSampleLevel(cb, samp, vin.uv, 0.0);
  let lc = textureLoad(fc, q, 0).rg - textureSampleLevel(cc, samp, vin.uv, 0.0).rg;
  let w0 = max(vec3f(0.0), vec3f(1.0) - abs(vec3f(g + 8.0, g + 7.0, g + 6.0)));
  let w1 = max(vec4f(0.0), vec4f(1.0) - abs(vec4f(g + 5.0, g + 4.0, g + 3.0, g + 2.0)));
  let w2 = max(vec2f(0.0), vec2f(1.0) - abs(vec2f(g + 1.0, g)));
  let d = dot(w0, la.gba) + dot(w1, lb) + dot(w2, lc);
  let s = textureSampleLevel(softT, samp, vin.uv, 0.0).rg;
  var out = amp.x * d * mix(1.0, softKeep(s), amp.y) + textureSampleLevel(prev, samp, vin.uv, 0.0).r;
  if (amp.z > 0.0) { out *= 1.0 - 0.4 * s.x; }         // на коже весь рельеф тише
  return vec4f(out, 0.0, 0.0, 1.0);
}
