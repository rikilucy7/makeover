//! центральные кнопки на паузе: прятать и показывать
    // ---------- центральные кнопки: ▶ и −15 / +15 с ----------
    // На паузе прячутся и появляются вместе со всем, что поверх кадра: общий признак покоя .up-idle (bindIdle в fps.js). Настройка pausehide = .up-pause-hide,
    // без неё на паузе они стоят всегда. Сенсорные экраны ((hover: none)) не прячем: там наведения нет.
    // Фильм пошёл (.up-play): значок и −15 / +15 с исчезают вместе и сразу, даже под курсором. −15 / +15 с потом видны вместе с панелью, но не от
    // того движения, которым запустили (.up-run): мышь должна остановиться на RUN_REST и сдвинуться снова больше чем на RUN_MOVE.
    const RUN_REST = 400, RUN_MOVE = 12;
    const PH = { move: null, run: null };
    const noHover = () => W.matchMedia('(hover: none)').matches;
    const phMark = () => S.host.classList.toggle('up-pause-hide', store.get('pausehide', true) !== false && !noHover());

    // run: где и когда мышь двигалась последний раз с момента запуска; null: кнопки −15 / +15 с живут по обычным правилам
    function phRun(art, on) {
      const c = art.template.$player.classList;
      c.toggle('up-play', on);
      const run = on && !noHover();   // на сенсорном экране ждать движения мыши нечего: ±15 с живут вместе с панелью
      c.toggle('up-run', run);
      PH.run = run ? { at: performance.now(), x: null, y: null } : null;
    }
    function phRunMove(art, e) {
      const r = PH.run, now = performance.now();
      if (!r) return;
      const rested = now - r.at >= RUN_REST;
      if (e.type === 'pointerdown' ? e.pointerType === 'touch' && rested : rested && r.x != null && Math.hypot(e.clientX - r.x, e.clientY - r.y) > RUN_MOVE) {
        PH.run = null;
        art.template.$player.classList.remove('up-run');
        return;
      }
      if (e.type === 'pointerdown') return;
      if (r.x == null || !rested) { r.x = e.clientX; r.y = e.clientY; }
      if (!rested) r.at = now;
    }

    function bindPauseHide(art) {
      const v = S.video, player = art.template.$player;
      phMark();
      v.addEventListener('pause', () => phRun(art, false));
      v.addEventListener('emptied', () => { if (v.paused) phRun(art, false); });   // новая серия: видео встаёт без события pause
      // playing приходит и после перемотки во время фильма: тогда кнопки под курсором не трогаем
      const onPlay = () => { if (!player.classList.contains('up-play')) phRun(art, true); };
      v.addEventListener('play', onPlay);
      v.addEventListener('playing', onPlay);
      PH.move = (e) => phRunMove(art, e);
      for (const n of ['pointermove', 'pointerdown']) D.addEventListener(n, PH.move, { capture: true, passive: true });
    }

    function setPauseHide(on) {
      store.set('pausehide', !!on);
      if (S.art && !S.destroyed) {
        phMark();
        S.art.notice.show = 'Кнопки на паузе: ' + (on ? 'прятать' : 'не прятать');
      }
      return !!on;
    }
