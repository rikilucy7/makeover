//! «Авто»: надстройка над штатным выбором уровня hls.js
    // Замер скорости и выбор уровня штатные, здесь только «когда переключаться»: вниз, когда после следующего куска в буфере останется
    // меньше safe секунд (на ускоренном фильме safeFast); вверх, когда в буфере не меньше upBuf и прошло hold после спуска (качели удваивают hold);
    // три куска подряд в 1,5 раза быстрее оценки обновляют её сразу. Линия тянет уровень с запасом rich: не ждём ни того, ни другого, скачанное
    // хуже него стираем (jump в engine-hls.js), если его впереди больше swap секунд. Штатных настроек не хватает: они дают те же переключения на средней сети.
    // _abandonRulesCheck, forcedAutoLevel, lastLoadedFragLevel не из публичного API: при обновлении hls.js проверять.
    const AUTO = { safe: 12, safeFast: 18, upBuf: 12, hold: 15000, holdMax: 120000, calm: 25, regain: 1, rich: 2, swap: 12 };
    function makeAutoAbr(Hls, P) {
      const Base = Hls.DefaultConfig.abrController;
      return class extends Base {
        constructor(hls) {
          super(hls);
          this.aq = { downT: -1e9, upT: -1e9, hold: P.hold, fast: [], why: 'start', at: 0, jump: 0 };
          const abandon = this._abandonRulesCheck;                     // аварийный спуск посреди куска: при запасе не нужен
          if (P.calm && typeof abandon === 'function') this._abandonRulesCheck = (x) => { if (this.aqBuf() < P.calm) abandon(x); };
        }
        // секунды показа впереди: буфер hls.js и то, что за ним лежит на диске (far.js)
        aqBuf() {
          const h = this.hls, m = h && h.media, b = m && h.mainForwardBufferInfo;
          return b ? (b.len + (h.farMore ? h.farMore() : 0)) / Math.max(0.25, Math.abs(m.playbackRate || 1)) : 0;
        }
        // скорость меряет far.js по всей линии (lineSample), поэтому замеры hls.js по одному куску выключены; с диска не считается и время ответа
        muted(f, disk) {
          const b = this.bwEstimator;
          b.sample = () => {};
          if (disk) b.sampleTTFB = b.sample;
          try { f(); } finally { delete b.sample; delete b.sampleTTFB; }
        }
        onFragLoaded(e, d) {
          const s = d.frag.stats;
          this.muted(() => super.onFragLoaded(e, d), s.far);
          if (!s.far) this.answered(d.frag, s);
        }
        onFragBuffered(e, d) { this.muted(() => super.onFragBuffered(e, d), d.frag.stats.far); }
        // кусок пришёл из сети: когда, как быстро ответил сервер и какой
        answered(f, s) {
          const a = this.aq, t = s.loading;
          if (!a || f.type !== 'main' || f.sn === 'initSegment') return;
          a.at = performance.now();
          a.ttfb = t.first > t.start ? t.first - t.start : 0;
          try { a.host = new URL(f.url).hostname; } catch (x) { a.host = ''; }
        }
        lineSample(ms, bytes) {
          this.bwEstimator.sample(ms, bytes);
          const a = this.aq, v = bytes * 8000 / Math.max(50, ms);
          if (!P.regain || !a || bytes < 100000) return;
          if (!(v > this.hls.bandwidthEstimate * 1.5)) { a.fast.length = 0; return; }
          if (a.fast.push(v) >= 3) { this.hls.bandwidthEstimate = Math.min(...a.fast) * 0.8; a.fast.length = 0; }
        }
        // читается каждые 100 мс, а не раз на кусок: поэтому hold удваивается не чаще раза в 30 с. Чтение принимает решение:
        // из интерфейса не звать, причину берут из aq.why
        get nextAutoLevel() {
          const forced = this.forcedAutoLevel !== -1, next = super.nextAutoLevel, hls = this.hls, a = this.aq;
          if (!hls || !a) return next;
          const say = (why, lvl) => { a.why = why; return lvl; };
          const cur = this.lastLoadedFragLevel, L = hls.levels, up = L[cur + 1], now = performance.now();
          if (!(cur >= 0) || !L[cur]) return say('start', next);       // аварийный спуск и первый кусок: как решил hls.js
          if (forced) return say('forced', next);
          const buf = this.aqBuf(), bw = Math.max(1, hls.bandwidthEstimate);
          if (cur >= hls.maxAutoLevel && (next === cur || cur > hls.maxAutoLevel)) { a.jump = 0; return say('top', next); }
          if (next === cur) return say(up && (up.loadError || up.fragmentError) && bw * hls.config.abrBandWidthUpFactor >= up.averageBitrate ? 'error' : 'speed', next);
          const d = L[cur].details, dur = d ? d.averagetargetduration || d.targetduration : 6;
          if (next < cur && !L[cur].loadError) {
            if (buf - dur * L[cur].averageBitrate / bw >= (hls.media && hls.media.playbackRate > 1 ? P.safeFast : P.safe)) return say('hold', cur);       // запаса хватает переждать
            if (now - a.downT > 30000) a.hold = now - a.upT < 60000 ? Math.min(P.holdMax, a.hold * 2) : P.hold;
            a.downT = now; a.jump = 0;
            return say('down', next);
          }
          if (next < cur) return say('error', next);                     // уровень отвечает ошибкой: держаться за него нельзя
          if (!(now < a.jump)) {                                        // jump: запас сбросили сами, линия с избытком
            if (buf < P.upBuf) return say('buffer', cur);
            if (now - a.downT < a.hold) return say('wait', cur);
          }
          a.upT = now;
          return say('up', next);
        }
        set nextAutoLevel(v) { super.nextAutoLevel = v; }                           // без сеттера ломается наследование пары
      };
    }
