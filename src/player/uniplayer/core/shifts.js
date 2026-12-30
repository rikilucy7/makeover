//! сдвиг субтитров и звука: хранение на пару «фильм или сериал + дорожка», клавиши, вызов движка
    // «+» = позже. В GM ключи subShift и audioShift: { «фильм дорожка»: секунды }, нули не храним, не больше 60 последних
    const SHIFT_KEEP = 60, SHIFT_GAP = 400;
    const SUB_SHIFT = { key: 'subShift', step: 0.1, max: 60 }, AUDIO_SHIFT = { key: 'audioShift', step: 0.05, max: 1 };
    const shiftAll = (o) => ({ ...store.get(o.key, {}) });
    // последние SHIFT_KEEP записей; value пустой: запись убрана
    function keepLast(map, id, value) {
      const all = { ...map };
      delete all[id];
      if (value) all[id] = value;
      const ids = Object.keys(all);
      for (const k of ids.slice(0, Math.max(0, ids.length - SHIFT_KEEP))) delete all[k];
      return all;
    }
    const shiftId = (name) => (S.media.film || S.media.id) + ' ' + name;
    const shiftGet = (o, name) => (S.media ? +shiftAll(o)[shiftId(name)] || 0 : 0);
    function shiftSet(o, name, value) {
      const v = +(Math.max(-o.max, Math.min(o.max, Math.round(value / o.step) * o.step))).toFixed(2);
      store.set(o.key, keepLast(shiftAll(o), shiftId(name), v));
      return v;
    }
    const shiftText = (v) => (v ? (v > 0 ? 'позже' : 'раньше') + ' на ' + String(Math.abs(v)).replace('.', ',') + ' с' : 'без сдвига');

    // ----- субтитры -----
    // номер «#13» в названии от серии к серии меняется: в ключе его нет
    const subName = (s) => String(s.label || s.id).replace(/\s*#\d+/, '');
    const subShiftOf = (s) => shiftGet(SUB_SHIFT, subName(s));
    const curSub = () => subList().find((s) => s.id === S.subId) || null;
    function setSubShift(value) {
      const s = curSub();
      if (!s) return 0;
      const v = shiftSet(SUB_SHIFT, subName(s), value);
      for (const b of CUES.boxes) for (const r of b.rows) if (r.tr) r.tr.shift = subShiftOf(r.tr.s);
      cueTick();
      return v;
    }
    // клавиши G (раньше) и H (позже)
    function stepSubShift(dir) {
      const s = curSub();
      S.art.notice.show = s ? 'Субтитры: ' + shiftText(setSubShift(subShiftOf(s) + dir * SUB_SHIFT.step)) : 'Субтитры выключены';
    }

    // ----- звук -----
    // движок умеет двигать звук не всегда: нет метода, нет и строки в меню
    const canShiftAudio = () => !!(S.engine && S.engine.setAudioShift);
    function audioName(id) {
      const a = audioItems().find((x) => x.id === id || x.label === id);
      return String(a ? a.label : id || '').replace(/^\d+\.\s+/, '');
    }
    const audioShiftOf = (id) => shiftGet(AUDIO_SHIFT, audioName(id));
    let shiftTimer = 0;
    // now: сразу (смена дорожки: сдвиг должен встать раньше неё), иначе когда перестали щёлкать: каждый сдвиг грузит звук заново
    function sendAudioShift(v, now) {
      clearTimeout(shiftTimer);
      const go = () => { if (canShiftAudio()) S.engine.setAudioShift(v); };
      if (now) go(); else shiftTimer = setTimeout(go, SHIFT_GAP);
    }
    function setAudioShift(value) {
      const v = shiftSet(AUDIO_SHIFT, audioName(S.currentAudio), value);
      sendAudioShift(v);
      return v;
    }
    function audioShiftView(menu) {
      const view = el('div', { class: 'up-view' });
      const row = setStep('Звук', { value: audioShiftOf(S.currentAudio), step: AUDIO_SHIFT.step, text: shiftText, change: setAudioShift });
      row.appendChild(el('small', null, 'Голос раньше губ: «+». Голос отстаёт: «−»'));
      view.appendChild(row);
      menu.appendChild(view);
    }
