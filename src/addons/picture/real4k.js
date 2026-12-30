//! настоящий ли 4K: есть ли в кадре выше 1080p рисунок или это растянутый 1080p. Ответ запоминается по фильму и виден в меню «Качество» под строкой 4K
  // ---- настоящий ли 4K ---------------------------------------------------------------------------------------------------------------------
  // Мера (tools/grain/honest.py): кадр делится на плитки, в каждой энергия мелкой полосы 1080p…4K (кадр минус ужатый вдвое и возвращённый)
  // и соседней 540p…1080p. Ровные плитки дают зерно, контурные дают зерно и рисунок: зерно вычитается, остаётся доля рисунка выше 1080p.
  // Пороги предварительные: проверены на восьми кадрах
  const R4K = {
    skip: 180,        // секунд начала фильма не мерить: заставки студий и титры рисуют отдельно
    short: 600,       // у роликов короче начало не пропускается
    every: 6000,      // мс между замерами
    need: 30,         // годных кадров до вывода (около трёх минут просмотра)
    hint: 10,         // со скольких годных кадров говорить, на что пока похоже
    edge: 2,          // кадр годится, если на контурах в полосе 540p…1080p не меньше стольких уровней
    share: 0.12,      // доля мелкой полосы от соседней: ниже это растянутый 1080p
    level: 3,         // уровней рисунка выше 1080p: ниже на глаз почти не отличить
  };
  const R4K_TEXT = { 1: '4K растянут из 1080p', 2: '4K настоящий, но почти не отличается от 1080p', 3: '4K настоящий' };
  const R4K_HINT = { 1: 'растянутый 1080p', 2: 'настоящий, но почти как 1080p', 3: 'настоящий' };

  // одна группа = одна плитка 16×16 (берётся каждая вторая по обеим сторонам). Выход на плитку: средние квадраты мелкой и соседней полос
  const CS_R4K = `
@group(0) @binding(0) var src: texture_external;
@group(0) @binding(1) var<storage, read_write> res: array<vec2f>;
var<workgroup> y: array<f32, 1024>;       // 32×32 точки вокруг плитки
var<workgroup> s: array<f32, 256>;        // они же вдвое меньше
var<workgroup> s2: array<f32, 64>;        // и вчетверо
var<workgroup> e1: array<f32, 256>;
var<workgroup> e2: array<f32, 64>;
// веса растяжения вдвое (бикубика): для чётной и нечётной точки, начиная с соседа i − 2 и i − 1
fn weights(odd: i32) -> vec4f {
  return select(vec4f(-0.0234375, 0.2265625, 0.8671875, -0.0703125), vec4f(-0.0703125, 0.8671875, 0.2265625, -0.0234375), odd == 1);
}
@compute @workgroup_size(16, 16) fn main(@builtin(workgroup_id) wg: vec3u, @builtin(num_workgroups) count: vec3u, @builtin(local_invocation_index) li: u32) {
  let hi = vec2i(textureDimensions(src)) - vec2i(1);
  let origin = vec2i(wg.xy) * 32 - vec2i(8);
  for (var j = 0u; j < 4u; j++) {
    let n = li * 4u + j;
    let at = clamp(origin + vec2i(i32(n % 32u), i32(n / 32u)), vec2i(0), hi);
    y[n] = dot(textureLoad(src, at).rgb, vec3f(0.2126, 0.7152, 0.0722));
  }
  workgroupBarrier();
  let p = vec2u(li % 16u, li / 16u);
  let q = p.y * 64u + p.x * 2u;
  s[li] = 0.25 * (y[q] + y[q + 1u] + y[q + 32u] + y[q + 33u]);
  workgroupBarrier();
  if (li < 64u) {
    let h = (li / 8u) * 32u + (li % 8u) * 2u;
    s2[li] = 0.25 * (s[h] + s[h + 1u] + s[h + 16u] + s[h + 17u]);
  }
  workgroupBarrier();
  {
    let at = vec2i(p) + vec2i(8);
    let base = (at >> vec2u(1u)) - vec2i(2) + (at & vec2i(1));
    let wx = weights(at.x & 1);
    let wy = weights(at.y & 1);
    var up = 0.0;
    for (var j = 0; j < 4; j++) {
      var row = 0.0;
      for (var i = 0; i < 4; i++) { row += wx[i] * s[(base.y + j) * 16 + base.x + i]; }
      up += wy[j] * row;
    }
    let d = y[at.y * 32 + at.x] - up;
    e1[li] = d * d;
  }
  if (li < 64u) {
    let at = vec2i(i32(li % 8u), i32(li / 8u)) + vec2i(4);
    let base = (at >> vec2u(1u)) - vec2i(2) + (at & vec2i(1));
    let wx = weights(at.x & 1);
    let wy = weights(at.y & 1);
    var up = 0.0;
    for (var j = 0; j < 4; j++) {
      var row = 0.0;
      for (var i = 0; i < 4; i++) { row += wx[i] * s2[(base.y + j) * 8 + base.x + i]; }
      up += wy[j] * row;
    }
    let d = s[at.y * 16 + at.x] - up;
    e2[li] = d * d;
  }
  workgroupBarrier();
  if (li == 0u) {
    var a = 0.0;
    var b = 0.0;
    for (var i = 0u; i < 256u; i++) { a += e1[i]; }
    for (var i = 0u; i < 64u; i++) { b += e2[i]; }
    res[wg.y * count.x + wg.x] = vec2f(a / 256.0, b / 64.0) * 65025.0;     // в уровнях яркости 0..255
  }
}`;

  const r4Median = (a) => [...a].sort((x, y) => x - y)[a.length >> 1];
  // числа плиток одного кадра → { share, level } или null, если контуров в кадре не хватает
  function r4Frame(v) {
    const tiles = [];
    for (let i = 0; i < v.length; i += 2) tiles.push([v[i], v[i + 1]]);
    tiles.sort((a, b) => a[1] - b[1]);
    const flat = tiles.slice(0, Math.ceil(tiles.length * 0.3)), edges = tiles.slice(Math.floor(tiles.length * 0.95));
    const mean = (k) => edges.reduce((sum, t) => sum + t[k], 0) / edges.length - r4Median(flat.map((t) => t[k]));
    const fine = Math.max(mean(0), 0), mid = mean(1);
    return mid >= R4K.edge * R4K.edge ? { share: fine / mid, level: Math.sqrt(fine) } : null;
  }

  const r4Code = (got) => (r4Median(got.map((x) => x.share)) < R4K.share ? 1 : r4Median(got.map((x) => x.level)) < R4K.level ? 2 : 3);

  function r4Free(s) {
    const r = s.r4;
    if (!r) return;
    r.out.destroy(); r.buf.destroy();
    s.r4 = null;
  }

  const is4k = (v) => v.videoWidth > 2048 || v.videoHeight > 1200;
  const r4Skip = (v) => (v.duration >= R4K.short ? Math.max(0, R4K.skip - v.currentTime) : 0);      // сколько секунд начала ещё пропускать

  // из render: на каждый новый кадр. Свой командный буфер: идёт и тогда, когда играет само видео
  function real4kSample(newFrame) {
    const cur = st, v = cur.video, w = v.videoWidth, h = v.videoHeight;
    if (!newFrame || v.paused || !is4k(v) || r4Skip(v)) return;
    const key = anKey(), id = key + ' ' + w + 'x' + h;
    if (key && S.real4k.some((x) => x[0] === key)) return;      // про этот фильм уже известно
    const { device } = gpu;
    const nx = Math.floor(w / 32), ny = Math.floor(h / 32), size = nx * ny * 8;
    if (!cur.r4 || cur.r4.id !== id) {
      r4Free(cur);
      cur.r4 = { id, got: [], tries: 0, code: 0, busy: false, err: false, t: -1e9,
        out: device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }),
        buf: device.createBuffer({ size, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }) };
    }
    const r = cur.r4, now = performance.now();
    if (r.code || r.busy || now - r.t < R4K.every) return;
    r.t = now; r.busy = true;
    csShared('real4k', () => CS_R4K).then((pipe) => {
      if (cur.dead || cur.r4 !== r) return;
      const enc = device.createCommandEncoder(), cp = enc.beginComputePass();
      cp.setPipeline(pipe);
      cp.setBindGroup(0, bindOf(pipe, [device.importExternalTexture({ source: v }), { buffer: r.out }]));
      cp.dispatchWorkgroups(nx, ny);
      cp.end();
      enc.copyBufferToBuffer(r.out, 0, r.buf, 0, size);
      device.queue.submit([enc.finish()]);
      return r.buf.mapAsync(GPUMapMode.READ).then(() => {
        const got = r4Frame(new Float32Array(r.buf.getMappedRange()));
        r.buf.unmap();
        r.busy = false;
        r.tries++;
        if (got) r.got.push(got);
        if (r.got.length < R4K.need) return;
        r.code = r4Code(r.got);
        if (key) set('real4k', S.real4k.filter((x) => x[0] !== key).concat([[key, r.code]]).slice(-300));
      });
    }).catch((e) => { if (cur.r4 === r) { r.err = true; console.warn('[vx] проверка 4K', e); } });      // busy остаётся: не повторяем
  }

  // строка для меню «Качество»; '' = сказать нечего
  function real4kText() {
    if (!st || st.dead) return '';
    const key = anKey(), known = key && S.real4k.find((x) => x[0] === key), r = st.r4, done = R4K_TEXT[known ? known[1] : r ? r.code : 0];
    if (done) return done;
    if (r && r.err) return 'Проверить, настоящий ли 4K, не получилось';
    if (!is4k(st.video)) return 'Настоящий ли он, проверю за несколько минут просмотра в 4K';
    const got = r ? r.got : [];
    const good = r && r.tries >= 5 ? Math.max(0.2, got.length / r.tries) : 1;         // тёмные и размытые кадры не годятся: ждать дольше
    const min = Math.ceil((r4Skip(st.video) + (R4K.need - got.length) * R4K.every / 1000 / good) / 60);
    return `Проверяю, настоящий ли 4K. Ответ примерно через ${min} мин просмотра` + (got.length >= R4K.hint ? `, пока похоже на ${R4K_HINT[r4Code(got)]}` : '');
  }
