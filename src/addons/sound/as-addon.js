//! вставка сборки: «Звук» как доп, живые настройки, включение и выключение
  GM_addValueChangeListener('audio1', (_k, _o, v) => {
    if (!v) return;
    muteSave = true;
    try { S = mergeDeep(DEFAULTS, v); if (S.mode !== 'tv') S.mode = 'hp'; if (S.master) resumeOwn(); onAnyChange(); } finally { muteSave = false; }
  });
  // Источник из <video> забирается навсегда, вернуть его браузер не даёт. Выключенный доп пропускает звук прямо, без обработки и задержки.
  const settle = () => { for (const e of engines.values()) { e.hold = false; e.refresh(); try { e.vd.delayTime.setTargetAtTime(frcLagMs() / 1000, e.ctx.currentTime, 0.12); } catch (x) { /* ignore */ } } };
  LIFE.hook({
    off() {
      if (ui) { ui.btn.remove(); ui.pop.remove(); ui = null; }
      delete window.__kaSnd;
      settle();
      // таймер засыпания выключен вместе с допом, поэтому усыпляем сразу; пока наше видео играет, звук идёт через этот контекст
      const playing = [...engines.values()].some((e) => e.ctx === ownCtx && e.video.isConnected && !e.video.paused);
      if (ownCtx && ownCtx.state === 'running' && !playing) { sleeping = true; ownCtx.suspend().catch(() => { sleeping = false; }); }
    },
    on() {
      ownBridge('__kaSnd', LIFE.snd);
      tick(); settle();
      if (curVideo && !curVideo.paused) wakeOwn();
      if (curVideo && !curVideo.paused) ensureOwn(curVideo).then(settle);
    },
  });
  try {
    UW.__uniplayer.on('original', ({ voice }) => {
      voiceAsk = clamp(+voice || 0, 0, 100);
      if (!LIFE.live) return;
      for (const e of engines.values()) e.refresh();
      if (voiceAsk) resumeOwn();
    });
  } catch (e) { /* плеер сайта: просить некому */ }
  // журнал просадок Плеера: переключатели и состояние звука. ход = сколько секунд звука прошло за секунду часов (1 = ровно)
  const flat = () => { const p = S[S.mode]; return { обработка: S.master, наушники: S.mode === 'hp', 'ровная громкость': p.night.on, речь: p.speech.on, 'мягкие с': p.ess.on, тихий: p.quiet.on, колонки: p.space.on, бас: p.bass.on }; };
  let was = flat(), clock = null;
  const note = (what, data) => { try { UW.__uniplayer.journal.add('звук', what, data); } catch (e) { /* журнала нет */ } };
  // список устройств меняется, когда надели или сняли наушники; названий устройств не читаем
  try { navigator.mediaDevices.addEventListener('devicechange', () => { const c = ownCtx; note('смена устройств', c ? { контекст: c.state, частота: c.sampleRate, задержка_мс: Math.round((c.outputLatency || 0) * 1000) } : {}); }); } catch (e) { /* не HTTPS */ }
  const underruns = (c) => { try { const n = c.playbackStats.underrunEvents; return typeof n === 'number' ? n : null; } catch (e) { return null; } };
  noteSound = () => {
    const now = flat();
    for (const k in now) if (now[k] !== was[k]) { try { UW.__uniplayer.journal.add('звук', k + (now[k] ? ': вкл' : ': выкл')); } catch (e) { /* журнала нет */ } }
    was = now;
  };
  // peek: панель Плеера только смотрит, счёт срывов и хода остаётся за журналом
  const probe = (peek) => {
    const e = engines.get(curVideo) || engines.values().next().value;
    if (!e) return { вкл: LIFE.live, контекст: 'нет' };
    const c = e.ctx, now = performance.now(), last = clock;
    const u = underruns(c);
    if (peek !== true) clock = { c, t: c.currentTime, now, u };
    const r = { вкл: LIFE.live, контекст: c.state, частота: c.sampleRate, задержка_мс: Math.round((c.outputLatency || 0) * 1000), обработка: !!e.chain && !e.parked };
    if (u !== null) r.срывов_всего = u;
    if (r.обработка) {
      const p = S[activeProfile()], g = e.meter().gr;
      r.выключено = [!p.night.on && 'ровная громкость', !p.speech.on && 'речь', !p.ess.on && 'мягкие «с»', !p.quiet.on && 'тихий режим', !p.space.on && (activeProfile() === 'hp' ? 'как из колонок' : 'шире'), !p.bass.on && 'бас'].filter(Boolean).join(', ');
      r.что = [p.night.on && 'ровная громкость', p.speech.on && 'речь', p.ess.on && 'мягкие «с»' + (g.ess < -0.5 ? ' −' + Math.round(-g.ess) + ' дБ' : ''), p.space.on && (activeProfile() === 'hp' ? 'звук как из колонок' : 'шире звучание'), p.bass.on && 'бас'].filter(Boolean).join(', ');
      // итог ночного режима: добавленная громкость минус то, что прижато сейчас
      if (p.night.on && isFinite(g.lev)) r.дб = Math.round((g.lev + (g.mk || 0)) * 10) / 10;
    }
    if (peek !== true && last && last.c === c && u !== null && last.u !== null) { r.срывы = u - last.u; if (r.срывы > 0) r.плохо = true; }
    if (peek !== true && last && last.c === c && now - last.now < 11500) { r.ход = (c.currentTime - last.t) * 1000 / (now - last.now); if (Math.abs(r.ход - 1) > 0.03) r.плохо = true; }
    return r;
  };
  try { UW.__uniplayer.journal.probe('звук', probe); } catch (e) { /* старый Плеер без журнала */ }
  tick();
