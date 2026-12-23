//! пункты бокового меню: что скрыть (настройка menu.hidden) и какие пункты есть на сайте (ключ items, из него страница настроек строит список)
(function () {
  'use strict';

  const NAV = '.kp-sidebar .kp-nav';
  let hidden = new Set(R.val('menu.hidden'));

  GM_addStyle('.kp-sidebar .kp-nav [data-kpr-off]{display:none!important}.kp-sidebar .kp-nav .kp-nav-title[data-kpr-top]::after{display:none!important}');

  // ключ пункта: путь без домена (адрес зеркала не сохраняется нигде); '' = не пункт-страница
  function keyOf(a) {
    const raw = a.getAttribute('href') || '';
    if (!raw || raw[0] === '#' || /^javascript:/i.test(raw)) return '';
    try {
      const u = new URL(raw, location.href);
      const q = u.search.includes(location.hostname) ? '' : u.search;   // «вернуться на …» с адресом внутри
      return (u.host === location.host ? '' : 'ext:') + (u.pathname.replace(/\/+$/, '') || '/') + q;
    } catch (e) { return ''; }
  }
  const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  const nameOf = (a) => text(a.querySelector('span:not(.kp-badge):not(.badge)')) || text(a) || a.title || a.getAttribute('aria-label') || '';
  // ссылки, заголовки групп и черты по порядку; наша кнопка «держать открытым» не пункт
  const parts = (nav) => [...nav.querySelectorAll('a[href], .kp-nav-title, hr')].filter((e) => !e.closest('.ks-pin-wrap'));

  // скрытые ссылки и заголовки, под которыми не осталось видимых
  function apply(nav) {
    let seps = [], links = false, shown = false, first = null;
    const flush = () => {
      const off = links && !shown;
      for (const s of seps) { s.toggleAttribute('data-kpr-off', off); s.removeAttribute('data-kpr-top'); if (!off && !first) first = s; }
    };
    for (const e of parts(nav)) {
      if (e.tagName === 'A') {
        const off = hidden.has(keyOf(e));
        e.toggleAttribute('data-kpr-off', off);
        links = true;
        if (!off) { if (!shown) { shown = true; flush(); } first = first || e; }
      } else {
        if (links) { if (!shown) flush(); seps = []; links = shown = false; }
        seps.push(e);
      }
    }
    if (!shown) flush();
    // черта над первым видимым заголовком в узком меню не нужна
    if (first && first.tagName !== 'A') first.setAttribute('data-kpr-top', '');
  }

  // запомнить увиденные пункты; пропавший с сайта остаётся в списке, только пока скрыт
  function remember(nav) {
    const now = [], seen = new Set();
    let group = '';
    for (const e of parts(nav)) {
      if (e.tagName !== 'A') { group = e.tagName === 'HR' ? '' : text(e); continue; }
      const k = keyOf(e), n = nameOf(e);
      if (k && n && !seen.has(k)) { seen.add(k); now.push([k, n, group]); }
    }
    if (!now.length) return;
    let old = GM_getValue('items', []);
    if (!Array.isArray(old)) old = [];
    old.forEach((o, i) => { if (hidden.has(o[0]) && !seen.has(o[0])) now.splice(Math.min(i, now.length), 0, o); });
    if (JSON.stringify(now) !== JSON.stringify(old)) GM_setValue('items', now);
  }

  const find = () => document.querySelector(NAV);
  const update = () => { const nav = find(); if (nav) apply(nav); };

  // пока страница разбирается, помечаем пункты до первой отрисовки
  const early = new MutationObserver(update);
  function ready() {
    early.disconnect();
    const nav = find();
    if (!nav) return;
    apply(nav);
    remember(nav);
    new MutationObserver(() => { apply(nav); remember(nav); }).observe(nav, { childList: true, subtree: true });
  }
  if (document.readyState === 'loading') {
    early.observe(document, { childList: true, subtree: true });
    update();
    document.addEventListener('DOMContentLoaded', ready, { once: true });
  } else ready();

  document.addEventListener('kp-softnav:load', update);
  R.on('menu.hidden', (v) => { hidden = new Set(v); update(); });
})();
