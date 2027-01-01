//! группы настроек: каждая прячется своим выключателем в Панели; спрятанная действует как заводская
  // RAW = что сохранено, S = что действует. Рендер, облегчение, клавиши и панели читают только S.
  // Все настройки вне групп — это кнопка ✦, она есть всегда.
  const GROUPS = {
    fine: { flag: 'gFine', btn: 'a-vxt', index: 12.1,
      keys: ['radius', 'sharpMode', 'fineOn', 'fine', 'chroma', 'chromaK', 'deband', 'scalerK', 'snap', 'pf', 'bypass'] },
    hdr: { flag: 'gHdr', btn: 'a-vxh', index: 12.2,
      keys: ['hdr', 'hdrStr', 'hdrFire', 'hdrGlow', 'hdrCeil', 'hdrIdle', 'hdrZone', 'hdrCs', 'hdrSnd', 'hdrSplit'] },
    hfx: { flag: 'gHfx', btn: 'a-vxe', index: 12.3, up: 'hdr',
      keys: ['xBloom', 'xBloomV', 'xStreak', 'xStreakV', 'xStreakL', 'xAfter', 'xAfterL', 'xHeat', 'xHeatV', 'xDirt', 'xDirtV', 'xRays', 'xRaysV', 'xRaysL', 'hdrPre', 'hdrMask', 'hdrRing'] },
    smooth: { flag: 'gSmooth', btn: 'a-vxf', index: 12.4,
      keys: ['frc', 'frcLast', 'frcFps', 'frcDbg', 'frcClean', 'frcVec', 'frcChaos', 'frcHalf', 'frcAdj', 'rfDs', 'tlPred', 'tlPct', 'tlMode', 'tlF32'] },
    nets: { flag: 'gNets', btn: 'a-vxn', index: 12.5,
      keys: ['zn', 'znStr', 'znDbg', 'nnFire', 'nnBlik', 'nnText', 'nnFace', 'nnUL', 'nnBig', 'zb', 'zbStr', 'sr', 'srPct1', 'srPct2', 'srMix', 'srAuto', 'srSharp', 'srTiles', 'srSplit'] },
    extra: { flag: 'gExtra', btn: 'a-vxx', index: 12.05,
      keys: ['eOn', 'eWin', 'ePlans', 'eEye', 'eHdr', 'eDense', 'eApart', 'eTone', 'eGrab', 'eGrabC', 'eStyle', 'eStyleK', 'eSaved'] },
    anime: { flag: 'gAnime', btn: 'a-vxa', index: 12.6, keys: ['aWhen', 'amode', 'asize', 'aPick'] },
  };
  const groupOn = (id) => { const g = GROUPS[id]; return !!RAW[g.flag] && (!g.up || groupOn(g.up)); };
  // действует ли сама настройка: из спрятанной группы — нет, сколько её ни двигай
  const keyLive = (k) => Object.keys(GROUPS).every((id) => groupOn(id) || !GROUPS[id].keys.includes(k));
  // «Плавность» без «Всех настроек»: два уровня и проверенные значения, остальное сохранено, но не действует
  const SMOOTH_X = ['frcVec', 'frcChaos', 'frcHalf', 'frcDbg', 'rfDs', 'tlPred', 'tlPct', 'tlMode', 'tlF32'];
  const smoothPlain = (l) => (l >= 4 ? 6 : l > 0 ? 2 : 0);
  // пересчитать действующие настройки из сохранённых
  function apply() {
    for (const k in DEFAULTS) S[k] = RAW[k];
    for (const id in GROUPS) {
      if (groupOn(id)) continue;
      for (const k of GROUPS[id].keys) S[k] = DEFAULTS[k];
    }
    if (!groupOn('anime')) S.aWhen = 0;              // заводское «само на аниме» без кнопки не работает: выключить его было бы нечем
    if (!RAW.gSmoothX) {
      for (const k of SMOOTH_X) S[k] = DEFAULTS[k];
      S.frc = smoothPlain(S.frc); S.frcLast = smoothPlain(S.frcLast);
      if (S.frcFps === 48) S.frcFps = 0;
    }
    // бикубическое увеличение живёт в «Тонкой настройке»: без неё действует заводское
    if (!groupOn('fine') && S.scaler === 1) S.scaler = DEFAULTS.scaler;
  }
  // эти настройки меняют цену кадра: после правки облегчение начинается заново, а Плеер может снова пробовать 4K
  const EASE_KEYS = ['degrain', 'degrainK', 'degrainDust', 'pilot', 'sharpMode', 'ml', 'fineOn', 'fine', 'volume', 'dehazeOn', 'autoEase', 'scaler', 'chroma', 'vibr', 'on', 'hdr', 'split',
    'sr', 'srPct1', 'srPct2', 'srPct4', 'srAuto', 'srWhere', 'srBlur', 'srTiles', 'aWhen', 'amode', 'aPick', 'asize', 'eOn', 'ePlans', 'eStyle',
    'frc', 'frcFps', 'frcHalf', 'rfDs', 'tlPct', 'tlMode', 'zn', 'nnFire', 'nnBlik', 'nnText', 'nnFace', 'nnUL', 'nnBig', 'zb',
    'xBloom', 'xStreak', 'xAfter', 'xHeat', 'xDirt', 'xRays'];
  function put(k, v) {
    const same = RAW[k] === v;
    RAW[k] = v; apply();
    if (!same && EASE_KEYS.includes(k)) easeChanged();
  }
  apply();

  // ---- что поднимается и уносится вместе с кнопкой группы ---------------------------------------------------------
  // остальное (конвейеры, текстуры, сети) создаётся по первому использованию
  const GROUP_RUN = {
    fine: {},
    extra: {},
    hdr: { stop() { if (!st) return; hdrFree(st); st.snd = null; if (st.frc) { st.frc.fin = null; st.frc.have = false; } } },
    hfx: { start: hfxStart, stop: hfxStop },
    smooth: { start: smoothStart, stop: smoothStop },
    nets: { stop() { if (st) { znFree(st); srFree(st); st.srOn = false; } } },
    anime: { stop() { if (st && st.an) { st.an.quit = false; anFree(st); } } },
  };
  const groupLive = new Set();
  function groupSync() {
    for (const id in GROUPS) {
      const on = groupOn(id);
      if (on === groupLive.has(id)) continue;
      if (on) { groupLive.add(id); GROUP_RUN[id].start?.(); }
      else { groupLive.delete(id); GROUP_RUN[id].stop?.(); easeChanged(); }
    }
  }
  // доп выключают: уносим всё, что подняли группы
  function groupsOff() { for (const id of groupLive) GROUP_RUN[id].stop?.(); groupLive.clear(); }

  function hfxStart() {
    document.addEventListener('mousemove', marksMouse, { capture: true, passive: true });
    document.documentElement.addEventListener('mouseleave', marksLeave);
    document.addEventListener('mousemove', dbgMouse, true);
    refreshMarks();
  }
  function hfxStop() {
    document.removeEventListener('mousemove', marksMouse, { capture: true });
    document.documentElement.removeEventListener('mouseleave', marksLeave);
    document.removeEventListener('mousemove', dbgMouse, true);
    lastMouse = null;
    marksMenuOff();
    if (dbgEl) dbgEl.style.display = 'none';
    if (!st) return;
    st.xp?.destroy(); st.xp = null;
    snapFree(st);
    st.dbgUv = null;
    if (st.frc) { st.frc.fin = null; st.frc.have = false; }
  }

  // давление на процессор и GPU от браузера (учитывает и температуру)
  let pressure = null;
  function smoothStart() {
    rfRefreshModels();
    try {
      if (typeof PressureObserver !== 'function') return;
      pressure = new PressureObserver((rec) => { const l = rec[rec.length - 1]; if (st && st.frc) st.frc.pressure = l.state; });
      pressure.observe('cpu', { sampleInterval: 2000 }).catch(() => {});
    } catch (e) { /* без наблюдателя */ }
  }
  function smoothStop() {
    pressure?.disconnect(); pressure = null;
    if (st && st.frc) { frcOff(st); frcFreeRes(st.frc); st.frc.pressure = ''; }
    rfStop();
    tlStop();
  }
