//! FS_HCM: карта HDR: контексты, маски и сглаживание по времени (${…} подставляет JS)
struct E { kUp: f32, kDown: f32, reset: f32, lo: f32, K: f32, sE: f32, fE: f32, kSu: f32, kSd: f32, loS: f32, hold: f32, kF: f32, hard: f32, pa: f32, pb: f32, pc: f32 };
struct CO { @location(0) m: vec4f, @location(1) g: vec4f, @location(2) s: vec4f };
${HC_CTX}
@group(0) @binding(6) var hct: texture_2d<f32>;
@group(0) @binding(7) var prev: texture_2d<f32>;
@group(0) @binding(8) var<uniform> eu: E;
@group(0) @binding(9) var prevS: texture_2d<f32>;
@group(0) @binding(10) var hDt: texture_2d<f32>;
@group(0) @binding(11) var<storage, read> cutc: array<u32, 4>;
${HDR_GAIN}
@fragment fn fs(vin: VO) -> CO {
  let q = vec2i(vin.pos.xy);
  let ps = textureLoad(prevS, q, 0);                  // (медленный фон, средняя яркость блока, быстрый фон, память скачка) в прошлом кадре
  // склейка по самому кадру: доля блоков, у которых средняя яркость заметно изменилась против прошлого кадра (считает CS_HCUT по всем блокам этого же кадра).
  // Склейка меняет почти все блоки, взрыв только свою часть. (Гистограмма принимает крупный взрыв за склейку, поэтому ей состояние вспышки не доверяем.)
  // Раньше брали 16 точек сетки: резкая склейка на светлый план могла не пройти порог (0,46 против 0,45), и несколько секунд весь светлый план числился «вспышкой»
  let gc = smoothstep(0.45, 0.65, f32(cutc[0]) * eu.pa);
  // наплыв: план сменился за ~0,5 с, а не за кадр (CS_HPLAN). Пока он не позади, рост яркости не вспышка: иначе на новом светлом плане горел бы силуэт прошлого
  let plan = f32(cutc[1]) / 65535.0;
  let fresh = cutc[2] > 0u;                           // рисунок кадра другой: от прошлой карты ничего не берём
  let frs = plan > 0.5 || eu.hard > 0.5 || gc > 0.5;                // состояние вспышки сбрасываем: первый кадр, перемотка, склейка
  let f = hcF(q, vin.uv, select(ps.a * eu.hold, 0.0, frs), select(max(gc, plan), 1.0, eu.hard > 0.5), false);
  let h0 = textureLoad(h0t, q, 0);
  let mxb = textureLoad(h1t, q, 0).r;
  let cur = vec4f(f.mk, 1.0 - 0.45 * f.bump, f.flash, f.fireCtx);
  var nw = cur;
  var slow = mxb;
  var fast = mxb;
  if (eu.reset < 0.5 && !fresh) {
    let pm = textureLoad(prev, q, 0);                 // (блики, купол, вспышка, огонь) в прошлом кадре
    // где содержимое блока резко сменилось (склейка, быстрое движение), прошлое не тянем: иначе «призрак» подъёма на новом месте
    let chg = smoothstep(0.08, 0.25, abs(h0.r - ps.g));
    // у огня и вспышки сброс по смене содержимого вдвое слабее: у затухающей вспышки яркость падает за 2–4 кадра, карта должна спадать плавно, а не обрываться
    var k = max(select(vec4f(eu.kDown), vec4f(eu.kUp), cur > pm), vec4f(chg, chg, chg * 0.5, chg * 0.5));
    // «здесь уже не источник» (исчез, стал частью большого светлого): сбрасываем сразу, иначе на его месте остаётся призрак подъёма.
    // Плавно спадает только неуверенная карта (мерцание значений между 0,1 и 1), это и есть защита от мерцания
    if (cur.x < 0.1) { k.x = 1.0; }
    nw = pm + (cur - pm) * k;
  }
  if (!frs) {
    let ps2 = ps;
    slow = ps2.r + (mxb - ps2.r) * select(eu.kSd, eu.kSu, mxb > ps2.r);
    fast = ps2.b + (mxb - ps2.b) * eu.kF;
  }
  // усиление блока и избыточная энергия (линейный свет) для свечения. Светят только сильные источники (усиление ≥ 55–90% от возможного): диффузный отсвет не светится
  let lvlB = smoothstep(eu.lo, eu.lo + 0.13, mxb);
  let lvlS = smoothstep(eu.loS, eu.loS + 0.13, mxb);
  let wS = clamp(nw.x * nw.y * HDR_BOOST, 0.0, 1.0) * lvlS;
  let wF = max(nw.w, nw.z) * lvlB;
  let g = hdrGain(wS, wF, eu.K, eu.sE, eu.fE, domeF(textureLoad(hDt, q, 0).r));
  let he = toLin(textureLoad(hct, q, 0).rgb);
  let strong = smoothstep(0.55, 0.90, (g - 1.0) / max(eu.K - 1.0, 0.1));
  var o: CO;
  o.m = nw;
  o.g = vec4f(he * (g - 1.0) * strong, g);
  o.s = vec4f(slow, h0.r, fast, f.gate);
  return o;
}
