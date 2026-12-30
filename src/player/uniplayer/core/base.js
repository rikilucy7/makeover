//! ссылки на библиотеки, качества, скорости, API для дополнений (__uniplayer)
    // Ссылки берём сразу при запуске: страница позже подгружает СВОЙ Shaka 2.3 и затирает window.shaka
    const lib = {
      art: (typeof Artplayer !== 'undefined' ? Artplayer : W.Artplayer) || null,
      shaka: (typeof shaka !== 'undefined' ? shaka : W.shaka) || null,
      hls: (typeof Hls !== 'undefined' ? Hls : W.Hls) || null,   // hls.js 1.7 (@require); без него (или без MSE) HLS играет Shaka
    };

    const BUFFER_GOAL = 40;       // секунд, как у родного (30) с запасом
    const MAX_NOMINAL = 1080;     // «лучшее» качество: не выше
    const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
    const LADDER = [[3840, 2160], [2560, 1440], [1920, 1080], [1280, 720], [854, 480], [640, 360], [426, 240]];
    const nominalOf = (w, h) => {
      for (const [lw, lh] of LADDER) if (w >= lw * 0.93 || h >= lh * 0.93) return lh;
      return h || 0;
    };
    const ladderW = (n) => (LADDER.find((x) => x[1] === n) || [99999])[0];

    // сколько секунд буфера впереди текущего места
    function bufAhead(v) {
      const t = v.currentTime, b = v.buffered;
      for (let i = 0; i < b.length; i++) if (b.start(i) <= t + 0.5 && b.end(i) > t) return b.end(i) - t;
      return 0;
    }

    // ---------- API для улучшалок ----------
    const handlers = {};
    const myVersion = () => (typeof R === 'object' && R.version) || VERSION;      // версия скрипта, какой её видит Violentmonkey
    const api = {
      addons: {},                               // версии допов, отмечаются сами (addon.js)
      version: VERSION, claimed: false, ready: false, video: null, root: null, art: null, media: null, source: null,
      on(n, f) { (handlers[n] || (handlers[n] = [])).push(f); return api; },
      off(n, f) { handlers[n] = (handlers[n] || []).filter((x) => x !== f); return api; },
      emit(n, detail) {
        for (const f of (handlers[n] || []).slice()) { try { f(detail); } catch (e) { warn('handler', n, e); } }
        try { W.dispatchEvent(new CustomEvent('uniplayer:' + n, { detail })); } catch (e) { /* ignore */ }
      },
      addButton(o) { return moreAdd(o); },      // core/more.js
    };
