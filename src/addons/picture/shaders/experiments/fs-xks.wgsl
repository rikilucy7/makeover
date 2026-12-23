//! FS_XKS: анаморфные полосы: источник, только пересвеченное ядро
@group(0) @binding(0) var hE: texture_2d<f32>;
@group(0) @binding(1) var hct: texture_2d<f32>;
@group(0) @binding(2) var h1t: texture_2d<f32>;
@group(0) @binding(3) var h0t: texture_2d<f32>;
fn kf(p: vec2i) -> vec4f {
  let sz = vec2i(textureDimensions(hE));
  let q = vec2i(p.x, clamp(p.y, 0, sz.y - 1));
  let m = textureLoad(hE, q, 0);
  let hc = textureLoad(hct, q, 0).rgb;
  let h1 = textureLoad(h1t, q, 0);
  let h0 = textureLoad(h0t, q, 0);
  let mx = max(hc.r, max(hc.g, hc.b));
  let col = toLin(hc / max(mx, 1e-3));
  // маска бликов без «купола» (купол занижает центр ядра и рвёт его пробежку); у лампы в тумане она ≈0,4, у точки с широким ореолом ≈0,09: берём как допуск
  // «это компактный источник» (стена и крупное светлое дают 0), а сила идёт от выбитых каналов
  let eS = smoothstep(0.02, 0.07, m.x) * (0.5 + 0.5 * smoothstep(0.05, 0.35, m.x));
  let k = eS * (0.10 * smoothstep(0.88, 0.98, h1.r) + 0.90 * smoothstep(0.30, 0.85, h0.g));
  return vec4f(col * k, k);
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  // замыкание по вертикали на ±1 блок: тёмная перекладина или рама в ядре не разрывает его на две полосы
  let q = vec2i(vin.pos.xy);
  let a = kf(q);
  let b = kf(q + vec2i(0, 1));
  let c = kf(q - vec2i(0, 1));
  return select(select(a, b, b.a > a.a), c, c.a > max(a.a, b.a));
}
