//! вкладки и страницы каталога без перезагрузки
  // ----- вкладки и страницы каталога без перезагрузки: родной вид сайта не успевает мелькнуть -----
  // Полная загрузка страницы показывает родной вид, пока Violentmonkey не внедрит скрипт (до первой отрисовки он успевает не всегда).
  // Поэтому каталог (вкладки подраздела, ссылки справа, пагинация) подгружаем сами и подменяем #channels, не покидая страницы.
  let softBusy = 0;
  async function softGo(href, push) {
    const my = ++softBusy; root.classList.add('kvl-soft');
    let doc = null, fin = href;
    try {
      const pg = await fetchPage(href); fin = pg.url;
      doc = parseDoc(pg.text);
      if (!(doc.querySelector('#channels-content ul.channel-gallery') || doc.querySelector('#channels-content .box-info')) || !doc.querySelector('#channels > .block-title') || !doc.getElementById('channels') || new URL(fin).origin !== location.origin) doc = null;
    } catch (e) { doc = null; }
    if (my !== softBusy) return;   // за это время нажали другое
    const ch = D.getElementById('channels');
    if (!doc || !ch) { location.href = href; return; }
    try {
      const nch = doc.getElementById('channels');
      ch.textContent = '';
      for (const n of [...nch.childNodes]) ch.appendChild(D.importNode(n, true));
      for (const sc of ch.querySelectorAll('script')) sc.remove();
      const fu = new URL(fin);
      const sm = /^\/(movie|series|anime)(\/|$)/.exec(fu.pathname);
      if (sm && sideHook.setSec) sideHook.setSec('/' + sm[1]);
      if (sideHook.closePanel) sideHook.closePanel();
      const tabs = D.getElementById('kvs-tabs');
      if (tabs) {
        fillTabs(tabs, doc);
        const old = tabs.querySelector('.kvs-sort'); if (old) old.remove();
        const srt = makeSort(fu.pathname);
        if (srt) tabs.insertBefore(srt, tabs.querySelector('.kvl-seg:not(.kvs-sort)'));
        root.classList.toggle('kvs-trm', !!srt);
        tabs.classList.toggle('kvs-hide', !tabs.querySelector(':scope > a'));
      }
      root.classList.toggle('kvs-nt', !!secOf(fu.pathname) && !!(tabs && tabs.querySelector(':scope > a')));
      if (doc.title) D.title = doc.title;
      if (push) history.pushState({ kvlCat: 1 }, '', fin);
      listShown = fin;
      if (sm) learnSid(doc, '/' + sm[1]);
      initCatalogCards(); fixPagers(); ensureSeg(); watchCardData(); renderFilterBar();
      window.scrollTo(0, 0);
    } catch (e) { console.error('[kvl] soft', e); location.href = href; return; }
    root.classList.remove('kvl-soft');
  }
  function softNavInit() {
    if (softNavInit.h || !history.pushState || !D.getElementById('channels-content') || !LIST_RE.test(location.pathname)) return;
    softNavInit.h = 1;
    try { if (history.state == null) history.replaceState({ kvlCat: 1 }, ''); } catch (e) { /* ignore */ }
    D.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || !D.getElementById('channels-content') || !LIST_RE.test(location.pathname)) return;
      let u; try { u = new URL(a.href, location.href); } catch (er) { return; }
      if (u.origin !== location.origin || u.hash || !LIST_RE.test(u.pathname)) return;
      if ([...u.searchParams.keys()].some((k) => k !== 'page')) return;
      e.preventDefault(); softGo(u.href, u.href !== location.href);
    }, true);
  }
