// ==UserScript==
// @name         Kinopub: поиск — один результат сразу открыть
// @namespace    rikilucy7.kinopub.searchjump
// @version      1.2
// @description  На странице поиска ровно один фильм/сериал → сразу открываем его; если результатов несколько, а из Кинопоиска пришёл год (#kpy=…), прыгаем в единственную карточку с этим годом (location.replace: «Назад» ведёт на Кинопоиск). С 1.2 срабатывает и после мягкого перехода на поиск (событие kp-softnav:load скрипта «списки без перезагрузки»)
// @match        *://kino.watch/*
// @match        *://*.kino.watch/*
// @match        *://kino.pub/*
// @match        *://*.kino.pub/*
// @grant        none
// @run-at       document-start
// ==/UserScript==

(function () {
  'use strict';

  const WAIT = 3000;   // мс — сколько ждём результатов, если они дорисовываются позже
  const SETTLE = 300;  // мс тишины в DOM, после которой пересчитываем

  const ID_RE = /*@addr kp.viewIdRe*/;
  const CARD_SEL = '.kp-item-row, a.kp-poster';
  const MAIN_SEL = 'main#content, .kp-main';

  // год и оригинальное название из Кинопоиска (kinopoisk-watch-buttons кладёт их в хеш: #kpy=2012&kpo=El+cuerpo);
  // kpx=1 добавляет блок «Ещё похожие» (similar.js): прыгать только при точном названии
  let hint = { year: 0, orig: '', exact: false };
  const readHint = () => {
    const h = new URLSearchParams(location.hash.replace(/^#/, ''));
    const y = (h.get('kpy') || '').trim();
    return { year: /^\d{4}$/.test(y) ? +y : 0, name: (h.get('kpn') || '').trim(), orig: (h.get('kpo') || '').trim(), exact: h.get('kpx') === '1', serial: h.get('kps') === '1' };
  };

  // уникальные фильмы в основной части страницы: id → { href, el (карточка) }
  function collect() {
    const found = new Map();
    const add = (a, card) => {
      if (!a || a.closest('.kp-typeahead, nav, aside, header')) return;
      const href = a.getAttribute('href') || '';
      const m = href.match(ID_RE);
      if (m && !found.has(m[1])) found.set(m[1], { href, el: card || a.closest('.kp-item-row, a.kp-poster, li, article') });
    };

    document.querySelectorAll(MAIN_SEL).forEach(main => {
      const cards = main.querySelectorAll(CARD_SEL);
      if (cards.length) {
        // карточки: постер-ссылка (Durations прячет её в .tr-row-poster — поэтому без «>»)
        cards.forEach(c => add(c.matches('a') ? c : (c.querySelector('.kp-item-row-poster[href]') || c.querySelector('a[href*="/item/view/"]')), c));
      } else {
        // карточек нет — на всякий случай любые ссылки на фильмы
        main.querySelectorAll('a[href*="/item/view/"]').forEach(a => add(a));
      }
    });
    return found;
  }

  // ---------- год и названия в карточке ----------
  // «2012», «2012 г.», «2008–2013», «2011 – …»: токен-год целиком (берём первый год = старт сериала).
  // «Blade Runner 2049» годом не считается — только отдельный токен или «(…2012…)».
  const YEAR_TOKEN = /^(\d{4})(?:\s*(?:г\.?|год))?(?:\s*[–—-]\s*(?:\d{4}|\.{2,3}|…|н\.\s?в\.?)?)?$/i;
  const okYear = (y) => (y >= 1880 && y <= new Date().getFullYear() + 5 ? y : 0);

  function yearFromText(txt) {
    for (const part of txt.split(/[·•|,;/\n\r\t]+/)) {
      const m = part.trim().match(YEAR_TOKEN);
      if (m && okYear(+m[1])) return +m[1];
    }
    // «El cuerpo (2012)», «(сериал, 2008–2013)»
    const p = txt.match(/\([^()]*?(?<!\d)((?:19|20)\d\d)(?!\d)[^()]*\)/);
    return p && okYear(+p[1]) ? +p[1] : 0;
  }

  // null — год в карточке найти не удалось
  function cardYear(el) {
    if (!el) return null;
    const rootText = (n) => n.textContent.replace(/\s+/g, ' ').trim();
    const SKIP = '.kp-item-row-plot, .kp-item-row-title, [class*="plot"], [class*="title"], [class*="rating"], [class*="genre"]';
    // подзаголовок последним: там оригинальное название, а фильм может называться годом («1917», «2012»)
    const sel = [
      '.kp-item-row-meta',
      '[itemprop="datePublished"], time, [class*="year" i]',
      '.kp-item-row-sub',
    ];
    for (const q of sel) {
      for (const n of el.querySelectorAll(q)) {
        const y = yearFromText(rootText(n));
        if (y) return y;
      }
    }
    // листья карточки с текстом, равным году (вне названия, сюжета и рейтинга)
    for (const n of el.querySelectorAll('*')) {
      if (n.children.length || n.closest(SKIP)) continue;
      const y = yearFromText(rootText(n));
      if (y) return y;
    }
    // «Название (2012)» в заголовке
    const t = el.querySelector('.kp-item-row-title, [class*="title"]') || (el.matches('a') ? el : null);
    const m = t && rootText(t).match(/\(([^()]*)\)\s*$/);
    const y = m && m[1].match(/(?:^|[^\d])((?:19|20)\d\d)(?!\d)/);
    return y && okYear(+y[1]) ? +y[1] : null;
  }

  const norm = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');

  // названия карточки: заголовок, подзаголовок и их части по « / »
  function cardNames(el) {
    if (!el) return [];
    const out = new Set();
    el.querySelectorAll('.kp-item-row-title, .kp-item-row-name, .kp-item-row-sub, [class*="title"]').forEach(n => {
      const t = n.textContent.replace(/\s+/g, ' ').trim();
      if (!t) return;
      out.add(norm(t));
      t.split(/\s\/\s|\/|\|/).forEach(p => out.add(norm(p.replace(/\(\s*(?:19|20)\d\d[^)]*\)/g, ''))));
    });
    out.delete('');
    return [...out];
  }

  // решение по результатам: href для прыжка или null. Скрытые карточки (catalog.js) считаются наравне с видимыми: иначе из двух
  // результатов после скрытия остался бы «единственный», и открылся бы не тот фильм. В сам похороненный фильм не прыгаем.
  function pick(found) {
    const f = best(found);
    return f && !(f.el && f.el.closest('[data-riki-hide="grave"]')) ? f.href : null;
  }
  // Фильм выбран из базы, а не набран человеком: прыгаем по общему правилу (shared/kp-find.js): точный год и русское или
  // оригинальное название. Ищем фильм — сериалы не считаются, ищем сериал (kps=1) — считаются только они; 3D никогда. Сомнение = выдача
  const rawNames = (el) => (el ? [...el.querySelectorAll('.kp-item-row-name, .kp-item-row-sub, [class*="title"]')].map(n => n.textContent.replace(/\s+/g, ' ').trim()) : []);
  function exact(found) {
    const kind = (f) => (f.el && f.el.querySelector('.kp-type')?.textContent) || '';
    const meta = (f) => (f.el ? [...f.el.querySelectorAll('.kp-item-row-meta, .kp-poster-sub, time, [class*="year"]')].map((n) => n.textContent).join(' · ') : '');
    const rows = [...found.values()].filter(f => !/3d/i.test(kind(f)) && kpFind.serial({ kind: kind(f), href: f.href, meta: meta(f) }) === hint.serial).map(f => ({ f, names: rawNames(f.el), year: cardYear(f.el) }));
    // в ссылке без kpn (сохранённой раньше) названием служит сам запрос
    const r = kpFind.pick(rows, { ru: hint.name || new URLSearchParams(location.search).get('query') || '', orig:hint.orig || hint.name, year: hint.year });
    return r.state === 'yes' ? r.row.f : null;
  }
  function best(found) {
    if (hint.exact) return exact(found);
    if (found.size === 1) return [...found.values()][0];
    if (found.size < 2 || !hint.year) return null;

    // год у всех карточек должен быть определён: иначе неизвестная может оказаться нужной
    const rows = [...found.values()].map(f => ({ f, year: cardYear(f.el) }));
    if (rows.some(r => r.year === null)) return null;

    let hit = rows.filter(r => r.year === hint.year); // ±1 год — не совпадение
    if (hit.length > 1 && hint.orig) {
      const o = norm(hint.orig);
      if (o) hit = hit.filter(r => cardNames(r.f.el).includes(o));
    }
    return hit.length === 1 ? hit[0].f : null;
  }

  let done = false;

  // true — решение принято (прыгнули или результатов больше одного)
  function check() {
    if (done) return true;
    const found = collect();
    if (found.size === 0) return false; // пока пусто — ждём
    done = true;
    const href = pick(found);
    if (href) {
      const to = new URL(href, location.href).href;
      if (document.dispatchEvent(new CustomEvent('kp-softnav:replace', { detail: to, cancelable: true }))) location.replace(to);
    }
    return true;
  }

  let stopWatch = null;   // остановка наблюдения прошлого запуска (мягкий переход успел сменить страницу)

  // soft — запуск после мягкого перехода по поиску (назад/вперёд при этом не прыгаем: событие с kind 'pop')
  function start(soft) {
    // только /item/search с непустым query
    if (location.pathname.replace(/\/+$/, '') !== /*@addr kp.search*/) return;
    if (!(new URLSearchParams(location.search).get('query') || '').trim()) return;
    // вернулись «Назад»/«Вперёд» — не прыгаем, иначе петля
    if (!soft && performance.getEntriesByType('navigation')[0]?.type === 'back_forward') return;
    if (stopWatch) stopWatch();
    hint = readHint();
    done = false;
    if (check()) return;

    // результатов ещё нет — наблюдаем до WAIT мс, считаем после затишья
    let timer = null;
    const obs = new MutationObserver(() => {
      clearTimeout(timer);
      timer = setTimeout(() => { if (check()) stop(); }, SETTLE);
    });
    const stop = () => { obs.disconnect(); clearTimeout(timer); done = true; stopWatch = null; };
    stopWatch = stop;
    obs.observe(document.body, { childList: true, subtree: true });
    setTimeout(() => { if (stopWatch === stop) { check(); stop(); } }, WAIT);
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => start(false));
  else start(false);
  document.addEventListener('kp-softnav:load', (e) => { if (e.detail && e.detail.kind === 'push') start(true); });
})();
