//! шрифт сайта и плеера (Ysabeau Office, tools/head-font.py). Имя для стилей: --rk-ff из head-font.css. Данные вместо метки ставит
//! head_font() из tools/rikilib.py. Его ставят и Kinopub, и Плеер: на одной странице хватает одного
if (![...document.fonts].some((f) => f.family.includes('Riki Sans'))) {
  // файл уже внутри скрипта: ни запроса, ни мелькания. Толщина внутри 400–800
  document.fonts.add(new FontFace('Riki Sans', Uint8Array.from(atob('__HEADFONT__'), (c) => c.charCodeAt(0)), { weight: '400 800' }));
}
