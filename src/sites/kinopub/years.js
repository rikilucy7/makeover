//! Год выхода во второй строке карточки: «2025 · The Conjuring: Last Rites». Часть durations.js (вставляется в него):
//! карточки обходит и страницы фильмов качает он, здесь только год — откуда взять, где хранить, как показать.
//! Показан через CSS (attr), в тексте строки его нет: по тексту фильм узнают «Мои фильмы», «Похожие», «Неинтересно» и меню.
//! Откуда: карточка базы (data-year) → хранилище → база фильмов по номеру Кинопоиска (разом для всех известных длительностей)
//! → страница фильма на сайте: только для видимых карточек, по одной, с паузой. По названию не ищем: у тёзок чужой год.
//! dur.years = { номер на сайте: год | 0 — на странице его нет }; dur.yearsBase = 1 — из базы уже взято.
const years = (() => {
  const PAUSE = 1200, YEAR = /(?:18|19|20)\d\d/;
  const on = () => R.val('years');
  const stored = GM_getValue('years');
  let known = stored && typeof stored === 'object' ? stored : {};
  let shut = false;   // сайт отказал: до следующей страницы не спрашиваем

  function save(more) {
    known = { ...GM_getValue('years'), ...more };   // соседняя вкладка могла дописать своё
    GM_setValue('years', known);
  }
  function show(card, year) {
    const meta = card.querySelector('.kp-poster-meta');
    if (!meta || !year) return;
    let sub = meta.querySelector('.kp-poster-sub');
    if (!sub) {
      sub = document.createElement('span');
      sub.className = 'kp-poster-sub';
      meta.appendChild(sub);
    }
    const text = sub.textContent.trim();
    if (!text.startsWith(String(year))) sub.dataset.kprYear = text ? `${year} · ` : year;
  }
  const paint = (id) => document.querySelectorAll('a.kp-poster').forEach((a) => { if (idOf(a) === id) show(a, known[id]); });

  // страница фильма пришла, кто бы её ни качал. false — это не она (вход, заглушка)
  function learn(id, html) {
    if (!html.includes('kp-dl')) return false;
    const dd = html.match(/<dt[^>]*>\s*Год[^<]*<\/dt>\s*<dd[^>]*>([\s\S]*?)<\/dd>/);
    const year = dd && dd[1].replace(/<[^>]*>/g, ' ').match(YEAR);
    if (known[id] !== (year ? +year[0] : 0)) save({ [id]: year ? +year[0] : 0 });
    if (on()) paint(id);
    return true;
  }

  // один раз: годы всех фильмов, чьи длительности уже собраны
  let base = null;
  const fromBase = () => base || (base = (async () => {
    if (GM_getValue('yearsBase') || !R.filmYears) return;
    const ids = new Map();
    for (const k of GM_listValues()) {
      const kp = k.startsWith(PREFIX) && +(GM_getValue(k) || {}).kp;
      if (kp) ids.set(k.slice(PREFIX.length), kp);
    }
    if (ids.size) {
      const found = await R.filmYears(new Set(ids.values())), more = {};
      for (const [id, kp] of ids) if (found.has(kp) && !(id in known)) more[id] = found.get(kp);
      save(more);
      Object.keys(more).forEach(paint);
    }
    GM_setValue('yearsBase', 1);
  })().catch((e) => console.info('[Kinopub: годы] база:', e.message)));   // нет базы: спросим сайт

  // ---------- очередь к сайту ----------
  const line = new Set();
  let running = false;
  const see = new IntersectionObserver((list) => {
    for (const x of list) if (x.isIntersecting) line.add(x.target); else line.delete(x.target);
    run();
  });
  document.addEventListener('kp-softnav:load', () => { shut = false; });
  async function run() {
    if (running) return;
    running = true;
    try {
      await fromBase();
      while (line.size && !shut && on()) {
        const card = line.values().next().value, id = idOf(card);
        line.delete(card);
        see.unobserve(card);
        if (id in known || !card.isConnected) continue;
        if (R.calm) await R.calm();   // идёт фильм — ждём
        if (!(await load(card, id, true))) shut = true;
        await new Promise((ok) => setTimeout(ok, PAUSE));
      }
    } finally { running = false; }
  }

  // новая карточка на странице
  function card(a, id) {
    if (!on() || !a.matches('a.kp-poster')) return;
    const own = a.dataset.span || +a.dataset.year;   // span — годы сериала из базы
    if (own || id in known) show(a, own || known[id]);
    else if (id) see.observe(a);
  }
  return { card, learn };
})();
