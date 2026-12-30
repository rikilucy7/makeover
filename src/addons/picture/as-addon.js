//! вставка сборки: «Картинка» как доп, живые настройки, включение и выключение
  GM_addValueChangeListener('settings3', (_k, _o, v) => {
    if (!v) return;
    v = dropHuge({ ...v });
    muteSave = true;
    try {
      for (const k in DEFAULTS) {
        if (!(k in v) || typeof v[k] !== typeof DEFAULTS[k] || RAW[k] === v[k] || /Open$|^more$|^hdrV$|^gV$/.test(k)) continue;
        if (typeof v[k] === 'object' && JSON.stringify(RAW[k]) === JSON.stringify(v[k])) continue;   // числа кадра и «своё»: сравниваем по содержимому
        (/^(frc|rf|tl)/.test(k) ? frcSet : /^(zn|nn|zb)/.test(k) ? znSet : set)(k, v[k]);
      }
    } finally { muteSave = false; }
  });
  try { UW.__uniplayer.journal.probe('картинка', easeJournal); } catch (e) { /* старый Плеер без журнала */ }
  try { UW.__uniplayer.quality.about4k(real4kText); } catch (e) { /* старый Плеер: без подписи в меню «Качество» */ }
  function publish() { ownBridge('__vxPanel', { addSection: frcAddSection, sync: () => frcSyncUi() }); ownBridge('__vxML', ML); }
  LIFE.hook({
    off() {
      frcPublish(0);
      detach();
      groupsOff();
      dropPanels();
      for (const k of ['__vxPanel', '__vxML', '__vxFrc']) delete window[k];
    },
    on() { publish(); groupSync(); tick(); },
  });
