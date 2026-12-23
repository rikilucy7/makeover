//! сборка страницы видео, без мелькания родного плеера
  function initVideoLayout() {
    const cont = D.getElementById('video-container');
    if (!cont) return;
    const wrap = cont.parentNode;
    const side = D.getElementById('video-side');
    // что берём из родных блоков (они скрыты CSS)
    let download = null, timecodes = null, uploader = null;
    const counters = D.getElementById('video-counters');
    if (side) {
      const dl = side.querySelector(':scope > a.button-i'); if (dl) { download = dl; }
      const tcul = side.querySelector('ul.user-video-side'); const tcb = tcul && tcul.closest('.block-side');
      if (tcb) { const h = tcb.querySelector('h2'); if (h) h.remove(); timecodes = tcb; }
      const up = side.querySelector('table.list td.info > a'); if (up) { uploader = el('a', '', up.textContent.replace(/^[\s\u2605]+/, '').trim()); uploader.href = up.getAttribute('href'); }
    }
    let share = null, shareLinks = null, viewTotal = null, viewToday = null;
    if (counters) {
      viewTotal = counters.querySelector('#count-view'); viewToday = counters.querySelector('#count-view-today');
      const sc = [...counters.querySelectorAll(':scope > .counter')].find((c) => /Поделиться/.test(c.textContent));
      if (sc) { share = sc.querySelector(':scope > div'); if (share) share.classList.add('kvl-share'); }
      shareLinks = counters.querySelector('#video-links');
    }
    const chA = [...D.querySelectorAll('.block-title.video a[href]')].find((a) => /^\/(movie|series|anime)\//.test(a.getAttribute('href')));
    const chCi = chA ? chInfo(chA.getAttribute('href')) : null;
    const h1 = D.querySelector('.block-title.video h1');
    const sm = h1 && /(\d+)\s*сезон/i.exec(h1.textContent);
    let sub = '';
    if (h1) { const c = h1.cloneNode(true); for (const n of c.querySelectorAll('a, span')) n.remove(); sub = sp(c.textContent).replace(/^[\u2014\-\s]+/, ''); if (/^Фильм$/i.test(sub)) sub = ''; }
    const ctx = { title: (chA && chA.textContent.trim()) || '', chHref: chCi ? chCi.href : '', series: !!(chCi && /^\/(series|anime)\//.test(chCi.path)) || !!sm, season: sm ? +sm[1] : 0, vid: vidId(), download, timecodes, uploader, counters, share, shareLinks, viewTotal, viewToday, sub, vote: makeVote(counters) };
    if (chCi && !ctx.chHref.startsWith(location.origin)) ctx.chHref = location.origin + chCi.path;
    ctx.sec = chCi ? secOf(chCi.path) : '';

    const head = el('header'); head.id = 'kvl-head';
    const info = el('section', 'kvl-sec'); info.id = 'kvl-info';
    const eps = el('section', 'kvl-sec'); eps.id = 'kvl-eps'; eps.hidden = true;
    const sim = el('section', 'kvl-sec'); sim.id = 'kvl-similar'; sim.hidden = true;
    const rev = el('section', 'kvl-sec'); rev.id = 'kvl-reviews'; rev.hidden = true;
    wrap.insertBefore(head, cont);
    const ref = side && side.parentNode === wrap ? side : cont.nextSibling;
    for (const n of [eps, info, sim, rev]) wrap.insertBefore(n, ref);

    const fill = (data) => { buildHead(head, data, ctx); buildInfo(info, data, ctx); tagHints(head, ctx); tagHints(info, ctx); putEpisodes(eps, data, ctx); putSimilar(sim, data.similar || []); putReviews(rev, data.reviews || []); };
    const key = chCi ? 'i2:' + chCi.key : '';
    const cached = key ? ls.fresh(key, TTL_INFO) : null;
    if (cached) { fill(cached); return; }
    const pd = pageData(D); buildHead(head, pd, ctx); buildInfo(info, pd, ctx); tagHints(head, ctx); tagHints(info, ctx);
    if (!chCi) return;
    fetchText(chCi.href).then((t) => {
      const data = parseChannel(parseDoc(t));
      if (!data.title && !data.rows.length && !data.desc) return;
      ls.set(key, data); pruneInfo();
      fill(data);
    }).catch(() => { /* остаётся то, что есть на странице видео */ });
  }
  function pruneInfo() {
    try {
      const ks = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && /^kvl:(i2?|s):/.test(k)) { const o = ls.get(k.slice(4)); ks.push([k, o ? o.t : 0]); } }
      if (ks.length > 60) { ks.sort((a, b) => a[1] - b[1]); for (const [k] of ks.slice(0, ks.length - 60)) localStorage.removeItem(k); }
    } catch (e) { /* ignore */ }
  }

  // перед нашим плеером мелькали родной постер (<video id="video-flash" poster>, ~150 мс до сборки Uniplayer) и кадр постера
  // самого <video> Artplayer (до появления обложки): прячем их и заливаем область фоном. Снимаем, когда есть обложка Uniplayer
  // (.up-root.up-cv-on) или родной плеер (.mejs-container: Uniplayer выкл/не взял страницу), через 0,7 с после .up-root
  // (обложки нет: старт без клика), по load + 0,3 с или через 4 с. Выбран родной плеер на странице (sessionStorage
  // up-native): не включаем.
  function playerGate() {
    try { if (sessionStorage.getItem('up-native:' + location.pathname)) return; } catch (e) { /* ignore */ }
    const st = D.createElement('style'); st.id = 'kvl-pl-css';
    st.textContent = 'html.kvl-pl #video-flash,html.kvl-pl .up-root{visibility:hidden !important}html.kvl-pl #html5-container{background:var(--kv-bg,#0b0b0d) !important}';
    root.insertBefore(st, root.firstChild); root.classList.add('kvl-pl');
    let mo = null, t = 0, t2 = 0;
    const done = () => {
      if (!root.classList.contains('kvl-pl')) return;
      root.classList.remove('kvl-pl'); if (mo) mo.disconnect(); clearTimeout(t); clearTimeout(t2); st.remove();
    };
    const check = () => {
      if (D.querySelector('.up-root.up-cv-on, .mejs-container')) { done(); return true; }
      if (!t2 && D.querySelector('.up-root')) t2 = setTimeout(done, 700);
      return false;
    };
    if (check()) return;
    mo = new MutationObserver(check); mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    window.addEventListener('load', () => setTimeout(done, 300), { once: true });
    t = setTimeout(done, 4000);
  }

  function videoPage() {
    if (!isVideoPath()) return;
    if (S.layout) { root.setAttribute('data-kvl', '1'); addCss(); holdTask(); playerGate(); }
    const ready0 = () => {
      if (!D.getElementById('video-container')) {
        if (filmHost) return;   // во фрейме: каталог сам откроет фильм обычным переходом (filmSignal)
        // страницы нет (удалено, не найдено): если пришли нашим переходом, возвращаем на страницу канала
        try {
          const f = JSON.parse(sessionStorage.getItem('kvl-from') || 'null');
          if (f && Date.now() - f.t < 120000 && f.v === location.pathname) {
            sessionStorage.removeItem('kvl-from');
            const ci = chInfo(f.u); if (ci) ls.del('rv:' + ci.key);
            location.replace(f.u + '#kvl-stay');
          }
        } catch (e) { /* ignore */ }
        return;
      }
      const chA = [...D.querySelectorAll('.block-title.video a[href]')].find((a) => /^\/(movie|series|anime)\//.test(a.getAttribute('href')));
      const ci = chA ? chInfo(chA.getAttribute('href')) : null;
      if (ci) histSet(ci.path, location.pathname);
      if (S.layout) { try { initVideoLayout(); } catch (e) { console.error('[kvl]', e); } }
    };
    const ready = () => { try { ready0(); } finally { if (S.layout) holdDone(); filmSignal(); } };
    if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', ready, { once: true }); else ready();
  }
