//! шейдеры зон: детекторы, выбор тайлов, вклейка, отладка
  const ZN_SU = /* wgsl */ `
struct SU { cols: u32, rows: u32, K: u32, cap: u32, wmW: u32, wmH: u32, vw: u32, vh: u32, up: f32, down: f32, hard: u32, S: u32, chan: vec4f, blend: f32, halo: u32, p1: u32, p2: u32 };`;

  // зоны: тайл 16×16 → (вес резкости, «буквы», лицо, огонь), сглаживание во времени
  const FS_ZONE = /* wgsl */ `
/*@include ../shaders/zones/fs-zone.wgsl*/`;

  // «каша» (пережатый задний план): по тайлу 16×16 энергия средних (форма, контуры) и высоких (мелкая фактура) частот, плюс блочность сетки 8 px.
  // Средние есть, высоких почти нет → каша (поднимаем); нет ни тех ни других → боке/небо (не трогаем); высоких много → и так резко (не трогаем).
  // Выход: r вес каши (вверх быстро, вниз медленно), g блочность 0..1, b высокие, a средние (для отладки)
  const FS_ZMUSH = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var prevM: texture_2d<f32>;
@group(0) @binding(3) var<uniform> zu: vec4f;      // vw, vh, жёсткий сброс, 0
@group(0) @binding(4) var zt: texture_2d<f32>;     // лицо и огонь из зон: исключаем
fn yat(p: vec2f) -> f32 { return dot(textureSampleBaseClampToEdge(src, samp, p / zu.xy).rgb, vec3f(0.2126, 0.7152, 0.0722)); }
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let o = vec2f(q) * 16.0 + 0.5;
  var hf = 0.0;
  var mf = 0.0;
  for (var j = 0; j < 4; j++) {
    for (var i = 0; i < 4; i++) {
      let p = o + vec2f(f32(2 + 4 * i), f32(2 + 4 * j));
      let c0 = yat(p);
      let a1 = 0.25 * (yat(p + vec2f(1.0, 0.0)) + yat(p - vec2f(1.0, 0.0)) + yat(p + vec2f(0.0, 1.0)) + yat(p - vec2f(0.0, 1.0)));
      let a3 = 0.25 * (yat(p + vec2f(3.0, 0.0)) + yat(p - vec2f(3.0, 0.0)) + yat(p + vec2f(0.0, 3.0)) + yat(p - vec2f(0.0, 3.0)));
      hf += abs(c0 - a1);
      mf += abs(a1 - a3);
    }
  }
  hf = hf / 16.0;
  mf = mf / 16.0;
  // блочность: скачок через границу сетки 8 px (между пикселями 7 и 8 тайла) против скачков внутри блока (между 5|6 и 9|10)
  var jb = 0.0;
  var ji = 0.0;
  for (var k = 0; k < 4; k++) {
    let t = f32(4 * k + 1);
    jb += abs(yat(o + vec2f(8.0, t)) - yat(o + vec2f(7.0, t))) + abs(yat(o + vec2f(t, 8.0)) - yat(o + vec2f(t, 7.0)));
    ji += abs(yat(o + vec2f(6.0, t)) - yat(o + vec2f(5.0, t))) + abs(yat(o + vec2f(10.0, t)) - yat(o + vec2f(9.0, t)))
        + abs(yat(o + vec2f(t, 6.0)) - yat(o + vec2f(t, 5.0))) + abs(yat(o + vec2f(t, 10.0)) - yat(o + vec2f(t, 9.0)));
  }
  let blk = clamp((jb / (0.5 * ji + 0.0015) - 1.0) / 1.0, 0.0, 1.0);
  let z = textureLoad(zt, q, 0);
  let mush = smoothstep(ZB_MF0, ZB_MF1, mf) * (1.0 - smoothstep(ZB_R0, ZB_R1, hf / (mf + 0.0001))) * (1.0 - z.b) * (1.0 - z.a);
  let nw = vec4f(mush, blk, hf, mf);
  if (zu.z > 0.5) { return nw; }
  let pv = textureLoad(prevM, q, 0);
  let up = select(0.15, 0.6, nw.x > pv.x);
  return vec4f(mix(pv.x, nw.x, up), mix(pv.yzw, nw.yzw, 0.4));
}`.replace(/ZB_MF0/g, '0.006').replace(/ZB_MF1/g, '0.018').replace(/ZB_R0/g, '0.20').replace(/ZB_R1/g, '0.50');

  // огонь/вспышка (карта HDR, кадр 1/4) → вес 0..1, усреднённый 5×5 (≈ 20 px): перо
  const FS_ZW = /* wgsl */ `
/*@include ../shaders/zones/fs-zw.wgsl*/`;

  // тайлы: среднее и максимум веса по тайлу 128 px (одна рабочая группа на тайл)
  const CS_ZSTAT = /* wgsl */ `
/*@include ../shaders/zones/cs-zstat.wgsl*/`;

  // отбор: приоритет = среднее + 0,1, если тайл был выбран в прошлом кадре; верхние K (гистограмма на 256 корзин); вес тайла вверх +0,6, вниз −0,15 за кадр;
  // список активных (выбранные и затухающие) в lst, аргументы dispatch/draw и счётчики в args
  const CS_ZSEL = /* wgsl */ `
/*@include ../shaders/zones/cs-zsel.wgsl*/`;

  const znGatherSrc = (f16) => /* wgsl */ `${f16 ? 'enable f16;' : ''}
/*@include ../shaders/zones/zn-gather.wgsl*/`;

  // добавка по тайлам: instanced-четырёхугольники по списку активных тайлов; вес пикселя = размытая карта × вес тайла (с пером 8 px у не выбранных соседей)
  const znScatterSrc = (f16, net, S, PT) => /* wgsl */ `${f16 ? 'enable f16;' : ''}
/*@include ../shaders/zones/zn-scatter.wgsl*/`;

  // отладка: 1 = зоны (красное = резкость снята, зелёное = полная; пурпур буквы, бирюза лица, оранж огонь; синее = вес сети), 2 = разница ×8 (добавка сети)
  const FS_ZDBG = /* wgsl */ `
/*@include ../shaders/zones/fs-zdbg.wgsl*/`;
