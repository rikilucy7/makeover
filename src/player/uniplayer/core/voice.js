//! «Приглушить оригинал»: куски озвучки чистятся в Worker наперёд и отдаются hls.js вместо скачанных (GM-ключи voice, voiceAmount)
    // Только отдельная дорожка AAC в MPEG-TS (Kinopub). Фильм чистку не ждёт: загрузчик придерживает кусок звука, только пока впереди
    // есть звук в буфере, не успели или сомневаемся: отдаётся исходный. Выключено: ни запросов, ни таймера, а Worker живёт ещё WARM.
    const VOICE_FILES = '__VOICEFILES__';      // сеть: { wasm, model: { url, size, sha } }, подставляет сборка
    const VOICE_TICK = 250, VOICE_LEAD = 3, VOICE_NEAR = 0.6, VOICE_WARM = 60000, VOICE_AHEAD = 90, VOICE_HOLD = 8, VOICE_SAFE = 10, VOICE_BAD = 6, VOICE_FIT = 0.8, VOICE_JOB = 30000;
    // LEAD: сколько секунд должно остаться играть куску, чтобы его стоило чистить; NEAR: насколько близко к текущему месту меняем звук;
    // BAD: по стольким кускам судим, подходит ли дорожка; FIT: с такой долей узнанного оригинала речь правда убрана (voice-dsp.js);
    // WARM: сколько мс после выключения Worker и чистые куски ждут, что включат снова
    const voiceId = () => String((S.media && (S.media.film || S.media.id)) || '');
    const voicePref = () => (store.get('voice', {}) || {})[voiceId()] || {};
    function voiceSave(patch) {
      const next = { ...voicePref(), ...patch };
      store.set('voice', keepLast(store.get('voice', {}), voiceId(), next.on || next.orig ? next : null));
    }
    const voiceAmount = () => { const n = +store.get('voiceAmount', 100); return n >= 10 && n <= 100 ? n : 100; };
    // что вышло с куском: [начало строки в углу, пояснение]; % подставляется
    const VOICE_HOW = {
      ok: ['оригинал тише на %', ''],
      weak: ['оригинал убран плохо', 'звук озвучки здесь не совпадает с оригиналом'],
      off: ['оригинал не убран', 'озвучка здесь не совпала с оригиналом'],
      quiet: ['оригинал', 'здесь молчит, убирать нечего'],
      wait: ['оригинал', 'здесь ещё не готово'],
    };
    const VOICE_AC3 = (t) => /(^|[^a-z])e?c-?3/i.test((t.audioCodec || '') + ' ' + (t.name || ''));

    // ----- сеть и Worker: одни на страницу, пока чистка включена -----
    let voiceNet = null;
    async function voiceFile(db, f) {
      let data = await db.get(f.sha).catch(() => null);
      if (data && data.byteLength === f.size) return data;
      try {
        const r = await W.fetch(f.url, { credentials: 'omit' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        data = await r.arrayBuffer();
      } catch (e) { throw new Error('файлы не скачались (' + e.message + ')'); }
      const hash = [...new Uint8Array(await W.crypto.subtle.digest('SHA-256', data))].map((b) => b.toString(16).padStart(2, '0')).join('');
      if (hash !== f.sha) throw new Error('файлы скачались с ошибкой');
      await db.set(f.sha, data).catch((e) => log('сеть не сохранилась:', e && e.name));
      return data;
    }
    function voiceStart() {
      if (voiceNet) return voiceNet;
      const net = voiceNet = { job: null, waits: new Map(), seq: 0, ready: null };
      net.ask = (message) => new Promise((ok, fail) => {
        const id = ++net.seq, timer = setTimeout(() => { net.waits.delete(id); fail(new Error('Worker не отвечает')); voiceStop(); }, VOICE_JOB);
        net.waits.set(id, (m) => { clearTimeout(timer); if (m) ok(m); else fail(new Error('Worker остановлен')); });
        net.job.worker.postMessage({ ...message, id });
      });
      net.ready = (async () => {
        const db = rikiIdb('riki-voice'), [wasm, model] = await Promise.all([voiceFile(db, VOICE_FILES.wasm), voiceFile(db, VOICE_FILES.model)]);
        const plain = await new W.Response(new W.Blob([wasm]).stream().pipeThrough(new W.DecompressionStream('gzip'))).arrayBuffer();
        if (voiceNet !== net) throw new Error('выключено');
        net.job = blobWorker('const joinBytes = ' + joinBytes + ';\n' + pesFromTs + '\n(' + voiceJob + ')((' + voiceGlue + ')(), (' + voiceDsp + ')(), pesFromTs);');
        net.job.worker.onmessage = (e) => { const done = net.waits.get(e.data.id); net.waits.delete(e.data.id); if (done) done(e.data); };
        net.job.worker.onerror = (e) => { log('чистка звука:', e.message); voiceStop(); };
        const r = await net.ask({ init: true, wasm: plain, model });
        if (r.error) throw new Error(r.message);
      })();
      return net;
    }
    function voiceStop() {
      const net = voiceNet;
      voiceNet = null;
      if (!net) return;
      if (net.job) net.job.end();
      for (const done of net.waits.values()) done(null);
      net.waits.clear();
    }

    // ----- один поток hls.js -----
    function makeVoice(far) {
      let hls = null;
      const done = new Map();       // ключ куска озвучки → { data: ArrayBuffer|null, tag, start, end, how (VOICE_HOW) }
      const given = new Map();      // что отдано плееру: ключ → { tag ('' = исходный), start, end }
      const raw = new Map(), theirs = new Map(), flushed = new Set();
      let timer = 0, cool = 0, ready = false, busy = false, gone = false, held = null, orig = null, origName = '', dubUrl = '', flushTag = '', fails = 0, again = 0, gen = 0, took = 0;
      let why = '', note = '';
      const hows = [];              // что вышло с кусками, где в оригинале говорят, по порядку
      const alien = () => hows.length >= VOICE_BAD && hows.every((x) => x === 'off');
      // чистим дальше, но человеку говорим, что толку почти нет
      const hint = () => (hows.length >= VOICE_BAD && hows.slice(-VOICE_BAD).filter((x) => x !== 'ok').length > VOICE_BAD / 2
        ? 'Почти не действует: звук этой озвучки не совпадает с оригиналом. Попробуйте другую озвучку' : '');
      const keyOf = (f) => farKey(f.url, f.byteRange[0], f.byteRange[1]);
      // с какой силой и по какой дорожке почищено: другая метка = кусок устарел
      const tagNow = () => voiceAmount() + ' ' + origName;
      const say = (text) => { if (why !== text) { why = text; if (text) log('приглушить оригинал:', text); voice.paint(); } };
      const ahead = () => { const x = hls.audioForwardBufferInfo || hls.mainForwardBufferInfo; return x ? x.len : 0; };
      const trim = (map, n) => { for (const k of map.keys()) { if (map.size <= n) break; map.delete(k); } };
      const release = (data) => { const h = held; held = null; if (h) h.ok(data); };

      const tracks = () => (hls.audioTracks || []).filter((t) => t.url && !VOICE_AC3(t));
      // { dub, orig } или { why }
      function pair() {
        const dub = (hls.audioTracks || [])[hls.audioTrack];
        if (!dub || !dub.url) return { why: 'У фильма нет отдельной дорожки звука' };
        if (VOICE_AC3(dub)) return { why: 'Эту озвучку (AC-3) чистить нельзя' };
        const list = tracks(), manual = list.find((t) => t.name === voicePref().orig);
        let found = manual;
        if (!found) {
          const got = omPickAudio(list.map((t) => ({ id: t.name, label: t.name, lang: t.lang })), omCountries());
          if (!got.item) return { why: got.why };
          found = list.find((t) => t.name === got.item.id);
        }
        return found.url === dub.url ? { dub, orig: found, why: 'Выбранная озвучка и есть оригинал' } : { dub, orig: found };
      }

      // байты куска озвучки: то, что плеер уже брал, диск или сеть. null: кусок вот-вот скачает запас, ждём
      async function dubBytes(f, bufferEnd) {
        const key = keyOf(f);
        if (raw.has(key)) return raw.get(key);
        let data = await far.take(f);
        if (!data) {
          if (far.busyWith() && f.start >= bufferEnd - 0.5) return null;
          data = (await hlsBytes({ url: f.url, range: f.byteRange }, AbortSignal.timeout(VOICE_JOB))).buffer;
        }
        raw.set(key, data); trim(raw, 6);
        return data;
      }
      async function origBytes(from, to) {
        const out = [];
        for (const p of orig.parts.filter((x) => x.at + x.seconds > from && x.at < to)) {
          const key = farKey(p.url, p.range && p.range[0], p.range && p.range[1]);
          let data = theirs.get(key);
          if (!data) { data = (await hlsBytes(p, AbortSignal.timeout(VOICE_JOB))).buffer; theirs.set(key, data); trim(theirs, 6); }
          out.push(data);
        }
        return out;
      }
      async function job(frags, i, amount, bufferEnd) {
        const f = frags[i], mine = gen, net = voiceNet;
        const dub = [frags[i - 1] ? await dubBytes(frags[i - 1], bufferEnd) : null, await dubBytes(f, bufferEnd), frags[i + 1] ? await dubBytes(frags[i + 1], bufferEnd) : null];
        if (!dub[1] || (frags[i + 1] && !dub[2])) return;
        const their = await origBytes(f.start - 4, f.start + f.duration + 4);
        if (gone || mine !== gen || net !== voiceNet) return;
        const r = their.length ? await net.ask({ dub, orig: their, amount: amount / 100 }) : { data: null, matched: false };
        if (gone || mine !== gen) return;
        // sure = 0: сеть не нашла в оригинале речи
        const how = r.matched ? (r.fit < VOICE_FIT ? 'weak' : 'ok') : r.sure ? 'off' : 'quiet';
        done.set(keyOf(f), { data: r.data || null, tag: amount + ' ' + origName, start: f.start, end: f.start + f.duration, how });
        if (r.error === 'format') { fails = 3; return say('Формат этой дорожки чистить нельзя'); }
        if (r.error) { log('чистка звука:', r.message); if (++fails >= 3) say('Не получается почистить звук'); return; }
        fails = 0;
        if (how !== 'quiet') hows.push(how);
        if (alien()) say('Оригинал не совпал: другой монтаж или не та дорожка');
        voice.paint();
        if (r.ms) { took = r.ms; log('кусок ' + Math.round(f.start) + ' с почищен за ' + Math.round(r.ms) + ' мс'); }
      }

      // то, что плеер уже взял исходным (или с другой силой), заменяем, даже посреди играющего куска: буфер звука дальше стирается и берётся заново
      function flush(tag) {
        const from = S.video.currentTime + VOICE_NEAR;
        let at = Infinity, first = '';
        if (tag !== flushTag) { flushTag = tag; flushed.clear(); }
        for (const [key, g] of given) {
          if (g.end < from + 1 || g.start >= at || g.tag === tag) continue;
          const x = done.get(key);
          if (!tag || (x && x.data && x.tag === tag && !flushed.has(key + tag))) { at = g.start; first = key; }
        }
        if (at === Infinity) return;
        if (tag) flushed.add(first + tag);      // одно место не стираем дважды
        for (const [key, g] of given) if (g.start >= at) given.delete(key);
        at = Math.max(at, from);
        hls.trigger(lib.hls.Events.BUFFER_FLUSHING, { startOffset: at, endOffset: Number.POSITIVE_INFINITY, type: 'audio' });
      }

      async function tick() {
        if (held && (why || ahead() < VOICE_HOLD)) release(null);
        if (!ready || busy || !S.played || S.cold || !S.video || performance.now() < again) return;
        const p = pair();
        if (p.why) { say(p.why); return; }
        const t = hls.audioTracks[hls.audioTrack], d = t && t.details;
        if (!d) return;
        if (d.live || !d.fragments.length || d.fragments[0].encrypted) return say('Этот поток чистить нельзя');
        if (p.orig.name !== origName) { drop(); origName = p.orig.name; }
        if (p.dub.url !== dubUrl) { dubUrl = p.dub.url; fails = 0; hows.length = 0; say(''); }
        if (alien() || fails >= 3) return;
        const now = S.video.currentTime, amount = voiceAmount(), main = hls.mainForwardBufferInfo;
        say('');
        const tag = tagNow();
        flush(tag);
        for (const [k, x] of done) if (x.end < now - 60 || x.start > now + 600) done.delete(k);
        const have = held && done.get(held.key);
        if (have && have.tag === tag) release(have.data);
        // фильм важнее: пока у самого плеера мало запаса, канал и процессор не занимаем
        if (!main || (main.len < VOICE_SAFE && main.end < S.video.duration - 1)) return;
        const bufferEnd = now + ahead(), frags = d.fragments;
        const stale = (f) => { const x = done.get(keyOf(f)); return !x || (x.data && x.tag !== tag); };
        // сначала то, что играет, потом дальше по порядку; придержанный кусок за пределами AHEAD берём, если ближе чистить нечего
        let i = frags.findIndex((f) => f.start + f.duration >= now + VOICE_LEAD && f.start < now + VOICE_AHEAD && stale(f));
        if (i < 0 && held) i = frags.findIndex((f) => keyOf(f) === held.key && stale(f));
        if (i < 0) return;
        busy = true;
        try {
          if (!orig) {
            const x = await hlsText(p.orig.url, AbortSignal.timeout(VOICE_JOB)), list = hlsParts(x.text, x.url);
            if (!list) { fails = 3; return say('Дорожку оригинала прочитать нельзя'); }
            orig = list;
          }
          await job(frags, i, amount, bufferEnd);
        } catch (e) {
          // обрыв сети или протухшая ссылка: плеер обновит поток сам, мы пробуем позже
          again = performance.now() + 5000; orig = null;
          log('чистка звука:', e && e.message);
        } finally { busy = false; }
      }
      // другая дорожка оригинала: всё посчитанное и скачанное не годится
      function drop() { gen++; done.clear(); theirs.clear(); flushed.clear(); orig = null; origName = ''; fails = 0; hows.length = 0; why = ''; release(null); }

      // включить или выключить по выбору человека; зовётся при загрузке потока и из меню
      async function sync() {
        const on = !gone && !!voicePref().on;
        if (!on) {
          note = why = '';
          if (!timer) return;
          clearInterval(timer); timer = 0; ready = false; gen++;
          release(null); raw.clear(); theirs.clear();
          flush('');
          cool = setTimeout(() => { voiceStop(); drop(); }, VOICE_WARM);
          return;
        }
        if (timer) return;
        clearTimeout(cool); cool = 0;
        why = '';
        if (!W.AudioEncoder || !W.AudioDecoder || !W.DecompressionStream) return say('Этот браузер не умеет чистить звук');
        timer = setInterval(() => { tick(); }, VOICE_TICK);
        const net = voiceStart();
        note = 'Готовлю…'; voice.paint();
        try {
          await net.ready;
          if (voiceNet === net) ready = true;
        } catch (e) {
          if (voiceNet !== net) return;
          voiceStop(); clearInterval(timer); timer = 0;
          say('Чистка не запустилась: ' + (e && e.message));
          log('чистка звука:', e && e.message);
        }
        note = ''; voice.paint();
      }

      const voice = {
        sync,
        attach(h) { hls = h; sync(); },
        paint() {},
        refresh() { drop(); voice.sync(); },
        line: () => why || note || hint(),
        // для панели в углу: что с тем местом, которое играет, и на сколько секунд вперёд всё готово; null: выключено
        info() {
          if (!voicePref().on) return null;
          const now = S.video.currentTime, tag = tagNow(), inside = (x) => x.start <= now && x.end > now;
          const here = [...given.values()].find(inside), found = [...done.values()].find(inside);
          let end = now;
          for (const x of [...done.values()].sort((a, b) => a.start - b.start)) if (x.start <= end + 0.1 && x.end > end && (!x.data || x.tag === tag)) end = x.end;
          const [head, tail] = VOICE_HOW[found && (!found.data || (here && here.tag === tag)) ? found.how : 'wait'];
          return { head: why || note ? '' : head.replace('%', voiceAmount() + ' %'), state: why || note || tail, ahead: end - now, took };
        },
        tracks,
        // название дорожки, которую берём оригиналом; '' если взять нечего
        picked() { const p = pair(); return p.orig ? p.orig.name : ''; },
        why: () => pair().why || why,
        destroy() { gone = true; clearInterval(timer); clearTimeout(cool); if (cool) voiceStop(); timer = 0; release(null); done.clear(); raw.clear(); theirs.clear(); given.clear(); },
        // загрузчик поверх загрузчика запаса
        loader(Base) {
          // null: пусть кусок идёт обычной дорогой; иначе обещание байтов (или null = всё-таки обычной)
          const take = (c) => {
            const f = c.frag;
            if (!timer || !ready || why || !f || f.type !== 'audio' || f.sn === 'initSegment') return null;
            const key = keyOf(f), x = done.get(key);
            if (x && x.tag === tagNow()) return x.data ? Promise.resolve(x.data) : null;
            if (ahead() < VOICE_HOLD) return null;
            release(null);
            return new Promise((ok) => { held = { key, ok }; });
          };
          const give = (f, tag) => { given.set(keyOf(f), { tag, start: f.start, end: f.start + f.duration }); trim(given, 64); };
          return class extends Base {
            load(c, conf, cb) {
              const found = take(c), f = c.frag;
              if (!found) { this.plain(c, conf, cb); return; }
              this.voiced = found;
              found.then((data) => {
                if (this.voiced !== found) return;
                this.voiced = null;
                const x = data && done.get(keyOf(f));
                if (x) this.hand(c, cb, data, x.tag); else this.plain(c, conf, cb);
              });
            }
            // готовые байты вместо загрузки
            hand(c, cb, data, tag) {
              const s = this.stats, copy = data.slice(0);      // hls.js отдаёт байты своему Worker насовсем
              this.context = c; s.far = true;
              s.loaded = s.total = copy.byteLength;
              s.loading.start = s.loading.first = s.loading.end = performance.now();
              give(c.frag, tag);
              cb.onSuccess({ url: c.url, data: copy, code: 200 }, s, c, null);
            }
            // исходный кусок: уже скачанный для чистки второй раз не качаем
            plain(c, conf, cb) {
              const f = c.frag;
              if (!f || f.type !== 'audio' || f.sn === 'initSegment') { super.load(c, conf, cb); return; }
              // выключено: только помним, что отдали, чтобы после включения заменить уже взятое наперёд
              if (!timer) { give(f, ''); super.load(c, conf, cb); return; }
              const have = raw.get(keyOf(f));
              if (have) { const mine = this.voiced = Promise.resolve(); mine.then(() => { if (this.voiced === mine) { this.voiced = null; this.hand(c, cb, have, ''); } }); return; }
              super.load(c, conf, { ...cb, onSuccess: (r, stats, ctx, net) => {
                raw.set(keyOf(f), r.data.slice(0)); trim(raw, 6);
                give(f, '');
                cb.onSuccess(r, stats, ctx, net);
              } });
            }
            abort() { if (this.voiced) { this.voiced = null; this.stats.aborted = true; release(null); } super.abort(); }
            destroy() { this.voiced = null; super.destroy(); }
          };
        },
      };
      return voice;
    }

    // ----- блок в меню озвучки -----
    const voiceHere = () => (S.engine && S.engine.voice ? S.engine.voice() : null);
    function voiceBlock(menu, view) {
      const voice = voiceHere();
      if (!voice || voice.tracks().length < 1) return;
      const box = el('div', { class: 'up-view up-voice' }), line = el('small'), on = !!voicePref().on;
      const more = el('div');
      const paint = () => { line.textContent = voice.line(); line.hidden = !line.textContent; };
      box.append(setCheck('Приглушить оригинал', null, on, (v) => { voiceSave({ on: v }); voice.sync(); more.hidden = !v; if (v) fill(); paint(); }), more, line);
      const fill = () => {
        more.textContent = '';
        const manual = voice.tracks().some((t) => t.name === voicePref().orig);
        const pick = view('Оригинал', 'voice', 'up-fwd');
        const name = manual ? voicePref().orig : voice.picked();
        pick.append(el('span', { class: 'up-extra' }, name ? (manual ? '' : 'Авто: ') + audioName(name).label : 'Не найден'));
        more.append(setSlider('Насколько', 'voiceAmount', voiceAmount(), 10, 100, 5, (n) => n + '%'), pick);
      };
      voice.paint = paint;
      more.hidden = !on;
      if (on) fill();
      paint();
      menu.appendChild(box);
    }
    // список дорожек: подобрать автоматически или любая вручную
    function voiceList(menu) {
      const voice = voiceHere();
      if (!voice) return;
      const cur = voice.tracks().some((t) => t.name === voicePref().orig) ? voicePref().orig : '';
      for (const name of ['', ...voice.tracks().map((t) => t.name)]) {
        const n = audioName(name || 'Подобрать автоматически'), row = menuRow(n.label, name === cur, () => { closeMenus(); voiceSave({ orig: name }); voice.refresh(); });
        if (n.extra) row.append(el('span', { class: 'up-extra' }, n.extra));
        menu.appendChild(row);
      }
    }
