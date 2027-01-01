//! узнавание рисованного по самим кадрам: рисунок держат по 2-3 кадра, съёмка меняется на каждом
  // Числа подобраны замерами на живом и рисованном видео: менять только с новыми замерами.
  // win секунд окна, hold доля повторов для «да», live кадров с движением, чтобы судить, on / off окон подряд
  const AN_RULE = { win: 20, hold: .3, live: 72, on: 5, off: 10 };
  const AN_LOOK = 600;                // секунд фильма без «да», после которых больше не смотрим

  // ---- правило: ряд кадров [время, D]; D = наибольший по кадру сдвиг куска 4×4 против прошлого кадра -------------------------------------------
  // повтор: сдвиг втрое меньше наибольшего из двух соседей с каждой стороны (если те двигались); -1 = кадр не в счёт
  function anHolds(rows) {
    const o = [];
    for (let i = 2; i < rows.length - 2; i++) {
      if (rows[i + 2][0] - rows[i - 2][0] > .4) { o.push(-1); continue; }
      const d = Math.max(rows[i][1], .5), a = Math.max(rows[i - 2][1], rows[i - 1][1]), b = Math.max(rows[i + 1][1], rows[i + 2][1]), m = Math.min(a, b);
      o.push(m <= 6 ? -1 : d * 3 < m ? 1 : 0);
    }
    return o;
  }
  // Выше 31 к/с не судим: телевизионная съёмка и хроника, пересчитанные в 50-60 к/с, дают те же повторы, что рисовка
  const anFast = (rows) => rows.length > 50 && rows[rows.length - 1][0] - rows[0][0] < rows.length * .032;
  // Без фазы, где повтор почти каждый раз: её сделал пересчёт частоты. Все фазы такие: это рисунок держат долго, оставляем.
  function anUnpull(h, P, least) {
    const bad = [];
    for (let f = 0; f < P; f++) {
      let a = 0, b = 0;
      for (let i = f; i < h.length; i += P) { a += h[i] >= 0; b += h[i] === 1; }
      if (a >= least && b / a > .85) bad.push(f);
    }
    return bad.length && bad.length < P ? h.filter((_, i) => !bad.includes(i % P)) : h;
  }
  // Доля повторов в окне. 24 -> 30 к/с ищется кусками по 60 кадров (на склейке фаза сбивается), остальные пересчёты по всему окну.
  function anShare(rows) {
    const src = anHolds(rows); let h = [];
    for (let i = 0; i < src.length; i += 60) h = h.concat(anUnpull(src.slice(i, i + 60), 5, 6));
    if (h.length === src.length) for (const P of [2, 3, 4, 6]) { h = anUnpull(src, P, 11); if (h !== src) break; }
    // Промежутки между повторами: у рисовки обычно 1-2 кадра, 3 и больше даёт немая плёнка 16-20 к/с, растянутая до 24
    const gaps = [];
    let live = 0, rep = 0, prev = -1;
    h.forEach((x, i) => {
      live += x >= 0; rep += x === 1;
      if (x < 0) prev = -1; else if (x === 1) { if (prev >= 0) gaps.push(i - prev); prev = i; }
    });
    const gap = gaps.sort((x, y) => x - y)[gaps.length >> 1] || 0;
    return { live, hold: !live ? NaN : gap > 2 ? 0 : rep / live };
  }
  // add() на каждый новый кадр; ответ: undefined (ещё не ясно) | true (рисованное) | false.
  // «Да» окончательно, «нет» ещё может стать «да». Перемотка ответ не сбрасывает. watched = сколько секунд фильма увидено.
  function anJudge() {
    const R = AN_RULE;
    let rows = [], clock = 0, watched = 0, last = null, next = 1, yes = 0, no = 0, value;
    return {
      get watched() { return watched; },
      add(time, D) {
        if (value) return value;
        const dt = last === null ? 0 : time - last, step = dt > 0 && dt < .2;
        last = time; clock += step ? dt : 1; watched += step ? dt : 0;
        rows.push([clock, D]);
        if (clock < next) return value;
        next = clock + 1;
        rows = rows.filter((r) => r[0] > clock - R.win);
        const s = anShare(rows);
        if (s.live < R.live || anFast(rows)) { yes = 0; return value; }
        if (s.hold >= R.hold) { yes++; no = 0; } else { no++; yes = 0; }
        if (yes >= R.on) value = true; else if (no >= R.off) value = false;
        return value;
      },
    };
  }

  // ---- D на видеокарте: кадр 1/4 (у 4K точки по 2×2, то есть 1/8) против прошлого; ответ в тысячных долях уровня 0..255 ------------------------
  const anMoveSrc = () => `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> seen: array<f32>;
@group(0) @binding(2) var<storage, read_write> top: atomic<u32>;
@group(0) @binding(3) var<uniform> u: vec4u;          // x: сторона точки в точках src; y: точек по ширине
var<workgroup> d: array<f32, 16>;
@compute @workgroup_size(4, 4) fn main(@builtin(global_invocation_id) g: vec3u, @builtin(local_invocation_index) li: u32) {
  let n = i32(u.x);
  let last = vec2i(textureDimensions(src)) - vec2i(1);
  var y = 0.0;
  for (var j = 0; j < n; j++) { for (var i = 0; i < n; i++) { y += textureLoad(src, min(vec2i(g.xy) * n + vec2i(i, j), last), 0).r; } }
  y /= f32(n * n);
  let at = g.y * u.y + g.x;
  d[li] = abs(y - seen[at]);
  seen[at] = y;
  workgroupBarrier();
  if (li > 0u) { return; }
  var sum = 0.0;
  for (var i = 0u; i < 16u; i++) { sum += d[i]; }
  atomicMax(&top, u32(sum * ${(255 * 1000 / 16).toFixed(1)}));
}`;

  // Взгляд на один фильм: s.eye есть только пока ищем. Чтение с видеокарты не ждём: буферов столько, сколько ответов в пути
  function anEyeNew(s, key) {
    const e = { key, judge: anJudge(), value: undefined, done: false, time: -1, pipe: null, src: null, bg: null, bw: 0, bh: 0, res: [], free: [], job: null };
    csShared('an move', anMoveSrc).then((p) => { e.pipe = p; }).catch((x) => { console.warn('[vx] аниме: взгляд', x); e.done = true; });
    return (s.eye = e);
  }
  function anEyeDrop(e) { freeSet(e); e.free.length = 0; e.job = null; e.src = null; }
  function anEyeFree(s) { if (s && s.eye) { anEyeDrop(s.eye); s.eye = null; } }

  // размер кадра сменился: прошлое не с чем сравнивать
  function anEyeSize(e, s) {
    anEyeDrop(e);
    const { device } = gpu, k = s.vw > 2600 ? 2 : 1;
    const keep = (size, usage) => { const b = device.createBuffer({ size, usage }); e.res.push(b); return b; };
    e.src = s.qY;
    e.bw = Math.max(1, Math.floor(s.qw / k) >> 2);
    e.bh = Math.max(1, Math.floor(s.qh / k) >> 2);
    const u = keep(16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    device.queue.writeBuffer(u, 0, new Uint32Array([k, e.bw * 4, 0, 0]));
    e.top = keep(4, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST);
    e.bg = bindOf(e.pipe, [s.qY.createView(), { buffer: keep(e.bw * e.bh * 64, GPUBufferUsage.STORAGE) }, { buffer: e.top }, { buffer: u }]);
    e.fresh = true;
  }

  // после прохода, посчитавшего кадр 1/4. Тот же кадр второй раз не берём: повтор с D = 0 был бы ложным «да»
  function anEyeEncode(enc, s) {
    const e = s.eye, time = s.lastMT;
    if (!e || !e.pipe || e.done || time < 0 || time === e.time) return;
    if (e.src !== s.qY) anEyeSize(e, s);
    e.time = time;
    let buf = e.free.pop();
    if (!buf) { buf = gpu.device.createBuffer({ size: 4, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }); e.res.push(buf); }
    e.job = { buf, time: e.fresh ? null : time };       // первый кадр сравнивать не с чем
    e.fresh = false;
    enc.clearBuffer(e.top);
    const cp = enc.beginComputePass();
    cp.setPipeline(e.pipe);
    cp.setBindGroup(0, e.bg);
    cp.dispatchWorkgroups(e.bw, e.bh);
    cp.end();
    enc.copyBufferToBuffer(e.top, 0, buf, 0, 4);
  }
  // после submit; ответы приходят по порядку отправки
  function anEyePost(s) {
    const e = s.eye, job = e && e.job;
    if (!job) return;
    e.job = null;
    job.buf.mapAsync(GPUMapMode.READ).then(() => {
      const d = new Uint32Array(job.buf.getMappedRange())[0] / 1000;
      job.buf.unmap();
      e.free.push(job.buf);
      if (s.eye !== e || e.done || job.time === null) return;
      e.value = e.judge.add(job.time, d);
      if (e.value || e.judge.watched >= AN_LOOK) { e.done = true; anEyeDrop(e); }
    }).catch(() => {});                                  // буфер убран вместе со взглядом
  }

  // Ответ про то, что на экране: true (рисованное) | false | undefined (пока неизвестно); final = «нет» больше не передумаем.
  // На стенде ответ задаётся из страницы: window.__vxEye = true | false
  function anLook(s) {
    const told = UW.__vxEye;
    if (typeof told === 'boolean') return { value: told, final: true };
    const e = s.eye && s.eye.key === anKey() ? s.eye : (anEyeFree(s), anEyeNew(s, anKey()));
    return { value: e.value, final: e.done };
  }
