//! стили страницы видео
  // =====================================================================
  // 3. Страница видео
  // =====================================================================
  const isVideoPath = () => /^\/video\/[^\/]+/.test(location.pathname);
  const vidId = () => ((/^\/video\/(\d+)/.exec(location.pathname)) || [])[1] || '';

  const CSS = `
/*@include styles.css*/
  `;
  function addCss() {
    if (D.getElementById('kvl-css')) return;
    const st = D.createElement('style'); st.id = 'kvl-css'; st.textContent = CSS;
    root.insertBefore(st, root.firstChild);
  }
