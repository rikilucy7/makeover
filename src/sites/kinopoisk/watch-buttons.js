// ==UserScript==
// @name         Kinopoisk → Watch buttons
// @namespace    rikilucy7
// @version      2.4
// @description  Kinopub (с годом и оригинальным названием в хеше для прыжка в фильм) + резервы HDrezka / Krasview (выезжают при наведении; Krasview тоже с годом: единственный подходящий фильм открывается сразу)
// @match        https://www.kinopoisk.ru/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const WRAP_ID = 'rikilucy7-watch';

  // ---------- сайты: первый — основной ----------
  const enc = encodeURIComponent;
  const SITES = [
    {
      name: 'Kinopub',
      // год и оригинальное название идут в хеше (#kpy=…&kpo=…): сервер Kinopub его не видит,
      // поиск не меняется; их читает kinopub-search-jump, чтобы выбрать фильм из нескольких
      url: ({ q, year, orig, ru }) => {
        const hash = new URLSearchParams();
        if (year) {
          hash.set('kpy', year);
          if (orig && orig !== ru) hash.set('kpo', orig);
        }
        const h = hash.toString();
        return `https://kino.pub/*@addr kp.searchRaw*/?${new URLSearchParams({ query: q })}${h ? '#' + h : ''}`;
      },
    },
    {
      name: 'HDrezka',
      url: ({ q }) => `https://hdrezka.world/search/?q=${enc(q)}`,
    },
    {
      name: 'Krasview',
      // поиск «Сериалы и фильмы» (kino); в хеше слэш должен остаться настоящим «/», не %2F.
      // Год и оригинальное название идут параметрами адреса (?kpy=…&kpo=…): хеш целиком читает сам сайт как запрос;
      // их читает krasview-layout, чтобы открыть единственный подходящий фильм сразу
      url: ({ ru, orig, year }) => {
        const has = orig && orig !== ru;
        const qs = new URLSearchParams();
        if (year) { qs.set('kpy', year); if (has) qs.set('kpo', orig); }
        const q = qs.toString();
        return `/*@addr kv.catalogMovie*/${q ? '?' + q : ''}#search/kino/${has ? `${enc(ru)}%20/%20${enc(orig)}` : enc(ru)}`;
      },
    },
  ];

  const PLAY_SVG =
    '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>';

  const isTitlePage = () => /^\/(film|series)\/\d+\/?$/.test(location.pathname);

  // ---------- год выхода ----------
  const YEAR_MIN = 1880, YEAR_MAX = new Date().getFullYear() + 5;
  const validYear = (y) => (y >= YEAR_MIN && y <= YEAR_MAX ? String(y) : '');
  const pageId = () => (location.pathname.match(/^\/(?:film|series)\/(\d+)/) || [])[1] || '';

  function yearFromLd() {
    const id = pageId();
    const walk = (n, out) => {
      if (Array.isArray(n)) n.forEach(x => walk(x, out));
      else if (n && typeof n === 'object') {
        out.push(n);
        if (n['@graph']) walk(n['@graph'], out);
      }
      return out;
    };
    for (const sc of document.querySelectorAll('script[type="application/ld+json"]')) {
      let data;
      try { data = JSON.parse(sc.textContent); } catch { continue; }
      for (const o of walk(data, [])) {
        // после SPA-перехода старый JSON-LD может остаться — сверяем id в url
        if (o.url && id && !String(o.url).includes('/' + id + '/')) continue;
        for (const k of ['datePublished', 'dateCreated']) {
          const m = typeof o[k] === 'string' && o[k].match(/^\s*(\d{4})/);
          const y = m && validYear(+m[1]);
          if (y) return y;
        }
      }
    }
    return '';
  }

  function yearFromMeta() {
    // og:title: «Тело» (El cuerpo, 2012) / «Игра престолов» (сериал, 2011 – 2019)
    const og = document.querySelector('meta[property="og:title"]')?.content || '';
    const m = og.match(/\(([^()]*)\)\s*$/);
    const y = m && m[1].match(/(?:^|[^\d])((?:19|20)\d\d)(?!\d)/);
    return y ? validYear(+y[1]) : '';
  }

  function yearFromRow() {
    const el = document.querySelector('[data-test-id="year"]');
    const m = el && el.textContent.match(/(?:^|[^\d])((?:19|20)\d\d)(?!\d)/);
    return m ? validYear(+m[1]) : '';
  }

  const getYear = () => yearFromLd() || yearFromMeta() || yearFromRow();

  function getTitles() {
    const h1 = document.querySelector('h1[itemprop="name"]');
    if (!h1) return null;
    const ru = h1.textContent.replace(/\s*\([^)]*\)\s*$/, '').trim();
    const origEl = document.querySelector('[class*="originalTitle"]');
    const orig = origEl ? origEl.textContent.trim() : '';
    const q = orig && orig !== ru ? `${ru} / ${orig}` : ru;
    return { ru, orig, q, h1, year: getYear() };
  }

  // ---------- стили ----------
  function injectCss() {
    if (document.getElementById(WRAP_ID + '-css')) return;
    const css = document.createElement('style');
    css.id = WRAP_ID + '-css';
    css.textContent = `
      #${WRAP_ID} { display:flex; align-items:center; gap:6px; margin:10px 0; width:fit-content; }
      #${WRAP_ID} a {
        display:inline-flex;
        align-items:center;
        gap:5px;
        height:30px;
        padding:0 10px;
        border-radius:20px;
        text-decoration:none;
        white-space:nowrap;
        color:#fff !important;
        font:600 16px/1 system-ui, -apple-system, sans-serif;
        transition:background .2s;
      }

      #${WRAP_ID} .main { background:#ff6b35; color:#111 !important; }
      #${WRAP_ID} .main:hover { background:#e85a25; }

      #${WRAP_ID} .alt { color:#111 !important; }
      #${WRAP_ID} .alt:nth-child(1) { background:#ff8a5c; }
      #${WRAP_ID} .alt:nth-child(1):hover { background:#f57a4a; }
      #${WRAP_ID} .alt:nth-child(2) { background:#ffa883; }
      #${WRAP_ID} .alt:nth-child(2):hover { background:#f59770; }

      #${WRAP_ID} .extra { display:flex; gap:6px; max-width:0; opacity:0; overflow:hidden;
        transform:translateX(-6px); transition:max-width .28s ease, opacity .2s ease, transform .28s ease; }
      #${WRAP_ID}:hover .extra, #${WRAP_ID}:focus-within .extra { max-width:320px; opacity:1; transform:none; }
    `;
    document.head.appendChild(css);
  }

  // ---------- разметка ----------
  function build() {
    const wrap = document.createElement('div');
    wrap.id = WRAP_ID;

    const [main, ...alts] = SITES;

    const a = document.createElement('a');
    a.className = 'main';
    a.dataset.site = 0;
    a.innerHTML = `${PLAY_SVG}<span>${main.name}</span>`;
    wrap.appendChild(a);

    const extra = document.createElement('div');
    extra.className = 'extra';
    alts.forEach((s, i) => {
      const b = document.createElement('a');
      b.className = 'alt';
      b.dataset.site = i + 1;
      b.textContent = s.name;
      extra.appendChild(b);
    });
    wrap.appendChild(extra);

    wrap.querySelectorAll('a').forEach(el => { el.target = '_blank'; el.rel = 'noopener'; });
    return wrap;
  }

  function render() {
    const existing = document.getElementById(WRAP_ID);
    if (!isTitlePage()) { existing?.remove(); return; }

    const t = getTitles();
    if (!t || !t.ru) return;

    injectCss();
    const wrap = existing || build();

    wrap.querySelectorAll('a').forEach(el => {
      const url = SITES[el.dataset.site].url(t);
      if (el.href !== url) el.href = url;
      el.title = url;
    });

    if (wrap.previousElementSibling !== t.h1) t.h1.insertAdjacentElement('afterend', wrap);
  }

  // ---------- SPA ----------
  let scheduled = false;
  new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; render(); });
  }).observe(document.body, { childList: true, subtree: true });

  render();
})();