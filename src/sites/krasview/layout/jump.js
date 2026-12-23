//! страница канала: мгновенный переход на видео
  // =====================================================================
  // 1. Страница канала: мгновенный переход на видео (запасной путь для любых ссылок: поиск, похожие, закладки)
  // =====================================================================
  function goVideo(url, ci) {
    try { sessionStorage.setItem('kvl-from', JSON.stringify({ u: ci.href, v: new URL(url).pathname, t: Date.now() })); } catch (e) { /* ignore */ }
    try { window.stop(); } catch (e) { /* ignore */ }
    location.replace(url);
  }
  function channelRedirect() {
    if (!S.direct || location.search || /kvl-stay/.test(location.hash)) return;
    const ci = chInfo(location.href); if (!ci || ci.origin !== location.origin) return;
    if (isRm(ci)) return;   // удалён: остаёмся на странице канала
    const cached = cachedVideo(ci);
    if (cached) { goVideo(cached, ci); return; }   // всё известно: уходим до разбора страницы
    // не знаем: прячем страницу и ждём, пока в потоке HTML появится список видео
    const st = D.createElement('style'); st.textContent = 'html.kvl-wait{visibility:hidden !important}';
    root.insertBefore(st, root.firstChild); root.classList.add('kvl-wait');
    let done = false, busy = false;
    const finish = (url) => {
      done = true; mo.disconnect();
      if (url) { ls.set('rv:' + ci.key, url); goVideo(url, ci); } else root.classList.remove('kvl-wait');
    };
    const check = async (final) => {
      if (done || busy) return;
      if (D.getElementById('channels')) return finish(null);   // это список, а не канал
      if (removedDoc(D)) { ls.set('rm:' + ci.key, 1); return finish(null); }
      const anchors = [...D.querySelectorAll('ul.video-gallery a[itemprop="url"][href^="/video/"]')];
      if (!anchors.length) { if (final) finish(null); return; }
      if (D.getElementById('channel-category-line')) {
        busy = true;
        try { finish(await firstEpisode(D, location.href)); } catch (e) { finish(null); }
        return;
      }
      const a = pickMovie(anchors, final);
      if (a) finish(new URL(a.getAttribute('href'), location.href).href); else if (final) finish(null);
    };
    const mo = new MutationObserver(() => check(false));
    mo.observe(root, { childList: true, subtree: true });
    D.addEventListener('DOMContentLoaded', () => check(true), { once: true });
    setTimeout(() => { if (!done && !busy) finish(null); }, 6000);
    setTimeout(() => { if (!done) root.classList.remove('kvl-wait'); }, 9000);   // страховка от залипшей невидимой страницы
  }
