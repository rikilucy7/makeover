// ==UserScript==
// @name         Krasview: темы
// @namespace    rikilucy7.krasview.theme
// @version      1.9
// @description  Две аккуратные темы для Krasview (zseek / smartkino / sersoap / hlamer): почти чёрная и светлая, выбор «Авто / Тёмная / Светлая»; шапка и подвал скрыты, контент на всю ширину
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
// @match        https://qanime.ru/*
// @match        https://*.qanime.ru/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_addStyle
// @grant        GM_registerMenuCommand
// @grant        GM_addValueChangeListener
// @noframes
// @inject-into  content
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  function main() {
    /*@include modes.js*/

    /*@include styles.js*/
    /*@include inject.js*/

    /*@include switch.js*/

    /*@include buttons.js*/

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
  }

  // при document-start корневого элемента ещё может не быть
  if (document.documentElement) {
    main();
  } else {
    const rootWatch = new MutationObserver(() => {
      if (document.documentElement) { rootWatch.disconnect(); main(); }
    });
    rootWatch.observe(document, { childList: true });
  }
})();
