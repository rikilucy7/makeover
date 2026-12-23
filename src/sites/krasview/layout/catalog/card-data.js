//! что пишут на карточках: качество, экранка, удалённое
  // ----- плашки на карточках каталога: данные берём со страницы канала (7-12 КБ gzip), по мере появления карточки в окне -----
  const BAD = /(^|[^a-zа-я0-9])(cam-?rip|hd-?cam|cam|ts|hd-?ts|tc|hd-?tc|telesync|telecine|screener|dvdscr|scr|workprint)([^a-zа-я0-9]|$)|экранк|камрип|телесинк/i;
  const TTL_CD = 12 * 3600e3, CD_PAR = 3;
  const durSec = (t) => { const p = (t || '').split(':').map(Number); if (!p.length || p.length > 3 || p.some(isNaN)) return 0; return p.reduce((a, x) => a * 60 + x, 0); };
  const hm = (sec) => { const m = Math.round(sec / 60); return Math.floor(m / 60) + 'ч:' + String(m % 60).padStart(2, '0') + 'м'; };
  const pad2 = (n) => String(n).padStart(2, '0');
  function parseCardData(doc) {
    const series = !!doc.getElementById('channel-category-line');
    const lis = [...doc.querySelectorAll('ul.video-gallery:not(.carusel) li')];
    const li = lis.find((x) => { const a = x.querySelector('a[itemprop="url"]'); return a && !TRAILER.test(labelOf(a)); }) || lis[0] || null;
    const o = { series, dur: 0, v: '', c: '', h: '', q: '', bad: false, vid: '', rm: removedDoc(doc) };
    let vt = '';
    if (li) {
      const a = li.querySelector('a[itemprop="url"]'); vt = a ? (a.getAttribute('title') || '') : '';
      if (a && !series) o.vid = a.getAttribute('href') || '';
      if (!series) o.dur = durSec(sp((li.querySelector('.ic') || {}).textContent));
      const small = li.querySelector('.text small');
      if (small) for (const i of small.querySelectorAll('i')) {
        const m = /i-(videocam|comment|heart)/.exec(i.className); if (!m) continue;
        let t = ''; for (let n = i.nextSibling; n && !(n.nodeType === 1 && n.tagName === 'I'); n = n.nextSibling) t += n.textContent;
        t = sp(t).replace(/\u2212/g, '-');
        if (m[1] === 'videocam') o.v = t; else if (m[1] === 'comment') o.c = t; else o.h = t;
      }
    }
    const chips = [];
    for (const b of doc.querySelectorAll('.block-side b')) {
      if (!/Качество/.test(b.textContent)) continue;
      let t = ''; for (let n = b.nextSibling; n && n.nodeName !== 'BR'; n = n.nextSibling) t += n.textContent;
      for (const x of t.replace(/^\s*:/, '').split(/[,;]/)) { const v = sp(x); if (v) chips.push(v); }
    }
    o.bad = chips.some((c) => BAD.test(c)) || BAD.test(vt);
    o.q = (chips.find((c) => !BAD.test(c) && QUAL.test(c)) || chips.find((c) => !BAD.test(c)) || '').slice(0, 14);
    o.raw = chips.join(', ');
    const ka = doc.querySelector('#info a[href*="kinopoisk"]'); const kim = ka && ka.querySelector('img');
    o.kp = (/rating\.kinopoisk\.ru\/(\d+)/.exec((kim && kim.getAttribute('src')) || '') || /kinopoisk\.ru\/(?:[\w-]+\/)*(\d+)/.exec((ka && ka.getAttribute('href')) || '') || [])[1] || '';
    return o;
  }
