//! FS_WARP: кадр между A и B в положении x: ближайший настоящий кадр, сдвинутый по своему потоку; второй там, где фон закрыт, и частично там, где оба сошлись
struct WU { a: vec4f, b: vec4f, c: vec4f };      // a: x, -, карта трудности, поток пары годен; b: пиксель уровня потока в uv, uv в поток; c: пиксель кадра в uv
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var ta: texture_2d<f32>;
@group(0) @binding(2) var tb: texture_2d<f32>;
@group(0) @binding(3) var fab: texture_2d<f32>;
@group(0) @binding(4) var fba: texture_2d<f32>;
@group(0) @binding(5) var<uniform> w: WU;
@group(0) @binding(6) var<storage, read> fst: array<f32, 16>;
@group(0) @binding(7) var cnf: texture_2d<f32>;
fn cA(uv: vec2f) -> vec3f { return textureSampleLevel(ta, samp, uv, 0.0).rgb; }
fn cB(uv: vec2f) -> vec3f { return textureSampleLevel(tb, samp, uv, 0.0).rgb; }
fn cF(uv: vec2f, back: bool) -> vec3f { if (back) { return cB(uv); } return cA(uv); }
fn dist(a: vec3f, b: vec3f) -> f32 { return dot(abs(a - b), vec3f(0.3333)); }
// поток в долях кадра: от A к B, при back от B к A
fn flowAt(uv: vec2f, back: bool) -> vec2f {
  if (back) { return textureSampleLevel(fba, samp, uv * w.b.zw, 0.0).xy * w.b.xy; }
  return textureSampleLevel(fab, samp, uv * w.b.zw, 0.0).xy * w.b.xy;
}
// (годен поток от A, годен поток от B, насколько сдвигать)
fn conf(uv: vec2f) -> vec3f { return textureSampleLevel(cnf, samp, uv * w.b.zw, 0.0).xyz; }
// неподвижная надпись: в обоих кадрах тут одно и то же, и это край, а не ровное место
fn still(uv: vec2f) -> f32 {
  let o = w.c.xy * 1.5;
  let a = cA(uv);
  let edge = dist(cA(uv + vec2f(o.x, 0.0)), cA(uv - vec2f(o.x, 0.0))) + dist(cA(uv + vec2f(0.0, o.y)), cA(uv - vec2f(0.0, o.y)));
  return (1.0 - smoothstep(0.008, 0.03, dist(a, cB(uv)))) * smoothstep(0.12, 0.3, edge);
}
// откуда брать цвет в точке uv на расстоянии s (в долях пары) от своего кадра: два шага по собственному потоку кадра
fn pick(uv: vec2f, s: f32, back: bool) -> vec2f {
  var v = flowAt(uv, back);
  v = flowAt(uv - s * v, back);
  v = flowAt(uv - s * v, back);
  return uv - s * v;
}
// rgb: кадр, a: насколько здесь можно верить паре (для карты трудности)
fn warpAt(uv: vec2f) -> vec4f {
  let x = w.a.x;
  let back = x >= 0.5;
  let gate = w.a.w * fst[1] * (1.0 - fst[11]);
  if (w.a.z > 0.5) {
    // карта трудности: насколько в середине пары расходятся сдвинутые кадры (квадрат расхождения ≈ ошибка классики); a = 1 − трудность
    let y = pick(uv, 0.5, false);
    let n = pick(uv, 0.5, true);
    let o = vec2f(w.c.x * 2.0, 0.0);
    let e = (dist(cA(y), cB(n)) + dist(cA(y + o), cB(n + o)) + dist(cA(y - o), cB(n - o))) * 0.3333;
    return vec4f(0.0, 0.0, 0.0, 1.0 - min(1.0, e * e * 60.0));
  }
  if (gate <= 0.001) { return vec4f(cF(uv, back), 1.0); }
  let d = select(x, 1.0 - x, back);
  let stl = still(uv);
  let q = conf(uv).z * gate;
  // сомневаемся: меньше сдвиг, а не смесь двух кадров
  let s = d * q * (1.0 - stl);
  let y = pick(uv, s, back);
  var col = cF(y, back);
  if (s > 0.001) {
    let cy = conf(y);
    var okC = select(cy.x, cy.y, back);
    // в своём кадре под вектором надпись, а здесь её нет: не тащим букву за фоном
    if (length((y - uv) / w.c.xy) > 2.0) { okC *= 1.0 - still(y) * (1.0 - stl); }
    if (okC < 0.995) {
      // точка своего кадра пропадает в соседнем или вектор ложный: берём соседний, если там поток годен
      let n = pick(uv, 1.0 - s, !back);
      let cn = conf(n);
      col = mix(col, cF(n, !back), (1.0 - okC) * select(cn.x, cn.y, !back) * q);
    }
  }
  // оба сдвинутых кадра сошлись по цвету: подмешиваем второй (не больше половины среднего с весом по x), меньше шума и дрожания
  if (s > 0.001) {
    let m = pick(uv, (1.0 - d) * q * (1.0 - stl), !back);
    let cm = conf(m);
    let o = cF(m, !back);
    let agree = (1.0 - smoothstep(0.02, 0.06, dist(col, o))) * select(cm.x, cm.y, !back) * q;
    col = mix(col, o, d * agree * 0.5);
  }
  return vec4f(col, 1.0);
}
