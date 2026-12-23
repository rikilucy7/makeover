//! кнопки −15 / +15 с
    // ---------- кнопки −15 / +15 с ----------
    const SKIP_SEC = 15;
    function skipBy(art, d) {
      const v = S.video;
      if (!v || !(v.readyState > 0 || v.duration > 0)) return;
      const t = Math.min((v.duration || 1e9) - 0.5, Math.max(0, seekBase() + d));
      art.currentTime = t;   // паузу не трогаем: играло, играет дальше; на паузе остаётся на паузе
      art.notice.show = (d > 0 ? '+' : '−') + Math.abs(d) + ' с  ·  ' + fmt(t);
    }
    function buildSkip(art) {
      const wrap = el('div', { class: 'up-skip' });
      const mk = (d) => {
        const b = el('button', { class: 'up-skip-b', type: 'button', title: (d < 0 ? 'Назад на ' : 'Вперёд на ') + SKIP_SEC + ' с', 'aria-label': (d < 0 ? 'Назад на ' : 'Вперёд на ') + SKIP_SEC + ' секунд' }, d < 0 ? ICON.skipBack : ICON.skipFwd);
        // событие не должно дойти до плеера: ни пауза по клику, ни полный экран по двойному клику
        for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick', 'contextmenu', 'touchstart']) b.addEventListener(ev, (e) => e.stopPropagation());
        b.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); skipBy(art, d * SKIP_SEC); b.blur(); });
        return b;
      };
      wrap.append(mk(-1), mk(1));
      art.template.$player.appendChild(wrap);
      S.skipEl = wrap;
    }
