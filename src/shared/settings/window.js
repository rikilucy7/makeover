//! для окна настроек в плеере (только Плеер и его допы, rikilib.bundle(window=True)): свои пункты так, как окно их рисует
//! (SettingDescription из репозитория плеера), и их изменение, то же, что на странице настроек
  const mine = (k) => value(def.id + '/' + k);
  R.set = (key, v) => {
    const id = full(key); if (!own[id]) return;
    const items = { [id]: { v, t: stamp(id) } };
    for (const [k, x] of Object.entries(alsoSets(own[id], v, mine))) items[def.id + '/' + k] = { v: x, t: stamp(def.id + '/' + k) };
    merge(items);
  };
  R.describe = describe;
  // У раздела с page строки ложатся на свою страницу окна (заголовки разделов внутри неё). Старый Плеер страниц не знает: у него
  // повседневные пункты = main (не больше шести), остальное под «Ещё» под заголовками разделов. Выключатель 'on' не отдаётся: выключенный
  // доп на сайте не запускается, и включить его из окна было бы нечем. Пункт с hidden только хранится.
  function describe() {
    const rows = [], seeable = [];
    let main = 0;
    const row = (it, id, more, sec, b) => {
      const v = shownValue(it, value(id), mine), page = sec.page;
      const hint = it.hint && (page ? it.hint : !more ? it.hint.split(/(?<=\.)\s/)[0] : undefined);
      rows.push({
        key: id.slice(def.id.length + 1), label: it.label, value: v, fallback: it.def, changed: !same(v, it.def), more, group: sec.title, page, order: rows.length, hint,
        options: it.options && listed(it).map((o) => ({ value: o[0], label: o[1] })),
        min: it.min, max: it.max, step: it.step, unit: it.unit, div: it.div, color: it.type === 'color' || undefined, picture: def.picture, disabled: b ? b.text : undefined,
      });
    };
    for (const s of def.sections || []) {
      if (s.use && value(def.id + '/' + s.use[0]) !== s.use[1]) continue;   // раздел не того профиля
      // для проверки, и разделы выключенной группы («Дополнительные возможности»): в плеере их не видно вовсе
      if (s.quiet || blocked(def.id, def, s, {}, ownLook, () => true, 0)) continue;
      for (const it of s.items) {
        if (it.see) seeable.push([it.see === true ? it.key : it.see, it.label]);
        if (it.key === 'on' || it.hidden || !['bool', 'choice', 'range', 'color', 'checks'].includes(it.type)) continue;
        const id = def.id + '/' + it.key, b = ownBlocked(id);
        if (b && b.hide) continue;
        const more = !(it.main && main < 6);
        if (!more) main++;
        row(it, id, more, s, b);
      }
    }
    if ((def.sections || []).some((s) => s.page)) return rows;   // страницы идут в порядке разделов; список скрытого там слишком длинный, он на странице настроек
    if (seeable.length) row({ type: 'list', def: [], label: 'Что убрать из панели', options: seeable }, def.id + '/hide', true, { title: 'Панель' });
    return rows.sort((a, b) => a.more - b.more);
  }
