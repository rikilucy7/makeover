//! настоящая длина серии по звуку: у видео в конце бывает лишняя тишина, и метки чужой на вид версии на самом деле свои
    // ---------- пропуск: конец звука ----------
    // Куски качаются с конца по одному (около 10 с, ~160 КБ), пока не найдётся звук. Найденное лежит в своей базе:
    // еженедельная замена базы меток его не трогает.
    const SKIP_TAIL_PARTS = 13, SKIP_QUIET = 10 ** (-70 / 20);
    const skipTails = rikiIdb('riki-skip-tail');

    // секунда последнего не тихого отсчёта в куске; 0: весь кусок тишина
    function soundEnd(buffer) {
      let last = -1;
      for (let c = 0; c < buffer.numberOfChannels; c++) {
        const x = buffer.getChannelData(c);
        for (let i = x.length - 1; i > last; i--) if (Math.abs(x[i]) > SKIP_QUIET) { last = i; break; }
      }
      return (last + 1) / buffer.sampleRate;
    }

    // где кончается звук, если дальше тишина дольше 3 с; 0: такого хвоста нет (или тише уже некуда искать)
    async function tailFind(list, signal) {
      const ctx = new W.OfflineAudioContext(1, 1, 8000), from = list.parts.length - 1;
      for (let i = from; i >= 0 && from - i < SKIP_TAIL_PARTS; i--) {
        await new Promise((ok) => (W.requestIdleCallback || setTimeout)(ok));
        signal.throwIfAborted();
        const part = list.parts[i];
        if (part.seconds < 0.1) continue;   // огрызок в конце дорожки декодер не берёт
        const end = soundEnd(await hlsAudio(part, ctx, signal));
        if (!end) continue;
        const at = part.at + Math.min(end, part.seconds);
        return list.seconds - at > 3 ? at : 0;
      }
      return 0;
    }

    // запомненное или найденное сейчас; у другой версии видео (другая длина) ищется заново
    async function tailEnd(key, duration, list, signal) {
      const saved = await skipTails.get(key).catch(() => null);
      if (saved && Math.abs(saved.duration - duration) <= 1) return saved.end;
      const end = await tailFind(list, signal);
      await skipTails.set(key, { duration, end }).catch((e) => log('конец звука не сохранён:', e && e.message));
      return end;
    }
