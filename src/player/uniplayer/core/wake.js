//! панель поверх фильма появляется, только когда мышь прошла расстояние, а не от случайного толчка
    // ---------- настройка wake: сколько пикселей пройти мышью, 0: сразу ----------
    // Пока фильм идёт и панель спрятана, движение мыши до плеера (Artplayer) не доходит, поэтому и курсор остаётся спрятанным.
    // Остановка дольше WAKE_GAP: следующее движение считаем с нуля, чтобы редкие толчки не складывались.
    const WAKE_GAP = 400;
    function bindWake(host) {
      let way = 0, x = 0, y = 0, t = -1e9;
      host.addEventListener('mousemove', (e) => {
        const need = store.get('wake', 80), shown = S.art.controls.show || S.art.template.$player.classList.contains('art-hover');
        if (!need || shown || e.buttons || S.video.paused) { t = -1e9; return; }
        way = e.timeStamp - t > WAKE_GAP ? 0 : way + Math.hypot(e.clientX - x, e.clientY - y);
        x = e.clientX; y = e.clientY; t = e.timeStamp;
        if (way < need) e.stopPropagation();
      }, true);
    }
