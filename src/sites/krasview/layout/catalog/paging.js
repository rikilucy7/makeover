//! пагинация, сортировка, вкладки раздела
  // ----- пагинация: только под списком -----
  function fixPagers() {
    const parents = new Set(); for (const p of D.querySelectorAll('.pager')) if (p.parentNode) parents.add(p.parentNode);
    for (const par of parents) {
      const list = par.querySelector(':scope > .kvl-grid, :scope > ul.channel-gallery, :scope > ul.video-gallery, :scope > ul.channel-gallery-small'); if (!list) continue;
      let pagers = [...par.querySelectorAll(':scope > .pager')];
      if (pagers.length === 1 && (pagers[0].compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING)) list.after(pagers[0]);   // был только сверху: переносим вниз
      pagers = [...par.querySelectorAll(':scope > .pager')];
      pagers.forEach((p, i) => { if (i < pagers.length - 1) p.classList.add('kvs-hide'); });
      const last = pagers[pagers.length - 1]; if (last) arrows(last);
    }
  }
  // пагинация один в один как на Kinopub: « ‹ 1 2 [3] 4 5 6 7 › » (окно ~7 вокруг текущей), номера страниц берутся из ссылок сайта
  function arrows(p) {
    if (p.classList.contains('kvs-pg')) return;
    const cur = p.querySelector(':scope > span'); const c = cur ? parseInt(cur.textContent, 10) : NaN;
    let tpl = null, last = c || 1;
    for (const a of p.querySelectorAll(':scope > a[href]')) {
      const n = parseInt(a.textContent, 10);
      if (n > last) last = n;
      if (!tpl) { try { const u = new URL(a.getAttribute('href'), location.href); if (u.searchParams.has('page')) tpl = u; } catch (e) { /* ignore */ } }
    }
    if (!(c >= 1) || !tpl || last < 2) {   // не разобрали: оставляем родную, только стрелки
      for (const n of p.children) { const t = n.textContent.trim(); if (/^[\u2190<]+$/.test(t)) n.textContent = '\u2039'; else if (/^[\u2192>]+$/.test(t)) n.textContent = '\u203a'; }
      return;
    }
    const hrefOf = (n) => { const u = new URL(tpl.href); if (n <= 1) u.searchParams.delete('page'); else u.searchParams.set('page', String(n)); return u.pathname + u.search + u.hash; };
    const prevId = p.querySelector('#thread_prev') ? 'thread_prev' : '', nextId = p.querySelector('#thread_next') ? 'thread_next' : '';
    let lo = Math.max(1, c - 3), hi = Math.min(last, lo + 6); lo = Math.max(1, hi - 6);
    p.textContent = ''; p.classList.add('kvs-pg');
    const btn = (label, n, on, id, title) => {
      if (!on) { const s = el('span', 'kvs-dis', label); return s; }
      const a = el('a', '', label); a.href = hrefOf(n); if (id) a.id = id; if (title) { a.title = title; a.setAttribute('aria-label', title); } return a;
    };
    p.appendChild(btn('\u00ab', 1, c > 1, '', 'Первая'));
    p.appendChild(btn('\u2039', c - 1, c > 1, prevId, 'Предыдущая'));
    for (let n = lo; n <= hi; n++) {
      if (n === c) { const s = el('span', 'kvs-cur', String(n)); s.setAttribute('aria-current', 'page'); p.appendChild(s); }
      else p.appendChild(btn(String(n), n, true));
    }
    p.appendChild(btn('\u203a', c + 1, c < last, nextId, 'Следующая'));
    p.appendChild(btn('\u00bb', last, c < last, '', 'Последняя'));
  }


  // ----- сортировка раздела: фиксированный сегментный переключатель (сайт сам показывает только невыбранные варианты) -----
  function makeSort(pathname) {
    const m = /^\/(movie|series|anime)(?:\/(top|kinopoisk))?\/?$/.exec(pathname || ''); if (!m) return null;
    const sec = m[1], cur = m[2] ? '/' + m[2] : '';
    const items = [['', 'Сегодня', 'Топ за сегодня (по рейтингу Krasview)'], ['/top', 'За всё время', 'Топ за всё время']];
    if (sec !== 'anime') items.push(['/kinopoisk', 'Кинопоиск', 'По рейтингу Кинопоиска']);
    const seg = el('span', 'kvl-seg kvs-sort'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Сортировка');
    for (const [sfx, t, tt] of items) { const a = el('a', sfx === cur ? 'on' : '', t); a.href = '/' + sec + sfx; a.title = tt; if (sfx === cur) a.setAttribute('aria-current', 'true'); seg.appendChild(a); }
    return seg;
  }

  // вкладки подраздела из #nav-sub (страницы или скачанного документа); без аккаунтных «Я смотрю», «Подписки», «Загрузить»
  function fillTabs(tabs, scope) {
    for (const t of tabs.querySelectorAll(':scope > a')) t.remove();
    const before = tabs.firstChild;
    for (const a of scope.querySelectorAll('#nav-sub a')) {
      if (a.querySelector('.pink') || /\/(user|upload)(\/|$)/.test(a.getAttribute('href') || '')) continue;
      const t = el('a', a.classList.contains('s') ? 'on' : ''); t.href = new URL(a.getAttribute('href'), location.href).href;
      t.textContent = sp(a.textContent);
      tabs.insertBefore(t, before);
    }
  }
  const sideHook = {};   // заполняет initSidebar: setSec(путь раздела), closePanel()
  // ссылка на страницу-список того же сайта: каталог раздела, сортировка, страницы, тег (/movie/tag/X ставит фильтр и редиректит на /movie)
  const LIST_RE = /^\/(movie|series|anime)(\/(top|kinopoisk|fresh|topfollow|discussions|tag\/[^\/]+))?\/?$/;
