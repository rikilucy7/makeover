//! «Отсечка»: общий грубый фильтр всей базы фильмов (раздел, «Похожие», карта кино, «Моя карта»). Без страницы и без GM:
//! хранилище даёт вызывающий. Подключается текстом перед кодом, который его зовёт.
//!
//! createCut(store), store = { get() -> сохранённое или undefined, set(значение) }. Один экземпляр на всех:
//!   get()      настройка { on, from, to, ban, only, minFrom, minTo, rate } (копия). rate — «оценка IMDb от» или ''. on: false — выключена, так по умолчанию;
//!              годы и минуты — числа или ''; ban — эти страны прочь; only — только эти
//!   set(patch) поменять часть настройки, сохранить и позвать подписчиков
//!   passes(f)  остаётся ли фильм { year, countries: [названия], min }; чего о фильме не знаем, за то не прячем
//!   on(fn) / off(fn)  fn(настройка) после каждой перемены
//!   label()    подпись кнопки «Скрыть лишнее»; когда что-то режется — «Скрыто: 1980+ · без России»
//!
//! filmsCutRule(настройка) -> (year, countries, min) => bool — само правило; функция ни на что снаружи не ссылается,
//! её текст целиком уходит в Worker. filmsCutKey(настройка) — '' когда ничего не режется, иначе отпечаток для кэшей.
//! filmsCutOrder([[страна, сколько]]) — порядок для списка стран: частые первыми, родственные рядом.
  // rate и votes необязательны: без оценки (или при числе голосов меньше 100) фильм не прячется
  const filmsCutRule = (s) => {
    if (!s || !s.on) return () => true;
    const ban = new Set(s.ban), only = new Set(s.only);
    return (year, countries, min, rate, votes) => {
      if (s.rate && rate && votes >= 100 && rate < s.rate) return false;
      if (year && ((s.from && year < s.from) || (s.to && year > s.to))) return false;
      if (min && ((s.minFrom && min < s.minFrom) || (s.minTo && min > s.minTo))) return false;
      if (!countries || !countries.length) return true;
      // совместное производство: прочь, только если запрещены все страны; для only хватает одной
      let banned = ban.size > 0, wanted = only.size === 0;
      for (let i = 0; i < countries.length; i++) {
        if (!ban.has(countries[i])) banned = false;
        if (only.has(countries[i])) wanted = true;
      }
      return !banned && wanted;
    };
  };

  const filmsCutClean = (x) => {
    const o = x && typeof x === 'object' ? x : {};
    const int = (v, a, b) => (Number.isInteger(+v) && +v >= a && +v <= b ? +v : '');
    const names = (v) => (Array.isArray(v) ? [...new Set(v.filter((c) => typeof c === 'string' && c && c.length <= 100))].slice(0, 300) : []);
    // перевёрнутые границы меняем местами
    const pair = (a, b) => (a !== '' && b !== '' && a > b ? [b, a] : [a, b]);
    const [from, to] = pair(int(o.from, 1870, 2200), int(o.to, 1870, 2200)), [minFrom, minTo] = pair(int(o.minFrom, 1, 900), int(o.minTo, 1, 900));
    return { on: o.on === true, from, to, ban: names(o.ban), only: names(o.only), minFrom, minTo, rate: +o.rate >= 1 && +o.rate <= 9 ? Math.round(+o.rate * 10) / 10 : '' };
  };

  const filmsCutKey = (s) => {
    if (!s || !s.on) return '';
    const k = [s.from || '', s.to || '', [...(s.ban || [])].sort(), [...(s.only || [])].sort(), s.minFrom || '', s.minTo || ''];
    if (s.rate) k.push(s.rate);   // только когда задана: прежние отпечатки не меняются
    return k.every((v) => v === '' || (Array.isArray(v) && !v.length)) ? '' : JSON.stringify(k);
  };

  const filmsCutOrder = (list) => {
    const KIN = [['СССР', 'Россия'], ['Германия', 'ФРГ', 'ГДР'], ['Чехословакия', 'Чехия', 'Словакия'], ['Югославия', 'Сербия', 'Хорватия']];
    const groups = new Map();
    for (const item of list) {
      const i = KIN.findIndex((g) => g.includes(item[0])), key = i < 0 ? item[0] : i;
      (groups.get(key) || groups.set(key, []).get(key)).push(item);
    }
    const all = [...groups.values()];
    for (const g of all) g.sort((x, y) => y[1] - x[1]);
    return all.sort((x, y) => y[0][1] - x[0][1]).flat();
  };

  const createCut = (store) => {
    const listeners = new Set();
    let state, rule;
    const read = () => {
      let saved;
      try { saved = store.get(); } catch (e) { saved = null; }
      state = filmsCutClean(saved);
      rule = filmsCutRule(state);
    };
    read();
    const get = () => ({ ...state, ban: [...state.ban], only: [...state.only] });
    const tell = () => { for (const fn of [...listeners]) fn(get()); };

    // родительный падеж для самых частых: «без России»
    const OF = { 'Россия': 'России', 'СССР': 'СССР', 'США': 'США', 'Индия': 'Индии', 'Франция': 'Франции', 'Япония': 'Японии', 'Италия': 'Италии',
      'Германия': 'Германии', 'ФРГ': 'ФРГ', 'ГДР': 'ГДР', 'Великобритания': 'Великобритании', 'Китай': 'Китая', 'Южная Корея': 'Южной Кореи',
      'Испания': 'Испании', 'Канада': 'Канады', 'Турция': 'Турции', 'Гонконг': 'Гонконга' };
    const many = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? ' страны' : ' стран');
    const span = (a, b, unit) => (a && b ? a + '–' + b + unit : a ? a + '+' + unit : b ? 'до ' + b + unit : '');

    return {
      get,
      set(patch) {
        state = filmsCutClean({ ...state, ...patch });
        rule = filmsCutRule(state);
        try { store.set(get()); } catch (e) { console.warn('[отсечка] не сохранилось:', e); }
        tell();
      },
      passes: (f) => rule(f.year, f.countries, f.min, f.rate, f.votes),
      on: (fn) => { listeners.add(fn); },
      off: (fn) => { listeners.delete(fn); },
      label() {
        if (!filmsCutKey(state)) return 'Скрыть лишнее';
        const { ban, only } = state, parts = [span(state.from, state.to, '')];
        if (only.length) parts.push(only.length <= 2 ? 'только ' + only.join(' и ') : 'только ' + only.length + (only.length < 5 ? ' страны' : ' стран'));
        if (ban.length) parts.push(ban.length <= 2 && ban.every((c) => OF[c]) ? 'без ' + ban.map((c) => OF[c]).join(' и ') : 'без ' + many(ban.length));
        parts.push(span(state.minFrom, state.minTo, ' мин'));
        if (state.rate) parts.push('оценка ' + state.rate + '+');
        return 'Скрыто: ' + parts.filter(Boolean).join(' · ');
      },
    };
  };
