//! наушники, медиаклавиши, «Сейчас играет»
    // ---------- Media Session: AirPods, медиаклавиши (F8), Now Playing ----------
    // Кнопка наушника / F8 идёт в Chrome как действие Media Session. Если у страницы есть свои обработчики (родной Vidstack на Kinopub
    // регистрирует play/pause/seek* на МЕСТНОМ `media-player`, который у нас погашен и ничего не играет), Chrome вызывает их, а не
    // пауза нашего <video>: нажатие уходило в пустоту. Пока плеер наш, обработчики страницы на эти действия не принимаем (помним,
    // вернём при stop), метаданные и playbackState страницы тоже, а свои ставим сами: play/pause/перемотка/пред. и след. серия.
    const MS = { on: false, real: null, page: {}, meta: undefined, state: undefined, protoSA: null, descM: null, descS: null, bound: false, parked: false, install: null, logs: [], timer: 0, want: null };
    // журнал последних команд Media Session (для отладки: window.__uniplayer.msLog()); при up-debug=1 ещё и в консоль
    function msLog(kind, info) {
      const e = { t: Date.now(), kind, ...info };
      MS.logs.push(e); if (MS.logs.length > 80) MS.logs.shift();
      log('mediaSession', kind, info || '');
    }
    api.msLog = () => MS.logs.slice();
    const MS_ACTIONS = ['play', 'pause', 'seekbackward', 'seekforward', 'seekto', 'previoustrack', 'nexttrack', 'stop'];
    function msSession() { try { return W.navigator && W.navigator.mediaSession; } catch (e) { return null; } }
    function msGuard(on) {
      const ms = msSession(), proto = W.MediaSession && W.MediaSession.prototype;
      if (!ms || !proto) return;
      if (on) {
        if (MS.on) return;
        MS.on = true;
        MS.protoSA = Object.getOwnPropertyDescriptor(proto, 'setActionHandler');
        MS.real = proto.setActionHandler;
        MS.descM = Object.getOwnPropertyDescriptor(proto, 'metadata');
        MS.descS = Object.getOwnPropertyDescriptor(proto, 'playbackState');
        try {
          Object.defineProperty(proto, 'setActionHandler', { ...MS.protoSA, value: function (a, f) {
            if (MS.on && MS_ACTIONS.indexOf(a) >= 0) { MS.page[a] = f; return undefined; }
            return MS.real.apply(this, arguments);
          } });
          if (MS.descM && MS.descM.set) Object.defineProperty(proto, 'metadata', { ...MS.descM, set(v) { if (MS.on) MS.meta = v; else MS.descM.set.call(this, v); } });
          if (MS.descS && MS.descS.set) Object.defineProperty(proto, 'playbackState', { ...MS.descS, set(v) { if (MS.on) MS.state = v; else MS.descS.set.call(this, v); } });
        } catch (e) { warn('Media Session: перехват не поставлен', e); }
      } else {
        if (!MS.on) return;
        MS.on = false;
        try {
          if (MS.protoSA) Object.defineProperty(proto, 'setActionHandler', MS.protoSA);
          if (MS.descM) Object.defineProperty(proto, 'metadata', MS.descM);
          if (MS.descS) Object.defineProperty(proto, 'playbackState', MS.descS);
          for (const a of MS_ACTIONS) { if (MS.bound || MS.page[a] !== undefined) MS.real.call(ms, a, MS.page[a] || null); }
          if (MS.meta !== undefined) MS.descM.set.call(ms, MS.meta); else if (MS.bound) MS.descM.set.call(ms, null);
          if (MS.state !== undefined) MS.descS.set.call(ms, MS.state); else if (MS.bound) MS.descS.set.call(ms, 'none');
        } catch (e) { /* ignore */ }
        MS.page = {}; MS.bound = false;
      }
    }
    function msSet(a, f) { const ms = msSession(); if (!ms || !MS.on || !MS.real) return; try { MS.real.call(ms, a, f); } catch (e) { /* действие не поддерживается */ } }
    function msMeta(media) {
      const ms = msSession();
      if (!ms || !MS.on || MS.parked || !MS.bound || !MS.descM || !MS.descM.set || !W.MediaMetadata) return;
      try {
        const init = { title: media.title || D.title || '', artist: W.location.hostname.replace(/^www\./, '') };
        if (media.poster) init.artwork = [{ src: String(media.poster) }];
        MS.descM.set.call(ms, new W.MediaMetadata(init));
      } catch (e) { try { MS.descM.set.call(ms, null); } catch (e2) { /* ignore */ } }
      msSet('nexttrack', media.hasNext && S.adapter.next ? () => { msLog('nexttrack', {}); goNext(0, 0); } : null);
      msSet('previoustrack', media.hasPrev && S.adapter.next ? () => { msLog('previoustrack', {}); goNext(1, 0); } : null);
    }
    function msBind(art) {
      const ms = msSession();
      if (!ms || !MS.on || !MS.real || MS.bound) return;
      MS.bound = true;
      const v = S.video;
      const seekTo = (t) => { if (!isFinite(t)) return; S.gesture = performance.now(); art.currentTime = Math.min((v.duration || 1e9) - 0.5, Math.max(0, t)); };
      // play/pause склеиваем: команды, пришедшие чаще чем раз в 250 мс (система при смене маршрута звука, диктовка, дребезг кнопки),
      // сводятся к последней, и если она совпала с текущим состоянием, плеер не трогается. Одиночное нажатие применяется через 250 мс.
      const want = (name) => {
        msLog(name, { paused: v.paused, t: Math.round(v.currentTime) });
        if (OM.hold) { OM.play = name === 'play'; awUser(); return; }   // «Как было в оригинале» переключается: фильм пустит она сама
        MS.want = name;
        awUser();   // нажал сам, пока был в другом окне: «пауза при уходе» больше не вмешивается
        if (MS.timer) return;
        MS.timer = setTimeout(() => {
          MS.timer = 0;
          const w = MS.want; MS.want = null;
          if (S.destroyed) return;
          if (w === 'pause' && !v.paused) { try { art.pause(); } catch (e) { /* ignore */ } }
          else if (w === 'play' && v.paused) { try { const p = art.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore */ } }
          else msLog('noop', { w, paused: v.paused });
        }, 250);
      };
      MS.install = () => {   // повторный вызов после park безопасен: действия заменяются
        msSet('play', () => want('play'));
        msSet('pause', () => want('pause'));
        msSet('seekbackward', (d) => { msLog('seekbackward', {}); seekTo(v.currentTime - (d && d.seekOffset > 0 ? d.seekOffset : 10)); });
        msSet('seekforward', (d) => { msLog('seekforward', {}); seekTo(v.currentTime + (d && d.seekOffset > 0 ? d.seekOffset : 10)); });
        msSet('seekto', (d) => { msLog('seekto', { to: d && d.seekTime }); if (d && typeof d.seekTime === 'number') seekTo(d.seekTime); });
      };
      MS.install();
      const state = (st) => { if (MS.on && !MS.parked && MS.descS && MS.descS.set) { try { MS.descS.set.call(ms, st); } catch (e) { /* ignore */ } } };
      const pos = () => {
        const d = v.duration;
        if (MS.parked || !(d > 0) || !isFinite(d) || !ms.setPositionState) return;
        try { ms.setPositionState({ duration: d, playbackRate: v.playbackRate || 1, position: Math.min(Math.max(0, v.currentTime), d) }); } catch (e) { /* ignore */ }
      };
      art.on('video:playing', () => { state('playing'); pos(); });
      art.on('video:pause', () => { state('paused'); pos(); });
      art.on('video:ended', () => { state('paused'); });
      for (const ev of ['video:loadedmetadata', 'video:seeked', 'video:ratechange', 'video:durationchange']) art.on(ev, pos);
      if (S.media) msMeta(S.media);
    }
    // плеер ушёл со страницы фильма: система не должна видеть ни фильма, ни кнопок; перехват обработчиков страницы остаётся
    function msPark() {
      MS.parked = true;
      if (MS.timer) { clearTimeout(MS.timer); MS.timer = 0; }
      MS.want = null;
      const ms = msSession();
      if (!ms || !MS.on || !MS.bound) return;
      for (const a of MS_ACTIONS) msSet(a, null);
      try { if (MS.descM && MS.descM.set) MS.descM.set.call(ms, null); } catch (e) { /* ignore */ }
      try { if (MS.descS && MS.descS.set) MS.descS.set.call(ms, 'none'); } catch (e) { /* ignore */ }
      try { if (ms.setPositionState) ms.setPositionState(); } catch (e) { /* ignore */ }
    }
    function msResume() {
      MS.parked = false;
      if (MS.bound && MS.install) MS.install();
    }
