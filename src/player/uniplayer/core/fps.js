//! панель в правом верхнем углу: версии, место фильма, кадры, видео, видеокарта, что включено и что снято, нейросеть, сеть, звук, чистка голоса. Счёт кадров даёт журнал, остальное autoState() и пробы допов
    // ---------- панель ----------
    // Видна ровно тогда же, когда нижняя панель; пока не видна, ничего не считаем и DOM не трогаем. Показываем только измеренное:
    // чего не знаем, того в строке нет. На узком плеере остаётся главное (второстепенное помечено ext).
    // «Показано / должно»: кадры за секунду настоящего времени против частоты фильма × выбранную скорость. Частоту берём из кадров на секунду
    // САМОГО фильма: когда видео замедляется вслед за звуком, браузер пропусков не считает, а первое число падает.
    const FPS_N = 3, FPS_NARROW = 600;
    const FPS_LINE = 56, FPS_LINE_NARROW = 23;   // длиннее строку не делаем: переносим целыми значениями
    // буквы от ширины плеера, чтобы читалось с дивана; сколько их влезает в свою половину кадра (см. .up-fps: поля 32, подпись 5.3em, буква 0.605em)
    const fpsFont = (w) => Math.min(40, Math.max(11, w * 0.0094));
    const fpsFit = (w, f) => Math.min(FPS_LINE, Math.floor((w * 0.49 - 32 - 5.3 * f) / (0.605 * f)));
    // строки сверху вниз и буква класса для стилей
    const FPS_ROWS = { версия: 'i', время: 't', кадры: 'f', видео: 'v', GPU: 'g', вкл: 'o', выкл: 'x', снято: 'e', нейро: 'r', сеть: 'n', звук: 'a', голос: 's', субт: 'u', метки: 'm' };
    const FPS_WIDE = 5000;         // мс: столько блок помнит ширину исчезнувшей длинной строки
    const FPS_ADDONS = { 'player-picture': 'Картинка', 'player-sound': 'Звук', udar: 'Удар' };
    const FPS = { on: store.get('fps', true) !== false, pin: store.get('fpsPin', false) === true, fold: new Set(store.get('fpsFold', [])), el: null, rows: null, win: [], lost: 0, n: 0, skip: true, frames: 0, secs: 0, at: 0, hz: 0, timing: false, cv: [], wide: [], narrow: false, max: FPS_LINE, battery: false };
    function fpsSample(ms, shown, tot, drop, run) {
      if (FPS.skip) { FPS.skip = false; return; }      // секунда, в которую начали, перемотали или сменили скорость, неполная
      if (run > 0 && run < ms * (S.rate || 1) / 500) { FPS.frames += tot; FPS.secs += run; }
      FPS.win.push([ms, shown, drop]);
      if (FPS.win.length > FPS_N) FPS.win.shift();
      // первые секунды после паузы и перемотки кадры декодируются наперёд: в пропуски не берём. Разница в 1 кадр: граница секунды, а не пропуск
      if (++FPS.n > 1) FPS.lost += Math.max(drop, tot - shown > 1 ? tot - shown : 0);
      fpsPaint();
    }
    function fpsGap() { FPS.cv.length = 0; FPS.win.length = 0; FPS.n = 0; FPS.skip = true; }
    const fpsVisible = () => {
      if (!FPS.el || !FPS.on || S.destroyed) return false;
      const c = S.art.template.$player.classList;
      const h = S.host.classList;
      if (FPS.pin) return !h.contains('up-cv-on');
      return (c.contains('art-control-show') || c.contains('art-hover') || h.contains('up-menu-open')) && !h.contains('up-cv-on') && !h.contains('up-idle');
    };
    // частота экрана: короткий замер при каждом появлении панели (окно могли перенести на другой экран)
    function fpsScreen() {
      if (FPS.timing) return;
      FPS.timing = true;
      const t = [];
      const step = (now) => {
        t.push(now);
        if (t.length < 21) return W.requestAnimationFrame(step);
        const d = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b)[10];
        if (d > 0) FPS.hz = Math.round(1000 / d);
        FPS.timing = false;
        // около 30 Гц от батареи: так выглядит энергосбережение Chrome
        FPS.battery = false;
        if (FPS.hz >= 28 && FPS.hz <= 32) W.navigator.getBattery?.().then((b) => { FPS.battery = !b.charging; }, () => {});
      };
      W.requestAnimationFrame(step);
    }
    // холст «Картинки» виден: на экране его кадры, а не кадры видео (старая «Картинка» счётчика не отдаёт)
    function fpsCanvas(pic) {
      if (!pic || !pic['холст'] || typeof pic['кадров_холста'] !== 'number') { FPS.cv.length = 0; return null; }
      const t = performance.now();
      FPS.cv = FPS.cv.filter((x) => t - x[0] < 5000);
      const last = FPS.cv[FPS.cv.length - 1];
      if (!last || t - last[0] >= 900) FPS.cv.push([t, pic['кадров_холста']]);      // чаще окно сжалось бы до долей секунды
      if (FPS.cv.length > FPS_N + 1) FPS.cv.shift();
      const [t0, n0] = FPS.cv[0], [t1, n1] = FPS.cv[FPS.cv.length - 1];
      return t1 - t0 > 500 ? (n1 - n0) * 1000 / (t1 - t0) : null;
    }
    const signed = (x) => (x < 0 ? '−' : '+') + Math.abs(Math.round(x));
    const main = (text) => text && { text };
    const ext = (text) => text && { text, ext: true };          // на узком плеере не показываем
    // groups: значения по смыслу. Влезает в одну строку: пишем одной, иначе каждая группа с новой строки; split: всегда с новой
    function fpsLines(groups, split) {
      const max = FPS.max;
      let gs = groups.map((g) => g.filter((x) => x && !(FPS.narrow && x.ext)).map((x) => x.text)).filter((g) => g.length);
      if (!split && gs.length > 1 && gs.flat().join(' · ').length <= max) gs = [gs.flat()];
      const lines = [];
      for (const g of gs) {
        g.forEach((text, i) => {
          const joined = i ? lines[lines.length - 1] + ' · ' + text : text;
          if (!i) lines.push(text); else if (joined.length <= max) lines[lines.length - 1] = joined; else lines.push(text);
        });
      }
      return lines.join('\n');
    }
    // 100 % = кадр готов ровно к своему сроку, больше: видеокарта не успевает. Старая «Картинка» доли не отдаёт, тогда только время
    const gpuText = (pic) => {
      const load = pic['gpu_доля'], ms = load > 0 ? pic['gpu_кадр'] : pic.gpu;
      const took = ms < 9.95 ? ms.toFixed(1).replace('.', ',') : Math.round(ms);
      if (!(load > 0)) return took + ' мс на кадр';
      return [load < 0.7 ? 'успевает' : load < 1 ? 'впритык' : 'не успевает', Math.max(1, Math.round(load * 100)) + ' %', took + ' из ' + Math.round(ms / load) + ' мс на кадр'].join(' · ');
    };
    // найденные заставка, пересказ и титры; у сериала без меток: что с поиском. Время скрыто: места фильма не выдаём
    function fpsMarks(duration) {
      const found = (AS.marks || []).filter((m) => SK_KINDS[m.kind]);
      if (!found.length) return AS.serial && duration > 0 ? [skStatus(duration)[0]] : [];
      const span = (m) => (blind() ? '' : m.end < duration - 1 ? ' ' + fmt(m.start) + '–' + fmt(m.end) : ' с ' + fmt(m.start));
      return found.map((m) => SK_KINDS[m.kind][0] + span(m) + ' · ' + SK_FROM[m.src]);
    }
    function fpsRows() {
      const out = Object.fromEntries(Object.keys(FPS_ROWS).map((k) => [k, '']));
      let low = false;
      let pic = null, snd = null, hit = null, frame = null;
      try { const f = JR.probes.get('картинка'); pic = f && f(); } catch (x) { /* доп ошибся: без его данных */ }
      try { const f = JR.probes.get('звук'); snd = f && f(true); } catch (x) { /* то же */ }
      try { const f = JR.probes.get('удар'); hit = f && f(); } catch (x) { /* то же */ }
      try { const f = JR.probes.get('кадр'); frame = f && f(); } catch (x) { /* то же */ }
      out.версия = fpsLines([[main('Плеер ' + myVersion())], Object.keys(FPS_ADDONS).filter((id) => api.addons[id]).map((id) => ext(FPS_ADDONS[id] + ' ' + api.addons[id]))]);
      const at = S.video, end = at.duration;
      if (!blind()) out.время = fpsLines([[main(fmt(at.currentTime) + (end > 0 && isFinite(end) ? ' / ' + fmt(end) : ''))], [ext(S.rate && S.rate !== 1 ? 'скорость ' + String(S.rate).replace('.', ',') + '×' : '')]]);
      const canvas = fpsCanvas(pic);
      if (FPS.win.length && (JR.fd || FPS.secs >= 1)) {
        let ms = 0, shown = 0, drop = 0;
        for (const x of FPS.win) { ms += x[0]; shown += x[1]; drop += x[2]; }
        const film = Math.min(60, (JR.fd ? 1 / JR.fd : FPS.frames / FPS.secs) * (S.rate || 1));   // выше частоты экрана не показать
        // на экране может быть больше кадров, чем в фильме (плавность): пишем как есть, а просадку тогда ищем по самому видео
        const on = canvas != null && !S.video.paused, more = on && canvas > film * 1.1;
        const now = on && !more ? canvas : shown * 1000 / ms;
        low = now < film * 0.85 || drop >= 3;
        const count = more ? Math.round(canvas) + ' к/с · фильм ' + Math.round(film) : Math.round(now) + ' / ' + Math.round(film);
        out.кадры = fpsLines([[main(count), main('пропущено ' + FPS.lost)], [ext(FPS.hz ? 'экран ' + FPS.hz + ' Гц' : ''), ext(FPS.battery ? 'похоже на энергосбережение' : '')]]);
      }
      // нейросеть «Картинки»: строку даёт сама «Картинка» и только пока сеть работает (старая «Картинка» поля не отдаёт)
      const lag = (pic && pic['холст'] && pic['задержка']) || 0;
      out.GPU = pic && pic.gpu > 0 ? fpsLines([[main(gpuText(pic))], [ext(lag > 0 ? 'картинка позже видео на ' + lag + ' мс' : '')]]) : '';
      const list = (key, by = ' · ') => String((pic && pic[key]) || '').split(by).map(main);
      const also = [['Удар', hit], ['звук', snd]].filter((x) => x[1]), names = (on) => also.filter((x) => !!x[1]['вкл'] === on).map((x) => main(x[0]));
      out.вкл = fpsLines([[...list('работает'), ...names(true)], String((frame && frame['работает']) || '').split(' · ').map(main)]);
      out.выкл = fpsLines([[...list('выключено'), ...names(false)], [ext(snd && snd['выключено'] ? 'в звуке: ' + snd['выключено'] : '')]]);
      out.снято = fpsLines([[...list('облегчено', ', '), ...list('мешает')], [ext(pic && pic['повод'])]]);
      out.нейро = fpsLines([list('нейро')]);
      const st = S.engine && S.engine.autoState && S.engine.autoState();
      const q = (st && st.shown) || (S.engine && S.engine.currentQuality()) || S.video.videoHeight;
      const w = aqWidth(), v = S.video, size = (width) => Math.round(width) + '×' + Math.round(width * v.videoHeight / v.videoWidth);
      out.видео = fpsLines([
        [main([q >= 2160 ? '4K' : q ? q + 'p' : '', v.videoWidth ? size(v.videoWidth) : ''].filter(Boolean).join(', '))],
        [ext(w && v.videoWidth ? 'на экране ' + size(w) : '')],
        [ext(st && codecName(st.codec)), ext(st && st.bitrate ? mbit(st.bitrate) + ' Мбит/с' : '')],
        [ext(st && st.mode === 'auto' ? whyReason(st) : '')],
        about4k(q).map(ext),
      ]);
      if (st) {
        // сеть всегда в две строки: что идёт сейчас и чем это обеспечено. Не влезающее переходит целым значением.
        // Пока сеть не тянет, скорость та же, что в строке угла (net-warn.js)
        const max = FPS.max, [rate, age] = (NW.on ? netSpeedText() : speedText(st)).split(' (');
        const from = rate + (rate.endsWith('Мбит/с') && st.bitrate ? ' из ' + mbit(needBits(st)) : ''), whole = age ? from + ' (' + age : from;
        const now = (age && whole.length > max ? [from, age.slice(0, -1)] : [whole]).concat(st.buffer >= 0 ? enoughText(st) : []);
        const net = S.engine.net && S.engine.net(), streams = (net && net.streams) || 0;
        const mode = st.mode === 'auto' ? 'Авто' : 'вручную', fits = now.concat(mode).join(' · ').length <= max;
        out.сеть = fpsLines([
          (fits ? now.concat(mode) : now).map(main),
          [fits ? null : main(mode), ext(st.ttfb > 0 ? 'ответ ' + Math.round(st.ttfb) + ' мс' : ''), ext(serverText())],
          [ext(streams ? 'запас качается в ' + streams + (streams === 1 ? ' поток' : ' потока') : '')],
        ], true);
      }
      const a = st && st.audio, track = a ? [codecName(a.codec), chanName(a.channels)].filter(Boolean).join(' ') : '';
      let proc = [];
      if (snd && snd['вкл']) {
        const db = typeof snd['дб'] === 'number' && Math.abs(snd['дб']) >= 0.5 ? (snd['дб'] < 0 ? 'громкое ' : 'тихое ') + signed(snd['дб']) + ' дБ' : '';
        proc = !snd['обработка'] ? ['без обработки'] : [snd['что'], db].filter(Boolean);
        if (!proc.length) proc = ['обработка'];
      }
      const late = audioShiftOf(S.currentAudio);
      const delay = snd && snd['обработка'] ? snd['задержка_мс'] : 0, gaps = snd && snd['срывов_всего'];
      out.звук = fpsLines([[main(track), ext(a && a.name ? a.name.replace(/^\d+\.\s*/, '') : '')], [ext(delay > 0 ? 'задержка ' + delay + ' мс' : ''), main(gaps ? 'срывов ' + gaps : '')], [...proc, late && shiftText(late)].map(main)]);
      const vo = voiceHere(), got = vo && vo.info();
      if (got) {
        out.голос = fpsLines([
          [main(got.head), main(got.state)],
          [ext(got.ahead >= 1 ? 'готово на ' + Math.round(got.ahead) + ' с вперёд' : ''), ext(got.took ? 'счёт ' + (got.took / 1000).toFixed(1).replace('.', ',') + ' с на кусок' : '')],
        ]);
      }
      const sub = curSub();
      if (sub) out.субт = fpsLines([[main(subName(sub)), main(subShiftOf(sub) ? shiftText(subShiftOf(sub)) : '')]]);
      out.метки = fpsLines(fpsMarks(end).map((x) => [ext(x)]));
      return { out, low };
    }
    function fpsPaint(now) {
      if (!fpsVisible()) return;
      const t = performance.now();
      if (!now && t - FPS.at < 900) return;            // не чаще раза в секунду
      FPS.at = t;
      if (!FPS.hz) fpsScreen();
      const { out, low } = fpsRows();
      let widest = 0;
      for (const k in FPS.rows) {
        const r = FPS.rows[k], text = out[k] && FPS.fold.has(k) ? '…' : out[k];
        if (r.text.textContent !== text) r.text.textContent = text;
        if (r.row.hidden !== !text) r.row.hidden = !text;
        widest = Math.max(widest, ...text.split('\n').map((l) => l.length));
      }
      // ширина: самая длинная строка за последние секунды. Цифры меняются каждую секунду, а блок не должен ходить туда-сюда
      FPS.wide = FPS.wide.filter((x) => t - x[0] < FPS_WIDE);
      FPS.wide.push([t, widest]);
      FPS.el.style.setProperty('--up-fps-w', Math.max(...FPS.wide.map((x) => x[1])) + 'ch');
      FPS.el.classList.toggle('up-low', low);
      FPS.el.classList.toggle('up-slow', NW.on);
      S.host.classList.add('up-fps-on');
    }
    // Artplayer на паузе панель не прячет, а цифры без движения мыши не нужны: общий признак покоя .up-idle на паузе
    const IDLE_MS = 3000;
    function bindIdle(art, woke) {
      const v = S.video, h = S.host.classList;
      let t = 0;
      const rest = () => { clearTimeout(t); t = 0; h.remove('up-idle'); };
      const poke = () => { const was = h.contains('up-idle'); rest(); if (v.paused) t = setTimeout(() => h.add('up-idle'), IDLE_MS); if (was) woke(); };
      v.addEventListener('pause', poke);
      v.addEventListener('seeked', poke);
      v.addEventListener('play', rest);
      art.on('mousemove', poke);
      art.on('control', (on) => { if (on !== false && h.contains('up-idle')) poke(); });
      art.on('hover', (on) => { if (on) poke(); else if (v.paused) { rest(); h.add('up-idle'); } });
    }
    function bindFps(art) {
      FPS.el = el('div', { class: 'up-fps', 'aria-hidden': 'true' });
      FPS.rows = {};
      for (const k in FPS_ROWS) {
        const row = el('div', { class: 'up-fps-row up-fps-' + FPS_ROWS[k] }), text = el('span');
        row.hidden = true;
        const name = el('b', { title: 'Щёлкните, чтобы свернуть или развернуть строку' }, k);
        name.addEventListener('click', (e) => { e.stopPropagation(); fpsFold(k); });
        row.append(name, text);
        FPS.el.appendChild(row);
        FPS.rows[k] = { row, text };
      }
      // щелчок закрепляет: цифры остаются, когда кнопки спрятались. До плеера щелчок не доходит (пауза, полный экран)
      for (const n of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend']) FPS.el.addEventListener(n, (e) => e.stopPropagation());
      FPS.el.addEventListener('click', () => {
        setPin(!FPS.pin);
        art.notice.show = FPS.pin ? 'Цифры закреплены' : 'Цифры прячутся вместе с кнопками';
      });
      art.template.$player.appendChild(FPS.el);
      setPin(FPS.pin, true);
      FPS.el.style.display = FPS.on ? '' : 'none';
      // control приходит на каждое движение мыши: сразу рисуем только при появлении, дальше раз в секунду по таймеру
      const wake = (on) => { if (on !== false && FPS.on) { if (!UI.timer) { if (fpsVisible()) fpsScreen(); fpsPaint(true); } uiWake(); } };
      bindIdle(art, () => wake(true));
      art.on('control', wake);
      art.on('hover', wake);
      for (const ev of ['seeking', 'ratechange', 'play']) S.video.addEventListener(ev, fpsGap);
      S.video.addEventListener('playing', () => { if (FPS.pin) wake(true); });      // закреплённые появляются и без мыши: старт, новая серия
      for (const ev of ['pause', 'seeked']) S.video.addEventListener(ev, () => wake(true));
      S.video.addEventListener('emptied', () => {
        fpsGap(); FPS.lost = FPS.frames = FPS.secs = FPS.wide.length = 0; S.host.classList.remove('up-fps-on');
        for (const k in FPS.rows) FPS.rows[k].row.hidden = true;
      });
      // узкий плеер: только главное. Ширину отдаёт сам наблюдатель, вёрстку не читаем
      try { new W.ResizeObserver((l) => {
        const width = l[0].contentRect.width;
        if (!width) return;
        const n = width < FPS_NARROW, f = fpsFont(width), max = n ? FPS_LINE_NARROW : fpsFit(width, f);
        for (const e of [FPS.el, NW.el]) e.style.fontSize = n ? '' : f + 'px';
        if (max !== FPS.max) { FPS.narrow = n; FPS.max = max; FPS.wide.length = 0; }
        S.host.classList.toggle('up-narrow', n);
      }).observe(art.template.$player); } catch (x) { /* без наблюдателя показываем всё */ }
    }
    // свёрнутая строка: одно название, запоминается
    function fpsFold(k) {
      if (!FPS.fold.delete(k)) FPS.fold.add(k);
      store.set('fpsFold', [...FPS.fold]);
      FPS.wide.length = 0;
      fpsPaint(true);
    }
    function setPin(on, quiet) {
      FPS.pin = !!on;
      S.host.classList.toggle('up-fps-pin', FPS.pin);
      FPS.el.title = FPS.pin ? 'Щёлкните, чтобы цифры снова прятались' : 'Щёлкните, чтобы цифры не пропадали';
      if (!quiet) store.set('fpsPin', FPS.pin);
    }
    function setFps(on) {
      FPS.on = !!on;
      store.set('fps', FPS.on);
      if (!FPS.el) return;
      FPS.el.style.display = FPS.on ? '' : 'none';
      if (!FPS.on) S.host.classList.remove('up-fps-on'); else { fpsPaint(true); uiWake(); }
    }
