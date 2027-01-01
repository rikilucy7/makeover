//! шейдеры чистки зерна (compute): поиск движения, слияние с прошлым чистым кадром, цвет, отпечаток зерна по узорам DCT 8×8.
//! Эталон на PyTorch: tools/grain (cleaner.py, finger.py, hybrid.py, набор «итог быстрый» без взгляда вперёд); числа здесь те же
  // ---- чистка зерна: шейдеры --------------------------------------------------------------------------------------------------------------
  const DG_THR = 0.022;                     // порог доверия прошлому
  const DG_CAP = 7;                         // сколько кадров копим
  // поиск движения: [уровень пирамиды (1/2^n), шаг, охват, радиус окна]
  const DG_LADDER = [[4, 1, 2, 2], [3, 1, 1, 2], [2, 1, 1, 3], [2, 0.5, 1, 3], [2, 0.25, 1, 3]];
  const DG_STIFF = 0.0004, DG_SMOOTH = 3;   // штраф за отход от подсказки; радиус сглаживания поля векторов
  const DG_CELL = 8, DG_AROUND = 2;         // округа для общего движения: клетка в точках поля и радиус в клетках
  const DG_OWN = 0.1;                       // своё движение начинает перевешивать общее, когда точнее на столько (0,1 = 10 %)
  const DG_LINE = 1.5 * 0.28;               // порог для линий; 0,28 = доля зерна в среднем по пяти блокам, перекрытым наполовину
  // на коже остаётся эта доля исходного кадра: поры, потерянные в зерне, иначе выглядят как мыло
  const DG_SKIN = 0.3;
  const DG_BITE = 0.75;                      // резкость выборки накопленного (см. dgSharp)
  const DG_LO = -28, DG_PER = 256 / 24;     // гистограмма энергии узора: log2 от 2^-28 до 2^-4, 256 корзин

  const DG_LUMA = 'const LW = vec3f(0.2126, 0.7152, 0.0722);';
  const DG_U = 'struct U { reset: f32, hint: f32, k: f32, split: f32 };';
  // проход по всем точкам выхода `out`
  const dgKernel = (decls, body, out = 'dst', head = '') => `${head}
${decls.map((d, i) => `@group(0) @binding(${i}) ${d};`).join('\n')}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let dim = vec2i(textureDimensions(${out}));
  let p = vec2i(g.xy);
  if (any(p >= dim)) { return; }
  let uv = (vec2f(p) + vec2f(0.5)) / vec2f(dim);
${body}
}`;
  const dgOut = (name, array = false) => `var ${name}: texture_storage_2d${array ? '_array' : ''}<rgba16float, write>`;
  const dgTex = (name, array = false) => `var ${name}: texture_2d${array ? '_array' : ''}<f32>`;
  const dgSamp = 'var samp: sampler';
  const dgUni = 'var<uniform> u: U';
  const dgSample = (tex, at) => `textureSampleLevel(${tex}, samp, ${at}, 0.0)`;

  // ---- пирамида яркости ------------------------------------------------------------------------------------------------------------------
  // 1/4 кадра: среднее 4×4 от яркости, сглаженной 3×3 (девять билинейных выборок)
  const dgQuarterSrc = () => {
    const at = [[1 / 6, 0.25], [2, 0.5], [23 / 6, 0.25]];
    const terms = at.flatMap(([y, wy]) => at.map(([x, wx]) => `${wx * wy} * dot(${dgSample('src', `(o + vec2f(${x}, ${y})) * px`)}.rgb, LW)`));
    return dgKernel([dgSamp, dgTex('src'), dgOut('dst')], `  let px = 1.0 / vec2f(textureDimensions(src));
  let o = vec2f(p * 4);
  textureStore(dst, p, vec4f(${terms.join('\n    + ')}, 0.0, 0.0, 0.0));`, 'dst', DG_LUMA);
  };
  const dgHalveSrc = () => dgKernel([dgTex('src'), dgOut('dst')], `  let hi = vec2i(textureDimensions(src)) - 1;
  let a = textureLoad(src, min(p * 2, hi), 0) + textureLoad(src, min(p * 2 + vec2i(1, 0), hi), 0)
    + textureLoad(src, min(p * 2 + vec2i(0, 1), hi), 0) + textureLoad(src, min(p * 2 + vec2i(1, 1), hi), 0);
  textureStore(dst, p, a * 0.25);`);

  // ---- движение --------------------------------------------------------------------------------------------------------------------------
  // поле векторов другого уровня (или того же: копия), в своих точках
  const dgUpSrc = (scale) => dgKernel([dgSamp, dgTex('src'), dgOut('dst')], `  textureStore(dst, p, ${dgSample('src', 'uv')} * ${scale.toFixed(1)});`);
  // расхождение с прошлым чистым кадром для пачки кандидатов: по четыре в слое
  function dgDiffSrc(cands, extra = []) {
    const layers = Math.ceil(cands.length / 4);
    let body = `  let f = textureLoad(flow, p, 0).xy;
  let c = textureLoad(cur, p, 0).x;
  let size = vec2f(dim);
  let at = vec2f(p) + vec2f(0.5);\n`;
    for (let l = 0; l < layers; l++) {
      const four = [0, 1, 2, 3].map((j) => (cands[l * 4 + j] ? `abs(c - ${dgSample('ref_', `(at + ${cands[l * 4 + j]}) / size`)}.x)` : '0.0'));
      body += `  textureStore(dst, p, ${l}, vec4f(${four.join(',\n    ')}));\n`;
    }
    return dgKernel([dgSamp, dgTex('cur'), dgTex('ref_'), dgTex('flow'), dgOut('dst', true), ...extra], body);
  }
  const dgShifts = (step, reach) => {
    const out = [];
    for (let dy = -reach; dy <= reach; dy++) for (let dx = -reach; dx <= reach; dx++) out.push([dx * step, dy * step, DG_STIFF * step * (Math.abs(dx) + Math.abs(dy))]);
    return out;
  };
  const dgSearchSrc = (step, reach) => dgDiffSrc(dgShifts(step, reach).map(([x, y]) => `f + vec2f(${x.toFixed(2)}, ${y.toFixed(2)})`));
  // подсказка: поле прошлого кадра (оно в точках 1/4)
  const dgHintAt = (scale) => `${dgSample('hint', 'uv')}.xy * ${scale.toFixed(1)}`;
  const dgHintDiffSrc = (scale) => dgDiffSrc(['f', dgHintAt(scale)], [dgTex('hint')]);

  // среднее по горизонтали окном радиуса r (только по точкам внутри кадра), слой за слоем
  const dgRowSrc = (r, layers) => {
    const L = [...Array(layers).keys()];
    return dgKernel([dgTex('src', true), dgOut('dst', true)], `  let x0 = max(p.x - ${r}, 0);
  let x1 = min(p.x + ${r}, dim.x - 1);
${L.map((l) => `  var s${l} = vec4f(0.0);`).join('\n')}
  for (var x = x0; x <= x1; x++) {
${L.map((l) => `    s${l} += textureLoad(src, vec2i(x, p.y), ${l}, 0);`).join('\n')}
  }
  let n = f32(x1 - x0 + 1);
${L.map((l) => `  textureStore(dst, p, ${l}, s${l} / n);`).join('\n')}`);
  };
  const dgColumn = (r, layers) => `  let y0 = max(p.y - ${r}, 0);
  let y1 = min(p.y + ${r}, dim.y - 1);
${[...Array(layers).keys()].map((l) => `  var s${l} = vec4f(0.0);`).join('\n')}
  for (var y = y0; y <= y1; y++) {
${[...Array(layers).keys()].map((l) => `    s${l} += textureLoad(src, vec2i(p.x, y), ${l}, 0);`).join('\n')}
  }
  let n = f32(y1 - y0 + 1);
${[...Array(layers).keys()].map((l) => `  s${l} /= n;`).join('\n')}`;
  // вторая половина окна и выбор лучшего сдвига
  function dgPickSrc(step, reach, r) {
    const cands = dgShifts(step, reach), layers = Math.ceil(cands.length / 4);
    const tries = cands.map(([x, y, pen], i) => `  v = s${i >> 2}[${i % 4}] + ${pen.toFixed(6)};
  if (v < best) { best = v; shift = vec2f(${x.toFixed(2)}, ${y.toFixed(2)}); }`).join('\n');
    return dgKernel([dgTex('src', true), dgTex('flow'), dgOut('dst')], `${dgColumn(r, layers)}
  var best = 1e9;
  var v = 0.0;
  var shift = vec2f(0.0);
${tries}
  textureStore(dst, p, vec4f(textureLoad(flow, p, 0).xy + shift, 0.0, 0.0));`);
  }
  const dgHintPickSrc = (scale, r) => dgKernel([dgTex('src', true), dgTex('flow'), dgOut('dst'), dgSamp, dgTex('hint'), dgUni], `${dgColumn(r, 1)}
  var f = textureLoad(flow, p, 0).xy;
  if (u.hint > 0.5 && s0.y < s0.x) { f = ${dgHintAt(scale)}; }
  textureStore(dst, p, vec4f(f, 0.0, 0.0));`, 'dst', DG_U);
  // поле векторов сглаживается по осям: плотный поиск ловит само зерно
  const dgSmoothSrc = (dx, dy) => dgKernel([dgTex('src'), dgOut('dst')], `  let a = max(p.${dy ? 'y' : 'x'} - ${DG_SMOOTH}, 0);
  let b = min(p.${dy ? 'y' : 'x'} + ${DG_SMOOTH}, dim.${dy ? 'y' : 'x'} - 1);
  var s = vec2f(0.0);
  for (var i = a; i <= b; i++) { s += textureLoad(src, ${dy ? 'vec2i(p.x, i)' : 'vec2i(i, p.y)'}, 0).xy; }
  textureStore(dst, p, vec4f(s / f32(b - a + 1), 0.0, 0.0));`);

  // На ровном поиск ловит зерно, поле дрожит на полточки, и слабые тонкие линии стираются. Поэтому движение округи считается по местам
  // с рисунком (вес = перепад яркости), а своё остаётся там, где оно явно точнее. again: второй раз без тех, кто идёт не со всеми
  const dgCellsSrc = (again) => dgKernel([dgTex('cur'), dgTex('flow'), dgOut('dst'), ...(again ? [dgSamp, dgTex('wide')] : [])], `  let size = vec2i(textureDimensions(flow));
  var sum = vec3f(0.0);
  for (var y = 0; y < ${DG_CELL}; y++) {
    for (var x = 0; x < ${DG_CELL}; x++) {
      let q = p * ${DG_CELL} + vec2i(x, y);
      if (any(q >= size)) { continue; }
      let c = textureLoad(cur, q, 0).x;
      let e = vec2f(textureLoad(cur, min(q + vec2i(1, 0), size - 1), 0).x, textureLoad(cur, min(q + vec2i(0, 1), size - 1), 0).x) - c;
      let f = textureLoad(flow, q, 0).xy;
      var w = dot(e, e) * 1e4 + 1e-3;
${again ? `      let off = f - ${dgSample('wide', '(vec2f(q) + vec2f(0.5)) / vec2f(size)')}.xy;
      w /= 1.0 + dot(off, off) * 50.0;
` : ''}      sum += vec3f(f, 1.0) * w;
    }
  }
  textureStore(dst, p, vec4f(sum.xy / sum.z, sum.z, 0.0));`);
  const dgAroundSrc = () => dgKernel([dgTex('src'), dgOut('dst')], `  var sum = vec3f(0.0);
  for (var y = max(p.y - ${DG_AROUND}, 0); y <= min(p.y + ${DG_AROUND}, dim.y - 1); y++) {
    for (var x = max(p.x - ${DG_AROUND}, 0); x <= min(p.x + ${DG_AROUND}, dim.x - 1); x++) {
      let c = textureLoad(src, vec2i(x, y), 0).xyz;
      sum += vec3f(c.xy, 1.0) * c.z;
    }
  }
  textureStore(dst, p, vec4f(sum.xy / sum.z, 0.0, 0.0));`);
  // расхождения уже посчитаны тем же проходом, что и для подсказки: своё в x, общее в y
  const dgOwnSrc = (r) => dgKernel([dgTex('src', true), dgTex('flow'), dgOut('dst'), dgSamp, dgTex('hint')], `${dgColumn(r, 1)}
  let own = clamp((s0.y / (s0.x + 1e-4) - 1.0) / ${DG_OWN} - 1.0, 0.0, 1.0);
  textureStore(dst, p, vec4f(mix(${dgHintAt(1)}, textureLoad(flow, p, 0).xy, own), 0.0, 0.0));`);

  // ---- слияние ---------------------------------------------------------------------------------------------------------------------------
  // кубическая выборка Киса за пять билинейных. Обычная мылит, а здесь она повторяется каждый кадр и мелкая фактура тает
  // (поры кожи при дробном сдвиге). a: боковые доли, 0,5 = Catmull-Rom, больше = резче
  const dgSharp = (a) => `fn sharp(img: texture_2d<f32>, at: vec2f) -> vec4f {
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
  let s = ${dgSample('img', 'b')} * w.x * w.y
    + ${dgSample('img', 'vec2f(a.x, b.y)')} * k.x + ${dgSample('img', 'vec2f(d.x, b.y)')} * k.y
    + ${dgSample('img', 'vec2f(b.x, a.y)')} * k.z + ${dgSample('img', 'vec2f(b.x, d.y)')} * k.w;
  return s / (w.x * w.y + k.x + k.y + k.z + k.w);
}`;
  // прошлый чистый кадр, сдвинутый на место текущего: разница с текущим и счётчик кадров
  // ahead («Пыль и царапины»): тянется следующий кадр, и весит он один голос против всех уже накопленных в cur
  const dgWarpSrc = (ahead) => dgKernel([dgSamp, dgTex('cur'), dgTex('prev'), dgTex('flow'), dgUni, dgOut('dst')], `${ahead ? '  _ = u.reset;\n' : `  if (u.reset > 0.5) { textureStore(dst, p, vec4f(0.0, 0.0, 0.0, 1.0)); return; }
`}  let f = ${dgSample('flow', 'uv')}.xy * 4.0;
  let m = sharp(prev, vec2f(p) + 0.5 + f);
  let now = textureLoad(cur, p, 0);
  textureStore(dst, p, vec4f(m.rgb - now.rgb, ${ahead ? '1.0 / max(now.a, 1.0)' : `clamp(m.a, 1.0, ${DG_CAP}.0)`}));`, 'dst', DG_U + '\n' + dgSharp(ahead ? 0.5 : DG_BITE));
  // разница: крупное (окно 5×5, девять билинейных выборок) и яркостная разница, сглаженная 3×3 (четыре)
  const dgBandsSrc = () => {
    const five = [[-1.5, 0.4], [0, 0.2], [1.5, 0.4]];
    const terms = five.flatMap(([y, wy]) => five.map(([x, wx]) => `${(wx * wy).toFixed(2)} * ${dgSample('diff', `uv + vec2f(${x}, ${y}) * px`)}.rgb`));
    const three = [-2 / 3, 2 / 3].flatMap((y) => [-2 / 3, 2 / 3].map((x) => `${dgSample('diff', `uv + vec2f(${x}, ${y}) * px`)}.rgb`));
    return dgKernel([dgSamp, dgTex('diff'), dgOut('dst')], `  let px = 1.0 / vec2f(dim);
  let big = ${terms.join('\n    + ')};
  let near = ${three.join('\n    + ')};
  textureStore(dst, p, vec4f(big, -0.25 * dot(near, LW)));`, 'dst', DG_LUMA);
  };
  // половинный размер: |e|, e², квадрат перепада e, квадрат мелкой разницы яркости; разница цвета (r, b без яркости)
  const dgStatsSrc = () => {
    const at = [[0, 0], [1, 0], [0, 1], [1, 1]];
    const e = [0, 1, 2].flatMap((y) => [0, 1, 2].filter((x) => x < 2 || y < 2).map((x) => `  let e${x}${y} = textureLoad(big, min(o + vec2i(${x}, ${y}), hi), 0).a;`));
    const ge = at.map(([x, y]) => `(e${x + 1}${y} - e${x}${y}) * (e${x + 1}${y} - e${x}${y}) + (e${x}${y + 1} - e${x}${y}) * (e${x}${y + 1} - e${x}${y})`);
    return dgKernel([dgTex('diff'), dgTex('big'), dgOut('dstA'), dgOut('dstC')], `  let hi = vec2i(textureDimensions(diff)) - 1;
  let o = p * 2;
${e.join('\n')}
  var h2 = 0.0;
  var col = vec2f(0.0);
${at.map(([x, y]) => `  {
    let at = min(o + vec2i(${x}, ${y}), hi);
    let d = textureLoad(diff, at, 0).rgb;
    let yd = dot(d, LW);
    let h = yd - dot(textureLoad(big, at, 0).rgb, LW);
    h2 += h * h;
    col += d.rb - vec2f(yd);
  }`).join('\n')}
  textureStore(dstA, p, 0.25 * vec4f(${at.map(([x, y]) => `abs(e${x}${y})`).join(' + ')},
    ${at.map(([x, y]) => `e${x}${y} * e${x}${y}`).join(' + ')},
    ${ge.join('\n      + ')}, h2));
  textureStore(dstC, p, vec4f(col * 0.25, 0.0, 0.0));`, 'dstA', DG_LUMA);
  };
  // окна на половинном размере: свои веса у каждой величины (вместо 11×11, 9×9, 9×9, 5×5 и 7×7 на полном)
  function dgWindowSrc(dy) {
    const A = [[1, 1, 1, 1], [1, 1, 1, 0.75], [1, 0.75, 0.75, 0], [0.25, 0, 0, 0]], C = [1, 1, 0.25, 0];
    const sum = [0, 1, 2, 3].map((c) => A.reduce((s, w, i) => s + w[c] * (i ? 2 : 1), 0));
    const cSum = C.reduce((s, w, i) => s + w * (i ? 2 : 1), 0);
    const at = (k) => `clamp(p + vec2i(${dy ? `0, ${k}` : `${k}, 0`}), vec2i(0), dim - vec2i(1))`;
    const taps = [-3, -2, -1, 0, 1, 2, 3];
    return dgKernel([dgTex('a'), dgTex('c'), dgOut('dstA'), dgOut('dstC')], `  textureStore(dstA, p, (${taps.map((k) => `textureLoad(a, ${at(k)}, 0) * vec4f(${A[Math.abs(k)].join(', ')})`).join('\n    + ')})
    / vec4f(${sum.join(', ')}));
  textureStore(dstC, p, (${taps.filter((k) => C[Math.abs(k)]).map((k) => `textureLoad(c, ${at(k)}, 0) * ${C[Math.abs(k)]}`).join('\n    + ')}) / ${cSum});`, 'dstA');
  }
  // доверие прошлому и смешивание: крупное и мелкое отдельно, цвет со своим порогом. Выход = новое состояние (rgb, счётчик)
  const dgMergeSrc = (ahead) => dgKernel([dgSamp, dgTex('cur'), dgTex('diff'), dgTex('big'), dgTex('a'), dgTex('c'), dgUni, dgOut('dst')], `  let mid = (vec2f(p) + vec2f(0.5)) / (2.0 * vec2f(textureDimensions(a)));
  let w = ${dgSample('a', 'mid')};
  let q = w.x / ${DG_THR};
  var t = clamp(1.0 - q * q, 0.0, 1.0);
  // гладкая разница = промах движения, рябая = зерно
  t *= 1.0 - 0.6 * clamp((w.y / (w.z + 1e-7) - 4.0) / 4.0, 0.0, 1.0);
${ahead ? '  _ = u.reset;\n' : '  if (u.reset > 0.5) { t = 0.0; }\n'}  let d = textureLoad(diff, p, 0);
  let n = d.a;
  let s2 = ${(DG_THR * 0.5) ** 2};
  let th = s2 / (s2 + max(w.w - s2, 0.0) * 1.5);
  let share = n * t / (1.0 + n * t);
  let high = n * t * th / (1.0 + n * t * th);
  let coarse = textureLoad(big, p, 0).rgb;
  let now = textureLoad(cur, p, 0).rgb;
  var o = now + coarse * share + (d.rgb - coarse) * high;
  let cw = ${dgSample('c', 'mid')}.xy;
  let gap = max(max(abs(cw.x), abs(cw.y)), abs(0.2126 * cw.x + 0.0722 * cw.y) / 0.7152) / 0.03;
  let k = n * clamp(1.0 - gap * gap, 0.0, 1.0) * t;
  o = vec3f(dot(o, LW)) + now - vec3f(dot(now, LW)) + (d.rgb - vec3f(dot(d.rgb, LW))) * (k / (1.0 + k));
  textureStore(dst, p, vec4f(o, 1.0 + n * t));`, 'dst', DG_LUMA + DG_U);

  // ---- цвет внутри кадра по чистой яркости (половинный размер) ---------------------------------------------------------------------------
  const dgTintInSrc = () => {
    const wy = [1, 2, 2, 1];
    const g = [0, 1, 2, 3].flatMap((y) => [0, 1, 2, 3].map((x) => `${wy[x] * wy[y]}.0 * dot(textureLoad(st, clamp(o + vec2i(${x - 1}, ${y - 1}), vec2i(0), hi), 0).rgb, LW)`));
    return dgKernel([dgTex('st'), dgOut('dst')], `  let hi = vec2i(textureDimensions(st)) - 1;
  let o = p * 2;
  let c = 0.25 * (textureLoad(st, min(o, hi), 0).rgb + textureLoad(st, min(o + vec2i(1, 0), hi), 0).rgb
    + textureLoad(st, min(o + vec2i(0, 1), hi), 0).rgb + textureLoad(st, min(o + vec2i(1, 1), hi), 0).rgb);
  let g0 = (${g.join('\n    + ')}) / 36.0;
  textureStore(dst, p, vec4f(c.r - dot(c, LW), c.b - dot(c, LW), g0, 0.0));`, 'dst', DG_LUMA);
  };
  // поправка цвета: соседи 3×3, похожие по яркости и цвету
  const dgTintSrc = () => {
    const taps = [-1, 0, 1].flatMap((y) => [-1, 0, 1].map((x) => `  {
    let m = textureLoad(src, clamp(p + vec2i(${x}, ${y}), vec2i(0), dim - vec2i(1)), 0).xyz;
    let d = m.xy - c.xy;
    let dg = (0.2126 * d.x + 0.0722 * d.y) / 0.7152;
    let l = (m.z - c.z) / 0.02;
    let w = exp(-l * l - (dot(d, d) + dg * dg) / 0.0009);
    total += m.xy * w;
    weight += w;
  }`));
    return dgKernel([dgTex('src'), dgOut('dst')], `  let c = textureLoad(src, p, 0).xyz;
  var total = vec2f(0.0);
  var weight = 0.0;
${taps.join('\n')}
  textureStore(dst, p, vec4f(total / weight - c.xy, 0.0, 0.0));`);
  };

  // ---- отпечаток зерна: DCT 8×8 с шагом 4, только яркость --------------------------------------------------------------------------------
  // Узор с номером i·4 + j: частота по x = i >> 1, по y = 4·(i & 1) + j. Блок (bx, by) накрывает точки [4·bx − 4, 4·bx + 4), за краем кадр отражён
  const dgD = (k, x) => ((k ? 0.5 : Math.SQRT1_2 / 2) * Math.cos(Math.PI * (2 * x + 1) * k / 16)).toFixed(9);
  // сумма восьми чисел с восемью четвёрками постоянных; g выбирает младшие или старшие четыре частоты (или точки)
  const dgSum8 = (name, four) => `fn ${name}(v0: f32, v1: f32, v2: f32, v3: f32, v4: f32, v5: f32, v6: f32, v7: f32, g: u32) -> vec4f {
  let hi = g == 1u;
  return ${[0, 1, 2, 3, 4, 5, 6, 7].map((i) => `select(vec4f(${[0, 1, 2, 3].map((j) => four(i, j)).join(', ')}), vec4f(${[4, 5, 6, 7].map((j) => four(i, j)).join(', ')}), hi) * v${i}`).join('\n    + ')};
}`;
  const dg8 = (name, at) => [0, 1, 2, 3, 4, 5, 6, 7].map((i) => `${name}[${at} + ${i}u]`).join(', ');
  // по четыре блока в группе (у Apple в половине SIMD-ширины иначе простой): k = блок в группе, i = вектор из 16, m = начало блока в общей памяти
  const DG_PER_GROUP = 4;
  const DG_DCT = dgSum8('fwd', (x, k) => dgD(k, x));
  // пиксели блока в px[] → коэффициенты: invocation i отдаёт coef = четвёрку i
  const dgForward = (load) => `  for (var j = 0u; j < 4u; j++) {
    let n = i * 4u + j;
    let at = vec2i(i32(n & 7u), i32(n >> 3u)) + b * 4 - vec2i(4);
    let a = abs(at);
    px[m + n] = ${load};
  }
  workgroupBarrier();
  let rows = fwd(${dg8('px', 'm + (i >> 1u) * 8u')}, i & 1u);
  for (var j = 0u; j < 4u; j++) { tr[m + ((i & 1u) * 4u + j) * 8u + (i >> 1u)] = rows[j]; }
  workgroupBarrier();
  let coef = fwd(${dg8('tr', 'm + (i >> 1u) * 8u')}, i & 1u);`;
  // отражение за краем: at < 0 → −at; at > край → 2·край − at
  const DG_AT = 'fn mirror(a: vec2i, hi: vec2i) -> vec2i { return select(a, 2 * hi - a, a > hi); }';
  const DG_GRID = 'fn blocks(dim: vec2i) -> vec2i { return dim / 4 + vec2i(1); }';
  const DG_COUNT = `${DG_GRID}
// средний счётчик кадров в своей доле кадра под блоком. Точки доли разобраны по всем 16 потокам блока: когда их читает один поток,
// остальные ждут его, и это половина всей чистки узоров. tally читает и отдаёт делитель, counted берёт итог после барьера
var<workgroup> sums: array<atomic<u32>, ${DG_PER_GROUP}>;       // в долях 1/4096
fn tally(b: vec2i, dim: vec2i, k: u32, i: u32) -> f32 {
  let n = blocks(dim);
  let lo = b * dim / n;
  let size = ((b + vec2i(1)) * dim + n - vec2i(1)) / n - lo;
  var s = 0u;
  for (var t = i32(i); t < size.x * size.y; t += 16) { s += u32(textureLoad(st, lo + vec2i(t % size.x, t / size.x), 0).a * 4096.0 + 0.5); }
  atomicAdd(&sums[k], s);
  return f32(size.x * size.y) * 4096.0;
}
fn counted(k: u32, area: f32) -> f32 { return max(f32(atomicLoad(&sums[k])) / area, 1.0); }`;
  const dgGroup = (decls, head, body) => `${head}
${decls.map((d, i) => `@group(0) @binding(${i}) ${d};`).join('\n')}
@compute @workgroup_size(${16 * DG_PER_GROUP}) fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) li: u32) {
  let k = li >> 4u;
  let i = li & 15u;
  let m = k * 64u;
${body}
}`;
  const dgHead = (f16) => `${f16 ? 'enable f16;\n' : ''}alias V = ${f16 ? 'vec4<f16>' : 'vec4f'};
${DG_LUMA}
${DG_DCT}
${DG_AT}`;

  // спектр чистой яркости по всем блокам
  const dgSpectrumSrc = (f16) => dgGroup([dgTex('st'), 'var<storage, read_write> res: array<V>'],
    `${dgHead(f16)}
${DG_GRID}
var<workgroup> px: array<f32, ${64 * DG_PER_GROUP}>;
var<workgroup> tr: array<f32, ${64 * DG_PER_GROUP}>;`, `  let dim = vec2i(textureDimensions(st));
  let hi = dim - vec2i(1);
  let nb = blocks(dim);
  let b = vec2i(i32(wg.x * ${DG_PER_GROUP}u + k), i32(wg.y));
${dgForward('dot(textureLoad(st, mirror(a, hi), 0).rgb, LW)')}
  if (b.x < nb.x) { res[u32(b.y * nb.x + b.x) * 16u + i] = V(coef); }`);

  // гистограмма энергии узоров разницы «сырой − накопленный» на каждом втором блоке по каждой оси
  const dgLearnSrc = (f16) => dgGroup([dgTex('cur'), dgTex('st'), 'var<storage, read_write> hist: array<atomic<u32>>'],
    `${dgHead(f16)}
${DG_COUNT}
var<workgroup> px: array<f32, ${64 * DG_PER_GROUP}>;
var<workgroup> tr: array<f32, ${64 * DG_PER_GROUP}>;`, `  let dim = vec2i(textureDimensions(st));
  let b = vec2i(i32(wg.x * ${DG_PER_GROUP}u + k), i32(wg.y)) * 2;
  let hi = dim - vec2i(1);
  let inside = b.x < blocks(dim).x;
  let area = tally(b, dim, k, i);
${dgForward('dot(textureLoad(cur, mirror(a, hi), 0).rgb - textureLoad(st, mirror(a, hi), 0).rgb, LW)')}
  // накопленный кадр сам содержит долю этого: вычитаем
  workgroupBarrier();
  if (!inside) { return; }
  let n = counted(k, area);
  let d = coef * min(n / max(n - 1.0, 0.5), 2.0);
  let bin = clamp(vec4i((log2(max(d * d, vec4f(1e-12))) - vec4f(${DG_LO}.0)) * ${DG_PER}), vec4i(0), vec4i(255));
  for (var j = 0u; j < 4u; j++) { atomicAdd(&hist[(i * 4u + j) * 256u + u32(bin[j])], 1u); }
  if (i == 0u) { atomicAdd(&hist[16384], u32(n * 256.0 + 0.5)); }`);

  // сила зерна по каждому узору: нижние 30 % разниц. spec[64] = 1: накоплено достаточно, чистим.
  // Частые замеры (после сброса) сглаживаются; редкий берётся как есть: иначе смена зерна между сценами доходила бы секундами
  const dgReduceSrc = (rare) => `
@group(0) @binding(0) var<storage, read_write> hist: array<atomic<u32>>;
@group(0) @binding(1) var<storage, read_write> spec: array<f32>;
@compute @workgroup_size(64) fn main(@builtin(local_invocation_index) p: u32) {
  var total = 0u;
  for (var i = 0u; i < 256u; i++) { total += atomicLoad(&hist[p * 256u + i]); }
  let frames = f32(atomicLoad(&hist[16384])) / (256.0 * f32(max(total, 1u)));
  let use_ = total > 0u && frames >= 1.5;
  if (p == 0u${rare ? ' && use_' : ''}) { spec[64] = select(0.0, 1.0, use_); }
  if (!use_) { return; }
  let target_ = 0.3 * f32(total - 1u);
  var below = 0u;
  var q = 0.0;
  for (var i = 0u; i < 256u; i++) {
    let c = atomicLoad(&hist[p * 256u + i]);
    if (f32(below + c) > target_) {
      q = exp2(${DG_LO}.0 + (f32(i) + (target_ - f32(below) + 0.5) / f32(c)) / ${DG_PER});
      break;
    }
    below += c;
  }
  // 0,1485 = та же доля для квадрата чисто случайного числа с разбросом 1
  let got = clamp(q / 0.1485, 2e-7, 3e-2);
  ${rare ? 'spec[p] = got;' : `let old = spec[p];
  spec[p] = select(got, mix(old, min(got, old * 3.0), 0.3), old > 0.0);`}
}`;

  // чистка внутри блока: узоры слабее остатка зерна гасятся (соседние блоки и узоры голосуют вместе), рисунок остаётся; обратная DCT.
  // Прямая линия идёт через соседние блоки с тем же знаком, зерно нет: среднее по пяти блокам вдоль неё почти чистое, его и возвращаем
  const dgTidySrc = (f16, more = 0) => {
    const around = [-1, 0, 1].flatMap((dy) => [-1, 0, 1].map((dx) => [dx, dy]));
    const near = [-1, 0, 1].flatMap((db) => [-1, 0, 1].map((da) => `en[m + clamp(b + (${db}), 0, 7) * 8 + clamp(a + (${da}), 0, 7)]`));
    return dgGroup(['var<storage, read> spectrum: array<V>', 'var<storage, read> spec: array<f32>', dgTex('st'), 'var<storage, read_write> res: array<V>'],
      `${f16 ? 'enable f16;\n' : ''}alias V = ${f16 ? 'vec4<f16>' : 'vec4f'};
${dgSum8('inv', (k, x) => dgD(k, x))}
${DG_COUNT}
var<workgroup> en: array<f32, ${64 * DG_PER_GROUP}>;
var<workgroup> cut: array<vec4f, ${16 * DG_PER_GROUP}>;
var<workgroup> tr: array<f32, ${64 * DG_PER_GROUP}>;
var<workgroup> lines: array<f32, ${16 * DG_PER_GROUP}>;    // на блок: 8 вертикальных, 8 горизонтальных
fn line(at: u32, f: u32) -> f32 {
  return (lines[at + max(f, 2u) - 1u] + lines[at + f] + lines[at + min(f + 1u, 7u)]) / 3.0;
}
fn vote(m: i32, a: i32, b: i32) -> f32 {
  return (${near.join('\n    + ')}) / 9.0;
}`, `  let dim = vec2i(textureDimensions(st));
  let bp = vec2i(i32(wg.x * ${DG_PER_GROUP}u + k), i32(wg.y));
  let nb = blocks(dim);
  let inside = bp.x < nb.x;
  let block = u32(bp.y * nb.x + min(bp.x, nb.x - 1)) * 16u;
  let area = tally(bp, dim, k, i);
  var e = vec4f(0.0);
  var seen = 0.0;
${around.map(([dx, dy]) => `  {
    let q = bp + vec2i(${dx}, ${dy});
    if (all(q >= vec2i(0)) && all(q < nb)) {
      let v = vec4f(spectrum[u32(q.y * nb.x + q.x) * 16u + i]);
      e += v * v;
      seen += 1.0;
    }
  }`).join('\n')}
  e /= seen;
  let col = i >> 1u;
  let low = (i & 1u) * 4u;
  for (var j = 0u; j < 4u; j++) { en[m + col * 8u + low + j] = e[j]; }
  let across = i < 2u;                       // частота по x нулевая: горизонтальные линии
  let down = !across && low == 0u;           // по y нулевая (первое число четвёрки): вертикальные
  var along = vec4f(0.0);
  if (across || down) {
    let way = select(vec2i(0, 1), vec2i(1, 0), across);
    var got = 0.0;
    for (var o = -2; o <= 2; o++) {
      let q = bp + way * o;
      if (all(q >= vec2i(0)) && all(q < nb)) {
        along += vec4f(spectrum[u32(q.y * nb.x + q.x) * 16u + i]);
        got += 1.0;
      }
    }
    along /= max(got, 1.0);
    if (across) { for (var j = 0u; j < 4u; j++) { lines[k * 16u + 8u + low + j] = along[j] * along[j]; } }
    else { lines[k * 16u + col] = along.x * along.x; }
  }
  workgroupBarrier();
  let n = counted(k, area) + ${more.toFixed(1)};
  var gain = vec4f(1.0);
  var back = vec4f(0.0);
  if (spec[64] > 0.5) {
    for (var j = 0u; j < 4u; j++) {
      let v = vote(i32(m), i32(low + j), i32(col));
      let r = spec[i * 4u + j] * 2.0 / n;
      gain[j] = max(v - r, 0.0) / max(v, 1e-9);
    }
    if (i == 0u) { gain.x = 1.0; }
    for (var j = 0u; j < 4u; j++) {
      if (!(across && low + j > 0u) && !(down && j == 0u)) { continue; }
      let e = line(k * 16u + select(0u, 8u, across), select(col, low + j, across));
      let sure = max(e - spec[i * 4u + j] * ${DG_LINE.toFixed(3)} / n, 0.0) / max(e, 1e-9);
      back[j] = along[j] * max(sure - gain[j], 0.0);
    }
  }
  cut[li] = vec4f(spectrum[block + i]) * gain + back;
  workgroupBarrier();
  let c0 = k * 16u + col * 2u;
  let t = inv(cut[c0].x, cut[c0].y, cut[c0].z, cut[c0].w,
    cut[c0 + 1u].x, cut[c0 + 1u].y, cut[c0 + 1u].z, cut[c0 + 1u].w, i & 1u);
  for (var j = 0u; j < 4u; j++) { tr[m + (low + j) * 8u + col] = t[j]; }
  workgroupBarrier();
  let px = V(inv(${dg8('tr', 'm + col * 8u')}, i & 1u));
  if (inside) { res[block + i] = px; }`);
  };

  // ---- пыль и царапины: пятно есть только в одном кадре --------------------------------------------------------------------------------
  // Известны прошлый чистый (cur + d1) и следующий (base + d2), оба сдвинуты на место текущего. Пятно отличается от обоих в одну сторону,
  // они между собой совпадают, и кольцо вокруг совпадает тоже (движение найдено верно, лишнее только само пятно)
  const DG_DUST = { thr: 0.1, same: 0.035, most: 0.018, room: 0.3 };
  // поле следующий → текущий, перевёрнутое: второго поиска нет
  const dgMirrorSrc = () => dgKernel([dgSamp, dgTex('flow'), dgOut('dst')], `  var b = -${dgSample('flow', 'uv')}.xy;
  b = -${dgSample('flow', 'uv + b / vec2f(dim)')}.xy;
  b = -${dgSample('flow', 'uv + b / vec2f(dim)')}.xy;
  textureStore(dst, p, vec4f(b, 0.0, 0.0));`);
  // поиск идёт на половинном размере: пятно меньше двух точек всё равно неотличимо от зерна. Четыре выборки = сглаженный квадрат 4×4 с краями
  const dgHitSrc = () => dgKernel([dgSamp, dgTex('cur'), dgTex('base'), dgTex('d1'), dgTex('d2'), dgOut('dst')], `  let px = 0.9 / vec2f(textureDimensions(cur));
  var one = vec3f(0.0);
  var two = vec3f(0.0);
${[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => `  {
    let at = uv + vec2f(${x}.0, ${y}.0) * px;
    one += ${dgSample('d1', 'at')}.rgb;
    two += ${dgSample('cur', 'at')}.rgb - ${dgSample('base', 'at')}.rgb - ${dgSample('d2', 'at')}.rgb;
  }`).join('\n')}
  let a = -0.25 * dot(one, LW);
  let b = 0.25 * dot(two, LW);
  let gap = abs(b - a);
  let hit = a * b > 0.0 && min(abs(a), abs(b)) > ${DG_DUST.thr} && gap < ${DG_DUST.same};
  textureStore(dst, p, vec4f(select(0.0, 1.0, hit), max(abs(a), gap), 0.0, 0.0));`, 'dst', DG_LUMA);
  // пятно расширяется на r точек половинного размера: перед проверкой кольца на одну (иначе кольца не остаётся), перед вырезанием на две
  const dgGrowSrc = (r) => dgKernel([dgTex('src'), dgOut('dst')], `  var m = 0.0;
  for (var y = -${r}; y <= ${r}; y++) {
    for (var x = -${r}; x <= ${r}; x++) {
      if (abs(x) + abs(y) < ${r + 2}) { m = max(m, textureLoad(src, clamp(p + vec2i(x, y), vec2i(0), dim - vec2i(1)), 0).r); }
    }
  }
  textureStore(dst, p, vec4f(m, 0.0, 0.0, 0.0));`);
  // кольцо: средняя разница вне пятен и доля точек вне пятен в окне 9×9 (18×18 на полном)
  const dgRingXSrc = () => dgKernel([dgTex('mark'), dgTex('grown'), dgOut('dst')], `  var s = vec2f(0.0);
  for (var k = -4; k <= 4; k++) {
    let at = clamp(p + vec2i(k, 0), vec2i(0), dim - vec2i(1));
    let off = 1.0 - textureLoad(grown, at, 0).r;
    s += vec2f(textureLoad(mark, at, 0).g * off, off);
  }
  textureStore(dst, p, vec4f(s / 9.0, 0.0, 0.0));`);
  const dgRingYSrc = () => dgKernel([dgTex('src'), dgOut('dst')], `  var s = vec2f(0.0);
  for (var k = -4; k <= 4; k++) { s += textureLoad(src, clamp(p + vec2i(0, k), vec2i(0), dim - vec2i(1)), 0).xy; }
  textureStore(dst, p, vec4f(s / 9.0, 0.0, 0.0));`);
  const dgDecideSrc = () => dgKernel([dgTex('mark'), dgTex('ring'), dgOut('dst')], `  let r = textureLoad(ring, p, 0).xy;
  let hit = textureLoad(mark, p, 0).r > 0.5 && r.x / max(r.y, 0.05) < ${DG_DUST.most} && r.y > ${DG_DUST.room};
  textureStore(dst, p, vec4f(select(0.0, 1.0, hit), 0.0, 0.0, 0.0));`);
  // вырезать пятна и из показа, и из накопленного: на их месте середина прошлого и следующего. Остальные точки проходят насквозь
  const dgCutSrc = () => dgKernel([dgSamp, dgTex('cur'), dgTex('base'), dgTex('d1'), dgTex('d2'), dgTex('shown'), dgTex('grown'), dgOut('state'), dgOut('dst')], `  let m = ${dgSample('grown', 'uv')}.r;
  let b = textureLoad(base, p, 0);
  let c = textureLoad(shown, p, 0).rgb;
  if (m <= 0.0) { textureStore(state, p, b); textureStore(dst, p, vec4f(c, 0.0)); return; }
  let fill = 0.5 * (textureLoad(cur, p, 0).rgb + textureLoad(d1, p, 0).rgb + b.rgb + textureLoad(d2, p, 0).rgb);
  textureStore(state, p, vec4f(mix(b.rgb, fill, m), b.a * (1.0 - m) + m));
  textureStore(dst, p, vec4f(mix(c, fill, m), m));`);

  // крупный кадр чистится вполцены (на кадре 1/2): здесь к полному прибавляется увеличенная разница «чистый − ужатый», мелочь остаётся как есть
  const dgExpandSrc = (type) => dgKernel([dgSamp, `var src: ${type}`, dgTex('clean'), dgTex('small'), dgOut('dst')], `  let c = textureSampleBaseClampToEdge(src, samp, uv).rgb + ${dgSample('clean', 'uv')}.rgb - ${dgSample('small', 'uv')}.rgb;
  textureStore(dst, p, vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), 1.0));`);

  const DG_COLOR = `
/*@include ../shaders/picture/color.wgsl*/`;

  // сборка: каждая точка из четырёх блоков с окном, сверху поправка цвета и смешивание с исходным по «насколько убирать»
  // dust: в альфе st лежит маска пятен, там сила чистки всегда полная
  const dgAssembleSrc = (f16, dust) => dgKernel(['var<storage, read> blocks_: array<V>', dgTex('st'), dgTex('cur'), dgTex('tint'), dgSamp, dgUni, dgOut('dst')], `  let now = textureLoad(cur, p, 0).rgb;
  if (u.split > 0.5 && uv.x < 0.5) { textureStore(dst, p, vec4f(now, 1.0)); return; }
  let nb = dim / 4 + vec2i(1);
  let first = p >> vec2u(2u);
  let off = p & vec2i(3);
  // окно sin²: у двух соседних блоков веса в сумме 1
  let s = sin((vec2f(off) + vec2f(4.5)) * 0.3926990817);
  let w0 = s * s;
  var y = 0.0;
  var total = 0.0;
${[[0, 0], [1, 0], [0, 1], [1, 1]].map(([x, yy]) => `  {
    let b = first + vec2i(${x}, ${yy});
    if (all(b < nb)) {
      let o = off + vec2i(${x ? 0 : 4}, ${yy ? 0 : 4});
      let w = ${x ? '(1.0 - w0.x)' : 'w0.x'} * ${yy ? '(1.0 - w0.y)' : 'w0.y'};
      y += w * f32(blocks_[u32(b.y * nb.x + b.x) * 16u + u32(o.y * 2 + (o.x >> 2u))][o.x & 3]);
      total += w;
    }
  }`).join('\n')}
  let base = textureLoad(st, p, 0).rgb;
  let c = ${dgSample('tint', '(vec2f(p) + vec2f(0.5)) / (2.0 * vec2f(textureDimensions(tint)))')}.xy;
  let clean = base + vec3f(c.x, -(0.2126 * c.x + 0.0722 * c.y) / 0.7152, c.y) + vec3f(y / total - dot(base, LW));
  let keep = u.k * (1.0 - DG_SKIN * skinOf(oklab(toLin(clamp(clean, vec3f(0.0), vec3f(1.0))))));
  textureStore(dst, p, vec4f(clamp(mix(now, clean, ${dust ? 'mix(keep, 1.0, textureLoad(st, p, 0).a)' : 'keep'}), vec3f(0.0), vec3f(1.0)), 1.0));`, 'dst', `${f16 ? 'enable f16;\n' : ''}alias V = ${f16 ? 'vec4<f16>' : 'vec4f'};\n${DG_LUMA}\n${DG_U}\nconst DG_SKIN = ${DG_SKIN};${DG_COLOR}`);
