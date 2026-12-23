//! вставка сборки: «Картинка» как доп, живые настройки, включение и выключение
  GM_addValueChangeListener('settings3', (_k, _o, v) => {
    if (!v) return;
    muteSave = true;
    try {
      for (const k in DEFAULTS) {
        if (!(k in v) || typeof v[k] !== typeof DEFAULTS[k] || RAW[k] === v[k] || /Open$|^more$|^hdrV$|^gV$/.test(k)) continue;
        (/^(frc|rf|tl)/.test(k) ? frcSet : /^(zn|nn|zb)/.test(k) ? znSet : set)(k, v[k]);
      }
    } finally { muteSave = false; }
  });
  try { UW.__uniplayer.journal.probe('картинка', easeJournal); } catch (e) { /* старый Плеер без журнала */ }
  function publish() { ownBridge('__vxPanel', { addSection: frcAddSection, sync: () => frcSyncUi() }); ownBridge('__vxML', ML); }
  LIFE.hook({
    off() {
      frcPublish(0);
      detach();
      groupsOff();
      dropPanels(HOST.find());
      unwatchSize();
      for (const k of ['__vxPanel', '__vxML', '__vxFrc']) delete window[k];
    },
    on() { publish(); groupSync(); tick(); },
  });
