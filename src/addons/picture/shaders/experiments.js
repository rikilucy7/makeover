//! шейдеры «Экспериментов»: ореол, анаморфные полосы, след, жар, грязная линза, лучи
  // ======================================================================
  // «Эксперименты» (0.8.4): добавки света поверх HDR-масок. Всё выключено по умолчанию; выключенное не стоит ничего (проходы не строятся, итоговый шейдер прежний).
  // Слой света xC (линейный, кадр 1/4) собирается из: ореола (dual Kawase по маске огня и вспышки), анаморфных полос и послесвечения (маска бликов),
  // грязной линзы (широкий ореол × процедурная текстура), лучей (радиальное размытие от ≤ 4 самых сильных источников). «Жар» ядра пламени считается в итоговом проходе.
  // ======================================================================
  const XU = `struct XU { a: vec4f, b: vec4f, c: vec4f };`;   // a: ореол, полосы, длина полос, послесвечение; b: линза, лучи, длина лучей, сброс; c: затухание, k позиции, k вверх, k вниз

  // источники: (энергия огня и вспышки, энергия бликов, излучатели для лучей: огонь, блики, вспышка и очень яркие крупные зоны (небо, окна)); alpha = сила 0..1
  const FS_XSRC = /* wgsl */ `
/*@include ../shaders/experiments/fs-xsrc.wgsl*/`;

  // dual Kawase: вниз (в два раза меньше), 5 выборок
  const FS_XDOWN = /* wgsl */ `
/*@include ../shaders/experiments/fs-xdown.wgsl*/`;

  // dual Kawase: вверх, 8 выборок грубого уровня + тот же уровень более мелкого
  const FS_XUP = /* wgsl */ `
/*@include ../shaders/experiments/fs-xup.wgsl*/`;

  // 0.12.1: анаморфные полосы переписаны (в 0.12.0 источником была вся маска бликов, ядро полосы — финитное à-trous без вертикали: вместо тонкой нити выходил
  // плоский белый прямоугольник высотой с пятно лампы). Остальные эксперименты и ничего-не-включено не менялись (холст при xStreak выкл побитно как 0.12.0).
  // Анаморфные полосы (0.12.1). Настоящая полоса идёт от ПЕРЕСВЕЧЕННОГО ядра источника, тонкая по вертикали и длинная по горизонтали с плавным спадом.
  // 1) FS_XKS: ядро = блоки, где выбиты каналы (доля выбитых пикселей блока h0.g), внутри маски бликов; тусклые источники без выбитых каналов дают только слабый след.
  //    Ореол вокруг лампы, окно и туман ядром не считаются (раньше источником была вся маска бликов, и полоса выходила прямоугольником высотой во всё пятно).
  const FS_XKS = /* wgsl */ `
/*@include ../shaders/experiments/fs-xks.wgsl*/`;

  // 2) FS_XKV: «тонкость». Для каждого блока ядра считаем вертикальную пробежку ядра (сколько блоков ядра выше и ниже) и оставляем только узкую полоску около
  //    её середины: толщина ≈ 0,7 + 0,1·высота ядра блоков (около четверти высоты ядра), мягкий гауссов спад. Очень высокие пробежки (большое светлое пятно) гасятся.
  const FS_XKV = /* wgsl */ `
/*@include ../shaders/experiments/fs-xkv.wgsl*/`;

  // 3) CS_XSK: горизонтальная пирамида одним проходом, группа на строку кадра 1/4 (строки без ядра выходят сразу). Вниз в два раза с мягким фильтром (D_1..D_6) в общей памяти,
  //    вверх суммой R_k = f_k·D_k + тент(R_{k+1}) (билинейно + тент 0,25/0,5/0,25). Вклад уровня k — гладкое ядро σ ≈ 2^k блоков; с весами f_k = 2^(k(1−q)) получается
  //    степенной хвост ~1/d^q без обрыва: полоса плавно гаснет, конец не режется. «Длина» двигает мягкий срез по уровням. Один проход вместо 12 (на Apple GPU каждый
  //    проход стоит ≈40 мкс сам по себе). Ширина кадра 1/4 не больше 1024 (видео ≤ 4096 px), иначе полосы не строятся.
  const CS_XSK = (() => {
    const dn = [], up = [];
    dn.push(`    let w1 = (w0 + 1u) / 2u; let o1 = 0u;
    for (var i = lid; i < w1; i += 256u) {
      let m = i32(w0) - 1; let b = i32(2u * i);
      let t = ld(b - 1, row, m) * 0.125 + ld(b, row, m) * 0.375 + ld(b + 1, row, m) * 0.375 + ld(b + 2, row, m) * 0.125;
      sR[i] = t.x; sG[i] = t.y; sB[i] = t.z;
    }
    workgroupBarrier();`);
    for (let k = 2; k <= 6; k++) {
      const c = (v) => `${v}[o${k} + i] = ${v}[a0] * 0.125 + ${v}[a1] * 0.375 + ${v}[a2] * 0.375 + ${v}[a3] * 0.125;`;
      dn.push(`    let w${k} = (w${k - 1} + 1u) / 2u; let o${k} = o${k - 1} + w${k - 1};
    for (var i = lid; i < w${k}; i += 256u) {
      let m = i32(w${k - 1}) - 1; let b = i32(2u * i);
      let a0 = o${k - 1} + u32(clamp(b - 1, 0, m)); let a1 = o${k - 1} + u32(clamp(b, 0, m)); let a2 = o${k - 1} + u32(clamp(b + 1, 0, m)); let a3 = o${k - 1} + u32(clamp(b + 2, 0, m));
      ${c('sR')} ${c('sG')} ${c('sB')}
    }
    workgroupBarrier();`);
    }
    const fk = ['u.a.x', 'u.a.y', 'u.a.z', 'u.a.w', 'u.b.x', 'u.b.y', 'u.b.z'];
    up.push(`    for (var i = lid; i < w6; i += 256u) { sR[o6 + i] *= ${fk[6]}; sG[o6 + i] *= ${fk[6]}; sB[o6 + i] *= ${fk[6]}; }
    workgroupBarrier();`);
    for (let k = 5; k >= 0; k--) {
      const body = k === 0
        ? `textureStore(dst, vec2i(i32(i), row), vec4f(t, 1.0));`
        : `sR[o${k} + i] = sR[o${k} + i] * ${fk[k]} + t.x; sG[o${k} + i] = sG[o${k} + i] * ${fk[k]} + t.y; sB[o${k} + i] = sB[o${k} + i] * ${fk[k]} + t.z;`;
      up.push(`    for (var i = lid; i < w${k}; i += 256u) {
      let cx = (f32(i) + 0.5) * f32(w${k + 1}) / f32(w${k}) - 0.5;
      let t = (bl(o${k + 1}, w${k + 1}, cx - 0.75) + 2.0 * bl(o${k + 1}, w${k + 1}, cx) + bl(o${k + 1}, w${k + 1}, cx + 0.75)) * 0.25;
      ${body}
    }
    workgroupBarrier();`);
    }
    return /* wgsl */ `
struct KU { a: vec4f, b: vec4f };
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var<uniform> u: KU;
var<workgroup> sR: array<f32, 1056>;
var<workgroup> sG: array<f32, 1056>;
var<workgroup> sB: array<f32, 1056>;
var<workgroup> tm: array<f32, 256>;
var<workgroup> rm: f32;
fn ld(x: i32, row: i32, m: i32) -> vec3f { return textureLoad(src, vec2i(clamp(x, 0, m), row), 0).rgb; }
fn bl(off: u32, wc: u32, x: f32) -> vec3f {
  let xc = clamp(x, 0.0, f32(wc) - 1.0);
  let i0 = u32(floor(xc));
  let i1 = min(i0 + 1u, wc - 1u);
  let t = xc - f32(i0);
  return mix(vec3f(sR[off + i0], sG[off + i0], sB[off + i0]), vec3f(sR[off + i1], sG[off + i1], sB[off + i1]), t);
}
@compute @workgroup_size(256)
fn cs(@builtin(workgroup_id) wid: vec3u, @builtin(local_invocation_index) lid: u32) {
  let row = i32(wid.y);
  let w0 = textureDimensions(src).x;
  var lm = 0.0;
  for (var i = lid; i < w0; i += 256u) {
    let v = textureLoad(src, vec2i(i32(i), row), 0).rgb;
    lm = max(lm, max(v.r, max(v.g, v.b)));
  }
  tm[lid] = lm;
  workgroupBarrier();
  if (lid == 0u) { var m = 0.0; for (var j = 0u; j < 256u; j++) { m = max(m, tm[j]); } rm = m; }
  let any = workgroupUniformLoad(&rm) > 1e-4;
  if (any) {
${dn.join('\n')}
${up.join('\n')}
  } else {
    for (var i = lid; i < w0; i += 256u) { textureStore(dst, vec2i(i32(i), row), vec4f(0.0, 0.0, 0.0, 1.0)); }
  }
}`;
  })();

  // послесвечение: максимум из текущей карты бликов и затухающего прошлого; на склейке и перемотке начинается заново
  const FS_XAG = /* wgsl */ `
/*@include ../shaders/experiments/fs-xag.wgsl*/`;

  // положения источников для лучей: ячейки 6×3, в каждой сумма w = e² и центр масс (взвешенный по e²)
  const CS_XPT = /* wgsl */ `
/*@include ../shaders/experiments/cs-xpt.wgsl*/`;

  // сглаживание положений и силы по времени (позиция не дёргается; сила вверх быстро, вниз медленно); берутся 4 самых сильных ячейки
  const FS_XSM = /* wgsl */ `
/*@include ../shaders/experiments/fs-xsm.wgsl*/`;

  // лучи: для каждого из источников радиальное накопление излучателей от пикселя в сторону источника (Mitchell, GPU Gems 3), тёмные блоки гасят луч
  const FS_XRAY = /* wgsl */ `
/*@include ../shaders/experiments/fs-xray.wgsl*/`;

  // сборка слоя света (линейный, кадр 1/4)
  const FS_XCOMP = /* wgsl */ `
/*@include ../shaders/experiments/fs-xcomp.wgsl*/`;
