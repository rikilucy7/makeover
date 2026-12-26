//! «Изменения» скриптов: чтение списка из каталога и как рисуется одна версия и список. Нужен Панели и листу «Что нового» на Kinopub.
//! Данные на сборке: src/panel/changes.json
const rikiLog = (function () {
  'use strict';
  const PARTS = [['new', 'Добавлено'], ['fix', 'Исправлено'], ['better', 'Улучшено']];
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, n) : '');
  const VER = /^\d{1,6}(\.\d{1,6}){0,4}$/;
  // история из каталога: данные недоверенные, берём только текст и с пределами
  function read(a) {
    const out = [];
    for (const x of Array.isArray(a) ? a.slice(0, 40) : []) {
      if (!isObj(x) || !VER.test(str(x.v, 40))) continue;
      const e = { v: str(x.v, 40), d: /^\d{4}-\d\d-\d\d$/.test(x.d) ? x.d : '' };
      for (const [k] of PARTS) e[k] = (Array.isArray(x[k]) ? x[k].slice(0, 30) : []).map((t) => str(t, 400)).filter(Boolean);
      out.push(e);
    }
    return out;
  }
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
  return { PARTS, isObj, str, VER, read, day, notes, list };
})();
