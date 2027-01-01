//! адаптер Kinopub (адрес задаётся в настройках): данные страницы, установка вместо родного плеера, позиция, «просмотрено», серии,
//! мягкий переход. Родной плеер: Vidstack, `<media-player>` внутри `div.player-shell`, ничего не качает до «играть». Его оболочку только
//! прячем (на ней висят обработчики сайта) и глушим. Данные кладёт inline-скрипт: window.PLAYER_PLAYLIST (серии текущего сезона),
//! PLAYER_START_INDEX, PLAYER_ITEM_ID, PLAYER_SEASONS [{season, allWatched}], PLAYER_CURRENT_SEASON; остальные сезоны отдаёт сервер.
//! Всё остальное в форматах сайта: POST позиции и «просмотрено» с csrf, выбор озвучки и субтитров в localStorage vp_audio_<id> /
//! vp_subs_<id> (`id:N`, `lang:xx`, `index:N`, `off`), автопереход vp_autoplay_next, адрес серии /s<S>e<E>.
  const kinopub = (() => {
    /*@include ../../shared/imdb-id.js*/
    const W = window, D = document;
    const MARK_URL = /*@addr kp.marktime*/, WATCHED_URL = /*@addr kp.updateWatching*/, LIST_URL = /*@addr kp.playlist*/;
    const MARK_MIN = 60, MARK_DELTA = 10, PERIODIC = 15000;   // как у родного: не раньше 60 с, не чаще раза в 10 с, при игре раз в 15 с
    const ENABLED = 'kp-enabled';

    const isFilm = (path) => /*@addr kp.viewStartRe*/.test(path);
    const autoplayNext = () => !['0', 'false'].includes(siteStore('localStorage', 'vp_autoplay_next'));
    // id записи одинаковый у всех серий сериала (озвучку и субтитры сайт помнит на весь сериал), серию отличает media_id
    const prefKey = (base, e) => base + (e.id ? '_' + e.id : '');
    const resumeOf = (e) => (Number(e.completed) === 1 ? 0 : Math.max(0, parseInt(e.marktime, 10) || 0));

    let film = null;     // открытый фильм или сериал: { itemId, seasons, season, list, cache }
    let player = null;
    let sent = {}, completed = {}, lastPeriodic = 0;

    // ----- данные страницы -----
    const readGlobals = () => (Array.isArray(W.PLAYER_PLAYLIST) && W.PLAYER_PLAYLIST.length ? {
      playlist: W.PLAYER_PLAYLIST, start: W.PLAYER_START_INDEX, itemId: W.PLAYER_ITEM_ID,
      seasons: W.PLAYER_SEASONS, curSeason: W.PLAYER_CURRENT_SEASON,
    } : null);

    function adopt(g) {
      const seasons = Array.isArray(g.seasons) ? g.seasons : [];
      const nums = seasons.map((x) => (x && typeof x === 'object' ? x.season : x));
      const season = seasons.length ? g.curSeason || nums[0] : g.curSeason ?? null;
      film = { itemId: g.itemId ?? null, seasons, nums, season, list: g.playlist, cache: {} };
      if (seasons.length) film.cache[season] = g.playlist;
      sent = {}; completed = {}; lastPeriodic = 0;
      // серия названа в адресе: её выбрал сервер; иначе первая недосмотренная
      const i = /\/s\d+e\d+/i.test(W.location.pathname)
        ? Math.max(0, parseInt(g.start, 10) || 0)
        : Math.max(0, film.list.findIndex((e) => e && Number(e.completed) !== 1));
      return toMedia(Math.min(i, film.list.length - 1));
    }

    // у фильма PLAYER_SEASONS = [{ season: 0 }]: строки серии нет
    const isSerial = () => film.list.length > 1 || film.nums.some((n) => +n > 0);
    const epLabel = (e, i) => {
      const n = e.episode ?? i + 1, own = e.episode_title !== e.title && e.episode_title;
      return own ? n + '. ' + own : 'Серия ' + n;
    };
    const adjacentSeason = (d) => {
      const i = film.nums.findIndex((n) => String(n) === String(film.season));
      return i < 0 ? null : film.nums[i + d] ?? null;
    };
    // соседняя серия, на краю сезона соседний сезон, на краю сериала null
    const nearLabel = (i, d) => {
      if (film.list[i + d]) return epLabel(film.list[i + d], i + d);
      const season = adjacentSeason(d);
      return season == null ? null : 'Сезон ' + season;
    };

    // Чип «S01E02» сайт пишет для серии, открытой по адресу, и при смене серии на месте не меняет
    const EPISODE_CHIP = /^S\d+\s*E\d+$/i;
    const two = (n) => String(n ?? 1).padStart(2, '0');
    const episodeCode = (e) => 'S' + two(e.season) + 'E' + two(e.episode);

    // .kp-page-head: h1, .kp-head-orig, .kp-chips. Всё это уезжает на плеер (media.head)
    function readHead() {
      const box = D.querySelector('.kp-page-head');
      const title = plain(box && box.querySelector('h1'));
      if (!title) return undefined;
      const tags = [];
      for (const chip of box.querySelectorAll('.kp-chips > .kp-chip')) {
        const link = chip.matches('a[href]') ? chip : chip.querySelector('a[href]');
        const kind = chip.classList.contains('kp-chip-accent') ? 'accent' : chip.classList.contains('kp-chip-age') ? 'age' : undefined;
        if (plain(chip)) tags.push({ text: plain(chip), href: link ? link.getAttribute('href') : undefined, kind });
      }
      return { title, original: plain(box.querySelector('.kp-head-orig')), tags };
    }

    // Сведения под плеером: страница может ещё разбираться, тогда ответа пока нет (undefined) и спросят снова.
    // жанр «Аниме»: по нему «Картинка» включает свой режим
    const readAnime = () => {
      const dt = [...D.querySelectorAll('.kp-dl dt')].find((n) => plain(n) === 'Жанр');
      const yes = [...(dt?.nextElementSibling?.querySelectorAll('a') || [])].some((a) => plain(a) === 'Аниме');
      return yes || (D.readyState === 'loading' ? undefined : false);
    };
    const readImdb = () => rikiImdbId(D.querySelector('a[href*="imdb.com/title/tt"]')?.href) || undefined;

    function toMedia(i) {
      const e = film.list[i], serial = isSerial();
      const t = e.title || '', et = e.episode_title || '';
      // серии переключают по шапке: у списка из нескольких записей она есть и без заголовка страницы
      const head = readHead() || (serial ? { title: '', tags: [] } : undefined);
      let imdb, anime;
      if (head) {
        // на обложке: «Сезон S · Серия E — название серии»
        head.subtitle = serial && (e.season != null || e.episode != null)
          ? 'Сезон ' + (e.season ?? 1) + ' · Серия ' + (e.episode ?? 1) + (t && et ? ' — ' + et : '')
          : (t && et ? et : '');
        if (serial) {
          head.tags = head.tags.map((tag) => (EPISODE_CHIP.test(tag.text) ? { ...tag, text: episodeCode(e) } : tag));
          const previous = nearLabel(i, -1), next = nearLabel(i, 1);
          Object.assign(head, {
            episode: epLabel(e, i), previousEpisode: previous ?? undefined, nextEpisode: next ?? undefined,
            hasPrevious: previous != null, hasNext: next != null,
          });
          if (+e.season > 0) head.tags.unshift({ text: 'Сезон ' + e.season });
        }
      }
      const url = e.manifest;
      return {
        id: String(e.media_id),
        filmKey: String(e.id),
        title: t && et ? t + ' — ' + et : t || et || 'Без названия',
        head,
        sources: [{ kind: 'hls', url }, { kind: 'hls', engine: 'shaka', url }],   // второй запасной
        poster: e.poster || e.thumb || undefined,
        duration: +e.duration || undefined,
        startAt: resumeOf(e),
        audio: siteStore('localStorage', prefKey('vp_audio', e)) || undefined,
        subtitle: siteStore('localStorage', prefKey('vp_subs', e)) || 'off',   // без выбора сайт субтитры не включает
        series: serial && +e.season > 0 ? { id: String(e.id), season: +e.season, episode: +e.episode || i + 1 } : undefined,
        autoNext: autoplayNext(),
        get imdb() { return (imdb ??= readImdb()); },
        // не из модели плеера: читают дополнения, и raw нужна здесь же
        film: String(e.id),
        get anime() { return (anime ??= readAnime()); },
        raw: e,
      };
    }

    // ----- позиция и «просмотрено» -----
    const meta = (name) => D.querySelector('meta[name="' + name + '"]')?.getAttribute('content');
    function body(fields) {
      const token = meta('csrf-token');
      return new URLSearchParams(token ? { ...fields, [meta('csrf-param') || '_csrf']: token } : fields);
    }
    const post = (url, fields) => {
      const token = meta('csrf-token');
      return W.fetch(url, { method: 'POST', headers: token ? { 'X-CSRF-Token': token } : {}, body: body(fields), credentials: 'include' });
    };

    function savePosition({ media, time, reason }) {
      const e = media.raw, t = Math.floor(time);
      // перемотку и конец родной плеер не отправляет
      if (reason === 'seek' || reason === 'end' || !(t > 0)) return;
      if (reason === 'interval') {
        if (player.video.paused || Date.now() - lastPeriodic < PERIODIC) return;
        lastPeriodic = Date.now();
      }
      e.marktime = t;   // запись обновляется всегда, на сервер уходит с ограничениями
      if (!e.media_id || t < MARK_MIN) return;
      const fields = { media_id: e.media_id, time: t };
      // уходя со страницы: beacon, без проверки десяти секунд
      if (reason === 'leave') { if (!W.navigator.sendBeacon(MARK_URL, body(fields))) post(MARK_URL, fields).catch(() => {}); return; }
      const d = t - sent[e.media_id];
      if (d >= 0 && d < MARK_DELTA) return;
      sent[e.media_id] = t;
      post(MARK_URL, fields).catch(() => {});
    }

    function watched({ raw: e }) {
      e.completed = 1; e.marktime = 0;
      const id = e.media_id, of = film;
      if (!id || completed[id]) return;
      completed[id] = true;
      post(WATCHED_URL, { media_id: id, c: 1 }).then((r) => {
        if (!r.ok) { delete completed[id]; return; }
        // досмотрен весь фильм или весь сериал: кнопка «Просмотрено» на странице обновляется без перезагрузки
        const all = of.list.every((x) => Number(x.completed) === 1)
          && of.seasons.every((s) => String(s.season) === String(of.season) || !!s.allWatched);
        if (all && of.itemId != null) D.dispatchEvent(new CustomEvent('kp-player-watched', { detail: String(of.itemId) }));
      }).catch(() => { delete completed[id]; });
    }

    // ----- серии -----
    async function seasonList(season, signal, fresh) {
      const of = film;
      if (String(season) === String(of.season) && !fresh) return of.list;
      if (!fresh && of.cache[season]) return of.cache[season];
      if (of.itemId == null || season == null) return null;
      const r = await W.fetch(LIST_URL + '?' + new URLSearchParams({ id: of.itemId, season }), { credentials: 'include', signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      // пока шёл запрос, могли открыть другой фильм
      if (film !== of || !(j && j.success && Array.isArray(j.episodes))) return null;
      return (of.cache[season] = j.episodes);
    }
    // серия этого или другого сезона: pick(записи) -> её место в списке
    async function enter(season, pick, signal) {
      const of = film;
      const list = await seasonList(season, signal);
      const i = list && film === of ? pick(list) : -1;
      if (i < 0 || !list[i]) return null;
      of.list = list; of.season = season;
      lastPeriodic = 0;
      return toMedia(i);
    }
    const indexOf = (media, list = film.list) => list.findIndex((e) => String(e.media_id) === media.id);
    // за краем сезона соседний: вперёд с первой серии, назад с последней
    function step(media, d) {
      const i = indexOf(media);
      if (i >= 0 && film.list[i + d]) return enter(film.season, () => i + d);
      const season = adjacentSeason(d);
      return season == null ? Promise.resolve(null) : enter(season, (list) => (d < 0 ? list.length - 1 : 0));
    }

    const callbacks = {
      savePosition,
      watched,
      saveAudio(media, track) {
        const key = track.number != null ? 'id:' + track.number : track.language && 'lang:' + track.language.toLowerCase();
        if (key) siteStore('localStorage', prefKey('vp_audio', media.raw), key);
      },
      saveSubtitle(media, track) { siteStore('localStorage', prefKey('vp_subs', media.raw), track ? 'id:' + track.id : 'off'); },
      next: (media) => step(media, 1),
      previous: (media) => step(media, -1),
      // соседняя серия того же сезона для сравнения звука: следующая, у последней предыдущая
      async neighbour(media) {
        const i = indexOf(media), e = i >= 0 && (film.list[i + 1] || film.list[i - 1]);
        return e ? { id: String(e.media_id), sources: [{ kind: 'hls', url: e.manifest }] } : null;
      },
      async episodes(media, season, signal) {
        const wanted = season ?? film.season;
        const list = await seasonList(wanted, signal);
        if (!list) return null;
        return {
          seasons: film.nums.map((n) => ({ id: String(n), label: 'Сезон ' + (+n) })),
          season: wanted == null ? null : String(wanted),
          items: list.map((e, i) => ({
            id: String(e.media_id), label: epLabel(e, i), current: String(e.media_id) === media.id,
            watched: Number(e.completed) === 1, position: resumeOf(e) || undefined,
          })),
        };
      },
      openEpisode: (media, { season, id }, signal) =>
        enter(season ?? film.season, (list) => list.findIndex((e) => String(e.media_id) === id), signal),
      // ссылка протухла: свежая страница, из неё PLAYER_PLAYLIST; серии других сезонов берём у сервера
      async refresh(media, signal) {
        const of = film;
        let e = null;
        try {
          const html = await (await W.fetch(W.location.href, { credentials: 'same-origin', cache: 'no-store', signal })).text();
          const m = /PLAYER_PLAYLIST\s*=\s*(\[[\s\S]*?\]);\s*window\.PLAYER_START_INDEX/.exec(html);
          const found = m ? JSON.parse(m[1]) : [];
          e = found[indexOf(media, found)] || null;
        } catch (err) { /* страница не отдалась: спросим список сезона */ }
        if (!e) { const list = await seasonList(of.season, signal, true); e = list && list[indexOf(media, list)]; }
        const i = indexOf(media);
        if (!e || film !== of || i < 0) return null;
        of.list[i] = { ...e, marktime: of.list[i].marktime, completed: of.list[i].completed };
        return { ...toMedia(i), audio: media.audio, subtitle: media.subtitle };
      },
      fallback: SITE_FALLBACK,
      ...pageScheme(() => {
        const root = D.documentElement, v = root.getAttribute('data-bs-theme');
        if (v === 'light' || v === 'dark') return v;
        return root.classList.contains('tl-light') ? 'light' : null;
      }, ['data-bs-theme', 'class']),
    };

    function updateUrl({ raw: e }) {
      if (!film || film.itemId == null) return;
      const path = /*@addr kp.view*/ + encodeURIComponent(film.itemId) + '/s' + (e.season ?? 1) + 'e' + (e.episode ?? 1);
      W.history.replaceState(W.history.state, '', path + W.location.search + W.location.hash);
      // и тот же чип в спрятанной шапке страницы: она вернётся на место, когда плеер уйдёт
      for (const chip of D.querySelectorAll('.kp-page-head .kp-chips > .kp-chip')) {
        const text = chip.querySelector('a[href]') || chip;
        if (EPISODE_CHIP.test(plain(text))) text.textContent = episodeCode(e);
      }
    }

    // ----- место на странице -----
    const HEAD_OWN = 'h1, .kp-head-orig, .kp-chips';
    let headMark = null;   // где шапка стояла, пока она под плеером
    // Место под плеер как у родной оболочки: 16:9, не выше 80% окна. Золотой цвет сайта (редизайн задаёт --kpr-player-accent)
    // действует только в золотой теме: выбранная другая тема меняет плеер целиком.
    const STYLE = '.up-kp-box{width:100%;aspect-ratio:16/9;max-height:80vh}'
      + 'html[style*="--kpr-player-accent:"] .up-root[data-up-theme="gold"]{--up-accent:var(--kpr-player-accent);--up-on-accent:var(--kpr-player-on-accent)}'
      + '.kp-page-head.up-head-off,.kp-page-head.up-head-rest :is(' + HEAD_OWN + ')' + UNSEEN
      + '.kp-page-head.up-head-rest{margin:12px 0 16px!important;padding:0!important;border:0!important}'
      + '.kp-page.up-kp-film{margin-top:-12px}';   // отступ main 24px: плеер почти под шапкой сайта
    // до сборки плеера родная оболочка и шапка фильма невидимы (место занимают), чтобы не мелькали
    const HOLD = '.player-shell:not([data-up-hidden]){visibility:hidden!important}'
      + '.kp-page > .kp-page-head:has(~ .kp-player):not(.up-head-off){visibility:hidden!important}';

    // Название, оригинал и плашки уехали на плеер. Шапка остаётся в документе (её читают другие скрипты), только не видна; есть в ней
    // что-то ещё (кнопки и т. п.), переезжает под плеер.
    function hideHead() {
      const head = D.querySelector('.kp-page-head');
      if (!head || head.matches('.up-head-off, .up-head-rest') || !readHead()) return;
      const rest = [...head.querySelectorAll('*')].some((n) => !n.closest(HEAD_OWN)
        && (n.matches('a[href], button, input, select, textarea, [role="button"], [data-bs-toggle]') || (!n.firstElementChild && plain(n) !== '')));
      const below = D.querySelector('.kp-player');
      const chips = head.querySelector('.kp-chips');
      if (chips) chips.inert = true;   // ссылки плашек теперь на плеере: невидимые копии не берут фокус
      head.closest('.kp-page')?.classList.add('up-kp-film');
      if (!rest) head.classList.add('up-head-off');
      else if (below) {
        headMark = D.createComment('up-head');
        head.before(headMark);
        below.after(head);
        head.classList.add('up-head-rest');
      }
    }
    function showHead() {
      const head = D.querySelector('.kp-page-head.up-head-off, .kp-page-head.up-head-rest');
      if (!head) return;
      const chips = head.querySelector('.kp-chips');
      if (chips) chips.inert = false;
      head.closest('.kp-page')?.classList.remove('up-kp-film');
      head.classList.remove('up-head-off', 'up-head-rest');
      if (headMark?.isConnected) headMark.replaceWith(head);
      headMark = null;
    }

    // родной ничего не грузит до play: любое его play() (клик, клавиша, код сайта) пустое, а начавшееся всё же гасится
    const hushed = new Map();   // что из родного приглушили мы -> был ли звук выключен до нас
    function mute(node) {
      if (!hushed.has(node)) hushed.set(node, node.muted);
      node.muted = true;
    }
    function hush(e) {
      const v = e.target;
      if (!(v instanceof HTMLVideoElement) || v.closest('.up-root') || !v.closest('media-player')) return;
      mute(v);
      v.pause();
    }

    /** Ставит пустое место перед родной оболочкой, прячет и глушит родной плеер. */
    function takePlace() {
      const native = D.querySelector('media-player#player') || D.querySelector('media-player');
      if (!native) throw new Error('на странице нет плеера сайта');
      const shell = native.closest('.player-shell') || native;
      const box = D.createElement('div');
      box.className = 'up-kp-box';
      const look = W.getComputedStyle(shell);
      for (const k of ['margin', 'borderRadius', 'maxWidth', 'boxShadow']) if (look[k] && look[k] !== 'none' && look[k] !== '0px') box.style[k] = look[k];
      shell.before(box);
      // сторож стоит, только пока родной плеер заменён (повторная подписка той же функции ничего не добавляет)
      for (const n of ['play', 'playing']) D.addEventListener(n, hush, true);
      native.play = () => Promise.resolve();
      mute(native);
      shell.style.setProperty('display', 'none', 'important');
      shell.setAttribute('data-up-hidden', '');
      return box;
    }

    /** Фильм в плеер: первый раз плеер строится, после мягкого перехода переезжает на новое место. */
    function show(host, media) {
      const box = takePlace();
      hideHead();
      host.claim.retake();
      if (player) {
        const loading = player.load(media);
        player.attach(box);
        return loading;
      }
      player = host.create(box, { host: callbacks });
      // подготовка по наведению адрес страницы не меняет: он ставится, когда фильм запустили
      player.on('source', ({ media: m }) => { lastPeriodic = 0; if (!player.state.load.prewarm) updateUrl(m); });
      player.on('started', ({ media: m }) => updateUrl(m));
      return player.load(media);
    }

    // страница фильма: дождаться данных, встать на место родного; не вышло, он остаётся
    function open(host, hold) {
      let tries = 0, done = false;
      const stop = () => { done = true; watch.disconnect(); hold.remove(); };
      const fail = (why) => { stop(); giveBack(host, why); };
      const attempt = () => {
        if (done) return true;
        const g = D.querySelector('media-player') && readGlobals();
        if (!g) return false;
        // мягкий переход мог успеть раньше: его плеер уже стоит
        if (player) { stop(); return true; }
        const broke = (e) => fail('свой плеер не поднялся: ' + e.message);
        try {
          const media = adopt(g), of = film;
          // отказ первой загрузки, пока открыт тот же фильм; обычные ошибки потока плеер показывает сам
          show(host, media).catch((e) => { if (film === of) broke(e); });
          stop();
        } catch (e) { broke(e); }
        return true;
      };
      // плеер ставится, как только на странице есть родной и его данные; документ разобран, а их нет: ждём ещё немного
      const watch = new MutationObserver(attempt);
      const retry = () => {
        if (attempt()) return;
        if (++tries > 40) fail('данные плеера не найдены');
        else setTimeout(retry, 100);
      };
      if (attempt()) return;
      watch.observe(D, { childList: true, subtree: true });
      if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', retry, { once: true });
      else retry();
    }

    function restoreNative() {
      for (const n of ['play', 'playing']) D.removeEventListener(n, hush, true);
      for (const box of D.querySelectorAll('.up-kp-box')) box.remove();
      const native = D.querySelector('media-player');
      if (native) delete native.play;
      for (const [node, muted] of hushed) {
        // media-player мог быть ещё не оживлён: тогда свойство только наше, и его убирают
        if (muted === undefined && Object.hasOwn(node, 'muted')) delete node.muted;
        else node.muted = !!muted;
      }
      hushed.clear();
      for (const n of D.querySelectorAll('[data-up-hidden]')) { n.style.removeProperty('display'); n.removeAttribute('data-up-hidden'); }
      showHead();
    }

    // своего плеера на этой странице не будет: она снова целиком родному
    function giveBack(host, why) {
      console.warn('[player] ' + why + ', остаётся плеер сайта');
      host.claim.api.failed = why;
      player?.destroy();
      player = null;
      restoreNative();
      host.claim.release();
    }

    // ----- мягкий переход: фильм открывают без загрузки документа (softnav) -----
    // data = { v: 1, playlist, start, itemId, seasons, curSeason }: разобрано из ответа сервера, код страницы не выполнялся
    function checked(data) {
      const bad = (why) => { throw new Error('мягкий переход: ' + why); };
      const m = /*@addr kp.viewStartIdRe*/.exec(W.location.pathname);
      if (!data || data.v !== 1 || !Array.isArray(data.playlist) || !data.playlist.length) bad('нет списка записей');
      for (const e of data.playlist) if (!e || e.id == null || e.media_id == null || !/^https:/i.test(e.manifest)) bad('неполная запись');
      if (!m || String(data.itemId) !== m[1]) bad('данные не от этой страницы');
      return data;
    }
    function softApi(host) {
      let failed = false;
      const unmount = () => {
        if (!player) return;
        player.park();
        hushed.clear();   // родной этой страницы уходит вместе с ней
        host.claim.release();
      };
      return Object.freeze({
        v: 1,
        // синхронно и ничего не создаёт: готов ли плеер открыть этот адрес
        ready: (path) => !failed && typeof path === 'string' && isFilm(path) && !R.nativePage(path)
          && !nativeChosen(path) && !D.documentElement.hasAttribute('data-up-stale')
          && GM_getValue(ENABLED, true) !== false,
        // промис true: плеер стоит (видео ещё не качается); reject: страницу пусть грузит тот, кто звал
        async mount(data) {
          try {
            await show(host, adopt(checked(data)));
            return true;
          } catch (e) {
            failed = true;
            giveBack(host, e.message);
            throw e;
          }
        },
        unmount,
        prepare: host.prepare,
      });
    }

    return {
      id: 'kinopub',
      enabledKey: ENABLED,
      prewarm: 'prepare',
      matches: (loc) => R.isKinopub(loc.hostname),
      // страну сервера сайт пишет в адресе потока
      serverRegion: (url) => new URL(url, W.location.href).searchParams.get('loc'),
      start(host) {
        if (nativeChosen()) return false;
        addStyle(STYLE);
        host.claim.api.soft = softApi(host);
        // на списках плеера нет: страницу отпускаем до мягкого перехода на фильм
        if (isFilm(W.location.pathname)) open(host, addStyle(HOLD));
        else host.claim.release();
        return true;
      },
    };
  })();
