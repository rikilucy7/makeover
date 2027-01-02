//! плавность: «Отладка плавности» (журнал показов, лента над фильмом, на паузе стрелки и шкала, снимок в PNG)
  // ======================================================================
  // Показ = что стояло на экране: { a, b (записи очереди), x, moves, why, phase (зерно), t, ticks (сколько разных фаз он простоял), raw }. Журнал живёт, пока его кадры есть в очереди.
  // Полоса одна на игру и паузу, всё на ней из журнала: лента показов, а над ней в игре состояние словами, на паузе подпись и кнопки.
  // На паузе стоит последний увиденный, стрелки рисуют показы из журнала тем же путём, что в движении (frcDrawOnly). За краем журнала фильм
  // без звука проигрывает отрезок вокруг этого места и журнал набирается заново (stepRefill).
  // ======================================================================
  const STEP_SECONDS = 2;            // сколько фильма держит очередь при включённом просмотре
  const STEP_BYTES = 600e6;          // и не больше стольки в текстурах очереди
  const STEP_SHOT_W = 1920;          // ширина одного кадра в PNG не больше
  const STEP_RATES = [24000 / 1001, 24, 25, 30000 / 1001, 30, 50, 60000 / 1001, 60];
  const STEP_LEAD = 0.5, STEP_TAIL = 0.15;      // с фильма: разбег отрезка до нужного места и запас после него (вперёд)
  const STEP_SETTLE = 150, STEP_WAIT = 6000;    // мс: после паузы доезжают кадры и события; дольше отрезок не ждём

  // длина очереди: обычная, а при просмотре столько кадров, сколько проходит за STEP_SECONDS, в пределах памяти
  function stepQueue(s, netSizes, have) {
    if (!S.frcStep) return FRC_QUEUE;
    const q = s.qw * s.qh;
    const slot = 4 * s.pw * s.ph + 16 * netSizes.W * netSizes.H + (hdrWant() ? 32 * q : 0);
    const want = Math.max(FRC_QUEUE, Math.min(Math.round(STEP_SECONDS * 1000 / s.fi) + FRC_QUEUE - 1, Math.floor(STEP_BYTES / slot)));
    return have && Math.abs(want - have) <= 3 ? have : want;       // мелкое уточнение частоты очередь не пересобирает
  }

  // показ ушёл на экран
  function stepNote(s, show) {
    if (!S.frcStep) return;
    const log = s.frc.log, last = log[log.length - 1];
    if (last && last.a === show.a && last.b === show.b && last.x === show.x && last.moves === show.moves) {
      if (last.raw !== show.raw) { last.raw = show.raw; last.ticks++; }      // тот же кадр фильма стоит вместо следующей фазы
      last.why ||= show.why;
      return;
    }
    Object.assign(show, { phase: s.phase, t: performance.now(), ticks: 1 });
    log.push(show);
    if (s.video.paused || !stepTimer) stepSync();      // в игре полосу ведёт таймер
  }
  // кадр ушёл из очереди: его место займёт другой. Показы с ним листать уже нельзя, ленте остаётся их цвет:
  // крупных кадров в очереди меньше, чем на STEP_SECONDS
  function stepForget(fr, old) {
    if (!fr.log.length) return;
    const held = (x) => x.a !== old && x.b !== old;
    fr.gone = [...fr.gone, ...fr.log.filter((x) => !held(x)).map((x) => ({ kind: stepKind(x), ticks: x.ticks }))].slice(-stepCells(fr));
    fr.log = fr.log.filter(held);
  }
  const stepCells = (fr) => Math.round(fr.hz * STEP_SECONDS);      // чёрточек на ленте в игре

  // на паузе: выбранный стрелками показ или последний увиденный; null = обычный показ
  function stepPick(s) {
    const fr = s.frc;
    if (!s.video.paused) fr.at = null;
    return S.frcStep && s.video.paused && !s.video.seeking ? fr.log[stepAt(fr)] || null : null;
  }
  // кадр, пришедший уже на паузе на том же месте фильма: очередь с историей из-за него не начинается заново
  const stepHolds = (s) => S.frcStep && s.video.paused && !s.video.seeking && s.frc.have && Math.abs(s.video.currentTime - s.frc.q[s.frc.q.length - 1].mt) < 0.25;

  const stepOpen = () => !!(S.on && S.frcStep && st && !st.dead && st.vis && st.video.paused && !st.video.seeking && st.frc.have && st.frc.log.length > 1);
  const stepAt = (fr) => (fr.at === null ? fr.log.length - 1 : fr.at);

  function stepGo(d) {
    if (stepRun || !stepOpen()) return;          // пока отрезок догружается, нажатия не копятся
    const fr = st.frc, to = stepAt(fr) + d;
    if (to < 0 || to >= fr.log.length) { stepRefill(d); return; }
    stepShow(to);
  }
  function stepShow(at) {
    st.frc.at = at;
    try { frcDrawOnly(st, performance.now()); } catch (e) { fail(e); }
    stepSync();
  }
  const stepTime = (show) => show.a.mt + show.x * (show.b.mt - show.a.mt);

  // ---- за краем журнала -----------------------------------------------------------------------------------------
  // Плеер про этот пуск знать не должен: события пуска, паузы и громкости до него не доходят (он слушает сам <video>, а мы документ
  // раньше). Так не мелькают его значки, а выключенный на время звук не запоминается как настройка
  let stepRun = null;        // идущая догрузка: { s, d, from, muted, t0 }
  let stepHush = null;       // <video>, чьи события сейчас не для Плеера
  for (const ev of ['play', 'playing', 'waiting', 'pause', 'volumechange']) {
    document.addEventListener(ev, (e) => { if (e.target === stepHush) e.stopPropagation(); }, true);
  }

  // ожидание по кадрам экрана: таймеры страницы на паузе под нагрузкой приходят с опозданием на секунды
  function stepWhen(ready, then) {
    const look = () => (ready() ? then() : requestAnimationFrame(look));
    requestAnimationFrame(look);
  }
  const stepAfter = (ms, then) => { const t = performance.now() + ms; stepWhen(() => performance.now() >= t, then); };

  function stepRefill(d) {
    const s = st, v = s.video, fr = s.frc, from = stepTime(fr.log[stepAt(fr)]);
    const frame = s.fi * (v.playbackRate || 1) / 1000;
    if (d < 0 ? from < frame : v.duration - from < frame * 2) return;      // край фильма
    const tail = d > 0 ? Math.max(0, Math.min(STEP_TAIL, (fr.res.slot.length - 8) * frame)) : 0;      // короткая очередь не должна вытолкнуть нужное место
    const run = stepRun = { s, d, from, frame, until: from + FRC_DELAY * frame + tail, muted: v.muted, t0: performance.now() };
    stepHush = v;
    v.muted = true;
    v.currentTime = Math.max(0, from - STEP_LEAD);
    v.play().catch(() => stepStop());
    stepSync();
    stepWhen(() => stepRun !== run || v.currentTime >= run.until || v.ended || performance.now() - run.t0 >= STEP_WAIT, () => {
      if (stepRun !== run) return;
      v.pause();
      stepAfter(STEP_SETTLE, () => stepLand(run));
    });
  }

  // отрезок сыгран: показ, следующий за прежним (или перед ним)
  function stepLand(run) {
    if (stepRun !== run) return;
    stepStop();
    if (!stepOpen()) { stepSync(); return; }
    const log = st.frc.log, gap = run.frame * 0.05;
    const at = run.d > 0 ? log.findIndex((x) => stepTime(x) > run.from + gap) : log.map(stepTime).findLastIndex((t) => t < run.from - gap);
    stepShow(at >= 0 ? at : run.d > 0 ? log.length - 1 : 0);
  }

  // вернуть паузу и звук; зовётся и когда зритель сам что-то нажал посреди отрезка
  function stepStop() {
    const run = stepRun;
    if (!run) return;
    stepRun = null;
    const v = run.s.video;
    v.pause();
    v.muted = run.muted;
    stepAfter(STEP_SETTLE, () => { if (!stepRun) stepHush = null; });      // события паузы и громкости приходят позже
  }

  function stepFps(q) {
    const d = q.slice(1).map((e, i) => e.mt - q[i].mt);
    const fps = d.length ? 1 / median(d) : 1000 / st.fi;
    return STEP_RATES.find((r) => Math.abs(r / fps - 1) < 0.0004) || fps;
  }

  const stepReal = (show) => show.a === show.b || show.x < 0.002 || show.x > 0.998;

  // чем был показ: им красится чёрточка ленты и считаются кадры
  const STEP_KINDS = { net: 'нейросеть', real: 'кадр фильма', miss: 'не успела' };
  function stepKind(show) {
    if (show.why) return 'miss';
    if (stepReal(show)) return 'real';
    if (!show.moves) return 'miss';
    if (show.b.kind) return 'real';      // 1 повтор, 2 склейка: картинка в фильме и так та же
    return 'net';
  }

  // подпись и имя файла выбранного показа
  function stepText(show) {
    const fr = st.frc, { a, b, x } = show, real = stepReal(show), kind = stepKind(show);
    const n = Math.round((x > 0.998 ? b : a).mt * stepFps(fr.q)), part = real ? 0 : Math.round(x * 100);
    const t = Math.floor(real ? (x > 0.998 ? b : a).mt : stepTime(show));
    const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, two = (v) => String(v).padStart(2, '0');
    const how = kind === 'miss' ? show.why || 'плавность не успела'
      : kind === 'net' ? 'достроен нейросетью ' + b.net + (b.low ? ` (уменьшена: ${fr.why})` : '') + (S.frcBlur ? ' · со смазом' : '')
        : real ? 'кадр фильма' : b.kind === 1 ? 'повтор кадра' : 'смена сцены';
    return {
      label: `${h ? h + ':' + two(m) : m}:${two(t % 60)} · кадр ${n}${real ? '' : ' + ' + part + ' %'} · ${how}`,
      file: `кадр-${n}-${part}.png`,
    };
  }

  // что плавность делает сейчас: [цвет, слова, идут ли достроенные кадры]
  function stepState() {
    const fr = st.frc;
    if (!frcRuns(st) || st.eased.includes('canvas')) return ['miss', 'Плавность выключена: ' + (frcRuns(st) ? EASE_WHY : st.frc.why)];
    if (frcErr()) return ['miss', 'Плавность не запустилась'];
    if (!frcPlan(st)) return ['real', 'Видео и так идёт с частотой экрана'];
    if (!fr.netOn || !fr.res?.net) return ['miss', netState()];
    // какая сеть считала последнюю достроенную пару
    const last = fr.log.findLast((x) => x.moves && x.b.net)?.b;
    return ['net', last ? `Считает ${last.net}${last.low ? ' (уменьшена)' : ''}` : 'Считает нейросеть', true];
  }
  // счётчики за последнюю секунду по журналу (на 4K очередь, а с ней и журнал, короче секунды)
  function stepCounts() {
    const log = st.frc.log, now = performance.now();
    const last = log.filter((x) => x.t > now - 1000).map((x) => [stepKind(x), x.ticks]);
    const per = 1000 / Math.max(250, Math.min(1000, now - (log[0]?.t ?? now)));
    const n = (...kinds) => Math.round(last.reduce((sum, [k, ticks]) => sum + (!kinds.length || kinds.includes(k) ? ticks : 0), 0) * per);
    return `достроено ${n('net')} из ${n()} · не успела ${n('miss')}`;
  }

  // PNG: предыдущий кадр фильма, показ, следующий кадр, подпись. Все три рисуются тем же путём и снимаются с холста в той же задаче
  function stepSave() {
    if (stepRun || !stepOpen()) return;
    const s = st, fr = s.frc, show = fr.log[stepAt(fr)], { label, file } = stepText(show);
    let left = show.a, right = show.b;
    if (stepReal(show)) {
      const k = fr.q.indexOf(show.x > 0.998 ? show.b : show.a);
      left = fr.q[k - 1] || fr.q[k]; right = fr.q[k + 1] || fr.q[k];
    }
    const alone = (e) => ({ a: e, b: e, x: 0, moves: false, phase: show.phase });
    const w = Math.min(STEP_SHOT_W, s.canvas.width), h = Math.round(w * s.canvas.height / s.canvas.width), foot = Math.max(28, Math.round(w / 32));
    const out = document.createElement('canvas');
    out.width = w * 3; out.height = h + foot;
    const g = out.getContext('2d');
    g.fillStyle = '#000'; g.fillRect(0, 0, out.width, out.height);
    try {
      [alone(left), show, alone(right)].forEach((v, i) => { frcDrawOnly(s, performance.now(), v); g.drawImage(s.canvas, i * w, 0, w, h); });
      frcDrawOnly(s, performance.now(), show);
    } catch (e) { fail(e); return; }
    g.fillStyle = '#fff'; g.font = `${Math.round(foot * 0.6)}px system-ui, sans-serif`; g.textAlign = 'center'; g.textBaseline = 'middle';
    g.fillText(label, out.width / 2, h + foot / 2, out.width);
    out.toBlob((blob) => {
      if (!blob) return;
      const link = document.createElement('a');
      link.href = URL.createObjectURL(blob);
      link.download = file;
      link.addEventListener('click', (e) => e.stopPropagation());
      document.documentElement.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    }, 'image/png');
  }

  let stepBar = null;        // { el, state, row, label, tape, cells }
  let stepTimer = 0;         // перерисовка 4 раза в секунду, пока полоса на экране
  let stepCopied = 0;        // до какого времени стоит «Скопировано»
  function stepBarMake() {
    const el = document.createElement('div');
    el.className = 'vx-step';
    el.innerHTML = '<div class="vx-step-state"><b></b><span></span></div>'
      + '<div class="vx-step-label" title="Щелчок копирует подпись"></div>'
      + '<div class="vx-step-row"><button type="button" data-d="-1" title="Показ назад (←)" aria-label="Показ назад">‹</button>'
      + '<button type="button" data-d="1" title="Показ вперёд (→)" aria-label="Показ вперёд">›</button><button type="button" data-save>Сохранить</button></div>'
      + '<canvas></canvas>'
      + `<div class="vx-step-key">${Object.entries(STEP_KINDS).map(([k, name]) => `<i class="k-${k}">${name}</i>`).join('')}</div>`;
    HOST.isolate(el);
    const q = (x) => el.querySelector(x), tape = q('canvas');
    el.querySelectorAll('button').forEach((b) => b.addEventListener('mousedown', (e) => e.preventDefault()));      // без фокуса: пробел остаётся у плеера
    el.querySelectorAll('[data-d]').forEach((b) => b.addEventListener('click', () => stepGo(+b.dataset.d)));
    q('[data-save]').addEventListener('click', stepSave);
    q('.vx-step-label').addEventListener('click', stepCopy);
    // на паузе лента = шкала: щелчок и перетаскивание выбирают показ
    const pick = (e) => {
      if (stepRun || !stepOpen()) return;
      const log = st.frc.log, box = tape.getBoundingClientRect();
      let back = Math.floor((box.right - e.clientX) / (box.width / stepBar.cells)), i = log.length - 1;
      while (i > 0 && back >= log[i].ticks) back -= log[i--].ticks;
      stepShow(i);
    };
    tape.addEventListener('pointerdown', (e) => { if (e.button) return; e.preventDefault(); tape.setPointerCapture(e.pointerId); pick(e); });
    tape.addEventListener('pointermove', (e) => { if (tape.hasPointerCapture(e.pointerId)) pick(e); });
    return { el, state: q('.vx-step-state'), row: q('.vx-step-row'), label: q('.vx-step-label'), tape, cells: 1 };
  }
  // чёрточка на показ, новые справа. В игре на всю ширину последние STEP_SECONDS, на паузе только то, что можно листать.
  // Цвета берутся у расшифровки под лентой
  function stepTape(paused) {
    const { el, tape } = stepBar, fr = st.frc, log = fr.log, dpr = window.devicePixelRatio || 1;
    const w = Math.round(tape.clientWidth * dpr), h = Math.round(tape.clientHeight * dpr);
    if (tape.width !== w || tape.height !== h) { tape.width = w; tape.height = h; }
    const g = tape.getContext('2d');
    g.clearRect(0, 0, w, h);
    const colors = {};
    for (const k in STEP_KINDS) colors[k] = getComputedStyle(el.querySelector('.k-' + k)).color;
    const shows = [...(paused ? [] : fr.gone), ...log.map((x) => ({ kind: stepKind(x), ticks: x.ticks }))];
    const total = shows.reduce((sum, x) => sum + x.ticks, 0);
    stepBar.cells = paused ? total : stepCells(fr);
    const cw = w / stepBar.cells, gap = cw >= 3 ? 1 : 0, at = paused ? stepAt(fr) : -1;
    let x = w - total * cw, mark = null;
    shows.forEach((show, i) => {
      g.fillStyle = colors[show.kind];
      for (let k = 0; k < show.ticks; k++, x += cw) g.fillRect(x, h * 0.2, Math.max(1, cw - gap), h * 0.6);
      if (i === at) mark = [x - show.ticks * cw, Math.max(1, show.ticks * cw - gap), g.fillStyle];
    });
    if (!mark) return;
    const [left, width, color] = mark;
    g.fillStyle = color; g.fillRect(left, 0, width, h);
    g.fillStyle = '#fff';
    g.fillRect(left - 2 * dpr, 0, 2 * dpr, h); g.fillRect(left + width, 0, 2 * dpr, h);
  }
  function stepCopy() {
    if (stepRun || !stepOpen() || String(getSelection())) return;      // выделили часть мышью: она и останется
    navigator.clipboard.writeText(stepText(st.frc.log[stepAt(st.frc)]).label).then(() => {
      stepCopied = performance.now() + 1000;
      stepAfter(1000, stepSync);
      stepSync();
    }, () => {});
  }
  const stepShown = () => !!(S.on && S.frcStep && S.smooth && st && !st.dead && (stepRun || !st.video.paused || stepOpen()));
  const stepPut = (node, text) => { if (node.textContent !== text) node.textContent = text; };
  function stepSync() {
    if (stepRun && stepRun.s !== st) stepStop();
    const h = stepShown() ? HOST.find() : null;
    if (!h) { clearInterval(stepTimer); stepTimer = 0; stepBar?.el.remove(); return; }
    stepBar ||= stepBarMake();
    const { el, state, row, label } = stepBar;
    // в углу Плеера, под окном с данными; старый Плеер угла не открывает: там полоса лежит сама
    if (!el.isConnected && !h.up.addCorner?.(el)) { el.classList.add('is-loose'); h.root.appendChild(el); }
    stepTimer ||= setInterval(stepSync, 250);
    const paused = !!stepRun || stepOpen();
    state.hidden = paused;
    row.hidden = label.hidden = !paused;
    if (paused) stepPut(label, stepRun ? '…' : performance.now() < stepCopied ? 'Скопировано' : stepText(st.frc.log[stepAt(st.frc)]).label);
    else {
      const [kind, words, counting] = stepState();
      state.firstChild.className = 'k-' + kind;
      stepPut(state.firstChild, words);
      stepPut(state.lastChild, counting ? ' · ' + stepCounts() : '');
    }
    stepTape(paused && !stepRun);
  }
  for (const ev of ['play', 'pause', 'seeking', 'seeked', 'emptied']) {
    document.addEventListener(ev, (e) => {
      if (!st || e.target !== st.video) return;
      if (ev !== 'pause') st.frc.at = null;
      if (ev === 'emptied') stepStop();
      stepSync();
    }, true);
  }

  document.addEventListener('visibilitychange', () => { if (document.hidden) stepStop(); });      // в скрытой вкладке кадров экрана нет
  // ← → на паузе: показы. Ловим на window раньше плеера (он слушает document). Любое другое действие посреди отрезка прерывает его,
  // и дальше плеер получает это действие как обычно
  window.addEventListener('pointerdown', (e) => { if (stepRun && !e.composedPath().includes(stepBar.el)) stepStop(); }, true);
  window.addEventListener('keydown', (e) => {
    const d = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    if (!d && stepRun && !['Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) { stepStop(); return; }
    if (!d || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || !(stepRun || stepOpen())) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    stepGo(d);
  }, true);
