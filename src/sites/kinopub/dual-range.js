//! двойной бегунок (две ручки на одной дорожке): один на фильтры каталога и часы «Заката»; здесь только он сам, место и подписи у того, кто берёт
(function () {
  'use strict';

  const THUMB = 18; // px — диаметр ползунка
  const ACCENT = 'var(--kp-accent)';

  GM_addStyle(`
    .tr-wrap { position: relative; height: 26px; user-select: none; }
    .tr-track, .tr-fill {
      position: absolute; top: 50%; height: 4px; margin-top: -2px;
      border-radius: var(--rk-r-full); pointer-events: none;
    }
    .tr-track { left: 0; right: 0; background: rgba(127, 127, 127, .25); }
    .tr-fill  { background: ${ACCENT}; }

    .tr-wrap input[type=range] {
      position: absolute; inset: 0; width: 100%; height: 100%;
      margin: 0; padding: 0; background: transparent; outline: none;
      pointer-events: none; -webkit-appearance: none; appearance: none;
    }
    .tr-wrap input[type=range]::-webkit-slider-runnable-track { background: transparent; height: 100%; }
    .tr-wrap input[type=range]::-moz-range-track { background: transparent; }

    .tr-wrap input[type=range]::-webkit-slider-thumb {
      -webkit-appearance: none; pointer-events: auto;
      width: ${THUMB}px; height: ${THUMB}px; margin-top: ${(26 - THUMB) / 2}px;
      border-radius: 50%; background: ${ACCENT}; border: 0;
      box-shadow: var(--rk-shadow-1); cursor: grab;
    }
    .tr-wrap input[type=range]::-moz-range-thumb {
      pointer-events: auto;
      width: ${THUMB - 6}px; height: ${THUMB - 6}px;
      border-radius: 50%; background: ${ACCENT}; border: 0;
      box-shadow: var(--rk-shadow-1); cursor: grab;
    }
    .tr-wrap input[type=range]:active::-webkit-slider-thumb { cursor: grabbing; transform: scale(1.1); }
    .tr-wrap input[type=range]:not([tabindex="-1"]):focus-visible::-webkit-slider-thumb { outline: 2px solid ${ACCENT}; outline-offset: 2px; }
  `);

  // место значения на дорожке: центр ползунка = THUMB/2 + p·(ширина − THUMB)
  const place = (p) => `calc(${p * 100}% + ${THUMB / 2 - p * THUMB}px)`;

  // gap: сколько самое меньшее между ручками; draw(a, b) на каждое движение, change() на отпускании
  R.dualRange = ({ min, max, step, a, b, gap = 0, draw, change }) => {
    const el = document.createElement('div');
    el.className = 'tr-wrap';
    const track = document.createElement('div');
    track.className = 'tr-track';
    const fill = document.createElement('div');
    fill.className = 'tr-fill';

    const mkRange = (v) => {
      const r = document.createElement('input');
      r.type = 'range';
      r.min = min; r.max = max; r.step = step; r.value = v;
      r.tabIndex = -1;
      return r;
    };
    const from = mkRange(a), to = mkRange(b);
    el.append(track, fill, from, to);

    const at = (v) => (v - min) / (max - min);
    function paint(src) {
      let x = +from.value, y = +to.value;
      if (y - x < gap) {                  // ползунки не перескакивают друг через друга
        if (src === from) { x = y - gap; from.value = x; }
        else { y = x + gap; to.value = y; }
      }
      const pa = at(x), pb = at(y);
      fill.style.left = place(pa);
      fill.style.width = `calc(${(pb - pa) * 100}% - ${(pb - pa) * THUMB}px)`;
      // если левый упёрся в правый край — он сверху, иначе его не вытащить
      from.style.zIndex = pa > 0.95 ? 5 : 3;
      to.style.zIndex = 4;
      draw(x, y);
      return [x, y];
    }
    for (const r of [from, to]) {
      r.addEventListener('input', () => paint(r));
      r.addEventListener('change', () => change());
    }

    return {
      el, from, to, paint,
      set(x, y) { from.value = x; to.value = y; return paint(); },
      left: (v) => place(at(v)),
    };
  };
})();
