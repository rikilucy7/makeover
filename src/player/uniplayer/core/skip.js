//! кнопки −15 / +15 с на кадре
    // ---------- кнопки −15 / +15 с ----------
    const SKIP_SEC = 15;
    // зажать кнопку и тянуть от центра: шаги растут; обратно за начало: отмена. PULL_PX: сколько тянуть на один шаг
    const PULL_STEPS = [SKIP_SEC, 20, 30, 45, 60, 90, 120, 180, 300, 600], PULL_PX = 32;
    const pullText = (sec) => (sec < 60 ? sec + ' с' : String(sec / 60).replace('.', ',') + ' мин');
    const skipTarget = (d) => Math.min((S.video.duration || 1e9) - 0.5, Math.max(0, seekBase() + d));
    function skipBy(art, d) {
      const t = skipTarget(d);
      art.currentTime = t;   // паузу не трогаем: играло, играет дальше; на паузе остаётся на паузе
      secNote(d, t);
    }
    // нажатие на кнопку или текст поверх кадра не должно дойти до плеера: ни пауза по клику, ни полный экран по двойному клику
    function overVideo(n) {
      for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart', 'touchend']) n.addEventListener(ev, (e) => e.stopPropagation());
    }
    // −15 и +15 по бокам от центральной кнопки. Место под неё держит .up-skip-gap
    function buildSkip(art) {
      const wrap = el('div', { class: 'up-skip' }), player = art.template.$player;
      const big = el('div', { class: 'up-pull-n' }), num = el('b'), to = el('span');
      big.append(num, to);
      const mk = (word, side, icon, dir) => {
        const title = word + ' на ' + SKIP_SEC + ' секунд. Зажмите и тяните ' + side + ', чтобы больше';
        const b = el('button', { class: 'up-skip-b', type: 'button', title, 'aria-label': title }, icon);
        let x0 = null, sec = 0, pulled = false;   // sec: сколько выбрано (0 = отмена); pulled: был жест, щелчок после него не считается
        const show = () => {
          num.textContent = sec ? (dir > 0 ? '+' : '−') + pullText(sec) : 'Отмена';
          to.textContent = sec ? fmt(skipTarget(dir * sec)) : '';
        };
        const stop = () => { x0 = null; player.classList.remove('up-pull'); b.classList.remove('up-pull-on'); };
        b.addEventListener('pointerdown', (e) => {
          if (e.button) return;
          x0 = e.clientX; sec = SKIP_SEC; pulled = false;
          b.setPointerCapture(e.pointerId);
        });
        b.addEventListener('pointermove', (e) => {
          if (x0 == null) return;
          const k = (e.clientX - x0) * dir / PULL_PX;
          if (!pulled && Math.abs(k) < 0.5) return;   // дрожание руки при обычном щелчке
          pulled = true;
          sec = k < -0.5 ? 0 : PULL_STEPS[Math.min(PULL_STEPS.length - 1, Math.max(0, Math.floor(k)))];
          player.classList.add('up-pull'); b.classList.add('up-pull-on');
          show();
        });
        b.addEventListener('pointerup', () => { if (x0 != null && pulled && sec) skipBy(art, dir * sec); stop(); });
        b.addEventListener('lostpointercapture', stop);
        b.addEventListener('click', () => { if (!pulled) skipBy(art, dir * SKIP_SEC); pulled = false; b.blur(); });
        return b;
      };
      wrap.append(mk('Назад', 'влево', rkIcon('skipBack'), -1), el('span', { class: 'up-skip-gap' }), mk('Вперёд', 'вправо', rkIcon('skipFwd'), 1), big);
      overVideo(wrap);
      player.appendChild(wrap);
      S.skipEl = wrap;
    }
