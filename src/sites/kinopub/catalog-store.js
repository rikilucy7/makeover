//! кладбище: каждая запись отдельным ключом 'g.<id>' = { t, title, sub, poster }; возвращённая не удаляется, а помечается off: 1
//! (пригодится будущей синхронизации: побеждает более позднее t). Ключ 'rev' говорит другим вкладкам, какая запись изменилась.
  // ---------- кладбище ----------
  let dead = new Map();   // id -> запись: только похороненные сейчас
  const isRec = (x) => !!x && typeof x === 'object' && x.t > 0;
  function loadDead() {
    const m = new Map();
    for (const k of GM_listValues()) {
      if (!k.startsWith('g.')) continue;
      const x = GM_getValue(k);
      if (isRec(x) && !x.off) m.set(k.slice(2), x);
    }
    dead = m;
  }
  function readOne(id) {
    const x = GM_getValue('g.' + id);
    if (isRec(x) && !x.off) dead.set(id, x); else dead.delete(id);
  }
  // пишется только по действию пользователя: вызывать из обработчиков настоящих (isTrusted) событий.
  // Перед записью перечитываем: соседняя вкладка могла успеть своё, а у нас в памяти старое
  function writeDead(id, info) {
    if (R.backupTouch) R.backupTouch();   // снимок прежнего (backup.js), первый раз за день
    const cur = GM_getValue('g.' + id), old = isRec(cur) ? cur : {};
    const t = Math.max(Date.now(), (old.t || 0) + 1);
    const rec = info ? { t, title: info.title || old.title || '', sub: info.sub || old.sub || '', poster: info.poster || old.poster || '' }
      : { t, title: old.title || '', sub: old.sub || '', poster: old.poster || '', off: 1 };
    GM_setValue('g.' + id, rec);
    if (info) dead.set(id, rec); else dead.delete(id);
    GM_setValue('rev', { id, t });
    R.changed();
  }
  R.bury = writeDead;   // «Неинтересно» из карточки фильма в «Моей карте» (mymap-views.js)
