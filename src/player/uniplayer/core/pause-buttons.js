//! центральные кнопки на паузе: прятать и показывать
    // ---------- центральные кнопки на паузе ----------
    // На паузе крупный значок по центру (Artplayer: .art-mask > .art-state) закрывает кадр. Через 2 с паузы он плавно
    // исчезает (opacity 0, pointer-events none: клик по центру идёт в видео), возвращается сразу, когда курсор входит в его
    // зону (прямоугольник значка +20 px: скрытый элемент событий не получает), и снова прячется через 1,5 с после ухода.
    // Фильм пошёл (.up-play): значок и −15 / +15 с исчезают вместе и сразу, даже под курсором. −15 / +15 с потом видны вместе с панелью, но не от
    // того движения, которым запустили (.up-run): мышь должна остановиться на RUN_REST и сдвинуться снова больше чем на RUN_MOVE.
    // Нижнюю панель не трогаем. Сенсорные экраны ((hover: none)) не прячем: там наведения нет.
    const PH_AFTER_PAUSE = 2000, PH_AFTER_LEAVE = 1500, PH_PAD = 20, RUN_REST = 400, RUN_MOVE = 12;
    const PH = { on: store.get('pausehide', true) !== false, since: null, hover: false, leftAt: 0, zone: null, timer: 0, move: null, run: null };

    function phZone(art, fresh) {
      if (PH.zone && !fresh) return PH.zone;
      const t = art.template, pr = t.$player.getBoundingClientRect();
      if (!pr.width) return PH.zone;
      // размер значка берём из вёрстки (offsetWidth не зависит от scale-анимации), к экрану приводим по отношению рамки маски
      const mw = t.$mask ? t.$mask.offsetWidth : 0;
      const k = mw ? pr.width / mw : 1;
      const ow = t.$state ? t.$state.offsetWidth : 0;
      const size = ow ? ow * k : (PH.zone ? PH.zone.size : 76 * k);
      const cx = pr.left + pr.width / 2, cy = pr.top + pr.height / 2, h = size / 2 + PH_PAD;
      const z = { l: cx - h, r: cx + h, t: cy - h, b: cy + h, size };
      if (S.skipEl && S.skipEl.firstChild) {   // кнопки −15 / +15 живут в той же зоне (прямоугольники скрытых кнопок в вёрстке остаются)
        const a = S.skipEl.firstChild.getBoundingClientRect(), c = S.skipEl.lastChild.getBoundingClientRect();
        if (a.width && c.width) { z.l = Math.min(z.l, a.left - PH_PAD); z.r = Math.max(z.r, c.right + PH_PAD); z.t = Math.min(z.t, a.top - PH_PAD, c.top - PH_PAD); z.b = Math.max(z.b, a.bottom + PH_PAD, c.bottom + PH_PAD); }
      }
      return (PH.zone = z);
    }

    function phTick(art) {
      const player = art.template.$player, v = S.video;
      const now = performance.now();
      const paused = v.paused;
      if (paused && player.classList.contains('up-play')) phRun(art, false);   // новая серия: видео встаёт без события pause
      if (!paused) PH.since = null; else if (PH.since == null) PH.since = now;
      const hide = PH.on && paused && now - PH.since >= PH_AFTER_PAUSE && !PH.hover && now - PH.leftAt >= PH_AFTER_LEAVE
        && !W.matchMedia('(hover: none)').matches;
      if (paused) phZone(art, true);
      if (hide !== player.classList.contains('up-pause-hide')) player.classList.toggle('up-pause-hide', hide);
    }

    // run: где и когда мышь двигалась последний раз с момента запуска; null: кнопки −15 / +15 с живут по обычным правилам
    function phRun(art, on) {
      const c = art.template.$player.classList;
      c.toggle('up-play', on);
      const run = on && !W.matchMedia('(hover: none)').matches;   // на сенсорном экране ждать движения мыши нечего: ±15 с живут вместе с панелью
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
      const tick = () => phTick(art);
      const onPause = () => { phRun(art, false); PH.since = performance.now(); tick(); };
      // playing приходит и после перемотки во время фильма: тогда кнопки под курсором не трогаем
      const onPlay = () => { PH.since = null; player.classList.remove('up-pause-hide'); if (!player.classList.contains('up-play')) phRun(art, true); };
      v.addEventListener('pause', onPause);
      v.addEventListener('play', onPlay);
      v.addEventListener('playing', onPlay);
      PH.since = v.paused ? performance.now() : null;
      PH.timer = setInterval(tick, 200);
      PH.move = (e) => {
        phRunMove(art, e);
        if (e.pointerType === 'touch') return;  // курсор отслеживаем и при игре: на паузе нужно знать, где он
        const z = phZone(art, false);
        const inside = !!z && e.clientX >= z.l && e.clientX <= z.r && e.clientY >= z.t && e.clientY <= z.b;
        if (inside) { PH.hover = true; PH.leftAt = performance.now(); tick(); }
        else if (PH.hover) { PH.hover = false; PH.leftAt = performance.now(); }
      };
      D.addEventListener('pointermove', PH.move, { capture: true, passive: true });
      PH.down = (e) => phRunMove(art, e);
      D.addEventListener('pointerdown', PH.down, { capture: true, passive: true });
      D.addEventListener('mouseleave', () => { if (PH.hover) { PH.hover = false; PH.leftAt = performance.now(); } });
      art.on('fullscreen', () => { PH.zone = null; });
      W.addEventListener('resize', () => { PH.zone = null; });
    }

    function setPauseHide(on) {
      PH.on = !!on;
      store.set('pausehide', PH.on);
      if (S.art && !S.destroyed) {
        phTick(S.art);
        S.art.notice.show = 'Кнопки на паузе: ' + (PH.on ? 'прятать' : 'не прятать');
      }
      return PH.on;
    }
