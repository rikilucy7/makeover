//! фильм скачан, а кадра нет: перезапуск видео с того же места
    // Браузер иногда застревает на расшифровке: ошибки нет, качать нечего, и сам он не выходит. Зовёт журнал раз в секунду.
    const STUCK_S = 8, STUCK_TRIES = 2, STUCK_GOOD = 30;     // секунд без кадра; попыток подряд; столько секунд показа, и попытки забыты
    const ST = { wait: 0, tries: 0, good: 0 };
    function stuckTick() {
      const v = S.video, eng = S.engine, p = eng && eng.recover && eng.progress();
      if (!p || !S.played || S.cold || S.retryT || D.hidden || v.paused || v.ended) { ST.wait = 0; return; }
      if (v.readyState >= 3) { ST.wait = 0; if (++ST.good >= STUCK_GOOD) ST.tries = 0; return; }
      ST.good = 0;
      ST.wait = p.done && !p.broken ? ST.wait + 1 : 0;
      if (ST.wait < STUCK_S || ST.tries >= STUCK_TRIES) return;
      ST.wait = 0;
      jrPut({ что: 'скачано, а кадра нет: перезапускаю видео', попытка: ++ST.tries, готовность: v.readyState, перемотка: v.seeking, высота: v.videoHeight, видео: eng.bufferedAhead('video'), звук: eng.bufferedAhead('audio') });
      if (ST.tries > 1) aqRelieve('видео застряло');         // второй раз подряд: ещё и уходим с 4K
      eng.recover();
    }
