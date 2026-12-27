//! лист «Что нового» (любая страница сайта + #riki-news): главные новинки карточками по дням, мелочи свёрнуты.
//! Содержимое пишется для людей в news.json (не путать с полным журналом panel/changes.json) и вшивается сборщиком.
//! Карточка: in (где), icon (Bootstrap Icons сайта), t, d, how (как включить), open (лист сайта; btn — надпись на кнопке) или panel (раздел Панели), beta.
//! Здесь же подпись автора: под заголовком листа и последней строкой каждой страницы сайта.
//! Пока человек не открыл лист с новыми карточками, у пункта меню стоит точка (GM-ключ news: что он уже видел).
(function () {
  'use strict';

  const HASH = '#riki-news', NAME = 'Что нового', DAYS = '__NEWS__';
  const LATEST = DAYS[0].d + '/' + DAYS[0].cards.length;
  let host = null;

  const outside = (cls, text, url) => { const a = el('a', cls, text); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
  const credit = (cls) => { const p = el('p', cls); p.append(outside('', '__CREDIT__', '__CREDIT_URL__')); return p; };
  const day = (d) => new Date(d + 'T12:00').toLocaleDateString('ru', { day: 'numeric', month: 'long' });

  function card(c) {
    const box = el('article', 'kpr-news-card'), text = el('div', 'kpr-news-text'), h = el('h3', '', c.t);
    if (c.beta) h.append(el('span', 'kpr-base-beta', 'Бета'));
    text.append(el('span', 'kpr-news-in', c.in), h, el('p', '', c.d));
    if (c.how) text.append(el('p', 'kpr-news-how', c.how));
    if (c.open) { const a = el('a', 'btn btn-secondary btn-sm', c.btn || 'Открыть'); a.href = c.open; R.sheets.link(a, c.open); text.append(a); }
    if (c.panel) text.append(outside('btn btn-secondary btn-sm', 'Настройки', R.url + '#' + c.panel));
    box.append(el('i', 'bi bi-' + c.icon), text);
    return box;
  }
  // свежий день раскрыт, у прежних видно дату и о чём речь
  function section(x, i) {
    const box = el('details', 'kpr-news-day'), sum = el('summary'), grid = el('div', 'kpr-news-cards');
    box.open = !i;
    sum.append(el('h2', '', day(x.d)), el('span', 'kpr-news-about', x.cards.map((c) => c.t).join(' · ')));
    grid.append(...x.cards.map(card));
    box.append(sum, grid);
    if (x.small.length) {
      const more = el('details', 'kpr-news-more'), ul = el('ul');
      ul.append(...x.small.map((t) => el('li', '', t)));
      more.append(el('summary', '', 'И ещё по мелочи'), ul);
      box.append(more);
    }
    return box;
  }

  function node() {
    style();
    host = el('div', 'kp-main'); host.id = 'kpr-news';
    const page = el('div', 'kp-page'), h1 = el('h1', '', NAME);
    h1.tabIndex = -1;
    // карточки говорят и о Плеере с допами, а стоять они могут не все
    const miss = el('p', 'kpr-news-miss', 'Чего-то нет? Установите или обновите скрипты в ');
    miss.append(outside('', 'Панели', R.url), '.');
    page.append(h1, credit('kpr-news-by'), ...DAYS.map(section), miss);
    host.append(page);
    return host;
  }

  const dot = () => D.documentElement.classList.toggle('kpr-news-new', GM_getValue('news', '') !== LATEST);
  function draw() {
    R.sheets.light(HASH);
    if (GM_getValue('news', '') !== LATEST) { GM_setValue('news', LATEST); dot(); }
  }
  function mount() {
    R.sheets.menus(HASH, NAME, 'bi-megaphone', { last: true });
    if (!D.querySelector('.kpr-credit')) D.body.append(credit('kpr-credit'));
  }

  R.sheets.add({ hash: HASH, title: NAME, node, draw, closed: () => R.sheets.light(''), heading: () => host.querySelector('h1') });
  // нужно на каждой странице, а не только на листе (остальное в news.css)
  GM_addStyle('.kpr-credit{margin:0;padding:8px 16px 24px;text-align:center;font-size:var(--rk-fs-xs)}.kpr-credit a{color:var(--kp-text-3);text-decoration:none}.kpr-credit a:hover{color:var(--kp-text-2);text-decoration:underline}'
    + '@media (max-width:991.98px){.kpr-credit{padding-bottom:calc(var(--kp-tabbar-h,56px) + env(safe-area-inset-bottom) + 16px)}}'
    + 'html.kpr-news-new [data-kpr-sheet="#riki-news"] span::after{content:"";display:inline-block;width:.5em;height:.5em;margin-left:.5em;border-radius:50%;background:var(--kp-accent);vertical-align:middle}');
  dot();
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
  D.addEventListener('kp-softnav:load', mount);
})();
