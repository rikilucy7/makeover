//! строка в правом верхнем углу, когда фильм идёт быстрее, чем скачивается
    // Скорость: байты, принятые за последние 8 с, пока что-то качается (сорванная загрузка, ждущая повтора, это тоже «качается», со скоростью 0).
    // Зажигается, если 8 с подряд меньше нужного фильму; гаснет, когда 4 с не меньше 1,1 нужного или качать нечего; горит не меньше 5 с.
    // Движок без net() (Shaka) строки не даёт. Видна только без панели в углу: та показывает то же самое (fps.js).
    const NW = { el: null, timer: 0, marks: [], idle: 0, on: false, speed: 0, okAt: 0, since: 0 };
    const NW_SPAN = 8000, NW_OK = 4000, NW_MIN = 5000;
    // сколько бит в секунду нужно, чтобы фильм не догонял закачку
    const needBits = (st) => st.bitrate * Math.max(0.25, Math.abs(S.video.playbackRate || 1));
    const netSpeedText = () => (NW.speed >= 1000 ? mbit(NW.speed) + ' Мбит/с' : 'Нет сети');
    const enoughText = (st) => 'хватит на ' + fmt(st.buffer);
    function nwSet(on, st) {
      if (on === NW.on) return;
      NW.on = on; NW.okAt = 0; NW.since = performance.now();
      NW.el.classList.toggle('up-nw-on', on);
      if (on) jrPut({ что: 'сеть не тянет', скорость: Math.round(NW.speed), нужно: Math.round(needBits(st)), запас: Math.round(st.buffer) });
      else jrPut({ что: 'сеть справляется' });
    }
    function nwReset() { NW.marks.length = 0; NW.idle = 0; if (NW.el) nwSet(false); }
    function nwTick() {
      if (D.hidden) { NW.marks.length = 0; return; }
      const eng = S.engine, net = eng && eng.net && eng.net(), st = net && eng.autoState();
      // пока на экране кружок загрузки с подписью, строку прячет CSS: счёт идёт дальше, иначе на рывками идущем фильме она не зажглась бы
      if (!st || !st.bitrate || !S.started || S.video.ended || S.host.classList.contains('up-cv-on') || store.get('netWarn', true) === false) return nwReset();
      const now = performance.now(), m = NW.marks;
      // одна пустая секунда между кусками счёт не обрывает
      NW.idle = net.busy || net.stalled ? 0 : NW.idle + 1;
      if (NW.idle > 1) m.length = 0; else m.push([now, net.bytes]);
      while (m.length > 2 && now - m[1][0] >= NW_SPAN) m.shift();
      const span = m.length ? now - m[0][0] : 0, need = needBits(st);
      NW.speed = span ? (net.bytes - m[0][1]) * 8000 / span : 0;
      if (!NW.on) { if (span >= NW_SPAN - 100 && NW.speed < need) nwSet(true, st); }
      else {
        NW.okAt = !m.length || NW.speed >= need * 1.1 ? NW.okAt || now : 0;
        if (NW.okAt && now - NW.okAt >= NW_OK && now - NW.since >= NW_MIN) nwSet(false);
      }
      if (!NW.on) return;
      const [speed, rest] = NW.el.children;
      speed.textContent = netSpeedText();
      rest.textContent = (NW.speed >= 1000 ? ' из ' + mbit(need) : '') + ' · ' + enoughText(st);
    }
    function bindNetWarn(art) {
      NW.el = el('div', { class: 'up-nw', 'aria-hidden': 'true' }, '<b></b><span></span>');
      art.template.$player.appendChild(NW.el);
      NW.on = false; NW.marks.length = 0;
      S.video.addEventListener('emptied', nwReset);
      clearInterval(NW.timer);
      NW.timer = setInterval(() => { if (!S.destroyed) nwTick(); }, 1000);
    }
