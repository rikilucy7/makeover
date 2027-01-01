//! авто-облегчение, когда видеокарта не успевает, и возврат качества
  // ---- авто-облегчение -------------------------------------------------------------------------------------------
  // Шаги по порядку; шаг применяется, только если эта возможность сейчас включена. Настройки не меняются: список шагов живёт в st.eased.
  // Третий элемент: подпись в панели и в журнале. Четвёртый: шаг виден глазом, поэтому нужен только при отставании холста (lagging), а не
  // при паре потерянных кадров. Пятый: своя доля опоздавших кадров (без HDR на 25–30 % фильм ещё идёт ровно, холст убираем только с 40 %).
  const EASE_STEPS = [
    ['sr', () => !!st && st.srOn, 'без нейросети чёткости'],          // пользы от неё меньше всего: уступает раньше пыли и чистки
    ['dust', () => dgRuns(st) && !!st.dg?.set?.dust, 'без «Пыли и царапин»'],   // добавка к чистке (кадр вперёд и задержка звука): уходит раньше неё
    ['degrain', () => dgRuns(st), 'без чистки зерна'],             // самое дорогое из добавленного поверх
    ['depthRare', () => DEPTH.on(), 'карта глубины реже'],
    ['scaler', () => scalerNow() === 4, 'увеличение проще'],          // на глаз заметно меньше всего остального
    ['xt', () => !!st && st.xtBlur, 'без «Цвета врозь» и ореола стиля'],
    ['nnUL', () => nnWanted() && S.nnUL, 'нейро-режимы: Мощный → обычные'],
    ['nn', () => nnWanted(), 'без нейро-режимов'],
    ['adaptive', () => S.sharpMode === 1 && !!st && st.sharpOn, 'Adaptive → RCAS'],
    ['fine', () => S.fineOn && S.fine > 0, 'без Фактуры'],
    ['dehaze', () => !!S.dehazeOn, 'без дымки'],
    ['depth', () => DEPTH.on(), 'без «Глубины»', true],
    ['hdr', () => hdrWant(), 'без HDR', true],
    ['canvas', () => !S.split, 'без обработки, исходное видео', true, 0.4],
  ];
  const easeText = (s) => EASE_STEPS.filter(([k]) => s.eased.includes(k)).map(([, , t]) => t).join(', ');
  const EASE_COOLDOWN = 4000;       // мс между шагами: чтобы увидеть эффект предыдущего
  const DROP_WINDOW = 5000;         // мс, окно подсчёта потерянных кадров
  const DROP_LIMIT = 3;             // столько потерянных кадров за окно считается «просадками»
  const dropLimit = (s) => Math.max(DROP_LIMIT, DROP_WINDOW / s.fi / 20);    // и не меньше двадцатой доли: пара потерянных за 5 с не видна
  const GPU_SHARE = 0.7;            // доля интервала кадра видео, выше которой GPU считается перегруженным
  // Отставание холста: время от отправки кадра до готовности на видеокарте. Без посторонней нагрузки 9 мс, худшее 28 мс (M4, полный экран);
  // при ней четверть кадров и больше приходит позже своего срока, хотя сам <video> кадров почти не теряет.
  const LAG_WINDOW = 2500, LAG_MIN = 30;                     // мс и число кадров для вывода; при показе реже 12 к/с хватает полного по времени окна
  const LATE_HOLD = 6000;           // мс: при свободной видеокарте короткий рывок (чужая программа, занятая страница) ничего не снимает
  const HEAVY_MS = 1500, HEAVY_SHARE = 0.6;                  // тяжёлая просадка: столько мс большинство кадров опаздывает в полтора срока и больше
  const FREE_SHARE = 0.7;           // видеокарта занята меньше: потерянные кадры не от «Картинки», если и холст успевает
  const LAG_SHARE = 0.25;                                    // столько опоздавших кадров = холст не успевает
  const CALM_SHARE = 0.15, CALM_MIN = 10;                    // не больше стольких медленных кадров = спокойно
  const lagLimit = (s) => Math.max(s.fi, 30);                // при 60 к/с один кадр в очереди ещё не опоздание
  // Ровная задержка не рывок: на Windows ответ видеокарты может всегда идти 80–90 мс (сбавила частоту, очередь драйвера), а кадры сменяются
  // плавно. Опоздал тот, кто пришёл заметно позже обычного (LAG_JUMP срока), кого пришлось пропустить, или когда холст отстал от звука
  const LAG_JUMP = 0.6, LAG_SYNC = 150, LAG_SKIP = 1000;     // доля срока; мс; пометка пропущенного кадра
  const lagUsual = (s) => { const l = s.lagLog.map((x) => x[1]).sort((a, b) => a - b); return l[l.length >> 2] || 0; };
  const lateFrom = (s, lim) => Math.max(lim, Math.min(LAG_SYNC, lagUsual(s) + s.fi * LAG_JUMP));
  // Спокойно = как обычно на этой машине и этом видео: s.base, 90-й процентиль задержки до облегчения. 4K на M4: в покое 18–25 мс, под чужими
  // заданиями по 30 мс 130–240. Без холста меряем крошечной пробой, у неё в покое 2 мс
  const calmLimit = (s) => (s.eased.includes('canvas') ? 10 : Math.min(lagLimit(s), Math.max(s.base * 1.3, lagLimit(s) * 0.7)));
  const BACK_HOLD = 15000, BACK_HOLD_MAX = 60000;            // мс спокойствия перед возвратом одного шага; повторная просадка удваивает
  const BACK_FORGET = 300000;                                // столько без просадок после возврата: ожидание снова самое короткое
  const BACK_WARM = 2000;                                    // возвращённый шаг разгоняется: эти кадры не судим
  const TRIAL_MS = 1500, BACK_WATCH = 10000;                 // репетиция возврата холста; сразу после возврата следим строже
  // Шаг должен помочь: если после него кадры опаздывают почти так же, дело не в нём. Возвращаем и VAIN_HOLD не трогаем
  const VAIN_SHARE = 0.8, VAIN_HOLD = 600000;
  const EASE = { hold: {}, backT: -1e9, last: '' };          // общее для всех видео на странице; hold: сколько ждать возврата каждого шага
  const holdOf = (k) => EASE.hold[k] || BACK_HOLD;
  const HDR_TAU_UP = 4, HDR_TAU_DOWN = 150;   // мс: карта HDR растёт мгновенно (дульная вспышка 1–3 кадра успевает), спадает за ~150 мс (без мерцания)
  const HDR_GLOW_K = 3;                       // «Свечение» 100% = избыточная энергия источника × 3 после размытия
  const droppedOf = (s) => s.video.getVideoPlaybackQuality?.().droppedVideoFrames || 0;

  // первые секунды фильма всё запускается сразу (шейдеры, чистка, разгон видеокарты), и провал в них о нагрузке не говорит
  const START_QUIET = 8000;
  function quiet(s, ms = 2500) { const now = performance.now(); if (!s.video.paused) s.born ||= now; s.quietUntil = Math.max(now + ms, s.quietUntil, s.born ? s.born + START_QUIET : 0); s.dropLog.length = 0; s.lagLog.length = 0; s.calmT = s.quietUntil; s.hdrReset = true; s.znReset = true; s.srReset = true; if (s.trial) s.trial = now; }
  function easeFresh(s, now) { s.easeT = s.calmT = now; s.msHist = []; s.dropLog.length = 0; s.lagLog.length = 0; easeTell(); }
  // ---- договор с «Авто» Плеера: сначала уходим с 4K, потом снимаем видимое ----------------------------------------
  const RESIZE_QUIET = 5000;        // столько после смены качества нагрузку не судим
  const QUALITY_WAIT = 15000;       // столько ждём эффекта от 1080p, прежде чем снимать видимое
  const easeQ = () => UW.__uniplayer?.quality;      // у старого Плеера его нет: всё как без договора
  // кадры уже сейчас опаздывают, хоть и не так, чтобы что-то снимать: на 4K не хватит точно
  const tight = (s) => s.lagLog.length >= LAG_MIN && performance.now() - s.lagLog[s.lagLog.length - 1][0] < LAG_WINDOW && lagShare(s, lagLimit(s)) > CALM_SHARE;
  // true / false = слежу за нагрузкой, тяжело / справляюсь; null = не слежу, за потерями на 4K смотрит сам Плеер
  function easeTell() {
    const Q = easeQ();
    if (!Q?.busy) return;
    const s = st, v = !S.on || !S.autoEase || !s || s.dead ? null : s.eased.length > 0 || !!s.trial || tight(s);
    if (EASE.toldQ === Q && EASE.told === v) return;
    EASE.toldQ = Q; EASE.told = v;
    try { Q.busy('картинка', v); } catch (e) { /* ошибка Плеера не должна ронять обработку */ }
  }
  // Сменилось качество: всё пересобирается под новый размер, видеокарта разгоняется, и первые секунды о нагрузке не говорят.
  // Обычная задержка на 4K и 1080p тоже разная. Если с 4K ушли по нашей просьбе, ждать больше нечего
  function easeVideo(s) {
    const h = s.video.videoHeight;
    if (!h) return;
    if (s.vh && h !== s.vh) { s.relieved = false; s.waitQ = 0; quiet(s, RESIZE_QUIET); s.base = 0; s.baseT = 0; }
    s.vh = h;
  }
  const CHANGE_QUIET = 2500;        // после смены настройки собираются конвейеры: это не нагрузка
  function resetEase(s) { if (s.eased.includes('hdr') || s.eased.includes('canvas')) hdrAgain(s); s.eased = []; s.trial = 0; s.cut = null; s.vain = {}; easeFresh(s, performance.now()); }
  // цена кадра стала другой: замеры начинаем заново, снятое не возвращаем
  function easeRemeasure(s) { s.cut = null; easeFresh(s, performance.now()); }
  // зритель сам что-то переключил: нагрузка другая, и Плеер может пробовать 4K, не досиживая прежний отдых
  function easeChanged() {
    if (!st) return;
    resetEase(st);
    st.quietUntil = Math.max(st.quietUntil, performance.now() + CHANGE_QUIET);
    try { easeQ()?.fresh?.(); } catch (e) { /* ошибка Плеера не должна ронять обработку */ }
  }
  // потерянные кадры за окно. Пополняем и подрезаем на каждом кадре фильма, с холстом и без: иначе после снятия холста окно не стареет
  // и три потерянных кадра не пускают обработку назад до перемотки
  function dropSeen(s, now) {
    s.dropLog.push([now, droppedOf(s)]);
    while (s.dropLog.length > 1 && now - s.dropLog[0][0] > DROP_WINDOW) s.dropLog.shift();
  }
  // мешают ли потери вернуть шаг. HDR, холст и плавность снимаются только по отставанию, поэтому редкие потери самого видео им не помеха:
  // считаем с десятой доли кадров
  const lossy = (s) => { const x = EASE_STEPS.find((y) => y[0] === s.eased[s.eased.length - 1]); return losing(s, x && x[3] ? Math.max(DROP_LIMIT, DROP_WINDOW / s.fi / 10) : dropLimit(s)); };
  // кадры теряются, и облегчение может помочь. Chrome теряет их и сам (сеть, чужая программа, занятая страница): тогда видеокарта
  // свободна, холст приходит вовремя, и снимать нечего
  const lagKnown = (s) => s.lagLog.length >= LAG_MIN || (s.lagLog.length >= 10 && lagSpan(s) >= LAG_WINDOW * 0.8);
  const gpuFree = (s) => { const g = gpuLoad(s); return !!g && g.load < FREE_SHARE; };
  const late = (s, share = lagShare(s, lagLimit(s))) => lagKnown(s) && share >= LAG_SHARE;
  function losing(s, limit = dropLimit(s)) { return droppedRecent(s) >= limit && lagKnown(s) && (!gpuFree(s) || lagShare(s, lagLimit(s)) > CALM_SHARE); }
  // опоздания, о которых пора судить: видеокарта занята или это длится уже LATE_HOLD
  function lateLong(s, now, is) {
    if (!is) { s.lateT = 0; return false; }
    s.lateT ||= now;
    return !gpuFree(s) || now - s.lateT >= LATE_HOLD;
  }
  const droppedRecent = (s) => (s.dropLog.length ? droppedOf(s) - s.dropLog[0][1] : 0);
  // карта источников стояла: начинаем её заново и не отдыхаем, пока не увидим кадр
  function hdrAgain(s) { s.hdrReset = true; s.hdrHave = false; s.hIdle = false; s.hSeen = performance.now(); }

  const easeNote = (what, data) => { try { UW.__uniplayer?.journal?.add('картинка', what, data); } catch (e) { /* журнал не обязателен */ } };

  // готов очередной кадр (или проба, пока холст убран): lag = от отправки до готовности
  function lagSeen(cur, lag) {
    if (cur.dead || cur.video.paused || cur.video.seeking || document.hidden) return;
    const now = performance.now();
    if (now < cur.quietUntil) return;
    cur.lagLog.push([now, lag]);
    const dt = Math.min(200, now - (cur.lagLog.length > 1 ? cur.lagLog[cur.lagLog.length - 2][0] : now));
    while (now - cur.lagLog[0][0] > LAG_WINDOW) cur.lagLog.shift();
    dropSeen(cur, now);
    if (cur.trial) { checkTrial(cur, now); return; }
    learnBase(cur, now);
    checkEase(cur);
    easeBack(cur, now, dt);
  }
  // новый кадр не нарисован: видеокарта ещё занята тремя прошлыми
  function lagSkip(cur) {
    const now = performance.now();
    if (cur.video.paused || cur.video.seeking || document.hidden || now < cur.quietUntil) return;
    cur.lagLog.push([now, LAG_SKIP]);
  }
  // обычная задержка этой машины на этом видео: учимся, пока ничего не снято и кадры успевают
  function learnBase(s, now) {
    if (s.eased.length || s.lagLog.length < LAG_MIN || now - s.baseT < 1000 || lagShare(s, lagLimit(s)) > 0.1) return;
    s.baseT = now;
    const l = s.lagLog.map((x) => x[1]).sort((a, b) => a - b), p = l[Math.floor(l.length * 0.9)];
    s.base = s.base ? s.base * 0.9 + p * 0.1 : p;
  }
  // интервал кадров видео. Под нагрузкой кадры пропускаются и шаг времени кратно больше: так не учимся. Реже кадры и правда идут,
  // только если шаг долго один и тот же и потерянных кадров нет
  function learnFi(s, ms) {
    if (ms < s.fi * 1.5) { s.fi += (ms - s.fi) * 0.1; s.fiLog.length = 0; return; }
    const d = droppedOf(s);
    if (s.fiLog.length && (d !== s.fiDrop || Math.abs(ms - s.fiLog[0]) > ms * 0.05)) s.fiLog.length = 0;
    s.fiDrop = d;
    if (s.fiLog.push(ms) >= 24) { s.fi = ms; s.fiLog.length = 0; }
  }
  const lagShare = (s, lim) => { const from = lateFrom(s, lim); return s.lagLog.reduce((n, [, l]) => n + (l > from ? 1 : 0), 0) / Math.max(1, s.lagLog.length); };

  // крошечная работа для видеокарты: проба или место для метки времени (в совсем пустом проходе Metal метку не ставит)
  function tinyPass(enc, s, timestampWrites) {
    s.probeTex ||= mkTex(8, 8, 'rgba8unorm');
    enc.beginRenderPass({ colorAttachments: [{ view: s.probeTex.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }], ...(timestampWrites && { timestampWrites }) }).end();
  }
  // холст убран облегчением: сколько ждёт видеокарта, узнаём крошечной работой раз в 2 кадра
  function easeProbe(cur) {
    if (!gpu || ++cur.probeN % 2) return;
    const { device } = gpu;
    const enc = device.createCommandEncoder();
    tinyPass(enc, cur);
    const t0 = performance.now();
    device.queue.submit([enc.finish()]);
    device.queue.onSubmittedWorkDone().then(() => lagSeen(cur, performance.now() - t0)).catch(() => {});
  }

  const lagSpan = (s) => (s.lagLog.length ? s.lagLog[s.lagLog.length - 1][0] - s.lagLog[0][0] : 0);
  const rifeOn = (s) => frcPlan(s) > 0 && frcEff(s) >= 4;    // RIFE сама держит очередь длинной и облегчает себя сама (frcSecond): по отставанию не судим
  // большинство кадров за последние HEAVY_MS опаздывает намного: ждать по шагу незачем, сразу обычное видео
  function heavy(s, now) {
    if (lagSpan(s) < HEAVY_MS) return false;
    const l = s.lagLog.filter((x) => now - x[0] <= HEAVY_MS), lim = lateFrom(s, lagLimit(s) * 1.5);
    return l.length >= 8 && l.filter((x) => x[1] > lim).length / l.length >= HEAVY_SHARE;
  }
  // сняли тот же шаг, что недавно возвращали: в следующий раз он ждёт вдвое дольше
  function harder(now, keys) {
    const k = EASE.last;
    if (now - EASE.backT > BACK_FORGET) EASE.hold = {};
    else if (keys.includes(k) && now - EASE.backT < Math.max(120000, holdOf(k))) EASE.hold[k] = Math.min(BACK_HOLD_MAX, holdOf(k) * 2);
  }

  // «Аниме» и «Плавность» сначала сбавляют сами: видимые шаги (и холст) только если тяжело и после этого. true = ждём их
  function easeOwn(s) {
    const a = s.an;
    if (anWanted(s) && a && !a.err) {
      if (a.set && a.want === a.set.key && a.set.n > AN_WARM) anShort(s, a.set);      // пока новая сеть не показала себя, ничего не снимаем
      return true;
    }
    if (frcPlan(s) <= 0) return false;
    frcLower(s);
    easeFresh(s, performance.now());
    return true;
  }

  function checkEase(cur) {
    if (cur.dead || cur.trial || (cur.pass && !cur.hIdleOn) || cur.video.paused || cur.video.seeking || document.hidden) return;
    const now = performance.now();
    if (now < cur.quietUntil) return;
    dropSeen(cur, now);
    if (cur === st && anDrop(cur)) return;        // «Аниме» на «Авто» сначала уменьшает свою сеть
    if (!S.autoEase || cur !== st) return;
    const share = lagShare(cur, lagLimit(cur)), rife = rifeOn(cur), can = (x) => !cur.eased.includes(x[0]) && !(cur.vain[x[0]] > now) && x[1]();
    const isLate = !rife && late(cur, share), hard = !rife && heavy(cur, now), judge = lateLong(cur, now, isLate || hard);
    let steps = [], isHeavy = false;
    const back = EASE_STEPS.find((x) => x[0] === EASE.last);
    const added = EASE_STEPS.slice(0, 3).find(can);                  // пыль, чистка и сеть чёткости
    if (hard && judge) { steps = added ? [added] : EASE_STEPS.filter((x) => x[3] && can(x)); isHeavy = steps.length > 0; }   // с ними сначала только они
    // только что вернули шаг, а кадры снова опаздывают: снимаем его же, не дожидаясь полного окна
    else if (!rife && back && now - EASE.backT < BACK_WATCH && lagSpan(cur) >= 1000 && cur.lagLog.length >= 8 && share >= 0.4 && can(back)) steps = [back];
    const med = cur.msHist.length >= 9 ? cur.msHist.slice().sort((a, b) => a - b)[4] : 0;   // медиана: разовые скачки (компиляция) не в счёт
    const dn = droppedRecent(cur);
    // долгий расчёт сам по себе не беда: свободная видеокарта сбавляет частоту и считает дольше, но к сроку. Снимаем, только если это видно по кадрам
    const busy = med > GPU_SHARE * cur.fi && (rife || share > CALM_SHARE || dn >= dropLimit(cur));
    if (!steps.length) {
      if (now - cur.easeT < EASE_COOLDOWN) return;
      const lagging = isLate && judge;
      if (!busy && !lagging && !(losing(cur) && (judge || !gpuFree(cur)))) return;
      if (easeVain(cur, now, badness(cur, share))) return;
      const step = EASE_STEPS.find((x) => can(x) && (!x[3] || (lagging && share >= (x[4] || 0))));
      if (!step) return;
      steps = [step];
    }
    // видимые шаги ждут, пока Плеер уходит с 4K; до harder, чтобы ожидание не удваивало паузу возврата. Тяжёлая просадка не ждёт
    const seen = steps.some((x) => x[3]);
    if (seen && easeOwn(cur)) return;
    if (seen && !isHeavy && now < cur.waitQ) return;
    let relieved = false;
    try { relieved = seen && !!easeQ()?.relieve?.('картинка'); } catch (e) { /* ошибка Плеера: снимаем сами */ }
    if (relieved) {
      cur.waitQ = now + QUALITY_WAIT; cur.relieved = true;
      easeNote('просим 1080p вместо 4K', { late: Math.round(share * 100), drop: dn });
      if (!isHeavy) { easeFresh(cur, now); return; }
    }
    cur.cut = { keys: steps.map((x) => x[0]), bad: badness(cur, share) };
    easeCut(cur, steps, { late: Math.round(share * 100), med: busy ? Math.round(med) : 0, drop: dn });
  }
  // насколько плохо идут кадры: доля опоздавших и доля потерянных
  const badness = (s, share) => share + droppedRecent(s) * s.fi / DROP_WINDOW;
  function easeVain(cur, now, bad) {
    const cut = cur.cut;
    cur.cut = null;
    if (!cut || bad < cut.bad * VAIN_SHARE || cut.keys.includes('canvas') || !cut.keys.every((k) => cur.eased.includes(k))) return false;
    cur.eased = cur.eased.filter((k) => !cut.keys.includes(k));
    for (const k of cut.keys) cur.vain[k] = now + VAIN_HOLD;
    if (cut.keys.includes('hdr')) hdrAgain(cur);
    easeNote('не помогло, возвращено: ' + EASE_STEPS.filter((x) => cut.keys.includes(x[0])).map((x) => x[2]).join(', '), { late: Math.round(bad * 100) });
    easeFresh(cur, now);
    syncUi();
    kick();
    return true;
  }
  function easeCut(cur, steps, data = {}) {
    const now = performance.now();
    harder(now, steps.map((x) => x[0]));
    easeNote('облегчено: ' + steps.map((x) => x[2]).join(', '), data);
    for (const x of steps) cur.eased.push(x[0]);
    cur.easeWhy = [data.late >= LAG_SHARE * 100 ? `опоздало ${data.late} % кадров` : '', data.med ? `видеокарта ${data.med} мс` : '', data.drop ? `потеряно ${data.drop}` : ''].filter(Boolean).join(', ');
    easeFresh(cur, now);
    cur.ms = 0;
    syncUi();
    kick();
  }

  // спокойно дольше holdOf(шаг): возвращаем последний снятый шаг, следующий только ещё через столько же
  function easeBack(cur, now, dt) {
    if (!cur.eased.length || cur !== st || cur.lagLog.length < CALM_MIN) return;
    if (lagShare(cur, calmLimit(cur)) > CALM_SHARE) { cur.calmT = now; return; }
    if (lossy(cur)) { cur.calmT = Math.min(now, cur.calmT + 2 * dt); return; }      // время с потерями вычитается из спокойного, а не обнуляет его
    const k = cur.eased[cur.eased.length - 1], wait = holdOf(k);
    if (now - cur.calmT < wait) return;
    cur.eased.pop();
    if (k === 'hdr' || k === 'canvas') hdrAgain(cur);
    if (k === 'canvas') { cur.trial = now; easeFresh(cur, now); kick(); return; }
    EASE.backT = now; EASE.last = k;
    easeNote('возвращено: ' + EASE_STEPS.find((x) => x[0] === k)[2], { wait: Math.round(wait / 1000) });
    cur.quietUntil = now + BACK_WARM;
    easeFresh(cur, now);
    syncUi();
    kick();
  }

  // репетиция: кадры считаются за видео, холст ещё не виден. Успевает: показываем, нет: зритель ничего не заметил, ждём дольше
  function checkTrial(cur, now) {
    if (lagSpan(cur) < TRIAL_MS * 0.8 && now - cur.trial < TRIAL_MS * 3) return;
    const ok = rifeOn(cur) || (cur.lagLog.length >= 12 && lagShare(cur, lagLimit(cur)) < LAG_SHARE);
    cur.trial = 0;
    EASE.backT = now; EASE.last = 'canvas';
    if (ok) { cur.soft = true; easeNote('возвращено: ' + EASE_STEPS.find((x) => x[0] === 'canvas')[2], { wait: Math.round(holdOf('canvas') / 1000) }); }
    else { cur.eased.push('canvas'); harder(now, ['canvas']); easeNote('рано возвращать обработку', { late: Math.round(lagShare(cur, lagLimit(cur)) * 100), wait: Math.round(holdOf('canvas') / 1000) }); }
    easeFresh(cur, now);
    syncUi();
    kick();
  }

  // сети и чистка меряются своими метками, отдельно от цепочки: сколько они берут на кадр видео
  // «Аниме» на повторах не считает: в расход идёт только посчитанная доля
  const netMs = (s) => (anWanted(s) ? (s.an && s.an.set && s.an.set.n ? s.an.set.ms * s.an.set.share : 0) : s.srOn && s.sr && s.sr.msN && !stillShown(s) ? s.sr.ms : 0) + dgMs(s);

  // сколько времени видеокарты уходит на один показанный кадр и какая это доля его срока. Цепочка считается на каждый показанный кадр
  // (с «Плавностью» их столько, сколько у экрана), нейросеть один раз на кадр видео. 1 = кадр готов ровно к сроку
  function gpuLoad(s) {
    if (!s.vis || !(s.ms > 0) || !(s.fi > 0)) return null;
    const film = 1000 / s.fi, smooth = s.frc.lastDraw && performance.now() - s.frc.lastDraw < 1000 && s.frc.hz > 0;
    const need = Math.max(film, smooth ? Math.min(S.frcFps || s.frc.hz, s.frc.hz) : 0);
    const net = gpu.ts ? netMs(s) : 0;
    // с чисткой время цепочки включает всё. Без неё «Аниме» в цепочку не входит (метка начала стоит после него), а метки цепочки
    // и сети чёткости накладываются на части видеокарт: та же поправка, что в панели сетей
    const chain = smooth || (!dgMs(s) && (anWanted(s) || s.ms < net)) ? s.ms : Math.max(0, s.ms - net);
    const load = (chain * need + net * film) / 1000;
    return { load, ms: load * 1000 / need, chain };
  }
  // что в «Картинке» включено, сколько это занимает и что выключено: строки «вкл» и «выкл» в углу плеера.
  // Снятое облегчением идёт отдельной строкой, спрятанные в Панели группы не называем
  function workNow(s, g) {
    if (!S.on) return { on: '', off: 'Картинка' };
    const took = (ms) => (ms >= 0.05 ? ' ' + msText(ms) : ''), eased = (k) => s.eased.includes(k);
    const list = [      // название, включено, своя настройка, шаг облегчения
      ['чистка зерна' + (dgResting(s) ? ' отдыхает: фильм чистый' : took(dgMs(s))), S.degrain, 'degrain', 'degrain'],
      ['пыль', S.degrain && S.degrainDust && !s.dustWhy, 'degrainDust', 'dust'],
      ['Аниме', anWanted(s), 'aWhen'],
      ['нейросеть чёткости', S.sr > 0, 'sr', 'sr'],
      ['HDR', hdrWant(), 'hdr', 'hdr'],
      ['плавность', S.frc > 0 && frcEff(s) > 0, 'frc'],
      ['глубина', S.eOn && S.ePlans > 0, 'ePlans', 'depth'],
      ['зоны', S.zn || S.zb || nnWanted(), 'zn', 'nn'],
      ['дымка', S.dehazeOn, 'dehazeOn', 'dehaze'],
    ].filter(([, , key, step]) => keyLive(key) && !eased(step));
    const names = (want) => list.filter((x) => !!x[1] === want).map((x) => x[0]);
    const base = s.vis ? (S.pilot ? 'Авто «' + ['Чисто', 'Кино', 'Дерзко'][S.pilotLook] + '»' : 'Картинка') + took(g ? g.chain : 0) : 'исходное видео';
    return { on: [base, ...names(true)].join(' · '), off: names(false).join(' · ') };
  }
  // строка журнала: зовёт Плеер раз в 10 секунд
  let canvasFrames = 0;     // сколько кадров холст показал за всё время: по нему счётчик Плеера в углу считает честно
  function easeJournal() {
    const s = st;
    if (!s || s.dead) return { вкл: false };
    const l = s.lagLog.map((x) => x[1]).sort((a, b) => a - b), at = (p) => (l.length ? Math.round(l[Math.min(l.length - 1, Math.floor(l.length * p))]) : 0);
    const g = gpuLoad(s), now = workNow(s, g);
    return { вкл: S.on, холст: s.vis, HDR: !!s.hdrCfg && s.vis, кадров_холста: canvasFrames, gpu: s.vis ? +s.ms.toFixed(1) : 0, gpu_кадр: g ? +g.ms.toFixed(1) : 0, gpu_доля: g ? +g.load.toFixed(3) : 0, задержка: at(0.5), задержка95: at(0.95), облегчено: easeText(s), повод: s.eased.length ? s.easeWhy : '', мешает: S.on && s.dustWhy ? 'пыль: ' + s.dustWhy : '', работает: now.on, выключено: now.off, нейро: neuroLine(s) };
  }
