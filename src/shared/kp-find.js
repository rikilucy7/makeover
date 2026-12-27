//! Один запрос и одно правило «это тот фильм» для всего, что ищет на Kinopub фильм из базы: «Открыть» (search-jump.js),
//! отметка с карты и проверка «есть ли на сайте» (my-films.js), строка «не нашёлся» (absent.js).
//! Здесь же одно правило «это сериал» для карточки сайта (им пользуется и catalog-seen.js).
//! Без зависимостей: идёт и в мир страницы. Разметку разбирает вызывающий, сюда — { names: [название, подзаголовок], year }.
const kpFind = (() => {
  const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9 };
  const plain = (s) => String(s || '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/&/g, ' and ')
    .trim().replace(/^(?:(?:the|an?|le|la|les|un|une|der|die|das|el|los|las|il|lo) |l['’])/, '')
    .split(/[^\p{L}\p{N}]+/u).map((w) => ROMAN[w] || w).join('');
  const parts = (s) => String(s || '').split(' / ').map((x) => plain(x.replace(/\s*\((?:19|20)\d\d\)\s*$/, ''))).filter(Boolean);
  // «The Conjuring 2: The Enfield Poltergeist» -> «The Conjuring 2». Номер или «часть» после двоеточия — другой фильм серии: не режем
  function short(orig) {
    const s = String(orig || ''), i = s.indexOf(':');
    if (i < 0 || /\d|\b(?:part|chapter|vol|volume|episode|book|[ivx]{2,})\b|часть|глава/i.test(s.slice(i + 1))) return '';
    const head = plain(s.slice(0, i));
    return head.length >= 4 ? head : '';
  }
  // что набрать в поиске сайта: «русское / оригинал», как у кнопки Кинопоиска; иероглифы и прочее — только русское
  function query(ru, orig) {
    const latin = /^[\x20-\u024f\u2018-\u201d]+$/.test(orig || '');
    if (ru && orig && latin && plain(ru) !== plain(orig)) return `${ru} / ${orig}`;
    return ru || orig || '';
  }
  // rows: что в выдаче (сериалы и 3D вызывающий уже убрал); want: { ru, orig, year }.
  // Ответ: { state: 'yes', row } | { state: 'no' } | { state: 'doubt' }. Совпадение: точный год и (русское или оригинал).
  function pick(rows, want) {
    const ru = parts(want.ru), orig = parts(want.orig), head = short(want.orig);
    const hits = rows.map((row) => {
      const names = new Set((row.names || []).flatMap(parts));
      return { row, ru: ru.some((n) => names.has(n)), orig: orig.some((n) => names.has(n)), head: !!head && names.has(head) };
    }).filter((h) => h.ru || h.orig || h.head);
    const same = hits.filter((h) => h.row.year === want.year);
    // короткое название без русского совпадения — только если кандидат один
    let cand = same.filter((h) => h.ru || h.orig);
    if (!cand.length && same.length === 1) cand = same;
    if (hits.some((h) => !h.row.year)) return { state: 'doubt' };
    if (cand.length > 1) cand = cand.filter((h) => h.ru && (h.orig || h.head));   // решает второе название
    if (cand.length === 1) return { state: 'yes', row: cand[0].row };
    return { state: same.length || hits.some((h) => Math.abs(h.row.year - want.year) <= 1) ? 'doubt' : 'no' };
  }
  // kind — подпись вида на карточке, href — куда она ведёт, meta — строки под названием (годы, сезоны)
  const serial = ({ kind, href, meta }) => /сериал|шоу/i.test(kind || '') || /\/s[1-9]\d*e\d+/.test(href || '')
    || /\d+\s*(сезон|сери[яий]|эпизод)|(сезон|серия|эпизод)\s*\d/i.test(meta || '');
  return { plain, parts, query, pick, serial };
})();
