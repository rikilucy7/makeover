//! геометрия кадра, зум, срез вшитых полос, слои подсветки
  // ======================================================================
  // Геометрия: где кадр и где содержимое без вшитых полос (в координатах provider)
  // ======================================================================
  function geom(scale) {
    const { video: v, prov, bars } = F;
    if (!v.videoWidth || !v.videoHeight) return null;
    const pw = prov.clientWidth, ph = prov.clientHeight;
    const ew = v.offsetWidth, eh = v.offsetHeight;
    if (!pw || !ph || !ew || !eh) return null;
    const ar = v.videoWidth / v.videoHeight;
    // object-fit: contain
    const fw = ew / eh > ar ? eh * ar : ew;
    const fh = ew / eh > ar ? eh : ew / ar;
    const cw = fw * (1 - 2 * bars.l), ch = fh * (1 - 2 * bars.t);
    return {
      pw, ph, cw, ch,
      cx: v.offsetLeft + ew / 2, cy: v.offsetTop + eh / 2,
      w: cw * scale, h: ch * scale,
    };
  }

  function targetScale() {
    if (!S.zoom || !F) return 1;
    const g = geom(1);
    if (!g) return 1;
    const cover = Math.max(g.pw / g.cw, g.ph / g.ch);
    let s = cover;
    if (S.mode === 'bars') {
      // заполняем, но с каждой стороны отрезаем не больше maxCrop
      const keep = 1 - S.maxCrop / 100;
      s = Math.min(cover, g.pw / (g.cw * keep), g.ph / (g.ch * keep));
    }
    s = Math.max(1, s) * S.extra / 100;
    return Math.round(Math.min(4, s) * 1000) / 1000;
  }

  // ======================================================================
  // Зум: transform только у <video>; vx читает его прямоугольник и следует сам
  // ======================================================================
  function applyZoom() {
    if (!F) return;
    const s = targetScale();
    if (s === F.scale) return;
    F.scale = s;
    F.video.style.transform = s === 1 ? '' : `scale(${s})`;
    applyClip();   // шов зависит от того, доходит ли кадр до края плеера
    kickVx();
  }

  // вшитые полосы — пиксели самого видео, подсветка под ними не видна.
  // Срезаем их clip-path у <video> и у холстов vx/плавности, тогда подсветка заходит и туда.
  // Мягкий шов: у верхней и нижней кромки кадра (там, где он не доходит до края плеера) видео и холсты
  // плавно становятся прозрачными на полосе в seamW % высоты кадра, и сквозь неё проступает подсветка
  function applyClip() {
    if (!F) return;
    const { video: v, prov, bars } = F;
    const loaded = v.videoWidth > 0;
    const on = S.ambi && (bars.t > 0 || bars.l > 0) && loaded;
    prov.classList.toggle('kf-clip', on);
    let seam = false;
    if (loaded) {
      const ew = v.offsetWidth, eh = v.offsetHeight, ar = v.videoWidth / v.videoHeight;
      const fw = ew / eh > ar ? eh * ar : ew;
      const fh = ew / eh > ar ? eh : ew / ar;
      const t = (eh - fh) / 2 + bars.t * fh, l = (ew - fw) / 2 + bars.l * fw;
      if (on) v.style.clipPath = `inset(${t.toFixed(1)}px ${l.toFixed(1)}px)`;
      else v.style.clipPath = '';
      prov.style.setProperty('--kf-t', (bars.t * 100).toFixed(3) + '%');
      prov.style.setProperty('--kf-l', (bars.l * 100).toFixed(3) + '%');
      // мягкий шов: полоски высотой seamW % содержимого у верхней и нижней кромки кадра (там, где он не доходит до края плеера)
      F.seam.g = null;
      if (S.ambi && S.seam && S.seamW > 0 && eh > 0) {
        const V = vis();
        if (V && !V.full) {
          const f = S.seamW / 100 * V.g.h;              // в координатах плеера (с зумом)
          const top = V.y0 > 1.5 ? { x: V.x0, y: V.y0, w: V.x1 - V.x0, h: Math.min(f, V.y1 - V.y0) } : null;
          const bot = V.y1 < V.g.ph - 1.5 ? { x: V.x0, y: V.y1 - Math.min(f, V.y1 - V.y0), w: V.x1 - V.x0, h: Math.min(f, V.y1 - V.y0) } : null;
          if (top || bot) F.seam.g = [top, bot];
        }
      }
      seam = !!F.seam.g;
    } else {
      v.style.clipPath = '';
      F.seam.g = null;
    }
    v.style.maskImage = v.style.webkitMaskImage = '';
    prov.classList.toggle('kf-seam', seam);
    if (seam) {
      F.seam.g.forEach((r, i) => {
        const e = F.seam.el[i];
        e.style.display = r ? 'block' : 'none';
        if (r) Object.assign(e.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
      });
      paintSeam();
    }
  }

  // содержимое полосок шва: то, что лежит под кромкой кадра (чёрный фон плеера, мягкий/базовый слой, продолжение кадра),
  // с прозрачностью 1 у края и 0 внутри. Итог как у прежней маски: видео·a + подсветка·(1 − a)
  function paintSeam(fromCont) {
    if (!F || !F.seam.g || !S.ambi) return;
    const L = layers();
    // холст WebGPU читается только в той же задаче, где в него рисовали: при «Продолжении» шов обновляет contRender
    if (L.cont && !fromCont) return;
    const pc = F.prov.classList;
    if (pc.contains('kf-covered')) return;
    const dpr = window.devicePixelRatio || 1;
    const pw = F.prov.clientWidth, ph = F.prov.clientHeight;
    // слой, его прямоугольник в координатах плеера
    const srcs = [];
    if (L.soft && F.soft.t) { const m = softBlur() * 2; srcs.push([F.soft.el, -m, -m, pw + 2 * m, ph + 2 * m]); }
    if (L.basic && F.ambT) { const m = S.blur * 2; srcs.push([F.canvas, -m, -m, pw + 2 * m, ph + 2 * m]); }
    if (L.cont && F.gpu && F.gpu.lastT) srcs.push([F.cont, 0, 0, pw, ph]);
    F.seam.g.forEach((r, i) => {
      if (!r) return;
      const c = F.seam.el[i], x = F.seam.cx[i];
      // по горизонтали как подсветка (1/4 пикселя экрана), по вертикали полностью: иначе градиент прозрачности ступенчатый
      const W = Math.max(8, Math.round(r.w * dpr / 4)), H = Math.max(4, Math.round(r.h * dpr));
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      x.globalCompositeOperation = 'source-over';
      x.globalAlpha = 1;
      x.fillStyle = '#000';
      x.fillRect(0, 0, W, H);
      for (const [el, bx, by, bw, bh] of srcs) {
        if (!el.width || !el.height) continue;
        const kx = el.width / bw, ky = el.height / bh;
        try { x.drawImage(el, (r.x - bx) * kx, (r.y - by) * ky, r.w * kx, r.h * ky, 0, 0, W, H); } catch (e) { /* холст ещё пуст */ }
      }
      const gr = x.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(i ? 1 : 0, 'rgba(0,0,0,1)');
      gr.addColorStop(i ? 0 : 1, 'rgba(0,0,0,0)');
      x.globalCompositeOperation = 'destination-in';
      x.fillStyle = gr;
      x.fillRect(0, 0, W, H);
      x.globalCompositeOperation = 'source-over';
    });
  }

  // во время анимации зума шлём resize каждый кадр, чтобы vx успевал и на паузе
  function kickVx() {
    F.kickUntil = performance.now() + 400;
    if (F.kickRaf) return;
    const cur = F;
    const step = () => {
      cur.kickRaf = 0;
      if (F !== cur) return;
      safe(() => cur.video.dispatchEvent(new Event('resize')));
      if (performance.now() < cur.kickUntil) cur.kickRaf = requestAnimationFrame(step);
    };
    cur.kickRaf = requestAnimationFrame(step);
  }

  // какие слои подсветки сейчас работают
  function layers() {
    const on = S.ambi;
    const contWant = on && S.cont;
    const cont = contWant && !!F && F.gpuState === 'ok';
    const soft = on && S.soft;
    // базовая: если оба новых режима выключены или продолжение недоступно (нет WebGPU / ещё запускается)
    const basic = on && ((!S.cont && !S.soft) || (contWant && !cont));
    return { contWant, cont, soft, basic };
  }

  const softBlur = () => Math.round(16 + S.blur * 1.2);

  // применить настройки к странице
  function refresh() {
    if (!F) return;
    applyZoom();
    applyClip();
    const L = layers();
    const pc = F.prov.classList;
    pc.toggle('kf-ambi-on', S.ambi);
    pc.toggle('kf-L-basic', L.basic);
    pc.toggle('kf-L-soft', L.soft);
    pc.toggle('kf-L-cont', L.cont);
    if (L.contWant && F.gpuState === 'off') initGpu();
    const box = (el, m) => Object.assign(el.style, {
      left: -m + 'px', top: -m + 'px',
      width: `calc(100% + ${2 * m}px)`, height: `calc(100% + ${2 * m}px)`,
    });
    box(F.canvas, S.blur * 2);
    box(F.soft.el, softBlur() * 2);
    F.soft.key = F.bkey = '';
    const V = vis();
    pc.toggle('kf-covered', !!V && V.full);
    if (!S.ambi) { F.ambT = 0; return; }
    const now = performance.now();
    if (F.sampled) {
      if (L.basic) drawAmbi(now, true);
      if (L.soft) drawSoft(now, true);
    }
    applyLook(now);
    if (L.cont) contTick(true);
  }
