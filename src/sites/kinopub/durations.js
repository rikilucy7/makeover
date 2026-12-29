// ==UserScript==
// @name         Kinopub Durations
// @namespace    rikilucy7
// @version      2.1
// @description  Тег длительности вместо тегов качества + «до скольки» + оценки в одну строку + зелёный уголок «просмотрено» + карточки-списки (закладки, поиск) в том же стиле. Вечный кэш.
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_listValues
// @grant        GM_deleteValue
// @grant        GM_registerMenuCommand
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  const HOVER_DELAY = 550;  // мс задержки курсора на постере перед запросом
  const LATE_FROM = 3;      // если фильм кончится между 01:00…
  const LATE_TO = 6;        // …и 06:00 — время краснеет
  const EDGE = 4;           // px — отступ плашек от края постера (у сайта 8)
  const ROW_POSTER = 170;   // px — ширина постера в списках (закладки, поиск); у сайта 126

  // ======================================================================
  // Кэш в хранилище Tampermonkey — вечный, синхронизируется между компами
  // ======================================================================
  const PREFIX = 'v2:';
  const KEY = (id) => PREFIX + id;
  const getInfo = (id) => GM_getValue(KEY(id), null);
  const setInfo = (id, info) => GM_setValue(KEY(id), info);

  // разово чистим кэш v1 — там у части фильмов удвоенная длительность
  GM_listValues().filter(k => k.startsWith('d:')).forEach(k => GM_deleteValue(k));

  // ======================================================================
  // Разбор HTML страницы фильма
  // ======================================================================
  function parse(html) {
    const kp = (html.match(/kinopoisk\.ru\/film\/(\d+)/) || [])[1] || null;
    const imdb = rikiImdbId(html);

    let list = null, seasons = null;
    const pl = html.match(/PLAYER_PLAYLIST\s*=\s*(\[[\s\S]*?\]);\s*window\.PLAYER_START_INDEX/);
    if (pl) { try { list = JSON.parse(pl[1]); } catch {} }
    const ss = html.match(/PLAYER_SEASONS\s*=\s*(\[[\s\S]*?\]);/);
    if (ss) { try { seasons = JSON.parse(ss[1]); } catch {} }

    const durs = (list || []).map(e => +e.duration || 0).filter(Boolean);
    const isSerial = (list || []).some(e => e.season > 0) || (seasons || []).some(s => s.season > 0);

    // ---- сериал: средняя серия × число серий ----
    if (isSerial) {
      if (!durs.length) return null;
      const avg = Math.round(durs.reduce((a, b) => a + b, 0) / durs.length);
      const n = seasons ? seasons.reduce((a, s) => a + (+s.count || 0), 0) : durs.length;
      return { t: 'serial', avg, n, kp, imdb };
    }

    // ---- фильм: 1) «Длительность 01:53:29» ----
    const hms = html.match(/Длительность<\/dt>\s*<dd>\s*(\d{1,2}):(\d{2}):(\d{2})/);
    if (hms) return { t: 'movie', d: +hms[1] * 3600 + +hms[2] * 60 + +hms[3], kp, imdb };

    // 2) «(113 мин)»
    const mins = html.match(/Длительность<\/dt>\s*<dd>[\s\S]*?\((\d+)\s*мин\)/);
    if (mins) return { t: 'movie', d: +mins[1] * 60, kp, imdb };

    // 3) самая длинная запись плеера (НЕ сумма — бывают версии 24/25 fps)
    if (durs.length) return { t: 'movie', d: Math.max(...durs), kp, imdb };

    return null;
  }

  // ======================================================================
  // Форматирование
  // ======================================================================
  const pad = (n) => String(n).padStart(2, '0');

  /*@include ../../shared/clock.js*/
  /*@include ../../shared/imdb-id.js*/

  function hLong(sec) {
    const m = Math.round(sec / 60), h = Math.floor(m / 60);
    return h ? `${h} ч ${pad(m % 60)} мин` : `${m} мин`;
  }

  function endAt(sec) {
    const d = new Date(Date.now() + sec * 1000);
    const h = d.getHours();
    return { text: `${pad(h)}:${pad(d.getMinutes())}`, late: h >= LATE_FROM && h < LATE_TO };
  }

  function label(info) {
    if (info.t === 'movie') {
      const end = endAt(info.d), short = rikiClock(info.d / 60);
      return { short, long: `${short} · до ${end.text}`, late: end.late };
    }
    const avgMin = Math.round(info.avg / 60);
    const short = `${info.n} × ${avgMin}м`;
    return { short, long: `${short} · ≈ ${hLong(info.n * info.avg)}`, late: false };
  }

  // ======================================================================
  // Стили
  // ======================================================================
  const css = document.createElement('style');
  css.textContent = `
    /* --- верх: прячем родные теги, наш — в стиле нижних плашек --- */
    .kp-poster .kp-flags > .kp-flag,
    .kp-item-row-poster .kp-flags > .kp-flag { display: none !important; }

    .rikilucy7-flag { display: inline-flex !important; align-items: center; color: var(--kpr-gold) !important; white-space: nowrap; }
    .rikilucy7-flag.is-late { color: #ff8a80 !important; }

    .rikilucy7-spin {
      width: 8px; height: 8px; margin: 2px 4px; border-radius: 50%;
      border: 1.5px solid currentColor; border-top-color: transparent;
      animation: rikilucy7-spin .7s linear infinite;
    }
    @keyframes rikilucy7-spin { to { transform: rotate(360deg); } }

    /* --- плашки ближе к краям постера: больше видно картинку --- */
    .kp-poster-img .kp-poster-top { top: ${EDGE}px !important; left: ${EDGE}px !important; right: ${EDGE}px !important; }
    .kp-poster-img .kp-rating { bottom: ${EDGE}px !important; left: ${EDGE}px !important; right: ${EDGE}px !important; }
    .kp-item-row-poster .kp-flags { top: ${EDGE}px !important; left: ${EDGE}px !important; right: ${EDGE}px !important; }

    /* --- низ: оценки в одну строку --- */
    .kp-poster .kp-rating, .tr-row-poster .kp-rating {
      display: flex !important; flex-wrap: nowrap !important;
      gap: var(--rk-s-2) !important; max-width: 100%;
    }
    .kp-poster .kp-rating-pill, .tr-row-poster .kp-rating-pill {
      display: inline-flex !important; align-items: center;
      gap: var(--rk-s-2) !important; padding: 1px 5px !important;
      font-size: var(--rk-fs-xs) !important; letter-spacing: -.2px;
      white-space: nowrap; flex-shrink: 1; min-width: 0;
    }
    .kp-poster .kp-rating-pill .kp-mark, .tr-row-poster .kp-rating-pill .kp-mark { margin: 0 2px 0 0 !important; }
    .kp-poster .kp-rating-pill .bi, .tr-row-poster .kp-rating-pill .bi { font-size: var(--rk-fs-xs) !important; }
    .kp-poster .kp-mark-imdb, .tr-row-poster .kp-mark-imdb { font-size: 7.5px !important; padding: 0 2px !important; line-height: 1.3 !important; } /* design: знак IMDb внутри плашки */
    .kp-poster .kp-mark-kinopoisk, .tr-row-poster .kp-mark-kinopoisk { width: 10px !important; height: 10px !important; background-size: contain !important; }
    .tr-row-poster .kp-rating-pill { height: 20px !important; }
    /* на узком постере три оценки иначе не встают в ряд */
    .tr-row-poster .kp-rating-pill { padding: 1px 3px !important; font-size: 10.5px !important; } /* design: узкий постер */
    @media (max-width: 991.98px) { .kp-poster .kp-rating-pill { padding: 1px 3px !important; font-size: 10.5px !important; } } /* design: узкий постер */

    /* --- «просмотрено»: свой элемент вместо круглого значка --- */
    .kp-poster .kp-watched,
    .kp-item-row-poster .kp-watched { display: none !important; }
    /* сайт приглушает постеры просмотренного (opacity .55) — возвращаем нормальную яркость */
    .kp-poster.is-watched .kp-poster-img img,
    .kp-item-row.is-watched .kp-item-row-poster img { opacity: var(--kpr-poster, 1) !important; }
    .rikilucy7-watched {
      position: absolute; top: 0; right: 0; z-index: 4;
      width: 26px; height: 26px;
      border-top-right-radius: inherit;
      background: radial-gradient(circle at 100% 0, var(--kpr-gold) 0 20px, transparent 21px);
      pointer-events: none;
    }

    /* --- карточки-списки (закладки, поиск): постер крупнее, оценки на постере, текст мельче --- */
    .tr-row-poster {
      position: relative; flex: none; align-self: flex-start;
      width: ${ROW_POSTER}px; overflow: hidden; border-radius: var(--kp-radius-sm);
    }
    .tr-row-poster .kp-item-row-poster { width: 100% !important; border-radius: 0; }
    .tr-row-poster::after {
      content: ""; position: absolute; inset: 0; z-index: 1; pointer-events: none;
      background: linear-gradient(180deg, rgba(0,0,0,.35) 0%, transparent 26%, transparent 66%, rgba(0,0,0,.78) 100%);
    }
    .tr-row-poster .kp-item-row-poster .kp-flags { z-index: 3; }
    .tr-row-poster .kp-item-row-rating {
      position: absolute; z-index: 2; margin: 0 !important; padding: 0 !important;
      left: ${EDGE}px; right: ${EDGE}px; bottom: ${EDGE}px; justify-content: center;
    }
    .tr-row-poster .kp-rating-link { margin: 0 !important; min-height: 0 !important; min-width: 0 !important; }
    @media (max-width: 575.98px) { .tr-row-poster { width: ${Math.round(ROW_POSTER * .75)}px; } }

    .kp-item-row.tr-row .kp-item-row-title { font-size: var(--rk-fs-lg); }
    .kp-item-row.tr-row .kp-type { font-size: var(--rk-fs-xs); padding: 2px 6px; }
    .kp-item-row.tr-row .kp-item-row-sub,
    .kp-item-row.tr-row .kp-item-row-meta,
    .kp-item-row.tr-row .kp-item-row-genres { font-size: var(--rk-fs-sm); }
    .kp-item-row.tr-row .kp-item-row-plot { font-size: var(--rk-fs-xs); line-height: 1.4; -webkit-line-clamp: 6; }

    /* --- год перед оригинальным названием (years.js) --- */
    .kp-poster-sub[data-kpr-year]::before { content: attr(data-kpr-year); color: var(--kp-text); font-weight: var(--rk-fw-medium); }

    /* --- страница фильма --- */
    .rikilucy7-end { opacity: .8; }
    .rikilucy7-end.is-late { color: #ff8a80; opacity: 1; }
  `;
  document.documentElement.appendChild(css);  // document-start: <head> ещё может не быть

  // ======================================================================
  // Тег на постере — внутри .kp-flags, вместо родных
  // ======================================================================
  // «карточка» — постер в сетке (a.kp-poster) или строка списка (.kp-item-row: закладки, поиск)
  const CARD_SEL = 'a.kp-poster, .kp-item-row';
  const IMG_SEL = '.kp-poster-img, .kp-item-row-poster';
  const hrefOf = (card) =>
    card.matches('a') ? card.getAttribute('href') : (card.querySelector('.kp-item-row-poster')?.getAttribute('href') || '');
  const idOf = (card) =>
    card.dataset.kpItem || (hrefOf(card).match(/*@addr kp.viewIdRe*/) || [])[1] || null;

  function getFlag(a, create) {
    const img = a.querySelector(IMG_SEL);
    if (!img) return null;

    let f = img.querySelector('.rikilucy7-flag');
    if (f || !create) return f;

    let flags = img.querySelector('.kp-flags');
    if (!flags && img.matches('.kp-poster-img')) {
      let top = img.querySelector('.kp-poster-top');
      if (!top) {
        top = document.createElement('span');
        top.className = 'kp-poster-top';
        img.appendChild(top);
      }
      flags = document.createElement('span');
      flags.className = 'kp-flags';
      top.prepend(flags);
    } else if (!flags) {
      flags = document.createElement('span');
      flags.className = 'kp-flags';
      img.appendChild(flags);
    }

    f = document.createElement('span');
    f.className = 'kp-rating-pill rikilucy7-flag';
    flags.appendChild(f);
    return f;
  }

  function render(a, info, long = false) {
    const f = getFlag(a, true);
    const l = label(info);
    f.classList.toggle('is-late', long && l.late);
    f.textContent = long ? l.long : l.short;
  }

  function showLoader(a) {
    const f = getFlag(a, true);
    f.classList.remove('is-late');
    f.textContent = '';
    const s = document.createElement('span');
    s.className = 'rikilucy7-spin';
    f.appendChild(s);
  }

  function removeFlag(a) {
    const f = getFlag(a, false);
    if (f) f.remove();
  }

  function renderAll(id, info) {
    document.querySelectorAll(CARD_SEL).forEach(p => {
      if (idOf(p) === id) render(p, info, p.matches(':hover'));
    });
  }

  // ======================================================================
  // Золотой уголок «просмотрено»
  // ======================================================================
  function syncWatched(a) {
    const img = a.querySelector(IMG_SEL);
    if (!img) return;
    let w = img.querySelector('.rikilucy7-watched');

    if (a.classList.contains('is-watched')) {
      if (!w) {
        if (getComputedStyle(img).position === 'static') img.style.position = 'relative';
        w = document.createElement('span');
        w.className = 'rikilucy7-watched';
        w.setAttribute('role', 'img');
        w.setAttribute('aria-label', 'Просмотрено');
        img.appendChild(w);
      }
    } else if (w) {
      w.remove();
    }
  }

  // ======================================================================
  // Загрузка длительности
  // ======================================================================
  const inflight = new Set();

  // Страницу фильма по наведению уже берёт softnav.js (мир страницы): ждём её, а не качаем второй раз.
  let early = null;            // { id, text, at }
  const waiting = new Map();   // id -> продолжить
  document.addEventListener('kpr:film-html', (e) => {
    const s = String(e.detail || ''), i = s.indexOf('\n');
    if (i < 0) return;
    const id = s.slice(0, i), text = s.slice(i + 1);
    early = text ? { id, text, at: Date.now() } : null;
    const w = waiting.get(id);
    if (w) w(text);
  });
  function fromSoftnav(id) {
    if (early && early.id === id && Date.now() - early.at < 20000) return Promise.resolve(early.text);
    if (document.documentElement.getAttribute('data-kpr-pre') !== id) return Promise.resolve('');
    return new Promise((done) => {
      const finish = (text) => { clearTimeout(t); waiting.delete(id); done(text); };
      const t = setTimeout(finish, 8000, '');
      waiting.set(id, finish);
    });
  }

  // quiet — за годом (years.js), без курсора: постер не трогаем, пока нет ответа. Возвращает, пришла ли страница фильма
  async function load(a, id, quiet = false) {
    if (inflight.has(id)) return true;
    inflight.add(id);
    const drop = () => { if (!quiet) removeFlag(a); };
    if (!quiet) showLoader(a);

    try {
      let text = await fromSoftnav(id);
      if (!text && !quiet && !a.matches(':hover')) { drop(); return true; }   // увели курсор, запрос отменён: сами не качаем
      if (!text) {
        const res = await fetch(new URL(hrefOf(a), location.href), { credentials: 'include' });
        text = res.ok ? await res.text() : '';
      }
      const info = text ? parse(text) : null;
      if (info) { setInfo(id, info); renderAll(id, info); }
      else drop();
      return years.learn(id, text);
    } catch {
      drop();
      return false;
    } finally {
      inflight.delete(id);
    }
  }

  /*@include years.js*/

  // строка списка: постер крупнее (и картинка чётче), оценки — поверх постера
  function restyleRow(row) {
    if (row.classList.contains('tr-row')) return;
    const poster = row.querySelector(':scope > .kp-item-row-poster');
    if (!poster) return;
    row.classList.add('tr-row');

    const wrap = document.createElement('div');
    wrap.className = 'tr-row-poster';
    poster.before(wrap);
    wrap.appendChild(poster);

    const rating = row.querySelector('.kp-item-row-rating');
    if (rating) wrap.appendChild(rating);

    const img = poster.querySelector('img');
    if (img && img.src.includes('/small/')) img.src = img.src.replace('/small/', '/medium/');
  }

  function setup(a) {
    // пока страница грузится — берём только дочитанные карточки (у недочитанной ещё нет постера/оценок)
    if (document.readyState === 'loading' && !a.nextElementSibling) return;
    if (!a.querySelector(IMG_SEL)) return;
    if (a.matches('.kp-item-row')) restyleRow(a);
    syncWatched(a);  // каждый проход — вдруг фильм отметили просмотренным

    if (a.dataset.rikilucy7Dur === '4') return;
    a.dataset.rikilucy7Dur = '4';
    a.querySelectorAll('.rikilucy7-dur, .rikilucy7-row, .rikilucy7-flag').forEach(el => el.remove()); // хвосты старых версий

    const id = idOf(a);
    years.card(a, id);
    if (!id) return;

    const cached = getInfo(id);
    if (cached) render(a, cached);

    let timer = null;
    a.addEventListener('mouseenter', () => {
      const info = getInfo(id);
      if (info) { render(a, info, true); return; }
      timer = setTimeout(() => load(a, id), HOVER_DELAY);
    });
    a.addEventListener('mouseleave', () => {
      clearTimeout(timer);
      const info = getInfo(id);
      if (info) render(a, info, false);
    });
  }

  let scanTimer = null;
  const scan = () => document.querySelectorAll(CARD_SEL).forEach(setup);
  // карточки перестраиваем прямо по ходу загрузки страницы, до первой отрисовки, —
  // раньше это делалось после загрузки, и было видно, как они прыгают
  // плеер меняет свою разметку несколько раз в секунду весь фильм: такие изменения карточек не касаются
  const inPlayer = (r) => {
    const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
    return !!(el && el.closest('.up-root, .kp-player'));
  };
  new MutationObserver((records) => {
    if (records.every(inPlayer)) return;
    if (document.readyState === 'loading') { scan(); return; }
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scan, 150);
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { scan(); filmPage(); });
  else { scan(); filmPage(); }
  document.addEventListener('kp-softnav:load', filmPage);   // фильм открыт без перезагрузки; на списке filmPage ничего не делает

  // ======================================================================
  // Страница фильма: бесплатно кладём в кэш + «закончишь в …»
  // ======================================================================
  function filmPage() {
    const page = location.pathname.match(/*@addr kp.viewStartIdRe*/);
    if (page) {
      const html = document.documentElement.outerHTML, info = parse(html);
      years.learn(page[1], html);
      if (info) {
        setInfo(page[1], info);

        const dt = [...document.querySelectorAll('dl.kp-dl dt')].find(x => x.textContent.trim() === 'Длительность');
        const dd = dt && dt.nextElementSibling;
        if (dd && !dd.querySelector('.rikilucy7-end')) {
          const s = document.createElement('span');
          s.className = 'rikilucy7-end';
          const upd = () => {
            if (info.t === 'movie') {
              const end = endAt(info.d);
              s.textContent = ` · закончишь в ${end.text}`;
              s.classList.toggle('is-late', end.late);
            } else {
              s.textContent = ` · всего ≈ ${hLong(info.n * info.avg)}`;
            }
          };
          upd();
          const timer = setInterval(() => { if (s.isConnected) upd(); else clearInterval(timer); }, 30000);
          // мягкий уход с фильма: таймер держал бы снятую страницу до своего следующего срабатывания
          document.addEventListener('kp-softnav:before', () => clearInterval(timer), { once: true });
          dd.appendChild(s);
        }
      }
    }
  }

  // ======================================================================
  // Меню Tampermonkey
  // ======================================================================
  GM_registerMenuCommand('🗑 Очистить кэш длительностей', () => {
    GM_listValues().filter(k => k.startsWith(PREFIX)).forEach(k => GM_deleteValue(k));
    location.reload();
  });
})();