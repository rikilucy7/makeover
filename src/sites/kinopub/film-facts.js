//! Страница фильма: строки из базы в родной таблице «Информация» — возраст, первоисточник, «Осторожно», «После титров».
//! Данные — facts.json и after-credits.json (читалка filmdb-plus.js через extras.facts). Строка есть, только когда есть
//! данные; страница их не ждёт. Строки из базы выводятся только текстом.
(function () {
  'use strict';

  const COUNTRIES = [['us', 'США'], ['de', 'Германия'], ['gb', 'Британия'], ['fr', 'Франция'], ['nl', 'Нидерланды'], ['se', 'Швеция'], ['hu', 'Венгрия'], ['jp', 'Япония']];
  const SHOWN = 3;   // сколько стран называть рядом с числом; остальные — в подсказке
  // «0» у стран и «G» у Японии значат «для всех»
  const said = (country, value) => (value === '0' || (country === 'jp' && value === 'G') ? 'для всех' : value);
  let turn = 0;

  function clear() {
    turn++;
    for (const n of D.querySelectorAll('.kpr-fact')) n.remove();
  }

  // возраст: число и тихо страны; когда число российское, его страну не повторяем
  function age(x) {
    const list = COUNTRIES.filter(([c]) => x.ages[c]).map(([c, name]) => name + ' ' + said(c, x.ages[c]));
    if (x.age === null && !list.length) return null;
    const out = [];
    if (x.age !== null) out.push(D.createTextNode(x.age + '+'));
    if (list.length) {
      const note = el('span', x.age === null ? '' : 'kpr-fact-note', list.slice(0, SHOWN).join(', '));
      if (list.length > SHOWN) note.title = list.join(', ');
      out.push(note);
    }
    return out;
  }

  // имя автора ведёт в список его экранизаций в «Базе фильмов»
  function author(name) {
    if (!R.val('filmbase')) return D.createTextNode(name);
    const a = el('a', '', name);
    a.href = baseHash({ author: name, kind: 'all' });
    R.sheets.link(a, a.getAttribute('href'));
    return a;
  }
  function origin(sources) {
    const out = [];
    for (const s of sources) {
      if (out.length) out.push('; ');
      if (s.title) out.push(`${s.kind} «${s.title}»`.trim() + (s.authors.length ? ', ' : ''));
      s.authors.forEach((name, i) => { if (i) out.push(', '); out.push(author(name)); });
    }
    return out;
  }

  // [название строки, узлы] — только то, для чего есть данные
  function rows(shelf, kp, hasAge) {
    const x = shelf.factsOf(kp), out = [];
    if (x) {
      const a = hasAge ? null : age(x);
      if (a) out.push(['Возраст', a]);
      if (x.sources.length) out.push(['Первоисточник', origin(x.sources)]);
      if (x.caution && x.caution.length) out.push(['Осторожно', [x.caution.join(', ')]]);
    }
    if (shelf.hasScene(kp)) out.push(['После титров', ['есть сцена']]);
    return out;
  }

  function put(dl, list) {
    // у сайта каждая строка в своей обёртке
    const wrapped = dl.firstElementChild && dl.firstElementChild.tagName === 'DIV';
    for (const [name, nodes] of list) {
      const dt = el('dt', 'kpr-fact', name), dd = el('dd', 'kpr-fact');
      dd.append(...nodes);
      if (!wrapped) { dl.append(dt, dd); continue; }
      const box = el('div', 'kpr-fact');
      box.append(dt, dd);
      dl.append(box);
    }
  }

  async function page() {
    clear();
    const mine = turn, main = D.querySelector('main#content');
    if (!main || !FILM_PAGE.test(location.pathname)) return;
    const kp = pageKp(main), dl = main.querySelector('dl.kp-dl');
    if (!kp || !dl) return;
    try {
      await calm();
      await idle();
      const shelf = await extras.facts();
      if (mine !== turn || !dl.isConnected) return;
      const hasAge = [...dl.querySelectorAll('dt')].some((dt) => /^\s*возраст/i.test(dt.textContent));
      const list = rows(shelf, kp, hasAge);
      if (!list.length) return;
      style();
      put(dl, list);
    } catch (e) { console.info('[Kinopub: о фильме]', e.message || e); }   // нет сети или базы: таблица остаётся как была
  }

  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', page, { once: true }); else page();
  D.addEventListener('kp-softnav:before', clear);
  D.addEventListener('kp-softnav:load', page);
  R.on('filmbase', page);
})();
