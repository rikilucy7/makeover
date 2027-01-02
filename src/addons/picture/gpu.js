//! устройство WebGPU и сборка конвейеров
  // ======================================================================
  // GPU
  // ======================================================================
  let gpu = null;
  let gpuPromise = null;

  // устройство пропало (сон, сброс видеокарты, упал процесс GPU): подключаемся заново через 2, 10, 30, 120, 300 секунд, потом сдаёмся
  const GPU_AGAIN = [2, 10, 30, 120, 300];
  let gpuTry = 0, gpuT = -1e9;
  function gpuAgain(dead, why) {
    const now = performance.now();
    if (now - gpuT > 600000) gpuTry = 0;
    if (gpuTry >= GPU_AGAIN.length) return;
    gpuT = now;
    easeNote('видеокарта потеряна', { wait: GPU_AGAIN[gpuTry], ...(why ? { why: why.slice(0, 160) } : {}) });
    setTimeout(() => {
      if (st !== dead || !S.on) return;               // уже подключились заново или картинку выключили
      if (!dead.video.isConnected) return;
      revive(dead);
    }, GPU_AGAIN[gpuTry++] * 1000);
  }
  // подключиться к тому же видео ещё раз; не вышло: прежнее состояние остаётся, и попытки идут дальше
  function revive(dead) {
    lastError = '';
    attach(dead.video).then(() => { syncUi(); if (st && !st.dead) easeNote('видеокарта вернулась'); })
      .catch((e) => { if (st && st !== dead) return; st = dead; fail(e); gpuAgain(dead, String((e && e.message) || e)); });
  }

  function getGpu() {
    if (gpuPromise) return gpuPromise;
    const p = gpuPromise = (async () => {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) throw new Error('нет WebGPU-адаптера');
      const ts = adapter.features.has('timestamp-query');
      const f16 = adapter.features.has('shader-f16');
      const device = await adapter.requestDevice({
        requiredFeatures: [...(ts ? ['timestamp-query'] : []), ...(f16 ? ['shader-f16'] : [])],
        requiredLimits: { maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize, maxBufferSize: adapter.limits.maxBufferSize },
      });
      const format = navigator.gpu.getPreferredCanvasFormat();
      device.pushErrorScope('validation');
      const mod = (code) => device.createShaderModule({ code: COMMON + code });
      const mk = (code, target) => {
        const module = mod(code);
        return device.createRenderPipeline({
          layout: 'auto',
          vertex: { module, entryPoint: 'vs' },
          fragment: { module, entryPoint: 'fs', targets: [].concat(target).map((format) => ({ format })) },
          primitive: { topology: 'triangle-list' },
        });
      };
      // главный шейдер собирается под тон базы, итоговый под выбранное масштабирование (при нулях это ровно прежний код)
      const variants = new Map();
      const variant = (key, make) => {
        let pipe = variants.get(key);
        if (!pipe) { pipe = make(); variants.set(key, pipe); }
        return pipe;
      };
      // xt: вариант со стилями и ручками (без него текст шейдера прежний)
      // look: проявка «Авто» вместо цепочки света и цвета
      // sty: стиль поверх результата
      const mainPipe = (tone, an, xt = false, look = false, sty = false) => variant((tone ? 'main-t' : 'main') + (an ? 'a' : '') + (xt ? 'x' : '') + (look ? 'l' : '') + (sty ? 's' : ''), () => {
        let src = FS_MAIN;
        if (look) src = LOOK.patch(src);
        if (xt) src = xtPatchMain(src);
        if (sty) src = xtStyleMain(src);
        if (an) src = texPatchMain(src);       // последним: меняет все чтения кадра, в том числе добавленные выше
        return mk(src.replace('const TONE: bool = false;', `const TONE: bool = ${tone};`), 'rgba16float');
      });
      // итоговый проход: вариант под масштабирование и под HDR (холст rgba16float + extended; без HDR код прежний)
      // xm: биты «Экспериментов» (1 = слой света xC, 2 = «жар» ядра); при 0 код и привязки ровно прежние
      // xg: зерно стилей и ручек
      // dith: треугольный шум перед 8 битами (чёрное не трогает)
      // sg: зерно стиля
      const finalPipe = (scaler, hdr, xm = 0, xg = false, dith = false, sg = false) => variant('final' + scaler + (hdr ? 'h' + xm : '') + (xg ? 'g' : '') + (dith ? 'd' : '') + (sg ? 's' : ''), () => {
        const fn = !hdr ? HDR_STUB : HDR_FN
          .replace('//@XDECL', (xm & 1 ? '@group(0) @binding(7) var xC: texture_2d<f32>;\n' : '') + (xm & 2 ? '@group(0) @binding(8) var hwx: texture_2d<f32>;' : ''))
          .replace('//@XL', xm & 1 ? 'xl = textureSampleLevel(xC, samp, uv, 0.0).rgb * w.zone * smoothstep(0.10, 0.25, luma(c));' : '')
          .replace('//@XHEAT', xm & 2 ? XHEAT : '')
          .replace('//@XADD', xm & 1 ? 'res = min(res + xl, vec3f(p.hdr.y));' : '');
        let src = FS_FINAL;
        if (scaler === 4) {            // RAVU: своя scaled(), сетка 2x из отдельного прохода
          const i = src.indexOf('fn scaled(');
          src = src.slice(0, i) + SC_RAVU + src.slice(src.indexOf('\n}', i) + 2);
        }
        if (xg) src = xtPatchFinal(src);
        if (dith) src = rep1(src, 'return vec4f(addGrain(c, vin.pos.xy, p.grain, p.frame, 1.0), 1.0);',
          'let o = addGrain(c, vin.pos.xy, p.grain, p.frame, 1.0);\n  let tri = hash(vin.pos.xy) + hash(vin.pos.yx + vec2f(17.0, 41.0)) - 1.0;\n  return vec4f(o + tri / 255.0 * clamp(max(o.r, max(o.g, o.b)) * 255.0, 0.0, 1.0), 1.0);');
        if (sg) src = xtStyleGrain(src);
        return mk(src.replace('const SCALER: f32 = 0.0;', `const SCALER: f32 = ${scaler}.0;`)
          .replace('const HDR: bool = false;', `const HDR: bool = ${!!hdr};`)
          .replace('//@HDR_FN', fn), hdr ? 'rgba16float' : format);
      });
      // «жар» ядра пламени (по маске огня/вспышки): локальный контраст относительно окружения и температура цвета, край глубже, середина жёлто-белая
      const XHEAT = `
  let fw = clamp(max(w.wFire, w.wFl), 0.0, 1.0) * p.hdr3.z;
  if (fw > 0.002) {
    let hwv = textureSampleLevel(hwx, samp, uv, 0.0);
    let core = domeD(dd);
    let dy = clamp((luma(c) - hwv.r) * 2.0, -0.5, 0.5);
    lin = lin * (1.0 + 3.0 * fw * dy);
    let ymax = max(lin.r, max(lin.g, lin.b));
    lin = mix(lin, mix(vec3f(1.0, 0.72, 0.38), vec3f(1.0, 0.95, 0.70), core) * ymax, 0.85 * fw);
  }`;
      const g = {
        device, format, ts, f16, mainPipe, finalPipe, mk, mod,
        // кадр 1/4 из готовой текстуры, а не из <video> («Пыль и царапины»)
        lateDown: () => variant('down-late', () => mk(texPatchMain(FS_DOWN), 'rg16float')),
        lateDhDown: () => variant('dhdown-late', () => mk(texPatchMain(FS_DHDOWN), 'rgba16float')),
        ravuPipe: () => variant('ravu', () => mk(RAVU_WGSL, 'rgba16float')),
        ravuLut: () => g.lut || (g.lut = ravuTable(device)),     // таблица весов: при первом выборе
        sampler: device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' }),
        pipes: {
          down: mk(FS_DOWN, 'rg16float'),
          blur: mk(FS_BLUR, 'rg16float'),
          coef: mk(FS_COEF, 'rg16float'),
          rcas: mk(FS_RCAS, 'rgba16float'),
          hist: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_HIST), entryPoint: 'cs' } }),
          down2: mk(FS_DOWN2, 'rg16float'),
          dhDown: mk(FS_DHDOWN, 'rgba16float'),
          minH: mk(FS_MINH, 'r16float'),
          minV: mk(FS_MINV, 'rgba16float'),
          blur4: mk(FS_BLUR4, 'rgba16float'),
          coefT: mk(FS_COEFT, 'rg16float'),
          histA: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_HISTA), entryPoint: 'cs' } }),
        },
      };
      // конвейеры HDR собираются при первом обращении: без HDR они не нужны
      const HDR_PIPES = {
        hsrc: () => mk(FS_HSRC, ['rgba16float', 'rgba16float', 'rgba16float']),
        hwide: () => mk(FS_HWIDE, 'rgba16float'),
        csb: () => mk(FS_CSB, 'r16float'),
        hwide2: () => mk(FS_HWIDE2, ['rgba16float', 'rgba16float']),
        morph: () => mk(FS_MORPH, 'r16float'),
        hdome: () => mk(FS_HDOME, 'r16float'),
        hcm: () => mk(FS_HCM, ['rgba16float', 'rgba16float', 'rgba16float']),
        hpk: () => device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_HPK), entryPoint: 'cs' } }),
        hcut: () => device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_HCUT), entryPoint: 'cs' } }),
        hplan: () => device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_HPLAN), entryPoint: 'cs' } }),
        hdbg: () => device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_HDBG), entryPoint: 'cs' } }),
        snap: () => mk(FS_SNAP, 'rgba8unorm'),
      };
      for (const [name, make] of Object.entries(HDR_PIPES)) {
        Object.defineProperty(g.pipes, name, { configurable: true, enumerable: true, get() { const value = make(); Object.defineProperty(g.pipes, name, { value }); return value; } });
      }
      let xpp = null;
      g.xpPipes = () => (xpp ||= {
        src: mk(FS_XSRC, ['rgba16float', 'rgba16float', 'rgba16float']), down: mk(FS_XDOWN, 'rgba16float'), up: mk(FS_XUP, 'rgba16float'),
        ks: mk(FS_XKS, 'rgba16float'), kv: mk(FS_XKV, 'rgba16float'), sk: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_XSK), entryPoint: 'cs' } }), ag: mk(FS_XAG, 'rgba16float'), sm: mk(FS_XSM, 'rgba16float'), ray: mk(FS_XRAY, 'rgba16float'), comp: mk(FS_XCOMP, 'rgba16float'),
        pt: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_XPT), entryPoint: 'cs' } }),
      });
      g.xtPipes = (late = false) => variant('xt' + (late ? '-late' : ''), () => xtPipes(device, mod, mk, late));
      mainPipe(false); finalPipe(0, false);       // варианты по умолчанию проверяем здесь же
      const verr = await device.popErrorScope();
      if (verr) throw new Error('шейдеры: ' + verr.message);
      device.addEventListener('uncapturederror', (e) => fail(e.error));
      device.lost.then((info) => { if (st) fail(new Error('GPU потерян: ' + info.message)); gpu = null; gpuPromise = null; });
      gpu = g;
      return g;
    })();
    p.catch(() => { if (gpuPromise === p) gpuPromise = null; });      // отказ не запоминаем: следующая попытка спросит видеокарту заново
    return p;
  }

  // ---- общее для compute-проходов («Аниме», чистка зерна) -------------------------------------------------------------------------------
  const rep1 = (src, a, b) => { if (!src.includes(a)) throw new Error('vx: нет якоря в шейдере: ' + a.slice(0, 50)); return src.replace(a, b); };
  // веса сетей: половинная точность в число
  const h2f = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e === 0 ? s * m * 2 ** -24 : e === 31 ? (m ? NaN : s * Infinity) : s * (1 + m / 1024) * 2 ** (e - 15); };
  // проходы берут кадр не из <video>, а из готовой текстуры (вывод сетей «Аниме» или чистки зерна): объявление входа
  const texInput = (code) => rep1(code, 'var src: texture_external;', 'var src: texture_2d<f32>;');
  // то же с выборками: главный проход и кадр 1/4
  function texPatchMain(src) {
    src = texInput(src);
    return src.replace(/textureSampleBaseClampToEdge\(src, samp, ([^;]*?)\)\.rgb/g, 'textureSampleLevel(src, samp, $1, 0.0).rgb');
  }

  // копия входа в свою текстуру: кадр <video> или готовая (чистый кадр). Именно выборкой: textureLoad отдаёт цвет 4:2:0 без сглаживания
  const csCopySrc = (type) => `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: ${type};
@group(0) @binding(2) var dst: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let dim = textureDimensions(dst);
  if (any(g.xy >= dim)) { return; }
  textureStore(dst, g.xy, textureSampleBaseClampToEdge(src, samp, (vec2f(g.xy) + vec2f(0.5)) / vec2f(dim)));
}`;
  const csCopy = (type) => csShared('copy ' + type, () => csCopySrc(type));

  function csAsync(code) {
    const { device } = gpu;
    return device.createComputePipelineAsync({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint: 'main' } });
  }
  // конвейер один на устройство по ключу; не собрался: следующий раз пробуем заново
  function csShared(key, code) {
    const c = (gpu.cs ||= new Map());
    let p = c.get(key);
    if (!p) { p = csAsync(code()); c.set(key, p); p.catch(() => c.delete(key)); }
    return p;
  }
  // набор ресурсов одного видео: всё созданное лежит в set.res
  function freeSet(set) {
    if (!set) return;
    for (const x of set.res) x.destroy();
    set.res.length = 0;
  }

  // ---- замер прохода метками времени: два буфера чтения по кругу --------------------------------------------------------------------------
  function gpuTimer() {
    const { device } = gpu;
    return {
      qs: device.createQuerySet({ type: 'timestamp', count: 2 }),
      buf: device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }),
      rb: [0, 1].map(() => ({ busy: false, buf: device.createBuffer({ size: 32, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }) })),
    };
  }
  function gpuTimerFree(t) {
    if (!t) return;
    t.qs.destroy(); t.buf.destroy();
    for (const r of t.rb) r.buf.destroy();
  }
  // compute-проход: fill(pass) кодирует его. t = null или оба буфера заняты: без замера; иначе done(мс, tag) после отправки кадра.
  // tag: буфер, первые четыре слова которого читаются вместе с меткой (что видеокарта решила в этом же кадре)
  function timedPass(enc, t, fill, done, tag) {
    const slot = t && t.rb.find((r) => !r.busy);
    const cp = enc.beginComputePass(slot ? { timestampWrites: { querySet: t.qs, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 } } : {});
    fill(cp);
    cp.end();
    if (!slot) return;
    enc.resolveQuerySet(t.qs, 0, 2, t.buf, 0);
    enc.copyBufferToBuffer(t.buf, 0, slot.buf, 0, 16);
    if (tag) enc.copyBufferToBuffer(tag, 0, slot.buf, 16, 16);
    slot.busy = true;
    // читать можно только после отправки этого кадра
    queueMicrotask(() => slot.buf.mapAsync(GPUMapMode.READ).then(() => {
      const range = slot.buf.getMappedRange(), x = new BigUint64Array(range, 0, 2), words = new Uint32Array(range.slice(16, 32));
      const ms = Number(x[1] - x[0]) / 1e6;
      slot.buf.unmap(); slot.busy = false;
      if (ms > 0 && ms < 2000) done(ms, words);
    }).catch(() => { slot.busy = false; }));
  }
