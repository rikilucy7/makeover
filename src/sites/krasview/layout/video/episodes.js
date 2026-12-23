//! сезоны и серии, оценка, подсказки у тегов
  // ---------- серии ----------
  const epOf = (a) => {
    const t = a.getAttribute('title') || '';
    const m = /(\d+)\s*сезон,?\s*(\d+(?:-\d+)?)\s*сери[яи]\s*(?:["«\u201c](.*?)["»\u201d])?\s*$/i.exec(t);
    return m ? { n: m[2] + ' серия', name: m[3] || '' } : { n: sp(t.replace(/^.*? - /, '')), name: '' };
  };
  const epItems = (d) => [...d.querySelectorAll('ul.video-gallery li')].map((li) => {
    const a = li.querySelector('a[itemprop="url"]'); if (!a) return null;
    const im = li.querySelector('img'); const e = epOf(a); const href = a.getAttribute('href');
    return { id: ((/\/video\/(\d+)/.exec(href)) || [])[1] || '', href, k: epKey(a), n: e.n, name: e.name, dur: sp((li.querySelector('.ic') || {}).textContent), t: im ? im.getAttribute('src') : '', t2: im ? im.getAttribute('srcset') || '' : '' };
  }).filter(Boolean);
  async function fetchSeason(chHref, cat) {
    const key = 's:' + chHref + '|' + cat.h; const c = ls.fresh(key, 6 * 3600e3); if (c) return c;
    const base = new URL(cat.h, chHref).href; let d = parseDoc(await fetchText(base)); let items = epItems(d);
    const pages = [...d.querySelectorAll('#thread-navchannel a, .pager a')].map((a) => +((/[?&]page=(\d+)/.exec(a.getAttribute('href') || '') || [])[1])).filter(Boolean);
    for (let p = 2; p <= Math.min(Math.max(1, ...pages), 5); p++) { const u = new URL(base); u.searchParams.set('page', String(p)); items = items.concat(epItems(parseDoc(await fetchText(u.href)))); }
    items.sort((x, y) => x.k[0] - y.k[0] || x.k[1] - y.k[1]);
    ls.set(key, items); return items;
  }
  function putEpisodes(box, data, ctx) {
    const cats = (data.cats || []).filter((c) => !/^Все$/i.test(c.t));
    if (!cats.length || !ctx.series) { box.hidden = true; return; }
    box.hidden = false; box.textContent = '';
    box.appendChild(el('h2', 'kvl-h', 'Серии'));
    const tabs = el('div', 'kvl-tabnav'); const row = el('div', 'kvl-eps-row');
    box.appendChild(tabs); box.appendChild(row);
    let cur = cats.find((c) => ctx.season && new RegExp('^Сезон\\s*' + ctx.season + '$', 'i').test(c.t)) || cats.find((c) => /^Сезон/i.test(c.t)) || cats[0];
    const btns = new Map(); let token = 0;
    const show = async (cat) => {
      const my = ++token; for (const [c, b] of btns) b.classList.toggle('on', c === cat);
      row.textContent = ''; row.appendChild(el('div', 'kvl-note', 'Загрузка…'));
      let items; try { items = await fetchSeason(ctx.chHref, cat); } catch (e) { if (my === token) { row.textContent = ''; row.appendChild(el('div', 'kvl-note', 'Не удалось загрузить список серий')); } return; }
      if (my !== token) return; row.textContent = '';
      let curEl = null;
      for (const it of items) {
        const a = el('a', 'kvl-ep' + (it.id === ctx.vid ? ' cur' : '')); a.href = it.href;
        const t = el('span', 'kvl-et'); if (it.t) { const im = el('img'); im.src = it.t; if (it.t2) im.srcset = it.t2; im.loading = 'lazy'; im.alt = ''; t.appendChild(im); }
        if (it.dur) t.appendChild(el('span', 'kvl-dur', it.dur)); a.appendChild(t);
        const m = el('span', 'kvl-em'); m.appendChild(el('span', 'kvl-en', it.n)); if (it.name) m.appendChild(el('span', 'kvl-es', it.name)); a.appendChild(m);
        row.appendChild(a); if (it.id === ctx.vid) curEl = a;
      }
      if (curEl) row.scrollLeft = Math.max(0, curEl.offsetLeft - row.offsetLeft - 8);
    };
    for (const c of cats) { const b = el('button', '', c.t); b.type = 'button'; b.addEventListener('click', () => show(c)); tabs.appendChild(b); btns.set(c, b); }
    show(cur);
  }

  function makeVote(counters) {
    const w = counters && counters.querySelector('.object-rating'); if (!w) return null;
    const up = w.querySelector('img.rating-up'), dn = w.querySelector('img.rating-down');
    const vals = w.querySelectorAll('.rating-val');   // [не нравится, нравится]
    const box = el('div', 'kvl-vote');
    const mk = (cls, name, img) => {
      const b = el('button', 'kvl-btn ' + cls); b.type = 'button'; b.appendChild(icon(name, 'kvl-i')); const n = el('span'); b.appendChild(n);
      b.addEventListener('click', () => { if (img) img.click(); setTimeout(sync, 700); setTimeout(sync, 2000); });
      return { b, n, img };
    };
    const U = mk('up', 'thumbUp', up), N = mk('dn', 'thumbDown', dn);
    const sync = () => {
      const v = w.querySelectorAll('.rating-val'); U.n.textContent = v[1] ? v[1].textContent : ''; N.n.textContent = v[0] ? v[0].textContent : '';
      const net = w.querySelector('span.p, span.m'); const t = net ? 'Итог: ' + net.textContent : '';
      U.b.title = 'Мне нравится' + (t ? ' (' + t + ')' : ''); N.b.title = 'Мне не нравится';
      U.b.classList.toggle('off', !!(up && up.classList.contains('inactive'))); N.b.classList.toggle('off', !!(dn && dn.classList.contains('inactive')));
    };
    sync(); try { new MutationObserver(sync).observe(w, { childList: true, subtree: true, characterData: true, attributes: true }); } catch (e) { /* ignore */ }
    box.appendChild(U.b); box.appendChild(N.b);
    void vals; return box;
  }

  // теги страницы фильма ведут в каталог раздела с этим тегом (сервер ставит фильтр и редиректит), каталог показывает полосу фильтра
  function tagHints(box, ctx) {
    const what = ctx.sec === '/series' ? 'сериалы' : ctx.sec === '/anime' ? 'аниме' : 'фильмы';
    for (const a of box.querySelectorAll('a[href*="/tag/"]')) {
      if (!/\/(movie|series|anime)\/tag\//.test(a.getAttribute('href') || '')) continue;
      a.title = (what === 'аниме' ? 'Показать всё аниме' : 'Показать все ' + what) + ' с тегом «' + sp(a.textContent) + '»';
    }
  }
