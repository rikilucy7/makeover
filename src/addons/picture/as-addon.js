//! вставка сборки: «Картинка» как доп, живые настройки, включение и выключение
  GM_addValueChangeListener('settings3', (_k, _o, v) => {
    if (!v) return;
    v = { ...v };
    plainSaved(v);                                  // страница настроек могла остаться от прошлой версии
    muteSave = true;
    try {
      for (const k in DEFAULTS) {
        if (!(k in v) || typeof v[k] !== typeof DEFAULTS[k] || RAW[k] === v[k] || /Open$|^more$|^hdrV$|^gV$/.test(k)) continue;
        if (typeof v[k] === 'object' && JSON.stringify(RAW[k]) === JSON.stringify(v[k])) continue;   // числа кадра и «своё»: сравниваем по содержимому
        setAny(k, v[k]);
      }
    } finally { muteSave = false; }
  });
  try { UW.__uniplayer.journal.probe('картинка', easeJournal); } catch (e) { /* старый Плеер без журнала */ }
  try { UW.__uniplayer.quality.about4k(real4kText); } catch (e) { /* старый Плеер: без подписи в меню «Качество» */ }
  // «Скриншот» Плеера берёт наш кадр; у старого Плеера точки нет
  let dropShot = null;
  const giveShot = () => { try { dropShot = UW.__uniplayer.addFrameSource?.(shotFrame); } catch (e) { /* старый Плеер */ } };
  giveShot();
  LIFE.hook({
    off() {
      dropShot?.();
      frcPublish(0);
      detach();
      groupsOff();
      dropPanels();
      delete window.__vxFrc;
    },
    on() { giveShot(); groupSync(); tick(); },
  });
