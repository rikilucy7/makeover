//! группы настроек: каждая прячется своим выключателем в Панели; спрятанная действует как заводская
  // RAW = что сохранено, S = что действует. Рендер, облегчение, клавиши и панели читают только S.
  // Все настройки вне групп — это кнопка ✦, она есть всегда.
  const GROUPS = {
    hdr: { flag: 'gHdr', btn: 'a-vxh', index: 12.2,
      keys: ['hdr', 'hdrStr', 'hdrFire', 'hdrGlow', 'hdrCeil', 'hdrIdle', 'hdrZone', 'hdrCs', 'hdrSnd', 'hdrSplit'] },
    hfx: { flag: 'gHfx', btn: 'a-vxe', index: 12.3, up: 'hdr',
      keys: ['xBloom', 'xBloomV', 'xStreak', 'xStreakV', 'xStreakL', 'xAfter', 'xAfterL', 'xHeat', 'xHeatV', 'xDirt', 'xDirtV', 'xRays', 'xRaysV', 'xRaysL', 'hdrPre', 'hdrMask', 'hdrRing'] },
    smooth: { flag: 'gSmooth', btn: 'a-vxf', index: 12.4,
      keys: ['frc', 'frcLast', 'frcFps', 'frcClean', 'frcAdj'] },
    extra: { flag: 'gExtra', btn: 'a-vxx', index: 12.05,
      keys: ['eOn', 'eWin', 'ePlans', 'eEye', 'eHdr', 'eDense', 'eApart', 'eTone', 'eGrab', 'eGrabC', 'eGrabHas', 'eStyle', 'eStyleK', 'eSaved'] },
    anime: { flag: 'gAnime', btn: 'a-vxa', index: 12.6, keys: ['aWhen', 'amode', 'asize', 'aPick', 'aSeen'] },
  };
  const groupOn = (id) => { const g = GROUPS[id]; return !!RAW[g.flag] && (!g.up || groupOn(g.up)); };
  // действует ли сама настройка: из спрятанной группы — нет, сколько её ни двигай
  const keyLive = (k) => Object.keys(GROUPS).every((id) => groupOn(id) || !GROUPS[id].keys.includes(k));
  // пересчитать действующие настройки из сохранённых
  function apply() {
    for (const k in DEFAULTS) S[k] = RAW[k];
    for (const id in GROUPS) {
      if (groupOn(id)) continue;
      for (const k of GROUPS[id].keys) S[k] = DEFAULTS[k];
    }
    if (!groupOn('anime')) S.aWhen = 0;              // заводское «само на аниме» без кнопки не работает: выключить его было бы нечем
  }
  // эти настройки меняют цену кадра: после правки облегчение начинается заново, а Плеер может снова пробовать 4K
  const EASE_KEYS = ['degrain', 'degrainK', 'degrainDust', 'pilot', 'volume', 'dehaze', 'autoEase', 'scaler', 'vibrance', 'on', 'hdr', 'split',
    'aWhen', 'amode', 'aPick', 'aSeen', 'asize', 'eOn', 'ePlans', 'eStyle',
    'frc', 'frcFps',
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
    extra: {},
    hdr: { stop() { if (!st) return; hdrFree(st); st.snd = null; if (st.frc) { st.frc.fin = null; st.frc.have = false; } } },
    hfx: { start: hfxStart, stop: hfxStop },
    smooth: { start: smoothStart, stop: smoothStop },
    anime: { stop() { anPillOff(); anEyeFree(st); if (st && st.an) { st.an.quit = false; anFree(st); } } },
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
    try {
      if (typeof PressureObserver !== 'function') return;
      pressure = new PressureObserver((rec) => { const l = rec[rec.length - 1]; if (st && st.frc) st.frc.pressure = l.state; });
      pressure.observe('cpu', { sampleInterval: 2000 }).catch(() => {});
    } catch (e) { /* без наблюдателя */ }
  }
  function smoothStop() {
    pressure?.disconnect(); pressure = null;
    if (st && st.frc) { frcOff(st); frcFreeRes(st.frc); st.frc.pressure = ''; }
    netStop();
  }
