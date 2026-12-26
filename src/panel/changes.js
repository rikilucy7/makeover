//! «Изменения» скриптов: как рисуется одна версия и список версий. Данные из каталога (catalog.js), на сборке: src/panel/changes.json
const rikiLog = (function () {
  'use strict';
  const PARTS = [['new', 'Добавлено'], ['fix', 'Исправлено'], ['better', 'Улучшено']];
  const day = (d) => (d ? new Date(d + 'T12:00').toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  // что изменилось в одной версии; только текстом
  function notes(el, e) {
    const box = el('div', 'notes');
    for (const [k, label] of PARTS) {
      if (!e[k].length) continue;
      const ul = el('ul'); for (const t of e[k]) ul.append(el('li', '', t)); box.append(el('h4', '', label), ul);
    }
    return box;
  }
  // версии сверху вниз: первая раскрыта, прежние свёрнуты; installed: версия, что стоит здесь
  function list(api, id, log, installed, newer) {
    const box = api.el('div');
    log.forEach((e, i) => {
      const d = api.el('details', 'ver'), s = api.el('summary', '', 'Версия ' + e.v), note = [day(e.d), installed && newer(e.v, installed) ? 'ещё не установлена' : ''].filter(Boolean).join(' · ');
      if (note) s.append(api.el('small', '', note));
      api.folding(d, 'log/' + id + '/' + e.v, !i); d.append(s, notes(api.el, e)); box.append(d);
    });
    return box;
  }
  return { PARTS, day, notes, list };
})();
