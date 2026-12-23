//! CS_HPLAN: сменился ли план за последние ~0,5 с (наплыв склейкой не считается: за один кадр меняется мало). 1 поток
//! сравнивает крупный рисунок кадра с рисунком до 0,5 с назад нормированной корреляцией: вспышка рисунок сохраняет, другой план нет
struct R { stride: u32, head: u32, back: u32, adv: u32, slots: u32, hard: u32, inv: f32, pa: u32 };
@group(0) @binding(0) var<storage, read_write> cc: array<u32, 4>;   // (изменённые блоки, план сменился 0..65535, карту взять заново, —)
@group(0) @binding(1) var<storage, read_write> ring: array<f32>;    // [0] = сколько записей назад был последний сброс, дальше кольцо рисунков
@group(0) @binding(2) var<uniform> r: R;
// (корреляция с рисунком на b записей раньше, доля светлых клеток в нём)
fn cmp(b: u32) -> vec2f {
  let o = 4u + r.head * r.stride;
  let p = 4u + ((r.head + r.slots - b) % r.slots) * r.stride;
  let n = f32(r.stride);
  var ma = 0.0; var mb = 0.0; var lit = 0.0;
  for (var i = 0u; i < r.stride; i++) { ma += ring[o + i]; mb += ring[p + i]; lit += select(0.0, 1.0, ring[p + i] > 0.4); }
  ma /= n; mb /= n;
  var ab = 0.0; var aa = 0.0; var bb = 0.0;
  for (var i = 0u; i < r.stride; i++) {
    let a = ring[o + i] - ma; let c = ring[p + i] - mb;
    ab += a * c; aa += a * a; bb += c * c;
  }
  return vec2f(ab / sqrt(aa * bb + 1e-6), lit / n);
}
@compute @workgroup_size(1)
fn cs() {
  let cut = smoothstep(0.45, 0.65, f32(cc[0]) * r.inv) > 0.5;
  var age = min(ring[0] + f32(r.adv), 1000.0);
  var plan = 0.0;
  var fresh = r.hard > 0u;
  if (fresh) {
    age = 0.0;
  } else if (cut) {
    // после склейки сравниваем только кадры нового плана; карту начинаем заново, если рисунок и правда другой (крупный взрыв рисунок сохраняет)
    fresh = cmp(1u).x < 0.5;
    age = 0.0;
  } else {
    let b = min(r.back, u32(age));
    if (b > 0u) {
      // силуэт оставляет только светлый прошлый план; из темноты вспышка гореть должна
      let c = cmp(b);
      plan = (1.0 - smoothstep(0.35, 0.50, c.x)) * smoothstep(0.02, 0.06, c.y);
      fresh = plan > 0.5;
    }
  }
  ring[0] = age;
  cc[1] = u32(plan * 65535.0 + 0.5);
  cc[2] = select(0u, 1u, fresh);
}
