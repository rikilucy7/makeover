//! номер IMDb из ссылки imdb.com/title/tt… (или из HTML, где она есть)
const rikiImdbId = (s) => (/imdb\.com\/title\/(tt\d+)/.exec(s || '') || [])[1] || null;
