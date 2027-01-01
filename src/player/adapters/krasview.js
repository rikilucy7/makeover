//! адаптер Krasview (zseek.ru, smartkino.ru, sersoap.ru, hlamer.ru, qanime.ru): данные страницы, захват у родного плеера, серии.
//! Родной плеер: mediaelement + Shaka 2.3. Страница вызывает video_Init(base64(JSON), vast, 0): JSON содержит адрес .mpd (url),
//! запасной mp4 (url2), озвучки (audio, audio_info), субтитры (tracks), главы (marks), серию (channel, i, forward) и т. п.
//! Мы подменяем window.video_Init: родной плеер не стартует и ничего не грузит. Свой Shaka лежит внутри файла Плеера и не читает
//! window.shaka, поэтому Shaka 2.3, который страница кладёт поверх, ему не мешает.
  const krasview = (() => {
    const W = window, D = document;
    const HOST = /*@addr kv.playerHostsRe*/;
    const ENABLED = 'enabled';

    let host = null, player = null;
    let pageData = null;          // данные video_Init этой страницы
    let orig = null, origArgs = null;   // родной video_Init и чем его звали
    let audioNo = 0;              // номер выбранной озвучки: уходит в адрес следующей серии
    let ownStatic = null;         // вернуть Static.player как было
    let seen = { id: null };      // учёт «просмотрено», как у родного

    const abs = (u) => { try { return new URL(u, W.location.href).href; } catch (e) { return u; } };
    const digits = (id) => +String(id || '').replace(/\D/g, '') || 0;
    const stripTitle = () => (D.title || '').replace(/\s+смотреть онлайн.*$/i, '').replace(/\s+субтитры$/i, '').replace(/\s*\|.*$/, '').trim();
    const hashTime = () => {
      const m = /^#?(\d+):(\d+)(?::(\d+))?$/.exec(W.location.hash || '');
      if (!m) return null;
      return m[3] !== undefined ? (+m[1] * 60 + +m[2]) * 60 + +m[3] : +m[1] * 60 + +m[2];
    };

    // ----- выбор озвучки и субтитров в форматах родного плеера: audioTrack = channel:count:track, sub = channel:idx|none -----
    function savedSub(channel) {
      const [ch, idx] = String(siteStore('sessionStorage', 'sub') || '').split(':');
      if (ch !== String(channel) || idx === undefined) return undefined;
      return idx === 'none' ? 'off' : idx;
    }
    function savedAudio(channel, n) {
      const [ch, count, track] = String(siteStore('sessionStorage', 'audioTrack') || '').split(':');
      return ch === String(channel) && count === String(n) && +track > 0 ? +track : 0;
    }

    // ----- шапка страницы видео -----
    // Рисует её раскладка «Krasview: редизайн» (#kvl-head: h1, .kvl-orig, .kvl-ep, .kvl-chips), и не один раз (сначала по странице
    // видео, потом по странице канала). Название, оригинал и плашки уезжают на плеер (media.head). Нет раскладки: в head только
    // соседние серии. На загрузке шапка не мелькает: прячем до сборки плеера (не дольше 4 с).
    let headWatch = null, holdHead = null;
    function readHead() {
      const box = D.getElementById('kvl-head');
      const title = plain(box && box.querySelector('.kvl-title'));
      if (!title) return null;
      const tags = [...box.querySelectorAll('.kvl-chips > .kvl-chip')].filter((n) => plain(n)).map((n) => ({
        text: plain(n), href: n.getAttribute('href') || undefined, kind: n.classList.contains('acc') ? 'accent' : n.classList.contains('age') ? 'age' : undefined,
      }));
      return { title, original: plain(box.querySelector('.kvl-orig')), episode: plain(box.querySelector('.kvl-ep')), tags };
    }
    // номер серии: из строк данных (в ответе /ajax/serie_next|video_next подписи может не быть), тогда из адреса серии
    // (/video/<id>-Nazvanie-15.sezon.21.seriya.Podzagolovok); у своей страницы это и её адрес
    function episodeNumbers(d) {
      for (const v of Object.values(d)) {
        const m = typeof v === 'string' && (/(\d+)\s*сезон\D{0,5}?(\d+)\s*сери/i.exec(v) || /сезон\s*(\d+)\D{0,5}?серия\s*(\d+)/i.exec(v));
        if (m) return { season: +m[1], episode: +m[2] };
      }
      const address = /(?:(\d+)\.sezon\.)?(\d+)\.seriya/i;
      const u = address.exec(String(d.href || '')) || (isPageVideo(d) ? address.exec(W.location.pathname) : null);
      return u ? { season: u[1] ? +u[1] : undefined, episode: +u[2] } : null;
    }
    const episodeFrom = (d) => {
      const n = episodeNumbers(d);
      return n ? (n.season ? 'Сезон ' + n.season + ' · ' : '') + 'Серия ' + n.episode : '';
    };
    const isPageVideo = (d) => String(d.v_id) === String(pageData.v_id);
    // та же страница или другая серия того же канала: шапка и сведения страницы относятся и к ней
    const sameShow = (d) => isPageVideo(d) || (!!d.channel && String(d.channel) === String(pageData.channel));
    // другая серия, открытая внутри плеера: название и плашки те же только в пределах канала
    function headOf(d) {
      const text = sameShow(d) ? readHead() : null;
      const near = !!(d.next || d.channel);
      const head = { title: '', ...text, hasPrevious: near, hasNext: near };
      // без раскладки и у другой серии подписи на странице нет: собираем из адреса
      if (!isPageVideo(d) || !head.episode) head.episode = episodeFrom(d);
      return head;
    }
    function pageHead(hidden) {
      const box = D.getElementById('kvl-head');
      if (!box) return;
      box.classList.toggle('up-head-off', hidden);
      box.inert = hidden;   // ссылки шапки теперь на плеере: невидимые копии не должны брать фокус
    }
    const followHead = (media) => pageHead(!!media?.head?.title);
    // раскладка нарисовала или перерисовала шапку: обновляем блок на плеере, фильм не трогаем
    function redraw() {
      const media = player?.state.load.media;
      if (!media || !isPageVideo(media.raw)) return;
      player.setHead(headOf(media.raw));
      followHead(media);
    }
    function watchHead() {
      if (headWatch) return;
      const own = () => {
        const box = D.getElementById('kvl-head');
        if (!box) return false;
        headWatch = new MutationObserver(redraw);
        headWatch.observe(box, { childList: true, subtree: true });
        redraw();
        return true;
      };
      if (own()) return;
      // раскладка ещё не нарисовала: ждём блок, но не весь фильм
      const wait = headWatch = new MutationObserver(() => { if (D.getElementById('kvl-head')) { wait.disconnect(); own(); } });
      wait.observe(D.documentElement, { childList: true, subtree: true });
      const stop = () => setTimeout(() => wait.disconnect(), 3000);
      if (D.readyState === 'complete') stop(); else W.addEventListener('load', stop, { once: true });
    }
    const releaseHead = () => { holdHead?.remove(); holdHead = null; };
    function holdPageHead() {
      holdHead = addStyle('#kvl-head:not(.up-head-off){visibility:hidden!important}');
      setTimeout(releaseHead, 4000);
      // video_Init мог не прийти вовсе (удалённое видео). Запас после load: ответ /ajax/video_src иногда приходит позже него
      W.addEventListener('load', () => setTimeout(releaseHead, 1000), { once: true });
    }

    // ----- данные -> фильм плеера -----
    // у серии, пришедшей в ответе на «вперёд/назад», заголовка страницы нет: название и номер (их видит система)
    function titleOf(d) {
      if (isPageVideo(d)) return stripTitle();
      if (!sameShow(d)) return '';
      const name = readHead()?.title || stripTitle().replace(/[\s,.·—-]*(?:\d+\s*(?:сезон|сери)|сезон\s*\d|серия\s*\d).*$/i, '');
      return [name, episodeFrom(d)].filter(Boolean).join(' — ');
    }
    // сведения страницы (их рисует раскладка, позже фильма): пока их нет, undefined, и спросят снова
    const pageImdb = () => rikiImdbId(D.getElementById('kvl-info')?.dataset.imdb) || imdbOnPage();
    const pageCountries = () => countriesIn(factOf('.kvl-dl', 'Страна'));

    function toMedia(d) {
      const url = d.url, url2 = d.url2;
      const kind = /\.mpd(\?|$)/.test(url) ? 'dash' : /\.m3u8(\?|$)/.test(url) ? 'hls' : 'mp4';
      const sources = [{ kind, url }];
      if (url2 && url2 !== url && kind !== 'mp4') sources.push({ kind: 'mp4', url: url2 });   // запасной
      const n = +d.audio || 1;
      let audios;
      if (n > 1) {
        const info = d.audio_info || {};
        audios = [];
        for (let i = 1; i <= n; i++) {
          // не mp4: дорожки внутри потока (lang="auN"), это им только имена; mp4: у каждой озвучки свой адрес
          audios.push({ id: 'au' + i, label: info[i - 1] || 'Дорожка ' + i, url: kind === 'mp4' ? url + (i > 1 ? '?stream=' + i : '') : undefined });
        }
      }
      const want = +d.track > 0 ? +d.track : savedAudio(d.channel, n);
      const ratio = parseFloat((D.getElementById('html5-container') || D.getElementById('video-container'))?.getAttribute('data-ratio')) || 0;
      const numbers = d.channel ? episodeNumbers(d) : null;
      // общий на все серии ключ: им помнят сдвиги звука и субтитров; 'kv', чтобы не совпасть с номерами другого сайта
      const show = numbers ? 'kv' + d.channel : undefined;
      const own = sameShow(d);
      let imdb, countries;
      return {
        id: String(d.v_id),
        filmKey: show,
        series: numbers ? { id: show, season: numbers.season ?? 1, episode: numbers.episode } : undefined,
        get imdb() { return own ? (imdb ??= pageImdb()) : undefined; },
        get countries() { return own ? (countries ??= pageCountries()) : undefined; },
        title: titleOf(d),
        head: headOf(d),
        poster: d.image || undefined,
        duration: +d.duration || undefined,
        // data-ratio у сайта = высота/ширина кадра (0.42 у широкоформатного фильма); родной плеер брал высоту из него
        ratio: ratio > 0.2 && ratio < 1.5 ? 1 / ratio : undefined,
        sources,
        audios,
        audio: audios ? 'au' + (want > 0 && want <= n ? want : 1) : kind === 'dash' ? 'au1' : undefined,
        subtitles: (d.tracks || []).map((t, i) => ({ id: String(i), label: t.label || 'Субтитры ' + (i + 1), url: abs(t.src), default: !!+t.default })),
        subtitle: savedSub(d.channel),
        chapters: (d.marks || []).map((m) => ({ start: parseFloat(m.t) || 0, title: m.c || '' })).filter((c) => c.start > 0),
        autoNext: +d.forward === 1,
        raw: d,   // не из модели плеера: читают дополнения и сам адаптер
      };
    }

    /** Откуда начать фильм этой страницы и играть ли сразу. */
    function opening(media) {
      const h = hashTime();
      if (h != null) return { startAt: h, autoplay: true };
      if (media.raw.play) return { startAt: 0, autoplay: true };
      let p = parseFloat(siteStore('localStorage', 'pos' + media.id)) || 0;
      const dur = media.duration;
      // как get_Position сайта: у самого конца позицию не продолжают
      if (dur && ((dur > 150 && p > dur - 30) || (dur <= 150 && p > dur - 15))) p = 0;
      return { startAt: p > 0 ? p : 0, autoplay: false };
    }

    // ----- позиция и «просмотрено» -----
    function savePosition({ media, time }) {
      const t = Math.floor(time), id = media.id, S = W.Static;
      if (seen.id !== id) seen = { id, acc: 0, last: 0, at: 0, sent: false };
      if (S && S.sock) { try { S.sock.send({ action: 'video_upd_pos', video_id: +id, time: t }); } catch (e) { /* сокет закрыт */ } }
      else if (!seen.sent) {
        // как у родного: смотрел больше 30% длительности (по реально просмотренному времени) = «просмотрено»
        const now = Date.now() / 1000;
        if (seen.at === 0) { seen.at = now; seen.last = t; }
        if (t > seen.last && t - seen.last <= now - seen.at + 1) seen.acc += t - seen.last;
        if (media.duration && seen.acc > 0.3 * media.duration && media.raw.href) {
          seen.sent = true;
          // отметка «просмотрено» самого Krasview: такой же запрос шлёт родной плеер сайта. Строка в btoa — постоянная из его кода, а не ваш ключ
          W.fetch(media.raw.href + '?watched=' + W.btoa(id + 'm4Wa9rGCSeu4T95G'), { credentials: 'same-origin' }).catch(() => {});
        }
        seen.at = now;
      }
      seen.last = t;
      siteStore('localStorage', 'pos' + id, String(t));
    }

    // ----- серии: те же запросы, что у родного плеера -----
    const navigate = (url) => { if (typeof W.redirect === 'function') W.redirect(url.href); else W.location.assign(url.href); };

    async function step(media, direction, auto) {
      const d = media.raw;
      let url, query;
      if (d.next) { url = /*@addr kv.videoNext*/; query = { video_id: d.v_id, direction, auto }; }
      // конец фильма сам дальше не ведёт (в канале фильма лежат ролики), серия — когда плеер об этом просит
      else if (d.channel && !(auto && +d.forward !== 1 && !episodeNumbers(d))) { url = /*@addr kv.serieNext*/; query = { idx: d.i, channel: d.channel, direction, auto }; }
      else return null;
      const r = await W.fetch(url + '?' + new URLSearchParams(query), { credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } });
      let e = null;
      try { e = JSON.parse(await r.text()); } catch (err) { /* пустой ответ: серий дальше нет */ }
      if (!e || e.error) return null;
      const page = e.href ? new URL(e.href + '?play' + (audioNo ? '&track=' + audioNo : ''), W.location.href) : null;
      // вне полного экрана открываем страницу серии; в полном переход выбросил бы из него: серия меняется на месте
      if (page && !player.state.isFullscreen) return page;
      if (!e.url) return page;
      const next = { ...e, forward: d.forward, track: audioNo || undefined };
      if (!next.audio_info && String(d.channel) === String(next.channel)) next.audio_info = d.audio_info;   // в ответе названий озвучек нет
      return toMedia(next);
    }

    const callbacks = {
      savePosition,
      next: (media, { auto }) => step(media, 0, auto ? 1 : 0),
      previous: (media) => step(media, 1, 0),
      saveAudio(media, track) {
        audioNo = digits(track.id) || 1;
        siteStore('sessionStorage', 'audioTrack', media.raw.channel + ':' + (+media.raw.audio || 1) + ':' + audioNo);
      },
      saveSubtitle(media, track) { siteStore('sessionStorage', 'sub', media.raw.channel + ':' + (track ? track.id : 'none')); },
      navigate,
      fallback: SITE_FALLBACK,
      // тему сайту ставит скрипт krasview-theme: html[data-kvt=dark|light]
      ...pageScheme(() => {
        const v = D.documentElement.getAttribute('data-kvt');
        return v === 'light' || v === 'dark' ? v : null;
      }, ['data-kvt']),
    };

    // ----- родной плеер запустился раньше нас -----
    // Скрипты расширения приходят на страницу не сразу (Violentmonkey: обычно 30–70 мс, после сна его фонового процесса дольше). Если сайт
    // ответил на /ajax/video_src быстрее, video_Init уже отработал и перехватывать нечего. Признак: он первым делом пишет все поля данных
    // атрибутами в #video-flash. Озвучки и субтитры в атрибутах теряются («[object Object]»), поэтому данные берём там же, где страница
    // (base64 в её inline-скрипте), а адреса потока из атрибутов: они свежее. Родной до «играть» ничего не качает, прячем и глушим его.
    const decode = (b) => JSON.parse(W.atob(b));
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
    let late = null;   // { css, was: родное видео -> был ли звук выключен до нас }
    const lateGuard = (e) => {
      const v = e.target;
      if (!(v instanceof W.HTMLMediaElement) || v.closest('.up-root') || !v.closest('#html5-container, #video-container')) return;
      if (!late.was.has(v)) late.was.set(v, v.muted);
      v.muted = true;
      v.pause();
    };
    function lateKill() {
      late = { css: addStyle('#video-container .mejs-container{display:none!important}'), was: new Map() };
      for (const n of ['play', 'playing']) D.addEventListener(n, lateGuard, true);
      for (const v of D.querySelectorAll('#video-container video, #video-container audio')) if (!v.paused) lateGuard({ target: v });
    }
    function lateBack() {
      late.css.remove();
      for (const n of ['play', 'playing']) D.removeEventListener(n, lateGuard, true);
      for (const [v, muted] of late.was) { v.muted = muted; v.play()?.catch(() => {}); }   // сюда попадает только то, что играло
      late = null;
    }

    // Static.player подменяем коротким двойником, чтобы работали ссылки на время в комментариях
    function twinStatic() {
      const S = W.Static;
      if (!S) return;
      let native = S.player;   // уже запущенный родной запишет себя сюда позже: запоминаем, но отдаём двойника
      const twin = {
        get paused() { return player.state.paused; },
        get media() { return player.video; },
        isFullScreen: false,
        setCurrentTime(t) {
          S.gesture = performance.now();
          const { played, startAt } = player.state.load;
          player.seek(t);
          // ссылка на время до первого «Играть»: смотреть оттуда
          if (!played && Math.abs(t - startAt) > 1) player.play();
        },
        getCurrentTime() { return player.state.currentTime; },
        load() { return Promise.resolve(); },
        play() { player.play(); return Promise.resolve(); },
        pause() { player.pause(); },
        setPlayerSize() {},
        setMuted(m) { player.video.muted = !!m; },
      };
      Object.defineProperty(S, 'player', { get: () => twin, set(v) { native = v; }, enumerable: true, configurable: true });
      ownStatic = () => { delete S.player; S.player = native; };
    }

    function restoreNative() {
      releaseHead();
      headWatch?.disconnect();
      ownStatic?.();
      ownStatic = null;
      player?.destroy();
      player = null;
      pageHead(false);
      for (const n of D.querySelectorAll('[data-up-hidden]')) { n.style.removeProperty('display'); n.removeAttribute('data-up-hidden'); }
      host.claim.release();
      if (late) lateBack();   // родной уже собран, его достаточно показать
      else if (orig && origArgs) { try { orig.apply(origArgs[0], origArgs[1]); } catch (e) { console.warn('[player]', e); } }
    }
    function failed(why, error) {
      console.warn('[player] ' + why + ', остаётся родной:', error);
      host.claim.api.failed = String(error && error.message);
      restoreNative();
    }

    /** Фильм в плеер: прячем родной и ставим свой в тот же блок. */
    function show(media) {
      const parent = D.getElementById('html5-container') || D.getElementById('video-container');
      if (!parent) throw new Error('на странице нет места для плеера');
      if (!player) {
        const native = D.getElementById('video-flash');
        if (native) { native.style.setProperty('display', 'none', 'important'); native.setAttribute('data-up-hidden', ''); }
        player = host.create(parent, { host: callbacks });
        // другой фильм: шапка страницы и номер озвучки идут за ним
        player.on('pending', ({ media: m }) => { audioNo = digits(m.audio); followHead(m); });
        // серии переключали в полном экране: после выхода открываем страницу той, что играет
        player.on('fullscreen', ({ active }) => {
          const d = player?.state.load.media?.raw;
          if (!active && d?.href && !isPageVideo(d)) navigate(new URL(d.href, W.location.href));
        });
        twinStatic();
      }
      const { startAt, autoplay } = opening(media);
      // не копией: сведения страницы спрашивают у самого фильма, и они появляются позже
      media.startAt = startAt;
      const loading = player.load(media, { autoplay });
      releaseHead();   // шапка уже спрятана своим классом, если уехала на плеер
      return loading;
    }

    function take(d) {
      pageData = d;
      show(toMedia(d)).catch((e) => failed('свой плеер не поднялся', e));
      watchHead();
    }

    // video_Init объявляет krasview.min.js, он выполняется раньше инлайн-скрипта страницы: подменяем перед вызовом
    function intercept() {
      const ensure = () => {
        const f = W.video_Init;
        if (typeof f !== 'function' || f.__up) return false;
        orig = f;
        const wrapped = function (b) {
          let d = null;
          try { d = decode(b); } catch (e) { console.warn('[player] данные страницы не разобрались, родной плеер:', e); }
          // родной плеер (например, видео удалено правообладателем): название сразу, страницу отпускаем
          if (!d || !d.url) { releaseHead(); host.claim.release(); return f.apply(this, arguments); }
          origArgs = [this, arguments];
          try { take(d); } catch (e) { failed('свой плеер не поднялся', e); }
        };
        wrapped.__up = true;
        W.video_Init = wrapped;
        return true;
      };
      const XP = W.XMLHttpRequest.prototype;
      const open = XP.open;
      XP.open = function (method, url) {
        if (typeof url === 'string' && /*@addr kv.videoSrcRe*/.test(url)) {
          ensure();
          this.addEventListener('readystatechange', () => { if (this.readyState === 4) ensure(); });
        }
        return open.apply(this, arguments);
      };
      // скрипт мог загрузиться позже начала разбора страницы: добираем по DOM
      const mo = new MutationObserver(() => { if (ensure()) mo.disconnect(); });
      mo.observe(D, { childList: true, subtree: true });
      D.addEventListener('DOMContentLoaded', () => { ensure(); mo.disconnect(); }, { once: true });
    }

    return {
      id: 'krasview',
      enabledKey: ENABLED,
      prewarm: 'full',
      matches: (loc) => HOST.test(loc.hostname) && /^\/video\/\d+/.test(loc.pathname),
      start(h) {
        if (nativeChosen()) return false;
        host = h;
        addStyle('#kvl-head.up-head-off' + UNSEEN);
        const flash = D.getElementById('video-flash');
        if (flash && flash.hasAttribute('v_id')) {
          const d = lateData(flash);
          if (!d) { console.warn('[player] родной плеер успел раньше, данных страницы нет: не трогаю его'); return false; }
          lateKill();
          try { take(d); } catch (e) { failed('свой плеер не поднялся', e); }
          return true;
        }
        holdPageHead();
        intercept();
        return true;
      },
    };
  })();
