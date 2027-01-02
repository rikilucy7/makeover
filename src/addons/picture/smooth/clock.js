//! плавность: часы показа (чистые функции, без DOM и видеокарты)
  // ======================================================================
  // Кадры фильма идут по своим часам, экран по своим. Показ не считается от прихода последнего кадра: время на экране идёт ровным ходом,
  // на период экрана за каждый его кадр, и отстаёт от <video> на D. На столько же задерживается звук.
  // ======================================================================
  const FRC_DELAY = 2.5;        // D в кадрах фильма: пара для показа и поток по ней (и куски сети) готовы с запасом
  const FRC_DEAD = 6;           // мс: расхождение с целью меньше этого не трогаем, иначе ход перестаёт быть ровным
  const FRC_PULL = 0.025;       // быстрее, чем на эту долю скорости, не догоняем
  const FRC_WARMUP = 12;      // кадров после сброса: отставание берём средним, первый кадр после пуска часто приходит раньше обычного на десятки мс
  const FRC_LOST = 80;          // мс: дальше это уже сбой, встаём на место сразу

  const frcClockNew = () => ({ off: null, n: 0, shown: null, tick: 0, D: 0 });

  // новый кадр фильма: mt = его время (с), edt = когда его показал бы сам <video> (мс), rate = скорость, fi = интервал кадров (мс экрана)
  function frcClockFrame(c, edt, mt, rate, fi) {
    const off = edt - mt * 1000 / rate;
    if (c.off === null || Math.abs(off - c.off) > 100) { c.off = off; c.n = 1; }
    else if (c.n < FRC_WARMUP) c.off += (off - c.off) / ++c.n;
    else c.off += 0.02 * Math.max(-12, Math.min(12, off - c.off));
    if (Math.abs(FRC_DELAY * fi - c.D) > 4) c.D = FRC_DELAY * fi;
  }

  // кадр экрана: now = его метка (мс), V = период экрана (мс), dur = кадр фильма (с), anchor = время любого кадра (с).
  // Возвращает время фильма (с), которое должно быть на экране; повторный вызов внутри того же кадра экрана отдаёт то же
  function frcClockTick(c, now, V, rate, dur, anchor) {
    if (c.shown !== null && now - c.tick < V * 0.5) return c.shown;
    const n = c.shown === null ? 0 : Math.max(1, Math.round((now - c.tick) / V));
    c.tick = now;
    const target = (now + V - c.off - c.D) * rate / 1000, ms = rate / 1000;
    if (c.shown !== null) c.shown += n * V * ms;
    const err = c.shown === null ? Infinity : target - c.shown;
    if (Math.abs(err) > FRC_LOST * ms) c.shown = frcClockSnap(target, V * ms / dur, dur, anchor);
    else if (Math.abs(err) > FRC_DEAD * ms) c.shown += Math.sign(err) * ms * Math.min(FRC_PULL * n * V, (Math.abs(err) / ms - FRC_DEAD) * 0.02);
    return c.shown;
  }

  // при кратных частотах (24 на 60 Гц: шаг 0,4 кадра) ставим ход на сетку так, чтобы настоящие кадры попадали на экран как есть
  function frcClockSnap(t, step, dur, anchor) {
    for (let q = 1; q <= 5; q++) {
      if (Math.abs(step * q - Math.round(step * q)) > 0.02) continue;
      return anchor + Math.round((t - anchor) / dur * q) / q * dur;
    }
    return t;
  }
