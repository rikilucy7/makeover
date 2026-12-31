// ==UserScript==
// @name         Плеер
// @namespace    riki.player
// @version      3.25.8
// @description  Свой плеер для Kinopub и Krasview: озвучки, качество, субтитры, серии, «до HH:MM (N мин)», кадр без чёрных полос и подсветка. Картинка, звук и «Удар» ставятся отдельными дополнениями. Настройки и свой адрес Kinopub: https://example.com/RikiLucy7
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
// @resource     artplayer https://cdn.jsdelivr.net/npm/artplayer@5.4.0/dist/artplayer.js
// @resource     shaka https://cdn.jsdelivr.net/npm/shaka-player@5.3.9/dist/shaka-player.compiled.js
// @resource     hls https://cdn.jsdelivr.net/npm/hls.js@1.7.5/dist/hls.min.js
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_listValues
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @grant        GM_openInTab
// @grant        GM_getResourceText
// @inject-into  content
// @run-at       document-start
// @updateURL    https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/player.user.js
// @downloadURL  https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/player.user.js
// ==/UserScript==

/*
 * Плеер: собрано tools/build-player.py из uniplayer 0.3.4 и kinopub-frame 2.4.1; не править руками.
 * Забирает страницу у любого старого экземпляра Uniplayer при любом порядке загрузки. Допы подключаются через window.__uniplayer, интерфейс 1–1
 * (описание в src/player/addon.js).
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
const R = rikiInit(Object.assign({ name: "Плеер", version: "3.25.8" }, {
    id: 'player', icon: 'M7 4.500v15l12.500-7.500z', order: 5, was: ['krasview-player', 'kinopub-player', 'player-2'], provides: { api: [1, 1] },
    roles: [{ id: 'kinopub-player', title: 'Плеер на Kinopub', rank: 3, on: 'kinopub' }, { id: 'krasview-player', title: 'Плеер на Krasview', rank: 3, on: 'krasview' }],
    shared: [{ key: 'kinopub.hosts', group: 'Адреса сайтов', type: 'hosts', def: [], label: 'Свой адрес Kinopub', placeholder: 'адрес из строки браузера',
      hint: 'Скрипты Kinopub работают только на этих адресах. Первый в списке используется для ссылок с Кинопоиска.' },
    { key: 'kinopub.skip', group: 'Адреса сайтов', type: 'hosts', def: [], label: 'Где вы ответили «Не здесь»', move: 'kinopub.hosts', moveLabel: 'Включить',
      hint: '«Включить» переносит адрес в список выше. «Убрать»: скрипты снова спросят на этом сайте.' }, { key: 'native.pages', group: 'Плеер', type: 'list', def: [], label: 'Страницы, где оставить плеер сайта', placeholder: 'адрес страницы без https://',
      hint: 'На этих страницах Плеер не включается. Чтобы добавить страницу, откройте на ней меню Violentmonkey и нажмите «Настройки».' }],
    sections: [
      { id: 'look', title: 'Вид', items: [
        { key: 'accent', gm: 'accent', type: 'choice', def: 'orange', live: true, label: 'Цвет плеера', hint: 'Полоса, отметки в меню и включённые кнопки дополнений. На Kinopub с редизайном плеер всегда золотой, как сайт.',
          options: [['orange', 'Оранжевый'], ['blue', 'Синий'], ['green', 'Зелёный'], ['red', 'Красный'], ['white', 'Белый'], ['own', 'Свой цвет']] },
        { key: 'accentOwn', gm: 'accentOwn', type: 'color', def: '#ff7a1a', live: true, when: { on: 'accent', eq: 'own', why: 'Выберите выше «Свой цвет»' }, label: 'Свой цвет' },
        { key: 'bar', gm: 'bar', type: 'choice', def: 'normal', live: true, label: 'Толщина полосы', options: [['thin', 'Тонкая'], ['normal', 'Обычная'], ['thick', 'Толстая']] },
        { key: 'barFrames', gm: 'barFrames', type: 'bool', def: true, live: true, label: 'Кадр над полосой', find: 'превью, миниатюры, перемотка', hint: 'Ведёте по полосе перемотки и видите, что в этом месте фильма. Работает на Kinopub.' },
      ] },
      { id: 'control', title: 'Управление', items: [
        { key: 'wheel', gm: 'wheel', type: 'choice', def: 'quarter', live: true, label: 'Громкость колесом', find: 'мышь, прокрутка', hint: 'Где колесо меняет громкость. В остальных местах оно листает страницу, в полном экране работает по всему кадру.',
          options: [['quarter', 'Правая нижняя четверть'], ['half', 'Правая половина'], ['full', 'Весь плеер'], ['off', 'Выключено']] },
        { key: 'wake', gm: 'wake', type: 'choice', def: 80, live: true, label: 'Показывать кнопки от движения мыши', find: 'курсор, панель, задел, случайно, расстояние', hint: 'Сколько провести мышью, чтобы поверх фильма появились кнопки. Случайный толчок их не вызовет.',
          options: [[0, 'Сразу'], [40, 'Чуть провести'], [80, 'Провести немного'], [160, 'Провести подальше']] },
        { key: 'mediaKeys', gm: 'mediaKeys', type: 'bool', def: true, label: 'Кнопки на наушниках и клавиши паузы на клавиатуре' },
        { key: 'awayPause', gm: 'awayPause', type: 'bool', def: false, live: true, label: 'Пауза, когда уходите в другое окно', find: 'фокус, вкладка, свернуть', hint: 'Вернётесь, и фильм продолжится сам. Щелчок в адресную строку или меню браузера тоже ставит паузу.' },
        { key: 'origBtn', gm: 'origBtn', type: 'bool', def: true, live: true, label: 'Кнопки «Как в оригинале» на экране', find: 'оригинал, субтитры, озвучка, шутка, перемотать', hint: 'Отматывает назад, включает оригинальную озвучку и субтитры на двух языках, потом всё возвращает. Клавиша O.' },
        { key: 'origSec', gm: 'origSec', type: 'choice', def: 10, live: true, when: { on: 'origBtn', eq: true, why: 'Включите кнопку выше' }, label: 'На сколько отматывают большая кнопка и клавиша O', options: [[5, '5 секунд'], [10, '10 секунд'], [15, '15 секунд'], [20, '20 секунд'], [30, '30 секунд'], [60, '1 минута']] },
        { key: 'origBack', gm: 'origBack', type: 'bool', def: true, live: true, when: { on: 'origBtn', eq: true, why: 'Включите кнопку выше' }, label: 'Возвращать озвучку самому', hint: 'Когда фильм дойдёт до места, где вы нажали кнопку. Выключено: вернуть кнопкой в углу кадра.' },
        { key: 'origTop', gm: 'origTop', type: 'bool', def: true, live: true, when: { on: 'origBtn', eq: true, why: 'Включите кнопку выше' }, label: '«Как в оригинале»: субтитры оригинала' },
        { key: 'origRu', gm: 'origRu', type: 'bool', def: true, live: true, when: { on: 'origBtn', eq: true, why: 'Включите кнопку выше' }, label: '«Как в оригинале»: перевод под ними' },
        { key: 'origSubs', gm: 'origSubs', type: 'range', min: 70, max: 250, unit: '%', def: 100, live: true, when: { on: 'origBtn', eq: true, why: 'Включите кнопку выше' }, label: '«Как в оригинале»: размер субтитров' },
        { key: 'origVoiceOn', gm: 'origVoiceOn', type: 'bool', def: false, live: true, when: { on: 'origBtn', eq: true, why: 'Включите кнопку выше' }, label: '«Как в оригинале»: речь громче', hint: 'Пока идёт отрывок, голоса громче и чётче, остальное чуть тише. Нужен скрипт «Звук».' },
        { key: 'origVoice', gm: 'origVoice', type: 'range', min: 5, max: 100, unit: '%', def: 50, live: true, when: { on: 'origVoiceOn', eq: true, why: 'Включите «речь громче» выше' }, label: '«Как в оригинале»: насколько громче речь' },
        { key: 'lazy', gm: 'lazy', type: 'bool', def: true, label: 'Загружать видео только после «Играть»', hint: 'Выключено: видео готовится сразу при открытии страницы.' },
        { key: 'loadInfo', gm: 'loadInfo', type: 'bool', def: true, live: true, label: 'Подробности загрузки', find: 'кружок, лоадер, крутится, скорость, буфер', hint: 'Под кружком загрузки: что происходит, сколько скачано, скорость и сколько ещё ждать.' },
        { key: 'ahead', gm: 'ahead', type: 'choice', def: 300, live: true, label: 'Запас фильма вперёд', find: 'буфер, кэш, диск, обрыв, интернет, тормозит', hint: 'Переживает провалы сети. Лежит на диске и стирается сам; при 5 минутах это около 300 МБ в 1080p. При 1 минуте диск не используется.', options: [[60, '1 минута'], [300, '5 минут'], [600, '10 минут']] },
        { key: 'aheadBy', gm: 'aheadBy', type: 'choice', def: 2, live: true, label: 'Во сколько потоков набирать запас', find: 'буфер, параллельно, закачка, скорость', hint: 'Больше потоков: запас набирается быстрее, если сервер отвечает с задержкой. Только на Kinopub. На слабом интернете всегда один.', options: [[1, '1'], [2, '2'], [3, '3']] },
        { key: 'netWarn', gm: 'netWarn', type: 'bool', def: true, live: true, label: 'Показывать проблемы с сетью', find: 'скорость, мбит, нет сети, интернет', hint: 'Строка в углу, когда фильм идёт быстрее, чем скачивается.' },
        { key: 'pausehide', gm: 'pausehide', type: 'bool', def: true, live: true, label: 'Прятать большой значок на паузе' },
        { key: 'timeLeft', gm: 'timeLeft', type: 'bool', def: true, live: true, label: 'Сколько осталось и во сколько закончится' },
        { key: 'hideTime', gm: 'hideTime', type: 'bool', def: false, live: true, label: 'Скрыть время и полосу', find: 'время, полоса, осталось, прошло, длительность', hint: 'Не видно, сколько прошло и сколько осталось. То же самое в плеере: щёлкните по времени, вернуть — «Показать время».' },
        { key: 'fps', gm: 'fps', type: 'bool', def: true, live: true, label: 'Сведения о видео в углу', find: 'скрыть, убрать, цифры, инфо, правый верхний угол, fps, гпу, сеть', hint: 'Кадры, качество, сеть и звук. Видны вместе с кнопками; щёлкните по ним, и они останутся. Жёлтая строка: кадры теряются. Выключено: в углу ничего нет.' },
      ] },
      { id: 'subs', title: 'Субтитры', hint: 'Общий вид для обычных субтитров и «Как в оригинале». То же есть в плеере: значок микрофона, «Вид и сдвиг субтитров». Сдвиг там же или клавишами G и H, свой файл — «Открыть файл…» или бросить на плеер.', items: [
        { key: 'subSize', gm: 'subSize', type: 'range', min: 50, max: 250, unit: '%', def: 100, live: true, label: 'Размер субтитров', find: 'крупнее, мельче, буквы', hint: 'У «Как в оригинале» свой размер.' },
        { key: 'subColor', gm: 'subColor', type: 'choice', def: 'white', live: true, label: 'Цвет субтитров', find: 'жёлтые, серые', options: [['white', 'Белый'], ['soft', 'Мягкий белый'], ['yellow', 'Жёлтый']] },
        { key: 'subBack', gm: 'subBack', type: 'choice', def: 'std', live: true, label: 'Фон субтитров', find: 'плашка, тень, обводка, плохо видно, снег', options: [['std', 'Обычный'], ['half', 'Полупрозрачная плашка'], ['solid', 'Плотная плашка'], ['none', 'Без фона, с обводкой']] },
        { key: 'subPos', gm: 'subPos', type: 'range', min: 0, max: 30, unit: '%', def: 0, live: true, label: 'Поднять субтитры от низа', find: 'высота, положение' },
      ] },
      { id: 'skip', title: 'Пропуск', hint: 'Заставки и титры в сериалах. Метки: IntroDB (introdb.app) и SkipDB (skipdb.tv), лицензия ODbL. Где меток нет, плеер ищет заставку по звуку, сравнивая с соседней серией (до 40 МБ на серию, а когда заставка уже известна, до 15). Пока в точности метки нет уверенности, вместо прыжка появляется кнопка (Enter).', when: { set: 'shared/kinopub.hosts', why: 'Укажите адрес Kinopub' }, items: [
        { key: 'skip', gm: 'skip', type: 'bool', def: true, live: true, main: true, label: 'Пропуск заставок и титров', find: 'отключить, выключить, пропускать', hint: 'Выключено: ни прыжков, ни кнопок, ни строки «Пропуск» в плеере, и ничего не скачивается.' },
        { key: 'skipIntro', gm: 'skipIntro', type: 'choice', def: 'auto', live: true, when: { on: 'skip', eq: true, why: 'Включите пропуск выше' }, label: 'Заставка', find: 'пропустить, опенинг, интро', options: [['auto', 'Пропускать автоматически'], ['button', 'Только показывать кнопку'], ['off', 'Не пропускать']] },
        { key: 'skipRecap', gm: 'skipRecap', type: 'choice', def: 'auto', live: true, when: { on: 'skip', eq: true, why: 'Включите пропуск выше' }, label: 'Пересказ прошлых серий', find: 'пропустить, в прошлых сериях', options: [['auto', 'Пропускать автоматически'], ['button', 'Только показывать кнопку'], ['off', 'Не пропускать']] },
        { key: 'skipCredits', gm: 'skipCredits', type: 'choice', def: 'next', live: true, when: { on: 'skip', eq: true, why: 'Включите пропуск выше' }, label: 'Титры', find: 'пропустить, следующая серия, сцена после титров', hint: 'В сериале включается следующая серия. Если после титров есть сцена, прыжок будет к ней, в фильмах тоже.', options: [['next', 'Пропускать автоматически'], ['button', 'Только показывать кнопку'], ['off', 'Не пропускать']] },
        { key: 'skipWait', gm: 'skipWait', type: 'choice', def: '3', live: true, when: { on: 'skip', eq: true, why: 'Включите пропуск выше' }, label: 'Предупреждать перед пропуском', find: 'отсчёт, отменить пропуск', hint: 'Перед прыжком видно, что сейчас будет пропущено: можно отменить.', options: [['0', 'Сразу'], ['2', '2 секунды'], ['3', '3 секунды'], ['5', '5 секунд']] },
      ] },
      { id: 'frame', title: 'Полосы и подсветка', items: [
        { key: 'frame', type: 'bool', def: true, live: true, label: 'Работать с полосами и подсветкой', hint: 'Выключено: кнопка и обработка исчезают целиком.' },
        { key: 'zoom', gm: 'settings', path: 'zoom', type: 'bool', def: true, live: true, needs: 'frame', see: 'kf.zoom', main: true, label: 'Убирать чёрные полосы увеличением кадра', hint: 'Края фильма по бокам при этом обрезаются. На ходу: ⌥Z (Alt+Z).' },
        { key: 'kf.mode', gm: 'settings', path: 'mode', type: 'choice', def: "bars", live: true, see: true, needs: 'zoom', label: "Как убирать полосы", options: [["bars", "Убрать полосы"], ["fill", "Заполнить экран"]] },
        { key: 'kf.maxCrop', gm: 'settings', path: 'maxCrop', type: 'range', def: 10, live: true, see: true, needs: 'zoom', label: "Обрезать по краям не больше", min: 0, max: 40, unit: "%" },
        { key: 'kf.extra', gm: 'settings', path: 'extra', type: 'range', def: 100, live: true, see: true, needs: 'zoom', label: "Увеличить ещё", min: 100, max: 150, unit: "%" },
        { key: 'ambi', gm: 'settings', path: 'ambi', type: 'bool', def: true, live: true, needs: 'frame', see: 'kf.ambi', main: true, label: 'Подсветка вокруг кадра' },
        { key: 'kf.bright', gm: 'settings', path: 'bright', type: 'range', def: 20, live: true, see: true, needs: 'ambi', label: "Яркость подсветки", min: 0, max: 100, unit: "%", main: true },
        { key: 'kf.blur', gm: 'settings', path: 'blur', type: 'range', def: 30, live: true, see: true, needs: 'ambi', label: "Размытие", min: 10, max: 120, unit: " px" },
        { key: 'kf.cont', gm: 'settings', path: 'cont', type: 'bool', def: false, live: true, see: true, needs: 'ambi', label: "Продолжение кадра", hint: "Картинка продолжается за край и дальше расплывается." },
        { key: 'kf.fall', gm: 'settings', path: 'fall', type: 'range', def: 60, live: true, see: true, needs: 'kf.cont', label: "Как быстро гаснет к краю", min: 0, max: 100, unit: "%" },
        { key: 'kf.motion', gm: 'settings', path: 'motion', type: 'bool', def: true, live: true, see: true, needs: 'kf.cont', label: "Движение в полосах", hint: "Подсветка смещается вслед за камерой." },
        { key: 'kf.soft', gm: 'settings', path: 'soft', type: 'bool', def: true, live: true, see: true, needs: 'ambi', label: "Мягкая, как на YouTube" },
        { key: 'kf.adapt', gm: 'settings', path: 'adapt', type: 'bool', def: true, live: true, see: true, needs: 'ambi', label: "Тусклее в тёмных сценах" },
        { key: 'kf.spill', gm: 'settings', path: 'spill', type: 'bool', def: true, live: true, see: true, needs: 'ambi', label: "Свет от ярких мест", hint: "Окна, лампы и взрывы светят в соседнюю полосу." },
        { key: 'kf.spillK', gm: 'settings', path: 'spillK', type: 'range', def: 30, live: true, see: true, needs: 'kf.spill', label: "Сила света", min: 0, max: 100, unit: "%" },
        { key: 'kf.seam', gm: 'settings', path: 'seam', type: 'bool', def: false, live: true, see: true, needs: 'ambi', label: "Плавный переход от кадра к подсветке", hint: "Край кадра переходит в подсветку без резкой линии, но сам край фильма темнеет." },
        { key: 'kf.seamW', gm: 'settings', path: 'seamW', type: 'range', def: 3, live: true, see: true, needs: 'kf.seam', label: "Ширина перехода", min: 0, max: 8, unit: "%" },
      ] },
      { id: 'kinopub', title: 'Kinopub', when: { set: 'shared/kinopub.hosts', why: 'Укажите адрес Kinopub' }, items: [
        { key: 'kinopub', gm: 'kp-enabled', type: 'bool', def: true, label: 'Включать Плеер вместо плеера сайта' },
        { key: 'prewarm.kinopub', gm: 'hoverPrewarm:kinopub', type: 'choice', def: 'prepare', needs: 'kinopub', label: 'Когда курсор на плеере, ещё до «Играть»', hint: '«Только подготовка» берёт списки кусков, это несколько килобайт. «Скачивать начало фильма» может занять несколько мегабайт.', options: [['off', 'Выключено'], ['prepare', 'Только подготовка'], ['full', 'Скачивать начало фильма']] },
        { key: 'autonext', type: 'choice', def: 'site', live: true, needs: 'kinopub', label: 'Следующая серия сама', find: 'автопереход, автовоспроизведение', options: [['site', 'Как в настройках сайта'], ['on', 'Включать'], ['off', 'Не включать']] },
      ] },
      { id: 'krasview', title: 'Krasview', items: [
        { key: 'krasview', gm: 'enabled', type: 'bool', def: true, label: 'Включать Плеер вместо плеера сайта' },
        { key: 'prewarm.krasview', gm: 'hoverPrewarm:krasview', type: 'bool', def: true, needs: 'krasview', label: 'Готовить видео, когда навели курсор на плеер', hint: 'Начало фильма скачивается, когда курсор задержался на плеере, ещё до «Играть». Запуск быстрее, обычно до 1–2 МБ тратится и без просмотра.' },
      ] },
      { id: 'cover', title: 'Обложка до запуска', items: [
        { key: 'cover', gm: 'cover', type: 'choice', def: 'dark', live: true, label: 'Вид', options: [['dark', 'Узор'], ['blur', 'Размытый постер']] },
        { key: 'coverLast', gm: 'coverLast', type: 'bool', def: true, label: 'Последний кадр, если фильм не досмотрен', find: 'обложка, продолжить, остановился', hint: 'Вместо узора видно место, где вы остановились. Кадр приглушён, хранится неделю и только в этом браузере.' },
        { key: 'coverTheme', gm: 'coverTheme', type: 'choice', def: 'auto', live: true, label: 'Тема', options: [['auto', 'Как у сайта'], ['dark', 'Тёмная'], ['light', 'Светлая']] },
        { key: 'coverPat', gm: 'coverPat', type: 'choice', def: 'linen', live: true, label: 'Рисунок узора', options: [['linen', 'Лён'], ['cube', 'Куб'], ['velvet', 'Замша'], ['diamond', 'Ромбы'], ['waves', 'Волны'], ['dunes', 'Дюны'], ['facets', 'Грани'], ['leather', 'Кожа'], ['braid', 'Плетёнка']] },
      ] },
      { id: 'buttons', title: 'Кнопки в плеере', fold: true, hint: 'Спрятанная кнопка исчезает только с панели: функция и её клавиши работают. Кнопки дополнений прячутся в их настройках.', items: [
        { key: 'btn.play', type: 'bool', def: false, live: true, label: "Пауза" },
        { key: 'btn.prev', type: 'bool', def: false, live: true, label: "Предыдущая серия (значок внизу)" },
        { key: 'btn.next', type: 'bool', def: false, live: true, label: "Следующая серия (значок внизу)" },
        { key: 'btn.skip', type: 'bool', def: true, live: true, label: "Назад и вперёд на 15 секунд" },
        { key: 'btn.episodes', type: 'bool', def: true, live: true, label: "Соседние серии у названия" },
        { key: 'btn.list', type: 'bool', def: true, live: true, label: "Список серий" },
        { key: 'btn.volume', type: 'bool', def: true, live: true, label: "Громкость" },
        { key: 'btn.time', type: 'bool', def: true, live: true, label: "Время" },
        { key: 'btn.speed', type: 'bool', def: true, live: true, label: "Скорость" },
        { key: 'btn.quality', type: 'bool', def: true, live: true, label: "Качество" },
        { key: 'btn.audio', type: 'bool', def: true, live: true, label: "Озвучка и субтитры" },
        { key: 'btn.pip', type: 'bool', def: false, live: true, label: "Картинка в картинке" },
        { key: 'btn.airplay', type: 'bool', def: true, live: true, label: "AirPlay" },
        { key: 'btn.fullscreen', type: 'bool', def: true, live: true, label: "Во весь экран" },
        { key: 'btn.kf', type: 'bool', def: true, live: true, needs: 'frame', label: "Кадр: полосы и подсветка" }
      ] },
      { id: 'more', title: 'Что ещё показывать в меню плеера', fold: true, items: [
        { key: 'kf.stat', type: 'view', see: true, label: 'Строка состояния' },
        { key: 'kf.reset', type: 'view', see: true, label: 'Кнопка «Сбросить»' },
      ] },
    ],
  }));
{ const id = 'player/kf.seam', x = R._.doc.items[id]; if (x && x.t === 1 && x.v === true) R._.merge({ [id]: { v: false, t: 2 } }); }
// прежняя галочка «готовить видео» на Kinopub стала выбором из трёх: true = скачивать начало, false = выключено
{ const id = 'player/prewarm.kinopub', x = R._.doc.items[id], old = x && typeof x.v === 'boolean' ? x.v : R.gm('').GM_getValue('hoverPrewarm:kinopub');
  if (typeof old === 'boolean') R._.merge({ [id]: { v: old ? 'full' : 'off', t: ((x && x.t) || 1) + 1 } }); }
for (const [k, was, now] of [['maxCrop', 25, 10], ['cont', true, false], ['bright', 60, 20], ['blur', 50, 30], ['spillK', 60, 30]]) {
  const id = 'player/kf.' + k, x = R._.doc.items[id];
  if (x && x.t === 1 && x.v === was) R._.merge({ [id]: { v: now, t: 2 } });
}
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
R.whenOn(() => rikiBridge(R, PAGE_CODE, {"keys": ["enabled", "net:*", "kp-enabled", "accent", "accentOwn", "bar", "wheel", "cover", "coverPat", "coverTheme", "hoverPrewarm:*", "lazy", "mediaKeys", "muted", "pausehide", "fpsPin", "fpsFold", "awayPause", "wake", "coverLast", "barFrames", "loadInfo", "ahead", "aheadBy", "netWarn", "origBtn", "origSec", "origBack", "origTop", "origRu", "origSubs", "origVoiceOn", "origVoice", "subSize", "subColor", "subBack", "subPos", "subShift", "audioShift", "voice", "voiceAmount", "skip", "skipIntro", "skipRecap", "skipCredits", "skipWait", "q", "rate", "timeLeft", "hideTime", "fps", "vol", "settings"], "libs": ["artplayer", "shaka", "hls"], "reload": true, "menu": {"journal": "Сохранить журнал просадок в файл"}}));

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

const lib = (() => {
  const got = {};
  return (name) => {
    if (name in got) return got[name];
    got[name] = null;
    try {
      const code = R.lib(name);
      if (code) { const m = { exports: {} }; new Function('module', 'exports', 'define', code).call(window, m, m.exports, undefined); got[name] = m.exports.default || m.exports; }
    } catch (e) { console.warn('[' + R.id + '] библиотека ' + name + ' не загрузилась:', e); }
    return got[name];
  };
})();
R.buttons = [["play", ".art-control-playAndPause"], ["prev", ".art-control-prev"], ["next", ".art-control-next"], ["skip", ".up-skip-b"], ["episodes", ".up-ep-b"], ["list", ".art-control-up-episodes"], ["volume", ".art-control-volume"], ["time", ".art-control-time"], ["speed", ".art-control-speed"], ["quality", ".art-control-quality"], ["audio", ".art-control-audio"], ["pip", ".art-control-pip"], ["airplay", ".art-control-airplay"], ["fullscreen", ".art-control-fullscreen"], ["kf", ".art-control-a-kf"]];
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

// ---------------------------------------------------------------------- модуль: player
MODULES.player = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
/*
 * Uniplayer: общий видеоплеер для сайтов пользователя
 * ===================================================
 * Файл состоит из трёх частей. Ядро (CORE) ничего не знает о сайтах. Адаптеры (ADAPTERS) знают сайт и
 * отдают ядру «медиа». Запуск (BOOT) выбирает адаптер по location и подключает меню.
 * Чтобы добавить сайт, пишется один объект-адаптер и добавляется в ADAPTERS, ядро не трогается.
 *
 * ИНТЕРФЕЙС АДАПТЕРА
 *   id: 'krasview'
 *   match(loc)                : этот адаптер для страницы? (на document-start: только location)
 *   boot(core)                : document-start. Поставить перехваты, чтобы родной плеер не стартовал, и когда данные
 *                               о видео известны, вызвать core.start(adapter, media). Вернуть true, если перехват
 *                               установлен (иначе родной плеер не трогаем).
 *   mountPoint()              : { parent: Element, hide: [Element, ...] } куда встать и что спрятать (родной плеер)
 *   killNative()              : остановить родной плеер (не дать грузить поток и играть звук)
 *   restoreNative()           : вернуть родной плеер (ядро зовёт, если наш не поднялся)
 *   getPosition(media)        : { startAt, autoplay } откуда начинать
 *   savePosition(media, t, d) : сохранить позицию (t секунд, d длительность)
 *   next(media, dir, auto)    : Promise<{media}|{redirect}|null>, dir 0 вперёд / 1 назад
 *   neighbor(media)           : необязательно, соседняя серия { episode, url (главный плейлист HLS) }|null: с ней сравнивается звук, когда меток пропуска нет
 *   episodes(media, season)   : необязательно, Promise<{ seasons: [номера], season, items: [{ id, label, cur, seen, at }] }|null>, season null: текущий; seen: просмотрена, at: секунда, где остановились
 *   media.film, media.anime  : необязательно: ключ, общий для всех серий, и «это аниме» (undefined, пока неизвестно); читают допы
 *   openEpisode(media, season, id) : Promise<{media}|null>, серия из этого списка (кнопка видна при media.hasList)
 *   saveAudio(media, audio)   : запомнить выбор озвучки так же, как родной плеер
 *   saveSubtitle(media, sub)  : то же для субтитров (sub = null, если выключены)
 *   onFullscreen(media, on)   : хук на полный экран (необязательно)
 *   pageHead(hidden)          : блок media.head на месте (true) или убран (false): спрятать или вернуть шапку страницы (необязательно)
 *   siteTheme()               : 'light' | 'dark' | null: тема САЙТА (необязательно); «авто» у темы обложки следует за ней, иначе за системой
 *   hoverPrewarm              : что делать по наведению на плеер (курсор >= 300 мс, до play): 'full' (плейлисты и первый кусок,
 *                               Krasview), 'prepare' (только плейлисты, Kinopub), false (ничего). Выбор пользователя: GM-ключ
 *                               `hoverPrewarm:<id адаптера>` = 'full' | 'prepare' | 'off' (прежние true/false тоже понимаются)
 *
 * МОДЕЛЬ «МЕДИА» (то, что отдаёт адаптер)
 *   id, title, poster, duration
 *   imdb, season, episode: необязательно, номер IMDb (tt…) и номер серии (у фильма 0): по ним берутся метки пропуска заставок
 *   coverTitle, coverSub: необязательно, текст на стартовой обложке (по умолчанию title и пусто)
 *   head: необязательно, шапка фильма в левом верхнем углу плеера { title, original, episode? (строка текущей серии), prevEpisode?, nextEpisode? (соседние), tags: [{ text, href?, kind?: 'accent'|'age' }] };
 *         есть head.title: название на обложке не дублируется. href только http(s) своего сайта. Поменялась без смены фильма: core.headRefresh()
 *   sources:   [{ type: 'dash'|'hls'|'mp4', url, mime? , fallback? }]  первый основной, остальные запасные
 *   audios:    [{ id, label, url? }]  если null, берутся из потока; url: отдельный адрес под озвучку (mp4)
 *   audioId:   какая озвучка выбрана
 *   subtitles: [{ id, label, url, format: 'srt'|'vtt', default? }]
 *   chapters:  [{ time, title }]
 *   hasNext, hasPrev, forward (автопереход)
 *   raw:       исходные данные сайта (ядро не смотрит)
 *
 * ИНТЕРФЕЙС ДЛЯ УЛУЧШАЛОК (vx, звук, подсветка)
 *   window.__uniplayer: { video, root, art, addButton(opts), on(name, fn), off(name, fn), media, source, ... }
 *   Событие window 'uniplayer:ready' (detail = API) один раз, когда плеер собран. <video> один на всю страницу
 *   (при смене серии меняется только источник), crossOrigin='anonymous'.
 *   События api.on(): 'ready', 'source' (новый источник загружен), 'fullscreen', 'audio', 'quality', 'subtitle', 'destroy'.
 *   То же приходит как window-события 'uniplayer:source' и т. д. (detail = данные события).
 *   Цвет плеера: CSS-переменные --up-accent и --up-on-accent (читаемый текст на этом цвете) на api.root; улучшалки берут их оттуда.
 *   Кнопки допов: api.addButton({ name, index, html, toggle }) кладёт строку в меню «Улучшения» (core/more.js) и возвращает её.
 *
 * Хоткеи без ⌥ (⌥ заняты другими скриптами): пробел/K, ←/→ ±5 с (Shift ±30), ↑/↓ громкость, F, M, </> скорость,
 * N / P следующая и предыдущая серия, A озвучка по кругу, C субтитры, G / H субтитры раньше / позже, 0..9 перемотка к N0 %. Колесо в правой нижней
 * четверти (настройка `wheel`), в полном экране над всем кадром: громкость.
 *∕
(function () {
  'use strict';
  const W = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
  const D = document;
  const PREV = W.__uniplayer || null;   // старый экземпляр плеера: забираем страницу себе (см. запуск)
  if (PREV && PREV.contract) return;     // второй такой же Плеер
  const VERSION = '0.3.0';
  const DEBUG = (() => { try { return W.localStorage.getItem('up-debug') === '1'; } catch (e) { return false; } })();
  const log = (...a) => { if (DEBUG) W.console.log('[uniplayer]', ...a); };
  const warn = (...a) => W.console.warn('[uniplayer]', ...a);

  // ---------- настройки (GM) ----------
  const store = {
    get(k, d) { try { const v = GM_getValue(k); return v === undefined ? d : v; } catch (e) { return d; } },
    set(k, v) { try { GM_setValue(k, v); } catch (e) { /* ignore *∕ } },
  };
  // «Загрузка видео»: по клику (по умолчанию) = до первого play не создаём движок и не качаем манифест/сегменты; сразу = как раньше
  const lazyMode = () => store.get('lazy', true) !== false;

  // =====================================================================================================
  // CORE
  // =====================================================================================================
  const core = (() => {
    // Ссылки берём сразу при запуске: страница позже подгружает СВОЙ Shaka 2.3 и затирает window.shaka
    const LIB = lib;
    const libs = { get art() { return LIB('artplayer'); }, get shaka() { return LIB('shaka'); }, get hls() { return LIB('hls'); } };

    const BUFFER_GOAL = 40;       // секунд, как у родного (30) с запасом
    const MAX_NOMINAL = 1080;     // «лучшее» качество: не выше
    const RATES = [0.5, 0.75, 1, 1.25, 1.5, 1.75, 2];
    const LADDER = [[3840, 2160], [2560, 1440], [1920, 1080], [1280, 720], [854, 480], [640, 360], [426, 240]];
    const nominalOf = (w, h) => {
      for (const [lw, lh] of LADDER) if (w >= lw * 0.93 || h >= lh * 0.93) return lh;
      return h || 0;
    };
    const ladderW = (n) => (LADDER.find((x) => x[1] === n) || [99999])[0];

    // сколько секунд буфера впереди текущего места
    function bufAhead(v) {
      const t = v.currentTime, b = v.buffered;
      for (let i = 0; i < b.length; i++) if (b.start(i) <= t + 0.5 && b.end(i) > t) return b.end(i) - t;
      return 0;
    }

    // ---------- API для улучшалок ----------
    const handlers = {};
    const myVersion = () => (typeof R === 'object' && R.version) || VERSION;      // версия скрипта, какой её видит Violentmonkey
    const api = {
      addons: {},                               // версии допов, отмечаются сами (addon.js)
      version: VERSION, claimed: false, ready: false, video: null, root: null, art: null, media: null, source: null,
      on(n, f) { (handlers[n] || (handlers[n] = [])).push(f); return api; },
      off(n, f) { handlers[n] = (handlers[n] || []).filter((x) => x !== f); return api; },
      emit(n, detail) {
        for (const f of (handlers[n] || []).slice()) { try { f(detail); } catch (e) { warn('handler', n, e); } }
        try { W.dispatchEvent(new CustomEvent('uniplayer:' + n, { detail })); } catch (e) { /* ignore *∕ }
      },
      addButton(o) { return moreAdd(o); },      // core/more.js
    };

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

    // ---------- состояние ----------
    const S = {
      cover: null, coverMode: store.get('cover', 'dark') === 'blur' ? 'blur' : 'dark', coverGuard: false,
      adapter: null, art: null, video: null, media: null, engine: null, engineType: null, loadToken: 0,
      host: null, moreList: null, soundView: '', armed: true, parked: false, gen: 0, dying: null, started: false, lastSave: 0, fsPending: null, destroyed: false,
      pending: null, warm: null, played: false, sourceIdx: 0, refreshTries: 0, loadAt: -1e9, refreshAt: 0, refreshLog: [], gotChunk: false, startAt: 0, wantPlay: false, seekT: 0, seekAt: -1e9, onSeek: null, rate: 1, quality: store.get('q', 'auto'), subId: null, menus: {}, startedAt: 0, headEl: null, headKey: '',
    };

    const el = (tag, attrs, html) => {
      const e = D.createElement(tag);
      if (attrs) for (const k in attrs) { if (k === 'style') e.style.cssText = attrs[k]; else e.setAttribute(k, attrs[k]); }
      if (html != null) e.innerHTML = html;
      return e;
    };
    const fmt = (t) => {
      t = Math.max(0, Math.floor(t || 0));
      const h = Math.floor(t / 3600), m = Math.floor(t / 60) % 60, s = t % 60;
      return (h ? h + ':' + String(m).padStart(2, '0') : m) + ':' + String(s).padStart(2, '0');
    };

    // ---------- цвет плеера и толщина полосы ----------
    const ACCENTS = { orange: '#ff7a1a', blue: '#7ab0ff', green: '#2fc277', red: '#ef4136', white: '#ffffff' };
    const BARS = { thin: [4, 12], normal: [7, 18], thick: [10, 26] };   // толщина в покое и под курсором
    const accentHex = () => { const a = store.get('accent', 'orange'), own = String(store.get('accentOwn', '')); return a === 'own' && /^#[0-9a-f]{6}$/i.test(own) ? own : ACCENTS[a] || ACCENTS.orange; };
    // чёрный или белый текст: что контрастнее на этом цвете (WCAG)
    function onAccent(hex) {
      const c = [1, 3, 5].map((i) => { const x = parseInt(hex.slice(i, i + 2), 16) / 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); });
      const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
      return (l + 0.05) / 0.0554 >= 1.05 / (l + 0.05) ? '#121212' : '#ffffff';
    }
    function paintLook() {
      if (!S.host) return;
      const hex = accentHex(), bar = BARS[store.get('bar', 'normal')] || BARS.normal, st = S.host.style;
      // «Kinopub: редизайн» перекрывает цвет переменными на <html> (пока включено «Перекрывать цвет плеера»), без них свой
      st.setProperty('--up-accent', 'var(--kpr-player-accent,' + hex + ')'); st.setProperty('--up-on-accent', 'var(--kpr-player-on-accent,' + onAccent(hex) + ')');
      st.setProperty('--up-bar', bar[0] + 'px'); st.setProperty('--up-bar-h', bar[1]);
      const wz = store.get('wheel', 'quarter');
      S.host.setAttribute('data-wz', ['quarter', 'half', 'full', 'off'].includes(wz) ? wz : 'quarter');
    }
    const lookSet = (k) => (v) => { store.set(k, v); paintLook(); };

    // ---------- стили ----------
    const CSS = `
.up-root{position:relative;width:100%;height:100%;min-height:200px;background:#000;overflow:hidden;line-height:normal;text-align:left;
  font:calc(14px * var(--up-ui,1))/1.3 var(--rk-ff);color:#fff;-webkit-font-smoothing:antialiased}
.up-root{--rk-u:calc(1px * var(--up-ui,1));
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
--rk-ff: "Riki Sans", system-ui, -apple-system, sans-serif;
--rk-fw-head: 400; --rk-fw-medium: 500; --rk-fw-bold: 600; --rk-fw-heavy: 700;
}
.up-root *{box-sizing:border-box}
/* тонкая рамка: на светлой странице светлая обложка почти того же цвета, и край плеера теряется. Рисуется внутри (вёрстку и размер видео не меняет,
   overflow родителя её не срежет) и повторяет скругление; isolation: её слой не поднимается над шапкой сайта. В полном экране не видна *∕
.up-root{isolation:isolate}
.up-root::after{content:"";position:absolute;inset:0;border:1px solid rgba(0,0,0,.28);border-radius:inherit;pointer-events:none;z-index:99}
html[data-bs-theme=dark] .up-root::after,html[data-kvt=dark] .up-root::after{border-color:rgba(255,238,208,.06)}
.up-root:fullscreen::after{display:none}
/* Kinopub: блок сайта .kp-player скруглён и режет всё за дугой, прямую рамку тоже — плеер повторяет его углы. --up-ui гасит встречный zoom
   темы; !important сильнее радиуса, перенесённого с родной оболочки. В полном экране углы прямые *∕
.kp-player .up-root:not(:fullscreen){border-radius:calc(var(--kp-radius,var(--rk-r-md)) * var(--up-ui,1))!important}
.up-root:fullscreen{border-radius:0!important}
.up-root .art-video-player{--art-font-color:var(--rk-on-over);--art-widget-background:var(--rk-win);--art-tip-background:var(--rk-win);
  --art-control-height:calc(44px * var(--up-ui,1));--art-padding:calc(12px * var(--up-ui,1));--art-progress-height:calc(16px * var(--up-ui,1));--art-progress-top-gap:4px;--art-bottom-gap:0px;
  --art-progress-color:rgba(255,255,255,.24);--art-loaded-color:rgba(255,255,255,.5);--art-hover-color:rgba(255,255,255,.2);--art-indicator-size:calc(16px * var(--up-ui,1));
  --art-control-icon-size:calc(34px * var(--up-ui,1));--art-border-radius:var(--rk-r-sm);--art-state-size:calc(76px * var(--up-ui,1));--art-state-opacity:1;
  width:100%;height:100%;font-family:inherit;border-radius:0}
.up-root .art-video-player video{background:#000}
/* под обложкой фон того же цвета: иначе на скруглённых углах просвечивает чёрный *∕
.up-root.up-cv-on,.up-root.up-cv-on .art-video-player{background:var(--cv-base)}
.up-root.up-cv-on .art-video-player video{background:transparent}
/* кадр не затемняем ничем: у Artplayer под нижней панелью чёрный градиент, а наше прежнее свойство background сбрасывало его размер, и градиент
   шёл на всю высоту плеера (затемнял кадр при показе панели и на паузе). Подложки нет; читаемость даёт тень самих элементов и полосы *∕
.up-root .art-video-player .art-bottom{background:none!important;background-image:none!important}
.up-root svg[fill=none]{fill:none}   /* значки набора: Artplayer красит заливку всем svg *∕
.up-root .art-controls svg{filter:drop-shadow(0 0 1px rgba(0,0,0,.9)) drop-shadow(0 1px 3px rgba(0,0,0,.75))}
.up-root .art-controls{text-shadow:0 0 2px rgba(0,0,0,.95),0 1px 4px rgba(0,0,0,.8)}
.up-root .up-menu{text-shadow:none}
.up-root .art-control-progress-inner{box-shadow:0 0 0 1px rgba(0,0,0,.4),0 1px 5px rgba(0,0,0,.55)} /* design: край полосы на светлом кадре *∕
/* полоса перемотки: одна толщина у просмотренного, загруженного и остального. Под курсором толстеет вверх (и с шириной плеера), соседи не сдвигаются *∕
.up-root .art-bottom .art-progress .art-control-progress .art-control-progress-inner{height:calc(var(--up-bar,7px) * var(--up-ui,1));border-radius:var(--rk-r-full);transition:height var(--rk-t-fast) ease,margin var(--rk-t-fast) ease}
.up-root .art-bottom .art-progress:hover{z-index:11;--up-bar-now:max(var(--up-bar-h,18)*1px*var(--up-ui,1),var(--up-bar-h,18)*.0887cqi);--art-indicator-size:calc(var(--up-bar-now)*1.4)}
.up-root .art-bottom .art-progress:hover .art-control-progress .art-control-progress-inner{height:var(--up-bar-now);margin-bottom:max(0px,var(--up-bar-now) - var(--art-progress-height))}
/* зона, где полоса ловит курсор. Попал: она становится намного выше самой полосы, и ровно вести не нужно; ушёл из неё: снова обычная *∕
.up-root .art-bottom .art-progress::before{content:"";position:absolute;left:0;right:0;top:-4px;bottom:0}
.up-root:not(.up-menu-open) .art-bottom .art-progress:hover::before{top:calc(-1*clamp(40px,5cqi,200px));bottom:calc(-12px*var(--up-ui,1))}
/* открыто меню: оно поверх полосы, зона у полосы обычная, время и кадр под курсором не вылезают *∕
.up-root.up-menu-open .art-bottom .art-controls{position:relative;z-index:12}
.up-root.up-menu-open .art-control-progress-inner :is(.art-progress-tip,.up-frame){visibility:hidden}
.up-root .art-control-progress-inner .art-progress-loaded,.up-root .art-control-progress-inner .art-progress-played,.up-root .art-control-progress-inner .art-progress-hover{border-radius:var(--rk-r-full)}
/* первые секунды: просмотренное не уже своей высоты, иначе вместо скруглённого начала видна вертикальная чёрточка; под курсором оно целиком под кружком *∕
.up-root .art-bottom .art-progress .art-control-progress-inner .art-progress-played{min-width:calc(var(--up-bar,7px)*var(--up-ui,1))}
.up-root .art-bottom .art-progress:hover .art-control-progress-inner .art-progress-played{min-width:var(--art-indicator-size)}
.up-root .art-bottom .art-progress .art-control-progress .art-control-progress-inner .art-progress-indicator{--k:calc(var(--art-indicator-size)/2);left:clamp(var(--k),var(--up-at,0%),100% - var(--k))!important;
  transform:scale(0);transform-origin:var(--up-at,0%) 50%;box-shadow: var(--rk-shadow-1)} /* у краёв целиком внутри полосы и растёт от края, а не за него *∕
.up-root .art-bottom .art-progress:hover .art-control-progress .art-control-progress-inner .art-progress-indicator{transform:scale(1)}
/* время под курсором: размер от ширины плеера, чтобы читалось с дивана *∕
.up-root .art-bottom .art-progress{container-type:inline-size}
.up-root .art-control-progress-inner{--up-tip-fs:clamp(26px,3cqw,120px)}
/* кадр над временем (core/bar-frames.js): --p: доля полосы под курсором, у краёв картинка упирается *∕
.up-root .art-control-progress-inner .up-frame{--fw:clamp(240px,42cqi,1600px);position:absolute;z-index:49;width:var(--fw);max-width:100%;height:auto;left:clamp(0px,calc(var(--p,0) * 100% - var(--fw) / 2),calc(100% - var(--fw)));bottom:calc(100% + var(--up-tip-fs) * 1.44 + 18px * var(--up-ui,1));
  border-radius:var(--rk-r-sm);box-shadow:var(--rk-shadow-3);pointer-events:none;opacity:0;visibility:hidden}
.up-root .art-progress-hover .up-frame{opacity:1;visibility:visible}
.up-root .art-control-progress-inner .up-frame[hidden]{display:none}
.up-root .art-bottom .art-progress .art-control-progress .art-control-progress-inner .art-progress-tip{top:auto;bottom:calc(100% + 12px * var(--up-ui,1));padding:.22em .45em;border-radius:.3em;
  font-size:var(--up-tip-fs);font-weight:var(--rk-fw-bold);font-variant-numeric:tabular-nums;color:#fff;background:rgba(9,8,7,.86);pointer-events:none}
.up-root.up-cv-on.up-cv-light .art-video-player{--art-progress-color:rgba(40,34,22,.24);--art-loaded-color:rgba(40,34,22,.34)}
/* включённая кнопка улучшалки: полоска цвета плеера под значком; сам значок остаётся белым *∕
.up-root .art-control>.up-btn:is(.is-on,.on)::after,.up-root .art-control-up-more:has(.up-more-row:not(.up-more-plain) .up-btn:is(.is-on,.on))>.up-btn::after{content:"";position:absolute;left:22%;right:22%;bottom:calc(2px * var(--up-ui,1));height:calc(3px * var(--up-ui,1));border-radius:var(--rk-r-full);background:var(--up-accent);pointer-events:none}
/* громкость колесом: уровень в углу, виден только пока крутят *∕
.up-root .up-wz{position:absolute;right:calc(26px * var(--up-ui,1));bottom:calc(92px * var(--up-ui,1));z-index:41;pointer-events:none;display:flex;align-items:center;gap:var(--rk-s-8);padding:6px 12px;border-radius:var(--rk-r-full);
  background:var(--rk-over);color:#fff;font-weight:var(--rk-fw-medium);font-variant-numeric:tabular-nums;opacity:0;transition:opacity var(--rk-t-base) ease}
.up-root .up-wz.up-wz-act{opacity:1}
.up-root .up-wz svg{flex:none;width:calc(24px * var(--up-ui,1));height:calc(24px * var(--up-ui,1))}
.up-root .up-wz-l{width:calc(72px * var(--up-ui,1));height:4px;border-radius:var(--rk-r-full);background:rgba(255,255,255,.28);overflow:hidden}
.up-root .up-wz-l i{display:block;height:100%;background:var(--up-accent);transform-origin:left;transform:scaleX(var(--v,0))}
.up-root .up-wz-n{min-width:2.9em;text-align:right}
.up-root .art-controls .art-control{font-size:1em}
/* ползунок громкости: крупный, а прозрачные поля вокруг (::before) держат его открытым, если курсор ушёл вбок *∕
.up-root .art-control-volume{--art-volume-height:clamp(170px,min(13vw,45vh),380px);--art-volume-handle-size:28px}
.up-root .art-control-volume .art-volume-panel{left:50%;right:auto;width:60px;margin-left:-30px;padding:0;font-size:var(--rk-fs-lg);font-weight:var(--rk-fw-medium)}
.up-root .art-control-volume .art-volume-panel::before{content:"";position:absolute;inset:-24px -40px 0}
.up-root .art-control-volume .art-volume-panel .art-volume-inner{position:relative;box-sizing:border-box;gap:var(--rk-s-16);padding:12px 0 24px}
.up-root .art-control-volume .art-volume-panel .art-volume-inner .art-volume-slider .art-volume-handle{width:12px;border-radius:var(--rk-r-xs)}
.up-root .art-control-volume:active .art-volume-panel{opacity:1;transform:none;pointer-events:auto}
.up-root .art-control-up-text{padding:0 8px;min-width:48px;justify-content:center;font-weight:var(--rk-fw-medium);font-variant-numeric:tabular-nums;opacity:.9;cursor:pointer}
.up-root .art-control-up-text:hover{opacity:1}
.up-root .up-q{position:relative;display:inline-block;min-width:3.2em;text-align:center}
/* качество ещё неизвестно: место занято, соседи не сдвинутся *∕
.up-root .up-q:empty::after{content:"";display:inline-block;width:2.4em;height:.55em;border-radius:var(--rk-r-full);background:currentColor;opacity:.25}
.up-root .up-q-auto::before{content:"авто";position:absolute;left:0;right:0;bottom:calc(100% - .15em);text-align:center;font-size:.72em;line-height:1;color:var(--up-accent)}
.up-root .art-control-timeleft{padding:0 6px 0 2px;min-width:0;cursor:default;font-variant-numeric:tabular-nums;white-space:nowrap}
.up-root .art-control{position:relative}
/* «Скрыть время»: щелчок по времени убирает полосу и все цифры, остаётся кнопка «Показать время» *∕
.up-root .art-control.up-hidetime{cursor:pointer}
.up-root .art-control.up-hidetime:hover{opacity:1;text-decoration:underline dotted;text-underline-offset:.3em}
.up-root .art-control-showtime{display:none!important;gap:.45em;padding:0 8px;cursor:pointer;opacity:.75;white-space:nowrap}
.up-root .art-control-showtime:hover{opacity:1}
.up-root.up-blind .art-control-showtime{display:flex!important}
.up-root.up-blind .up-hidetime,.up-root.up-blind .art-progress{display:none!important}
.up-root.up-narrow .art-control-showtime span{display:none}
.up-root .up-btn{display:flex;align-items:center;justify-content:center;height:100%;padding:0 4px;cursor:pointer;opacity:.9}
.up-root .up-btn:hover{opacity:1}
/* значки ряда и строк «Улучшений» одного размера *∕
.up-root :is(.art-control-volume,.art-control-fullscreen){--art-control-icon-scale:1}
.up-root .up-vol-far{transition:opacity var(--rk-t-fast)}.up-root.up-vol-low .up-vol-far{opacity:0}
.up-root :is(.art-control-up-audio,.art-control-up-more)>.up-btn svg,.up-root :is(.art-control-volume,.art-control-fullscreen) svg{width:calc(26px * var(--up-ui,1));height:calc(26px * var(--up-ui,1))}
.up-root .up-btn.up-off{opacity:.4;cursor:default}
/* Субтитры (core/cues.js): обычные и два ряда «Как в оригинале». Вид общий: --up-sub-k размер, --up-sub-pos высота, классы up-sub-* на плеере.
   Над панелью плеера всегда, когда она видна *∕
.up-root .up-subs{position:absolute;left:0;right:0;display:flex;flex-direction:column;align-items:center;pointer-events:none;text-align:center}
.up-root .up-subs[hidden]{display:none}
.up-root .up-sub{display:flex;flex-direction:column;align-items:center;gap:5px;width:100%;padding:0 5%;color:var(--up-sub-color,var(--rk-on-over)); /* design: зазор строк как прежде *∕
  font:var(--rk-fw-medium) calc(22px * var(--up-sub-k,1))/1.3 system-ui,-apple-system,"Segoe UI",Roboto,"Helvetica Neue",Arial,sans-serif} /* design: размер задаёт человек *∕
.up-root .up-subs:not(.up-om-subs){bottom:calc(15px + var(--up-sub-pos,0%));z-index:20;transition:bottom var(--art-transition-duration) ease}
.up-root .art-video-player:is(.art-control-show,.art-hover) .up-subs:not(.up-om-subs),.up-root.up-menu-open .up-subs:not(.up-om-subs){bottom:max(calc(15px + var(--up-sub-pos,0%)),calc(var(--art-control-height) + 15px))}
.up-root .up-subs span{text-shadow:1px 0 1px #000,0 1px 1px #000,-1px 0 1px #000,0 -1px 1px #000,1px 1px 1px #000,-1px -1px 1px #000,1px -1px 1px #000,-1px 1px 1px #000}
/* «Как в оригинале»: сверху язык оригинала (крупный), под ним русский (меньше, жёлтый). Ряды в одной колонке и не пересекаются.
   Размер от ширины плеера (cqw): читается и на 4K *∕
.up-root .up-om-subs{bottom:calc(4.5% + var(--up-sub-pos,0%));z-index:55;container-type:inline-size;gap:.35em}
.up-root .art-video-player:is(.art-control-show,.art-hover) .up-om-subs,.up-root.up-menu-open .up-om-subs{bottom:max(calc(4.5% + var(--up-sub-pos,0%)),calc(var(--art-control-height) + var(--art-progress-height) + 14px))}
.up-root .up-om-orig,.up-root .up-om-ru{max-width:86%;line-height:1.28;text-wrap:balance}
.up-root .up-om-orig{font-size:calc(clamp(15px,2.7cqw,112px)*var(--up-om-k,1));font-weight:var(--rk-fw-medium);color:var(--up-sub-color,#fff)}
.up-root .up-om-ru{font-size:calc(clamp(13px,2.15cqw,90px)*var(--up-om-k,1));font-weight:500;color:#ffd977} /* design: вторая строка субтитров *∕
.up-root.up-sub-yellow .up-om-ru{color:#fff}
.up-root.up-sub-soft{--up-sub-color:#c9c6bf}
.up-root.up-sub-yellow{--up-sub-color:#ffdc4f}
/* фон: у обычных по умолчанию только тень, у «Как в оригинале» плашка; выбранный в настройках один на всех *∕
.up-root .up-om-subs span,.up-root.up-sub-half .up-subs span,.up-root.up-sub-solid .up-subs span{padding:.04em .4em;border-radius:.22em;-webkit-box-decoration-break:clone;box-decoration-break:clone;text-shadow:0 1px 2px #000}
.up-root .up-om-subs span{background:rgba(0,0,0,.66)}
.up-root.up-sub-half .up-subs span{background:rgba(0,0,0,.45)}
.up-root.up-sub-solid .up-subs span{background:rgba(0,0,0,.9)}
.up-root.up-sub-none .up-subs span{padding:0;background:none;text-shadow:none;-webkit-text-stroke:.16em #000;paint-order:stroke fill}
/* ниже строк «видео, сеть, звук» в правом верхнем углу *∕
.up-root .up-om-tag{position:absolute;right:12px;top:max(7.4em,17%);z-index:62;max-width:calc(100% - 24px);display:flex;flex-direction:column;align-items:flex-end;gap:.45em;padding:.6em .7em;border-radius:.7em;
  background:rgba(9,8,7,.78);font-size:clamp(12px,1.05vw,34px);line-height:1.25;opacity:.6;transition:opacity var(--rk-t-base);cursor:default}
.up-root .art-video-player.art-control-show .up-om-tag,.up-root .art-video-player.art-hover .up-om-tag,.up-root .up-om-tag:hover{opacity:1}
/* строки настроек в окне (core/forms.js): «Как в оригинале», вид и сдвиг субтитров, сдвиг звука *∕
.up-root .up-set{display:grid;grid-template-columns:1fr auto;gap:.35em 1em;padding:8px 10px;white-space:nowrap}
.up-root .up-set input{grid-column:1/-1;width:100%;height:1.6em;margin:0;accent-color:var(--up-accent);cursor:pointer}
.up-root .up-set input[type=checkbox]{grid-column:auto;width:1.35em;height:1.35em;align-self:center}
.up-root .up-set:has(>input[type=checkbox]){border-radius:var(--rk-r-xs);cursor:pointer}
.up-root .up-set:has(>input[type=checkbox]):hover{background:rgba(255,255,255,.1)}
.up-root .up-set small{grid-column:1/-1;white-space:normal;opacity:.75}
.up-root .up-set.up-off b,.up-root .up-set.up-off input,.up-root .up-set.up-off .up-seg{opacity:.35}
.up-root .up-seg{grid-column:1/-1;display:flex;gap:var(--rk-s-4)}
.up-root .up-seg button{flex:1;min-height:2.2em;padding:0 var(--rk-s-6);font:inherit;color:var(--rk-on-over);background:rgba(255,255,255,.1);border:0;border-radius:var(--rk-r-xs);cursor:pointer}
.up-root .up-seg button:hover:not(:disabled){background:rgba(255,255,255,.2)}
.up-root .up-seg button[aria-pressed=true]{background:var(--up-accent);color:var(--up-on-accent,#000)}
.up-root .up-seg button:disabled{cursor:default}
.up-root .up-view{min-width:19em}
.up-root .up-set-main{width:calc(100% - 20px);margin:6px 10px 8px;min-height:2.6em;font:inherit;font-weight:var(--rk-fw-medium);color:var(--up-on-accent,#000);background:var(--up-accent);border:0;border-radius:.6em;cursor:pointer}
.up-root .art-video-player.art-video-player .up-om-sample{top:4%;bottom:auto}
.up-root.up-om-notop .up-om-orig,.up-root.up-om-noru .up-om-ru{display:none}
/* «Остаться в оригинале»: фильм смотрят дальше, метка видна только вместе с панелью *∕
.up-root .art-video-player .up-om-tag.up-om-stay{opacity:0;pointer-events:none}
.up-root .art-video-player.art-control-show .up-om-tag.up-om-stay{opacity:1;pointer-events:auto}
/* «Как в оригинале» на кадре: справа посередине, вместе с остальными кнопками; без движения мыши прячется и на паузе. Подложка общая с кнопками 15 с, ниже *∕
.up-root .up-orig{position:absolute;left:0;right:0;top:50%;height:0;z-index:42;display:flex;align-items:center;justify-content:flex-end;container-type:inline-size;pointer-events:none}
.up-root .up-orig[hidden],.up-root.up-cv-on .up-orig,.up-root.up-narrow .up-orig,.up-root:is(.up-menu-open,.up-sk-open) .up-orig{display:none}
.up-root .up-orig-in{position:relative;margin-right:.4em;padding:1.3em 1.5em;font-size:clamp(13px,1.3cqi,48px);color:#fff;text-shadow:0 0 2px rgba(0,0,0,.8),0 1px 5px rgba(0,0,0,.7);visibility:hidden;transition:visibility 0s linear var(--rk-t-base)}
.up-root .up-orig-in::before,.up-root .up-orig-b{opacity:0;transition:opacity var(--rk-t-base) ease,transform var(--rk-t-fast) ease}
.up-root .art-video-player:is(.art-control-show,.art-hover) .up-orig-in{visibility:visible;pointer-events:auto;transition:visibility 0s}
.up-root .art-video-player:is(.art-control-show,.art-hover) .up-orig-in::before,.up-root .art-video-player:is(.art-control-show,.art-hover) .up-orig-main{opacity:1}
.up-root .art-video-player:is(.art-control-show,.art-hover) .up-orig-row .up-orig-b{opacity:.75}
.up-root.up-idle .art-video-player .up-orig-in{visibility:hidden;pointer-events:none;transition:visibility 0s linear var(--rk-t-base)}
.up-root.up-idle .art-video-player .up-orig-in::before,.up-root.up-idle .art-video-player .up-orig-in .up-orig-b{opacity:0}
.up-root .up-orig-row{display:flex;justify-content:space-between;position:relative}
.up-root .up-orig-b{position:relative;margin:0;padding:.5em 0;border:0;background:none;color:inherit;font:inherit;font-weight:var(--rk-fw-medium);line-height:1.15;text-shadow:inherit;white-space:nowrap;cursor:pointer}
.up-root .up-orig-main{display:flex;align-items:center;gap:.6em;text-align:left;transform-origin:0 50%}
.up-root .up-orig-main svg{flex:none;width:2.9em;height:2.9em;filter:drop-shadow(0 1px 3px rgba(0,0,0,.6))}
.up-root .up-orig-main b{display:block;font-size:1.7em;font-weight:var(--rk-fw-bold)}
.up-root .art-video-player:is(.art-control-show,.art-hover) .up-orig-in .up-orig-b:is(:hover,:focus-visible){opacity:1;transform:scale(1.08)}
.up-root .up-om-head{font-weight:var(--rk-fw-bold)}
.up-root .up-om-note{opacity:.8;font-size:.92em;text-align:right}
.up-root .up-om-row{display:flex;flex-wrap:wrap;justify-content:flex-end;gap:.4em}
.up-root .up-om-row button{font:inherit;color:#fff;background:rgba(255,255,255,.14);border:0;border-radius:.5em;padding:.45em .75em;cursor:pointer}
.up-root .up-om-row button:hover{background:var(--up-accent);color:var(--up-on-accent,#000)}
/* пока переключается дорожка: видно, что плеер не завис *∕
.up-root.up-om-wait .up-om-head::after{content:" · переключаю…";font-weight:var(--rk-fw-normal);opacity:.8}
.up-root .up-menu{box-sizing:border-box;position:absolute;right:-6px;bottom:calc(100% + 8px);display:none;min-width:11em;max-width:26em;max-height:min(60vh,26em);overflow:auto;
  padding:6px;border-radius:var(--rk-r-sm);color:#fff;background:var(--rk-win);box-shadow:var(--rk-shadow-3),0 0 0 1px rgba(255,255,255,.07);
  backdrop-filter:blur(10px);z-index:60;text-align:left;cursor:default}
.up-root .up-menu.up-open{display:block}
.up-root .up-menu .up-h{padding:6px 10px 4px;font-size:.8em;letter-spacing:.06em;text-transform:uppercase;opacity:.5}
.up-root .up-menu .up-it{display:flex;align-items:center;gap:var(--rk-s-8);padding:7px 10px;border-radius:var(--rk-r-xs);cursor:pointer;white-space:nowrap;color:var(--rk-on-over);font-size:1em}
.up-root .art-control-up-episodes .up-menu{width:max-content}
.up-root .art-control-up-episodes .up-it{white-space:normal}
.up-root .up-seasons{position:sticky;top:-6px;z-index:1;display:flex;flex-wrap:wrap;gap:var(--rk-s-6);margin:-6px -6px 0;padding:12px 14px 8px;background:#12110e}
.up-root .up-seasons button{font:inherit;font-size:.9em;padding:4px 10px;border:0;border-radius:var(--rk-r-full);background:rgba(255,255,255,.1);color:var(--rk-on-over);cursor:pointer}
.up-root .up-seasons button:hover{background:rgba(255,255,255,.2)}
.up-root .up-seasons .up-on{background:var(--up-accent);color:var(--up-on-accent)}
.up-root .up-menu .up-it:hover{background:rgba(255,255,255,.1)}
.up-root .up-menu .up-it.up-cur{color:#fff;font-weight:var(--rk-fw-medium)}
.up-root .up-menu .up-it.up-cur::before{content:"";width:6px;height:6px;border-radius:50%;background:var(--art-theme);flex:none}
.up-root .up-menu .up-it:not(.up-cur)::before{content:"";width:6px;height:6px;flex:none}
.up-root .up-menu .up-extra{margin-left:auto;padding-left:12px;font-size:.85em;font-weight:var(--rk-fw-normal);opacity:.6;font-variant-numeric:tabular-nums}
.up-root .up-menu .up-rec{font-size:.78em;font-weight:var(--rk-fw-normal);color:var(--up-accent);opacity:.85}
.up-root .up-menu .up-need{min-width:6.2em;font-size:.8em;font-weight:var(--rk-fw-normal);text-align:right}
.up-root .up-menu .up-need:empty{display:none}
.up-root .up-menu .up-ok{color:#7fd99a}.up-root .up-menu .up-mid{color:#ffc53d}.up-root .up-menu .up-no{color:#ff8a8a}
.up-root .up-menu .up-note{padding:0 10px 6px 24px;max-width:24em;white-space:pre-line;font-size:.82em;line-height:1.35;color:#b9b9c4;font-variant-numeric:tabular-nums}
.up-root .up-menu .up-note:empty{display:none}
/* не помещается: сначала плотнее и без заголовка, потом из «почему» только первая строка *∕
.up-root .up-menu.up-tight .up-h{display:none}
.up-root .up-menu.up-tight .up-cols .up-h{display:block;padding-top:2px}
.up-root .up-menu.up-tight .up-it{padding-top:2px;padding-bottom:2px}
.up-root .up-menu.up-tight .up-note{padding-bottom:2px;line-height:1.2;font-size:.75em}
.up-root .up-menu.up-tiny{font-size:.85em}
.up-root .up-menu.up-tiny .up-note{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-height:1.3em}
/* «Озвучка и субтитры»: две колонки, на узком плеере одна под другой *∕
.up-root .art-control-up-audio .up-menu{width:max-content;max-width:46em}
.up-root .up-cols{display:grid;grid-auto-flow:column;grid-auto-columns:minmax(12em,auto);gap:var(--rk-s-8);align-items:start}
.up-root.up-narrow .up-cols{grid-auto-flow:row;grid-auto-columns:auto}
.up-root .up-langs{display:grid;grid-template-columns:repeat(3,auto);column-gap:var(--rk-s-8)}
.up-root.up-narrow .up-langs{grid-template-columns:repeat(2,auto)}
.up-root .up-menu .up-nav-orig{gap:var(--rk-s-12);margin-bottom:6px;padding:9px 10px;background:rgba(255,255,255,.06);font-weight:var(--rk-fw-medium)}
.up-root .up-menu .up-nav-orig svg{flex:none;color:var(--up-accent)}
.up-root .up-menu .up-nav-orig::before{display:none!important}
/* переходы внутри меню и окон: «‹ назад» первой строкой, «дальше ›» со стрелкой справа *∕
.up-root .up-back{position:sticky;top:-6px;z-index:2;display:flex;align-items:center;gap:var(--rk-s-8);box-sizing:border-box;width:100%;margin-bottom:6px;padding:9px 10px;border:0;border-radius:var(--rk-r-xs);background:var(--rk-win);color:var(--up-accent);font:inherit;font-weight:var(--rk-fw-medium);text-align:left;cursor:pointer}
.up-root .up-ext>.up-back{top:calc(-1*var(--rk-s-12));width:calc(100% + 12px);margin:-6px -6px 8px;font-size:var(--rk-fs-md)}
.up-root .up-back:hover{background:linear-gradient(rgba(255,255,255,.1) 0 0) var(--rk-win)}
.up-root .up-menu .up-back{color:var(--up-accent)}
.up-root .up-back::before,.up-root .up-fwd::after,.up-root .up-more-row:not(.up-more-plain) .up-more-name::after{content:"";flex:none;box-sizing:border-box;width:.5em;height:.5em;border:solid currentColor;border-width:0 0 1.5px 1.5px;transform:rotate(45deg)}
.up-root .up-menu .up-back::before{width:.5em;height:.5em;border-radius:0;background:none}
.up-root .up-fwd::after,.up-root .up-more-row:not(.up-more-plain) .up-more-name::after{border-width:1.5px 1.5px 0 0;opacity:.45}
.up-root .up-fwd::after{margin-left:auto}
.up-root .up-fwd:has(.up-extra)::after{margin-left:0}
/* «Улучшения»: значок, название, выключатель. Значок сам щелчков не ловит: нажимает вся строка *∕
.up-root .art-control-up-more .up-menu{width:calc(300px * var(--up-ui,1))}
.up-root .art-control-up-more:not(:has(.up-more-row .up-btn)),.up-root .up-more-row:not(:has(.up-btn)){display:none}
.up-root .up-more-row{display:flex;align-items:center;gap:var(--rk-s-12);padding:6px 10px;border-radius:var(--rk-r-xs);cursor:pointer;white-space:nowrap;color:var(--rk-on-over)}
.up-root .up-more-row:hover{background:rgba(255,255,255,.1)}
.up-root .up-more-row .up-btn{flex:none;width:1.6em;height:1.6em;padding:0;pointer-events:none}
.up-root .up-more-row .up-btn:is(.is-on,.on){color:var(--up-accent)}
.up-root .up-more-row .up-btn svg{width:100%;height:100%;filter:none}
.up-root .up-more-name{flex:1;display:flex;align-items:center;gap:var(--rk-s-8)}
.up-root .up-more-sw{flex:none;position:relative;width:2.5em;height:1.4em;margin-left:var(--rk-s-12);padding:0;border:0;border-radius:var(--rk-r-full);background:rgba(255,255,255,.18);cursor:pointer;transition:background var(--rk-t-fast)}
.up-root .up-more-sw::after{content:"";position:absolute;top:.15em;left:.15em;width:1.1em;height:1.1em;border-radius:50%;background:#fff;transition:transform var(--rk-t-fast)}
.up-root .up-btn:is(.is-on,.on)~.up-more-sw{background:var(--up-accent)}
.up-root .up-btn:is(.is-on,.on)~.up-more-sw::after{background:var(--up-on-accent,#fff);transform:translateX(1.1em)}
.up-root .up-menu.up-tight .up-more-row{padding-top:2px;padding-bottom:2px}
/* окно «Пропуск» (core/skip-panel.js): то же окно, что у допов; выше их, чтобы не закрывать полосу с отрезками *∕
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
#uniplayer .kf-pop.up-sk{bottom:64px;max-height:min(calc(100% - 84px),640px);outline:none}
.up-root .up-sk button:not(.up-back){font:inherit;color:#cbc5b9;padding:var(--rk-s-4) var(--rk-s-6);border:0;border-radius:var(--rk-r-xs);background:none;cursor:pointer}
.up-root .up-sk button:not(.up-back):hover{background:rgba(255,255,255,.08);color:#fff}
.up-root .up-sk [hidden]{display:none}
.up-root .up-sk :is(button,input,a):focus-visible{outline:2px solid var(--up-accent);outline-offset:1px}
.up-root .up-sk button.up-sk-main:not(.up-back){margin-top:var(--rk-s-8);padding:var(--rk-s-6) var(--rk-s-12);background:var(--up-accent);color:var(--up-on-accent,#000);font-weight:var(--rk-fw-medium)}
.up-root .up-sk button.up-sk-main:not(.up-back):hover{background:var(--up-accent);color:var(--up-on-accent,#000);filter:brightness(1.08)}
.up-root .up-sk-status{color:#b8b2a6}
.up-root .up-sk-meter{height:2px;margin-top:var(--rk-s-8);border-radius:var(--rk-r-full);background:rgba(255,255,255,.12);overflow:hidden}
.up-root .up-sk-meter i{display:block;height:100%;background:var(--up-accent)}
.up-root .up-sk-list{margin-top:var(--rk-s-8);padding-top:var(--rk-s-4);border-top:1px solid rgba(255,255,255,.08);font-variant-numeric:tabular-nums}
.up-root .up-sk-list:empty{display:none}
.up-root .up-sk-line,.up-root .up-sk-times,.up-root .up-sk-row,.up-root .up-sk-acts{display:flex;align-items:center;gap:var(--rk-s-4)}
.up-root .up-sk-line{margin-top:var(--rk-s-4)}
.up-root .up-sk-times{gap:0}
.up-root .up-sk button.up-sk-name:not(.up-back){flex:1;display:flex;align-items:baseline;gap:var(--rk-s-8);min-width:0;margin-left:calc(-1 * var(--rk-s-6));text-align:left;color:#e6e2da}
.up-root .up-sk-name b{font-weight:var(--rk-fw-medium)}
.up-root .up-sk-name small{color:#a8a297;font-size:var(--rk-fs-xs);white-space:nowrap}
.up-root .up-sk-row{margin-top:var(--rk-s-4)}
.up-root .up-sk-row>span{width:4.2em;color:#a8a297}
.up-root .up-sk input{box-sizing:border-box;flex:1;min-width:0;width:0;padding:var(--rk-s-4) 0;border:0;border-bottom:1px solid rgba(255,255,255,.18);border-radius:0;background:none;color:#fff;font:inherit;font-variant-numeric:tabular-nums;text-align:center;user-select:text}
.up-root .up-sk input[aria-invalid=true]{border-bottom-color:var(--up-accent)}
.up-root .up-sk-acts{flex-wrap:wrap;margin:var(--rk-s-4) 0 0 calc(-1 * var(--rk-s-6));color:#a8a297}
.up-root .up-sk-acts>span{padding-left:var(--rk-s-6)}
.up-root .up-sk-foot{margin-top:var(--rk-s-8)}
.up-root .up-sk-err:not(:empty){margin-top:var(--rk-s-8);color:var(--up-accent)}
.up-root .up-sk-set{display:block;width:max-content;margin-top:var(--rk-s-8);color:#a8a297;text-decoration:none}
.up-root .up-sk-set:hover{color:#fff}
/* отрезки под полосой времени: её саму и толщину не трогаем *∕
.up-root .up-segs{position:absolute;left:0;right:0;top:calc(100% + 2px);height:2px;pointer-events:none}
.up-root .up-segs span{position:absolute;top:0;bottom:0;min-width:3px;border-radius:var(--rk-r-full);background:var(--up-accent);opacity:.75}
.up-root.up-menu-open .art-bottom{opacity:1!important;visibility:visible!important;pointer-events:auto!important;transform:none!important}
.up-root .up-title{position:absolute;top:0;left:0;right:0;z-index:61;padding:14px 18px;font-size:1.25em;font-weight:var(--rk-fw-medium);text-shadow:0 0 2px rgba(0,0,0,.95),0 1px 5px rgba(0,0,0,.85),0 0 12px rgba(0,0,0,.5);
  background:none;opacity:0;transition:opacity var(--rk-t-base);pointer-events:none;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
/* название только вместе с панелью (класса art-playing у Artplayer 5.4 нет: прежнее :not(.art-playing) делало название вечным) *∕
.up-root .art-video-player.art-control-show .up-title,.up-root .art-video-player.art-hover .up-title{opacity:1}
/* панель в углу: видна вместе с нижней; contain: правка раз в секунду не пересчитывает вёрстку плеера. Выше субтитров, ниже нижней панели и меню *∕
.up-root .up-fps{position:absolute;top:0;right:0;z-index:59;max-width:49%;padding:14px 16px;line-height:1.45;font-variant-numeric:tabular-nums;white-space:nowrap;cursor:pointer;user-select:none;-webkit-user-select:none;color:var(--rk-on-over);
  contain:layout style;opacity:0;visibility:hidden;transition:opacity var(--rk-t-base);text-shadow:0 0 2px rgba(0,0,0,.95),0 1px 5px rgba(0,0,0,.85)}
.up-root .up-fps-row{display:flex;align-items:baseline}
.up-root .up-fps-row[hidden]{display:none}
.up-root .up-fps-row b{flex:none;width:5.8em;font-weight:var(--rk-fw-medium);opacity:.55;font-size:.9em;text-transform:uppercase;letter-spacing:.04em}
.up-root .up-fps-row span{font-family:ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;width:var(--up-fps-w,auto);min-width:0;white-space:pre;overflow:hidden;text-overflow:ellipsis}
.up-root .art-video-player.art-control-show .up-fps,.up-root .art-video-player.art-hover .up-fps,.up-root.up-menu-open .up-fps{opacity:.9;visibility:visible}
.up-root .up-fps.up-low .up-fps-f,.up-root .up-fps-e{color:#ffc53d}
.up-root .up-fps-x span{opacity:.6}
.up-root .up-fps-i span{color:#ffc53d;font-weight:var(--rk-fw-medium)}
.up-root .up-fps-row b:hover{opacity:1}
.up-root.up-idle .art-video-player .up-fps{visibility:hidden}
/* закреплены щелчком: видны и без кнопок, и на паузе *∕
.up-root.up-fps-pin .art-video-player .up-fps{opacity:.9;visibility:visible}
.up-root.up-cv-on .up-fps,.up-root.up-menu-open.up-narrow .up-fps{display:none}
.up-root.up-fps-on:not(.up-idle) .up-title{padding-right:60%}
.up-root.up-narrow .up-fps{font-size:.72em;padding:8px 10px;max-width:56%}
.up-root.up-fps-on.up-narrow:not(.up-idle) .up-title{padding-right:56%}
/* строка «сеть не тянет» (net-warn.js): там же, где панель. Панель видна (те же условия, что выше) — строки нет; кружок загрузки с подписью — тоже *∕
.up-root .up-nw{position:absolute;top:12px;right:14px;z-index:59;padding:.3em .8em;border-radius:var(--rk-r-full);background:var(--rk-over);line-height:1.45;font-variant-numeric:tabular-nums;white-space:nowrap;pointer-events:none;color:var(--rk-on-over);
  visibility:hidden}
.up-root .up-nw.up-nw-on{visibility:visible}
.up-root .up-nw b,.up-root .up-fps.up-slow .up-fps-n{font-weight:var(--rk-fw-medium);color:#ff6b61}
.up-root.up-fps-on .art-video-player.art-control-show .up-nw,.up-root.up-fps-on .art-video-player.art-hover .up-nw,.up-root.up-fps-on.up-menu-open .art-video-player .up-nw,.up-root.up-fps-pin .art-video-player .up-nw,.up-root .up-li.up-li-on~.up-nw{visibility:hidden}
.up-root.up-fps-on.up-idle:not(.up-fps-pin) .art-video-player .up-nw.up-nw-on{visibility:visible}
.up-root.up-narrow .up-nw{font-size:.72em;top:8px;right:10px}
/* шапка фильма в левом углу (head.js). Ширина задана (правую часть занимает панель .up-fps), внутри по ширине: сначала уходят плашки,
   потом оригинальное название. Видна вместе с панелью и всегда на обложке; прозрачность, а не visibility: ссылка берёт фокус с клавиатуры *∕
.up-root .up-head{position:absolute;top:0;left:0;z-index:59;width:72%;--hy:14px;--hx:18px;--hk:8cqi;padding:var(--hy) var(--hx);container-type:inline-size;pointer-events:none;opacity:0;transition:opacity var(--rk-t-base);
  line-height:1.3;text-shadow:0 0 2px rgba(0,0,0,.95),0 1px 5px rgba(0,0,0,.85),0 0 12px rgba(0,0,0,.5)}
.up-root .up-head:empty{display:none}
.up-root.up-fps-on .up-head{width:50%}
.up-root.up-narrow .up-head{--hy:8px;--hx:10px}
.up-root.up-narrow.up-fps-on .up-head{width:42%}
.up-root.up-cv-on .up-head{width:100%;--hk:4.2cqi;color:var(--cv-title);text-shadow:var(--cv-ts)}
/* текст выделяется и копируется, щелчки по нему до плеера не доходят (bindHead). Строка ловит мышь по своей длине и до левого края плеера:
   промах перед первой буквой фильм не трогает; отступы между строками внутренние, дыр нет *∕
.up-root .up-head>*{box-sizing:border-box;width:fit-content;max-width:calc(100% + var(--hx));margin-left:calc(-1*var(--hx));padding-left:var(--hx);padding-right:12px;cursor:text;user-select:text;-webkit-user-select:text}
.up-root .up-head>:first-child{margin-top:calc(-1*var(--hy));padding-top:var(--hy)}
/* крупно, но не шире блока (cqi): в узком плеере мельче. Длинное название в две строки, оригинал всегда под ним *∕
.up-root .up-head-line{line-height:1.2}
.up-root :is(.up-head-title,.up-head-orig,.up-cv-title,.up-cv-sub,.up-ep-now){padding-bottom:.1em;margin-bottom:-.1em}   /* хвосты букв ниже плотной строки: иначе их срежет *∕
.up-root .up-head-title{display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;font-size:min(3.2em,var(--hk)*1.1);font-weight:var(--rk-fw-bold)}
.up-root .up-head-orig{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:min(2.1em,var(--hk)*.8);font-weight:var(--rk-fw-heavy);color:var(--up-accent)}
/* светлая обложка: цвет тот же, тень как поверх фильма, иначе жёлтого на белом не видно *∕
.up-root.up-cv-on.up-cv-light .up-head-orig{text-shadow:0 0 1px rgba(0,0,0,.75),0 1px 3px rgba(0,0,0,.45)}
.up-root .up-head-tags{display:flex;flex-wrap:wrap;gap:var(--rk-s-4);padding-top:calc(6px * var(--up-ui,1))}
/* плашки как на постерах Kinopub: тёмные, 20px, 10px/700, скругление 6; важное (4K, AC3) цветом плеера, возраст жёлтым *∕
.up-root .up-tag{display:inline-flex;align-items:center;height:calc(22px * var(--up-ui,1));padding:0 var(--rk-s-6);border-radius:var(--rk-r-xs);
  background:rgba(9,8,7,.8);color:var(--rk-on-over);font-size:var(--rk-fs-xs);font-weight:var(--rk-fw-bold);line-height:1;letter-spacing:.02em;text-transform:uppercase;white-space:nowrap;text-shadow:none;text-decoration:none}
.up-root .up-tag.up-tag-accent{background:var(--up-accent);color:var(--up-on-accent)}
.up-root .up-tag.up-tag-age{color:#ffc53d}
/* цвет ссылок темы сайта на тёмную плашку не переносим: на светлой теме синий не читался *∕
.up-root a.up-tag.up-tag:not(.up-tag-accent):not(.up-tag-age){color:var(--rk-on-over)!important}
.up-root a.up-tag:hover{filter:brightness(1.3);cursor:pointer!important}
.up-root .up-tag.up-tag-age:hover{color:#ffc53d}
.up-root a.up-tag:focus-visible{outline:2px solid var(--up-accent);outline-offset:2px}
@container (max-width:300px){.up-root .up-head-tags{display:none}}
@container (max-width:200px){.up-root .up-head-orig{display:none}}
.up-root .art-video-player.art-control-show .up-head,.up-root .art-video-player.art-hover .up-head,.up-root.up-menu-open .art-video-player .up-head{opacity:1}
.up-root .art-video-player.art-control-show .up-head>*,.up-root .art-video-player.art-hover .up-head>*{pointer-events:auto}
/* пауза и мышь стоит: прячем, тем же признаком, что .up-fps *∕
.up-root.up-idle .art-video-player .up-head{opacity:0}
.up-root.up-idle .art-video-player .up-head>*{pointer-events:none}
/* на обложке, с фокусом клавиатуры и пока держат кнопку мыши (тянут выделение) не прячется. По :hover и :focus-within не держим: мышь, стоящая на плашке, и фокус после
   ⌘-клика оставляли бы шапку поверх идущего фильма *∕
.up-root.up-cv-on .art-video-player .up-head,.up-root .art-video-player .up-head:is(:active,:has(a:focus-visible)){opacity:1}
.up-root.up-cv-on .art-video-player .up-head>*,.up-root .art-video-player .up-head:active>*{pointer-events:auto}
.up-root.up-head-on .up-title,.up-root.up-head-on .up-cv-title,.up-root.up-head-on .up-cv-sub{display:none}
/* сообщения Artplayer («Громкость: 50%») стоят в том же углу: опускаем под блок *∕
.up-root.up-head-on .art-video-player .art-notice{top:var(--up-head-h,100px)}
.up-root .up-marks{position:absolute;inset:0;pointer-events:none}
.up-root .up-mark{position:absolute;top:0;bottom:0;width:2px;margin-left:-1px;background:rgba(255,255,255,.75);border-radius:var(--rk-r-full)}
.up-root .up-msg{position:absolute;left:50%;top:50%;transform:translate(-50%,-50%);max-width:80%;text-align:center;padding:14px 18px;border-radius:var(--rk-r-sm);
  background:var(--rk-win);box-shadow:0 0 0 1px rgba(255,255,255,.08);z-index:70;font-size:1.1em}
.up-root .up-msg button{margin-top:10px;padding:7px 14px;border:0;border-radius:var(--rk-r-xs);background:var(--up-accent);color:var(--up-on-accent);font:inherit;font-weight:var(--rk-fw-medium);cursor:pointer}
.up-root .art-notice .art-notice-inner{border-radius:var(--rk-r-sm);background:var(--rk-win);padding:8px 14px;font-weight:var(--rk-fw-medium)}
.up-root .art-contextmenus{display:none!important}
.up-root .art-mini-progress-bar,.up-root [class*="mini-progress"]{display:none!important}
/* панель скрыта = совсем не рисуется (без остатков внизу кадра): прозрачность гаснет как раньше, затем visibility *∕
.up-root .art-video-player .art-bottom{visibility:hidden;transition:opacity var(--rk-t-base) ease,visibility 0s linear var(--rk-t-base)}
.up-root .art-video-player.art-control-show .art-bottom,.up-root .art-video-player.art-hover .art-bottom{visibility:visible;transition:opacity var(--rk-t-base) ease,visibility 0s}
.up-root .art-video-player .art-mask .art-state{transition:opacity var(--rk-t-base) ease,background var(--rk-t-fast) ease;transform:none}
/* центральная кнопка цветом плеера: на паузе (.art-state) и на обложке (.up-cv-play). Тёмный край и тень держат её на кадре любого цвета *∕
.up-root .art-mask .art-state,.up-root .up-cv-play{border-radius:50%;background:var(--up-accent,#ff7a1a);color:var(--up-on-accent,#121212);
  border:0;box-shadow:0 0 0 1px rgba(0,0,0,.2),0 4px 28px rgba(0,0,0,.45)} /* design: круг на любом кадре *∕
.up-root .art-mask .art-state{cursor:pointer}
.up-root .art-mask .art-state:hover,.up-root .up-cv-play:hover{background:color-mix(in srgb,var(--up-on-accent,#121212) 12%,var(--up-accent,#ff7a1a))}
.up-root .art-mask .art-state .art-icon{display:flex;align-items:center;justify-content:center;width:100%;height:100%}
.up-root .art-mask .art-state svg,.up-root .up-cv-play svg{display:block;width:42%;height:42%}
.up-root.up-idle.up-pause-hide .art-video-player .art-mask .art-state{opacity:0!important;pointer-events:none!important}
/* кнопки −15 / +15 с по бокам от центральной: видны вместе с интерфейсом Artplayer (мышь двигалась / пауза), на паузе прячутся вместе с центральной
   (.up-idle), до первого play (обложка) их нет. Пустое место пропускает клики к видео (пауза, двойной клик = полный экран) *∕
.up-root .up-skip{position:absolute;left:0;right:0;top:50%;height:0;z-index:40;display:flex;justify-content:center;align-items:center;container-type:inline-size;pointer-events:none}
.up-root.up-cv-on .up-skip{display:none}
/* подложка (::before), одна у «15 секунд», «Как в оригинале» и «Продолжить с» на кадре фильма: сам кадр, размытый и притемнённый, к краям сходит на нет (маска). Прозрачность у подложки и значка своя, а не общая:
   внутри полупрозрачной обёртки размытие не видит кадр и включалось бы рывком в конце *∕
.up-root .up-skip-b{position:relative;pointer-events:auto;flex:none;display:flex;align-items:center;justify-content:center;width:clamp(64px,8cqi,260px);aspect-ratio:1;padding:0;border:0;background:none;color:#fff;cursor:pointer;
  touch-action:none;visibility:hidden;transition:visibility 0s linear var(--rk-t-base)}
.up-root :is(.up-skip-b,.up-orig-in,.up-cv-last .up-cv-resume)::before{content:"";position:absolute;inset:0;background:rgba(0,0,0,.14);backdrop-filter:blur(14px) brightness(.86)}
/* край тает на 22 % стороны: у надписей прямоугольник, у «15 секунд» круг *∕
.up-root :is(.up-orig-in,.up-cv-last .up-cv-resume)::before{--up-fade:transparent,#000 22%,#000 78%,transparent;-webkit-mask:linear-gradient(90deg,var(--up-fade)),linear-gradient(var(--up-fade));-webkit-mask-composite:source-in;mask:linear-gradient(90deg,var(--up-fade)) intersect,linear-gradient(var(--up-fade))}
.up-root .up-skip-b::before{-webkit-mask:radial-gradient(closest-side,#000 56%,transparent);mask:radial-gradient(closest-side,#000 56%,transparent)}
.up-root .up-skip-b svg{position:relative;display:block;width:50%;height:50%;overflow:visible;filter:drop-shadow(0 1px 3px rgba(0,0,0,.6))}
/* свой слой заранее: после проявления Chrome сводил значок с размытой подложкой, и он через раз пропадал *∕
.up-root :is(.up-skip-b svg,.up-orig-b){will-change:opacity}
.up-root .up-skip-b::before,.up-root .up-skip-b svg{opacity:0;transition:opacity var(--rk-t-base) ease,transform var(--rk-t-fast) ease}
.up-root .art-video-player:is(.art-control-show,.art-hover,.up-pull) .up-skip-b{visibility:visible;transition:visibility 0s}
.up-root .art-video-player:is(.art-control-show,.art-hover,.up-pull) .up-skip-b:is(*,:hover)::before,.up-root .art-video-player:is(.art-control-show,.art-hover,.up-pull) .up-skip-b svg{opacity:1}
/* фильм пошёл: все три исчезают вместе и сразу (см. pause-buttons.js); на паузе прячутся с центральной. Пока тянут, остаются *∕
.up-root .art-video-player.up-play .art-mask .art-state{opacity:0!important;visibility:hidden!important;pointer-events:none!important;transition:opacity var(--rk-t-fast) ease,visibility 0s linear var(--rk-t-fast)}
/* под курсором −15 / +15 с не прячем: щёлкают по нескольку раз, не двигая мышь *∕
:is(.up-idle.up-pause-hide .art-video-player:not(.up-pull) .up-skip-b:not(:hover),.art-video-player.up-run:not(.up-pull) .up-skip-b){visibility:hidden!important;pointer-events:none!important;transition:visibility 0s linear var(--rk-t-base);
  &::before,& svg{opacity:0!important}}
.up-root .art-video-player.up-run:not(.up-pull) .up-skip-b{transition-delay:.12s}
.up-root .art-video-player.up-run:not(.up-pull) .up-skip-b::before,.up-root .art-video-player.up-run:not(.up-pull) .up-skip-b svg{transition-duration:.12s}
.up-root .up-skip-b:hover svg{transform:scale(1.08)}
.up-root .up-skip-b:active svg{transform:scale(.92)}
/* тянут кнопку: над кнопками крупно, сколько перемотается и куда попадём; вторая кнопка и центральная уходят *∕
.up-root .up-pull-n{position:absolute;left:0;right:0;bottom:clamp(50px,5.5cqi,180px);text-align:center;color:#fff;line-height:1.1;text-shadow:0 0 3px rgba(0,0,0,.9),0 2px 10px rgba(0,0,0,.8),0 0 24px rgba(0,0,0,.5);opacity:0;transition:opacity var(--rk-t-fast) ease}
.up-root .up-pull-n b{display:block;font-size:clamp(40px,8cqi,260px);font-weight:var(--rk-fw-bold);font-variant-numeric:tabular-nums}
.up-root .up-pull-n span{font-size:clamp(17px,2.4cqi,80px);opacity:.8;font-variant-numeric:tabular-nums}
.up-root .up-pull .up-pull-n{opacity:1}
.up-root .art-video-player.up-pull .up-skip-b{cursor:ew-resize}
.up-root .art-video-player.up-pull .up-skip-b:not(.up-pull-on)::before,.up-root .art-video-player.up-pull .up-skip-b:not(.up-pull-on) svg,.up-root .art-video-player.up-pull .art-mask .art-state{opacity:0!important}
.up-root .up-skip-gap{flex:none;width:calc(var(--art-state-size,76px) + 12px * var(--up-ui,1))}
/* блок серии слева над полосой: три строки, текущая крупно, соседние мельче и бледнее. Размер от ширины плеера, чтобы читалось с дивана.
   Виден по тем же правилам, что название вверху; пока курсор на полосе, уступает место времени *∕
.up-root .up-ep{position:absolute;left:0;bottom:calc(var(--art-control-height) + var(--art-progress-height) + 6px * var(--up-ui,1));z-index:59;box-sizing:border-box;width:50%;container-type:inline-size;padding:0 18px;
  pointer-events:none;opacity:0;transition:opacity var(--rk-t-base);line-height:1.3;color:#fff;text-shadow:0 0 2px rgba(0,0,0,.95),0 1px 5px rgba(0,0,0,.85),0 0 12px rgba(0,0,0,.5)}
.up-root .up-ep.up-off{display:none}
.up-root .up-ep>*{display:block;width:fit-content;max-width:100%;box-sizing:border-box;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.up-root .up-ep-now{font-size:clamp(20px,5cqi,100px);font-weight:var(--rk-fw-bold);cursor:text;user-select:text;-webkit-user-select:text;transition:opacity var(--rk-t-base) ease}
/* соседняя серия под курсором загорается и подрастает, текущая в это время бледнеет: видно, куда переходишь *∕
.up-root .up-ep-b{margin:0;padding:.4em 0;border:0;background:none;color:inherit;font:inherit;font-size:clamp(15px,3.6cqi,72px);font-weight:500;/* design: имена серий подобраны пользователем *∕text-align:left;text-shadow:inherit;cursor:pointer;
  opacity:var(--up-ep-dim,.7);transform-origin:0 50%;transition:opacity var(--rk-t-base) ease,transform var(--rk-t-base) ease}
.up-root.up-cv-on.up-cv-light{--up-ep-dim:.8}   /* на светлой обложке тонкие буквы тонут в узоре *∕
.up-root .up-ep-b:enabled:is(:hover,:focus-visible){opacity:1;transform:scale(1.12)}
.up-root .up-ep:has(.up-ep-b:enabled:hover) .up-ep-now{opacity:.6}
.up-root .up-ep-b:disabled{opacity:.35;cursor:default}
.up-root .art-video-player:is(.art-control-show,.art-hover) .up-ep,.up-root.up-cv-on .up-ep{opacity:1}
.up-root .art-video-player:is(.art-control-show,.art-hover) .up-ep>*,.up-root.up-cv-on .up-ep>*{pointer-events:auto}
.up-root.up-idle:not(.up-cv-on) .up-ep,.up-root .art-video-player:has(:is(.art-progress:hover,.art-control-volume:is(:hover,:active))) .up-ep{opacity:0}
.up-root.up-idle:not(.up-cv-on) .up-ep>*,.up-root .art-video-player:has(:is(.art-progress:hover,.art-control-volume:is(:hover,:active))) .up-ep>*{pointer-events:none}
.up-root.up-cv-on .up-ep{color:var(--cv-title);text-shadow:var(--cv-ts)}
.up-root.up-narrow .up-ep-b{display:none}
/* пропуск заставок и титров (auto-skip.js): справа над панелью, выше двух строк субтитров *∕
.up-root .up-as{position:absolute;right:calc(18px * var(--up-ui,1));bottom:max(19%, calc(var(--art-control-height) + var(--art-progress-height) + 14px * var(--up-ui,1)));z-index:60;
  margin:0;padding:.7em 1.4em;border:0;border-radius:var(--rk-r-full);background:var(--up-accent);color:var(--up-on-accent,#000);font:inherit;font-size:clamp(var(--rk-fs-lg),1.3vw,34px);
  font-weight:var(--rk-fw-bold);white-space:nowrap;cursor:pointer;box-shadow:var(--rk-shadow-2);transition:opacity var(--rk-t-base) ease,visibility 0s}
.up-root .up-as-dim{opacity:0;visibility:hidden;transition:opacity var(--rk-t-base) ease,visibility 0s var(--rk-t-base)}
.up-root .art-video-player.art-control-show .up-as-dim:not(.up-jb){opacity:1;visibility:visible;transition:opacity var(--rk-t-base) ease,visibility 0s}
.up-root .up-as:disabled{background:rgba(9,8,7,.78);color:#fff;font-weight:var(--rk-fw-medium);cursor:default;pointer-events:none}
/* возврат после далёкой перемотки (jump-back.js): та же плашка, над кнопкой пропуска, если та есть *∕
.up-root .up-as:not([hidden]) ~ .up-jb{margin-bottom:3.4em}
/* булавка: игла сквозь полосу и круглая головка над ней; ловит курсор и рядом с собой. Подсказка времени, пока булавка есть, стоит над головкой *∕
.up-root .up-jb-mark{--pin:calc(13px * var(--up-ui,1));position:absolute;z-index:60;top:calc(-1 * var(--pin) - 3px);bottom:-5px;width:calc(var(--pin) * 1.8);margin-left:calc(var(--pin) * -.9);cursor:pointer}
.up-root .up-jb-mark::before,.up-root .up-jb-mark::after{content:"";position:absolute;left:50%;background:#fff;box-shadow:0 0 0 1.5px rgba(9,8,7,.7);translate:-50% 0;transition:scale var(--rk-t-fast) ease,background var(--rk-t-fast)}
.up-root .up-jb-mark::before{top:calc(var(--pin) / 2);bottom:0;width:3px;border-radius:var(--rk-r-full)}
.up-root .up-jb-mark::after{top:0;width:var(--pin);height:var(--pin);border-radius:50%;transform-origin:bottom}
.up-root .up-jb-mark:hover::after{scale:1.5;background:var(--up-accent)}
.up-root .up-jb-mark[hidden]{display:none}
.up-root .art-control-progress-inner:has(.up-jb-mark:not([hidden])) :is(.art-progress-tip,.up-frame){translate:0 calc(-18px * var(--up-ui,1))}
/* отсчёт перед прыжком: та же плашка, полоска снизу и тихое «Отмена»; нажимается и чуть вокруг *∕
.up-root .up-as-wait span{margin-left:.8em;font-weight:var(--rk-fw-medium);opacity:.6}
.up-root .up-as-wait::after{content:"";position:absolute;inset:-12px}
.up-root .up-as i{position:absolute;left:1.4em;right:1.4em;bottom:.28em;height:2px;border-radius:var(--rk-r-full);background:currentColor;opacity:.55;transform-origin:left;animation:up-as-fill linear forwards}
.up-root :is(.up-as-still,.up-jb:hover) i{animation-play-state:paused}
.up-root .up-jb i{animation-direction:reverse}
@keyframes up-as-fill{from{transform:scaleX(0)}to{transform:scaleX(1)}}
@media (prefers-reduced-motion:reduce){.up-root .up-as i{animation-timing-function:steps(3,end)}}
.up-root.up-cv-on .up-as,.up-root:is(.up-menu-open,.up-sk-open) .up-as{display:none}
/* стартовая обложка (до первого воспроизведения и пока грузится новая серия): тёмный фон или размытый постер, кнопка, название.
   Родной постер Artplayer (.art-poster) не показываем никогда. Обложка пропускает клики к видео (кроме кнопки). *∕
.up-root .art-poster{display:none!important}
.up-root .up-cover{position:absolute;inset:0;z-index:55;display:flex;flex-direction:column;align-items:center;justify-content:center;gap:var(--rk-s-16);
  padding:0 8% calc(44px * var(--up-ui,1));overflow:hidden;pointer-events:none;opacity:0;visibility:hidden;transition:opacity var(--rk-t-base) ease,visibility 0s var(--rk-t-base);
  background-color:var(--cv-base);background-image:var(--cv-vig),var(--cv-tile,none);background-size:auto,var(--cv-tile-px,256px);color:var(--cv-fg)}
/* палитра обложки: тёмная по умолчанию, светлая (.up-cv-light) кремовая, у льна серая шерсть (--cv-base ставит cover-texture.js); в режиме «размытый постер» всегда тёмная *∕
.up-root{--cv-base:#14120f;--cv-fg:var(--rk-on-over);--cv-title:#e6e2da;--cv-sub:rgba(255,255,255,.55);--cv-ts:0 1px 8px rgba(0,0,0,.5);
  --cv-btn-bg:rgba(255,255,255,.09);--cv-btn-bd:rgba(255,255,255,.2);--cv-btn-bg-h:rgba(255,255,255,.18);--cv-btn-bd-h:rgba(255,255,255,.35);
  --cv-vig:radial-gradient(115% 100% at 50% 40%,rgba(255,236,214,.045) 0%,rgba(255,236,214,0) 48%,rgba(0,0,0,.5) 100%)}
.up-root.up-cv-light{--cv-base:#f3ede1;--cv-fg:#28241c;--cv-title:#16140f;--cv-sub:rgba(40,34,22,.7);--cv-ts:none;
  --cv-btn-bg:rgba(40,34,22,.05);--cv-btn-bd:rgba(40,34,22,.2);--cv-btn-bg-h:rgba(40,34,22,.1);--cv-btn-bd-h:rgba(40,34,22,.34);
  --cv-vig:radial-gradient(115% 100% at 50% 40%,rgba(255,255,255,.28) 0%,rgba(255,255,255,0) 50%,rgba(80,68,44,.06) 100%)}
/* свой спиннер вместо SMIL-иконки Artplayer (12 <animate> тикают, даже когда .art-loading скрыт display:none: ~725 пересчётов стилей/с и ядро, не засыпающее на паузе);
   CSS-анимация у display:none элемента не идёт совсем *∕
.up-root .art-loading .up-ld-b{fill:var(--up-accent,#ff7a1a);animation:up-ld 1s linear infinite;opacity:1}
/* на почти белой обложке тот же цвет темнее, иначе лучей не видно *∕
.up-root.up-cv-on.up-cv-light .art-loading .up-ld-b{fill:color-mix(in srgb,var(--up-accent,#ff7a1a) 60%,#28241c)}
@keyframes up-ld{from{opacity:1}to{opacity:0}}
/* подпись под кружком загрузки (load-info.js) *∕
.up-root .up-li{position:absolute;left:50%;top:calc(50% + 44px * var(--up-ui,1));z-index:71;transform:translateX(-50%);box-sizing:border-box;width:min(92%,24em);padding:.7em 1em .75em;display:grid;grid-template-columns:1fr auto;gap:.45em 1em;
  border-radius:var(--rk-r-sm);background:rgba(9,8,7,.78);color:#fff;font-size:var(--rk-fs-md);line-height:1.3;font-variant-numeric:tabular-nums;pointer-events:none;opacity:0;visibility:hidden;transition:opacity var(--rk-t-base) ease,visibility 0s var(--rk-t-base)}
.up-root .up-li.up-li-on{opacity:1;visibility:visible;transition:opacity var(--rk-t-base) ease,visibility 0s}
.up-root .up-li b{font-weight:var(--rk-fw-medium)}
.up-root .up-li i{font-style:normal;opacity:.7}
.up-root .up-li div{grid-column:1/-1;height:3px;border-radius:var(--rk-r-full);background:rgba(255,255,255,.2);overflow:hidden}
.up-root .up-li span{display:block;height:100%;background:var(--up-accent,#ff7a1a);transform:scaleX(0);transform-origin:0 50%;transition:transform var(--rk-t-base) linear}
.up-root .up-li .up-li-run span{width:30%;transform:none;transition:none}
.up-root .up-li.up-li-on .up-li-run span{animation:up-li 1.2s ease-in-out infinite alternate}
@keyframes up-li{to{transform:translateX(233%)}}
.up-root .up-li small{grid-column:1/-1;font-size:.9em;opacity:.8;min-height:1.3em}
/* на обложке под кружком название: подпись ниже, над панелью *∕
.up-root.up-cv-on .up-li{top:auto;bottom:calc(64px * var(--up-ui,1))}
/* на светлой обложке подложки нет, панель рисуется тёмным (на кадре она белая с тенью) *∕
.up-root.up-cv-on.up-cv-light .art-controls{color:#28241c;text-shadow:none}
.up-root.up-cv-on.up-cv-light .art-controls svg:not(.up-menu svg){color:#28241c;filter:none}
.up-root.up-cv-on.up-cv-light .up-q-auto::before{color:color-mix(in srgb,var(--up-accent) 50%,#28241c)}
.up-root.up-cv-on.up-cv-light .art-control-progress-inner{box-shadow:none}
/* пока обложка «занята» (кнопки нет), спиннер встаёт на место кнопки, а не на название *∕
.up-root.up-cv-on:has(.up-cover.up-cv-busy) .art-loading{transform:translateY(calc(-58px * var(--up-ui,1)))}
.up-root.up-cv-blur .up-cover{background:radial-gradient(120% 95% at 50% 38%,#1b1916 0%,#12110e 55%,#090807 100%)}
.up-root.up-cv-on .up-cover{opacity:1;visibility:visible;transition:none}
.up-root .up-cv-bg{position:absolute;inset:-60px;background:center/cover no-repeat;opacity:0;/* design: обложка проявляется медленно *∕transition:opacity .5s ease;filter:blur(30px) brightness(.35) saturate(1.1);transform:scale(1.08);display:none}
.up-root.up-cv-blur .up-cv-bg{display:block}
.up-root.up-cv-blur .up-cv-bg.up-cv-img{opacity:1}
/* последний кадр: на том же месте, что и в фильме, чуть темнее, чтобы читались кнопка и название *∕
.up-root.up-cv-last{--cv-base:#000;--cv-ts:0 1px 3px rgba(0,0,0,.9),0 0 18px rgba(0,0,0,.7);--cv-sub:rgba(255,255,255,.85)}
.up-root.up-cv-last .up-cover{background:#000}
.up-root.up-cv-last .up-cv-bg{display:block;inset:0;background-size:contain;filter:brightness(var(--cv-dim,.5));transform:none}
.up-root.up-cv-last .up-cv-bg.up-cv-img{opacity:1}
.up-root .up-cv-play{position:relative;z-index:1;display:flex;align-items:center;justify-content:center;width:calc(88px * var(--up-ui,1));height:calc(88px * var(--up-ui,1));
  cursor:pointer;pointer-events:auto;padding:0;transition:background var(--rk-t-fast) ease,transform var(--rk-t-fast) ease}
.up-root .up-cv-play:hover{transform:scale(1.06)}
.up-root .up-cv-play:active{transform:scale(.97)}
.up-root .up-cover.up-cv-busy .up-cv-play{visibility:hidden;pointer-events:none}
/* «Сначала» (есть сохранённая позиция): рядом с play, выезжает при наведении на плеер; на сенсорных видна сразу *∕
.up-root .up-cv-act{position:relative;z-index:1;display:flex;flex:none}
.up-root .up-cv-re{position:absolute;left:calc(100% + 16px * var(--up-ui,1));top:50%;display:none;align-items:center;gap:.5em;white-space:nowrap;
  height:calc(40px * var(--up-ui,1));padding:0 1.1em 0 .85em;border-radius:var(--rk-r-full);border:1px solid var(--cv-btn-bd);background:var(--cv-btn-bg);color:var(--cv-fg);
  font:inherit;font-size:.92em;cursor:pointer;pointer-events:none;opacity:0;visibility:hidden;transform:translate(-10px,-50%);
  transition:opacity var(--rk-t-base) ease,transform var(--rk-t-base) ease,background var(--rk-t-fast) ease,border-color var(--rk-t-fast) ease,visibility 0s var(--rk-t-base)}
.up-root .up-cover.up-cv-has-re .up-cv-re{display:flex}
.up-root.up-cv-on:hover .up-cv-re,.up-root .up-cv-re:focus-visible,.up-root .up-cv-act:focus-within .up-cv-re{opacity:1;visibility:visible;pointer-events:auto;transform:translate(0,-50%);transition:opacity var(--rk-t-base) ease,transform var(--rk-t-base) ease,background var(--rk-t-fast) ease,border-color var(--rk-t-fast) ease,visibility 0s}
.up-root .up-cv-re:hover{background:var(--cv-btn-bg-h);border-color:var(--cv-btn-bd-h)}
.up-root .up-cv-re svg{display:block;width:1.2em;height:1.2em}
.up-root .up-cover.up-cv-busy .up-cv-re{visibility:hidden;pointer-events:none}
@media (hover:none){.up-root .up-cv-re{opacity:1;visibility:visible;pointer-events:auto;transform:translate(0,-50%)}}
.up-root .up-cv-resume{margin-top:.5em;font-size:var(--rk-fs-2xl);font-weight:var(--rk-fw-medium);line-height:1.25;font-variant-numeric:tabular-nums;color:var(--cv-title);text-shadow:var(--cv-ts)}
.up-root .up-cv-resume:empty{display:none}
.up-root.up-cv-last .up-cv-resume{position:relative;isolation:isolate;margin-top:0;padding:.7em 1.6em}   /* отступы: край подложки тает, под буквами она полная *∕
.up-root.up-cv-last .up-cv-resume::before{z-index:-1}
.up-root .up-cover.up-cv-busy .up-cv-resume{visibility:hidden}
.up-root .up-cv-text{position:relative;z-index:1;max-width:min(100%,38em);text-align:center;pointer-events:none}
.up-root .up-cv-title{font-size:1.45em;font-weight:var(--rk-fw-medium);line-height:1.25;color:var(--cv-title);text-shadow:var(--cv-ts);
  display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.up-root .up-cv-sub{margin-top:.35em;font-size:1em;color:var(--cv-sub);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.up-root .up-cv-title:empty,.up-root .up-cv-sub:empty{display:none}
.up-root.up-cv-on .up-title{opacity:0!important}

`;
    // иконка загрузки Artplayer без SMIL: те же 12 лучей, но opacity крутит CSS (.up-ld-b), см. стиль выше
function loadingIcon() {
  let r = '';
  for (let i = 0; i < 12; i++) r += '<rect class="up-ld-b" x="47" y="40" width="6" height="20" rx="5" ry="5" transform="rotate(' + i * 30 + ' 50 50) translate(0 -30)" style="animation-delay:' + (-(12 - i) / 12).toFixed(4) + 's"/>';
  return '<svg xmlns="http://www.w3.org/2000/svg" width="50px" height="50px" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid">' + r + '</svg>';
}
function injectCss() {
      if (D.getElementById('uniplayer-css')) return;
      const st = el('style', { id: 'uniplayer-css' });
      st.textContent = CSS + '\n[data-up-box]{height:auto!important}';
      (D.head || D.documentElement).appendChild(st);
if (![...document.fonts].some((f) => f.family.includes('Riki Sans'))) {
  // файл уже внутри скрипта: ни запроса, ни мелькания. Толщина внутри 400–800
  document.fonts.add(new FontFace('Riki Sans', Uint8Array.from(atob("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"), (c) => c.charCodeAt(0)), { weight: '400 800' }));
}
    }
    // Первые три попытки идут почти сразу, дальше паузы растут: у серверов бывает лимит на число запросов, и частые повторы его только продлевают.
    // n: сколько попыток сорвалось подряд, step: какая пауза следующая, at: когда следующая, http: что ответил сервер (0: не ответил). Видео и звук стучатся вместе, в один момент.
    const RT = { n: 0, step: 0, at: 0, http: 0 };
    const RT_PAUSES = [1, 2, 3, 10, 20, 30], RT_QUICK = 3, RT_MAX = 12, RT_NET = 8, RT_FORGET = 60000;   // с; после стольких попыток старт сдаётся; с, потолок без ответа (нет сети); мс
    // сколько мс ждать. Ответ 4xx (429 «слишком часто», 403) — отказ намеренный: быстрых попыток нет
    function retryPause(http) {
      const now = performance.now(), h = http || 0;
      if (RT.at > now) return RT.at - now;
      if (now - RT.at > RT_FORGET) RT.n = RT.step = 0;
      if (h >= 400 && h < 500) RT.step = Math.max(RT.step, RT_QUICK);
      const sec = RT_PAUSES[Math.min(RT.step++, RT_PAUSES.length - 1)];
      RT.n++;
      const ms = (h ? sec : Math.min(sec, RT_NET)) * 1000 * (1 + Math.random() * 0.2);   // разброс: чтобы много плееров не стучались разом
      RT.at = now + ms; RT.http = h;
      return ms;
    }
    const retryOver = () => RT.n >= RT_MAX;
    function retryReset() { RT.n = RT.step = RT.at = 0; }
    // строка для подписи под кружком
    function retryText() {
      const left = Math.ceil((RT.at - performance.now()) / 1000), why = RT.http === 429 ? 'Слишком много запросов' : RT.http ? 'Сервер отказал' : 'Сервер не отвечает';
      return { what: left > 0 ? why + ', повтор через ' + left + ' с' : 'Пробую снова', more: 'попытка ' + (RT.n + 1) + (RT.http ? ' · ответ сервера ' + RT.http : '') };
    }


    // =====================================================================================
    // ДВИЖКИ. Интерфейс: load(video, src, o) / audios() / qualities() / setAudio(id) / setQuality(q) /
    //                    boost() / destroy(). Для нового формата добавить сюда запись в ENGINES.
    // =====================================================================================
    function makeShaka() {
      const shaka = libs.shaka;   // именно наш Shaka 5, а не window.shaka страницы
      let player = null;
      let video = null;
      let mode = 'auto';     // 'best' | 'auto' | число (nominal)
      let curAudio = null;
      const eng = {
        name: 'shaka',
        async load(v, src, o) {
          video = v; aqReset();
          if (!shaka.Player.isBrowserSupported()) throw new Error('MSE не поддерживается');
          if (!player) {
            shaka.polyfill.installAll();
            player = new shaka.Player();
            await player.attach(video);
            player.addEventListener('error', (ev) => onEngineError(ev.detail));
          }
          mode = o.quality || 'auto';
          curAudio = o.audio || null;
          player.configure(configFor(o.audio, mode, true));
          // прогрет по наведению: к «Играть» может успеть один кусок; начинаем с ним, а не ждём 2 с запаса (Shaka добирает раз в секунду)
          if (o.prewarm) player.configure({ streaming: { rebufferingGoal: 0.5 } });
          await player.load(src.url, o.startTime > 0 ? o.startTime : null, src.mime || undefined);
          // дальше качество держим сами: фиксированное = ABR выключен
          if (mode !== 'auto') { player.configure({ abr: { enabled: false } }); eng.setQuality(mode); }
          return eng;
        },
        tracks() { return player ? player.getVariantTracks() : []; },
        audios() {
          const seen = new Map();
          for (const t of eng.tracks()) {
            const id = t.language || t.audioId || String(t.id);
            if (!seen.has(id)) seen.set(id, { id, label: t.label || id, roles: t.roles });
          }
          return [...seen.values()];
        },
        currentAudio() { if (curAudio) return curAudio; const a = eng.tracks().find((t) => t.active); return a ? (a.language || a.audioId) : null; },
        qualities() {
          const lang = eng.currentAudio();
          const by = new Map();
          for (const t of eng.tracks()) {
            if (lang && (t.language || t.audioId) !== lang) continue;
            const n = nominalOf(t.width || 0, t.height || 0);
            if (!n) continue;
            const prev = by.get(n);
            if (!prev || (t.bandwidth || 0) > (prev.bandwidth || 0)) by.set(n, { id: n, label: n + 'p', width: t.width, height: t.height, bandwidth: t.bandwidth });
          }
          return [...by.values()].sort((a, b) => b.id - a.id);
        },
        currentQuality() { const a = eng.tracks().find((t) => t.active); return a ? nominalOf(a.width || 0, a.height || 0) : 0; },
        mode() { return mode; },
        setAudio(id) {
          if (!player) return;
          curAudio = id;
          player.configure({ preferredAudio: [{ language: id }] });
          const tr = eng.tracks();
          const act = tr.find((t) => t.active);
          if (mode === 'auto') {
            // ABR остаётся включённым: берём ту же картинку на другой дорожке
            const same = act && tr.find((t) => (t.language || t.audioId) === id && t.videoId === act.videoId);
            if (same && !same.active) player.selectVariantTrack(same, true);
          } else eng.setQuality(mode);
        },
        setQuality(q) {
          if (!player) return;
          mode = q;
          if (q === 'auto') { player.configure(configFor(null, 'auto', false)); return; }
          player.configure({ abr: { enabled: false } });
          const lang = eng.currentAudio();
          const list = eng.tracks().filter((t) => !lang || (t.language || t.audioId) === lang);
          const withN = list.map((t) => ({ t, n: nominalOf(t.width || 0, t.height || 0) })).sort((a, b) => b.n - a.n || (b.t.bandwidth || 0) - (a.t.bandwidth || 0));
          const cap = q === 'best' ? MAX_NOMINAL : q;
          const pick = withN.find((x) => x.n <= cap) || withN[withN.length - 1];
          if (pick && !pick.t.active) player.selectVariantTrack(pick.t, true);
        },
        boost() {
          if (!player) return;
          const p = player;
          p.configure({ streaming: { bufferingGoal: bufferGoal() } });
          setTimeout(() => { if (player === p) p.configure({ streaming: { rebufferingGoal: 2 } }); }, 4000);
        },
        stats() { return player ? player.getStats() : null; },
        autoState() {
          if (!player) return null;
          const st = player.getStats(), r = player.getBufferedInfo().total.find((x) => video.currentTime >= x.start - 0.5 && video.currentTime <= x.end);
          const t = player.getVariantTracks().find((x) => x.active);
          return {
            codec: (t && t.videoCodec) || '', bitrate: (t && (t.videoBandwidth || t.bandwidth)) || 0,
            audio: t ? { name: t.label || t.language || '', codec: t.audioCodec || '', channels: t.channelsCount || '', bitrate: t.audioBandwidth || 0 } : null,
            mode, speed: st.estimatedBandwidth || 0, speedFrom: r ? 'net' : 'default', speedAge: null, buffer: r ? Math.max(0, r.end - video.currentTime) / (video.playbackRate || 1) : 0,
            shown: this.currentQuality(), loading: 0, top: MAX_NOMINAL, why: mode === 'auto' ? 'shaka' : 'manual',
            // пороги самой Shaka: подняться и не опуститься
            need: this.qualities().map((q) => { const c = player.getConfiguration().abr, b = q.bandwidth || 0; return { id: q.id, bitrate: b, up: b / (c.bandwidthUpgradeTarget || 0.85), keep: b / (c.bandwidthDowngradeTarget || 0.95) }; }),
          };
        },
        async destroy() { const p = player; player = null; if (p) { try { await p.destroy(); } catch (e) { /* ignore *∕ } } },
        raw() { return player; },
      };
      function configFor(audio, m, first) {
        const cfg = {
          streaming: { bufferingGoal: first ? 3 : bufferGoal(), rebufferingGoal: 2, bufferBehind: 60 },
          abr: { restrictions: { maxWidth: m === 'auto' || m === 'best' ? ladderW(MAX_NOMINAL) : ladderW(m) } },
        };
        if (audio) cfg.preferredAudio = [{ language: audio }];
        if (m === 'auto') cfg.abr.enabled = true; else { cfg.abr.enabled = true; cfg.abr.defaultBandwidthEstimate = 1e9; }
        // navigator.connection перебивает начальную оценку, а его событие сбрасывает её
        if (m === 'auto') { cfg.abr.useNetworkInformation = false; cfg.abr.defaultBandwidthEstimate = netSpeed('shaka') * 0.8 || 8e6; }
        return cfg;
      }
      return eng;
    }


    // Замер скорости и выбор уровня штатные, здесь только «когда переключаться»: вниз, когда после следующего куска в буфере останется
    // меньше safe секунд (на ускоренном фильме safeFast); вверх, когда в буфере не меньше upBuf и прошло hold после спуска (качели удваивают hold);
    // три куска подряд в 1,5 раза быстрее оценки обновляют её сразу. Линия тянет уровень с запасом rich: не ждём ни того, ни другого, скачанное
    // хуже него стираем (jump в engine-hls.js), если его впереди больше swap секунд. Штатных настроек не хватает: они дают те же переключения на средней сети.
    // _abandonRulesCheck, forcedAutoLevel, lastLoadedFragLevel не из публичного API: при обновлении hls.js проверять.
    const AUTO = { safe: 12, safeFast: 18, upBuf: 12, hold: 15000, holdMax: 120000, calm: 25, regain: 1, rich: 2, swap: 12 };
    function makeAutoAbr(Hls, P) {
      const Base = Hls.DefaultConfig.abrController;
      return class extends Base {
        constructor(hls) {
          super(hls);
          this.aq = { downT: -1e9, upT: -1e9, hold: P.hold, fast: [], why: 'start', at: 0, jump: 0 };
          const abandon = this._abandonRulesCheck;                     // аварийный спуск посреди куска: при запасе не нужен
          if (P.calm && typeof abandon === 'function') this._abandonRulesCheck = (x) => { if (this.aqBuf() < P.calm) abandon(x); };
        }
        // секунды показа впереди: буфер hls.js и то, что за ним лежит на диске (far.js)
        aqBuf() {
          const h = this.hls, m = h && h.media, b = m && h.mainForwardBufferInfo;
          return b ? (b.len + (h.farMore ? h.farMore() : 0)) / Math.max(0.25, Math.abs(m.playbackRate || 1)) : 0;
        }
        // скорость меряет far.js по всей линии (lineSample), поэтому замеры hls.js по одному куску выключены; с диска не считается и время ответа
        muted(f, disk) {
          const b = this.bwEstimator;
          b.sample = () => {};
          if (disk) b.sampleTTFB = b.sample;
          try { f(); } finally { delete b.sample; delete b.sampleTTFB; }
        }
        onFragLoaded(e, d) {
          const s = d.frag.stats;
          this.muted(() => super.onFragLoaded(e, d), s.far);
          if (!s.far) this.answered(d.frag, s);
        }
        onFragBuffered(e, d) { this.muted(() => super.onFragBuffered(e, d), d.frag.stats.far); }
        // кусок пришёл из сети: когда, как быстро ответил сервер и какой
        answered(f, s) {
          const a = this.aq, t = s.loading;
          if (!a || f.type !== 'main' || f.sn === 'initSegment') return;
          a.at = performance.now();
          a.ttfb = t.first > t.start ? t.first - t.start : 0;
          try { a.host = new URL(f.url).hostname; } catch (x) { a.host = ''; }
        }
        lineSample(ms, bytes) {
          this.bwEstimator.sample(ms, bytes);
          const a = this.aq, v = bytes * 8000 / Math.max(50, ms);
          if (!P.regain || !a || bytes < 100000) return;
          if (!(v > this.hls.bandwidthEstimate * 1.5)) { a.fast.length = 0; return; }
          if (a.fast.push(v) >= 3) { this.hls.bandwidthEstimate = Math.min(...a.fast) * 0.8; a.fast.length = 0; }
        }
        // читается каждые 100 мс, а не раз на кусок: поэтому hold удваивается не чаще раза в 30 с. Чтение принимает решение:
        // из интерфейса не звать, причину берут из aq.why
        get nextAutoLevel() {
          const forced = this.forcedAutoLevel !== -1, next = super.nextAutoLevel, hls = this.hls, a = this.aq;
          if (!hls || !a) return next;
          const say = (why, lvl) => { a.why = why; return lvl; };
          const cur = this.lastLoadedFragLevel, L = hls.levels, up = L[cur + 1], now = performance.now();
          if (!(cur >= 0) || !L[cur]) return say('start', next);       // аварийный спуск и первый кусок: как решил hls.js
          if (forced) return say('forced', next);
          const buf = this.aqBuf(), bw = Math.max(1, hls.bandwidthEstimate);
          if (cur >= hls.maxAutoLevel && (next === cur || cur > hls.maxAutoLevel)) { a.jump = 0; return say('top', next); }
          if (next === cur) return say(up && (up.loadError || up.fragmentError) && bw * hls.config.abrBandWidthUpFactor >= up.averageBitrate ? 'error' : 'speed', next);
          const d = L[cur].details, dur = d ? d.averagetargetduration || d.targetduration : 6;
          if (next < cur && !L[cur].loadError) {
            if (buf - dur * L[cur].averageBitrate / bw >= (hls.media && hls.media.playbackRate > 1 ? P.safeFast : P.safe)) return say('hold', cur);       // запаса хватает переждать
            if (now - a.downT > 30000) a.hold = now - a.upT < 60000 ? Math.min(P.holdMax, a.hold * 2) : P.hold;
            a.downT = now; a.jump = 0;
            return say('down', next);
          }
          if (next < cur) return say('error', next);                     // уровень отвечает ошибкой: держаться за него нельзя
          if (!(now < a.jump)) {                                        // jump: запас сбросили сами, линия с избытком
            if (buf < P.upBuf) return say('buffer', cur);
            if (now - a.downT < a.hold) return say('wait', cur);
          }
          a.upT = now;
          return say('up', next);
        }
        set nextAutoLevel(v) { super.nextAutoLevel = v; }                           // без сеттера ломается наследование пары
      };
    }

    // Звук у hls.js лежит в отдельном SourceBuffer (и когда в потоке он внутри видео: разбирает сам). Подменяем на нём timestampOffset:
    // hls.js ставит и читает своё значение, а в буфере лежит оно же плюс сдвиг. «+»: звук позже. Уже лежащий в буфере звук стирается
    // и грузится заново, картинка не трогается. Пока сдвиг 0, буфер не подменяется вовсе.
    const SHIFT_MAX = 1;   // с
    const clampShift = (s) => Math.max(-SHIFT_MAX, Math.min(SHIFT_MAX, +s || 0));
    function audioShift(Hls, hls, first) {
      let want = clampShift(first), sb = null, vb = null;
      const patched = new WeakSet();
      const patch = () => {
        if (!sb || !want || patched.has(sb)) return;
        const b = sb, add = b.appendBuffer;
        let proto = b, off = null, has = 0;       // has: сколько нашего уже в timestampOffset
        while (proto && !(off = Object.getOwnPropertyDescriptor(proto, 'timestampOffset'))) proto = Object.getPrototypeOf(proto);
        if (!off) return;
        patched.add(b);
        Object.defineProperty(b, 'timestampOffset', { configurable: true, get: () => off.get.call(b) - has, set: (v) => off.set.call(b, v + has) });
        b.appendBuffer = (data) => {              // перед дописыванием: здесь буфер точно свободен
          if (has !== want) { off.set.call(b, off.get.call(b) + want - has); has = want; }
          add.call(b, data);
        };
      };
      // конец фильма: при сдвиге последний кусок звука hls.js считает дырой и конца потока не объявляет, «ended» не приходит.
      // Встали у конца, а картинка и звук загружены целиком: объявляем конец сами
      const tail = (b) => (b && b.buffered.length ? b.buffered.end(b.buffered.length - 1) : 0);
      const finish = () => {
        const l = hls.levels[hls.loadLevel], d = l && l.details;
        if (want && d && !d.live && tail(vb) > d.edge - 0.5 && tail(sb) > d.edge + want - 0.5 && hls.media.currentTime > d.edge - SHIFT_MAX - 0.5) hls.trigger(Hls.Events.BUFFER_EOS, {});
      };
      hls.on(Hls.Events.MEDIA_ATTACHED, (e, d) => d.media.addEventListener('waiting', finish));
      hls.on(Hls.Events.MEDIA_DETACHING, () => { if (hls.media) hls.media.removeEventListener('waiting', finish); sb = vb = null; });   // буферы уходят вместе с MediaSource
      hls.on(Hls.Events.BUFFER_CREATED, (e, d) => {
        sb = (d.tracks.audio && d.tracks.audio.buffer) || null; vb = (d.tracks.video && d.tracks.video.buffer) || null;
        patch();
      });
      return (sec) => {
        const s = clampShift(sec);
        if (s === want) return;
        want = s; patch();
        if (!sb) return;
        hls.trigger(Hls.Events.BUFFER_FLUSHING, { startOffset: 0, endOffset: Infinity, type: 'audio' });
        const v = hls.media;                      // перемотка на то же место: без неё Chrome после стирания копит отставание, +21 мс за раз
        if (v) v.currentTime = v.currentTime;
      };
    }
    // hls.js: основной движок для HLS (Kinopub). Озвучки идут отдельными группами EXT-X-MEDIA TYPE=AUDIO (у каждого качества своя группа
    // с теми же названиями): выбор запоминаем по NAME, hls.js сам переносит его в группу нового качества. Субтитры (TYPE=SUBTITLES)
    // hls.js не грузит и не рисует: список отдаём ядру, куски берёт и показывает cues.js.
    // Обрыв сети. hls.js сам ограничивается несколькими повторами, а потом уходит на другой уровень и снимает ручной выбор (1080p -> авто до 2160p,
    // проверено на 1.7.5). Нам нужно другое: качество, кроме «авто», не меняется никогда, повторы идут, пока сеть не вернётся.
    const GONE = (r) => !!r && (r.code === 401 || r.code === 403 || r.code === 404 || r.code === 410);   // ссылка протухла: повторять нечего, нужна свежая
    const RETRY = { maxNumRetry: 1000, retryDelayMs: 1000, maxRetryDelayMs: 8000, shouldRetry: (c, n, late, r, def) => !GONE(r) && (def || (n < c.maxNumRetry && !!r)) };
    const LOAD = (first, all) => ({ default: { maxTimeToFirstByteMs: first, maxLoadTimeMs: all, timeoutRetry: RETRY, errorRetry: RETRY } });
    const STEADY = 60000;      // мс без новых сбоев: счётчик сбоев начинается заново
    // sidestep: один кусок не отдаётся, а ссылка рабочая. Берём этот кусок из соседнего качества (без перезагрузки потока) и сразу возвращаемся
    function keepLevel(Base, pinned, sidestep) {
      const fix = (a, d, me) => {
        if (!a || !a.retryConfig || a.action === 2 && a.nextAutoLevel !== undefined) return a;
        const code = (d.response && d.response.code) || 0, n = a.retryCount || 0;
        // 401/403/404/410: сразу; кусок не разбирается: тоже сразу; сервер упорно отвечает ошибкой: после 4 повторов
        if (d.frag && (GONE(d.response) || (code >= 500 && n >= 4) || (!d.response && !/Timeout$/i.test(d.details)))) {
          const b = pinned() ? sidestep(d.frag) : code >= 500 ? me.switchAway(d) : null;
          if (b) return b;
        }
        if (GONE(d.response)) delete a.retryConfig;                                                                       // сразу фатальная: ядро возьмёт свежую ссылку
        else if (!d.response && !/Timeout$/i.test(d.details)) a.retryConfig = Object.assign({}, a.retryConfig, { maxNumRetry: 6 });   // битый кусок, а не сеть
        else { const ms = retryPause(code); a.retryConfig = Object.assign({}, a.retryConfig, { backoff: 'linear', retryDelayMs: ms, maxRetryDelayMs: ms }); }   // паузу считаем сами
        return a;
      };
      return class extends Base {
        getLevelSwitchAction(d, i) { return pinned() ? { action: 2, flags: 1 } : super.getLevelSwitchAction(d, i); }      // 2, 1: «сменить нечем»
        getFragRetryOrSwitchAction(d) { return fix(super.getFragRetryOrSwitchAction(d), d, this); }
        getPlaylistRetryOrSwitchAction(d, i) { return fix(super.getPlaylistRetryOrSwitchAction(d, i), d, this); }
        switchAway(d) { const a = super.getLevelSwitchAction(d, d.frag.type === 'main' ? d.frag.level : undefined); return a.nextAutoLevel === undefined ? null : a; }
      };
    }

    function makeHls() {
      const Hls = libs.hls;
      let hls = null;
      let video = null;
      let mode = 'auto';      // 'best' | 'auto' | число (nominal)
      let curAudio = null;    // NAME выбранной озвучки
      let shiftAudio = null;  // сдвиг звука (audio-shift.js)
      let mediaRetry = 0, mediaAt = 0, netTimer = 0, broken = '';   // broken: чья загрузка сорвалась ('main', 'audio', '?')
      let now = {}, got = 0;            // now: { main, audio }: { f: кусок, done: скачан }
      let ahead = null;
      let detour = -1, bad = null;      // временный уровень и кусок, ради которого он взят
      let held = false, waiting = [];   // «только подготовка»: плейлисты грузятся, запросы кусков ждут play
      let far = null;                   // запас на диске (far.js)
      let voice = null;                 // «Приглушить оригинал» (voice.js)
      const release = () => { held = false; for (const l of waiting.splice(0)) if (l.go) l.go(); };
      const dropFar = () => { if (voice) { voice.destroy(); voice = null; } if (far) { far.destroy(); far = null; } };
      const levels = () => (hls ? hls.levels || [] : []);
      const nominalIdx = (cap) => {
        // уровень с наибольшим nominal не выше cap (при равенстве больший битрейт)
        const L = levels().map((l, i) => ({ i, n: nominalOf(l.width || 0, l.height || 0), b: l.bitrate || 0 })).filter((x) => x.n);
        if (!L.length) return -1;
        L.sort((a, b) => b.n - a.n || b.b - a.b);
        return (L.find((x) => x.n <= cap) || L[L.length - 1]).i;
      };
      let autoTop = MAX_NOMINAL;     // потолок «авто»: выше 1080p только с разрешения auto-quality (setAutoTop)
      // 4K, на который «авто» может перейти: тот же диапазон, что у 1080p, и не HDR/10 бит без пометки. Берём самый большой из годных:
      // скорость и декодер проверяют по тому уровню, который откроется
      // HDR или то, что покажется неверно: диапазон не SDR (PQ, HLG), Dolby Vision, 10 бит. Уровень без пометки диапазона обычный
      const badVideo = (l) => (!!l.videoRange && l.videoRange !== 'SDR') || /^(dvh|hvc1\.2|hev1\.2)/.test(l.videoCodec || '');
      const ok4k = (l, base) => !!base && nominalOf(l.width || 0, l.height || 0) > MAX_NOMINAL && l.videoRange === 'SDR' && base.videoRange === 'SDR' && !badVideo(l);
      // Такой уровень, у которого есть обычный той же высоты, hls.js не отдаём вовсе: ни выбор руками, ни «авто», ни замена после ошибки
      // (она берёт соседний по номеру, не глядя на диапазон, и «авто» потом держится в нём). Нет обычного на этой высоте: остаётся
      const dropTwins = (h) => {
        const height = (l) => nominalOf(l.width || 0, l.height || 0);
        for (let i = h.levels.length - 1; i >= 0; i--) {
          const x = h.levels[i];
          if (badVideo(x) && h.levels.some((l) => !badVideo(l) && height(l) === height(x))) h.removeLevel(i);
        }
      };
      const top4k = () => { const L = levels(), base = L[nominalIdx(MAX_NOMINAL)]; return L.filter((l) => ok4k(l, base)).pop() || null; };
      const wanted = () => {
        if (mode === 'auto' && autoTop > MAX_NOMINAL) { const i = levels().indexOf(top4k()); return i >= 0 ? i : nominalIdx(MAX_NOMINAL); }
        return nominalIdx(mode === 'auto' ? MAX_NOMINAL : mode === 'best' ? MAX_NOMINAL : mode);
      };
      // предел «авто» всегда по выбранному качеству; ручной уровень, если его что-то сняло, возвращаем
      const pin = () => {
        const w = wanted(), i = detour >= 0 ? detour : w;
        if (!hls || i < 0) return;
        if (hls.autoLevelCapping !== w) hls.autoLevelCapping = w;
        if (mode !== 'auto' && (hls.autoLevelEnabled || hls.loadLevel !== i)) hls.loadLevel = i;
      };
      // соседнее качество: ближайшее ниже выбранного, если ниже нет, ближайшее выше
      const neighbour = () => {
        const L = levels().map((l, i) => ({ i, n: nominalOf(l.width || 0, l.height || 0) })).filter((x) => x.n), w = L.find((x) => x.i === wanted());
        if (!w) return -1;
        const low = L.filter((x) => x.n < w.n).sort((a, b) => b.n - a.n)[0], high = L.filter((x) => x.n > w.n).sort((a, b) => a.n - b.n)[0];
        return (low || high || { i: -1 }).i;
      };
      const sidestep = (f) => {
        if (detour >= 0) { detour = -1; return null; }      // и в соседнем не вышло: дело не в куске
        if (!hls || f.sn === 'initSegment' || (f.type !== 'main' && f.type !== 'audio')) return null;
        if (!bad || bad.sn !== f.sn || bad.type !== f.type) bad = { sn: f.sn, type: f.type, start: f.start, n: 0 };
        const to = bad.n < 2 ? neighbour() : -1;
        if (to < 0) return null;
        bad.n++; detour = to;
        jrPut({ что: 'кусок не отдаётся, беру из соседнего качества', секунда: Math.round(f.start), дорожка: f.type });
        hls.loadLevel = to;
        return { action: 2, flags: 0, nextAutoLevel: to };
      };
      const again = () => { clearTimeout(netTimer); netTimer = 0; if (hls) { try { hls.startLoad(); } catch (e) { /* ignore *∕ } } };
      const online = () => { if (far) far.online(); if (hls && (broken || netTimer || video.readyState < 3)) { broken = ''; again(); } };
      // кусок этой дорожки пришёл из сети (плееру или нам в запас): сбой пройден
      const recovered = (type) => {
        if (broken && (broken === '?' || broken === type)) { broken = ''; pin(); jrPut({ что: 'сеть вернулась', качество: eng.currentQuality() }); }
        if (!broken) retryReset();
      };
      const eng = {
        name: 'hls',
        load(v, src, o) {
          video = v;
          return new Promise((resolve, reject) => {
            dropFar();
            if (hls) { try { hls.destroy(); } catch (e) { /* ignore *∕ } hls = null; }
            mode = o.quality || 'auto';
            curAudio = o.audio || null;
            held = !!o.hold; waiting = [];
            mediaRetry = 0; broken = ''; detour = -1; bad = null; ahead = null; now = {}; got = 0; autoTop = MAX_NOMINAL; aqReset(); clearTimeout(netTimer); netTimer = 0;
            W.addEventListener('online', online);
            const cfg = {
              autoStartLoad: false, startPosition: o.startTime > 0 ? o.startTime : -1,
              // прогрев по наведению: maxBufferSize 0, иначе hls.js по размеру (60 МБ) качает ~100 с вперёд; boost() на play возвращает 60 МБ
              maxBufferLength: o.prewarm ? 1 : 12, maxBufferSize: o.prewarm ? 0 : 60 * 1000 * 1000, maxMaxBufferLength: mode === 'auto' ? 60 : 120, backBufferLength: 60, maxBufferHole: 0.5,
              enableWorker: true, capLevelToPlayerSize: false, startFragPrefetch: true, lowLatencyMode: false,
              enableWebVTT: true, enableIMSC1: false, enableCEA708Captions: false, renderTextTracksNatively: false, subtitleDisplay: false,
              manifestLoadPolicy: { default: { maxTimeToFirstByteMs: 15000, maxLoadTimeMs: 30000, timeoutRetry: null, errorRetry: null } },   // повторяет ядро, с паузами
              fragLoadPolicy: LOAD(10000, 120000), playlistLoadPolicy: LOAD(10000, 20000),
              // по умолчанию штраф уровню за плохой кусок вечный: после одного 404 «авто» остался бы на 720p до конца фильма
              errorPenaltyExpireMs: 30000,
              xhrSetup: (xhr) => { try { xhr.withCredentials = false; } catch (e) { /* ignore *∕ } },
            };
            if (curAudio) cfg.audioPreference = { name: curAudio };
            far = makeFar({ hold: () => held || detour >= 0, level: () => (mode === 'auto' ? hls.abrController.lastLoadedFragLevel : hls.loadLevel), alive: recovered });
            voice = makeVoice(far);
            cfg.fLoader = voice.loader(far.loader(Hls.DefaultConfig.loader, { held: () => held, waiting: (l) => waiting.push(l) }));
            // старт: с памятью о быстрой линии без пробного куска
            const net = netSpeed('hls') * 0.8;
            if (net >= 10e6) { cfg.abrEwmaDefaultEstimate = net; cfg.testBandwidth = false; } else cfg.abrEwmaDefaultEstimate = 5e6;
            try { cfg.abrController = makeAutoAbr(Hls, AUTO); } catch (e) { jrPut({ что: 'авто: надстройка не встала, выбирает hls.js' }); }
            if (Hls.DefaultConfig && Hls.DefaultConfig.errorController) cfg.errorController = keepLevel(Hls.DefaultConfig.errorController, () => mode !== 'auto', sidestep);
            const h = new Hls(cfg);
            hls = h;
            h.farMore = far.more;
            far.attach(h);
            voice.attach(h);
            shiftAudio = audioShift(Hls, h, o.audioShift);
            // восстановление перезагружает <video>: браузер ставит паузу и сбрасывает скорость, позвать play() обязаны мы
            const recover = h.recoverMediaError;
            h.recoverMediaError = function () {
              const play = !video.paused, rate = video.playbackRate, v = video;
              recover.call(h);
              v.addEventListener('canplay', () => {
                if (hls !== h) return;
                if (rate > 0) v.playbackRate = rate;
                if (play && v.paused) Promise.resolve(v.play()).catch(() => {});
              }, { once: true });
            };
            let done = false;
            const E = Hls.Events;
            h.on(E.MANIFEST_PARSED, () => {
              if (done) return;
              for (const l of h.levels.slice(0, 8)) jrPut({ что: 'качество в потоке', ширина: l.width, высота: l.height, кодек: jrText(l.videoCodec || 'нет'), диапазон: l.attrs['VIDEO-RANGE'] || 'нет', частота: l.frameRate || 0, пик: l.maxBitrate, средний: +l.attrs['AVERAGE-BANDWIDTH'] || 0 });
              dropTwins(h);
              // штатное «авто» не переходит в другой кодек: 4K (обычно HEVC) объявляем тем же набором, что 1080p
              const top = top4k(), base = top && h.levels[nominalIdx(MAX_NOMINAL)];
              if (top) for (const l of h.levels) if (ok4k(l, base)) {
                try { l.codecSet = base.codecSet; if (!l.frameRate) l.frameRate = base.frameRate; } catch (e) { /* поле только для чтения: 4K не будет *∕ }
              }
              const idx = wanted();
              h.autoLevelCapping = idx;
              // «авто»: если пробный замер не находит уровня, который успеет за 4 с, hls.js берёт первую строку плейлиста (у нас это 1080p:
              // на 3 Мбит кадр через 19 с). Запасным делаем самый низкий; где 1080p проходит проверку, запасной не нужен
              if (mode === 'auto') { h.firstLevel = nominalIdx(0); h.loadLevel = -1; } else if (idx >= 0) { h.startLevel = idx; h.currentLevel = idx; }
              if (curAudio) {
                // ключ озвучки может прийти в формате сайта (id:N / lang:xx / index:N) или как готовое имя
                const all = (h.audioTracks && h.audioTracks.length) ? h.audioTracks : (h.allAudioTracks || []);   // как родной: дорожки текущей группы
                let t = null, m;
                if ((m = /^id:(.+)$/.exec(curAudio))) t = all.find((x) => String(x.id) === m[1]);
                else if ((m = /^lang:(.+)$/.exec(curAudio))) t = all.find((x) => String(x.lang || '').toLowerCase().indexOf(m[1].toLowerCase()) === 0);
                else if ((m = /^index:(\d+)$/.exec(curAudio))) t = (h.audioTracks || [])[+m[1]];
                else t = all.find((x) => x.name === curAudio);
                curAudio = t ? t.name : null;
                if (t) { try { h.setAudioOption({ name: t.name, lang: t.lang }); } catch (e) { /* ignore *∕ } }
              }
              h.subtitleTrack = -1;
              h.startLoad(o.startTime > 0 ? o.startTime : -1);
              done = true; resolve(eng);
            });
            h.on(E.ERROR, (ev, d) => {
              if (!d || d.details === 'aborted') return;      // загрузку прервали мы сами (перемотка, смена качества): это не сбой
              if (done && d.type === Hls.ErrorTypes.NETWORK_ERROR && !broken) { broken = (d.frag && d.frag.type) || '?'; jrPut({ что: 'сеть: сбой загрузки', код: (d.response && d.response.code) || 0, вид: jrText(d.details) }); }
              if (done) pin();
              if (!d.fatal) return;
              if (!done) { done = true; reject(new Error('hls: ' + d.type + '/' + d.details + (d.response ? ' ' + d.response.code : ''))); return; }
              jrPut({ что: 'фатальная ошибка потока', код: (d.response && d.response.code) || 0, вид: jrText(d.details) });
              if (d.type === Hls.ErrorTypes.NETWORK_ERROR && !GONE(d.response) && !retryOver()) { clearTimeout(netTimer); netTimer = setTimeout(again, retryPause(d.response && d.response.code)); return; }
              if (performance.now() - mediaAt > STEADY) mediaRetry = 0;
              mediaAt = performance.now();
              if (d.type === Hls.ErrorTypes.MEDIA_ERROR && mediaRetry++ < 2) { try { mediaRetry === 2 ? (h.swapAudioCodec(), h.recoverMediaError()) : h.recoverMediaError(); } catch (e) { /* ignore *∕ } return; }
              onEngineError({ code: d.details, category: d.type, severity: 2, http: d.response && d.response.code, at: d.frag ? d.frag.start : undefined });
            });
            // счётчики сбрасывает только кусок той дорожки, что сорвалась: идущий звук не значит, что пошло и видео
            // для подписи под кружком загрузки: какие куски качаются сейчас и сколько байтов пришло всего
            h.on(E.FRAG_LOADING, (ev, d) => { if (d.frag.type === 'main' || d.frag.type === 'audio') now[d.frag.type] = { f: d.frag, done: false }; });
            const disk = (s) => s.far && !s.joined;     // кусок взят с диска: ни сеть, ни ссылку он не проверяет
            h.on(E.FRAG_LOADED, (ev, d) => { const x = now[d.frag.type]; if (x && x.f === d.frag && !x.done) { x.done = true; if (!disk(d.frag.stats)) got += d.frag.stats.loaded; } });
            h.on(E.FRAG_BUFFERED, (ev, d) => {
              const f = d.frag;
              if (f.type === 'main') {
                if (!disk(f.stats)) onChunk();
                // с какой секунды в буфере начинается нынешнее качество
                const l = h.levels[f.level], n = l && f.sn !== 'initSegment' ? nominalOf(l.width || 0, l.height || 0) : 0;
                if (n && (!ahead || ahead.n !== n || f.start < ahead.start)) ahead = { n, start: f.start };
              }
              if (detour >= 0 && f.type === bad.type && (f.end > bad.start + 0.5 || f.end < bad.start - 20)) { detour = -1; pin(); }
              if (disk(f.stats)) return;
              recovered(f.type);
            });
            h.attachMedia(video);
            h.loadSource(src.url);
          });
        },
        tracks() { return levels(); },
        audios() {
          if (!hls) return [];
          const seen = new Set();
          return (hls.audioTracks || []).map((t, i) => {
            let id = t.name || t.lang || ('track' + i);
            while (seen.has(id)) id += '·';
            seen.add(id);
            return { id, label: t.name || t.lang || ('Дорожка ' + (i + 1)), lang: t.lang, tid: t.id };
          });
        },
        voice: () => voice,
        // плейлист опорных кадров: самый лёгкий обычный H.264 из EXT-X-I-FRAME-STREAM-INF; null: таких нет
        iframeVariant() {
          const l = ((hls && hls.iframeVariants) || []).filter((x) => /^avc1/.test(x.videoCodec || '') && !badVideo(x)).sort((a, b) => a.bitrate - b.bitrate)[0];
          return l ? { url: [].concat(l.url)[0], codec: l.videoCodec } : null;
        },
        // куски текущей звуковой дорожки из уже разобранного плейлиста; null: отдельной дорожки нет или она ещё не загружена
        audioList() {
          const t = hls && (hls.audioTracks || [])[hls.audioTrack], d = t && t.details;
          if (!d || d.live || !d.fragments.length || d.fragments[0].encrypted) return null;
          const file = (f) => f && { url: f.url, range: f.byteRange };
          return { seconds: d.totalduration, parts: d.fragments.map((f) => ({ ...file(f), init: file(f.initSegment), at: f.start, seconds: f.duration })) };
        },
        currentAudio() {
          if (!hls) return curAudio;
          const t = (hls.audioTracks || []).find((x) => x.id === hls.audioTrack);
          return t ? (t.name || t.lang) : curAudio;
        },
        qualities() {
          const by = new Map();
          levels().forEach((l, i) => {
            const n = nominalOf(l.width || 0, l.height || 0);
            if (!n) return;
            const prev = by.get(n);
            if (!prev || (l.bitrate || 0) > (prev.bandwidth || 0)) by.set(n, { id: n, label: n + 'p', width: l.width, height: l.height, bandwidth: l.bitrate, idx: i });
          });
          return [...by.values()].sort((a, b) => b.id - a.id);
        },
        currentQuality() {
          if (!hls) return 0;
          const l = levels()[hls.currentLevel >= 0 ? hls.currentLevel : hls.loadLevel];
          return l ? nominalOf(l.width || 0, l.height || 0) : 0;
        },
        mode() { return mode; },
        setAudio(id) {
          if (!hls) return;
          curAudio = id;
          const t = eng.audios().find((a) => a.id === id);
          if (!t) return;
          const tr = (hls.audioTracks || []).find((x) => x.id === t.tid);
          // flushImmediate: старый голос стираем сразу и ждём новый, а не доигрываем накачанное
          try { if (tr && hls.setAudioOption) hls.setAudioOption({ name: tr.name, lang: tr.lang, flushImmediate: true }); else hls.audioTrack = t.tid; } catch (e) { hls.audioTrack = t.tid; }
        },
        // sec: -1…1, «+» звук позже. При старте то же задаёт o.audioShift у load
        setAudioShift(sec) { if (hls) shiftAudio(sec); },
        setQuality(q) {
          if (!hls || q === mode) return;      // повторный клик по тому же пункту не сбрасывает буфер
          mode = q; detour = -1;
          // в «авто» запас меньше: после просадки низкое качество не досматривается минутами
          hls.config.maxMaxBufferLength = q === 'auto' ? 60 : 120;
          const idx = wanted();
          hls.autoLevelCapping = idx;
          // currentLevel сбрасывает весь буфер (пауза 2-4 с); nextLevel доигрывает до новых кусков, loadLevel буфер не трогает
          if (q === 'auto') { if (hls.currentLevel > idx && idx >= 0) hls.nextLevel = -1; else hls.loadLevel = -1; }
          // loadLevel это то, что качается: на экране может ещё идти другое из буфера
          else if (idx >= 0) { const cur = hls.currentLevel; if (idx !== hls.loadLevel || (cur >= 0 && cur !== idx)) hls.nextLevel = idx; else hls.loadLevel = idx; }
        },
        top4k() { return top4k(); },
        // для меню и угла: что играет и почему. Только чтение, решений не принимает
        // что качается прямо сейчас: loaded из size байтов (exact: размер назвал сервер, иначе прикинут по битрейту), got: всего за фильм
        progress() {
          const all = Object.values(now), L = levels(), main = now.main && L[now.main.f.level];
          const r = { listed: L.length > 0, broken: !!broken, loaded: 0, size: 0, exact: true, done: all.length > 0 && all.every((x) => x.done), got, quality: main ? nominalOf(main.width || 0, main.height || 0) : 0 };
          for (const x of all) {
            const s = x.f.stats, rate = x.f.type === 'main' ? (main && main.bitrate) || 0 : 128000;
            const size = x.done ? s.loaded : s.total || Math.max(s.loaded, (x.f.duration || 0) * rate / 8);
            if (!x.done) { r.got += s.loaded; if (!s.total) r.exact = false; }
            r.loaded += s.loaded; r.size += size;
          }
          return r;
        },
        autoState() {
          if (!hls) return null;
          const shown = this.currentQuality(), coming = ahead && ahead.n > shown && video ? ahead.start - video.currentTime : 0;
          const c = hls.abrController, a = c && c.aq, L = levels(), f = hls.config, top = top4k(), open = autoTop > MAX_NOMINAL;
          const at = a ? a.at : 0, lv = c ? L[c.lastLoadedFragLevel] : null;
          let why = mode !== 'auto' ? 'manual' : a ? a.why : null;
          if (why === 'top' && !open) why = top ? aqWhy(top) || 'check' : L.some((l) => nominalOf(l.width || 0, l.height || 0) > MAX_NOMINAL) ? 'skip4k' : 'top';
          if (why === 'top' && open && lv && nominalOf(lv.width || 0, lv.height || 0) <= MAX_NOMINAL) why = 'up';   // только что разрешили
          const sh = L[hls.currentLevel >= 0 ? hls.currentLevel : hls.loadLevel], tr = (hls.audioTracks || [])[hls.audioTrack];
          return {
            codec: (sh && sh.videoCodec) || '', bitrate: (sh && (sh.averageBitrate || sh.bitrate)) || 0, ttfb: (a && a.ttfb) || 0, host: (a && a.host) || '',
            audio: tr ? { name: tr.name, codec: (sh && sh.audioCodec) || '', channels: (tr.attrs && tr.attrs.CHANNELS) || '' } : null,
            mode, speed: hls.bandwidthEstimate, speedFrom: at ? 'net' : netSpeed('hls') * 0.8 >= 10e6 ? 'memory' : 'default', speedAge: at ? performance.now() - at : null,
            buffer: a ? c.aqBuf() : 0, shown, coming: coming > 0 && coming < 180 ? coming : 0, next: coming > 0 && coming < 180 ? ahead.n : 0, loading: lv ? nominalOf(lv.width || 0, lv.height || 0) : 0, top: autoTop, why,
            // up: чтобы подняться, keep: чтобы хватало без траты запаса
            need: this.qualities().map((q) => {
              const l = L[q.idx], avg = l.averageBitrate || l.bitrate || 0, up = avg / f.abrBandWidthUpFactor;
              return { id: q.id, bitrate: avg, up: top && q.id > MAX_NOMINAL && !open ? Math.max(up, 1.1 * top.maxBitrate) : up, keep: avg / f.abrBandWidthFactor };
            }),
          };
        },
        // flush: накачанное заменить сразу, а не доиграть: видеокарта не тянет
        setAutoTop(n, flush) {
          autoTop = n; detour = -1;
          if (!hls || mode !== 'auto') return;
          const idx = wanted();
          hls.autoLevelCapping = idx;
          if (flush && idx >= 0 && hls.currentLevel > idx) hls.nextLevel = -1;
        },
        // «Авто», раз в секунду: на экране хуже, чем линия тянет с запасом. Стираем скачанное впереди и берём лучшее сразу. Где стирать без
        // остановки, считает hls.js. После качелей (hold удвоен) ждём, как обычно
        jump() {
          const c = hls && hls.abrController, a = c && c.aq, now = performance.now(), cur = hls ? hls.currentLevel : -1;
          if (!a || !a.at || mode !== 'auto' || detour >= 0 || cur < 0 || now < a.jump || (a.hold > AUTO.hold && now - a.downT < a.hold)) return;
          const L = levels();
          let to = wanted();
          while (to > cur && !(hls.bandwidthEstimate >= AUTO.rich * L[to].maxBitrate)) to--;
          if (to <= cur || L[to].loadError || L[to].fragmentError || (c.lastLoadedFragLevel >= to && ahead && ahead.start - video.currentTime < AUTO.swap)) return;     // лучшее уже скачано и вот-вот начнётся
          a.jump = now + 20000;
          jrPut({ что: 'авто: сразу лучше', было: this.currentQuality(), стало: nominalOf(L[to].width || 0, L[to].height || 0), скорость: Math.round(hls.bandwidthEstimate) });
          hls.nextLevel = -1;
        },
        // субтитры из master: [{id, label, lang, forced, url}]
        subtitles() {
          if (!hls) return [];
          return (hls.subtitleTracks || []).map((t, i) => ({ id: 'hls-subtitles-' + i, label: t.name || t.lang || ('Субтитры ' + (i + 1)), lang: t.lang, forced: !!t.forced, url: t.url && t.url[0] || t.url, segments: () => hlsVttList(Array.isArray(t.url) ? t.url[0] : t.url) }));
        },
        // перемотка до первого кадра: hls.js помнит точку старта и сам вернул бы на неё, поэтому перезапуск с новой
        startFrom(t) {
          if (!hls || !(held || (hls.media && !hls.media.readyState))) return;
          held = false; waiting = [];
          hls.stopLoad(); hls.startLoad(t);
        },
        boost() { if (hls) { release(); hls.config.maxBufferLength = BUFFER_GOAL; hls.config.maxBufferSize = 60 * 1000 * 1000; } },
        stats() { return hls ? { bandwidth: hls.bandwidthEstimate } : null; },
        // новый MediaSource на том же месте; скачанный запас остаётся на диске
        recover() { if (hls) hls.recoverMediaError(); },
        // секунд в буфере дорожки после места показа; -1: там, где стоим, пусто
        bufferedAhead(type) {
          const x = hls && (type === 'audio' ? hls.audioForwardBufferInfo : hls.mainForwardBufferInfo);
          return x && x.len > 0 ? +x.len.toFixed(1) : -1;
        },
        // для строки «сеть не тянет»: принятые байты, качается ли что-то, сорвана ли загрузка
        net() {
          if (!hls || !far) return null;
          const n = far.net();
          if (broken || netTimer) n.stalled = true;
          return n;
        },
        async destroy() { held = false; waiting = []; clearTimeout(netTimer); netTimer = 0; W.removeEventListener('online', online); dropFar(); const h = hls; hls = null; if (h) { try { h.destroy(); } catch (e) { /* ignore *∕ } } },
        raw() { return hls; },
      };
      return eng;
    }

    // плейлист субтитров: {segs: [{u, a, b}]} (куски с их местом в фильме) или {text}, если это сам файл
    async function hlsVttList(playlistUrl) {
      const r = await W.fetch(playlistUrl, { mode: 'cors', credentials: 'omit' });
      if (!r.ok) throw new Error('subs playlist ' + r.status);
      const text = await r.text();
      if (!/^\s*#EXTM3U/.test(text)) return { text };
      const segs = [];
      let at = 0, dur = 0;
      for (const line of text.split(/\r?\n/)) {
        const l = line.trim();
        if (l.startsWith('#EXTINF:')) dur = parseFloat(l.slice(8)) || 0;
        else if (l && !l.startsWith('#')) { segs.push({ u: new URL(l, playlistUrl).href, a: at, b: dur ? at + dur : Infinity }); at += dur; dur = 0; }
      }
      if (!segs.length) throw new Error('subs: нет сегментов');
      segs[segs.length - 1].b = Infinity;   // длина в плейлисте бывает неверной: последний кусок нужен и после неё
      return { segs };
    }

    function makeNative() {
      let video = null;
      const eng = {
        name: 'native',
        async load(v, src, o) {
          video = v;
          video.src = src.url;
          if (o.startTime > 0) video.addEventListener('loadedmetadata', function f() { video.removeEventListener('loadedmetadata', f); try { video.currentTime = o.startTime; } catch (e) { /* ignore *∕ } });
          video.load();
          return eng;
        },
        tracks() { return []; }, audios() { return []; }, qualities() { return []; }, currentAudio() { return null; },
        currentQuality() { return video ? nominalOf(video.videoWidth, video.videoHeight) : 0; }, mode() { return 'best'; }, autoState() { return null; },
        setAudio() {}, setQuality() {}, boost() {}, stats() { return null; },
        async destroy() { if (video) { video.removeAttribute('src'); try { video.load(); } catch (e) { /* ignore *∕ } } },
        raw() { return null; },
      };
      return eng;
    }

    // hls: hls.js (основной), запасной hls-shaka (источник с engine:'shaka'). dash: Shaka. mp4: нативно.
    const hlsOk = () => !!(libs.hls && libs.hls.isSupported && libs.hls.isSupported());
    const ENGINES = {
      dash: { name: 'shaka', make: makeShaka, ok: () => !!libs.shaka },
      hls: { name: 'hls', make: makeHls, ok: hlsOk },
      'hls-shaka': { name: 'shaka', make: makeShaka, ok: () => !!libs.shaka },
      mp4: { name: 'native', make: makeNative, ok: () => true },
    };
    // ключ движка источника: у HLS без hls.js (или с engine:'shaka') играет Shaka
    const engineKey = (src) => (src.type === 'hls' && (src.engine === 'shaka' || !hlsOk())) ? 'hls-shaka' : src.type;

    async function ensureEngine(key) {
      const def = ENGINES[key];
      if (!def || !def.ok()) throw new Error('нет движка для ' + key);
      if (S.engine && S.engine.name === def.name) return S.engine;
      if (S.engine) { const old = S.engine; S.engine = null; await old.destroy(); }
      S.engine = def.make();
      S.engineType = key;
      return S.engine;
    }

    // =====================================================================================
    // Запуск плеера и загрузка медиа
    // =====================================================================================
    async function start(adapter, media) {
      S.adapter = adapter;
      api.claimed = true;
      D.documentElement.setAttribute('data-up-used', '1');   // после возврата из bfcache страницу перезагрузить (bridge.js)
      if (!libs.art || !(libs.shaka || libs.hls)) throw new Error('библиотеки плеера не загрузились');
      injectCss();
      const mp = adapter.mountPoint();
      if (!mp || !mp.parent) throw new Error('нет места для плеера');
      for (const n of (mp.hide || [])) if (n) { n.style.setProperty('display', 'none', 'important'); n.setAttribute('data-up-hidden', '1'); }
      const host = el('div', { id: 'uniplayer', class: 'up-root' });
      // Высота: родной плеер задавал её скриптом по соотношению сторон кадра (mp.ratio = высота/ширина), делаем так же;
      // нет соотношения и у родителя нет своей высоты: 16:9
      const ownH = mp.parent.getBoundingClientRect().height;
      if (mp.before && mp.before.parentNode === mp.parent) mp.parent.insertBefore(host, mp.before); else mp.parent.appendChild(host);
      S.host = host; paintLook(); rikiTips(host);
      if (mp.mount) mp.mount(host);   // адаптер задаёт размер (Kinopub: как у родной оболочки, 16:9 но не выше 80% окна)
      if (mp.ratio) {
        S.parentEl = mp.parent;
        S.parentStyle = mp.parent.getAttribute('style');
        mp.parent.setAttribute('data-up-box', '');   // height: auto !important в CSS: скрипт сайта может позже вписать в style свою высоту в пикселях
        mp.parent.style.aspectRatio = '1 / ' + mp.ratio;
      } else if (ownH < 120) { host.style.height = 'auto'; host.style.aspectRatio = '16 / 9'; }
      adapter.killNative && adapter.killNative();

      const vol = +store.get('vol', 1);
      const art = new libs.art({
        icons: { loading: loadingIcon(), state: rkIcon('play'), volume: rkIcon('vol', 2), volumeClose: rkIcon('volOff', 2), fullscreenOn: rkIcon('full', 2), fullscreenOff: rkIcon('fullOff', 2) },
        container: host,
        url: media.sources[0].url,
        type: 'up',
        customType: { up: (video) => { attachVideo(video); } },
        poster: media.poster || '',
        volume: isFinite(vol) ? vol : 1,
        muted: !!store.get('muted', false),
        autoplay: false, autoSize: false, autoMini: false, loop: false, flip: false, playbackRate: false, aspectRatio: false,
        screenshot: false, setting: false, hotkey: false, pip: true, mutex: true, backdrop: false, fullscreen: true,
        fullscreenWeb: false, miniProgressBar: false, playsInline: true, lock: false, gesture: false, fastForward: false,
        autoPlayback: false, autoOrientation: false, airplay: true, theme: 'var(--up-accent)', lang: 'ru',
        moreVideoAttr: { crossOrigin: 'anonymous', preload: lazyMode() ? 'none' : 'metadata' },
        i18n: { ru: {
          Play: 'Играть', Pause: 'Пауза', Volume: 'Громкость', Mute: 'Без звука', Fullscreen: 'Во весь экран',
          'Exit Fullscreen': 'Выйти из полного экрана', 'PIP Mode': 'Картинка в картинке', 'Exit PIP Mode': 'Закрыть картинку в картинке',
          'PIP Not Supported': 'Картинка в картинке не поддерживается', 'Fullscreen Not Supported': 'Полный экран не поддерживается',
          'Video Load Failed': 'Не удалось загрузить видео', 'Switch Subtitle': 'Субтитры', Rate: 'Скорость', Normal: 'обычная',
          AirPlay: 'AirPlay', 'AirPlay Not Available': 'AirPlay недоступен', Close: 'Закрыть',
        } },
        contextmenu: [],
        controls: [],
        layers: [],
      });
      S.art = art;
      // Artplayer включает полный экран только с первыми данными видео, а у нас до play потока нет: говорим ему сразу
      art.emit('video:loadedmetadata');
      S.video = art.template.$video;
      api.art = art; api.video = S.video; api.root = art.template.$player; api.host = host;
      art.template.$player.classList.add('up-skin');
      // первый play (кнопка, пробел, клик по кадру, хоткей, Static.player.play) = команда загрузить поток; пока ждёт, play() отложен
      const nativePlay = S.video.play;
      S.video.play = function () {
        if (S.pending) return startPending().then(() => undefined);
        if (S.retry) return S.retry(true).then(() => undefined);
        if (S.warm) {   // идёт прогрев: ждём загрузку и играем, обложка показывает спиннер
          const self = this, a = arguments, gen = S.gen, m = S.media;
          if (S.cover) S.cover.el.classList.add('up-cv-busy');
          return S.warm.then(() => {
            if (gen !== S.gen || m !== S.media) return undefined;          // за это время ушли на другой фильм
            return S.pending ? startPending().then(() => undefined) : nativePlay.apply(self, a);   // прогрев не удался: обычный запуск
          }).catch((e) => { if (S.cover) S.cover.el.classList.remove('up-cv-busy'); throw e; });
        }
        return nativePlay.apply(this, arguments);
      };
      // перемотка до первого play (полоса, ←/→, цифры): запоминаем позицию и сразу грузим поток с неё; пока ждём, плеер показывает длительность из данных сайта
      const protoDesc = (o, k) => { for (let p = Object.getPrototypeOf(o); p; p = Object.getPrototypeOf(p)) { const d = Object.getOwnPropertyDescriptor(p, k); if (d) return d; } return null; };
      const dCT = protoDesc(S.video, 'currentTime'), dDur = protoDesc(S.video, 'duration');
      if (dCT && dDur) {
        Object.defineProperty(S.video, 'currentTime', {
          configurable: true,
          get() { return S.pending ? (S.pending.seek != null ? S.pending.seek : S.pending.startAt || 0) : dCT.get.call(this); },
          set(v) {
            if (!S.pending) {
              // прогрет, но ещё не запускали: перемотка пользователя до первого play запускает, как и без прогрева. Свои записи
              // движка отличаем по времени нажатия (их без нажатия не бывает) и по тому, что они в точку старта
              const user = S.cold && !S.played && performance.now() - S.gesture < 700 && isFinite(+v) && Math.abs(v - (S.startAt || 0)) > 1;
              if (user && S.warm) { S.coldSeek = Math.max(0, +v); this.play().catch(() => {}); return; }
              dCT.set.call(this, v);
              if (user) { if (S.engine && S.engine.startFrom) S.engine.startFrom(Math.max(0, +v)); this.play().catch(() => {}); }
              return;
            }
            v = +v;
            if (!isFinite(v)) return;
            const d = S.pending.media.duration;
            S.pending.seek = Math.max(0, d > 0 ? Math.min(v, d - 1) : v);
            startPending();
          },
        });
        Object.defineProperty(S.video, 'duration', {
          configurable: true,
          get() {
            const d = dDur.get.call(this), m = S.pending ? S.pending.media : S.cold ? S.media : null;
            return m && !(d > 0) && m.duration > 0 ? m.duration : d;
          },
        });
      }

      buildUi(art);
      bindPlayerEvents(art);
      bindInput(art);
      msBind(art);
      bindKnob(art);
      bindTimeLeft(art);
      bindPauseHide(art);
      bindAway();
      bindJournal(art);
      bindFps(art);
      bindLoadInfo(art);
      bindNetWarn(art);
      bindHead(art);
      bindPrewarm(art);
      applySavedSettings();
      api.ready = false;
      const gen = S.gen;
      await loadMedia(media, { first: true });
      if (gen !== S.gen) return;   // за это время ушли со страницы (park)
      api.ready = true;
      armWarm();
      log('ready');
      api.emit('ready', api);
    }

    function attachVideo() {
      // Artplayer вызывает при создании (и при смене art.url, которую мы не используем): источник грузит loadMedia
    }

    function applySavedSettings() {
      const rate = +store.get('rate', 1);
      S.rate = RATES.includes(rate) ? rate : 1;
      S.video.playbackRate = S.rate;
    }

    function pickSources(media) { return media.sources.filter((s) => { const d = ENGINES[engineKey(s)]; return d && d.ok(); }); }

    const RUSH = 1000;   // мс: другая серия раньше этого срока считается перелистыванием
    async function loadMedia(media, opts = {}) {
      const token = ++S.loadToken;
      asReset(media);
      if (!S.media || S.media.id !== media.id) jbClear();
      bfReset();
      subsClear();
      omDrop();   // серия, повтор, свежая ссылка: «Как было в оригинале» снимается, у нового потока настройки человека
      S.pending = null;
      retryLater(null);
      const other = !S.media || S.media.id !== media.id, rush = other && performance.now() - S.loadAt < RUSH;
      if (other) { refreshReset(); S.noWarm = false; S.loadAt = performance.now(); RT.n = 0; }
      S.cold = !!opts.prewarm;   // загружено заранее, ещё не запускали (снимает событие play)
      S.media = media; api.media = media;
      S.started = false;
      S.sourceIdx = opts.sourceIdx || 0;
      const sources = pickSources(media);
      if (!sources.length) throw new Error('нет подходящего источника');
      const src = sources[Math.min(S.sourceIdx, sources.length - 1)];
      api.source = src;
      updateMeta(media);
      const pos = S.adapter.getPosition ? S.adapter.getPosition(media, opts) : { startAt: 0, autoplay: false };
      const startAt = opts.startAt != null ? opts.startAt : (pos.startAt || 0);
      const autoplay = opts.autoplay != null ? opts.autoplay : !!pos.autoplay;
      S.startAt = startAt; S.wantPlay = autoplay;
      showCover(media, autoplay, opts.startAt == null ? startAt : 0);
      S.art.emit('setBar', 'loaded', 0);
      // по клику: на первой загрузке без автовоспроизведения движок не создаём и ничего не качаем, ждём первого play (startPending)
      if (opts.first && !autoplay && !opts.now && lazyMode()) {
        S.pending = { media, opts, startAt };
        drawStart();
        showMessage(null);
        refreshMenus();
        api.emit('pending', { media, source: src });
        return;
      }
      drawStart();
      if (S.dying) { const d = S.dying; S.dying = null; await d; if (token !== S.loadToken) return; }
      // серии листают одну за другой: грузим только ту, на которой остановились
      if (rush) { await dropEngine(); await new Promise((f) => setTimeout(f, RUSH / 2)); if (token !== S.loadToken) return; }
      const eng = await ensureEngine(engineKey(src));
      if (token !== S.loadToken) return;
      const audio = media.audios && media.audios.length ? media.audios.find((a) => a.id === media.audioId) || media.audios[0] : null;
      let url = src.url;
      let audioLang = audio ? audio.id : (media.audioPref || null);   // audioPref: озвучка по имени из самого потока (HLS-группы)
      if (audio && audio.url) { url = audio.url; audioLang = null; }
      showMessage(null);
      const audioShift = audioShiftOf(audioLang || (audio && audio.id));
      try {
        await eng.load(S.video, { ...src, url }, { startTime: startAt, audio: audioLang, audioShift, quality: S.quality, prewarm: !!opts.prewarm, hold: opts.prewarm === 'prepare' });
      } catch (e) {
        if (token !== S.loadToken) return;
        // прогрев не удался: молча вернуться к «ещё не грузили», ошибки и обновление ссылки разберёт обычный запуск
        if (opts.prewarm) { warn('прогрев:', e && e.message); return coldReset(media, opts, startAt); }
        return handleLoadFailure(e, opts);
      }
      if (token !== S.loadToken) return;
      S.coverGuard = false;
      if (!S.video.paused && S.video.readyState >= 3) hideCover();
      S.currentAudio = audio ? audio.id : (media.audioPref ? ((eng.audios().find((a) => a.id === media.audioPref || a.label === media.audioPref) || {}).id || eng.currentAudio()) : eng.currentAudio());
      // озвучку по умолчанию движок называет только теперь
      if (audioShiftOf(S.currentAudio) !== audioShift) sendAudioShift(audioShiftOf(S.currentAudio), true);
      if (media.subtitlesFromEngine && eng.subtitles) media.subtitles = eng.subtitles().map((x) => ({ ...x, format: 'vtt' }));
      if (S.rate && S.video.playbackRate !== S.rate && S.video.playbackRate !== 0) S.video.playbackRate = S.rate;
      refreshMenus();
      setupSubtitles(media);
      bfStart();
      api.emit('source', { media, source: src, engine: eng.name, startAt });
      jrPut({ что: 'источник', движок: eng.name, качество: eng.currentQuality(), выбрано: String(S.quality) });
      if (autoplay) {
        try { await S.art.play(); } catch (e) { log('autoplay заблокирован', e && e.name); if (S.cover) S.cover.el.classList.remove('up-cv-busy'); quietLoading(); }
      }
    }

    // первый play при отложенной загрузке: то же, что loadMedia с автовоспроизведением (обложка показывает спиннер)
    function startPending() {
      const p = S.pending;
      if (!p) return Promise.resolve();
      S.pending = null;
      log('первый play: загружаю поток' + (p.seek != null ? ' с ' + Math.round(p.seek) + ' с' : ''));
      return loadMedia(p.media, { ...p.opts, now: true, autoplay: true, startAt: p.seek != null ? p.seek : undefined });
    }

    // прогрев по наведению (hoverPrewarm адаптера или GM-ключ `hoverPrewarm:<id>`): курсор на плеере >= 300 мс, без play.
    // 'prepare' = только плейлисты (hls.js, куски придержаны до play); 'full' = ещё и первый кусок (hls.js: maxBufferLength 1, Shaka: цель
    // буфера 3 с); 'off' = ничего. Старые значения true/false значат 'full'/'off'. Уход курсора загрузку не отменяет и дальше не качает.
    // Пока play не было, место и «просмотрено» не пишутся (flushPosition), а перемотка пользователя запускает видео, как без прогрева.
    const hoverMode = () => {
      let v = store.get('hoverPrewarm:' + (S.adapter && S.adapter.id));
      if (v === undefined) v = S.adapter && S.adapter.hoverPrewarm;
      return v === true || v === 'true' ? 'full' : v === 'prepare' || v === 'full' ? v : 'off';
    };
    const hoverOn = () => hoverMode() !== 'off';
    const saveData = () => { const c = W.navigator.connection; return !!(c && c.saveData); };
    // общий хвост прогрева и отката: каждый снимает только свою отметку S.warm (иначе прошлый фильм стирал бы отметку нового)
    function holdWarm(p) {
      const w = p.catch((e) => warn('прогрев:', e && e.message)).then(() => {
        if (S.warm !== w) return;
        S.warm = null;
        const t = S.coldSeek; S.coldSeek = null;
        if (t == null) return;
        if (S.pending) S.pending.seek = t; else { S.video.currentTime = t; if (S.engine && S.engine.startFrom) S.engine.startFrom(t); }
      });
      S.warm = w;
    }
    async function dropEngine() {
      const e = S.engine; S.engine = null; S.engineType = null;
      if (e) { try { await e.destroy(); } catch (err) { warn('движок:', err); } }
    }
    // убрать загруженное заранее и вернуться в «ещё не грузили»
    async function coldReset(media, opts, startAt) {
      const token = ++S.loadToken;
      S.noWarm = true; S.cold = false;
      await dropEngine();
      if (token !== S.loadToken) return;
      showMessage(null);
      S.pending = { media, opts: { ...opts, prewarm: false, now: false }, startAt };
    }
    function prewarm() {
      const p = S.pending;
      const mode = hoverMode();
      if (!p || S.noWarm || D.hidden || saveData() || mode === 'off') return;
      // во фрейме поверх каталога: пока фильм не показан (грузится) или уже закрывается, не готовим
      const frame = W.top !== W.self ? W.frameElement : null;
      if (frame && (frame.id !== 'kvl-film' || frame.style.opacity === '0' || frame.style.visibility === 'hidden')) return;
      // «только подготовка» умеет hls.js; остальным движкам пришлось бы качать видео
      const src = pickSources(p.media)[p.opts.sourceIdx || 0];
      if (mode === 'prepare' && !(src && engineKey(src) === 'hls')) return;
      S.pending = null; S.coldSeek = null;
      log('прогрев по наведению');
      holdWarm(loadMedia(p.media, { ...p.opts, now: true, autoplay: false, prewarm: mode }));
    }
    // наведение: 300 мс на плеере. Плеер мог встать под неподвижный курсор (события не будет), поэтому armWarm зовут и после установки
    function armWarm() {
      clearTimeout(S.warmT); S.warmT = 0;
      if (S.pending && hoverOn() && S.host.matches(':hover')) S.warmT = setTimeout(prewarm, 300);
    }
    function bindPrewarm() {
      const host = S.host;
      host.addEventListener('pointerenter', (e) => {
        if (e.pointerType === 'touch' || !S.pending || !hoverOn()) return;
        clearTimeout(S.warmT); S.warmT = setTimeout(prewarm, 300);
      });
      host.addEventListener('pointerleave', () => { clearTimeout(S.warmT); S.warmT = 0; });
      for (const ev of ['pointerdown', 'mousedown', 'pointerup', 'click']) host.addEventListener(ev, () => { S.gesture = performance.now(); }, true);
    }

    async function handleLoadFailure(e, opts) {
      warn('источник не загрузился:', e && (e.message || e.code || e)); if (DEBUG && e && e.stack) log(e.stack);
      const hm = /\b(401|403|404|410)\b/.exec((e && e.message) || '');
      if (hm && tryRefresh(+hm[1])) return;
      if (hasSpare(hm && +hm[1])) {
        S.art.notice.show = 'Пробую запасной источник';
        return loadMedia(S.media, { ...opts, sourceIdx: S.sourceIdx + 1 });
      }
      // не ответил или отказал сервер, а не сломан сам поток: пробуем ещё, с паузами
      const code = +((/\b([45]\d\d)\b/.exec((e && e.message) || '') || [])[1] || (e && e.data && e.data[1])) || 0;
      if (!hm && (/networkError/.test((e && e.message) || '') || (e && e.code >= 1001 && e.code <= 1003)) && !retryOver()) {
        retryLater((byUser) => loadMedia(S.media, { ...opts, sourceIdx: 0, startAt: here(), autoplay: byUser || wantsPlay() }), retryPause(code));
        return;
      }
      S.coverGuard = false; hideCover();
      giveUp(hm ? NO_VIDEO(hm[1]) : 'Не удалось загрузить видео. Попробую снова, когда вернётся сеть');
    }

    // после отказа всех источников: ещё раз через wait мс, когда вернулась сеть или пользователь нажал play. null снимает ожидание
    function retryLater(f, wait) {
      clearTimeout(S.retryT); S.retryT = 0;
      clearTimeout(S.seekT); S.seekT = 0;
      if (S.onSeek) { S.video.removeEventListener('seeking', S.onSeek); S.onSeek = null; }
      if (S.onOnline) { W.removeEventListener('online', S.onOnline); S.onOnline = null; }
      S.retry = f && ((byUser) => { retryLater(null); return Promise.resolve(f(byUser)); });
      if (!f) return;
      const fire = () => { if (S.retry && !S.destroyed) S.retry(false).catch((e) => warn('повтор', e)); };
      S.onOnline = fire; W.addEventListener('online', fire);
      if (wait) { S.retryT = setTimeout(fire, wait); if (S.video.readyState < 3) S.art.loading.show = true; }
    }

    // место фильма и намерение смотреть. Пока новый поток не пошёл, <video> показывает 0 и паузу: берём то, с чем его запускали
    const here = () => { const t = S.video.currentTime; return S.started || t > 1 ? t : S.startAt || 0; };
    const wantsPlay = () => (OM.hold ? OM.play : S.started ? !S.video.paused : S.wantPlay);   // OM.hold: на паузе стоим мы сами
    // есть ли запасной источник. Тот же адрес через другой движок не поможет, если отказывает сам сервер
    const hasSpare = (http) => { const n = pickSources(S.media)[S.sourceIdx + 1]; return !!n && !(GONE({ code: http }) && api.source && n.url === api.source.url); };
    const NO_VIDEO = (code) => 'Сервер не отдаёт видео (' + code + ')';

    // сами больше не пробуем: сообщение и «Повторить» с того же места
    function giveUp(text) {
      retryLater((byUser) => { refreshReset(); retryReset(); return loadMedia(S.media, { startAt: here(), autoplay: byUser || wantsPlay() }); });
      showMessage(text, true, true);
      // перемотали за плохое место: пробуем оттуда. Ждём, пока перемотки кончатся, и не чаще раза в 10 с: за повтором идут запросы страницы
      S.onSeek = () => {
        clearTimeout(S.seekT);
        S.seekT = setTimeout(() => {
          if (!S.retry || S.destroyed) return;
          S.seekAt = performance.now();
          S.retry(false).catch((e) => warn('повтор', e));
        }, Math.max(800, S.seekAt + 10000 - performance.now()));
      };
      S.video.addEventListener('seeking', S.onSeek);
    }

    // Ссылка протухла (401/403/404/410): адаптер может запросить свежую (Kinopub: токен живёт ~сутки). Свежая ссылка сама по себе ещё не успех:
    // попытки начинаются заново, только если после неё пришёл кусок видео и сбой уже в другом месте фильма
    const REFRESH_TRIES = 5, REFRESH_SPAN = 600000, REFRESH_MAX = 8;   // первая сразу, дальше с паузами; всего не больше 8 за 10 минут
    function refreshReset() { S.refreshTries = 0; S.refreshLog = []; S.gotChunk = false; }
    function onChunk() { S.gotChunk = true; AQ.chunks++; }
    function tryRefresh(http, at) {
      if (!GONE({ code: http }) || !S.adapter.refresh) return false;
      const now = performance.now(), place = at >= 0 ? at : here();
      if (S.gotChunk && Math.abs(place - S.refreshAt) > 3) S.refreshTries = 0;
      S.refreshLog = S.refreshLog.filter((t) => now - t < REFRESH_SPAN);
      if (S.refreshTries >= REFRESH_TRIES || S.refreshLog.length >= REFRESH_MAX) return false;
      const wait = S.refreshTries++ ? retryPause(http) : 0, token = S.loadToken, mine = () => !S.destroyed && token === S.loadToken;
      S.refreshLog.push(now); S.refreshAt = place; S.gotChunk = false;
      const go = (byUser) => {
        if (!mine()) return undefined;
        S.art.notice.show = 'Обновляю ссылку на видео';
        const fail = () => { if (mine()) giveUp('Не удалось обновить ссылку на видео'); };
        return Promise.resolve(S.adapter.refresh(S.media)).then((m) => { if (!mine()) return undefined; return m ? loadMedia(m, { startAt: here(), autoplay: byUser || wantsPlay() }) : fail(); }).catch(fail);
      };
      if (!wait) { go(false); return true; }
      retryLater(go, wait);
      return true;
    }

    function onEngineError(d) {
      if (!d) return;
      if (d.severity === 2 && S.cold && !S.played && !S.warm) { log('прогрев: ошибка потока', d.code); holdWarm(coldReset(S.media, {}, S.startAt)); return; }
      log('engine error', d.code, d.category, d.severity);
      if (d.severity === 2) jrPut({ что: 'движок сдался', код: jrText(d.code), движок: S.engine ? S.engine.name : '' });
      if (d.severity !== 2) return;   // не критичная: плеер справится сам
      if (tryRefresh(d.http, d.at)) return;
      if (hasSpare(d.http)) {
        S.art.notice.show = 'Ошибка потока, пробую запасной';
        loadMedia(S.media, { sourceIdx: S.sourceIdx + 1, startAt: here(), autoplay: wantsPlay() });
      } else giveUp(d.http >= 400 ? NO_VIDEO(d.http) : 'Ошибка воспроизведения (' + d.code + ')');
    }

    function showMessage(text, withNative, withRetry) {
      const old = S.host && S.host.querySelector('.up-msg');
      if (old) old.remove();
      if (!text) return;
      const m = el('div', { class: 'up-msg' });
      m.appendChild(D.createTextNode(text));
      if (withRetry) {
        m.appendChild(el('br'));
        const r = el('button', { type: 'button' }, 'Повторить');
        r.addEventListener('click', () => { if (S.retry) S.retry(true).catch((e) => warn('повтор', e)); });
        m.appendChild(r);
      }
      if (withNative && S.adapter.restoreNative) {
        m.appendChild(withRetry ? D.createTextNode(' ') : el('br'));
        const b = el('button', { type: 'button' }, 'Вернуть родной плеер');
        b.addEventListener('click', () => nativeHere());
        m.appendChild(b);
      }
      S.host.appendChild(m);
    }

    // Без допуска потолок «Авто» 1080p. 4K открывается, когда кадр на экране крупный, устройство декодирует его без труда, линия с запасом
    // и видеокарта не занята. Дальше 4K берёт и покидает надстройка auto-abr по скорости. Своего таймера нет: раз в секунду зовёт журнал.
    const NET_AGE = 7 * 864e5, AQ_WIDTH = 2400;
    // Видеокарта не потянула 4K: сколько ровного показа на 1080p нужно до новой попытки. С каждым провалом дольше; столько ровного 4K, и провалы забыты
    const AQ_REST = [60000, 120000, 300000, 600000, 1200000], AQ_GOOD = 600000;
    const AQ = { top: MAX_NOMINAL, chunks: 0, played: 0, saved: 0, wide: 0, narrow: 0, can: null, box: null, ro: null, win: [], fails: 0, rest: 0, calm: 0, good: 0, busy: new Set() };
    // у каждого движка свой сервер
    const netSpeed = (name) => { const m = store.get('net:' + name, null); return m && m.v > 0 && Date.now() - m.t < NET_AGE ? m.v : 0; };
    function netSave() {
      const eng = S.engine;
      AQ.saved = 0;
      if (!eng) return;      // «по клику» до первого play движка ещё нет
      const s = eng.stats && eng.stats();
      const v = s && (s.bandwidth || s.estimatedBandwidth);
      // у Shaka куски не считаем: хватит 30 с показа
      // Shaka вне «авто» отдаёт подставную оценку 1e9, пока не наберёт своих замеров
      if ((AQ.chunks >= 5 || (eng.name === 'shaka' && AQ.played >= 30000 && v < 5e8)) && v > 0) store.set('net:' + eng.name, { v: Math.round(v), t: Date.now() });
    }
    // новый источник: отсчёт заново, отдых видеокарты продолжается
    function aqReset() { AQ.top = MAX_NOMINAL; AQ.chunks = AQ.played = AQ.saved = AQ.wide = AQ.narrow = 0; AQ.can = null; AQ.win.length = 0; }
    function aqGap() { AQ.win.length = 0; }
    // отдых видеокарты: столько ровного показа подряд нужно до 4K; 0 = можно сразу
    function aqRest(ms) { AQ.rest = ms; AQ.calm = 0; }
    // нагрузка стала другой (новый фильм, в допе что-то переключили): прежние провалы не в счёт
    function aqFresh() { AQ.fails = 0; AQ.good = 0; aqRest(0); }
    // потери за последние секунды: резкий провал виден за 3 с, мелкий за 10. На ускоренном показе потери обычны
    function aqLossy(ms, tot, drop) {
      if (S.video.playbackRate > 1) { aqGap(); return false; }
      AQ.win.push([ms, tot, drop]);
      const over = (from, share) => {
        let sum = 0, all = 0, lost = 0;
        for (let i = AQ.win.length - 1; i >= 0 && sum < from; i--) { const x = AQ.win[i]; sum += x[0]; all += x[1]; lost += x[2]; }
        return sum >= from && all > 0 && lost >= all * share;
      };
      const bad = over(2900, 0.15) || over(9900, 0.05);
      if (AQ.win.length > 12) AQ.win.shift();
      return bad;
    }
    function aqTopSet(n, why, flush) {
      AQ.top = n; AQ.wide = AQ.narrow = 0; AQ.win.length = 0;
      S.engine.setAutoTop(n, flush);
      const s = S.engine.stats();
      jrPut({ что: n > MAX_NOMINAL ? 'авто: можно 4K' : 'авто: потолок 1080p', причина: why, скорость: Math.round((s && s.bandwidth) || 0), ширина: Math.round(aqWidth()) });
    }
    // ширина картинки на экране в физических пикселях; размер отдаёт наблюдатель, вёрстку не читаем
    function aqWidth() {
      const v = S.video;
      if (!AQ.ro) {
        try { AQ.ro = new W.ResizeObserver((l) => { AQ.box = l[0].contentRect; }); AQ.ro.observe(v); v.addEventListener('seeking', aqGap); } catch (e) { AQ.ro = {}; }
      }
      const b = AQ.box;
      return b && v.videoHeight ? Math.min(b.width, b.height * v.videoWidth / v.videoHeight) * (W.devicePixelRatio || 1) : 0;
    }
    function aqDecode(l) {
      if (!l.videoCodec) { AQ.can = false; return; }
      AQ.can = 'wait';
      try {
        W.navigator.mediaCapabilities.decodingInfo({ type: 'media-source', video: { contentType: 'video/mp4; codecs="' + l.videoCodec + '"', width: l.width, height: l.height, bitrate: l.maxBitrate, framerate: l.frameRate || 24 } })
          .then((r) => { AQ.can = !!(r.supported && r.smooth && r.powerEfficient); }, () => { AQ.can = false; });
      } catch (e) { AQ.can = false; /* нет API: 4K в «Авто» нет *∕ }
    }
    function aqTick(ms, tot, drop) {
      const eng = S.engine;
      if (!eng) return;
      AQ.played += ms;
      if ((AQ.saved += ms) >= 30000) netSave();
      if (!eng.setAutoTop) return;
      if (eng.mode() !== 'auto') return;
      eng.jump();
      const top = eng.top4k();
      if (!top) return;
      const wide = aqWidth() >= AQ_WIDTH;
      if (AQ.top > MAX_NOMINAL) {
        if (wide) AQ.narrow = 0; else if ((AQ.narrow += ms) >= 60000) return aqTopSet(MAX_NOMINAL, 'окно', false);
        if (eng.currentQuality() <= MAX_NOMINAL) return aqGap();
        if (aqLossy(ms, tot, drop)) { aqRelieve('плеер'); return; }
        if ((AQ.good += ms) >= AQ_GOOD) AQ.fails = 0;
        return;
      }
      if (AQ.rest) AQ.calm = AQ.busy.size || aqLossy(ms, tot, drop) ? 0 : AQ.calm + ms;
      AQ.wide = wide ? AQ.wide + ms : 0;
      const why = aqWhy(top);
      if (!why) aqTopSet(2160, 'скорость и экран'); else if (why === 'check' && AQ.can === null) aqDecode(top);
    }
    // линия с двойным запасом: 4K открываем рано
    function aqFast(top) { const s = S.engine.stats(); return !!s && s.bandwidth >= AUTO.rich * top.maxBitrate; }
    // '' = можно открывать 4K, иначе код причины: решение и подпись в меню из одной функции
    function aqWhy(top) {
      const s = S.engine.stats();
      if (AQ.busy.size) return 'gpu';
      if (AQ.calm < AQ.rest) return 'rest';
      if (aqWidth() < AQ_WIDTH) return 'window';
      if (AQ.wide < 3000 || AQ.played < (aqFast(top) ? 5000 : 20000)) return 'early';
      if (!s || !(s.bandwidth >= 1.1 * top.maxBitrate)) return 'speed4k';
      if (AQ.can === null || AQ.can === 'wait') return 'check';
      return AQ.can === true ? '' : 'decode';
    }
    // доп просит: прежде чем снимать видимое, уйти с 4K. true = ушли
    function aqRelieve(who) {
      const eng = S.engine;
      if (!eng || !eng.setAutoTop || eng.mode() !== 'auto' || AQ.top <= MAX_NOMINAL || eng.currentQuality() <= MAX_NOMINAL) return false;
      AQ.good = 0;
      aqRest(AQ_REST[Math.min(AQ.fails++, AQ_REST.length - 1)]);
      aqTopSet(MAX_NOMINAL, 'видеокарта: ' + jrText(who), true);
      return true;
    }
    // доп что-то снял или еле успевает (true), справляется или не следит (false, null)
    function aqBusy(who, on) {
      if (on) AQ.busy.add(who);
      else if (AQ.busy.delete(who) && !AQ.busy.size) aqRest(Math.max(AQ.rest, AQ_REST[0]));
    }
    // about4k(f): доп отдаёт слова о картинке 4K, меню «Качество» спрашивает их, пока открыто
    api.quality = Object.freeze({ relieve: aqRelieve, busy: aqBusy, fresh: aqFresh, about4k(f) { AQ.about4k = f; } });

    // ---------- метаданные: заголовок, постер, главы ----------
    function updateMeta(media) {
      const art = S.art;
      if (media.poster) art.poster = media.poster;
      if (S.titleEl) S.titleEl.textContent = media.title || '';
      msMeta(media);
      renderHead(media);
      renderMarks(media);
      S.menus.episodes.parentElement.style.display = media.hasList ? '' : 'none';
      for (const k of ['next', 'prev']) {
        const b = S.menus[k], has = k === 'next' ? media.hasNext : media.hasPrev;
        if (b) b.classList.toggle('up-off', !has);
        if (b && b.parentElement) b.parentElement.style.display = has ? '' : 'none';
      }
    }
    function renderMarks(media) {
      const wrap = S.art.template.$player.querySelector('.art-progress-highlight');
      if (!wrap) return;
      let box = wrap.querySelector('.up-marks');
      if (!box) { box = el('div', { class: 'up-marks' }); wrap.appendChild(box); }
      box.innerHTML = '';
      const d = media.duration || S.video.duration;
      if (!d) return;
      for (const c of (media.chapters || [])) {
        if (!(c.time > 1) || c.time >= d) continue;
        box.appendChild(el('span', { class: 'up-mark', style: 'left:' + (c.time / d * 100) + '%', title: c.title || '' }));
      }
    }

    // Числа только из autoState() движка: те же скорость и пороги, по которым «Авто» решает.
    const mbit = (v) => (v >= 9.5e6 ? String(Math.round(v / 1e6)) : (v / 1e6).toFixed(1).replace('.', ','));
    const speedText = (st) => {
      if (st.speedFrom === 'default' || !(st.speed > 0)) return 'измеряем';
      const old = st.speedFrom === 'memory' ? ' (с прошлого раза)' : st.speedAge > 30000 ? ' (замер ' + Math.round(st.speedAge / 1000) + ' с назад)' : '';
      return mbit(st.speed) + ' Мбит/с' + old;
    };
    // отметка уровня: up = хватает, чтобы на него подняться; keep = чтобы не тратить запас
    const needMark = (st, n) => (st.speedFrom === 'default' || !(n.up > 0) ? null : st.speed >= n.up ? { cls: 'up-ok', text: 'с запасом' } : st.speed >= n.keep ? { cls: 'up-mid', text: 'впритык' } : { cls: 'up-no', text: 'не хватает' });
    const restText = () => { const s = Math.max(1, Math.round((AQ.rest - AQ.calm) / 1000)); return s < 60 ? s + ' с' : Math.ceil(s / 60) + ' мин'; };
    function whyReason(st) {
      const above = st.need.filter((n) => n.id > (st.loading || st.shown)).sort((a, b) => a.id - b.id)[0], k4 = st.need.find((n) => n.id > MAX_NOMINAL);
      if (st.next) return st.next + 'p уже скачано: на экране через ' + Math.max(1, Math.round(st.coming)) + ' с просмотра';
      const from = (n) => 'нужно от ' + mbit(n.up) + ' Мбит/с';
      return ({
        start: 'начинаю', forced: 'кусок не успевал: качество снижено', speed: above && !(st.speed >= above.up) ? 'до ' + above.id + 'p не хватает: ' + from(above) : '',
        error: 'сервер не отдаёт это качество', hold: 'скорость упала, держу за счёт запаса', down: 'скорость упала, снижаю',
        buffer: 'коплю запас перед повышением', wait: 'недавно снижал, жду перед повышением', up: 'повышаю',
        top: k4 ? 'это максимум для этого фильма' : 'это максимум: в фильме нет 4K', skip4k: '4K здесь только HDR или несовместимый',
        gpu: 'держим 1080p: видеокарта не успевает', rest: 'видеокарта не успевала: 4K попробую снова через ' + restText(), window: '4K не нужно: кадр на экране мал', early: '4K включу через несколько секунд просмотра', speed4k: k4 ? 'до 4K не хватает: ' + from(k4) : '',
        decode: '4K: устройство не тянет', check: 'проверяю 4K', shaka: 'качество выбирает плеер по скорости',
      })[st.why] || '';
    }
    // строки под пунктом «Авто»
    function whyLines(st) {
      if (!st || st.mode !== 'auto') return [];
      const out = [(st.shown ? 'На экране ' + st.shown + 'p · ' : '') + 'с сервера ' + speedText(st)];
      const n = st.need.find((x) => x.id === st.shown);
      if (n && n.keep > 0 && st.speedFrom !== 'default') {
        const k = st.speed / n.keep;
        out.push((k >= 1 ? 'Запас ×' + (k >= 9.5 ? Math.round(k) : k.toFixed(1).replace('.', ',')) : 'Не хватает') + ': ' + st.shown + 'p нужно ' + mbit(n.keep) + ' Мбит/с');
      }
      const r = whyReason(st);
      if (r) out.push(r[0].toUpperCase() + r.slice(1));
      return out;
    }

    // названия кодека и каналов по тому, что объявлено в потоке
    const codecName = (s) => {
      const m = /^(avc|hvc|hev|av01|vp09|vp9|dvh|mp4a\.40\.(?:5|29)|mp4a|ac-3|ec-3|opus|flac)/i.exec(s || '');
      if (!m) return '';
      const k = m[1].toLowerCase();
      return ({ avc: 'H.264', hvc: 'HEVC', hev: 'HEVC', av01: 'AV1', vp09: 'VP9', vp9: 'VP9', dvh: 'Dolby Vision', 'mp4a.40.5': 'HE-AAC', 'mp4a.40.29': 'HE-AAC', mp4a: 'AAC', 'ac-3': 'AC3', 'ec-3': 'E-AC3', opus: 'Opus', flac: 'FLAC' })[k] || '';
    };
    const chanName = (n) => ({ 1: '1.0', 2: '2.0', 6: '5.1', 8: '7.1' })[parseInt(n, 10)] || '';
    // Регион сервера, который назначил сайт (loc в адресе потока), а не измеренное место. Адрес читаем заново после обновления ссылки
    let region = { url: null, text: '' };
    function serverText() {
      const url = (S.adapter && S.adapter.id === 'kinopub' && api.source && api.source.url) || '';
      if (region.url === url) return region.text;
      region = { url, text: '' };
      try {
        const code = new URL(url, W.location.href).searchParams.get('loc') || '';
        if (/^[a-z]{2}$/i.test(code)) {
          const up = code.toUpperCase(), name = new W.Intl.DisplayNames('ru', { type: 'region' }).of(up);
          if (name && name !== up) region.text = 'сервер: ' + name;
        }
      } catch (e) { /* нет адреса или Intl: строки нет *∕ }
      return region.text;
    }
    // дорожка для панели «Звук»: что объявлено в потоке
    api.track = () => {
      const st = S.engine && S.engine.autoState && S.engine.autoState(), a = st && st.audio;
      return a ? { name: a.name || '', codec: codecName(a.codec), channels: chanName(a.channels), bitrate: a.bitrate || 0 } : null;
    };

    // Один таймер на всё, что показывает числа, и только пока это видно
    const UI = { timer: 0 };
    const uiMenu = () => !!(S.menus.qualityMenu && S.menus.qualityMenu.classList.contains('up-open'));
    function uiStop() { if (UI.timer) { clearInterval(UI.timer); UI.timer = 0; } }
    function uiTick() {
      const menu = uiMenu(), panel = fpsVisible();
      if ((!menu && !panel) || S.destroyed) return uiStop();
      if (menu) S.menus.qualityRefresh();
      if (panel) fpsPaint();
    }
    function uiWake() { if (!UI.timer && !S.destroyed) UI.timer = setInterval(uiTick, 1000); }

  const rikiTips = (root) => {
    const WAIT = 500, AGAIN = 400, GAP = 8;      // мс до показа; мс, пока соседняя подсказка появляется сразу; отступ, px
    const NAMES = ['title', 'data-bs-original-title'];
    const caption = (el) => el.getAttribute(NAMES[0]) || el.getAttribute(NAMES[1]);
    const strip = (el) => { for (const n of NAMES) el.removeAttribute(n); };
    const WINDOW = '.up-menu, .up-ext, .dropdown-menu, [role=menu], [role=dialog]';
    const CONTROL = 'a, button, input, select, textarea, label, summary, [role=button], [title], .up-btn, .up-it';
    const LOOK = 'all:initial;position:fixed;inset:auto;margin:0;box-sizing:border-box;width:max-content;max-width:min(24em,60vw);padding:.45em .75em;border-radius:.6em;'
      + 'background:rgba(18,17,14,.95);color:#f3efe7;box-shadow:0 10px 28px rgba(0,0,0,.35),0 0 0 1px rgba(255,255,255,.08);'
      + 'font:500 clamp(13px,.95vw,26px)/1.35 var(--rk-font,system-ui),system-ui,sans-serif;white-space:pre-line;overflow-wrap:anywhere;pointer-events:none;';
    let cur = null, text = '', timer = 0, guard = 0, box = null, hidAt = -1e9;

    // прячем, убирая со страницы: all:initial в LOOK сильнее правила браузера «закрытый popover не виден»
    const shown = () => !!box && box.isConnected;
    const hide = () => { clearTimeout(timer); clearInterval(guard); if (shown()) { box.remove(); hidAt = performance.now(); } };
    // скрипт сменил подсказку, пока мышь над элементом
    const watch = new MutationObserver(() => {
      const t = cur && caption(cur);
      if (!t) return;
      text = t; strip(cur);
      if (shown()) show();
    });
    const release = () => {
      hide(); watch.disconnect();
      if (cur && !caption(cur)) cur.setAttribute('title', text);
      cur = null;
    };
    const claim = (el) => {
      cur = el; text = caption(el);
      strip(el);
      watch.observe(el, { attributes: true, attributeFilter: NAMES });
      timer = setTimeout(show, performance.now() - hidAt < AGAIN ? 0 : WAIT);
    };
    // то же самое уже написано на элементе и видно целиком
    const plain = (s) => s.replace(/\s+/g, ' ').trim();
    const same = (el) => plain(el.innerText || '') === plain(text) && ![el, ...el.querySelectorAll('*')].some((x) => x.scrollWidth > x.clientWidth + 1 && getComputedStyle(x).overflowX !== 'visible');

    function show() {
      if (!cur || !cur.isConnected || !text.trim() || same(cur)) return hide();
      if (!box) { box = document.createElement('div'); box.popover = 'manual'; box.setAttribute('role', 'tooltip'); box.style.cssText = LOOK; }
      box.textContent = text;
      if (!shown()) { document.documentElement.appendChild(box); box.showPopover(); }      // верхний слой: видно и на весь экран, и поверх любых окон
      const at = place(cur.getBoundingClientRect(), cur.closest(WINDOW), box.getBoundingClientRect());
      if (!at) return hide();
      box.style.left = at[0] + 'px'; box.style.top = at[1] + 'px';
      // элемент убрали или спрятали под неподвижной мышью: события ухода не будет
      clearInterval(guard);
      guard = setInterval(() => { if (!cur || !cur.checkVisibility({ opacityProperty: true, visibilityProperty: true })) release(); }, 200);
    }
    // первое место, где подсказка помещается и не закрывает другие кнопки; такого нет: первое, где помещается
    function place(r, win, b) {
      const W = innerWidth, H = innerHeight, o = win ? win.getBoundingClientRect() : r;
      const keep = (v, max) => Math.max(GAP, Math.min(v, max - GAP)), x = keep(r.left + (r.width - b.width) / 2, W - b.width), y = keep(r.top + (r.height - b.height) / 2, H - b.height);
      const above = [x, o.top - GAP - b.height], below = [x, o.bottom + GAP], left = [o.left - GAP - b.width, y], right = [o.right + GAP, y];
      const fits = (win ? [left, right, above, below] : [above, below, right, left])
        .filter(([l, t]) => l >= GAP && t >= GAP && l + b.width <= W - GAP && t + b.height <= H - GAP);
      const free = ([l, t]) => [.05, .5, .95].every((i) => [.1, .9].every((j) => {
        const under = document.elementFromPoint(l + b.width * i, t + b.height * j), c = under && under.closest(CONTROL);
        return !c || c.contains(cur) || cur.contains(c);
      }));
      return fits.find(free) || fits[0];
    }

    root.addEventListener('pointerover', (e) => {
      if (e.pointerType !== 'mouse') return;
      let el = e.target;
      while (el && el !== cur && !(el.getAttribute && caption(el))) el = el.parentElement;
      if (el === cur) return;
      release();
      if (el && root.contains(el)) claim(el);
    });
    root.addEventListener('pointerout', (e) => { if (!e.relatedTarget || !root.contains(e.relatedTarget)) release(); });
    // щелчок, клавиша, прокрутка: подсказка больше не нужна, пока мышь не уйдёт и не вернётся
    for (const ev of ['pointerdown', 'keydown', 'wheel', 'scroll']) window.addEventListener(ev, hide, { capture: true, passive: true });
    window.addEventListener('blur', hide);
  };

    // ---------- меню (качество, озвучка, субтитры, скорость) ----------
    function closeMenus() {
      for (const m of D.querySelectorAll('#uniplayer .up-menu.up-open')) m.classList.remove('up-open');
      S.host.classList.remove('up-menu-open');
    }
    function menuRow(label, cur, click) {
      const row = el('div', { class: 'up-it' + (cur ? ' up-cur' : '') });
      row.append(D.createTextNode(label));
      row.addEventListener('click', (ev) => { ev.stopPropagation(); click(); });
      return row;
    }
    function makeMenu(art, o) {
      // o: name, position, index, html (кнопка), tooltip, cls, header, items() -> [{id,label,cur,tag,extra,mark,note}], pick(id)
      // body(menu, redraw): вместо пунктов своё содержимое, redraw() строит его заново. top(menu): строка над пунктами. onOpen(): меню сейчас откроют. edge: меню на месте окон допов, у края плеера. scroll: длинный список, его листают, а не сжимают. note: строки под пунктом; tag: пометка сразу после названия; extra и mark: текст справа. Открытое меню качества обновляется на месте (клик не теряется)
      art.controls.add({
        name: o.name, position: o.position || 'right', index: o.index, html: '',
        mounted: ($el) => {
          $el.classList.add('art-control-up-' + o.name);
          const btn = el('div', { class: 'up-btn ' + (o.cls || '') }, o.html);
          if (o.tooltip) btn.title = o.tooltip;      // не на $el: меню лежит в нём, и подсказка всплывала бы поверх пунктов
          const menu = el('div', { class: 'up-menu' });
          $el.appendChild(btn); $el.appendChild(menu);
          let parts = [];
          const fill = (p, it) => {
            if (p.t.data !== it.label) p.t.data = it.label;
            const x = it.extra || '';
            if (it.seen) { if (!p.x.firstElementChild) p.x.innerHTML = rkIcon('check', 2.5, '1.1em'); } else if (p.x.textContent !== x) p.x.textContent = x;
            const mark = it.mark || null, cls = 'up-need ' + (mark ? mark.cls : '');
            if (p.k.className !== cls) p.k.className = cls;
            if (p.k.textContent !== (mark ? mark.text : '')) p.k.textContent = mark ? mark.text : '';
            const note = (it.note || []).join('\n');
            if (p.n.textContent !== note) p.n.textContent = note;
            if (p.n.title !== (it.tip || '')) p.n.title = it.tip || '';
          };
          const render = () => {
            menu.innerHTML = '';
            menu.classList.remove('up-tight', 'up-tiny');
            if (o.header) menu.appendChild(el('div', { class: 'up-h' }, o.header));
            if (o.body) { o.body(menu, () => { render(); fit(); }); return 1; }
            if (o.top) o.top(menu);
            const items = o.items();
            parts = items.map((it) => {
              const row = menuRow(it.label, it.cur, () => { closeMenus(); o.pick(it.id); });
              const p = { t: row.firstChild, id: it.id, cur: !!it.cur, x: el('span', { class: 'up-extra' }), k: el('span', { class: 'up-need' }), n: el('div', { class: 'up-note' }) };
              if (it.tag) row.append(el('span', { class: 'up-rec' }, it.tag));
              row.append(p.x, p.k);
              menu.append(row, p.n);
              fill(p, it);
              return p;
            });
            return items.length;
          };
          const refresh = () => {      // fit объявлен ниже: refresh зовётся только у открытого меню
            const items = o.items();
            if (items.length !== parts.length || items.some((it, i) => it.id !== parts[i].id || !!it.cur !== parts[i].cur)) { render(); fit(); } else items.forEach((it, i) => fill(parts[i], it));
          };
          // на маленьком плеере меню должно поместиться без прокрутки: читаем вёрстку только при открытии
          const fit = () => {
            let right = -6;
            menu.style.right = right + 'px';
            const room = menu.getBoundingClientRect().bottom - S.host.getBoundingClientRect().top - 8;
            menu.style.maxHeight = Math.max(60, room) + 'px';
            const cur = o.scroll && menu.querySelector('.up-cur');
            if (cur) menu.scrollTop = cur.offsetTop - (menu.clientHeight - cur.offsetHeight) / 2;
            for (const cls of o.scroll ? [] : ['up-tight', 'up-tiny']) if (menu.scrollHeight > menu.clientHeight + 1) menu.classList.add(cls);
            const box = menu.getBoundingClientRect(), host = S.host.getBoundingClientRect(), k = box.width / menu.offsetWidth || 1;
            // edge: там же, где окна допов (12px от края кадра, shared/design/panel.css), чтобы переход туда и обратно не прыгал
            if (o.edge) right += (box.right - host.right) / k + 12;
            // кнопка стоит близко к левому краю: широкое меню уехало бы за плеер, сдвигаем вправо
            else right -= Math.max(0, host.left + 4 - box.left) / k;
            menu.style.right = right + 'px';
          };
          btn.addEventListener('click', (ev) => {
            ev.stopPropagation();
            const was = menu.classList.contains('up-open');
            closeMenus();
            if (!was && o.onOpen) o.onOpen();
            if (!was && render()) { menu.classList.add('up-open'); S.host.classList.add('up-menu-open'); fit(); if (o.live) uiWake(); }
          });
          menu.addEventListener('click', (ev) => ev.stopPropagation());
          S.menus[o.name] = btn;
          S.menus[o.name + 'Render'] = render;
          S.menus[o.name + 'Refresh'] = refresh;
          S.menus[o.name + 'Menu'] = menu;
          if (o.onMount) o.onMount(btn);
        },
      });
    }

    // ---------- «Улучшения» ----------
    // Строки живут постоянно (меню при открытии переносит тот же список): допы проверяют btn.isConnected. Убирает доп свою кнопку
    // через btn.remove(), пустую строку прячет CSS. Выключатель рисуется по классу самой кнопки (is-on / on), JS его не трогает
    function buildMore(art) {
      const list = S.moreList = el('div');
      makeMenu(art, { name: 'more', index: 9, html: rkIcon('tune', 2), tooltip: 'Улучшения', header: 'Улучшения', edge: true,
        body: (menu) => menu.appendChild(list), onMount: () => S.menus.moreMenu.appendChild(list) });
    }
    // окно допа открылось вместо меню: сверху строка, которая возвращает к списку
    function addBack(btn) {
      const pop = S.host.querySelector('.up-ext.open');
      if (!pop || pop.querySelector('.up-back')) return;
      const back = el('button', { class: 'up-back', type: 'button' }, 'Улучшения');
      back.addEventListener('click', (e) => { e.stopPropagation(); btn.click(); S.menus.more.click(); });
      pop.prepend(back);
    }
    // html: готовый элемент допа со своим обработчиком click (открывает окно допа); toggle: включить / выключить, без него нет выключателя;
    // plain: окна нет, вся строка и есть выключатель, меню остаётся открытым
    function moreAdd({ name, index = 15, html: btn, toggle, plain }) {
      const list = S.moreList;
      if (!list) return null;
      const cls = 'art-control-' + name;      // по этому классу настройка «Кнопки в плеере» прячет строку
      const old = list.querySelector('.' + cls);
      if (old) old.remove();
      const label = btn.getAttribute('aria-label') || name;
      const row = el('div', { class: 'up-more-row ' + (plain ? 'up-more-plain ' : '') + cls, 'data-index': index });
      const text = el('span', { class: 'up-more-name' });
      text.textContent = label;
      row.append(btn, text);
      if (toggle) {
        const sw = el('button', { class: 'up-more-sw', type: 'button', 'aria-label': label + ': вкл/выкл' });
        sw.addEventListener('click', (e) => { e.stopPropagation(); toggle(); });
        row.appendChild(sw);
      }
      row.addEventListener('pointerover', () => { row.title = btn.title; });   // доп меняет подсказку на ходу
      row.addEventListener('click', plain ? toggle : () => { closeMenus(); btn.click(); addBack(btn); });
      list.insertBefore(row, [...list.children].find((n) => +n.dataset.index > index) || null);
      return row;
    }

    // key: GM-ключ, значение пишется сразу (null: хранит after); after(значение) = применить на ходу
    function setCheck(name, key, on, after) {
      const row = el('label', { class: 'up-set' }), c = el('input', { type: 'checkbox' });
      c.checked = on;
      c.addEventListener('change', () => { if (key) store.set(key, c.checked); if (after) after(c.checked); });
      row.append(el('span', null, name), c);
      return row;
    }
    function setSlider(name, key, value, min, max, step, text, after) {
      const row = el('label', { class: 'up-set' }), out = el('b', null, text(value));
      const r = el('input', { type: 'range', min, max, step });
      r.value = value;
      r.addEventListener('input', () => { store.set(key, +r.value); out.textContent = text(+r.value); if (after) after(+r.value); });
      row.append(el('span', null, name), out, r);
      return row;
    }
    function setChoice(name, key, value, options, after) {
      const row = el('div', { class: 'up-set' }), list = el('div', { class: 'up-seg' });
      for (const [v, text] of options) {
        const b = el('button', { type: 'button', 'aria-pressed': v === value });
        b.textContent = text;
        b.addEventListener('click', () => {
          store.set(key, v);
          for (const x of list.children) x.setAttribute('aria-pressed', x === b);
          if (after) after(v);
        });
        list.appendChild(b);
      }
      row.append(el('span', null, name), list);
      return row;
    }
    // o: { value, step, text(v), change(v) -> что получилось, off: выключено }: «−», «+» и «Сбросить»
    function setStep(name, o) {
      const row = el('div', { class: 'up-set up-step' + (o.off ? ' up-off' : '') }), out = el('b'), bar = el('div', { class: 'up-seg' });
      let value = o.value;
      const paint = () => { out.textContent = o.text(value); };
      const btn = (text, title, next) => {
        const b = el('button', { type: 'button', title });
        b.textContent = text; b.disabled = !!o.off;
        b.addEventListener('click', () => { value = o.change(next()); paint(); });
        bar.appendChild(b);
      };
      btn('−', 'Раньше', () => value - o.step);
      btn('+', 'Позже', () => value + o.step);
      btn('Сбросить', 'Без сдвига', () => 0);
      paint();
      row.append(el('span', null, name), out, bar);
      return row;
    }

    // Слой на кадре (cueBox) с рядами; у ряда своя дорожка (cueTrack). DOM трогаем, только когда сменился текст; таймер один на все
    // слои и живёт, пока есть слой и фильм идёт (на паузе картинку обновляет событие перемотки)
    const CUE_TICK = 80, CUE_LIMIT = 5000000;
    const CUE_EXT = /\.(srt|vtt|ass|ssa)$/i;
    function absUrl(u) { try { return new URL(u, W.location.href).href; } catch (e) { return u; } }

    // BOM, иначе строгий UTF-8, иначе windows-1251
    function cueDecode(buf) {
      const b = new Uint8Array(buf.slice(0, 2));
      const bom = b[0] === 0xff && b[1] === 0xfe ? 'utf-16le' : b[0] === 0xfe && b[1] === 0xff ? 'utf-16be' : null;
      if (bom) return new W.TextDecoder(bom).decode(buf);
      try { return new W.TextDecoder('utf-8', { fatal: true }).decode(buf); } catch (e) { return new W.TextDecoder('windows-1251').decode(buf); }
    }
    const cueSec = (s) => s.split(':').reduce((a, x) => a * 60 + parseFloat(x.replace(',', '.')), 0);
    const cueSorted = (out) => out.sort((x, y) => x.a - y.a);
    const cueLines = (text) => String(text).slice(0, CUE_LIMIT).split(/\r\n?|\n/);
    // srt и vtt разбираем по строкам: без выражений, которые на кривом файле работают квадратичное время
    function cueParse(text) {
      const out = [], seen = new Set(), lines = cueLines(text);
      for (let i = 0; i < lines.length; i++) {
        const l = lines[i];
        if (l.length > 200 || l.indexOf('-->') < 0) continue;
        const m = /((?:\d{1,3}:)?\d{1,3}:\d{1,2}[.,]\d{1,3})\s*-->\s*((?:\d{1,3}:)?\d{1,3}:\d{1,2}[.,]\d{1,3})/.exec(l);
        let body = '';
        while (i + 1 < lines.length && lines[i + 1].indexOf('-->') < 0 && lines[i + 1].trim()) {
          i++;
          if (body.length < 1000) body += (body ? '\n' : '') + lines[i].slice(0, 1000);
        }
        body = body.trim();
        if (!m || !body) continue;
        const key = m[1] + m[2] + body;
        if (seen.has(key)) continue;          // куски HLS повторяют реплику на стыке
        seen.add(key);
        out.push({ a: cueSec(m[1]), b: cueSec(m[2]), text: body });
      }
      return cueSorted(out);
    }
    // .ass / .ssa: только текст реплик. Порядок полей задаёт строка Format, текст всегда последний и может содержать запятые
    function cueParseAss(text) {
      const out = [];
      let fields = 10, from = 1, to = 2, events = false;
      for (const l of cueLines(text)) {
        if (l[0] === '[') { events = /^\[events\]/i.test(l); continue; }
        if (!events) continue;
        if (/^format\s*:/i.test(l)) {
          const f = l.slice(l.indexOf(':') + 1).split(',').map((x) => x.trim().toLowerCase());
          fields = f.length; from = f.indexOf('start'); to = f.indexOf('end');
          continue;
        }
        if (!/^dialogue\s*:/i.test(l) || l.length > 4000) continue;
        const p = l.slice(l.indexOf(':') + 1).split(',');
        if (p.length < fields) continue;
        const raw = p.slice(fields - 1).join(',');
        if (/\{[^{}]*\\p[1-9]/.test(raw)) continue;          // векторный рисунок, а не слова
        const body = raw.replace(/\{[^{}]*\}/g, '').replace(/\\N/g, '\n').replace(/\\[nh]/g, ' ').trim().slice(0, 1000);
        const a = cueSec(String(p[from]).trim()), b = cueSec(String(p[to]).trim());
        if (body && b > a) out.push({ a, b, text: body });
      }
      return cueSorted(out);
    }
    const cueFile = (name, buf) => (/\.(ass|ssa)$/i.test(name) ? cueParseAss : cueParse)(cueDecode(buf));
    async function cueFetch(u) {
      const r = await W.fetch(u, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const buf = await r.arrayBuffer();
      if (buf.byteLength > CUE_LIMIT) throw new Error('файл субтитров слишком большой');
      return cueParse(cueDecode(buf));
    }

    // ----- дорожка -----
    // onAdd: пришли новые реплики; onFail: кусок не загрузился (один раз на дорожку)
    function cueTrack(s, onFail, onAdd) {
      return { s, shift: subShiftOf(s), cues: [], keys: new Set(), segs: null, got: new Set(), busy: false, failed: false, onFail, onAdd };
    }
    function cueAdd(tr, list) {
      for (const c of list) {
        const key = c.a + ' ' + c.b + ' ' + c.text;
        if (!tr.keys.has(key)) { tr.keys.add(key); tr.cues.push(c); }
      }
      cueSorted(tr.cues);
      if (tr.onAdd) tr.onAdd();
      cueTick();
    }
    async function cueLoad(tr) {
      const s = tr.s;
      if (s.cues) return cueAdd(tr, s.cues);          // свой файл уже разобран
      if (s.segments) {
        const l = await s.segments();
        if (!l.segs) return cueAdd(tr, cueParse(l.text));
        tr.segs = l.segs;
        return cueMore(tr);
      }
      cueAdd(tr, await cueFetch(absUrl(s.url)));
    }
    // субтитры HLS идут кусками: берём только те, что вокруг нужного места, по пять, ближайшие первыми; дальше по мере просмотра
    async function cueMore(tr) {
      if (!tr.segs || tr.busy) return;
      const now = S.video.currentTime - tr.shift, lo = now - 15, hi = now + 70;
      const need = tr.segs.filter((g) => !tr.got.has(g) && g.b > lo && g.a < hi).sort((x, y) => Math.abs(x.a - now) - Math.abs(y.a - now)).slice(0, 5);
      if (!need.length) return;
      tr.busy = true;
      await Promise.all(need.map(async (g) => {
        tr.got.add(g);
        try { cueAdd(tr, await cueFetch(g.u)); } catch (e) {
          warn('субтитры: кусок не загрузился', e && e.message);
          if (!tr.failed && tr.onFail) tr.onFail(e);
          tr.failed = true;
        }
      }));
      tr.busy = false;
      await cueMore(tr);
    }

    // текст реплики без HTML: переносы строк, курсив и жирный; всё остальное выбрасывается. Строка = свой блок
    const CUE_ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', lrm: '', rlm: '' };
    function cueText(into, text) {
      const style = { i: false, b: false };
      let line = null;
      const newLine = () => { line = el('span'); const row = el('div'); row.appendChild(line); into.appendChild(row); };
      newLine();
      for (const part of text.replace(/\{\\[^{}]*\}/g, '').split(/(<[^<>]*>)/)) {
        if (!part) continue;
        if (part[0] === '<' && part.endsWith('>')) {
          const m = /^<\s*(\/?)\s*([ib])(?=[\s>.])/i.exec(part);
          if (m) style[m[2].toLowerCase()] = !m[1];
          continue;
        }
        const plain = part.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (m, c) => {
          if (c[0] !== '#') return CUE_ENT[c.toLowerCase()] !== undefined ? CUE_ENT[c.toLowerCase()] : m;
          const n = c[1] === 'x' || c[1] === 'X' ? parseInt(c.slice(2), 16) : +c.slice(1);
          return n > 0 && n <= 0x10ffff ? String.fromCodePoint(n) : m;
        });
        plain.split('\n').forEach((s, i) => {
          if (i) newLine();
          if (!s) return;
          let node = D.createTextNode(s);
          for (const tag of ['b', 'i']) if (style[tag]) { const x = el(tag); x.appendChild(node); node = x; }
          line.appendChild(node);
        });
      }
    }

    // ----- слои и такт -----
    const CUES = { boxes: new Set(), t: 0 };
    // rows: [{ cls, tr }]; tr может быть null (пустой ряд)
    function cueBox(cls, rows) {
      const node = el('div', { class: 'up-subs ' + cls });
      const list = rows.map((r) => { const n = el('div', { class: r.cls }); node.appendChild(n); return { n, tr: r.tr, shown: '' }; });
      const box = {
        rows: list,
        draw() {
          if (node.hidden) return;
          for (const r of list) {
            if (!r.tr) continue;
            cueMore(r.tr);
            const t = S.video.currentTime - r.tr.shift;
            const text = r.tr.cues.filter((c) => c.a <= t && c.b > t).map((c) => c.text).join('\n');
            if (text === r.shown) continue;
            r.shown = text;
            r.n.textContent = '';
            if (text) cueText(r.n, text);
          }
        },
        show(on) { node.hidden = !on; cueRun(); },
        remove() { node.remove(); CUES.boxes.delete(box); cueRun(); },
      };
      S.art.template.$player.appendChild(node);
      CUES.boxes.add(box);
      cueRun();
      return box;
    }
    function cueTick() { for (const b of CUES.boxes) b.draw(); }
    function cueRun() {
      const go = CUES.boxes.size > 0 && !S.video.paused;
      if (go && !CUES.t) CUES.t = setInterval(cueTick, CUE_TICK);
      else if (!go && CUES.t) { clearInterval(CUES.t); CUES.t = 0; }
      cueTick();
    }
    function bindCues(v) { for (const ev of ['play', 'playing', 'pause', 'seeked', 'ended']) v.addEventListener(ev, cueRun); }
    const cueShowing = () => [...CUES.boxes].some((b) => b.rows.some((r) => r.shown));
    // пока открыты настройки, на кадре образец: вид виден сразу. rows: [[класс ряда, текст]]; hide() говорит, когда он не нужен
    function cueSample(view, cls, rows, hide = () => false) {
      const box = el('div', { class: 'up-subs ' + cls });
      for (const [c, text] of rows) { const n = el('div', { class: c }); cueText(n, text); box.appendChild(n); }
      S.art.template.$player.appendChild(box);   // во всю ширину кадра: размер букв считается от неё
      const check = () => { box.hidden = hide(); };
      check();
      const done = setInterval(() => {
        if (!view.closest('.up-open') || !box.isConnected) { clearInterval(done); box.remove(); } else check();
      }, 150);
    }

    // «+» = позже. В GM ключи subShift и audioShift: { «фильм дорожка»: секунды }, нули не храним, не больше 60 последних
    const SHIFT_KEEP = 60, SHIFT_GAP = 400;
    const SUB_SHIFT = { key: 'subShift', step: 0.1, max: 60 }, AUDIO_SHIFT = { key: 'audioShift', step: 0.05, max: 1 };
    const shiftAll = (o) => ({ ...store.get(o.key, {}) });
    // последние SHIFT_KEEP записей; value пустой: запись убрана
    function keepLast(map, id, value) {
      const all = { ...map };
      delete all[id];
      if (value) all[id] = value;
      const ids = Object.keys(all);
      for (const k of ids.slice(0, Math.max(0, ids.length - SHIFT_KEEP))) delete all[k];
      return all;
    }
    const shiftId = (name) => (S.media.film || S.media.id) + ' ' + name;
    const shiftGet = (o, name) => (S.media ? +shiftAll(o)[shiftId(name)] || 0 : 0);
    function shiftSet(o, name, value) {
      const v = +(Math.max(-o.max, Math.min(o.max, Math.round(value / o.step) * o.step))).toFixed(2);
      store.set(o.key, keepLast(shiftAll(o), shiftId(name), v));
      return v;
    }
    const shiftText = (v) => (v ? (v > 0 ? 'позже' : 'раньше') + ' на ' + String(Math.abs(v)).replace('.', ',') + ' с' : 'без сдвига');

    // ----- субтитры -----
    // номер «#13» в названии от серии к серии меняется: в ключе его нет
    const subName = (s) => String(s.label || s.id).replace(/\s*#\d+/, '');
    const subShiftOf = (s) => shiftGet(SUB_SHIFT, subName(s));
    const curSub = () => subList().find((s) => s.id === S.subId) || null;
    function setSubShift(value) {
      const s = curSub();
      if (!s) return 0;
      const v = shiftSet(SUB_SHIFT, subName(s), value);
      for (const b of CUES.boxes) for (const r of b.rows) if (r.tr) r.tr.shift = subShiftOf(r.tr.s);
      cueTick();
      return v;
    }
    // клавиши G (раньше) и H (позже)
    function stepSubShift(dir) {
      const s = curSub();
      S.art.notice.show = s ? 'Субтитры: ' + shiftText(setSubShift(subShiftOf(s) + dir * SUB_SHIFT.step)) : 'Субтитры выключены';
    }

    // ----- звук -----
    // движок умеет двигать звук не всегда: нет метода, нет и строки в меню
    const canShiftAudio = () => !!(S.engine && S.engine.setAudioShift);
    function audioName(id) {
      const a = audioItems().find((x) => x.id === id || x.label === id);
      return String(a ? a.label : id || '').replace(/^\d+\.\s+/, '');
    }
    const audioShiftOf = (id) => shiftGet(AUDIO_SHIFT, audioName(id));
    let shiftTimer = 0;
    // now: сразу (смена дорожки: сдвиг должен встать раньше неё), иначе когда перестали щёлкать: каждый сдвиг грузит звук заново
    function sendAudioShift(v, now) {
      clearTimeout(shiftTimer);
      const go = () => { if (canShiftAudio()) S.engine.setAudioShift(v); };
      if (now) go(); else shiftTimer = setTimeout(go, SHIFT_GAP);
    }
    function setAudioShift(value) {
      const v = shiftSet(AUDIO_SHIFT, audioName(S.currentAudio), value);
      sendAudioShift(v);
      return v;
    }
    function audioShiftView(menu) {
      const view = el('div', { class: 'up-view' });
      const row = setStep('Звук', { value: audioShiftOf(S.currentAudio), step: AUDIO_SHIFT.step, text: shiftText, change: setAudioShift });
      row.appendChild(el('small', null, 'Голос раньше губ: «+». Голос отстаёт: «−»'));
      view.appendChild(row);
      menu.appendChild(view);
    }

    // S.soundView: '' = колонки, 'orig' = настройки «Как в оригинале» (core/original.js), 'langs' = остальные языки,
    // 'sub' = вид и сдвиг субтитров (core/subtitles.js), 'ashift' = сдвиг звука (core/shifts.js), 'voice' = дорожка оригинала (core/voice.js)
    const SUB_MAIN = ['ru', 'en'];     // на виду; остальные прячем, когда их больше трёх
    const langName = (() => {
      let names = null;
      return (code) => {
        try { const n = (names ||= new W.Intl.DisplayNames('ru', { type: 'language' })).of(code); return n && n !== code ? n[0].toUpperCase() + n.slice(1) : ''; } catch (e) { return ''; }
      };
    })();
    // «05. Многоголосый. Rezka (RUS)» → «Многоголосый. Rezka», язык справа, если он не русский
    function audioName(text) {
      const m = /^\d+\.\s+(.+?)\s*\(([A-Z]{3})\)\s*(.*)$/.exec(text);
      return { label: m ? (m[1] + ' ' + m[3]).trim() : text, extra: m && m[2] !== 'RUS' ? langName(m[2].toLowerCase()).toLowerCase() : '' };
    }
    function audioRows() {
      return audioItems().map((a) => ({ id: a.id, tip: a.label, ...audioName(a.label), cur: a.id === S.currentAudio }));
    }
    // «RUS #13 Forced» → «Русский», второй такой же «Русский 2»; подпись другого вида остаётся как есть
    function subRows() {
      const count = {};
      return subList().map((s) => {
        const m = /^([A-Z]{3}) #\d+\s*(.*)$/.exec(s.label), name = m && langName(m[1].toLowerCase());
        let label = s.label;
        if (name) {
          label = omForced(s) ? name + ', только надписи' : [name, m[2]].filter(Boolean).join(' ');
          count[label] = (count[label] || 0) + 1;
          if (count[label] > 1) label += ' ' + count[label];
        }
        return { id: s.id, tip: s.label, label, lang: omLang(s), cur: s.id === S.subId };
      });
    }

    function soundMenu(menu, redraw) {
      const view = (label, to, cls) => {
        const row = menuRow(label, false, () => { S.soundView = to; redraw(); });
        row.classList.add('up-nav', cls);
        return row;
      };
      const rows = (items, pick) => items.map((it) => {
        const row = menuRow(it.label, it.cur, () => { closeMenus(); pick(it.id); });
        if (it.tip) row.title = it.tip;
        if (it.extra) row.append(el('span', { class: 'up-extra' }, it.extra));
        return row;
      });
      const head = (title) => el('div', { class: 'up-h' }, title);
      const back = (title) => menu.append(view('Озвучка и субтитры', '', 'up-back'), head(title));
      // строка со своим видом; справа значение, если оно не нулевое
      const more = (label, to, value) => {
        const row = view(label, to, 'up-fwd');
        if (value) row.append(el('span', { class: 'up-extra' }, shiftText(value)));
        return row;
      };
      if (S.soundView === 'orig') { back('Как в оригинале'); omSettings(menu); return; }
      if (S.soundView === 'sub') { back('Вид и сдвиг субтитров'); subSettings(menu); return; }
      if (S.soundView === 'ashift') { back('Сдвиг звука'); audioShiftView(menu); return; }
      if (S.soundView === 'voice') { back('Дорожка оригинала'); voiceList(menu); return; }

      const subs = subRows();
      const other = subs.filter((s) => s.lang && !SUB_MAIN.includes(s.lang)), hide = other.length > 3;
      if (S.soundView === 'langs') {
        const grid = el('div', { class: 'up-langs' });
        grid.append(...rows(other.sort((a, b) => a.label.localeCompare(b.label, 'ru')), setSubtitle));
        back('Другие языки');
        menu.appendChild(grid);
        return;
      }
      if (omEnabled()) {
        const row = view('Как в оригинале', 'orig', 'up-fwd');
        row.classList.add('up-nav-orig');
        row.insertAdjacentHTML('afterbegin', rkIcon('orig', 1.75, '1.6em'));
        menu.appendChild(row);
      }
      const cols = el('div', { class: 'up-cols' });
      const column = (title, list) => {
        if (!list.length) return;
        const col = el('div');
        col.append(head(title), ...list);
        cols.appendChild(col);
      };
      const voices = rows(audioRows(), setAudio);
      if (canShiftAudio()) voices.push(more('Сдвиг звука', 'ashift', audioShiftOf(S.currentAudio)));
      column('Озвучка', voices);
      const near = subs.filter((s) => !hide || s.cur || !other.includes(s)).sort((a, b) => (a.lang === 'ru' ? 0 : 1) - (b.lang === 'ru' ? 0 : 1));
      const list = rows([{ id: null, label: 'Выключены', cur: !S.subId }, ...near], setSubtitle);
      if (hide) list.push(view('Другие языки', 'langs', 'up-fwd'));
      const open = menuRow('Открыть файл…', false, () => { closeMenus(); pickSubFile(); });
      open.title = '.srt, .vtt или .ass. Файл можно и просто бросить на плеер';
      list.push(open, more('Вид и сдвиг субтитров', 'sub', curSub() ? subShiftOf(curSub()) : 0));
      column('Субтитры', list);
      menu.appendChild(cols);
      voiceBlock(menu, view);
    }

    // ---------- фон обложки: бархатный рельеф ----------
    // Один раз рисуем бесшовную плитку 256x256 device px на canvas (карта высот, свет сверху-слева, нормировка по std), кладём как
    // data-URI в CSS-переменную. Без анимации, без внешних файлов. Рисунки: velvet (замша: мелкое зерно), linen (рогожка:
    // полотняное плетение, по умолчанию), diamond (стёганые ромбы с зерном); фигурные (SHAPES): cube, waves, dunes, facets, leather, braid. Выбор рисунка: GM-ключ `coverPat`, тема: `coverTheme` (auto/dark/light).
    const COVER_PATS = ['cube', 'velvet', 'linen', 'diamond', 'waves', 'dunes', 'facets', 'leather', 'braid'];
    // base: цвет плитки; lit и shade: куда уводят цвет свет и тень. На тёмной золотой блик, на светлой золотая тень;
    // amp: размах замши, льна и ромбов в уровнях яркости (1 std); k: во столько раз сильнее размах фигурных
    const COVER_PAL = {
      dark: { base: [20, 18, 15], lit: [2.7, 2, 0.85], shade: [1, 0.92, 0.8], amp: 4.3, k: 1.6 },
      light: { base: [243, 237, 225], lit: [0.4, 0.6, 1.1], shade: [0.75, 1.35, 2.9], amp: 5, k: 1.7 },
      // лён в светлой теме: серая шерсть с мелкими золотыми вкраплениями
      wool: { base: [164, 162, 158], lit: [1, 1, 1], shade: [1, 1, 1], amp: 13, gold: [212, 160, 72] },
    };
    const coverPal = (theme, pat) => COVER_PAL[theme === 'light' && pat === 'linen' ? 'wool' : theme];
    // сторона плитки; у шерсти больше: по золоту повтор заметнее
    const coverN = (theme, pat) => (SHAPES[pat] ? SHAPES[pat].N : coverPal(theme, pat).gold ? 512 : 256);
    // поле высот (среднее 0, std 1) в картинку плитки; thread: где лежит золотая нить (0..1)
    function coverPaint(z, N, pal, amp, thread) {
      const { base, lit, shade, gold } = pal, c = D.createElement('canvas');
      c.width = c.height = N;
      const g = c.getContext('2d'), im = g.createImageData(N, N), d = im.data;
      for (let i = 0; i < N * N; i++) {
        const v = Math.max(-2.6, Math.min(2.6, z[i])) * amp, tint = v > 0 ? lit : shade, g = thread ? thread[i] : 0;
        for (let k = 0; k < 3; k++) d[i * 4 + k] = (g ? base[k] + (gold[k] - base[k]) * g : base[k]) + v * tint[k];
        d[i * 4 + 3] = 255;
      }
      g.putImageData(im, 0, 0);
      return c.toDataURL('image/png');
    }
    // ---------- фигурные рисунки: крупная форма, общий свет и нормировка ----------
    // Высота h (и тон t: свой оттенок у чешуи, полоски, грани) считаются один раз на рисунок, обе темы берут одну форму и отличаются только
    // палитрой и размахом. Старые три рисунка идут своим путём ниже и не меняются. N: сторона плитки (device px), формы кратны N.
    const SHAPES = {
      // k: свет по склону, a: затенение по высоте, c: свой тон, g: зерно; dark/light: уровни яркости на 1 std;
      // dpr: крупную гладкую форму на Retina не уменьшаем вдвое, иначе повтор плитки бросается в глаза
      cube: { N: 512, dpr: 1.6, k: 0.75, a: 0.5, c: 0.55, g: 0.1, dark: 2.6, light: 2.7 },
      waves: { N: 256, k: 0.55, a: 0.45, c: 0.75, g: 0.22, dark: 3.1, light: 3.8 },
      dunes: { N: 512, dpr: 0.8, k: 1, a: 0.35, c: 0, g: 0.22, dark: 3.4, light: 3.1 },
      facets: { N: 512, dpr: 1.25, k: 0, a: 0, c: 1, g: 0.12, dark: 2.4, light: 2.8 },
      leather: { N: 384, k: 0.9, a: 0.6, c: 0, g: 0.2, dark: 3.3, light: 2.9 },
      braid: { N: 256, k: 0.7, a: 0.55, c: 0.45, g: 0.25, dark: 3.3, light: 3.6 },
    };
    const shapeCache = {};
    const cvSmooth = (t) => { t = t < 0 ? 0 : t > 1 ? 1 : t; return t * t * (3 - 2 * t); };
    const cvWrap = (i, n) => ((i % n) + n) % n;
    function shapeRnd(pat) {
      let seed = 0x2545f491;
      for (let i = 0; i < pat.length; i++) seed = Math.imul(seed ^ pat.charCodeAt(i), 0x01000193);
      return () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
    }
    // периодический value-noise: n x n узлов на всю плитку, значения 0..1
    function shapeNoise(rnd, N, n) {
      const a = new Float32Array(n * n), out = new Float32Array(N * N), i0 = new Int32Array(N), i1 = new Int32Array(N), w = new Float32Array(N);
      for (let i = 0; i < a.length; i++) a[i] = rnd();
      for (let x = 0; x < N; x++) { const f = x / N * n, c = Math.floor(f); i0[x] = c % n; i1[x] = (c + 1) % n; w[x] = cvSmooth(f - c); }
      for (let y = 0; y < N; y++) {
        const r0 = i0[y] * n, r1 = i1[y] * n, ty = w[y];
        for (let x = 0; x < N; x++) {
          const tx = w[x], p = a[r0 + i0[x]], q = a[r1 + i0[x]];
          const top = p + (a[r0 + i1[x]] - p) * tx, bot = q + (a[r1 + i1[x]] - q) * tx;
          out[y * N + x] = top + (bot - top) * ty;
        }
      }
      return out;
    }
    const SHAPE_DRAW = {
      // куб: квадраты в квадратах, уступами вглубь; у каждой клетки своя глубина и свой оттенок
      cube(h, t, N, rnd) {
        const C = 128, n = N / C, STEPS = 5, tone = [], deep = [];
        for (let i = 0; i < n * n; i++) { tone.push(rnd() - 0.5); deep.push(rnd() < 0.5 ? 1 : -1); }
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const o = y * N + x, i = Math.floor(y / C) * n + Math.floor(x / C);
          const d = (1 - Math.max(Math.abs((x % C) + 0.5 - C / 2), Math.abs((y % C) + 0.5 - C / 2)) / (C / 2)) * STEPS, s = Math.floor(d), f = (d - s) * C / 2 / STEPS;
          h[o] = deep[i] * 5 * (s + cvSmooth(f / 2.5));   // край уступа шириной 2,5 точки
          t[o] = tone[i] * 1.2 + deep[i] * (s / STEPS - 0.5);
        }
      },
      // веера сэйгайха: круги диаметром 128, ряды через 32, нижний ряд ложится поверх верхнего
      waves(h, t, N, rnd) {
        const W = 128, R = 64, S = 32, rows = N / S, cols = N / W;
        const tone = new Float32Array(rows * cols);
        for (let i = 0; i < tone.length; i++) tone[i] = rnd() - 0.5;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          for (let j = Math.floor((y + R) / S); j >= Math.ceil((y - R) / S); j--) {
            const odd = cvWrap(j, 2), i = Math.round((x - odd * R) / W), dx = x - (i * W + odd * R), dy = y - j * S, d = Math.hypot(dx, dy) / R;
            if (d > 1) continue;
            const o = y * N + x, ring = 0.5 + 0.5 * Math.cos(d * Math.PI * 2 * 3.5);   // валики-кольца
            h[o] = 5 * Math.pow(ring, 0.7) * cvSmooth((1 - d) * 9) + 3 * (1 - d * d);
            t[o] = tone[cvWrap(j, rows) * cols + cvWrap(i, cols)] * 0.6 + (ring - 0.5) * 1.1 - 1.4 * cvSmooth((d - 0.86) / 0.14);
            break;
          }
        }
      },
      // дюны: несимметричные гребни, изогнутые крупным шумом; наветренный склон длинный, подветренный крутой
      dunes(h, t, N, rnd) {
        const a = shapeNoise(rnd, N, 3), b = shapeNoise(rnd, N, 6), c = shapeNoise(rnd, N, 5);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const o = y * N + x, p = 6 * y / N + 1 * x / N + 0.85 * a[o] + 0.35 * b[o], f = p - Math.floor(p), L = 0.76;
          const ridge = f < L ? Math.pow(f / L, 1.7) : 1 - cvSmooth((f - L) / (1 - L));
          h[o] = ridge * (21 + 13 * c[o]);
        }
      },
      // гранёный камень: треугольники по сбитой сетке, у каждого своя плоскость и своя освещённость
      facets(h, t, N, rnd) {
        const G = 7, C = N / G, vx = [], vy = [], vz = [];
        for (let i = 0; i < G * G; i++) { vx.push((rnd() - 0.5) * 0.4 * C); vy.push((rnd() - 0.5) * 0.4 * C); vz.push(rnd() * 0.6 * C); }
        const V = (i, j) => { const k = cvWrap(j, G) * G + cvWrap(i, G); return [i * C + vx[k], j * C + vy[k], vz[k]]; };
        const tri = (A, B, D2) => {
          const ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], wx = D2[0] - A[0], wy = D2[1] - A[1], wz = D2[2] - A[2];
          let nx = uy * wz - uz * wy, ny = uz * wx - ux * wz, nz = ux * wy - uy * wx;
          const l = Math.hypot(nx, ny, nz) * (nz < 0 ? -1 : 1); nx /= l; ny /= l; nz /= l;
          const shade = Math.tanh(-(nx + ny) * 1.1) + (rnd() - 0.5) * 0.25, det = ux * wy - uy * wx;
          const x0 = Math.floor(Math.min(A[0], B[0], D2[0])), x1 = Math.ceil(Math.max(A[0], B[0], D2[0]));
          const y0 = Math.floor(Math.min(A[1], B[1], D2[1])), y1 = Math.ceil(Math.max(A[1], B[1], D2[1]));
          const gx = (rnd() - 0.5) * 0.35, gy = (rnd() - 0.5) * 0.35;
          for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
            const px = x + 0.5 - A[0], py = y + 0.5 - A[1], s = (px * wy - py * wx) / det, q = (ux * py - uy * px) / det;
            if (s < -1e-6 || q < -1e-6 || s + q > 1 + 1e-6) continue;
            // расстояние до ближайшего ребра в px: тонкий скол по краю грани
            const e = Math.min(s * Math.abs(det) / Math.hypot(wx, wy), q * Math.abs(det) / Math.hypot(ux, uy), (1 - s - q) * Math.abs(det) / Math.hypot(wx - ux, wy - uy));
            const o = cvWrap(y, N) * N + cvWrap(x, N);
            t[o] = shade + gx * (px / C) + gy * (py / C) + 0.16 * (1 - cvSmooth(e / 2.2));
          }
        };
        for (let j = 0; j < G; j++) for (let i = 0; i < G; i++) {
          const a = V(i, j), b = V(i + 1, j), c = V(i + 1, j + 1), d = V(i, j + 1);
          // режем по короткой диагонали: без длинных узких «осколков»
          if (Math.hypot(c[0] - a[0], c[1] - a[1]) < Math.hypot(d[0] - b[0], d[1] - b[1])) { tri(a, b, c); tri(a, c, d); } else { tri(a, b, d); tri(b, c, d); }
        }
        // мягкий потолок: ни одна грань не выбивается из соседних настолько, чтобы по ней читался повтор плитки
        cvUnit(t);
        for (let i = 0; i < t.length; i++) t[i] = Math.tanh(t[i] / 1.3);
      },
      // кожа: бугорки-многоугольники с бороздами (F2−F1 по сбитой сетке, чуть искривлённой шумом) и мягкие крупные складки
      leather(h, t, N, rnd) {
        const G = 15, C = N / G, px = new Float32Array(G * G), py = new Float32Array(G * G);
        for (let i = 0; i < G * G; i++) { px[i] = 0.1 + 0.8 * rnd(); py[i] = 0.1 + 0.8 * rnd(); }
        const a = shapeNoise(rnd, N, 32), b = shapeNoise(rnd, N, 32), big = shapeNoise(rnd, N, 4);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const o = y * N + x, u = (x + (a[o] - 0.5) * 9) / C, v = (y + (b[o] - 0.5) * 9) / C, ci = Math.floor(u), cj = Math.floor(v);
          let f1 = 9, f2 = 9;
          for (let j = cj - 1; j <= cj + 1; j++) for (let i = ci - 1; i <= ci + 1; i++) {
            const k = cvWrap(j, G) * G + cvWrap(i, G), dx = i + px[k] - u, dy = j + py[k] - v, d = dx * dx + dy * dy;
            if (d < f1) { f2 = f1; f1 = d; } else if (d < f2) f2 = d;
          }
          h[o] = 4.6 * Math.pow(cvSmooth((Math.sqrt(f2) - Math.sqrt(f1)) / 0.55), 0.6) + 4 * big[o];
        }
      },
      // плетёнка: квадраты 64 px, в каждом две ремня то вдоль, то поперёк, ныряющие под соседей
      braid(h, t, N, rnd) {
        const C = 64, n = N / C, W = C / 2, tone = new Float32Array(n * n * 2), fib = shapeNoise(rnd, N, 128);
        for (let i = 0; i < tone.length; i++) tone[i] = rnd() - 0.5;
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const i = Math.floor(x / C), j = Math.floor(y / C), flat = (i + j) & 1;
          const along = flat ? x % C : y % C, across = flat ? y % C : x % C, s = Math.floor(across / W), o = y * N + x;
          const cr = ((across % W) + 0.5) / W * 2 - 1, al = (along + 0.5) / C * 2 - 1;
          const round = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(cr), 3)), 0.6), dip = Math.pow(Math.max(0, 1 - Math.pow(Math.abs(al), 4)), 0.5);
          h[o] = 7 * round * (0.35 + 0.65 * dip);
          // волокно вдоль ремня: шум, растянутый по длине
          const f = fib[(flat ? (across * 3) % N : y >> 3) * N + (flat ? x >> 3 : (across * 3) % N)];
          t[o] = tone[(j * n + i) * 2 + s] + (f - 0.5) * 0.9;
        }
      },
    };
    // нормированное (среднее 0, std 1) поле; пустое остаётся нулями
    function cvUnit(a) {
      let m = 0, q = 0;
      for (let i = 0; i < a.length; i++) { m += a[i]; q += a[i] * a[i]; }
      m /= a.length; const sd = Math.sqrt(Math.max(0, q / a.length - m * m));
      for (let i = 0; i < a.length; i++) a[i] = sd > 1e-6 ? (a[i] - m) / sd : 0;
      return a;
    }
    function shapeField(pat) {
      if (shapeCache[pat]) return shapeCache[pat];
      const P = SHAPES[pat], N = P.N, rnd = shapeRnd(pat), h = new Float32Array(N * N), t = new Float32Array(N * N), e = new Float32Array(N * N);
      SHAPE_DRAW[pat](h, t, N, rnd);
      for (let y = 0; y < N; y++) {   // свет сверху-слева по склону
        const r = y * N, up = ((y + N - 1) % N) * N, dn = ((y + 1) % N) * N;
        for (let x = 0; x < N; x++) e[r + x] = h[r + (x + 1) % N] - h[r + (x + N - 1) % N] + h[dn + x] - h[up + x];
      }
      cvUnit(e); cvUnit(h); cvUnit(t);
      const nz = shapeNoise(rnd, N, N / 2), v = new Float32Array(N * N);
      for (let i = 0; i < N * N; i++) v[i] = P.k * e[i] + P.a * h[i] + P.c * t[i] + P.g * ((nz[i] - 0.5) * 3 + (rnd() - 0.5) * 1.8);
      return (shapeCache[pat] = cvUnit(v));
    }
    const tileCache = {};
    function coverTile(theme, pat) {
      const key = theme + ':' + pat;
      if (tileCache[key]) return tileCache[key];
      const pal = coverPal(theme, pat), N = coverN(theme, pat);
      if (SHAPES[pat]) return (tileCache[key] = coverPaint(shapeField(pat), N, pal, SHAPES[pat][theme] * pal.k));
      let seed = 0x9e3779b1 ^ (pat.length * 7919) ^ (theme === 'light' ? 0x5bd1e995 : 0);
      const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
      // периодический value-noise: решётка n x n с обёрткой, сглаженная интерполяция
      const lat = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rnd(); return a; };
      const vn = (a, n, x, y) => {
        const fx = x / N * n, fy = y / N * n, x0 = Math.floor(fx), y0 = Math.floor(fy);
        let tx = fx - x0, ty = fy - y0; tx = tx * tx * (3 - 2 * tx); ty = ty * ty * (3 - 2 * ty);
        const xa = x0 % n, xb = (x0 + 1) % n, ya = y0 % n, yb = (y0 + 1) % n;
        return (a[ya * n + xa] * (1 - tx) + a[ya * n + xb] * tx) * (1 - ty) + (a[yb * n + xa] * (1 - tx) + a[yb * n + xb] * tx) * ty;
      };
      const fine = [2, 4, 8, 16].map((s) => lat(N / s)), fw = [0.9, 0.6, 0.22, 0.08];
      const grain = new Float32Array(N * N);
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        let v = 0;
        for (let k = 0; k < 4; k++) v += fw[k] * vn(fine[k], (N / 2) >> k, x, y);
        grain[y * N + x] = v + 0.25 * rnd();
      }
      let H = grain, thread = null;   // карта высот; золотая нить
      if (pat === 'linen') {
        const P = 4, th = new Float32Array(2 * (N / P)).map(() => 0.85 + 0.3 * rnd());
        H = new Float32Array(N * N);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const i = Math.floor(x / P), j = Math.floor(y / P), top = (i + j) & 1;   // какая нить сверху
          const warp = Math.cos((x % P + 0.5) / P * Math.PI * 2 - Math.PI) * 0.5 + 0.5, weft = Math.cos((y % P + 0.5) / P * Math.PI * 2 - Math.PI) * 0.5 + 0.5;
          const hv = top ? 0.65 * warp * th[i] + 0.35 * weft * th[N / P + j] * 0.6 : 0.65 * weft * th[N / P + j] + 0.35 * warp * th[i] * 0.6;
          H[y * N + x] = hv * 2.2 + 0.35 * grain[y * N + x];
        }
        if (pal.gold) {   // стежок: отрезок одной нити, виден там, где она сверху
          const M = N / P, on = new Float32Array(M * M);
          thread = new Float32Array(N * N);
          for (let s = 0; s < M * 7; s++) {
            const down = rnd() < 0.5, a = Math.floor(rnd() * M), b = Math.floor(rnd() * M), len = 2 + Math.floor(rnd() * 5), g = 0.2 + 0.65 * rnd() * rnd();
            for (let n = 0; n < len; n++) { const i = down ? a : (b + n) % M, j = down ? (b + n) % M : a; if (((i + j) & 1) === +down) on[j * M + i] = g; }
          }
          for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) thread[y * N + x] = on[Math.floor(y / P) * M + Math.floor(x / P)];
        }
      } else if (pat === 'diamond') {
        const S = 64;
        H = new Float32Array(N * N);
        for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
          const u = (x + y) / S, v = (x - y) / S;
          const fu = u - Math.floor(u) - 0.5, fv = v - Math.floor(v) - 0.5;
          const d = Math.max(Math.abs(fu), Math.abs(fv)) * 2;   // 0 в центре ромба, 1 на шве
          H[y * N + x] = 14 * Math.pow(1 - d * d * d, 0.8) + 1.1 * grain[y * N + x];
        }
      }
      // свет сверху-слева: z = -(Hx*Lx + Hy*Ly), нормировка на std
      const L = pat === 'diamond' ? [-0.24, -0.97] : [-0.7071, -0.7071], z = new Float32Array(N * N);
      let m = 0, q = 0;
      for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
        const hx = H[y * N + (x + 1) % N] - H[y * N + (x + N - 1) % N], hy = H[((y + 1) % N) * N + x] - H[((y + N - 1) % N) * N + x];
        const e = -(hx * L[0] + hy * L[1]); z[y * N + x] = e; m += e; q += e * e;
      }
      m /= N * N; const sd = Math.sqrt(Math.max(1e-9, q / (N * N) - m * m));
      // добавка мелкого зерна поверх формы, чтобы бархат был и у linen/diamond
      let gm = 0, gq = 0;
      for (let i = 0; i < grain.length; i++) { gm += grain[i]; gq += grain[i] * grain[i]; }
      gm /= grain.length; const gs = Math.sqrt(Math.max(1e-9, gq / grain.length - gm * gm));
      const gk = pat === 'velvet' ? 0 : pat === 'linen' ? 0.3 : 0.7, ak = pat === 'diamond' ? 0.8 : 1;
      for (let i = 0; i < N * N; i++) z[i] = ((z[i] - m) / sd + gk * (grain[i] - gm) / gs) * ak;
      return (tileCache[key] = coverPaint(z, N, pal, pal.amp, thread));
    }
    const COVER_PAT = 'linen';   // рисунок по умолчанию
    const coverPat = () => { const v = store.get('coverPat', COVER_PAT); return COVER_PATS.indexOf(v) >= 0 ? v : COVER_PAT; };
    const coverThemePref = () => { const v = store.get('coverTheme', 'auto'); return v === 'dark' || v === 'light' ? v : 'auto'; };
    // «авто»: тема САЙТА (её ставят наши скрипты kinopub-light-theme и krasview-theme, система при этом может быть другой), иначе система
    const coverThemeNow = () => {
      const t = coverThemePref();
      if (t !== 'auto') return t;
      try { const st = S.adapter && S.adapter.siteTheme && S.adapter.siteTheme(); if (st) return st; } catch (e) { /* ignore *∕ }
      try { return W.matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark'; } catch (e) { return 'dark'; }
    };
    // применить тему и рисунок к хосту; в режиме «размытый постер» палитра тёмная и плитка не нужна
    function applyCoverTheme() {
      const h = S.host;
      if (!h) return;
      const th = coverThemeNow(), blur = S.coverMode === 'blur' || h.classList.contains('up-cv-last');   // под картинкой узора нет, палитра тёмная
      const key = th + ':' + blur + ':' + coverPat();
      if (h.__cvKey === key) return;   // ничего не изменилось (вызывается из наблюдателя за атрибутами html)
      h.__cvKey = key;
      h.classList.toggle('up-cv-light', th === 'light' && !blur);
      if (blur) { h.style.removeProperty('--cv-tile'); h.style.removeProperty('--cv-base'); return; }
      try {
        const dpr = Math.max(1, Math.min(3, W.devicePixelRatio || 1));
        const pat = coverPat();
        h.style.setProperty('--cv-base', 'rgb(' + coverPal(th, pat).base + ')');
        h.style.setProperty('--cv-tile', 'url("' + coverTile(th, pat) + '")');
        h.style.setProperty('--cv-tile-px', coverN(th, pat) / (SHAPES[pat] ? Math.min(dpr, SHAPES[pat].dpr || dpr) : dpr) + 'px');
      } catch (e) { warn('cover tile', e); h.style.removeProperty('--cv-tile'); }
    }
    function setCoverTheme(v) {
      v = v === 'dark' || v === 'light' ? v : 'auto';
      store.set('coverTheme', v);
      applyCoverTheme();
      if (S.art && !S.destroyed) S.art.notice.show = 'Тема обложки: ' + (v === 'auto' ? 'авто (' + (coverThemeNow() === 'light' ? 'светлая' : 'тёмная') + ')' : v === 'light' ? 'светлая' : 'тёмная');
      return v;
    }
    function setCoverPat(v) {
      store.set('coverPat', COVER_PATS.indexOf(v) >= 0 ? v : COVER_PAT);
      applyCoverTheme();
      return coverPat();
    }

    // ---------- стартовая обложка ----------
    function buildCover(art) {
      const $p = art.template.$player;
      const cv = el('div', { class: 'up-cover' });
      const bg = el('div', { class: 'up-cv-bg' });
      const btn = el('button', { type: 'button', class: 'up-cv-play', 'aria-label': 'Играть' }, rkIcon('play'));
      const re = el('button', { type: 'button', class: 'up-cv-re', 'aria-label': 'Начать сначала', tabindex: '0' },
        rkIcon('prev') + '<span>Сначала</span>');
      const act = el('div', { class: 'up-cv-act' });
      act.appendChild(btn); act.appendChild(re);
      const tx = el('div', { class: 'up-cv-text' });
      const t = el('div', { class: 'up-cv-title' }), sub = el('div', { class: 'up-cv-sub' }), resume = el('div', { class: 'up-cv-resume' });
      tx.appendChild(t); tx.appendChild(sub); tx.appendChild(resume);
      cv.appendChild(bg); cv.appendChild(act); cv.appendChild(tx);
      $p.appendChild(cv);
      btn.addEventListener('click', (ev) => { ev.stopPropagation(); try { art.play(); } catch (e) { /* ignore *∕ } });
      re.addEventListener('click', (ev) => { ev.stopPropagation(); startOver(); });
      S.cover = { el: cv, bg, btn, re, title: t, sub, resume, img: null, frame: null, id: null, resumeAt: 0 };
      S.host.classList.add('up-cv-on');
      S.host.classList.toggle('up-cv-blur', S.coverMode === 'blur');
      applyCoverTheme();
      try {   // тема системы меняется на лету (слушатель уходит вместе с хостом)
        const mq = W.matchMedia('(prefers-color-scheme: light)'), on = () => { if (S.destroyed) mq.removeEventListener('change', on); else applyCoverTheme(); };
        mq.addEventListener('change', on);
      } catch (e) { /* ignore *∕ }
      try {   // тема сайта меняется на лету (data-bs-theme / class / data-kvt на <html>)
        new W.MutationObserver(() => { if (!S.destroyed) applyCoverTheme(); }).observe(D.documentElement, { attributes: true, attributeFilter: ['data-bs-theme', 'data-kvt', 'class'] });
      } catch (e) { /* ignore *∕ }
    }
    // показать обложку для media; auto: сразу начнётся воспроизведение (кнопку не рисуем)
    // «Сначала»: старт с нуля вместо сохранённой позиции. Поток ещё не грузился (по клику): позиция 0 и загрузка сразу; уже грузится или
    // загружен (прогрев, «сразу»): ждём прогрев, ставим 0 и играем. Сохранение позиции дальше работает как обычно и перезапишет старое место.
    function startOver() {
      const v = S.video;
      if (!v) return Promise.resolve();
      if (S.cover) S.cover.el.classList.add('up-cv-busy');
      if (S.pending) { S.pending.seek = 0; return startPending(); }
      const go = () => { if (S.pending) { S.pending.seek = 0; return startPending(); } try { v.currentTime = 0; } catch (e) { /* ignore *∕ } S.startAt = 0; drawStart(); if (S.engine && S.engine.startFrom) S.engine.startFrom(0); return S.art.play(); };
      return (S.warm ? S.warm.then(go) : Promise.resolve(go())).catch((e) => { log('сначала: play отклонён', e && e.name); if (S.cover) S.cover.el.classList.remove('up-cv-busy'); });
    }
    // есть ли что продолжать: позиция > 30 с и не у самого конца (длительность известна: раньше max(конец − 60 с, 95%))
    const worthResume = (t, dur) => t > 30 && !(dur > 0 && t >= Math.max(dur - 60, dur * 0.95));
    function coverResume(c) {
      const text = c.resumeAt > 0 ? 'Продолжить' + (blind() ? '' : ' с ' + fmt(c.resumeAt)) : '';
      c.resume.textContent = text;
      c.btn.setAttribute('aria-label', text || 'Играть');
    }
    function coverPicture(c, url) {
      if (c.img === url && c.bg.classList.contains('up-cv-img')) return;   // та же картинка уже нарисована (первый play): не мигаем
      c.bg.classList.remove('up-cv-img'); c.bg.style.backgroundImage = '';
      c.img = url;
      if (!url) return;
      // фон выезжает плавно, когда картинка загрузилась: без вспышек и без рывка
      const im = new Image();
      im.onload = () => { if (c.img === url) { c.bg.style.backgroundImage = 'url("' + url.replace(/["\\\n]/g, '') + '")'; c.bg.classList.add('up-cv-img'); } };
      im.src = url;
    }
    function showCover(media, auto, resumeAt) {
      const c = S.cover;
      if (!c) return;
      c.resumeAt = !auto && worthResume(resumeAt || 0, media.duration) ? resumeAt : 0;
      c.el.classList.toggle('up-cv-has-re', c.resumeAt > 0);
      coverResume(c);
      c.title.textContent = media.coverTitle != null ? media.coverTitle : (media.title || '');
      c.sub.textContent = media.coverSub || '';
      c.el.classList.toggle('up-cv-busy', !!auto);
      if (S.art) S.art.loading.show = !!auto;   // идёт загрузка: лоадер сразу; ждём клика: лоадера нет
      // первый play показывает обложку ещё раз, уже занятую: кадр на ней остаётся до самого фильма
      const frame = auto && c.id === media.id ? c.frame : c.resumeAt > 0 ? lfFind(media, c.resumeAt) : null;
      c.id = media.id;
      const useFrame = (row) => {
        c.frame = row;
        S.host.classList.toggle('up-cv-last', !!row);
        if (row) S.host.style.setProperty('--cv-dim', row[3]);
        applyCoverTheme();
      };
      useFrame(frame);
      if (!frame) coverPicture(c, media.poster || '');
      else lfImage(media.id).then((img) => {
        if (c.frame !== frame) return;   // пока читали, открыли другой фильм
        if (!img) useFrame(null);
        coverPicture(c, img || media.poster || '');
      });
      S.coverGuard = true;
      S.host.classList.add('up-cv-on');
    }
    function hideCover() { if (S.host) S.host.classList.remove('up-cv-on'); }
    // обложка ждёт клика (не busy) и воспроизведение не запрошено: лоадер не нужен
    function coverIdle() { return !!(S.cover && S.video && S.host.classList.contains('up-cv-on') && !S.cover.el.classList.contains('up-cv-busy') && S.video.paused); }
    function quietLoading() { if (S.art && coverIdle()) S.art.loading.show = false; }
    function setCover(mode) {
      S.coverMode = mode === 'blur' ? 'blur' : 'dark';
      store.set('cover', S.coverMode);
      if (S.host) S.host.classList.toggle('up-cv-blur', S.coverMode === 'blur');
      applyCoverTheme();
      if (S.art && !S.destroyed) S.art.notice.show = 'Обложка до старта: ' + (S.coverMode === 'blur' ? 'размытый постер' : 'узор');
      return S.coverMode;
    }

    function buildUi(art) {
      const $p = art.template.$player;
      // заголовок поверх видео
      S.titleEl = el('div', { class: 'up-title' });
      $p.appendChild(S.titleEl);
      buildCover(art);
      buildSkip(art);
      buildAutoSkip(art);
      buildJumpBack(art);
      buildBarFrames(art);
      buildEpisodeBar(art);
      buildSubs();
      buildOriginal(art);
      // кнопки серий слева
      const addSimple = (name, index, html, tooltip, click) => art.controls.add({
        name, position: 'left', index, html: '', tooltip,
        mounted: ($el) => { const b = el('div', { class: 'up-btn' }, html); $el.appendChild(b); b.addEventListener('click', (ev) => { ev.stopPropagation(); click(); }); S.menus[name] = b; },
      });
      addSimple('prev', 8, rkIcon('prev', 2, '1.6em'), 'Предыдущая серия (P)', () => goNext(1, 0));
      addSimple('next', 12, rkIcon('next', 2, '1.6em'), 'Следующая серия (N)', () => goNext(0, 0));
      // меню справа
      buildEpisodes(art);
      makeMenu(art, {
        name: 'speed', index: 5, html: '<span class="up-sp">1×</span>', tooltip: 'Скорость (< >)', cls: 'art-control-up-text', header: 'Скорость',
        items: () => RATES.map((r) => ({ id: r, label: r === 1 ? 'Обычная' : r + '×', cur: S.rate === r })),
        pick: (r) => setRate(r),
      });
      makeMenu(art, { name: 'audio', index: 7, html: rkIcon('mic', 2), tooltip: 'Озвучка (A) и субтитры (C)', onOpen: () => { S.soundView = ''; }, body: soundMenu });
      makeMenu(art, {
        name: 'quality', index: 6, html: '<span class="up-q"></span>', tooltip: 'Качество', cls: 'art-control-up-text', header: 'Качество', live: true,
        items: () => {
          const q = S.engine ? S.engine.qualities() : [];
          if (q.length < 2) return oneQuality(q[0]);
          const mode = S.engine.mode();
          const now = S.engine.currentQuality();
          const st = S.engine.autoState && S.engine.autoState();
          const info = (id) => { const n = st && st.need.find((x) => x.id === id); return n && n.bitrate ? { extra: mbit(n.bitrate) + ' Мбит/с', mark: id === now ? { cls: 'up-ok', text: 'на экране' } : id === (st.next || 0) ? { cls: 'up-mid', text: 'на подходе' } : needMark(st, n) } : {}; };
          return [{ id: 'auto', label: mode === 'auto' && now ? autoLabel(now, st) : 'Авто', cur: mode === 'auto', tag: 'рекомендуем', note: whyLines(st).concat(serverText() || []),
            tip: 'Скорость, с которой грузится сам фильм с его сервера, а не скорость интернета вообще.' + (st && st.host && st.host !== W.location.hostname ? ' Куски идут с ' + st.host + '.' : '') }].concat(q.map((x) => ({
            id: x.id, label: x.label + (x.width ? ' (' + x.width + '×' + x.height + ')' : ''),
            cur: mode !== 'auto' && (mode === 'best' ? x.id === now : mode === x.id), ...info(x.id), note: about4k(x.id),
          })));
        },
        pick: (id) => { if (id !== 'one') setQuality(id); },
      });
      buildMore(art);
      buildSkipPanel();   // строка в «Улучшениях»
      buildAwayRow();
      D.addEventListener('click', (ev) => { if (!S.host.contains(ev.target) || !ev.target.closest('.up-menu, .up-btn')) closeMenus(); }, true);
    }

    const about4k = (h) => (h > MAX_NOMINAL && AQ.about4k ? [AQ.about4k()].filter(Boolean) : []);
    // «Авто (1080p → 2160p)»: на экране одно, а накачано уже другое
    const autoLabel = (now, st) => 'Авто (' + now + 'p' + (st && st.next ? ' → ' + st.next + 'p' : '') + ')';
    // вариант один: показываем, что играет, без «Авто» и без выбора. Битрейт только если он есть в .mpd / плейлисте
    function oneQuality(x) {
      const h = S.engine ? S.engine.currentQuality() : 0;
      if (!h) return [];
      const st = S.engine.autoState && S.engine.autoState(), w = (x && x.width) || S.video.videoWidth, hh = (x && x.height) || S.video.videoHeight;
      return [{ id: 'one', cur: true, label: [h + 'p', w && hh ? w + '×' + hh : '', st && st.bitrate ? mbit(st.bitrate) + ' Мбит/с' : ''].filter(Boolean).join(' · '),
        note: ['Других качеств у этого фильма нет', ...about4k(h)] }];
    }

    function audioItems() {
      if (S.media && S.media.audios && S.media.audios.length > 1) return S.media.audios;
      return S.engine ? S.engine.audios().map((a) => ({ id: a.id, label: a.label, lang: a.lang, tid: a.tid })) : [];
    }

    function refreshMenus() {
      omRefresh();
      if (!S.menus.audio) return;
      S.menus.audio.parentElement.style.display = S.media ? '' : 'none';   // свой файл субтитров можно открыть всегда
      updateQualityLabel();
      const sp = S.host.querySelector('.up-sp'); if (sp) sp.textContent = S.rate + '×';
    }
    function updateQualityLabel() {
      const q = S.host && S.host.querySelector('.up-q');
      const b = S.menus.quality;
      const cur = S.engine ? S.engine.currentQuality() : 0, many = !!S.engine && S.engine.qualities().length > 1;
      // пока поток не открыт, на месте цифры заглушка; открылся и качества нет: кнопка не нужна
      if (b && b.parentElement) b.parentElement.style.display = cur || many || !S.started ? '' : 'none';
      if (!q || !S.engine) return;
      const auto = many && S.engine.mode() === 'auto';
      q.textContent = cur ? cur + 'p' : '';
      q.classList.toggle('up-q-auto', auto && !!cur);   // мелкое «авто» над цифрой, подробности в меню
    }

    // Shaka во время буферизации сам ставит playbackRate=0, поэтому «желаемую» скорость держим в S.rate
    function setRate(r) {
      S.rate = r;
      S.video.playbackRate = r;
      store.set('rate', r);
      const sp = S.host.querySelector('.up-sp'); if (sp) sp.textContent = r + '×';
      S.art.notice.show = 'Скорость: ' + (r === 1 ? 'обычная' : r + '×');
    }
    function stepRate(dir) {
      const i = RATES.indexOf(S.rate);
      const j = Math.min(RATES.length - 1, Math.max(0, (i < 0 ? RATES.indexOf(1) : i) + dir));
      setRate(RATES[j]);
    }

    // temp: дорожку на время ставит «Как было в оригинале»: выбор не записываем и подпись не показываем
    function setAudio(id, temp) {
      if (!temp) omDrop('audio', id);   // человек выбрал сам: режим снимается, его дорожка остаётся
      const media = S.media;
      const a = (media.audios || []).find((x) => x.id === id) || audioItems().find((x) => x.id === id);
      S.currentAudio = id;
      media.audioId = id;
      if (!temp && S.adapter.saveAudio) S.adapter.saveAudio(media, a || { id });
      if (a && a.url) {
        // у этого сайта озвучка = отдельный адрес: перезагрузка с той же позиции (до первого play только запоминаем выбор)
        if (S.pending) { /* media.audioId уже стоит, loadMedia возьмёт его при первом play *∕ } else {
        const t = S.cold && S.coldSeek != null ? S.coldSeek : here();   // пока идёт прогрев, у видео ещё 0
        const play = temp ? false : OM.hold ? OM.play : !S.video.paused;   // temp: пустит «Как было в оригинале», когда будет готово
        loadMedia(media, { startAt: t, autoplay: play });
        }
      } else if (S.engine) {
        sendAudioShift(audioShiftOf(id), true);   // раньше дорожки: новый голос пойдёт уже со своим сдвигом
        S.engine.setAudio(id);
      }
      const label = (audioItems().find((x) => x.id === id) || {}).label || id;
      if (!temp) S.art.notice.show = 'Озвучка: ' + label;
      api.emit('audio', { id, label });
      setTimeout(() => { updateQualityLabel(); }, 300);
    }
    function cycleAudio() {
      const items = audioItems();
      if (items.length < 2) return;
      const i = items.findIndex((x) => x.id === S.currentAudio);
      setAudio(items[(i + 1) % items.length].id);
    }

    function setQuality(q) {
      S.quality = q;
      store.set('q', q === 'auto' ? 'auto' : q);
      if (S.engine) S.engine.setQuality(q);
      S.art.notice.show = 'Качество: ' + (q === 'auto' ? 'авто' : q + 'p');
      api.emit('quality', { quality: q });
      setTimeout(updateQualityLabel, 400);
    }

    // ---------- субтитры ----------
    const SUB = { box: null, file: null };
    // дорожки фильма и свой файл (живёт до смены фильма или серии)
    function subList() {
      const m = S.media, own = SUB.file && m && SUB.file.media === m.id ? [SUB.file] : [];
      return [...((m && m.subtitles) || []), ...own];
    }
    // убрать реплики с кадра, выбор (S.subId) не трогаем
    function subsClear() {
      if (SUB.box) SUB.box.remove();
      SUB.box = null;
    }
    // в «Как в оригинале» на экране свои два ряда, обычные на это время спрятаны
    function subsSync() { if (SUB.box) SUB.box.show(omSubsShown()); }
    function subsDrop() { subsClear(); SUB.file = null; S.subId = null; }

    function setupSubtitles(media) {
      const wasFile = S.subId === 'file';
      subsClear();
      S.subId = null;
      if (SUB.file && SUB.file.media !== media.id) SUB.file = null;
      if (wasFile && SUB.file) { setSubtitle(SUB.file.id, true); return; }
      const subs = media.subtitles || [];
      if (!subs.length) return;
      let pick = null;
      if (S.adapter.initialSubtitle) pick = S.adapter.initialSubtitle(media);
      else pick = (subs.find((s) => s.default) || {}).id;
      if (pick != null) setSubtitle(pick, true);
    }
    async function setSubtitle(id, quiet) {
      const media = S.media;
      if (!quiet) omDrop('subs');   // человек выбрал сам: «Как было в оригинале» снимается, его субтитры остаются
      if (id == null) {
        S.subId = null;
        subsClear();
        if (S.adapter.saveSubtitle) S.adapter.saveSubtitle(media, null);
        if (!quiet) S.art.notice.show = 'Субтитры выключены';
        api.emit('subtitle', { id: null });
        return;
      }
      const s = subList().find((x) => x.id === id);
      if (!s) return;
      S.subId = id;
      const mine = () => S.subId === id && S.media === media;   // пока грузилось, могли выбрать другое
      const tr = cueTrack(s, () => { if (mine()) S.art.notice.show = 'Часть субтитров не загрузилась'; });
      try { await cueLoad(tr); } catch (e) {
        warn('субтитры не загрузились', e && e.message);
        if (mine()) { S.art.notice.show = 'Субтитры не загрузились'; S.subId = null; subsClear(); }
        return;
      }
      if (!mine()) return;
      subsClear();
      SUB.box = cueBox('', [{ cls: 'up-sub', tr }]);
      subsSync();
      if (!s.cues && S.adapter.saveSubtitle) S.adapter.saveSubtitle(media, s);   // свой файл на сайт не отправляем
      api.emit('subtitle', { id });
    }
    function toggleSubtitle() {
      const subs = subList();
      if (!subs.length) return;
      if (S.subId) setSubtitle(null);
      else setSubtitle((subs.find((s) => s.cues) || subs.find((s) => s.default) || subs[0]).id);
    }

    // ----- свой файл -----
    async function openSubFile(file) {
      const media = S.media;
      if (!media || !file) return;
      const say = (text) => { S.art.notice.show = text; };
      if (!CUE_EXT.test(file.name)) return say('Это не файл субтитров: нужен .srt, .vtt или .ass');
      if (file.size > CUE_LIMIT) return say('Файл субтитров больше 5 МБ');
      let cues = [];
      try { cues = cueFile(file.name, await file.arrayBuffer()); } catch (e) { warn('свой файл субтитров', e && e.message); }
      if (S.media !== media) return undefined;
      if (!cues.length) return say('В файле нет субтитров: ' + file.name);
      omDrop('subs');
      SUB.file = { id: 'file', label: file.name, media: media.id, cues };
      await setSubtitle(SUB.file.id, true);
      return say('Субтитры из файла: ' + file.name);
    }
    function pickSubFile() {
      const input = el('input', { type: 'file', accept: '.srt,.vtt,.ass,.ssa' });
      input.addEventListener('change', () => openSubFile(input.files[0]));
      input.click();
    }
    // файл можно бросить на плеер
    function bindSubDrop(host) {
      const files = (e) => !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
      for (const ev of ['dragenter', 'dragover']) host.addEventListener(ev, (e) => { if (files(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } });
      host.addEventListener('drop', (e) => {
        if (!files(e)) return;
        e.preventDefault(); e.stopPropagation();
        const list = [...e.dataTransfer.files];
        openSubFile(list.find((f) => CUE_EXT.test(f.name)) || list[0]);
      });
    }

    // ----- вид (GM subSize, subColor, subBack, subPos; общий для обычных и «Как в оригинале») -----
    const subSize = () => omNum('subSize', 100, 50, 250), subPos = () => omNum('subPos', 0, 0, 30);
    const SUB_COLORS = [['white', 'Белый'], ['soft', 'Мягкий'], ['yellow', 'Жёлтый']];
    const SUB_BACKS = [['std', 'Обычный'], ['half', 'Плашка'], ['solid', 'Плотная'], ['none', 'Без фона']];
    const subPick = (key, list) => { const v = store.get(key, list[0][0]); return list.some((x) => x[0] === v) ? v : list[0][0]; };
    function paintSubs() {
      const h = S.host;
      if (!h) return;
      h.style.setProperty('--up-sub-k', subSize() / 100);
      h.style.setProperty('--up-sub-pos', subPos() + '%');
      const color = subPick('subColor', SUB_COLORS), back = subPick('subBack', SUB_BACKS);
      for (const [v] of SUB_COLORS) h.classList.toggle('up-sub-' + v, v === color);
      for (const [v] of SUB_BACKS) h.classList.toggle('up-sub-' + v, v === back);
    }
    function subSettings(menu) {
      const view = el('div', { class: 'up-view' }), s = curSub();
      const shift = setStep('Сдвиг', { value: s ? subShiftOf(s) : 0, step: SUB_SHIFT.step, text: shiftText, change: setSubShift, off: !s });
      if (!s) shift.appendChild(el('small', null, 'Включите субтитры, чтобы сдвинуть их. Быстро: клавиши G и H'));
      else shift.appendChild(el('small', null, 'Быстро: клавиши G (раньше) и H (позже)'));
      view.append(shift,
        setSlider('Размер', 'subSize', subSize(), 50, 250, 10, (n) => n + '%', paintSubs),
        setChoice('Цвет', 'subColor', subPick('subColor', SUB_COLORS), SUB_COLORS, paintSubs),
        setChoice('Фон', 'subBack', subPick('subBack', SUB_BACKS), SUB_BACKS, paintSubs),
        setSlider('Высота', 'subPos', subPos(), 0, 30, 1, (n) => (n ? '+' + n + '%' : 'внизу'), paintSubs));
      menu.appendChild(view);
      cueSample(view, 'up-sub-sample', [['up-sub', 'Так это будет выглядеть']], cueShowing);   // идёт настоящая реплика — образец не нужен
    }
    function buildSubs() {
      paintSubs();
      bindCues(S.video);
      bindSubDrop(S.host);
    }

    // ---------- «Как было в оригинале» (кнопка и клавиша O; GM-ключи origBtn, origSec, origBack) ----------
    // Режим временный: выбор озвучки и субтитров НЕ записывается (setAudio с temp, свои два ряда из core/cues.js, обычные спрятаны).
    // Переключение: пауза, отмотка, дорожка, ждём буфер, пуск: два звука сразу не играют. Пока режим выключен, здесь нет ни
    // слушателей на кадр, ни таймеров, ни запросов. Любая загрузка видео (серия, повтор, обновление ссылки) и уход со страницы
    // снимают режим (omDrop). Ручной выбор озвучки или субтитров тоже: выбранное остаётся, остальное возвращается.
    const OM_WAIT = 10000, OM_TICK = 80, OM_BACK = 15, OM_AHEAD = 1.5;
    // on: режим включён; T: место нажатия (самое дальнее); from..endAt: окно режима; snap: что вернуть; phase: in | play | back
    // hold: пока переключаемся, фильм стоит по нашей вине, а паузу и пуск человека принимаем как намерение (play)
    // userSubs: в режиме человек сам выбрал субтитры, наши ряды убраны
    const OM = { on: false, phase: '', seq: 0, T: 0, from: 0, endAt: 0, stay: false, snap: null, plan: null, media: null, own: false, seekTo: -1,
      t: 0, poll: 0, ac: null, hold: null, play: false, userSubs: false, switched: true, changedAt: -1e9, audioSeq: 0, box: null, tag: null,
      tracks: null };

    const OM_NAMES = { ru: 'русский', en: 'английский', fr: 'французский', de: 'немецкий', es: 'испанский', it: 'итальянский', ja: 'японский',
      ko: 'корейский', zh: 'китайский', uk: 'украинский', da: 'датский', sv: 'шведский', no: 'норвежский', pl: 'польский', tr: 'турецкий',
      hi: 'хинди', pt: 'португальский', cs: 'чешский', fi: 'финский', nl: 'нидерландский', fa: 'персидский', th: 'тайский', hu: 'венгерский',
      ro: 'румынский', el: 'греческий', he: 'иврит', is: 'исландский', sr: 'сербский', hr: 'хорватский', sk: 'словацкий', sl: 'словенский',
      bg: 'болгарский', et: 'эстонский', lv: 'латышский', lt: 'литовский', kk: 'казахский', ka: 'грузинский', hy: 'армянский',
      be: 'белорусский', ar: 'арабский', vi: 'вьетнамский', id: 'индонезийский', ta: 'тамильский', te: 'телугу' };
    const OM_CODES = { rus: 'ru', eng: 'en', fre: 'fr', fra: 'fr', ger: 'de', deu: 'de', spa: 'es', ita: 'it', jpn: 'ja', kor: 'ko', chi: 'zh', zho: 'zh',
      ukr: 'uk', dan: 'da', swe: 'sv', nor: 'no', nob: 'no', pol: 'pl', tur: 'tr', hin: 'hi', por: 'pt', cze: 'cs', ces: 'cs', fin: 'fi', dut: 'nl', nld: 'nl',
      per: 'fa', fas: 'fa', tha: 'th', hun: 'hu', rum: 'ro', ron: 'ro', gre: 'el', ell: 'el', heb: 'he', ice: 'is', isl: 'is', srp: 'sr', hrv: 'hr',
      slo: 'sk', slk: 'sk', slv: 'sl', bul: 'bg', est: 'et', lav: 'lv', lit: 'lt', kaz: 'kk', geo: 'ka', kat: 'ka', arm: 'hy', hye: 'hy', bel: 'be',
      ara: 'ar', vie: 'vi', ind: 'id', tam: 'ta', tel: 'te' };
    const OM_WORDS = [['en', /english|англ/i], ['ru', /russian|русск/i], ['uk', /ukrain|украин/i], ['ko', /korean|корей/i], ['fr', /french|франц/i],
      ['de', /german|немец/i], ['es', /spanish|испан/i], ['it', /italian|итальян/i], ['ja', /japan|япон/i], ['zh', /chinese|китай/i],
      ['hu', /hungarian|венгер/i], ['da', /danish|датск/i], ['sv', /swedish|шведск/i], ['no', /norwegian|норвежск/i], ['pl', /polish|польск/i],
      ['tr', /turkish|турец/i], ['hi', /hindi|хинди/i], ['pt', /portuguese|португал/i], ['cs', /czech|чешск/i],
      // русские переводы часто подписаны только видом: «Дубляж», «Многоголосый. LostFilm»
      ['ru', /дубл|голосый|голосный|закадр|перевод/i]];
    const OM_COUNTRY = [['ru', /росси|ссср/i], ['en', /сша|великобритани|австрали|канада|ирланди|новая зеландия|юар/i], ['fr', /франци/i], ['de', /германи|фрг|австрия/i],
      ['es', /испани|мексик|аргентин|чили|колумби/i], ['it', /итали/i], ['ja', /япони/i], ['ko', /корея/i], ['zh', /китай|гонконг|тайвань/i], ['da', /дани[яи]/i],
      ['sv', /швеци/i], ['no', /норвеги/i], ['pl', /польша/i], ['tr', /турци/i], ['hi', /инди[яи]/i], ['pt', /бразили|португали/i], ['uk', /украин/i], ['cs', /чехи/i],
      ['fi', /финлянди/i], ['nl', /нидерланд/i], ['fa', /иран/i], ['th', /таиланд/i], ['hu', /венгри/i], ['ro', /румыни/i], ['el', /греци/i], ['he', /израил/i],
      ['is', /исланди/i], ['sr', /серби/i], ['hr', /хорвати/i], ['sk', /словаки/i], ['sl', /словени/i], ['bg', /болгари/i], ['et', /эстони/i], ['lv', /латви/i],
      ['lt', /литва/i], ['kk', /казахстан/i], ['ka', /грузи/i], ['hy', /армени/i], ['vi', /вьетнам/i], ['id', /индонези/i]];
    const OM_COMMENT = /comment|коммент|тифло|audio.?descr|descriptive|слабовидящ/i;
    const omName = (l) => OM_NAMES[l] || String(l || '').toUpperCase();

    // язык дорожки или субтитров: код в скобках из названия, потом атрибут потока, потом слова; незнакомый код потока отдаём как есть
    function omLang(x) {
      const label = String((x && x.label) || '');
      const raw = String((x && x.lang) || '').toLowerCase().split(/[-_]/)[0];
      const known = (s) => { const c = String(s || '').toLowerCase(); return OM_CODES[c] || (OM_NAMES[c] ? c : null); };
      const m = /[([]\s*([a-z]{2,3})\s*[)\]]/i.exec(label) || /(?:^|[^a-zа-яё])(rus|eng|ukr|fre|fra|ger|deu|spa|ita|jpn|kor|chi|zho)(?![a-zа-яё])/i.exec(label);
      if (m && known(m[1])) return known(m[1]);
      if (known(raw)) return known(raw);
      const w = OM_WORDS.find((e) => e[1].test(label));
      if (w) return w[0];
      return /^[a-z]{2,3}$/.test(raw) && !/^(und|mul|mis|zxx)$/.test(raw) ? raw : null;
    }
    const omForced = (s) => !!s.forced || /forced|форс|надпис|signs/i.test(s.label || '');

    // страны фильма со страницы: подпись «Страна» и то, что рядом, плюс плашки над плеером. '??' = страна есть, языка её мы не знаем.
    // Читаем только по нажатию и при смене фильма
    function omCountries() {
      const block = [], tags = [], out = [];
      const split = (s, into) => { for (const p of String(s || '').slice(0, 300).split(/[,;/·|\n]+/)) { const t = p.trim(); if (t.length > 1 && t.length < 40) into.push(t); } };
      try {
        for (const n of D.querySelectorAll('dt, th, td, span, div, b, strong')) {
          if (n.childElementCount || !/^\s*стран[аы]\s*:?\s*$/i.test(n.textContent || '')) continue;
          let v = n.nextElementSibling || (n.parentElement && n.parentElement.nextElementSibling);
          if (!v) continue;
          // страны ссылками берём по одной: их общий текст слипается («ФранцияСША»)
          if (v.tagName === 'A') { for (; v && v.tagName === 'A'; v = v.nextElementSibling) split(v.textContent, block); }
          else { const links = v.querySelectorAll('a'); if (links.length) for (const a of links) split(a.textContent, block); else split(v.textContent, block); }
        }
        const h = S.media && S.media.head;
        if (h && h.tags) for (const t of h.tags) split(t.text, tags);
      } catch (e) { /* без стран: судим по дорожкам *∕ }
      const add = (text, unknown) => { const c = OM_COUNTRY.find((x) => x[1].test(text)); const k = c ? c[0] : unknown; if (k && !out.includes(k)) out.push(k); };
      for (const t of block) add(t, '??');
      for (const t of tags) add(t, null);
      return out;
    }

    // оригинальная дорожка: {item, lang} или {item: null, why}. Сомнительно: честно говорим, а не угадываем
    function omPickAudio(items, countries) {
      const list = items.filter((a) => !OM_COMMENT.test(a.label || '')).map((a) => ({ item: a, lang: omLang(a), orig: /ориг|original/i.test(a.label || '') }));
      const none = (why, lang) => ({ item: null, lang: lang || null, why });
      const want = countries.filter((c) => c !== 'ru');
      const marked = list.find((x) => x.orig);
      if (marked) {
        const lang = marked.lang || want.find((c) => c !== '??') || null;
        return lang === 'ru' ? none('Фильм русский', 'ru') : { item: marked.item, lang };
      }
      if (countries.includes('ru')) {
        if (!want.length) return none('Фильм русский', 'ru');
        if (countries[0] === 'ru') return none('Похоже, фильм русский', 'ru');
        return none('Россия и другая страна: язык оригинала не понять');
      }
      const foreign = list.filter((x) => x.lang && x.lang !== 'ru');
      for (const c of want) { const x = foreign.find((f) => f.lang === c); if (x) return x; }
      // страна известна и не англоязычная, а дорожки на её языке нет: английская тут тоже перевод
      if (want.length && !want.includes('en')) return none('Озвучки на языке оригинала нет', want[0] === '??' ? null : want[0]);
      const en = foreign.find((f) => f.lang === 'en');
      if (want.includes('en')) return en || none('Оригинальной дорожки нет');
      // страны не знаем: берём, только если иностранный язык один (украинский не в счёт)
      const langs = new Set(foreign.filter((f) => f.lang !== 'uk').map((f) => f.lang));
      if (langs.size > 1) return none('Не понять, какая озвучка оригинальная');
      return foreign.find((f) => f.lang !== 'uk') || none('Оригинальной дорожки нет');
    }

    // что включать: озвучка, верхний ряд (язык оригинала или английский), нижний (русский), надпись о недостающем
    function omPlan() {
      const items = audioItems(), a = omPickAudio(items, omCountries());
      const subs = (S.media && S.media.subtitles) || [];
      const byLang = (l) => { const m = subs.filter((s) => omLang(s) === l); return m.find((s) => !omForced(s)) || m[0] || null; };
      let top = null;
      if (a.lang && a.lang !== 'ru') top = byLang(a.lang);
      if (!top && a.lang !== 'ru') top = byLang('en');
      if (top && omForced(top) && a.lang !== 'en') { const en = byLang('en'); if (en && !omForced(en)) top = en; }
      const ru = byLang('ru');
      const lack = [];
      if (a.why) lack.push(a.why);
      if (a.lang !== 'ru') {
        if (!top) lack.push(a.item ? 'субтитров оригинала нет' : 'иностранных субтитров нет');
        else if (a.lang && omLang(top) !== a.lang) lack.push('субтитры на языке: ' + omName(omLang(top)));
      }
      if (!ru) lack.push('русских субтитров нет');
      else if (omForced(ru)) lack.push('русские только форсированные');
      const audio = a.item ? a.item.id : null;
      return { audio, lang: a.lang, top, ru, note: lack.join(' · '), ok: !!(audio != null || top || ru) };
    }

    // ----- кнопка -----
    const omEnabled = () => store.get('origBtn', true) !== false;
    const OM_SECS = [10, 20, 30, 60];
    const omSec = () => { const n = +store.get('origSec', 10); return [5, 15, ...OM_SECS].includes(n) ? n : 10; };
    // показывать ли обычные субтитры (subtitles.js): в режиме на экране наши два ряда
    const omSubsShown = () => !OM.on || OM.phase === 'back' || OM.userSubs;
    // панель на кадре справа: крупная кнопка (сколько секунд, задано в настройках) и под ней другие отмотки. Видна, пока двигается
    // мышь. Нечего включать или режим уже идёт (там своя метка с «Ещё») — её нет. Клавиша O работает всегда
    // ----- вид субтитров и речь (меню кнопки внизу; GM-ключи origTop, origRu, origSubs, origVoiceOn, origVoice) -----
    const omNum = (key, def, lo, hi) => { const n = +store.get(key, def); return n >= lo && n <= hi ? n : def; };
    const omSize = () => omNum('origSubs', 100, 70, 250), omLoud = () => omNum('origVoice', 50, 5, 100);
    const omTop = () => store.get('origTop', true) !== false, omRu = () => store.get('origRu', true) !== false, omLouder = () => store.get('origVoiceOn', false) === true;
    let omAsked = 0;
    // речь поднимает доп «Звук», и только пока идёт оригинал
    function omVoice() {
      const voice = OM.on && OM.phase !== 'back' && omLouder() ? omLoud() : 0;
      if (voice !== omAsked) { omAsked = voice; api.emit('original', { voice }); }
    }
    function setOrigLook() {
      S.host.style.setProperty('--up-om-k', omSize() / 100);
      S.host.classList.toggle('up-om-notop', !omTop());
      S.host.classList.toggle('up-om-noru', !omRu());
      omVoice();
    }
    function omSettings(menu) {
      const view = el('div', { class: 'up-view' });
      const loud = setSlider('Сила', 'origVoice', omLoud(), 5, 100, 5, (n) => n + '%', setOrigLook);
      const able = (on) => { loud.classList.toggle('up-off', !on); loud.querySelector('input').disabled = !on; };
      const louder = setCheck('Речь громче', 'origVoiceOn', omLouder(), (on) => { setOrigLook(); able(on); });
      able(omLouder());
      if (!W.__kaSnd) {
        able(false);
        louder.classList.add('up-off');
        louder.querySelector('input').disabled = true;
        loud.append(el('small', null, 'Нужен скрипт «Звук»: поставьте или включите его в Панели'));
      }
      const go = el('button', { type: 'button', class: 'up-set-main' }, `Отмотать на ${omSec()} с и включить`);
      go.addEventListener('click', () => { closeMenus(); omPress(); });
      view.append(setCheck('Субтитры оригинала', 'origTop', omTop(), setOrigLook), setCheck('Перевод под ними', 'origRu', omRu(), setOrigLook),
        setSlider('Размер субтитров', 'origSubs', omSize(), 70, 250, 10, (n) => n + '%', setOrigLook), louder, loud, go);
      menu.appendChild(view);
      if (!OM.on) cueSample(view, 'up-om-subs up-om-sample', [['up-om-orig', 'This is how it looks'], ['up-om-ru', 'Так это будет выглядеть']]);
    }

    function omRefresh() {
      const box = S.origEl, b = S.menus.audio;
      if (!box) return;
      if (b) b.classList.toggle('on', OM.on);
      box.hidden = !omEnabled() || !S.media || !S.started || OM.on || !omPlan().ok;
      const main = omSec();
      if (+box.dataset.sec === main) return;
      box.dataset.sec = main;
      const mk = (sec, cls, html) => {
        const b = el('button', { class: cls, type: 'button', title: `Назад на ${sec} с, с оригинальной озвучкой и субтитрами` + (sec === main ? ' (O)' : '') }, html);
        b.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); closeMenus(); omPress(sec); });
        return b;
      };
      const body = el('div', { class: 'up-orig-in' }), row = el('div', { class: 'up-orig-row' });
      row.append(...OM_SECS.filter((n) => n !== main).slice(0, 3).map((n) => mk(n, 'up-orig-b', n < 60 ? `−${n} с` : `−${n / 60} мин`)));
      body.append(mk(main, 'up-orig-b up-orig-main', `${rkIcon('orig')}<span>Как в оригинале<b>−${main} с</b></span>`), row);
      box.replaceChildren(body);
    }
    function buildOriginal(art) {
      const box = S.origEl = el('div', { class: 'up-orig' });
      overVideo(box);
      box.addEventListener('click', (e) => e.stopPropagation());   // промах между кнопками не ставит паузу
      art.template.$player.appendChild(box);
      setOrigLook();
      omRefresh();
    }
    function setOrigBtn() { if (!omEnabled() && OM.on) omBack(); refreshMenus(); }

    // ----- нажатие -----
    // sec: на сколько; клавиша O — сколько в настройках, «Ещё» — столько же, сколько в этот раз
    function omPress(sec = omSec()) {
      const v = S.video, art = S.art;
      if (!omEnabled() || !art || !v) return;
      if (!S.media || !S.started || S.pending) { art.notice.show = 'Сначала запустите фильм'; return; }
      const again = OM.on;
      OM.sec = sec;
      if (!again) {
        const plan = omPlan();
        if (!plan.ok) { art.notice.show = 'Нет ни оригинальной дорожки, ни субтитров'; return; }
        const T = here();
        Object.assign(OM, { on: true, plan, media: S.media, T, from: T, endAt: 0, stay: false, userSubs: false, switched: true, heard: S.currentAudio,
          snap: { audio: S.currentAudio, audioId: S.media.audioId } });
        omBind();
      } else if (OM.phase !== 'in' && !OM.stay) OM.T = Math.max(OM.T, v.currentTime);
      const back = OM.phase === 'back';   // нажали, пока возвращалась прежняя озвучка: ряды уже убраны, ставим заново
      if (back) OM.stay = false;
      const own = OM.userSubs;            // нажали после своего выбора субтитров: он остаётся тем, что вернуть, ряды ставим заново
      if (own) OM.userSubs = false;
      const base = again && OM.phase === 'in' ? OM.from : v.currentTime;
      const to = Math.max(0, base - sec);
      OM.from = Math.min(OM.from, to);
      OM.endAt = omCap(Math.max(OM.endAt, OM.T + 1.5));
      omSwitch('in', OM.plan.audio, to, true);
      subsSync();
      omTag();
      if (!again || back || own) { omCues(); omRefresh(); }
      secNote(-sec, to);
    }
    // возврат не позже конца фильма: иначе у последних секунд он не наступает никогда
    const omCap = (t) => (S.video.duration > 0 ? Math.min(t, S.video.duration - 0.3) : t);

    // пока фильм стоит из-за переключения, видео <video> на паузе, и «пауза/пуск» от человека (пробел, щелчок, кнопка, код
    // страницы) нельзя отличить по video.paused: принимаем их как намерение, а пускаем сами, когда всё готово
    function omHold() {
      if (OM.hold) return;
      const v = S.video, h = {};
      const hadPause = Object.prototype.hasOwnProperty.call(v, 'pause'), hadPlay = Object.prototype.hasOwnProperty.call(v, 'play');
      const pause = v.pause, play = v.play;
      h.pause = function () { if (OM.hold === h && !AW.eat) OM.play = false; return pause.apply(this, arguments); };
      h.play = function () {
        if (OM.hold !== h) return play.apply(this, arguments);
        OM.play = AW.eat ? true : !OM.play;   // щелчок или пробел, которым вернулись в окно, это «смотрю», а не пауза
        const on = OM.play;
        setTimeout(() => { if (OM.hold === h && S.art) S.art.notice.show = on ? 'Пущу, как только переключится' : 'Пауза'; }, 0);
        return W.Promise.resolve();
      };
      h.off = () => {
        if (v.pause === h.pause) { if (hadPause) v.pause = pause; else delete v.pause; }
        if (v.play === h.play) { if (hadPlay) v.play = play; else delete v.play; }
      };
      v.pause = h.pause; v.play = h.play;
      OM.hold = h;
    }
    function omUnhold() { const h = OM.hold; OM.hold = null; if (h) h.off(); }

    // пауза -> отмотка -> дорожка -> буфер -> пуск. to = null: не мотать. byUser: дорожку сразу после нас поставит сам человек
    function omSwitch(phase, audio, to, play, byUser) {
      const v = S.video, seq = ++OM.seq;
      clearInterval(OM.t); OM.t = 0;
      OM.phase = phase;
      omVoice();
      const change = byUser || (audio != null && audio !== S.currentAudio);
      // всё уже на месте (только перемотка): не останавливаем
      const stop = change || to != null || !!OM.hold;
      if (stop && !v.paused) { try { v.pause(); } catch (e) { /* ignore *∕ } }
      OM.play = play;
      if (to != null) { OM.seekTo = to; v.currentTime = to; }
      if (stop) omHold();
      // OM.switched держится между нажатиями: повторное нажатие не должно пустить звук, пока первая смена дорожки не закончилась
      if (change) {
        const eng = S.engine, hls = eng && eng.name === 'hls' && eng.raw(), E = libs.hls && libs.hls.Events;
        OM.changedAt = performance.now();
        // ту же дорожку, что уже выбрана, движок заново не переключает: ждём прежнее событие
        if (audio !== S.currentAudio) {
          const n = ++OM.audioSeq;
          // вернулись к дорожке, не дождавшись прошлой смены: события может не быть, хватит буфера
          OM.switched = !(hls && E) || audio === OM.heard;
          if (hls && E) hls.once(E.AUDIO_TRACK_SWITCHED, () => { if (n === OM.audioSeq) { OM.switched = true; OM.heard = audio; } });
        }
        if (!byUser) {
          OM.own = true;
          try { setAudio(audio, true); } finally { OM.own = false; }
        }
      }
      const t0 = performance.now();
      const check = () => {
        if (seq !== OM.seq) return;
        const waited = performance.now() - t0;
        if (!v.paused && stop && S.started) { finish(false); return; }   // фильм пошёл мимо нас (системная кнопка)
        const t = v.currentTime, end = v.duration || 1e9, need = Math.min(OM_AHEAD, Math.max(0, end - t - 0.3));
        let ahead = 0;
        for (let i = 0; i < v.buffered.length; i++) if (t >= v.buffered.start(i) - 0.3 && t <= v.buffered.end(i)) ahead = v.buffered.end(i) - t;
        // в самом конце буфера впереди не будет
        const full = end - t < 0.6 || (!v.seeking && v.readyState >= 3 && ahead >= need);
        // события смены дорожки может не быть (дорожка уже в буфере): через 6 с хватает и буфера
        const ready = (OM.switched || waited > 6000) && performance.now() - OM.changedAt > 250 && full;
        if (ready) { finish(true); return; }
        if (waited <= OM_WAIT) return;
        // срок вышел, а оригинала в буфере нет: пустить значит сыграть секунду без звука и встать. Возвращаем как было.
        // На обратном пути (дубляж тоже не грузится) пускаем: дальше плеер ждёт сеть как обычно
        if (phase === 'in' && !full && S.currentAudio !== OM.snap.audio) { omBack(); S.art.notice.show = 'Оригинал не загрузился'; return; }
        finish(true);
      };
      function finish(mine) {
        clearInterval(OM.t); OM.t = 0;
        omUnhold();
        OM.switchMs = Math.round(performance.now() - t0);
        log('оригинал: переключение', phase, OM.switchMs + ' мс');
        S.host.classList.remove('up-om-wait');
        if (mine && OM.play && v.paused && !v.ended) {
          // пока ждали, человек ушёл в другое окно: не пускаем, пустит возврат
          if (AW.ac && AW.away) AW.ours = true;
          else if (MS.want !== 'pause') { const p = v.play(); if (p && p.catch) p.catch((e) => log('оригинал: пуск не дали', e && e.name)); }
        }
        if (phase === 'back') omClear(); else { OM.phase = 'play'; omShow(); }
      }
      if (!stop) { finish(false); return; }
      S.host.classList.add('up-om-wait');
      OM.t = setInterval(check, OM_TICK);
    }

    // вернуть как было. Место не трогаем
    function omBack() {
      if (!OM.on || OM.phase === 'back') return;
      const v = S.video, snap = OM.snap;
      const play = OM.phase === 'in' ? OM.play : !v.paused;
      omHide();
      if (OM.media) OM.media.audioId = snap.audioId;
      omSwitch('back', snap.audio, null, play);
      subsSync();
    }

    function omHideSubs() {
      if (OM.box) OM.box.remove();
      OM.box = null; OM.tracks = null;
    }
    function omHide() {
      omHideSubs();
      if (OM.tag) OM.tag.remove();
      OM.tag = null;
    }
    function omClear() {
      OM.seq++;
      clearInterval(OM.t); clearInterval(OM.poll); OM.t = OM.poll = 0;
      if (OM.ac) { OM.ac.abort(); OM.ac = null; }
      omUnhold();
      omHide();
      OM.on = false; OM.phase = ''; OM.media = null; OM.plan = null; OM.snap = null; OM.seekTo = -1; OM.userSubs = false;
      omVoice();
      if (S.host) S.host.classList.remove('up-om-wait');
      subsSync();
      omRefresh();
    }
    // keep = 'subs' | 'audio': человек выбирает сам (его выбор остаётся, остальное возвращается). Без keep: снять немедленно и без
    // переключений, дальше всё равно грузится другое видео или плеер уходит
    function omDrop(keep, id) {
      if (!OM.on || OM.own) return;
      const snap = OM.snap;
      if (keep === 'subs') {
        OM.userSubs = true;
        subsSync();
        if (OM.phase === 'back') return;
        OM.T = 0;                          // дальше человек смотрит по-своему: место сохраняем там, где он есть
        if (OM.stay) omHideSubs();         // «остаться в оригинале»: озвучка остаётся, меняются только субтитры
        else omBack();                     // озвучку возвращаем по-настоящему, а не только подписью в меню
        return;
      }
      if (keep === 'audio' && OM.hold) {   // выбрал дорожку, пока переключались: дожидаемся её и пускаем
        const play = OM.play;
        OM.T = 0;
        omHide();
        if (OM.media) OM.media.audioId = id;
        snap.audio = id; snap.audioId = id;
        omSwitch('back', id, null, play, true);
        subsSync();
        return;
      }
      if (OM.media) OM.media.audioId = snap.audioId;
      if (OM.media === S.media && keep !== 'audio') S.currentAudio = snap.audio;
      omClear();
    }
    // место для сохранения: в режиме фильм отмотан назад, а досмотрено было дальше
    const omPos = (t) => (OM.on && OM.media === S.media && t < OM.T ? OM.T : t);

    function omBind() {
      const ac = OM.ac = new W.AbortController(), v = S.video;
      v.addEventListener('seeking', () => {
        const t = v.currentTime;
        if (!OM.on || Math.abs(t - OM.seekTo) < 0.5) return;
        if (t >= OM.from - OM_BACK && t <= OM.endAt + 3) return;
        OM.T = 0;          // ушли в другое место: прежнее «досмотрел досюда» больше ни при чём
        if (!OM.stay && OM.phase !== 'back') omBack();
      }, { signal: ac.signal });
      OM.poll = setInterval(() => {
        if (!OM.on || OM.phase !== 'play') return;
        if (!OM.stay && store.get('origBack', true) !== false && !v.seeking && (v.ended || v.currentTime >= OM.endAt)) omBack();
      }, OM_TICK);
    }

    // ----- метка режима -----
    function omTag() {
      if (OM.tag) OM.tag.remove();
      // «остаться»: метка появляется только вместе с панелью плеера
      const box = OM.tag = el('div', { class: 'up-om-tag' + (OM.stay ? ' up-om-stay' : '') });
      const p = OM.plan;
      const head = el('div', { class: 'up-om-head' });
      head.textContent = p.audio != null ? 'Оригинал' + (p.lang ? ' · ' + omName(p.lang) : '') : 'Только отмотка и субтитры';
      box.appendChild(head);
      if (p.note) { const n = el('div', { class: 'up-om-note' }); n.textContent = p.note; box.appendChild(n); }
      const row = el('div', { class: 'up-om-row' });
      const add = (text, f) => { const b = el('button', { type: 'button' }); b.textContent = text; b.addEventListener('click', (e) => { e.stopPropagation(); f(b); }); row.appendChild(b); };
      add('Ещё ' + OM.sec + ' секунд', () => omPress(OM.sec));
      if (!OM.stay) add('Остаться в оригинале', (b) => { OM.stay = true; OM.T = 0; box.classList.add('up-om-stay'); b.remove(); });
      add('Вернуть сейчас', () => omBack());
      box.appendChild(row);
      for (const ev of ['click', 'dblclick', 'mousedown']) box.addEventListener(ev, (e) => e.stopPropagation());
      S.art.template.$player.appendChild(box);
    }

    // ----- два ряда субтитров (core/cues.js) -----
    function omCues() {
      omHideSubs();
      OM.tracks = [OM.plan.top, OM.plan.ru].map((sub, i) => {
        if (!sub) return null;
        const tracks = () => OM.tracks && OM.on;
        const tr = cueTrack(sub, () => { if (tracks()) S.art.notice.show = (i ? 'Русские субтитры' : 'Субтитры оригинала') + ' не загрузились'; }, () => { if (tracks()) omFinish(tr); });
        cueLoad(tr).catch((e) => { warn('оригинал: субтитры не загрузились', e && e.message); if (tr.onFail && !tr.failed) tr.onFail(e); });
        return tr;
      });
    }
    // реплика, шедшая в момент нажатия: договорить её в оригинале (не дольше 6 с)
    function omFinish(tr) {
      const at = OM.T - tr.shift, cur = tr.cues.find((x) => x.a <= at && x.b > at);
      if (cur) OM.endAt = omCap(Math.max(OM.endAt, Math.min(cur.b + tr.shift + 0.4, OM.T + 6)));
    }
    function omShow() {
      if (!OM.on || OM.phase === 'back' || OM.userSubs || !OM.tracks) return;
      if (!OM.box) OM.box = cueBox('up-om-subs', [{ cls: 'up-om-orig', tr: OM.tracks[0] }, { cls: 'up-om-ru', tr: OM.tracks[1] }]);
      else cueTick();
    }

    // ---------- серии ----------
    // ask(media): какую серию включить, ответ как у adapter.next; miss: что сказать, если её нет ('' — промолчать)
    async function switchEpisode(ask, miss) {
      const media = S.media;
      omBack();   // «Как было в оригинале»: адаптер берёт текущую озвучку для следующей серии, это должна быть озвучка человека
      let r = null;
      try { r = await ask(media); } catch (e) { warn('серия', e); }
      if (S.media !== media) return false;   // пока ждали серию, сменили фильм или ушли со страницы
      if (!r) { if (miss) S.art.notice.show = miss; return false; }
      flushPosition(true, 'switch');
      if (r.redirect && !S.art.fullscreen) { S.adapter.navigate ? S.adapter.navigate(r.redirect) : W.location.assign(r.redirect); return true; }
      if (r.media) { await loadMedia(r.media, { startAt: r.media.startAt || 0, autoplay: true }); return true; }
      return false;
    }
    async function goNext(dir, auto) {
      const media = S.media;
      if (!media) return false;
      if (!S.adapter.next || !(dir ? media.hasPrev : media.hasNext)) { if (!auto) S.art.notice.show = dir ? 'Это первая серия' : 'Это последняя серия'; return false; }
      return switchEpisode((m) => S.adapter.next(m, dir, auto), auto ? '' : dir ? 'Предыдущей серии нет' : 'Следующей серии нет');
    }

    // список серий: кнопка «Серии», есть только там, где адаптер умеет episodes() и openEpisode()
    const EP = { data: null, season: null, note: '', ask: 0 };
    async function epLoad(season) {
      const media = S.media, ask = ++EP.ask;
      EP.season = season; EP.note = 'Загружаю…';
      let d = null;
      try { d = await S.adapter.episodes(media, season); } catch (e) { warn('список серий', e); }
      if (ask !== EP.ask || S.media !== media) return;   // уже выбрали другой сезон или сериал
      EP.note = d ? '' : 'Список не загрузился';
      if (d) { EP.data = d; EP.season = d.season; }
      S.menus.episodesRefresh();
    }
    function buildEpisodes(art) {
      makeMenu(art, {
        name: 'episodes', index: 4, html: '<span>Серии</span>', tooltip: 'Все серии', cls: 'art-control-up-text', scroll: true,
        onOpen: () => { EP.data = null; epLoad(null); },
        top: (menu) => {
          const seasons = EP.data ? EP.data.seasons : [];
          if (seasons.length < 2) return;
          const row = el('div', { class: 'up-seasons' });
          for (const n of seasons) {
            const b = el('button', { type: 'button', class: String(n) === String(EP.season) ? 'up-on' : '' }, 'Сезон ' + (+n));
            b.addEventListener('click', () => { epLoad(n); S.menus.episodesRefresh(); });
            row.append(b);
          }
          menu.append(row);
        },
        items: () => (EP.note ? [{ id: null, label: EP.note }] : EP.data.items.map((e) => ({ ...e, extra: !e.seen && e.at > 0 ? 'с ' + fmt(e.at) : '' }))),
        pick: (id) => { if (id !== null) switchEpisode((m) => S.adapter.openEpisode(m, EP.season, id), 'Серия не открылась'); },
      });
    }

    // ---------- блок серии ----------
    // Каждая серия в одну строку: длина названия не двигает соседей, и по следующей можно щёлкать подряд.
    function buildEpisodeBar(art) {
      const mk = (title, dir) => {
        const b = el('button', { class: 'up-ep-b', type: 'button', title });
        b.addEventListener('click', () => { goNext(dir, 0); b.blur(); });
        return b;
      };
      const box = el('div', { class: 'up-ep' });
      const e = S.ep = { box, prev: mk('Предыдущая серия (P)', 1), now: el('b', { class: 'up-ep-now' }), next: mk('Следующая серия (N)', 0) };
      box.append(e.prev, e.now, e.next);
      overVideo(box);
      art.template.$player.appendChild(box);
    }
    function renderEpisode(media) {
      const h = (media && media.head) || {}, e = S.ep;
      e.box.classList.toggle('up-off', !h.episode);
      if (!h.episode) return;
      e.now.textContent = e.now.title = h.episode;
      const near = (b, has, name, none) => { b.disabled = !has; b.textContent = has ? name : none; };
      near(e.prev, media.hasPrev, h.prevEpisode || 'Предыдущая серия', 'Это самое начало');
      near(e.next, media.hasNext, h.nextEpisode || 'Следующая серия', 'Дальше серий нет');
    }

    // ---------- позиция ----------
    // от какой секунды считать «±N секунд»: пока идёт прогрев, у <video> ещё ноль
    const seekBase = () => (S.cold && !S.video.readyState ? (S.coldSeek != null ? S.coldSeek : S.startAt || 0) : S.video.currentTime);
    // длительность: пока поток не открыт, та, что назвал сайт
    const span = () => { const d = S.video.duration; return d > 0 ? d : (S.media && S.media.duration) || 0; };
    // Artplayer ставит полосу и время по <video>, а до первого кадра там пусто или ноль: сами держим место, откуда фильм начнётся
    function drawStart() {
      if (S.started || !S.media || S.destroyed) return;
      const art = S.art, t = here(), d = span(), time = art.template.$player.querySelector('.art-control-time');
      if (time) time.textContent = [t, d].map(art.constructor.utils.secondToTime).join(' / ');
      art.emit('setBar', 'played', d > 0 ? Math.min(1, t / d) : 0);
      tlTick();
    }
    // место кружка на полосе для CSS: Artplayer пишет его прямо в left, а у краёв кружок надо придержать внутри полосы
    function bindKnob(art) {
      const knob = art.template.$progress.querySelector('.art-progress-indicator');
      art.on('setBar', (type, part) => { if (type === 'played') knob.style.setProperty('--up-at', 100 * part + '%'); });
    }
    function flushPosition(force, why) {
      const v = S.video;
      if (!S.media || !S.adapter.savePosition || !v || S.pending || !S.played) return;   // ни разу не запускали: ничего не пишем
      if (AS.ended === S.media.id) return;   // уже «просмотрено»: место с титров не должно это затереть
      const t = omPos(v.currentTime);   // «Как было в оригинале» отматывает назад: место остаётся там, докуда досмотрели
      if (!(t > 1)) return;
      if (!force && Math.abs(t - S.lastSave) < 5) return;
      S.lastSave = t;
      try { S.adapter.savePosition(S.media, t, v.duration || S.media.duration || 0, why || (force ? 'force' : 'time')); } catch (e) { warn('savePosition', e); }
      if (why === 'pause' || why === 'hide' || why === 'switch') lfSave(S.media, t);
    }

        const rikiIdb = (name) => {
      let open = null;
      const db = () => open || (open = new Promise((ok, fail) => {
        const r = indexedDB.open(name, 1);
        r.onupgradeneeded = () => r.result.createObjectStore('files');
        r.onsuccess = () => ok(r.result);
        r.onerror = () => { open = null; fail(r.error); };
      }));
      const run = (mode, f) => db().then((d) => new Promise((ok, fail) => {
        const t = d.transaction('files', mode), r = f(t.objectStore('files'));
        t.oncomplete = () => ok(r.result);
        t.onerror = t.onabort = () => fail(t.error);
      }));
      // всё содержимое заменяется одной транзакцией: читатели видят старое, пока не записано новое
      const replace = (entries) => run('readwrite', (s) => { s.clear(); for (const [k, v] of entries) s.put(v, k); return s.count(); });
      return { replace, get: (k) => run('readonly', (s) => s.get(k)), set: (k, v) => run('readwrite', (s) => s.put(v, k)), del: (k) => run('readwrite', (s) => s.delete(k)) };
    };
    // Кадры лежат в IndexedDB неделю. При закрытии вкладки её запись может не успеть, поэтому самый свежий кадр ещё и в localStorage
    // (up-frame: id, перевод строки, картинка); при следующем запуске он перекладывается к остальным.
    // up-frames: [[id, секунда, когда снят, яркость на обложке], …]
    const LF = { LIST: 'up-frames', LAST: 'up-frame', WEEK: 7 * 864e5, WIDTH: 2560, NEAR: 20 };
    const lfStore = rikiIdb('up-frames');
    const lfOn = () => store.get('coverLast', true) !== false;
    const lfFresh = (r) => Date.now() - r[2] < LF.WEEK;
    const lfFail = (e) => log('последний кадр:', e && e.name);
    function lfList() { try { return JSON.parse(localStorage.getItem(LF.LIST)) || []; } catch (e) { return []; } }
    function lfLast() {
      const s = localStorage.getItem(LF.LAST) || '', n = s.indexOf('\n');
      return { id: s.slice(0, Math.max(0, n)), img: s.slice(n + 1) };
    }
    // чем светлее сцена, тем сильнее приглушаем: снег не слепит, ночь остаётся видна
    function lfDim(frame) {
      const c = D.createElement('canvas'); c.width = c.height = 16;
      const x = c.getContext('2d'); x.drawImage(frame, 0, 0, 16, 16);
      const p = x.getImageData(0, 0, 16, 16).data;
      let sum = 0;
      for (let i = 0; i < p.length; i += 4) sum += 0.21 * p[i] + 0.72 * p[i + 1] + 0.07 * p[i + 2];
      return +Math.min(0.75, Math.max(0.35, 0.2 / (sum / 256 / 255 || 0.01))).toFixed(2);
    }
    function lfSave(media, t) {
      const v = S.video, list = lfList(), was = list.find((r) => r[0] === media.id);
      // снимаем только то, что потом предложим продолжить; кадр на экране должен быть кадром этой секунды
      if (!lfOn() || !worthResume(t, v.duration) || Math.abs(t - v.currentTime) > 1 || v.seeking || v.readyState < 2 || (was && Math.abs(was[1] - t) < 0.5)) return;
      try {
        const c = D.createElement('canvas');
        c.width = Math.min(LF.WIDTH, v.videoWidth); c.height = Math.round(c.width * v.videoHeight / v.videoWidth);
        c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        const img = c.toDataURL('image/jpeg', 0.85), row = [media.id, t, Date.now(), lfDim(c)];
        lfStore.set(media.id, img).catch(lfFail);
        localStorage.setItem(LF.LIST, JSON.stringify(list.filter((r) => r !== was).concat([row])));
        localStorage.setItem(LF.LAST, media.id + '\n' + img);
      } catch (e) { lfFail(e); }
    }
    // кадр годится, только если место то же: фильм могли досматривать на другом устройстве
    const lfFind = (media, t) => (lfOn() && lfList().find((r) => r[0] === media.id && lfFresh(r) && Math.abs(r[1] - t) <= LF.NEAR)) || null;
    async function lfImage(id) {
      const last = lfLast();
      if (last.id === id) return last.img;
      try { return await lfStore.get(id); } catch (e) { lfFail(e); return ''; }
    }
    // при запуске: свежий кадр к остальным, старше недели удалить
    async function lfTidy() {
      const list = lfList(), last = lfLast(), old = list.filter((r) => !lfFresh(r));
      try {
        if (last.id && !old.some((r) => r[0] === last.id)) await lfStore.set(last.id, last.img);
        if (!old.length) return;
        for (const r of old) await lfStore.del(r[0]);
        if (old.some((r) => r[0] === last.id)) localStorage.removeItem(LF.LAST);
        localStorage.setItem(LF.LIST, JSON.stringify(lfList().filter(lfFresh)));
      } catch (e) { lfFail(e); }
    }

    // Качаем в несколько потоков (farStreams) и только когда hls.js сам ничего не берёт из сети: канал всегда его. У каждой вкладки своя база up-far-<id> и замок
    // с тем же id; пока страница жива, замок занят, базы без замка (закрытые и упавшие вкладки) стирает следующая. Не вышло с замками,
    // базой или местом на диске: молча выключаемся до перезагрузки, фильм идёт как без запаса. Живые потоки и шифрованные куски не берём.
    const FAR_DB = 'up-far-', FAR_CAP = 1.5e9, FAR_KEEP = 60, FAR_STALL = 10000, FAR_IDLE = 700, FAR_PAUSES = [5, 15, 30], FAR_OFF = 60, FAR_CACHE = 10;
    let farDb = null, farDead = false;
    // сколько секунд фильма держать впереди; FAR_OFF и меньше: диск не нужен
    const farGoal = () => (saveData() ? FAR_OFF : +store.get('ahead', 300) || 300);
    const farStreams = () => +store.get('aheadBy', 2) || 2;
    // Shaka диска не знает: просто держит в буфере больше
    const bufferGoal = () => (farGoal() > FAR_OFF ? 120 : BUFFER_GOAL);
    const farKey = (url, from, to) => url + '|' + (to ? from + '-' + to : '');

    function farOpen() {
      return farDb || (farDb = (async () => {
        const id = Date.now().toString(36) + Math.random().toString(36).slice(2), locks = W.navigator.locks;
        await new Promise((ok, fail) => { locks.request('up-far:' + id, () => { ok(); return new Promise(() => {}); }).catch(fail); });
        const db = rikiIdb(FAR_DB + id);
        await db.set('проба', 1);
        await db.del('проба');
        const [held, all] = await Promise.all([locks.query(), W.indexedDB.databases()]);
        const live = new Set(held.held.map((l) => l.name));
        for (const d of all) if (d.name.startsWith(FAR_DB) && !live.has('up-far:' + d.name.slice(FAR_DB.length))) W.indexedDB.deleteDatabase(d.name);
        return db;
      })().catch((e) => { farDead = true; log('запас на диске:', e && e.name); return null; }));
    }

    // o.hold(): не качать и не чистить; o.level(): номер качества, которое сейчас берётся; o.alive(type): свой кусок скачался
    function makeFar(o) {
      const index = new Map(), skip = new Set(), live = new Set();   // index: ключ → { lane, start, end, bytes, blob? }; live: загрузчики hls.js в сети
      const jobs = new Map();     // ключ → свой кусок, который качается сейчас
      const recent = new Map();   // что hls.js только что взял из сети сам: кусок ещё может не числиться в буфере, второй раз его не качаем
      let hls = null, db = null, total = 0, done = 0, fails = 0, until = 0, idleAt = 0, timer = 0;
      let busy = 0, tickAt = 0, mark = 0;     // замер линии: сколько мс что-то качалось и сколько байтов было принято к его началу

      const bytes = () => { let n = done; for (const l of live) n += l.stats.loaded; return n; };
      // звать перед каждым изменением live и jobs: считает время, когда качалось хоть что-нибудь
      const tick = () => { const now = performance.now(); if (live.size || jobs.size) busy += now - tickAt; tickAt = now; };
      const restart = () => { busy = 0; mark = bytes(); };
      // Скорость линии: все принятые байты на всё время закачки, вместе с ожиданием ответа. По одному куску мерить нельзя:
      // при двух потоках вышла бы половина, а кусок, пришедший рывком, показал бы больше, чем умеет линия
      const measure = () => {
        const n = bytes() - mark;
        if (n < 100000 && busy < 2000) return;
        hls.abrController.lineSample(busy, n);
        restart();
      };

      // дорожки, которые сейчас идут: { d: плейлист, end: докуда в нём уже есть буфер }; null: ещё не известны или поток живой
      const lanes = () => {
        const l = hls && hls.levels[o.level()], main = l && l.details, t = hls && (hls.audioTracks || [])[hls.audioTrack];
        const buf = main && hls.mainForwardBufferInfo, apart = !!(t && t.url);
        if (!buf || main.live || (apart && !t.details)) return null;
        const out = [{ d: main, end: buf.end }];
        if (apart) out.push({ d: t.details, end: (hls.audioForwardBufferInfo || buf).end });
        return out;
      };
      // до какой секунды дорожка есть на диске без дыр, начиная с from
      const reach = (lane, from) => {
        for (let at = from; ;) {
          let next = at;
          for (const e of index.values()) if (e.lane === lane && e.start <= at + 0.5 && e.end > next) next = e.end;
          if (next === at) return at;
          at = next;
        }
      };
      // оборвать свои куски; те, которых уже ждёт сам плеер, только при all
      const stop = (all) => { for (const [k, j] of jobs) if (all || !j.join.length) { tick(); jobs.delete(k); j.ctl.abort(); j.fail(); } };
      const drop = (key) => {
        const e = index.get(key);
        if (!e) return;
        index.delete(key); total -= e.bytes;
        db.del(key).catch(() => {});
      };
      const clear = () => { stop(true); for (const k of index.keys()) drop(k); skip.clear(); fails = 0; until = 0; };
      const keep = (key, e, blob) => {
        e.blob = blob; index.set(key, e); total += e.bytes;
        db.set(key, blob).then(() => { delete e.blob; }, (err) => { farDead = true; log('запас на диске:', err && err.name); clear(); });
      };

      async function get(f, key, lane) {
        const ctl = new AbortController(), stats = { loaded: 0, total: 0, loading: { start: performance.now(), first: 0, end: 0 } };
        let ok, fail, stall = 0;
        const promise = new Promise((a, b) => { ok = a; fail = b; });
        promise.catch(() => {});
        const me = { ctl, stats, promise, fail, join: [] };     // join: stats загрузчиков hls.js, ждущих этот же кусок
        tick(); jobs.set(key, me);
        const alive = () => { clearTimeout(stall); stall = setTimeout(() => ctl.abort(), FAR_STALL); };
        try {
          alive();
          const br = f.byteRange;
          const r = await W.fetch(f.url, { signal: ctl.signal, credentials: 'omit', cache: 'no-store', headers: br.length ? { Range: 'bytes=' + br[0] + '-' + (br[1] - 1) } : {} });
          if (!r.ok) throw { code: r.status };
          stats.loading.first = performance.now();
          stats.total = +r.headers.get('content-length') || 0;
          const parts = [], reader = r.body.getReader();
          for (;;) {
            const x = await reader.read();
            if (x.done) break;
            alive();
            parts.push(x.value); stats.loaded += x.value.length; done += x.value.length;
            for (const s of me.join) { s.loaded = stats.loaded; s.total = stats.total; s.loading.first = stats.loading.first; }
          }
          if (jobs.get(key) !== me) return;
          if (!stats.loaded) throw {};
          stats.loading.end = performance.now();
          tick(); jobs.delete(key); fails = 0;
          o.alive(f.type);
          measure();
          hls.abrController.answered(f, stats);
          const blob = new Blob(parts);
          keep(key, { lane, start: f.start, end: f.end, bytes: blob.size }, blob);
          ok(blob);
          pump(true);
        } catch (e) {
          if (jobs.get(key) !== me) return;      // оборвали сами: канал понадобился плееру или кусок больше не нужен
          tick(); jobs.delete(key); fail(e);
          const code = (e && e.code) || 0;
          if (code === 404 || code === 410) { skip.add(key); pump(true); return; }
          until = performance.now() + 1000 * (code === 401 || code === 403 || code === 429 ? 30 : FAR_PAUSES[Math.min(fails, 2)]);
          fails++;
        } finally { clearTimeout(stall); }
      }

      // chain: только что закончили свой кусок, hls.js всё это время ничего не просил
      async function pump(chain) {
        if (farDead || !hls || farGoal() <= FAR_OFF) return;
        if (!db) { db = await farOpen(); return; }
        const v = S.video, now = performance.now();
        if (o.hold() || !S.played || S.cold || live.size || now < until || (!chain && now - idleAt < FAR_IDLE) || total >= FAR_CAP) return;
        const all = lanes();
        if (!all) return;
        const edge = v.currentTime + farGoal() * Math.max(0.25, v.playbackRate || 1);
        // линия едва тянет фильм: один кусок целиком полезнее двух половинок
        const n = hls.bandwidthEstimate > 2 * hls.levels[o.level()].bitrate ? farStreams() : 1;
        while (jobs.size < n) {
          const next = pick(all, edge, now);
          if (!next) return;
          get(next.f, next.key, next.lane);
        }
      }
      // самый ранний кусок, которого ещё нет ни в буфере, ни на диске, ни в закачке
      function pick(all, edge, now) {
        let best = null;
        for (const x of all) {
          const f = x.d.fragments.find((c) => {
            if (c.start < x.end - 0.5 || c.gap || c.encrypted) return false;
            const k = farKey(c.url, c.byteRange[0], c.byteRange[1]);
            return !index.has(k) && !jobs.has(k) && !skip.has(k) && !(now - recent.get(k) < 5000);
          });
          if (f && f.start < edge && (!best || f.start < best.f.start)) best = { f, lane: x.d.url, key: farKey(f.url, f.byteRange[0], f.byteRange[1]) };
        }
        return best;
      }

      // пройденное, слишком дальнее и чужое качество или озвучка не нужны
      function clean() {
        if ((!index.size && !jobs.size) || o.hold()) return;
        if (farGoal() <= FAR_OFF) return clear();
        const t = S.video.currentTime, edge = t + farGoal() * Math.max(0.25, S.video.playbackRate || 1) + FAR_KEEP, all = lanes(), urls = all && all.map((x) => x.d.url);
        for (const [k, e] of index) if (e.end < t - FAR_KEEP || e.start > edge || (urls && !urls.includes(e.lane))) drop(k);
      }

      const far = {
        attach(h) {
          hls = h;
          if (farGoal() > FAR_OFF) farOpen().then((x) => { db = x; });
          timer = setInterval(() => { clean(); pump(false); }, 500);
        },
        destroy() { clearInterval(timer); clear(); live.clear(); hls = null; },
        online() { until = 0; },
        // на сколько секунд фильма диск продолжает буфер hls.js: и видео, и звук вместе
        more() {
          const all = index.size && farGoal() > FAR_OFF && lanes();
          return all ? Math.max(0, Math.min(...all.map((x) => reach(x.d.url, x.end))) - all[0].end) : 0;
        },
        // bytes: всё принятое из сети за фильм; busy: что-то качается; stalled: своя загрузка сорвалась и ждёт повтора
        net() { return { bytes: bytes(), busy: live.size > 0 || jobs.size > 0, stalled: fails > 0, streams: jobs.size }; },
        // запас сам качает куски наперёд
        busyWith: () => !farDead && !!db && farGoal() > FAR_OFF && !!S.played,
        // байты куска для чистки звука: с диска или из идущей закачки; null: здесь его нет
        take(f) {
          const key = farKey(f.url, f.byteRange[0], f.byteRange[1]), job = jobs.get(key), e = index.get(key);
          const got = job ? job.promise : e && (e.blob || db.get(key));
          return Promise.resolve(got || null).then((b) => (b ? b.arrayBuffer() : null), () => null);
        },
        // загрузчик для hls.js: сначала диск (или кусок, который качаем прямо сейчас), потом придержка «только подготовка», потом сеть
        loader(Base, gate) {
          const join = (c, s) => {
            const key = farKey(c.url, c.rangeStart, c.rangeEnd), job = jobs.get(key);
            if (job) {
              s.joined = true; s.loading.start = job.stats.loading.start; s.loading.first = job.stats.loading.first; s.loaded = job.stats.loaded; s.total = job.stats.total;
              job.join.push(s);
              return job.promise;
            }
            const e = index.get(key);
            if (!e) return null;
            if (e.blob) return Promise.resolve(e.blob);
            return db.get(key).then((b) => b || Promise.reject(new Error('нет на диске'))).catch((err) => { drop(key); throw err; });
          };
          const left = (l) => { if (!live.has(l)) return; tick(); live.delete(l); done += l.stats.loaded; if (!live.size) idleAt = performance.now(); };
          const unjoin = (s) => { for (const j of jobs.values()) j.join = j.join.filter((x) => x !== s); };
          return class extends Base {
            load(c, conf, cb) {
              const s = this.stats, found = join(c, s);
              if (!found) { this.fromNet(c, conf, cb); return; }
              this.context = c; this.config = conf; this.callbacks = cb; this.wait = found;
              s.far = true;
              if (!s.loading.start) s.loading.start = performance.now();
              found.then((b) => b.arrayBuffer()).then((data) => {
                if (this.wait !== found) return;
                this.wait = null;
                s.loaded = s.total = data.byteLength;
                s.loading.end = performance.now(); s.loading.first = s.loading.first || s.loading.end;
                cb.onSuccess({ url: c.url, data, code: 200 }, s, c, null);
              }, () => {
                if (this.wait !== found) return;
                // не вышло: обычный путь, как будто диска не было
                this.wait = this.callbacks = null;
                s.far = s.joined = false; s.loaded = s.total = 0; s.loading.start = s.loading.first = 0;
                this.fromNet(c, conf, cb);
              });
            }
            fromNet(c, conf, cb) {
              if (gate.held()) { this.go = () => { this.go = null; this.fromNet(c, conf, cb); }; gate.waiting(this); return; }
              stop();     // канал нужен плееру
              tick(); live.add(this);
              const own = {};
              for (const k in cb) own[k] = k === 'onProgress' ? cb[k] : (...a) => {
                left(this);
                // плеер скачал сам: сеть есть, свою паузу после сбоя не досиживаем
                if (k === 'onSuccess') {
                  fails = until = 0; recent.set(farKey(c.url, c.rangeStart, c.rangeEnd), performance.now());
                  const t = this.stats.loading;
                  if (t.first - t.start < FAR_CACHE) restart(); else measure();     // ответ сразу: это кэш браузера, а не сеть
                }
                cb[k](...a);
              };
              super.load(c, conf, own);
            }
            abort() {
              this.go = null;
              if (this.wait) { this.wait = null; this.stats.aborted = true; unjoin(this.stats); }
              super.abort();
              left(this);
            }
            destroy() {
              this.go = null;
              if (this.wait) { this.wait = null; unjoin(this.stats); }
              left(this);
              super.destroy();
            }
          };
        },
      };
      return far;
    }

    // ---------- пропуск: решение ----------
    // Метка: { kind: 'intro'|'recap'|'outro'|'preview'|'scene', start, end (секунды), len (длина версии, 0: неизвестна), sure }.
    // sure: пропускать самим можно. versions — запись из skip.json (формат в tools/skipdb/build.py).
    // lengths — длины нашей серии: первая video.duration, дальше длина звуковой дорожки и конец звука; версии хватает любой из них
    const skipOff = (len, lengths) => Math.min(...lengths.map((l) => Math.abs(len - l)));
    function pickMarks(versions, lengths) {
      const duration = lengths[0];
      const KIND = ['intro', 'recap', 'outro', 'preview', 'scene'], best = {};
      for (const v of Array.isArray(versions) ? versions : []) {
        if (!Array.isArray(v)) continue;
        const len = v[0] / 10 || 0;
        for (let i = 1; i + 2 < v.length; i += 3) {
          const kind = KIND[v[i] % 8], start = v[i + 1] / 10, end = v[i + 2] / 10;
          if (!kind || !(start >= 0 && end > start && start < duration - 1)) continue;
          const off = skipOff(len, lengths), agree = v[i] >= 8;
          // своя версия → базы сошлись без длины → длина неизвестна → чужая версия (чем ближе, тем лучше)
          const rank = len && off <= 3 ? 0 : !len && agree ? 1 : !len ? 2 : 3 + off;
          if (!best[kind] || rank < best[kind].rank) best[kind] = { rank, marks: [] };
          // other: метки от версии другой длины
          if (rank === best[kind].rank) best[kind].marks.push({ kind, start, end: Math.min(end, duration), len, sure: rank < 2, src: 'base', other: rank >= 3 });
        }
      }
      return Object.values(best).flatMap((x) => x.marks).sort((a, b) => a.start - b.start);
    }

    // найденное по звуку заменяет неточное из базы; точное из базы сильнее
    function withHeard(marks, heard) {
      const sure = (kind) => marks.some((m) => m.kind === kind && m.sure);
      const add = heard.filter((h) => !sure(h.kind)).map((h) => ({ ...h, src: 'heard' }));
      return [...marks.filter((m) => !add.some((h) => h.kind === m.kind)), ...add].sort((a, b) => a.start - b.start);
    }

    // метки человека. user: { eps: { серия: { вид: [[начало, конец, было?]] } }, shift: { вид: [сдвиг начала, сдвиг конца] } }.
    // Правка серии заменяет все метки своего вида (пустой список: метку убрали); остальное из базы и по звуку двигает сдвиг сезона.
    // was: где метка стояла у источника, по нему считается сдвиг
    const tenth = (t) => Math.round(t * 10) / 10;
    function withUser(marks, user, ep, duration) {
      const own = (user && user.eps && user.eps[ep]) || {}, shift = (user && user.shift) || {};
      const fit = (start, end) => {
        const a = Math.min(Math.max(0, start), duration - 1);
        return { start: a, end: Math.min(duration, Math.max(end, a + 1)) };
      };
      const out = marks.filter((m) => !own[m.kind]).map((m) => {
        const d = shift[m.kind], was = [m.start, m.end];
        return d ? { ...m, ...fit(tenth(m.start + d[0]), tenth(m.end + d[1])), was, moved: true } : { ...m, was };
      });
      for (const kind in own) {
        for (const [start, end, was] of own[kind]) if (start < duration - 1) out.push({ kind, ...fit(start, end), len: 0, sure: true, src: 'user', was });
      }
      return out.sort((a, b) => a.start - b.start);
    }

    // «2:22,5», «1:02:03», «142» -> секунды; NaN: не понял
    function parseTime(text) {
      const p = String(text).trim().split(':');
      const ok = p.length <= 3 && p.every((x, i) => (i === p.length - 1 ? /^\d{1,5}([.,]\d+)?$/ : /^\d{1,3}$/).test(x) && (!i || parseInt(x, 10) < 60));
      return ok ? tenth(p.reduce((a, x) => a * 60 + Number(x.replace(',', '.')), 0)) : NaN;
    }

    // стоит ли искать конец звука: ни одна версия не подошла, но есть короче видео на 3–120 с
    function skipShorter(versions, lengths) {
      const lens = (Array.isArray(versions) ? versions : []).map((v) => v[0] / 10).filter(Boolean);
      return !lens.some((len) => skipOff(len, lengths) <= 3) && lens.some((len) => lengths[0] - len > 3 && lengths[0] - len <= 120);
    }

    // фильм: пора ли предупредить «после титров будет сцена». after: 0…3 из after-credits-imdb.json
    const SKIP_CREDITS = 360;   // нет метки титров: считаем ими последние 6 минут
    function afterNote({ marks, duration, time, after }) {
      const o = marks.find((m) => m.kind === 'outro');
      if (o && marks.some((m) => m.kind === 'scene' && m.start >= o.start - 1)) return null;   // есть кнопка «К сцене после титров»
      if (time < (o ? o.start : duration - SKIP_CREDITS)) return null;
      return 'Не выключайте: ' + (after === 1 ? 'в титрах есть сцена' : after === 2 ? 'после титров есть сцена' : 'ещё будет сцена');
    }

    // in: { marks, duration, time, entry: как попали в метку ('play' | 'start' | 'seek'), paused, serial, hasNext, after: как в afterNote, kept: Set id,
    //       prefs: { intro, recap: 'auto'|'button'|'off', outro: 'next'|'button'|'off', autoNext } }
    // out: null | { act: 'jump' | 'next', auto, label, id, from, to } (auto false: только кнопка)
    // сколько секунд предупреждать перед прыжком: настройка, но не дольше трети оставшегося отрезка (с учётом скорости);
    // меньше полусекунды: сразу
    function skipLead(d, wanted, time, rate) {
      const lead = Math.min(wanted, (d.to - time) / rate / 3);
      return lead >= 0.5 ? lead : 0;
    }

    function skipDecide({ marks, duration, time, entry, paused, serial, hasNext, after, kept, prefs }) {
      const free = entry !== 'seek' && !paused;
      const inside = (m) => time >= m.start && time < m.end - 1;
      const jump = (label, id, from, to, auto) => ({ act: 'jump', auto: auto && free && !kept.has(id), label, id, from, to });
      if (serial) {
        // пересказ и заставка подряд — один прыжок, если с ними поступают одинаково
        const blocks = [];
        for (const m of marks) {
          if ((m.kind !== 'intro' && m.kind !== 'recap') || prefs[m.kind] === 'off') continue;
          const auto = m.sure && prefs[m.kind] === 'auto', last = blocks[blocks.length - 1];
          if (last && last.auto === auto && m.start - last.end <= 3) { last.end = Math.max(last.end, m.end); last.intro = last.intro || m.kind === 'intro'; }
          else blocks.push({ start: m.start, end: m.end, auto, intro: m.kind === 'intro' });
        }
        const b = blocks.find(inside);
        if (b) return jump(b.intro ? 'Пропустить заставку' : 'Пропустить пересказ', (b.intro ? 'intro' : 'recap') + Math.round(b.start), b.start, b.end, b.auto);
      }
      const o = marks.find((m) => m.kind === 'outro' && time >= m.start && time < m.end);
      if (!o) return null;
      const scene = marks.find((m) => m.kind === 'scene' && m.start >= o.start - 1);
      const id = 'outro' + Math.round(o.start);
      if (prefs.outro === 'off') return null;
      const auto = o.sure && prefs.outro === 'next';
      // метки сцен в базах всегда без длины версии, поэтому решает надёжность титров
      if (scene) return time < scene.start - 1 ? jump('К сцене после титров', id, o.start, scene.start, auto) : null;
      // фильм без метки сцены: титры трогаем, только если сцена точно за ними, а не внутри
      if (!serial) return after === 2 && duration - o.end > 5 ? jump('К сцене после титров', id, o.start, o.end, auto) : null;
      // после титров остаётся ещё фильм (и это не анонс): только титры, серию не бросаем. Считаем по длине версии метки
      const full = o.len || duration;
      const preview = marks.some((m) => m.kind === 'preview' && m.start >= o.start - 1 && m.start <= o.end + 5 && full - m.end <= 5);
      if (full - o.end > 5 && !preview) return jump('Пропустить титры', id, o.start, o.end, auto);
      return hasNext ? { act: 'next', auto: auto && prefs.autoNext && free && !kept.has(id), label: 'Следующая серия', id, from: o.start, to: o.end } : null;
    }

    // ---------- Worker из blob ----------
    // end() останавливает Worker и освобождает адрес
    function blobWorker(code) {
      const url = W.URL.createObjectURL(new W.Blob([code], { type: 'text/javascript' })), worker = new W.Worker(url);
      return { worker, end() { worker.terminate(); W.URL.revokeObjectURL(url); } };
    }

    // ---------- пропуск: база меток ----------
    // Без GM: raw.githubusercontent отдаёт CORS *. Файл качается раз в неделю целиком, на серию читается одна запись.
    const SKIP_DATA = "https://raw.githubusercontent.com/rikilucy7/makeover/main/data/", SKIP_AGE = 7 * 864e5, SKIP_RETRY = 36e5;
    const skipStore = rikiIdb('riki-skip');

    // разбор недоверенного файла -> пары [ключ, запись]; негодное отбрасывается, не тот файл — ошибка
    function skipPack(text) {
      const d = JSON.parse(text), titles = d && d.v === 1 && d.t, out = [];
      const num = (x) => Number.isInteger(x) && x >= 0 && x <= 864000;
      const version = (v) => Array.isArray(v) && v.length >= 4 && v.length % 3 === 1 && v.length <= 61 && v.every(num);
      for (const id in (typeof titles === 'object' && titles) || {}) {
        if (!/^\d{5,10}$/.test(id)) continue;
        const rec = {};
        for (const ep in titles[id]) {
          const list = titles[id][ep];
          if (/^\d{1,3}\.\d{1,4}$/.test(ep) && Array.isArray(list)) rec[ep] = list.filter(version).slice(0, 20);
        }
        out.push(['tt' + id, rec]);
      }
      if (!out.length) throw new Error('skip.json не разобран');
      return out;
    }

    // сцены после титров (другая лицензия, поэтому отдельный файл) -> пары ['after:tt…', 0…3]
    function afterPack(text) {
      const d = JSON.parse(text), films = d && d.v === 1 && d.f;
      return Object.entries(typeof films === 'object' && films ? films : {}).filter(([id, n]) => /^\d{5,10}$/.test(id) && [0, 1, 2, 3].includes(n)).map(([id, n]) => ['after:tt' + id, n]);
    }

    // тело Worker: большой файл не трогает страницу, где идёт фильм
    async function skipJob(base) {
      const get = async (name) => {
        const r = await fetch(base + name, { cache: 'no-cache' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.text();
      };
      try {
        const entries = skipPack(await get('skip.json'));
        try { entries.push(...afterPack(await get('after-credits-imdb.json'))); } catch (e) { /* без него метки всё равно нужны *∕ }
        entries.push(['meta', { at: Date.now() }]);
        await rikiIdb('riki-skip').replace(entries);
        postMessage('');
      } catch (e) { postMessage(String((e && e.message) || e)); }
    }
    function skipWorker() {
      const code = 'const rikiIdb = ' + rikiIdb + ';\n' + skipPack + '\n' + afterPack + '\n(' + skipJob + ')(' + JSON.stringify(SKIP_DATA) + ');';
      return new Promise((ok, fail) => {
        const job = blobWorker(code);
        const end = (err) => { job.end(); if (err) fail(new Error(err)); else ok(); };
        job.worker.onmessage = (e) => end(e.data);
        job.worker.onerror = (e) => end(e.message || 'Worker не запустился');
      });
    }

    // обновить, если пора; true: в хранилище свежий файл. Ошибки молчат: без меток плеер работает как раньше
    let skipBusy = null;
    function skipUpdate() {
      return skipBusy || (skipBusy = (async () => {
        const meta = (await skipStore.get('meta')) || {}, now = Date.now();
        if (now - (meta.at || 0) < SKIP_AGE || now - (meta.tried || 0) < SKIP_RETRY) return false;
        await skipStore.set('meta', { ...meta, tried: now });
        await skipWorker();
        return true;
      })().catch((e) => { log('метки пропуска:', e && e.message); return false; }).finally(() => { skipBusy = null; }));
    }
    const skipGet = (imdb, ep) => skipStore.get(imdb).then((r) => (r && r[ep]) || null).catch(() => null);
    const skipAfter = (imdb) => skipStore.get('after:' + imdb).then((n) => n ?? null).catch(() => null);

    // ---------- куски ----------
    const joinBytes = (list) => {
      const out = new Uint8Array(list.reduce((n, x) => n + x.length, 0));
      let at = 0;
      for (const x of list) { out.set(x, at); at += x.length; }
      return out;
    };
    // MPEG-TS -> поток из пакетов PES без заголовков: номера потоков с (id & mask) === kind (звук ADTS: 0xE0 и 0xC0, видео: 0xF0 и 0xE0)
    function pesFromTs(ts, mask, stream) {
      const out = [];
      let pid = -1;
      for (let p = 0; p + 188 <= ts.length; p += 188) {
        const first = ts[p + 1] & 0x40, id = ((ts[p + 1] & 0x1f) << 8) | ts[p + 2], kind = (ts[p + 3] >> 4) & 3;
        if (!(kind & 1)) continue;   // в пакете только служебное поле
        let at = p + 4 + (kind & 2 ? ts[p + 4] + 1 : 0);
        if (first && ts[at] === 0 && ts[at + 1] === 0 && ts[at + 2] === 1 && (ts[at + 3] & mask) === stream) { pid = id; at += 9 + ts[at + 8]; } else if (first && id === pid) pid = -1;
        if (id === pid) out.push(ts.subarray(at, p + 188));
      }
      return joinBytes(out);
    }
    // fMP4 склеивается с init, из TS достаётся ADTS, готовый .aac отдаётся как есть
    const decodableAudio = (bytes, init) => (init ? joinBytes([init, bytes]) : bytes[0] === 0x47 && bytes[188] === 0x47 ? pesFromTs(bytes, 0xe0, 0xc0) : bytes);

    // ---------- плейлист звука чужой или своей серии ----------
    const hlsAttrs = (line) => Object.fromEntries([...line.slice(line.indexOf(':') + 1).matchAll(/([A-Z0-9-]+)=("[^"]*"|[^,]*)/g)].map((m) => [m[1], m[2].replace(/"/g, '')]));
    // дорожки самой лёгкой группы AAC из главного плейлиста: [{ name, url }]; AC-3 браузер не декодирует
    function hlsAudioTracks(text) {
      const lines = text.split(/\r?\n/), tracks = lines.filter((l) => l.startsWith('#EXT-X-MEDIA:')).map(hlsAttrs).filter((a) => a.TYPE === 'AUDIO' && a.URI);
      const streams = lines.filter((l) => l.startsWith('#EXT-X-STREAM-INF:')).map(hlsAttrs).filter((a) => a.AUDIO);
      const light = streams.filter((a) => !a.CODECS || /mp4a\.40/i.test(a.CODECS)).sort((a, b) => a.BANDWIDTH - b.BANDWIDTH)[0];
      if (streams.length && !light) return [];
      const group = tracks.filter((a) => !light || a['GROUP-ID'] === light.AUDIO);
      return (group.length ? group : tracks).filter((a) => !/ac-?3/i.test(a.NAME || '')).map((a) => ({ name: a.NAME || '', url: a.URI }));
    }
    // плейлист дорожки -> { seconds, parts } как у engine.audioList; null: зашифрован или пуст
    function hlsParts(text, base) {
      const parts = [];
      let at = 0, seconds = 0, range = null, init = null, next = 0;
      const abs = (u) => new URL(u, base).href;
      const bytes = (s) => { const [n, from] = s.split('@').map(Number), a = Number.isFinite(from) ? from : next; next = a + n; return [a, a + n]; };
      for (const line of text.split(/\r?\n/)) {
        if (line.startsWith('#EXT-X-KEY:') && !line.includes('METHOD=NONE')) return null;
        if (line.startsWith('#EXTINF:')) seconds = parseFloat(line.slice(8)) || 0;
        else if (line.startsWith('#EXT-X-BYTERANGE:')) range = bytes(line.slice(17));
        else if (line.startsWith('#EXT-X-MAP:')) { const a = hlsAttrs(line); init = { url: abs(a.URI), range: a.BYTERANGE ? bytes(a.BYTERANGE) : null }; }
        else if (line && !line.startsWith('#')) { parts.push({ url: abs(line.trim()), range, init, at, seconds }); at += seconds; range = null; }
      }
      return parts.length ? { seconds: at, parts } : null;
    }
    // { text, url }: url после перенаправлений, от него считаются относительные
    async function hlsText(url, signal) {
      const r = await fetch(url, { signal });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return { text: await r.text(), url: r.url || url };
    }
    // { url, range: [с, по) | пусто }
    async function hlsBytes({ url, range }, signal) {
      const r = await fetch(url, { signal, headers: range && range.length ? { Range: 'bytes=' + range[0] + '-' + (range[1] - 1) } : {} });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      return new Uint8Array(await r.arrayBuffer());
    }
    // сколько байт в куске, не качая его
    async function hlsSize(part, signal) {
      if (part.range) return part.range[1] - part.range[0];
      const head = await fetch(part.url, { method: 'HEAD', signal }).catch(() => null);
      let n = head && head.ok ? +head.headers.get('content-length') : 0;
      if (!n) {
        const r = await fetch(part.url, { headers: { Range: 'bytes=0-0' }, signal });
        n = +(/\/(\d+)/.exec(r.headers.get('content-range') || '') || [])[1];
        if (r.body) r.body.cancel();
      }
      return n || Infinity;
    }
    // дорожка для поиска: { name, seconds, parts } или null. С именем name, если есть, иначе самая лёгкая по куску из середины;
    // bad: имена, которые декодер не взял
    async function hlsAudioPick(master, name, bad, signal) {
      const m = await hlsText(master, signal), tracks = hlsAudioTracks(m.text).filter((t) => !bad.has(t.name));
      const same = tracks.find((t) => t.name === name), pool = same ? [same] : tracks;
      let best = null, rate = Infinity;
      for (const t of pool) {
        const p = await hlsText(new URL(t.url, m.url).href, signal), list = hlsParts(p.text, p.url);
        if (!list) continue;
        const mid = list.parts[list.parts.length >> 1], x = pool.length > 1 ? await hlsSize(mid, signal) / mid.seconds : 0;
        if (!best || x < rate) { best = { name: t.name, ...list }; rate = x; }
      }
      return best;
    }

    // part: { url, range: [с, по) | пусто, init: такой же объект | null }; spent(байт) — сколько скачано
    async function hlsAudio(part, ctx, signal, spent) {
      const get = async (x) => {
        const bytes = await hlsBytes(x, signal);
        if (spent) spent(bytes.length);
        return bytes;
      };
      const bytes = await get(part), init = part.init && await get(part.init);
      return ctx.decodeAudioData(decodableAudio(bytes, init).buffer);
    }

// уходит в Worker текстом функции: await df(байты wasm), потом df.df_create(модель, 100) и df.df_process_frame
function voiceGlue() {
let wasm_bindgen;
(function() {
    const __exports = {};
    let script_src;
    if (typeof document !== 'undefined' && document.currentScript !== null) {
        script_src = new URL(document.currentScript.src, location.href).toString();
    }
    let wasm = undefined;
    const heap = new Array(128).fill(undefined);
    heap.push(undefined, null, true, false);
function getObject(idx) { return heap[idx]; }
let heap_next = heap.length;
function dropObject(idx) {
    if (idx < 132) return;
    heap[idx] = heap_next;
    heap_next = idx;
}
function takeObject(idx) {
    const ret = getObject(idx);
    dropObject(idx);
    return ret;
}
const cachedTextDecoder = (typeof TextDecoder !== 'undefined' ? new TextDecoder('utf-8', { ignoreBOM: true, fatal: true }) : { decode: () => { throw Error('TextDecoder not available') } } );
if (typeof TextDecoder !== 'undefined') { cachedTextDecoder.decode(); };
let cachedUint8Memory0 = null;
function getUint8Memory0() {
    if (cachedUint8Memory0 === null || cachedUint8Memory0.byteLength === 0) {
        cachedUint8Memory0 = new Uint8Array(wasm.memory.buffer);
    }
    return cachedUint8Memory0;
}
function getStringFromWasm0(ptr, len) {
    ptr = ptr >>> 0;
    return cachedTextDecoder.decode(getUint8Memory0().subarray(ptr, ptr + len));
}
function addHeapObject(obj) {
    if (heap_next === heap.length) heap.push(heap.length + 1);
    const idx = heap_next;
    heap_next = heap[idx];
    heap[idx] = obj;
    return idx;
}
let WASM_VECTOR_LEN = 0;
function passArray8ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 1, 1) >>> 0;
    getUint8Memory0().set(arg, ptr / 1);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}
__exports.df_create = function(model_bytes, atten_lim) {
    const ptr0 = passArray8ToWasm0(model_bytes, wasm.__wbindgen_export_0);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.df_create(ptr0, len0, atten_lim);
    return ret >>> 0;
};
__exports.df_get_frame_length = function(st) {
    const ret = wasm.df_get_frame_length(st);
    return ret >>> 0;
};
__exports.df_set_atten_lim = function(st, lim_db) {
    wasm.df_set_atten_lim(st, lim_db);
};
__exports.df_set_post_filter_beta = function(st, beta) {
    wasm.df_set_post_filter_beta(st, beta);
};
let cachedFloat32Memory0 = null;
function getFloat32Memory0() {
    if (cachedFloat32Memory0 === null || cachedFloat32Memory0.byteLength === 0) {
        cachedFloat32Memory0 = new Float32Array(wasm.memory.buffer);
    }
    return cachedFloat32Memory0;
}
function passArrayF32ToWasm0(arg, malloc) {
    const ptr = malloc(arg.length * 4, 4) >>> 0;
    getFloat32Memory0().set(arg, ptr / 4);
    WASM_VECTOR_LEN = arg.length;
    return ptr;
}
__exports.df_process_frame = function(st, input) {
    const ptr0 = passArrayF32ToWasm0(input, wasm.__wbindgen_export_0);
    const len0 = WASM_VECTOR_LEN;
    const ret = wasm.df_process_frame(st, ptr0, len0);
    return takeObject(ret);
};
function handleError(f, args) {
    try {
        return f.apply(this, args);
    } catch (e) {
        wasm.__wbindgen_export_1(addHeapObject(e));
    }
}
const DFStateFinalization = (typeof FinalizationRegistry === 'undefined')
    ? { register: () => {}, unregister: () => {} }
    : new FinalizationRegistry(ptr => wasm.__wbg_dfstate_free(ptr >>> 0));
class DFState {
    __destroy_into_raw() {
        const ptr = this.__wbg_ptr;
        this.__wbg_ptr = 0;
        DFStateFinalization.unregister(this);
        return ptr;
    }
    free() {
        const ptr = this.__destroy_into_raw();
        wasm.__wbg_dfstate_free(ptr);
    }
}
__exports.DFState = DFState;
async function __wbg_load(module, imports) {
    if (typeof Response === 'function' && module instanceof Response) {
        if (typeof WebAssembly.instantiateStreaming === 'function') {
            try {
                return await WebAssembly.instantiateStreaming(module, imports);
            } catch (e) {
                if (module.headers.get('Content-Type') != 'application/wasm') {
                    console.warn("`WebAssembly.instantiateStreaming` failed because your server does not serve wasm with `application/wasm` MIME type. Falling back to `WebAssembly.instantiate` which is slower. Original error:\n", e);
                } else {
                    throw e;
                }
            }
        }
        const bytes = await module.arrayBuffer();
        return await WebAssembly.instantiate(bytes, imports);
    } else {
        const instance = await WebAssembly.instantiate(module, imports);
        if (instance instanceof WebAssembly.Instance) {
            return { instance, module };
        } else {
            return instance;
        }
    }
}
function __wbg_get_imports() {
    const imports = {};
    imports.wbg = {};
    imports.wbg.__wbindgen_object_drop_ref = function(arg0) {
        takeObject(arg0);
    };
    imports.wbg.__wbg_crypto_566d7465cdbb6b7a = function(arg0) {
        const ret = getObject(arg0).crypto;
        return addHeapObject(ret);
    };
    imports.wbg.__wbindgen_is_object = function(arg0) {
        const val = getObject(arg0);
        const ret = typeof(val) === 'object' && val !== null;
        return ret;
    };
    imports.wbg.__wbg_process_dc09a8c7d59982f6 = function(arg0) {
        const ret = getObject(arg0).process;
        return addHeapObject(ret);
    };
    imports.wbg.__wbg_versions_d98c6400c6ca2bd8 = function(arg0) {
        const ret = getObject(arg0).versions;
        return addHeapObject(ret);
    };
    imports.wbg.__wbg_node_caaf83d002149bd5 = function(arg0) {
        const ret = getObject(arg0).node;
        return addHeapObject(ret);
    };
    imports.wbg.__wbindgen_is_string = function(arg0) {
        const ret = typeof(getObject(arg0)) === 'string';
        return ret;
    };
    imports.wbg.__wbg_require_94a9da52636aacbf = function() { return handleError(function () {
        const ret = module.require;
        return addHeapObject(ret);
    }, arguments) };
    imports.wbg.__wbindgen_is_function = function(arg0) {
        const ret = typeof(getObject(arg0)) === 'function';
        return ret;
    };
    imports.wbg.__wbindgen_string_new = function(arg0, arg1) {
        const ret = getStringFromWasm0(arg0, arg1);
        return addHeapObject(ret);
    };
    imports.wbg.__wbg_msCrypto_0b84745e9245cdf6 = function(arg0) {
        const ret = getObject(arg0).msCrypto;
        return addHeapObject(ret);
    };
    imports.wbg.__wbg_randomFillSync_290977693942bf03 = function() { return handleError(function (arg0, arg1) {
        getObject(arg0).randomFillSync(takeObject(arg1));
    }, arguments) };
    imports.wbg.__wbg_getRandomValues_260cc23a41afad9a = function() { return handleError(function (arg0, arg1) {
        getObject(arg0).getRandomValues(getObject(arg1));
    }, arguments) };
    imports.wbg.__wbg_newnoargs_e258087cd0daa0ea = function(arg0, arg1) {
        const ret = new Function(getStringFromWasm0(arg0, arg1));
        return addHeapObject(ret);
    };
    imports.wbg.__wbg_call_27c0f87801dedf93 = function() { return handleError(function (arg0, arg1) {
        const ret = getObject(arg0).call(getObject(arg1));
        return addHeapObject(ret);
    }, arguments) };
    imports.wbg.__wbindgen_object_clone_ref = function(arg0) {
        const ret = getObject(arg0);
        return addHeapObject(ret);
    };
    imports.wbg.__wbg_self_ce0dbfc45cf2f5be = function() { return handleError(function () {
        const ret = self.self;
        return addHeapObject(ret);
    }, arguments) };
    imports.wbg.__wbg_window_c6fb939a7f436783 = function() { return handleError(function () {
        const ret = window.window;
        return addHeapObject(ret);
    }, arguments) };
    imports.wbg.__wbg_globalThis_d1e6af4856ba331b = function() { return handleError(function () {
        const ret = globalThis.globalThis;
        return addHeapObject(ret);
    }, arguments) };
    imports.wbg.__wbg_global_207b558942527489 = function() { return handleError(function () {
        const ret = global.global;
        return addHeapObject(ret);
    }, arguments) };
    imports.wbg.__wbindgen_is_undefined = function(arg0) {
        const ret = getObject(arg0) === undefined;
        return ret;
    };
    imports.wbg.__wbg_call_b3ca7c6051f9bec1 = function() { return handleError(function (arg0, arg1, arg2) {
        const ret = getObject(arg0).call(getObject(arg1), getObject(arg2));
        return addHeapObject(ret);
    }, arguments) };
    imports.wbg.__wbg_buffer_12d079cc21e14bdb = function(arg0) {
        const ret = getObject(arg0).buffer;
        return addHeapObject(ret);
    };
    imports.wbg.__wbg_newwithbyteoffsetandlength_aa4a17c33a06e5cb = function(arg0, arg1, arg2) {
        const ret = new Uint8Array(getObject(arg0), arg1 >>> 0, arg2 >>> 0);
        return addHeapObject(ret);
    };
    imports.wbg.__wbg_new_63b92bc8671ed464 = function(arg0) {
        const ret = new Uint8Array(getObject(arg0));
        return addHeapObject(ret);
    };
    imports.wbg.__wbg_set_a47bac70306a19a7 = function(arg0, arg1, arg2) {
        getObject(arg0).set(getObject(arg1), arg2 >>> 0);
    };
    imports.wbg.__wbg_newwithbyteoffsetandlength_4a659d079a1650e0 = function(arg0, arg1, arg2) {
        const ret = new Float32Array(getObject(arg0), arg1 >>> 0, arg2 >>> 0);
        return addHeapObject(ret);
    };
    imports.wbg.__wbg_new_9efabd6b6d2ce46d = function(arg0) {
        const ret = new Float32Array(getObject(arg0));
        return addHeapObject(ret);
    };
    imports.wbg.__wbg_newwithlength_e9b4878cebadb3d3 = function(arg0) {
        const ret = new Uint8Array(arg0 >>> 0);
        return addHeapObject(ret);
    };
    imports.wbg.__wbg_subarray_a1f73cd4b5b42fe1 = function(arg0, arg1, arg2) {
        const ret = getObject(arg0).subarray(arg1 >>> 0, arg2 >>> 0);
        return addHeapObject(ret);
    };
    imports.wbg.__wbindgen_throw = function(arg0, arg1) {
        throw new Error(getStringFromWasm0(arg0, arg1));
    };
    imports.wbg.__wbindgen_memory = function() {
        const ret = wasm.memory;
        return addHeapObject(ret);
    };
    return imports;
}
function __wbg_init_memory(imports, maybe_memory) {
}
function __wbg_finalize_init(instance, module) {
    wasm = instance.exports;
    __wbg_init.__wbindgen_wasm_module = module;
    cachedFloat32Memory0 = null;
    cachedUint8Memory0 = null;
    return wasm;
}
function initSync(module) {
    if (wasm !== undefined) return wasm;
    const imports = __wbg_get_imports();
    __wbg_init_memory(imports);
    if (!(module instanceof WebAssembly.Module)) {
        module = new WebAssembly.Module(module);
    }
    const instance = new WebAssembly.Instance(module, imports);
    return __wbg_finalize_init(instance, module);
}
async function __wbg_init(input) {
    if (wasm !== undefined) return wasm;
    if (typeof input === 'undefined' && typeof script_src !== 'undefined') {
        input = script_src.replace(/\.js$/, '_bg.wasm');
    }
    const imports = __wbg_get_imports();
    if (typeof input === 'string' || (typeof Request === 'function' && input instanceof Request) || (typeof URL === 'function' && input instanceof URL)) {
        input = fetch(input);
    }
    __wbg_init_memory(imports);
    const { instance, module } = await __wbg_load(await input, imports);
    return __wbg_finalize_init(instance, module);
}
wasm_bindgen = Object.assign(__wbg_init, { initSync }, __exports);
})();
return wasm_bindgen;
}

// Функция самодостаточна: в Worker уходит её текст. Всё моно, 48 кГц, Float32Array или Float64Array.
// clean(dub, orig, speech, left, right) -> { out, tail, sure, fit, matched }: dub = [сосед | кусок | сосед], orig то же место оригинала,
// speech речь, найденная сетью в orig; left, right отсчёты соседей. tail: ещё FADE отсчётов после куска, для стыка со следующим.
// fit 0..1: какая доля оригинала узнаётся в озвучке, пока в нём говорят; выше 0,9 речь убрана, ниже дорожки совпадают лишь местами.
// Убирать нечего или дорожки не совпали: matched = false, out и tail как были.
function voiceDsp() {
  const SR = 48000, WIN = 2048, HOP = 512, BINS = WIN / 2 + 1;
  const DOWN = 4, TAPS = 63, FAR = SR / DOWN, LOOK = 6 * SR / DOWN, LOOK_STEP = SR / DOWN, LOOK_FFT = 2 ** 17, LOOK_BAND = [150, 5000], SURE = 8, SAME = 1200;
  const FINE = 8192, FINE_STEP = 1024, NEAR = 1200, FINE_BAND = [200, 6000], JUMP = 3, JUMP_COST = 0.1, LEAP = 12, CALM = 4, TAPS_AT = 16, PHASES = 64;
  const HALF = 12, BAND_MIN = 8, BAND_GROW = 0.1, PASSES = 2, LOUDEST = 8;
  const LOW = 0.05, FULL = 0.5, VOICE = [200, 4000], SAID = [0.3, 0.7], HISS = [3000, 4000], AROUND = 14, BODY = [60, 2000];
  const SHOT = [0.1, 0.4], BEFORE = 40, STILL = 4;
  const TIE = [0.12, 0.25], SILENT = 1e-8, REACH = 64, FADE = 1024;
  const DIRT = [0.08, 3], FLOOR = [0.25, 0.03], TALK = [200, 3000], TALKS = [0.2, 0.6];
  const hann = (n, div) => Float64Array.from({ length: n }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / div));
  const HANN = hann(WIN, WIN), HZ = Float64Array.from({ length: BINS }, (_, k) => k * SR / WIN);
  const clip = (x, lo, hi) => (x < lo ? lo : x > hi ? hi : x);
  const ramp = (x, lo, hi) => clip((x - lo) / (hi - lo), 0, 1);

  // ---------- БПФ ----------
  const tables = new Map();
  function table(n) {
    let t = tables.get(n);
    if (t) return t;
    const rev = new Uint32Array(n), cos = new Float64Array(n / 2), sin = new Float64Array(n / 2);
    for (let i = 1; i < n; i++) rev[i] = (rev[i >> 1] >> 1) | (i & 1 ? n >> 1 : 0);
    for (let i = 0; i < n / 2; i++) { cos[i] = Math.cos(2 * Math.PI * i / n); sin[i] = -Math.sin(2 * Math.PI * i / n); }
    tables.set(n, t = { rev, cos, sin });
    return t;
  }
  function fft(re, im) {
    const n = re.length, { rev, cos, sin } = table(n);
    for (let i = 0; i < n; i++) {
      const j = rev[i];
      if (j > i) { let v = re[i]; re[i] = re[j]; re[j] = v; v = im[i]; im[i] = im[j]; im[j] = v; }
    }
    for (let size = 2; size <= n; size *= 2) {
      const half = size / 2, step = n / size;
      for (let i = 0; i < n; i += size) {
        for (let j = i, k = 0; j < i + half; j++, k += step) {
          const a = re[j + half] * cos[k] - im[j + half] * sin[k], b = re[j + half] * sin[k] + im[j + half] * cos[k];
          re[j + half] = re[j] - a; im[j + half] = im[j] - b;
          re[j] += a; im[j] += b;
        }
      }
    }
  }
  // x длиной до n (дальше нули) -> [re, im] длиной n/2+1
  function rfft(x, n) {
    const m = n / 2, zr = new Float64Array(m), zi = new Float64Array(m), { cos, sin } = table(n);
    for (let i = 0; i < x.length; i++) if (i & 1) zi[i >> 1] = x[i]; else zr[i >> 1] = x[i];
    fft(zr, zi);
    const re = new Float64Array(m + 1), im = new Float64Array(m + 1);
    for (let k = 0; k <= m; k++) {
      const a = k % m, b = (m - k) % m;
      const er = (zr[a] + zr[b]) / 2, ei = (zi[a] - zi[b]) / 2, or = (zi[a] + zi[b]) / 2, oi = (zr[b] - zr[a]) / 2;
      const c = k < m ? cos[k] : -1, s = k < m ? sin[k] : 0;
      re[k] = er + c * or - s * oi; im[k] = ei + c * oi + s * or;
    }
    return [re, im];
  }
  // обратное: мнимые части нулевой и последней клетки не считаются, как в numpy
  function irfft(re, im) {
    const m = re.length - 1, n = 2 * m, zr = new Float64Array(m), zi = new Float64Array(m), { cos, sin } = table(n);
    for (let k = 0; k < m; k++) {
      const b = m - k, xi = k ? im[k] : 0, yi = b < m ? im[b] : 0;
      const er = (re[k] + re[b]) / 2, ei = (xi - yi) / 2, dr = (re[k] - re[b]) / 2, di = (xi + yi) / 2;
      const or = dr * cos[k] + di * sin[k], oi = di * cos[k] - dr * sin[k];
      zr[k] = er - oi; zi[k] = -(ei + or);        // сопряжение: прямое БПФ вместо обратного
    }
    fft(zr, zi);
    const x = new Float64Array(n);
    for (let k = 0; k < m; k++) { x[2 * k] = zr[k] / m; x[2 * k + 1] = -zi[k] / m; }
    return x;
  }

  // ---------- общее ----------
  // n отсчётов с места a, за краями нули; window: сразу умножить на окно
  function cut(x, a, n, window) {
    const out = new Float64Array(n), lo = Math.max(a, 0), hi = Math.min(a + n, x.length);
    for (let i = lo; i < hi; i++) out[i - a] = x[i];
    if (window) for (let i = 0; i < n; i++) out[i] *= window[i];
    return out;
  }
  // среднее по 2k+1 кадрам вдоль времени, у краёв короче; x: кадры подряд по w чисел
  function smooth(x, w, k) {
    const T = x.length / w, out = new Float64Array(x.length), sum = new Float64Array((T + 1) * w);
    for (let i = 0; i < x.length; i++) sum[i + w] = sum[i] + x[i];
    for (let t = 0; t < T; t++) {
      const hi = Math.min(t + k + 1, T), lo = Math.max(t - k, 0);
      for (let c = 0; c < w; c++) out[t * w + c] = (sum[hi * w + c] - sum[lo * w + c]) / (hi - lo);
    }
    return out;
  }
  // взаимная корреляция с выравниванием спектра, сдвиги -far..far, в долях разброса
  function gcc(d, o, size, band, sr, far, power) {
    const [dr, di] = rfft(d, size), [or, oi] = rfft(o, size), re = new Float64Array(dr.length), im = new Float64Array(dr.length);
    for (let k = 0; k < dr.length; k++) {
      const f = k * sr / size;
      if (!(f > band[0] && f < band[1])) continue;
      const a = dr[k] * or[k] + di[k] * oi[k], b = di[k] * or[k] - dr[k] * oi[k], g = 1 / (Math.pow(Math.hypot(a, b), power) + 1e-9);
      re[k] = a * g; im[k] = b * g;
    }
    const c = irfft(re, im), out = new Float64Array(2 * far + 1);
    out.set(c.subarray(c.length - far), 0);
    out.set(c.subarray(0, far + 1), far);
    let mean = 0, dev = 0;
    for (const v of out) mean += v;
    mean /= out.length;
    for (const v of out) dev += (v - mean) ** 2;
    const k = 1 / (Math.sqrt(dev / out.length) + 1e-12);
    for (let i = 0; i < out.length; i++) out[i] *= k;
    return out;
  }
  const argmax = (x) => { let k = 0; for (let i = 1; i < x.length; i++) if (x[i] > x[k]) k = i; return k; };
  const median = (list) => { const s = [...list].sort((a, b) => a - b), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };

  // ---------- 1. грубый сдвиг ----------
  const FIR = (() => {
    const fir = new Float64Array(TAPS);
    let sum = 0;
    for (let i = 0; i < TAPS; i++) {
      const t = i - (TAPS >> 1), x = 2 * LOOK_BAND[1] / SR * t;
      fir[i] = (x ? Math.sin(Math.PI * x) / (Math.PI * x) : 1) * (0.5 + 0.5 * Math.cos(2 * Math.PI * t / (TAPS + 1)));
      sum += fir[i];
    }
    for (let i = 0; i < TAPS; i++) fir[i] /= sum;
    return fir;
  })();
  function thin(x) {
    const out = new Float64Array(Math.ceil(x.length / DOWN)), half = TAPS >> 1;
    for (let i = 0; i < out.length; i++) {
      const at = i * DOWN + half;
      let s = 0;
      for (let k = Math.max(0, at - x.length + 1); k < Math.min(TAPS, at + 1); k++) s += FIR[k] * x[at - k];
      out[i] = s;
    }
    return out;
  }
  // раз в секунду: [место, сдвиг, уверенность], отсчёты 48 кГц
  function anchors(dub, orig) {
    const d = thin(dub), o = thin(orig), w = hann(LOOK, LOOK - 1), out = [];
    for (let a = 0; a < Math.max(1, d.length - LOOK + 1); a += LOOK_STEP) {
      const c = gcc(cut(d, a, LOOK, w), cut(o, a, LOOK, w), LOOK_FFT, LOOK_BAND, SR / DOWN, FAR, 1), k = argmax(c);
      out.push([(a + LOOK / 2) * DOWN, (k - FAR) * DOWN, c[k]]);
    }
    return out;
  }
  // куски одного монтажа: подряд идущие уверенные точки с близким сдвигом, не меньше двух (в коротком хвосте хватит одной) -> [от, до, сдвиг]
  function scenes(points) {
    const runs = [];
    for (const [at, lag, sure] of points) {
      if (sure < SURE) continue;
      const last = runs[runs.length - 1];
      if (last && Math.abs(lag - last[last.length - 1][1]) <= SAME) last.push([at, lag]); else runs.push([[at, lag]]);
    }
    return runs.filter((r) => r.length > 1 || points.length === 1).map((r) => [r[0][0], r[r.length - 1][0], Math.trunc(median(r.map((x) => x[1])))]);
  }

  // ---------- 2. точный сдвиг (Витерби) ----------
  // Для каждого отсчёта [a, b). Между скачками сдвиг плывёт плавно. Скачки бывают, если озвучку растягивали под другую скорость фильма:
  // она склеена из блоков 0,1-0,2 с, и у каждого свой сдвиг
  function track(dub, orig, base, a, b) {
    const at = [], C = [], w = hann(FINE, FINE - 1), size = 2 * NEAR + 1;
    for (let t = a; t < Math.max(a + 1, b); t += FINE_STEP) {
      at.push(t);
      C.push(gcc(cut(dub, t - FINE / 2, FINE, w), cut(orig, t - FINE / 2 - base, FINE, w), 2 * FINE, FINE_BAND, SR, NEAR, 0.8));
    }
    let cost = C[0];
    const back = [];
    for (let i = 1; i < C.length; i++) {
      const next = new Float64Array(size), from = new Int16Array(size), top = argmax(cost), leap = cost[top] - LEAP;
      for (let n = 0; n < size; n++) {
        let best = leap, arg = top;
        for (let s = Math.max(-JUMP, -n); s <= JUMP && n + s < size; s++) {
          const v = cost[n + s] - JUMP_COST * s * s;
          if (v >= best) { best = v; arg = n + s; }
        }
        from[n] = arg; next[n] = best + C[i][n];
      }
      back.push(from); cost = next;
    }
    const path = [argmax(cost)];
    for (let i = back.length - 1; i >= 0; i--) path.push(back[i][path[path.length - 1]]);
    path.reverse();
    const peak = Float64Array.from(path, (k, i) => {      // вершина между отсчётами: парабола по трём точкам
      const p = clip(k, 1, size - 2), l = C[i][p - 1], m = C[i][p], r = C[i][p + 1];
      return base - NEAR + p + clip(0.5 * (l - r) / Math.min(l - 2 * m + r, -1e-9), -0.5, 0.5);
    });
    const runs = [];
    for (let i = 0, from = 0; i < path.length; i++) {
      if (i + 1 < path.length && Math.abs(path[i + 1] - path[i]) <= JUMP) continue;
      runs.push({ at: at.slice(from, i + 1), lag: smooth(peak.subarray(from, i + 1), 1, CALM) });
      from = i + 1;
    }
    const delay = new Float64Array(b - a);
    let start = a;
    runs.forEach((run, j) => {
      const next = runs[j + 1], n = run.at.length - 1;
      const end = next ? border(dub, orig, Math.max(start, run.at[n] - FINE / 4), next.at[0] + FINE / 4, run.lag[n], next.lag[0]) : b;
      for (let i = start, k = 0; i < end; i++) {
        while (k < n && run.at[k + 1] < i) k++;
        const u = k < n ? clip((i - run.at[k]) / FINE_STEP, 0, 1) : 0;
        delay[i - a] = u ? run.lag[k] * (1 - u) + run.lag[k + 1] * u : run.lag[k];
      }
      start = end;
    });
    return delay;
  }
  // где внутри [a, b) сдвиг before сменяется на after: слева больше похоже одно, справа другое
  function border(dub, orig, a, b, before, after) {
    // разность соседних отсчётов: иначе решают одни низы
    const step = (x, lag) => { const c = cut(x, a - 1 - Math.round(lag), b - a + 1); return c.subarray(1).map((v, i) => v - c[i]); };
    const d = step(dub, 0), x = step(orig, before), y = step(orig, after), power = (v) => v.reduce((s, q) => s + q * q, 0);
    const g = Math.sqrt(power(d) / (power(x) + power(y) + 1e-12) * 2);
    let sum = 0, top = 0, at = 0;
    for (let i = 0; i < d.length; i++) {
      sum += (d[i] - g * y[i]) ** 2 - (d[i] - g * x[i]) ** 2;
      if (sum > top) { top = sum; at = i + 1; }
    }
    return a + at;
  }
  const SINC = Array.from({ length: PHASES + 1 }, (_, p) => {
    const f = Float64Array.from({ length: TAPS_AT }, (_, i) => {
      const t = i - TAPS_AT / 2 + 1 - p / PHASES;
      return (t ? Math.sin(Math.PI * t) / (Math.PI * t) : 1) * (0.5 + 0.5 * Math.cos(2 * Math.PI * t / (TAPS_AT + 1)));
    });
    const sum = f.reduce((s, v) => s + v, 0);
    return f.map((v) => v / sum);
  });
  // x, сдвинутый на delay отсчётов, на участке с места a; вне участка нули, длина как у x
  function moved(x, a, delay) {
    const out = new Float64Array(x.length);
    for (let i = 0; i < delay.length; i++) {
      const where = a + i - delay[i], whole = Math.floor(where), f = SINC[Math.round((where - whole) * PHASES)], from = whole - TAPS_AT / 2 + 1;
      let sum = 0;
      for (let k = Math.max(0, -from), n = Math.min(TAPS_AT, x.length - from); k < n; k++) sum += x[from + k] * f[k];
      out[a + i] = sum;
    }
    return out;
  }

  // ---------- 3. передача ----------
  // кадры спектра подряд
  function spectra(x, starts) {
    const re = new Float64Array(starts.length * BINS), im = new Float64Array(starts.length * BINS);
    starts.forEach((s, t) => {
      const [r, i] = rfft(cut(x, s, WIN, HANN), WIN);
      re.set(r, t * BINS); im.set(i, t * BINS);
    });
    return { re, im };
  }
  const EDGES = (() => {
    const e = [0];
    while (e[e.length - 1] < BINS) { const last = e[e.length - 1]; e.push(Math.min(BINS, last + Math.max(BAND_MIN, Math.floor(BAND_GROW * last)))); }
    if (e[e.length - 1] - e[e.length - 2] < BAND_MIN) e.splice(e.length - 2, 1);
    return e;
  })();
  const BANDS = EDGES.length - 1, MIDS = Float64Array.from({ length: BANDS }, (_, i) => (EDGES[i] + EDGES[i + 1] - 1) / 2);
  const NEXT = new Int32Array(BINS), PART = new Float64Array(BINS);      // для клетки: левая полоса и доля до следующей
  for (let k = 0, j = 0; k < BINS; k++) {
    while (j < BANDS - 2 && MIDS[j + 1] <= k) j++;
    NEXT[k] = j; PART[k] = clip((k - MIDS[j]) / (MIDS[j + 1] - MIDS[j]), 0, 1);
  }
  // суммы клеток по полосам: [кадры, клетки] -> [кадры, полосы]; value(n): что суммировать
  function byBand(T, value) {
    const out = new Float64Array(T * BANDS);
    for (let t = 0, n = 0; t < T; t++) for (let b = 0; b < BANDS; b++) for (let k = EDGES[b]; k < EDGES[b + 1]; k++, n++) out[t * BANDS + b] += value(n);
    return out;
  }
  // и обратно, прямыми между серединами полос: значение клетки k кадра t
  const between = (x, t, k) => { const j = t * BANDS + NEXT[k], u = PART[k]; return x[j] * (1 - u) + x[j + 1] * u; };
  // H(время, частота): озвучка = H * оригинал + остальное. И связь дорожек 0..1 по полосам
  function transfer(X, Y) {
    const N = X.re.length, T = N / BINS, w = new Float64Array(N).fill(1), H = { re: new Float64Array(N), im: new Float64Array(N) };
    const rest = new Float64Array(N), mag = new Float64Array(N);
    let tie;
    for (let pass = 0; pass < PASSES; pass++) {
      let xr = byBand(T, (n) => w[n] * (X.re[n] * Y.re[n] + X.im[n] * Y.im[n]));
      let xi = byBand(T, (n) => w[n] * (X.im[n] * Y.re[n] - X.re[n] * Y.im[n]));
      let yy = byBand(T, (n) => w[n] * (Y.re[n] ** 2 + Y.im[n] ** 2));
      xr = smooth(xr, BANDS, HALF); xi = smooth(xi, BANDS, HALF); yy = smooth(yy, BANDS, HALF);
      if (pass === PASSES - 1) {
        const xx = smooth(byBand(T, (n) => w[n] * (X.re[n] ** 2 + X.im[n] ** 2)), BANDS, HALF);
        tie = Float64Array.from(xx, (v, j) => (xr[j] ** 2 + xi[j] ** 2) / (v * yy[j] + 1e-20));
      }
      for (let j = 0; j < xr.length; j++) {
        const g = 1 / (yy[j] + 1e-12), a = xr[j] * g, b = xi[j] * g, k = Math.min(1, LOUDEST / (Math.hypot(a, b) + 1e-12));
        xr[j] = a * k; xi[j] = b * k;
      }
      for (let t = 0, n = 0; t < T; t++) {
        for (let k = 0; k < BINS; k++, n++) {
          const hr = between(xr, t, k), hi = between(xi, t, k);
          H.re[n] = hr; H.im[n] = hi;
          const pr = hr * Y.re[n] - hi * Y.im[n], pi = hr * Y.im[n] + hi * Y.re[n];
          rest[n] = (X.re[n] - pr) ** 2 + (X.im[n] - pi) ** 2;
          mag[n] = pr * pr + pi * pi;
        }
      }
      if (pass === PASSES - 1) break;
      const calm = smooth(rest, BINS, 1);
      for (let n = 0; n < N; n++) w[n] = 1 / (calm[n] + 1e-3 * mag[n] + 1e-9);
    }
    return { H, tie };
  }

  // наибольшее по ±AROUND кадрам
  const nearby = (x) => Float64Array.from(x, (_, t) => {
    let top = -Infinity;
    for (let i = Math.max(0, t - AROUND); i < Math.min(x.length, t + AROUND + 1); i++) top = Math.max(top, x[i]);
    return top;
  });
  // ---------- 4. маска речи ----------
  function speechMask(Y, Z) {
    const N = Y.re.length, T = N / BINS, m = new Float64Array(N), said = new Float64Array(T), voice = new Float64Array(T), rest = new Float64Array(T);
    for (let t = 0, n = 0; t < T; t++) {
      let speech = 0, all = 0;
      for (let k = 0; k < BINS; k++, n++) {
        const z = Z.re[n] ** 2 + Z.im[n] ** 2, y = Y.re[n] ** 2 + Y.im[n] ** 2;
        m[n] = ramp(Math.sqrt(z) / (Math.sqrt(y) + 1e-9), LOW, FULL);
        if (HZ[k] > VOICE[0] && HZ[k] < VOICE[1]) { speech += z; all += y; }
        if (HZ[k] > BODY[0] && HZ[k] < BODY[1]) { voice[t] += z; rest[t] += y; }
      }
      said[t] = ramp(speech / (all + 1e-9), SAID[0], SAID[1]);
    }
    // верха берём рядом с речью, только если в них всплески, а не ровный фон, и это не выстрел: у него громкий низ, который сеть речью не считает
    const around = nearby(voice);
    const near = smooth(nearby(said).map((v, t) => v * (1 - ramp(Math.max(0, rest[t] - voice[t]) / (around[t] + 1e-9), SHOT[0], SHOT[1]))), 1, 2);
    const loud = smooth(byBand(T, (n) => Y.re[n] ** 2 + Y.im[n] ** 2), BANDS, 2), extra = new Float64Array(loud.length);
    for (let t = 0; t < T; t++) {
      for (let band = 0; band < BANDS; band++) {
        let still = Infinity;
        for (let i = Math.max(0, t - BEFORE); i < Math.min(T, t + BEFORE + 1); i++) still = Math.min(still, loud[i * BANDS + band]);
        extra[t * BANDS + band] = Math.sqrt(Math.max(0, 1 - STILL * still / (loud[t * BANDS + band] + 1e-12)));
      }
    }
    const out = smooth(m, BINS, 1), hiss = Float64Array.from(HZ, (f) => ramp(f, HISS[0], HISS[1]));
    for (let n = 0; n < N; n++) {
      const t = (n / BINS) | 0, k = n % BINS;
      out[n] = Math.max(out[n], near[t] * hiss[k] * between(extra, t, k));
    }
    return out;
  }
  // ---------- 5. доверие: 0..1 на кадр, какая доля оригинала слышна внутри озвучки ----------
  const HEARD = [...MIDS.keys()].filter((b) => MIDS[b] * SR / WIN > VOICE[0] && MIDS[b] * SR / WIN < VOICE[1]);
  function shared(tie, Y) {
    const T = Y.re.length / BINS, p = byBand(T, (n) => Y.re[n] ** 2 + Y.im[n] ** 2);
    const share = Float64Array.from({ length: T }, (_, t) => {
      let got = 0, all = 0;
      for (const b of HEARD) { got += tie[t * BANDS + b] * p[t * BANDS + b]; all += p[t * BANDS + b]; }
      return got / (all + 1e-9);
    });
    return smooth(share, 1, HALF);
  }
  // та же доля, пока в оригинале говорят
  function whileSaid(share, Z) {
    const power = share.map((_, t) => {
      let v = 0;
      for (let k = 0; k < BINS; k++) if (HZ[k] > VOICE[0] && HZ[k] < VOICE[1]) v += Z.re[t * BINS + k] ** 2 + Z.im[t * BINS + k] ** 2;
      return v;
    }), top = power.reduce((a, b) => Math.max(a, b), 0);
    return [...share].filter((_, t) => power[t] > 0.1 * top);
  }

  // ---------- 6. что вычесть: речь и шум сжатия, который остался на её месте ----------
  // 0..1 на кадр: говорит ли рядом переводчик; r остаток, s вычитаемая речь, по энергии
  function talking(r, s) {
    const T = r.length / BINS, sum = (x) => smooth(Float64Array.from({ length: T }, (_, t) => {
      let v = 0;
      for (let k = 0; k < BINS; k++) if (HZ[k] > TALK[0] && HZ[k] < TALK[1]) v += x[t * BINS + k];
      return v;
    }), 1, 2);
    const a = sum(r), b = sum(s);
    return smooth(nearby(a.map((v, t) => ramp(v / (b[t] + 1e-9), TALKS[0], TALKS[1]))), 1, 2);
  }
  function removed(X, Y, Z, H) {
    const N = X.re.length, mask = speechMask(Y, Z), sr = new Float64Array(N), si = new Float64Array(N), rr = new Float64Array(N), ri = new Float64Array(N);
    const sp = new Float64Array(N), rp = new Float64Array(N);
    for (let n = 0; n < N; n++) {
      const pr = H.re[n] * Y.re[n] - H.im[n] * Y.im[n], pi = H.re[n] * Y.im[n] + H.im[n] * Y.re[n];
      sr[n] = mask[n] * pr; si[n] = mask[n] * pi;
      rr[n] = X.re[n] - pr; ri[n] = X.im[n] - pi;               // переводчик и всё, чего нет в оригинале
      sp[n] = sr[n] ** 2 + si[n] ** 2; rp[n] = rr[n] ** 2 + ri[n] ** 2;
    }
    const talk = talking(rp, sp), a = smooth(sp, BINS, 1), b = smooth(rp, BINS, 1), out = { re: new Float64Array(N), im: new Float64Array(N) };
    for (let n = 0; n < N; n++) {
      const v = talk[(n / BINS) | 0], limit = DIRT[0] * v + DIRT[1] * (1 - v), floor = FLOOR[0] * v + FLOOR[1] * (1 - v);
      const less = Math.min(1 - floor, limit * a[n] / (b[n] + 1e-12));
      out.re[n] = sr[n] + less * rr[n];
      out.im[n] = si[n] + less * ri[n];
    }
    return out;
  }

  function clean(dub, orig, speech, left, right) {
    const n = dub.length - left - right, size = n + Math.min(FADE, right);
    const said = [], done = (y, sure, matched) => ({ out: y.slice(0, n), tail: y.slice(n, size), sure, fit: said.length ? median(said) : 0, matched });
    const asIs = (sure) => done(Float64Array.from(dub.subarray(left, left + size)), sure, false);
    let power = 0;
    for (const v of speech) power += v * v;
    if (power / speech.length < SILENT) return asIs(0);
    const points = anchors(dub, orig), parts = scenes(points), sure = median(points.map((p) => p[2]));
    const first = Math.max(Math.floor((left - WIN) / HOP) + 1 - REACH, 1 - WIN / HOP), last = Math.floor((left + size - 1) / HOP) + REACH;
    const starts = Array.from({ length: last - first + 1 }, (_, i) => (first + i) * HOP);
    const X = spectra(dub, starts), trust = new Float64Array(starts.length), take = { re: new Float64Array(X.re.length), im: new Float64Array(X.im.length) };
    parts.forEach(([, , base], i) => {
      const lo = i === 0 ? 0 : parts[i - 1][1];                 // до последней точки соседнего монтажа: где связь сильнее, тот и прав
      const hi = i === parts.length - 1 ? dub.length : parts[i + 1][0];
      const mine = [];
      starts.forEach((s, t) => { if (s + WIN > lo && s < hi) mine.push(t); });
      if (!mine.length) return;
      const where = mine.map((t) => starts[t]), delay = track(dub, orig, base, lo, hi);
      // кадры монтажа идут подряд
      const from0 = mine[0] * BINS, to0 = from0 + mine.length * BINS;
      const own = { re: X.re.subarray(from0, to0), im: X.im.subarray(from0, to0) };
      const [Y, Z] = [orig, speech].map((x) => spectra(moved(x, lo, delay), where)), { H, tie } = transfer(own, Y);
      const share = shared(tie, Y), seen = share.map((v) => ramp(v, TIE[0], TIE[1])), got = removed(own, Y, Z, H);
      said.push(...whileSaid(share, Z));
      mine.forEach((t, j) => {
        if (seen[j] <= trust[t]) return;
        trust[t] = seen[j];
        take.re.set(got.re.subarray(j * BINS, (j + 1) * BINS), t * BINS);
        take.im.set(got.im.subarray(j * BINS, (j + 1) * BINS), t * BINS);
      });
    });
    if (!trust.some((v) => v > 0)) return asIs(sure);
    const y = new Float64Array(size), norm = new Float64Array(size);
    starts.forEach((s, t) => {
      const lo = Math.max(s, left), hi = Math.min(s + WIN, left + size);
      if (hi <= lo) return;
      const at = t * BINS, v = trust[t];
      const f = irfft(X.re.subarray(at, at + BINS).map((x, k) => x - v * take.re[at + k]), X.im.subarray(at, at + BINS).map((x, k) => x - v * take.im[at + k]));
      for (let i = lo; i < hi; i++) { y[i - left] += f[i - s] * HANN[i - s]; norm[i - left] += HANN[i - s] ** 2; }
    });
    for (let i = 0; i < size; i++) y[i] /= norm[i];
    return done(y, sure, true);
  }
  return { clean };
}

// Всё нужное приходит аргументами: функции уходят в Worker своим текстом. df: wasm_bindgen из libDF, dsp: voiceDsp(),
// pesFromTs из hls-audio.js. Запросы: { init, wasm, model } один раз, потом { id, dub: [сосед|null, кусок, сосед|null], orig: [куски], amount }.
// Ответы: { id, data: ArrayBuffer|null, matched, sure, fit, ms } или { id, error: 'format'|'failed', message }.
function voiceJob(df, dsp, pesFromTs) {
  const SR = 48000, AAC = 1024, HOP = 512, LAP = Math.floor(3 * SR / HOP) * HOP, DF_HOP = 480, DF_LAG = 1440;
  // битрейты по порядку: берём первый, который умеет браузер. На Windows можно только 96, 128, 160 и 192 тысячи, и для 5.1 это на каждый канал
  const BITRATES = { 1: [96000], 2: [192000], 6: [384000, 96000] };
  const PORTION = 16 * AAC;     // столько отсчётов за раз отдаём кодировщику
  const setups = new Map();     // число каналов -> настройки кодировщика
  let net = 0, speech = null, tail = null;
  const heard = new Map();      // найденная речь последних кусков: сменили силу, и сеть заново не считаем
  const codes = new Map();      // число каналов -> { delay, take }
  const bad = (message) => Object.assign(new Error(message), { kind: 'format' });

  // ---------- TS ----------
  const pidOf = (ts, p) => ((ts[p + 1] & 0x1f) << 8) | ts[p + 2];
  // { pid, stream, pts, frames: ADTS, ch }
  function parse(buffer) {
    const ts = new Uint8Array(buffer);
    if (ts[0] !== 0x47 || ts[188] !== 0x47) throw bad('не MPEG-TS');
    let head = null;
    for (let p = 0; p + 188 <= ts.length && !head; p += 188) {
      if (!(ts[p + 1] & 0x40) || !(ts[p + 3] & 0x10)) continue;
      const at = p + 4 + (ts[p + 3] & 0x20 ? ts[p + 4] + 1 : 0);
      if (ts[at] || ts[at + 1] || ts[at + 2] !== 1 || (ts[at + 3] & 0xe0) !== 0xc0 || !(ts[at + 7] & 0x80)) continue;
      const b = ts.subarray(at + 9, at + 14);
      head = { pid: pidOf(ts, p), stream: ts[at + 3], pts: (b[0] & 0x0e) * 2 ** 29 + b[1] * 2 ** 22 + (b[2] & 0xfe) * 2 ** 14 + b[3] * 2 ** 7 + (b[4] >> 1) };
    }
    if (!head) throw bad('нет звука AAC');
    const adts = pesFromTs(ts, 0xe0, 0xc0), frames = [];
    for (let p = 0; p + 7 < adts.length;) {
      const n = ((adts[p + 3] & 3) << 11) | (adts[p + 4] << 3) | (adts[p + 5] >> 5);
      if (adts[p] !== 0xff || (adts[p + 1] & 0xf0) !== 0xf0 || n < 7 || p + n > adts.length) break;
      frames.push(adts.subarray(p, p + n));
      p += n;
    }
    if (!frames.length) throw bad('нет звука AAC');
    const f = frames[0], ch = ((f[2] & 1) << 2) | (f[3] >> 6);
    if (((f[2] >> 2) & 15) !== 3 || !BITRATES[ch]) throw bad('не 48 кГц или непривычные каналы');
    return { ...head, frames, ch, at: Math.round(head.pts * 8 / 15), ts };
  }
  // тот же TS с новыми кадрами звука: служебные пакеты и метки времени остаются на местах
  function mux(src, frames) {
    const { ts, pid } = src, before = [], after = [], audio = [];
    let cc = -1;
    for (let p = 0; p + 188 <= ts.length; p += 188) {
      if (pidOf(ts, p) === pid) { if (cc < 0) cc = ts[p + 3] & 15; continue; }
      (cc < 0 ? before : after).push(ts.subarray(p, p + 188));
    }
    for (let i = 0; i < frames.length; i += 8) {
      const group = frames.slice(i, i + 8), size = group.reduce((n, f) => n + f.length, 0), pts = (src.pts + i * 1920) % 2 ** 33;
      const pes = new Uint8Array(14 + size);
      pes.set([0, 0, 1, src.stream, (size + 8) >> 8, (size + 8) & 255, 0x80, 0x80, 5,
        0x21 | (Math.floor(pts / 2 ** 30) << 1), Math.floor(pts / 2 ** 22) & 255, ((Math.floor(pts / 2 ** 15) & 127) << 1) | 1, Math.floor(pts / 2 ** 7) & 255, ((pts % 128) << 1) | 1]);
      let at = 14;
      for (const f of group) { pes.set(f, at); at += f.length; }
      for (let p = 0; p < pes.length;) {
        const packet = new Uint8Array(188).fill(0xff), left = pes.length - p, n = Math.min(184, left);
        packet.set([0x47, (p ? 0 : 0x40) | (pid >> 8), pid & 255, (n < 184 ? 0x30 : 0x10) | cc]);
        if (n < 184) { packet[4] = 183 - n; if (n < 183) packet[5] = 0; }
        packet.set(pes.subarray(p, p + n), 188 - n);
        audio.push(packet);
        cc = (cc + 1) & 15; p += n;
      }
    }
    const all = before.concat(audio, after), out = new Uint8Array(all.length * 188);
    all.forEach((x, i) => out.set(x, i * 188));
    return out.buffer;
  }

  // ---------- AAC ----------
  async function codec(Kind, config, output, feed) {
    let fail = null;
    const c = new Kind({ output, error: (e) => { fail = e; } });
    c.configure(config);
    try { feed(c); await c.flush(); } finally { if (c.state !== 'closed') c.close(); }
    if (fail) throw fail;
  }
  // кадры ADTS -> по массиву на канал (L R C LFE Ls Rs), 1024 отсчёта на кадр
  async function decode(frames, ch) {
    const planes = Array.from({ length: ch }, () => new Float32Array(frames.length * AAC));
    let at = 0;
    await codec(AudioDecoder, { codec: 'mp4a.40.2', sampleRate: SR, numberOfChannels: ch }, (a) => {
      const n = Math.min(a.numberOfFrames, frames.length * AAC - at);
      if (a.numberOfChannels === ch && n > 0) for (let c = 0; c < ch; c++) a.copyTo(planes[c].subarray(at, at + n), { planeIndex: c, frameCount: n, format: 'f32-planar' });
      at += a.numberOfFrames;
      a.close();
    }, (d) => frames.forEach((data, i) => d.decode(new EncodedAudioChunk({ type: 'key', timestamp: Math.round(i * AAC / SR * 1e6), data }))));
    if (at < frames.length * AAC) throw new Error('декодер отдал не всё');
    return planes;
  }
  async function setup(ch) {
    for (const bitrate of BITRATES[ch]) {
      const config = { codec: 'mp4a.40.2', sampleRate: SR, numberOfChannels: ch, bitrate, aac: { format: 'adts' } };
      if ((await AudioEncoder.isConfigSupported(config)).supported) return config;
    }
    throw bad('браузер не умеет сжимать такой звук');
  }
  async function encode(planes) {
    const ch = planes.length, n = planes[0].length, frames = [];
    if (!setups.has(ch)) setups.set(ch, await setup(ch));
    await codec(AudioEncoder, setups.get(ch),
      (c) => { const b = new Uint8Array(c.byteLength); c.copyTo(b); frames.push(b); },
      (e) => {
        for (let at = 0; at < n; at += PORTION) {
          const size = Math.min(PORTION, n - at), data = new Float32Array(size * ch);
          planes.forEach((p, i) => data.set(p.subarray(at, at + size), i * size));
          const a = new AudioData({ format: 'f32-planar', sampleRate: SR, numberOfFrames: size, numberOfChannels: ch, timestamp: Math.round(at / SR * 1e6), data });
          e.encode(a); a.close();
        }
      });
    return frames;
  }
  // задержка кодировщика и порядок каналов: у каждой системы свои, поэтому меряются щелчками, а не берутся из справочника
  async function calibrate(ch) {
    const step = 8192, len = 2048, start = (i) => 4096 + step * i;
    const planes = Array.from({ length: ch }, () => new Float32Array(step * (ch + 1)));
    let seed = 1;
    planes.forEach((p, i) => {
      for (let k = 0; k < len; k++) {
        seed = (seed * 48271) % 2147483647;
        p[start(i) + k] = Math.sin(Math.PI * k / len) * (0.3 * Math.sin(2 * Math.PI * 80 * k / SR) + 0.3 * (seed / 2147483647 - 0.5));
      }
    });
    const got = await decode(await encode(planes), ch);
    const energy = (x, from) => { let s = 0; for (let k = from; k < from + len + 4096 && k < x.length; k++) s += x[k] ** 2; return s; };
    const goes = planes.map((_, i) => got.reduce((best, x, k) => (energy(x, start(i)) > energy(got[best], start(i)) ? k : best), 0));
    if (new Set(goes).size !== ch) throw bad('непонятный порядок каналов');
    let delay = 0, top = -Infinity;
    for (let lag = 0; lag < 4096; lag++) {
      let s = 0;
      for (let k = start(0); k < start(0) + len; k++) s += planes[0][k] * got[goes[0]][k + lag];
      if (s > top) { top = s; delay = lag; }
    }
    return { delay, take: goes };      // на вход j кодировщика идёт наш канал take[j]
  }

  const mono = (planes) => (planes.length === 6 ? planes[2] : planes.length === 2 ? Float32Array.from(planes[0], (v, i) => (v + planes[1][i]) / 2) : planes[0]);
  function put(out, at, x, from) {
    const a = Math.max(0, at), b = Math.min(out.length, at + x.length);
    if (b > a) out.set(x.subarray(a - at, b - at), a - from);
  }
  // речь оригинала на участке [a, b): сеть слушает поток подряд, уже услышанное берётся из прошлого раза
  function hear(orig, a, b, end) {
    const old = speech && a >= speech.at && a <= speech.fed ? speech : null;
    const data = new Float32Array(b - a);
    if (old) data.set(old.data.subarray(a - old.at, Math.min(old.data.length, a - old.at + data.length)));
    let fed = old ? old.fed : a;
    const frame = new Float32Array(DF_HOP);
    for (; fed + DF_HOP <= end; fed += DF_HOP) {
      frame.fill(0);
      const from = fed - a, lo = Math.max(0, -from);
      if (from + lo < orig.length) frame.set(orig.subarray(from + lo, from + DF_HOP), lo);
      const out = df.df_process_frame(net, frame), to = fed - DF_LAG - a;
      if (to + DF_HOP > 0 && to < data.length) data.set(out.subarray(Math.max(0, -to), Math.min(DF_HOP, data.length - to)), Math.max(0, to));
    }
    speech = { at: a, data, fed };
    return data;
  }

  async function clean({ dub, orig, amount }) {
    const [prev, cur, next] = dub.map((b) => b && parse(b)), ch = cur.ch;
    const around = [prev, cur, next].filter((x) => x && x.ch === ch);
    const planes = await decode(around.flatMap((x) => x.frames), ch);
    const at = around[0] === cur ? 0 : prev.frames.length * AAC, n = cur.frames.length * AAC, rest = planes[0].length - at - n;
    const left = Math.floor(Math.min(LAP, at) / HOP) * HOP, right = Math.min(LAP, rest), a = cur.at - left, len = left + n + right;
    const voice = mono(planes).subarray(at - left, at - left + len);

    const key = [cur.at, ...dub.map((b) => (b ? b.byteLength : 0)), ...orig.map((b) => b.byteLength)].join();
    let known = heard.get(key);
    if (!known) {
      const sources = orig.map(parse), their = mono(await decode(sources.flatMap((x) => x.frames), sources[0].ch)), track = new Float32Array(len);
      let from = 0, end = a;
      for (const s of sources) {
        const size = s.frames.length * AAC, where = s.at - a;
        put(track, where, their.subarray(from, from + size), 0);
        from += size; end = Math.max(end, s.at + size);
      }
      known = dsp.clean(voice, track, hear(track, a, a + len, Math.min(end, a + len)), left, right);
      heard.set(key, known);
      if (heard.size > 8) heard.delete(heard.keys().next().value);
    }
    const found = known.matched ? { ...known, out: known.out.slice() } : known;
    if (!found.matched) { tail = null; return { data: null, matched: false, sure: found.sure, fit: found.fit }; }

    let code = codes.get(ch);
    if (!code) codes.set(ch, code = await calibrate(ch));
    const skip = Math.ceil((code.delay + 2 * AAC) / AAC), pre = skip * AAC - code.delay, post = code.delay + AAC;
    const input = planes.map((p, c) => {
      const x = new Float32Array(pre + n + post);
      put(x, pre - at, p, 0);
      // перед куском то, что уже отдали в прошлый раз: кодировщик продолжает ровно свой звук
      if (tail && tail.end === cur.at && tail.planes.length === ch) x.set(tail.planes[c].subarray(tail.planes[c].length - pre), 0);
      return x;
    });
    // начало плавно из хвоста прошлого куска; прошлый ушёл нечищеным: хвост это сама озвучка
    const join = tail && tail.end === cur.at ? tail.mix : voice.subarray(left, left + found.tail.length);
    join.forEach((v, i) => { const u = (i + 0.5) / join.length; found.out[i] = v * (1 - u) + found.out[i] * u; });
    const change = ch === 6 ? [2] : ch === 2 ? [0, 1] : [0];
    for (let i = 0; i < n; i++) {
      const d = amount * (found.out[i] - voice[left + i]);
      for (const c of change) input[c][pre + i] += d;
    }
    tail = { end: cur.at + n, mix: found.tail, planes: input.map((x) => x.slice(n, pre + n)) };
    const frames = await encode(code.take.map((c) => input[c]));
    if (frames.length < skip + cur.frames.length) throw new Error('кодировщик отдал не всё');
    return { data: mux(cur, frames.slice(skip, skip + cur.frames.length)), matched: true, sure: found.sure, fit: found.fit };
  }

  let queue = Promise.resolve();
  onmessage = (e) => {
    const m = e.data;
    queue = queue.then(async () => {
      const started = performance.now();
      try {
        if (m.init) {
          await df(m.wasm);
          net = df.df_create(new Uint8Array(m.model), 100);
          codes.set(6, await calibrate(6));
          postMessage({ id: m.id });
          return;
        }
        const r = await clean(m);
        postMessage({ id: m.id, ms: performance.now() - started, ...r }, r.data ? [r.data] : []);
      } catch (err) {
        tail = speech = null;
        postMessage({ id: m.id, error: err.kind || 'failed', message: String(err.message || err) });
      }
    });
  };
}

    // Только отдельная дорожка AAC в MPEG-TS (Kinopub). Фильм чистку не ждёт: загрузчик придерживает кусок звука, только пока впереди
    // есть звук в буфере, не успели или сомневаемся: отдаётся исходный. Выключено: ни запросов, ни таймера, а Worker живёт ещё WARM.
    const VOICE_FILES = {"wasm": {"url": "https://raw.githubusercontent.com/rikilucy7/makeover/main/models/dfn3.wasm.gz", "size": 2293923, "sha": "31a142d17348f1d5aa962bf11dfb974d4590b386b5e085536b9beee2a45261a6"}, "model": {"url": "https://raw.githubusercontent.com/rikilucy7/makeover/main/models/DeepFilterNet3_onnx.tar.gz", "size": 7983136, "sha": "c94d91f70911001c946e0fabb4aa9adc37045f45a03b56008cb0c8244cb63616"}};      // сеть: { wasm, model: { url, size, sha } }, подставляет сборка
    const VOICE_TICK = 250, VOICE_LEAD = 3, VOICE_NEAR = 0.6, VOICE_WARM = 60000, VOICE_AHEAD = 90, VOICE_HOLD = 8, VOICE_SAFE = 10, VOICE_BAD = 6, VOICE_FIT = 0.8, VOICE_JOB = 30000;
    // LEAD: сколько секунд должно остаться играть куску, чтобы его стоило чистить; NEAR: насколько близко к текущему месту меняем звук;
    // BAD: по стольким кускам судим, подходит ли дорожка; FIT: с такой долей узнанного оригинала речь правда убрана (voice-dsp.js);
    // WARM: сколько мс после выключения Worker и чистые куски ждут, что включат снова
    const voiceId = () => String((S.media && (S.media.film || S.media.id)) || '');
    const voicePref = () => (store.get('voice', {}) || {})[voiceId()] || {};
    function voiceSave(patch) {
      const next = { ...voicePref(), ...patch };
      store.set('voice', keepLast(store.get('voice', {}), voiceId(), next.on || next.orig ? next : null));
    }
    const voiceAmount = () => { const n = +store.get('voiceAmount', 100); return n >= 10 && n <= 100 ? n : 100; };
    // что вышло с куском: [начало строки в углу, пояснение]; % подставляется
    const VOICE_HOW = {
      ok: ['оригинал тише на %', ''],
      weak: ['оригинал убран плохо', 'звук озвучки здесь не совпадает с оригиналом'],
      off: ['оригинал не убран', 'озвучка здесь не совпала с оригиналом'],
      quiet: ['оригинал', 'здесь молчит, убирать нечего'],
      wait: ['оригинал', 'здесь ещё не готово'],
    };
    const VOICE_AC3 = (t) => /(^|[^a-z])e?c-?3/i.test((t.audioCodec || '') + ' ' + (t.name || ''));

    // ----- сеть и Worker: одни на страницу, пока чистка включена -----
    let voiceNet = null;
    async function voiceFile(db, f) {
      let data = await db.get(f.sha).catch(() => null);
      if (data && data.byteLength === f.size) return data;
      try {
        const r = await W.fetch(f.url, { credentials: 'omit' });
        if (!r.ok) throw new Error('HTTP ' + r.status);
        data = await r.arrayBuffer();
      } catch (e) { throw new Error('файлы не скачались (' + e.message + ')'); }
      const hash = [...new Uint8Array(await W.crypto.subtle.digest('SHA-256', data))].map((b) => b.toString(16).padStart(2, '0')).join('');
      if (hash !== f.sha) throw new Error('файлы скачались с ошибкой');
      await db.set(f.sha, data).catch((e) => log('сеть не сохранилась:', e && e.name));
      return data;
    }
    function voiceStart() {
      if (voiceNet) return voiceNet;
      const net = voiceNet = { job: null, waits: new Map(), seq: 0, ready: null };
      net.ask = (message) => new Promise((ok, fail) => {
        const id = ++net.seq, timer = setTimeout(() => { net.waits.delete(id); fail(new Error('Worker не отвечает')); voiceStop(); }, VOICE_JOB);
        net.waits.set(id, (m) => { clearTimeout(timer); if (m) ok(m); else fail(new Error('Worker остановлен')); });
        net.job.worker.postMessage({ ...message, id });
      });
      net.ready = (async () => {
        const db = rikiIdb('riki-voice'), [wasm, model] = await Promise.all([voiceFile(db, VOICE_FILES.wasm), voiceFile(db, VOICE_FILES.model)]);
        const plain = await new W.Response(new W.Blob([wasm]).stream().pipeThrough(new W.DecompressionStream('gzip'))).arrayBuffer();
        if (voiceNet !== net) throw new Error('выключено');
        net.job = blobWorker('const joinBytes = ' + joinBytes + ';\n' + pesFromTs + '\n(' + voiceJob + ')((' + voiceGlue + ')(), (' + voiceDsp + ')(), pesFromTs);');
        net.job.worker.onmessage = (e) => { const done = net.waits.get(e.data.id); net.waits.delete(e.data.id); if (done) done(e.data); };
        net.job.worker.onerror = (e) => { log('чистка звука:', e.message); voiceStop(); };
        const r = await net.ask({ init: true, wasm: plain, model });
        if (r.error) throw new Error(r.message);
      })();
      return net;
    }
    function voiceStop() {
      const net = voiceNet;
      voiceNet = null;
      if (!net) return;
      if (net.job) net.job.end();
      for (const done of net.waits.values()) done(null);
      net.waits.clear();
    }

    // ----- один поток hls.js -----
    function makeVoice(far) {
      let hls = null;
      const done = new Map();       // ключ куска озвучки → { data: ArrayBuffer|null, tag, start, end, how (VOICE_HOW) }
      const given = new Map();      // что отдано плееру: ключ → { tag ('' = исходный), start, end }
      const raw = new Map(), theirs = new Map(), flushed = new Set();
      let timer = 0, cool = 0, ready = false, busy = false, gone = false, held = null, orig = null, origName = '', dubUrl = '', flushTag = '', fails = 0, again = 0, gen = 0, took = 0;
      let why = '', note = '';
      const hows = [];              // что вышло с кусками, где в оригинале говорят, по порядку
      const alien = () => hows.length >= VOICE_BAD && hows.every((x) => x === 'off');
      // чистим дальше, но человеку говорим, что толку почти нет
      const hint = () => (hows.length >= VOICE_BAD && hows.slice(-VOICE_BAD).filter((x) => x !== 'ok').length > VOICE_BAD / 2
        ? 'Почти не действует: звук этой озвучки не совпадает с оригиналом. Попробуйте другую озвучку' : '');
      const keyOf = (f) => farKey(f.url, f.byteRange[0], f.byteRange[1]);
      // с какой силой и по какой дорожке почищено: другая метка = кусок устарел
      const tagNow = () => voiceAmount() + ' ' + origName;
      const say = (text) => { if (why !== text) { why = text; if (text) log('приглушить оригинал:', text); voice.paint(); } };
      const ahead = () => { const x = hls.audioForwardBufferInfo || hls.mainForwardBufferInfo; return x ? x.len : 0; };
      const trim = (map, n) => { for (const k of map.keys()) { if (map.size <= n) break; map.delete(k); } };
      const release = (data) => { const h = held; held = null; if (h) h.ok(data); };

      const tracks = () => (hls.audioTracks || []).filter((t) => t.url && !VOICE_AC3(t));
      // { dub, orig } или { why }
      function pair() {
        const dub = (hls.audioTracks || [])[hls.audioTrack];
        if (!dub || !dub.url) return { why: 'У фильма нет отдельной дорожки звука' };
        if (VOICE_AC3(dub)) return { why: 'Эту озвучку (AC-3) чистить нельзя' };
        const list = tracks(), manual = list.find((t) => t.name === voicePref().orig);
        let found = manual;
        if (!found) {
          const got = omPickAudio(list.map((t) => ({ id: t.name, label: t.name, lang: t.lang })), omCountries());
          if (!got.item) return { why: got.why };
          found = list.find((t) => t.name === got.item.id);
        }
        return found.url === dub.url ? { dub, orig: found, why: 'Выбранная озвучка и есть оригинал' } : { dub, orig: found };
      }

      // байты куска озвучки: то, что плеер уже брал, диск или сеть. null: кусок вот-вот скачает запас, ждём
      async function dubBytes(f, bufferEnd) {
        const key = keyOf(f);
        if (raw.has(key)) return raw.get(key);
        let data = await far.take(f);
        if (!data) {
          if (far.busyWith() && f.start >= bufferEnd - 0.5) return null;
          data = (await hlsBytes({ url: f.url, range: f.byteRange }, AbortSignal.timeout(VOICE_JOB))).buffer;
        }
        raw.set(key, data); trim(raw, 6);
        return data;
      }
      async function origBytes(from, to) {
        const out = [];
        for (const p of orig.parts.filter((x) => x.at + x.seconds > from && x.at < to)) {
          const key = farKey(p.url, p.range && p.range[0], p.range && p.range[1]);
          let data = theirs.get(key);
          if (!data) { data = (await hlsBytes(p, AbortSignal.timeout(VOICE_JOB))).buffer; theirs.set(key, data); trim(theirs, 6); }
          out.push(data);
        }
        return out;
      }
      async function job(frags, i, amount, bufferEnd) {
        const f = frags[i], mine = gen, net = voiceNet;
        const dub = [frags[i - 1] ? await dubBytes(frags[i - 1], bufferEnd) : null, await dubBytes(f, bufferEnd), frags[i + 1] ? await dubBytes(frags[i + 1], bufferEnd) : null];
        if (!dub[1] || (frags[i + 1] && !dub[2])) return;
        const their = await origBytes(f.start - 4, f.start + f.duration + 4);
        if (gone || mine !== gen || net !== voiceNet) return;
        const r = their.length ? await net.ask({ dub, orig: their, amount: amount / 100 }) : { data: null, matched: false };
        if (gone || mine !== gen) return;
        // sure = 0: сеть не нашла в оригинале речи
        const how = r.matched ? (r.fit < VOICE_FIT ? 'weak' : 'ok') : r.sure ? 'off' : 'quiet';
        done.set(keyOf(f), { data: r.data || null, tag: amount + ' ' + origName, start: f.start, end: f.start + f.duration, how });
        if (r.error === 'format') { fails = 3; return say('Формат этой дорожки чистить нельзя'); }
        if (r.error) { log('чистка звука:', r.message); if (++fails >= 3) say('Не получается почистить звук'); return; }
        fails = 0;
        if (how !== 'quiet') hows.push(how);
        if (alien()) say('Оригинал не совпал: другой монтаж или не та дорожка');
        voice.paint();
        if (r.ms) { took = r.ms; log('кусок ' + Math.round(f.start) + ' с почищен за ' + Math.round(r.ms) + ' мс'); }
      }

      // то, что плеер уже взял исходным (или с другой силой), заменяем, даже посреди играющего куска: буфер звука дальше стирается и берётся заново
      function flush(tag) {
        const from = S.video.currentTime + VOICE_NEAR;
        let at = Infinity, first = '';
        if (tag !== flushTag) { flushTag = tag; flushed.clear(); }
        for (const [key, g] of given) {
          if (g.end < from + 1 || g.start >= at || g.tag === tag) continue;
          const x = done.get(key);
          if (!tag || (x && x.data && x.tag === tag && !flushed.has(key + tag))) { at = g.start; first = key; }
        }
        if (at === Infinity) return;
        if (tag) flushed.add(first + tag);      // одно место не стираем дважды
        for (const [key, g] of given) if (g.start >= at) given.delete(key);
        at = Math.max(at, from);
        hls.trigger(libs.hls.Events.BUFFER_FLUSHING, { startOffset: at, endOffset: Number.POSITIVE_INFINITY, type: 'audio' });
      }

      async function tick() {
        if (held && (why || ahead() < VOICE_HOLD)) release(null);
        if (!ready || busy || !S.played || S.cold || !S.video || performance.now() < again) return;
        const p = pair();
        if (p.why) { say(p.why); return; }
        const t = hls.audioTracks[hls.audioTrack], d = t && t.details;
        if (!d) return;
        if (d.live || !d.fragments.length || d.fragments[0].encrypted) return say('Этот поток чистить нельзя');
        if (p.orig.name !== origName) { drop(); origName = p.orig.name; }
        if (p.dub.url !== dubUrl) { dubUrl = p.dub.url; fails = 0; hows.length = 0; say(''); }
        if (alien() || fails >= 3) return;
        const now = S.video.currentTime, amount = voiceAmount(), main = hls.mainForwardBufferInfo;
        say('');
        const tag = tagNow();
        flush(tag);
        for (const [k, x] of done) if (x.end < now - 60 || x.start > now + 600) done.delete(k);
        const have = held && done.get(held.key);
        if (have && have.tag === tag) release(have.data);
        // фильм важнее: пока у самого плеера мало запаса, канал и процессор не занимаем
        if (!main || (main.len < VOICE_SAFE && main.end < S.video.duration - 1)) return;
        const bufferEnd = now + ahead(), frags = d.fragments;
        const stale = (f) => { const x = done.get(keyOf(f)); return !x || (x.data && x.tag !== tag); };
        // сначала то, что играет, потом дальше по порядку; придержанный кусок за пределами AHEAD берём, если ближе чистить нечего
        let i = frags.findIndex((f) => f.start + f.duration >= now + VOICE_LEAD && f.start < now + VOICE_AHEAD && stale(f));
        if (i < 0 && held) i = frags.findIndex((f) => keyOf(f) === held.key && stale(f));
        if (i < 0) return;
        busy = true;
        try {
          if (!orig) {
            const x = await hlsText(p.orig.url, AbortSignal.timeout(VOICE_JOB)), list = hlsParts(x.text, x.url);
            if (!list) { fails = 3; return say('Дорожку оригинала прочитать нельзя'); }
            orig = list;
          }
          await job(frags, i, amount, bufferEnd);
        } catch (e) {
          // обрыв сети или протухшая ссылка: плеер обновит поток сам, мы пробуем позже
          again = performance.now() + 5000; orig = null;
          log('чистка звука:', e && e.message);
        } finally { busy = false; }
      }
      // другая дорожка оригинала: всё посчитанное и скачанное не годится
      function drop() { gen++; done.clear(); theirs.clear(); flushed.clear(); orig = null; origName = ''; fails = 0; hows.length = 0; why = ''; release(null); }

      // включить или выключить по выбору человека; зовётся при загрузке потока и из меню
      async function sync() {
        const on = !gone && !!voicePref().on;
        if (!on) {
          note = why = '';
          if (!timer) return;
          clearInterval(timer); timer = 0; ready = false; gen++;
          release(null); raw.clear(); theirs.clear();
          flush('');
          cool = setTimeout(() => { voiceStop(); drop(); }, VOICE_WARM);
          return;
        }
        if (timer) return;
        clearTimeout(cool); cool = 0;
        why = '';
        if (!W.AudioEncoder || !W.AudioDecoder || !W.DecompressionStream) return say('Этот браузер не умеет чистить звук');
        timer = setInterval(() => { tick(); }, VOICE_TICK);
        const net = voiceStart();
        note = 'Готовлю…'; voice.paint();
        try {
          await net.ready;
          if (voiceNet === net) ready = true;
        } catch (e) {
          if (voiceNet !== net) return;
          voiceStop(); clearInterval(timer); timer = 0;
          say('Чистка не запустилась: ' + (e && e.message));
          log('чистка звука:', e && e.message);
        }
        note = ''; voice.paint();
      }

      const voice = {
        sync,
        attach(h) { hls = h; sync(); },
        paint() {},
        refresh() { drop(); voice.sync(); },
        line: () => why || note || hint(),
        // для панели в углу: что с тем местом, которое играет, и на сколько секунд вперёд всё готово; null: выключено
        info() {
          if (!voicePref().on) return null;
          const now = S.video.currentTime, tag = tagNow(), inside = (x) => x.start <= now && x.end > now;
          const here = [...given.values()].find(inside), found = [...done.values()].find(inside);
          let end = now;
          for (const x of [...done.values()].sort((a, b) => a.start - b.start)) if (x.start <= end + 0.1 && x.end > end && (!x.data || x.tag === tag)) end = x.end;
          const [head, tail] = VOICE_HOW[found && (!found.data || (here && here.tag === tag)) ? found.how : 'wait'];
          return { head: why || note ? '' : head.replace('%', voiceAmount() + ' %'), state: why || note || tail, ahead: end - now, took };
        },
        tracks,
        // название дорожки, которую берём оригиналом; '' если взять нечего
        picked() { const p = pair(); return p.orig ? p.orig.name : ''; },
        why: () => pair().why || why,
        destroy() { gone = true; clearInterval(timer); clearTimeout(cool); if (cool) voiceStop(); timer = 0; release(null); done.clear(); raw.clear(); theirs.clear(); given.clear(); },
        // загрузчик поверх загрузчика запаса
        loader(Base) {
          // null: пусть кусок идёт обычной дорогой; иначе обещание байтов (или null = всё-таки обычной)
          const take = (c) => {
            const f = c.frag;
            if (!timer || !ready || why || !f || f.type !== 'audio' || f.sn === 'initSegment') return null;
            const key = keyOf(f), x = done.get(key);
            if (x && x.tag === tagNow()) return x.data ? Promise.resolve(x.data) : null;
            if (ahead() < VOICE_HOLD) return null;
            release(null);
            return new Promise((ok) => { held = { key, ok }; });
          };
          const give = (f, tag) => { given.set(keyOf(f), { tag, start: f.start, end: f.start + f.duration }); trim(given, 64); };
          return class extends Base {
            load(c, conf, cb) {
              const found = take(c), f = c.frag;
              if (!found) { this.plain(c, conf, cb); return; }
              this.voiced = found;
              found.then((data) => {
                if (this.voiced !== found) return;
                this.voiced = null;
                const x = data && done.get(keyOf(f));
                if (x) this.hand(c, cb, data, x.tag); else this.plain(c, conf, cb);
              });
            }
            // готовые байты вместо загрузки
            hand(c, cb, data, tag) {
              const s = this.stats, copy = data.slice(0);      // hls.js отдаёт байты своему Worker насовсем
              this.context = c; s.far = true;
              s.loaded = s.total = copy.byteLength;
              s.loading.start = s.loading.first = s.loading.end = performance.now();
              give(c.frag, tag);
              cb.onSuccess({ url: c.url, data: copy, code: 200 }, s, c, null);
            }
            // исходный кусок: уже скачанный для чистки второй раз не качаем
            plain(c, conf, cb) {
              const f = c.frag;
              if (!f || f.type !== 'audio' || f.sn === 'initSegment') { super.load(c, conf, cb); return; }
              // выключено: только помним, что отдали, чтобы после включения заменить уже взятое наперёд
              if (!timer) { give(f, ''); super.load(c, conf, cb); return; }
              const have = raw.get(keyOf(f));
              if (have) { const mine = this.voiced = Promise.resolve(); mine.then(() => { if (this.voiced === mine) { this.voiced = null; this.hand(c, cb, have, ''); } }); return; }
              super.load(c, conf, { ...cb, onSuccess: (r, stats, ctx, net) => {
                raw.set(keyOf(f), r.data.slice(0)); trim(raw, 6);
                give(f, '');
                cb.onSuccess(r, stats, ctx, net);
              } });
            }
            abort() { if (this.voiced) { this.voiced = null; this.stats.aborted = true; release(null); } super.abort(); }
            destroy() { this.voiced = null; super.destroy(); }
          };
        },
      };
      return voice;
    }

    // ----- блок в меню озвучки -----
    const voiceHere = () => (S.engine && S.engine.voice ? S.engine.voice() : null);
    function voiceBlock(menu, view) {
      const voice = voiceHere();
      if (!voice || voice.tracks().length < 1) return;
      const box = el('div', { class: 'up-view up-voice' }), line = el('small'), on = !!voicePref().on;
      const more = el('div');
      const paint = () => { line.textContent = voice.line(); line.hidden = !line.textContent; };
      box.append(setCheck('Приглушить оригинал', null, on, (v) => { voiceSave({ on: v }); voice.sync(); more.hidden = !v; if (v) fill(); paint(); }), more, line);
      const fill = () => {
        more.textContent = '';
        const manual = voice.tracks().some((t) => t.name === voicePref().orig);
        const pick = view('Оригинал', 'voice', 'up-fwd');
        const name = manual ? voicePref().orig : voice.picked();
        pick.append(el('span', { class: 'up-extra' }, name ? (manual ? '' : 'Авто: ') + audioName(name).label : 'Не найден'));
        more.append(setSlider('Насколько', 'voiceAmount', voiceAmount(), 10, 100, 5, (n) => n + '%'), pick);
      };
      voice.paint = paint;
      more.hidden = !on;
      if (on) fill();
      paint();
      menu.appendChild(box);
    }
    // список дорожек: подобрать автоматически или любая вручную
    function voiceList(menu) {
      const voice = voiceHere();
      if (!voice) return;
      const cur = voice.tracks().some((t) => t.name === voicePref().orig) ? voicePref().orig : '';
      for (const name of ['', ...voice.tracks().map((t) => t.name)]) {
        const n = audioName(name || 'Подобрать автоматически'), row = menuRow(n.label, name === cur, () => { closeMenus(); voiceSave({ orig: name }); voice.refresh(); });
        if (n.extra) row.append(el('span', { class: 'up-extra' }, n.extra));
        menu.appendChild(row);
      }
    }

    // ---------- пропуск: конец звука ----------
    // Куски качаются с конца по одному (около 10 с, ~160 КБ), пока не найдётся звук. Найденное лежит в своей базе:
    // еженедельная замена базы меток его не трогает.
    const SKIP_TAIL_PARTS = 13, SKIP_QUIET = 10 ** (-70 / 20);
    const skipTails = rikiIdb('riki-skip-tail');

    // секунда последнего не тихого отсчёта в куске; 0: весь кусок тишина
    function soundEnd(buffer) {
      let last = -1;
      for (let c = 0; c < buffer.numberOfChannels; c++) {
        const x = buffer.getChannelData(c);
        for (let i = x.length - 1; i > last; i--) if (Math.abs(x[i]) > SKIP_QUIET) { last = i; break; }
      }
      return (last + 1) / buffer.sampleRate;
    }

    // где кончается звук, если дальше тишина дольше 3 с; 0: такого хвоста нет (или тише уже некуда искать)
    async function tailFind(list, signal) {
      const ctx = new W.OfflineAudioContext(1, 1, 8000), from = list.parts.length - 1;
      for (let i = from; i >= 0 && from - i < SKIP_TAIL_PARTS; i--) {
        await new Promise((ok) => (W.requestIdleCallback || setTimeout)(ok));
        signal.throwIfAborted();
        const part = list.parts[i];
        if (part.seconds < 0.1) continue;   // огрызок в конце дорожки декодер не берёт
        const end = soundEnd(await hlsAudio(part, ctx, signal));
        if (!end) continue;
        const at = part.at + Math.min(end, part.seconds);
        return list.seconds - at > 3 ? at : 0;
      }
      return 0;
    }

    // запомненное или найденное сейчас; у другой версии видео (другая длина) ищется заново
    async function tailEnd(key, duration, list, signal) {
      const saved = await skipTails.get(key).catch(() => null);
      if (saved && Math.abs(saved.duration - duration) <= 1) return saved.end;
      const end = await tailFind(list, signal);
      await skipTails.set(key, { duration, end }).catch((e) => log('конец звука не сохранён:', e && e.message));
      return end;
    }

    // ---------- пропуск: отпечаток звука ----------
    // Каждые 32 мс одно 32-битное число. Окно 256 мс, 33 полосы 200–3400 Гц; бит = «перепад между соседними полосами вырос или упал
    // за 128 мс». Громкость и ровная окраска звука на биты не влияют; 0 = тихо, такие места ни с чем не совпадают.
    // Одной функцией без ссылок наружу: её текст целиком уезжает в Worker.
    function audioPrints() {
      const RATE = 8000, HOP = 256, STEP = HOP / RATE;
      const WIN = 2048, BANDS = 33, LOW = 200, HIGH = 3400, BACK = 4;
      const QUIET = 45;             // на столько дБ тише громких мест серии = тишина

      // --- отпечаток -------------------------------------------------------------------------

      function fft(re, im, cos, sin) {
        const n = re.length;
        for (let i = 1, j = 0; i < n; i++) {
          let bit = n >> 1;
          for (; j & bit; bit >>= 1) j ^= bit;
          j ^= bit;
          if (i < j) { let t = re[i]; re[i] = re[j]; re[j] = t; t = im[i]; im[i] = im[j]; im[j] = t; }
        }
        for (let len = 2; len <= n; len <<= 1) {
          const half = len >> 1, step = n / len;
          for (let i = 0; i < n; i += len) for (let k = 0; k < half; k++) {
            const c = cos[k * step], s = sin[k * step], a = i + k, b = a + half;
            const x = re[b] * c + im[b] * s, y = im[b] * c - re[b] * s;
            re[b] = re[a] - x; im[b] = im[a] - y; re[a] += x; im[a] += y;
          }
        }
      }

      // Копит звук кусками любой длины и держит в памяти только хвост в одно окно. speed: во сколько раз запись идёт быстрее образца
      // (25/24 для «PAL»): шаг и полосы сдвигаются так, что числа совпадают с образцом.
      class Printer {
        constructor(speed = 1) {
          this.hop = HOP / speed;
          this.tail = new Float32Array(0);
          this.start = 0; this.frames = 0;                // номер первого отсчёта в tail; сколько окон уже посчитано
          this.bits = []; this.loud = [];                 // громкость нужна только чтобы отличить тишину
          this.old = Array.from({ length: BACK }, () => null);
          this.edges = Array.from({ length: BANDS + 1 }, (_, i) => Math.round(LOW * speed * (HIGH / LOW) ** (i / BANDS) * WIN / RATE));
          this.window = Float32Array.from({ length: WIN }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / WIN));
          this.cos = Float32Array.from({ length: WIN / 2 }, (_, i) => Math.cos(2 * Math.PI * i / WIN));
          this.sin = Float32Array.from({ length: WIN / 2 }, (_, i) => Math.sin(2 * Math.PI * i / WIN));
          this.re = new Float32Array(WIN); this.im = new Float32Array(WIN);
        }

        push(pcm) {
          const all = new Float32Array(this.tail.length + pcm.length);
          all.set(this.tail); all.set(pcm, this.tail.length);
          let at = Math.round(this.frames * this.hop) - this.start;
          for (; at + WIN <= all.length; at = Math.round(this.frames * this.hop) - this.start) { this.frame(all, at); this.frames++; }
          this.tail = all.slice(Math.min(at, all.length));
          this.start += Math.min(at, all.length);
          return this;
        }

        frame(pcm, at) {
          const { re, im, edges } = this;
          for (let i = 0; i < WIN; i++) { re[i] = pcm[at + i] * this.window[i]; im[i] = 0; }
          fft(re, im, this.cos, this.sin);
          const e = new Float32Array(BANDS);
          let sum = 0;
          for (let b = 0; b < BANDS; b++) {
            let p = 0;
            for (let k = edges[b]; k < Math.max(edges[b + 1], edges[b] + 1); k++) p += re[k] * re[k] + im[k] * im[k];
            sum += p; e[b] = Math.log(p + 1e-9);
          }
          const was = this.old[this.frames % BACK] || e;
          let bits = 0;
          for (let b = 0; b < 32; b++) if (e[b] - e[b + 1] > was[b] - was[b + 1]) bits |= 1 << b;
          this.old[this.frames % BACK] = e;
          this.bits.push(bits);
          this.loud.push(10 * Math.log10(sum + 1e-9));
        }

        // start: с какой секунды серии начался звук (для титров); время в ответах считается от начала серии
        done(start = 0) {
          const loud = Float32Array.from(this.loud);
          const top = Float32Array.from(loud).sort()[Math.floor(loud.length * 0.95)];
          const bits = Uint32Array.from(this.bits, (x, i) => (loud[i] < top - QUIET || loud[i] < -40 ? 0 : x));
          return { bits, start, step: this.hop / RATE };
        }
      }

      // --- поиск общего отрезка --------------------------------------------------------------

      function ones(x) {
        x -= (x >>> 1) & 0x55555555;
        x = (x & 0x33333333) + ((x >>> 2) & 0x33333333);
        return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24;
      }

      // Очки кадра: у чужих кадров отличается в среднем 16 бит из 32, у одинаковых 2–8, под чужим голосом 10–14.
      // Сумма «PAR минус отличия» на чужом звуке падает, на общем растёт: самый выгодный отрезок и есть общий.
      const PAR = 13, BLANK = -1;

      // Лучший отрезок на одном сдвиге: b[i + shift] против a[i]
      function bestRun(a, b, shift, every, first = 0, end = a.length) {
        let sum = 0, from = 0, best = 0, s = 0, e = 0;
        const lo = Math.max(first, -shift), hi = Math.min(end, b.length - shift);
        for (let i = lo + (every - lo % every) % every; i < hi; i += every) {
          const x = a[i], y = b[i + shift];
          if (sum <= 0) { sum = 0; from = i; }
          sum += x && y ? PAR - ones(x ^ y) : BLANK;
          if (sum > best) { best = sum; s = from; e = i; }
        }
        return { score: best * every, from: s, to: e + 1, shift };
      }

      const SPARSE = 4;                  // в a берём каждый 4-й кадр, сдвиг в b перебираем каждый: точность 32 мс при четверти работы
      const SURE = 2.5;                  // во сколько раз отрезок должен быть заметнее случайного совпадения
      const frames = (sec) => Math.round(sec / STEP);
      const PIECE = frames(2);           // куски короче 2 с не берём вовсе
      const LATE = 4;                    // конец отрезка окно видит на 4 кадра позже (измерено); начало гуляет в обе стороны, его не трогаем

      // Куски, общие для A и B, без наложений; noise: счёт, который набирают сдвиги, где ничего общего нет
      function pieces(A, B) {
        const runs = [], out = [];
        for (let d = PIECE - A.length; d < B.length - PIECE; d++) {
          const r = bestRun(A, B, d, SPARSE);
          if (r.score > 0) runs.push(r);
        }
        runs.sort((x, y) => y.score - x.score);
        const noise = runs.length ? Math.max(runs[Math.floor(runs.length * 0.02)].score, 60) : 60;
        for (const r of runs) {
          if (r.score < noise * SURE) break;
          // занятое уже найденными кусками (в a и в b) отрезаем: у плывущей записи соседние куски заходят друг на друга краями
          let p = bestRun(A, B, r.shift, 1), lo = 0, hi = A.length;
          for (const f of out) for (const move of [0, f.shift - r.shift]) {
            const from = f.from + move, to = f.to + move;
            if (p.from >= to || from >= p.to) continue;
            if (p.from < from) hi = Math.min(hi, from); else lo = Math.max(lo, to);
          }
          if (lo || hi < A.length) p = bestRun(A, B, r.shift, 1, lo, hi);
          if (p.to - p.from >= PIECE && p.score >= noise * SURE) out.push(p);
        }
        return { out, noise };
      }

      // Соседние куски почти на одном сдвиге это одна заставка: внутри был чужой голос, название серии или запись чуть плыла по скорости
      function chain(list) {
        const out = [];
        for (const p of list.sort((x, y) => x.from - y.from)) {
          const last = out[out.length - 1], len = p.to - p.from;
          if (last && Math.abs(p.shift - last.shift) < frames(1) && p.from - last.a[1] <= Math.max(frames(3), 0.5 * Math.min(len, last.a[1] - last.a[0]))) {
            last.a[1] = p.to; last.b[1] = p.to + p.shift; last.shift = p.shift; last.score += p.score;
          } else out.push({ a: [p.from, p.to], b: [p.from + p.shift, p.to + p.shift], shift: p.shift, score: p.score });
        }
        return out;
      }

      // Общие отрезки в кадрах, лучший первым. power: во сколько раз заметнее случайного совпадения
      function matches(A, B, min, max) {
        const { out, noise } = pieces(A, B);
        const edge = ([from, to]) => [from < frames(1) ? 0 : from, to - LATE];   // первая секунда серии: заставка начинается с нуля
        return chain(out)
          .map((s) => ({ a: edge(s.a), b: edge(s.b), power: s.score / noise }))
          .filter((s) => s.a[1] - s.a[0] >= frames(min) && s.a[1] - s.a[0] <= frames(max))
          .sort((x, y) => y.power - x.power);
      }

      const seconds = (print, span) => span.map((i) => print.start + i * print.step);

      // --- память о заставке сериала ---------------------------------------------------------

      const MARGIN = frames(10);         // запас вокруг образца: если край в первой паре закрыл голос, следующая серия его раздвинет

      // Самый длинный общий отрезок первой пары серий (короткий рядом это обычно «в прошлых сериях») или null: { from, to (секунды в a), other: [с, до] в b, theme: { bits, from, to, seen } }. 30 с заставки ≈ 6 КБ
      function learn(a, b, { min = 4.5, max = 150 } = {}) {
        const best = matches(a.bits, b.bits, min, max).sort((x, y) => (y.a[1] - y.a[0]) - (x.a[1] - x.a[0]))[0];
        if (!best) return null;
        const [from, to] = best.a, cut = Math.max(0, from - MARGIN);
        const [start, end] = seconds(a, [from, to]);
        return { from: start, to: end, other: seconds(b, best.b), theme: { bits: a.bits.slice(cut, to + MARGIN), from: from - cut, to: to - cut, seen: 2 } };
      }

      // Место образца в новой серии: { from, to, theme } или null. theme: образец, уточнённый этой серией; его и надо сохранить
      function locate(theme, print) {
        const size = theme.to - theme.from;
        for (const m of matches(theme.bits, print.bits, 2, 1e6)) {
          const inside = Math.min(m.a[1], theme.to) - Math.max(m.a[0], theme.from);
          if (inside < size * 0.35) continue;
          const from = Math.min(theme.from, m.a[0]), to = Math.max(theme.to, m.a[1]);
          const span = [m.b[0] - (m.a[0] - from), m.b[1] + (to - m.a[1])].map((i) => Math.min(Math.max(i, 0), print.bits.length));
          const [start, end] = seconds(print, span);
          return { from: start, to: end, theme: { ...theme, from, to } };
        }
        return null;
      }

      // Можно ли показывать кнопку: длинному общему отрезку верим с первой пары, короткий ждёт третьей серии
      // (иначе за заставку сойдёт кусок «в прошлых сериях» или повторённая музыка)
      const trusted = (theme) => theme.seen >= 3 || (theme.to - theme.from) * STEP >= 15;

      return { RATE, Printer, learn, locate, trusted };
    }

    // ---------- пропуск: поиск по звуку ----------
    // Качается самая лёгкая дорожка (озвучка на музыке не мешает), ступенями и только пока фильму хватает буфера. Образец заставки
    // и найденное по сериям лежат в своей базе (ключ: сериал и сезон), еженедельная замена базы меток их не трогает.
    // Пределы трафика на серию: пока образца нет, сравниваются две серии (PAIR), часть предела заставка оставляет титрам (KEEP).
    const HEAR_AFTER = 30, HEAR_BUFFER = 30, HEAR_PAIR = 40e6, HEAR_KEEP = 10e6, HEAR_LIMIT = 15e6, HEAR_AROUND = 45, HEAR_EDGE = 5, HEAR_MISSES = 2;
    const HEAR_STEPS = { intro: [180, 360, 600], outro: [120, 300] };
    // окно ступени: заставка от начала, титры от конца; не дальше середины серии
    const hearZone = (kind, step, seconds) => (kind === 'intro' ? [0, Math.min(step, seconds / 2)] : [Math.max(seconds - step, seconds / 2), seconds]);
    const skipThemes = rikiIdb('riki-skip-intro');
    const skipKey = (media) => (media.imdb || 'site:' + media.film) + '.' + media.season;   // сериал и сезон

    // тело Worker: копит звук двух серий и отвечает, где в текущей общий отрезок
    function listenJob(P) {
      const tracks = { cur: new Map(), other: new Map() };   // секунда начала куска → отсчёты
      // куски встают на свои места по времени: пропущенное заполняется тишиной, иначе всё после дыры съедет
      const print = (name, speed) => {
        const parts = [...tracks[name]].sort((a, b) => a[0] - b[0]), p = new P.Printer(speed), from = parts[0][0];
        let n = 0;
        for (const [at, pcm] of parts) {
          const pos = Math.round((at - from) * P.RATE);
          if (pos > n) { p.push(new Float32Array(pos - n)); n = pos; }
          p.push(pcm.subarray(n - pos));
          n = Math.max(n, pos + pcm.length);
        }
        return p.done(from);
      };
      // 25/24 и обратно («PAL») пробуются, только если обычная скорость не нашла
      const find = (theme, speeds) => {
        for (const speed of speeds) {
          const hit = P.locate(theme, print('cur', speed));
          if (hit) return hit;
        }
        return null;
      };
      self.onmessage = ({ data: m }) => {
        if (m.pcm) { tracks[m.name].set(m.at, m.pcm); return; }
        if (m.drop) { tracks[m.drop].clear(); return; }
        // пара: отрезок сразу в текущей серии (образец вырезан из неё же, искать его в ней заново нельзя: раздуется на запас)
        const hit = m.theme ? find(m.theme, m.wide ? [1, 25 / 24, 24 / 25] : [1]) : P.learn(print('cur', 1), print('other', 1));
        if (hit) {
          hit.theme.eps = [...new Set([...((m.theme && m.theme.eps) || []), ...m.eps])];
          hit.theme.seen = hit.theme.eps.length;
          hit.trusted = P.trusted(hit.theme);
        }
        postMessage(hit);
      };
    }

    // ждать, пока фильму хватает буфера и его смотрят; о причине ожидания говорит tell
    async function hearCalm(signal, tell) {
      for (;;) {
        signal.throwIfAborted();
        const v = S.video, still = v.paused || D.hidden;
        if (!still && !v.seeking && bufAhead(v) >= Math.min(HEAR_BUFFER, v.duration - v.currentTime - 1)) break;
        tell({ state: still ? 'paused' : 'wait' });
        await new Promise((ok) => setTimeout(ok, 1000));
      }
      await new Promise((ok) => (W.requestIdleCallback || setTimeout)(ok));
    }

    // один кусок: отсчёты ровно по длине из плейлиста (иначе время уползает) и секунда последнего звука в нём
    async function hearPart(part, ctx, signal, spent, calm) {
      for (;;) {
        await calm();
        const one = new AbortController(), cut = () => one.abort();
        signal.addEventListener('abort', cut);
        S.video.addEventListener('waiting', cut);   // фильму не хватило сети: уступаем сразу, кусок возьмём позже
        try {
          const sound = await hlsAudio(part, ctx, one.signal, (n) => { spent.bytes += n; });
          const pcm = new Float32Array(Math.round(part.seconds * ctx.sampleRate)), n = sound.numberOfChannels;
          for (let c = 0; c < n; c++) {
            const x = sound.getChannelData(c);
            for (let i = Math.min(x.length, pcm.length) - 1; i >= 0; i--) pcm[i] += x[i] / n;
          }
          const end = soundEnd(sound);
          return { pcm, loud: end ? part.at + Math.min(end, part.seconds) : 0 };
        } catch (e) {
          if (signal.aborted || !one.signal.aborted) throw e;
        } finally {
          signal.removeEventListener('abort', cut);
          S.video.removeEventListener('waiting', cut);
        }
      }
    }

    // media: серия сериала; kinds: чего не хватает ('intro', 'outro'); found(метка) зовётся по мере нахождения; tell(ход) говорит, что
    // происходит: { state: 'listen', done, total (секунды звука), bytes } | 'wait' | 'paused', а в конце итог 'found' (left: сколько ещё
    // серий до прыжка без кнопки) | 'similar' | 'none' | 'limit' | 'alone' | 'muxed'; again: забыть прошлые промахи сезона
    const HEAR_RANK = ['alone', 'limit', 'none', 'similar', 'found'];
    async function skipListen(media, kinds, duration, signal, found, tell, again) {
      const key = skipKey(media), ep = media.episode;
      const rec = (await skipThemes.get(key)) || {};
      // время звука и видео идёт от одного начала; дорожка бывает короче видео, отрезки от этого не сдвигаются
      let out = { state: 'alone' };
      const rank = (state, left) => { if (HEAR_RANK.indexOf(state) >= HEAR_RANK.indexOf(out.state)) out = { state, left }; };
      const give = (kind, x, theme) => {
        if (!x.trusted) { rank('similar'); return; }
        found({ kind, start: x.start, end: Math.min(x.end, duration), len: x.after ? duration : x.end, sure: theme.seen >= 3 });
        rank('found', Math.max(0, 3 - theme.seen));
      };
      const todo = [];
      for (const kind of kinds) {
        const r = rec[kind] || (rec[kind] = { theme: null, at: 0, miss: 0, found: {} });
        const old = r.found[ep];
        if (again) r.miss = 0;
        if (old && Math.abs(old.duration - duration) <= 3) give(kind, old, r.theme);
        else if (r.miss < HEAR_MISSES) todo.push(kind);
        else rank('none');
      }
      if (!todo.length) { tell(out); return; }
      const master = media.sources[0].url, bad = new Set(), spent = { bytes: 0 };
      const calm = () => hearCalm(signal, tell);
      await calm();
      const first = await hlsAudioPick(master, rec.name, bad, signal);
      if (!first) { tell({ state: 'muxed' }); return; }   // нет отдельной дорожки, которую возьмёт декодер
      rec.name = first.name;
      const next = S.adapter.neighbor(media), tracks = { cur: first, other: null };
      // секунда начала куска → { end: где кончается, loud: последний звук }
      const loaded = { cur: new Map(), other: new Map() };
      // сколько секунд звука слушаем на этой ступени и сколько из них уже есть
      let total = 0;
      const progress = () => {
        const done = [...loaded.cur, ...loaded.other].reduce((a, [at, x]) => a + x.end - at, 0);
        tell({ state: 'listen', done: Math.min(done, total), total, bytes: spent.bytes });
      };
      const listen = async () => { await calm(); progress(); };
      const job = blobWorker(audioPrints + '\n(' + listenJob + ')(audioPrints());'), ctx = new W.OfflineAudioContext(1, 1, 8000);
      const ask = (m) => new Promise((ok, fail) => {
        job.worker.onmessage = (e) => ok(e.data);
        job.worker.onerror = (e) => fail(new Error(e.message || 'Worker не запустился'));
        job.worker.postMessage(m);
      });
      const drop = (side) => { loaded[side].clear(); job.worker.postMessage({ drop: side }); };
      const pick = async (side, url, name) => { drop(side); tracks[side] = await hlsAudioPick(url, name, bad, signal); return tracks[side]; };
      // false: кончился предел трафика
      const load = async (side, [from, to], limit) => {
        for (const part of tracks[side].parts) {
          // огрызок в конце дорожки (сотые секунды) декодер не берёт
          if (part.seconds < 0.1 || part.at + part.seconds <= from || part.at >= to || loaded[side].has(part.at)) continue;
          if (spent.bytes >= limit) return false;
          let x;
          try { x = await hearPart(part, ctx, signal, spent, listen); } catch (e) {
            if (e.name !== 'EncodingError') throw e;
            bad.add(tracks[side].name);   // не тот кодек: берём следующую по весу дорожку
            if (!await pick(side, side === 'cur' ? master : next.url, tracks.cur.name)) throw e;
            return load(side, [from, to], limit);
          }
          loaded[side].set(part.at, { end: part.at + part.seconds, loud: x.loud });
          job.worker.postMessage({ name: side, at: part.at, pcm: x.pcm }, [x.pcm.buffer]);
          progress();
        }
        return true;
      };
      const covered = (side, t) => t <= 0 || t >= tracks[side].seconds || [...loaded[side]].some(([at, x]) => t >= at && t <= x.end);
      // отрезок не упирается в край скачанного, то есть не обрезан
      const whole = (side, from, to) => covered(side, from - HEAR_EDGE) && covered(side, to + HEAR_EDGE);
      const uncut = (hit) => whole('cur', hit.from, hit.to) && (!hit.other || whole('other', ...hit.other));
      let lost = false;   // соседняя серия не читается: в этой серии к ней не возвращаемся
      const loadOther = async (kind, step, limit) => {
        try {
          if (!tracks.other && !await pick('other', next.url, tracks.cur.name)) throw new Error('у соседней серии нет дорожки');
          return await load('other', hearZone(kind, step, tracks.other.seconds), limit);
        } catch (e) {
          if (signal.aborted) throw e;
          log('соседняя серия:', e && e.message);
          lost = true;
          return false;
        }
      };
      try {
        for (const kind of todo) {
          const r = rec[kind], limit = r.theme ? HEAR_LIMIT : HEAR_PAIR - (kind === 'intro' && todo.includes('outro') ? HEAR_KEEP : 0);
          if (spent.bytes >= limit) { rank('limit'); continue; }   // до этого вида очередь не дошла: не промах
          drop('cur'); drop('other');
          // по ступеням, пока не найдётся целый отрезок; pair: сравнение с соседней серией, иначе поиск образца
          const climb = async (pair) => {
            let hit = null;
            for (const [i, step] of HEAR_STEPS[kind].entries()) {
              const [from, to] = hearZone(kind, step, tracks.cur.seconds);
              total = (to - from) * (pair ? 2 : 1);
              let all = await load('cur', hearZone(kind, step, tracks.cur.seconds), limit);
              if (pair) all = await loadOther(kind, step, limit) && all;
              const ready = loaded.cur.size && (!pair || loaded.other.size);
              if (ready) hit = await ask(pair ? { eps: [ep, next.episode] } : { theme: r.theme, eps: [ep], wide: !all || i === HEAR_STEPS[kind].length - 1 });
              if (!all || (hit && uncut(hit))) break;
            }
            return hit;
          };
          let hit = null;
          if (r.theme) {
            const at = kind === 'intro' ? r.at : tracks.cur.seconds - r.at;
            total = 2 * HEAR_AROUND;
            await load('cur', [at - HEAR_AROUND, at + HEAR_AROUND], limit);
            if (loaded.cur.size) hit = await ask({ theme: r.theme, eps: [ep] });
            if (!hit || !uncut(hit)) hit = await climb(false) || hit;
          }
          if (!hit && next && !lost) hit = await climb(true);
          if (!hit) {
            if (lost || (!next && !r.theme)) continue;   // сравнить было не с чем: не промах
            r.miss++;
            rank('none');
          } else {
            const end = tracks.cur.seconds;
            // после титров ещё не тихо больше 5 с: следующую серию сами не включаем (len метки)
            let after = false;
            if (kind === 'outro') { const all = await load('cur', [hit.to, end], limit); after = !all || Math.max(...[...loaded.cur.values()].map((x) => x.loud)) - hit.to > 5; }
            const x = { start: hit.from, end: hit.to, after, trusted: hit.trusted, duration };
            r.theme = hit.theme; r.miss = 0; r.at = kind === 'intro' ? hit.from : end - hit.from; r.found[ep] = x;
            signal.throwIfAborted();
            give(kind, x, hit.theme);
          }
          await skipThemes.set(key, rec);
        }
        tell(out);
      } finally { job.end(); }
    }

    // ---------- пропуск ----------
    // raw: запись серии из базы; marks: метки под эту длительность; prev: время прошлого тика; mark и entry: в какой метке стоим и как
    // в неё попали; kept: что вернули кнопкой; going: с какой серии уже уходим; ended: кому уже сообщили «просмотрено»;
    // extra: длины серии сверх video.duration (аудиосписок, конец звука); tail: отмена их поиска (null: ещё не начинали);
    // after: сцена после титров фильма (0…3, null: не знаем); noted: о ней уже сказали; ready: базу уже спросили; watched: сколько секунд
    // посмотрели подряд; jumped: куда последний раз перемотали; heard: метки по звуку; hear: отмена их поиска (null: ещё не начинали);
    // hearing: что сейчас с поиском (skip-listen.js); ep и user: номер серии и метки человека за сезон; hold: окно меток открыто, сами
    // не прыгаем; view: окно меток перерисовывает себя
    const AS = { id: null, asked: null, raw: null, marks: null, prev: null, mark: null, entry: '', kept: new Set(), going: null, busy: false, ended: null, extra: [], tail: null, after: null, noted: false, ready: false, watched: 0, jumped: null, heard: [], hear: null, hearing: null, serial: false, ep: '0.0', user: null, hold: false, view: () => {}, box: null, show: null, t: 0 };
    const AS_DIM = 8000, AS_UNDO = 5000;
    const skipUser = rikiIdb('riki-skip-user');   // правки человека; недельная замена skip.json их не трогает

    function buildAutoSkip(art) {
      AS.box = el('button', { class: 'up-as', type: 'button' });
      AS.box.hidden = true;
      AS.box.addEventListener('click', () => { AS.box.blur(); asPress(); });
      overVideo(AS.box);
      art.template.$player.appendChild(AS.box);
      // отсчёт перед прыжком стоит на паузе, буферизации, пока видна панель (её будит движение мыши, wake.js) и пока курсор на плашке
      art.on('control', asFlow);
      for (const ev of ['play', 'pause', 'playing', 'waiting', 'canplay']) art.on('video:' + ev, asFlow);
      art.on('video:seeking', () => { if (AS.show && AS.show.kind === 'wait') asHide(); });
      // курсор считается, только если двигался: Chrome сам шлёт события элементу, появившемуся под неподвижным курсором
      const over = (e) => {
        const s = AS.show;
        if (!s || s.kind !== 'wait') return;
        const at = e.clientX + ' ' + e.clientY;
        if (s.at == null) s.at = at; else if (s.at !== at) { s.over = true; asFlow(); }
      };
      AS.box.addEventListener('pointerenter', over);
      AS.box.addEventListener('pointermove', over);
      AS.box.addEventListener('pointerleave', () => { if (AS.show) { AS.show.over = false; AS.show.at = null; asFlow(); } });
    }
    function asHide() {
      clearTimeout(AS.t);
      AS.show = null;
      if (AS.box) AS.box.hidden = true;
    }
    // убрать кнопку пропуска, когда её отрезок кончился; «Вернуть» и надпись живут свой срок
    function asDrop() { if (AS.show && (AS.show.kind === 'skip' || AS.show.kind === 'wait')) asHide(); }
    // kind 'skip': гаснет через 8 с (движение мыши возвращает, см. стили); 'undo': исчезает через 5 с; 'note': надпись на 8 с, не нажимается;
    // 'wait': идёт отсчёт перед прыжком (run отменяет его), срок ведёт asFlow
    function asShow(kind, label, run) {
      const same = kind === 'skip' && AS.show && AS.show.kind === kind && AS.show.label === label;   // «Вернуть» после нового прыжка живёт свои 5 с
      AS.show = { kind, label, run };
      if (same) return;
      clearTimeout(AS.t);
      AS.box.textContent = label;
      AS.box.classList.remove('up-as-dim', 'up-as-wait', 'up-as-still');
      AS.box.disabled = kind === 'note';
      AS.box.hidden = false;
      if (kind === 'wait') return;
      AS.t = setTimeout(() => { if (kind === 'skip') AS.box.classList.add('up-as-dim'); else asHide(); }, kind === 'undo' ? AS_UNDO : AS_DIM);
    }
    // предупредить и прыгнуть через lead секунд; нажатие или Enter: остаться, дальше обычная кнопка
    function asCount(d, lead) {
      const doing = d.act === 'next' ? d.label : d.label.startsWith('Пропустить') ? 'Пропускаю' + d.label.slice('Пропустить'.length) : 'Пропускаю титры';
      asShow('wait', doing, () => { AS.kept.add(d.id); asShow('skip', d.label, () => asRun(d, false)); });
      const fill = el('i');
      fill.style.animationDuration = lead + 's';
      AS.box.append(el('span', null, 'Отмена'), fill);
      AS.box.classList.add('up-as-wait');
      // left: сколько ещё ждать, since: с какого момента идёт (0: стоит)
      Object.assign(AS.show, { id: d.id, left: lead * 1000, since: 0, still: null, over: false, at: null, go: () => { asHide(); asRun(d, true); } });
      asFlow();
    }
    // единственное место, где решается «отсчёт стоит или идёт»; полоска в стилях стоит по тому же признаку
    function asFlow() {
      const s = AS.show;
      if (!s || s.kind !== 'wait') return;
      const v = S.video, still = v.paused || v.readyState < 3 || S.art.template.$player.classList.contains('art-control-show') || s.over;
      if (still === s.still) return;
      s.still = still;
      AS.box.classList.toggle('up-as-still', still);
      clearTimeout(AS.t);
      if (still) { if (s.since) s.left -= performance.now() - s.since; s.since = 0; }
      else { s.since = performance.now(); AS.t = setTimeout(s.go, Math.max(0, s.left)); }
    }

    function asPress() {
      const s = AS.show;
      asHide();
      if (s) s.run();
    }
    // Enter: только по видимой кнопке
    function asKey() {
      const dim = AS.box && AS.box.classList.contains('up-as-dim') && !S.art.template.$player.classList.contains('art-control-show');
      if (!AS.show || AS.show.kind === 'note' || dim || AS.hold || S.host.classList.contains('up-menu-open')) return false;
      asPress();
      return true;
    }

    // новое медиа (или перезагрузка того же): кнопка убрана, «начали внутри метки» снова считается началом.
    // Пропуск выключен в настройках: медиа для него нет, поэтому нет ни базы, ни поиска, ни строки в «Улучшениях»
    const asOn = () => store.get('skip', true);
    function asReset(media) {
      if (!asOn()) media = null;
      asHide();
      AS.prev = null; AS.mark = null; AS.marks = null; AS.jumped = null;
      if (media && media.id === AS.id) return;
      AS.id = media ? media.id : null;
      AS.asked = null; AS.raw = null; AS.after = null; AS.noted = false; AS.going = null; AS.ended = null;
      AS.kept.clear();
      if (AS.tail) AS.tail.abort();
      AS.tail = null; AS.extra = [];
      if (AS.hear) AS.hear.abort();
      AS.hear = null; AS.heard = []; AS.ready = false; AS.watched = 0; AS.hearing = null; AS.user = null;
      AS.serial = !!media && media.episode > 0;
      AS.ep = AS.serial ? media.season + '.' + media.episode : '0.0';
      AS.view();
    }

    // другие длины этой серии: по аудиосписку, а если и он не подошёл, по концу звука. Один раз на серию, без повторов при ошибке
    function asMeasure(media, duration) {
      const list = S.engine && S.engine.audioList && S.engine.audioList();
      if (!list) return;   // отдельной дорожки нет или она ещё не загружена
      const stop = AS.tail = new AbortController();
      AS.extra = [list.seconds]; AS.marks = null;
      if (!skipShorter(AS.raw, [duration, list.seconds])) return;
      tailEnd(media.imdb + '.' + AS.ep, duration, list, stop.signal).then((end) => {
        if (!stop.signal.aborted && end) { AS.extra.push(end); AS.marks = null; }
      }, (e) => { if (!stop.signal.aborted) log('конец звука:', e && e.message); });
    }

    // метки серии: база и звук со сдвигом сезона, поверх них правки человека
    function asMarks(duration) {
      return AS.marks || (AS.marks = withUser(withHeard(pickMarks(AS.raw, [duration, ...AS.extra]), AS.heard), AS.user, AS.ep, duration));
    }

    // чего в метках не хватает и что стоит искать по звуку
    function asWanted() {
      const prefs = { intro: store.get('skipIntro', 'auto'), outro: store.get('skipCredits', 'next') };
      const own = (AS.user && AS.user.eps[AS.ep]) || {};
      return Object.keys(prefs).filter((kind) => prefs[kind] !== 'off' && !own[kind] && !(AS.marks || []).some((m) => m.kind === kind && m.sure));
    }

    // чего нет в базе, то ищем по звуку соседней серии; сам один раз на серию, again: человек просит заново
    function asHear(media, duration, again) {
      const stop = AS.hear = new AbortController();
      const kinds = asWanted();
      if (!kinds.length) return;
      const tell = (x) => { if (!stop.signal.aborted) { AS.hearing = x; AS.view(); } };
      if (!S.adapter.neighbor) { tell({ state: 'alone' }); return; }
      tell({ state: 'listen' });
      const found = (mark) => { AS.heard = [...AS.heard.filter((h) => h.kind !== mark.kind), mark]; AS.marks = null; };
      skipListen(media, kinds, duration, stop.signal, found, tell, again)
        .catch((e) => { if (!stop.signal.aborted) { log('поиск по звуку:', e && e.message); tell({ state: 'error' }); } });
    }

    // правка человека: change меняет запись сезона, она сразу сохраняется и пересчитывает метки
    function asEdit(change) {
      const user = AS.user || (AS.user = { eps: {}, shift: {} });
      change(user);
      skipUser.set(skipKey(S.media), user).catch((e) => warn('метки пропуска не сохранились:', e && e.message));
      asStay();
      AS.view();
    }
    // метки или окно поменялись под текущим местом: внутрь отрезка сами не прыгаем
    function asStay() { AS.marks = null; AS.mark = null; AS.jumped = S.video.currentTime; }

    // фильм пошёл (или открыли окно меток): берём запись серии или фильма и правки, базу обновляем в простое
    function asLoad() {
      const media = S.media;
      if (!media || !AS.id || AS.asked === media.id) return;
      AS.asked = media.id;
      const imdb = media.imdb, ep = AS.ep;   // без номера IMDb базы нет, остаются поиск по звуку и правки
      const read = () => Promise.all([imdb ? skipGet(imdb, ep) : null, imdb && ep === '0.0' ? skipAfter(imdb) : null, skipUser.get(skipKey(media)).catch(() => null)])
        .then(([raw, after, user]) => {
          if (AS.id !== media.id) return;
          AS.raw = raw; AS.after = after; AS.user = user || null; AS.ready = true; AS.marks = null;
          AS.view();
        });
      read();
      if (imdb) (W.requestIdleCallback || setTimeout)(() => { skipUpdate().then((fresh) => { if (fresh) read(); }); });
    }

    function asTick() {
      const v = S.video, media = S.media;
      if (!media || !S.started || v.seeking) return;
      if (!!AS.id !== asOn()) { asReset(media); asLoad(); }   // выключатель тронули на ходу
      if (!AS.id) return;
      if (OM.on || S.art.template.$player.classList.contains('up-pull')) { asHide(); return; }   // «Как в оригинале» и жест перемотки не трогаем
      const time = v.currentTime, was = AS.prev;
      const how = was == null ? 'start' : time >= was && time - was < 3 ? 'play' : 'seek';
      AS.prev = time;
      if (how === 'seek') { AS.ended = null; AS.jumped = time; }   // вернулись пересматривать: место снова сохраняется
      else if (how === 'play') AS.watched += time - was;
      const serial = AS.serial;
      if (!serial && !AS.raw && AS.after == null) return;
      if (!(v.duration > 0 && v.duration < Infinity)) return;
      if (!AS.tail && AS.raw) asMeasure(media, v.duration);
      asMarks(v.duration);
      if (serial && !AS.hear && AS.ready && AS.watched >= HEAR_AFTER) asHear(media, v.duration);
      AS.view();
      if (AS.after != null && !AS.noted && store.get('skipCredits', 'next') !== 'off') {
        const note = afterNote({ marks: AS.marks, duration: v.duration, time, after: AS.after });
        if (note) { AS.noted = true; asShow('note', note); }
      }
      const mark = AS.marks.find((m) => time >= m.start && time < m.end);
      if (!mark) { AS.mark = null; asDrop(); return; }
      // метки пересчитаны (нашлась длина): в тот же отрезок заново не «входим», иначе прыжок после своей перемотки
      // метка могла появиться уже после перемотки внутрь неё: это всё равно перемотка
      if (!AS.mark || mark.kind !== AS.mark.kind) AS.entry = AS.jumped != null && AS.jumped >= mark.start && AS.jumped < mark.end ? 'seek' : how; else if (how === 'seek') AS.entry = 'seek';
      AS.mark = mark;
      const d = skipDecide({
        marks: AS.marks, duration: v.duration, time, entry: AS.entry, paused: v.paused, serial, hasNext: !!media.hasNext, after: AS.after, kept: AS.kept,
        prefs: { intro: store.get('skipIntro', 'auto'), recap: store.get('skipRecap', 'auto'), outro: store.get('skipCredits', 'next'), autoNext: !!media.forward },
      });
      if (!d || AS.going === media.id) { asDrop(); return; }
      // идущий отсчёт пауза не снимает (там d.auto уже ложь), перемотка внутрь отрезка снимает
      if (AS.show && AS.show.kind === 'wait' && AS.show.id === d.id && AS.entry !== 'seek') return;
      if (!d.auto || AS.hold) { asShow('skip', d.label, () => asRun(d, false)); return; }
      const lead = skipLead(d, +store.get('skipWait', '3'), time, v.playbackRate || 1);
      if (lead) asCount(d, lead); else asRun(d, true);
    }

    function asRun(d, auto) {
      if (d.act === 'next') {
        asHide();
        AS.going = S.media.id; AS.busy = true;
        markEnded();
        goNext(0, auto ? 1 : 0).finally(() => { AS.busy = false; });
        return;
      }
      const to = Math.min(d.to, S.video.duration - 0.5);
      S.video.currentTime = to;
      AS.prev = to; AS.mark = null;
      if (auto) asShow('undo', 'Вернуть', () => { AS.kept.add(d.id); S.video.currentTime = d.from; });
    }

    // ---------- пропуск: окно меток ----------
    // Окно того же вида, что у допов (shared/design/panel.css). Пока оно закрыто, здесь только проверка строки меню.
    // Состояние одно, в AS (auto-skip.js): окно его читает, правки уходят через asEdit. Узлы строятся заново, только когда меняется
    // состав меток; значения меняются на месте, чтобы не терялись щелчки, фокус и набранное в поле.
    // open: какую метку правят ('вид номер') или 'add' (выбор новой); shape: состав построенного; fill: чем освежать значения
    const SK = { btn: null, box: null, id: null, open: '', shape: '', fill: [] };
    // вид -> [название, длина новой метки в секундах]
    const SK_KINDS = { recap: ['Пересказ', 30], intro: ['Заставка', 60], outro: ['Титры', Infinity] };
    const SK_FROM = { base: 'база', heard: 'по звуку', user: 'вручную' };
    const SK_END = {
      similar: 'Нашёл похожий кусок, проверю на следующей серии', none: 'Не нашёл: одинаковой заставки в соседних сериях нет',
      alone: 'Сравнить не с чем', muxed: 'Звук вшит в видео, послушать нельзя', limit: 'Не нашёл в пределах трафика на серию',
      error: 'Не получилось скачать звук',
    };
    const SK_BUSY = ['listen', 'wait', 'paused'], SK_AGAIN = ['none', 'alone', 'limit', 'error'];
    const SK_LEAD = 3;   // щелчок по времени: перемотка на столько раньше него

    const skDuration = () => (S.video && S.video.duration > 0 && S.video.duration < Infinity ? S.video.duration : 0);
    const skList = (kind) => (AS.marks || []).filter((m) => m.kind === kind);
    const skTime = (t) => { const r = tenth(t), d = Math.round((r % 1) * 10); return fmt(r) + (d ? ',' + d : ''); };
    const skShift = (s) => (s > 0 ? '+' : s < 0 ? '−' : '') + String(Math.abs(s)).replace('.', ',') + ' с';
    const skNode = (tag, cls, text) => { const n = el(tag, cls ? { class: cls } : null); if (text != null) n.textContent = text; return n; };
    function skButton(key, text, label, run, cls) {
      const b = skNode('button', cls, text);
      b.type = 'button';
      b.dataset.f = key;
      if (label) { b.title = label; b.setAttribute('aria-label', label); }
      // после щелчка мышью фокус не держим: клавиши плеера работают дальше
      b.addEventListener('click', (e) => { if (e.detail) b.blur(); run(e); });
      return b;
    }

    // строка состояния: [текст, доля прослушанного | null]
    function skStatus(duration) {
      if (!AS.ready) return ['Смотрю в базе…'];
      if (!duration) return ['Метки появятся после запуска фильма'];
      const h = AS.hearing;
      if (h && h.state === 'listen') {
        if (!h.total) return ['Слушаю звук…', 0];
        return [`Слушаю звук: ${Math.floor(h.done / 60)} из ${Math.round(h.total / 60)} мин · ${(h.bytes / 1e6).toFixed(1).replace('.', ',')} МБ`, h.done / h.total];
      }
      if (h && h.state === 'wait') return ['Жду, пока фильм загрузится'];
      if (h && h.state === 'paused') return ['Поиск ждёт: фильм на паузе'];
      if (AS.user && AS.user.eps[AS.ep]) return ['Исправлено вами'];
      const from = (src) => (AS.marks || []).filter((m) => m.src === src && SK_KINDS[m.kind]);
      if (h && h.state === 'found' && from('heard').length) {
        return [h.left ? `Нашёл по звуку. До пропуска без кнопки: ещё ${h.left} ${h.left === 1 ? 'серия' : 'серии'}` : 'Нашёл по звуку'];
      }
      const base = from('base');
      if (base.some((m) => m.sure)) return ['Метки из базы'];
      if (base.length) return [base.some((m) => m.other) ? 'Метки из базы, но длина серии другая: только кнопка' : 'Метки из базы, не проверены: только кнопка'];
      if (h) return [SK_END[h.state] || 'Нашёл по звуку'];
      if (!AS.serial) return ['Меток нет'];
      if (!asWanted().length) return ['Меток нет. Пропуск выключен в настройках'];
      return [`Меток нет. Поиск по звуку начнётся через ${Math.max(0, Math.ceil(HEAR_AFTER - AS.watched))} с просмотра`];
    }

    // правка меток одного вида: change меняет список [начало, конец, было]
    function skChange(kind, change) {
      SK.err.textContent = '';
      asEdit((user) => {
        const list = skList(kind).map((m) => [m.start, m.end, m.was]);
        change(list);
        (user.eps[AS.ep] || (user.eps[AS.ep] = {}))[kind] = list;
      });
    }
    // false: такие времена не годятся, причина написана в окне
    function skSet(kind, i, start, end) {
      const d = skDuration();
      const why = Number.isNaN(start + end) ? 'Не понял время. Пример: 2:22,5' : start > d || end > d + 0.05 ? 'Это дальше конца серии'
        : end - start < 1 ? 'Конец должен быть хотя бы на секунду позже начала' : '';
      if (why) { SK.err.textContent = why; return false; }
      skChange(kind, (list) => { list[i] = [tenth(start), tenth(Math.min(end, d)), list[i][2]]; });
      return true;
    }

    // одна граница метки: −1 с, поле, +1 с, «Сейчас»
    function skSide(kind, i, side) {
      const at = side ? 1 : 0, name = side ? 'Конец' : 'Начало', row = skNode('div', 'up-sk-row'), key = kind + i + at;
      const mark = () => skList(kind)[i];
      const set = (t) => { const m = mark(), x = [m.start, m.end]; x[at] = t; return skSet(kind, i, x[0], x[1]); };
      const step = (dir) => (e) => {
        const m = mark(), d = e.shiftKey ? 0.1 : 1, t = (side ? m.end : m.start) + dir * d;
        set(side ? Math.min(skDuration(), Math.max(m.start + 1, t)) : Math.max(0, Math.min(m.end - 1, t)));
      };
      const input = el('input', { type: 'text', 'data-f': key, 'aria-label': `${SK_KINDS[kind][0]}: ${name.toLowerCase()}`, spellcheck: 'false' });
      input.addEventListener('change', () => { input.setAttribute('aria-invalid', String(!set(parseTime(input.value)))); });
      SK.fill.push(() => {
        const m = mark(), text = skTime(side ? m.end : m.start);
        if (input.dataset.v === text) return;   // набранное, но ещё не принятое, не затираем
        input.dataset.v = input.value = text;
        input.removeAttribute('aria-invalid');
      });
      const word = name.toLowerCase();
      row.append(skNode('span', null, name), skButton(key + '-', '−', `${name}: раньше на 1 с (с Shift на 0,1 с)`, step(-1)), input,
        skButton(key + '+', '+', `${name}: позже на 1 с (с Shift на 0,1 с)`, step(1)),
        skButton(key + 'now', 'Сейчас', `Взять текущее время фильма как ${word}`, () => set(here())));
      return row;
    }

    function skItem(kind, i) {
      const [name] = SK_KINDS[kind], id = kind + i, open = SK.open === kind + ' ' + i, mark = () => skList(kind)[i];
      const item = skNode('div'), line = skNode('div', 'up-sk-line'), from = skNode('small'), times = skNode('span', 'up-sk-times');
      // щелчок по строке раскрывает правку (одну за раз), по времени перематывает
      const edit = skButton(id + 'e', '', '', () => { SK.open = open ? '' : kind + ' ' + i; SK.err.textContent = ''; skUpdate(); }, 'up-sk-name');
      edit.append(skNode('b', null, name), from);
      edit.setAttribute('aria-expanded', String(open));
      edit.title = open ? 'Закончить править' : 'Править';
      const seek = [false, true].map((side) => {
        const t = () => (side ? mark().end : mark().start);
        const b = skButton(id + 't' + +side, '', '', () => { S.art.currentTime = Math.max(0, t() - SK_LEAD); });
        SK.fill.push(() => {
          b.textContent = skTime(t());
          b.title = `Перемотать: за ${SK_LEAD} с до ${side ? 'конца' : 'начала'}`;
          b.setAttribute('aria-label', `${name}, ${side ? 'конец' : 'начало'} ${b.textContent}. ${b.title}`);
        });
        return b;
      });
      SK.fill.push(() => { const m = mark(); from.textContent = SK_FROM[m.src] + (m.moved ? ' · сдвиг' : ''); });
      times.append(seek[0], skNode('span', null, '–'), seek[1]);
      line.append(edit, times);
      item.appendChild(line);
      if (!open) return item;
      const acts = skNode('div', 'up-sk-acts');
      const remove = skButton(id + 'x', 'Убрать', 'Убрать метку', () => { SK.open = ''; skChange(kind, (list) => list.splice(i, 1)); });
      // сдвиг: насколько правка разошлась с тем, что дал источник
      const delta = () => { const m = mark(); return m.was ? [tenth(m.start - m.was[0]), tenth(m.end - m.was[1])] : [0, 0]; };
      const season = skButton(id + 's', 'Для всего сезона', '', () => asEdit((user) => { user.shift[kind] = delta(); }));
      SK.fill.push(() => {
        const m = mark(), d = delta(), now = (AS.user && AS.user.shift[kind]) || [0, 0];
        season.hidden = !AS.serial || m.src !== 'user' || (d[0] === now[0] && d[1] === now[1]);
        season.title = `Начало ${skShift(d[0])}, конец ${skShift(d[1])} во всех сериях сезона`;
      });
      acts.append(remove, season);
      item.append(skSide(kind, i, false), skSide(kind, i, true), acts);
      return item;
    }

    // под списком: добавить, вернуть, сдвиг сезона
    function skFoot() {
      const foot = skNode('div', 'up-sk-foot'), add = skNode('div', 'up-sk-acts');
      const kinds = Object.keys(SK_KINDS).filter((kind) => !skList(kind).length);
      if (SK.open !== 'add') add.appendChild(skButton('add', 'Добавить метку', '', () => { SK.open = 'add'; skUpdate(); }));
      else add.appendChild(skNode('span', null, 'С этого места:'));
      for (const kind of SK.open === 'add' ? kinds : []) {
        const [name, len] = SK_KINDS[kind];
        add.appendChild(skButton('add' + kind, name, `Добавить метку «${name}» с этого места`, () => {
          const d = skDuration(), start = tenth(here());
          if (d - start < 1) { SK.err.textContent = 'До конца серии меньше секунды'; return; }
          SK.open = kind + ' 0';
          skChange(kind, (list) => list.push([start, tenth(Math.min(d, start + len))]));
        }));
      }
      add.hidden = !kinds.length;
      const back = skButton('back', 'Вернуть как было', 'Убрать ваши правки этой серии', () => { SK.open = ''; SK.err.textContent = ''; asEdit((user) => { delete user.eps[AS.ep]; }); });
      const shift = skNode('div', 'up-sk-acts'), text = skNode('span');
      shift.append(text, skButton('unshift', 'Убрать сдвиг', '', () => asEdit((user) => { user.shift = {}; })));
      SK.fill.push(() => {
        back.hidden = !(AS.user && AS.user.eps[AS.ep]);
        const list = Object.entries((AS.user && AS.user.shift) || {});
        shift.hidden = !list.length;
        text.textContent = 'Сдвиг сезона: ' + list.map(([kind, d]) => `${SK_KINDS[kind][0].toLowerCase()} ${skShift(d[0])} и ${skShift(d[1])}`).join('; ');
      });
      foot.append(add, back, shift);
      return foot;
    }

    // отрезки под полосой времени, пока окно открыто
    function skSegments(marks, duration) {
      // не в art-progress-highlight: Artplayer навязывает тамошним span свою ширину и сдвиг
      const wrap = S.art.template.$player.querySelector('.art-control-progress-inner');
      if (!wrap) return;
      let box = wrap.querySelector('.up-segs');
      if (!box) { box = el('div', { class: 'up-segs' }); wrap.appendChild(box); }
      box.replaceChildren(...marks.map((m) => el('span', { style: `left:${m.start / duration * 100}%;width:${(m.end - m.start) / duration * 100}%` })));
    }

    function skUpdate() {
      const d = skDuration(), ready = AS.ready && d > 0;
      if (!S.art.controls.show) S.art.controls.show = true;   // полоса с отрезками видна, пока окно открыто
      if (ready) asMarks(d);
      const [status, part] = skStatus(d);
      if (SK.status.textContent !== status) SK.status.textContent = status;
      SK.meter.hidden = part == null;
      if (part != null) SK.meter.firstChild.style.width = Math.round(part * 100) + '%';
      const h = AS.hearing, busy = h && SK_BUSY.includes(h.state);
      SK.search.hidden = !ready || !AS.serial || !S.adapter.neighbor || busy || !asWanted().length || !!(AS.hear && !(h && SK_AGAIN.includes(h.state)));
      SK.search.textContent = AS.hear ? 'Поискать заново' : 'Поискать по звуку';
      // верх окна только растёт, пока окно открыто: список под ним не прыгает при смене состояния
      SK.top.style.minHeight = SK.top.offsetHeight + 'px';
      const marks = ready ? AS.marks.filter((m) => SK_KINDS[m.kind]) : [];
      const shape = [ready, SK.open, ...marks.map((m) => m.kind)].join();
      if (shape !== SK.shape) {
        const focus = SK.box.contains(D.activeElement) ? D.activeElement.dataset.f : null;
        SK.shape = shape;
        SK.fill = [];
        const seen = {};
        SK.list.replaceChildren(...marks.map((m) => skItem(m.kind, seen[m.kind] = (seen[m.kind] ?? -1) + 1)), ...(ready ? [skFoot()] : []));
        if (focus) { const n = SK.box.querySelector(`[data-f="${focus}"]`) || SK.box; n.focus({ preventScroll: true }); }
      }
      for (const fill of SK.fill) fill();
      if (ready) skSegments(marks, d);
    }

    function skSearch() {
      const again = !!AS.hear;
      if (again) AS.hear.abort();
      AS.hearing = null;
      asHear(S.media, skDuration(), again);
      skUpdate();
    }

    const skOutside = (e) => { if (!SK.box.contains(e.target)) skClose(); };
    function skOpen() {
      if (!S.media) return;
      asLoad();
      const box = SK.box = el('div', { class: 'kf-pop up-ext up-sk open', role: 'dialog', 'aria-label': 'Пропуск', tabindex: '-1' });
      const head = skNode('div', 'kf-head');
      head.append(skNode('span', null, 'Пропуск'));
      SK.status = el('div', { class: 'up-sk-status', role: 'status' });
      SK.meter = el('div', { class: 'up-sk-meter', 'aria-hidden': 'true' }, '<i></i>');
      SK.search = skButton('search', '', '', skSearch, 'up-sk-main');
      SK.list = skNode('div', 'up-sk-list');
      SK.top = skNode('div');
      SK.top.append(SK.status, SK.meter, SK.search);
      SK.err = el('div', { class: 'up-sk-err', role: 'alert' });
      const set = el('a', { class: 'up-sk-set', href: R.url + '#riki/player/skip', target: '_blank', rel: 'noopener' }, 'Что пропускать, выключить');
      box.append(head, SK.top, SK.list, SK.err, set);
      overVideo(box);
      for (const ev of ['keydown', 'keyup']) box.addEventListener(ev, (e) => { e.stopPropagation(); if (ev === 'keydown' && e.key === 'Escape') skClose(); });
      D.addEventListener('pointerdown', skOutside, true);
      SK.id = AS.id; SK.open = ''; SK.shape = '';
      AS.hold = true;
      asHide();   // идущий отсчёт снимается: пока окно открыто, сами не прыгаем
      S.host.classList.add('up-sk-open');
      S.host.appendChild(box);
      skUpdate();
      box.focus({ preventScroll: true });
    }
    function skClose() {
      if (!SK.box) return;
      D.removeEventListener('pointerdown', skOutside, true);
      SK.box.remove();
      SK.box = null; SK.fill = [];
      AS.hold = false;
      S.host.classList.remove('up-sk-open');
      const segs = S.host.querySelector('.up-segs');
      if (segs) segs.remove();
      if (SK.id === AS.id) asStay();   // то же видео: внутри отрезка после закрытия сами не прыгаем
    }

    // строка в «Улучшениях»: у сериалов и у фильмов, для которых есть метки
    function skRow() {
      const want = !!AS.id && (AS.serial || !!AS.raw);
      if (!want) SK.btn.remove();
      else if (!SK.btn.isConnected) moreAdd({ name: 'skip', index: 20, html: SK.btn });
    }
    function buildSkipPanel() {
      SK.btn = el('div', { class: 'up-btn', 'aria-label': 'Пропуск', title: 'Заставка, пересказ и титры: метки и правка' }, rkIcon('skip'));
      SK.btn.addEventListener('click', (e) => { e.stopPropagation(); if (SK.box) skClose(); else skOpen(); });
      AS.view = () => {
        skRow();
        if (!SK.box) return;
        if (SK.id !== AS.id) skClose(); else skUpdate();
      };
    }

    // base: где были перед нажатием; back: куда возвращать (null: некуда), после нескольких прыжков подряд это первое место;
    // at и held: когда нажали и держат ли полосу; miss: нажатие только закрывает окно; seen: сколько секунд посмотрели на новом месте
    const JB = { base: 0, back: null, at: -1e9, held: false, miss: false, seen: 0, prev: null, box: null, mark: null, off: null };
    const JB_FAR = 60, JB_SHOW = 8000;   // с и мс: какой прыжок далёкий (столько же смотрим до «остались здесь»), сколько видна кнопка; погасла насовсем, дальше только метка

    function buildJumpBack(art) {
      const { $player, $bottom, $progress } = art.template;
      JB.box = el('button', { class: 'up-as up-jb', type: 'button' });
      JB.box.hidden = true;
      JB.box.addEventListener('click', () => { JB.box.blur(); jbReturn(); });
      JB.box.addEventListener('animationend', () => JB.box.classList.add('up-as-dim'));   // срок ведёт сама полоска: под курсором стоит
      overVideo(JB.box);
      $player.appendChild(JB.box);
      JB.mark = el('i', { class: 'up-jb-mark' });
      JB.mark.hidden = true;
      JB.mark.addEventListener('click', jbReturn);
      // курсор на булавке: подсказка времени прилипает к её месту, а не едет за курсором
      JB.mark.addEventListener('mousemove', (e) => {
        const r = JB.mark.getBoundingClientRect();
        e.stopPropagation();
        $progress.dispatchEvent(new PointerEvent('mousemove', { clientX: r.left + r.width / 2, clientY: e.clientY }));
      });
      overVideo(JB.mark);
      $progress.querySelector('.art-control-progress-inner').appendChild(JB.mark);
      // окна закрываются на pointerdown документа, поэтому, открыты ли они, смотрим раньше: на window
      const down = (e) => {
        const bar = $progress.contains(e.target);
        JB.miss = bar && (S.host.classList.contains('up-menu-open') || !!S.host.querySelector('.up-ext.open'));
        JB.held = bar && !JB.miss;
        if (JB.held) jbFrom();
      };
      const up = () => { if (JB.held) { JB.held = false; JB.at = performance.now(); } };
      const ends = ['pointerup', 'pointercancel'];
      W.addEventListener('pointerdown', down, true);
      for (const n of ends) W.addEventListener(n, up, true);
      JB.off = () => { W.removeEventListener('pointerdown', down, true); for (const n of ends) W.removeEventListener(n, up, true); };
      // Artplayer слушает саму полосу: промах останавливаем на её родителе, когда меню уже увидели свой click
      for (const n of ['mousedown', 'click', 'touchstart']) $bottom.addEventListener(n, (e) => { if (JB.miss && $progress.contains(e.target)) e.stopPropagation(); }, true);
      art.on('video:seeking', jbSeek);
      art.on('video:timeupdate', jbTick);
    }
    // сейчас человек перемотает полосой или цифрой: запомнить, откуда
    function jbFrom() { JB.base = S.video.currentTime; JB.at = performance.now(); }
    function jbSeek() {
      const t = S.video.currentTime;
      JB.prev = null;
      if (!S.started || !(JB.held || performance.now() - JB.at < 1500)) return;
      if (JB.back == null) JB.back = JB.base;
      // этим же нажатием далеко не ушли или сами попали обратно
      if (Math.abs(t - JB.back) <= (JB.back === JB.base ? JB_FAR : 3)) { jbClear(); return; }
      JB.seen = 0;
      JB.box.textContent = blind() ? 'Вернуться назад' : 'Вернуться на ' + fmt(JB.back);
      const left = el('i');
      left.style.animationDuration = JB_SHOW + 'ms';
      JB.box.append(left);
      JB.box.classList.remove('up-as-dim');
      JB.box.hidden = JB.mark.hidden = false;
      JB.mark.style.left = JB.back / S.video.duration * 100 + '%';
    }
    function jbTick() {
      const v = S.video, t = v.currentTime, d = t - JB.prev;
      if (JB.back == null || v.seeking) return;
      if (JB.prev != null && d > 0 && d < 3 && (JB.seen += d) >= JB_FAR) { jbClear(); return; }
      JB.prev = t;
    }
    function jbClear() {
      JB.back = JB.prev = null; JB.seen = 0; JB.at = -1e9;
      if (JB.box) JB.box.hidden = JB.mark.hidden = true;
    }
    function jbReturn() {
      const to = JB.back, ended = S.video.ended;
      if (to == null) return;
      jbClear();
      S.video.currentTime = to;
      if (ended) S.video.play().catch(() => {});
    }
    // промахнулись в самый конец: серию досмотренной не считаем и следующую не включаем
    const jbMissedEnd = () => JB.back != null && JB.seen < 3;
    function jbKey() {
      if (JB.back == null || S.host.classList.contains('up-menu-open') || JB.box.classList.contains('up-as-dim')) return false;
      jbReturn();
      return true;
    }

    // BF: всё про нынешнее видео, null: функции нет. frames: номер куска → кадр; extra: те, что вне редкой сетки; at: секунда под курсором
    const BF_W = 640, BF_GRID = 100, BF_EXTRA = 20, BF_FAR = 180, BF_STEP = 80, BF_FAILS = 3, BF_RETRY = 10000;
    let BF = null;
    const BFV = { cv: null, shown: null };
    const bfOn = () => store.get('barFrames', true) !== false && !!W.VideoDecoder;

    function buildBarFrames(art) {
      BFV.cv = el('canvas', { class: 'up-frame' });
      BFV.cv.hidden = true;
      art.template.$progress.querySelector('.art-control-progress-inner').appendChild(BFV.cv);
      // показывает и прячет CSS вместе с временем под курсором; на касании Artplayer шлёт только 'played'
      art.on('setBar', (type, part, ev) => {
        if (!ev) return;
        if (type === 'hover') bfAim(ev.type === 'mouseleave' ? null : part);
        else if (type === 'played' && /^touch/.test(ev.type)) bfAim(part);
      });
    }

    function setBarFrames(on) {
      store.set('barFrames', !!on);
      if (!on) bfReset(); else if (!BF) bfStart();
    }

    // поток открыт: если в нём есть опорные кадры и декодер их берёт, начинаем
    function bfStart() {
      bfReset();
      const v = bfOn() && S.engine && S.engine.iframeVariant && S.engine.iframeVariant();
      if (!v) return;
      BF = { v, ctl: new AbortController(), list: null, parts: null, frames: new Map(), extra: new Set(), at: null, fly: null, gridAt: -1, timer: 0, fails: 0, failedAt: 0, dec: null, out: null, queue: Promise.resolve() };
      bfGrid(BF);
    }

    function bfReset() {
      const st = BF;
      BF = null;
      BFV.shown = null;
      if (BFV.cv) BFV.cv.hidden = true;
      if (!st) return;
      clearTimeout(st.timer);
      st.ctl.abort();
      if (st.fly) st.fly.ctl.abort();
      if (st.dec && st.dec.state !== 'closed') st.dec.close();
      if (st.out) st.out.close();
      for (const x of st.frames.values()) x.close();
      st.frames.clear();
    }

    // куски плейлиста опорных кадров; null: кодек или упаковка не подходят
    function bfList(st) {
      return st.list || (st.list = (async () => {
        if (!(await W.VideoDecoder.isConfigSupported({ codec: st.v.codec })).supported) return null;
        const p = await hlsText(st.v.url, st.ctl.signal), list = hlsParts(p.text, p.url);
        return (st.parts = list && !list.parts[0].init ? list.parts : null);
      })().catch((e) => { st.list = null; throw e; }));
    }
    // последний кусок не позже секунды t
    function bfPartAt(parts, t) {
      let a = 0, b = parts.length - 1;
      while (a < b) { const m = (a + b + 1) >> 1; if (parts[m].at <= t) a = m; else b = m - 1; }
      return a;
    }

    // в куске после опорного кадра лежит начало следующего: берём по первый NAL другого типа после IDR (5)
    function h264Key(b) {
      let idr = false;
      for (let i = 0; i + 3 < b.length; i++) {
        if (b[i] || b[i + 1] || b[i + 2] !== 1) continue;
        if ((b[i + 3] & 0x1f) === 5) idr = true; else if (idr) return b.subarray(0, b[i - 1] === 0 ? i - 1 : i);
        i += 3;
      }
      return idr ? b : null;
    }
    // декодер один, кадры через него по очереди
    function bfDecode(st, data) {
      const run = async () => {
        if (st !== BF) throw new Error('видео сменилось');
        if (!st.dec || st.dec.state === 'closed') {
          st.dec = new W.VideoDecoder({ output: (f) => { if (st.out) st.out.close(); st.out = f; }, error: () => {} });
          st.dec.configure({ codec: st.v.codec, optimizeForLatency: true });
        }
        st.dec.decode(new W.EncodedVideoChunk({ type: 'key', timestamp: 0, data }));
        await st.dec.flush();
        const frame = st.out;
        st.out = null;
        if (!frame) throw new Error('декодер не дал кадра');
        try { return await W.createImageBitmap(frame, { resizeWidth: BF_W, resizeQuality: 'medium' }); } finally { frame.close(); }
      };
      const out = st.queue.then(run);
      st.queue = out.catch(() => {});
      return out;
    }

    async function bfFrame(st, i, signal, grid) {
      const key = h264Key(pesFromTs(await hlsBytes(st.parts[i], signal), 0xf0, 0xe0));
      if (!key) throw new Error('в куске нет опорного кадра');
      const bm = await bfDecode(st, key);
      if (st !== BF || st.frames.has(i)) { bm.close(); return; }
      st.frames.set(i, bm);
      st.fails = 0;
      if (!grid) st.extra.add(i);
      for (const j of st.extra) {   // старые точные кадры не копим
        if (st.extra.size <= BF_EXTRA) break;
        st.extra.delete(j);
        st.frames.get(j).close();
        st.frames.delete(j);
      }
      bfPaint();
    }
    function bfFail(st, signal, e) {
      if (st !== BF || signal.aborted) return;
      st.fails++;
      st.failedAt = performance.now();
      log('кадр над полосой:', e && e.message);
    }

    // part: доля полосы под курсором, null: курсор ушёл
    function bfAim(part) {
      const st = BF, d = S.video.duration;
      if (!st) return;
      st.at = part == null || !(d > 0) ? null : part * d;
      if (st.at == null) {
        clearTimeout(st.timer);
        st.timer = 0;
        if (st.fly) st.fly.ctl.abort();
      } else {
        BFV.cv.style.setProperty('--p', part);
        // запрос рядом с курсором пусть доедет, далёкий отменяем
        if (st.fly && st.fly.i >= 0 && Math.abs(st.parts[st.fly.i].at - st.at) > Math.max(20, d * 0.02)) st.fly.ctl.abort();
        bfSoon(st);
      }
      bfPaint();
    }
    // не чаще раза в BF_STEP: быстрый провод по полосе не должен сыпать запросами
    function bfSoon(st) {
      if (!st.timer) st.timer = setTimeout(() => { st.timer = 0; bfPump(st); }, BF_STEP);
    }
    // точный кадр под курсором: один запрос за раз
    async function bfPump(st) {
      if (st !== BF || st.fly || st.at == null || (st.fails >= BF_FAILS && performance.now() - st.failedAt < BF_RETRY)) return;
      const fly = st.fly = { i: -1, ctl: new AbortController() };
      try {
        const parts = await bfList(st);
        if (!parts || st !== BF || st.at == null || fly.ctl.signal.aborted) return;
        fly.i = bfPartAt(parts, st.at);
        bfPaint();
        if (!st.frames.has(fly.i) && fly.i !== st.gridAt) await bfFrame(st, fly.i, fly.ctl.signal, false);
      } catch (e) {
        bfFail(st, fly.ctl.signal, e);
      } finally {
        st.fly = null;
        // пока качали, курсор ушёл в другое место
        if (st === BF && st.at != null && st.parts && bfPartAt(st.parts, st.at) !== fly.i) bfSoon(st);
      }
    }

    // сразу ближайший из загруженных, точный заменяет его
    function bfPaint() {
      const st = BF;
      let bm = null;
      if (st && st.parts && st.at != null) {
        bm = st.frames.get(bfPartAt(st.parts, st.at));
        if (!bm) {
          let best = BF_FAR;
          for (const [j, x] of st.frames) { const d = Math.abs(st.parts[j].at - st.at); if (d <= best) { best = d; bm = x; } }
        }
      }
      BFV.cv.hidden = !bm;
      if (!bm || BFV.shown === bm) return;
      BFV.cv.width = bm.width;
      BFV.cv.height = bm.height;
      BFV.cv.getContext('2d').drawImage(bm, 0, 0);
      BFV.shown = bm;
    }

    // порядок редкой сетки: середина, потом середины половин и так далее
    function bfOrder(parts, seconds) {
      const n = Math.min(BF_GRID, parts.length), queue = [[0, n]], out = new Set();
      for (let q = 0; q < queue.length; q++) {
        const [a, b] = queue[q];
        if (a >= b) continue;
        const m = (a + b) >> 1;
        out.add(bfPartAt(parts, (m + 0.5) / n * seconds));
        queue.push([a, m], [m + 1, b]);
      }
      return [...out];
    }
    // фильму хватает буфера (или пауза), и наведение ничего не ждёт
    const bfCalm = (st) => {
      const v = S.video;
      return S.started && !D.hidden && !saveData() && !st.fly && !v.seeking && (v.paused || bufAhead(v) >= Math.min(30, v.duration - v.currentTime - 1));
    };
    // сетка по всему фильму: по одному кадру, после нескольких ошибок подряд бросаем
    async function bfGrid(st) {
      const sleep = () => new Promise((ok) => setTimeout(ok, 1000));
      let order = null, k = 0;
      while (st === BF && st.fails < BF_FAILS) {
        if (!bfCalm(st)) { await sleep(); continue; }
        try {
          if (!order) {
            const parts = await bfList(st);
            if (!parts) return;
            order = bfOrder(parts, S.video.duration);
            continue;
          }
          if (k >= order.length) return;
          const i = order[k];
          if (st.frames.has(i)) st.extra.delete(i);
          else { st.gridAt = i; await bfFrame(st, i, st.ctl.signal, true); }
          k++;
        } catch (e) {
          bfFail(st, st.ctl.signal, e);
          k++;
          await sleep();
        } finally {
          st.gridAt = -1;
        }
      }
    }

    // Числа отдаёт движок (progress()), здесь только показ. Таймер идёт, пока кружок на экране.
    const LI = { el: null, timer: 0, since: 0, moved: 0, got: 0, marks: [] };
    const LI_WAIT = 400, LI_TICK = 200, LI_QUIET = 3000;   // мс: короткие загрузки не мигают; без новых байтов столько — сервер молчит
    const comma = (n, d) => n.toFixed(d).replace('.', ',');
    const megas = (b) => comma(b / 1e6, b < 9.95e6 ? 1 : 0);
    // байт в секунду за последние полторы секунды
    function liSpeed(now, got) {
      const m = LI.marks;
      if (got < LI.got || (m.length && m[0][1] === got)) m.length = 0;   // движок начал счёт заново или байты ещё не шли: ожидание в скорость не входит
      if (got !== LI.got) LI.moved = now;
      LI.got = got;
      m.push([now, got]);
      while (m.length > 2 && now - m[0][0] > 1500) m.shift();
      return now > m[0][0] ? (got - m[0][1]) * 1000 / (now - m[0][0]) : 0;
    }
    // { what: что происходит, more: цифры, part: доля 0..1 или null }
    function liState(now) {
      const p = S.engine && S.engine.progress ? S.engine.progress() : null, speed = liSpeed(now, p ? p.got : 0);
      const quiet = now - Math.max(LI.moved, LI.since), say = (what, more, part) => ({ what, more: more || '', part: part == null ? null : part });
      if (W.navigator.onLine === false) return say('Нет интернета, жду');
      if (S.retryT || (p && p.broken)) { const r = retryText(); return say(r.what, r.more); }
      if (!p) { const st = S.engine && S.engine.autoState && S.engine.autoState(); return say('Загружаю фильм', st && st.speed > 0 ? 'скорость ' + comma(st.speed / 8e6, 1) + ' МБ/с' : ''); }
      if (!p.listed) return say('Узнаю, какое есть качество');
      if (p.size && p.loaded >= p.size && p.done) return say('Скачано, готовлю кадр', megas(p.size) + ' МБ', 1);
      if (!p.loaded) return say('Жду ответа сервера', p.quality ? p.quality + 'p' : '', 0);
      const left = Math.max(0, p.size - p.loaded), size = megas(p.loaded) + ' из ' + (p.exact ? '' : '~') + megas(Math.max(p.size, p.loaded)) + ' МБ';
      if (quiet > LI_QUIET) return say('Сервер молчит ' + Math.round(quiet / 1000) + ' с', size, p.loaded / p.size);
      const eta = speed > 0 ? left / speed : 0;
      return say('Скачиваю ' + (p.quality ? p.quality + 'p' : 'фильм'), size + (speed > 0 ? ' · ' + comma(speed / 1e6, 1) + ' МБ/с · ещё ' + (eta < 1 ? 'меньше секунды' : '~' + Math.ceil(eta) + ' с') : ''), p.loaded / p.size);
    }
    function liPaint() {
      const now = performance.now(), sec = Math.floor((now - LI.since) / 1000), st = liState(now), [what, time, bar, more] = LI.el.children;
      LI.el.classList.toggle('up-li-on', now - LI.since >= LI_WAIT && (!S.retry || !!S.retryT));   // retry без таймера: не загрузилось совсем, об этом уже есть сообщение
      what.textContent = st.what; time.textContent = sec ? sec + ' с' : ''; more.textContent = st.more;
      bar.classList.toggle('up-li-run', st.part == null);
      bar.firstChild.style.transform = st.part == null ? '' : 'scaleX(' + Math.min(1, st.part) + ')';
    }
    function liStop() { clearInterval(LI.timer); LI.timer = 0; if (LI.el) LI.el.classList.remove('up-li-on'); }
    function liShow(on) {
      if (!on || S.destroyed || store.get('loadInfo', true) === false) return liStop();
      if (LI.timer) return;
      LI.since = LI.moved = performance.now(); LI.got = 0; LI.marks = [];
      LI.timer = setInterval(() => (S.destroyed ? liStop() : liPaint()), LI_TICK);
    }
    function bindLoadInfo(art) {
      liStop();
      LI.el = el('div', { class: 'up-li', 'aria-hidden': 'true' }, '<b></b><i></i><div><span></span></div><small></small>');
      art.template.$player.appendChild(LI.el);
      art.on('loading', liShow);
      liShow(art.loading.show);
    }

    // Скорость: байты, принятые за последние 8 с, пока что-то качается (сорванная загрузка, ждущая повтора, это тоже «качается», со скоростью 0).
    // Зажигается, если за эти 8 с заметно меньше нужного и вперёд скачано меньше минуты; гаснет, как только скорости или запаса хватает.
    // Движок без net() (Shaka) строки не даёт. Видна только без панели в углу: та показывает то же самое (fps.js).
    const NW = { el: null, timer: 0, marks: [], idle: 0, on: false, speed: 0 };
    const NW_SPAN = 8000, NW_SHORT = 0.95, NW_LOW = 60;
    // сколько бит в секунду нужно, чтобы фильм не догонял закачку
    const needBits = (st) => st.bitrate * Math.max(0.25, Math.abs(S.video.playbackRate || 1));
    const netSpeedText = () => (NW.speed >= 1000 ? mbit(NW.speed) + ' Мбит/с' : 'Нет сети');
    const enoughText = (st) => 'скачано вперёд ' + fmt(st.buffer);
    function nwSet(on, st) {
      if (on === NW.on) return;
      NW.on = on;
      NW.el.classList.toggle('up-nw-on', on);
      if (on) jrPut({ что: 'сеть не тянет', скорость: Math.round(NW.speed), нужно: Math.round(needBits(st)), запас: Math.round(st.buffer) });
      else jrPut({ что: 'сеть справляется' });
    }
    function nwReset() { NW.marks.length = 0; NW.idle = 0; if (NW.el) nwSet(false); }
    function nwTick() {
      if (D.hidden) { NW.marks.length = 0; return; }
      const eng = S.engine, net = eng && eng.net && eng.net(), st = net && eng.autoState();
      // пока на экране кружок загрузки с подписью, строку прячет CSS: счёт идёт дальше, иначе на рывками идущем фильме она не зажглась бы
      if (!st || !st.bitrate || !S.started || S.video.ended || S.host.classList.contains('up-cv-on') || store.get('netWarn', true) === false) return nwReset();
      const now = performance.now(), m = NW.marks;
      // одна пустая секунда между кусками счёт не обрывает
      NW.idle = net.busy || net.stalled ? 0 : NW.idle + 1;
      if (NW.idle > 1) m.length = 0; else m.push([now, net.bytes]);
      while (m.length > 2 && now - m[1][0] >= NW_SPAN) m.shift();
      const span = m.length ? now - m[0][0] : 0, need = needBits(st);
      NW.speed = span ? (net.bytes - m[0][1]) * 8000 / span : 0;
      nwSet(st.buffer < NW_LOW && (NW.on ? m.length > 0 && NW.speed < need : span >= NW_SPAN - 100 && NW.speed < need * NW_SHORT), st);
      if (!NW.on) return;
      const [speed, rest] = NW.el.children;
      speed.textContent = netSpeedText();
      rest.textContent = (NW.speed >= 1000 ? ' из ' + mbit(need) : '') + ' · ' + enoughText(st);
    }
    function bindNetWarn(art) {
      NW.el = el('div', { class: 'up-nw', 'aria-hidden': 'true' }, '<b></b><span></span>');
      art.template.$player.appendChild(NW.el);
      NW.on = false; NW.marks.length = 0;
      S.video.addEventListener('emptied', nwReset);
      clearInterval(NW.timer);
      NW.timer = setInterval(() => { if (!S.destroyed) nwTick(); }, 1000);
    }

    // ---------- события плеера ----------
    // серия досмотрена (конец видео или уход с титров): сайту сообщаем один раз
    function markEnded() {
      const m = S.media;
      if (!m || AS.ended === m.id) return;
      AS.ended = m.id;
      if (S.adapter.onEnded) { try { S.adapter.onEnded(m); } catch (e) { warn('onEnded', e); } }
    }
    function bindPlayerEvents(art) {
      const v = S.video;
      v.addEventListener('play', () => { S.played = true; S.wantPlay = true; if (S.cold) { S.cold = false; api.emit('started', { media: S.media }); } });   // до первого запуска колесо листает страницу
      art.on('video:timeupdate', () => flushPosition(false, 'time'));
      art.on('video:timeupdate', asTick);
      art.on('video:playing', asLoad);
      for (const ev of ['loadedmetadata', 'timeupdate', 'progress']) art.on('video:' + ev, drawStart);   // после самого Artplayer: он пишет 00:00
      art.on('video:pause', () => { if (S.started) flushPosition(true, 'pause'); });   // до первого воспроизведения позицию не шлём (родной тоже)
      v.addEventListener('pause', () => { S.wantPlay = false; });
      art.on('video:seeked', () => flushPosition(true, 'seeked'));
      art.on('video:playing', () => {
        if (!S.started) { S.started = true; S.startedAt = performance.now(); if (S.engine) S.engine.boost(); omRefresh(); }
      });
      art.on('video:play', () => { if (S.engine && !S.started) S.engine.boost(); if (!S.coverGuard) hideCover(); });
      art.on('video:playing', () => { if (!S.coverGuard) hideCover(); });
      // лоадер Artplayer: до первого play его нет вообще (обложка с кнопкой), после клика он виден, пока грузится поток, и гаснет на playing.
      // Artplayer включает его на loadstart, на waiting/seeking и в `set url('')` при создании (асинхронно) и гасит только на canplay;
      // при «по клику» поток не грузится, canplay не будет, и лоадер крутился бесконечно. Поэтому сам `show` фильтруется: пока обложка
      // ждёт клика, включить его нельзя.
      const ld = art.loading;
      let sd = null;
      for (let o = ld; o && !sd; o = Object.getPrototypeOf(o)) sd = Object.getOwnPropertyDescriptor(o, 'show') || null;   // accessor лежит на базовом классе компонентов
      if (sd && sd.set) {
        Object.defineProperty(ld, 'show', { configurable: true, enumerable: sd.enumerable, get: sd.get, set(v) { sd.set.call(this, !!v && !coverIdle()); } });
      } else warn('лоадер Artplayer: show не переопределить');
      quietLoading();
      art.on('video:playing', () => { art.loading.show = false; });
      art.on('video:ended', () => {
        if (jbMissedEnd()) return;
        flushPosition(true, 'ended');
        markEnded();
        if (!AS.busy && S.media && S.media.hasNext && S.media.forward) goNext(0, 1);   // busy: следующую уже включает пропуск титров
      });
      const quiet = () => S.host.classList.toggle('up-vol-low', v.volume < 0.5);   // значок громкости: одна волна или две
      quiet();
      art.on('video:volumechange', () => { store.set('vol', v.volume); store.set('muted', v.muted); quiet(); });
      art.on('video:loadedmetadata', () => { renderMarks(S.media); updateQualityLabel(); });
      art.on('fullscreen', (on) => {
        applyZoom();
        api.emit('fullscreen', { on });
        if (S.adapter.onFullscreen) S.adapter.onFullscreen(S.media, on, S.fsPending);
        if (!on) closeMenus();
      });
      applyZoom();
      W.addEventListener('resize', applyZoom);
      W.addEventListener('pagehide', () => flushPosition(true, 'hide'));
      D.addEventListener('visibilitychange', () => { if (D.visibilityState === 'hidden') flushPosition(true, 'hide'); });
      // оболочка отслеживает изменение качества у ABR
      setInterval(() => { if (S.engine && S.media) updateQualityLabel(); }, 2000);
    }

    // Тема сайта (krasview-theme) увеличивает интерфейс через CSS zoom на <body>. Внутри такого zoom размеры из
    // getBoundingClientRect и clientX расходятся (клик по полосе перематывает не туда, полный экран мельчает).
    // Поэтому у плеера зум нейтрализуем (1/z), а размеры его интерфейса масштабируем сами через --up-ui.
    function applyZoom() {
      const host = S.host;
      if (!host) return;
      let z = 1;
      try { z = parseFloat(W.getComputedStyle(D.body).zoom) || 1; } catch (e) { /* ignore *∕ }
      if (Math.abs(z - 1) < 0.01) { host.style.removeProperty('zoom'); host.style.setProperty('--up-ui', '1'); }
      else { host.style.zoom = String(1 / z); host.style.setProperty('--up-ui', String(z)); }
    }

    // ---------- центральные кнопки: ▶ и −15 / +15 с ----------
    // На паузе прячутся и появляются вместе со всем, что поверх кадра: общий признак покоя .up-idle (bindIdle в fps.js). Настройка pausehide = .up-pause-hide,
    // без неё на паузе они стоят всегда. Сенсорные экраны ((hover: none)) не прячем: там наведения нет.
    // Фильм пошёл (.up-play): значок и −15 / +15 с исчезают вместе и сразу, даже под курсором. −15 / +15 с потом видны вместе с панелью, но не от
    // того движения, которым запустили (.up-run): мышь должна остановиться на RUN_REST и сдвинуться снова больше чем на RUN_MOVE.
    const RUN_REST = 400, RUN_MOVE = 12;
    const PH = { move: null, run: null };
    const noHover = () => W.matchMedia('(hover: none)').matches;
    const phMark = () => S.host.classList.toggle('up-pause-hide', store.get('pausehide', true) !== false && !noHover());

    // run: где и когда мышь двигалась последний раз с момента запуска; null: кнопки −15 / +15 с живут по обычным правилам
    function phRun(art, on) {
      const c = art.template.$player.classList;
      c.toggle('up-play', on);
      const run = on && !noHover();   // на сенсорном экране ждать движения мыши нечего: ±15 с живут вместе с панелью
      c.toggle('up-run', run);
      PH.run = run ? { at: performance.now(), x: null, y: null } : null;
    }
    function phRunMove(art, e) {
      const r = PH.run, now = performance.now();
      if (!r) return;
      const rested = now - r.at >= RUN_REST;
      if (e.type === 'pointerdown' ? e.pointerType === 'touch' && rested : rested && r.x != null && Math.hypot(e.clientX - r.x, e.clientY - r.y) > RUN_MOVE) {
        PH.run = null;
        art.template.$player.classList.remove('up-run');
        return;
      }
      if (e.type === 'pointerdown') return;
      if (r.x == null || !rested) { r.x = e.clientX; r.y = e.clientY; }
      if (!rested) r.at = now;
    }

    function bindPauseHide(art) {
      const v = S.video, player = art.template.$player;
      phMark();
      v.addEventListener('pause', () => phRun(art, false));
      v.addEventListener('emptied', () => { if (v.paused) phRun(art, false); });   // новая серия: видео встаёт без события pause
      // playing приходит и после перемотки во время фильма: тогда кнопки под курсором не трогаем
      const onPlay = () => { if (!player.classList.contains('up-play')) phRun(art, true); };
      v.addEventListener('play', onPlay);
      v.addEventListener('playing', onPlay);
      PH.move = (e) => phRunMove(art, e);
      for (const n of ['pointermove', 'pointerdown']) D.addEventListener(n, PH.move, { capture: true, passive: true });
    }

    function setPauseHide(on) {
      store.set('pausehide', !!on);
      if (S.art && !S.destroyed) {
        phMark();
        S.art.notice.show = 'Кнопки на паузе: ' + (on ? 'прятать' : 'не прятать');
      }
      return !!on;
    }

    // ---------- «Пауза, когда уходите в другое окно» (GM-ключ `awayPause`, по умолчанию выключено) ----------
    // Уход: вкладка скрыта (сразу, таймеры в скрытой вкладке замедлены) или окно без фокуса дольше AW_WAIT (hasFocus() верхнего
    // документа: фокус во фрейме той же страницы уходом не считается). Продолжаем только свою паузу (ours). Всё, что человек сделал сам,
    // пока его не было (кнопка наушников, медиаклавиша, «картинка в картинке»), отменяет и продолжение, и повторную паузу.
    // Выключено: ни слушателей, ни таймеров, ни подмены video.pause.
    const AW_WAIT = 300, AW_POLL = 500, AW_FS = 1000, AW_EAT = 600, AW_DIALOG = 500, AW_SEEN = 500;
    // away: человека нет; ours: паузу поставили мы; hold: смотрел, когда ушёл (что заиграет само, тоже ставим на паузу);
    // eat: идёт жест возврата, его пауза не считается; backAt: когда мы продолжили фильм
    // lost: фокуса сейчас нет; dialogAt: щелчок по выбору файла или цвета; dialog: эту потерю фокуса вызвало их окно
    // hid: пока человека не было, вкладку скрывали; blind: вернулись по видимости в полном экране, а фокуса ещё нет
    const AW = { ac: null, t: 0, vt: 0, poll: 0, away: false, ours: false, hold: false, eat: false, ate: false, backAt: -1e9, fsAt: -1e9, lost: false, dialogAt: -1e9, dialog: false, hid: false, blind: false, doc: null, frame: null, btn: null };

    const awHidden = () => D.visibilityState === 'hidden';
    const awFocused = () => { try { return AW.doc.hasFocus(); } catch (e) { return true; } };
    // «картинка в картинке» и трансляция на другое устройство: фильм смотрят не здесь, не трогаем
    function awElsewhere(v) {
      return D.pictureInPictureElement === v || !!v.webkitCurrentPlaybackTargetIsWireless || !!(v.remote && v.remote.state && v.remote.state !== 'disconnected');
    }
    // человек сам нажал паузу или воспроизведение: больше ничего за него не решаем
    function awUser() { AW.ours = false; AW.hold = false; }

    function awPause(v) { AW.ours = true; try { v.pause(); } catch (e) { /* ignore *∕ } }

    function awLeave() {
      if (AW.away) return;
      AW.away = true; AW.ours = false; AW.hold = false; AW.hid = false; AW.eat = false; AW.backAt = -1e9;
      const v = S.video, m = S.media;
      if (!v || !m || S.destroyed || S.parked || S.pending || awElsewhere(v)) return;
      // человек только что нажал паузу (наушники, клавиша), а она ещё ждёт своих 250 мс: ставим её сразу, но это его пауза, не наша
      if (MS.want === 'pause') { try { v.pause(); } catch (e) { /* ignore *∕ } return; }
      if (S.started && !v.paused && !v.ended) { AW.hold = true; awPause(v); return; }
      // ещё грузится (серия, запуск, прогрев, после которого ждёт «Играть») или вот-вот включится следующая серия: поставим на паузу,
      // когда пойдёт
      if ((!S.started && (S.warm || S.wantPlay || !v.paused)) || (v.ended && m.hasNext && m.forward)) AW.hold = true;
    }

    function awBack() {
      clearTimeout(AW.t); AW.t = 0;
      if (!AW.away) return;
      const resume = AW.ours;
      AW.away = false; AW.ours = false; AW.hold = false;
      const v = S.video;
      if (!resume || !v || !S.media || S.destroyed || !v.paused || v.ended || awElsewhere(v)) return;
      AW.backAt = performance.now();
      // запрет автозапуска: остаётся пауза, без ошибок
      try { const p = v.play(); if (p && p.catch) p.catch((e) => log('продолжить не дали', e && e.name)); } catch (e) { log('продолжить не дали', e && e.name); }
    }

    // macOS, полный экран: после жеста «назад» на рабочий стол вкладка снова видна, а фокус может не прийти. Уходили через скрытие
    // вкладки и фильм во весь экран: возвратом считается видимость, продержавшаяся AW_SEEN
    const awSeen = () => AW.away && AW.hid && !awHidden() && !!D.fullscreenElement;
    function awSeenDone() {
      AW.vt = 0;
      if (!awSeen()) return;
      AW.blind = true;   // пока фокус не появится или вкладку не скроют, его отсутствие уходом не считается
      awBack();
    }

    function awCheck() {
      if (awHidden()) {
        clearTimeout(AW.t); clearTimeout(AW.vt); AW.t = 0; AW.vt = 0; AW.blind = false;
        awLeave(); AW.hid = true; return;
      }
      if (awFocused()) {
        const a = AW.doc.activeElement;
        AW.frame = a && a.tagName === 'IFRAME' ? a : null;   // фокус во вложенном фрейме: запоминаем, в каком
        AW.lost = false; AW.dialog = false; AW.blind = false;
        awBack(); return;
      }
      // окно выбора файла или цвета забирает фокус сразу после щелчка; позже это уже уход, даже если окно тогда закрыли клавишей Esc
      if (!AW.lost) { AW.lost = true; AW.dialog = performance.now() - AW.dialogAt < AW_DIALOG; }
      if (awSeen()) { if (!AW.vt) AW.vt = setTimeout(awSeenDone, AW_SEEN); return; }
      if (!AW.away && !AW.t && !AW.blind) AW.t = setTimeout(awSettle, AW_WAIT);
    }
    // прошла выдержка: мелькание фокуса, переход в полный экран и системное окно выбора файла или цвета уходом не считаются
    function awSettle() {
      AW.t = 0;
      if (awHidden()) { awLeave(); return; }
      if (awFocused() || AW.dialog) return;
      // фрейм с фокусом убрали со страницы (реклама): Chrome отвечает «фокуса нет», хотя человек никуда не уходил
      if (AW.frame && !AW.frame.isConnected) return;
      if (performance.now() - AW.fsAt < AW_FS) { AW.t = setTimeout(awSettle, AW_WAIT); return; }
      awLeave();
    }

    // Клик или пробел, которым вернулись: фильм уже продолжается (или продолжится прямо сейчас), и тот же жест не должен снова
    // поставить паузу. Глушится только video.pause на время жеста: двойной клик, перемотка и кнопки работают как обычно.
    function awGesture(mine) {
      if (AW.away && !awHidden()) awBack();   // жест пришёл раньше события focus
      if (!mine || performance.now() - AW.backAt > AW_EAT) return;
      AW.backAt = -1e9; AW.eat = true; AW.ate = false;
    }
    function awGestureEnd() {
      if (!AW.eat) return;
      setTimeout(() => {   // после click: он приходит следом за pointerup и keyup в той же задаче
        AW.eat = false;
        if (AW.ate && S.art && !S.destroyed) S.art.notice.show = '';   // Artplayer уже написал «Пауза»
      }, 0);
    }

    function awBind() {
      if (AW.ac || !S.video) return;
      const ac = AW.ac = new W.AbortController(), v = S.video;
      const on = (t, type, f, capture) => t.addEventListener(type, f, { capture: !!capture, signal: ac.signal });
      // Krasview: фильм во фрейме поверх каталога (тот же домен): фокус и его потерю видит верхнее окно
      let top = W;
      try { if (W.top !== W.self && W.top.document) top = W.top; } catch (e) { /* чужой домен: судим по своему документу *∕ }
      AW.doc = top === W ? D : top.document;
      on(D, 'visibilitychange', awCheck);
      for (const w of top === W ? [W] : [W, top]) {
        on(w, 'blur', awCheck);
        on(w, 'focus', awCheck);
      }
      if (top !== W) on(W, 'pagehide', awUnbind);   // фрейм закрыли: в верхнем окне ничего не оставляем
      on(D, 'fullscreenchange', () => { AW.fsAt = performance.now(); });
      on(W, 'click', (e) => { const t = e.target; if (t && t.tagName === 'INPUT' && (t.type === 'file' || t.type === 'color')) AW.dialogAt = performance.now(); }, true);
      const closed = () => { AW.dialog = false; AW.dialogAt = -1e9; };   // выбрали, отменили или уже щёлкают по странице
      for (const type of ['change', 'cancel']) on(D, type, closed, true);
      on(W, 'pointerdown', (e) => { closed(); if (!e.button) awGesture(S.host.contains(e.target)); }, true);
      on(W, 'keydown', (e) => { if ((e.code === 'Space' || e.code === 'KeyK') && !e.repeat && !e.altKey && !e.metaKey && !e.ctrlKey) awGesture(true); }, true);
      for (const type of ['pointerup', 'pointercancel', 'keyup']) on(W, type, awGestureEnd, true);
      // смотрел и ушёл, а видео пошло само (догрузилась серия, движок поднял поток): снова пауза
      on(v, 'playing', () => { if (AW.away && AW.hold && !awElsewhere(v)) awPause(v); });
      // без своего перехвата медиаклавиш (настройка mediaKeys) Chrome включает видео сам: это тоже человек
      on(v, 'play', () => { if (AW.away && S.started && !MS.on) awUser(); });
      on(v, 'enterpictureinpicture', awUser);
      const pause = v.pause;
      v.pause = function () { if (AW.eat) { AW.ate = true; return undefined; } return pause.apply(this, arguments); };
      AW.doneVideo = () => { delete v.pause; };
      // фокус мог уйти из вложенного фрейма (там событий нет): поэтому ещё и проверяем по часам
      AW.poll = setInterval(awCheck, AW_POLL);
      // включили на ходу: где человек сейчас, только запоминаем, паузу ставит следующий уход
      AW.away = awHidden() || !awFocused(); AW.hid = awHidden(); AW.ours = false; AW.hold = false;
      AW.lost = false; AW.dialog = false; AW.dialogAt = -1e9; AW.blind = false;
    }

    function awUnbind() {
      if (!AW.ac) return;
      AW.ac.abort(); AW.ac = null;
      clearTimeout(AW.t); clearTimeout(AW.vt); clearInterval(AW.poll); AW.t = 0; AW.vt = 0; AW.poll = 0;
      AW.doneVideo();
      AW.away = false; AW.ours = false; AW.hold = false; AW.eat = false;
    }

    // запуск плеера. Поднялся, когда человека уже нет (?play, следующая серия с перезагрузкой): что заиграет само, ставим на паузу.
    // Включение настройки на ходу так не делает: там фильм могли смотреть в соседнем окне
    function bindAway() { if (store.get('awayPause', false) === true) { awBind(); AW.hold = AW.away; } }

    function setAwayPause(on) {
      store.set('awayPause', !!on);
      if (on && !S.destroyed) awBind(); else awUnbind();
      awPaint();
    }
    // строка с выключателем в «Улучшениях»
    function awPaint() { if (AW.btn) AW.btn.classList.toggle('is-on', store.get('awayPause', false) === true); }
    function buildAwayRow() {
      AW.btn = el('div', { class: 'up-btn', 'aria-label': 'Пауза при уходе', title: 'Ушли в другое окно: фильм встаёт на паузу. Вернулись: продолжается сам' }, rkIcon('away'));
      awPaint();
      moreAdd({ name: 'away', index: 30, html: AW.btn, plain: true, toggle: () => setAwayPause(store.get('awayPause', false) !== true) });
    }

    // ---------- кнопки −15 / +15 с ----------
    const SKIP_SEC = 15;
    // зажать кнопку и тянуть от центра: шаги растут; обратно за начало: отмена. PULL_PX: сколько тянуть на один шаг
    const PULL_STEPS = [SKIP_SEC, 20, 30, 45, 60, 90, 120, 180, 300, 600], PULL_PX = 32;
    const pullText = (sec) => (sec < 60 ? sec + ' с' : String(sec / 60).replace('.', ',') + ' мин');
    const skipTarget = (d) => Math.min((S.video.duration || 1e9) - 0.5, Math.max(0, seekBase() + d));
    function skipBy(art, d) {
      const t = skipTarget(d);
      art.currentTime = t;   // паузу не трогаем: играло, играет дальше; на паузе остаётся на паузе
      secNote(d, t);
    }
    // нажатие на кнопку или текст поверх кадра не должно дойти до плеера: ни пауза по клику, ни полный экран по двойному клику
    function overVideo(n) {
      for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart', 'touchend']) n.addEventListener(ev, (e) => e.stopPropagation());
    }
    // −15 и +15 по бокам от центральной кнопки. Место под неё держит .up-skip-gap
    function buildSkip(art) {
      const wrap = el('div', { class: 'up-skip' }), player = art.template.$player;
      const big = el('div', { class: 'up-pull-n' }), num = el('b'), to = el('span');
      big.append(num, to);
      const mk = (word, side, icon, dir) => {
        const title = word + ' на ' + SKIP_SEC + ' секунд. Зажмите и тяните ' + side + ', чтобы больше';
        const b = el('button', { class: 'up-skip-b', type: 'button', title, 'aria-label': title }, icon);
        let x0 = null, sec = 0, pulled = false;   // sec: сколько выбрано (0 = отмена); pulled: был жест, щелчок после него не считается
        const show = () => {
          num.textContent = sec ? (dir > 0 ? '+' : '−') + pullText(sec) : 'Отмена';
          to.textContent = sec ? fmt(skipTarget(dir * sec)) : '';
        };
        const stop = () => { x0 = null; player.classList.remove('up-pull'); b.classList.remove('up-pull-on'); };
        b.addEventListener('pointerdown', (e) => {
          if (e.button) return;
          x0 = e.clientX; sec = SKIP_SEC; pulled = false;
          b.setPointerCapture(e.pointerId);
        });
        b.addEventListener('pointermove', (e) => {
          if (x0 == null) return;
          const k = (e.clientX - x0) * dir / PULL_PX;
          if (!pulled && Math.abs(k) < 0.5) return;   // дрожание руки при обычном щелчке
          pulled = true;
          sec = k < -0.5 ? 0 : PULL_STEPS[Math.min(PULL_STEPS.length - 1, Math.max(0, Math.floor(k)))];
          player.classList.add('up-pull'); b.classList.add('up-pull-on');
          show();
        });
        b.addEventListener('pointerup', () => { if (x0 != null && pulled && sec) skipBy(art, dir * sec); stop(); });
        b.addEventListener('lostpointercapture', stop);
        b.addEventListener('click', () => { if (!pulled) skipBy(art, dir * SKIP_SEC); pulled = false; b.blur(); });
        return b;
      };
      wrap.append(mk('Назад', 'влево', rkIcon('skipBack'), -1), el('span', { class: 'up-skip-gap' }), mk('Вперёд', 'вправо', rkIcon('skipFwd'), 1), big);
      overVideo(wrap);
      player.appendChild(wrap);
      S.skipEl = wrap;
    }

    // ---------- колесо ----------
    // Громкость меняется в правой нижней четверти плеера (настройка wheel: quarter | half | full | off), в полном экране над всем кадром;
    // после первого запуска, и на паузе тоже. Всё остальное листает страницу: события не трогаем.
    // ЖЕСТ решается по первому событию и не меняет смысл до паузы WHEEL_GAP: страница едет, и зона может сама оказаться под курсором.
    // Поэтому слушаем колесо на всей странице, даже вне плеера.
    const WHEEL_GAP = 300;
    function bindWheel(host, vol) {
      const box = el('div', { class: 'up-wz', 'aria-hidden': 'true' }, rkIcon('vol', 2) + '<span class="up-wz-l"><i></i></span><span class="up-wz-n"></span>');
      S.art.template.$player.appendChild(box);
      const num = box.querySelector('.up-wz-n');
      const isFs = () => { const f = D.fullscreenElement; return !!f && (f.contains(host) || host.contains(f)); };
      const covered = () => !S.played || host.classList.contains('up-cv-on');
      const mode = () => host.getAttribute('data-wz');
      const inZone = (e) => {
        const m = mode();
        if (m === 'off') return false;
        if (m === 'full' || isFs()) return true;
        const r = host.getBoundingClientRect();
        return e.clientX >= r.left + r.width / 2 && (m === 'half' || e.clientY >= r.top + r.height / 2);
      };
      const G = { vol: false, t: -1e9, acc: 0, peak: 0, fine: false };
      let hide = 0;
      const show = () => {
        const v = S.video, x = v.muted ? 0 : v.volume;
        box.style.setProperty('--v', x); num.textContent = Math.round(x * 100) + '%';
        box.classList.add('up-wz-act');
        clearTimeout(hide); hide = setTimeout(() => box.classList.remove('up-wz-act'), 900);
      };
      // окно, capture: раньше обработчиков самого сайта (на Kinopub есть свой «колесо = громкость»)
      S.onWheel = (e) => {
        if (e.ctrlKey || S.destroyed) return;   // щипок и масштаб страницы
        const now = performance.now(), fresh = now - G.t > WHEEL_GAP;
        G.t = now;
        let dy = e.deltaY;
        if (e.deltaMode === 1) dy *= 33; else if (e.deltaMode === 2) dy *= 400;
        const a = Math.abs(dy);
        if (fresh) {
          const t = e.target;
          G.vol = t instanceof W.Node && host.contains(t) && !(t.closest && t.closest('.up-menu, .up-ext')) && !covered() && a > Math.abs(e.deltaX) && inZone(e);
          G.acc = 0; G.peak = 0; G.fine = a < 50;
        }
        if (!G.vol) return;
        e.preventDefault(); e.stopImmediatePropagation();
        // трекпад: после взмаха система ещё шлёт затухающий хвост; он не должен крутить громкость дальше
        G.peak = Math.max(G.peak, a);
        if (G.fine && G.peak >= 30 && a < G.peak * 0.45) return;
        if (G.acc * dy < 0) G.acc = 0;
        G.acc += dy;
        while (Math.abs(G.acc) >= 60) { vol(G.acc < 0 ? 0.05 : -0.05, true); G.acc -= Math.sign(G.acc) * 60; }
        show();
      };
      W.addEventListener('wheel', S.onWheel, { passive: false, capture: true });
    }

    // ---------- настройка wake: сколько пикселей пройти мышью, 0: сразу ----------
    // Пока фильм идёт и панель спрятана, движение мыши до плеера (Artplayer) не доходит, поэтому и курсор остаётся спрятанным.
    // Остановка дольше WAKE_GAP: следующее движение считаем с нуля, чтобы редкие толчки не складывались.
    const WAKE_GAP = 400;
    function bindWake(host) {
      let way = 0, x = 0, y = 0, t = -1e9;
      host.addEventListener('mousemove', (e) => {
        const need = store.get('wake', 80), shown = S.art.controls.show || S.art.template.$player.classList.contains('art-hover');
        if (!need || shown || e.buttons || S.video.paused) { t = -1e9; return; }
        way = e.timeStamp - t > WAKE_GAP ? 0 : way + Math.hypot(e.clientX - x, e.clientY - y);
        x = e.clientX; y = e.clientY; t = e.timeStamp;
        if (way < need) e.stopPropagation();
      }, true);
    }

    // ---------- ввод ----------
    function bindInput(art) {
      const host = S.host;
      const inField = (t) => t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName));
      D.addEventListener('pointerdown', (e) => { S.armed = host.contains(e.target) || !!(D.fullscreenElement && D.fullscreenElement.contains(e.target)); }, true);
      host.addEventListener('mouseenter', () => { S.armed = true; });
      const vol = (d, quiet) => {
        const v = S.video;
        const nv = Math.min(1, Math.max(0, Math.round((v.muted ? 0 : v.volume) * 100 + d * 100) / 100));
        v.muted = nv === 0; v.volume = nv;
        if (!quiet) art.notice.show = 'Громкость: ' + Math.round(nv * 100) + '%';
      };
      D.addEventListener('keydown', (e) => {
        if (e.altKey || e.metaKey || e.ctrlKey || e.isComposing || inField(e.target)) return;
        if (e.target.closest && e.target.closest('.up-sk')) return;   // в окне меток клавиши нажимают его кнопки
        if (!S.armed || !S.video || !S.media) return;
        const k = e.key, c = e.code;
        const stop = () => { e.preventDefault(); e.stopPropagation(); e.stopImmediatePropagation(); };
        S.gesture = performance.now();
        if (c === 'Space' || c === 'KeyK') { stop(); art.toggle(); }
        else if (k === 'ArrowLeft') { stop(); skipBy(art, e.shiftKey ? -30 : -5); }
        else if (k === 'ArrowRight') { stop(); skipBy(art, e.shiftKey ? 30 : 5); }
        else if (k === 'ArrowUp') { stop(); vol(0.05); }
        else if (k === 'ArrowDown') { stop(); vol(-0.05); }
        else if (c === 'KeyF') { stop(); art.fullscreen = !art.fullscreen; }
        else if (c === 'KeyM') { stop(); S.video.muted = !S.video.muted; art.notice.show = S.video.muted ? 'Звук выключен' : 'Звук включён'; }
        else if (k === '<' || (c === 'Comma' && !e.shiftKey)) { stop(); stepRate(-1); }
        else if (k === '>' || (c === 'Period' && !e.shiftKey)) { stop(); stepRate(1); }
        else if (k === 'Enter' && !e.repeat && !(e.target.closest && e.target.closest('button, a, [role="button"]')) && (asKey() || jbKey())) stop();
        else if (c === 'KeyN') { stop(); goNext(0, 0); }
        else if (c === 'KeyP') { stop(); goNext(1, 0); }
        else if (c === 'KeyA') { stop(); cycleAudio(); }
        else if (c === 'KeyC') { stop(); toggleSubtitle(); }
        else if (c === 'KeyG') { stop(); stepSubShift(-1); }
        else if (c === 'KeyH') { stop(); stepSubShift(1); }
        else if (c === 'KeyO' && store.get('origBtn', true) !== false) { stop(); if (!e.repeat) omPress(); }
        else if (k === 'Escape') { if (host.classList.contains('up-menu-open')) { stop(); closeMenus(); } else if (SK.box) { stop(); skClose(); } }
        else if (k === 'Home') { stop(); if (S.cover && S.cover.resumeAt > 0 && S.host.classList.contains('up-cv-on')) startOver(); else { jbFrom(); art.currentTime = 0; art.notice.show = 'В начало'; } }
        else if (/^Digit[0-9]$/.test(c) && S.video.duration) { stop(); jbFrom(); art.currentTime = S.video.duration * (+c.slice(5)) / 10; seekNote(blind() ? 'Перемотано' : c.slice(5) + '0%', art.currentTime); }
      }, true);
      bindWheel(host, vol);
      bindWake(host);
      lfTidy();
    }

    // ---------- «вернуть родной» ----------
    function nativeHere() {
      if (S.adapter && S.adapter.setNativeHere) S.adapter.setNativeHere(true);
      W.location.reload();
    }

    // ---------- Media Session: AirPods, медиаклавиши (F8), Now Playing ----------
    // Кнопка наушника / F8 идёт в Chrome как действие Media Session. Если у страницы есть свои обработчики (родной Vidstack на Kinopub
    // регистрирует play/pause/seek* на МЕСТНОМ `media-player`, который у нас погашен и ничего не играет), Chrome вызывает их, а не
    // пауза нашего <video>: нажатие уходило в пустоту. Пока плеер наш, обработчики страницы на эти действия не принимаем (помним,
    // вернём при stop), метаданные и playbackState страницы тоже, а свои ставим сами: play/pause/перемотка/пред. и след. серия.
    const MS = { on: false, real: null, page: {}, meta: undefined, state: undefined, protoSA: null, descM: null, descS: null, bound: false, parked: false, install: null, logs: [], timer: 0, want: null };
    // журнал последних команд Media Session (для отладки: window.__uniplayer.msLog()); при up-debug=1 ещё и в консоль
    function msLog(kind, info) {
      const e = { t: Date.now(), kind, ...info };
      MS.logs.push(e); if (MS.logs.length > 80) MS.logs.shift();
      log('mediaSession', kind, info || '');
    }
    api.msLog = () => MS.logs.slice();
    const MS_ACTIONS = ['play', 'pause', 'seekbackward', 'seekforward', 'seekto', 'previoustrack', 'nexttrack', 'stop'];
    function msSession() { try { return W.navigator && W.navigator.mediaSession; } catch (e) { return null; } }
    function msGuard(on) {
      const ms = msSession(), proto = W.MediaSession && W.MediaSession.prototype;
      if (!ms || !proto) return;
      if (on) {
        if (MS.on) return;
        MS.on = true;
        MS.protoSA = Object.getOwnPropertyDescriptor(proto, 'setActionHandler');
        MS.real = proto.setActionHandler;
        MS.descM = Object.getOwnPropertyDescriptor(proto, 'metadata');
        MS.descS = Object.getOwnPropertyDescriptor(proto, 'playbackState');
        try {
          Object.defineProperty(proto, 'setActionHandler', { ...MS.protoSA, value: function (a, f) {
            if (MS.on && MS_ACTIONS.indexOf(a) >= 0) { MS.page[a] = f; return undefined; }
            return MS.real.apply(this, arguments);
          } });
          if (MS.descM && MS.descM.set) Object.defineProperty(proto, 'metadata', { ...MS.descM, set(v) { if (MS.on) MS.meta = v; else MS.descM.set.call(this, v); } });
          if (MS.descS && MS.descS.set) Object.defineProperty(proto, 'playbackState', { ...MS.descS, set(v) { if (MS.on) MS.state = v; else MS.descS.set.call(this, v); } });
        } catch (e) { warn('Media Session: перехват не поставлен', e); }
      } else {
        if (!MS.on) return;
        MS.on = false;
        try {
          if (MS.protoSA) Object.defineProperty(proto, 'setActionHandler', MS.protoSA);
          if (MS.descM) Object.defineProperty(proto, 'metadata', MS.descM);
          if (MS.descS) Object.defineProperty(proto, 'playbackState', MS.descS);
          for (const a of MS_ACTIONS) { if (MS.bound || MS.page[a] !== undefined) MS.real.call(ms, a, MS.page[a] || null); }
          if (MS.meta !== undefined) MS.descM.set.call(ms, MS.meta); else if (MS.bound) MS.descM.set.call(ms, null);
          if (MS.state !== undefined) MS.descS.set.call(ms, MS.state); else if (MS.bound) MS.descS.set.call(ms, 'none');
        } catch (e) { /* ignore *∕ }
        MS.page = {}; MS.bound = false;
      }
    }
    function msSet(a, f) { const ms = msSession(); if (!ms || !MS.on || !MS.real) return; try { MS.real.call(ms, a, f); } catch (e) { /* действие не поддерживается *∕ } }
    function msMeta(media) {
      const ms = msSession();
      if (!ms || !MS.on || MS.parked || !MS.bound || !MS.descM || !MS.descM.set || !W.MediaMetadata) return;
      try {
        const init = { title: media.title || D.title || '', artist: W.location.hostname.replace(/^www\./, '') };
        if (media.poster) init.artwork = [{ src: String(media.poster) }];
        MS.descM.set.call(ms, new W.MediaMetadata(init));
      } catch (e) { try { MS.descM.set.call(ms, null); } catch (e2) { /* ignore *∕ } }
      msSet('nexttrack', media.hasNext && S.adapter.next ? () => { msLog('nexttrack', {}); goNext(0, 0); } : null);
      msSet('previoustrack', media.hasPrev && S.adapter.next ? () => { msLog('previoustrack', {}); goNext(1, 0); } : null);
    }
    function msBind(art) {
      const ms = msSession();
      if (!ms || !MS.on || !MS.real || MS.bound) return;
      MS.bound = true;
      const v = S.video;
      const seekTo = (t) => { if (!isFinite(t)) return; S.gesture = performance.now(); art.currentTime = Math.min((v.duration || 1e9) - 0.5, Math.max(0, t)); };
      // play/pause склеиваем: команды, пришедшие чаще чем раз в 250 мс (система при смене маршрута звука, диктовка, дребезг кнопки),
      // сводятся к последней, и если она совпала с текущим состоянием, плеер не трогается. Одиночное нажатие применяется через 250 мс.
      const want = (name) => {
        msLog(name, { paused: v.paused, t: Math.round(v.currentTime) });
        if (OM.hold) { OM.play = name === 'play'; awUser(); return; }   // «Как было в оригинале» переключается: фильм пустит она сама
        MS.want = name;
        awUser();   // нажал сам, пока был в другом окне: «пауза при уходе» больше не вмешивается
        if (MS.timer) return;
        MS.timer = setTimeout(() => {
          MS.timer = 0;
          const w = MS.want; MS.want = null;
          if (S.destroyed) return;
          if (w === 'pause' && !v.paused) { try { art.pause(); } catch (e) { /* ignore *∕ } }
          else if (w === 'play' && v.paused) { try { const p = art.play(); if (p && p.catch) p.catch(() => {}); } catch (e) { /* ignore *∕ } }
          else msLog('noop', { w, paused: v.paused });
        }, 250);
      };
      MS.install = () => {   // повторный вызов после park безопасен: действия заменяются
        msSet('play', () => want('play'));
        msSet('pause', () => want('pause'));
        msSet('seekbackward', (d) => { msLog('seekbackward', {}); seekTo(v.currentTime - (d && d.seekOffset > 0 ? d.seekOffset : 10)); });
        msSet('seekforward', (d) => { msLog('seekforward', {}); seekTo(v.currentTime + (d && d.seekOffset > 0 ? d.seekOffset : 10)); });
        msSet('seekto', (d) => { msLog('seekto', { to: d && d.seekTime }); if (d && typeof d.seekTime === 'number') seekTo(d.seekTime); });
      };
      MS.install();
      const state = (st) => { if (MS.on && !MS.parked && MS.descS && MS.descS.set) { try { MS.descS.set.call(ms, st); } catch (e) { /* ignore *∕ } } };
      const pos = () => {
        const d = v.duration;
        if (MS.parked || !(d > 0) || !isFinite(d) || !ms.setPositionState) return;
        try { ms.setPositionState({ duration: d, playbackRate: v.playbackRate || 1, position: Math.min(Math.max(0, v.currentTime), d) }); } catch (e) { /* ignore *∕ }
      };
      art.on('video:playing', () => { state('playing'); pos(); });
      art.on('video:pause', () => { state('paused'); pos(); });
      art.on('video:ended', () => { state('paused'); });
      for (const ev of ['video:loadedmetadata', 'video:seeked', 'video:ratechange', 'video:durationchange']) art.on(ev, pos);
      if (S.media) msMeta(S.media);
    }
    // плеер ушёл со страницы фильма: система не должна видеть ни фильма, ни кнопок; перехват обработчиков страницы остаётся
    function msPark() {
      MS.parked = true;
      if (MS.timer) { clearTimeout(MS.timer); MS.timer = 0; }
      MS.want = null;
      const ms = msSession();
      if (!ms || !MS.on || !MS.bound) return;
      for (const a of MS_ACTIONS) msSet(a, null);
      try { if (MS.descM && MS.descM.set) MS.descM.set.call(ms, null); } catch (e) { /* ignore *∕ }
      try { if (MS.descS && MS.descS.set) MS.descS.set.call(ms, 'none'); } catch (e) { /* ignore *∕ }
      try { if (ms.setPositionState) ms.setPositionState(); } catch (e) { /* ignore *∕ }
    }
    function msResume() {
      MS.parked = false;
      if (MS.bound && MS.install) MS.install();
    }

    // ---------- «Скрыть время» (GM-ключ hideTime) ----------
    // Щелчок по времени убирает всё, по чему видно, какое место фильма идёт: полосу, время, «осталось», время в подсказках перемотки
    // и на обложке. На их месте кнопка «Показать время». Выбор запоминается
    const blind = () => store.get('hideTime', false) === true;
    // подсказка перемотки: «−15 с · 1:02:03», а при скрытом времени только «−15 с»
    const seekNote = (what, t) => { S.art.notice.show = blind() ? what : what + '  ·  ' + fmt(t); };
    const secNote = (d, t) => seekNote((d > 0 ? '+' : '−') + Math.abs(d) + ' с', t);
    function setHideTime(on) {
      store.set('hideTime', !!on);
      if (!S.art || S.destroyed) return;
      S.host.classList.toggle('up-blind', !!on);
      if (S.cover) coverResume(S.cover);
      TL.sig = '';
      tlTick();
    }
    function bindHideTime(art) {
      art.controls.add({
        name: 'showtime', position: 'left', index: 36, html: '',
        mounted: ($el) => {
          $el.classList.add('art-control-showtime');
          $el.innerHTML = rkIcon('eye', 1.9, '1.35em') + '<span>Показать время</span>';
          $el.title = 'Вернуть полосу, время и сколько осталось';
          $el.addEventListener('click', (e) => { e.stopPropagation(); setHideTime(false); });
        },
      });
      for (const n of [art.template.$player.querySelector('.art-control-time'), TL.el]) {
        if (!n) continue;
        n.classList.add('up-hidetime');
        n.title = 'Нажмите, чтобы скрыть время и полосу: не будет видно, сколько прошло и сколько осталось';
        n.addEventListener('click', (e) => { e.stopPropagation(); setHideTime(true); });
      }
      S.host.classList.toggle('up-blind', blind());
    }
    // ---------- «до HH:MM (N мин)» рядом со временем ----------
    // Осталось = (длительность − позиция) / скорость; время окончания = сейчас + осталось (на паузе едет вперёд). Обновление раз в секунду
    // и на событиях плеера. Нет конечной длительности (live, NaN, Infinity): не показываем. Если плеер уже 600 px (или правые кнопки
    // подходят вплотную), скобки убираются, если и «до HH:MM» не помещается, прячется всё. Включается GM-ключом `timeLeft`.
    const TL = { on: store.get('timeLeft', true) !== false, el: null, timer: 0, text: '', fmt: null, sig: '' };
    function tlDur(sec) {
      if (sec < 60) return '<1 мин';
      const m = Math.round(sec / 60), h = Math.floor(m / 60), mm = m % 60;
      return h > 0 ? h + ' ч ' + String(mm).padStart(2, '0') + ' мин' : m + ' мин';
    }
    function tlClock(ms) {
      try { if (!TL.fmt) TL.fmt = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }); return TL.fmt.format(new Date(ms)); } catch (e) {
        const d = new Date(ms); return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
      }
    }
    function tlTick() {
      const c = TL.el, v = S.video;
      if (!c || !v || S.destroyed) return;
      const d = span();
      if (!TL.on || !(d > 0) || !isFinite(d)) { c.style.display = 'none'; TL.sig = ''; return; }
      const rate = v.playbackRate > 0 ? v.playbackRate : (S.rate || 1);   // Shaka на буферизации ставит 0
      const left = Math.max(0, (d - here()) / rate);
      const till = 'до ' + tlClock(Date.now() + left * 1000);
      const full = till + ' (' + tlDur(left) + ')';
      const wide = S.host.getBoundingClientRect().width >= 600;
      const set = (t) => { if (c.textContent !== t) c.textContent = t; c.style.display = ''; };
      const fits = () => {
        const r = c.getBoundingClientRect();
        // спрятанные кнопки (серии у фильма) имеют координату 0: берём первую видимую
        const first = S.art.template.$controlsRight && [...S.art.template.$controlsRight.querySelectorAll('.art-control')].find((n) => n.offsetWidth);
        const lim = first ? first.getBoundingClientRect().left : Infinity;
        return !(lim - 8 < r.right);
      };
      const want = wide ? full : till;
      const sig = want + '|' + S.host.clientWidth + '|' + (S.art.template.$controlsRight ? S.art.template.$controlsRight.childElementCount : 0);
      if (sig === TL.sig && c.style.display !== 'none') return;   // текст и ширина те же: вёрстку не трогаем и не читаем
      set(want);
      if (wide && !fits()) set(till);
      if (!fits()) { c.style.display = 'none'; TL.sig = ''; return; }
      TL.sig = sig;
    }
    function bindTimeLeft(art) {
      art.controls.add({
        name: 'timeleft', position: 'left', index: 35, html: '',
        mounted: ($el) => { TL.el = $el; $el.classList.add('art-control-timeleft'); tlTick(); },
      });
      bindHideTime(art);
      const v = S.video;
      for (const ev of ['loadedmetadata', 'durationchange']) v.addEventListener(ev, () => { TL.sig = ''; tlTick(); });
      for (const ev of ['seeked', 'ratechange', 'play', 'pause']) v.addEventListener(ev, tlTick);
      art.on('fullscreen', () => setTimeout(() => { TL.sig = ''; tlTick(); }, 60));
      W.addEventListener('resize', () => { TL.sig = ''; tlTick(); });
      TL.timer = setInterval(() => { if (!D.hidden) tlTick(); }, 1000);
    }
    function setTimeLeft(on) {
      TL.on = !!on;
      store.set('timeLeft', TL.on);
      TL.sig = '';
      tlTick();
      if (S.art && !S.destroyed) S.art.notice.show = 'Осталось и время окончания: ' + (TL.on ? 'показывать' : 'не показывать');
      return TL.on;
    }

    // Браузер иногда застревает на расшифровке: ошибки нет, качать нечего, и сам он не выходит. Зовёт журнал раз в секунду.
    const STUCK_S = 8, STUCK_TRIES = 2, STUCK_GOOD = 30;     // секунд без кадра; попыток подряд; столько секунд показа, и попытки забыты
    const ST = { wait: 0, tries: 0, good: 0 };
    function stuckTick() {
      const v = S.video, eng = S.engine, p = eng && eng.recover && eng.progress();
      if (!p || !S.played || S.cold || S.retryT || D.hidden || v.paused || v.ended) { ST.wait = 0; return; }
      if (v.readyState >= 3) { ST.wait = 0; if (++ST.good >= STUCK_GOOD) ST.tries = 0; return; }
      ST.good = 0;
      ST.wait = p.done && !p.broken ? ST.wait + 1 : 0;
      if (ST.wait < STUCK_S || ST.tries >= STUCK_TRIES) return;
      ST.wait = 0;
      jrPut({ что: 'скачано, а кадра нет: перезапускаю видео', попытка: ++ST.tries, готовность: v.readyState, перемотка: v.seeking, высота: v.videoHeight, видео: eng.bufferedAhead('video'), звук: eng.bufferedAhead('audio') });
      if (ST.tries > 1) aqRelieve('видео застряло');         // второй раз подряд: ещё и уходим с 4K
      eng.recover();
    }

    // ---------- журнал просадок ----------
    // Раз в секунду читаем счётчики <video> (без вёрстки и GPU), раз в JR_ROW секунд складываем строку. Спокойные строки пишем раз в минуту,
    // остальные все. Хранится только в памяти страницы, никуда не отправляется. Адреса сайта, названия фильма и ссылок в нём нет:
    // свои строки состоят из чисел, чужие (допы) проходят через jrClean.
    // «кадров» = сколько кадров страница показала на самом деле (requestVideoFrameCallback). Счётчики <video> под нагрузкой завышают: 17 против 9,8.
    // Допам: __uniplayer.journal.add(кто, что, {числа и короткие строки}) — событие; journal.probe(кто, f) — f() раз в строку, вернуть такой же объект.
    const JR_ROW = 10, JR_MAX = 3000;
    const JR = { rows: [], at: 0, timer: 0, t0: performance.now(), probes: new Map(), n: 0, last: null, acc: null, calmAt: -1e9, src: 0, cb: 0, live: 0, pf: 0, mt: 0, fd: 0, steps: {} };
    const jrText = (s) => String(s).replace(/\S*(?:\/\/|[\p{L}\p{N}_-]\.\p{L}{2,}|\d+\.\d+\.\d+\.\d+)\S*∕giu, '…').slice(0, 80);   // всё похожее на адрес выбрасываем
    function jrClean(o) {
      const r = {};
      let n = 0;
      if (!o || typeof o !== 'object') return r;
      for (const k in o) {
        const v = o[k];
        if (++n > 16) break;
        if (typeof v === 'number') r[jrText(k)] = Number.isFinite(v) ? Math.round(v * 100) / 100 : 0;
        else if (typeof v === 'boolean') r[jrText(k)] = v;
        else if (typeof v === 'string' && v) r[jrText(k)] = jrText(v);
      }
      return r;
    }
    function jrPut(row) {
      const v = S.video, out = Object.assign({ сек: Math.round((performance.now() - JR.t0) / 1000), фильм: v ? Math.round(v.currentTime) : 0 }, row);
      if (JR.rows.length < JR_MAX) JR.rows.push(out); else { JR.rows[JR.at] = out; JR.at = (JR.at + 1) % JR_MAX; }
    }
    const jrAdd = (who, what, data) => jrPut(Object.assign({ что: jrText(who) + ': ' + jrText(what) }, jrClean(data)));
    api.journal = Object.freeze({ add: jrAdd, probe(who, f) { if (typeof f === 'function') JR.probes.set(jrText(who), f); else JR.probes.delete(jrText(who)); } });

    // колбэк зовётся не на каждый кадр (на 1,5× Chrome часть пропускает): показанные считаем по presentedFrames
    function jrFrame(m) {
      const d = m && JR.pf ? m.presentedFrames - JR.pf : 1;
      JR.cb += d > 0 && d < 240 ? d : 1;
      if (!m) return;
      // длительность кадра фильма: шаг mediaTime между соседними кадрами. Берём наименьший повторившийся: при потерях шаг кратный
      const step = d === 1 ? m.mediaTime - JR.mt : 0;
      JR.pf = m.presentedFrames; JR.mt = m.mediaTime;
      if (step < 0.007 || step > 0.2) return;
      const k = Math.round(step * 1000);
      if ((JR.steps[k] = (JR.steps[k] || 0) + 1) >= 3 && !(JR.fd && JR.fd <= step + 0.0015)) JR.fd = step;
    }

    function jrTick() {
      stuckTick();
      const v = S.video, now = performance.now(), l = JR.last;
      const q = v && v.getVideoPlaybackQuality ? v.getVideoPlaybackQuality() : null;
      if (!q || D.hidden || v.paused || v.seeking || v.ended) { JR.last = JR.acc = null; fpsGap(); aqGap(); return; }
      JR.last = { now, tot: q.totalVideoFrames, drop: q.droppedVideoFrames, t: v.currentTime, cb: JR.cb };
      if (!l || q.totalVideoFrames < l.tot) { JR.acc = null; return; }
      const a = JR.acc || (JR.acc = { n: 0, ms: 0, shown: 0, tot: 0, drop: 0, worst: 1e9, main: 0, slip: 0, run: 0, want: 0 });
      const dt = now - l.now, drop = q.droppedVideoFrames - l.drop, tot = q.totalVideoFrames - l.tot, shown = v.requestVideoFrameCallback ? JR.cb - l.cb : tot - drop;
      a.n++; a.ms += dt; a.shown += shown; a.tot += tot; a.drop += drop;
      fpsSample(dt, shown, tot, drop, v.currentTime - l.t);
      aqTick(dt, tot, drop);
      a.worst = Math.min(a.worst, shown * 1000 / dt);
      a.main = Math.max(a.main, dt - 1000);                                              // насколько опоздал сам таймер: занят поток страницы
      a.slip += Math.max(0, dt * (v.playbackRate || 1) / 1000 - (v.currentTime - l.t));    // фильм стоял, секунд
      a.run += v.currentTime - l.t; a.want += dt * (v.playbackRate || 1) / 1000;                 // ход фильма относительно часов: 1 = ровно
      if (a.n < JR_ROW) return;
      JR.acc = null;
      const extra = {};
      let eased = false;
      for (const [who, f] of JR.probes) { try { const r = jrClean(f()); extra[who] = r; if (r['облегчено'] || r['плохо']) eased = true; } catch (e) { /* доп ошибся: строка без него *∕ } }
      const bad = a.drop >= 3 || a.shown < a.tot * 0.85 || a.main > 250 || a.slip > 0.3 || eased;
      if (!bad && now - JR.calmAt < 60000) return;
      if (!bad) JR.calmAt = now;
      const b = v.buffered;
      let ahead = 0;
      for (let i = 0; i < b.length; i++) if (b.start(i) <= v.currentTime && b.end(i) >= v.currentTime) ahead = b.end(i) - v.currentTime;
      jrPut(Object.assign({ кадров: +(a.shown * 1000 / a.ms).toFixed(1), худшая_секунда: Math.round(a.worst), потеряно: a.drop, поток_мс: Math.round(a.main), стоял: +a.slip.toFixed(1), запас: Math.round(ahead), ширина: v.videoWidth, высота: v.videoHeight, уровень: S.engine ? S.engine.currentQuality() : 0, выбрано: String(S.quality), ход_видео: +(a.run / a.want).toFixed(3) }, extra));
    }

    function bindJournal(art) {
      const v = S.video;
      v.addEventListener('waiting', () => { if (!v.seeking && S.played) jrPut({ что: 'ждёт поток', запас: 0 }); });
      v.addEventListener('seeked', () => jrPut({ что: 'перемотка' }));
      let vh = 0;                                          // «Кадр» шлёт resize и сам, при каждой смене зума
      v.addEventListener('resize', () => { if (v.videoHeight && v.videoHeight !== vh) { vh = v.videoHeight; jrPut({ что: 'размер видео', ширина: v.videoWidth, высота: vh }); } });
      v.addEventListener('error', () => jrPut({ что: 'ошибка видео', код: v.error ? v.error.code : 0 }));
      art.on('fullscreen', (on) => jrPut({ что: on ? 'полный экран' : 'не полный экран', ширина: W.innerWidth, высота: W.innerHeight }));
      const my = ++JR.live, seen = (now, m) => { if (my !== JR.live) return; jrFrame(m); v.requestVideoFrameCallback(seen); };
      v.addEventListener('emptied', () => { JR.pf = JR.fd = 0; JR.steps = {}; });
      if (v.requestVideoFrameCallback) v.requestVideoFrameCallback(seen);
      JR.timer = setInterval(jrTick, 1000);
    }

    function saveJournal() {
      const ua = /(Chrome|Firefox|Version)\/(\d+)/.exec(navigator.userAgent) || [];
      const head = { журнал: 'просадки Плеера', плеер: myVersion(), браузер: ua.slice(1).join(' '), система: jrText(navigator.platform), ядер: navigator.hardwareConcurrency || 0, экран: [screen.width, screen.height, W.devicePixelRatio], сохранён_сек: Math.round((performance.now() - JR.t0) / 1000) };
      const rows = JR.rows.slice(JR.at).concat(JR.rows.slice(0, JR.at));
      const text = '{"о": ' + JSON.stringify(head) + ',\n"строки": [\n' + rows.map((r) => JSON.stringify(r)).join(',\n') + '\n]}\n';
      const d = new Date(), p = (n) => String(n).padStart(2, '0');
      const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
      const a = el('a', { href: url, download: 'prosadki-' + d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + '-' + p(d.getHours()) + p(d.getMinutes()) + '.json' });
      (D.body || D.documentElement).appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
      if (S.art && !S.destroyed) S.art.notice.show = 'Журнал просадок сохранён, строк: ' + rows.length;
      return text;
    }

    // ---------- панель ----------
    // Видна ровно тогда же, когда нижняя панель; пока не видна, ничего не считаем и DOM не трогаем. Показываем только измеренное:
    // чего не знаем, того в строке нет. На узком плеере остаётся главное (второстепенное помечено ext).
    // «Показано / должно»: кадры за секунду настоящего времени против частоты фильма × выбранную скорость. Частоту берём из кадров на секунду
    // САМОГО фильма: когда видео замедляется вслед за звуком, браузер пропусков не считает, а первое число падает.
    const FPS_N = 3, FPS_NARROW = 600;
    const FPS_LINE = 56, FPS_LINE_NARROW = 23;   // длиннее строку не делаем: переносим целыми значениями
    // буквы от ширины плеера, чтобы читалось с дивана; сколько их влезает в свою половину кадра (см. .up-fps: поля 32, подпись 5.3em, буква 0.605em)
    const fpsFont = (w) => Math.min(40, Math.max(11, w * 0.0094));
    const fpsFit = (w, f) => Math.min(FPS_LINE, Math.floor((w * 0.49 - 32 - 5.3 * f) / (0.605 * f)));
    // строки сверху вниз и буква класса для стилей
    const FPS_ROWS = { версия: 'i', время: 't', кадры: 'f', видео: 'v', GPU: 'g', вкл: 'o', выкл: 'x', снято: 'e', нейро: 'r', сеть: 'n', звук: 'a', голос: 's', субт: 'u', метки: 'm' };
    const FPS_WIDE = 5000;         // мс: столько блок помнит ширину исчезнувшей длинной строки
    const FPS_ADDONS = { 'player-picture': 'Картинка', 'player-sound': 'Звук', udar: 'Удар' };
    const FPS = { on: store.get('fps', true) !== false, pin: store.get('fpsPin', false) === true, fold: new Set(store.get('fpsFold', [])), el: null, rows: null, win: [], lost: 0, n: 0, skip: true, frames: 0, secs: 0, at: 0, hz: 0, timing: false, cv: [], wide: [], narrow: false, max: FPS_LINE, battery: false };
    function fpsSample(ms, shown, tot, drop, run) {
      if (FPS.skip) { FPS.skip = false; return; }      // секунда, в которую начали, перемотали или сменили скорость, неполная
      if (run > 0 && run < ms * (S.rate || 1) / 500) { FPS.frames += tot; FPS.secs += run; }
      FPS.win.push([ms, shown, drop]);
      if (FPS.win.length > FPS_N) FPS.win.shift();
      // первые секунды после паузы и перемотки кадры декодируются наперёд: в пропуски не берём. Разница в 1 кадр: граница секунды, а не пропуск
      if (++FPS.n > 1) FPS.lost += Math.max(drop, tot - shown > 1 ? tot - shown : 0);
      fpsPaint();
    }
    function fpsGap() { FPS.cv.length = 0; FPS.win.length = 0; FPS.n = 0; FPS.skip = true; }
    const fpsVisible = () => {
      if (!FPS.el || !FPS.on || S.destroyed) return false;
      const c = S.art.template.$player.classList;
      const h = S.host.classList;
      if (FPS.pin) return !h.contains('up-cv-on');
      return (c.contains('art-control-show') || c.contains('art-hover') || h.contains('up-menu-open')) && !h.contains('up-cv-on') && !h.contains('up-idle');
    };
    // частота экрана: короткий замер при каждом появлении панели (окно могли перенести на другой экран)
    function fpsScreen() {
      if (FPS.timing) return;
      FPS.timing = true;
      const t = [];
      const step = (now) => {
        t.push(now);
        if (t.length < 21) return W.requestAnimationFrame(step);
        const d = t.slice(1).map((x, i) => x - t[i]).sort((a, b) => a - b)[10];
        if (d > 0) FPS.hz = Math.round(1000 / d);
        FPS.timing = false;
        // около 30 Гц от батареи: так выглядит энергосбережение Chrome
        FPS.battery = false;
        if (FPS.hz >= 28 && FPS.hz <= 32) W.navigator.getBattery?.().then((b) => { FPS.battery = !b.charging; }, () => {});
      };
      W.requestAnimationFrame(step);
    }
    // холст «Картинки» виден: на экране его кадры, а не кадры видео (старая «Картинка» счётчика не отдаёт)
    function fpsCanvas(pic) {
      if (!pic || !pic['холст'] || typeof pic['кадров_холста'] !== 'number') { FPS.cv.length = 0; return null; }
      const t = performance.now();
      FPS.cv = FPS.cv.filter((x) => t - x[0] < 5000);
      const last = FPS.cv[FPS.cv.length - 1];
      if (!last || t - last[0] >= 900) FPS.cv.push([t, pic['кадров_холста']]);      // чаще окно сжалось бы до долей секунды
      if (FPS.cv.length > FPS_N + 1) FPS.cv.shift();
      const [t0, n0] = FPS.cv[0], [t1, n1] = FPS.cv[FPS.cv.length - 1];
      return t1 - t0 > 500 ? (n1 - n0) * 1000 / (t1 - t0) : null;
    }
    const signed = (x) => (x < 0 ? '−' : '+') + Math.abs(Math.round(x));
    const main = (text) => text && { text };
    const ext = (text) => text && { text, ext: true };          // на узком плеере не показываем
    // groups: значения по смыслу. Влезает в одну строку: пишем одной, иначе каждая группа с новой строки; split: всегда с новой
    function fpsLines(groups, split) {
      const max = FPS.max;
      let gs = groups.map((g) => g.filter((x) => x && !(FPS.narrow && x.ext)).map((x) => x.text)).filter((g) => g.length);
      if (!split && gs.length > 1 && gs.flat().join(' · ').length <= max) gs = [gs.flat()];
      const lines = [];
      for (const g of gs) {
        g.forEach((text, i) => {
          const joined = i ? lines[lines.length - 1] + ' · ' + text : text;
          if (!i) lines.push(text); else if (joined.length <= max) lines[lines.length - 1] = joined; else lines.push(text);
        });
      }
      return lines.join('\n');
    }
    // 100 % = кадр готов ровно к своему сроку, больше: видеокарта не успевает. Старая «Картинка» доли не отдаёт, тогда только время
    const gpuText = (pic) => {
      const load = pic['gpu_доля'], ms = load > 0 ? pic['gpu_кадр'] : pic.gpu;
      const took = ms < 9.95 ? ms.toFixed(1).replace('.', ',') : Math.round(ms);
      if (!(load > 0)) return took + ' мс на кадр';
      return [load < 0.7 ? 'успевает' : load < 1 ? 'впритык' : 'не успевает', Math.max(1, Math.round(load * 100)) + ' %', took + ' из ' + Math.round(ms / load) + ' мс на кадр'].join(' · ');
    };
    // найденные заставка, пересказ и титры; у сериала без меток: что с поиском. Время скрыто: места фильма не выдаём
    function fpsMarks(duration) {
      const found = (AS.marks || []).filter((m) => SK_KINDS[m.kind]);
      if (!found.length) return AS.serial && duration > 0 ? [skStatus(duration)[0]] : [];
      const span = (m) => (blind() ? '' : m.end < duration - 1 ? ' ' + fmt(m.start) + '–' + fmt(m.end) : ' с ' + fmt(m.start));
      return found.map((m) => SK_KINDS[m.kind][0] + span(m) + ' · ' + SK_FROM[m.src]);
    }
    function fpsRows() {
      const out = Object.fromEntries(Object.keys(FPS_ROWS).map((k) => [k, '']));
      let low = false;
      let pic = null, snd = null, hit = null, frame = null;
      try { const f = JR.probes.get('картинка'); pic = f && f(); } catch (x) { /* доп ошибся: без его данных *∕ }
      try { const f = JR.probes.get('звук'); snd = f && f(true); } catch (x) { /* то же *∕ }
      try { const f = JR.probes.get('удар'); hit = f && f(); } catch (x) { /* то же *∕ }
      try { const f = JR.probes.get('кадр'); frame = f && f(); } catch (x) { /* то же *∕ }
      out.версия = fpsLines([[main('Плеер ' + myVersion())], Object.keys(FPS_ADDONS).filter((id) => api.addons[id]).map((id) => ext(FPS_ADDONS[id] + ' ' + api.addons[id]))]);
      const at = S.video, end = at.duration;
      if (!blind()) out.время = fpsLines([[main(fmt(at.currentTime) + (end > 0 && isFinite(end) ? ' / ' + fmt(end) : ''))], [ext(S.rate && S.rate !== 1 ? 'скорость ' + String(S.rate).replace('.', ',') + '×' : '')]]);
      const canvas = fpsCanvas(pic);
      if (FPS.win.length && (JR.fd || FPS.secs >= 1)) {
        let ms = 0, shown = 0, drop = 0;
        for (const x of FPS.win) { ms += x[0]; shown += x[1]; drop += x[2]; }
        const film = Math.min(60, (JR.fd ? 1 / JR.fd : FPS.frames / FPS.secs) * (S.rate || 1));   // выше частоты экрана не показать
        // на экране может быть больше кадров, чем в фильме (плавность): пишем как есть, а просадку тогда ищем по самому видео
        const on = canvas != null && !S.video.paused, more = on && canvas > film * 1.1;
        const now = on && !more ? canvas : shown * 1000 / ms;
        low = now < film * 0.85 || drop >= 3;
        const count = more ? Math.round(canvas) + ' к/с · фильм ' + Math.round(film) : Math.round(now) + ' / ' + Math.round(film);
        out.кадры = fpsLines([[main(count), main('пропущено ' + FPS.lost)], [ext(FPS.hz ? 'экран ' + FPS.hz + ' Гц' : ''), ext(FPS.battery ? 'похоже на энергосбережение' : '')]]);
      }
      // нейросеть «Картинки»: строку даёт сама «Картинка» и только пока сеть работает (старая «Картинка» поля не отдаёт)
      const lag = (pic && pic['холст'] && pic['задержка']) || 0;
      out.GPU = pic && pic.gpu > 0 ? fpsLines([[main(gpuText(pic))], [ext(lag > 0 ? 'картинка позже видео на ' + lag + ' мс' : '')]]) : '';
      const list = (key, by = ' · ') => String((pic && pic[key]) || '').split(by).map(main);
      const also = [['Удар', hit], ['звук', snd]].filter((x) => x[1]), names = (on) => also.filter((x) => !!x[1]['вкл'] === on).map((x) => main(x[0]));
      out.вкл = fpsLines([[...list('работает'), ...names(true)], String((frame && frame['работает']) || '').split(' · ').map(main)]);
      out.выкл = fpsLines([[...list('выключено'), ...names(false)], [ext(snd && snd['выключено'] ? 'в звуке: ' + snd['выключено'] : '')]]);
      out.снято = fpsLines([[...list('облегчено', ', '), ...list('мешает')], [ext(pic && pic['повод'])]]);
      out.нейро = fpsLines([list('нейро')]);
      const st = S.engine && S.engine.autoState && S.engine.autoState();
      const q = (st && st.shown) || (S.engine && S.engine.currentQuality()) || S.video.videoHeight;
      const w = aqWidth(), v = S.video, size = (width) => Math.round(width) + '×' + Math.round(width * v.videoHeight / v.videoWidth);
      out.видео = fpsLines([
        [main([q >= 2160 ? '4K' : q ? q + 'p' : '', v.videoWidth ? size(v.videoWidth) : ''].filter(Boolean).join(', '))],
        [ext(w && v.videoWidth ? 'на экране ' + size(w) : '')],
        [ext(st && codecName(st.codec)), ext(st && st.bitrate ? mbit(st.bitrate) + ' Мбит/с' : '')],
        [ext(st && st.mode === 'auto' ? whyReason(st) : '')],
        about4k(q).map(ext),
      ]);
      if (st) {
        // сеть всегда в две строки: что идёт сейчас и чем это обеспечено. Не влезающее переходит целым значением.
        // Пока сеть не тянет, скорость та же, что в строке угла (net-warn.js)
        const max = FPS.max, [rate, age] = (NW.on ? netSpeedText() : speedText(st)).split(' (');
        const from = rate + (rate.endsWith('Мбит/с') && st.bitrate ? ' из ' + mbit(needBits(st)) : ''), whole = age ? from + ' (' + age : from;
        const now = (age && whole.length > max ? [from, age.slice(0, -1)] : [whole]).concat(st.buffer >= 0 ? enoughText(st) : []);
        const net = S.engine.net && S.engine.net(), streams = (net && net.streams) || 0;
        const mode = st.mode === 'auto' ? 'Авто' : 'вручную', fits = now.concat(mode).join(' · ').length <= max;
        out.сеть = fpsLines([
          (fits ? now.concat(mode) : now).map(main),
          [fits ? null : main(mode), ext(st.ttfb > 0 ? 'ответ ' + Math.round(st.ttfb) + ' мс' : ''), ext(serverText())],
          [ext(streams ? 'запас качается в ' + streams + (streams === 1 ? ' поток' : ' потока') : '')],
        ], true);
      }
      const a = st && st.audio, track = a ? [codecName(a.codec), chanName(a.channels)].filter(Boolean).join(' ') : '';
      let proc = [];
      if (snd && snd['вкл']) {
        const db = typeof snd['дб'] === 'number' && Math.abs(snd['дб']) >= 0.5 ? (snd['дб'] < 0 ? 'громкое ' : 'тихое ') + signed(snd['дб']) + ' дБ' : '';
        proc = !snd['обработка'] ? ['без обработки'] : [snd['что'], db].filter(Boolean);
        if (!proc.length) proc = ['обработка'];
      }
      const late = audioShiftOf(S.currentAudio);
      const delay = snd && snd['обработка'] ? snd['задержка_мс'] : 0, gaps = snd && snd['срывов_всего'];
      out.звук = fpsLines([[main(track), ext(a && a.name ? a.name.replace(/^\d+\.\s*∕, '') : '')], [ext(delay > 0 ? 'задержка ' + delay + ' мс' : ''), main(gaps ? 'срывов ' + gaps : '')], [...proc, late && shiftText(late)].map(main)]);
      const vo = voiceHere(), got = vo && vo.info();
      if (got) {
        out.голос = fpsLines([
          [main(got.head), main(got.state)],
          [ext(got.ahead >= 1 ? 'готово на ' + Math.round(got.ahead) + ' с вперёд' : ''), ext(got.took ? 'счёт ' + (got.took / 1000).toFixed(1).replace('.', ',') + ' с на кусок' : '')],
        ]);
      }
      const sub = curSub();
      if (sub) out.субт = fpsLines([[main(subName(sub)), main(subShiftOf(sub) ? shiftText(subShiftOf(sub)) : '')]]);
      out.метки = fpsLines(fpsMarks(end).map((x) => [ext(x)]));
      return { out, low };
    }
    function fpsPaint(now) {
      if (!fpsVisible()) return;
      const t = performance.now();
      if (!now && t - FPS.at < 900) return;            // не чаще раза в секунду
      FPS.at = t;
      if (!FPS.hz) fpsScreen();
      const { out, low } = fpsRows();
      let widest = 0;
      for (const k in FPS.rows) {
        const r = FPS.rows[k], text = out[k] && FPS.fold.has(k) ? '…' : out[k];
        if (r.text.textContent !== text) r.text.textContent = text;
        if (r.row.hidden !== !text) r.row.hidden = !text;
        widest = Math.max(widest, ...text.split('\n').map((l) => l.length));
      }
      // ширина: самая длинная строка за последние секунды. Цифры меняются каждую секунду, а блок не должен ходить туда-сюда
      FPS.wide = FPS.wide.filter((x) => t - x[0] < FPS_WIDE);
      FPS.wide.push([t, widest]);
      FPS.el.style.setProperty('--up-fps-w', Math.max(...FPS.wide.map((x) => x[1])) + 'ch');
      FPS.el.classList.toggle('up-low', low);
      FPS.el.classList.toggle('up-slow', NW.on);
      S.host.classList.add('up-fps-on');
    }
    // Artplayer на паузе панель не прячет, а цифры без движения мыши не нужны: общий признак покоя .up-idle на паузе
    const IDLE_MS = 3000;
    function bindIdle(art, woke) {
      const v = S.video, h = S.host.classList;
      let t = 0;
      const rest = () => { clearTimeout(t); t = 0; h.remove('up-idle'); };
      const poke = () => { const was = h.contains('up-idle'); rest(); if (v.paused) t = setTimeout(() => h.add('up-idle'), IDLE_MS); if (was) woke(); };
      v.addEventListener('pause', poke);
      v.addEventListener('seeked', poke);
      v.addEventListener('play', rest);
      art.on('mousemove', poke);
      art.on('control', (on) => { if (on !== false && h.contains('up-idle')) poke(); });
      art.on('hover', (on) => { if (on) poke(); else if (v.paused) { rest(); h.add('up-idle'); } });
    }
    function bindFps(art) {
      FPS.el = el('div', { class: 'up-fps', 'aria-hidden': 'true' });
      FPS.rows = {};
      for (const k in FPS_ROWS) {
        const row = el('div', { class: 'up-fps-row up-fps-' + FPS_ROWS[k] }), text = el('span');
        row.hidden = true;
        const name = el('b', { title: 'Щёлкните, чтобы свернуть или развернуть строку' }, k);
        name.addEventListener('click', (e) => { e.stopPropagation(); fpsFold(k); });
        row.append(name, text);
        FPS.el.appendChild(row);
        FPS.rows[k] = { row, text };
      }
      // щелчок закрепляет: цифры остаются, когда кнопки спрятались. До плеера щелчок не доходит (пауза, полный экран)
      for (const n of ['click', 'dblclick', 'mousedown', 'mouseup', 'pointerdown', 'pointerup', 'touchstart', 'touchend']) FPS.el.addEventListener(n, (e) => e.stopPropagation());
      FPS.el.addEventListener('click', () => {
        setPin(!FPS.pin);
        art.notice.show = FPS.pin ? 'Цифры закреплены' : 'Цифры прячутся вместе с кнопками';
      });
      art.template.$player.appendChild(FPS.el);
      setPin(FPS.pin, true);
      FPS.el.style.display = FPS.on ? '' : 'none';
      // control приходит на каждое движение мыши: сразу рисуем только при появлении, дальше раз в секунду по таймеру
      const wake = (on) => { if (on !== false && FPS.on) { if (!UI.timer) { if (fpsVisible()) fpsScreen(); fpsPaint(true); } uiWake(); } };
      bindIdle(art, () => wake(true));
      art.on('control', wake);
      art.on('hover', wake);
      for (const ev of ['seeking', 'ratechange', 'play']) S.video.addEventListener(ev, fpsGap);
      S.video.addEventListener('playing', () => { if (FPS.pin) wake(true); });      // закреплённые появляются и без мыши: старт, новая серия
      for (const ev of ['pause', 'seeked']) S.video.addEventListener(ev, () => wake(true));
      S.video.addEventListener('emptied', () => {
        fpsGap(); FPS.lost = FPS.frames = FPS.secs = FPS.wide.length = 0; S.host.classList.remove('up-fps-on');
        for (const k in FPS.rows) FPS.rows[k].row.hidden = true;
      });
      // узкий плеер: только главное. Ширину отдаёт сам наблюдатель, вёрстку не читаем
      try { new W.ResizeObserver((l) => {
        const width = l[0].contentRect.width;
        if (!width) return;
        const n = width < FPS_NARROW, f = fpsFont(width), max = n ? FPS_LINE_NARROW : fpsFit(width, f);
        for (const e of [FPS.el, NW.el]) e.style.fontSize = n ? '' : f + 'px';
        if (max !== FPS.max) { FPS.narrow = n; FPS.max = max; FPS.wide.length = 0; }
        S.host.classList.toggle('up-narrow', n);
      }).observe(art.template.$player); } catch (x) { /* без наблюдателя показываем всё *∕ }
    }
    // свёрнутая строка: одно название, запоминается
    function fpsFold(k) {
      if (!FPS.fold.delete(k)) FPS.fold.add(k);
      store.set('fpsFold', [...FPS.fold]);
      FPS.wide.length = 0;
      fpsPaint(true);
    }
    function setPin(on, quiet) {
      FPS.pin = !!on;
      S.host.classList.toggle('up-fps-pin', FPS.pin);
      FPS.el.title = FPS.pin ? 'Щёлкните, чтобы цифры снова прятались' : 'Щёлкните, чтобы цифры не пропадали';
      if (!quiet) store.set('fpsPin', FPS.pin);
    }
    function setFps(on) {
      FPS.on = !!on;
      store.set('fps', FPS.on);
      if (!FPS.el) return;
      FPS.el.style.display = FPS.on ? '' : 'none';
      if (!FPS.on) S.host.classList.remove('up-fps-on'); else { fpsPaint(true); uiWake(); }
    }

    // ---------- шапка на плеере ----------
    // Данные даёт адаптер (media.head), ядро только рисует (textContent). Виден вместе с кнопками управления и всегда на обложке;
    // текст можно выделять, ссылки кликабельны, пока блок виден; пустое место вокруг мышь пропускает. Покой мыши на паузе: общий с панелью цифр признак
    // .up-idle (bindIdle в fps.js).

    // href плашки: только http(s) своего сайта
    function headHref(href) {
      if (!href) return null;
      try {
        const u = new W.URL(href, W.location.href);
        return /^https?:$/.test(u.protocol) && u.origin === W.location.origin ? u.href : null;
      } catch (e) { return null; }
    }

    // media = null: убрать блок и вернуть шапку странице. Адаптер прячет свою шапку только после того, как блок на месте.
    // keepPage: уход со страницы мягким переходом. Шапку уходящей страницы не возвращаем (всё съезжало вниз, пока грузится следующая).
    function renderHead(media, keepPage) {
      const box = S.headEl;
      if (!box || S.destroyed) return;
      const h = media && media.head, on = !!(h && h.title);
      const key = on ? JSON.stringify(h) : '';
      if (key !== S.headKey) {
        S.headKey = key;
        box.textContent = '';
        if (on) {
          const text = (cls, value) => { const e = el('span', { class: cls }); e.textContent = value; return e; };
          const line = el('div', { class: 'up-head-line' });
          line.appendChild(text('up-head-title', h.title));
          if (h.original) line.appendChild(text('up-head-orig', h.original));
          box.appendChild(line);
          if (h.tags && h.tags.length) {
            const tags = el('div', { class: 'up-head-tags' });
            for (const t of h.tags) {
              const href = headHref(t.href);
              const e = el(href ? 'a' : 'span', { class: 'up-tag' + (t.kind === 'accent' || t.kind === 'age' ? ' up-tag-' + t.kind : '') });
              e.textContent = t.text;
              if (href) e.setAttribute('href', href);
              tags.appendChild(e);
            }
            box.appendChild(tags);
          }
        }
      }
      renderEpisode(on ? media : null);
      S.host.classList.toggle('up-head-on', on);
      if (!keepPage && S.adapter && S.adapter.pageHead) S.adapter.pageHead(on);
    }

    function bindHead(art) {
      const box = el('div', { class: 'up-head' });
      S.headEl = box; S.headKey = '';
      art.template.$player.appendChild(box);
      // высота блока разная (название в одну или две строки): сообщения плеера встают под ним
      try { new W.ResizeObserver(() => S.host.style.setProperty('--up-head-h', box.offsetHeight + 'px')).observe(box); } catch (e) { /* запасная высота в стилях *∕ }
      // клик по тексту и ссылке не должен доходить до плеера (пауза, полный экран); переход делает браузер сам
      overVideo(box);
    }

    function stop() {
      omDrop();
      asReset(null);
      S.destroyed = true;
      try { netSave(); } catch (e) { /* уборка не зависит от записи памяти *∕ }
      uiStop();
      clearInterval(NW.timer);
      if (AQ.ro && AQ.ro.disconnect) { AQ.ro.disconnect(); AQ.ro = null; }
      retryLater(null);
      awUnbind();
      jbClear();
      bfReset();
      if (JB.off) { JB.off(); JB.off = null; }
      msGuard(false);
      if (MS.timer) { clearTimeout(MS.timer); MS.timer = 0; }
      if (S.adapter && S.adapter.pageHead) S.adapter.pageHead(false);
      if (TL.timer) { clearInterval(TL.timer); TL.timer = 0; }
      if (JR.timer) { clearInterval(JR.timer); JR.timer = 0; JR.live++; }
      if (S.onWheel) W.removeEventListener('wheel', S.onWheel, true);
      if (PH.move) { for (const n of ['pointermove', 'pointerdown']) D.removeEventListener(n, PH.move, true); PH.move = null; }
      try { S.art && S.art.destroy(true); } catch (e) { /* ignore *∕ }
      if (S.engine) S.engine.destroy();
      if (S.host) S.host.remove();
      if (S.parentEl) { S.parentEl.removeAttribute('data-up-box'); if (S.parentStyle == null) S.parentEl.removeAttribute('style'); else S.parentEl.setAttribute('style', S.parentStyle); }
      for (const n of D.querySelectorAll('[data-up-hidden]')) { n.style.removeProperty('display'); n.removeAttribute('data-up-hidden'); }
      api.claimed = false; api.ready = false;
      api.emit('destroy', {});
    }

    // ---------- один плеер на документ ----------
    // Первый фильм поднимается обычным start(). При уходе со страницы фильма плеер «паркуется» (park): видео стоит, поток выгружен,
    // фильма у плеера нет. На следующем фильме тот же S.host вставляется в новую страницу (remount). stop() + start() для этого не
    // годятся: слушатели document и window и таймеры остаются после stop(), а S.destroyed назад не сбрасывается.
    // Кто и когда это зовёт: адаптер сайта (api.soft, см. adapters/kinopub.js). Порядок действий в park() важен, не менять.
    function park() {
      S.gen++;                              // прерванные start()/remount() не должны объявить плеер готовым
      const art = S.art, v = S.video;
      if (art && v && !S.parked) {
        flushPosition(true, 'hide');        // место уходит сразу (sendBeacon); до первого play ничего не шлётся
        omDrop();
        try { if (art.fullscreen) art.fullscreen = false; } catch (e) { /* ignore *∕ }
        try { if (D.fullscreenElement && (D.fullscreenElement.contains(S.host) || S.host.contains(D.fullscreenElement))) D.exitFullscreen(); } catch (e) { /* ignore *∕ }
        try { if (D.pictureInPictureElement === v) D.exitPictureInPicture(); } catch (e) { /* ignore *∕ }
        closeMenus();
        try { v.pause(); } catch (e) { /* ignore *∕ }
      }
      S.parked = true;
      AW.ours = false;   // наша пауза относилась к этому фильму
      S.media = null; api.media = null; api.source = null;   // событие pause придёт позже, уже без фильма: место никому не припишется
      renderHead(null, true);                                 // название прошлого фильма не остаётся; уходящую шапку страницы не трогаем
      S.loadToken++; S.pending = null; S.warm = null; S.cold = false; S.coldSeek = null; clearTimeout(S.warmT); retryLater(null); refreshReset();
      try { netSave(); } catch (e) { /* уход не зависит от записи памяти *∕ }   // замер скорости линии, пока движок жив
      aqFresh();                             // отдых видеокарты действует на фильм: загрузки страницы между фильмами больше нет
      bfReset();
      subsDrop();
      const engine = S.engine;
      S.engine = null; S.engineType = null;
      if (engine) { try { S.dying = engine.destroy(); } catch (e) { warn('park', e); } }   // загрузка стоит, буфер освобождается
      S.currentAudio = null; S.fsPending = null;
      S.played = false; S.started = false; S.armed = false;
      if (art) {
        try { art.notice.show = ''; art.loading.show = false; } catch (e) { /* ignore *∕ }
        showMessage(null);
      }
      msPark();
      if (S.adapter && S.adapter.release) S.adapter.release();   // наблюдатель размера не держит старую страницу
      const was = api.claimed;
      api.claimed = false; api.ready = false;
      if (was) api.emit('destroy', {});      // допы встают на паузу и освобождают видеокарту
    }

    async function remount(adapter, media) {
      S.adapter = adapter;
      const mp = adapter.mountPoint();
      if (!mp || !mp.parent) throw new Error('нет места для плеера');
      for (const n of (mp.hide || [])) if (n) { n.style.setProperty('display', 'none', 'important'); n.setAttribute('data-up-hidden', '1'); }
      if (mp.before && mp.before.parentNode === mp.parent) mp.parent.insertBefore(S.host, mp.before); else mp.parent.appendChild(S.host);
      paintLook();
      if (mp.mount) mp.mount(S.host);
      S.parked = false; S.pending = null; S.warm = null; retryLater(null);
      S.started = false; S.played = false; S.coverGuard = false; S.lastSave = 0; S.refreshTries = 0; S.subId = null; S.armed = true;
      applySavedSettings();
      applyZoom();
      msResume();
      api.claimed = true;
      renderHead(media);   // до ожидания: иначе кадр с шапкой страницы и блоком прошлого фильма
      const gen = S.gen;
      const dying = S.dying;
      if (dying) { S.dying = null; if (typeof dying.then === 'function') await dying; }
      if (gen !== S.gen) return;
      await loadMedia(media, { first: true });
      if (gen !== S.gen) return;
      armWarm();
      api.ready = true;
      api.emit('ready', api);
    }

    return { start, stop, msGuard, api, lib: libs, setAccent: lookSet('accent'), setAccentOwn: lookSet('accentOwn'), setBar: lookSet('bar'), setWheel: lookSet('wheel'), state: S, nativeHere, setQuality, setAudio, goNext, headRefresh: () => renderHead(S.media), log, warn, el, setPauseHide, setHideTime, setOrigLook, setSubLook: paintSubs, setTimeLeft, setFps, setAwayPause, setOrigBtn, setCover, setCoverTheme, setCoverPat, setBarFrames, saveJournal, park, remount };
  })();

  // =====================================================================================================
  // ADAPTERS
  // =====================================================================================================

  // ---------- Krasview (zseek.ru, smartkino.ru, sersoap.ru, hlamer.ru, qanime.ru) ----------
  // Родной плеер: mediaelement + Shaka 2.3. Страница вызывает video_Init(base64(JSON), vast, 0): JSON содержит
  // адрес .mpd (url), запасной mp4 (url2), озвучки (audio, audio_info), субтитры (tracks), главы (marks),
  // серию (channel, i, forward) и т. п. Мы подменяем window.video_Init: родной плеер не стартует, ничего не грузит.
  const krasview = (() => {
    const HOST = /(^|\.)(zseek|smartkino|sersoap|hlamer|krasview|qanime)\.ru$/;
    const natKey = () => 'up-native:' + W.location.pathname;
    let pageVideoId = null;
    let orig = null;          // родной video_Init
    let origArgs = null;
    let current = null;       // последний media
    let mAcc = 0, mLast = 0, mT0 = 0, watchedSent = false;   // учёт «просмотрено», как у родного

    const isNativeHere = () => { if (R.nativePage()) return true; try { return W.sessionStorage.getItem(natKey()) === '1'; } catch (e) { return false; } };
    const stripTitle = () => (D.title || '').replace(/\s+смотреть онлайн.*$/i, '').replace(/\s+субтитры$/i, '').replace(/\s*\|.*$/, '').trim();
    const nominalSec = (h) => {
      const m = /^#?(\d+):(\d+)(?::(\d+))?$/.exec(h || '');
      if (!m) return null;
      return m[3] !== undefined ? (+m[1] * 60 + +m[2]) * 60 + +m[3] : +m[1] * 60 + +m[2];
    };
    const abs = (u) => { try { return new URL(u, W.location.href).href; } catch (e) { return u; } };

    function savedSub(channel) {
      try { const s = W.sessionStorage.getItem('sub'); if (s) { const [ch, idx] = s.split(':'); if (ch === String(channel)) return idx; } } catch (e) { /* ignore *∕ }
      return null;
    }
    function savedAudio(channel, n) {
      try {
        const s = W.sessionStorage.getItem('audioTrack');
        if (s) { const [ch, cnt, tr] = s.split(':'); if (ch === String(channel) && String(cnt) === String(n) && +tr > 0) return +tr; }
      } catch (e) { /* ignore *∕ }
      return 0;
    }

    function normalize(d) {
      const url = d.url, url2 = d.url2;
      const type = /\.mpd(\?|$)/.test(url) ? 'dash' : /\.m3u8(\?|$)/.test(url) ? 'hls' : 'mp4';
      const sources = [{ type, url, mime: type === 'dash' ? 'application/dash+xml' : undefined }];
      if (url2 && url2 !== url && type !== 'mp4') sources.push({ type: 'mp4', url: url2, fallback: true });
      const n = +d.audio || 1;
      let audios = null;
      if (n > 1) {
        audios = [];
        const info = d.audio_info || {};
        for (let i = 1; i <= n; i++) {
          audios.push({
            id: 'au' + i, n: i, label: info[i - 1] || info[String(i - 1)] || ('Дорожка ' + i),
            url: type === 'mp4' ? url + (i > 1 ? '?stream=' + i : '') : undefined,   // не DASH: озвучка = отдельный адрес
          });
        }
      }
      const want = +d.track > 0 ? +d.track : savedAudio(d.channel, n);
      const audioId = audios ? 'au' + (want > 0 && want <= n ? want : 1) : (type === 'dash' ? 'au1' : null);
      const subtitles = (d.tracks || []).map((t, i) => ({ id: String(i), label: t.label || ('Субтитры ' + (i + 1)), url: abs(t.src), format: /\.vtt(\?|$)/.test(t.src) ? 'vtt' : 'srt', default: !!(+t.default) }));
      const chapters = (d.marks || []).map((m) => ({ time: parseFloat(m.t) || 0, title: m.c || '' })).filter((c) => c.time > 0);
      return {
        // заголовок страницы описывает только саму страницу; у серии, пришедшей в ответе на «вперёд/назад», его нет
        id: String(d.v_id), title: String(d.v_id) === String(pageVideoId) ? stripTitle() : '', poster: d.image || '', duration: +d.duration || 0,
        sources, audios, audioId, subtitles, chapters,
        hasNext: !!(d.next || d.channel), hasPrev: !!(d.next || d.channel), forward: +d.forward === 1,
        raw: d,
      };
    }

    function decode(b) { return JSON.parse(W.atob(b)); }

    // ---- родной плеер запустился раньше нас ----
    // Скрипты расширения приходят на страницу не сразу (Violentmonkey: обычно 30–70 мс, после сна его фонового процесса дольше). Если сайт
    // ответил на /ajax/video_src быстрее, video_Init уже отработал и перехватывать нечего. Признак: он первым делом пишет все поля данных
    // атрибутами в #video-flash. Озвучки и субтитры в атрибутах теряются («[object Object]»), поэтому данные берём там же, где страница
    // (base64 в её inline-скрипте), а адреса потока из атрибутов: они свежее. Родной до «играть» ничего не качает, прячем и глушим его.
    let late = false, lateCss = null;
    function lateData(v) {
      const id = v.getAttribute('v_id');
      for (const s of D.scripts) {
        if (s.src || s.textContent.indexOf('video_Init') < 0) continue;
        for (const m of s.textContent.matchAll(/['"](eyJ[A-Za-z0-9+/=]{20,})['"]/g)) {
          try {
            const d = decode(m[1]);
            if (String(d.v_id) !== id) continue;
            for (const k of ['url', 'url2']) if (v.hasAttribute(k)) d[k] = v.getAttribute(k);
            if (d.url) return d;
          } catch (e) { /* не те данные *∕ }
        }
      }
      return null;
    }
    const lateWas = new Map();   // родное видео -> был ли звук выключен до нас: вернуть, если наш плеер упадёт
    const lateGuard = (e) => {
      const v = e.target;
      if (!(v instanceof W.HTMLMediaElement) || v.closest('#uniplayer') || !v.closest('#html5-container, #video-container')) return;
      if (!lateWas.has(v)) lateWas.set(v, v.muted);
      try { v.muted = true; v.pause(); } catch (err) { /* ignore *∕ }
    };
    function lateKill() {
      lateCss = D.createElement('style');
      lateCss.textContent = '#video-container .mejs-container{display:none!important}';
      (D.head || D.documentElement).appendChild(lateCss);
      for (const n of ['play', 'playing']) D.addEventListener(n, lateGuard, true);
      for (const v of D.querySelectorAll('#video-container video, #video-container audio')) if (!v.paused) lateGuard({ target: v });
    }
    function lateBack() {
      if (lateCss) lateCss.remove();
      for (const n of ['play', 'playing']) D.removeEventListener(n, lateGuard, true);
      for (const [v, muted] of lateWas) { try { v.muted = muted; const p = v.play(); if (p) p.catch(() => {}); } catch (e) { /* ignore *∕ } }   // сюда попадает только то, что играло
      lateWas.clear();
      try { const S = W.Static, p = S && S.player; if (p && p.__up) { delete S.player; S.player = p.__up(); } } catch (e) { /* ignore *∕ }
    }

    // ----- шапка страницы видео -----
    // Рисует её раскладка «Krasview: редизайн» (#kvl-head: h1, .kvl-orig, .kvl-ep, .kvl-chips), и не один раз (сначала по странице
    // видео, потом по странице канала). Название, оригинал и плашки уезжают на плеер (media.head), шапка остаётся в документе, только
    // не видна. Нет раскладки: ничего не меняется. На загрузке шапка не мелькает: прячем до сборки плеера (не дольше 4 с).
    let headWatch = null, holdHead = null;
    const plain = (n) => (n ? n.textContent.replace(/\s+/g, ' ').trim() : '');
    function readHead() {
      const box = D.getElementById('kvl-head');
      const title = plain(box && box.querySelector('.kvl-title'));
      if (!title) return null;
      const tags = [...box.querySelectorAll('.kvl-chips > .kvl-chip')].filter((n) => plain(n)).map((n) => ({
        text: plain(n), href: n.getAttribute('href') || undefined, kind: n.classList.contains('acc') ? 'accent' : n.classList.contains('age') ? 'age' : undefined,
      }));
      return { title, original: plain(box.querySelector('.kvl-orig')), episode: plain(box.querySelector('.kvl-ep')), tags };
    }
    // номер серии из ответа /ajax/serie_next|video_next: подписи в нём может не быть, тогда из адреса серии
    // (/video/<id>-Nazvanie-15.sezon.21.seriya.Podzagolovok)
    function episodeFrom(d) {
      for (const v of Object.values(d)) {
        const m = typeof v === 'string' && (/(\d+)\s*сезон\D{0,5}?(\d+)\s*сери/i.exec(v) || /сезон\s*(\d+)\D{0,5}?серия\s*(\d+)/i.exec(v));
        if (m) return 'Сезон ' + m[1] + ' · Серия ' + m[2];
      }
      const u = /(?:(\d+)\.sezon\.)?(\d+)\.seriya/i.exec(String(d.href || ''));
      return u ? (u[1] ? 'Сезон ' + u[1] + ' · ' : '') + 'Серия ' + u[2] : '';
    }
    // другая серия, открытая внутри плеера: название и плашки те же только в пределах канала
    function headFor(d) {
      if (String(d.v_id) === String(pageVideoId)) return readHead();
      if (!current || !d.channel || String(d.channel) !== String(current.raw.channel)) return null;
      const h = readHead();
      if (h) h.episode = episodeFrom(d);
      return h;
    }
    function watchHead(c) {
      const update = () => {
        const m = c.state.media;
        if (!m || !current || String(current.raw.v_id) !== String(pageVideoId) || String(m.id) !== String(pageVideoId)) return;
        m.head = readHead();
        c.headRefresh();
      };
      const own = () => {
        const box = D.getElementById('kvl-head');
        if (!box) return false;
        headWatch = new MutationObserver(update);
        headWatch.observe(box, { childList: true, subtree: true });
        update();
        return true;
      };
      if (headWatch || own()) return;
      // раскладка ещё не нарисовала: ждём блок, но не весь фильм
      headWatch = new MutationObserver(() => { const w = headWatch; if (D.getElementById('kvl-head')) { w.disconnect(); own(); } });
      headWatch.observe(D.documentElement, { childList: true, subtree: true });
      const stop = () => setTimeout(() => { if (headWatch && !D.getElementById('kvl-head')) headWatch.disconnect(); }, 3000);
      if (D.readyState === 'complete') stop(); else W.addEventListener('load', stop, { once: true });
    }
    function pageHead(hidden) {
      const box = D.getElementById('kvl-head');
      if (!box) return;
      if (hidden && !D.getElementById('up-kv-head')) {
        const st = D.createElement('style');
        st.id = 'up-kv-head';
        st.textContent = '#kvl-head.up-head-off{position:absolute!important;width:1px!important;height:1px!important;margin:-1px!important;padding:0!important;'
          + 'overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important}';
        (D.head || D.documentElement).appendChild(st);
      }
      box.classList.toggle('up-head-off', hidden);
      box.inert = hidden;   // ссылки шапки теперь на плеере: невидимые копии не должны брать фокус
    }
    const releaseHead = () => { if (holdHead) holdHead.remove(); holdHead = null; };
    function holdPageHead() {
      holdHead = D.createElement('style');
      holdHead.textContent = '#kvl-head:not(.up-head-off){visibility:hidden!important}';
      (D.head || D.documentElement).appendChild(holdHead);
      setTimeout(releaseHead, 4000);
      // video_Init мог не прийти вовсе (удалённое видео). Запас после load: ответ /ajax/video_src иногда приходит позже него
      W.addEventListener('load', () => setTimeout(releaseHead, 1000), { once: true });
    }

    const adapter = {
      id: 'krasview',
      menuLabel: 'Свой плеер', enabledKey: 'enabled', enabledDefault: true, hoverPrewarm: 'full',
      host(loc) { return HOST.test(loc.hostname); },
      match(loc) { return HOST.test(loc.hostname) && /^\/video\/\d+/.test(loc.pathname); },
      isNativeHere,
      setNativeHere(on) { try { if (on) W.sessionStorage.setItem(natKey(), '1'); else W.sessionStorage.removeItem(natKey()); } catch (e) { /* ignore *∕ } },
      // тема сайта (скрипт krasview-theme ставит html[data-kvt=dark|light])
      siteTheme() { const v = D.documentElement.getAttribute('data-kvt'); return v === 'light' || v === 'dark' ? v : null; },

      boot(c) {
        // родной уже запущен: менеджер скриптов отдал нас странице позже, чем ответил сайт
        const f0 = D.getElementById('video-flash');
        if (f0 && f0.hasAttribute('v_id')) {
          const d = lateData(f0);
          if (!d) { warn('родной плеер успел раньше, данных страницы нет: не трогаю его'); return false; }
          log('родной плеер успел раньше, забираю страницу');
          late = true;
          try { take(c, d); } catch (e) { warn('свой плеер не поднялся, остаётся родной:', e); adapter.restoreNative(); return false; }
          return true;
        }
        holdPageHead();
        // video_Init объявляет krasview.min.js, он выполняется раньше инлайн-скрипта страницы: подменяем перед вызовом.
        const ensure = () => {
          const f = W.video_Init;
          if (typeof f !== 'function' || f.__up) return false;
          orig = f;
          const wrapped = function (b, vast, o) {
            let d = null;
            try { d = decode(b); } catch (e) { warn('данные страницы не разобрались, родной плеер:', e); }
            if (!d || !d.url) { releaseHead(); return f.apply(this, arguments); }   // родной плеер: название сразу
            origArgs = [this, arguments];
            try { take(c, d, o); } catch (e) { warn('свой плеер не поднялся, возвращаю родной:', e); adapter.restoreNative(); }
          };
          wrapped.__up = true;
          W.video_Init = wrapped;
          log('video_Init перехвачен');
          return true;
        };
        const XP = W.XMLHttpRequest.prototype;
        const open = XP.open;
        XP.open = function (m, u) {
          try {
            if (typeof u === 'string' && /\/ajax\/video_src\?/.test(u)) {
              ensure();
              this.addEventListener('readystatechange', () => { if (this.readyState === 4) ensure(); });
            }
          } catch (e) { /* ignore *∕ }
          return open.apply(this, arguments);
        };
        // скрипт мог загрузиться позже начала разбора страницы: добираем по DOM
        const mo = new MutationObserver(() => { if (ensure()) mo.disconnect(); });
        mo.observe(D, { childList: true, subtree: true });
        D.addEventListener('DOMContentLoaded', () => { ensure(); mo.disconnect(); }, { once: true });
        return true;
      },

      mountPoint() {
        const parent = D.getElementById('html5-container') || D.getElementById('video-container');
        // data-ratio у сайта = высота/ширина кадра (0.42 у широкоформатного фильма); родной плеер брал высоту из него
        const ratio = parseFloat(parent && parent.getAttribute('data-ratio')) || 0;
        return { parent, hide: [D.getElementById('video-flash')], ratio: ratio > 0.2 && ratio < 1.5 ? ratio : 0 };
      },
      pageHead,
      killNative() {
        releaseHead();   // сразу за этим ядро рисует блок и прячет шапку само, в той же задаче
        // родной <video id="video-flash"> без src и скрыт; Static.player подменяем коротким двойником, чтобы работали ссылки на время в комментариях
        try {
          const S = W.Static;
          if (late) lateKill();
          if (S) {
            const art = () => core.state.art;
            let nat = S.player;   // уже запущенный родной запишет себя сюда позже: запоминаем, но отдаём двойника
            const twin = {
              get paused() { return art().video.paused; },
              get media() { return art().video; },
              isFullScreen: false,
              setCurrentTime(t) { S.gesture = performance.now(); art().currentTime = t; },
              getCurrentTime() { return art().currentTime; },
              load() { return Promise.resolve(); },
              play() { return art().play(); },
              pause() { art().pause(); },
              setPlayerSize() {},
              setMuted(m) { art().muted = !!m; },
            };
            if (late) { twin.__up = () => nat; Object.defineProperty(S, 'player', { get: () => twin, set(v) { nat = v; }, enumerable: true, configurable: true }); }
            else S.player = twin;
          }
        } catch (e) { /* ignore *∕ }
      },
      restoreNative() {
        try { core.stop(); } catch (e) { /* ignore *∕ }
        releaseHead();
        if (headWatch) headWatch.disconnect();
        if (late) { lateBack(); return; }   // родной уже собран, его достаточно показать
        if (adopted && adopted.restoreNative) { try { adopted.restoreNative(); } catch (e) { warn(e); } return; }
        if (orig && origArgs) { try { orig.apply(origArgs[0], origArgs[1]); } catch (e) { warn(e); } }
      },

      getPosition(media, opts) {
        const d = media.raw;
        const h = nominalSec(W.location.hash);
        if (h != null) return { startAt: h, autoplay: true };
        if (opts && opts.first === false) return { startAt: 0, autoplay: false };
        if (d.play) return { startAt: 0, autoplay: true };
        let p = 0;
        try { p = parseFloat(W.localStorage.getItem('pos' + media.id)) || 0; } catch (e) { /* ignore *∕ }
        const dur = media.duration;
        // как get_Position сайта: у самого конца позицию не продолжают
        if (dur && ((dur > 150 && p > dur - 30) || (dur <= 150 && p > dur - 15))) p = 0;
        return { startAt: p > 0 ? p : 0, autoplay: false };
      },

      savePosition(media, t, dur) {
        t = Math.floor(t);
        const id = media.id;
        const S = W.Static;
        if (S && S.sock) { try { S.sock.send({ action: 'video_upd_pos', video_id: +id, time: t }); } catch (e) { /* ignore *∕ } }
        else if (!watchedSent) {
          // как у родного: смотрел больше 30% длительности (по реально просмотренному времени) = «просмотрено»
          const now = Date.now() / 1000;
          if (mT0 === 0) { mT0 = now; mLast = t; }
          if (t > mLast && t - mLast <= now - mT0 + 1) mAcc += t - mLast;
          if (media.duration && mAcc > 0.3 * media.duration && media.raw.href) {
            watchedSent = true;
            // отметка «просмотрено» самого Krasview: такой же запрос шлёт родной плеер сайта. Строка в btoa — постоянная из его кода, а не ваш ключ
            try { W.fetch(media.raw.href + '?watched=' + W.btoa(id + 'm4Wa9rGCSeu4T95G'), { credentials: 'same-origin' }).catch(() => {}); } catch (e) { /* ignore *∕ }
          }
          mT0 = now;
        }
        mLast = t;
        try { W.localStorage.setItem('pos' + id, String(t)); } catch (e) { /* ignore *∕ }
      },

      saveAudio(media, a) {
        const n = (a && a.n) || +String(a.id).replace(/\D/g, '') || 1;
        try { W.sessionStorage.setItem('audioTrack', media.raw.channel + ':' + (+media.raw.audio || 1) + ':' + n); } catch (e) { /* ignore *∕ }
      },
      initialSubtitle(media) {
        const saved = savedSub(media.raw.channel);
        if (saved != null) return saved === 'none' ? null : String(saved);
        const s = media.subtitles.find((x) => x.default);
        return s ? s.id : null;
      },
      saveSubtitle(media, s) {
        try { W.sessionStorage.setItem('sub', media.raw.channel + ':' + (s ? s.id : 'none')); } catch (e) { /* ignore *∕ }
      },

      // «вперёд/назад»: те же запросы, что у родного плеера
      async next(media, dir, auto) {
        const d = media.raw;
        let url, q;
        if (d.next) { url = '/ajax/video_next'; q = { video_id: d.v_id, direction: dir, auto }; }
        else if (d.channel && !(auto && +d.forward !== 1)) { url = '/ajax/serie_next'; q = { idx: d.i, channel: d.channel, direction: dir, auto }; }
        else return null;
        const r = await W.fetch(url + '?' + new URLSearchParams(q), { credentials: 'same-origin', headers: { 'X-Requested-With': 'XMLHttpRequest' } });
        let e = null;
        try { e = JSON.parse(await r.text()); } catch (err) { /* пустой ответ: серий дальше нет *∕ }
        if (!e || e.error) return null;
        const track = core.state.currentAudio ? +String(core.state.currentAudio).replace(/\D/g, '') : 0;
        const redirect = e.href ? e.href + '?play' + (track ? '&track=' + track : '') : null;
        let nm = null;
        if (e.url) {
          const nd = Object.assign({}, e, { forward: d.forward });
          nd.track = track || undefined;
          if (!nd.audio_info && d.audio_info && String(d.channel) === String(nd.channel)) nd.audio_info = d.audio_info;   // в ответе названий озвучек нет
          nm = normalize(nd);
          nm.head = headFor(nd);
          mAcc = 0; mT0 = 0; mLast = 0; watchedSent = false;
        }
        return nm || redirect ? { media: nm, redirect } : null;
      },
      navigate(u) { if (typeof W.redirect === 'function') W.redirect(u); else W.location.assign(u); },
      onFullscreen(media, on, pendingHref) {
        // как у родного: после просмотра другой серии во весь экран страницу переключаем на её адрес
        if (!on && media && String(media.raw.v_id) !== String(pageVideoId) && media.raw.href) adapter.navigate(media.raw.href);
      },
    };

    // запуск, перехваченный у другого экземпляра плеера; вернуть родной плеер умеет только он: оригинал video_Init у него
    let adopted = null;
    adapter.adopt = (c, raw, from) => { if (current || !raw) return; adopted = from; take(c, raw); };
    function take(c, d, o) {
      pageVideoId = d.v_id;
      const media = normalize(d);
      media.head = readHead();
      current = media;
      c.api.claimed = true;
      c.start(adapter, media).catch((e) => {
        warn('свой плеер не поднялся, возвращаю родной:', e && e.message);
        c.api.failed = String(e && e.message);
        adapter.restoreNative();
      });
      watchHead(c);
    }
    return adapter;
  })();

  // ---------- Kinopub (адрес задаётся в настройках) ----------
  // Родной плеер сайта (shark/player.min.js): Vidstack + hls.js, `<media-player id=player>` внутри `div.player-shell`, ничего не
  // качает до нажатия «играть» (preload=none, load=play). Данные: inline-скрипт кладёт window.PLAYER_PLAYLIST (записи текущего сезона:
  // manifest, id, media_id, title, episode_title, poster, duration, season, episode, completed, marktime), PLAYER_START_INDEX,
  // PLAYER_ITEM_ID, PLAYER_SEASONS [{season, season_id, count, allWatched}], PLAYER_CURRENT_SEASON. Остальные сезоны:
  // GET /item/playlist?id=<item>&season=<n> -> {success, episodes, firstUnwatchedIndex}. Всё остальное делаем как родной плеер:
  //  - позиция: POST /item/media-marktime (form: media_id, time, <csrf-param>=<csrf-token> из meta; заголовок X-CSRF-Token;
  //    credentials include), не раньше 60 с и не чаще раза в 10 с на media_id; раз в 15 с при игре, на паузе, при смене серии,
  //    на pagehide / visibility hidden (sendBeacon без проверки 10 с);
  //  - «просмотрено»: в конце POST /item/update-watching (media_id, c=1, csrf), в записи completed=1, marktime=0;
  //  - выбор озвучки и субтитров в localStorage vp_audio_<id записи> / vp_subs_<id записи>: `id:<id дорожки>` | `lang:xx` | `index:N`
  //    (субтитры ещё `off`); автопереход vp_autoplay_next ('0' / 'false' = выкл); адрес страницы обновляется на /item/view/<item>/s<S>e<E>.
  // Родную оболочку `.player-shell` мы только прячем (не удаляем: на ней висят обработчики сайта) и глушим `media-player.play()`.
  // По умолчанию адаптер ВКЛЮЧЁН (GM `kp-enabled`, сохранённое false уважается): улучшалки vx, frame и audio пока привязаны к разметке Vidstack и к нему не подключены.
  const kinopub = (() => {
const rikiImdbId = (s) => (/imdb\.com\/title\/(tt\d+)/.exec(s || '') || [])[1] || null;
    const HOST = { test: (h) => R.isKinopub(h) };   // официальные домены и свой адрес из настроек
    const testHost = () => DEBUG && /^(localhost|127\.0\.0\.1)$/.test(W.location.hostname);   // стенд: localStorage up-debug=1
    const natKey = () => 'up-native:' + W.location.pathname;
    const MARK_MIN = 60, MARK_DELTA = 10, PERIODIC = 15000;      // как MIN_TIME_BEFORE_SEND, MIN_DELTA_BETWEEN_SENDS и 15 с у родного
    const LS = {
      get(k) { try { return W.localStorage.getItem(k); } catch (e) { return null; } },
      set(k, v) { try { if (v == null) W.localStorage.removeItem(k); else W.localStorage.setItem(k, String(v)); } catch (e) { /* ignore *∕ } },
    };
    let G = null;          // данные страницы
    let list = [];         // записи текущего сезона (тот же массив, что у родного плеера: marktime/completed в нём обновляются)
    let seasonNo = null;
    const seasonCache = {};
    let holdStyle = null;
    const lastSent = {}, completedSent = {};
    let lastPeriodic = 0;
    const isNativeHere = () => { if (R.nativePage()) return true; try { return W.sessionStorage.getItem(natKey()) === '1'; } catch (e) { return false; } };

    // та же проверка для адреса, на который только собираются перейти (мягкий переход)
    const nativeAt = (path) => {
      try { if (typeof R !== 'undefined' && R.nativePage(path)) return true; return W.sessionStorage.getItem('up-native:' + path) === '1'; } catch (e) { return false; }
    };

    // ----- данные страницы -----
    const readGlobals = () => {
      if (!Array.isArray(W.PLAYER_PLAYLIST) || !W.PLAYER_PLAYLIST.length) return null;
      return {
        playlist: W.PLAYER_PLAYLIST, start: W.PLAYER_START_INDEX, itemId: W.PLAYER_ITEM_ID != null ? W.PLAYER_ITEM_ID : null,
        seasons: Array.isArray(W.PLAYER_SEASONS) ? W.PLAYER_SEASONS : [], curSeason: W.PLAYER_CURRENT_SEASON,
        markEp: '/item/media-marktime', updEp: '/item/update-watching', listEp: '/item/playlist',
      };
    };
    const meta = (n) => { const m = D.querySelector('meta[name="' + n + '"]'); return m ? m.getAttribute('content') : null; };
    const csrf = () => ({ param: meta('csrf-param') || '_csrf', token: meta('csrf-token') });
    const form = (pairs) => {
      const c = csrf();
      const a = pairs.map(([k, v]) => encodeURIComponent(k) + '=' + encodeURIComponent(v));
      if (c.token) a.push(encodeURIComponent(c.param) + '=' + encodeURIComponent(c.token));
      return a.join('&');
    };
    const post = (url, body) => {
      const c = csrf();
      const h = { 'Content-Type': 'application/x-www-form-urlencoded' };
      if (c.token) h['X-CSRF-Token'] = c.token;
      return W.fetch(url, { method: 'POST', headers: h, body, credentials: 'include' });
    };

    const seasonNums = () => G.seasons.map((x) => (x && typeof x === 'object' ? x.season : x));
    const adjSeason = (d) => {
      const a = seasonNums(), i = a.findIndex((x) => String(x) === String(seasonNo));
      return i >= 0 && a[i + d] != null ? a[i + d] : null;
    };
    const firstUnwatched = (arr) => { for (let i = 0; i < arr.length; i++) if (arr[i] && Number(arr[i].completed != null ? arr[i].completed : 0) !== 1) return i; return 0; };
    // ----- настройки как у родного плеера -----
    // e.id одинаковый у всех серий сериала (озвучку и субтитры сайт помнит на весь сериал), серию отличает только media_id
    const same = (media) => (e) => String(e.media_id) === media.id;
    const itemKey = (base, e) => base + (e && e.id ? '_' + e.id : '');
    const autoplayNext = () => { const own = R.val('autonext'); if (own !== 'site') return own === 'on'; const v = LS.get('vp_autoplay_next'); return v == null || (v !== '0' && v !== 'false'); };
    const resumeOf = (e) => {
      if (Number(e.completed != null ? e.completed : 0) === 1 || e.marktime == null) return 0;
      const d = parseInt(e.marktime, 10);
      return !isNaN(d) && d > 0 ? d : 0;
    };

    // высота места под плеер: как у родной оболочки (16:9, но не выше 80% окна)
    let fitHost = null, fitRo = null, fitBound = false;
    const fit = () => { const h = fitHost; if (!h || !h.parentElement) return; const w = h.offsetWidth || h.parentElement.clientWidth; h.style.height = Math.round(Math.min(w * 9 / 16, W.innerHeight * 0.8)) + 'px'; };
    function fitTo(host) {
      fitHost = host;
      fit();
      if (!fitBound) { fitBound = true; W.addEventListener('resize', fit); try { fitRo = new W.ResizeObserver(fit); } catch (e) { /* ignore *∕ } }
      if (fitRo) { fitRo.disconnect(); fitRo.observe(host.parentElement); }
    }

    // ----- шапка страницы фильма -----
    // .kp-page-head > .kp-head-titles (h1, .kp-head-orig, .kp-chips). Название, оригинал и плашки уезжают на плеер (media.head), шапка
    // остаётся в документе, только не видна: её читают другие скрипты. Есть в ней что-то ещё (кнопки и т. п.): переезжает под плеер.
    const HEAD_OWN = 'h1, .kp-head-orig, .kp-chips';
    const plain = (n) => (n ? n.textContent.replace(/\s+/g, ' ').trim() : '');
    let headMark = null;   // где шапка стояла, пока она под плеером
    function readHead() {
      const box = D.querySelector('.kp-page-head');
      const title = plain(box && box.querySelector('h1'));
      if (!title) return null;
      const tags = [];
      for (const n of box.querySelectorAll('.kp-chips > .kp-chip')) {
        const a = n.matches('a[href]') ? n : n.querySelector('a[href]');
        if (plain(n)) tags.push({ text: plain(n), href: a ? a.getAttribute('href') : undefined, kind: n.classList.contains('kp-chip-accent') ? 'accent' : n.classList.contains('kp-chip-age') ? 'age' : undefined });
      }
      return { title, original: plain(box.querySelector('.kp-head-orig')), tags };
    }
    // у фильма PLAYER_SEASONS = [{ season: 0, count: 1 }]: строки серии нет
    const isSerial = () => list.length > 1 || seasonNums().some((n) => +n > 0);
    const ownTitle = (e) => (e.episode_title && e.episode_title !== e.title ? e.episode_title : '');
    const epLabel = (e, i) => { const n = e.episode != null ? e.episode : i + 1, own = ownTitle(e); return own ? n + '. ' + own : 'Серия ' + n; };
    // соседняя серия, на краю сезона соседний сезон, на краю сериала null
    function nearLabel(i, d) {
      if (list[i + d]) return epLabel(list[i + d], i + d);
      const sn = adjSeason(d);
      return sn != null ? 'Сезон ' + sn : null;
    }
    const HEAD_CSS = '.kp-page-head.up-head-off,.kp-page-head.up-head-rest :is(' + HEAD_OWN + '){position:absolute!important;width:1px!important;height:1px!important;'
      + 'min-height:0!important;margin:-1px!important;padding:0!important;border:0!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important}'
      + '.kp-page-head.up-head-rest{margin:12px 0 16px!important;padding:0!important;border:0!important}'
      + '.kp-page.up-kp-film{margin-top:-12px}';   // отступ main 24px: плеер почти под шапкой сайта
    function headCss() {
      if (D.getElementById('up-kp-head')) return;
      const st = D.createElement('style');
      st.id = 'up-kp-head';
      st.textContent = HEAD_CSS;
      (D.head || D.documentElement).appendChild(st);
    }
    function pageHead(hidden) {
      const head = D.querySelector('.kp-page-head');
      if (!head) return;
      const page = head.closest('.kp-page');
      const done = head.classList.contains('up-head-off') || head.classList.contains('up-head-rest');
      if (hidden === done) return;
      const chips = head.querySelector('.kp-chips');
      if (!hidden) {
        head.classList.remove('up-head-off', 'up-head-rest');
        if (chips) chips.inert = false;
        if (page) page.classList.remove('up-kp-film');
        if (headMark && headMark.parentNode) headMark.replaceWith(head);
        headMark = null;
        return;
      }
      headCss();
      const rest = [...head.querySelectorAll('*')].some((n) => !n.closest(HEAD_OWN)
        && (n.matches('a[href], button, input, select, textarea, [role="button"], [data-bs-toggle]') || (!n.firstElementChild && plain(n) !== '')));
      const player = D.querySelector('.kp-player');
      if (chips) chips.inert = true;   // ссылки плашек теперь на плеере: невидимые копии не должны брать фокус
      if (page) page.classList.add('up-kp-film');
      if (rest && player) {
        headMark = D.createComment('up-head');
        head.before(headMark);
        player.after(head);
        head.classList.add('up-head-rest');
      } else if (!rest) head.classList.add('up-head-off');
    }

    // жанр «Аниме» в сведениях под плеером; undefined, пока страница до них не догрузилась
    function readAnime() {
      const dt = [...D.querySelectorAll('.kp-dl dt')].find((n) => plain(n) === 'Жанр');
      if (dt) return [...dt.nextElementSibling.querySelectorAll('a')].some((a) => plain(a) === 'Аниме');
      return D.readyState === 'loading' ? undefined : false;
    }

    // номер IMDb со страницы фильма; null, пока ссылка не догрузилась
    const readImdb = () => { const a = D.querySelector('a[href*="imdb.com/title/tt"]'); return rikiImdbId(a && a.href); };

    function toMedia(e, i) {
      let anime, imdb;
      const serial = isSerial() && +e.season > 0;
      const t = e.title || '', et = e.episode_title || '';
      const prevEpisode = nearLabel(i, -1), nextEpisode = nearLabel(i, 1);
      const head = readHead();
      if (head && isSerial()) {
        Object.assign(head, { episode: epLabel(e, i), prevEpisode, nextEpisode });
        if (+e.season > 0) head.tags.unshift({ text: 'Сезон ' + e.season });
      }
      return {
        head, id: String(e.media_id), film: String(e.id), get anime() { return (anime ??= readAnime()); },
        get imdb() { return (imdb ??= readImdb()); }, season: serial ? +e.season : 0, episode: serial ? +e.episode || i + 1 : 0, title: t && et ? t + ' — ' + et : (t || et || 'Без названия'),
        coverTitle: t || et || '', coverSub: isSerial() && (e.season != null || e.episode != null) ? 'Сезон ' + (e.season != null ? e.season : 1) + ' · Серия ' + (e.episode != null ? e.episode : 1) + (t && et ? ' — ' + et : '') : (t && et ? et : ''),
        poster: e.poster || e.thumb || '', duration: +e.duration || 0,
        sources: [{ type: 'hls', url: e.manifest }, { type: 'hls', engine: 'shaka', url: e.manifest, fallback: true }],
        audios: null, audioPref: LS.get(itemKey('vp_audio', e)) || null, subtitles: [], subtitlesFromEngine: true,
        hasNext: nextEpisode != null, hasPrev: prevEpisode != null,
        hasList: isSerial(),
        get forward() { return autoplayNext(); },
        startAt: resumeOf(e), index: i, raw: e,
      };
    }

    // ----- позиция и «просмотрено» -----
    function sendMark(e, t, beacon) {
      if (!e.media_id || !(t >= MARK_MIN)) return;
      if (beacon) {
        const body = form([['media_id', e.media_id], ['time', t]]);
        try { if (W.navigator.sendBeacon) { W.navigator.sendBeacon(G.markEp, new W.Blob([body], { type: 'application/x-www-form-urlencoded' })); return; } } catch (err) { /* ignore *∕ }
        post(G.markEp, body).catch(() => {});
        return;
      }
      const prev = lastSent[e.media_id];
      if (typeof prev === 'number') { const d = t - prev; if (d >= 0 && d < MARK_DELTA) return; }
      lastSent[e.media_id] = t;
      post(G.markEp, form([['media_id', e.media_id], ['time', t]])).catch(() => {});
    }
    // досмотрен весь фильм (все части) или весь сериал: кнопка «Просмотрено» на странице обновляется без перезагрузки
    function tellWatched() {
      const all = list.every((x) => Number(x.completed) === 1) && G.seasons.every((s) => String(s.season) === String(seasonNo) || !!s.allWatched);
      if (all && G.itemId != null) D.dispatchEvent(new W.CustomEvent('kp-player-watched', { detail: String(G.itemId) }));
    }
    function sendCompleted(e, c) {
      if (!e.media_id || completedSent[e.media_id] === c) return;
      completedSent[e.media_id] = c;
      post(G.updEp, form([['media_id', e.media_id], ['c', c]])).then((r) => { if (!r.ok) delete completedSent[e.media_id]; else if (c === 1) tellWatched(); }).catch(() => { delete completedSent[e.media_id]; });
    }

    async function fetchSeason(n, fresh) {
      if (!fresh && seasonCache[n]) return seasonCache[n];
      const g = G;   // пока идёт запрос, могли открыть другой фильм: его кэш сезонов не трогаем
      if (g.itemId == null) return null;
      const r = await W.fetch(g.listEp + '?id=' + encodeURIComponent(g.itemId) + '&season=' + encodeURIComponent(n), { method: 'GET', credentials: 'include' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const j = await r.json();
      if (G !== g || !(j && j.success && Array.isArray(j.episodes))) return null;
      return (seasonCache[n] = { episodes: j.episodes, firstUnwatchedIndex: j.firstUnwatchedIndex || 0 });
    }

    // серия другого (или этого же) сезона: pick(записи) -> её место в списке
    async function enterSeason(sn, pick) {
      const g = G, d = String(sn) === String(seasonNo) ? { episodes: list } : await fetchSeason(sn);
      const i = G === g && d ? pick(d.episodes) : -1;
      if (!d || !d.episodes[i]) return null;
      list = d.episodes; seasonNo = sn;
      return { media: toMedia(list[i], i) };
    }

    function updateUrl(e) {
      if (!W.history || !W.history.replaceState || !e || G.itemId == null) return;
      const s = e.season != null ? e.season : 1, ep = e.episode != null ? e.episode : 1;
      try { W.history.replaceState(W.history.state, '', '/item/view/' + encodeURIComponent(G.itemId) + '/s' + s + 'e' + ep + W.location.search + W.location.hash); } catch (err) { /* ignore *∕ }
    }

    const adapter = {
      id: 'kinopub',
      menuLabel: 'Свой плеер на Kinopub', enabledKey: 'kp-enabled', enabledDefault: true, hoverPrewarm: 'prepare', soft: true,
      host(loc) { return HOST.test(loc.hostname) || testHost(); },
      match(loc) { return (HOST.test(loc.hostname) || testHost()) && /^\/item\/view\/\d+/.test(loc.pathname); },
      isNativeHere,
      setNativeHere(on) { try { if (on) W.sessionStorage.setItem(natKey(), '1'); else W.sessionStorage.removeItem(natKey()); } catch (e) { /* ignore *∕ } },
      // тема сайта (kinopub-light-theme ставит html[data-bs-theme] и класс tl-light; у сайта data-bs-theme свой, Bootstrap)
      siteTheme() {
        const r = D.documentElement, v = r.getAttribute('data-bs-theme');
        if (v === 'light' || v === 'dark') return v;
        return r.classList.contains('tl-light') ? 'light' : null;
      },

      boot(c) {
        // до сборки плеера родная оболочка невидима (место она занимает), чтобы не мелькала
        holdStyle = D.createElement('style');
        holdStyle.id = 'up-kp-hold';
        // и шапка фильма: она уедет на плеер, убирать её на глазах нельзя
        holdStyle.textContent = '.player-shell:not([data-up-hidden]){visibility:hidden!important}'
          + '.kp-page > .kp-page-head:has(~ .kp-player):not(.up-head-off){visibility:hidden!important}';
        const putHold = () => { const r = D.head || D.documentElement; if (r && !holdStyle.parentNode) r.appendChild(holdStyle); };
        putHold();
        try {
          const on = autoplayNext();
          GM_registerMenuCommand('Kinopub: автопереход на следующую серию: ' + (on ? 'вкл' : 'выкл') + ' (как в настройках сайта)', () => { LS.set('vp_autoplay_next', on ? '0' : '1'); W.location.reload(); });
        } catch (e) { /* ignore *∕ }
        let done = false, tries = 0;
        const attempt = () => {
          if (done) return true;
          if (!D.querySelector('media-player')) return false;
          const g = readGlobals();
          if (!g) return false;
          done = true;
          take(c, g);
          return true;
        };
        const give = (why) => { if (done) return; done = true; warn('Kinopub: ' + why + ', родной плеер не тронут'); for (const n of D.querySelectorAll('#up-kp-hold')) n.remove(); c.api.claimed = false; c.msGuard(false); };
        const mo = new MutationObserver(() => { putHold(); if (attempt()) mo.disconnect(); });
        mo.observe(D, { childList: true, subtree: true });
        D.addEventListener('DOMContentLoaded', () => {
          if (attempt()) { mo.disconnect(); return; }
          const t = setInterval(() => { if (attempt() || ++tries > 40) { clearInterval(t); mo.disconnect(); if (!done) give('данные плеера не найдены'); } }, 100);
        }, { once: true });
        return true;
      },

      pageHead,
      release() { headMark = null; if (fitRo) fitRo.disconnect(); },   // метка осталась бы в старом main
      mountPoint() {
        const mp = D.querySelector('media-player#player') || D.querySelector('media-player');
        const shell = mp.closest('.player-shell') || mp;
        return {
          parent: shell.parentElement, before: shell, hide: [shell],
          // размер как у родной оболочки (её скрипт ставит высоту min(16:9, 80% окна)) и её внешний вид
          mount(host) {
            const cs = W.getComputedStyle(shell);
            for (const k of ['margin', 'borderRadius', 'maxWidth', 'boxShadow']) { host.style[k] = ''; if (cs[k] && cs[k] !== 'none' && cs[k] !== '0px') host.style[k] = cs[k]; }
            host.style.width = '100%';
            fitTo(host);
          },
        };
      },
      killNative() {
        // родной плеер ничего не грузит до play; любое его play() (пробел, Enter, клик по оболочке) делаем пустым и гасим его события
        const mp = D.querySelector('media-player');
        if (mp) {
          try { Object.defineProperty(mp, 'play', { value: () => Promise.resolve(), configurable: true, writable: true }); } catch (e) { /* ignore *∕ }
          try { mp.muted = true; } catch (e) { /* ignore *∕ }
        }
        const guard = (e) => {
          const v = e.target;
          if (!(v instanceof W.HTMLVideoElement) || v.closest('#uniplayer') || !v.closest('media-player')) return;
          try { v.muted = true; v.pause(); } catch (err) { /* ignore *∕ }
        };
        D.addEventListener('play', guard, true);
        D.addEventListener('playing', guard, true);
        for (const n of D.querySelectorAll('#up-kp-hold')) n.remove();
      },
      restoreNative() {
        try { core.stop(); } catch (e) { /* ignore *∕ }
        for (const n of D.querySelectorAll('#up-kp-hold')) n.remove();
        const mp = D.querySelector('media-player');
        if (mp) { try { delete mp.play; } catch (e) { /* ignore *∕ } }
        for (const n of D.querySelectorAll('[data-up-hidden]')) { n.style.removeProperty('display'); n.removeAttribute('data-up-hidden'); }
      },

      getPosition(media) { return { startAt: media.startAt || 0, autoplay: false }; },

      savePosition(media, t, dur, why) {
        const e = media.raw;
        if (why === 'seeked' || why === 'ended') return;
        t = Math.floor(t);
        if (!(t > 0)) return;
        if (why === 'time') {
          if (core.state.video && core.state.video.paused) return;   // как у родного: раз в 15 с только пока играет
          const now = Date.now();
          if (now - lastPeriodic < PERIODIC) return;
          lastPeriodic = now;
        }
        e.marktime = t;                      // как у родного: запись обновляется всегда, на сервер уходит с ограничениями
        sendMark(e, t, why === 'hide');
      },
      onEnded(media) {
        const e = media.raw;
        e.completed = 1; e.marktime = 0;
        sendCompleted(e, 1);
      },

      saveAudio(media, a) {
        const key = a && a.tid != null ? 'id:' + a.tid : (a && a.lang ? 'lang:' + String(a.lang).toLowerCase() : null);
        if (key) LS.set(itemKey('vp_audio', media.raw), key);
      },
      initialSubtitle(media) {
        const key = LS.get(itemKey('vp_subs', media.raw));
        if (!key || key === 'off') return null;
        const subs = media.subtitles || [];
        let m, s = null;
        if ((m = /^id:(.+)$/.exec(key))) s = subs.find((x) => x.id === m[1]);
        else if ((m = /^lang:(.+)$/.exec(key))) s = subs.find((x) => String(x.lang || '').toLowerCase().indexOf(m[1]) === 0);
        else if ((m = /^index:(\d+)$/.exec(key))) s = subs[+m[1]];
        return s ? s.id : null;
      },
      saveSubtitle(media, s) { LS.set(itemKey('vp_subs', media.raw), s ? 'id:' + s.id : 'off'); },

      // следующая / предыдущая серия; за границей сезона загружается соседний (как у родного: вперёд с 1-й серии, назад с последней)
      async next(media, dir) {
        flushLeaving(media);
        const i = list.findIndex(same(media));
        const j = i + (dir ? -1 : 1);
        if (i >= 0 && list[j]) return { media: toMedia(list[j], j) };
        const sn = G.seasons.length ? adjSeason(dir ? -1 : 1) : null;
        if (sn == null) return null;
        return enterSeason(sn, (a) => (dir ? a.length - 1 : 0));
      },
      // соседняя серия того же сезона для сравнения звука: следующая, у последней предыдущая
      neighbor(media) {
        const i = list.findIndex(same(media)), j = list[i + 1] ? i + 1 : i - 1, e = i >= 0 && list[j];
        return e ? { episode: +e.episode || j + 1, url: e.manifest } : null;
      },
      async episodes(media, season) {
        const g = G, sn = season == null ? seasonNo : season;
        const a = String(sn) === String(seasonNo) ? list : ((await fetchSeason(sn)) || {}).episodes;
        if (G !== g || !a) return null;
        return {
          seasons: seasonNums(), season: sn,
          items: a.map((e, i) => ({
            id: String(e.media_id), cur: String(e.media_id) === media.id,
            label: epLabel(e, i),
            seen: Number(e.completed) === 1, at: resumeOf(e),
          })),
        };
      },
      async openEpisode(media, season, id) {
        flushLeaving(media);
        return enterSeason(season, (a) => a.findIndex((e) => String(e.media_id) === id));
      },
      // ссылка протухла: свежая страница, из неё PLAYER_PLAYLIST; записи других сезонов берём у /item/playlist
      async refresh(media) {
        const g = G;
        let e = null;
        try {
          const html = await (await W.fetch(W.location.href, { credentials: 'same-origin', cache: 'no-store' })).text();
          const m = /PLAYER_PLAYLIST\s*=\s*(\[[\s\S]*?\]);\s*window\.PLAYER_START_INDEX/.exec(html);
          if (m) e = JSON.parse(m[1]).find(same(media)) || null;
        } catch (err) { /* ignore *∕ }
        if (!e && seasonNo != null) { const d = await fetchSeason(seasonNo, true); e = d && d.episodes.find(same(media)); }
        if (!e || G !== g) return null;
        const i = list.findIndex(same(media));
        if (i >= 0) { e.marktime = list[i].marktime; e.completed = list[i].completed; list[i] = e; }
        const fresh = toMedia(e, i >= 0 ? i : 0);
        fresh.audioPref = media.audioPref || fresh.audioPref;
        return fresh;
      },
    };
    const flushLeaving = () => { lastPeriodic = 0; };

    // ----- мягкий переход: фильм открывают без загрузки документа (softnav) -----
    // data = { v: 1, playlist, start, itemId, seasons, curSeason }: разобрано из ответа сервера, код страницы не выполнялся
    function checked(data) {
      const bad = (why) => { throw new Error('мягкий переход: ' + why); };
      const m = /^\/item\/view\/(\d+)/.exec(W.location.pathname);
      if (!data || data.v !== 1 || !Array.isArray(data.playlist) || !data.playlist.length) bad('нет списка записей');
      for (const e of data.playlist) if (!e || e.id == null || e.media_id == null || typeof e.manifest !== 'string' || !/^https:/i.test(e.manifest)) bad('неполная запись');
      if (!m || String(data.itemId) !== m[1]) bad('данные не от этой страницы');
      return {
        playlist: data.playlist, start: data.start, itemId: data.itemId, seasons: Array.isArray(data.seasons) ? data.seasons : [], curSeason: data.curSeason,
        markEp: '/item/media-marktime', updEp: '/item/update-watching', listEp: '/item/playlist',
      };
    }
    function softApi(c) {
      let failed = false;
      return Object.freeze({
        v: 1,
        // синхронно и ничего не создаёт: готов ли плеер открыть этот адрес
        ready(path) {
          return !failed && typeof path === 'string' && /^\/item\/view\/\d+/.test(path) && !nativeAt(path)
            && !D.documentElement.hasAttribute('data-up-stale') && store.get(adapter.enabledKey, adapter.enabledDefault) !== false;
        },
        // промис true: плеер стоит (видео ещё не качается); reject: страницу пусть грузит тот, кто звал
        mount(data) {
          return (async () => {
            const media = adopt(checked(data));
            hookSource(c);
            if (c.state.art) await c.remount(adapter, media);
            else {
              if (mediaKeysOn()) c.msGuard(true);
              await c.start(adapter, media);
            }
            return true;
          })().catch((e) => { failed = true; c.api.failed = String(e && e.message); warn('мягкий переход: плеер не встал:', e && e.message); c.park(); throw e; });
        },
        unmount() { c.park(); },
        // курсор на карточке фильма: разобрать библиотеки заранее, плеер не строится
        prepare() { try { void c.lib.art; void c.lib.hls; } catch (e) { warn('prepare', e); } },
      });
    }
    adapter.softApi = softApi;

    // данные страницы фильма -> media. Всё, что копилось от прошлого фильма, сбрасывается (ключ кэша сезонов = номер сезона)
    function adopt(g) {
      for (const o of [seasonCache, lastSent, completedSent]) for (const k in o) delete o[k];
      lastPeriodic = 0;
      G = g;
      list = g.playlist;
      seasonNo = g.seasons.length ? (g.curSeason || seasonNums()[0]) : (g.curSeason != null ? g.curSeason : null);
      if (g.seasons.length) seasonCache[seasonNo] = { episodes: list, firstUnwatchedIndex: 0 };
      const urlHasEpisode = /\/s\d+e\d+/i.test(W.location.pathname);
      let i;
      if (urlHasEpisode) { i = typeof g.start === 'number' && g.start >= 0 ? g.start : parseInt(g.start, 10); if (isNaN(i) || i < 0) i = 0; }
      else i = firstUnwatched(list);
      i = Math.min(i, list.length - 1);
      return toMedia(list[i], i);
    }
    let hooked = false;
    function hookSource(c) {
      if (hooked) return;
      hooked = true;
      // подготовка по наведению адрес страницы не меняет: он ставится, когда фильм запустили
      c.api.on('source', (d) => { lastPeriodic = 0; if (d && d.media && d.media.raw && !c.state.cold) updateUrl(d.media.raw); });
      c.api.on('started', (d) => { if (d && d.media && d.media.raw) updateUrl(d.media.raw); });
    }
    function take(c, g) {
      const media = adopt(g);
      c.api.claimed = true;
      hookSource(c);
      c.start(adapter, media).catch((e) => {
        warn('свой плеер не поднялся, возвращаю родной:', e && e.message);
        c.api.failed = String(e && e.message);
        adapter.restoreNative();
      });
    }
    return adapter;
  })();

  // =====================================================================================================
  // ЗАПУСК
  // =====================================================================================================
  const ADAPTERS = [krasview, kinopub];

  // site: адаптер сайта (по хосту), он же даёт пункты меню; here: это страница с плеером; wait: другая страница сайта с мягким
  // переходом (site.soft): плеер не строится и библиотеки не разбираются, выставлен только window.__uniplayer.soft
  const site = ADAPTERS.find((a) => { try { return a.host(W.location); } catch (e) { return false; } });
  const here = !!site && (() => { try { return !!site.match(W.location); } catch (e) { return false; } })();
  // отладка: localStorage up-force=1 включает адаптер сайта на этом сайте независимо от GM-флага (для проверки без меню VM)
  const forced = (() => { try { return W.localStorage.getItem('up-force') === '1'; } catch (e) { return false; } })();
  const mediaKeysOn = () => store.get('mediaKeys', true) !== false;
  const enabled = site ? (forced || store.get(site.enabledKey, site.enabledDefault) !== false) : false;
  const wait = !here && enabled && !!site && !!site.soft;
  const adapter = here || wait ? site : null;

  // меню Violentmonkey
  try {
    if (site) {
      GM_registerMenuCommand(site.menuLabel + ': ' + (enabled ? 'вкл' : 'выкл') + ' (нажать = переключить, страница перезагрузится)', () => {
        store.set(site.enabledKey, !enabled);
        if (here) W.location.reload();
      });
    }
    if (here && enabled) {
      GM_registerMenuCommand('Кнопки на наушниках и клавиши паузы на клавиатуре: ' + (mediaKeysOn() ? 'вкл' : 'выкл') + ' (нажать = переключить, страница перезагрузится)', () => { store.set('mediaKeys', !mediaKeysOn()); W.location.reload(); });
      GM_registerMenuCommand('Осталось и время окончания: ' + (store.get('timeLeft', true) !== false ? 'вкл' : 'выкл') + ' (нажать = переключить)', () => { core.setTimeLeft(store.get('timeLeft', true) === false); });
      GM_registerMenuCommand('Прятать кнопки на паузе: вкл/выкл', () => { core.setPauseHide(!store.get('pausehide', true)); });
      GM_registerMenuCommand('Пауза, когда уходите в другое окно: вкл/выкл', () => { core.setAwayPause(store.get('awayPause', false) !== true); });
      GM_registerMenuCommand('Загрузка видео: ' + (lazyMode() ? 'по клику' : 'сразу') + ' (нажать = переключить, со следующей загрузки страницы)', () => { store.set('lazy', !lazyMode()); });
      GM_registerMenuCommand('Обложка до старта: ' + (store.get('cover', 'dark') === 'blur' ? 'размытый постер' : 'узор') + ' (нажать = переключить)', () => { core.setCover(store.get('cover', 'dark') === 'blur' ? 'dark' : 'blur'); });
      { const tp = store.get('coverTheme', 'auto'); GM_registerMenuCommand('Тема обложки: ' + (tp === 'dark' ? 'тёмная' : tp === 'light' ? 'светлая' : 'авто') + ' (нажать = авто [по теме сайта] → тёмная → светлая)', () => { const c = store.get('coverTheme', 'auto'); core.setCoverTheme(c === 'auto' ? 'dark' : c === 'dark' ? 'light' : 'auto'); }); }
      const native = adapter.isNativeHere && adapter.isNativeHere();
      GM_registerMenuCommand(native ? 'Вернуть Плеер на этой странице' : 'Показать плеер сайта на этой странице', () => {
        adapter.setNativeHere && adapter.setNativeHere(!native);
        W.location.reload();
      });
    }
  } catch (e) { /* ignore *∕ }

  if (!adapter || !enabled) return;
  if (here && adapter.isNativeHere && adapter.isNativeHere()) return;
  if (here && (!core.lib.art || !(core.lib.shaka || core.lib.hls))) { warn('библиотеки не загрузились (@require), родной плеер не тронут'); return; }

  core.api.bundle = 'player';
  core.api.contract = Object.freeze({ min: 1, v: 1 });   // интерфейс для допов, см. src/player/addon.js
  // свойство закрыто: старый Плеер 2.0, загруженный позже, не отберёт страницу (присваивание у него бросит ошибку, и он остановится)
  try { Object.defineProperty(W, '__uniplayer', { value: core.api, enumerable: true, configurable: false, writable: false }); } catch (e) { warn(e); return; }
  core.api.claimed = here;       // флаг для других скриптов (krasview-speed): прогрев не нужен
  core.api.core = core;
  core.api.adapter = adapter.id;

  // ----- Плеер забирает страницу у любого старого экземпляра Uniplayer (отдельный скрипт, Плеер 2.0, прежние сборки) -----
  // Он мог подменить video_Init раньше нас, поэтому его запуск core.start перенаправляем к себе; свой плеер он уже не построит.
  if (PREV && PREV.core) {
    const pc = PREV.core;
    try { pc.msGuard(false); } catch (e) { /* ignore *∕ }
    const built = pc.state && pc.state.art && !pc.state.destroyed, raw = built && PREV.media && PREV.media.raw, pa = pc.state && pc.state.adapter;
    if (built) { try { pc.stop(); } catch (e) { warn('прежний плеер', e); } }
    pc.start = (a, media) => { if (adapter.adopt) adapter.adopt(core, media.raw, a); return new Promise(() => {}); };
    if (built && adapter.adopt) setTimeout(() => adapter.adopt(core, raw, pa), 0);
    log('страница забрана у', PREV.bundle || 'отдельного Uniplayer');
  }

  // ----- сборка: настройки, кнопки, старые отдельные скрипты -----
  {
    const add0 = core.api.addButton;
    core.api.addButton = function (o) {
      if (o && /^(p-)?(vx|vxf|kf|ka)$/.test(o.name)) throw new Error('Старый скрипт картинки, кадра или звука не нужен рядом с новым Плеером: выключите его в Violentmonkey');
      return add0.apply(this, arguments);
    };
    const look = { accent: 'setAccent', accentOwn: 'setAccentOwn', bar: 'setBar', wheel: 'setWheel' }, live = { cover: 'setCover', barFrames: 'setBarFrames', coverTheme: 'setCoverTheme', coverPat: 'setCoverPat', timeLeft: 'setTimeLeft', hideTime: 'setHideTime', fps: 'setFps', pausehide: 'setPauseHide', awayPause: 'setAwayPause', origBtn: 'setOrigBtn', origSec: 'setOrigBtn', origTop: 'setOrigLook', origRu: 'setOrigLook', origSubs: 'setOrigLook', origVoiceOn: 'setOrigLook', origVoice: 'setOrigLook', subSize: 'setSubLook', subColor: 'setSubLook', subBack: 'setSubLook', subPos: 'setSubLook' };
    for (const k in look) R.on(k, (v) => core[look[k]](v));
    for (const k in live) R.on(k, (v) => { if (core.state.art && !core.state.destroyed) core[live[k]](v); });
    R.on('cmd:journal', () => core.saveJournal());
    R.command('journal');   // пункт меню появляется только там, где плеер работает
    // спрятанные кнопки: только CSS, хоткеи продолжают работать
    const st = D.createElement('style'); st.id = 'riki-buttons';
    const paint = () => { st.textContent = R.buttons.filter((b) => !R.val('btn.' + b[0])).map((b) => b[1].split(',').map((s) => '.up-root ' + s).join(',') + '{display:none!important}').join('\n'); };
    for (const b of R.buttons) R.on('btn.' + b[0], paint);
    const put = () => { paint(); (D.head || D.documentElement).appendChild(st); };
    if (D.documentElement) put(); else D.addEventListener('DOMContentLoaded', put, { once: true });
  }
  if (adapter.softApi) core.api.soft = adapter.softApi(core);   // и на странице фильма: уйти с неё без перезагрузки
  if (wait) return;
  if (mediaKeysOn()) core.msGuard(true);   // до скриптов страницы: родной Vidstack не должен забирать кнопки наушников/F8 у нашего плеера
  if (!adapter.boot(core)) { core.api.claimed = false; core.msGuard(false); }
})();
};

// ---------------------------------------------------------------------- модуль: frame
MODULES.frame = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';

  // ======================================================================
  // Настройки
  // ======================================================================
  const DEFAULTS = {
    zoom: true, mode: 'bars', maxCrop: 10, extra: 100,
    ambi: true, cont: false, soft: true, adapt: true, bright: 20, blur: 30, fall: 60,
    spill: true, spillK: 30, motion: true, seam: false, seamW: 3,
  };
  const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌥' : 'Alt+';
  const TICK_MS = 100;          // шаг выборки кадра (для подсветки)
  const DETECT_MS = 500;        // шаг поиска вшитых полос
  const WINDOW_MS = 2500;       // окно, по которому берём минимум полос
  const STABLE_MS = 2000;       // сколько новое значение должно продержаться
  const DARK = 16;              // порог «чёрного» пикселя, яркость 0..255 (≈0,06)
  const SAMPLE_W = 320;         // ширина кадра-образца
  const AMBI_W = 64;            // ширина холста подсветки (дальше растягивает и размывает CSS)
  const AMBI_TAU = 300;         // сглаживание подсветки во времени, мс
  const STAT_MS = 300;          // шаг замера сцены (яркость, насыщенность, склейки)
  const SAMPLE_MS = 300;        // не чаще раза в столько мс берём образец кадра (drawImage + getImageData) для полос, сцены и мягкого слоя
  const ADAPT_TAU = 800;        // сглаживание «под сцену», мс
  const ADAPT_TAU_CUT = 150;    // то же сразу после склейки
  const SOFT_MS = 1200;         // как часто обновлять мягкий слой
  const SOFT_FADE = 1000;       // перетекание мягкого слоя, мс
  const CUT_FADE = 150;         // то же при быстром движении и если смену сцены заметили только по редкому образцу кадра, мс
  const CUT_GAP = 200;          // склейки чаще этого обрабатываем одной (стробоскоп), мс
  const SOFT_W = 48;            // ширина холста мягкого слоя
  const PAINT_W = 160;
  const FADE_STEP_MS = 120;     // шаг перерисовки во время перетекания мягкого слоя (~8 раз/с): каждая перерисовка = пересборка экрана системой
  const LOOK_STEP_MS = 400;     // не чаще перерисовываем ради «Под сцену» (после склейки 100 мс)
  const SOFT_SAME = 0.012;      // кадр-образец почти тот же (средняя разница сетки 3×3): мягкий слой не обновляем вовсе          // ширина итоговой картинки 2D-слоёв (размытие делает холст, CSS только растягивает)
  const CONT_FPS = 30;          // потолок частоты продолжения кадра
  const CONT_SRC = 480;         // большая сторона текстуры-источника продолжения
  const CONT_EMA_TAU = 250;     // сглаживание дальних (размытых) зон продолжения, мс
  const MOT_W = 96, MOT_H = 48;   // крошечный кадр яркости для оценки движения камеры
  const MOT_DT = 0.07;          // не чаще раз в столько секунд видео
  const MOT_TAU = 0.4;          // сглаживание скорости, с
  const FLOW_TAU = 1.5;         // как быстро смещение продолжения возвращается к нулю, с
  const FLOW_K = 0.5;           // чувствительность смещения к скорости
  const FLOW_MAX = 0.06;        // предел смещения (доля размера кадра)
  const SAT = { basic: 1.6, soft: 1.3, cont: 1.1 };   // базовая насыщенность слоёв

  const S = { ...DEFAULTS, ...GM_getValue('settings', {}) };
  let saveTimer = null;
  let muteSave = false;
  const save = () => { if (muteSave) return; clearTimeout(saveTimer); saveTimer = setTimeout(() => GM_setValue('settings', S), 300); };

  // общий маленький холст: кадр-образец для поиска полос и для подсветки
  const sCv = document.createElement('canvas');
  const sCtx = sCv.getContext('2d', { willReadFrequently: true });

  // ======================================================================
  // Состояние для одного <video>
  // ======================================================================
  let F = null;

  function attach(video) {
    detach();
    const prov = video.parentElement;
    if (getComputedStyle(prov).position === 'static') prov.style.position = 'relative';
    prov.classList.add('kf-prov');
    const mk = (tag, cls) => { const e = document.createElement(tag); if (cls) e.className = cls; return e; };
    // слои снизу вверх: мягкий, базовый (края), продолжение кадра. Все под видео (z-index -1)
    // 2.4: на странице только готовые картинки слоёв (уже размытые, с яркостью и насыщенностью), без CSS-фильтров и переходов:
    // blur(64px) на слое во весь плеер плюс CSS-переход прозрачности перерисовывали весь экран ~60 раз в секунду (см. PAINT_W)
    const softEl = mk('canvas', 'kf-layer kf-soft');
    const sc0 = mk('canvas'), sc1 = mk('canvas');   // старый и новый крошечный кадр мягкого слоя (вне DOM), перетекание считается при отрисовке
    const canvas = mk('canvas', 'kf-layer kf-ambi');
    const acc = mk('canvas');                       // базовый слой: накопитель 64×N (сглаживание во времени), вне DOM
    // мягкий шов (2.4): две узкие полоски ПОВЕРХ кромки кадра с той же подсветкой, что под ним, и прозрачностью 1 → 0 внутрь.
    // Раньше шов был mask-image на <video> (и холстах картинки): видео шло через полную композицию каждый кадр
    const seamT = mk('canvas', 'kf-seamS'), seamB = mk('canvas', 'kf-seamS');
    prov.append(seamT, seamB);
    const cont = mk('canvas', 'kf-layer kf-cont');
    prov.insertBefore(cont, prov.firstChild);
    prov.insertBefore(canvas, prov.firstChild);
    prov.insertBefore(softEl, prov.firstChild);
    const tmp = mk('canvas');
    video.style.transition = 'transform .3s ease';
    F = {
      video, prov, canvas, cctx: canvas.getContext('2d'), ctx: acc.getContext('2d'), acc, tmp, tctx: tmp.getContext('2d'),
      bars: { t: 0, l: 0 }, hist: [], pend: null, cors: false, detT: 0,
      scale: 1, sampled: false, ambT: 0, kickUntil: 0, kickRaf: 0,
      soft: { el: softEl, ex: softEl.getContext('2d'), cv: [sc0, sc1], cx: [sc0.getContext('2d'), sc1.getContext('2d')], top: false, t: 0, fadeAt: 0, fade: SOFT_FADE, Wb: 1, key: '', pt: 0, grid: null },
      bkey: '', pvfc: 0, seam: { el: [seamT, seamB], cx: [seamT.getContext('2d'), seamB.getContext('2d')], g: null },
      cont, gpu: null, gpuState: 'off', gpuHad: false, gpuTry: 0, gpuLostT: -1e9, contT: 0, vfc: 0,
      statT: 0, sampT: 0, grid: null, cutAt: 0, cutWait: '', softCut: false,
      ad: { g: 1, s: 1, tg: 1, ts: 1, t: 0, fastUntil: 0, Y: 0, C: 0, Ys: 0 },
      mo: newMo(), mt: 0,
      look: {},
      ro: new ResizeObserver(() => safe(refresh)),
    };
    F.ro.observe(prov);
    paintHook(F);
    video.addEventListener('loadedmetadata', onNewSource);
    video.addEventListener('emptied', onNewSource);
    video.addEventListener('seeked', onStill);
    video.addEventListener('loadeddata', onStill);
    // продолжение кадра идёт по кадрам видео (не чаще CONT_FPS)
    const cur = F;
    if (video.requestVideoFrameCallback) {
      const onVF = (_n, md) => {
        if (F !== cur) return;
        cur.vfc = video.requestVideoFrameCallback(onVF);
        cur.mt = md && md.mediaTime > 0 ? md.mediaTime : video.currentTime;
        safe(() => contTick(false));
      };
      cur.vfc = video.requestVideoFrameCallback(onVF);
    }
    refresh();
  }

  function detach() {
    if (!F) return;
    const { video, prov, canvas, ro } = F;
    ro.disconnect();
    video.removeEventListener('loadedmetadata', onNewSource);
    video.removeEventListener('emptied', onNewSource);
    video.removeEventListener('seeked', onStill);
    video.removeEventListener('loadeddata', onStill);
    if (F.pvfc && video.cancelVideoFrameCallback) safe(() => video.cancelVideoFrameCallback(F.pvfc));
    if (F.vfc && video.cancelVideoFrameCallback) safe(() => video.cancelVideoFrameCallback(F.vfc));
    gpuDestroy(F);
    video.style.transform = '';
    video.style.transition = '';
    video.style.clipPath = '';
    video.style.maskImage = video.style.webkitMaskImage = '';
    prov.classList.remove('kf-clip', 'kf-seam');
    canvas.remove();
    F.soft.el.remove();
    F.seam.el.forEach((e) => e.remove());
    F.cont.remove();
    prov.classList.remove('kf-prov', 'kf-ambi-on', 'kf-L-basic', 'kf-L-soft', 'kf-L-cont', 'kf-covered');
    F = null;
  }

  // новый источник: полосы неизвестны, начинаем заново
  function onNewSource() {
    if (!F) return;
    Object.assign(F, { bars: { t: 0, l: 0 }, hist: [], pend: null, cors: false, sampled: false, ambT: 0, grid: null, statT: 0, sampT: 0 });
    F.soft.t = 0;
    F.ad.t = 0;
    resetMo();
    if (F.gpu) F.gpu.fresh = true;
    safe(refresh);
  }

  // перемотка: дальше как после склейки. На паузе один раз обновляем все слои
  function onStill() {
    if (!F) return;
    const now = performance.now();
    F.cutAt = now;
    F.ad.fastUntil = now + 600;
    resetMo();
    if (F.gpu) F.gpu.fresh = true;
    if (!F.video.paused) { F.cutAt = 0; safe(() => cutNow(now)); return; }
    if (!S.ambi || document.hidden) return;
    safe(() => {
      const L = layers();
      if (sample()) {
        if (!F.cors) {
          try {
            const img = sCtx.getImageData(0, 0, sCv.width, sCv.height);
            statStep(img.data, sCv.width, sCv.height, now, true);
          } catch (e) { /* CORS *∕ }
        }
        applyLook();
        if (L.basic) drawAmbi(now, true);
        if (L.soft) drawSoft(now, true);
        applyLook(now);
      }
      if (L.cont) contTick(true);
    });
  }

  const safe = (fn) => { try { fn(); } catch (e) { /* молча: фильм должен играть *∕ } };

  // ======================================================================
  // Геометрия: где кадр и где содержимое без вшитых полос (в координатах provider)
  // ======================================================================
  function geom(scale) {
    const { video: v, prov, bars } = F;
    if (!v.videoWidth || !v.videoHeight) return null;
    const pw = prov.clientWidth, ph = prov.clientHeight;
    const ew = v.offsetWidth, eh = v.offsetHeight;
    if (!pw || !ph || !ew || !eh) return null;
    const ar = v.videoWidth / v.videoHeight;
    // object-fit: contain
    const fw = ew / eh > ar ? eh * ar : ew;
    const fh = ew / eh > ar ? eh : ew / ar;
    const cw = fw * (1 - 2 * bars.l), ch = fh * (1 - 2 * bars.t);
    return {
      pw, ph, cw, ch,
      cx: v.offsetLeft + ew / 2, cy: v.offsetTop + eh / 2,
      w: cw * scale, h: ch * scale,
    };
  }

  function targetScale() {
    if (!S.zoom || !F) return 1;
    const g = geom(1);
    if (!g) return 1;
    const cover = Math.max(g.pw / g.cw, g.ph / g.ch);
    let s = cover;
    if (S.mode === 'bars') {
      // заполняем, но с каждой стороны отрезаем не больше maxCrop
      const keep = 1 - S.maxCrop / 100;
      s = Math.min(cover, g.pw / (g.cw * keep), g.ph / (g.ch * keep));
    }
    s = Math.max(1, s) * S.extra / 100;
    return Math.round(Math.min(4, s) * 1000) / 1000;
  }

  // ======================================================================
  // Зум: transform только у <video>; vx читает его прямоугольник и следует сам
  // ======================================================================
  function applyZoom() {
    if (!F) return;
    const s = targetScale();
    if (s === F.scale) return;
    F.scale = s;
    F.video.style.transform = s === 1 ? '' : `scale(${s})`;
    applyClip();   // шов зависит от того, доходит ли кадр до края плеера
    kickVx();
  }

  // вшитые полосы — пиксели самого видео, подсветка под ними не видна.
  // Срезаем их clip-path у <video> и у холстов vx/плавности, тогда подсветка заходит и туда.
  // Мягкий шов: у верхней и нижней кромки кадра (там, где он не доходит до края плеера) видео и холсты
  // плавно становятся прозрачными на полосе в seamW % высоты кадра, и сквозь неё проступает подсветка
  function applyClip() {
    if (!F) return;
    const { video: v, prov, bars } = F;
    const loaded = v.videoWidth > 0;
    const on = S.ambi && (bars.t > 0 || bars.l > 0) && loaded;
    prov.classList.toggle('kf-clip', on);
    let seam = false;
    if (loaded) {
      const ew = v.offsetWidth, eh = v.offsetHeight, ar = v.videoWidth / v.videoHeight;
      const fw = ew / eh > ar ? eh * ar : ew;
      const fh = ew / eh > ar ? eh : ew / ar;
      const t = (eh - fh) / 2 + bars.t * fh, l = (ew - fw) / 2 + bars.l * fw;
      if (on) v.style.clipPath = `inset(${t.toFixed(1)}px ${l.toFixed(1)}px)`;
      else v.style.clipPath = '';
      prov.style.setProperty('--kf-t', (bars.t * 100).toFixed(3) + '%');
      prov.style.setProperty('--kf-l', (bars.l * 100).toFixed(3) + '%');
      // мягкий шов: полоски высотой seamW % содержимого у верхней и нижней кромки кадра (там, где он не доходит до края плеера)
      F.seam.g = null;
      if (S.ambi && S.seam && S.seamW > 0 && eh > 0) {
        const V = vis();
        if (V && !V.full) {
          const f = S.seamW / 100 * V.g.h;              // в координатах плеера (с зумом)
          const top = V.y0 > 1.5 ? { x: V.x0, y: V.y0, w: V.x1 - V.x0, h: Math.min(f, V.y1 - V.y0) } : null;
          const bot = V.y1 < V.g.ph - 1.5 ? { x: V.x0, y: V.y1 - Math.min(f, V.y1 - V.y0), w: V.x1 - V.x0, h: Math.min(f, V.y1 - V.y0) } : null;
          if (top || bot) F.seam.g = [top, bot];
        }
      }
      seam = !!F.seam.g;
    } else {
      v.style.clipPath = '';
      F.seam.g = null;
    }
    v.style.maskImage = v.style.webkitMaskImage = '';
    prov.classList.toggle('kf-seam', seam);
    if (seam) {
      F.seam.g.forEach((r, i) => {
        const e = F.seam.el[i];
        e.style.display = r ? 'block' : 'none';
        if (r) Object.assign(e.style, { left: r.x + 'px', top: r.y + 'px', width: r.w + 'px', height: r.h + 'px' });
      });
      paintSeam();
    }
  }

  // содержимое полосок шва: то, что лежит под кромкой кадра (чёрный фон плеера, мягкий/базовый слой, продолжение кадра),
  // с прозрачностью 1 у края и 0 внутри. Итог как у прежней маски: видео·a + подсветка·(1 − a)
  function paintSeam(fromCont) {
    if (!F || !F.seam.g || !S.ambi) return;
    const L = layers();
    // холст WebGPU читается только в той же задаче, где в него рисовали: при «Продолжении» шов обновляет contRender
    if (L.cont && !fromCont) return;
    const pc = F.prov.classList;
    if (pc.contains('kf-covered')) return;
    const dpr = window.devicePixelRatio || 1;
    const pw = F.prov.clientWidth, ph = F.prov.clientHeight;
    // слой, его прямоугольник в координатах плеера
    const srcs = [];
    if (L.soft && F.soft.t) { const m = softBlur() * 2; srcs.push([F.soft.el, -m, -m, pw + 2 * m, ph + 2 * m]); }
    if (L.basic && F.ambT) { const m = S.blur * 2; srcs.push([F.canvas, -m, -m, pw + 2 * m, ph + 2 * m]); }
    if (L.cont && F.gpu && F.gpu.lastT) srcs.push([F.cont, 0, 0, pw, ph]);
    F.seam.g.forEach((r, i) => {
      if (!r) return;
      const c = F.seam.el[i], x = F.seam.cx[i];
      // по горизонтали как подсветка (1/4 пикселя экрана), по вертикали полностью: иначе градиент прозрачности ступенчатый
      const W = Math.max(8, Math.round(r.w * dpr / 4)), H = Math.max(4, Math.round(r.h * dpr));
      if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
      x.globalCompositeOperation = 'source-over';
      x.globalAlpha = 1;
      x.fillStyle = '#000';
      x.fillRect(0, 0, W, H);
      for (const [el, bx, by, bw, bh] of srcs) {
        if (!el.width || !el.height) continue;
        const kx = el.width / bw, ky = el.height / bh;
        try { x.drawImage(el, (r.x - bx) * kx, (r.y - by) * ky, r.w * kx, r.h * ky, 0, 0, W, H); } catch (e) { /* холст ещё пуст *∕ }
      }
      const gr = x.createLinearGradient(0, 0, 0, H);
      gr.addColorStop(i ? 1 : 0, 'rgba(0,0,0,1)');
      gr.addColorStop(i ? 0 : 1, 'rgba(0,0,0,0)');
      x.globalCompositeOperation = 'destination-in';
      x.fillStyle = gr;
      x.fillRect(0, 0, W, H);
      x.globalCompositeOperation = 'source-over';
    });
  }

  // во время анимации зума шлём resize каждый кадр, чтобы vx успевал и на паузе
  function kickVx() {
    F.kickUntil = performance.now() + 400;
    if (F.kickRaf) return;
    const cur = F;
    const step = () => {
      cur.kickRaf = 0;
      if (F !== cur) return;
      safe(() => cur.video.dispatchEvent(new Event('resize')));
      if (performance.now() < cur.kickUntil) cur.kickRaf = requestAnimationFrame(step);
    };
    cur.kickRaf = requestAnimationFrame(step);
  }

  // какие слои подсветки сейчас работают
  function layers() {
    const on = S.ambi;
    const contWant = on && S.cont;
    const cont = contWant && !!F && F.gpuState === 'ok';
    const soft = on && S.soft;
    // базовая: если оба новых режима выключены или продолжение недоступно (нет WebGPU / ещё запускается)
    const basic = on && ((!S.cont && !S.soft) || (contWant && !cont));
    return { contWant, cont, soft, basic };
  }

  const softBlur = () => Math.round(16 + S.blur * 1.2);

  // применить настройки к странице
  function refresh() {
    if (!F) return;
    applyZoom();
    applyClip();
    const L = layers();
    const pc = F.prov.classList;
    pc.toggle('kf-ambi-on', S.ambi);
    pc.toggle('kf-L-basic', L.basic);
    pc.toggle('kf-L-soft', L.soft);
    pc.toggle('kf-L-cont', L.cont);
    if (L.contWant && F.gpuState === 'off') initGpu();
    const box = (el, m) => Object.assign(el.style, {
      left: -m + 'px', top: -m + 'px',
      width: `calc(100% + ${2 * m}px)`, height: `calc(100% + ${2 * m}px)`,
    });
    box(F.canvas, S.blur * 2);
    box(F.soft.el, softBlur() * 2);
    F.soft.key = F.bkey = '';
    const V = vis();
    pc.toggle('kf-covered', !!V && V.full);
    if (!S.ambi) { F.ambT = 0; return; }
    const now = performance.now();
    if (F.sampled) {
      if (L.basic) drawAmbi(now, true);
      if (L.soft) drawSoft(now, true);
    }
    applyLook(now);
    if (L.cont) contTick(true);
  }

  // ======================================================================
  // «Под сцену»: яркость и насыщенность подсветки по содержимому кадра
  // ======================================================================
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

  // склейка: подсветка переходит к новой сцене вместе с фильмом. Зовёт оценка движения (motionStep, ~14 раз/с по данным GPU):
  // один образец кадра, сразу новая яркость «Под сцену» и новый мягкий слой, без перетекания. flow: быстрое движение, перетекаем за CUT_FADE
  function cutNow(now, flow = false) {
    if (!F || !S.ambi || document.hidden || F.video.paused) return;
    if (now - F.cutAt < CUT_GAP) { if (!flow || !F.cutWait) F.cutWait = flow ? 'flow' : 'cut'; return; }   // дорисует главный цикл
    F.cutWait = '';
    F.cutAt = now;
    F.ad.fastUntil = now + 600;
    const L = layers(), V = vis();
    if (!V || V.full) return;
    if (!sample()) { F.cutWait = flow ? 'flow' : 'cut'; return; }
    F.sampT = now;
    if (!F.cors) {
      try { statStep(sCtx.getImageData(0, 0, sCv.width, sCv.height).data, sCv.width, sCv.height, now, !flow); }
      catch (e) { F.cors = true; }
    }
    if (L.basic) drawAmbi(now, !flow);
    if (L.soft) drawSoft(now, !flow, CUT_FADE);
    applyLook(now);
  }

  function statStep(d, w, h, now, instant) {
    F.statT = now;
    const t0 = Math.min(Math.round(F.bars.t * h), (h >> 1) - 1);
    const y0 = t0, y1 = h - t0, ch = y1 - y0;
    if (ch < 4) return;
    const eh = Math.max(1, ch * 0.12), ew = w * 0.12;
    const grid = new Float32Array(27), gn = new Float32Array(9);
    const strip = [0, 0, 0, 0], sn = [0, 0, 0, 0];
    let sY = 0, sC = 0, n = 0;
    for (let y = y0; y < y1; y += 2) {
      const gy = Math.min(2, ((y - y0) * 3 / ch) | 0);
      const top = y - y0 < eh, bot = y1 - 1 - y < eh;
      for (let x = 0; x < w; x += 2) {
        const i = (y * w + x) * 4, r = d[i], g = d[i + 1], b = d[i + 2];
        const Y = (r * 54 + g * 183 + b * 19) >> 8;
        sY += Y; sC += Math.max(r, g, b) - Math.min(r, g, b); n++;
        const k = gy * 3 + Math.min(2, (x * 3 / w) | 0);
        grid[k * 3] += r; grid[k * 3 + 1] += g; grid[k * 3 + 2] += b; gn[k]++;
        if (top) { strip[0] += Y; sn[0]++; }
        if (bot) { strip[1] += Y; sn[1]++; }
        if (x < ew) { strip[2] += Y; sn[2]++; }
        if (w - 1 - x < ew) { strip[3] += Y; sn[3]++; }
      }
    }
    if (!n) return;
    for (let k = 0; k < 9; k++) for (let c = 0; c < 3; c++) grid[k * 3 + c] /= Math.max(1, gn[k]) * 255;
    const Y = sY / n / 255, C = sC / n / 255;
    // склейка: заметно сменилась раскладка цветов по кадру
    if (F.grid) {
      let diff = 0;
      for (let i = 0; i < 27; i++) diff += Math.abs(grid[i] - F.grid[i]);
      if (diff / 27 > 0.1 && now - F.cutAt > CUT_GAP + STAT_MS) { F.cutAt = now; F.softCut = true; F.ad.fastUntil = now + 600; }
    }
    F.grid = grid;
    // яркость краёв, которые видны рядом с пустыми полями
    const V = vis();
    let eS = 0, eN = 0;
    const side = V ? [V.y0 > 2, V.y1 < V.g.ph - 2, V.x0 > 2, V.x1 < V.g.pw - 2] : [true, true, false, false];
    for (let i = 0; i < 4; i++) if (side[i] && sn[i]) { eS += strip[i] / sn[i] / 255; eN++; }
    const Ye = eN ? eS / eN : Y;
    const ad = F.ad;
    // в тёмной сцене подсветка заметно тусклее; и никогда не ярче среднего по кадру
    const b = S.bright / 100;
    const dark = 0.3 + 0.7 * smooth(0.03, 0.3, Y);
    const cap = Ye * b > 0.005 ? 0.9 * Y / (Ye * b) : 1;
    ad.tg = Math.min(1, Math.max(0.12, Math.min(dark, cap)));
    // кислотные цвета чуть приглушаем
    ad.ts = 1 - 0.4 * smooth(0.15, 0.45, C);
    ad.Y = Y; ad.C = C;
    if (instant || !ad.t) { ad.g = ad.tg; ad.s = ad.ts; ad.Ys = Y; ad.t = now; }
  }

  function adaptTick(now) {
    const ad = F.ad;
    if (!ad.t) return;
    const dt = Math.min(1000, now - ad.t);
    const a = 1 - Math.exp(-dt / (now < ad.fastUntil ? ADAPT_TAU_CUT : ADAPT_TAU));
    ad.g += (ad.tg - ad.g) * a;
    ad.s += (ad.ts - ad.s) * a;
    ad.Ys += (ad.Y - ad.Ys) * a;
    ad.t = now;
  }

  // итоговые множители (с учётом переключателя «Под сцену»)
  const lookGain = () => (S.bright / 100) * (S.adapt ? F.ad.g : 1);
  const lookSat = () => (S.adapt ? F.ad.s : 1);
  const spillOn = () => S.spill && S.spillK > 0;
  // потолок яркости полос (гамма-яркость): «Под сцену» не даёт им стать заметно ярче среднего по кадру (запас 25 %)
  const spillCap = () => (S.adapt && F.ad.t ? Math.max(0.04, F.ad.Ys * 1.25 + 0.03) : 0);
  // насыщенность слоя: базовая × подстройка, но не серее 0,85
  const layerSat = (base) => Math.max(0.85, base * lookSat());

  // Итоговые картинки 2D-слоёв. До 2.4 размытие, насыщенность и яркость были CSS-свойствами слоя (filter: blur(64px) saturate(),
  // opacity с переходом .3 с, у мягкого слоя ещё переход прозрачности 1 с между двумя холстами). Переход идёт почти всегда, и
  // композитор каждые ~16 мс заново размывал слой во весь плеер: замер в полный экран на M4 — 59 кадров композиции/с вместо 27
  // и ~11 млн пикселей на кадр вместо 0 (видео шло отдельным слоем CoreAnimation без перерисовки). Теперь всё это делает
  // холст PAINT_W×N (ctx.filter на крошечной картинке), CSS только растягивает его билинейно. Перерисовка лишь при изменении:
  // перетекание мягкого слоя по кадрам видео (rVFC), яркость/насыщенность «Под сцену» шагом 0,01/0,04, базовый слой на тике.
  const q = (x, st) => Math.round(x / st) * st;
  function paintTo(cv, x, W, H, srcs, sigma, sat, g) {
    if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
    x.globalCompositeOperation = 'source-over';
    x.clearRect(0, 0, W, H);
    x.filter = `blur(${sigma.toFixed(2)}px) saturate(${sat.toFixed(2)})`;
    for (const [src, a] of srcs) { if (a <= 0) continue; x.globalAlpha = a; x.drawImage(src, 0, 0, W, H); }
    x.filter = 'none';
    x.globalAlpha = 1;
    // яркость (бывшая opacity слоя): умножаем альфу всей картинки
    x.globalCompositeOperation = 'destination-in';
    x.fillStyle = `rgba(0,0,0,${Math.max(0, Math.min(1, g)).toFixed(3)})`;
    x.fillRect(0, 0, W, H);
    x.globalCompositeOperation = 'source-over';
  }
  function paintSoft(now, force) {
    const sf = F.soft;
    if (!sf.t) return;
    if (!force && now - sf.pt < (sf.fadeAt ? (sf.fade < SOFT_FADE ? 0 : FADE_STEP_MS) : now < F.ad.fastUntil ? 100 : LOOK_STEP_MS)) return;
    const c0 = sf.cv[0];
    const W = PAINT_W, H = Math.max(2, Math.round(W * c0.height / c0.width));
    const p = sf.fadeAt ? Math.min(1, (now - sf.fadeAt) / sf.fade) : 1;
    if (p >= 1) sf.fadeAt = 0;
    const g = q(0.7 * lookGain(), 0.01), sat = q(layerSat(SAT.soft), 0.04), pq = q(p, 0.01);
    const key = `${pq}|${g}|${sat}|${sf.top}|${W}x${H}`;
    if (key === sf.key) return;
    sf.key = key;
    sf.pt = now;
    const cur = sf.top ? 1 : 0;   // новый кадр
    paintTo(sf.el, sf.ex, W, H, pq < 1 ? [[sf.cv[1 - cur], 1], [sf.cv[cur], pq]] : [[sf.cv[cur], 1]], softBlur() * W / sf.Wb, sat, g);
    if (F.seam.g) paintSeam();
  }
  function paintBasic() {
    if (!F.ambT) return;
    const A = F.acc;
    const W = PAINT_W, H = Math.max(2, Math.round(W * A.height / A.width));
    const g = q(lookGain(), 0.01), sat = q(layerSat(SAT.basic), 0.04);
    const key = `${F.ambT}|${g}|${sat}|${W}x${H}`;
    if (key === F.bkey) return;
    F.bkey = key;
    const V = vis();
    const Wb = V ? V.g.pw + 4 * S.blur : 1000;
    paintTo(F.canvas, F.cctx, W, H, [[A, 1]], S.blur * W / Wb, sat, g);
    if (F.seam.g) paintSeam();
  }
  function applyLook(now) {
    if (!F || !S.ambi) return;
    const L = layers();
    if (L.soft) paintSoft(now || performance.now());
    if (L.basic) paintBasic();
  }
  // перетекание мягкого слоя по кадрам видео: обновления совпадают с кадрами, лишних кадров композиции нет
  function paintHook(cur) {
    const v = cur.video;
    if (!v.requestVideoFrameCallback) return;
    const onVF = (now) => {
      if (F !== cur) return;
      cur.pvfc = v.requestVideoFrameCallback(onVF);
      if (S.ambi && cur.soft.fadeAt && !document.hidden) safe(() => paintSoft(now));
    };
    cur.pvfc = v.requestVideoFrameCallback(onVF);
  }

  // ======================================================================
  // Выборка кадра
  // ======================================================================
  function sample() {
    const v = F.video;
    if (v.readyState < 2 || !v.videoWidth) return false;
    const w = SAMPLE_W, h = Math.max(2, Math.round(w * v.videoHeight / v.videoWidth));
    if (sCv.width !== w || sCv.height !== h) { sCv.width = w; sCv.height = h; }
    sCtx.drawImage(v, 0, 0, w, h);
    F.sampled = true;
    return true;
  }

  // вшитые полосы в одном образце; null = «не знаю» (тёмная сцена, весь кадр чёрный)
  function detectBars(d, w, h) {
    const dark = (i) => d[i] * 54 + d[i + 1] * 183 + d[i + 2] * 19 < DARK * 256;
    const rowDark = (y) => {
      let n = 0;
      for (let x = 0, i = y * w * 4; x < w; x++, i += 4) if (dark(i)) n++;
      return n >= w * 0.98;
    };
    let top = 0;
    while (top < h && rowDark(top)) top++;
    if (top === h) return null;
    let bot = 0;
    while (rowDark(h - 1 - bot)) bot++;
    const y0 = top, y1 = h - bot;
    const colDark = (x) => {
      let n = 0;
      for (let y = y0; y < y1; y++) if (dark((y * w + x) * 4)) n++;
      return n >= (y1 - y0) * 0.98;
    };
    let lef = 0;
    while (lef < w && colDark(lef)) lef++;
    if (lef === w) return null;
    let rig = 0;
    while (colDark(w - 1 - rig)) rig++;
    // берём меньшую из двух сторон: так тёмный край сцены не сойдёт за полосу
    const t = Math.min(top, bot), l = Math.min(lef, rig);
    if (t > h * 0.3 || l > w * 0.3) return null;
    // слишком тёмное содержимое: полосам не верим
    let sum = 0, cnt = 0;
    for (let y = y0; y < y1; y += 2) {
      for (let x = l; x < w - l; x += 2) {
        const i = (y * w + x) * 4;
        sum += (d[i] * 54 + d[i + 1] * 183 + d[i + 2] * 19) >> 8; cnt++;
      }
    }
    if (!cnt || sum / cnt < 0.05 * 255) return null;
    // +0,6 строки запаса, чтобы не осталось тонкой чёрной линии.
    // Боковые полосы не ищем: в тёмных сценах края кадра легко принять за полосы
    return { t: t ? (t + 0.6) / h : 0, l: 0 };
  }

  function detectStep(now, img) {
    const d = detectBars(img.data, sCv.width, sCv.height);
    if (!d) return;
    F.hist.push({ at: now, ...d });
    F.hist = F.hist.filter((s) => now - s.at <= WINDOW_MS);
    if (F.hist.length < 4) return;
    const cand = { t: Math.min(...F.hist.map((s) => s.t)), l: Math.min(...F.hist.map((s) => s.l)) };
    const same = (a, b) => Math.abs(a.t - b.t) < 0.005 && Math.abs(a.l - b.l) < 0.005;
    if (same(cand, F.bars)) { F.pend = null; return; }
    if (!F.pend || !same(cand, F.pend)) { F.pend = { ...cand, since: now }; return; }
    if (now - F.pend.since >= STABLE_MS) {
      F.bars = { t: cand.t, l: cand.l };
      F.pend = null;
      applyZoom();
      applyClip();
    }
  }

  // ======================================================================
  // Подсветка: края кадра растягиваем в пустые поля, дальше размывает CSS
  // ======================================================================
  // содержимое на экране (rx, ry, g.w, g.h) и его видимая часть, обрезанная рамкой плеера
  function vis() {
    const g = geom(F.scale);
    if (!g) return null;
    const rx = g.cx - g.w / 2, ry = g.cy - g.h / 2;
    const x0 = Math.max(0, rx), x1 = Math.min(g.pw, rx + g.w);
    const y0 = Math.max(0, ry), y1 = Math.min(g.ph, ry + g.h);
    if (x1 - x0 < 2 || y1 - y0 < 2) return null;
    // full: кадр закрывает весь плеер, подсвечивать нечего
    return { g, rx, ry, x0, x1, y0, y1, full: x0 <= 1 && y0 <= 1 && x1 >= g.pw - 1 && y1 >= g.ph - 1 };
  }

  // «свет от ярких мест» для 2D-слоёв: смесь картинки с её же квадратом (multiply)
  // притушивает средние и тёмные тона, яркие места остаются. Холсты крошечные, это почти бесплатно
  function hiBoost(c) {
    if (!spillOn()) return;
    c.globalCompositeOperation = 'multiply';
    c.globalAlpha = 0.7 * S.spillK / 100;
    c.drawImage(c.canvas, 0, 0);
    c.globalAlpha = 1;
    c.globalCompositeOperation = 'source-over';
  }

  function drawAmbi(now, instant) {
    const V = vis();
    if (!V || V.full) return;
    const { g, rx, ry, x0, x1, y0, y1 } = V;
    const { acc: canvas, ctx, tmp, tctx, bars } = F;

    const m = S.blur * 2;
    const AW = AMBI_W, AH = Math.max(2, Math.round(AW * (g.ph + 2 * m) / (g.pw + 2 * m)));
    if (canvas.width !== AW || canvas.height !== AH) {
      canvas.width = tmp.width = AW; canvas.height = tmp.height = AH;
      instant = true;
    }
    const k = AW / (g.pw + 2 * m);
    const D = { x: (x0 + m) * k, y: (y0 + m) * k, w: (x1 - x0) * k, h: (y1 - y0) * k };

    // видимая часть содержимого в кадре-образце
    const sw = sCv.width, sh = sCv.height;
    const cx0 = bars.l * sw, cy0 = bars.t * sh, cW = sw * (1 - 2 * bars.l), cH = sh * (1 - 2 * bars.t);
    const su = cx0 + (x0 - rx) / g.w * cW, sv = cy0 + (y0 - ry) / g.h * cH;
    const sW = (x1 - x0) / g.w * cW, sH = (y1 - y0) / g.h * cH;
    const e = 0.12;   // толщина края, который растягиваем
    const put = (a, b, c, dd, X, Y, W, H) => { if (W > 0.3 && H > 0.3) tctx.drawImage(sCv, a, b, c, dd, X, Y, W, H); };

    put(su, sv, sW, sH, 0, 0, AW, AH);                                                   // фон и углы
    put(su, sv, sW, sH * e, D.x, 0, D.w, D.y);                                           // верх
    put(su, sv + sH * (1 - e), sW, sH * e, D.x, D.y + D.h, D.w, AH - D.y - D.h);         // низ
    put(su, sv, sW * e, sH, 0, D.y, D.x, D.h);                                           // лево
    put(su + sW * (1 - e), sv, sW * e, sH, D.x + D.w, D.y, AW - D.x - D.w, D.h);          // право
    put(su, sv, sW, sH, D.x, D.y, D.w, D.h);                                             // сам кадр (под видео)
    hiBoost(tctx);

    // плавность во времени: подмешиваем новый кадр к старому (EMA)
    const dt = now - F.ambT;
    ctx.globalAlpha = instant || !F.ambT ? 1 : 1 - Math.exp(-dt / AMBI_TAU);
    ctx.drawImage(tmp, 0, 0);
    ctx.globalAlpha = 1;
    F.ambT = now;
    paintBasic();
    F.canvas.style.visibility = 'visible';
  }

  // ======================================================================
  // Мягкая подсветка (как YouTube): весь кадр, растянутый «на покрытие», сильно размытый.
  // Обновляется редко; два холста, верхний плавно проявляется/гаснет (перетекание без провала яркости)
  // ======================================================================
  function drawSoft(now, instant, fade = SOFT_FADE) {
    const V = vis();
    if (!V || V.full || !F.sampled) return;
    const sf = F.soft, m = softBlur() * 2;
    const Wb = V.g.pw + 2 * m, Hb = V.g.ph + 2 * m;
    sf.Wb = Wb;
    const SW = SOFT_W, SH = Math.max(2, Math.min(96, Math.round(SW * Hb / Wb)));
    const [c0, c1] = sf.cv;
    if (c0.width !== SW || c0.height !== SH) { c0.width = c1.width = SW; c0.height = c1.height = SH; instant = true; }
    // сцена почти не изменилась: не перерисовываем и не запускаем перетекание (каждое обновление слоя стоит пересборки экрана)
    if (!instant && sf.t && sf.grid && F.grid && sf.grid !== F.grid) {
      let d = 0;
      for (let i = 0; i < 27; i++) d += Math.abs(F.grid[i] - sf.grid[i]);
      if (d / 27 < SOFT_SAME) { sf.t = now; return; }
    }
    // содержимое в кадре-образце, без вшитых полос
    const sw = sCv.width, sh = sCv.height;
    const l = F.bars.l * sw, t = F.bars.t * sh, cW = sw - 2 * l, cH = sh - 2 * t;
    const a = V.g.w / V.g.h;
    const dw = Math.max(Wb, Hb * a) * 1.04, dh = dw / a;
    const kx = SW / Wb, ky = SH / Hb;
    const X = (Wb - dw) / 2 * kx, Y = (Hb - dh) / 2 * ky, W = dw * kx, H = dh * ky;
    const draw = (i) => {
      const c = sf.cx[i];
      c.fillStyle = '#000';
      c.fillRect(0, 0, SW, SH);
      c.drawImage(sCv, l, t, cW, cH, X, Y, W, H);
      hiBoost(c);
    };
    if (instant || !sf.t) {
      draw(0); draw(1);
      sf.fadeAt = 0;
    } else {
      // рисуем в старый холст, он становится новым и проявляется за SOFT_FADE (см. paintSoft)
      draw(sf.top ? 0 : 1);
      sf.top = !sf.top;
      sf.fadeAt = now;
      sf.fade = fade;
    }
    sf.t = now;
    sf.grid = F.grid;
    sf.key = '';
    paintSoft(now, true);
    sf.el.style.visibility = 'visible';
  }

  // ======================================================================
  // Движение камеры в полосах: общий сдвиг между соседними крошечными кадрами яркости
  // (96×48, их отдаёт GPU вместе с продолжением). Дальняя часть продолжения смещается вдоль движения
  // и плавно возвращается на место, когда камера останавливается (см. flowTick и WGSL_FINAL)
  // ======================================================================
  function newMo() {
    return { m: [0, 0], O: [0, 0], prev: null, pmt: 0, issueMt: -1, t: 0, wall: 0, conf: 0, hl: 0, state: '', mads: [0, 0] };
  }
  function resetMo() {
    if (!F) return;
    const mo = F.mo;
    mo.m = [0, 0]; mo.O = [0, 0]; mo.prev = null; mo.issueMt = -1; mo.conf = 0; mo.state = ''; mo.mads = [0, 0];
  }

  const MCW = MOT_W >> 1, MCH = MOT_H >> 1;
  const mA = new Uint8Array(MCW * MCH), mB = new Uint8Array(MCW * MCH);
  const down2 = (a, o) => {
    for (let y = 0; y < MCH; y++) {
      for (let x = 0, i = 2 * y * MOT_W; x < MCW; x++, i += 2) o[y * MCW + x] = (a[i] + a[i + 1] + a[i + MOT_W] + a[i + MOT_W + 1] + 2) >> 2;
    }
  };
  // кривая ярких мест (как в WGSL_FINAL) в зависимости от гамма-яркости 0..255
  const HL_LUT = new Float32Array(256);
  for (let i = 0; i < 256; i++) HL_LUT[i] = smooth(0.08, 0.5, Math.pow(i / 255, 2.2));

  // сдвиг содержимого a→b: b(x, y) ≈ a(x−dx, y−dy). Грубый перебор по 48×24, уточнение ±1 и парабола
  function estimateShift(a, b) {
    down2(a, mA); down2(b, mB);
    const RX = 4, RY = 3, nC = (MCW - 2 * RX) * (MCH - 2 * RY);
    let best = 1e12, bx = 0, by = 0, sum = 0, n = 0;
    for (let dy = -RY; dy <= RY; dy++) {
      for (let dx = -RX; dx <= RX; dx++) {
        let sad = 0;
        for (let y = RY; y < MCH - RY; y++) {
          let i = y * MCW + RX, j = (y - dy) * MCW + RX - dx;
          for (let x = RX; x < MCW - RX; x++, i++, j++) sad += Math.abs(mB[i] - mA[j]);
        }
        sum += sad; n++;
        const adj = sad * (1 + 0.003 * (Math.abs(dx) + Math.abs(dy)));   // при равенстве — к покою
        if (adj < best) { best = adj; bx = dx; by = dy; }
      }
    }
    const meanC = sum / n / nC;
    const FX = 10, FY = 8, nF = (MOT_W - 2 * FX) * (MOT_H - 2 * FY), memo = new Map();
    const sadAt = (dx, dy) => {
      const key = dx * 64 + dy;
      let v = memo.get(key);
      if (v === undefined) {
        let sad = 0;
        for (let y = FY; y < MOT_H - FY; y++) {
          let i = y * MOT_W + FX, j = (y - dy) * MOT_W + FX - dx;
          for (let x = FX; x < MOT_W - FX; x++, i++, j++) sad += Math.abs(b[i] - a[j]);
        }
        v = sad / nF;
        memo.set(key, v);
      }
      return v;
    };
    const cx = 2 * bx, cy = 2 * by;
    let fb = 1e9, fx = cx, fy = cy;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const v = sadAt(cx + dx, cy + dy);
      if (v < fb) { fb = v; fx = cx + dx; fy = cy + dy; }
    }
    const par = (m, c, p) => { const d = m - 2 * c + p; return d > 1e-6 ? Math.max(-0.5, Math.min(0.5, 0.5 * (m - p) / d)) : 0; };
    const sx = fx + par(sadAt(fx - 1, fy), fb, sadAt(fx + 1, fy));
    const sy = fy + par(sadAt(fx, fy - 1), fb, sadAt(fx, fy + 1));
    // текстура: средний горизонтальный градиент (плоский кадр → оценка бессмысленна)
    let tex = 0, avg = 0;
    for (let y = FY; y < MOT_H - FY; y += 2) for (let x = FX; x < MOT_W - FX; x += 2) { tex += Math.abs(b[y * MOT_W + x + 1] - b[y * MOT_W + x]); avg += b[y * MOT_W + x]; }
    const nT = ((MOT_H - 2 * FY) >> 1) * ((MOT_W - 2 * FX) >> 1);
    tex /= nT; avg /= nT;
    return { sx, sy, mad: fb, conf: meanC > 0 ? 1 - (best / nC) / meanC : 0, tex, avg, edge: Math.abs(bx) === RX || Math.abs(by) === RY };
  }

  function motionStep(img, mt) {
    const mo = F.mo, now = performance.now();
    // яркие места у кромок кадра (для панели): 8 блоков вдоль верха и низа, 4 вдоль боков
    let hl = 0;
    const blk = (x0, x1, y0, y1) => {
      let sm = 0;
      for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) sm += HL_LUT[img[y * MOT_W + x]];
      hl = Math.max(hl, sm / ((x1 - x0) * (y1 - y0)));
    };
    for (let k = 0; k < 8; k++) { blk(k * 12, k * 12 + 12, 0, 4); blk(k * 12, k * 12 + 12, MOT_H - 4, MOT_H); }
    for (let k = 0; k < 4; k++) { blk(0, 4, k * 12, k * 12 + 12); blk(MOT_W - 4, MOT_W, k * 12, k * 12 + 12); }
    mo.hl += (hl - mo.hl) * 0.3;

    const prev = mo.prev, dtm = mt - mo.pmt, dtw = Math.min(0.5, mo.wall ? (now - mo.wall) / 1000 : 0.1);
    mo.prev = img; mo.pmt = mt; mo.wall = now;
    const rate = F.video.playbackRate || 1;
    let meas = null;
    mo.state = '';
    if (prev && dtm > 0.03 && dtm < 0.4) {
      const e = estimateShift(prev, img);
      mo.conf = e.conf;
      // склейка: никакой сдвиг не совмещает кадры (на настоящем фильме уверенность 0,04–0,21 против 0,53+ внутри сцены),
      // и разница заметна относительно яркости кадра: так ловятся и тёмные сцены. Быстрое движение (бой, погоня) даёт то же самое, но подряд,
      // а склейка — одиночный всплеск: разница в 1,5 раза больше двух предыдущих. Подряд — полосы перетекают за CUT_FADE.
      // Tears of Steel и Sintel целиком: склейки резко 238 из 249, движение резко 138 вместо 666
      const jump = e.conf < 0.35 && e.mad > Math.max(2.5, 0.2 * e.avg), lone = e.mad > 1.5 * Math.max(mo.mads[0], mo.mads[1]);
      mo.mads = [mo.mads[1], e.mad];
      if (jump && lone) {
        mo.m = [0, 0]; mo.O = [0, 0]; mo.state = 'cut';
        cutNow(now);
      } else if (jump) {
        mo.state = 'weak';
        cutNow(now, true);
      } else if (e.conf >= 0.3 && e.tex >= 1.2 && !e.edge) {
        meas = [e.sx / MOT_W / dtm * rate, e.sy / MOT_H / dtm * rate];
      } else mo.state = 'weak';
    }
    if (!S.motion) return;
    if (meas) {
      const a = 1 - Math.exp(-dtw / MOT_TAU);
      mo.m[0] += (meas[0] - mo.m[0]) * a;
      mo.m[1] += (meas[1] - mo.m[1]) * a;
    } else {
      const k = Math.exp(-dtw / 0.5);
      mo.m[0] *= k; mo.m[1] *= k;
    }
  }

  // смещение продолжения: утекающий интегратор скорости (с мёртвой зоной), на паузе и без движения → 0
  function flowTick(now) {
    const mo = F.mo, dt = mo.t ? Math.min(0.1, (now - mo.t) / 1000) : 0;
    mo.t = now;
    if (!S.motion || F.video.paused) { mo.O = [0, 0]; if (F.video.paused) mo.m = [0, 0]; return; }
    const k = Math.exp(-dt / FLOW_TAU);
    for (let i = 0; i < 2; i++) {
      const m = mo.m[i], dz = Math.max(0, Math.abs(m) - 0.015) * Math.sign(m);
      mo.O[i] = Math.max(-FLOW_MAX, Math.min(FLOW_MAX, mo.O[i] * k + dz * FLOW_K * dt));
    }
  }

  const uiOpen = () => !!ui && ui.pop.classList.contains('open');

  // ======================================================================
  // Продолжение кадра (WebGPU): кадр → текстура ~480 px с мип-цепочкой,
  // снаружи кадра зеркальное продолжение, размытие растёт с расстоянием (LOD), к краям затухает
  // ======================================================================
  const WGSL_VS = `
@vertex fn vs(@builtin(vertex_index) i: u32) -> @builtin(position) vec4f {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return vec4f(p * 2.0 - 1.0, 0.0, 1.0);
}
`;
  // кадр видео (содержимое без вшитых полос) → уровень 0, в линейном свете, 4 отсчёта против ряби
  const WGSL_SRC = WGSL_VS + `
struct SU { crop: vec4f, dst: vec4f }
@group(0) @binding(0) var vt: texture_external;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var<uniform> su: SU;
fn lin(c: vec3f) -> vec3f { return pow(max(c, vec3f(0.0)), vec3f(2.2)); }
fn tapv(uv: vec2f) -> vec3f {
  return lin(textureSampleBaseClampToEdge(vt, smp, su.crop.xy + clamp(uv, vec2f(0.0), vec2f(1.0)) * su.crop.zw).rgb);
}
@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let uv = p.xy / su.dst.xy;
  let q = 0.25 / su.dst.xy;
  let c = tapv(uv + vec2f(-q.x, -q.y)) + tapv(uv + vec2f(q.x, -q.y)) + tapv(uv + vec2f(-q.x, q.y)) + tapv(uv + q);
  return vec4f(c * 0.25, 1.0);
}
`;
  // уровень L из уровня L-1: среднее 2×2 (билинейная выборка в центре)
  const WGSL_DOWN = WGSL_VS + `
@group(0) @binding(0) var lt: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let dst = vec2f(max(textureDimensions(lt) / 2u, vec2u(1u)));
  return textureSampleLevel(lt, smp, p.xy / dst, 0.0);
}
`;
  // крошечный кадр яркости (гамма) для оценки движения: 4 отсчёта уровня 1 на пиксель
  const WGSL_MOT = WGSL_VS + `
@group(0) @binding(0) var mt: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
fn ly(uv: vec2f) -> f32 {
  return dot(textureSampleLevel(mt, smp, uv, 1.0).rgb, vec3f(0.2126, 0.7152, 0.0722));
}
@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let dst = vec2f(${MOT_W}.0, ${MOT_H}.0);
  let uv = p.xy / dst;
  let q = 0.25 / dst;
  let y = 0.25 * (ly(uv + vec2f(-q.x, -q.y)) + ly(uv + vec2f(q.x, -q.y)) + ly(uv + vec2f(-q.x, q.y)) + ly(uv + q));
  return vec4f(pow(clamp(y, 0.0, 1.0), 1.0 / 2.2), 0.0, 0.0, 1.0);
}
`;
  // итог: снаружи кадра — зеркальное продолжение, LOD растёт с расстоянием, к краям плеера затухание.
  // Свет от ярких мест: размытая энергия ярких мест у кромки, спадает с расстоянием.
  // Движение: выборка смещается вдоль движения камеры тем сильнее, чем дальше от кадра
  const WGSL_FINAL = WGSL_VS + `
struct FU {
  canvas: vec2f, rpos: vec2f, rsize: vec2f, src: vec2f,
  lodK: f32, lodB: f32, maxLod: f32, fall: f32,
  gain: f32, sat: f32, spill: f32, cap: f32,
  flow: vec2f, pad0: f32, pad1: f32,
}
@group(0) @binding(0) var mt: texture_2d<f32>;
@group(0) @binding(1) var smp: sampler;
@group(0) @binding(2) var<uniform> u: FU;
fn mir(x: f32) -> f32 {
  let t = abs(x);
  let f = t - 2.0 * floor(t * 0.5);
  return select(f, 2.0 - f, f > 1.0);
}
fn tap(uv: vec2f, lod: f32) -> vec3f {
  return textureSampleLevel(mt, smp, vec2f(mir(uv.x), mir(uv.y)), lod).rgb;
}
fn lum(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn hl(uv: vec2f, lod: f32) -> vec3f {
  let c = tap(uv, lod);
  return c * smoothstep(0.08, 0.5, lum(c));
}
@fragment fn fs(@builtin(position) p: vec4f) -> @location(0) vec4f {
  let uv0 = (p.xy - u.rpos) / u.rsize;
  let o = max(max(-uv0, uv0 - vec2f(1.0)), vec2f(0.0));
  let d = length(o * u.src);
  let uv = uv0 - u.flow * smoothstep(0.0, 36.0, d);
  let lod = clamp(u.lodB + log2(1.0 + d * u.lodK), 0.0, u.maxLod);
  let r = 0.6 * exp2(lod) / u.src;
  var c = 0.25 * (tap(uv + vec2f(r.x, 0.35 * r.y), lod) + tap(uv + vec2f(-0.35 * r.x, r.y), lod)
                + tap(uv + vec2f(-r.x, -0.35 * r.y), lod) + tap(uv + vec2f(0.35 * r.x, -r.y), lod));
  if (u.spill > 0.0) {
    // тёмные места почти не светят
    c = c * mix(1.0, 0.25 + 0.75 * smoothstep(0.01, 0.3, lum(c)), 0.6 * u.spill);
    if (d > 0.0) {
      // окно размытия растёт с расстоянием и прижато к кромке изнутри кадра;
      // мягкий порог по яркости берём от уже размытых отсчётов (цепочка и так есть, лишних проходов нет)
      let ls = clamp(2.0 + log2(1.0 + d / 6.0), 2.0, u.maxLod);
      let ed = clamp(uv0, vec2f(0.0), vec2f(1.0));
      let hr = 0.5 * exp2(ls) / u.src;
      let inward = select(vec2f(0.0), sign(vec2f(0.5) - ed), o > vec2f(0.0));
      let ec = clamp(ed + inward * hr, vec2f(0.0), vec2f(1.0));
      let em = 0.5 * (hl(ec + vec2f(0.5 * hr.x, 0.2 * hr.y), ls) + hl(ec - vec2f(0.5 * hr.x, 0.2 * hr.y), ls));
      let lam = 0.09 * max(u.src.x, u.src.y);
      let s = em * (u.spill * 1.4 * exp(-d / lam));
      // у самой кромки свет не складываем с зеркалом (иначе ступенька), дальше добавляем
      c = max(c, s) + 0.25 * smoothstep(0.0, 12.0, d) * min(c, s);
    }
  }
  let gl = max(u.rpos, vec2f(1.0));
  let gh = max(u.canvas - u.rpos - u.rsize, vec2f(1.0));
  let q = max(max((u.rpos - p.xy) / gl, (p.xy - u.rpos - u.rsize) / gh), vec2f(0.0));
  let dn = min(length(q), 1.0);
  let y = lum(c);
  let cs = max(mix(vec3f(y), c, u.sat), vec3f(0.0));
  let near = min(1.0, u.gain * 1.35);
  let g = mix(near, u.gain, smoothstep(0.0, 0.25, dn)) * (1.0 - 0.35 * u.fall * dn);
  let a = 1.0 - u.fall * smoothstep(0.0, 1.0, dn);
  var e = min(pow(cs, vec3f(1.0 / 2.2)) * g, vec3f(1.0));
  if (u.cap > 0.0) {
    // «Под сцену»: мягкий потолок яркости полос, не выше среднего по кадру
    e = e / pow(1.0 + pow(lum(e) / u.cap, 4.0), 0.25);
  }
  return vec4f(e * a, a);
}
`;

  function gpuDestroy(f) {
    const G = f.gpu;
    f.gpu = null;
    if (!G) return;
    try { G.ctx.unconfigure(); } catch (e) { /* молча *∕ }
    try { G.device.destroy(); } catch (e) { /* молча *∕ }
  }

  // устройство пропало уже после запуска (сон, сброс видеокарты, упал процесс GPU): пока работает запасной слой, пробуем снова через
  // 2, 10, 30, 120, 300 секунд. Если WebGPU не было с самого начала, не пробуем
  const GPU_AGAIN = [2, 10, 30, 120, 300];
  function gpuAgain(cur) {
    const now = performance.now();
    if (now - cur.gpuLostT > 600000) cur.gpuTry = 0;
    if (!cur.gpuHad || cur.gpuTry >= GPU_AGAIN.length) { cur.gpuState = 'fail'; return; }
    cur.gpuLostT = now;
    cur.gpuState = 'wait';
    setTimeout(() => {
      if (F !== cur || cur.gpuState !== 'wait') return;
      cur.gpuState = 'off';                           // дальше refresh запустит сам, если «Продолжение» включено
      safe(refresh);
    }, GPU_AGAIN[cur.gpuTry++] * 1000);
  }

  function initGpu() {
    const cur = F;
    cur.gpuState = 'init';
    (async () => {
      if (!navigator.gpu) throw new Error('no webgpu');
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) throw new Error('no adapter');
      const ts = adapter.features.has('timestamp-query');
      const device = await adapter.requestDevice({ requiredFeatures: ts ? ['timestamp-query'] : [] });
      if (F !== cur) { device.destroy(); return; }
      device.addEventListener('uncapturederror', (e) => e.preventDefault());
      const ctx = cur.cont.getContext('webgpu');
      const format = navigator.gpu.getPreferredCanvasFormat();
      ctx.configure({ device, format, alphaMode: 'premultiplied' });
      const mod = (code) => device.createShaderModule({ code });
      const mSrc = mod(WGSL_SRC), mDown = mod(WGSL_DOWN), mFin = mod(WGSL_FINAL), mMot = mod(WGSL_MOT);
      const T = 'rgba16float';
      const pipe = (m, fmt, blend) => device.createRenderPipelineAsync({
        layout: 'auto',
        vertex: { module: m, entryPoint: 'vs' },
        fragment: { module: m, entryPoint: 'fs', targets: [blend ? { format: fmt, blend } : { format: fmt }] },
        primitive: { topology: 'triangle-list' },
      });
      const emaBlend = { srcFactor: 'constant', dstFactor: 'one-minus-constant', operation: 'add' };
      const [pSrc, pDown, pEma, pFin, pMot] = await Promise.all([
        pipe(mSrc, T), pipe(mDown, T), pipe(mDown, T, { color: emaBlend, alpha: emaBlend }), pipe(mFin, format),
        pipe(mMot, 'r8unorm'),
      ]);
      if (F !== cur) { device.destroy(); return; }
      const G = {
        device, ctx, format, pSrc, pDown, pEma, pFin, pMot,
        smp: device.createSampler({ magFilter: 'linear', minFilter: 'linear', mipmapFilter: 'linear' }),
        srcU: device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
        finU: device.createBuffer({ size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
        srcA: new Float32Array(8), finA: new Float32Array(20),
        motTex: null,
        motBuf: device.createBuffer({ size: 256 * MOT_H, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }),
        motBusy: false,
        tex: null, fresh: true, lastT: 0, frames: 0,
        ts, tsBusy: false, gpuMs: 0, cpuMs: 0, fps: 0, fpsN: 0, fpsT: performance.now(),
      };
      if (ts) {
        G.qs = device.createQuerySet({ type: 'timestamp', count: 2 });
        G.qRes = device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
        G.qRead = device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
      }
      G.motTex = device.createTexture({ size: [MOT_W, MOT_H], format: 'r8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
      G.motView = G.motTex.createView();
      cur.gpu = G;
      cur.gpuState = 'ok';
      cur.gpuHad = true;
      device.lost.then(() => {
        if (cur.gpu !== G) return;   // уничтожили сами
        cur.gpu = null;
        if (F !== cur) return;
        gpuAgain(cur);
        safe(refresh);
      });
      if (F === cur) safe(refresh);
    })().catch(() => {
      if (F !== cur) return;
      gpuDestroy(cur);
      gpuAgain(cur);
      safe(refresh);
    });
  }

  // текстура-источник с мип-цепочкой под пропорции содержимого
  function gpuTex(G, W, H) {
    if (G.tex) G.tex.destroy();
    const levels = Math.floor(Math.log2(Math.max(W, H))) + 1;
    const tex = G.device.createTexture({
      size: [W, H], format: 'rgba16float', mipLevelCount: levels,
      usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT,
    });
    const lv = [];
    for (let i = 0; i < levels; i++) lv.push(tex.createView({ baseMipLevel: i, mipLevelCount: 1 }));
    const dl = G.pDown.getBindGroupLayout(0), el = G.pEma.getBindGroupLayout(0);
    const down = [null];
    for (let i = 1; i < levels; i++) {
      down.push(G.device.createBindGroup({
        layout: i === 2 ? el : dl,
        entries: [{ binding: 0, resource: lv[i - 1] }, { binding: 1, resource: G.smp }],
      }));
    }
    const motBg = G.device.createBindGroup({
      layout: G.pMot.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: tex.createView() }, { binding: 1, resource: G.smp }],
    });
    const fin = G.device.createBindGroup({
      layout: G.pFin.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: tex.createView() }, { binding: 1, resource: G.smp }, { binding: 2, resource: { buffer: G.finU } }],
    });
    Object.assign(G, { tex, W, H, levels, lv, down, fin, fresh: true, motBg });
  }

  function contTick(force) {
    if (!F || !F.gpu || document.hidden || !layers().cont) return;
    const now = performance.now();
    if (!force && now - F.contT < 1000 / CONT_FPS - 3) return;
    F.contT = now;
    contRender(now);
  }

  function contRender(now) {
    const G = F.gpu, v = F.video, cv = F.cont;
    if (v.readyState < 2 || !v.videoWidth) return;
    const V = vis();
    if (!V || V.full) return;
    const t0 = performance.now();
    const { g } = V;
    const dpr = window.devicePixelRatio || 1;
    const cw = Math.max(8, Math.min(2048, Math.round(g.pw * dpr / 4)));
    const ch = Math.max(8, Math.min(2048, Math.round(g.ph * dpr / 4)));
    if (cv.width !== cw || cv.height !== ch) { cv.width = cw; cv.height = ch; }
    const { l: bl, t: bt } = F.bars;
    const ar = (v.videoWidth * (1 - 2 * bl)) / (v.videoHeight * (1 - 2 * bt));
    const W = ar >= 1 ? CONT_SRC : Math.max(8, Math.round(CONT_SRC * ar));
    const H = ar >= 1 ? Math.max(8, Math.round(CONT_SRC / ar)) : CONT_SRC;
    if (!G.tex || G.W !== W || G.H !== H) gpuTex(G, W, H);
    const ext = G.device.importExternalTexture({ source: v });

    const spillA = spillOn();
    const mo = F.mo;
    flowTick(now);
    G.srcA.set([bl, bt, 1 - 2 * bl, 1 - 2 * bt, W, H, 0, 0]);
    G.device.queue.writeBuffer(G.srcU, 0, G.srcA);
    const kx = cw / g.pw, ky = ch / g.ph;
    G.finA.set([
      cw, ch, V.rx * kx, V.ry * ky, g.w * kx, g.h * ky, W, H,
      0.6 * S.blur / 50, 0, G.levels - 1, S.fall / 100,
      lookGain(), layerSat(SAT.cont), spillA ? S.spillK / 100 : 0, spillA ? spillCap() : 0,
      mo.O[0], mo.O[1], 0, 0,
    ]);
    G.device.queue.writeBuffer(G.finU, 0, G.finA);

    // дальние зоны сглаживаем во времени: уровень 2 смешивается с прошлым (уровни выше считаются из него)
    const ema = G.fresh || F.cutAt > G.lastT ? 1 : 1 - Math.exp(-(now - G.lastT) / CONT_EMA_TAU);
    G.fresh = false;
    G.lastT = now;
    // крошечный кадр яркости для оценки движения и поиска склеек (и для панели): не чаще раза в MOT_DT секунд видео
    const mt = F.mt || v.currentTime;
    const wantMot = !v.paused && !G.motBusy
      && (mt - mo.issueMt >= MOT_DT || mt < mo.issueMt);
    if (wantMot) mo.issueMt = mt;

    const timed = G.ts && !G.tsBusy && G.frames % 15 === 0;
    G.frames++;
    const enc = G.device.createCommandEncoder();
    const pass = (view, pipeline, bg, load, tw, blendK) => {
      const desc = { colorAttachments: [{ view, loadOp: load ? 'load' : 'clear', storeOp: 'store', clearValue: [0, 0, 0, 0] }] };
      if (tw) desc.timestampWrites = tw;
      const p = enc.beginRenderPass(desc);
      p.setPipeline(pipeline);
      p.setBindGroup(0, bg);
      if (blendK != null) p.setBlendConstant([blendK, blendK, blendK, blendK]);
      p.draw(3);
      p.end();
    };
    const srcBg = G.device.createBindGroup({
      layout: G.pSrc.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: ext }, { binding: 1, resource: G.smp }, { binding: 2, resource: { buffer: G.srcU } }],
    });
    pass(G.lv[0], G.pSrc, srcBg, false, timed ? { querySet: G.qs, beginningOfPassWriteIndex: 0 } : null);
    for (let i = 1; i < G.levels; i++) {
      if (i === 2) pass(G.lv[i], G.pEma, G.down[i], true, null, ema);
      else pass(G.lv[i], G.pDown, G.down[i], false, null);
    }
    if (wantMot) {
      pass(G.motView, G.pMot, G.motBg, false, null);
      enc.copyTextureToBuffer({ texture: G.motTex }, { buffer: G.motBuf, bytesPerRow: 256 }, [MOT_W, MOT_H]);
    }
    pass(G.ctx.getCurrentTexture().createView(), G.pFin, G.fin, false, timed ? { querySet: G.qs, endOfPassWriteIndex: 1 } : null);
    if (timed) {
      enc.resolveQuerySet(G.qs, 0, 2, G.qRes, 0);
      enc.copyBufferToBuffer(G.qRes, 0, G.qRead, 0, 16);
    }
    G.device.queue.submit([enc.finish()]);
    if (F.seam.g) paintSeam(true);   // шов берёт свежий кадр продолжения (в этой же задаче холст WebGPU ещё читается)
    if (timed) {
      G.tsBusy = true;
      G.qRead.mapAsync(GPUMapMode.READ).then(() => {
        const a = new BigUint64Array(G.qRead.getMappedRange());
        const ms = Number(a[1] - a[0]) / 1e6;
        G.qRead.unmap();
        if (ms >= 0 && ms < 100) G.gpuMs = G.gpuMs ? G.gpuMs * 0.7 + ms * 0.3 : ms;
        G.tsBusy = false;
      }).catch(() => { /* устройство уничтожено: больше не меряем *∕ });
    }
    if (wantMot) {
      G.motBusy = true;
      const cur = F;
      G.motBuf.mapAsync(GPUMapMode.READ).then(() => {
        const raw = new Uint8Array(G.motBuf.getMappedRange());
        const img = new Uint8Array(MOT_W * MOT_H);
        for (let y = 0; y < MOT_H; y++) img.set(raw.subarray(y * 256, y * 256 + MOT_W), y * MOT_W);
        G.motBuf.unmap();
        G.motBusy = false;
        if (F === cur) safe(() => motionStep(img, mt));
      }).catch(() => { G.motBusy = false; });
    }
    const dt = performance.now() - t0;
    G.cpuMs = G.cpuMs ? G.cpuMs * 0.9 + dt * 0.1 : dt;
    G.fpsN++;
    if (now - G.fpsT >= 1000) { G.fps = Math.round(G.fpsN * 1000 / (now - G.fpsT)); G.fpsN = 0; G.fpsT = now; }
    cv.style.visibility = 'visible';
  }

  // ======================================================================
  // Главный цикл (каждые TICK_MS)
  // ======================================================================
  function loop() {
    if (!F) return;
    const v = F.video;
    if (!(S.zoom || S.ambi) || v.paused || v.ended || document.hidden) return;
    const now = performance.now();
    if (F.cutWait && now - F.cutAt >= CUT_GAP) cutNow(now, F.cutWait === 'flow');
    const L = layers();
    // Кадр закрывает весь плеер (V.full): подсветка не рисуется (drawAmbi/drawSoft выходят), значит и выборка кадра для неё не нужна.
    // Раньше softDue оставался true (sf.t не ставится, пока не рисуем), и каждый тик (10 Гц) делался drawImage(video) = чтение кадра с GPU (~6 п.п. ядра).
    // Остаётся только поиск вшитых полос (раз в DETECT_MS): они меняют геометрию и могут снять V.full.
    const Vf = S.ambi ? vis() : null;
    const full = !!Vf && Vf.full;
    // Поиск полос, замер сцены и мягкий слой делят один образец и берутся не чаще раза в SAMPLE_MS (раньше у каждого свой срок: ~5-6 образцов/с)
    const gate = now - F.sampT >= SAMPLE_MS - 20;
    const detDue = gate && !F.cors && now - F.detT >= DETECT_MS;
    const statDue = gate && !F.cors && S.ambi && !full && now - F.statT >= STAT_MS;
    const sf = F.soft;
    const softDue = gate && L.soft && !full && (!sf.t || now - sf.t >= SOFT_MS);
    const basicDue = L.basic && !full;   // запасной 2D-слой плавный только на каждом тике
    if (detDue || statDue || softDue || basicDue) {
      // запасной слой берёт образец на каждом тике и срок остальных не сдвигает: иначе без WebGPU замер сцены, поиск полос и мягкий слой не шли вовсе
      if (detDue || statDue || softDue) F.sampT = now;
      if (!sample()) { F.sampT = 0; return; }
      let img = null;
      if (detDue || statDue) {
        try { img = sCtx.getImageData(0, 0, sCv.width, sCv.height); }
        catch (e) { F.cors = true; }   // CORS: только пропорции
      }
      if (img && detDue) { F.detT = now; detectStep(now, img); }
      if (img && statDue) statStep(img.data, sCv.width, sCv.height, now, false);
    }
    if (S.ambi) {
      adaptTick(now);
      F.prov.classList.toggle('kf-covered', full);
      if (basicDue) drawAmbi(now, F.softCut);
      // смену сцены заметили только здесь (нет «Продолжения кадра» или сменился лишь цвет): быстрое перетекание вместо секундного
      const quick = F.softCut && L.soft && !full;
      F.softCut = false;
      if (softDue || quick) drawSoft(now, false, quick ? CUT_FADE : SOFT_FADE);
      if (!full) applyLook(now);
      if (!v.requestVideoFrameCallback) contTick(false);
    }
  }

  // ======================================================================
  // Стили
  // ======================================================================
  LIFE.addStyle(`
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
    .kf-pop .kf-head { margin-top: 4px; }
    .kf-pop .kf-note { margin-top: -2px; }
    .kf-prov { overflow: hidden !important; isolation: isolate; }
    .kf-layer { position: absolute; display: none; z-index: -1; pointer-events: none; visibility: hidden; }
    .kf-cont { left: 0; top: 0; width: 100%; height: 100%; }
    .kf-prov.kf-ambi-on.kf-L-basic > .kf-ambi,
    .kf-prov.kf-ambi-on.kf-L-soft > .kf-soft,
    .kf-prov.kf-ambi-on.kf-L-cont > .kf-cont { display: block; }
    .kf-prov.kf-covered > .kf-layer { visibility: hidden !important; }
    .kf-prov.kf-ambi-on > video { background: transparent !important; }
    .kf-prov.kf-clip > .vx-canvas, .kf-prov.kf-clip > .ki-canvas { clip-path: inset(var(--kf-t) var(--kf-l)) !important; }
    .kf-seamS { position: absolute; display: none; z-index: 1; pointer-events: none; }
    #uniplayer .kf-seamS { z-index: 13; }   /* над видео и холстом картинки (12), под интерфейсом плеера *∕
    .kf-prov:not(.kf-seam) > .kf-seamS, .kf-prov.kf-covered > .kf-seamS { display: none !important; }

    .kf-opt { display: flex; align-items: center; justify-content: space-between; gap: var(--rk-s-8); margin: 6px 0; color: #d6d1c6; }
    .kf-pop .kf-head kbd { font-weight: var(--rk-fw-normal); }
    .kf-row { margin: 7px 0; }

    .kf-note[hidden] { display: none; }

  `);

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

  // ======================================================================
  // Панель в плеере
  // ======================================================================
  const SLIDERS = {
    maxCrop: { name: 'Обрезать по краям не больше', min: 0, max: 40, unit: '%' },
    extra: { name: 'Увеличить ещё', min: 100, max: 150, unit: '%' },
    bright: { name: 'Яркость подсветки', min: 0, max: 100, unit: '%' },
    blur: { name: 'Размытие', min: 10, max: 120, unit: ' px' },
    fall: { name: 'Как быстро гаснет к краю', min: 0, max: 100, unit: '%' },
    spillK: { name: 'Сила света', min: 0, max: 100, unit: '%' },
    seamW: { name: 'Ширина перехода', min: 0, max: 8, unit: '%' },
  };
  const MODES = [['bars', 'Убрать полосы'], ['fill', 'Заполнить экран']];

  let ui = null;

  // «показывать в плеере»: ключ пункта и выключатели, без которых он не нужен
  const NEED = { maxCrop: 'zoom', extra: 'zoom', fall: 'cont ambi', spillK: 'spill ambi', seamW: 'seam ambi', motion: 'cont ambi' };
  const see = (k) => 'kf.' + k + (k === 'zoom' || k === 'ambi' ? '' : ' kf.' + (NEED[k] || 'ambi').split(' ').join(' kf.'));

  const sliderHtml = (k) => {
    const s = SLIDERS[k];
    return `<div class="kf-row" data-row="${k}" data-see="${see(k)}"><div class="kf-lab"><span>${s.name}</span><b data-v="${k}"></b></div>
      <input type="range" min="${s.min}" max="${s.max}" step="1" data-k="${k}"></div>`;
  };
  const headHtml = (k, title, key) => `
    <div class="kf-head" data-see="${see(k)}"><span>${title} <kbd>${MOD}${key}</kbd></span>
      <label class="kf-switch"><input type="checkbox" data-k="${k}"><i></i></label></div>`;
  const optHtml = (k, title, hint) => `
    <div class="kf-opt" data-see="${see(k)}" title="${hint}"><span>${title}</span>
      <label class="kf-switch"><input type="checkbox" data-k="${k}"><i></i></label></div>`;

  function buildPop() {
    const pop = document.createElement('div');
    pop.className = 'kf-pop rk-wide';
    pop.innerHTML = `
      <div class="rk-cols">
      <div data-see-box>
      ${headHtml('zoom', 'Убирать чёрные полосы', 'Z')}
      <div class="kf-note" data-cut data-see="kf.zoom" hidden></div>
      <div data-sec="zoom">
        <div class="kf-seg" data-see="kf.mode kf.zoom">${MODES.map(([m, n]) => `<button type="button" data-mode="${m}">${n}</button>`).join('')}</div>
        ${sliderHtml('maxCrop')}
        ${sliderHtml('extra')}
      </div>
      </div>
      <div data-see-box>
      ${headHtml('ambi', 'Подсветка вокруг кадра', 'A')}
      <div data-sec="ambi">
        ${optHtml('cont', 'Продолжение кадра', 'Картинка продолжается за край: у кадра почти резко, дальше размытее и темнее (WebGPU)')}
        ${optHtml('soft', 'Мягкая, как на YouTube', 'Под всем — сильно размытая копия всего кадра, меняется плавно раз в секунду')}
        ${optHtml('adapt', 'Тусклее в тёмных сценах', 'Тусклее в тёмных сценах, не ярче самого кадра, кислотные цвета приглушены')}
        ${optHtml('spill', 'Свет от ярких мест', 'Окна, лампы, взрывы и солнце бросают мягкое пятно света в соседнюю полосу; тёмные края почти не светят')}
        ${optHtml('motion', 'Движение в полосах', 'Продолжение кадра плавно смещается вдоль движения камеры и возвращается на место, когда камера замирает (нужно «Продолжение кадра»)')}
        ${optHtml('seam', 'Плавный переход от кадра к подсветке', 'Кромка кадра плавно переходит в подсветку, без резкой линии')}
        ${sliderHtml('bright')}${sliderHtml('blur')}${sliderHtml('fall')}${sliderHtml('spillK')}${sliderHtml('seamW')}
      </div>
      </div>
      </div>
      <div class="kf-foot" data-see-box><span data-stat data-see="kf.stat"></span><button type="button" class="kf-reset" data-see="kf.reset" title="Двойной клик по ползунку сбрасывает только его">Сбросить</button></div>`;

    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'wheel', 'keydown', 'keyup', 'touchstart', 'touchend']) {
      pop.addEventListener(ev, (e) => e.stopPropagation());
    }
    pop.querySelectorAll('input[type=range]').forEach((r) => {
      r.addEventListener('input', () => set(r.dataset.k, +r.value));
      r.addEventListener('dblclick', () => set(r.dataset.k, DEFAULTS[r.dataset.k]));
    });
    pop.querySelectorAll('input[type=checkbox]').forEach((c) => c.addEventListener('change', () => set(c.dataset.k, c.checked)));
    pop.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => set('mode', b.dataset.mode)));
    pop.querySelector('.kf-reset').addEventListener('click', () => { Object.assign(S, DEFAULTS); save(); syncUi(); safe(refresh); });
    SEE.watch(pop, 'frame');
    return pop;
  }

  const NOTE = { zoom: 'полосы убраны', ambi: 'подсветка', cont: 'продолжение кадра', soft: 'мягкая подсветка' };

  function set(k, val) {
    if (NOTE[k] && S[k] !== val) { try { UW.__uniplayer.journal.add('кадр', NOTE[k] + (val ? ': вкл' : ': выкл')); } catch (e) { /* журнала нет *∕ } }
    S[k] = val;
    save();
    syncUi();
    safe(refresh);
  }

  function syncUi() {
    if (!ui) return;
    const { pop, btn } = ui;
    pop.querySelectorAll('[data-k]').forEach((el) => {
      if (el.type === 'checkbox') el.checked = !!S[el.dataset.k];
      else el.value = S[el.dataset.k];
    });
    for (const k in SLIDERS) pop.querySelector(`[data-v="${k}"]`).textContent = S[k] + SLIDERS[k].unit;
    pop.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === S.mode));
    pop.querySelector('[data-sec="zoom"]').classList.toggle('kf-off', !S.zoom);
    pop.querySelector('[data-sec="ambi"]').classList.toggle('kf-off', !S.ambi);
    pop.querySelector('[data-row="maxCrop"]').classList.toggle('kf-off', S.mode !== 'bars');
    pop.querySelector('[data-row="fall"]').classList.toggle('kf-off', !S.cont);
    pop.querySelector('[data-row="spillK"]').classList.toggle('kf-off', !S.spill);
    pop.querySelector('[data-row="seamW"]').classList.toggle('kf-off', !S.seam);
    pop.querySelector('[data-k="motion"]').closest('.kf-opt').classList.toggle('kf-off', !S.cont);
    btn.classList.toggle('is-on', S.zoom || S.ambi);
    updateStat();
  }

  const pct = (x) => Math.round(x * 100);

  // какая доля фильма не видна с каждой стороны: [по бокам, сверху и снизу]
  function cutShare() {
    const V = vis();
    return V ? [(1 - (V.x1 - V.x0) / V.g.w) / 2, (1 - (V.y1 - V.y0) / V.g.h) / 2] : [0, 0];
  }

  function updateStat() {
    if (!ui) return;
    const el = ui.pop.querySelector('[data-stat]');
    el.textContent = '';
    const note = ui.pop.querySelector('[data-cut]'), cut = F && S.zoom ? cutShare() : [0, 0];
    note.hidden = cut[0] < 0.01 && cut[1] < 0.01;
    if (!note.hidden) note.textContent = `Кадр увеличен: срезано ${cut[0] >= 0.01 ? `по ${pct(cut[0])} % слева и справа` : ''}${cut[0] >= 0.01 && cut[1] >= 0.01 ? ', ' : ''}${cut[1] >= 0.01 ? `по ${pct(cut[1])} % сверху и снизу` : ''}. Весь кадр: выключите «Убрать полосы» или ${MOD}Z.`;
    if (!F) { el.textContent = 'Ждём видео…'; return; }
    const lines = [
      F.cors ? 'Полосы в кадре: анализ недоступен (CORS)'
        : `Полосы в кадре: сверху/снизу ${pct(F.bars.t)}% · по бокам ${pct(F.bars.l)}%`,
      `Зум ×${F.scale.toFixed(2)}`,
    ];
    if (S.ambi) {
      const L = layers(), G = F.gpu, parts = [];
      const num = (x, d) => x.toFixed(d).replace('.', ',');
      if (L.cont && G) {
        const cost = G.ts && G.gpuMs ? `GPU ${num(G.gpuMs, 2)} мс` : `CPU ${num(G.cpuMs, 2)} мс`;
        parts.push(`продолжение (${G.fps || 0} к/с, ${cost})`);
      } else if (L.contWant) {
        parts.push(F.gpuState === 'fail' ? 'продолжение: нет WebGPU' : F.gpuState === 'wait' ? 'продолжение: видеокарта пропала, скоро попробуем снова' : 'продолжение: запуск…');
      }
      if (L.soft) parts.push('мягкая');
      if (L.basic) parts.push('края (базовая)');
      lines.push('Подсветка: ' + parts.join(' + '));
      if (S.adapt) {
        lines.push(F.ad.t
          ? `Тусклее в тёмных сценах: яркость ×${num(F.ad.g, 2)}, цвет ×${num(F.ad.s, 2)} (кадр ${pct(F.ad.Y)}%)`
          : 'Тусклее в тёмных сценах: ждём кадр…');
      }
      const mo = F.mo, V = vis(), ex = [];
      if (S.motion && L.cont && V) {
        const sgn = (x) => (x >= 0 ? '+' : '−') + Math.abs(Math.round(x));
        ex.push(mo.state === 'cut' ? 'движение: склейка' : `движение x ${sgn(mo.m[0] * V.g.w)}, y ${sgn(mo.m[1] * V.g.h)} px/с`);
      }
      if (S.spill && S.spillK > 0 && L.cont) ex.push(`свет ${pct(mo.hl * S.spillK / 100)}%`);
      if (ex.length) lines.push(ex.join(' · ').replace(/^./, (ch) => ch.toUpperCase()));
      if (F.prov.classList.contains('kf-covered')) lines.push('Кадр закрывает весь плеер — подсветки не видно');
    }
    lines.forEach((t, i) => { if (i) el.appendChild(document.createElement('br')); el.appendChild(document.createTextNode(t)); });
  }

  function openPop(v) {
    ui.pop.classList.toggle('open', v);
    if (v) syncUi();
  }

  // ======================================================================
  // Хост плеера: общий плеер Uniplayer (Kinopub и Krasview) или родной плеер Kinopub (Vidstack)
  // ======================================================================
  // Uniplayer живёт в мире страницы (window.__uniplayer): claimed = он занял страницу, родной плеер скрыт и пуст.
  // Пока Uniplayer собирается (нет video/root), ничего не делаем. Если он не поднялся и вернул родной (claimed = false),
  // работаем с родным, как раньше.
  const UW = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
  const HOST = {
    up() { const u = UW.__uniplayer; return u && u.claimed && u.contract ? u : null; },
    find() {
      const u = HOST.up();
      if (u) return u.video && u.root ? { up: u, root: u.root, video: u.video } : null;
      return null;
    },
    // кнопка: у Uniplayer строка в меню «Улучшения» (toggle = выключатель в строке), у родного плеера в ряду перед «Настройки»;
    // false = ставить ещё некуда
    addButton(h, btn, name, index, toggle) {
      if (h.up) {
        btn.classList.add('up-btn');
        h.up.addButton({ name, index, html: btn, toggle });
        return btn.isConnected;
      }
      const row = h.root.querySelector('.player-controls-row');
      if (!row) return false;
      row.insertBefore(btn, row.querySelector('.btn-settings') || null);
      return true;
    },
    // панель внутри Uniplayer: события не доходят до плеера (клик не ставит паузу), колесо не меняет громкость (.up-ext)
    isolate(pop) {
      pop.classList.add('up-ext');
      for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart']) pop.addEventListener(ev, (e) => e.stopPropagation());
    },
  };

  function mountUi(h) {
    const player = h.root;
    if (ui && ui.player === player && ui.btn.isConnected && player.contains(ui.pop)) return;
    if (ui) { ui.btn.remove(); ui.pop.remove(); }

    const btn = document.createElement(h.up ? 'div' : 'button');
    if (!h.up) { btn.type = 'button'; btn.className = 'control-button kf-btn'; } else btn.className = 'kf-btn';
    btn.setAttribute('aria-label', 'Кадр: полосы и подсветка');
    btn.title = `Кадр: полосы и подсветка (${MOD}Z зум, ${MOD}A подсветка)`;
    btn.innerHTML = rkIcon('frame');
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick']) btn.addEventListener(ev, (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => { e.stopPropagation(); openPop(!ui.pop.classList.contains('open')); });

    if (!HOST.addButton(h, btn, 'a-kf', 13)) return;
    const pop = buildPop();
    if (h.up) HOST.isolate(pop);
    player.appendChild(pop);
    ui = { player, btn, pop };
    syncUi();
  }

  LIFE.listen(document, 'pointerdown', (e) => {
    if (!ui || !ui.pop.classList.contains('open')) return;
    if (ui.pop.contains(e.target) || ui.btn.contains(e.target)) return;
    openPop(false);
  }, true);

  function toast(text) {
    if (!ui) return;
    let t = ui.player.querySelector('.kf-toast');
    if (!t) { t = document.createElement('div'); t.className = 'kf-toast'; ui.player.appendChild(t); }
    t.textContent = text;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.remove(), 1200);
  }

  LIFE.listen(window, 'keydown', (e) => {
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.code === 'Escape' && ui && ui.pop.classList.contains('open')) { openPop(false); return; }
    if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (e.code === 'KeyZ') { set('zoom', !S.zoom); toast(!S.zoom ? 'Убрать полосы: выкл, виден весь кадр' : F && cutShare()[0] >= 0.01 ? 'Убрать полосы: вкл, края обрезаны' : 'Убрать полосы: вкл'); }
    else if (e.code === 'KeyA') { set('ambi', !S.ambi); toast(S.ambi ? 'Подсветка: вкл' : 'Подсветка: выкл'); }
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  // ======================================================================
  // Поиск плеера
  // ======================================================================
  let n = 0;
  LIFE.setInterval(() => safe(() => {
    if (n++ % 10 === 0) {
      const h = HOST.find();
      if (h) {
        mountUi(h);
        const v = h.video;
        if (v && (!F || F.video !== v)) attach(v);
        else if (!v && F) detach();
        else if (F) applyZoom();   // подстраховка: размеры могли смениться без событий
      } else if (F && !F.video.isConnected) detach();
      if (ui && ui.pop.classList.contains('open')) updateStat();
    }
    loop();
  }), TICK_MS);

  // настройки поменяли на странице настроек или в другой вкладке: применяем на месте, обратно не записываем
  GM_addValueChangeListener('settings', (_k, _o, v) => {
    if (!v) return;
    muteSave = true;
    try { for (const k in DEFAULTS) if (k in v && typeof v[k] === typeof DEFAULTS[k] && S[k] !== v[k]) set(k, v[k]); } finally { muteSave = false; }
  });
  // строка «вкл» в панели угла
  const frameState = () => {
    const V = F && vis(), glow = V && !V.full && S.ambi;
    return { работает: [F && S.zoom && F.scale > 1.005 ? 'полосы срезаны ×' + F.scale.toFixed(2).replace('.', ',') : '', glow ? 'подсветка' : ''].filter(Boolean).join(' · ') };
  };
  try { UW.__uniplayer.journal.probe('кадр', frameState); } catch (e) { /* старый Плеер без журнала *∕ }
  LIFE.hook({
    off() {
      detach();
      if (ui) { ui.btn.remove(); ui.pop.remove(); ui = null; }
    },
    on() { n = 0; },
  });
})();
};

// ---------------------------------------------------------------------- запуск
// каждый модуль в своём try/catch; prefix = префикс его ключей в хранилище
function run(name, prefix) {
  const g = R.gm(prefix);
  try { MODULES[name](g.GM_getValue, g.GM_setValue, g.GM_listValues, g.GM_deleteValue, g.GM_addValueChangeListener, g.GM_registerMenuCommand, g.GM_unregisterMenuCommand); } catch (e) { console.error('[' + R.id + ':' + name + ']', e); }
}
function whenReady(f) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(f, 0), { once: true }); else setTimeout(f, 0); }
run('player');
let LIFE = null;
rikiAddon(R, { api: 1, key: 'frame', run(life) { LIFE = life; run('frame'); } });

*/};
  const text = (f) => { const t = f.toString(); return t.slice(t.indexOf('/*') + 2, t.lastIndexOf('*/')).replaceAll('*\u2215', '*/'); };
  const go = function () {
  let f;
  try { f = new Function("GM_getValue", "GM_setValue", "GM_listValues", "GM_deleteValue", "GM_addValueChangeListener", "GM_registerMenuCommand", "GM_openInTab", "GM_getResourceText", "PAGE_CODE", text(CODE)); } catch (e) { console.error('[Плеер] не запустился:', e); return; }
  f(typeof GM_getValue === 'function' ? GM_getValue : undefined, typeof GM_setValue === 'function' ? GM_setValue : undefined, typeof GM_listValues === 'function' ? GM_listValues : undefined, typeof GM_deleteValue === 'function' ? GM_deleteValue : undefined, typeof GM_addValueChangeListener === 'function' ? GM_addValueChangeListener : undefined, typeof GM_registerMenuCommand === 'function' ? GM_registerMenuCommand : undefined, typeof GM_openInTab === 'function' ? GM_openInTab : undefined, typeof GM_getResourceText === 'function' ? GM_getResourceText : undefined, text(PAGE));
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
