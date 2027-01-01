//! FS_WARP: варп: кадр между A и B в фазе t
struct WU { a: vec4f, b: vec4f, c: vec4f, d: vec4f, e: vec4f };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var ta: texture_2d<f32>;
@group(0) @binding(2) var tb: texture_2d<f32>;
@group(0) @binding(3) var fab: texture_2d<f32>;
@group(0) @binding(4) var fba: texture_2d<f32>;
@group(0) @binding(5) var<uniform> w: WU;
@group(0) @binding(6) var<storage, read> fst: array<f32, 16>;
fn cA(uv: vec2f) -> vec3f { return textureSampleLevel(ta, samp, uv, 0.0).rgb; }
fn cB(uv: vec2f) -> vec3f { return textureSampleLevel(tb, samp, uv, 0.0).rgb; }
fn dist(a: vec3f, b: vec3f) -> f32 { return dot(abs(a - b), vec3f(0.3333)); }
fn cost(uv: vec2f, v: vec2f, t: f32) -> f32 {
  let o = w.c.xy * 2.0;
  let pa = -t * v;
  let pb = (1.0 - t) * v;
  var e = dist(cA(uv + pa), cB(uv + pb));
  e += dist(cA(uv + pa + vec2f(o.x, 0.0)), cB(uv + pb + vec2f(o.x, 0.0)));
  e += dist(cA(uv + pa - vec2f(o.x, 0.0)), cB(uv + pb - vec2f(o.x, 0.0)));
  return e * 0.3333;
}
fn cellV(c: vec2i, dm: vec2i) -> vec2f { return textureLoad(fab, clamp(c, vec2i(0), dm - vec2i(1)), 0).xy; }
// несогласие потока вперёд и назад (пиксели уровня потока): по f1 пришли в точку, обратный поток там должен вернуть назад
fn fbErr(fuv: vec2f, f1: vec2f) -> f32 {
  let bk = textureSampleLevel(fba, samp, fuv + (f1 * w.b.xy) * w.b.zw, 0.0).xy;
  return length(f1 + bk);
}
// шероховатость поля: наибольшая разница вектора с четырьмя соседними ячейками (край движущегося предмета, окклюзия)
fn rough(fuv: vec2f) -> f32 {
  let dm = vec2i(textureDimensions(fab));
  let c = clamp(vec2i(floor(fuv * vec2f(dm))), vec2i(0), dm - vec2i(1));
  let v = cellV(c, dm);
  return max(max(length(cellV(c + vec2i(1, 0), dm) - v), length(cellV(c - vec2i(1, 0), dm) - v)), max(length(cellV(c + vec2i(0, 1), dm) - v), length(cellV(c - vec2i(0, 1), dm) - v)));
}
// итог: цвет кадра между A и B. Здесь сегодня просто смешение «ближайший настоящий кадр» ↔ «варп»; сюда же подключается нейро-доработка
fn frcFinal(uv: vec2f, t: f32, fb: vec3f, bl: vec3f, conf: f32, vv: vec2f) -> vec3f {
  return mix(fb, bl, conf);
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let uv = vin.uv;
  let t = w.a.x;
  let a0 = cA(uv);
  let b0 = cB(uv);
  let fb = select(a0, b0, t >= 0.5);
  let gate = w.a.w * fst[1] * (1.0 - fst[11]);
  var o = fb;
  var moved = false;
  var vv = vec2f(0.0);
  if (gate > 0.001) {
    let fuv = uv * w.b.zw;
    let f1 = textureSampleLevel(fab, samp, fuv, 0.0).xy;
    let v0 = vec2f(0.0);
    let v1 = f1 * w.b.xy;
    let v2 = -textureSampleLevel(fba, samp, fuv, 0.0).xy * w.b.xy;
    let e0 = cost(uv, v0, t) * 0.9;
    let e1 = cost(uv, v1, t);
    let e2 = cost(uv, v2, t);
    var eb = e0;
    vv = v0;
    if (e1 < eb) { eb = e1; vv = v1; moved = true; }
    if (e2 < eb) { eb = e2; vv = v2; moved = true; }
    // уточнение: векторы четырёх ближайших ячеек по отдельности (на краю предмета смесь двух движений даёт ложный вектор, а один из соседей верный)
    if (w.a.y > 2.5) {
      let dm = vec2f(textureDimensions(fab));
      let cp = fuv * dm - vec2f(0.5);
      let c0 = vec2i(floor(cp));
      for (var kk = 0; kk < 4; kk++) {
        let cc = clamp(c0 + vec2i(kk % 2, kk / 2), vec2i(0), vec2i(dm) - vec2i(1));
        let va = textureLoad(fab, cc, 0).xy * w.b.xy;
        let vb = -textureLoad(fba, cc, 0).xy * w.b.xy;
        let ea = cost(uv, va, t);
        if (ea < eb) { eb = ea; vv = va; moved = true; }
        let ec = cost(uv, vb, t);
        if (ec < eb) { eb = ec; vv = vb; moved = true; }
      }
    }
    var cq = 1.0 - smoothstep(w.c.z * (1.0 - 0.5 * w.d.z), w.c.w * (1.0 - 0.4 * w.d.z), eb);
    if (moved) {
      let vm = length(f1);
      cq = cq * mix(1.0, 1.0 - smoothstep(w.e.x + 0.1 * vm, w.e.y + 0.1 * vm, fbErr(fuv, f1)), w.d.x);
      cq = cq * mix(1.0, 1.0 - smoothstep(w.e.z + 0.1 * vm, w.e.w + 0.1 * vm, rough(fuv)), w.d.y);
    }
    let conf = cq * gate;
    let bl = mix(cA(uv - t * vv), cB(uv + (1.0 - t) * vv), t);
    o = frcFinal(uv, t, fb, bl, conf, vv);
  }
  return vec4f(o, 1.0);
}
