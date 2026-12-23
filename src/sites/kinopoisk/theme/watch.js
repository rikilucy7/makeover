//! наблюдение за DOM и переходами без перезагрузки
  // ======================================================================
  // Наблюдатель за DOM
  // ======================================================================
  const handleNodes = (nodes) => {
    for (const n of nodes) {
      if (n.nodeType !== 1) continue;
      if (n.nodeName === 'LINK') handleLink(n);
      else if (n.nodeName === 'STYLE') handleStyle(n);
      else {
        dirtyRoots.add(n);
        if (n.nodeName === 'VIDEO' || n.nodeName === 'CANVAS' || (n.querySelector && n.querySelector('video,canvas'))) fullScanNeeded = true;
        if (n.querySelectorAll) {
          n.querySelectorAll('link[rel~="stylesheet"]').forEach(handleLink);
          n.querySelectorAll('style').forEach(handleStyle);
        }
      }
    }
  };
  new MutationObserver((muts) => {
    let any = false;
    for (const m of muts) {
      if (m.type === 'childList') {
        if (m.target.nodeName === 'STYLE') handleStyle(m.target, true);   // текст <style> дописали — таблица пересоздалась
        if (m.addedNodes.length) { handleNodes(m.addedNodes); any = true; }
      } else if (m.type === 'attributes' && m.target !== DOC && m.target.nodeType === 1) {
        dirtyEls.add(m.target); any = true;
      }
    }
    if (any) scheduleScan();
    if (!bodySeen && document.body) { bodySeen = true; afterSheet(); }
    keepOurNodes();
    checkRoute();
    mountButton();
  }).observe(DOC, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

  // Next.js при смене страницы может вычистить чужие узлы из <head>: наши стили должны остаться
  function keepOurNodes() {
    const head = document.head;
    if (!head) return;
    for (const st of [baseStyle, palStyle, cleanStyle]) if (!st.isConnected) head.append(st);
  }
  // переход между страницами без перезагрузки (Next.js): пересчитываем «главная ли страница» и полностью пересканируем
  let lastPath = location.pathname + location.search;
  function checkRoute() {
    const now = location.pathname + location.search;
    if (now === lastPath) return;
    lastPath = now;
    DOC.classList.toggle('kt-home', location.pathname === '/');
    document.querySelectorAll('link[rel~="stylesheet"]').forEach(handleLink);
    document.querySelectorAll('style').forEach((st) => handleStyle(st));
    fullScanNeeded = true;
    scheduleScan(120);
    setTimeout(() => { fullScanNeeded = true; scheduleScan(0); }, 1200);   // контент нового маршрута подгружается с задержкой
  }
  addEventListener('popstate', checkRoute);
  addEventListener('hashchange', checkRoute);
  // Navigation API ловит и pushState Next.js; опрос раз в 400 мс нужен только в браузерах без неё
  if (window.navigation && typeof navigation.addEventListener === 'function') navigation.addEventListener('currententrychange', checkRoute);
  else setInterval(checkRoute, 400);

  // уже имеющиеся (на случай запуска позже document-start)
  document.querySelectorAll('link[rel~="stylesheet"]').forEach(handleLink);
  document.querySelectorAll('style').forEach(handleStyle);
