// ==UserScript==
// @name         Удар
// @namespace    rikilucy7.udar
// @version      1.4.16
// @description  Дополнение к Плееру, эксперимент: в тёмных сценах пламя из фильма выходит на чёрные полосы и мягко освещает кадр. Срабатывает редко, без огня картинка не меняется. После установки выключен: включить на странице настроек https://example.com/RikiLucy7, тогда появятся кнопка в плеере и ⌥U. При первом включении скачивает модель глубины (99 МБ). Считается на WebGPU поверх фильма, работает и без дополнения «Плеер: картинка»
// @author       RikiLucy7
// @homepageURL  https://example.com/RikiLucy7
// @match        *://*/item/view/*
// @match        *://*/popular
// @match        *://*/popular/
// @match        *://*/popular?*
// @match        *://*/new
// @match        *://*/new/
// @match        *://*/new?*
// @match        *://*/hot
// @match        *://*/hot/
// @match        *://*/hot?*
// @match        *://*/movie
// @match        *://*/movie/
// @match        *://*/movie?*
// @match        *://*/3d
// @match        *://*/3d/
// @match        *://*/3d?*
// @match        *://*/serial
// @match        *://*/serial/
// @match        *://*/serial?*
// @match        *://*/anime
// @match        *://*/anime/
// @match        *://*/anime?*
// @match        *://*/concert
// @match        *://*/concert/
// @match        *://*/concert?*
// @match        *://*/documovie
// @match        *://*/documovie/
// @match        *://*/documovie?*
// @match        *://*/docuserial
// @match        *://*/docuserial/
// @match        *://*/docuserial?*
// @match        *://*/tvshow
// @match        *://*/tvshow/
// @match        *://*/tvshow?*
// @match        *://*/sport
// @match        *://*/sport/
// @match        *://*/sport?*
// @match        *://*/favorites
// @match        *://*/favorites/
// @match        *://*/favorites?*
// @match        *://*/award
// @match        *://*/award/
// @match        *://*/award?*
// @match        *://*/plugin
// @match        *://*/plugin/
// @match        *://*/plugin?*
// @match        *://*/telegram
// @match        *://*/telegram/
// @match        *://*/telegram?*
// @match        *://*/selection
// @match        *://*/selection/
// @match        *://*/selection?*
// @match        *://*/kinoblog
// @match        *://*/kinoblog/
// @match        *://*/kinoblog?*
// @match        *://*/history
// @match        *://*/history/
// @match        *://*/history?*
// @match        *://*/favorites/view*
// @match        *://*/selection/*
// @match        *://*/history/*
// @match        *://*/watchlist/*
// @match        *://*/kinoblog/*
// @match        *://*/media/new-serial-episodes*
// @match        *://*/item/search*
// @match        https://zseek.ru/*
// @match        https://*.zseek.ru/*
// @match        https://smartkino.ru/*
// @match        https://*.smartkino.ru/*
// @match        https://sersoap.ru/*
// @match        https://*.sersoap.ru/*
// @match        https://hlamer.ru/*
// @match        https://*.hlamer.ru/*
// @match        https://krasview.ru/*
// @match        https://*.krasview.ru/*
// @match        https://qanime.ru/*
// @match        https://*.qanime.ru/*
// @match        https://example.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_listValues
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @grant        GM_openInTab
// @grant        GM_unregisterMenuCommand
// @inject-into  content
// @run-at       document-start
// @updateURL    https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/udar.user.js
// @downloadURL  https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/udar.user.js
// ==/UserScript==

/*
 * Собрано tools/build-udar.py из src/addons/udar: core, light, phys, film. Не править руками. Без «Плеера» ничего не делает.
 */

(function () {
  const CODE = function () {/*
// ======================================================================================================================
// RIKI: общие настройки всех скриптов. Источник: src/shared/settings/, сборщики вставляют его в каждый скрипт (tools/rikilib.py).
// Страница настроек: PAGE из tools/rikilib.py, по-старому https://example.com/#riki. Рисует её один из установленных скриптов, остальные присылают описания своих разделов.
//
// ХРАНЕНИЕ. У каждого скрипта своё хранилище GM, каждая настройка в нём отдельным ключом:
//   'riki:i:<скрипт>/<ключ>' | 'riki:i:shared/<ключ>' = { v: значение, t: время изменения, мс }
// Пишется только изменённая настройка. Целиком документ писать нельзя: страница, возвращённая кнопкой «Назад» (bfcache), видит старые
// значения GM и откатила бы все остальные. Вместе (на странице настроек и в строке переноса) это документ { schema: 1, items: { ключ: { v, t } } }.
// Скрипт хранит и видит только свои настройки и те общие, что назвал в shared. Полную копию держит одна «Панель» (def.panel).
// Слияние копий: у каждого ключа побеждает более позднее время.
// Раньше всё лежало одним ключом riki:doc: при запуске он раскладывается по новым, чужие записи ждут в riki:rest, пока их не заберёт «Панель».
// Настройка с полем gm привязана к родному ключу модуля (gm: 'cover'; path: 'zoom' = поле внутри объекта): модули читают и пишут
// свои ключи как раньше, а обёртки R.gm() отмечают изменение.
//
// ПРОТОКОЛ (события на document, detail = строка JSON: скрипты живут в разных мирах, общие у них только DOM и строки):
//   riki:who               «представьтесь»
//   riki:announce {proto, ui, id, name, version, def, doc}
//   riki:set {items, keep} принять значения (побеждает более позднее время); ответ riki:ack {id, n}
//   riki:action {id, key}  выполнить действие; ответ riki:done {id, key, text}
// Хозяин страницы: скрипт с наибольшим ui (у «Панели» он больше на 1000), при равенстве с меньшим id. Захват: атрибут data-riki-host на <html>.
// Пока хозяин не нарисовал страницу, чужое содержимое example.com скрыто (veil в page.js), не дольше 2 с.
// Меняя протокол, поля только добавлять: на странице встречаются скрипты с разными версиями этого файла.
//
// ОПИСАНИЕ (def): { id, name, version, order, when, icon: 'd контура 24×24', sections: [{ id, title, hint, when, fold: true (свёрнут), items: [ПУНКТ] }], shared: [ПУНКТ], roles: [{ id, title, rank, on }],
//                   was: ['старый id'] (настройки скрипта с прежним id переезжают сюда), provides: { api: [min, v] } (какие допы понимает),
//                   tabs: [{ id, title, icon, draw(api), search(api, fits), foot(api, peer) }] (свои вкладки, рисуются, только если этот
//                   скрипт хозяин; search добавляет находки в общий поиск, foot дописывает внизу страницы скрипта), panel: true (это «Панель») }
// ПУНКТ: { key, type: 'bool' | 'choice' | 'range' (min, max, step, unit, div) | 'color' ('#rrggbb') | 'text' | 'hosts' | 'urls' | 'list' | 'checks' | 'action' | 'view', def, label, hint, options: [[значение, подпись]],
//          'checks' = строка с выключателем на каждый пункт options [[значение, подпись, пояснение]]; значение = список выключенных; empty = что писать без options,
//          gm, path, live: true (действует без перезагрузки вкладки),
//          when: УСЛОВИЕ, needs: 'ключ' (короткая запись when: { on: 'ключ' }),
//          see: true | 'ключ' (пункт есть и в панели плеера, см. ниже), main: true (входит в «Только главное»),
//          run() (для action, возвращает текст ответа), placeholder }
// ВЫКЛЮЧАТЕЛЬ скрипта = настройка '<скрипт>/on'. У допов это обычный пункт с key: 'on' (действует сразу), остальным его добавляет этот модуль
//   (POWER, в announce поле power: true), у «Панели» его нет. Выключенный скрипт на сайтах заканчивается сразу после rikiInit (см. bundle в
//   tools/rikilib.py), а на example.com отвечает как обычно. Нет значения или оно испорчено = включён.
// ПОКАЗЫВАТЬ В ПЛЕЕРЕ. Пункт с see можно убрать из панели допа в плеере. Скрытые ключи лежат списком в '<скрипт>/hide' (HIDE, добавляется сам),
//   само значение и работа не меняются. Нет списка или он испорчен = видно всё. Пункт без своего выключателя (needs / when.on того же скрипта)
//   скрывается вместе с ним. type: 'view' = пункта в настройках нет, в плеере есть (кнопка, строка состояния). В панели: rikiSee в src/player/addon.js.
// Адрес страницы: PAGE (первая вкладка) и PAGE#<вкладка>/<id раздела>; на старом адресе #riki/<вкладка>/<id раздела>. Без id у раздела вместо него номер.
// Пока грузится, на PAGE стоит #riki/…: по нему просыпаются скрипты прежних версий.
// УСЛОВИЕ (when у скрипта, раздела или пункта; массив = нужны все):
//   { set: 'shared/kinopub.hosts', why }  задано непустое значение. На странице это поле показано прямо в разделе
//   { on: 'ключ' }                        включена другая настройка этого скрипта ('скрипт/ключ' для чужого)
//   { on: 'ключ', eq: значение }          у неё выбрано именно это значение
//   { script: 'id', name: 'Название', api: 1 }  установлен другой скрипт, и он понимает этот номер интерфейса (provides.api). Знает только
//                                         страница настроек, на сайтах считается выполненным. Условие у всего скрипта = доп: в списке он под главным
// Пока условие не выполнено, пункт неактивен, страница пишет причину (why или готовая фраза), а R.val() для bool возвращает false.
// ======================================================================================================================
function rikiInit(def) {
  'use strict';
  const UI = 7 + (def.panel ? 1000 : 0), PROTO = 1, SCHEMA = 1, DOC_KEY = 'riki:doc', REST_KEY = 'riki:rest', ITEM = 'riki:i:', PAGE = "https://example.com/RikiLucy7", AUTHOR = "RikiLucy7", REPO = "rikilucy7/makeover";
  const D = document;
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const rawGet = (k, d) => { try { const v = GM_getValue(k); return v === undefined ? d : v; } catch (e) { return d; } };
  const rawDel = (k) => { try { GM_deleteValue(k); } catch (e) { /* ignore *∕ } };
  const rawSet = (k, v) => { try { GM_setValue(k, v); return true; } catch (e) { return false; } };

  // ---------- документ ----------
  // MIGRATIONS[n] переводит документ со схемы n на n + 1
  const MIGRATIONS = {};
  function normDoc(d) {
    if (typeof d === 'string') { try { d = JSON.parse(d); } catch (e) { d = null; } }
    if (!isObj(d) || !isObj(d.items)) return { schema: SCHEMA, items: {} };
    let s = +d.schema || 1;
    while (s < SCHEMA && MIGRATIONS[s]) { d = MIGRATIONS[s](d); s++; }
    const items = {};
    for (const k in d.items) { const it = d.items[k]; if (isObj(it) && has(it, 'v')) items[k] = { v: it.v, t: +it.t || 1 }; }
    return { schema: Math.max(s, SCHEMA), items };
  }
  const newer = (a, b) => !b || a.t > b.t || (a.t === b.t && !same(a.v, b.v) && JSON.stringify(a.v) > JSON.stringify(b.v));

  const text = {
    id: 'string',
    encode(doc) { const b = new TextEncoder().encode(JSON.stringify(doc)); let s = ''; for (const c of b) s += String.fromCharCode(c); return 'riki1:' + btoa(s); },
    decode(str) {
      const m = /riki1:([A-Za-z0-9+/=\s]+)/.exec(String(str || ''));
      if (!m) return null;
      try {
        const d = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(m[1].replace(/\s+/g, '')), (c) => c.charCodeAt(0))));
        return isObj(d) && isObj(d.items) ? normDoc(d) : null;
      } catch (e) { return null; }
    },
  };

  // ---------- проверка значений ----------
  const hostOf = (s) => {
    s = String(s || '').trim();
    if (!s) return '';
    try { const h = new URL(/^[a-z][a-z0-9+.-]*:\/\//i.test(s) ? s : 'https://' + s).hostname.toLowerCase().replace(/^www\./, '').replace(/\.$/, ''); return /^[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(h) ? h : ''; } catch (e) { return ''; }
  };
  // адрес файла или каталога: только https или этот компьютер
  const urlOf = (s) => {
    try { const u = new URL(String(s || '').trim()); return !u.username && !u.password && (u.protocol === 'https:' || (u.protocol === 'http:' && u.hostname === '127.0.0.1')) ? u.href : ''; } catch (e) { return ''; }
  };
  // годное значение или undefined
  function check(it, v) {
    if (it.type === 'bool') return typeof v === 'boolean' ? v : undefined;
    if (it.type === 'choice') return it.options.some((o) => o[0] === v) ? v : undefined;
    if (it.type === 'range') return typeof v === 'number' && isFinite(v) ? Math.min(it.max, Math.max(it.min, v)) : undefined;
    if (it.type === 'color') return typeof v === 'string' && /^#[0-9a-f]{6}$/i.test(v) ? v.toLowerCase() : undefined;
    if (it.type === 'text') return typeof v === 'string' ? v.trim().slice(0, 500) : undefined;
    if (it.type === 'hosts') return Array.isArray(v) ? [...new Set(v.map(hostOf).filter(Boolean))].slice(0, 50) : undefined;
    if (it.type === 'urls') return Array.isArray(v) ? [...new Set(v.map(urlOf).filter((u) => u && !(it.omit || []).includes(u)))].slice(0, 20) : undefined;
    if (it.type === 'list' || it.type === 'checks') return Array.isArray(v) ? [...new Set(v.filter((x) => typeof x === 'string').map((x) => x.trim()).filter(Boolean))].slice(0, 200) : undefined;
    return undefined;
  }

  // ---------- условия ----------
  // look(полный ключ) -> { it, sec, def, v } или null; hasScript(id) -> bool. Возвращает { text, set? } или null, если всё выполнено
  const conds = (o) => [].concat((o && o.when) || [], (o && o.needs) ? { on: o.needs } : []);
  function blocked(sid, d, sec, it, look, hasScript, depth) {
    for (const c of [...conds(d), ...conds(sec), ...conds(it)]) {
      if (c.script) { const r = hasScript(c.script, c); if (r !== true) return { text: r || c.why || 'Нужен скрипт «' + (c.name || c.script) + '»' }; continue; }
      const key = c.set || c.on; if (!key) continue;
      const id = key.includes('/') ? key : sid + '/' + key, x = look(id);
      if (!x) { if (hasScript(id.split('/')[0])) continue; return { text: c.why || 'Нужен другой скрипт' }; }
      if (c.set) { if (Array.isArray(x.v) ? !x.v.length : !x.v) return { text: c.why || 'Заполните «' + x.it.label + '»', set: id }; continue; }
      const up = depth < 8 && x.def ? blocked(id.split('/')[0], x.def, x.sec, x.it, look, hasScript, depth + 1) : null;
      if (up) return up;
      if (has(c, 'eq') ? x.v !== c.eq : !x.v) return { text: c.why || 'Сначала включите «' + x.it.label + '»', on: id };
    }
    return null;
  }

  // ---------- свои настройки ----------
  const own = {};      // полный ключ документа -> пункт
  const byGm = {};     // родной ключ GM -> [полный ключ]
  for (const s of def.sections || []) for (const it of s.items) if (it.type !== 'action' && it.type !== 'view') { const id = def.id + '/' + it.key; own[id] = it; if (it.gm) (byGm[it.gm] = byGm[it.gm] || []).push(id); }
  for (const it of def.shared || []) own['shared/' + it.key] = it;
  // выключатель всего скрипта: у допа свой пункт 'on', остальным добавляем
  const POWER = { key: 'on', type: 'bool', def: true, label: 'Скрипт включён', hint: 'Выключено: на сайтах скрипт ничего не делает, настройки сохраняются. В Violentmonkey он останется включённым.' };
  def.power = !def.panel && !has(own, def.id + '/on');
  if (def.power) own[def.id + '/on'] = POWER;
  // список скрытого в панели плеера ('<скрипт>/hide'): появляется сам, если в описании есть пункты с see
  const HIDE = { key: 'hide', type: 'list', def: [], live: true };
  def.see = (def.sections || []).some((s) => s.items.some((it) => it.see));
  if (def.see) own[def.id + '/hide'] = HIDE;
  const mineId = (id) => def.panel || has(own, id) || id === 'shared/ui.theme';   // что этот скрипт хранит

  // запись скрипта с прежним id -> её новое имя здесь ('' = не наша)
  const renamed = (id, d) => { const i = id.indexOf('/'), k = d.id + '/' + id.slice(i + 1); return (d.was || []).includes(id.slice(0, i)) ? k : ''; };

  // ---------- хранилище ----------
  const normItem = (x) => (isObj(x) && has(x, 'v') ? { v: x.v, t: +x.t || 1 } : null);
  const putItem = (id, x) => rawSet(ITEM + id, x);
  const rest = () => normDoc(rawGet(REST_KEY, null)).items;
  function loadItems() {
    const items = {};
    let ids = [...Object.keys(own), 'shared/ui.theme'];
    if (def.panel) { try { ids = GM_listValues().filter((k) => k.startsWith(ITEM)).map((k) => k.slice(ITEM.length)); } catch (e) { /* ignore *∕ } }
    for (const id of ids) { const x = normItem(rawGet(ITEM + id)); if (x) items[id] = x; }
    return { schema: SCHEMA, items };
  }
  (function split() {
    const old = rawGet(DOC_KEY, null); if (!old) return;
    const items = normDoc(old).items, r = rest(); let more = false;
    for (const id in items) {
      if (!mineId(id)) { if (newer(items[id], r[id])) { r[id] = items[id]; more = true; } continue; }
      if (newer(items[id], normItem(rawGet(ITEM + id)))) putItem(id, items[id]);
    }
    if (more) rawSet(REST_KEY, { schema: SCHEMA, items: r });
    rawDel(DOC_KEY);
  })();
  if (def.was) (function moved() {   // скрипт обновился на месте прежнего: берём его настройки
    const from = Object.assign({}, rest()); let ids = [];
    try { ids = GM_listValues().filter((k) => k.startsWith(ITEM)).map((k) => k.slice(ITEM.length)); } catch (e) { /* ignore *∕ }
    for (const id of ids) if (renamed(id, def)) from[id] = normItem(rawGet(ITEM + id));
    for (const id in from) {
      const k = renamed(id, def); if (!k || !from[id] || !has(own, k)) continue;
      if (newer(from[id], normItem(rawGet(ITEM + k)))) putItem(k, from[id]);
      rawDel(ITEM + id);
    }
  })();
  const full = (key) => (has(own, def.id + '/' + key) ? def.id + '/' + key : 'shared/' + key);

  const getPath = (o, p) => { for (const k of p.split('.')) { if (!isObj(o)) return undefined; o = o[k]; } return o; };
  const setPath = (o, p, v) => { const a = p.split('.'); const l = a.pop(); for (const k of a) o = isObj(o[k]) ? o[k] : (o[k] = {}); o[l] = v; };
  const native = (it) => { const v = rawGet(it.gm); return it.path ? getPath(v, it.path) : v; };
  function writeNative(it, v) {
    if (!it.gm) return;
    if (!it.path) { if (!same(rawGet(it.gm), v)) rawSet(it.gm, v); return; }
    const o = clone(rawGet(it.gm)); const r = isObj(o) ? o : {};
    if (!same(getPath(r, it.path), v)) { setPath(r, it.path, v); rawSet(it.gm, r); }
  }

  let doc = loadItems();
  const stamp = (id) => Math.max(Date.now(), ((doc.items[id] && doc.items[id].t) || 0) + 1);
  const subs = {}, known = {};   // known: что подписчики видели в последний раз (родной ключ приходит раньше документа, по нему судить нельзя)
  const fire = (id, v) => { if (same(known[id], v)) return; known[id] = clone(v); for (const f of subs[id] || []) { try { f(v); } catch (e) { console.error('[настройки]', id, e); } } };

  // документ и родные ключи сходятся: значение из старой версии скрипта попадает в документ с самым ранним временем
  (function reconcile() {
    const put = (id, x) => { doc.items[id] = x; putItem(id, x); };
    for (const id in own) {
      const it = own[id];
      if (!it.gm) continue;
      const n = check(it, native(it)), d = doc.items[id], dv = d ? check(it, d.v) : undefined;
      if (n === undefined) { if (dv !== undefined) writeNative(it, dv); }
      else if (dv === undefined) { if (!same(n, it.def)) put(id, { v: n, t: 1 }); }
      // поле внутри объекта: модуль пишет объект целиком и мог вернуть старое значение соседнего поля, верим документу
      else if (!same(n, dv)) { if (it.path) writeNative(it, dv); else put(id, { v: n, t: stamp(id) }); }
    }
  })();

  function value(id) {
    const it = own[id]; if (!it) return undefined;
    const d = doc.items[id], v = d ? check(it, d.v) : undefined;
    if (v !== undefined) return v;
    const n = it.gm ? check(it, native(it)) : undefined;
    return n !== undefined ? n : it.def;
  }
  for (const id in own) known[id] = clone(value(id));
  // принять чужую копию; возвращает число изменений
  function merge(items) {
    doc = loadItems();   // соседняя вкладка могла записать своё
    let n = 0, bad = false; const ch = [];
    for (const id in items) {
      const x = items[id];
      if (!mineId(id) || !normItem(x) || !newer(x, doc.items[id])) continue;
      const it = own[id]; let v = x.v;
      if (it) { v = check(it, v); if (v === undefined) continue; }
      doc.items[id] = { v, t: +x.t || 1 }; n++;
      if (!putItem(id, doc.items[id])) bad = true;
      if (it) { writeNative(it, v); ch.push([id, v]); }
    }
    for (const [id, v] of ch) fire(id, v);
    return bad ? -1 : n;
  }
  // модуль записал родной ключ: отметить изменения в документе
  function touched(key) {
    doc = loadItems();
    for (const id of byGm[key] || []) {
      const it = own[id], n = check(it, native(it)); if (n === undefined) continue;
      const d = doc.items[id], cur = d ? d.v : it.def;
      if (!same(cur, n)) { doc.items[id] = { v: n, t: stamp(id) }; putItem(id, doc.items[id]); fire(id, n); }
    }
  }
  let onRemote = null;   // страница настроек: значения поменяли в другой вкладке
  const listen = (k, f) => { try { GM_addValueChangeListener(k, (n, o, v, remote) => { if (remote) f(v); }); } catch (e) { /* ignore *∕ } };
  for (const id of Object.keys(own).concat(has(own, 'shared/ui.theme') ? [] : ['shared/ui.theme'])) listen(ITEM + id, (v) => {
    const x = normItem(v); if (x) doc.items[id] = x; else delete doc.items[id];
    if (own[id]) fire(id, value(id));
    if (onRemote) onRemote();
  });

  // ---------- обёртки GM для модулей ----------
  // Объект с настройками модуль хранит целиком, и давно открытая вкладка затёрла бы новые значения своими старыми:
  // пишем только те поля, которые модуль изменил сам (сравнение с тем, что он видел в прошлый раз).
  const seen = {};
  const paths = (k) => (byGm[k] || []).filter((id) => own[id].path);
  function modGet(k, d) { const v = rawGet(k); if (paths(k).length && !has(seen, k)) seen[k] = clone(v); return v === undefined ? d : v; }
  function modSet(k, v) {
    const ps = paths(k);
    if (ps.length && isObj(v)) {
      const base = has(seen, k) ? seen[k] : rawGet(k), cur = rawGet(k), out = clone(v);
      seen[k] = clone(v);
      for (const id of ps) {
        const it = own[id], b = getPath(base, it.path), c = getPath(cur, it.path);
        if (c !== undefined && same(getPath(v, it.path), b === undefined ? it.def : b)) setPath(out, it.path, clone(c));
      }
      rawSet(k, out);
    } else rawSet(k, v);
    if (byGm[k]) touched(k);
  }
  const noop = () => {};
  function gm(p) {
    p = p || '';
    return {
      GM_getValue: (k, d) => modGet(p + k, d),
      GM_setValue: (k, v) => modSet(p + k, v),
      GM_listValues: () => { try { return GM_listValues().filter((k) => k.startsWith(p) && !k.startsWith('riki:')).map((k) => k.slice(p.length)); } catch (e) { return []; } },
      GM_deleteValue: (k) => { try { GM_deleteValue(p + k); } catch (e) { /* ignore *∕ } },
      GM_addValueChangeListener: (k, f) => { try { return GM_addValueChangeListener(p + k, (n, o, v, r) => f(k, o, v, r)); } catch (e) { return 0; } },
      GM_registerMenuCommand: noop, GM_unregisterMenuCommand: noop,   // меню модулей заменяет страница настроек
    };
  }

  // ---------- адреса ----------
  const under = (h, base) => h === base || h.endsWith('.' + base);
  const kpHosts = () => value('shared/kinopub.hosts') || [];
  const isKinopub = (h) => { h = String(h || '').toLowerCase(); return kpHosts().some((x) => under(h, x)); };   // только адреса из настроек
  const here = () => location.hostname.replace(/^www\./, '') + location.pathname.replace(/\/+$/, '');

  const top = (() => { try { return window.top === window.self; } catch (e) { return false; } })();
  const onExample = location.hostname === 'example.com' && top;
  const onPath = () => location.pathname.replace(/\/$/, '').toLowerCase() === new URL(PAGE).pathname.toLowerCase();
  const hashed = () => /^#riki(?![\w-])/.test(location.hash);
  const isRiki = () => hashed() || onPath();

  const secOf = {}; for (const s of def.sections || []) for (const it of s.items) secOf[def.id + '/' + it.key] = s;
  const ownLook = (id) => (own[id] ? { it: own[id], sec: secOf[id], def: secOf[id] ? def : null, v: value(id) } : null);
  const ownBlocked = (id) => (secOf[id] ? blocked(def.id, def, secOf[id], own[id], ownLook, () => true, 0) : null);

  const R = {
    id: def.id, version: def.version, power: def.power, url: PAGE,
    off: !!def.power && value(def.id + '/on') === false,      // выключен целиком: на сайте не делать ничего
    // доп включается на ходу: f зовётся один раз, сразу или когда его включат
    whenOn(f) { if (def.power || R.val('on') !== false) { f(); return; } let done = false; R.on('on', (v) => { if (v && !done) { done = true; f(); } }); },
    page: onExample,                                         // мы на example.com
    settings: onExample && isRiki(),                         // и открыта страница настроек
    val(key) { const id = full(key), v = value(id); return v === true && ownBlocked(id) ? false : v; },
    why: (key) => { const b = ownBlocked(full(key)); return b ? b.text : ''; },   // причина, почему настройка неактивна
    on(key, f, now) { const id = full(key); (subs[id] = subs[id] || []).push(f); if (now) f(value(id)); },
    gm, rawGet, rawSet, isKinopub, urlOf, listen,
    tab(t) { (def.tabs = def.tabs || []).push(t); },     // своя вкладка на странице настроек
    kinopub: () => kpHosts()[0] || '',                       // основной адрес для ссылок
    nativePage: () => (value('shared/native.pages') || []).includes(here()),
    nativePages: () => (value('shared/native.pages') || []).filter((x) => x.split('/')[0] === location.hostname.replace(/^www\./, '')),
    menu() {
      if (!top || typeof GM_registerMenuCommand !== 'function') return;
      try { GM_registerMenuCommand('Настройки', () => {
        const u = PAGE + '#riki' + (location.protocol.startsWith('http') && !onExample ? '?from=' + encodeURIComponent(here()) : '');
        try { GM_openInTab(u, { active: true, insert: true }); } catch (e) { window.open(u, '_blank', 'noopener'); }
      }); } catch (e) { /* ignore *∕ }
    },
    _: { text, merge, normDoc, own, get doc() { return doc; } },
  };

  // ======================================================================================================================
  // Страница настроек
  // ======================================================================================================================
  if (onExample) startPage();
  return R;

  function startPage() {
    const TITLE = 'Панель скриптов';
    const send = (type, o) => D.dispatchEvent(new CustomEvent('riki:' + type, { detail: JSON.stringify(o || {}) }));
    const hear = (type, f) => D.addEventListener('riki:' + type, (e) => { let o; try { o = JSON.parse(e.detail); } catch (x) { return; } if (isObj(o)) f(o); });
    const strip = (it) => { const o = {}; for (const k in it) if (typeof it[k] !== 'function') o[k] = it[k]; return o; };
    const pub = { order: def.order, panel: !!def.panel, power: def.power, see: def.see, icon: def.icon, was: def.was, provides: def.provides, when: def.when, roles: def.roles || [], shared: (def.shared || []).map(strip), sections: (def.sections || []).map((s) => ({ id: s.id, fold: s.fold, use: s.use, quiet: s.quiet, more: s.more, with: s.with, into: s.into, title: s.title, hint: s.hint, when: s.when, items: s.items.map(strip) })) };
    const peers = {};
    let host = null, on = false;
    const announce = () => { doc = loadItems(); const all = Object.assign({}, doc.items), r = rest(); for (const k in r) if (newer(r[k], all[k])) all[k] = r[k]; send('announce', { proto: PROTO, ui: UI, id: def.id, name: def.name, version: def.version, def: pub, doc: { schema: SCHEMA, items: all } }); };

    // Пока страница не нарисована, чужое содержимое не видно: тело спрятано, фон по теме, заголовок свой. Снимается, когда любой хозяин
    // (в том числе старой версии) пометил <html>, и в любом случае через 2 с, чтобы не остаться с пустой страницей
    function veil() {
      const H = D.documentElement;
      if (!H || H.hasAttribute('data-riki-host') || D.querySelector('style[data-riki-veil]')) return;
      const x = rawGet(ITEM + 'shared/ui.theme'), v = x && x.v, dark = v === 'dark' || (v !== 'light' && matchMedia('(prefers-color-scheme: dark)').matches);
      const s = D.createElement('style'); s.setAttribute('data-riki-veil', '');
      s.textContent = 'html{color-scheme:' + (dark ? 'dark' : 'light') + ';background:' + (dark ? '#121214' : '#fff') + '!important}body{visibility:hidden!important}';
      H.append(s);
      const name = () => { if (D.title !== TITLE) D.title = TITLE; };
      const titles = new MutationObserver(name), hosted = new MutationObserver(() => { if (H.hasAttribute('data-riki-host')) lift(); });
      let timer = 0;
      function lift() { clearTimeout(timer); hosted.disconnect(); titles.disconnect(); s.remove(); }
      hosted.observe(H, { attributes: true, attributeFilter: ['data-riki-host'] });
      timer = setTimeout(lift, 2000);
      name();
      if (D.readyState === 'loading') { titles.observe(H, { childList: true, subtree: true }); D.addEventListener('DOMContentLoaded', () => { name(); titles.disconnect(); }, { once: true }); }
    }

    function go() {
      if (on || !isRiki()) return;
      on = true;
      veil();
      hear('announce', (p) => {
        if (!p.id || !isObj(p.def)) return;
        p.doc = normDoc(p.doc);
        const first = !peers[p.id]; peers[p.id] = p;
        if (host) host.join(p, first);
      });
      hear('who', announce);
      let rq = 0; onRemote = () => { clearTimeout(rq); rq = setTimeout(announce, 20); };
      hear('set', (o) => { const n = merge(isObj(o.items) ? o.items : {}); if (o.keep && !def.panel && n >= 0) rawDel(REST_KEY); send('ack', { id: def.id, n }); });
      hear('action', (o) => {
        if (o.id !== def.id) return;
        for (const s of def.sections) for (const it of s.items) if (it.key === o.key && it.type === 'action') {
          let t; try { t = it.run() || 'Готово'; } catch (e) { t = 'Не получилось: ' + e.message; }
          doc = loadItems(); send('done', { id: def.id, key: o.key, text: t });
        }
      });
      send('who');          // отзовутся все, кто уже слушает, и мы сами
      const claim = () => { if (!D.documentElement.hasAttribute('data-riki-host')) { D.documentElement.setAttribute('data-riki-host', def.id); host = drawPage(peers, send, hear); } };
      const elect = () => {
        const best = Object.values(peers).sort((a, b) => b.ui - a.ui || (a.id < b.id ? -1 : 1))[0];
        if (!best || best.id === def.id) claim(); else setTimeout(claim, 800);   // избранный не справился: рисуем сами
      };
      // «Панели» ждать некого (её ui больше всех), ей хватает такта, чтобы подключить свои вкладки. Остальные дают ей и соседям отозваться
      const ready = () => setTimeout(elect, def.panel ? 0 : 250);
      if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', ready, { once: true }); else ready();
    }
    // Новый адрес живёт без «#riki», а скрипты прежних версий просыпаются только от него: ставим на время загрузки, draw.js убирает
    if (onPath() && !D.documentElement.hasAttribute('data-riki-clean')) {
      if (!hashed()) {
        veil();
        const st = history.state;
        location.replace('#riki' + (location.hash ? '/' + location.hash.slice(1) : ''));
        if (st) history.replaceState(st, '');
      } else if (location.hash === '#riki') {
        // скрипт версии 1.5.0 успел раньше и заменил «#вкладка» на «#riki»: куда шли, помнит запись о загрузке
        const nav = performance.getEntriesByType('navigation')[0], m = /#(?!riki(?![\w-]))([\w-]+(?:\/[\w-]+)?)$/.exec((nav && nav.name) || '');
        if (m) history.replaceState(history.state, '', '#riki/' + m[1]);
      }
    }
    go();
    window.addEventListener('pageshow', (e) => { if (e.persisted && on) location.reload(); });   // после «Назад» значения GM здесь старые
    window.addEventListener('hashchange', () => { if (on && !isRiki()) location.reload(); else go(); });
  }

  function drawPage(peers, send, hear) {
    // клавиши в подписях: на Mac ⌥ ⇧ ⌘, на остальных Alt, Shift, Ctrl (или Win, где пары с Ctrl нет)
    const MAC = /Mac|iP(hone|ad)/.test(navigator.platform);
    const keys = (s) => { s = String(s).replace(/ \(Alt\+[^)]*\)/g, ''); return MAC ? s.replace(/ или Ctrl\+\w+/g, '') : s.replace(/⌘\w+ или (?=Ctrl\+)/g, '').replace(/⌥/g, 'Alt+').replace(/⇧/g, 'Shift+').replace(/⌘/g, 'Win+'); };
    const el = (tag, cls, txt) => { const n = D.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = keys(txt); return n; };
    const btn = (cls, txt, f) => { const b = el('button', cls, txt); b.type = 'button'; b.addEventListener('click', f); return b; };
    const low = (s) => s.charAt(0).toLowerCase() + s.slice(1);
    let items = {};                      // общий документ страницы
    let cur = null, at = '', query = '', toastT = 0;   // открытая вкладка, раздел в ней, строка поиска
    const from = (() => { const m = /[?&]from=([^&]+)/.exec(location.hash); try { return m ? decodeURIComponent(m[1]) : String((onPath() && history.state && history.state.rikiFrom) || ''); } catch (e) { return ''; } })();

    // ---------- каркас ----------
    const css = `
:root{color-scheme:light;--bg:#fff;--side:#f5f5f7;--tx:#17171a;--tx2:#5d5e67;--ln:#e6e6ea;--field:#f3f3f6;--off:#8a8b95;--sel:#e7e7ec;--bad:#b3261e;--ac:#c75a00;--on:#fff}
:root[data-th=dark]{color-scheme:dark;--bg:#121214;--side:#18181b;--tx:#ececf0;--tx2:#a2a3ad;--ln:#29292e;--field:#1f1f23;--off:#71727b;--sel:#2a2a30;--bad:#ff8a80}
:root{--rk-u:1px;
/* единицу --rk-u задаёт место до вставки: на сайте .0625rem (1px при обычном шрифте), в плеере calc(1px * var(--up-ui, 1)) *∕
/* буквы: 12 нижняя граница *∕
--rk-fs-xs: calc(12 * var(--rk-u)); --rk-fs-sm: calc(13 * var(--rk-u)); --rk-fs-md: calc(14 * var(--rk-u)); --rk-fs-lg: calc(16 * var(--rk-u));
--rk-fs-xl: calc(18 * var(--rk-u)); --rk-fs-2xl: calc(22 * var(--rk-u)); --rk-fs-3xl: calc(30 * var(--rk-u));
--rk-fw-normal: 400; --rk-fw-head: 500; --rk-fw-medium: 600; --rk-fw-bold: 700;
/* отступы *∕
--rk-s-2: calc(2 * var(--rk-u)); --rk-s-4: calc(4 * var(--rk-u)); --rk-s-6: calc(6 * var(--rk-u)); --rk-s-8: calc(8 * var(--rk-u));
--rk-s-12: calc(12 * var(--rk-u)); --rk-s-16: calc(16 * var(--rk-u)); --rk-s-24: calc(24 * var(--rk-u)); --rk-s-32: calc(32 * var(--rk-u));
/* скругления: те же, что у Kinopub (--kp-radius-*) *∕
--rk-r-xs: calc(6 * var(--rk-u)); --rk-r-sm: calc(10 * var(--rk-u)); --rk-r-md: calc(16 * var(--rk-u)); --rk-r-lg: calc(22 * var(--rk-u)); --rk-r-full: 999px;
/* высота кнопок и полей: мелкая, обычная, в шапке страницы *∕
--rk-h-sm: calc(32 * var(--rk-u)); --rk-h-md: calc(40 * var(--rk-u)); --rk-h-lg: calc(46 * var(--rk-u));
/* высота над страницей: карточка, всплывающее, окно *∕
--rk-shadow-1: 0 1px 4px rgba(0, 0, 0, .2); --rk-shadow-2: 0 10px 28px rgba(0, 0, 0, .35); --rk-shadow-3: 0 16px 40px rgba(0, 0, 0, .5);
/* движение: отклик на курсор и появление *∕
--rk-t-fast: .15s; --rk-t-base: .25s; --rk-ease: cubic-bezier(.2, 0, 0, 1);
/* поверх картинки, в обеих темах одинаково: подложка, она же под курсором, буквы, окно над фильмом *∕
--rk-over: rgba(9, 8, 7, .8); --rk-over-hi: rgba(9, 8, 7, .95); --rk-on-over: #f3efe7; --rk-win: rgba(18, 17, 14, .95);
}
*{box-sizing:border-box}
html,body{margin:0;padding:0;width:auto;background:var(--bg)}
html{scrollbar-gutter:stable;scroll-padding-top:76px}
body{font:15px/1.45 system-ui,-apple-system,"Segoe UI",Roboto,sans-serif;color:var(--tx);opacity:1}
button,input,select,textarea{font:inherit;color:inherit}
:focus-visible{outline:2px solid var(--ac);outline-offset:2px}
main:focus{outline:none}
h1,h2,h3,h4,p{margin:0}
.app{display:grid;grid-template-columns:264px minmax(0,1fr);min-height:100vh}
.side{position:sticky;top:0;height:100vh;overflow-y:auto;background:var(--side);border-right:1px solid var(--ln);padding:20px 12px 0;scrollbar-width:thin;display:flex;flex-direction:column}
.side>*{flex:none}
.side>nav{flex:1 0 auto}
.foot{position:sticky;bottom:0;display:grid;gap:var(--rk-s-8);margin-top:12px;padding:10px 10px 14px;border-top:1px solid var(--ln);background:var(--side);font-size:var(--rk-fs-xs);color:var(--tx2)}
.seg{display:flex;gap:var(--rk-s-2);width:max-content;padding:2px;border:1px solid var(--ln);border-radius:var(--rk-r-sm)}
.seg button{display:inline-flex;align-items:center;justify-content:center;min-width:40px;height:30px;padding:0 10px;border:0;border-radius:var(--rk-r-xs);background:none;font-size:var(--rk-fs-sm);white-space:nowrap;cursor:pointer}
.seg button[aria-pressed=true]{background:var(--sel);font-weight:var(--rk-fw-medium)}
.themes button{width:40px;padding:0}
.themes .ico{width:18px;height:18px}
.themes [aria-pressed=true] .ico{color:var(--ac)}
.by a{color:var(--tx2);text-underline-offset:3px}
.by a:hover{color:var(--tx)}
h1{font-size:var(--rk-fs-lg);line-height:32px;font-weight:var(--rk-fw-medium);padding:0 10px;margin-bottom:12px}
nav button{display:flex;align-items:center;gap:var(--rk-s-12);width:100%;border:0;background:none;padding:7px 10px;min-height:36px;border-radius:var(--rk-r-xs);text-align:left;cursor:pointer}
nav button:hover{background:color-mix(in srgb,var(--sel) 55%,transparent)}
nav button[aria-current=true]{background:var(--sel);font-weight:var(--rk-fw-medium)}
nav button .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
nav button.dep{padding-left:28px}
nav hr{border:0;border-top:1px solid var(--ln);margin:10px}
.ico{display:inline-flex;align-items:center;justify-content:center;flex:none;width:20px;height:20px;color:var(--tx2);font-weight:var(--rk-fw-medium);font-size:var(--rk-fs-sm)}
.ico svg{width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
[aria-current=true] .ico{color:var(--ac)}
.state{flex:none;font-size:var(--rk-fs-xs);font-weight:var(--rk-fw-normal);color:var(--tx2)}
.state.wait{width:18px;height:18px;border-radius:50%;text-align:center;font:700 12px/18px system-ui,sans-serif;background:var(--ac);color:var(--on)}
nav button.isoff .nm,nav button.isoff .ico{color:var(--tx2)}
nav button{position:relative}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.top{position:sticky;top:0;z-index:5;display:flex;gap:var(--rk-s-8);padding:14px 40px;background:var(--bg);border-bottom:1px solid var(--ln)}
.fbox{position:relative;flex:1;max-width:560px}
.find{width:100%;height:36px;padding:0 40px 0 12px;border:1px solid transparent;border-radius:var(--rk-r-xs);background:var(--field)}
::placeholder{color:var(--tx2);opacity:1}
.fbox kbd{position:absolute;right:9px;top:8px;width:20px;height:20px;border:1px solid var(--ln);border-radius:var(--rk-r-xs);text-align:center;font:12px/18px system-ui,sans-serif;color:var(--tx2);pointer-events:none;background:var(--bg)}
.find:focus+kbd,.find:not(:placeholder-shown)+kbd{display:none}
.burger{display:none;padding:0 9px;align-items:center}
.body{display:grid;grid-template-columns:minmax(0,1fr) 248px;gap:56px;padding:28px 40px 96px;align-items:start} /* design: две колонки страницы *∕
.body.solo{grid-template-columns:minmax(0,1fr)}
.head{display:flex;align-items:center;gap:var(--rk-s-12);max-width:1360px;margin-bottom:24px}
.head>.ico{width:28px;height:28px;color:var(--ac);font-size:var(--rk-fs-xl)}
.ht{flex:1;min-width:0}
h2{font-size:var(--rk-fs-2xl);line-height:1.25;font-weight:var(--rk-fw-medium);letter-spacing:-.01em}
.sub{color:var(--tx2);font-size:var(--rk-fs-md);margin-top:2px}
.lead{margin:-12px 0 24px}
.pw{display:flex;align-items:center;flex:none}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,500px),1fr));column-gap:64px;max-width:1360px;align-items:start} /* design: две колонки страницы *∕
main.one .head,.cols.one,main>section,main>details{max-width:820px}
.cols>div:empty{display:none}
section,details{margin:0 0 32px}
.sh{display:flex;align-items:center;gap:var(--rk-s-8);min-height:32px;border-bottom:1px solid var(--ln);padding-bottom:6px}
h3{font-size:var(--rk-fs-lg);line-height:1.35;font-weight:var(--rk-fw-medium);flex:1;min-width:0}
.sh small{font-size:var(--rk-fs-xs);color:var(--tx2)}
summary.sh{cursor:pointer;list-style:none}
summary.sh::-webkit-details-marker{display:none}
summary.sh h3::before{content:"";display:inline-block;width:6px;height:6px;margin:0 10px 2px 2px;border:solid var(--tx2);border-width:0 1.75px 1.75px 0;transform:rotate(-45deg);transition:transform var(--rk-t-fast)}
details[open]>summary h3::before{transform:rotate(45deg)}
summary.sh:hover h3{color:var(--ac)}
details:not([open]){margin-bottom:14px}
.sh+.hint{margin:8px 0 2px}
.hit>.sh{border-color:var(--ac)}
h4{font-size:var(--rk-fs-sm);font-weight:var(--rk-fw-medium);margin-bottom:8px}
.hint{color:var(--tx2);font-size:var(--rk-fs-sm);line-height:1.4}
.row{display:flex;align-items:center;justify-content:space-between;gap:var(--rk-s-24);padding:9px 0;min-height:50px;border-bottom:1px solid var(--ln)}
.row:last-child{border-bottom:0}
.row.col{flex-wrap:wrap;gap:0}
.row.col>.l{flex:1 1 60%}
.row.in{padding-left:22px}
.l{min-width:0;max-width:620px}
.c{display:flex;align-items:center;gap:var(--rk-s-8);flex:none}
.lab{display:block}
.ch .lab::after{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--ac);margin:0 0 2px 8px}
.dis .lab{color:var(--tx2)}
.dis .sw,.dis .rng input,.dis .clr{opacity:.45}
.dis select,.dis output{color:var(--tx2);opacity:1}
.why{color:var(--tx2);font-size:var(--rk-fs-sm);line-height:1.4;margin-top:1px}
.hid .why{font-style:normal}
.note{padding:10px 14px;margin:8px 0;border-radius:var(--rk-r-xs);background:var(--field);font-weight:var(--rk-fw-medium)}
.sw{appearance:none;flex:none;width:40px;height:24px;border-radius:var(--rk-r-sm);background:var(--off);position:relative;cursor:pointer;margin:0;transition:background var(--rk-t-fast)}
.sw::after{content:"";position:absolute;left:3px;top:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:transform var(--rk-t-fast)}
.sw:checked{background:var(--ac)}
.sw:checked::after{transform:translateX(16px);background:var(--kn)}
.sw:disabled{cursor:default}
.rng{display:flex;align-items:center;gap:var(--rk-s-8)}
.rng input{appearance:none;width:160px;height:20px;margin:0;background:none;cursor:pointer}
.rng input::-webkit-slider-runnable-track{height:4px;border-radius:var(--rk-r-full);background:linear-gradient(to right,var(--ac) var(--p),var(--sel) var(--p))}
.rng input::-webkit-slider-thumb{appearance:none;width:16px;height:16px;margin-top:-6px;border-radius:50%;background:var(--ac)}
.rng input::-moz-range-track{height:4px;border-radius:var(--rk-r-full);background:var(--sel)}
.rng input::-moz-range-progress{height:4px;border-radius:var(--rk-r-full);background:var(--ac)}
.rng input::-moz-range-thumb{width:16px;height:16px;border:0;border-radius:50%;background:var(--ac)}
.rng output{min-width:44px;text-align:right;color:var(--tx2);font-size:var(--rk-fs-md);font-variant-numeric:tabular-nums}
.clr{width:48px;height:32px;padding:2px;border:1px solid var(--ln);border-radius:var(--rk-r-xs);background:none}
select,input[type=text],textarea{background:var(--field);border:1px solid var(--ln);border-radius:var(--rk-r-xs);padding:5px 10px;min-height:34px}
select{max-width:240px;cursor:pointer}
input[type=text]{width:220px}
textarea{width:100%;min-height:84px;resize:vertical;font:12px/1.4 ui-monospace,Menlo,Consolas,monospace;word-break:break-all;margin:4px 0 0}
.b{border:1px solid var(--ln);background:var(--field);border-radius:var(--rk-r-xs);padding:5px 14px;min-height:34px;cursor:pointer;white-space:nowrap}
.b:hover{border-color:var(--off)}
.b:disabled{opacity:.5;cursor:default;border-color:var(--ln)}
.b.p{background:var(--ac);border-color:var(--ac);color:var(--on);font-weight:var(--rk-fw-medium)}
a.b{display:inline-flex;align-items:center;justify-content:center;text-decoration:none;color:inherit}
a.b.p{color:var(--on)}
.eye,.undo,.eye0{flex:none;width:30px;height:30px;padding:5px;border:0;border-radius:var(--rk-r-xs);background:none;cursor:pointer}
.eye .ico,.undo .ico{color:inherit}
.eye,.undo{color:var(--tx2)}
.eye:hover,.undo:hover{background:var(--field);color:var(--tx)}
.eye[aria-pressed=false]{color:var(--off)}
.eye:disabled{opacity:.5;cursor:default;background:none}
.eye0{cursor:default}
.lnk{border:0;background:none;padding:0;color:var(--tx2);text-align:left;text-decoration:underline;text-underline-offset:3px;cursor:pointer;font-size:var(--rk-fs-sm)}
.lnk:hover{color:var(--tx)}
.crumb{flex:1;border:0;background:none;padding:0;text-align:left;font-weight:var(--rk-fw-medium);cursor:pointer}
.crumb:hover{color:var(--ac)}
.tools{position:sticky;top:92px;display:grid;gap:var(--rk-s-24);max-height:calc(100vh - 110px);overflow-y:auto;scrollbar-width:thin;padding:2px}
.toc{display:grid;gap:var(--rk-s-2)}
.toc .lnk{text-decoration:none;font-size:var(--rk-fs-md);padding:4px 0}
.cnt{font-size:var(--rk-fs-md)}
.see .hint{margin-top:10px}
.beta{font-weight:var(--rk-fw-normal);font-size:var(--rk-fs-xs);color:var(--tx2);margin-left:6px}
.all{display:flex;gap:var(--rk-s-8);flex-wrap:wrap;flex:none}
.add{display:flex;gap:var(--rk-s-8);margin-top:10px;width:100%}
.row.col>.add+.hint{margin-top:12px;width:100%}
.add.wr{flex-wrap:wrap}
.add input{flex:1;min-width:0;width:auto}
.lst{width:100%}
.li{display:flex;justify-content:space-between;align-items:center;gap:var(--rk-s-12);padding:4px 0 4px 12px;margin-top:8px;border-radius:var(--rk-r-xs);background:var(--field);overflow-wrap:anywhere}
.li button{border:0;background:none;cursor:pointer;color:var(--tx2);padding:4px 12px;font-size:var(--rk-fs-sm)}
.li button:hover{color:var(--tx)}
.err{color:var(--bad);font-size:var(--rk-fs-sm);margin-top:6px;width:100%}
.err:empty{display:none}
.scr{display:grid;grid-template-columns:20px minmax(0,1fr) 128px 112px 40px;align-items:center;gap:var(--rk-s-4) var(--rk-s-16);padding:8px 0;min-height:56px;border-bottom:1px solid var(--ln)}
.scr:last-child{border-bottom:0}
.scr.dep{padding-left:24px}
.scr .nm{border:0;background:none;padding:0;font-weight:var(--rk-fw-medium);text-align:left;cursor:pointer}
.scr div.nm{cursor:default}
.scr button.nm:hover{color:var(--ac)}
.scr .d{overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.scr[data-on="0"] .nm{color:var(--tx2)}
.scr .st{font-size:var(--rk-fs-sm);color:var(--tx2);font-variant-numeric:tabular-nums}
.scr .b{width:100%;padding:5px 8px}
.pws{display:flex;justify-content:flex-end}
main>.wide{max-width:1360px}
.news{max-width:820px;padding:0 0 12px}
.wide .row.col{max-width:820px}
.t{position:fixed;left:50%;bottom:24px;z-index:20;transform:translate(-50%,16px);background:var(--tx);color:var(--bg);padding:10px 16px;border-radius:var(--rk-r-sm);opacity:0;pointer-events:none;transition:opacity var(--rk-t-fast),transform var(--rk-t-fast);max-width:calc(100vw - 32px)}
.t.s{opacity:1;transform:translate(-50%,0)}
:root[data-th=dark] .t{background:var(--sel);color:var(--tx);border:1px solid var(--ln)}
.row.hit{background:var(--field)}
.feat h4{margin:14px 0 2px}
.feat.absent h3,.feat.absent .rows{color:var(--tx2)}
.ft{display:flex;align-items:baseline;gap:var(--rk-s-8);padding:6px 0;border-bottom:1px solid var(--ln)}
.ft>:first-child{flex:1;min-width:0}
.ftl{border:0;background:none;padding:0;text-align:left;cursor:pointer;text-decoration:underline;text-decoration-color:var(--off);text-underline-offset:3px}
.ftl:hover{color:var(--ac)}
.key,.defoff{flex:none;border:1px solid var(--ln);border-radius:var(--rk-r-xs);padding:0 6px;font:12px/18px system-ui,sans-serif;color:var(--tx2);white-space:nowrap}
.defoff{border-style:dashed}
.ver{margin:0;border-bottom:1px solid var(--ln)}
.ver>summary{cursor:pointer;padding:8px 0;font-weight:var(--rk-fw-medium)}
.ver>summary small{font-weight:var(--rk-fw-normal);color:var(--tx2);margin-left:10px}
.notes{padding:0 0 10px;max-width:760px}
.notes h4{margin:8px 0 4px}
.notes ul{margin:0;padding-left:20px}
.newlog{padding:2px 0 6px 36px;border-bottom:1px solid var(--ln)}
.newlog[hidden]{display:none}
.scr .go{display:flex;flex-direction:column;align-items:center;gap:var(--rk-s-4)}
.veil{display:none}
@media(max-width:1220px){.body{grid-template-columns:minmax(0,1fr);gap:0}.tools{position:static;max-height:none;gap:var(--rk-s-16);margin-bottom:28px;max-width:820px}.tools:empty,.toc h4{display:none}.toc{display:flex;flex-wrap:wrap;gap:var(--rk-s-4) var(--rk-s-16)}.see{display:grid;grid-template-columns:auto 1fr;gap:var(--rk-s-4) var(--rk-s-16);align-items:center;padding:12px 0;border:solid var(--ln);border-width:1px 0}.see h4{margin:0}.see .add{margin:0;justify-content:flex-end;width:auto;grid-area:1/2/3/3}.see .hint{grid-column:1/-1;margin:4px 0 0}.rst{display:flex;gap:var(--rk-s-12);align-items:baseline}.rst h4{margin:0}}
@media(max-width:860px){.app{grid-template-columns:minmax(0,1fr)}.side{position:fixed;z-index:15;left:0;width:280px;visibility:hidden;transform:translateX(-100%);transition:transform var(--rk-t-fast),visibility var(--rk-t-fast)}.menu .side{visibility:visible;transform:none}.menu .veil{display:block;position:fixed;inset:0;z-index:14;background:rgba(0,0,0,.45)}.burger{display:inline-flex}.top{padding:12px 20px}.body{padding:20px 20px 80px}.scr{grid-template-columns:20px minmax(0,1fr) 112px 40px}.scr .st{grid-column:2;grid-row:2}.scr .txt{grid-row:1}.scr .go{grid-column:3;grid-row:1/3}.scr .pws{grid-column:4;grid-row:1/3}.scr .ico{grid-row:1/3}.scr .go>.cfg{display:none}.scr button.nm::after{content:" ›";color:var(--tx2)}}
@media(max-width:560px){.toc{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.toc .lnk{white-space:nowrap}.row:not(.col){flex-wrap:wrap;gap:var(--rk-s-6) var(--rk-s-12)}.row>.l{flex:1 1 200px}.row>.c{margin-left:auto}.head{flex-wrap:wrap}.ht{flex:1 1 200px}.see{grid-template-columns:1fr}.see .add{grid-area:auto;justify-content:flex-start}.scr{grid-template-columns:20px minmax(0,1fr) 40px;gap:var(--rk-s-4) var(--rk-s-12)}.scr .go{grid-column:2;grid-row:3}.scr .pws{grid-column:3;grid-row:1}.scr .d{-webkit-line-clamp:4}.scr .b{width:auto;padding:5px 14px}}
@media(prefers-reduced-motion:reduce){*{transition:none!important}}
.more{margin:0 0 28px}`;
    for (const n of [...D.head.querySelectorAll('style,link,title')]) n.remove();
    const st = el('style'), title = el('title', '', 'Панель скриптов'); st.textContent = css; D.head.append(st, title);
    if (!D.head.querySelector('meta[name=viewport]')) { const m = el('meta'); m.name = 'viewport'; m.content = 'width=device-width,initial-scale=1'; D.head.append(m); }
    D.documentElement.lang = 'ru';
    const app = el('div', 'app'), side = el('div', 'side'), nav = el('nav'), page = el('div', 'page'), top = el('header', 'top'), body = el('div', 'body'), main = el('main'), tools = el('aside', 'tools'), veil = el('div', 'veil'), toast = el('div', 't');
    nav.setAttribute('aria-label', 'Разделы'); toast.setAttribute('role', 'status'); main.tabIndex = -1;
    const find = el('input', 'find'), burger = btn('b burger', '', () => drawer(!app.classList.contains('menu')));
    find.type = 'search'; find.id = 'riki-find'; find.placeholder = 'Поиск по всем настройкам'; find.autocomplete = 'off'; find.spellcheck = false; find.setAttribute('aria-label', 'Поиск по всем настройкам'); find.setAttribute('aria-keyshortcuts', '/');
    const box = el('div', 'fbox'); box.append(find, el('kbd', '', '/'));
    top.append(burger, box); body.append(main, tools); page.append(top, body);
    // низ меню: тема (та же настройка, что «Общее» → «Вид») и титры
    const foot = el('div', 'foot'), themes = el('div', 'themes'), by = el('div', 'by', 'сделано '), me = el('a', '', AUTHOR);
    me.href = 'https://t.me/' + AUTHOR; me.target = '_blank'; me.rel = 'noopener noreferrer'; by.append(me);
    const code = el('a', '', 'Исходный код'); code.href = 'https://github.com/' + REPO; code.target = '_blank'; code.rel = 'noopener noreferrer';
    by.append(' · ', code); foot.append(themes, by);
    side.append(el('h1', '', 'Настройки'), nav, foot); app.append(side, veil, page);
    D.body.replaceChildren(app, toast);
    const say = (t, ms) => { toast.textContent = t; toast.classList.add('s'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('s'), ms || 2600); };
    // в буфер обмена; false = не получилось, строку тогда показывают в поле
    async function copy(str) {
      try { await navigator.clipboard.writeText(str); return true; } catch (e) {
        const t = el('textarea'); let ok = false; t.value = str; D.body.append(t); t.select(); try { ok = D.execCommand('copy'); } catch (x) { /* ignore *∕ } t.remove(); return ok;
      }
    }
    function drawer(v) { app.classList.toggle('menu', v); burger.setAttribute('aria-expanded', String(v)); if (v) { const b = nav.querySelector('[aria-current=true]'); if (b) b.focus(); } }
    drawer(false);
    veil.addEventListener('click', () => drawer(false));

    // ---------- значения ----------
    const list = () => Object.values(peers).sort((a, b) => (a.def.order || 99) - (b.def.order || 99) || (a.id < b.id ? -1 : 1));
    const get = (id, it) => { const x = items[id], v = x ? check(it, x.v) : undefined; return v !== undefined ? v : it.def; };
    let acks = [];
    hear('ack', (a) => acks.push(a));
    function push(changes, note, before) {
      const now = Date.now(), out = {};
      for (const id in changes) { out[id] = { v: changes[id], t: Math.max(now, ((items[id] && items[id].t) || 0) + 1) }; items[id] = out[id]; }
      if (before) before(out);
      deliver(out, note);
    }
    const failed = () => !acks.length || acks.some((a) => a.n < 0);
    function deliver(out, note) {
      acks = []; send('set', { items: out });      // ответы приходят сразу: события синхронные
      const bad = acks.filter((a) => a.n < 0);
      if (failed()) say('Не сохранилось' + (bad.length ? ': ' + bad.map((a) => (peers[a.id] || a).name || a.id).join(', ') : ': скрипты не отвечают, обновите страницу'), 6000);
      else if (note !== null) say(note || 'Сохранено');
    }
    const set = (id, it, v) => { push({ [id]: v }, it.live ? 'Сохранено, уже действует' : 'Сохранено. Открытые вкладки сайта обновите'); theme(); };

    // ---------- условия ----------
    let index = {};
    function reindex() {
      index = {};
      for (const p of list()) {
        for (const sec of p.def.sections || []) for (const it of sec.items) index[p.id + '/' + it.key] = { it, sec, def: p.def };
        if (p.def.power) index[p.id + '/on'] = { it: POWER, sec: null, def: null };   // от условий скрипта не зависит
        for (const it of p.def.shared || []) { const k = 'shared/' + it.key; if (!index[k] || p.ui > index[k].ui) index[k] = { it, sec: null, def: null, ui: p.ui }; }
      }
    }
    const look = (id) => { const x = index[id]; return x ? { it: x.it, sec: x.sec, def: x.def, v: get(id, x.it) } : null; };
    // выключатель скрипта: пункт или null (у «Панели» и у версий без выключателя)
    const powerOf = (p) => { if (p.def.panel) return null; if (p.def.power) return POWER; for (const s of p.def.sections || []) for (const it of s.items) if (it.key === 'on' && it.type === 'bool') return it; return null; };
    const isOff = (p) => { const it = powerOf(p); return !!it && get(p.id + '/on', it) === false; };
    const hasScript = (id, c) => {
      const p = has(peers, id) ? peers[id] : null; if (!p) return '';
      if (isOff(p)) return '«' + p.name + '» выключен';
      const a = c && c.api && p.def.provides && p.def.provides.api;
      return !c || !c.api || (a && c.api >= a[0] && c.api <= a[1]) ? true : 'Версии не подходят друг к другу. Обновите «' + p.name + '» и этот скрипт';
    };
    const why = (sid, d, sec, it) => blocked(sid, d, sec, it, look, hasScript, 0);
    const blockedAt = (id) => { const x = index[id]; return x && x.def ? why(id.split('/')[0], x.def, x.sec, x.it) : null; };

    // ---------- тема и цвет ----------
    const UI_ITEM = { key: 'ui.theme', type: 'choice', def: 'auto', label: 'Тема этой страницы', options: [['auto', 'Как в системе'], ['light', 'Светлая'], ['dark', 'Тёмная']], live: true };
    const mq = matchMedia('(prefers-color-scheme: dark)');
    const ACCENTS = { orange: '#ff7a1a', blue: '#7ab0ff', green: '#2fc277', red: '#ef4136', white: '#ffffff' };   // как в плеере (core/look.js)
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const lum = (c) => { const [r, g, b] = c.map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    function theme() {
      const v = get('shared/ui.theme', UI_ITEM), dark = v === 'auto' ? mq.matches : v === 'dark', root = D.documentElement;
      const a = index['player/accent'] ? get('player/accent', index['player/accent'].it) : 'orange', o = index['player/accentOwn'];
      let c = rgb((a === 'own' && o ? get('player/accentOwn', o.it) : ACCENTS[a]) || ACCENTS.orange);
      // цвет плеера рассчитан на тёмный фон: сдвигаем, пока переключатель не станет виден на этой странице (контраст 3:1)
      const bg = dark ? [18, 18, 20] : [255, 255, 255], to = dark ? 255 : 0;
      for (let i = 0; i < 40 && ratio(c, bg) < 3; i++) c = c.map((x) => Math.round(x + (to - x) * 0.06));
      root.dataset.th = dark ? 'dark' : 'light';
      root.style.setProperty('--ac', 'rgb(' + c.join() + ')');
      root.style.setProperty('--kn', ratio(c, [255, 255, 255]) >= 2.9 ? '#fff' : '#121212');
      root.style.setProperty('--on', ratio(c, [18, 18, 18]) >= ratio(c, [255, 255, 255]) ? '#121212' : '#fff');
      for (const b of themes.children) b.setAttribute('aria-pressed', String(b.dataset.v === v));
    }
    // переключатель из кнопок: выбранная помечена aria-pressed, id кнопки = uid + значение
    function seg(box, label, options, uid, cur, pick) {
      box.classList.add('seg'); box.setAttribute('role', 'group'); box.setAttribute('aria-label', label);
      for (const [v, name] of options) { const b = btn('', name, () => pick(v, b.id)); b.id = uid + v; b.dataset.v = v; b.setAttribute('aria-pressed', String(v === cur)); box.append(b); }
      return box;
    }
    function themeButtons() {
      seg(themes, 'Тема', UI_ITEM.options, 'riki-th-', null, (v, id) => { set('shared/ui.theme', UI_ITEM, v); keep(id); });
      for (const b of themes.children) { b.title = 'Тема: ' + b.textContent.toLowerCase(); b.setAttribute('aria-label', b.title); b.replaceChildren(glyph(ICONS[b.dataset.v])); }
    }
    mq.addEventListener('change', theme);

    // ---------- значки: контур 24×24, строка d. Из описания скрипта (icon) берём только координаты ----------
    const ICONS = {
      common: 'M4 7h10M18 7h2M4 17h2M10 17h10M14 7a2 2 0 1 0 4 0a2 2 0 1 0-4 0M6 17a2 2 0 1 0 4 0a2 2 0 1 0-4 0',
      eye: 'M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.500-10 6.500S2 12 2 12zM9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0', eyeOff: 'M4 4l16 16M9.500 5.800A9.800 9.800 0 0 1 12 5.500c6.400 0 10 6.500 10 6.500a17 17 0 0 1-3 3.700M6 7.500A17 17 0 0 0 2 12s3.600 6.500 10 6.500a10 10 0 0 0 4.500-1',
      auto: 'M3 5h18v11H3zM9 20h6M12 16v4', light: 'M8 12a4 4 0 1 0 8 0a4 4 0 1 0-8 0M12 2v2M12 20v2M2 12h2M20 12h2M5 5l1.5 1.5M17.5 17.5L19 19M5 19l1.5-1.5M17.5 6.5L19 5', dark: 'M20 14.5A8.5 8.5 0 0 1 9.5 4a8.5 8.5 0 1 0 10.5 10.5z',
      undo: 'M4 9h10a5 5 0 0 1 0 10H9M4 9l4-4M4 9l4 4', menu: 'M4 7h16M4 12h16M4 17h16',
    };
    function glyph(d, name) {
      const g = el('span', 'ico'); g.setAttribute('aria-hidden', 'true');
      if (typeof d !== 'string' || !/^[MLHVCSQTAZ\d\s,.-]{4,600}$/i.test(d)) { g.textContent = String(name || '?').charAt(0); return g; }
      const s = D.createElementNS('http://www.w3.org/2000/svg', 'svg'), p = D.createElementNS('http://www.w3.org/2000/svg', 'path');
      s.setAttribute('viewBox', '0 0 24 24'); p.setAttribute('d', d); s.append(p); g.append(s); return g;
    }
    burger.append(glyph(ICONS.menu));

    burger.setAttribute('aria-label', 'Меню'); themeButtons();

    const uidOf = (id) => 'i-' + id.replace(/[^\w]/g, '-');
    function goTo(id) {
      const x = index[id], sid = id.split('/')[0]; if (x && x.sec && x.sec.more) opened.add(sid + '/all'); open(sid === 'shared' ? 'common' : def.panel && sid === def.id ? def.tabs[0].id : sid);
      const n = D.getElementById(uidOf(id)) || D.querySelector('[data-id="' + id + '"]'); if (!n) return;
      const d = n.closest('details'); if (d) d.open = true;
      if (x) n.scrollIntoView({ block: 'center' }); n.focus({ preventScroll: true });
      const r = n.closest('.row'); if (r) { r.classList.add('hit'); setTimeout(() => r.classList.remove('hit'), 1500); }
    }

    // ---------- «показывать в плеере» ----------
    // Пункт с полем see стоит и в панели плеера. Скрытые ключи лежат списком в '<скрипт>/hide' (HIDE). Без своего выключателя пункт там
    // не нужен, поэтому скрывается вместе с ним (needs / when.on того же скрипта).
    const seeKey = (it) => (it.see === true ? it.key : it.see || '');
    const seen = (p) => (p.def.sections || []).flatMap((s) => s.items).filter(seeKey);
    const hidden = (p) => new Set(get(p.id + '/hide', HIDE));
    function hiddenBy(p, it, h, depth) {      // '' = виден, 'self' = скрыт сам, иначе название того, с кем скрыт
      if (h.has(seeKey(it))) return 'self';
      if ((depth || 0) < 6) for (const c of conds(it)) {
        const x = c.on && !c.on.includes('/') && index[p.id + '/' + c.on]; if (!x || !seeKey(x.it) || x.it === it) continue;
        const u = hiddenBy(p, x.it, h, (depth || 0) + 1); if (u) return u === 'self' ? x.it.label : u;
      }
      return '';
    }
    function setHidden(p, f) { fresh(); const h = hidden(p); f(h); push({ [p.id + '/hide']: [...h] }, 'Панель в плеере обновилась'); }
    function eye(id, off, label, f, locked) {
      const b = btn('eye', '', f); b.id = id; b.append(glyph(off ? ICONS.eyeOff : ICONS.eye)); b.setAttribute('aria-pressed', String(!off));
      b.setAttribute('aria-label', 'Показывать в плеере: ' + label); b.title = locked ? 'Скрыт вместе с «' + locked + '»' : off ? 'Скрыт в плеере. Показать' : 'Виден в плеере. Скрыть'; b.disabled = !!locked;
      return b;
    }

    // ---------- строка ----------
    const show1 = (it, v) => {
      if (it.type === 'bool') return v ? 'включено' : 'выключено';
      if (it.type === 'choice') { const o = it.options.find((x) => x[0] === v); return o ? o[1] : ''; }
      if (it.type === 'range') return it.div ? '×' + (v / it.div).toFixed(1).replace('.', ',') : v + (it.unit || '');
      return Array.isArray(v) ? (v.length ? v.join(', ') : 'пусто') : String(v || 'пусто');
    };
    const plain = (it) => it.type !== 'action' && it.type !== 'view';
    const changed = (id, it) => plain(it) && !same(get(id, it), it.def);
    // «Живые цвета: сила» под «Живыми цветами» = «Сила»; в поиске название полное
    const shortLabel = (label, parent) => {
      const m = parent && /^([^:]+): (.+)$/.exec(label), stem = m && m[1].toLowerCase().slice(0, m[1].length > 4 ? -1 : undefined);
      return m && parent.toLowerCase().includes(stem) ? m[2].charAt(0).toUpperCase() + m[2].slice(1) : label;
    };
    // depth: название пункта, от которого зависит этот (отступ); muted: причина уже написана выше
    function row(prefix, it, redraw, muted, depth) {
      if (it.type === 'checks' && Array.isArray(it.options)) return checks(prefix, it, redraw);
      const id = prefix + '/' + it.key, uid = uidOf(id), r = el('div', 'row'), l = el('div', 'l'), end = el('div', 'c'), lab = el(plain(it) ? 'label' : 'div', 'lab', shortLabel(it.label, depth));
      if (plain(it)) lab.htmlFor = uid;
      r.dataset.id = id; l.append(lab); if (it.hint) l.append(el('div', 'hint', it.hint)); r.append(l, end);
      if (depth) r.classList.add('in');
      const b = blockedAt(id), off = !!b;
      if (off) {
        r.classList.add('dis'); r.title = b.text;
        if (!muted && !depth) { const w = el('div', 'why', b.text); if (b.set) w.append(' ', btn('lnk', 'Перейти', () => goTo(b.set))); l.append(w); }
      }
      if (changed(id, it) && !(prefix === 'shared')) {
        const u = btn('undo', '', () => { set(id, it, clone(it.def)); redraw(uid); }); u.append(glyph(ICONS.undo)); u.title = 'Изменено. Вернуть: ' + show1(it, it.def); u.setAttribute('aria-label', 'Вернуть исходное, «' + it.label + '»: ' + show1(it, it.def));
        r.classList.add('ch'); end.append(u);
      }
      if (it.warn && !off && get(id, it) === it.warn[0] && !get(prefix + '/' + it.warn[1], { type: 'bool', def: false })) l.append(el('div', 'why', it.warn[2]));
      const put = (c) => { c.id = uid; if (off) c.disabled = true; end.append(c); return c; };
      if (it.type === 'bool') {
        const c = put(el('input', 'sw')); c.type = 'checkbox'; c.setAttribute('role', 'switch'); c.checked = get(id, it);
        c.addEventListener('change', () => { set(id, it, c.checked); redraw(uid); });
      } else if (it.type === 'choice') {
        const c = put(el('select')); it.options.forEach((o, i) => { const x = el('option', '', o[1]); x.value = i; x.selected = o[0] === get(id, it); c.append(x); });
        c.addEventListener('change', () => { set(id, it, it.options[c.value][0]); redraw(uid); });
      } else if (it.type === 'range') {
        const g = el('div', 'rng'), out = el('output'), c = el('input'), fill = () => { out.textContent = show1(it, +c.value); c.style.setProperty('--p', (100 * (c.value - it.min)) / (it.max - it.min) + '%'); };
        c.type = 'range'; c.min = it.min; c.max = it.max; c.step = it.step || 1; c.value = get(id, it); fill(); c.id = uid; if (off) c.disabled = true;
        c.addEventListener('input', fill);
        c.addEventListener('change', () => { set(id, it, +c.value); redraw(uid); });
        g.append(c, out); end.append(g);
      } else if (it.type === 'color') {
        const c = put(el('input', 'clr')); c.type = 'color'; c.value = get(id, it); c.addEventListener('change', () => { set(id, it, c.value); redraw(uid); });
      } else if (it.type === 'text') {
        const c = put(el('input')); c.type = 'text'; c.value = get(id, it); c.placeholder = it.placeholder || String(it.def || '');
        c.addEventListener('change', () => { const v = c.value.trim() || it.def; set(id, it, v); c.value = v; });
      } else if (['hosts', 'urls', 'list'].includes(it.type)) {
        r.classList.add('col');
        const v = get(id, it), li0 = el('div', 'lst'); r.append(li0);
        for (const x of v) {
          const li = el('div', 'li'); li.append(el('span', '', x));
          if (it.move) li.append(btn('', it.moveLabel, () => { fresh(); const to = 'shared/' + it.move; set(to, it, [x, ...get(to, it).filter((y) => y !== x)]); set(id, it, get(id, it).filter((y) => y !== x)); redraw(uid); }));
          li.append(btn('', 'Убрать', () => { fresh(); set(id, it, get(id, it).filter((y) => y !== x)); redraw(uid); })); li0.append(li); }
        if (it.move) return r;   // сюда адрес попадает только кнопкой «Не здесь»
        const f = el('form', 'add'), c = el('input'), err = el('div', 'err'); c.type = 'text'; c.id = uid; c.placeholder = it.placeholder || ''; c.autocomplete = 'off'; c.spellcheck = false; err.setAttribute('role', 'alert');
        const a = el('button', 'b', 'Добавить'); a.type = 'submit'; f.append(c, a); r.append(f, err);
        f.addEventListener('submit', (e) => {
          e.preventDefault(); if (!c.value.trim()) return;
          const x = it.type === 'hosts' ? hostOf(c.value) : it.type === 'urls' ? urlOf(c.value) : c.value.trim();
          if (!x) { err.textContent = it.type === 'urls' ? 'Нужна ссылка, которая начинается с https://' : 'Это не похоже на адрес сайта. Пример: ' + (it.type === 'hosts' ? 'example.org' : it.placeholder); return; }
          fresh(); set(id, it, check(it, [...get(id, it), x])); redraw(uid);
        });
      } else if (it.type === 'action') {
        const name = it.button || 'Выполнить'; let armed = 0;
        const b = btn('b', name, () => {
          if (it.confirm && Date.now() - armed > 4000) { armed = Date.now(); b.textContent = it.confirm; setTimeout(() => { if (b.isConnected) b.textContent = name; }, 4000); return; }
          armed = 0; b.textContent = name; send('action', { id: prefix, key: it.key });
        });
        end.append(b);
      }
      else if (it.type === 'view') end.append(el('span', 'hint', 'только в плеере'));
      else end.append(el('span', 'hint', 'Обновите скрипты: эта страница не знает такой настройки'));   // пункт из более новой версии модуля
      const p = has(peers, prefix) && peers[prefix].def.see ? peers[prefix] : null;
      if (p) {
        const k = seeKey(it);
        if (!k) end.append(el('span', 'eye0'));
        else {
          const by = hiddenBy(p, it, hidden(p)), eid = 'e-' + uid;
          end.append(eye(eid, !!by, it.label, () => { setHidden(p, (h) => { if (h.has(k)) h.delete(k); else h.add(k); }); redraw(eid); }, by && by !== 'self' ? by : ''));
          // подпись только там, где скрытое действует: включено или изменено; у остальных хватает перечёркнутого глаза
          if (by) { const act = !off && plain(it) && (it.type === 'bool' ? get(id, it) : changed(id, it)); r.classList.add('hid'); if (act) l.append(el('div', 'why', it.type === 'bool' ? 'Скрыт в плеере, но включён и работает' : 'Скрыт в плеере, ваше значение действует')); }
        }
      }
      return r;
    }
    // простая строка: слева название и пояснение (первый ребёнок, в него можно дописать), справа управление
    function basicRow(label, hint, ctl) {
      const r = el('div', 'row'), l = el('div', 'l'), c = el('div', 'c');
      l.append(label); if (hint) l.append(el('div', 'hint', hint)); if (ctl) c.append(ctl); r.append(l, c); return r;
    }
    // список с выключателями: своя строка на каждый пункт, в значении лежат выключенные
    function checks(prefix, it, redraw) {
      const id = prefix + '/' + it.key, uid = uidOf(id), off = !!blockedAt(id), out = D.createDocumentFragment(), hid = new Set(get(id, it));
      const line = (label, hint, ctl) => { const r = basicRow(label, hint, ctl); if (off) r.classList.add('dis'); r.dataset.id = id; out.append(r); };
      if (!it.options.length) { line(el('div', 'hint', (off && it.emptyOff) || it.empty || 'Пока пусто'), '', null); return out; }
      const all = btn('b', 'Показать все', () => { set(id, it, []); redraw(uid + '-0'); });
      all.id = uid; all.disabled = off || !hid.size;
      line(el('div', 'lab', it.label), it.hint, all);
      it.options.forEach(([v, name, note], i) => {
        const lab = el('label', 'lab', name), c = el('input', 'sw');
        c.type = 'checkbox'; c.setAttribute('role', 'switch'); c.id = lab.htmlFor = uid + '-' + i; c.checked = !hid.has(v); c.disabled = off;
        c.addEventListener('change', () => { fresh(); const now = get(id, it).filter((x) => x !== v); set(id, it, c.checked ? now : [...now, v]); redraw(c.id); });
        line(lab, note, c);
      });
      return out;
    }
    hear('done', (o) => say(o.text || 'Готово', 4000));

    // ---------- разделы ----------
    let flow = [];      // разделы текущей вкладки: columns() раскладывает их в одну или две колонки
    const opened = (() => { try { return new Set(JSON.parse(sessionStorage.getItem('riki:open')) || []); } catch (e) { return new Set(); } })();
    // <details> помнит, открыт ли он; open = открыт, пока пользователь не закрыл
    function folding(s, key, open) {
      const k = (open ? '!' : '') + key;
      s.open = open ? !opened.has(k) : opened.has(k);
      s.addEventListener('toggle', () => { if (s.open !== !!open) opened.add(k); else opened.delete(k); try { sessionStorage.setItem('riki:open', JSON.stringify([...opened])); } catch (e) { /* ignore *∕ } });
    }
    // раздел: заголовок, подсказка, строки. o.fold = свёрнут, o.id = имя в адресе, o.extra = справа от заголовка, o.wide = во всю ширину, мимо колонок
    function sect(title, hint, o) {
      o = o || {};
      const s = el(o.fold ? 'details' : 'section'), c = el('div', 'rows');
      if (o.id) s.id = 's-' + o.id;
      if (title || o.extra) {
        const h = el(o.fold ? 'summary' : 'div', 'sh'); if (title) h.append(el('h3', '', title)); if (o.note) h.append(el('small', '', o.note)); if (o.extra) h.append(o.extra); s.append(h);
      }
      if (o.fold) folding(s, cur + '/' + o.id);
      if (hint) s.append(el('div', 'hint', hint)); s.append(c); main.append(s); if (o.wide) s.className = 'wide'; else flow.push(s); return c;
    }
    // две колонки на широком окне: порядок чтения сверху вниз, разрез там, где половина строк
    function columns() {
      main.classList.toggle('one', flow.length === 1);
      if (flow.length < 2) return;
      const w = flow.map((s) => 2 + (s.tagName === 'DETAILS' && !s.open ? 0 : s.querySelectorAll('.row').length)), all = w.reduce((a, b) => a + b, 0), two = el('div', 'cols'), a = el('div'), b = el('div');
      flow[0].before(two); two.append(a, b);
      let sum = 0; flow.forEach((s, i) => { (i && sum + w[i] / 2 > all / 2 ? b : a).append(s); sum += w[i]; });
      if (!b.childNodes.length) { two.classList.add('one'); main.classList.add('one'); }
    }
    function head(icon, name, sub) { const h = el('div', 'head'), t = el('div', 'ht'); t.append(el('h2', '', name)); if (sub) t.append(el('p', 'sub', sub)); if (icon) h.append(glyph(icon, name)); h.append(t); main.append(h); return h; }
    function banner(c, b) { const r = el('div', 'note'); r.setAttribute('role', 'note'); r.append(el('div', '', 'Не работает: ' + low(b.text))); c.append(r); }
    // поля, от которых зависит раздел или весь скрипт: показываем их прямо здесь
    // рядом со «Своим адресом Kinopub» — домены, где ответили «Не здесь», если такие есть
    const SKIP = 'shared/kinopub.skip';
    const fields = (o) => conds(o).filter((c) => c.set && index[c.set]).map((c) => c.set)
      .flatMap((id) => (id === 'shared/kinopub.hosts' && index[SKIP] && get(SKIP, index[SKIP].it).length ? [id, SKIP] : [id]));

    function common() {
      head('', 'Общее', 'Действует во всех скриптах сразу. Сохраняется само.');
      const m = /^([^/]+)(\/.*)?$/.exec(from);
      const all = Object.keys(index).filter((k) => k.startsWith('shared/')).map((k) => index[k].it);
      const nat = all.find((x) => x.key === 'native.pages');
      const mainOff = has(peers, 'player') && isOff(peers.player);
      if (nat && !mainOff && m && /^\/(item\/view|video)\//.test(m[2] || '')) {
        const c = sect('Страница, с которой вы пришли'), v = get('shared/native.pages', nat), isN = v.includes(from), r = el('div', 'row'), l = el('div', 'l'), e = el('div', 'c');
        l.append(el('div', 'lab', from), el('div', 'hint', isN ? 'Здесь работает плеер сайта' : 'Здесь работает Плеер'));
        e.append(btn('b', isN ? 'Вернуть Плеер' : 'Показать плеер сайта', () => { fresh(); const w = get('shared/native.pages', nat); set('shared/native.pages', nat, isN ? w.filter((x) => x !== from) : [...w.filter((x) => x !== from), from]); draw(); })); r.append(l, e); c.append(r);
      }
      const groups = [];
      for (const it of all) { let g = groups.find((x) => x.t === (it.group || '')); if (!g) groups.push(g = { t: it.group || '', a: [] }); g.a.push(it); }
      for (const g of groups) { const c = sect(g.t); for (const it of g.a) c.append(row('shared', it, keep)); }
      sect('Вид').append(row('shared', UI_ITEM, keep));
      const roles = {};
      for (const p of list()) if (!isOff(p)) for (const r of p.def.roles || []) { const k = p.id + '/' + r.on, o = r.on && index[k]; if (o ? get(k, o.it) && !blockedAt(k) : !why(p.id, p.def)) (roles[r.id] = roles[r.id] || []).push({ r, p }); }
      const dup = Object.values(roles).filter((a) => a.length > 1);
      if (dup.length) {
        const c = sect('Одинаковые скрипты', 'Мешать друг другу они не будут: работает один, остальные уступают ему. Лишний можно выключить в Violentmonkey.');
        for (const a of dup) { const s = a.slice().sort((x, y) => (y.r.rank || 0) - (x.r.rank || 0)), r = el('div', 'row'), l = el('div', 'l'); l.append(el('div', 'lab', a[0].r.title), el('div', 'hint', 'Работает «' + s[0].p.name + '», уступает: ' + s.slice(1).map((x) => '«' + x.p.name + '»').join(', '))); r.append(l); c.append(r); }
      }
      move();
    }

    // ---------- второй компьютер ----------
    // Едет весь документ: значения, адреса, выключатели и скрытые пункты всех скриптов. Панель хранит и то, чьего скрипта здесь пока нет
    const MOVE = 'Второй компьютер';
    let strBox = null;   // поле для строки: null = скрыто, иначе { paste, v }; перерисовка страницы набранное не стирает
    // Две функции без кнопок и буфера: собрать всё и применить чужое. К ним же потом можно подключить любое хранилище
    function snapshot() { fresh(); return { schema: SCHEMA, items }; }
    // force: вставка руками, присланное важнее здешнего. Иначе слияние по времени: у каждой настройки побеждает более позднее.
    // Возвращает число изменённых настроек
    function applyDoc(d, force) {
      fresh();
      const now = Date.now(), out = {};
      for (const id in d.items) {
        const x = d.items[id];
        if (force) out[id] = { v: x.v, t: Math.max(now, ((items[id] && items[id].t) || 0) + 1) };
        else if (newer(x, items[id])) out[id] = x;
      }
      Object.assign(items, out); deliver(out, null);
      return Object.keys(out).length;
    }
    function move() {
      const c = sect(MOVE, 'Копируются настройки всех скриптов: что включено, все значения и адреса сайтов. Нажмите «Скопировать настройки» здесь, отправьте себе строку, на другом компьютере откройте эту же страницу и нажмите «Вставить настройки». Сами скрипты там должны быть уже установлены.', { id: 'move', wide: true });
      const r = el('div', 'row col'), bar = el('div', 'add wr'); c.append(r);
      const exp = btn('b', 'Скопировать настройки', async () => {
        const str = text.encode(snapshot()), ok = await copy(str);
        strBox = ok ? null : { paste: false, v: str }; keep('riki-exp');
        if (!ok) { const t = D.getElementById('riki-str'); t.focus(); t.select(); }
        say(ok ? 'Настройки скопированы. Откройте эту страницу на другом компьютере и нажмите «Вставить настройки»' : 'Буфер обмена недоступен: скопируйте строку из поля сами', 5000);
      });
      const imp = btn('b', 'Вставить настройки', () => { strBox = { paste: true, v: '' }; keep('riki-str'); });
      exp.id = 'riki-exp'; imp.id = 'riki-imp'; bar.append(exp, imp); r.append(bar);
      if (!strBox) return;
      const ta = el('textarea'); ta.id = 'riki-str'; ta.spellcheck = false; ta.value = strBox.v; ta.readOnly = !strBox.paste; ta.setAttribute('aria-label', 'Строка настроек');
      ta.placeholder = 'Вставьте сюда скопированное: строка начинается с riki1:'; ta.addEventListener('input', () => { strBox.v = ta.value; }); r.append(ta);
      if (!strBox.paste) return;
      const apply = btn('b p', 'Применить', () => {
        const d = text.decode(ta.value); if (!d) { say('Это не настройки: строка начинается с riki1:', 5000); return; }
        const n = applyDoc(d, true); strBox = null; draw(); if (!failed()) say('Настройки применены: ' + n + '. Открытые вкладки обновите', 5000);
      });
      apply.id = 'riki-apply'; const b2 = el('div', 'add'); b2.append(apply); r.append(b2);
    }

    // ---------- страница скрипта ----------
    const secId = (s, i) => s.id || String(i + 1);
    // отступ: пункт зависит от другого, который стоит выше в этом же разделе
    const depthIn = (s, it) => conds(it).some((c) => c.on && c.on !== 'on' && s.items.slice(0, s.items.indexOf(it)).some((x) => x.key === c.on));
    const parentOf = (s, it) => { const c = conds(it).find((c) => c.on && c.on !== 'on'), x = c && s.items.find((x) => x.key === c.on); return x ? x.label : ' '; };
    function script(p) {
      const secs = p.def.sections || [], pw = powerOf(p), whole = why(p.id, p.def), h = head(p.def.icon || 'x', p.name, (pw && isOff(p) ? 'Выключен' : whole ? 'Не работает' : 'Работает') + ' · версия ' + p.version);
      if (pw) {
        const r = el('div', 'pw'), c = el('input', 'sw'), id = p.id + '/on'; r.dataset.id = id; c.type = 'checkbox'; c.id = uidOf(id); c.checked = !isOff(p); c.setAttribute('role', 'switch'); c.setAttribute('aria-label', '«' + p.name + '» включён');
        c.addEventListener('change', () => { set(id, pw, c.checked); keep(c.id); });
        r.append(c); h.append(r); if (isOff(p)) main.append(el('p', 'hint lead', 'Скрипт выключен. Включите его справа вверху.' + (pw.hint ? ' ' + pw.hint : '')));
      }
      const need = (c, o, b) => { if (b) banner(c, b); for (const id of fields(o)) c.append(row('shared', index[id].it, keep)); };
      if ((whole && !(pw && isOff(p))) || fields(p.def).length) need(sect(''), p.def, whole);
      const left = [], down = !!pw && isOff(p);
      // раздел с with виден, пока тот пункт включён; иначе его пункты уезжают в раздел into
      const moved = {}, away = (s) => !!(s.with && index[p.id + '/' + s.with]) && !get(p.id + '/' + s.with, index[p.id + '/' + s.with].it);
      for (const s of secs) if (away(s)) (moved[s.into] = moved[s.into] || []).push(...s.items);
      // разделы с more лежат под одной кнопкой «Все настройки»
      const key = p.id + '/all', tail = secs.filter((s) => s.more), box = tail.length ? el('div', 'allsec') : null;
      if (tail.some((s, i) => at && at === secId(s, secs.indexOf(s)))) opened.add(key);
      secs.forEach((s, i) => {
        if (away(s) || (s.more && !opened.has(key))) return;
        const its = [...s.items, ...(moved[s.id] || [])].filter((it) => !(it.key === 'on' && it === pw)); if (!its.length) return;
        const b = whole ? null : why(p.id, p.def, s), ks = [...new Set(its.map(seeKey).filter(Boolean))], h0 = hidden(p), n = its.filter((it) => changed(p.id + '/' + it.key, it)).length, sid = secId(s, i);
        let extra = null;
        if (p.def.see && ks.length) {
          const none = ks.every((k) => h0.has(k)), eid = 'e-s-' + sid;
          extra = eye(eid, none, 'весь раздел «' + s.title + '»', (e) => { e.preventDefault(); setHidden(p, (x) => { for (const k of ks) if (none) x.delete(k); else x.add(k); }); keep(eid); });
          extra.title = none ? 'Раздел скрыт в плеере. Показать' : 'Скрыть весь раздел в плеере';
        }
        const u = s.use && index[p.id + '/' + s.use[0]], used = !!u && get(p.id + '/' + s.use[0], u.it) === s.use[1], fold = u ? !used : s.fold;
        const c = sect(s.title, s.hint, { id: sid, fold, extra, note: used ? 'действует сейчас' : fold && n ? 'изменено ' + n : '' });
        need(c, s, down ? null : b);
        for (const it of its) c.append(row(p.id, it, keep, !!(whole || b || down || s.quiet), depthIn(s, it) && parentOf(s, it)));
        if (down) for (const r of c.querySelectorAll('.row.dis')) r.title = 'Скрипт выключен';
        left.push([sid, s.title]);
        if (s.more) box.append(flow.pop());
      });
      if (box) {
        const n = tail.flatMap((s) => s.items).filter((it) => changed(p.id + '/' + it.key, it)).length, on = opened.has(key);
        const b = btn('b', on ? 'Свернуть остальные настройки' : 'Все настройки' + (n ? ' · изменено ' + n : ''), () => { if (on) opened.delete(key); else opened.add(key); at = ''; writeUrl(false); keep('riki-all'); });
        b.id = 'riki-all'; b.setAttribute('aria-expanded', String(on));
        const bar = el('div', 'wide more'); bar.append(b); main.append(bar, box);
      }
      aside(p, left);
      for (const t of def.tabs || []) if (t.foot) t.foot(api, p);   // «Изменения» от «Панели»
    }
    // справа: разделы, панель в плеере, сброс
    function aside(p, left) {
      if (left.length > 2) {
        const n = el('div', 'toc'); n.append(el('h4', '', 'Разделы'));
        for (const [id, t] of left) n.append(btn('lnk', t, () => { at = id; writeUrl(false); show(id); })); tools.append(n);
      }
      const its = seen(p);
      if (p.def.see && its.length) {
        const h = hidden(p), keys = new Map(); for (const it of its) keys.set(seeKey(it), (keys.get(seeKey(it)) || !!hiddenBy(p, it, h)));
        const vis = [...keys.values()].filter((x) => !x).length, top1 = new Set(its.filter((it) => it.main).map(seeKey)), rest0 = [...keys.keys()].filter((k) => !top1.has(k));
        const b = el('div', 'see'); b.append(el('h4', '', 'Панель в плеере'), el('div', 'cnt', 'Видно ' + vis + ' из ' + keys.size));
        const all = btn('b', 'Показать всё', () => { setHidden(p, (x) => x.clear()); keep('riki-see-all'); }), few = btn('b', 'Только главное', () => { setHidden(p, (x) => { x.clear(); for (const k of rest0) x.add(k); }); keep('riki-see-main'); });
        all.id = 'riki-see-all'; few.id = 'riki-see-main'; all.disabled = !h.size; few.disabled = h.size === rest0.length && rest0.every((k) => h.has(k));
        const bar = el('div', 'add wr'); bar.append(few, all);
        b.append(bar, el('div', 'hint', 'Глаз у пункта убирает его из панели плеера. Настройка при этом работает как работала.')); tools.append(b);
      }
      const all = (p.def.sections || []).flatMap((s) => s.items).filter((it) => it.key !== 'on' && changed(p.id + '/' + it.key, it));
      if (!all.length) return;
      const r = el('div', 'rst'), T0 = 'Вернуть всё к исходному'; r.append(el('h4', '', 'Изменено настроек: ' + all.length));
      let armed = 0;
      const b = btn('lnk', T0, () => {
          if (Date.now() - armed > 4000) { armed = Date.now(); b.textContent = 'Точно вернуть? Нажмите ещё раз'; setTimeout(() => { if (b.isConnected) b.textContent = T0; }, 4000); return; }
          const ch = {}; for (const it of all) ch[p.id + '/' + it.key] = it.def;
          push(ch, 'Исходные настройки вернулись. Открытые вкладки обновите'); draw();
      });
      r.append(b); tools.append(r);
    }

    const norm = (s) => String(s || '').toLowerCase().replaceAll('ё', 'е').replace(/[^a-zа-я0-9⌥⌘⇧]+/g, ' ').trim();
    // только с начала слова: «ночной» не должен находить «плёночные»
    const starts = (t, w) => (' ' + t).includes(' ' + w);
    // у длинных слов отбрасываем окончание: «яркость» находит и «яркости»
    function search() {
      const words = norm(query).split(' ').filter(Boolean).map((w) => (w.length > 5 ? w.slice(0, -2) : w.length > 4 ? w.slice(0, -1) : w)), MAX = 60; let n = 0, more = 0;
      const fits = (s) => { const t = norm(s + ' ' + keys(s)); return words.length > 0 && words.every((w) => starts(t, w)); };
      const h = head('', 'Поиск'), sub = el('p', 'sub'); h.firstChild.append(sub);
      const group = (crumb, go, rows, make) => {
        if (!rows.length) return;
        const fit = rows.slice(0, Math.max(0, MAX - n)); n += rows.length; more += rows.length - fit.length; if (!fit.length) return;
        const c = sect('', '', { extra: btn('crumb', crumb, go) }); for (const x of fit) c.append(make ? make(x) : row(x[0], x[1], keep));
      };
      const names = list().filter((p) => !p.def.panel && fits(p.name));
      if (names.length) { const c = sect('Скрипты'); for (const p of names) { const r = el('div', 'row'), l = el('div', 'l'), e = el('div', 'c'); l.append(el('div', 'lab', p.name)); e.append(btn('b', 'Открыть', () => open(p.id))); r.append(l, e); c.append(r); n++; } }
      if (fits(MOVE + ' настройки, перенос настроек на другой компьютер, копия, скопировать, вставить, экспорт, импорт')) { const r = el('div', 'row'), e = el('div', 'c'); r.append(el('div', 'lab', MOVE)); e.append(btn('b', 'Открыть', () => open('common', 'move'))); r.append(e); sect('').append(r); n++; }
      const words1 = (it) => [it.label, it.hint, it.find, ...(it.options || []).map((o) => o[1])].join(' ');
      for (const p of list()) (p.def.sections || []).forEach((s, i) => group(p.name + ' › ' + s.title, () => (p.def.panel ? open(def.tabs[0].id) : open(p.id, secId(s, i))), s.items.filter((it) => fits(p.name + ' ' + s.title + ' ' + words1(it)) && fits1(it, s, p)).map((it) => [p.id, it])));
      // слова только из названия скрипта: его строка уже показана, все настройки подряд не вываливаем
      function fits1(it, s, p) { const own1 = norm(s.title + ' ' + words1(it)), name = norm(p.name); return words.some((w) => starts(own1, w) && !starts(name, w)) || words.every((w) => starts(own1, w)); }
      group('Общее', () => open('common'), [...Object.keys(index).filter((k) => k.startsWith('shared/')).map((k) => index[k].it), UI_ITEM].filter((it) => fits((it.group || '') + ' ' + words1(it))).map((it) => ['shared', it]));
      for (const t of def.tabs || []) if (t.search) for (const g of t.search(api, fits)) group(g.crumb, g.go, g.rows, g.make);   // «Что умеют» и «Изменения»
      sub.textContent = n ? 'Найдено: ' + n + (more ? '. Показаны первые ' + MAX + ', уточните запрос' : '') : 'Ничего не нашлось. Попробуйте другое слово, например «резкость» или «громкость».';
    }

    // ---------- адрес: #riki/<вкладка>/<раздел> ----------
    const tabs = def.tabs || [], tabOf = (id) => tabs.find((t) => t.id === id);
    const known = (id) => id === 'common' || !!tabOf(id) || (has(peers, id) && !peers[id].def.panel);
    function readUrl() { const m = /^#riki\/([\w-]+)(?:\/([\w-]+))?/.exec(location.hash) || (onPath() && !hashed() && /^#([\w-]+)(?:\/([\w-]+))?/.exec(location.hash)); cur = m ? m[1] : null; at = (m && m[2]) || ''; if (cur === 'move') { cur = 'common'; at = 'move'; } }
    // на новом адресе после загрузки: PAGE — первая вкладка, PAGE#<вкладка>/<раздел> — остальные. На старом всегда #riki/…
    const clean = () => onPath() && D.documentElement.hasAttribute('data-riki-clean');
    const short = (tail) => (tabs[0] && tail === tabs[0].id ? '' : '#' + tail);
    const bare = () => location.pathname + location.search;
    function writeUrl(add) {
      const tail = cur + (at ? '/' + at : ''), u = clean() ? short(tail) : '#riki/' + tail;
      if (location.hash !== u) history[add ? 'pushState' : 'replaceState'](add ? null : history.state, '', u || bare());
    }
    // «Назад» и ручная правка адреса: за popstate идёт hashchange, а прежние версии на нём без «#riki» перезагружают страницу
    function hold() {
      if (!hashed()) history.replaceState(history.state, '', '#riki' + (location.hash ? '/' + location.hash.slice(1) : ''));
      setTimeout(settle, 50);
    }
    function settle() {
      D.documentElement.setAttribute('data-riki-clean', '');
      const m = /^#riki(?:\/([\w\/-]+))?(?=\?|$)/.exec(location.hash);
      if (m) history.replaceState(from ? { rikiFrom: from } : history.state, '', short(m[1] || cur + (at ? '/' + at : '')) || bare());
    }
    function open(id, sec) { cur = id; at = sec || ''; query = find.value = ''; drawer(false); draw(); writeUrl(true); if (at) show(at); else window.scrollTo(0, 0); }
    window.addEventListener('popstate', () => { if (!isRiki()) return; readUrl(); query = find.value = ''; draw(); if (clean()) hold(); if (at) show(at); });
    // показать раздел: раскрыть, прокрутить
    function show(id) {
      const s = D.getElementById('s-' + id); if (!s) return;
      if (s.tagName === 'DETAILS') { s.open = true; s.dispatchEvent(new Event('toggle')); }   // сразу: своё событие приходит позже, а перерисовка до него закрыла бы раздел
      s.scrollIntoView({ block: 'start' }); s.classList.add('hit'); setTimeout(() => s.classList.remove('hit'), 1200);
    }

    // ---------- вся страница ----------
    function menu() {
      nav.replaceChildren();
      const tab = (id, name, icon, state, note) => {
        const b = btn('', '', () => open(id)); b.dataset.tab = id; b.setAttribute('aria-current', String(cur === id && !query));
        b.append(glyph(icon, name), el('span', 'nm', name));
        // отметка только там, где что-то не так: выключен или не работает. Состояние читалке с экрана говорится всегда
        if (state) {
          if (state !== 'on') { const s = el('small', 'state ' + state, state === 'off' ? 'выкл' : '!'); s.setAttribute('aria-hidden', 'true'); b.append(s); b.classList.add('is' + state); b.title = note.charAt(0).toUpperCase() + note.slice(1); }
          b.append(el('span', 'sr', ', ' + note));
        }
        nav.append(b); return b;
      };
      for (const t of tabs) tab(t.id, t.title, t.icon);   // свои вкладки хозяина («Скрипты» и «Что умеют» у «Панели»)
      tab('common', 'Общее', ICONS.common); nav.append(el('hr'));
      const boss = (p) => { const c = conds(p.def).find((x) => x.script); return c ? c.script : ''; }, ps = list().filter((p) => !p.def.panel);
      const one = (p) => { const b = why(p.id, p.def); return isOff(p) ? tab(p.id, p.name, p.def.icon, 'off', 'выключен') : tab(p.id, p.name, p.def.icon, b ? 'wait' : 'on', b ? 'не работает: ' + low(b.text) : 'включён'); };
      for (const p of ps) if (!has(peers, boss(p))) { one(p); for (const q of ps) if (boss(q) === p.id) one(q).classList.add('dep'); }
    }
    function draw() {
      const y = window.scrollY;
      reindex(); theme();
      if (!cur && !from && !onPath()) { try { cur = sessionStorage.getItem('riki:tab'); } catch (e) { /* ignore *∕ } }
      if (!known(cur)) { cur = tabs.length && !from ? tabs[0].id : 'common'; at = ''; }
      try { sessionStorage.setItem('riki:tab', cur); } catch (e) { /* ignore *∕ }
      menu(); main.replaceChildren(); tools.replaceChildren(); flow = [];
      let name;
      if (query) { search(); name = 'Поиск'; }
      else if (tabOf(cur)) { tabOf(cur).draw(api); name = tabOf(cur).title; }
      else if (cur === 'common') { common(); name = 'Общее'; }
      else { script(peers[cur]); name = peers[cur].name; }
      columns(); place(); body.classList.toggle('solo', !tools.childNodes.length);
      title.textContent = name + ' · Панель скриптов';
      window.scrollTo(0, y);
    }
    // узкое окно: боковая колонка встаёт под заголовком скрипта
    const slim = matchMedia('(max-width:1220px)'), place = () => { const h = main.querySelector('.head'); if (slim.matches && h) h.after(tools); else body.append(tools); };
    slim.addEventListener('change', place);
    const keep = (uid) => { draw(); const n = uid && D.getElementById(uid); if (n) n.focus({ preventScroll: true }); };

    // ---------- клавиатура ----------
    find.addEventListener('input', () => { const q = find.value.trim(); if (q === query) return; query = q; draw(); window.scrollTo(0, 0); });
    D.addEventListener('keydown', (e) => {
      const a = D.activeElement, field = a && (/^(TEXTAREA|SELECT)$/.test(a.tagName) || (a.tagName === 'INPUT' && !/^(checkbox|range|color)$/.test(a.type)));
      if ((e.key === '/' || e.code === 'Slash') && !e.shiftKey && !e.metaKey && !e.ctrlKey && !e.altKey && !field) { e.preventDefault(); find.focus(); find.select(); return; }
      if (e.key === 'Escape') {
        if (app.classList.contains('menu')) { drawer(false); burger.focus(); }
        else if (a === find || query) { query = find.value = ''; draw(); if (a === find) find.blur(); }
        return;
      }
      if (e.key === 'ArrowDown' && a === find && query) { const n = main.querySelector('.row input:not(:disabled),.row select:not(:disabled),.row button:not(:disabled)'); if (n) { e.preventDefault(); n.focus(); } return; }
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && nav.contains(a)) { const l = [...nav.querySelectorAll('button')], n = l[l.indexOf(a) + (e.key === 'ArrowDown' ? 1 : -1)]; e.preventDefault(); if (n) n.focus(); }
    });

    // ---------- сбор и раздача копий ----------
    function collect() {
      let n = 0; const take = (k, x) => { if (newer(x, items[k])) { items[k] = x; n++; } };
      for (const p of Object.values(peers)) for (const k in p.doc.items) take(k, p.doc.items[k]);
      // настройки скриптов с прежними id: новый берёт их, пока у него нет более свежих
      for (const p of Object.values(peers)) if (p.def.was) for (const k of Object.keys(items)) { const to = renamed(k, Object.assign({ id: p.id }, p.def)); if (to && index0(p, to)) take(to, items[k]); }
      return n;
    }
    const index0 = (p, id) => (p.def.sections || []).some((s) => s.items.some((it) => p.id + '/' + it.key === id));
    function gather() {
      const n = collect(); send('set', { items, keep: Object.values(peers).some((p) => p.def.panel) });
      return n;
    }
    function fresh() { send('who'); collect(); }   // перед изменением списка: в другой вкладке могли добавить своё
    // пишут прямо сейчас: перерисовка стёрла бы набранное (строка поиска живёт отдельно, ей не мешает)
    const typing = () => { const a = D.activeElement; return !!a && a !== find && /^(INPUT|TEXTAREA)$/.test(a.tagName) && a.type !== 'checkbox' && !!a.value; };
    // для своей вкладки хозяина
    const api = {
      main, el, btn, sect, head, say, copy, seg, basicRow, urlOf, glyph, low, peers: () => peers, open,
      why: (p) => why(p.id, p.def),
      // выключатель: null (нет) или { on, live }
      power(p) { const it = powerOf(p); return it && { on: !isOff(p), live: !!it.live }; },
      push, fresh, item: (id) => items[id], draw: keep, listen, folding, goTo,
      has: (id) => has(peers, id), setting: (id) => has(index, id),
      row: (key) => row(def.id, index[def.id + '/' + key].it, keep),
      redraw: () => { if (!query && !typing()) keep((D.activeElement || {}).id); },
    };
    gather(); readUrl();
    // вкладка скрипта, который ещё не отозвался: адрес не переписываем, join() откроет её, когда он появится. Любое действие человека это отменяет
    let wait = cur && !known(cur) ? cur : null;
    for (const t of ['pointerdown', 'click', 'keydown', 'input']) window.addEventListener(t, () => { if (wait) { wait = null; writeUrl(false); } }, true);
    window.addEventListener('popstate', () => { wait = null; });
    draw(); if (!from && !wait) writeUrl(false); if (at) show(at);
    // секунда после load: скрипты прежних версий к этому времени запустились и увидели «#riki»
    if (onPath()) { const later = () => setTimeout(settle, 1000); if (D.readyState === 'complete') later(); else window.addEventListener('load', later, { once: true }); }
    let q = 0;
    // скрипт загрузился позже остальных или настройки поменяли в другой вкладке
    let isNew = false;
    return { join(p, first) {
      if (!first && !Object.keys(p.doc.items).some((k) => newer(p.doc.items[k], items[k]))) return;
      isNew = isNew || first; clearTimeout(q);
      q = setTimeout(() => { gather(); if (isNew) { readUrl(); if (!cur) isNew = false; } if (isNew || !typing()) keep((D.activeElement || {}).id); if (isNew && (at === 'move' || (wait && cur === wait))) show(at); if (wait && known(wait)) wait = null; isNew = false; }, 30);
    } };
  }
}

// ---------------------------------------------------------------------- настройки этого скрипта
const R = rikiInit(Object.assign({ name: "Удар", version: "1.4.16" }, {
    id: 'udar', icon: 'M13 2L4 14h7l-1 8 9-12h-7z', name: 'Удар', version: '1.4.16', order: 5.5, when: { script: 'player', name: 'Плеер', api: 1, why: 'Нужен «Плеер»' },
    shared: [{ key: 'kinopub.hosts', group: 'Адреса сайтов', type: 'hosts', def: [], label: 'Свой адрес Kinopub', placeholder: 'адрес из строки браузера',
      hint: 'Скрипты Kinopub работают только на этих адресах. Первый в списке используется для ссылок с Кинопоиска.' },
    { key: 'kinopub.skip', group: 'Адреса сайтов', type: 'hosts', def: [], label: 'Где вы ответили «Не здесь»', move: 'kinopub.hosts', moveLabel: 'Включить',
      hint: '«Включить» переносит адрес в список выше. «Убрать»: скрипты снова спросят на этом сайте.' }],
    sections: [
      { id: 'fx', title: 'Удар', items: [
        { key: 'on', type: 'bool', def: false, live: true, label: 'Включён', hint: 'В тёмных сценах пламя из фильма выходит на чёрные полосы и мягко освещает кадр. Срабатывает редко: в большинстве фильмов почти всё время не видно ничего. При первом включении качает 99 МБ (модель глубины, один раз на каждый сайт). Выключено: нет ни кнопки, ни ⌥U, ни нагрузки.' },
        { key: 'fx', gm: 'udar1', path: 'on', type: 'bool', def: true, live: true, needs: 'on', label: 'Показывать эффекты', hint: 'Быстро сравнить с исходным: ⌥U' },
        { key: 'btn.udar', type: 'bool', def: true, live: true, needs: 'on', label: 'Строка в меню «Улучшения»' },
      ] },
      { id: "light", title: "Свет", items: [
        { key: "mod.relight", gm: 'udar1', path: "mods.relight.on", type: 'bool', def: true, live: true, needs: 'on', see: true, main: true, label: "Свет живёт в сцене", hint: "Огонь и взрывы в кадре освещают лица, стены и предметы вокруг по глубине, с тенями" },
        { key: "mod.relight.strength", gm: 'udar1', path: "mods.relight.strength", type: "range", def: 100, min: 0, max: 200, step: 5, live: true, see: true, needs: "mod.relight", label: "Свет живёт в сцене: сила" },
        { key: "mod.relight.lamps", gm: 'udar1', path: "mods.relight.lamps", type: "bool", def: false, live: true, see: true, needs: "mod.relight", label: "Свет живёт в сцене: светить и от ламп, окон и экранов", hint: "Эксперимент: вокруг тёмных фигур бывает дымка." },
        { key: "mod.relight.amb", gm: 'udar1', path: "mods.relight.amb", type: "range", def: 50, min: 0, max: 100, step: 5, live: true, see: true, needs: "mod.relight", label: "Свет живёт в сцене: контраст с тенью" },
        { key: "mod.air", gm: 'udar1', path: "mods.air.on", type: 'bool', def: true, live: true, needs: 'on', see: true, label: "Лучи в воздухе", hint: "Свет огня виден в дыму и пыли, близкие фигуры режут его тенями" },
        { key: "mod.air.strength", gm: 'udar1', path: "mods.air.strength", type: "range", def: 100, min: 0, max: 200, step: 5, live: true, see: true, needs: "mod.air", label: "Лучи в воздухе: сила" },
        { key: "mod.frame", gm: 'udar1', path: "mods.frame.on", type: 'bool', def: true, live: true, needs: 'on', see: true, label: "Выход за раму", hint: "Огонь освещает чёрные полосы. По желанию полосы заходят на фильм, а близкие предметы остаются поверх них" },
        { key: "mod.frame.strength", gm: 'udar1', path: "mods.frame.strength", type: "range", def: 100, min: 0, max: 200, step: 5, live: true, see: true, needs: "mod.frame", label: "Выход за раму: сила" },
        { key: "mod.frame.inset", gm: 'udar1', path: "mods.frame.inset", type: "range", def: 0, min: 0, max: 10, step: 1, live: true, see: true, needs: "mod.frame", label: "Выход за раму: полосы заходят на фильм, % высоты" },
        { key: "mod.frame.always", gm: 'udar1', path: "mods.frame.always", type: "bool", def: false, live: true, see: true, needs: "mod.frame", label: "Выход за раму: и без чёрных полос" },
        { key: "mod.frame.fly", gm: 'udar1', path: "mods.frame.fly", type: "bool", def: false, live: true, see: true, needs: "mod.frame", label: "Выход за раму: вылет за край", hint: "Эксперимент: при резком движении рвётся." },
      ] },
      { id: "film", title: "Кино", fold: true, items: [
        { key: "mod.film-volume", gm: 'udar1', path: "mods.film-volume.on", type: 'bool', def: false, live: true, needs: 'on', see: true, label: "Объём", hint: "Лица и предметы выходят вперёд, фон отступает" },
        { key: "mod.film-volume.strength", gm: 'udar1', path: "mods.film-volume.strength", type: "range", def: 100, min: 0, max: 200, step: 5, live: true, see: true, needs: "mod.film-volume", label: "Объём: сила" },
        { key: "mod.film-night", gm: 'udar1', path: "mods.film-night.on", type: 'bool', def: false, live: true, needs: 'on', see: true, label: "Ночь и лампы", hint: "Тени читаются, лампы светят на всё вокруг, глаз привыкает к свету после склейки" },
        { key: "mod.film-night.strength", gm: 'udar1', path: "mods.film-night.strength", type: "range", def: 100, min: 0, max: 200, step: 5, live: true, see: true, needs: "mod.film-night", label: "Ночь и лампы: сила" },
        { key: "mod.film-texture", gm: 'udar1', path: "mods.film-texture.on", type: 'bool', def: false, live: true, needs: 'on', see: true, label: "Фактура", hint: "Кожа, ткань, камень: детали собираются из соседних кадров" },
        { key: "mod.film-texture.strength", gm: 'udar1', path: "mods.film-texture.strength", type: "range", def: 100, min: 0, max: 200, step: 5, live: true, see: true, needs: "mod.film-texture", label: "Фактура: сила" },
        { key: "mod.film-color", gm: 'udar1', path: "mods.film-color.on", type: 'bool', def: false, live: true, needs: 'on', see: true, label: "Плотный цвет", hint: "Цвет гуще, как на плёнке; кожа и серое на месте" },
        { key: "mod.film-color.strength", gm: 'udar1', path: "mods.film-color.strength", type: "range", def: 100, min: 0, max: 200, step: 5, live: true, see: true, needs: "mod.film-color", label: "Плотный цвет: сила" },
      ] },
      { id: "fire", title: "Огонь и взрывы", items: [
        { key: "mod.phys-fire", gm: 'udar1', path: "mods.phys-fire.on", type: 'bool', def: true, live: true, needs: 'on', see: true, main: true, label: "Огонь за рамой", hint: "Пламя из фильма продолжается на чёрных полосах, движется и гаснет, как настоящее" },
        { key: "mod.phys-fire.strength", gm: 'udar1', path: "mods.phys-fire.strength", type: "range", def: 100, min: 0, max: 200, step: 5, live: true, see: true, needs: "mod.phys-fire", label: "Огонь за рамой: сила" },
        { key: "mod.phys-fire.glare", gm: 'udar1', path: "mods.phys-fire.glare", type: "bool", def: false, live: true, see: true, needs: "mod.phys-fire", label: "Огонь за рамой: взрыв освещает весь кадр", hint: "Эксперимент: тёмные места и фигуры перед огнём бледнеют." },
        { key: "mod.phys-sparks", gm: 'udar1', path: "mods.phys-sparks.on", type: 'bool', def: false, live: true, needs: 'on', see: true, label: "Искры", hint: "Летят из огня и взрывов по физике: тяжесть, воздух, остывание; вылетают за кадр" },
        { key: "mod.phys-sparks.strength", gm: 'udar1', path: "mods.phys-sparks.strength", type: "range", def: 100, min: 0, max: 200, step: 5, live: true, see: true, needs: "mod.phys-sparks", label: "Искры: сила" },
        { key: "mod.phys-bass", gm: 'udar1', path: "mods.phys-bass.on", type: 'bool', def: false, live: true, needs: 'on', see: true, label: "Бас от взрыва", hint: "В момент взрыва добавляет низкий удар; громкость плеера и «без звука» учитываются" },
        { key: "mod.phys-bass.strength", gm: 'udar1', path: "mods.phys-bass.strength", type: "range", def: 100, min: 0, max: 200, step: 5, live: true, see: true, needs: "mod.phys-bass", label: "Бас от взрыва: сила" },
      ] },
      { id: 'menu', title: 'Что ещё показывать в меню плеера', fold: true, items: [
        { key: 'stat', type: 'view', see: true, label: 'Строка состояния' },
      ] },
    ],
  }));
{ const o = GM_getValue('udar1', null);
if (o && o.mods && o.mods.depth && !(o.v >= 3)) {
  const D = R._.doc.items, m = {}, put = (k, v) => { const id = 'udar/mod.' + k; m[id] = { v, t: ((D[id] && D[id].t) || 1) + 1 }; };
  // 1.4.2: то же с искрами (v: 3)
  for (const id of [...(o.v >= 2 ? [] : ['film-volume', 'film-night', 'film-texture', 'film-color']), 'phys-sparks']) if (o.mods[id] && o.mods[id].on) put(id, false);
  if (!(o.v >= 2) && o.mods.frame && o.mods.frame.inset) put('frame.inset', 0);
  R._.merge(m); const n = GM_getValue('udar1', o); n.v = 3; GM_setValue('udar1', n);
} }
// 1.4.3: после установки выключен. Прежнее «вкл» было значением по умолчанию: один раз пишем «выкл» новым временем, чтобы его не вернули
// ни копия «Панели», ни её «Вернуть как было». Отметка отдельным ключом: udar1 вкладка со старой версией перезаписывает целиком
if (!GM_getValue('udar:off0')) {
  const x = R._.doc.items['udar/on'];
  R._.merge({ 'udar/on': { v: false, t: Math.max(Date.now(), ((x && x.t) || 0) + 1) } }); GM_setValue('udar:off0', 1);
}
// пункт в меню Violentmonkey есть, только пока «Удар» включён
{ const menu = R.menu; R.menu = () => R.on('on', (v) => { if (v) menu(); else try { GM_unregisterMenuCommand('Настройки'); } catch (e) { /* пункта и не было *∕ } }, true); }
R.menu();
if (R.off) return;   // выключен на странице настроек: дальше ни стилей, ни слушателей, ни запросов
if (R.page) return;
// ======================================================================================================================
// МОСТ: модули, которым нужен мир страницы (плееры, перехват функций сайта), работают в нём БЕЗ функций GM.
// Скрипт стоит в мире расширения (@inject-into content): там проверка адреса, настройки и хранилище, страница туда не дотягивается.
// В мир страницы уходит inline-<script> с кодом модулей и снимком их собственных настроек (rikiPage в page.js). Обратно по событиям
// DOM (detail = строка JSON) приходят только четыре просьбы:
//   { set: ключ, v }   записать родной ключ модуля: только из списка keys (точное имя или «начало*»), не больше 1 МБ
//   { del: ключ }      удалить такой же ключ
//   { lib: имя }       текст библиотеки из @resource, объявленной этим скриптом
//   { menu: имя }      показать пункт меню Violentmonkey из списка menu этого скрипта (подпись задаёт сборка); нажатие приходит обратно { cmd: имя }
// Адреса сайтов, чужие настройки и запросы в сеть через мост получить нельзя. На чужом сайте до моста дело не доходит.
// ======================================================================================================================
function rikiBridge(R, code, o) {
  'use strict';
  const D = document, ch = 'rb' + Array.from(crypto.getRandomValues(new Uint32Array(3)), (n) => n.toString(36)).join('');
  const allowed = (k) => typeof k === 'string' && k.length < 200 && !k.startsWith('riki:') && o.keys.some((p) => (p.endsWith('*') ? k.startsWith(p.slice(0, -1)) : k === p));
  const G = R.gm('');
  const ids = Object.keys(R._.own).filter((id) => !id.startsWith('shared/') && !(R.power && id === R.id + '/on')).map((id) => id.slice(R.id.length + 1));
  const vals = () => { const v = {}; for (const k of ids) v[k] = R.val(k); return v; };
  const send = (m) => D.dispatchEvent(new CustomEvent(ch + 'p', { detail: JSON.stringify(m) }));
  let alive = false;
  const shown = new Set();
  D.addEventListener(ch + 'c', (e) => {
    let m; try { m = JSON.parse(e.detail); } catch (x) { return; }
    if (!m || typeof m !== 'object') return;
    if (m.hi) alive = true;
    else if (typeof m.lib === 'string') { if (o.libs.includes(m.lib)) { let t = ''; try { t = GM_getResourceText(m.lib); } catch (x) { /* ignore *∕ } send({ lib: m.lib, text: t || '' }); } }
    else if (typeof m.menu === 'string') {
      if (!Object.hasOwn(o.menu || {}, m.menu) || shown.has(m.menu) || typeof GM_registerMenuCommand !== 'function') return;
      shown.add(m.menu); GM_registerMenuCommand(o.menu[m.menu], () => send({ cmd: m.menu }));
    } else if ('set' in m) { if (allowed(m.set) && m.v !== undefined && e.detail.length < 1e6) G.GM_setValue(m.set, m.v); }
    else if ('del' in m) { if (allowed(m.del)) G.GM_deleteValue(m.del); }
  });
  for (const k of ids) R.on(k, (v) => send({ on: k, v, vals: vals() }));
  const gm = {};
  for (const k of G.GM_listValues()) if (allowed(k)) gm[k] = G.GM_getValue(k);
  for (const k of o.keys) if (!k.endsWith('*')) R.listen(k, (v) => send({ gm: k, v }));
  const boot = { id: R.id, version: R.version, url: R.url, ch, vals: vals(), gm, kinopub: R.isKinopub(location.hostname), native: R.nativePages() };
  // плеер, вернувшийся из bfcache, держит старые настройки и записал бы их поверх новых: загружаем страницу заново. Только если плеер
  // на ней строился (data-up-used): список с ожидающим плеером не перезагружаем, а помечаем, и мягкий переход с него выключается
  if (o.reload) window.addEventListener('pageshow', (e) => { if (!e.persisted) return; if (D.documentElement.hasAttribute('data-up-used')) location.reload(); else D.documentElement.setAttribute('data-up-stale', '1'); });
  const put = () => {
    const s = D.createElement('script');
    s.textContent = '(function(BOOT){' + code + '\n})(' + JSON.stringify(boot) + ');';
    (D.head || D.documentElement).appendChild(s); s.remove();
    if (!alive) console.warn('[' + R.id + '] сайт запретил запуск кода (CSP), скрипт здесь не работает');
  };
  if (D.documentElement) put(); else { const mo = new MutationObserver(() => { if (D.documentElement) { mo.disconnect(); put(); } }); mo.observe(D, { childList: true }); }
}
R.whenOn(() => rikiBridge(R, PAGE_CODE, {"keys": ["udar1"], "libs": [], "reload": true}));

*/};
  const PAGE = function () {/*
// Сторона страницы (см. bridge.js): тот же R, что у модулей в мире расширения, но поверх снимка настроек и моста. Функций GM здесь нет.
const unsafeWindow = window;
function rikiPage(BOOT) {
  'use strict';
  const D = document, clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const G = BOOT.gm, subs = {}, hooks = {}, libs = {};
  let vals = BOOT.vals;
  const ask = (m) => D.dispatchEvent(new CustomEvent(BOOT.ch + 'c', { detail: JSON.stringify(m) }));
  const each = (l, f) => { for (const x of l || []) { try { f(x); } catch (e) { console.error('[' + BOOT.id + ']', e); } } };
  D.addEventListener(BOOT.ch + 'p', (e) => {
    const m = JSON.parse(e.detail);
    if ('lib' in m) libs[m.lib] = m.text;
    else if ('cmd' in m) each(subs['cmd:' + m.cmd], (f) => f());
    else if ('on' in m) { vals = m.vals; each(subs[m.on], (f) => f(m.v)); }
    else if ('gm' in m) { const old = G[m.gm]; if (m.v === undefined) delete G[m.gm]; else G[m.gm] = m.v; each(hooks[m.gm], (f) => f(old, clone(m.v), true)); }
  });
  ask({ hi: 1 });
  const here = (path) => location.hostname.replace(/^www\./, '') + (path || location.pathname).replace(/\/+$/, '');
  return {
    id: BOOT.id, version: BOOT.version, url: BOOT.url, page: false, settings: false,
    val: (k) => clone(vals[k]),
    on(k, f, now) { (subs[k] = subs[k] || []).push(f); if (now) f(clone(vals[k])); },
    command: (name) => ask({ menu: name }),                        // пункт меню Violentmonkey; нажатие: on('cmd:' + name)
    isKinopub: (h) => h === location.hostname && BOOT.kinopub,     // сами адреса странице не отдаём
    nativePage: (path) => BOOT.native.includes(here(path)),        // без path: эта страница
    lib(name) { if (!(name in libs)) ask({ lib: name }); return libs[name] || ''; },
    gm(p) {
      p = p || '';
      const noop = () => {};
      return {
        GM_getValue: (k, d) => (p + k in G ? clone(G[p + k]) : d),
        GM_setValue: (k, v) => { G[p + k] = clone(v); ask({ set: p + k, v }); },
        GM_listValues: () => Object.keys(G).filter((k) => k.startsWith(p)).map((k) => k.slice(p.length)),
        GM_deleteValue: (k) => { delete G[p + k]; ask({ del: p + k }); },
        GM_addValueChangeListener: (k, f) => (hooks[p + k] = hooks[p + k] || []).push((o, v, r) => f(k, o, v, r)),
        GM_registerMenuCommand: noop, GM_unregisterMenuCommand: noop,
      };
    },
  };
}
const GM_addStyle = (css) => { const s = document.createElement('style'); s.textContent = css; (document.head || document.documentElement).appendChild(s); return s; };
const R = rikiPage(BOOT);
// ======================================================================================================================
// ДОП К ПЛЕЕРУ: общий код (вставляют сборщики: tools/rikilib.py, addon_bundle). Работает в мире страницы, функций GM здесь нет.
//
// ИНТЕРФЕЙС ПЛЕЕРА. window.__uniplayer (src/player/uniplayer/; в сборке «Плеер» свойство нельзя подменить):
//   contract: { v, min }     версия интерфейса; Плеер понимает допы с номером от min до v. Меняется что-то несовместимо: v и min растут
//   claimed, ready           страница занята плеером; плеер собран
//   video, root, art, media  один <video> на страницу, смена серии меняет только источник
//   addButton({ name, index, html, toggle })          строка в меню «Улучшения»: html = готовый элемент допа (название из его
//                            aria-label, подсказка из title, щелчок по строке жмёт его), toggle() = выключатель, положение
//                            рисуется по классу is-on / on самого элемента. Убрать: html.remove()
//   on(имя, f) / события window 'uniplayer:<имя>'     ready, source, fullscreen, audio, quality, subtitle, destroy
//   journal                  журнал просадок: add(кто, что, {числа, короткие строки}), probe(кто, f); без адресов и названий
//   CSS на root: --up-accent (цвет плеера), --up-on-accent (читаемый текст на нём), --up-ui (масштаб интерфейса)
//   класс up-ext на панели допа: клики и колесо над ней плеер не трогает
// Функции GM и настройки через этот интерфейс не передаются.
//
// rikiAddon(R, { api, key, buttons, run(LIFE) })
//   api      номер интерфейса, под который написан доп
//   key      настройка-выключатель (живая)
//   buttons  [[ключ настройки, селектор внутри .up-root]]: спрятать кнопку, не выключая доп
//   run      запускается один раз, когда плеер готов (раньше или позже допа, порядок загрузки любой). Всё, что держит доп живым, он берёт
//            из LIFE: LIFE.listen(цель, событие, f, опции), LIFE.setInterval, LIFE.MutationObserver, LIFE.addStyle. Выключение снимает
//            их все и зовёт off() из LIFE.hook({ off, on }); включение ставит обратно и зовёт on(). Фильм при этом не останавливается.
//
// SEE.watch(pop, раздел): «показывать в плеере». Зовётся в конце сборки панели допа, раздел = куда вести на странице настроек.
//   data-see="ключ родитель…"  пункт панели. Скрыт, если скрыт он сам или любой родитель (без выключателя его ползунок не нужен).
//                              Ключ = поле see пункта в описании настроек
//   data-see-box               группа: исчезает, когда в ней не осталось видимых пунктов
//   Верхнюю строку с выключателем допа не помечать: она видна всегда. Скрытие только в CSS: значения и работа допа не меняются.
//   Список скрытого = настройка 'hide' (её добавляет src/shared/settings/), меняется на ходу.
// ======================================================================================================================
function rikiSee(R) {
  'use strict';
  const all = new Set();
  let styled = false;
  function style() {
    if (styled) return; styled = true;
    const s = document.createElement('style');
    s.textContent = '.rk-no{display:none!important}.rk-more{display:block;margin-top:10px;font-size:var(--rk-fs-xs);line-height:1.4;color:#a3a4ae!important;text-decoration:none!important;cursor:pointer}.rk-more:hover,.rk-more:focus-visible{color:#fff!important;text-decoration:underline!important}';
    (document.head || document.documentElement).appendChild(s);
  }
  function paint(w) {
    const hide = new Set(R.val('hide') || []), gone = new Set();
    for (const n of w.pop.querySelectorAll('[data-see]')) {
      const k = n.dataset.see.split(' '), no = k.some((x) => hide.has(x));
      n.classList.toggle('rk-no', no); if (no) gone.add(k[0]);
    }
    for (const g of w.pop.querySelectorAll('[data-see-box]')) g.classList.toggle('rk-no', !g.querySelector('[data-see]:not(.rk-no)'));
    w.more.textContent = gone.size ? 'Скрыто ' + gone.size + ' · настроить' : 'Выбрать, что показывать здесь';
  }
  R.on('hide', () => { for (const w of all) if (w.pop.isConnected) paint(w); else all.delete(w); });
  return {
    watch(pop, section) {
      style();
      for (const w of all) if (!w.pop.isConnected) all.delete(w);      // панели, убранные вместе с допом
      const more = document.createElement('a');
      more.className = 'rk-more'; more.target = '_blank'; more.rel = 'noopener'; // раздел может зависеть от выбранного в панели (наушники или телевизор): адрес берётся в момент нажатия
      const link = () => { more.href = R.url + '#riki/' + R.id + '/' + (typeof section === 'function' ? section() : section); };
      link(); for (const e of ['pointerdown', 'focus']) more.addEventListener(e, link);
      pop.appendChild(more);
      const w = { pop, more }; all.add(w); paint(w);
    },
  };
}

function rikiLife() {
  'use strict';
  const all = [], hooks = [];
  let live = true;
  const add = (x) => { all.push(x); if (live) x.on(); };
  const safe = (f) => { try { f(); } catch (e) { console.error('[доп]', e); } };
  const setInterval0 = window.setInterval.bind(window), clear0 = window.clearInterval.bind(window), Observer = window.MutationObserver;
  return {
    get live() { return live; },
    listen(t, ev, f, o) { add({ on: () => t.addEventListener(ev, f, o), off: () => t.removeEventListener(ev, f, o) }); },
    setInterval(f, ms) { let id = 0; add({ on() { id = setInterval0(f, ms); }, off() { clear0(id); } }); },
    MutationObserver: class {
      constructor(f) { this.o = new Observer(f); }
      observe(t, p) { add({ on: () => this.o.observe(t, p), off: () => this.o.disconnect() }); }
    },
    addStyle(css) { const s = document.createElement('style'); s.textContent = css; add({ on: () => (document.head || document.documentElement).appendChild(s), off: () => s.remove() }); return s; },
    hook(h) { hooks.push(h); },
    pause() { if (!live) return; live = false; for (const h of hooks) if (h.off) safe(h.off); for (const x of all) safe(x.off); },
    resume() { if (live) return; live = true; for (const x of all) safe(x.on); for (const h of hooks) if (h.on) safe(h.on); },
  };
}

function rikiAddon(R, o) {
  'use strict';
  let life = null, told = false;
  const player = () => { const u = window.__uniplayer; return u && u.claimed && u.ready && u.contract ? u : null; };
  const fits = (u) => {
    const c = u.contract; if (o.api >= c.min && o.api <= c.v) return true;
    if (!told) { told = true; console.warn('[' + R.id + '] нужна другая версия: у Плеера интерфейс ' + c.min + '–' + c.v + ', у допа ' + o.api + '. Обновите оба: ' + R.url); }
    return false;
  };
  function sync() {
    const u = player();
    if (u && u.addons) u.addons[R.id] = R.version;             // старый Плеер версий не показывает
    const want = !!u && R.val(o.key) && fits(u);
    if (!want) { if (life && life.live) { life.pause(); note(false); } return; }
    if (life) { if (!life.live) { life.resume(); note(true); } return; }
    life = rikiLife();
    note(true);
    try { o.run(life); } catch (e) { console.error('[' + R.id + ']', e); }
  }
  // журнал просадок Плеера: когда доп включали и выключали
  const note = (on) => { try { window.__uniplayer.journal.add('доп ' + R.id, on ? 'включён' : 'выключен'); } catch (e) { /* старый Плеер *∕ } };
  const later = () => setTimeout(sync, 0);
  window.addEventListener('uniplayer:ready', later);
  window.addEventListener('uniplayer:destroy', later);
  R.on(o.key, sync);
  if (o.buttons && o.buttons.length) {
    const st = document.createElement('style');
    const paint = () => { st.textContent = o.buttons.filter((b) => !R.val(b[0])).map((b) => '.up-root ' + b[1] + '{display:none!important}').join('\n'); };
    for (const b of o.buttons) R.on(b[0], paint);
    paint(); (document.head || document.documentElement).appendChild(st);
  }
  sync();
}

const SEE = rikiSee(R);
const MODULES = {};

// ---------------------------------------------------------------------- модуль: udar
MODULES.udar = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
/*
 * «Удар»: ядро. Один GPUDevice, один холст, анализ кадра, сборка слоёв модулей в итоговую добавку, панель, ⌥U.
 *
 * Как устроен кадр (раз на кадр видео, requestVideoFrameCallback):
 *   видео → srcFull (линейный свет) → src (1/4) → поток, маски, статистика (A) → analyze() модулей → encode() модулей в слои out → итог.
 * Модули не пишут в холст. Они рисуют в слои (линейный свет), а ядро одно собирает из них цель T и выводит разницу с тем, что лежит под холстом.
 *   warp  : rg = откуда взять пиксель, смещение в пикселях видео (складывается)
 *   grade : функция WGSL «цвет → цвет», вставляется прямо в итоговый шейдер (самый дешёвый способ менять цвет попиксельно)
 *   mul   : множитель освещённости (перемножается)
 *   light : половинное разрешение, мягкое: rgb прибавляется, a гасит то, что ниже (premultiplied)
 *   sharp : полное разрешение холста, чёткое: то же самое, поверх light
 *∕
const UDAR = (() => {
  'use strict';
  const UW = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
  const TEST = UW.__UDAR_TEST__ || null;                 // стенд: { manual: true, on, mods, settings }
  const log = (...a) => console.info('[Удар]', ...a);
  const warn = (...a) => console.warn('[Удар]', ...a);
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));

  // ---------------------------------------------------------------- настройки
  const KEY = 'udar1';
  const DEF = { on: true, v: 3, mods: {} };       // v: какие значения по умолчанию действовали, когда запись создана (перенос в tools/build-udar.py)
  const load = () => { try { const s = GM_getValue(KEY, null); const o = typeof s === 'string' ? JSON.parse(s) : s; return { ...DEF, ...(o || {}), mods: { ...((o && o.mods) || {}) } }; } catch (e) { return { ...DEF, mods: {} }; } };
  const S = TEST ? { on: true, mods: {}, ...(TEST.settings || {}) } : load();
  let saveT = 0;
  const save = () => { if (TEST) return; clearTimeout(saveT); saveT = setTimeout(() => { try { GM_setValue(KEY, JSON.parse(JSON.stringify(S))); } catch (e) { /* без хранилища *∕ } }, 250); };

  // ---------------------------------------------------------------- модули
  const mods = [];
  function register(m) {
    if (mods.some((x) => x.id === m.id)) { warn('модуль уже есть', m.id); return; }
    m.params = m.params || [];
    m.order = m.order || 0;                               // меньше = раньше (глубина считается до тех, кто ею пользуется)
    m._ok = true; m._ready = false; m._err = '';
    const sv = S.mods[m.id] || (S.mods[m.id] = {});
    m.settings = new Proxy({}, {
      get(_, k) {
        if (k === 'on') return TEST && TEST.mods ? TEST.mods.includes(m.id) : (sv.on !== undefined ? sv.on : !!m.defaultOn);
        if (k in sv) return sv[k];
        if (k === 'strength') return m.strengthDef !== undefined ? m.strengthDef : 100;
        const p = m.params.find((q) => q.key === k); return p ? p.def : undefined;
      },
      set(_, k, v) { sv[k] = v; save(); return true; },
      has() { return true; },
    });
    mods.push(m);
    mods.sort((a, b) => a.order - b.order);
    if (ui) ui.stale = true;
  }
  // фишка с provides (глубина) работает, только пока её просит кто-то из включённых (needs: ['depth'])
  const active = () => {
    const a = mods.filter((m) => m._ok && !m.provides && m.settings.on && (m.settings.strength > 0 || m.provider));
    const need = new Set(a.flatMap((m) => m.needs || []));
    if (!need.size) return a;
    for (let i = 0; i < 3; i++) for (const m of mods) if (m.provides && need.has(m.provides)) (m.needs || []).forEach((n) => need.add(n));
    return mods.filter((m) => a.includes(m) || (m._ok && m.provides && need.has(m.provides)));
  };

  // ---------------------------------------------------------------- WGSL
  const W_COMMON = /* wgsl *∕ `
struct F {
  cv: vec4f,     // холст: w, h, 1/w, 1/h (px)
  view: vec4f,   // прямоугольник видео внутри холста (uv холста): x, y, w, h
  cont: vec4f,   // содержимое без вшитых полос (uv видео): x, y, w, h
  vid: vec4f,    // видео: w, h, 1/w, 1/h (px)
  t: vec4f,      // время в секундах (мод 3600), dt, mediaTime, номер кадра
  k: vec4f,      // потолок яркости (1 = SDR, >1 = HDR), cut (с процессора: перемотка и опоздавшая склейка), качество 0..2, 1 = под нами холст vx
  ev: vec4f,     // последняя вспышка: x, y (uv видео), сила 0..1, возраст в секундах
  snd: vec4f,    // бас: удар 0..1, огибающая 0..1, есть ли звук, 0
  st: vec4f,     // кадр (прошлый): средняя яркость, доля огня, доля источников, доля кожи
  cam: vec4f,    // камера: dx, dy (px видео за кадр), масштаб за кадр (0 = нет), доверие
};
const PI = 3.14159265;
fn luma(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn toLin(c: vec3f) -> vec3f { let a = max(c, vec3f(0.0)); return select(pow((a + 0.055) / 1.055, vec3f(2.4)), a / 12.92, a <= vec3f(0.04045)); }
fn toEnc(c: vec3f) -> vec3f { let a = max(c, vec3f(0.0)); return select(1.055 * pow(a, vec3f(1.0 / 2.4)) - 0.055, a * 12.92, a <= vec3f(0.0031308)); }
fn oklab(c: vec3f) -> vec3f {
  let l = pow(max(dot(c, vec3f(0.4122214708, 0.5363325363, 0.0514459929)), 0.0), 1.0 / 3.0);
  let m = pow(max(dot(c, vec3f(0.2119034982, 0.6806995451, 0.1073969566)), 0.0), 1.0 / 3.0);
  let s = pow(max(dot(c, vec3f(0.0883024619, 0.2817188376, 0.6299787005)), 0.0), 1.0 / 3.0);
  return vec3f(0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s, 1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s);
}
fn oklab2lin(c: vec3f) -> vec3f {
  let l = c.x + 0.3963377774 * c.y + 0.2158037573 * c.z;
  let m = c.x - 0.1055613458 * c.y - 0.0638541728 * c.z;
  let s = c.x - 0.0894841775 * c.y - 1.2914855480 * c.z;
  let v = vec3f(l * l * l, m * m * m, s * s * s);
  return vec3f(4.0767416621 * v.x - 3.3077115913 * v.y + 0.2309699292 * v.z, -1.2684380046 * v.x + 2.6097574011 * v.y - 0.3413193965 * v.z, -0.0041960863 * v.x - 0.7034186147 * v.y + 1.7076147010 * v.z);
}
fn hash21(p: vec2f) -> f32 { var q = fract(vec3f(p.xyx) * 0.1031); q += dot(q, q.yzx + 33.33); return fract((q.x + q.y) * q.z); }
fn hash22(p: vec2f) -> vec2f { var q = fract(vec3f(p.xyx) * vec3f(0.1031, 0.1030, 0.0973)); q += dot(q, q.yzx + 33.33); return fract((q.xx + q.yz) * q.zy); }
fn vnoise(p: vec2f) -> f32 {
  let i = floor(p); let f = fract(p); let u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash21(i), hash21(i + vec2f(1.0, 0.0)), u.x), mix(hash21(i + vec2f(0.0, 1.0)), hash21(i + vec2f(1.0, 1.0)), u.x), u.y);
}
fn fbm(p0: vec2f) -> f32 { var p = p0; var a = 0.5; var s = 0.0; for (var i = 0; i < 4; i++) { s += a * vnoise(p); p = p * 2.03 + vec2f(17.1, 9.2); a *= 0.5; } return s; }
// цвет чёрного тела (линейный sRGB, яркость нормирована к 1), T в кельвинах, 1000..12000
fn blackbody(T: f32) -> vec3f {
  let t = clamp(T, 1000.0, 12000.0) / 100.0;
  var c: vec3f;
  c.r = select(329.698727446 * pow(max(t - 60.0, 0.01), -0.1332047592), 255.0, t <= 66.0);
  c.g = select(288.1221695283 * pow(max(t - 60.0, 0.01), -0.0755148492), 99.4708025861 * log(t) - 161.1195681661, t <= 66.0);
  c.b = select(select(138.5177312231 * log(max(t - 10.0, 0.01)) - 305.0447927307, 0.0, t <= 19.0), 255.0, t >= 66.0);
  let l = toLin(clamp(c / 255.0, vec3f(0.0), vec3f(1.0)));
  return l / max(luma(l), 1e-3);
}
`;
  const W_VS = /* wgsl *∕ `
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return VO(vec4f(p * vec2f(2.0, -2.0) + vec2f(-1.0, 1.0), 0.0, 1.0), p);
}
`;
  const FS_CAP = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let c = clamp(textureSampleBaseClampToEdge(src, samp, v.uv).rgb, vec3f(0.0), vec3f(1.0));      // пересвет в YUV даёт до 1,09, а браузер показывает обрезанное: иначе слой разницы темнил белое (255 → 226)
  return vec4f(toLin(c), 1.0);
}`;
  // 1/4: среднее 4×4 четырьмя билинейными выборками; a = гамма-яркость самого яркого из них (искры и лампочки не тонут в среднем)
  const FS_QUART = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
struct Q { @location(0) c: vec4f, @location(1) y: vec4f };
@fragment fn fs(v: VO) -> Q {
  let t = 1.0 / vec2f(textureDimensions(src));
  let a = textureSampleLevel(src, samp, v.uv + t * vec2f(-1.0, -1.0), 0.0).rgb;
  let b = textureSampleLevel(src, samp, v.uv + t * vec2f(1.0, -1.0), 0.0).rgb;
  let c = textureSampleLevel(src, samp, v.uv + t * vec2f(-1.0, 1.0), 0.0).rgb;
  let d = textureSampleLevel(src, samp, v.uv + t * vec2f(1.0, 1.0), 0.0).rgb;
  let m = (a + b + c + d) * 0.25;
  let mx = max(max(max(a.r, a.g), max(b.r, b.g)), max(max(c.r, c.g), max(d.r, d.g)));
  let y = luma(toEnc(m));
  return Q(vec4f(m, toEnc(vec3f(mx)).r), vec4f(y, 0.0, 0.0, 0.0));
}`;
  const FS_BLUR = /* wgsl *∕ `
struct B { dir: vec2f, s: f32, n: f32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> b: B;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let t = b.dir / vec2f(textureDimensions(tex));
  var s = vec4f(0.0); var w = 0.0; let n = i32(b.n);
  for (var i = -n; i <= n; i++) {
    let o = f32(i) * 2.0; let k = exp(-o * o / (2.0 * b.s * b.s));
    s += textureSampleLevel(tex, samp, v.uv + t * (o + 0.5 * sign(o)), 0.0) * k; w += k;
  }
  return s / w;
}`;
  // пирамида для потока: (Y, dY/dx, dY/dy)
  const FS_PYR = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
fn Y(uv: vec2f) -> f32 { return textureSampleLevel(src, samp, uv, 0.0).r; }
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let t = fwidth(v.uv);
  return vec4f(Y(v.uv), (Y(v.uv + vec2f(t.x, 0.0)) - Y(v.uv - vec2f(t.x, 0.0))) * 0.5, (Y(v.uv + vec2f(0.0, t.y)) - Y(v.uv - vec2f(0.0, t.y))) * 0.5, 1.0);
}`;
  // поток: блочный перебор на грубом уровне и обратный Лукас-Канаде выше (тот же алгоритм, что в плавности vx)
  const CS_FLOW = /* wgsl *∕ `
struct FP { lv: vec4f, a: vec4f, b: vec4f };   // lv.xy размер уровня; a: шаг ячеек, итерации, радиус перебора, 1 = есть грубый поток; b.xy ячейки грубого потока, b.z их шаг
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tm: texture_2d<f32>;
@group(0) @binding(2) var tg: texture_2d<f32>;
@group(0) @binding(3) var cf: texture_2d<f32>;
@group(0) @binding(4) var<uniform> fp: FP;
@group(0) @binding(5) var outT: texture_storage_2d<rgba16float, write>;
var<workgroup> sh: array<vec4f, 64>;
var<workgroup> wgC: vec4f;
fn T(p: vec2i) -> vec4f { let d = vec2i(textureDimensions(tm)); return textureLoad(tm, clamp(p, vec2i(0), d - vec2i(1)), 0); }
fn G(p: vec2f) -> f32 { return textureSampleLevel(tg, samp, p / fp.lv.xy, 0.0).r; }
fn red(tid: u32, v: vec4f) -> vec4f {
  sh[tid] = v;
  for (var s = 32u; s > 0u; s = s >> 1u) { workgroupBarrier(); if (tid < s) { sh[tid] += sh[tid + s]; } }
  workgroupBarrier();
  let r = sh[0];
  workgroupBarrier();
  return r;
}
@compute @workgroup_size(8, 8) fn cs(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_id) lid: vec3u, @builtin(local_invocation_index) tid: u32) {
  let cell = vec2i(wg.xy);
  let stride = i32(fp.a.x);
  let ac = cell * stride + vec2i(stride / 2);
  let p = ac + vec2i(lid.xy) - vec2i(4);
  let t = T(p);
  let pc = vec2f(p) + vec2f(0.5);
  if (tid == 0u) {
    var c = vec4f(0.0);
    if (fp.a.w > 0.5) { c = textureSampleLevel(cf, samp, (vec2f(ac) * 0.5) / (fp.b.xy * fp.b.z), 0.0); }
    wgC = c;
  }
  let cs0 = workgroupUniformLoad(&wgC);
  var u = vec2f(0.0);
  if (fp.a.w > 0.5) {
    u = cs0.xy * 2.0;
    let r2 = red(tid, vec4f(abs(G(pc) - t.r), abs(G(pc + u) - t.r), 0.0, 0.0));
    if (r2.x < r2.y * 0.85) { u = vec2f(0.0); }
  } else {
    var best = vec4f(1e9, 0.0, 0.0, 0.0);
    let R = i32(fp.a.z);
    let W = 2 * R + 1;
    for (var k = 0; k < 2; k++) {
      let c = i32(tid) + k * 64;
      if (c < W * W) {
        let uu = vec2f(f32(c % W - R), f32(c / W - R));
        var s = 0.0;
        for (var j = 0; j < 8; j++) { for (var i = 0; i < 8; i++) {
          let q = ac + vec2i(i - 4, j - 4);
          s += abs(G(vec2f(q) + vec2f(0.5) + uu) - T(q).r);
        } }
        s = s * (1.0 / 64.0) + 0.003 * length(uu);
        if (s < best.x) { best = vec4f(s, uu, 0.0); }
      }
    }
    sh[tid] = best;
    for (var s = 32u; s > 0u; s = s >> 1u) { workgroupBarrier(); if (tid < s && sh[tid + s].x < sh[tid].x) { sh[tid] = sh[tid + s]; } }
    workgroupBarrier();
    let bb = sh[0];
    workgroupBarrier();
    u = bb.yz;
  }
  let hh = red(tid, vec4f(t.g * t.g, t.g * t.b, t.b * t.b, 0.0));
  let hxx = hh.x + 0.004; let hyy = hh.z + 0.004; let hxy = hh.y;
  let det = hxx * hyy - hxy * hxy;
  let iters = i32(fp.a.y);
  for (var it = 0; it < 6; it++) {
    if (it >= iters) { break; }
    let e = G(pc + u) - t.r;
    let bb = red(tid, vec4f(t.g * e, t.b * e, 0.0, 0.0));
    var d = vec2f(hyy * bb.x - hxy * bb.y, hxx * bb.y - hxy * bb.x) / det;
    let m = length(d);
    if (m > 1.5) { d = d * (1.5 / m); }
    u = u - d;
  }
  u = clamp(u, vec2f(-40.0), vec2f(40.0));
  let fin = red(tid, vec4f(abs(G(pc + u) - t.r), 0.0, 0.0, 0.0));
  if (tid == 0u) { textureStore(outT, cell, vec4f(u, fin.x * (1.0 / 64.0), hh.x + hh.z)); }
}`;
  // поток в пикселях видео + доверие; компонентная медиана 3×3 против выбросов
  const FS_FLOWFIN = /* wgsl *∕ `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var<uniform> sc: vec4f;
fn L(p: vec2i) -> vec4f { return textureLoad(src, clamp(p, vec2i(0), vec2i(textureDimensions(src)) - vec2i(1)), 0); }
fn s2(a: ptr<function, array<vec2f, 9>>, i: i32, j: i32) { let x = (*a)[i]; let y = (*a)[j]; (*a)[i] = min(x, y); (*a)[j] = max(x, y); }
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let p = vec2i(v.pos.xy);
  var a: array<vec2f, 9>;
  for (var i = 0; i < 9; i++) { a[i] = L(p + vec2i(i % 3 - 1, i / 3 - 1)).xy; }
  let c = L(p);
  s2(&a,1,2); s2(&a,4,5); s2(&a,7,8); s2(&a,0,1); s2(&a,3,4); s2(&a,6,7); s2(&a,1,2); s2(&a,4,5); s2(&a,7,8);
  s2(&a,0,3); s2(&a,5,8); s2(&a,4,7); s2(&a,3,6); s2(&a,1,4); s2(&a,2,5); s2(&a,4,7); s2(&a,4,2); s2(&a,6,4); s2(&a,4,2);
  let m = a[4];
  let bad = length(c.xy - m) > 1.0 + 0.15 * length(m);
  let u = select(c.xy, m, bad);
  let conf = (1.0 - smoothstep(0.02, 0.07, c.z)) * select(1.0, 0.5, bad);
  return vec4f(u * sc.xy, conf, c.z);
}`;
  // маски: r огонь, g вспышка, b источники света, a кожа. Состояние (второй выход): r медленный фон яркости, g быстрый фон, b память вспышки
  const FS_MASK = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var base: texture_2d<f32>;
@group(0) @binding(3) var state: texture_2d<f32>;
@group(0) @binding(4) var prev: texture_2d<f32>;
@group(0) @binding(5) var<uniform> f: F;
@group(0) @binding(6) var<storage, read> st: array<f32, 32>;
struct O { @location(0) m: vec4f, @location(1) s: vec4f };
@fragment fn fs(v: VO) -> O {
  let q = vec2i(v.pos.xy);
  let c = textureLoad(src, q, 0);
  let bs = textureSampleLevel(base, samp, v.uv, 0.0);
  let e = toEnc(c.rgb);
  let mx = max(e.r, max(e.g, e.b));
  let B = 0.5 * (mx + luma(e));                         // «яркость для света»: тёплое пламя по одной luma кажется тусклым
  let bB = luma(toEnc(bs.rgb));
  let lab = oklab(c.rgb);
  let ch = length(lab.yz);
  let hue = atan2(lab.z, lab.y);
  let mean = st[1];
  // огонь: горячее и насыщенное тёплое, ярче сцены; кожа слабее по цветности и не горит
  let warm = smoothstep(0.42, 0.72, hue) * (1.0 - smoothstep(1.85, 2.05, hue));
  let need = mix(0.105, 0.145, smoothstep(0.75, 0.55, B));
  // днём ржавчина и дерево на солнце такого же цвета, поэтому там огонь обязан быть почти выбитым
  let day = smoothstep(0.30, 0.45, mean);
  let hot = smoothstep(max(0.50, mean + 0.16) + 0.20 * day, max(0.68, mean + 0.34) + 0.12 * day, B);
  var fire = warm * smoothstep(need, need + 0.045, ch) * hot;
  // белое ядро огня: выбито, а вокруг тёплое
  let bl = oklab(bs.rgb);
  let around = smoothstep(0.05, 0.10, length(bl.yz)) * smoothstep(0.35, 0.65, atan2(bl.z, bl.y)) * (1.0 - smoothstep(1.85, 2.05, atan2(bl.z, bl.y)));
  fire = max(fire, smoothstep(0.90, 0.97, mx) * around * smoothstep(0.02, 0.05, ch + 0.02) * smoothstep(0.55, 0.35, mean));
  // у настоящего огня рядом есть раскалённое, почти выбитое ядро; кожа и стена, освещённые костром, того же цвета, но без него
  let px = 1.0 / vec2f(textureDimensions(src)); var core = c.a;
  for (var i = 0; i < 12; i++) { let a = f32(i) * 2.4; core = max(core, textureSampleLevel(src, samp, v.uv + px * vec2f(cos(a), sin(a)) * (3.0 + 2.2 * f32(i)), 0.0).a); }
  fire *= mix(0.05, 1.0, smoothstep(0.93, 0.985, core));
  let skin = smoothstep(0.03, 0.05, ch) * (1.0 - smoothstep(0.138, 0.172, ch)) * smoothstep(0.25, 0.45, hue) * (1.0 - smoothstep(1.12, 1.35, hue)) * smoothstep(0.18, 0.32, lab.x) * (1.0 - smoothstep(0.82, 0.93, luma(e)));
  // источник света: сильно ярче окружения и близко к пределу сцены (цвет любой: неон, лампа, фары, окно в тёмной комнате)
  let over = B - bB;
  let lamp = smoothstep(0.18, 0.36, over) * smoothstep(max(0.72, mean + 0.30), max(0.90, mean + 0.45), max(B, mix(B, c.a, 0.5)));
  let neon = smoothstep(0.15, 0.21, ch) * smoothstep(0.52, 0.70, B) * smoothstep(0.10, 0.22, over) * (1.0 - warm * 0.5);
  let window = smoothstep(0.86, 0.96, B) * smoothstep(0.42, 0.24, mean);
  var light = max(max(lamp, neon), window) * (1.0 - skin * 0.85);
  // вспышка: блок скачком ярче своего медленного фона
  let cut = max(st[0], f.k.y);
  let s0 = select(textureLoad(state, q, 0), vec4f(B, B, 0.0, 1.0), cut > 0.5);
  let up = 1.0 - exp(-f.t.y / 1.5);
  let dn = 1.0 - exp(-f.t.y / 0.35);
  let fa = 1.0 - exp(-f.t.y / 0.10);
  let jump = smoothstep(0.10, 0.28, B - s0.g) * st[14];  // st[14]: скачок по кадру в целом вверх (движущийся предмет не вспышка)
  let mem = max(jump, s0.b * exp(-f.t.y / 0.45));
  let flash = mem * smoothstep(0.10, 0.25, B - s0.r) * smoothstep(0.45, 0.70, B);
  let slow = s0.r + (B - s0.r) * select(dn, up, B > s0.r);
  var m = vec4f(fire, flash, light, skin);
  // против мерцания масок: вверх сразу, вниз за ~120 мс
  let pv = select(textureLoad(prev, q, 0), m, cut > 0.5);
  m = max(m, mix(m, pv, exp(-f.t.y / 0.06)));
  return O(m, vec4f(slow, s0.g + (B - s0.g) * fa, mem, 1.0));
}`;
  // миниатюра 32×18 для статистики: (rgb, яркость), (маски), (поток)
  const FS_THUMB = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var y: texture_2d<f32>;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let d = vec2f(1.0 / 32.0, 1.0 / 18.0);
  var s = vec4f(0.0); var l = 0.0;
  for (var j = 0; j < 4; j++) { for (var i = 0; i < 5; i++) {
    let o = v.uv + d * (vec2f((f32(i) + 0.5) / 5.0, (f32(j) + 0.5) / 4.0) - vec2f(0.5));
    s += textureSampleLevel(src, samp, o, 0.0); l += textureSampleLevel(y, samp, o, 0.0).r;
  } }
  return vec4f(s.rgb / 20.0, l / 20.0);
}`;
  const FS_THUMB2 = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var mk: texture_2d<f32>;
@group(0) @binding(2) var fl: texture_2d<f32>;
struct O { @location(0) m: vec4f, @location(1) f: vec4f };
@fragment fn fs(v: VO) -> O {
  let d = vec2f(1.0 / 32.0, 1.0 / 18.0);
  var s = vec4f(0.0); var g = vec4f(0.0);
  for (var j = 0; j < 4; j++) { for (var i = 0; i < 5; i++) {
    let o = v.uv + d * (vec2f((f32(i) + 0.5) / 5.0, (f32(j) + 0.5) / 4.0) - vec2f(0.5));
    s += textureSampleLevel(mk, samp, o, 0.0); let q = textureSampleLevel(fl, samp, o, 0.0); g += vec4f(q.xy * q.z, q.z, 0.0);
  } }
  return O(s / 20.0, vec4f(g.xy / max(g.z, 0.01), g.z / 20.0, 0.0));
}`;
  // склейка и скачок яркости: до масок (маскам нужна склейка в том же кадре). st: 0 cut, 1 средняя, 14 скачок вверх
  const CS_ST1 = /* wgsl *∕ `
@group(0) @binding(0) var a: texture_2d<f32>;
@group(0) @binding(1) var b: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> st: array<f32, 32>;
@group(0) @binding(3) var<uniform> f: F;
@group(0) @binding(4) var old: texture_2d<f32>;             // миниатюра 9 кадров назад
@compute @workgroup_size(1) fn cs() {
  var n = 0.0; var sa = 0.0; var sb = 0.0; var saa = 0.0; var sbb = 0.0; var sab = 0.0; var ad = 0.0; var ch = 0.0; var up = 0.0; var lg = 0.0; var mx = 0.0; var dn = 0.0;
  for (var j = 0; j < 18; j++) { for (var i = 0; i < 32; i++) {
    let p = textureLoad(a, vec2i(i, j), 0); let q = textureLoad(b, vec2i(i, j), 0);
    n += 1.0; sa += p.a; sb += q.a; saa += p.a * p.a; sbb += q.a * q.a; sab += p.a * q.a;
    ad += abs(p.a - q.a);
    ch += length(p.rgb / (luma(p.rgb) + 0.02) - q.rgb / (luma(q.rgb) + 0.02));
    up += smoothstep(0.04, 0.12, p.a - q.a); dn += smoothstep(0.04, 0.12, q.a - p.a);
    lg += log(luma(p.rgb) + 1e-4); mx = max(mx, p.a);
  } }
  let ma = sa / n; let mb = sb / n;
  let cov = sab / n - ma * mb; let va = saa / n - ma * ma; let vb = sbb / n - mb * mb;
  let corr = (cov + 2e-4) / sqrt((va + 2e-4) * (vb + 2e-4));
  let d = ad / n; let up1 = up / n; let dn1 = dn / n;
  // склейка: рисунок не похож на прошлый и изменилось много в обе стороны; вспышка светлеет в одну сторону и рисунок сохраняет
  let twoSided = smoothstep(0.03, 0.12, min(up1, dn1));
  let score = smoothstep(0.75, 0.35, corr) * smoothstep(0.02, 0.06, d) * mix(0.55, 1.0, twoSided) + 0.5 * smoothstep(0.35, 0.8, ch / n) * smoothstep(0.85, 0.5, corr);
  st[0] = select(0.0, 1.0, score > 0.5 || f.k.y > 0.5);
  st[1] = ma; st[2] = exp(lg / n); st[3] = mx; st[4] = corr; st[5] = score;
  st[14] = smoothstep(0.02, 0.10, up1 - 1.5 * dn1);
  st[22] = select(min(st[22] + f.t.y, 100.0), 0.0, st[0] > 0.5);     // возраст сцены, с
  st[15] = max(ma - mb, 0.0);
  // наплыв: соседние кадры похожи, а с кадром 9 назад общего уже нет
  var oa = 0.0; var oo = 0.0; var ao = 0.0; var od = 0.0;
  for (var j = 0; j < 18; j++) { for (var i = 0; i < 32; i++) { let p = textureLoad(a, vec2i(i, j), 0).a; let q = textureLoad(old, vec2i(i, j), 0).a; oa += q; oo += q * q; ao += p * q; od += abs(p - q); } }
  let mo = oa / n;
  st[23] = (ao / n - ma * mo + 2e-4) / sqrt((va + 2e-4) * (oo / n - mo * mo + 2e-4)); st[24] = od / n;
}`;
  const CS_ST2 = /* wgsl *∕ `
@group(0) @binding(0) var m: texture_2d<f32>;
@group(0) @binding(1) var fl: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> st: array<f32, 32>;
@compute @workgroup_size(1) fn cs() {
  var n = 0.0; var s = vec4f(0.0); var fx = vec2f(0.0); var lx = vec2f(0.0); var wx = vec2f(0.0);
  var cw = 0.0; var c = vec2f(0.0); var z = 0.0; var zz = 0.0;
  for (var j = 0; j < 18; j++) { for (var i = 0; i < 32; i++) {
    let v = textureLoad(m, vec2i(i, j), 0); let g = textureLoad(fl, vec2i(i, j), 0);
    let uv = (vec2f(f32(i), f32(j)) + 0.5) / vec2f(32.0, 18.0);
    n += 1.0; s += v; fx += uv * v.g; lx += uv * v.b; wx += uv * v.r;
    let e = max(abs(uv.x - 0.5), abs(uv.y - 0.5)) * 2.0;
    let w = g.z * smoothstep(0.35, 0.8, e);              // камера: по краям кадра, там фон
    cw += w; c += g.xy * w;
  } }
  let cm = c / max(cw, 0.01);
  for (var j = 0; j < 18; j++) { for (var i = 0; i < 32; i++) {
    let g = textureLoad(fl, vec2i(i, j), 0);
    let r = (vec2f(f32(i), f32(j)) + 0.5) / vec2f(32.0, 18.0) - vec2f(0.5);
    let w = g.z * smoothstep(0.35, 0.8, max(abs(r.x), abs(r.y)) * 2.0);
    z += dot(g.xy - cm, r) * w; zz += dot(r, r) * w;
  } }
  st[6] = s.r / n; st[7] = s.g / n; st[8] = s.b / n; st[9] = s.a / n;
  st[10] = cm.x; st[11] = cm.y; st[12] = z / max(zz, 0.01); st[13] = cw / n;
  let fc = fx / max(s.g, 1e-4); let lc = lx / max(s.b, 1e-4); let wc = wx / max(s.r, 1e-4);
  st[16] = fc.x; st[17] = fc.y; st[18] = lc.x; st[19] = lc.y; st[20] = wc.x; st[21] = wc.y;
}`;
  // вшитые полосы: максимум яркости строки
  const CS_ROWS = /* wgsl *∕ `
@group(0) @binding(0) var y: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> r: array<f32>;
@compute @workgroup_size(16) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let d = textureDimensions(y);
  if (g.x >= d.y) { return; }
  var m = 0.0;
  for (var i = 0u; i < d.x; i += 2u) { m = max(m, textureLoad(y, vec2u(i, g.x), 0).r); }
  r[g.x] = m;
}`;

  // ---------------------------------------------------------------- шейдеры без остановки видео
  // Новый шейдер Metal собирает 50-300 мс, а обычный createRenderPipeline держит на это время всю вкладку: после установки и каждого обновления
  // первый фильм замирал до 2 с. Поэтому init каждой фишки сперва идёт вхолостую на подставном устройстве: оно только записывает, какие конвейеры нужны.
  // Они собираются в стороне (createXPipelineAsync), и настоящий init получает готовые со склада. Самим фишкам ничего менять не надо
  function pipeStore(device) {
    const mods = new Map(), ids = new Map(), pipes = new Map(), codeOf = new WeakMap();
    const nm = device.createShaderModule.bind(device), nr = device.createRenderPipeline.bind(device), nc = device.createComputePipeline.bind(device);
    const module = (o) => { let m = mods.get(o.code); if (!m) { m = nm(o); mods.set(o.code, m); codeOf.set(m, o.code); } return m; };
    const cid = (c) => { if (!ids.has(c)) ids.set(c, ids.size); return ids.get(c); };
    const key = (kind, d) => kind + JSON.stringify(d, (k, v) => (k === 'label' ? undefined : k === 'module' ? cid(codeOf.get(v)) : v));
    device.createShaderModule = module;
    device.createRenderPipeline = (d) => pipes.get(key('r', d)) || nr(d);
    device.createComputePipeline = (d) => pipes.get(key('c', d)) || nc(d);
    const real = (x) => x && { ...x, module: module({ code: codeOf.get(x.module), label: x.module.label }) };
    const one = async ([kind, d]) => {
      const k = key(kind, d); if (pipes.has(k)) return;
      try { pipes.set(k, await (kind === 'r' ? device.createRenderPipelineAsync({ ...d, vertex: real(d.vertex), fragment: real(d.fragment) }) : device.createComputePipelineAsync({ ...d, compute: real(d.compute) }))); } catch (e) { /* ошибку покажет настоящий init *∕ }
    };
    // не больше двух сборок разом: остальное ждёт, чтобы не отнимать процессор у видео
    const line = []; let busy = 0;
    const pump = () => { while (busy < 2 && line.length) { busy++; const [job, ok] = line.shift(); one(job).then(() => { busy--; ok(); pump(); }); } };
    const build = (list) => Promise.all(list.map((j) => new Promise((ok) => { line.push([j, ok]); pump(); })));
    const dry = (fn) => {
      const list = [], no = () => {}, lay = { getBindGroupLayout: () => ({}) }, res = () => ({ destroy: no, createView: () => ({}), size: 0 });
      const d = { features: device.features, limits: device.limits, queue: { writeBuffer: no, writeTexture: no, submit: no }, createSampler: (o) => device.createSampler(o), createBuffer: res, createTexture: res, createBindGroup: () => ({}),
        createShaderModule: (o) => { const m = { label: o.label }; codeOf.set(m, o.code); return m; }, createRenderPipeline: (x) => { list.push(['r', x]); return lay; }, createComputePipeline: (x) => { list.push(['c', x]); return lay; } };
      const g = makeGpu(d); g.zero = g.one = g.half = res();
      try { fn(g); } catch (e) { console.warn('[Удар] холостой прогон:', e.message); }
      return list;
    };
    return { build, dry };
  }
  // ---------------------------------------------------------------- GPU-помощник
  function makeGpu(device) {
    const g = { device, modules: new Map(), pipes: new Map() };
    const mod = (code, label) => { let m = g.modules.get(code); if (!m) { m = device.createShaderModule({ code, label }); g.modules.set(code, m); } return m; };
    g.sampLin = device.createSampler({ magFilter: 'linear', minFilter: 'linear' });
    g.sampRep = device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'repeat', addressModeV: 'repeat' });
    // полноэкранный проход. fs: только фрагментный шейдер (fn fs(v: VO)), общие функции и вершинный подставляются; targets: формат или [{ format, blend }]
    g.pass = (label, fs, targets, o = {}) => {
      const t = (Array.isArray(targets) ? targets : [targets]).map((x) => (typeof x === 'string' ? { format: x } : x));
      const m = mod((o.pre || '') + W_COMMON + (o.vs || W_VS) + fs, label);
      return { kind: 'r', label, pipe: device.createRenderPipeline({ label, layout: 'auto', vertex: { module: m, entryPoint: 'vs', constants: o.constants }, fragment: { module: m, entryPoint: 'fs', targets: t, constants: o.constants }, primitive: { topology: o.topology || 'triangle-list' } }) };
    };
    // то же, но шейдер собирается в стороне и кадр не ждёт
    g.passAsync = async (label, fs, format, pre = '') => {
      const m = mod(pre + W_COMMON + W_VS + fs, label);
      return { kind: 'r', label, pipe: await device.createRenderPipelineAsync({ label, layout: 'auto', vertex: { module: m, entryPoint: 'vs' }, fragment: { module: m, entryPoint: 'fs', targets: [{ format }] }, primitive: { topology: 'triangle-list' } }) };
    };
    g.compute = (label, cs, o = {}) => ({ kind: 'c', label, pipe: device.createComputePipeline({ label, layout: 'auto', compute: { module: mod(W_COMMON + cs, label), entryPoint: o.entry || 'cs', constants: o.constants } }) });
    const res = (r) => (r instanceof GPUBuffer ? { buffer: r } : r instanceof GPUTexture ? r.createView() : r);
    g.bind = (p, list, group = 0) => device.createBindGroup({ label: p.label, layout: p.pipe.getBindGroupLayout(group), entries: (Array.isArray(list) ? list.map((r, i) => [i, r]) : Object.entries(list).map(([k, r]) => [+k, r])).filter(([, r]) => r).map(([binding, r]) => ({ binding, resource: res(r) })) });
    // выполнить полноэкранный проход: out = текстура или массив; o.load = не очищать, o.clear = цвет, o.verts/o.inst
    g.run = (enc, p, out, list, o = {}) => {
      const outs = Array.isArray(out) ? out : [out];
      const rp = enc.beginRenderPass({ label: p.label, timestampWrites: o.ts || prof.next(p.label), colorAttachments: outs.map((t) => ({ view: t instanceof GPUTexture ? t.createView() : t, loadOp: o.load ? 'load' : 'clear', clearValue: o.clear || [0, 0, 0, 0], storeOp: 'store' })) });
      rp.setPipeline(p.pipe); if (list && (list.length || Object.keys(list).length)) rp.setBindGroup(0, g.bind(p, list));
      rp.draw(o.verts || 3, o.inst || 1); rp.end();
    };
    g.dispatch = (enc, p, list, x, y = 1, z = 1) => {
      const cp = enc.beginComputePass({ label: p.label, timestampWrites: prof.next(p.label) });
      cp.setPipeline(p.pipe); cp.setBindGroup(0, g.bind(p, list)); cp.dispatchWorkgroups(x, y, z); cp.end();
    };
    const U = GPUTextureUsage;
    g.tex = (w, h, format = 'rgba16float', label = '', extra = 0) => device.createTexture({ label, size: [Math.max(1, Math.round(w)), Math.max(1, Math.round(h))], format, usage: U.TEXTURE_BINDING | U.RENDER_ATTACHMENT | U.COPY_SRC | U.COPY_DST | extra });
    g.stex = (w, h, format = 'rgba16float', label = '') => g.tex(w, h, format, label, U.STORAGE_BINDING);
    g.buf = (size, usage = GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST, label = '') => device.createBuffer({ size: Math.max(16, Math.ceil(size / 4) * 4), usage, label });
    g.write = (b, arr) => device.queue.writeBuffer(b, 0, arr instanceof ArrayBuffer || ArrayBuffer.isView(arr) ? arr : new Float32Array(arr));
    g.uni = (arr) => { const b = g.buf(arr.length * 4); g.write(b, arr); return b; };
    return g;
  }

  // ---------------------------------------------------------------- замер (только стенд и отладка): timestamp на каждый проход
  // Счётчики есть, только пока prof.on: на Mac их число на все вкладки ограничено, и лишний набор отнял бы их у других (createQuerySet падает)
  const prof = {
    on: false, set: null, n: 0, names: [], owner: 'ядро', sums: {}, frames: 0, busy: false, dev: null, wait: false, err: '',
    init(device) { this.dev = device; this.set = null; this.err = ''; this.wait = this.busy = false; this.n = 0; },
    make() {
      const d = this.dev; if (!d || this.wait || this.err) return;
      if (!d.features.has('timestamp-query')) { this.err = 'нет timestamp-query'; return; }
      this.wait = true; d.pushErrorScope('validation'); d.pushErrorScope('out-of-memory'); let q = null;
      try { q = d.createQuerySet({ type: 'timestamp', count: 256 }); } catch (e) { this.err = e.message; }
      Promise.all([d.popErrorScope(), d.popErrorScope()]).then((r) => {
        const e = r.find(Boolean); this.wait = false; if (d !== this.dev) return; if (e) this.err = e.message; if (this.err || !q) { if (q) q.destroy(); warn('замер GPU недоступен:', this.err); return; }
        this.rb = d.createBuffer({ size: 2048, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }); this.mb = d.createBuffer({ size: 2048, usage: GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ }); this.n = 0; this.set = q;
      }, () => { this.wait = false; });
    },
    free() { if (!this.set || this.busy) return; for (const x of [this.set, this.rb, this.mb]) x.destroy(); this.set = this.rb = this.mb = null; this.n = 0; },
    tick() { if (this.on && !this.set) this.make(); else if (!this.on && this.set) this.free(); },   // раз на кадр, до проходов
    next(label) { if (!this.on || !this.set || this.busy || this.n >= 127) return undefined; const i = this.n++; this.names[i] = this.owner + '/' + label; return { querySet: this.set, beginningOfPassWriteIndex: i * 2, endOfPassWriteIndex: i * 2 + 1 }; },
    resolve(enc) { if (!this.n || this.busy) return false; enc.resolveQuerySet(this.set, 0, this.n * 2, this.rb, 0); enc.copyBufferToBuffer(this.rb, 0, this.mb, 0, this.n * 16); this.busy = true; return true; },
    async read() {
      const n = this.n, names = this.names.slice(0, n);
      try { await this.mb.mapAsync(GPUMapMode.READ, 0, n * 16); const t = new BigUint64Array(this.mb.getMappedRange(0, n * 16)); for (let i = 0; i < n; i++) { const d = Number(t[i * 2 + 1] - t[i * 2]) / 1e6; if (d >= 0 && d < 200) this.sums[names[i]] = (this.sums[names[i]] || 0) + d; } this.frames++; this.mb.unmap(); } catch (e) { /* ignore *∕ }
      this.n = 0; this.busy = false;
    },
    report() { const by = {}, r = {}; for (const k in this.sums) { const v = this.sums[k] / this.frames; r[k] = +v.toFixed(3); const o = k.split('/')[0]; by[o] = +((by[o] || 0) + v).toFixed(3); } return { frames: this.frames, by, passes: r }; },
    reset() { this.sums = {}; this.frames = 0; },
  };

  // ---------------------------------------------------------------- слои модулей
  const ADD = { color: { srcFactor: 'one', dstFactor: 'one' }, alpha: { srcFactor: 'one', dstFactor: 'one' } };
  const OVER = { color: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' }, alpha: { srcFactor: 'one', dstFactor: 'one-minus-src-alpha' } };
  const MUL = { color: { srcFactor: 'zero', dstFactor: 'src' }, alpha: { srcFactor: 'zero', dstFactor: 'one' } };
  const LAYERS = {
    glow: { format: 'rgba16float', div: 4, blend: ADD, clear: [0, 0, 0, 0] },      // отсвет на полосах: без истории, поэтому виден и на кадре склейки
    light: { format: 'rgba16float', blend: OVER, div: 2, clear: [0, 0, 0, 0] },
    sharp: { format: 'rgba16float', blend: OVER, div: 1, clear: [0, 0, 0, 0] },
    mul: { format: 'rgba16float', blend: MUL, div: 2, clear: [1, 1, 1, 1] },
    warp: { format: 'rgba16float', blend: ADD, div: 2, clear: [0, 0, 0, 0] },
  };

  // ---------------------------------------------------------------- итог
  function finalCode(gr, useWarp) {
    let b = 14, decl = '', calls = '', edge = '';
    for (const m of gr) {
      decl += `@group(0) @binding(${b++}) var<uniform> U_${m.id.replace(/\W/g, '_')}: array<vec4f, ${m.grade.vec4 || 4}>;\n`;
      for (const n of Object.keys(m.grade.textures || {})) decl += `@group(0) @binding(${b++}) var ${n}: texture_2d<f32>;\n`;
      decl += m.grade.wgsl + '\n';
      calls += `    c = ${m.grade.fn || 'grade_' + m.id.replace(/\W/g, '_')}(c, p);\n`;
      if (m.grade.edge) edge += `      c = ${m.grade.fn || 'grade_' + m.id.replace(/\W/g, '_')}(c, p);\n`;     // то же самое получает полоса у самой границы
    }
    return /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> f: F;
@group(0) @binding(2) var tFull: texture_2d<f32>;
@group(0) @binding(3) var tSrc: texture_2d<f32>;
@group(0) @binding(4) var tBase: texture_2d<f32>;
@group(0) @binding(5) var tMask: texture_2d<f32>;
@group(0) @binding(6) var tFlow: texture_2d<f32>;
@group(0) @binding(7) var tDepth: texture_2d<f32>;
@group(0) @binding(8) var tLight: texture_2d<f32>;
@group(0) @binding(9) var tSharp: texture_2d<f32>;
@group(0) @binding(10) var tMul: texture_2d<f32>;
@group(0) @binding(11) var tWarp: texture_2d<f32>;
@group(0) @binding(12) var<storage, read> st: array<f32, 32>;
@group(0) @binding(40) var tGlow: texture_2d<f32>;
@group(0) @binding(13) var<uniform> md: vec4f;   // x: 1 = рисуем картинку целиком (под нами голое видео), 0 = разницу; y: шторка (0 = нет), z: плавное появление
struct Px { uv: vec2f, cuv: vec2f, o: vec3f, cut: f32 };   // uv видео (после warp), uv холста, исходный цвет (линейный), склейка в этом кадре
fn tap(uv: vec2f) -> vec3f { return textureSampleLevel(tFull, samp, uv, 0.0).rgb; }
fn aSrc(uv: vec2f) -> vec4f { return textureSampleLevel(tSrc, samp, uv, 0.0); }
fn aBase(uv: vec2f) -> vec4f { return textureSampleLevel(tBase, samp, uv, 0.0); }
fn aMask(uv: vec2f) -> vec4f { return textureSampleLevel(tMask, samp, uv, 0.0); }
fn aFlow(uv: vec2f) -> vec4f { return textureSampleLevel(tFlow, samp, uv, 0.0); }
fn aDepth(uv: vec2f) -> vec4f { return textureSampleLevel(tDepth, samp, uv, 0.0); }
${decl}
// прибавленный свет упирается в потолок плавно и начиная с исходного цвета: нетронутый пиксель не меняется совсем
fn shoulder(o: vec3f, c: vec3f, P: f32) -> vec3f {
  let r = max(vec3f(P) - o, vec3f(1e-3));
  return select(c, vec3f(P) - r * exp(-(c - o) / r), c > o);
}
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let q = (v.uv - f.view.xy) / f.view.zw;
  let inside = all(q >= vec2f(0.0)) && all(q <= vec2f(1.0));
  let keep = 1.0 - max(st[0], f.k.y);                 // кадр склейки: слои от прошлого плана не показываем
  let li = textureSampleLevel(tLight, samp, v.uv, 0.0) * keep;
  let onFilm = all(q >= f.cont.xy) && all(q <= f.cont.xy + f.cont.zw);
  let gl = select(textureSampleLevel(tGlow, samp, v.uv, 0.0).rgb, vec3f(0.0), onFilm);   // отсвет только за краем фильма
  let sh = textureSampleLevel(tSharp, samp, v.uv, 0.0) * keep;
  let P = f.k.x;
  if (md.y > 0.0 && v.uv.x < md.y) { return vec4f(0.0); }
  if (!inside) {
    var l = li.rgb * (1.0 - sh.a) + sh.rgb;
    l += gl * (1.0 - clamp(luma(l) / (luma(gl) + 1e-4), 0.0, 1.0));      // огонь и отсвет не складываются: видно то, что ярче
    let a = 1.0 - (1.0 - li.a) * (1.0 - sh.a);
    let o = shoulder(vec3f(0.0), l, P); var c = o;
    ${edge ? `// полоса у края повторяет плёнку, а плёнку рядом досветили фишки: пропускаем полосу через них же, дальше от края это сходит на нет
    let e = clamp(q, f.cont.xy + 1.5 * f.vid.zw, f.cont.xy + f.cont.zw - 1.5 * f.vid.zw);
    let far = length((q - e) * f.vid.xy) / f.vid.y;
    if (far < 0.10 && luma(o) > 0.0005) {
      // вдоль края берём среднее: маска прямо под точкой рисовала на полосе вертикальные полоски
      let al = select(vec2f(0.0, 1.0), vec2f(f.vid.y / f.vid.x, 0.0), abs(q.y - e.y) * f.vid.y >= abs(q.x - e.x) * f.vid.x);
      var sum = vec3f(0.0); var ws = 0.0;
      for (var i = -4; i <= 4; i++) {
        let p = Px(clamp(e + al * f32(i) * (0.006 + 0.10 * far), f.cont.xy, f.cont.xy + f.cont.zw), v.uv, o, 1.0 - keep); let w = exp(-0.12 * f32(i * i));
        c = o;
${edge}        sum += c * w; ws += w;
      }
      c = mix(o, sum / ws, (1.0 - smoothstep(0.0, 0.10, far)) * smoothstep(0.0005, 0.02, luma(o)));
    }` : ''}
    let T = toEnc(shoulder(o, c, P));
    // холст мельче экрана и растягивается: крайний ряд полосы наполовину ложится на крайний ряд фильма. Без прозрачности их яркости складывались
    // в светлую нить по стыку, поэтому у самой границы полоса замещает картинку настолько, насколько сама ярка
    let near = max(abs(v.uv - clamp(v.uv, f.view.xy, f.view.xy + f.view.zw)) * vec2f(textureDimensions(tSharp)), vec2f(0.0));
    let D = toEnc(tap(clamp(q, 0.5 * f.vid.zw, 1.0 - 0.5 * f.vid.zw)));
    let ae = clamp(max(T.r, max(T.g, T.b)) / max(max(D.r, max(D.g, D.b)), 0.04), 0.0, 1.0) * step(max(near.x, near.y), 1.01);
    return vec4f(T, max(a, ae)) * md.z;
  }
  let d0 = textureSampleLevel(tFull, samp, q, 0.0).rgb;
  var uv = q;
  ${useWarp ? 'let w = textureSampleLevel(tWarp, samp, v.uv, 0.0).xy * keep; if (dot(w, w) > 1e-4) { uv = clamp(q + w * f.vid.zw, f.cont.xy + 0.5 * f.vid.zw, f.cont.xy + f.cont.zw - 0.5 * f.vid.zw); }' : ''}
  let o = textureSampleLevel(tFull, samp, uv, 0.0).rgb;
  var c = o;
  let p = Px(uv, v.uv, o, 1.0 - keep);
  if (all(q >= f.cont.xy) && all(q <= f.cont.xy + f.cont.zw)) {
${calls}
    c = c * mix(vec3f(1.0), textureSampleLevel(tMul, samp, v.uv, 0.0).rgb, keep);
  }
  c = c * (1.0 - li.a) + li.rgb + gl;
  c = c * (1.0 - sh.a) + sh.rgb;
  let D = toEnc(d0);
  let T0 = mix(D, toEnc(shoulder(o, c, P)), md.z);
  // дизеринг только там, где что-то изменили: мягкий свет в тенях не идёт ступеньками
  let ch = smoothstep(0.0, 0.004, max(abs(T0.r - D.r), max(abs(T0.g - D.g), abs(T0.b - D.b))));
  let T = max(T0 + (hash21(v.pos.xy + fract(f.t.x) * 61.0) + hash21(v.pos.xy * 1.7 + 11.0 + fract(f.t.x) * 37.0) - 1.0) / 255.0 * ch, vec3f(0.0));
  if (md.x > 0.5) { return vec4f(T, 1.0); }
  // разница: точно даёт T, если под нами D; если под нами картинка после vx, её обработка сохраняется
  // прозрачность по гладкому T0 и с полом у знаменателя: иначе у чистых цветов, где один канал около нуля, она скачет 0-1 крупой
  let r = max(D - T0, vec3f(0.0)) / max(D, vec3f(0.04));
  let a = clamp(max(r.r, max(r.g, r.b)), 0.0, 1.0);
  let diff = vec4f(max(T - (1.0 - a) * D, vec3f(0.0)), a);
  // крайний ряд кадра у горящей полосы рисуем непрозрачным: холст растягивается до экрана, и между разницей (почти ноль) и полосой
  // выходил ряд вдвое темнее соседних. Полоса рядом пуста: вес ноль, под нами точные пиксели фильма
  let tx = f.cv.zw; let v1 = f.view.xy + f.view.zw;
  let step1 = select(vec2f(0.0), vec2f(-1.0), v.uv - f.view.xy < tx) + select(vec2f(0.0), vec2f(1.0), v1 - v.uv < tx);
  let nb = v.uv + step1 * tx;
  if (all(step1 == vec2f(0.0)) || any(nb < vec2f(0.0)) || any(nb > vec2f(1.0)) || (all(nb >= f.view.xy) && all(nb <= v1))) { return diff; }
  let bl = toEnc(textureSampleLevel(tLight, samp, nb, 0.0).rgb * keep + textureSampleLevel(tSharp, samp, nb, 0.0).rgb * keep + textureSampleLevel(tGlow, samp, nb, 0.0).rgb);
  let bw = clamp(max(bl.r, max(bl.g, bl.b)) / max(max(D.r, max(D.g, D.b)), 0.04), 0.0, 1.0) * md.z;
  return mix(diff, vec4f(T, 1.0), bw);
}`;
  }

  // ---------------------------------------------------------------- состояние
  let gpu = null, gpuErr = '', gpuWait = null, st = null, ui = null;
  const A = { flow: null, luma: null, base: null, mask: null, depth: null, depthK: 0, depthOk: 1, stats: {}, events: [], bass: { ok: false, hit: 0, env: 0 }, statBuf: null };
  const shared = {};                                   // модули могут класть сюда свои текстуры друг для друга

  async function getGpu() {
    if (gpu) return gpu;
    if (gpuWait) return gpuWait;
    gpuWait = (async () => {
      if (!navigator.gpu) throw new Error('в браузере нет WebGPU');
      const ad = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!ad) throw new Error('WebGPU есть, но видеокарта недоступна');
      const feats = ['shader-f16', 'timestamp-query', 'float32-filterable', 'subgroups'].filter((f) => ad.features.has(f));
      const L = ad.limits;
      const device = await ad.requestDevice({ requiredFeatures: feats, requiredLimits: {
        maxStorageBufferBindingSize: Math.min(L.maxStorageBufferBindingSize, 1 << 28), maxBufferSize: Math.min(L.maxBufferSize, 1 << 28),
        maxSampledTexturesPerShaderStage: Math.min(L.maxSampledTexturesPerShaderStage, 32), maxComputeWorkgroupStorageSize: L.maxComputeWorkgroupStorageSize,
        maxComputeInvocationsPerWorkgroup: L.maxComputeInvocationsPerWorkgroup, maxComputeWorkgroupSizeX: L.maxComputeWorkgroupSizeX, maxComputeWorkgroupSizeY: L.maxComputeWorkgroupSizeY,
        maxStorageBuffersPerShaderStage: L.maxStorageBuffersPerShaderStage, maxColorAttachmentBytesPerSample: Math.min(L.maxColorAttachmentBytesPerSample, 64) } });
      const g = makeGpu(device);
      let nErr = 0; const seen = new Set();
      device.addEventListener('uncapturederror', (e) => { const k = e.error.message.slice(0, 80); if (!seen.has(k) && nErr++ < 12) { seen.add(k); console.error('[Удар] WebGPU:', e.error.message); } lastErr = e.error.message.slice(0, 200); });
      device.lost.then((i) => { if (gpu !== g) return; warn('видеокарта сброшена:', i.message); gpu = null; gpuWait = null; for (const m of mods) { m._ready = false; } if (st) { const v = st.video, h = st.h; stop(); if (i.reason !== 'destroyed') setTimeout(() => { if (S.on) begin({ ...h, video: v }); }, 1000); } });
      prof.init(device);
      if (!(TEST && TEST.manual)) {
        const ps = g.store = pipeStore(device), nap = () => new Promise((ok) => setTimeout(ok, 0));
        const core = ps.dry(buildCore);
        // холостой прогон всех фишек до первого настоящего init: модули одного файла держат общее состояние
        for (const m of mods) { m._cw = 0; m._pl = m.init ? ps.dry((dg) => m.init({ device: dg.device, gpu: dg, format: 'rgba16float', hdr: false, A, shared: {}, settings: m.settings, k: 1 })) : []; await nap(); }
        await ps.build(core);
      }
      buildCore(g);
      gpu = g;
      return g;
    })();
    try { return await gpuWait; } catch (e) { gpuWait = null; gpuErr = e.message || String(e); throw e; }
  }
  let lastErr = '';

  function buildCore(g) {
    const H = 'rgba16float';
    g.p = {
      cap: g.pass('захват', FS_CAP, H), quart: g.pass('1/4', FS_QUART, [H, 'r16float']), blur: g.pass('размытие', FS_BLUR, H), pyr: g.pass('пирамида', FS_PYR, H),
      flow: g.compute('поток', CS_FLOW), flowFin: g.pass('поток-медиана', FS_FLOWFIN, H), mask: g.pass('маски', FS_MASK, [H, H]),
      th1: g.pass('миниатюра', FS_THUMB, H), th2: g.pass('миниатюра2', FS_THUMB2, [H, H]), st1: g.compute('стат1', CS_ST1), st2: g.compute('стат2', CS_ST2), rows: g.compute('строки', CS_ROWS),
    };
    const t1 = (c, label) => { const t = g.tex(1, 1, 'rgba16float', label); g.device.queue.writeTexture({ texture: t }, new Uint16Array(c), { bytesPerRow: 8 }, [1, 1]); return t; };
    g.zero = t1([0, 0, 0, 0], 'нули'); g.one = t1([0x3c00, 0x3c00, 0x3c00, 0x3c00], 'единицы'); g.half = t1([0x3800, 0, 0, 0], 'глубина нет');
    g.fin = new Map();
  }

  // ---------------------------------------------------------------- размер источника
  const RING = 3;
  function sizeSrc(s, vw, vh) {
    if (s.vw === vw && s.vh === vh) return;
    freeSrc(s);
    const g = gpu, k = Math.min(1, 1920 / vw);
    s.vw = vw; s.vh = vh; s.fw = Math.round(vw * k); s.fh = Math.round(vh * k);
    const qw = s.qw = Math.ceil(s.fw / 4), qh = s.qh = Math.ceil(s.fh / 4);
    const r = s.r = {};
    r.full = Array.from({ length: RING }, (_, i) => g.tex(s.fw, s.fh, 'rgba16float', 'кадр' + i)); r.fi = 0; r.have = 0;
    r.src = g.tex(qw, qh); r.srcPrev = g.tex(qw, qh); r.y = g.tex(qw, qh, 'r16float');
    r.b1 = g.tex(qw / 4, qh / 4); r.b2 = g.tex(qw / 4, qh / 4); r.b3 = g.tex(qw / 4, qh / 4);
    r.pyr = []; r.flows = [];
    for (let l = 0; l < 4; l++) {
      const w = Math.max(8, Math.ceil(qw / (1 << l))), h = Math.max(8, Math.ceil(qh / (1 << l)));
      r.pyr.push([g.tex(w, h), g.tex(w, h)]);
      r.flows.push({ t: g.stex(Math.ceil(w / 2), Math.ceil(h / 2)), w, h, cw: Math.ceil(w / 2), ch: Math.ceil(h / 2) });
    }
    r.pi = 0;
    for (let l = 0; l < 4; l++) {
      const f = r.flows[l], c = r.flows[l + 1];
      f.u = g.uni([f.w, f.h, 0, 0, 2, l === 3 ? 3 : 2, 4, c ? 1 : 0, c ? c.cw : 1, c ? c.ch : 1, 2, 0]);
    }
    r.flow = g.tex(r.flows[0].cw, r.flows[0].ch); r.flowU = g.uni([s.vw / r.flows[0].w, s.vh / r.flows[0].h, 0, 0]);
    r.mask = [g.tex(qw, qh), g.tex(qw, qh)]; r.state = [g.tex(qw, qh), g.tex(qw, qh)]; r.mi = 0;
    r.th = Array.from({ length: 10 }, () => g.tex(32, 18)); r.thN = 0; r.th2 = g.tex(32, 18); r.th3 = g.tex(32, 18);
    r.blurU = [g.uni([1, 0, 2.2, 3]), g.uni([0, 1, 2.2, 3]), g.uni([1, 0, 5, 6]), g.uni([0, 1, 5, 6])];
    r.rows = g.buf(qh * 4 + 64, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC); r.rowsRb = g.buf(qh * 4 + 64, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ);
    s.cont = [0, 0, 1, 1]; s.barHist = [];
    s.reset = true;
    for (const m of mods) if (m._ready && m.resize) guard(m, () => m.resize(s.fw, s.fh));
  }
  function freeSrc(s) {
    const kill = (x) => { if (!x) return; if (Array.isArray(x)) x.forEach(kill); else if (x.destroy) x.destroy(); else if (x.t) { kill(x.t); kill(x.u); } };
    if (s.r) Object.values(s.r).forEach((x) => { if (typeof x === 'object') kill(x); });
    s.r = null; s.vw = 0;
  }
  function freeOut(s) { for (const k in s.layers || {}) s.layers[k].destroy(); s.layers = {}; }

  // ---------------------------------------------------------------- холст и геометрия
  const QUAL = [0.5, 0.75, 1];
  function geometry(s) {
    const c = s.canvas, v = s.video, cr = c.getBoundingClientRect();
    if (cr.width < 8 || cr.height < 8) return false;
    const vr = v.getBoundingClientRect(), ar = s.vw / s.vh;
    // object-fit: contain внутри рамки <video> (зум скрипта кадра идёт transform'ом, он уже в rect)
    let w = vr.width, h = vr.height;
    if (w / h > ar) w = h * ar; else h = w / ar;
    let x = (vr.width - w) / 2, y = (vr.height - h) / 2;
    // браузер ставит картинку внутри <video> по целым точкам экрана (округляет место и размер, подобрано по снимкам страницы);
    // без этого наш кадр сдвинут на долю пикселя: мягче и с «тиснением» на контурах
    const px = window.devicePixelRatio || 1, zx = vr.width / (v.offsetWidth || vr.width) / px, zy = vr.height / (v.offsetHeight || vr.height) / px;
    const sn = (a, z) => Math.round(a / z) * z;
    x = vr.left + sn(x, zx); y = vr.top + sn(y, zy); w = sn(w, zx); h = sn(h, zy);
    s.view = [(x - cr.left) / cr.width, (y - cr.top) / cr.height, w / cr.width, h / cr.height];
    const dpr = window.devicePixelRatio || 1, sx = cr.width * dpr;
    // картинке достаточно разрешения видео; холст на весь плеер, поэтому считаем от доли видео в нём. Потолок 2560 px
    const need = Math.min(sx, Math.max(640, s.fw / s.view[2]), 2560) * (s.under ? QUAL[s.q] : 1);   // показываем весь кадр сами: разрешение не режем, мыла не будет
    const cw = Math.max(64, Math.round(need)), ch = Math.max(36, Math.round(need * cr.height / cr.width));
    if (c.width !== cw || c.height !== ch) { c.width = cw; c.height = ch; freeOut(s); }
    return true;
  }
  const hdrMq = window.matchMedia ? matchMedia('(dynamic-range: high)') : null;
  function configure(s) {
    const hdr = !!(TEST ? TEST.hdr : (hdrMq && hdrMq.matches));
    if (s.cfg && s.hdr === hdr) return;
    s.hdr = hdr; s.format = hdr ? 'rgba16float' : navigator.gpu.getPreferredCanvasFormat();
    s.ctx.configure({ device: gpu.device, format: s.format, alphaMode: 'premultiplied', ...(hdr ? { toneMapping: { mode: 'extended' } } : {}) });
    s.cfg = true;
  }
  function vxUnder(s) {
    const c = s.video.parentElement && s.video.parentElement.querySelector('.vx-canvas');
    if (!c || !c.isConnected || c.style.visibility === 'hidden' || c.style.display === 'none') return false;
    if (s.now - (s.vxT || 0) > 0.5) { s.vxT = s.now; const cs = getComputedStyle(c); s.vxV = cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0.5; }
    return s.vxV;
  }

  function guard(m, fn) {
    try { return fn(); } catch (e) { m._err = e.message || String(e); m._ok = false; console.error('[Удар] модуль ' + m.id + ' выключен:', e); return undefined; }
  }

  // поставить конвейеры фишки в очередь на сборку; true = можно звать init
  function built(m) {
    if (!gpu.store) return true;
    if (!m._cw) { m._cw = 1; gpu.store.build(m._pl || []).then(() => { m._cw = 2; }); }
    return m._cw === 2;
  }
  // ---------------------------------------------------------------- старт и стоп
  async function begin(h) {
    if (st && st.video === h.video) return;
    if (st) stop();
    const s = st = { video: h.video, root: h.root, h, q: 2, layers: {}, view: [0, 0, 1, 1], cont: [0, 0, 1, 1], barHist: [], n: 0, now: 0, reset: true, dead: false, drops: [], lat: 0, drawn: false };
    try { await getGpu(); } catch (e) { if (st === s) st = null; warn(e.message); syncUi(); return; }
    if (s.dead || st !== s) { if (!st && gpu && !TEST) { const d = gpu.device; gpu = null; gpuWait = null; d.destroy(); } if (!st) rest(); return; }   // выключили, пока открывалась видеокарта
    const c = s.canvas = document.createElement('canvas');
    c.className = 'udar-canvas';
    c.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;z-index:14;pointer-events:none;visibility:hidden;margin:0;padding:0;background:transparent';
    h.video.parentElement.insertBefore(c, h.video.nextSibling);
    s.ctx = c.getContext('webgpu');
    configure(s);
    s.F = gpu.buf(40 * 4); s.md = gpu.uni([1, 0, 0, 0]);
    s.stat = gpu.buf(128, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST); s.rb = [0, 1, 2].map(() => ({ b: gpu.buf(128, GPUBufferUsage.COPY_DST | GPUBufferUsage.MAP_READ), busy: false }));
    A.statBuf = s.stat;
    if (gpu.store) { const act = active(), all = act.filter((m) => m._ok && m.grade); act.forEach(built); if (all.length) { wantFin(s, all, false, true); wantFin(s, all, true, true); } }   // пока зритель смотрит на обложку
    s.onSeek = () => { s.t0 = undefined; if (!(TEST && TEST.manual)) s.reset = true; };
    // между seeking и seeked на экране ещё прежний кадр, а время уже новое: сброс надо повторить, когда приехал настоящий
    s.onSeeked = () => { if (TEST && TEST.manual) return; s.reset = true; if (s.video.paused) settle(s, true); };
    h.video.addEventListener('seeking', s.onSeek); h.video.addEventListener('emptied', s.onSeek); h.video.addEventListener('seeked', s.onSeeked);
    if (!(TEST && TEST.manual)) arm(s);
    syncUi();
  }
  function arm(s) {
    const loop = (now, meta) => {
      if (s.dead) return;
      s.vf = s.video.requestVideoFrameCallback(loop);
      try { frame(s, now / 1000, meta.mediaTime, meta); } catch (e) { s.errs = (s.errs || 0) + 1; if (s.errs < 4) console.error('[Удар] кадр:', e); lastErr = e.message; if (s.errs > 30) { stop(); gpuErr = 'остановлен: ' + e.message; syncUi(); } }
      if (s.video.paused) settle(s);
    };
    s.vf = s.video.requestVideoFrameCallback(loop);
    if (s.video.paused) settle(s);
  }
  // на паузе новых кадров нет, а фишки собираются по одной и глубина считается частями: докручиваем тот же кадр, пока всё не готово, и ещё 16 раз; потом тишина
  function settle(s, again) {
    if (again) { clearTimeout(s.setT); s.setT = 0; }
    if (s.setT) return; let left = 16, max = 200;
    const go = () => {
      s.setT = 0; if (s.dead || !s.video.paused || !max--) return;
      if (s.video.readyState >= 2 && !document.hidden && !s.video.seeking) { try { frame(s, performance.now() / 1000, s.mt === undefined || s.reset ? s.video.currentTime : s.mt, null); } catch (e) { /* следующий кадр покажет *∕ } if (s.warm && s.exact && (s.fade >= 1 || !s.drew)) left--; }
      if (left > 0) s.setT = setTimeout(go, 45);
    };
    s.setT = setTimeout(go, 30);
  }
  function stop() {
    const s = st; if (!s) return;
    st = null; s.dead = true;
    if (s.vf && s.video.cancelVideoFrameCallback) s.video.cancelVideoFrameCallback(s.vf);
    if (s.onSeek) { s.video.removeEventListener('seeked', s.onSeeked); s.video.removeEventListener('seeking', s.onSeek); s.video.removeEventListener('emptied', s.onSeek); }
    for (const m of mods) if (m._ready) { if (m.destroy) guard(m, () => m.destroy()); m._ready = false; if (m._u) { m._u.destroy(); m._u = null; } }
    A.depth = null; A.depthK = 0; A.events.length = 0; for (const k in shared) delete shared[k];
    if (gpu) { freeSrc(s); freeOut(s); }
    try { s.ctx && s.ctx.unconfigure(); } catch (e) { /* ignore *∕ }
    for (const b of [s.F, s.md, s.stat, ...(s.rb || []).map((x) => x.b)]) if (b) b.destroy();
    if (s.canvas) s.canvas.remove();
    if (gpu && !TEST) { const d = gpu.device; gpu = null; gpuWait = null; d.destroy(); }   // выключено = ни проходов, ни памяти
  }

  // выключили (не смена серии): кроме видеокарты отпускаем и то, что фишки держат вне init/destroy (загрузка и веса сети, звук)
  function rest() { stop(); for (const m of mods) if (m.off) guard(m, () => m.off()); }

  // ---------------------------------------------------------------- кадр
  const frameObj = { enc: null, src: null, srcFull: null, srcPrev: null, srcFullPrev: null, now: 0, mediaTime: 0, dt: 1 / 24, cut: false, w: 0, h: 0, view: null, A, out: null, F: null, quality: 2, canvas: null, n: 0 };
  function show(s, on) { if (s.vis !== on) { s.vis = on; s.canvas.style.visibility = on ? 'visible' : 'hidden'; } }

  function frame(s, now, mediaTime, meta) {
    const v = s.video, g = gpu;
    if (!g || !v.videoWidth || v.readyState < 2) return;
    const act = active();
    if (!act.length) { show(s, false); return; }
    sizeSrc(s, v.videoWidth, v.videoHeight);
    s.now = now;
    if (!geometry(s)) return;
    configure(s);
    let dt = mediaTime - (s.mt === undefined ? mediaTime - 1 / 24 : s.mt);
    if (dt < -0.001 || dt > 0.6) s.reset = true;
    if (Math.abs(dt) < 0.001 && !s.reset) dt = 0.0001;             // тот же кадр (перерисовка на паузе)
    if (s.reset) dt = 1 / 24;
    s.mt = mediaTime; s.n++;
    const r = s.r, P = g.p, enc = g.device.createCommandEncoder();
    let ext;
    try { ext = g.device.importExternalTexture({ source: v }); } catch (e) { throw new Error('кадр видео недоступен: ' + e.message); }
    prof.owner = 'ядро'; prof.tick();
    // захват в кольцо: при плавности vx картинка отстаёт на lagMs, берём кадр из прошлого, чтобы свет не бежал впереди
    r.fi = (r.fi + 1) % RING; if (s.reset) r.have = 0; r.have++;
    g.run(enc, P.cap, r.full[r.fi], [g.sampLin, ext]);
    const lag = Math.min(RING - 1, r.have - 1, Math.round(((UW.__vxFrc && UW.__vxFrc.lagMs) || 0) / 1000 / Math.max(0.02, s.fd || 1 / 24)));
    if (dt > 0.005) s.fd = s.fd ? s.fd + (Math.min(dt, 0.1) - s.fd) * 0.1 : dt;
    const full = r.full[(r.fi - lag + RING) % RING], fullPrev = r.full[(r.fi - Math.min(lag + 1, RING - 1, r.have - 1) + RING) % RING];
    // 1/4 (прошлый кадр сохраняем)
    [r.src, r.srcPrev] = [r.srcPrev, r.src];
    g.run(enc, P.quart, [r.src, r.y], [g.sampLin, full]);
    g.run(enc, P.blur, r.b1, [g.sampLin, r.src, r.blurU[0]]); g.run(enc, P.blur, r.b2, [g.sampLin, r.b1, r.blurU[1]]);
    g.run(enc, P.blur, r.b3, [g.sampLin, r.b2, r.blurU[2]]); g.run(enc, P.blur, r.b1, [g.sampLin, r.b3, r.blurU[3]]);
    // звук и события (с процессора)
    readBass(s, dt);
    for (const e of A.events) e.age += dt;
    while (A.events.length && A.events[0].age > 6) A.events.shift();
    const cpuCut = s.reset || s.lateCut; s.lateCut = false;
    const q = A.stats, ev = A.events[A.events.length - 1];
    // рисуем только разницу: где эффекта нет, на экране остаются точные пиксели видео или «Картинки». Весь кадр целиком нужен лишь фишкам, которые его перерисовывают (full)
    const under = s.under = (s.vxDrawn = vxUnder(s)) || s.fw < s.vw || !act.some((m) => m.full);
    const peak = s.hdr ? 2.2 : 1;
    g.write(s.F, [s.canvas.width, s.canvas.height, 1 / s.canvas.width, 1 / s.canvas.height, ...s.view, ...s.cont, s.vw, s.vh, 1 / s.vw, 1 / s.vh,
      now % 3600, dt, mediaTime, s.n, peak, cpuCut ? 1 : 0, s.q, under ? 1 : 0, ev ? ev.x : 0.5, ev ? ev.y : 0.5, ev ? ev.power : 0, ev ? ev.age : 99,
      A.bass.hit, A.bass.env, A.bass.ok ? 1 : 0, 0, q.mean || 0, q.fire || 0, q.light || 0, q.skin || 0, q.camX || 0, q.camY || 0, q.zoom || 0, q.camConf || 0]);
    // статистика 1: склейка до масок
    r.thN = s.reset ? 1 : r.thN + (dt > 0.005 ? 1 : 0); if (dt > 0.005 || s.reset) r.ti = ((r.ti || 0) + 1) % 10;
    const at = (k) => r.th[(r.ti - Math.min(k, r.thN - 1) + 10) % 10], th = at(0), thP = dt > 0.005 ? at(1) : th;      // тот же кадр на паузе сравниваем с ним самим, иначе склейка длилась бы всю паузу
    g.run(enc, P.th1, th, [g.sampLin, r.src, r.y]);
    g.dispatch(enc, P.st1, [th, thP, s.stat, s.F, at(9)], 1);
    // поток: назад, из этого кадра в прошлый
    const pi = r.pi = 1 - r.pi;
    for (let l = 0; l < 4; l++) g.run(enc, P.pyr, r.pyr[l][pi], [g.sampLin, l ? r.pyr[l - 1][pi] : r.y]);
    for (let l = 3; l >= 0; l--) { const f = r.flows[l], c = r.flows[l + 1]; g.dispatch(enc, P.flow, [g.sampLin, r.pyr[l][pi], r.pyr[l][s.reset ? pi : 1 - pi], c ? c.t : g.zero, f.u, f.t], f.cw, f.ch); }
    g.run(enc, P.flowFin, r.flow, [r.flows[0].t, r.flowU]);
    // маски
    const mi = r.mi = 1 - r.mi;
    g.run(enc, P.mask, [r.mask[mi], r.state[mi]], [g.sampLin, r.src, r.b1, r.state[1 - mi], r.mask[1 - mi], s.F, s.stat]);
    g.run(enc, P.th2, [r.th2, r.th3], [g.sampLin, r.mask[mi], r.flow]);
    g.dispatch(enc, P.st2, [r.th2, r.th3, s.stat], 1);
    if (s.n % 12 === 1 && !s.rowsBusy) { g.dispatch(enc, P.rows, [r.y, r.rows], Math.ceil(s.qh / 16)); enc.copyBufferToBuffer(r.rows, 0, r.rowsRb, 0, s.qh * 4); s.rowsNew = true; }
    const slot = s.rb.find((x) => !x.busy); if (slot) enc.copyBufferToBuffer(s.stat, 0, slot.b, 0, 128);

    A.flow = r.flow; A.luma = r.y; A.base = r.b1; A.mask = r.mask[mi]; A.statBuf = s.stat;
    const f = frameObj;
    Object.assign(f, { enc, src: r.src, srcPrev: r.srcPrev, srcFull: full, srcFullPrev: fullPrev, now, mediaTime, dt, cut: cpuCut, w: s.fw, h: s.fh, view: s.view, cont: s.cont, F: s.F, quality: s.q, canvas: s.canvas, n: s.n, hdr: s.hdr, peak });
    const used = {};
    f.out = {
      // открыть проход в слой: name = light | sharp | mul | warp. Вернёт GPURenderPassEncoder; конвейер делать с UDAR.target(name)
      begin(name, label) {
        const L = LAYERS[name]; const t = f.out.tex(name); const first = !used[name]; used[name] = true;
        return enc.beginRenderPass({ label: label || name, timestampWrites: prof.next(label || name), colorAttachments: [{ view: t.createView(), loadOp: first ? 'clear' : 'load', clearValue: L.clear, storeOp: 'store' }] });
      },
      tex(name) { const L = LAYERS[name]; return s.layers[name] || (s.layers[name] = g.tex(s.canvas.width / L.div, s.canvas.height / L.div, L.format, 'слой ' + name)); },
      // короткий путь: полноэкранный проход в слой
      run(name, p, list) { const rp = f.out.begin(name, p.label); rp.setPipeline(p.pipe); if (list) rp.setBindGroup(0, g.bind(p, list)); rp.draw(3); rp.end(); },
    };
    const ctx = { device: g.device, gpu: g, format: s.format, hdr: s.hdr, video: v, root: s.root, bars: s.view, A, shared };
    // шейдеры фишек собираются по одной фишке раз в несколько кадров: всё сразу подвешивало старт
    const slow = !(TEST && TEST.manual); let inited = false;     // порядок строгий: фишка не поднимется раньше глубины и источников, от которых зависит
    for (const m of act) if (!m._ready && m._ok && (!slow || (!inited && built(m) && s.n >= (s.nInit || 0)) || (inited = true, false))) guard(m, () => { inited = true; s.nInit = s.n + 3; m.ctx = { ...ctx, settings: m.settings, get k() { return m.settings.strength / 100; } }; if (m.init) m.init(m.ctx); if (m.resize) m.resize(s.fw, s.fh); m._ready = true; });
    let drew = false; const gr = [];
    for (const m of act) if (m._ok && m._ready && m.analyze) { prof.owner = m.id; guard(m, () => m.analyze(f)); }
    for (const m of act) if (m._ok && m._ready && m.encode) {
      prof.owner = m.id;
      const d = guard(m, () => m.encode(f));
      if (d) { drew = true; if (m.grade) gr.push(m); m._was = true; } else if (m._was) { m._was = false; if (m.idle) guard(m, () => m.idle()); }
    }
    prof.owner = 'ядро';
    // показываем, когда собрано всё, и плавно: по одной фишки выскакивали рывками
    if (!s.warm && act.every((m) => m._ready || !m._ok)) {
      const all = act.filter((m) => m._ok && m.grade);
      s.warm = !slow || !all.length || [true, false].every((w) => { const e = wantFin(s, all, w, slow); return e.p || e.err; });
    }
    const fin = drew && s.warm ? pickFin(s, gr, !!used.warp, slow) : null;
    s.exact = drew ? !!fin && s.exact : true;
    if (drew && !fin) drew = false;
    if (drew) {
      if (fin.gr !== gr) { gr.length = 0; gr.push(...fin.gr); if (!fin.warp) used.warp = false; }
      const split = TEST && TEST.split ? TEST.split : 0;
      s.fade = slow ? Math.min(1, (s.fade || 0) + clamp(now - (s.fadeT || now), 0, 0.1) / 0.9) : 1; s.fadeT = now;
      g.write(s.md, [under ? 0 : 1, split, s.fade * s.fade * (3 - 2 * s.fade), 0]);
      const L = (n, d) => (used[n] ? s.layers[n] : d);
      const list = { 0: g.sampLin, 1: s.F, 2: full, 8: L('light', g.zero), 9: L('sharp', g.zero), 10: L('mul', g.one), 40: L('glow', g.zero), 12: s.stat, 13: s.md };
      if (used.warp) list[11] = s.layers.warp;
      const code = gr.map((m) => m.grade.wgsl).join('\n');
      const opt = { 3: ['aSrc(', r.src], 4: ['aBase(', r.b1], 5: ['aMask(', r.mask[mi]], 6: ['aFlow(', r.flow], 7: ['aDepth(', A.depth || g.half] };
      for (const b in opt) if (code.includes(opt[b][0])) list[b] = opt[b][1];
      let b = 14;
      for (const m of gr) {
        if (!m._u) m._u = g.buf((m.grade.vec4 || 4) * 16);
        const un = 'U_' + m.id.replace(/\W/g, '_');       // чего шейдер не читает, того нет и в раскладке
        g.write(m._u, m.grade.uniforms(f)); if (m.grade.wgsl.includes(un)) list[b] = m._u; b++;
        for (const [nm, tx] of Object.entries(m.grade.textures || {})) { if (m.grade.wgsl.replace(/\/\/.*$/gm, '').includes(nm)) list[b] = tx(); b++; }
      }
      g.run(enc, fin.p, s.ctx.getCurrentTexture(), list);
    }
    const pr = prof.on && prof.resolve(enc);
    const tSub = performance.now();
    g.device.queue.submit([enc.finish()]);
    if (pr) prof.read();
    show(s, drew); s.drew = drew;
    if (slot) { slot.busy = true; s.pend = slot.b.mapAsync(GPUMapMode.READ).then(() => { const a = new Float32Array(slot.b.getMappedRange()).slice(); slot.b.unmap(); slot.busy = false; s.lat += (performance.now() - tSub - s.lat) * 0.1; if (!s.dead) stats(s, a, cpuCut); }, () => { slot.busy = false; }); }
    if (s.rowsNew) { s.rowsNew = false; s.rowsBusy = true; const n = s.qh; r.rowsRb.mapAsync(GPUMapMode.READ).then(() => { const a = new Float32Array(r.rowsRb.getMappedRange(0, n * 4)).slice(); r.rowsRb.unmap(); s.rowsBusy = false; if (!s.dead) bars(s, a); }, () => { s.rowsBusy = false; }); }
    s.reset = false;
    if (meta) health(s, meta, now);
  }

  // итоговый шейдер свой для каждого набора фишек, красящих кадр. Нового набора не ждём: пока он собирается, берём готовый с меньшим числом фишек
  function wantFin(s, l, w, slow) {
    const g = gpu, k = l.map((m) => m.id).join() + (w ? '+w' : '') + s.format; let e = g.fin.get(k);
    if (!e) {
      e = { p: null, gr: l.slice(), warp: w, fmt: s.format }; g.fin.set(k, e);
      if (!slow) e.p = g.pass('итог', finalCode(l, w), s.format);
      else g.passAsync('итог', finalCode(l, w), s.format).then((p) => { e.p = p; }, (x) => { e.err = 1; if (gpu !== g) return; console.error('[Удар] итоговый шейдер:', x.message); lastErr = x.message.slice(0, 200); });
    }
    return e;
  }
  function pickFin(s, gr, warp, slow) {
    const g = gpu, e = wantFin(s, gr, warp, slow); s.exact = !!e.p;
    if (e.p) return e;
    let best = null;
    for (const x of g.fin.values()) if (x.p && x.fmt === s.format && (!x.warp || warp) && x.gr.every((m) => gr.includes(m)) && (!best || x.gr.length + x.warp > best.gr.length + best.warp)) best = x;
    return best;
  }

  function stats(s, a, wasCpuCut) {
    const q = A.stats, prevFlash = q.flash || 0, missed = a[22] < (q.age || 0) - 1e-3;      // кадр склейки мог не попасть в чтение: выдаёт возраст сцены
    Object.assign(q, { cut: a[0] > 0.5, mean: a[1], logMean: a[2], max: a[3], corr: a[4], cutScore: a[5], fire: a[6], flash: a[7], light: a[8], skin: a[9], camX: a[10], camY: a[11], zoom: a[12] / Math.max(1, s.vw), camConf: a[13], jump: a[15], age: a[22], corrOld: a[23], diffOld: a[24],
      flashX: a[16], flashY: a[17], lightX: a[18], lightY: a[19], fireX: a[20], fireY: a[21] });
    q.camSpeed = Math.hypot(q.camX, q.camY);
    q.scene = q.mean < 0.10 ? 'night' : q.fire > 0.03 ? 'fire' : q.skin > 0.10 ? 'faces' : q.mean > 0.45 ? 'day' : 'mid';
    if ((q.cut || missed) && !wasCpuCut) s.lateCut = true;              // процессор узнал о склейке кадром позже: модули обнуляют историю
    if (q.cut) { s.flArm = true; return; }
    // событие «вспышка»: доля кадра со вспышкой резко выросла
    if (q.flash > 0.012 && q.flash > prevFlash * 1.6 + 0.006 && (!A.events.length || A.events[A.events.length - 1].age > 0.25)) A.events.push({ x: q.flashX, y: q.flashY, power: clamp(q.flash * 5 + q.jump * 3, 0.1, 1), age: 0, fire: q.fire, time: s.mt });
    else if (A.events.length) { const e = A.events[A.events.length - 1]; if (e.age < 0.2) { const p = clamp(q.flash * 5 + q.jump * 3, 0.1, 1); if (p > e.power) { e.power = p; e.x = q.flashX; e.y = q.flashY; } } }
  }
  // вшитые полосы: минимум за последние 6 замеров (~3 с), как в скрипте кадра; тёмная сцена ничего не решает
  function bars(s, a) {
    const n = a.length, TH = 0.055; let t = 0, b = 0;
    while (t < n * 0.3 && a[t] < TH) t++; while (b < n * 0.3 && a[n - 1 - b] < TH) b++;
    if (t >= n * 0.3 || b >= n * 0.3) return;
    const h = s.barHist; h.push([t, b]); if (h.length > 6) h.shift();
    const T = Math.min(...h.map((x) => x[0])), B = Math.min(...h.map((x) => x[1]));
    const k = h.length >= 3 || TEST ? Math.min(T, B) : 0;
    s.cont = k >= 3 ? [0, (k + 0.5) / n, 1, 1 - (2 * k + 1) / n] : [0, 0, 1, 1];
  }
  function readBass(s, dt) {
    const b = A.bass; let r = null;
    try { const k = UW.__kaSnd; r = k && typeof k.read === 'function' ? k.read(s.video) : null; } catch (e) { r = null; }
    b.ok = !!(r && r.ok); b.live = !!(r && r.live); b.hit = b.ok ? r.s || 0 : 0; b.db = r && r.db; b.lead = (r && r.lead) || 0;
    b.env = Math.max(b.hit, b.env * Math.exp(-dt / 0.25));
  }
  // снижение качества: пропуски кадров или очередь GPU длиннее 70 % интервала
  function health(s, meta, now) {
    if (s.pf !== undefined && !s.video.paused) { const miss = meta.presentedFrames - s.pf - 1; if (miss > 0 && miss < 20) s.drops.push([now, miss]); }
    s.pf = meta.presentedFrames;
    while (s.drops.length && now - s.drops[0][0] > 5) s.drops.shift();
    const d = s.drops.reduce((x, y) => x + y[1], 0);
    // старт, перемотка и сборка шейдеров роняют кадры сами по себе: первые 8 с не судим
    if (s.t0 === undefined) { s.t0 = now; s.drops.length = 0; }
    if (now - s.t0 < 8) { s.drops.length = 0; return; }
    // минута без пропусков: пробуем вернуть качество, после второй неудачи больше не пробуем
    if (s.q < 2 && d === 0 && now - s.qT > 60 && (s.ups || 0) < 2 && s.lat < 800 * (s.fd || 1 / 24)) { s.q++; s.ups = (s.ups || 0) + 1; s.qT = now; return; }
    if (now - (s.qT || 0) > 5 && s.q > 0 && (d >= 4 || s.lat > 1200 * (s.fd || 1 / 24)) && !document.hidden) { s.q--; s.qT = now; s.drops.length = 0; s.lat = 0; log('качество снижено до', s.q); }
  }

  // ---------------------------------------------------------------- интерфейс
  const CSS = `
    :is(.kf-pop, .ka-pop, .vx-pop, .udar-pop, .kf-toast, .ka-toast, .vx-toast, .udar-toast, .udar-note) {
      --rk-u: 1px;   /* размер под интерфейс плеера окну даёт zoom ниже *∕
/* единицу --rk-u задаёт место до вставки: на сайте .0625rem (1px при обычном шрифте), в плеере calc(1px * var(--up-ui, 1)) *∕
/* буквы: 12 нижняя граница *∕
--rk-fs-xs: calc(12 * var(--rk-u)); --rk-fs-sm: calc(13 * var(--rk-u)); --rk-fs-md: calc(14 * var(--rk-u)); --rk-fs-lg: calc(16 * var(--rk-u));
--rk-fs-xl: calc(18 * var(--rk-u)); --rk-fs-2xl: calc(22 * var(--rk-u)); --rk-fs-3xl: calc(30 * var(--rk-u));
--rk-fw-normal: 400; --rk-fw-head: 500; --rk-fw-medium: 600; --rk-fw-bold: 700;
/* отступы *∕
--rk-s-2: calc(2 * var(--rk-u)); --rk-s-4: calc(4 * var(--rk-u)); --rk-s-6: calc(6 * var(--rk-u)); --rk-s-8: calc(8 * var(--rk-u));
--rk-s-12: calc(12 * var(--rk-u)); --rk-s-16: calc(16 * var(--rk-u)); --rk-s-24: calc(24 * var(--rk-u)); --rk-s-32: calc(32 * var(--rk-u));
/* скругления: те же, что у Kinopub (--kp-radius-*) *∕
--rk-r-xs: calc(6 * var(--rk-u)); --rk-r-sm: calc(10 * var(--rk-u)); --rk-r-md: calc(16 * var(--rk-u)); --rk-r-lg: calc(22 * var(--rk-u)); --rk-r-full: 999px;
/* высота кнопок и полей: мелкая, обычная, в шапке страницы *∕
--rk-h-sm: calc(32 * var(--rk-u)); --rk-h-md: calc(40 * var(--rk-u)); --rk-h-lg: calc(46 * var(--rk-u));
/* высота над страницей: карточка, всплывающее, окно *∕
--rk-shadow-1: 0 1px 4px rgba(0, 0, 0, .2); --rk-shadow-2: 0 10px 28px rgba(0, 0, 0, .35); --rk-shadow-3: 0 16px 40px rgba(0, 0, 0, .5);
/* движение: отклик на курсор и появление *∕
--rk-t-fast: .15s; --rk-t-base: .25s; --rk-ease: cubic-bezier(.2, 0, 0, 1);
/* поверх картинки, в обеих темах одинаково: подложка, она же под курсором, буквы, окно над фильмом *∕
--rk-over: rgba(9, 8, 7, .8); --rk-over-hi: rgba(9, 8, 7, .95); --rk-on-over: #f3efe7; --rk-win: rgba(18, 17, 14, .95);
    }
    #uniplayer :is(.kf-btn, .ka-btn, .vx-btn, .kf-pop, .ka-pop, .vx-pop) { --kp-accent: var(--art-theme, #7ab0ff); }
    :is(.kf-pop, .ka-pop, .vx-pop, .udar-pop) {
      position: absolute; right: 12px; bottom: calc(var(--player-bottom-height, 84px) + 8px); z-index: 60; box-sizing: border-box;
      width: 300px; max-height: calc(100% - var(--player-bottom-height, 84px) - 24px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin;
      padding: var(--rk-s-12); border: 0; border-radius: var(--rk-r-md);
      background: var(--rk-win); box-shadow: var(--rk-shadow-3); backdrop-filter: blur(12px);
      color: #e6e2da; font: 13px/1.35 var(--rk-ff, system-ui, sans-serif); text-align: left; text-shadow: none;
      display: none; cursor: default; user-select: none;
    }
    :is(.kf-pop, .ka-pop, .vx-pop, .udar-pop).open { display: block; }
    /* высокое окно: содержимое в две колонки. Не хватает ширины или одна колонка спрятана: в одну *∕
    :is(.kf-pop, .ka-pop, .vx-pop, .udar-pop).rk-wide:not(:has(.rk-cols > .rk-no)) { width: 592px; }
    .rk-cols { display: flex; flex-flow: row wrap; align-items: flex-start; gap: 0 var(--rk-s-16); }
    .rk-cols > div { flex: 1 1 260px; min-width: 0; }
    #uniplayer :is(.kf-pop, .ka-pop, .vx-pop) {
      z-index: 85; zoom: var(--up-ui, 1);   /* как интерфейс плеера (на Krasview тема увеличивает его через --up-ui) *∕
      bottom: 52px; max-width: calc(100% - 24px); max-height: min(calc(100% - 72px), 640px);   /* низ там же, где у меню плеера *∕
    }
    :is(.kf-head, .ka-head, .vx-head) { display: flex; align-items: center; justify-content: space-between; gap: var(--rk-s-8); margin-bottom: 8px; font-size: var(--rk-fs-md); font-weight: var(--rk-fw-medium); }
    :is(.kf-lab, .ka-lab, .vx-lab) { display: flex; justify-content: space-between; margin-bottom: 4px; color: #b8b2a6; }
    :is(.kf-lab, .ka-lab, .vx-lab) b { color: #fff; font-weight: var(--rk-fw-medium); font-variant-numeric: tabular-nums; }
    :is(.kf-pop, .ka-pop, .vx-pop) input[type=range] { width: 100%; margin: 0; accent-color: var(--kp-accent, #2ecc71); cursor: pointer; }
    :is(.kf-off, .ka-body.ka-off, .vx-off) { opacity: .4; pointer-events: none; }

    /* выбор одного из нескольких *∕
    :is(.kf-seg, .ka-seg, .vx-seg) { display: flex; flex-wrap: wrap; gap: var(--rk-s-4); padding: 3px; border-radius: calc(var(--rk-r-xs) + 3px); background: rgba(255, 255, 255, .06); }
    :is(.kf-seg, .ka-seg, .vx-seg) button { flex: 1; padding: 5px 0; border: 0; border-radius: var(--rk-r-xs); background: transparent; color: #cbc5b9; font: inherit; cursor: pointer; }
    :is(.kf-seg, .ka-seg, .vx-seg) button:hover { background: rgba(255, 255, 255, .08); }
    :is(.kf-seg, .ka-seg, .vx-seg) button.on { background: var(--kp-accent, #2ecc71); color: var(--up-on-accent, #fff); }

    /* выключатель *∕
    :is(.kf-switch, .ka-switch, .vx-switch) { position: relative; flex: none; width: 36px; height: 20px; cursor: pointer; }
    :is(.kf-switch, .ka-switch, .vx-switch) input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
    :is(.kf-switch, .ka-switch, .vx-switch) i { position: absolute; inset: 0; border-radius: var(--rk-r-full); background: rgba(255, 255, 255, .18); transition: background var(--rk-t-fast); pointer-events: none; }
    :is(.kf-switch, .ka-switch, .vx-switch) i::after { content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform var(--rk-t-fast); }
    :is(.kf-switch, .ka-switch, .vx-switch) input:checked + i { background: var(--kp-accent, #2ecc71); }
    :is(.kf-switch, .ka-switch, .vx-switch) input:checked + i::after { background: var(--up-on-accent, #fff); transform: translateX(16px); }

    :is(.kf-note, .ka-note, .vx-note) { margin: 4px 0 6px; color: #a8a297; font-size: var(--rk-fs-xs); line-height: 1.4; }
    :is(.kf-sep, .ka-sep, .vx-sep) { height: 1px; margin: 10px 0; background: rgba(255, 255, 255, .08); }
    :is(.kf-pop, .ka-pop, .vx-pop) kbd { padding: 1px 4px; border-radius: 4px; background: rgba(255, 255, 255, .1); color: #dcd7cc; font: 12px ui-monospace, monospace; }   /* design: клавиша мельче плашки, 6 на ней уже круг *∕
    :is(.kf-foot, .ka-foot, .vx-foot) { margin-top: 10px; padding-top: 10px; border-top: 1px solid rgba(255, 255, 255, .08); color: #a8a297; font-size: var(--rk-fs-xs); font-variant-numeric: tabular-nums; }
    :is(.kf-foot, .vx-foot) { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--rk-s-8); }
    :is(.ka-foot, .vx-foot) .err { color: #ff8a80; }
    :is(.kf-reset, .ka-reset, .vx-reset) { flex: none; padding: 0; border: 0; background: none; color: #b8b2a6; font: inherit; cursor: pointer; }
    :is(.kf-reset, .ka-reset, .vx-reset):hover { color: #fff; text-decoration: underline; }

    /* короткое сообщение вверху кадра *∕
    :is(.kf-toast, .ka-toast, .vx-toast, .udar-toast) {
      position: absolute; top: 20px; left: 50%; z-index: 61; transform: translateX(-50%); padding: 7px 14px; border-radius: var(--rk-r-sm);
      background: var(--rk-over); color: #fff; font: 600 14px/1.3 var(--rk-ff, system-ui, sans-serif); pointer-events: none;
    }
    #uniplayer :is(.kf-toast, .ka-toast, .vx-toast, .udar-toast) { z-index: 90; }
.udar-btn{display:flex;align-items:center;justify-content:center;width:100%;height:100%;cursor:pointer}
.udar-btn svg{display:block}
.udar-pop.udar-pop{z-index:86;bottom:52px;max-height:min(calc(100% - 72px),560px);zoom:var(--up-ui,1)}
.udar-pop input{accent-color:var(--up-accent,#ff8a3d)}
.udar-pop label{display:flex;align-items:center;gap:var(--rk-s-8);cursor:pointer}
.udar-pop h4{margin:12px 0 4px;font-size:var(--rk-fs-xs);font-weight:var(--rk-fw-medium);letter-spacing:.04em;text-transform:uppercase;color:#8f9097}
.udar-m{padding:5px 0}.udar-m .r{display:flex;align-items:center;gap:var(--rk-s-8);margin:4px 0 0 24px;color:#b9bac0;font-size:var(--rk-fs-xs)}
.udar-m .r span{flex:0 0 96px}.udar-m .r input[type=range]{flex:1;min-width:0}.udar-m .r b{flex:0 0 34px;text-align:right;font-weight:var(--rk-fw-medium)}
.udar-m.off .r{display:none}.udar-err{color:#ff8d8d;font-size:var(--rk-fs-xs);margin:2px 0 0 24px}
.udar-foot{margin-top:10px;color:#8f9097;font-size:var(--rk-fs-xs);white-space:pre-line}
.udar-note{position:absolute;top:14px;right:16px;z-index:85;max-width:min(60%,420px);padding:4px 9px;border-radius:var(--rk-r-xs);background:rgba(18,17,14,.55);color:rgba(255,255,255,.72);font:12px/1.35 var(--rk-ff,system-ui,sans-serif);pointer-events:none}`;
  const el = (t, c, x) => { const e = document.createElement(t); if (c) e.className = c; if (x !== undefined) e.textContent = x; return e; };
  // Часть рисунков из Lucide (lucide.dev), ISC License, Copyright (c) Lucide Contributors. Permission to use, copy, modify, and/or distribute this software
  // for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
  // THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE. Остальные свои
  const rkLine = (d) => `<path d="${d}"/>`, rkFill = (d) => `<path fill="currentColor" d="${d}"/>`;
  const rkRing = (x, y, r) => `<circle cx="${x}" cy="${y}" r="${r}"/>`, rkDot = (x, y, r) => `<circle fill="currentColor" cx="${x}" cy="${y}" r="${r}"/>`;
  const rkBox = (x, y, w, h, r) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}"/>`;
  // стрелка по кругу и надпись внутри; dir: -1 назад, 1 вперёд
  const rkTurn = (dir, text) => rkLine(dir < 0 ? 'M11.5 4a8.8 8.8 0 1 1-8.3 8.8M14.6 1L11.3 4l3.3 3' : 'M12.5 4a8.8 8.8 0 1 0 8.3 8.8M9.4 1l3.3 3-3.3 3')
    + `<text x="12" y="15.7" text-anchor="middle" fill="currentColor" stroke="none" font-size="8.4" font-weight="700" font-family="system-ui,-apple-system,Segoe UI,Roboto,sans-serif">${text}</text>`;
  const RK_SPEAKER = rkFill('M11.5 4.5L7 8.5H4a1.5 1.5 0 0 0-1.5 1.5v4A1.5 1.5 0 0 0 4 15.5h3l4.5 4z');
  const RK_ICON = {
    // ---------- полоса и обложка плеера ----------
    play: '<path fill="currentColor" stroke="none" transform="translate(-.083)" d="M7 4.5v15a1 1 0 0 0 1.5.86l12.4-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/>',
    prev: rkLine('M5 5v14') + rkFill('M19.5 5.5v13L9.5 12z'),
    next: rkLine('M19 5v14') + rkFill('M4.5 5.5v13l10-6.5z'),
    // дальняя волна гаснет, когда тише половины (up-vol-low)
    vol: RK_SPEAKER + rkLine('M15.3 9a4.3 4.3 0 0 1 0 6') + '<path class="up-vol-far" d="M18.4 5.8a8.8 8.8 0 0 1 0 12.4"/>',
    volOff: RK_SPEAKER + rkLine('M16 9.5l5 5M21 9.5l-5 5'),
    full: rkLine('M14.5 3.5h6v6M20.5 3.5l-6.5 6.5M9.5 20.5h-6v-6M3.5 20.5l6.5-6.5'),
    fullOff: rkLine('M20 10h-6V4M14 10l6.5-6.5M4 14h6v6M10 14l-6.5 6.5'),
    mic: rkLine('M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3'),
    tune: rkLine('M20 7h-9M14 17H5') + rkRing(17, 17, 3) + rkRing(7, 7, 3),
    skipBack: rkTurn(-1, 15), skipFwd: rkTurn(1, 15), orig: rkTurn(-1, 'ор'),
    // ---------- меню «Улучшения» ----------
    sound: rkLine('M3 10.5v3M7.5 7v10M12 3v18M16.5 7v10M21 10.5v3'),
    picture: rkRing(12, 12, 9.5) + rkLine('M14.3 8l5.5 9.5M9.7 8h10.9M7.4 12l5.5-9.5M9.7 16L4.2 6.5M14.3 16H3.4M16.6 12l-5.5 9.5'),
    extra: rkLine('M10.5 4.5l1.8 5a2.5 2.5 0 0 0 1.5 1.5l5 1.8-5 1.8a2.5 2.5 0 0 0-1.5 1.5l-1.8 5-1.8-5a2.5 2.5 0 0 0-1.5-1.5l-5-1.8 5-1.8a2.5 2.5 0 0 0 1.5-1.5z')
      + '<path fill="currentColor" stroke="none" d="M19 1.5l1 2.5 2.5 1-2.5 1-1 2.5-1-2.5-2.5-1 2.5-1z"/>',
    fine: rkLine('M5 3v9M5 17v4M12 3v3M12 11v10M19 3v11M19 19v2') + rkDot(5, 14.5, 2.5) + rkDot(12, 8.5, 2.5) + rkDot(19, 16.5, 2.5),
    hdr: rkDot(12, 12, 4.2) + rkLine('M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8'),
    hfx: rkLine('M1.5 12h21M18 5.5l1-1M5 19.5l1-1M18 18.5l1 1M5 4.5l1 1') + rkFill('M12 4.5l1.7 5.8L17.5 12l-3.8 1.7L12 19.5l-1.7-5.8L6.5 12l3.8-1.7z'),
    smooth: rkDot(16, 12, 5.5) + rkLine('M2 12h5M4.5 7.5h5M4.5 16.5h5'),
    nets: rkDot(12, 12, 3) + rkRing(4.5, 5, 2) + rkRing(19.5, 5, 2) + rkRing(4.5, 19, 2) + rkRing(19.5, 19, 2) + rkLine('M6 6.4l3.7 3.5M18 6.4l-3.7 3.5M6 17.6l3.7-3.5M18 17.6l-3.7-3.5'),
    anime: rkLine('M2.5 4.5c5 1.6 14 1.6 19 0M5 10.5h14M7.5 6v15M16.5 6v15M12 6v4.5'),
    frame: rkBox(2.5, 4, 19, 16, 2.5) + '<path fill="currentColor" stroke="none" d="M2.5 9V6.5A2.5 2.5 0 0 1 5 4h14a2.5 2.5 0 0 1 2.5 2.5V9zM2.5 15v2.5A2.5 2.5 0 0 0 5 20h14a2.5 2.5 0 0 0 2.5-2.5V15z"/>',
    udar: rkFill('M13.5 2L4.5 13.5H11L9.5 22l10-12.5H13z'),
    skip: rkLine('M3 13.5a9 9 0 0 1 17.5-2.5M21 5.5V11h-5.5') + rkDot(12, 17, 2.5),
    away: rkBox(2.5, 4, 19, 16, 2.5) + '<path stroke-width="2.6" d="M9.7 9.3v5.4M14.3 9.3v5.4"/>',
    // ---------- общие ----------
    check: rkLine('M4.5 12.5l5 5 10-11'), left: rkLine('M15 5l-7 7 7 7'), right: rkLine('M9 5l7 7-7 7'),
    eye: rkLine('M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z') + rkDot(12, 12, 3),
  };
  const rkIcon = (name, line = 1.75, size = 24) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${line}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${RK_ICON[name]}</svg>`;
  function buildPop() {
    const pop = el('div', 'udar-pop rk-wide up-ext'), cols = el('div', 'rk-cols'), side = [el('div'), el('div')];
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart']) pop.addEventListener(ev, (e) => e.stopPropagation());
    const head = el('label'); const on = el('input'); on.type = 'checkbox'; on.checked = S.on; on.onchange = () => toggle(on.checked);
    head.append(on, el('b', '', 'Удар'), el('span', '', navigator.platform.startsWith('Mac') ? '⌥U' : 'Alt+U')); head.lastChild.style.cssText = 'margin-left:auto;color:#8f9097;font-size:var(--rk-fs-xs)'; pop.append(head);
    // data-see: «показывать в плеере», ключи те же, что у пунктов на странице настроек (tools/build-udar.py)
    const groups = [];
    let last = null, grp = null;
    const rows = (x) => x.querySelectorAll('.udar-m, .udar-m:not(.off) .r').length;
    side.forEach((x) => { x.dataset.seeBox = ''; }); cols.append(...side); pop.append(cols);
    for (const m of [...mods].filter((x) => !x.hidden).sort((a, b) => String(a.group).localeCompare(String(b.group), 'ru') || a.order - b.order)) {
      if (m.group !== last) { last = m.group; grp = el('div'); grp.dataset.seeBox = ''; grp.append(el('h4', '', m.group || 'Прочее')); groups.push(grp); }
      const box = el('div', 'udar-m' + (m.settings.on ? '' : ' off')), lb = el('label'), cb = el('input'), key = 'mod.' + m.id; box.dataset.see = key; cb.type = 'checkbox'; cb.checked = m.settings.on;
      cb.onchange = () => { m.settings.on = cb.checked; if (cb.checked) { m._ok = true; m._err = ''; } box.classList.toggle('off', !cb.checked); poke(); };
      lb.append(cb, el('span', '', m.title)); if (m.hint) lb.title = m.hint; box.append(lb);
      const row = (p) => {
        const r = el('div', 'r'); r.dataset.see = key + '.' + p.key + ' ' + key; r.append(el('span', '', p.label));
        if (p.type === 'bool') { const i = el('input'); i.type = 'checkbox'; i.checked = !!m.settings[p.key]; i.onchange = () => { m.settings[p.key] = i.checked; poke(); }; r.append(i); }
        else if (p.type === 'button') { const i = el('button', '', p.text || p.label); i.onclick = () => { try { p.run(m); } catch (e) { warn(e); } }; r.append(i); }
        else { const i = el('input'), n = el('b', '', String(m.settings[p.key])); i.type = 'range'; i.min = p.min; i.max = p.max; i.step = p.step || 1; i.value = m.settings[p.key]; i.oninput = () => { m.settings[p.key] = +i.value; n.textContent = i.value; poke(); }; r.append(i, n); }
        box.append(r);
      };
      if (!m.noStrength) row({ key: 'strength', label: 'Сила', min: 0, max: 200, step: 5 });
      m.params.forEach(row);
      if (m._err) box.append(el('div', 'udar-err', m._err));
      grp.append(box);
    }
    // группы по двум колонкам, начиная с самой длинной: каждая в ту, что короче
    for (const g of groups.sort((a, b) => rows(b) - rows(a))) side[rows(side[1]) < rows(side[0]) ? 1 : 0].append(g);
    const ft = el('div', 'udar-foot'); ft.dataset.see = 'stat'; pop.append(ft);
    if (typeof SEE !== 'undefined') SEE.watch(pop, 'fx');
    return pop;
  }
  let pokeT = 0;
  function poke() { if (st && st.video.paused && !pokeT) pokeT = requestAnimationFrame(() => { pokeT = 0; if (st && st.F) try { frame(st, performance.now() / 1000, st.video.currentTime, null); } catch (e) { /* ignore *∕ } }); }
  function unmountUi() {
    if (!ui) return;
    ui.btn.remove(); ui.pop.remove(); for (const t of ui.root.querySelectorAll('.udar-toast,.udar-note')) t.remove(); ui = null;
  }
  function mountUi(h) {
    if (ui && ui.root === h.root && ui.btn.isConnected) { return; }
    unmountUi();
    if (!document.querySelector('style[data-udar]')) { const s = el('style'); s.dataset.udar = '1'; s.textContent = CSS; (document.head || document.documentElement).append(s); }
    const btn = el('div', 'udar-btn up-btn'); btn.innerHTML = rkIcon('udar'); btn.setAttribute('aria-label', 'Удар'); btn.title = `Удар (${navigator.platform.startsWith('Mac') ? '⌥' : 'Alt+'}U вкл/выкл)`;
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick']) btn.addEventListener(ev, (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => { e.stopPropagation(); openPop(!ui.pop.classList.contains('open')); });
    if (!h.up.addButton) return;
    h.up.addButton({ name: 'a-udar', index: 14, html: btn, toggle: flip });
    if (!btn.isConnected) return;
    ui = { root: h.root, btn, pop: buildPop() }; h.root.appendChild(ui.pop); syncUi();
  }
  function openPop(o) { if (!ui) return; if (o) { const p = buildPop(); ui.pop.replaceWith(p); ui.pop = p; } ui.pop.classList.toggle('open', o); foot(); }
  function foot() {
    if (!ui || !ui.pop.classList.contains('open')) return;
    const f = ui.pop.querySelector('.udar-foot'), q = A.stats, L = [];
    if (gpuErr) L.push('Не работает: ' + gpuErr);
    else if (!S.on) L.push('Выключено');
    else if (st && st.r) L.push(`Холст ${st.canvas.width}×${st.canvas.height}, качество ${['низкое', 'среднее', 'полное'][st.q]}${st.hdr ? ', HDR' : ''}, задержка GPU ${st.lat.toFixed(1)} мс`, st.drew ? 'Рисует' : 'Сейчас нечего рисовать');
    for (const m of mods) if (m.status && m._ready && m.settings.on) { const t = guard(m, () => m.status()); if (t) L.push(t); }
    if (lastErr) L.push('Ошибка: ' + lastErr);
    f.textContent = L.join('\n');
  }
  function syncUi() { if (ui) { ui.btn.classList.toggle('on', S.on && !gpuErr); const c = ui.pop.querySelector('input'); if (c) c.checked = S.on; foot(); } }
  function toast(t) {
    const r = ui ? ui.root : host() && host().root; if (!r) return;
    let e = r.querySelector('.udar-toast'); if (!e) { e = el('div', 'udar-toast'); r.append(e); } e.textContent = t; clearTimeout(toast.t); toast.t = setTimeout(() => e.remove(), 1200);
  }
  // тихая строка в углу плеера (загрузка модели). ms: убрать через столько, без него висит до следующей
  function note(t, ms) {
    clearTimeout(note.t); if (!ui || !S.on) return;
    let e = ui.root.querySelector('.udar-note'); if (!e) { e = el('div', 'udar-note'); ui.root.append(e); } if (e.textContent !== t) e.textContent = t;
    if (ms) note.t = setTimeout(() => e.remove(), ms);
  }
  function toggle(on) { S.on = on; save(); host()?.up.quality?.fresh?.(); /* нагрузка другая: Плеер может снова пробовать 4K *∕ if (!on && ui) { const n = ui.root.querySelector('.udar-note'); if (n) n.remove(); } if (!on) rest(); else { gpuErr = ''; tick(); } syncUi(); toast(on ? 'Удар: вкл' : 'Удар: выкл'); }

  const flip = () => toggle(!S.on);   // ⌥U и выключатель в «Улучшениях»
  function host() { try { const u = UW.__uniplayer; return u && u.claimed && u.video && u.root ? { up: u, root: u.root, video: u.video } : null; } catch (e) { return null; } }
  function tick() {
    const h = host();
    if (!h) { if (st && !st.video.isConnected) stop(); return; }
    mountUi(h);
    if (st && (st.video !== h.video || !st.video.isConnected)) stop();
    if (S.on && !st && !gpuErr && h.video.requestVideoFrameCallback) begin(h);
  }
  // life: слушатели и таймеры допа (src/player/addon.js): выключили доп в настройках, они сняты; без него (стенд) обычные
  const PLAIN = { live: true, listen: (t, ev, f, o) => t.addEventListener(ev, f, o), setInterval: (f, ms) => setInterval(f, ms), hook() { /* стенд не выключают *∕ } };
  function start(life = PLAIN) {
    if (UW.__udar) return; UW.__udar = API;
    // строка «вкл» в углу плеера и журнал просадок
    try { UW.__uniplayer.journal.probe('удар', () => ({ вкл: S.on && !gpuErr, задержка: st ? st.lat : 0 })); } catch (e) { /* стенд или старый Плеер без журнала *∕ }
    life.listen(window, 'keydown', (e) => {
      const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) && t.type !== 'range' && t.type !== 'checkbox')) return;
      if (e.code === 'Escape' && ui && ui.pop.classList.contains('open')) { openPop(false); return; }
      if (e.code !== 'KeyU' || !e.altKey || e.metaKey || e.ctrlKey || e.shiftKey || e.repeat || !host()) return;
      e.preventDefault(); e.stopImmediatePropagation(); flip();
    }, true);
    life.listen(document, 'pointerdown', (e) => { if (ui && ui.pop.classList.contains('open') && !ui.pop.contains(e.target) && !ui.btn.contains(e.target)) openPop(false); }, true);
    life.listen(window, 'uniplayer:ready', tick); life.listen(window, 'uniplayer:source', () => { if (st) { st.reset = true; st.q = 2; } });
    life.setInterval(() => { tick(); foot(); }, 1000);
    // на паузе кадров нет: «Картинку» включили или выключили, под нами другое изображение, перерисовываем сами
    life.setInterval(() => { const s = st; if (!s || !s.F || !s.video.paused || !s.r) return; s.now = performance.now() / 1000; const v = vxUnder(s); if (s.vxDrawn !== undefined && v !== s.vxDrawn) settle(s); }, 250);
    life.hook({ off() { rest(); unmountUi(); }, on: () => { gpuErr = ''; tick(); } });
    tick();
  }

  const API = {
    register, A, shared, LAYERS, start, toggle, note,
    // со страницы настроек: значение уже сохранено, только применить
    applyOn(v) { if (S.on !== v) toggle(v); }, applyMod(id, v) { (S.mods[id] || (S.mods[id] = {})).on = v; if (ui) ui.stale = true; foot(); }, applyParam(id, k, v) { (S.mods[id] || (S.mods[id] = {}))[k] = v; if (ui) ui.stale = true; poke(); },
    target: (name) => ({ format: LAYERS[name].format, blend: LAYERS[name].blend }),
    wgsl: { common: W_COMMON, vs: W_VS }, blend: { ADD, OVER, MUL },
    get state() { return st; }, get gpu() { return gpu; }, mods, prof,
    // стенд: один кадр руками
    async step(now, mediaTime) { if (!st || !st.F) return false; if (st.pend) await st.pend; frame(st, now, mediaTime, null); if (A.wait) { await A.wait; A.wait = null; st.reset = true; frame(st, now, mediaTime, null); } return st.drew; },
    // стенд: чистая цена кадра. n кадров подряд без пауз, мс GPU+CPU на кадр (часы GPU разогнаны, проходы не перекрываются с ожиданием)
    async bench(n = 90) { const s = st; await gpu.device.queue.onSubmittedWorkDone(); const t0 = performance.now(); let cpu = 0; for (let i = 0; i < n; i++) { const c = performance.now(); frame(s, 200 + i / 24, s.mt + 1 / 24, null); cpu += performance.now() - c; if (i % 6 === 5) await gpu.device.queue.onSubmittedWorkDone(); } await gpu.device.queue.onSubmittedWorkDone(); return { ms: +((performance.now() - t0) / n).toFixed(2), cpu: +(cpu / n).toFixed(2) }; },
  };
  return API;
})();

// ---------------------------------------------------------------------- модуль: light
try { (function () {
/*
 * «Удар»: глубина и свет.
 * 1) Глубина: Depth Anything V2 Small (Apache-2.0, веса с официальной страницы huggingface.co/depth-anything/Depth-Anything-V2-Small-hf), своя реализация на WGSL.
 *    Сеть режется на мелкие порции и считается фоном по порции на кадр; между запусками глубина едет вместе с картинкой по потоку.
 *∕

// ====================================================================== сеть
const HF = 'https://huggingface.co/depth-anything/Depth-Anything-V2-Small-hf/resolve/main/model.safetensors';
const DB = 'udar-ml', DB_KEY = 'da2s-f16-v1';
const net = { state: 'нет', pct: 0, err: '', w: null, job: null };   // w: { имя: { s: форма, d: Uint16Array } }, пока «Удар» включён; job: текущая загрузка (AbortController)

const F32 = new Float32Array(1), I32 = new Int32Array(F32.buffer);
function toHalf(v) {
  F32[0] = v; const x = I32[0], s = (x >> 16) & 0x8000; let e = ((x >> 23) & 255) - 112, m = x & 0x7fffff;
  if (e <= 0) { if (e < -10) return s; m |= 0x800000; const sh = 14 - e; return s | ((m + (1 << (sh - 1))) >> sh); }
  if (e >= 31) return s | 0x7bff;
  const h = s | (e << 10) | (m >> 13); return (m & 0x1000) ? h + 1 : h;
}
const fromHalf = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e ? s * 2 ** (e - 15) * (1 + m / 1024) : s * 2 ** -14 * (m / 1024); };

function idb() { return new Promise((ok, no) => { const r = indexedDB.open(DB, 1); r.onupgradeneeded = () => r.result.createObjectStore('w'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
async function dbGet(k) { const d = await idb(); try { return await new Promise((ok, no) => { const q = d.transaction('w').objectStore('w').get(k); q.onsuccess = () => ok(q.result); q.onerror = () => no(q.error); }); } finally { d.close(); } }
async function dbPut(k, v) { const d = await idb(); try { await new Promise((ok, no) => { const t = d.transaction('w', 'readwrite'); t.objectStore('w').put(v, k); t.oncomplete = ok; t.onerror = () => no(t.error); }); } finally { d.close(); } }

// строка в плеере, только пока веса качаются в первый раз: из хранилища страницы они читаются молча
let sayT = 0;
function say() { const t = performance.now(); if (t - sayT < 400) return; sayT = t; UDAR.note(`Удар: скачиваю модель глубины, ${net.pct} % из 99 МБ (один раз)`); }
const why = (e) => (/^HTTP/.test(e.message) ? 'сервер ответил ' + e.message.slice(5) : e.name === 'TypeError' ? 'нет связи с huggingface.co' : e.message || String(e));
async function download(signal) {
  say();
  const url = window.__UDAR_TEST__ ? '/depth-dl/model.safetensors' : HF;
  // обычный fetch: Hugging Face и его CDN разрешают чтение с любого сайта, поэтому GM_xmlhttpRequest (запросы мимо защиты браузера) скрипту не нужен
  const r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const len = +r.headers.get('content-length'), all = len || 99173660, rd = r.body.getReader(), parts = []; let n = 0;
  for (;;) { const { done, value } = await rd.read(); if (done) break; parts.push(value); n += value.length; net.pct = Math.min(100, Math.round(n / all * 100)); say(); }
  if (n < len) throw new Error('загрузка оборвалась');
  return new Uint8Array(await new Blob(parts).arrayBuffer());
}
// safetensors f32 → { имя: { s: форма, d: Uint16Array } }; порциями, чтобы не подвесить страницу
async function convert(u8) {
  const hl = Number(new DataView(u8.buffer, u8.byteOffset).getBigUint64(0, true)), h = JSON.parse(new TextDecoder().decode(u8.subarray(8, 8 + hl)));
  const o = {}; let t = performance.now();
  for (const k in h) {
    if (k === '__metadata__' || k.includes('mask_token')) continue;
    const [a, b] = h[k].data_offsets, f = new Float32Array(u8.slice(8 + hl + a, 8 + hl + b).buffer), d = new Uint16Array(f.length);
    for (let i = 0; i < f.length; i++) { d[i] = toHalf(f[i]); if ((i & 65535) === 65535 && performance.now() - t > 6) { await new Promise((r) => setTimeout(r, 4)); t = performance.now(); } }
    o[k] = { s: h[k].shape, d };
  }
  return o;
}
async function loadWeights() {
  if (net.state === 'грузится' || net.w || net.state === 'готово') return;
  const job = net.job = new AbortController(), off = () => job.signal.aborted;
  net.state = 'грузится'; net.err = ''; let first = false, kept = true;
  try {
    let w = null; try { w = await dbGet(DB_KEY); } catch (e) { /* хранилище недоступно: каждый раз заново *∕ }
    if (off()) return;
    if (!w) { first = true; const raw = await download(job.signal); net.pct = 100; w = await convert(raw); try { await dbPut(DB_KEY, w); } catch (e) { kept = false; console.warn('[Удар] веса не сохранились:', e.message); } }
    if (off()) return;   // выключили, пока сохраняли: скачанное не пропало
    net.w = w; net.state = 'готово';
    if (first) UDAR.note(kept ? 'Удар: модель глубины готова' : 'Удар: модель глубины готова, но браузер её не сохранил: в следующий раз скачается снова', kept ? 3000 : 7000);
  } catch (e) { if (off()) return; net.state = 'ошибка'; net.err = why(e); if (first) UDAR.note(`Удар: модель глубины не скачалась (${net.err}). Свет пока упрощённый, следующая попытка после перезагрузки страницы`, 9000); }
}

// «Удар» выключили: загрузку прервать, 50 МБ весов из памяти убрать
function dropWeights() { if (net.job) net.job.abort(); net.job = null; net.w = null; net.state = 'нет'; net.pct = 0; net.err = ''; }

// ---------- операции. Тензор = буфер vec4, порядок [место][каналы/4]. Матрицы весов: mat4x4 (столбец = вход), индекс [выход/4][окно][вход/4]
function hdr(f16) { return (f16 ? 'enable f16;\nalias H = f16; alias V = vec4<f16>; alias M = mat4x4<f16>;\n' : 'alias H = f32; alias V = vec4f; alias M = mat4x4f;\n'); }
const OPS = {
  // Y = act(X)·W + b, по желанию R + s·Y. N мест, I и O в четвёрках
  mat: (c) => `
const N = ${c.N}u; const I = ${c.I}u; const O = ${c.O}u;
@group(0) @binding(0) var<storage, read> x: array<V>;
@group(0) @binding(1) var<storage, read> w: array<M>;
@group(0) @binding(2) var<storage, read> b: array<V>;
@group(0) @binding(3) var<storage, read_write> y: array<V>;
${c.res ? '@group(0) @binding(4) var<storage, read> s: array<V>;\n' : ''}
@compute @workgroup_size(8, 4) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let o = g.x; let n = g.y * 4u; if (o >= O || n >= N) { return; }
  var a0 = V(0); var a1 = V(0); var a2 = V(0); var a3 = V(0);
  for (var i = 0u; i < I; i++) {
    let m = w[o * I + i];
    a0 += m * x[${c.xo || 0}u + n * I + i]; a1 += m * x[${c.xo || 0}u + (n + 1u) * I + i]; a2 += m * x[${c.xo || 0}u + (n + 2u) * I + i]; a3 += m * x[${c.xo || 0}u + (n + 3u) * I + i];
  }
  let bb = b[o];
  ${['a0', 'a1', 'a2', 'a3'].map((a, i) => { const at = `(n + ${i}u) * O + o`; const e = c.act === 'gelu' ? `gelu(${a} + bb)` : `${a} + bb`; return `if (n + ${i}u < N) { ${c.res ? `y[${at}] += s[o] * (${e});` : `y[${at}] = ${e};`} }`; }).join('\n  ')}
}
fn gelu(v: V) -> V {   // точный GELU через erf (Абрамовиц и Стиган 7.1.26)
  let q = vec4f(v); let z = abs(q) * 0.70710678; let t = 1.0 / (1.0 + 0.3275911 * z);
  let e = 1.0 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * exp(-z * z);
  return V(q * 0.5 * (1.0 + sign(q) * e));
}`,
  norm: (c) => `
const N = ${c.N}u; const I = ${c.I}u;
@group(0) @binding(0) var<storage, read> x: array<V>;
@group(0) @binding(1) var<storage, read> g: array<V>;
@group(0) @binding(2) var<storage, read> b: array<V>;
@group(0) @binding(3) var<storage, read_write> y: array<V>;
@compute @workgroup_size(16) fn cs(@builtin(global_invocation_id) gi: vec3u) {
  let n = gi.x; if (n >= N) { return; }
  var s = vec4f(0.0); for (var i = 0u; i < I; i++) { s += vec4f(x[n * I + i]); }
  let m = dot(s, vec4f(1.0)) / f32(I * 4u);
  var v = vec4f(0.0); for (var i = 0u; i < I; i++) { let d = vec4f(x[n * I + i]) - m; v += d * d; }
  let k = 1.0 / sqrt(dot(v, vec4f(1.0)) / f32(I * 4u) + 1e-6);
  for (var i = 0u; i < I; i++) { y[n * I + i] = V((vec4f(x[n * I + i]) - m) * k * vec4f(g[i]) + vec4f(b[i])); }
}`,
  // внимание: 6 голов по 64. x: [место][q 96 | k 96 | v 96]. Рабочая группа = одна строка одной головы
  att: (c) => `
const N = ${c.N}u;
@group(0) @binding(0) var<storage, read> x: array<V>;
@group(0) @binding(1) var<storage, read_write> y: array<V>;
var<workgroup> a: array<f32, ${Math.ceil(c.N / 16) * 16}>;
var<workgroup> r: array<vec2f, 16>;
@compute @workgroup_size(16) fn cs(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) t: u32) {
  let n = wg.x; let h = wg.y * 16u;
  var q: array<V, 16>; for (var i = 0u; i < 16u; i++) { q[i] = x[n * 288u + h + i]; }
  var mx = -1e9;
  for (var j = t; j < N; j += 16u) { var s = 0.0; let o = j * 288u + 96u + h; for (var i = 0u; i < 16u; i++) { s += f32(dot(q[i], x[o + i])); } s *= 0.125; a[j] = s; mx = max(mx, s); }
  r[t] = vec2f(mx, 0.0);
  workgroupBarrier();
  mx = r[0].x; for (var i = 1u; i < 16u; i++) { mx = max(mx, r[i].x); }
  workgroupBarrier();
  var z = 0.0; for (var j = t; j < N; j += 16u) { let e = exp(a[j] - mx); a[j] = e; z += e; }
  r[t].y = z;
  workgroupBarrier();
  z = 0.0; for (var i = 0u; i < 16u; i++) { z += r[i].y; }
  var o = vec4f(0.0); for (var j = 0u; j < N; j++) { o += a[j] * vec4f(x[j * 288u + 192u + h + t]); }
  y[n * 96u + h + t] = V(o / z);
}`,
  // свёртка 3×3 (или k=1), шаг S, relu на входе/выходе, по желанию + R
  conv: (c) => `
const W = ${c.W}; const HH = ${c.H}; const I = ${c.I}u; const O = ${c.O}u; const OW = ${c.OW || c.W}; const OH = ${c.OH || c.H};
@group(0) @binding(0) var<storage, read> x: array<V>;
@group(0) @binding(1) var<storage, read> w: array<M>;
${c.bias ? '@group(0) @binding(2) var<storage, read> b: array<V>;' : ''}
@group(0) @binding(3) var<storage, read_write> y: array<V>;
${c.res ? '@group(0) @binding(4) var<storage, read> r: array<V>;' : ''}
${c.res2 ? '@group(0) @binding(5) var<storage, read> r2: array<V>;' : ''}
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let p = vec2i(g.xy); let o = g.z; if (p.x >= OW || p.y >= OH) { return; }
  var a = V(0);
  for (var ky = 0; ky < ${c.k}; ky++) { for (var kx = 0; kx < ${c.k}; kx++) {
    let q = p * ${c.S || 1} + vec2i(kx, ky) - vec2i(${c.k >> 1});
    if (q.x < 0 || q.y < 0 || q.x >= W || q.y >= HH) { continue; }
    let e = u32(q.y * W + q.x) * I${c.xo ? ` + ${c.xo}u` : ''}; let k = (o * ${c.k * c.k}u + u32(ky * ${c.k} + kx)) * I;
    for (var i = 0u; i < I; i++) { a += w[k + i] * ${c.actIn ? 'max(x[e + i], V(0))' : 'x[e + i]'}; }
  } }
  let at = u32(p.y * OW + p.x) * O + o;
  ${c.bias ? 'a += b[o];' : ''}
  ${c.actOut ? 'a = max(a, V(0));' : ''}
  y[at] = a${c.res ? ' + r[at]' : ''}${c.res2 ? ' + r2[at]' : ''};
}`,
  // транспонированная свёртка с ядром, равным шагу S: каждая точка входа даёт блок S×S
  up: (c) => `
const W = ${c.W}u; const I = ${c.I}u; const O = ${c.O}u; const S = ${c.S}u;
@group(0) @binding(0) var<storage, read> x: array<V>;
@group(0) @binding(1) var<storage, read> w: array<M>;
@group(0) @binding(2) var<storage, read> b: array<V>;
@group(0) @binding(3) var<storage, read_write> y: array<V>;
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= W * S || g.y >= ${c.H}u * S) { return; }
  let e = ((g.y / S) * W + g.x / S) * I; let k = (g.z * S * S + (g.y % S) * S + g.x % S) * I;
  var a = b[g.z]; for (var i = 0u; i < I; i++) { a += w[k + i] * x[e + i]; }
  y[(g.y * W * S + g.x) * O + g.z] = a;
}`,
  // билинейное растяжение, align_corners
  lerp: (c) => `
@group(0) @binding(0) var<storage, read> x: array<V>;
@group(0) @binding(1) var<storage, read_write> y: array<V>;
fn X(px: vec2i, c: u32) -> V { return x[u32(px.y * ${c.W} + px.x) * ${c.O}u + c]; }
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  if (g.x >= ${c.OW}u || g.y >= ${c.OH}u) { return; }
  let p = vec2f(g.xy) * vec2f(${((c.W - 1) / (c.OW - 1)).toFixed(7)}, ${((c.H - 1) / (c.OH - 1)).toFixed(7)});
  let i = min(vec2i(floor(p)), vec2i(${c.W - 2}, ${c.H - 2})); let f = V(vec4f(p.x - f32(i.x))); let h = V(vec4f(p.y - f32(i.y)));
  y[(g.y * ${c.OW}u + g.x) * ${c.O}u + g.z] = mix(mix(X(i, g.z), X(i + vec2i(1, 0), g.z), f), mix(X(i + vec2i(0, 1), g.z), X(i + vec2i(1, 1), g.z), f), h);
}`,
};

function bicubicPos(w, ph, pw) {      // как torch interpolate(bicubic, align_corners=False), a = -0.75
  const src = w.d, g = 37, A = -0.75, out = new Float32Array(ph * pw * 384);
  const k = (t) => { t = Math.abs(t); return t <= 1 ? (A + 2) * t ** 3 - (A + 3) * t * t + 1 : t < 2 ? A * t ** 3 - 5 * A * t * t + 8 * A * t - 4 * A : 0; };
  const F = new Float32Array(src.length); for (let i = 0; i < src.length; i++) F[i] = fromHalf(src[i]);
  for (let y = 0; y < ph; y++) for (let x = 0; x < pw; x++) {
    const sy = (y + 0.5) * g / ph - 0.5, sx = (x + 0.5) * g / pw - 0.5, y0 = Math.floor(sy), x0 = Math.floor(sx), o = (y * pw + x) * 384;
    for (let j = -1; j < 3; j++) for (let i = -1; i < 3; i++) {
      const c = k(sy - y0 - j) * k(sx - x0 - i); if (!c) continue;
      const s = 384 + (Math.min(g - 1, Math.max(0, y0 + j)) * g + Math.min(g - 1, Math.max(0, x0 + i))) * 384;
      for (let q = 0; q < 384; q++) out[o + q] += c * F[s + q];
    }
  }
  return { cls: F.subarray(0, 384), out };
}

// собрать сеть под размер сетки ph×pw; возвращает { steps: [fn(enc)], inTex → out }
// Раскладка весов и сборка шейдеров идут порциями по ~3 мс (jobs): разом это 0,3 с, и видео замирало. Пока ready = false, глубина берётся грубая или от прежней сетки
function buildNet(g, W, pw, ph) {
  const jobs = [];
  const dev = g.device, f16 = dev.features.has('shader-f16'), head = hdr(f16), bpe = f16 ? 2 : 4;
  const ST = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC, bufs = [];
  const mk = (n4, label) => { const b = g.buf(n4 * 4 * bpe, ST, label); bufs.push(b); return b; };
  const put = (n4, d) => { const b = mk(n4); dev.queue.writeBuffer(b, 0, f16 ? d : Float32Array.from(d, fromHalf)); return b; };
  const pad = (d, n) => { const o = new Uint16Array(n); o.set(d); return o; };
  // веса [O][I][k] → mat4x4 [O/4][k][I/4], столбец = вход
  const mats = (d, O, I, K = 1, tr = false) => {
    const o4 = Math.ceil(O / 4), i4 = Math.ceil(I / 4), n16 = o4 * i4 * K * 16;
    const buf = mk(n16 / 4);
    jobs.push(function* () {
      const o = new Uint16Array(n16);
      for (let a = 0; a < O; a++) { for (let b = 0; b < I; b++) for (let k = 0; k < K; k++) o[(((a >> 2) * K + k) * i4 + (b >> 2)) * 16 + (b & 3) * 4 + (a & 3)] = d[(tr ? b * O + a : a * I + b) * K + k]; yield; }
      dev.queue.writeBuffer(buf, 0, f16 ? o : Float32Array.from(o, fromHalf));
    });
    return buf;
  };
  const vec = (n) => put(Math.ceil(W[n].d.length / 4), pad(W[n].d, Math.ceil(W[n].d.length / 4) * 4));
  const pipes = new Map(), steps = [];
  const op = (name, cfg, list, groups) => {
    const code = head + OPS[name](cfg); let p = pipes.get(code);
    if (!p) { p = { pipe: null, label: name }; pipes.set(code, p); jobs.push(async () => { p.pipe = await dev.createComputePipelineAsync({ label: name, layout: 'auto', compute: { module: dev.createShaderModule({ code, label: name }), entryPoint: 'cs' } }); }); }
    let bg = null; jobs.push(function* () { bg = g.bind(p, list); });
    steps.push({ cost: cfg.cost || 1, run: (cp) => { cp.setPipeline(p.pipe); cp.setBindGroup(0, bg); cp.dispatchWorkgroups(...groups); } });
  };
  const N = ph * pw + 1, NP = ph * pw, c8 = (v) => Math.ceil(v / 8), n4 = Math.ceil(N / 4);
  const T = mk(N * 96, 'токены'), Tn = mk(N * 96), Q = mk(N * 288), At = mk(N * 96), Mh = mk(N * 384);
  // вход: картинка → окна 14×14 → 384
  const px = mk(NP * 147, 'окна'), pe = mk(NP * 96);
  const inP = { label: 'вход', pipe: null }; jobs.push(async () => { inP.pipe = await dev.createComputePipelineAsync({ label: 'вход', layout: 'auto', compute: { entryPoint: 'cs', module: dev.createShaderModule({ code: head + `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> y: array<V>;
@group(0) @binding(3) var<uniform> cont: vec4f;
fn enc(c: vec3f) -> vec3f { let a = clamp(c, vec3f(0.0), vec3f(1.0)); return select(1.055 * pow(a, vec3f(1.0 / 2.4)) - 0.055, a * 12.92, a <= vec3f(0.0031308)); }
fn at(cell: vec2u, i: u32) -> f32 {   // порядок весов: канал, y, x
  let c = i / 196u; let q = i % 196u; let p = vec2f(cell * 14u + vec2u(q % 14u, q / 14u)) + 0.5;
  let v = enc(textureSampleLevel(tex, samp, cont.xy + cont.zw * p / vec2f(${pw * 14}.0, ${ph * 14}.0), 0.0).rgb);
  return ((v - vec3f(0.485, 0.456, 0.406)) / vec3f(0.229, 0.224, 0.225))[c];
}
@compute @workgroup_size(16) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let n = g.y; let i = g.x * 4u; if (g.x >= 147u) { return; } let cell = vec2u(n % ${pw}u, n / ${pw}u);
  y[n * 147u + g.x] = V(vec4f(at(cell, i), at(cell, i + 1u), at(cell, i + 2u), at(cell, i + 3u)));
}` }) } }); });
  const pj = 'backbone.embeddings.patch_embeddings.projection.';
  op('mat', { N: NP, I: 147, O: 96 }, [px, mats(W[pj + 'weight'].d, 384, 588), vec(pj + 'bias'), pe], [12, Math.ceil(NP / 4 / 4)]);
  const posG = mk(N * 96);
  jobs.push(function* () {
    const pos = bicubicPos(W['backbone.embeddings.position_embeddings'], ph, pw), cls = W['backbone.embeddings.cls_token'].d, posB = new Uint16Array(N * 384); yield;
    for (let i = 0; i < 384; i++) posB[i] = toHalf(fromHalf(cls[i]) + pos.cls[i]); for (let i = 0; i < NP * 384; i++) { posB[384 + i] = toHalf(pos.out[i]); if (!(i & 16383)) yield; }
    dev.queue.writeBuffer(posG, 0, f16 ? posB : Float32Array.from(posB, fromHalf));
  });
  const addP = `@group(0) @binding(0) var<storage, read> x: array<V>;\n@group(0) @binding(1) var<storage, read> p: array<V>;\n@group(0) @binding(2) var<storage, read_write> y: array<V>;
@compute @workgroup_size(64) fn cs(@builtin(global_invocation_id) g: vec3u) { let i = g.y * 96u + g.x; if (g.x >= 96u || g.y >= ${N}u) { return; } if (g.y == 0u) { y[i] = p[i]; } else { y[i] = x[i - 96u] + p[i]; } }`;
  OPS.addp = () => addP; op('addp', {}, [pe, posG, T], [2, N]);
  const outs = [];
  for (let l = 0; l < 12; l++) {
    const L = 'backbone.encoder.layer.' + l + '.', a = L + 'attention.attention.';
    op('norm', { N, I: 96 }, [T, vec(L + 'norm1.weight'), vec(L + 'norm1.bias'), Tn], [Math.ceil(N / 16)]);
    const qw = new Uint16Array(1152 * 384), qb = new Uint16Array(1152); jobs.push(function* () { ['query', 'key', 'value'].forEach((n, i) => { qw.set(W[a + n + '.weight'].d, i * 384 * 384); qb.set(W[a + n + '.bias'].d, i * 384); }); dev.queue.writeBuffer(qbB, 0, f16 ? qb : Float32Array.from(qb, fromHalf)); }); const qbB = mk(288);
    op('mat', { N, I: 96, O: 288, cost: 3 }, [Tn, mats(qw, 1152, 384), qbB, Q], [36, Math.ceil(n4 / 4)]);
    op('att', { N, cost: 3 }, [Q, At], [N, 6]);
    op('mat', { N, I: 96, O: 96, res: 1 }, [At, mats(W[L + 'attention.output.dense.weight'].d, 384, 384), vec(L + 'attention.output.dense.bias'), T, vec(L + 'layer_scale1.lambda1')], [12, Math.ceil(n4 / 4)]);
    op('norm', { N, I: 96 }, [T, vec(L + 'norm2.weight'), vec(L + 'norm2.bias'), Tn], [Math.ceil(N / 16)]);
    op('mat', { N, I: 96, O: 384, act: 'gelu', cost: 4 }, [Tn, mats(W[L + 'mlp.fc1.weight'].d, 1536, 384), vec(L + 'mlp.fc1.bias'), Mh], [48, Math.ceil(n4 / 4)]);
    op('mat', { N, I: 384, O: 96, res: 1, cost: 4 }, [Mh, mats(W[L + 'mlp.fc2.weight'].d, 384, 1536), vec(L + 'mlp.fc2.bias'), T, vec(L + 'layer_scale2.lambda1')], [12, Math.ceil(n4 / 4)]);
    if (l % 3 === 2) { const o = mk(N * 96); op('norm', { N, I: 96 }, [T, vec('backbone.layernorm.weight'), vec('backbone.layernorm.bias'), o], [Math.ceil(N / 16)]); outs.push(o); }
  }
  // пирамида признаков
  const ch = [48, 96, 192, 384], sz = [[pw * 4, ph * 4], [pw * 2, ph * 2], [pw, ph], [Math.ceil(pw / 2), Math.ceil(ph / 2)]], feat = [];
  for (let i = 0; i < 4; i++) {
    const r = `neck.reassemble_stage.layers.${i}.`, c4 = ch[i] / 4, a = mk(NP * c4); let o = a;
    op('mat', { N: NP, I: 96, O: c4, xo: 96 }, [outs[i], mats(W[r + 'projection.weight'].d, ch[i], 384), vec(r + 'projection.bias'), a], [Math.ceil(c4 / 8), Math.ceil(NP / 16)]);
    if (i < 2) { const S = [4, 2][i]; o = mk(NP * S * S * c4); op('up', { W: pw, H: ph, I: c4, O: c4, S, cost: 2 }, [a, mats(W[r + 'resize.weight'].d, ch[i], ch[i], S * S, true), vec(r + 'resize.bias'), o], [c8(pw * S), c8(ph * S), c4]); }
    if (i === 3) { o = mk(sz[3][0] * sz[3][1] * c4); op('conv', { W: pw, H: ph, OW: sz[3][0], OH: sz[3][1], I: c4, O: c4, k: 3, S: 2, bias: 1, cost: 2 }, { 0: a, 1: mats(W[r + 'resize.weight'].d, 384, 384, 9), 2: vec(r + 'resize.bias'), 3: o }, [c8(sz[3][0]), c8(sz[3][1]), c4]); }
    const f = mk(sz[i][0] * sz[i][1] * 16); op('conv', { W: sz[i][0], H: sz[i][1], I: c4, O: 16, k: 3, cost: i ? 1 : 3 }, { 0: o, 1: mats(W[`neck.convs.${i}.weight`].d, 64, ch[i], 9), 3: f }, [c8(sz[i][0]), c8(sz[i][1]), 16]); feat.push(f);
  }
  let cur = null;
  for (let i = 0; i < 4; i++) {
    const s = 3 - i, [w, h] = sz[s], r = `neck.fusion_stage.layers.${i}.`, gr = [c8(w), c8(h), 16], n = w * h * 16, cost = [1, 1, 2, 5][i];
    const cv = (x, name, y, res, res2) => op('conv', { W: w, H: h, I: 16, O: 16, k: 3, bias: 1, actIn: 1, res: !!res, res2: !!res2, cost }, { 0: x, 1: mats(W[r + name + '.weight'].d, 64, 64, 9), 2: vec(r + name + '.bias'), 3: y, ...(res ? { 4: res } : {}), ...(res2 ? { 5: res2 } : {}) }, gr);
    let z = feat[s];
    if (cur) { const a = mk(n), b = mk(n); cv(z, 'residual_layer1.convolution1', a); cv(a, 'residual_layer1.convolution2', b, z, cur); z = b; }
    const a = mk(n), b = mk(n); cv(z, 'residual_layer2.convolution1', a); cv(a, 'residual_layer2.convolution2', b, z);
    const [ow, oh] = i < 3 ? sz[s - 1] : [w * 2, h * 2], up = mk(ow * oh * 16); cur = mk(ow * oh * 16);
    op('lerp', { W: w, H: h, OW: ow, OH: oh, O: 16, cost: i > 2 ? 2 : 1 }, [b, up], [c8(ow), c8(oh), 16]);
    op('mat', { N: ow * oh, I: 16, O: 16, cost: i > 2 ? 3 : 1 }, [up, mats(W[r + 'projection.weight'].d, 64, 64), vec(r + 'projection.bias'), cur], [2, Math.ceil(ow * oh / 16)]);
  }
  const ow = pw * 8, oh = ph * 8, h1 = mk(ow * oh * 8), h2 = mk(ow * oh * 8), h3 = mk(ow * oh);
  op('conv', { W: ow, H: oh, I: 16, O: 8, k: 3, bias: 1, cost: 5 }, { 0: cur, 1: mats(W['head.conv1.weight'].d, 32, 64, 9), 2: vec('head.conv1.bias'), 3: h1 }, [c8(ow), c8(oh), 8]);
  op('conv', { W: ow, H: oh, I: 8, O: 8, k: 3, bias: 1, actOut: 1, cost: 3 }, { 0: h1, 1: mats(W['head.conv2.weight'].d, 32, 32, 9), 2: vec('head.conv2.bias'), 3: h2 }, [c8(ow), c8(oh), 8]);
  op('conv', { W: ow, H: oh, I: 8, O: 1, k: 1, bias: 1, actOut: 1 }, { 0: h2, 1: mats(W['head.conv3.weight'].d, 1, 32), 2: vec('head.conv3.bias'), 3: h3 }, [c8(ow), c8(oh), 1]);
  const tex = g.tex(ow, oh, 'rgba16float', 'глубина сети');
  let fin = null; jobs.push(async () => { fin = await g.passAsync('глубина-в-текстуру', `@group(0) @binding(0) var<storage, read> x: array<vec4<${f16 ? 'f16' : 'f32'}>>;\n@fragment fn fs(v: VO) -> @location(0) vec4f { let p = vec2u(v.pos.xy); return vec4f(f32(x[p.y * ${ow}u + p.x].x), 0.0, 0.0, 1.0); }`, 'rgba16float', f16 ? 'enable f16;\n' : ''); });
  const contU = g.uni([0, 0, 1, 1]);
  const N0 = { ready: false, dead: false, err: '' };
  N0.done = (async () => {
    const whole = !!(window.__UDAR_TEST__ && window.__UDAR_TEST__.manual); let t = performance.now();
    for (const j of jobs) {
      if (N0.dead) return;
      const r = j(); if (r && r.then) { await r; t = performance.now(); continue; }
      while (!r.next().done) if (!whole && performance.now() - t > 3) { await new Promise((ok) => setTimeout(ok, 5)); if (N0.dead) return; t = performance.now(); }
    }
    jobs.length = 0; N0.ready = true;
  })().catch((e) => { if (!N0.dead) { N0.err = e.message || String(e); console.error('[Удар] глубина:', e); } });
  return Object.assign(N0, {
    pw, ph, tex, steps, total: steps.reduce((a, s) => a + s.cost, 0) + 2, bufs: { T, outs, h3 }, bytes: () => bufs.reduce((a, b) => a + b.size, 0),
    input(enc, src, cont) { g.write(contU, cont); g.dispatch(enc, inP, [g.sampLin, src, px, contU], 10, NP); },
    // выполнить шаги начиная с i на бюджет cost; вернёт следующий индекс
    run(enc, i, budget) { const cp = enc.beginComputePass({ label: 'глубина', timestampWrites: UDAR.prof.next('глубина') }); let c = 0; while (i < steps.length && c < budget) { steps[i].run(cp); c += steps[i++].cost; } cp.end(); if (i >= steps.length) g.run(enc, fin, tex, [h3]); return i; },
    destroy() { N0.dead = true; bufs.forEach((b) => b.destroy()); tex.destroy(); contU.destroy(); },
  });
}

// ====================================================================== глубина как общий ресурс A.depth
// D: r = глубина сейчас (0 далеко .. 1 близко), g = к чему она плывёт (последний ответ сети), оба едут по потоку. acc = накопленный сдвиг с момента запуска сети
const FS_ACC = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var flow: texture_2d<f32>;
@group(0) @binding(2) var acc: texture_2d<f32>;
@group(0) @binding(3) var<uniform> f: F;
@group(0) @binding(4) var<uniform> o: vec4f;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let fl = textureSampleLevel(flow, samp, v.uv, 0.0); let w = fl.xy * smoothstep(0.15, 0.5, fl.z) * f.vid.zw;   // в дыму и взрыве поток врёт: стоим на месте
  return vec4f(select(w + textureSampleLevel(acc, samp, v.uv + w, 0.0).xy, vec2f(0.0), o.x > 0.5), 0.0, 1.0);
}`;
const FS_DWARP = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var flow: texture_2d<f32>;
@group(0) @binding(2) var prev: texture_2d<f32>;
@group(0) @binding(3) var src: texture_2d<f32>;
@group(0) @binding(4) var srcP: texture_2d<f32>;
@group(0) @binding(5) var<uniform> f: F;
@group(0) @binding(6) var<uniform> o: vec4f;                // x: доля шага к новой глубине
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let w = textureSampleLevel(flow, samp, v.uv, 0.0);
  let q = v.uv + w.xy * smoothstep(0.15, 0.5, w.z) * f.vid.zw;
  let t = 1.0 / vec2f(textureDimensions(prev));
  let c = sqrt(textureSampleLevel(src, samp, v.uv, 0.0).rgb);
  // пять точек вокруг адреса, вес по сходству цвета: край глубины держится за край предмета, а не расползается
  var s = vec4f(0.0); var n = 0.0;
  let ofs = array<vec2f, 5>(vec2f(0.0), vec2f(1.5, 0.5), vec2f(-0.5, 1.5), vec2f(-1.5, -0.5), vec2f(0.5, -1.5));
  for (var i = 0; i < 5; i++) {
    let p = q + ofs[i] * t; let d = sqrt(textureSampleLevel(srcP, samp, p, 0.0).rgb) - c;
    let k = exp(-dot(d, d) * 180.0) * select(0.35, 1.0, i == 0) + 1e-4;
    s += textureSampleLevel(prev, samp, p, 0.0) * k; n += k;
  }
  s = s / n;
  s.r += (s.g - s.r) * o.x;
  return s;
}`;
const FS_DNEW = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var raw: texture_2d<f32>;
@group(0) @binding(2) var acc: texture_2d<f32>;
@group(0) @binding(3) var prev: texture_2d<f32>;
@group(0) @binding(4) var<storage, read> n: array<f32, 8>;
@group(0) @binding(5) var<uniform> f: F;
@group(0) @binding(6) var<uniform> o: vec4f;                // x: 1 = принять сразу (первый ответ после склейки)
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let q = v.uv + textureSampleLevel(acc, samp, v.uv, 0.0).xy;
  let u = clamp((q - f.cont.xy) / f.cont.zw, vec2f(0.0), vec2f(1.0));
  let d = clamp((textureSampleLevel(raw, samp, u, 0.0).r - n[0]) / max(n[1] - n[0], 1e-3), 0.0, 1.0);
  let p = textureLoad(prev, vec2i(v.pos.xy), 0);
  if (o.x > 0.5) { return vec4f(d, d, 0.0, 1.0); }
  // на одинаковых кадрах сеть отвечает чуть по-разному (фон вокруг свечи гулял вдвое), и свет дышал. Мелкое расхождение усредняем, крупное (предмет сдвинулся) берём сразу
  return vec4f(p.r, mix(p.g, d, mix(0.35, 1.0, smoothstep(0.12, 0.30, abs(d - p.g)))), 0.0, 1.0);
}`;
// 2-й и 98-й процентили ответа сети; от запуска к запуску шкала меняется плавно
const CS_DNORM = /* wgsl *∕ `
@group(0) @binding(0) var raw: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> n: array<f32, 8>;
@group(0) @binding(2) var<uniform> o: vec4f;
var<private> h: array<f32, 128>;
@compute @workgroup_size(1) fn cs() {
  let d = vec2i(textureDimensions(raw)); var lo = 1e9; var hi = -1e9; var c = 0.0;
  for (var y = 3; y < d.y - 2; y += 4) { for (var x = 3; x < d.x - 2; x += 4) { let v = textureLoad(raw, vec2i(x, y), 0).r; lo = min(lo, v); hi = max(hi, v); c += 1.0; } }
  let k = 127.0 / max(hi - lo, 1e-4);
  for (var y = 3; y < d.y - 2; y += 4) { for (var x = 3; x < d.x - 2; x += 4) { h[u32((textureLoad(raw, vec2i(x, y), 0).r - lo) * k)] += 1.0; } }
  var a = 0.0; var p2 = 0.0; var p98 = 127.0; var f2 = false; var f98 = false;
  for (var i = 0; i < 128; i++) { a += h[i]; if (!f2 && a > c * 0.02) { p2 = f32(i); f2 = true; } if (!f98 && a > c * 0.98) { p98 = f32(i) + 1.0; f98 = true; } }
  let L = lo + p2 / k; let H = max(lo + p98 / k, L + 0.35 * max(L, 0.4));    // плоская сцена (титры) не растягивается на всю шкалу
  let e = select(0.5, 1.0, o.x > 0.5);
  n[0] = mix(n[0], L, e); n[1] = mix(n[1], H, e); n[2] = lo; n[3] = hi;
}`;
// пока сети нет: низ кадра ближе, лица ближе, резкое ближе. Грубо, поэтому свет опирается на неё слабее (A.depthK)
const FS_DFALL = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var mask: texture_2d<f32>;
@group(0) @binding(2) var base: texture_2d<f32>;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  var s = 0.0; for (var i = 0; i < 8; i++) { let a = f32(i) * 0.785; s += textureSampleLevel(mask, samp, v.uv + vec2f(cos(a), sin(a) * 1.8) * 0.02, 0.0).a; }
  let d = 0.2 + 0.45 * smoothstep(0.35, 1.0, v.uv.y) + 0.35 * s / 8.0;
  return vec4f(d, d, 0.0, 1.0);
}`;
const Dp = { net: null, i: -1, run: 0, got: false, first: true, n: 0, key: '', env: 0, age: 0, reset: true };
UDAR.register({
  id: 'depth', provides: 'depth', hidden: true, noStrength: true, title: 'Глубина', group: 'Свет', defaultOn: true, order: -100, params: [],
  init(ctx) {
    const g = this.g = ctx.gpu; this.ctx = ctx; loadWeights();
    this.p = { acc: g.pass('глуб-сдвиг', FS_ACC, 'rg16float'), warp: g.pass('глуб-перенос', FS_DWARP, 'rgba16float'), neu: g.pass('глуб-приём', FS_DNEW, 'rgba16float'), norm: g.compute('глуб-шкала', CS_DNORM), fall: g.pass('глуб-запас', FS_DFALL, 'rgba16float') };
    this.o = [g.uni([0, 0, 0, 0]), g.uni([0, 0, 0, 0]), g.uni([0, 0, 0, 0])]; this.nrm = g.buf(32, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC);
  },
  resize(w, h) {
    this.free(); const g = this.g, W = Math.ceil(w / 4), H = Math.ceil(h / 4);
    this.D = [g.tex(W, H), g.tex(W, H), g.tex(W, H)]; this.acc = [g.tex(W / 2, H / 2, 'rg16float'), g.tex(W / 2, H / 2, 'rg16float')]; this.di = 0; this.ai = 0;
    Dp.i = -1; Dp.got = false; Dp.first = true;
  },
  free() { for (const t of [...(this.D || []), ...(this.acc || [])]) t.destroy(); this.D = this.acc = null; },
  // сетка ≈ 680 окон под форму кадра: меньше (28×12) сеть заметно хуже, проверено на эталоне
  grid(f) { const ar = (f.w * f.cont[2]) / (f.h * f.cont[3]); let ph = Math.max(8, Math.round(Math.sqrt(690 / ar))), pw = Math.max(8, Math.round(690 / ph)); if (pw & 1) pw++; return [pw, ph]; },
  analyze(f) {
    const g = this.g, A = f.A, P = this.p;
    if (f.cut) { Dp.i = -1; Dp.got = false; Dp.first = true; Dp.wait = 0; Dp.env = 0; Dp.age = 0; }
    // наплыв: склейки не было, а план уже другой. Карта ещё от прошлого, и в небе проступал силуэт чужой головы. Глубину гасим и берём заново.
    // Камера тоже уводит кадр от себя прежнего, но её путь мы знаем: чем он длиннее, тем меньше должно быть сходство (сам наплыв поток тоже принимает за езду). Разгорелось пламя: кадр тоже другой, но план тот же
    const q = A.stats; this.path = (this.path || 0) * Math.exp(-f.dt / 0.25) + Math.min(0.2, Math.hypot(q.camX || 0, q.camY || 0) / f.h); if (f.cut) { this.path = 0; Dp.soft = false; }
    if (!f.cut && Dp.got && !Dp.first && Dp.age > 0.6 && q.corrOld < 0.45 - this.path && q.diffOld > 0.04 && q.corr > 0.85 && this.path < 0.35 && !UDAR.shared.lit) { Dp.i = -1; Dp.first = true; Dp.wait = 0; Dp.age = 0; Dp.soft = true; Dp.softN = (Dp.softN || 0) + 1; }
    Dp.reset = f.cut; Dp.age += f.dt;
    if (net.w) {
      const [pw, ph] = this.grid(f), key = pw + 'x' + ph;
      if (Dp.key !== key) { if (Dp.next) Dp.next.destroy(); Dp.next = buildNet(g, net.w, pw, ph); Dp.key = key; A.wait = Dp.next.done; }
      if (Dp.next && Dp.next.ready) { if (Dp.net) Dp.net.destroy(); Dp.net = Dp.next; Dp.next = null; Dp.i = -1; Dp.first = true; net.size = key; }
    }
    const n = Dp.net, D = this.D;
    // глубину сейчас никто не показывает (нет огня, «Кино» и заход полос выключены): карту держим наготове, но обновляем раз в 2 с
    const fr = mod('frame').settings, use = UDAR.shared.lit || mod('relight').settings.lamps || UDAR.mods.some((m) => m.full && m._ready && m.settings.on && (m.needs || []).includes('depth')) || (fr.on && (fr.inset > 0 || fr.fly));
    if (use) Dp.wait = Math.min(Dp.wait || 0, 6); else if (Dp.wait === 6) Dp.wait = 48;
    if (n && Dp.i < 0 && (Dp.first || (Dp.wait = (Dp.wait || 0) - 1) <= 0)) { n.input(f.enc, f.src, f.cont); Dp.i = 0; this.pend = 0; g.write(this.o[0], [1, 0, 0, 0]); Dp.fresh = true; } else if (Dp.fresh) { g.write(this.o[0], [0, 0, 0, 0]); Dp.fresh = false; }
    // сдвиг с момента запуска
    this.ai ^= 1; g.run(f.enc, P.acc, this.acc[this.ai], [g.sampLin, A.flow, this.acc[this.ai ^ 1], f.F, this.o[0]]);
    // глубина едет за картинкой
    g.write(this.o[1], [Dp.got ? 1 - Math.exp(-f.dt / 0.45) : 0, 0, 0, 0]);      // быстрее нельзя: каждый ответ сети чуть другой, и свет у ламп пульсировал раз в секунду
    let a = this.di, b = a ^ 1;
    if (Dp.got) { g.run(f.enc, P.warp, D[b], [g.sampLin, A.flow, D[a], f.src, f.srcPrev, f.F, this.o[1]]); this.di = b; }
    else { g.run(f.enc, P.fall, D[b], [g.sampLin, A.mask]); this.di = b; }
    if (n && Dp.i >= 0) {
      // после склейки быстро (глубина нужна сразу), дальше понемногу
      const budget = window.__UDAR_TEST__ && window.__UDAR_TEST__.fastDepth ? 1e9 : Dp.first ? [26, 34, 48][f.quality] : [7, 9, 12][f.quality];
      Dp.i = n.run(f.enc, Dp.i, budget);
      // первый ответ меняет карту целиком. Свет к этому моменту погашен (Dp.env), иначе стены у ламп прыгали на 10-27 уровней после каждой склейки
      if (Dp.i >= n.steps.length && !(Dp.first && Dp.env > 0.01)) {
        g.write(this.o[2], [Dp.first ? 1 : 0, 0, 0, 0]);
        g.dispatch(f.enc, P.norm, [n.tex, this.nrm, this.o[2]], 1);
        a = this.di; b = a ^ 1; g.run(f.enc, P.neu, D[b], [g.sampLin, n.tex, this.acc[this.ai], D[a], this.nrm, f.F, this.o[2]]); this.di = b;
        Dp.i = -1; Dp.wait = 6; this.drift = this.pend; Dp.got = true; if (Dp.first) Dp.reset = true; Dp.first = false; Dp.n++;
      }
    }
    // камера летит, а ответ сети старый: перенос рвёт глубину, и свет ложится «облаками». Путь камеры копится в долях кадра, свет на это время слабеет
    const go = f.cut ? 0 : Math.min(0.2, Math.hypot(A.stats.camX || 0, A.stats.camY || 0) / f.h);
    if (f.cut) this.drift = this.pend = 0;
    this.drift = (this.drift || 0) + go; this.pend = (this.pend || 0) + go;
    const x = Math.min(1, Math.max(0, (this.drift - 0.12) / 0.30)); A.depthOk = f.cut ? 1 : A.depthOk + (1 - x * x * (3 - 2 * x) - A.depthOk) * 0.3;
    A.depth = D[this.di]; 
    // сила всего, что опирается на глубину: после склейки ноль, дальше плавно. Нет сети: слабый свет по грубой замене, есть, но ещё считает: ждём её
    const to = Dp.age < 0.4 ? 0 : Dp.got ? 1 : n || Dp.next ? 0 : 0.35, st = f.dt / (to > Dp.env ? 0.7 : Dp.soft && Dp.first ? 0.15 : 1.2); Dp.env += Math.max(-st, Math.min(st, to - Dp.env)); A.depthK = Dp.env * Dp.env * (3 - 2 * Dp.env);
  },
  destroy() { this.free(); for (const k of ['net', 'next']) if (Dp[k]) { Dp[k].destroy(); Dp[k] = null; } Dp.key = ''; Dp.i = -1; Dp.got = false; Dp.first = true; },
  off: dropWeights,
  status() { return net.state === 'готово' ? `Глубина: сеть ${net.size || ''}, ответов ${Dp.n}` : net.state === 'грузится' ? `Глубина: загрузка весов ${net.pct}% (один раз, 99 МБ)` : net.state === 'ошибка' ? 'Глубина: веса не загрузились (' + net.err + '), работает грубая замена' : ''; },
});

// ====================================================================== источники света в кадре
// Пространство сцены: P = (X·z, Y·z, 1,2·z), z из глубины; единица ≈ высота кадра на расстоянии 1
const GEO = /* wgsl *∕ `
fn zOf(d: f32) -> f32 { return 1.0 / (0.42 + 1.1 * d); }
fn posOf(uv: vec2f, d: f32, ar: f32) -> vec3f { let z = zOf(d); return vec3f((uv.x - 0.5) * ar * z, (uv.y - 0.5) * z, 1.2 * z); }
fn uvOf(p: vec3f, ar: f32) -> vec2f { let z = p.z / 1.2; return vec2f(p.x / (z * ar) + 0.5, p.y / z + 0.5); }
struct Lt { p: vec4f, c: vec4f };        // p: u, v, глубина, размер пятна (доля высоты кадра); c: свет, сила
`;
const NL = 16, GX = 12, GY = 6;
// излучение: цвет источников, выбитое до белого светит сильнее, чем видно на плёнке. a = сила
const FS_EMIT = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var mask: texture_2d<f32>;
@group(0) @binding(3) var<uniform> o: vec4f;                // x: 1 = светят и лампы, окна, экраны
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(src)); var s = vec4f(0.0);
  for (var i = 0; i < 4; i++) {
    let u = v.uv + t * (vec2f(f32(i & 1), f32(i >> 1)) * 2.0 - 1.0);
    let c = textureSampleLevel(src, samp, u, 0.0); let m = textureSampleLevel(mask, samp, u, 0.0);
    let hot = 1.0 + 3.0 * smoothstep(0.80, 1.0, max(c.r, max(c.g, c.b)));
    // титры и субтитры: белый или жёлтый штрих уже ~20 px кадра 1080p. Лампа такого цвета шире, а цветной неон может быть тонким
    var mn = 1.0;
    for (var j = 0; j < 8; j++) { let a = f32(j) * 0.7854; mn = min(mn, luma(textureSampleLevel(src, samp, u + vec2f(cos(a), sin(a)) * 0.0105 * vec2f(t.x / t.y, 1.0), 0.0).rgb)); }
    let mx = max(c.r, max(c.g, c.b));
    let ink = smoothstep(0.48, 0.34, abs(c.r - c.g) / max(mx, 0.01)) * smoothstep(1.25, 1.10, c.b / max(max(c.r, c.g), 0.01)) * smoothstep(0.45, 0.28, mn / max(mx, 0.01));
    let w = max(max(m.r * 1.5, m.g * 1.8), m.b * o.x) * (1.0 - m.a) * (1.0 - m.a) * (1.0 - ink * (1.0 - m.r));
    var e = c.rgb * w * hot;
    // белое ядро огня берёт цвет пламени, а не белый
    e = mix(e, luma(e) * blackbody(2300.0), max(m.r, m.g * 0.8) * 0.6);
    s += vec4f(e, w);
  }
  return s * 0.25;
}`;
// сетка 12×6 перекрывающихся окон: в каждом центр тяжести, глубина и сумма света; потом 16 сильнейших. Сетка неподвижна, поэтому свет не прыгает
const CS_GRID = GEO + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var em: texture_2d<f32>;
@group(0) @binding(2) var depth: texture_2d<f32>;
@group(0) @binding(3) var<storage, read_write> gr: array<Lt, ${GX * GY}>;
@group(0) @binding(4) var<storage, read> st: array<f32, 32>;
@group(0) @binding(5) var<uniform> f: F;
@group(0) @binding(6) var<uniform> o: vec4f;                // x: 1 = карта глубины сменилась целиком, историю забыть
@compute @workgroup_size(1) fn cs(@builtin(global_invocation_id) id: vec3u) {
  let g = vec2f(f32(${GX}), f32(${GY})); let c = (vec2f(id.xy) + 0.5) / g; let ar = f.vid.x / f.vid.y;
  var s = vec3f(0.0); var pw = vec3f(0.0); var w = 0.0; var rr = 0.0; var n = 0.0;
  for (var j = 0; j < 12; j++) { for (var i = 0; i < 12; i++) {
    let o = (vec2f(f32(i), f32(j)) + 0.5) / 6.0 - 1.0; let u = c + o / g;
    if (any(u < vec2f(0.0)) || any(u > vec2f(1.0))) { continue; }
    let k = (1.0 - abs(o.x)) * (1.0 - abs(o.y)); let e = textureSampleLevel(em, samp, u, 0.0);
    let l = luma(e.rgb) * k; s += e.rgb * k; w += l; pw += vec3f(u, textureSampleLevel(depth, samp, u, 0.0).r) * l;
  } }
  let i = id.y * ${GX}u + id.x; let area = 4.0 / (g.x * g.y) / 144.0 * ar;     // интеграл по площади кадра (в высотах²)
  var r: Lt; r.p = vec4f(pw / max(w, 1e-5), 0.0); r.c = vec4f(s * area, w * area);
  let old = gr[i]; let cut = max(max(st[0], f.k.y), o.x) > 0.5;
  if (!cut && old.c.a > 1e-6) {
    // вспышка загорается сразу, лампа и костёр меняются плавно: порог маски не должен «дышать» на лицах
    let fl = smoothstep(0.004, 0.02, st[7]); let up = mix(0.35, 0.015, fl); let dn = mix(0.55, 0.09, fl);
    let b = 1.0 - exp(-f.t.y / select(dn, up, r.c.a > old.c.a));
    let k = r.c.a * b / max(r.c.a * b + old.c.a * (1.0 - b), 1e-7);
    r.p = mix(old.p, r.p, k); r.c = mix(old.c, r.c, b);
  }
  gr[i] = r;
}`;
const CS_TOP = GEO + /* wgsl *∕ `
@group(0) @binding(0) var<storage, read> gr: array<Lt, ${GX * GY}>;
@group(0) @binding(1) var<storage, read_write> top: array<Lt, ${NL + 1}>;
@compute @workgroup_size(1) fn cs() {
  var used: array<bool, ${GX * GY}>; var tot = vec4f(0.0);
  for (var i = 0; i < ${GX * GY}; i++) { tot += gr[i].c; }
  for (var k = 0; k < ${NL}; k++) {
    var b = -1; var m = 1e-6;
    for (var i = 0; i < ${GX * GY}; i++) { if (!used[i] && gr[i].c.a > m) { m = gr[i].c.a; b = i; } }
    if (b < 0) { top[k].p = vec4f(0.5, 0.5, 0.0, 0.0); top[k].c = vec4f(0.0); continue; }
    used[b] = true; top[k] = gr[b];
  }
  top[${NL}].c = tot;
}`;
// освещённость: 16 источников, нормаль из глубины с мелким рельефом из яркости, тени лучом по глубине у шести сильнейших
const FS_IRR = GEO + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var depth: texture_2d<f32>;
@group(0) @binding(2) var luT: texture_2d<f32>;
@group(0) @binding(3) var<storage, read> top: array<Lt, ${NL + 1}>;
@group(0) @binding(4) var<uniform> f: F;
fn D(u: vec2f) -> f32 { return textureSampleLevel(depth, samp, u, 0.0).r; }
fn DS(u: vec2f, t: vec2f) -> f32 { return 0.25 * (D(u + t * vec2f(1.5, 0.7)) + D(u + t * vec2f(-0.7, 1.5)) + D(u + t * vec2f(-1.5, -0.7)) + D(u + t * vec2f(0.7, -1.5))); }
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let ar = f.vid.x / f.vid.y; let t = 1.0 / vec2f(textureDimensions(depth));
  let d = D(v.uv); let P = posOf(v.uv, d, ar);
  // нормаль: из двух сторон берём ту, где перепад меньше (на краю предмета не заворачивается)
  let e = t * 5.0; let d0 = DS(v.uv, t); let P0 = posOf(v.uv, d0, ar);
  let xa = posOf(v.uv + vec2f(e.x, 0.0), DS(v.uv + vec2f(e.x, 0.0), t), ar) - P0; let xb = P0 - posOf(v.uv - vec2f(e.x, 0.0), DS(v.uv - vec2f(e.x, 0.0), t), ar);
  let ya = posOf(v.uv + vec2f(0.0, e.y), DS(v.uv + vec2f(0.0, e.y), t), ar) - P0; let yb = P0 - posOf(v.uv - vec2f(0.0, e.y), DS(v.uv - vec2f(0.0, e.y), t), ar);
  // плавный выбор стороны: жёсткий давал «мраморные» границы на ровной стене
  let wx = xb.z * xb.z / max(xa.z * xa.z + xb.z * xb.z, 1e-9); let wy = yb.z * yb.z / max(ya.z * ya.z + yb.z * yb.z, 1e-9);
  let dx = mix(xb, xa, mix(0.5, wx, smoothstep(0.0, 0.03, abs(xa.z - xb.z)))); let dy = mix(yb, ya, mix(0.5, wy, smoothstep(0.0, 0.03, abs(ya.z - yb.z))));
  // пол виден почти вскользь, и из-за шума глубины n.z скачет через ноль. Переворачивать нельзя: нормаль смотрела вниз, и на полу были тёмные кляксы
  var n = cross(dy, dx); n = n / max(length(n), 1e-9); n = normalize(vec3f(n.xy, min(n.z, -0.08)));
  let l0 = textureSampleLevel(luT, samp, v.uv, 0.0).r;
  let g = vec2f(textureSampleLevel(luT, samp, v.uv + vec2f(t.x, 0.0), 0.0).r - textureSampleLevel(luT, samp, v.uv - vec2f(t.x, 0.0), 0.0).r,
                textureSampleLevel(luT, samp, v.uv + vec2f(0.0, t.y), 0.0).r - textureSampleLevel(luT, samp, v.uv - vec2f(0.0, t.y), 0.0).r) / (l0 + 0.15);
  n = normalize(n + vec3f(clamp(g, vec2f(-0.35), vec2f(0.35)), 0.0));
  let jit = fract(52.9829189 * fract(dot(v.pos.xy, vec2f(0.06711056, 0.00583715))));    // неподвижный узор, его снимает сглаживание
  var s = vec3f(0.0);
  for (var i = 0; i < ${NL}; i++) {
    let L = top[i]; if (L.c.a < 1e-6) { break; }
    var Q = posOf(L.p.xy, L.p.z, ar); Q.z -= 0.16;       // пламя и лампа стоят чуть перед тем, что за ними
    let R = Q - P; let r2 = dot(R, R); let r = sqrt(r2); let l = R / r;
    let nl = clamp((dot(n, l) + 0.18) / 1.18, 0.0, 1.0);
    var k = nl / (r2 + 0.02) * (1.0 - smoothstep(0.03, 0.14, d - L.p.z));      // кто стоит перед источником, к нам повёрнут тёмной стороной
    if (k * L.c.a < 0.0015) { continue; }
    if (i < 6) {
      var sh = 1.0;
      for (var q = 0; q < 8; q++) {
        let a = (f32(q) + 0.35 + 0.65 * jit) / 8.0; let S = P + R * a * 0.92 + n * 0.012;
        let u = uvOf(S, ar); if (any(u < vec2f(0.0)) || any(u > vec2f(1.0))) { break; }
        let gap = S.z - 1.2 * zOf(D(u));                  // >0: перед лучом что-то стоит
        sh = min(sh, 1.0 - 0.85 * smoothstep(0.03, 0.09, gap) * (1.0 - smoothstep(0.35, 0.7, gap)));
      }
      k *= sh;
    }
    s += L.c.rgb * k;
  }
  return vec4f(s, top[${NL}].c.a);     // a: сила всех источников кадра, уже без титров и лиц
}`;
// сглаживание освещённости с оглядкой на глубину: свет не перетекает с лица на стену за ним
const FS_IBLUR = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var irr: texture_2d<f32>;
@group(0) @binding(2) var depth: texture_2d<f32>;
@group(0) @binding(3) var<uniform> o: vec4f;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let t = o.xy / vec2f(textureDimensions(irr)); let d = textureSampleLevel(depth, samp, v.uv, 0.0).r;
  var s = vec4f(0.0); var n = 0.0;
  for (var i = -4; i <= 4; i++) {
    let u = v.uv + t * f32(i); let g = textureSampleLevel(depth, samp, u, 0.0).r - d;
    let k = exp(-f32(i * i) * 0.09 - g * g * 500.0);
    s += textureSampleLevel(irr, samp, u, 0.0) * k; n += k;
  }
  return s / n;
}`;
// освещённость едет за картинкой и меняется плавно: на лампе дрожат маска, тени и ответы сети, и стена вокруг мигала сильнее, чем на плёнке. Огонь и вспышки идут без задержки
const FS_ISTAB = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var irr: texture_2d<f32>;
@group(0) @binding(2) var old: texture_2d<f32>;
@group(0) @binding(3) var flow: texture_2d<f32>;
@group(0) @binding(4) var<uniform> f: F;
@group(0) @binding(5) var<storage, read> st: array<f32, 32>;
@group(0) @binding(6) var<uniform> o: vec4f;                // x: 1 = истории нет
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let c = textureSampleLevel(irr, samp, v.uv, 0.0); if (max(max(st[0], f.k.y), o.x) > 0.5) { return c; }
  let w = textureSampleLevel(flow, samp, v.uv, 0.0); let tr = smoothstep(0.15, 0.5, w.z);
  let p = textureSampleLevel(old, samp, v.uv + w.xy * tr * f.vid.zw, 0.0);
  let tau = mix(0.5, 0.01, smoothstep(0.003, 0.012, st[6] + st[7])) * mix(0.35, 1.0, tr);
  return mix(p, c, 1.0 - exp(-f.t.y / tau));
}`;
UDAR.register({
  id: 'lights', provides: 'lights', needs: ['depth'], hidden: true, noStrength: true, title: 'Источники', group: 'Свет', defaultOn: true, order: -90, params: [],
  init(ctx) {
    const g = this.g = ctx.gpu;
    this.p = { emit: g.pass('источники', FS_EMIT, 'rgba16float'), grid: g.compute('сетка света', CS_GRID), top: g.compute('сильнейшие', CS_TOP) };
    const ST = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST;
    this.gr = g.buf(GX * GY * 32, ST); this.top = g.buf((NL + 1) * 32, ST); ctx.shared.top = this.top; this.o = g.uni([0, 0, 0, 0]); this.lo = g.uni([0, 0, 0, 0]);
  },
  resize(w, h) { if (this.em) this.em.destroy(); this.em = this.g.tex(w / 8, h / 8); },
  analyze(f) {
    const g = this.g, A = f.A; const lamps = !!mod('relight').settings.lamps; g.write(this.lo, [+lamps, 0, 0, 0]); g.run(f.enc, this.p.emit, this.em, [g.sampLin, f.src, A.mask, this.lo]);
    g.write(this.o, [Dp.reset ? 1 : 0, 0, 0, 0]);
    g.dispatch(f.enc, this.p.grid, [g.sampLin, this.em, A.depth, this.gr, A.statBuf, f.F, this.o], GX, GY); g.dispatch(f.enc, this.p.top, [this.gr, this.top], 1);
    UDAR.shared.emit = this.em; UDAR.shared.top = this.top;
    // «есть чем светить»: без источников фишки не рисуют; порог с запасом против дребезга
    // огонь признаёт судья из phys.js: по одной маске за пламя сходили въезжающее окно, жёлтая краска и закат
    if (f.cut) A.phys = null;
    const judge = ['phys-fire', 'phys-sparks'].some((id) => { const m = mod(id); return m && m._ready && m.settings.on; });
    const q = A.stats, p = (judge ? (A.phys ? A.phys.fire : 0) : (q.fire || 0) * 1.5) + (lamps ? (q.light || 0) : 0); this.want = p > (this.want ? 0.0008 : 0.002); UDAR.shared.power = p;
    // и плавно: лампа у самого порога включала и гасила свет на стене целиком
    const st = f.dt / (this.want ? 0.6 : 0.2); this.on = f.cut ? +this.want : Math.max(0, Math.min(1, (this.on || 0) + (this.want ? st : -st))); UDAR.shared.lit = this.want || this.on > 0; UDAR.shared.litK = this.on * this.on * (3 - 2 * this.on);
  },
  destroy() { if (this.em) this.em.destroy(); this.em = null; this.gr.destroy(); this.top.destroy(); },
});

const mod = (id) => UDAR.mods.find((m) => m.id === id);
// ---------------------------------------------------------------------- Свет живёт в сцене
UDAR.register({
  id: 'relight', needs: ['depth', 'lights'], order: -20, group: 'Свет', title: 'Свет живёт в сцене', hint: 'Огонь и взрывы в кадре освещают лица, стены и предметы вокруг по глубине, с тенями',
  defaultOn: true, params: [{ key: 'lamps', type: 'bool', label: 'Светить и от ламп, окон и экранов', hint: 'Эксперимент: вокруг тёмных фигур бывает дымка.', def: false }, { key: 'amb', label: 'Контраст с тенью', min: 0, max: 100, step: 5, def: 50 }],
  init(ctx) { const g = this.g = ctx.gpu; this.ctx = ctx; this.pI = g.pass('освещённость', FS_IRR, 'rgba16float'); this.pB = g.pass('свет-гладко', FS_IBLUR, 'rgba16float'); this.pS = g.pass('свет-ровно', FS_ISTAB, 'rgba16float'); this.o = g.uni([1, 0, 0, 0]); this.bu = [g.uni([1, 0, 0, 0]), g.uni([0, 1, 0, 0])]; },
  resize(w, h) { this.free(); this.I = [0, 1, 2, 3].map(() => this.g.tex(w / 4, h / 4)); this.i = 2; this.new = true; },
  free() { if (this.I) this.I.forEach((t) => t.destroy()); this.I = null; },
  encode(f) {
    if (!UDAR.shared.lit) { this.new = true; return false; }
    const g = this.g, A = f.A, I = this.I;
    g.run(f.enc, this.pI, I[0], [g.sampLin, A.depth, A.luma, UDAR.shared.top, f.F]);
    g.run(f.enc, this.pB, I[1], [g.sampLin, I[0], A.depth, this.bu[0]]); g.run(f.enc, this.pB, I[0], [g.sampLin, I[1], A.depth, this.bu[1]]);
    g.write(this.o, [this.new || Dp.reset ? 1 : 0, 0, 0, 0]); this.new = false; this.i ^= 1; g.run(f.enc, this.pS, I[this.i], [g.sampLin, I[0], I[this.i ^ 1], A.flow, f.F, A.statBuf, this.o]);
    return true;
  },
  grade: {
    vec4: 1, edge: true, textures: { tIrr: () => { const m = mod('relight'); return m.I[m.i]; } },
    uniforms(f) { const m = UDAR.mods.find((x) => x.id === 'relight'); return [m.ctx.k, m.settings.amb / 100, UDAR.A.depthK * (0.12 + 0.88 * UDAR.A.depthOk) * UDAR.shared.litK, 0]; },
    wgsl: /* wgsl *∕ `
fn grade_relight(c: vec3f, p: Px) -> vec3f {
  let I = textureSampleLevel(tIrr, samp, p.uv, 0.0); let m = aMask(p.uv); let b = aBase(p.uv).rgb;
  let bl = luma(b); let q = st[7];
  // при дневном свете лампа ничего не добавляет к солнцу, вспышка добавляет
  // st[22]: процессор узнаёт о склейке на пару кадров позже, до этого карта глубины ещё от прошлой сцены
  let k = U_relight[0].x * U_relight[0].z * smoothstep(0.25, 0.40, st[22]) * mix(1.0 - 0.85 * smoothstep(0.30, 0.50, st[1]), 1.0, smoothstep(0.02, 0.15, q));
  // отражающая способность: цвет пикселя относительно света вокруг. В чёрном провале её не узнать, поэтому пол
  // свет вокруг не считаем больше, чем вчетверо ярче самой точки: рядом с пламенем в среднее попадало само пламя, и вокруг огня ложилась бурая кайма
  let bn = min(bl, luma(c) * 4.0 + 0.010);
  let refl = clamp((c + 0.0015) / (bn * 0.8 + luma(c) * 0.2 + 0.018), vec3f(0.0), vec3f(1.6));
  let src = max(m.r, max(m.g, m.b));
  // самое дальнее (небо, провал улицы) почти не отвечает на свет
  let E = I.rgb * 2.6 * k * mix(0.4, 1.0, smoothstep(0.0, 0.10, aDepth(p.uv).r));
  // в провале, где плёнка ничего не записала, светить не на что: иначе всплывают шум и квадраты сжатия
  let known = mix(0.06, 1.0, smoothstep(0.0025, 0.022, bl * 0.5 + luma(c) * 0.5));
  var add = refl * E * known / (1.0 + 0.55 * luma(E)) * (1.0 - src);
  // тёмное вплотную к яркому: это силуэт на фоне источника. Карта глубины грубее контура, и без этого рубашка светилась цветной каймой
  add *= 1.0 - smoothstep(1.5, 5.0, bl / (luma(c) + 0.004));
  // тёмный предмет остаётся тёмным относительно соседей: дым не превращается в кисель
  add /= 1.0 + luma(add) / (luma(c) * 2.0 + 0.0018);
  // остальная сцена уходит в тень: светлее становится только то, что повернулось к источнику
  let lit = clamp(luma(E) / (bn + 0.03) * 1.2, 0.0, 1.0);
  let pw = smoothstep(0.0006, 0.014, I.a);       // не доля «ламп» в маске: туда попадают субтитры, и серая сцена темнела от строки текста
  let shade = 1.0 - 0.55 * U_relight[0].y * min(k, 1.5) * pw * (1.0 - lit) * (1.0 - src) * (1.0 - 0.45 * m.a) * smoothstep(0.55, 0.30, st[1]);
  return c * shade + add;
}`,
  },
  destroy() { this.free(); },
});

// Опыт «дневной свет» (направление солнца по ковариации наклонов и яркости, множитель по нормалям с мягкой тенью) убран: чистым он не виден,
// а при заметной силе карта глубины даёт грязные ореолы у голов и пятна на лицах.
// ---------------------------------------------------------------------- Лучи в воздухе
// Свет рассеивается на дыму и пыли: шагаем от точки к четырём сильнейшим источникам по карте излучения; что стоит на пути, отбрасывает тень в воздухе.
// Чем дальше точка, тем больше перед ней светящегося воздуха, поэтому близкие фигуры остаются тёмными силуэтами
const FS_AIR = GEO + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var em: texture_2d<f32>;
@group(0) @binding(2) var depth: texture_2d<f32>;
@group(0) @binding(3) var<storage, read> top: array<Lt, ${NL + 1}>;
@group(0) @binding(4) var<uniform> f: F;
@group(0) @binding(5) var prev: texture_2d<f32>;
@group(0) @binding(6) var<storage, read> st: array<f32, 32>;
fn vn(p: vec2f) -> f32 { let i = floor(p); let q = fract(p); let u = q * q * (3.0 - 2.0 * q); return mix(mix(hash21(i), hash21(i + vec2f(1.0, 0.0)), u.x), mix(hash21(i + vec2f(0.0, 1.0)), hash21(i + vec2f(1.0, 1.0)), u.x), u.y); }
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let ar = f.vid.x / f.vid.y; let d = textureSampleLevel(depth, samp, v.uv, 0.0).r;
  let jit = fract(52.9829189 * fract(dot(v.pos.xy, vec2f(0.06711056, 0.00583715))));
  var s = vec3f(0.0);
  for (var i = 0; i < 4; i++) {
    let L = top[i]; if (L.c.a < 1e-5) { break; }
    let dir = L.p.xy - v.uv; let len = length(dir * vec2f(ar, 1.0));
    var a = vec3f(0.0); var tr = 1.0;
    for (var q = 0; q < 16; q++) {
      let u = v.uv + dir * (f32(q) + jit) / 16.0 * 1.06;
      let e = textureSampleLevel(em, samp, u, 0.0);
      // предмет ближе источника гасит луч
      tr *= 1.0 - 0.22 * smoothstep(0.06, 0.22, textureSampleLevel(depth, samp, u, 0.0).r - L.p.z) * (1.0 - e.a);
      a += e.rgb * tr;
    }
    s += a / 16.0 * exp(-len * 1.2) * min(1.0, 1.6 * sqrt(L.c.a) / (len + 0.03));    // малый огонёк не зальёт всё небо
  }
  // воздух неоднороден: медленные клубы
  let P = v.uv * vec2f(ar, 1.0) * 3.2; let t = f.t.x * 0.10;
  let n = vn(P + vec2f(t, -t * 0.6)) * 0.55 + vn(P * 2.3 + vec2f(-t * 1.4, t)) * 0.3 + vn(P * 5.1 + vec2f(t * 2.0, t)) * 0.15;
  s = s * (0.45 + 1.1 * n) * mix(1.0, 0.22, smoothstep(0.15, 0.85, d));
  // дым не загорается за кадр: без вспышки свет в воздухе нарастает и тает плавно
  let k = select(1.0 - exp(-f.t.y / mix(0.40, 0.05, smoothstep(0.01, 0.06, st[7]))), 1.0, max(st[0], f.k.y) > 0.5);
  return vec4f(mix(textureSampleLevel(prev, samp, v.uv, 0.0).rgb, s, k), 1.0);
}`;
UDAR.register({
  id: 'air', needs: ['depth', 'lights'], order: -15, group: 'Свет', title: 'Лучи в воздухе', hint: 'Свет огня виден в дыму и пыли, близкие фигуры режут его тенями',
  defaultOn: true, params: [],
  init(ctx) { const g = this.g = ctx.gpu; this.ctx = ctx; this.p = g.pass('воздух', FS_AIR, 'rgba16float'); this.b = g.pass('воздух-гладко', FS_IBLUR, 'rgba16float'); this.bu = [g.uni([1, 0, 0, 0]), g.uni([0, 1, 0, 0])]; },
  resize(w, h) { this.free(); this.T = [0, 1, 2].map(() => this.g.tex(w / 6, h / 6)); },
  free() { if (this.T) this.T.forEach((t) => t.destroy()); this.T = null; },
  encode(f) {
    if (!UDAR.shared.lit) return false;
    const g = this.g, T = this.T, A = f.A;
    g.run(f.enc, this.p, T[0], [g.sampLin, UDAR.shared.emit, A.depth, UDAR.shared.top, f.F, T[2], A.statBuf]);
    g.run(f.enc, this.b, T[1], [g.sampLin, T[0], A.depth, this.bu[0]]); g.run(f.enc, this.b, T[2], [g.sampLin, T[1], A.depth, this.bu[1]]);
    return true;
  },
  grade: {
    vec4: 1, textures: { tAir: () => mod('air').T[2] }, uniforms: () => [mod('air').ctx.k * UDAR.A.depthK * UDAR.shared.litK, 0, 0, 0],
    wgsl: /* wgsl *∕ `
fn grade_air(c: vec3f, p: Px) -> vec3f {
  var a = textureSampleLevel(tAir, samp, p.uv, 0.0).rgb * 0.14 * U_air[0].x * smoothstep(0.25, 0.40, st[22]) * mix(1.0, 0.25, smoothstep(0.28, 0.50, st[1]));
  let l = luma(a); a = mix(vec3f(l), a, 1.35);                     // дымка держит цвет источника, а не сереет
  let m = aMask(p.uv);
  // потолок: воздух светится, но не заливает кадр молоком; сам источник не трогаем
  // потолок зависит от света вокруг точки: у лампы дымка видна, а чёрное вдали от неё остаётся чёрным (общий потолок давал рыжую пелену на весь кадр)
  let cap = min(0.0003 + 0.06 * luma(aBase(p.uv).rgb), 0.024) * mix(1.0, 0.35, smoothstep(0.03, 0.20, st[6] + st[7]));   // большой огонь светит сам, дымка вокруг него только мутит
  a = max(a, vec3f(0.0)) / (1.0 + l / cap) * (1.0 - max(m.r, max(m.g, m.b)));
  return c + a * (1.0 - clamp(luma(c), 0.0, 1.0));
}`,
  },
  destroy() { this.free(); },
});

// ---------------------------------------------------------------------- За раму
// 1) Опыт, выключен: близкие предметы, уходящие за край фильма, продолжают лететь по чёрной полосе (кадр едет наружу по потоку и тает).
// 2) Раздвоенная глубина: когда у верхнего или нижнего края стоит близкий предмет, полосы заходят на фильм на несколько процентов, а предмет остаётся поверх них.
// 3) Источники у края освещают полосы.
const EXT = 1.5;
const FS_OUT = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var prevOut: texture_2d<f32>;
@group(0) @binding(2) var film: texture_2d<f32>;
@group(0) @binding(3) var flow: texture_2d<f32>;
@group(0) @binding(4) var depth: texture_2d<f32>;
@group(0) @binding(5) var<uniform> f: F;
@group(0) @binding(6) var<storage, read> st: array<f32, 32>;
@group(0) @binding(7) var mask: texture_2d<f32>;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let s = (v.uv - 0.5) * ${EXT} + 0.5;                                    // координаты полезной части кадра
  if ((all(s > vec2f(0.0)) && all(s < vec2f(1.0))) || max(st[0], f.k.y) > 0.5) { return vec4f(0.0); }
  let e = clamp(s, vec2f(0.012, 0.02), vec2f(0.988, 0.98)); let eu = f.cont.xy + e * f.cont.zw;
  var fl = vec4f(0.0); var d = 0.0; var hot = 0.0; var f2 = vec2f(0.0);
  for (var i = -4; i <= 4; i++) { let u = eu + select(vec2f(f32(i) * 0.012, 0.0), vec2f(0.0, f32(i) * 0.02), s.y > 0.0 && s.y < 1.0); let w = textureSampleLevel(flow, samp, u, 0.0); fl += w; f2 += w.xy * w.xy; d += textureSampleLevel(depth, samp, u, 0.0).r; let m = textureSampleLevel(mask, samp, u, 0.0); hot = max(hot, max(m.r, max(m.g, m.b))); }
  fl /= 9.0; d /= 9.0; f2 = f2 / 9.0 - fl.xy * fl.xy;
  // продолжаем только твёрдое: поток у края ровный и надёжный. Огнём и дымом за рамой занимается физика, их обрывки смотрелись дёшево
  let solid = smoothstep(0.45, 0.75, fl.z) * (1.0 - smoothstep(0.15, 0.5, hot)) * (1.0 - smoothstep(0.3, 1.2, sqrt(max(f2.x + f2.y, 0.0)) / (1.0 + 0.3 * length(fl.xy))));
  let q = s + fl.xy * smoothstep(0.15, 0.5, fl.z) * f.vid.zw / f.cont.zw;
  if (all(q > vec2f(0.0)) && all(q < vec2f(1.0))) {
    let c = textureSampleLevel(film, samp, f.cont.xy + clamp(q, vec2f(0.004), vec2f(0.996)) * f.cont.zw, 0.0).rgb;
    let a = smoothstep(0.62, 0.76, d) * solid;
    return vec4f(c * a, a);
  }
  return textureSampleLevel(prevOut, samp, (q - 0.5) / ${EXT} + 0.5, 0.0) * exp(-f.t.y / 0.32);
}`;
// сколько близкого у верхнего/нижнего края: [верх, низ]
const CS_EDGE = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var depth: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> e: array<f32, 4>;
@group(0) @binding(3) var<storage, read> st: array<f32, 32>;
@group(0) @binding(4) var<uniform> f: F;
@compute @workgroup_size(1) fn cs() {
  let cut = max(st[0], f.k.y) > 0.5;
  for (var k = 0; k < 2; k++) {
    var near = 0.0; var far = 0.0; var turns = 0.0; var last = -1.0; var touch = 0.0;
    for (var i = 0; i < 48; i++) { for (var j = 0; j < 3; j++) {
      let y = 0.02 + 0.03 * f32(j); let d = textureSampleLevel(depth, samp, f.cont.xy + vec2f((f32(i) + 0.5) / 48.0, select(y, 1.0 - y, k == 1)) * f.cont.zw, 0.0).r;
      let n1 = smoothstep(0.62, 0.78, d); if (j == 0) { if (last >= 0.0) { turns += abs(n1 - last); } last = n1; }
      if (j == 0) { touch += smoothstep(0.60, 0.72, textureSampleLevel(depth, samp, f.cont.xy + vec2f((f32(i) + 0.5) / 48.0, select(0.004, 0.996, k == 1)) * f.cont.zw, 0.0).r) / 48.0; }
      near += smoothstep(0.68, 0.78, d) / 144.0; far += (1.0 - smoothstep(0.35, 0.5, d)) / 144.0;
    } }
    // один-два крупных предмета, а не решётка: у перил и ног полоса выходила рваной
    // и только если предмет не разрезан краем фильма: срез лампы над полосой выглядел ступенькой
    let want = (1.0 - smoothstep(0.01, 0.04, touch)) * (1.0 - smoothstep(2.6, 3.6, turns)) * smoothstep(0.05, 0.14, near) * smoothstep(0.22, 0.40, far) * (1.0 - smoothstep(10.0, 24.0, length(vec2f(st[10], st[11]))));
    let g = 1.0 - exp(-f.t.y / select(0.5, 0.25, want > e[k]));
    e[k] = select(e[k] + (want - e[k]) * g, 0.0, cut);
  }
}`;
const FS_OUTD = GEO + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var outT: texture_2d<f32>;
@group(0) @binding(2) var<uniform> f: F;
@group(0) @binding(3) var<uniform> o: vec4f;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let s = ((v.uv - f.view.xy) / f.view.zw - f.cont.xy) / f.cont.zw;
  if (all(s >= vec2f(0.0)) && all(s <= vec2f(1.0))) { discard; }
  let u = (s - 0.5) / ${EXT} + 0.5; if (any(u < vec2f(0.0)) || any(u > vec2f(1.0))) { discard; }
  let far = max(max(-s.y, s.y - 1.0), max(-s.x, s.x - 1.0) * 1.4);
  return textureSampleLevel(outT, samp, u, 0.0) * (1.0 - smoothstep(0.01, 0.15, far)) * min(o.x, 1.0);
}`;
const FS_OUTL = GEO + /* wgsl *∕ `
@group(0) @binding(0) var<storage, read> top: array<Lt, ${NL + 1}>;
@group(0) @binding(1) var<uniform> f: F;
@group(0) @binding(2) var<uniform> o: vec4f;
@group(0) @binding(3) var edge: texture_2d<f32>;
@group(0) @binding(4) var samp: sampler;
@group(0) @binding(5) var base: texture_2d<f32>;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let q = (v.uv - f.view.xy) / f.view.zw; let s = (q - f.cont.xy) / f.cont.zw; let ea = textureLoad(edge, vec2i(0, 0), 0).r * o.y; let eb = 1.0 - textureLoad(edge, vec2i(1, 0), 0).r * o.y;
  // рисуем с запасом внутрь фильма, ровно по границе обрезает итог: слой мелкий, и без запаса у края лежала тёмная линия
  if (all(s > vec2f(0.03, ea + 0.05)) && all(s < vec2f(0.97, eb - 0.05))) { discard; }
  let ar = f.vid.x / f.vid.y; var c = vec3f(0.0);
  for (var i = 0; i < 10; i++) { let L = top[i]; if (L.c.a < 1e-6) { break; } let r = (q - L.p.xy) * vec2f(ar, 1.0); let h = 0.10; let r2 = dot(r, r) + h * h; c += L.c.rgb * h / (r2 * sqrt(r2)); }
  c *= 0.055 * o.x; let lc = luma(c);
  // у самой границы полоса продолжает край фильма (его размытый цвет), дальше остаётся свет источника: ровная заливка читалась полосой другого цвета
  let e = vec2f(clamp(s.x, 0.0, 1.0), clamp(s.y, ea, eb)); let far = length((s - e) * vec2f(ar, 1.0) * f.cont.w); let wd = 0.012 + 0.55 * far;
  let inn = vec2f(clamp(e.x, 0.01, 0.99), clamp(e.y, ea + 0.018, eb - 0.018));
  var b = vec3f(0.0); var n = 0.0;
  for (var i = -5; i <= 5; i++) { let t = f32(i) / 5.0; let k = exp(-2.5 * t * t); let off = select(vec2f(0.0, t * wd), vec2f(t * wd / ar, 0.0), s.x >= 0.0 && s.x <= 1.0); b += textureSampleLevel(base, samp, f.cont.xy + clamp(inn + off, vec2f(0.005), vec2f(0.995)) * f.cont.zw, 0.0).rgb * k; n += k; }
  b /= n;
  let m = lc / (lc + 0.045);
  var g = mix(b, c / max(lc, 1e-5) * luma(b), smoothstep(0.0, 0.16, far) * 0.6) * m * exp(-far / 0.13) * 0.42;
  g.g *= 1.0 - 0.26 * clamp((g.r - g.b) / max(g.r, 1e-5) * 1.6, 0.0, 1.0);     // тёмно-жёлтый глаз видит оливковым, поэтому тёплое уводим в янтарь
  return vec4f(max(mix(vec3f(luma(g)), g, 1.45), vec3f(0.0)), 0.0);    // тусклее и сочнее края: матовая рама, а не продолжение экрана
}`;
UDAR.register({
  // после всей обработки кадра: иначе «Кино» усиливает детали под полосой, и из чёрного лезет крупа
  id: 'frame', needs: ['depth', 'lights'], order: 50, group: 'Свет', title: 'Выход за раму', hint: 'Огонь освещает чёрные полосы. По желанию полосы заходят на фильм, а близкие предметы остаются поверх них',
  defaultOn: true, params: [{ key: 'inset', label: 'Полосы заходят на фильм, % высоты', min: 0, max: 10, step: 1, def: 0 }, { key: 'always', type: 'bool', label: 'И без чёрных полос', def: false }, { key: 'fly', type: 'bool', label: 'Вылет за край', hint: 'Эксперимент: при резком движении рвётся.', def: false }],
  init(ctx) {
    const g = this.g = ctx.gpu; this.ctx = ctx;
    this.p = { out: g.pass('вылет', FS_OUT, 'rgba16float'), edge: g.compute('край', CS_EDGE), draw: g.pass('вылет-показ', FS_OUTD, [UDAR.target('sharp')]), light: g.pass('свет-на-полосы', FS_OUTL, [UDAR.target('glow')]) };
    this.u = g.uni([1, 0, 0, 0]); this.e = g.buf(16, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC);
    this.eT = g.tex(2, 1); this.pe = g.pass('край-текстура', '@group(0) @binding(0) var<storage, read> e: array<f32, 4>;\n@fragment fn fs(v: VO) -> @location(0) vec4f { return vec4f(e[i32(v.pos.x)]); }', 'rgba16float');
  },
  resize(w, h) { this.free(); this.T = [this.g.tex(w * 0.75, h * 0.75), this.g.tex(w * 0.75, h * 0.75)]; this.i = 0; },
  free() { if (this.T) this.T.forEach((t) => t.destroy()); this.T = null; },
  // полосы есть, если фильм занимает не всю высоту или ширину плеера
  bars(f) { const y = f.view[3] * f.cont[3], x = f.view[2] * f.cont[2]; return y < 0.94 ? 1 : x < 0.94 ? 2 : 0; },
  encode(f) {
    const g = this.g, P = this.p, A = f.A, b = this.bars(f); this.has = b;
    if (!b && !this.settings.always) return false;
    if (!UDAR.shared.lit && !this.settings.inset && !this.settings.fly) return false;      // рисовать нечего: геометрия полос по умолчанию не меняется
    g.write(this.u, [this.ctx.k * (UDAR.shared.litK || 0), UDAR.A.depthK > 0.8 ? this.settings.inset / 100 : 0, 0, 0]);
    g.dispatch(f.enc, P.edge, [g.sampLin, A.depth, this.e, A.statBuf, f.F], 1); g.run(f.enc, this.pe, this.eT, [this.e]);
    if (b) {
      if (this.settings.fly) { this.i ^= 1; g.run(f.enc, P.out, this.T[this.i], [g.sampLin, this.T[this.i ^ 1], f.srcFullPrev || f.srcFull, A.flow, A.depth, f.F, A.statBuf, A.mask]);
      f.out.run('sharp', P.draw, [g.sampLin, this.T[this.i], f.F, this.u]); }
      if (UDAR.shared.lit) f.out.run('glow', P.light, [UDAR.shared.top, f.F, this.u, this.eT, g.sampLin, A.base]);
    }
    return true;
  },
  grade: {
    vec4: 1, textures: { tEdge: () => mod('frame').eT }, uniforms: () => { const m = mod('frame'); return [m.settings.inset / 100, UDAR.A.depthK > 0.8 ? 1 : 0, 0, 0]; },
    wgsl: /* wgsl *∕ `
fn grade_frame(c: vec3f, p: Px) -> vec3f {
  let y = (p.uv.y - f.cont.y) / f.cont.w; let H = U_frame[0].x * U_frame[0].y;
  let a = H * textureLoad(tEdge, vec2i(0, 0), 0).r; let b = H * textureLoad(tEdge, vec2i(1, 0), 0).r;
  let px = 1.2 / (f.vid.y * f.cont.w);
  let bar = max(1.0 - smoothstep(a - px, a + px, y), smoothstep(1.0 - b - px, 1.0 - b + px, y)) * step(0.0005, max(a, b));
  // тень предмета на полосе: приподнимает его над рамой
  let d = aDepth(p.uv).r; let near = smoothstep(0.66, 0.74, d) * smoothstep(0.018, 0.050, luma(aBase(p.uv).rgb));    // тёмный край (виньетка, прицел) над полосой не держим: выходила ступенька
  return c * (1.0 - bar * (1.0 - near)) + textureSampleLevel(tGlow, samp, p.cuv, 0.0).rgb * bar * (1.0 - near);
}`,
  },
  destroy() { this.free(); this.e.destroy(); },
});
if (window.__UDAR_TEST__) UDAR.shared0 = { net, loadWeights, Dp };
UDAR.register({
  id: 'dbg-depth', needs: ['depth'], hidden: true, title: 'Отладка: глубина', group: 'Отладка', defaultOn: false, params: [], noStrength: true,
  grade: { vec4: 1, fn: 'grade_dd', wgsl: `fn grade_dd(c: vec3f, p: Px) -> vec3f { return toLin(vec3f(aDepth(p.uv).r)); }`, uniforms: () => [0, 0, 0, 0] }, encode() { return true; },
});
UDAR.register({
  id: 'dbg-mask', hidden: true, title: 'Отладка: маски', group: 'Отладка', defaultOn: false, params: [], noStrength: true,
  grade: { vec4: 1, wgsl: `fn grade_dbg_mask(c: vec3f, p: Px) -> vec3f { let m = aMask(p.uv); let g = vec3f(luma(c)) * 0.3;
    return g + vec3f(1.0, 0.1, 0.0) * m.r + vec3f(0.0, 1.0, 0.2) * m.g + vec3f(0.0, 0.3, 1.0) * m.b + vec3f(0.3, 0.0, 0.3) * m.a * 0.6; }`, uniforms: () => [0, 0, 0, 0] },
  encode() { return true; },
});

})(); } catch (e) { console.error('[Удар] light:', e); }
// ---------------------------------------------------------------------- модуль: phys
try { (function () {
// «Удар», phys.js: огонь-жидкость, искры, свет взрыва, бас.
// Фильм задаёт начальные условия (где горит, цвет, скорость), дальше считает видеокарта: Навье — Стокс на сетке холста вместе с чёрными полосами.
// Порядок на кадр: разбор огня (compute 320×N + плитки 48×N) → решение на CPU, что из тёплого действительно горит (мерцание, ход цвета) →
// скорость, давление → перенос цвета и температуры → искры → рисование в накопитель кадра (линейный свет) и в карту смещений.
(() => {
  'use strict';
  const SW = 320, TW = 48, GW = 256, DW = 640, NP = 2048, JAC = 12;
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };

  // ---------- WGSL ----------
  const COMMON = /* wgsl *∕ `
struct U {
  view: vec4f,                                             // прямоугольник картинки в холсте, uv: x0, y0, x1, y1
  asp: f32, dt: f32, t: f32, rst: f32,                     // пропорции холста, шаг, время, обнулить
  fire: f32, bars: f32, inside: f32, cap: f32,             // сила, в полосах, поверх картинки, потолок яркости
  cool: f32, buoy: f32, vort: f32, turb: f32,
  burst: vec4f,                                            // центр (H), радиус (H), сила: только в кадр рождения взрыва
  cam: vec2f, spark: f32, smoke: f32,                      // движение камеры (H/с), доля искр
  fr: f32, gate: f32, hdr: f32, frag: f32,                 // gate: после склейки пламя в полосах держится только у горячего края нового плана
  lc: vec2f, sm: f32, pad3: f32, pad4: array<vec4f, 3>,           // lc: откуда светит взрыв сейчас, H
  px: vec4f,                                               // x: доля искр взрыва (гаснет за ~6 кадров)
                                                           // y: пикселей видео в одной высоте холста, z: высота холста, px
  bl: vec4f,                                               // последний взрыв: центр (H), радиус (H), сила
  bt: vec4f,                                               // его ход: время с начала, вспышка света, напор газа, _
};
fn enc(c: vec3f) -> vec3f { let x = max(c, vec3f(0.0)); return select(1.055 * pow(x, vec3f(1.0 / 2.4)) - 0.055, x * 12.92, x <= vec3f(0.0031308)); }
fn luma(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
// излучение чёрного тела (приближение Вина) относительно исходного: B(λ, τT0)/B(λ, T0), T0 = 1900 К, λ = 610/550/465 нм.
// 14388 мкм·К / (λ·T0) = 12.4 / 13.8 / 16.3: синий гаснет первым, потом зелёный, поэтому остывающее пламя само краснеет
fn wien(tau: f32) -> vec3f { return exp(-vec3f(12.4, 13.8, 16.3) * (1.0 / clamp(tau, 0.05, 1.3) - 1.0)); }
fn hash4(s: vec4u) -> vec4f {
  var v = s * 1664525u + 1013904223u;
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  v = v ^ (v >> vec4u(16u));
  v.x += v.y * v.w; v.y += v.z * v.x; v.z += v.x * v.y; v.w += v.y * v.z;
  return vec4f(v >> vec4u(8u)) / 16777216.0;
}
`;
  const NEAR = /* wgsl *∕ `
// рядом с недавним взрывом (0..1): там газ остывает медленнее, и шар на глазах вырастает за границы снятого
fn nearBlast(P: vec2f) -> f32 { let d = (P - u.bl.xy) / max(2.4 * u.bl.z, 1e-3); return u.sm * u.bt.z * exp(-dot(d, d)); }
`;
  const VS = /* wgsl *∕ `
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  var o: VO; o.pos = vec4f(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0); o.uv = p; return o;
}`;

  // 1) классы пикселя: L (sRGB), оранжевая кайма пламени, белое или жёлтое ядро, мелкие перепады (текст, решётки)
  const CS_RAW = COMMON + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var outT: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = vec2f(textureDimensions(outT));
  if (any(vec2f(id.xy) >= n)) { return; }
  let uv = (vec2f(id.xy) + 0.5) / n;
  let e = 0.25 / n;
  let a = textureSampleLevel(src, samp, uv + e * vec2f(-1.0, -1.0), 0.0).rgb;
  let b = textureSampleLevel(src, samp, uv + e * vec2f(1.0, -1.0), 0.0).rgb;
  let c = textureSampleLevel(src, samp, uv + e * vec2f(-1.0, 1.0), 0.0).rgb;
  let d = textureSampleLevel(src, samp, uv + e * vec2f(1.0, 1.0), 0.0).rgb;
  let s = enc((a + b + c + d) * 0.25);
  let L = luma(s);
  let warm = smoothstep(-0.02, 0.03, s.g - s.b) * smoothstep(0.22, 0.34, s.g / max(s.r, 0.01)) * (1.0 - smoothstep(0.94, 1.0, s.g / max(s.r, 0.01)));
  let rim = smoothstep(0.55, 0.72, s.r) * smoothstep(0.20, 0.34, s.r - s.b) * warm;
  // раскалённое тело с таким отношением G/R не бывает без синего: чистый жёлтый это краска, такси, мультфильм
  let core = smoothstep(0.86, 0.94, min(s.r, s.g)) * smoothstep(-0.03, 0.01, s.r - s.b) * smoothstep(0.22, 0.42, s.b);
  // в альфе ход цвета: G/R. У пламени он растёт вместе с яркостью (закон Планка), у лампы, ткани и заката нет
  textureStore(outT, id.xy, vec4f(L, rim, core, s.g / max(s.r, 0.02)));
}`;

  // 2) плитка: сколько каймы и ядра, контраст, движение (лучший сдвиг из 5×5) и остаток после него: пламя нельзя объяснить сдвигом, лампу и закат можно
  const CS_TILE = COMMON + /* wgsl *∕ `
@group(0) @binding(0) var cur: texture_2d<f32>;
@group(0) @binding(1) var prv: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> o: array<vec4f>;
@group(0) @binding(3) var<uniform> g: vec4u;               // плиток по x, по y
@compute @workgroup_size(4, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= g.x || id.y >= g.y) { return; }
  let dim = vec2i(textureDimensions(cur));
  let a = vec2i(vec2f(id.xy) * vec2f(dim) / vec2f(g.xy));
  let N = 7;
  var m = vec4f(0.0);
  var L: array<f32, 49>;
  var lit = 0.0; var h = vec4f(0.0); var h2 = 0.0;
  for (var i = 0; i < 49; i++) {
    let v = textureLoad(cur, min(a + vec2i(i % N, i / N), dim - 1), 0);
    m += v; L[i] = v.x;
    let w = max(v.y, v.z); lit += w; h += w * vec4f(v.x, v.w, v.x * v.w, v.x * v.x); h2 += w * v.w * v.w;
  }
  var ed = 0.0;                                            // доля резких перепадов между соседями: титры, решётки, схемы
  for (var i = 0; i < 48; i++) { if (i % N < 6) { ed += smoothstep(0.22, 0.4, abs(L[i] - L[i + 1])); } }
  ed /= 42.0;
  m /= 49.0;
  var con = 0.0;
  for (var i = 0; i < 49; i++) { con += abs(L[i] - m.x); }
  con /= 49.0;
  var best = 1e9; var bs = vec2i(0); var zero = 0.0;
  for (var sy = -3; sy <= 3; sy++) { for (var sx = -3; sx <= 3; sx++) {
    let sh = vec2i(sx, sy) * 2;
    var sad = 0.0;
    for (var i = 0; i < 49; i += 2) {
      sad += abs(L[i] - textureLoad(prv, clamp(a + vec2i(i % N, i / N) - sh, vec2i(0), dim - 1), 0).x);
    }
    sad = sad / 25.0;
    if (sx == 0 && sy == 0) { zero = sad; }
    let pen = sad + 0.002 * length(vec2f(sh));
    if (pen < best) { best = pen; bs = sh; }
  } }
  let k = id.y * g.x + id.x;
  o[k * 4u] = vec4f(m.y, m.z, ed, con);
  o[k * 4u + 2u] = h / 49.0;
  o[k * 4u + 3u] = vec4f(h2 / 49.0, lit / 49.0, m.x, 0.0);
  o[k * 4u + 1u] = vec4f(zero, best, vec2f(bs) / f32(dim.y));   // сдвиг в долях высоты видео за кадр
}`;

  // 3) топливо: цвет плёнки (выбитые каналы разогнаны: настоящая яркость ядра выше белого) и маска горения
  const CS_SEED = COMMON + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
@group(0) @binding(2) var raw: texture_2d<f32>;
@group(0) @binding(3) var conf: texture_2d<f32>;
@group(0) @binding(4) var outT: texture_storage_2d<rgba16float, write>;
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = vec2f(textureDimensions(outT));
  if (any(vec2f(id.xy) >= n)) { return; }
  let uv = (vec2f(id.xy) + 0.5) / n;
  let c = textureSampleLevel(src, samp, uv, 0.0).rgb;
  let k = textureLoad(raw, id.xy, 0);
  let cf = textureSampleLevel(conf, samp, uv, 0.0).x;
  let clip = smoothstep(vec3f(0.80), vec3f(1.0), c);
  let hot = c * (1.0 + clip * vec3f(2.2, 1.6, 0.9));
  textureStore(outT, id.xy, vec4f(hot, clamp(max(k.y, k.z) * smoothstep(0.05, 0.75, cf), 0.0, 1.0)));
}`;

  // край кадра: сколько огня у рамы вдоль каждой стороны, сразу размытое на три ширины (редкие выборки давали в полосе «расчёску»)
  // строки: верх, низ, левый, правый край; x, y, z: ширина 0,03 / 0,09 / 0,2 стороны, w: горячее в новом кадре без решения судьи
  const CS_RIM = COMMON + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var seedT: texture_2d<f32>;
@group(0) @binding(2) var raw: texture_2d<f32>;
@group(0) @binding(3) var outT: texture_storage_2d<rgba16float, write>;
@group(0) @binding(4) var src: texture_2d<f32>;
@group(0) @binding(5) var conf: texture_2d<f32>;
@compute @workgroup_size(8, 4) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = f32(textureDimensions(outT).x); let c = (f32(id.x) + 0.5) / n; let far = (id.y & 1u) == 1u;
  var e = vec4f(0.0); var w = vec4f(0.0); var A = vec3f(0.0); var B = vec3f(0.0); var wa = 1e-3; var wb = 1e-3;
  for (var k = -24; k <= 24; k++) {
    let x = f32(k) * 0.008; let t = c + x; if (t < 0.0 || t > 1.0) { continue; }
    let q = select(vec2f(t, select(0.02, 0.98, far)), vec2f(select(0.02, 0.98, far), t), id.y > 1u);
    let q1 = select(vec2f(t, select(0.006, 0.994, far)), vec2f(select(0.006, 0.994, far), t), id.y > 1u);
    let a = textureSampleLevel(seedT, samp, q, 0.0).a; let h = textureSampleLevel(raw, samp, q, 0.0);
    let g = vec4f(max(1.0 - abs(x) / 0.03, 0.0), exp(-x * x / 0.0040), exp(-x * x / 0.018), exp(-x * x / 0.0008));
    e += g * vec4f(a, a, a, max(h.y, h.z)); w += g;
    let s = textureSampleLevel(src, samp, q1, 0.0).rgb; let hot = s * smoothstep(1.3, 2.6, s.r / max(s.b, 1e-3));
    let ga = exp(-x * x / 0.0009); let gb = exp(-x * x / 0.006);
    A += ga * hot * smoothstep(0.1, 0.6, textureSampleLevel(conf, samp, q1, 0.0).x); wa += ga; B += gb * hot; wb += gb;
  }
  textureStore(outT, id.xy, e / max(w, vec4f(1e-3)));
  textureStore(outT, id.xy + vec2u(0u, 4u), vec4f(A / wa, 0.0));        // зарево подтверждённого огня
  textureStore(outT, id.xy + vec2u(0u, 8u), vec4f(B / wb, 0.0));        // то же без решения судьи: только для склейки
}`;
  const RIM = /* wgsl *∕ `
fn rimAt(q: vec2f, ov: vec2f, row: f32) -> vec4f {
  let v = abs(ov.y) > abs(ov.x);
  return textureSampleLevel(rimT, samp, vec2f(clamp(select(q.y, q.x, v), 0.004, 0.996), (select(2.5, 0.5, v) + select(0.0, 1.0, select(ov.x, ov.y, v) > 0.0) + row) / 12.0), 0.0);
}`;
  // выборка топлива для точки холста: внутри картинки как есть, в полосе зеркально от края и слабее с расстоянием
  const SEEDAT = RIM + /* wgsl *∕ `
struct SD { c: vec3f, m: f32, vf: vec2f, ins: f32, tc: f32, seam: f32, hot: f32 };
fn seedAt(uv: vec2f) -> SD {
  let sz = u.view.zw - u.view.xy;
  let q = (uv - u.view.xy) / sz;
  let cl = clamp(q, vec2f(0.0), vec2f(1.0));
  let over = (q - cl) * sz * vec2f(u.asp, 1.0);            // насколько вышли за край, H
  let d = length(over);
  let jz = textureSampleLevel(noi, rep, uv * vec2f(u.asp, 1.0) * 3.1 + vec2f(0.11, 0.7) * u.t, 0.0).xy;
  let mir = clamp(cl - (q - cl) + jz * min(d * 0.5, 0.05), vec2f(0.0), vec2f(1.0));
  let s = textureSampleLevel(seedT, samp, mir, 0.0);
  let cf = textureSampleLevel(conf, samp, cl, 0.0);
  var r: SD;
  r.c = s.rgb; r.ins = select(0.0, 1.0, d <= 0.0);
  r.m = s.a; r.tc = 1.0; r.seam = 0.0; r.hot = 1.0;
  if (d > 0.0) {
    // в полосе продолжается и слабое зарево рядом с огнём: иначе на стыке видна ступенька. Дальше от края топливо холоднее, граница рваная
    let warm = smoothstep(0.015, 0.10, s.r) * smoothstep(1.3, 2.2, s.r / max(s.b, 1e-3)) * smoothstep(0.2, 0.7, cf.x);
    let z = textureSampleLevel(noi, rep, uv * vec2f(u.asp, 1.0) * 1.9 + vec2f(0.23, 0.9) * u.t, 0.0).x + 0.5 * textureSampleLevel(noi, rep, uv * vec2f(u.asp, 1.0) * 4.7 + vec2f(-0.4, 1.7) * u.t, 0.0).z;
    let D = d / (0.16 * (1.0 + 1.5 * u.bt.z) * (1.0 + clamp(0.8 * z, -0.6, 0.6)));
    r.m = max(s.a, warm * (1.0 - smoothstep(0.1, 0.6, D))) * (1.0 - smoothstep(0.55, 1.0, D));
    // в полосе горит только там, где горит сам край кадра: иначе зеркало вешает в полосе оторванные языки
    // край берём размыто вдоль рамы и с дрожанием, чем дальше от рамы, тем шире: без этого пламя режется столбиками
    let R = rimAt(q + (jz.x + jz.y) * min(1.2 * d, 0.09), over, 0.0);
    let eg = mix(mix(R.x, R.y, smoothstep(0.0, 0.05, d)), R.z, smoothstep(0.05, 0.16, d));
    r.hot = smoothstep(0.08, 0.35, R.w);
    r.m *= smoothstep(0.03, 0.30 - 0.14 * u.bt.z, eg + 0.5 * warm * (1.0 - smoothstep(0.0, 0.03, d)));
    r.tc = 1.0 - 0.22 * D * D; r.seam = exp(-d * d * 3500.0);
  }
  r.vf = cf.yz * 4.0;
  return r;
}
`;

  // 4) скорость: перенос, плавучесть, завихрённость, тяга к движению в кадре. (u, v, горячий газ, дым), H/с
  const CS_VEL = COMMON + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> u: U;
@group(0) @binding(2) var velT: texture_2d<f32>;
@group(0) @binding(3) var seedT: texture_2d<f32>;
@group(0) @binding(4) var conf: texture_2d<f32>;
@group(0) @binding(5) var noi: texture_2d<f32>;
@group(0) @binding(6) var rep: sampler;
@group(0) @binding(7) var outT: texture_storage_2d<rgba16float, write>;
@group(0) @binding(8) var rimT: texture_2d<f32>;
${SEEDAT}
fn L(p: vec2i) -> vec4f { return textureLoad(velT, clamp(p, vec2i(0), vec2i(textureDimensions(velT)) - 1), 0); }
fn curl(p: vec2i) -> f32 { return (L(p + vec2i(1, 0)).y - L(p - vec2i(1, 0)).y) - (L(p + vec2i(0, 1)).x - L(p - vec2i(0, 1)).x); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = vec2f(textureDimensions(outT));
  if (any(vec2f(id.xy) >= n)) { return; }
  let p = vec2i(id.xy);
  let uv = (vec2f(id.xy) + 0.5) / n;
  let ia = vec2f(1.0 / u.asp, 1.0);
  if (u.rst > 0.5) { let s0 = seedAt(uv); if (u.rst < 1.5 || s0.ins > 0.5) { textureStore(outT, p, vec4f(0.0, 0.0, s0.m, 0.0)); return; } }   // 2: новый план, в полосах догорает прежний газ
  let v0 = L(p).xy + u.cam;
  let mid = textureSampleLevel(velT, samp, uv - 0.5 * u.dt * v0 * ia, 0.0).xy + u.cam;
  var q = textureSampleLevel(velT, samp, uv - u.dt * mid * ia, 0.0);
  let s = seedAt(uv);
  // завихрённость (Fedkiw, Stam, Jensen 2001): возвращает мелкие вихри, которые съедает сетка
  let w = curl(p) * n.y * 0.5;
  let gr = vec2f(abs(curl(p + vec2i(1, 0))) - abs(curl(p - vec2i(1, 0))), abs(curl(p + vec2i(0, 1))) - abs(curl(p - vec2i(0, 1))));
  let N = gr / (length(gr) + 1e-4);
  var v = q.xy + u.dt * u.vort * vec2f(N.y, -N.x) * w * 0.02;
  let T = max(q.z * exp(-u.dt * 1.1), s.m);
  v.y -= u.dt * u.buoy * T;
  // мелкое волнение воздуха у пламени: без него столб поднимается ровной колонной
  let P = uv * vec2f(u.asp, 1.0);
  let z = textureSampleLevel(noi, rep, P * 1.6 + vec2f(0.13, 0.37) * u.t, 0.0).xy + textureSampleLevel(noi, rep, P * 3.7 - vec2f(0.21, -0.55) * u.t, 0.0).zw;
  v += u.dt * u.turb * z * T;
  v = mix(v, s.vf + vec2f(0.0, -0.25 * u.buoy * 0.3), s.m * s.ins * 0.25);
  // взрыв: толчок наружу
  if (u.burst.w > 0.0) {
    let d = P - u.burst.xy; let r = length(d);
    v += d / max(r, 1e-3) * u.burst.w * 1.6 * smoothstep(0.0, u.burst.z * 0.4, r) * exp(-r * r / (u.burst.z * u.burst.z * 2.0));
  }
  v *= exp(-u.dt * 0.7);
  let sp = length(v);
  v *= min(1.0, 3.0 / max(sp, 1e-3));
  let smoke = clamp(q.w * exp(-u.dt * 0.45) + u.dt * 1.6 * s.m, 0.0, 1.0);
  textureStore(outT, p, vec4f(v, T, smoke));
}`;
  // 5) дивергенция с источником: горящий газ расширяется
  const CS_DIV = COMMON + /* wgsl *∕ `
@group(0) @binding(0) var velT: texture_2d<f32>;
@group(0) @binding(1) var outT: texture_storage_2d<r32float, write>;
fn L(p: vec2i) -> vec4f { return textureLoad(velT, clamp(p, vec2i(0), vec2i(textureDimensions(velT)) - 1), 0); }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = vec2f(textureDimensions(outT));
  if (any(vec2f(id.xy) >= n)) { return; }
  let p = vec2i(id.xy);
  let d = 0.5 * (L(p + vec2i(1, 0)).x - L(p - vec2i(1, 0)).x + L(p + vec2i(0, 1)).y - L(p - vec2i(0, 1)).y);
  let T = L(p).z;
  textureStore(outT, p, vec4f(d - 1.2 * smoothstep(0.75, 1.0, T) / n.y, 0.0, 0.0, 0.0));
}`;
  const CS_JAC = /* wgsl *∕ `
@group(0) @binding(0) var pT: texture_2d<f32>;
@group(0) @binding(1) var dT: texture_2d<f32>;
@group(0) @binding(2) var outT: texture_storage_2d<r32float, write>;
fn P(p: vec2i) -> f32 { let n = vec2i(textureDimensions(pT)); if (any(p < vec2i(0)) || any(p >= n)) { return 0.0; } return textureLoad(pT, p, 0).x; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (any(p >= vec2i(textureDimensions(outT)))) { return; }
  textureStore(outT, p, vec4f((P(p + vec2i(1, 0)) + P(p - vec2i(1, 0)) + P(p + vec2i(0, 1)) + P(p - vec2i(0, 1)) - textureLoad(dT, p, 0).x) * 0.25, 0.0, 0.0, 0.0));
}`;
  const CS_PROJ = /* wgsl *∕ `
@group(0) @binding(0) var pT: texture_2d<f32>;
@group(0) @binding(1) var velT: texture_2d<f32>;
@group(0) @binding(2) var outT: texture_storage_2d<rgba16float, write>;
fn P(p: vec2i) -> f32 { let n = vec2i(textureDimensions(pT)); if (any(p < vec2i(0)) || any(p >= n)) { return 0.0; } return textureLoad(pT, p, 0).x; }
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let p = vec2i(id.xy);
  if (any(p >= vec2i(textureDimensions(outT)))) { return; }
  // чуть сглаживаем самую высокую частоту: на совмещённой сетке давление не видит «шахматку» скорости
  let hi = vec2i(textureDimensions(velT)) - 1;
  let a4 = (textureLoad(velT, clamp(p + vec2i(1, 0), vec2i(0), hi), 0) + textureLoad(velT, clamp(p - vec2i(1, 0), vec2i(0), hi), 0) + textureLoad(velT, clamp(p + vec2i(0, 1), vec2i(0), hi), 0) + textureLoad(velT, clamp(p - vec2i(0, 1), vec2i(0), hi), 0)) * 0.25;
  let v = mix(textureLoad(velT, p, 0), a4, vec4f(0.25, 0.25, 0.0, 0.0));
  let g = 0.5 * vec2f(P(p + vec2i(1, 0)) - P(p - vec2i(1, 0)), P(p + vec2i(0, 1)) - P(p - vec2i(0, 1)));
  textureStore(outT, p, vec4f(v.xy - g, v.zw));
}`;

  // 6) перенос цвета плёнки и температуры на мелкой сетке: Catmull — Rom, мелкие вихри из заранее посчитанного безвихревого шума (идея Wavelet Turbulence, Kim 2008)
  const CS_DYE = COMMON + NEAR + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> u: U;
@group(0) @binding(2) var velT: texture_2d<f32>;
@group(0) @binding(3) var dyeT: texture_2d<f32>;
@group(0) @binding(4) var seedT: texture_2d<f32>;
@group(0) @binding(5) var conf: texture_2d<f32>;
@group(0) @binding(6) var noi: texture_2d<f32>;
@group(0) @binding(7) var rep: sampler;
@group(0) @binding(8) var outT: texture_storage_2d<rgba16float, write>;
@group(0) @binding(9) var rimT: texture_2d<f32>;
${SEEDAT}
fn cr(uv: vec2f, n: vec2f) -> vec4f {
  let x = uv * n - 0.5; let i = floor(x); let f = x - i;
  let w0 = f * (-0.5 + f * (1.0 - 0.5 * f)); let w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  let w2 = f * (0.5 + f * (2.0 - 1.5 * f)); let w3 = f * f * (-0.5 + 0.5 * f);
  let w12 = w1 + w2; let o = w2 / w12;
  let t0 = (i - 0.5) / n; let t1 = (i + 0.5 + o) / n; let t3 = (i + 2.5) / n;
  var r = textureSampleLevel(dyeT, samp, t1, 0.0) * w12.x * w12.y;
  r += textureSampleLevel(dyeT, samp, vec2f(t0.x, t1.y), 0.0) * w0.x * w12.y + textureSampleLevel(dyeT, samp, vec2f(t3.x, t1.y), 0.0) * w3.x * w12.y;
  r += textureSampleLevel(dyeT, samp, vec2f(t1.x, t0.y), 0.0) * w12.x * w0.y + textureSampleLevel(dyeT, samp, vec2f(t1.x, t3.y), 0.0) * w12.x * w3.y;
  let W = w12.x * w12.y + w0.x * w12.y + w3.x * w12.y + w12.x * w0.y + w12.x * w3.y;
  let a = textureLoad(dyeT, clamp(vec2i(i), vec2i(0), vec2i(n) - 1), 0); let b = textureLoad(dyeT, clamp(vec2i(i) + 1, vec2i(0), vec2i(n) - 1), 0);
  let c = textureLoad(dyeT, clamp(vec2i(i) + vec2i(1, 0), vec2i(0), vec2i(n) - 1), 0); let d = textureLoad(dyeT, clamp(vec2i(i) + vec2i(0, 1), vec2i(0), vec2i(n) - 1), 0);
  return clamp(r / W, min(min(a, b), min(c, d)), max(max(a, b), max(c, d)));
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  let n = vec2f(textureDimensions(outT));
  if (any(vec2f(id.xy) >= n)) { return; }
  let uv = (vec2f(id.xy) + 0.5) / n;
  let s = seedAt(uv);
  let m = s.m;
  if (u.rst > 0.5 && (u.rst < 1.5 || s.ins > 0.5)) { textureStore(outT, id.xy, vec4f(s.c * step(0.02, m), m * s.ins)); return; }
  let ia = vec2f(1.0 / u.asp, 1.0);
  let P = uv * vec2f(u.asp, 1.0);
  let v = textureSampleLevel(velT, samp, uv, 0.0);
  let sp = length(v.xy);
  let z = textureSampleLevel(noi, rep, P * 5.0 + vec2f(0.07, 0.9) * u.t, 0.0).xy + 0.6 * textureSampleLevel(noi, rep, P * 11.0 + vec2f(-0.3, 1.7) * u.t, 0.0).zw;
  let vv = v.xy + u.cam + z * (0.04 + 0.16 * sp) * u.turb * 0.12;
  let bk = uv - u.dt * vv * ia;
  if (m < 0.004 && s.seam < 0.01 && max(textureSampleLevel(dyeT, samp, bk, 0.0).a, textureLoad(dyeT, id.xy, 0).a) < 0.02) { textureStore(outT, id.xy, vec4f(0.0)); return; }   // холодный воздух
  var d = cr(bk, n);
  let far = max(abs(bk - 0.5) - 0.5 + 0.5 / n, vec2f(0.0)) * n;       // из-за экрана приходит холодный воздух, а не повтор крайнего ряда
  d *= 1.0 - smoothstep(0.0, 1.5, max(far.x, far.y));
  if (u.rst > 1.5) { d.a *= s.hot; }                     // новый план: у холодного края прежний газ пропадает сразу
  if (any(uv < 2.0 / n) || any(uv > 1.0 - 2.0 / n)) { d.a = min(d.a, 0.9 * d.a); }
  // остывание: излучение ~T⁴ плюс подмешивание холодного воздуха, неравномерно
  let k = 0.55 + 0.9 * (0.5 + 0.5 * textureSampleLevel(noi, rep, P * 2.3 + vec2f(0.0, 0.6) * u.t, 0.0).z);
  let t4 = d.a * d.a * d.a * d.a;
  d.a = max(d.a - u.dt * u.cool * (1.0 - 0.45 * u.bt.z) * k * (0.35 + t4) * mix(1.0, mix(4.0, 1.1, min(1.6 * nearBlast(P), 1.0)), s.ins), 0.0);
  let a = smoothstep(0.05, 0.6, m);
  let T = mix(max(d.a, a * s.tc), a, s.seam);
  let c = mix(d.rgb, s.c, max(clamp(a / max(T, 0.05), 0.0, 1.0) * a, s.seam));
  textureStore(outT, id.xy, vec4f(c, T));
}`;

  // 6б) свечение газа: один раз на ячейку, а не на каждую выборку при рисовании
  const CS_EMIT = COMMON + /* wgsl *∕ `
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var dyeT: texture_2d<f32>;
@group(0) @binding(2) var outT: texture_storage_2d<rgba16float, write>;
// цвет: в топливе как на плёнке, при остывании уходит к чёрному телу той же силы (на плёнке ядро выбито в белое, его отношение каналов врёт)
fn glow(d: vec4f) -> vec3f {
  let x = 1.0 / clamp(d.a, 0.05, 1.3) - 1.0;
  let I = max(d.r, max(d.g, d.b));
  let white = smoothstep(0.55, 0.95, d.b / max(I, 1e-3)) * smoothstep(0.5, 1.0, I);
  let body = I * mix(d.rgb / max(I, 1e-3), vec3f(1.0, 0.46, 0.11), max(white, 0.35)) * vec3f(1.0, exp(-1.4 * x), exp(-3.9 * x));
  return min(mix(body, d.rgb, smoothstep(0.90, 0.995, d.a)) * exp(-12.4 * x) * smoothstep(0.05, 0.25, d.a), vec3f(u.cap));
}
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) id: vec3u) {
  if (any(id.xy >= textureDimensions(outT))) { return; }
  let d = textureLoad(dyeT, id.xy, 0);
  if (d.a < 0.05) { textureStore(outT, id.xy, vec4f(0.0)); return; }
  textureStore(outT, id.xy, vec4f(glow(d), d.a));
}`;

  // 7) рисование огня: прибавка сверх того, что уже есть в кадре
  const FS_FIRE = COMMON + NEAR + VS + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> u: U;
@group(0) @binding(2) var dyeT: texture_2d<f32>;
@group(0) @binding(3) var velT: texture_2d<f32>;
@group(0) @binding(4) var src: texture_2d<f32>;
@group(0) @binding(5) var conf: texture_2d<f32>;
@group(0) @binding(6) var<uniform> K: array<vec4f, 10>;      // общие данные ядра: K[5].x = потолок яркости
@group(0) @binding(7) var rimT: texture_2d<f32>;
@group(0) @binding(8) var<storage, read> st: array<f32, 32>;
fn hotc(E: vec3f) -> vec3f { let I = max(E.r, max(E.g, E.b)); return I * vec3f(1.0, mix(0.17, 0.72, smoothstep(0.25, 1.7, I)), mix(0.015, 0.36, smoothstep(0.7, 2.4, I))); }
override BAR: bool = false;
override CUT: bool = false;
${RIM}
// кадр склейки: ядро гасит обычные слои, поэтому полосы на нём (и только на нём) рисуются в слой без истории
@vertex fn vsCut(@builtin(vertex_index) i: u32) -> VO {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u)); var o: VO; o.pos = vec4f(p.x * 2.0 - 1.0, 1.0 - p.y * 2.0, 0.0, 1.0); o.uv = p;
  if (max(st[0], K[5].y) < 0.5) { o.pos = vec4f(9.0, 9.0, 0.0, 1.0); } return o; }
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let q = (i.uv - u.view.xy) / (u.view.zw - u.view.xy);
  let ins = all(q >= vec2f(0.0)) && all(q <= vec2f(1.0));
  let ov = (q - clamp(q, vec2f(0.0), vec2f(1.0))) * (u.view.zw - u.view.xy) * vec2f(u.asp, 1.0);
  // видео на экране браузер прижимает к целым пикселям (проверено снимком страницы): частично закрытых рядов нет, стык ровно по пикселю
  if (ins == BAR) { return vec4f(0.0); }
  let g = textureSampleLevel(velT, samp, i.uv, 0.0);
  // выдержка 180°: пламя смазано вдоль собственной скорости, как снятое камерой
  let st = g.xy * vec2f(1.0 / u.asp, 1.0) * (0.5 / 24.0);
  let px = 1.0 / vec2f(textureDimensions(dyeT));
  let dir = st / 6.0; let nrm = normalize(vec2f(-st.y, st.x) + 1e-6) * px * 0.7;
  let d = length(ov);
  var E = vec3f(0.0);
  if (!BAR) {
    // в самом кадре пламя не дорисовываем: оно ложилось рваными пятнами на тёмную фигуру перед огнём. Остаётся узкая кайма у полосы, чтобы стык был ровным
    let far = select(vec4f(9.0), vec4f(i.uv - u.view.xy, u.view.zw - i.uv) * vec4f(u.asp, 1.0, u.asp, 1.0), vec4f(u.view.xy, 1.0 - u.view.zw) > vec4f(0.004));
    let edge = 1.0 - smoothstep(0.0, 0.035, min(min(far.x, far.y), min(far.z, far.w)));
    if (edge <= 0.0) { return vec4f(0.0); }
    if (max(textureSampleLevel(dyeT, samp, i.uv, 0.0).a, max(textureSampleLevel(dyeT, samp, i.uv - dir * 3.0, 0.0).a, textureSampleLevel(dyeT, samp, i.uv + dir * 3.0, 0.0).a)) < 0.05) { return vec4f(0.0); }
    for (var k = 0; k < 7; k++) { E += textureSampleLevel(dyeT, samp, i.uv + dir * (f32(k) - 3.0) + nrm * f32((k & 1) * 2 - 1), 0.0).rgb; }
    let s = textureSampleLevel(src, samp, q, 0.0).rgb;
    return vec4f(max(E / 7.0 - s, vec3f(0.0)) * mix(u.inside, 1.0, min(2.0 * nearBlast(i.uv * vec2f(u.asp, 1.0)), 1.0)) * edge * u.fire, 0.0);
  }
  // за рамой: чем дальше, тем мягче и слабее, как свет вне фокуса; резкий край пламени рядом с кадром выглядит вырезанным
  let R = min(0.0022 + 0.16 * d, 0.022); let rot = 6.2832 * fract(52.9829 * fract(dot(i.pos.xy, vec2f(0.06711, 0.00584))));
  let N = select(16, 8, d < 0.008); var am = 0.0;            // у самой рамы круг в пару пикселей: восьми выборок хватает
  for (var k = 0; k < N; k++) {
    if (k == 6 && am < 0.05) { break; }
    let a = 2.39996 * f32(k) + rot; let r = R * sqrt((f32((k * 5) % N) + 0.5) / f32(N));
    let s = textureSampleLevel(dyeT, samp, i.uv + dir * (f32(k % 7) - 3.0) + vec2f(cos(a) / u.asp, sin(a)) * r, 0.0);
    am = max(am, s.a); E += s.rgb;
  }
  E /= f32(N);
  // за раму выходит только раскалённое: серый дым и куски фона, попавшие в плитку огня, дают прямой край
  { let m = max(E.r, max(E.g, E.b)); E *= max(smoothstep(1.25, 2.1, E.r / max(E.b, 1e-3)), smoothstep(0.35, 0.8, m)); }
  // у края цвет как на плёнке, дальше уходит к цвету раскалённого газа: размытая плёнка сама по себе бежевая
  E = mix(E, hotc(E), 0.6 * smoothstep(0.0, 0.07, d)) * exp(-d * mix(9.0, 5.0, u.bt.z));
  // зарево: у самой рамы полоса повторяет цвет края кадра рядом с огнём и плавно гаснет, поэтому ступеньки на стыке нет.
  // Ширина размытия постоянна: растущая с расстоянием рисует веер лучей от каждой яркой точки. Дальше 0,02 от рамы хватает готовой размытой строки
  let cl = clamp(q, vec2f(0.0), vec2f(1.0));
  let al = select(vec2f(0.0, 1.0), vec2f(1.0, 0.0), abs(ov.y) > abs(ov.x));
  var h = vec3f(0.0);
  if (d < 0.15) { h = rimAt(cl, ov, 4.0).rgb; }
  if (d < 0.02) { var n = vec3f(0.0); var ws = 0.0; for (var k = -8; k <= 8; k++) {
    let p = clamp(cl + al * f32(k) * mix(0.0012, 0.006, smoothstep(0.0, 0.03, d)), vec2f(0.003), vec2f(0.997)); let w = exp(-0.04 * f32(k * k));
    let c = textureSampleLevel(src, samp, p, 0.0).rgb;
    n += w * c * smoothstep(1.3, 2.6, c.r / max(c.b, 1e-3)) * smoothstep(0.1, 0.6, textureSampleLevel(conf, samp, p, 0.0).x); ws += w;
  } h = mix(n / ws, h, smoothstep(0.01, 0.02, d)); }
  h *= exp(-d / 0.03);
  // склейка: пока судья не ответил про новый план, у его горячего края держится зарево от самого нового кадра, прежнее пламя уходит.
  // На тёмном плане горячего края нет, и всё гаснет в тот же кадр
  let gt = select(u.gate, 1.0, CUT || K[5].y > 0.5);
  if (gt > 0.0) {
    let g = smoothstep(0.08, 0.35, rimAt(q, ov, 0.0).w); let c = rimAt(cl, ov, 8.0).rgb;
    E *= mix(1.0, g * (1.0 - gt), gt);
    h = max(h, gt * mix(c, hotc(c * 1.2), smoothstep(0.0, 0.05, d)) * exp(-d / 0.07));
  }
  let P = K[5].x; let t = min(max(E, h) * mix(min(1.0, u.fire * 1.25), u.fire, smoothstep(0.0, 0.08, d)) * u.bars, vec3f(0.97 * P));
  return vec4f(-P * log(1.0 - t / P), 0.0);
}`;

  // 7б) вспышка взрыва освещает сцену: множитель на саму картинку, поэтому видна фактура земли и стен, а не пятно поверх; чёрное остаётся чёрным
  const FS_LIT = COMMON + VS + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> u: U;
@group(0) @binding(2) var src: texture_2d<f32>;
@fragment fn fs(i: VO) -> @location(0) vec4f {
  let q = clamp((i.uv - u.view.xy) / (u.view.zw - u.view.xy), vec2f(0.0), vec2f(1.0));
  let c = textureSampleLevel(src, samp, q, 0.0).rgb;
  let d = max(length(i.uv * vec2f(u.asp, 1.0) - u.lc) - 0.7 * u.bl.z, 0.0) / (2.2 * u.bl.z + 0.08);
  return vec4f(1.0 + u.bt.y * u.fire * vec3f(1.0, 0.60, 0.27) / (1.0 + d * d) * (1.0 - smoothstep(0.25, 0.8, max(c.r, c.g))), 1.0);
}`;

  // 8) искры: рождаются там, где горит, и при взрыве; тяжесть, сопротивление воздуха из той же жидкости, остывание, полёт к зрителю
  const PST = /* wgsl *∕ `struct P { p: vec4f, v: vec4f, k: vec4f };   // (x, y, z, жар) H; (vx, vy, vz, жизнь); (размер, тяжесть, цепкость воздуха, зерно)\n`;
  const CS_SPK = COMMON + PST + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> u: U;
@group(0) @binding(2) var velT: texture_2d<f32>;
@group(0) @binding(3) var seedT: texture_2d<f32>;
@group(0) @binding(4) var noi: texture_2d<f32>;
@group(0) @binding(5) var rep: sampler;
@group(0) @binding(6) var<storage, read_write> ps: array<P>;
@compute @workgroup_size(64) fn main(@builtin(global_invocation_id) id: vec3u) {
  var a = ps[id.x];
  if (u.rst > 0.5) { a.v.w = 0.0; }
  let h = hash4(vec4u(id.x, u32(u.fr), 17u, 91u));
  let h2 = hash4(vec4u(id.x, u32(u.fr), 57u, 3u));
  if (a.v.w <= 0.0) {
    a.p.w = 0.0;
    if (u.px.x > 0.0 && h.x < 0.2 * sqrt(u.px.x) * u.frag) {
      let th = h.y * 6.2832; let cz = h.z * 1.6 - 0.6; let sr = sqrt(max(1.0 - cz * cz, 0.0));
      let sp = (0.45 + 0.75 * u.px.x) * mix(0.5, 2.4, h2.x * h2.x);
      let dir = vec3f(cos(th) * sr, sin(th) * sr - 0.25, cz * 0.55);
      let jr = u.burst.z * (0.7 + 0.5 * h2.y);                  // с поверхности огненного шара, а не из белого ядра, где их не видно
      let ja = th;
      a.p = vec4f(u.burst.xy + vec2f(cos(ja), sin(ja)) * jr, 0.0, mix(0.8, 1.05, h.z));
      a.v = vec4f(dir * sp, 0.5 + 1.8 * h2.z * h2.z);
      a.k = vec4f(mix(0.8, 2.0, h2.w * h2.w), 0.9, 0.9 + h.w, h.w);
    } else {
      let q = h.xy;
      let s = textureSampleLevel(seedT, samp, q, 0.0);
      if (s.a > 0.35 && h.z < u.spark * u.dt * mix(0.12, 1.5, 1.0 - smoothstep(0.6, 1.0, s.a))) {
        let uv = u.view.xy + q * (u.view.zw - u.view.xy);
        let va = textureSampleLevel(velT, samp, uv, 0.0).xy;
        let th = h2.x * 6.2832;
        a.p = vec4f(uv * vec2f(u.asp, 1.0), 0.0, 1.0);
        a.v = vec4f(va * mix(0.6, 1.8, h2.z) + vec2f(cos(th), sin(th) - 0.3) * 0.55 * h2.y * h2.y, (h2.z - 0.35) * 0.5, 0.7 + 2.0 * h2.w * h2.w);
        a.k = vec4f(mix(0.45, 1.6, h.w * h.w * h.w), 0.10, mix(1.5, 6.0, h2.y), h.w);
      }
    }
    ps[id.x] = a; return;
  }
  let uv = a.p.xy / vec2f(u.asp, 1.0);
  let air = textureSampleLevel(velT, samp, clamp(uv, vec2f(0.0), vec2f(1.0)), 0.0).xy;
  let z = textureSampleLevel(noi, rep, a.p.xy * 2.1 + vec2f(a.k.w * 3.0, u.t * 0.35), 0.0).xy + 0.8 * textureSampleLevel(noi, rep, a.p.xy * 6.3 + vec2f(u.t * 0.6, a.k.w * 5.0), 0.0).zw;
  let wind = vec3f(air * 0.8 + z * 0.8, 0.0);
  let nv = wind + (a.v.xyz - wind) * exp(-u.dt * a.k.z) + vec3f(0.0, a.k.y * u.dt, 0.0);
  a.v = vec4f(nv, a.v.w - u.dt);
  a.p = vec4f(a.p.xyz + nv * u.dt + vec3f(u.cam * u.dt, 0.0), max(a.p.w - u.dt * (0.05 + 0.12 * a.p.w * a.p.w * a.p.w * a.p.w), 0.0));
  if (a.p.z > 0.9 || uv.x < -0.3 || uv.x > 1.3 || uv.y > 1.3 || uv.y < -0.4) { a.v.w = 0.0; }
  ps[id.x] = a;
}`;
  const SH_SPK = COMMON + PST + /* wgsl *∕ `
@group(0) @binding(0) var<uniform> u: U;
@group(0) @binding(1) var<storage, read> ps: array<P>;
struct SO { @builtin(position) pos: vec4f, @location(0) q: vec2f, @location(1) @interpolate(flat) c: vec3f, @location(2) @interpolate(flat) hl: f32 };
fn proj(p: vec3f) -> vec3f { let s = 1.0 / (1.0 - 0.75 * clamp(p.z, -0.6, 1.0)); let c = vec2f(u.asp * 0.5, 0.5); return vec3f(c + (p.xy - c) * s, s); }
@vertex fn vs(@builtin(vertex_index) i: u32, @builtin(instance_index) k: u32) -> SO {
  var o: SO;
  let a = ps[k];
  if (a.v.w <= 0.0) { o.pos = vec4f(9.0, 9.0, 0.0, 1.0); return o; }
  let e = proj(a.p.xyz);
  let b = proj(a.p.xyz - a.v.xyz * 0.5 / 24.0);            // выдержка 180° при 24 к/с
  let d = e.xy - b.xy; let len = length(d);
  let dir = select(vec2f(1.0, 0.0), d / max(len, 1e-6), len > 1e-5);
  let r = 0.00135 * a.k.x * e.z;
  let ext = r * 3.2;
  let sx = select(-1.0, 1.0, (i & 1u) == 1u); let sy = select(-1.0, 1.0, i == 2u || i == 4u || i == 5u);
  let mid = (e.xy + b.xy) * 0.5;
  let loc = vec2f(sx * (len * 0.5 + ext), sy * ext);
  let P = mid + dir * loc.x + vec2f(-dir.y, dir.x) * loc.y;
  o.pos = vec4f(P.x / u.asp * 2.0 - 1.0, 1.0 - P.y * 2.0, 0.0, 1.0);
  o.q = loc / r; o.hl = len * 0.5 / r;
  let fade = smoothstep(0.0, 0.25, a.v.w);
  let tw = 0.75 + 0.25 * sin(u.t * (20.0 + 30.0 * a.k.w) + a.k.w * 40.0);
  // 2300 К в начале; яркость делится на длину следа: та же энергия за выдержку
  o.c = vec3f(1.0, 0.50, 0.16) * wien(a.p.w) * fade * tw * mix(3.0, 6.0, u.hdr) / sqrt(1.0 + o.hl * 0.35);
  return o;
}
@fragment fn fs(i: SO) -> @location(0) vec4f {
  let x = max(abs(i.q.x) - i.hl, 0.0);
  let t = clamp(0.5 + 0.5 * i.q.x / max(i.hl, 0.5), 0.0, 1.0);   // 0 хвост, 1 голова
  let y = i.q.y / mix(0.35, 1.0, t);
  let r2 = x * x + y * y;
  return mix(0.25, 1.15, t * t) * vec4f(i.c * (exp(-r2 * 1.1) + 0.10 * exp(-r2 * 0.28)) * u.frag, 0.0);
}`;

  // 9) карта смещений (H): фронт ударной волны и марево от градиента горячего газа
  // ---------- решение «горит или просто тёплое» (CPU, плитки) ----------
  // Возвращает уверенность по плиткам. tiles: Float32Array [кайма, ядро, перепады, контраст, sad0, sadBest, dx, dy] × n
  function makeJudge(tw, th) {
    const n = tw * th, conf = new Float32Array(n), act = new Float32Array(n), pm = new Float32Array(n), lab = new Int32Array(n), stack = new Int32Array(n);
    const J = { conf, act, blobs: [], fire: 0, center: [0.5, 0.5], radius: 0, cam: [0, 0], power: 0 };
    J.hist = []; J.rise = 0;
    J.prior = J.burnT = J.age = J.wait = J.wash = J.fire = J.show = 0;
    J.reset = () => { J.prov = null; J.hist = []; J.dv = []; J.ev = J.ev2 = J.sus = 0; J.ign = null; pm.fill(0); if (J.fire > 0.01) J.prior = J.burnT > 0.4 || J.wait > 0.2 ? 1 : 0; J.burnT = J.age = J.wait = J.wash = 0;   // горело долго или только что доказан взрыв: после склейки верим быстрее
      conf.fill(0); act.fill(0); J.fire = 0; J.power = 0; };
    J.prov = null; J.pt = 0;
    // still: первый кадр нового плана. Движения ещё нет, поэтому смотрим только на вид пятна; нужно, чтобы пламя, горевшее до склейки, не мигало
    J.step = (t, dt, boom, wit, still) => {
      lab.fill(0); J.blobs = [];
      let id = 0, tot = 0, cx = 0, cy = 0;
      const mass = (i) => Math.max(t[i * 16], t[i * 16 + 1]);
      // движение камеры: медиана сдвига по плиткам без огня с заметной фактурой
      const mx = [], my = [];
      for (let i = 0; i < n; i++) if (mass(i) < 0.05 && t[i * 16 + 3] > 0.03) { mx.push(t[i * 16 + 6]); my.push(t[i * 16 + 7]); }
      const med = (a) => a.length > 12 ? a.sort((x, y) => x - y)[a.length >> 1] : 0;
      J.cam = still ? [0, 0] : [med(mx) / dt, med(my) / dt];
      if (J.prior > 0) J.prior -= dt;
      J.age += dt; J.burnT = J.fire > 0.003 ? J.burnT + dt : 0;
      // остальной кадр: насколько он тёмный, тёплый и подвижный сам по себе
      let rr = 0, rc = 0, rn = 0, rl = 0, bright = 0; for (let i = 0; i < n; i++) { const L = t[i * 16 + 14]; if (mass(i) < 0.05) { rl += L; rn++; if (L > 0.3) bright++; if (t[i * 16 + 3] > 0.012) { rr += t[i * 16 + 5]; rc += t[i * 16 + 3]; } } }
      J.rest = rc > 0.3 ? rr / rc : 0; J.dark = rn ? rl / rn : 1; J.bright = bright / n;
      // горячее во всём кадре и насколько его прибавилось за полсекунды внутри одного плана
      let hot = 0, hotc = 0; for (let i = 0; i < n; i++) { hot += mass(i); hotc += t[i * 16 + 1]; }
      hot /= n; hotc /= n; J.time = (J.time || 0) + dt; J.hist.push([J.time, hot, hotc]); while (J.hist.length > 2 && J.time - J.hist[0][0] > 0.55) J.hist.shift();
      let h0 = 1, c0 = 1; for (const h of J.hist) { h0 = Math.min(h0, h[1]); c0 = Math.min(c0, h[2]); }
      J.hot = hot; J.hotc = hotc; J.rise = hot - h0; J.risec = hotc - c0;
      const want = new Float32Array(n), up = new Float32Array(n).fill(0.16);
      for (let s = 0; s < n; s++) {
        if (lab[s] || mass(s) < 0.05) continue;
        id++; let sp = 0; stack[sp++] = s; lab[s] = id;
        const b = { id, n: 0, rim: 0, core: 0, edge: 0, con: 0, res: 0, cw: 0, lv: 0, h: [0, 0, 0, 0, 0, 0], L: 0, w: 0, x: 0, y: 0, cells: [] };
        while (sp) {
          const i = stack[--sp], x = i % tw, y = (i / tw) | 0, m = mass(i), o = i * 16;
          b.n++; b.rim += t[o]; b.core += t[o + 1]; b.edge += t[o + 2] * m; b.con += t[o + 3] * m; b.res += t[o + 5] * m * (t[o + 3] + 0.002); b.cw += m * (t[o + 3] + 0.002); b.w += m; b.lv += t[o] * sstep(0.025, 0.06, t[o + 5]); b.h[0] += t[o + 8]; b.h[1] += t[o + 9]; b.h[2] += t[o + 10]; b.h[3] += t[o + 11]; b.h[4] += t[o + 12]; b.h[5] += t[o + 13]; b.L += t[o + 14]; b.x += x * m; b.y += y * m; b.cells.push(i);
          for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]]) {
            const X = x + dx, Y = y + dy; if (X < 0 || Y < 0 || X >= tw || Y >= th) continue;
            const j = Y * tw + X; if (!lab[j] && mass(j) >= 0.05) { lab[j] = id; stack[sp++] = j; }
          }
        }
        b.res /= b.cw; b.con /= b.w; b.edge /= b.w; b.lv /= b.rim + 0.01; b.x /= b.w; b.y /= b.w;
        const W = b.h[5] + 1e-6, mL = b.h[0] / W, mG = b.h[1] / W;
        b.sL = Math.sqrt(Math.max(b.h[3] / W - mL * mL, 0)); b.sG = Math.sqrt(Math.max(b.h[4] / W - mG * mG, 0));
        b.corr = (b.h[2] / W - mL * mG) / (b.sL * b.sG + 1e-4); b.mL = mL; b.mG = mG; b.L /= b.n;
        // кольцо вокруг пятна: пламя светлее окружения
        let rs = 0, rn = 0; for (const i of b.cells) { const x = i % tw, y = (i / tw) | 0; for (const [dx, dy] of [[2, 0], [-2, 0], [0, 2], [0, -2]]) { const X = x + dx, Y = y + dy, j = Y * tw + X; if (X >= 0 && Y >= 0 && X < tw && Y < th && lab[j] !== id && mass(j) < 0.05) { rs += t[j * 16 + 14]; rn++; } } }
        b.ring = rn ? rs / rn : 0.5; b.open = rn;
        // расширение от центра: средняя радиальная скорость каймы, высот кадра в секунду
        let dv = 0, dw = 0; for (const i of b.cells) { const X = i % tw - b.x, Y = ((i / tw) | 0) - b.y, R = Math.hypot(X, Y), m = mass(i); if (R > 0.8) { dv += m * ((t[i * 16 + 6] - J.cam[0] * dt) * X + (t[i * 16 + 7] - J.cam[1] * dt) * Y) / R; dw += m; } }
        b.div = dw ? dv / dw / dt : 0;
        // уже доказанный взрыв: дальше держим его и на свету, пока пятно остаётся похожим на пламя (темнота кадра и дрожание не нужны)
        let pr = 0; for (const i of b.cells) pr = Math.max(pr, pm[i]);
        b.hold = sstep(0.6, 0.8, b.corr) * sstep(0.05, 0.09, b.sL) * sstep(0.12, 0.22, b.mL - b.ring) * (1 - sstep(0.1, 0.2, b.edge));
        b.hold *= sstep(0.004, 0.012, b.res); if (pr > 0.5) { const q = b.res > 0.02 ? 1 : pr * Math.exp(-dt / 1.2); for (const i of b.cells) pm[i] = q; b.proof = 1; }
        b.score = Math.max(J.score(b), b.proof ? b.hold : 0);
        // пятно, которое уже горит, поджигает новые свои плитки сразу; мелкое (фонарь, вспышка оружия) доказывает дольше
        let lit = 0; for (const i of b.cells) lit = Math.max(lit, act[i] * Math.min(1, mass(i) * 3)); b.lit = lit;
        const tu = b.proof ? 0.05 : J.prior > 0 ? 0.09 : (b.w > 40 ? 0.14 : b.w > 12 ? 0.25 : 0.5) * (J.rest > 1.4 ? 3 : 1) * (J.age < 0.4 ? 2.5 : 1);   // горело до склейки: верим быстрее, секунду
          // весь кадр летит: доказательств нужно больше
        for (const i of b.cells) { want[i] = Math.max(b.score, b.score > 0.05 && lit > 0.5 ? lit * 0.97 : 0); up[i] = tu; if (lit > 0.5 && b.score > 0.2 && act[i] < lit * 0.9) act[i] = lit * 0.9; }
        J.blobs.push(b);
      }
      if (still) {
        J.prov = new Float32Array(n); J.pt = 0; let q = 0;
        for (const b of J.blobs) { const s = J.look(b); if (s > 0.3) for (const i of b.cells) { J.prov[i] = sstep(0.3, 0.5, s); q += J.prov[i] * mass(i); } }
        if (q < 1 || J.blobs.some((b) => b.w > 0.09 * n && b.core > 0.93 * b.w)) J.prov = null;
        act.fill(0); conf.fill(0); if (J.prov) conf.set(J.prov); J.show = J.prov ? q / n : 0; J.fire = 0; return J;
      }
      if (J.prov && ((J.pt += dt) > 0.25 || J.wash > 0)) J.prov = null; const pf = 1 - sstep(0.12, 0.25, J.pt);
      // монтажная засветка: большое почти сплошь выбитое пятно. У огня такого размера всегда есть оранжевая кайма (замер: огонь до 0,90, засветка 0,94-0,99)
      J.wash = J.blobs.some((b) => b.w > 0.09 * n && b.core > 0.93 * b.w && !b.proof) ? 0.4 : Math.max(0, J.wash - dt);
      if (J.wash > 0) { want.fill(0); J.ev = J.ev2 = 0; J.burnT = 0; } else birth(t, dt, wit, want, up);
      J.fire = 0; let pw = 0, sh = 0;
      for (let i = 0; i < n; i++) {
        const k = want[i] > act[i] ? 1 - Math.exp(-dt / up[i]) : 1 - Math.exp(-dt / (want[i] > 0 || mass(i) > 0.05 ? 1.0 : 0.25));
        act[i] += (want[i] - act[i]) * k;
        if (boom && want[i] > 0.4) act[i] = Math.max(act[i], 0.6);
        conf[i] = sstep(0.45, 0.62, act[i]);
        const m = mass(i) * conf[i]; if (J.prov) conf[i] = Math.max(conf[i], J.prov[i] * pf); sh += mass(i) * conf[i]; tot += m; cx += (i % tw + 0.5) * m; cy += (((i / tw) | 0) + 0.5) * m; pw += m * t[i * 16 + 5];
      }
      J.fire = tot / n; J.show = sh / n; if (tot > 0.01) J.center = [cx / tot / tw, cy / tot / th];
      J.radius = Math.sqrt(tot / Math.PI) / th; J.power = pw / Math.max(tot, 0.01);
      return J;
    };
    // Рождение взрыва узнаётся по поведению, а не по темноте кадра: за полсекунды внутри плана появилось добела раскалённое пятно,
    // которого не было; остальной кадр стоит; пятно ярче окружения и расширяется от центра, форма кипит.
    // Свидетель: вспышка в кадре вместе с ударом в басу (window.__kaSnd). Копится два-три кадра: один кадр ничего не доказывает.
    function birth(t, dt, wit, want, up) {
      for (let i = 0; i < n; i++) if (t[i * 16] < 0.02 && t[i * 16 + 1] < 0.02) pm[i] *= Math.exp(-dt / 0.4);
      const b = J.blobs.reduce((x, y) => (!x || y.w > x.w ? y : x), null); J.wait = Math.max(0, J.wait - dt);
      if (!b || b.w < 3) { J.dv = []; J.ev *= 0.7; J.ev2 *= 0.9; return; }
      J.dv.push(b.div); if (J.dv.length > 3) J.dv.shift(); const d3 = J.dv.reduce((x, y) => x + y, 0) / 3;
      // только в тёмном кадре: днём за взрыв сходила рыжая улица на солнце, а у настоящего пламени (ракета) полосы выходили бурыми комками и на кадр ложилась пелена
      const sure = 1 - sstep(0.22, 0.32, J.dark);
      const e = sure * sstep(0.45, 0.65, J.rise / Math.max(J.hot, 1e-3)) * Math.max(sstep(0.008, 0.02, J.risec), sstep(0.015, 0.03, J.rise) * sstep(0.003, 0.006, J.risec)) * sstep(0.10, 0.14, b.sL) * sstep(0.7, 0.85, b.corr)
        * sstep(0.15, 0.25, b.mL - b.ring) * sstep(0.10, 0.22, b.core / b.w) * (1 - sstep(0.92, 0.97, b.core / b.w)) * (1 - sstep(0.04, 0.12, b.edge)) * (1 - sstep(0.6, 1.0, J.rest));
      const q = b.res / (b.con + 1e-4), boil = sstep(0.02, 0.04, b.res) * sstep(0.35, 0.6, q) * sstep(0.25, 0.45, b.lv) * sstep(0.05, 0.12, Math.max(b.div, d3));
      J.sus = e > 0.6 ? J.sus + dt : 0;
      J.ev = J.ev * Math.pow(0.75, dt * 24) + e * Math.max(boil, sstep(0.25, 0.4, d3), wit && J.sus > 0.12 ? 1 : 0) * dt * 24;
      // дальний или медленный взрыв: расширение на плитках не видно, но форма кипит, а пятно всё растёт. Доказывается вчетверо дольше
      J.ev2 = J.ev2 * Math.pow(0.92, dt * 24) + e * sstep(0.02, 0.032, b.res) * sstep(0.35, 0.5, q) * sstep(0.03, 0.15, b.lv) * dt * 24;
      if ((J.ev < 0.9 && J.ev2 < 3) || J.wait > 0) return;
      J.wait = 1.2;
      for (const i of b.cells) { pm[i] = 1; act[i] = Math.max(act[i], 0.8); want[i] = Math.max(want[i], 0.8); up[i] = 0.05; } b.proof = 1;
      J.ign = { x: (b.x + 0.5) / tw, y: (b.y + 0.5) / th, power: clamp(0.35 + 3 * J.risec, 0.35, 1), r: Math.sqrt(b.w / Math.PI) / th };
    }
    // Пороги по замерам: огонь (Sintel) против заката, ламп, рыжих волос, пустыни, голограмм, драки роботов и титров (Sintel, Tears of Steel)
    J.look = (b) => sstep(0.6, 0.85, b.corr) * sstep(0.05, 0.10, b.sL) * sstep(0.02, 0.10, b.core / b.w) * (1 - sstep(0.92, 0.97, b.core / b.w))
      * sstep(0.25, 0.42, b.mL - b.ring) * (1 - sstep(0.04, 0.12, b.edge)) * (1 - sstep(0.18, 0.2, J.dark)) * (1 - sstep(0.12, 0.18, J.bright));
    J.score = (b) => sstep(0.7, 1.3, b.res / (b.con + 1e-4)) * sstep(0.04, 0.075, b.res)   // форма меняется, сдвигом не объяснить
      * sstep(0.6, 0.85, b.corr) * sstep(0.05, 0.10, b.sL)      // ярче = желтее, и перепад яркости внутри большой
      * sstep(0.02, 0.10, b.core / b.w) * (1 - sstep(0.92, 0.97, b.core / b.w))   // есть добела раскалённое ядро, но не сплошь белое пятно (засветка, переход)
      * sstep(0.5, 0.75, b.lv)                                  // меняется почти вся кайма, а не один край
      * sstep(0.25, 0.42, b.mL - b.ring) * (1 - sstep(0.04, 0.12, b.edge))
      * (1 - sstep(0.18, 0.2, J.dark)) * (1 - sstep(0.12, 0.18, J.bright));   // остальной кадр тёмный: на полных фильмах так отсекаются закаты и проезды в тёплом свете (днём огонь не продолжаем)
    return J;
  }

  // ---------- движок: один на все фишки файла ----------
  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [-1, -1], [1, -1], [-1, 1]];
  const M = {};                                            // фишки по короткому имени
  const E = { after: [], live: 0, f: 0, gen: 0 };
  const PAR = { cool: 1.0, buoy: 2.6, vort: 6, turb: 2.2 };
  const k = (id) => (M[id] && M[id]._ok && M[id].settings.on ? M[id].settings.strength / 100 : 0);
  function create(ctx) {
    if (E.dev === ctx.device) return;
    const dev = E.dev = ctx.device, g = ctx.gpu, B = GPUBufferUsage;
    E.key = null; E.texs = E.bufs = null; E.gp = g;
    const cp = (code, name) => dev.createComputePipeline({ label: 'phys ' + name, layout: 'auto', compute: { module: dev.createShaderModule({ code, label: 'phys ' + name }), entryPoint: 'main' } });
    const rp = (code, name, target, constants, vs = 'vs') => { const m = dev.createShaderModule({ code, label: 'phys ' + name }); return dev.createRenderPipeline({ label: 'phys ' + name, layout: 'auto', vertex: { module: m, entryPoint: vs }, fragment: { module: m, entryPoint: 'fs', targets: [target], ...(constants ? { constants } : {}) }, primitive: { topology: 'triangle-list' } }); };
    E.p = {
      raw: cp(CS_RAW, 'raw'), tile: cp(CS_TILE, 'tile'), seed: cp(CS_SEED, 'seed'), rim: cp(CS_RIM, 'rim'), vel: cp(CS_VEL, 'vel'), div: cp(CS_DIV, 'div'), jac: cp(CS_JAC, 'jac'), proj: cp(CS_PROJ, 'proj'), dye: cp(CS_DYE, 'dye'), emit: cp(CS_EMIT, 'emit'), spk: cp(CS_SPK, 'spk'),
      fire: rp(FS_FIRE, 'fire', UDAR.target('light')), bar: rp(FS_FIRE, 'fire-bar', UDAR.target('sharp'), { BAR: 1 }), barC: rp(FS_FIRE, 'fire-cut', UDAR.target('glow'), { BAR: 1, CUT: 1 }, 'vsCut'), lit: rp(FS_LIT, 'fire-lit', UDAR.target('mul')), spkR: rp(SH_SPK, 'sparks', UDAR.target('sharp')),
    };
    E.samp = g.sampLin; E.rep = g.sampRep;
    E.ub = dev.createBuffer({ size: 224, usage: B.UNIFORM | B.COPY_DST }); E.uf = new Float32Array(56);
    E.gb = dev.createBuffer({ size: 16, usage: B.UNIFORM | B.COPY_DST });
    E.ps = dev.createBuffer({ size: NP * 48, usage: B.STORAGE | B.COPY_DST });
    // безвихревой шум, плитка 128×128: ротор суммы синусоид с целыми частотами
    const S = 128, a = new Int8Array(S * S * 4); let sd = 7; const rnd = () => (sd = (sd * 16807) % 2147483647) / 2147483647;
    for (let c = 0; c < 2; c++) {
      const w = Array.from({ length: 22 }, () => { const kx = Math.round((rnd() * 2 - 1) * 7), ky = Math.round((rnd() * 2 - 1) * 7); return [kx, ky || 1, rnd() * 6.283]; });
      for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
        let u = 0, v = 0;
        for (const [kx, ky, ph] of w) { const q = Math.cos((kx * x + ky * y) / S * 6.28318 + ph) / Math.hypot(kx, ky); u += ky * q; v -= kx * q; }
        const i = (y * S + x) * 4 + c * 2; a[i] = clamp(u / 7 * 127, -127, 127); a[i + 1] = clamp(v / 7 * 127, -127, 127);
      }
    }
    E.noi = dev.createTexture({ size: [S, S], format: 'rgba8snorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    dev.queue.writeTexture({ texture: E.noi }, a, { bytesPerRow: S * 4 }, [S, S]);
  }
  function size(f) {
    const v = f.view, cw = f.canvas.width, ch = f.canvas.height, key = [cw, ch, ...v].map((x) => (+x).toFixed(3)).join();
    if (E.key === key) return;
    E.key = key;
    for (const t of E.texs || []) t.destroy(); for (const b of E.bufs || []) b.destroy();
    const cv = cw / ch, va = cv * v[2] / v[3], t = E.gp.stex;
    const sh = Math.round(SW / va), th = Math.max(8, Math.round(TW / va)), gh = Math.round(GW / cv), dh = Math.round(DW / cv);
    E.asp = cv; E.g = { sh, th, gh, dh }; E.vh = v[3];
    E.raw = [t(SW, sh), t(SW, sh)]; E.seed = t(SW, sh); E.rim = t(128, 12);
    E.conf = E.dev.createTexture({ size: [TW, th], format: 'rgba8snorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    E.vel = [t(GW, gh), t(GW, gh)]; E.pr = [t(GW, gh, 'r32float'), t(GW, gh, 'r32float')]; E.dv = t(GW, gh, 'r32float'); E.dye = [t(DW, dh), t(DW, dh)]; E.em = t(DW, dh);
    E.texs = [...E.raw, E.seed, E.rim, E.conf, ...E.vel, ...E.pr, E.dv, E.em, ...E.dye];
    E.tb = E.dev.createBuffer({ size: TW * th * 64, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC });
    E.rb = [0, 1, 2].map(() => ({ b: E.dev.createBuffer({ size: TW * th * 64, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), busy: false }));
    E.bufs = [E.tb, ...E.rb.map((r) => r.b)];
    E.dev.queue.writeBuffer(E.gb, 0, new Uint32Array([TW, th, 0, 0]));
    E.judge = makeJudge(TW, th); E.cd = new Int8Array(TW * th * 4);
    E.bg = {}; E.ids = new Map(); E.live = 0; E.rst = 1; E.hold = 0; E.still = false; E.hist = 0; E.vi = E.di = 0; E.gen++;
  }
  // привязки кэшируются; кадр приходит в одной из двух текстур, поэтому его номер входит в ключ
  const sid = (t) => { if (!E.ids.has(t)) { if (E.ids.size > 6) { E.ids.clear(); E.bg = {}; } E.ids.set(t, E.ids.size); } return 's' + E.ids.get(t); };
  const bg = (p, key, list) => E.bg[key] || (E.bg[key] = E.dev.createBindGroup({ layout: p.getBindGroupLayout(0), entries: list.map((r, i) => ({ binding: i, resource: r instanceof GPUTexture ? r.createView() : r instanceof GPUBuffer ? { buffer: r } : r })) }));

  // разбор кадра: дёшево и всегда, пока включена хоть одна фишка файла
  function analyze(f) {
    if (E.anaN === f.n) return; E.anaN = f.n;
    size(f);
    if (f.cut) {
      E.judge.reset(); E.hist = 0; E.bl = E.burst = E.ign = null; E.gl = E.gk = 0; E.gen++;
      // до склейки горело: газ в полосах не пропадает, а ждёт первого взгляда на новый план
      E.hold = E.judge.prior > 0 && E.live > 0 && f.dt >= 0.005 && Math.abs(f.mediaTime - E.mt) < 0.2 ? 1 : 0; E.still = E.hold > 0; E.rst = E.hold ? 2 : 1;
      if (!E.hold) { E.live = 0; E.dev.queue.writeTexture({ texture: E.conf }, new Int8Array(TW * E.g.th * 4), { bytesPerRow: TW * 4 }, [TW, E.g.th]); } else E.live = 8;
    }
    E.mt = f.mediaTime;
    if (f.dt < 0.005) return;                              // тот же кадр (пауза)
    E.f++;
    const c = E.f & 1, src = f.src, q = sid(src);
    const ps = f.enc.beginComputePass({ label: 'огонь: разбор', timestampWrites: UDAR.prof.next('огонь: разбор') });
    ps.setPipeline(E.p.raw); ps.setBindGroup(0, bg(E.p.raw, q + 'raw' + c, [E.samp, src, E.raw[c]])); ps.dispatchWorkgroups(SW / 8, Math.ceil(E.g.sh / 8));
    const r = (E.hist > 0 || E.still) && E.rb.find((x) => !x.busy);
    if (r) { ps.setPipeline(E.p.tile); ps.setBindGroup(0, bg(E.p.tile, 'tile' + c, [E.raw[c], E.raw[1 - c], E.tb, E.gb])); ps.dispatchWorkgroups(TW / 4, Math.ceil(E.g.th / 4)); }
    ps.end();
    if (r) { r.busy = true; f.enc.copyBufferToBuffer(E.tb, 0, r.b, 0, r.b.size); const gen = E.gen, dt = f.dt, still = E.still; E.still = false; queueMicrotask(() => read(r, gen, dt, f, still)); }   // после submit ядра
    E.hist++;
  }
  function read(r, gen, dt, f, still) {
    E.pending = r.b.mapAsync(GPUMapMode.READ).then(() => {
      const t = new Float32Array(r.b.getMappedRange().slice(0)); r.b.unmap(); r.busy = false;
      if (gen !== E.gen) return;
      if (f.A.stats.cut && !still) { E.judge.reset(); return; }
      const J = E.judge.step(t, clamp(dt, 0.01, 0.1), E.boom > 0, f.A.bass && f.A.bass.ok && f.A.bass.env > 0.3 && f.A.events.some((e) => e.age < 0.4 && e.power > 0.2), still);
      if (still && !J.prov) E.live = E.hold = 0;             // новый план не горит
      if (J.ign) { E.ign = J.ign; J.ign = null; } if (E.boom > 0) E.boom--;
      const kv = E.vh / (4 * dt);
      // край пятна проходит по самой картинке, а не по плиткам: уверенность расширяется на две плитки наружу
      const W = TW, H = E.g.th; let a = J.conf;
      if (J.show > 0) for (let q = 0; q < 2; q++) { const o = new Float32Array(a); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = y * W + x; if (a[i] > 0.05) for (const [dx, dy] of NB) { const X = x + dx, Y = y + dy; if (X >= 0 && Y >= 0 && X < W && Y < H) o[Y * W + X] = Math.max(o[Y * W + X], a[i] * 0.85); } } a = o; }
      for (let i = 0; i < a.length; i++) { E.cd[i * 4] = a[i] * 127; E.cd[i * 4 + 1] = clamp(t[i * 16 + 6] * kv, -1, 1) * 127; E.cd[i * 4 + 2] = clamp(t[i * 16 + 7] * kv, -1, 1) * 127; }
      E.dev.queue.writeTexture({ texture: E.conf }, E.cd, { bytesPerRow: TW * 4 }, [TW, E.g.th]);
      if (J.fire > 0.0004) E.live = 60; else if (J.prov) E.live = Math.max(E.live, 8);   // ~2,5 с после последнего огня догорает и гаснет
      f.A.phys = { fire: J.show, center: J.center, radius: J.radius, power: J.power, tempK: 1900, tex: J.show > 0.0004 ? E.dye[E.di] : null };
    }).catch(() => { r.busy = false; });
  }

  // взрыв из событий ядра. Доверяем, только если вспышка сильная и есть чем подтвердить: огонь на месте или удар в басу
  function blast(e, f) {
    if (E.bl && E.bl.t < 0.6) return;                      // один взрыв = одно событие, кто бы его ни заметил первым
    const v = f.view, x = (v[0] + e.x * v[2]) * E.asp, y = v[1] + e.y * v[3], p = clamp(e.power, 0.2, 1), r = clamp((e.r || 0.05 + 0.16 * p) * v[3], 0.04, 0.3);
    E.burst = { x, y, r, p, n: 0 }; E.bl = { x, y, r, p, t: 0 }; E.boom = 6; E.live = 60;
  }
  const isBlast = (e) => e.power > 0.3 && E.judge.fire > 0.003;   // только там, где судья уже признал огонь: белая вспышка, голограмма и жёлтая краска взрывом не считаются

  // шаг симуляции: один раз на кадр, кто бы из фишек ни позвал первым. true = есть что рисовать
  function sim(f) {
    if (E.simN === f.n) return E.act; E.simN = f.n;
    if (!E.g) return (E.act = false);
    const v = f.view, enc = f.enc, on = { fire: k('fire'), sparks: k('sparks') };
    E.on = on;
    if (f.dt < 0.005) return E.act;                        // пауза: рисуем то же состояние
    const dt = clamp(f.dt, 0.008, 0.06);
    for (const e of f.A.events) if (!e._phys && e.age < 0.2 && isBlast(e)) { e._phys = true; blast(e, f); if (M.bass) boom(e, f); }
    if (E.ign) { const e = E.ign; E.ign = null; blast(e, f); if (M.bass) boom(e, f); }
    if (E.live <= 0) { E.rst = 1; E.bl = E.burst = null; E.gl = E.gk = 0; return (E.act = false); }
    E.live--; if (E.hold && !E.still && E.judge.prov) E.hold = Math.max(0, E.hold - dt / 0.25); else if (E.judge.fire > 0) E.hold = 0;
    const u = E.uf, J = E.judge;
    u.set([v[0], v[1], v[0] + v[2], v[1] + v[3], E.asp, dt, (f.now || 0) % 100, E.rst,
      on.fire, 1, 0.4, f.peak > 1 ? 1.5 : 1.0, PAR.cool, PAR.buoy, PAR.vort, PAR.turb]);
    const b = E.burst; u.set(b ? [b.x, b.y, b.r, b.p * dt * 24 * Math.exp(-b.n / 2.5) * 0.55] : [0, 0, 0, 0], 16); u[44] = b ? b.p * Math.exp(-b.n * 0.35) : 0; if (b && ++b.n > 6) E.burst = null;
    u.set([clamp(J.cam[0] * E.vh, -2, 2), clamp(J.cam[1] * E.vh, -2, 2), on.sparks, 0, E.f % 65536, E.hold, f.peak > 1 ? 1 : 0, Math.min(on.sparks, 1.5)], 20);
    // ход взрыва по времени: толчок и искры (~0,2 с) → напор газа за раму (рост 0,1 с, спад ~0,6 с) → обычное остывание
    const B = E.bl; if (B) {
      const t = B.t; B.m = Math.max(B.m || 1e-3, J.show);
      // свет держится, пока шар виден в фильме, и мерцает вместе с ним; большой взрыв освещает сцену сам
      if (B.g === undefined) B.g = E.gk || 0; B.g += (Math.min(1, J.show / B.m) - B.g) * (1 - Math.exp(-dt / 0.05));
      B.w = Math.max(B.w || 0, J.radius); const sm = 1 - sstep(0.36, 0.52, B.w);   // огонь на полкадра светит сам
      // Судья узнаёт взрыв позже, чем он виден: свет вставал на весь кадр одним скачком, а следующий взрыв со своим размером его дёргал.
      // Поэтому сила (по корню: начало мягкое), размер и место пятна идут к цели за ~0,25 с
      const gt = (0.6 + 0.4 * B.p) * B.g * (1 - sstep(1.4, 2.3, t)) * sm, a0 = E.gl || 0, ga = E.gl = a0 + clamp(Math.sqrt(gt) - a0, -dt / 0.3, dt / 0.25), glare = 4 * ga * ga; E.gk = B.g;
      const at = [(v[0] + J.center[0] * v[2]) * E.asp, v[1] + J.center[1] * v[3], B.r], gp = E.gp3 = a0 > 0 && E.gp3 ? E.gp3.map((x, i) => x + (at[i] - x) * (1 - Math.exp(-dt / 0.2))) : at;
      u.set([gp[0], gp[1], sm], 28);   // последнее: маленький взрыв (1) или большой (0)
      u.set([B.x, B.y, gp[2], B.p, t, glare, B.p * Math.min(1, t / 0.10) * Math.exp(-Math.max(0, t - 0.25) / 0.6), 0], 48);
      B.t += dt; if (B.t > 2.5) E.bl = null;
    } else { u.fill(0, 48); E.gl = E.gk = 0; }
    u[46] = f.canvas.height;
    E.dev.queue.writeBuffer(E.ub, 0, u);
    if (on.fire || on.sparks) {
      const c = E.f & 1, i0 = E.vi, d0 = E.di, g = E.g, src = f.src, q = sid(src), jac = [6, 8, JAC][f.quality];
      const ps = enc.beginComputePass({ label: 'огонь: жидкость', timestampWrites: UDAR.prof.next('огонь: жидкость') });
      const run = (p, key, list, w, h) => { ps.setPipeline(p); ps.setBindGroup(0, bg(p, key, list)); ps.dispatchWorkgroups(Math.ceil(w / 8), Math.ceil(h / 8)); };
      run(E.p.seed, q + 'seed' + c, [E.samp, src, E.raw[c], E.conf, E.seed], SW, g.sh);
      run(E.p.rim, q + 'rim' + c, [E.samp, E.seed, E.raw[c], E.rim, src, E.conf], 128, 4);
      run(E.p.vel, 'vel' + i0, [E.samp, E.ub, E.vel[i0], E.seed, E.conf, E.noi, E.rep, E.vel[1 - i0], E.rim], GW, g.gh);
      run(E.p.div, 'div' + i0, [E.vel[1 - i0], E.dv], GW, g.gh);
      for (let n = 0; n < jac; n++) run(E.p.jac, 'jac' + (n & 1), [E.pr[n & 1], E.dv, E.pr[1 - (n & 1)]], GW, g.gh);
      run(E.p.proj, 'proj' + i0, [E.pr[0], E.vel[1 - i0], E.vel[i0]], GW, g.gh);
      run(E.p.dye, 'dye' + i0 + d0, [E.samp, E.ub, E.vel[i0], E.dye[d0], E.seed, E.conf, E.noi, E.rep, E.dye[1 - d0], E.rim], DW, g.dh);
      E.di = 1 - d0;
      if (on.fire) run(E.p.emit, 'emit' + d0, [E.ub, E.dye[1 - d0], E.em], DW, g.dh);
      if (on.sparks) { ps.setPipeline(E.p.spk); ps.setBindGroup(0, bg(E.p.spk, 'spk' + i0, [E.samp, E.ub, E.vel[i0], E.seed, E.noi, E.rep, E.ps])); ps.dispatchWorkgroups(NP / 64); }
      ps.end();
    }
    E.rst = 0;
    return (E.act = true);
  }
  const base = (id, o) => { const m = { group: 'Огонь и взрывы', order: 40, defaultOn: true, init(c) { create(c); E.ctx = c; }, analyze, idle() {}, ...o }; M[id] = m; UDAR.register(m); };
  base('fire', { id: 'phys-fire', title: 'Огонь за рамой', hint: 'Пламя из фильма продолжается на чёрных полосах, движется и гаснет, как настоящее',
    params: [{ key: 'glare', type: 'bool', label: 'Взрыв освещает весь кадр', hint: 'Эксперимент: тёмные места и фигуры перед огнём бледнеют.', def: false }],
    encode(f) {
      if (!sim(f) || E.live <= 0) return false;
      const rp = f.out.begin('light', 'огонь'); rp.setPipeline(E.p.fire); rp.setBindGroup(0, bg(E.p.fire, sid(f.src) + 'fire' + (E.f & 1) + E.di, [E.samp, E.ub, E.em, E.vel[E.vi], f.src, E.conf, f.F, E.rim])); rp.draw(3); rp.end();
      if (this.settings.glare && E.bl && E.bl.t < 2.3) { const l = f.out.begin('mul', 'свет взрыва'); l.setPipeline(E.p.lit); l.setBindGroup(0, bg(E.p.lit, sid(f.src) + 'lit', [E.samp, E.ub, f.src])); l.draw(3); l.end(); }
      // полосы: в полном разрешении (стык с картинкой ровно по пикселю), только там, где они есть
      const v = f.view, W = f.canvas.width, H = f.canvas.height, x0 = Math.floor(v[0] * W), y0 = Math.floor(v[1] * H), x1 = Math.ceil((v[0] + v[2]) * W), y1 = Math.ceil((v[1] + v[3]) * H);
      const R = [[0, 0, W, y0 + 1], [0, y1 - 1, W, H - y1 + 1], [0, y0, x0 + 1, y1 - y0], [x1 - 1, y0, W - x1 + 1, y1 - y0]].filter((a, i) => (i < 2 ? a[3] : a[2]) > 3);
      if (R.length) { const b = f.out.begin('sharp', 'огонь в полосах'); b.setPipeline(E.p.bar); b.setBindGroup(0, bg(E.p.bar, sid(f.src) + 'bar' + (E.f & 1) + E.di, [E.samp, E.ub, E.em, E.vel[E.vi], f.src, E.conf, f.F, E.rim])); for (const a of R) { b.setScissorRect(...a.map((x) => Math.max(0, x))); b.draw(3); } b.end();
        // на кадре склейки полосы пустые: прежнее пламя рядом с новым планом, где огня нет, видно как чужую вспышку
      }
      return true;
    },
    status() { const J = E.judge; return J ? `огонь ${(J.fire * 100).toFixed(1)} % кадра` : ''; } });
  base('sparks', { id: 'phys-sparks', title: 'Искры', hint: 'Летят из огня и взрывов по физике: тяжесть, воздух, остывание; вылетают за кадр', defaultOn: false,      // выглядят наклейкой: разлетаются кругом из одной точки, в том числе поверх фигур перед огнём
    encode(f) {
      if (!sim(f)) return false;
      const rp = f.out.begin('sharp', 'искры'); rp.setPipeline(E.p.spkR); rp.setBindGroup(0, bg(E.p.spkR, 'spkR', [E.ub, E.ps])); rp.draw(6, NP); rp.end(); return true;
    } });

  // ---------- бас в тело: свой низ в момент взрыва ----------
  // Удар: синус с падением 72 → 34 Гц, под ним гул. Маленькие динамики 34 Гц не играют, поэтому есть обертоны 2f…5f:
  // ухо достраивает отсутствующую основную. Выше 250 Гц почти пусто, речь (300…3000 Гц) не задета. Пик ровно 1, громкость задаётся снаружи.
  function boomWave(sr, power, seed) {
    const len = 0.9 + 0.9 * power, n = Math.round(sr * len), o = new Float32Array(n); let ph = 0, r1 = 0, r2 = 0, l1 = 0, l2 = 0, l3 = 0, sd = seed || 7;
    const kn = 1 - Math.exp(-6.2832 * 55 / sr), kl = 1 - Math.exp(-6.2832 * 230 / sr);
    for (let i = 0; i < n; i++) {
      const t = i / sr; ph += (34 + 38 * Math.exp(-t / 0.10)) / sr;
      const at = 1 - Math.exp(-t / 0.004), e = at * Math.exp(-t / (0.16 + 0.16 * power)), w = 6.28318 * ph;
      sd = (sd * 16807) % 2147483647; const z = sd / 1073741823.5 - 1; r1 += (z - r1) * kn; r2 += (r1 - r2) * kn;
      let x = e * (Math.sin(w) + 0.55 * Math.sin(2 * w) + 0.42 * Math.sin(3 * w) + 0.25 * Math.sin(4 * w) + 0.14 * Math.sin(5 * w));
      x += r2 * 7 * at * Math.exp(-t / (0.35 + 0.35 * power)) * Math.min(1, t / 0.05);
      x = Math.tanh(x * 1.1); l1 += (x - l1) * kl; l2 += (l1 - l2) * kl; l3 += (l2 - l3) * kl; o[i] = l3 * Math.min(1, (n - i) / (sr * 0.12));
    }
    let m = 0; for (const x of o) m = Math.max(m, Math.abs(x)); for (let i = 0; i < n; i++) o[i] /= m; return o;
  }
  const PEAK = 0.355;                                      // −9 dBFS: предел при полной силе и громкости 100 %
  const boomBuf = (ac, q) => { const c = E.wavs || (E.wavs = {}); if (!c[q] || c[q].sampleRate !== ac.sampleRate) { const w = boomWave(ac.sampleRate, q, 7 + q * 100 | 0); c[q] = ac.createBuffer(1, w.length, ac.sampleRate); c[q].copyToChannel(w, 0); } return c[q]; };
  function boom(e, f) {
    const K = k('bass'), v = E.ctx.video, A = f.A.bass; if (!K || v.paused || v.muted || !v.volume || v.playbackRate > 1.5) return;
    if (A.ok ? A.env < 0.3 : e.power < 0.6) return;        // фильм в этот момент молчит: наш удар был бы чужим
    const t = performance.now(); if (E.boomT && t - E.boomT < 700) return; E.boomT = t;
    try {
      const ac = E.ac || (E.ac = new AudioContext({ latencyHint: 'interactive' })); if (ac.state === 'suspended') ac.resume();
      const p = clamp(e.power, 0.3, 1);
      // волна считается один раз на силу: расчёт на месте занял бы главный поток ровно в кадр взрыва. Разнообразие даёт высота (±4 %)
      const q = p > 0.75 ? 1 : p > 0.5 ? 0.7 : 0.45, b = boomBuf(ac, q);
      const s = ac.createBufferSource(), g = ac.createGain(); s.buffer = b; s.playbackRate.value = 0.96 + 0.08 * Math.random(); g.gain.value = Math.min(PEAK, PEAK * p * K) * v.volume; s.connect(g).connect(ac.destination);
      let lag = 0; try { lag = (window.__vxFrc && +window.__vxFrc.lagMs) || 0; } catch (x) { /* нет плавности *∕ }
      s.start(ac.currentTime + clamp(lag, 0, 200) / 1000);
      const stop = () => { g.gain.setTargetAtTime(0, ac.currentTime, 0.02); s.stop(ac.currentTime + 0.12); }, vol = () => { if (v.muted || !v.volume) stop(); };
      v.addEventListener('pause', stop); v.addEventListener('seeking', stop); v.addEventListener('volumechange', vol);
      s.onended = () => { v.removeEventListener('pause', stop); v.removeEventListener('seeking', stop); v.removeEventListener('volumechange', vol); clearTimeout(E.acT); E.acT = setTimeout(() => ac.state === 'running' && ac.suspend(), 5000); };
      clearTimeout(E.acT);
    } catch (x) { console.warn('[Удар] бас:', x); }
  }
  E.boomWave = boomWave; E.boom = boom;
  base('bass', { id: 'phys-bass', title: 'Бас от взрыва', hint: 'В момент взрыва добавляет низкий удар; громкость плеера и «без звука» учитываются', defaultOn: false,
    encode(f) {
      // звуковой контекст создаётся заранее, в простое: на месте это сотни миллисекунд ровно в кадр взрыва
      if (!E.ac && !E.acW) { E.acW = 1; (window.requestIdleCallback || setTimeout)(() => { if (!E.acW) return; try { E.ac = new AudioContext({ latencyHint: 'interactive' }); for (const q of [0.45, 0.7, 1]) boomBuf(E.ac, q); E.ac.suspend(); } catch (x) { console.warn('[Удар] бас:', x); } }); }
      sim(f); return false;
    },
    off() { clearTimeout(E.acT); if (E.ac) E.ac.close(); E.ac = null; E.acW = 0; E.wavs = null; } });
  E.M = M; UDAR.phys = E;
})();

})(); } catch (e) { console.error('[Удар] phys:', e); }
// ---------------------------------------------------------------------- модуль: film
try { (function () {
// «Удар»: всё кино, где ничего не взрывается. Объём, ночь и лампы, фактура, цвет.
// Проходы общие для всех фишек файла, их считает скрытый модуль film-core; сами фишки только задают силу.
// Яркость везде L из OKLab (0..1, ближе к глазу, чем гамма). Итог вставляется в финальный шейдер ядра функцией film_grade.
const H = 'rgba16float';
const W_SKIN = /* wgsl *∕ `
// кожа: оттенок OKLab около 50° (от розового до смуглого), умеренная хрома, не чёрное и не выбитое
fn fSkin(c: vec3f) -> f32 {
  let ch = length(c.yz);
  let h = atan2(c.z, c.y);
  return smoothstep(0.55, 0.15, abs(h - 0.86)) * smoothstep(0.018, 0.045, ch) * smoothstep(0.24, 0.17, ch) * smoothstep(0.25, 0.42, c.x) * smoothstep(0.97, 0.88, c.x);
}`;

// 1. Кадр 1/4 в OKLab: L, a, b и пик яркости блока
const FS_DOWN = W_SKIN + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let px = 1.0 / vec2f(textureDimensions(tex));
  let a = textureSampleLevel(tex, samp, v.uv + vec2f(-1.0, -1.0) * px, 0.0).rgb;
  let b = textureSampleLevel(tex, samp, v.uv + vec2f(1.0, -1.0) * px, 0.0).rgb;
  let c = textureSampleLevel(tex, samp, v.uv + vec2f(-1.0, 1.0) * px, 0.0).rgb;
  let d = textureSampleLevel(tex, samp, v.uv + vec2f(1.0, 1.0) * px, 0.0).rgb;
  let pk = max(max(luma(a), luma(b)), max(luma(c), luma(d)));
  return vec4f(oklab((a + b + c + d) * 0.25), pow(max(pk, 0.0), 1.0 / 3.0));
}`;

// 2. Гистограмма
const CS_BIN = W_SKIN + /* wgsl *∕ `
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> h: array<atomic<u32>, 80>;
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let d = textureDimensions(tex);
  let p = g.xy * 2u;
  if (p.x >= d.x || p.y >= d.y) { return; }
  let c = textureLoad(tex, p, 0);
  if (c.x < 0.02 && (p.y < d.y / 7u || p.y > d.y * 6u / 7u)) { return; }   // вшитые полосы в статистику не идут
  atomicAdd(&h[min(u32(c.x * 64.0), 63u)], 1u);
  atomicAdd(&h[64], 1u);
  let ch = length(c.yz);
  atomicAdd(&h[65], u32(ch * 1000.0));
  atomicAdd(&h[66], u32(fSkin(c.xyz) * 100.0));
  // «Плотный цвет»: на сколько он в среднем затемнил бы кадр (вычитается в grade, чтобы кадр не темнел)
  let w = smoothstep(0.15, 0.45, c.x) * smoothstep(1.0, 0.8, c.x) * (1.0 - fSkin(c.xyz));
  atomicAdd(&h[67], u32(w * smoothstep(0.03, 0.18, ch) * 1000.0));
  atomicAdd(&h[68], u32(w * 1000.0));
}`;

// 3. Статистика сцены (ночь, туман, адаптация глаза): живёт на GPU, поэтому решение не опаздывает на кадр и меняется ровно на склейке
const W_VOL = /* wgsl *∕ `
// ровное место: мелкие «планы» сети стягиваются к общей глубине ровных мест zf (стена на другом плане остаётся на своём); g = есть ли опора во всём кадре
fn volZ(z: f32, u: f32, zf: f32, zb: f32, g: f32) -> f32 { let d = (z - zf) / 0.16; return mix(zb, mix(z, zf, (1.0 - u) * exp(-d * d)), g); }
fn volSup(a: f32) -> f32 { return smoothstep(0.06, 0.40, a); }                                 // сколько вокруг краёв и фактуры
fn volW(l: f32) -> f32 { return smoothstep(0.05, 0.30, l) * smoothstep(0.92, 0.52, l); }          // небо и белое почти не темнеют
fn volS(l: f32) -> f32 { return smoothstep(0.0, 0.25, l) * smoothstep(1.0, 0.72, l); }
// сдвиг яркости места: ближе светлее, дальше темнее (от соседей и от средней по сцене) плюс пологая S вокруг середины плана; туман и выцветшее не трогаем
fn volD(l: f32, z: f32, zl: f32, sk: f32, zb: f32, pv: f32, fog: f32) -> f32 {
  return volW(l) * ((z - zl) * 0.14 + clamp(z - zb, -0.35, 0.35) * 0.24 * (1.0 - sk)) + 0.16 * (1.0 - fog) * (1.0 - 0.6 * sk * step(pv, l)) * (l - pv) * volS(l);
}`;
const CS_MOOD = W_SKIN + W_VOL + /* wgsl *∕ `
@group(0) @binding(0) var<storage, read_write> h: array<atomic<u32>, 80>;
@group(0) @binding(1) var<uniform> f: F;
@group(0) @binding(2) var<storage, read_write> s: array<f32, 32>;
@group(0) @binding(3) var flow: texture_2d<f32>;
@group(0) @binding(4) var<storage, read> st: array<f32, 32>;
@group(0) @binding(5) var outT: texture_storage_2d<rgba32float, write>;
@group(0) @binding(6) var sm: texture_2d<f32>;
@group(0) @binding(7) var lg: texture_2d<f32>;
@group(0) @binding(8) var foc: texture_2d<f32>;
@group(0) @binding(9) var sup: texture_2d<f32>;
fn supAt(i: i32) -> f32 { let u = (vec2f(f32(i % 24), f32(i / 24)) + 0.5) / vec2f(24.0, 14.0); return volSup(textureLoad(sup, vec2i(u * vec2f(textureDimensions(sup))), 0).a); }
fn smp(i: i32) -> vec4f {                          // яркость, глубина, глубина вокруг, кожа
  let u = (vec2f(f32(i % 24), f32(i / 24)) + 0.5) / vec2f(24.0, 14.0);
  let a = textureLoad(sm, vec2i(u * vec2f(textureDimensions(sm))), 0);
  return vec4f(a.x, a.z, textureLoad(lg, vec2i(u * vec2f(textureDimensions(lg))), 0).z, smoothstep(0.10, 0.60, textureLoad(foc, vec2i(u * vec2f(textureDimensions(foc))), 0).b));
}
fn pct(n: f32, q: f32) -> f32 {
  var acc = 0.0;
  for (var i = 0u; i < 64u; i++) {
    let c = f32(atomicLoad(&h[i]));
    if (acc + c >= n * q) { return (f32(i) + (n * q - acc) / max(c, 1.0)) / 64.0; }
    acc += c;
  }
  return 1.0;
}
@compute @workgroup_size(1) fn cs() {
  let n = max(f32(atomicLoad(&h[64])), 1.0);
  var t: array<f32, 12>;
  var mean = 0.0;
  for (var i = 0u; i < 64u; i++) { mean += f32(atomicLoad(&h[i])) * (f32(i) + 0.5) / 64.0; }
  t[0] = mean / n;
  t[1] = pct(n, 0.01);
  t[2] = pct(n, 0.10);
  t[3] = pct(n, 0.50);
  t[4] = pct(n, 0.90);
  t[5] = pct(n, 0.99);
  t[6] = f32(atomicLoad(&h[65])) / n / 1000.0;
  t[7] = f32(atomicLoad(&h[66])) / n / 100.0;
  t[8] = f32(atomicLoad(&h[67])) / max(f32(atomicLoad(&h[68])), 1.0);
  // скорость кадра: средняя длина вектора в долях ширины
  var sp = 0.0;
  {
    let d = vec2f(textureDimensions(flow));
    for (var y = 0; y < 8; y++) { for (var x = 0; x < 12; x++) {
      let g = textureLoad(flow, vec2i((vec2f(f32(x), f32(y)) + 0.5) / vec2f(12.0, 8.0) * d), 0);
      sp += min(length(g.xy) * g.z / f.vid.x, 0.1);
    } }
    sp = sp / 96.0;
  }
  t[9] = sp;
  let cut = max(st[0], f.k.y) > 0.5 || s[31] < 0.5;
  let k = select(1.0 - exp(-f.t.y / 1.2), 1.0, cut);
  for (var i = 0u; i < 10u; i++) { s[i] = mix(s[i], t[i], select(k, 1.0 - exp(-f.t.y / 0.5), i == 9u && !cut)); }
  // адаптация глаза: помнит прошлую сцену через склейку, к свету привыкает быстро, к темноте медленно
  if (s[31] < 0.5) { s[10] = t[0]; }
  let tau = select(1.6, 0.45, t[0] > s[10]);
  s[10] = mix(s[10], t[0], 1.0 - exp(-f.t.y / tau));
  // типы сцены, 0..1
  let night = smoothstep(0.50, 0.34, s[3]) * smoothstep(0.60, 0.44, s[0]);
  let fog = smoothstep(0.27, 0.42, s[1]);                                       // чёрного нет вообще: туман или выцветшая плёнка нарочно
  s[11] = night; s[15] = fog;
  // планы. Проход 1: средняя глубина, разброс, средняя яркость. Проход 2: на сколько «Объём» в среднем сдвинул бы кадр; grade это вычитает.
  // Без сглаживания по времени: глубина сети прыгает, и отставшая поправка качала бы яркость всего кадра
  {
    var a = vec4f(0.0); var wl = 1e-4;
    for (var i = 0; i < 336; i++) {
      let q = smp(i); let w = volW(q.x) * (1.0 - q.w); let v = volS(q.x);
      a += vec4f(q.y * w, q.y * q.y * w, w, q.x * v); wl += v;
    }
    let n1 = max(a.z, 1e-3); let zb = a.x / n1;
    s[12] = zb; s[13] = mix(s[13], sqrt(max(a.y / n1 - zb * zb, 0.0)), k); s[14] = mix(s[14], a.w / wl, k);
    var fz = vec2f(zb, 1.0) * 1e-2; var us = 0.0;
    for (var i = 0; i < 336; i++) { let u = supAt(i); us += u / 336.0; let q = smp(i); fz += vec2f(q.y, 1.0) * (1.0 - u) * volW(q.x) * (1.0 - q.w); }
    s[19] = fz.x / fz.y;
    let sg = smoothstep(0.08, 0.30, us) * smoothstep(0.02, 0.06, s[13]);              // почти весь кадр ровный или в одном плане: делить нечего
    s[18] = mix(s[18], sg, k);
    var d = 0.0; var dw = 1e-3;
    for (var i = 0; i < 336; i++) {
      let q = smp(i); let w = volW(q.x) * (1.0 - q.w);
      let u = supAt(i);
      d += volD(q.x, volZ(q.y, u, s[19], zb, s[18]), volZ(q.z, u, s[19], zb, s[18]), q.w, zb, s[14], 1.0 - (1.0 - fog) * s[18]); dw += w;
    }
    s[17] = d / dw;
  }
  s[16] = log2(max(t[0], 0.03) / max(s[10], 0.03));                              // > 0: из темноты на свет
  s[31] = 1.0;
  for (var i = 0; i < 5; i++) { textureStore(outT, vec2i(i, 0), vec4f(s[i * 4], s[i * 4 + 1], s[i * 4 + 2], s[i * 4 + 3])); }
  for (var i = 0u; i < 80u; i++) { atomicStore(&h[i], 0u); }
}`;

// 4. Фокус на 1/8: насколько мелкие перепады велики рядом с крупными. Резкое ~1, боке ~0
const FS_FOCUS = W_SKIN + /* wgsl *∕ `
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var q4: texture_2d<f32>;
fn Y(p: vec2i) -> f32 { return sqrt(max(luma(textureLoad(tex, clamp(p, vec2i(0), vec2i(textureDimensions(tex)) - 1), 0).rgb), 0.0)); }
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let o = vec2i(vec2f(v.pos.xy) * 8.0);
  var fine = 0.0; var crs = 0.0; var hi = 0.0; var lo = 1.0;
  for (var j = 0; j < 3; j++) { for (var i = 0; i < 3; i++) {
    let p = o + vec2i(i - 1, j - 1) * 3;
    let c = Y(p); hi = max(hi, c); lo = min(lo, c);
    let gx = abs(Y(p + vec2i(1, 0)) - c); let gy = abs(Y(p + vec2i(0, 1)) - c);
    let hx = abs(Y(p + vec2i(5, 0)) - c); let hy = abs(Y(p + vec2i(0, 5)) - c);
    fine = max(fine, max(gx, gy)); crs = max(crs, max(hx, hy));
  } }
  let w = smoothstep(0.02, 0.10, crs);
  let f = smoothstep(0.24, 0.52, fine / (crs + 0.01));
  let q = vec2i(v.pos.xy) * 2; let m = vec2i(textureDimensions(q4)) - 1;
  let sk = fSkin(textureLoad(q4, min(q, m), 0).xyz) + fSkin(textureLoad(q4, min(q + vec2i(1, 0), m), 0).xyz) + fSkin(textureLoad(q4, min(q + vec2i(0, 1), m), 0).xyz) + fSkin(textureLoad(q4, min(q + 1, m), 0).xyz);
  let cap = smoothstep(0.75, 0.88, hi) * smoothstep(0.25, 0.12, lo);              // белая буква с чёрной обводкой: титры не опора
  return vec4f(f * w, w, sk * 0.25, smoothstep(0.012, 0.05, crs) * (1.0 - cap));                 // b: кожа, дальше размывается вместе с фокусом: у маски не должно быть краёв
}`;

// размытие с шагом через пиксель
const FS_BLUR = W_SKIN + /* wgsl *∕ `
struct BB { d: vec2f, s: f32, p: f32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> b: BB;
@group(0) @binding(2) var tex: texture_2d<f32>;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let k2 = 0.5 / (b.s * b.s);
  var c = textureSampleLevel(tex, samp, v.uv, 0.0);
  var w = 1.0;
  let r = i32(ceil(b.s * 2.6));
  for (var i = 1; i <= r; i += 2) {
    let x = f32(i);
    let g0 = exp(-x * x * k2); let g1 = exp(-(x + 1.0) * (x + 1.0) * k2);
    let g = g0 + g1; let o = b.d * (x + g1 / g);
    c += (textureSampleLevel(tex, samp, v.uv + o, 0.0) + textureSampleLevel(tex, samp, v.uv - o, 0.0)) * g;
    w += 2.0 * g;
  }
  return c / w;
}`;

// то же для двух текстур сразу: на M4 лишний проход дороже лишней выборки
const FS_BLUR2 = /* wgsl *∕ `
struct BB { d: vec2f, s: f32, p: f32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> b: BB;
@group(0) @binding(2) var ta: texture_2d<f32>;
@group(0) @binding(3) var tb: texture_2d<f32>;
struct O { @location(0) a: vec4f, @location(1) b: vec4f };
@fragment fn fs(v: VO) -> O {
  let k2 = 0.5 / (b.s * b.s);
  var x = textureSampleLevel(ta, samp, v.uv, 0.0); var y = textureSampleLevel(tb, samp, v.uv, 0.0); var w = 1.0;
  let r = i32(ceil(b.s * 2.6));
  for (var i = 1; i <= r; i += 2) {
    let t = f32(i); let g0 = exp(-t * t * k2); let g1 = exp(-(t + 1.0) * (t + 1.0) * k2);
    let g = g0 + g1; let o = b.d * (t + g1 / g);
    x += (textureSampleLevel(ta, samp, v.uv + o, 0.0) + textureSampleLevel(ta, samp, v.uv - o, 0.0)) * g;
    y += (textureSampleLevel(tb, samp, v.uv + o, 0.0) + textureSampleLevel(tb, samp, v.uv - o, 0.0)) * g;
    w += 2.0 * g;
  }
  return O(x / w, y / w);
}`;

// 5. Моменты для guided filter: L, L², глубина, L·глубина; второй выход: глубина и фокус, сглаженные по времени
const FS_MOM = W_SKIN + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> f: F;
@group(0) @binding(2) var q4: texture_2d<f32>;
@group(0) @binding(3) var foc: texture_2d<f32>;
@group(0) @binding(4) var dep: texture_2d<f32>;
@group(0) @binding(5) var old: texture_2d<f32>;
@group(0) @binding(6) var<storage, read> st: array<f32, 32>;
@group(0) @binding(7) var<uniform> k: vec4f;           // x: 0 = глубина по фокусу, 1 = сеть
struct O { @location(0) m: vec4f, @location(1) z: vec4f };
@fragment fn fs(v: VO) -> O {
  let c = textureSampleLevel(q4, samp, v.uv, 0.0);
  let g = textureSampleLevel(foc, samp, v.uv, 0.0).rg;
  let fo = mix(0.35, g.x / max(g.y, 0.02), smoothstep(0.02, 0.15, g.y));
  var z = vec2f(0.0, fo);
  if (max(st[0], f.k.y) < 0.5) { z.y = mix(textureSampleLevel(old, samp, v.uv, 0.0).g, fo, 1.0 - exp(-f.t.y / 0.22)); }
  z.x = mix(z.y, textureSampleLevel(dep, samp, v.uv, 0.0).r, k.x * smoothstep(0.25, 0.40, st[22]));      // после склейки процессор ещё пару кадров отдаёт глубину прошлой сцены (st[22] = возраст сцены); глубина сети уже едет по потоку, второе сглаживание её смазало бы
  return O(vec4f(c.x, c.x * c.x, z.x, z.x * c.x), vec4f(z, 0.0, 1.0));
}`;

// коэффициенты: мелкий масштаб (форма), крупный (свет сцены), глубина по яркости
const FS_COEF = W_SKIN + W_VOL + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var sm: texture_2d<f32>;
@group(0) @binding(2) var lg: texture_2d<f32>;
@group(0) @binding(3) var sup: texture_2d<f32>;
@group(0) @binding(4) var<storage, read> s: array<f32, 32>;
struct O { @location(0) m: vec4f, @location(1) z: vec4f };
@fragment fn fs(v: VO) -> O {
  let a = textureSampleLevel(sm, samp, v.uv, 0.0);
  let b = textureSampleLevel(lg, samp, v.uv, 0.0);
  let va = max(a.y - a.x * a.x, 0.0); let vb = max(b.y - b.x * b.x, 0.0);
  let ka = va / (va + 0.0009); let kb = vb / (vb + 0.010);
  let kz = clamp((a.w - a.z * a.x) / (va + 0.0006), -4.0, 4.0);
  // на ровном месте сеть выдумывает планы: там глубина стягивается к средней по сцене, и объём гаснет сам, без границы
  // резкий перепад яркости рядом (чёрное поле, стена против неба) сам по себе опора: там глубина держится за край, как раньше
  let u = max(volSup(textureSampleLevel(sup, samp, v.uv, 0.0).a), smoothstep(0.0006, 0.004, max(va, vb)));
  let zz = volZ(a.z, u, s[19], s[12], s[18]); let q = u * s[18];
  return O(vec4f(ka, a.x - ka * a.x, kb, b.x - kb * b.x), vec4f(kz * q, zz - kz * q * a.x, volZ(b.z, u, s[19], s[12], s[18]), b.x));
}`;

// 6. Накопление яркости по потоку: настоящие детали прошлых кадров, шум сжатия усредняется. r = L, g = сколько кадров набрано, b = насколько пиксель вспыхнул
const FS_ACC = W_SKIN + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var<uniform> f: F;
@group(0) @binding(2) var tex: texture_2d<f32>;
@group(0) @binding(3) var old: texture_2d<f32>;
@group(0) @binding(4) var flow: texture_2d<f32>;
@group(0) @binding(5) var<storage, read> st: array<f32, 32>;
fn LL(p: vec2i) -> f32 { return oklab(textureLoad(tex, clamp(p, vec2i(0), vec2i(textureDimensions(tex)) - 1), 0).rgb).x; }
fn cr(p: vec2f) -> vec2f {                       // Catmull-Rom за 5 выборок: без него история мылится за несколько кадров
  let sz = vec2f(textureDimensions(old)); let px = 1.0 / sz;
  let q = p * sz; let c = floor(q - 0.5) + 0.5; let f = q - c;
  let w0 = f * (-0.5 + f * (1.0 - 0.5 * f)); let w1 = 1.0 + f * f * (-2.5 + 1.5 * f);
  let w2 = f * (0.5 + f * (2.0 - 1.5 * f)); let w3 = f * f * (-0.5 + 0.5 * f);
  let w12 = w1 + w2; let t0 = (c - 1.0) * px; let t3 = (c + 2.0) * px; let t12 = (c + w2 / w12) * px;
  let s = textureSampleLevel(old, samp, vec2f(t12.x, t12.y), 0.0).rg * w12.x * w12.y
    + textureSampleLevel(old, samp, vec2f(t0.x, t12.y), 0.0).rg * w0.x * w12.y + textureSampleLevel(old, samp, vec2f(t3.x, t12.y), 0.0).rg * w3.x * w12.y
    + textureSampleLevel(old, samp, vec2f(t12.x, t0.y), 0.0).rg * w12.x * w0.y + textureSampleLevel(old, samp, vec2f(t12.x, t3.y), 0.0).rg * w12.x * w3.y;
  return s / (w12.x * w12.y + (w0.x + w3.x) * w12.y + (w0.y + w3.y) * w12.x);
}
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let p = vec2i(v.pos.xy);
  let c = LL(p);
  if (max(st[0], f.k.y) > 0.5) { return vec4f(c, 1.0, 0.0, 1.0); }
  let fl = textureSampleLevel(flow, samp, v.uv, 0.0);
  let q = v.uv + fl.xy * f.vid.zw;
  if (any(q < vec2f(0.0)) || any(q > vec2f(1.0))) { return vec4f(c, 1.0, 0.0, 1.0); }
  let a = LL(p + vec2i(1, 0)); let b = LL(p - vec2i(1, 0)); let d = LL(p + vec2i(0, 1)); let e = LL(p - vec2i(0, 1));
  let mu = (c * 2.0 + a + b + d + e) / 6.0;
  let sd = sqrt(max((c * c * 2.0 + a * a + b * b + d * d + e * e) / 6.0 - mu * mu, 0.0));
  let o = cr(q);
  let lo = min(c, min(min(a, b), min(d, e))) - 0.006; let hi = max(c, max(max(a, b), max(d, e))) + 0.006;
  let r = max(max(lo - o.x, o.x - hi), 0.0);
  let ok = exp(-r * r / 0.0002) * exp(-abs(o.x - mu) * abs(o.x - mu) / (sd * sd * 6.0 + 0.0006));
  let n = min(o.y * ok * smoothstep(0.0, 0.4, fl.z), 9.0) + 1.0;
  return vec4f(mix(clamp(o.x, lo, hi), c, 1.0 / n), n, (c - o.x) * ok, 1.0);
}`;

// 7. Источники света на 1/4: линейный цвет × «это светится само»
const FS_LAMP = W_SKIN + /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var q4: texture_2d<f32>;
@group(0) @binding(2) var<storage, read> s: array<f32, 32>;
@group(0) @binding(3) var zz: texture_2d<f32>;
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let c = textureSampleLevel(q4, samp, v.uv, 0.0);
  let wide = textureSampleLevel(zz, samp, v.uv, 0.0).w;
  let ch = length(c.yz);
  // светится то, что ярче своей округи и ярче почти всего кадра; насыщенный неон Гельмгольц — Кольрауш считает ярче
  let e = c.w + ch * 0.35;
  let m = smoothstep(0.16, 0.42, e - wide) * smoothstep(max(s[4], 0.74), max(s[5], 0.84) + 0.08, e);
  let sk = fSkin(c.xyz);
  // титры и субтитры: белый тонкий штрих. Нейтральный источник обязан быть шире штриха, цветной (неон) может быть тонким
  let px = 1.0 / vec2f(textureDimensions(q4));
  var mn = c.x;
  for (var i = 0; i < 4; i++) { let o = vec2f(f32(i & 1) * 2.0 - 1.0, f32(i >> 1) * 2.0 - 1.0) * 1.5; mn = min(mn, textureSampleLevel(q4, samp, v.uv + o * px, 0.0).x); }
  let own = max(oklab2lin(c.xyz), vec3f(0.0)); let mx = max(own.r, max(own.g, own.b));
  // жёлтые субтитры: r ≈ g, синего меньше; у пламени и ламп накаливания g заметно ниже r
  let yel = smoothstep(0.48, 0.34, abs(own.r - own.g) / max(mx, 1e-3)) * step(own.b, min(own.r, own.g));
  let thin = smoothstep(0.80, 0.62, mn) * max(smoothstep(0.05, 0.025, ch), yel);
  let rgb = max(oklab2lin(vec3f(c.w, c.yz * 0.8)), vec3f(0.0));
  return vec4f(rgb * m * (1.0 - 0.85 * sk) * (1.0 - thin), m);
}`;

// 8. Мелкие полосы из накопленной яркости: r = добавка фактуры, g = вся мелочь (её не считать формой), b = очистка от шума сжатия
const FS_FX = W_SKIN + /* wgsl *∕ `
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var acc: texture_2d<f32>;
fn AA(p: vec2i) -> f32 { return textureLoad(acc, clamp(p, vec2i(0), vec2i(textureDimensions(acc)) - 1), 0).r; }
fn soft(x: f32, t: f32) -> f32 { return x * x * x / (x * x + t * t); }
@fragment fn fs(v: VO) -> @location(0) vec4f {
  let p = vec2i(v.pos.xy);
  let A = textureLoad(acc, p, 0);
  let raw = oklab(textureLoad(tex, p, 0).rgb).x;
  let c0 = A.r;
  let n1 = AA(p + vec2i(1, 0)) + AA(p - vec2i(1, 0)) + AA(p + vec2i(0, 1)) + AA(p - vec2i(0, 1));
  let n2 = AA(p + vec2i(1, 1)) + AA(p - vec2i(1, 1)) + AA(p + vec2i(1, -1)) + AA(p + vec2i(-1, 1));
  let m1 = c0 * 0.25 + n1 * 0.125 + n2 * 0.0625;
  let f1 = AA(p + vec2i(3, 0)) + AA(p - vec2i(3, 0)) + AA(p + vec2i(0, 3)) + AA(p - vec2i(0, 3));
  let f2 = AA(p + vec2i(2, 2)) + AA(p - vec2i(2, 2)) + AA(p + vec2i(2, -2)) + AA(p + vec2i(-2, 2));
  let m2 = m1 * 0.3 + (f1 + f2) * 0.0875;
  let conf = smoothstep(2.0, 8.0, A.g);
  let keep = smoothstep(1.0, 5.0, A.g);                  // мало кадров: оставляем пиксель фильма, иначе блики на воде мылятся
  let d1 = c0 - m1; let d2 = m1 - m2;
  let th = mix(0.010, 0.0032, conf);                     // коринг: чем больше кадров набрано, тем мельче деталь, которой можно верить
  let t = (soft(d1, th) * 2.6 + soft(d2, th) * 1.5) * smoothstep(0.03, 0.16, c0)
    * conf;                                             // брызги, снег, дым: деталь живёт один кадр, усиливать её = усиливать дрожь
  return vec4f(0.08 * tanh(t / 0.08), c0 - m2 - (c0 - raw) * (1.0 - keep), (c0 - raw) * keep, conf);
}`;

// 9. Сборка света ламп: r-выход = свечение в глазу (Spencer 1995: узкое ядро + широкая вуаль), второй = свет, который лёг на предметы
const FS_GLOW = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var a: texture_2d<f32>;
@group(0) @binding(2) var b: texture_2d<f32>;
@group(0) @binding(3) var c: texture_2d<f32>;
struct O { @location(0) g: vec4f, @location(1) i: vec4f };
@fragment fn fs(v: VO) -> O {
  let x = textureSampleLevel(a, samp, v.uv, 0.0); let y = textureSampleLevel(b, samp, v.uv, 0.0); let z = textureSampleLevel(c, samp, v.uv, 0.0);
  return O(x * 0.18 + y * 0.22 + z * 0.16, y * 0.5 + z * 0.8);
}`;

const GRADE = W_VOL + /* wgsl *∕ `
fn film_grade(c: vec3f, p: Px) -> vec3f {
  let k0 = U_film_core[0]; let k1 = U_film_core[1];      // объём, ночь, фактура, -; цвет, -, отладка, 1 = предметы уже освещает «Свет живёт в сцене»
  let s0 = textureLoad(film_mood, vec2i(0, 0), 0); let s1 = textureLoad(film_mood, vec2i(1, 0), 0);
  let s2 = textureLoad(film_mood, vec2i(2, 0), 0); let s3 = textureLoad(film_mood, vec2i(3, 0), 0); let s4 = textureLoad(film_mood, vec2i(4, 0), 0);
  let mean = s0.x; let med = s0.w; let night = s2.w; let fog = s3.w;
  let lab = oklab(c);
  let fx = textureSampleLevel(film_fx, samp, p.uv, 0.0);
  let co = textureSampleLevel(film_co, samp, p.uv, 0.0);
  let cz = textureSampleLevel(film_cz, samp, p.uv, 0.0);
  let skin = smoothstep(0.10, 0.60, textureSampleLevel(film_foc, samp, p.uv, 0.0).b);
  let kVol = k0.x;
  let kTex = k0.z;
  let kCol = k1.x;
  let kNig = k0.y;

  let clean = min(k0.z, 1.0);
  let L = lab.x + fx.b * clean;
  let bS = co.x * L + co.y; let bL = co.z * L + co.w;
  let z = clamp(cz.x * L + cz.y, 0.0, 1.0);
  let zr = z - s3.x;                                     // относительно средней глубины сцены
  let near = smoothstep(-0.9, 1.0, zr / max(s3.y, 0.10));

  // объём: форма (средний масштаб) сильнее у того, на что смотрят; фон отходит назад и темнеет за силуэтом
  let gForm = 1.0 + kVol * mix(0.15, 0.80, near) * (1.0 - 0.85 * skin) * select(1.0, mix(0.6, 1.0, fx.a), k0.z > 0.0);
  let sure = select(1.0, fx.a * smoothstep(0.003, 0.012, abs(fx.g)), k0.z > 0.0);              // мелочь, которую прошлые кадры не подтвердили (снег, шум сжатия) или меньше ступени видео, не усиливаем
  let gRest = 1.0 + kVol * mix(-0.12, 0.30 * sure, near) * (1.0 - 0.85 * skin);
  var bT = bL + kVol * (volD(bL, z, cz.z, skin, s3.x, s3.z, 1.0 - (1.0 - fog) * s4.z) - s4.y * volW(bL) * (1.0 - skin));

  // ночь: середина теней поднимается, чёрное остаётся чёрным
  let up = kNig * night * (1.0 - fog);
  bT += up * 0.045 * smoothstep(s0.y + 0.02, s0.y + 0.16, bT) * smoothstep(0.62, 0.36, bT);
  bT -= up * 0.040 * smoothstep(s0.y + 0.10, s0.y - 0.04, bT);

  var Lo = bT + (bS - bL) * gForm + (L - bS) * gRest;
  Lo -= (gForm - 1.0) * co.x * (fx.g - fx.b * (1.0 - clean)) * (1.0 - sure) * mix(0.6, 1.0, skin);      // на фактурном месте мелочь сидит внутри «формы»: неподтверждённую оттуда вынимаем
  Lo += kTex * fx.r * smoothstep(0.10, 0.45, near) * (1.0 - 0.80 * skin);

  // в почти чёрном одна ступень видео = 0,07 L: любое усиление рисует контуры. У белого не выбивать рисунок облаков и снега
  Lo = lab.x + (Lo - lab.x) * smoothstep(0.10, 0.30, bS) * select(1.0, smoothstep(1.0, 0.78, bS) * 0.85 + 0.15, Lo > lab.x);

  // глаз после склейки: из темноты на свет слепит и отпускает, со света в темноту тени проступают
  let ad = kNig * clamp(s4.x, -1.2, 1.2);
  Lo *= exp2(ad * 0.14);

  // цвет: плотность как у плёнки (насыщенное гуще и чуть темнее), Хант возвращает цвет теням; серое и кожа почти на месте
  let ch = length(lab.yz);
  let gradeK = smoothstep(0.010, 0.040, s1.z);           // чёрно-белый и выцветший фильм остаётся собой
  let hu = atan2(lab.z, lab.y);
  let sk2 = max(skin, smoothstep(0.35, 0.55, hu) * smoothstep(1.70, 1.48, hu) * smoothstep(0.20, 0.15, ch));     // сама маска размыта, край лица ловим по оттенку: кожу не красим совсем
  let kc = kCol * gradeK * (1.0 - sk2);
  let sat = smoothstep(0.008, 0.07, ch) * smoothstep(0.24, 0.11, ch);
  // красное (рыжие волосы, губы, кожа в красном свете) насыщать нельзя: в тёмном оно сразу читается малиновым
  let red = smoothstep(0.95, 0.65, hu) * smoothstep(-0.7, -0.3, hu);
  let gc = 1.0 + (1.0 - red) * (kc * (0.30 + 0.30 * smoothstep(0.75, 0.25, Lo)) * sat + kVol * 0.24 * (near - 0.45) * (1.0 - sk2) * smoothstep(0.24, 0.11, ch));
  // плотность считается от средней по кадру: насыщенное темнее, серое чуть светлее, кадр целиком не темнеет
  Lo -= kc * 0.075 * (smoothstep(0.03, 0.18, ch) - min(s2.x, 0.6)) * smoothstep(0.15, 0.45, Lo) * smoothstep(1.0, 0.8, Lo);
  Lo = max(Lo, 0.0);
  let ab = lab.yz * gc * clamp(mix(1.0, Lo / max(lab.x, 0.02), 0.6), 0.6, 1.5);
  if (Lo > 0.90 && Lo > lab.x) { Lo = max(lab.x, 0.90 + (Lo - 0.90) / (1.0 + (Lo - 0.90) * 6.0)); }
  // вышли за охват sRGB: сводим цвет к серому той же яркости, а не обрезаем канал (обрезка даёт кислотный красный)
  var o = oklab2lin(vec3f(Lo, ab));
  let y = max(luma(o), 0.0); let mn = min(o.r, min(o.g, o.b));
  if (mn < 0.0) { o = mix(vec3f(y), o, clamp(y / max(y - mn, 1e-5), 0.0, 1.0)); }
  o = max(o, vec3f(0.0));
  // очень насыщенное (рыжие волосы у огня, неон): у края охвата оттенок уползает в малиновый, поэтому берём каналы фильма и меняем только яркость
  let yc = max(luma(c), 1e-4);
  o = mix(o, c * min(luma(o) / yc, 1.0 / max(max(c.r, max(c.g, c.b)), 1e-3)), smoothstep(0.09, 0.16, ch));

  // лампы: свет ложится на предметы вокруг (умножение) и светится в глазу (сложение)
  let gl = textureSampleLevel(film_gl, samp, p.uv, 0.0).rgb;
  let il = textureSampleLevel(film_il, samp, p.uv, 0.0).rgb;
  let kg = kNig * (0.20 + 0.80 * smoothstep(0.62, 0.36, mean));
  let li = kg * 4.0 * il * (1.0 - 0.6 * skin) * (1.0 - k1.w);
  o = o * (1.0 + li / (1.0 + li * 1.2)) + gl * kg * 0.6 * (1.0 - 0.5 * skin) * max(vec3f(1.0) - o, vec3f(0.0));

  if (k1.z > 0.5) {
    if (k1.z < 1.5) { return vec3f(z * z); }
    if (k1.z < 2.5) { return vec3f(skin); }
    if (k1.z < 3.5) { return gl * 3.0; }
    if (k1.z < 4.5) { return vec3f(fx.a); }
    if (k1.z < 5.5) { return vec3f(0.2 + fx.r * 4.0); }
    return il * 3.0;
  }
  return o;
}`;

// ---------------------------------------------------------------- фишки
const IDS = { volume: 'film-volume', night: 'film-night', texture: 'film-texture', color: 'film-color' };
const kOf = (key) => { const m = UDAR.mods.find((x) => x.id === IDS[key]); return m && m._ok && m.settings.on ? m.settings.strength / 100 : 0; };
const G = 'Кино';
const feature = (key, title, hint, o) => UDAR.register({ id: IDS[key], title, hint, group: G, defaultOn: false, full: true, encode: () => false, ...o });
feature('volume', 'Объём', 'Лица и предметы выходят вперёд, фон отступает', { needs: ['depth'] });
feature('night', 'Ночь и лампы', 'Тени читаются, лампы светят на всё вокруг, глаз привыкает к свету после склейки');
feature('texture', 'Фактура', 'Кожа, ткань, камень: детали собираются из соседних кадров');
feature('color', 'Плотный цвет', 'Цвет гуще, как на плёнке; кожа и серое на месте');
// Пробовали и убрали: «Блеск» (блики на воде и так белые, в SDR ярче некуда; сильнее = кайма по краям металла) и «Режиссёр» (сила по типу сцены и по тишине: глазом не видно)

let T = null, P = null, B = null, ctx = null, i = 0, W = 0, HH = 0, fine = false, lit = false;
function free() { if (T) for (const k in T) T[k].destroy(); if (B) for (const k in B) (Array.isArray(B[k]) ? B[k] : [B[k]]).forEach((b) => b.destroy()); T = B = null; }
UDAR.register({
  id: 'film-core', title: 'Кино: общие проходы', group: G, hidden: true, defaultOn: true, order: -5, debug: 0,
  grade: {
    vec4: 2, fn: 'film_grade', wgsl: GRADE,
    textures: { film_fx: () => (fine ? T.fx : ctx.gpu.zero), film_foc: () => T.foc2, film_co: () => T.co2, film_cz: () => T.cz2, film_gl: () => (lit ? T.gl : ctx.gpu.zero), film_il: () => (lit ? T.il : ctx.gpu.zero), film_mood: () => T.mood },
    uniforms() { return [kOf('volume'), kOf('night'), kOf('texture'), 0, kOf('color'), 0, this.dbg || 0, UDAR.mods.some((m) => m.id === 'relight' && m._ok && m.settings.on && m.settings.strength > 0) ? 1 : 0]; },
  },
  init(c) {
    ctx = c; const g = c.gpu;
    P = { down: g.pass('кино 1/4', FS_DOWN, H), bin: g.compute('кино гист', CS_BIN), mood: g.compute('кино режиссёр', CS_MOOD), focus: g.pass('кино фокус', FS_FOCUS, H), blur: g.pass('кино размытие', FS_BLUR, H), blur2: g.pass('кино размытие 2', FS_BLUR2, [H, H]),
      mom: g.pass('кино моменты', FS_MOM, [H, H]), coef: g.pass('кино коэф', FS_COEF, [H, H]), acc: g.pass('кино накопление', FS_ACC, H), fx: g.pass('кино фактура', FS_FX, H), lamp: g.pass('кино лампы', FS_LAMP, H), glow: g.pass('кино свет', FS_GLOW, [H, H]) };
  },
  resize(w, h) {
    free(); W = w; HH = h; const g = ctx.gpu, t = (k, l) => g.tex(Math.ceil(w / k), Math.ceil(h / k), H, l);
    T = { q4: t(4), foc: t(8), foc2: t(8), mom: t(8), z0: t(8), z1: t(8), tmp: t(8), tmp2: t(8), sm: t(8), lg: t(16), sup: t(16), tmp16: t(16), co: t(8), cz: t(8), co2: t(8), cz2: t(8), a0: t(1), a1: t(1), fx: t(1), lamp: t(4), g1: t(8), g1t: t(8), g2: t(16), g2t: t(16), g3: t(32), g3t: t(32), gl: t(8), il: t(8), mood: g.stex(8, 1, 'rgba32float') };
    const SB = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST;
    const bl = (k, s) => [g.uni([1 / Math.ceil(w / k), 0, s, 0]), g.uni([0, 1 / Math.ceil(h / k), s, 0])];
    B = { hist: g.buf(320, SB), s: g.buf(128, SB), k: g.uni([0, 0, 0, 0]), b5: bl(8, 5), bs: bl(8, Math.max(2, w / 8 * 0.012)), bl: bl(16, Math.max(3, w / 16 * 0.05)), b3: bl(8, 3), b2: bl(8, 2), g2: bl(16, 4), g3: bl(32, 7) };
    ctx.shared.filmMood = T.mood;                         // 5 текселей: средняя, чёрное, 10%, медиана | 90%, 99%, хрома, кожа | мелочь, скорость, адаптация, ночь | глубина, разброс, яркость, туман | скачок света
  },
  encode(f) {
    const need = ['volume', 'night', 'texture', 'color'].some((k) => kOf(k) > 0);
    if (!need) return false;
    const g = ctx.gpu, e = f.enc, S = g.sampLin, st = f.A.statBuf, src = f.srcFull;
    const blur = (a, tmp, b, u) => { g.run(e, P.blur, tmp, [S, u[0], a]); g.run(e, P.blur, b, [S, u[1], tmp]); };
    i ^= 1; const cur = i ? T.a1 : T.a0, old = i ? T.a0 : T.a1, zc = i ? T.z1 : T.z0, zo = i ? T.z0 : T.z1;
    g.run(e, P.down, T.q4, [S, src]);
    g.dispatch(e, P.bin, [T.q4, B.hist], Math.ceil(W / 64), Math.ceil(HH / 64));
    g.run(e, P.focus, T.foc, [src, T.q4]);
    blur(T.foc, T.tmp, T.foc2, B.b5);
    const dep = f.A.depth, dk = dep ? Math.max(0, Math.min(1, (f.A.depthK - 0.4) / 0.5)) : 0; g.write(B.k, [dk, 0, 0, 0]);
    g.run(e, P.mom, [T.mom, zc], [S, f.F, T.q4, T.foc2, dep || g.zero, zo, st, B.k]);
    blur(T.mom, T.tmp, T.sm, B.bs); blur(T.mom, T.tmp16, T.lg, B.bl); blur(T.foc2, T.tmp16, T.sup, B.bl);
    g.dispatch(e, P.mood, [B.hist, f.F, B.s, f.A.flow, st, T.mood, T.sm, T.lg, T.foc2, T.sup], 1);
    g.run(e, P.coef, [T.co, T.cz], [S, T.sm, T.lg, T.sup, B.s]);
    g.run(e, P.blur2, [T.tmp, T.tmp2], [S, B.b3[0], T.co, T.cz]); g.run(e, P.blur2, [T.co2, T.cz2], [S, B.b3[1], T.tmp, T.tmp2]);
    // самое дорогое (два прохода во весь кадр) только когда нужно и железо успевает
    fine = kOf('texture') > 0 && f.quality > 0; lit = kOf('night') > 0;
    if (fine) { g.run(e, P.acc, cur, [S, f.F, src, old, f.A.flow, st]); g.run(e, P.fx, T.fx, [src, cur]); }
    if (!lit) return true;
    g.run(e, P.lamp, T.lamp, [S, T.q4, B.s, T.cz2]);
    blur(T.lamp, T.g1t, T.g1, B.b2); blur(T.g1, T.g2t, T.g2, B.g2); blur(T.g2, T.g3t, T.g3, B.g3);
    g.run(e, P.glow, [T.gl, T.il], [S, T.g1, T.g2, T.g3]);
    return true;
  },
  destroy() { free(); P = null; },
});

})(); } catch (e) { console.error('[Удар] film:', e); }
R.on('fx', (v) => UDAR.applyOn(v));
for (const id of ["relight", "air", "film-volume", "film-night", "film-texture", "film-color", "phys-fire", "phys-sparks", "phys-bass", "frame"]) R.on('mod.' + id, (v) => UDAR.applyMod(id, v));
for (const [id, k] of [["relight", "strength"], ["relight", "lamps"], ["relight", "amb"], ["air", "strength"], ["film-volume", "strength"], ["film-night", "strength"], ["film-texture", "strength"], ["film-color", "strength"], ["phys-fire", "strength"], ["phys-fire", "glare"], ["phys-sparks", "strength"], ["phys-bass", "strength"], ["frame", "strength"], ["frame", "inset"], ["frame", "always"], ["frame", "fly"]]) R.on('mod.' + id + '.' + k, (v) => UDAR.applyParam(id, k, v));
UDAR.start(LIFE);
};

// ---------------------------------------------------------------------- запуск
// каждый модуль в своём try/catch; prefix = префикс его ключей в хранилище
function run(name, prefix) {
  const g = R.gm(prefix);
  try { MODULES[name](g.GM_getValue, g.GM_setValue, g.GM_listValues, g.GM_deleteValue, g.GM_addValueChangeListener, g.GM_registerMenuCommand, g.GM_unregisterMenuCommand); } catch (e) { console.error('[' + R.id + ':' + name + ']', e); }
}
function whenReady(f) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(f, 0), { once: true }); else setTimeout(f, 0); }
let LIFE = null;
rikiAddon(R, { api: 1, key: 'on', buttons: [['btn.udar', '.art-control-a-udar']], run(life) { LIFE = life; if (document.querySelector('.art-control-a-udar')) return console.warn('[udar] скрипт стоит дважды: эта копия молчит'); run('udar'); } });

*/};
  const text = (f) => { const t = f.toString(); return t.slice(t.indexOf('/*') + 2, t.lastIndexOf('*/')).replaceAll('*\u2215', '*/'); };
  const go = function () {
  let f;
  try { f = new Function("GM_getValue", "GM_setValue", "GM_listValues", "GM_deleteValue", "GM_addValueChangeListener", "GM_registerMenuCommand", "GM_openInTab", "GM_unregisterMenuCommand", "PAGE_CODE", text(CODE)); } catch (e) { console.error('[Удар] не запустился:', e); return; }
  f(typeof GM_getValue === 'function' ? GM_getValue : undefined, typeof GM_setValue === 'function' ? GM_setValue : undefined, typeof GM_listValues === 'function' ? GM_listValues : undefined, typeof GM_deleteValue === 'function' ? GM_deleteValue : undefined, typeof GM_addValueChangeListener === 'function' ? GM_addValueChangeListener : undefined, typeof GM_registerMenuCommand === 'function' ? GM_registerMenuCommand : undefined, typeof GM_openInTab === 'function' ? GM_openInTab : undefined, typeof GM_unregisterMenuCommand === 'function' ? GM_unregisterMenuCommand : undefined, text(PAGE));
  };
  // во фрейме работаем только в своём: Krasview, фильм поверх каталога (тот же домен, id kvl-film)
  if (window.top !== window.self) {
    let f = null; try { f = window.frameElement; } catch (e) { /* чужой домен */ }
    if (!f || f.id !== 'kvl-film' || !/(^|\.)(zseek|smartkino|sersoap|hlamer|krasview|qanime)\.ru$/.test(location.hostname)) return;
  }
  const h = location.hostname;
  const under = (b) => { const d = h.length - b.length; if (typeof b !== 'string' || b.length < 3 || d < 0 || (d > 0 && h[d - 1] !== '.')) return false; for (let i = 0; i < b.length; i++) if (h[d + i] !== b[i]) return false; return true; };
  const mine = () => {   // адреса Kinopub из настроек (второй ключ: хранилище версий до 1.3)
    try { const x = GM_getValue('riki:i:shared/kinopub.hosts') || GM_getValue('riki:doc').items['shared/kinopub.hosts'], a = x.v; for (let i = 0; i < a.length; i++) if (under(a[i])) return true; } catch (e) { /* адрес не задан */ }
    return false;
  };
  const kpBus = (go) => {
    if (window !== window.top) return;
    const bus = document.__rikiKp || (document.__rikiKp = { got: {}, subs: [], asked: false });
    const KEYS = ['kinopub.hosts', 'kinopub.skip'], ID = 'riki:i:shared/';
    const read = (k) => {
      try { const x = GM_getValue(ID + k); if (x && Array.isArray(x.v)) return x; } catch (e) { /* ещё не записано */ }
      try { const x = GM_getValue('riki:doc').items['shared/' + k]; if (x && Array.isArray(x.v)) return x; } catch (e) { /* старого хранилища нет */ }
      return null;
    };
    const newer = (a, b) => !b || (+a.t || 0) > (+b.t || 0);
    // новее по времени побеждает целиком: так же расходится и удаление адреса, старая копия его не вернёт
    const publish = (k, item) => { if (newer(item, bus.got[k])) { bus.got[k] = item; for (const f of bus.subs) { try { f(k, item); } catch (e) { console.error(e); } } } };
    let started = false;
    const take = (k, item) => {
      if (newer(item, read(k))) GM_setValue(ID + k, { v: item.v.slice(), t: item.t });
      if (go && !started && k === 'kinopub.hosts' && document.readyState === 'loading' && mine()) { started = true; go(); }
    };
    bus.subs.push(take);
    for (const k of KEYS) if (bus.got[k]) take(k, bus.got[k]);
    for (const k of KEYS) { const x = read(k); if (x) publish(k, x); }
    if (!go || location.protocol !== 'https:') return;

    const has = (k) => { const x = bus.got[k]; return !!x && x.v.some(under); };
    const add = (k) => {
      const old = bus.got[k], v = old ? old.v.filter((a) => a !== h) : [];
      // новый адрес первым: по нему Кинопоиск строит ссылку
      publish(k, { v: [h].concat(v), t: Math.max(Date.now(), ((old && +old.t) || 0) + 1) });
    };
    // главные метки вместе: тело, страница и форма поиска сайта; к ним общий для зеркал адрес подсказок или, если он сменился, меню и стили сайта
    const drop = (k) => { const old = bus.got[k]; if (old && old.v.some(under)) publish(k, { v: old.v.filter((a) => !under(a)), t: Math.max(Date.now(), (+old.t || 0) + 1) }); };
    const enable = () => { drop('kinopub.skip'); add('kinopub.hosts'); setTimeout(() => location.reload(), 400); };
    const looks = () => {
      if (!document.body || !document.body.classList.contains('kp-body') || !document.querySelector('main#content > .kp-page')) return false;
      const f = document.querySelector('form.kp-search[action="/item/search"][data-kp-typeahead]');
      if (!f) return false;
      return f.getAttribute('data-kp-typeahead').indexOf('https://api.kinopub.link/') === 0 || (!!document.querySelector('.kp-sidebar, .kp-topbar')
        && !!document.querySelector('link[rel="stylesheet"][href*="tokens.css"]') && !!document.querySelector('link[rel="stylesheet"][href*="components.css"]'));
    };

    const card = () => {
      const host = document.createElement('div');
      host.setAttribute('popover', 'manual');   // верхний слой: стили и z-index страницы карточку не накрывают
      host.style.cssText = 'all:initial!important;position:fixed!important;inset:auto 0 16px 0!important;margin:0 auto!important;width:min(420px,calc(100vw - 32px))!important;'
        + 'height:max-content!important;opacity:1!important;visibility:visible!important;filter:none!important;transform:none!important;z-index:2147483647!important;display:block!important';
      const root = host.attachShadow({ mode: 'closed' });
      const el = (tag, text, cls) => { const e = document.createElement(tag); if (text) e.textContent = text; if (cls) e.className = cls; return e; };
      // all:initial: стили хозяина страница может менять, а они наследуются внутрь (прозрачная заливка букв спрятала бы адрес)
      const style = el('style', '.c{all:initial;display:block;box-sizing:border-box;font:14px/1.45 system-ui,sans-serif;color:#f2f2f4;background:#1d1d22;border:1px solid #3a3a42;border-radius:14px;padding:14px 16px;box-shadow:0 8px 30px rgba(0,0,0,.45)}'
        + 'p{margin:0 0 4px}.a{color:#a9a9b3;font-size:12px;margin:0 0 12px;overflow-wrap:anywhere}.r{display:flex;gap:8px;justify-content:flex-end}'
        + 'button{font:600 14px system-ui,sans-serif;border:0;border-radius:9px;padding:8px 14px;cursor:pointer;background:#34343c;color:#f2f2f4}button.y{background:#0c8350;color:#fff}button:disabled{opacity:.5;cursor:default}');
      const box = el('div', '', 'c'), row = el('div', '', 'r'), no = el('button', 'Не здесь'), yes = el('button', 'Включить', 'y');
      no.type = yes.type = 'button';
      row.append(no, yes);
      box.append(el('p', 'Похоже, это Kinopub. Включить здесь новый дизайн и плеер?'), el('p', 'Адрес: ' + h, 'a'), row);
      root.append(style, box);
      document.documentElement.appendChild(host);
      try { host.showPopover(); } catch (e) { /* старый браузер: остаётся z-index */ }
      // кнопки включаются, когда карточка 800 мс подряд видна целиком и без подмен: щелчок, начатый до появления, не считается,
      // а накрытая, обрезанная или на миг показанная не нажимается. isVisible есть только в Chromium, без него считаем от создания
      let timer = 0;
      const arm = (seen) => {
        clearTimeout(timer); yes.disabled = no.disabled = true;
        if (seen) timer = setTimeout(() => { yes.disabled = no.disabled = false; }, 800);
      };
      arm(false);
      new IntersectionObserver((list) => {
        const x = list[list.length - 1];
        arm(x.isVisible === undefined || (x.isVisible && x.intersectionRatio > 0.99));
      }, { trackVisibility: true, delay: 100, threshold: [0, 0.5, 0.99, 1] }).observe(box);
      // щелчок настоящий, мышью или пальцем, и карточка в этот момент действительно видна и ничем не накрыта
      const real = (e) => {
        if (!e.isTrusted || !e.detail) return false;
        for (const n of [host, document.documentElement, document.body]) { const s = n && getComputedStyle(n); if (s && (+s.opacity < 0.9 || s.visibility !== 'visible' || s.filter !== 'none' || (s.maskImage || 'none') !== 'none')) return false; }
        return document.elementFromPoint(e.clientX, e.clientY) === host;
      };
      yes.addEventListener('click', (e) => { if (!real(e)) return; host.remove(); enable(); });
      no.addEventListener('click', (e) => {
        if (!real(e)) return;
        add('kinopub.skip');
        box.replaceChildren(el('p', 'Передумаете: значок Violentmonkey → Включить на этом сайте'));
        setTimeout(() => host.remove(), 4000);
      });
    };

    const ask = () => {
      if (has('kinopub.hosts') || !looks()) return;
      // пункт меню один на все скрипты: есть на узнанном сайте и после «Не здесь»
      if (!bus.menu && typeof GM_registerMenuCommand === 'function') { bus.menu = true; GM_registerMenuCommand('Включить на этом сайте', enable); }
      if (bus.asked || has('kinopub.skip')) return;
      bus.asked = true;   // вопрос один на все скрипты
      card();
    };
    // после остальных скриптов документа: к этому времени адрес, известный любому из них, уже опубликован
    const later = () => setTimeout(ask, 0);
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', later, { once: true }); else later();
  };
  if (!(h === 'example.com' || under('zseek.ru') || under('smartkino.ru') || under('sersoap.ru') || under('hlamer.ru') || under('krasview.ru') || under('qanime.ru') || mine())) { kpBus(go); return; }
  kpBus();
  go();
})();
