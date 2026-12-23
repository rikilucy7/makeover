//! GM_xmlhttpRequest только на свои адреса; HOSTS подставляет сборщик
const GM_xhr0 = GM_xmlhttpRequest;
function rikiXhr(o) {
  const host = /^https:\/\/([a-z0-9.-]+)(?:[/?#]|$)/.exec(o.url), ok = HOSTS;
  let good = false;
  if (host) for (let i = 0; i < ok.length; i++) { const h = host[1], d = h.length - ok[i].length; if (h === ok[i] || (d > 0 && h[d - 1] === '.' && h.slice(d) === ok[i])) good = true; }
  if (!good) { console.warn('[' + R.id + '] запрос не разрешён:', o.url); if (o.onerror) o.onerror({ error: 'address' }); return { abort() {} }; }
  return GM_xhr0(o);
}
