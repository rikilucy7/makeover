//! «С нейросетью», уровень 6: RIFE 4.25 на весь уменьшенный кадр, один прогон на пару
  // ======================================================================
  // На каждую новую пару кадров очереди: вход сети из двух полных кадров (ширина 768) → RIFE при t = ½ → поток в A и в B и маска в текстуры
  // кадра B. Там же видеокарта решает судьбу пары: движение, повтор (сеть не считается) или склейка. Показ (FS_NET) берёт цвет из полных кадров.
  // Что пара движется, решается один раз, перед её первой промежуточной фазой: не успела, значит вся пара без движения.
  // ======================================================================
  const NET_LAYOUT = {"layers":{"h0":{"cin4":1,"cout4":4,"w":0,"b":144,"a":148},"h1":{"cin4":4,"cout4":4,"w":152,"b":728,"a":732},"h2":{"cin4":4,"cout4":4,"w":736,"b":1312,"a":1316},"h3":{"cin4":4,"cout4":1,"w":1320,"b":1576,"a":1577},"b0a":{"cin4":4,"cout4":24,"w":1578,"b":5034,"a":5058},"b0b":{"cin4":24,"cout4":48,"w":5082,"b":46554,"a":46602},"b0r0":{"cin4":48,"cout4":48,"w":46650,"b":129594,"a":129642},"b0r1":{"cin4":48,"cout4":48,"w":129690,"b":212634,"a":212682},"b0r2":{"cin4":48,"cout4":48,"w":212730,"b":295674,"a":295722},"b0r3":{"cin4":48,"cout4":48,"w":295770,"b":378714,"a":378762},"b0r4":{"cin4":48,"cout4":48,"w":378810,"b":461754,"a":461802},"b0r5":{"cin4":48,"cout4":48,"w":461850,"b":544794,"a":544842},"b0r6":{"cin4":48,"cout4":48,"w":544890,"b":627834,"a":627882},"b0r7":{"cin4":48,"cout4":48,"w":627930,"b":710874,"a":710922},"b0t":{"cin4":48,"cout4":13,"w":710970,"b":750906,"a":750919},"b1a":{"cin4":7,"cout4":16,"w":750932,"b":754964,"a":754980},"b1b":{"cin4":16,"cout4":32,"w":754996,"b":773428,"a":773460},"b1r0":{"cin4":32,"cout4":32,"w":773492,"b":810356,"a":810388},"b1r1":{"cin4":32,"cout4":32,"w":810420,"b":847284,"a":847316},"b1r2":{"cin4":32,"cout4":32,"w":847348,"b":884212,"a":884244},"b1r3":{"cin4":32,"cout4":32,"w":884276,"b":921140,"a":921172},"b1r4":{"cin4":32,"cout4":32,"w":921204,"b":958068,"a":958100},"b1r5":{"cin4":32,"cout4":32,"w":958132,"b":994996,"a":995028},"b1r6":{"cin4":32,"cout4":32,"w":995060,"b":1031924,"a":1031956},"b1r7":{"cin4":32,"cout4":32,"w":1031988,"b":1068852,"a":1068884},"b1t":{"cin4":32,"cout4":13,"w":1068916,"b":1095540,"a":1095553},"b2a":{"cin4":7,"cout4":12,"w":1095566,"b":1098590,"a":1098602},"b2b":{"cin4":12,"cout4":24,"w":1098614,"b":1108982,"a":1109006},"b2r0":{"cin4":24,"cout4":24,"w":1109030,"b":1129766,"a":1129790},"b2r1":{"cin4":24,"cout4":24,"w":1129814,"b":1150550,"a":1150574},"b2r2":{"cin4":24,"cout4":24,"w":1150598,"b":1171334,"a":1171358},"b2r3":{"cin4":24,"cout4":24,"w":1171382,"b":1192118,"a":1192142},"b2r4":{"cin4":24,"cout4":24,"w":1192166,"b":1212902,"a":1212926},"b2r5":{"cin4":24,"cout4":24,"w":1212950,"b":1233686,"a":1233710},"b2r6":{"cin4":24,"cout4":24,"w":1233734,"b":1254470,"a":1254494},"b2r7":{"cin4":24,"cout4":24,"w":1254518,"b":1275254,"a":1275278},"b2t":{"cin4":24,"cout4":13,"w":1275302,"b":1295270,"a":1295283},"b3a":{"cin4":7,"cout4":8,"w":1295296,"b":1297312,"a":1297320},"b3b":{"cin4":8,"cout4":16,"w":1297328,"b":1301936,"a":1301952},"b3r0":{"cin4":16,"cout4":16,"w":1301968,"b":1311184,"a":1311200},"b3r1":{"cin4":16,"cout4":16,"w":1311216,"b":1320432,"a":1320448},"b3r2":{"cin4":16,"cout4":16,"w":1320464,"b":1329680,"a":1329696},"b3r3":{"cin4":16,"cout4":16,"w":1329712,"b":1338928,"a":1338944},"b3r4":{"cin4":16,"cout4":16,"w":1338960,"b":1348176,"a":1348192},"b3r5":{"cin4":16,"cout4":16,"w":1348208,"b":1357424,"a":1357440},"b3r6":{"cin4":16,"cout4":16,"w":1357456,"b":1366672,"a":1366688},"b3r7":{"cin4":16,"cout4":16,"w":1366704,"b":1375920,"a":1375936},"b3t":{"cin4":16,"cout4":13,"w":1375952,"b":1389264,"a":1389277},"b4a":{"cin4":7,"cout4":4,"w":1389290,"b":1390298,"a":1390302},"b4b":{"cin4":4,"cout4":8,"w":1390306,"b":1391458,"a":1391466},"b4r0":{"cin4":8,"cout4":8,"w":1391474,"b":1393778,"a":1393786},"b4r1":{"cin4":8,"cout4":8,"w":1393794,"b":1396098,"a":1396106},"b4r2":{"cin4":8,"cout4":8,"w":1396114,"b":1398418,"a":1398426},"b4r3":{"cin4":8,"cout4":8,"w":1398434,"b":1400738,"a":1400746},"b4r4":{"cin4":8,"cout4":8,"w":1400754,"b":1403058,"a":1403066},"b4r5":{"cin4":8,"cout4":8,"w":1403074,"b":1405378,"a":1405386},"b4r6":{"cin4":8,"cout4":8,"w":1405394,"b":1407698,"a":1407706},"b4r7":{"cin4":8,"cout4":8,"w":1407714,"b":1410018,"a":1410026},"b4t":{"cin4":8,"cout4":13,"w":1410034,"b":1416690,"a":1416703}},"vec4":1416716};
  const NET_SIZES = { full: [768, 768 * 432], low: [640, 640 * 360] };      // [ширина, площадь] не больше; low = облегчение
  const NET = {
    status: 'idle',            // idle | loading | ready | none (нет весов) | error
    err: '', errKey: '', preparing: false, epoch: 0,
    net: null, pipeCache: new Map(), wbuf: null, wbufF16: false,
    fly: 0, doneAt: 0, from: 0, ms: 0, jobs: 0, skipped: 0, late: 0, repeats: 0, cuts: 0,
  };

  // вертикальное и узкое видео ограничивает площадь, широкое ширина
  function netSize(pw, ph, low) {
    const [width, area] = NET_SIZES[low ? 'low' : 'full'];
    const k = Math.min(1, width / pw, Math.sqrt(area / (pw * ph)));
    const W = Math.max(8, Math.round(pw * k)), H = Math.max(8, Math.round(ph * k));
    return { W, H, PW: Math.ceil(W / 64) * 64, PH: Math.ceil(H / 64) * 64, N: Math.max(1, Math.ceil(pw / W / 2)) };
  }

  const netDrop = (net) => { for (const b of net.buffers) b.destroy(); };

  // веса: файл rife425_wgsl_f16.bin (export_rife.py), лежит в IndexedDB страницы под ключом «wgsl:имя»
  async function netWeights(f16, stale) {
    if (NET.wbuf && NET.wbufF16 === f16) return;
    const m = (await STORE.list()).find((x) => x.key.startsWith('wgsl:'));
    if (!m) return;
    const need = NET_LAYOUT.vec4 * 8, raw = await STORE.get(m.key);
    if (stale()) return;
    if (!raw || raw.byteLength !== need) throw new Error(`файл весов «${m.key.slice(5)}» не подходит: ${raw ? raw.byteLength : 0} байт, нужно ${need} (rife425_wgsl_f16.bin)`);
    let data = new Uint16Array(raw);
    if (!f16) {
      const lut = new Float32Array(65536), h = data;
      for (let i = 0; i < 65536; i++) lut[i] = h2f(i);
      data = new Float32Array(h.length);
      for (let i = 0; i < h.length; i++) data[i] = lut[h[i]];
    }
    NET.wbuf?.destroy();
    NET.wbuf = gpu.device.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    gpu.device.queue.writeBuffer(NET.wbuf, 0, data);
    NET.wbufF16 = f16;
  }

  // сеть и проходы вокруг неё под один размер
  async function netBuild(size, f16) {
    const dev = gpu.device, U = GPUBufferUsage;
    const rife = await RIFE.create(dev, { f16, wbuf: NET.wbuf, layout: NET_LAYOUT, PW: size.PW, PH: size.PH, pipeCache: NET.pipeCache });
    const module = dev.createShaderModule({ code: netPairSrc(size, f16) });
    const names = ['input', 'diff', 'gate', 'output', 'warped', 'hist', 'decide'];
    const made = await Promise.all(names.map((entryPoint) => dev.createComputePipelineAsync({ layout: 'auto', compute: { module, entryPoint } })));
    const buf = (bytes, usage) => { const b = dev.createBuffer({ size: bytes, usage }); rife.buffers.push(b); return b; };
    const over = [Math.ceil(size.W / 8), Math.ceil(size.H / 8), 1];
    const grids = new Uint32Array([...rife.jobs.map((j) => j.grid), over, over, over, [1, 1, 1]].flat());      // что идёт после решения о повторе
    const net = {
      ...size, jobs: rife.jobs, img: rife.B.img, flw: rife.B.flw, mf: rife.B.mf, buffers: rife.buffers, over,
      pipes: Object.fromEntries(names.map((n, i) => [n, made[i]])),
      acc: buf(257 * 4, U.STORAGE | U.COPY_DST),
      err: buf(size.W * size.H * 4, U.STORAGE),
      grids: buf(grids.byteLength, U.STORAGE | U.COPY_DST),
      ind: buf(grids.byteLength, U.STORAGE | U.INDIRECT),
    };
    dev.queue.writeBuffer(net.grids, 0, grids);
    return net;
  }

  async function netPrepare(size, key) {
    NET.preparing = true; NET.status = 'loading'; NET.err = '';
    const epoch = NET.epoch, stale = () => epoch !== NET.epoch, dev = gpu.device, f16 = !!gpu.f16;
    frcSyncUi();
    dev.pushErrorScope('validation');
    let net = null, fail = null;
    try {
      await netWeights(f16, stale);
      if (NET.wbuf && !stale()) net = await netBuild(size, f16);
    } catch (e) { fail = e; }
    const invalid = await dev.popErrorScope().catch(() => null);
    NET.preparing = false;
    fail ||= invalid && new Error(invalid.message);
    if (stale()) { if (net) netDrop(net); return; }
    if (fail) {
      if (net) netDrop(net);
      NET.status = 'error'; NET.err = String(fail.message || fail).slice(0, 300); NET.errKey = key;
      console.error('[vx] нейросеть плавности:', fail);
    } else if (net) {
      if (NET.net) netDrop(NET.net);
      NET.net = { ...net, key }; NET.status = 'ready';
    } else NET.status = 'none';
    frcSyncUi();
    kick();
  }

  // есть ли чем считать. Нужный размер строится в стороне: пока он не готов, работает прежний
  function netReady(s) {
    const size = netSize(s.pw, s.ph, s.frc.netLow), key = [size.W, size.H, size.N, !!gpu.f16].join();
    if (NET.net?.key !== key && !NET.preparing && NET.status !== 'none' && !(NET.status === 'error' && NET.errKey === key)) netPrepare(size, key);
    return !!NET.net;
  }

  // пара кадров очереди a → b (e = запись пары): отдельной отправкой после кадра, чтобы метки цепочки не считали сеть
  function netRun(s, e, a, b) {
    const fr = s.frc, r = fr.res, net = r.net, A = r.slot[a], B = r.slot[b], { device, sampler } = gpu;
    if (NET.fly >= (NET.ms > 0.85 * s.fi ? 1 : 2)) { NET.skipped++; e.gate = 0; return; }      // вторая пара в очередь, только пока сеть укладывается
    const res = [sampler, A.R.createView(), B.R.createView(), { buffer: net.img }, { buffer: net.acc }, { buffer: net.grids }, { buffer: net.ind },
      { buffer: net.flw }, { buffer: net.mf }, B.F.createView(), B.M.createView(), { buffer: net.err }, { buffer: B.st }];
    const uses = { input: [0, 1, 2, 3], diff: [3, 4], gate: [4, 5, 6, 12], output: [7, 8, 9, 10], warped: [3, 7, 11], hist: [4, 11], decide: [4, 12] };
    const job = (name, grid) => ({ pipe: net.pipes[name], grid, bg: device.createBindGroup({ layout: net.pipes[name].getBindGroupLayout(0), entries: uses[name].map((binding) => ({ binding, resource: res[binding] })) }) });
    const enc = device.createCommandEncoder();
    enc.clearBuffer(net.acc);
    const ps = enc.beginComputePass();
    const set = (j) => { ps.setPipeline(j.pipe); ps.setBindGroup(0, j.bg); };
    for (const j of [job('input', [net.PW / 8, net.PH / 8]), job('diff', net.over), job('gate', [1])]) { set(j); ps.dispatchWorkgroups(...j.grid); }
    [...net.jobs, job('output'), job('warped'), job('hist'), job('decide')].forEach((j, i) => { set(j); ps.dispatchWorkgroupsIndirect(net.ind, i * 12); });
    ps.end();
    const read = !B.rbBusy;
    if (read) enc.copyBufferToBuffer(B.st, 0, B.rb, 0, 16);
    const t0 = performance.now();
    device.queue.submit([enc.finish()]);
    NET.fly++;
    device.queue.onSubmittedWorkDone().then(() => {
      const now = performance.now(), ms = now - Math.max(t0, NET.doneAt);      // без ожидания предыдущей пары
      NET.doneAt = now; NET.fly--; NET.jobs++;
      if (t0 >= NET.from) NET.ms = NET.ms ? NET.ms * 0.8 + ms * 0.2 : ms;      // пары, отправленные до смены ступени, не в счёт
      e.ready = true;
    }).catch(() => { NET.fly--; });
    if (!read) return;
    B.rbBusy = true;
    B.rb.mapAsync(GPUMapMode.READ).then(() => {                                // только для счётчика и панели: показ читает решение на видеокарте
      const kind = new Uint32Array(B.rb.getMappedRange())[0];
      B.rb.unmap();
      B.rbBusy = false;
      e.gate = kind ? 0 : 1;
      if (kind === 1) NET.repeats++; else if (kind === 2) NET.cuts++;
    }).catch(() => { B.rbBusy = false; });
  }

  function netStatLines(fr) {
    if (!fr.netOn) {
      if (NET.status === 'none') return ['Нейросеть не скачана (кнопка «Скачать» в «Плавности»): пока без неё'];
      if (NET.status === 'error') return ['Нейросеть: ошибка ' + NET.err + ' (пока без неё)'];
      return [NET.status === 'loading' ? 'Нейросеть: строю…' : 'Нейросеть: ждём кадры…'];
    }
    const n = NET.net;
    return [`сеть ${n.W}×${n.H}, ${NET.ms.toFixed(0)} мс на пару${gpu.f16 ? '' : ' (без f16)'}`,
      `пар ${NET.jobs} · повторов ${NET.repeats} · склеек ${NET.cuts} · без движения (не успели) ${NET.late + NET.skipped}`];
  }

  // «Плавность» убрали или модель в хранилище сменилась: буферы сети и веса освобождаем, при нужде загрузятся из IndexedDB заново
  function netStop() {
    NET.epoch++;
    if (NET.net) netDrop(NET.net);
    NET.wbuf?.destroy();
    Object.assign(NET, { net: null, wbuf: null, status: 'idle', err: '', errKey: '' });
  }
