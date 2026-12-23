//! содержимое скрыто, пока раскладка не собрана
  // ---------- без мелькания старого вида: пока раскладка не собрана, содержимое страницы скрыто ----------
  // стиль вставляется синхронно первым ребёнком <html> (как в теме), снимается после сборки; страховка 1,5 с (показать как есть)
  const hold = { n: 0, on: false, t: 0 };
  function holdTask() {
    hold.n++;
    if (hold.on) return;
    hold.on = true;
    const st = D.createElement('style'); st.id = 'kvl-pend-css';
    st.textContent = 'html.kvl-pend{background:var(--kv-bg,Canvas) !important}html.kvl-pend body{visibility:hidden !important}';
    root.insertBefore(st, root.firstChild); root.classList.add('kvl-pend');
    hold.t = setTimeout(() => { hold.n = 0; root.classList.remove('kvl-pend'); }, 1500);
  }
  function holdDone() {
    if (--hold.n > 0 || !hold.on) return;
    hold.n = 0; clearTimeout(hold.t);
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('kvl-pend')));
    setTimeout(() => root.classList.remove('kvl-pend'), 400);   // вкладка в фоне: rAF не придёт
  }
