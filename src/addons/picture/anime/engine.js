//! режим «Аниме»: сети Anime4K v4.0.1 по всему кадру, цепочки A и B, размер «Авто»
  // ---- Аниме ------------------------------------------------------------------------------------------------------------------------------
  // Цепочка по md/GLSL_Instructions.md: Clamp_Highlights (замер) → Restore (A) или Restore_Soft (B) → Upscale x2 → Upscale x2 меньшего
  // размера → Clamp_Highlights (обрезка). Кадр → текстура in0; каждая сеть читает текстуру и пишет текстуру, главный проход берёт последнюю.
  // Не нужно (anMode() = 0): ни декодирования весов, ни одного конвейера, текстуры, буфера и прохода; st.an не создаётся.
  const AN_SIZES = ['S', 'M', 'L', 'VL', 'UL'];
  const AN_BUDGET = 0.5;                    // доля интервала кадра, в которую «Авто» укладывает сети
  const AN_UP = 1.2;                        // порог увеличения из шейдеров автора (WHEN OUTPUT / MAIN > 1,200)
  const AN_UP2 = 2;                         // второй Upscale: вывод больше чем вдвое крупнее видео
  const AN_WARM = 3, AN_SAMPLES = 8;        // замеры после смены размера: столько пропускаем и столько копим
  let anBroken = '';                        // сеть уронила видеокарту: до перезагрузки страницы не включаем

  const anMedia = () => { const u = HOST.up(); return (u && u.media) || {}; };
  const anKey = () => String(anMedia().film || anMedia().id || '');
  const anOthers = () => S.aPick.filter(([k]) => k !== anKey());
  // режим, который действует: 0 нет, 1 A, 2 B
  function anMode() {
    const own = S.aPick.length ? S.aPick.find(([k]) => k === anKey()) : null;
    return (own ? own[1] : S.aWhen === 2 || (S.aWhen === 1 && anMedia().anime)) ? S.amode : 0;
  }
  // «Само» включилось без спроса: говорим об этом на экране, каждое один раз, пока открыт фильм
  const AN_SAY = { start: ['Аниме: включаю нейросеть…', 15000], ready: ['Аниме: нейросеть работает, режим ', 3000],
    slow: ['Аниме: видеокарта не успевает, нейросеть выключена', 4000], fail: ['Аниме: нейросеть не запустилась', 4000] };
  const anSaid = new Set();
  function anSay(step) {
    if (S.aWhen !== 1 || !anMedia().anime || anSaid.has(step)) return;
    anSaid.add(step);
    toast(AN_SAY[step][0] + (step === 'ready' ? 'AB'[S.amode - 1] : ''), AN_SAY[step][1]);
  }

  const anWanted = (s) => !!(S.on && anMode() > 0 && s && !(s.an && s.an.quit) && !anBroken);
  const anName = (mode, z, up) => (up ? 'u' : mode === 1 ? 'r' : 's') + '_' + AN_SIZES[z].toLowerCase();
  // главный проход берёт кадр не из <video>, а из результата сетей
  function anPatchMain(src) {
    src = rep1(src, '@group(0) @binding(1) var src: texture_external;', '@group(0) @binding(1) var src: texture_2d<f32>;');
    return rep1(src, 'return textureSampleBaseClampToEdge(src, samp, uv).rgb;', 'return textureSampleLevel(src, samp, uv, 0.0).rgb;');
  }

  // сети цепочки: k = сколько раз увеличивать вдвое (0, 1, 2)
  function anChain(mode, z, k) {
    const out = [{ name: anName(mode, z, false), up: false, at: 1 }];
    if (k >= 1) out.push({ name: anName(mode, z, true), up: true, at: 1 });
    if (k >= 2) out.push({ name: anName(mode, Math.max(0, z - 2), true), up: true, at: 2 });    // автор: на две ступени меньше
    return out;
  }
  // умножений mat4·vec4 на пиксель входа: по этому «Авто» прикидывает цену следующего размера
  function anMats(d) {
    return d.co * 9 + (d.n - 1) * d.co * 9 * d.co * 2 + d.qf * d.kf * d.kf * (d.f1 - d.f0) * d.co * 2;
  }
  const anCost = (mode, z, k) => anChain(mode, z, k).reduce((sum, x) => sum + anMats(AN_W[x.name]) * x.at * x.at, 0);

  // во сколько раз увеличивать при таком размере кадра на экране
  function anSteps(s) {
    const v = s.video;
    const r = Math.min(Math.min(s.needW, MAX_OUT_W) / v.videoWidth, s.needH / v.videoHeight);
    return r > AN_UP2 ? 2 : r > AN_UP ? 1 : 0;
  }

  // ---- веса и шейдеры -----------------------------------------------------------------------------------------------------------------------
  function anHalfs(name) {
    const d = AN_W[name], bin = atob(d.nn ? NN_W[d.nn].b64 : d.b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    return new Uint16Array(u8.buffer);
  }

  // один выход (номер qo) одного слоя. src: 'img' (кадр, первый слой) или 'map' (co слоёв с CReLU); dst: 'map' или 'acc' (сумма выхода сети, f32).
  // По шейдеру на выход: со всеми выходами сразу у сетей L/VL/UL на Apple GPU он медленнее в разы, а у UL в десятки раз
  function anConvSrc(f16, o) {
    const T = f16 ? 'vec4<f16>' : 'vec4f', M = f16 ? 'mat4x4<f16>' : 'mat4x4f';
    const nIn = o.src === 'img' ? 1 : o.cin * 2, k = o.k, R = k >> 1, qs = o.stride * 4, ts = o.tapIn * 4;
    let body = '  var sum = vec4f(0.0);\n';
    for (let ky = 0; ky < k; ky++) for (let kx = 0; kx < k; kx++) {
      const tap = ky * k + kx;
      body += `  {\n    let at = clamp(p + vec2i(${kx - R}, ${ky - R}), vec2i(0), hi);\n`;
      if (o.src === 'img') body += `    let a0 = ${T}(textureLoad(src, at, 0));\n`;
      else for (let c = 0; c < o.cin; c++) body += `    let x${c} = ${T}(textureLoad(src, at, ${c}, 0));\n    let a${2 * c} = max(x${c}, ${T}(0.0));\n    let a${2 * c + 1} = max(-x${c}, ${T}(0.0));\n`;
      const terms = [];
      for (let i = 0; i < nIn; i++) {
        const a = o.base + o.qo * qs + tap * ts + (o.from + i) * 4;
        terms.push(`vec4f(a${i} * ${M}(w[${a}], w[${a + 1}], w[${a + 2}], w[${a + 3}]))`);
      }
      body += `    sum += ${terms.join('\n      + ')};\n`;
      body += '  }\n';
    }
    const bias = o.bias === null ? '' : ` + vec4f(w[${o.bias + o.qo}])`;
    if (o.dst === 'map') body += `  textureStore(dst, p, ${o.qo}, sum${bias});\n`;
    else body += `  acc[${o.qo}u * u32(dim.x * dim.y) + u32(p.y * dim.x + p.x)] ${o.add ? '+=' : '='} sum${bias};\n`;
    return `${f16 ? 'enable f16;\n' : ''}@group(0) @binding(0) var<storage, read> w: array<${T}>;
@group(0) @binding(1) var src: ${o.src === 'img' ? 'texture_2d<f32>' : 'texture_2d_array<f32>'};
${o.dst === 'map' ? '@group(0) @binding(2) var dst: texture_storage_2d_array<rgba16float, write>;' : '@group(0) @binding(2) var<storage, read_write> acc: array<vec4f>;'}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let dim = vec2i(textureDimensions(src));
  let p = vec2i(g.xy);
  let hi = dim - vec2i(1);
  if (p.x >= dim.x || p.y >= dim.y) { return; }
${body}}`;
  }

  // проходы одной сети из описания: слои 3×3, затем выход (3×3 по последнему слою или 1×1 по слоям f0..f1-1, по слою за проход)
  function anPasses(d) {
    const out = [];
    let off = 0;
    for (let l = 0; l < d.n; l++) {
      const cin = l ? d.co : 1, nIn = l ? cin * 2 : 1, wn = d.co * 9 * nIn * 4;
      for (let qo = 0; qo < d.co; qo++) out.push({ src: l ? 'map' : 'img', dst: 'map', k: 3, qo, cin, base: off, stride: 9 * nIn, tapIn: nIn, from: 0, bias: off + wn, layer: l });
      off += wn + d.co;
    }
    const layers = d.f1 - d.f0, cinF = layers * d.co * 2, taps = d.kf * d.kf, bias = off + d.qf * taps * cinF * 4;
    for (let i = 0; i < layers; i++) {
      for (let qo = 0; qo < d.qf; qo++) out.push({ src: 'map', dst: 'acc', k: d.kf, qo, cin: d.co, base: off, stride: taps * cinF, tapIn: cinF, from: i * d.co * 2,
        bias: i ? null : bias, add: i > 0, layer: d.f0 + i });
    }
    return out;
  }

  // выход сети: остаток прибавляется к входу (для ×2 — к билинейно увеличенному входу, depth-to-space)
  const anOutSrc = (up, rgb, last) => `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var<storage, read> acc: array<vec4f>;
@group(0) @binding(3) var dst: texture_storage_2d<rgba16float, write>;
@group(0) @binding(4) var<uniform> u: vec4f;          // x = 1: шторка «до / после», слева вход без правки
${last ? '@group(0) @binding(5) var stats: texture_2d<f32>;' : ''}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let p = vec2i(g.xy);
  let dim = vec2i(textureDimensions(dst));
  if (p.x >= dim.x || p.y >= dim.y) { return; }
  let uv = (vec2f(p) + vec2f(0.5)) / vec2f(dim);
  var c = textureSampleLevel(src, samp, uv, 0.0).rgb;
  if (u.x < 0.5 || uv.x >= 0.5) {
${!up ? '    c += acc[p.y * dim.x + p.x].rgb;' : `    let w = dim.x / 2;
    let n = u32(w * (dim.y / 2));
    let i = u32((p.y / 2) * w + p.x / 2);
    let j = u32((p.y & 1) * 2 + (p.x & 1));
    ${rgb ? 'c += vec3f(acc[i][j], acc[n + i][j], acc[2u * n + i][j]);' : 'c += vec3f(acc[i][j]);'}`}
  }
${last ? `  // Clamp_Highlights: яркость не выше наибольшей в окрестности 5×5 исходного кадра
  let y = dot(c, vec3f(0.299, 0.587, 0.114));
  c -= vec3f(y - min(y, textureSampleLevel(stats, samp, uv, 0.0).r));` : ''}
  textureStore(dst, p, vec4f(c, 1.0));
}`;

  const anCopySrc = () => `
@group(0) @binding(0) var src: texture_external;
@group(0) @binding(1) var dst: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  if (any(g.xy >= textureDimensions(dst))) { return; }
  textureStore(dst, g.xy, textureLoad(src, g.xy));
}`;

  // наибольшая яркость по 5 точкам вдоль оси; dy = 0: по кадру, dy = 1: по результату первого прохода
  const anStatSrc = (dy) => `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let p = vec2i(g.xy);
  let dim = vec2i(textureDimensions(src));
  if (p.x >= dim.x || p.y >= dim.y) { return; }
  var m = 0.0;
  for (var i = -2; i <= 2; i++) {
    let c = textureLoad(src, clamp(p + vec2i(${dy ? '0, i' : 'i, 0'}), vec2i(0), dim - vec2i(1)), 0);
    m = max(m, ${dy ? 'c.r' : 'dot(c.rgb, vec3f(0.299, 0.587, 0.114))'});
  }
  textureStore(dst, p, vec4f(m, 0.0, 0.0, 0.0));
}`;

  // ---- конвейеры на устройство (сборка асинхронная: картинка в это время идёт с прежним набором) ------------------------------------------------
  function anCs(code) {
    const { device } = gpu;
    return device.createComputePipelineAsync({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint: 'main' } });
  }
  function anShared(key, code) {
    const c = (gpu.an ||= new Map());
    let p = c.get(key);
    if (!p) { p = anCs(code()); c.set(key, p); p.catch(() => c.delete(key)); }
    return p;
  }
  function anPipes(name) {
    const c = (gpu.an ||= new Map());
    let p = c.get('net ' + name);
    if (p) return p;
    const g = gpu, { device } = g;
    p = (async () => {
      const d = AN_W[name], half = anHalfs(name), data = g.f16 ? half : Float32Array.from(half, h2f);
      const wts = device.createBuffer({ size: Math.ceil(data.byteLength / 16) * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(wts, 0, data);
      const passes = anPasses(d);
      await Promise.all(passes.map(async (x) => { x.pipe = await anCs(anConvSrc(g.f16, x)); }));
      return { d, wts, passes };
    })();
    c.set('net ' + name, p);
    p.catch(() => c.delete('net ' + name));
    return p;
  }

  // ---- набор на одно сочетание (режим, размер, увеличение, видео) --------------------------------------------------------------------------
  function anDestroy(set) {
    if (!set) return;
    for (const x of set.res) x.destroy();
    set.res.length = 0;
  }
  function anFree(s) {
    const a = s && s.an;
    if (!a) return;
    a.token++;
    anDestroy(a.set);
    a.set = null;
    a.want = '';
    if (!a.quit) s.an = null;                 // «не тянет» помним до смены ролика или настроек
  }
  // сменили режим или размер: прежние выводы «Авто» и ошибки не в счёт, набор на экране остаётся до готовности нового
  function anChanged() {
    if (!st || !st.an) return;
    const a = st.an;
    a.quit = false; a.err = ''; a.want = ''; a.token++;
    a.ceil = AN_SIZES.length - 1;                        // подобранный «Авто» размер остаётся: A и B стоят одинаково
    if (a.set) a.set.have = false;
  }
  function anState(s) {
    return (s.an ||= { set: null, want: '', token: 0, quit: false, err: '', idx: 0, ceil: AN_SIZES.length - 1, vkey: '', wkey: '' });
  }

  async function anBuild(s, a, spec) {
    const token = ++a.token, { device } = gpu;
    const alive = () => st === s && !s.dead && s.an === a && a.token === token;
    const { mode, z, k, w, h } = spec;
    const chain = anChain(mode, z, k);
    const set = { ...spec, res: [], run: [], have: false, sig: '', n: 0, ms: 0, log: [], proven: false };
    let scoped = false;
    try {
      const nets = await Promise.all(chain.map((x) => anPipes(x.name)));
      const [copy, statH, statV] = await Promise.all([anShared('copy', anCopySrc), anShared('statH', () => anStatSrc(0)), anShared('statV', () => anStatSrc(1))]);
      const outs = await Promise.all(chain.map((x, i) => {
        const up = x.up, rgb = AN_W[x.name].qf === 3, last = i === chain.length - 1;
        return anShared(`out ${+up} ${+rgb} ${+last}`, () => anOutSrc(up, rgb, last));
      }));
      if (!alive()) return;
      device.pushErrorScope('out-of-memory');
      device.pushErrorScope('validation');
      scoped = true;
      const keep = (x) => { set.res.push(x); return x; };
      const tex = (tw, th, layers = 1) => keep(device.createTexture({ size: [tw, th, layers], format: 'rgba16float', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }));
      const bind = (pipe, list) => device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: list.map(([binding, resource]) => ({ binding, resource })) });
      const u = keep(device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }));
      const step = (pipe, entries, dw, dh) => set.run.push([pipe, bind(pipe, entries), Math.ceil(dw / 8), Math.ceil(dh / 8)]);
      const in0 = tex(w, h).createView(), s1 = tex(w, h).createView(), stats = tex(w, h).createView();
      set.u = u;
      set.in0 = in0;
      set.copy = copy;
      step(statH, [[0, in0], [1, s1]], w, h);
      step(statV, [[0, s1], [1, stats]], w, h);
      const pairs = new Map();                  // промежуточные слои: две стопки на размер входа, общие для сетей этого размера
      let src = in0, cw = w, ch = h;
      chain.forEach((x, i) => {
        const net = nets[i], d = net.d, last = i === chain.length - 1;
        const pk = cw + ':' + d.co;
        if (!pairs.has(pk)) pairs.set(pk, [0, 1].map(() => tex(cw, ch, d.co).createView({ dimension: '2d-array' })));
        const maps = pairs.get(pk);
        const acc = keep(device.createBuffer({ size: d.qf * cw * ch * 16, usage: GPUBufferUsage.STORAGE }));
        // слой выхода читает слой l сразу после него: дальше его место занимает слой l + 2
        for (let l = 0; l < d.n; l++) {
          for (const p of net.passes) if (p.dst === 'map' && p.layer === l) step(p.pipe, [[0, { buffer: net.wts }], [1, p.src === 'img' ? src : maps[(l + 1) % 2]], [2, maps[l % 2]]], cw, ch);
          for (const p of net.passes) if (p.dst === 'acc' && p.layer === l) step(p.pipe, [[0, { buffer: net.wts }], [1, maps[l % 2]], [2, { buffer: acc }]], cw, ch);
        }
        const ow = x.up ? cw * 2 : cw, oh = x.up ? ch * 2 : ch;
        const out = tex(ow, oh).createView();
        const entries = [[1, src], [2, { buffer: acc }], [3, out], [4, { buffer: u }]];
        entries.push([0, gpu.sampler]);
        if (last) entries.push([5, stats]);
        step(outs[i], entries, ow, oh);
        src = out; cw = ow; ch = oh;
      });
      set.outView = src;
      set.aw = cw; set.ah = ch;
      const bad = [await device.popErrorScope(), await device.popErrorScope()];
      scoped = false;
      const err = bad[0] || bad[1];
      if (err) throw err;
      if (!alive()) return anDestroy(set);
      anDestroy(a.set);
      a.set = set;
      a.err = '';
      resetEase(s);                             // цена кадра изменилась: прежние потери не в счёт
      syncUi();
      kick();
    } catch (e) {
      if (scoped) { device.popErrorScope(); device.popErrorScope(); }
      anDestroy(set);
      if (!alive()) return;
      const oom = typeof GPUOutOfMemoryError === 'function' && e instanceof GPUOutOfMemoryError;
      console.warn('[vx] аниме', e);
      if (oom && !S.asize && z > 0) { a.ceil = z - 1; a.idx = z - 1; a.want = ''; }
      else { a.err = oom ? 'не хватило памяти видеокарты' : String((e && e.message) || e).slice(0, 160); anDestroy(a.set); a.set = null; anSay('fail'); }
      syncUi();
      kick();
    }
  }

  // что должно считаться сейчас; готовит новый набор заранее, старый остаётся на экране. Возвращает набор для этого кадра
  function anFrame(s) {
    const v = s.video, w = v.videoWidth, h = v.videoHeight, a = anState(s);
    if (a.set && (a.set.w !== w || a.set.h !== h)) { anDestroy(a.set); a.set = null; }
    if (!s.needW) return a.set;
    const mode = anMode(), k = anSteps(s);
    const vkey = [w, h, k].join(), wkey = Math.round(s.needW / 64) + 'x' + Math.round(s.needH / 64);
    if (vkey !== a.vkey) { a.vkey = vkey; a.wkey = wkey; a.idx = 0; a.ceil = AN_SIZES.length - 1; a.want = ''; a.err = ''; }
    else if (wkey !== a.wkey) { a.wkey = wkey; a.ceil = AN_SIZES.length - 1; if (a.set) a.set.log.length = 0; }     // окно другое: оцениваем заново
    const z = S.asize ? S.asize - 1 : a.idx;
    const key = [vkey, mode, z].join();
    if (a.want !== key) {
      a.want = key;
      if (!a.set || a.set.key !== key) { anSay('start'); anBuild(s, a, { key, mode, z, k, w, h }); }
    }
    return a.set;
  }

  // ---- проходы и замер ----------------------------------------------------------------------------------------------------------------------
  function anTimer(s) {
    if (s.anT) return s.anT;
    const { device } = gpu;
    return (s.anT = {
      qs: device.createQuerySet({ type: 'timestamp', count: 2 }),
      buf: device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }),
      rb: [0, 1].map(() => ({ busy: false, buf: device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }) })),
    });
  }

  function anEncode(enc, s, set, ext, newFrame) {
    const sig = S.split ? '1' : '0';
    if (!newFrame && set.have && set.sig === sig) return;
    const { device } = gpu;
    set.sig = sig;
    set.have = true;
    anSay('ready');
    device.queue.writeBuffer(set.u, 0, new Float32Array([S.split ? 1 : 0, 0, 0, 0]));
    const measure = newFrame && (set.n < AN_WARM + AN_SAMPLES || s.frame % 6 === 0);
    const t = measure && gpu.ts ? anTimer(s) : null;
    const slot = t && t.rb.find((r) => !r.busy);
    const own = !gpu.ts && measure;                     // без timestamp-query: своя отправка и время до готовности
    const e = own ? device.createCommandEncoder() : enc;
    const cp = e.beginComputePass(slot ? { timestampWrites: { querySet: t.qs, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 } } : {});
    cp.setPipeline(set.copy);
    cp.setBindGroup(0, device.createBindGroup({ layout: set.copy.getBindGroupLayout(0), entries: [{ binding: 0, resource: ext }, { binding: 1, resource: set.in0 }] }));
    cp.dispatchWorkgroups(Math.ceil(set.w / 8), Math.ceil(set.h / 8));
    for (const [pipe, bg, x, y] of set.run) { cp.setPipeline(pipe); cp.setBindGroup(0, bg); cp.dispatchWorkgroups(x, y); }
    cp.end();
    if (slot) {
      e.resolveQuerySet(t.qs, 0, 2, t.buf, 0);
      e.copyBufferToBuffer(t.buf, 0, slot.buf, 0, 16);
      slot.busy = true;
      // читать можно только после отправки этого кадра
      queueMicrotask(() => slot.buf.mapAsync(GPUMapMode.READ).then(() => {
        const x = new BigUint64Array(slot.buf.getMappedRange());
        const ms = Number(x[1] - x[0]) / 1e6;
        slot.buf.unmap(); slot.busy = false;
        if (ms > 0 && ms < 2000) anTime(s, set, ms);
      }).catch(() => { slot.busy = false; }));
    }
    if (own) {
      const t0 = performance.now();
      device.queue.submit([e.finish()]);
      device.queue.onSubmittedWorkDone().then(() => anTime(s, set, performance.now() - t0)).catch(() => {});
    }
  }

  // ---- «Авто» -------------------------------------------------------------------------------------------------------------------------------
  function anTime(s, set, ms) {
    const a = s.an;
    if (s !== st || !a || a.set !== set) return;
    if (++set.n <= AN_WARM) { set.ms = ms; return; }
    set.log.push(ms);
    if (set.log.length > AN_SAMPLES) set.log.shift();
    const l = set.log.slice().sort((x, y) => x - y);
    // без timestamp-query в замер попадает очередь: берём нижний край
    set.ms = l[gpu.ts ? l.length >> 1 : l.length >> 3];
    if (S.asize || s.video.paused || set.log.length < AN_SAMPLES || a.want !== set.key) return;
    const budget = AN_BUDGET * s.fi, z = set.z;
    if (set.ms > budget * (set.proven ? 1.2 : 1)) anLower(s, set);
    else {
      set.proven = true;
      if (z < a.ceil && set.ms * anCost(set.mode, z + 1, set.k) / anCost(set.mode, z, set.k) < budget * 0.9) a.idx = z + 1;
      if (a.idx !== z) kick();
    }
  }
  // ступенью ниже и больше сюда не поднимаемся; ниже S некуда: на этом ролике выключаем
  function anLower(s, set) {
    const a = s.an;
    set.log.length = 0;
    if (set.z > 0) { a.ceil = a.idx = set.z - 1; }
    else { a.quit = true; anDestroy(a.set); a.set = null; a.want = ''; a.token++; anSay('slow'); }
    s.dropLog.length = 0;
    syncUi();
    kick();
  }
  // потерянные кадры при «Авто»: сначала меньше сеть, и только потом общее облегчение. true = своё сделали
  function anDrop(s) {
    const a = s.an;
    if (!a || !a.set || S.asize || !anWanted(s) || droppedRecent(s) < DROP_LIMIT) return false;
    if (a.want !== a.set.key || a.set.n <= AN_WARM) return true;        // новый размер ещё не показал себя
    anLower(s, a.set);
    return true;
  }

  // ---- что сказать пользователю ---------------------------------------------------------------------------------------------------------------
  const anMsText = (ms) => (ms >= 10 ? String(Math.round(ms)) : ms.toFixed(1).replace('.', ',')) + ' мс';
  // строка панели «Аниме» и информационной панели плеера: «Аниме A · VL (авто) · 9 мс · 1080p → 1440p»
  function anLine(set, per = '') {
    return ['Аниме ' + (set.mode === 1 ? 'A' : 'B'), AN_SIZES[set.z] + (S.asize ? '' : ' (авто)'), set.n ? anMsText(set.ms) + per : '', set.ah !== set.h ? `${set.h}p → ${set.ah}p` : `${set.h}p`].filter(Boolean).join(' · ');
  }
  function anStatus() {
    if (!anMode()) return [S.aWhen === 1 && !anMedia().anime ? 'Это не аниме: видеокарта не занята' : 'Выключено' + (S.aWhen ? ' для этого фильма' : '') + ': видеокарта не занята'];
    if (anBroken) return ['Не работает: видеокарта не справилась, перезагрузите страницу'];
    if (!st || !S.on) return [S.on ? 'Ждём видео…' : 'Выключена вся «Картинка»'];
    const a = st.an;
    if (a && a.quit) return ['Не тянет: на этом ролике выключено. Видеокарта не успевает даже с размером S'];
    if (st.eased.includes('canvas')) return ['Компьютер не успевает: показано обычное видео'];
    if (stillShown(st)) return ['Показан стоп-кадр из «Нейросетей»: «Аниме» на нём не действует'];
    if (a && a.err) return ['Не работает: ' + a.err];
    if (!a || !a.set) return ['Готовится…'];
    const out = ['Сейчас: ' + anLine(a.set, ' на кадр').replace(/^Аниме . · /, '')];
    if (a.want !== a.set.key) out.push('меняем размер…');
    return out;
  }
  // нейросеть, которая прямо сейчас работает на экране: для строки «нейро» в панели плеера; '' = никакая
  function neuroLine(s) {
    if (!s || s.dead || !S.on) return '';
    if (anMode() && s.an && s.an.quit) return 'Аниме: не тянет';
    if (!s.vis) return '';
    const still = stillShown(s);
    if (still) return s.srHide ? '' : still.label + ' · ' + (still.sec >= 1 ? still.sec.toFixed(1).replace('.', ',') + ' с' : anMsText(still.sec * 1000));
    if (anWanted(s)) return s.an && s.an.set && s.an.set.have && !s.eased.includes('canvas') ? anLine(s.an.set) : '';
    if (!s.srOn || !s.sr || s.srHide || !SR_NETS[S.sr]) return '';
    return [SR_NETS[S.sr].name, Math.round(srPctNow(s)) + ' % кадра', s.sr.msN ? anMsText(s.sr.ms) : ''].filter(Boolean).join(' · ');
  }
