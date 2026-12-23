//! разбор страницы канала и страницы видео, карточка постера
  const el = (tag, cls, text) => { const e = D.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const sp = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const nlText = (n) => { const c = n.cloneNode(true); for (const b of c.querySelectorAll('br')) b.replaceWith('\n'); return c.textContent.replace(/[ \t\u00a0]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); };
  function importHtml(html) {   // кусок HTML самого сайта (из его страницы канала): через DOMParser, без скриптов и microdata
    const d = parseDoc('<body>' + html + '</body>');
    for (const n of d.querySelectorAll('script, iframe, style')) n.remove();
    for (const n of d.querySelectorAll('[itemprop],[itemscope],[itemtype]')) { n.removeAttribute('itemprop'); n.removeAttribute('itemscope'); n.removeAttribute('itemtype'); }
    return [...d.body.childNodes].map((n) => D.importNode(n, true));
  }
  const NON_GENRE = /^(\d{4}|\d+\+|full ?hd|hd|uhd|4k|bdrip|web-?dl\w*|webrip|hdtv\w*|dvdrip|ts|camrip|hdrip|bd\w*|netflix|.*\b1080p|.*\b720p)$/i;
  const fmtDur = (d) => {
    if (!d) return ''; const p = d.split(':').map(Number); if (!p.length || p.some(isNaN)) return '';
    let h = 0, m = 0; if (p.length === 3) { h = p[0]; m = p[1] + (p[2] >= 30 ? 1 : 0); } else if (p.length === 2) { m = p[0] + (p[1] >= 30 ? 1 : 0); }
    if (m === 60) { h++; m = 0; }
    if (!h && !m) return '<1 мин'; return (h ? h + ' ч ' : '') + (m ? m + ' мин' : '');
  };

  // компактные числа на плашках постера: <1000 как есть, тысячи округлённо «2K», от миллиона «1,2M»; полное число идёт в title
  const cnumParse = (s) => { const m = /^([+\-\u2212]?)\s*(\d[\d\s\u00a0]*)$/.exec(String(s == null ? '' : s).trim()); return m ? { sg: m[1] === '\u2212' ? '-' : m[1], n: parseInt(m[2].replace(/[\s\u00a0]/g, ''), 10) } : null; };
  const cnum = (s) => {
    const r = cnumParse(s); if (!r) return String(s == null ? '' : s);
    if (r.n < 1000) return r.sg + r.n;
    if (r.n < 999500) return r.sg + Math.round(r.n / 1000) + 'K';
    return r.sg + (r.n / 1e6).toFixed(1).replace('.', ',').replace(/,0$/, '') + 'M';
  };
  const cfull = (s) => { const r = cnumParse(s); return r ? r.sg + r.n.toLocaleString('ru-RU') : String(s == null ? '' : s); };
  // значок «Мне нравится / не нравится» (bootstrap-icons hand-thumbs-up-fill, MIT); «не нравится» — тот же путь, перевёрнутый
  function thumbFill(down) {
    const s = D.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('class', 'kvl-kw'); s.setAttribute('aria-hidden', 'true');
    const p = D.createElementNS(SVGNS, 'path');
    p.setAttribute('d', 'M6.956 1.745C7.021.81 7.908.087 8.864.325l.261.066c.463.116.874.456 1.012.965.22.816.533 2.511.062 4.51a10 10 0 0 1 .443-.051c.713-.065 1.669-.072 2.516.21.518.173.994.681 1.2 1.273.184.532.16 1.162-.234 1.733q.086.18.138.363c.077.27.113.567.113.856s-.036.586-.113.856c-.039.135-.09.273-.16.404.169.387.107.819-.003 1.148a3.2 3.2 0 0 1-.488.901c.054.152.076.312.076.465 0 .305-.089.625-.253.912C13.1 15.522 12.437 16 11.5 16H8c-.605 0-1.07-.081-1.466-.218a4.8 4.8 0 0 1-.97-.484l-.048-.03c-.504-.307-.999-.609-2.068-.722C2.682 14.464 2 13.846 2 13V9c0-.85.685-1.432 1.357-1.615.849-.232 1.574-.787 2.132-1.41.56-.627.914-1.28 1.039-1.639.199-.575.356-1.539.428-2.59z');
    if (down) p.setAttribute('transform', 'translate(0 16) scale(1 -1)');
    s.appendChild(p); return s;
  }
  const mkKp = () => el('i', 'kvl-mk kvl-mk-kp');
  const mkImdb = () => el('i', 'kvl-mk kvl-mk-imdb', 'IMDb');
  // порядок плашек как на Kinopub: оценка Krasview, Кинопоиск, IMDb, затем просмотры и комментарии
  function orderPills(rt) {
    const rank = (e) => (e.classList.contains('kvl-rate') ? 0 : e.classList.contains('kvl-pk') ? 1 : e.classList.contains('kvl-pi') ? 2 : e.classList.contains('kvl-eyep') ? 3 : 4);
    for (const e of [...rt.children].sort((x, y) => rank(x) - rank(y))) rt.appendChild(e);
  }

  // карточка постера (одна на «похожие», каталоги и результаты): 2:3, название в 2 строки, мелкая строка, плашка оценки
  function cardEl(c) {
    const a = el('a', 'kvl-card'); a.href = c.href; if (c.title) a.title = c.title;
    const p = el('span', 'kvl-cp');
    if (c.img) { const im = el('img'); im.src = posterOf(c.img); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; p.appendChild(im); }
    const rt = el('span', 'kvl-rt');
    if (c.rate) { const r = el('span', 'kvl-pill kvl-rp kvl-rate ' + c.rate.c); r.title = 'Рейтинг Krasview: ' + cfull(c.rate.t); r.appendChild(thumbFill(c.rate.c === 'm')); r.appendChild(D.createTextNode(cnum(c.rate.t))); rt.appendChild(r); }
    if (c.views) { const vs = c.views.replace(/\u00a0/g, ' ').trim(); const vt = /^\d[\d ]*$/.test(vs) ? vs : vs.split(/\s+/)[0]; const v = el('span', 'kvl-pill kvl-rp kvl-eyep'); v.title = 'Просмотров: ' + cfull(vt); v.appendChild(icon('eye', 'kvl-i')); v.appendChild(D.createTextNode(cnum(vt))); rt.appendChild(v); }
    p.appendChild(rt);   // контейнер плашек нужен всегда: на вкладках без оценки и просмотров в карточке плашки приходят позже со страницы канала
    a.appendChild(p);
    let ttl = c.title || '', yr = '';
    if (c.sy) { const ym = /^(.*?)\s+((?:19|20)\d\d)$/.exec(ttl); if (ym) { ttl = ym[1]; yr = ym[2]; } }   // выдача поиска: год приписан к названию, показываем отдельно
    const parts = ttl.split(' / ');
    const m = el('span', 'kvl-cm'); m.appendChild(el('span', 'kvl-cn', parts[0].trim()));
    const sub = parts.slice(1).join(' / ').trim().replace(/\s+/g, ' '); const sub2 = [sub, yr].filter(Boolean).join(' \u00b7 '); if (sub2) m.appendChild(el('span', 'kvl-cs', sub2));
    a.appendChild(m);
    return a;
  }
  function parseCards(list) {
    if (!list) return [];
    return [...list.querySelectorAll('li > a')].map((a) => {
      const im = a.querySelector('img'); const r = a.querySelector('span > span'); let rate = null;
      if (r && /^(p|m)$/.test(r.className)) rate = { t: sp(r.textContent).replace('\u2212', '-'), c: r.className };
      const eye = a.querySelector('.i-eye'); let views = '';
      if (eye && eye.parentNode) views = sp(eye.parentNode.textContent);
      return { href: a.getAttribute('href'), title: a.getAttribute('title') || (im && im.alt) || '', img: im ? im.getAttribute('src') : '', img2: im ? im.getAttribute('srcset') || '' : '', rate, views };
    }).filter((c) => c.href);
  }
  function parseReviews(doc) {
    return [...doc.querySelectorAll('#review > li.review')].map((li) => {
      const a = li.querySelector('.info > a'); const av = li.querySelector('.avatar img');
      const rt = sp((li.querySelector('.rate') || {}).textContent); const rm = /(\d+)\s*из\s*(\d+)/.exec(rt);
      const pc = li.querySelector('.post_count a'); const rg = li.querySelector('.rating .p, .rating .m');
      return {
        name: a ? sp(a.textContent.replace('\u2605', '')) : '', href: a ? a.getAttribute('href') : '', vip: !!(a && a.querySelector('.gold')),
        avatar: av ? av.getAttribute('src') : '', date: sp((li.querySelector('.info small') || {}).textContent),
        title: sp((li.querySelector('.title') || {}).textContent), text: li.querySelector('.text') ? nlText(li.querySelector('.text')) : '',
        rate: rm ? [+rm[1], +rm[2]] : null, comments: pc ? sp(pc.textContent) : '', commentsHref: pc ? pc.getAttribute('href') : '',
        rating: rg ? sp(rg.textContent).replace('\u2212', '-') : '',
      };
    });
  }

  // данные страницы канала → компактный объект (его же кладём в кэш)
  function parseChannel(doc) {
    const h1 = doc.querySelector('#content-table h1') || doc.querySelector('h1[itemprop="name"]');
    const nameRaw = h1 ? sp(h1.textContent) : '';
    let year = ''; let nm = nameRaw; const ym = /^(.*?)\s+((?:19|20)\d{2})$/.exec(nameRaw); if (ym) { nm = ym[1]; year = ym[2]; }
    const parts = nm.split(' / '); const title = parts[0].trim(); const orig = parts.slice(1).join(' / ').trim();
    const av = doc.getElementById('avatar'); const big = av && av.closest('a');
    const o = { title, orig, year, poster: av ? av.getAttribute('src') : '', posterBig: big ? big.getAttribute('href') : '', rows: [], desc: '', tags: [], kp: null, followers: '', created: '',
      similar: [], reviews: [], cats: [], videos: [], frames: [] };
    const side = [...doc.querySelectorAll('.block-side')].find((n) => n.querySelector('b')) || null;
    if (side) {
      let label = '', buf = [];
      const flush = () => {
        if (label && buf.length) {
          const tmp = D.createElement('div'); for (const n of buf) tmp.appendChild(n.cloneNode(true));
          const html = tmp.innerHTML.replace(/^\s*:\s*/, '').trim(); if (html) o.rows.push({ l: label.replace(/:$/, ''), h: html });
        }
        label = ''; buf = [];
      };
      for (const n of [...side.childNodes]) {
        if (n.nodeType === 1 && n.classList.contains('hr2')) { flush(); break; }
        if (n.nodeType === 1 && n.tagName === 'BR') { flush(); continue; }
        if (n.nodeType === 1 && n.tagName === 'B' && !label) { label = n.textContent.trim(); continue; }
        if (label) buf.push(n);
      }
      flush();
      const d = side.querySelector('[itemprop="description"]'); if (d) o.desc = d.textContent.trim();
      const g = side.querySelector('span.gray');
      if (g) {
        o.tags = [...g.querySelectorAll('a')].map((a) => ({ t: a.textContent.trim(), h: a.getAttribute('href') }));
        const cm = /Дата создания:\s*([^\n]+?)(?:Теги|$)/i.exec(g.textContent.replace(/\s+/g, ' ')); if (cm) o.created = cm[1].trim();
      }
    }
    const kpa = doc.querySelector('#info a[href*="kinopoisk"]');
    if (kpa) { const im = kpa.querySelector('img'); o.kp = { h: kpa.getAttribute('href'), i: im ? im.getAttribute('src') : '', t: kpa.getAttribute('title') || '' }; }
    const ia = doc.querySelector('#info a[href*="imdb.com/title"]'); o.imdb = ia ? (ia.getAttribute('href') || '').replace(/\?.*$/, '') : '';
    if (!o.imdb) { const ip = doc.querySelector('.imdbRatingPlugin[data-title]'); const tt = ip && /^tt\d+$/.test(ip.getAttribute('data-title') || '') ? ip.getAttribute('data-title') : ''; if (tt) o.imdb = 'https://www.imdb.com/title/' + tt + '/'; }
    const fl = doc.getElementById('count-follower'); if (fl) o.followers = fl.textContent.trim();
    o.similar = parseCards(doc.getElementById('similar'));
    o.reviews = parseReviews(doc);
    o.cats = [...doc.querySelectorAll('#channel-category-line li a')].map((a) => ({ t: sp(a.textContent), h: a.getAttribute('href') }));
    o.videos = [...doc.querySelectorAll('ul.video-gallery:not(.carusel) li[id^="v-"]')].slice(0, 12).map((li) => ({ id: li.id.slice(2), dur: sp((li.querySelector('.ic') || {}).textContent) }));
    o.frames = [...doc.querySelectorAll('ul.video-gallery.carusel li')].map((li) => { const a = li.querySelector('a'); const im = li.querySelector('img'); return im ? { t: im.getAttribute('src'), t2: im.getAttribute('srcset') || '', f: a ? a.getAttribute('href') : '' } : null; }).filter(Boolean);
    return o;
  }

  function pageData(doc) {   // то, что есть на самой странице видео: сразу, без сети
    const o = { title: '', orig: '', year: '', poster: '', posterBig: '', rows: [], desc: '', tags: [], kp: null, followers: '', created: '', similar: [], reviews: [], cats: [], videos: [], frames: [], partial: true };
    const a = doc.querySelector('.block-title.video h1 a'); const nm = a ? sp(a.textContent) : '';
    const parts = nm.split(' / '); o.title = (parts[0] || '').trim(); o.orig = parts.slice(1).join(' / ').trim();
    const im = doc.querySelector('.block-title.video img.channel');
    if (im) o.poster = (im.getAttribute('src') || '').replace(/_48(\.\w+)$/, '$1');
    const d = doc.querySelector('#video-side .breakword-250'); if (d) o.desc = d.textContent.trim();
    o.tags = [...doc.querySelectorAll('#video-side a[href^="/video/tags/"]')].map((x) => ({ t: x.textContent.trim(), h: x.getAttribute('href') }));
    return o;
  }

  const linksOf = (h) => importHtml(h).filter((n) => n.tagName === 'A').map((n) => ({ t: sp(n.textContent), h: n.getAttribute('href') }));
