//! стили плеера и их вставка
    // ---------- стили ----------
    const CSS = `
/*@include styles.css*/
`;
    // иконка загрузки Artplayer без SMIL: те же 12 лучей, но opacity крутит CSS (.up-ld-b), см. стиль выше
function loadingIcon() {
  let r = '';
  for (let i = 0; i < 12; i++) r += '<rect class="up-ld-b" x="47" y="40" width="6" height="20" rx="5" ry="5" transform="rotate(' + i * 30 + ' 50 50) translate(0 -30)" style="animation-delay:' + (-(12 - i) / 12).toFixed(4) + 's"/>';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="50px" height="50px" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid">' + r + '</svg>';
}
function injectCss() {
      if (D.getElementById('uniplayer-css')) return;
      const st = el('style', { id: 'uniplayer-css' });
      st.textContent = CSS + '\n[data-up-box]{height:auto!important}';
      (D.head || D.documentElement).appendChild(st);
/*@include ../../../shared/design/head-font.js*/
    }
