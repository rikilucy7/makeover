//! «Похожие» из своей базы (src/shared/filmdb.js, её код сборщик ставит перед этим файлом): на странице фильма после
//! родных карточек тем же рядом. Карточки, «нет на Kinopub» и замена запасных настоящими — site-cards.js; здесь ряд, что в
//! него взять, и когда спрашивать сайт (ряд рядом с экраном).
//! Нагрузка: ответ по фильму лежит в IndexedDB; база разбирается только при промахе, когда блок близко к экрану и видео
//! не играет, в Worker (CSP не пустил — в простое в основном потоке), после расчёта память отпускается.
(function () {
  'use strict';

  // ---------- страница фильма ----------
  // только по номеру: по названию ответ базы неуверенный. Ссылка в комментарии может вести на любой фильм — не берём
  function pageKp(main) {
    const links = [...main.querySelectorAll('a[href*="kinopoisk.ru/film/"], a[href*="kinopoisk.ru/series/"]')];
    const link = links.find((a) => a.closest('.kp-dl')) || links.find((a) => !a.closest('[class*="comment" i], [id*="comment" i]'));
    const num = link && link.getAttribute('href').match(/kinopoisk\.ru\/(?:film|series)\/(\d+)/);
    return num ? +num[1] : 0;
  }
  // сериалу — похожие сериалы. Его узнаём по сезонам на странице или в списке серий плеера
  const serial = (main) => !!main.querySelector('.kp-seasons, .kp-episode, .kp-episode-grid')
    || [...main.querySelectorAll('script')].some((s) => /PLAYER_(PLAYLIST|SEASONS)\b[\s\S]*?"season"\s*:\s*"?[1-9]/.test(s.textContent));
  // родной блок похожих: заголовок «Похожие» и первая за ним лента или сетка постеров
  function nativeBlock(main) {
    const heads = [...main.querySelectorAll('h1, h2, h3, h4, h5, h6, .kp-section-title')]
      .filter((h) => !h.closest('.player-shell, media-player, .up-root, .kp-page-head'));
    const after = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const lists = [...main.querySelectorAll('.kp-strip-track, .kp-grid')];
    // «похож» может стоять и в чужом заголовке: берём первый, за которым есть карточки
    for (let at = 0; at < heads.length; at++) {
      if (!/похож/i.test(heads[at].textContent)) continue;
      const next = heads.slice(at + 1).find((h) => !heads[at].contains(h));
      const list = lists.find((x) => after(heads[at], x) && (!next || after(x, next)) && x.querySelector(':scope > a.kp-poster'));
      if (list) return { head: heads[at], list, strip: list.classList.contains('kp-strip-track') };
    }
    return null;
  }
  // карточка сайта по названию и подзаголовку: оригинал и год, если они есть
  function seen(title, sub) {
    const year = (title + ' ' + sub).match(/(?:\(|^|·\s*)((?:19|20)\d\d)(?=\)|$|\s*·)/);
    return { names: new Set([title, sub].flatMap((s) => s.split(' / ')).map(norm).filter(Boolean)), orig: norm(sub), year: year ? +year[1] : 0 };
  }
  function same(c, f) {
    const ru = norm(f.ru), orig = norm(f.orig);
    return (!c.year || Math.abs(c.year - f.year) <= 1)
      && ((!!orig && c.names.has(orig)) || (!!ru && c.names.has(ru) && (!orig || !c.orig || c.orig === orig)));
  }
  // то, что уже стоит в родном блоке
  const shownThere = (list) => [...list.querySelectorAll('a.kp-poster')].map((c) => {
    const text = (s) => c.querySelector(s)?.textContent.trim() || '';
    return seen(text('.kp-poster-title'), text('.kp-poster-sub'));
  });
  // «Неинтересно» (кладбище модуля catalog). Запись, подходящая сразу двум фильмам списка, неоднозначна: не прячем
  function buried(items) {
    const out = new Set();
    if (!R.val('bury')) return out;
    const cat = R.gm('cat.');
    for (const k of cat.GM_listValues()) {
      if (!k.startsWith('g.')) continue;
      const x = cat.GM_getValue(k);
      if (!x || x.off || !x.title) continue;
      const card = seen(String(x.title), String(x.sub || '')), hit = items.filter((f) => same(card, f));
      if (hit.length === 1) out.add(hit[0]);
    }
    return out;
  }

  const STEP = 3, EXTRA = 2 * STEP;   // STEP: сколько карточек за раз в ленте; EXTRA: сколько за страницу добираем вместо скрытых и повторных
  let on = R.val('similar'), job = null;
  const LINK_WHY = ['Читатели Википедии переходят отсюда', null];

  function stop() {
    if (!job) return;
    job.deck.stop();
    for (const o of [job.watch, job.size, job.see, job.gone]) if (o) o.disconnect();
    for (const n of job.added) n.remove();
    job = null;
  }

  // карточка и очередь к сайту — site-cards.js; здесь только плашки под ней. null — такая уже стоит
  function item(j, f) {
    const box = j.deck.add(f);
    // f.linked — связь по читателям Википедии: своя подпись вместо второй причины (или единственная)
    if (box) box.append(rikiSiteCards.chips(f.linked ? [...f.chips.slice(0, 1), LINK_WHY] : f.chips, undefined, j.kind));
    return box;
  }

  function render(j, data) {
    const block = j.block;
    const there = block ? shownThere(block.list) : [];
    const items = data.items.filter((f) => f && Number.isInteger(f.kp)), dead = buried(items);
    const list = items.filter((f) => !dead.has(f) && !there.some((c) => same(c, f)));
    if (!list.length) return;
    style();
    let host = block && block.list;
    if (!block) {   // родного блока нет: такой же свой внизу страницы
      const section = el('section', 'kp-section kpr-sim-own');
      host = el('div', 'kp-grid');
      section.append(el('h2', 'kp-section-title', 'Ещё из нашей базы'), host);
      (j.main.querySelector('.kp-page') || j.main).append(section);
      j.added.push(section);
    }
    host.classList.add('kpr-sim-host');
    const sep = el('div', 'kpr-sim-sep'), more = el('div', 'kpr-sim-more'), btn = el('button', 'btn btn-secondary', 'Показать ещё');
    sep.setAttribute('role', 'separator');
    sep.title = 'Открытая база Wikidata. Не все фильмы есть на Kinopub';
    sep.append(el('span', '', 'Ещё из нашей базы'));
    // входы в раздел от этого фильма: в ленте стоят столбиком после разделителя, в сетке — в его строке
    let tools = null;
    if (R.val('filmbase')) {
      tools = el('div', 'kpr-sim-tools');
      const like = ['Как этот, но…', baseHash(j.kind ? { tool: 'like', kp: j.kp, kind: j.kind } : { tool: 'like', kp: j.kp })];
      // карта кино только про фильмы
      for (const [text, hash] of j.kind ? [like] : [['На карте', baseHash([['map', ''], ['film', j.kp]])], like]) {
        const but = el('a', 'kpr-sim-but', text);
        but.href = hash;
        R.sheets.link(but, but.getAttribute('href'));
        tools.append(but);
      }
      if (!block || !block.strip) sep.append(tools);
    }
    btn.type = 'button';
    more.append(btn);
    let shown = 0, extra = 0;
    // в сетке добавляем целыми рядами, чтобы справа не было дыры
    const step = () => {
      if (block && block.strip) return STEP;
      const cols = getComputedStyle(host).gridTemplateColumns.split(' ').length;
      return cols * Math.ceil(STEP / cols);
    };
    const grow = (n = step()) => {
      const items = [];
      while (items.length < n && shown < list.length) {
        const x = item(j, list[shown++]);
        if (x) items.push(x);
      }
      for (const x of items) host.insertBefore(x, more.parentNode === host ? more : null);
      j.added.push(...items);
      if (shown >= list.length) more.remove();
      // ui.js пересчитывает стрелки ленты по прокрутке
      if (block && block.strip) host.dispatchEvent(new Event('scroll'));
      if (j.near) j.deck.go();
      return items;
    };
    // вместо скрытой («Неинтересно») или повторной — следующая из списка, чтобы ряд не пустел
    j.refill = () => { if (extra < EXTRA && shown < list.length) { extra++; grow(1); } };
    const counted = new WeakSet();
    j.gone = new MutationObserver((records) => {
      for (const { target } of records) {
        if (!target.classList.contains('kpr-sim-item') || !target.hasAttribute('data-riki-hide') || counted.has(target)) continue;
        counted.add(target);
        j.refill();
      }
    });
    j.gone.observe(host, { subtree: true, attributes: true, attributeFilter: ['data-riki-hide'] });
    if (block) { host.append(sep); j.added.push(sep); }
    if (tools && block && block.strip) { host.append(tools); j.added.push(tools); }
    host.append(more);
    j.added.push(more);
    grow();
    // запросы к сайту — только когда ряд рядом с экраном
    j.see = new IntersectionObserver((seenNow) => {
      if (!seenNow.some((x) => x.isIntersecting)) return;
      j.see.disconnect();
      j.near = true;
      j.deck.go();
    }, { rootMargin: '800px 0px' });
    j.see.observe(block && !block.strip ? sep : host);   // в чужой сетке — по разделителю; своя сетка и лента — целиком
    btn.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      const first = grow()[0];
      if (first && !e.detail) first.querySelector('a').focus({ preventScroll: true });   // с клавиатуры — на первую новую
    });
    // в ленте ширину карточке задают правила сайта по её классу; нашей обёртке — ту же
    const natives = block && block.strip ? [...block.list.querySelectorAll(':scope > a.kp-poster')] : [];
    if (natives.length) {
      // первая видимая: «Неинтересно» прячет карточки, в том числе уже после отрисовки
      const fit = () => {
        const shownCard = natives.find((c) => c.offsetWidth > 0);
        if (shownCard) host.style.setProperty('--kpr-w', shownCard.offsetWidth + 'px');
      };
      j.size = new ResizeObserver(fit);
      for (const c of natives) j.size.observe(c);
      fit();
      host.dispatchEvent(new Event('scroll'));
    }
  }

  // ждём, пока человек долистает до блока
  function near(j) {
    let target = j.block && j.block.head;
    if (!target) {
      target = el('div', 'kpr-sim-mark');
      target.style.height = '1px';
      (j.main.querySelector('.kp-page') || j.main).append(target);
      j.added.push(target);
    }
    return new Promise((ok) => {
      j.watch = new IntersectionObserver((list) => { if (list.some((x) => x.isIntersecting)) { j.watch.disconnect(); ok(); } }, { rootMargin: '800px 0px' });
      j.watch.observe(target);
    });
  }

  async function page() {
    const main = D.querySelector('main#content');
    if (!on || job || !main || !FILM_PAGE.test(location.pathname)) return;
    const kp = pageKp(main);
    if (!kp) return;
    const kind = serial(main) ? 'series' : '';
    const block = nativeBlock(main);
    // ids: номера на сайте, которые повторять незачем — открытый фильм и родные похожие
    const ids = new Set([location.pathname, ...[...(block ? block.list.querySelectorAll('a.kp-poster') : [])].map((a) => a.getAttribute('href'))].map(rikiSiteCards.siteId));
    const j = job = { main, kp, kind, block, added: [], ids };
    // это сам открытый фильм или уже стоит рядом: коробку, что уже на странице, убираем и берём следующую
    j.deck = rikiSiteCards.deck({
      taken(id, box) {
        if (!ids.has(id)) { ids.add(id); return false; }
        if (box) { box.remove(); j.refill(); }
        return true;
      },
    });
    try {
      let data = await db.result(kp);
      if (!fresh(data, await markKey()) || !Array.isArray(data.items)) {
        await near(j);
        await calm();
        await idle();
        if (job !== j) return;
        data = await compute(kp, kind || 'film');
      }
      if (job === j) render(j, data);
    } catch (e) { console.info('[Kinopub: похожие]', e.message || e); }   // нет сети или базы: страница остаётся как была
  }

  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', page, { once: true }); else page();
  D.addEventListener('kp-softnav:before', stop);
  D.addEventListener('kp-softnav:load', page);
  R.on('similar', (v) => { on = v; stop(); page(); });
  R.on('filmbase', () => { stop(); page(); });
  cut.on(() => { stop(); page(); });
})();
