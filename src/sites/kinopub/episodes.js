//! Страница сериала: график оценок серий и английские названия там, где сайт показывает серию без названия. Данные —
//! TVmaze (episodes-NN.json, читалка filmdb-plus.js через extras.episodes), модель — shared/kp-episodes.js.
//! Карточка серии сайта: .kp-episode > a.kp-episode-meta[href$="/s1e2"] > .kp-episode-title (у безымянных его нет) и .kp-episode-sub.
(function () {
  'use strict';

  const BARE = /^(?:(?:серия|эпизод|episode)\s*\d+|\d+\s*(?:серия|эпизод))$/i;
  let turn = 0, watch = null, follow = null;   // follow: отметить серию, которая идёт сейчас

  function clear() {
    turn++;
    if (watch) watch.disconnect();
    watch = null;
    follow = null;
    for (const n of D.querySelectorAll('.kpr-eps')) n.remove();
  }

  function serialData(id) {
    for (const node of D.querySelectorAll('#kpr-film-extra script, script:not([src])')) {
      const x = kpSerial(node.textContent);
      if (x && (!x.item || x.item === id)) return x;
    }
    return null;
  }

  // номер серии в адресе: сайт открывает серию по нему, а Плеер меняет его при переходе к следующей
  function numberIn(path) {
    const at = /\/s(\d+)e(\d+)$/.exec(path || '');
    return at && { season: +at[1], n: +at[2] };
  }
  const same = (a, b) => !!a && !!b && a.season === b.season && a.n === b.n;

  const mark = (rating) => (rating ? (rating / 10).toFixed(1).replace('.', ',') : 'без оценки');
  const caption = (e) => ['С' + e.season + ' · Е' + e.n, e.name, mark(e.rating)].filter(Boolean).join(' · ');

  // одна подсказка на график; она же у клавиатуры. Стрелки ходят по столбикам: в порядке Tab стоит один
  function hover(box, bars) {
    const tip = el('div', 'kpr-eps-tip');
    tip.hidden = true;
    tip.setAttribute('aria-hidden', 'true');
    box.append(tip);
    const show = (e) => {
      const bar = e.target.closest('.kpr-eps-bar');
      if (!bar) return;
      tip.textContent = bar.getAttribute('aria-label');
      tip.hidden = false;
      const at = bar.getBoundingClientRect(), own = box.getBoundingClientRect(), half = tip.offsetWidth / 2;
      tip.style.left = Math.min(own.width - half, Math.max(half, at.left + at.width / 2 - own.left)) + 'px';
      tip.style.top = at.top - own.top + 'px';
    };
    const hide = () => { tip.hidden = true; };
    box.addEventListener('pointerover', show);
    box.addEventListener('focusin', show);
    box.addEventListener('pointerleave', hide);
    box.addEventListener('focusout', hide);
    box.addEventListener('keydown', (e) => {
      const i = bars.indexOf(e.target), to = { ArrowLeft: i - 1, ArrowRight: i + 1, Home: 0, End: bars.length - 1 }[e.key];
      if (i < 0 || to === undefined || !bars[to]) return;
      e.preventDefault();
      bars[i].tabIndex = -1;
      bars[to].tabIndex = 0;
      bars[to].focus();
    });
  }

  function chart(model, show, item) {
    const box = el('section', 'kpr-eps');
    const head = el('div', 'kpr-eps-head'), source = el('a', 'kpr-eps-source', 'TVmaze');
    source.href = 'https://www.tvmaze.com/shows/' + show;
    source.target = '_blank';
    source.rel = 'noopener noreferrer';
    head.append(el('h2', 'kpr-eps-title', 'Оценки серий'), source);
    const n = model.seasons.length;
    const summary = el('p', 'visually-hidden', `Оценки серий по TVmaze от 0 до 10: ${model.total} ${plural(model.total, 'серия', 'серии', 'серий')}, `
      + `${n} ${plural(n, 'сезон', 'сезона', 'сезонов')}. Лучшая: ${caption(model.best)}.`);
    const scroll = el('div', 'kpr-eps-scroll'), plot = el('div', 'kpr-eps-plot'), bars = [], known = [];   // known: { bar, e } серий, чей номер сходится с сайтом
    for (const s of model.seasons) {
      const group = el('div', 'kpr-eps-season'), row = el('div', 'kpr-eps-bars');
      group.style.flexBasis = s.eps.length * 16 + 'px';   // 14px столбик и зазор; тесно — сжимаются все
      for (const e of s.eps) {
        const link = s.match && item;
        const bar = el(link ? 'a' : 'span', 'kpr-eps-bar' + (e === model.best ? ' is-best' : '') + (e.rating ? '' : ' is-empty'));
        if (link) bar.href = /*@addr kp.view*/ + item + '/s' + s.season + 'e' + e.n;
        else bar.setAttribute('role', 'img');
        bar.setAttribute('aria-label', caption(e));
        bar.tabIndex = bars.length ? -1 : 0;
        const fill = el('i', '');
        fill.style.height = e.rating + '%';
        fill.style.setProperty('--tone', Math.min(75, Math.max(18, (e.rating - 60) * 2 + 18)) + '%');   // от 6,0 до 8,9: слабые серии бледнее
        bar.append(fill);
        bars.push(bar);
        if (s.match) known.push({ bar, e });
        row.append(bar);
      }
      const label = el('span', 'kpr-eps-label', n === 1 ? 'Сезон ' + s.season : (s.eps.length < 3 ? '' : 'С') + s.season);
      group.append(row, label);
      plot.append(group);
    }
    scroll.append(plot);
    const notes = el('p', 'kpr-eps-notes'), now = el('span', 'kpr-eps-now');
    notes.append(now, el('span', 'kpr-eps-best', 'Лучшая серия: ' + caption(model.best)));
    box.append(head, summary, scroll, notes);
    hover(box, bars);
    const point = () => {
      const at = numberIn(location.pathname), here = known.find((x) => same(x.e, at));
      for (const { bar } of known) { bar.classList.remove('is-now'); bar.removeAttribute('aria-current'); }
      now.hidden = !here;
      if (!here) return;
      now.textContent = 'Сейчас: ' + caption(here.e);
      here.bar.classList.add('is-now');
      here.bar.setAttribute('aria-current', 'true');
      const a = here.bar.getBoundingClientRect(), b = scroll.getBoundingClientRect();
      if (a.left < b.left || a.right > b.right) scroll.scrollLeft += a.left - b.left - b.width / 2;   // длинный сериал: показать место, страницу не двигать
    };
    return { box, point };
  }

  // рамка на карточке: сайт ставит её при загрузке, а серию в плеере могли сменить
  function pointCard(list) {
    const at = numberIn(location.pathname);
    if (!at) return;
    for (const meta of list.querySelectorAll('.kp-episode a.kp-episode-meta')) {
      meta.closest('.kp-episode').classList.toggle('is-active', same(numberIn(meta.getAttribute('href')), at));
    }
  }

  // своё название сайта не трогаем: только пустое место и «Серия N» (номер и так написан на картинке)
  function nameCards(root, model) {
    for (const meta of root.querySelectorAll('.kp-episode a.kp-episode-meta')) {
      const title = meta.querySelector('.kp-episode-title');
      if (title && !BARE.test(title.textContent.trim())) continue;
      const at = numberIn(meta.getAttribute('href')), season = at && model.seasons.find((x) => x.season === at.season);
      const episode = season && season.match && season.eps.find((x) => x.n === at.n);
      if (!episode || !episode.name) continue;
      if (title) title.textContent = episode.name; else meta.prepend(el('span', 'kp-episode-title', episode.name));
    }
  }

  async function page() {
    clear();
    const mine = turn, main = D.querySelector('main#content'), found = FILM_PAGE.exec(location.pathname);
    if (!main || !found) return;
    const kp = pageKp(main), data = serialData(found[1]);
    const serial = (data && data.seasons.some((s) => s && +s.season > 0)) || !!main.querySelector('.kp-seasons, .kp-episode');
    if (!serial) return;
    const card = main.querySelector('.kp-episode');
    const list = card && (card.closest('.kp-strip, .kp-episode-grid') || card.parentElement);
    if (list) follow = () => pointCard(list);
    if (!kp) return;
    try {
      await calm();
      await idle();
      const show = await extras.episodes(kp);
      if (!show || mine !== turn || !main.isConnected) return;
      const day = new Date(), today = day.getFullYear() * 10000 + (day.getMonth() + 1) * 100 + day.getDate();
      const model = episodeModel(show.seasons, data && data.seasons, today);
      const after = list || main.querySelector('.kp-seasons') || main.querySelector('dl.kp-dl');
      if (list) {
        nameCards(list, model);
        watch = new MutationObserver(() => nameCards(list, model));
        watch.observe(list, { childList: true, subtree: true });
      }
      if (!model.chart || !after) return;
      style();
      const { box, point } = chart(model, show.id, found[1]);
      after.after(box);
      point();
      follow = () => { if (list) pointCard(list); point(); };
    } catch (e) { console.info('[Kinopub: серии]', e.message || e); }   // нет сети: страница остаётся как была
  }

  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', page, { once: true }); else page();
  D.addEventListener('kp-softnav:before', clear);
  D.addEventListener('kp-softnav:load', page);
  // события Плеера: пошла серия (адрес к этому времени уже новый)
  for (const name of ['source', 'started']) window.addEventListener('uniplayer:' + name, () => { if (follow) follow(); });
})();
