//! Вкладка «Что умеют» у «Панели». data = src/panel/features.json, в каждую запись сборщик добавил название скрипта (name).
//! Пункт: t = что умеет, k = клавиши, set = 'скрипт/настройка', off = по умолчанию выключено.
function rikiFeatures(data) {
  'use strict';
  const count = (s) => s.groups.reduce((n, g) => n + g.items.length, 0);
  // строка пункта: ведёт к настройке, только если скрипт установлен и такая настройка у него есть
  function line(api, s, it) {
    const { el, btn } = api, r = el('div', 'ft');
    r.append(it.set && api.has(s.id) && api.setting(it.set) ? btn('ftl', it.t, () => api.goTo(it.set)) : el('span', '', it.t));
    if (it.off) r.append(el('small', 'defoff', 'выключено'));
    if (it.k) r.append(el('kbd', 'key', it.k));
    return r;
  }
  function draw(api) {
    const { el, btn, sect, head } = api, cards = [];
    const h = head('', 'Что умеют', 'Всё, что делают скрипты. Подчёркнутый пункт открывает свою настройку.');
    const all = btn('b', '', () => { const v = cards.some((d) => !d.open); for (const d of cards) d.open = v; label(); });
    all.id = 'riki-unfold'; h.append(all);
    const label = () => { all.textContent = cards.every((d) => d.open) ? 'Свернуть всё' : 'Развернуть всё'; };
    for (const s of data) {
      const here = api.has(s.id), c = sect(s.name, '', { id: 'f-' + s.id, fold: true, wide: true, note: here ? String(count(s)) : 'не установлен' }), d = c.parentElement;
      d.classList.add('feat'); if (!here) d.classList.add('absent');
      cards.push(d); d.addEventListener('toggle', label);
      for (const g of s.groups) { const box = el('div', 'fg'); box.append(el('h4', '', g.title)); for (const it of g.items) box.append(line(api, s, it)); c.append(box); }
    }
    label();
  }
  function search(api, fits) {
    const out = [];
    for (const s of data) for (const g of s.groups) {
      const rows = g.items.filter((it) => fits(s.name + ' ' + g.title + ' ' + it.t + ' ' + it.k));
      if (rows.length) out.push({ crumb: 'Что умеют › ' + s.name + ' › ' + g.title, go: () => api.open('features', 'f-' + s.id), rows, make: (it) => line(api, s, it) });
    }
    return out;
  }
  return { id: 'features', title: 'Что умеют', icon: 'M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1', draw, search };
}
