//! Общее для «Похожих» и раздела «База фильмов»: база (расчёт в Worker), ссылка на поиск сайта и постеры (карточка фильма — site-cards.js).
//! Сборщик ставит файл после src/shared/filmdb.js и перед similar.js и base.js: имена у них общие.
const D = document;
const FILM_PAGE = /*@addr kp.viewStartIdRe*/;
const CSS = `
/*@include card.css*/
/*@include similar.css*/
/*@include base.css*/
/*@include filmmap.css*/
/*@include ideas.css*/
/*@include mymap.css*/
/*@include mymap-views.css*/
/*@include news.css*/`;
const el = (tag, cls, txt) => { const n = D.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };
const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
/*@include ../../shared/clock.js*/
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
let db = null;
onmessage = async (e) => {
const m = e.data;
try {
  if (m.films) {
    const extra = await read(plusLib, m.plus, m.feel, m.made, JSON.parse(m.films).f.map((r) => r[0])).catch((x) => { console.warn(x); return null; });
    db = core(m.films, m.details, m.year, rule, ideas(extra));
    db.graph = (q) => graph(db.internals(), q);
    db.views = (q) => views(db.internals(), q, graph);
  }
  postMessage({ id: m.id, r: m.op ? db[m.op](m.arg) : true });
} catch (err) { postMessage({ id: m.id, error: String((err && err.message) || err) }); }
};`;
const year = () => new Date().getFullYear();
// ошибка самой базы (bad) отличается от ошибки Worker: первую повторять в основном потоке незачем
function inWorker(t, x) {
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
    ask(null, null, { films: t.films, details: t.details, year: year(), plus: x.plus, feel: x.feel, made: x.made }).then(
      () => { clearTimeout(timer); ok({ ask, close, made: t.made }); },
      (e) => { close(); fail(e); });
  });
}
async function inPage(t, x) {
  await idle();
  let core;
  try {
    const extra = await rikiIdeasRead(rikiFilmPlus, x.plus, x.feel, x.made, JSON.parse(t.films).f.map((r) => r[0])).catch((e) => { console.warn(e); return null; });
    core = rikiFilmCore(t.films, t.details, year(), filmsCutRule, rikiFilmIdeas(extra));
  } catch (e) { throw Object.assign(e, { bad: true }); }
  core.graph = (q) => rikiMyGraph(core.internals(), q);
  core.views = (q) => rikiMyViews(core.internals(), q, rikiMyGraph);
  return { ask: async (op, arg) => { await idle(); return core[op](arg); }, close: () => { core = null; }, made: t.made };
}
// разобранная база: спрашивать ask(), после себя звать close(). more — можно качать дополнения (только раздел)
async function engine(more) {
  const base = await parsed(more);
  // сначала оценки: отсечка может резать по ним
  const marks = more ? await extras.ratings() : await extras.cached();
  if (marks) await base.ask('ratings', marks);
  if (cutKey()) await base.ask('cut', cut.get());
  return base;
}
async function parsed(more) {
  const t = await db.texts();
  await calm();
  const x = await extras.texts(t.made, more);
  await calm();
  try {
    try { return await inWorker(t, x); } catch (e) {
      if (e.bad) throw e;
      console.info('[Kinopub: похожие] считаю на странице:', e.message);
      await calm();
      return await inPage(t, x);
    }
  } catch (e) { if (e.bad) await db.drop(); throw e; }
}
// готовый ответ годится, пока отсечка и дополнения те же
const fresh = (hit, key) => !!hit && (hit.cut || '') === key;
// ответ по фильму: из кэша или расчётом (по одному за раз)
let chain = Promise.resolve();
function compute(kp) {
  const next = chain.then(async () => {
    const hit = await db.result(kp);
    let key = await markKey();
    if (fresh(hit, key)) return hit;
    await calm();
    const base = await engine();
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

// ---------- ссылки и постеры ----------
// ссылка на поиск сайта; относительная, поэтому годится для любого адреса Kinopub
function searchHref(f) {
  // номер на сайте уже известен — сразу в фильм
  const known = f.kp && readSite()[f.kp];
  if (known && known[1] && /^\d+$/.test(known[2])) return new URL('/item/view/' + known[2], location.origin).pathname;
  if (known && !known[1]) return kpPage(f.kp);   // на сайте его нет: поиск показал бы пустоту
  const hint = new URLSearchParams({ kpy: f.year });
  if (f.orig && f.orig !== f.ru) hint.set('kpo', f.orig);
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
