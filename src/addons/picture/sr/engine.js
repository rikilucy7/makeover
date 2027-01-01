//! сеть чёткости: план кадра, конвейеры, ресурсы, проходы, замеры и «Авто»
  // ---- сеть чёткости ----------------------------------------------------------------------------------------------------------------------
  // Выключено (S.sr = 0): ни одного ресурса, конвейера и прохода, главный и итоговый шейдеры прежние.
  const SR_MAX_PX = 2400 * 1350;           // всё, что плеер зовёт 1080p (бывает 2048×1080 и 1920×1200); 1440p и 4K не берём
  const SR_SCREEN = 1.15;                   // во сколько раз экран должен быть шире видео, чтобы ×2 имело смысл
  // атлас (видео крупнее 1080p и «размытые места»): столько кусков самое большее, и памяти только на них
  const SR_CAPS = { 1: 144, 2: 64 };
  const SR_JOB = 0.5;                       // и не дольше этой доли интервала кадра одним заданием
  const SR_JOB_BIG = 0.35;                  // на 1440p и 4K запас больше: остальная обработка там тоже дороже
  const srGraphs = {};                      // id → { g, plan } (описание не зависит от видеокарты)

  function srGraph(id) {
    if (!srGraphs[id]) { const g = SR_NETS[id].load(); srGraphs[id] = g && { g, plan: srPlanNet(g) }; }
    return srGraphs[id] || null;
  }
  const srNetOn = () => (SR_NETS[S.sr] ? S.sr : 0);
  // что это за кадр: big = крупнее 1080p; same = без увеличения (big или экран не крупнее видео); blur = опыт «размытые места»
  function srMode(s) {
    const v = s && s.video;
    if (!v || !v.videoWidth) return { same: false, big: false, blur: false, d: 1 };
    const big = v.videoWidth * v.videoHeight > SR_MAX_PX;
    const box = v.getBoundingClientRect();
    const need = Math.min(box.width, box.height * v.videoWidth / Math.max(1, v.videoHeight)) * (window.devicePixelRatio || 1);
    const same = big || (!!need && need < v.videoWidth * SR_SCREEN);
    const blur = same && S.srWhere === 1;
    return { same, big, blur, d: blur ? S.srBlur : 1 };
  }
  // доля кадра: у крупного видео и у размытых мест своя (маленькая по умолчанию)
  const srPctKey = () => { const m = srMode(st); return m.big || m.blur ? 'srPct4' : SR_NETS[S.sr].pct; };
  const srPctSet = () => (srNetOn() ? S[srPctKey()] : 0);
  // границы «слегка размыто» для ужатия в d раз
  const srBlurBand = (d) => (d >= 4 ? [0.12, 0.34] : [0.22, 0.6]);
  const srWanted = () => S.on && srNetOn() > 0 && srPctSet() > 0;

  // доля кадра, которая действует сейчас (у «Авто» может быть меньше выбранной)
  const srPctNow = (s) => (S.srAuto && s.srA && s.srA.net === S.sr && s.srA.user === srPctSet() ? s.srA.pct : srPctSet());

  // что делать с сетью на этом кадре; why = почему не работает (для строки состояния)
  function srPlan(s) {
    const off = (why) => ({ use: false, why });
    if (!srWanted()) return off('');
    if (anWanted(s)) return off('включено «Аниме»: вместе они не работают');
    if (s.eased.includes('sr')) return off('компьютер не успевает, сеть временно выключена');
    if (s.srErr) return off('сеть не собралась: ' + s.srErr);
    const a = s.srA;
    if (S.srAuto && a && !srPctNow(s) && srPctSet()) {
      if (performance.now() - a.t < SR_RETRY) return off('компьютер не успевает даже с ' + SR_MIN + ' % кадра, сеть выключена; попробуем снова через минуту');
      a.pct = SR_MIN;
    }
    const e = srGraph(S.sr);
    const m = srMode(s);
    // kind: какие конвейеры. '' = по всему кадру, a = атлас по кадру, s = атлас по обычной текстуре (ужатой)
    const kind = m.blur ? 's' : m.big ? 'a' : '';
    const clean = !!(dgRuns(s) && s.dg && s.dg.set);        // с чисткой зерна сеть берёт её кадр
    return { use: true, id: S.sr, e, clean, pct: srPctNow(s), high: !m.same, kind, atlas: kind !== '', big: m.big, blur: m.blur, d: m.d };
  }

  // ---- конвейеры на устройство ------------------------------------------------------------------------------------------------------------
  function srHalf(a) {
    const out = new Uint16Array(a.length), f = new Float32Array(1), u = new Uint32Array(f.buffer);
    for (let i = 0; i < a.length; i++) {
      f[0] = a[i];
      const x = u[0], sign = (x >>> 16) & 0x8000, exp = ((x >>> 23) & 255) - 112;
      let man = x & 0x7fffff;
      if (exp >= 31) out[i] = sign | 0x7c00;
      else if (exp <= 0) {
        if (exp < -10) { out[i] = sign; continue; }
        man |= 0x800000;
        out[i] = sign | ((man >> (14 - exp)) + ((man >> (13 - exp)) & 1));
      } else out[i] = sign | ((exp << 10) + (man >> 13) + ((man >> 12) & 1));
    }
    return out;
  }
  // веса свёртки: сначала смещения (по группе выхода), потом матрицы 4×4 [группа входа][группа выхода][отсчёт], по столбцам
  function srPackConv(n) {
    const GI = Math.ceil(n.ci / 4), GO = Math.ceil(n.co / 4), K = n.k, a = new Float32Array(GO * 4 + GI * GO * K * K * 16);
    for (let c = 0; c < n.co; c++) a[c] = n.b[c];
    let j = GO * 4;
    for (let gi = 0; gi < GI; gi++) for (let go = 0; go < GO; go++) for (let t = 0; t < K * K; t++) for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++, j++) {
      const co = go * 4 + row, ci = gi * 4 + col;
      if (co < n.co && ci < n.ci) a[j] = n.w[(co * n.ci + ci) * K * K + t];
    }
    return a;
  }

  // сборка асинхронная: большая сеть компилируется сотни миллисекунд, картинка в это время идёт как без неё
  // clean: вход не <video>, а чистый кадр
  function srPipes(id, e, kind = '', clean = false) {
    const g = gpu, { device } = g;
    g.sr ||= {};
    const at = id + kind + (clean ? ' clean' : '');      // s: вход из обычной текстуры (стоп-кадр, ужатый кадр), a: атлас по кадру видео
    let P = g.sr[at];
    if (P) return P;
    P = g.sr[at] = { ready: false, err: '', steps: [] };
    const mk = async (code) => device.createComputePipelineAsync({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint: 'main' } });
    const { plan } = e, G = plan.groups, atlas = kind !== '', tex = kind === 's';
    P.atlas = atlas;
    const later = (obj, key, code) => mk(code).then((p) => { obj[key] = p; });
    const jobs = [];
    for (const step of plan.steps) {
      const n = step.node, out = { level: step.level, out: step.out, in: step.in, chunks: [] };
      P.steps.push(out);
      const data = srPackConv(n), bytes = g.f16 ? srHalf(data) : data;
      out.wts = device.createBuffer({ size: Math.ceil(bytes.byteLength / 16) * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
      device.queue.writeBuffer(out.wts, 0, bytes.buffer, 0, Math.ceil(bytes.byteLength / 4) * 4);
      out.ext = step.in < 0;
      const src = out.ext ? 'y' : 'map', GO = Math.ceil(n.co / 4);
      for (let o0 = 0; o0 < GO; o0 += 4) { const c = {}; out.chunks.push(c); jobs.push(later(c, 'pipe', srConvSrc(g.f16, n, src, o0, Math.min(4, GO - o0), atlas, (tex || clean) && out.ext))); }
    }
    jobs.push(later(P, 'finish', srFinishSrc(atlas)));
    jobs.push(later(P, 'stat', clean ? texInput(srStatSrc()) : srStatSrc()), later(P, 'select', srSelectSrc()), atlas ? later(P, 'assign', srAssignSrc()) : later(P, 'blocks', srBlocksSrc(plan.maxLevel)));
    Promise.all(jobs).then(() => { P.ready = true; kick(); }, (err) => {
      P.err = String((err && err.message) || err).slice(0, 200);
      console.warn('[vx] сеть чёткости', err);
      if (st) { st.srErr = P.err; syncUi(); kick(); }
    });
    return P;
  }

  // средняя добавка сети по блокам 8×8 (gw×gh = сетка, на которой считает сеть)
  const srLowTex = (gw, gh) => gpu.device.createTexture({ size: [Math.ceil(gw / 8), Math.ceil(gh / 8)], format: 'rgba16float', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT });

  // ---- ресурсы на видео -------------------------------------------------------------------------------------------------------------------
  function srFree(s) {
    const r = s.sr;
    if (!r) return;
    for (const t of [...r.maps, r.res, ...(r.extra || [])]) t.destroy();
    for (const b of r.bufs) b.destroy();
    r.maps.length = 0;
    r.qs?.destroy();
    s.sr = null;
  }
  // сколько мест под куски у ограниченной сети: по измеренной цене куска, растёт не больше чем вдвое за раз
  function srCap(s, id, N) {
    if (s.srCapId !== id) { s.srCapId = id; s.srMsT = 0; s.srCapK = { 1: 24, 2: 8 }[String(id)[0]]; }
    const net = +String(id)[0];
    const want = s.srMsT ? Math.floor((s.srBig ? SR_JOB_BIG : SR_JOB) * (s.fi || 40) / s.srMsT) : s.srCapK;
    if (want >= s.srCapK * 0.75 && want < s.srCapK) return s.srCapK;      // мелкие колебания замера: память не пересоздаём
    s.srCapK = Math.max(1, Math.min(SR_CAPS[net], N, want, s.srCapK * 2));
    return s.srCapK;
  }
  function srEnsure(s, id, e, pct = 100, how = { atlas: false, d: 1, kind: '', big: false }) {
    const d = how.d || 1, gw = Math.ceil(s.vw / d), gh = Math.ceil(s.vh / d);       // сетка входа сети
    const tiles = Math.ceil(gw / SR_TILE) * Math.ceil(gh / SR_TILE);
    let cap = 0, room = 0;
    if (how.atlas) {
      s.srBig = how.big || how.kind === 's';
      cap = srCap(s, id + how.kind, tiles);
      const userK = Math.max(1, Math.round(tiles * pct / 100));
      cap = Math.min(cap, userK);
      room = Math.ceil(Math.sqrt(cap));                  // атлас room × room мест
    }
    const key = `${id}${how.kind}:${s.vw}x${s.vh}:${d}:${room}`;
    if (s.sr && s.sr.key === key) { s.sr.cap = cap; return s.sr; }
    srFree(s);
    const { device } = gpu, { plan } = e, G = plan.groups;
    const cols = Math.ceil(gw / SR_TILE), rows = Math.ceil(gh / SR_TILE), N = cols * rows, bw = Math.ceil(gw / 8), bh = Math.ceil(gh / 8);
    const bufs = [];
    const buf = (size, usage = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST) => { const b = device.createBuffer({ size: Math.ceil(size / 16) * 16, usage }); bufs.push(b); return b; };
    const UNI = GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST;
    const maps = [], mw = room ? room * SR_PATCH : gw, mh = room ? room * SR_PATCH : gh;
    const blocks = room ? room * room * (SR_PATCH / 8) ** 2 : bw * bh;
    for (let i = 0; i < plan.slots; i++) maps.push(device.createTexture({ size: [mw, mh, G], format: 'rgba16float', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING }));
    const res = device.createTexture({ size: [s.vw, s.vh], format: 'rgba16float', usage: GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
    const low = srLowTex(gw, gh);
    const r = s.sr = {
      key, id, cap, room, cols, rows, N, bw, bh, bufs, maps, res, mapV: maps.map((t) => t.createView({ dimension: '2d-array' })), resV: res.createView(),
      su: buf(48, UNI), sru: buf(48, UNI), args: buf(48, GPUBufferUsage.STORAGE | GPUBufferUsage.INDIRECT | GPUBufferUsage.COPY_DST),
      tw: buf(4 * N, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC), st: buf(16 * (N + 1), GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC), tstat: buf(16 * N), prev: buf(4 * 64 * N),
      lists: Array.from({ length: room ? 1 : plan.maxLevel + 1 }, () => buf(4 * blocks)),
      org: room ? buf(8 * (room * room + 1), GPUBufferUsage.STORAGE) : null, at: room ? buf(16, UNI) : null,
      rb: [0, 1].map(() => ({ busy: false, buf: buf(32, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST) })),
      qs: gpu.ts ? device.createQuerySet({ type: 'timestamp', count: 2 }) : null,
      qsBuf: gpu.ts ? buf(16, GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC) : null,
      ms: 0, msN: 0, active: 0, selected: 0, have: false, sig: '', bg: null,
      lowV: low.createView(), d, gw, gh, zw: [s.vw / d, s.vh / d], extra: [low], tex: how.kind === 's',
    };
    if (r.tex) {                             // кадр (или его ужатая копия) обычной текстурой; при ужатии добавка сначала на сетке входа
      const RT = GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT;
      r.input = device.createTexture({ size: [gw, gh], format: 'rgba8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT });
      r.extra.push(r.input);
      r.part = d > 1 ? device.createTexture({ size: [gw, gh], format: 'rgba16float', usage: RT }) : null;
      if (r.part) r.extra.push(r.part);
      r.inV = r.input.createView();
      r.partV = r.part ? r.part.createView() : r.resV;
      r.k = buf(16, UNI); r.kb = buf(16, UNI); r.ke = buf(16, UNI);
    }
    return r;
  }

  const srBind = (pipe, entries) => gpu.device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: entries.map((x) => ({ binding: x[0], resource: x[1] })) });
  const srB = (buffer) => ({ buffer });

  // проходы сети для этого кадра. Без нового кадра и смены настроек добавка остаётся прежней
  function srEncode(enc, s, r, P, plan, ext, newFrame) {
    const { device, sampler } = gpu;
    const atlas = P.atlas, userK = Math.max(1, Math.round(r.N * plan.pct / 100));
    const K = atlas ? Math.min(userK, r.cap) : userK, full = !atlas && K >= r.N, pct = plan.pct;
    const sig = K + ':' + pct + ':' + plan.clean + ':' + (s.seen ? s.seen.join() : '');
    const d = r.d, gw = r.gw, gh = r.gh;
    r.pending = null;
    if (!(newFrame || !r.have || sig !== r.sig)) return;
    const hard = !r.have || !!s.srReset || r.wasFull;
    s.srReset = false; r.wasFull = full; r.sig = sig;
    const su = new ArrayBuffer(48), u = new Uint32Array(su), f = new Float32Array(su);
    u.set([r.cols, r.rows, gw, gh, K, (hard ? 1 : 0) | (atlas ? 2 : 0), r.bw, r.bh]);
    const sn = s.seen;
    f.set(sn ? [sn[0] * gw, sn[1] * gh, sn[2] * gw, sn[3] * gh] : [0, 0, gw, gh], 8);
    device.queue.writeBuffer(r.su, 0, su);
    device.queue.writeBuffer(r.args, 0, new Uint32Array([0, 1, 1, 0, 1, 1, 0, 1, 1, 0, 1, 1]));
    if (full) { device.queue.writeBuffer(r.tw, 0, new Float32Array(r.N).fill(1)); r.active = r.selected = r.N; }
    // добавка обнуляется: не выбранные места = обычное увеличение
    for (const view of [r.resV, r.lowV]) enc.beginRenderPass({ colorAttachments: [{ view, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] }).end();
    if (r.tex) {
      const T = stTools(plan.clean), [lo, hi] = srBlurBand(d);
      device.queue.writeBuffer(r.k, 0, new Float32Array([s.vw, s.vh, d, 0]));
      device.queue.writeBuffer(r.kb, 0, new Float32Array([d, lo, hi, s.vw]));
      device.queue.writeBuffer(r.ke, 0, new Float32Array([d, 0, 0, 0]));
      const pass = enc.beginRenderPass({ colorAttachments: [{ view: r.inV, loadOp: 'clear', storeOp: 'store' }] });
      pass.setPipeline(T.copy);
      pass.setBindGroup(0, srBind(T.copy, [[0, ext], [1, sampler], [2, srB(r.k)]]));
      pass.draw(3);
      pass.end();
      if (r.part) enc.beginRenderPass({ colorAttachments: [{ view: r.partV, loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] }).end();
    }
    const rb = newFrame && !full && s.frame % STATS_EVERY === 0 ? r.rb.find((x) => !x.busy) : null;
    const rbT = r.qs && newFrame && s.frame % STATS_EVERY === 1 ? r.rb.find((x) => !x.busy) : null;
    const cp = enc.beginComputePass(rbT ? { timestampWrites: { querySet: r.qs, beginningOfPassWriteIndex: 0, endOfPassWriteIndex: 1 } } : {});
    const run = (pipe, entries, x, y) => { cp.setPipeline(pipe); cp.setBindGroup(0, srBind(pipe, entries)); cp.dispatchWorkgroups(x, y || 1); };
    const ind = (pipe, entries, level) => { cp.setPipeline(pipe); cp.setBindGroup(0, srBind(pipe, entries)); cp.dispatchWorkgroupsIndirect(r.args, level * 12); };
    if (!full) {
      if (plan.blur) run(stTools(plan.clean).blur, [[0, ext], [1, sampler], [2, srB(r.su)], [3, srB(r.kb)], [4, srB(r.tstat)]], r.cols, r.rows);
      else run(P.stat, [[0, ext], [1, sampler], [2, srB(r.su)], [3, srB(r.st)], [4, srB(r.prev)], [5, srB(r.tstat)]], r.cols, r.rows);
      run(P.select, [[0, srB(r.su)], [1, srB(r.tstat)], [2, srB(r.st)], [3, srB(r.tw)]], 1);
    }
    if (atlas) {
      device.queue.writeBuffer(r.at, 0, new Uint32Array([r.room, Math.min(r.cap, r.room * r.room), 0, 0]));
      run(P.assign, [[0, srB(r.su)], [1, srB(r.tw)], [2, srB(r.org)], [3, srB(r.args)], [4, srB(r.lists[0])], [5, srB(r.at)]], 1);
    } else run(P.blocks, [[0, srB(r.su)], [1, srB(r.tw)], [2, srB(r.args)], ...r.lists.map((b, l) => [3 + l, srB(b)])], Math.ceil(r.bw * r.bh / 64));
    const view = (slot) => r.mapV[slot];
    P.steps.forEach((x) => {
      const level = atlas ? 0 : x.level, list = srB(r.lists[level]);      // в атласе куски считаются целиком, список один
      for (const c of x.chunks) ind(c.pipe, [[0, srB(x.wts)], [1, list], [2, x.ext ? (r.tex ? r.inV : ext) : view(x.in)], [3, view(x.out)], ...(atlas ? [[4, srB(r.org)]] : [])], level);
    });
    const fin = [[0, srB(r.su)], [1, srB(r.lists[0])], [2, srB(r.tw)], [3, view(plan.e.plan.out)], [4, r.tex ? r.partV : r.resV], [5, r.lowV]];
    if (atlas) fin.push([7, srB(r.org)]);
    ind(P.finish, fin, 0);
    if (r.part) run(stTools().expand, [[0, r.partV], [1, r.resV], [2, srB(r.ke)]], Math.ceil(s.vw / 8), Math.ceil(s.vh / 8));
    cp.end();
    r.have = true;
    if (rb) { enc.copyBufferToBuffer(r.st, 0, rb.buf, 0, 16); r.pending = { rb, what: 'n' }; }
    else if (rbT) { enc.resolveQuerySet(r.qs, 0, 2, r.qsBuf, 0); enc.copyBufferToBuffer(r.qsBuf, 0, rbT.buf, 0, 16); r.pending = { rb: rbT, what: 't', k: K }; }
  }

  // что делать с сетью на этом прогоне: s.srOn = считается; пока конвейеры собираются, картинка идёт как без сети
  function srFrame(s, away) {
    const plan = away ? { use: false, why: '' } : srPlan(s);
    let pipes = plan.use ? srPipes(plan.id, plan.e, plan.kind, plan.clean) : null;
    if (pipes && pipes.err) { s.srErr = pipes.err; pipes = null; }
    s.srOn = !!(pipes && pipes.ready);
    s.srWhy = plan.why || (pipes && !pipes.ready ? 'сеть готовится' : '');
    // выключена, снята защитой или не нужна: видеопамять отдаём сразу. away = холст на время убран, тогда держим
    if (!srWanted() || (!away && !plan.use)) srFree(s);
    else if (!s.srOn && s.sr) s.sr.have = false;
    return s.srOn ? { plan, pipes } : null;
  }

  // «с сетью / без»: временно не показываем работу сети, остальное как было. Сеть при этом считается дальше: кадр готов в обе стороны,
  // а «Авто» и замеры не принимают выключенное за запас мощности. Никуда не сохраняется; новый фильм и перезагрузка возвращают сеть
  function srCompare() {
    if (!st || !S.on) return toast('Улучшение картинки выключено', 1600, true);
    if (!stillShown(st) && !SR_NETS[S.sr]) return toast('Нейросеть не выбрана: раздел «Нейросети и зоны»', 2200, true);
    if (!st.srOn)return toast('Сеть чёткости: ' + (st.srWhy || (srPctSet() ? 'сейчас не работает' : 'доля кадра 0 %')), 3500, true);
    st.srHide = !st.srHide;
    const x = stillShown(st);
    toast(st.srHide ? 'Без нейросети' : x ? 'С нейросетью: ' + x.label : 'С нейросетью', 1200, true);
    syncUi();
    kick();
  }

  // общие числа для главного и итогового проходов: пишутся на каждый прогон (ползунки действуют и на паузе)
  function srUniform(s, r) {
    const before = S.srSplit || (S.split && !(S.hdr && S.hdrSplit));     // левее черты кадр без сети
    gpu.device.queue.writeBuffer(r.sru, 0, new Float32Array([s.srHide ? 0 : (r.still ? S.stillMix : S.srMix) / 100, before ? 0.5 : -1, S.srTiles ? 1 : 0, S.srSplit ? 1 : 0, r.cols, r.rows, ...(r.zw || [s.vw, s.vh]), S.srSharp / 100, 0, 0, 0]));
  }

  // резкость слабее только в кусках: после RCAS/Adaptive подмешиваем кадр без резкости по маске сети
  function srSharpPass(enc, s, r) {
    if (S.srSharp >= 100 || s.srHide) return;
    const { device } = gpu;
    if (!gpu.srSharpP) {
      const module = device.createShaderModule({ code: srSharpSrc() });
      gpu.srSharpP = device.createRenderPipeline({
        layout: 'auto', vertex: { module, entryPoint: 'vs' },
        fragment: { module, entryPoint: 'fs', targets: [{ format: 'rgba16float', blend: { color: { srcFactor: 'src-alpha', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } } }] },
      });
    }
    const pass = enc.beginRenderPass({ colorAttachments: [{ view: s.sh.createView(), loadOp: 'load', storeOp: 'store' }] });
    pass.setPipeline(gpu.srSharpP);
    pass.setBindGroup(0, srBind(gpu.srSharpP, [[0, s.midView], [1, srB(r.sru)], [2, srB(r.tw)]]));
    pass.draw(3);
    pass.end();
  }

  function srPost(s, r) {
    const p = r.pending;
    r.pending = null;
    if (!p) return;
    p.rb.busy = true;
    p.rb.buf.mapAsync(GPUMapMode.READ).then(() => {
      const data = p.rb.buf.getMappedRange().slice(0, 16);
      if (p.what === 'n') { const f = new Float32Array(data); r.active = f[1]; r.selected = f[2]; }
      else {
        const t = new BigUint64Array(data);
        const ms = Number(t[1] - t[0]) / 1e6;
        if (ms > 0 && ms < 1000) { r.ms = r.msN ? r.ms * 0.8 + ms * 0.2 : ms; r.msN++;
          if (r.room) s.srMsT = s.srMsT ? s.srMsT * 0.6 + ms / p.k * 0.4 : ms / p.k;
          srAuto(s); }
      }
      p.rb.buf.unmap(); p.rb.busy = false;
    }).catch(() => { p.rb.busy = false; });
  }

  // ---- «Авто»: держит долю в бюджете времени; сеть не меняет ------------------------------------------------------------------------------
  const SR_BUDGET = 0.6, SR_BUDGET_BIG = 0.5;   // доля интервала кадра на всю цепочку: сети достаётся то, что оставили остальные
  const SR_MIN = 2, SR_RETRY = 60000;           // меньше этой доли кадра (%) сеть бессмысленна: выключаем и через минуту пробуем снова
  // Время цепочки на части видеокарт (Apple) уже включает проход сети: тогда не складываем дважды
  const srSum = (chain, net) => (chain >= net ? chain : chain + net);
  const srTotal = (s) => srSum(s.ms || 0, s.sr && s.sr.msN ? s.sr.ms : 0);
  function srAuto(s) {
    const r = s.sr;
    if (!S.srAuto || !r || r.msN < 3 || s !== st || s.video.paused) return;
    const user = srPctSet(), now = performance.now();
    if (!s.srA || s.srA.net !== S.sr || s.srA.user !== user) s.srA = { net: S.sr, user, pct: user, t: now, calm: now };
    const a = s.srA, total = srTotal(s);
    if (now - a.t < 1000) return;
    // убавляем, только когда кадры и правда не успевают и сеть не влезает в остаток после остальной цепочки
    const room = (s.srBig ? SR_BUDGET_BIG : SR_BUDGET) * s.fi - (total - r.ms);
    if (droppedRecent(s) >= DROP_LIMIT || late(s)) {
      a.calm = now;
      if (r.ms <= room) return;
      const next = Math.max(Math.min(user, 100 / r.N), a.pct * 0.7);
      a.pct = next < Math.min(user, SR_MIN) ? 0 : next;
      a.t = now; r.msN = 1;
    } else if (a.pct < user && now - a.calm > 4000) {
      const next = Math.min(user, Math.max(a.pct * 1.25, a.pct + 100 / r.N));
      if (r.ms * next / a.pct > room) return;
      a.pct = next;
      a.t = a.calm = now; r.msN = 1;
    }
  }

