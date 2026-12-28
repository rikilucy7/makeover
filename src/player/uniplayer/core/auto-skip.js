//! пропуск заставок и титров: следит за временем, прыгает или показывает кнопку (правила: skip-rules.js, данные: skip-db.js; окно: skip-panel.js)
    // ---------- пропуск ----------
    // raw: запись серии из базы; marks: метки под эту длительность; prev: время прошлого тика; mark и entry: в какой метке стоим и как
    // в неё попали; kept: что вернули кнопкой; going: с какой серии уже уходим; ended: кому уже сообщили «просмотрено»;
    // extra: длины серии сверх video.duration (аудиосписок, конец звука); tail: отмена их поиска (null: ещё не начинали);
    // after: сцена после титров фильма (0…3, null: не знаем); noted: о ней уже сказали; ready: базу уже спросили; watched: сколько секунд
    // посмотрели подряд; jumped: куда последний раз перемотали; heard: метки по звуку; hear: отмена их поиска (null: ещё не начинали);
    // hearing: что сейчас с поиском (skip-listen.js); ep и user: номер серии и метки человека за сезон; hold: окно меток открыто, сами
    // не прыгаем; view: окно меток перерисовывает себя
    const AS = { id: null, asked: null, raw: null, marks: null, prev: null, mark: null, entry: '', kept: new Set(), going: null, busy: false, ended: null, extra: [], tail: null, after: null, noted: false, ready: false, watched: 0, jumped: null, heard: [], hear: null, hearing: null, serial: false, ep: '0.0', user: null, hold: false, view: () => {}, box: null, show: null, t: 0 };
    const AS_DIM = 8000, AS_UNDO = 5000;
    const skipUser = rikiIdb('riki-skip-user');   // правки человека; недельная замена skip.json их не трогает

    function buildAutoSkip(art) {
      AS.box = el('button', { class: 'up-as', type: 'button' });
      AS.box.hidden = true;
      AS.box.addEventListener('click', () => { AS.box.blur(); asPress(); });
      overVideo(AS.box);
      art.template.$player.appendChild(AS.box);
      // отсчёт перед прыжком стоит на паузе, буферизации, пока видна панель (её будит движение мыши, wake.js) и пока курсор на плашке
      art.on('control', asFlow);
      for (const ev of ['play', 'pause', 'playing', 'waiting', 'canplay']) art.on('video:' + ev, asFlow);
      art.on('video:seeking', () => { if (AS.show && AS.show.kind === 'wait') asHide(); });
      // курсор считается, только если двигался: Chrome сам шлёт события элементу, появившемуся под неподвижным курсором
      const over = (e) => {
        const s = AS.show;
        if (!s || s.kind !== 'wait') return;
        const at = e.clientX + ' ' + e.clientY;
        if (s.at == null) s.at = at; else if (s.at !== at) { s.over = true; asFlow(); }
      };
      AS.box.addEventListener('pointerenter', over);
      AS.box.addEventListener('pointermove', over);
      AS.box.addEventListener('pointerleave', () => { if (AS.show) { AS.show.over = false; AS.show.at = null; asFlow(); } });
    }
    function asHide() {
      clearTimeout(AS.t);
      AS.show = null;
      if (AS.box) AS.box.hidden = true;
    }
    // убрать кнопку пропуска, когда её отрезок кончился; «Вернуть» и надпись живут свой срок
    function asDrop() { if (AS.show && (AS.show.kind === 'skip' || AS.show.kind === 'wait')) asHide(); }
    // kind 'skip': гаснет через 8 с (движение мыши возвращает, см. стили); 'undo': исчезает через 5 с; 'note': надпись на 8 с, не нажимается;
    // 'wait': идёт отсчёт перед прыжком (run отменяет его), срок ведёт asFlow
    function asShow(kind, label, run) {
      const same = kind === 'skip' && AS.show && AS.show.kind === kind && AS.show.label === label;   // «Вернуть» после нового прыжка живёт свои 5 с
      AS.show = { kind, label, run };
      if (same) return;
      clearTimeout(AS.t);
      AS.box.textContent = label;
      AS.box.classList.remove('up-as-dim', 'up-as-wait', 'up-as-still');
      AS.box.disabled = kind === 'note';
      AS.box.hidden = false;
      if (kind === 'wait') return;
      AS.t = setTimeout(() => { if (kind === 'skip') AS.box.classList.add('up-as-dim'); else asHide(); }, kind === 'undo' ? AS_UNDO : AS_DIM);
    }
    // предупредить и прыгнуть через lead секунд; нажатие или Enter: остаться, дальше обычная кнопка
    function asCount(d, lead) {
      const doing = d.act === 'next' ? d.label : d.label.startsWith('Пропустить') ? 'Пропускаю' + d.label.slice('Пропустить'.length) : 'Пропускаю титры';
      asShow('wait', doing, () => { AS.kept.add(d.id); asShow('skip', d.label, () => asRun(d, false)); });
      const fill = el('i');
      fill.style.animationDuration = lead + 's';
      AS.box.append(el('span', null, 'Отмена'), fill);
      AS.box.classList.add('up-as-wait');
      // left: сколько ещё ждать, since: с какого момента идёт (0: стоит)
      Object.assign(AS.show, { id: d.id, left: lead * 1000, since: 0, still: null, over: false, at: null, go: () => { asHide(); asRun(d, true); } });
      asFlow();
    }
    // единственное место, где решается «отсчёт стоит или идёт»; полоска в стилях стоит по тому же признаку
    function asFlow() {
      const s = AS.show;
      if (!s || s.kind !== 'wait') return;
      const v = S.video, still = v.paused || v.readyState < 3 || S.art.template.$player.classList.contains('art-control-show') || s.over;
      if (still === s.still) return;
      s.still = still;
      AS.box.classList.toggle('up-as-still', still);
      clearTimeout(AS.t);
      if (still) { if (s.since) s.left -= performance.now() - s.since; s.since = 0; }
      else { s.since = performance.now(); AS.t = setTimeout(s.go, Math.max(0, s.left)); }
    }

    function asPress() {
      const s = AS.show;
      asHide();
      if (s) s.run();
    }
    // Enter: только по видимой кнопке
    function asKey() {
      const dim = AS.box && AS.box.classList.contains('up-as-dim') && !S.art.template.$player.classList.contains('art-control-show');
      if (!AS.show || AS.show.kind === 'note' || dim || AS.hold || S.host.classList.contains('up-menu-open')) return false;
      asPress();
      return true;
    }

    // новое медиа (или перезагрузка того же): кнопка убрана, «начали внутри метки» снова считается началом.
    // Пропуск выключен в настройках: медиа для него нет, поэтому нет ни базы, ни поиска, ни строки в «Улучшениях»
    const asOn = () => store.get('skip', true);
    function asReset(media) {
      if (!asOn()) media = null;
      asHide();
      AS.prev = null; AS.mark = null; AS.marks = null; AS.jumped = null;
      if (media && media.id === AS.id) return;
      AS.id = media ? media.id : null;
      AS.asked = null; AS.raw = null; AS.after = null; AS.noted = false; AS.going = null; AS.ended = null;
      AS.kept.clear();
      if (AS.tail) AS.tail.abort();
      AS.tail = null; AS.extra = [];
      if (AS.hear) AS.hear.abort();
      AS.hear = null; AS.heard = []; AS.ready = false; AS.watched = 0; AS.hearing = null; AS.user = null;
      AS.serial = !!media && media.episode > 0;
      AS.ep = AS.serial ? media.season + '.' + media.episode : '0.0';
      AS.view();
    }

    // другие длины этой серии: по аудиосписку, а если и он не подошёл, по концу звука. Один раз на серию, без повторов при ошибке
    function asMeasure(media, duration) {
      const list = S.engine && S.engine.audioList && S.engine.audioList();
      if (!list) return;   // отдельной дорожки нет или она ещё не загружена
      const stop = AS.tail = new AbortController();
      AS.extra = [list.seconds]; AS.marks = null;
      if (!skipShorter(AS.raw, [duration, list.seconds])) return;
      tailEnd(media.imdb + '.' + AS.ep, duration, list, stop.signal).then((end) => {
        if (!stop.signal.aborted && end) { AS.extra.push(end); AS.marks = null; }
      }, (e) => { if (!stop.signal.aborted) log('конец звука:', e && e.message); });
    }

    // метки серии: база и звук со сдвигом сезона, поверх них правки человека
    function asMarks(duration) {
      return AS.marks || (AS.marks = withUser(withHeard(pickMarks(AS.raw, [duration, ...AS.extra]), AS.heard), AS.user, AS.ep, duration));
    }

    // чего в метках не хватает и что стоит искать по звуку
    function asWanted() {
      const prefs = { intro: store.get('skipIntro', 'auto'), outro: store.get('skipCredits', 'next') };
      const own = (AS.user && AS.user.eps[AS.ep]) || {};
      return Object.keys(prefs).filter((kind) => prefs[kind] !== 'off' && !own[kind] && !(AS.marks || []).some((m) => m.kind === kind && m.sure));
    }

    // чего нет в базе, то ищем по звуку соседней серии; сам один раз на серию, again: человек просит заново
    function asHear(media, duration, again) {
      const stop = AS.hear = new AbortController();
      const kinds = asWanted();
      if (!kinds.length) return;
      const tell = (x) => { if (!stop.signal.aborted) { AS.hearing = x; AS.view(); } };
      if (!S.adapter.neighbor) { tell({ state: 'alone' }); return; }
      tell({ state: 'listen' });
      const found = (mark) => { AS.heard = [...AS.heard.filter((h) => h.kind !== mark.kind), mark]; AS.marks = null; };
      skipListen(media, kinds, duration, stop.signal, found, tell, again)
        .catch((e) => { if (!stop.signal.aborted) { log('поиск по звуку:', e && e.message); tell({ state: 'error' }); } });
    }

    // правка человека: change меняет запись сезона, она сразу сохраняется и пересчитывает метки
    function asEdit(change) {
      const user = AS.user || (AS.user = { eps: {}, shift: {} });
      change(user);
      skipUser.set(skipKey(S.media), user).catch((e) => warn('метки пропуска не сохранились:', e && e.message));
      asStay();
      AS.view();
    }
    // метки или окно поменялись под текущим местом: внутрь отрезка сами не прыгаем
    function asStay() { AS.marks = null; AS.mark = null; AS.jumped = S.video.currentTime; }

    // фильм пошёл (или открыли окно меток): берём запись серии или фильма и правки, базу обновляем в простое
    function asLoad() {
      const media = S.media;
      if (!media || !AS.id || AS.asked === media.id) return;
      AS.asked = media.id;
      const imdb = media.imdb, ep = AS.ep;   // без номера IMDb базы нет, остаются поиск по звуку и правки
      const read = () => Promise.all([imdb ? skipGet(imdb, ep) : null, imdb && ep === '0.0' ? skipAfter(imdb) : null, skipUser.get(skipKey(media)).catch(() => null)])
        .then(([raw, after, user]) => {
          if (AS.id !== media.id) return;
          AS.raw = raw; AS.after = after; AS.user = user || null; AS.ready = true; AS.marks = null;
          AS.view();
        });
      read();
      if (imdb) (W.requestIdleCallback || setTimeout)(() => { skipUpdate().then((fresh) => { if (fresh) read(); }); });
    }

    function asTick() {
      const v = S.video, media = S.media;
      if (!media || !S.started || v.seeking) return;
      if (!!AS.id !== asOn()) { asReset(media); asLoad(); }   // выключатель тронули на ходу
      if (!AS.id) return;
      if (OM.on || S.art.template.$player.classList.contains('up-pull')) { asHide(); return; }   // «Как в оригинале» и жест перемотки не трогаем
      const time = v.currentTime, was = AS.prev;
      const how = was == null ? 'start' : time >= was && time - was < 3 ? 'play' : 'seek';
      AS.prev = time;
      if (how === 'seek') { AS.ended = null; AS.jumped = time; }   // вернулись пересматривать: место снова сохраняется
      else if (how === 'play') AS.watched += time - was;
      const serial = AS.serial;
      if (!serial && !AS.raw && AS.after == null) return;
      if (!(v.duration > 0 && v.duration < Infinity)) return;
      if (!AS.tail && AS.raw) asMeasure(media, v.duration);
      asMarks(v.duration);
      if (serial && !AS.hear && AS.ready && AS.watched >= HEAR_AFTER) asHear(media, v.duration);
      AS.view();
      if (AS.after != null && !AS.noted && store.get('skipCredits', 'next') !== 'off') {
        const note = afterNote({ marks: AS.marks, duration: v.duration, time, after: AS.after });
        if (note) { AS.noted = true; asShow('note', note); }
      }
      const mark = AS.marks.find((m) => time >= m.start && time < m.end);
      if (!mark) { AS.mark = null; asDrop(); return; }
      // метки пересчитаны (нашлась длина): в тот же отрезок заново не «входим», иначе прыжок после своей перемотки
      // метка могла появиться уже после перемотки внутрь неё: это всё равно перемотка
      if (!AS.mark || mark.kind !== AS.mark.kind) AS.entry = AS.jumped != null && AS.jumped >= mark.start && AS.jumped < mark.end ? 'seek' : how; else if (how === 'seek') AS.entry = 'seek';
      AS.mark = mark;
      const d = skipDecide({
        marks: AS.marks, duration: v.duration, time, entry: AS.entry, paused: v.paused, serial, hasNext: !!media.hasNext, after: AS.after, kept: AS.kept,
        prefs: { intro: store.get('skipIntro', 'auto'), recap: store.get('skipRecap', 'auto'), outro: store.get('skipCredits', 'next'), autoNext: !!media.forward },
      });
      if (!d || AS.going === media.id) { asDrop(); return; }
      // идущий отсчёт пауза не снимает (там d.auto уже ложь), перемотка внутрь отрезка снимает
      if (AS.show && AS.show.kind === 'wait' && AS.show.id === d.id && AS.entry !== 'seek') return;
      if (!d.auto || AS.hold) { asShow('skip', d.label, () => asRun(d, false)); return; }
      const lead = skipLead(d, +store.get('skipWait', '3'), time, v.playbackRate || 1);
      if (lead) asCount(d, lead); else asRun(d, true);
    }

    function asRun(d, auto) {
      if (d.act === 'next') {
        asHide();
        AS.going = S.media.id; AS.busy = true;
        markEnded();
        goNext(0, auto ? 1 : 0).finally(() => { AS.busy = false; });
        return;
      }
      const to = Math.min(d.to, S.video.duration - 0.5);
      S.video.currentTime = to;
      AS.prev = to; AS.mark = null;
      if (auto) asShow('undo', 'Вернуть', () => { AS.kept.add(d.id); S.video.currentTime = d.from; });
    }
