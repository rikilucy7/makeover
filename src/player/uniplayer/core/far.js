//! запас на диске (hls.js): куски фильма качаются наперёд, лежат в IndexedDB и отдаются плееру по мере просмотра
    // Качаем в несколько потоков (farStreams) и только когда hls.js сам ничего не берёт из сети: канал всегда его. У каждой вкладки своя база up-far-<id> и замок
    // с тем же id; пока страница жива, замок занят, базы без замка (закрытые и упавшие вкладки) стирает следующая. Не вышло с замками,
    // базой или местом на диске: молча выключаемся до перезагрузки, фильм идёт как без запаса. Живые потоки и шифрованные куски не берём.
    const FAR_DB = 'up-far-', FAR_CAP = 1.5e9, FAR_KEEP = 60, FAR_STALL = 10000, FAR_IDLE = 700, FAR_PAUSES = [5, 15, 30], FAR_OFF = 60, FAR_CACHE = 10;
    let farDb = null, farDead = false;
    // сколько секунд фильма держать впереди; FAR_OFF и меньше: диск не нужен
    const farGoal = () => (saveData() ? FAR_OFF : +store.get('ahead', 300) || 300);
    const farStreams = () => +store.get('aheadBy', 2) || 2;
    // Shaka диска не знает: просто держит в буфере больше
    const bufferGoal = () => (farGoal() > FAR_OFF ? 120 : BUFFER_GOAL);
    const farKey = (url, from, to) => url + '|' + (to ? from + '-' + to : '');

    function farOpen() {
      return farDb || (farDb = (async () => {
        const id = Date.now().toString(36) + Math.random().toString(36).slice(2), locks = W.navigator.locks;
        await new Promise((ok, fail) => { locks.request('up-far:' + id, () => { ok(); return new Promise(() => {}); }).catch(fail); });
        const db = rikiIdb(FAR_DB + id);
        await db.set('проба', 1);
        await db.del('проба');
        const [held, all] = await Promise.all([locks.query(), W.indexedDB.databases()]);
        const live = new Set(held.held.map((l) => l.name));
        for (const d of all) if (d.name.startsWith(FAR_DB) && !live.has('up-far:' + d.name.slice(FAR_DB.length))) W.indexedDB.deleteDatabase(d.name);
        return db;
      })().catch((e) => { farDead = true; log('запас на диске:', e && e.name); return null; }));
    }

    // o.hold(): не качать и не чистить; o.level(): номер качества, которое сейчас берётся; o.alive(type): свой кусок скачался
    function makeFar(o) {
      const index = new Map(), skip = new Set(), live = new Set();   // index: ключ → { lane, start, end, bytes, blob? }; live: загрузчики hls.js в сети
      const jobs = new Map();     // ключ → свой кусок, который качается сейчас
      const recent = new Map();   // что hls.js только что взял из сети сам: кусок ещё может не числиться в буфере, второй раз его не качаем
      let hls = null, db = null, total = 0, done = 0, fails = 0, until = 0, idleAt = 0, timer = 0;
      let busy = 0, tickAt = 0, mark = 0;     // замер линии: сколько мс что-то качалось и сколько байтов было принято к его началу

      const bytes = () => { let n = done; for (const l of live) n += l.stats.loaded; return n; };
      // звать перед каждым изменением live и jobs: считает время, когда качалось хоть что-нибудь
      const tick = () => { const now = performance.now(); if (live.size || jobs.size) busy += now - tickAt; tickAt = now; };
      const restart = () => { busy = 0; mark = bytes(); };
      // Скорость линии: все принятые байты на всё время закачки, вместе с ожиданием ответа. По одному куску мерить нельзя:
      // при двух потоках вышла бы половина, а кусок, пришедший рывком, показал бы больше, чем умеет линия
      const measure = () => {
        const n = bytes() - mark;
        if (n < 100000 && busy < 2000) return;
        hls.abrController.lineSample(busy, n);
        restart();
      };

      // дорожки, которые сейчас идут: { d: плейлист, end: докуда в нём уже есть буфер }; null: ещё не известны или поток живой
      const lanes = () => {
        const l = hls && hls.levels[o.level()], main = l && l.details, t = hls && (hls.audioTracks || [])[hls.audioTrack];
        const buf = main && hls.mainForwardBufferInfo, apart = !!(t && t.url);
        if (!buf || main.live || (apart && !t.details)) return null;
        const out = [{ d: main, end: buf.end }];
        if (apart) out.push({ d: t.details, end: (hls.audioForwardBufferInfo || buf).end });
        return out;
      };
      // до какой секунды дорожка есть на диске без дыр, начиная с from
      const reach = (lane, from) => {
        for (let at = from; ;) {
          let next = at;
          for (const e of index.values()) if (e.lane === lane && e.start <= at + 0.5 && e.end > next) next = e.end;
          if (next === at) return at;
          at = next;
        }
      };
      // оборвать свои куски; те, которых уже ждёт сам плеер, только при all
      const stop = (all) => { for (const [k, j] of jobs) if (all || !j.join.length) { tick(); jobs.delete(k); j.ctl.abort(); j.fail(); } };
      const drop = (key) => {
        const e = index.get(key);
        if (!e) return;
        index.delete(key); total -= e.bytes;
        db.del(key).catch(() => {});
      };
      const clear = () => { stop(true); for (const k of index.keys()) drop(k); skip.clear(); fails = 0; until = 0; };
      const keep = (key, e, blob) => {
        e.blob = blob; index.set(key, e); total += e.bytes;
        db.set(key, blob).then(() => { delete e.blob; }, (err) => { farDead = true; log('запас на диске:', err && err.name); clear(); });
      };

      async function get(f, key, lane) {
        const ctl = new AbortController(), stats = { loaded: 0, total: 0, loading: { start: performance.now(), first: 0, end: 0 } };
        let ok, fail, stall = 0;
        const promise = new Promise((a, b) => { ok = a; fail = b; });
        promise.catch(() => {});
        const me = { ctl, stats, promise, fail, join: [] };     // join: stats загрузчиков hls.js, ждущих этот же кусок
        tick(); jobs.set(key, me);
        const alive = () => { clearTimeout(stall); stall = setTimeout(() => ctl.abort(), FAR_STALL); };
        try {
          alive();
          const br = f.byteRange;
          const r = await W.fetch(f.url, { signal: ctl.signal, credentials: 'omit', cache: 'no-store', headers: br.length ? { Range: 'bytes=' + br[0] + '-' + (br[1] - 1) } : {} });
          if (!r.ok) throw { code: r.status };
          stats.loading.first = performance.now();
          stats.total = +r.headers.get('content-length') || 0;
          const parts = [], reader = r.body.getReader();
          for (;;) {
            const x = await reader.read();
            if (x.done) break;
            alive();
            parts.push(x.value); stats.loaded += x.value.length; done += x.value.length;
            for (const s of me.join) { s.loaded = stats.loaded; s.total = stats.total; s.loading.first = stats.loading.first; }
          }
          if (jobs.get(key) !== me) return;
          if (!stats.loaded) throw {};
          stats.loading.end = performance.now();
          tick(); jobs.delete(key); fails = 0;
          o.alive(f.type);
          measure();
          hls.abrController.answered(f, stats);
          const blob = new Blob(parts);
          keep(key, { lane, start: f.start, end: f.end, bytes: blob.size }, blob);
          ok(blob);
          pump(true);
        } catch (e) {
          if (jobs.get(key) !== me) return;      // оборвали сами: канал понадобился плееру или кусок больше не нужен
          tick(); jobs.delete(key); fail(e);
          const code = (e && e.code) || 0;
          if (code === 404 || code === 410) { skip.add(key); pump(true); return; }
          until = performance.now() + 1000 * (code === 401 || code === 403 || code === 429 ? 30 : FAR_PAUSES[Math.min(fails, 2)]);
          fails++;
        } finally { clearTimeout(stall); }
      }

      // chain: только что закончили свой кусок, hls.js всё это время ничего не просил
      async function pump(chain) {
        if (farDead || !hls || farGoal() <= FAR_OFF) return;
        if (!db) { db = await farOpen(); return; }
        const v = S.video, now = performance.now();
        if (o.hold() || !S.played || S.cold || live.size || now < until || (!chain && now - idleAt < FAR_IDLE) || total >= FAR_CAP) return;
        const all = lanes();
        if (!all) return;
        const edge = v.currentTime + farGoal() * Math.max(0.25, v.playbackRate || 1);
        // линия едва тянет фильм: один кусок целиком полезнее двух половинок
        const n = hls.bandwidthEstimate > 2 * hls.levels[o.level()].bitrate ? farStreams() : 1;
        while (jobs.size < n) {
          const next = pick(all, edge, now);
          if (!next) return;
          get(next.f, next.key, next.lane);
        }
      }
      // самый ранний кусок, которого ещё нет ни в буфере, ни на диске, ни в закачке
      function pick(all, edge, now) {
        let best = null;
        for (const x of all) {
          const f = x.d.fragments.find((c) => {
            if (c.start < x.end - 0.5 || c.gap || c.encrypted) return false;
            const k = farKey(c.url, c.byteRange[0], c.byteRange[1]);
            return !index.has(k) && !jobs.has(k) && !skip.has(k) && !(now - recent.get(k) < 5000);
          });
          if (f && f.start < edge && (!best || f.start < best.f.start)) best = { f, lane: x.d.url, key: farKey(f.url, f.byteRange[0], f.byteRange[1]) };
        }
        return best;
      }

      // пройденное, слишком дальнее и чужое качество или озвучка не нужны
      function clean() {
        if ((!index.size && !jobs.size) || o.hold()) return;
        if (farGoal() <= FAR_OFF) return clear();
        const t = S.video.currentTime, edge = t + farGoal() * Math.max(0.25, S.video.playbackRate || 1) + FAR_KEEP, all = lanes(), urls = all && all.map((x) => x.d.url);
        for (const [k, e] of index) if (e.end < t - FAR_KEEP || e.start > edge || (urls && !urls.includes(e.lane))) drop(k);
      }

      const far = {
        attach(h) {
          hls = h;
          if (farGoal() > FAR_OFF) farOpen().then((x) => { db = x; });
          timer = setInterval(() => { clean(); pump(false); }, 500);
        },
        destroy() { clearInterval(timer); clear(); live.clear(); hls = null; },
        online() { until = 0; },
        // на сколько секунд фильма диск продолжает буфер hls.js: и видео, и звук вместе
        more() {
          const all = index.size && farGoal() > FAR_OFF && lanes();
          return all ? Math.max(0, Math.min(...all.map((x) => reach(x.d.url, x.end))) - all[0].end) : 0;
        },
        // bytes: всё принятое из сети за фильм; busy: что-то качается; stalled: своя загрузка сорвалась и ждёт повтора
        net() { return { bytes: bytes(), busy: live.size > 0 || jobs.size > 0, stalled: fails > 0, streams: jobs.size }; },
        // запас сам качает куски наперёд
        busyWith: () => !farDead && !!db && farGoal() > FAR_OFF && !!S.played,
        // байты куска для чистки звука: с диска или из идущей закачки; null: здесь его нет
        take(f) {
          const key = farKey(f.url, f.byteRange[0], f.byteRange[1]), job = jobs.get(key), e = index.get(key);
          const got = job ? job.promise : e && (e.blob || db.get(key));
          return Promise.resolve(got || null).then((b) => (b ? b.arrayBuffer() : null), () => null);
        },
        // загрузчик для hls.js: сначала диск (или кусок, который качаем прямо сейчас), потом придержка «только подготовка», потом сеть
        loader(Base, gate) {
          const join = (c, s) => {
            const key = farKey(c.url, c.rangeStart, c.rangeEnd), job = jobs.get(key);
            if (job) {
              s.joined = true; s.loading.start = job.stats.loading.start; s.loading.first = job.stats.loading.first; s.loaded = job.stats.loaded; s.total = job.stats.total;
              job.join.push(s);
              return job.promise;
            }
            const e = index.get(key);
            if (!e) return null;
            if (e.blob) return Promise.resolve(e.blob);
            return db.get(key).then((b) => b || Promise.reject(new Error('нет на диске'))).catch((err) => { drop(key); throw err; });
          };
          const left = (l) => { if (!live.has(l)) return; tick(); live.delete(l); done += l.stats.loaded; if (!live.size) idleAt = performance.now(); };
          const unjoin = (s) => { for (const j of jobs.values()) j.join = j.join.filter((x) => x !== s); };
          return class extends Base {
            load(c, conf, cb) {
              const s = this.stats, found = join(c, s);
              if (!found) { this.fromNet(c, conf, cb); return; }
              this.context = c; this.config = conf; this.callbacks = cb; this.wait = found;
              s.far = true;
              if (!s.loading.start) s.loading.start = performance.now();
              found.then((b) => b.arrayBuffer()).then((data) => {
                if (this.wait !== found) return;
                this.wait = null;
                s.loaded = s.total = data.byteLength;
                s.loading.end = performance.now(); s.loading.first = s.loading.first || s.loading.end;
                cb.onSuccess({ url: c.url, data, code: 200 }, s, c, null);
              }, () => {
                if (this.wait !== found) return;
                // не вышло: обычный путь, как будто диска не было
                this.wait = this.callbacks = null;
                s.far = s.joined = false; s.loaded = s.total = 0; s.loading.start = s.loading.first = 0;
                this.fromNet(c, conf, cb);
              });
            }
            fromNet(c, conf, cb) {
              if (gate.held()) { this.go = () => { this.go = null; this.fromNet(c, conf, cb); }; gate.waiting(this); return; }
              stop();     // канал нужен плееру
              tick(); live.add(this);
              const own = {};
              for (const k in cb) own[k] = k === 'onProgress' ? cb[k] : (...a) => {
                left(this);
                // плеер скачал сам: сеть есть, свою паузу после сбоя не досиживаем
                if (k === 'onSuccess') {
                  fails = until = 0; recent.set(farKey(c.url, c.rangeStart, c.rangeEnd), performance.now());
                  const t = this.stats.loading;
                  if (t.first - t.start < FAR_CACHE) restart(); else measure();     // ответ сразу: это кэш браузера, а не сеть
                }
                cb[k](...a);
              };
              super.load(c, conf, own);
            }
            abort() {
              this.go = null;
              if (this.wait) { this.wait = null; this.stats.aborted = true; unjoin(this.stats); }
              super.abort();
              left(this);
            }
            destroy() {
              this.go = null;
              if (this.wait) { this.wait = null; unjoin(this.stats); }
              left(this);
              super.destroy();
            }
          };
        },
      };
      return far;
    }
