//! Копия «Моей карты»: файл на диске и свои снимки в хранилище скрипта. Всё личное, накопленное человеком: фильмы карты
//! и снятые отметки (текущей учётной записи), «Кладбище», «Скрыть лишнее», «на Kinopub нет». Кэшей и базы здесь нет.
//! Загрузка и возврат только объединяют: имеющееся не пропадает. На Kinopub отсюда ничего не уходит.
//! В файле нет адреса сайта, логина, cookies: номера фильмов, названия, годы и времена.
//! Снимки: 'bk.i:<логин>' = [{ id, t, day, n, g, h, why }], сам снимок 'bk.s:<логин>:<id>' = { z, d } (gzip в base64). Не больше трёх.
//! Всё это считается только по действию: изменение данных, открытие карты, кнопка.
const rikiBackup = (() => {
  const FORMAT = 'riki-kinopub-my-films', VERSION = 1, KEEP = 3;
  const MAX_FILE = 10e6, MAX_ITEMS = 20000, TEXT = 300, FAR_TIME = 4e12;
  const FILM_KEY = /^k?\d{1,12}$/, SITE_ID = /^\d{1,12}$/;
  const graveStore = () => R.gm('cat.');
  const isObj = (x) => !!x && typeof x === 'object' && !Array.isArray(x);
  const clone = (x) => JSON.parse(JSON.stringify(x));
  const two = (n) => String(n).padStart(2, '0');
  const dayOf = (t) => { const d = new Date(t); return d.getFullYear() + '-' + two(d.getMonth() + 1) + '-' + two(d.getDate()); };
  const dateText = (t) => new Date(t).toLocaleDateString('ru-RU', { day: 'numeric', month: 'long', year: 'numeric' });
  const stampText = (t) => new Date(t).toLocaleString('ru-RU', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  const films = (n) => n + (n % 10 === 1 && n % 100 !== 11 ? ' фильм' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? ' фильма' : ' фильмов');

  // ---------- что есть сейчас ----------
  const cut300 = (v) => String(v || '').slice(0, TEXT);
  function graves() {
    const g = graveStore(), out = new Map();
    for (const k of g.GM_listValues()) {
      if (!k.startsWith('g.')) continue;
      const x = g.GM_getValue(k);
      if (isObj(x) && x.t > 0) out.set(k.slice(2), x);
    }
    return out;
  }
  const savedCut = () => { const x = GM_getValue('cut'); return isObj(x) ? { ...filmsCutClean(x), t: +x.t || 0 } : null; };
  const cutSet = (c) => !!c && !!filmsCutKey({ ...c, on: true });
  // full: постеры как есть (свой снимок). В файл уходит только путь на самом сайте: полный адрес его выдал бы
  function gather(full) {
    const d = rikiMyFilms.raw();
    const list = Object.entries(d.f).filter((e) => Array.isArray(e[1])).map(([id, x]) => ({
      id, title: cut300(x[0]), sub: cut300(x[1]), year: +x[2] || 0, kp: +x[3] || 0, added: +x[4] || 0, site: +x[5] || 0, checked: +x[6] || 0, back: +x[7] || 0,
    }));
    const removed = {};
    for (const [k, v] of Object.entries(d.x)) if (v) removed[k] = v > 1 ? v : 1;
    const graveyard = [...graves()].map(([id, x]) => {
      const poster = String(x.poster || ''), keep = full || /^\/(?![/\\])/.test(poster);
      return { id, t: x.t, title: cut300(x.title), sub: cut300(x.sub), off: x.off ? 1 : 0, ...(keep && poster ? { poster } : {}) };
    });
    return { films: list, removed, serials: Object.keys(d.s), graveyard, cut: savedCut(), absent: Object.entries(readSite()).filter((e) => !e[1][1]).map(([kp, v]) => [+kp, v[0]]) };
  }
  const size = (data) => data.films.length + data.graveyard.filter((x) => !x.off).length;

  // ---------- проверка чужих данных: собираем всё заново, из разобранного не берём ни одного объекта ----------
  const bad = () => { throw new Error('bad'); };
  const str = (v) => (v === undefined ? '' : typeof v === 'string' && v.length <= TEXT ? v : bad());
  const int = (v, min, max) => (v === undefined ? 0 : Number.isInteger(v) && v >= min && v <= max ? v : bad());
  // время из будущего не должно побеждать всё подряд
  const time = (v) => Math.min(int(v, -1, FAR_TIME), Date.now() + 864e5);
  const key = (v, re) => (typeof v === 'string' && re.test(v) ? v : bad());
  const arr = (v) => (v === undefined ? [] : Array.isArray(v) && v.length <= MAX_ITEMS ? v : bad());
  const rec = (v) => (isObj(v) ? v : bad());
  function clean(o, own) {
    const out = { films: [], removed: {}, serials: [], graveyard: [], cut: null, absent: [] };
    if (!Array.isArray(o.films)) bad();
    for (const x of arr(o.films)) {
      rec(x);
      out.films.push({ id: key(x.id, FILM_KEY), title: str(x.title), sub: str(x.sub), year: int(x.year, 0, 2200), kp: int(x.kp, 0, 1e12), added: time(x.added), site: int(x.site, 0, 3), checked: time(x.checked), back: time(x.back) });
    }
    const removed = o.removed === undefined ? {} : rec(o.removed), keys = Object.keys(removed);
    if (keys.length > MAX_ITEMS * 2) bad();
    for (const k of keys) out.removed[key(k, FILM_KEY)] = time(removed[k]);
    out.serials = arr(o.serials).map((v) => key(v, SITE_ID));
    for (const x of arr(o.graveyard)) {
      rec(x);
      let poster = x.poster === undefined ? '' : typeof x.poster === 'string' && x.poster.length <= 1000 ? x.poster : bad();
      if (!own && !/^\/(?![/\\])/.test(poster)) poster = '';
      out.graveyard.push({ id: key(x.id, SITE_ID), t: time(x.t), title: str(x.title), sub: str(x.sub), off: x.off ? 1 : 0, poster });
    }
    if (o.cut !== undefined && o.cut !== null) out.cut = { ...filmsCutClean(rec(o.cut)), t: time(o.cut.t) };
    for (const x of arr(o.absent)) { if (!Array.isArray(x)) bad(); out.absent.push([int(x[0], 1, 1e12), time(x[1])]); }
    return out;
  }
  // { data, saved } или { error: текст для человека }
  function parse(text) {
    if (typeof text !== 'string' || text.length > MAX_FILE) return { error: 'Файл слишком большой для копии «Моей карты». Ничего не изменено.' };
    let o;
    try { o = JSON.parse(text); } catch (e) { return { error: 'Файл повреждён: прочитать не получилось. Ничего не изменено.' }; }
    if (!isObj(o) || o.format !== FORMAT) return { error: 'Это не копия «Моей карты». Ничего не изменено.' };
    if (Number.isInteger(o.version) && o.version > VERSION) return { error: 'Файл сохранён более новой версией. Обновите скрипт и загрузите ещё раз. Ничего не изменено.' };
    try {
      if (o.version !== VERSION || !isObj(o.data)) bad();
      return { data: clean(o.data), saved: typeof o.saved === 'string' ? Date.parse(o.saved) || 0 : 0 };
    } catch (e) { return { error: 'Файл повреждён: в нём не то, что должно быть. Ничего не изменено.' }; }
  }

  // ---------- объединение ----------
  const when = (x) => Math.max(x[4] || 0, x[6] > 0 ? x[6] : 0, x[7] || 0);
  // d — свежая запись карты, правится на месте. restore: возврат снимка, снятое после него возвращается, чужие снятия не переносятся
  function mergeFilms(d, data, restore, stats) {
    const byKp = new Map();
    for (const [k, x] of Object.entries(d.f)) if (Array.isArray(x) && x[3]) byKp.set(x[3], k);
    let changed = false;
    for (const f of data.films) {
      const k = Array.isArray(d.f[f.id]) ? f.id : f.kp ? byKp.get(f.kp) : undefined;
      // «не подтверждено этим сайтом» (-1): такую отметку страница без флажка не гасит
      const checked = f.site === 1 ? -1 : 0;
      if (k !== undefined) {
        stats.have++;
        const x = d.f[k], theirs = [f.title, f.sub, f.year, f.kp, f.added, f.site, f.checked, f.back];
        const newer = when(theirs) > when(x), next = x.slice(0);
        while (next.length < 7) next.push(0);
        for (let i = 0; i < 4; i++) if ((newer && theirs[i]) || !next[i]) next[i] = theirs[i];
        if (f.added > 0 && (!next[4] || f.added < next[4])) next[4] = f.added;
        if (newer && f.site !== x[5]) { next[5] = f.site; next[6] = checked; }
        // номер на сайте стал известен
        const to = k[0] === 'k' && f.id[0] !== 'k' && !d.f[f.id] ? f.id : k;
        if (to !== k || next.join('\u0001') !== x.join('\u0001')) {
          delete d.f[k];
          d.f[to] = next;
          if (next[3]) byKp.set(next[3], to);
          changed = true;
        }
        continue;
      }
      if (d.s[f.id]) continue;
      const marks = [f.id, f.kp ? 'k' + f.kp : ''].filter((m) => m && d.x[m]);
      let back = 0;
      if (marks.length) {
        // снято здесь: вернёт только более поздняя отметка. Время старых снятий неизвестно — они сильнее
        const at = Math.max(...marks.map((m) => (d.x[m] > 1 ? d.x[m] : 0)));
        if (!restore && !(at && when([0, 0, 0, 0, f.added, 0, f.checked, f.back]) > at)) { stats.stays++; continue; }
        if (restore) { stats.revived++; back = Date.now(); }
        for (const m of marks) delete d.x[m];
      }
      const x = [f.title, f.sub, f.year, f.kp, f.added || Date.now(), f.site, checked];
      if (back || f.back) x.push(back || f.back);
      d.f[f.id] = x;
      if (f.kp) byKp.set(f.kp, f.id);
      stats.add++;
      changed = true;
    }
    for (const id of data.serials) if (!d.s[id] && !d.f[id]) { d.s[id] = 1; changed = true; }
    // чужое снятие запоминаем, только если такого фильма здесь нет: имеющееся не убираем
    if (!restore) {
      for (const [k, t] of Object.entries(data.removed)) {
        if (d.f[k] || (k[0] === 'k' && byKp.has(+k.slice(1)))) continue;
        const v = Math.max(t > 1 ? t : 1, +d.x[k] || 0);
        if (d.x[k] !== v) { d.x[k] = v; changed = true; }
      }
    }
    return changed;
  }
  function plan(data, restore) {
    const stats = { add: 0, have: 0, stays: 0, revived: 0, buried: 0, unburied: 0, absent: 0, cut: false };
    const d = clone(rikiMyFilms.raw());
    mergeFilms(d, data, restore, stats);
    const grave = [], mine = graves();
    for (const g of data.graveyard) {
      const cur = mine.get(g.id);
      if (cur && (restore || !(g.t > cur.t))) continue;
      const next = { t: g.t || 1, title: g.title || (cur && cur.title) || '', sub: g.sub || (cur && cur.sub) || '', poster: g.poster || (cur && cur.poster) || '' };
      if (g.off) next.off = 1;
      grave.push([g.id, next]);
      if (!g.off && (!cur || cur.off)) stats.buried++;
      if (g.off && cur && !cur.off) stats.unburied++;
    }
    const now = savedCut();
    let newCut = null;
    if (cutSet(data.cut) && (!cutSet(now) || (!restore && now.t && data.cut.t > now.t))) { const { t, ...rest } = data.cut; newCut = rest; }
    stats.cut = !!newCut && (!now || filmsCutKey({ ...newCut, on: true }) !== filmsCutKey({ ...now, on: true }) || newCut.on !== now.on);
    const onsite = readSite(), absent = [];
    for (const [kp, t] of data.absent) {
      const cur = onsite[kp];
      if (Date.now() - t >= SITE_TTL[0] || (cur && cur[0] >= t)) continue;
      absent.push([kp, t]);
      if (!cur || cur[1]) stats.absent++;
    }
    return { stats, grave, cut: newCut, absent };
  }
  // прежнее сначала уходит в снимок; дальше всё считается заново по свежему хранилищу
  async function apply(data, restore) {
    await snapshot(restore ? 'перед возвратом' : 'перед загрузкой файла');
    const p = plan(data, restore);
    rikiMyFilms.change((d) => mergeFilms(d, data, restore, { add: 0, have: 0, stays: 0, revived: 0 }));
    if (p.grave.length) {
      const g = graveStore();
      for (const [id, x] of p.grave) g.GM_setValue('g.' + id, x);
      g.GM_setValue('rev', { id: '*', t: Date.now() });
      if (R.graveReload) R.graveReload();
    }
    if (p.absent.length) {
      const all = readSite();
      for (const [kp, t] of p.absent) all[kp] = [t, 0];
      siteStore.GM_setValue('onsite', all);
    }
    R.changed();
    if (p.cut) cut.set(p.cut);
    rikiMyFilms.tell();
    return p.stats;
  }

  // ---------- снимки ----------
  async function pack(text) {
    try {
      const bytes = new Uint8Array(await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer());
      let s = '';
      for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
      return { z: 1, d: btoa(s) };
    } catch (e) { return { z: 0, d: text }; }
  }
  async function unpack(x) {
    if (!x.z) return x.d;
    const bytes = Uint8Array.from(atob(x.d), (c) => c.charCodeAt(0));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  const hashText = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619); return (h >>> 0) + ':' + s.length; };
  const indexOf = (login) => { const x = GM_getValue('bk.i:' + login); return Array.isArray(x) ? x.filter((e) => e && e.id) : []; };
  const list = () => indexOf(rikiMyFilms.account()).sort((a, b) => b.t - a.t);
  // Единственный намного больший остальных не вытесняется: случайное опустошение не съест хорошие копии
  function rotate(idx) {
    const out = [];
    idx.sort((a, b) => a.t - b.t);
    while (idx.length > KEEP) {
      const sizes = idx.map((e) => e.n + e.g), top = sizes.indexOf(Math.max(...sizes));
      const second = Math.max(...sizes.filter((x, i) => i !== top));
      const spare = sizes[top] >= 10 && sizes[top] > 2 * second ? idx[top] : null;
      out.push(...idx.splice(idx.findIndex((e) => e !== spare), 1));
    }
    return out;
  }
  // why: пустая строка — ежедневный. Данные берутся сразу (дальше их могут менять), запись после сжатия
  async function store(login, data, why, replace) {
    const text = JSON.stringify(data), h = hashText(text), t = Date.now();
    const newest = () => indexOf(login).sort((a, b) => b.t - a.t)[0];
    if (newest() && newest().h === h) return;
    const packed = await pack(text);
    // соседняя вкладка могла успеть свой
    const idx = indexOf(login).filter((e) => e.id !== replace);
    if ((newest() && newest().h === h) || (!why && idx.some((e) => !e.why && e.day === dayOf(t)))) return;
    const id = t + '-' + Math.random().toString(36).slice(2, 6);
    GM_setValue('bk.s:' + login + ':' + id, packed);
    const old = indexOf(login).filter((e) => e.id === replace);
    idx.push({ id, t, day: dayOf(t), n: data.films.length, g: data.graveyard.filter((x) => !x.off).length, h, why });
    const gone = rotate(idx).concat(old);
    GM_setValue('bk.i:' + login, idx);
    for (const e of gone) GM_deleteValue('bk.s:' + login + ':' + e.id);
  }
  const report = (e) => console.warn('[Kinopub: копия] снимок не записался:', e && e.message);
  function snapshot(why) {
    try {
      const login = rikiMyFilms.account(), data = gather(true);
      if (!size(data)) return Promise.resolve();
      return store(login, data, why).catch(report);
    } catch (e) { report(e); return Promise.resolve(); }
  }
  // не чаще раза в день: зовётся ДО изменения. grow: после сбора или с открытой картой — сегодняшний заменить, если стало больше
  const done = {};
  function touch(grow) {
    try {
      const login = rikiMyFilms.account(), today = dayOf(Date.now());
      if (!grow && done[login] === today) return;
      const mine = indexOf(login).find((e) => !e.why && e.day === today);
      if (mine && !grow) { done[login] = today; return; }
      const data = gather(true);
      if (!size(data) || (mine && size(data) <= mine.n + mine.g)) return;
      done[login] = today;
      store(login, data, '', mine && mine.id).catch(report);
    } catch (e) { report(e); }
  }
  async function read(id) {
    const x = GM_getValue('bk.s:' + rikiMyFilms.account() + ':' + id);
    if (!x) return null;
    try { return clean(JSON.parse(await unpack(x)), true); } catch (e) { console.warn('[Kinopub: копия] снимок не читается:', e && e.message); return null; }
  }

  // ---------- файл ----------
  const lastKey = () => 'bk.file:' + rikiMyFilms.account();
  function fileText() { return JSON.stringify({ format: FORMAT, version: VERSION, saved: new Date().toISOString(), data: gather(false) }, null, 1); }
  function save() {
    const a = D.createElement('a'), url = URL.createObjectURL(new Blob([fileText()], { type: 'application/json' }));
    a.href = url;
    a.download = 'kinopub-moi-filmy-' + dayOf(Date.now()) + '.json';
    a.click();   // не в документе: переходы сайта этот щелчок не увидят
    setTimeout(() => URL.revokeObjectURL(url), 30000);
    GM_setValue(lastKey(), { t: Date.now() });
  }
  function lastLine() {
    const x = GM_getValue(lastKey());
    if (!x || !(x.t > 0)) return 'В файл ещё не сохраняли.';
    const n = Object.values(rikiMyFilms.raw().f).filter((v) => Array.isArray(v) && v[4] > x.t).length;
    return `Последний раз сохраняли в файл ${dateText(x.t)}. ${n ? 'С тех пор добавилось: ' + films(n) + '.' : 'С тех пор новых фильмов нет.'}`;
  }

  // ---------- панель на «Моей карте» ----------
  let state = { msg: '', ask: null }, view = null;
  const reset = () => { state = { msg: '', ask: null }; view = null; };
  const btn = (cls, text, run) => { const b = el('button', 'btn btn-sm ' + cls, text); b.type = 'button'; b.addEventListener('click', (e) => { if (e.isTrusted) run(e); }); return b; };
  const summary = (s, restore) => [
    restore ? `Вернётся фильмов: ${s.add}.` : `Добавится фильмов: ${s.add}. Уже есть: ${s.have}.`,
    s.revived ? `Из них вы потом снимали: ${s.revived}.` : '',
    s.stays ? `Снятые вами не вернутся: ${s.stays}.` : '',
    s.buried ? `Добавится в «Кладбище»: ${s.buried}.` : '',
    s.unburied ? `Вернутся из «Кладбища»: ${s.unburied}.` : '',
    s.cut ? 'Настройка «Скрыть лишнее» будет взята из копии.' : '',
    s.absent ? `Пометок «на Kinopub нет»: ${s.absent}.` : '',
    !restore ? '' : 'Добавленное позже останется.',
  ].filter(Boolean).join(' ');
  const anything = (p) => p.stats.add || p.grave.length || p.cut || p.absent.length;
  function offer(data, restore, title) {
    const p = plan(data, restore);
    state.msg = '';
    state.ask = { data, restore, title, text: summary(p.stats, restore), empty: !anything(p) };
    paint();
  }
  async function confirm() {
    const a = state.ask;
    if (!a || a.busy) return;
    a.busy = true;
    paint();
    try {
      const s = await apply(a.data, a.restore);
      state.msg = a.restore ? `Готово: вернулось фильмов — ${s.add}.` : `Готово: добавилось фильмов — ${s.add}.`;
    } catch (e) {
      console.warn('[Kinopub: копия] не получилось:', e && e.message);
      state.msg = 'Не получилось. Откройте карту заново и попробуйте ещё раз.';
    }
    state.ask = null;
    paint();
  }
  async function pick(file) {
    state.ask = null;
    let r;
    if (file.size > MAX_FILE) r = { error: 'Файл слишком большой для копии «Моей карты». Ничего не изменено.' };
    else { try { r = parse(await file.text()); } catch (e) { r = { error: 'Файл не прочитался. Ничего не изменено.' }; } }
    if (r.error) { state.msg = r.error; paint(); return; }
    offer(r.data, false, `В файле ${films(r.data.films.length)}${r.saved ? ', сохранён ' + dateText(r.saved) : ''}.`);
  }
  function paint() {
    if (!view || !view.isConnected) return;
    const input = el('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.hidden = true;
    input.addEventListener('change', (e) => { if (e.isTrusted && input.files[0]) pick(input.files[0]); });
    const acts = el('div', 'kpr-mm-bk-acts');
    acts.append(btn('btn-primary', 'Сохранить в файл', () => { save(); state.msg = 'Файл сохранён в «Загрузки».'; state.ask = null; paint(); }),
      btn('btn-secondary', 'Загрузить из файла', () => input.click()), input);
    const status = el('p', 'kpr-mm-bk-msg', state.msg);
    status.setAttribute('role', 'status');
    const nodes = [el('p', 'kpr-mm-intro', 'Ваши отметки хранятся только в этом браузере. Сохраните их в файл, чтобы не потерять.'), el('p', 'kpr-mm-sub kpr-mm-bk-last', lastLine()), acts, status];
    const a = state.ask;
    if (a) {
      const box = el('div', 'kpr-mm-bk-ask');
      box.append(el('b', '', a.title), el('p', '', a.empty ? 'Всё это у вас уже есть, добавлять нечего.' : a.text));
      const row = el('div', 'kpr-mm-bk-acts');
      if (!a.empty) { const go = btn('btn-primary', a.restore ? 'Вернуть' : 'Загрузить', confirm); go.disabled = !!a.busy; row.append(go); }
      row.append(btn('btn-secondary', a.empty ? 'Закрыть' : 'Отмена', () => { state.ask = null; paint(); }));
      box.append(row);
      nodes.push(box);
    }
    const snaps = list(), sec = el('div', 'kpr-mm-sec');
    sec.append(el('h3', '', 'Вернуть, как было'));
    if (!snaps.length) sec.append(el('p', 'kpr-mm-sub', 'Пока возвращать нечего. Скрипт сам запоминает три последних состояния, не чаще раза в день.'));
    for (const s of snaps) {
      const row = el('div', 'kpr-mm-bk-snap'), label = stampText(s.t);
      row.append(el('span', '', `${label} · ${films(s.n)}${s.why ? ' · ' + s.why : ''}`),
        btn('btn-secondary', 'Вернуть', async () => {
          const data = await read(s.id);
          if (data) offer(data, true, `Копия от ${label}: ${films(data.films.length)}.`);
          else { state.msg = 'Эта копия не читается.'; paint(); }
        }));
      sec.append(row);
    }
    nodes.push(sec);
    view.replaceChildren(...nodes);
  }
  function panel(body) {
    view = el('div');
    body.append(view);
    paint();
  }

  R.backupTouch = () => touch();   // «Кладбище» живёт в другом модуле

  return { touch, snapshot, panel, reset, parse, plan, apply, fileText, list, read, lastLine };
})();
