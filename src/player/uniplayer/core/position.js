//! сохранение позиции просмотра
    // ---------- позиция ----------
    // от какой секунды считать «±N секунд»: пока идёт прогрев, у <video> ещё ноль
    const seekBase = () => (S.cold && !S.video.readyState ? (S.coldSeek != null ? S.coldSeek : S.startAt || 0) : S.video.currentTime);
    // длительность: пока поток не открыт, та, что назвал сайт
    const span = () => { const d = S.video.duration; return d > 0 ? d : (S.media && S.media.duration) || 0; };
    // Artplayer ставит полосу и время по <video>, а до первого кадра там пусто или ноль: сами держим место, откуда фильм начнётся
    function drawStart() {
      if (S.started || !S.media || S.destroyed) return;
      const art = S.art, t = here(), d = span(), time = art.template.$player.querySelector('.art-control-time');
      if (time) time.textContent = [t, d].map(art.constructor.utils.secondToTime).join(' / ');
      art.emit('setBar', 'played', d > 0 ? Math.min(1, t / d) : 0);
      tlTick();
    }
    // место кружка на полосе для CSS: Artplayer пишет его прямо в left, а у краёв кружок надо придержать внутри полосы
    function bindKnob(art) {
      const knob = art.template.$progress.querySelector('.art-progress-indicator');
      art.on('setBar', (type, part) => { if (type === 'played') knob.style.setProperty('--up-at', 100 * part + '%'); });
    }
    function flushPosition(force, why) {
      const v = S.video;
      if (!S.media || !S.adapter.savePosition || !v || S.pending || !S.played) return;   // ни разу не запускали: ничего не пишем
      if (AS.ended === S.media.id) return;   // уже «просмотрено»: место с титров не должно это затереть
      const t = omPos(v.currentTime);   // «Как было в оригинале» отматывает назад: место остаётся там, докуда досмотрели
      if (!(t > 1)) return;
      if (!force && Math.abs(t - S.lastSave) < 5) return;
      S.lastSave = t;
      try { S.adapter.savePosition(S.media, t, v.duration || S.media.duration || 0, why || (force ? 'force' : 'time')); } catch (e) { warn('savePosition', e); }
      if (why === 'pause' || why === 'hide' || why === 'switch') lfSave(S.media, t);
    }
