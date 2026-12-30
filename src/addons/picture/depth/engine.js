//! «Глубина»: карта глубины на устройстве «Картинки» и краска по ней (после «Экстра», до резкости)
  // Пока «Глубина» на нуле или модели нет, здесь нет ни текстур, ни сети, ни проходов: картинка прежняя до бита.
  // Модель общая с «Ударом»: та же база IndexedDB, тот же ключ и вид, скачанное одним читает другой (адреса сайта одни).
  const DB = 'udar-ml', DB_KEY = 'da2s-f16-v1';
  function idb() { return new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('w'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
  async function dbDo(mode, fn) {
    const d = await idb();
    try { return await new Promise((ok, no) => { const t = d.transaction('w', mode), q = fn(t.objectStore('w')); t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => no(t.error); }); } finally { d.close(); }
  }
  // пустую базу ради проверки не заводим
  const stored = async () => (await indexedDB.databases()).some((d) => d.name === DB) && !!(await dbDo('readonly', (s) => s.count(DB_KEY)));

  let weights = null, loading = null, missing = false;
  function load() {
    if (weights || loading || missing) return;
    loading = stored().then(async (has) => { weights = has ? await dbDo('readonly', (s) => s.get(DB_KEY)) : null; missing = !weights; })
      .catch(() => { missing = true; }).then(() => { loading = null; kick(); });
  }
  const save = async (buf) => { const w = await convert(new Uint8Array(buf)); await dbDo('readwrite', (s) => s.put(w, DB_KEY)); weights = w; missing = false; };
  const del = async () => { await dbDo('readwrite', (s) => s.delete(DB_KEY)); weights = null; missing = true; };

  // ---- устройство и шейдеры -----------------------------------------------------------------------------------------------------------
  // конвейеры собираются в стороне: кадр не ждёт
  let G = null;
  function device() {
    if (G && G.device === gpu.device) return G;
    const dev = gpu.device, g = G = { device: dev, sampLin: gpu.sampler, P: null };
    const res = (r) => (r instanceof GPUBuffer ? { buffer: r } : r instanceof GPUTexture ? r.createView() : r);
    const mod = (code) => dev.createShaderModule({ code });
    g.passAsync = async (label, fs, formats, pre = '') => {
      const module = mod(pre + W_COMMON + W_VS + fs);
      return { kind: 'r', label, pipe: await dev.createRenderPipelineAsync({ label, layout: 'auto', vertex: { module, entryPoint: 'vs' }, fragment: { module, entryPoint: 'fs', targets: [].concat(formats).map((format) => ({ format })) }, primitive: { topology: 'triangle-list' } }) };
    };
    g.compute = async (label, cs) => ({ kind: 'c', label, pipe: await dev.createComputePipelineAsync({ label, layout: 'auto', compute: { module: mod(W_COMMON + cs), entryPoint: 'cs' } }) });
    g.bind = (p, list) => dev.createBindGroup({ layout: p.pipe.getBindGroupLayout(0), entries: (Array.isArray(list) ? list.map((r, i) => [i, r]) : Object.entries(list)).map(([i, r]) => ({ binding: +i, resource: res(r) })) });
    g.run = (enc, p, out, list, cut) => {
      const rp = enc.beginRenderPass({ colorAttachments: [].concat(out).map((t) => ({ view: t.createView(), loadOp: 'clear', clearValue: [0, 0, 0, 1], storeOp: 'store' })) });
      rp.setPipeline(p.pipe); rp.setBindGroup(0, g.bind(p, list)); if (cut) rp.setScissorRect(...cut); rp.draw(3); rp.end();
    };
    g.dispatch = (enc, p, list, x, y = 1, z = 1) => { const cp = enc.beginComputePass(); cp.setPipeline(p.pipe); cp.setBindGroup(0, g.bind(p, list)); cp.dispatchWorkgroups(x, y, z); cp.end(); };
    const U = GPUTextureUsage;
    g.tex = (w, h, format = 'rgba16float', extra = 0) => dev.createTexture({ size: [Math.max(1, Math.round(w)), Math.max(1, Math.round(h))], format, usage: U.TEXTURE_BINDING | U.RENDER_ATTACHMENT | extra });
    g.buf = (size, usage = GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST) => dev.createBuffer({ size: Math.max(16, Math.ceil(size / 4) * 4), usage });
    g.write = (b, a) => dev.queue.writeBuffer(b, 0, ArrayBuffer.isView(a) ? a : new Float32Array(a));
    g.uni = (a) => { const b = g.buf(a.length * 4); g.write(b, a); return b; };
    return g;
  }
  const H = 'rgba16float';
  async function pipes(g) {
    const list = {
      cap: g.passAsync('планы захват', capSrc('texture_external'), H), capTex: g.passAsync('планы захват готового', capSrc('texture_2d<f32>'), H), quart: g.passAsync('планы 1/4', FS_QUART, [H, 'r16float']), thumb: g.passAsync('планы миниатюра', FS_THUMB, H),
      pyr: g.passAsync('планы пирамида', FS_PYR, H), flow: g.compute('планы поток', CS_FLOW), flowFin: g.passAsync('планы медиана', FS_FLOWFIN, H), cut: g.compute('планы склейка', CS_CUT),
      shift: g.passAsync('планы сдвиг', FS_SHIFT, 'rg16float'), warp: g.passAsync('планы перенос', FS_DWARP, H), neu: g.passAsync('планы приём', FS_DNEW, H), norm: g.compute('планы шкала', CS_DNORM),
      down: g.passAsync('планы цвет', FS_DOWN, H), bin: g.compute('планы гистограмма', CS_BIN), mood: g.compute('планы числа', CS_MOOD), focus: g.passAsync('планы фокус', FS_FOCUS, H),
      blur: g.passAsync('планы размытие', FS_BLUR, H), blur2: g.passAsync('планы размытие 2', FS_BLUR2, [H, H]), mom: g.passAsync('планы моменты', FS_MOM, [H, H]), coef: g.passAsync('планы коэф', FS_COEF, [H, H]),
      air: g.compute('планы воздух', CS_AIR), paint: g.passAsync('планы краска', FS_PAINT, H),
    };
    const done = await Promise.all(Object.values(list));
    return Object.fromEntries(Object.keys(list).map((k, i) => [k, done[i]]));
  }

  // ---- ресурсы одного видео ---------------------------------------------------------------------------------------------------------
  let R = null;
  const PL = { k: 0, last: 0 };
  function free() {
    if (!R) return;
    for (const n of [R.net, R.next]) if (n) n.destroy();
    for (const x of R.all) x.destroy();
    R = null;
  }
  function make(s, g) {
    free();
    const k = Math.min(1, 1920 / s.vw), fw = Math.round(s.vw * k), fh = Math.round(s.vh * k), qw = Math.ceil(fw / 4), qh = Math.ceil(fh / 4);
    const all = [], keep = (x) => { all.push(x); return x; };
    const tex = (w, h, f, extra) => keep(g.tex(w, h, f, extra)), stex = (w, h, f = H) => tex(w, h, f, GPUTextureUsage.STORAGE_BINDING);
    const SB = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
    const uni = (a) => keep(g.uni(a)), buf = (size, usage) => keep(g.buf(size, usage));
    const t = (d) => tex(Math.ceil(fw / d), Math.ceil(fh / d));
    const r = R = { s, g, all, vw: s.vw, vh: s.vh, fw, fh, qw, qh, n: 0, mt: -1, have: false, ok: 1, seen: false, fade: 0, airN: -9, drift: 0, pend: 0, camX: 0, camY: 0, lateCut: false, corr: 1, corrOld: 1, diffOld: 0, hold: 0, soft: false,
      net: null, next: null, key: '', i: -1, got: false, first: true, wait: 0, env: 0, age: 0, depthK: 0, still: false, done: false, ti: 0, pi: 0, di: 0, ai: 0, fresh: false };
    r.full = tex(fw, fh); r.q = [tex(qw, qh), tex(qw, qh)]; r.y = tex(qw, qh, 'r16float'); r.th = [tex(32, 18), tex(32, 18)]; r.smTh = tex(32, 18); r.inTh = tex(32, 18); r.mapTh = tex(32, 18);      // inTh: кадр, ушедший в сеть; mapTh: кадр принятой карты
    r.pyr = []; r.flows = [];
    for (let l = 0; l < 4; l++) {
      const w = Math.max(8, Math.ceil(qw / (1 << l))), h = Math.max(8, Math.ceil(qh / (1 << l)));
      r.pyr.push([tex(w, h), tex(w, h)]);
      r.flows.push({ t: stex(Math.ceil(w / 2), Math.ceil(h / 2)), w, h, cw: Math.ceil(w / 2), ch: Math.ceil(h / 2) });
    }
    for (let l = 0; l < 4; l++) {
      const f = r.flows[l], c = r.flows[l + 1];
      f.u = uni([f.w, f.h, 0, 0, 2, l === 3 ? 3 : 2, 4, c ? 1 : 0, c ? c.cw : 1, c ? c.ch : 1, 2, 0]);
    }
    r.flow = tex(r.flows[0].cw, r.flows[0].ch); r.flowU = uni([s.vw / r.flows[0].w, s.vh / r.flows[0].h, 0, 0]);
    r.zero = tex(1, 1);                                          // грубого потока у верхнего уровня нет
    r.D = [t(4), t(4)]; r.acc = [tex(fw / 8, fh / 8, 'rg16float'), tex(fw / 8, fh / 8, 'rg16float')];
    r.T = { q4: t(4), foc: t(8), foc2: t(8), mom: t(8), z0: t(8), z1: t(8), tmp: t(8), tmp2: t(8), sm: t(8), lg: t(16), sup: t(16), tmp16: t(16), co: t(8), cz: t(8), co2: t(8), cz2: t(8), mood: stex(8, 1, 'rgba32float'), air: stex(2, 1) };
    const bl = (d, sg) => [uni([1 / Math.ceil(fw / d), 0, sg, 0]), uni([0, 1 / Math.ceil(fh / d), sg, 0])];
    r.B = { hist: buf(320, SB), s: buf(128, SB), k: uni([0, 0, 0, 0]), b5: bl(8, 5), bs: bl(8, Math.max(2, fw / 8 * 0.012)), bl: bl(16, Math.max(3, fw / 16 * 0.05)), b3: bl(8, 3) };
    r.F = buf(160); r.st = buf(128, SB | GPUBufferUsage.COPY_SRC); r.nrm = buf(32, SB);
    r.air = buf(32, SB); r.airU = uni([0, 0, 0, 0]); r.u = uni([0, 0, 0, 0]);
    r.o = [uni([0, 0, 0, 0]), uni([0, 0, 0, 0]), uni([0, 0, 0, 0])];
    r.rb = [0, 1, 2].map(() => ({ b: buf(128, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ), busy: false }));
    return r;
  }

  // сколько просит «Глубина» и можно ли её сейчас считать. Заодно плавная сила (на паузе ползунок действует сразу)
  function want(s) {
    const to = xtPlans(), now = performance.now(), dt = Math.min(0.1, (now - PL.last) / 1000); PL.last = now;
    PL.k = s.video.paused ? to : PL.k + (to - PL.k) * (1 - Math.exp(-dt / 0.25));
    if (Math.abs(to - PL.k) < 0.004) PL.k = to;
    if (to > 0) load();
    if (!to && !PL.k) { free(); return false; }
    if (s.eased.includes('depth')) { if (R) { R.got = R.done = false; R.first = true; R.i = -1; R.env = R.depthK = 0; R.mt = -1; R.have = false; } return false; }
    return !!weights;
  }

  // ---- кадр -----------------------------------------------------------------------------------------------------------------------------
  // кадр в линейный цвет, 1/4, миниатюра, поток к прошлому кадру, склейка и ход камеры
  function motion(r, enc, src, late, reset) {
    const { g } = r, P = g.P, S = g.sampLin;
    g.run(enc, late ? P.capTex : P.cap, r.full, [S, src]);
    r.q.reverse();                                   // q[0] этот кадр, q[1] прошлый
    g.run(enc, P.quart, [r.q[0], r.y], [S, r.full]);
    r.ti ^= 1; g.run(enc, P.thumb, r.th[r.ti], [S, r.q[0], r.y]);
    const pi = r.pi ^= 1;
    for (let l = 0; l < 4; l++) g.run(enc, P.pyr, r.pyr[l][pi], [S, l ? r.pyr[l - 1][pi] : r.y]);
    for (let l = 3; l >= 0; l--) { const f = r.flows[l], c = r.flows[l + 1]; g.dispatch(enc, P.flow, [S, r.pyr[l][pi], r.pyr[l][reset ? pi : 1 - pi], c ? c.t : r.zero, f.u, f.t], f.cw, f.ch); }
    g.run(enc, P.flowFin, r.flow, [r.flows[0].t, r.flowU]);
    g.run(enc, P.thumb, r.smTh, [S, r.q[0], r.pyr[3][pi]]);
    g.dispatch(enc, P.cut, [r.th[r.ti], r.th[reset ? r.ti : 1 - r.ti], r.st, r.F, r.flow, r.mapTh, r.smTh], 1);
  }
  function accept(r, enc, n, first) {
    const { g } = r, P = g.P;
    g.write(r.o[2], [first ? 1 : 0, 0, 0, 0]);
    g.dispatch(enc, P.norm, [n.tex, r.nrm, r.o[2]], 1);
    const a = r.di, b = a ^ 1;
    g.run(enc, P.neu, r.D[b], [g.sampLin, n.tex, r.acc[r.ai], r.D[a], r.nrm, r.F, r.o[2]]); r.di = b;
    r.i = -1; r.got = true; r.first = false;
    [r.inTh, r.mapTh] = [r.mapTh, r.inTh]; r.corrOld = 1; r.hold = 3;          // числа о новой карте приедут через пару кадров
  }
  // сеть под форму кадра: ≈ 690 окон; собирается порциями, пока не готова — работает прежняя
  function netFor(r) {
    const ar = r.fw / r.fh;
    let ph = Math.max(8, Math.round(Math.sqrt(690 / ar))), pw = Math.max(8, Math.round(690 / ph)); if (pw & 1) pw++;
    const key = pw + 'x' + ph;
    if (r.key !== key) { if (r.next) r.next.destroy(); r.next = buildNet(r.g, weights, pw, ph); r.key = key; r.next.done.then(kick); }
    if (r.next && r.next.ready) { if (r.net) r.net.destroy(); r.net = r.next; r.next = null; r.i = -1; r.first = true; }
    return r.net;
  }
  // глубина на ходу: сеть по порции на кадр, между ответами карта едет за картинкой по потоку
  function moving(r, enc, dt, cut, rare) {
    const { g } = r, P = g.P, S = g.sampLin, n = netFor(r), cont = [0, 0, 1, 1];
    if (cut) { r.i = -1; r.got = false; r.first = true; r.wait = 0; r.env = 0; r.age = 0; r.soft = false; }
    r.age += dt;
    // наплыв: склейки не было, а план уже другой, и карта ещё от прошлого. Гасим глубину и берём заново.
    // Камера тоже уводит кадр от себя прежнего: чем длиннее её путь с кадра карты (drift), тем меньше должно быть сходство
    if (--r.hold < 0 && !cut && r.got && !r.first && r.corrOld < 0.45 - r.drift && r.diffOld > 0.07 && r.corr > 0.85 && r.drift < 0.35) { r.i = -1; r.first = true; r.wait = 0; r.age = 0; r.soft = true; r.softN = (r.softN || 0) + 1; }
    if (n && r.i < 0 && (r.first || --r.wait <= 0)) { n.input(enc, r.q[0], cont); g.run(enc, P.thumb, r.inTh, [g.sampLin, r.q[0], r.pyr[3][r.pi]]); r.i = 0; r.pend = 0; g.write(r.o[0], [1, 0, 0, 0]); r.fresh = true; } else if (r.fresh) { g.write(r.o[0], [0, 0, 0, 0]); r.fresh = false; }
    r.ai ^= 1; g.run(enc, P.shift, r.acc[r.ai], [S, r.flow, r.acc[r.ai ^ 1], r.F, r.o[0]]);
    g.write(r.o[1], [1 - Math.exp(-dt / 0.45), 0, 0, 0]);
    if (r.got) { const a = r.di, b = a ^ 1; g.run(enc, P.warp, r.D[b], [S, r.flow, r.D[a], r.q[0], r.q[1], r.F, r.o[1]]); r.di = b; }
    if (n && r.i >= 0) {
      const big = r.s.pw * r.s.ph > 5e6;                                  // на 4K порции короче: кадр и без глубины дорогой
      const budget = UW.__vxDepthFast ? 1e9 : r.first ? (big ? 20 : 34) : rare || big ? 6 : 9;
      r.i = n.run(enc, r.i, budget);
      // первый ответ меняет карту целиком: ждём, пока эффект по ней погашен
      if (r.i >= n.steps.length && !(r.first && r.env > 0.01)) { accept(r, enc, n, r.first); r.wait = rare ? 30 : 6; r.drift = r.pend; }
    }
    // камера летит, а ответ сети старый: перенос рвёт глубину, распределение по глубине на это время гаснет
    const go = cut ? 0 : Math.min(0.2, Math.hypot(r.camX, r.camY) / r.fh);
    if (cut) r.drift = r.pend = 0;
    r.drift += go; r.pend += go;
    const x = Math.min(1, Math.max(0, (r.drift - 0.12) / 0.30)), ok = 1 - x * x * (3 - 2 * x);
    r.ok += ((cut ? 1 : ok) - r.ok) * (cut ? 1 : 1 - Math.exp(-dt / (ok < r.ok ? 0.25 : 0.6)));
    const to = r.age < 0.4 || !r.got ? 0 : 1, step = dt / (to > r.env ? 0.7 : r.soft && r.first ? 0.15 : 1.2);
    r.env += Math.max(-step, Math.min(step, to - r.env)); r.depthK = r.env * r.env * (3 - 2 * r.env);
  }
  // стоп-кадр: глубина считается по нему самому и принимается сразу. true = карта только что сменилась
  function standing(r, enc) {
    const { g } = r, n = netFor(r);
    if (!n) return false;
    if (!r.still) { r.i = -1; r.still = true; }
    if (r.i < 0) { n.input(enc, r.q[0], [0, 0, 1, 1]); g.run(enc, g.P.thumb, r.inTh, [g.sampLin, r.q[0], r.pyr[3][r.pi]]); r.i = 0; }
    r.i = n.run(enc, r.i, UW.__vxDepthFast ? 1e9 : 48);
    if (r.i < n.steps.length) return false;
    g.write(r.o[0], [1, 0, 0, 0]);
    r.ai ^= 1; g.run(enc, g.P.shift, r.acc[r.ai], [g.sampLin, r.flow, r.acc[r.ai ^ 1], r.F, r.o[0]]);
    accept(r, enc, n, true);
    r.done = true; r.env = r.depthK = r.ok = 1; r.age = 9; r.drift = r.pend = 0;
    return true;
  }
  // подгонка карты к контурам и числа плана (как у «Объёма»), цвет воздуха и средние
  function maps(r, enc, dt, still) {
    const { g, T, B } = r, P = g.P, S = g.sampLin;
    const dk = Math.max(0, Math.min(1, (r.depthK - 0.4) / 0.5)), t = dk * r.ok;
    const blur = (a, tmp, b, u) => { g.run(enc, P.blur, tmp, [S, u[0], a]); g.run(enc, P.blur, b, [S, u[1], tmp]); };
    r.n ^= 1; const zc = r.n ? T.z1 : T.z0, zo = r.n ? T.z0 : T.z1;
    g.run(enc, P.down, T.q4, [S, r.full]);
    g.dispatch(enc, P.bin, [T.q4, B.hist], Math.ceil(r.fw / 64), Math.ceil(r.fh / 64));
    g.run(enc, P.focus, T.foc, [r.full, T.q4]);
    blur(T.foc, T.tmp, T.foc2, B.b5);
    g.write(B.k, [dk, still ? 1 : 0, 0, 0]);
    g.run(enc, P.mom, [T.mom, zc], [S, r.F, T.q4, T.foc2, r.D[r.di], zo, r.st, B.k]);
    blur(T.mom, T.tmp, T.sm, B.bs); blur(T.mom, T.tmp16, T.lg, B.bl); blur(T.foc2, T.tmp16, T.sup, B.bl);
    g.dispatch(enc, P.mood, [B.hist, r.F, B.s, r.flow, r.st, T.mood, T.sm, T.lg, T.foc2, T.sup], 1);
    g.run(enc, P.coef, [T.co, T.cz], [S, T.sm, T.lg, T.sup, B.s]);
    g.run(enc, P.blur2, [T.tmp, T.tmp2], [S, B.b3[0], T.co, T.cz]); g.run(enc, P.blur2, [T.co2, T.cz2], [S, B.b3[1], T.tmp, T.tmp2]);
    // первая глубина: средние берём сразу, а сам эффект проявляется около секунды
    const first = !r.seen && dk > 0.5; if (first) r.seen = true;
    if (r.seen) r.fade = still ? 1 : Math.min(1, r.fade + dt);
    const gap = r.airN < 0; r.airN = 1;
    g.write(r.airU, [gap ? 1 : 0, Math.max(t, 0.3 * dk), first || (still && dk > 0.5) ? 1 : 0, dk]);
    g.dispatch(enc, P.air, [T.q4, r.F, r.air, T.air, r.st, r.airU, T.cz2, T.foc2, T.mood], 1);
    r.t = t;
  }

  // до главного прохода. Возвращает функцию краски (рисовать pre → mid) или null, если красить нечем
  // src: кадр <video> или, с late, готовая текстура («Пыль и царапины»)
  function encode(enc, s, src, late, newFrame) {
    const g = device();
    if (!g.P) {
      if (!g.wait) g.wait = pipes(g).then((p) => { g.P = p; kick(); }).catch((e) => console.warn('[vx] глубина: шейдеры', e));
      return null;
    }
    if (!R || R.s !== s || R.g !== g || R.vw !== s.vw || R.vh !== s.vh) make(s, g);
    const r = R, paused = s.video.paused, mt = s.video.currentTime;
    const fresh = newFrame || !r.have || (paused && mt !== r.mt);    // перемотка на паузе может прийти перерисовкой без нового кадра
    const jump = fresh && (!r.have || mt < r.mt - 0.001 || mt - r.mt > 0.6 || (paused && mt !== r.mt));
    const dt = paused ? 1 : jump ? 1 / 24 : s.fi / 1000;       // на стоп-кадре сглаживания сразу доезжают
    const cpuCut = fresh && (jump || r.lateCut); if (fresh) r.lateCut = false;
    const F = new Float32Array(40);
    F.set([0, 0, 0, 0, 0, 0, 1, 1, 0, 0, 1, 1, s.vw, s.vh, 1 / s.vw, 1 / s.vh, performance.now() / 1000 % 3600, dt, mt, 0, 1, cpuCut ? 1 : 0, 2, 0]); F[36] = paused ? 1 : 0;
    g.device.queue.writeBuffer(r.F, 0, F);
    if (!paused) { if (r.still) r.i = -1; r.still = r.done = false; } else if (jump) { r.still = r.done = r.got = false; r.i = -1; r.env = r.depthK = 0; }
    if (fresh) { motion(r, enc, src, late, jump); r.mt = mt; r.have = true; }
    let changed = false;
    if (paused && !r.done) { changed = standing(r, enc); }
    if (!paused && newFrame) moving(r, enc, dt, cpuCut, s.eased.includes('depthRare'));
    if (fresh || changed) maps(r, enc, dt, paused);
    r.rbNow = fresh ? r.rb.find((x) => !x.busy) : null;
    if (r.rbNow) enc.copyBufferToBuffer(r.st, 0, r.rbNow.b, 0, 128);
    r.cpuCut = cpuCut;
    // пока карты нового плана нет, остаётся общий вид по средним (depthK = 0: прошлая карта не участвует)
    if (!r.seen || xtBefore || !(PL.k * r.fade > 0)) return null;
    g.write(r.u, [PL.k * r.fade, 0, r.t, 0]);
    const T = r.T;
    return (e, pre, mid, cut) => g.run(e, g.P.paint, mid, [g.sampLin, pre, r.full, T.co2, T.cz2, T.foc2, T.mood, T.air, r.u, r.st, r.F], cut);
  }
  // после отправки кадра: ход камеры и склейку читаем на процессор; на паузе докручиваем, пока карта не посчитана
  function post() {
    const r = R;
    if (!r) return;
    if (r.s.video.paused && !r.done) kick();
    const x = r.rbNow, wasCut = r.cpuCut;
    if (!x) return;
    r.rbNow = null; x.busy = true;
    x.b.mapAsync(GPUMapMode.READ).then(() => {
      const a = new Float32Array(x.b.getMappedRange());
      r.camX = a[10]; r.camY = a[11]; r.corr = a[4]; r.corrOld = a[23]; r.diffOld = a[24];
      if (a[0] > 0.5 && !wasCut) r.lateCut = true;
      x.b.unmap(); x.busy = false;
    }).catch(() => { x.busy = false; });
  }

  const state = () => (R ? { k: PL.k, depthK: R.depthK, ok: R.ok, fade: R.fade, got: R.got, done: R.done, net: R.key, t: R.t } : { k: PL.k, none: true, missing, weights: !!weights });
  return {
    want, encode, post, free, save, del, stored, state,
    has: () => { if (!weights) missing = false; load(); },      // модель могла появиться (скачали, скачал «Удар»)
    ready: () => !!(R && R.seen && R.got),
    on: () => !!R,
  };
