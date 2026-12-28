// ==UserScript==
// @name         Kinopub: кадр — убрать полосы и подсветка
// @namespace    rikilucy7.kinopub.frame
// @version      2.4.1
// @description  Зум, убирающий чёрные полосы (вшитые и от пропорций экрана), и подсветка вокруг кадра: продолжение кадра (WebGPU), мягкая как в YouTube, подстройка под сцену, свет от ярких мест, движение в полосах, мягкий шов. Кнопка в плеере (родном Kinopub и общем Uniplayer: Kinopub, Krasview). ⌥Z зум, ⌥A подсветка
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
// @grant        unsafeWindow
// @grant        GM_setValue
// @noframes
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  /*@include settings.js*/

  /*@include attach.js*/

  /*@include zoom.js*/

  /*@include scene.js*/

  /*@include bars.js*/

  /*@include glow.js*/

  /*@include motion.js*/

  /*@include continuation.js*/

  /*@include loop.js*/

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
  // Поиск плеера
  // ======================================================================
  let n = 0;
  setInterval(() => safe(() => {
    if (n++ % 10 === 0) {
      const h = HOST.find();
      if (h) {
        mountUi(h);
        const v = h.video;
        if (v && (!F || F.video !== v)) attach(v);
        else if (!v && F) detach();
        else if (F) applyZoom();   // подстраховка: размеры могли смениться без событий
      } else if (F && !F.video.isConnected) detach();
      if (ui && ui.pop.classList.contains('open')) updateStat();
    }
    loop();
  }), TICK_MS);
})();
