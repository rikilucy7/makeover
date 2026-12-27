//! отладка HDR под курсором (при включённой маске)
  // ---- отладка под курсором (при включённой маске HDR) ---------------------------------------------------------------
  let dbgEl = null;
  const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '–');
  const DBG_NAMES = ['L', 'B', 'C', 'H', 'MX', 'mean', 'clip', 'bright', 'edge', 'mxb', 'hotF', 'fireB', 'rise', 'hwr', 'hwb', 'bg', 'fireD', 'riseW', 'slow', 'ha',
    'th', 'pres', 'con', 'txt', 'spec', 'comp', 'mk', 'fireCtx', 'gate', 'loc', 'flash', 'mS', 'mDome', 'mFl', 'mFire', 'lvl', 'lvlS', 'g', 'fAtt', 'fAttT', 'c1', 'ring', 'dd', 'domeF', 'src'];
  function dbgLines(cur, v) {
    const [L, B, C, H, MX, mean, clip, bright, edge, mxb, hotF, fireB, rise, hwr, hwb, bg, fireD, riseW, slow, ha,
      th, pres, con, txt, spec, comp, mk, fireCtx, gate, loc, flash, mS, mDome, mFl, mFire, lvl, lvlS, g, fAtt, fAttT, c1, ring, dd, domeFv, src] = v;
    const worst = (arr) => arr.filter(([, x]) => x < 0.5).map(([n]) => n).join(', ') || 'все выше 0,5';
    return [
      `пиксель: L ${f2(L)} · B ${f2(B)} · макс.канал ${f2(MX)} · хрома ${f2(C)} · оттенок ${Math.round(H * 180 / Math.PI)}°`,
      `блок: средняя ${f2(mean)} · пик B ${f2(mxb)} · ярких ${f2(bright)} · выбитых ${f2(clip)} · перепады ${f2(edge)}`,
      `порог: «огонь/вспышка» ${f2(hdrLo(cur.T))}, «блик» ${f2(HDR_LOS)} · уровень пикселя ${f2(lvl)} / ${f2(lvlS)}`,
      `блики: пятно ${f2(th)} · скопление ${f2(pres)} · контраст ${f2(con)} · близко к белому ${f2(spec)} · компактность ${f2(comp)} (плотность ${f2(c1)} / окр. ${f2(hwb)}, полоса ${f2(ring)}) · не текст ${f2(1 - txt)} → ${f2(mk)} (карта ${f2(mS)})`,
      `  не прошло: ${worst([['пятно выше своего фона', th], ['скопление ярких', pres], ['контраст с окружением', con], ['близко к белому', spec], ['компактность (не полоса)', comp], ['не текст', 1 - txt]])}`,
      `огонь: блок-огонь ${f2(fireB)} · плотность вокруг ${f2(fireD)} → ${f2(fireCtx)} (карта ${f2(mFire)})`,
      `вспышка: рост блока ${f2(rise)} (медленный фон ${f2(slow)}) → ${f2(loc)} · скачок блока ${f2(hotF)}, вокруг ${f2(riseW)} → окрестность ${f2(gate)} · источник (плотность выбитых вокруг) ${f2(src)} → ${f2(flash)} (карта ${f2(mFl)})`,
      `купол: глубина ${f2(dd)} бл. от края яркого пятна → доля подъёма ×${f2(domeFv)}`,
      `ослабление по площади: огонь ×${f2(fAtt)} · вспышка ×${f2(fAttT)} · итоговое усиление ×${f2(g)}`,
    ];
  }
  function drawDbg(cur) {
    if (!S.hdr || !S.hdrMask || !cur.dbgUv || !cur.dbgVals) { if (dbgEl) dbgEl.style.display = 'none'; return; }
    if (!dbgEl) {
      dbgEl = document.createElement('pre');
      dbgEl.style.cssText = 'position:fixed;z-index:2147483000;pointer-events:none;margin:0;padding:6px 8px;border-radius:var(--rk-r-xs);background:rgba(0,0,0,.78);color:#e8e8e8;font:11px/1.35 ui-monospace,Menlo,monospace;white-space:pre-wrap;width:max-content;max-width:min(640px,90vw)';
      document.body.appendChild(dbgEl);
    }
    const lines = dbgLines(cur, cur.dbgVals);
    dbgEl.textContent = lines.join('\n');
    const r = cur.canvas.getBoundingClientRect();
    dbgEl.style.display = 'block';
    dbgEl.style.left = Math.max(4, Math.min(innerWidth - 660, r.left + 8)) + 'px';
    dbgEl.style.top = Math.max(4, r.top + 8) + 'px';
  }
  // слушатель вешает группа «Эффекты HDR» (groups.js)
  function dbgMouse(e) {
    if (!st || st.dead || !S.hdr || !S.hdrMask) { if (dbgEl) dbgEl.style.display = 'none'; return; }
    const r = st.canvas.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom || r.width < 2) { st.dbgUv = null; if (dbgEl) dbgEl.style.display = 'none'; return; }
    st.dbgUv = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    kick();
  }

