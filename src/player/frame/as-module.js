//! вставка сборки в конец «Кадра»: живые настройки, включение и выключение
  // настройки поменяли на странице настроек или в другой вкладке: применяем на месте, обратно не записываем
  GM_addValueChangeListener('settings', (_k, _o, v) => {
    if (!v) return;
    muteSave = true;
    try { for (const k in DEFAULTS) if (k in v && typeof v[k] === typeof DEFAULTS[k] && S[k] !== v[k]) set(k, v[k]); } finally { muteSave = false; }
  });
  // строка «вкл» в панели угла
  const frameState = () => {
    const V = F && vis(), glow = V && !V.full && S.ambi;
    return { работает: [F && S.zoom && F.scale > 1.005 ? 'полосы срезаны ×' + F.scale.toFixed(2).replace('.', ',') : '', glow ? 'подсветка' : ''].filter(Boolean).join(' · ') };
  };
  try { UW.__uniplayer.journal.probe('кадр', frameState); } catch (e) { /* старый Плеер без журнала */ }
  LIFE.hook({
    off() {
      detach();
      if (ui) { ui.btn.remove(); ui.pop.remove(); ui = null; }
    },
    on() { n = 0; },
  });
