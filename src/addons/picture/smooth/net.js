//! плавность: нейросети на пару кадров: RIFE 4.25 и лёгкая (RIFE-Next, без её файла RIFE поменьше)
  // ======================================================================
  // На каждую новую пару кадров очереди: вход сети из двух полных кадров → сеть при t = ½ → поток в A и в B, маска и сомнение в текстуры кадра B.
  // Сетка пары (поток, маска, сомнение) одна на все сети: ширина 768 (RIFE поменьше: 640). Там же видеокарта решает судьбу пары: движение,
  // повтор (сеть не считается) или склейка. Показ (FS_NET) берёт цвет из полных кадров и не знает, какая сеть считала.
  // Что пара движется, решается один раз, перед её первой промежуточной фазой: не успела, значит вся пара без движения.
  // Какая сеть: RIFE (дороже) для быстрого движения, RIFE-Next для остального и на все пары, когда не успеваем.
  // ======================================================================
  // key: под каким именем веса лежат в IndexedDB (models.js)
  const NETS = {
    rife: { name: 'RIFE', key: 'wgsl:rife425', img: 3, half: false, scales: [16, 8, 4, 2, 1], chans: [192, 128, 96, 64, 32] },
    next: { name: 'RIFE-Next', key: 'wgsl:rifenext', img: 1, half: true, scales: [32, 16, 8, 4], chans: [192, 128, 96, 64], lines: 480 },
  };
  const NET_SIZES = { full: [768, 768 * 432], low: [640, 640 * 360] };      // [ширина, площадь] не больше; low = RIFE поменьше
  // когда следующую пару считает RIFE поменьше: из 1000 точек сдвинулось больше чем на точку меньше NET_CALM; от NET_BUSY снова нет
  const NET_CALM = 40, NET_BUSY = 60;
  // когда считает RIFE-Next: точек, сдвинувшихся за пару дальше FAST точек основной сети, из 1000 меньше FAST_IN (назад от FAST_OUT),
  // и так NEXT_WAIT пар подряд: лишний раз взять RIFE лучше, чем метаться
  const FAST = 12, FAST_IN = 5, FAST_OUT = 15, NEXT_WAIT = 3;
  const NET = {
    status: 'idle',            // idle | loading | ready | none (нет весов) | error
    err: '', errKey: '', preparing: false, epoch: 0,
    net: null, pipeCache: new Map(), weights: {},
    fly: 0, doneAt: 0, end: 0, from: 0, ms: 0, jobs: 0, skipped: 0, late: 0, repeats: 0, cuts: 0,
  };

  // вертикальное и узкое видео ограничивает площадь, широкое ширина
  function netSize(pw, ph, low) {
    const [width, area] = NET_SIZES[low ? 'low' : 'full'];
    const k = Math.min(1, width / pw, Math.sqrt(area / (pw * ph)));
    // сторону чуть выше кратной 64 подрезаем до неё (не больше 6 %): иначе сеть считает почти пустую полосу дополнения
    const side = (n) => { const m = Math.floor(n / 64) * 64; return m && m >= n * 0.94 ? m : Math.max(8, Math.round(n)); };
    const W = side(pw * k), H = side(ph * k);
    return { W, H, PW: Math.ceil(W / 64) * 64, PH: Math.ceil(H / 64) * 64, N: Math.max(1, Math.ceil(pw / W / 2)) };
  }

  // вход RIFE-Next: кадр растянут так, что по короткой стороне не больше lines точек, стороны вверх до кратных 128
  function grayInput(pw, ph) {
    const side = Math.min(pw, ph), most = Math.min(NETS.next.lines, side);
    const fit = (n) => Math.ceil(Math.floor((2 * n * most + side) / (2 * side)) / 128) * 128;
    const GW = fit(pw), GH = fit(ph);
    return { GW, GH, GN: Math.max(1, Math.ceil(Math.max(pw / GW, ph / GH) / 1.5)) };
  }

  const netDrop = (net) => { for (const b of [...net.buffers, ...(net.light?.buffers || [])]) b.destroy(); };

  // веса из IndexedDB страницы (скачивает models.js) в буфер видеокарты; null = файла нет
  function netWeights(arch, f16) {
    let job = NET.weights[arch.name];
    if (job?.f16 !== f16) {
      job?.buf?.destroy();
      job = NET.weights[arch.name] = { f16, buf: null };
      job.done = netLoad(arch, f16, () => NET.weights[arch.name] !== job).then((buf) => (job.buf = buf));
    }
    return job.done;
  }

  async function netLoad(arch, f16, stale) {
    const m = (await STORE.list()).find((x) => x.key.startsWith(arch.key));
    if (!m) return null;
    const need = RIFE.layers(arch).vec4 * 8, raw = await STORE.get(m.key);
    if (stale()) return null;
    if (!raw || raw.byteLength !== need) throw new Error(`файл весов «${m.key.slice(5)}» не подходит: ${raw ? raw.byteLength : 0} байт, нужно ${need}`);
    let data = new Uint16Array(raw);
    if (!f16) {
      const lut = new Float32Array(65536), h = data;
      for (let i = 0; i < 65536; i++) lut[i] = h2f(i);
      data = new Float32Array(h.length);
      for (let i = 0; i < h.length; i++) data[i] = lut[h[i]];
    }
    const buf = gpu.device.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    gpu.device.queue.writeBuffer(buf, 0, data);
    return buf;
  }

  // сеть и проходы вокруг неё под один размер пары
  async function netBuild(arch, size, wbuf, f16) {
    const dev = gpu.device, U = GPUBufferUsage, gray = arch.img === 1;      // свой яркостный вход другого размера
    const rife = await RIFE.create(dev, { f16, wbuf, arch, PW: gray ? size.GW : size.PW, PH: gray ? size.GH : size.PH, out: gray ? size : null, pipeCache: NET.pipeCache });
    const module = dev.createShaderModule({ code: netPairSrc(size, f16) });
    const inputs = gray ? ['grays', 'input'] : ['input'];
    const after = ['warped', 'cells', 'doubt', 'widen', 'spread', 'output', 'hist', 'decide'];
    const names = [...inputs, 'diff', 'gate', ...after];
    const [fix, ...made] = await Promise.all([fixPipes(dev), ...names.map((entryPoint) => dev.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint } }))]);
    const buf = (bytes, usage) => { const b = dev.createBuffer({ size: bytes, usage }); rife.buffers.push(b); return b; };
    const over = [Math.ceil(size.W / 8), Math.ceil(size.H / 8), 1];      // группы на кадр пары, они же блоки сомнения
    const perCell = [Math.ceil(over[0] / 8), Math.ceil(over[1] / 8), 1];
    const grids = new Uint32Array([...rife.jobs.map((j) => j.grid), over, over, perCell, perCell, perCell, over, over, [1, 1, 1]].flat());      // что идёт после решения о повторе
    const net = {
      ...size, after, jobs: rife.jobs, flw: rife.B.flw, mf: rife.B.mf, buffers: rife.buffers, over, fix,
      img: gray ? buf(2 * size.PW * size.PH * (f16 ? 8 : 16), U.STORAGE) : rife.B.img,      // цветные кадры пары: разница, расхождение
      gray: gray ? rife.B.img : null,
      lines: gray ? size.GH : size.H,      // высота картинки, которую видит сеть (для уточнения потока)
      label: arch.name + ' ' + (arch.lines || size.W),      // так сеть называется зрителю
      light: null,
      pipes: Object.fromEntries(names.map((n, i) => [n, made[i]])),
      acc: buf(259 * 4, U.STORAGE | U.COPY_DST),
      err: buf(size.W * size.H * 4, U.STORAGE),
      cell: buf(over[0] * over[1] * 16, U.STORAGE),      // четыре слоя по блокам
      grids: buf(grids.byteLength, U.STORAGE | U.COPY_DST),
      ind: buf(grids.byteLength, U.STORAGE | U.INDIRECT),
    };
    dev.queue.writeBuffer(net.grids, 0, grids);
    net.raw = dev.createTexture({ size: [size.W, size.H], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.STORAGE_BINDING });      // поток сети до уточнения
    rife.buffers.push(net.raw);
    return net;
  }

  // сборка с проверкой видеокарты: негодная сеть не остаётся
  async function netChecked(arch, size, wbuf, f16) {
    const dev = gpu.device;
    dev.pushErrorScope('validation');
    let net = null, fail = null;
    try { net = await netBuild(arch, size, wbuf, f16); } catch (e) { fail = e; }
    const invalid = await dev.popErrorScope().catch(() => null);
    fail ||= invalid && new Error(invalid.message);
    if (!fail) return net;
    if (net) netDrop(net);
    throw fail;
  }

  // основная сеть, следом лёгкая: RIFE-Next, а без неё RIFE поменьше (null, если он не меньше основной). Пока лёгкой нет, все пары считает основная
  async function netPrepare(size, low, gray, key) {
    NET.preparing = true; NET.status = 'loading'; NET.err = '';
    const epoch = NET.epoch, stale = () => epoch !== NET.epoch, f16 = !!gpu.f16;
    frcSyncUi();
    let net = null, fail = null, wbuf = null;
    try {
      wbuf = await netWeights(NETS.rife, f16);
      if (wbuf && !stale()) net = await netChecked(NETS.rife, { ...size, fast: FAST }, wbuf, f16);
    } catch (e) { fail = e; }
    if (stale()) { NET.preparing = false; if (net) netDrop(net); return; }
    if (fail) {
      NET.status = 'error'; NET.err = String(fail.message || fail).slice(0, 300); NET.errKey = key;
      console.error('[vx] нейросеть плавности:', fail);
    } else if (net) {
      if (NET.net) netDrop(NET.net);
      NET.net = { ...net, key }; NET.status = 'ready';
    } else NET.status = 'none';
    frcSyncUi();
    kick();
    if (net) {
      let light = null;
      try {
        const next = await netWeights(NETS.next, f16);
        if (next && !stale()) light = await netChecked(NETS.next, { ...size, ...gray, fast: FAST }, next, f16);
      } catch (e) { console.warn('[vx] лёгкая нейросеть плавности:', e); }
      try {
        if (!light && low && !stale()) light = await netChecked(NETS.rife, { ...low, ref: size.W, fast: FAST }, wbuf, f16);
      } catch (e) { console.warn('[vx] меньшая нейросеть плавности:', e); }
      if (light) { if (stale()) netDrop(light); else NET.net.light = light; }
    }
    NET.preparing = false;
  }

  // есть ли чем считать. Нужный размер строится в стороне: пока он не готов, работает прежний. До первого кадра размер берётся у видео
  function netReady(s) {
    const w = s.pw || s.video.videoWidth, h = s.ph || s.video.videoHeight;
    if (Math.min(w, h) < 64) return false;      // размера ещё нет или это заглушка в несколько точек
    const size = netSize(w, h), gray = grayInput(w, h), key = [size.W, size.H, size.N, gray.GW, gray.GH, gray.GN, !!gpu.f16].join();
    if (NET.net?.key !== key && !NET.preparing && NET.status !== 'none' && !(NET.status === 'error' && NET.errKey === key)) {
      const low = netSize(w, h, true);
      netPrepare(size, low.W * low.H < size.W * size.H ? low : null, gray, key);
    }
    return !!NET.net;
  }

  // всё нужное сети заранее, до пуска: веса, а с известным размером видео вся сборка
  function netWarm() {
    if (!st || st.dead || !gpu || !S.on || !frcRuns(st)) return;
    frcInit();
    for (const arch of Object.values(NETS)) netWeights(arch, !!gpu.f16).catch(() => {});      // о негодном файле скажет сборка
    netReady(st);
  }

  // пара кадров очереди a → b (e = запись пары): отдельной отправкой после кадра, чтобы метки цепочки не считали сеть
  function netRun(s, e, a, b) {
    const fr = s.frc, r = fr.res, A = r.slot[a], B = r.slot[b], { device, sampler } = gpu;
    const net = r.net.light && (fr.netLow || fr.calm) ? r.net.light : r.net;
    // NET.end: когда видеокарта разберёт очередь. Пока она свободна, пара идёт всегда; в очередь (до 3 пар) только та, что успеет к показу (e.due)
    const end = Math.max(performance.now(), NET.end) + NET.ms;
    if (NET.fly && (NET.fly >= 3 || end > e.due)) { NET.skipped++; e.gate = 0; return; }
    const [flow, mask] = frcSlotNet(B, net);
    e.net = net.label; e.low = fr.netLow && net !== r.net && !net.gray;      // для «Отладки»: чем считали
    const fine = !fr.soft;      // под нагрузкой поток не уточняется, как и выборка в показе
    const res = [sampler, A.R.createView(), B.R.createView(), { buffer: net.img }, { buffer: net.acc }, { buffer: net.grids }, { buffer: net.ind },
      { buffer: net.flw }, { buffer: net.mf }, (fine ? net.raw : flow).createView(), mask.createView(), { buffer: net.err }, { buffer: B.st }, { buffer: net.cell },
      net.gray && { buffer: net.gray }];
    const uses = { grays: [0, 1, 2, 14], input: [0, 1, 2, 3], diff: [3, 4], gate: [4, 5, 6, 12], warped: [3, 7, 11], cells: [8, 11, 13], doubt: [13], widen: [13], spread: [13], output: [7, 8, 9, 10, 13], hist: [4, 7, 11], decide: [4, 12] };
    const job = (name, grid) => ({ pipe: net.pipes[name], grid, bg: device.createBindGroup({ layout: net.pipes[name].getBindGroupLayout(0), entries: uses[name].map((binding) => ({ binding, resource: res[binding] })) }) });
    const enc = device.createCommandEncoder();
    enc.clearBuffer(net.acc);
    const ps = enc.beginComputePass();
    const set = (j) => { ps.setPipeline(j.pipe); ps.setBindGroup(0, j.bg); };
    const first = [job('input', [net.PW / 8, net.PH / 8]), job('diff', net.over), job('gate', [1])];
    if (net.gray) first.unshift(job('grays', [net.GW / 8, net.GH / 8]));
    for (const j of first) { set(j); ps.dispatchWorkgroups(...j.grid); }
    [...net.jobs, ...net.after.map((name) => job(name))].forEach((j, i) => { set(j); ps.dispatchWorkgroupsIndirect(net.ind, i * 12); });
    if (fine) fixPass(ps, device, sampler, net.fix, r.fix, { a: A.R, b: B.R, raw: net.raw, flow, mask, verdict: { buffer: B.st }, netH: net.lines });
    ps.end();
    const read = !B.rbBusy;
    if (read) enc.copyBufferToBuffer(B.st, 0, B.rb, 0, 16);
    const t0 = performance.now();
    device.queue.submit([enc.finish()]);
    NET.fly++; NET.end = end;
    device.queue.onSubmittedWorkDone().then(() => {
      const now = performance.now(), ms = now - Math.max(t0, NET.doneAt);      // без ожидания предыдущей пары
      NET.doneAt = now; NET.fly--; NET.jobs++;
      NET.end = now + NET.fly * NET.ms;      // оценка заново от того, что сделано на деле
      if (t0 >= NET.from) NET.ms = NET.ms ? NET.ms * 0.8 + ms * 0.2 : ms;      // пары, отправленные до смены ступени, не в счёт
      if (B.net?.[0] === flow) e.ready = true;        // пока считали, размер сети мог смениться
    }).catch(() => { NET.fly--; });
    if (!read) return;
    B.rbBusy = true;
    B.rb.mapAsync(GPUMapMode.READ).then(() => {                                // только для счётчика и панели: показ читает решение на видеокарте
      const [kind, , fast, moved] = new Uint32Array(B.rb.getMappedRange());
      B.rb.unmap();
      B.rbBusy = false;
      e.gate = kind ? 0 : 1;
      e.kind = kind;
      if (kind === 1) NET.repeats++; else if (kind === 2) NET.cuts++;
      // пара из очереди до перемотки уже ничего не говорит
      if (kind !== 1 && fr.q.includes(e)) netPick(fr, !kind, fast, moved);
    }).catch(() => { B.rbBusy = false; });
  }

  // чем считать следующую пару, по движению этой; после склейки (seen = false) основной
  function netPick(fr, seen, fast, moved) {
    if (!NET.net?.light?.gray) { fr.calm = seen && moved < (fr.calm ? NET_BUSY : NET_CALM); return; }
    fr.slow = seen && fast < (fr.calm ? FAST_OUT : FAST_IN) ? (fr.slow || 0) + 1 : 0;
    fr.calm = fr.slow > 0 && (fr.calm || fr.slow >= NEXT_WAIT);
  }

  // почему сеть пока не считает
  const netState = () => (NET.status === 'none' ? 'Нейросеть не скачана' : NET.status === 'error' ? 'Нейросеть не запустилась' : 'Сеть строится');

  function netStatLines(fr) {
    if (!fr.netOn) {
      if (NET.status === 'none') return ['Нейросеть не скачана (кнопка «Скачать» в «Плавности»): плавность не работает'];
      if (NET.status === 'error') return ['Нейросеть: ошибка ' + NET.err + ' (плавность не работает)'];
      return [NET.status === 'loading' ? 'Нейросеть: строю…' : 'Нейросеть: ждём кадры…'];
    }
    const n = NET.net;
    return [`сеть ${n.label}${n.light ? ' и ' + n.light.label : ''}, ${NET.ms.toFixed(0)} мс на пару${gpu.f16 ? '' : ' (без f16)'}`,
      `пар ${NET.jobs} · повторов ${NET.repeats} · склеек ${NET.cuts} · без движения (не успели) ${NET.late + NET.skipped}`];
  }

  // «Плавность» убрали или модель в хранилище сменилась: буферы сети и веса освобождаем, при нужде загрузятся из IndexedDB заново
  function netStop() {
    NET.epoch++;
    if (NET.net) netDrop(NET.net);
    for (const job of Object.values(NET.weights)) job.buf?.destroy();
    Object.assign(NET, { net: null, weights: {}, status: 'idle', err: '', errKey: '' });
  }
