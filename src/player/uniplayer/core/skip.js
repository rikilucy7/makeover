//! крупные кнопки на кадре: −15 / +15 с и серии
    // ---------- кнопки −15 / +15 с и серии ----------
    const SKIP_SEC = 15;
    function skipBy(art, d) {
      const v = S.video;
      if (!v || !(v.readyState > 0 || v.duration > 0)) return;
      const t = Math.min((v.duration || 1e9) - 0.5, Math.max(0, seekBase() + d));
      art.currentTime = t;   // паузу не трогаем: играло, играет дальше; на паузе остаётся на паузе
      secNote(d, t);
    }
    // нажатие на кнопку поверх кадра не должно дойти до плеера: ни пауза по клику, ни полный экран по двойному клику
    function overVideo(n) {
      for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick', 'contextmenu', 'touchstart']) n.addEventListener(ev, (e) => e.stopPropagation());
    }
    // крупные кнопки по бокам от центральной: предыдущая серия, −15, +15, следующая серия. Место под центральную держит .up-skip-gap
    function buildSkip(art) {
      const wrap = el('div', { class: 'up-skip' });
      const mk = (cls, title, icon, click) => {
        const b = el('button', { class: 'up-skip-b ' + cls, type: 'button', title, 'aria-label': title }, icon);
        overVideo(b);
        b.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); click(); b.blur(); });
        wrap.appendChild(b);
        return b;
      };
      const prev = mk('up-skip-ep up-off', 'Предыдущая серия (P)', ICON.prev, () => goNext(1, 0));
      mk('up-skip-s', 'Назад на ' + SKIP_SEC + ' секунд', ICON.skipBack, () => skipBy(art, -SKIP_SEC));
      wrap.appendChild(el('span', { class: 'up-skip-gap' }));
      mk('up-skip-s', 'Вперёд на ' + SKIP_SEC + ' секунд', ICON.skipFwd, () => skipBy(art, SKIP_SEC));
      const next = mk('up-skip-ep up-off', 'Следующая серия (N)', ICON.next, () => goNext(0, 0));
      art.template.$player.appendChild(wrap);
      S.skipEl = wrap;
      S.bigEp = { prev, next };
    }
