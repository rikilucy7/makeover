//! «Экстра»: ручки и стили поверх ручных настроек или «Авто»: параметры, шейдеры и ресурсы
  const XT_WGSL = /* wgsl */ `
/*@include shaders/picture/extra.wgsl*/
/*@include shaders/picture/style.wgsl*/`;
  const XT_STAT = /* wgsl */ `
/*@include shaders/picture/xt-stat.wgsl*/`;
  const XT_DOWN = /* wgsl */ `
/*@include shaders/picture/xt-down.wgsl*/`;
  const XT_BLUR = /* wgsl */ `
/*@include shaders/picture/xt-blur.wgsl*/`;
  const XT_GRAIN = /* wgsl */ `
/*@include shaders/picture/xt-grain.wgsl*/`;

  // стили: styles-data.js; «Было» (пока держат кнопку) = кадр без «Экстра», ничего не сохраняется
  let xtBefore = false;
  /*@include styles-data.js*/

  // готовые наборы: ставят только ключи «Экстра»
  const XT_KEYS = ['eWin', 'ePlans', 'eEye', 'eHdr', 'eDense', 'eApart', 'eTone', 'eGrab', 'eStyle', 'eStyleK'];
  const XT_PRESETS = [
    ['Кино', { ePlans: 50, eEye: 35, eStyle: 1, eStyleK: 60 }],
    ['Старый рип', { eEye: 25, eHdr: 35, eDense: 35, eApart: 50 }],
    ['Ночь', { eEye: 30, eHdr: 45, eApart: 30 }],
    ['Максимум', { ePlans: 90, eEye: 60, eHdr: 70, eDense: 60, eApart: 60 }],
  ];
  // сколько просит «Глубина» (depth/): 0..1
  const xtPlans = () => (S.on && S.eOn ? S.ePlans / 100 : 0);
  // «Авто» ставит и ручки «Экстра»: действует большее из своей ручки и подобранного
  const XT_AUTO = [['eEye', 'глаз'], ['eHdr', 'hdr'], ['eDense', 'плотность'], ['eApart', 'цвет врозь']];
  const PILOT_LOOK = [0, 0.65, 1.3];                     // Чисто, Кино, Дерзко: сколько от смеси стилей
  const xtAutoOn = () => !!(S.pilot && S.eOn);
  const xtAutoV = (key) => (xtAutoOn() && pilotOn(key) && st && st.pilotMem ? st.pilotMem.cur[key] * S.pilotK / 100 * (S.pilotLook === 2 ? 1.3 : 1) : 0);
  // смесь стилей и добавки сцены; null при «Чисто» и «Вручную». Свой стиль человека главнее: тогда без смеси стилей
  function xtMix() {
    const F = xtAutoOn() && S.pilotLook && st && st.pilotMem && st.pilotMem.F;
    return F ? PILOT.mix(F, S.pilotOff, XT_STYLES[S.eStyle] && S.eStyleK > 0) : null;
  }

  // дополняет итоговые параметры шейдера; на нулях возвращает их как есть
  function extraParams(P) {
    P.xt = null;
    if (!S.eOn || xtBefore) return P;
    const m = xtMix(), mk = m ? PILOT_LOOK[S.pilotLook] * S.pilotK / 100 : 0;
    // смесь «Авто» действует, пока стиль не выбран руками (xtStyleNow)
    if (st && xtHover === null) {
      st.xtMix = mk ? Object.entries(m.w).filter(([, w]) => w > 0.01).map(([n, w]) => [XT_STYLES.findIndex((x) => x && x.name === n), w]) : null;
      st.xtMixK = mk;
    }
    const { s, k } = xtStyleNow();
    const of = (name, own = 0) => Math.max(own, (s[name] || 0) * k) / 100;
    const add = (name, key = name) => (m && pilotOn(key) ? Math.min(100, m[name] * mk) / 100 : 0);      // доля 0..1 из смеси
    const tint = (name, key) => [0, 1].map((i) => (s[name] || [0, 0])[i] * k + (m && pilotOn(key) ? m[name][i] * mk : 0));
    // при «Авто» свои ручки тоже смотрят на сцену: ночью HDR из кадра слабее, в ч/б и сепии цвет не трогаем (выключенный параметр — ровно ручной)
    const q = xtAutoOn() && st && st.pilot, dim = q && pilotOn('eHdr') ? 1 - 0.4 * q.night : 1;
    const colour = (key) => (q && pilotOn(key) ? (1 - q.bw) * (1 - q.mono) : 1);
    const eye = Math.min(1, Math.max(of('eye', S.eEye), xtAutoV('eEye') / 100 + 0.5 * add('eye', 'eEye')));
    const hdr = Math.min(1, Math.max(S.eHdr * dim, xtAutoV('eHdr')) / 100);
    // связи «ручка → ручка»: одно и то же дважды не усиливаем
    P.detail *= 1 - 0.5 * eye;
    P.vibr *= 1 - 0.5 * eye;
    P.bcontrast *= 1 - 0.5 * eye;
    P.shadowK *= 1 - 0.7 * hdr;                                   // «Тени» и «HDR из кадра» поднимают одно и то же
    if (DEPTH.ready()) P.coarse *= 1 - 0.6 * xtPlans();           // «Глубина» уже даёт объём

    const near = st && st.eased.includes('xt');                   // не успеваем: без кадра 240 px («Цвет врозь» и халация)
    const grab = S.eGrabC ? S.eGrab / 100 * colour('toneS') : 0;
    const x = {
      dense: Math.min(1, Math.max(of('dense', S.eDense * colour('eDense')), xtAutoV('eDense') / 100 + add('dense', 'eDense'))),
      sep: near ? 0 : Math.min(1, Math.max(of('sep', S.eApart * colour('eApart')), xtAutoV('eApart') / 100 + add('sep', 'eApart'))),
      hal: near ? 0 : Math.max(of('hal'), add('hal')),
      film: Math.max(of('film'), add('film')), clean: Math.max(of('clean'), add('clean')), nature: Math.max(of('nature'), add('nature')),
      grain: Math.max(of('grain'), add('grain')) * 0.055,
      con: (s.con || 0) * k + (m && pilotOn('con') ? m.con * mk : 0), sat: (s.sat || 0) * k + (m && pilotOn('sat') ? m.sat * mk : 0),
      bw: (s.bw || 0) * Math.min(1, 1.4 * k), fade: (s.fade || 0) * k,
    };
    const tS = tint('tS', 'toneS'), tL = tint('tL', 'toneL');
    const tone2 = S.eTone / 100;
    const calm = add('calm'), guard = xtAutoOn() && [...PILOT.KEYS, ...PILOT.XKEYS].some(pilotOn);
    if (st && xtHover === null) Object.assign(st.now || (st.now = {}), { eEye: eye * 100, eHdr: hdr * 100, eDense: x.dense * 100, eApart: x.sep * 100, film: x.film * 100, clean: x.clean * 100,
      con: x.con * 100, nature: x.nature * 100, sat: x.sat * 100, toneS: Math.hypot(...tS) * 1000, toneL: Math.hypot(...tL) * 1000, hal: x.hal * 100, grain: x.grain / 0.055 * 100, calm: calm * 100 });
    const mixed = !!m && (calm > 0 || [x.film, x.clean, x.nature, x.hal, x.grain, x.con, x.sat, ...tS, ...tL].some((v) => v !== 0));
    if (!(hdr || tone2 || grab || eye || (k && Object.keys(s).length) || x.dense || x.sep || mixed)) return P;
    const want = grab ? S.eGrabC : [0, 0, 0, 0];
    P.xt = {
      u: new Float32Array([hdr, x.dense, x.sep, tone2, grab, x.hal, x.film, x.clean, eye, x.nature, x.con, x.sat,
        x.bw, x.fade, 0, hdr, tS[0], tS[1], tL[0], tL[1], want[0], want[1], want[2], want[3], x.grain, guard ? 1 : 0, calm, 0]),
      xs: xtStyleU(s, k),                               // оттенки, кривые, виньетка (style.wgsl)
      stats: !!(eye || grab || x.con),                  // нужны числа плана
      blur: !!(x.sep || x.hal),                         // нужен кадр 240 px
      grain: x.grain > 0 || (hdr > 0 && P.grain > 0),   // нужен свой вариант зерна в итоговом проходе
    };
    return P;
  }

  // ---- шейдеры ----------------------------------------------------------------------------------------------------------------------
  // главный проход: «Экстра» после «Тона базы»; раннего выхода «всё по нулям» в этом варианте нет
  function xtPatchMain(src) {
    src = rep1(src, '@fragment fn fs(vin: VO)', 'const EXTRA: bool = true;\n' + XT_WGSL + '\n@fragment fn fs(vin: VO)');
    src = rep1(src, 'if (p.detail <= 0.0 && p.shadowK <= 0.0', 'if (!EXTRA && p.detail <= 0.0 && p.shadowK <= 0.0');
    return rep1(src, 'return vec4f(baseTone(c), skin);', 'return vec4f(xtra(baseTone(c), vin.uv, lab, y, base), skin);');
  }
  function xtPatchFinal(src) {
    src = rep1(src, '//@HDR_FN', '//@HDR_FN\n' + XT_GRAIN);
    return src.replaceAll('addGrain(', 'xtGrain(');
  }
  // late: вход не <video>, а показанный кадр («Пыль и царапины»)
  function xtPipes(device, mod, mk, late) {
    const input = late ? texInput : (code) => code;
    const cs = (module, entryPoint) => device.createComputePipeline({ layout: 'auto', compute: { module, entryPoint } });
    const stat = mod(input(XT_STAT));
    return { sum: cs(stat, 'sum'), end: cs(stat, 'end'), down: mk(input(XT_DOWN), 'rgba16float'), blur: mk(XT_BLUR, ['rgba16float', 'rgba16float']) };
  }

  // ---- ресурсы и проходы ------------------------------------------------------------------------------------------------------------
  // всё лежит прямо в st: тогда освобождается вместе с ним (freeAll)
  function xtEnsure(s) {
    if (s.xtU) return;
    const { device } = gpu;
    const buf = (size, usage) => device.createBuffer({ size, usage });
    s.xtU = buf(112, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    s.xtDt = buf(16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    s.xtAcc = buf(68 * 4, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    s.xtSv = buf(80 * 4, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST);
    s.xtXs = buf(96, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    s.xtNo = mkTex(1, 1, 'rgba16float');                // пока кадр 240 px не нужен
    s.xtKey = '';
  }
  // перед главным проходом: числа плана и кадр 240 px. Возвращает привязки 12..16 главного шейдера
  // src: кадр <video> или, с late, готовая текстура
  function xtEncode(enc, s, src, late, xt, newFrame, hdrOn) {
    const { device, sampler } = gpu;
    const pipes = gpu.xtPipes(late);
    xt.u[14] = hdrOn ? 1 : 0;
    device.queue.writeBuffer(s.xtU, 0, xt.u);
    device.queue.writeBuffer(s.xtXs, 0, xt.xs);
    if (xt.stats) xtStat(enc, s, src, pipes, newFrame ? s.fi : 0);
    let wide = s.xtNo, near = s.xtNo;
    if (xt.blur) {
      const w = 240, h = Math.max(1, Math.round(240 * s.vh / s.vw));
      if (s.xtKey !== w + 'x' + h) {
        s.xtKey = w + 'x' + h;
        for (const t of s.xtTex || []) t.destroy();
        s.xtTex = [0, 1, 2, 3, 4].map(() => mkTex(w, h, 'rgba16float'));    // кадр, широкий и узкий по x, затем по y
        s.xtUb = [[1, 0, 1, 0], [0, 1, 0, 0]].map((v) => {
          const b = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
          device.queue.writeBuffer(b, 0, new Float32Array(v));
          return b;
        });
      }
      const [d, w1, n1, w2, n2] = s.xtTex;
      pass(enc, pipes.down, bindOf(pipes.down, [sampler, src]), d);
      pass(enc, pipes.blur, bindOf(pipes.blur, [d.createView(), d.createView(), { buffer: s.xtUb[0] }]), [w1, n1]);
      pass(enc, pipes.blur, bindOf(pipes.blur, [w1.createView(), n1.createView(), { buffer: s.xtUb[1] }]), [w2, n2]);
      wide = w2; near = n2;
    }
    return [{ binding: 12, resource: { buffer: s.xtU } }, { binding: 13, resource: wide.createView() }, { binding: 14, resource: near.createView() }, { binding: 15, resource: { buffer: s.xtSv } }, { binding: 16, resource: { buffer: s.xtXs } }];
  }
  function xtStat(enc, s, src, pipes, dt) {
    const { device, sampler } = gpu;
    device.queue.writeBuffer(s.xtDt, 0, new Float32Array([dt, 0, 0, 0]));
    enc.clearBuffer(s.xtAcc);
    const cp = enc.beginComputePass();
    cp.setPipeline(pipes.sum);
    cp.setBindGroup(0, device.createBindGroup({ layout: pipes.sum.getBindGroupLayout(0), entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: src.createView ? src.createView() : src }, { binding: 3, resource: { buffer: s.xtAcc } }] }));
    cp.dispatchWorkgroups(16, 9);
    cp.setPipeline(pipes.end);
    cp.setBindGroup(0, device.createBindGroup({ layout: pipes.end.getBindGroupLayout(0), entries: [{ binding: 2, resource: { buffer: s.xtDt } }, { binding: 3, resource: { buffer: s.xtAcc } }, { binding: 4, resource: { buffer: s.xtSv } }] }));
    cp.dispatchWorkgroups(1);
    cp.end();
  }

  // «Запомнить цвет этого кадра»: свой короткий прогон, числа читаются с видеокарты только по нажатию
  async function xtRemember() {
    const s = st;
    if (!s || s.dead || !s.vw || s.video.readyState < 2) return false;
    xtEnsure(s);
    const { device } = gpu;
    const rb = device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const enc = device.createCommandEncoder();
    xtStat(enc, s, device.importExternalTexture({ source: s.video }), gpu.xtPipes(), 0);
    enc.copyBufferToBuffer(s.xtSv, 24, rb, 0, 16);
    device.queue.submit([enc.finish()]);
    try {
      await rb.mapAsync(GPUMapMode.READ);
      const n = Array.from(new Float32Array(rb.getMappedRange()), (v) => Math.round(v * 1e5) / 1e5);
      set('eGrabC', n);
      if (!RAW.eGrab) set('eGrab', 40);
      return true;
    } catch (e) { return false; } finally { rb.destroy(); }
  }
