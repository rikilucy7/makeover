//! чистка зерна спит, когда чистить нечего: замер зерна, затухание, пробы во сне, пробуждение
  // ---- сон чистки ------------------------------------------------------------------------------------------------------------------------
  // По σ зерна нельзя отличить графику от плёнки, поэтому сила за ним не ходит. Надёжно только «чистить почти нечего»: σ долго мала →
  // сила за DG_FADE_MS сходит в 0, проходы не идут. Во сне раз в DG_PROBE_EVERY несколько кадров считаются только ради замера; две пробы
  // подряд с зерном будят. Настройка пользователя не меняется; с работающей «Пылью и царапинами» чистка не спит. Всё время = время показа фильма
  const DG_CLEAN = 0.35, DG_GRAINY = 0.5;      // σ в уровнях из 255: «чистить нечего» и «зерно есть»
  const DG_QUIET_MS = 60000;                   // столько подряд чисто: засыпаем
  const DG_FADE_MS = 2000;                     // затухание и возврат силы
  const DG_PROBE_EVERY = 20000, DG_PROBE_GAP = 1000, DG_PROBE_FRAMES = 8;      // проба во сне, вторая вслед за удачной, кадров в пробе

  // k = множитель силы, quiet = сколько подряд чисто, probe = кадров пробы осталось, wait = до следующей пробы, hits = удачных проб подряд
  const dgNapNew = (k = 1) => ({ asleep: false, k, quiet: 0, probe: 0, wait: 0, hits: 0, user: '' });
  const dgResting = (s) => !!(s && s.dg && s.dg.nap.asleep);
  const dgRuns = (s) => dgWanted(s) && !dgResting(s);

  // сразу бодрствует и считает с нуля. Накопленное остаётся, если не спала (ползунок силы на паузе не должен возвращать зерно). soft: сила возвращается плавно (проснулись сами), иначе сразу (настройки, пыль)
  function dgWake(s, why, soft) {
    const d = s && s.dg;
    if (!d) return;
    const { user, asleep } = d.nap;
    if (asleep) easeNote('чистка зерна проснулась', { по: why });
    d.nap = { ...dgNapNew(soft ? 0 : 1), user };
    d.epoch++;                                 // замер, который ещё читается, к новому счёту не относится
    if (asleep && d.set) d.set.have = false;   // во сне готовый кадр не считался: начинаем с текущего
  }

  // перемотка в том же фильме зерна не меняет: спящая спит дальше и сразу берёт пробу, у бодрствующей отсчёт чистого времени идёт дальше
  function dgSeek(s) { if (s.dg) Object.assign(s.dg.nap, { probe: 0, hits: 0, wait: DG_PROBE_EVERY }); }

  // раз на прогон, до выбора входа главного прохода. false = спит (нужные пробы считаются здесь)
  function dgNap(s, newFrame, dust) {
    const d = s.dg;
    if (!d) return true;
    const user = S.degrainK + '|' + S.degrainDust;
    if (d.nap.user !== user) {
      if (d.nap.user) dgWake(s, 'настройки', false);
      d.nap.user = user;
    }
    const n = d.nap;
    if (dust) {
      if (n.asleep) dgWake(s, 'пыль', false);
      d.nap.quiet = 0; d.nap.k = 1;
      return true;
    }
    if (!newFrame || s.video.paused) return !n.asleep;
    if (!n.asleep) {
      const calm = n.quiet >= DG_QUIET_MS;
      n.k = Math.min(1, Math.max(0, n.k + (calm ? -1 : 1) * s.fi / DG_FADE_MS));
      if (calm && n.k === 0) { n.asleep = true; n.wait = 0; easeNote('чистка зерна уснула: фильм чистый'); }
    } else if (n.probe > 0) {
      n.probe -= dgProbe(s);
    } else if ((n.wait += s.fi) >= DG_PROBE_EVERY && d.set) {
      n.wait = 0;
      n.probe = DG_PROBE_FRAMES;
      d.set.have = false;                      // прошлый кадр пробы давно не тот
    }
    return !n.asleep;
  }

  // кадр пробы: только накопление и замер, на экран ничего. Возвращает, сколько кадров посчитано
  function dgProbe(s) {
    const set = dgFrame(s, false);
    if (!set) return 0;
    const { device } = gpu, enc = device.createCommandEncoder();
    dgEncode(enc, s, set, device.importExternalTexture({ source: s.video }), true);
    device.queue.submit([enc.finish()]);
    dgPost(s);
    return 1;
  }

  // после отправки кадра с замером: читаем отпечаток
  function dgPost(s) {
    const d = s.dg;
    if (!d || !d.copied) return;
    d.copied = false;
    d.reading = true;
    const { epoch, rb } = d;
    rb.mapAsync(GPUMapMode.READ).then(() => {
      const spec = new Float32Array(rb.getMappedRange());
      let sum = 0;
      for (let i = 1; i < 64; i++) sum += spec[i];
      const valid = spec[64] > 0.5;
      rb.unmap();
      d.reading = false;
      if (valid && s.dg === d && d.epoch === epoch) dgHeard(s, Math.sqrt(sum / 63) * 255);
    }).catch(() => { d.reading = false; });
  }

  function dgHeard(s, sigma) {
    const n = s.dg.nap;
    s.dg.sigma = sigma;
    if (!n.asleep) { n.quiet = sigma < DG_CLEAN ? n.quiet + DG_LEARN_EVERY * s.fi : 0; return; }
    if (sigma < DG_GRAINY) { n.hits = 0; return; }
    if (++n.hits >= 2) { dgWake(s, 'зерно', true); kick(); } else n.wait = DG_PROBE_EVERY - DG_PROBE_GAP;
  }
