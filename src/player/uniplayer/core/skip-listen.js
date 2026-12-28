//! заставка и титры по звуку, когда в базе меток нет: сравнение с соседней серией (отпечаток: intro-print.js, в Worker)
    // ---------- пропуск: поиск по звуку ----------
    // Качается самая лёгкая дорожка (озвучка на музыке не мешает), ступенями и только пока фильму хватает буфера. Образец заставки
    // и найденное по сериям лежат в своей базе (ключ: сериал и сезон), еженедельная замена базы меток их не трогает.
    // Пределы трафика на серию: пока образца нет, сравниваются две серии (PAIR), часть предела заставка оставляет титрам (KEEP).
    const HEAR_AFTER = 30, HEAR_BUFFER = 30, HEAR_PAIR = 40e6, HEAR_KEEP = 10e6, HEAR_LIMIT = 15e6, HEAR_AROUND = 45, HEAR_EDGE = 5, HEAR_MISSES = 2;
    const HEAR_STEPS = { intro: [180, 360, 600], outro: [120, 300] };
    // окно ступени: заставка от начала, титры от конца; не дальше середины серии
    const hearZone = (kind, step, seconds) => (kind === 'intro' ? [0, Math.min(step, seconds / 2)] : [Math.max(seconds - step, seconds / 2), seconds]);
    const skipThemes = rikiIdb('riki-skip-intro');
    const skipKey = (media) => (media.imdb || 'site:' + media.film) + '.' + media.season;   // сериал и сезон

    // тело Worker: копит звук двух серий и отвечает, где в текущей общий отрезок
    function listenJob(P) {
      const tracks = { cur: new Map(), other: new Map() };   // секунда начала куска → отсчёты
      // куски встают на свои места по времени: пропущенное заполняется тишиной, иначе всё после дыры съедет
      const print = (name, speed) => {
        const parts = [...tracks[name]].sort((a, b) => a[0] - b[0]), p = new P.Printer(speed), from = parts[0][0];
        let n = 0;
        for (const [at, pcm] of parts) {
          const pos = Math.round((at - from) * P.RATE);
          if (pos > n) { p.push(new Float32Array(pos - n)); n = pos; }
          p.push(pcm.subarray(n - pos));
          n = Math.max(n, pos + pcm.length);
        }
        return p.done(from);
      };
      // 25/24 и обратно («PAL») пробуются, только если обычная скорость не нашла
      const find = (theme, speeds) => {
        for (const speed of speeds) {
          const hit = P.locate(theme, print('cur', speed));
          if (hit) return hit;
        }
        return null;
      };
      self.onmessage = ({ data: m }) => {
        if (m.pcm) { tracks[m.name].set(m.at, m.pcm); return; }
        if (m.drop) { tracks[m.drop].clear(); return; }
        // пара: отрезок сразу в текущей серии (образец вырезан из неё же, искать его в ней заново нельзя: раздуется на запас)
        const hit = m.theme ? find(m.theme, m.wide ? [1, 25 / 24, 24 / 25] : [1]) : P.learn(print('cur', 1), print('other', 1));
        if (hit) {
          hit.theme.eps = [...new Set([...((m.theme && m.theme.eps) || []), ...m.eps])];
          hit.theme.seen = hit.theme.eps.length;
          hit.trusted = P.trusted(hit.theme);
        }
        postMessage(hit);
      };
    }

    // ждать, пока фильму хватает буфера и его смотрят; о причине ожидания говорит tell
    async function hearCalm(signal, tell) {
      for (;;) {
        signal.throwIfAborted();
        const v = S.video, t = v.currentTime, b = v.buffered;
        let ahead = 0;
        for (let i = 0; i < b.length; i++) if (b.start(i) <= t + 0.5 && b.end(i) > t) ahead = b.end(i) - t;
        const still = v.paused || D.hidden;
        if (!still && !v.seeking && ahead >= Math.min(HEAR_BUFFER, v.duration - t - 1)) break;
        tell({ state: still ? 'paused' : 'wait' });
        await new Promise((ok) => setTimeout(ok, 1000));
      }
      await new Promise((ok) => (W.requestIdleCallback || setTimeout)(ok));
    }

    // один кусок: отсчёты ровно по длине из плейлиста (иначе время уползает) и секунда последнего звука в нём
    async function hearPart(part, ctx, signal, spent, calm) {
      for (;;) {
        await calm();
        const one = new AbortController(), cut = () => one.abort();
        signal.addEventListener('abort', cut);
        S.video.addEventListener('waiting', cut);   // фильму не хватило сети: уступаем сразу, кусок возьмём позже
        try {
          const sound = await hlsAudio(part, ctx, one.signal, (n) => { spent.bytes += n; });
          const pcm = new Float32Array(Math.round(part.seconds * ctx.sampleRate)), n = sound.numberOfChannels;
          for (let c = 0; c < n; c++) {
            const x = sound.getChannelData(c);
            for (let i = Math.min(x.length, pcm.length) - 1; i >= 0; i--) pcm[i] += x[i] / n;
          }
          const end = soundEnd(sound);
          return { pcm, loud: end ? part.at + Math.min(end, part.seconds) : 0 };
        } catch (e) {
          if (signal.aborted || !one.signal.aborted) throw e;
        } finally {
          signal.removeEventListener('abort', cut);
          S.video.removeEventListener('waiting', cut);
        }
      }
    }

    // media: серия сериала; kinds: чего не хватает ('intro', 'outro'); found(метка) зовётся по мере нахождения; tell(ход) говорит, что
    // происходит: { state: 'listen', done, total (секунды звука), bytes } | 'wait' | 'paused', а в конце итог 'found' (left: сколько ещё
    // серий до прыжка без кнопки) | 'similar' | 'none' | 'limit' | 'alone' | 'muxed'; again: забыть прошлые промахи сезона
    const HEAR_RANK = ['alone', 'limit', 'none', 'similar', 'found'];
    async function skipListen(media, kinds, duration, signal, found, tell, again) {
      const key = skipKey(media), ep = media.episode;
      const rec = (await skipThemes.get(key)) || {};
      // время звука и видео идёт от одного начала; дорожка бывает короче видео, отрезки от этого не сдвигаются
      let out = { state: 'alone' };
      const rank = (state, left) => { if (HEAR_RANK.indexOf(state) >= HEAR_RANK.indexOf(out.state)) out = { state, left }; };
      const give = (kind, x, theme) => {
        if (!x.trusted) { rank('similar'); return; }
        found({ kind, start: x.start, end: Math.min(x.end, duration), len: x.after ? duration : x.end, sure: theme.seen >= 3 });
        rank('found', Math.max(0, 3 - theme.seen));
      };
      const todo = [];
      for (const kind of kinds) {
        const r = rec[kind] || (rec[kind] = { theme: null, at: 0, miss: 0, found: {} });
        const old = r.found[ep];
        if (again) r.miss = 0;
        if (old && Math.abs(old.duration - duration) <= 3) give(kind, old, r.theme);
        else if (r.miss < HEAR_MISSES) todo.push(kind);
        else rank('none');
      }
      if (!todo.length) { tell(out); return; }
      const master = media.sources[0].url, bad = new Set(), spent = { bytes: 0 };
      const calm = () => hearCalm(signal, tell);
      await calm();
      const first = await hlsAudioPick(master, rec.name, bad, signal);
      if (!first) { tell({ state: 'muxed' }); return; }   // нет отдельной дорожки, которую возьмёт декодер
      rec.name = first.name;
      const next = S.adapter.neighbor(media), tracks = { cur: first, other: null };
      // секунда начала куска → { end: где кончается, loud: последний звук }
      const loaded = { cur: new Map(), other: new Map() };
      // сколько секунд звука слушаем на этой ступени и сколько из них уже есть
      let total = 0;
      const progress = () => {
        const done = [...loaded.cur, ...loaded.other].reduce((a, [at, x]) => a + x.end - at, 0);
        tell({ state: 'listen', done: Math.min(done, total), total, bytes: spent.bytes });
      };
      const listen = async () => { await calm(); progress(); };
      const job = blobWorker(audioPrints + '\n(' + listenJob + ')(audioPrints());'), ctx = new W.OfflineAudioContext(1, 1, 8000);
      const ask = (m) => new Promise((ok, fail) => {
        job.worker.onmessage = (e) => ok(e.data);
        job.worker.onerror = (e) => fail(new Error(e.message || 'Worker не запустился'));
        job.worker.postMessage(m);
      });
      const drop = (side) => { loaded[side].clear(); job.worker.postMessage({ drop: side }); };
      const pick = async (side, url, name) => { drop(side); tracks[side] = await hlsAudioPick(url, name, bad, signal); return tracks[side]; };
      // false: кончился предел трафика
      const load = async (side, [from, to], limit) => {
        for (const part of tracks[side].parts) {
          // огрызок в конце дорожки (сотые секунды) декодер не берёт
          if (part.seconds < 0.1 || part.at + part.seconds <= from || part.at >= to || loaded[side].has(part.at)) continue;
          if (spent.bytes >= limit) return false;
          let x;
          try { x = await hearPart(part, ctx, signal, spent, listen); } catch (e) {
            if (e.name !== 'EncodingError') throw e;
            bad.add(tracks[side].name);   // не тот кодек: берём следующую по весу дорожку
            if (!await pick(side, side === 'cur' ? master : next.url, tracks.cur.name)) throw e;
            return load(side, [from, to], limit);
          }
          loaded[side].set(part.at, { end: part.at + part.seconds, loud: x.loud });
          job.worker.postMessage({ name: side, at: part.at, pcm: x.pcm }, [x.pcm.buffer]);
          progress();
        }
        return true;
      };
      const covered = (side, t) => t <= 0 || t >= tracks[side].seconds || [...loaded[side]].some(([at, x]) => t >= at && t <= x.end);
      // отрезок не упирается в край скачанного, то есть не обрезан
      const whole = (side, from, to) => covered(side, from - HEAR_EDGE) && covered(side, to + HEAR_EDGE);
      const uncut = (hit) => whole('cur', hit.from, hit.to) && (!hit.other || whole('other', ...hit.other));
      let lost = false;   // соседняя серия не читается: в этой серии к ней не возвращаемся
      const loadOther = async (kind, step, limit) => {
        try {
          if (!tracks.other && !await pick('other', next.url, tracks.cur.name)) throw new Error('у соседней серии нет дорожки');
          return await load('other', hearZone(kind, step, tracks.other.seconds), limit);
        } catch (e) {
          if (signal.aborted) throw e;
          log('соседняя серия:', e && e.message);
          lost = true;
          return false;
        }
      };
      try {
        for (const kind of todo) {
          const r = rec[kind], limit = r.theme ? HEAR_LIMIT : HEAR_PAIR - (kind === 'intro' && todo.includes('outro') ? HEAR_KEEP : 0);
          if (spent.bytes >= limit) { rank('limit'); continue; }   // до этого вида очередь не дошла: не промах
          drop('cur'); drop('other');
          // по ступеням, пока не найдётся целый отрезок; pair: сравнение с соседней серией, иначе поиск образца
          const climb = async (pair) => {
            let hit = null;
            for (const [i, step] of HEAR_STEPS[kind].entries()) {
              const [from, to] = hearZone(kind, step, tracks.cur.seconds);
              total = (to - from) * (pair ? 2 : 1);
              let all = await load('cur', hearZone(kind, step, tracks.cur.seconds), limit);
              if (pair) all = await loadOther(kind, step, limit) && all;
              const ready = loaded.cur.size && (!pair || loaded.other.size);
              if (ready) hit = await ask(pair ? { eps: [ep, next.episode] } : { theme: r.theme, eps: [ep], wide: !all || i === HEAR_STEPS[kind].length - 1 });
              if (!all || (hit && uncut(hit))) break;
            }
            return hit;
          };
          let hit = null;
          if (r.theme) {
            const at = kind === 'intro' ? r.at : tracks.cur.seconds - r.at;
            total = 2 * HEAR_AROUND;
            await load('cur', [at - HEAR_AROUND, at + HEAR_AROUND], limit);
            if (loaded.cur.size) hit = await ask({ theme: r.theme, eps: [ep] });
            if (!hit || !uncut(hit)) hit = await climb(false) || hit;
          }
          if (!hit && next && !lost) hit = await climb(true);
          if (!hit) {
            if (lost || (!next && !r.theme)) continue;   // сравнить было не с чем: не промах
            r.miss++;
            rank('none');
          } else {
            const end = tracks.cur.seconds;
            // после титров ещё не тихо больше 5 с: следующую серию сами не включаем (len метки)
            let after = false;
            if (kind === 'outro') { const all = await load('cur', [hit.to, end], limit); after = !all || Math.max(...[...loaded.cur.values()].map((x) => x.loud)) - hit.to > 5; }
            const x = { start: hit.from, end: hit.to, after, trusted: hit.trusted, duration };
            r.theme = hit.theme; r.miss = 0; r.at = kind === 'intro' ? hit.from : end - hit.from; r.found[ep] = x;
            signal.throwIfAborted();
            give(kind, x, hit.theme);
          }
          await skipThemes.set(key, rec);
        }
        tell(out);
      } finally { job.end(); }
    }
