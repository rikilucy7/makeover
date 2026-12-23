// ==UserScript==
// @name         Krasview: скорость
// @namespace    rikilucy7.krasview.speed
// @version      1.1.0
// @description  Видео на Krasview стартует сразу: пока вы на странице, заранее и в фоне докачивается начало фильма (манифест DASH, индексы и первый кусок), и по нажатию «играть» плеер берёт их из кэша (в замере ~2,8 с → ~0,5 с). Выключатель в меню Violentmonkey
// @match        https://zseek.ru/*
// @match        https://*.zseek.ru/*
// @match        https://smartkino.ru/*
// @match        https://*.smartkino.ru/*
// @match        https://sersoap.ru/*
// @match        https://*.sersoap.ru/*
// @match        https://hlamer.ru/*
// @match        https://*.hlamer.ru/*
// @match        https://krasview.ru/*
// @match        https://*.krasview.ru/*
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @run-at       document-start
// ==/UserScript==

/*
 * Что и почему
 * ------------
 * С uBlock Origin Lite (в нём включён RU AdList) Krasview уже лёгкий: реклама, «скин» страницы, баннеры
 * /content/stargate/*, VAST-преролл (/stargate/?mode=vast) и все счётчики режутся, остаются только свои
 * скрипты сайта (~150 КБ) и постеры. Лишнего, что стоило бы резать ещё, не нашлось.
 *
 * Долго только одно: старт видео. Плеер (mediaelement + Shaka, DASH) ничего не грузит до нажатия «играть»,
 * а потом по очереди: манифест .mpd → индексы (sidx) видео и звука → инициализация и первый кусок видео
 * (~600 КБ). Это ~2,5 с ожидания на каждом фильме и серии.
 *
 * Скрипт ловит ответ /ajax/video_src (там адрес .mpd), после загрузки страницы в фоне (низкий приоритет)
 * запрашивает те же байты тем же способом, что и Shaka (fetch cors, без кук, те же Range), и они ложатся
 * в HTTP-кэш браузера (у CDN max-age 10 лет). По нажатию Shaka получает всё из кэша.
 *   - дорожка видео: как выберет плеер (ABR выключен, потолок 720p): наибольшая высота ≤ 720;
 *   - звук: дорожка «au<N>» (N из sessionStorage.audioTrack для этого канала, иначе из конфига, иначе 1);
 *   - кусок: тот, с которого начнётся показ (#мм:сс в адресе или сохранённая позиция localStorage pos<id>).
 * Цена: ~0,7 МБ на каждую открытую страницу /video/, даже если не смотреть. С включённой экономией трафика
 * (navigator.connection.saveData) не работает. Если вы нажали «играть» раньше, чем докачалось, фоновая
 * закачка прерывается и не мешает плееру.
 */
(function () {
  'use strict';
  const W = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;

  let optWarm = GM_getValue('warm', true) !== false;
  GM_registerMenuCommand(`Быстрый старт видео: ${optWarm ? 'вкл' : 'выкл'} (нажать = переключить, нужна перезагрузка)`, () => {
    optWarm = !optWarm;
    GM_setValue('warm', optWarm);
  });
  if (!optWarm) return;
  try { if (W.navigator.connection && W.navigator.connection.saveData) return; } catch (e) { /* нет API */ }

  const debug = (() => { try { return W.localStorage.getItem('kvs-debug') === '1'; } catch (e) { return false; } })();
  const log = (...a) => { if (debug) W.console.log('[kv-speed]', ...a); };
  const state = { phase: 'idle', bytes: 0, ms: 0, picked: null };
  try { W.__kvSpeed = state; } catch (e) { /* ignore */ }

  const nativeFetch = W.fetch.bind(W);
  let started = false;
  let abort = null;

  // ---------- ловим адрес манифеста ----------
  const XP = W.XMLHttpRequest.prototype;
  const xOpen = XP.open;
  XP.open = function (method, url) {
    try {
      if (!started && typeof url === 'string' && /*@addr kv.videoSrcRe*/.test(url)) {
        const x = this;
        const videoId = (/[?&]video_id=(\d+)/.exec(url) || [])[1] || '';
        x.addEventListener('load', () => {
          try {
            const d = JSON.parse(x.responseText);
            if (d && typeof d.url === 'string' && /\.mpd(\?|$)/.test(d.url)) schedule(d.url, videoId);
          } catch (e) { /* не JSON: плеер возьмёт адрес из страницы, мы ничего не делаем */ }
        });
      }
    } catch (e) { /* ignore */ }
    return xOpen.apply(this, arguments);
  };

  // Если на странице работает свой плеер (скрипт uniplayer, флаг window.__uniplayer.claimed), он сам заранее
  // готовит начало потока (по наведению на плеер) и родной плеер не стартует: прогрев был бы второй закачкой тех же данных.
  const uniplayerOwns = () => { try { return !!(W.__uniplayer && W.__uniplayer.claimed); } catch (e) { return false; } };

  function schedule(mpd, videoId) {
    if (started) return;
    if (uniplayerOwns()) { started = true; state.phase = 'uniplayer'; log('уступаю uniplayer'); return; }
    started = true;   // только первое видео страницы; «следующая серия» в плеере уже играет сама
    const go = () => {
      const run = () => (uniplayerOwns() ? Promise.resolve() : warm(mpd, videoId)).catch((e) => { state.phase = 'error'; log('error', e); });
      if (W.requestIdleCallback) W.requestIdleCallback(run, { timeout: 1500 }); else W.setTimeout(run, 300);
    };
    if (W.document.readyState === 'complete') go(); else W.addEventListener('load', go, { once: true });
    // нажали «играть» раньше, чем мы докачали: уступаем плееру
    const stop = (e) => {
      if (state.phase === 'done' || !abort) return;
      const t = e && e.target;
      if (e && e.type === 'pointerdown' && !(t && t.closest && t.closest('.mejs-container, #video-flash, #video-container'))) return;
      abort.abort();
      state.phase = 'aborted';
      log('aborted by', e ? e.type : '?');
    };
    W.addEventListener('pointerdown', stop, true);
    W.addEventListener('play', stop, true);
  }

  // ---------- позиция старта ----------
  function startTime(videoId, duration) {
    const h = /^#?(\d+):(\d+)(?::(\d+))?$/.exec(W.location.hash || '');
    if (h) return h[3] !== undefined ? (+h[1] * 60 + +h[2]) * 60 + +h[3] : +h[1] * 60 + +h[2];
    let p = 0;
    try { p = parseFloat(W.localStorage.getItem('pos' + videoId)) || 0; } catch (e) { /* ignore */ }
    // так же, как сайт (get_Position): у самого конца позицию не продолжают
    if (duration && ((duration > 150 && p > duration - 30) || (duration <= 150 && p > duration - 15))) p = 0;
    return p > 0 ? p : 0;
  }

  // ---------- sidx: байтовые диапазоны куска, где время t ----------
  // Плеер сдвигает время на edit list (здесь ~0,08 с), поэтому у самой границы куска берём и предыдущий.
  function sidxRanges(buf, indexStart, t) {
    const dv = new DataView(buf);
    const boxSize = dv.getUint32(0);
    if (String.fromCharCode(dv.getUint8(4), dv.getUint8(5), dv.getUint8(6), dv.getUint8(7)) !== 'sidx') return [];
    const ver = dv.getUint8(8);
    let p = 12 + 4;   // version/flags + reference_ID
    const ts = dv.getUint32(p); p += 4;
    let ept, first;
    if (ver === 0) { ept = dv.getUint32(p); first = dv.getUint32(p + 4); p += 8; }
    else { ept = Number(dv.getBigUint64(p)); first = Number(dv.getBigUint64(p + 8)); p += 16; }
    p += 2;
    const count = dv.getUint16(p); p += 2;
    let off = indexStart + boxSize + first;
    let time = ept / ts;
    let prev = null;
    for (let i = 0; i < count; i++, p += 12) {
      const size = dv.getUint32(p) & 0x7fffffff;
      const dur = dv.getUint32(p + 4) / ts;
      const cur = [off, off + size - 1];
      if (t < time + dur || i === count - 1) return prev && t - time < 0.5 ? [prev, cur] : [cur];
      prev = cur;
      off += size;
      time += dur;
    }
    return [];
  }

  function audioN(channel, nTracks, cfgTrack) {
    try {
      const s = W.sessionStorage.getItem('audioTrack');
      if (s) {
        const [ch, n, tr] = s.split(':');
        if (ch === String(channel) && String(n) === String(nTracks) && +tr > 0) return +tr;
      }
    } catch (e) { /* ignore */ }
    return +cfgTrack > 0 ? +cfgTrack : 1;
  }

  async function warm(mpdUrl, videoId) {
    if (W.document.visibilityState === 'hidden') {
      // фоновая вкладка: подождём, пока её откроют
      await new Promise((r) => W.document.addEventListener('visibilitychange', function f() {
        if (W.document.visibilityState !== 'hidden') { W.document.removeEventListener('visibilitychange', f); r(); }
      }));
    }
    const v = W.document.getElementById('video-flash');
    if (v && !v.paused) return;   // уже играет (currentTime не смотрим: сайт сразу ставит сохранённую позицию)
    abort = new AbortController();
    const t0 = W.performance.now();
    state.phase = 'running';
    const get = async (url, range) => {
      const r = await nativeFetch(url, {
        mode: 'cors', credentials: 'same-origin', priority: 'low', signal: abort.signal,
        headers: range ? { Range: 'bytes=' + range } : {},
      });
      const b = await r.arrayBuffer();
      state.bytes += b.byteLength;
      return b;
    };
    const text = new TextDecoder().decode(await get(mpdUrl));
    const doc = new W.DOMParser().parseFromString(text, 'application/xml');
    const durM = /PT(?:(\d+)H)?(?:(\d+)M)?(?:([\d.]+)S)?/.exec((doc.documentElement && doc.documentElement.getAttribute('mediaPresentationDuration')) || '');
    const duration = durM ? (+(durM[1] || 0)) * 3600 + (+(durM[2] || 0)) * 60 + parseFloat(durM[3] || 0) : 0;
    const base = new URL('.', mpdUrl).href;

    const sets = [...doc.getElementsByTagName('AdaptationSet')];
    const reps = (as) => [...as.getElementsByTagName('Representation')].map((r) => {
      const sb = r.getElementsByTagName('SegmentBase')[0];
      const bu = r.getElementsByTagName('BaseURL')[0];
      const init = sb && sb.getElementsByTagName('Initialization')[0];
      if (!sb || !bu || !init || !sb.getAttribute('indexRange')) return null;
      return {
        url: new URL(bu.textContent.trim(), base).href,
        h: +r.getAttribute('height') || 0, bw: +r.getAttribute('bandwidth') || 0,
        idx: sb.getAttribute('indexRange'), init: init.getAttribute('range'),
      };
    }).filter(Boolean);

    // видео: как у плеера (restrictions.maxHeight 720, ABR выкл): самая высокая дорожка до 720p
    const vids = sets.filter((s) => s.getAttribute('contentType') === 'video' || /video/.test(s.getAttribute('mimeType') || '')).flatMap(reps);
    const under = vids.filter((r) => r.h && r.h <= 720);
    const pool = under.length ? under : vids;
    const video = pool.sort((a, b) => (b.h - a.h) || (b.bw - a.bw))[0];
    // звук: au<N>
    const fl = W.document.getElementById('video-flash');
    const nTracks = (fl && fl.getAttribute('audio')) || '';
    const channel = (fl && fl.getAttribute('channel')) || '';
    const n = audioN(channel, nTracks, fl && fl.getAttribute('track'));
    const auds = sets.filter((s) => s.getAttribute('contentType') === 'audio' || /audio/.test(s.getAttribute('mimeType') || ''));
    const aset = auds.find((s) => s.getAttribute('lang') === 'au' + n) || auds[0];
    const audio = aset ? reps(aset)[0] : null;

    const t = startTime(videoId, duration);
    state.picked = { video: video && video.url.split('/').pop(), audio: audio && audio.url.split('/').pop(), t };
    log('picked', state.picked);

    await Promise.all([video, audio].filter(Boolean).map(async (r) => {
      const [is] = r.idx.split('-').map(Number);
      const idx = await get(r.url, r.idx);
      await get(r.url, r.init);
      for (const seg of sidxRanges(idx, is, t)) await get(r.url, seg[0] + '-' + seg[1]);
    }));
    state.ms = Math.round(W.performance.now() - t0);
    state.phase = 'done';
    log('done', state.bytes, 'bytes', state.ms, 'ms');
  }
})();
