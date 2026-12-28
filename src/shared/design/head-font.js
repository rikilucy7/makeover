//! шрифт сайта и плеера (Tenor Sans, tools/head-font.py). Имя для стилей: --rk-ff из head-font.css. Данные вместо метки ставит
//! head_font() из tools/rikilib.py. Его ставят и Kinopub, и Плеер: на одной странице хватает одного
if (![...document.fonts].some((f) => f.family.includes('Riki Head'))) {
  // файл уже внутри скрипта: ни запроса, ни мелькания. У шрифта одна толщина; весь диапазон, чтобы браузер не подделывал жирность
  document.fonts.add(new FontFace('Riki Head', Uint8Array.from(atob('__HEADFONT__'), (c) => c.charCodeAt(0)), { weight: '100 900' }));
}
