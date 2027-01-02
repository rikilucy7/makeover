//! настройки звука: у каждого профиля свои
  // ======================================================================
  // Настройки: у каждого профиля свои
  // ======================================================================
  // Профиль выбирается только вручную (mode: tv | hp), по умолчанию «Наушники»; выбор сохраняется
  const DEFAULTS = {
    master: true,
    mode: 'hp',
    tv: {
      lift: 0,                          // «Громче», дБ: 0…12, пики держит лимитер
      night: { on: true, str: 62, scream: true },
      speech: { on: false, lvl: 50 },
      ess: { on: false, str: 50 },
      quiet: { on: false, str: 100 },
      space: { on: false, str: 50 },    // у ТВ это расширение стерео
      bass: { on: false, str: 50 },
    },
    hp: {
      lift: 0,
      night: { on: true, str: 55, scream: true },
      speech: { on: false, lvl: 50 },
      ess: { on: false, str: 50 },
      quiet: { on: false, str: 100 },
      space: { on: false, str: 50 },    // у наушников это кроссфид
      bass: { on: false, str: 50 },
    },
  };

  function mergeDeep(base, extra) {
    if (!extra || typeof extra !== 'object') return JSON.parse(JSON.stringify(base));
    const out = Array.isArray(base) ? [] : {};
    for (const k of Object.keys(base)) {
      const b = base[k];
      if (b && typeof b === 'object') out[k] = mergeDeep(b, extra[k]);
      else out[k] = (k in extra && (typeof extra[k] === typeof b || b === null)) ? extra[k] : b;
    }
    return out;
  }
  let S;
  try { S = mergeDeep(DEFAULTS, GM_getValue('audio1', null)); } catch (e) { S = mergeDeep(DEFAULTS, null); }
  if (S.mode !== 'tv' && S.mode !== 'hp') S.mode = 'hp';          // старое значение «auto» и мусор → Наушники
  let saveTimer = null;
  const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { GM_setValue('audio1', S); } catch (e) { /* не сохранилось, не страшно */ } }, 300); };
