//! журнал просадок: кольцо в памяти, в файл только по пункту меню Violentmonkey
    // ---------- журнал просадок ----------
    // Раз в секунду читаем счётчики <video> (без вёрстки и GPU), раз в JR_ROW секунд складываем строку. Спокойные строки пишем раз в минуту,
    // остальные все. Хранится только в памяти страницы, никуда не отправляется. Адреса сайта, названия фильма и ссылок в нём нет:
    // свои строки состоят из чисел, чужие (допы) проходят через jrClean.
    // «кадров» = сколько кадров страница показала на самом деле (requestVideoFrameCallback). Счётчики <video> под нагрузкой завышают: 17 против 9,8.
    // Допам: __uniplayer.journal.add(кто, что, {числа и короткие строки}) — событие; journal.probe(кто, f) — f() раз в строку, вернуть такой же объект.
    const JR_ROW = 10, JR_MAX = 3000;
    const JR = { rows: [], at: 0, timer: 0, t0: performance.now(), probes: new Map(), n: 0, last: null, acc: null, calmAt: -1e9, src: 0, cb: 0, live: 0, pf: 0, mt: 0, fd: 0, steps: {} };
    const jrText = (s) => String(s).replace(/\S*(?:\/\/|[\p{L}\p{N}_-]\.\p{L}{2,}|\d+\.\d+\.\d+\.\d+)\S*/giu, '…').slice(0, 80);   // всё похожее на адрес выбрасываем
    function jrClean(o) {
      const r = {};
      let n = 0;
      if (!o || typeof o !== 'object') return r;
      for (const k in o) {
        const v = o[k];
        if (++n > 16) break;
        if (typeof v === 'number') r[jrText(k)] = Number.isFinite(v) ? Math.round(v * 100) / 100 : 0;
        else if (typeof v === 'boolean') r[jrText(k)] = v;
        else if (typeof v === 'string' && v) r[jrText(k)] = jrText(v);
      }
      return r;
    }
    function jrPut(row) {
      const v = S.video, out = Object.assign({ сек: Math.round((performance.now() - JR.t0) / 1000), фильм: v ? Math.round(v.currentTime) : 0 }, row);
      if (JR.rows.length < JR_MAX) JR.rows.push(out); else { JR.rows[JR.at] = out; JR.at = (JR.at + 1) % JR_MAX; }
    }
    const jrAdd = (who, what, data) => jrPut(Object.assign({ что: jrText(who) + ': ' + jrText(what) }, jrClean(data)));
    api.journal = Object.freeze({ add: jrAdd, probe(who, f) { if (typeof f === 'function') JR.probes.set(jrText(who), f); else JR.probes.delete(jrText(who)); } });

    // колбэк зовётся не на каждый кадр (на 1,5× Chrome часть пропускает): показанные считаем по presentedFrames
    function jrFrame(m) {
      const d = m && JR.pf ? m.presentedFrames - JR.pf : 1;
      JR.cb += d > 0 && d < 240 ? d : 1;
      if (!m) return;
      // длительность кадра фильма: шаг mediaTime между соседними кадрами. Берём наименьший повторившийся: при потерях шаг кратный
      const step = d === 1 ? m.mediaTime - JR.mt : 0;
      JR.pf = m.presentedFrames; JR.mt = m.mediaTime;
      if (step < 0.007 || step > 0.2) return;
      const k = Math.round(step * 1000);
      if ((JR.steps[k] = (JR.steps[k] || 0) + 1) >= 3 && !(JR.fd && JR.fd <= step + 0.0015)) JR.fd = step;
    }

    function jrTick() {
      stuckTick();
      const v = S.video, now = performance.now(), l = JR.last;
      const q = v && v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null;
      if (!q || D.hidden || v.paused || v.seeking || v.ended) { JR.last = JR.acc = null; fpsGap(); aqGap(); return; }
      JR.last = { now, tot: q.totalVideoFrames, drop: q.droppedVideoFrames, t: v.currentTime, cb: JR.cb };
      if (!l || q.totalVideoFrames < l.tot) { JR.acc = null; return; }
      const a = JR.acc || (JR.acc = { n: 0, ms: 0, shown: 0, tot: 0, drop: 0, worst: 1e9, main: 0, slip: 0, run: 0, want: 0 });
      const dt = now - l.now, drop = q.droppedVideoFrames - l.drop, tot = q.totalVideoFrames - l.tot, shown = v.requestVideoFrameCallback ? JR.cb - l.cb : tot - drop;
      a.n++; a.ms += dt; a.shown += shown; a.tot += tot; a.drop += drop;
      fpsSample(dt, shown, tot, drop, v.currentTime - l.t);
      aqTick(dt, tot, drop);
      a.worst = Math.min(a.worst, shown * 1000 / dt);
      a.main = Math.max(a.main, dt - 1000);                                              // насколько опоздал сам таймер: занят поток страницы
      a.slip += Math.max(0, dt * (v.playbackRate || 1) / 1000 - (v.currentTime - l.t));    // фильм стоял, секунд
      a.run += v.currentTime - l.t; a.want += dt * (v.playbackRate || 1) / 1000;                 // ход фильма относительно часов: 1 = ровно
      if (a.n < JR_ROW) return;
      JR.acc = null;
      const extra = {};
      let eased = false;
      for (const [who, f] of JR.probes) { try { const r = jrClean(f()); extra[who] = r; if (r['облегчено'] || r['плохо']) eased = true; } catch (e) { /* доп ошибся: строка без него */ } }
      const bad = a.drop >= 3 || a.shown < a.tot * 0.85 || a.main > 250 || a.slip > 0.3 || eased;
      if (!bad && now - JR.calmAt < 60000) return;
      if (!bad) JR.calmAt = now;
      const b = v.buffered;
      let ahead = 0;
      for (let i = 0; i < b.length; i++) if (b.start(i) <= v.currentTime && b.end(i) >= v.currentTime) ahead = b.end(i) - v.currentTime;
      jrPut(Object.assign({ кадров: +(a.shown * 1000 / a.ms).toFixed(1), худшая_секунда: Math.round(a.worst), потеряно: a.drop, поток_мс: Math.round(a.main), стоял: +a.slip.toFixed(1), запас: Math.round(ahead), ширина: v.videoWidth, высота: v.videoHeight, уровень: S.engine ? S.engine.currentQuality() : 0, выбрано: String(S.quality), ход_видео: +(a.run / a.want).toFixed(3) }, extra));
    }

    function bindJournal(art) {
      const v = S.video;
      v.addEventListener('waiting', () => { if (!v.seeking && S.played) jrPut({ что: 'ждёт поток', запас: 0 }); });
      v.addEventListener('seeked', () => jrPut({ что: 'перемотка' }));
      let vh = 0;                                          // «Кадр» шлёт resize и сам, при каждой смене зума
      v.addEventListener('resize', () => { if (v.videoHeight && v.videoHeight !== vh) { vh = v.videoHeight; jrPut({ что: 'размер видео', ширина: v.videoWidth, высота: vh }); } });
      v.addEventListener('error', () => jrPut({ что: 'ошибка видео', код: v.error ? v.error.code : 0 }));
      art.on('fullscreen', (on) => jrPut({ что: on ? 'полный экран' : 'не полный экран', ширина: W.innerWidth, высота: W.innerHeight }));
      const my = ++JR.live, seen = (now, m) => { if (my !== JR.live) return; jrFrame(m); v.requestVideoFrameCallback(seen); };
      v.addEventListener('emptied', () => { JR.pf = JR.fd = 0; JR.steps = {}; });
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(seen);
      JR.timer = setInterval(jrTick, 1000);
    }

    function saveJournal() {
      const ua = /(Chrome|Firefox|Version)\/(\d+)/.exec(navigator.userAgent) || [];
      const head = { журнал: 'просадки Плеера', плеер: typeof R === 'object' && R.version ? R.version : VERSION, браузер: ua.slice(1).join(' '), система: jrText(navigator.platform), ядер: navigator.hardwareConcurrency || 0, экран: [screen.width, screen.height, W.devicePixelRatio], сохранён_сек: Math.round((performance.now() - JR.t0) / 1000) };
      const rows = JR.rows.slice(JR.at).concat(JR.rows.slice(0, JR.at));
      const text = '{"о": ' + JSON.stringify(head) + ',\n"строки": [\n' + rows.map((r) => JSON.stringify(r)).join(',\n') + '\n]}\n';
      const d = new Date(), p = (n) => String(n).padStart(2, '0');
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const a = el('a', { href: url, download: 'prosadki-' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.json' });
      (D.body || D.documentElement).appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      if (S.art && !S.destroyed) S.art.notice.show = 'Журнал просадок сохранён, строк: ' + rows.length;
      return text;
    }
