//! шкала дизайна на сайте: единица и тени по теме; сама шкала в src/shared/design/tokens.css, правила в docs/design.md
/*@include ../../shared/design/head-font.js*/
GM_addStyle(`
  html { --rk-u: .0625rem;
/*@include ../../shared/design/tokens.css*/
/*@include ../../shared/design/head-font.css*/
  }
  /* на светлом фоне те же тени мягче */
  html[data-bs-theme="light"] { --rk-shadow-1: 0 1px 3px rgba(0, 0, 0, .08); --rk-shadow-2: 0 10px 28px rgba(0, 0, 0, .14); --rk-shadow-3: 0 16px 40px rgba(0, 0, 0, .24); }
/*@include design.css*/
/*@include look.css*/
`);
