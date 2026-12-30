//! запуск плеера, загрузка медиа, прогрев, ошибки
    // =====================================================================================
    // Запуск плеера и загрузка медиа
    // =====================================================================================
    async function start(adapter, media) {
      S.adapter = adapter;
      api.claimed = true;
      D.documentElement.setAttribute('data-up-used', '1');   // после возврата из bfcache страницу перезагрузить (bridge.js)
      if (!lib.art || !(lib.shaka || lib.hls)) throw new Error('библиотеки плеера не загрузились');
      injectCss();
      const mp = adapter.mountPoint();
      if (!mp || !mp.parent) throw new Error('нет места для плеера');
      for (const n of (mp.hide || [])) if (n) { n.style.setProperty('display', 'none', 'important'); n.setAttribute('data-up-hidden', '1'); }
      const host = el('div', { id: 'uniplayer', class: 'up-root' });
      // Высота: родной плеер задавал её скриптом по соотношению сторон кадра (mp.ratio = высота/ширина), делаем так же;
      // нет соотношения и у родителя нет своей высоты: 16:9
      const ownH = mp.parent.getBoundingClientRect().height;
      if (mp.before && mp.before.parentNode === mp.parent) mp.parent.insertBefore(host, mp.before); else mp.parent.appendChild(host);
      S.host = host; paintLook(); rikiTips(host);
      if (mp.mount) mp.mount(host);   // адаптер задаёт размер (Kinopub: как у родной оболочки, 16:9 но не выше 80% окна)
      if (mp.ratio) {
        S.parentEl = mp.parent;
        S.parentStyle = mp.parent.getAttribute('style');
        mp.parent.setAttribute('data-up-box', '');   // height: auto !important в CSS: скрипт сайта может позже вписать в style свою высоту в пикселях
        mp.parent.style.aspectRatio = '1 / ' + mp.ratio;
      } else if (ownH < 120) { host.style.height = 'auto'; host.style.aspectRatio = '16 / 9'; }
      adapter.killNative && adapter.killNative();

      const vol = +store.get('vol', 1);
      const art = new lib.art({
        icons: { loading: loadingIcon(), state: rkIcon('play'), volume: rkIcon('vol', 2), volumeClose: rkIcon('volOff', 2), fullscreenOn: rkIcon('full', 2), fullscreenOff: rkIcon('fullOff', 2) },
        container: host,
        url: media.sources[0].url,
        type: 'up',
        customType: { up: (video) => { attachVideo(video); } },
        poster: media.poster || '',
        volume: isFinite(vol) ? vol : 1,
        muted: !!store.get('muted', false),
        autoplay: false, autoSize: false, autoMini: false, loop: false, flip: false, playbackRate: false, aspectRatio: false,
        screenshot: false, setting: false, hotkey: false, pip: true, mutex: true, backdrop: false, fullscreen: true,
        fullscreenWeb: false, miniProgressBar: false, playsInline: true, lock: false, gesture: false, fastForward: false,
        autoPlayback: false, autoOrientation: false, airplay: true, theme: 'var(--up-accent)', lang: 'ru',
        moreVideoAttr: { crossOrigin: 'anonymous', preload: lazyMode() ? 'none' : 'metadata' },
        i18n: { ru: {
          Play: 'Играть', Pause: 'Пауза', Volume: 'Громкость', Mute: 'Без звука', Fullscreen: 'Во весь экран',
          'Exit Fullscreen': 'Выйти из полного экрана', 'PIP Mode': 'Картинка в картинке', 'Exit PIP Mode': 'Закрыть картинку в картинке',
          'PIP Not Supported': 'Картинка в картинке не поддерживается', 'Fullscreen Not Supported': 'Полный экран не поддерживается',
          'Video Load Failed': 'Не удалось загрузить видео', 'Switch Subtitle': 'Субтитры', Rate: 'Скорость', Normal: 'обычная',
          AirPlay: 'AirPlay', 'AirPlay Not Available': 'AirPlay недоступен', Close: 'Закрыть',
        } },
        contextmenu: [],
        controls: [],
        layers: [],
      });
      S.art = art;
      // Artplayer включает полный экран только с первыми данными видео, а у нас до play потока нет: говорим ему сразу
      art.emit('video:loadedmetadata');
      S.video = art.template.$video;
      api.art = art; api.video = S.video; api.root = art.template.$player; api.host = host;
      art.template.$player.classList.add('up-skin');
      // первый play (кнопка, пробел, клик по кадру, хоткей, Static.player.play) = команда загрузить поток; пока ждёт, play() отложен
      const nativePlay = S.video.play;
      S.video.play = function () {
        if (S.pending) return startPending().then(() => undefined);
        if (S.retry) return S.retry(true).then(() => undefined);
        if (S.warm) {   // идёт прогрев: ждём загрузку и играем, обложка показывает спиннер
          const self = this, a = arguments, gen = S.gen, m = S.media;
          if (S.cover) S.cover.el.classList.add('up-cv-busy');
          return S.warm.then(() => {
            if (gen !== S.gen || m !== S.media) return undefined;          // за это время ушли на другой фильм
            return S.pending ? startPending().then(() => undefined) : nativePlay.apply(self, a);   // прогрев не удался: обычный запуск
          }).catch((e) => { if (S.cover) S.cover.el.classList.remove('up-cv-busy'); throw e; });
        }
        return nativePlay.apply(this, arguments);
      };
      // перемотка до первого play (полоса, ←/→, цифры): запоминаем позицию и сразу грузим поток с неё; пока ждём, плеер показывает длительность из данных сайта
      const protoDesc = (o, k) => { for (let p = Object.getPrototypeOf(o); p; p = Object.getPrototypeOf(p)) { const d = Object.getOwnPropertyDescriptor(p, k); if (d) return d; } return null; };
      const dCT = protoDesc(S.video, 'currentTime'), dDur = protoDesc(S.video, 'duration');
      if (dCT && dDur) {
        Object.defineProperty(S.video, 'currentTime', {
          configurable: true,
          get() { return S.pending ? (S.pending.seek != null ? S.pending.seek : S.pending.startAt || 0) : dCT.get.call(this); },
          set(v) {
            if (!S.pending) {
              // прогрет, но ещё не запускали: перемотка пользователя до первого play запускает, как и без прогрева. Свои записи
              // движка отличаем по времени нажатия (их без нажатия не бывает) и по тому, что они в точку старта
              const user = S.cold && !S.played && performance.now() - S.gesture < 700 && isFinite(+v) && Math.abs(v - (S.startAt || 0)) > 1;
              if (user && S.warm) { S.coldSeek = Math.max(0, +v); this.play().catch(() => {}); return; }
              dCT.set.call(this, v);
              if (user) { if (S.engine && S.engine.startFrom) S.engine.startFrom(Math.max(0, +v)); this.play().catch(() => {}); }
              return;
            }
            v = +v;
            if (!isFinite(v)) return;
            const d = S.pending.media.duration;
            S.pending.seek = Math.max(0, d > 0 ? Math.min(v, d - 1) : v);
            startPending();
          },
        });
        Object.defineProperty(S.video, 'duration', {
          configurable: true,
          get() {
            const d = dDur.get.call(this), m = S.pending ? S.pending.media : S.cold ? S.media : null;
            return m && !(d > 0) && m.duration > 0 ? m.duration : d;
          },
        });
      }

      buildUi(art);
      bindPlayerEvents(art);
      bindInput(art);
      msBind(art);
      bindKnob(art);
      bindTimeLeft(art);
      bindPauseHide(art);
      bindAway();
      bindJournal(art);
      bindFps(art);
      bindLoadInfo(art);
      bindNetWarn(art);
      bindHead(art);
      bindPrewarm(art);
      applySavedSettings();
      api.ready = false;
      const gen = S.gen;
      await loadMedia(media, { first: true });
      if (gen !== S.gen) return;   // за это время ушли со страницы (park)
      api.ready = true;
      armWarm();
      log('ready');
      api.emit('ready', api);
    }

    function attachVideo() {
      // Artplayer вызывает при создании (и при смене art.url, которую мы не используем): источник грузит loadMedia
    }

    function applySavedSettings() {
      const rate = +store.get('rate', 1);
      S.rate = RATES.includes(rate) ? rate : 1;
      S.video.playbackRate = S.rate;
    }

    function pickSources(media) { return media.sources.filter((s) => { const d = ENGINES[engineKey(s)]; return d && d.ok(); }); }

    const RUSH = 1000;   // мс: другая серия раньше этого срока считается перелистыванием
    async function loadMedia(media, opts = {}) {
      const token = ++S.loadToken;
      asReset(media);
      if (!S.media || S.media.id !== media.id) jbClear();
      bfReset();
      subsClear();
      omDrop();   // серия, повтор, свежая ссылка: «Как было в оригинале» снимается, у нового потока настройки человека
      S.pending = null;
      retryLater(null);
      const other = !S.media || S.media.id !== media.id, rush = other && performance.now() - S.loadAt < RUSH;
      if (other) { refreshReset(); S.noWarm = false; S.loadAt = performance.now(); RT.n = 0; }
      S.cold = !!opts.prewarm;   // загружено заранее, ещё не запускали (снимает событие play)
      S.media = media; api.media = media;
      S.started = false;
      S.sourceIdx = opts.sourceIdx || 0;
      const sources = pickSources(media);
      if (!sources.length) throw new Error('нет подходящего источника');
      const src = sources[Math.min(S.sourceIdx, sources.length - 1)];
      api.source = src;
      updateMeta(media);
      const pos = S.adapter.getPosition ? S.adapter.getPosition(media, opts) : { startAt: 0, autoplay: false };
      const startAt = opts.startAt != null ? opts.startAt : (pos.startAt || 0);
      const autoplay = opts.autoplay != null ? opts.autoplay : !!pos.autoplay;
      S.startAt = startAt; S.wantPlay = autoplay;
      showCover(media, autoplay, opts.startAt == null ? startAt : 0);
      S.art.emit('setBar', 'loaded', 0);
      // по клику: на первой загрузке без автовоспроизведения движок не создаём и ничего не качаем, ждём первого play (startPending)
      if (opts.first && !autoplay && !opts.now && lazyMode()) {
        S.pending = { media, opts, startAt };
        drawStart();
        showMessage(null);
        refreshMenus();
        api.emit('pending', { media, source: src });
        return;
      }
      drawStart();
      if (S.dying) { const d = S.dying; S.dying = null; await d; if (token !== S.loadToken) return; }
      // серии листают одну за другой: грузим только ту, на которой остановились
      if (rush) { await dropEngine(); await new Promise((f) => setTimeout(f, RUSH / 2)); if (token !== S.loadToken) return; }
      const eng = await ensureEngine(engineKey(src));
      if (token !== S.loadToken) return;
      const audio = media.audios && media.audios.length ? media.audios.find((a) => a.id === media.audioId) || media.audios[0] : null;
      let url = src.url;
      let audioLang = audio ? audio.id : (media.audioPref || null);   // audioPref: озвучка по имени из самого потока (HLS-группы)
      if (audio && audio.url) { url = audio.url; audioLang = null; }
      showMessage(null);
      const audioShift = audioShiftOf(audioLang || (audio && audio.id));
      try {
        await eng.load(S.video, { ...src, url }, { startTime: startAt, audio: audioLang, audioShift, quality: S.quality, prewarm: !!opts.prewarm, hold: opts.prewarm === 'prepare' });
      } catch (e) {
        if (token !== S.loadToken) return;
        // прогрев не удался: молча вернуться к «ещё не грузили», ошибки и обновление ссылки разберёт обычный запуск
        if (opts.prewarm) { warn('прогрев:', e && e.message); return coldReset(media, opts, startAt); }
        return handleLoadFailure(e, opts);
      }
      if (token !== S.loadToken) return;
      S.coverGuard = false;
      if (!S.video.paused && S.video.readyState >= 3) hideCover();
      S.currentAudio = audio ? audio.id : (media.audioPref ? ((eng.audios().find((a) => a.id === media.audioPref || a.label === media.audioPref) || {}).id || eng.currentAudio()) : eng.currentAudio());
      // озвучку по умолчанию движок называет только теперь
      if (audioShiftOf(S.currentAudio) !== audioShift) sendAudioShift(audioShiftOf(S.currentAudio), true);
      if (media.subtitlesFromEngine && eng.subtitles) media.subtitles = eng.subtitles().map((x) => ({ ...x, format: 'vtt' }));
      if (S.rate && S.video.playbackRate !== S.rate && S.video.playbackRate !== 0) S.video.playbackRate = S.rate;
      refreshMenus();
      setupSubtitles(media);
      bfStart();
      api.emit('source', { media, source: src, engine: eng.name, startAt });
      jrPut({ что: 'источник', движок: eng.name, качество: eng.currentQuality(), выбрано: String(S.quality) });
      if (autoplay) {
        try { await S.art.play(); } catch (e) { log('autoplay заблокирован', e && e.name); if (S.cover) S.cover.el.classList.remove('up-cv-busy'); quietLoading(); }
      }
    }

    // первый play при отложенной загрузке: то же, что loadMedia с автовоспроизведением (обложка показывает спиннер)
    function startPending() {
      const p = S.pending;
      if (!p) return Promise.resolve();
      S.pending = null;
      log('первый play: загружаю поток' + (p.seek != null ? ' с ' + Math.round(p.seek) + ' с' : ''));
      return loadMedia(p.media, { ...p.opts, now: true, autoplay: true, startAt: p.seek != null ? p.seek : undefined });
    }

    // прогрев по наведению (hoverPrewarm адаптера или GM-ключ `hoverPrewarm:<id>`): курсор на плеере >= 300 мс, без play.
    // 'prepare' = только плейлисты (hls.js, куски придержаны до play); 'full' = ещё и первый кусок (hls.js: maxBufferLength 1, Shaka: цель
    // буфера 3 с); 'off' = ничего. Старые значения true/false значат 'full'/'off'. Уход курсора загрузку не отменяет и дальше не качает.
    // Пока play не было, место и «просмотрено» не пишутся (flushPosition), а перемотка пользователя запускает видео, как без прогрева.
    const hoverMode = () => {
      let v = store.get('hoverPrewarm:' + (S.adapter && S.adapter.id));
      if (v === undefined) v = S.adapter && S.adapter.hoverPrewarm;
      return v === true || v === 'true' ? 'full' : v === 'prepare' || v === 'full' ? v : 'off';
    };
    const hoverOn = () => hoverMode() !== 'off';
    const saveData = () => { const c = W.navigator.connection; return !!(c && c.saveData); };
    // общий хвост прогрева и отката: каждый снимает только свою отметку S.warm (иначе прошлый фильм стирал бы отметку нового)
    function holdWarm(p) {
      const w = p.catch((e) => warn('прогрев:', e && e.message)).then(() => {
        if (S.warm !== w) return;
        S.warm = null;
        const t = S.coldSeek; S.coldSeek = null;
        if (t == null) return;
        if (S.pending) S.pending.seek = t; else { S.video.currentTime = t; if (S.engine && S.engine.startFrom) S.engine.startFrom(t); }
      });
      S.warm = w;
    }
    async function dropEngine() {
      const e = S.engine; S.engine = null; S.engineType = null;
      if (e) { try { await e.destroy(); } catch (err) { warn('движок:', err); } }
    }
    // убрать загруженное заранее и вернуться в «ещё не грузили»
    async function coldReset(media, opts, startAt) {
      const token = ++S.loadToken;
      S.noWarm = true; S.cold = false;
      await dropEngine();
      if (token !== S.loadToken) return;
      showMessage(null);
      S.pending = { media, opts: { ...opts, prewarm: false, now: false }, startAt };
    }
    function prewarm() {
      const p = S.pending;
      const mode = hoverMode();
      if (!p || S.noWarm || D.hidden || saveData() || mode === 'off') return;
      // во фрейме поверх каталога: пока фильм не показан (грузится) или уже закрывается, не готовим
      const frame = W.top !== W.self ? W.frameElement : null;
      if (frame && (frame.id !== 'kvl-film' || frame.style.opacity === '0' || frame.style.visibility === 'hidden')) return;
      // «только подготовка» умеет hls.js; остальным движкам пришлось бы качать видео
      const src = pickSources(p.media)[p.opts.sourceIdx || 0];
      if (mode === 'prepare' && !(src && engineKey(src) === 'hls')) return;
      S.pending = null; S.coldSeek = null;
      log('прогрев по наведению');
      holdWarm(loadMedia(p.media, { ...p.opts, now: true, autoplay: false, prewarm: mode }));
    }
    // наведение: 300 мс на плеере. Плеер мог встать под неподвижный курсор (события не будет), поэтому armWarm зовут и после установки
    function armWarm() {
      clearTimeout(S.warmT); S.warmT = 0;
      if (S.pending && hoverOn() && S.host.matches(':hover')) S.warmT = setTimeout(prewarm, 300);
    }
    function bindPrewarm() {
      const host = S.host;
      host.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'touch' || !S.pending || !hoverOn()) return;
        clearTimeout(S.warmT); S.warmT = setTimeout(prewarm, 300);
      });
      host.addEventListener('pointerleave', () => { clearTimeout(S.warmT); S.warmT = 0; });
      for (const ev of ['pointerdown', 'mousedown', 'pointerup', 'click']) host.addEventListener(ev, () => { S.gesture = performance.now(); }, true);
    }

    async function handleLoadFailure(e, opts) {
      warn('источник не загрузился:', e && (e.message || e.code || e)); if (DEBUG && e && e.stack) log(e.stack);
      const hm = /\b(401|403|404|410)\b/.exec((e && e.message) || '');
      if (hm && tryRefresh(+hm[1])) return;
      if (hasSpare(hm && +hm[1])) {
        S.art.notice.show = 'Пробую запасной источник';
        return loadMedia(S.media, { ...opts, sourceIdx: S.sourceIdx + 1 });
      }
      // не ответил или отказал сервер, а не сломан сам поток: пробуем ещё, с паузами
      const code = +((/\b([45]\d\d)\b/.exec((e && e.message) || '') || [])[1] || (e && e.data && e.data[1])) || 0;
      if (!hm && (/networkError/.test((e && e.message) || '') || (e && e.code >= 1001 && e.code <= 1003)) && !retryOver()) {
        retryLater((byUser) => loadMedia(S.media, { ...opts, sourceIdx: 0, startAt: here(), autoplay: byUser || wantsPlay() }), retryPause(code));
        return;
      }
      S.coverGuard = false; hideCover();
      giveUp(hm ? NO_VIDEO(hm[1]) : 'Не удалось загрузить видео. Попробую снова, когда вернётся сеть');
    }

    // после отказа всех источников: ещё раз через wait мс, когда вернулась сеть или пользователь нажал play. null снимает ожидание
    function retryLater(f, wait) {
      clearTimeout(S.retryT); S.retryT = 0;
      clearTimeout(S.seekT); S.seekT = 0;
      if (S.onSeek) { S.video.removeEventListener('seeking', S.onSeek); S.onSeek = null; }
      if (S.onOnline) { W.removeEventListener('online', S.onOnline); S.onOnline = null; }
      S.retry = f && ((byUser) => { retryLater(null); return Promise.resolve(f(byUser)); });
      if (!f) return;
      const fire = () => { if (S.retry && !S.destroyed) S.retry(false).catch((e) => warn('повтор', e)); };
      S.onOnline = fire; W.addEventListener('online', fire);
      if (wait) { S.retryT = setTimeout(fire, wait); if (S.video.readyState < 3) S.art.loading.show = true; }
    }

    // место фильма и намерение смотреть. Пока новый поток не пошёл, <video> показывает 0 и паузу: берём то, с чем его запускали
    const here = () => { const t = S.video.currentTime; return S.started || t > 1 ? t : S.startAt || 0; };
    const wantsPlay = () => (OM.hold ? OM.play : S.started ? !S.video.paused : S.wantPlay);   // OM.hold: на паузе стоим мы сами
    // есть ли запасной источник. Тот же адрес через другой движок не поможет, если отказывает сам сервер
    const hasSpare = (http) => { const n = pickSources(S.media)[S.sourceIdx + 1]; return !!n && !(GONE({ code: http }) && api.source && n.url === api.source.url); };
    const NO_VIDEO = (code) => 'Сервер не отдаёт видео (' + code + ')';

    // сами больше не пробуем: сообщение и «Повторить» с того же места
    function giveUp(text) {
      retryLater((byUser) => { refreshReset(); retryReset(); return loadMedia(S.media, { startAt: here(), autoplay: byUser || wantsPlay() }); });
      showMessage(text, true, true);
      // перемотали за плохое место: пробуем оттуда. Ждём, пока перемотки кончатся, и не чаще раза в 10 с: за повтором идут запросы страницы
      S.onSeek = () => {
        clearTimeout(S.seekT);
        S.seekT = setTimeout(() => {
          if (!S.retry || S.destroyed) return;
          S.seekAt = performance.now();
          S.retry(false).catch((e) => warn('повтор', e));
        }, Math.max(800, S.seekAt + 10000 - performance.now()));
      };
      S.video.addEventListener('seeking', S.onSeek);
    }

    // Ссылка протухла (401/403/404/410): адаптер может запросить свежую (Kinopub: токен живёт ~сутки). Свежая ссылка сама по себе ещё не успех:
    // попытки начинаются заново, только если после неё пришёл кусок видео и сбой уже в другом месте фильма
    const REFRESH_TRIES = 5, REFRESH_SPAN = 600000, REFRESH_MAX = 8;   // первая сразу, дальше с паузами; всего не больше 8 за 10 минут
    function refreshReset() { S.refreshTries = 0; S.refreshLog = []; S.gotChunk = false; }
    function onChunk() { S.gotChunk = true; AQ.chunks++; }
    function tryRefresh(http, at) {
      if (!GONE({ code: http }) || !S.adapter.refresh) return false;
      const now = performance.now(), place = at >= 0 ? at : here();
      if (S.gotChunk && Math.abs(place - S.refreshAt) > 3) S.refreshTries = 0;
      S.refreshLog = S.refreshLog.filter((t) => now - t < REFRESH_SPAN);
      if (S.refreshTries >= REFRESH_TRIES || S.refreshLog.length >= REFRESH_MAX) return false;
      const wait = S.refreshTries++ ? retryPause(http) : 0, token = S.loadToken, mine = () => !S.destroyed && token === S.loadToken;
      S.refreshLog.push(now); S.refreshAt = place; S.gotChunk = false;
      const go = (byUser) => {
        if (!mine()) return undefined;
        S.art.notice.show = 'Обновляю ссылку на видео';
        const fail = () => { if (mine()) giveUp('Не удалось обновить ссылку на видео'); };
        return Promise.resolve(S.adapter.refresh(S.media)).then((m) => { if (!mine()) return undefined; return m ? loadMedia(m, { startAt: here(), autoplay: byUser || wantsPlay() }) : fail(); }).catch(fail);
      };
      if (!wait) { go(false); return true; }
      retryLater(go, wait);
      return true;
    }

    function onEngineError(d) {
      if (!d) return;
      if (d.severity === 2 && S.cold && !S.played && !S.warm) { log('прогрев: ошибка потока', d.code); holdWarm(coldReset(S.media, {}, S.startAt)); return; }
      log('engine error', d.code, d.category, d.severity);
      if (d.severity === 2) jrPut({ что: 'движок сдался', код: jrText(d.code), движок: S.engine ? S.engine.name : '' });
      if (d.severity !== 2) return;   // не критичная: плеер справится сам
      if (tryRefresh(d.http, d.at)) return;
      if (hasSpare(d.http)) {
        S.art.notice.show = 'Ошибка потока, пробую запасной';
        loadMedia(S.media, { sourceIdx: S.sourceIdx + 1, startAt: here(), autoplay: wantsPlay() });
      } else giveUp(d.http >= 400 ? NO_VIDEO(d.http) : 'Ошибка воспроизведения (' + d.code + ')');
    }

    function showMessage(text, withNative, withRetry) {
      const old = S.host && S.host.querySelector('.up-msg');
      if (old) old.remove();
      if (!text) return;
      const m = el('div', { class: 'up-msg' });
      m.appendChild(D.createTextNode(text));
      if (withRetry) {
        m.appendChild(el('br'));
        const r = el('button', { type: 'button' }, 'Повторить');
        r.addEventListener('click', () => { if (S.retry) S.retry(true).catch((e) => warn('повтор', e)); });
        m.appendChild(r);
      }
      if (withNative && S.adapter.restoreNative) {
        m.appendChild(withRetry ? D.createTextNode(' ') : el('br'));
        const b = el('button', { type: 'button' }, 'Вернуть родной плеер');
        b.addEventListener('click', () => nativeHere());
        m.appendChild(b);
      }
      S.host.appendChild(m);
    }
