//! Цвет: перевод в линейный свет, OKLab и признак кожи (общие для «Картинки» и чистки зерна)
fn toLin(c: vec3f) -> vec3f { return select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(0.04045)); }
fn oklab(c: vec3f) -> vec3f {
  let l = 0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b;
  let m = 0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b;
  let s = 0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b;
  let q = pow(max(vec3f(l, m, s), vec3f(0.0)), vec3f(1.0 / 3.0));
  return vec3f(0.2104542553 * q.x + 0.7936177850 * q.y - 0.0040720468 * q.z,
               1.9779984951 * q.x - 2.4285922050 * q.y + 0.4505937099 * q.z,
               0.0259040371 * q.x + 0.7827717662 * q.y - 0.8086757660 * q.z);
}
// кожа: оттенок примерно 17–83° в OKLab, умеренная насыщенность, не самые тёмные и светлые места
fn skinOf(lab: vec3f) -> f32 {
  let hue = atan2(lab.z, lab.y);
  let chroma = length(lab.yz);
  return smoothstep(0.30, 0.50, hue) * (1.0 - smoothstep(1.25, 1.45, hue))
       * smoothstep(0.015, 0.035, chroma) * (1.0 - smoothstep(0.16, 0.22, chroma))
       * smoothstep(0.25, 0.40, lab.x) * (1.0 - smoothstep(0.88, 0.97, lab.x));
}
