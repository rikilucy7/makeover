// ==UserScript==
// @name         Kinopoisk: скорость
// @namespace    rikilucy7.kinopoisk.speed
// @version      1.0.0
// @description  Быстрее грузит Кинопоиск: не запрашивает лишнее (Плюс, счётчики кликов, обновление браузера, логи плеера, скрытые промо-виджеты) и не грузит видеоплеер, пока он не нужен (фоновое видео героя на странице фильма). Выключатели в меню Violentmonkey
// @match        https://www.kinopoisk.ru/*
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
 * uBlock Origin Lite уже режет рекламу и известные трекеры. Остаётся то, что он не знает или не должен трогать:
 *
 *  1. «Лишнее» (вкл по умолчанию, меню «Не грузить лишнее»):
 *     - счётчики кликов yandex.ru/clck/click (десятки пингов), логи плеера log.strm,
 *       обновлялка браузера, iframe tag-manager;
 *     - Яндекс Плюс (payment-widget, offers, events): блок спрятан скриптом «Kinopoisk: темы» («Убрать лишнее»),
 *       а запросы идут; отключается, если «Убрать лишнее» выключено (тема кладёт это в localStorage `kt-clean`);
 *     - промо-трейлер главной (iframe widgets.kinopoisk.ru/discovery/trailer): тоже спрятан темой.
 *     Запрос получает такую же ошибку, как от блокировщика (fetch отклоняется, у скрипта/картинки/iframe — error).
 *
 *  2. Видеоплеер по требованию (вкл по умолчанию, меню «Плеер по требованию»): на главной и на странице фильма/сериала
 *     Кинопоиск сразу грузит Яндекс-плеер (~700 КБ скриптов, воркер, свой HLS) ради фонового видео героя.
 *     Скрипты плеера придерживаются до первого нажатия не по ссылке (кнопка, звук, оценка и т. п.);
 *     до этого в герое остаётся постер. Страницы трейлеров и просмотра (/video/ и др.) не затрагиваются.
 *     Выкл: фоновое видео играет как раньше.
 *
 * Перехват: fetch, XMLHttpRequest, sendBeacon, src у script/iframe/img (свойство и setAttribute) в мире страницы.
 * Перезагрузка страницы нужна после смены пунктов меню.
 */
(function () {
  'use strict';
  const W = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;

  let optBlock = GM_getValue('block', true) !== false;
  let optPlayer = GM_getValue('player', true) !== false;
  GM_registerMenuCommand(`Не грузить лишнее: ${optBlock ? 'вкл' : 'выкл'} (нажать = переключить, нужна перезагрузка)`, () => { GM_setValue('block', !optBlock); optBlock = !optBlock; });
  GM_registerMenuCommand(`Плеер по требованию: ${optPlayer ? 'вкл' : 'выкл'} (нажать = переключить, нужна перезагрузка)`, () => { GM_setValue('player', !optPlayer); optPlayer = !optPlayer; });
  if (!optBlock && !optPlayer) return;

  // «Убрать лишнее» в теме выключено — Плюс и промо-трейлер на виду, их не трогаем
  let cleanOn = true;
  try { cleanOn = W.localStorage.getItem('kt-clean') !== '0'; } catch (e) { /* без localStorage считаем, что включено */ }

  // static-mon (мониторинг доступности статики) НЕ блокируем: Яндекс по его провалу решает, что стоит блокировщик,
  // и со второго захода отдаёт всю статику через прокси kinopoisk-ru.clstorage.net без общего кэша (проверено: +2 МБ, FCP вдвое дольше)
  const JUNK = [
    /^https?:\/\/(browser-updater\.yandex\.net|log\.strm\.yandex\.ru)\//i,
    /^https?:\/\/yastatic\.net\/browser-updater\//i,
    /^https?:\/\/yandex\.ru\/clck\/click/i,
    /\/tag-manager\/release\//i,
  ];
  const HIDDEN = [
    /^https?:\/\/(payment-widget\.plus\.kinopoisk\.ru|api\.acquisition-gwe\.plus\.kinopoisk\.ru|api\.events\.plus\.yandex\.net)\//i,
    /^https?:\/\/widgets\.kinopoisk\.ru\/discovery\/trailer\//i,
  ];
  const PLAYER = /^https?:\/\/yastatic\.net\/(yandex-video-player-iframe-api|s3\/kinopoisk-frontend\/ott\/)/i;
  // страницы, где плеер нужен только для фонового видео: карточка фильма/сериала и (если промо спрятано темой) главная
  const lazyPage = () => /^\/(film|series)\/\d+\/?$/.test(W.location.pathname) || (cleanOn && W.location.pathname === '/');

  const abs = (u) => { try { return new URL(String(u), W.location.href).href; } catch (e) { return ''; } };
  // 'block' | 'hold' | ''
  let released = false;
  function classify(url) {
    const u = abs(url);
    if (!u || u.startsWith('data:') || u.startsWith('blob:')) return '';
    if (optBlock) {
      for (const re of JUNK) if (re.test(u)) return 'block';
      if (cleanOn) for (const re of HIDDEN) if (re.test(u)) return 'block';
    }
    if (optPlayer && !released && PLAYER.test(u) && lazyPage()) return 'hold';
    return '';
  }

  // ---------- fetch / XHR / beacon ----------
  const nativeFetch = W.fetch;
  W.fetch = function (input) {
    let u = '';
    try { u = typeof input === 'string' ? input : (input && input.url) || String(input); } catch (e) { /* пусть решит браузер */ }
    if (u && classify(u) === 'block') return Promise.reject(new TypeError('Failed to fetch'));
    return nativeFetch.apply(this, arguments);
  };

  const XP = W.XMLHttpRequest.prototype;
  const xOpen = XP.open, xSend = XP.send;
  const xBlocked = new WeakSet();
  XP.open = function (method, url) {
    try { if (classify(url) === 'block') xBlocked.add(this); else xBlocked.delete(this); } catch (e) { /* ignore */ }
    return xOpen.apply(this, arguments);
  };
  XP.send = function () {
    if (xBlocked.has(this)) {
      const x = this;
      W.setTimeout(() => {
        for (const t of ['error', 'loadend']) x.dispatchEvent(new W.ProgressEvent(t));
      }, 0);
      return undefined;
    }
    return xSend.apply(this, arguments);
  };

  const NP = W.Navigator && W.Navigator.prototype;
  if (NP && NP.sendBeacon) {
    const nb = NP.sendBeacon;
    NP.sendBeacon = function (url) {
      let k = '';
      try { k = classify(url); } catch (e) { /* ignore */ }
      return k === 'block' ? true : nb.apply(this, arguments);
    };
  }

  // ---------- src у script / iframe / img ----------
  const DEAD = 'blob:' + W.location.origin + '/00000000-0000-4000-8000-000000000000';   // мёртвый адрес: загрузка сразу падает с событием error
  const held = [];   // { el, url, apply }
  try { W.__ksSpeed = { held, get released() { return released; } }; } catch (e) { /* ignore */ }
  function intercept(el, url, apply) {
    const k = classify(url);
    if (k === 'block') {
      if (el.nodeName === 'IFRAME') apply('about:blank'); else apply(DEAD);
      return true;
    }
    if (k === 'hold' && el.nodeName === 'SCRIPT') {
      held.push({ el, url: String(url), apply });
      return true;
    }
    return false;
  }
  for (const [ctor, name] of [[W.HTMLScriptElement, 'SCRIPT'], [W.HTMLIFrameElement, 'IFRAME'], [W.HTMLImageElement, 'IMG']]) {
    if (!ctor) continue;
    const d = Object.getOwnPropertyDescriptor(ctor.prototype, 'src');
    if (!d || !d.set) continue;
    Object.defineProperty(ctor.prototype, 'src', {
      configurable: true, enumerable: d.enumerable, get: d.get,
      set(v) {
        const el = this;
        try { if (intercept(el, v, (u) => d.set.call(el, u))) return; } catch (e) { /* ignore */ }
        d.set.call(el, v);
      },
    });
  }
  const nativeSetAttr = W.Element.prototype.setAttribute;
  W.Element.prototype.setAttribute = function (name, value) {
    if (typeof name === 'string' && name.toLowerCase() === 'src') {
      const n = this.nodeName;
      if (n === 'SCRIPT' || n === 'IFRAME' || n === 'IMG') {
        const el = this;
        try { if (intercept(el, value, (u) => nativeSetAttr.call(el, 'src', u))) return; } catch (e) { /* ignore */ }
      }
    }
    return nativeSetAttr.apply(this, arguments);
  };

  // ---------- плеер по требованию ----------
  function release() {
    if (released) return;
    released = true;
    for (const h of held.splice(0)) { try { h.apply(h.url); } catch (e) { /* ignore */ } }
  }
  if (optPlayer) {
    const isNav = (t) => {
      const a = t && t.closest && t.closest('a[href]');
      if (!a) return false;
      if (a.target && a.target !== '_self') return false;
      return abs(a.getAttribute('href')).startsWith(W.location.origin + '/');
    };
    const onUser = (e) => {
      if (released || !e.isTrusted) return;
      const t = e.target;
      if (e.type === 'keydown') {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.nodeName)) return;
      }
      if (isNav(t)) return;
      release();
    };
    W.addEventListener('pointerdown', onUser, true);
    W.addEventListener('keydown', onUser, true);
  }
})();
