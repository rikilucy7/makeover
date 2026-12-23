//! настройки в GM и режим «грузить по клику»
  // ---------- настройки (GM) ----------
  const store = {
    get(k, d) { try { const v = GM_getValue(k); return v === undefined ? d : v; } catch (e) { return d; } },
    set(k, v) { try { GM_setValue(k, v); } catch (e) { /* ignore */ } },
  };
  // «Загрузка видео»: по клику (по умолчанию) = до первого play не создаём движок и не качаем манифест/сегменты; сразу = как раньше
  const lazyMode = () => store.get('lazy', true) !== false;
