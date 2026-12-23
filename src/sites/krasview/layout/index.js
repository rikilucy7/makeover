// ==UserScript==
// @name         Krasview: сразу в плеер и раскладка как на Kinopub
// @namespace    rikilucy7.krasview.layout
// @version      1.9.1
// @description  Клик по постеру ведёт сразу на страницу с плеером (без промежуточной страницы канала); на странице видео: плеер сверху, серии, постер и инфо, «Вас также могут заинтересовать», рецензии, комментарии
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
// @connect      zseek.ru
// @connect      smartkino.ru
// @connect      sersoap.ru
// @connect      hlamer.ru
// @connect      krasview.ru
// @connect      qanime.ru
// @connect      rating.kinopoisk.ru
// @connect      st.kp.yandex.net
// @connect      avatars.mds.yandex.net
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_xmlhttpRequest
// @noframes
// @inject-into  content
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  // Устройство сайта (Krasview, он же zseek / smartkino / sersoap / hlamer):
  //  - каталог (/movie, /series, /anime): карточки ul.channel-gallery li > a ведут на страницу КАНАЛА /movie/<slug>
  //    (на другом домене: фильмы на smartkino.ru, сериалы на sersoap.ru) — это «предбанник»: постер, инфо и список видео;
  //  - в списке видео страницы канала ссылки a[itemprop=url][href^="/video/"], подпись в title: «Название - Фильм»;
  //    у сериала список серий (новые первыми, с пагинацией) и категории-сезоны #channel-category-line;
  //  - страница плеера /video/<id>-<slug>: заголовок .block-title.video со ссылкой на канал, #video-container, #video-side
  //    (баннер, загрузивший, описание, теги, таймкоды), #video-comments.
  // Скрипт: (1) переводит с канала на видео, (2) перекладывает страницу видео.

  const D = document;
  const root = D.documentElement;
  const HOSTS = /*@addr kv.hostsRe*/;
  const CH_RE = /^\/(movie|series|anime)\/([^\/?#]+)\/?$/;
  const LISTS = /^(fresh|top|topfollow|discussions|kinopoisk|user|tag|search|add|new|genre|year|country|filter)$/i;
  const TRAILER = /трейлер|тизер|trailer|teaser|ролик|превью|отрывок|кадры|за кадром|making|обзор|интервью|бонус|клип|саундтрек/i;
  const TTL_RV = 3 * 24 * 3600e3, TTL_INFO = 12 * 3600e3;

  const get = (k, d) => { try { return GM_getValue(k, d); } catch (e) { return d; } };
  const set = (k, v) => { try { GM_setValue(k, v); } catch (e) { /* ignore */ } };
  const S = { direct: get('direct', true) !== false, layout: get('layout', true) !== false, side: get('side', true) !== false, cards: get('cards', true) !== false, nocam: get('nocam', false) === true, filmframe: get('filmframe', true) !== false, adb: get('adb', true) !== false };

  /*@include adblock.js*/

  /*@include no-flash.js*/

  /*@include storage.js*/

  /*@include net.js*/

  /*@include pick-video.js*/

  /*@include jump.js*/

  /*@include card-links.js*/

  /*@include video/styles.js*/

  /*@include video/parse.js*/

  /*@include video/info.js*/

  /*@include video/episodes.js*/

  /*@include video/page.js*/

  /*@include catalog/icons.js*/

  /*@include catalog/styles.js*/

  /*@include catalog/search.js*/

  /*@include catalog/card-data.js*/

  /*@include catalog/posters.js*/

  /*@include catalog/ratings.js*/

  /*@include catalog/paging.js*/

  /*@include catalog/tag-filter.js*/

  /*@include catalog/soft-nav.js*/

  /*@include catalog/film-frame.js*/

  /*@include catalog/sidebar.js*/

  /*@include credit.js*/

  // =====================================================================
  // Запуск и меню
  // =====================================================================
  try {
    GM_registerMenuCommand('Блокировка рекламы и счётчиков: ' + (S.adb ? 'вкл' : 'выкл'), () => { set('adb', !S.adb); location.reload(); });
    GM_registerMenuCommand('Сразу в плеер: ' + (S.direct ? 'вкл' : 'выкл'), () => { set('direct', !S.direct); location.reload(); });
    GM_registerMenuCommand('Раскладка как на Kinopub: ' + (S.layout ? 'вкл' : 'выкл'), () => { set('layout', !S.layout); location.reload(); });
    GM_registerMenuCommand('Сайдбар как на Kinopub: ' + (S.side ? 'вкл' : 'выкл'), () => { set('side', !S.side); location.reload(); });
    GM_registerMenuCommand('Карточки 2:3 в каталоге: ' + (S.cards ? 'вкл' : 'выкл'), () => { set('cards', !S.cards); location.reload(); });
    GM_registerMenuCommand('Забыть последние серии', () => { set('last', {}); });
  } catch (e) { /* ignore */ }

  channelRedirect();
  videoPage();
  filmInit();   // до sideInit: щелчок по вкладке должен сначала отменить ждущий фильм, потом начать загрузку списка
  sideInit();
  creditInit();
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', initCards, { once: true }); else initCards();
})();
