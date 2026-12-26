//! лист «Что нового» (любая страница сайта + #riki-news): изменения скриптов, которые работают на Kinopub.
//! Список тот же, что у Панели: catalog.json рядом со скриптами, качается при открытии листа. Чтение и вид версий: panel/changes.js.
//! Здесь же подпись автора: под заголовком листа и последней строкой каждой страницы сайта.
//! Пока человек не открыл лист после обновления, у пункта меню стоит точка (GM-ключ news: версия, которую он уже видел).
(function () {
  'use strict';

  const HASH = '#riki-news', NAME = 'Что нового';
  const URL_ = '__CATALOG__', HISTORY = 'https://github.com/rikilucy7/makeover/blob/main/CHANGELOG.md';
  const SHOW = [['kinopub-redesign', 'Kinopub'], ['player', 'Плеер'], ['player-picture', 'Картинка в плеере'], ['player-sound', 'Звук в плеере']];

  const credit = (cls) => {
    const [text, url] = ['__CREDIT__', '__CREDIT_URL__'], p = el('p', cls), a = el('a', '', text);
    a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer';
    p.append(a);
    return p;
  };

  let host = null, body = null, ready = null;   // ready: обещание списка; после ошибки сбрасывается

  const load = () => ready || (ready = new Promise((ok, fail) => {
    rikiXhr({
      method: 'GET', url: URL_, timeout: 15000, anonymous: true, headers: { 'Cache-Control': 'no-cache' },
      onload: (r) => {
        try {
          if (r.status !== 200) throw new Error('ответ ' + r.status);
          const all = JSON.parse(r.responseText).scripts;
          ok(SHOW.map(([id, name]) => ({ id, name, log: rikiLog.read((all.find((s) => s && s.id === id) || {}).changes) })).filter((s) => s.log.length));
        } catch (e) { fail(e); }
      },
      onerror: () => fail(new Error('нет связи')), ontimeout: () => fail(new Error('нет связи')),
    });
  }).catch((e) => { ready = null; throw e; }));

  // раскрыты две последние версии: в самой свежей часто одна мелочь
  const api = { el, folding() {} }, OPEN = 2;
  function section(s) {
    const box = el('section', 'kpr-news-script'), log = rikiLog.list(api, s.id, s.log);
    for (const d of [...log.children].slice(0, OPEN)) d.open = true;
    box.append(el('h2', 'kp-section-title', s.name), log);
    return box;
  }
  async function draw() {
    style();
    R.sheets.light(HASH);
    if (GM_getValue('news', '') !== R.version) { GM_setValue('news', R.version); dot(); }
    if (body.childElementCount && ready) return;
    body.replaceChildren(el('p', 'kpr-news-wait', 'Загружаю список…'));
    try {
      const list = await load();
      body.replaceChildren(...list.map(section));
    } catch (e) {
      const again = el('button', 'btn btn-primary', 'Повторить');
      again.type = 'button'; again.addEventListener('click', draw);
      body.replaceChildren(el('p', 'kpr-news-wait', 'Список не загрузился: ' + e.message + '. Скрипты работают как обычно.'), again);
    }
  }

  function node() {
    host = el('div', 'kp-main'); host.id = 'kpr-news';
    const page = el('div', 'kp-page'), h1 = el('h1', '', NAME), foot = el('p', 'kpr-news-foot'), all = el('a', '', 'Все версии всех скриптов');
    h1.tabIndex = -1;
    all.href = HISTORY; all.target = '_blank'; all.rel = 'noopener noreferrer';
    body = el('div'); foot.append(all);
    page.append(h1, credit('kpr-news-by'), body, foot);
    host.append(page);
    return host;
  }

  const dot = () => D.documentElement.classList.toggle('kpr-news-new', GM_getValue('news', '') !== R.version);
  function mount() {
    R.sheets.menus(HASH, NAME, 'bi-megaphone');
    if (!D.querySelector('.kpr-credit')) D.body.append(credit('kpr-credit'));
  }

  R.sheets.add({ hash: HASH, title: NAME, node, draw, closed: () => R.sheets.light(''), heading: () => host.querySelector('h1') });
  GM_addStyle('.kpr-credit{margin:0;padding:8px 16px 24px;text-align:center;font-size:12px}.kpr-credit a{color:var(--kp-text-3);text-decoration:none}.kpr-credit a:hover{color:var(--kp-text-2);text-decoration:underline}'
    + '@media (max-width:991.98px){.kpr-credit{padding-bottom:calc(var(--kp-tabbar-h,56px) + env(safe-area-inset-bottom) + 16px)}}'
    + 'html.kpr-news-new [data-kpr-sheet="#riki-news"] span::after{content:"";display:inline-block;width:.5em;height:.5em;margin-left:.5em;border-radius:50%;background:var(--kp-accent);vertical-align:middle}');
  dot();
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
  D.addEventListener('kp-softnav:load', mount);
})();
