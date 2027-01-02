//! Уточнение потока сети по полным кадрам, раз на пару. Шаг наименьших квадратов (Lucas–Kanade): для каждой ячейки 4×4 по окну 8×8 сдвиг,
//! с которым яркости A и B, сдвинутых потоком в середину пары, сходятся лучше. Два шага: на 1/4 и на 1/2 размера; предел сдвига 3 и 1,5 точки.
//! Расчёт по correction() из RIFE-Next (playeriv65, MIT); его третий шаг, в полном размере, не взят: вдвое дороже остальных вместе, а даёт меньше четверти пользы.
//! Сдвиги хранятся в долях кадра: поток в A += u, в B -= u.
struct CU { base: vec2f, step: f32, limit: f32, ka: vec4f, kb: vec4f };      // base: размер, на котором считаем; ka, kb: где яркость в tA, tB (shrink)
const DAMPING = 4.0 / (255.0 * 255.0);      // к среднему квадрату наклона
const LUMA = vec4f(0.2126, 0.7152, 0.0722, 0.0);
const TILE = 8u;                            // ячеек на сторону рабочей группы
const SIDE = 38u;                           // точек на сторону с окнами крайних ячеек: 4 × TILE + 6
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tA: texture_2d<f32>;      // shrink, apply: кадр A; fit: яркости пары на уровне шага (r = A, g = B)
@group(0) @binding(2) var tB: texture_2d<f32>;
@group(0) @binding(3) var tf: texture_2d<f32>;      // поток сети
@group(0) @binding(4) var m4: texture_2d<f32>;      // сдвиги шага на 1/4 (или пусто)
@group(0) @binding(5) var m2: texture_2d<f32>;      // на 1/2 (apply)
@group(0) @binding(6) var out: texture_storage_2d<rgba16float, write>;
@group(0) @binding(7) var<storage, read> verdict: array<u32, 4>;
@group(0) @binding(8) var<uniform> c: CU;
@group(0) @binding(9) var tm: texture_2d<f32>;      // сомнение сети (g)

// яркости двух кадров пары вдвое меньше c.base: r = A, g = B. Несколько отсчётов, когда сам кадр больше базы
fn pairLuma(uv: vec2f) -> vec2f { return vec2f(dot(textureSampleLevel(tA, samp, uv, 0.0), c.ka), dot(textureSampleLevel(tB, samp, uv, 0.0), c.kb)); }
@compute @workgroup_size(8, 8) fn shrink(@builtin(global_invocation_id) g: vec3u) {
  if (any(g.xy >= textureDimensions(out)) || verdict[0] != 0u) { return; }
  let n = u32(c.step);
  var s = vec2f(0.0);
  for (var j = 0u; j < n; j++) {
    for (var i = 0u; i < n; i++) { s += pairLuma((vec2f(g.xy) + (vec2f(f32(i), f32(j)) + 0.5) / f32(n)) * 2.0 / c.base); }
  }
  textureStore(out, g.xy, vec4f(s / f32(n * n), 0.0, 0.0));
}

fn shift(m: texture_2d<f32>, at: vec2f, cell: f32) -> vec2f { return textureSampleLevel(m, samp, at / (cell * vec2f(textureDimensions(m))), 0.0).xy; }
// точка уровня: сумма яркостей сдвинутых кадров и их разность там, где обе внутри кадра
fn seen(p: vec2i, size: vec2i) -> vec2f {
  let pos = (vec2f(clamp(p, vec2i(0), size - 1)) + 0.5) * c.step;
  let u = shift(m4, pos, 16.0);
  let f = (textureSampleLevel(tf, samp, pos / c.base, 0.0) + vec4f(u, -u)) * c.base.xyxy;
  let a = pos + f.xy;
  let b = pos + f.zw;
  let inside = all(a >= vec2f(0.5)) && all(a <= c.base - 0.5) && all(b >= vec2f(0.5)) && all(b <= c.base - 0.5);
  let span = vec2f(size) * c.step;
  let x = textureSampleLevel(tA, samp, a / span, 0.0).r;
  let y = textureSampleLevel(tA, samp, b / span, 0.0).g;
  return vec2f(x + y, select(0.0, x - y, inside));
}
var<workgroup> part: array<vec2f, 1444>;      // SIDE × SIDE
@compute @workgroup_size(8, 8) fn fit(@builtin(workgroup_id) w: vec3u, @builtin(local_invocation_id) l: vec3u, @builtin(local_invocation_index) li: u32) {
  if (verdict[0] != 0u) { return; }
  let size = vec2i(ceil(c.base / c.step));
  let origin = vec2i(w.xy * TILE * 4u) - 3;
  for (var i = li; i < SIDE * SIDE; i += 64u) { part[i] = seen(origin + vec2i(vec2u(i % SIDE, i / SIDE)), size); }
  workgroupBarrier();
  let cell = w.xy * TILE + l.xy;
  if (any(cell >= textureDimensions(out))) { return; }
  var sum = vec3f(0.0);         // наклоны x, y и разность
  var sq = vec3f(0.0);          // xx, xy, yy
  var cr = vec2f(0.0);          // xr, yr
  for (var j = 0u; j < 8u; j++) {
    for (var i = 0u; i < 8u; i++) {
      let q = (l.y * 4u + j + 1u) * SIDE + l.x * 4u + i + 1u;
      let d = vec2f(part[q + 1u].x - part[q - 1u].x, part[q + SIDE].x - part[q - SIDE].x) / 2.0;
      let r = part[q].y;
      sum += vec3f(d, r);
      sq += vec3f(d.x * d.x, d.x * d.y, d.y * d.y);
      cr += d * r;
    }
  }
  sum /= 64.0;
  let xx = sq.x / 64.0 - sum.x * sum.x + DAMPING;
  let xy = sq.y / 64.0 - sum.x * sum.y;
  let yy = sq.z / 64.0 - sum.y * sum.y + DAMPING;
  let r = cr / 64.0 - sum.xy * sum.z;
  var u = vec2f(xy * r.y - yy * r.x, xy * r.x - xx * r.y) / (xx * yy - xy * xy);
  u *= min(1.0, c.limit / c.step / max(length(u), 1e-6));
  textureStore(out, cell, vec4f(u * c.step / c.base, 0.0, 0.0));
}

fn cA(uv: vec2f) -> vec3f { return textureSampleLevel(tA, samp, uv, 0.0).rgb; }
fn cB(uv: vec2f) -> vec3f { return textureSampleLevel(tB, samp, uv, 0.0).rgb; }
// сколько поправки снять: неподвижную надпись не сдвигаем
fn held(uv: vec2f) -> f32 {
  if (same(uv) <= 0.0) { return 0.0; }
  return same(uv) * stillNear(uv, 1.0 / vec2f(textureDimensions(tA)));
}
// поток сети плюс поправка в поток пары; где сеть сомневается, поправка гаснет
@compute @workgroup_size(8, 8) fn apply(@builtin(global_invocation_id) g: vec3u) {
  let dims = textureDimensions(tf);
  if (any(g.xy >= dims) || verdict[0] != 0u) { return; }
  let uv = (vec2f(g.xy) + 0.5) / vec2f(dims);
  let at = uv * c.base;
  var u = shift(m4, at, 16.0) + shift(m2, at, 8.0);
  if (length(u * c.base) < 0.25) { u = vec2f(0.0); }      // четверть точки не видна: не тратим на надписи
  else { u *= (1.0 - textureLoad(tm, g.xy, 0).g) * (1.0 - held(uv)); }
  textureStore(out, g.xy, textureLoad(tf, g.xy, 0) + vec4f(u, -u));
}
