//! адаптер Kinopub: данные страницы, позиция, «просмотрено», серии
  // ---------- Kinopub (адрес задаётся в настройках) ----------
  // Родной плеер сайта (shark/player.min.js): Vidstack + hls.js, `<media-player id=player>` внутри `div.player-shell`, ничего не
  // качает до нажатия «играть» (preload=none, load=play). Данные: inline-скрипт кладёт window.PLAYER_PLAYLIST (записи текущего сезона:
  // manifest, id, media_id, title, episode_title, poster, duration, season, episode, completed, marktime), PLAYER_START_INDEX,
  // PLAYER_ITEM_ID, PLAYER_SEASONS [{season, season_id, count, allWatched}], PLAYER_CURRENT_SEASON. Остальные сезоны:
  // GET /item/playlist?id=<item>&season=<n> -> {success, episodes, firstUnwatchedIndex}. Всё остальное делаем как родной плеер:
  //  - позиция: POST /item/media-marktime (form: media_id, time, <csrf-param>=<csrf-token> из meta; заголовок X-CSRF-Token;
  //    credentials include), не раньше 60 с и не чаще раза в 10 с на media_id; раз в 15 с при игре, на паузе, при смене серии,
  //    на pagehide / visibility hidden (sendBeacon без проверки 10 с);
  //  - «просмотрено»: в конце POST /item/update-watching (media_id, c=1, csrf), в записи completed=1, marktime=0;
  //  - выбор озвучки и субтитров в localStorage vp_audio_<id записи> / vp_subs_<id записи>: `id:<id дорожки>` | `lang:xx` | `index:N`
  //    (субтитры ещё `off`); автопереход vp_autoplay_next ('0' / 'false' = выкл); адрес страницы обновляется на /item/view/<item>/s<S>e<E>.
  // Родную оболочку `.player-shell` мы только прячем (не удаляем: на ней висят обработчики сайта) и глушим `media-player.play()`.
  // По умолчанию адаптер ВКЛЮЧЁН (GM `kp-enabled`, сохранённое false уважается): улучшалки vx, frame и audio пока привязаны к разметке Vidstack и к нему не подключены.
  const kinopub = (() => {
    /*@include ../../../shared/imdb-id.js*/
    const HOST = /(^|\.)(kino\.pub|kino\.watch)$/;
    const testHost = () => DEBUG && /^(localhost|127\.0\.0\.1)$/.test(W.location.hostname);   // стенд: localStorage up-debug=1
    const natKey = () => 'up-native:' + W.location.pathname;
    const MARK_MIN = 60, MARK_DELTA = 10, PERIODIC = 15000;      // как MIN_TIME_BEFORE_SEND, MIN_DELTA_BETWEEN_SENDS и 15 с у родного
    const LS = {
      get(k) { try { return W.localStorage.getItem(k); } catch (e) { return null; } },
      set(k, v) { try { if (v == null) W.localStorage.removeItem(k); else W.localStorage.setItem(k, String(v)); } catch (e) { /* ignore */ } },
    };
    let G = null;          // данные страницы
    let list = [];         // записи текущего сезона (тот же массив, что у родного плеера: marktime/completed в нём обновляются)
    let seasonNo = null;
    const seasonCache = {};
    let holdStyle = null;
    const lastSent = {}, completedSent = {};
    let lastPeriodic = 0;
    const isNativeHere = () => { try { return W.sessionStorage.getItem(natKey()) === '1'; } catch (e) { return false; } };

    // та же проверка для адреса, на который только собираются перейти (мягкий переход)
    const nativeAt = (path) => {
      try { if (typeof R !== 'undefined' && R.nativePage(path)) return true; return W.sessionStorage.getItem('up-native:' + path) === '1'; } catch (e) { return false; }
    };

    // ----- данные страницы -----
    const readGlobals = () => {
      if (!Array.isArray(W.PLAYER_PLAYLIST) || !W.PLAYER_PLAYLIST.length) return null;
      return {
        playlist: W.PLAYER_PLAYLIST, start: W.PLAYER_START_INDEX, itemId: W.PLAYER_ITEM_ID != null ? W.PLAYER_ITEM_ID : null,
        seasons: Array.isArray(W.PLAYER_SEASONS) ? W.PLAYER_SEASONS : [], curSeason: W.PLAYER_CURRENT_SEASON,
        markEp: /*@addr kp.marktime*/, updEp: /*@addr kp.updateWatching*/, listEp: /*@addr kp.playlist*/,
      };
    };
    const meta = (n) => { const m = D.querySelector('meta[name="' + n + '"]'); return m ? m.getAttribute('content') : null; };
    const csrf = () => ({ param: meta('csrf-param') || '_csrf', token: meta('csrf-token') });
    const form = (pairs) => {
      const c = csrf();
      const a = pairs.map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v));
      if (c.token) a.push(encodeURIComponent(c.param) + '=' + encodeURIComponent(c.token));
      return a.join('&');
    };
    const post = (url, body) => {
      const c = csrf();
      const h = { 'Content-Type': 'application/x-www-form-urlencoded' };
      if (c.token) h['X-CSRF-Token'] = c.token;
      return W.fetch(url, { method: 'POST', headers: h, body, credentials: 'include' });
    };

    const seasonNums = () => G.seasons.map((x) => (x && typeof x === 'object' ? x.season : x));
    const adjSeason = (d) => {
      const a = seasonNums(), i = a.findIndex((x) => String(x) === String(seasonNo));
      return i >= 0 && a[i + d] != null ? a[i + d] : null;
    };
    const firstUnwatched = (arr) => { for (let i = 0; i < arr.length; i++) if (arr[i] && Number(arr[i].completed != null ? arr[i].completed : 0) !== 1) return i; return 0; };
    // ----- настройки как у родного плеера -----
    // e.id одинаковый у всех серий сериала (озвучку и субтитры сайт помнит на весь сериал), серию отличает только media_id
    const same = (media) => (e) => String(e.media_id) === media.id;
    const itemKey = (base, e) => base + (e && e.id ? '_' + e.id : '');
    const autoplayNext = () => { const v = LS.get('vp_autoplay_next'); return v == null || (v !== '0' && v !== 'false'); };
    const resumeOf = (e) => {
      if (Number(e.completed != null ? e.completed : 0) === 1 || e.marktime == null) return 0;
      const d = parseInt(e.marktime, 10);
      return !isNaN(d) && d > 0 ? d : 0;
    };

    // высота места под плеер: как у родной оболочки (16:9, но не выше 80% окна)
    let fitHost = null, fitRo = null, fitBound = false;
    const fit = () => { const h = fitHost; if (!h || !h.parentElement) return; const w = h.offsetWidth || h.parentElement.clientWidth; h.style.height = Math.round(Math.min(w * 9 / 16, W.innerHeight * 0.8)) + 'px'; };
    function fitTo(host) {
      fitHost = host;
      fit();
      if (!fitBound) { fitBound = true; W.addEventListener('resize', fit); try { fitRo = new W.ResizeObserver(fit); } catch (e) { /* ignore */ } }
      if (fitRo) { fitRo.disconnect(); fitRo.observe(host.parentElement); }
    }

    // ----- шапка страницы фильма -----
    // .kp-page-head > .kp-head-titles (h1, .kp-head-orig, .kp-chips). Название, оригинал и плашки уезжают на плеер (media.head), шапка
    // остаётся в документе, только не видна: её читают другие скрипты. Есть в ней что-то ещё (кнопки и т. п.): переезжает под плеер.
    const HEAD_OWN = 'h1, .kp-head-orig, .kp-chips';
    const plain = (n) => (n ? n.textContent.replace(/\s+/g, ' ').trim() : '');
    let headMark = null;   // где шапка стояла, пока она под плеером
    function readHead() {
      const box = D.querySelector('.kp-page-head');
      const title = plain(box && box.querySelector('h1'));
      if (!title) return null;
      const tags = [];
      for (const n of box.querySelectorAll('.kp-chips > .kp-chip')) {
        const a = n.matches('a[href]') ? n : n.querySelector('a[href]');
        if (plain(n)) tags.push({ text: plain(n), href: a ? a.getAttribute('href') : undefined, kind: n.classList.contains('kp-chip-accent') ? 'accent' : n.classList.contains('kp-chip-age') ? 'age' : undefined });
      }
      return { title, original: plain(box.querySelector('.kp-head-orig')), tags };
    }
    // у фильма PLAYER_SEASONS = [{ season: 0, count: 1 }]: строки серии нет
    const isSerial = () => list.length > 1 || seasonNums().some((n) => +n > 0);
    const ownTitle = (e) => (e.episode_title && e.episode_title !== e.title ? e.episode_title : '');
    const epLabel = (e, i) => { const n = e.episode != null ? e.episode : i + 1, own = ownTitle(e); return own ? n + '. ' + own : 'Серия ' + n; };
    // соседняя серия, на краю сезона соседний сезон, на краю сериала null
    function nearLabel(i, d) {
      if (list[i + d]) return epLabel(list[i + d], i + d);
      const sn = adjSeason(d);
      return sn != null ? 'Сезон ' + sn : null;
    }
    const HEAD_CSS = '.kp-page-head.up-head-off,.kp-page-head.up-head-rest :is(' + HEAD_OWN + '){position:absolute!important;width:1px!important;height:1px!important;'
      + 'min-height:0!important;margin:-1px!important;padding:0!important;border:0!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important}'
      + '.kp-page-head.up-head-rest{margin:12px 0 16px!important;padding:0!important;border:0!important}'
      + '.kp-page.up-kp-film{margin-top:-12px}';   // отступ main 24px: плеер почти под шапкой сайта
    function headCss() {
      if (D.getElementById('up-kp-head')) return;
      const st = D.createElement('style');
      st.id = 'up-kp-head';
      st.textContent = HEAD_CSS;
      (D.head || D.documentElement).appendChild(st);
    }
    function pageHead(hidden) {
      const head = D.querySelector('.kp-page-head');
      if (!head) return;
      const page = head.closest('.kp-page');
      const done = head.classList.contains('up-head-off') || head.classList.contains('up-head-rest');
      if (hidden === done) return;
      const chips = head.querySelector('.kp-chips');
      if (!hidden) {
        head.classList.remove('up-head-off', 'up-head-rest');
        if (chips) chips.inert = false;
        if (page) page.classList.remove('up-kp-film');
        if (headMark && headMark.parentNode) headMark.replaceWith(head);
        headMark = null;
        return;
      }
      headCss();
      const rest = [...head.querySelectorAll('*')].some((n) => !n.closest(HEAD_OWN)
        && (n.matches('a[href], button, input, select, textarea, [role="button"], [data-bs-toggle]') || (!n.firstElementChild && plain(n) !== '')));
      const player = D.querySelector('.kp-player');
      if (chips) chips.inert = true;   // ссылки плашек теперь на плеере: невидимые копии не должны брать фокус
      if (page) page.classList.add('up-kp-film');
      if (rest && player) {
        headMark = D.createComment('up-head');
        head.before(headMark);
        player.after(head);
        head.classList.add('up-head-rest');
      } else if (!rest) head.classList.add('up-head-off');
    }

    // жанр «Аниме» в сведениях под плеером; undefined, пока страница до них не догрузилась
    function readAnime() {
      const dt = [...D.querySelectorAll('.kp-dl dt')].find((n) => plain(n) === 'Жанр');
      if (dt) return [...dt.nextElementSibling.querySelectorAll('a')].some((a) => plain(a) === 'Аниме');
      return D.readyState === 'loading' ? undefined : false;
    }

    // номер IMDb со страницы фильма; null, пока ссылка не догрузилась
    const readImdb = () => { const a = D.querySelector('a[href*="imdb.com/title/tt"]'); return rikiImdbId(a && a.href); };

    function toMedia(e, i) {
      let anime, imdb;
      const serial = isSerial() && +e.season > 0;
      const t = e.title || '', et = e.episode_title || '';
      const prevEpisode = nearLabel(i, -1), nextEpisode = nearLabel(i, 1);
      const head = readHead();
      if (head && isSerial()) {
        Object.assign(head, { episode: epLabel(e, i), prevEpisode, nextEpisode });
        if (+e.season > 0) head.tags.unshift({ text: 'Сезон ' + e.season });
      }
      return {
        head, id: String(e.media_id), film: String(e.id), get anime() { return (anime ??= readAnime()); },
        get imdb() { return (imdb ??= readImdb()); }, season: serial ? +e.season : 0, episode: serial ? +e.episode || i + 1 : 0, title: t && et ? t + ' — ' + et : (t || et || 'Без названия'),
        coverTitle: t || et || '', coverSub: isSerial() && (e.season != null || e.episode != null) ? 'Сезон ' + (e.season != null ? e.season : 1) + ' · Серия ' + (e.episode != null ? e.episode : 1) + (t && et ? ' — ' + et : '') : (t && et ? et : ''),
        poster: e.poster || e.thumb || '', duration: +e.duration || 0,
        sources: [{ type: 'hls', url: e.manifest }, { type: 'hls', engine: 'shaka', url: e.manifest, fallback: true }],
        audios: null, audioPref: LS.get(itemKey('vp_audio', e)) || null, subtitles: [], subtitlesFromEngine: true,
        hasNext: nextEpisode != null, hasPrev: prevEpisode != null,
        hasList: isSerial(),
        get forward() { return autoplayNext(); },
        startAt: resumeOf(e), index: i, raw: e,
      };
    }

    // ----- позиция и «просмотрено» -----
    function sendMark(e, t, beacon) {
      if (!e.media_id || !(t >= MARK_MIN)) return;
      if (beacon) {
        const body = form([['media_id', e.media_id], ['time', t]]);
        try { if (W.navigator.sendBeacon) { W.navigator.sendBeacon(G.markEp, new W.Blob([body], { type: 'application/x-www-form-urlencoded' })); return; } } catch (err) { /* ignore */ }
        post(G.markEp, body).catch(() => {});
        return;
      }
      const prev = lastSent[e.media_id];
      if (typeof prev === 'number') { const d = t - prev; if (d >= 0 && d < MARK_DELTA) return; }
      lastSent[e.media_id] = t;
      post(G.markEp, form([['media_id', e.media_id], ['time', t]])).catch(() => {});
    }
    // досмотрен весь фильм (все части) или весь сериал: кнопка «Просмотрено» на странице обновляется без перезагрузки
    function tellWatched() {
      const all = list.every((x) => Number(x.completed) === 1) && G.seasons.every((s) => String(s.season) === String(seasonNo) || !!s.allWatched);
      if (all && G.itemId != null) D.dispatchEvent(new W.CustomEvent('kp-player-watched', { detail: String(G.itemId) }));
    }
    function sendCompleted(e, c) {
      if (!e.media_id || completedSent[e.media_id] === c) return;
      completedSent[e.media_id] = c;
      post(G.updEp, form([['media_id', e.media_id], ['c', c]])).then((r) => { if (!r.ok) delete completedSent[e.media_id]; else if (c === 1) tellWatched(); }).catch(() => { delete completedSent[e.media_id]; });
    }

    async function fetchSeason(n, fresh) {
      if (!fresh && seasonCache[n]) return seasonCache[n];
      const g = G;   // пока идёт запрос, могли открыть другой фильм: его кэш сезонов не трогаем
      if (g.itemId == null) return null;
      const r = await W.fetch(g.listEp + '?id=' + encodeURIComponent(g.itemId) + '&season=' + encodeURIComponent(n), { method: 'GET', credentials: 'include' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (G !== g || !(j && j.success && Array.isArray(j.episodes))) return null;
      return (seasonCache[n] = { episodes: j.episodes, firstUnwatchedIndex: j.firstUnwatchedIndex || 0 });
    }

    // серия другого (или этого же) сезона: pick(записи) -> её место в списке
    async function enterSeason(sn, pick) {
      const g = G, d = String(sn) === String(seasonNo) ? { episodes: list } : await fetchSeason(sn);
      const i = G === g && d ? pick(d.episodes) : -1;
      if (!d || !d.episodes[i]) return null;
      list = d.episodes; seasonNo = sn;
      return { media: toMedia(list[i], i) };
    }

    function updateUrl(e) {
      if (!W.history || !W.history.replaceState || !e || G.itemId == null) return;
      const s = e.season != null ? e.season : 1, ep = e.episode != null ? e.episode : 1;
      try { W.history.replaceState(W.history.state, '', /*@addr kp.view*/ + encodeURIComponent(G.itemId) + '/s' + s + 'e' + ep + W.location.search + W.location.hash); } catch (err) { /* ignore */ }
    }

    const adapter = {
      id: 'kinopub',
      menuLabel: 'Свой плеер на Kinopub', enabledKey: 'kp-enabled', enabledDefault: true, hoverPrewarm: 'prepare', soft: true,
      host(loc) { return HOST.test(loc.hostname) || testHost(); },
      match(loc) { return (HOST.test(loc.hostname) || testHost()) && /*@addr kp.viewStartRe*/.test(loc.pathname); },
      isNativeHere,
      setNativeHere(on) { try { if (on) W.sessionStorage.setItem(natKey(), '1'); else W.sessionStorage.removeItem(natKey()); } catch (e) { /* ignore */ } },
      // тема сайта (kinopub-light-theme ставит html[data-bs-theme] и класс tl-light; у сайта data-bs-theme свой, Bootstrap)
      siteTheme() {
        const r = D.documentElement, v = r.getAttribute('data-bs-theme');
        if (v === 'light' || v === 'dark') return v;
        return r.classList.contains('tl-light') ? 'light' : null;
      },

      boot(c) {
        // до сборки плеера родная оболочка невидима (место она занимает), чтобы не мелькала
        holdStyle = D.createElement('style');
        holdStyle.id = 'up-kp-hold';
        // и шапка фильма: она уедет на плеер, убирать её на глазах нельзя
        holdStyle.textContent = '.player-shell:not([data-up-hidden]){visibility:hidden!important}'
          + '.kp-page > .kp-page-head:has(~ .kp-player):not(.up-head-off){visibility:hidden!important}';
        const putHold = () => { const r = D.head || D.documentElement; if (r && !holdStyle.parentNode) r.appendChild(holdStyle); };
        putHold();
        try {
          const on = autoplayNext();
          GM_registerMenuCommand('Kinopub: автопереход на следующую серию: ' + (on ? 'вкл' : 'выкл') + ' (как в настройках сайта)', () => { LS.set('vp_autoplay_next', on ? '0' : '1'); W.location.reload(); });
        } catch (e) { /* ignore */ }
        let done = false, tries = 0;
        const attempt = () => {
          if (done) return true;
          if (!D.querySelector('media-player')) return false;
          const g = readGlobals();
          if (!g) return false;
          done = true;
          take(c, g);
          return true;
        };
        const give = (why) => { if (done) return; done = true; warn('Kinopub: ' + why + ', родной плеер не тронут'); if (holdStyle) holdStyle.remove(); c.api.claimed = false; c.msGuard(false); };
        const mo = new MutationObserver(() => { putHold(); if (attempt()) mo.disconnect(); });
        mo.observe(D, { childList: true, subtree: true });
        D.addEventListener('DOMContentLoaded', () => {
          if (attempt()) { mo.disconnect(); return; }
          const t = setInterval(() => { if (attempt() || ++tries > 40) { clearInterval(t); mo.disconnect(); if (!done) give('данные плеера не найдены'); } }, 100);
        }, { once: true });
        return true;
      },

      pageHead,
      release() { headMark = null; if (fitRo) fitRo.disconnect(); },   // метка осталась бы в старом main
      mountPoint() {
        const mp = D.querySelector('media-player#player') || D.querySelector('media-player');
        const shell = mp.closest('.player-shell') || mp;
        return {
          parent: shell.parentElement, before: shell, hide: [shell],
          // размер как у родной оболочки (её скрипт ставит высоту min(16:9, 80% окна)) и её внешний вид
          mount(host) {
            const cs = W.getComputedStyle(shell);
            for (const k of ['margin', 'borderRadius', 'maxWidth', 'boxShadow']) { host.style[k] = ''; if (cs[k] && cs[k] !== 'none' && cs[k] !== '0px') host.style[k] = cs[k]; }
            host.style.width = '100%';
            fitTo(host);
          },
        };
      },
      killNative() {
        // родной плеер ничего не грузит до play; любое его play() (пробел, Enter, клик по оболочке) делаем пустым и гасим его события
        const mp = D.querySelector('media-player');
        if (mp) {
          try { Object.defineProperty(mp, 'play', { value: () => Promise.resolve(), configurable: true, writable: true }); } catch (e) { /* ignore */ }
          try { mp.muted = true; } catch (e) { /* ignore */ }
        }
        const guard = (e) => {
          const v = e.target;
          if (!(v instanceof W.HTMLVideoElement) || v.closest('#uniplayer') || !v.closest('media-player')) return;
          try { v.muted = true; v.pause(); } catch (err) { /* ignore */ }
        };
        D.addEventListener('play', guard, true);
        D.addEventListener('playing', guard, true);
        if (holdStyle) holdStyle.remove();
      },
      restoreNative() {
        try { core.stop(); } catch (e) { /* ignore */ }
        if (holdStyle) holdStyle.remove();
        const mp = D.querySelector('media-player');
        if (mp) { try { delete mp.play; } catch (e) { /* ignore */ } }
        for (const n of D.querySelectorAll('[data-up-hidden]')) { n.style.removeProperty('display'); n.removeAttribute('data-up-hidden'); }
      },

      getPosition(media) { return { startAt: media.startAt || 0, autoplay: false }; },

      savePosition(media, t, dur, why) {
        const e = media.raw;
        if (why === 'seeked' || why === 'ended') return;
        t = Math.floor(t);
        if (!(t > 0)) return;
        if (why === 'time') {
          if (core.state.video && core.state.video.paused) return;   // как у родного: раз в 15 с только пока играет
          const now = Date.now();
          if (now - lastPeriodic < PERIODIC) return;
          lastPeriodic = now;
        }
        e.marktime = t;                      // как у родного: запись обновляется всегда, на сервер уходит с ограничениями
        sendMark(e, t, why === 'hide');
      },
      onEnded(media) {
        const e = media.raw;
        e.completed = 1; e.marktime = 0;
        sendCompleted(e, 1);
      },

      saveAudio(media, a) {
        const key = a && a.tid != null ? 'id:' + a.tid : (a && a.lang ? 'lang:' + String(a.lang).toLowerCase() : null);
        if (key) LS.set(itemKey('vp_audio', media.raw), key);
      },
      initialSubtitle(media) {
        const key = LS.get(itemKey('vp_subs', media.raw));
        if (!key || key === 'off') return null;
        const subs = media.subtitles || [];
        let m, s = null;
        if ((m = /^id:(.+)$/.exec(key))) s = subs.find((x) => x.id === m[1]);
        else if ((m = /^lang:(.+)$/.exec(key))) s = subs.find((x) => String(x.lang || '').toLowerCase().indexOf(m[1]) === 0);
        else if ((m = /^index:(\d+)$/.exec(key))) s = subs[+m[1]];
        return s ? s.id : null;
      },
      saveSubtitle(media, s) { LS.set(itemKey('vp_subs', media.raw), s ? 'id:' + s.id : 'off'); },

      // следующая / предыдущая серия; за границей сезона загружается соседний (как у родного: вперёд с 1-й серии, назад с последней)
      async next(media, dir) {
        flushLeaving(media);
        const i = list.findIndex(same(media));
        const j = i + (dir ? -1 : 1);
        if (i >= 0 && list[j]) return { media: toMedia(list[j], j) };
        const sn = G.seasons.length ? adjSeason(dir ? -1 : 1) : null;
        if (sn == null) return null;
        return enterSeason(sn, (a) => (dir ? a.length - 1 : 0));
      },
      // соседняя серия того же сезона для сравнения звука: следующая, у последней предыдущая
      neighbor(media) {
        const i = list.findIndex(same(media)), j = list[i + 1] ? i + 1 : i - 1, e = i >= 0 && list[j];
        return e ? { episode: +e.episode || j + 1, url: e.manifest } : null;
      },
      async episodes(media, season) {
        const g = G, sn = season == null ? seasonNo : season;
        const a = String(sn) === String(seasonNo) ? list : ((await fetchSeason(sn)) || {}).episodes;
        if (G !== g || !a) return null;
        return {
          seasons: seasonNums(), season: sn,
          items: a.map((e, i) => ({
            id: String(e.media_id), cur: String(e.media_id) === media.id,
            label: epLabel(e, i),
            seen: Number(e.completed) === 1, at: resumeOf(e),
          })),
        };
      },
      async openEpisode(media, season, id) {
        flushLeaving(media);
        return enterSeason(season, (a) => a.findIndex((e) => String(e.media_id) === id));
      },
      // ссылка протухла: свежая страница, из неё PLAYER_PLAYLIST; записи других сезонов берём у /item/playlist
      async refresh(media) {
        const g = G;
        let e = null;
        try {
          const html = await (await W.fetch(W.location.href, { credentials: 'same-origin', cache: 'no-store' })).text();
          const m = /PLAYER_PLAYLIST\s*=\s*(\[[\s\S]*?\]);\s*window\.PLAYER_START_INDEX/.exec(html);
          if (m) e = JSON.parse(m[1]).find(same(media)) || null;
        } catch (err) { /* ignore */ }
        if (!e && seasonNo != null) { const d = await fetchSeason(seasonNo, true); e = d && d.episodes.find(same(media)); }
        if (!e || G !== g) return null;
        const i = list.findIndex(same(media));
        if (i >= 0) { e.marktime = list[i].marktime; e.completed = list[i].completed; list[i] = e; }
        const fresh = toMedia(e, i >= 0 ? i : 0);
        fresh.audioPref = media.audioPref || fresh.audioPref;
        return fresh;
      },
    };
    const flushLeaving = () => { lastPeriodic = 0; };

    // ----- мягкий переход: фильм открывают без загрузки документа (softnav) -----
    // data = { v: 1, playlist, start, itemId, seasons, curSeason }: разобрано из ответа сервера, код страницы не выполнялся
    function checked(data) {
      const bad = (why) => { throw new Error('мягкий переход: ' + why); };
      const m = /*@addr kp.viewStartIdRe*/.exec(W.location.pathname);
      if (!data || data.v !== 1 || !Array.isArray(data.playlist) || !data.playlist.length) bad('нет списка записей');
      for (const e of data.playlist) if (!e || e.id == null || e.media_id == null || typeof e.manifest !== 'string' || !/^https:/i.test(e.manifest)) bad('неполная запись');
      if (!m || String(data.itemId) !== m[1]) bad('данные не от этой страницы');
      return {
        playlist: data.playlist, start: data.start, itemId: data.itemId, seasons: Array.isArray(data.seasons) ? data.seasons : [], curSeason: data.curSeason,
        markEp: /*@addr kp.marktime*/, updEp: /*@addr kp.updateWatching*/, listEp: /*@addr kp.playlist*/,
      };
    }
    function softApi(c) {
      let failed = false;
      return Object.freeze({
        v: 1,
        // синхронно и ничего не создаёт: готов ли плеер открыть этот адрес
        ready(path) {
          return !failed && typeof path === 'string' && /*@addr kp.viewStartRe*/.test(path) && !nativeAt(path)
            && !D.documentElement.hasAttribute('data-up-stale') && store.get(adapter.enabledKey, adapter.enabledDefault) !== false;
        },
        // промис true: плеер стоит (видео ещё не качается); reject: страницу пусть грузит тот, кто звал
        mount(data) {
          return (async () => {
            const media = adopt(checked(data));
            hookSource(c);
            if (c.state.art) await c.remount(adapter, media);
            else {
              if (mediaKeysOn()) c.msGuard(true);
              await c.start(adapter, media);
            }
            return true;
          })().catch((e) => { failed = true; c.api.failed = String(e && e.message); warn('мягкий переход: плеер не встал:', e && e.message); c.park(); throw e; });
        },
        unmount() { c.park(); },
        // курсор на карточке фильма: разобрать библиотеки заранее, плеер не строится
        prepare() { try { void c.lib.art; void c.lib.hls; } catch (e) { warn('prepare', e); } },
      });
    }
    adapter.softApi = softApi;

    // данные страницы фильма -> media. Всё, что копилось от прошлого фильма, сбрасывается (ключ кэша сезонов = номер сезона)
    function adopt(g) {
      for (const o of [seasonCache, lastSent, completedSent]) for (const k in o) delete o[k];
      lastPeriodic = 0;
      G = g;
      list = g.playlist;
      seasonNo = g.seasons.length ? (g.curSeason || seasonNums()[0]) : (g.curSeason != null ? g.curSeason : null);
      if (g.seasons.length) seasonCache[seasonNo] = { episodes: list, firstUnwatchedIndex: 0 };
      const urlHasEpisode = /\/s\d+e\d+/i.test(W.location.pathname);
      let i;
      if (urlHasEpisode) { i = typeof g.start === 'number' && g.start >= 0 ? g.start : parseInt(g.start, 10); if (isNaN(i) || i < 0) i = 0; }
      else i = firstUnwatched(list);
      i = Math.min(i, list.length - 1);
      return toMedia(list[i], i);
    }
    let hooked = false;
    function hookSource(c) {
      if (hooked) return;
      hooked = true;
      // подготовка по наведению адрес страницы не меняет: он ставится, когда фильм запустили
      c.api.on('source', (d) => { lastPeriodic = 0; if (d && d.media && d.media.raw && !c.state.cold) updateUrl(d.media.raw); });
      c.api.on('started', (d) => { if (d && d.media && d.media.raw) updateUrl(d.media.raw); });
    }
    function take(c, g) {
      const media = adopt(g);
      c.api.claimed = true;
      hookSource(c);
      c.start(adapter, media).catch((e) => {
        warn('свой плеер не поднялся, возвращаю родной:', e && e.message);
        c.api.failed = String(e && e.message);
        adapter.restoreNative();
      });
    }
    return adapter;
  })();
