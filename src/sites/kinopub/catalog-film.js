//! «Просмотрено» на странице фильма: кнопка первой в столбце под постером и плашка в шапке на плеере (родную шапку с названием
//! Плеер прячет). Плашку рисует CSS по html[data-kpr-watched]. Состояние — из inline-скрипта страницы (PLAYER_PLAYLIST,
//! completed), без запросов; своя отметка из памяти вкладки важнее копии старше неё. Отметка идёт той же очередью,
//! что у карточек. У сериала переключателя нет (снятие стёрло бы серии): только надпись, когда всё досмотрено.
  const LIST_RE = /PLAYER_PLAYLIST\s*=\s*(\[[\s\S]*?\]);\s*window\.PLAYER_START_INDEX/;
  const SEASONS_RE = /PLAYER_SEASONS\s*=\s*(\[[\s\S]*?\]);/;
  const PLAYED = 'kp-player-watched';   // событие Плеера: фильм (или весь сериал) досмотрен; detail — номер на сайте
  let film = null;   // { node: скрипт с данными, id, serial, done, born: когда получены }

  function readFilm(id) {
    for (const node of document.querySelectorAll('#kpr-film-extra script, script:not([src])')) {
      if (!initial && film && film.node === node && film.id === id) return film;   // пока страница грузится, скрипт может быть неполным
      const code = node.textContent;
      const list = LIST_RE.exec(code);
      if (!list) continue;
      const item = /PLAYER_ITEM_ID\s*=\s*["']?(\d+)/.exec(code);
      if (item && item[1] !== id) continue;   // данные другого фильма
      let playlist, seasons = [];
      try {
        playlist = JSON.parse(list[1]);
        const s = SEASONS_RE.exec(code);
        if (s) seasons = JSON.parse(s[1]);
      } catch (e) { continue; }
      if (!Array.isArray(playlist) || !playlist.length) continue;
      if (!Array.isArray(seasons)) seasons = [];
      const serial = [...playlist, ...seasons].some((e) => e && e.season > 0);
      const full = playlist.every((e) => e && Number(e.completed) === 1);
      const done = serial && seasons.length ? seasons.every((s) => s && !!s.allWatched) : full;
      return (film = { node, id, serial, done, born: initial ? docBorn : Date.now() });
    }
    return (film = null);
  }

  function filmInfo() {
    const m = main(), h1 = m && m.querySelector('h1');
    const title = textOf(h1), sub = textOf(m && m.querySelector('.kp-head-orig'));
    const label = m && [...m.querySelectorAll('dt, th, td')].find((x) => /^Год( выхода)?$/.test(textOf(x)));
    const year = /(?:19|20)\d\d/.exec(textOf(label && label.nextElementSibling) || (/\((?:19|20)\d\d\)\s*$/.exec(title) || [''])[0]);
    return { title, sub, year: year ? +year[0] : 0 };
  }

  // отмечен ли фильм сейчас: то же правило, что recall() у карточек
  function filmOn(f) {
    const v = seen.get(f.id);
    if (!v) return f.done;
    if (f.born <= v[1]) return !!v[0];
    if (v[2] && !busy(f.id) && f.done !== !!v[0]) keepSeen(f.id, null);   // свежая страница говорит другое
    return f.done;
  }

  function filmSeen() {
    const id = filmId(), m = main();
    let b = m && m.querySelector('.kpr-wseen');
    const f = m && id && seenOn ? readFilm(id) : null;
    const on = !!f && filmOn(f);
    const root = document.documentElement;
    if (on !== root.hasAttribute('data-kpr-watched')) root.toggleAttribute('data-kpr-watched', on);
    const tag = f && (f.serial ? (on ? 'SPAN' : '') : 'BUTTON');
    if (b && b.tagName !== tag) { b.remove(); b = null; }
    if (!tag) return;
    const stack = m.querySelector('.kp-stack');
    if (!b) {
      const after = m.querySelector('.kp-head-orig') || m.querySelector('h1');
      if (!stack && !after) return;
      b = el(tag.toLowerCase(), 'btn btn-secondary kpr-wseen');
      if (tag === 'BUTTON') {
        b.type = 'button';
        b.addEventListener('click', (e) => { if (e.isTrusted) toggleFilm(); });
      }
      if (stack) stack.prepend(b); else after.after(b);
    } else if (stack && b.parentNode !== stack) stack.prepend(b);   // столбец дошёл позже шапки
    const wait = !!busy(id), state = (on ? '1' : '0') + (wait ? 'w' : '');
    if (b.dataset.state === state) return;
    b.dataset.state = state;
    const text = f.serial ? 'Сериал просмотрен' : on ? 'Просмотрено' : 'Отметить просмотренным';
    b.textContent = '';
    b.appendChild(checkIcon());
    b.appendChild(document.createTextNode(text));
    if (tag !== 'BUTTON') return;
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-busy', String(wait));
    b.title = on ? 'Снять отметку' : '';
  }

  // отметка и «Мои фильмы» вместе; отказ сервера возвращает и то и другое
  function filmRequest(id, on, info) {
    const mine = (v) => { if (R.myFilms) { if (v) R.myFilms.add(id, info); else R.myFilms.remove(id); } };
    mine(on);
    request(id, on, (e) => { if (e && !e.cancelled) mine(!on); });
  }
  function toggleFilm() {
    const id = filmId(), f = id && readFilm(id);
    if (!f || f.serial || busy(id)) return;
    const on = !filmOn(f), info = filmInfo();
    dropToast(id);
    filmRequest(id, on, info);
    if (!on) return;
    goldDust(main().querySelector('.kpr-wseen'));
    undos.set(id, toast((info.title ? '«' + info.title + '»' : 'Фильм') + ' отмечен просмотренным', () => {
      if (busy(id) ? jobs.some((j) => j.id === id && !j.on) : !seen.get(id)?.[0]) return;
      const queued = jobs.find((j) => j.id === id);
      if (!queued) { filmRequest(id, false, info); return; }
      unqueue(id);   // отметка ещё не отправлена: и не отправляем
      if (R.myFilms) R.myFilms.remove(id);
      setSeen(id, false, false);
      lock(id);
    }));
  }

  // Плеер досмотрел до конца: сервер уже принял его запрос
  document.addEventListener(PLAYED, (e) => {
    const id = filmId();
    if (!id || String(e.detail) !== id || busy(id)) return;
    const f = readFilm(id);
    if (!f) return;
    if (R.myFilms && !f.serial) R.myFilms.add(id, filmInfo());
    dropToast(id);
    setSeen(id, true);
    keepSeen(id, true, true);
    filmSeen();
  });
