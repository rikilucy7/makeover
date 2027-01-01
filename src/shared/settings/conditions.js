//! условия when / needs: почему пункт неактивен
  // ---------- условия ----------
  // look(полный ключ) -> { it, sec, def, v } или null; hasScript(id) -> bool. Возвращает { text, set?, on?, hide? } или null, если всё выполнено
  const conds = (o) => [].concat((o && o.when) || [], (o && o.needs) ? { on: o.needs } : []);
  function blocked(sid, d, sec, it, look, hasScript, depth) {
    for (const c of [...conds(d), ...conds(sec), ...conds(it)]) {
      if (c.script) { const r = hasScript(c.script, c); if (r !== true) return { text: r || c.why || 'Нужен скрипт «' + (c.name || c.script) + '»' }; continue; }
      const key = c.set || c.on; if (!key) continue;
      const id = key.includes('/') ? key : sid + '/' + key, x = look(id);
      if (!x) { if (hasScript(id.split('/')[0])) continue; return { text: c.why || 'Нужен другой скрипт' }; }
      if (c.set) { if (Array.isArray(x.v) ? !x.v.length : !x.v) return { text: c.why || 'Заполните «' + x.it.label + '»', set: id }; continue; }
      const up = depth < 8 && x.def ? blocked(id.split('/')[0], x.def, x.sec, x.it, look, hasScript, depth + 1) : null;
      if (up) return { ...up, hide: up.hide || c.hide };
      if (has(c, 'eq') ? x.v === c.eq : x.v) continue;
      const alt = c.or && look(sid + '/' + c.or.on);
      if (!alt || !alt.v.includes(c.or.has)) return { text: c.why || 'Сначала включите «' + x.it.label + '»', on: id, hide: c.hide };
    }
    return null;
  }
