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
  const AN_EVERY = 5;
  const AN_SHARE = 24;                      // кадров на оценку доли посчитанных
  // повтор кадра (рисунок держится 2–3 кадра): ни один кусок 4×4 кадра 1/4 не отличается в среднем от последнего ПОСЧИТАННОГО больше чем
  // на AN_SAME уровней из 255; сети тогда не идут. Куски 8×8 пропускали слабое движение губ. Дольше AN_HOLD кадров подряд не держим
  // Затемнение меняет весь кадр понемногу и под порог куска не попадает: ещё средняя по кадру разность со знаком не больше AN_DRIFT уровней
  // (шум сжатия у повтора в среднем гасится: до 0,1; самое медленное затемнение на тёмном кадре от 0,13 за кадр)
  const AN_SAME = 2.25, AN_DRIFT = 0.12, AN_HOLD = 3;
  let anBroken = '';                        // сеть уронила видеокарту: до перезагрузки страницы не включаем

  const anMedia = () => { const u = HOST.up(); return (u && u.media) || {}; };
  const anKey = () => String(anMedia().filmKey || anMedia().id || '');
  // Память по фильму (у сериала один ответ на все серии), в каждом списке новые в конце: aPick = решение зрителя, всегда главнее;
  // aSeen = что узнано по кадрам, «да» и «нет»
  const anFound = (list) => { const k = list.length && anKey(); return k ? list.find(([x]) => x === k) : undefined; };
  const anOthers = (list) => list.filter(([k]) => k !== anKey());
  const anKeep = (name, yes) => set(name, anOthers(RAW[name]).concat([[anKey(), +yes]]).slice(-200));
  // режим, который действует: 0 нет, 1 A, 2 B
  function anMode() {
    const own = anFound(S.aPick);
    return (own ? own[1] : S.aWhen === 2 || (S.aWhen === 1 && anFound(S.aSeen)?.[1])) ? S.amode : 0;
  }
  // «Само»: пока о фильме ничего не решено, смотрим на кадры; узнали рисованное — говорим об этом пилюлей Плеера с «Не аниме»
  let anPill = null;                        // { key, remove }
  const anPillOff = () => { anPill?.remove(); anPill = null; };
  const anLooking = () => !!(S.on && S.aWhen === 1 && anKey() && !anFound(S.aPick) && !anFound(S.aSeen));
  function anWatch(s, newFrame) {
    if (anPill && (anPill.key !== anKey() || !anMode())) anPillOff();
    if (!anLooking()) { anEyeFree(s); return; }
    if (!newFrame || s.video.paused) return;
    const { value, final } = anLook(s);
    if (!value && !(final && value === false)) return;  // «нет» запоминаем, только когда больше не передумаем
    anKeep('aSeen', value);
    if (value) anTell();
  }
  function anTell() {
    const label = 'Похоже, это аниме, включаю нейросеть';
    const remove = HOST.up()?.addPrompt?.({ label, button: 'Не аниме', ms: 8000, run: () => { anPill = null; anKeep('aPick', false); } });
    if (remove) anPill = { key: anKey(), remove };
    else toast(label, 4000);                // Плеер старше пилюль для допов
  }
  // «Само» включилось без спроса: о неудаче говорим на экране, каждое один раз
  const AN_SAY = { slow: 'Аниме: видеокарта не успевает, нейросеть выключена', fail: 'Аниме: нейросеть не запустилась' };
  const anSaid = new Set();
  function anSay(step) {
    if (S.aWhen !== 1 || !anFound(S.aSeen)?.[1] || anSaid.has(step)) return;
    anSaid.add(step);
    toast(AN_SAY[step], 4000);
  }

  const anWanted = (s) => !!(S.on && anMode() > 0 && s && !(s.an && s.an.quit) && !anBroken);
  const anName = (mode, z, up) => (up ? 'u' : mode === 1 ? 'r' : 's') + '_' + AN_SIZES[z].toLowerCase();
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
    const d = AN_W[name], bin = atob(d.b64);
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

  // ---- повтор кадра: сравнение, косвенный запуск сетей, запоминание посчитанного кадра --------------------------------------------------
  const AN_ST = 'struct St { moved: atomic<u32>, held: u32, drift: atomic<i32>, ran: u32 }';
  // сумма разностей со знаком копится целыми в четвертях уровня
  const anCmpSrc = () => `${AN_ST}
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var<storage, read> seen: array<f32>;
@group(0) @binding(2) var<storage, read_write> s: St;
var<workgroup> d: array<f32, 16>;
@compute @workgroup_size(4, 4) fn main(@builtin(global_invocation_id) g: vec3u, @builtin(local_invocation_index) li: u32) {
  let dim = textureDimensions(src);
  let p = min(g.xy, dim - vec2u(1u));
  d[li] = textureLoad(src, p, 0).r - seen[p.y * dim.x + p.x];
  workgroupBarrier();
  if (li > 0u) { return; }
  var sum = 0.0;
  var drift = 0.0;
  for (var i = 0u; i < 16u; i++) { sum += abs(d[i]); drift += d[i]; }
  if (sum > ${(AN_SAME * 16 / 255).toFixed(5)}) { atomicStore(&s.moved, 1u); }
  atomicAdd(&s.drift, i32(round(drift * 1020.0)));
}`;

  // args[i] = группы i-го размера или нули (повтор). u.y = 1: считать в любом случае; u.z = предел суммы разностей со знаком
  const anGoSrc = () => `${AN_ST}
@group(0) @binding(0) var<storage, read_write> s: St;
@group(0) @binding(1) var<storage, read> sizes: array<vec4u>;
@group(0) @binding(2) var<storage, read_write> args: array<vec4u>;
@group(0) @binding(3) var<uniform> u: vec4f;
@compute @workgroup_size(1) fn main() {
  let moved = atomicExchange(&s.moved, 0u) > 0u;
  let drift = f32(abs(atomicExchange(&s.drift, 0))) > u.z;
  let run = moved || drift || u.y > 0.5 || s.held >= ${AN_HOLD}u;
  s.held = select(s.held + 1u, 0u, run);
  for (var i = 0u; i < arrayLength(&sizes); i++) { args[i] = select(vec4u(0u), sizes[i], run); }
  s.ran += u32(run);
  args[0].w = s.ran;                            // четвёртое слово запуску не нужно: по нему считается доля посчитанных
}`;

  const anKeepSrc = () => `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> seen: array<f32>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let dim = textureDimensions(src);
  if (any(g.xy >= dim)) { return; }
  seen[g.y * dim.x + g.x] = textureLoad(src, g.xy, 0).r;
}`;

  // ---- конвейеры на устройство (сборка асинхронная: картинка в это время идёт с прежним набором) ------------------------------------------------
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
      await Promise.all(passes.map(async (x) => { x.pipe = await csAsync(anConvSrc(g.f16, x)); }));
      return { d, wts, passes };
    })();
    c.set('net ' + name, p);
    p.catch(() => c.delete('net ' + name));
    return p;
  }

  // ---- набор на одно сочетание (режим, размер, увеличение, видео) --------------------------------------------------------------------------
  function anFree(s) {
    const a = s && s.an;
    if (!a) return;
    a.token++;
    freeSet(a.set);
    a.set = null;
    a.want = '';
    if (!a.quit) s.an = null;                 // «не тянет» помним до повторной попытки, смены ролика или настроек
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
    return (s.an ||= { set: null, want: '', token: 0, quit: false, err: '', idx: 0, ceil: AN_SIZES.length - 1, wait: AN_RETRY, calm: 0, tried: false, vkey: '', wkey: '' });
  }

  async function anBuild(s, a, spec) {
    const token = ++a.token, { device } = gpu;
    const alive = () => st === s && !s.dead && s.an === a && a.token === token;
    const { mode, z, k, w, h, qw, qh } = spec;
    const chain = anChain(mode, z, k);
    const set = { ...spec, res: [], run: [], have: false, sig: '', n: 0, at: 0, ms: 0, seen: 0, share: 1, mark: [0, 0], log: [], proven: false };
    let scoped = false;
    try {
      const nets = await Promise.all(chain.map((x) => anPipes(x.name)));
      const [copyVideo, copyClean, statH, statV] = await Promise.all([csCopy('texture_external'), csCopy('texture_2d<f32>'), csShared('statH', () => anStatSrc(0)), csShared('statV', () => anStatSrc(1))]);
      const [cmp, go, keepSeen] = await Promise.all([csShared('an cmp', anCmpSrc), csShared('an go', anGoSrc), csShared('an keep', anKeepSrc)]);
      const outs = await Promise.all(chain.map((x, i) => {
        const up = x.up, rgb = AN_W[x.name].qf === 3, last = i === chain.length - 1;
        return csShared(`out ${+up} ${+rgb} ${+last}`, () => anOutSrc(up, rgb, last));
      }));
      if (!alive()) return;
      device.pushErrorScope('out-of-memory');
      device.pushErrorScope('validation');
      scoped = true;
      const keep = (x) => { set.res.push(x); return x; };
      const tex = (tw, th, layers = 1) => keep(device.createTexture({ size: [tw, th, layers], format: 'rgba16float', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }));
      const bind = (pipe, list) => device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: list.map(([binding, resource]) => ({ binding, resource })) });
      const u = keep(device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }));
      // все проходы сетей косвенные: группы каждого размера видеокарта берёт из args, а там на повторе нули
      const sizes = [];
      const at = (dw, dh) => {
        const x = Math.ceil(dw / 8), y = Math.ceil(dh / 8), i = sizes.findIndex((s) => s[0] === x && s[1] === y);
        return 16 * (i < 0 ? sizes.push([x, y, 1, 0]) - 1 : i);
      };
      const step = (pipe, entries, dw, dh) => set.run.push([pipe, bind(pipe, entries), at(dw, dh)]);
      const in0 = tex(w, h).createView(), s1 = tex(w, h).createView(), stats = tex(w, h).createView();
      set.u = u;
      set.in0 = in0;
      set.copyVideo = copyVideo;
      set.copyClean = copyClean;
      set.copyAt = at(w, h);
      const keepAt = at(qw, qh);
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
      const buf = (size, usage = 0) => keep(device.createBuffer({ size, usage: GPUBufferUsage.STORAGE | usage }));
      const seen = buf(qw * qh * 4), state = buf(16), list = buf(sizes.length * 16, GPUBufferUsage.COPY_DST);
      set.args = buf(sizes.length * 16, GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_SRC);
      device.queue.writeBuffer(list, 0, new Uint32Array(sizes.flat()));
      set.same = { cmp, seen, state, keepSeen, keepAt, cw: Math.ceil(qw / 4), ch: Math.ceil(qh / 4),
        go, goBg: bind(go, [[0, { buffer: state }], [1, { buffer: list }], [2, { buffer: set.args }], [3, { buffer: u }]]) };
      set.aw = cw; set.ah = ch;
      const bad = [await device.popErrorScope(), await device.popErrorScope()];
      scoped = false;
      const err = bad[0] || bad[1];
      if (err) throw err;
      if (!alive()) return freeSet(set);
      freeSet(a.set);
      a.set = set;
      a.err = '';
      easeRemeasure(s);                         // цена кадра изменилась: прежние потери не в счёт, снятое остаётся снятым
      syncUi();
      kick();
    } catch (e) {
      if (scoped) { device.popErrorScope(); device.popErrorScope(); }
      freeSet(set);
      if (!alive()) return;
      const oom = typeof GPUOutOfMemoryError === 'function' && e instanceof GPUOutOfMemoryError;
      console.warn('[vx] аниме', e);
      if (oom && !S.asize && z > 0) { anBack(a); a.ceil = z - 1; a.idx = z - 1; a.want = ''; }
      else { a.err = oom ? 'не хватило памяти видеокарты' : String((e && e.message) || e).slice(0, 160); freeSet(a.set); a.set = null; anSay('fail'); }
      syncUi();
      kick();
    }
  }

  // что должно считаться сейчас; готовит новый набор заранее, старый остаётся на экране. Возвращает набор для этого кадра
  function anFrame(s) {
    const v = s.video, w = v.videoWidth, h = v.videoHeight, a = anState(s);
    if (a.set && (a.set.w !== w || a.set.h !== h)) { freeSet(a.set); a.set = null; }
    if (!s.needW) return a.set;
    const mode = anMode(), k = anSteps(s);
    const vkey = [w, h, k].join(), wkey = Math.round(s.needW / 64) + 'x' + Math.round(s.needH / 64);
    if (vkey !== a.vkey) { a.vkey = vkey; a.wkey = wkey; a.idx = 0; a.ceil = AN_SIZES.length - 1; a.want = ''; a.err = ''; }
    else if (wkey !== a.wkey) { a.wkey = wkey; a.ceil = AN_SIZES.length - 1; if (a.set) a.set.log.length = 0; }     // окно другое: оцениваем заново
    const z = S.asize ? Math.min(S.asize - 1, a.ceil) : a.idx;      // и выбранный размер уступает нехватке
    const key = [vkey, mode, z].join();
    if (a.want !== key) {
      a.want = key;
      if (!a.set || a.set.key !== key) { anBuild(s, a, { key, mode, z, k, w, h, qw: s.qw, qh: s.qh }); }
    }
    return a.set;
  }

  // ---- проходы и замер ----------------------------------------------------------------------------------------------------------------------
  // clean = набор чистки зерна, если сети идут по чистому кадру (сменили её силу: на паузе считаем заново).
  // quarter(e) кладёт кадр 1/4 этого кадра в st.qY: по нему видеокарта сама решает, повтор ли это, и на повторе оставляет прошлый результат
  function anEncode(enc, s, set, ext, clean, newFrame, quarter) {
    const sig = (S.split ? '1' : '0') + (clean ? clean.sig : '');
    if (!newFrame && set.have && set.sig === sig) return quarter(enc);
    const { device } = gpu, { same } = set;
    // после разогрева раз в AN_EVERY кадров: считаем от удачного замера, а не от номера кадра, чтобы не попадать всё время на повтор
    const measure = newFrame && (set.n < AN_WARM + AN_SAMPLES || s.frame - set.at >= AN_EVERY);
    const own = !gpu.ts && measure;                     // без timestamp-query: своя отправка и время до готовности
    const force = !set.have || set.sig !== sig || own;  // прошлого результата нет, сменились настройки или меряем по очереди: считаем
    set.sig = sig;
    set.have = true;
    device.queue.writeBuffer(set.u, 0, new Float32Array([S.split ? 1 : 0, force ? 1 : 0, AN_DRIFT * 4 * s.qw * s.qh, 0]));
    const e = own ? device.createCommandEncoder() : enc;
    quarter(e);
    const qY = s.qY.createView(), seen = { buffer: same.seen };
    const cp = e.beginComputePass();
    cp.setPipeline(same.cmp);
    cp.setBindGroup(0, bindOf(same.cmp, [qY, seen, { buffer: same.state }]));
    cp.dispatchWorkgroups(same.cw, same.ch);
    cp.setPipeline(same.go);
    cp.setBindGroup(0, same.goBg);
    cp.dispatchWorkgroups(1);
    cp.setPipeline(same.keepSeen);
    cp.setBindGroup(0, bindOf(same.keepSeen, [qY, seen]));
    cp.dispatchWorkgroupsIndirect(set.args, same.keepAt);
    cp.end();
    const seenNow = ++set.seen;
    timedPass(e, measure && gpu.ts ? (s.anT ||= gpuTimer()) : null, (np) => {
      const copy = clean ? set.copyClean : set.copyVideo;
      np.setPipeline(copy);
      np.setBindGroup(0, bindOf(copy, [gpu.sampler, clean ? clean.outView : ext, set.in0]));
      np.dispatchWorkgroupsIndirect(set.args, set.copyAt);
      for (const [pipe, bg, off] of set.run) { np.setPipeline(pipe); np.setBindGroup(0, bg); np.dispatchWorkgroupsIndirect(set.args, off); }
    }, (ms, [groups, , , ran]) => {
      // доля посчитанных за прошедшую секунду или около того: для оценки загрузки видеокарты (gpuLoad)
      const [at, was] = set.mark;
      if (seenNow - at >= AN_SHARE) { set.share = (ran - was) / (seenNow - at); set.mark = [seenNow, ran]; }
      if (groups) anTime(s, set, ms);           // повтор стоит почти ничего: «Авто» судит по посчитанным
    }, set.args);
    if (own) {
      set.at = s.frame;                                 // пока замер в пути, следующие кадры не считаются принудительно
      const t0 = performance.now();
      device.queue.submit([e.finish()]);
      device.queue.onSubmittedWorkDone().then(() => anTime(s, set, performance.now() - t0)).catch(() => {});
    }
  }

  // ---- «Авто» -------------------------------------------------------------------------------------------------------------------------------
  function anTime(s, set, ms) {
    const a = s.an;
    if (s !== st || !a || a.set !== set) return;
    set.at = s.frame;
    if (++set.n <= AN_WARM) { set.ms = ms; return; }
    set.log.push(ms);
    if (set.log.length > AN_SAMPLES) set.log.shift();
    const l = set.log.slice().sort((x, y) => x - y);
    // без timestamp-query в замер попадает очередь: берём нижний край
    set.ms = l[gpu.ts ? l.length >> 1 : l.length >> 3];
    if (S.asize || s.video.paused || set.log.length < AN_SAMPLES || a.want !== set.key) return;
    const budget = AN_BUDGET * s.fi, z = set.z, clean = dgMs(s);
    const kept = dgWanted(s) && s.dg?.set ? s.dg.set.ms : 0;      // и спящей чистке место остаётся: проснётся
    if (set.ms + clean > budget * (set.proven ? 1.2 : 1)) anShort(s, set);
    else {
      set.proven = true;
      // пока чистка снята из-за нехватки, сеть не растёт в освободившееся место: иначе чистке уже не вернуться
      if (z < a.ceil && !s.eased.includes('dust') && !s.eased.includes('degrain') && set.ms * anCost(set.mode, z + 1, set.k) / anCost(set.mode, z, set.k) + kept < budget * 0.9) a.idx = z + 1;
      if (a.idx !== z) kick();
    }
  }
  const AN_RETRY = 60000;        // столько спокойной игры до повторной попытки
  // отступили: ждём спокойной игры заново; не удалась и повторная попытка — ждём вдвое дольше
  function anBack(a) {
    if (a.tried) a.wait *= 2;
    a.tried = false; a.calm = 0;
  }
  // минуту (после неудач дольше) кадры идут в срок: пробуем снова ступенью выше
  function anRetry(s) {
    const a = s.an;
    if (!a || (!a.quit && a.ceil === AN_SIZES.length - 1)) return;
    if (late(s) || losing(s)) a.calm = 0;
    else if ((a.calm += s.fi) >= a.wait) {
      a.calm = 0; a.tried = true;
      if (a.quit) { a.quit = false; syncUi(); } else a.ceil++;
    }
  }
  // ступенью ниже; ниже S некуда: выключаем. Потом пробуем снова (anRetry)
  function anLower(s, set) {
    const a = s.an;
    set.log.length = 0;
    anBack(a);
    if (set.z > 0) { a.ceil = a.idx = set.z - 1; }
    else { a.quit = true; freeSet(a.set); a.set = null; a.want = ''; a.token++; anSay('slow'); }
    easeNote(a.quit ? '«Аниме» выключено: видеокарта не успевает' : '«Аниме»: сеть меньше', { размер: a.quit ? '' : AN_SIZES[a.ceil] });
    easeRemeasure(s);
    syncUi();
    kick();
  }
  // не укладываемся: сначала уходит пыль, потом чистка зерна, потом сеть ступенью ниже
  function anShort(s, set) {
    if (!S.autoEase || !dgRuns(s)) return anLower(s, set);
    set.log.length = 0;
    easeCut(s, [EASE_STEPS.find((x) => x[1]())]);       // пыль, потом чистка
  }
  // потерянные кадры при «Авто»: сначала чистка и меньшая сеть, и только потом общее облегчение. true = своё сделали
  function anDrop(s) {
    const a = s.an;
    if (!a || !a.set || S.asize || !anWanted(s) || !losing(s)) return false;
    if (a.want !== a.set.key || a.set.n <= AN_WARM) return true;        // новый размер ещё не показал себя
    anShort(s, a.set);
    return true;
  }

  // ---- что сказать пользователю ---------------------------------------------------------------------------------------------------------------
  const msText = (ms) => (ms >= 10 ? String(Math.round(ms)) : ms.toFixed(1).replace('.', ',')) + ' мс';
  // строка панели «Аниме» и информационной панели плеера: «Аниме A · VL (авто) · 9 мс · 1080p → 1440p»
  function anLine(set, per = '') {
    return ['Аниме ' + (set.mode === 1 ? 'A' : 'B'), AN_SIZES[set.z] + (S.asize ? '' : ' (авто)'), set.n ? msText(set.ms) + per : '', set.ah !== set.h ? `${set.h}p → ${set.ah}p` : `${set.h}p`].filter(Boolean).join(' · ');
  }
  // сначала что решено по кадрам, потом что с нейросетью
  function anStatus() {
    if (S.aWhen !== 1 || anFound(S.aPick)) return anRunStatus();
    const seen = anFound(S.aSeen), eye = st && st.eye;
    if (seen?.[1]) return ['Определено: аниме', ...anRunStatus()];
    if (seen || eye?.value === false) return ['Определено: не аниме', 'Видеокарта не занята'];
    if (eye?.done) return ['Не разобрал по кадрам: если это рисованное, включите «Аниме» в «Улучшениях»'];
    return [S.on ? 'Смотрю на кадры…' : 'Выключена вся «Картинка»'];
  }
  function anRunStatus() {
    if (!anMode()) return ['Выключено' + (S.aWhen ? ' для этого фильма' : '') + ': видеокарта не занята'];
    if (anBroken) return ['Не работает: видеокарта не справилась, перезагрузите страницу'];
    if (!st || !S.on) return [S.on ? 'Ждём видео…' : 'Выключена вся «Картинка»'];
    const a = st.an;
    if (a && a.quit) return ['Не тянет: видеокарта не успевает даже с размером S. Попробуем снова, когда станет спокойно'];
    if (st.eased.includes('canvas')) return ['Компьютер не успевает: показано обычное видео'];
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
    return anWanted(s) && s.an && s.an.set && s.an.set.have && !s.eased.includes('canvas') ? anLine(s.an.set) : '';
  }
