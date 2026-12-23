//! разбор адресов и загрузка страниц между доменами
  // ---------- разбор адресов ----------
  function chInfo(href) {
    let u; try { u = new URL(href, location.href); } catch (e) { return null; }
    if (!HOSTS.test(u.hostname) || u.search) return null;
    const m = CH_RE.exec(u.pathname); if (!m || LISTS.test(m[2])) return null;
    const path = u.pathname.replace(/\/$/, '');
    return { href: u.origin + path, origin: u.origin, path, key: u.origin + path };
  }
  const labelOf = (a) => { const t = (a.getAttribute('title') || a.textContent || '').trim(); const i = t.lastIndexOf(' - '); return i >= 0 ? t.slice(i + 3) : t; };
  const epKey = (a) => { const t = a.getAttribute('title') || a.textContent || ''; const s = /(\d+)\s*сезон/i.exec(t), e = /(\d+)(?:-\d+)?\s*сери/i.exec(t); return [s ? +s[1] : 0, e ? +e[1] : 0]; };

  // ---------- сеть ----------
  async function fetchText(url) {
    const u = new URL(url, location.href);
    if (u.origin === location.origin) {
      const r = await fetch(u.href, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const cs = (/charset=([\w-]+)/i.exec(r.headers.get('content-type') || '') || [])[1] || 'windows-1251';
      return new TextDecoder(cs).decode(await r.arrayBuffer());
    }
    return new Promise((res, rej) => {
      GM_xmlhttpRequest({
        method: 'GET', url: u.href, timeout: 15000, anonymous: u.hostname === 'rating.kinopoisk.ru',   // оценки без cookie; соседним доменам Krasview cookie нужны
        overrideMimeType: 'text/html; charset=windows-1251',
        onload: (r) => (r.status === 200 ? res(r.responseText) : rej(new Error('HTTP ' + r.status))),
        onerror: () => rej(new Error('net')), ontimeout: () => rej(new Error('timeout')),
      });
    });
  }
  // то же, но возвращает и конечный адрес (редирект: /movie/tag/X ставит фильтр и отдаёт /movie)
  async function fetchPage(url) {
    const u = new URL(url, location.href);
    const r = await fetch(u.href, { credentials: 'same-origin' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const cs = (/charset=([\w-]+)/i.exec(r.headers.get('content-type') || '') || [])[1] || 'windows-1251';
    return { text: new TextDecoder(cs).decode(await r.arrayBuffer()), url: r.url || u.href };
  }
  const parseDoc = (t) => new DOMParser().parseFromString(t, 'text/html');
