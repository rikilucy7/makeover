//! главный цикл
  // ======================================================================
  // Главный цикл (каждые TICK_MS)
  // ======================================================================
  function loop() {
    if (!F) return;
    const v = F.video;
    if (!(S.zoom || S.ambi) || v.paused || v.ended || document.hidden) return;
    const now = performance.now();
    if (F.cutWait && now - F.cutAt >= CUT_GAP) cutNow(now, F.cutWait === 'flow');
    const L = layers();
    // Кадр закрывает весь плеер (V.full): подсветка не рисуется (drawAmbi/drawSoft выходят), значит и выборка кадра для неё не нужна.
    // Раньше softDue оставался true (sf.t не ставится, пока не рисуем), и каждый тик (10 Гц) делался drawImage(video) = чтение кадра с GPU (~6 п.п. ядра).
    // Остаётся только поиск вшитых полос (раз в DETECT_MS): они меняют геометрию и могут снять V.full.
    const Vf = S.ambi ? vis() : null;
    const full = !!Vf && Vf.full;
    // Поиск полос, замер сцены и мягкий слой делят один образец и берутся не чаще раза в SAMPLE_MS (раньше у каждого свой срок: ~5-6 образцов/с)
    const gate = now - F.sampT >= SAMPLE_MS - 20;
    const detDue = gate && !F.cors && now - F.detT >= DETECT_MS;
    const statDue = gate && !F.cors && S.ambi && !full && now - F.statT >= STAT_MS;
    const sf = F.soft;
    const softDue = gate && L.soft && !full && (!sf.t || now - sf.t >= SOFT_MS);
    const basicDue = L.basic && !full;   // запасной 2D-слой плавный только на каждом тике
    if (detDue || statDue || softDue || basicDue) {
      // запасной слой берёт образец на каждом тике и срок остальных не сдвигает: иначе без WebGPU замер сцены, поиск полос и мягкий слой не шли вовсе
      if (detDue || statDue || softDue) F.sampT = now;
      if (!sample()) { F.sampT = 0; return; }
      let img = null;
      if (detDue || statDue) {
        try { img = sCtx.getImageData(0, 0, sCv.width, sCv.height); }
        catch (e) { F.cors = true; }   // CORS: только пропорции
      }
      if (img && detDue) { F.detT = now; detectStep(now, img); }
      if (img && statDue) statStep(img.data, sCv.width, sCv.height, now, false);
    }
    if (S.ambi) {
      adaptTick(now);
      F.prov.classList.toggle('kf-covered', full);
      if (basicDue) drawAmbi(now, F.softCut);
      // смену сцены заметили только здесь (нет «Продолжения кадра» или сменился лишь цвет): быстрое перетекание вместо секундного
      const quick = F.softCut && L.soft && !full;
      F.softCut = false;
      if (softDue || quick) drawSoft(now, false, quick ? CUT_FADE : SOFT_FADE);
      if (!full) applyLook(now);
      if (!v.requestVideoFrameCallback) contTick(false);
    }
  }
