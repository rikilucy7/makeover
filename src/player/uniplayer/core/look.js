//! цвет плеера, толщина полосы
    // ---------- цвет плеера и толщина полосы ----------
    const ACCENTS = { orange: '#ff7a1a', blue: '#7ab0ff', green: '#2fc277', red: '#ef4136', white: '#ffffff' };
    const BARS = { thin: [4, 12], normal: [7, 18], thick: [10, 26] };   // толщина в покое и под курсором
    const accentHex = () => { const a = store.get('accent', 'orange'), own = String(store.get('accentOwn', '')); return a === 'own' && /^#[0-9a-f]{6}$/i.test(own) ? own : ACCENTS[a] || ACCENTS.orange; };
    // чёрный или белый текст: что контрастнее на этом цвете (WCAG)
    function onAccent(hex) {
      const c = [1, 3, 5].map((i) => { const x = parseInt(hex.slice(i, i + 2), 16) / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
      const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      return (l + 0.05) / 0.0554 >= 1.05 / (l + 0.05) ? '#121212' : '#ffffff';
    }
    function paintLook() {
      if (!S.host) return;
      const hex = accentHex(), bar = BARS[store.get('bar', 'normal')] || BARS.normal, st = S.host.style;
      // «Kinopub: редизайн» перекрывает цвет переменными на <html> (пока включено «Перекрывать цвет плеера»), без них свой
      st.setProperty('--up-accent', 'var(--kpr-player-accent,' + hex + ')'); st.setProperty('--up-on-accent', 'var(--kpr-player-on-accent,' + onAccent(hex) + ')');
      st.setProperty('--up-bar', bar[0] + 'px'); st.setProperty('--up-bar-h', bar[1]);
      const wz = store.get('wheel', 'quarter');
      S.host.setAttribute('data-wz', ['quarter', 'half', 'full', 'off'].includes(wz) ? wz : 'quarter');
    }
    const lookSet = (k) => (v) => { store.set(k, v); paintLook(); };
