// ==UserScript==
// @name         Kinopub: звук
// @namespace    rikilucy7.kinopub.audio
// @version      0.3.1
// @description  Звук плеера в реальном времени (Web Audio): ночной режим, разборчивая речь, тихий режим, объём, бас. Профили «ТВ» и «Наушники» (выбор вручную). Кнопка в плеере (родном Kinopub и общем Uniplayer: Kinopub, Krasview), ⌥N ночной режим, ⌥X весь звук. Для vx (0.14+): удары в басу (window.__kaSnd), звук не меняется
// @match        *://kino.watch/*
// @match        *://*.kino.watch/*
// @match        *://kino.pub/*
// @match        *://*.kino.pub/*
// @match        https://zseek.ru/video/*
// @match        https://*.zseek.ru/video/*
// @match        https://smartkino.ru/video/*
// @match        https://*.smartkino.ru/video/*
// @match        https://sersoap.ru/video/*
// @match        https://*.sersoap.ru/video/*
// @match        https://hlamer.ru/video/*
// @match        https://*.hlamer.ru/video/*
// @match        https://krasview.ru/video/*
// @match        https://*.krasview.ru/video/*
// @grant        GM_addStyle
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        unsafeWindow
// @noframes
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  // Окно страницы. С @grant unsafeWindow это настоящий window страницы, а не песочница.
  const W = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
  const LOG = (...a) => { try { console.log('[kpa]', ...a); } catch (e) { /* консоли нет */ } };
  const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌥' : 'Alt+';
  const OWN_DELAY_MS = (W.__KPA_TEST__ && W.__KPA_TEST__.ownDelay) || 2000;   // сколько ждать страницу после начала воспроизведения
  const SLEEP_MS = 1500;                // пауза видео дольше этого: наш AudioContext засыпает (suspend), на play просыпается
  const SUB_SAMPLES = 4;                // длина отрезка пересчёта выравнивания в воркле (log10/pow раз на отрезок)
  const LOOKAHEAD_MS = 5;               // упреждение лимитера (это и есть наша добавочная задержка)

  /*@include settings.js*/

  /*@include params.js*/

  /*@include worklet.js*/

  /*@include chain.js*/

  /*@include capture.js*/

  // ======================================================================
  // Стили
  // ======================================================================
  GM_addStyle(`
    /*@include styles.css*/
  `);

  /*@include ../../shared/design/icons.js*/

  /*@include panel.js*/

  /*@include host.js*/

  // ======================================================================
  // Слежение за плеером
  // ======================================================================
  function bindVideo(v) {
    if (v.__kpaBound) return;
    v.__kpaBound = true;
    // Свой источник создаём не сразу: даём странице шанс создать свой (тогда перехватим его)
    const go = () => {
      if (engines.has(v) || v.__kpaTimer) return;
      v.__kpaTimer = setTimeout(() => {
        v.__kpaTimer = 0; v.__kpaTried = true;
        if (!v.paused) ensureOwn(v).then(() => { const e = engines.get(v); if (e) e.refresh(); });
      }, OWN_DELAY_MS);
    };
    v.addEventListener('playing', go);
    // Пауза: граф Web Audio крутит рендер-квант 375 раз в с и на тишине (~6 п.п. ядра в замерах), поэтому наш контекст усыпляем; play будит
    v.addEventListener('play', wakeOwn);
    v.addEventListener('playing', wakeOwn);
    v.addEventListener('pause', () => armSleep(v));
    v.addEventListener('ended', () => armSleep(v));
    v.addEventListener('volumechange', () => { const e = engines.get(v); if (e) e.refresh(); else resumeOwn(); });
    if (!v.paused) go();
  }
  // Сон нашего контекста: только когда ВСЕ видео с нашими источниками на паузе (или закончились); чужие контексты страницы не трогаем
  let sleepTimer = 0;
  function armSleep(v) {
    clearTimeout(sleepTimer);
    if (!ownCtx || ownCtx.state !== 'running') return;
    sleepTimer = setTimeout(() => {
      sleepTimer = 0;
      if (!ownCtx || ownCtx.state !== 'running') return;
      for (const e of engines.values()) if (e.ctx === ownCtx && !e.video.paused) return;
      sleeping = true;
      ownCtx.suspend().catch(() => { sleeping = false; });
    }, SLEEP_MS);
  }
  function wakeOwn() {
    clearTimeout(sleepTimer); sleepTimer = 0;
    if (ownCtx && (ownCtx.state === 'suspended' || sleeping)) { sleeping = false; ownCtx.resume().catch(() => {}); }
  }
  const resumeOwn = () => {
    if (ownCtx && ownCtx.state === 'suspended' && !sleeping) ownCtx.resume().catch(() => {});
    const v = curVideo;
    if (v && v.__kpaTried && !v.paused && !engines.has(v)) ensureOwn(v).then(() => { const e = engines.get(v); if (e) e.refresh(); });   // только после выдержки: страница могла ещё создать свой источник
  };
  for (const ev of ['pointerdown', 'keydown']) window.addEventListener(ev, resumeOwn, true);

  function tick() {
    const h = HOST.find();
    if (!h) return;
    mountUi(h);
    const v = h.video;
    if (v) { curVideo = v; bindVideo(v); }
    // громкость плеера: освежаем параметры
    for (const e of engines.values()) e.refresh();
    if (ownCtx && ownCtx.state === 'suspended' && curVideo && !curVideo.paused) { sleeping = false; ownCtx.resume().catch(() => {}); }
  }
  setInterval(tick, 1000);
  setInterval(() => { if (ui && ui.pop.classList.contains('open')) updateFoot(); }, 100);
})();
