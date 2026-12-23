//! FS_MAIN: Разрешение обработки (= разрешение видео, а если экран меньше, то размер экрана): deband → чёткий цвет → тон (чёрная точка + тени) по гладкой основе → чёткость (3…
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var gab: texture_2d<f32>;
@group(0) @binding(3) var<uniform> p: P;
@group(0) @binding(4) var dht: texture_2d<f32>;
@group(0) @binding(5) var big: texture_2d<f32>;
fn px(uv: vec2f) -> vec3f { return textureSampleBaseClampToEdge(src, samp, uv).rgb; }

// Эта константа подменяется при сборке шейдера (mainPipe): в выключенном виде код не тратит ни одной инструкции
const TONE: bool = false;

// «Тон базы»: гамма, контраст (S-кривая), насыщенность. На нулях — тождество.
fn baseTone(c0: vec3f) -> vec3f {
  var c = clamp(c0, vec3f(0.0), vec3f(1.0));
  if (!TONE) { return c; }
  if (p.tone.x != 0.0) { c = pow(c, vec3f(exp2(-p.tone.x * 0.6))); }
  if (p.tone.y != 0.0) {
    let sc = c * c * (3.0 - 2.0 * c);
    c = c + (sc - c) * p.tone.y;
  }
  if (p.tone.z != 0.0) {
    let y = luma(c);
    c = vec3f(y) + (c - vec3f(y)) * (1.0 + p.tone.z);
  }
  return clamp(c, vec3f(0.0), vec3f(1.0));
}

// Чёткий цвет. Хрома 4:2:0 вдвое грубее яркости. Берём 4 ближайших отсчёта хромы (RGB в центрах хрома-текселей
// содержит чистую хрому того тексела), весим по билинейке и по похожести яркости на центральную (joint bilateral):
// цвет у контура не «растекается» через границу яркости. Далеко от контуров (confidence = 0) остаётся родная интерполяция.
fn chromaFix(c: vec3f, uv: vec2f) -> vec3f {
  let ws = vec2f(1.0) / p.texel;
  let cs = ceil(ws * 0.5);
  let u = uv * ws * 0.5 - vec2f(0.5);
  let k0 = floor(u);
  let f = u - k0;
  let uv0 = (k0 + vec2f(0.5)) / cs;
  let dx = vec2f(1.0 / cs.x, 0.0);
  let dy = vec2f(0.0, 1.0 / cs.y);
  let s00 = px(uv0);
  let s10 = px(uv0 + dx);
  let s01 = px(uv0 + dy);
  let s11 = px(uv0 + dx + dy);
  let y0 = luma(s00);
  let y1 = luma(s10);
  let y2 = luma(s01);
  let y3 = luma(s11);
  let yc = luma(c);
  let r0 = exp(-(y0 - yc) * (y0 - yc) * 100.0) + 0.03;
  let r1 = exp(-(y1 - yc) * (y1 - yc) * 100.0) + 0.03;
  let r2 = exp(-(y2 - yc) * (y2 - yc) * 100.0) + 0.03;
  let r3 = exp(-(y3 - yc) * (y3 - yc) * 100.0) + 0.03;
  let w0 = (1.0 - f.x) * (1.0 - f.y) * r0;
  let w1 = f.x * (1.0 - f.y) * r1;
  let w2 = (1.0 - f.x) * f.y * r2;
  let w3 = f.x * f.y * r3;
  let cdJ = ((s00 - vec3f(y0)) * w0 + (s10 - vec3f(y1)) * w1 + (s01 - vec3f(y2)) * w2 + (s11 - vec3f(y3)) * w3) / (w0 + w1 + w2 + w3);
  let cdB = (s00 - vec3f(y0)) * ((1.0 - f.x) * (1.0 - f.y)) + (s10 - vec3f(y1)) * (f.x * (1.0 - f.y))
          + (s01 - vec3f(y2)) * ((1.0 - f.x) * f.y) + (s11 - vec3f(y3)) * (f.x * f.y);
  let spread = max(max(abs(y0 - yc), abs(y1 - yc)), max(abs(y2 - yc), abs(y3 - yc)));
  let conf = smoothstep(0.02, 0.10, spread) * p.chromaK;
  // добавляем только поправку (joint bilateral − обычная билинейка по тем же отсчётам): на ровных местах она ≈ 0
  // и не зависит от обрезания насыщенных цветов; у контуров цвет сдвигается к стороне с похожей яркостью
  return c + (cdJ - cdB) * conf;
}

@fragment fn fs(vin: VO) -> @location(0) vec4f {
  var c = px(vin.uv);
  let craw = c;
  if (vin.uv.x < p.split && p.hdr.w < 0.5) { return vec4f(c, 0.0); }

  // deband: 4 соседа на случайном расстоянии; если все почти равны — это ступенька, сглаживаем
  if (p.debandThr > 0.0) {
    let h1 = hash(vin.pos.xy + vec2f(p.frame * 3.1, 0.0));
    let h2 = hash(vin.pos.yx + vec2f(0.0, p.frame * 5.7));
    let ang = h1 * 6.2831853;
    let r = mix(0.5, 1.0, h2) * p.debandRange;
    let dv = vec2f(cos(ang), sin(ang)) * r * p.texel;
    let pv = vec2f(-dv.y, dv.x);
    // один сосед уже отличается на порог: итог всё равно c, остальные выборки (дорогие: перевод YUV) не нужны
    let s1 = px(vin.uv + dv);
    let d1 = abs(s1 - c);
    if (max(d1.r, max(d1.g, d1.b)) < p.debandThr) {
      let s2 = px(vin.uv - dv);
      let d2 = abs(s2 - c);
      if (max(d2.r, max(d2.g, d2.b)) < p.debandThr) {
        let s3 = px(vin.uv + pv);
        let s4 = px(vin.uv - pv);
        let avg = (s1 + s2 + s3 + s4) * 0.25;
        let md = max(max(d1, d2), max(abs(s3 - c), abs(s4 - c)));
        let m = max(md.r, max(md.g, md.b));
        c = mix(c, avg, 1.0 - smoothstep(p.debandThr * 0.5, p.debandThr, m));
      }
    }
  }

  // коэффициент a guided filter ≈ «рядом есть перепады яркости»: на ровных местах (небо, стены) чёткий цвет и «Фактура»
  // не нужны, и 4+4 выборки кадра не тратим
  let ab = textureSampleLevel(gab, samp, vin.uv, 0.0).rg;
  if (p.chromaK > 0.0 && ab.x > 0.02) { c = chromaFix(c, vin.uv); }
  // внешняя текстура отдаёт RGB без обрезания: у насыщенных цветов бывают отрицательные значения, дальше они вредны
  c = clamp(c, vec3f(0.0), vec3f(1.0));

  // всё по нулям: цвет и яркость остаются как есть (без круга через OKLab и без дымки), экономим работу и ошибки округления
  if (p.detail <= 0.0 && p.shadowK <= 0.0 && p.blackPt <= 0.0 && p.vibr <= 0.0 && p.fine <= 0.0 && p.coarse <= 0.0 && p.dhOmega <= 0.0 && p.sharp <= 0.0) {
    return vec4f(baseTone(c), 0.0);
  }

  // guided filter: основа без ореолов (контуры держит), детали = кадр − основа
  let y = luma(c);
  let base = clamp(ab.x * y + ab.y, 0.0, 1.0);
  let detail = y - base;

  // тон считаем по основе, а не по пикселю: локальный контраст не страдает
  let bp = p.blackPt;
  var b2 = max(base - bp, 0.0) / (1.0 - bp);
  b2 = b2 + p.shadowK * b2 * pow(1.0 - b2, 4.0);
  // кожа: оттенок примерно 17–83° в OKLab, умеренная насыщенность, не самые тёмные и светлые места
  let lab = oklab(toLin(c));
  let hue = atan2(lab.z, lab.y);
  let chroma = length(lab.yz);
  let skin = smoothstep(0.30, 0.50, hue) * (1.0 - smoothstep(1.25, 1.45, hue))
           * smoothstep(0.015, 0.035, chroma) * (1.0 - smoothstep(0.16, 0.22, chroma))
           * smoothstep(0.25, 0.40, lab.x) * (1.0 - smoothstep(0.88, 0.97, lab.x));

  // слабую текстуру (поры, шум) почти не усиливаем, крупные перепады — как надо;
  // на коже, в пересветах и в самом чёрном усиление слабее
  let core = smoothstep(0.008, 0.03, abs(detail));
  let range = smoothstep(0.0, 0.05, b2) * (1.0 - smoothstep(0.85, 1.0, b2));
  let gain = p.detail * core * (1.0 - 0.8 * skin) * range;
  var yn = b2 + detail * (1.0 + gain) / (1.0 - bp);

  // многослойность: «Фактура» (3×3 на полном размере) и «Объём» (крупная яркость из кадра 1/16)
  if (p.fine > 0.0 && ab.x > 0.01) {
    let o = 0.5 * p.texel;
    let b3 = 0.25 * (luma(px(vin.uv + vec2f(-o.x, -o.y))) + luma(px(vin.uv + vec2f(o.x, -o.y)))
                   + luma(px(vin.uv + vec2f(-o.x, o.y))) + luma(px(vin.uv + vec2f(o.x, o.y))));
    let d1 = luma(craw) - b3;
    yn += p.fine * d1 * smoothstep(0.004, 0.02, abs(d1)) * (1.0 - 0.9 * skin) * range;
  }
  if (p.coarse > 0.0) {
    let band = base - textureSampleLevel(big, samp, vin.uv, 0.0).r;
    // большие перепады не трогаем: там у гаусса были бы ореолы
    yn += p.coarse * band * (1.0 - smoothstep(0.06, 0.22, abs(band))) * (1.0 - 0.7 * skin) * range;
  }
  yn = clamp(yn, 0.0, 1.0);

  // светлота меняется в OKLab, оттенок остаётся; насыщенность — только живые цвета
  let l2 = clamp(lab.x + (yn - y), 0.0, 1.0);
  var ab2 = lab.yz;
  if (p.vibr > 0.0) {
    // чем бледнее цвет, тем сильнее подтягиваем; насыщенные и серые почти не трогаем; кожу не трогаем
    let amt = p.vibr * (1.0 - smoothstep(0.06, 0.26, chroma)) * smoothstep(0.003, 0.03, chroma) * (1.0 - skin);
    ab2 = ab2 * (1.0 + amt);
  }
  var lin = fromOklab(vec3f(l2, ab2));
  // не выходим из гаммы жёстким обрезанием: сжимаем цвет к серому той же яркости
  let yl = clamp(luma(lin), 0.0, 1.0);
  let lo = min(lin.r, min(lin.g, lin.b));
  let hi = max(lin.r, max(lin.g, lin.b));
  var kc = 1.0;
  if (lo < 0.0) { kc = min(kc, yl / max(yl - lo, 1e-5)); }
  if (hi > 1.0) { kc = min(kc, (1.0 - yl) / max(hi - yl, 1e-5)); }
  lin = vec3f(yl) + (lin - vec3f(yl)) * kc;
  c = toSrgb(max(lin, vec3f(0.0)));

  // дымка: J = (I − A) / max(t, t0) + A. t = 1 − ω·D/A по тёмному каналу, уточнённому guided filter (гайд Y)
  if (p.dhOmega > 0.0) {
    let al = luma(p.dhA.rgb);
    let tb = textureSampleLevel(dht, samp, vin.uv, 0.0).rg;
    let dk = clamp((tb.x * y + tb.y) / al, 0.0, 1.0);
    var t = clamp(1.0 - p.dhOmega * dk, p.dhA.a, 1.0);
    t = mix(t, 1.0, 0.8 * skin);        // кожу почти не трогаем
    c = (c - p.dhA.rgb) / t + p.dhA.rgb;
  }
  return vec4f(baseTone(c), skin);   // в альфе — маска кожи для резкости
}
