//! «Стили»: ручки (только «Вручную») и стили (всегда): параметры, шейдеры и ресурсы
  const XT_WGSL = /* wgsl */ `
/*@include shaders/picture/extra.wgsl*/`;
  const STYLE_WGSL = /* wgsl */ `
/*@include shaders/picture/style.wgsl*/`;
  const XT_STAT = /* wgsl */ `
/*@include shaders/picture/xt-stat.wgsl*/`;
  const XT_DOWN = /* wgsl */ `
/*@include shaders/picture/xt-down.wgsl*/`;
  const XT_BLUR = /* wgsl */ `
/*@include shaders/picture/xt-blur.wgsl*/`;
  const XT_GRAIN = /* wgsl */ `
/*@include shaders/picture/xt-grain.wgsl*/`;

  // стили: styles-data.js; «Было» (пока держат кнопку) = кадр без стиля и ручек, ничего не сохраняется
  let xtBefore = false;
  /*@include styles-data.js*/

  // готовые наборы: ставят только ключи «Стили»
  const XT_KEYS = ['eWin', 'ePlans', 'eEye', 'eHdr', 'eDense', 'eApart', 'eTone', 'eGrab', 'eStyle', 'eStyleK'];
  const XT_PRESETS = [
    ['Кино', { ePlans: 50, eEye: 35, eStyle: 25, eStyleK: 60 }],
    ['Старый рип', { eEye: 25, eHdr: 35, eDense: 35, eApart: 50 }],
    ['Ночь', { eEye: 30, eHdr: 45, eApart: 30 }],
    ['Максимум', { ePlans: 90, eEye: 60, eHdr: 70, eDense: 60, eApart: 60 }],
  ];
  // сколько просит «Глубина» (depth/): 0..1
  const xtPlans = () => (S.on && S.eOn && !LOOK.on() ? S.ePlans / 100 : 0);
  // дополняет итоговые параметры шейдера; на нулях возвращает их как есть
  function extraParams(P) {
    P.xt = null;
    if (!S.eOn || xtBefore) return P;
    const eye = S.eEye / 100, hdr = S.eHdr / 100, dense = S.eDense / 100, tone = S.eTone / 100;
    // связи «ручка → ручка»: одно и то же дважды не усиливаем
    P.detail *= 1 - 0.5 * eye;
    P.vibr *= 1 - 0.5 * eye;
    P.bcontrast *= 1 - 0.5 * eye;
    P.shadowK *= 1 - 0.7 * hdr;                                   // «Тени» и «HDR из кадра» поднимают одно и то же
    if (DEPTH.ready()) P.coarse *= 1 - 0.6 * xtPlans();           // «Глубина» уже даёт объём

    const near = st && st.eased.includes('xt');                   // не успеваем: без кадра 240 px («Цвет врозь»)
    const sep = near ? 0 : S.eApart / 100;
    const grab = S.eGrabC ? S.eGrab / 100 : 0;
    if (!(hdr || tone || grab || eye || dense || sep)) return P;
    const want = grab ? S.eGrabC : [0, 0, 0, 0];
    P.xt = {
      u: new Float32Array([hdr, dense, sep, tone, grab, eye, 0, 0, ...want]),
      stats: !!(eye || grab),                          // нужны числа плана
      blur: !!sep,                                     // нужен кадр 240 px
      grain: hdr > 0 && P.grain > 0,                   // нужен свой вариант зерна в итоговом проходе
    };
    return P;
  }

  // ---- стиль ------------------------------------------------------------------------------------------------------------------------
  const FS_HEAD = '@fragment fn fs(vin: VO) -> @location(0) vec4f {';
  // стиль ложится поверх всего, что сделал проход: прежний fs становится функцией inner
  const xtWrap = (src, inner, body) => rep1(src, FS_HEAD, STYLE_WGSL + `\nfn ${inner}(vin: VO) -> vec4f {`) + `\n${FS_HEAD}\n${body}\n}`;
  const xtStyleMain = (src) => xtWrap(src, 'mainColor', `  let o = mainColor(vin);
  if (vin.uv.x < p.split && p.hdr.w < 0.5) { return o; }
  return vec4f(styleApply(o.rgb, vin.uv), o.a);`);
  const xtStyleGrain = (src) => xtWrap(src, 'finalColor', `  let o = finalColor(vin);
  if (vin.uv.x < p.split && p.hdr.w < 0.5) { return o; }
  return vec4f(styleGrain(o.rgb, vin.pos.xy, p.frame), 1.0);`);
  // рамка кадра без вшитых чёрных полос в долях; до первого замера её нет, и вуали тоже.
  // Сторона без полосы уходит далеко за кадр: у неё чёрное вуаль получает, как везде
  const XT_ALL = [-1, -1, 2, 2], XT_NONE = [2, 2, -1, -1];
  const xtBox = (none) => {
    const p = st && st.bars;
    return p && p.found ? p.rect.map((v, i) => { const full = i % 2 ? BARS_H : BARS_W; return v === 0 ? -1 : v === full ? 2 : v / full; }) : none;
  };
  // числа стиля для шейдера; grain: 0..1, доля его зерна
  function xtStyleData({ look, k }, grain, box) {
    return new Float32Array([...look.ch, ...look.li, ...look.tint, ...look.veil, k, k * look.grain * grain, ...(look.turn || [0, 0]), ...box]);
  }
  // буфер стиля этого видео и привязка 17 для главного и итогового проходов
  function xtStyleBind(s, data) {
    s.styU ||= gpu.device.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    gpu.device.queue.writeBuffer(s.styU, 0, data);
    return { binding: 17, resource: { buffer: s.styU } };
  }

  // ---- шейдеры ----------------------------------------------------------------------------------------------------------------------
  // главный проход: «Стили» после «Тона базы»; раннего выхода «всё по нулям» в этом варианте нет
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
    return { sum: cs(stat, 'sum'), end: cs(stat, 'end'), down: mk(input(XT_DOWN), 'rgba16float'), blur: mk(XT_BLUR, 'rgba16float') };
  }

  // ---- ресурсы и проходы ------------------------------------------------------------------------------------------------------------
  // всё лежит прямо в st: тогда освобождается вместе с ним (freeAll)
  function xtEnsure(s) {
    if (s.xtU) return;
    const { device } = gpu;
    const buf = (size, usage) => device.createBuffer({ size, usage });
    s.xtU = buf(48, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    s.xtDt = buf(16, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    s.xtAcc = buf(68 * 4, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    s.xtSv = buf(80 * 4, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST);
    s.xtNo = mkTex(1, 1, 'rgba16float');                // пока кадр 240 px не нужен
    s.xtKey = '';
  }
  // перед главным проходом: числа плана и кадр 240 px. Возвращает привязки 12, 13, 15 главного шейдера
  // src: кадр <video> или, с late, готовая текстура
  function xtEncode(enc, s, src, late, xt, newFrame, hdrOn) {
    const { device, sampler } = gpu;
    const pipes = gpu.xtPipes(late);
    xt.u[6] = hdrOn ? 1 : 0;
    device.queue.writeBuffer(s.xtU, 0, xt.u);
    if (xt.stats) xtStat(enc, s, src, pipes, newFrame ? s.fi : 0);
    let wide = s.xtNo;
    if (xt.blur) {
      const w = 240, h = Math.max(1, Math.round(240 * s.vh / s.vw));
      if (s.xtKey !== w + 'x' + h) {
        s.xtKey = w + 'x' + h;
        for (const t of s.xtTex || []) t.destroy();
        s.xtTex = [0, 1, 2].map(() => mkTex(w, h, 'rgba16float'));    // кадр, размытый по x, затем по y
        s.xtUb = [[1, 0, 0, 0], [0, 1, 0, 0]].map((v) => {
          const b = device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
          device.queue.writeBuffer(b, 0, new Float32Array(v));
          return b;
        });
      }
      const [d, w1, w2] = s.xtTex;
      pass(enc, pipes.down, bindOf(pipes.down, [sampler, src]), d);
      pass(enc, pipes.blur, bindOf(pipes.blur, [d.createView(), { buffer: s.xtUb[0] }]), w1);
      pass(enc, pipes.blur, bindOf(pipes.blur, [w1.createView(), { buffer: s.xtUb[1] }]), w2);
      wide = w2;
    }
    return [{ binding: 12, resource: { buffer: s.xtU } }, { binding: 13, resource: wide.createView() }, { binding: 15, resource: { buffer: s.xtSv } }];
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
