//! стили сайдбара, шапки и каталога
  const SIDE_CSS = `
/*@include styles.css*/
  `;
  let cssDone = false;
  function addSideCss() {
    if (cssDone) return; cssDone = true;
    const st = D.createElement('style'); st.id = 'kvs-css'; st.textContent = SIDE_CSS; root.insertBefore(st, root.firstChild);
  }
