//! HC_CTX: контексты (общая часть карты и отладки под курсором)
struct HF { th: f32, pres: f32, con: f32, txt: f32, spec: f32, comp: f32, mk: f32, bump: f32, fireCtx: f32, gate: f32, loc: f32, flash: f32, ha: f32, bg: f32, c1: f32, ring: f32, src: f32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var h0t: texture_2d<f32>;
@group(0) @binding(2) var hwt: texture_2d<f32>;
@group(0) @binding(3) var opt: texture_2d<f32>;
@group(0) @binding(4) var h1t: texture_2d<f32>;
@group(0) @binding(5) var hbt: texture_2d<f32>;
fn hcF(q: vec2i, uv: vec2f, gm: f32, gc: f32, full: bool) -> HF {
  let h0 = textureLoad(h0t, q, 0);                    // блок 4×4: (средняя, выбитые, яркие, перепады)
  let hw = textureSampleLevel(hwt, samp, uv, 0.0);    // то же, размыто σ ≈ 24 пикселя видео: «что вокруг»
  let op = textureLoad(opt, q, 0).r;                  // открытие максимума B: остаётся только крупное
  let hb = textureLoad(h1t, q, 0);                    // (максимум B, скачок яркости, блок-огонь, рост яркости)
  let hbw = textureSampleLevel(hbt, samp, uv, 0.0);   // то же, размыто
  var f: HF;
  // небольшое яркое пятно: на сколько оно выше своего фона (фон = открытие, то есть то, что осталось после удаления мелкого).
  // Крупное светлое (окно, стена, небо) выше фона не поднимается: th ≈ 0
  let mxb = hb.r;
  // у лампы со свечением открытие видит ореол как «фон»: тогда фоном считаем среднюю яркость вокруг (если открытие не говорит «большой светлый объект»)
  f.bg = mix(min(op, hw.r), op, smoothstep(0.55, 0.75, op));
  f.th = smoothstep(0.25, 0.55, mxb - f.bg);
  // скопление из ≥ 2–3 ярких пикселей (одиночные яркие точки шума и артефакты сжатия не считаются)
  f.pres = smoothstep(0.08, 0.22, h0.b);
  // контраст с окружением
  f.con = smoothstep(0.04, 0.20, h0.r - hw.r);
  // текст/субтитры: вокруг много тонких перепадов в одной области. Берём максимум по соседним отсчётам (расширяем область текста на ~24 px),
  // иначе первые и последние буквы строки, у которых текст только с одной стороны, остаются неотмеченными
  let tw = 1.0 / vec2f(textureDimensions(hwt));
  f.ha = max(max(hw.a, textureSampleLevel(hwt, samp, uv + vec2f(1.5 * tw.x, 0.0), 0.0).a), max(textureSampleLevel(hwt, samp, uv - vec2f(1.5 * tw.x, 0.0), 0.0).a,
           max(textureSampleLevel(hwt, samp, uv + vec2f(0.0, tw.y), 0.0).a, textureSampleLevel(hwt, samp, uv - vec2f(0.0, tw.y), 0.0).a)));
  f.txt = smoothstep(0.012, 0.04, f.ha);
  // блик = пик почти до белого: у отсвета на ткани и листьев максимум канала ниже, он тусклее (0,6–0,85)
  f.spec = smoothstep(0.84, 0.92, mxb);
  // блик остаётся, только если все прочие множители не ноль: тогда (и в отладке) берём 17 отсчётов компактности и вытянутости
  let pre = f.th * f.pres * f.con * f.spec * (1.0 - f.txt);
  if (full || pre > 0.0) {
    // компактность: у точки и лампы яркие блоки занимают малую долю окружения, у вытянутой полосы (край формы, лямка) заметно больше.
    // c1 = доля ярких в окне ≈ 5×5 блоков (9 отсчётов), c2 = доля в окружении σ ≈ 24 px; у пятна c1/c2 велико (≥ 3), у полосы около 1
    let t0 = 1.0 / vec2f(textureDimensions(h0t));
    f.c1 = (textureSampleLevel(h0t, samp, uv, 0.0).b + textureSampleLevel(h0t, samp, uv + vec2f(2.0 * t0.x, 0.0), 0.0).b + textureSampleLevel(h0t, samp, uv - vec2f(2.0 * t0.x, 0.0), 0.0).b
      + textureSampleLevel(h0t, samp, uv + vec2f(0.0, 2.0 * t0.y), 0.0).b + textureSampleLevel(h0t, samp, uv - vec2f(0.0, 2.0 * t0.y), 0.0).b
      + textureSampleLevel(h0t, samp, uv + 2.0 * t0, 0.0).b + textureSampleLevel(h0t, samp, uv - 2.0 * t0, 0.0).b
      + textureSampleLevel(h0t, samp, uv + vec2f(2.0 * t0.x, -2.0 * t0.y), 0.0).b + textureSampleLevel(h0t, samp, uv + vec2f(-2.0 * t0.x, 2.0 * t0.y), 0.0).b) / 9.0;
    // вытянутость: у полосы яркие блоки есть по обе стороны от точки вдоль какой-то оси (на расстоянии 6 блоков ≈ 24 px), у пятна и точки нет.
    // Берём лучшую из 4 осей: min(одна сторона, другая); у пятна любой стороны мало, у полосы любой ширины обе стороны яркие
    let rx = 6.0 * t0.x;
    let ry = 6.0 * t0.y;
    let r0 = min(textureSampleLevel(h0t, samp, uv + vec2f(rx, 0.0), 0.0).b, textureSampleLevel(h0t, samp, uv - vec2f(rx, 0.0), 0.0).b);
    let r1 = min(textureSampleLevel(h0t, samp, uv + vec2f(0.0, ry), 0.0).b, textureSampleLevel(h0t, samp, uv - vec2f(0.0, ry), 0.0).b);
    let r2 = min(textureSampleLevel(h0t, samp, uv + vec2f(rx, ry) * 0.75, 0.0).b, textureSampleLevel(h0t, samp, uv - vec2f(rx, ry) * 0.75, 0.0).b);
    let r3 = min(textureSampleLevel(h0t, samp, uv + vec2f(rx, -ry) * 0.75, 0.0).b, textureSampleLevel(h0t, samp, uv - vec2f(rx, -ry) * 0.75, 0.0).b);
    f.ring = max(max(r0, r1), max(r2, r3));
    f.comp = smoothstep(1.5, 2.8, f.c1 / (hw.b + 0.005)) * (1.0 - smoothstep(0.02, 0.10, f.ring));
  }
  f.mk = pre * f.comp;
  // «купол» плато (Rempel): у границы среднего по размеру выбитого пятна подъём слабее, в середине полный; малые источники не ослабляем
  f.bump = smoothstep(0.12, 0.30, hw.g) * (1.0 - smoothstep(0.35, 0.65, hw.g));
  // огонь: плотность тёплых горячих блоков вокруг. Плавный подъём к середине пятна (внутренний «купол»), по краю слабее
  f.fireCtx = smoothstep(0.04, 0.35, hbw.b) * (1.0 - smoothstep(0.004, 0.02, f.ha));   // текст (жёлтые субтитры) гасит огонь раньше, чем блики
  // вспышка: блок ярче своего медленного фона (loc) и недавно был сильный скачок яркости на большой площади (gate: тонкая кромка движущегося предмета
  // при размытии σ ≈ 48 px не набирает; белая одежда и предметы в кадре, плавно ярчающие или едущие, не вспышка). gm = память скачка (затухает ~0,8 с),
  // чтобы взрыв, длящийся секунды, держался, пока блок ярче своего фона
  // gc = «сменился весь кадр» (склейка, резкая смена плана): рост и скачок тогда не вспышка
  f.loc = smoothstep(0.15, 0.35, hb.a * (1.0 - gc));
  f.gate = max(smoothstep(0.14, 0.24, hbw.g * (1.0 - gc)), gm);
  // источник или освещённая вспышкой поверхность. Измерено на взрыве органа в Tears of Steel (кадры 12033–12038, источник против колонн, труб и арки,
  // которые он освещает; 17620 кадров фильма, оценка по блокам): не разделяют насыщенность цвета, перепад цвета при смене кадра и гладкость отношения
  // кадра к фону (AUC 0,5–0,64), «узор» как гладкость отношения тоже нет. Разделяют: (а) плотность выбитых каналов вокруг (σ ≈ 24 px): у ядра взрыва 0,4–0,6,
  // у освещённой поверхности 0,05–0,1 (диффузная не доходит до белого), AUC 0,96; (б) «плато»: внутри источника яркость почти не отличается от окружения
  // (|средняя − окружение| ≈ 0,02–0,05), у освещённых деталей поверхности на фоне тёмного 0,12–0,2. (б) нужно для бледного взрыва без выбитых каналов
  // (сепия: только (а) терял 26% его площади)
  f.src = max(smoothstep(0.10, 0.30, hw.g), 1.0 - smoothstep(0.03, 0.07, abs(h0.r - hw.r)));
  f.flash = f.loc * f.gate * f.src * (1.0 - smoothstep(0.004, 0.02, f.ha));
  return f;
}
