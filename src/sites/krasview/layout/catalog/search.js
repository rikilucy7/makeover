//! карточки каталога, выдача поиска, прыжок из Кинопоиска
  // ----- карточки каталога -----
  function initCatalogCards() {
    let n = 0;
    for (const ul of D.querySelectorAll('ul.channel-gallery')) {
      if (ul.closest('#content-sidebar, #kvs-panel')) continue;
      const items = parseCards(ul); if (!items.length) continue;
      { const tb = ul.closest('table'); if (tb && tb.querySelector('td.right > ul.thread-type-list')) for (const it of items) it.sy = 1; }   // результаты поиска (год в конце названия)
      const g = el('div', 'kvl-grid');
      for (const c of items) g.appendChild(cardEl(c));
      ul.replaceWith(g); n++;
    }
    return n;
  }
  // ----- выдача поиска: типы результатов вкладками (родной список с data-section и его обработчики остаются) -----
  const SEC_NAMES = { kino: 'Фильмы и сериалы', series: 'Сериалы', movie: 'Фильмы', anime: 'Аниме', video: 'Видео', channel: 'Каналы', person: 'Люди' };
  function tidySearch() {
    for (const ul of D.querySelectorAll('td.right > ul.thread-type-list:not([data-kvs-t])')) {
      ul.dataset.kvsT = '1';
      for (const a of ul.querySelectorAll('a[data-section]')) { const n = SEC_NAMES[a.dataset.section]; if (n) a.textContent = n; }
    }
    // текст запроса в шапке, если страница открыта по адресу поиска; для умного поиска ещё и «Умный»
    const m = /^#(vector-)?search\/[^\/]+\/(.+)$/.exec(location.hash);
    if (m && !tidySearch.v) {
      const smart = D.querySelector('#kvs-search .kvs-smart'), inp = D.getElementById('kvs-q');
      if (smart && inp) {
        tidySearch.v = 1;
        if (m[1]) { smart.setAttribute('aria-pressed', 'true'); inp.placeholder = 'Умный поиск'; }
        if (!inp.value) { try { inp.value = decodeURIComponent(m[2]); } catch (e) { inp.value = m[2]; } }   // набранное руками не затираем
      }
    }
  }

  // ----- прыжок из Кинопоиска: ?kpy=<год>&kpo=<оригинальное название> + #search/kino/<запрос> (их кладёт kinopoisk-watch-buttons) -----
  // Единственная подходящая карточка выдачи (год из «Название / Original 2008», при нескольких с этим годом — точное совпадение оригинального названия) открывается сразу, как в kinopub-search-jump
  const KPH = (() => {
    const p = new URLSearchParams(location.search); const y = (p.get('kpy') || '').trim();
    return /^(19|20)\d\d$/.test(y) ? { year: +y, orig: (p.get('kpo') || '').trim() } : null;
  })();
  let kpDone = !KPH || !/^#search\//.test(location.hash);
  try { if (performance.getEntriesByType('navigation')[0].type === 'back_forward') kpDone = true; } catch (e) { /* ignore */ }
  if (!kpDone) setTimeout(() => { kpDone = true; }, 9000);
  const normT = (t) => (t || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
  function kpJump() {
    if (kpDone) return;
    const ul = D.querySelector('td.right > ul.thread-type-list'); if (!ul) return;   // поиск ещё не начался
    const tb = ul.closest('table'); if (!tb) return;
    const cards = [...tb.querySelectorAll('td.left .kvl-grid > a.kvl-card, td.left ul.channel-gallery li > a')];
    if (!cards.length) { if (tb.querySelector('td.left .box-info')) kpDone = true; return; }
    kpDone = true;
    const cs = cards.map((a) => {
      const t = (a.getAttribute('title') || '').replace(/\s+/g, ' ').trim(); const m = /^(.*?)\s+((?:19|20)\d\d)$/.exec(t);
      const names = (m ? m[1] : t).split(' / ').map(normT).filter(Boolean);
      return { href: a.dataset.kvlOrig || a.href, year: m ? +m[2] : 0, names };
    });
    const o = normT(KPH.orig);
    const byOrig = (c) => !!o && c.names.includes(o);
    let hit = cs.length === 1 ? cs.filter((c) => !c.year || Math.abs(c.year - KPH.year) <= 1)
      : cs.filter((c) => c.year === KPH.year || (!c.year && byOrig(c)));
    if (hit.length > 1 && o) hit = hit.filter(byOrig);
    if (hit.length !== 1) return;
    const ci = chInfo(hit[0].href); if (!ci) return;
    root.classList.add('kvl-soft');
    const back = () => root.classList.remove('kvl-soft');
    if (!S.direct) { location.replace(ci.href + '#kvl-stay'); return; }
    resolveChannel(ci).then((v) => { if (v) goVideo(v, ci); else location.replace(ci.href + '#kvl-stay'); }, () => { back(); });
  }
  // живой поиск сайта дорисовывает выдачу позже (ul.channel-gallery в td.left): переводим и её в карточки
  function watchResults() {
    const host = D.getElementById('align') || D.body; if (!host) return;
    let t = 0;
    new MutationObserver(() => {
      clearTimeout(t);
      t = setTimeout(() => {
        try { tidySearch(); if (initCatalogCards()) { fixPagers(); ensureSeg(); watchCardData(); } } catch (e) { console.error('[kvl] results', e); }
        try { kpJump(); } catch (e) { console.error('[kvl] kpjump', e); }
      }, 80);
    }).observe(host, { childList: true, subtree: true });
  }
