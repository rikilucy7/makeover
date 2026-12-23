//! вставка сборки в конец «Кадра»: живые настройки, включение и выключение
  // настройки поменяли на странице настроек или в другой вкладке: применяем на месте, обратно не записываем
  GM_addValueChangeListener('settings', (_k, _o, v) => {
    if (!v) return;
    muteSave = true;
    try { for (const k in DEFAULTS) if (k in v && typeof v[k] === typeof DEFAULTS[k] && S[k] !== v[k]) set(k, v[k]); } finally { muteSave = false; }
  });
  LIFE.hook({
    off() {
      detach();
      if (ui) { const h = HOST.find(); ui.btn.remove(); ui.pop.remove(); if (h) HOST.dropButton(h, 'a-kf'); ui = null; }
    },
    on() { n = 0; },
  });
