//! подпись под кружком загрузки: что происходит, сколько скачано, скорость, сколько ждать
    // Числа отдаёт движок (progress()), здесь только показ. Таймер идёт, пока кружок на экране.
    const LI = { el: null, timer: 0, since: 0, moved: 0, got: 0, marks: [] };
    const LI_WAIT = 400, LI_TICK = 200, LI_QUIET = 3000;   // мс: короткие загрузки не мигают; без новых байтов столько — сервер молчит
    const comma = (n, d) => n.toFixed(d).replace('.', ',');
    const megas = (b) => comma(b / 1e6, b < 9.95e6 ? 1 : 0);
    // байт в секунду за последние полторы секунды
    function liSpeed(now, got) {
      const m = LI.marks;
      if (got < LI.got || (m.length && m[0][1] === got)) m.length = 0;   // движок начал счёт заново или байты ещё не шли: ожидание в скорость не входит
      if (got !== LI.got) LI.moved = now;
      LI.got = got;
      m.push([now, got]);
      while (m.length > 2 && now - m[0][0] > 1500) m.shift();
      return now > m[0][0] ? (got - m[0][1]) * 1000 / (now - m[0][0]) : 0;
    }
    // { what: что происходит, more: цифры, part: доля 0..1 или null }
    function liState(now) {
      const p = S.engine && S.engine.progress ? S.engine.progress() : null, speed = liSpeed(now, p ? p.got : 0);
      const quiet = now - Math.max(LI.moved, LI.since), say = (what, more, part) => ({ what, more: more || '', part: part == null ? null : part });
      if (W.navigator.onLine === false) return say('Нет интернета, жду');
      if (S.retryT || (p && p.broken)) { const r = retryText(); return say(r.what, r.more); }
      if (!p) { const st = S.engine && S.engine.autoState && S.engine.autoState(); return say('Загружаю фильм', st && st.speed > 0 ? 'скорость ' + comma(st.speed / 8e6, 1) + ' МБ/с' : ''); }
      if (!p.listed) return say('Узнаю, какое есть качество');
      if (p.size && p.loaded >= p.size && p.done) return say('Скачано, готовлю кадр', megas(p.size) + ' МБ', 1);
      if (!p.loaded) return say('Жду ответа сервера', p.quality ? p.quality + 'p' : '', 0);
      const left = Math.max(0, p.size - p.loaded), size = megas(p.loaded) + ' из ' + (p.exact ? '' : '~') + megas(Math.max(p.size, p.loaded)) + ' МБ';
      if (quiet > LI_QUIET) return say('Сервер молчит ' + Math.round(quiet / 1000) + ' с', size, p.loaded / p.size);
      const eta = speed > 0 ? left / speed : 0;
      return say('Скачиваю ' + (p.quality ? p.quality + 'p' : 'фильм'), size + (speed > 0 ? ' · ' + comma(speed / 1e6, 1) + ' МБ/с · ещё ' + (eta < 1 ? 'меньше секунды' : '~' + Math.ceil(eta) + ' с') : ''), p.loaded / p.size);
    }
    function liPaint() {
      const now = performance.now(), sec = Math.floor((now - LI.since) / 1000), st = liState(now), [what, time, bar, more] = LI.el.children;
      LI.el.classList.toggle('up-li-on', now - LI.since >= LI_WAIT && (!S.retry || !!S.retryT));   // retry без таймера: не загрузилось совсем, об этом уже есть сообщение
      what.textContent = st.what; time.textContent = sec ? sec + ' с' : ''; more.textContent = st.more;
      bar.classList.toggle('up-li-run', st.part == null);
      bar.firstChild.style.transform = st.part == null ? '' : 'scaleX(' + Math.min(1, st.part) + ')';
    }
    function liStop() { clearInterval(LI.timer); LI.timer = 0; if (LI.el) LI.el.classList.remove('up-li-on'); }
    function liShow(on) {
      if (!on || S.destroyed || store.get('loadInfo', true) === false) return liStop();
      if (LI.timer) return;
      LI.since = LI.moved = performance.now(); LI.got = 0; LI.marks = [];
      LI.timer = setInterval(() => (S.destroyed ? liStop() : liPaint()), LI_TICK);
    }
    function bindLoadInfo(art) {
      liStop();
      LI.el = el('div', { class: 'up-li', 'aria-hidden': 'true' }, '<b></b><i></i><div><span></span></div><small></small>');
      art.template.$player.appendChild(LI.el);
      art.on('loading', liShow);
      liShow(art.loading.show);
    }
