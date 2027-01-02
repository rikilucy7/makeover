//! точная (кубическая) выборка кадра: общая для чистки зерна и плавности
  // кубическая выборка Киса за пять билинейных, at = место в точках кадра. Обычная выборка при дробном сдвиге мылит: мелкая фактура
  // тает (поры кожи). a: боковые доли, 0,5 = Catmull-Rom, больше = резче. Шейдеру нужен линейный сэмплер samp
  const wgslSharp = (a) => `fn sharp(img: texture_2d<f32>, at: vec2f) -> vec4f {
  let px = 1.0 / vec2f(textureDimensions(img));
  let c = floor(at - 0.5) + 0.5;
  let f = at - c;
  let w0 = f * (-${a} + f * (${2 * a} - ${a} * f));
  let w3 = f * f * (-${a} + ${a} * f);
  let w2 = f * (${a} + f * (${3 - 2 * a} - ${2 - a} * f));
  let w = 1.0 - w0 - w3;
  let a = (c - 1.0) * px;
  let b = (c + w2 / w) * px;
  let d = (c + 2.0) * px;
  let k = vec4f(w0.x * w.y, w3.x * w.y, w.x * w0.y, w.x * w3.y);
  let s = textureSampleLevel(img, samp, b, 0.0) * w.x * w.y
    + textureSampleLevel(img, samp, vec2f(a.x, b.y), 0.0) * k.x + textureSampleLevel(img, samp, vec2f(d.x, b.y), 0.0) * k.y
    + textureSampleLevel(img, samp, vec2f(b.x, a.y), 0.0) * k.z + textureSampleLevel(img, samp, vec2f(b.x, d.y), 0.0) * k.w;
  return s / (w.x * w.y + k.x + k.y + k.z + k.w);
}`;
