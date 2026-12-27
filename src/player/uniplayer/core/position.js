//! сохранение позиции просмотра
    // ---------- позиция ----------
    // от какой секунды считать «±N секунд»: пока идёт прогрев, у <video> ещё ноль
    const seekBase = () => (S.cold && !S.video.readyState ? (S.coldSeek != null ? S.coldSeek : S.startAt || 0) : S.video.currentTime);
    function flushPosition(force, why) {
      const v = S.video;
      if (!S.media || !S.adapter.savePosition || !v || S.pending || !S.played) return;   // ни разу не запускали: ничего не пишем
      const t = omPos(v.currentTime);   // «Как было в оригинале» отматывает назад: место остаётся там, докуда досмотрели
      if (!(t > 1)) return;
      if (!force && Math.abs(t - S.lastSave) < 5) return;
      S.lastSave = t;
      try { S.adapter.savePosition(S.media, t, v.duration || S.media.duration || 0, why || (force ? 'force' : 'time')); } catch (e) { warn('savePosition', e); }
      if (why === 'pause' || why === 'hide' || why === 'switch') lfSave(S.media, t);
    }
