//! панель и строка состояния
  // ======================================================================
  // Панель в плеере
  // ======================================================================
  // рамка с уголками и прямоугольник внутри
  // Значок «fullscreen» из Lucide (lucide.dev), ISC License, Copyright (c) Lucide Contributors. Permission to use, copy, modify, and/or distribute this software
  // for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
  // THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE.
  const ICON = '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 7V5a2 2 0 0 1 2-2h2"/><path d="M17 3h2a2 2 0 0 1 2 2v2"/><path d="M21 17v2a2 2 0 0 1-2 2h-2"/><path d="M7 21H5a2 2 0 0 1-2-2v-2"/><rect x="7" y="8" width="10" height="8" rx="1"/></svg>';

  const SLIDERS = {
    maxCrop: { name: 'Обрезать по краям не больше', min: 0, max: 40, unit: '%' },
    extra: { name: 'Увеличить ещё', min: 100, max: 150, unit: '%' },
    bright: { name: 'Яркость подсветки', min: 0, max: 100, unit: '%' },
    blur: { name: 'Размытие', min: 10, max: 120, unit: ' px' },
    fall: { name: 'Как быстро гаснет к краю', min: 0, max: 100, unit: '%' },
    spillK: { name: 'Сила света', min: 0, max: 100, unit: '%' },
    seamW: { name: 'Ширина перехода', min: 0, max: 8, unit: '%' },
  };
  const MODES = [['bars', 'Убрать полосы'], ['fill', 'Заполнить экран']];

  let ui = null;

  // «показывать в плеере»: ключ пункта и выключатели, без которых он не нужен
  const NEED = { maxCrop: 'zoom', extra: 'zoom', fall: 'cont ambi', spillK: 'spill ambi', seamW: 'seam ambi', motion: 'cont ambi' };
  const see = (k) => 'kf.' + k + (k === 'zoom' || k === 'ambi' ? '' : ' kf.' + (NEED[k] || 'ambi').split(' ').join(' kf.'));

  const sliderHtml = (k) => {
    const s = SLIDERS[k];
    return `<div class="kf-row" data-row="${k}" data-see="${see(k)}"><div class="kf-lab"><span>${s.name}</span><b data-v="${k}"></b></div>
      <input type="range" min="${s.min}" max="${s.max}" step="1" data-k="${k}"></div>`;
  };
  const headHtml = (k, title, key) => `
    <div class="kf-head" data-see="${see(k)}"><span>${title} <kbd>${MOD}${key}</kbd></span>
      <label class="kf-switch"><input type="checkbox" data-k="${k}"><i></i></label></div>`;
  const optHtml = (k, title, hint) => `
    <div class="kf-opt" data-see="${see(k)}" title="${hint}"><span>${title}</span>
      <label class="kf-switch"><input type="checkbox" data-k="${k}"><i></i></label></div>`;

  function buildPop() {
    const pop = document.createElement('div');
    pop.className = 'kf-pop';
    pop.innerHTML = `
      ${headHtml('zoom', 'Убирать чёрные полосы', 'Z')}
      <div class="kf-note" data-cut data-see="kf.zoom" hidden></div>
      <div data-sec="zoom">
        <div class="kf-seg" data-see="kf.mode kf.zoom">${MODES.map(([m, n]) => `<button type="button" data-mode="${m}">${n}</button>`).join('')}</div>
        ${sliderHtml('maxCrop')}
        ${sliderHtml('extra')}
      </div>
      <div class="kf-sep" data-see="kf.ambi"></div>
      ${headHtml('ambi', 'Подсветка вокруг кадра', 'A')}
      <div data-sec="ambi">
        ${optHtml('cont', 'Продолжение кадра', 'Картинка продолжается за край: у кадра почти резко, дальше размытее и темнее (WebGPU)')}
        ${optHtml('soft', 'Мягкая, как на YouTube', 'Под всем — сильно размытая копия всего кадра, меняется плавно раз в секунду')}
        ${optHtml('adapt', 'Тусклее в тёмных сценах', 'Тусклее в тёмных сценах, не ярче самого кадра, кислотные цвета приглушены')}
        ${optHtml('spill', 'Свет от ярких мест', 'Окна, лампы, взрывы и солнце бросают мягкое пятно света в соседнюю полосу; тёмные края почти не светят')}
        ${optHtml('motion', 'Движение в полосах', 'Продолжение кадра плавно смещается вдоль движения камеры и возвращается на место, когда камера замирает (нужно «Продолжение кадра»)')}
        ${optHtml('seam', 'Плавный переход от кадра к подсветке', 'Кромка кадра плавно переходит в подсветку, без резкой линии')}
        ${sliderHtml('bright')}${sliderHtml('blur')}${sliderHtml('fall')}${sliderHtml('spillK')}${sliderHtml('seamW')}
      </div>
      <div class="kf-foot" data-see-box><span data-stat data-see="kf.stat"></span><button type="button" class="kf-reset" data-see="kf.reset" title="Двойной клик по ползунку сбрасывает только его">Сбросить</button></div>`;

    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'wheel', 'keydown', 'keyup', 'touchstart', 'touchend']) {
      pop.addEventListener(ev, (e) => e.stopPropagation());
    }
    pop.querySelectorAll('input[type=range]').forEach((r) => {
      r.addEventListener('input', () => set(r.dataset.k, +r.value));
      r.addEventListener('dblclick', () => set(r.dataset.k, DEFAULTS[r.dataset.k]));
    });
    pop.querySelectorAll('input[type=checkbox]').forEach((c) => c.addEventListener('change', () => set(c.dataset.k, c.checked)));
    pop.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => set('mode', b.dataset.mode)));
    pop.querySelector('.kf-reset').addEventListener('click', () => { Object.assign(S, DEFAULTS); save(); syncUi(); safe(refresh); });
    SEE.watch(pop, 'frame');
    return pop;
  }

  const NOTE = { zoom: 'полосы убраны', ambi: 'подсветка', cont: 'продолжение кадра', soft: 'мягкая подсветка' };

  function set(k, val) {
    if (NOTE[k] && S[k] !== val) { try { UW.__uniplayer.journal.add('кадр', NOTE[k] + (val ? ': вкл' : ': выкл')); } catch (e) { /* журнала нет */ } }
    S[k] = val;
    save();
    syncUi();
    safe(refresh);
  }

  function syncUi() {
    if (!ui) return;
    const { pop, btn } = ui;
    pop.querySelectorAll('[data-k]').forEach((el) => {
      if (el.type === 'checkbox') el.checked = !!S[el.dataset.k];
      else el.value = S[el.dataset.k];
    });
    for (const k in SLIDERS) pop.querySelector(`[data-v="${k}"]`).textContent = S[k] + SLIDERS[k].unit;
    pop.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === S.mode));
    pop.querySelector('[data-sec="zoom"]').classList.toggle('kf-off', !S.zoom);
    pop.querySelector('[data-sec="ambi"]').classList.toggle('kf-off', !S.ambi);
    pop.querySelector('[data-row="maxCrop"]').classList.toggle('kf-off', S.mode !== 'bars');
    pop.querySelector('[data-row="fall"]').classList.toggle('kf-off', !S.cont);
    pop.querySelector('[data-row="spillK"]').classList.toggle('kf-off', !S.spill);
    pop.querySelector('[data-row="seamW"]').classList.toggle('kf-off', !S.seam);
    pop.querySelector('[data-k="motion"]').closest('.kf-opt').classList.toggle('kf-off', !S.cont);
    btn.classList.toggle('is-on', S.zoom || S.ambi);
    updateStat();
  }

  const pct = (x) => Math.round(x * 100);

  // какая доля фильма не видна с каждой стороны: [по бокам, сверху и снизу]
  function cutShare() {
    const V = vis();
    return V ? [(1 - (V.x1 - V.x0) / V.g.w) / 2, (1 - (V.y1 - V.y0) / V.g.h) / 2] : [0, 0];
  }

  function updateStat() {
    if (!ui) return;
    const el = ui.pop.querySelector('[data-stat]');
    el.textContent = '';
    const note = ui.pop.querySelector('[data-cut]'), cut = F && S.zoom ? cutShare() : [0, 0];
    note.hidden = cut[0] < 0.01 && cut[1] < 0.01;
    if (!note.hidden) note.textContent = `Кадр увеличен: срезано ${cut[0] >= 0.01 ? `по ${pct(cut[0])} % слева и справа` : ''}${cut[0] >= 0.01 && cut[1] >= 0.01 ? ', ' : ''}${cut[1] >= 0.01 ? `по ${pct(cut[1])} % сверху и снизу` : ''}. Весь кадр: выключите «Убрать полосы» или ${MOD}Z.`;
    if (!F) { el.textContent = 'Ждём видео…'; return; }
    const lines = [
      F.cors ? 'Полосы в кадре: анализ недоступен (CORS)'
        : `Полосы в кадре: сверху/снизу ${pct(F.bars.t)}% · по бокам ${pct(F.bars.l)}%`,
      `Зум ×${F.scale.toFixed(2)}`,
    ];
    if (S.ambi) {
      const L = layers(), G = F.gpu, parts = [];
      const num = (x, d) => x.toFixed(d).replace('.', ',');
      if (L.cont && G) {
        const cost = G.ts && G.gpuMs ? `GPU ${num(G.gpuMs, 2)} мс` : `CPU ${num(G.cpuMs, 2)} мс`;
        parts.push(`продолжение (${G.fps || 0} к/с, ${cost})`);
      } else if (L.contWant) {
        parts.push(F.gpuState === 'fail' ? 'продолжение: нет WebGPU' : F.gpuState === 'wait' ? 'продолжение: видеокарта пропала, скоро попробуем снова' : 'продолжение: запуск…');
      }
      if (L.soft) parts.push('мягкая');
      if (L.basic) parts.push('края (базовая)');
      lines.push('Подсветка: ' + parts.join(' + '));
      if (S.adapt) {
        lines.push(F.ad.t
          ? `Тусклее в тёмных сценах: яркость ×${num(F.ad.g, 2)}, цвет ×${num(F.ad.s, 2)} (кадр ${pct(F.ad.Y)}%)`
          : 'Тусклее в тёмных сценах: ждём кадр…');
      }
      const mo = F.mo, V = vis(), ex = [];
      if (S.motion && L.cont && V) {
        const sgn = (x) => (x >= 0 ? '+' : '−') + Math.abs(Math.round(x));
        ex.push(mo.state === 'cut' ? 'движение: склейка' : `движение x ${sgn(mo.m[0] * V.g.w)}, y ${sgn(mo.m[1] * V.g.h)} px/с`);
      }
      if (S.spill && S.spillK > 0 && L.cont) ex.push(`свет ${pct(mo.hl * S.spillK / 100)}%`);
      if (ex.length) lines.push(ex.join(' · ').replace(/^./, (ch) => ch.toUpperCase()));
      if (F.prov.classList.contains('kf-covered')) lines.push('Кадр закрывает весь плеер — подсветки не видно');
    }
    lines.forEach((t, i) => { if (i) el.appendChild(document.createElement('br')); el.appendChild(document.createTextNode(t)); });
  }

  function openPop(v) {
    ui.pop.classList.toggle('open', v);
    if (v) syncUi();
  }
