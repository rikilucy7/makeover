//! возврат после далёкой перемотки: кнопка «Вернуться на …», метка прежнего места на полосе, промах мимо открытого окна не мотает
    // base: где были перед нажатием; back: куда возвращать (null: некуда), после нескольких прыжков подряд это первое место;
    // at и held: когда нажали и держат ли полосу; miss: нажатие только закрывает окно; seen: сколько секунд посмотрели на новом месте
    const JB = { base: 0, back: null, at: -1e9, held: false, miss: false, seen: 0, prev: null, box: null, mark: null, off: null };
    const JB_FAR = 60, JB_SHOW = 8000;   // с и мс: какой прыжок далёкий (столько же смотрим до «остались здесь»), сколько видна кнопка; погасла насовсем, дальше только метка

    function buildJumpBack(art) {
      const { $player, $bottom, $progress } = art.template;
      JB.box = el('button', { class: 'up-as up-jb', type: 'button' });
      JB.box.hidden = true;
      JB.box.addEventListener('click', () => { JB.box.blur(); jbReturn(); });
      JB.box.addEventListener('animationend', () => JB.box.classList.add('up-as-dim'));   // срок ведёт сама полоска: под курсором стоит
      overVideo(JB.box);
      $player.appendChild(JB.box);
      JB.mark = el('i', { class: 'up-jb-mark' });
      JB.mark.hidden = true;
      JB.mark.addEventListener('click', jbReturn);
      // курсор на булавке: подсказка времени прилипает к её месту, а не едет за курсором
      JB.mark.addEventListener('mousemove', (e) => {
        const r = JB.mark.getBoundingClientRect();
        e.stopPropagation();
        $progress.dispatchEvent(new PointerEvent('mousemove', { clientX: r.left + r.width / 2, clientY: e.clientY }));
      });
      overVideo(JB.mark);
      $progress.querySelector('.art-control-progress-inner').appendChild(JB.mark);
      // окна закрываются на pointerdown документа, поэтому, открыты ли они, смотрим раньше: на window
      const down = (e) => {
        const bar = $progress.contains(e.target);
        JB.miss = bar && (S.host.classList.contains('up-menu-open') || !!S.host.querySelector('.up-ext.open'));
        JB.held = bar && !JB.miss;
        if (JB.held) jbFrom();
      };
      const up = () => { if (JB.held) { JB.held = false; JB.at = performance.now(); } };
      const ends = ['pointerup', 'pointercancel'];
      W.addEventListener('pointerdown', down, true);
      for (const n of ends) W.addEventListener(n, up, true);
      JB.off = () => { W.removeEventListener('pointerdown', down, true); for (const n of ends) W.removeEventListener(n, up, true); };
      // Artplayer слушает саму полосу: промах останавливаем на её родителе, когда меню уже увидели свой click
      for (const n of ['mousedown', 'click', 'touchstart']) $bottom.addEventListener(n, (e) => { if (JB.miss && $progress.contains(e.target)) e.stopPropagation(); }, true);
      art.on('video:seeking', jbSeek);
      art.on('video:timeupdate', jbTick);
    }
    // сейчас человек перемотает полосой или цифрой: запомнить, откуда
    function jbFrom() { JB.base = S.video.currentTime; JB.at = performance.now(); }
    function jbSeek() {
      const t = S.video.currentTime;
      JB.prev = null;
      if (!S.started || !(JB.held || performance.now() - JB.at < 1500)) return;
      if (JB.back == null) JB.back = JB.base;
      // этим же нажатием далеко не ушли или сами попали обратно
      if (Math.abs(t - JB.back) <= (JB.back === JB.base ? JB_FAR : 3)) { jbClear(); return; }
      JB.seen = 0;
      JB.box.textContent = blind() ? 'Вернуться назад' : 'Вернуться на ' + fmt(JB.back);
      const left = el('i');
      left.style.animationDuration = JB_SHOW + 'ms';
      JB.box.append(left);
      JB.box.classList.remove('up-as-dim');
      JB.box.hidden = JB.mark.hidden = false;
      JB.mark.style.left = JB.back / S.video.duration * 100 + '%';
    }
    function jbTick() {
      const v = S.video, t = v.currentTime, d = t - JB.prev;
      if (JB.back == null || v.seeking) return;
      if (JB.prev != null && d > 0 && d < 3 && (JB.seen += d) >= JB_FAR) { jbClear(); return; }
      JB.prev = t;
    }
    function jbClear() {
      JB.back = JB.prev = null; JB.seen = 0; JB.at = -1e9;
      if (JB.box) JB.box.hidden = JB.mark.hidden = true;
    }
    function jbReturn() {
      const to = JB.back, ended = S.video.ended;
      if (to == null) return;
      jbClear();
      S.video.currentTime = to;
      if (ended) S.video.play().catch(() => {});
    }
    // промахнулись в самый конец: серию досмотренной не считаем и следующую не включаем
    const jbMissedEnd = () => JB.back != null && JB.seen < 3;
    function jbKey() {
      if (JB.back == null || S.host.classList.contains('up-menu-open') || JB.box.classList.contains('up-as-dim')) return false;
      jbReturn();
      return true;
    }
