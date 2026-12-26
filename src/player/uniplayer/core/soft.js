//! мягкий переход: плеер уходит с фильма и встаёт на следующий в том же документе
    // ---------- один плеер на документ ----------
    // Первый фильм поднимается обычным start(). При уходе со страницы фильма плеер «паркуется» (park): видео стоит, поток выгружен,
    // фильма у плеера нет. На следующем фильме тот же S.host вставляется в новую страницу (remount). stop() + start() для этого не
    // годятся: слушатели document и window и таймеры остаются после stop(), а S.destroyed назад не сбрасывается.
    // Кто и когда это зовёт: адаптер сайта (api.soft, см. adapters/kinopub.js). Порядок действий в park() важен, не менять.
    function park() {
      S.gen++;                              // прерванные start()/remount() не должны объявить плеер готовым
      const art = S.art, v = S.video;
      if (art && v && !S.parked) {
        flushPosition(true, 'hide');        // место уходит сразу (sendBeacon); до первого play ничего не шлётся
        omDrop();
        try { if (art.fullscreen) art.fullscreen = false; } catch (e) { /* ignore */ }
        try { if (D.fullscreenElement && (D.fullscreenElement.contains(S.host) || S.host.contains(D.fullscreenElement))) D.exitFullscreen(); } catch (e) { /* ignore */ }
        try { if (D.pictureInPictureElement === v) D.exitPictureInPicture(); } catch (e) { /* ignore */ }
        closeMenus();
        try { v.pause(); } catch (e) { /* ignore */ }
      }
      S.parked = true;
      AW.ours = false;   // наша пауза относилась к этому фильму
      S.media = null; api.media = null; api.source = null;   // событие pause придёт позже, уже без фильма: место никому не припишется
      renderHead(null, true);                                 // название прошлого фильма не остаётся; уходящую шапку страницы не трогаем
      S.loadToken++; S.pending = null; S.warm = null; S.cold = false; S.coldSeek = null; clearTimeout(S.warmT); retryLater(null); refreshReset();
      try { netSave(); } catch (e) { /* уход не зависит от записи памяти */ }   // замер скорости линии, пока движок жив
      AQ.bans = 0; AQ.until = 0;             // запрет 4K после просьб видеокарты действует на фильм: загрузки страницы между фильмами больше нет
      const engine = S.engine;
      S.engine = null; S.engineType = null;
      if (engine) { try { S.dying = engine.destroy(); } catch (e) { warn('park', e); } }   // загрузка стоит, буфер освобождается
      S.subId = null; S.currentAudio = null; S.fsPending = null;
      S.played = false; S.started = false; S.armed = false;
      if (art) {
        try { art.subtitle.show = false; art.notice.show = ''; art.loading.show = false; } catch (e) { /* ignore */ }
        showMessage(null);
      }
      msPark();
      if (S.adapter && S.adapter.release) S.adapter.release();   // наблюдатель размера не держит старую страницу
      const was = api.claimed;
      api.claimed = false; api.ready = false;
      if (was) api.emit('destroy', {});      // допы встают на паузу и освобождают видеокарту
    }

    async function remount(adapter, media) {
      S.adapter = adapter;
      const mp = adapter.mountPoint();
      if (!mp || !mp.parent) throw new Error('нет места для плеера');
      for (const n of (mp.hide || [])) if (n) { n.style.setProperty('display', 'none', 'important'); n.setAttribute('data-up-hidden', '1'); }
      if (mp.before && mp.before.parentNode === mp.parent) mp.parent.insertBefore(S.host, mp.before); else mp.parent.appendChild(S.host);
      paintLook();
      if (mp.mount) mp.mount(S.host);
      S.parked = false; S.pending = null; S.warm = null; retryLater(null);
      S.started = false; S.played = false; S.coverGuard = false; S.lastSave = 0; S.refreshTries = 0; S.subId = null; S.armed = true;
      applySavedSettings();
      applyZoom();
      msResume();
      api.claimed = true;
      renderHead(media);   // до ожидания: иначе кадр с шапкой страницы и блоком прошлого фильма
      const gen = S.gen;
      const dying = S.dying;
      if (dying) { S.dying = null; if (typeof dying.then === 'function') await dying; }
      if (gen !== S.gen) return;
      await loadMedia(media, { first: true });
      if (gen !== S.gen) return;
      armWarm();
      // время и полоса Artplayer обновляются по событиям видео, а до первого play их нет: стираем цифры прошлого фильма
      try {
        const $t = S.art.template.$player.querySelector('.art-control-time');
        if ($t) $t.textContent = fmt(S.video.currentTime || 0) + ' / ' + fmt(S.video.duration || media.duration || 0);
        for (const n of S.art.template.$player.querySelectorAll('.art-progress-played, .art-progress-loaded')) n.style.width = '0%';
        const dot = S.art.template.$player.querySelector('.art-progress-indicator');
        if (dot) dot.style.left = '0%';
      } catch (e) { /* ignore */ }
      api.ready = true;
      api.emit('ready', api);
    }
