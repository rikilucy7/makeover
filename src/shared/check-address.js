//! проверка адреса на одних операторах: наш ли это сайт; первые строки скриптов, которые стоят на всех сайтах
  const h = location.hostname;
  const under = (b) => { const d = h.length - b.length; if (typeof b !== 'string' || b.length < 3 || d < 0 || (d > 0 && h[d - 1] !== '.')) return false; for (let i = 0; i < b.length; i++) if (h[d + i] !== b[i]) return false; return true; };
  const mine = () => {   // адреса Kinopub из настроек (второй ключ: хранилище версий до 1.3)
    try { const x = GM_getValue('riki:i:shared/kinopub.hosts') || GM_getValue('riki:doc').items['shared/kinopub.hosts'], a = x.v; for (let i = 0; i < a.length; i++) if (under(a[i])) return true; } catch (e) { /* адрес не задан */ }
    return false;
  };
