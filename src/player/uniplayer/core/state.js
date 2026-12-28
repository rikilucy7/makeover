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
    const ICON = {
      eye: '<svg viewBox="0 0 24 24" width="1.35em" height="1.35em" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="1.9"><path d="M2.500 12S6 5.500 12 5.500 21.500 12 21.500 12 18 18.500 12 18.500 2.500 12 2.500 12z"/><circle cx="12" cy="12" r="3"/></g></svg>',
      // «Как было в оригинале»: стрелка назад по кругу и «ор» внутри
      orig: '<svg viewBox="0 0 24 24" width="1.6em" height="1.6em" aria-hidden="true"><path fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" d="M4.2 9.200a8.500 8.500 0 1 0 2.300-3.700"/><path fill="currentColor" d="M3.2 2.800l.5 6.300 6.100-1.200z"/><text x="12.300" y="15.600" text-anchor="middle" font-size="8.600" font-weight="800" font-family="system-ui,-apple-system,Segoe UI,Arial,sans-serif" fill="currentColor">ор</text></svg>',
      play: '<svg viewBox="0.083 0 24 24" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.4-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>',
      // Значки «mic» и «tune» из Lucide (lucide.dev), ISC License, Copyright (c) Lucide Contributors. Permission to use, copy, modify, and/or distribute this software
      // for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
      // THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE.
      mic: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3Z"/><path d="M19 10v2a7 7 0 0 1-14 0v-2"/><path d="M12 19v3"/></svg>',
      tune: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 7h-9M14 17H5"/><circle cx="17" cy="17" r="3"/><circle cx="7" cy="7" r="3"/></svg>',
      away: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M10 9v6M14 9v6"/></svg>',
      // Значки перемотки и серий — по Material Icons (Google, Apache-2.0)
      skipBack: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M11.5 4a8.8 8.8 0 1 1-8.3 8.8M14.6 1 11.3 4l3.3 3"/><text x="12" y="15.7" text-anchor="middle" fill="currentColor" stroke="none" font-size="8.4" font-weight="700" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif">15</text></svg>',
      skipFwd: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="M12.5 4a8.8 8.8 0 1 0 8.3 8.8M9.4 1l3.3 3-3.3 3"/><text x="12" y="15.7" text-anchor="middle" fill="currentColor" stroke="none" font-size="8.4" font-weight="700" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif">15</text></svg>',
      next: '<svg viewBox="0 0 24 24" width="1.6em" height="1.6em" fill="currentColor"><path d="M6 18l8.5-6L6 6v12zM16 6h2v12h-2z"/></svg>',
      prev: '<svg viewBox="0 0 24 24" width="1.6em" height="1.6em" fill="currentColor"><path d="M6 6h2v12H6zm3.5 6l8.5 6V6z"/></svg>',
    };
