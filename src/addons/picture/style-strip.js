//! плитки стилей в панели «Стили»: миниатюры текущего кадра, проба наведением; колесо над ползунками и «Было»
  const XT_THUMB = /* wgsl */ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
` + STYLE_WGSL + `
// миниатюра: тот же стиль, что на фильме, по кадру <video>; 16 выборок на точку против ряби при сильном уменьшении
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let px = fwidth(vin.uv) / 4.0;
  var c = vec3f(0.0);
  for (var i = 0; i < 16; i++) { c += textureSampleBaseClampToEdge(src, samp, vin.uv + (vec2f(f32(i % 4), f32(i / 4)) - 1.5) * px).rgb; }
  return vec4f(styleApply(c / 16.0, vin.uv), 1.0);
}`;
  // порядок: «Без стиля», дальше по таблице
  const XT_ORDER = [0, ...XT_STYLES.map((s) => s.id)];

  const xtStripHtml = () => `<div class="vx-styles" data-see="eStyle">
      <div class="vx-now"${tip('eStyle')}><span data-now></span><b data-nowk></b></div>
      <div class="vx-grid">${XT_ORDER.map((i) => `<button type="button" class="vx-tile" data-style="${i}"><i></i><span>${xtStyleOf(i)?.name || 'Без стиля'}</span></button>`).join('')}</div>
    </div>
    ${slider('eStyleK', 'Сила', { dep: 'eStyle' })}`;

  let xtThumbs = null;     // пока панель открыта: холсты миниатюр и буферы чисел
  function xtThumbsFree() {
    const T = xtThumbs;
    if (!T) return;
    xtThumbs = null;
    clearInterval(T.timer);
    for (const c of T.cells) { c.ctx.unconfigure(); c.canvas.width = c.canvas.height = 0; c.canvas.remove(); c.u.destroy(); }
  }
  function xtThumbsMake(pop) {
    const s = st;
    if (!gpu || !s || s.dead || !s.vw || s.video.readyState < 2) return null;
    const { device } = gpu;
    const w = 160, h = Math.min(120, Math.max(40, Math.round(160 * s.vh / s.vw)));
    const T = { gpu, st: s, vw: s.vw, vh: s.vh, timer: 0, at: 0, t: -1, sig: '', cells: [] };
    for (const b of pop.querySelectorAll('.vx-tile')) {
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      b.querySelector('i').appendChild(canvas);
      const ctx = canvas.getContext('webgpu');
      ctx.configure({ device, format: gpu.format, alphaMode: 'opaque' });
      T.cells.push({ i: +b.dataset.style, canvas, ctx, u: device.createBuffer({ size: 96, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }) });
    }
    return T;
  }
  const xtThumbsSig = () => S.eStyleK;
  function xtThumbsDraw(T) {
    const { device, sampler } = gpu;
    const v = T.st.video;
    const pipe = gpu.xtThumb || (gpu.xtThumb = gpu.mk(XT_THUMB, gpu.format));
    T.at = performance.now();
    T.t = v.currentTime;
    T.sig = xtThumbsSig();
    const enc = device.createCommandEncoder();
    const ext = device.importExternalTexture({ source: v });
    const k = (S.eStyleK || DEFAULTS.eStyleK) / 100;
    for (const c of T.cells) {
      const look = xtStyleOf(c.i);
      // «Без стиля»: любой стиль с нулевой силой
      device.queue.writeBuffer(c.u, 0, xtStyleData({ look: look || XT_STYLES[0], k: look ? k : 0 }, 0, xtBox(XT_ALL)));
      const bg = device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: ext }, { binding: 17, resource: { buffer: c.u } }] });
      pass(enc, pipe, bg, c.ctx.getCurrentTexture());
    }
    device.queue.submit([enc.finish()]);
  }
  function xtThumbsTick(pop) {
    if (openId !== 'extra' || !pop.isConnected) { xtThumbsFree(); return; }
    if (document.hidden) return;
    let T = xtThumbs;
    if (T && (T.gpu !== gpu || T.st !== st || T.vw !== st.vw || T.vh !== st.vh)) { xtThumbsFree(); T = null; }
    if (!T) {
      T = xtThumbs = xtThumbsMake(pop);
      if (!T) return;
      T.timer = setInterval(() => xtThumbsTick(pop), 300);
    }
    const v = T.st.video;
    if (v.seeking || v.readyState < 2) return;
    const moved = Math.abs(v.currentTime - T.t) > 0.04, due = performance.now() - T.at >= 2000;
    if (T.t < 0 || xtThumbsSig() !== T.sig || (moved && (v.paused || due))) {
      try { xtThumbsDraw(T); } catch (e) { console.warn('vx: миниатюры стилей', e); xtThumbsFree(); }
    }
  }

  // соседний стиль по кругу: сразу на фильме
  function xtStep(d) {
    const n = XT_ORDER.length, at = Math.max(0, XT_ORDER.indexOf(S.eStyle));
    xtHover = null;
    set('eStyle', XT_ORDER[(at + d + n) % n]);
  }
  // ← → стиль, ↑ ↓ сила: только пока панель «Стили» открыта. Ловим на window раньше плеера (он слушает document)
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
    const hover = (i) => { if (xtHover === i) return; xtHover = i; kick(); };
    pop.querySelector('.vx-grid').addEventListener('pointerleave', () => hover(null));
    pop.querySelectorAll('.vx-tile').forEach((b) => {
      const i = +b.dataset.style;
      b.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse' && !(e.buttons & 1)) hover(i); });
      b.addEventListener('click', () => set('eStyle', i));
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

    // «Было»: пока держат, кадр без стиля и ручек
    const was = pop.querySelector('[data-before]');
    const show = (on) => { if (xtBefore === on) return; xtBefore = on; was.classList.toggle('on', on); kick(); };
    was.addEventListener('pointerdown', (e) => { if (e.button) return; was.setPointerCapture(e.pointerId); show(true); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture', 'blur']) was.addEventListener(ev, () => show(false));
    was.addEventListener('keydown', (e) => { if (e.code === 'Space' || e.code === 'Enter') { e.preventDefault(); show(true); } });
    was.addEventListener('keyup', () => show(false));

    // миниатюры живут, только пока панель открыта
    new MutationObserver(() => {
      if (pop.classList.contains('open')) {
        requestAnimationFrame(() => xtThumbsTick(pop));
      } else { show(false); hover(null); xtThumbsFree(); }
    }).observe(pop, { attributes: true, attributeFilter: ['class'] });
  }
  function xtStripSync(pop) {
    const s = xtStyleOf(S.eStyle);
    pop.querySelector('[data-now]').textContent = s ? s.name : 'Без стиля';
    pop.querySelector('[data-nowk]').textContent = s ? S.eStyleK + '%' : '';
    pop.querySelectorAll('.vx-tile').forEach((b) => b.classList.toggle('on', +b.dataset.style === S.eStyle));
  }
