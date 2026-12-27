//! номера страниц под списком: текущая выделена всегда, видны соседние, первая и последняя; «…» открывает поле «на какую страницу»
//! Стрелки сайта остаются на месте: «›» читает догрузка (catalog-refill.js). Ссылки обычные, переход мягкий (softnav.js)
(function () {
  'use strict';
  const NEAR = 2;
  const pageOf = (href) => { const n = parseInt(new URL(href, location.href).searchParams.get('page'), 10); return n > 0 ? n : 0; };
  GM_addStyle(`.kpr-page-go { width: 5.5em; min-height: var(--kp-tap); padding: 0 8px; border: 1px solid var(--kp-accent); border-radius: var(--bs-pagination-border-radius); background: var(--kp-surface); color: var(--kp-text); font-weight: var(--rk-fw-medium); text-align: center; }
    .pagination button.page-link { cursor: pointer; }`);

  function draw(list) {
    const items = [...list.children], arrow = (li) => li.matches('.first, .prev, .next, .last');
    const sample = list.querySelector('a[href*="page="]');
    if (!sample || list.dataset.kprPager) return;
    const numbers = items.filter((li) => !arrow(li));
    const active = numbers.find((li) => li.classList.contains('active'));
    const cur = pageOf(location.href) || (active && parseInt(active.textContent, 10)) || 1;
    const total = Math.max(cur, ...[...list.querySelectorAll('.page-item:not(.disabled) > a[href*="page="]')].map((a) => pageOf(a.href)), ...numbers.map((li) => parseInt(li.textContent, 10) || 0));
    const href = (n) => { const u = new URL(sample.href); u.searchParams.set('page', n); return u.pathname + u.search; };

    const item = (child, on) => { const li = document.createElement('li'); li.className = 'page-item' + (on ? ' active' : ''); if (on) li.setAttribute('aria-current', 'page'); li.append(child); return li; };
    const link = (n) => { const a = document.createElement('a'); a.className = 'page-link'; a.href = href(n); a.textContent = n; return a; };
    const gap = () => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'page-link'; b.textContent = '…'; b.title = 'Перейти на страницу…'; b.setAttribute('aria-label', b.title);
      b.addEventListener('click', () => {
        const f = document.createElement('input');
        f.className = 'kpr-page-go'; f.inputMode = 'numeric'; f.placeholder = '1–' + total; f.setAttribute('aria-label', 'Номер страницы');
        // снятие поля само вызывает blur, поэтому сначала отписываемся
        const swap = (node) => { f.removeEventListener('blur', back); f.replaceWith(node); };
        const back = () => swap(b);
        f.addEventListener('blur', back);
        f.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') { back(); return; }
          const n = Math.min(total, parseInt(f.value, 10));
          if (e.key !== 'Enter' || !(n > 0)) return;
          e.preventDefault();
          const a = link(n);
          swap(a);
          a.click();
        });
        b.replaceWith(f);
        f.focus();
      });
      return b;
    };

    const show = [];
    for (let n = 1; n <= total; n++) if (n === 1 || n === total || Math.abs(n - cur) <= NEAR) show.push(n);
    const out = [];
    show.forEach((n, i) => { if (i && n - show[i - 1] > 1) out.push(item(gap())); out.push(item(link(n), n === cur)); });
    const end = items.find((li) => li.matches('.next, .last')) || null;
    for (const li of numbers) li.remove();
    for (const li of out) list.insertBefore(li, end);
    list.dataset.kprPager = '1';
  }
  const all = () => { for (const list of document.querySelectorAll('main#content .pagination')) draw(list); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', all, { once: true }); else all();
  document.addEventListener('kp-softnav:load', all);
})();
