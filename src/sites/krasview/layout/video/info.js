//! шапка, «Информация», похожие, рецензии
  const QUAL = /^(full ?hd|hd|uhd|4k|bdrip.*|web-?dl.*|webrip.*|hdtv.*|dvdrip|ts|camrip|hdrip|bd.*|.*\b1080p|.*\b720p|.*\b2160p)$/i;
  function ageOf(data) {
    const r = (data.rows.find((x) => x.l === 'Возрастной рейтинг') || {}).h;
    const t = r ? sp(importHtml(r).map((n) => n.textContent).join('')) : '';
    if (t) return t;
    const g = (data.tags || []).find((x) => /^\d+\+$/.test(x.t)); return g ? g.t : '';
  }
  function buildHead(box, data, ctx) {
    box.textContent = '';
    box.appendChild(el('h1', 'kvl-title', data.title || ctx.title));
    if (data.orig) box.appendChild(el('div', 'kvl-orig', data.orig));
    if (ctx.sub) box.appendChild(el('div', 'kvl-ep', ctx.sub));
    const chips = el('div', 'kvl-chips');
    const year = data.year || ((data.tags || []).find((x) => /^(19|20)\d\d$/.test(x.t)) || {}).t;
    if (year) { const a = el('a', 'kvl-chip', year); a.href = (ctx.sec || '/movie') + '/tag/' + year; chips.appendChild(a); }
    const seen = new Set();
    const qrow = (data.rows.find((x) => x.l === 'Качество') || {}).h;
    const ql = [].concat(qrow ? linksOf(qrow) : [], (data.tags || []).filter((x) => QUAL.test(x.t)));
    for (const q of ql) { const k = q.t.toLowerCase(); if (!q.t || seen.has(k)) continue; seen.add(k); const a = el('a', 'kvl-chip acc', q.t); if (q.h) a.href = q.h; chips.appendChild(a); }
    const age = ageOf(data); if (age) chips.appendChild(el('span', 'kvl-chip age', age));
    box.appendChild(chips); box.appendChild(el('div', 'kvl-hr'));
  }

  function buildInfo(box, data, ctx) {
    box.textContent = '';
    box.classList.toggle('kvl-loading', !!data.partial);
    box.dataset.imdb = data.imdb || '';   // его читает Плеер: ссылка на IMDb рисуется не всегда
    const wrap = el('div', 'kvl-wrap');
    const poster = el('div', 'kvl-poster');
    if (data.poster) {
      const a = el('a'); a.href = data.posterBig || data.poster; a.target = '_blank'; a.rel = 'noopener';
      const im = el('img', 'kvl-cover'); const kid0 = kpIdOf(data.kp); im.src = kpKnown(kid0, 'big') || posterOf(data.poster); im.alt = data.title || ''; im.decoding = 'async'; a.appendChild(im); poster.appendChild(a);
      im.addEventListener('error', () => { const f = posterOf(data.poster); if (kid0 && f && im.src !== f) { kpuDel(kid0, 'big'); im.src = f; } });
      if (kid0) kpPoster(im, kid0, 'big');
    }
    if (ctx.vote) poster.appendChild(ctx.vote);
    const stack = el('div', 'kvl-stack');
    if (ctx.download) { ctx.download.className = 'kvl-btn'; stack.appendChild(ctx.download); }
    if (ctx.chHref) { const a = el('a', 'kvl-btn'); a.href = ctx.chHref + '#kvl-stay'; a.appendChild(icon(ctx.series ? 'list' : 'film', 'kvl-i')); a.appendChild(D.createTextNode(ctx.series ? 'Все серии и сезоны' : 'Страница фильма')); stack.appendChild(a); }
    if (filmHost) { const a = el('a', 'kvl-btn'); a.href = location.href; a.target = '_top'; a.appendChild(icon('film', 'kvl-i')); a.appendChild(D.createTextNode('Открыть отдельно')); stack.appendChild(a); }   // фильм поверх каталога: адрес в строке
    if (stack.childNodes.length) poster.appendChild(stack);

    const main = el('div', 'kvl-main');
    const rowOf = (l) => (data.rows.find((r) => r.l === l) || {}).h || '';
    // вкладки: Сюжет / Кадры / Таймкоды
    const panes = [];
    const desc = el('p', 'kvl-desc' + (data.desc ? '' : ' none'), data.desc || 'Описание отсутствует');
    panes.push({ t: 'Сюжет', n: desc });
    if (data.frames && data.frames.length) {
      const fr = el('div', 'kvl-frames');
      for (const f of data.frames) { const a = el('a'); a.href = f.f || f.t; a.target = '_blank'; a.rel = 'noopener'; const im = el('img'); im.src = f.t; if (f.t2) im.srcset = f.t2; im.loading = 'lazy'; im.alt = ''; a.appendChild(im); fr.appendChild(a); }
      panes.push({ t: 'Кадры', n: fr });
    }
    if (ctx.timecodes) { const tb = el('div', 'kvl-tcbox'); tb.appendChild(ctx.timecodes); panes.push({ t: 'Таймкоды', n: tb }); }
    const nav = el('div', 'kvl-tabnav'); nav.setAttribute('role', 'tablist'); const pw = el('div', 'kvl-panes');
    const btns = panes.map((p, i) => {
      const b = el('button', i ? '' : 'on', p.t); b.type = 'button'; b.setAttribute('role', 'tab');
      const pane = el('div', 'kvl-pane'); pane.appendChild(p.n); pane.hidden = !!i; pw.appendChild(pane); p.pane = pane;
      b.addEventListener('click', () => { panes.forEach((q, j) => { q.pane.hidden = j !== i; btns[j].classList.toggle('on', j === i); }); });
      nav.appendChild(b); return b;
    });
    main.appendChild(nav); main.appendChild(pw);
    main.appendChild(el('div', 'kvl-hr2'));
    main.appendChild(el('p', 'kvl-lead', 'Информация'));

    // таблица «Информация»
    const dl = el('dl', 'kvl-dl');
    const row = (label, node) => { if (!node) return; const d = el('div'); d.appendChild(el('dt', '', label)); const dd = el('dd'); if (typeof node === 'string') dd.textContent = node; else dd.appendChild(node); d.appendChild(dd); dl.appendChild(d); };
    const rowNodes = (label) => {
      const h = rowOf(label); if (!h) return null;
      const ls2 = linksOf(h);
      const w = el('span');
      if (ls2.length) { ls2.forEach((c, i) => { if (i) w.appendChild(D.createTextNode(', ')); const a = el('a', '', c.t); a.href = c.h; w.appendChild(a); }); return w; }
      const nodes = importHtml(h); if (!nodes.length || !sp(nodes.map((n) => n.textContent).join(''))) return null;
      for (const n of nodes) w.appendChild(n); return w;
    };
    if (data.kp && data.kp.h) {
      const w = el('span', 'kvl-krs');
      const a = el('a'); a.href = data.kp.h; a.target = '_blank'; a.rel = 'noopener'; a.title = data.kp.t || 'Кинопоиск';
      if (data.kp.i) { const im = el('img', 'kvl-kp'); im.src = data.kp.i; im.alt = 'Кинопоиск'; a.appendChild(im); } else a.textContent = 'Кинопоиск';
      w.appendChild(a);
      const kid = kpIdOf(data.kp);
      if (kid) kpLoad(kid).then((r) => {   // число вместо картинки 88x31: чипы «Кинопоиск 8.87» и «IMDb 8.5»
        if (!r) return; w.textContent = '';
        const chip = (name, v, votes, href, cls) => {
          const c = el(href ? 'a' : 'span', 'kvl-chip' + (cls ? ' ' + cls : '')); if (href) { c.href = href; c.target = '_blank'; c.rel = 'noopener'; }
          c.appendChild(name === 'IMDb' ? mkImdb() : mkKp()); c.appendChild(el('b', '', v)); c.appendChild(el('small', '', nfmt(votes))); c.title = name + ' ' + v + ' (' + nfmt(votes) + ' оценок)'; return c;
        };
        const imdbHref = data.imdb || /*@addr ext.imdbFind*/ + encodeURIComponent(((data.orig || data.title || '') + ' ' + (data.year || '')).trim()) + '&s=tt';
        if (r.k) w.appendChild(chip('Кинопоиск', r.k.toFixed(2), r.kv, /*@addr ext.kpFilm*/ + kid + '/'));
        if (r.i) w.appendChild(chip('IMDb', r.i.toFixed(1), r.iv, imdbHref));
      });
      row('Рейтинг', w);
    }
    if (data.followers) row('Подписчики', data.followers);
    if (ctx.viewTotal) { const w = el('span'); w.appendChild(ctx.viewTotal); if (ctx.viewToday) { w.appendChild(D.createTextNode(' \u00b7 ')); w.appendChild(el('span', 'kvl-sm', 'сегодня ')); ctx.viewToday.style.display = 'inline'; w.appendChild(ctx.viewToday); } row('Просмотры', w); }
    const year = data.year || ((data.tags || []).find((x) => /^(19|20)\d\d$/.test(x.t)) || {}).t; if (year) row('Год выхода', year);
    row('Страна', rowNodes('Страна'));
    if (!data.partial) {
      const known = new Set(); for (const l of ['Год', 'Страна', 'Производство', 'Качество', 'Возрастной рейтинг', 'Режиссёр', 'Актер']) for (const x of linksOf(rowOf(l))) known.add(x.t.toLowerCase());
      const genres = (data.tags || []).filter((t) => t.t && !known.has(t.t.toLowerCase()) && !QUAL.test(t.t) && !/^((19|20)\d\d|\d+\+)$/.test(t.t));
      if (genres.length) { const w = el('span'); genres.forEach((g, i) => { if (i) w.appendChild(D.createTextNode(', ')); const a = el('a', '', g.t); a.href = g.h; w.appendChild(a); }); row('Жанр', w); }
    }
    row('Режиссёр', rowNodes('Режиссёр')); row('В ролях', rowNodes('Актер') || rowNodes('Актёр'));
    const dur = fmtDur(((data.videos || []).find((v) => v.id === ctx.vid) || {}).dur || ctx.dur); if (dur) row('Длительность', dur);
    const age = ageOf(data); if (age) row('Возраст', age);
    row('Качество', rowNodes('Качество'));
    const SKIP = /^(Год|Страна|Качество|Возрастной рейтинг|Режиссёр|Актер|Актёр)$/;
    for (const r of data.rows) { if (SKIP.test(r.l)) continue; row(r.l, rowNodes(r.l)); }
    if (data.created) row('Добавлено', data.created);
    if (ctx.uploader) row('Загрузил', ctx.uploader);
    if (ctx.share) { const w = el('div'); w.appendChild(ctx.share); if (ctx.shareLinks) w.appendChild(ctx.shareLinks); row('Поделиться', w); }
    main.appendChild(dl);
    wrap.appendChild(poster); wrap.appendChild(main); box.appendChild(wrap);
  }

  function section(id, title, count) {
    const s = el('section', 'kvl-sec'); s.id = id;
    const h = el('h2', 'kvl-h', title); if (count) h.appendChild(el('small', '', String(count)));
    s.appendChild(h); return s;
  }
  // горизонтальная лента карточек со стрелками (kp-strip)
  function strip(items) {
    const box = el('div', 'kvl-strip'); const tr = el('div', 'kvl-strip-track');
    for (const c of items) tr.appendChild(cardEl(c));
    const mk = (cls, name) => { const b = el('button', 'kvl-strip-arrow ' + cls); b.type = 'button'; b.setAttribute('aria-label', cls === 'prev' ? 'Назад' : 'Вперёд'); b.appendChild(icon(name, 'kvl-i')); return b; };
    const pv = mk('prev', 'chevL'), nx = mk('next', 'chevR');
    const upd = () => {
      const over = tr.scrollWidth > tr.clientWidth + 4; box.classList.toggle('has-overflow', over);
      pv.disabled = tr.scrollLeft < 4; nx.disabled = tr.scrollLeft + tr.clientWidth > tr.scrollWidth - 4;
    };
    pv.addEventListener('click', () => tr.scrollBy({ left: -tr.clientWidth * 0.85, behavior: 'smooth' }));
    nx.addEventListener('click', () => tr.scrollBy({ left: tr.clientWidth * 0.85, behavior: 'smooth' }));
    tr.addEventListener('scroll', upd, { passive: true });
    window.addEventListener('resize', upd);
    box.appendChild(pv); box.appendChild(tr); box.appendChild(nx);
    setTimeout(upd, 50); setTimeout(upd, 800);
    return box;
  }
  function putSimilar(box, items) {
    box.textContent = ''; box.hidden = !items.length; if (!items.length) return;
    box.appendChild(el('h2', 'kvl-h', 'Вас также могут заинтересовать'));
    box.appendChild(strip(items));
    try { watchCardData(); } catch (e) { /* ignore */ }
  }
  function putReviews(box, list) {
    box.textContent = ''; box.hidden = !list.length; if (!list.length) return;
    const h = el('h2', 'kvl-h', 'Рецензии'); h.appendChild(el('small', '', String(list.length))); box.appendChild(h);
    const g = el('div', 'kvl-rvs');
    for (const r of list) {
      const c = el('article', 'kvl-rv'); const hd = el('div', 'kvl-rv-h');
      if (r.avatar) { const im = el('img'); im.src = r.avatar; im.alt = ''; im.loading = 'lazy'; hd.appendChild(im); }
      const who = el('div', 'kvl-rv-who'); const a = el('a'); a.href = r.href || '#';
      if (r.vip) a.appendChild(el('span', 'gold', '\u2605')); a.appendChild(D.createTextNode(r.name)); who.appendChild(a); if (r.date) who.appendChild(el('small', '', r.date)); hd.appendChild(who);
      if (r.rate) { const k = r.rate[0] / (r.rate[1] || 5); hd.appendChild(el('span', 'kvl-rv-rate' + (k < 0.5 ? ' low' : k < 0.8 ? ' mid' : ''), r.rate[0] + ' из ' + r.rate[1])); }
      c.appendChild(hd);
      if (r.title) c.appendChild(el('div', 'kvl-rv-t', r.title));
      const x = el('div', 'kvl-rv-x', r.text); c.appendChild(x);
      if (r.text.length > 520) { x.classList.add('clamp'); const b = el('button', 'kvl-rv-more', 'Читать полностью'); b.type = 'button'; b.addEventListener('click', () => { const open = x.classList.toggle('clamp'); b.textContent = open ? 'Читать полностью' : 'Свернуть'; }); c.appendChild(b); }
      const f = el('div', 'kvl-rv-f');
      if (r.comments) { const cm = el('a', '', r.comments); if (r.commentsHref) cm.href = r.commentsHref; f.appendChild(cm); }
      if (r.rating) f.appendChild(el('span', /^-/.test(r.rating) ? 'm' : 'p', r.rating));
      if (f.childNodes.length) c.appendChild(f);
      g.appendChild(c);
    }
    box.appendChild(g);
  }
