//! «Цвет сайта» (зелёный или оранжевый) и «Перекрывать цвет плеера». Зелёный = цвета самого сайта, для него ни одного правила сайту не добавляется
//! Плееру цвет передаётся переменными CSS на <html>: порядок запуска двух скриптов любой, смена действует сразу (см. core/look.js)
(function () {
  'use strict';
  // Оранжевый: в тёмной теме как у Плеера, в светлой темнее, чтобы текст читался (контраст не ниже 4,5:1).
  // Селекторы с запасом по весу: colors.js задаёт свой зелёный светлой темы тоже с !important.
  const ORANGE = `
    html:root:root {
      --kp-accent: #ff7a1a !important; --kp-accent-rgb: 255, 122, 26 !important;
      --kp-accent-hover: #ff8f3d !important; --kp-accent-active: #e86a0c !important; --kp-on-accent: #1c0f05 !important;
      --bs-primary: var(--kp-accent) !important; --bs-primary-rgb: var(--kp-accent-rgb) !important;
    }
    html:root:root[data-bs-theme="light"] {
      --kp-accent: #a04400 !important; --kp-accent-rgb: 160, 68, 0 !important;
      --kp-accent-hover: #8f3c00 !important; --kp-accent-active: #7d3400 !important; --kp-on-accent: #ffffff !important;
    }
    /* кнопки бегунков пишут по акценту белым, на оранжевом это не читается */
    html:root .qp-chip.is-on, html:root .qp-chip.is-reset.is-on { color: var(--kp-on-accent) !important; }
  `;
  // плеер всегда на тёмном кадре: ему яркие оттенки тёмной темы, в любой теме сайта
  const PLAYER = { green: '#2ac07f', orange: '#ff7a1a' };
  const st = document.createElement('style');
  st.id = 'kpr-accent';
  const paint = () => {
    const color = R.val('accent');
    const css = (color === 'orange' ? ORANGE : '')
      + (R.val('paintPlayer') ? `html:root { --kpr-player-accent: ${PLAYER[color]}; --kpr-player-on-accent: #121212; }` : '');
    st.textContent = css;
    if (!css) st.remove(); else if (!st.isConnected) document.documentElement.appendChild(st);
  };
  R.on('accent', paint);
  R.on('paintPlayer', paint);
  paint();
})();
