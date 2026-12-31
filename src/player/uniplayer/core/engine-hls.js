//! движок hls.js (Kinopub) и субтитры из HLS-плейлиста
    // hls.js: основной движок для HLS (Kinopub). Озвучки идут отдельными группами EXT-X-MEDIA TYPE=AUDIO (у каждого качества своя группа
    // с теми же названиями): выбор запоминаем по NAME, hls.js сам переносит его в группу нового качества. Субтитры (TYPE=SUBTITLES)
    // hls.js не грузит и не рисует: список отдаём ядру, куски берёт и показывает cues.js.
    // Обрыв сети. hls.js сам ограничивается несколькими повторами, а потом уходит на другой уровень и снимает ручной выбор (1080p -> авто до 2160p,
    // проверено на 1.7.5). Нам нужно другое: качество, кроме «авто», не меняется никогда, повторы идут, пока сеть не вернётся.
    const GONE = (r) => !!r && (r.code === 401 || r.code === 403 || r.code === 404 || r.code === 410);   // ссылка протухла: повторять нечего, нужна свежая
    const RETRY = { maxNumRetry: 1000, retryDelayMs: 1000, maxRetryDelayMs: 8000, shouldRetry: (c, n, late, r, def) => !GONE(r) && (def || (n < c.maxNumRetry && !!r)) };
    const LOAD = (first, all) => ({ default: { maxTimeToFirstByteMs: first, maxLoadTimeMs: all, timeoutRetry: RETRY, errorRetry: RETRY } });
    const STEADY = 60000;      // мс без новых сбоев: счётчик сбоев начинается заново
    // sidestep: один кусок не отдаётся, а ссылка рабочая. Берём этот кусок из соседнего качества (без перезагрузки потока) и сразу возвращаемся
    function keepLevel(Base, pinned, sidestep) {
      const fix = (a, d, me) => {
        if (!a || !a.retryConfig || a.action === 2 && a.nextAutoLevel !== undefined) return a;
        const code = (d.response && d.response.code) || 0, n = a.retryCount || 0;
        // 401/403/404/410: сразу; кусок не разбирается: тоже сразу; сервер упорно отвечает ошибкой: после 4 повторов
        if (d.frag && (GONE(d.response) || (code >= 500 && n >= 4) || (!d.response && !/Timeout$/i.test(d.details)))) {
          const b = pinned() ? sidestep(d.frag) : code >= 500 ? me.switchAway(d) : null;
          if (b) return b;
        }
        if (GONE(d.response)) delete a.retryConfig;                                                                       // сразу фатальная: ядро возьмёт свежую ссылку
        else if (!d.response && !/Timeout$/i.test(d.details)) a.retryConfig = Object.assign({}, a.retryConfig, { maxNumRetry: 6 });   // битый кусок, а не сеть
        else { const ms = retryPause(code); a.retryConfig = Object.assign({}, a.retryConfig, { backoff: 'linear', retryDelayMs: ms, maxRetryDelayMs: ms }); }   // паузу считаем сами
        return a;
      };
      return class extends Base {
        getLevelSwitchAction(d, i) { return pinned() ? { action: 2, flags: 1 } : super.getLevelSwitchAction(d, i); }      // 2, 1: «сменить нечем»
        getFragRetryOrSwitchAction(d) { return fix(super.getFragRetryOrSwitchAction(d), d, this); }
        getPlaylistRetryOrSwitchAction(d, i) { return fix(super.getPlaylistRetryOrSwitchAction(d, i), d, this); }
        switchAway(d) { const a = super.getLevelSwitchAction(d, d.frag.type === 'main' ? d.frag.level : undefined); return a.nextAutoLevel === undefined ? null : a; }
      };
    }

    function makeHls() {
      const Hls = lib.hls;
      let hls = null;
      let video = null;
      let mode = 'auto';      // 'best' | 'auto' | число (nominal)
      let curAudio = null;    // NAME выбранной озвучки
      let shiftAudio = null;  // сдвиг звука (audio-shift.js)
      let mediaRetry = 0, mediaAt = 0, netTimer = 0, broken = '';   // broken: чья загрузка сорвалась ('main', 'audio', '?')
      let now = {}, got = 0;            // now: { main, audio }: { f: кусок, done: скачан }
      let ahead = null;
      let detour = -1, bad = null;      // временный уровень и кусок, ради которого он взят
      let held = false, waiting = [];   // «только подготовка»: плейлисты грузятся, запросы кусков ждут play
      let far = null;                   // запас на диске (far.js)
      let voice = null;                 // «Приглушить оригинал» (voice.js)
      const release = () => { held = false; for (const l of waiting.splice(0)) if (l.go) l.go(); };
      const dropFar = () => { if (voice) { voice.destroy(); voice = null; } if (far) { far.destroy(); far = null; } };
      const levels = () => (hls ? hls.levels || [] : []);
      const nominalIdx = (cap) => {
        // уровень с наибольшим nominal не выше cap (при равенстве больший битрейт)
        const L = levels().map((l, i) => ({ i, n: nominalOf(l.width || 0, l.height || 0), b: l.bitrate || 0 })).filter((x) => x.n);
        if (!L.length) return -1;
        L.sort((a, b) => b.n - a.n || b.b - a.b);
        return (L.find((x) => x.n <= cap) || L[L.length - 1]).i;
      };
      let autoTop = MAX_NOMINAL;     // потолок «авто»: выше 1080p только с разрешения auto-quality (setAutoTop)
      // 4K, на который «авто» может перейти: тот же диапазон, что у 1080p, и не HDR/10 бит без пометки. Берём самый большой из годных:
      // скорость и декодер проверяют по тому уровню, который откроется
      // HDR или то, что покажется неверно: диапазон не SDR (PQ, HLG), Dolby Vision, 10 бит. Уровень без пометки диапазона обычный
      const badVideo = (l) => (!!l.videoRange && l.videoRange !== 'SDR') || /^(dvh|hvc1\.2|hev1\.2)/.test(l.videoCodec || '');
      const ok4k = (l, base) => !!base && nominalOf(l.width || 0, l.height || 0) > MAX_NOMINAL && l.videoRange === 'SDR' && base.videoRange === 'SDR' && !badVideo(l);
      // Такой уровень, у которого есть обычный той же высоты, hls.js не отдаём вовсе: ни выбор руками, ни «авто», ни замена после ошибки
      // (она берёт соседний по номеру, не глядя на диапазон, и «авто» потом держится в нём). Нет обычного на этой высоте: остаётся
      const dropTwins = (h) => {
        const height = (l) => nominalOf(l.width || 0, l.height || 0);
        for (let i = h.levels.length - 1; i >= 0; i--) {
          const x = h.levels[i];
          if (badVideo(x) && h.levels.some((l) => !badVideo(l) && height(l) === height(x))) h.removeLevel(i);
        }
      };
      const top4k = () => { const L = levels(), base = L[nominalIdx(MAX_NOMINAL)]; return L.filter((l) => ok4k(l, base)).pop() || null; };
      const wanted = () => {
        if (mode === 'auto' && autoTop > MAX_NOMINAL) { const i = levels().indexOf(top4k()); return i >= 0 ? i : nominalIdx(MAX_NOMINAL); }
        return nominalIdx(mode === 'auto' ? MAX_NOMINAL : mode === 'best' ? MAX_NOMINAL : mode);
      };
      // предел «авто» всегда по выбранному качеству; ручной уровень, если его что-то сняло, возвращаем
      const pin = () => {
        const w = wanted(), i = detour >= 0 ? detour : w;
        if (!hls || i < 0) return;
        if (hls.autoLevelCapping !== w) hls.autoLevelCapping = w;
        if (mode !== 'auto' && (hls.autoLevelEnabled || hls.loadLevel !== i)) hls.loadLevel = i;
      };
      // соседнее качество: ближайшее ниже выбранного, если ниже нет, ближайшее выше
      const neighbour = () => {
        const L = levels().map((l, i) => ({ i, n: nominalOf(l.width || 0, l.height || 0) })).filter((x) => x.n), w = L.find((x) => x.i === wanted());
        if (!w) return -1;
        const low = L.filter((x) => x.n < w.n).sort((a, b) => b.n - a.n)[0], high = L.filter((x) => x.n > w.n).sort((a, b) => a.n - b.n)[0];
        return (low || high || { i: -1 }).i;
      };
      const sidestep = (f) => {
        if (detour >= 0) { detour = -1; return null; }      // и в соседнем не вышло: дело не в куске
        if (!hls || f.sn === 'initSegment' || (f.type !== 'main' && f.type !== 'audio')) return null;
        if (!bad || bad.sn !== f.sn || bad.type !== f.type) bad = { sn: f.sn, type: f.type, start: f.start, n: 0 };
        const to = bad.n < 2 ? neighbour() : -1;
        if (to < 0) return null;
        bad.n++; detour = to;
        jrPut({ что: 'кусок не отдаётся, беру из соседнего качества', секунда: Math.round(f.start), дорожка: f.type });
        hls.loadLevel = to;
        return { action: 2, flags: 0, nextAutoLevel: to };
      };
      const again = () => { clearTimeout(netTimer); netTimer = 0; if (hls) { try { hls.startLoad(); } catch (e) { /* ignore */ } } };
      const online = () => { if (far) far.online(); if (hls && (broken || netTimer || video.readyState < 3)) { broken = ''; again(); } };
      // кусок этой дорожки пришёл из сети (плееру или нам в запас): сбой пройден
      const recovered = (type) => {
        if (broken && (broken === '?' || broken === type)) { broken = ''; pin(); jrPut({ что: 'сеть вернулась', качество: eng.currentQuality() }); }
        if (!broken) retryReset();
      };
      const eng = {
        name: 'hls',
        load(v, src, o) {
          video = v;
          return new Promise((resolve, reject) => {
            dropFar();
            if (hls) { try { hls.destroy(); } catch (e) { /* ignore */ } hls = null; }
            mode = o.quality || 'auto';
            curAudio = o.audio || null;
            held = !!o.hold; waiting = [];
            mediaRetry = 0; broken = ''; detour = -1; bad = null; ahead = null; now = {}; got = 0; autoTop = MAX_NOMINAL; aqReset(); clearTimeout(netTimer); netTimer = 0;
            W.addEventListener('online', online);
            const cfg = {
              autoStartLoad: false, startPosition: o.startTime > 0 ? o.startTime : -1,
              // прогрев по наведению: maxBufferSize 0, иначе hls.js по размеру (60 МБ) качает ~100 с вперёд; boost() на play возвращает 60 МБ
              maxBufferLength: o.prewarm ? 1 : 12, maxBufferSize: o.prewarm ? 0 : 60 * 1000 * 1000, maxMaxBufferLength: mode === 'auto' ? 60 : 120, backBufferLength: 60, maxBufferHole: 0.5,
              enableWorker: true, capLevelToPlayerSize: false, startFragPrefetch: true, lowLatencyMode: false,
              enableWebVTT: true, enableIMSC1: false, enableCEA708Captions: false, renderTextTracksNatively: false, subtitleDisplay: false,
              manifestLoadPolicy: { default: { maxTimeToFirstByteMs: 15000, maxLoadTimeMs: 30000, timeoutRetry: null, errorRetry: null } },   // повторяет ядро, с паузами
              fragLoadPolicy: LOAD(10000, 120000), playlistLoadPolicy: LOAD(10000, 20000),
              // по умолчанию штраф уровню за плохой кусок вечный: после одного 404 «авто» остался бы на 720p до конца фильма
              errorPenaltyExpireMs: 30000,
              xhrSetup: (xhr) => { try { xhr.withCredentials = false; } catch (e) { /* ignore */ } },
            };
            if (curAudio) cfg.audioPreference = { name: curAudio };
            far = makeFar({ hold: () => held || detour >= 0, level: () => (mode === 'auto' ? hls.abrController.lastLoadedFragLevel : hls.loadLevel), alive: recovered });
            voice = makeVoice(far);
            cfg.fLoader = voice.loader(far.loader(Hls.DefaultConfig.loader, { held: () => held, waiting: (l) => waiting.push(l) }));
            // старт: с памятью о быстрой линии без пробного куска
            const net = netSpeed('hls') * 0.8;
            if (net >= 10e6) { cfg.abrEwmaDefaultEstimate = net; cfg.testBandwidth = false; } else cfg.abrEwmaDefaultEstimate = 5e6;
            try { cfg.abrController = makeAutoAbr(Hls, AUTO); } catch (e) { jrPut({ что: 'авто: надстройка не встала, выбирает hls.js' }); }
            if (Hls.DefaultConfig && Hls.DefaultConfig.errorController) cfg.errorController = keepLevel(Hls.DefaultConfig.errorController, () => mode !== 'auto', sidestep);
            const h = new Hls(cfg);
            hls = h;
            h.farMore = far.more;
            far.attach(h);
            voice.attach(h);
            shiftAudio = audioShift(Hls, h, o.audioShift);
            // восстановление перезагружает <video>: браузер ставит паузу и сбрасывает скорость, позвать play() обязаны мы
            const recover = h.recoverMediaError;
            h.recoverMediaError = function () {
              const play = !video.paused, rate = video.playbackRate, v = video;
              recover.call(h);
              v.addEventListener('canplay', () => {
                if (hls !== h) return;
                if (rate > 0) v.playbackRate = rate;
                if (play && v.paused) Promise.resolve(v.play()).catch(() => {});
              }, { once: true });
            };
            let done = false;
            const E = Hls.Events;
            h.on(E.MANIFEST_PARSED, () => {
              if (done) return;
              for (const l of h.levels.slice(0, 8)) jrPut({ что: 'качество в потоке', ширина: l.width, высота: l.height, кодек: jrText(l.videoCodec || 'нет'), диапазон: l.attrs['VIDEO-RANGE'] || 'нет', частота: l.frameRate || 0, пик: l.maxBitrate, средний: +l.attrs['AVERAGE-BANDWIDTH'] || 0 });
              dropTwins(h);
              // штатное «авто» не переходит в другой кодек: 4K (обычно HEVC) объявляем тем же набором, что 1080p
              const top = top4k(), base = top && h.levels[nominalIdx(MAX_NOMINAL)];
              if (top) for (const l of h.levels) if (ok4k(l, base)) {
                try { l.codecSet = base.codecSet; if (!l.frameRate) l.frameRate = base.frameRate; } catch (e) { /* поле только для чтения: 4K не будет */ }
              }
              const idx = wanted();
              h.autoLevelCapping = idx;
              // «авто»: если пробный замер не находит уровня, который успеет за 4 с, hls.js берёт первую строку плейлиста (у нас это 1080p:
              // на 3 Мбит кадр через 19 с). Запасным делаем самый низкий; где 1080p проходит проверку, запасной не нужен
              if (mode === 'auto') { h.firstLevel = nominalIdx(0); h.loadLevel = -1; } else if (idx >= 0) { h.startLevel = idx; h.currentLevel = idx; }
              if (curAudio) {
                // ключ озвучки может прийти в формате сайта (id:N / lang:xx / index:N) или как готовое имя
                const all = (h.audioTracks && h.audioTracks.length) ? h.audioTracks : (h.allAudioTracks || []);   // как родной: дорожки текущей группы
                let t = null, m;
                if ((m = /^id:(.+)$/.exec(curAudio))) t = all.find((x) => String(x.id) === m[1]);
                else if ((m = /^lang:(.+)$/.exec(curAudio))) t = all.find((x) => String(x.lang || '').toLowerCase().indexOf(m[1].toLowerCase()) === 0);
                else if ((m = /^index:(\d+)$/.exec(curAudio))) t = (h.audioTracks || [])[+m[1]];
                else t = all.find((x) => x.name === curAudio);
                curAudio = t ? t.name : null;
                if (t) { try { h.setAudioOption({ name: t.name, lang: t.lang }); } catch (e) { /* ignore */ } }
              }
              h.subtitleTrack = -1;
              h.startLoad(o.startTime > 0 ? o.startTime : -1);
              done = true; resolve(eng);
            });
            h.on(E.ERROR, (ev, d) => {
              if (!d || d.details === 'aborted') return;      // загрузку прервали мы сами (перемотка, смена качества): это не сбой
              if (done && d.type === Hls.ErrorTypes.NETWORK_ERROR && !broken) { broken = (d.frag && d.frag.type) || '?'; jrPut({ что: 'сеть: сбой загрузки', код: (d.response && d.response.code) || 0, вид: jrText(d.details) }); }
              if (done) pin();
              if (!d.fatal) return;
              if (!done) { done = true; reject(new Error('hls: ' + d.type + '/' + d.details + (d.response ? ' ' + d.response.code : ''))); return; }
              jrPut({ что: 'фатальная ошибка потока', код: (d.response && d.response.code) || 0, вид: jrText(d.details) });
              if (d.type === Hls.ErrorTypes.NETWORK_ERROR && !GONE(d.response) && !retryOver()) { clearTimeout(netTimer); netTimer = setTimeout(again, retryPause(d.response && d.response.code)); return; }
              if (performance.now() - mediaAt > STEADY) mediaRetry = 0;
              mediaAt = performance.now();
              if (d.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetry++ < 2) { try { mediaRetry === 2 ? (h.swapAudioCodec(), h.recoverMediaError()) : h.recoverMediaError(); } catch (e) { /* ignore */ } return; }
              onEngineError({ code: d.details, category: d.type, severity: 2, http: d.response && d.response.code, at: d.frag ? d.frag.start : undefined });
            });
            // счётчики сбрасывает только кусок той дорожки, что сорвалась: идущий звук не значит, что пошло и видео
            // для подписи под кружком загрузки: какие куски качаются сейчас и сколько байтов пришло всего
            h.on(E.FRAG_LOADING, (ev, d) => { if (d.frag.type === 'main' || d.frag.type === 'audio') now[d.frag.type] = { f: d.frag, done: false }; });
            const disk = (s) => s.far && !s.joined;     // кусок взят с диска: ни сеть, ни ссылку он не проверяет
            h.on(E.FRAG_LOADED, (ev, d) => { const x = now[d.frag.type]; if (x && x.f === d.frag && !x.done) { x.done = true; if (!disk(d.frag.stats)) got += d.frag.stats.loaded; } });
            h.on(E.FRAG_BUFFERED, (ev, d) => {
              const f = d.frag;
              if (f.type === 'main') {
                if (!disk(f.stats)) onChunk();
                // с какой секунды в буфере начинается нынешнее качество
                const l = h.levels[f.level], n = l && f.sn !== 'initSegment' ? nominalOf(l.width || 0, l.height || 0) : 0;
                if (n && (!ahead || ahead.n !== n || f.start < ahead.start)) ahead = { n, start: f.start };
              }
              if (detour >= 0 && f.type === bad.type && (f.end > bad.start + 0.5 || f.end < bad.start - 20)) { detour = -1; pin(); }
              if (disk(f.stats)) return;
              recovered(f.type);
            });
            h.attachMedia(video);
            h.loadSource(src.url);
          });
        },
        tracks() { return levels(); },
        audios() {
          if (!hls) return [];
          const seen = new Set();
          return (hls.audioTracks || []).map((t, i) => {
            let id = t.name || t.lang || ('track' + i);
            while (seen.has(id)) id += '·';
            seen.add(id);
            return { id, label: t.name || t.lang || ('Дорожка ' + (i + 1)), lang: t.lang, tid: t.id };
          });
        },
        voice: () => voice,
        // плейлист опорных кадров: самый лёгкий обычный H.264 из EXT-X-I-FRAME-STREAM-INF; null: таких нет
        iframeVariant() {
          const l = ((hls && hls.iframeVariants) || []).filter((x) => /^avc1/.test(x.videoCodec || '') && !badVideo(x)).sort((a, b) => a.bitrate - b.bitrate)[0];
          return l ? { url: [].concat(l.url)[0], codec: l.videoCodec } : null;
        },
        // куски текущей звуковой дорожки из уже разобранного плейлиста; null: отдельной дорожки нет или она ещё не загружена
        audioList() {
          const t = hls && (hls.audioTracks || [])[hls.audioTrack], d = t && t.details;
          if (!d || d.live || !d.fragments.length || d.fragments[0].encrypted) return null;
          const file = (f) => f && { url: f.url, range: f.byteRange };
          return { seconds: d.totalduration, parts: d.fragments.map((f) => ({ ...file(f), init: file(f.initSegment), at: f.start, seconds: f.duration })) };
        },
        currentAudio() {
          if (!hls) return curAudio;
          const t = (hls.audioTracks || []).find((x) => x.id === hls.audioTrack);
          return t ? (t.name || t.lang) : curAudio;
        },
        qualities() {
          const by = new Map();
          levels().forEach((l, i) => {
            const n = nominalOf(l.width || 0, l.height || 0);
            if (!n) return;
            const prev = by.get(n);
            if (!prev || (l.bitrate || 0) > (prev.bandwidth || 0)) by.set(n, { id: n, label: n + 'p', width: l.width, height: l.height, bandwidth: l.bitrate, idx: i });
          });
          return [...by.values()].sort((a, b) => b.id - a.id);
        },
        currentQuality() {
          if (!hls) return 0;
          const l = levels()[hls.currentLevel >= 0 ? hls.currentLevel : hls.loadLevel];
          return l ? nominalOf(l.width || 0, l.height || 0) : 0;
        },
        mode() { return mode; },
        setAudio(id) {
          if (!hls) return;
          curAudio = id;
          const t = eng.audios().find((a) => a.id === id);
          if (!t) return;
          const tr = (hls.audioTracks || []).find((x) => x.id === t.tid);
          // flushImmediate: старый голос стираем сразу и ждём новый, а не доигрываем накачанное
          try { if (tr && hls.setAudioOption) hls.setAudioOption({ name: tr.name, lang: tr.lang, flushImmediate: true }); else hls.audioTrack = t.tid; } catch (e) { hls.audioTrack = t.tid; }
        },
        // sec: -1…1, «+» звук позже. При старте то же задаёт o.audioShift у load
        setAudioShift(sec) { if (hls) shiftAudio(sec); },
        setQuality(q) {
          if (!hls || q === mode) return;      // повторный клик по тому же пункту не сбрасывает буфер
          mode = q; detour = -1;
          // в «авто» запас меньше: после просадки низкое качество не досматривается минутами
          hls.config.maxMaxBufferLength = q === 'auto' ? 60 : 120;
          const idx = wanted();
          hls.autoLevelCapping = idx;
          // currentLevel сбрасывает весь буфер (пауза 2-4 с); nextLevel доигрывает до новых кусков, loadLevel буфер не трогает
          if (q === 'auto') { if (hls.currentLevel > idx && idx >= 0) hls.nextLevel = -1; else hls.loadLevel = -1; }
          // loadLevel это то, что качается: на экране может ещё идти другое из буфера
          else if (idx >= 0) { const cur = hls.currentLevel; if (idx !== hls.loadLevel || (cur >= 0 && cur !== idx)) hls.nextLevel = idx; else hls.loadLevel = idx; }
        },
        top4k() { return top4k(); },
        // для меню и угла: что играет и почему. Только чтение, решений не принимает
        // что качается прямо сейчас: loaded из size байтов (exact: размер назвал сервер, иначе прикинут по битрейту), got: всего за фильм
        progress() {
          const all = Object.values(now), L = levels(), main = now.main && L[now.main.f.level];
          const r = { listed: L.length > 0, broken: !!broken, loaded: 0, size: 0, exact: true, done: all.length > 0 && all.every((x) => x.done), got, quality: main ? nominalOf(main.width || 0, main.height || 0) : 0 };
          for (const x of all) {
            const s = x.f.stats, rate = x.f.type === 'main' ? (main && main.bitrate) || 0 : 128000;
            const size = x.done ? s.loaded : s.total || Math.max(s.loaded, (x.f.duration || 0) * rate / 8);
            if (!x.done) { r.got += s.loaded; if (!s.total) r.exact = false; }
            r.loaded += s.loaded; r.size += size;
          }
          return r;
        },
        autoState() {
          if (!hls) return null;
          const shown = this.currentQuality(), coming = ahead && ahead.n > shown && video ? ahead.start - video.currentTime : 0;
          const c = hls.abrController, a = c && c.aq, L = levels(), f = hls.config, top = top4k(), open = autoTop > MAX_NOMINAL;
          const at = a ? a.at : 0, lv = c ? L[c.lastLoadedFragLevel] : null;
          let why = mode !== 'auto' ? 'manual' : a ? a.why : null;
          if (why === 'top' && !open) why = top ? aqWhy(top) || 'check' : L.some((l) => nominalOf(l.width || 0, l.height || 0) > MAX_NOMINAL) ? 'skip4k' : 'top';
          if (why === 'top' && open && lv && nominalOf(lv.width || 0, lv.height || 0) <= MAX_NOMINAL) why = 'up';   // только что разрешили
          const sh = L[hls.currentLevel >= 0 ? hls.currentLevel : hls.loadLevel], tr = (hls.audioTracks || [])[hls.audioTrack];
          return {
            codec: (sh && sh.videoCodec) || '', bitrate: (sh && (sh.averageBitrate || sh.bitrate)) || 0, ttfb: (a && a.ttfb) || 0, host: (a && a.host) || '',
            audio: tr ? { name: tr.name, codec: (sh && sh.audioCodec) || '', channels: (tr.attrs && tr.attrs.CHANNELS) || '' } : null,
            mode, speed: hls.bandwidthEstimate, speedFrom: at ? 'net' : netSpeed('hls') * 0.8 >= 10e6 ? 'memory' : 'default', speedAge: at ? performance.now() - at : null,
            buffer: a ? c.aqBuf() : 0, shown, coming: coming > 0 && coming < 180 ? coming : 0, next: coming > 0 && coming < 180 ? ahead.n : 0, loading: lv ? nominalOf(lv.width || 0, lv.height || 0) : 0, top: autoTop, why,
            // up: чтобы подняться, keep: чтобы хватало без траты запаса
            need: this.qualities().map((q) => {
              const l = L[q.idx], avg = l.averageBitrate || l.bitrate || 0, up = avg / f.abrBandWidthUpFactor;
              return { id: q.id, bitrate: avg, up: top && q.id > MAX_NOMINAL && !open ? Math.max(up, 1.1 * top.maxBitrate) : up, keep: avg / f.abrBandWidthFactor };
            }),
          };
        },
        // flush: накачанное заменить сразу, а не доиграть: видеокарта не тянет
        setAutoTop(n, flush) {
          autoTop = n; detour = -1;
          if (!hls || mode !== 'auto') return;
          const idx = wanted();
          hls.autoLevelCapping = idx;
          if (flush && idx >= 0 && hls.currentLevel > idx) hls.nextLevel = -1;
        },
        // «Авто», раз в секунду: на экране хуже, чем линия тянет с запасом. Стираем скачанное впереди и берём лучшее сразу. Где стирать без
        // остановки, считает hls.js. После качелей (hold удвоен) ждём, как обычно
        jump() {
          const c = hls && hls.abrController, a = c && c.aq, now = performance.now(), cur = hls ? hls.currentLevel : -1;
          if (!a || !a.at || mode !== 'auto' || detour >= 0 || cur < 0 || now < a.jump || (a.hold > AUTO.hold && now - a.downT < a.hold)) return;
          const L = levels();
          let to = wanted();
          while (to > cur && !(hls.bandwidthEstimate >= AUTO.rich * L[to].maxBitrate)) to--;
          if (to <= cur || L[to].loadError || L[to].fragmentError || (c.lastLoadedFragLevel >= to && ahead && ahead.start - video.currentTime < AUTO.swap)) return;     // лучшее уже скачано и вот-вот начнётся
          a.jump = now + 20000;
          jrPut({ что: 'авто: сразу лучше', было: this.currentQuality(), стало: nominalOf(L[to].width || 0, L[to].height || 0), скорость: Math.round(hls.bandwidthEstimate) });
          hls.nextLevel = -1;
        },
        // субтитры из master: [{id, label, lang, forced, url}]
        subtitles() {
          if (!hls) return [];
          return (hls.subtitleTracks || []).map((t, i) => ({ id: 'hls-subtitles-' + i, label: t.name || t.lang || ('Субтитры ' + (i + 1)), lang: t.lang, forced: !!t.forced, url: t.url && t.url[0] || t.url, segments: () => hlsVttList(Array.isArray(t.url) ? t.url[0] : t.url) }));
        },
        // перемотка до первого кадра: hls.js помнит точку старта и сам вернул бы на неё, поэтому перезапуск с новой
        startFrom(t) {
          if (!hls || !(held || (hls.media && !hls.media.readyState))) return;
          held = false; waiting = [];
          hls.stopLoad(); hls.startLoad(t);
        },
        boost() { if (hls) { release(); hls.config.maxBufferLength = BUFFER_GOAL; hls.config.maxBufferSize = 60 * 1000 * 1000; } },
        stats() { return hls ? { bandwidth: hls.bandwidthEstimate } : null; },
        // новый MediaSource на том же месте; скачанный запас остаётся на диске
        recover() { if (hls) hls.recoverMediaError(); },
        // секунд в буфере дорожки после места показа; -1: там, где стоим, пусто
        bufferedAhead(type) {
          const x = hls && (type === 'audio' ? hls.audioForwardBufferInfo : hls.mainForwardBufferInfo);
          return x && x.len > 0 ? +x.len.toFixed(1) : -1;
        },
        // для строки «сеть не тянет»: принятые байты, качается ли что-то, сорвана ли загрузка
        net() {
          if (!hls || !far) return null;
          const n = far.net();
          if (broken || netTimer) n.stalled = true;
          return n;
        },
        async destroy() { held = false; waiting = []; clearTimeout(netTimer); netTimer = 0; W.removeEventListener('online', online); dropFar(); const h = hls; hls = null; if (h) { try { h.destroy(); } catch (e) { /* ignore */ } } },
        raw() { return hls; },
      };
      return eng;
    }

    // плейлист субтитров: {segs: [{u, a, b}]} (куски с их местом в фильме) или {text}, если это сам файл
    async function hlsVttList(playlistUrl) {
      const r = await W.fetch(playlistUrl, { mode: 'cors', credentials: 'omit' });
      if (!r.ok) throw new Error('subs playlist ' + r.status);
      const text = await r.text();
      if (!/^\s*#EXTM3U/.test(text)) return { text };
      const segs = [];
      let at = 0, dur = 0;
      for (const line of text.split(/\r?\n/)) {
        const l = line.trim();
        if (l.startsWith('#EXTINF:')) dur = parseFloat(l.slice(8)) || 0;
        else if (l && !l.startsWith('#')) { segs.push({ u: new URL(l, playlistUrl).href, a: at, b: dur ? at + dur : Infinity }); at += dur; dur = 0; }
      }
      if (!segs.length) throw new Error('subs: нет сегментов');
      segs[segs.length - 1].b = Infinity;   // длина в плейлисте бывает неверной: последний кусок нужен и после неё
      return { segs };
    }
