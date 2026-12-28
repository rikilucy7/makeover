//! лента стилей панели «Экстра»: миниатюры текущего кадра, проба наведением; колесо над ползунками и «Было»
  const XT_THUMB = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var snap: texture_2d<f32>;
` + XT_WGSL + `
// миниатюра: тот же xtra, что в главном проходе, на уменьшенном снимке (основа = сам пиксель, зерна нет)
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let c = clamp(textureSampleLevel(snap, samp, vin.uv, 0.0).rgb, vec3f(0.0), vec3f(1.0));
  let y = luma(c);
  return vec4f(xtra(c, vin.uv, oklab(toLin(c)), y, y), 1.0);
}`;
  // порядок в ленте: «Нет», дальше по группам
  const XT_ORDER = [0, ...XT_GROUPS.flatMap((g, n) => XT_STYLES.map((s, i) => (s && s.group === n ? i : 0)).filter(Boolean))];

  const xtStripHtml = () => `<div class="vx-styles" data-see="eStyle">
      <div class="vx-now"${tip('eStyle')}><span data-now></span><b data-nowk></b></div>
      <div class="vx-groups">${XT_GROUPS.map((g, n) => `<button type="button" data-group="${n}">${g}</button>`).join('')}</div>
      <div class="vx-reel">
        <button type="button" class="vx-arrow" data-step="-1" aria-label="Предыдущий стиль">${rkIcon('left', 2.5)}</button>
        <div class="vx-strip">${XT_ORDER.map((i) => `<button type="button" class="vx-tile" data-style="${i}"><i></i><span>${i ? XT_STYLES[i].name : 'Нет'}</span></button>`).join('')}</div>
        <button type="button" class="vx-arrow" data-step="1" aria-label="Следующий стиль">${rkIcon('right', 2.5)}</button>
      </div>
    </div>
    <div data-force hidden>${slider('eStyleK', 'Сила', { dep: 'eStyle' })}</div>`;

  // то, что действует на кадр со стилем i: тот же расчёт, что в главном проходе
  function xtFor(i) {
    const was = [xtHover, xtBefore];
    xtHover = i;
    xtBefore = false;
    const x = extraParams({ detail: 0, vibr: 0, bcontrast: 0, shadowK: 0, coarse: 0, grain: 0 }).xt;
    [xtHover, xtBefore] = was;
    return x || { u: new Float32Array(28), xs: new Float32Array(24) };
  }

  let xtThumbs = null;     // пока лента открыта: снимок кадра, холсты миниатюр, буферы
  function xtThumbsFree() {
    const T = xtThumbs;
    if (!T) return;
    xtThumbs = null;
    clearInterval(T.timer);
    cancelAnimationFrame(T.raf);
    for (const c of T.cells) { c.ctx.unconfigure(); c.canvas.width = c.canvas.height = 0; c.canvas.remove(); c.u.destroy(); c.xs.destroy(); }
    for (const v of Object.values(T.res)) for (const r of [v].flat()) if (r && r.destroy) r.destroy();
  }
  function xtThumbsMake(pop) {
    const s = st;
    if (!gpu || !s || s.dead || !s.vw || s.video.readyState < 2) return null;
    const { device } = gpu;
    const w = 160, h = Math.min(120, Math.max(40, Math.round(160 * s.vh / s.vw)));
    const T = { gpu, st: s, w, h, raf: 0, timer: 0, at: 0, t: -1, sig: '', res: { vw: s.vw, vh: s.vh }, cells: [] };
    xtEnsure(T.res);
    T.res.snap = mkTex(w, h, 'rgba16float');
    for (const b of pop.querySelectorAll('.vx-tile')) {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      b.querySelector('i').appendChild(canvas);
      const ctx = canvas.getContext('webgpu');
      ctx.configure({ device, format: gpu.format, alphaMode: 'opaque' });
      const buf = (size) => device.createBuffer({ size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
      T.cells.push({ i: +b.dataset.style, canvas, ctx, u: buf(112), xs: buf(96) });
    }
    return T;
  }
  const xtThumbsSig = () => [S.eOn, S.eStyleK, S.eWin, S.eEye, S.eHdr, S.eDense, S.eApart, S.eTone, S.eGrab, S.eGrabC].join();
  // снимок кадра и по четыре миниатюры за кадр экрана: фильм не должен терять кадры
  function xtThumbsDraw(T) {
    const { device, sampler } = gpu;
    const v = T.st.video, R = T.res;
    const pipes = gpu.xtPipes();
    const pipe = gpu.xtThumb || (gpu.xtThumb = gpu.mk(XT_THUMB, gpu.format));
    T.at = performance.now();
    T.t = v.currentTime;
    T.sig = xtThumbsSig();
    const enc = device.createCommandEncoder();
    const ext = device.importExternalTexture({ source: v });
    device.queue.writeBuffer(R.xtSv, 0, new Float32Array(80));      // числа только этого кадра
    const binds = xtEncode(enc, R, ext, { u: new Float32Array(28), xs: new Float32Array(24), stats: true, blur: true }, false, false);
    pass(enc, pipes.down, bindOf(pipes.down, [sampler, ext]), R.snap);
    device.queue.submit([enc.finish()]);
    let n = 0;
    const step = () => {
      if (xtThumbs !== T) return;
      const e = device.createCommandEncoder();
      for (const c of T.cells.slice(n, n + 4)) {
        const x = xtFor(c.i);
        x.u[14] = 0;
        device.queue.writeBuffer(c.u, 0, x.u);
        device.queue.writeBuffer(c.xs, 0, x.xs);
        const bg = device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: R.snap.createView() },
          { binding: 12, resource: { buffer: c.u } }, binds[1], binds[2], binds[3], { binding: 16, resource: { buffer: c.xs } }] });
        pass(e, pipe, bg, c.ctx.getCurrentTexture());
      }
      device.queue.submit([e.finish()]);
      n += 4;
      T.raf = n < T.cells.length ? requestAnimationFrame(step) : 0;
    };
    step();
  }
  function xtThumbsTick(pop) {
    if (openId !== 'extra' || !pop.isConnected) { xtThumbsFree(); return; }
    if (document.hidden) return;
    let T = xtThumbs;
    if (T && (T.gpu !== gpu || T.st !== st || T.res.vw !== st.vw || T.res.vh !== st.vh)) { xtThumbsFree(); T = null; }
    if (!T) {
      T = xtThumbs = xtThumbsMake(pop);
      if (!T) return;
      T.timer = setInterval(() => xtThumbsTick(pop), 300);
    }
    const v = T.st.video;
    if (T.raf || v.seeking || v.readyState < 2) return;
    const moved = Math.abs(v.currentTime - T.t) > 0.04, due = performance.now() - T.at >= 2000;
    if (T.t < 0 || xtThumbsSig() !== T.sig || (moved && (v.paused || due))) {
      try { xtThumbsDraw(T); } catch (e) { console.warn('vx: миниатюры стилей', e); xtThumbsFree(); }
    }
  }

  // выбранный стиль в середину ленты
  function xtCenter(pop) {
    const strip = pop.querySelector('.vx-strip'), t = strip.querySelector(`[data-style="${S.eStyle}"]`);
    if (t) strip.scrollLeft = t.offsetLeft - (strip.clientWidth - t.offsetWidth) / 2;
  }
  // соседний стиль по кругу: сразу на фильме
  function xtStep(d) {
    const n = XT_ORDER.length, at = Math.max(0, XT_ORDER.indexOf(S.eStyle));
    xtHover = null;
    set('eStyle', XT_ORDER[(at + d + n) % n]);
    if (POP.extra) xtCenter(POP.extra);
  }
  // ← → стиль, ↑ ↓ сила: только пока панель «Экстра» открыта. Ловим на window раньше плеера (он слушает document)
  window.addEventListener('keydown', (e) => {
    if (openId !== 'extra' || !POP.extra || !POP.extra.isConnected || e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(TEXTAREA|SELECT)$/.test(t.tagName) || (t.tagName === 'INPUT' && !/^(range|checkbox)$/.test(t.type)))) return;
    const side = e.key === 'ArrowLeft' ? -1 : e.key === 'ArrowRight' ? 1 : 0;
    const up = e.key === 'ArrowUp' ? 5 : e.key === 'ArrowDown' ? -5 : 0;
    if (!side && !up) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    if (side) xtStep(side);
    else if (S.eStyle) set('eStyleK', Math.min(100, Math.max(0, S.eStyleK + up)));
  }, true);

  function xtStripBind(pop) {
    // крупные стрелки: щелчок = соседний стиль, удерживать = листать дальше
    pop.querySelectorAll('[data-step]').forEach((b) => {
      let timer = 0;
      const stop = () => { clearTimeout(timer); timer = 0; };
      b.addEventListener('pointerdown', (e) => {
        if (e.button) return;
        stop();
        b.setPointerCapture(e.pointerId);
        const go = (wait) => { xtStep(+b.dataset.step); timer = setTimeout(() => { if (openId === 'extra') go(220); }, wait); };
        go(450);
      });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(ev, stop);
      b.addEventListener('click', (e) => { if (!e.detail) xtStep(+b.dataset.step); });   // с клавиатуры (Enter)
    });
    const strip = pop.querySelector('.vx-strip'), force = pop.querySelector('[data-force]');
    const hover = (i) => { if (xtHover === i) return; xtHover = i; kick(); };
    const first = (n) => strip.querySelector(`[data-style="${XT_ORDER.find((i) => i && XT_STYLES[i].group === n)}"]`);
    const mark = (n) => pop.querySelectorAll('[data-group]').forEach((b) => b.classList.toggle('on', +b.dataset.group === n));
    let drag = null, dragged = false;
    pop.querySelectorAll('[data-group]').forEach((b) => b.addEventListener('click', () => {
      strip.scrollLeft = first(+b.dataset.group).offsetLeft;
      setTimeout(() => mark(+b.dataset.group), 50);
    }));
    strip.addEventListener('scroll', () => {
      let n = 0;
      XT_GROUPS.forEach((g, j) => { if (first(j).offsetLeft <= strip.scrollLeft + strip.clientWidth / 3) n = j; });
      mark(n);
    });
    strip.addEventListener('wheel', (e) => { e.preventDefault(); e.stopPropagation(); strip.scrollLeft += (e.deltaY + e.deltaX) * (e.deltaMode ? 40 : 1); }, { passive: false });
    strip.addEventListener('pointerdown', (e) => { drag = e.button === 0 ? { x: e.clientX, left: strip.scrollLeft } : null; dragged = false; });
    strip.addEventListener('pointermove', (e) => {
      if (!drag || !(e.buttons & 1)) return;
      if (!dragged && Math.abs(e.clientX - drag.x) < 6) return;
      if (!dragged) { dragged = true; strip.setPointerCapture(e.pointerId); hover(null); }
      strip.scrollLeft = drag.left - (e.clientX - drag.x);
    });
    for (const ev of ['pointerup', 'pointercancel']) strip.addEventListener(ev, () => { drag = null; });
    strip.addEventListener('pointerleave', () => hover(null));
    strip.querySelectorAll('.vx-tile').forEach((b) => {
      const i = +b.dataset.style;
      b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !(e.buttons & 1)) hover(i); });
      b.addEventListener('click', () => {
        if (dragged) { dragged = false; return; }
        if (S.eStyle === i && i) force.hidden = !force.hidden;
        else set('eStyle', i);
      });
    });

    // колесо над ползунком меняет его на 5; над остальной панелью колесо прокручивает, как раньше
    // Пока мышь не сдвинулась, колесо держится за тот же ползунок: от его значения строки панели могут подвинуться
    let acc = 0, held = null;
    pop.addEventListener('wheel', (e) => {
      let r = e.target.closest && e.target.closest('.vx-s')?.querySelector('input[type=range][data-k]');
      if (held && performance.now() - held.at < 800 && Math.abs(e.clientX - held.x) < 4 && Math.abs(e.clientY - held.y) < 4) r = held.r;
      if (!r) return;
      held = { r, x: e.clientX, y: e.clientY, at: performance.now() };
      e.preventDefault();
      e.stopPropagation();
      const d = (e.deltaY || e.deltaX) * (e.deltaMode ? 40 : 1);
      if (acc * d < 0) acc = 0;
      acc += d;
      if (Math.abs(acc) < 40) return;
      const dir = acc < 0 ? 1 : -1;
      acc = 0;
      const k = r.dataset.k;
      set(k, Math.min(+r.max, Math.max(+r.min, S[k] + dir * 5)));
    }, { passive: false, capture: true });

    // «Было»: пока держат, кадр без «Экстра»
    const was = pop.querySelector('[data-before]');
    const show = (on) => { if (xtBefore === on) return; xtBefore = on; was.classList.toggle('on', on); kick(); };
    was.addEventListener('pointerdown', (e) => { if (e.button) return; was.setPointerCapture(e.pointerId); show(true); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) was.addEventListener(ev, () => show(false));
    was.addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); show(true); } });
    was.addEventListener('keyup', () => show(false));

    // лента живёт, только пока панель открыта
    new MutationObserver(() => {
      if (pop.classList.contains('open')) {
        requestAnimationFrame(() => { xtCenter(pop); xtThumbsTick(pop); });
      } else { force.hidden = true; show(false); hover(null); xtThumbsFree(); }
    }).observe(pop, { attributes: true, attributeFilter: ['class'] });
  }
  function xtStripSync(pop) {
    const s = XT_STYLES[S.eStyle];
    pop.querySelector('[data-now]').textContent = s ? s.name : 'Без стиля';
    pop.querySelector('[data-nowk]').textContent = s ? S.eStyleK + '%' : '';
    pop.querySelectorAll('.vx-tile').forEach((b) => b.classList.toggle('on', +b.dataset.style === S.eStyle));
  }
