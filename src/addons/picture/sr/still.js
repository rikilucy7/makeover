//! стоп-кадр: на паузе остановленный кадр считается любой сетью кусками, готовые варианты держатся для мгновенного сравнения
  // ---- стоп-кадр ----------------------------------------------------------------------------------------------------------------------------
  // Лимиты времени кадра, «Авто» и облегчение здесь не действуют. Кадр копируется в обычную текстуру (для «размытых мест» ужатую
  // в 2 или 4 раза), сеть считает выбранные куски порциями по атласу, порция = одна отправка на видеокарту. Play, перемотка,
  // новый файл и смена качества убирают всё посчитанное. Состояние: st.still = { variants, show, job, err, off() }
  const ST_ROOM = 4;                       // мест в атласе по стороне: порция не больше 16 кусков
  const ST_KEEP = 4;                       // столько готовых вариантов держим самое большее
  const ST_MEM = 300e6;                    // и не больше стольких байт на их добавки (4K: 66 МБ на вариант)
  const ST_WHERE = ['весь кадр', 'фокус', 'размытые места'];

  const stillShown = (s) => (s && s.still && s.still.variants[s.still.show]) || null;

  // кадр видео → обычная текстура: точка в точку или среднее по d×d
  const stCopySrc = () => `
@group(0) @binding(0) var src: texture_external;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var<uniform> k: vec4f;          // ширина и высота видео, во сколько раз ужать
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  return vec4f(p[i], 0.0, 1.0);
}
@fragment fn fs(@builtin(position) pos: vec4f) -> @location(0) vec4f {
  let at = pos.xy * k.z / k.xy;
  if (k.z < 3.0) { return textureSampleBaseClampToEdge(src, samp, at); }
  let o = vec2f(1.0) / k.xy;
  return 0.25 * (textureSampleBaseClampToEdge(src, samp, at - o) + textureSampleBaseClampToEdge(src, samp, at + o)
    + textureSampleBaseClampToEdge(src, samp, at + vec2f(o.x, -o.y)) + textureSampleBaseClampToEdge(src, samp, at + vec2f(-o.x, o.y)));
}`;

  // «слегка размытые места»: в каждой клетке куска отрезки по 9 точек. Контур есть, если яркость по отрезку меняется заметно;
  // отношение самой большой соседней разности к полной говорит о ширине перехода: около 1 = резко (или зерно), очень мало = боке.
  // su.vw/vh = размер входа сети, k.x = во сколько раз он меньше видео
  const stBlurSrc = () => `${SR_SU}
@group(0) @binding(0) var src: texture_external;
@group(0) @binding(1) var samp: sampler;
@group(0) @binding(2) var<uniform> su: SU;
@group(0) @binding(3) var<uniform> k: vec4f;          // d, нижняя и верхняя границы «слегка размыто», ширина видео в точках
@group(0) @binding(4) var<storage, read_write> tstat: array<vec4f>;
var<workgroup> wa: array<vec4f, 64>;
fn lum(p: vec2f) -> f32 {
  let dim = vec2f(f32(su.vw), f32(su.vh)) * k.x;
  return dot(textureSampleBaseClampToEdge(src, samp, p / dim).rgb, ${SR_LUMA});
}
@compute @workgroup_size(8, 8) fn main(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_id) li: vec3u, @builtin(local_invocation_index) n: u32) {
  let p = (vec2f(wg.xy * ${SR_TILE}u + li.xy * 8u) + vec2f(4.0)) * k.x + vec2f(0.5);
  var soft = 0.0;
  var sharp = 0.0;
  var edge = 0.0;
  var mean = 0.0;
  for (var dir = 0u; dir < 2u; dir++) {
    let step = select(vec2f(0.0, 1.0), vec2f(1.0, 0.0), dir == 0u);
    var was = lum(p - 4.0 * step);
    var lo = was;
    var hi = was;
    var m = 0.0;
    for (var i = -3; i <= 4; i++) {
      let y = lum(p + f32(i) * step);
      m = max(m, abs(y - was));
      lo = min(lo, y);
      hi = max(hi, y);
      was = y;
    }
    mean += 0.5 * (lo + hi) * 0.5;
    let range = hi - lo;
    if (range > 0.07) {
      let r = m / range;
      if (r >= k.y && r <= k.z) { soft += 1.0; edge += range; }
      if (r > k.z + 0.08) { sharp += 1.0; }
    }
  }
  wa[n] = vec4f(soft, sharp, edge, mean);
  workgroupBarrier();
  if (n == 0u) {
    var s = vec4f(0.0);
    for (var i = 0u; i < 64u; i++) { s += wa[i]; }
    var score = 0.0;
    // тёмное, пустое и куски, где резкого не меньше, чем размытого (лицо на фоне, зерно), не берём
    if (s.x >= 4.0 && s.x > 1.5 * s.y && s.w / 64.0 > 0.13) { score = sqrt(s.x / 128.0) * (s.z / s.x); }
    tstat[wg.y * su.cols + wg.x] = vec4f(score, 0.0, 0.0, 0.0);
  }
}`;

  // добавка с сетки входа (после ужатия в d раз) → в разрешение видео: билинейно по сетке 2× сети
  const stExpandSrc = () => `
@group(0) @binding(0) var part: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var<uniform> k: vec4f;          // d
fn at(h: vec2i) -> f32 {
  let c = clamp(h, vec2i(0), vec2i(textureDimensions(part)) * 2 - vec2i(1));
  return textureLoad(part, c >> vec2u(1u), 0)[u32((c.y & 1) * 2 + (c.x & 1))];
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let q = vec2i(g.xy);
  if (any(q >= vec2i(textureDimensions(dst)))) { return; }
  let h = (vec2f(q) + vec2f(0.5)) * 2.0 / k.x - vec2f(0.5);
  let b = vec2i(floor(h));
  let f = h - floor(h);
  textureStore(dst, q, vec4f(mix(mix(at(b), at(b + vec2i(1, 0)), f.x), mix(at(b + vec2i(0, 1)), at(b + vec2i(1, 1)), f.x), f.y)));
}`;

  // clean: копия и размытие берут не <video>, а чистый кадр
  function stTools(clean = false) {
    const g = gpu, { device } = g, at = clean ? 'stillClean' : 'still', input = clean ? texInput : (code) => code;
    if (g[at]) return g[at];
    const cs = (code) => device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint: 'main' } });
    const module = device.createShaderModule({ code: input(stCopySrc()) });
    return (g[at] = {
      copy: device.createRenderPipeline({ layout: 'auto', vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets: [{ format: 'rgba8unorm' }] } }),
      stat: cs(input(srStatSrc())), select: cs(srSelectSrc()), blur: cs(input(stBlurSrc())), expand: cs(stExpandSrc()),
    });
  }

  function stFreeVariant(x) { x.res.destroy(); x.low.destroy(); x.sru.destroy(); x.tw.destroy(); }

  // всё убрать: снова идёт фильм с прежними настройками
  function srStillDrop() {
    const s = st, z = s && s.still;
    if (!z) return;
    if (z.job) z.job.cancel = true;
    z.variants.forEach(stFreeVariant);
    z.off();
    s.still = null;
    s.srHide = false;
    syncUi();
    kick();
  }

  function stState(s) {
    if (s.still) return s.still;
    const v = s.video, EV = ['play', 'seeking', 'emptied', 'loadedmetadata', 'resize'], drop = () => { if (st === s) srStillDrop(); };
    for (const e of EV) v.addEventListener(e, drop);
    return (s.still = { variants: [], show: -1, job: null, err: '', off: () => { for (const e of EV) v.removeEventListener(e, drop); } });
  }

  function stShow(i) {                     // i = -1: «без сети»
    const z = st && st.still;
    if (!z) return;
    if (i >= 0) { z.show = i; st.srHide = false; } else st.srHide = true;
    syncUi();
    kick();
  }

  function stStop() {
    const z = st && st.still;
    if (z && z.job) z.job.cancel = true;
  }

  // выбор кусков на видеокарте → веса на процессоре
  async function stPick(o, temp) {
    const { device, sampler } = gpu, T = stTools();
    const { cols, rows, N, gw, gh, vw, vh, d, where, pct } = o;
    const STORE = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
    const buf = (size, usage = STORE) => { const b = device.createBuffer({ size: Math.ceil(size / 16) * 16, usage }); temp.push(b); return b; };
    const su = buf(48, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST), stb = buf(16 * (N + 1)), tstat = buf(16 * N), prev = buf(4 * 64 * N), tw = buf(4 * N, STORE | GPUBufferUsage.COPY_SRC);
    const k = buf(16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST), read = buf(4 * N, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST);
    const data = new ArrayBuffer(48), u = new Uint32Array(data), f = new Float32Array(data);
    u.set([cols, rows, gw, gh, Math.max(1, Math.round(N * pct / 100)), 1, 0, 0]);
    f.set([0, 0, gw, gh], 8);
    device.queue.writeBuffer(su, 0, data);
    device.queue.writeBuffer(k, 0, new Float32Array([d, ...srBlurBand(d), vw]));
    const enc = device.createCommandEncoder(), cp = enc.beginComputePass();
    const run = (pipe, entries, x, y) => { cp.setPipeline(pipe); cp.setBindGroup(0, srBind(pipe, entries)); cp.dispatchWorkgroups(x, y || 1); };
    const ext = device.importExternalTexture({ source: o.video });
    if (where === 2) run(T.blur, [[0, ext], [1, sampler], [2, srB(su)], [3, srB(k)], [4, srB(tstat)]], cols, rows);
    else {
      const e = [[0, ext], [1, sampler], [2, srB(su)], [3, srB(stb)], [4, srB(prev)], [5, srB(tstat)]];
      run(T.stat, e, cols, rows);
      run(T.stat, e, cols, rows);          // второй раз: «движение» против того же кадра = 0
    }
    run(T.select, [[0, srB(su)], [1, srB(tstat)], [2, srB(stb)], [3, srB(tw)]], 1);
    cp.end();
    enc.copyBufferToBuffer(tw, 0, read, 0, 4 * N);
    device.queue.submit([enc.finish()]);
    await read.mapAsync(GPUMapMode.READ);
    return new Float32Array(read.getMappedRange().slice(0, 4 * N));
  }

  async function stPipes(net, e) {
    const P = srPipes(net, e, 's');
    while (!P.ready && !P.err) await new Promise((r) => setTimeout(r, 30));
    if (P.err) throw new Error('сеть не собралась: ' + P.err);
    return P;
  }

  async function srStillRun() {
    const s = st;
    if (!s || !S.on || !gpu) return toast('Улучшение картинки выключено', 1600, true);
    const v = s.video;
    if (!v.paused || v.seeking || v.readyState < 2) return toast('Сначала поставьте на паузу', 1600, true);
    const z = stState(s);
    if (z.job) return;
    const net = S.stillNet, where = S.stillWhere, d = where === 2 ? S.stillBlur : 1, pct = where === 0 ? 100 : S.stillPct;
    const key = [net, where, d, pct].join(':'), have = z.variants.findIndex((x) => x.key === key);
    if (have >= 0) return stShow(have);
    const job = z.job = { cancel: false, done: 0, total: 0 };
    z.err = '';
    syncUi();
    const temp = [], { device } = gpu;
    let res = null, low = null, sru = null, twb = null, kept = false, scope = false;
    const t0 = performance.now();
    const alive = () => st === s && s.still === z && !job.cancel;
    try {
      const e = srGraph(net);
      if (!e) throw new Error('такой сети нет');
      const P = await stPipes(net, e), T = stTools();
      if (!alive()) return;
      const vw = s.vw, vh = s.vh, gw = Math.ceil(vw / d), gh = Math.ceil(vh / d);
      const cols = Math.ceil(gw / SR_TILE), rows = Math.ceil(gh / SR_TILE), N = cols * rows;
      const bytes = vw * vh * 8;
      // место под новый вариант: выбрасываем самые старые
      while (z.variants.length && (z.variants.length >= ST_KEEP || (z.variants.length + 1) * bytes > ST_MEM)) {
        stFreeVariant(z.variants.shift());
        z.show--;
      }
      const { plan } = e, G = plan.groups, halo = SR_HALO, patch = SR_PATCH, B = patch / 8, per = B * B, slots = ST_ROOM * ST_ROOM, blocks = slots * per;
      device.pushErrorScope('out-of-memory');
      scope = true;
      const tex = (size, format, usage) => { const t = device.createTexture({ size, format, usage }); temp.push(t); return t; };
      const STORE = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST, UNI = GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST;
      const buf = (size, usage = STORE) => { const b = device.createBuffer({ size: Math.ceil(size / 16) * 16, usage }); temp.push(b); return b; };
      const RT = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT;
      const input = tex([gw, gh], 'rgba8unorm', GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT);
      const maps = [];
      for (let i = 0; i < plan.slots; i++) maps.push(tex([ST_ROOM * patch, ST_ROOM * patch, G], 'rgba16float', GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING));
      const view = maps.map((t) => t.createView({ dimension: '2d-array' }));
      res = device.createTexture({ size: [vw, vh], format: 'rgba16float', usage: RT });
      low = srLowTex(gw, gh);
      const part = d > 1 ? tex([gw, gh], 'rgba16float', RT) : res;
      const org = buf(8 * (slots + 1)), list = buf(4 * blocks), args = buf(48), su = buf(48, UNI), wts = buf(4 * N), k = buf(16, UNI);
      scope = false;
      if (await device.popErrorScope()) throw new Error('не хватило видеопамяти');
      if (!alive()) return;
      device.queue.writeBuffer(k, 0, new Float32Array([vw, vh, d, 0]));
      {
        const enc = device.createCommandEncoder();
        const pass = enc.beginRenderPass({ colorAttachments: [{ view: input.createView(), loadOp: 'clear', storeOp: 'store' }] });
        pass.setPipeline(T.copy);
        pass.setBindGroup(0, srBind(T.copy, [[0, device.importExternalTexture({ source: v })], [1, gpu.sampler], [2, srB(k)]]));
        pass.draw(3);
        pass.end();
        for (const t of d > 1 ? [res, part] : [res]) enc.beginRenderPass({ colorAttachments: [{ view: t.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] }).end();
        device.queue.submit([enc.finish()]);
      }
      const weights = where === 0 ? new Float32Array(N).fill(1) : await stPick({ video: v, cols, rows, N, gw, gh, vw, vh, d, where, pct }, temp);
      if (!alive()) return;
      const todo = [];
      for (let t = 0; t < N; t++) if (weights[t] > 0.001) todo.push(t);
      if (!todo.length) throw new Error(where === 2 ? 'слегка размытых мест с контурами в этом кадре не нашлось' : 'считать нечего: подходящих мест нет');
      job.total = todo.length;
      device.queue.writeBuffer(wts, 0, weights);
      const sud = new Uint32Array([cols, rows, gw, gh, 0, 0, 0, 0, 0, 0, 0, 0]);
      device.queue.writeBuffer(su, 0, sud);
      const inView = input.createView();
      let n = 1;
      while (job.done < todo.length) {
        const part_ = todo.slice(job.done, job.done + n), m = part_.length;
        const o = new Int32Array(2 * (slots + 1)), l = new Uint32Array(m * per);
        o[0] = gw; o[1] = gh;
        part_.forEach((t, i) => {
          o[2 + 2 * i] = (t % cols) * SR_TILE - halo;
          o[3 + 2 * i] = Math.floor(t / cols) * SR_TILE - halo;
          for (let j = 0; j < per; j++) l[i * per + j] = ((i % ST_ROOM) * B + (j % B)) | (((Math.floor(i / ST_ROOM) * B + Math.floor(j / B)) << 16) >>> 0);
        });
        device.queue.writeBuffer(org, 0, o);
        device.queue.writeBuffer(list, 0, l);
        device.queue.writeBuffer(args, 0, new Uint32Array([m * per, 1, 1]));
        const enc = device.createCommandEncoder(), cp = enc.beginComputePass();
        const run = (pipe, entries, x, y) => { cp.setPipeline(pipe); cp.setBindGroup(0, srBind(pipe, entries)); cp.dispatchWorkgroups(x, y || 1); };
        const L = srB(list), all = m * per;
        P.steps.forEach((x) => {
          for (const c of x.chunks) run(c.pipe, [[0, srB(x.wts)], [1, L], [2, x.ext ? inView : view[x.in]], [3, view[x.out]], [4, srB(org)]], all);
        });
        const fin = [[0, srB(su)], [1, L], [2, srB(wts)], [3, view[plan.out]], [4, part.createView()], [5, low.createView()], [7, srB(org)]];
        run(P.finish, fin, all);
        cp.end();
        const tb = performance.now();
        device.queue.submit([enc.finish()]);
        await device.queue.onSubmittedWorkDone();
        const ms = performance.now() - tb;
        job.done += m;
        // порция растёт, пока отправка короткая, и сразу уменьшается, если стала долгой: интерфейс и видеокарта не виснут
        if (ms < 30) n = Math.min(slots, n * 2); else if (ms > 80) n = Math.max(1, n >> 1);
        syncUi();
        await new Promise((r) => setTimeout(r, 0));
        if (!alive()) return;
      }
      if (d > 1) {
        const enc = device.createCommandEncoder(), cp = enc.beginComputePass();
        device.queue.writeBuffer(k, 0, new Float32Array([d, 0, 0, 0]));
        cp.setPipeline(T.expand);
        cp.setBindGroup(0, srBind(T.expand, [[0, part.createView()], [1, res.createView()], [2, srB(k)]]));
        cp.dispatchWorkgroups(Math.ceil(vw / 8), Math.ceil(vh / 8));
        cp.end();
        device.queue.submit([enc.finish()]);
        await device.queue.onSubmittedWorkDone();
        if (!alive()) return;
      }
      sru = device.createBuffer({ size: 48, usage: UNI });
      twb = device.createBuffer({ size: Math.ceil(4 * N / 16) * 16, usage: STORE | GPUBufferUsage.COPY_SRC });
      device.queue.writeBuffer(twb, 0, weights);
      const label = `${SR_NETS[net].name}, ${ST_WHERE[where]}${where === 2 ? (d === 2 ? ' (слабо)' : ' (сильно)') : ''}${where ? ' ' + pct + '%' : ''}`;
      z.variants.push({ key, label, still: true, res, resV: res.createView(), low, lowV: low.createView(), sru, tw: twb, cols, rows, N, zw: [vw / d, vh / d], tiles: todo.length, sec: (performance.now() - t0) / 1000 });
      kept = true;
      z.show = z.variants.length - 1;
      s.srHide = false;
    } catch (err) {
      if (scope) await device.popErrorScope().catch(() => {});
      z.err = String((err && err.message) || err).slice(0, 200);
      console.warn('[vx] стоп-кадр', err);
      if (st === s) toast('Стоп-кадр: ' + z.err, 3500, true);
    } finally {
      for (const x of temp) x.destroy();
      if (!kept) { res?.destroy(); low?.destroy(); sru?.destroy(); twb?.destroy(); }
      if (z.job === job) z.job = null;
      if (st === s) { syncUi(); kick(); }
    }
  }

  // ---- в панели -----------------------------------------------------------------------------------------------------------------------------
  const stillHtml = () => `
    <div class="vx-note">Фильм на паузе: этот кадр считается любой сетью, даже если в движении она не успевает. Play или перемотка убирают результат.</div>
    ${seg('stillNet', 'Сеть', Object.entries(SR_NETS).map(([k, n]) => [+k, n.name]))}
    ${seg('stillWhere', 'Куда', [[0, 'Весь кадр'], [1, 'Фокус'], [2, 'Размытые места']])}
    <div class="vx-note" data-st-blur>Опыт: сеть берёт слегка размытые контуры, а не то, что в фокусе. Эффект слабый и виден не на всяком кадре.</div>
    <div data-st-blur>${seg('stillBlur', 'Насколько размыто', [[2, 'Слабо'], [4, 'Сильно']])}</div>
    <div data-st-part>${slider('stillPct', 'Сколько кадра', { min: 5, step: 5 })}</div>
    ${slider('stillMix', 'Сила', { step: 5 })}
    <div class="vx-seg"><button type="button" data-st-go>Обработать кадр</button><button type="button" data-st-stop>Стоп</button></div>
    <div class="vx-note" data-st-line></div>
    <div class="vx-seg" data-st-list style="flex-wrap:wrap"></div>`;

  function stillBind(pop) {
    pop.querySelector('[data-st-go]').addEventListener('click', () => srStillRun());
    pop.querySelector('[data-st-stop]').addEventListener('click', () => stStop());
    pop.querySelector('[data-st-list]').addEventListener('click', (e) => { const b = e.target.closest('button'); if (b) stShow(+b.dataset.i); });
  }

  function stillSync(pop) {
    const go = pop.querySelector('[data-st-go]');
    if (!go) return;
    const z = st && st.still, job = z && z.job;
    pop.querySelectorAll('[data-st-blur]').forEach((el) => { el.hidden = S.stillWhere !== 2; });
    pop.querySelector('[data-st-part]').hidden = S.stillWhere === 0;
    go.disabled = !!job || !st || !st.video.paused;
    pop.querySelector('[data-st-stop]').hidden = !job;
    const line = pop.querySelector('[data-st-line]');
    line.textContent = job ? (job.total ? `Считаю: ${job.done} из ${job.total}` : 'Готовлюсь…')
      : z && z.err ? 'Не получилось: ' + z.err : !st || !st.video.paused ? 'Поставьте на паузу.' : z && z.variants.length ? `Сравнить: ${MOD}Q. Рамки кусков: «Показать куски».` : '';
    const list = pop.querySelector('[data-st-list]'), items = z && z.variants.length ? [[-1, 'Без сети'], ...z.variants.map((x, i) => [i, `${x.label} · ${x.sec < 10 ? x.sec.toFixed(1).replace('.', ',') : Math.round(x.sec)} с`])] : [];
    const sig = items.map((x) => x[1]).join('|');
    if (list.dataset.sig !== sig) {
      list.dataset.sig = sig;
      list.textContent = '';
      for (const [i, text] of items) { const b = document.createElement('button'); b.type = 'button'; b.dataset.i = i; b.textContent = text; list.appendChild(b); }
    }
    list.querySelectorAll('button').forEach((b) => b.classList.toggle('on', +b.dataset.i === (st.srHide ? -1 : z.show)));
  }
