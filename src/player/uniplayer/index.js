// ==UserScript==
// @name         Uniplayer: общий плеер
// @namespace    rikilucy7.uniplayer
// @version      0.3.4
// @description  Свой общий видеоплеер (Artplayer + Shaka Player + hls.js) вместо родного. Krasview (zseek.ru, smartkino.ru, sersoap.ru, hlamer.ru, qanime.ru): включён. Kinopub: по умолчанию включён. Улучшалки vx/frame/audio работают внутри (window.__uniplayer, addButton). Озвучки, качество до 1080p, субтитры, серии, позиция в формате сайта. Крупный значок по центру на паузе через 2 с плавно исчезает. Меню Violentmonkey: «Свой плеер» вкл/выкл, «Свой плеер на Kinopub» вкл/выкл, «вернуть родной на этой странице», «Прятать кнопки на паузе», «Обложка до старта» (узор / размытый постер), «Тема обложки» (авто: по теме сайта, иначе по системе / тёмная / светлая), «Загрузка видео» (по клику / сразу; по клику: до первого play поток не грузится; прогрев по наведению выключен, включается GM-ключом на сайт)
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
// @match        *://kino.pub/item/view/*
// @match        *://*.kino.pub/item/view/*
// @match        *://kino.watch/item/view/*
// @match        *://*.kino.watch/item/view/*
// @noframes
// @require      https://cdn.jsdelivr.net/npm/artplayer@5.4.0/dist/artplayer.js
// @require      https://cdn.jsdelivr.net/npm/shaka-player@5.3.9/dist/shaka-player.compiled.js
// @require      https://cdn.jsdelivr.net/npm/hls.js@1.7.5/dist/hls.min.js
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        unsafeWindow
// @inject-into  page
// @run-at       document-start
// ==/UserScript==

/*
 * Uniplayer: общий видеоплеер для сайтов пользователя
 * ===================================================
 * Файл состоит из трёх частей. Ядро (CORE) ничего не знает о сайтах. Адаптеры (ADAPTERS) знают сайт и
 * отдают ядру «медиа». Запуск (BOOT) выбирает адаптер по location и подключает меню.
 * Чтобы добавить сайт, пишется один объект-адаптер и добавляется в ADAPTERS, ядро не трогается.
 *
 * ИНТЕРФЕЙС АДАПТЕРА
 *   id: 'krasview'
 *   match(loc)                : этот адаптер для страницы? (на document-start: только location)
 *   boot(core)                : document-start. Поставить перехваты, чтобы родной плеер не стартовал, и когда данные
 *                               о видео известны, вызвать core.start(adapter, media). Вернуть true, если перехват
 *                               установлен (иначе родной плеер не трогаем).
 *   mountPoint()              : { parent: Element, hide: [Element, ...] } куда встать и что спрятать (родной плеер)
 *   killNative()              : остановить родной плеер (не дать грузить поток и играть звук)
 *   restoreNative()           : вернуть родной плеер (ядро зовёт, если наш не поднялся)
 *   getPosition(media)        : { startAt, autoplay } откуда начинать
 *   savePosition(media, t, d) : сохранить позицию (t секунд, d длительность)
 *   next(media, dir, auto)    : Promise<{media}|{redirect}|null>, dir 0 вперёд / 1 назад
 *   neighbor(media)           : необязательно, соседняя серия { episode, url (главный плейлист HLS) }|null: с ней сравнивается звук, когда меток пропуска нет
 *   episodes(media, season)   : необязательно, Promise<{ seasons: [номера], season, items: [{ id, label, cur, seen, at }] }|null>, season null: текущий; seen: просмотрена, at: секунда, где остановились
 *   media.film, media.anime  : необязательно: ключ, общий для всех серий, и «это аниме» (undefined, пока неизвестно); читают допы
 *   openEpisode(media, season, id) : Promise<{media}|null>, серия из этого списка (кнопка видна при media.hasList)
 *   saveAudio(media, audio)   : запомнить выбор озвучки так же, как родной плеер
 *   saveSubtitle(media, sub)  : то же для субтитров (sub = null, если выключены)
 *   onFullscreen(media, on)   : хук на полный экран (необязательно)
 *   pageHead(hidden)          : блок media.head на месте (true) или убран (false): спрятать или вернуть шапку страницы (необязательно)
 *   siteTheme()               : 'light' | 'dark' | null: тема САЙТА (необязательно); «авто» у темы обложки следует за ней, иначе за системой
 *   hoverPrewarm              : что делать по наведению на плеер (курсор >= 300 мс, до play): 'full' (плейлисты и первый кусок,
 *                               Krasview), 'prepare' (только плейлисты, Kinopub), false (ничего). Выбор пользователя: GM-ключ
 *                               `hoverPrewarm:<id адаптера>` = 'full' | 'prepare' | 'off' (прежние true/false тоже понимаются)
 *
 * МОДЕЛЬ «МЕДИА» (то, что отдаёт адаптер)
 *   id, title, poster, duration
 *   imdb, season, episode: необязательно, номер IMDb (tt…) и номер серии (у фильма 0): по ним берутся метки пропуска заставок
 *   coverTitle, coverSub: необязательно, текст на стартовой обложке (по умолчанию title и пусто)
 *   head: необязательно, шапка фильма в левом верхнем углу плеера { title, original, episode? (строка текущей серии), prevEpisode?, nextEpisode? (соседние), tags: [{ text, href?, kind?: 'accent'|'age' }] };
 *         есть head.title: название на обложке не дублируется. href только http(s) своего сайта. Поменялась без смены фильма: core.headRefresh()
 *   sources:   [{ type: 'dash'|'hls'|'mp4', url, mime? , fallback? }]  первый основной, остальные запасные
 *   audios:    [{ id, label, url? }]  если null, берутся из потока; url: отдельный адрес под озвучку (mp4)
 *   audioId:   какая озвучка выбрана
 *   subtitles: [{ id, label, url, format: 'srt'|'vtt', default? }]
 *   chapters:  [{ time, title }]
 *   hasNext, hasPrev, forward (автопереход)
 *   raw:       исходные данные сайта (ядро не смотрит)
 *
 * ИНТЕРФЕЙС ДЛЯ УЛУЧШАЛОК (vx, звук, подсветка)
 *   window.__uniplayer: { video, root, art, addButton(opts), on(name, fn), off(name, fn), media, source, ... }
 *   Событие window 'uniplayer:ready' (detail = API) один раз, когда плеер собран. <video> один на всю страницу
 *   (при смене серии меняется только источник), crossOrigin='anonymous'.
 *   События api.on(): 'ready', 'source' (новый источник загружен), 'fullscreen', 'audio', 'quality', 'subtitle', 'destroy'.
 *   То же приходит как window-события 'uniplayer:source' и т. д. (detail = данные события).
 *   Цвет плеера: CSS-переменные --up-accent и --up-on-accent (читаемый текст на этом цвете) на api.root; улучшалки берут их оттуда.
 *   Кнопки допов: api.addButton({ name, index, html, toggle }) кладёт строку в меню «Улучшения» (core/more.js) и возвращает её.
 *
 * Хоткеи без ⌥ (⌥ заняты другими скриптами): пробел/K, ←/→ ±5 с (Shift ±30), ↑/↓ громкость, F, M, </> скорость,
 * N / P следующая и предыдущая серия, A озвучка по кругу, C субтитры, G / H субтитры раньше / позже, 0..9 перемотка к N0 %. Колесо в правой нижней
 * четверти (настройка `wheel`), в полном экране над всем кадром: громкость.
 */
(function () {
  'use strict';
  const W = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
  const D = document;
  if (W.__uniplayer) return;   // страницу уже занял другой экземпляр плеера (например, сборка «Krasview: плеер»): вторым не запускаемся
  const VERSION = '0.3.0';
  const DEBUG = (() => { try { return W.localStorage.getItem('up-debug') === '1'; } catch (e) { return false; } })();
  const log = (...a) => { if (DEBUG) W.console.log('[uniplayer]', ...a); };
  const warn = (...a) => W.console.warn('[uniplayer]', ...a);

  /*@include settings.js*/

  // =====================================================================================================
  // CORE
  // =====================================================================================================
  const core = (() => {
    /*@include core/base.js*/

    /*@include ../../shared/design/icons.js*/

    /*@include core/state.js*/

    /*@include core/look.js*/

    /*@include core/styles.js*/
    /*@include core/retry.js*/

    /*@include core/engine-shaka.js*/


    /*@include core/auto-abr.js*/

    /*@include core/audio-shift.js*/
    /*@include core/engine-hls.js*/

    /*@include core/engine-native.js*/

    /*@include core/load.js*/

    /*@include core/auto-quality.js*/

    /*@include core/meta.js*/

    /*@include core/why.js*/

    /*@include ../../shared/tip.js*/

    /*@include core/menu.js*/

    /*@include core/more.js*/

    /*@include core/forms.js*/

    /*@include core/cues.js*/

    /*@include core/shifts.js*/

    /*@include core/sound-menu.js*/

    /*@include core/cover-texture.js*/

    /*@include core/cover.js*/

    /*@include core/controls.js*/

    /*@include core/subtitles.js*/

    /*@include core/original.js*/

    /*@include core/episodes.js*/

    /*@include core/episode-bar.js*/

    /*@include core/position.js*/

    /*@include core/last-frame.js*/

    /*@include core/far.js*/

    /*@include core/skip-rules.js*/

    /*@include core/blob-worker.js*/

    /*@include core/skip-db.js*/

    /*@include core/hls-audio.js*/

    /*@include core/voice-glue.js*/

    /*@include core/voice-dsp.js*/

    /*@include core/voice-job.js*/

    /*@include core/voice.js*/

    /*@include core/skip-tail.js*/

    /*@include core/intro-print.js*/

    /*@include core/skip-listen.js*/

    /*@include core/auto-skip.js*/

    /*@include core/skip-panel.js*/

    /*@include core/jump-back.js*/

    /*@include core/bar-frames.js*/

    /*@include core/load-info.js*/

    /*@include core/net-warn.js*/

    /*@include core/events.js*/

    /*@include core/pause-buttons.js*/

    /*@include core/away.js*/

    /*@include core/skip.js*/

    /*@include core/wheel.js*/

    /*@include core/wake.js*/

    /*@include core/input.js*/

    /*@include core/native.js*/

    /*@include core/media-session.js*/

    /*@include core/time-left.js*/

    /*@include core/stuck.js*/

    /*@include core/journal.js*/

    /*@include core/fps.js*/

    /*@include core/head.js*/

    /*@include core/stop.js*/

    /*@include core/soft.js*/

    return { start, stop, msGuard, api, lib, setAccent: lookSet('accent'), setAccentOwn: lookSet('accentOwn'), setBar: lookSet('bar'), setWheel: lookSet('wheel'), state: S, nativeHere, setQuality, setAudio, goNext, headRefresh: () => renderHead(S.media), log, warn, el, setPauseHide, setHideTime, setOrigLook, setSubLook: paintSubs, setTimeLeft, setFps, setAwayPause, setOrigBtn, setCover, setCoverTheme, setCoverPat, setBarFrames, saveJournal, park, remount };
  })();

  // =====================================================================================================
  // ADAPTERS
  // =====================================================================================================

  /*@include adapters/krasview.js*/

  /*@include adapters/kinopub.js*/

  // =====================================================================================================
  // ЗАПУСК
  // =====================================================================================================
  const ADAPTERS = [krasview, kinopub];

  // site: адаптер сайта (по хосту), он же даёт пункты меню; here: это страница с плеером; wait: другая страница сайта с мягким
  // переходом (site.soft): плеер не строится и библиотеки не разбираются, выставлен только window.__uniplayer.soft
  const site = ADAPTERS.find((a) => { try { return a.host(W.location); } catch (e) { return false; } });
  const here = !!site && (() => { try { return !!site.match(W.location); } catch (e) { return false; } })();
  // отладка: localStorage up-force=1 включает адаптер сайта на этом сайте независимо от GM-флага (для проверки без меню VM)
  const forced = (() => { try { return W.localStorage.getItem('up-force') === '1'; } catch (e) { return false; } })();
  const mediaKeysOn = () => store.get('mediaKeys', true) !== false;
  const enabled = site ? (forced || store.get(site.enabledKey, site.enabledDefault) !== false) : false;
  const wait = !here && enabled && !!site && !!site.soft;
  const adapter = here || wait ? site : null;

  // меню Violentmonkey
  try {
    if (site) {
      GM_registerMenuCommand(site.menuLabel + ': ' + (enabled ? 'вкл' : 'выкл') + ' (нажать = переключить, страница перезагрузится)', () => {
        store.set(site.enabledKey, !enabled);
        if (here) W.location.reload();
      });
    }
    if (here && enabled) {
      GM_registerMenuCommand('Кнопки на наушниках и клавиши паузы на клавиатуре: ' + (mediaKeysOn() ? 'вкл' : 'выкл') + ' (нажать = переключить, страница перезагрузится)', () => { store.set('mediaKeys', !mediaKeysOn()); W.location.reload(); });
      GM_registerMenuCommand('Осталось и время окончания: ' + (store.get('timeLeft', true) !== false ? 'вкл' : 'выкл') + ' (нажать = переключить)', () => { core.setTimeLeft(store.get('timeLeft', true) === false); });
      GM_registerMenuCommand('Прятать кнопки на паузе: вкл/выкл', () => { core.setPauseHide(!store.get('pausehide', true)); });
      GM_registerMenuCommand('Пауза, когда уходите в другое окно: вкл/выкл', () => { core.setAwayPause(store.get('awayPause', false) !== true); });
      GM_registerMenuCommand('Загрузка видео: ' + (lazyMode() ? 'по клику' : 'сразу') + ' (нажать = переключить, со следующей загрузки страницы)', () => { store.set('lazy', !lazyMode()); });
      GM_registerMenuCommand('Обложка до старта: ' + (store.get('cover', 'dark') === 'blur' ? 'размытый постер' : 'узор') + ' (нажать = переключить)', () => { core.setCover(store.get('cover', 'dark') === 'blur' ? 'dark' : 'blur'); });
      { const tp = store.get('coverTheme', 'auto'); GM_registerMenuCommand('Тема обложки: ' + (tp === 'dark' ? 'тёмная' : tp === 'light' ? 'светлая' : 'авто') + ' (нажать = авто [по теме сайта] → тёмная → светлая)', () => { const c = store.get('coverTheme', 'auto'); core.setCoverTheme(c === 'auto' ? 'dark' : c === 'dark' ? 'light' : 'auto'); }); }
      const native = adapter.isNativeHere && adapter.isNativeHere();
      GM_registerMenuCommand(native ? 'Вернуть Плеер на этой странице' : 'Показать плеер сайта на этой странице', () => {
        adapter.setNativeHere && adapter.setNativeHere(!native);
        W.location.reload();
      });
    }
  } catch (e) { /* ignore */ }

  if (!adapter || !enabled) return;
  if (here && adapter.isNativeHere && adapter.isNativeHere()) return;
  if (here && (!core.lib.art || !(core.lib.shaka || core.lib.hls))) { warn('библиотеки не загрузились (@require), родной плеер не тронут'); return; }

  W.__uniplayer = core.api;
  core.api.claimed = here;       // флаг для других скриптов (krasview-speed): прогрев не нужен
  core.api.core = core;
  core.api.adapter = adapter.id;
  if (adapter.softApi) core.api.soft = adapter.softApi(core);   // и на странице фильма: уйти с неё без перезагрузки
  if (wait) return;
  if (mediaKeysOn()) core.msGuard(true);   // до скриптов страницы: родной Vidstack не должен забирать кнопки наушников/F8 у нашего плеера
  if (!adapter.boot(core)) { core.api.claimed = false; core.msGuard(false); }
})();
