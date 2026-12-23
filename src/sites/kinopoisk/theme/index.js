// ==UserScript==
// @name         Kinopoisk: темы
// @namespace    rikilucy7.kinopoisk.theme
// @version      1.6
// @description  Единые тёмная и светлая темы Кинопоиска для всех страниц (и «тёмных» HD-страниц, и белых) + выбор «Авто / Тёмная / Светлая»; убирает лишнее (реклама, Плюс, онлайн-кинотеатр, футер, cookies) — переключается в меню
// @match        https://www.kinopoisk.ru/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @connect      yastatic.net
// @connect      yandex.net
// @connect      kinopoisk.ru
// @connect      kinopoisk-ru.clstorage.net
// @run-at       document-start
// ==/UserScript==

/*
 * Как это устроено
 * ----------------
 * У Кинопоиска нет собственного переключателя темы: каждый компонент заранее
 * рендерится в «светлом» или «тёмном» варианте (rootDark/rootLight и т. п.), а
 * цвета вписаны прямо в CSS-модули. Поэтому класс или атрибут на <html> ничего
 * не даст. Делаем так:
 *
 *  1. Во всех таблицах стилей каждый нейтральный цвет заменяется на
 *     var(--kt-<тип>-<цвет>, исходный цвет). Пока переменная не задана, страница
 *     выглядит как раньше. Таблицы с чужого домена без CORS (старые страницы:
 *     поиск, списки) скачиваем через GM_xmlhttpRequest и подключаем копией.
 *  2. По вычисленному фону находим «поверхности» и помечаем их data-kt:
 *       l — сайт нарисовал здесь светлое, d — тёмное, c — цветное/картинка
 *     (внутри c палитра не трогается: белый текст на оранжевой кнопке остаётся).
 *  3. Палитры (переменные --kt-*) задаются на элементах [data-kt=l|d] для
 *     текущей темы: светлое → тёмное, тёмное → светлое и т. д. Переменные
 *     наследуются, поэтому всё содержимое поверхности перекрашивается само.
 *  4. Монохромные иконки (data:svg), которые на новом фоне пропали бы,
 *     получают filter: invert(1).
 */
(function () {
  'use strict';
  // на document-start <html> может ещё не существовать
  if (!document.documentElement) {
    new MutationObserver((_, o) => { if (document.documentElement) { o.disconnect(); main(); } }).observe(document, { childList: true });
  } else main();

  function main() {

  const DOC = document.documentElement;
  const MODES = ['auto', 'dark', 'light'];
  const LABELS = { auto: 'Тема: как в системе', dark: 'Тема: тёмная', light: 'Тема: светлая' };
  const sysDark = matchMedia('(prefers-color-scheme: dark)');

  let mode = GM_getValue('mode', 'auto');
  if (!MODES.includes(mode)) mode = 'auto';
  let clean = GM_getValue('clean', true) !== false;   // «Убрать лишнее», по умолчанию включено
  try { localStorage.setItem('kt-clean', clean ? '1' : '0'); } catch (e) { /* для скрипта «Kinopoisk: скорость»: прячем ли Плюс и промо */ }
  const theme = () => (mode === 'auto' ? (sysDark.matches ? 'dark' : 'light') : mode);

  /*@include color.js*/

  /*@include palette.js*/

  /*@include css-rules.js*/

  /*@include base-styles.js*/

  /*@include sheets.js*/

  /*@include surfaces.js*/

  /*@include watch.js*/

  /*@include buttons.js*/

  // ======================================================================
  // Старт
  // ======================================================================
  DOC.classList.add('kt-pending');
  setTheme(false);
  document.addEventListener('DOMContentLoaded', () => {
    DOC.classList.toggle('kt-legacy', !!document.querySelector('#block_right_wrapper, .shadow-restyle, #block_left_pad'));   // старый движок
    afterSheet();
    fullScanNeeded = true;
    scheduleScan(0);
    mountButton();
    setTimeout(() => { DOC.classList.remove('kt-pending'); }, 2000);   // страховка
  });
  window.addEventListener('load', () => {
    loadedAt = Date.now();
    fullScanNeeded = true;
    scheduleScan(0);
    mountButton();
  });
  }
})();
