//! состояние для одного <video>: подключение, отключение, новый источник
  // ======================================================================
  // Состояние для одного <video>
  // ======================================================================
  let F = null;

  function attach(video) {
    detach();
    const prov = video.parentElement;
    if (getComputedStyle(prov).position === 'static') prov.style.position = 'relative';
    prov.classList.add('kf-prov');
    const mk = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
    // слои снизу вверх: мягкий, базовый (края), продолжение кадра. Все под видео (z-index -1)
    // 2.4: на странице только готовые картинки слоёв (уже размытые, с яркостью и насыщенностью), без CSS-фильтров и переходов:
    // blur(64px) на слое во весь плеер плюс CSS-переход прозрачности перерисовывали весь экран ~60 раз в секунду (см. PAINT_W)
    const softEl = mk('canvas', 'kf-layer kf-soft');
    const sc0 = mk('canvas'), sc1 = mk('canvas');   // старый и новый крошечный кадр мягкого слоя (вне DOM), перетекание считается при отрисовке
    const canvas = mk('canvas', 'kf-layer kf-ambi');
    const acc = mk('canvas');                       // базовый слой: накопитель 64×N (сглаживание во времени), вне DOM
    // мягкий шов (2.4): две узкие полоски ПОВЕРХ кромки кадра с той же подсветкой, что под ним, и прозрачностью 1 → 0 внутрь.
    // Раньше шов был mask-image на <video> (и холстах картинки): видео шло через полную композицию каждый кадр
    const seamT = mk('canvas', 'kf-seamS'), seamB = mk('canvas', 'kf-seamS');
    prov.append(seamT, seamB);
    const cont = mk('canvas', 'kf-layer kf-cont');
    prov.insertBefore(cont, prov.firstChild);
    prov.insertBefore(canvas, prov.firstChild);
    prov.insertBefore(softEl, prov.firstChild);
    const tmp = mk('canvas');
    video.style.transition = 'transform .3s ease';
    F = {
      video, prov, canvas, cctx: canvas.getContext('2d'), ctx: acc.getContext('2d'), acc, tmp, tctx: tmp.getContext('2d'),
      bars: { t: 0, l: 0 }, hist: [], pend: null, cors: false, detT: 0,
      scale: 1, sampled: false, ambT: 0, kickUntil: 0, kickRaf: 0,
      soft: { el: softEl, ex: softEl.getContext('2d'), cv: [sc0, sc1], cx: [sc0.getContext('2d'), sc1.getContext('2d')], top: false, t: 0, fadeAt: 0, fade: SOFT_FADE, Wb: 1, key: '', pt: 0, grid: null },
      bkey: '', pvfc: 0, seam: { el: [seamT, seamB], cx: [seamT.getContext('2d'), seamB.getContext('2d')], g: null },
      cont, gpu: null, gpuState: 'off', gpuHad: false, gpuTry: 0, gpuLostT: -1e9, contT: 0, vfc: 0,
      statT: 0, sampT: 0, grid: null, cutAt: 0, cutWait: '', softCut: false,
      ad: { g: 1, s: 1, tg: 1, ts: 1, t: 0, fastUntil: 0, Y: 0, C: 0, Ys: 0 },
      mo: newMo(), mt: 0,
      look: {},
      ro: new ResizeObserver(() => safe(refresh)),
    };
    F.ro.observe(prov);
    paintHook(F);
    video.addEventListener('loadedmetadata', onNewSource);
    video.addEventListener('emptied', onNewSource);
    video.addEventListener('seeked', onStill);
    video.addEventListener('loadeddata', onStill);
    // продолжение кадра идёт по кадрам видео (не чаще CONT_FPS)
    const cur = F;
    if (video.requestVideoFrameCallback) {
      const onVF = (_n, md) => {
        if (F !== cur) return;
        cur.vfc = video.requestVideoFrameCallback(onVF);
        cur.mt = md && md.mediaTime > 0 ? md.mediaTime : video.currentTime;
        safe(() => contTick(false));
      };
      cur.vfc = video.requestVideoFrameCallback(onVF);
    }
    refresh();
  }

  function detach() {
    if (!F) return;
    const { video, prov, canvas, ro } = F;
    ro.disconnect();
    video.removeEventListener('loadedmetadata', onNewSource);
    video.removeEventListener('emptied', onNewSource);
    video.removeEventListener('seeked', onStill);
    video.removeEventListener('loadeddata', onStill);
    if (F.pvfc && video.cancelVideoFrameCallback) safe(() => video.cancelVideoFrameCallback(F.pvfc));
    if (F.vfc && video.cancelVideoFrameCallback) safe(() => video.cancelVideoFrameCallback(F.vfc));
    gpuDestroy(F);
    video.style.transform = '';
    video.style.transition = '';
    video.style.clipPath = '';
    video.style.maskImage = video.style.webkitMaskImage = '';
    prov.classList.remove('kf-clip', 'kf-seam');
    canvas.remove();
    F.soft.el.remove();
    F.seam.el.forEach((e) => e.remove());
    F.cont.remove();
    prov.classList.remove('kf-prov', 'kf-ambi-on', 'kf-L-basic', 'kf-L-soft', 'kf-L-cont', 'kf-covered');
    F = null;
  }

  // новый источник: полосы неизвестны, начинаем заново
  function onNewSource() {
    if (!F) return;
    Object.assign(F, { bars: { t: 0, l: 0 }, hist: [], pend: null, cors: false, sampled: false, ambT: 0, grid: null, statT: 0, sampT: 0 });
    F.soft.t = 0;
    F.ad.t = 0;
    resetMo();
    if (F.gpu) F.gpu.fresh = true;
    safe(refresh);
  }

  // перемотка: дальше как после склейки. На паузе один раз обновляем все слои
  function onStill() {
    if (!F) return;
    const now = performance.now();
    F.cutAt = now;
    F.ad.fastUntil = now + 600;
    resetMo();
    if (F.gpu) F.gpu.fresh = true;
    if (!F.video.paused) { F.cutAt = 0; safe(() => cutNow(now)); return; }
    if (!S.ambi || document.hidden) return;
    safe(() => {
      const L = layers();
      if (sample()) {
        if (!F.cors) {
          try {
            const img = sCtx.getImageData(0, 0, sCv.width, sCv.height);
            statStep(img.data, sCv.width, sCv.height, now, true);
          } catch (e) { /* CORS */ }
        }
        applyLook();
        if (L.basic) drawAmbi(now, true);
        if (L.soft) drawSoft(now, true);
        applyLook(now);
      }
      if (L.cont) contTick(true);
    });
  }

  const safe = (fn) => { try { fn(); } catch (e) { /* молча: фильм должен играть */ } };
