// ==UserScript==
// @name         Kinopub: улучшение картинки (WebGPU)
// @namespace    rikilucy7.vx
// @version      0.14.1
// @description  Чёткость без ореолов (guided filter), тени, чёрная точка, deband, RCAS или Adaptive Sharpen, зерно + автоподстройка под сцену. Ещё: чёткий цвет (4:2:0), живые цвета, дехейз, многослойная чёткость. «База»: нейтральный режим (всё по нулям = исходное видео), фильтры страницы, масштабирование (бикубическое, Lanczos-2), гамма/контраст/насыщенность. Вся обработка идёт в разрешении видео, к размеру экрана картинку приводит один дешёвый проход (там же зерно и шторка); авто-облегчение при просадках. HDR (выкл по умолчанию): SDR→HDR для бликов, ламп, вспышек и огня/взрывов (крупное яркое тёплое), свечение вокруг, порог относительно сцены; кожа, стены, небо, субтитры не меняются; на HDR-экране (extended-холст). Пометки «тут лажа» для отладки HDR: ⌥B сохраняет последние ~2 с (кадр + маски блики/огонь/вспышка + числа) и кадр покрупнее в IndexedDB, выгрузка одним .json. Плавность (интерполяция кадров 24/25/30 → частота экрана, выкл по умолчанию; отдельная кнопка рядом с ✦, ⌥M): классика на потоке движения с откатом на повтор кадра по доверию. Кнопка ✦ в плеере (родном Kinopub и общем Uniplayer: Kinopub, Krasview). ⌥E вкл/выкл, ⌥C шторка, ⌥H HDR, ⌥B пометка, ⌥M плавность (ползунок «Плавность ↔ Чистота»: на быстром движении сомнительные места показывают ближайший настоящий кадр). Резкость по зонам и нейро-режимы (выкл по умолчанию, секция в панели плавности): чёткость и RCAS только на резких тайлах (боке, ровное и шум не усиливаются, лица слабее, огонь без резкости); эксперименты: Anime4K Restore (MIT) по огню, тексту и лицам, «Мощный» (UL); уровень плавности «Классика + RIFE (куски)» (0.12.0, выкл по умолчанию): нейросеть RIFE 4.25 на WebGPU считает только самые трудные тайлы кадра (веса rife425_wgsl_f16.bin загружаются в панели), остальное классика; HDR 0.14.0: противотень вокруг огня и бликов, «звук подтверждает вспышку» (с «Kinopub: звук» 0.3+), предвспышка (выкл)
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
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @grant        GM_xmlhttpRequest
// @connect      cdn.jsdelivr.net
// @grant        GM_unregisterMenuCommand
// @noframes
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';
  if (!navigator.gpu) return;

  /*@include settings.js*/

  /*@include tips.js*/

  /*@include groups.js*/

  /*@include shaders/picture.js*/

  /*@include shaders/hdr.js*/


  /*@include shaders/adaptive-sharpen.js*/

  /*@include shaders/experiments.js*/

  /*@include shaders/ravu.js*/

  /*@include shaders/smooth.js*/

  /*@include gpu.js*/

  /*@include scene.js*/

  /*@include auto.js*/

  /*@include extra.js*/

  const DEPTH = (() => {
  /*@include depth/net.js*/
  /*@include depth/shaders.js*/
  /*@include depth/own.js*/
  /*@include depth/engine.js*/
  })();

  /*@include pipeline/attach.js*/

  /*@include pipeline/experiments.js*/

  /*@include pipeline/params.js*/

  /*@include pipeline/hdr.js*/

  /*@include pipeline/ease.js*/

  /*@include pipeline/render.js*/

  /*@include pipeline/hdr-idle.js*/


  /*@include marks.js*/

  // ======================================================================
  // Стили
  // ======================================================================
  GM_addStyle(`
  /*@include styles.css*/
  `);

  /*@include ../../shared/design/icons.js*/

  /*@include panel.js*/

  /*@include style-strip.js*/

  /*@include extra-panel.js*/

  /*@include fine-panel.js*/

  /*@include hdr-panel.js*/

  /*@include hfx-panel.js*/

  /*@include dbg.js*/

  /*@include smooth/engine.js*/

  /*@include smooth/panel.js*/

  /*@include smooth/ml.js*/
  /*@include models.js*/

  /*@include smooth/rife-ort.js*/

  /*@include smooth/rife-wgsl.js*/

  /*@include smooth/rife-tiles.js*/

  /*@include zones/weights.js*/

  /*@include zones/shaders.js*/

  /*@include zones/networks.js*/

  /*@include zones/engine.js*/

  /*@include zones/panel.js*/

  /*@include sr/weights.js*/
  /*@include sr/nets.js*/
  /*@include sr/shaders.js*/
  /*@include sr/engine.js*/
  /*@include sr/still.js*/
  /*@include sr/panel.js*/
  /*@include anime/weights.js*/
  /*@include anime/engine.js*/
  /*@include anime/panel.js*/
  /*@include degrain/shaders.js*/
  /*@include degrain/engine.js*/
  /*@include real4k.js*/
  /*@include host.js*/

  // ======================================================================
  // Поиск плеера
  // ======================================================================
  let failT = -1e9;      // WebGPU нет или не собрался: спрашиваем снова не каждую секунду
  function tick() {
    const h = HOST.find();
    if (!h) { if (st && !st.video.isConnected) detach(); return; }
    mountPanels(h);
    if (hiddenNow.length && ui) { toast(`Спрятано: ${hiddenNow.join(", ")}. Вернуть: настройки «Картинки» → «Кнопки в плеере»`, 8000); hiddenNow = []; }
    const v = h.video;
    if (v && attaching !== v && (!st || st.video !== v) && performance.now() - failT > 30000) {
      lastError = '';
      attach(v).catch((e) => { failT = performance.now(); fail(e); });
    }
  }
  groupSync();
  tick();
  setInterval(() => { tick(); syncPageFilter(); frcSecond(); easeTell(); }, 1000);
  setInterval(panelTick, 500);
})();
