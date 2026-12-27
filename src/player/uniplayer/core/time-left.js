//! «осталось N мин · до HH:MM» и «Скрыть время»
    // ---------- «Скрыть время» (GM-ключ hideTime) ----------
    // Щелчок по времени убирает всё, по чему видно, какое место фильма идёт: полосу, время, «осталось», время в подсказках перемотки
    // и на обложке. На их месте кнопка «Показать время». Выбор запоминается
    const blind = () => store.get('hideTime', false) === true;
    // подсказка перемотки: «−15 с · 1:02:03», а при скрытом времени только «−15 с»
    const seekNote = (what, t) => { S.art.notice.show = blind() ? what : what + '  ·  ' + fmt(t); };
    const secNote = (d, t) => seekNote((d > 0 ? '+' : '−') + Math.abs(d) + ' с', t);
    function setHideTime(on) {
      store.set('hideTime', !!on);
      if (!S.art || S.destroyed) return;
      S.host.classList.toggle('up-blind', !!on);
      if (S.cover) coverResume(S.cover);
      TL.sig = '';
      tlTick();
    }
    function bindHideTime(art) {
      art.controls.add({
        name: 'showtime', position: 'left', index: 36, html: '',
        mounted: ($el) => {
          $el.classList.add('art-control-showtime');
          $el.innerHTML = ICON.eye + '<span>Показать время</span>';
          $el.title = 'Вернуть полосу, время и сколько осталось';
          $el.addEventListener('click', (e) => { e.stopPropagation(); setHideTime(false); });
        },
      });
      for (const n of [art.template.$player.querySelector('.art-control-time'), TL.el]) {
        if (!n) continue;
        n.classList.add('up-hidetime');
        n.title = 'Нажмите, чтобы скрыть время и полосу: не будет видно, сколько прошло и сколько осталось';
        n.addEventListener('click', (e) => { e.stopPropagation(); setHideTime(true); });
      }
      S.host.classList.toggle('up-blind', blind());
    }
    // ---------- «осталось N мин · до HH:MM» рядом со временем ----------
    // Осталось = (длительность − позиция) / скорость; время окончания = сейчас + осталось (на паузе едет вперёд). Обновление раз в секунду
    // и на событиях плеера. Нет конечной длительности (live, NaN, Infinity): не показываем. Если плеер уже 600 px (или правые кнопки
    // подходят вплотную), «до HH:MM» убирается, если и «осталось» не помещается, прячется всё. Включается GM-ключом `timeLeft`.
    const TL = { on: store.get('timeLeft', true) !== false, el: null, timer: 0, text: '', fmt: null, sig: '' };
    function tlDur(sec) {
      if (sec < 60) return '<1 мин';
      const m = Math.round(sec / 60), h = Math.floor(m / 60), mm = m % 60;
      return h > 0 ? h + ' ч ' + String(mm).padStart(2, '0') + ' мин' : m + ' мин';
    }
    function tlClock(ms) {
      try { if (!TL.fmt) TL.fmt = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); return TL.fmt.format(new Date(ms)); } catch (e) {
        const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      }
    }
    function tlTick() {
      const c = TL.el, v = S.video;
      if (!c || !v || S.destroyed) return;
      const d = v.duration;
      // до первого play (lazy) duration подменён данными сайта и позиция = сохранённая: настоящей длительности ещё нет, не показываем
      if (!TL.on || S.pending || S.cold || !(d > 0) || !isFinite(d)) { c.style.display = 'none'; TL.sig = ''; return; }
      const rate = v.playbackRate > 0 ? v.playbackRate : (S.rate || 1);   // Shaka на буферизации ставит 0
      const left = Math.max(0, (d - (v.currentTime || 0)) / rate);
      const rest = 'осталось ' + tlDur(left);
      const full = rest + ' · до ' + tlClock(Date.now() + left * 1000);
      const wide = S.host.getBoundingClientRect().width >= 600;
      const set = (t) => { if (c.textContent !== t) c.textContent = t; c.style.display = ''; };
      const fits = () => {
        const r = c.getBoundingClientRect();
        // спрятанные кнопки (серии у фильма) имеют координату 0: берём первую видимую
        const first = S.art.template.$controlsRight && [...S.art.template.$controlsRight.querySelectorAll('.art-control')].find((n) => n.offsetWidth);
        const lim = first ? first.getBoundingClientRect().left : Infinity;
        return !(lim - 8 < r.right);
      };
      const want = wide ? full : rest;
      const sig = want + '|' + S.host.clientWidth + '|' + (S.art.template.$controlsRight ? S.art.template.$controlsRight.childElementCount : 0);
      if (sig === TL.sig && c.style.display !== 'none') return;   // текст и ширина те же: вёрстку не трогаем и не читаем
      set(want);
      if (wide && !fits()) set(rest);
      if (!fits()) { c.style.display = 'none'; TL.sig = ''; return; }
      TL.sig = sig;
    }
    function bindTimeLeft(art) {
      art.controls.add({
        name: 'timeleft', position: 'left', index: 35, html: '',
        mounted: ($el) => { TL.el = $el; $el.classList.add('art-control-timeleft'); tlTick(); },
      });
      bindHideTime(art);
      const v = S.video;
      for (const ev of ['loadedmetadata', 'durationchange']) v.addEventListener(ev, () => { TL.sig = ''; tlTick(); });
      for (const ev of ['seeked', 'ratechange', 'play', 'pause']) v.addEventListener(ev, tlTick);
      art.on('fullscreen', () => setTimeout(() => { TL.sig = ''; tlTick(); }, 60));
      W.addEventListener('resize', () => { TL.sig = ''; tlTick(); });
      TL.timer = setInterval(() => { if (!D.hidden) tlTick(); }, 1000);
    }
    function setTimeLeft(on) {
      TL.on = !!on;
      store.set('timeLeft', TL.on);
      TL.sig = '';
      tlTick();
      if (S.art && !S.destroyed) S.art.notice.show = 'Осталось и время окончания: ' + (TL.on ? 'показывать' : 'не показывать');
      return TL.on;
    }
