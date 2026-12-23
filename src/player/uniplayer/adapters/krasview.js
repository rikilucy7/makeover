//! адаптер Krasview: данные страницы, захват у родного плеера, серии
  // ---------- Krasview (zseek.ru, smartkino.ru, sersoap.ru, hlamer.ru, qanime.ru) ----------
  // Родной плеер: mediaelement + Shaka 2.3. Страница вызывает video_Init(base64(JSON), vast, 0): JSON содержит
  // адрес .mpd (url), запасной mp4 (url2), озвучки (audio, audio_info), субтитры (tracks), главы (marks),
  // серию (channel, i, forward) и т. п. Мы подменяем window.video_Init: родной плеер не стартует, ничего не грузит.
  const krasview = (() => {
    const HOST = /*@addr kv.playerHostsRe*/;
    const natKey = () => 'up-native:' + W.location.pathname;
    let pageVideoId = null;
    let orig = null;          // родной video_Init
    let origArgs = null;
    let current = null;       // последний media
    let mAcc = 0, mLast = 0, mT0 = 0, watchedSent = false;   // учёт «просмотрено», как у родного

    const isNativeHere = () => { try { return W.sessionStorage.getItem(natKey()) === '1'; } catch (e) { return false; } };
    const stripTitle = () => (D.title || '').replace(/\s+смотреть онлайн.*$/i, '').replace(/\s+субтитры$/i, '').replace(/\s*\|.*$/, '').trim();
    const nominalSec = (h) => {
      const m = /^#?(\d+):(\d+)(?::(\d+))?$/.exec(h || '');
      if (!m) return null;
      return m[3] !== undefined ? (+m[1] * 60 + +m[2]) * 60 + +m[3] : +m[1] * 60 + +m[2];
    };
    const abs = (u) => { try { return new URL(u, W.location.href).href; } catch (e) { return u; } };

    function savedSub(channel) {
      try { const s = W.sessionStorage.getItem('sub'); if (s) { const [ch, idx] = s.split(':'); if (ch === String(channel)) return idx; } } catch (e) { /* ignore */ }
      return null;
    }
    function savedAudio(channel, n) {
      try {
        const s = W.sessionStorage.getItem('audioTrack');
        if (s) { const [ch, cnt, tr] = s.split(':'); if (ch === String(channel) && String(cnt) === String(n) && +tr > 0) return +tr; }
      } catch (e) { /* ignore */ }
      return 0;
    }

    function normalize(d) {
      const url = d.url, url2 = d.url2;
      const type = /\.mpd(\?|$)/.test(url) ? 'dash' : /\.m3u8(\?|$)/.test(url) ? 'hls' : 'mp4';
      const sources = [{ type, url, mime: type === 'dash' ? 'application/dash+xml' : undefined }];
      if (url2 && url2 !== url && type !== 'mp4') sources.push({ type: 'mp4', url: url2, fallback: true });
      const n = +d.audio || 1;
      let audios = null;
      if (n > 1) {
        audios = [];
        const info = d.audio_info || {};
        for (let i = 1; i <= n; i++) {
          audios.push({
            id: 'au' + i, n: i, label: info[i - 1] || info[String(i - 1)] || ('Дорожка ' + i),
            url: type === 'mp4' ? url + (i > 1 ? '?stream=' + i : '') : undefined,   // не DASH: озвучка = отдельный адрес
          });
        }
      }
      const want = +d.track > 0 ? +d.track : savedAudio(d.channel, n);
      const audioId = audios ? 'au' + (want > 0 && want <= n ? want : 1) : (type === 'dash' ? 'au1' : null);
      const subtitles = (d.tracks || []).map((t, i) => ({ id: String(i), label: t.label || ('Субтитры ' + (i + 1)), url: abs(t.src), format: /\.vtt(\?|$)/.test(t.src) ? 'vtt' : 'srt', default: !!(+t.default) }));
      const chapters = (d.marks || []).map((m) => ({ time: parseFloat(m.t) || 0, title: m.c || '' })).filter((c) => c.time > 0);
      return {
        // заголовок страницы описывает только саму страницу; у серии, пришедшей в ответе на «вперёд/назад», его нет
        id: String(d.v_id), title: String(d.v_id) === String(pageVideoId) ? stripTitle() : '', poster: d.image || '', duration: +d.duration || 0,
        sources, audios, audioId, subtitles, chapters,
        hasNext: !!(d.next || d.channel), hasPrev: !!(d.next || d.channel), forward: +d.forward === 1,
        raw: d,
      };
    }

    function decode(b) { return JSON.parse(W.atob(b)); }

    // ---- родной плеер запустился раньше нас ----
    // Скрипты расширения приходят на страницу не сразу (Violentmonkey: обычно 30–70 мс, после сна его фонового процесса дольше). Если сайт
    // ответил на /ajax/video_src быстрее, video_Init уже отработал и перехватывать нечего. Признак: он первым делом пишет все поля данных
    // атрибутами в #video-flash. Озвучки и субтитры в атрибутах теряются («[object Object]»), поэтому данные берём там же, где страница
    // (base64 в её inline-скрипте), а адреса потока из атрибутов: они свежее. Родной до «играть» ничего не качает, прячем и глушим его.
    let late = false, lateCss = null;
    function lateData(v) {
      const id = v.getAttribute('v_id');
      for (const s of D.scripts) {
        if (s.src || s.textContent.indexOf('video_Init') < 0) continue;
        for (const m of s.textContent.matchAll(/['"](eyJ[A-Za-z0-9+/=]{20,})['"]/g)) {
          try {
            const d = decode(m[1]);
            if (String(d.v_id) !== id) continue;
            for (const k of ['url', 'url2']) if (v.hasAttribute(k)) d[k] = v.getAttribute(k);
            if (d.url) return d;
          } catch (e) { /* не те данные */ }
        }
      }
      return null;
    }
    const lateWas = new Map();   // родное видео -> был ли звук выключен до нас: вернуть, если наш плеер упадёт
    const lateGuard = (e) => {
      const v = e.target;
      if (!(v instanceof W.HTMLMediaElement) || v.closest('#uniplayer') || !v.closest('#html5-container, #video-container')) return;
      if (!lateWas.has(v)) lateWas.set(v, v.muted);
      try { v.muted = true; v.pause(); } catch (err) { /* ignore */ }
    };
    function lateKill() {
      lateCss = D.createElement('style');
      lateCss.textContent = '#video-container .mejs-container{display:none!important}';
      (D.head || D.documentElement).appendChild(lateCss);
      for (const n of ['play', 'playing']) D.addEventListener(n, lateGuard, true);
      for (const v of D.querySelectorAll('#video-container video, #video-container audio')) if (!v.paused) lateGuard({ target: v });
    }
    function lateBack() {
      if (lateCss) lateCss.remove();
      for (const n of ['play', 'playing']) D.removeEventListener(n, lateGuard, true);
      for (const [v, muted] of lateWas) { try { v.muted = muted; const p = v.play(); if (p) p.catch(() => {}); } catch (e) { /* ignore */ } }   // сюда попадает только то, что играло
      lateWas.clear();
      try { const S = W.Static, p = S && S.player; if (p && p.__up) { delete S.player; S.player = p.__up(); } } catch (e) { /* ignore */ }
    }

    // ----- шапка страницы видео -----
    // Рисует её раскладка «Krasview: редизайн» (#kvl-head: h1, .kvl-orig, .kvl-ep, .kvl-chips), и не один раз (сначала по странице
    // видео, потом по странице канала). Название, оригинал и плашки уезжают на плеер (media.head), шапка остаётся в документе, только
    // не видна. Нет раскладки: ничего не меняется. На загрузке шапка не мелькает: прячем до сборки плеера (не дольше 4 с).
    let headWatch = null, holdHead = null;
    const plain = (n) => (n ? n.textContent.replace(/\s+/g, ' ').trim() : '');
    function readHead() {
      const box = D.getElementById('kvl-head');
      const title = plain(box && box.querySelector('.kvl-title'));
      if (!title) return null;
      const tags = [...box.querySelectorAll('.kvl-chips > .kvl-chip')].filter((n) => plain(n)).map((n) => ({
        text: plain(n), href: n.getAttribute('href') || undefined, kind: n.classList.contains('acc') ? 'accent' : n.classList.contains('age') ? 'age' : undefined,
      }));
      return { title, original: plain(box.querySelector('.kvl-orig')), episode: plain(box.querySelector('.kvl-ep')), tags };
    }
    // номер серии из ответа /ajax/serie_next|video_next: подписи в нём может не быть, тогда из адреса серии
    // (/video/<id>-Nazvanie-15.sezon.21.seriya.Podzagolovok)
    function episodeFrom(d) {
      for (const v of Object.values(d)) {
        const m = typeof v === 'string' && (/(\d+)\s*сезон\D{0,5}?(\d+)\s*сери/i.exec(v) || /сезон\s*(\d+)\D{0,5}?серия\s*(\d+)/i.exec(v));
        if (m) return 'Сезон ' + m[1] + ' · Серия ' + m[2];
      }
      const u = /(?:(\d+)\.sezon\.)?(\d+)\.seriya/i.exec(String(d.href || ''));
      return u ? (u[1] ? 'Сезон ' + u[1] + ' · ' : '') + 'Серия ' + u[2] : '';
    }
    // другая серия, открытая внутри плеера: название и плашки те же только в пределах канала
    function headFor(d) {
      if (String(d.v_id) === String(pageVideoId)) return readHead();
      if (!current || !d.channel || String(d.channel) !== String(current.raw.channel)) return null;
      const h = readHead();
      if (h) h.episode = episodeFrom(d);
      return h;
    }
    function watchHead(c) {
      const update = () => {
        const m = c.state.media;
        if (!m || !current || String(current.raw.v_id) !== String(pageVideoId) || String(m.id) !== String(pageVideoId)) return;
        m.head = readHead();
        c.headRefresh();
      };
      const own = () => {
        const box = D.getElementById('kvl-head');
        if (!box) return false;
        headWatch = new MutationObserver(update);
        headWatch.observe(box, { childList: true, subtree: true });
        update();
        return true;
      };
      if (headWatch || own()) return;
      // раскладка ещё не нарисовала: ждём блок, но не весь фильм
      headWatch = new MutationObserver(() => { const w = headWatch; if (D.getElementById('kvl-head')) { w.disconnect(); own(); } });
      headWatch.observe(D.documentElement, { childList: true, subtree: true });
      const stop = () => setTimeout(() => { if (headWatch && !D.getElementById('kvl-head')) headWatch.disconnect(); }, 3000);
      if (D.readyState === 'complete') stop(); else W.addEventListener('load', stop, { once: true });
    }
    function pageHead(hidden) {
      const box = D.getElementById('kvl-head');
      if (!box) return;
      if (hidden && !D.getElementById('up-kv-head')) {
        const st = D.createElement('style');
        st.id = 'up-kv-head';
        st.textContent = '#kvl-head.up-head-off{position:absolute!important;width:1px!important;height:1px!important;margin:-1px!important;padding:0!important;'
          + 'overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important}';
        (D.head || D.documentElement).appendChild(st);
      }
      box.classList.toggle('up-head-off', hidden);
      box.inert = hidden;   // ссылки шапки теперь на плеере: невидимые копии не должны брать фокус
    }
    const releaseHead = () => { if (holdHead) holdHead.remove(); holdHead = null; };
    function holdPageHead() {
      holdHead = D.createElement('style');
      holdHead.textContent = '#kvl-head:not(.up-head-off){visibility:hidden!important}';
      (D.head || D.documentElement).appendChild(holdHead);
      setTimeout(releaseHead, 4000);
      // video_Init мог не прийти вовсе (удалённое видео). Запас после load: ответ /ajax/video_src иногда приходит позже него
      W.addEventListener('load', () => setTimeout(releaseHead, 1000), { once: true });
    }

    const adapter = {
      id: 'krasview',
      menuLabel: 'Свой плеер', enabledKey: 'enabled', enabledDefault: true, hoverPrewarm: 'full',
      host(loc) { return HOST.test(loc.hostname); },
      match(loc) { return HOST.test(loc.hostname) && /^\/video\/\d+/.test(loc.pathname); },
      isNativeHere,
      setNativeHere(on) { try { if (on) W.sessionStorage.setItem(natKey(), '1'); else W.sessionStorage.removeItem(natKey()); } catch (e) { /* ignore */ } },
      // тема сайта (скрипт krasview-theme ставит html[data-kvt=dark|light])
      siteTheme() { const v = D.documentElement.getAttribute('data-kvt'); return v === 'light' || v === 'dark' ? v : null; },

      boot(c) {
        // родной уже запущен: менеджер скриптов отдал нас странице позже, чем ответил сайт
        const f0 = D.getElementById('video-flash');
        if (f0 && f0.hasAttribute('v_id')) {
          const d = lateData(f0);
          if (!d) { warn('родной плеер успел раньше, данных страницы нет: не трогаю его'); return false; }
          log('родной плеер успел раньше, забираю страницу');
          late = true;
          try { take(c, d); } catch (e) { warn('свой плеер не поднялся, остаётся родной:', e); adapter.restoreNative(); return false; }
          return true;
        }
        holdPageHead();
        // video_Init объявляет krasview.min.js, он выполняется раньше инлайн-скрипта страницы: подменяем перед вызовом.
        const ensure = () => {
          const f = W.video_Init;
          if (typeof f !== 'function' || f.__up) return false;
          orig = f;
          const wrapped = function (b, vast, o) {
            let d = null;
            try { d = decode(b); } catch (e) { warn('данные страницы не разобрались, родной плеер:', e); }
            if (!d || !d.url) { releaseHead(); return f.apply(this, arguments); }   // родной плеер: название сразу
            origArgs = [this, arguments];
            try { take(c, d, o); } catch (e) { warn('свой плеер не поднялся, возвращаю родной:', e); adapter.restoreNative(); }
          };
          wrapped.__up = true;
          W.video_Init = wrapped;
          log('video_Init перехвачен');
          return true;
        };
        const XP = W.XMLHttpRequest.prototype;
        const open = XP.open;
        XP.open = function (m, u) {
          try {
            if (typeof u === 'string' && /*@addr kv.videoSrcRe*/.test(u)) {
              ensure();
              this.addEventListener('readystatechange', () => { if (this.readyState === 4) ensure(); });
            }
          } catch (e) { /* ignore */ }
          return open.apply(this, arguments);
        };
        // скрипт мог загрузиться позже начала разбора страницы: добираем по DOM
        const mo = new MutationObserver(() => { if (ensure()) mo.disconnect(); });
        mo.observe(D, { childList: true, subtree: true });
        D.addEventListener('DOMContentLoaded', () => { ensure(); mo.disconnect(); }, { once: true });
        return true;
      },

      mountPoint() {
        const parent = D.getElementById('html5-container') || D.getElementById('video-container');
        // data-ratio у сайта = высота/ширина кадра (0.42 у широкоформатного фильма); родной плеер брал высоту из него
        const ratio = parseFloat(parent && parent.getAttribute('data-ratio')) || 0;
        return { parent, hide: [D.getElementById('video-flash')], ratio: ratio > 0.2 && ratio < 1.5 ? ratio : 0 };
      },
      pageHead,
      killNative() {
        releaseHead();   // сразу за этим ядро рисует блок и прячет шапку само, в той же задаче
        // родной <video id="video-flash"> без src и скрыт; Static.player подменяем коротким двойником, чтобы работали ссылки на время в комментариях
        try {
          const S = W.Static;
          if (late) lateKill();
          if (S) {
            const art = () => core.state.art;
            let nat = S.player;   // уже запущенный родной запишет себя сюда позже: запоминаем, но отдаём двойника
            const twin = {
              get paused() { return art().video.paused; },
              get media() { return art().video; },
              isFullScreen: false,
              setCurrentTime(t) { S.gesture = performance.now(); art().currentTime = t; },
              getCurrentTime() { return art().currentTime; },
              load() { return Promise.resolve(); },
              play() { return art().play(); },
              pause() { art().pause(); },
              setPlayerSize() {},
              setMuted(m) { art().muted = !!m; },
            };
            if (late) { twin.__up = () => nat; Object.defineProperty(S, 'player', { get: () => twin, set(v) { nat = v; }, enumerable: true, configurable: true }); }
            else S.player = twin;
          }
        } catch (e) { /* ignore */ }
      },
      restoreNative() {
        try { core.stop(); } catch (e) { /* ignore */ }
        releaseHead();
        if (headWatch) headWatch.disconnect();
        if (late) { lateBack(); return; }   // родной уже собран, его достаточно показать
        if (orig && origArgs) { try { orig.apply(origArgs[0], origArgs[1]); } catch (e) { warn(e); } }
      },

      getPosition(media, opts) {
        const d = media.raw;
        const h = nominalSec(W.location.hash);
        if (h != null) return { startAt: h, autoplay: true };
        if (opts && opts.first === false) return { startAt: 0, autoplay: false };
        if (d.play) return { startAt: 0, autoplay: true };
        let p = 0;
        try { p = parseFloat(W.localStorage.getItem('pos' + media.id)) || 0; } catch (e) { /* ignore */ }
        const dur = media.duration;
        // как get_Position сайта: у самого конца позицию не продолжают
        if (dur && ((dur > 150 && p > dur - 30) || (dur <= 150 && p > dur - 15))) p = 0;
        return { startAt: p > 0 ? p : 0, autoplay: false };
      },

      savePosition(media, t, dur) {
        t = Math.floor(t);
        const id = media.id;
        const S = W.Static;
        if (S && S.sock) { try { S.sock.send({ action: 'video_upd_pos', video_id: +id, time: t }); } catch (e) { /* ignore */ } }
        else if (!watchedSent) {
          // как у родного: смотрел больше 30% длительности (по реально просмотренному времени) = «просмотрено»
          const now = Date.now() / 1000;
          if (mT0 === 0) { mT0 = now; mLast = t; }
          if (t > mLast && t - mLast <= now - mT0 + 1) mAcc += t - mLast;
          if (media.duration && mAcc > 0.3 * media.duration && media.raw.href) {
            watchedSent = true;
            // отметка «просмотрено» самого Krasview: такой же запрос шлёт родной плеер сайта. Строка в btoa — постоянная из его кода, а не ваш ключ
            try { W.fetch(media.raw.href + '?watched=' + W.btoa(id + 'm4Wa9rGCSeu4T95G'), { credentials: 'same-origin' }).catch(() => {}); } catch (e) { /* ignore */ }
          }
          mT0 = now;
        }
        mLast = t;
        try { W.localStorage.setItem('pos' + id, String(t)); } catch (e) { /* ignore */ }
      },

      saveAudio(media, a) {
        const n = (a && a.n) || +String(a.id).replace(/\D/g, '') || 1;
        try { W.sessionStorage.setItem('audioTrack', media.raw.channel + ':' + (+media.raw.audio || 1) + ':' + n); } catch (e) { /* ignore */ }
      },
      initialSubtitle(media) {
        const saved = savedSub(media.raw.channel);
        if (saved != null) return saved === 'none' ? null : String(saved);
        const s = media.subtitles.find((x) => x.default);
        return s ? s.id : null;
      },
      saveSubtitle(media, s) {
        try { W.sessionStorage.setItem('sub', media.raw.channel + ':' + (s ? s.id : 'none')); } catch (e) { /* ignore */ }
      },

      // «вперёд/назад»: те же запросы, что у родного плеера
      async next(media, dir, auto) {
        const d = media.raw;
        let url, q;
        if (d.next) { url = /*@addr kv.videoNext*/; q = { video_id: d.v_id, direction: dir, auto }; }
        else if (d.channel && !(auto && +d.forward !== 1)) { url = /*@addr kv.serieNext*/; q = { idx: d.i, channel: d.channel, direction: dir, auto }; }
        else return null;
        const r = await W.fetch(url + '?' + new URLSearchParams(q), { credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } });
        let e = null;
        try { e = JSON.parse(await r.text()); } catch (err) { /* пустой ответ: серий дальше нет */ }
        if (!e || e.error) return null;
        const track = core.state.currentAudio ? +String(core.state.currentAudio).replace(/\D/g, '') : 0;
        const redirect = e.href ? e.href + '?play' + (track ? '&track=' + track : '') : null;
        let nm = null;
        if (e.url) {
          const nd = Object.assign({}, e, { forward: d.forward });
          nd.track = track || undefined;
          if (!nd.audio_info && d.audio_info && String(d.channel) === String(nd.channel)) nd.audio_info = d.audio_info;   // в ответе названий озвучек нет
          nm = normalize(nd);
          nm.head = headFor(nd);
          mAcc = 0; mT0 = 0; mLast = 0; watchedSent = false;
        }
        return nm || redirect ? { media: nm, redirect } : null;
      },
      navigate(u) { if (typeof W.redirect === 'function') W.redirect(u); else W.location.assign(u); },
      onFullscreen(media, on, pendingHref) {
        // как у родного: после просмотра другой серии во весь экран страницу переключаем на её адрес
        if (!on && media && String(media.raw.v_id) !== String(pageVideoId) && media.raw.href) adapter.navigate(media.raw.href);
      },
    };

    function take(c, d, o) {
      pageVideoId = d.v_id;
      const media = normalize(d);
      media.head = readHead();
      current = media;
      c.api.claimed = true;
      c.start(adapter, media).catch((e) => {
        warn('свой плеер не поднялся, возвращаю родной:', e && e.message);
        c.api.failed = String(e && e.message);
        adapter.restoreNative();
      });
      watchHead(c);
    }
    return adapter;
  })();
