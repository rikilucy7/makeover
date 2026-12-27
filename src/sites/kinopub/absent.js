//! Чего на сайте нет: база шире сайта. Человек сам открыл поиск по фильму из базы (kpx=1 в адресе, см. searchHref) —
//! по этой выдаче и судим, своих запросов не шлём. Не нашёлся: строка над результатами со ссылками, где о нём прочитать,
//! месяц «Моя карта» его не советует, а в базе он с пометкой (noteSite в films.js). Нашёлся — прежний приговор снимается. Сомнение — молчим.
//! Отдельно от прыжка из поиска: тот живёт в мире страницы и без хранилища, а его можно и выключить.
(() => {
  const check = () => {
    for (const n of D.querySelectorAll('.kpr-absent')) n.remove();
    if (location.pathname.replace(/\/+$/, '') !== /*@addr kp.search*/) return;
    const h = new URLSearchParams(location.hash.slice(1));
    const kp = +h.get('kpid'), year = +h.get('kpy'), name = h.get('kpn') || '';
    const page = D.querySelector('main#content .kp-page');
    if (h.get('kpx') !== '1' || !kp || !year || !name || !page) return;
    const cards = [...page.querySelectorAll('.kp-item-row, a.kp-poster')];
    const rows = [];
    for (const card of cards) {
      const c = rikiMyFilms.cardInfo(card);
      if (!c || c.serial !== (h.get('kps') === '1') || /3d/i.test((card.querySelector('.kp-type') || {}).textContent || '')) continue;
      rows.push({ id: c.id, names: [c.title, c.sub], year: c.year, seen: rikiMyFilms.seenOn(card) });
    }
    const found = kpFind.pick(rows, { ru: name, orig: h.get('kpo') || name, year });
    if (found.state === 'yes') { noteSite(kp, true, found.row.id, found.row.seen); return; }
    // не вышло по «русское / оригинал»: одна попытка по русскому названию (метка kpr, чтобы не по кругу)
    const asked = new URLSearchParams(location.search).get('query');
    if (!h.has('kpr') && asked !== name) {
      h.set('kpr', '1');
      location.replace(/*@addr kp.search*/ + '?' + new URLSearchParams({ query: name }) + '#' + h);
      return;
    }
    // выдача в несколько страниц: фильм может быть дальше
    if (found.state === 'doubt' || page.querySelector('.pagination')) return;
    noteSite(kp, false);
    const line = el('div', 'kpr-absent alert alert-warning', `${name} (${year}) на Kinopub не нашёлся.${cards.length ? ' Ниже просто похожие по словам результаты.' : ''}`);
    const out = (text, href) => { const a = newTab(el('a', 'alert-link', text)); a.href = href; return a; };
    line.append(' Что это за фильм: ', out('Кинопоиск', kpPage(kp)), ', ',
      out('IMDb', /*@addr ext.imdbFind*/ + encodeURIComponent(`${h.get('kpo') || name} ${year}`)), '.');
    line.setAttribute('role', 'status');
    page.prepend(line);
  };
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', check, { once: true }); else check();
  D.addEventListener('kp-softnav:load', check);
})();
