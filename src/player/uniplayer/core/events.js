//! события <video> и плеера
    // ---------- события плеера ----------
    // серия досмотрена (конец видео или уход с титров): сайту сообщаем один раз
    function markEnded() {
      const m = S.media;
      if (!m || AS.ended === m.id) return;
      AS.ended = m.id;
      if (S.adapter.onEnded) { try { S.adapter.onEnded(m); } catch (e) { warn('onEnded', e); } }
    }
    function bindPlayerEvents(art) {
      const v = S.video;
      v.addEventListener('play', () => { S.played = true; S.wantPlay = true; if (S.cold) { S.cold = false; api.emit('started', { media: S.media }); } });   // до первого запуска колесо листает страницу
      art.on('video:timeupdate', () => flushPosition(false, 'time'));
      art.on('video:timeupdate', asTick);
      art.on('video:playing', asLoad);
      for (const ev of ['loadedmetadata', 'timeupdate', 'progress']) art.on('video:' + ev, drawStart);   // после самого Artplayer: он пишет 00:00
      art.on('video:pause', () => { if (S.started) flushPosition(true, 'pause'); });   // до первого воспроизведения позицию не шлём (родной тоже)
      v.addEventListener('pause', () => { S.wantPlay = false; });
      art.on('video:seeked', () => flushPosition(true, 'seeked'));
      art.on('video:playing', () => {
        if (!S.started) { S.started = true; S.startedAt = performance.now(); if (S.engine) S.engine.boost(); omRefresh(); }
      });
      art.on('video:play', () => { if (S.engine && !S.started) S.engine.boost(); if (!S.coverGuard) hideCover(); });
      art.on('video:playing', () => { if (!S.coverGuard) hideCover(); });
      // лоадер Artplayer: до первого play его нет вообще (обложка с кнопкой), после клика он виден, пока грузится поток, и гаснет на playing.
      // Artplayer включает его на loadstart, на waiting/seeking и в `set url('')` при создании (асинхронно) и гасит только на canplay;
      // при «по клику» поток не грузится, canplay не будет, и лоадер крутился бесконечно. Поэтому сам `show` фильтруется: пока обложка
      // ждёт клика, включить его нельзя.
      const ld = art.loading;
      let sd = null;
      for (let o = ld; o && !sd; o = Object.getPrototypeOf(o)) sd = Object.getOwnPropertyDescriptor(o, 'show') || null;   // accessor лежит на базовом классе компонентов
      if (sd && sd.set) {
        Object.defineProperty(ld, 'show', { configurable: true, enumerable: sd.enumerable, get: sd.get, set(v) { sd.set.call(this, !!v && !coverIdle()); } });
      } else warn('лоадер Artplayer: show не переопределить');
      quietLoading();
      art.on('video:playing', () => { art.loading.show = false; });
      art.on('video:ended', () => {
        if (jbMissedEnd()) return;
        flushPosition(true, 'ended');
        markEnded();
        if (!AS.busy && S.media && S.media.hasNext && S.media.forward) goNext(0, 1);   // busy: следующую уже включает пропуск титров
      });
      const quiet = () => S.host.classList.toggle('up-vol-low', v.volume < 0.5);   // значок громкости: одна волна или две
      quiet();
      art.on('video:volumechange', () => { store.set('vol', v.volume); store.set('muted', v.muted); quiet(); });
      art.on('video:loadedmetadata', () => { renderMarks(S.media); updateQualityLabel(); });
      art.on('fullscreen', (on) => {
        applyZoom();
        api.emit('fullscreen', { on });
        if (S.adapter.onFullscreen) S.adapter.onFullscreen(S.media, on, S.fsPending);
        if (!on) closeMenus();
      });
      applyZoom();
      W.addEventListener('resize', applyZoom);
      W.addEventListener('pagehide', () => flushPosition(true, 'hide'));
      D.addEventListener('visibilitychange', () => { if (D.visibilityState === 'hidden') flushPosition(true, 'hide'); });
      // оболочка отслеживает изменение качества у ABR
      setInterval(() => { if (S.engine && S.media) updateQualityLabel(); }, 2000);
    }

    // Тема сайта (krasview-theme) увеличивает интерфейс через CSS zoom на <body>. Внутри такого zoom размеры из
    // getBoundingClientRect и clientX расходятся (клик по полосе перематывает не туда, полный экран мельчает).
    // Поэтому у плеера зум нейтрализуем (1/z), а размеры его интерфейса масштабируем сами через --up-ui.
    function applyZoom() {
      const host = S.host;
      if (!host) return;
      let z = 1;
      try { z = parseFloat(W.getComputedStyle(D.body).zoom) || 1; } catch (e) { /* ignore */ }
      if (Math.abs(z - 1) < 0.01) { host.style.removeProperty('zoom'); host.style.setProperty('--up-ui', '1'); }
      else { host.style.zoom = String(1 / z); host.style.setProperty('--up-ui', String(z)); }
    }
