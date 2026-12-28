//! «Идеи» базы фильмов: дополнения plus.json и feel.json в расчёте filmdb.js, «Как этот, но…», «Смешать два фильма»,
//! «Дикая смесь», «Спрятанное золото», «О базе». Всё выполняется там же, где расчёт (Worker или страница).
//! Подключать после filmdb.js и filmdb-plus.js. Обе функции ни на что снаружи не ссылаются: их текст целиком уходит в Worker.
//! rikiIdeasRead разбирает тексты дополнений читалкой rikiFilmPlus; rikiFilmIdeas даёт расчёту filmdb.js его зацепки:
//! merge (темы до подсчёта весов), tile (кому плитка на стене), card (что дописать в карточку), hook (новые вопросы).
//! Без дополнений (extra пустой) раздел считает как раньше, а новые вопросы работают по жанрам и темам «приблизительно».
  // extra: тексты дополнений той же сборки, что films.json; чего нет или что не подошло — просто не берётся
  const rikiIdeasRead = async (lib, plusText, feelText, made, films, linksText, placesText, factsText) => {
    const out = { plus: null, feel: null, places: null, links: null, facts: null, plusMade: '' };
    const texts = { 'plus.json': plusText || '', 'feel.json': feelText || '', 'links.json': linksText || '', 'places.json': placesText || '', 'facts.json': factsText || '' };
    const plus = lib({
      store: { get: async (k) => (texts[k] ? { data: texts[k], made, checked: Date.now() } : undefined), set: async () => {} },
      xhr: () => { throw new Error('без сети'); },
    });
    // связям Википедии и местам съёмок темы не нужны
    if (linksText && (await plus.loadLinks(made))) out.links = films.map((kp) => [kp, plus.linked(kp)]).filter((x) => x[1].length);
    if (placesText && (await plus.loadPlaces(made))) {
      const spots = new Map();
      for (const kp of films) { const list = plus.places(kp); if (list.length) spots.set(kp, list.map((p) => [p.country, p.name])); }
      out.places = spots.size ? spots : null;
    }
    // фильм -> [возраст числом | null, пометки | null, авторы первоисточника]
    if (factsText && (await plus.loadFacts(made))) {
      out.facts = new Map();
      for (const kp of films) {
        const x = plus.factsOf(kp);
        if (x) out.facts.set(kp, [x.age, x.caution, x.sources.flatMap((s) => s.authors)]);
      }
    }
    if (!plusText || !(await plus.load(made))) { plus.release(); return out; }
    if (feelText) await plus.loadFeel(made);
    const rows = [], feels = new Map();
    for (const kp of films) {
      const x = plus.of(kp);
      if (!x) continue;
      rows.push([kp, x.topics]);
      if (x.feel.length) feels.set(kp, x.feel);
    }
    out.plus = rows;
    out.feel = feels.size ? feels : null;
    out.plusMade = plus.made;
    plus.release();
    return out;
  };

  const rikiFilmIdeas = (extra) => {
/*@include kp-find.js*/
    const EXTRA = extra || { plus: null, feel: null, places: null, links: null, facts: null, plusMade: '' };
    const links = new Map(EXTRA.links || []);
    // как сильно тема вида говорит о сходстве; ниже 0.5 причиной не бывает
    const KIND_WEIGHT = { 'тема': 1, 'поджанр': 1, 'место': 0.4, 'время': 0.2, 'по мотивам': 0.2, 'настроение': 0.3, 'особенность': 0.2,
      'студия': 0, 'праздник': 0.5, 'признание': 0, 'персонаж': 0.8, 'исторический человек': 0.8 };
    // новые темы: общие слова и пустые ярлыки причиной не бывают
    const WEAK = ['сильная героиня', 'вдовы и вдовцы', 'погони', 'путешествие по дороге', 'секс и эротика', 'преследование', 'пляжи', 'пригороды и соседи',
      'загородный дом и особняк', 'ночная жизнь и большой город', 'спасение мира', 'наследство', 'письма и дневники', 'в офисе и магазине', 'спорт',
      'вторжение в дом', 'несчастные случаи и аварии', 'личность и двойники', 'армия и солдаты'];
    const POWER = [0, 0.5, 1, 1.2];
    const GRIM = ['инцест', 'секс и эротика', 'насилие в семье', 'стриптиз', 'девственность'];
    let kinds = new Map();   // тема -> вид из plus
    const added = new Set(); // темы, которых не было в основной базе
    const mute = new Set();  // из них те, что не о содержании (вес 0): в «Похожих» не участвуют вовсе
    const TRIVIA = ['сцена после титров', 'режиссёр-женщина', 'большой актёрский ансамбль', 'снимали много лет', 'перемонтировано против воли режиссёра'];
    const orig = new Map();  // темы фильма до дополнения: по ним отбирают «Похожие»
    const strong = new Map();   // фильм -> Map(тема -> сила связи 1–3)
    const power = (kp, i) => { const m = strong.get(kp); return (m && m.get(i)) || 2; };   // дополнения про эту связь молчат: считаем обычной
    let near = () => 0, reason = () => [], rank = () => ({ add: 0, low: 0 });

    // ------------------------------------------------------------ темы plus в основную базу
    function merge(more, by) {
      if (!EXTRA.plus) return;
      const at = new Map(more.tags.map((t, i) => [t, i]));
      const id = (name, kind) => {
        let i = at.get(name);
        if (i === undefined) {
          const w = TRIVIA.includes(name) ? 0 : WEAK.includes(name) ? 0.2 : KIND_WEIGHT[kind] ?? 0.2;
          i = more.tags.push(name) - 1;
          if (!w) mute.add(i);
          more.weights.push(w);
          more.why.push(w >= 0.5 ? 'тоже: ' + name : name);
          at.set(name, i);
          added.add(name);
        }
        return i;
      };
      for (const [kp, topics] of EXTRA.plus) {
        for (const t of topics) kinds.set(t.name, t.kind);
        if (!topics.length) continue;
        let x = by.get(kp);
        if (!x) by.set(kp, (x = [[], [], [], [], [], 0, 0, 0]));
        orig.set(kp, x[0]);
        const set = new Set(x[0]);
        const own = new Map();
        for (const t of topics) { const i = id(t.name, t.kind); set.add(i); own.set(i, t.power || 2); }
        strong.set(kp, own);
        x[0] = [...set];
      }
    }

    // ------------------------------------------------------------ ощущения: вес тега в осях
    // [мрачнее, смешнее, страннее, темп (+ быстрее), добрее, напряжённее]
    const AXES = {
      'мрачный': [1, 0, 0, 0, -0.5, 0], 'жестокий': [0.7, 0, 0, 0, -0.5, 0.2], 'зловещий': [0.8, 0, 0.2, 0, -0.4, 0.4], 'грустный': [0.5, -0.2, 0, -0.2, 0, 0],
      'циничный': [0.4, 0.1, 0, 0, -0.4, 0], 'кровавый': [0.5, 0, 0, 0.2, -0.4, 0.2], 'тревожный и жуткий': [0.7, 0, 0.2, 0, -0.3, 0.8], 'паранойя': [0.4, 0, 0.3, 0, 0, 0.6],
      'клаустрофобный': [0.3, 0, 0, 0, -0.1, 0.6], 'страшный': [0.6, 0, 0, 0, -0.3, 0.8], 'меланхолия и одиночество': [0.4, -0.2, 0, -0.4, 0, -0.1],
      'очень смешной': [-0.3, 1, 0, 0, 0.1, 0], 'дурацкий и весёлый': [-0.3, 0.9, 0.1, 0.1, 0.1, 0], 'остроумный и ироничный': [0, 0.6, 0, 0, 0, 0],
      'абсурдный': [0, 0.5, 0.8, 0, 0, 0], 'чёрный юмор': [0.3, 0.6, 0.1, 0, -0.1, 0], 'грубый юмор': [0, 0.6, 0, 0, 0, 0], 'сатирический': [0.1, 0.4, 0.1, 0, 0, 0],
      'странный': [0, 0, 1, 0, 0, 0], 'сюрреалистичный': [0, 0, 1, -0.1, 0, 0], 'психоделичный': [0, 0, 0.9, 0, 0, 0], 'взрыв мозга': [0.1, 0, 0.7, 0, 0, 0.3],
      'оригинальный': [0, 0, 0.3, 0, 0, 0], 'мечтательный': [0, 0, 0.3, -0.2, 0.1, -0.2],
      'динамичный': [0, 0, 0, 1, 0, 0.3], 'захватывающий': [0, 0, 0, 0.6, 0, 0.6], 'эпический': [0, 0, 0, 0.3, 0, 0.1],
      'медленный': [0, 0, 0, -1, 0, -0.3], 'созерцательный': [0, -0.1, 0.1, -0.8, 0, -0.3], 'всё на разговорах': [0, 0, 0, -0.5, 0, -0.1], 'реалистичный': [0, 0, -0.2, -0.1, 0, 0],
      'добрый и тёплый': [-0.6, 0.1, 0, 0, 1, -0.2], 'после него хорошо': [-0.5, 0.2, 0, 0, 0.8, -0.1], 'трогательный': [0, 0, 0, -0.1, 0.5, 0], 'вдохновляющий': [-0.2, 0, 0, 0, 0.5, 0.1],
      'смотреть всей семьёй': [-0.6, 0.2, 0, 0.1, 0.7, -0.2], 'хорошая концовка': [-0.2, 0, 0, 0, 0.2, 0],
      'напряжённый': [0.2, -0.1, 0, 0.3, -0.1, 1],
    };
    // то же по жанрам и темам, когда ощущений у фильма нет
    const GUESS = {
      'комедия': [-0.2, 0.65, 0, 0.1, 0.2, 0], 'ужасы': [0.6, 0, 0.1, 0.1, -0.3, 0.7], 'триллер': [0.35, -0.1, 0, 0.2, -0.2, 0.65], 'боевик': [0.2, 0, 0, 0.75, -0.1, 0.35],
      'приключения': [-0.1, 0.1, 0, 0.45, 0.2, 0.1], 'драма': [0.15, -0.1, 0, -0.3, 0, 0], 'мелодрама': [-0.1, 0, 0, -0.2, 0.35, -0.1], 'семейный': [-0.4, 0.2, 0, 0.1, 0.7, -0.1],
      'мультфильм': [-0.2, 0.3, 0.1, 0.2, 0.3, 0], 'фэнтези': [0, 0, 0.25, 0.1, 0.1, 0], 'фантастика': [0.1, 0, 0.2, 0.2, 0, 0.1], 'нуар': [0.6, 0, 0, -0.1, -0.3, 0.3],
      'военный': [0.5, -0.2, 0, 0.2, -0.2, 0.4], 'криминал': [0.35, 0, 0, 0.2, -0.3, 0.3], 'детектив': [0.2, 0, 0, 0, -0.1, 0.4], 'катастрофа': [0.3, -0.1, 0, 0.5, -0.1, 0.6],
      'документальный': [0, -0.1, 0, -0.3, 0, -0.2], 'музыка и мюзикл': [-0.2, 0.2, 0.1, 0.1, 0.3, -0.1],
      // темы и настроения plus
      'смерть и горе': [0.4, -0.1, 0, -0.1, 0, 0], 'самоубийство': [0.5, -0.1, 0, -0.1, -0.1, 0], 'серийные убийцы': [0.6, 0, 0, 0, -0.3, 0.4], 'убийство': [0.2, 0, 0, 0, -0.1, 0.2],
      'сны и галлюцинации': [0, 0, 0.5, -0.1, 0, 0.1], 'артхаус и эксперимент': [0, 0, 0.45, -0.45, 0, -0.1], 'абсурд и сюрреализм': [0, 0.2, 0.75, 0, 0, 0],
      'черная комедия': [0.4, 0.5, 0.15, 0, -0.2, 0], 'пародия': [-0.2, 0.6, 0.2, 0.2, 0, 0], 'слэшер': [0.5, 0, 0, 0.2, -0.4, 0.6], 'психологический триллер': [0.3, 0, 0.2, -0.1, -0.2, 0.6],
      'петля времени': [0, 0, 0.5, 0.1, 0, 0.2], 'нелинейный сюжет': [0, 0, 0.35, 0, 0, 0],
      'напряжённое': [0.1, -0.1, 0, 0.2, 0, 0.55], 'смешное': [-0.2, 0.55, 0, 0.1, 0.1, 0], 'дурашливое': [-0.2, 0.55, 0.1, 0.1, 0.1, -0.1], 'трогательное': [0, 0, 0, -0.1, 0.45, 0],
      'мрачное': [0.7, -0.1, 0, 0, -0.3, 0.1], 'серьёзное': [0.25, -0.2, 0, -0.15, 0, 0], 'вдохновляющее': [-0.2, 0, 0, 0, 0.5, 0], 'жуткое': [0.5, 0, 0.2, 0, -0.2, 0.5],
      'тревожащее': [0.5, -0.1, 0.2, 0, -0.3, 0.4], 'уютное и спокойное': [-0.4, 0.1, 0, -0.45, 0.65, -0.3], 'романтичное': [-0.1, 0, 0, -0.1, 0.35, -0.1], 'для всей семьи': [-0.4, 0.15, 0, 0, 0.6, -0.1],
    };
    // id ручки -> [ось, знак, как звучит]
    const KNOBS = [['dark', 0, 1, 'Мрачнее'], ['funny', 1, 1, 'Смешнее'], ['weird', 2, 1, 'Страннее'], ['slow', 3, -1, 'Медленнее'], ['fast', 3, 1, 'Быстрее'],
      ['warm', 4, 1, 'Добрее'], ['tense', 5, 1, 'Напряжённее'], ['newer', -1, 1, 'Новее'], ['quiet', -2, 1, 'Менее известный']];
    const clamp = (x) => (x > 1 ? 1 : x < -1 ? -1 : x);
    // сумма по признакам с насыщением: три «мрачных» тега мрачнее одного, но не втрое
    const soft = (up, down) => clamp(1 - Math.exp(-up * 1.1) - (1 - Math.exp(-down * 1.1)));

    let env = null, ratings = null, feelIdf = null;
    const axesCache = new Map();

    function hook(e) {
      env = e;
      const { d, more, films, by, live, thisYear, ops, KINDS, FILTERS, SORTS, GROUPS, HEAVY, SIDE, isShow } = e;
      HEAVY.push(...GRIM);
      const feels = EXTRA.feel;
      const strong = (r) => {
        const l = feels && feels.get(r[0]);
        return l ? l.filter((x) => x.power >= 2).map((x) => x.name) : [];
      };
      if (feels) {
        const names = [...new Set([...feels.values()].flat().map((x) => x.name))];
        KINDS.feel = { group: 'Ощущения', of: strong };
        FILTERS.splice(1, 0, { id: 'mood', title: 'Ощущение', multi: true, of: strong, options: () => names.map((n) => [n, n]),
          test: (picked, known) => (picked.every((v) => known.includes(v)) ? (r) => { const l = strong(r); return picked.some((v) => l.includes(v)); } : null) });
      }
      // «Где снято»: страна, затем место в ней (значение «страна|место»). Список мест раздел показывает, когда выбрана страна
      const spots = EXTRA.places;
      if (spots) {
        const lands = (r) => [...new Set((spots.get(r[0]) || []).map((p) => p[0]).filter(Boolean))];
        const places = (r) => (spots.get(r[0]) || []).filter((p) => p[0] && p[0] !== p[1]).map((p) => p.join('|'));
        const values = (of) => () => [...new Set([...spots.keys()].flatMap((kp) => of([kp])))];
        FILTERS.push({ id: 'land', title: 'Где снято', any: 'Снято где угодно', byCount: true, of: lands, options: () => values(lands)().map((c) => [c, c]),
          test: (picked, known) => (picked.every((v) => known.includes(v)) ? (r) => lands(r).some((c) => picked.includes(c)) : null) });
        FILTERS.push({ id: 'spot', title: 'Место съёмок', any: 'Любое место', byCount: true, of: places, options: () => values(places)().map((v) => [v, v.slice(v.indexOf('|') + 1)]),
          test: (picked, known) => (picked.every((v) => known.includes(v)) ? (r) => places(r).some((v) => picked.includes(v)) : null) });
      }
      // по фактам: возраст, «без чего» и списки экранизаций автора. Без данных о фильме под фильтр он не подходит
      const facts = EXTRA.facts;
      if (facts) {
        const AGES = [['6', 'До 6 лет'], ['12', 'До 12 лет'], ['16', 'До 16 лет']];
        const ages = (r) => { const x = facts.get(r[0]); return x && x[0] !== null ? AGES.map((a) => a[0]).filter((v) => x[0] <= +v) : []; };
        FILTERS.push({ id: 'age', title: 'Возраст', any: 'Любой возраст', of: ages, options: () => AGES,
          test: (picked, known) => (picked.every((v) => known.includes(v)) ? (r) => ages(r).some((v) => picked.includes(v)) : null) });
        const WITHOUT = [['насилие', 'без насилия'], ['ужасы', 'без ужасов'], ['грубый язык', 'без грубого языка']];
        const free = (r) => { const x = facts.get(r[0]); return x && x[1] ? WITHOUT.map((w) => w[0]).filter((w) => !x[1].includes(w)) : []; };
        FILTERS.push({ id: 'skip', title: 'Без чего', multi: true, of: free, options: () => WITHOUT,
          test: (picked, known) => (picked.every((v) => known.includes(v)) ? (r) => { const l = free(r); return picked.every((v) => l.includes(v)); } : null) });
        KINDS.author = { group: 'Экранизации автора', label: (v) => 'Экранизации: ' + v, of: (r) => { const x = facts.get(r[0]); return x ? x[2] : []; } };
      }
      SORTS.splice(1, 0, { id: 'best', title: 'Лучшие', when: () => !!ratings, by: () => (x, y) => weighted(y[0]) - weighted(x[0]) || y[5] - x[5] });

      let tagIds = null;
      SORTS.splice(1, 0, { id: 'main', title: 'Главное', only: 'theme', by: (seed, subjects) => {
        if (!tagIds) tagIds = new Map(more.tags.map((t, i) => [t, i]));
        const ids = subjects.filter((x) => x[0] === 'theme').map((x) => tagIds.get(x[1]));
        const sum = (r) => ids.reduce((n, i) => n + power(r[0], i), 0);
        return (x, y) => sum(y) - sum(x) || y[5] - x[5] || y[1] - x[1];
      } });

      // стена по видам тем: на виду самое крупное, остальное кнопкой и поиском
      // в кавычках с большой буквы — награды («мужское» кино не награда)
      const AWARD = /^(«[А-ЯЁ]|Каннский|Венецианский|Берлинале|BAFTA)/;
      // темы основной базы, которых нет в дополнениях: вид по группам стены
      const places = new Set((GROUPS.find((g) => g[0] === 'Места') || [0, []])[1]);
      const kindOf = (t) => (AWARD.test(t) ? 'награды' : kinds.get(t) || (places.has(t) ? 'место' : /^(1\d{3}|X)/.test(t) ? 'время' : /^по |^реальные/.test(t) ? 'по мотивам' : 'тема'));
      const SECTIONS = [['тема', 'Темы', 24, 'Все темы'], ['поджанр', 'Поджанры', 12, 'Все поджанры'], ['настроение', 'Настроение', 8, 'Всё настроение'],
        ['место', 'Где происходит', 8, 'Все места'], ['время', 'Когда происходит', 8, 'Все времена'],
        ['исторический человек', 'Исторические люди', 12, 'Все люди'], ['персонаж', 'Персонажи', 8, 'Все персонажи'],
        ['праздник', 'Праздники', 8, 'Все праздники'], ['по мотивам', 'По мотивам', 8, 'Всё «по мотивам»'],
        ['особенность', 'Особенности', 8, 'Все особенности'], ['студия', 'Студии', 8, 'Все студии'],
        ['признание', 'Признание', 8, 'Всё признание'], ['награды', 'Награды', 8, 'Все награды']];

      const wall = ops.wall;
      ops.wall = () => {
        const out = wall();
        if (!added.size) return out;
        const used = new Set(), ids = new Map(more.tags.map((t, i) => [t, i]));
        const covers = (list) => { const kps = []; for (const r of list) if (!used.has(r[0])) { used.add(r[0]); kps.push(r[0]); if (kps.length === 4) break; } return kps; };
        const big = (tiles) => { tiles.forEach((x, i) => { x.big = i < (tiles.length > 12 ? 4 : 2); }); return tiles; };
        const byKind = new Map();
        for (const [t, list] of e.cutTable('theme')) {
          if (HEAVY.includes(t) || list.length < 5) continue;
          const i = ids.get(t), sure = list.filter((r) => power(r[0], i) >= 2), kind = kindOf(t);
          (byKind.get(kind) || byKind.set(kind, []).get(kind)).push({ t, n: list.length, sure, fame: e.renown(sure) });
        }
        const sections = [];
        for (const [kind, name, shown, allLabel] of SECTIONS) {
          const own = (byKind.get(kind) || []).sort((x, y) => y.fame - x.fame || y.n - x.n);
          const main = own.filter((x) => x.sure.length >= 4 && !WEAK.includes(x.t) && !SIDE.includes(x.t)).slice(0, shown);
          if (!main.length) continue;
          sections.push({ name, tiles: big(main.map((x) => ({ kind: 'theme', t: x.t, n: x.n, kps: covers(x.sure) }))),
            allLabel, all: own.length > main.length ? own.map((x) => ['theme', x.t, x.n]).sort((x, y) => x[1].localeCompare(y[1], 'ru')) : undefined });
        }
        if (feels) {
          const own = [...e.cutTable('feel')].filter((x) => x[1].length >= 60).sort((x, y) => e.renown(y[1]) - e.renown(x[1]));
          const main = own.slice(0, 8);
          if (main.length) {
            const at = sections.findIndex((x) => x.name === 'Где происходит');
            sections.splice(at < 0 ? sections.length : at, 0, { name: 'Ощущение', tiles: big(main.map(([t, list]) => ({ kind: 'feel', t, n: list.length, kps: covers(list) }))),
              allLabel: 'Все ощущения', all: own.length > main.length ? own.map(([t, list]) => ['feel', t, list.length]).sort((x, y) => x[1].localeCompare(y[1], 'ru')) : undefined });
          }
        }
        out.sections = [...sections, ...out.sections.filter((x) => x.name === 'Серии')];
        return out;
      };

      // ---------- признаки фильма ----------
      const genreNames = (r) => r[3].map((i) => d.genres[i]);
      const tagsOf = (r) => { const x = by.get(r[0]); return x ? x[0] : []; };
      const dirsOf = (r) => { const x = by.get(r[0]); return x ? x[1] : []; };
      const castOf = (r) => { const x = by.get(r[0]); return x ? x[2] : []; };
      const serOf = (r) => { const x = by.get(r[0]); return x ? x[3] : []; };
      const axes = (r) => {
        let a = axesCache.get(r[0]);
        if (a) return a;
        const up = [0, 0, 0, 0, 0, 0], down = [0, 0, 0, 0, 0, 0];
        const add = (v, k) => { if (v) for (let i = 0; i < 6; i++) { const x = v[i] * k; if (x > 0) up[i] += x; else down[i] -= x; } };
        const l = feels && feels.get(r[0]);
        if (l) for (const x of l) add(AXES[x.name], x.power / 3);
        else {
          for (const g of genreNames(r)) add(GUESS[g], 0.8);
          for (const i of tagsOf(r)) add(GUESS[more.tags[i]], 0.5);
        }
        a = up.map((x, i) => soft(x, down[i]));
        a.exact = !!l;
        axesCache.set(r[0], a);
        return a;
      };
      if (feels) {
        const count = new Map();
        for (const l of feels.values()) for (const x of l) count.set(x.name, (count.get(x.name) || 0) + 1);
        feelIdf = new Map([...count].map(([n, c]) => [n, Math.log(feels.size / c)]));
      }
      const feelVec = new Map();
      const vec = (r) => {
        if (!feels) return null;
        let v = feelVec.get(r[0]);
        if (v !== undefined) return v;
        const l = feels.get(r[0]);
        if (!l) v = null;
        else {
          const m = new Map(l.map((x) => [x.name, (x.power / 3) * (feelIdf.get(x.name) || 0.1)]));
          let n = 0;
          for (const x of m.values()) n += x * x;
          v = { m, n: Math.sqrt(n) || 1 };
        }
        feelVec.set(r[0], v);
        return v;
      };

      // ---------- сходство ----------
      const cartoonId = d.genres.indexOf('мультфильм'), docuId = d.genres.indexOf('документальный');
      // сходство с фильмом base: проход по всей базе без лишних замыканий на фильм
      const likeness = (base) => {
        const tags = new Set(tagsOf(base)), dirs = new Set(dirsOf(base)), cast = new Set(castOf(base)), sers = new Set(serOf(base));
        const genres = new Set(base[3]), a = vec(base);
        let own = 0;
        for (const i of genres) own += e.wGenre[i];
        const cartoon = genres.has(cartoonId), docu = genres.has(docuId);
        return (r) => {
          const x = by.get(r[0]);
          let tag = 0, genre = 0, sum = own, casts = 0, series = false, director = false, feel = 0;
          for (const i of r[3]) { if (genres.has(i)) genre += e.wGenre[i]; else sum += e.wGenre[i]; }
          if (x) {
            for (const i of x[0]) if (tags.has(i)) tag += e.wTag[i] * POWER[power(r[0], i)] * POWER[power(base[0], i)];
            tag /= Math.sqrt(1 + x[0].length / 8);
            for (const i of x[1]) if (dirs.has(i)) director = true;
            for (const i of x[2]) if (cast.has(i)) casts++;
            for (const i of x[3]) if (sers.has(i)) series = true;
          }
          if (a) {
            const b = vec(r);
            if (b) {
              let dot = 0;
              for (const [n, w] of b.m) { const y = a.m.get(n); if (y) dot += y * w; }
              feel = dot / (a.n * b.n);
            }
          }
          let s = (series ? 8 : 0) + (director ? 7 : 0) + 2 * Math.min(casts, 3) + 1.1 * tag + (genre ? 10 * genre / sum : 0) + 14 * Math.max(0, feel - 0.1);
          if (!series && (r[3].includes(cartoonId) !== cartoon || r[3].includes(docuId) !== docu)) s *= 0.45;
          return s;
        };
      };
      const open = (r) => r[1] <= thisYear && e.shown(r);
      // разнообразие: не больше трёх одного режиссёра и четырёх одной серии
      const spread = (list, n) => {
        const dirs = new Map(), sers = new Map(), out = [], later = [];
        const bump = (m, l) => { for (const i of l) m.set(i, (m.get(i) || 0) + 1); };
        for (const c of list) {
          if (out.length === n) break;
          if (dirsOf(c.r).some((i) => dirs.get(i) >= 3) || serOf(c.r).some((i) => sers.get(i) >= 3)) { later.push(c); continue; }
          out.push(c);
          bump(dirs, dirsOf(c.r));
          bump(sers, serOf(c.r));
        }
        return out.concat(later.slice(0, n - out.length));
      };

      const nameTags = (list) => e.calm([...list].sort((x, y) => e.wTag[y] - e.wTag[x])).map((i) => more.tags[i]);
      // что у фильма b общего с фильмом a: по убыванию веса, словами
      const common = (a, b) => {
        const out = [];
        if (serOf(a).some((i) => serOf(b).includes(i))) out.push('та же серия');
        const dir = dirsOf(a).find((i) => dirsOf(b).includes(i));
        if (dir !== undefined) out.push('режиссёр ' + more.people[dir]);
        const tags = new Set(tagsOf(a));
        out.push(...nameTags(tagsOf(b).filter((i) => tags.has(i) && power(a[0], i) > 1 && power(b[0], i) > 1 && e.wTag[i] / Math.max(more.weights[i], 0.1) > 1.2 && more.weights[i] >= 0.4)).slice(0, 4));
        const va = vec(a), vb = vec(b);
        if (va && vb) out.push(...[...vb.m].filter(([n]) => va.m.has(n)).sort((x, y) => y[1] * va.m.get(y[0]) - x[1] * va.m.get(x[0])).slice(0, 3).map((x) => x[0]));
        out.push(...a[3].filter((i) => b[3].includes(i)).sort((x, y) => e.wGenre[y] - e.wGenre[x]).map((i) => d.genres[i]));
        const actor = castOf(a).slice(0, 4).find((i) => castOf(b).slice(0, 4).includes(i));
        if (actor !== undefined) out.push('играет ' + more.people[actor]);
        return [...new Set(out)];
      };

      // ---------- карточки ----------
      // какие из названных слов темы: у них есть своя страница
      const topics = new Set(more.tags);
      const themed = (words) => [...new Set(words)].filter((w) => topics.has(w));
      const full = (r) => Object.assign(e.full(r), { approx: !axes(r).exact });

      // ---------- как этот, но… ----------
      // чем именно фильм сдвинут по ручке: слова самого фильма, которых нет у исходного
      const words = (base, r, axis, sign) => {
        const have = (x) => (feels && feels.get(x[0]) ? feels.get(x[0]).filter((y) => y.power >= 2).map((y) => y.name)
          : [...genreNames(x), ...tagsOf(x).filter((i) => power(x[0], i) > 1).map((i) => more.tags[i])]);
        const table = feels && feels.get(r[0]) ? AXES : GUESS, seen = new Set(have(base));
        return have(r).filter((n) => !seen.has(n) && table[n] && table[n][axis] * sign >= 0.4).sort((x, y) => table[y][axis] * sign - table[x][axis] * sign).slice(0, 2);
      };
      // не WEAK: то имя занято списком слабых тем, стена тем читает его из этой же функции
      const FAINT = 0.3;   // сдвиг по ручке, ниже которого без названной причины фильм не берём
      ops.like = (q) => {
        const base = e.row.get(+q.kp);
        if (!base) return null;
        const on = KNOBS.filter((k) => (q.on || []).includes(k[0]));
        const sim = likeness(base), a0 = axes(base);
        const near = [];
        for (const r of live) {
          if (r === base || !open(r)) continue;
          const s = sim(r);
          if (s >= 6) near.push({ r, s });
        }
        near.sort((x, y) => y.s - x.s);
        const pick = (min) => {
          const out = [];
          for (const c of near) {
            const a = axes(c.r);
            let gain = 0, ok = true, said = true;
            const told = {};   // чем именно сдвинут по каждой ручке
            for (const [id, axis, sign] of on) {
              if (id === 'newer') { const dy = c.r[1] - base[1]; if (dy < (base[1] >= thisYear - 6 ? 1 : 5)) { ok = false; break; } gain += Math.min(dy, 25) / 6; continue; }
              if (id === 'quiet') { if (c.r[5] > Math.min(base[5], Math.max(9, base[5] * 0.55))) { ok = false; break; } if (c.r[5] >= base[5]) said = false; else gain += Math.min(2.5, Math.log(base[5] / Math.max(c.r[5], 1))); continue; }
              const delta = (a[axis] - a0[axis]) * sign;
              // исходный уже на краю: сдвинуть некуда, годится такой же сильный
              const edge = a0[axis] * sign >= 0.75 && a[axis] * sign >= 0.7;
              if (delta < min && !edge) { ok = false; break; }
              // и по-настоящему такой, а не «чуть менее не такой»
              if (min > 0.05 && a[axis] * sign < 0.2) { ok = false; break; }
              // назвать нечем и сдвиг слабый — такую карточку не показываем
              told[id] = words(base, c.r, axis, sign);
              if (!told[id].length) { if (delta < FAINT || a[axis] * sign < FAINT) { ok = false; break; } said = false; }
              gain += 9 * Math.min(delta, 0.6);
            }
            if (!ok) continue;
            // без ручек это просто похожие; отсутствие ощущений у кандидата — догадка, ей верим меньше
            const score = 1.25 * c.s + 1.4 * gain + 0.8 * Math.log(1 + c.r[5]) - (a0.exact && !a.exact && on.some((k) => k[1] >= 0) ? 5 : 0);
            const q_ = rank(c.r);
            out.push({ r: c.r, score: score + 1.2 * q_.add, low: q_.low, said, told });
          }
          return out;   // в порядке сходства, без обрезки: фильтры должны видеть всех
        };
        const strict = pick(0.18);
        let loose = [];
        if (on.length && strict.length < 8) { const have = new Set(strict.map((x) => x.r)); loose = pick(0.04).filter((x) => !have.has(x.r)); }
        // фильтры стены: кто подходит под «но», считается до них, поэтому числа у вариантов точные
        const chosen = new Map();
        for (const [id, v] of q.pick || []) (chosen.get(id) || chosen.set(id, []).get(id)).push(v);
        const sifted = e.sift([...strict, ...loose].map((x) => x.r), chosen, true), keep = new Set(sifted.out);
        const order = (l) => l.filter((x) => keep.has(x.r)).slice(0, 400).sort((x, y) => y.said - x.said || x.low - y.low || y.score - x.score);
        let found = order(strict).concat(order(loose));
        // порядок один на все длины списка: «Показать ещё» только дописывает; объяснённые всегда выше остальных
        const all = spread(found, found.length).sort((x, y) => y.said - x.said);
        const items = all.slice(0, q.limit || 24).map((c) => {
          const why = [];
          for (const [id, axis, sign, label] of on) {
            if (id === 'newer') why.push(`на ${c.r[1] - base[1]} лет новее`.replace(/на (\d+) лет/, (_, n) => `на ${n} ${years(+n)}`));
            else if (id === 'quiet') { if (c.r[5] < base[5]) why.push('знают меньше'); }
            else { const w = c.told[id]; why.push(label.toLowerCase() + (w.length ? ': ' + w.join(', ') : '')); }
          }
          return Object.assign(full(c.r), { why, share: common(base, c.r).slice(0, 3) });
        });
        return { seed: full(base), items, themes: themed(items.flatMap((x) => x.share)), total: found.length, approx: !a0.exact, knobs: KNOBS.map((k) => [k[0], k[3]]), filters: sifted.filters };
      };

      // ---------- фильм по названию с постера сайта ----------
      // { kp } — уверенно он; { list } — подходит несколько или есть сомнение; {} — в базе нет. Лучше спросить, чем открыть чужой
      const latin = (s) => /^[\x20-\u024f\u2018-\u201d]+$/.test(s);
      const spelled = new Map();   // фильм -> названия для сравнения: разбор долгий, а без года смотрим всю базу
      const namesOf = (r) => spelled.get(r[0]) || spelled.set(r[0], new Set([r[6], r[7], r[8]].flatMap(kpFind.parts))).get(r[0]);
      ops.find = ({ t, o, y }) => {
        const ru = kpFind.parts(t), orig = kpFind.parts(o), hits = [];
        if (!ru.length && !orig.length) return {};
        for (const r of films) {
          if (y && Math.abs(r[1] - y) > 1) continue;
          const names = namesOf(r);
          const a = ru.some((n) => names.has(n)), b = orig.some((n) => names.has(n));
          if (a || b) hits.push({ r, a, b });
        }
        // оба названия сильнее одного; тёзки из соседних лет остаются: годы у сайта и базы расходятся на один
        const both = hits.filter((h) => h.a && h.b), cand = both.length ? both : hits;
        if (!cand.length) return {};
        const h = cand[0];
        // открываем сразу только единственного. Совпало одно русское, а оригиналы на латинице разные — похоже на тёзку.
        // Год не тот или его нет, а из двух названий сошлось одно — тоже спросить
        const clash = !h.b && !!orig.length && latin(o) && !!h.r[7] && latin(h.r[7]);
        const half = h.r[1] !== y && !(h.a && h.b) && (!!orig.length || (!!y && !!h.r[7] && h.r[7] !== h.r[6]));
        if (cand.length === 1 && !clash && !half) return { kp: h.r[0] };
        cand.sort((p, q) => (q.r[1] === y) - (p.r[1] === y) || q.r[5] - p.r[5]);
        return { list: cand.slice(0, 12).map((c) => e.brief(c.r)) };
      };
      const years = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'год' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? 'года' : 'лет');

      // ---------- смешать два ----------
      ops.mix = (q) => {
        const a = e.row.get(+q.a), b = e.row.get(+q.b);
        if (!a || !b || a === b) return null;
        const sa = likeness(a), sb = likeness(b), found = [];
        const own = new Set([...serOf(a), ...serOf(b)]);
        for (const r of live) {
          if (r === a || r === b || !open(r)) continue;
          const x = sa(r);
          if (x < 2.5) continue;
          const y = sb(r);
          if (y < 2.5) continue;
          // середина: важнее слабая сторона; чистое продолжение одного из двух — не смесь
          const lo = Math.min(x, y), hi = Math.max(x, y);
          let s = Math.sqrt(x * y) + 0.6 * lo - 0.15 * (hi - lo) + 0.9 * Math.log(1 + r[5]);
          if (serOf(r).some((i) => own.has(i))) s -= 5;
          const v = rank(r);
          found.push({ r, score: s + 1.2 * v.add, low: v.low });
        }
        found.sort((x, y) => x.low - y.low || y.score - x.score);
        // у каждой стороны должно быть что назвать, и не одно и то же
        const items = [];
        for (const c of spread(found.slice(0, 300), 120)) {
          if (items.length === (q.limit || 18)) break;
          let fa = common(a, c.r), fb = common(b, c.r);
          const both = fa.filter((w) => fb.includes(w));
          const ua = fa.filter((w) => !both.includes(w)), ub = fb.filter((w) => !both.includes(w));
          if ((!ua.length && !ub.length) || !fa.length || !fb.length) continue;
          fa = (ua.length ? ua : fa).slice(0, 3);
          fb = (ub.length ? ub : fb).slice(0, 3);
          items.push(Object.assign(full(c.r), { from: [fa, fb], both: both.slice(0, 2), lean: c.score }));
        }
        return { a: full(a), b: full(b), items, themes: themed(items.flatMap((x) => [...x.from[0], ...x.from[1], ...x.both])) };
      };
      // два известных и непохожих фильма, у смеси которых есть что показать
      ops.mixRandom = (seed) => {
        const pool = e.famous().filter((r) => open(r) && r[5] >= 30 && (!feels || isShow(r) || feels.has(r[0])) && !r[3].includes(docuId));
        if (pool.length < 10) return null;
        let n = seed >>> 0 || 1;
        const next = () => (n = (Math.imul(n, 1103515245) + 12345) >>> 0);
        let last = null;
        for (let t = 0; t < 40; t++) {
          const a = pool[next() % pool.length], b = pool[next() % pool.length];
          if (a === b || a[3].filter((i) => b[3].includes(i)).length > 1 || serOf(a).some((i) => serOf(b).includes(i))) continue;
          const sim = likeness(a)(b);
          if (sim > 9) continue;
          last = { a: a[0], b: b[0] };
          if (ops.mix({ a: a[0], b: b[0], limit: 6 }).items.length >= 6) return last;
        }
        return last;
      };

      // ---------- дикая смесь ----------
      // что встречается (существо, герой, штука) × где это совсем не ждёшь; темы plus, которых нет, просто не участвуют
      const WHAT = 'зомби|вампиры|динозавры|пришельцы|роботы и ИИ|пираты|ниндзя и самураи|оборотни|ведьмы и магия|привидения|акулы|супергерои|мумии|клоуны|демоны и одержимость|обезьяны|животные-убийцы|драконы и чудовища|говорящие животные|клоны и генетика|наёмные убийцы|шпионы|каннибализм|человек-невидимка|куклы и марионетки|секты|гипноз и контроль разума|виртуальная реальность|петля времени|смена тел|путешествия во времени|гладиаторы и Античность|дикий Запад|мафия|рыцари|гиганты и уменьшение|фокусники|гении и вундеркинды|медведи, волки и хищники|собаки|кошки|лошади|Франкенштейн и безумные учёные|параллельные миры|постапокалипсис'.split('|');
      const WHERE = 'жанр:музыка и мюзикл|жанр:вестерн|жанр:спорт|жанр:биография|жанр:мелодрама|жанр:семейный|Рождество и Новый год|свадьба|подростки и школа|футбол|американский футбол и бейсбол|танцы|бокс и единоборства|баскетбол и хоккей|еда и кухня|суд|деньги и бизнес|романтическая комедия|Средневековье|гражданская война|Первая мировая|Вторая мировая|космос|тюрьма|деревня и провинция|цирк|пляжи|отель|реклама и телешоу|казино и азартные игры|фермеры|старость|мода|сёрфинг и экстрим|в офисе и магазине|в больнице|в самолёте|на дороге|парк развлечений|беременность и роды|учителя|университет|журналисты|мокьюментари|XIX век|Древний Египет|Луна|балет'.split('|');
      const BESIDE = 'Россия|Япония|Франция|Италия|Индия|Китай|Лондон|Нью-Йорк|Лас-Вегас|Техас|Москва|Германия|Австралия|Африка|Гонконг|Латинская Америка|Рождество и Новый год|подростки и школа|Вторая мировая|XIX век'.split('|');
      // метки из открытых источников шумят: «пришельцы» у деревенской драмы. Тема должна сходиться с жанром фильма
      const FANTASY = 'фантастика|фэнтези|ужасы|мультфильм|аниме';
      const GATE = {
        'зомби': FANTASY, 'вампиры': FANTASY, 'динозавры': FANTASY, 'пришельцы': FANTASY, 'роботы и ИИ': FANTASY, 'оборотни': FANTASY, 'ведьмы и магия': FANTASY,
        'привидения': FANTASY, 'мумии': FANTASY, 'демоны и одержимость': FANTASY, 'драконы и чудовища': FANTASY, 'клоны и генетика': FANTASY, 'человек-невидимка': FANTASY,
        'гиганты и уменьшение': FANTASY, 'виртуальная реальность': FANTASY, 'петля времени': FANTASY, 'смена тел': FANTASY, 'путешествия во времени': FANTASY,
        'параллельные миры': FANTASY, 'постапокалипсис': FANTASY, 'Франкенштейн и безумные учёные': FANTASY, 'говорящие животные': FANTASY, 'супергерои': FANTASY + '|боевик',
        'пираты': 'приключения|мультфильм|боевик', 'ниндзя и самураи': 'боевик|мультфильм|исторический|приключения', 'шпионы': 'боевик|триллер|комедия|приключения',
        'мафия': 'криминал', 'наёмные убийцы': 'боевик|триллер|криминал', 'дикий Запад': 'вестерн', 'гладиаторы и Античность': 'исторический|боевик|приключения',
        'рыцари': 'фэнтези|приключения|исторический|боевик', 'акулы': 'ужасы|триллер|мультфильм|приключения', 'животные-убийцы': 'ужасы|триллер|приключения',
        'каннибализм': 'ужасы|триллер', 'гипноз и контроль разума': FANTASY + '|триллер', 'секты': 'ужасы|триллер|детектив|комедия', 'куклы и марионетки': 'мультфильм|ужасы|семейный|фэнтези',
      };
      const KEYWORDS = 18;   // у фильмов с большим числом меток сочетания случайны
      const trusted = (key, r) => {
        const x = by.get(r[0]);
        if (x && x[0].length > KEYWORDS) return false;
        // связь из одного источника (сила 1) для неожиданного сочетания не годится
        if (!tagsOf(r).some((t) => more.tags[t] === key && power(r[0], t) > 1)) return false;
        const gate = GATE[key];
        return !gate || genreNames(r).some((g) => gate.includes(g));
      };
      let combos = null, combosCut = -1;
      const members = (key) => {
        if (key.startsWith('жанр:')) { const g = d.genres.indexOf(key.slice(5)); return g < 0 ? null : live.filter((r) => r[3].includes(g)); }
        const l = e.table('theme').get(key);
        return l ? l.filter((r) => trusted(key, r)) : null;
      };
      const label = (key) => (key.startsWith('жанр:') ? (key === 'жанр:музыка и мюзикл' ? 'мюзикл' : key.slice(5)) : key);
      const buildCombos = () => {
        const set = new Map();
        const of = (k) => { if (!set.has(k)) { const l = members(k); set.set(k, l ? new Set(l.filter(open)) : null); } return set.get(k); };
        const both = (x, y) => { const out = []; const [s, l] = x.size < y.size ? [x, y] : [y, x]; for (const r of s) if (l.has(r)) out.push(r); return out; };
        const out = [];
        for (const w of WHAT) {
          const a = of(w);
          if (!a || a.size < 20) continue;
          for (const v of WHERE) {
            if (v === w) continue;
            const b = of(v);
            if (!b || b.size < 20) continue;
            const l = both(a, b);
            if (l.length >= 2 && l.length <= 12) out.push({ keys: [w, v], list: l });
            else if (l.length > 12) {
              // слишком частое сочетание: третья тема делает его редким
              const ls = new Set(l);
              for (const u of BESIDE) {
                if (u === v || u === w) continue;
                const c = of(u);
                if (!c || c.size < 20) continue;
                const m = both(ls, c);
                if (m.length >= 2 && m.length <= 8) out.push({ keys: [w, v, u], list: m });
              }
            }
          }
        }
        return out;
      };
      const mixInt = (n, seed) => Math.imul(n ^ Math.imul(seed, 2654435761), 2246822519) >>> 0;
      ops.wild = (q) => {
        if (!combos || combosCut !== e.cutNo()) { combos = buildCombos(); combosCut = e.cutNo(); }
        // из адреса может прийти что угодно: дробь, минус, бесконечность
        const whole = (v) => { const n = Math.floor(+v); return n > 0 && n <= 1e9 ? n : 0; };
        const seed = whole(q.seed) || 1, pairs = combos.filter((c) => c.keys.length === 2), triples = combos.filter((c) => c.keys.length === 3);
        const shuffled = (l) => l.map((c, i) => [mixInt(i + 1, seed), c]).sort((x, y) => x[0] - y[0]).map((x) => x[1]);
        const a = shuffled(pairs), b = shuffled(triples);
        // каждое четвёртое — тройное; соседние не повторяют первую тему
        const order = [];
        for (let i = 0, j = 0; i < a.length || j < b.length;) {
          const next = order.length % 4 === 3 && j < b.length ? b : i < a.length ? a : b;
          const at = next === a ? i : j;
          let k = at;
          while (k < next.length - 1 && k < at + 12 && order.slice(-4).some((o) => o.keys[0] === next[k].keys[0] || o.keys[1] === next[k].keys[1])) k++;
          [next[at], next[k]] = [next[k], next[at]];
          order.push(next[at]);
          if (next === a) i++; else j++;
        }
        if (!order.length) return { total: 0, items: [], keys: [] };
        const c = order[whole(q.at) % order.length];
        const list = [...c.list].sort((x, y) => y[5] - x[5]);
        return { total: order.length, keys: c.keys.map(label), n: list.length, items: list.map(full) };
      };

      // ---------- спрятанное золото ----------
      // у зрителей некоторых стран оценки своим фильмам заметно выше: средняя по стране минус общая
      let biased = null;
      const countryBias = () => {
        if (biased && biased.of === ratings) return biased.map;
        const sum = new Map();
        let all = 0, count = 0;
        for (const r of live) {
          const x = ratings.get(r[0]);
          if (!x || x[1] < 2000) continue;
          all += x[0]; count++;
          const s = sum.get(r[4][0]) || [0, 0];
          s[0] += x[0]; s[1]++;
          sum.set(r[4][0], s);
        }
        const map = new Map();
        // с запасом: иначе верх списка всё равно занимают две-три щедрые на оценки страны.
        // У стран с малым числом фильмов поправка тянется к нулю, а не пропадает вовсе
        const mean = all / Math.max(count, 1);
        for (const [c, [s, n]] of sum) if (n >= 3) map.set(c, Math.max(0, 1.5 * (s - n * mean) / (n + 10)));
        biased = { of: ratings, map };
        return map;
      };
      // лучшие вперёд, но на странице не больше most фильмов одной страны
      const byCountry = (list, size, most) => {
        const out = [];
        let rest = list;
        while (rest.length) {
          const page = [], later = [], seen = new Map();
          for (let i = 0; i < rest.length; i++) {
            // «Югославия» в базе под несколькими названиями — для счёта это одна страна
            const name = d.countries[rest[i].r[4][0]] || '', c = /Югослав|Серб/.test(name) ? 'ю' : name;
            if (page.length < size && (seen.get(c) || 0) < most) { page.push(rest[i]); seen.set(c, (seen.get(c) || 0) + 1); } else later.push(rest[i]);
          }
          // хвост, где стран не осталось, идёт как есть
          while (page.length < size && later.length) page.push(later.shift());
          out.push(...page);
          rest = later;
          if (out.length > 600) return out.concat(rest);
        }
        return out;
      };
      // взвешенная оценка: у малого числа голосов тянется к средней
      ops.gems = (q) => {
        if (!ratings) return { ready: false };
        const genre = q.genre ? d.genres.indexOf(q.genre) : -1;
        const skip = [docuId, d.genres.indexOf('эротика')];
        const found = [], bias = countryBias();
        // концерты и спектакли в записи — не находки
        const stage = more.tags.indexOf('фильм-концерт'), ours = new Set(['СССР', 'Россия'].map((c) => d.countries.indexOf(c)));
        for (const r of live) {
          if (!open(r) || r[1] >= thisYear) continue;
          const x = ratings.get(r[0]);
          // нужны и голоса, и известность вне своей страны: статьи в Википедии хотя бы на восьми языках
          if (!x || x[1] < 2500 || x[1] > 40000 || r[5] > 24 || r[5] < 8) continue;
          // очень высокой оценке от немногих верим, только если фильм замечен и критиками или многими языками
          if (x[0] >= 8.4 && x[1] < 10000 && r[5] < 14 && !(by.get(r[0]) || [])[7]) continue;
          if (r[3].some((i) => skip.includes(i)) || (genre >= 0 && !r[3].includes(genre)) || tagsOf(r).includes(stage)) continue;
          // своё кино здесь знают лучше, чем видно по числу статей о нём
          if (r[4].some((i) => ours.has(i)) && (r[5] > 12 || x[1] > 6000)) continue;
          // потолок: выше 8,3 у малоизвестного фильма это голоса своих
          const w = (x[1] * Math.min(x[0], 8.3) + 3000 * 6.2) / (x[1] + 3000) - (bias.get(r[4][0]) || 0);
          if (w < 6.6) continue;
          // чем меньше о фильме знают, тем он «спрятаннее»
          // без русского названия фильм до наших зрителей толком не добрался
          found.push({ r, score: w - 0.3 * Math.log10(x[1] / 2500) - 0.012 * r[5] - (r[6] ? 0 : 0.35) });
        }
        found.sort((x, y) => y.score - x.score);
        const size = 24, ordered = byCountry(found, size, 2), pages = Math.max(1, Math.ceil(ordered.length / size)), page = (+q.page || 0) % pages;
        const genres = d.genres.map((g, i) => (skip.includes(i) ? null : g)).filter(Boolean);
        return { ready: true, found: found.length, pages, page, genres, items: ordered.slice(page * size, (page + 1) * size).map((c) => full(c.r)) };
      };

      // ---------- о базе ----------
      ops.about = () => {
        let links = 0, people = new Set();
        const used = new Set();
        for (const r of live) {
          const x = by.get(r[0]);
          if (x) { links += x[0].length + x[1].length + x[2].length; for (const i of x[0]) used.add(i); for (const i of x[1]) people.add(i); for (const i of x[2]) people.add(i); }
          const l = feels && feels.get(r[0]);
          if (l) links += l.length;
        }
        return { made: env.info().made, films: live.length, topics: used.size, feels: feels ? feelIdf.size : 0, people: people.size, links, plus: !!EXTRA.plus, feel: !!feels, rated: ratings ? live.filter((r) => ratings.has(r[0])).length : 0 };
      };

      // ---------- оценки ----------
      // отсечка по оценке считается заново, когда приходят или уходят оценки
      const cutBy = ops.cut;
      let cutState = null;
      ops.cut = (s) => { cutState = s; return cutBy(s); };
      ops.ratings = (m) => {
        ratings = null;
        if (m && m.kp) {
          ratings = new Map();
          for (let i = 0; i < m.kp.length; i++) ratings.set(m.kp[i], [m.rate[i] / 10, m.votes[i]]);
        }
        if (cutState && cutState.rate) cutBy(cutState);
        return true;
      };
      // поиск фильма для мест «смешать» и «как этот»
      let titles = null;
      ops.pick = (text) => {
        // названия готовятся по пустому вопросу, пока человек ещё не набрал
        if (!titles) titles = e.famous().filter((r) => r[1] <= thisYear).map((r) => ({ r, ru: e.plain(r[6]), orig: e.plain(r[7]), w: e.plain(r[6] + ' ' + r[7] + ' ' + r[1]) }));
        const q = e.plain(text), tokens = q.split(' ').filter(Boolean), out = [];
        if (q.length < 3) return [];
        for (const x of titles) {
          if (!tokens.every((t) => x.w.includes(' ' + t))) continue;
          out.push({ r: x.r, exact: x.ru === q || x.orig === q });
          if (out.length >= 60) break;
        }
        return out.sort((x, y) => y.exact - x.exact).slice(0, 8).map((x) => e.brief(x.r));
      };
      ops.one = (kp) =>{ const r = e.row.get(+kp); return r ? full(r) : null; };

      // ---------- что поднять и что опустить ----------
      // первая часть: по цепочке «предыдущий», а нет её — самый ранний в самой узкой серии
      let bySeries = null;
      const firstOf = (r) => {
        let first = r;
        for (let i = 0; i < 40; i++) {
          const x = by.get(first[0]), prev = x && x[5] && e.row.get(x[5]);
          if (!prev || prev[1] > first[1] || prev === r) break;
          first = prev;
        }
        if (first !== r) return first;
        if (!serOf(r).length) return null;
        if (!bySeries) {
          bySeries = new Map();
          for (const f of live) for (const s of serOf(f)) (bySeries.get(s) || bySeries.set(s, []).get(s)).push(f);
        }
        const list = serOf(r).map((s) => bySeries.get(s) || []).sort((x, y) => x.length - y.length)[0];
        for (const f of list || []) if (f[1] < first[1]) first = f;
        return first === r ? null : first;
      };
      const poorSequel = (r) => {
        const first = firstOf(r);
        if (!first) return false;
        if (r[5] <= 30 && r[5] <= first[5] * 0.65) return true;
        // оценка критиков из основной базы (Rotten Tomatoes), когда она есть у обоих
        const a = by.get(r[0]), b = by.get(first[0]);
        return !!(a && b && a[7] && a[7] < 35 && b[7] >= 60);
      };
      const ranks = new Map();
      let ranksOf = ratings;
      rank = (r) => {
        if (ranksOf !== ratings) { ranks.clear(); ranksOf = ratings; }
        let v = ranks.get(r[0]);
        if (v) return v;
        const x = ratings && ratings.get(r[0]);
        if (x && x[1] >= 1000) v = x[0] < 5.6 ? { add: -2, low: 1 } : { add: Math.max(-1.5, Math.min(2, weighted(r[0]) - 6.5)), low: 0 };
        else v = { add: 0, low: poorSequel(r) ? 1 : 0 };
        ranks.set(r[0], v);
        return v;
      };

      // ---------- «Похожие»: прибавка за близкие ощущения и вторая причина, если основная одна ----------
      if (feels) near = (a, b) => {
        const x = vec(a), y = x && vec(b);
        if (!y) return 0;
        let dot = 0;
        for (const [n, w] of y.m) { const k = x.m.get(n); if (k) dot += k * w; }
        return 5 * Math.max(0, dot / (x.n * y.n) - 0.15);
      };
      reason = (a, b, said) => {
        const tags = new Set(tagsOf(a).filter((t) => !isShow(a) || !SIDE.includes(more.tags[t])));
        const i = e.calm(tagsOf(b).filter((t) => added.has(more.tags[t]) && tags.has(t) && power(a[0], t) > 1 && power(b[0], t) > 1 && more.weights[t] >= 0.5).sort((x, y) => e.wTag[y] - e.wTag[x]))[0];
        if (i !== undefined && more.tags[i] !== said) return [[more.tags[i], more.tags[i]]];
        const x = vec(a), y = x && vec(b);
        const f = y && [...y.m].filter(([n]) => x.m.has(n)).sort((p, q) => q[1] * x.m.get(q[0]) - p[1] * x.m.get(p[0]))[0];
        return f ? [[f[0], null]] : [];
      };
    }
    const weighted = (kp) => {
      const x = ratings && ratings.get(kp);
      return x ? (x[1] * x[0] + 3000 * 6.2) / (x[1] + 3000) : 0;
    };

    return {
      merge, hook,
      score: (kp) => ratings && ratings.get(kp),
      rank: (r) => rank(r),
      // «Похожие»: темы основной базы и из дополнений только подтверждённые (сила 2+) и о содержании
      base: (kp, tags) => { const o = orig.get(kp), m = o && strong.get(kp); return o ? [...new Set([...o, ...tags.filter((i) => m.get(i) > 1 && !mute.has(i))])] : tags; },
      close: (a, b) => near(a, b),
      linked: (kp) => { const l = links.get(kp); return l && new Map(l.map((x) => [x.kp, x.weight])); },
      why: (a, b, said) => reason(a, b, said),
      power,
      card: (x, r) => {
        const y = ratings && ratings.get(r[0]);
        // меньше 100 голосов оценке не верим и не показываем (отсечка её тоже не режет)
        if (y) { if (y[1] >= 100) x.rate = y[0]; else x.few = true; }
        const at = EXTRA.places && EXTRA.places.get(r[0]);
        if (at) x.spots = at.slice(0, 3).map((p) => p[1]);
      },
    };
  };
