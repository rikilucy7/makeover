//! Стиль картинки: один оператор в OKLab поверх готового кадра, пиксель сам по себе. Числа стиля: styles-data.js
struct Style {
  ch: vec4f,      // цветность тёплого, холодного, прочего; насыщенное темнее
  li: vec4f,      // контраст, середина, белое, доля ч/б
  tint: vec4f,    // подкраска теней (a, b) и светов (a, b) на единицу светлоты
  veil: vec4f,    // вуаль rgb в линейном свете; на сколько подкраска обходит кожу
  k: vec4f,       // x = сила 0..1, y = зерно с учётом силы, zw = поворот холодных оттенков (a, b)
  box: vec4f,     // кадр без вшитых чёрных полос, доли (x0, y0, x1, y1)
};
@group(0) @binding(17) var<uniform> sty: Style;

// доля вуали в точке: только внутри кадра. Рамка меряется по сетке 160×90, поэтому у её края чёрное вуали не получает
fn styleVeil(c: vec3f, uv: vec2f) -> f32 {
  let d = min(uv - sty.box.xy, sty.box.zw - uv) * vec2f(160.0, 90.0);
  let inside = min(d.x, d.y);
  if (inside >= 1.0) { return 1.0; }
  if (inside <= -1.0) { return 0.0; }
  return smoothstep(0.004, 0.03, max(c.r, max(c.g, c.b)));
}

fn styleApply(col: vec3f, uv: vec2f) -> vec3f {
  let c = clamp(col, vec3f(0.0), vec3f(1.0));
  let s = sty.k.x;
  let lin = toLin(c);
  let a = oklab(lin);
  var L = mix(a.x, pow(dot(lin, vec3f(0.38, 0.50, 0.12)), 1.0 / 3.0), sty.li.w);     // ч/б как плёнка с жёлтым фильтром
  var ab = a.yz * (1.0 - sty.li.w);
  // поворот холодных: небо и вода сдвигаются к оттенку стиля, кожа и огонь (другая половина круга) на месте; густой синий
  // сдвигается меньше, иначе красный упрётся в ноль и на небе будет виден излом
  let cold = max(-dot(ab, vec2f(0.57, 0.82)), 0.0);
  ab += cold / (1.0 + 100.0 * cold * cold) * sty.k.zw;
  // цветность: множитель плавно идёт по кругу оттенков (ось «кожа и огонь ↔ небо и вода»), самое насыщенное меняется меньше
  var C2 = dot(ab, ab);
  let h = dot(ab, vec2f(0.57, 0.82)) / sqrt(C2 + 1e-8);
  var g = mix(sty.ch.z, select(sty.ch.y, sty.ch.x, h > 0.0), h * h);
  g = select(g, 1.0 + (g - 1.0) / (1.0 + C2 / 0.03), g > 1.0);
  ab *= g;
  C2 *= g * g;
  // свет: одна гладкая кривая, концы на месте
  L = clamp(L * (1.0 - sty.ch.w * (1.0 - L * L) * C2 / (C2 + 0.02)), 0.0, 1.0);
  L = (L + L * (1.0 - L) * (sty.li.y + sty.li.x * (2.0 * L - 1.0))) * sty.li.z;
  // подкраска: доля от L, поэтому чёрное не красится; уже окрашенное в ту же сторону получает меньше
  let t = mix(sty.tint.xy, sty.tint.zw, smoothstep(0.25, 0.85, L));
  let along = max(dot(ab, t) / (length(t) + 1e-6), 0.0) / max(L, 0.05);
  let keep = 1.0 - sty.veil.w * max(h, 0.0) * sqrt(C2 / (C2 + 0.0025));
  ab += t * L * exp(-along / 0.09) * keep;
  let o = clamp(toGamut(fromOklab(mix(a, vec3f(L, ab), s))), vec3f(0.0), vec3f(1.0));
  let v = s * styleVeil(c, uv) * sty.veil.rgb;
  return toSrgb(o * (1.0 - v) + v);
}

// зерно стиля в точках экрана: одно на три канала, громче в полутонах, в чёрном и белом его нет; меняется с кадром фильма
fn styleGrain(c: vec3f, pos: vec2f, frame: f32) -> vec3f {
  let l = clamp(luma(c), 0.0, 1.0);
  let n = softGrain(pos, vec2f(frame * 23.0, frame * 11.0));
  return clamp(c + vec3f(n * sty.k.y * 4.0 * l * (1.0 - l)), vec3f(0.0), max(c, vec3f(1.0)));
}
