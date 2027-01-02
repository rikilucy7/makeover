//! неподвижная надпись (общее у классики и нейросети; cA, cB объявляет сам шейдер)
fn dist(a: vec3f, b: vec3f) -> f32 { return dot(abs(a - b), vec3f(0.3333)); }
// в обоих кадрах тут одно и то же
fn same(uv: vec2f) -> f32 { return 1.0 - smoothstep(0.008, 0.03, dist(cA(uv), cB(uv))); }
// и это край, а не ровное место. px: пиксель кадра в uv
fn still(uv: vec2f, px: vec2f) -> f32 {
  let o = px * 1.5;
  let edge = dist(cA(uv + vec2f(o.x, 0.0)), cA(uv - vec2f(o.x, 0.0))) + dist(cA(uv + vec2f(0.0, o.y)), cA(uv - vec2f(0.0, o.y)));
  return same(uv) * smoothstep(0.12, 0.3, edge);
}
// надпись здесь или в 3 пикселях рядом: прикрывает и кайму вокруг букв
fn stillNear(uv: vec2f, px: vec2f) -> f32 {
  let o = px * 3.0;
  return max(still(uv, px), max(max(still(uv + vec2f(o.x, 0.0), px), still(uv - vec2f(o.x, 0.0), px)), max(still(uv + vec2f(0.0, o.y), px), still(uv - vec2f(0.0, o.y), px))));
}
