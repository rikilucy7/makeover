//! окно «Пропуск» (строка в «Улучшениях»): откуда метки и как идёт их поиск, сами времена и их правка
    // ---------- пропуск: окно меток ----------
    // Окно того же вида, что у допов (shared/design/panel.css). Пока оно закрыто, здесь только проверка строки меню.
    // Состояние одно, в AS (auto-skip.js): окно его читает, правки уходят через asEdit. Узлы строятся заново, только когда меняется
    // состав меток; значения меняются на месте, чтобы не терялись щелчки, фокус и набранное в поле.
    // open: какую метку правят ('вид номер') или 'add' (выбор новой); shape: состав построенного; fill: чем освежать значения
    const SK = { btn: null, box: null, id: null, open: '', shape: '', fill: [] };
    // вид -> [название, длина новой метки в секундах]
    const SK_KINDS = { recap: ['Пересказ', 30], intro: ['Заставка', 60], outro: ['Титры', Infinity] };
    const SK_FROM = { base: 'база', heard: 'по звуку', user: 'вручную' };
    const SK_END = {
      similar: 'Нашёл похожий кусок, проверю на следующей серии', none: 'Не нашёл: одинаковой заставки в соседних сериях нет',
      alone: 'Сравнить не с чем', muxed: 'Звук вшит в видео, послушать нельзя', limit: 'Не нашёл в пределах трафика на серию',
      error: 'Не получилось скачать звук',
    };
    const SK_BUSY = ['listen', 'wait', 'paused'], SK_AGAIN = ['none', 'alone', 'limit', 'error'];
    const SK_LEAD = 3;   // щелчок по времени: перемотка на столько раньше него
    const SK_ICON = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 5l10 7-10 7zM19 5v14"/></svg>';

    const skDuration = () => (S.video && S.video.duration > 0 && S.video.duration < Infinity ? S.video.duration : 0);
    const skList = (kind) => (AS.marks || []).filter((m) => m.kind === kind);
    const skTime = (t) => { const r = tenth(t), d = Math.round((r % 1) * 10); return fmt(r) + (d ? ',' + d : ''); };
    const skShift = (s) => (s > 0 ? '+' : s < 0 ? '−' : '') + String(Math.abs(s)).replace('.', ',') + ' с';
    const skNode = (tag, cls, text) => { const n = el(tag, cls ? { class: cls } : null); if (text != null) n.textContent = text; return n; };
    function skButton(key, text, label, run, cls) {
      const b = skNode('button', cls, text);
      b.type = 'button';
      b.dataset.f = key;
      if (label) { b.title = label; b.setAttribute('aria-label', label); }
      // после щелчка мышью фокус не держим: клавиши плеера работают дальше
      b.addEventListener('click', (e) => { if (e.detail) b.blur(); run(e); });
      return b;
    }

    // строка состояния: [текст, доля прослушанного | null]
    function skStatus(duration) {
      if (!AS.ready) return ['Смотрю в базе…'];
      if (!duration) return ['Метки появятся после запуска фильма'];
      const h = AS.hearing;
      if (h && h.state === 'listen') {
        if (!h.total) return ['Слушаю звук…', 0];
        return [`Слушаю звук: ${Math.floor(h.done / 60)} из ${Math.round(h.total / 60)} мин · ${(h.bytes / 1e6).toFixed(1).replace('.', ',')} МБ`, h.done / h.total];
      }
      if (h && h.state === 'wait') return ['Жду, пока фильм загрузится'];
      if (h && h.state === 'paused') return ['Поиск ждёт: фильм на паузе'];
      if (AS.user && AS.user.eps[AS.ep]) return ['Исправлено вами'];
      const from = (src) => (AS.marks || []).filter((m) => m.src === src && SK_KINDS[m.kind]);
      if (h && h.state === 'found' && from('heard').length) {
        return [h.left ? `Нашёл по звуку. До пропуска без кнопки: ещё ${h.left} ${h.left === 1 ? 'серия' : 'серии'}` : 'Нашёл по звуку'];
      }
      const base = from('base');
      if (base.some((m) => m.sure)) return ['Метки из базы'];
      if (base.length) return [base.some((m) => m.other) ? 'Метки из базы, но длина серии другая: только кнопка' : 'Метки из базы, не проверены: только кнопка'];
      if (h) return [SK_END[h.state] || 'Нашёл по звуку'];
      if (!AS.serial) return ['Меток нет'];
      if (!asWanted().length) return ['Меток нет. Пропуск выключен в настройках'];
      return [`Меток нет. Поиск по звуку начнётся через ${Math.max(0, Math.ceil(HEAR_AFTER - AS.watched))} с просмотра`];
    }

    // правка меток одного вида: change меняет список [начало, конец, было]
    function skChange(kind, change) {
      SK.err.textContent = '';
      asEdit((user) => {
        const list = skList(kind).map((m) => [m.start, m.end, m.was]);
        change(list);
        (user.eps[AS.ep] || (user.eps[AS.ep] = {}))[kind] = list;
      });
    }
    // false: такие времена не годятся, причина написана в окне
    function skSet(kind, i, start, end) {
      const d = skDuration();
      const why = Number.isNaN(start + end) ? 'Не понял время. Пример: 2:22,5' : start > d || end > d + 0.05 ? 'Это дальше конца серии'
        : end - start < 1 ? 'Конец должен быть хотя бы на секунду позже начала' : '';
      if (why) { SK.err.textContent = why; return false; }
      skChange(kind, (list) => { list[i] = [tenth(start), tenth(Math.min(end, d)), list[i][2]]; });
      return true;
    }

    // одна граница метки: −1 с, поле, +1 с, «Сейчас»
    function skSide(kind, i, side) {
      const at = side ? 1 : 0, name = side ? 'Конец' : 'Начало', row = skNode('div', 'up-sk-row'), key = kind + i + at;
      const mark = () => skList(kind)[i];
      const set = (t) => { const m = mark(), x = [m.start, m.end]; x[at] = t; return skSet(kind, i, x[0], x[1]); };
      const step = (dir) => (e) => {
        const m = mark(), d = e.shiftKey ? 0.1 : 1, t = (side ? m.end : m.start) + dir * d;
        set(side ? Math.min(skDuration(), Math.max(m.start + 1, t)) : Math.max(0, Math.min(m.end - 1, t)));
      };
      const input = el('input', { type: 'text', 'data-f': key, 'aria-label': `${SK_KINDS[kind][0]}: ${name.toLowerCase()}`, spellcheck: 'false' });
      input.addEventListener('change', () => { input.setAttribute('aria-invalid', String(!set(parseTime(input.value)))); });
      SK.fill.push(() => {
        const m = mark(), text = skTime(side ? m.end : m.start);
        if (input.dataset.v === text) return;   // набранное, но ещё не принятое, не затираем
        input.dataset.v = input.value = text;
        input.removeAttribute('aria-invalid');
      });
      const word = name.toLowerCase();
      row.append(skNode('span', null, name), skButton(key + '-', '−', `${name}: раньше на 1 с (с Shift на 0,1 с)`, step(-1)), input,
        skButton(key + '+', '+', `${name}: позже на 1 с (с Shift на 0,1 с)`, step(1)),
        skButton(key + 'now', 'Сейчас', `Взять текущее время фильма как ${word}`, () => set(here())));
      return row;
    }

    function skItem(kind, i) {
      const [name] = SK_KINDS[kind], id = kind + i, open = SK.open === kind + ' ' + i, mark = () => skList(kind)[i];
      const item = skNode('div'), line = skNode('div', 'up-sk-line'), from = skNode('small'), times = skNode('span', 'up-sk-times');
      // щелчок по строке раскрывает правку (одну за раз), по времени перематывает
      const edit = skButton(id + 'e', '', '', () => { SK.open = open ? '' : kind + ' ' + i; SK.err.textContent = ''; skUpdate(); }, 'up-sk-name');
      edit.append(skNode('b', null, name), from);
      edit.setAttribute('aria-expanded', String(open));
      edit.title = open ? 'Закончить править' : 'Править';
      const seek = [false, true].map((side) => {
        const t = () => (side ? mark().end : mark().start);
        const b = skButton(id + 't' + +side, '', '', () => { S.art.currentTime = Math.max(0, t() - SK_LEAD); });
        SK.fill.push(() => {
          b.textContent = skTime(t());
          b.title = `Перемотать: за ${SK_LEAD} с до ${side ? 'конца' : 'начала'}`;
          b.setAttribute('aria-label', `${name}, ${side ? 'конец' : 'начало'} ${b.textContent}. ${b.title}`);
        });
        return b;
      });
      SK.fill.push(() => { const m = mark(); from.textContent = SK_FROM[m.src] + (m.moved ? ' · сдвиг' : ''); });
      times.append(seek[0], skNode('span', null, '–'), seek[1]);
      line.append(edit, times);
      item.appendChild(line);
      if (!open) return item;
      const acts = skNode('div', 'up-sk-acts');
      const remove = skButton(id + 'x', 'Убрать', 'Убрать метку', () => { SK.open = ''; skChange(kind, (list) => list.splice(i, 1)); });
      // сдвиг: насколько правка разошлась с тем, что дал источник
      const delta = () => { const m = mark(); return m.was ? [tenth(m.start - m.was[0]), tenth(m.end - m.was[1])] : [0, 0]; };
      const season = skButton(id + 's', 'Для всего сезона', '', () => asEdit((user) => { user.shift[kind] = delta(); }));
      SK.fill.push(() => {
        const m = mark(), d = delta(), now = (AS.user && AS.user.shift[kind]) || [0, 0];
        season.hidden = !AS.serial || m.src !== 'user' || (d[0] === now[0] && d[1] === now[1]);
        season.title = `Начало ${skShift(d[0])}, конец ${skShift(d[1])} во всех сериях сезона`;
      });
      acts.append(remove, season);
      item.append(skSide(kind, i, false), skSide(kind, i, true), acts);
      return item;
    }

    // под списком: добавить, вернуть, сдвиг сезона
    function skFoot() {
      const foot = skNode('div', 'up-sk-foot'), add = skNode('div', 'up-sk-acts');
      const kinds = Object.keys(SK_KINDS).filter((kind) => !skList(kind).length);
      if (SK.open !== 'add') add.appendChild(skButton('add', 'Добавить метку', '', () => { SK.open = 'add'; skUpdate(); }));
      else add.appendChild(skNode('span', null, 'С этого места:'));
      for (const kind of SK.open === 'add' ? kinds : []) {
        const [name, len] = SK_KINDS[kind];
        add.appendChild(skButton('add' + kind, name, `Добавить метку «${name}» с этого места`, () => {
          const d = skDuration(), start = tenth(here());
          if (d - start < 1) { SK.err.textContent = 'До конца серии меньше секунды'; return; }
          SK.open = kind + ' 0';
          skChange(kind, (list) => list.push([start, tenth(Math.min(d, start + len))]));
        }));
      }
      add.hidden = !kinds.length;
      const back = skButton('back', 'Вернуть как было', 'Убрать ваши правки этой серии', () => { SK.open = ''; SK.err.textContent = ''; asEdit((user) => { delete user.eps[AS.ep]; }); });
      const shift = skNode('div', 'up-sk-acts'), text = skNode('span');
      shift.append(text, skButton('unshift', 'Убрать сдвиг', '', () => asEdit((user) => { user.shift = {}; })));
      SK.fill.push(() => {
        back.hidden = !(AS.user && AS.user.eps[AS.ep]);
        const list = Object.entries((AS.user && AS.user.shift) || {});
        shift.hidden = !list.length;
        text.textContent = 'Сдвиг сезона: ' + list.map(([kind, d]) => `${SK_KINDS[kind][0].toLowerCase()} ${skShift(d[0])} и ${skShift(d[1])}`).join('; ');
      });
      foot.append(add, back, shift);
      return foot;
    }

    // отрезки под полосой времени, пока окно открыто
    function skSegments(marks, duration) {
      // не в art-progress-highlight: Artplayer навязывает тамошним span свою ширину и сдвиг
      const wrap = S.art.template.$player.querySelector('.art-control-progress-inner');
      if (!wrap) return;
      let box = wrap.querySelector('.up-segs');
      if (!box) { box = el('div', { class: 'up-segs' }); wrap.appendChild(box); }
      box.replaceChildren(...marks.map((m) => el('span', { style: `left:${m.start / duration * 100}%;width:${(m.end - m.start) / duration * 100}%` })));
    }

    function skUpdate() {
      const d = skDuration(), ready = AS.ready && d > 0;
      if (!S.art.controls.show) S.art.controls.show = true;   // полоса с отрезками видна, пока окно открыто
      if (ready) asMarks(d);
      const [status, part] = skStatus(d);
      if (SK.status.textContent !== status) SK.status.textContent = status;
      SK.meter.hidden = part == null;
      if (part != null) SK.meter.firstChild.style.width = Math.round(part * 100) + '%';
      const h = AS.hearing, busy = h && SK_BUSY.includes(h.state);
      SK.search.hidden = !ready || !AS.serial || !S.adapter.neighbor || busy || !asWanted().length || !!(AS.hear && !(h && SK_AGAIN.includes(h.state)));
      SK.search.textContent = AS.hear ? 'Поискать заново' : 'Поискать по звуку';
      // верх окна только растёт, пока окно открыто: список под ним не прыгает при смене состояния
      SK.top.style.minHeight = SK.top.offsetHeight + 'px';
      const marks = ready ? AS.marks.filter((m) => SK_KINDS[m.kind]) : [];
      const shape = [ready, SK.open, ...marks.map((m) => m.kind)].join();
      if (shape !== SK.shape) {
        const focus = SK.box.contains(D.activeElement) ? D.activeElement.dataset.f : null;
        SK.shape = shape;
        SK.fill = [];
        const seen = {};
        SK.list.replaceChildren(...marks.map((m) => skItem(m.kind, seen[m.kind] = (seen[m.kind] ?? -1) + 1)), ...(ready ? [skFoot()] : []));
        if (focus) { const n = SK.box.querySelector(`[data-f="${focus}"]`) || SK.box; n.focus({ preventScroll: true }); }
      }
      for (const fill of SK.fill) fill();
      if (ready) skSegments(marks, d);
    }

    function skSearch() {
      const again = !!AS.hear;
      if (again) AS.hear.abort();
      AS.hearing = null;
      asHear(S.media, skDuration(), again);
      skUpdate();
    }

    const skOutside = (e) => { if (!SK.box.contains(e.target)) skClose(); };
    function skOpen() {
      if (!S.media) return;
      asLoad();
      const box = SK.box = el('div', { class: 'kf-pop up-ext up-sk open', role: 'dialog', 'aria-label': 'Пропуск', tabindex: '-1' });
      const head = skNode('div', 'kf-head');
      head.append(skNode('span', null, 'Пропуск'));
      SK.status = el('div', { class: 'up-sk-status', role: 'status' });
      SK.meter = el('div', { class: 'up-sk-meter', 'aria-hidden': 'true' }, '<i></i>');
      SK.search = skButton('search', '', '', skSearch, 'up-sk-main');
      SK.list = skNode('div', 'up-sk-list');
      SK.top = skNode('div');
      SK.top.append(SK.status, SK.meter, SK.search);
      SK.err = el('div', { class: 'up-sk-err', role: 'alert' });
      const set = el('a', { class: 'up-sk-set', href: R.url + '#riki/player/skip', target: '_blank', rel: 'noopener' }, 'Что пропускать, выключить');
      box.append(head, SK.top, SK.list, SK.err, set);
      overVideo(box);
      for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'keydown' && e.key === 'Escape') skClose(); });
      D.addEventListener('pointerdown', skOutside, true);
      SK.id = AS.id; SK.open = ''; SK.shape = '';
      AS.hold = true;
      asHide();   // идущий отсчёт снимается: пока окно открыто, сами не прыгаем
      S.host.classList.add('up-sk-open');
      S.host.appendChild(box);
      skUpdate();
      box.focus({ preventScroll: true });
    }
    function skClose() {
      if (!SK.box) return;
      D.removeEventListener('pointerdown', skOutside, true);
      SK.box.remove();
      SK.box = null; SK.fill = [];
      AS.hold = false;
      S.host.classList.remove('up-sk-open');
      const segs = S.host.querySelector('.up-segs');
      if (segs) segs.remove();
      if (SK.id === AS.id) asStay();   // то же видео: внутри отрезка после закрытия сами не прыгаем
    }

    // строка в «Улучшениях»: у сериалов и у фильмов, для которых есть метки
    function skRow() {
      const want = !!AS.id && (AS.serial || !!AS.raw);
      if (!want) SK.btn.remove();
      else if (!SK.btn.isConnected) moreAdd({ name: 'skip', index: 20, html: SK.btn });
    }
    function buildSkipPanel() {
      SK.btn = el('div', { class: 'up-btn', 'aria-label': 'Пропуск', title: 'Заставка, пересказ и титры: метки и правка' }, SK_ICON);
      SK.btn.addEventListener('click', (e) => { e.stopPropagation(); if (SK.box) skClose(); else skOpen(); });
      AS.view = () => {
        skRow();
        if (!SK.box) return;
        if (SK.id !== AS.id) skClose(); else skUpdate();
      };
    }
