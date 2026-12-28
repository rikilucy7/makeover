//! окно «Отсечки» в шапке раздела (часть base.js). Строится один раз и только обновляется: фокус не пропадает
  function cutPanel() {
    const FIRST = 1920, LAST = year(), TOP = 14;
    const wrap = el('div', 'kpr-cut'), open_ = button('kpr-pill kpr-cut-button', '', () => (panel.hidden ? show() : hide()));
    const panel = el('div', 'kpr-cut-panel');
    panel.hidden = true;
    panel.setAttribute('role', 'group');
    panel.setAttribute('aria-label', 'Скрыть лишнее');
    let mode = !cut.get().ban.length && cut.get().only.length ? 'only' : 'ban', countries = [], asked_ = 0;
    // любая правка настроек включает отсечку: выключатель — отдельно
    const change = (patch) => cut.set({ on: true, ...patch });
    const row = (cls, ...nodes) => { const r = el('div', cls); r.append(...nodes); return r; };

    const power = el('input', 'form-check-input');
    power.type = 'checkbox';
    power.addEventListener('change', (e) => { if (e.isTrusted) cut.set({ on: power.checked }); });
    const powerLabel = el('label', 'form-check form-switch kpr-cut-power');
    powerLabel.append(power, el('span', '', 'Скрывать лишнее'));
    const scope = el('p', 'kpr-cut-scope', 'Действует везде: в базе, «Похожих» и на карте. Совместный фильм прячется, только если убраны все его страны, а в «Только эти» хватает одной.');

    // годы: два ползунка на одной дорожке; край — «без границы»
    const range = (label) => {
      const i = el('input', 'kpr-cut-range');
      i.type = 'range'; i.min = FIRST; i.max = LAST; i.step = 1;
      i.setAttribute('aria-label', label);
      return i;
    };
    const low = range('Год от'), high = range('Год до'), years = el('span', 'kpr-cut-years');
    const span = () => ({ from: +low.value > FIRST ? +low.value : '', to: +high.value < LAST ? +high.value : '' });
    const yearText = () => {
      const s = span();
      years.textContent = s.from && s.to ? `${s.from} – ${s.to}` : s.from ? `с ${s.from}` : s.to ? `до ${s.to}` : 'любые';
    };
    for (const [i, other, above] of [[low, high, false], [high, low, true]]) {
      i.addEventListener('input', () => {
        if (above ? +i.value < +other.value : +i.value > +other.value) i.value = other.value;
        yearText();
        count({ ...cut.get(), ...span() });
      });
      i.addEventListener('change', (e) => { if (e.isTrusted) change(span()); });
    }
    const quick = [1980, 1990, 2000, 2010].map((y) => {
      const b = button('kpr-pill', y + '+', () => change({ from: y, to: '' }));
      b.dataset.from = y;
      return b;
    });

    const modes = [['ban', 'Без этих'], ['only', 'Только эти']].map(([id, text]) => {
      const b = button('kpr-pill', text, () => { mode = id; sync(); });
      b.dataset.mode = id;
      return b;
    });
    const picked = el('div', 'kpr-cut-picked'), list = el('div', 'kpr-cut-countries'), find = el('input', 'form-control form-control-sm');
    find.type = 'search';
    find.placeholder = 'Другая страна';
    find.autocomplete = 'off';
    find.setAttribute('aria-label', 'Поиск страны');
    find.addEventListener('input', () => fill());
    function toggle(name) {
      const s = cut.get(), other = mode === 'ban' ? 'only' : 'ban';
      const on = s[mode].includes(name);
      change({ [mode]: on ? s[mode].filter((c) => c !== name) : [...s[mode], name], [other]: s[other].filter((c) => c !== name) });
    }
    // страны: самые частые плашками, остальные — поиском; кнопки живут, пока не поменялся набор
    let drawnList = '';
    function fill() {
      const s = cut.get(), q = norm(find.value);
      const names = q ? countries.filter((c) => norm(c[0]).includes(q)).slice(0, 20) : filmsCutOrder([...countries].sort((x, y) => y[1] - x[1]).slice(0, TOP));
      const key = names.map((c) => c[0]).join('|');
      if (key !== drawnList) {
        drawnList = key;
        list.replaceChildren(...names.map(([name, n]) => {
          const b = button('kpr-pill', `${name} · ${num(n)}`, () => toggle(name));
          b.dataset.country = name;
          return b;
        }));
        if (!names.length && countries.length) list.append(el('span', 'kpr-cut-hint', 'Нет такой страны'));
      }
      for (const b of list.querySelectorAll('button')) {
        const yes = s[mode].includes(b.dataset.country);
        b.classList.toggle('active', yes);
        b.setAttribute('aria-pressed', yes);
      }
    }
    // выбранное в обоих списках видно всегда: спрятанного выбора нет
    function chosenList() {
      const s = cut.get();
      picked.replaceChildren(...[['ban', 'Без'], ['only', 'Только']].flatMap(([id, text]) => (!s[id].length ? [] : [
        el('span', 'kpr-base-label', text),
        ...s[id].map((c) => {
          const b = button('kpr-pill active', [c, ' ', PILL_X()], () => change({ [id]: cut.get()[id].filter((x) => x !== c) }));
          b.setAttribute('aria-label', 'Убрать: ' + c);
          return b;
        })])));
    }

    const mins = ['от', 'до'].map((label) => {
      const i = el('input', 'form-control form-control-sm kpr-cut-mins');
      i.type = 'number'; i.min = 1; i.max = 900; i.placeholder = label;
      i.setAttribute('aria-label', 'Длительность ' + label + ', минут');
      i.addEventListener('change', (e) => { if (e.isTrusted) change({ minFrom: mins[0].value, minTo: mins[1].value }); });
      return i;
    });

    // оценка IMDb: строка есть, только когда оценки включены; иначе — ссылка, где включить
    const stars = el('input', 'kpr-cut-range kpr-cut-rate'), starsText = el('span', 'kpr-cut-years');
    stars.type = 'range'; stars.min = 0; stars.max = 9; stars.step = 0.5;
    stars.setAttribute('aria-label', 'Оценка IMDb от');
    const starsShow = () => { starsText.textContent = +stars.value ? 'от ' + +stars.value : 'любая'; };
    stars.addEventListener('input', () => { starsShow(); count({ ...cut.get(), rate: +stars.value }); });
    stars.addEventListener('change', (e) => { if (e.isTrusted) change({ rate: +stars.value || '' }); });
    const starsQuick = [5, 6, 7].map((n) => {
      const b = button('kpr-pill', n + '+', () => change({ rate: cut.get().rate === n ? '' : n }));
      b.dataset.rate = n;
      return b;
    });
    const rated = el('div', 'kpr-cut-rated');
    rated.append(row('kpr-cut-line', el('span', 'kpr-base-label', 'Оценка'), starsText, ...starsQuick), row('kpr-cut-slider', stars), el('span', 'kpr-cut-hint', 'Фильмы без оценки остаются.'));
    const offer = link('kpr-cut-offer', 'Включить оценки', ideas.to('gems'));
    offer.addEventListener('click', () => hide());
    const unrated = row('kpr-cut-line', el('span', 'kpr-base-label', 'Оценка'), offer);

    const result = el('span', 'kpr-cut-result');
    result.setAttribute('role', 'status');
    async function count(state) {
      const turn = ++asked_;
      const r = await ask('cutInfo', state).catch(() => null);
      if (turn !== asked_ || panel.hidden) return;
      if (!r) { result.textContent = 'База не загрузилась'; return; }
      const first = !countries.length;
      countries = r.countries.sort((x, y) => y[1] - x[1]);
      if (first) fill();
      result.textContent = `${cut.get().on ? 'Останется' : 'Осталось бы'} ${num(r.left)} из ${num(r.total)}`;
    }
    const reset = button('btn btn-secondary btn-sm', 'Сбросить', () => cut.set({ from: '', to: '', ban: [], only: [], minFrom: '', minTo: '', rate: '' }));

    const track = row('kpr-cut-slider', low, high);
    panel.append(
      powerLabel, scope,
      row('kpr-cut-line', el('span', 'kpr-base-label', 'Годы'), years), track, row('kpr-cut-line', ...quick),
      row('kpr-cut-line', el('span', 'kpr-base-label', 'Страны'), ...modes), picked, find, list,
      row('kpr-cut-line', el('span', 'kpr-base-label', 'Минуты'), ...mins),
      rated, unrated,
      row('kpr-cut-line kpr-cut-foot', result, reset));

    function sync() {
      const s = cut.get();
      open_.replaceChildren(el('span', '', cut.label()), el('small', '', 'действует везде'));
      // ненайденное на сайте настройкой человека не считается
      open_.classList.toggle('active', !!cutKey());
      if (panel.hidden) return;
      power.checked = s.on;
      low.value = s.from || FIRST;
      high.value = s.to || LAST;
      yearText();
      for (const b of quick) b.classList.toggle('active', s.from === +b.dataset.from && !s.to);
      for (const b of modes) { const yes = b.dataset.mode === mode; b.classList.toggle('active', yes); b.setAttribute('aria-pressed', yes); }
      mins[0].value = s.minFrom;
      mins[1].value = s.minTo;
      rated.hidden = !extras.rated;
      unrated.hidden = extras.rated;
      stars.value = s.rate || 0;
      starsShow();
      for (const b of starsQuick) { const yes = s.rate === +b.dataset.rate; b.classList.toggle('active', yes); b.setAttribute('aria-pressed', yes); }
      chosenList();
      fill();
      count(s);
    }
    function show() {
      panel.hidden = false;
      open_.setAttribute('aria-expanded', 'true');
      result.textContent = 'Считаю…';
      sync();
    }
    function hide() {
      if (panel.hidden) return false;
      panel.hidden = true;
      open_.setAttribute('aria-expanded', 'false');
      return true;
    }
    open_.setAttribute('aria-expanded', 'false');
    wrap.append(open_, panel);
    sync();
    return { node: wrap, button: open_, sync, shut: hide };
  }
