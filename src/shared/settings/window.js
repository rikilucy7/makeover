//! для окна настроек в плеере (только Плеер и его допы, rikilib.bundle(window=True)): свои пункты так, как окно их рисует
//! (SettingDescription из репозитория плеера), и их изменение, то же, что на странице настроек
  R.set = (key, v) => { const id = full(key); if (own[id]) merge({ [id]: { v, t: stamp(id) } }); };
  R.describe = describe;
  // Повседневные пункты = main (не больше шести), остальное под «Ещё» под заголовками разделов. Выключатель 'on' не отдаётся: выключенный
  // доп на сайте не запускается, и включить его из окна было бы нечем.
  function describe() {
    const rows = [], seeable = [];
    let main = 0;
    const row = (it, id, more, group) => {
      const v = value(id), b = ownBlocked(id);
      const hint = !more && it.hint ? it.hint.split(/(?<=\.)\s/)[0] : undefined;
      rows.push({
        key: id.slice(def.id.length + 1), label: it.label, value: v, fallback: it.def, changed: !same(v, it.def), more, group, order: rows.length, hint,
        options: it.options && it.options.map((o) => ({ value: o[0], label: o[1] })),
        min: it.min, max: it.max, step: it.step, unit: it.unit, div: it.div, color: it.type === 'color' || undefined, picture: def.picture, disabled: b ? b.text : undefined,
      });
    };
    for (const s of def.sections || []) {
      if (s.use && value(def.id + '/' + s.use[0]) !== s.use[1]) continue;   // раздел не того профиля
      // для проверки, и разделы выключенной группы («Дополнительные возможности»): в плеере их не видно вовсе
      if (s.quiet || blocked(def.id, def, s, {}, ownLook, () => true, 0)) continue;
      for (const it of s.items) {
        if (it.see) seeable.push([it.see === true ? it.key : it.see, it.label]);
        if (it.key === 'on' || !['bool', 'choice', 'range', 'color', 'checks'].includes(it.type)) continue;
        const more = !(it.main && main < 6);
        if (!more) main++;
        row(it, def.id + '/' + it.key, more, s.title);
      }
    }
    if (seeable.length) row({ type: 'list', def: [], label: 'Что убрать из панели', options: seeable }, def.id + '/hide', true, 'Панель');
    return rows.sort((a, b) => a.more - b.more);
  }
