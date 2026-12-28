//! состояние плеера и мелкие помощники
    // ---------- состояние ----------
    const S = {
      cover: null, coverMode: store.get('cover', 'dark') === 'blur' ? 'blur' : 'dark', coverGuard: false,
      adapter: null, art: null, video: null, media: null, engine: null, engineType: null, loadToken: 0,
      host: null, moreList: null, soundView: '', armed: true, parked: false, gen: 0, dying: null, started: false, lastSave: 0, fsPending: null, destroyed: false,
      pending: null, warm: null, played: false, sourceIdx: 0, refreshTries: 0, loadAt: -1e9, refreshAt: 0, refreshLog: [], gotChunk: false, startAt: 0, wantPlay: false, seekT: 0, seekAt: -1e9, onSeek: null, rate: 1, quality: store.get('q', 'auto'), subId: null, menus: {}, startedAt: 0, headEl: null, headKey: '',
    };

    const el = (tag, attrs, html) => {
      const e = D.createElement(tag);
      if (attrs) for (const k in attrs) { if (k === 'style') e.style.cssText = attrs[k]; else e.setAttribute(k, attrs[k]); }
      if (html != null) e.innerHTML = html;
      return e;
    };
    const fmt = (t) => {
      t = Math.max(0, Math.floor(t || 0));
      const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
      return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
    };
