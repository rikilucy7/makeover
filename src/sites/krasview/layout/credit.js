//! подпись автора внизу страницы (только в сборке)
  // ----- подпись автора в самом низу страницы (только в сборке «редизайн», где заданы CREDIT и CREDIT_URL) -----
  // фон свой: uBOL (RU AdList) красит body в #596c84 стилем пользователя с !important, перебить нельзя; наш фон держится на #align, а подпись лежит в body
  function creditInit() {
    if (typeof CREDIT !== 'string' || !CREDIT) return;
    const st = D.createElement('style'); st.id = 'kvl-credit-css';
    st.textContent = '#kvl-credit { display: block; box-sizing: border-box; margin: 0; padding: 32px 16px 24px; text-align: center; font: 400 12px/16px var(--kl-font, system-ui, sans-serif); color: var(--kv-text-3, #888); background: var(--kv-bg, #08080a) !important; border: 0; }'
      + '#kvl-credit a { color: inherit; text-decoration: none; } #kvl-credit a:hover { color: var(--kv-text-2, inherit); text-decoration: underline; }'
      + 'html[data-kvs-side] #kvl-credit { padding-left: 72px; } @media (max-width: 991px) { html[data-kvs-side] #kvl-credit { padding-left: 16px; } }';
    root.insertBefore(st, root.firstChild);
    const ensure = () => {
      const b = D.body; if (!b) return;
      let c = D.getElementById('kvl-credit');
      if (!c) {
        c = el('div'); c.id = 'kvl-credit';
        const link = typeof CREDIT_URL === 'string' && CREDIT_URL;
        const t = el(link ? 'a' : 'span', '', CREDIT);
        if (link) { t.href = CREDIT_URL; t.target = '_blank'; t.rel = 'noopener'; }
        c.appendChild(t);
      }
      if (b.lastElementChild !== c) b.appendChild(c);   // всегда последней в потоке; повторно не создаётся
    };
    if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', ensure, { once: true }); else ensure();
    D.addEventListener('pjax:end', ensure);
    window.addEventListener('load', ensure);
  }
