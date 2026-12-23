//! кэш в localStorage и история серий в GM
  // ---------- хранилище: кэш в localStorage домена, история серий в GM (общая для доменов) ----------
  const ls = {
    get(k) { try { const o = JSON.parse(localStorage.getItem('kvl:' + k)); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('kvl:' + k, JSON.stringify({ t: Date.now(), v })); } catch (e) { /* ignore */ } },
    del(k) { try { localStorage.removeItem('kvl:' + k); } catch (e) { /* ignore */ } },
    fresh(k, ttl) { const o = ls.get(k); return o && Date.now() - o.t < ttl ? o.v : null; },
  };
  function histGet(chPath) { const h = get('last', {}); const e = h[chPath]; return e && e[0] ? e[0] : null; }
  function histSet(chPath, vPath) {
    const h = get('last', {}); delete h[chPath]; h[chPath] = [vPath, Date.now()];
    const keys = Object.keys(h); if (keys.length > 200) for (const k of keys.slice(0, keys.length - 200)) delete h[k];
    set('last', h);
  }
