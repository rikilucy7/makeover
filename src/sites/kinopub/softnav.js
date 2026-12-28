// ==UserScript==
// @name         Kinopub: списки без перезагрузки
// @namespace    rikilucy7.kinopub.softnav
// @version      1.2.0
// @description  Переходы внутри сайта без перезагрузки, в том числе со страницы фильма; шапка и сайдбар остаются на месте. Вход, выход, действия, формы POST и страницы со своими скриптами открываются как обычно.
// @run-at       document-start
// @noframes
// @grant        none
// ==/UserScript==

// Что мягкое: внутренние переходы по ссылкам и GET-формам на известные виды страниц (SOFT, KNOWN, фильмы), с фильма
// тоже (и с открытого напрямую, пока родной плеер не запускался). Подменяется `main#content` и окна вне него.
// Незнакомый адрес уходит обычным переходом сразу, без пробного запроса: он мог бы оказаться действием или файлом.
// Списки из SOFT принимаются по разметке; страницы из KNOWN только если все их скрипты общие для сайта (STOCK и то,
// что было на списках), а блоков ui.js с таймерами (BUSY) нет. Так же проверяется страница, открытая напрямую,
// перед уходом с неё. Вход, выход, формы POST, чужие сайты — обычный переход. Любое сомнение — обычный переход.
//
// Фильм со списка: клик, fetch, проверка по белому списку (softnav-film.js), подмена `main`, плеер встаёт вызовом
// `__uniplayer.soft.mount(data)` (Плеер 3.6+, код плеера сайта не выполняется). «Назад» возвращает список на место (`unmount` до
// запроса), «вперёд» открывает фильм снова. Любое сомнение — обычный переход,
// причина: `console.info` и атрибут data-kpr-soft на <html>. Выключается GM-ключом softFilm = false (атрибут data-kpr-nofilm).
// Любая ошибка (сеть, редирект на другую страницу, незнакомая разметка, скрипты внутри `main`) — тоже обычный переход.
//
// Скрипт сайта `ui.js` привязывает часть обработчиков к элементам при загрузке (вкладки истории, подсказки поиска в
// подборках, ScrollSpy наград, заглушки картинок, сегменты, блок фильтров). После подмены его код прогоняется заново
// с `document`, у которого querySelectorAll/querySelector смотрят только в новый `main`, а addEventListener на document
// допускается лишь из колбэков forEach (поэлементные привязки): общие, делегированные на document обработчики
// (удаление из закладок, голоса, «просмотрен» и т.п.) второй раз не вешаются.
//
// Для других скриптов: после подмены на document приходит событие `kp-softnav:load` (detail: { url, kind }, kind
// 'push' для клика/формы, 'pop' для назад/вперёд), перед подменой `kp-softnav:before`. Скрипты-обработчики карточек
// (durations, range-sliders, colors) подхватывают новые узлы сами через MutationObserver; search-jump слушает событие.

(function () {
  'use strict';

  // страницы-списки принимаются по разметке; страницы из KNOWN проходят ещё проверку скриптов (см. pageTrouble)
  const SOFT = /*@addr kp.softList*/;
  const isSoftPath = (p) => SOFT.some((re) => re.test(p));
  // остальные виды страниц, известные по ui.js и меню сайта; действий среди этих адресов нет (/wish/delete, /device/remove не подходят).
  // «Мои подборки» только точным путём: под /selection/ есть и действия
  const KNOWN = [/^\/$/, /^\/selection\/my\/?$/, /^\/(myserials|device\/user|notification\/list)\/?$/, /^\/(users|plugin)\/[^\/]+\/?$/,
    /^\/wish(\/(index|perform|completed|rejected|view\/\d+))?\/?$/, /^\/subtitle(\/index|\/view(\/\d+)?)?\/?$/, /^\/kinoblog\/view\/\d+(\/[^\/]*)?\/?$/];
  const isPagePath = (p) => isSoftPath(p) || KNOWN.some((re) => re.test(p));
  // скрипты, общие для всего сайта
  const STOCK = /\/(jquery|yii|bootstrap|ui)([.-][^\/]*)?\.js$/i;
  // блоки, которым ui.js заводит таймеры, воркеры или обработчики на document: снять их при уходе нечем
  const BUSY = '[data-kp-countdown],[data-kp-cryptostatus],[data-kp-reload],[data-kp-slides],[data-kp-speed],[data-kp-twofa-box]';

  const style = document.createElement('style');
  // пелена, пока открывается страница: старая бледнеет, поверх неё чуть золота; обе части начинаются вместе
  style.textContent = 'main#content.ksn-busy{opacity:.5;transition:opacity var(--rk-t-fast) ease var(--rk-t-fast)}'
    + 'main#content.ksn-busy::after{content:"";position:fixed;inset:var(--kp-topbar-h,56px) 0 0;z-index:10;pointer-events:none;background:linear-gradient(transparent,var(--kpr-gold) 160px);opacity:.17;animation:ksn-tint var(--rk-t-fast) ease var(--rk-t-fast) backwards}'
    + '@keyframes ksn-tint{from{opacity:0}}';
  (document.head || document.documentElement).appendChild(style);

  // проявление новой страницы: только opacity и только на время анимации, после неё на main ничего не остаётся. Начинается не с нуля
  // (пустой кадр выглядел бы вспышкой фона); из затемнения ksn-busy продолжается с той же прозрачности
  const FADE_MS = 180, FADE_FROM = .4;
  let fade = null;
  const stopFade = () => { if (fade) { fade.cancel(); fade = null; } };
  function fadeIn(main, cur) {
    // ждущее затемнение ksn-busy после снятия класса Chrome сам не отменяет: оно доиграло бы поверх новой страницы
    if (main.getAnimations) for (const a of main.getAnimations()) a.cancel();
    stopFade();
    if (!main.animate || document.fullscreenElement || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if ([...main.querySelectorAll('video')].some((v) => !v.paused)) return;
    fade = main.animate([{ opacity: cur <= .75 ? cur : FADE_FROM }, { opacity: 1 }], { duration: FADE_MS, easing: 'ease-out' });
  }
  // началось видео или полный экран: анимация снимается сразу, лишней композиции над видео не остаётся
  document.addEventListener('play', stopFade, true);
  document.addEventListener('fullscreenchange', stopFade);

  const getMain = (d) => d.querySelector('main#content');
  const DATA = /^(application\/(ld\+)?json|text\/(plain|template|html))$/i;
  // выполняемые скрипты документа: [адрес, ключ]; вставленные расширениями не в счёт
  function scripts(d) {
    const out = [];
    for (const x of d.querySelectorAll('script')) {
      if (DATA.test(x.type)) continue;
      const at = x.getAttribute('src');
      if (!at) { out.push(['', x.textContent.trim()]); continue; }
      const u = new URL(at, location.href);
      if (/^https?:$/.test(u.protocol)) out.push([u.pathname, u.href]);
    }
    return out;
  }
  const base = new Set();   // скрипты списков и первой страницы: они общие или уже отработали своё
  const learn = (d) => { for (const [, key] of scripts(d)) base.add(key); };
  function ownScript(d) {
    const x = scripts(d).find(([path, key]) => !STOCK.test(path) && !base.has(key));
    return x ? 'у страницы свои скрипты: ' + (x[0] || 'встроенные') : '';
  }
  // почему эту разметку подменять нельзя ('' = можно); list: путь из SOFT, доверяем ему скрипты вне main, как раньше
  function pageTrouble(d, list) {
    const m = getMain(d);
    if (!m || !m.querySelector(':scope > .kp-page') || !d.querySelector('.kp-sidebar')) return 'незнакомая разметка';
    if ([...m.querySelectorAll('script')].some((x) => !DATA.test(x.type))) return 'скрипты внутри main';
    if (d.querySelector(BUSY)) return 'на странице таймеры или обработчики ui.js, их не снять';
    if (d.querySelector('meta[http-equiv="refresh" i]')) return 'страница перезагружает себя';
    return list ? '' : ownScript(d);
  }
  // родной плеер сайта уже играл: его код что-то запомнил и может жить дальше, остановить его наверняка нечем
  function nativeStarted() {
    const mp = document.querySelector('media-player');
    if (!mp) return false;
    if (mp.paused === false || mp.currentTime > 0) return true;
    return [...mp.querySelectorAll('video')].some((v) => !v.paused || v.currentTime > 0);
  }
  const casting = () => { try { return !!window.cast.framework.CastContext.getInstance().getCurrentSession(); } catch (e) { return false; } };
  // можно ли подменить то, что открыто сейчас
  let dirty = false;            // открыта напрямую страница со своими скриптами: их таймеры не снять
  let shown = '';               // путь и запрос показанной страницы
  const here = () => location.pathname + location.search;
  function canLeave() {
    if (dirty) return false;
    const m = getMain(document);
    if (!m || !m.querySelector(':scope > .kp-page') || !document.querySelector('.kp-sidebar') || document.querySelector(BUSY)) return false;
    if (onFilm) return true;
    if (nativeStarted() || casting()) return false;
    const u = window.__uniplayer;
    return !(m.querySelector('media-player') && u && u.claimed && !player());   // наш плеер стоит, а снять его нечем
  }

  // код ui.js сайта: берём из тега script (кэш браузера), компилируем один раз
  let uiFn = null, uiLoad = null;
  function loadUi() {
    if (uiLoad) return uiLoad;
    const sc = [...document.scripts].find((x) => /\/ui\.js(\?|$)/.test(x.src));
    uiLoad = (sc ? fetch(sc.src, { credentials: 'same-origin' }).then((r) => (r.ok ? r.text() : null)) : Promise.resolve(null))
      .then((code) => { try { uiFn = code ? new Function('document', 'window', code) : null; } catch (e) { uiFn = null; } return uiFn; })
      .catch(() => null);
    return uiLoad;
  }
  // прогон ui.js для нового main (см. шапку)
  let winBound = [];
  function reinitUi(main) {
    const real = document;
    for (const [type, fn, o] of winBound) window.removeEventListener(type, fn, o);
    winBound = [];
    const wp = new Proxy(window, {
      get(t, k) {
        if (k === 'addEventListener') return (type, fn, o) => { winBound.push([type, fn, o]); t.addEventListener(type, fn, o); };
        // подсказки ui.js делегированы на <html> первым прогоном; повторный добавлял бы Tooltip и MutationObserver на body при каждом переходе
        if (k === 'matchMedia') return undefined;
        const v = Reflect.get(t, k, t);
        return typeof v === 'function' && !/^[A-Z]/.test(String(k)) ? v.bind(t) : v;
      },
      set(t, k, v) { t[k] = v; return true; },
    });
    let depth = 0;
    const wrap = (nl) => {
      const arr = [...nl];
      arr.forEach = (cb, th) => Array.prototype.forEach.call([...nl], function () { depth++; try { return cb.apply(th, arguments); } finally { depth--; } });
      return arr;
    };
    const dp = new Proxy(real, {
      get(t, k) {
        if (k === 'querySelectorAll') return (sel) => wrap(main.querySelectorAll(sel));
        if (k === 'querySelector') return (sel) => main.querySelector(sel) || t.querySelector(sel);
        if (k === 'addEventListener') return (type, fn, o) => { if (depth > 0) t.addEventListener(type, fn, o); };
        const v = Reflect.get(t, k, t);
        return typeof v === 'function' ? v.bind(t) : v;
      },
      set(t, k, v) { t[k] = v; return true; },
    });
    uiFn(dp, wp);
  }

  // ---------- мягкий фильм ----------
  const html = document.documentElement;
  const FILM_LIMIT = 30;        // предохранитель: после стольких фильмов в одном документе следующий открываем обычным переходом
  const MOUNT_WAIT = 5000, CSS_WAIT = 1500;
  let onFilm = false;           // сейчас мягко открыт фильм
  let films = 0;
  let cssAdded = [];
  const why = (text) => { html.setAttribute('data-kpr-soft', text); console.info('[kp-softnav] обычный переход:', text); };
  const player = () => { const u = window.__uniplayer, s = u && u.soft; return s && s.v === 1 ? s : null; };
  // можно ли открыть этот фильм без перезагрузки прямо сейчас
  function canFilm(path, quiet) {
    if (quiet) { const s = player(); return !html.hasAttribute('data-kpr-nofilm') && films < FILM_LIMIT && !!s && s.ready(path); }
    if (html.hasAttribute('data-kpr-nofilm')) return false;
    if (films >= FILM_LIMIT) { why('предохранитель: ' + films + ' фильмов в документе'); return false; }
    const s = player();
    if (!s) { why('нет плеера, готового к мягкому переходу'); return false; }
    if (!s.ready(path)) { why('плеер не готов открыть этот фильм'); return false; }
    return true;
  }
  // Трейлер: video.js подключается только при первом открытии его вкладки, до этого ничего не качается.
  let trailer = null;        // игрок video.js открытого фильма
  let videoJs = null;        // промис загрузки video.js (один раз на документ)
  function armTrailer(main, t) {
    const v = main.querySelector('video#kpTrailerVideo');
    if (!v || !t) return;
    const film = films;
    let setup = {};
    try { setup = JSON.parse(v.getAttribute('data-setup') || '{}'); } catch (e) { /* пустые настройки */ }
    v.removeAttribute('data-setup');   // иначе video.js поднял бы его сам
    if (!setup.language) setup.language = t.lang;
    const open = async () => {
      for (const b of tabs) b.removeEventListener('click', open);
      try {
        if (!window.videojs && !videoJs) videoJs = new Promise((done, no) => {
          const s = document.createElement('script');
          s.src = t.js;
          s.onload = done;
          s.onerror = () => { videoJs = null; s.remove(); no(new Error('video.js не загрузился')); };
          document.head.appendChild(s);
        });
        if (t.css) addCss([{ href: t.css }]).catch(() => {});
        if (!window.videojs) await videoJs;
        if (!onFilm || film !== films || !v.isConnected) return;
        trailer = window.videojs(v, setup);
      } catch (e) { console.warn('[kp-softnav] трейлер:', e && e.message); }
    };
    const tabs = [...main.querySelectorAll('[data-bs-target="#kpTrailer"], [href="#kpTrailer"]')];
    for (const b of tabs) b.addEventListener('click', open);
  }
  // настоящий video создаём уже в живом документе, до вставки: источник не должен качаться, пока вкладку не открыли (у сайта так же)
  function reviveVideo(root) {
    for (const old of root.querySelectorAll ? root.querySelectorAll('kpr-video') : []) {
      const v = document.createElement('video');
      for (const a of old.attributes) if (a.name !== 'autoplay') v.setAttribute(a.name, a.value);
      v.setAttribute('preload', 'none');
      v.append(...old.childNodes);
      old.replaceWith(v);
    }
    return root;
  }
  // фильм, открытый без подмены (прямая ссылка, F5): на странице родной плеер сайта, он ещё не запускался
  const directFilm = () => !onFilm && !!document.querySelector('main#content media-player');
  function stopNative() {
    const mp = document.querySelector('main#content media-player');
    if (!mp) return;
    try { if (mp.pause) mp.pause(); } catch (e) { /* не играл */ }
    try { if (mp.destroy) mp.destroy(); } catch (e) { console.warn('[kp-softnav] родной плеер:', e && e.message); }
    (mp.closest('.player-shell') || mp).remove();
    try {   // трейлер: video.js поднял его сам по data-setup
      const all = window.videojs && window.videojs.getPlayers && window.videojs.getPlayers();
      for (const k of Object.keys(all || {})) if (all[k]) all[k].dispose();
    } catch (e) { console.warn('[kp-softnav] трейлер:', e && e.message); }
    for (const v of document.querySelectorAll('main#content video')) v.pause();
    // данные первого фильма вне main: их читают другие модули, после ухода они ничьи
    for (const x of document.querySelectorAll('script:not([src])')) if (x.textContent.includes('window.PLAYER_PLAYLIST')) x.remove();
  }
  function leaveFilm() {
    const direct = directFilm();
    onFilm = false;
    if (trailer) { try { trailer.dispose(); } catch (e) { console.warn('[kp-softnav] трейлер:', e && e.message); } trailer = null; }
    try { const s = player(); if (s) s.unmount(); } catch (e) { console.error('[kp-softnav]', e); }
    if (direct) stopNative();
    dropExtra();
    dropCss(cssAdded);
  }
  // окна и данные прошлой страницы вне main
  function dropExtra() {
    const x = document.getElementById('kpr-film-extra');
    if (x) x.remove();
    const old = document.querySelectorAll('body > .modal[id^="kp"]');
    if (!old.length) return;
    for (const m of old) m.remove();
    for (const b of document.querySelectorAll('body > .modal-backdrop')) b.remove();
    document.body.classList.remove('modal-open');
    document.body.style.removeProperty('overflow');
    document.body.style.removeProperty('padding-right');
  }
  function dropCss(nodes) {
    for (const n of nodes) n.remove();
    cssAdded = cssAdded.filter((n) => !nodes.includes(n));
  }
  // стили обычной страницы, которых нет в документе (свои добавленные не в счёт: они уходят вместе с прошлой страницей)
  function pageCss(d) {
    const have = new Set();
    for (const n of document.querySelectorAll('link[rel="stylesheet"], head style')) if (!cssAdded.includes(n)) have.add(n.href || n.textContent);
    const out = [];
    for (const n of d.querySelectorAll('link[rel="stylesheet"], head style')) {
      const at = n.getAttribute('href');
      const key = at ? new URL(at, location.href).href : n.textContent;
      if (!have.has(key)) out.push(at ? { href: key, media: n.media } : { text: key });
    }
    return out;
  }
  // стили страницы фильма, которых нет у списка; false в промисе = не загрузились
  function addCss(css) {
    return Promise.all(css.map((c) => new Promise((done) => {
      const n = document.createElement(c.href ? 'link' : 'style');
      cssAdded.push(n);
      if (!c.href) { n.textContent = c.text; document.head.appendChild(n); return done(); }
      const t = setTimeout(() => done(new Error('стиль страницы фильма не загрузился')), CSS_WAIT);
      n.rel = 'stylesheet'; if (c.media) n.media = c.media;
      n.onload = () => { clearTimeout(t); done(); };
      n.onerror = () => { clearTimeout(t); done(new Error('стиль страницы фильма не загрузился')); };
      n.href = c.href;
      document.head.appendChild(n);
    }))).then((r) => { const bad = r.find(Boolean); if (bad) throw bad; });
  }
  // то, что у фильма лежит вне main: текст скрипта с данными (его читают другие модули, он не выполняется) и окна
  function addExtra(film) {
    const box = document.createElement('div');
    box.id = 'kpr-film-extra';
    const s = document.createElement('script');
    s.type = 'text/plain';
    s.textContent = film.source;
    box.appendChild(s);
    for (const m of film.modals) box.appendChild(document.importNode(m, true));
    document.body.appendChild(box);
  }
  function copyCsrf(doc) {
    for (const n of ['csrf-param', 'csrf-token']) {
      const from = doc.querySelector('meta[name="' + n + '"]'), to = document.querySelector('meta[name="' + n + '"]');
      if (from && to) to.setAttribute('content', from.getAttribute('content'));
    }
  }

  // ---------- страница фильма заранее ----------
  // Курсор задержался на карточке (или нажата кнопка): один тихий запрос страницы, клик заберёт готовую. Одна страница, не дольше
  // PRE_TTL и на один переход: в ней место просмотра. Во время игры, в скрытой вкладке и при экономии трафика запросов нет.
  const PRE_WAIT = 250, PRE_TTL = 20000, PRE_MAX = 10, PRE_LEAVE = 150;
  let pre = null;            // { href, at, done, ctl, promise }
  let preTimer = 0, leaveTimer = 0, overHref = '';
  const preTimes = [];       // запросы по наведению за последнюю минуту
  let styled = false;        // стили фильма уже взяты заранее: они общие, страницу второй раз не разбираем
  let prepared = false;      // библиотеки плеера разобраны
  const tell = (id, text) => {
    if (html.getAttribute('data-kpr-pre') === id) html.removeAttribute('data-kpr-pre');
    document.dispatchEvent(new CustomEvent('kpr:film-html', { detail: id + '\n' + text }));   // строка проходит между мирами: durations.js
  };
  function dropPre() {
    const p = pre;
    pre = null;
    if (p && !p.done) { p.ctl.abort(); p.told = true; tell(p.id, ''); }
  }
  function takePre(href) {
    const p = pre;
    if (!p || p.href !== href || Date.now() - p.at >= PRE_TTL) { dropPre(); return null; }
    pre = null;
    return p.promise;
  }
  function preAllowed() {
    if (document.visibilityState !== 'visible' || (navigator.connection && navigator.connection.saveData)) return false;
    return ![...document.querySelectorAll('video')].some((v) => !v.paused && !v.ended);
  }
  // один раз на документ: разобрать Artplayer и hls.js, пока браузер свободен
  function preparePlayer() {
    if (prepared) return;
    prepared = true;
    const run = () => { const s = player(); if (s && s.prepare) s.prepare(); };
    if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 1000 }); else setTimeout(run, 50);
  }
  function preStyles(text, url) {
    if (styled) return;
    try {
      const doc = new DOMParser().parseFromString(text.replace(/<(\/?)video(?=[\s/>])/gi, '<$1kpr-video'), 'text/html');
      for (const c of kpFilm.read(doc, url, document).css) {
        if (!c.href) continue;
        const n = document.createElement('link');
        n.rel = 'preload'; n.as = 'style'; n.href = c.href;
        if (c.media) n.media = c.media;
        document.head.appendChild(n);
      }
      styled = true;
    } catch (e) { /* незнакомая страница: клик разберётся сам */ }
  }
  function preload(href, pressed) {
    const now = Date.now();
    if (pre && pre.href === href && now - pre.at < PRE_TTL) return;
    dropPre();
    const path = new URL(href).pathname;
    const m = path.match(/*@addr kp.viewStartIdRe*/);
    if (!m || !preAllowed() || !canFilm(path, true)) return;
    while (preTimes.length && now - preTimes[0] >= 60000) preTimes.shift();
    if (!pressed) { if (preTimes.length >= PRE_MAX) return; preTimes.push(now); }
    preparePlayer();
    const p = { href, id: m[1], at: now, done: false, ctl: new AbortController() };
    pre = p;
    html.setAttribute('data-kpr-pre', p.id);
    p.promise = fetch(href, { credentials: 'same-origin', priority: 'low', signal: p.ctl.signal }).then(async (r) => {
      const text = await r.text();
      p.done = true;
      if (!r.ok) { if (pre === p) pre = null; tell(p.id, ''); return null; }
      tell(p.id, text);
      if (pre === p) setTimeout(() => preStyles(text, r.url), 0);
      return { url: r.url, ok: true, status: r.status, text: async () => text };
    }).catch(() => {   // молча: по клику будет обычный запрос
      if (pre === p) pre = null;
      if (!p.told) tell(p.id, '');   // и тогда, когда запрос уже забрал клик: durations.js не должен ждать зря
      return null;
    });
  }
  // row: для наведения вся строка списка (.kp-item-row) считается карточкой, как в durations.js; нажатие только по ссылке
  const filmHref = (e, row) => {
    let a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a && row && e.target && e.target.closest) {
      const r = e.target.closest('.kp-item-row');
      a = r && [...r.querySelectorAll('a[href]')].find((x) => kpFilm.isFilm(x.pathname));
    }
    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || a.hasAttribute('data-method') || a.hasAttribute('data-bs-toggle')) return '';
    let u; try { u = new URL(a.href, location.href); } catch (er) { return ''; }
    return u.origin === location.origin && !u.hash && kpFilm.isFilm(u.pathname) && canLeave() ? u.href : '';
  };
  const plainMouse = (e) => e.pointerType === 'mouse' && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
  function over(href) {
    if (href === overHref) return;
    overHref = href;
    clearTimeout(preTimer);
    clearTimeout(leaveTimer);
    if (pre && pre.href === href) return;
    // между постером и названием одной карточки курсор проходит по пустому месту: начатый запрос отменяем не сразу
    if (pre && !pre.done) leaveTimer = setTimeout(dropPre, href ? 0 : PRE_LEAVE);
    if (href) preTimer = setTimeout(() => preload(href, false), PRE_WAIT);
  }
  document.addEventListener('pointerover', (e) => { if (plainMouse(e)) over(filmHref(e, true)); }, { capture: true, passive: true });
  document.addEventListener('pointerout', (e) => { if (!e.relatedTarget) over(''); }, { capture: true, passive: true });
  document.addEventListener('pointerdown', (e) => {
    // ⌘-щелчок или средняя кнопка: фильм открывается в новой вкладке, ждущий запрос не нужен
    if (e.button !== 0 || !plainMouse(e)) { clearTimeout(preTimer); return; }
    const href = filmHref(e);
    if (!href) return;
    clearTimeout(preTimer);
    clearTimeout(leaveTimer);
    preload(href, true);
  }, { capture: true, passive: true });

  let seq = 0, ctl = null;
  // прокрутка записей истории: ключ записи хранится в history.state.k, позиции в памяти страницы
  let nextK = 1, curK = 0, busy = false;
  const ys = {};
  window.addEventListener('scroll', () => { if (!busy && curK) ys[curK] = window.scrollY; }, { passive: true });
  const mark = () => { const k = nextK++; curK = k; return { ksn: 1, k }; };

  // пункт сайдбара и нижней панели: «активный» берём из ответа сервера
  function syncActive(doc) {
    for (const sel of ['.kp-sidebar a.kp-nav-link[href]', 'nav.kp-tabbar a.kp-tab[href]']) {
      const fresh = new Map();
      for (const a of doc.querySelectorAll(sel)) fresh.set(a.getAttribute('href'), a);
      for (const a of document.querySelectorAll(sel)) {
        const f = fresh.get(a.getAttribute('href'));
        if (!f) continue;
        a.classList.toggle('active', f.classList.contains('active'));
        if (f.hasAttribute('aria-current')) a.setAttribute('aria-current', f.getAttribute('aria-current')); else a.removeAttribute('aria-current');
      }
    }
  }

  function closeMobileMenu() {
    const oc = document.getElementById('kpSidebar');
    if (oc && oc.classList.contains('show') && window.bootstrap && window.bootstrap.Offcanvas) {
      const inst = window.bootstrap.Offcanvas.getInstance(oc);
      if (inst) inst.hide();
    }
  }

  // шапка при подмене остаётся, поэтому подсказки поиска закрываем сами, родным для ui.js способом: Esc в поле.
  // Открыли фильм: запрос больше не нужен, поле пустое, как после обычной загрузки
  function closeSuggest(film) {
    const q = document.querySelector('.kp-topbar form[data-kp-typeahead] input[name="query"]');
    if (!q) return;
    q.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    if (film) q.value = '';
    q.blur();
  }

  // kind: 'push' (клик, форма) | 'replace' (вместо текущей записи истории) | 'pop' (назад/вперёд); y — позиция прокрутки для 'pop'
  async function go(href, kind, y) {
    const my = ++seq;
    busy = true;
    if (ctl) ctl.abort();
    ctl = new AbortController();
    clearTimeout(preTimer);
    clearTimeout(leaveTimer);
    const early = takePre(href);   // взятая раз, второй раз не используется
    overHref = '';
    if (onFilm || directFilm()) leaveFilm();   // до запроса: звук замолкает в момент нажатия
    html.removeAttribute('data-kpr-soft');
    const main = getMain(document);
    if (main) main.classList.add('ksn-busy');
    const wantFilm = kpFilm.isFilm(new URL(href, location.href).pathname);
    closeSuggest(wantFilm);
    let doc = null, final = null, film = null, moved = false;
    const oldCss = cssAdded.slice();   // стили прошлой страницы держим до самой подмены
    // обычный переход; после смены адреса и при «назад»/«вперёд» — без новой записи в истории
    const hard = (to, text) => {
      busy = false;
      why(text);
      if (moved || kind !== 'push') location.replace(to); else location.href = to;
    };
    try {
      if (wantFilm && !canFilm(new URL(href, location.href).pathname)) throw new Error(html.getAttribute('data-kpr-soft') || 'фильм без плеера');
      const r = (early && await early) || await fetch(href, { credentials: 'same-origin', signal: ctl.signal });
      if (my !== seq) return;
      final = new URL(r.url);
      if (!r.ok) throw new Error('ответ ' + r.status);
      const list = isSoftPath(final.pathname);
      if (final.origin !== location.origin || (wantFilm ? !kpFilm.isFilm(final.pathname) : !isPagePath(final.pathname))) throw new Error('перенаправление');
      const type = r.headers && r.headers.get('content-type');
      if ((type && !/html/i.test(type)) || (r.headers && /attachment/i.test(r.headers.get('content-disposition') || ''))) { ctl.abort(); throw new Error('это файл, а не страница'); }
      const text = await r.text();
      // с настоящим <video><source> разобранный документ остаётся в памяти навсегда (проверено замером), поэтому тег прячем до разбора
      doc = new DOMParser().parseFromString(wantFilm ? text.replace(/<(\/?)video(?=[\s/>])/gi, '<$1kpr-video') : text, 'text/html');
      if (wantFilm) film = kpFilm.read(doc, final.href, document);
      else { const bad = pageTrouble(doc, list); if (bad) throw new Error(bad); if (list) learn(doc); }
      if (!(await loadUi())) throw new Error('не загрузился ui.js');
      if (my === seq) await addCss(film ? film.css : pageCss(doc));
    } catch (e) {
      if (my !== seq) return;   // за это время нажали другое
      if (film) leaveFilm();
      return hard(href, e && e.message === 'Failed to fetch' ? 'нет сети' : String(e && e.message));
    }
    if (my !== seq) return;
    if (!main) return hard(href, 'нет main');
    try {
      const page = film ? 'film' : 'list';
      document.dispatchEvent(new CustomEvent('kp-softnav:before', { detail: { url: final.href, kind, page } }));
      // иначе при «назад» браузер сам прокручивает ещё старую страницу; перед перезагрузкой режим возвращается
      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      if (kind !== 'pop') {
        if (kind === 'replace' || final.href === location.href) history.replaceState(mark(), '', final.href);
        else history.pushState(mark(), '', final.href);
        moved = true;
      }
      shown = here();
      // всплывашки быстрого выбора (range-sliders) привязаны к старым спискам: убираем, новые создадутся сами
      for (const q of document.querySelectorAll('.qp')) q.remove();
      const nm = getMain(doc);
      for (const x of nm.querySelectorAll('script')) x.remove();
      const dim = +window.getComputedStyle(main).opacity;
      dropCss(oldCss);
      dropExtra();
      const modals = film ? [] : [...doc.querySelectorAll('body > .modal')];
      main.className = nm.className.replace(/\bksn-busy\b/g, '');
      main.replaceChildren(...[...nm.childNodes].map((n) => reviveVideo(document.importNode(n, true))));
      main.classList.remove('ksn-busy');
      fadeIn(main, dim);
      copyCsrf(doc);
      if (film) addExtra(film); else if (modals.length) addExtra({ source: '', modals });
      syncActive(doc);
      reinitUi(main);
      closeMobileMenu();
      if (doc.title) document.title = doc.title;
      const top = kind === 'pop' ? (y || 0) : 0;   // «назад» встаёт на своё место до первого кадра
      window.scrollTo({ top, behavior: 'instant' });
      if (film) {
        // клик во время плавной прокрутки: её остаток доезжает уже по новой странице
        requestAnimationFrame(() => { if (onFilm) window.scrollTo({ top, behavior: 'instant' }); });
        onFilm = true; films++;   // до mount: «назад» во время сборки должно снять плеер
        armTrailer(main, film.trailer);
        let timer = 0;
        await Promise.race([
          player().mount(film.data),
          // предел только на сборку: если плеер уже на странице, а долго грузится поток (загрузка «сразу», медленная сеть), не перезагружаем
          new Promise((done, no) => { timer = setTimeout(() => { if (!main.querySelector('.up-root')) no(new Error('плеер не ответил')); }, MOUNT_WAIT); }),
        ]).finally(() => clearTimeout(timer));
        if (my !== seq) return;
      }
      window.scrollTo({ top, behavior: 'instant' });   // плеер изменил высоту страницы
      busy = false;
      document.dispatchEvent(new CustomEvent('kp-softnav:load', { detail: { url: final.href, kind, page } }));
    } catch (e) {
      if (my !== seq) return;
      console.error('[kp-softnav]', e);
      if (onFilm) leaveFilm();
      moved = true;
      hard(location.href, String(e && e.message));
    }
  }

  function init() {
    if (!history.pushState) return;
    shown = here();
    // до первого перехода: что на открытой странице. Списки и фильм принимаются как есть, у остальных ищем свои скрипты
    if (isSoftPath(location.pathname) || kpFilm.isFilm(location.pathname)) learn(document);
    else dirty = !!ownScript(document);
    // помечаем текущую запись: назад/вперёд между страницами этого документа идут без перезагрузки
    if (canLeave()) {
      loadUi();
      try {
        if (!history.state || !history.state.ksn) history.replaceState(Object.assign({}, history.state, mark()), '');
        else { curK = history.state.k || 0; if (curK >= nextK) nextK = curK + 1; }
      } catch (e) { /* ignore */ }
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();

  // адрес, который можно открыть подменой ('' = обычный переход)
  function softTarget(href) {
    let u; try { u = new URL(href, location.href); } catch (er) { return ''; }
    if (u.origin !== location.origin || u.hash || !/^https?:$/.test(u.protocol)) return '';
    if (u.searchParams.has('ui')) return '';   // переключатель вида сайта, а не страница
    const filmLink = kpFilm.isFilm(u.pathname);
    if (!filmLink && !isPagePath(u.pathname)) return '';
    if (!canLeave() || (filmLink && !canFilm(u.pathname))) return '';
    return u.href;
  }
  // на window и на всплытии: обработчики сайта (ui.js, yii.js, Bootstrap) отрабатывают раньше, их ссылки не трогаем
  const onClick = (e) => {
    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || a.hasAttribute('data-method') || a.hasAttribute('data-confirm') || a.hasAttribute('data-bs-toggle')) return;
    const raw = a.getAttribute('href');
    if (raw.startsWith('#') || raw.endsWith('#')) return;
    const to = softTarget(a.href);
    if (!to) return;
    e.preventDefault();
    go(to, 'push');
  };
  window.addEventListener('click', onClick);
  // переход для другого модуля (search-jump); отменённое событие = взяли на себя
  document.addEventListener('kp-softnav:replace', (e) => {
    const to = softTarget(e.detail);
    if (!to) return;
    e.preventDefault();
    go(to, 'replace');
  });
  // плашки на плеере (жанр, год): плеер не выпускает их щелчки наружу, поэтому они берутся на перехвате
  document.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('.up-root')) onClick(e); }, true);
  // Enter по выбранной подсказке поиска: ui.js уходит сам через location.href, перехватываем раньше него
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.metaKey || e.ctrlKey || !e.target.closest) return;
    const f = e.target.closest('form[data-kp-typeahead]');
    const a = f && f.querySelector('[role="option"].active a[href]');
    if (!a || a.closest('[hidden]')) return;
    const to = softTarget(a.href);
    if (!to) return;
    e.preventDefault();
    e.stopPropagation();
    go(to, 'push');
  }, true);

  // формы с GET (фильтры, поиск, история, киноблог): ui.js слушает submit позже нас и собирает диапазоны «от;до»
  // у фильтров, поэтому адрес читаем после него
  document.addEventListener('submit', (e) => {
    const f = e.target;
    if (e.defaultPrevented || !(f instanceof HTMLFormElement) || (f.method || 'get').toLowerCase() !== 'get' || (f.target && f.target !== '_self')) return;
    if (f.hasAttribute('data-kp-comment-form')) return;   // отправляет ui.js, а method у формы не указан
    const sub = e.submitter;
    if (sub && (sub.name || sub.hasAttribute('formaction') || sub.hasAttribute('formmethod') || sub.hasAttribute('formtarget'))) return;   // «Мне повезёт» и т.п.
    if (!canLeave()) return;
    let act; try { act = new URL(f.getAttribute('action') || location.pathname, location.href); } catch (er) { return; }
    if (act.origin !== location.origin || !isPagePath(act.pathname)) return;
    e.preventDefault();
    setTimeout(() => {
      const u = new URL(act.href);
      u.search = new URLSearchParams(new FormData(f)).toString();
      go(u.href, 'push');
    }, 0);
  }, true);

  window.addEventListener('pagehide', () => { if ('scrollRestoration' in history) history.scrollRestoration = 'auto'; });
  window.addEventListener('popstate', (e) => {
    // тот же фильм под другим адресом: Плеер после play сам дописывает к нему /sNeM
    const film = (p) => (kpFilm.isFilm(p) ? (p.match(/*@addr kp.viewIdRe*/) || [])[1] : '');
    const id = film(location.pathname);
    const samePage = here() === shown || (!!id && id === film(shown.split('?')[0]));
    if (!e.state || !e.state.ksn) {
      // запись без нашей отметки (якорь): браузер не меняет страницу сам, а на экране может быть уже другая
      if (shown && !samePage) location.reload();
      return;
    }
    // та же запись той же страницы (вышли из «Настроек оформления» поверх неё или вернулись в них): подменять нечего
    if (!busy && e.state.k === curK && samePage) return;
    if (!canLeave()) { location.reload(); return; }
    busy = true; curK = e.state.k || 0;
    go(location.href, 'pop', ys[curK]);
  });
})();
