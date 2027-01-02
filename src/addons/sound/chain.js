//! цепочка обработки Web Audio
  // ======================================================================
  // Цепочка обработки. Топология постоянная: выключенная функция просто нейтральна (без щелчков).
  //   вход → [M/S: поправка глухой озвучки (середина), речь, мягкие «с» + расширение] → [кроссфид] → [бас] → [тихий режим] → [ночь: выравнивание + лимитер] → выход
  // ======================================================================
  const TAU = 0.03;                     // сглаживание изменений параметров, с
  function stereoGain(ctx) {
    const g = ctx.createGain();
    g.channelCount = 2; g.channelCountMode = 'explicit'; g.channelInterpretation = 'speakers';
    return g;
  }
  const gainNode = (ctx, v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const biquad = (ctx, type, f, q, gain) => {
    const b = ctx.createBiquadFilter();
    b.type = type; b.frequency.value = f;
    if (q != null) b.Q.value = q;
    if (gain != null) b.gain.value = gain;
    return b;
  };
  const BW = -3.0103;                   // у lowpass/highpass в Web Audio Q в дБ: −3.01 дБ = Баттерворт (0.707)
  const ramp = (param, v, ctx) => param.setTargetAtTime(v, ctx.currentTime, TAU);

  async function createChain(ctx, { forceFallback = false } = {}) {
    let onGr = null;
    const input = stereoGain(ctx);

    // --- M/S: M=(L+R)/2, S=(L−R)/2 ---
    const spl = ctx.createChannelSplitter(2);
    input.connect(spl);
    const midBus = ctx.createGain(), sideBus = ctx.createGain();
    const mL = gainNode(ctx, 0.5), mR = gainNode(ctx, 0.5), sL = gainNode(ctx, 0.5), sR = gainNode(ctx, -0.5);
    spl.connect(mL, 0); spl.connect(mR, 1); spl.connect(sL, 0); spl.connect(sR, 1);
    mL.connect(midBus); mR.connect(midBus); sL.connect(sideBus); sR.connect(sideBus);
    const midHp = biquad(ctx, 'highpass', 0, BW);   // 0 Гц = пропускает без изменений, и фазу тоже
    const midPres = biquad(ctx, 'peaking', 2800, 0.9, 0);
    const sideWide = biquad(ctx, 'highshelf', 300, 0.7, 0);
    const sideGain = gainNode(ctx, 1);
    const midOut = gainNode(ctx, 1);
    // поправка глухой озвучки: 4 фильтра; при нулевом подъёме звук не меняют, и фазу тоже
    const tone = [0, 1, 2, 3].map(() => biquad(ctx, 'peaking', 1000, 1, 0));
    [midBus, ...tone, midHp].reduce((from, to) => (from.connect(to), to));
    midHp.connect(midPres); midPres.connect(midOut);
    sideBus.connect(sideWide); sideWide.connect(sideGain);
    const msMerge = ctx.createChannelMerger(2);
    const sideInv = gainNode(ctx, -1);
    // «с» и «ш»: только середина стерео, там голос. Без AudioWorklet этого шага нет
    let ess = null, voiceOut = midOut;
    const gr = { lev: 0, lim: 0, ess: 0 };
    try {
      if (forceFallback) throw new Error('принудительно');
      await ensureWorklet(ctx);
      ess = new AudioWorkletNode(ctx, 'kpa-ess', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit' });
      ess.port.onmessage = (e) => { gr.ess = e.data; };
      ess.onprocessorerror = () => { try { onGr && onGr('worklet-error'); } catch (e) { /* ничего */ } };
      midOut.connect(ess); voiceOut = ess;
    } catch (e) { /* причину запомнит шаг «ночь» */ }
    voiceOut.connect(msMerge, 0, 0); sideGain.connect(msMerge, 0, 0);       // L = M + S
    voiceOut.connect(msMerge, 0, 1); sideGain.connect(sideInv); sideInv.connect(msMerge, 0, 1); // R = M − S
    const afterMs = stereoGain(ctx);
    msMerge.connect(afterMs);

    // --- кроссфид (наушники): противоположный канал, ФНЧ 700 Гц, задержка 0.3 мс, ослабление ---
    const cSpl = ctx.createChannelSplitter(2);
    afterMs.connect(cSpl);
    const dryL = gainNode(ctx, 1), dryR = gainNode(ctx, 1);
    const lpL = biquad(ctx, 'lowpass', 700, BW), lpR = biquad(ctx, 'lowpass', 700, BW);
    const dlL = ctx.createDelay(0.01), dlR = ctx.createDelay(0.01);
    dlL.delayTime.value = 0.0003; dlR.delayTime.value = 0.0003;
    const xfL = gainNode(ctx, 0), xfR = gainNode(ctx, 0);
    const cMerge = ctx.createChannelMerger(2);
    cSpl.connect(dryL, 0); cSpl.connect(dryR, 1);
    cSpl.connect(lpL, 0); lpL.connect(dlL); dlL.connect(xfL);               // L → в правый
    cSpl.connect(lpR, 1); lpR.connect(dlR); dlR.connect(xfR);               // R → в левый
    dryL.connect(cMerge, 0, 0); xfR.connect(cMerge, 0, 0);
    dryR.connect(cMerge, 0, 1); xfL.connect(cMerge, 0, 1);
    const afterCross = stereoGain(ctx);
    cMerge.connect(afterCross);

    // --- психоакустический бас: <120 Гц → мягкий клиппер → 120–400 Гц → подмешать ---
    const bassSum = stereoGain(ctx);
    afterCross.connect(bassSum);
    const bLp = biquad(ctx, 'lowpass', 120, BW);
    const bDrive = gainNode(ctx, 4);
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; i++) { const x = (i / 1024) - 1; curve[i] = Math.tanh(x * 2) / Math.tanh(2); }
    shaper.curve = curve; shaper.oversample = '2x';
    const bHp = biquad(ctx, 'highpass', 130, BW), bHp2 = biquad(ctx, 'highpass', 130, BW), bLp2 = biquad(ctx, 'lowpass', 400, BW);   // два ФВЧ подряд: основной тон не просачивается
    const bMix = gainNode(ctx, 0);
    afterCross.connect(bLp); bLp.connect(bDrive); bDrive.connect(shaper); shaper.connect(bHp); bHp.connect(bHp2); bHp2.connect(bLp2); bLp2.connect(bMix); bMix.connect(bassSum);

    // --- тихий режим: полки ---
    const qLow = biquad(ctx, 'lowshelf', 100, 0.7, 0), qHigh = biquad(ctx, 'highshelf', 8000, 0.7, 0);
    bassSum.connect(qLow); qLow.connect(qHigh);

    // --- ночь: AudioWorklet, при неудаче два DynamicsCompressor ---
    let night = null, mode = 'worklet', fallbackReason = '';
    try {
      if (forceFallback) throw new Error('принудительно');
      await ensureWorklet(ctx);
      night = new AudioWorkletNode(ctx, 'kpa-night', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
      night.port.onmessage = (e) => { if (e.data) { gr.lev = e.data.gr; gr.lim = e.data.lim; gr.mk = e.data.mk; } };
      night.onprocessorerror = () => { try { onGr && onGr('worklet-error'); } catch (e) { /* ничего */ } };
      qHigh.connect(night);
    } catch (e) {
      mode = 'fallback'; fallbackReason = String((e && e.message) || e);
      night = null;
    }
    let lev = null, liftG = null;
    let output;
    if (mode === 'worklet') {
      output = night;
    } else {
      // Запасной путь: компрессор выравнивания (встроенное упреждение Chrome ~6 мс) + «Громче» + мягкий клиппер у −1 дБFS (без задержки).
      // Гашения скримеров здесь нет. Вход WaveShaper обрезается по ±1, поэтому выход не выше потолка.
      lev = ctx.createDynamicsCompressor();
      lev.knee.value = 10; lev.attack.value = 0.005; lev.release.value = 0.25; lev.ratio.value = 1; lev.threshold.value = 0;
      const clip = ctx.createWaveShaper();
      const a = 0.6, c = Math.pow(10, -1 / 20), cv = new Float32Array(4097);
      for (let i = 0; i < cv.length; i++) { const x = (i / 2048) - 1, ax = Math.abs(x); cv[i] = Math.sign(x) * (ax <= a ? ax : a + (c - a) * Math.tanh((ax - a) / (c - a))); }
      clip.curve = cv;
      liftG = gainNode(ctx, 1);
      qHigh.connect(lev); lev.connect(liftG); liftG.connect(clip);
      output = clip;
    }

    function update(e) {
      const now = ctx.currentTime;
      // поправка озвучки: тип и частота у фильтра всегда одни, плавно ходит только подъём
      tone.forEach((b, i) => {
        const f = e.timbre && e.timbre.filters[i];
        if (f) { b.type = f.type; b.frequency.value = f.frequency; b.Q.value = f.q; }
        ramp(b.gain, f ? f.gain : 0, ctx);
      });
      // речь
      ramp(midHp.frequency, e.speech.on ? e.speech.hp : 0, ctx);
      ramp(midPres.gain, e.speech.on ? e.speech.pres : 0, ctx);
      ramp(midOut.gain, Math.pow(10, (e.speech.on ? e.speech.gain : 0) / 20), ctx);
      if (ess) ess.port.postMessage(e.ess);
      ramp(sideGain.gain, Math.pow(10, (e.speech.on ? e.speech.side : 0) / 20), ctx);
      ramp(sideWide.gain, e.wide.on ? e.wide.db : 0, ctx);
      // кроссфид
      const k = e.cross.on ? e.cross.k : 0;
      ramp(xfL.gain, k, ctx); ramp(xfR.gain, k, ctx);
      const trim = 1 / (1 + 0.6 * k);
      ramp(dryL.gain, trim, ctx); ramp(dryR.gain, trim, ctx);
      // бас
      ramp(bMix.gain, e.bass.on ? e.bass.mix : 0, ctx);
      // тихий режим
      ramp(qLow.gain, e.quiet.on ? e.quiet.low : 0, ctx);
      ramp(qHigh.gain, e.quiet.on ? e.quiet.high : 0, ctx);
      // ночь
      const n = e.night;
      if (mode === 'worklet') {
        night.port.postMessage({ on: n.on, T: n.T, R: n.R, K: n.K, lift: e.lift, vol: e.volDb, att: n.att, rel: n.rel, scOn: n.scream, scH: n.scH, ceil: Math.pow(10, -1 / 20) });
      } else {
        lev.threshold.setTargetAtTime(n.on ? n.T : 0, now, TAU);
        lev.ratio.setTargetAtTime(n.on ? n.R : 1, now, TAU);
        ramp(liftG.gain, Math.pow(10, e.lift / 20), ctx);
        gr.mk = e.lift;
      }
    }
    // другой фильм: замер, сколько снимает выравнивание, начинается заново
    function newFilm() { if (night) night.port.postMessage({ newFilm: true }); }
    function getGr() {
      if (mode === 'worklet') return { lev: gr.lev, lim: gr.lim, mk: gr.mk, ess: gr.ess };
      return { lev: lev.reduction, lim: 0, mk: gr.mk };
    }
    function dispose() { try { input.disconnect(); output.disconnect(); } catch (e) { /* уже отключено */ } }
    return { input, output, update, newFilm, getGr, dispose, mode, fallbackReason, set onProcessorError(f) { onGr = f; } };
  }
