//! кадр над полосой перемотки: опорные кадры из плейлиста I-FRAME (engine.iframeVariant), разбор и сжатие через VideoDecoder
    // BF: всё про нынешнее видео, null: функции нет. frames: номер куска → кадр; extra: те, что вне редкой сетки; at: секунда под курсором
    const BF_W = 640, BF_GRID = 100, BF_EXTRA = 20, BF_FAR = 180, BF_STEP = 80, BF_FAILS = 3, BF_RETRY = 10000;
    let BF = null;
    const BFV = { cv: null, shown: null };
    const bfOn = () => store.get('barFrames', true) !== false && !!W.VideoDecoder;

    function buildBarFrames(art) {
      BFV.cv = el('canvas', { class: 'up-frame' });
      BFV.cv.hidden = true;
      art.template.$progress.querySelector('.art-control-progress-inner').appendChild(BFV.cv);
      // показывает и прячет CSS вместе с временем под курсором; на касании Artplayer шлёт только 'played'
      art.on('setBar', (type, part, ev) => {
        if (!ev) return;
        if (type === 'hover') bfAim(ev.type === 'mouseleave' ? null : part);
        else if (type === 'played' && /^touch/.test(ev.type)) bfAim(part);
      });
    }

    function setBarFrames(on) {
      store.set('barFrames', !!on);
      if (!on) bfReset(); else if (!BF) bfStart();
    }

    // поток открыт: если в нём есть опорные кадры и декодер их берёт, начинаем
    function bfStart() {
      bfReset();
      const v = bfOn() && S.engine && S.engine.iframeVariant && S.engine.iframeVariant();
      if (!v) return;
      BF = { v, ctl: new AbortController(), list: null, parts: null, frames: new Map(), extra: new Set(), at: null, fly: null, gridAt: -1, timer: 0, fails: 0, failedAt: 0, dec: null, out: null, queue: Promise.resolve() };
      bfGrid(BF);
    }

    function bfReset() {
      const st = BF;
      BF = null;
      BFV.shown = null;
      if (BFV.cv) BFV.cv.hidden = true;
      if (!st) return;
      clearTimeout(st.timer);
      st.ctl.abort();
      if (st.fly) st.fly.ctl.abort();
      if (st.dec && st.dec.state !== 'closed') st.dec.close();
      if (st.out) st.out.close();
      for (const x of st.frames.values()) x.close();
      st.frames.clear();
    }

    // куски плейлиста опорных кадров; null: кодек или упаковка не подходят
    function bfList(st) {
      return st.list || (st.list = (async () => {
        if (!(await W.VideoDecoder.isConfigSupported({ codec: st.v.codec })).supported) return null;
        const p = await hlsText(st.v.url, st.ctl.signal), list = hlsParts(p.text, p.url);
        return (st.parts = list && !list.parts[0].init ? list.parts : null);
      })().catch((e) => { st.list = null; throw e; }));
    }
    // последний кусок не позже секунды t
    function bfPartAt(parts, t) {
      let a = 0, b = parts.length - 1;
      while (a < b) { const m = (a + b + 1) >> 1; if (parts[m].at <= t) a = m; else b = m - 1; }
      return a;
    }

    // в куске после опорного кадра лежит начало следующего: берём по первый NAL другого типа после IDR (5)
    function h264Key(b) {
      let idr = false;
      for (let i = 0; i + 3 < b.length; i++) {
        if (b[i] || b[i + 1] || b[i + 2] !== 1) continue;
        if ((b[i + 3] & 0x1f) === 5) idr = true; else if (idr) return b.subarray(0, b[i - 1] === 0 ? i - 1 : i);
        i += 3;
      }
      return idr ? b : null;
    }
    // декодер один, кадры через него по очереди
    function bfDecode(st, data) {
      const run = async () => {
        if (st !== BF) throw new Error('видео сменилось');
        if (!st.dec || st.dec.state === 'closed') {
          st.dec = new W.VideoDecoder({ output: (f) => { if (st.out) st.out.close(); st.out = f; }, error: () => {} });
          st.dec.configure({ codec: st.v.codec, optimizeForLatency: true });
        }
        st.dec.decode(new W.EncodedVideoChunk({ type: 'key', timestamp: 0, data }));
        await st.dec.flush();
        const frame = st.out;
        st.out = null;
        if (!frame) throw new Error('декодер не дал кадра');
        try { return await W.createImageBitmap(frame, { resizeWidth: BF_W, resizeQuality: 'medium' }); } finally { frame.close(); }
      };
      const out = st.queue.then(run);
      st.queue = out.catch(() => {});
      return out;
    }

    async function bfFrame(st, i, signal, grid) {
      const key = h264Key(pesFromTs(await hlsBytes(st.parts[i], signal), 0xf0, 0xe0));
      if (!key) throw new Error('в куске нет опорного кадра');
      const bm = await bfDecode(st, key);
      if (st !== BF || st.frames.has(i)) { bm.close(); return; }
      st.frames.set(i, bm);
      st.fails = 0;
      if (!grid) st.extra.add(i);
      for (const j of st.extra) {   // старые точные кадры не копим
        if (st.extra.size <= BF_EXTRA) break;
        st.extra.delete(j);
        st.frames.get(j).close();
        st.frames.delete(j);
      }
      bfPaint();
    }
    function bfFail(st, signal, e) {
      if (st !== BF || signal.aborted) return;
      st.fails++;
      st.failedAt = performance.now();
      log('кадр над полосой:', e && e.message);
    }

    // part: доля полосы под курсором, null: курсор ушёл
    function bfAim(part) {
      const st = BF, d = S.video.duration;
      if (!st) return;
      st.at = part == null || !(d > 0) ? null : part * d;
      if (st.at == null) {
        clearTimeout(st.timer);
        st.timer = 0;
        if (st.fly) st.fly.ctl.abort();
      } else {
        BFV.cv.style.setProperty('--p', part);
        // запрос рядом с курсором пусть доедет, далёкий отменяем
        if (st.fly && st.fly.i >= 0 && Math.abs(st.parts[st.fly.i].at - st.at) > Math.max(20, d * 0.02)) st.fly.ctl.abort();
        bfSoon(st);
      }
      bfPaint();
    }
    // не чаще раза в BF_STEP: быстрый провод по полосе не должен сыпать запросами
    function bfSoon(st) {
      if (!st.timer) st.timer = setTimeout(() => { st.timer = 0; bfPump(st); }, BF_STEP);
    }
    // точный кадр под курсором: один запрос за раз
    async function bfPump(st) {
      if (st !== BF || st.fly || st.at == null || (st.fails >= BF_FAILS && performance.now() - st.failedAt < BF_RETRY)) return;
      const fly = st.fly = { i: -1, ctl: new AbortController() };
      try {
        const parts = await bfList(st);
        if (!parts || st !== BF || st.at == null || fly.ctl.signal.aborted) return;
        fly.i = bfPartAt(parts, st.at);
        bfPaint();
        if (!st.frames.has(fly.i) && fly.i !== st.gridAt) await bfFrame(st, fly.i, fly.ctl.signal, false);
      } catch (e) {
        bfFail(st, fly.ctl.signal, e);
      } finally {
        st.fly = null;
        // пока качали, курсор ушёл в другое место
        if (st === BF && st.at != null && st.parts && bfPartAt(st.parts, st.at) !== fly.i) bfSoon(st);
      }
    }

    // сразу ближайший из загруженных, точный заменяет его
    function bfPaint() {
      const st = BF;
      let bm = null;
      if (st && st.parts && st.at != null) {
        bm = st.frames.get(bfPartAt(st.parts, st.at));
        if (!bm) {
          let best = BF_FAR;
          for (const [j, x] of st.frames) { const d = Math.abs(st.parts[j].at - st.at); if (d <= best) { best = d; bm = x; } }
        }
      }
      BFV.cv.hidden = !bm;
      if (!bm || BFV.shown === bm) return;
      BFV.cv.width = bm.width;
      BFV.cv.height = bm.height;
      BFV.cv.getContext('2d').drawImage(bm, 0, 0);
      BFV.shown = bm;
    }

    // порядок редкой сетки: середина, потом середины половин и так далее
    function bfOrder(parts, seconds) {
      const n = Math.min(BF_GRID, parts.length), queue = [[0, n]], out = new Set();
      for (let q = 0; q < queue.length; q++) {
        const [a, b] = queue[q];
        if (a >= b) continue;
        const m = (a + b) >> 1;
        out.add(bfPartAt(parts, (m + 0.5) / n * seconds));
        queue.push([a, m], [m + 1, b]);
      }
      return [...out];
    }
    // фильму хватает буфера (или пауза), и наведение ничего не ждёт
    const bfCalm = (st) => {
      const v = S.video;
      return S.started && !D.hidden && !saveData() && !st.fly && !v.seeking && (v.paused || bufAhead(v) >= Math.min(30, v.duration - v.currentTime - 1));
    };
    // сетка по всему фильму: по одному кадру, после нескольких ошибок подряд бросаем
    async function bfGrid(st) {
      const sleep = () => new Promise((ok) => setTimeout(ok, 1000));
      let order = null, k = 0;
      while (st === BF && st.fails < BF_FAILS) {
        if (!bfCalm(st)) { await sleep(); continue; }
        try {
          if (!order) {
            const parts = await bfList(st);
            if (!parts) return;
            order = bfOrder(parts, S.video.duration);
            continue;
          }
          if (k >= order.length) return;
          const i = order[k];
          if (st.frames.has(i)) st.extra.delete(i);
          else { st.gridAt = i; await bfFrame(st, i, st.ctl.signal, true); }
          k++;
        } catch (e) {
          bfFail(st, st.ctl.signal, e);
          k++;
          await sleep();
        } finally {
          st.gridAt = -1;
        }
      }
    }
