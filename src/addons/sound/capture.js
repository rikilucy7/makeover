//! перехват источника звука страницы и собственный источник
  // ======================================================================
  // Перехват источника звука страницы и собственный источник
  // ======================================================================
  const engines = new Map();            // HTMLMediaElement → Engine
  // vx (плавность) публикует задержку видео в W.__vxFrc.lagMs и сообщает событием vx-frc; звук задерживаем на столько же
  const frcLagMs = () => { try { const v = W.__vxFrc && +W.__vxFrc.lagMs; return v > 0 && v < 500 ? v : 0; } catch (e) { return 0; } };
  W.addEventListener('vx-frc', () => {
    for (const eng of engines.values()) {
      try { eng.vd.delayTime.setTargetAtTime(frcLagMs() / 1000, eng.ctx.currentTime, 0.12); } catch (e) { LOG('lag', e); }
    }
    if (frcLagMs() > 0) resumeOwn();      // звук ещё не наш, а плавности нужна задержка
  });
  let sndAsked = false;                   // vx спрашивал удары в басу
  // для vx: удар в звуке у источника этого видео (null, если звук этого видео не наш)
  try {
    W.__kaSnd = {
      v: 1,
      read(video) {
        const eng = engines.get(video) || (engines.size === 1 ? engines.values().next().value : null);
        if (!eng && !sndAsked) { sndAsked = true; resumeOwn(); }      // спрашивают на каждом кадре: забираем звук один раз
        try { return eng ? eng.onset() : null; } catch (e) { return null; }
      },
    };
  } catch (e) { /* без моста */ }
  // Источник <video> забирается навсегда, вернуть его браузер не даёт: берём, только когда с ним есть что делать
  function needed(video) {
    if (voiceAsk > 0) return true;
    if (!S.master) return false;
    if (sndAsked || frcLagMs() > 0) return true;
    const p = S[activeProfile()];
    return !!timbre || p.lift > 0 || p.night.on || p.speech.on || p.ess.on || p.space.on || p.bass.on || (p.quiet.on && !video.muted && video.volume < 0.8);
  }
  let ownCtx = null, ownBusy = false;
  let sleeping = false;                 // наш контекст усыплён нами на паузе (а не браузером из-за автоплея)
  let lastNote = '';
  const FILL_MS = 200;

  class Engine {
    // ctx — контекст, node — MediaElementAudioSourceNode (страницы или наш)
    constructor(ctx, node, video, kind) {
      this.ctx = ctx; this.node = node; this.video = video; this.kind = kind;     // kind: page | own
      this.dests = [];                    // куда страница подключила источник: [dest, input]
      this.everConnected = false;
      this.chain = null; this.chainErr = ''; this.hold = false; this.bridge = null;
      this.input = stereoGain(ctx);
      this.out = ctx.createGain();
      this.dryG = ctx.createGain(); this.wetG = ctx.createGain(); this.wetG.gain.value = 0;
      this.inA = ctx.createAnalyser(); this.outA = ctx.createAnalyser();
      this.inA.fftSize = 2048; this.outA.fftSize = 2048;
      this.inBuf = new Float32Array(2048); this.outBuf = new Float32Array(2048);
      // Сначала только сухой путь: звук идёт как шёл, а цепочка достраивается асинхронно
      this.nativeConnect = W.AudioNode.prototype.connect;
      this.nativeDisconnect = W.AudioNode.prototype.disconnect;
      // задержка под плавность vx (интерполяция кадров отстаёт на кадр видео): 0 мс = звук как есть
      this.vd = ctx.createDelay(1.0);
      this.vd.delayTime.value = frcLagMs() / 1000;
      this.nativeConnect.call(node, this.vd);
      this.vd.connect(this.input);
      this.input.connect(this.dryG); this.dryG.connect(this.out);
      this.input.connect(this.inA); this.out.connect(this.outA);
      if (kind === 'own') {
        // звук забирают на ходу: 30 мс нарастания вместо щелчка
        this.out.gain.setValueAtTime(0, ctx.currentTime); this.out.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.03);
        this.out.connect(ctx.destination); this.toDest = true;
      }
      this.patchNode();
      this.buildChain();
    }

    patchNode() {
      const self = this, node = this.node;
      const connect = function (dest, a, b) {
        try {
          if (dest && W.AudioNode && dest instanceof W.AudioNode) { self.addDest(dest, typeof b === 'number' ? b : 0); return dest; }
        } catch (e) { LOG('connect', e); }
        return self.nativeConnect.apply(node, arguments);
      };
      const disconnect = function (dest) {
        try {
          if (arguments.length === 0) { self.dropAll(); return; }
          if (dest && W.AudioNode && dest instanceof W.AudioNode) { self.drop(dest); return; }
        } catch (e) { LOG('disconnect', e); }
        return self.nativeDisconnect.apply(node, arguments);
      };
      Object.defineProperty(node, 'connect', { value: connect, configurable: true, writable: true });
      Object.defineProperty(node, 'disconnect', { value: disconnect, configurable: true, writable: true });
    }

    addDest(dest, input) {
      if (this.toDest) { try { this.out.disconnect(this.ctx.destination); } catch (e) { /* не был подключен */ } this.toDest = false; }
      this.everConnected = true;
      if (this.dests.some((d) => d[0] === dest && d[1] === input)) return;
      this.dests.push([dest, input]);
      if (!this.bridge) this.out.connect(dest, 0, input);
    }
    drop(dest) {
      this.dests = this.dests.filter((d) => {
        if (d[0] !== dest) return true;
        try { this.out.disconnect(dest, 0, d[1]); } catch (e) { /* уже нет */ }
        return false;
      });
    }
    dropAll() {
      for (const [d, i] of this.dests) { try { this.out.disconnect(d, 0, i); } catch (e) { /* уже нет */ } }
      this.dests = [];
    }

    // Страница позже запросила источник того же элемента из другого контекста: отдаём ей наш выход через MediaStream
    makeBridge(pageCtx) {
      if (!this.bridge) {
        this.bridge = this.ctx.createMediaStreamDestination();
        try { this.out.disconnect(); } catch (e) { /* ничего */ }
        this.toDest = false;
        this.out.connect(this.bridge);
        this.out.connect(this.outA);
      }
      return pageCtx.createMediaStreamSource(this.bridge.stream);
    }

    async buildChain() {
      try {
        const chain = await createChain(this.ctx, { forceFallback: !!(W.__KPA_TEST__ && W.__KPA_TEST__.forceFallback) });
        chain.onProcessorError = () => { this.chainErr = 'ошибка процессора, обход'; this.mix(); };
        this.input.connect(chain.input);
        chain.output.connect(this.wetG); this.wetG.connect(this.out);
        this.chain = chain;
        this.refresh();
      } catch (e) {
        this.chainErr = String((e && e.message) || e);
        LOG('цепочка не собралась, звук идёт напрямую:', e);
        this.mix();
      }
    }

    wetWanted() { return (S.master || voiceAsk > 0) && !this.hold && !!this.chain && !this.chainErr; }
    // Обработка выключена: через ~0,4 с, когда её громкость уже 0, цепочка отсоединяется с обеих сторон и не считается. Включили: сначала
    // соединяем (её громкость ещё 0) и даём фильтрам FILL_MS наполниться звуком, потом обычный переход. Прямой путь не разрывается никогда.
    park(w) {
      if (w) {
        clearTimeout(this.parkT); this.parkT = 0;
        if (!this.parked) return;
        this.parked = false;
        this.input.connect(this.chain.input); this.wetG.connect(this.out);
        this.fillT = setTimeout(() => { this.fillT = 0; this.mix(); }, FILL_MS);
        return;
      }
      clearTimeout(this.fillT); this.fillT = 0;
      if (this.parked || this.parkT || !this.chain) return;
      const t0 = this.ctx.currentTime;
      this.parkT = setTimeout(() => {
        this.parkT = 0;
        if (this.wetWanted() || this.ctx.currentTime - t0 < 0.25) return;      // звук стоял на паузе и ещё не затих: повторит следующий mix
        this.parked = true;
        try { this.input.disconnect(this.chain.input); this.wetG.disconnect(this.out); } catch (e) { LOG('park', e); }
      }, 400);
    }
    mix() {
      this.park(this.wetWanted());
      const w = this.wetWanted() && !this.fillT, now = this.ctx.currentTime;
      this.wetG.gain.setTargetAtTime(w ? 1 : 0, now, 0.015);
      this.dryG.gain.setTargetAtTime(w ? 0 : 1, now, 0.015);
    }
    refresh() {
      try {
        if (this.chain) this.chain.update(effective(this.video.muted ? 1 : this.video.volume));
        this.mix();
      } catch (e) { this.chainErr = String((e && e.message) || e); LOG('refresh', e); this.mix(); }
    }

    // уровни в дБ: [rms, peak]
    level(an, buf) {
      an.getFloatTimeDomainData(buf);
      let pk = 0, sq = 0;
      for (let i = 0; i < buf.length; i++) { const a = Math.abs(buf[i]); if (a > pk) pk = a; sq += buf[i] * buf[i]; }
      const db = (x) => (x > 1e-6 ? 20 * Math.log10(x) : -Infinity);
      return [db(Math.sqrt(sq / buf.length)), db(pk)];
    }
    meter() {
      const g = this.chain && !this.parked ? this.chain.getGr() : { lev: 0, lim: 0 };
      return { inp: this.level(this.inA, this.inBuf), out: this.level(this.outA, this.outBuf), gr: g };
    }
    // Удар в звуке для vx («звук подтверждает вспышку», 0.3.0). Анализатор висит на источнике ДО задержки под плавность:
    // при включённой плавности звук здесь виден на lagMs раньше, чем его услышат (и чем покажут кадр).
    // Низкие 0–160 Гц: окно 4096 отсчётов (~85 мс), энергия последних 10 мс против самых старых ~32 мс и против медленного фона (~8 с).
    // Создаётся при первом запросе; без запросов ничего не стоит.
    onset() {
      if (!this.oA) {
        this.oLp = this.ctx.createBiquadFilter();
        this.oLp.type = 'lowpass'; this.oLp.frequency.value = 160; this.oLp.Q.value = 0.7;
        this.oA = this.ctx.createAnalyser(); this.oA.fftSize = 4096;
        this.oBuf = new Float32Array(4096); this.oBase = -60; this.oT = 0;
        this.nativeConnect.call(this.node, this.oLp); this.oLp.connect(this.oA);
      }
      const ct = this.ctx.currentTime;
      if (this.ctx.state !== 'running' || this.video.paused) return { ok: true, live: false, s: 0, lead: frcLagMs() };
      const b = this.oBuf, n = b.length, nNew = Math.round(this.ctx.sampleRate * 0.010), nOld = Math.round(n * 0.375);
      this.oA.getFloatTimeDomainData(b);
      let eN = 0, eO = 0;
      for (let i = n - nNew; i < n; i++) eN += b[i] * b[i];
      for (let i = 0; i < nOld; i++) eO += b[i] * b[i];
      const db = (e, k) => 10 * Math.log10(e / k + 1e-12);
      const dN = db(eN, nNew), dO = db(eO, nOld);
      const dt = this.oT ? Math.min(1, Math.max(0, ct - this.oT)) : 0; this.oT = ct;
      const live = this.oBase > -70;
      // первые 1,5 с фон ещё не известен: ударов не ищем
      this.oAge = (this.oAge || 0) + dt;
      const s = this.oAge < 1.5 ? 0 : Math.min(1, Math.max(0, (dN - dO - 9) / 12)) * Math.min(1, Math.max(0, (dN - this.oBase - 8) / 10));
      this.oBase += (Math.max(-100, dN) - this.oBase) * (1 - Math.exp(-dt / 8));
      return { ok: true, live, s, db: dN, base: this.oBase, lead: frcLagMs() };
    }
    latencyMs() {
      const c = this.ctx;
      return { out: ((c.baseLatency || 0) + (c.outputLatency || 0)) * 1000, ours: this.wetWanted() ? LOOKAHEAD_MS : 0 };
    }
  }

  // Своё создание источника: только если контекст реально запущен (иначе элемент замолчит) и звук можно читать
  function canTap(video) {
    const src = video.currentSrc || video.src || '';
    if (!src || src.startsWith('blob:')) return true;
    if (video.crossOrigin !== null && video.crossOrigin !== undefined && video.hasAttribute('crossorigin')) return true;
    try { return new URL(src, location.href).origin === location.origin; } catch (e) { return false; }
  }
  let ownPending = false;
  async function ensureOwn(video) {
    if (engines.has(video) || ownPending || !needed(video) || video.__kpaBlocked) return;
    if (!canTap(video)) { lastNote = 'источник без CORS, звук не трогаем'; return; }
    ownPending = true;
    try {
      const AC = W.AudioContext || W.webkitAudioContext;
      if (!AC) { lastNote = 'нет Web Audio'; return; }
      if (!ownCtx || ownCtx.state === 'closed') ownCtx = new AC({ latencyHint: 'interactive' });
      sleeping = false;
      if (ownCtx.state !== 'running') await Promise.race([ownCtx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 600))]);
      if (ownCtx.state !== 'running') { lastNote = 'контекст не запущен (нужен клик)'; return; }
      if (engines.has(video)) return;   // страница успела раньше
      let node;
      ownBusy = true;
      try { node = origCreate.call(ownCtx, video); } finally { ownBusy = false; }
      const eng = new Engine(ownCtx, node, video, 'own');
      engines.set(video, eng);
      lastNote = '';
    } catch (e) {
      if (e && e.name === 'InvalidStateError') { video.__kpaBlocked = true; lastNote = 'элемент уже занят страницей до загрузки скрипта: обработка недоступна, звук не тронут'; }
      else lastNote = 'не удалось: ' + String((e && e.message) || e);
      LOG('ensureOwn', e);
    } finally { ownPending = false; }
  }

  // ---- патч createMediaElementSource в окне страницы ----
  let origCreate = null;
  function handOver(mine, ctx) {
    if (mine.ctx === ctx) return mine.node;     // тот же контекст: отдаём наш же узел, страница подключит его куда хотела
    return mine.makeBridge(ctx);
  }
  function installHooks() {
    const protos = [];
    for (const nm of ['AudioContext', 'webkitAudioContext']) {
      const C = W[nm];
      if (C && C.prototype && typeof C.prototype.createMediaElementSource === 'function' && !protos.includes(C.prototype)) protos.push(C.prototype);
    }
    if (!protos.length) return false;
    origCreate = protos[0].createMediaElementSource;
    for (const proto of protos) {
      const orig = proto.createMediaElementSource;
      const patched = function createMediaElementSource(el) {
        if (ownBusy) return orig.apply(this, arguments);
        let mine = null;
        try { mine = engines.get(el); } catch (e) { /* не элемент */ }
        if (mine) { try { return handOver(mine, this); } catch (e) { LOG('handOver', e); } }
        const node = orig.apply(this, arguments);       // если элемент занят, ошибка достаётся странице как обычно
        try {
          if (W.HTMLMediaElement && el instanceof W.HTMLMediaElement && !engines.has(el)) engines.set(el, new Engine(this, node, el, 'page'));
        } catch (e) { LOG('перехват не удался, страница работает как раньше', e); }
        return node;
      };
      proto.createMediaElementSource = patched;
    }
    // Конструктор new MediaElementAudioSourceNode(ctx, {mediaElement})
    try {
      const Orig = W.MediaElementAudioSourceNode;
      if (Orig) {
        W.MediaElementAudioSourceNode = class extends Orig {
          constructor(ctx, opts) {
            const mine = opts && opts.mediaElement && engines.get(opts.mediaElement);
            if (mine) throw new DOMException('Media element already connected', 'InvalidStateError');
            super(ctx, opts);
            try {
              const el = opts && opts.mediaElement;
              if (el && !engines.has(el)) engines.set(el, new Engine(ctx, this, el, 'page'));
            } catch (e) { LOG('перехват (конструктор)', e); }
          }
        };
      }
    } catch (e) { LOG('конструктор не пропатчен', e); }
    return true;
  }
  let hooked = false;
  try { hooked = installHooks(); } catch (e) { LOG('installHooks', e); }

  // Хук для тестов: отдаёт внутренности, только если страница заранее создала W.__KPA_TEST__
  if (W.__KPA_TEST__) W.__KPA_TEST__.api = { createChain, effective, WORKLET_SRC, engines, S, DEFAULTS, installHooks, get hooked() { return hooked; }, get lastNote() { return lastNote; }, ensureOwn, get ownCtx() { return ownCtx; } };
