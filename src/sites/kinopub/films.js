//! Общее для «Похожих» и раздела «База фильмов»: база (расчёт в Worker), ссылка на поиск сайта и постеры (карточка фильма — site-cards.js).
//! Сборщик ставит файл после src/shared/filmdb.js и перед similar.js и base.js: имена у них общие.
const D = document;
const FILM_PAGE = /*@addr kp.viewStartIdRe*/;
const CSS = `
/*@include card.css*/
/*@include similar.css*/
/*@include episodes.css*/
/*@include base.css*/
/*@include filmmap.css*/
/*@include ideas.css*/
/*@include mymap.css*/
/*@include mymap-views.css*/
/*@include news.css*/`;
const el = (tag, cls, txt) => { const n = D.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };
const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
/*@include ../../shared/clock.js*/
// «1 сезон, 2 сезона, 5 сезонов»
const plural = (n, a, b, c) => (n % 10 === 1 && n % 100 !== 11 ? a : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? b : c);
let styled = false;
const style = () => { if (!styled) { styled = true; GM_addStyle(CSS); } };

// ---------- база ----------
// пока идёт фильм, не качаем и не считаем. Опросом: событие pause от убранного со страницы видео не приходит
const playing = () => [...D.querySelectorAll('video')].some((v) => !v.paused && !v.ended);
const HUSH = ['pause', 'ended', 'emptied', 'kp-softnav:load'];
async function calm() {
  // ждём событий; редкий таймер — на случай, когда video убрали со страницы и его события до нас не доходят
  while (playing()) {
    await new Promise((done) => {
      const wake = () => { for (const type of HUSH) D.removeEventListener(type, wake, true); clearTimeout(timer); done(); };
      for (const type of HUSH) D.addEventListener(type, wake, true);
      const timer = setTimeout(wake, 5000);
    });
  }
}
const idle = () => new Promise((ok) => (window.requestIdleCallback ? window.requestIdleCallback(ok, { timeout: 2000 }) : setTimeout(ok, 50)));
const db = rikiFilmDb({ calm });
// для годов на постерах (years.js в другом модуле): номера Кинопоиска -> годы, без разбора всей базы
R.calm = calm;
R.filmYears = async (kps) => {
  const { films } = await db.texts();
  await calm();
  await idle();
  return new Map(JSON.parse(films).f.filter((r) => kps.has(r[0]) && Number.isInteger(r[1])).map((r) => [r[0], r[1]]));
};
// «Отсечка»: один экземпляр на весь раздел, «Похожие» и карту
// что человек искал на сайте из базы: { номер КП: [когда, нашёлся] }. Не найденное «Моя карта» месяц не советует, в базе оно с пометкой
// есть на сайте — помним неделю, нет — месяц; запись: [когда, есть, номер на сайте, просмотрен]
const SITE_TTL = [30 * 864e5, 7 * 864e5];
const siteStore = R.gm('sm.');
function readSite() {
  const o = siteStore.GM_getValue('onsite'), out = {};
  for (const [kp, v] of Object.entries(o && typeof o === 'object' ? o : {})) if (Array.isArray(v) && Date.now() - v[0] < SITE_TTL[v[1] ? 1 : 0]) out[kp] = v;
  return out;
}
const absent = () => Object.entries(readSite()).filter((x) => !x[1][1]).map((x) => +x[0]).sort((a, b) => a - b);
const cut = createCut((() => {
  const g = R.gm('sm.');
  return { get: () => g.GM_getValue('cut'), set: (v) => g.GM_setValue('cut', { ...v, t: Date.now() }) };   // t: при загрузке копии побеждает более поздняя
})());
function noteSite(kp, found, id, seen) {
  const all = readSite(), was = all[kp];
  all[kp] = found ? [Date.now(), 1, String(id || (was && was[2]) || ''), seen ? 1 : 0] : [Date.now(), 0];
  siteStore.GM_setValue('onsite', all);
}
const cutKey = () => filmsCutKey(cut.get());
// всё ниже до workerCode нужно и в Worker, и на странице: функции ни на что снаружи не ссылаются, в Worker идёт их текст
const summary = (filmsText) => { const d = JSON.parse(filmsText), shows = d.shows || []; return { kps: d.f.concat(shows).map((r) => r[0]), shows: shows.length }; };
// «Моя карта» только про фильмы, а в internals() базы лежат и сериалы (у их строк больше полей)
const attach = (core, graph, views) => {
  let own = null;
  const films = () => own || (own = (() => { const it = core.internals(); return { ...it, row: new Map([...it.row].filter((x) => x[1].length <= 9)) }; })());
  core.graph = (q) => graph(films(), q);
  core.views = (q) => views(films(), q, graph);
  return core;
};
// метка готового ответа: отсечка и какие дополнения взяты (ideas-data.js)
const markKey = async () => cutKey() + (await extras.stamp());

// текст Worker: сама функция расчёта и приём вопросов. Первым сообщением приходят тексты базы
const workerCode = () => `const core = ${rikiFilmCore};
const graph = ${rikiMyGraph};
const views = ${rikiMyViews};
const rule = ${filmsCutRule};
const plusLib = ${rikiFilmPlus};
const read = ${rikiIdeasRead};
const ideas = ${rikiFilmIdeas};
const summary = ${summary};
const attach = ${attach};
let db = null;
onmessage = async (e) => {
const m = e.data;
try {
  let shows = 0;
  if (m.films) {
    const all = summary(m.films);
    shows = all.shows;
    const extra = await read(plusLib, m.plus, m.feel, m.made, all.kps, m.links, m.places, m.facts).catch((x) => { console.warn(x); return null; });
    db = attach(core(m.films, m.details, m.year, rule, ideas(extra), m.kind), graph, views);
  }
  postMessage({ id: m.id, r: m.op ? db[m.op](m.arg) : shows });
} catch (err) { postMessage({ id: m.id, error: String((err && err.message) || err) }); }
};`;
const year = () => new Date().getFullYear();
// ошибка самой базы (bad) отличается от ошибки Worker: первую повторять в основном потоке незачем
function inWorker(t, x, kind) {
  return new Promise((ok, fail) => {
    const url = URL.createObjectURL(new Blob([workerCode()], { type: 'text/javascript' }));
    const wait = new Map();
    let worker = null, n = 0, timer = 0;
    const close = () => { clearTimeout(timer); if (worker) worker.terminate(); URL.revokeObjectURL(url); };
    const broken = (why) => { close(); const e = new Error(why); fail(e); for (const [, no] of wait.values()) no(e); wait.clear(); };
    const ask = (op, arg, more) => new Promise((done, no) => { wait.set(++n, [done, no]); worker.postMessage(Object.assign({ id: n, op, arg }, more)); });
    try { worker = new Worker(url); } catch (e) { broken('Worker запрещён: ' + e.message); return; }
    worker.onerror = (e) => { e.preventDefault(); broken('Worker не запустился'); };
    worker.onmessage = (e) => {
      const w = wait.get(e.data.id);
      if (!w) return;
      wait.delete(e.data.id);
      if (e.data.error) w[1](Object.assign(new Error(e.data.error), { bad: true })); else w[0](e.data.r);
    };
    timer = setTimeout(() => broken('Worker молчит'), 20000);
    ask(null, null, { films: t.films, details: t.details, year: year(), kind, plus: x.plus, feel: x.feel, links: x.links, places: x.places, facts: x.facts, made: x.made }).then(
      (shows) => { clearTimeout(timer); ok({ ask, close, made: t.made, shows }); },
      (e) => { close(); fail(e); });
  });
}
async function inPage(t, x, kind) {
  await idle();
  let core, shows;
  try {
    const all = summary(t.films);
    shows = all.shows;
    const extra = await rikiIdeasRead(rikiFilmPlus, x.plus, x.feel, x.made, all.kps, x.links, x.places, x.facts).catch((e) => { console.warn(e); return null; });
    core = attach(rikiFilmCore(t.films, t.details, year(), filmsCutRule, rikiFilmIdeas(extra), kind), rikiMyGraph, rikiMyViews);
  } catch (e) { throw Object.assign(e, { bad: true }); }
  return { ask: async (op, arg) => { await idle(); return core[op](arg); }, close: () => { core = null; }, made: t.made, shows };
}
// разобранная база: спрашивать ask(), после себя звать close(). more — можно качать дополнения (только раздел).
// kind — 'film' | 'series' | 'all'; shows — сколько в базе сериалов всего
async function engine(more, kind = 'film') {
  const base = await parsed(more, kind);
  // сначала оценки: отсечка может резать по ним
  const marks = more ? await extras.ratings() : await extras.cached();
  if (marks) await base.ask('ratings', marks);
  if (cutKey()) await base.ask('cut', cut.get());
  return base;
}
async function parsed(more, kind) {
  const t = await db.texts();
  await calm();
  const x = await extras.texts(t.made, more);
  await calm();
  try {
    try { return await inWorker(t, x, kind); } catch (e) {
      if (e.bad) throw e;
      console.info('[Kinopub: похожие] считаю на странице:', e.message);
      await calm();
      return await inPage(t, x, kind);
    }
  } catch (e) { if (e.bad) await db.drop(); throw e; }
}
// готовый ответ годится, пока отсечка и дополнения те же
const fresh = (hit, key) => !!hit && (hit.cut || '') === key;
// ответ по фильму: из кэша или расчётом (по одному за раз)
let chain = Promise.resolve();
function compute(kp, kind) {
  const next = chain.then(async () => {
    const hit = await db.result(kp);
    let key = await markKey();
    if (fresh(hit, key)) return hit;
    await calm();
    const base = await engine(false, kind);
    try {
      key = await markKey();   // пока разбирали, дополнения могли появиться
      const r = Object.assign(await base.ask('film', kp), { cut: key });
      await db.keep(kp, base.made, r);
      return r;
    } finally { base.close(); }
  });
  chain = next.catch(() => {});
  return next;
}

// ---------- страница фильма ----------
// только по номеру: по названию ответ базы неуверенный. Ссылка в комментарии может вести на любой фильм — не берём
function pageKp(main) {
  const links = [...main.querySelectorAll('a[href*="kinopoisk.ru/film/"], a[href*="kinopoisk.ru/series/"]')];
  const link = links.find((a) => a.closest('.kp-dl')) || links.find((a) => !a.closest('[class*="comment" i], [id*="comment" i]'));
  const num = link && link.getAttribute('href').match(/kinopoisk\.ru\/(?:film|series)\/(\d+)/);
  return num ? +num[1] : 0;
}

// ---------- ссылки и постеры ----------
// ссылка на поиск сайта; относительная, поэтому годится для любого адреса Kinopub
function searchHref(f) {
  // номер на сайте уже известен — сразу в фильм
  const known = f.kp && readSite()[f.kp];
  if (known && known[1] && /^\d+$/.test(known[2])) return new URL('/item/view/' + known[2], location.origin).pathname;
  if (known && !known[1]) return kpPage(f.kp);   // на сайте его нет: поиск показал бы пустоту
  const hint = new URLSearchParams({ kpy: f.year });
  if (f.orig && f.orig !== f.ru) hint.set('kpo', f.orig);
  if (f.show) hint.set('kps', '1');   // ищем сериал, а не фильм
  hint.set('kpx', '1');   // прыгать только при точном годе и названии
  // для search-jump.js и absent.js: о каком фильме базы спрашивали
  hint.set('kpid', f.kp);
  hint.set('kpn', f.ru || f.orig);
  return /*@addr kp.search*/ + '?' + new URLSearchParams({ query: kpFind.query(f.ru, f.orig) }) + '#' + hint;
}
const kpPage = (kp) => /*@addr ext.kpFilm*/ + kp + '/';
// новая вкладка: карта или список остаются как были; noreferrer — адрес зеркала чужим сайтам не сообщаем
const newTab = (a) => { a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
// ссылка на фильм базы: фильм или поиск на сайте, а если его там нет — Кинопоиск в новой вкладке
function filmLink(a, f) {
  a.href = searchHref(f);
  if (a.origin !== location.origin) newTab(a);
}
// сколько оставить под картой до низа окна: нижнее поле страницы (на узких в нём нижняя панель сайта), иначе лишняя прокрутка
const below = (node) => Math.max(8, parseFloat(getComputedStyle(node.closest('.kp-main') || node).paddingBottom) || 0);
// постер Кинопоиска по номеру; нет там (или заглушка 208x304) — картинка убирается
function posterImg() {
  const img = el('img');
  img.alt = '';
  img.decoding = 'async';
  img.referrerPolicy = 'no-referrer';   // адрес зеркала Кинопоиску не сообщаем
  img.addEventListener('load', () => { if (img.naturalWidth === 208 && img.naturalHeight === 304) img.remove(); });
  img.addEventListener('error', () => img.remove());
  return img;
}
const posterSrc = (kp) => /*@addr ext.kpImages*/ + /*@addr ext.kpCard*/ + kp + '.jpg';
// адрес раздела «База фильмов»: всё состояние в хеше
const BASE_HASH = '#riki-base';
const MY_HASH = BASE_HASH + '/my-map';   // «Моя карта»: свой лист, стоит в списке раньше раздела
const baseHash = (params) => { const s = String(new URLSearchParams(params)); return s ? BASE_HASH + '/' + s : BASE_HASH; };
// что показывать в разделе: '' — фильмы, 'series', 'all'. Живёт в адресе, keepKind не даёт потерять по пути
const baseParams = () => new URLSearchParams(location.hash.startsWith(BASE_HASH + '/') ? location.hash.slice(BASE_HASH.length + 1) : '');
const baseKind = () => { const k = baseParams().get('kind'); return k === 'series' || k === 'all' ? k : ''; };
function keepKind(hash) {
  const kind = baseKind();
  if (!kind || hash === MY_HASH || hash.startsWith(MY_HASH + '/') || !(hash === BASE_HASH || hash.startsWith(BASE_HASH + '/')) || /[/&]kind=/.test(hash)) return hash;
  return hash + (hash === BASE_HASH ? '/' : '&') + 'kind=' + kind;
}
// как называть то, что выбрано («фильм» и «сериал» склоняются одинаково)
const WORDS = {
  '': { one: 'фильм', few: 'фильма', many: 'фильмов', title: 'Фильмы', all: 'Все фильмы' },
  series: { one: 'сериал', few: 'сериала', many: 'сериалов', title: 'Сериалы', all: 'Все сериалы' },
  all: { one: 'фильм', few: 'фильма', many: 'фильмов', title: 'Фильмы и сериалы', all: 'Фильмы и сериалы' },
};
const kindWords = () => WORDS[baseKind()];
