//! «Авто»: память скорости линии и допуск к 4K
    // Без допуска потолок «Авто» 1080p. 4K открывается, когда кадр на экране крупный, устройство декодирует его без труда, линия с запасом
    // и видеокарта не занята. Дальше 4K берёт и покидает надстройка auto-abr по скорости. Своего таймера нет: раз в секунду зовёт журнал.
    const NET_AGE = 7 * 864e5, AQ_WIDTH = 2400;
    // Видеокарта не потянула 4K: сколько ровного показа на 1080p нужно до новой попытки. С каждым провалом дольше; столько ровного 4K, и провалы забыты
    const AQ_REST = [60000, 120000, 300000, 600000, 1200000], AQ_GOOD = 600000;
    const AQ = { top: MAX_NOMINAL, chunks: 0, played: 0, saved: 0, wide: 0, narrow: 0, can: null, box: null, ro: null, win: [], fails: 0, rest: 0, calm: 0, good: 0, busy: new Set() };
    // у каждого движка свой сервер
    const netSpeed = (name) => { const m = store.get('net:' + name, null); return m && m.v > 0 && Date.now() - m.t < NET_AGE ? m.v : 0; };
    function netSave() {
      const eng = S.engine;
      AQ.saved = 0;
      if (!eng) return;      // «по клику» до первого play движка ещё нет
      const s = eng.stats && eng.stats();
      const v = s && (s.bandwidth || s.estimatedBandwidth);
      // у Shaka куски не считаем: хватит 30 с показа
      // Shaka вне «авто» отдаёт подставную оценку 1e9, пока не наберёт своих замеров
      if ((AQ.chunks >= 5 || (eng.name === 'shaka' && AQ.played >= 30000 && v < 5e8)) && v > 0) store.set('net:' + eng.name, { v: Math.round(v), t: Date.now() });
    }
    // новый источник: отсчёт заново, отдых видеокарты продолжается
    function aqReset() { AQ.top = MAX_NOMINAL; AQ.chunks = AQ.played = AQ.saved = AQ.wide = AQ.narrow = 0; AQ.can = null; AQ.win.length = 0; }
    function aqGap() { AQ.win.length = 0; }
    // отдых видеокарты: столько ровного показа подряд нужно до 4K; 0 = можно сразу
    function aqRest(ms) { AQ.rest = ms; AQ.calm = 0; }
    // нагрузка стала другой (новый фильм, в допе что-то переключили): прежние провалы не в счёт
    function aqFresh() { AQ.fails = 0; AQ.good = 0; aqRest(0); }
    // потери за последние секунды: резкий провал виден за 3 с, мелкий за 10. На ускоренном показе потери обычны
    function aqLossy(ms, tot, drop) {
      if (S.video.playbackRate > 1) { aqGap(); return false; }
      AQ.win.push([ms, tot, drop]);
      const over = (from, share) => {
        let sum = 0, all = 0, lost = 0;
        for (let i = AQ.win.length - 1; i >= 0 && sum < from; i--) { const x = AQ.win[i]; sum += x[0]; all += x[1]; lost += x[2]; }
        return sum >= from && all > 0 && lost >= all * share;
      };
      const bad = over(2900, 0.15) || over(9900, 0.05);
      if (AQ.win.length > 12) AQ.win.shift();
      return bad;
    }
    function aqTopSet(n, why, flush) {
      AQ.top = n; AQ.wide = AQ.narrow = 0; AQ.win.length = 0;
      S.engine.setAutoTop(n, flush);
      const s = S.engine.stats();
      jrPut({ что: n > MAX_NOMINAL ? 'авто: можно 4K' : 'авто: потолок 1080p', причина: why, скорость: Math.round((s && s.bandwidth) || 0), ширина: Math.round(aqWidth()) });
    }
    // ширина картинки на экране в физических пикселях; размер отдаёт наблюдатель, вёрстку не читаем
    function aqWidth() {
      const v = S.video;
      if (!AQ.ro) {
        try { AQ.ro = new W.ResizeObserver((l) => { AQ.box = l[0].contentRect; }); AQ.ro.observe(v); v.addEventListener('seeking', aqGap); } catch (e) { AQ.ro = {}; }
      }
      const b = AQ.box;
      return b && v.videoHeight ? Math.min(b.width, b.height * v.videoWidth / v.videoHeight) * (W.devicePixelRatio || 1) : 0;
    }
    function aqDecode(l) {
      if (!l.videoCodec) { AQ.can = false; return; }
      AQ.can = 'wait';
      try {
        W.navigator.mediaCapabilities.decodingInfo({ type: 'media-source', video: { contentType: 'video/mp4; codecs="' + l.videoCodec + '"', width: l.width, height: l.height, bitrate: l.maxBitrate, framerate: l.frameRate || 24 } })
          .then((r) => { AQ.can = !!(r.supported && r.smooth && r.powerEfficient); }, () => { AQ.can = false; });
      } catch (e) { AQ.can = false; /* нет API: 4K в «Авто» нет */ }
    }
    function aqTick(ms, tot, drop) {
      const eng = S.engine;
      if (!eng) return;
      AQ.played += ms;
      if ((AQ.saved += ms) >= 30000) netSave();
      if (!eng.setAutoTop) return;
      if (eng.mode() !== 'auto') return;
      const top = eng.top4k();
      if (!top) return;
      const wide = aqWidth() >= AQ_WIDTH;
      if (AQ.top > MAX_NOMINAL) {
        if (wide) AQ.narrow = 0; else if ((AQ.narrow += ms) >= 60000) return aqTopSet(MAX_NOMINAL, 'окно', false);
        if (eng.currentQuality() <= MAX_NOMINAL) return aqGap();
        if (aqLossy(ms, tot, drop)) { aqRelieve('плеер'); return; }
        if ((AQ.good += ms) >= AQ_GOOD) AQ.fails = 0;
        return;
      }
      if (AQ.rest) AQ.calm = AQ.busy.size || aqLossy(ms, tot, drop) ? 0 : AQ.calm + ms;
      AQ.wide = wide ? AQ.wide + ms : 0;
      const why = aqWhy(top);
      if (!why) aqTopSet(2160, 'скорость и экран', aqFast(top)); else if (why === 'check' && AQ.can === null) aqDecode(top);
    }
    // линия с двойным запасом: 4K открываем рано и сразу заменяем накачанное вперёд 1080p, а не доигрываем его до минуты
    function aqFast(top) { const s = S.engine.stats(); return !!s && s.bandwidth >= 2 * top.maxBitrate; }
    // '' = можно открывать 4K, иначе код причины: решение и подпись в меню из одной функции
    function aqWhy(top) {
      const s = S.engine.stats();
      if (AQ.busy.size) return 'gpu';
      if (AQ.calm < AQ.rest) return 'rest';
      if (aqWidth() < AQ_WIDTH) return 'window';
      if (AQ.wide < 3000 || AQ.played < (aqFast(top) ? 5000 : 20000)) return 'early';
      if (!s || !(s.bandwidth >= 1.1 * top.maxBitrate)) return 'speed4k';
      if (AQ.can === null || AQ.can === 'wait') return 'check';
      return AQ.can === true ? '' : 'decode';
    }
    // доп просит: прежде чем снимать видимое, уйти с 4K. true = ушли
    function aqRelieve(who) {
      const eng = S.engine;
      if (!eng || !eng.setAutoTop || eng.mode() !== 'auto' || AQ.top <= MAX_NOMINAL || eng.currentQuality() <= MAX_NOMINAL) return false;
      AQ.good = 0;
      aqRest(AQ_REST[Math.min(AQ.fails++, AQ_REST.length - 1)]);
      aqTopSet(MAX_NOMINAL, 'видеокарта: ' + jrText(who), true);
      return true;
    }
    // доп что-то снял или еле успевает (true), справляется или не следит (false, null)
    function aqBusy(who, on) {
      if (on) AQ.busy.add(who);
      else if (AQ.busy.delete(who) && !AQ.busy.size) aqRest(Math.max(AQ.rest, AQ_REST[0]));
    }
    // about4k(f): доп отдаёт слова о картинке 4K, меню «Качество» спрашивает их, пока открыто
    api.quality = Object.freeze({ relieve: aqRelieve, busy: aqBusy, fresh: aqFresh, about4k(f) { AQ.about4k = f; } });
