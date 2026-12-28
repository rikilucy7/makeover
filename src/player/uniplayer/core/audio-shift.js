//! сдвиг звука относительно картинки (hls.js)
    // Звук у hls.js лежит в отдельном SourceBuffer (и когда в потоке он внутри видео: разбирает сам). Подменяем на нём timestampOffset:
    // hls.js ставит и читает своё значение, а в буфере лежит оно же плюс сдвиг. «+»: звук позже. Уже лежащий в буфере звук стирается
    // и грузится заново, картинка не трогается. Пока сдвиг 0, буфер не подменяется вовсе.
    const SHIFT_MAX = 1;   // с
    const clampShift = (s) => Math.max(-SHIFT_MAX, Math.min(SHIFT_MAX, +s || 0));
    function audioShift(Hls, hls, first) {
      let want = clampShift(first), sb = null, vb = null;
      const patched = new WeakSet();
      const patch = () => {
        if (!sb || !want || patched.has(sb)) return;
        const b = sb, add = b.appendBuffer;
        let proto = b, off = null, has = 0;       // has: сколько нашего уже в timestampOffset
        while (proto && !(off = Object.getOwnPropertyDescriptor(proto, 'timestampOffset'))) proto = Object.getPrototypeOf(proto);
        if (!off) return;
        patched.add(b);
        Object.defineProperty(b, 'timestampOffset', { configurable: true, get: () => off.get.call(b) - has, set: (v) => off.set.call(b, v + has) });
        b.appendBuffer = (data) => {              // перед дописыванием: здесь буфер точно свободен
          if (has !== want) { off.set.call(b, off.get.call(b) + want - has); has = want; }
          add.call(b, data);
        };
      };
      // конец фильма: при сдвиге последний кусок звука hls.js считает дырой и конца потока не объявляет, «ended» не приходит.
      // Встали у конца, а картинка и звук загружены целиком: объявляем конец сами
      const tail = (b) => (b && b.buffered.length ? b.buffered.end(b.buffered.length - 1) : 0);
      const finish = () => {
        const l = hls.levels[hls.loadLevel], d = l && l.details;
        if (want && d && !d.live && tail(vb) > d.edge - 0.5 && tail(sb) > d.edge + want - 0.5 && hls.media.currentTime > d.edge - SHIFT_MAX - 0.5) hls.trigger(Hls.Events.BUFFER_EOS, {});
      };
      hls.on(Hls.Events.MEDIA_ATTACHED, (e, d) => d.media.addEventListener('waiting', finish));
      hls.on(Hls.Events.MEDIA_DETACHING, () => { if (hls.media) hls.media.removeEventListener('waiting', finish); sb = vb = null; });   // буферы уходят вместе с MediaSource
      hls.on(Hls.Events.BUFFER_CREATED, (e, d) => {
        sb = (d.tracks.audio && d.tracks.audio.buffer) || null; vb = (d.tracks.video && d.tracks.video.buffer) || null;
        patch();
      });
      return (sec) => {
        const s = clampShift(sec);
        if (s === want) return;
        want = s; patch();
        if (!sb) return;
        hls.trigger(Hls.Events.BUFFER_FLUSHING, { startOffset: 0, endOffset: Infinity, type: 'audio' });
        const v = hls.media;                      // перемотка на то же место: без неё Chrome после стирания копит отставание, +21 мс за раз
        if (v) v.currentTime = v.currentTime;
      };
    }
