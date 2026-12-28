//! золото: главный цвет сайта, своё значение у каждой темы, выбора нет. Плееру цвет идёт переменными на <html> (см. core/look.js)
//! --kp-accent сайт ставит и буквам, и заливкам, поэтому в светлой теме он тёмный: любое место читается само.
//! Светлое золото (--kpr-gold) в ней только у перечисленных заливок и у всего, что лежит поверх картинки
(function () {
  'use strict';
  const GOLD = '#d9ae62', ON_GOLD = '#17120a';
  const theme = (accent, rgb, hover, active, on) => `--kp-accent: ${accent} !important; --kp-accent-rgb: ${rgb} !important;
      --kp-accent-hover: ${hover} !important; --kp-accent-active: ${active} !important; --kp-on-accent: ${on} !important;
      --kp-accent-2: var(--kp-accent) !important; --kp-accent-2-rgb: var(--kp-accent-rgb) !important; --kp-accent-2-hover: var(--kp-accent-hover) !important;
      --bs-link-color: var(--kp-accent) !important; --bs-link-color-rgb: var(--kp-accent-rgb) !important; --bs-link-hover-color: var(--kp-accent-hover) !important; --bs-primary: var(--kp-accent) !important; --bs-primary-rgb: var(--kp-accent-rgb) !important;
      --bs-info: var(--kp-accent) !important; --bs-info-rgb: var(--kp-accent-rgb) !important;`;
  // значки Bootstrap вшиты картинками, цвет переменной им не передать
  const icon = (body) => `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='${body}%3c/svg%3e")`;
  const dot = (r, c) => icon(`-4 -4 8 8'%3e%3ccircle r='${r}' fill='%23${c.slice(1)}'/%3e`);
  GM_addStyle(`
    html:root:root { ${theme(GOLD, '217, 174, 98', '#e8c27c', '#c4994e', ON_GOLD)} --kpr-gold: ${GOLD}; --kpr-on-gold: ${ON_GOLD}; }
    html:root:root[data-bs-theme="light"] { ${theme('#7a5410', '122, 84, 16', '#5f400a', '#4d3408', '#ffffff')} --kpr-on-bg: color-mix(in srgb, ${GOLD} 30%, var(--kp-surface)); }

    /* заливки: светлое золото и тёмные буквы в обеих темах */
    html .btn-primary {
      --bs-btn-bg: ${GOLD}; --bs-btn-border-color: ${GOLD}; --bs-btn-color: ${ON_GOLD}; --bs-btn-disabled-bg: ${GOLD}; --bs-btn-disabled-border-color: ${GOLD}; --bs-btn-disabled-color: ${ON_GOLD};
      --bs-btn-hover-bg: #e8c27c; --bs-btn-hover-border-color: #e8c27c; --bs-btn-hover-color: ${ON_GOLD}; --bs-btn-active-bg: #c4994e; --bs-btn-active-border-color: #c4994e; --bs-btn-active-color: ${ON_GOLD};
    }
    html :is(.kp-badge, .kp-flag-accent) { background: ${GOLD}; color: ${ON_GOLD}; }
    html ::selection { background: ${GOLD}; color: ${ON_GOLD}; }
    /* поверх картинки: одинаково в обеих темах */
    html:root :is(.kp-watched, .kp-rating-pill .kp-mark-kw) { color: ${GOLD}; }
    html:root .kp-episode .kp-watched { background: ${GOLD}; color: ${ON_GOLD}; }

    /* то, что Bootstrap и браузер красят своим синим, а сайт не перекрыл */
    html { accent-color: var(--kp-accent); }
    html .nav-link:focus-visible, html .btn-close:focus { box-shadow: 0 0 0 .25rem rgba(var(--kp-accent-rgb), .25); }
    html .btn-link { --bs-btn-focus-shadow-rgb: var(--kp-accent-rgb); }
    html .progress, html .progress-stacked { --bs-progress-bar-bg: var(--kp-accent); }
    html .form-check-input[type=checkbox]:indeterminate { background-color: var(--kp-accent); border-color: var(--kp-accent); }
    html .form-switch .form-check-input:focus:not(:checked) { --bs-form-switch-bg: ${dot(3, '#8a8478')}; }
    html :is(.kp-list-card, .kp-comment, .kp-post-body, .kp-auth-card, .alert, .table, .tab-content) a:not(.btn):focus-visible { outline: 2px solid var(--kp-accent); outline-offset: 2px; }
    /* белые галочка и точка на светлом золоте не видны */
    html[data-bs-theme="dark"] .form-check-input:checked[type=checkbox] { --bs-form-check-bg-image: ${icon(`0 0 20 20'%3e%3cpath fill='none' stroke='%23${ON_GOLD.slice(1)}' stroke-linecap='round' stroke-linejoin='round' stroke-width='3' d='m6 10 3 3 6-6'/%3e`)}; }
    html[data-bs-theme="dark"] .form-check-input:checked[type=radio] { --bs-form-check-bg-image: ${dot(2, ON_GOLD)}; }
    html[data-bs-theme="dark"] .form-switch .form-check-input:checked { --bs-form-switch-bg: ${dot(3, ON_GOLD)}; }
  `);

  const paintPlayer = () => {
    const s = document.documentElement.style, on = R.val('paintPlayer');
    for (const [k, v] of [['--kpr-player-accent', GOLD], ['--kpr-player-on-accent', ON_GOLD]]) if (on) s.setProperty(k, v); else s.removeProperty(k);
  };
  R.on('paintPlayer', paintPlayer);
  paintPlayer();
})();
