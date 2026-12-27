// ==UserScript==
// @name         Kinopub: редизайн
// @namespace    rikilucy7.kinopub.redesign
// @version      1.24.1
// @description  Интерфейс Kinopub одним скриптом: списки без перезагрузки, левое меню, тёмная и светлая темы с кнопкой в шапке, длительность фильма на постере, скрытие просмотренного и неинтересного, двойные бегунки фильтров, скрытие лишних пунктов меню и прыжок из поиска в единственный результат. Плеер сюда не входит. Настройки и свой адрес Kinopub: https://example.com/RikiLucy7
// @author       RikiLucy7
// @homepageURL  https://example.com/RikiLucy7
// @match        *://*/*
// @match        https://example.com/*
// @noframes
// @connect      raw.githubusercontent.com
// @connect      datasets.imdbws.com
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_listValues
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @grant        GM_openInTab
// @grant        GM_addStyle
// @grant        GM_xmlhttpRequest
// @inject-into  content
// @run-at       document-start
// @updateURL    https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/kinopub-redesign.user.js
// @downloadURL  https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/kinopub-redesign.user.js
// ==/UserScript==

/*
 * Kinopub: редизайн = softnav + sidebar + light-theme + colors + durations + range-sliders + search-jump + menu (собрано tools/build-kinopub-redesign.py, не править руками).
 * Мир расширения. «Списки без перезагрузки» и «Прыжок из поиска» идут в мир страницы отдельным inline-<script> без функций GM.
 * Ключи GM: тема `th.*`, сайдбар `sb.*`, длительности `dur.*`, увиденные пункты меню `menu.items`.
 * «Ещё похожие» берёт базу фильмов с GitHub, хранит её в IndexedDB сайта. Оценки IMDb — только по кнопке, прямо с datasets.imdbws.com;
 * больше GM_xmlhttpRequest никуда не ходит.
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
let KPSEC, KPSHARED;
const R = rikiInit(Object.assign({ name: "Kinopub: редизайн", version: "1.24.1" }, {
    id: 'kinopub-redesign', icon: 'M4 4h16v16H4zM9 4v16', order: 1, when: { set: 'shared/kinopub.hosts', why: 'Укажите адрес Kinopub' },
    shared: KPSHARED = [{ key: 'kinopub.hosts', group: 'Адреса сайтов', type: 'hosts', def: [], label: 'Свой адрес Kinopub', placeholder: 'адрес из строки браузера',
      hint: 'Скрипты Kinopub работают только на этих адресах. Первый в списке используется для ссылок с Кинопоиска.' },
    { key: 'kinopub.skip', group: 'Адреса сайтов', type: 'hosts', def: [], label: 'Где вы ответили «Не здесь»', move: 'kinopub.hosts', moveLabel: 'Включить',
      hint: '«Включить» переносит адрес в список выше. «Убрать»: скрипты снова спросят на этом сайте.' }],
    sections: KPSEC = [
      { id: 'color', title: 'Цвет', items: [
        { key: 'paintPlayer', type: 'bool', def: true, live: true, label: 'Плеер того же золота', find: 'цвет плеера, цвет сайта, акцент', hint: 'Плеер и дополнения на Kinopub берут цвет сайта. Выключено: у плеера свой цвет из настроек «Плеера».' },
      ] },
      { id: 'menu', title: 'Пункты меню слева', items: [
        { key: 'menu.hidden', type: 'checks', def: ['/concert', '/documovie', '/docuserial', '/tvshow', '/sport', '/watchlist', '/media/new-serial-episodes', '/kinoblog', '/plugin', '/donate', '/contact', '/telegram', 'ext:Спидтест', 'ext:Статус сайта'], live: true, label: 'Показывать в меню', hint: 'Выключенный пункт пропадёт из меню. Сама страница по ссылке открывается.',
          emptyOff: 'Сначала укажите адрес Kinopub выше.', options: (() => {
            let a = [].concat(GM_getValue('menu.items') || []).filter((x) => x && x[0] && x[1])
              .map((x) => [String(x[0]).replace(/^[/]watchlist[/].*∕, '/watchlist'), x[1], x[2]]).filter((x) => !x[0].startsWith('ext:/'));
            if (!a.length) a = [['/popular', 'Новинки'], ['/movie', 'Фильмы'], ['/serial', 'Сериалы'], ['/anime', 'Аниме'], ['/concert', 'Концерты'], ['/documovie', 'Докуфильмы'], ['/docuserial', 'Докусериал'], ['/tvshow', 'ТВ Шоу'], ['/sport', 'Спорт'], ['/watchlist', 'Я смотрю'], ['/favorites', 'Закладки'], ['/history', 'История'], ['/media/new-serial-episodes', 'Новые эпизоды'], ['/selection', 'Подборки'], ['/award', 'Награды'], ['/kinoblog', 'Киноблог'], ['/plugin', 'Инструкции'], ['/donate', 'Продлить Pro'], ['/contact', 'Почта'], ['/telegram', 'Telegram'], ['ext:Спидтест', 'Спидтест'], ['ext:Статус сайта', 'Статус сайта']];   // на сайте ещё не были
            return a.map((x) => [x[0], x[1], a.filter((y) => y[1] === x[1]).length > 1 ? x[2] : '']);
          })() },
        { key: 'avatar', type: 'bool', def: true, live: true, label: 'Убранное из меню — под аватаркой', hint: 'Пункты, которых нет слева, открываются из меню под вашей аватаркой.' },
      ] },
      { id: 'catalog', title: 'Каталог', items: [
        { key: 'watched', type: 'bool', def: true, live: true, label: 'Кнопка «Скрыть просмотренное»', hint: 'Стоит в шапке каталога и поиска, рядом с вкладками. История и закладки не меняются.' },
        { key: 'seen', type: 'bool', def: true, live: true, label: 'Кнопка «Просмотрено» на постере и на странице фильма', hint: 'Один щелчок, и фильм отмечен просмотренным на самом Kinopub. Повторный снимает отметку. На странице фильма такая же кнопка под постером, а на плеере плашка. Сериалы отмечаются на своей странице.' },
        { key: 'bury', type: 'bool', def: true, live: true, label: 'Кнопка «Неинтересно» и кладбище', hint: 'Фильм пропадает из каталога, поиска и похожих. Вернуть можно на странице «Кладбище» из меню под аватаркой.' },
        { key: 'later', type: 'bool', def: true, live: true, label: 'Кнопка «Посмотреть позже»', find: 'закладки, папка, отложить', hint: 'Фильм или сериал ложится в вашу папку закладок на самом Kinopub. Повторный щелчок убирает.' },
        { key: 'laterFolder', type: 'action', needs: 'later', label: 'Папка для «Посмотреть позже»', find: 'закладки, папка', button: 'Выбрать', hint: 'Выбирается на самом сайте. Пока не выбрана, спросим при первом нажатии.', run() { return R.laterPick ? R.laterPick() : 'Папка выбирается на сайте Kinopub: меню под аватаркой, «Настройки оформления»'; } },
        { key: 'similar', type: 'bool', def: true, live: true, label: 'Ещё похожие под фильмом', find: 'похожие, рекомендации, что посмотреть', hint: 'После похожих сайта — фильмы из открытой базы, сначала новые. База (около 2,3 МБ) скачивается один раз. Карточки такие же, как на сайте: о каждом фильме скрипт один раз спрашивает поиск сайта и помнит ответ.' },
        { key: 'filmbase', type: 'bool', def: true, live: true, label: 'Раздел «База фильмов»', find: 'база, темы, подборки, серии, режиссёр, актёр, поиск фильмов', hint: 'Пункт в меню слева: темы, серии, поиск и простые фильтры по открытой базе. Пока раздел закрыт, база не читается.' },
      ] },
      { title: 'Списки и поиск', items: [
        { key: 'softnav', type: 'bool', def: true, label: 'Листать каталог и открывать фильм без перезагрузки' },
        { key: 'jump', type: 'bool', def: true, label: 'Сразу открывать фильм, если поиск нашёл один' },
        { key: 'sliders', type: 'bool', def: true, label: 'Удобные бегунки в фильтрах' },
        { key: 'durations', type: 'bool', def: true, label: 'Длительность и оценки на постерах' },
        { key: 'years', type: 'bool', def: true, needs: 'durations', label: 'Год выхода под постером', find: 'год, дата', hint: 'Перед оригинальным названием. У новых для скрипта фильмов появляется не сразу: год один раз берётся со страницы фильма.' },
      ] },
      { title: 'Вид', items: [
        { key: 'mode', gm: 'th.mode', type: 'choice', def: 'auto', live: true, label: 'Тема сайта', options: [['auto', 'Как в системе'], ['light', 'Светлая'], ['dark', 'Тёмная']] },
        { key: 'themeBtn', type: 'bool', def: true, live: true, label: 'Кнопка темы в шапке' },
        { key: 'colors', type: 'bool', def: true, label: 'Строгие цвета в обеих темах', hint: 'Почти чёрный фон в тёмной, больше контраста в светлой.' },
        { key: 'sidebar', type: 'bool', def: true, label: 'Узкое меню слева', hint: 'Раскрывается, когда наводите курсор.' },
        { key: 'pinned', gm: 'sb.pinned', type: 'bool', def: false, needs: 'sidebar', label: 'Держать меню раскрытым', hint: 'Клавиши ⌘B или Ctrl+B.' },
        { key: 'overlay', gm: 'sb.overlay', type: 'bool', def: true, needs: 'sidebar', label: 'Полупрозрачное меню поверх страницы' },
      ] },
      { title: 'Обслуживание', items: [
        { key: 'clear', type: 'action', label: 'Собрать длительности и годы заново', hint: 'Если на постерах неверные длительности, годы или оценки.', button: 'Собрать', run() { const g = R.gm('dur.'), k = g.GM_listValues().filter((x) => x.startsWith('v2:') || x.startsWith('years')); k.forEach((x) => g.GM_deleteValue(x)); return 'Готово: длительности и годы соберутся заново'; } },
      ] },
    ],
  }));
R.menu();
if (R.off) return;   // выключен на странице настроек: дальше ни стилей, ни слушателей, ни запросов
if (R.page) return;
const MODULES = {};

// ---------------------------------------------------------------------- модуль: design
MODULES.design = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
GM_addStyle(`
  html { --rk-u: .0625rem;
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
  /* на светлом фоне те же тени мягче *∕
  html[data-bs-theme="light"] { --rk-shadow-1: 0 1px 3px rgba(0, 0, 0, .08); --rk-shadow-2: 0 10px 28px rgba(0, 0, 0, .14); --rk-shadow-3: 0 16px 40px rgba(0, 0, 0, .24); }
/* выбранное и включённое, пара «фон — буквы на нём». Цвет сайта в светлой теме меняет обе сразу (accent.js) *∕
html { --kpr-on-bg: color-mix(in srgb, var(--kp-accent) 14%, var(--kp-surface, #17181d)); --kpr-on-fg: var(--kp-accent); }

/* пилюля: фильтр, условие, мелкое действие *∕
:is(.kpr-pill, .kpr-map-filters, .kpr-sim-but) { display: inline-block; padding: 5px 12px; border: 1px solid transparent; border-radius: var(--rk-r-full); background: var(--kp-surface-2); color: var(--kp-text); font-size: var(--rk-fs-sm); font-weight: var(--rk-fw-medium); text-align: center; text-decoration: none; cursor: pointer; }
:is(.kpr-pill, .kpr-map-filters, .kpr-sim-but):is(:hover, :focus-visible) { background: var(--kp-surface-3); color: var(--kp-text); }
.kpr-pill:disabled { opacity: .4; cursor: default; }

/* круглая кнопка поверх карты и ленты *∕
:is(.kpr-map-btn, .kpr-mm-btn, .kpr-vw-arrow) { min-width: var(--rk-h-md); height: var(--rk-h-md); padding: 0; border: 0; border-radius: var(--rk-r-full); background: var(--kp-surface-2); color: var(--kp-text); font-weight: var(--rk-fw-bold); box-shadow: var(--rk-shadow-2); cursor: pointer; }
:is(.kpr-map-btn, .kpr-mm-btn, .kpr-vw-arrow):is(:hover, :focus-visible) { background: var(--kp-surface-3); }

/* всплывающее: меню, подсказка, уведомление *∕
:is(.kpr-base-hints, .kpr-base-drop, .kpr-cut-panel, .kpr-map-tip, .kpr-mm-tip, .kpr-menu, .kpr-toast, .kpr-mm-toast, .kpr-pick-box) { border: 1px solid var(--kp-line); border-radius: var(--rk-r-sm); background: var(--kp-surface, #17181d); color: var(--kp-text, #eee); box-shadow: var(--rk-shadow-2); }

/* выбрано *∕
:is(.kpr-pill.active, .kpr-map-filters.active, .kpr-vw-tabs button.active, .kpr-vw-key.active, .kpr-hide[aria-pressed="true"], span.kpr-wseen.btn, .btn:is(.kpr-wseen, .kpr-lfilm)[aria-pressed="true"], .kpr-pick-box button[aria-current="true"]) { border-color: transparent; background: var(--kpr-on-bg); color: var(--kpr-on-fg); }
:is(.kpr-pill, .kpr-map-filters).active:is(:hover, :focus-visible) { border-color: var(--kpr-on-fg); color: var(--kpr-on-fg); }
/* --- шапка и меню слева: тот же фон, без линий --- *∕
html .kp-topbar { background: var(--kp-bg); border-bottom-color: transparent; }
html .kp-nav-link { color: var(--kp-text-2); }
html .kp-nav-link:hover { background: none; color: var(--kp-text); }
html .kp-nav-link:hover .bi { color: var(--kp-text); }
/* текущий раздел: короткая золотая черта у края и золотой значок, без плашки *∕
html .kp-nav-link.active { background: linear-gradient(var(--kp-accent), var(--kp-accent)) 0 50% / 2px 18px no-repeat; color: var(--kp-accent); }

/* --- шапка страницы: лёгкий крупный заголовок, под ним черта, уходящая в фон --- *∕
html .kp-page-head { margin-bottom: var(--rk-s-24); padding-bottom: var(--rk-s-16); border-bottom: 0; background: linear-gradient(90deg, rgba(var(--kp-accent-rgb), .55), rgba(var(--kp-accent-rgb), .08) 40%, transparent 80%) 0 100% / 100% 1px no-repeat; }
html .kp-page-head--plain { background: none; }
html .kp-page-head h1 { font-weight: var(--rk-fw-head); letter-spacing: -.015em; }
html :is(.kp-section-title, .kp-main hr + .lead) { font-weight: var(--rk-fw-medium); }

/* --- кнопки и переключатели в шапке страницы: без рамок, видно только выбранное --- *∕
html .kp-segment { border-color: transparent; background: none; box-shadow: none; }
html .kp-segment .nav-link.active { box-shadow: none; }
html .kp-segment .nav-link { display: flex; align-items: center; min-height: var(--rk-h-md); border-radius: var(--rk-r-sm); }
/* соседи в ряду одной высоты *∕
html .kp-page-head .kp-controls :is(.btn, .form-control, .form-select) { height: var(--rk-h-md); min-height: var(--rk-h-md); padding-block: 0; border-radius: var(--rk-r-sm); }
html .kp-page-head .kp-controls .btn { display: inline-flex; align-items: center; }
html .kp-page-head .kp-segment { padding: 0; }
html .btn-secondary { --bs-btn-border-color: transparent; --bs-btn-hover-border-color: transparent; --bs-btn-active-border-color: transparent; --bs-btn-disabled-border-color: transparent; }
/* «Фильтр»: действие второго плана, сплошным цветом на странице остаётся одна кнопка *∕
html .kp-filter-toggle, html .kp-filter-toggle[aria-expanded="true"] { background: none; border-color: transparent; color: var(--kp-text-2); }
html .kp-filter-toggle:hover { background: var(--kp-surface-2); color: var(--kp-text); }
html .kp-filter-toggle[aria-expanded="true"] { background: var(--kpr-on-bg); color: var(--kpr-on-fg); }

/* --- фильтры: две строки на фоне страницы, без коробок --- *∕
html .kp-filters { margin-bottom: var(--rk-s-32); padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; }
html .kp-filters .kp-list-card { border: 0; border-radius: 0; background: none; box-shadow: none; }
html .kp-filters .kp-cell { padding-left: 0; padding-right: var(--rk-s-24); border: 0; background: none; }
html .kp-filters .kp-cell .form-select { background-color: transparent; }

/* --- карточка фильма: сам постер и подпись под ним, без подложки --- *∕
/* воздух вокруг карточки заметно больше, чем между постером и подписью: иначе постеры сливаются в стену, а подпись отрывается *∕
html .kp-grid { row-gap: var(--rk-s-32); }
@media (min-width: 768px) { html .kp-grid { column-gap: var(--rk-s-24); } }
html .kp-poster, html .kp-poster:is(:hover, :focus-visible) { padding: 0; border: 0; border-radius: var(--rk-r-md); background: none; box-shadow: none; }
html .kp-poster:is(:hover, :focus-visible) { transform: none; }
html .kp-poster .kp-poster-img { border-radius: var(--rk-r-sm); box-shadow: none; transition: box-shadow var(--rk-t-fast) var(--rk-ease); }
html .kp-poster:is(:hover, :focus-visible) .kp-poster-img { box-shadow: 0 0 0 2px rgba(var(--kp-accent-rgb), .8); }
html .kp-poster:is(.is-winner, .is-winner:hover, .is-winner:focus-visible) { box-shadow: none; }
html .kp-poster.is-winner .kp-poster-img { box-shadow: 0 0 0 2px var(--kpr-gold); }
html .kp-poster .kp-poster-meta { padding: var(--rk-s-6) 0 0; }
html .kp-poster .kp-poster-title { font-weight: var(--rk-fw-medium); letter-spacing: 0; transition: color var(--rk-t-fast) var(--rk-ease); }
html .kp-poster:is(:hover, :focus-visible) .kp-poster-title { color: var(--kp-accent); }
/* рамка под курсором рисуется снаружи: в ленте ей нужно место, иначе край срезан *∕
html .kp-strip--posters > .kp-strip-track { padding: 3px; margin: -3px; }

/* --- подсказки поиска: строка текстом, а не flex, иначе пропадает пробел после подсвеченного слова --- *∕
html .kp-typeahead a { display: block; padding-block: calc((var(--kp-tap) - 1lh) / 2); }

/* --- плашки поверх картинки: одно тёмное стекло без обводки --- *∕
html :is(.kp-rating-pill, .kp-flag:not(.kp-flag-accent)) { border-color: transparent; }

/* --- карточки-ряды: закладки, история, поиск, новые серии, устройства --- *∕
html :is(.kp-item-row, .kp-list-card, .kp-app) { border-color: transparent; box-shadow: none; }
html .kp-main .card { --bs-card-border-color: transparent; --bs-card-cap-bg: transparent; }
html .kp-episode:not(.is-active) { border-color: transparent; }

/* --- страница фильма: действия под постером одним столбцом строк, а не шестью коробками --- *∕
html .kp-stack { gap: var(--rk-s-2); }
html .kp-stack :is(.btn, .dropdown-toggle):not(.kpr-wseen[aria-pressed="true"], .kpr-lfilm[aria-pressed="true"]) { --bs-btn-bg: transparent; background: transparent; }
html .kp-stack :is(.btn, .dropdown-toggle):not([aria-pressed="true"]):is(:hover, :focus-visible, .show) { background: var(--kp-surface-2); }
html .kp-stack :is(.btn, .dropdown-toggle) { min-height: var(--rk-h-md); justify-content: flex-start; gap: var(--rk-s-12); padding-inline: var(--rk-s-12); font-weight: var(--rk-fw-normal); }
/* цвет у значка только когда он что-то сообщает: до нажатия все одинаковые *∕
html .kp-stack :is(.btn, .dropdown-toggle) :is(.bi, svg) { flex: none; width: 20px; margin: 0 !important; color: var(--kp-text-3) !important; font-size: var(--rk-fs-lg); text-align: center; }
html .kp-stack :is(.btn, .dropdown-toggle):is(:hover, [aria-pressed="true"]) :is(.bi, svg) { color: inherit !important; }

html .kp-stack + * { margin-top: var(--rk-s-16); }
`);

};

// ---------------------------------------------------------------------- модуль: menu
MODULES.menu = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';

  const NAV = '.kp-sidebar .kp-nav';
  // имя в адресе «Я смотрю» у каждого своё: ключ без него, имя нигде не сохраняется
  const norm = (k) => k.replace(/^\/watchlist\/.*∕, '/watchlist');
  // прежний ключ внешней ссылки был путём, один на обе
  const fix = (list) => [...new Set(list.flatMap((k) => (k.startsWith('ext:/') ? ['ext:Спидтест', 'ext:Статус сайта'] : [norm(k)])))];
  let hidden = new Set(fix(R.val('menu.hidden')));
  (function migrate() {   // прежние версии записали адрес с именем и внешние ссылки путём
    const at = 'riki:i:kinopub-redesign/menu.hidden', x = R.rawGet(at);
    if (x && Array.isArray(x.v) && x.v.some((k) => k !== norm(k) || k.startsWith('ext:/'))) R.rawSet(at, { v: fix(x.v), t: x.t + 1 });
  })();

  GM_addStyle('.kp-sidebar .kp-nav [data-kpr-off]{display:none!important}.kp-sidebar .kp-nav .kp-nav-title[data-kpr-top]::after{display:none!important}');

  function urlOf(a) {
    const raw = a.getAttribute('href') || '';
    if (!raw || raw[0] === '#' || /^javascript:/i.test(raw)) return null;
    try { return new URL(raw, location.href); } catch (e) { return null; }
  }
  const text = (el) => (el ? el.textContent.replace(/\s+/g, ' ').trim() : '');
  const nameOf = (a) => text(a.querySelector('span:not(.kp-badge):not(.badge)')) || text(a) || a.title || a.getAttribute('aria-label') || '';
  // ключ пункта: путь без домена (адрес зеркала не сохраняется нигде), у внешней ссылки название; '' = не пункт-страница
  function keyOf(a) {
    const u = urlOf(a);
    if (!u) return '';
    if (u.host !== location.host) return 'ext:' + nameOf(a);
    if (/^#riki-/.test(u.hash)) return u.hash;   // наши листы поверх страницы: не путать с пунктом этой страницы
    const q = u.search.includes(location.hostname) ? '' : u.search;   // «вернуться на …» с адресом внутри
    return norm((u.pathname.replace(/\/+$/, '') || '/') + q);
  }
  const isHidden = (a) => hidden.has(keyOf(a));
  // ссылки, заголовки групп и черты по порядку; наша кнопка «держать открытым» не пункт
  const parts = (nav) => [...nav.querySelectorAll('a[href], .kp-nav-title, hr')].filter((e) => !e.closest('.ks-pin-wrap'));

  // скрытые ссылки и заголовки, под которыми не осталось видимых
  function apply(nav) {
    let seps = [], links = false, shown = false, first = null;
    const flush = () => {
      const off = links && !shown;
      for (const s of seps) { s.toggleAttribute('data-kpr-off', off); s.removeAttribute('data-kpr-top'); if (!off && !first) first = s; }
    };
    for (const e of parts(nav)) {
      if (e.tagName === 'A') {
        const off = isHidden(e);
        e.toggleAttribute('data-kpr-off', off);
        links = true;
        if (!off) { if (!shown) { shown = true; flush(); } first = first || e; }
      } else {
        if (links) { if (!shown) flush(); seps = []; links = shown = false; }
        seps.push(e);
      }
    }
    if (!shown) flush();
    // черта над первым видимым заголовком в узком меню не нужна
    if (first && first.tagName !== 'A') first.setAttribute('data-kpr-top', '');
  }

  // запомнить увиденные пункты; пропавший с сайта остаётся в списке, только пока скрыт
  function remember(nav) {
    const now = [], seen = new Set();
    let group = '';
    for (const e of parts(nav)) {
      if (e.tagName !== 'A') { group = e.tagName === 'HR' ? '' : text(e); continue; }
      const k = keyOf(e), n = nameOf(e);
      if (k && n && !seen.has(k)) { seen.add(k); now.push([k, n, group]); }
    }
    if (!now.length) return;
    let old = GM_getValue('items', []);
    old = Array.isArray(old) ? old.map((o) => [norm(String(o[0])), o[1], o[2]]).filter((o) => !o[0].startsWith('ext:/')) : [];
    old.forEach((o, i) => { if (hidden.has(o[0]) && !seen.has(o[0])) now.splice(Math.min(i, now.length), 0, o); });
    if (JSON.stringify(now) !== JSON.stringify(GM_getValue('items', []))) GM_setValue('items', now);
  }

  // ---- убранное из меню: под аватаркой ----------------------------------------------------------------------------
  // Названия, значки, адреса и счётчик берутся из ссылок сайта. Порядок здесь: куда и после чего
  const DIRECT = ['/donate', '/plugin', '/kinoblog'];
  const GROUPS = [
    { name: 'Библиотека', icon: 'bi-collection-play', order: ['/watchlist', '/media/new-serial-episodes', '/concert', '/documovie', '/docuserial', '/tvshow', '/sport'] },
    { name: 'Контакты', icon: 'bi-chat-dots', order: ['/contact', '/telegram'] },
  ];
  const contact = (k) => k.startsWith('ext:') || GROUPS[1].order.includes(k);
  const open = new Set();
  let avatarOn = R.val('avatar'), drawn = '';

  GM_addStyle('.dropdown-menu[data-kpr-avm]{max-height:calc(100vh - 72px);overflow-y:auto;overscroll-behavior:contain}'
    + '.dropdown-item[data-kpr-row]{display:flex;align-items:center}.dropdown-item[data-kpr-row]>span{margin-right:auto;padding-right:.75em}'
    + '.kpr-chev{transition:transform var(--rk-t-fast)}[aria-expanded=true]>.kpr-chev{transform:rotate(180deg)}'
    + '.kpr-sub{list-style:none;margin:0;padding:0}.kpr-sub .dropdown-item{padding-left:2.2rem}'
    + '.kpr-note{padding:.2rem 1rem .45rem 2.2rem;max-width:17rem;font-size:var(--rk-fs-xs);line-height:1.35;white-space:normal;opacity:.65}.kpr-note a{color:inherit;text-decoration:underline}');

  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt) e.textContent = txt; return e; };
  const icon = (i) => { const e = i ? i.cloneNode(false) : el('i', 'bi bi-dot'); e.classList.add('me-2'); return e; };
  const rank = (list, k) => (list.indexOf(k) + 1) || list.length + 1;

  function link(x) {
    const li = el('li'), a = el('a', 'dropdown-item' + (x.here ? ' active' : ''));
    li.setAttribute('data-kpr-av', '');
    a.setAttribute('data-kpr-row', '');
    a.setAttribute('href', x.href);
    if (x.here) a.setAttribute('aria-current', 'page');
    if (x.ext) { a.target = '_blank'; a.rel = 'noopener noreferrer'; }
    a.append(icon(x.icon), el('span', '', x.name));
    if (x.badge) a.append(el('b', 'kp-badge', x.badge));
    li.append(a);
    return li;
  }

  function group(g, list) {
    const li = el('li'), b = el('button', 'dropdown-item'), sub = el('ul', 'kpr-sub'), note = el('li', 'kpr-note'), to = el('a', '', 'в\u00a0настройках');
    li.setAttribute('data-kpr-av', '');
    b.type = 'button';
    b.setAttribute('data-kpr-row', '');
    const show = () => { sub.hidden = note.hidden = !open.has(g.name); b.setAttribute('aria-expanded', String(open.has(g.name))); };
    b.append(icon(el('i', 'bi ' + g.icon)), el('span', '', g.name), el('i', 'bi bi-chevron-down kpr-chev'));
    // щелчок не должен доходить до Bootstrap: он закрыл бы меню
    b.addEventListener('click', (e) => { e.preventDefault(); e.stopPropagation(); if (!open.delete(g.name)) open.add(g.name); show(); note.hidden = sub.hidden; });
    to.href = R.url + '#riki/kinopub-redesign/menu';
    to.target = '_blank';
    to.rel = 'noopener';
    note.append('Вернуть в меню слева можно ', to);
    sub.append(...list.map(link));
    li.append(b, sub);
    sub.append(note);
    show();
    return li;
  }

  function avatar() {
    const a = document.querySelector('.kp-avatar'), menu = a && a.parentElement.querySelector('.dropdown-menu'), nav = document.querySelector(NAV);
    if (!menu) return;
    const items = [];
    if (avatarOn && nav) {
      const own = new Set([...menu.querySelectorAll('a[href]')].filter((x) => !x.closest('[data-kpr-av]')).map(keyOf));
      for (const x of nav.querySelectorAll('a[href]')) {
        const k = keyOf(x), name = nameOf(x), u = urlOf(x);
        if (!k || !name || own.has(k) || !isHidden(x) || items.some((y) => y.k === k)) continue;
        items.push({ k, name, href: x.getAttribute('href'), ext: u.host !== location.host, icon: x.querySelector('i'), badge: text(x.querySelector('.kp-badge, .badge')),
          here: u.host === location.host && u.pathname.replace(/\/+$/, '') === location.pathname.replace(/\/+$/, '') });
      }
    }
    const sign = JSON.stringify(items.map((x) => [x.k, x.name, x.href, x.badge, x.here]));
    if (sign === drawn && (menu.querySelector('[data-kpr-av]') || !items.length)) return;
    drawn = sign;
    for (const e of menu.querySelectorAll(':scope > [data-kpr-av]')) e.remove();
    menu.toggleAttribute('data-kpr-avm', !!items.length);
    if (!items.length) return;
    const sort = (list, order) => list.sort((x, y) => rank(order, x.k) - rank(order, y.k));
    const direct = sort(items.filter((x) => DIRECT.includes(x.k)), DIRECT).map(link);
    const rest = items.filter((x) => !DIRECT.includes(x.k));
    const groups = [[GROUPS[0], rest.filter((x) => !contact(x.k))], [GROUPS[1], rest.filter((x) => contact(x.k))]]
      .filter(([, list]) => list.length).map(([g, list]) => group(g, sort(list, g.order)));
    // после «Подарочных карт»; на другой разметке перед последней чертой (над «Выходом»)
    const row = (path) => [...menu.querySelectorAll(':scope > li')].find((li) => { const x = li.querySelector(':scope > a[href]'); return x && keyOf(x) === path; });
    const after = row('/prepay') || row('/payment');
    const last = [...menu.querySelectorAll(':scope > li')].filter((li) => li.querySelector(':scope > hr')).pop() || null;
    let at = after ? after.nextSibling : last;
    for (const e of direct) menu.insertBefore(e, at);
    if (groups.length) {
      const line = el('li'), hr = el('hr', 'dropdown-divider');
      line.setAttribute('data-kpr-av', '');
      line.append(hr);
      for (const e of [line, ...groups]) menu.insertBefore(e, at);
    }
  }

  const find = () => document.querySelector(NAV);
  const update = () => { const nav = find(); if (nav) apply(nav); };

  // пока страница разбирается, помечаем пункты до первой отрисовки
  const early = new MutationObserver(update);
  function ready() {
    early.disconnect();
    const nav = find();
    if (!nav) return;
    const all = () => { apply(nav); remember(nav); avatar(); };
    all();
    new MutationObserver(all).observe(nav, { childList: true, subtree: true, characterData: true });
  }
  if (document.readyState === 'loading') {
    early.observe(document, { childList: true, subtree: true });
    update();
    document.addEventListener('DOMContentLoaded', ready, { once: true });
  } else ready();

  document.addEventListener('kp-softnav:load', () => { update(); avatar(); });
  R.on('menu.hidden', (v) => { hidden = new Set(fix(v)); update(); avatar(); });
  R.on('avatar', (v) => { avatarOn = v; drawn = ''; avatar(); });
})();

};

// ---------------------------------------------------------------------- модуль: icons
MODULES.icons = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';
  // Рисунки: Lucide (lucide.dev), ISC License, Copyright (c) Lucide Contributors. Permission to use, copy, modify, and/or distribute this software for any
  // purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
  // THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE. Свои: аниме (ворота тории), спорт.
  const ring = (x, y, r) => `M${x - r} ${y}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0`;
  const box = (x, y, w, h, r = 2) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${h - 2 * r}a${r} ${r} 0 0 1 ${-r} ${r}h${2 * r - w}a${r} ${r} 0 0 1 ${-r} ${-r}v${2 * r - h}a${r} ${r} 0 0 1 ${r} ${-r}z`;
  // класс значка сайта -> линии
  const ICONS = {
    'stars': 'M12 3l1.9 5.8a2 2 0 0 0 1.3 1.3L21 12l-5.8 1.9a2 2 0 0 0-1.3 1.3L12 21l-1.9-5.8a2 2 0 0 0-1.3-1.3L3 12l5.800-1.900a2 2 0 0 0 1.300-1.300z',
    'bookshelf': 'M16 6l4 14M12 6v14M8 8v12M4 4v16',
    'film': 'M20.2 6 3 11l-.9-2.400c-.3-1.100.3-2.200 1.300-2.500l13.500-4c1.100-.3 2.200.3 2.500 1.300zM6.200 5.300l3.100 3.900M12.400 3.400l3.100 4M3 11h18v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z',
    'tv': box(2, 7, 20, 14) + 'M17 2l-5 5-5-5',
    'brush': 'M2.500 4.500c5 1.600 14 1.600 19 0M5 10.500h14M7.500 6v15M16.500 6v15M12 6v4.500',
    'music-note-beamed': 'M9 18V5l12-2v13' + ring(6, 18, 3) + ring(18, 16, 3),
    'binoculars': ring(12, 12, 9) + 'M3 12h18M12 3a14 14 0 0 1 0 18a14 14 0 0 1 0-18',
    'compass': ring(12, 12, 9) + 'M15.500 8.500l-2 5-5 2 2-5z',
    'camera-video': 'M12 2a3 3 0 0 0-3 3v7a3 3 0 0 0 6 0V5a3 3 0 0 0-3-3zM19 10v2a7 7 0 0 1-14 0v-2M12 19v3',
    'trophy': ring(12, 12, 9) + 'M3 12h18M12 3v18M5.600 5.600c3.500 3.500 3.500 9.300 0 12.800M18.400 5.600c-3.500 3.500-3.500 9.300 0 12.800',
    'eye': ring(12, 12, 9) + 'M10 8.500l5.500 3.500-5.500 3.500z',
    'bookmark': 'M19 21l-7-4-7 4V5a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2z',
    'clock-history': 'M3 12a9 9 0 1 0 9-9a9.750 9.750 0 0 0-6.740 2.740L3 8M3 3v5h5M12 7v5l4 2',
    'bell': 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9M10.300 21a1.940 1.940 0 0 0 3.400 0',
    'collection': 'M7 2h10M5 6h14' + box(3, 10, 18, 12),
    'award': 'M6 9H4.500a2.500 2.500 0 0 1 0-5H6M18 9h1.500a2.500 2.500 0 0 0 0-5H18M5 22h14M10 14.700V17c0 .6-.5 1-1 1.200C7.900 18.800 7 20.200 7 22M14 14.700V17c0 .6.5 1 1 1.200c1.100.6 2 2 2 3.800M18 2H6v7a6 6 0 0 0 12 0z',
    'journal-text': box(5, 3, 14, 18) + 'M9 8h6M9 12h6M9 16h3',
    'book': 'M12 7v14M3 18V4h5a4 4 0 0 1 4 4a4 4 0 0 1 4-4h5v14h-6a3 3 0 0 0-3 3a3 3 0 0 0-3-3z',
    'gem': 'M6 3h12l4 6-10 12L2 9zM2 9h20M12 21L8 9l3-6M12 21l4-12-3-6',
    'envelope': box(2, 4, 20, 16) + 'M22 7l-10 6L2 7',
    'telegram': 'M22 2l-7 20-4-9-9-4zM22 2L11 13',
    'speedometer2': 'M12 14l4-4M3.340 19a10 10 0 1 1 17.320 0',
    'activity': 'M22 12h-4l-3 9L9 3l-3 9H2',
    'megaphone': box(3, 8, 18, 4, 1) + 'M12 8v13M19 12v7a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2v-7M7.500 8a2.500 2.500 0 0 1 0-5C10 3 11.500 5.500 12 8c.5-2.500 2-5 4.500-5a2.500 2.500 0 0 1 0 5',
    'collection-play': box(3, 3, 7, 7, 1) + box(14, 3, 7, 7, 1) + box(3, 14, 7, 7, 1) + box(14, 14, 7, 7, 1),
    'chat-dots': 'M7.900 20A9 9 0 1 0 4 16.100L2 22z',
    'layout-sidebar': box(3, 3, 18, 18) + 'M9 3v18',
    'layout-sidebar-inset': box(3, 3, 18, 18) + 'M9 3v18M16 9l-3 3 3 3',
  };
  const svg = (d) => `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 24 24' fill='none' stroke='#000' stroke-width='1.75' stroke-linecap='round' stroke-linejoin='round'><path d='${d}'/></svg>`)}")`;
  const AT = 'html :is(.kp-nav-link, .kp-topbar .dropdown-menu)';
  GM_addStyle(`${AT} .bi:is(${Object.keys(ICONS).map((k) => '.bi-' + k).join()})::before {
      content: ""; display: block; width: 1.25em; height: 1.25em; margin: -.125em; background: currentColor; mask: var(--kpr-i) center / contain no-repeat;
    }
    ` + Object.entries(ICONS).map(([k, d]) => `${AT} .bi-${k} { --kpr-i: ${svg(d)}; }`).join('\n'));
})();

};

// ---------------------------------------------------------------------- модуль: sheets
MODULES.sheets = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';

  const D = document, html = D.documentElement;
  const sheets = [];
  let cur = null, veil = null, stale = false, under = '', scroll = 0, title = '';
  const page = () => location.pathname + location.search;

  // Метка последнего изменения списков и настроек, видимая без GM (после bfcache значения GM в странице старые).
  // Хранится в localStorage сайта и решает только одно: перечитать страницу или нет
  const MARK = 'kpr-changed';
  const mark = () => { try { return localStorage.getItem(MARK) || ''; } catch (e) { return ''; } };
  let seen = mark();
  R.changed = () => { try { localStorage.setItem(MARK, Date.now() + '.' + Math.random().toString(36).slice(2, 7)); } catch (e) { /* без метки *∕ } };
  R.stale = () => mark() !== seen;
  window.addEventListener('pagehide', () => { seen = mark(); });
  const fits = (s, hash) => (s.match ? s.match(hash) : s.hash === hash);
  const wanted = () => sheets.find((s) => fits(s, location.hash) && (!s.enabled || s.enabled())) || null;
  const shut = (s) => { s.shown = ''; if (s.closed) s.closed(); };

  // спрятать содержимое сайта; нужно ещё до появления body, чтобы каталог не мелькал
  function cover() {
    if (veil) return;
    veil = D.createElement('style');
    veil.textContent = 'html.kpr-set main#content{display:none!important}main#content.ksn-busy~.kpr-sheet{opacity:.5}';
    html.appendChild(veil); html.classList.add('kpr-set');
  }
  function uncover() { if (veil) { veil.remove(); veil = null; } html.classList.remove('kpr-set'); }

  // сайт прокручивает плавно: при открытии и «Назад» место ставим сразу
  const jump = (y) => window.scrollTo({ top: y, behavior: 'instant' });
  // пока лист открыт, под ним ничего не играет: поток мог ещё грузиться, есть кнопка наушников
  const hush = (e) => { if (e.target && e.target.pause) e.target.pause(); };
  // клавиши не доходят до спрятанного плеера (он слушает document). Только остановка: набор, пробел на выключателе и Tab
  // браузер делает сам. Поля и меню сайта в шапке получают клавиши как обычно
  const mute = (e) => {
    const t = e.target, node = cur && cur.el;
    if (e.code === 'KeyB' && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) return;   // ⌘B / Ctrl+B: меню слева
    if (node && !node.contains(t) && t.closest && !t.closest('main#content') && (t.isContentEditable || t.closest('input,textarea,select,.dropdown'))) return;
    if (cur && cur.keys && (node.contains(t) || t === D.body)) cur.keys(e);
    e.stopImmediatePropagation();
  };
  function guard(on) {
    const f = on ? 'addEventListener' : 'removeEventListener';
    D[f]('play', hush, true); D[f]('playing', hush, true); window[f]('keydown', mute, true);
  }

  // пока открыт лист со своим пунктом в меню слева, подсвечен этот пункт, а не страница под листом. Зовут повторно: после
  // перехода softnav подсвечивает пункт страницы заново, его и гасим; закрыли лист ('') — возвращаем
  let ours = '', lit = null;
  function light(hash) {
    ours = hash;
    for (const a of D.querySelectorAll('.kp-sidebar a[data-kpr-sheet]')) a.classList.toggle('active', a.dataset.kprSheet === hash);
    const other = D.querySelector('.kp-sidebar .kp-nav-link.active:not([data-kpr-sheet])');
    if (hash) { if (other) { lit = other; other.classList.remove('active'); } return; }
    if (lit && !other) lit.classList.add('active');
    lit = null;
  }

  // пункты листа: в меню слева и под аватаркой, над «Выходом»; on: false убирает, beta: плашка «Бета» у названия.
  // Слева: после первого пункта сайта, а служебный (last) внизу за чертой, над «Держать открытым»
  GM_addStyle('.kp-nav .kpr-nav-line{flex:none;margin:auto 0 var(--kp-space-2);border:0;border-top:1px solid var(--kp-line);opacity:1}'
    + '.kp-nav:has(.kpr-nav-line:not([data-kpr-off])) .ks-pin-wrap{margin-top:var(--kp-space-2)}'
    + '.kp-nav .kp-nav-link .kpr-nav-beta{flex:none;margin-left:-6px}.kpr-nav-beta{padding:3px 5px;border-radius:var(--rk-r-full);background:color-mix(in srgb,var(--kp-accent) 16%,transparent);color:var(--kp-accent);font-size:var(--rk-fs-xs);font-weight:var(--rk-fw-bold);line-height:1}');
  function menus(hash, name, icon, { on = true, last = false, beta = false } = {}) {
    const had = (box, tag) => box.querySelector(tag + '[data-kpr-sheet="' + hash + '"]');
    if (!on) { for (const x of D.querySelectorAll('[data-kpr-sheet="' + hash + '"]')) x.remove(); return; }
    const make = (tag, cls) => { const n = D.createElement(tag); n.className = cls; return n; };
    const entry = (cls, extra) => {
      const a = make('a', cls), text = make('span', '');
      a.href = hash; text.textContent = name;
      a.append(make('i', 'bi ' + icon + extra), text);
      if (beta) { const mark = make('span', 'badge kpr-nav-beta'); mark.textContent = 'Бета'; a.append(mark); }
      R.sheets.link(a, hash);
      return a;
    };
    const nav = D.querySelector('.kp-sidebar .kp-nav');
    if (nav && !had(nav, 'a')) {
      const a = entry('kp-nav-link', ''), first = nav.querySelector('a.kp-nav-link');
      a.dataset.kprSheet = hash;
      if (last) { const line = make('hr', 'kpr-nav-line'); line.dataset.kprSheet = hash; nav.insertBefore(line, nav.querySelector('.ks-pin-wrap')); line.after(a); }
      else if (first) first.after(a); else nav.append(a);
    }
    const av = D.querySelector('.kp-avatar'), menu = av && av.parentElement.querySelector('.dropdown-menu');
    if (!menu || had(menu, 'li')) return;
    const li = make('li', '');
    li.dataset.kprSheet = hash;
    li.append(entry('dropdown-item', ' me-2'));
    menu.insertBefore(li, [...menu.querySelectorAll(':scope > li')].filter((x) => x.querySelector(':scope > hr')).pop() || null);
  }

  function show(s) {
    cover();
    if (D.readyState === 'loading') return;   // соберём на DOMContentLoaded
    const first = !cur, fresh = cur !== s;
    if (fresh && cur) { cur.y = window.scrollY; cur.el.remove(); shut(cur); }
    if (!s.el) { s.el = s.node(); s.el.classList.add('kpr-sheet'); }
    const main = D.querySelector('main#content');
    if (!s.el.isConnected) { if (main) main.after(s.el); else D.body.append(s.el); }
    if (first) title = D.title;
    if (D.title !== s.title) D.title = s.title;
    cur = s;
    if (first) {
      under = page();
      guard(true);
      for (const v of D.querySelectorAll('video')) v.pause();
      // и после закрытия Плеер не берёт пробел и стрелки, пока по нему не щёлкнули: для него это нажатие мимо
      s.el.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    }
    const turned = !!s.match && s.shown !== location.hash;
    if (!fresh && !turned) return;
    s.shown = location.hash;
    s.draw();
    if (!fresh) return;
    jump(s.y || 0);
    const h = s.heading && s.heading();
    if (h) h.focus({ preventScroll: true });
  }
  function hide(back) {
    uncover();
    if (!cur) return;
    const s = cur;
    cur = null;
    guard(false);
    s.y = 0;
    s.el.remove();
    shut(s);
    if (D.title === s.title) D.title = title;
    if (back) jump(scroll);
  }

  const film = (p) => (p.split('?')[0].match(/\/item\/view\/(\d+)/) || [])[1];
  const sameFilm = (a, b) => !!film(a) && film(a) === film(b);
  // адрес сменился: кнопки браузера, ручная правка, переход без перезагрузки
  function moved(e) {
    const s = wanted();
    if (s) {
      if (stale) location.reload();
      else { if (!cur) scroll = window.scrollY; show(s); }
    }
    // ушли на другую страницу: прежнюю не показываем, ждём, пока softnav подменит содержимое
    // Тот же фильм под другим адресом (Плеер дописал /sNeM, пока лист был открыт) — та же страница
    else if (cur && (!e || page() === under || sameFilm(page(), under))) hide(true);
    else if (!cur) uncover();
  }
  function swapped() {
    if (!cur) return;
    const s = wanted();
    if (!s) { hide(false); return; }
    under = page(); show(s);
  }
  window.addEventListener('popstate', moved);
  window.addEventListener('hashchange', moved);
  D.addEventListener('kp-softnav:before', () => { if (cur) queueMicrotask(swapped); });
  D.addEventListener('kp-softnav:load', () => { if (cur) swapped(); else if (wanted()) show(wanted()); if (ours) light(ours); });
  // вернулись «Назад» из кэша браузера, а пока нас не было что-то поменяли: значения GM в этой вкладке старые
  window.addEventListener('pageshow', (e) => { if (e.persisted && R.stale()) { stale = true; if (cur) location.reload(); } });

  function ready() {
    const s = wanted();
    if (!s) return;
    if (D.querySelector('main#content')) show(s); else uncover();
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', ready, { once: true });

  R.sheets = {
    light, menus,
    add(s) {
      sheets.push(s);
      if (wanted() !== s) return;
      cover();
      // страница уже собрана (Violentmonkey бывает позже неё): рисуем, когда скрипт дочитан, иначе лист застанет себя недописанным
      if (D.readyState !== 'loading') queueMicrotask(ready);
    },
    // replace — не новая запись истории, а поправка текущей (фильтры внутри листа)
    open(hash, replace) {
      const s = sheets.find((x) => fits(x, hash));
      if (!s || (cur === s && (!s.match || s.shown === hash))) return;
      if (!cur) scroll = window.scrollY;
      s.y = 0;
      // копия состояния записи softnav: по ней он узнаёт, что страница под листом та же
      if (location.hash !== hash) {
        const state = Object.assign({}, history.state);
        if (!replace) delete state.kprb;   // место на прежней странице листа
        history[replace ? 'replaceState' : 'pushState'](state, '', page() + hash);
      }
      if (stale) location.reload(); else show(s);
    },
    // ссылка на лист: обычный клик открывает его поверх страницы, ⌘ и средняя кнопка — как любую ссылку
    link(a, hash) {
      a.addEventListener('click', (e) => {
        if (!e.isTrusted || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault(); R.sheets.open(hash);
      });
    },
    // выключили настройку открытого листа
    check() { if (cur && cur.enabled && !cur.enabled()) hide(true); },
  };
})();

};

// ---------------------------------------------------------------------- модуль: catalog
MODULES.catalog = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
const kpFind = (() => {
  const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9 };
  const plain = (s) => String(s || '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/&/g, ' and ')
    .trim().replace(/^(?:(?:the|an?|le|la|les|un|une|der|die|das|el|los|las|il|lo) |l['’])/, '')
    .split(/[^\p{L}\p{N}]+/u).map((w) => ROMAN[w] || w).join('');
  const parts = (s) => String(s || '').split(' / ').map((x) => plain(x.replace(/\s*\((?:19|20)\d\d\)\s*$/, ''))).filter(Boolean);
  // «The Conjuring 2: The Enfield Poltergeist» -> «The Conjuring 2». Номер или «часть» после двоеточия — другой фильм серии: не режем
  function short(orig) {
    const s = String(orig || ''), i = s.indexOf(':');
    if (i < 0 || /\d|\b(?:part|chapter|vol|volume|episode|book|[ivx]{2,})\b|часть|глава/i.test(s.slice(i + 1))) return '';
    const head = plain(s.slice(0, i));
    return head.length >= 4 ? head : '';
  }
  // что набрать в поиске сайта: «русское / оригинал», как у кнопки Кинопоиска; иероглифы и прочее — только русское
  function query(ru, orig) {
    const latin = /^[\x20-\u024f\u2018-\u201d]+$/.test(orig || '');
    if (ru && orig && latin && plain(ru) !== plain(orig)) return `${ru} / ${orig}`;
    return ru || orig || '';
  }
  // rows: что в выдаче (сериалы и 3D вызывающий уже убрал); want: { ru, orig, year }.
  // Ответ: { state: 'yes', row } | { state: 'no' } | { state: 'doubt' }. Совпадение: точный год и (русское или оригинал).
  function pick(rows, want) {
    const ru = parts(want.ru), orig = parts(want.orig), head = short(want.orig);
    const hits = rows.map((row) => {
      const names = new Set((row.names || []).flatMap(parts));
      return { row, ru: ru.some((n) => names.has(n)), orig: orig.some((n) => names.has(n)), head: !!head && names.has(head) };
    }).filter((h) => h.ru || h.orig || h.head);
    const same = hits.filter((h) => h.row.year === want.year);
    // короткое название без русского совпадения — только если кандидат один
    let cand = same.filter((h) => h.ru || h.orig);
    if (!cand.length && same.length === 1) cand = same;
    if (hits.some((h) => !h.row.year)) return { state: 'doubt' };
    if (cand.length > 1) cand = cand.filter((h) => h.ru && (h.orig || h.head));   // решает второе название
    if (cand.length === 1) return { state: 'yes', row: cand[0].row };
    return { state: same.length || hits.some((h) => Math.abs(h.row.year - want.year) <= 1) ? 'doubt' : 'no' };
  }
  // kind — подпись вида на карточке, href — куда она ведёт, meta — строки под названием (годы, сезоны)
  const serial = ({ kind, href, meta }) => /сериал|шоу/i.test(kind || '') || /\/s[1-9]\d*e\d+/.test(href || '')
    || /\d+\s*(сезон|сери[яий]|эпизод)|(сезон|серия|эпизод)\s*\d/i.test(meta || '');
  return { plain, parts, query, pick, serial };
})();

(function () {
  'use strict';

  const ID_RE = /\/item\/view\/(\d+)/;
  const FILM_PAGE = /^\/item\/view\/(\d+)/;
  const CARD = 'a.kp-poster, .kp-item-row';
  const BOX = '.kp-grid, .kp-item-rows, .kp-strip-track';
  const PLAYER = '.up-root, .kp-player';
  const GRAVE_HASH = '#riki-graveyard';
  // свои списки пользователя: там ничего не прячем
  const OWN_LISTS = /^\/(history|favorites|watchlist|media\/new-serial-episodes)(\/|$)/;

  let watchedOn = R.val('watched'), buryOn = R.val('bury'), seenOn = R.val('seen');
  let hideWatched = GM_getValue('hideWatched', false) === true;

  const filmId = () => (location.pathname.match(FILM_PAGE) || [])[1] || null;
  // где что действует: кладбище в каталогах, поиске, подборках и похожих; «просмотренное» нигде на странице фильма
  const buryHere = () => buryOn && !OWN_LISTS.test(location.pathname);
  const watchedHere = () => watchedOn && !OWN_LISTS.test(location.pathname) && !filmId();

  const el = (tag, cls, txt) => { const e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; return e; };
  function graveIcon() {
    const NS = 'http://www.w3.org/2000/svg', s = document.createElementNS(NS, 'svg'), p = document.createElementNS(NS, 'path');
    s.setAttribute('viewBox', '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('class', 'kpr-gi');
    p.setAttribute('d', 'M6 21V10a6 6 0 0 1 12 0v11M4 21h16M12 8.5v7M9.5 11h5');
    s.appendChild(p);
    return s;
  }

  // ---------- кладбище ----------
  let dead = new Map();   // id -> запись: только похороненные сейчас
  const isRec = (x) => !!x && typeof x === 'object' && x.t > 0;
  function loadDead() {
    const m = new Map();
    for (const k of GM_listValues()) {
      if (!k.startsWith('g.')) continue;
      const x = GM_getValue(k);
      if (isRec(x) && !x.off) m.set(k.slice(2), x);
    }
    dead = m;
  }
  function readOne(id) {
    const x = GM_getValue('g.' + id);
    if (isRec(x) && !x.off) dead.set(id, x); else dead.delete(id);
  }
  // пишется только по действию пользователя: вызывать из обработчиков настоящих (isTrusted) событий.
  // Перед записью перечитываем: соседняя вкладка могла успеть своё, а у нас в памяти старое
  function writeDead(id, info) {
    if (R.backupTouch) R.backupTouch();   // снимок прежнего (backup.js), первый раз за день
    const cur = GM_getValue('g.' + id), old = isRec(cur) ? cur : {};
    const t = Math.max(Date.now(), (old.t || 0) + 1);
    const rec = info ? { t, title: info.title || old.title || '', sub: info.sub || old.sub || '', poster: info.poster || old.poster || '' }
      : { t, title: old.title || '', sub: old.sub || '', poster: old.poster || '', off: 1 };
    GM_setValue('g.' + id, rec);
    if (info) dead.set(id, rec); else dead.delete(id);
    GM_setValue('rev', { id, t });
    R.changed();
  }
  R.bury = writeDead;   // «Неинтересно» из карточки фильма в «Моей карте» (mymap-views.js)

  // ---------- какие карточки прятать ----------
  const hrefOf = (card) => {
    const a = card.matches('a') ? card : card.querySelector('a.kp-item-row-poster[href], a[href*="/item/view/"]');
    return (a && a.getAttribute('href')) || '';
  };
  const idOf = (card) => (hrefOf(card).match(ID_RE) || [])[1] || card.getAttribute('data-kp-item') || null;
  // то, что убирать из ряда: прямой потомок сетки (карточка может лежать в обёртке)
  function unitOf(card) {
    let n = card;
    while (n.parentElement && !n.parentElement.matches(BOX)) n = n.parentElement;
    return n.parentElement ? n : card;
  }
  function setMark(node, v) {
    if (v) { if (node.getAttribute('data-riki-hide') !== v) node.setAttribute('data-riki-hide', v); }
    else if (node.hasAttribute('data-riki-hide')) node.removeAttribute('data-riki-hide');
  }
  function mark(card) {
    if (card.closest('#kpr-graveyard')) return;
    const id = idOf(card);
    if (!id) return;
    recall(card, id);
    wlBadge(card);
    const v = buryHere() && dead.has(id) ? 'grave' : watchedHere() && hideWatched && !card.dataset.kprKp && card.classList.contains('is-watched') ? 'watched' : '';
    const unit = unitOf(card);
    if (unit.classList.contains('kpr-out')) return;   // идёт плавный уход: display:none поставим после него
    setMark(card, v);
    if (unit !== card) setMark(unit, v);
  }
  // подсказки поиска: похороненный пункт убираем совсем, чтобы стрелки и Enter не выбирали невидимое
  function dropSuggest(a) {
    const m = (a.getAttribute('href') || '').match(ID_RE);
    if (m && buryHere() && dead.has(m[1])) (a.closest('li') || a).remove();
  }
  function scan(root) {
    if (root.matches && root.matches(CARD)) mark(root);
    for (const c of root.querySelectorAll(CARD)) mark(c);
    for (const a of root.querySelectorAll('.kp-typeahead a[href]')) dropSuggest(a);
  }
  const rescan = () => { scan(document); refresh(); };

  // ---------- кнопки над списком: «Скрыть просмотренное» и кладбище, в шапке страницы у вкладок ----------
  const main = () => document.querySelector('main#content');
  const filmCards = (root) => [...root.querySelectorAll(CARD)].filter((c) => idOf(c) && !c.closest('#kpr-graveyard'));
  let tools = null, empty = null;   // { toggle, tomb, box: своя обёртка, если вкладок нет }

  const icon = (name) => { const i = el('i', 'bi bi-' + name); i.setAttribute('aria-hidden', 'true'); return i; };
  function makeTools() {
    const toggle = el('button', 'kpr-hide'), tomb = el('a', 'kpr-tomb');
    toggle.type = 'button';
    const label = el('span');
    label.append(el('span', 'kpr-w', 'Скрыть '), el('span', 'kpr-l', 'просмотренное'));   // на телефоне остаётся одно слово
    toggle.append(icon('eye-slash'), label, el('span', 'kpr-n'));
    toggle.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      hideWatched = !hideWatched;
      GM_setValue('hideWatched', hideWatched);
      R.changed();
      budget = BUDGET;
      rescan();
    });
    tomb.href = GRAVE_HASH;
    R.sheets.link(tomb, GRAVE_HASH);
    tomb.append(graveIcon(), el('span'));
    return { toggle, tomb, box: null, at: null };
  }
  // рядом с вкладками; без них в шапке справа (перед кнопкой фильтра); отдельной строкой, только если шапки нет
  function place(m, t, cards) {
    const head = m.querySelector('.kp-page-head');
    const controls = head && head.querySelector(':scope > div.kp-controls');   // форму с полями не трогаем
    if (controls) {
      controls.classList.add('kpr-host');
      controls.prepend(t.tomb, t.toggle);   // растут влево, вкладки стоят на месте
      t.at = controls;
      return;
    }
    t.box = el('div', head ? 'kpr-bar kpr-in-head' : 'kpr-bar');
    t.box.append(t.tomb, t.toggle);
    if (head) {
      let filter = head.querySelector('[data-bs-target="#kpFilters"]');
      while (filter && filter.parentElement !== head) filter = filter.parentElement;
      head.insertBefore(t.box, filter);
    } else (cards[0].closest(BOX) || unitOf(cards[0])).before(t.box);
    t.at = t.box;
  }
  function drop() {
    if (tools) {
      tools.toggle.remove();
      tools.tomb.remove();
      if (tools.box) tools.box.remove(); else if (tools.at) tools.at.classList.remove('kpr-host');
    }
    if (empty) empty.remove();
    tools = empty = null;
  }

  function refresh() {
    const m = main();
    if (!m || filmId() || OWN_LISTS.test(location.pathname)) { drop(); later(); return; }
    const cards = filmCards(m);
    let watched = 0, grave = 0;
    for (const c of cards) {
      const v = c.getAttribute('data-riki-hide');
      if (v === 'watched') watched++; else if (v === 'grave') grave++;
    }
    if (!cards.length || (!watchedOn && !grave)) { drop(); later(); return; }
    // вкладки могли дойти позже карточек: переставляем
    const head = m.querySelector('.kp-page-head'), controls = head && head.querySelector(':scope > div.kp-controls');
    if (!tools || !tools.toggle.isConnected || !m.contains(tools.toggle) || (controls && tools.at !== controls) || (head && !head.contains(tools.at))) {
      drop();
      tools = makeTools();
      place(m, tools, cards);
    }
    const { toggle, tomb } = tools;
    toggle.hidden = !watchedOn;
    const n = hideWatched && watched ? String(watched) : '';
    const count = toggle.lastChild;
    if (count.textContent !== n) count.textContent = n;
    const title = 'Скрыть просмотренное' + (n ? '. Скрыто просмотренных: ' + n : '');
    if (toggle.title !== title) { toggle.title = title; toggle.setAttribute('aria-label', title); }
    if (toggle.getAttribute('aria-pressed') !== String(hideWatched)) toggle.setAttribute('aria-pressed', String(hideWatched));
    tomb.hidden = !grave;
    if (grave && tomb.lastChild.textContent !== String(grave)) {
      tomb.lastChild.textContent = String(grave);
      tomb.title = 'В кладбище на этой странице: ' + grave;
      tomb.setAttribute('aria-label', tomb.title);
    }
    // всё скрыто: пустое место не должно выглядеть поломкой
    if (watched + grave === cards.length && document.readyState !== 'loading') {
      if (!empty || !empty.isConnected) {
        empty = el('div', 'kp-empty kpr-empty', 'Всё на этой странице скрыто.');
        (cards[0].closest(BOX) || unitOf(cards[0])).before(empty);
      }
    } else if (empty) { empty.remove(); empty = null; }
    later();
  }

  // ---------- «Неинтересно» ----------
  // постер в хранилище: со своего сайта только путь (зеркало может смениться)
  function posterOf(img) {
    const raw = img && (img.getAttribute('src') || img.getAttribute('data-src'));
    if (!raw) return '';
    try {
      const u = new URL(raw, location.href);
      if (!/^https?:$/.test(u.protocol)) return '';
      return u.origin === location.origin ? u.pathname + u.search : u.href;
    } catch (e) { return ''; }
  }
  const textOf = (n) => (n ? n.textContent.replace(/\s+/g, ' ').trim().slice(0, 300) : '');
  const cardInfo = (card) => ({
    title: textOf(card.querySelector('.kp-poster-title, .kp-item-row-name')),
    sub: textOf(card.querySelector('.kp-poster-sub, .kp-item-row-sub')),
    poster: posterOf(card.querySelector('.kp-poster-img img, .kp-item-row-poster img')),
  });

  function bury(card) {
    const id = idOf(card);
    if (!id) return;
    const info = cardInfo(card), unit = unitOf(card);
    dropToast(id);
    unit.classList.add('kpr-out');
    writeDead(id, info);
    toast((info.title ? '«' + info.title + '»' : 'Фильм') + ' в кладбище', () => {
      writeDead(id, null);
      rescan();
      filmButton();
      drawGrave();
    });
    budget = BUDGET;
    setTimeout(() => { unit.classList.remove('kpr-out'); rescan(); if (filmId()) filmButton(); }, 260);
  }

  // несколько секунд с кнопкой «Вернуть» (если есть что возвращать); под курсором не пропадает
  let toasts = null;
  // other: [подпись, действие] — вторая кнопка
  function toast(text, undo, other) {
    if (!toasts || !toasts.isConnected) { toasts = el('div', 'kpr-toasts'); toasts.setAttribute('role', 'status'); document.body.appendChild(toasts); }
    const t = el('div', 'kpr-toast');
    t.append(el('span', '', text));
    let timer = 0;
    const arm = () => { clearTimeout(timer); timer = setTimeout(() => t.remove(), 7000); };
    for (const [label, run] of [undo && ['Вернуть', undo], other].filter(Boolean)) {
      const b = el('button', 'btn btn-secondary btn-sm', label);
      b.type = 'button';
      b.addEventListener('click', (e) => {
        if (!e.isTrusted) return;
        clearTimeout(timer);
        t.remove();
        run();
      });
      t.append(b);
    }
    t.addEventListener('mouseenter', () => clearTimeout(timer));
    t.addEventListener('mouseleave', arm);
    toasts.appendChild(t);
    while (toasts.children.length > 3) toasts.firstChild.remove();
    arm();
    return t;
  }

  // ---------- страница фильма ----------
  function filmButton() {
    const id = filmId(), m = main();
    let b = m && m.querySelector('.kpr-film');
    if (!m || !id || !buryOn) { if (b) b.remove(); return; }
    if (!b) {
      // разметка страницы фильма может отличаться: запасное место сразу после h1
      const stack = m.querySelector('.kp-stack'), head = m.querySelector('.kp-page-head'), h1 = m.querySelector('h1');
      if (!stack && !head && !h1) return;
      b = el('button', 'btn btn-secondary kpr-film');
      b.type = 'button';
      b.addEventListener('click', (e) => {
        if (!e.isTrusted) return;
        const cur = filmId(), root = main();
        if (!cur || !root) return;
        if (dead.has(cur)) writeDead(cur, null);
        else {
          const og = document.querySelector('meta[property="og:image"]');
          writeDead(cur, {
            title: textOf(root.querySelector('.kp-page-head h1') || root.querySelector('h1')),
            sub: textOf(root.querySelector('.kp-head-orig')),
            poster: posterOf(root.querySelector('img.kp-cover')) || posterOf(og && { getAttribute: (n) => (n === 'src' ? og.getAttribute('content') : null) }),
          });
        }
        rescan();
        filmButton();
      });
      if (stack) stack.appendChild(b); else if (head) head.appendChild(b); else h1.after(b);
    }
    const state = dead.has(id) ? '1' : '0';
    if (b.dataset.dead !== state) {
      b.dataset.dead = state;
      b.textContent = '';
      b.append(graveIcon(), document.createTextNode(state === '1' ? 'В кладбище, вернуть' : 'Неинтересно'));
    }
  }

  // ---------- наблюдение ----------
  function startCards() {
    new MutationObserver((records) => {
      let changed = false;
      for (const r of records) {
        const t = r.target;
        if (r.type === 'attributes') {
          // «просмотрено» переключили на месте
          if (t.matches(CARD)) { siteChanged(t, r.oldValue); mark(t); changed = true; }
          else if (t.closest('[data-kp-fav]') && !t.matches('[data-kp-fav]')) wlNative(t);
          continue;
        }
        if (!r.addedNodes.length || t.closest(PLAYER)) continue;   // плеер меняет разметку весь фильм
        if (document.readyState !== 'loading' && t.closest('[data-kp-fav]')) wlNative(t);
        for (const n of r.addedNodes) {
          if (n.nodeType !== 1 || /^kpr-(bar|hide|tomb|n|bury|seen|later|like|llike|lfilm|lmark|act|item|lbl|pick|empty|toast|toasts|film|wseen|more|gi)\b/.test(n.getAttribute('class') || '')) continue;
          const card = t.closest(CARD);   // карточку разбор страницы мог дать раньше её ссылки
          if (card) mark(card);
          else if (n.matches('a[href]') && t.closest('.kp-typeahead')) dropSuggest(n);
          else scan(n);
          if (!card && (n.matches(CARD) || n.querySelector(CARD))) changed = true;
        }
      }
      if (changed) refresh();
    }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });

    startActs();

    const whole = () => { rescan(); filmButton(); filmSeen(); wlSync(); wlFilm(); likeFilm(); };
    if (document.readyState === 'loading') { document.addEventListener('DOMContentLoaded', () => { whole(); initial = false; }, { once: true }); whole(); }
    else { whole(); initial = false; }
    // мягкий переход: пометить новую страницу сразу, раньше прыжка из поиска (он слушает то же событие позже нас)
    document.addEventListener('kp-softnav:before', leavePage);
    document.addEventListener('kp-softnav:load', () => { whole(); enterPage(); });

    R.on('watched', (v) => { watchedOn = v; whole(); });
    R.on('bury', (v) => { buryOn = v; actRefresh(); whole(); });
    R.on('seen', (v) => { seenOn = v; actRefresh(); filmSeen(); });
    R.on('filmbase', (v) => { likeOn = v; actRefresh(); likeFilm(); });
    R.on('later', (v) => { watchLaterOn = v; if (!v) wlClose(); actRefresh(); wlPaintAll(); });
    // другие вкладки
    let rev = (GM_getValue('rev') || {}).t || 0;
    GM_addValueChangeListener('rev', (k, o, v, remote) => {
      if (!remote || !v || !v.id) return;
      rev = v.t;
      if (v.id === '*') loadDead(); else readOne(String(v.id));   // '*': загрузили копию, изменилось многое
      whole();
      drawGrave();
    });
    R.graveReload = () => { loadDead(); whole(); drawGrave(); };   // то же в этой вкладке
    GM_addValueChangeListener('hideWatched', (k, o, v, remote) => { if (remote) { hideWatched = v === true; rescan(); } });
    // вкладка вернулась (в том числе кнопкой «Назад» из bfcache): пока её не было, список мог измениться
    const back = (force) => {
      const now = (GM_getValue('rev') || {}).t || 0, hw = GM_getValue('hideWatched', false) === true;
      if (!force && now === rev && hw === hideWatched) return;
      rev = now;
      hideWatched = hw;
      loadDead();
      whole();
      drawGrave();
    };
    // изменения из других вкладок и из панели видны при следующей загрузке: ставим метку для вкладок, что ждут в bfcache
    const sig = [rev, hideWatched, ...Object.entries(R._.doc.items).map(([k, x]) => k + ':' + (+x.t || 0)).sort()].join();
    try { if (localStorage.getItem('kpr-sig') !== sig) { localStorage.setItem('kpr-sig', sig); R.changed(); } } catch (err) { /* без метки *∕ }
    // «Назад» из bfcache: значения GM здесь старые (VM 2.50.0 их не досылает), перечитываем перезагрузкой, но только если метка изменилась.
    // Запущенный плеер ради этого не трогаем: свежее придёт с любым следующим переходом.
    window.addEventListener('pageshow', (e) => {
      if (!e.persisted) return;
      loadSeen();   // пока страница лежала в памяти, отмечали на других
      rescan();
      filmSeen();
      wlPaintAll();
      if (!R.stale()) { later(); return; }
      if (filmId() && [...document.querySelectorAll('video')].some((v) => !v.paused || v.currentTime > 0)) { back(true); return; }
      location.reload();
    });
    // вкладка показана: могло измениться хранилище, и в фоне догрузка не шла
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { back(false); later(); } });
  }

  const DUST_MS = 950, DUST_N = 110, DUST_PAD = 48;
  function goldDust(node) {
    const r = node && node.getBoundingClientRect();
    if (!r || !r.width || r.bottom < 0 || r.top > innerHeight) return;
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if ([...document.querySelectorAll('.up-root video')].some((v) => !v.paused)) return;   // идёт фильм: не отвлекаем и не грузим
    const cv = el('canvas', 'kpr-dust'), k = Math.min(2, devicePixelRatio || 1), w = r.width + DUST_PAD * 2, h = r.height + DUST_PAD * 2;
    cv.width = w * k; cv.height = h * k;
    cv.setAttribute('aria-hidden', 'true');
    cv.style.cssText = `left:${r.left - DUST_PAD}px;top:${r.top - DUST_PAD}px;width:${w}px;height:${h}px`;
    const g = cv.getContext('2d');
    if (!g) return;
    g.scale(k, k);
    g.fillStyle = getComputedStyle(document.documentElement).getPropertyValue('--kpr-gold').trim();
    // волна идёт снизу вверх: верхние пылинки стартуют позже
    const dots = Array.from({ length: DUST_N }, () => {
      const y = Math.random();
      return { x: DUST_PAD + Math.random() * r.width, y: DUST_PAD + y * r.height, at: (1 - y) * .35 + Math.random() * .1, vx: (Math.random() - .5) * 34, vy: -14 - Math.random() * 44, s: 1 + Math.random() * 1.8 };
    });
    document.body.append(cv);
    let from = 0;
    const step = (now) => {
      from = from || now;
      const t = (now - from) / DUST_MS;
      if (t >= 1 || !cv.isConnected) { cv.remove(); return; }
      g.clearRect(0, 0, w, h);
      for (const d of dots) {
        const p = (t - d.at) / (1 - d.at);
        if (p <= 0) continue;
        g.globalAlpha = Math.sin(Math.PI * p) * .9;
        const e = 1 - (1 - p) * (1 - p);
        g.fillRect(d.x + d.vx * e, d.y + d.vy * e, d.s, d.s);
      }
      requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // send — fetch нужного мира. Ответ 400: берём ключ со свежей страницы и повторяем один раз; ключа из заголовка сайту достаточно
  async function csrfFetch(send, url, init) {
    const r = await send(url, init);
    if (r.status !== 400) return r;
    const META = 'meta[name="csrf-token"]', to = document.querySelector(META);
    const text = await send('/favorites', { credentials: 'same-origin' }).then((p) => (p.ok ? p.text() : ''), () => '');
    const from = new DOMParser().parseFromString(text, 'text/html').querySelector(META);
    if (!to || !from || !from.content) return r;
    to.content = from.content;
    const headers = new Headers(init.headers);
    headers.set('X-CSRF-Token', from.content);
    return send(url, { ...init, headers });
  }

  const SEEN_KEY = 'kpr-seen', SEEN_TTL = 30 * 60000, SEEN_WAIT = 30000, KIND_WAIT = 15000;
  const SERIAL_PAGES = /^\/(serial|docuserial|tvshow)(\/|$)/, FILM_PAGES = /^\/movie(\/|$)/;
  const lengths = R.gm('dur.');   // что длительности уже знают о фильме
  let seen = new Map();           // id -> [1 | 0, когда, подтверждено сервером]: то, что изменили здесь
  const jobs = [];                // { id, on }, ещё не отправленные
  let sending = null;
  const kinds = new Map(), checking = new Set(), undos = new Map();   // id -> 'film' | 'serial'; кого проверяем; плашки «Вернуть»
  const born = new WeakMap();     // карточка -> когда получены её данные
  const nav = performance.getEntriesByType('navigation')[0];
  const docBorn = nav && nav.type === 'back_forward' ? 0 : performance.timeOrigin;   // «Назад» может отдать старый HTML
  let initial = true;             // идут карточки самой страницы, не дописанные позже

  function loadSeen() {
    const m = new Map();
    try {
      for (const [id, v] of Object.entries(JSON.parse(sessionStorage.getItem(SEEN_KEY)) || {})) if (v && Date.now() - v[1] < SEEN_TTL) m.set(id, v);
    } catch (e) { /* нет записей *∕ }
    seen = m;
  }
  function keepSeen(id, on, sure) {
    if (on === null) seen.delete(id); else seen.set(id, [on ? 1 : 0, Date.now(), sure ? 1 : 0]);
    try { sessionStorage.setItem(SEEN_KEY, JSON.stringify(Object.fromEntries([...seen].slice(-200)))); } catch (e) { /* только до перезагрузки *∕ }
  }

  // 'film' | 'serial' | '' (неизвестно): отметку шлём только точному фильму
  function kindOf(card) {
    if (card.dataset.kprKp) return card.dataset.kprSerial ? 'serial' : 'film';   // карточка базы: вид известен, страница под листом ни при чём
    const id = idOf(card), type = textOf(card.querySelector('.kp-type')).toLowerCase(), x = lengths.GM_getValue('v2:' + id);
    if (kpFind.serial({ kind: type, href: hrefOf(card) }) || SERIAL_PAGES.test(location.pathname)
      || kinds.get(id) === 'serial' || (x && x.t === 'serial')) return 'serial';
    return type === 'фильм' || FILM_PAGES.test(location.pathname) || kinds.get(id) === 'film' || (x && x.t === 'movie') ? 'film' : '';
  }
  // то же по странице фильма: списки плеера, что и у длительностей. Отказ сервера — исключение с его кодом
  async function readKind(url) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), KIND_WAIT);
    try {
      const r = await fetch(url, { credentials: 'same-origin', signal: ctl.signal });
      if (!r.ok) throw Object.assign(new Error('страница фильма: ответ ' + r.status), { status: r.status });
      const html = await r.text();
      const data = (re) => { try { const x = JSON.parse((html.match(re) || [])[1]); return Array.isArray(x) ? x : []; } catch (e) { return []; } };
      const list = data(/PLAYER_PLAYLIST\s*=\s*(\[[\s\S]*?\]);\s*window\.PLAYER_START_INDEX/);
      if ([...list, ...data(/PLAYER_SEASONS\s*=\s*(\[[\s\S]*?\]);/)].some((e) => e && e.season > 0)) return 'serial';
      return list.length ? 'film' : '';
    } finally { clearTimeout(t); }
  }
  async function askKind(card) {
    try { return await readKind(new URL(hrefOf(card), location.href)); } catch (e) { return ''; }
  }
  const busy = (id) => (sending && sending.id === id) || jobs.some((j) => j.id === id);
  const cardsOf = (id) => [...document.querySelectorAll(CARD)].filter((c) => !c.closest('#kpr-graveyard') && idOf(c) === id);
  const nativeBox = (card) => card.querySelector('input[data-kp-watching]');

  function checkIcon() {
    const s = graveIcon();
    s.firstChild.setAttribute('d', 'M5 12.5l4.5 4.5L19 7.5');
    return s;
  }
  // вид пункта меню по карточке; у сериала (узнали позже) его нет
  function dressSeen(card) {
    const b = card.querySelector('.kpr-seen');
    if (!b) return;
    if (!seenOn || kindOf(card) === 'serial') { b.remove(); actState(); return; }
    const wait = checking.has(idOf(card));
    if (b.classList.contains('kpr-wait') !== wait) { b.classList.toggle('kpr-wait', wait); b.setAttribute('aria-busy', String(wait)); }
    const on = card.classList.contains('is-watched'), title = on ? 'Снять отметку' : 'Отметить просмотренным';
    if (b.title !== title) { b.title = title; b.setAttribute('aria-label', title); }
    if (b.getAttribute('aria-pressed') !== String(on)) b.setAttribute('aria-pressed', String(on));
  }

  const dressAll = (id) => { for (const c of cardsOf(id)) dressSeen(c); actState(); };

  // запомненное применяется к копиям старше отметки; вызывается из mark()
  function recall(card, id) {
    let at = born.get(card);
    if (at === undefined) born.set(card, (at = initial ? docBorn : Date.now()));
    const v = seen.get(id);
    if (v) {
      if (at <= v[1]) paintSeen(card, !!v[0]);
      else if (v[2] && card.classList.contains('is-watched') !== !!v[0]) keepSeen(id, null);   // сервер свежее и говорит другое
    }
    // в общем списке фильм без отметки: «Моя карта» гасит его, если страница новее её записи.
    // В своих списках и похожих на странице фильма отметки на карточках может не быть
    if (R.myFilms && R.myFilms.unflagged && at && !busy(id) && !OWN_LISTS.test(location.pathname) && !filmId()
      && !card.dataset.kprKp && !card.classList.contains('is-watched')) R.myFilms.unflagged(id, at);
    dressSeen(card);
  }
  function paintSeen(card, on) {
    if (card.classList.contains('is-watched') !== on) card.classList.toggle('is-watched', on);
    // значок сайта на постере (виден, когда длительности выключены); в рядах он есть всегда и решает класс
    const img = card.matches('a.kp-poster') && card.querySelector('.kp-poster-img');
    if (img) {
      const w = img.querySelector('.kp-watched');
      if (on && !w) {
        const s = el('span', 'kp-watched');
        s.appendChild(icon('check-lg'));
        img.appendChild(s);
      } else if (!on && w) w.remove();
    }
    const cb = nativeBox(card);
    if (cb && cb.checked !== on) cb.checked = on;   // без события change: второго запроса не будет
  }
  // «просмотрено» переключил сам сайт (родной переключатель, его отказ): запоминаем как есть
  function siteChanged(card, before) {
    const id = idOf(card), v = id && seen.get(id), on = card.classList.contains('is-watched');
    if (v && /(^|\s)is-watched(\s|$)/.test(before || '') !== on && !!v[0] !== on) keepSeen(id, on, true);
  }
  // пока идёт наш запрос, родной переключатель не трогают
  function lock(id) {
    const on = busy(id);
    filmSeen();
    for (const c of cardsOf(id)) {
      const cb = nativeBox(c);
      if (!cb) continue;
      if (on && !cb.disabled) { cb.disabled = true; cb.dataset.kprLock = '1'; }
      else if (!on && cb.dataset.kprLock) { cb.disabled = false; delete cb.dataset.kprLock; }
    }
  }
  // все карточки фильма на странице; при «Скрыть просмотренное» отмеченная уходит плавно, как похороненная
  function setSeen(id, on, keep = true) {
    keepSeen(id, keep ? on : null);
    const leaving = [];
    for (const c of cardsOf(id)) {
      const unit = unitOf(c);
      if (on && hideWatched && watchedHere() && !c.dataset.kprKp && !c.hasAttribute('data-riki-hide')) { unit.classList.add('kpr-out'); leaving.push(unit); }
      paintSeen(c, on);
      dressSeen(c);
    }
    if (film && film.id === id) film.done = on;
    filmSeen();
    budget = BUDGET;
    if (leaving.length) setTimeout(() => { for (const u of leaving) u.classList.remove('kpr-out'); rescan(); }, 260);
    else rescan();
  }

  // то же, что post() в ui.js сайта; редирект (на вход) и долгое молчание — тоже отказ
  async function sitePost(path, fields) {
    const param = document.querySelector('meta[name="csrf-param"]'), token = document.querySelector('meta[name="csrf-token"]');
    if (!param || !token || !param.content || !token.content) throw new Error('нет csrf');
    const body = new URLSearchParams(fields);
    body.append(param.content, token.content);
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), SEEN_WAIT);
    let r;
    try {
      r = await csrfFetch(fetch, new URL(path, location.origin), {
        method: 'POST', credentials: 'same-origin', body, keepalive: true, signal: ctl.signal,
        headers: { 'X-Requested-With': 'XMLHttpRequest', 'X-CSRF-Token': token.content },
      });
    } catch (e) {
      throw Object.assign(new Error(e && e.message), { unknown: true });   // дошёл ли запрос, неизвестно
    } finally { clearTimeout(t); }
    if (!r.ok || r.redirected) throw Object.assign(new Error('ответ ' + r.status), { status: r.redirected ? 302 : r.status });
    return r;
  }
  const post = (job) => sitePost('/item/update-watching', { c: job.on ? 1 : 0, item_id: job.id });
  function dropToast(id) {
    const t = undos.get(id);
    if (t) t.remove();
    undos.delete(id);
  }
  // done(ошибка) есть у заданий «Моей карты»; снятое из очереди неотправленное получает { cancelled }
  const unqueue = (id) => {
    for (let i = jobs.length - 1; i >= 0; i--) {
      if (jobs[i].id !== id) continue;
      const [j] = jobs.splice(i, 1);
      if (j.done) j.done({ cancelled: true });
    }
  };
  // задание с run («Посмотреть позже», catalog-later.js) само разбирается со своим отказом
  function send(job) {
    if (job.run) return job.run().catch((e) => console.warn('[Kinopub: каталог]', e && e.message));
    return post(job).then(() => {
      if (!jobs.some((j) => j.id === job.id)) keepSeen(job.id, job.on, true);
      if (job.done) job.done();
    }, (e) => {
      console.warn('[Kinopub: каталог] отметка «просмотрено» не прошла:', e && e.message);
      unqueue(job.id);   // возврат, начатый следом, больше не нужен
      dropToast(job.id);
      const card = cardsOf(job.id)[0];
      setSeen(job.id, !job.on, false);   // обратное не запоминаем: свежая страница покажет, как есть
      toast(e.unknown ? 'Не удалось проверить, обновите страницу' : job.on ? 'Не получилось отметить' : 'Не получилось снять отметку');
      if (job.done) job.done(e); else if (card && R.myFilms && R.myFilms.card) R.myFilms.card(card, !job.on);
    });
  }
  async function pump() {
    if (sending || !jobs.length) return;
    const job = (sending = jobs.shift());
    await send(job);
    sending = null;
    if (job.run) wlPaint(job.id.slice(2)); else lock(job.id);
    pump();
  }
  // уходим со страницы: ждать очереди некогда, остаток отправляется разом (keepalive переживает уход)
  window.addEventListener('pagehide', () => { for (const job of jobs.splice(0)) send(job); });

  function request(id, on, done) {
    unqueue(id);   // из неотправленного по фильму остаётся последнее действие
    jobs.push({ id, on, done });
    setSeen(id, on);
    lock(id);
    pump();
  }
  // та же очередь для «Моей карты» (my-films.js): номер фильма на сайте вместо карточки
  R.site = {
    kind: async (id) => {
      if (kinds.get(id)) return kinds.get(id);
      const kind = await readKind(new URL('/item/view/' + id, location.origin));
      if (kind) kinds.set(id, kind);
      return kind;
    },
    mark: (id, on) => new Promise((ok, fail) => request(id, on, (e) => (e ? fail(e) : ok()))),
    // на сайте уже так: только перекрасить карточки
    painted: (id, on) => setSeen(id, on),
    busy: (id) => !!busy(id),
  };
  function undoSeen(id) {
    const card = cardsOf(id)[0], v = seen.get(id);
    // пока запрос летит, свежая страница могла прийти ещё без отметки
    if (!(busy(id) || !card ? v && v[0] : card.classList.contains('is-watched'))) return;
    const queued = jobs.find((j) => j.id === id);
    if (card && R.myFilms && R.myFilms.card) R.myFilms.card(card, false);
    if (!queued) request(id, false);
    else if (queued.on) { unqueue(id); setSeen(id, false, false); lock(id); }   // ещё не отправлен: и не отправляем
  }
  async function toggleSeen(card) {
    const id = idOf(card), cb = nativeBox(card);
    if (!id || busy(id) || checking.has(id) || (cb && cb.disabled)) return;
    const on = !card.classList.contains('is-watched'), title = cardInfo(card).title;
    dropToast(id);
    let kind = kindOf(card);
    if (!kind) {
      checking.add(id);
      dressAll(id);
      kind = await askKind(card);
      checking.delete(id);
      if (kind) kinds.set(id, kind);
    }
    dressAll(id);
    if (kind !== 'film') { toast(kind ? 'Сериалы отмечаются на своей странице' : 'Не удалось проверить'); return; }
    // на странице фильма «Моя карта» за карточками не следит: говорим ей сами
    if (R.myFilms && R.myFilms.card) R.myFilms.card(card, on);
    request(id, on);
    if (!on) return;
    goldDust(card.querySelector('.kp-poster-img') || card);
    undos.set(id, toast((title ? '«' + title + '»' : 'Фильм') + ' отмечен просмотренным', () => undoSeen(id)));
  }

  // родной переключатель в списке рядами: свой запрос шлёт сайт, мы только помним
  document.addEventListener('change', (e) => {
    const cb = e.target;
    if (!cb || !cb.matches || !cb.matches('input[data-kp-watching]')) return;
    const id = cb.getAttribute('data-item-id');
    if (id) { dropToast(id); keepSeen(id, cb.checked, true); }
  }, true);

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

  const WL_TTL = 30 * 86400000, WL_MAX = 500, WL_NEW = 'Посмотреть позже';
  const WL_NAME = /^(посмотреть позже|смотреть позже|позже|буду смотреть)$/i;
  const WL_OFF = 'M7 4h10v16l-5-4-5 4zM12 7v5M9.5 9.5h5', WL_ON = 'M7 4h10v16l-5-4-5 4z';
  let watchLaterOn = R.val('later'), wlUser = null, wlMenu = null;
  const wlBorn = new WeakMap();   // пункт меню, карточка или страница папки -> когда получены их данные

  // ---------- хранилище ----------
  function wlAccount() {
    const a = document.querySelector('a[href^="/watchlist/"]'), m = a && /^\/watchlist\/([^/?#]{1,64})/.exec(a.getAttribute('href'));
    if (!m) return wlUser === null ? String(GM_getValue('later.user', '') || '') : wlUser;
    if (wlUser !== m[1]) { wlUser = m[1]; if (GM_getValue('later.user') !== wlUser) GM_setValue('later.user', wlUser); }
    return wlUser;
  }
  function wlRead() {
    const o = GM_getValue('later:' + wlAccount());
    return o && /^\d+$/.test(o.f) ? { f: String(o.f), n: String(o.n || ''), m: o.m && typeof o.m === 'object' ? o.m : {} } : null;
  }
  function wlSave(d) {
    const old = Date.now() - WL_TTL;
    d.m = Object.fromEntries(Object.entries(d.m).filter(([, v]) => v && v[1] > old).sort((a, b) => a[1][1] - b[1][1]).slice(-WL_MAX));
    GM_setValue('later:' + wlAccount(), d);
  }
  // другая папка — прежняя память не годится; то же самое под новым именем — годится
  function wlSetFolder(x) {
    const d = wlRead(), same = d && d.f === x.f;
    if (same && (!x.name || d.n === x.name)) return;
    wlSave({ f: x.f, n: x.name || (same ? d.n : WL_NEW), m: same ? d.m : {} });
    wlPaintAll();
  }
  function wlForget() {
    GM_setValue('later:' + wlAccount(), { f: '' });
    wlPaintAll();
  }
  function wlRemember(id, v) {
    const d = wlRead();
    if (!d) return;
    const old = d.m[id];
    if (old && old[0] === v && Date.now() - old[1] < 86400000) return;
    d.m[id] = [v, Date.now()];
    wlSave(d);
  }
  const wlMem = (id) => { const d = wlRead(), v = d && d.m[id]; return !!v && !!v[0] && Date.now() - v[1] < WL_TTL; };

  // ---------- что видно на сайте ----------
  const wlItems = (root, f, id) => root.querySelectorAll('[data-kp-fav' + (f ? '="' + f + '"' : '') + '][data-item-id="' + id + '"]');
  const wlState = (a) => (a.querySelector('.bi-check-square') ? 1 : a.querySelector('.bi-square') ? 0 : null);
  function wlCheck(a, v) {
    const i = a.querySelector('.bi-check-square, .bi-square');
    if (!i || i.classList.contains('bi-check-square') === !!v) return;
    i.classList.toggle('bi-check-square', !!v);
    i.classList.toggle('bi-square', !v);
  }
  // папки по карточкам на /favorites
  function wlList(root) {
    const out = new Map();
    for (const a of root.querySelectorAll('a[href*="/favorites/view?id="]')) {
      const f = (/[?&]id=(\d+)/.exec(a.getAttribute('href')) || [])[1];
      const name = textOf(a.querySelector('.kp-poster-title, .kp-item-row-name') || a);
      if (f && name && !out.has(f)) out.set(f, { f, name });
    }
    return [...out.values()];
  }
  async function wlFetch(path) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), KIND_WAIT);
    try {
      const r = await fetch(new URL(path, location.origin), { credentials: 'same-origin', signal: ctl.signal });
      if (!r.ok) throw new Error(path + ': ответ ' + r.status);
      return { doc: new DOMParser().parseFromString(await r.text(), 'text/html'), redirected: r.redirected };
    } finally { clearTimeout(t); }
  }
  // папки: из меню «В закладки» на странице фильма (с галочками), иначе из «Закладок» (без них)
  async function wlFolders(id) {
    if (id) {
      const out = new Map();
      for (const a of wlItems((await wlFetch('/item/view/' + id)).doc, '', id)) {
        const f = a.getAttribute('data-kp-fav');
        if (/^\d+$/.test(f) && !out.has(f)) out.set(f, { f, name: textOf(a), state: wlState(a) });
      }
      if (out.size) return [...out.values()];
    }
    const page = await wlFetch('/favorites');
    if (page.redirected) throw new Error('закладки: переадресация');
    return wlList(page.doc);
  }

  // ---------- действия ----------
  const wlKey = (id) => 'l:' + id;
  const wlBusy = (id) => !!busy(wlKey(id));
  function wlJob(id, run) {
    jobs.push({ id: wlKey(id), run });
    wlPaint(id);
    pump();
  }
  const wlTitle = (title) => (title ? '«' + title + '»' : 'Фильм');
  // на сайте стало так: память, родная галочка, наши кнопки
  function wlSet(id, v) {
    wlRemember(id, v);
    const d = wlRead();
    if (d) for (const a of wlItems(document, d.f, id)) wlCheck(a, v);
    wlPaint(id);
  }
  function wlFail(e, text) {
    console.warn('[Kinopub: каталог] «Посмотреть позже»:', e && e.message);
    toast(e && e.unknown ? 'Не удалось проверить, обновите страницу' : text);
  }
  const wlLost = (name) => { wlForget(); toast('Папки «' + name + '» на сайте больше нет. Выберите другую'); };

  function wlAdd(id, title) {
    if (wlBusy(id)) return;
    dropToast(wlKey(id));
    wlJob(id, async () => {
      let d = wlRead(), auto = false;
      try {
        const list = await wlFolders(id);
        if (!d) {
          const hit = list.filter((x) => WL_NAME.test(x.name));
          if (hit.length !== 1) { wlPick(id, title, list); return; }
          wlSetFolder(hit[0]);
          d = wlRead();
          auto = true;
        }
        const me = list.find((x) => x.f === d.f);
        if (!me) { wlLost(d.n); wlPick(id, title, list); return; }
        wlSetFolder(me);
        const name = me.name || d.n, had = me.state === 1;
        if (!had) {
          if (me.state !== 0) throw new Error('не видно, лежит ли фильм в папке');
          await sitePost('/favorites/change', { id: d.f, item_id: id });
        }
        wlSet(id, 1);
        // «Другая папка» у взятой молча: добавленное нами переезжает
        const other = auto && ['Другая папка', () => wlChange(id, title, had ? '' : d.f)];
        if (had) toast(wlTitle(title) + ' уже в «' + name + '»', null, other);
        else undos.set(wlKey(id), toast(wlTitle(title) + ' теперь в «' + name + '»', () => wlRemove(id, title), other));
      } catch (e) { wlFail(e, d ? 'Не получилось добавить в «' + d.n + '»' : 'Не удалось проверить'); }
    });
  }
  function wlRemove(id, title) {
    if (wlBusy(id) || !wlRead()) return;
    dropToast(wlKey(id));
    wlJob(id, async () => {
      const d = wlRead();
      if (!d) return;
      try {
        await sitePost('/favorites/delete-item', { favorites_id: d.f, item_id: id });
        wlSet(id, 0);
        undos.set(wlKey(id), toast(wlTitle(title) + ' убран из «' + d.n + '»', () => wlAdd(id, title)));
      } catch (e) {
        const list = await wlFolders('').catch(() => null);
        if (list && !list.some((x) => x.f === d.f)) { wlLost(d.n); wlPick(id, title, list); return; }
        wlFail(e, 'Не получилось убрать из «' + d.n + '»');
      }
    });
  }
  function wlCreate(id, title, from) {
    if (wlBusy(id)) return;
    wlJob(id, async () => {
      try {
        const r = await sitePost('/favorites/add', { title: WL_NEW, item_id: id });
        const f = (await r.text()).trim().replace(/^"|"$/g, '');
        if (!/^[1-9]\d*$/.test(f)) throw new Error('сайт не создал папку');
        wlSetFolder({ f, name: WL_NEW });
        wlSet(id, 1);
        if (from) await sitePost('/favorites/delete-item', { favorites_id: from, item_id: id });
        toast('Создана папка «' + WL_NEW + '», ' + wlTitle(title) + ' в ней');
      } catch (e) { wlFail(e, 'Не получилось создать папку'); }
    });
  }
  const wlToggle = (id, title) => { if (wlMem(id)) wlRemove(id, title); else wlAdd(id, title); };

  async function wlChange(id, title, from) {
    try { wlPick(id, title, await wlFolders(id), from); } catch (e) { wlFail(e, 'Не удалось получить список папок'); }
  }
  // из «Настроек оформления»
  R.laterPick = () => {
    if (!watchLaterOn) return 'Сначала включите кнопку «Посмотреть позже»';
    wlChange('', '', '');
    return 'Открываю список папок';
  };

  // ---------- меню выбора папки ----------
  function wlClose(back) {
    if (!wlMenu) return;
    const { box, opener } = wlMenu;
    wlMenu = null;
    box.remove();
    if (back && opener && opener.isConnected && opener.focus) opener.focus({ preventScroll: true });
  }
  // id пуст — из настроек: только выбрать. from — папка, откуда фильм переезжает
  function wlPick(id, title, list, from) {
    wlClose();
    const box = el('div', 'kpr-pick-box'), rows = el('div', 'kpr-pick-list'), d = wlRead();
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', 'Папка для «Посмотреть позже»');
    box.append(el('b', '', 'Папка для «Посмотреть позже»'), rows);
    const item = (text, run, cls) => {
      const b = el('button', 'btn btn-secondary btn-sm' + (cls ? ' ' + cls : ''), text);
      b.type = 'button';
      b.addEventListener('click', (e) => { if (!e.isTrusted) return; wlClose(true); if (run) run(); });
      return b;
    };
    for (const x of list) {
      const b = item(x.name, () => {
        wlSetFolder(x);
        if (!id) { toast('«Посмотреть позже» теперь складывает в «' + x.name + '»'); return; }
        if (from && from !== x.f) wlLeave(id, title, from);
        else wlAdd(id, title);
      });
      if (d && d.f === x.f) b.setAttribute('aria-current', 'true');
      rows.append(b);
    }
    if (!id && !list.length) rows.append(el('span', '', 'Папок пока нет. Нажмите кнопку с закладкой на любом постере — скрипт предложит создать.'));
    if (id && !list.some((x) => x.name.toLowerCase() === WL_NEW.toLowerCase())) rows.append(item('Создать «' + WL_NEW + '»', () => wlCreate(id, title, from)));
    box.append(item('Отмена', null, 'kpr-pick-no'));
    wlMenu = { box, opener: document.activeElement };
    document.body.appendChild(box);
    box.querySelector('button').focus({ preventScroll: true });
  }
  // переезд: убрать из прежней и, когда очередь отпустит этот фильм, добавить в новую
  function wlLeave(id, title, from) {
    wlJob(id, async () => {
      try {
        await sitePost('/favorites/delete-item', { favorites_id: from, item_id: id });
        setTimeout(() => wlAdd(id, title), 0);
      } catch (e) { wlFail(e, 'Из прежней папки убрать не получилось'); }
    });
  }
  window.addEventListener('keydown', (e) => {
    if (!wlMenu) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopImmediatePropagation(); wlClose(true); return; }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const all = [...wlMenu.box.querySelectorAll('button')], at = all.indexOf(document.activeElement);
    e.preventDefault();
    e.stopImmediatePropagation();
    all[(at + (e.key === 'ArrowDown' ? 1 : all.length - 1) + all.length) % all.length].focus();
  }, true);
  window.addEventListener('pointerdown', (e) => { if (wlMenu && !wlMenu.box.contains(e.target)) wlClose(); }, true);
  document.addEventListener('kp-softnav:before', () => wlClose());

  // ---------- пункт меню, значок на постере, кнопка на странице фильма ----------
  function wlSvg(on) {
    const s = graveIcon();
    s.firstChild.setAttribute('d', on ? WL_ON : WL_OFF);
    return s;
  }
  // пункт меню на этой карточке
  function wlDress(card) {
    const b = card.querySelector('.kpr-later');
    if (!b) return;
    const id = idOf(card), d = wlRead(), on = wlMem(id), wait = wlBusy(id), state = [id, +on, +wait, d ? d.n : ''].join();
    if (b.dataset.state === state) return;
    b.dataset.state = state;
    b.firstChild.firstChild.setAttribute('d', on ? WL_ON : WL_OFF);
    b.lastChild.textContent = d ? d.n : WL_NEW;
    b.classList.toggle('kpr-wait', wait);
    b.setAttribute('aria-busy', String(wait));
    b.setAttribute('aria-pressed', String(on));
    b.title = on ? 'Убрать из «' + d.n + '»' : d ? 'Добавить в «' + d.n + '»' : WL_NEW;
    b.setAttribute('aria-label', b.title);
  }
  // тихий значок на постере: фильм лежит в папке
  function wlBadge(card) {
    const img = card.querySelector(ACT_POSTER);
    if (!img) return;
    const mine = img.querySelector('.kpr-lmark');
    if (!watchLaterOn || card.closest('#kpr-graveyard') || !wlMem(idOf(card))) { if (mine) mine.remove(); return; }
    const title = 'В папке «' + wlRead().n + '»';
    if (mine) { if (mine.title !== title) mine.title = title; return; }
    const s = el('span', 'kpr-lmark');
    s.title = title;
    s.appendChild(wlSvg(true));
    img.appendChild(s);
  }

  function wlFilm() {
    const id = filmId(), m = main();
    let b = m && m.querySelector('.kpr-lfilm');
    if (!m || !id || !watchLaterOn) { if (b) b.remove(); return; }
    if (!b) {
      const stack = m.querySelector('.kp-stack'), after = m.querySelector('.kp-head-orig') || m.querySelector('h1');
      if (!stack && !after) return;
      b = el('button', 'btn btn-secondary kpr-lfilm');
      b.type = 'button';
      b.addEventListener('click', (e) => { if (e.isTrusted && filmId()) wlToggle(filmId(), filmInfo().title); });
      const seenButton = stack && stack.querySelector(':scope > .kpr-wseen');
      if (seenButton) seenButton.after(b); else if (stack) stack.prepend(b); else after.after(b);
    }
    const d = wlRead(), on = wlMem(id), wait = wlBusy(id), state = [+on, +wait, d ? d.n : ''].join();
    if (b.dataset.state === state) return;
    b.dataset.state = state;
    b.textContent = '';
    b.append(wlSvg(on), document.createTextNode(on ? 'В папке «' + d.n + '»' : d ? d.n : WL_NEW));
    b.setAttribute('aria-pressed', String(on));
    b.setAttribute('aria-busy', String(wait));
    b.title = on ? 'Убрать из «' + d.n + '»' : d ? 'Добавить в «' + d.n + '»' : '';
  }

  function wlPaint(id) {
    for (const c of cardsOf(id)) { wlDress(c); wlBadge(c); }
    actState();
    if (filmId() !== id) return;
    wlFilm();
    // пока идёт наш запрос, родной пункт той же папки не нажимают: это переключатель
    const d = wlRead(), wait = wlBusy(id);
    for (const a of d ? wlItems(document, d.f, id) : []) {
      if (wait && !a.classList.contains('disabled')) { a.classList.add('disabled'); a.dataset.kprLock = '1'; }
      else if (!wait && a.dataset.kprLock) { a.classList.remove('disabled'); delete a.dataset.kprLock; }
    }
  }
  function wlPaintAll() {
    for (const c of document.querySelectorAll(CARD)) if (idOf(c)) { wlDress(c); wlBadge(c); }
    wlFilm();
  }

  // ---------- что попалось на глаза ----------
  const wlAge = (node) => { if (!wlBorn.has(node)) wlBorn.set(node, initial ? docBorn : Date.now()); return wlBorn.get(node); };
  // свежая страница важнее памяти; копия старше нашей отметки — наоборот
  function wlSync() {
    const m = main(), d = wlRead();
    if (!m || !d) return;
    const id = filmId();
    if (id) {
      for (const a of wlItems(document, d.f, id)) {
        const at = wlAge(a), v = (wlRead() || d).m[id], s = wlState(a);
        if (v && at <= v[1]) wlCheck(a, v[0]);
        else if (s !== null) { wlSetFolder({ f: d.f, name: textOf(a) }); wlRemember(id, s); }
      }
    } else if (location.pathname === '/favorites') {
      const x = wlList(m).find((y) => y.f === d.f);
      if (x) wlSetFolder(x);
    } else if (location.pathname === '/favorites/view' && new URLSearchParams(location.search).get('id') === d.f && document.readyState !== 'loading') {
      const at = wlAge(m.firstElementChild || m), here = new Set(filmCards(m).map(idOf));
      if (!at) return;
      for (const x of here) if (!d.m[x] || d.m[x][1] < at) d.m[x] = [1, at];
      // без страниц видна вся папка: чего в ней нет, то убрано
      if (!m.querySelector('.pagination')) for (const [x, v] of Object.entries(d.m)) if (v[0] && v[1] < at && !here.has(x)) delete d.m[x];
      wlSave(d);
    }
  }
  // родное меню «В закладки» переключили на месте: сменилась галочка внутри пункта
  function wlNative(node) {
    const a = node.closest('[data-kp-fav][data-item-id]'), d = wlRead();
    if (!a || !d || a.getAttribute('data-kp-fav') !== d.f) return;
    const id = a.getAttribute('data-item-id'), s = wlState(a);
    if (s === null || !/^\d+$/.test(id) || (d.m[id] && !!d.m[id][0] === !!s)) return;
    wlRemember(id, s);
    wlPaint(id);
  }

  const ACT_DOTS = 'M5 12h.01M12 12h.01M19 12h.01', ACT_NARROW = 128, ACT_LEAVE = 300, ACT_BOTTOM = 62;
  const ACT_POSTER = '.kp-poster-img, .kp-item-row-poster';
  const ACT_LIKE = 'M4 7h10M18 7h2M4 12h2M10 12h10M4 17h8M16 17h4M14 5v4M8 10v4M14 15v4';
  const ACT_MAP = 'M3 6l6-2 6 2 6-2v14l-6 2-6-2-6 2zM9 4v14M15 6v14';
  let act = null, actTimer = 0, actQuiet = false;   // { node, dots, menu, items: { like, seen, later, bury } }
  let likeOn = R.val('filmbase');

  // ---------- «Как этот, но…» ----------
  // адрес раздела «База фильмов» (состояние в хеше, как baseHash в films.js): по номеру Кинопоиска, а без него по названию
  function likeHash(id, info) {
    const x = lengths.GM_getValue('v2:' + id), kp = info.kp || (x && x.kp);
    const p = kp ? { kp } : Object.fromEntries(Object.entries({ t: info.title, o: info.sub, y: info.year }).filter(([, v]) => v));
    return '#riki-base/' + new URLSearchParams({ tool: 'like', ...p });
  }
  function likeInfo(card) {
    const info = cardInfo(card), title = info.title.replace(/\s*\((?:19|20)\d\d\)$/, '');
    // подзаголовок бывает и годом со страной: в оригинальное название идёт только не русское и не начинающееся с года
    const sub = info.sub === title || /[а-яё]/i.test(info.sub) || /^(?:19|20)\d\d(?:\D|$)/.test(info.sub) ? '' : info.sub;
    const year = /\b(?:19|20)\d\d\b/.exec([textOf(card.querySelector('.kp-item-row-meta, [class*="year"]')), sub ? '' : info.sub, info.title.slice(title.length)].join(' '));
    return { title, sub, year: card.dataset.year || (year ? year[0] : '') };
  }
  function likeHref() {
    const card = act.node.parentNode;
    if (!card) return;
    const kp = card.dataset.kprKp, { like, map } = act.items;   // data-kpr-kp: карточка «Базы фильмов», номер Кинопоиска известен
    if (like.parentNode && !like.hasAttribute('href')) like.href = likeHash(idOf(card), kp ? { ...likeInfo(card), kp } : likeInfo(card));
    if (map.parentNode && !map.hasAttribute('href')) map.href = '#riki-base/' + new URLSearchParams({ map: '', film: kp });
  }
  // обычный щелчок открывает раздел на месте; средняя кнопка и ⌘ оставлены браузеру
  const likeHere = (e) => !e.button && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;
  // такая же ссылка под постером на странице фильма
  function likeFilm() {
    const id = filmId(), m = main();
    let a = m && m.querySelector('.kpr-llike');
    const stack = m && m.querySelector('.kp-stack'), h1 = m && m.querySelector('h1');
    const x = id && lengths.GM_getValue('v2:' + id), data = id && readFilm(id);
    if (!id || !likeOn || (data && data.serial) || (x && x.t === 'serial') || (!stack && !h1)) { if (a) a.remove(); return; }
    if (!a) {
      a = el('a', 'btn btn-secondary kpr-llike');
      a.addEventListener('click', (e) => { if (!e.isTrusted || !likeHere(e)) return; e.preventDefault(); R.sheets.open(a.getAttribute('href')); });
      a.append(graveIcon(), document.createTextNode('Как этот, но…'));
      a.firstChild.firstChild.setAttribute('d', ACT_LIKE);
      const before = m.querySelector('.kpr-lfilm') || m.querySelector('.kpr-wseen');
      if (stack) { if (before) before.after(a); else stack.prepend(a); } else (m.querySelector('.kp-head-orig') || h1).after(a);
    }
    const link = m.querySelector('a[href*="kinopoisk.ru/film/"]'), info = filmInfo();
    const href = likeHash(id, { title: info.title, sub: info.sub === info.title ? '' : info.sub, year: info.year || '', kp: link && (link.getAttribute('href').match(/film\/(\d+)/) || [])[1] });
    if (a.getAttribute('href') !== href) a.setAttribute('href', href);
  }

  const actKinds = (card) => {
    // на карточке «Базы» без номера на сайте остаётся то, что идёт по номеру Кинопоиска
    const film = kindOf(card) !== 'serial', known = !!idOf(card);
    return [likeOn && film && 'like', card.dataset.kprKp && film && 'map', known && seenOn && film && 'seen', known && watchLaterOn && 'later',
      known && buryHere() && 'bury'].filter(Boolean);
  };

  function actButton(cls, label) {
    const b = el('button', cls);
    b.type = 'button';
    b.append(graveIcon(), el('span', 'kpr-lbl', label));
    return b;
  }
  function actBuild() {
    const node = el('div', 'kpr-act'), dots = el('button', 'kpr-dots'), menu = el('div', 'kpr-menu');
    dots.type = 'button';
    dots.title = 'Действия';
    dots.setAttribute('aria-label', 'Действия');
    dots.setAttribute('aria-haspopup', 'true');
    dots.setAttribute('aria-expanded', 'false');
    dots.appendChild(graveIcon()).firstChild.setAttribute('d', ACT_DOTS);
    const like = el('a', 'kpr-item kpr-like');
    like.append(graveIcon(), el('span', 'kpr-lbl', 'Как этот, но…'));
    like.firstChild.firstChild.setAttribute('d', ACT_LIKE);
    like.title = 'Как этот, но…';
    const map = el('a', 'kpr-item kpr-onmap');
    map.append(graveIcon(), el('span', 'kpr-lbl', 'На карте'));
    map.firstChild.firstChild.setAttribute('d', ACT_MAP);
    map.title = 'На карте';
    const items = { like, map, seen: actButton('kpr-item kpr-seen', 'Просмотрено'), later: actButton('kpr-item kpr-later', WL_NEW), bury: actButton('kpr-item kpr-bury', 'Неинтересно') };
    items.seen.firstChild.firstChild.setAttribute('d', 'M5 12.5l4.5 4.5L19 7.5');
    items.bury.title = 'Неинтересно: убрать из всех списков';
    items.bury.setAttribute('aria-label', 'Неинтересно');
    node.append(dots, menu);
    node.addEventListener('focusout', (e) => { if (!node.contains(e.relatedTarget)) actShut(); });
    return { node, dots, menu, items };
  }

  function actOpen(on) {
    if (!act) return;
    clearTimeout(actTimer);
    act.node.classList.toggle('kpr-open', on);
    act.dots.setAttribute('aria-expanded', String(on));
    if (on) { likeHref(); actPlace(); }
  }
  const actShut = () => actOpen(false);
  // сколько пунктов и идёт ли запрос
  function actState() {
    if (!act) return;
    act.node.classList.toggle('kpr-solo', act.menu.children.length === 1);
    act.node.classList.toggle('kpr-busy', !!act.menu.querySelector('.kpr-wait'));
  }
  // коробка узла = постер; меню над «⋯», но не выше самой карточки (низкий постер — меню накрывает кнопку)
  function actPlace() {
    const card = act.node.parentNode, img = card && card.querySelector(ACT_POSTER);
    if (!img) return;
    const c = card.getBoundingClientRect(), p = img.getBoundingClientRect(), s = act.node.style;
    s.left = p.left - c.left - card.clientLeft + 'px';
    s.top = p.top - c.top - card.clientTop + 'px';
    s.width = p.width + 'px';
    s.height = p.height + 'px';
    act.node.classList.toggle('kpr-narrow', p.width < ACT_NARROW);
    // совсем маленький постер (телефон): значки в два столбца
    act.node.classList.remove('kpr-square');
    if (p.width < ACT_NARROW && act.menu.offsetHeight + 4 > p.bottom - c.top) act.node.classList.add('kpr-square');
    act.menu.style.bottom = act.node.classList.contains('kpr-solo') ? '' : Math.max(4, Math.min(ACT_BOTTOM, p.bottom - c.top - act.menu.offsetHeight - 2)) + 'px';
  }

  function actAttach(card) {
    if (card.closest('#kpr-graveyard') || !(idOf(card) || card.dataset.kprKp) || !card.querySelector(ACT_POSTER)) return;
    const kinds = actKinds(card);
    if (!kinds.length) { if (act && act.node.parentNode === card) act.node.remove(); return; }
    if (!act) act = actBuild();
    if (act.node.parentNode !== card) { actShut(); act.items.like.removeAttribute('href'); act.items.map.removeAttribute('href'); card.appendChild(act.node); }
    const want = kinds.map((k) => act.items[k]);
    if (want.length !== act.menu.children.length || want.some((b, i) => act.menu.children[i] !== b)) act.menu.replaceChildren(...want);
    dressSeen(card);
    wlDress(card);
    actState();
    if (kinds.length === 1) likeHref();   // одна кнопка: раскрывать нечего
    actPlace();
  }
  // настройка сменилась на ходу
  function actRefresh() {
    if (!act || !act.node.isConnected) return;
    const card = act.node.parentNode;
    act.node.remove();
    actAttach(card);
  }

  function startActs() {
    const cardOf = (e) => (e.target && e.target.closest ? e.target.closest(CARD) : null);
    const inAct = (n) => !!(act && n && act.node.contains(n));
    document.addEventListener('pointerover', (e) => {
      const c = cardOf(e);
      if (c) actAttach(c);
      if (e.pointerType !== 'mouse' || !inAct(e.target)) return;
      clearTimeout(actTimer);
      if (e.target.closest('.kpr-dots, .kpr-menu')) actOpen(true);
    }, { capture: true, passive: true });
    document.addEventListener('pointerout', (e) => {
      if (e.pointerType !== 'mouse' || !inAct(e.target) || inAct(e.relatedTarget)) return;
      clearTimeout(actTimer);
      actTimer = setTimeout(actShut, ACT_LEAVE);
    }, { capture: true, passive: true });
    document.addEventListener('focusin', (e) => {
      const c = cardOf(e);
      if (c) actAttach(c);
      if (inAct(e.target) && !actQuiet) actOpen(true);
    }, true);

    // на window и на перехвате: раньше перехода по карточке и предзагрузки страницы фильма
    let touch = null;   // палец и перо: { open: меню было открыто в момент касания }
    window.addEventListener('pointerdown', (e) => {
      const mine = inAct(e.target);
      touch = e.pointerType === 'mouse' ? null : { open: !!act && act.node.classList.contains('kpr-open') };
      if (mine) e.stopPropagation(); else actShut();
    }, true);
    window.addEventListener('keydown', (e) => {
      touch = null;
      if (e.key !== 'Escape' || !act || !act.node.classList.contains('kpr-open')) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      if (inAct(document.activeElement)) { actQuiet = true; act.dots.focus(); actQuiet = false; }
      actShut();
    }, true);
    const swallow = (e) => { e.preventDefault(); e.stopImmediatePropagation(); };
    window.addEventListener('auxclick', (e) => { if (inAct(e.target) && !e.target.closest('a.kpr-item')) swallow(e); }, true);
    window.addEventListener('click', (e) => {
      if (!act) return;
      if (!inAct(e.target)) {
        // касание угла, где «⋯» появилась прямо под пальцем: щелчок достался ещё постеру
        const r = touch && act.node.isConnected && act.dots.offsetParent && act.dots.getBoundingClientRect();
        if (r && e.clientX >= r.left && e.clientX <= r.right && e.clientY >= r.top && e.clientY <= r.bottom) { swallow(e); actOpen(true); }
        return;
      }
      const b = e.target.closest('.kpr-item'), c = act.node.parentNode;
      if ((b === act.items.like || b === act.items.map) && (!touch || touch.open)) {
        e.stopImmediatePropagation();
        if (!likeHere(e)) return;   // новую вкладку открывает браузер
        e.preventDefault();
        if (!e.isTrusted) return;
        actShut();
        document.dispatchEvent(new CustomEvent('kpr-base:leave'));   // «База» запоминает место для «Назад»
        R.sheets.open(b.getAttribute('href'));
        return;
      }
      swallow(e);
      if (!b) { actOpen(!(touch && touch.open)); return; }
      if (touch && !touch.open) { actOpen(true); return; }
      if (!e.isTrusted || !c) return;
      actShut();
      if (e.detail === 0) { actQuiet = true; (act.dots.offsetParent ? act.dots : b).focus(); actQuiet = false; }
      else b.blur();
      if (b === act.items.seen) toggleSeen(c);
      else if (b === act.items.bury) bury(c);
      else wlToggle(idOf(c), cardInfo(c).title);
      actState();
    }, true);
    document.addEventListener('kp-softnav:before', () => actShut());
  }

  // ---------- догрузка ----------
  const MIN = 18, BUDGET = 3, PAUSE = 800;
  let budget = BUDGET, gen = 0, timer = 0, loading = false, ctl = null, failed = false;
  let first = 0;          // сколько карточек было на самой странице
  let added = [];         // дописанные нами узлы
  let more = null;

  const PLACE = 'kpr-scroll', PLACES = 8, DEEP = 10, WAIT = 15000;   // место: сколько адресов помним, страниц и мс на возврат
  let want = 0, giveUp = 0;   // куда вернуться, пока не 0

  const NEXT = '.pagination li.next:not(.disabled) > a[href], .pagination a[rel="next"][href]';
  const nextLink = (root) => root.querySelector(NEXT);
  // одна сетка с фильмами на странице; разделы (награды, история по дням) не дописываем
  function onlyBox(root) {
    const boxes = [...root.querySelectorAll('.kp-grid, .kp-item-rows')].filter((b) => !b.closest('#kpr-graveyard') && b.querySelector('a[href*="/item/view/"]'));
    return boxes.length === 1 ? boxes[0] : null;
  }
  function need() {
    const m = main();
    if (!m || document.documentElement.classList.contains('kpr-set') || filmId() || OWN_LISTS.test(location.pathname) || document.readyState === 'loading') return null;
    const box = onlyBox(m), link = box && nextLink(m);
    if (!link) return null;
    let total = 0, hidden = 0;
    for (const c of filmCards(box)) { total++; if (c.hasAttribute('data-riki-hide')) hidden++; }
    if (!first) first = total;
    const short = want && document.documentElement.scrollHeight < want + window.innerHeight;   // возврат места: высоты ещё мало
    if (!short && (!hidden || total - hidden >= Math.min(MIN, first))) return null;
    let url;
    try { url = new URL(link.getAttribute('href'), location.href); } catch (e) { return null; }
    if (url.origin !== location.origin || url.pathname !== location.pathname) return null;
    return { box, link, url };
  }
  function moreButton(n) {
    if (!n || loading || (budget > 0 && !failed)) { if (more) { more.remove(); more = null; } return; }
    if (more && more.isConnected) return;
    more = el('div', 'kpr-more');
    const b = el('button', 'btn btn-secondary', 'Ещё');
    b.type = 'button';
    b.addEventListener('click', (e) => { if (!e.isTrusted) return; budget = BUDGET; failed = false; more.remove(); more = null; later(); });
    more.appendChild(b);
    n.box.after(more);
  }
  function later() {
    if (want) hold();
    if (timer || loading) return;
    let n = need();
    if (want && (!n || budget <= 0 || failed)) { settle(); n = need(); }
    if (!n || budget <= 0 || failed) { moreButton(n); return; }
    if (more) { more.remove(); more = null; }
    const g = gen;
    timer = setTimeout(() => { timer = 0; if (g === gen) load(); }, want ? 150 : PAUSE);
  }
  // по одному запросу за раз
  async function load() {
    const n = !loading && document.visibilityState === 'visible' && need();
    if (!n) return;
    const g = gen;
    loading = true;
    budget--;
    ctl = new AbortController();
    try {
      const r = await fetch(n.url.href, { credentials: 'same-origin', signal: ctl.signal });
      if (!r.ok || new URL(r.url).pathname !== n.url.pathname) throw new Error('ответ ' + r.status);
      // видео прячем от разбора: настоящий <video> в разобранном документе начал бы качаться
      const doc = new DOMParser().parseFromString((await r.text()).replace(/<(\/?)video(?=[\s/>])/gi, '<$1kpr-video'), 'text/html');
      if (g !== gen || !n.box.isConnected) return;
      const root = doc.querySelector('main#content'), box = root && onlyBox(root);
      if (!box) throw new Error('на следующей странице нет списка');
      const have = new Set(filmCards(n.box).map(idOf));
      for (const c of filmCards(box)) {
        const id = idOf(c);
        if (have.has(id)) continue;
        have.add(id);
        let unit = c;
        while (unit.parentElement && unit.parentElement !== box) unit = unit.parentElement;
        const node = document.importNode(unit, true);
        for (const x of node.querySelectorAll('script')) x.remove();
        for (const card of node.matches(CARD) ? [node] : node.querySelectorAll(CARD)) mark(card);   // до вставки: не мелькнёт
        const inner = node.querySelector('[data-riki-hide]');   // карточка в обёртке: прячем и обёртку
        if (inner) setMark(node, inner.getAttribute('data-riki-hide'));
        n.box.appendChild(node);
        added.push(node);
      }
      // «›» ведёт дальше уже показанного; на последней странице гаснет
      const next = nextLink(root);
      if (next) n.link.setAttribute('href', next.getAttribute('href'));
      else { const li = n.link.closest('li'); if (li) li.classList.add('disabled'); }
    } catch (e) {
      if (g === gen) { failed = true; console.warn('[Kinopub: каталог] следующая страница не загрузилась:', e && e.message); }
    } finally {
      if (g === gen) { loading = false; refresh(); }
    }
  }
  // прокрутка в самом низу даёт ещё три страницы
  window.addEventListener('wheel', (e) => {
    if (!e.isTrusted || e.deltaY <= 0 || budget > 0) return;
    if (window.scrollY + window.innerHeight < document.documentElement.scrollHeight - 200) return;
    budget = BUDGET;
    later();
  }, { passive: true });

  // ---------- место после «Назад» и перезагрузки: браузер прокручивает раньше, чем догрузка вернёт высоту ----------
  const places = () => { try { const x = JSON.parse(sessionStorage.getItem(PLACE)); return Array.isArray(x) ? x : []; } catch (e) { return []; } };
  window.addEventListener('pagehide', () => {
    if (filmId()) return;
    const list = places().filter((p) => p[0] !== location.href);
    list.push([location.href, Math.round(window.scrollY)]);
    try { sessionStorage.setItem(PLACE, JSON.stringify(list.slice(-PLACES))); } catch (e) { /* без места прокрутки *∕ }
  });
  const TOUCHED = ['wheel', 'touchstart', 'pointerdown', 'keydown'];
  const byHand = (e) => { if (e.isTrusted) settle(); };   // человек сам прокручивает или щёлкает: не мешаем
  function settle() {
    if (!want) return;
    want = 0;
    clearTimeout(giveUp);
    budget = BUDGET;
    for (const t of TOUCHED) window.removeEventListener(t, byHand, true);
  }
  function hold() {
    window.scrollTo({ top: want, behavior: 'instant' });
    if (document.documentElement.scrollHeight >= want + window.innerHeight) settle();
  }
  window.addEventListener('load', () => {
    const nav = performance.getEntriesByType('navigation')[0];
    const saved = nav && (nav.type === 'back_forward' || nav.type === 'reload') && places().find((p) => p[0] === location.href);
    if (!saved || !(saved[1] > 0) || filmId() || document.documentElement.classList.contains('kpr-set')) return;
    want = saved[1];
    budget = DEEP;
    for (const t of TOUCHED) window.addEventListener(t, byHand, { capture: true, passive: true });
    giveUp = setTimeout(settle, WAIT);
    later();
  }, { once: true });

  // ---------- мягкие переходы: дописанное переживает «Назад» и «Вперёд» ----------
  const kept = new Map();   // адрес -> { nodes, next, last, first, y }
  let pageUrl = location.pathname + location.search, popped = false;
  window.addEventListener('popstate', () => { popped = true; });
  window.addEventListener('click', () => { popped = false; }, true);   // щелчок = новый переход, а не «Назад»
  function leavePage() {
    const m = main(), link = m && m.querySelector('.pagination li.next > a[href]');
    if (added.length) {
      kept.set(pageUrl, { nodes: added, next: link && link.getAttribute('href'), last: !!link && link.parentElement.classList.contains('disabled'), first, y: window.scrollY });
      if (kept.size > 5) kept.delete(kept.keys().next().value);
    } else kept.delete(pageUrl);
    gen++;
    clearTimeout(timer);
    timer = 0;
    if (ctl) ctl.abort();
    loading = failed = false;
    budget = BUDGET;
    first = 0;
    added = [];
  }
  function enterPage() {
    pageUrl = location.pathname + location.search;
    const k = popped && kept.get(pageUrl), m = main(), box = k && m && onlyBox(m);
    popped = false;
    if (!box) return;
    first = k.first;
    const have = new Set(filmCards(box).map(idOf));
    for (const node of k.nodes) {
      const card = node.matches(CARD) ? node : node.querySelector(CARD);
      if (!card || have.has(idOf(card))) continue;
      mark(card);
      box.appendChild(node);
      added.push(node);
    }
    const link = m.querySelector('.pagination li.next > a[href]');
    if (link && k.next) { link.setAttribute('href', k.next); link.parentElement.classList.toggle('disabled', k.last); }
    refresh();
    window.scrollTo({ top: k.y, behavior: 'instant' });
  }

  // ---------- страница «Кладбище» ----------
  function graveItem(id, x) {
    const item = el('div', 'kpr-grave-item'), a = el('a', 'kp-poster'), pic = el('span', 'kp-poster-img'), meta = el('span', 'kp-poster-meta'), back = el('button', 'btn btn-secondary btn-sm', 'Вернуть');
    a.href = '/item/view/' + encodeURIComponent(id);
    let src = '';
    try { const u = new URL(x.poster, location.href); if (x.poster && /^https?:$/.test(u.protocol)) src = u.href; } catch (e) { /* без постера *∕ }
    if (src) { const img = el('img'); img.loading = 'lazy'; img.alt = ''; img.src = src; pic.appendChild(img); }
    meta.append(el('span', 'kp-poster-title', String(x.title || 'Без названия')), el('span', 'kp-poster-sub', String(x.sub || '')));
    for (const line of meta.children) if (line.textContent) line.title = line.textContent;   // строка обрезается
    a.append(pic, meta);
    back.type = 'button';
    back.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      writeDead(id, null);
      drawGrave();
    });
    item.append(a, back);
    item.dataset.q = (String(x.title || '') + ' ' + String(x.sub || '')).toLowerCase().replace(/ё/g, 'е');
    return item;
  }

  // список заново; поле поиска остаётся на месте
  function drawGrave() {
    const page = sheet;
    if (!page) return;
    const grid = page.querySelector('.kp-grid'), none = page.querySelector('.kp-empty'), count = page.querySelector('.kp-count');
    const q = page.querySelector('input').value.trim().toLowerCase().replace(/ё/g, 'е');
    const list = [...dead].sort((a, b) => b[1].t - a[1].t);
    grid.textContent = '';
    for (const [id, x] of list) {
      const item = graveItem(id, x);
      if (!q || item.dataset.q.includes(q)) grid.appendChild(item);
    }
    count.textContent = String(list.length);
    none.hidden = !!grid.children.length;
    none.textContent = list.length ? 'Ничего не нашлось.' : 'Здесь пусто. Кнопка «Неинтересно» на постере отправляет фильм сюда.';
  }

  let sheet = null;   // содержимое листа строится один раз: поиск и постеры не перерисовываются зря
  function makeGrave() {
    const host = el('div', 'kp-main'), page = el('div', 'kp-page kp-page--wide'), head = el('div', 'kp-page-head'), group = el('div', 'kp-title-group'), search = el('input', 'form-control kpr-grave-search'), h1 = el('h1', '', 'Кладбище');
    host.id = 'kpr-graveyard';
    h1.tabIndex = -1;
    group.append(h1, el('span', 'kp-count'));
    search.type = 'search';
    search.placeholder = 'Поиск по названию';
    search.setAttribute('aria-label', 'Поиск по названию');
    search.addEventListener('input', drawGrave);
    head.append(group, search);
    page.append(head, el('div', 'kp-empty'), el('div', 'kp-grid'));
    host.appendChild(page);
    return host;
  }

  // пункт под аватаркой, над «Выходом»
  function menuItem() {
    const av = document.querySelector('.kp-avatar'), menu = av && av.parentElement.querySelector('.dropdown-menu');
    if (!menu) return;
    let li = menu.querySelector('li[data-kpr-grave]');
    if (!buryOn) { if (li) li.remove(); return; }
    if (li) return;
    li = el('li');
    li.setAttribute('data-kpr-grave', '');
    const a = el('a', 'dropdown-item kpr-grave-link');
    a.href = GRAVE_HASH;
    R.sheets.link(a, GRAVE_HASH);
    a.append(graveIcon(), el('span', '', 'Кладбище'));
    li.appendChild(a);
    const last = [...menu.children].filter((x) => x.querySelector(':scope > hr, :scope > .dropdown-divider')).pop();
    menu.insertBefore(li, last || null);
  }

  function startGrave() {
    R.sheets.add({
      hash: GRAVE_HASH, title: 'Кладбище', enabled: () => buryOn,
      node: () => (sheet || (sheet = makeGrave())), draw: drawGrave, heading: () => sheet.querySelector('h1'),
    });
    // после menu.js: он достраивает меню на DOMContentLoaded
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', menuItem, { once: true }); else menuItem();
    window.addEventListener('hashchange', () => { rescan(); filmButton(); });
    document.addEventListener('kp-softnav:load', menuItem);
    R.on('bury', () => { menuItem(); R.sheets.check(); });
  }

  // ---------- запуск ----------
  GM_addStyle(`
    [data-riki-hide] { display: none !important; }
    .kpr-gi { width: 1.1em; height: 1.1em; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    .kpr-dust { position: fixed; z-index: 1080; pointer-events: none; }
    .kpr-out { opacity: 0 !important; transform: scale(.94); transition: opacity var(--rk-t-base) ease, transform var(--rk-t-base) ease !important; pointer-events: none; }
    /* постер: «⋯» в правом нижнем углу над оценками, меню над ней. Коробка узла лежит поверх постера и мышь не ловит *∕
    :is(a.kp-poster, .kp-item-row):has(> .kpr-act) { position: relative; }
    .kpr-act { position: absolute; z-index: 5; pointer-events: none; opacity: 0; transition: opacity var(--rk-t-fast) ease; text-align: left; }
    :is(.kp-poster, .kp-item-row):hover > .kpr-act, .kpr-act:focus-within, .kpr-act.kpr-open, .kpr-act.kpr-busy { opacity: 1; }
    /* сенсорный экран: «наведение» от касания ничего не показывает, только открытое меню *∕
    @media (hover: none) { :is(.kp-poster, .kp-item-row):hover > .kpr-act:not(.kpr-open, .kpr-busy) { opacity: 0; } }
    .kpr-dots, .kpr-act.kpr-solo .kpr-item { display: flex; align-items: center; justify-content: center; gap: 0; min-height: 0; width: 30px; height: 30px; padding: 0; border: 0; border-radius: 50%; background: var(--rk-over); color: var(--rk-on-over); font-size: var(--rk-fs-lg); cursor: pointer; pointer-events: auto; }
    .kpr-dots, .kpr-menu { position: absolute; right: 4px; bottom: 28px; }
    .kpr-dots > svg { stroke-width: 3; }
    .kpr-dots:hover, .kpr-open > .kpr-dots { background: var(--rk-over-hi); color: #fff; }
    .kpr-menu { display: flex; flex-direction: column; box-sizing: border-box; max-width: calc(100% - 8px); padding: 4px; pointer-events: auto; opacity: 0; visibility: hidden; transform: translateY(6px); transition: opacity var(--rk-t-fast) ease, transform var(--rk-t-fast) ease, visibility 0s var(--rk-t-fast); }
    .kpr-open > .kpr-menu { opacity: 1; visibility: visible; transform: none; transition: opacity var(--rk-t-fast) ease, transform var(--rk-t-fast) ease; }
    .kpr-menu::after { content: ""; position: absolute; top: 100%; right: -1px; left: -1px; height: 6px; }   /* мостик к «⋯»: щелчок в промежутке не открывает фильм *∕
    .kpr-item { display: flex; flex: none; align-items: center; gap: var(--rk-s-8); min-height: 32px; padding: 0 8px; border: 0; border-radius: var(--rk-r-xs); background: transparent; color: inherit; font-family: inherit; font-size: var(--rk-fs-sm); font-weight: var(--rk-fw-medium); line-height: 1.2; text-align: left; white-space: nowrap; cursor: pointer; }
    a.kpr-item { text-decoration: none; }
    .kpr-item:hover, .kpr-item:focus-visible { color: inherit; background: rgba(var(--kp-accent-rgb), .18); }
    .kpr-item > svg { width: 16px; height: 16px; }
    .kpr-lbl { overflow: hidden; min-width: 0; text-overflow: ellipsis; }
    .kpr-item[aria-pressed="true"] > svg { color: var(--kp-accent); }
    .kpr-later[aria-pressed="true"] > svg { fill: currentColor; }
    .kpr-narrow .kpr-item { justify-content: center; width: 32px; padding: 0; }
    .kpr-narrow .kpr-lbl, .kpr-solo .kpr-lbl { display: none; }
    .kpr-square > .kpr-menu { flex-flow: row wrap; width: 70px; max-width: none; padding: 2px; }
    .kpr-solo > .kpr-dots { display: none; }
    .kpr-act.kpr-solo > .kpr-menu { padding: 0; border: 0; border-radius: 0; background: none; box-shadow: none; opacity: 1; visibility: visible; transform: none; }
    .kpr-solo > .kpr-menu::after { content: none; }
    .kpr-act.kpr-solo .kpr-item[aria-pressed="true"] { background: var(--kpr-gold); color: var(--kpr-on-gold); }
    .kpr-solo .kpr-item[aria-pressed="true"] > svg { color: inherit; }
    .kpr-wait { cursor: progress; }
    .kpr-wait > svg, .kpr-busy > .kpr-dots > svg { display: none; }
    .kpr-wait::before, .kpr-busy > .kpr-dots::after { content: ""; flex: none; box-sizing: border-box; width: 14px; height: 14px; border: 2px solid currentColor; border-top-color: transparent; border-radius: 50%; animation: kpr-wait .7s linear infinite; }
    @keyframes kpr-wait { to { transform: rotate(360deg); } }
    /* «в папке»: тихий значок в верхнем углу, рядом с уголком «просмотрено» *∕
    .kpr-lmark { position: absolute; z-index: 4; top: 4px; right: 4px; display: flex; align-items: center; justify-content: center; width: 18px; height: 18px; border-radius: 50%; background: var(--rk-over); color: var(--kpr-gold); font-size: var(--rk-fs-xs); pointer-events: none; }
    .kpr-lmark > svg { fill: currentColor; }
    :is(a.kp-poster, .kp-item-row).is-watched .kpr-lmark { right: 26px; }
    /* кнопки у вкладок: той же высоты и вида, что сегментный переключатель сайта *∕
    .kpr-hide, .kpr-tomb { display: inline-flex; flex: none; align-items: center; justify-content: center; gap: var(--rk-s-8); box-sizing: border-box; height: var(--rk-h-md); margin: 0; padding: 0 14px; border: 0; border-radius: var(--rk-r-sm); background: var(--kp-surface-2); color: var(--kp-text-2); font-size: var(--rk-fs-md); font-weight: var(--rk-fw-medium); line-height: 1; white-space: nowrap; text-decoration: none; cursor: pointer; }
    .kpr-hide:hover, .kpr-tomb:hover { color: var(--kp-text); }
    .kpr-hide:focus-visible, .kpr-tomb:focus-visible { outline: 2px solid var(--kp-accent); outline-offset: 2px; }
    .kpr-hide > .bi { font-size: var(--rk-fs-lg); }
    .kpr-n { min-width: 1.7em; padding: 3px 5px; border-radius: var(--rk-r-full); background: rgba(var(--kp-accent-rgb), .14); color: var(--kp-accent); font-size: var(--rk-fs-xs); font-variant-numeric: tabular-nums; text-align: center; }
    .kpr-n:empty { display: none; }
    :is(.kpr-hide, .kpr-tomb)[hidden] { display: none; }
    .kpr-bar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rk-s-8); margin: 0 0 12px; }
    .kpr-w { white-space: pre; }
    /* в шапке без вкладок: прижаты вправо и не делают шапку выше строки заголовка *∕
    .kp-page-head > .kpr-in-head { margin: -4px 0 -4px auto; }
    .kpr-in-head > :is(.kpr-hide, .kpr-tomb) { height: 38px; }   /* как кнопка фильтра *∕
    .kp-page-head > .kpr-host { margin-left: auto; justify-content: flex-end; }
    .kpr-host > .kp-segment { flex: none; max-width: 100%; }
    @media (max-width: 991.98px) { .kpr-hide, .kpr-tomb { height: 52px; } .kpr-in-head > :is(.kpr-hide, .kpr-tomb) { height: 44px; } }
    @media (max-width: 575.98px) {
      .kp-page-head > .kpr-host { margin-left: 0; justify-content: flex-start; }
      .kpr-host > .kpr-hide { order: 1; }
      .kpr-host > .kpr-tomb { order: 2; }
      .kp-page-head > .kpr-in-head { margin: 0; }
      .kpr-w { display: none; }
      .kpr-l { display: inline-block; }
      .kpr-l::first-letter { text-transform: uppercase; }
    }
    .kpr-empty { margin-bottom: 16px; }
    .kpr-more { display: flex; justify-content: center; margin-top: 24px; }
    .kpr-toasts { position: fixed; z-index: 2000; left: 50%; bottom: 72px; display: flex; flex-direction: column; gap: var(--rk-s-8); width: max-content; max-width: calc(100vw - 24px); transform: translateX(-50%); }
    .kpr-toast { display: flex; align-items: center; gap: var(--rk-s-12); padding: 8px 8px 8px 14px; font-size: var(--rk-fs-md); }
    .kpr-toast button { flex: none; }
    .kpr-toast span { overflow: hidden; min-width: 0; max-width: 46ch; text-overflow: ellipsis; white-space: nowrap; }
    /* «Просмотрено» в плеере, в шапке *∕
    html[data-kpr-watched] .up-root .up-head-tags::before { content: "✓ Просмотрено"; display: inline-flex; align-items: center; height: calc(22px * var(--up-ui, 1)); padding: 0 var(--rk-s-6); border-radius: var(--rk-r-xs); background: #fff; color: #101013; font-size: var(--rk-fs-xs); font-weight: var(--rk-fw-bold); line-height: 1; letter-spacing: .02em; text-transform: uppercase; white-space: nowrap; text-shadow: none; }
    .kpr-film, .kpr-wseen, .kpr-lfilm, .kpr-llike { display: inline-flex; align-items: center; justify-content: center; gap: var(--rk-s-8); }
    .kp-stack > :is(.kpr-wseen, .kpr-lfilm, .kpr-llike) { width: 100%; }
    span.kpr-wseen { pointer-events: none; }
    .kpr-lfilm[aria-pressed="true"] > svg { fill: currentColor; }
    :is(.kpr-wseen, .kpr-lfilm)[aria-busy="true"] { opacity: .7; cursor: progress; }
    .kpr-pick-box { position: fixed; z-index: 2001; top: 50%; left: 50%; display: flex; flex-direction: column; gap: var(--rk-s-8); box-sizing: border-box; width: min(320px, calc(100vw - 24px)); max-height: 80vh; padding: 12px; font-size: var(--rk-fs-md); transform: translate(-50%, -50%); }
    .kpr-pick-list { display: flex; flex-direction: column; gap: var(--rk-s-6); overflow: auto; min-height: 0; }
    .kpr-pick-list > button { flex: none; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .kpr-pick-no { align-self: flex-end; }
    .kpr-grave-item { display: flex; flex-direction: column; gap: var(--rk-s-6); min-width: 0; }
    .kpr-grave-item > .kp-poster { flex: 1 1 auto; }
    .kpr-grave-search { max-width: 320px; }
    .dropdown-item.kpr-grave-link { display: flex; align-items: center; }
    .dropdown-item.kpr-grave-link .kpr-gi { margin-right: .5rem; }
  `);

  loadDead();
  loadSeen();
  startCards();
  startGrave();
})();

};

// ---------------------------------------------------------------------- модуль: similar
MODULES.similar = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
const GM_xhr0 = GM_xmlhttpRequest;
function rikiXhr(o) {
  const host = /^https:\/\/([a-z0-9.-]+)(?:[/?#]|$)/.exec(o.url), ok = ["raw.githubusercontent.com", "datasets.imdbws.com"];
  let good = false;
  if (host) for (let i = 0; i < ok.length; i++) { const h = host[1], d = h.length - ok[i].length; if (h === ok[i] || (d > 0 && h[d - 1] === '.' && h.slice(d) === ok[i])) good = true; }
  if (!good) { console.warn('[' + R.id + '] запрос не разрешён:', o.url); if (o.onerror) o.onerror({ error: 'address' }); return { abort() {} }; }
  return GM_xhr0(o);
}

  const rikiFilmCore = (filmsText, detailsText, thisYear, cutRule, ext, kind = 'film') => {
    // ------------------------------------------------------------ разбор и проверка
    const need = (cond, what) => { if (!cond) throw new Error('filmdb: ' + what); };
    const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
    const str = (x, max) => typeof x === 'string' && x.length <= max;
    const names = (x, max) => Array.isArray(x) && x.length <= max && x.every((s) => str(s, 100));
    const ids = (x, max) => Array.isArray(x) && x.length <= 64 && x.every((i) => int(i, 0, max - 1));

    const d = JSON.parse(filmsText);
    need(d && d.v === 1 && names(d.genres, 64) && names(d.countries, 1000), 'нет обязательных полей в films');
    need(Array.isArray(d.f) && d.f.length >= 1000 && d.f.length <= 100000, 'подозрительное число фильмов');
    // длительность сериала (это одна серия) бывает неизвестна
    const good = (r, minMin) => Array.isArray(r) && r.length >= 8 && int(r[0], 1, 2147483647) && int(r[1], 1870, 2200) && int(r[2], minMin, 900)
      && ids(r[3], d.genres.length) && ids(r[4], d.countries.length) && int(r[5], 0, 10000) && str(r[6], 300) && str(r[7], 300);
    const movies = d.f.filter((r) => good(r, 1));
    need(movies.length >= d.f.length * 0.99, 'много негодных записей в films');
    const extra = d.shows === undefined ? [] : d.shows;
    need(Array.isArray(extra) && extra.length <= 100000, 'негодный список сериалов');
    const shows = extra.filter((r) => good(r, 0) && int(r[9], 1, 2) && (r[10] === 0 || int(r[10], 1870, 2200)) && int(r[11], 0, 1000) && int(r[12], 0, 100000));
    need(shows.length >= extra.length * 0.99, 'много негодных записей в сериалах');
    const every = movies.concat(shows);
    const films = kind === 'all' ? every : kind === 'series' ? shows : movies;   // из этого всё и отбирается

    const more = JSON.parse(detailsText);
    need(more && more.v === 1 && names(more.tags, 512) && names(more.why, 512) && more.why.length === more.tags.length
      && Array.isArray(more.weights) && more.weights.length === more.tags.length && more.weights.every((w) => w >= 0 && w <= 2)
      && names(more.people, 300000) && names(more.series, 50000) && names(more.langs, 1000) && more.f && typeof more.f === 'object', 'нет обязательных полей в details');
    const by = new Map();
    let all = 0;
    for (const k of Object.keys(more.f)) {
      const r = more.f[k];
      all++;
      if (+k > 0 && Array.isArray(r) && r.length >= 8 && ids(r[0], more.tags.length) && ids(r[1], more.people.length) && ids(r[2], more.people.length)
        && ids(r[3], more.series.length) && ids(r[4], more.langs.length) && int(r[5], 0, 2147483647) && int(r[6], 0, 2147483647) && int(r[7], 0, 100)) by.set(+k, r);
    }
    need(all >= 1000 && all <= 100000 && by.size >= all * 0.99, 'много негодных записей в details');
    if (ext) ext.merge(more, by);   // дополнения (filmideas.js): новые темы встают в те же списки до подсчёта весов

    // ------------------------------------------------------------ веса
    // Причина должна что-то говорить о фильме. Частые и формальные метки («по роману», «тоже про полицию», место, эпоха, награда)
    // сами по себе не причина: лучше не показать фильм, чем показать с такой
    const VAGUE = ['по роману', 'по рассказу', 'по пьесе', 'реальные события', 'ремейк', 'артхаус и эксперимент', 'немое кино', 'полиция', 'убийство',
      'дети', 'семья', 'дружба', 'путешествие', 'взросление', 'отцы и дети', 'матери', 'брак и развод', 'природа и экология', 'сны и галлюцинации', 'супергерои'];
    // тяжёлые темы на виду не держим, пока у фильма есть другие; в поиске тем они остаются
    const HEAVY = ['сексуальное насилие', 'самоубийство', 'проституция'];
    // темы второстепенной линии: отмечены у множества известных сериалов, которые не о них. Плиткой на стене не стоят, сериал в «Похожие» не приводят
    const SIDE = ['предрассудки и гомофобия', 'измена', 'психика', 'болезнь'];
    // веса всегда считаются по фильмам: от сериалов и выбранного вида ответы о фильмах не зависят
    const n = movies.length;
    // «Похожие» отбирают по темам основной базы: у дополнений связей много и они шумнее (ext.base отдаёт темы до дополнения)
    const own0 = (kp, tags) => (ext ? ext.base(kp, tags) : tags);
    const tagCount = more.tags.map(() => 0), baseCount = more.tags.map(() => 0), genreCount = d.genres.map(() => 0), row = new Map();
    for (const r of every) row.set(r[0], r);
    for (const r of movies) {
      for (const g of r[3]) genreCount[g]++;
      const x = by.get(r[0]);
      if (x) { for (const i of x[0]) tagCount[i]++; for (const i of own0(r[0], x[0])) baseCount[i]++; }
    }
    // редкое совпадение весит больше частого
    const wTag = tagCount.map((c, i) => Math.log(n / (c + 1)) * more.weights[i]);
    const wNear = baseCount.map((c, i) => Math.log(n / (c + 1)) * more.weights[i]);
    const telling = more.tags.map((t, i) => more.weights[i] >= 0.5 && more.why[i].startsWith('тоже') && !VAGUE.includes(t));
    const wGenre = genreCount.map((c) => Math.log(n / (c + 1)) + 0.3);
    const cartoonId = d.genres.indexOf('мультфильм'), docuId = d.genres.indexOf('документальный');
    // сила связи фильма с темой (дополнения): слабая не причина и весит меньше
    const POWER = [0, 0.5, 1, 1.2];
    const pw = (kp, i) => (ext && ext.power ? ext.power(kp, i) : 2);
    const calm = (list) => { const a = list.filter((i) => !HEAVY.includes(more.tags[i])); return a.length ? a : list; };
    const isShow = (r) => r.length > 9;
    const brief = (r) => {
      const card = { kp: r[0], year: r[1], ru: r[6], orig: r[7], min: r[2], countries: r[4].map((i) => d.countries[i]) };
      if (isShow(r)) card.show = { mini: r[9] === 2, end: r[10], seasons: r[11], episodes: r[12] };
      return card;
    };
    // правило отсечки о длине фильма: серии сериала она не касается
    const fits = (rule, r, countries) => rule(r[1], countries, isShow(r) ? 0 : r[2], scoreOf(r)[0], scoreOf(r)[1]);
    // «Отсечка» (films-cut.js): спрятанные ею фильмы считаются один раз на настройку; null — ничего не режется
    let gone = null, cutNo = 0;
    const shown = (r) => !gone || !gone.has(r);

    // ------------------------------------------------------------ похожие
    const KEEP = 18, MAIN = 3;
    // О фильме и о сериале считает один расчёт, различаются только эти числа.
    // close: порог очков за настоящее сходство (без года, страны и известности). У сериалов тем и людей в базе меньше, поэтому есть
    // второй порог, weak: ниже close проходят только с веской уликой — те же авторы, актёр и общий жанр (actorGenre — доля),
    // две общие темы или одна редкая (rare — очки за темы). side: темы второстепенной линии: сериал они не приводят, в подписи
    // не идут и весят меньше (sideK). lang: прибавка за общий язык
    // weak действует только между сериалами: к фильмам мерка прежняя.
    // LINK — связь по переходам читателей Википедии: lift очков за удвоение веса сверх unit, не больше max. От strong она сама
    // приводит фильм, если с ним есть общая тема, не больше most на список. safe: столько первых из списка без связей
    // связи не выбрасывают; новое занимает только хвост
    const rule = (o) => {
      const side = new Set(o.side.map((t) => more.tags.indexOf(t)));
      return { ...o, side, w: wNear.map((w, i) => (side.has(i) ? w * o.sideK : w)) };
    };
    const FILM = rule({ close: 12.5, weak: Infinity, side: [], sideK: 1, lang: 1, strong: 100 });
    const SHOW = rule({ close: 12.5, weak: 7, rare: 7, actorGenre: 0.3, side: SIDE, sideK: 0.4, lang: 3, strong: 40 });
    const LINK = { unit: 20, lift: 2.5, max: 10, most: 3, safe: 12 };
    // дополнения (filmideas.js) могут поднять фильм за хорошую оценку и опустить слабый: { add, low }
    const scoreOf = (r) => (ext && ext.score && ext.score(r[0])) || [];
    const rank = (r) => (ext && ext.rank ? ext.rank(r) : { add: 0, low: 0 });
    const near18 = (kp) => {
      const base = row.get(kp), a = base && by.get(kp);
      if (!a) return [];
      const [, aDirs, aCast, aSeries, aLangs] = a.map((x) => new Set(Array.isArray(x) ? x : []));
      const aTags = new Set(own0(kp, a[0]));
      const p = isShow(base) ? SHOW : FILM;
      const links = ext && ext.linked && ext.linked(kp);   // Map(кп -> вес) или ничего, пока связи не загружены
      const aGenres = new Set(base[3]), aCountries = new Set(base[4]);
      let own = 0;
      for (const i of aGenres) own += wGenre[i];
      const cartoon = aGenres.has(cartoonId), docu = aGenres.has(docuId);
      // без промежуточных массивов и замыканий: проход по десяткам тысяч фильмов
      const has = (list, set) => { for (let i = 0; i < list.length; i++) if (set.has(list[i])) return true; return false; };
      const found = [];
      for (const r of films) {
        const b = r[0] !== kp && r[1] <= thisYear && shown(r) && by.get(r[0]);
        if (!b) continue;
        const series = has(b[3], aSeries), near = r[0] === a[5] || r[0] === a[6];
        const director = has(b[1], aDirs);
        let shared = 0, sum = own, tagScore = 0, casts = 0, actor = -1, common = false;
        const told = [];
        for (const i of r[3]) { if (aGenres.has(i)) shared += wGenre[i]; else sum += wGenre[i]; }
        // причиной годится только актёр на главных ролях (первые трое в титрах) в обоих фильмах, первый из них
        for (let j = 0; j < b[2].length; j++) if (aCast.has(b[2][j])) { casts++; if (actor < 0 && j < MAIN && a[2].indexOf(b[2][j]) < MAIN) actor = b[2][j]; }
        const bTags = own0(r[0], b[0]);
        for (const i of bTags) {
          if (!aTags.has(i)) continue;
          const s = pw(kp, i), o = pw(r[0], i);
          tagScore += p.w[i] * POWER[s] * POWER[o];
          if (!telling[i] || s < 2 || o < 2) continue;
          common = true;
          if (!p.side.has(i)) told.push(i);
        }
        const linked = (links && links.get(r[0])) || 0;
        const fits = series || near || director || actor >= 0 || told.length > 0;
        // сильная связь приводит и то, что отбор не нашёл, но только с общей темой
        const brought = linked >= p.strong && common;
        if (!(fits || brought)) continue;
        tagScore /= Math.sqrt(1 + bTags.length / 6);   // у фильма с десятком тегов совпадения случайнее
        let close = (series ? 11 : 0) + (near ? 3 : 0) + (director ? 7 : 0) + 2.2 * Math.min(casts, 3) + tagScore + (shared ? 9 * shared / sum : 0);
        // мультфильм к игровому и документальный к художественному — плохая пара даже при общих темах
        const odd = !series && (r[3].includes(cartoonId) !== cartoon || r[3].includes(docuId) !== docu) ? 0.45 : 1;
        close *= odd;
        const enough = fits && (close >= p.close || (close >= p.weak && isShow(r) && (series || near || director
          || (actor >= 0 && shared >= p.actorGenre * sum) || told.length > 1 || tagScore >= p.rare)));
        if (!enough) { if (!brought) continue; close = Math.max(close, p.close); }
        const score = close + odd * (3 * Math.exp(-Math.abs(r[1] - base[1]) / 10) + (has(b[4], aLangs) ? p.lang : 0) + (has(r[4], aCountries) ? 1 : 0)
          + 0.3 * Math.log(1 + r[5])) + (ext ? ext.close(base, r) : 0);   // известность только разводит близкие по очкам; дополнения — тоже
        const lift = linked ? Math.min(LINK.max, LINK.lift * Math.log2(1 + linked / LINK.unit)) : 0;
        told.sort((x, y) => p.w[y] - p.w[x]);
        const q = rank(r);
        found.push({ score: score + q.add - 6 * q.low, low: q.low, r, series: series || near, director, actor, told, linked, lift, added: !enough, sers: b[3], dirs: b[1] });
      }
      // разнообразие: чтобы один режиссёр или один тег не занял весь список, повторы дешевеют
      const select = (list) => {
        list.sort((x, y) => y.score - x.score || y.r[5] - x.r[5]);
        const pool = list.slice(0, 200), chosen = [], said = new Map();
        let directed = 0, added = 0;
        // не больше восьми из одной серии и трёх одного режиссёра, пока есть чем заменить
        const bySer = new Map(), byDir = new Map(), bump = (m, list) => { for (const x of list) m.set(x, (m.get(x) || 0) + 1); };
        const excess = (c) => (c.sers.some((x) => bySer.get(x) >= 8) ? 1 : 0) + (c.dirs.some((x) => byDir.get(x) >= 3) ? 1 : 0) + (c.added && added >= LINK.most ? 1 : 0);
        while (chosen.length < KEEP && pool.length) {
          let at = 0, top = -Infinity;
          pool.forEach((c, i) => {
            const s = c.score - 1000 * excess(c) - (c.director && !c.series ? 2.5 * Math.max(0, directed - 1) : 0) - (c.told.length && !c.series ? 0.8 * (said.get(c.told[0]) || 0) : 0);
            if (s > top) { top = s; at = i; }
          });
          const c = pool.splice(at, 1)[0];
          chosen.push(c);
          bump(bySer, c.sers);
          bump(byDir, c.dirs);
          if (c.director && !c.series) directed++;
          if (c.added) added++;
          if (c.told.length) said.set(c.told[0], (said.get(c.told[0]) || 0) + 1);
        }
        return chosen;
      };
      // сначала отбор по сходству, внутри него самые новые первыми; слабые — в конце, как бы новы ни были
      const order = (x, y) => x.low - y.low || y.r[1] - x.r[1];
      // плашки под карточкой: [подпись, тема | null]
      const chips = (c) => {
        const out = [];
        if (c.series) out.push(['из той же серии', null]);
        else if (c.director) out.push([isShow(base) ? 'те же авторы' : 'тот же режиссёр', null]);
        else if (c.actor >= 0 && !c.told.length) out.push(['играет ' + more.people[c.actor], null]);
        for (const i of calm(c.told)) { if (out.length >= 2) break; out.push([more.tags[i], more.tags[i]]); }
        if (ext && out.length === 1) out.push(...ext.why(base, c.r, out[0][0]));
        return out;
      };
      let chosen = select(found.filter((c) => !c.added));
      if (links) {
        // первые из списка без связей (и по сходству, и на экране) остаются на месте
        const seen = [...chosen].sort(order).filter((c) => chips(c).length);
        const safe = new Set([...chosen.slice(0, LINK.safe), ...seen.slice(0, LINK.safe)].map((c) => c.r));
        const had = new Set(chosen.map((c) => c.r)), keep = chosen.filter((c) => safe.has(c.r));
        const lifted = (c) => c.score + c.lift;
        const fresh = select(found.map((c) => ({ ...c, score: lifted(c) }))).filter((c) => c.linked && !had.has(c.r));
        const rest = chosen.filter((c) => !safe.has(c.r)).sort((x, y) => lifted(y) - lifted(x));
        chosen = [...keep, ...fresh.slice(0, KEEP - keep.length), ...rest].slice(0, KEEP);
      }
      // linked — вес связи по читателям Википедии: раздел подписывает «Читатели Википедии переходят отсюда»
      return chosen.sort(order)
        .map((c) => ({ ...brief(c.r), chips: chips(c), ...(c.linked ? { linked: c.linked } : {}) })).filter((x) => x.chips.length || x.linked);
    };

    // ------------------------------------------------------------ раздел «База фильмов»
    // Раздел ни про темы, ни про жанры не знает: он работает со списками «видов признаков» (KINDS), фильтров (FILTERS)
    // и сортировок (SORTS). Новые данные базы — новая строка здесь, а не новый код в разделе.
    // группы тем: каждая тема ровно в одной; новая в базе, которой здесь нет, попадёт в «Прочее»
    const GROUPS = [
      ['Преступления', 'ограбление|мафия|убийство|серийные убийцы|похищение|тюрьма|суд|полиция|наркотики|месть|терроризм|шпионы|азартные игры'],
      ['Фантастика', 'космос|пришельцы|роботы и ИИ|путешествия во времени|антиутопия|постапокалипсис|киберпанк|супергерои|динозавры|сказка|эксперименты и наука|эпидемия|драконы и чудовища'],
      ['Ужасы и мистика', 'зомби|вампиры|оборотни|привидения|демоны и одержимость|ведьмы и магия|слэшер|сны и галлюцинации'],
      ['Война и история', 'Первая мировая|Вторая мировая|Вьетнамская война|гражданская война|Античность и древний мир|гладиаторы и Античность|Средневековье|ниндзя и самураи|дикий Запад|XVI–XVIII века|XIX век|1900–1910-е|1920-е|1930-е|1940-е|1950-е|1960-е|1970-е|1980-е|1990-е'],
      ['Семья и отношения', 'семья|братья и сёстры|дружба|брак и развод|взросление|дети|подростки и школа|старость|Рождество и Новый год|каникулы и лето'],
      ['Внутренний мир', 'одиночество|смерть и горе|болезнь|психика|потеря памяти|самоубийство|алкоголь|сексуальное насилие'],
      ['Приключения и выживание', 'путешествие|выживание|катастрофы|море и корабли|пираты|авиация|гонки и машины|животные|лошади|природа и экология|остров|Арктика и Антарктика'],
      ['Общество', 'бедность|деньги и бизнес|работа|расизм|рабство|иммиграция|проституция|религия|политика|революция|нацизм и Холокост|холодная война|диктатура'],
      ['Искусство, спорт и награды', 'музыканты|танцы|кино и театр|бокс и единоборства|футбол|черная комедия|пародия|сатира|немое кино|артхаус и эксперимент|по роману|по пьесе|по комиксу|по игре|по сериалу|по мюзиклу или опере|реальные события|«Оскар» за лучший фильм|«Оскар»|Каннский фестиваль|Венецианский фестиваль|Берлинале|«Золотой глобус»|BAFTA|«Сезар»|«Ника» и «Золотой орёл»|«Сандэнс»'],
      ['Места', 'Нью-Йорк|Лос-Анджелес|Чикаго|Сан-Франциско|Бостон|Лас-Вегас|Техас|Калифорния|США|Лондон|Великобритания|Ирландия|Париж|Франция|Италия|Рим|Испания|Германия|Берлин|Австрия|Швеция и Скандинавия|Польша|Греция|Россия|Москва|Петербург|Япония|Токио|Китай|Гонконг|Корея|Индия|Африка|Ближний Восток|Латинская Америка|Канада|Австралия'],
    ].map(([name, list]) => [name, list.split('|')]);
    // награды и «по роману» — не соседи: они есть у всего подряд
    const FORMAL = /^(по |реальные события|«|Каннский|Венецианский|Берлинале|BAFTA)/;

    const made = d.made;
    const live = films.filter((r) => r[1] <= thisYear);
    const info = () => ({ made, total: live.length });
    const once = (f) => { let v; return () => (v === undefined ? (v = f()) : v); };
    const famous = once(() => [...live].sort((x, y) => y[5] - x[5] || y[1] - x[1]));
    const NONE = [];

    // виды признаков: of(фильм) — значения; group — заголовок подсказок поиска; near — считать соседей («Рядом»)
    const feature = (i, names) => (r) => { const x = by.get(r[0]); return x ? x[i].map((j) => names[j]) : NONE; };
    const KINDS = {
      theme: { group: 'Темы', of: feature(0, more.tags), near: true, hidden: (v) => HEAVY.includes(v), formal: (v) => FORMAL.test(v) },
      person: { group: 'Люди', of: (r) => { const x = by.get(r[0]); return x ? [...new Set([...x[1], ...x[2]].map((j) => more.people[j]))] : NONE; } },
      series: { group: 'Серии', of: feature(3, more.series), order: 'order', min: 2 },
    };
    // значение -> фильмы, самые известные первыми; строится при первом вопросе про этот вид
    const tables = {};
    const table = (kind) => tables[kind] || (tables[kind] = (() => {
      const m = new Map(), k = KINDS[kind];
      for (const r of famous()) for (const v of new Set(k.of(r))) { const a = m.get(v); if (a) a.push(r); else m.set(v, [r]); }
      if (k.min) for (const [v, a] of m) if (a.length < k.min) m.delete(v);
      return m;
    })());

    // то же без спрятанного отсечкой: пустые значения (и серии из одного фильма) исчезают
    const left = {};
    const cutTable = (kind) => {
      if (!gone) return table(kind);
      if (left[kind] && left[kind].no === cutNo) return left[kind].m;
      const m = new Map(), min = KINDS[kind].min || 1;
      for (const [v, a] of table(kind)) { const b = a.filter(shown); if (b.length >= min) m.set(v, b); }
      left[kind] = { no: cutNo, m };
      return m;
    };

    // фильтры: of(фильм) — ключи вариантов, к которым он относится; test(выбранное) — проверка, null — значение непонятно
    const byKeys = (of) => (picked, known) => (picked.every((v) => known.includes(v)) ? (r) => of(r).some((k) => picked.includes(k)) : null);
    const YEARS = [['now', 'Этот год', thisYear, thisYear], ['2020', '2020-е', 2020, 2029], ['2010', '2010-е', 2010, 2019], ['2000', '2000-е', 2000, 2009], ['old', 'До 2000', 0, 1999]];
    const MINS = [['s', 'До 1:30', 1, 90], ['m', 'До 2 ч', 1, 120], ['l', 'Дольше 2 ч', 121, 9999]];
    const buckets = (list, at) => (r) => { const out = []; for (const b of list) if (r[at] >= b[2] && r[at] <= b[3]) out.push(b[0]); return out; };
    const yearOf = buckets(YEARS, 1), minOf = buckets(MINS, 2);
    const genreOf = (r) => r[3].map((i) => d.genres[i]), countryOf = (r) => r[4].map((i) => d.countries[i]);
    const FILTERS = [
      { id: 'genre', title: 'Жанр', multi: true, of: genreOf, options: () => d.genres.map((g) => [g, g]), test: byKeys(genreOf) },
      { id: 'years', title: 'Годы', any: 'Любые годы', custom: 'years', of: yearOf, options: () => YEARS,
        test: ([v]) => {
          const m = /^(\d{4})?-(\d{4})?$/.exec(v), b = YEARS.find((x) => x[0] === v);
          if (!b && !(m && (m[1] || m[2]))) return null;
          let from = b ? b[2] : +m[1] || 0, till = b ? b[3] : +m[2] || 9999;
          if (from > till) [from, till] = [till, from];   // перевёрнутые границы меняем местами
          return (r) => r[1] >= from && r[1] <= till;
        } },
      { id: 'country', title: 'Страна', any: 'Любая страна', byCount: true, of: countryOf, options: () => d.countries.map((c) => [c, c]), test: byKeys(countryOf) },
      { id: 'mins', title: 'Длительность', any: 'Любая длина', of: minOf, options: () => MINS, test: byKeys(minOf) },
    ];
    const mix = (kp, seed) => Math.imul(kp ^ (seed * 2654435761), 2246822519) >>> 0;
    const SORTS = [
      { id: 'order', title: 'По порядку', only: 'series', by: () => (x, y) => x[1] - y[1] || y[5] - x[5] },
      { id: 'new', title: 'Новые', by: () => (x, y) => y[1] - x[1] || y[5] - x[5] },
      { id: 'fame', title: 'Известные', by: () => (x, y) => y[5] - x[5] || y[1] - x[1] },
      { id: 'mix', title: 'Вперемешку', seeded: true, by: (seed) => (x, y) => mix(x[0], seed) - mix(y[0], seed) },
    ];

    const weightOrder = (list, kp) => calm([...list].sort((x, y) => wTag[y] * POWER[pw(kp, y)] - wTag[x] * POWER[pw(kp, x)]));
    const full = (r) => {
      const x = by.get(r[0]);
      const card = { ...brief(r), genres: genreOf(r).slice(0, 2), dir: x && x[1].length ? more.people[x[1][0]] : '',
        tags: x ? weightOrder(x[0], r[0]).slice(0, 3).map((i) => more.tags[i]) : [] };
      if (ext) ext.card(card, r);
      return card;
    };

    // известность темы — по самым известным её фильмам (список уже идёт от известных), а не по их числу
    const renown = (list) => list.slice(0, 25).reduce((s, r) => s + r[5], 0);

    // стена: разделы плиток (по четыре постера, ни один не повторяется); all — весь список раздела без плиток
    function wall() {
      const used = new Set();
      const covers = (list) => {
        const out = [];
        for (const r of list) { if (!used.has(r[0])) { used.add(r[0]); out.push(r[0]); if (out.length === 4) break; } }
        return out;
      };
      const themes = cutTable('theme'), tiles = new Map();
      // маленькие темы выбирают первыми: у них меньше из чего
      for (const [t, list] of [...themes].sort((x, y) => x[1].length - y[1].length)) tiles.set(t, { kind: 'theme', t, n: list.length, fame: renown(list), kps: covers(list) });
      const grouped = new Set(GROUPS.flatMap((g) => g[1]));
      const sections = [...GROUPS, ['Прочее', more.tags.filter((t) => !grouped.has(t))]].map(([name, tags]) => {
        const own = tags.map((t) => tiles.get(t)).filter(Boolean).sort((x, y) => SIDE.includes(x.t) - SIDE.includes(y.t) || y.fame - x.fame);
        // крупные — четверть самых известных тем группы
        own.forEach((x, i) => { x.big = i < Math.ceil(own.length / 4); });
        return { name, tiles: own };
      }).filter((s) => s.tiles.length);
      const series = [...cutTable('series')].map(([t, list]) => ({ t, list, fame: list.slice(0, 6).reduce((s, r) => s + r[5], 0) })).sort((x, y) => y.fame - x.fame);
      const top = [], taken = new Set();
      for (const s of series) {
        if (top.length === 24) break;
        // та же серия под вторым названием
        if (s.list.filter((r) => taken.has(r[0])).length * 2 > s.list.length) continue;
        for (const r of s.list) taken.add(r[0]);
        top.push({ kind: 'series', t: s.t, n: s.list.length, kps: covers(s.list) });
      }
      if (series.length) sections.push({ name: 'Серии', tiles: top, allLabel: 'Показать все серии',
        all: series.map((s) => ['series', s.t, s.list.length]).sort((x, y) => x[1].localeCompare(y[1], 'ru')) });
      return { ...info(), sections };
    }

    // фильтры стены над набором фильмов. chosen: Map(фильтр -> значения). Ответ: out — подходящие, filters — описания
    // с числом у каждого варианта. Непонятное значение — null, а при lax такой фильтр просто не действует
    function sift(set, chosen, lax) {
      const active = [];
      for (const f of FILTERS) {
        const picked = chosen.get(f.id);
        if (!picked) continue;
        const test = f.test(picked, f.options().map((o) => o[0]));
        if (!test) { if (lax) continue; return null; }
        active.push({ f, test });
      }
      // число у каждого варианта — сколько останется при остальных выбранных
      const counts = FILTERS.map(() => new Map());
      const out = [];
      for (const r of set) {
        let failed = null, fails = 0;
        for (const a of active) if (!a.test(r)) { failed = a.f; if (++fails > 1) break; }
        if (fails > 1) continue;
        for (let i = 0; i < FILTERS.length; i++) {
          if (failed && failed !== FILTERS[i]) continue;
          for (const k of FILTERS[i].of(r)) counts[i].set(k, (counts[i].get(k) || 0) + 1);
        }
        if (!fails) out.push(r);
      }
      const filters = FILTERS.map((f, i) => {
        let options = f.options().map(([v, label]) => [v, label, counts[i].get(v) || 0]);
        // длинный список (страны): без пустых, самые большие первыми
        if (f.byCount) options = options.filter((o) => o[2] || (chosen.get(f.id) || []).includes(o[0])).sort((x, y) => y[2] - x[2]);
        return { id: f.id, title: f.title, any: f.any, multi: !!f.multi, custom: f.custom || '', options };
      });
      return { out, filters, active };
    }

    // список. pick: [[вид или фильтр, значение]]; незнакомое — null: раздел покажет стену
    function list(q) {
      const subjects = [], chosen = new Map();
      for (const [k, v] of q.pick || []) {
        if (Object.prototype.hasOwnProperty.call(KINDS, k)) { if (!table(k).has(v)) return null; subjects.push([k, v]); }
        else if (FILTERS.some((f) => f.id === k)) (chosen.get(k) || chosen.set(k, []).get(k)).push(v);
        else return null;
      }
      let all = live;
      for (const [k, v] of subjects) { const own = new Set(table(k).get(v)); all = all.filter((r) => own.has(r)); }
      const set = gone ? all.filter(shown) : all;

      const sifted = sift(set, chosen);
      if (!sifted) return null;
      const { out, filters, active } = sifted;
      // сколько подходящих под те же фильтры прячет отсечка: пустой список из-за неё называется так
      const hidden = gone ? all.filter((r) => gone.has(r) && active.every((a) => a.test(r))).length : 0;
      const sorts = SORTS.filter((s) => (!s.only || subjects.some((x) => x[0] === s.only)) && (!s.when || s.when()));
      const sort = sorts.find((s) => s.id === q.sort) || (q.sort ? null : sorts.find((s) => s.id !== 'order' || subjects.some((x) => KINDS[x[0]].order)));
      if (!sort) return null;
      out.sort(sort.by(+q.seed || 1, subjects));

      // «Рядом» и «Добавить» — по каждому выбранному виду, у которого они есть
      const near = [], add = [];
      for (const [kind, k] of Object.entries(KINDS)) {
        const mine = subjects.filter((x) => x[0] === kind).map((x) => x[1]);
        if (!k.near || !mine.length) continue;
        const shared = new Map(), here = new Map();
        const count = (into, list) => { for (const r of list) for (const v of k.of(r)) into.set(v, (into.get(v) || 0) + 1); };
        count(shared, set);
        count(here, out);
        const formal = !!k.formal && mine.some((v) => k.formal(v));
        // соседи по совместной встречаемости с поправкой на размер, иначе везде были бы самые большие
        near.push(...[...shared].filter(([v, n]) => n >= 2 && !mine.includes(v) && !(k.hidden && k.hidden(v)) && (formal || !(k.formal && k.formal(v))))
          .map(([v, n]) => [kind, v, n, n / Math.pow((cutTable(kind).get(v) || []).length + 20, 0.6)]).sort((x, y) => y[3] - x[3]).slice(0, 10).map((x) => x.slice(0, 3)));
        add.push(...[...here].filter(([v]) => !mine.includes(v)).sort((x, y) => y[1] - x[1]).map(([v, n]) => [kind, v, n]));
      }
      return {
        ...info(), hidden, found: out.length, items: out.slice(0, q.limit || 24).map(full), subjects, near, add,
        kps: q.all ? Int32Array.from(out, (r) => r[0]) : undefined,   // «Карта кино»: что подсветить
        sort: sort.id, sorts: sorts.map((s) => [s.id, s.title, !!s.seeded]), filters,
      };
    }

    // ------------------------------------------------------------ поиск
    const words = (s) => ' ' + String(s).toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
    // указатель строится один раз, при первом вопросе
    const index = once(() => ({
      films: famous().map((r) => ({ r, ru: words(r[6]), orig: words(r[7]), w: words(r[6] + ' ' + r[7] + ' ' + (r[8] || '') + ' ' + r[1]) })),   // r[8]: длинное название, когда показываем короткое
      kinds: Object.entries(KINDS).map(([kind, k]) => ({ kind, title: k.group,
        all: [...table(kind)].map(([v, l]) => ({ v, l, w: words(v) })) })),
    }));
    // подсказки по темам и людям — по тому, что осталось после отсечки
    let hinted = null;
    const groups = () => {
      if (hinted && hinted.no === cutNo) return hinted.list;
      const list = index().kinds.map((g) => ({ kind: g.kind, title: g.title, list: g.all.reduce((out, x) => {
        const l = gone ? cutTable(g.kind).get(x.v) : x.l;
        if (l) out.push({ v: x.v, w: x.w, n: l.length, fame: l.reduce((s, r) => s + r[5], 0) });
        return out;
      }, []).sort((x, y) => y.fame - x.fame) }));
      hinted = { no: cutNo, list };
      return list;
    };
    // регистр, ё/е и порядок слов не важны: каждое набранное слово — начало какого-то слова в названии
    function search(text) {
      const q = words(text), tokens = q.split(' ').filter(Boolean);
      const ix = index();
      if (q.length < 3) return { films: [], groups: [] };
      const has = (w) => tokens.every((t) => w.includes(' ' + t));
      const first = (l, n) => { const out = []; for (const x of l) { if (has(x.w)) { out.push(x); if (out.length === n) break; } } return out; };
      // точное название вперёд известности
      const exact = ix.films.filter((x) => x.ru === q || x.orig === q).slice(0, 4);
      const others = [];
      for (const x of ix.films) {
        if (others.length === 4) break;
        if (has(x.w) && shown(x.r) && !exact.includes(x)) others.push(x);
      }
      // набранное точное название находит и спрятанный отсечкой фильм, с пометкой
      const found = [...exact, ...others].slice(0, 4);
      return {
        films: found.map((x) => (shown(x.r) ? brief(x.r) : { ...brief(x.r), cut: true })),
        groups: groups().map((g) => ({ kind: g.kind, title: g.title, items: first(g.list, 4).map((x) => [x.v, x.n]) })).filter((g) => g.items.length),
      };
    }

    const api = {
      // всё, что нужно странице фильма
      film: (kp) => ({ items: near18(+kp) }),
      wall, list, search,
      // «Карта кино»: известность, год, длина и набор стран по списку номеров (год 0 — нет в базе или ещё не вышел),
      // карточки для подписей. Наборы стран повторяются, поэтому land — номер в lands
      mapFilms: (kps) => {
        const fame = new Uint16Array(kps.length), year = new Uint16Array(kps.length), min = new Uint16Array(kps.length), land = new Uint16Array(kps.length);
        const lands = [[]], at = new Map([['', 0]]);
        // оценка и голоса — для отсечки по оценке; 0 — оценки нет
        const rate = new Float32Array(kps.length), votes = new Uint32Array(kps.length);
        for (let i = 0; i < kps.length; i++) {
          const r = row.get(kps[i]);
          if (!r || r[1] > thisYear) continue;
          const score = scoreOf(r);
          if (score.length) { rate[i] = score[0]; votes[i] = score[1]; }
          fame[i] = r[5];
          year[i] = r[1];
          min[i] = r[2];
          const key = r[4].join(',');
          let n = at.get(key);
          if (n === undefined && lands.length < 65536) { n = lands.push(countryOf(r)) - 1; at.set(key, n); }
          land[i] = n || 0;
        }
        return { fame, year, min, land, lands, rate, votes };
      },
      peek: (kps) => kps.map((kp) => { const r = row.get(kp); return r ? full(r) : null; }),
      // внутренности для расчётов снаружи («Моя карта»): pw — сила связи фильма с темой 1–3, scoreOf — [оценка, голоса]
      internals: () => ({ row, by, more, d, wTag, telling, pw, scoreOf, year: thisYear }),
      // настройка отсечки (films-cut.js) или null
      cut: (s) => {
        const rule = s && s.on && cutRule ? cutRule(s) : null;
        gone = rule ? new Set(live.filter((r) => !fits(rule, r, countryOf(r)))) : null;
        if (gone && !gone.size) gone = null;
        cutNo++;
        return true;
      },
      // для окна отсечки: сколько осталось бы с этой настройкой и сколько фильмов у каждой страны
      cutInfo: (s) => {
        const rule = s && cutRule ? cutRule({ ...s, on: true }) : null, counts = d.countries.map(() => 0);
        let rest = 0;
        for (const r of live) {
          if (!rule || fits(rule, r, countryOf(r))) rest++;
          for (const i of r[4]) counts[i]++;
        }
        return { left: rest, total: live.length, countries: d.countries.map((c, i) => [c, counts[i]]).filter((x) => x[1]) };
      },
    };
    if (ext) ext.hook({ ops: api, d, more, films, by, row, live, thisYear, wTag, wGenre, calm, shown, brief, full, famous, renown, table, cutTable, info,
      cutNo: () => cutNo, plain: words, sift, isShow, KINDS, FILTERS, SORTS, GROUPS, HEAVY, SIDE });
    return api;
  };

  const rikiFilmDb = (opt) => {
    const o = opt || {};
    const BASE = o.base || "https://raw.githubusercontent.com/rikilucy7/makeover/main/data/";
    const DAY = 864e5, WEEK = 7 * DAY, HOUR = 36e5, KEEP = 400, RESULT = 'r2:';   // RESULT: поменять, если поменялся расчёт
    const now = o.now || (() => Date.now());
    const xhr = o.xhr || (typeof rikiXhr === 'function' ? rikiXhr : GM_xmlhttpRequest);
    const calm = o.calm || (() => {});   // ждём его перед скачиванием: вызывающий откладывает, пока идёт фильм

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
      return { get: (k) => run('readonly', (s) => s.get(k)), set: (k, v) => run('readwrite', (s) => s.put(v, k)), del: (k) => run('readwrite', (s) => s.delete(k)) };
    };
    const store = o.store || rikiIdb('riki-filmdb');
    // кэш не обязателен: запрещён или переполнен — просто скачаем ещё раз
    const read = async (k) => { try { return await store.get(k); } catch (e) { return undefined; } };
    const write = async (k, v) => { try { await store.set(k, v); return true; } catch (e) { console.warn('[filmdb] кэш не записан:', e); return false; } };

    // метка «уже качали без кэша» вне IndexedDB: иначе без него 2 МБ на каждой странице
    const guard = o.guard || {
      get: (k) => { try { return +(typeof GM_getValue === 'function' ? GM_getValue(k, 0) : localStorage.getItem(k)) || 0; } catch (e) { return NaN; } },
      set: (k, v) => { try { if (typeof GM_setValue === 'function') GM_setValue(k, v); else localStorage.setItem(k, v); return true; } catch (e) { return false; } },
    };

    const download = (name, limit) => new Promise((ok, fail) => {
      let req = null;
      const bad = (why) => fail(new Error(name + ': ' + why));
      req = xhr({
        method: 'GET', url: BASE + name, responseType: 'text', anonymous: true, timeout: 90000,
        onload: (r) => {
          const t = r.response;
          // целиком разбирает тот, кто считает; здесь — дешёвая проверка на обрыв и чужой файл
          const head = typeof t === 'string' && t.length <= limit && /^\{"v":1,"made":"(\d{4}-\d\d-\d\d)"/.exec(t.slice(0, 60));
          if (r.status !== 200) bad('ответ ' + r.status); else if (!head || !t.trimEnd().endsWith('}')) bad('негодный файл'); else ok({ text: t, made: head[1] });
        },
        onprogress: (r) => { if (r.loaded > limit * 2 && req) { req.abort(); bad('слишком большой'); } },
        onerror: () => bad('сеть'), ontimeout: () => bad('время вышло'), onabort: () => bad('прервано'),
      });
    });

    // mark: что ещё записать в meta
    const fetchBoth = async (old, mark) => {
      await calm();
      const films = await download('films.json', 8e6);
      const details = await download('details.json', 12e6);
      // метка базы: две даты и размеры, чтобы другая сборка той же даты не сошла за прежнюю
      const made = [films.made, details.made, films.text.length, details.text.length].join('|');
      const dates = (m) => m.slice(0, 21);
      if (old && dates(made) < dates(old)) throw new Error('filmdb: на сервере версия старше, чем в кэше');
      // не записалось (переполнено, запрещено) — ставим метку, записалось — снимаем
      const kept = (await write('films.json', films.text)) && (await write('details.json', details.text)) && (await write('meta', { made, checked: now(), ...mark }));
      guard.set('filmdb.try', kept ? 0 : now());
      return { films: films.text, details: details.text, made };
    };

    // не чаще раза в неделю, в фоне. Отметка заранее: другие вкладки не пойдут следом
    const refresh = async (meta) => {
      if (now() - meta.checked <= WEEK) return;
      await write('meta', { made: meta.made, checked: now() - WEEK + DAY });
      fetchBoth(meta.made).catch((e) => console.warn('[filmdb] не обновлено:', e));
    };

    // обновить базу, не дожидаясь недели: кэш от прежнего скрипта или на сервере дополнения новее. Не чаще раза в час
    let catching = null;
    const catchUp = () => catching || (catching = (async () => {
      const meta = await read('meta');
      if (!meta || !meta.made || now() - (meta.tried || 0) < HOUR) return null;
      await write('meta', { ...meta, tried: now() });
      try { return await fetchBoth(meta.made, { tried: now() }); } catch (e) { console.warn('[filmdb] не обновлено:', e); return null; }
    })().finally(() => { catching = null; }));
    // читалка дополнений (filmdb-plus.js) увидела на сервере сборку новее нашей
    rikiFilmDb.newer = async (date) => { const meta = await read('meta'); if (meta && meta.made && meta.made.slice(0, 10) < date) await catchUp(); };

    // тексты обоих файлов: из кэша или из сети
    let loading = null;
    const texts = () => loading || (loading = (async () => {
      const meta = await read('meta');
      if (meta && meta.made) {
        const films = await read('films.json'), details = await read('details.json');
        if (films && details) {
          // база без сериалов осталась от прежнего скрипта
          if (!films.includes('"shows":')) { const got = await catchUp(); if (got) return got; } else refresh(meta);
          return { films, details, made: meta.made };
        }
      }
      if (meta && meta.failed && now() - meta.failed < HOUR) throw new Error('filmdb: недавно не скачалось, повтор позже. ' + (meta.why || ''));
      const last = guard.get('filmdb.try'), blocked = Math.abs(now() - last) < DAY;
      // кэш не работает: метка ставится до скачивания, а если её некуда записать, не качаем вовсе
      if (!(await write('probe', now()))) {
        if (blocked || Number.isNaN(last) || !guard.set('filmdb.try', now())) throw new Error('filmdb: кэш не работает, чаще раза в сутки не качаем');
      } else if (blocked) throw new Error('filmdb: в прошлый раз не сохранилось, повтор через сутки');
      try { return await fetchBoth(null); } catch (e) { await write('meta', { failed: now(), why: String(e.message) }); throw e; }
    })().finally(() => { loading = null; }));

    return {
      base: BASE,   // откуда качать: тем же путём ходит «Карта кино» за своими файлами
      texts,
      // файлы в кэше не разобрались
      drop: () => write('meta', { failed: now() }),
      // «Повторить» по щелчку человека: забыть, что недавно не скачалось
      // метка вне IndexedDB снимается всегда: без кэша другой нет
      retry: async () => { guard.set('filmdb.try', 0); const m = await read('meta'); if (m && m.failed) await write('meta', { failed: 0 }); },
      // готовый ответ (по номеру фильма или 'wall') от той же базы, что лежит в кэше, или null. База сама не читается
      async result(key) {
        const meta = await read('meta');
        if (!meta || !meta.made) return null;
        refresh(meta);
        const r = await read(RESULT + key);
        return r && r.made === meta.made ? r : null;
      },
      // стена тем: одна, из очереди ответов по фильмам не вытесняется
      put: (key, made, r) => write(RESULT + key, { ...r, made }),
      async keep(kp, made, r) {
        const list = (await read('results')) || [], next = list.filter((x) => x !== kp);
        next.push(kp);
        while (next.length > KEEP) { try { await store.del(RESULT + next.shift()); } catch (e) { break; } }
        await write(RESULT + kp, { ...r, made });
        await write('results', next);
      },
    };
  };

  const rikiFilmPlus = (opt) => {
    const o = opt || {};
    const BASE = o.base || "https://raw.githubusercontent.com/rikilucy7/makeover/main/data/";
    const DAY = 864e5, WEEK = 7 * DAY, HOUR = 36e5;
    const now = o.now || (() => Date.now());
    const xhr = o.xhr || (typeof rikiXhr === 'function' ? rikiXhr : GM_xmlhttpRequest);
    const LIMIT = 16e6;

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
      return { get: (k) => run('readonly', (s) => s.get(k)), set: (k, v) => run('readwrite', (s) => s.put(v, k)), del: (k) => run('readwrite', (s) => s.delete(k)) };
    };
    const store = o.store || rikiIdb('riki-filmdb-plus');
    const read = async (k) => { try { return await store.get(k); } catch (e) { return undefined; } };
    const write = async (k, v) => { try { await store.set(k, v); return true; } catch (e) { console.warn('[filmdb+] кэш не записан:', e); return false; } };

    const download = (file) => new Promise((ok, fail) => {
      let req = null;
      const bad = (why) => fail(new Error(file + ': ' + why));
      req = xhr({
        method: 'GET', url: BASE + file, responseType: 'text', anonymous: true, timeout: 90000,
        onload: (r) => { if (r.status !== 200) bad('ответ ' + r.status); else if (!r.response || r.response.length > LIMIT) bad('размер'); else ok(r.response); },
        onprogress: (r) => { if (r.loaded > LIMIT * 2 && req) { req.abort(); bad('слишком большой'); } },
        onerror: () => bad('сеть'), ontimeout: () => bad('время вышло'), onabort: () => bad('прервано'),
      });
    });

    // ------------------------------------------------------------ разбор и проверка
    const need = (cond, what) => { if (!cond) throw new Error('filmdb+: ' + what); };
    const int = (x, a, b) => Number.isInteger(x) && x >= a && x <= b;
    const str = (x, max) => typeof x === 'string' && x.length <= max;
    const names = (x, max) => Array.isArray(x) && x.length <= max && x.every((s) => str(s, 120));

    // строка: [кп, темы, победы, номинации, imdb, сценаристы, операторы, композиторы, пометки, сборы, бюджет, название]; хвост нулей отрезан
    const parse = (text) => {
      const j = JSON.parse(text);
      need(j && j.v === 1, 'незнакомая версия');
      need(str(j.made, 10) && /^\d{4}-\d\d-\d\d$/.test(j.made) && names(j.kinds, 16) && names(j.awards, 30) && names(j.people, 100000)
        && Array.isArray(j.topics) && j.topics.length <= 5000
        && j.topics.every((t) => Array.isArray(t) && str(t[0], 120) && int(t[1], 0, j.kinds.length - 1))
        && Array.isArray(j.f) && j.f.length >= 1000 && j.f.length <= 100000, 'нет обязательных полей');
      const ids = (x, max) => x === 0 || (Array.isArray(x) && x.length <= 300 && x.every((i) => int(i, 0, max - 1)));
      const mask = (1 << j.awards.length) - 1;
      const num = (x, max) => x === undefined || int(x, 0, max);
      const by = new Map(), power = new Map(), shows = new Set();
      const extra = j.shows === undefined ? [] : j.shows;
      need(Array.isArray(extra) && extra.length <= 100000, 'негодный список сериалов');
      // s: по строке цифр 1–3 на фильм, в порядке его тем (сколько источников подтвердили связь)
      for (const [rows, strong, isShow] of [[j.f, j.s, false], [extra, j.showsStrength, true]]) {
        const s = Array.isArray(strong) && strong.length === rows.length ? strong : null;
        let good = 0;
        rows.forEach((r, n) => {
          if (Array.isArray(r) && int(r[0], 1, 2147483647) && ids(r[1] || 0, j.topics.length) && num(r[2], mask) && num(r[3], mask) && num(r[4], 999999999)
            && ids(r[5] || 0, j.people.length) && ids(r[6] || 0, j.people.length) && ids(r[7] || 0, j.people.length)
            && num(r[8], 255) && num(r[9], 1e8) && num(r[10], 1e8) && str(r[11] || '', 300)) {
            good++;
            by.set(r[0], r);
            if (isShow) shows.add(r[0]);
            if (s && typeof s[n] === 'string' && s[n].length === (r[1] || []).length && /^[1-3]*$/.test(s[n])) power.set(r[0], s[n]);
          }
        });
        need(good >= rows.length * 0.99, 'много негодных записей');
      }
      return { made: j.made, src: j.src, kinds: j.kinds, topics: j.topics, awards: j.awards, people: j.people, by, power, shows };
    };

    // places.json: { countries, places: [[название, номер страны | -1, широта, долгота]], f: { кп: [номера мест] } }
    const parsePlaces = (text) => {
      const j = JSON.parse(text);
      need(j && j.v === 1, 'незнакомая версия');
      need(str(j.made, 10) && names(j.countries, 1000) && Array.isArray(j.places) && j.places.length <= 100000 && j.f && typeof j.f === 'object', 'нет обязательных полей');
      const coord = (x, max) => x === undefined || (typeof x === 'number' && Math.abs(x) <= max);
      need(j.places.every((p) => Array.isArray(p) && str(p[0], 200) && int(p[1], -1, j.countries.length - 1) && coord(p[2], 90) && coord(p[3], 180)), 'негодные места');
      const by = new Map();
      let all = 0;
      for (const k of Object.keys(j.f)) {
        const a = j.f[k];
        all++;
        if (+k > 0 && Array.isArray(a) && a.length <= 64 && a.every((i) => int(i, 0, j.places.length - 1))) by.set(+k, a);
      }
      need(all >= 500 && all <= 200000 && by.size >= all * 0.99, 'много негодных записей');
      return { made: j.made, src: j.src, countries: j.countries, places: j.places, by };
    };

    // links.json: { f: { кп: [кп, вес, кп, вес, …] }, s: { кп: [кп той же серии] } }
    const parseLinks = (text) => {
      const j = JSON.parse(text);
      need(j && j.v === 1, 'незнакомая версия');
      need(str(j.made, 10) && j.f && typeof j.f === 'object' && j.s && typeof j.s === 'object', 'нет обязательных полей');
      const id = (x) => int(x, 1, 2147483647);
      const table = (from, check) => {
        const by = new Map();
        let all = 0;
        for (const k of Object.keys(from)) {
          const a = from[k];
          all++;
          if (+k > 0 && Array.isArray(a) && a.length <= 64 && check(a)) by.set(+k, a);
        }
        need(all <= 200000 && by.size >= all * 0.99, 'много негодных записей');
        return by;
      };
      const f = table(j.f, (a) => a.length % 2 === 0 && a.every((x, i) => (i % 2 ? int(x, 1, 1e6) : id(x))));
      need(f.size >= 500, 'связей подозрительно мало');
      return { made: j.made, src: j.src, f, s: table(j.s, (a) => a.every(id)) };
    };

    // строка feel.json: [кп, [тег, сила 1–3, тег, сила, …]]
    const parseFeel = (text) => {
      const j = JSON.parse(text);
      need(j && j.v === 1, 'незнакомая версия');
      need(str(j.made, 10) && names(j.tags, 500) && Array.isArray(j.f) && j.f.length >= 500 && j.f.length <= 100000, 'нет обязательных полей');
      const by = new Map();
      for (const r of j.f) {
        if (Array.isArray(r) && int(r[0], 1, 2147483647) && Array.isArray(r[1]) && r[1].length % 2 === 0 && r[1].length <= 2 * j.tags.length
          && r[1].every((x, i) => (i % 2 ? int(x, 1, 3) : int(x, 0, j.tags.length - 1)))) by.set(r[0], r[1]);
      }
      need(by.size >= j.f.length * 0.99, 'много негодных записей');
      return { made: j.made, src: j.src, tags: j.tags, by };
    };

    // ------------------------------------------------------------ загрузка
    let data = null, feel = null, spots = null, web = null, topicIndex = null;
    const facetCache = new Map();
    const pending = {}, states = { 'plus.json': 'idle', 'feel.json': 'idle', 'places.json': 'idle', 'links.json': 'idle' };

    const fetchNew = async (file, check, old) => {
      const raw = await download(file);
      const value = check(raw);
      need(!old || value.made >= old.made, 'на сервере версия старше, чем в кэше');
      await write(file, { data: raw, made: value.made, checked: now() });
      return value;
    };

    const open = async (file, check, baseMade) => {
      const rec = await read(file);
      let value = null;
      if (rec && rec.data) { try { value = check(rec.data); } catch (e) { console.warn('[filmdb+] кэш негоден:', e); } }
      // в кэше та же сборка, что у основной базы, или новее (тогда отстала база): раз в неделю проверить в фоне
      if (value && (!baseMade || value.made >= baseMade)) {
        if (now() - rec.checked > WEEK) {
          await write(file, { data: rec.data, made: rec.made, checked: now() - WEEK + DAY });
          fetchNew(file, check, value).catch((e) => console.warn('[filmdb+] не обновлено:', e));
        }
        return value;
      }
      // прежняя сборка или пусто: качаем, но не чаще раза в час
      if (rec && rec.tried && now() - rec.tried < HOUR) return value;
      // метка часа ставится только после неудачи: закрытая посреди загрузки вкладка ею не считается
      try {
        const got = await fetchNew(file, check, value);
        // на сервере всё ещё прежняя сборка
        if (baseMade && got.made < baseMade) await write(file, Object.assign({}, await read(file), { tried: now() }));
        return got;
      } catch (e) {
        await write(file, Object.assign({}, rec, { tried: now() }));
        if (value) return value;
        throw e;
      }
    };

    const loadFile = (file, check, have, keep, baseMade) => {
      if (have() && (!baseMade || have().made === baseMade)) return Promise.resolve(true);
      if (pending[file]) return pending[file].then(() => loadFile(file, check, have, keep, baseMade));
      states[file] = 'loading';
      pending[file] = open(file, check, baseMade).then((v) => {
        if (!v || (baseMade && v.made !== baseMade)) {
          // обновить основную базу (filmdb.js); ответа не ждём
          if (v && v.made > baseMade && typeof rikiFilmDb === 'function' && rikiFilmDb.newer) rikiFilmDb.newer(v.made).catch((e) => console.warn('[filmdb+]', e));
          states[file] = 'mismatch';
          return false;
        }
        keep(v); facetCache.clear(); topicIndex = null; states[file] = 'ready'; return true;
      }, (e) => { console.warn('[filmdb+]', e); states[file] = 'error'; return false; }).finally(() => { pending[file] = null; });
      return pending[file];
    };

    /** baseMade: дата films.json (db.made.films). Файл от другой сборки не используется, load() вернёт false. *∕
    const load = (baseMade) => loadFile('plus.json', parse, () => data, (v) => { data = v; }, baseMade);
    /** «Ощущения» грузятся отдельно: у них своя, некоммерческая лицензия. Нужен и load(). *∕
    const loadFeel = (baseMade) => loadFile('feel.json', parseFeel, () => feel, (v) => { feel = v; }, baseMade);
    const loadPlaces = (baseMade) => loadFile('places.json', parsePlaces, () => spots, (v) => { spots = v; }, baseMade);
    const loadLinks = (baseMade) => loadFile('links.json', parseLinks, () => web, (v) => { web = v; }, baseMade);

    // ------------------------------------------------------------ ответы
    const bits = (mask) => data.awards.filter((_, i) => mask & (1 << i));
    const who = (a) => (a || []).map ? (a || []).map((i) => data.people[i]) : [];

    const feelOf = (kp) => {
      const a = feel && feel.by.get(+kp), out = [];
      if (a) for (let i = 0; i < a.length; i += 2) out.push({ name: feel.tags[a[i]], power: a[i + 1] });
      return out.sort((x, y) => y.power - x.power);
    };

    const powerAt = (kp, n) => { const s = data.power.get(kp); return s ? +s[n] : 1; };
    /** Сила связи фильма с темой: 0 — темы у фильма нет, 1–3. Для сортировки: сначала сильные, потом по известности. *∕
    const strength = (kp, name) => {
      const r = data && data.by.get(+kp);
      const n = r && r[1] ? r[1].indexOf(topicId(name)) : -1;
      return n < 0 ? 0 : powerAt(r[0], n);
    };

    const of = (kp) => {
      const r = data && data.by.get(+kp);
      if (!r) return null;
      const [, topics, wins, noms, imdb, writers, camera, composers, flags, box, budget, ru] = r;
      return {
        // power 1–3: сколько источников подтвердили; в порядке убывания
        topics: (topics || []).map((i, n) => ({ name: data.topics[i][0], kind: data.kinds[data.topics[i][1]], power: powerAt(r[0], n) }))
          .sort((a, b) => b.power - a.power),
        won: bits(wins || 0), nominated: bits(noms || 0),
        imdb: imdb ? 'tt' + String(imdb).padStart(7, '0') : '',
        writers: who(writers || []), camera: who(camera || []), composers: who(composers || []),
        bw: !!(flags & 1), silent: !!(flags & 2),
        box: (box || 0) * 1000, budget: (budget || 0) * 1000,   // доллары США, 0 = неизвестно
        ru: ru || '',   // русское название, если в основной базе его нет
        feel: feelOf(kp),   // пусто, пока не было loadFeel()
      };
    };

    /** Где снимали: [{ name, country, lat, lon }], координат может не быть (null). Пусто, пока не было loadPlaces(). *∕
    const places = (kp) => ((spots && spots.by.get(+kp)) || []).map((i) => {
      const [name, c, lat, lon] = spots.places[i];
      return { name, country: c < 0 ? '' : spots.countries[c], lat: lat === undefined ? null : lat, lon: lon === undefined ? null : lon };
    });

    /** Куда переходят читатели статьи о фильме: [{ kp, weight }] по убыванию веса. Пусто, пока не было loadLinks(). *∕
    const linked = (kp) => {
      const a = (web && web.f.get(+kp)) || [], out = [];
      for (let i = 0; i < a.length; i += 2) out.push({ kp: a[i], weight: a[i + 1] });
      return out.sort((x, y) => y.weight - x.weight);
    };
    /** Очевидные соседи из тех же переходов: та же серия, франшиза, продолжение, экранизация того же. *∕
    const sequels = (kp) => ((web && web.s.get(+kp)) || []).slice();

    /** [{ type: 'topic' | 'award' | 'flag' | 'feel', kind, name, n }] по убыванию числа фильмов внутри вида.
     * of: 'film' (по умолчанию), 'series' или 'all' — что считать. *∕
    const facets = (of = 'film') => {
      if (!data) return [];
      const copy = () => facetCache.get(of).map((x) => Object.assign({}, x));
      if (facetCache.has(of)) return copy();
      const topic = data.topics.map(() => 0), won = data.awards.map(() => 0), any = data.awards.map(() => 0);
      let bw = 0, silent = 0;
      for (const r of data.by.values()) {
        if (of !== 'all' && data.shows.has(r[0]) !== (of === 'series')) continue;
        for (const i of r[1] || []) topic[i]++;
        const w = r[2] || 0, a = w | (r[3] || 0);
        for (let i = 0; i < data.awards.length; i++) { if (w & (1 << i)) won[i]++; if (a & (1 << i)) any[i]++; }
        if (r[8] & 1) bw++;
        if (r[8] & 2) silent++;
      }
      const out = data.topics.map((t, i) => ({ type: 'topic', kind: data.kinds[t[1]], name: t[0], n: topic[i] }))
        .filter((x) => x.n).sort((a, b) => data.kinds.indexOf(a.kind) - data.kinds.indexOf(b.kind) || b.n - a.n);
      data.awards.forEach((name, i) => out.push({ type: 'award', kind: 'награды', name, n: any[i], won: won[i] }));
      out.push({ type: 'flag', kind: 'особенность', name: 'bw', n: bw }, { type: 'flag', kind: 'особенность', name: 'silent', n: silent });
      if (feel) {
        const n = feel.tags.map(() => 0);
        // «ощущения» есть только у фильмов
        if (of !== 'series') for (const a of feel.by.values()) for (let i = 0; i < a.length; i += 2) n[a[i]]++;
        out.push(...feel.tags.map((name, i) => ({ type: 'feel', kind: 'ощущение', name, n: n[i] })).filter((x) => x.n).sort((a, b) => b.n - a.n));
      }
      facetCache.set(of, out);
      return copy();
    };

    const topicId = (name) => {
      if (!topicIndex) topicIndex = new Map(data.topics.map((t, i) => [t[0], i]));
      const i = topicIndex.get(name);
      return i === undefined ? -1 : i;
    };
    const inRange = (v, range) => !range || (v > 0 && v >= (range[0] || 0) * 1 && v <= (range[1] == null ? Infinity : range[1]));

    /**
     * Условия (все должны выполняться):
     *  all: [темы] — все; any: [темы] — хотя бы одна; none: [темы] — ни одной;
     *  strength: 1–3 — для all и any связь не слабее этой;
     *  award: название или [названия] — любая из них; won: true — только победы;
     *  person: имя сценариста, оператора или композитора; bw, silent: true/false;
     *  box, budget: [от, до] в долларах (фильм без суммы не проходит);
     *  place: название места или страны съёмок (после loadPlaces());
     *  feel: название или [названия] — все из них (после loadFeel()); power: 1–3 — не слабее этой силы.
     *∕
    const match = (kp, q) => {
      const r = data && data.by.get(+kp);
      if (!r) return false;
      const c = q || {}, topics = r[1] || [];
      const has = (name) => topics.includes(topicId(name));
      const hasStrong = c.strength > 1 ? (name) => strength(r[0], name) >= c.strength : has;
      if (c.all && !c.all.every(hasStrong)) return false;
      if (c.any && c.any.length && !c.any.some(hasStrong)) return false;
      if (c.none && c.none.some(has)) return false;
      if (c.award) {
        const have = c.won ? r[2] || 0 : (r[2] || 0) | (r[3] || 0);
        if (![].concat(c.award).some((n) => { const i = data.awards.indexOf(n); return i >= 0 && have & (1 << i); })) return false;
      }
      if (c.person && ![r[5], r[6], r[7]].some((a) => a && a.some((i) => data.people[i] === c.person))) return false;
      if (c.bw !== undefined && !!(r[8] & 1) !== c.bw) return false;
      if (c.silent !== undefined && !!(r[8] & 2) !== c.silent) return false;
      if (c.place && !places(r[0]).some((p) => p.name === c.place || p.country === c.place)) return false;
      if (c.feel && c.feel.length) {
        const have = feelOf(r[0]);
        if (![].concat(c.feel).every((name) => have.some((x) => x.name === name && x.power >= (c.power || 1)))) return false;
      }
      return inRange((r[9] || 0) * 1000, c.box) && inRange((r[10] || 0) * 1000, c.budget);
    };

    /** [[номер КП, номер IMDb числом]] для imdb-layer.js. *∕
    const imdbIds = () => (data ? [...data.by.values()].filter((r) => r[4]).map((r) => [r[0], r[4]]) : []);

    const release = () => {
      data = feel = spots = web = topicIndex = null;
      facetCache.clear();
      for (const k of Object.keys(states)) states[k] = 'idle';
    };

    return {
      load, loadFeel, loadPlaces, loadLinks, of, places, linked, sequels, facets, match, strength, imdbIds, release,
      get state() { return states['plus.json']; },
      get feelState() { return states['feel.json']; },
      get placesState() { return states['places.json']; },
      get linksState() { return states['links.json']; },
      get feelSrc() { return feel ? feel.src : null; },
      get made() { return data ? data.made : null; },
      get src() { return data ? data.src : null; },
      get awards() { return data ? data.awards.slice() : []; },
    };
  };

  const IMDB_CREDIT = 'Information courtesy of IMDb (https://www.imdb.com). Used with permission.';

  const rikiImdbLayer = (opt) => {
    const o = opt || {};
    const URL_ = o.url || 'https://datasets.imdbws.com/title.ratings.tsv.gz';
    const DAY = 864e5, FRESH = 14 * DAY, HOUR = 36e5;
    const now = o.now || (() => Date.now());
    const xhr = o.xhr || (typeof rikiXhr === 'function' ? rikiXhr : GM_xmlhttpRequest);
    const limits = Object.assign({ packed: 40e6, unpacked: 200e6, line: 100, rows: 500000 }, o.limits);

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
      return { get: (k) => run('readonly', (s) => s.get(k)), set: (k, v) => run('readwrite', (s) => s.put(v, k)), del: (k) => run('readwrite', (s) => s.delete(k)) };
    };
    const store = o.store || rikiIdb('riki-imdb');

    // Разбор: выполняется в Worker (функция переносится туда текстом), поэтому ни на что снаружи не ссылается.
    // ids: Uint32Array [кп, imdb, кп, imdb, ...]; ответ: три массива по найденным фильмам.
    const parseRatings = async (buf, ids, lim) => {
      const want = new Map();
      for (let i = 0; i < ids.length; i += 2) {
        const a = want.get(ids[i + 1]);
        if (a) a.push(ids[i]); else want.set(ids[i + 1], [ids[i]]);
      }
      const reader = new Blob([buf]).stream().pipeThrough(new DecompressionStream('gzip')).pipeThrough(new TextDecoderStream()).getReader();
      const kp = [], rate = [], votes = [];
      let tail = '', size = 0, rows = 0, head = false, bad = 0;
      const line = (s) => {
        if (!head) {
          if (s !== 'tconst\taverageRating\tnumVotes') throw new Error('не тот файл');
          head = true;
          return;
        }
        rows++;
        const m = s.length <= lim.line && /^tt(\d{7,9})\t(\d{1,2}(?:\.\d)?)\t(\d{1,9})$/.exec(s);
        if (!m || +m[2] < 1 || +m[2] > 10) { bad++; return; }
        const list = want.get(+m[1]);
        if (list) for (const k of list) { kp.push(k); rate.push(Math.round(+m[2] * 10)); votes.push(+m[3]); }
      };
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > lim.unpacked) { await reader.cancel(); throw new Error('слишком большой'); }
        const parts = (tail + value).split('\n');
        tail = parts.pop();
        if (tail.length > lim.line) throw new Error('слишком длинная строка');
        parts.forEach(line);
      }
      if (tail) line(tail);
      if (rows < lim.rows || bad > rows / 100) throw new Error('файл неполный или испорчен: строк ' + rows + ', негодных ' + bad);
      return { kp: Uint32Array.from(kp), rate: Uint8Array.from(rate), votes: Uint32Array.from(votes) };
    };

    // Worker может быть запрещён правилами страницы: тогда разбор идёт здесь же (кусками, поток не встаёт надолго)
    const inWorker = (buf, ids) => new Promise((ok, fail) => {
      let w, url;
      try {
        url = URL.createObjectURL(new Blob(['const parse = ' + parseRatings.toString()
          + ';\nonmessage = (e) => parse(e.data.buf, e.data.ids, e.data.lim).then((r) => postMessage({ r }), (x) => postMessage({ x: String(x.message || x) }));'],
        { type: 'text/javascript' }));
        w = new Worker(url);
      } catch (e) { if (url) URL.revokeObjectURL(url); ok(null); return; }
      const end = () => { w.terminate(); URL.revokeObjectURL(url); clearTimeout(timer); };
      const timer = setTimeout(() => { end(); fail(new Error('разбор завис')); }, 60000);
      w.onmessage = (e) => { end(); if (e.data.r) ok(e.data.r); else fail(new Error(e.data.x)); };
      w.onerror = (e) => { e.preventDefault(); end(); ok(null); };
      w.postMessage({ buf, ids, lim: limits });
    });
    const parse = async (buf, ids) => (typeof Worker === 'function' && await inWorker(buf, ids)) || parseRatings(buf, ids, limits);

    const download = () => new Promise((ok, fail) => {
      let req = null;
      const bad = (why) => fail(new Error('IMDb: ' + why));
      req = xhr({
        method: 'GET', url: URL_, responseType: 'arraybuffer', anonymous: true, timeout: 180000,
        onload: (r) => {
          const n = r.response ? r.response.byteLength : 0;
          if (r.status !== 200) bad('ответ ' + r.status); else if (!n || n > limits.packed) bad('размер ' + n); else ok(r.response);
        },
        onprogress: (r) => { if (r.loaded > limits.packed && req) { req.abort(); bad('слишком большой'); } },
        onerror: () => bad('сеть'), ontimeout: () => bad('время вышло'), onabort: () => bad('прервано'),
      });
    });

    let by = null, pending = null, state = 'idle', checked = 0, full = false;

    const use = (rec) => {
      const m = new Map();
      for (let i = 0; i < rec.kp.length; i++) m.set(rec.kp[i], [rec.rate[i], rec.votes[i]]);
      by = m;
      checked = rec.at;
    };
    const valid = (rec) => rec && rec.kp instanceof Uint32Array && rec.rate instanceof Uint8Array && rec.votes instanceof Uint32Array
      && rec.kp.length === rec.rate.length && rec.kp.length === rec.votes.length && Number.isFinite(rec.at);

    // отпечаток списка номеров: в базу добавились фильмы или сериалы — оценки качаются заново, не дожидаясь двух недель
    const mark = (list) => list.length + ':' + list.reduce((h, [k, t]) => (h + Math.imul(k ^ Math.imul(t, 31), 2654435761)) >>> 0, 0);

    const run = async () => {
      let rec;
      try { rec = await store.get('ratings'); } catch (e) { rec = undefined; }
      let list = null;
      if (valid(rec)) {
        use(rec);
        if (now() - rec.at < FRESH) {
          // номера взять неоткуда — годятся те оценки, что есть
          list = await Promise.resolve(o.ids()).catch(() => null);
          if (!list || !list.length || mark(list) === rec.ids) return true;
        }
      }
      // неудачная попытка не повторяется чаще раза в час; без рабочего кэша не качаем вовсе
      let tried;
      try { tried = await store.get('tried'); await store.set('probe', now()); } catch (e) {
        console.warn('[imdb] кэш не работает, не качаем:', e);
        return !!by;
      }
      if (tried && now() - tried < HOUR) return !!by;
      let fresh;
      try {
        list = list || (await o.ids()) || [];
        if (!list.length) throw new Error('нет номеров IMDb: сначала plus.load()');
        const ids = new Uint32Array(list.length * 2);
        list.forEach(([k, t], i) => { ids[2 * i] = k; ids[2 * i + 1] = t; });
        const res = await parse(await download(), ids);
        if (res.kp.length < list.length / 2) throw new Error('совпадений слишком мало: ' + res.kp.length);
        fresh = { at: now(), ids: mark(list), kp: res.kp, rate: res.rate, votes: res.votes };
      } catch (e) {
        // метка часа — только после ошибки: закрытая посреди загрузки вкладка ею не считается
        try { await store.set('tried', now()); } catch (x) { /* кэш переполнен *∕ }
        throw e;
      }
      use(fresh);
      // не записалось или не читается обратно — вызывающий узнает по full и не будет включать настройку и качать сам
      full = false;
      try {
        await store.set('ratings', fresh);
        if (!valid(await store.get('ratings'))) throw new Error('записанное не читается');
        await store.del('tried');
      } catch (e) { full = true; console.warn('[imdb] кэш не записан:', e); }
      return true;
    };

    /** true, когда оценки есть (пусть и старые, если обновить не вышло). *∕
    const load = () => {
      if (by && now() - checked < FRESH) return Promise.resolve(true);
      if (pending) return pending;
      state = 'loading';
      pending = run().then((ok) => { state = ok ? 'ready' : 'error'; return ok; },
        (e) => { console.warn('[imdb]', e); state = by ? 'ready' : 'error'; return !!by; }).finally(() => { pending = null; });
      return pending;
    };

    const get = (kp) => {
      const r = by && by.get(+kp);
      return r ? { rate: r[0] / 10, votes: r[1] } : null;
    };

    const clear = async () => {
      if (pending) await pending;
      by = null; checked = 0; state = 'idle';
      try { await store.del('ratings'); await store.del('tried'); } catch (e) { console.warn('[imdb] кэш не очищен:', e); }
    };

    return { load, get, clear, credit: IMDB_CREDIT, get state() { return state; }, get size() { return by ? by.size : 0; }, get full() { return full; }, get updated() { return checked; } };
  };

  // extra: тексты дополнений той же сборки, что films.json; чего нет или что не подошло — просто не берётся
  const rikiIdeasRead = async (lib, plusText, feelText, made, films, linksText, placesText) => {
    const out = { plus: null, feel: null, places: null, links: null, plusMade: '' };
    const texts = { 'plus.json': plusText || '', 'feel.json': feelText || '', 'links.json': linksText || '', 'places.json': placesText || '' };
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
const kpFind = (() => {
  const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9 };
  const plain = (s) => String(s || '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/&/g, ' and ')
    .trim().replace(/^(?:(?:the|an?|le|la|les|un|une|der|die|das|el|los|las|il|lo) |l['’])/, '')
    .split(/[^\p{L}\p{N}]+/u).map((w) => ROMAN[w] || w).join('');
  const parts = (s) => String(s || '').split(' / ').map((x) => plain(x.replace(/\s*\((?:19|20)\d\d\)\s*$/, ''))).filter(Boolean);
  // «The Conjuring 2: The Enfield Poltergeist» -> «The Conjuring 2». Номер или «часть» после двоеточия — другой фильм серии: не режем
  function short(orig) {
    const s = String(orig || ''), i = s.indexOf(':');
    if (i < 0 || /\d|\b(?:part|chapter|vol|volume|episode|book|[ivx]{2,})\b|часть|глава/i.test(s.slice(i + 1))) return '';
    const head = plain(s.slice(0, i));
    return head.length >= 4 ? head : '';
  }
  // что набрать в поиске сайта: «русское / оригинал», как у кнопки Кинопоиска; иероглифы и прочее — только русское
  function query(ru, orig) {
    const latin = /^[\x20-\u024f\u2018-\u201d]+$/.test(orig || '');
    if (ru && orig && latin && plain(ru) !== plain(orig)) return `${ru} / ${orig}`;
    return ru || orig || '';
  }
  // rows: что в выдаче (сериалы и 3D вызывающий уже убрал); want: { ru, orig, year }.
  // Ответ: { state: 'yes', row } | { state: 'no' } | { state: 'doubt' }. Совпадение: точный год и (русское или оригинал).
  function pick(rows, want) {
    const ru = parts(want.ru), orig = parts(want.orig), head = short(want.orig);
    const hits = rows.map((row) => {
      const names = new Set((row.names || []).flatMap(parts));
      return { row, ru: ru.some((n) => names.has(n)), orig: orig.some((n) => names.has(n)), head: !!head && names.has(head) };
    }).filter((h) => h.ru || h.orig || h.head);
    const same = hits.filter((h) => h.row.year === want.year);
    // короткое название без русского совпадения — только если кандидат один
    let cand = same.filter((h) => h.ru || h.orig);
    if (!cand.length && same.length === 1) cand = same;
    if (hits.some((h) => !h.row.year)) return { state: 'doubt' };
    if (cand.length > 1) cand = cand.filter((h) => h.ru && (h.orig || h.head));   // решает второе название
    if (cand.length === 1) return { state: 'yes', row: cand[0].row };
    return { state: same.length || hits.some((h) => Math.abs(h.row.year - want.year) <= 1) ? 'doubt' : 'no' };
  }
  // kind — подпись вида на карточке, href — куда она ведёт, meta — строки под названием (годы, сезоны)
  const serial = ({ kind, href, meta }) => /сериал|шоу/i.test(kind || '') || /\/s[1-9]\d*e\d+/.test(href || '')
    || /\d+\s*(сезон|сери[яий]|эпизод)|(сезон|серия|эпизод)\s*\d/i.test(meta || '');
  return { plain, parts, query, pick, serial };
})();
    const EXTRA = extra || { plus: null, feel: null, places: null, links: null, plusMade: '' };
    const links = new Map(EXTRA.links || []);
    // как сильно тема вида говорит о сходстве; ниже 0.5 причиной не бывает
    const KIND_WEIGHT = { 'тема': 1, 'поджанр': 1, 'место': 0.4, 'время': 0.2, 'по мотивам': 0.2, 'настроение': 0.3, 'особенность': 0.2 };
    // новые темы: общие слова и пустые ярлыки причиной не бывают
    const WEAK = ['сильная героиня', 'вдовы и вдовцы', 'погони', 'путешествие по дороге', 'секс и эротика', 'преследование', 'пляжи', 'пригороды и соседи',
      'загородный дом и особняк', 'ночная жизнь и большой город', 'спасение мира', 'наследство', 'письма и дневники', 'в офисе и магазине', 'спорт',
      'вторжение в дом', 'несчастные случаи и аварии', 'личность и двойники', 'армия и солдаты'];
    const POWER = [0, 0.5, 1, 1.2];
    const GRIM = ['инцест', 'секс и эротика', 'насилие в семье', 'стриптиз', 'девственность'];
    let kinds = new Map();   // тема -> вид из plus
    const added = new Set(); // темы, которых не было в основной базе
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
          const w = WEAK.includes(name) ? 0.2 : KIND_WEIGHT[kind] || 0.2;
          i = more.tags.push(name) - 1;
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
      SORTS.splice(1, 0, { id: 'best', title: 'Лучшие', when: () => !!ratings, by: () => (x, y) => weighted(y[0]) - weighted(x[0]) || y[5] - x[5] });

      let tagIds = null;
      SORTS.splice(1, 0, { id: 'main', title: 'Главное', only: 'theme', by: (seed, subjects) => {
        if (!tagIds) tagIds = new Map(more.tags.map((t, i) => [t, i]));
        const ids = subjects.filter((x) => x[0] === 'theme').map((x) => tagIds.get(x[1]));
        const sum = (r) => ids.reduce((n, i) => n + power(r[0], i), 0);
        return (x, y) => sum(y) - sum(x) || y[5] - x[5] || y[1] - x[1];
      } });

      // стена по видам тем: на виду самое крупное, остальное кнопкой и поиском
      const AWARD = /^(«|Каннский|Венецианский|Берлинале|BAFTA|Сандэнс)/;
      // темы основной базы, которых нет в дополнениях: вид по группам стены
      const places = new Set((GROUPS.find((g) => g[0] === 'Места') || [0, []])[1]);
      const kindOf = (t) => (AWARD.test(t) ? 'награды' : kinds.get(t) || (places.has(t) ? 'место' : /^(1\d{3}|X)/.test(t) ? 'время' : /^по |^реальные/.test(t) ? 'по мотивам' : 'тема'));
      const SECTIONS = [['тема', 'Темы', 24, 'Все темы'], ['поджанр', 'Поджанры', 12, 'Все поджанры'], ['настроение', 'Настроение', 8, 'Всё настроение'],
        ['место', 'Где происходит', 8, 'Все места'], ['время', 'Когда происходит', 8, 'Все времена'], ['по мотивам', 'По мотивам', 8, 'Всё «по мотивам»'],
        ['особенность', 'Особенности', 8, 'Все особенности'], ['награды', 'Награды', 8, 'Все награды']];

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
      // «Похожие»: темы основной базы и из дополнений только подтверждённые (сила 2+)
      base: (kp, tags) => { const o = orig.get(kp), m = o && strong.get(kp); return o ? [...new Set([...o, ...tags.filter((i) => m.get(i) > 1)])] : tags; },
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

  const rikiWheel = (now = () => performance.now()) => {
    const STEP = 100, K = .0018;       // не больше STEP пикселей прокрутки за событие; щелчок мыши ≈ 1,2 раза
    const BURST = .5, RATE = 1.8;      // темп в натуральных логарифмах: инерция трекпада не уносит карту к пределу
    let left = BURST, last = -1e9;
    return (e, height) => {
      const unit = e.deltaMode === 1 ? 24 : e.deltaMode === 2 ? height : 1;
      const d = e.deltaY * unit;
      // щипок на трекпаде приходит колесом с ctrlKey: пальцы врозь — deltaY < 0 в любой системе
      if (e.ctrlKey) return Math.exp(-Math.max(-30, Math.min(30, d)) * .01);
      const t = now();
      left = Math.min(BURST, left + Math.max(0, t - last) / 1000 * RATE);
      last = t;
      const want = Math.max(-STEP, Math.min(STEP, d)) * -K;
      const step = Math.max(-left, Math.min(left, want));
      left -= Math.abs(step);
      return Math.exp(step);
    };
  };

const kpFind = (() => {
  const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9 };
  const plain = (s) => String(s || '').normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/&/g, ' and ')
    .trim().replace(/^(?:(?:the|an?|le|la|les|un|une|der|die|das|el|los|las|il|lo) |l['’])/, '')
    .split(/[^\p{L}\p{N}]+/u).map((w) => ROMAN[w] || w).join('');
  const parts = (s) => String(s || '').split(' / ').map((x) => plain(x.replace(/\s*\((?:19|20)\d\d\)\s*$/, ''))).filter(Boolean);
  // «The Conjuring 2: The Enfield Poltergeist» -> «The Conjuring 2». Номер или «часть» после двоеточия — другой фильм серии: не режем
  function short(orig) {
    const s = String(orig || ''), i = s.indexOf(':');
    if (i < 0 || /\d|\b(?:part|chapter|vol|volume|episode|book|[ivx]{2,})\b|часть|глава/i.test(s.slice(i + 1))) return '';
    const head = plain(s.slice(0, i));
    return head.length >= 4 ? head : '';
  }
  // что набрать в поиске сайта: «русское / оригинал», как у кнопки Кинопоиска; иероглифы и прочее — только русское
  function query(ru, orig) {
    const latin = /^[\x20-\u024f\u2018-\u201d]+$/.test(orig || '');
    if (ru && orig && latin && plain(ru) !== plain(orig)) return `${ru} / ${orig}`;
    return ru || orig || '';
  }
  // rows: что в выдаче (сериалы и 3D вызывающий уже убрал); want: { ru, orig, year }.
  // Ответ: { state: 'yes', row } | { state: 'no' } | { state: 'doubt' }. Совпадение: точный год и (русское или оригинал).
  function pick(rows, want) {
    const ru = parts(want.ru), orig = parts(want.orig), head = short(want.orig);
    const hits = rows.map((row) => {
      const names = new Set((row.names || []).flatMap(parts));
      return { row, ru: ru.some((n) => names.has(n)), orig: orig.some((n) => names.has(n)), head: !!head && names.has(head) };
    }).filter((h) => h.ru || h.orig || h.head);
    const same = hits.filter((h) => h.row.year === want.year);
    // короткое название без русского совпадения — только если кандидат один
    let cand = same.filter((h) => h.ru || h.orig);
    if (!cand.length && same.length === 1) cand = same;
    if (hits.some((h) => !h.row.year)) return { state: 'doubt' };
    if (cand.length > 1) cand = cand.filter((h) => h.ru && (h.orig || h.head));   // решает второе название
    if (cand.length === 1) return { state: 'yes', row: cand[0].row };
    return { state: same.length || hits.some((h) => Math.abs(h.row.year - want.year) <= 1) ? 'doubt' : 'no' };
  }
  // kind — подпись вида на карточке, href — куда она ведёт, meta — строки под названием (годы, сезоны)
  const serial = ({ kind, href, meta }) => /сериал|шоу/i.test(kind || '') || /\/s[1-9]\d*e\d+/.test(href || '')
    || /\d+\s*(сезон|сери[яий]|эпизод)|(сезон|серия|эпизод)\s*\d/i.test(meta || '');
  return { plain, parts, query, pick, serial };
})();

const extras = (() => {
  const WAIT = 12000, RATE_WAIT = 6000;
  const idb = (name) => {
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
    return { get: (k) => run('readonly', (s) => s.get(k)), set: (k, v) => run('readwrite', (s) => s.put(v, k)), del: (k) => run('readwrite', (s) => s.delete(k)) };
  };
  // те же базы IndexedDB, что читалки открыли бы сами: нам нужны их сырые записи
  const files = idb('riki-filmdb-plus'), marks = idb('riki-imdb');
  const read = async (store, k) => { try { return await store.get(k); } catch (e) { return undefined; } };
  const within = (ms, p) => Promise.race([p, new Promise((ok) => setTimeout(() => ok(false), ms))]);
  const gm = () => R.gm('sm.');
  const plusLib = () => rikiFilmPlus({ store: files });
  const madeOf = (made) => String(made).split('|')[0];
  const cached = async (file, made) => { const r = await read(files, file); return r && (!made || r.made === made) && typeof r.data === 'string' ? r.data : null; };
  let lastMade = '';
  return {
    // made: метка основной базы; more — можно качать
    async texts(made, more) {
      const day = (lastMade = madeOf(made));
      if (more) {
        const plus = plusLib();
        try {
          await within(WAIT, Promise.all([
            (async () => { if (await plus.load(day)) await plus.loadFeel(day); })(),
            plus.loadPlaces(day),
            plus.loadLinks(day),
          ]));
        } catch (e) { console.info('[Kinopub: база] дополнения:', e.message || e); }
        plus.release();
      }
      const p = await cached('plus.json', day), f = p ? await cached('feel.json', day) : null;
      const places = await cached('places.json', day), links = await cached('links.json', day);
      if (p || places || links) { try { await files.set('stamp', 'p' + day + (f ? 'f' : '') + (places ? 's' : '') + (links ? 'l' : '')); } catch (e) { /* без метки *∕ } }
      return { plus: p, feel: f, places, links, made: day };
    },
    // метка готовых ответов: какие дополнения взяты и участвуют ли оценки (они меняют порядок и отсечку)
    async stamp() { return ((await read(files, 'stamp')) || '') + (this.rated ? 'r' : ''); },
    // уже скачанные оценки, без сети: «Похожим» на странице фильма
    async cached() {
      if (!this.rated) return null;
      const r = await read(marks, 'ratings');
      return r && r.kp ? { kp: r.kp, rate: r.rate, votes: r.votes } : null;
    },

    // ---------- оценки IMDb ----------
    get rated() { return !!gm().GM_getValue('imdb'); },
    // запись оценок {kp, rate, votes} или null. Без включённой настройки даже не смотрит
    async ratings() {
      if (!this.rated) return null;
      // не хватило места на обновление: сами больше не качаем, только по щелчку
      if (!gm().GM_getValue('imdbFull')) {
        const l = layer();
        await within(RATE_WAIT, l.load().then(() => { if (l.full) gm().GM_setValue('imdbFull', true); }));
      }
      return this.cached();
    },
    // человек нажал «Повторить»: прошлые неудачи не держат загрузку час
    async retry() {
      for (const [store, key] of ['plus.json', 'feel.json', 'places.json', 'links.json'].map((name) => [files, name])) {
        const rec = await read(store, key);
        if (rec && rec.tried) { try { await store.set(key, Object.assign({}, rec, { tried: 0 })); } catch (e) { /* без кэша метки и нет *∕ } }
      }
      try { await marks.del('tried'); } catch (e) { /* без кэша слой не качает вовсе *∕ }
    },
    // по щелчку человека: скачать (или взять из кэша). true, когда оценки записаны и читаются; 'full' — не хватило места
    async enable(made) {
      if (made) lastMade = madeOf(made);
      await this.retry();
      gm().GM_setValue('imdbFull', false);
      const l = layer();
      const ok = await l.load();
      if (l.full) return 'full';
      const rec = ok ? await read(marks, 'ratings') : null;
      if (!rec || !rec.kp) return false;
      gm().GM_setValue('imdb', true);
      return true;
    },
    async disable() {
      gm().GM_setValue('imdb', false);
      await layer().clear();
    },
  };
  function layer() {
    return rikiImdbLayer({
      store: marks,
      ids: async () => {
        const plus = plusLib();
        if (!(await plus.load(lastMade))) return [];
        const list = plus.imdbIds();
        plus.release();
        return list;
      },
    });
  }
})();

const D = document;
const FILM_PAGE = /^\/item\/view\/(\d+)/;
const CSS = `
/* карточка фильма из базы (site-cards.js): сама она — родная .kp-poster; здесь только то, чего у сайта нет *∕
.kpr-sim-item { display: flex; flex-direction: column; min-width: 0; }
.kpr-sim-card { position: relative; }
.kpr-sim-card .kp-poster-img img { position: relative; }
.kpr-sim-noimg { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 8px; text-align: center; font-weight: var(--rk-fw-bold); color: var(--kp-text-2); overflow-wrap: anywhere; }
.kpr-sim-miss { position: absolute; left: 4px; right: 4px; bottom: 4px; z-index: 3; padding: 3px 6px; border-radius: var(--rk-r-xs); background: rgba(8, 8, 10, .85); color: var(--rk-on-over); font-size: var(--rk-fs-xs); font-weight: var(--rk-fw-bold); line-height: 1.3; text-align: center; }
/* оценка запасной карточки не ложится на «нет на Kinopub» *∕
.kp-poster-img:has(> .kpr-sim-miss) > .kp-rating { bottom: 30px !important; }
/* durations.js дописал свою длительность — наша уходит *∕
.kp-poster .kp-flags:has(> .rikilucy7-flag) > .kpr-card-len { display: none !important; }
.kpr-sim-chip--wrap { white-space: normal !important; border-radius: var(--rk-r-sm) !important; }
.kpr-sim-chips { display: flex; flex-wrap: wrap; gap: var(--rk-s-4); padding: 6px 4px 0; }
.kpr-sim-chip { max-width: 100%; overflow: hidden; padding: 2px 8px; border-radius: var(--rk-r-full); background: var(--kp-surface-2); color: var(--kp-text-2); font-size: var(--rk-fs-xs); font-weight: var(--rk-fw-medium); line-height: 1.4; white-space: nowrap; text-overflow: ellipsis; }
a.kpr-sim-chip { text-decoration: none; }
a.kpr-sim-chip:hover, a.kpr-sim-chip:focus-visible { color: var(--kp-text); border-color: var(--kp-text-2); }

/* в сетках «Базы фильмов»: белые карточки ряда одной высоты, плашки под ними с одной линии *∕
.kpr-base-grid > .kpr-base-card { display: grid; grid-row: span 2; grid-template-rows: subgrid; grid-template-columns: minmax(0, 1fr); row-gap: 0; }
.kpr-card-under { display: flex; flex-direction: column; align-items: flex-start; gap: var(--rk-s-4); min-width: 0; }
.kpr-card-under > * { min-width: 0; max-width: 100%; }
.kpr-card-under:not(:empty) { padding-top: 6px; }
.kpr-card-under .kpr-sim-chips { gap: var(--rk-s-4); padding: 0 2px; }
.kpr-card-under .kpr-sim-chip { font-size: var(--rk-fs-xs); }
/* ряд «Похожих» на странице фильма; сама карточка — card.css *∕
/* своих «Похожих» у сайта нет: раздел встаёт прямо под колонку кнопок *∕
.kpr-sim-own { margin-top: var(--kp-space-6); }
.kp-strip-track.kpr-sim-host, .kp-grid.kpr-sim-host { align-items: flex-start; }
.kp-strip-track > .kpr-sim-item { flex: 0 0 auto; width: var(--kpr-w, 170px); scroll-snap-align: start; }
.kpr-sim-sep { display: flex; align-items: center; justify-content: center; color: var(--kp-text-2); font-size: var(--rk-fs-xs); font-weight: var(--rk-fw-medium); white-space: nowrap; }
.kp-strip-track > .kpr-sim-sep { flex: 0 0 auto; align-self: stretch; flex-direction: column; gap: var(--rk-s-8); width: 24px; }
.kp-strip-track > .kpr-sim-sep::before, .kp-strip-track > .kpr-sim-sep::after { content: ""; flex: 1 1 0; border-left: 1px solid var(--kp-line); }
.kp-strip-track > .kpr-sim-sep span { writing-mode: vertical-rl; transform: rotate(180deg); }
.kp-grid > .kpr-sim-sep { grid-column: 1 / -1; gap: var(--rk-s-12); }
.kp-grid > .kpr-sim-sep::before, .kp-grid > .kpr-sim-sep::after { content: ""; flex: 1 1 0; border-top: 1px solid var(--kp-line); }
.kpr-sim-tools { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--rk-s-8); }
.kp-strip-track > .kpr-sim-tools { flex: 0 0 auto; align-self: center; flex-direction: column; align-items: stretch; scroll-snap-align: start; }
.kpr-sim-but { padding: 6px 14px; white-space: nowrap; }
.kp-strip-track > .kpr-sim-more { flex: 0 0 auto; align-self: center; padding: 0 12px; scroll-snap-align: start; }
.kp-grid > .kpr-sim-more { grid-column: 1 / -1; justify-self: center; }
.kpr-base { color: var(--kp-text); }
.kpr-base .kp-page-head { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--rk-s-12); }
.kpr-base-home { color: inherit; text-decoration: none; }
.kpr-base-name { display: flex; align-items: center; gap: var(--rk-s-8); }
.kpr-base-kinds { flex: none; margin: 0; }
.kpr-base-kinds[hidden] { display: none; }
.kpr-base-kinds .nav-link { cursor: pointer; }
.kpr-base-spots { margin: 0; padding: 0 4px; color: var(--kp-text-2); font-size: var(--rk-fs-xs); line-height: 1.4; overflow-wrap: anywhere; }
.kpr-base-beta { padding: 2px 8px; border-radius: var(--kp-radius-xs); background: var(--kpr-on-bg); color: var(--kpr-on-fg); font-size: var(--rk-fs-xs); font-weight: var(--rk-fw-medium); cursor: help; }
.kpr-base h1:focus, .kpr-base h2:focus { outline: none; }
.kpr-base h2.kp-section-title, .kpr-base-title { scroll-margin-top: 72px; }
.kpr-base-search { position: relative; flex: 0 1 26rem; }
.kpr-base-hints { position: absolute; z-index: 30; top: calc(100% + 4px); left: 0; right: 0; max-height: 70vh; overflow-y: auto; padding: 8px; }
.kpr-base-hints[hidden] { display: none; }
.kpr-base-hints a { display: block; padding: 6px 8px; border-radius: var(--rk-r-xs); color: var(--kp-text); text-decoration: none; }
.kpr-base-hints a:hover, .kpr-base-hints a:focus-visible { background: var(--kp-surface-2); }
.kpr-base-hints p { margin: 0; padding: 6px 8px; color: var(--kp-text-2); }
.kpr-base-label { display: block; padding: 6px 8px 2px; color: var(--kp-text-2); font-size: var(--rk-fs-xs); font-weight: var(--rk-fw-bold); text-transform: uppercase; }
.kpr-base-body { min-height: 60vh; }
.kpr-base-body[aria-busy="true"] { cursor: progress; }
.kpr-base-note { padding: 48px 0; text-align: center; color: var(--kp-text-2); }
.kpr-base-foot { margin: 32px 0 16px; color: var(--kp-text-2); font-size: var(--rk-fs-sm); }

.kpr-base-wall { display: grid; grid-template-columns: 13rem minmax(0, 1fr); gap: var(--rk-s-24); align-items: start; }
.kpr-base-nav { position: sticky; top: 72px; display: flex; flex-direction: column; gap: var(--rk-s-2); max-height: calc(100vh - 88px); overflow-y: auto; }
.kpr-base-jump { padding: 6px 0; border: 0; background: none; color: var(--kp-text-2); text-align: left; cursor: pointer; }
.kpr-base-jump:is(:hover, :focus-visible) { color: var(--kp-text); }
.kpr-base-all { color: var(--kp-accent); font-weight: var(--rk-fw-medium); text-decoration: none; }
.kpr-base-all:is(:hover, :focus-visible) { color: var(--kp-accent-hover); }
.kpr-base-own { margin: 0 0 20px; color: var(--kp-text-2); font-size: var(--rk-fs-sm); }
.kpr-base-group { margin-bottom: 32px; }
.kpr-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(10.5rem, 1fr)); grid-auto-rows: 7.5rem; grid-auto-flow: dense; gap: var(--rk-s-8); }
.kpr-tile { position: relative; overflow: hidden; border-radius: var(--rk-r-sm); background: var(--kp-surface-2); color: var(--rk-on-over); transition: box-shadow var(--rk-t-fast) var(--rk-ease); }
.kpr-tile--big { grid-column: span 2; grid-row: span 2; }
.kpr-tile-pics { position: absolute; inset: 0; display: flex; }
.kpr-tile-pics img { flex: 1 1 0; min-width: 0; height: 100%; object-fit: cover; color: transparent; }
.kpr-tile-text { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: flex-end; padding: 12px; background: linear-gradient(rgba(9, 8, 7, .25), rgba(9, 8, 7, .5) 45%, rgba(9, 8, 7, .92)); }
.kpr-tile:hover, .kpr-tile:focus-visible { color: var(--rk-on-over); box-shadow: 0 0 0 2px rgba(var(--kp-accent-rgb), .8); }
.kpr-tile-name { font-weight: var(--rk-fw-medium); line-height: 1.2; overflow-wrap: break-word; hyphens: auto; }
.kpr-tile--big .kpr-tile-name { font-size: var(--rk-fs-2xl); font-weight: var(--rk-fw-head); }
.kpr-tile-name::first-letter { text-transform: uppercase; }
.kpr-tile[hidden] { display: none; }
.kpr-tile-n { color: var(--kpr-gold); font-size: var(--rk-fs-sm); font-variant-numeric: tabular-nums; }
.kpr-base-series { display: flex; flex-wrap: wrap; gap: var(--rk-s-6); margin-top: 12px; }
.kpr-base-series:empty { display: none; }
.kpr-base-series + *, .kpr-base-group > div > .btn { margin-top: 12px; }

.kpr-base-back { color: var(--kp-text-2); text-decoration: none; }
.kpr-base-title { display: flex; flex-wrap: wrap; gap: var(--rk-s-8) var(--rk-s-16); margin: 4px 0 12px; font-size: var(--rk-fs-2xl); font-weight: var(--rk-fw-bold); }
.kpr-base-subject { display: inline-flex; align-items: center; gap: var(--rk-s-6); }
.kpr-base-x { color: var(--kp-text-2); text-decoration: none; }
.kpr-base-near { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rk-s-8); margin-bottom: 16px; }
.kpr-base-near .kpr-base-label { padding: 0; }
.kpr-base-pair { display: inline-flex; overflow: hidden; border-radius: var(--rk-r-full); background: var(--kp-surface-2); font-size: var(--rk-fs-sm); }
.kpr-base-pair a { padding: 5px 10px; color: var(--kp-text); text-decoration: none; }
.kpr-base-pair a:hover, .kpr-base-pair a:focus-visible { background: var(--kp-surface); }
.kpr-base-pair .kpr-base-plus { border-left: 1px solid var(--kp-line); font-weight: var(--rk-fw-bold); }
.kpr-base-filters { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rk-s-8); margin-bottom: 8px; }
.kpr-base .kpr-base-select { width: auto; max-width: 100%; }
.kpr-base .kpr-base-year { width: 6rem; }
.kpr-base-multi { position: relative; }
.kpr-base-multi summary { list-style: none; cursor: pointer; }
.kpr-base-drop { position: absolute; z-index: 20; top: calc(100% + 4px); left: 0; display: flex; flex-wrap: wrap; gap: var(--rk-s-6); width: min(30rem, calc(100vw - 32px)); padding: 12px; }
.kpr-base-sorts { display: flex; flex-wrap: wrap; gap: var(--rk-s-4); margin-left: auto; }
.kpr-base-chosen { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rk-s-8); margin-bottom: 16px; min-height: 2rem; }
.kpr-base-found { margin-left: auto; color: var(--kp-text-2); font-weight: var(--rk-fw-medium); }
.kpr-base-dropped { margin: 0 0 .5rem; color: var(--kp-text-2); }
.kpr-base-tail { display: flex; justify-content: center; margin-top: 16px; }

.kpr-cut { position: relative; margin-left: auto; max-width: 100%; }
.kpr-cut-button { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-weight: var(--rk-fw-medium); }
.kpr-cut-panel { position: absolute; z-index: 40; top: calc(100% + 6px); right: 0; display: flex; flex-direction: column; gap: var(--rk-s-8); width: min(26rem, calc(100vw - 32px)); max-height: calc(100vh - 150px); overflow-y: auto; padding: 14px; border-radius: var(--rk-r-md); }
.kpr-cut-panel[hidden] { display: none; }
.kpr-cut-panel > * { flex: 0 0 auto; }
.kpr-cut-panel .kpr-base-label { padding: 0; }
.kpr-cut-power { display: flex; align-items: center; gap: var(--rk-s-8); margin: 0; padding: 0; }
.kpr-cut-power input { margin: 0 !important; float: none !important; }
.kpr-cut-line, .kpr-cut-picked, .kpr-cut-countries { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rk-s-6); }
.kpr-cut-picked:empty { display: none; }
.kpr-cut-countries { max-height: 11rem; overflow-y: auto; }
.kpr-cut-years, .kpr-cut-hint { color: var(--kp-text-2); }
.kpr-cut-slider { position: relative; height: 24px; }
.kpr-cut-slider::before { content: ''; position: absolute; top: 10px; left: 0; right: 0; height: 4px; border-radius: var(--rk-r-full); background: var(--kp-line); }
.kpr-cut-range { position: absolute; inset: 0; width: 100%; margin: 0; background: none; pointer-events: none; -webkit-appearance: none; appearance: none; }
.kpr-cut-range::-webkit-slider-thumb { width: 20px; height: 20px; border: 2px solid var(--kp-surface); border-radius: 50%; background: var(--kp-text); cursor: pointer; pointer-events: auto; -webkit-appearance: none; appearance: none; }
.kpr-cut-range::-moz-range-thumb { width: 18px; height: 18px; border: 2px solid var(--kp-surface); border-radius: 50%; background: var(--kp-text); cursor: pointer; pointer-events: auto; }
.kpr-cut-range:focus-visible::-webkit-slider-thumb { outline: 2px solid var(--kp-text-2); outline-offset: 2px; }
.kpr-cut-panel .kpr-cut-mins { width: 6rem; }
.kpr-cut-foot { justify-content: space-between; }
.kpr-cut-scope { margin: 0; color: var(--kp-text-2); font-size: var(--rk-fs-xs); line-height: 1.35; }
.kpr-cut-button small { margin-left: 6px; font-size: var(--rk-fs-xs); font-weight: var(--rk-fw-normal); opacity: .7; }
.kpr-cut-result { font-weight: var(--rk-fw-bold); }
.kpr-base-cutmark { margin-left: 8px; color: var(--kp-text-2); font-size: var(--rk-fs-xs); }

@media (max-width: 992px) {
  .kpr-base-wall { display: block; }
  .kpr-base-nav { position: static; flex-direction: row; max-height: none; margin-bottom: 16px; overflow-x: auto; }
  .kpr-base-all { flex: 0 0 auto; margin: 0 8px 0 0; }
  .kpr-base-jump { white-space: nowrap; }
}
@media (max-width: 576px) {
  .kpr-base-search { flex-basis: 100%; }
  .kpr-base-near { flex-wrap: nowrap; overflow-x: auto; padding-bottom: 4px; }
  .kpr-base-near > * { flex: 0 0 auto; white-space: nowrap; }
  .kpr-base-filters { position: relative; }
  .kpr-base-multi { position: static; }
  .kpr-base-drop { top: auto; right: 0; width: auto; }
  .kpr-tiles { grid-template-columns: repeat(2, minmax(0, 1fr)); grid-auto-rows: 6.5rem; }
  .kpr-base-sorts, .kpr-base-found { margin-left: 0; }
  .kpr-cut { position: static; margin-left: 0; }
  /* телефон: лист снизу, целиком на экране *∕
  .kpr-cut-panel { position: fixed; z-index: 1050; top: auto; right: 8px; bottom: 8px; left: 8px; width: auto; max-height: calc(100dvh - 80px); }
}
.kpr-base--map .kpr-base-foot { display: none; }
.kpr-base--map .kpr-base-body { min-height: 0; }
.kpr-base.kpr-base--map .kp-page-head { margin: 0 0 8px; padding: 0 0 8px; }
.kpr-base.kpr-base--map h1 { margin: 0; font-size: var(--rk-fs-2xl); }
.kpr-map { position: relative; overflow: hidden; height: 70vh; border-radius: var(--rk-r-md); background: var(--kp-bg); color: var(--kp-text); user-select: none; -webkit-user-select: none; }
.kpr-map-stage { position: absolute; inset: 0; overflow: hidden; cursor: grab; touch-action: none; outline: none; }
.kpr-map-stage.over { cursor: pointer; }
.kpr-map-stage.drag { cursor: grabbing; }
.kpr-map-points, .kpr-map-labels, .kpr-map-posters { position: absolute; top: 0; left: 0; width: 100%; height: 100%; }
.kpr-map-labels, .kpr-map-posters { pointer-events: none; }
.kpr-map-poster { position: absolute; top: 0; left: 0; object-fit: cover; border-radius: var(--rk-r-xs); box-shadow: var(--rk-shadow-2); color: transparent; opacity: 0; transition: opacity var(--rk-t-base); }
.kpr-map-poster.in { opacity: 1; }
.kpr-map-hit { position: absolute; top: 0; left: 0; z-index: 2; border-radius: var(--rk-r-xs); -webkit-user-drag: none; }
.kpr-map-hit[hidden], .kpr-map-tip[hidden] { display: none; }
.kpr-map-tip { position: absolute; z-index: 4; display: flex; gap: var(--rk-s-8); width: 17rem; max-width: calc(100% - 12px); padding: 8px; text-decoration: none; }
.kpr-map-tip:hover { color: var(--kp-text); }
.kpr-map-tip img { flex: 0 0 auto; width: 4.5rem; height: 6.75rem; object-fit: cover; border-radius: var(--rk-r-xs); color: transparent; }
.kpr-map-tip-text { display: flex; flex-direction: column; gap: var(--rk-s-2); min-width: 0; }
.kpr-map-tip-name { font-weight: var(--rk-fw-bold); line-height: 1.2; overflow-wrap: anywhere; }
.kpr-map-tip-sub { color: var(--kp-text-2); font-size: var(--rk-fs-xs); }
.kpr-map-tip-chips { display: flex; flex-wrap: wrap; gap: var(--rk-s-4); margin-top: 4px; }
.kpr-map-top { position: absolute; z-index: 3; top: 10px; left: 10px; right: 10px; display: flex; flex-wrap: wrap; align-items: center; gap: var(--rk-s-6); pointer-events: none; }
.kpr-map-top > * > * { pointer-events: auto; max-width: 100%; }
.kpr-map-top .kpr-base-filters, .kpr-map-top .kpr-base-chosen { margin: 0; min-height: 0; }
.kpr-map-top .kpr-base .kpr-base-select, .kpr-map-top .kpr-base-select { max-width: 11rem; }
.kpr-map-top .kpr-base-sorts { display: none; }
.kpr-map-top .kpr-base-found { margin-left: 0; padding: 4px 10px; border-radius: var(--rk-r-full); background: var(--kp-surface); font-size: var(--rk-fs-sm); }
.kpr-map-top .kpr-base-select { width: auto; font-size: var(--rk-fs-sm); }
.kpr-map-foot { position: absolute; z-index: 3; left: 10px; right: 10px; bottom: 10px; display: grid; grid-template: "legend legend" auto "years tools" auto / minmax(0, 1fr) auto; align-items: end; gap: var(--rk-s-6) var(--rk-s-8); pointer-events: none; }
.kpr-map-tools { grid-area: tools; display: flex; flex-wrap: wrap; justify-content: flex-end; align-items: flex-end; gap: var(--rk-s-6); }
.kpr-map-tools > *, .kpr-map-years { pointer-events: auto; }
.kpr-map-years { grid-area: years; justify-self: start; width: 100%; max-width: 40rem; padding: 4px 10px 2px; border-radius: var(--rk-r-sm); background: var(--kp-surface); color: var(--kp-text); }
.kpr-map-years[hidden] { display: none; }
.kpr-map-span { display: block; font-size: var(--rk-fs-xs); font-weight: var(--rk-fw-bold); line-height: 1.3; }
.kpr-map-track { position: relative; height: 44px; }
.kpr-map-bars { position: absolute; left: 0; top: 0; width: 100%; height: 30px; color: var(--kp-text); }
.kpr-map-track input { position: absolute; left: 0; bottom: 0; width: 100%; height: 14px; margin: 0; padding: 0; background: transparent; pointer-events: none; -webkit-appearance: none; appearance: none; }
.kpr-map-track input::-webkit-slider-runnable-track { height: 2px; background: var(--kp-line); }
.kpr-map-track input::-moz-range-track { height: 2px; background: var(--kp-line); }
.kpr-map-track input::-webkit-slider-thumb { -webkit-appearance: none; width: 14px; height: 14px; margin-top: -6px; border: 2px solid var(--kp-surface); border-radius: 50%; background: var(--kp-text); box-shadow: var(--rk-shadow-1); pointer-events: auto; cursor: ew-resize; }
.kpr-map-track input::-moz-range-thumb { width: 10px; height: 10px; border: 2px solid var(--kp-surface); border-radius: 50%; background: var(--kp-text); pointer-events: auto; cursor: ew-resize; }
.kpr-map-track input:focus-visible::-webkit-slider-thumb { outline: 2px solid var(--kp-text-2); outline-offset: 2px; }
.kpr-map-panel { flex-basis: 100%; }
.kpr-map-top .kpr-map-panel[hidden] { display: none; }
.kpr-map-poster.seen { outline: 2px solid #fff; outline-offset: 1px; }
.kpr-map--light .kpr-map-poster.seen { outline-color: #111118; }
.kpr-map-btn { padding: 0 12px; }   /* бывает и со словом *∕
.kpr-map-legend { grid-area: legend; justify-self: start; display: flex; flex-wrap: wrap; gap: var(--rk-s-2) var(--rk-s-12); max-width: 100%; padding: 5px 10px; border-radius: var(--rk-r-sm); background: color-mix(in srgb, var(--kp-bg) 80%, transparent); font-size: var(--rk-fs-xs); pointer-events: none; }
.kpr-map-legend:not(.open) { display: none; }
.kpr-map-legend span { display: inline-flex; align-items: center; gap: var(--rk-s-4); }
.kpr-map-legend i { width: 8px; height: 8px; border-radius: 50%; }
.kpr-map-note { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; text-align: center; padding: 16px; pointer-events: none; }
.kpr-map-note:empty { display: none; }
@media (max-width: 576px) {
  .kpr-map { border-radius: var(--rk-r-sm); }
  .kpr-map-top .kpr-base-filters { gap: var(--rk-s-4); }
  .kpr-map-top .kpr-base .kpr-base-select, .kpr-map-top .kpr-base-select { max-width: 8.5rem; padding-top: 3px; padding-bottom: 3px; font-size: var(--rk-fs-xs); }
  .kpr-map-top .kpr-pill { padding: 3px 9px; font-size: var(--rk-fs-xs); }
  .kpr-map-tip { left: 6px !important; right: 6px; top: auto !important; bottom: 130px; width: auto; }
  .kpr-map-colors, .kpr-map-legend { display: none; }
  .kpr-map-foot { grid-template: "years" auto "tools" auto / minmax(0, 1fr); left: 6px; right: 6px; bottom: 6px; }
  .kpr-map-top .kpr-map-filters { padding: 3px 9px; font-size: var(--rk-fs-xs); }}
.kpr-tools { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--rk-s-12); margin-bottom: 24px; }
@media (max-width: 1199px) { .kpr-tools { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
/* как пункты меню слева: тонкий серый значок без подложки, цвет только при наведении *∕
.kpr-tool { display: flex; align-items: center; gap: var(--rk-s-12); padding: 8px 0; color: var(--kp-text); text-decoration: none; }
.kpr-tool:hover, .kpr-tool:focus-visible { color: var(--kp-accent); }
.kpr-tool i { flex: 0 0 auto; font-size: var(--rk-fs-xl); line-height: 1; color: var(--kp-text-2); }
.kpr-tool:hover i, .kpr-tool:focus-visible i { color: var(--kp-accent); }
.kpr-tool-text { display: flex; flex-direction: column; min-width: 0; line-height: 1.25; }
.kpr-tool-text b { font-size: var(--rk-fs-lg); font-weight: var(--rk-fw-medium); }
.kpr-tool-text span { color: var(--kp-text-2); font-size: var(--rk-fs-sm); }

.kpr-tiles:empty { display: none; }
.kpr-cut-rated { display: flex; flex-direction: column; gap: var(--rk-s-6); }
.kpr-cut-rated[hidden], .kpr-cut-panel .kpr-cut-line[hidden] { display: none; }
.kpr-cut-offer { font-weight: var(--rk-fw-medium); }
/* пояснения под карточкой, в одном блоке с плашками *∕
.kpr-idea-why { margin: 0; padding: 0 4px; color: var(--kp-text-2); font-size: var(--rk-fs-sm); line-height: 1.3; overflow-wrap: anywhere; }
.kpr-idea-shift { color: var(--kp-text); font-weight: var(--rk-fw-medium); }
.kpr-idea-approx { color: var(--kp-text-2); font-size: var(--rk-fs-xs); font-style: italic; }
/* «Смешать два»: от первого и от второго — своим тоном: цвет сайта и обычный текст *∕
.kpr-card-under .kpr-idea-a, .kpr-card-under .kpr-idea-b, .kpr-card-under .kpr-idea-both { align-items: center; }
.kpr-idea-both b { color: var(--kp-text-2); }
.kpr-idea-a b, .kpr-idea-b b, .kpr-idea-both b { flex: 0 0 100%; font-size: var(--rk-fs-xs); overflow-wrap: anywhere; }
.kpr-idea-a b { color: var(--kp-accent); }
.kpr-idea-b b { color: var(--kp-text); }
.kpr-idea-a .kpr-sim-chip { border-color: var(--kp-accent); }
.kpr-idea-b .kpr-sim-chip { border-color: var(--kp-text); }
.kpr-idea-sub { margin: 0 0 12px; color: var(--kp-text-2); }
/* «Как этот, но…»: исходный фильм в первом столбце той же сетки, что и похожие, рядом всё о нём *∕
.kpr-idea-seed { align-items: start; margin: 8px 0 24px; }
.kpr-idea-info { grid-column: 2 / -1; min-width: 0; }
.kpr-idea-title { margin: 0; font-size: clamp(1.4rem, 2.6vw, 2rem); font-weight: var(--rk-fw-bold); line-height: 1.15; overflow-wrap: anywhere; }
.kpr-idea-orig { margin: 2px 0 0; color: var(--kp-text-2); font-size: var(--rk-fs-lg); overflow-wrap: anywhere; }
.kpr-idea-meta { margin: 8px 0 0; overflow-wrap: anywhere; }
.kpr-idea-info > .kpr-sim-chips { gap: var(--rk-s-6); padding: 10px 0 0; }
.kpr-idea-info .kpr-sim-chip { padding: 3px 10px; font-size: var(--rk-fs-sm); }
.kpr-idea-label { margin: 24px 0 10px; font-size: var(--rk-fs-xl); font-weight: var(--rk-fw-bold); }
.kpr-idea-slot > .kpr-idea-title { margin-bottom: 8px; font-size: var(--rk-fs-xl); }
.kpr-idea-bar { display: flex; flex-wrap: wrap; align-items: flex-start; gap: var(--rk-s-8); margin-bottom: 12px; }
.kpr-idea-knobs { display: flex; flex-wrap: wrap; gap: var(--rk-s-8); }
.kpr-idea-knobs .kpr-pill, .kpr-idea-bar .kpr-idea-filters { padding: 8px 16px; font-size: var(--rk-fs-md); font-weight: var(--rk-fw-medium); }
.kpr-idea-bar .kpr-idea-filters { border-style: dashed; }
.kpr-idea-panel[hidden] { display: none; }
.kpr-idea-panel .kpr-base-chosen { margin-bottom: 8px; min-height: 0; }
.kpr-idea-panel .kpr-base-chosen:empty { display: none; }
.kpr-base-note .kpr-pick { margin: 0 auto; text-align: left; }
.kpr-idea-slots { display: grid; grid-template-columns: minmax(0, 14rem) auto minmax(0, 14rem); gap: var(--rk-s-16); align-items: center; justify-content: center; margin: 8px 0 16px; }
.kpr-idea-slot { display: flex; flex-direction: column; align-items: stretch; gap: var(--rk-s-8); min-width: 0; padding: 12px; border: 2px dashed var(--kp-line); border-radius: var(--rk-r-md); min-height: 8rem; justify-content: center; }
.kpr-idea-slot:has(.kp-poster) { padding: 0; border: 0; }   /* пунктир только у пустого места *∕
.kpr-idea-swap { font-size: var(--rk-fs-2xl); line-height: 1; padding: 10px 14px; }
.kpr-idea-wild { margin: 4px 0 8px; font-size: clamp(1.6rem, 4vw, 2.6rem); font-weight: var(--rk-fw-bold); line-height: 1.1; overflow-wrap: anywhere; }
.kpr-idea-next { margin-bottom: 16px; min-width: 10rem; }
.kpr-idea-offer { max-width: 40rem; }
.kpr-base-body > .btn { margin: 12px 0 16px; }
/* у «ощущений» фильмов на каждое берётся поровну: одинаковое число на всех плитках ничего не говорит *∕
.kpr-tile[href*="feel="] .kpr-tile-n { display: none; }

.kpr-pick { position: relative; max-width: 28rem; margin-bottom: 12px; }
.kpr-idea-slot .kpr-pick { margin: 0; }
.kpr-pick .kpr-base-hints { left: 0; right: 0; min-width: min(18rem, calc(100vw - 48px)); }
.kpr-pick-item { display: block; width: 100%; padding: 6px 8px; border: 0; border-radius: var(--rk-r-xs); background: none; color: var(--kp-text); text-align: left; cursor: pointer; }
.kpr-pick-item:hover, .kpr-pick-item:focus-visible { background: var(--kp-surface-2); }

.kpr-about { max-width: 38rem; margin: 0 auto; text-align: center; }
.kpr-about-kicker { margin: 16px 0 4px; font-size: var(--rk-fs-sm); font-weight: var(--rk-fw-bold); letter-spacing: .3em; text-transform: uppercase; color: var(--kp-text-2); }
.kpr-about-figures { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--rk-s-12) var(--rk-s-32); margin: 0 0 8px; }
.kpr-about-figures div { display: flex; flex-direction: column-reverse; }
.kpr-about-figures dt { color: var(--kp-text-2); font-weight: var(--rk-fw-normal); font-size: var(--rk-fs-sm); }
.kpr-about-figures dd { margin: 0; font-size: var(--rk-fs-3xl); font-weight: var(--rk-fw-bold); line-height: 1.1; }
.kpr-about-h { margin: 40px 0 16px; font-size: var(--rk-fs-sm); font-weight: var(--rk-fw-bold); letter-spacing: .25em; text-transform: uppercase; color: var(--kp-text-2); }
.kpr-about-source { margin-bottom: 28px; }
.kpr-about-source h4 { margin: 0 0 4px; font-size: var(--rk-fs-xl); font-weight: var(--rk-fw-bold); }
.kpr-about-source p { margin: 0 0 2px; }
.kpr-about-lic { font-size: var(--rk-fs-md); color: var(--kp-text-2); }
.kpr-about-why { font-weight: var(--rk-fw-medium); }
.kpr-about-end { margin: 48px 0 24px; font-weight: var(--rk-fw-bold); letter-spacing: .4em; text-transform: uppercase; }

@media (max-width: 576px) {
  .kpr-tools { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--rk-s-8); }
  .kpr-tool { flex-direction: column; align-items: flex-start; gap: var(--rk-s-8); padding: 12px; }
  /* узко: всё о фильме — под карточкой во всю ширину *∕
  .kpr-idea-info { grid-column: 1 / -1; }
  .kpr-idea-label { margin-top: 16px; }
  /* в одну строку с прокруткой: иначе кнопки занимают пол-экрана и результатов не видно *∕
  .kpr-idea-bar { min-width: 0; }
  .kpr-idea-knobs { flex-wrap: nowrap; overflow-x: auto; min-width: 0; max-width: 100%; }
  .kpr-idea-bar .kpr-idea-filters { padding: 7px 12px; }
  .kpr-idea-knobs .kpr-pill { flex: 0 0 auto; padding: 7px 12px; }
  .kpr-idea-slots { grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); gap: var(--rk-s-8); }
  .kpr-idea-slot { padding: 8px; }
  .kpr-idea-swap { padding: 8px 10px; }
}
/* «Моя карта»: вид и кнопки те же, что у «Карты кино» *∕
.kp-page.kpr-mm { padding-bottom: 0; }
/* пока открыта карта, два пальца вбок не тянут страницу «резинкой» и не уводят назад по истории *∕
html:has(.kpr-mm), html:has(.kpr-map) { overscroll-behavior-x: none; }
.kpr-mm-head { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rk-s-6) var(--rk-s-12); margin: 0 0 8px; }
.kpr-mm-head h1 { margin: 0; font-size: var(--rk-fs-2xl); }
.kpr-mm-back { font-size: var(--rk-fs-sm); text-decoration: none; }
.kpr-mm-bar { display: flex; flex-wrap: wrap; gap: var(--rk-s-6); margin-left: auto; }
.kpr-mm-box { position: relative; display: flex; overflow: hidden; height: 70vh; border-radius: var(--rk-r-md); background: var(--kp-bg); color: var(--kp-text); }
.kpr-mm-side { display: flex; flex-direction: column; flex: 0 0 min(400px, 46%); min-width: 0; min-height: 0; background: var(--kp-surface); color: var(--kp-text); }
.kpr-mm-side[hidden] { display: none; }
.kpr-mm-side-head { display: flex; align-items: center; justify-content: space-between; gap: var(--rk-s-8); padding: 10px 14px 4px; }
.kpr-mm-side-head h2 { margin: 0; font-size: var(--rk-fs-lg); font-weight: var(--rk-fw-bold); }
.kpr-mm-x { width: 2rem; height: 2rem; border: 0; border-radius: 50%; background: transparent; color: inherit; font-size: var(--rk-fs-2xl); line-height: 1; cursor: pointer; }
.kpr-mm-side-body { flex: 1 1 auto; min-height: 0; overflow: auto; overscroll-behavior: contain; padding: 6px 14px 14px; }
.kpr-mm-foot { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rk-s-8); padding: 10px 14px; font-size: var(--rk-fs-sm); }
.kpr-mm-foot:empty { display: none; }
.kpr-mm-collect { display: flex; flex: 1 1 100%; flex-wrap: wrap; align-items: center; gap: var(--rk-s-8); pointer-events: auto; }
.kpr-mm-collect:empty { display: none; }
.kpr-mm-collect ul { max-height: 30vh; margin: 4px 0 0; overflow: auto; }
.kpr-mm-local { display: inline-flex; flex: 1 1 100%; align-items: center; gap: var(--rk-s-6); font-size: var(--rk-fs-xs); cursor: pointer; }
.kpr-mm-foot progress { flex: 1 1 8rem; }
.kpr-mm-foot > .btn-primary { width: 100%; }
.kpr-mm-intro, .kpr-mm-sub { color: var(--kp-text-2); font-size: var(--rk-fs-xs); }
.kpr-mm-intro { font-size: var(--rk-fs-sm); }
.kpr-mm-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(78px, 1fr)); gap: var(--rk-s-8) var(--rk-s-8); margin-top: 10px; }
.kpr-mm-grid:empty { display: none; }
.kpr-mm-pick { display: flex; flex-direction: column; gap: var(--rk-s-2); min-width: 0; padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
.kpr-mm-pick-pic { position: relative; display: block; aspect-ratio: 2 / 3; overflow: hidden; border-radius: var(--rk-r-xs); background: var(--kp-surface-2); }
.kpr-mm-pick-pic img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; color: transparent; }
.kpr-mm-pick-name { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; padding: 6px; font-size: var(--rk-fs-xs); text-align: center; overflow-wrap: anywhere; }
.kpr-mm-pick-pic i { position: absolute; z-index: 1; top: 4px; right: 4px; display: flex; align-items: center; justify-content: center; width: 24px; height: 24px; border: 2px solid rgba(255,255,255,.85); border-radius: 50%; background: rgba(8,8,10,.55); color: transparent; font-style: normal; font-weight: var(--rk-fw-bold); }
.kpr-mm-pick[aria-pressed="true"] .kpr-mm-pick-pic { box-shadow: 0 0 0 3px var(--kp-accent); }
.kpr-mm-pick[aria-pressed="true"] i { border-color: #fff; background: var(--kpr-gold); color: var(--kpr-on-gold); }
.kpr-mm-pick-title { overflow: hidden; font-size: var(--rk-fs-xs); font-weight: var(--rk-fw-bold); line-height: 1.25; white-space: nowrap; text-overflow: ellipsis; }
.kpr-mm-more { margin-top: 12px; width: 100%; }
.kpr-mm-bk-acts { display: flex; flex-wrap: wrap; gap: var(--rk-s-8); margin: 0 0 8px; }
.kpr-mm-bk-msg { margin: 0 0 10px; font-size: var(--rk-fs-sm); }
.kpr-mm-bk-msg:empty { display: none; }
.kpr-mm-bk-ask { margin: 0 0 14px; padding: 10px; border: 1px solid var(--kp-line); border-radius: var(--rk-r-sm); font-size: var(--rk-fs-sm); }
.kpr-mm-bk-ask p { margin: 4px 0 8px; }
.kpr-mm-bk-ask .kpr-mm-bk-acts { margin: 0; }
.kpr-mm-bk-snap { display: flex; align-items: center; justify-content: space-between; gap: var(--rk-s-8); padding: 4px 0; font-size: var(--rk-fs-sm); }
.kpr-mm-sec { margin: 0 0 14px; }
.kpr-mm-sec h3 { margin: 0 0 6px; font-size: var(--rk-fs-sm); font-weight: var(--rk-fw-bold); }
.kpr-mm-chips { display: flex; flex-wrap: wrap; gap: var(--rk-s-6); }
.kpr-mm-hole { display: block; padding: 3px 0; font-size: var(--rk-fs-md); }
.kpr-mm-range { position: relative; height: 26px; }
.kpr-mm-range input { position: absolute; inset: 0; width: 100%; margin: 0; background: none; pointer-events: none; -webkit-appearance: none; appearance: none; }
.kpr-mm-range::before { content: ''; position: absolute; left: 0; right: 0; top: 11px; height: 4px; border-radius: var(--rk-r-full); background: var(--kp-line); }
.kpr-mm-range input::-webkit-slider-thumb { -webkit-appearance: none; appearance: none; width: 20px; height: 20px; border: 0; border-radius: 50%; background: var(--kp-accent); box-shadow: var(--rk-shadow-1); pointer-events: auto; cursor: pointer; }
.kpr-mm-sec > input[type="range"] { width: 100%; }
.kpr-mm-ends { display: flex; justify-content: space-between; color: var(--kp-text-2); font-size: var(--rk-fs-xs); }
.kpr-mm-lines { display: flex; flex-wrap: wrap; gap: var(--rk-s-4) var(--rk-s-12); margin-top: 8px; color: var(--kp-text-2); font-size: var(--rk-fs-xs); }
.kpr-mm-lines span { display: inline-flex; align-items: center; gap: var(--rk-s-6); }
.kpr-mm-lines i { width: 24px; border-top: 2px solid currentColor; }
.kpr-mm-lines i.l1 { border-top-style: dashed; }
.kpr-mm-lines i.l2 { border-top-width: 4px; }
.kpr-mm-lines i.l3 { border-top-style: dotted; }
.kpr-mm-stage { position: relative; flex: 1 1 auto; min-width: 0; min-height: 0; overflow: hidden; cursor: grab; touch-action: none; outline: none; user-select: none; -webkit-user-select: none; }
.kpr-mm-stage:focus-visible { box-shadow: inset 0 0 0 1px var(--kp-line); }
.kpr-mm-stage.drag { cursor: grabbing; }
.kpr-mm-stage canvas { position: absolute; top: 0; left: 0; width: 100%; height: 100%; }
.kpr-mm-hit { position: absolute; z-index: 2; border-radius: var(--rk-r-xs); -webkit-user-drag: none; cursor: pointer; }
.kpr-mm-hit[hidden], .kpr-mm-check[hidden], .kpr-mm-tip[hidden], .kpr-mm-best[hidden], .kpr-mm-legend[hidden] { display: none; }
.kpr-mm-check { position: absolute; z-index: 5; display: flex; align-items: center; justify-content: center; width: 28px; height: 28px; padding: 0; border: 2px solid #fff; border-radius: 50%; background: var(--rk-over); color: #fff; font-weight: var(--rk-fw-bold); box-shadow: var(--rk-shadow-2); cursor: pointer; }
.kpr-mm-check:hover, .kpr-mm-check.on { background: var(--kp-accent); }
.kpr-mm-tip { position: absolute; z-index: 4; display: grid; grid-template-columns: 4.5rem minmax(0, 1fr); gap: var(--rk-s-6) var(--rk-s-8); width: 19rem; max-width: calc(100% - 12px); max-height: calc(100% - 12px); overflow: auto; padding: 10px; color: var(--kp-text); cursor: default; }
.kpr-mm-tip-pic { display: block; width: 4.5rem; height: 6.75rem; overflow: hidden; border-radius: var(--rk-r-xs); background: var(--kp-surface-2); }
.kpr-mm-tip-pic img { display: block; width: 100%; height: 100%; object-fit: cover; color: transparent; }
.kpr-mm-tip-text { display: flex; flex-direction: column; gap: var(--rk-s-2); min-width: 0; line-height: 1.25; overflow-wrap: anywhere; }
.kpr-mm-why, .kpr-mm-tip-acts, .kpr-mm-seen { grid-column: 1 / -1; }
/* строка «что знает Kinopub»: одна строка с зарезервированным местом, чтобы ответ сайта не сдвигал кнопки *∕
.kpr-mm-onsite { display: block; height: 1.4em; line-height: 1.4; overflow: hidden; white-space: nowrap; text-overflow: ellipsis; }
.kpr-mm-seen { display: flex; flex-direction: column; line-height: 1.3; }
.kpr-mm-seen--on > b { color: var(--kp-accent); }
.kpr-mm-why { font-size: var(--rk-fs-xs); }
.kpr-mm-why p { margin: 3px 0 0; }
.kpr-mm-why > .btn { margin-top: 4px; }
.kpr-mm-label { font-weight: var(--rk-fw-bold); }
.kpr-mm-site { color: var(--kp-text-2); }
.kpr-mm-tip-acts { display: flex; flex-wrap: wrap; gap: var(--rk-s-6); }
.kpr-mm-tip-acts > * { flex: 1; }
.kpr-mm-tip-acts > .kpr-mm-from { flex: 1 0 100%; }
.kpr-mm-path { margin: 0 0 12px; padding-left: 1.2rem; }
.kpr-mm-path li { margin-bottom: 8px; }
.kpr-mm-path li > .kpr-mm-sub:first-child { display: block; }
.kpr-mm-path a { font-weight: var(--rk-fw-bold); }
.kpr-mm-status { position: absolute; z-index: 3; top: 10px; left: 10px; right: 10px; display: flex; flex-wrap: wrap; gap: var(--rk-s-4) var(--rk-s-6); pointer-events: none; }
.kpr-mm-status > * { padding: 3px 10px; border-radius: var(--rk-r-full); background: var(--kp-surface); color: var(--kp-text); font-size: var(--rk-fs-xs); }
.kpr-mm-status > .kpr-mm-collect { border-radius: var(--rk-r-sm); }
.kpr-mm-status > button { pointer-events: auto; font-weight: var(--rk-fw-bold); cursor: pointer; }
.kpr-mm-note { position: absolute; inset: 0; z-index: 1; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--rk-s-8); padding: 24px; text-align: center; pointer-events: none; }
.kpr-mm-note:empty { display: none; }
.kpr-mm-note b { font-size: var(--rk-fs-xl); }
.kpr-mm-note p { max-width: 30rem; margin: 0; opacity: .75; font-size: var(--rk-fs-md); }
.kpr-mm-note button { pointer-events: auto; }
.kpr-mm-tools[hidden] { display: none; }
.kpr-mm-tools { position: absolute; z-index: 3; right: 10px; bottom: 10px; display: flex; flex-direction: column; gap: var(--rk-s-6); }
.kpr-mm-best { position: absolute; z-index: 3; left: 50%; bottom: 10px; max-width: calc(100% - 110px); padding: 9px 18px; border: 0; border-radius: var(--rk-r-full); background: var(--kp-accent); color: var(--kp-on-accent, #0d1a14); font-size: var(--rk-fs-md); font-weight: var(--rk-fw-bold); line-height: 1.2; transform: translateX(-50%); box-shadow: var(--rk-shadow-2); cursor: pointer; }
.kpr-mm-legend { position: absolute; z-index: 1; left: 10px; bottom: 10px; display: flex; flex-direction: column; gap: var(--rk-s-2); padding: 6px 10px; border-radius: var(--rk-r-sm); background: color-mix(in srgb, var(--kp-bg) 80%, transparent); font-size: var(--rk-fs-xs); pointer-events: none; }
.kpr-mm-legend span { display: inline-flex; align-items: center; gap: var(--rk-s-6); }
.kpr-mm-legend i { width: 10px; height: 10px; border-radius: 50%; }
.kpr-mm-legend i.site { background: var(--kpr-gold); border: 1.5px solid currentColor; }
.kpr-mm-legend i.local { background: var(--kpr-gold); border: 1.5px dashed currentColor; }
.kpr-mm-legend i.grey { border: 1.5px solid #8a8e9e; }
/* сверху и под карточкой: «Вернуть» не должна перехватывать щелчок по её кнопкам *∕
.kpr-mm-toasts { position: absolute; z-index: 8; left: 50%; top: 44px; transform: translateX(-50%); max-width: calc(100% - 20px); width: max-content; }
.kpr-mm-toast { display: flex; align-items: center; gap: var(--rk-s-12); padding: 6px 8px 6px 14px; font-size: var(--rk-fs-sm); }
/* подсказка без кнопки не должна закрывать собой точки: щелчок проходит сквозь неё *∕
.kpr-mm-toasts, .kpr-mm-toast:not(:has(button)) { pointer-events: none; }
.kpr-mm-toast:has(button) { pointer-events: auto; }
.kpr-mm-toast span { overflow: hidden; max-width: 42ch; white-space: nowrap; text-overflow: ellipsis; }
/* узкий экран: панель листом снизу *∕
.kpr-mm--narrow .kpr-mm-box { flex-direction: column-reverse; border-radius: var(--rk-r-sm); }
.kpr-mm--narrow .kpr-mm-side { flex: 0 0 62%;  border-radius: var(--rk-r-md) var(--rk-r-md) 0 0; }
.kpr-mm--narrow .kpr-mm-bar { margin-left: 0; width: 100%; }
.kpr-mm--narrow .kpr-mm-bar .kpr-pill { white-space: nowrap; }
.kpr-mm--narrow .kpr-mm-legend { display: none; }
.kpr-mm--narrow .kpr-mm-tip { left: 6px; right: 6px; bottom: 6px; width: auto; max-height: 75%; z-index: 7; }
.kpr-mm--narrow .kpr-mm-best { left: 10px; transform: none; max-width: calc(100% - 66px); padding: 8px 12px; font-size: var(--rk-fs-xs); }
.kpr-mm--narrow .kpr-mm-box[data-panel]:not([data-panel=""]) .kpr-mm-best { display: none; }
@media (prefers-reduced-motion: reduce) { .kpr-mm * { transition: none !important; animation: none !important; } }
/* «Моя карта»: переключатель и виды «Полки», «Таблица», «Люди», «Годы» *∕
.kpr-vw-tabs { display: inline-flex; flex-wrap: wrap; gap: var(--rk-s-2); }
.kpr-vw-tabs button { min-height: var(--rk-h-md); padding: 0 14px; border: 0; border-radius: var(--rk-r-sm); background: none; color: var(--kp-text-2); font-size: var(--rk-fs-sm); font-weight: var(--rk-fw-bold); cursor: pointer; }
.kpr-vw-tabs button:not(.active):hover { color: var(--kp-text); }
.kpr-vw-tabs button:focus-visible, .kpr-vw :focus-visible, .kpr-vw-card :focus-visible { outline: 2px solid var(--kp-accent); outline-offset: 1px; }
.kpr-vw-card:focus { outline: none; }

/* холст под видом не виден и не рисуется; ход сбора из истории остаётся на виду *∕
.kpr-mm-box.kpr-vw-on { border: 0; border-radius: 0; background: none; color: var(--kp-text); }
.kpr-vw-on > .kpr-mm-stage { position: absolute; inset: 0; z-index: 6; visibility: hidden; }
.kpr-vw-on .kpr-mm-status { top: auto; bottom: 12px; justify-content: center; }
.kpr-vw-on .kpr-mm-status > .kpr-mm-collect { flex: 0 1 auto; visibility: visible; box-shadow: var(--rk-shadow-2); }
.kpr-vw-on > .kpr-mm-side { border-radius: var(--rk-r-md); overflow: hidden; margin-right: 16px; }
.kpr-vw-on .kpr-mm-toasts { z-index: 9; top: auto; bottom: 12px; }
.kpr-vw-on:has(.kpr-mm-collect:not(:empty)) .kpr-vw-body { padding-bottom: 80px; }

/* цвета групп те же, что на карте (COLORS в mymap.js) *∕
.kpr-vw { --g0: #e3bd6a; --g1: #ee86bf; --g2: #4ea5f0; --g3: #ff7a3d; --g4: #63d6f5; --g5: #2fcf9a; --g6: #bd9cff; --g7: #ff6b6b; --g8: #a5d64c; --gn: #7f89a6; }
[data-bs-theme="light"] .kpr-vw { --g0: #8a6414; --g1: #bd4a89; --g2: #1667b0; --g3: #c94a0c; --g4: #0f7fa8; --g5: #00805c; --g6: #6d42c4; --g7: #c23b3b; --g8: #5c8a0f; --gn: #8b91a6; }
.kpr-vw [data-g="0"] { --c: var(--g0); }
.kpr-vw [data-g="1"] { --c: var(--g1); }
.kpr-vw [data-g="2"] { --c: var(--g2); }
.kpr-vw [data-g="3"] { --c: var(--g3); }
.kpr-vw [data-g="4"] { --c: var(--g4); }
.kpr-vw [data-g="5"] { --c: var(--g5); }
.kpr-vw [data-g="6"] { --c: var(--g6); }
.kpr-vw [data-g="7"] { --c: var(--g7); }
.kpr-vw [data-g="8"] { --c: var(--g8); }

.kpr-vw { --w: 8.5rem; container-type: inline-size; display: flex; flex: 1 1 auto; flex-direction: column; min-width: 0; min-height: 0; color: var(--kp-text); }
.kpr-vw[hidden] { display: none; }
@container (min-width: 1700px) { .kpr-vw-body { --w: 10rem; } }
.kpr-vw-bar { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rk-s-8); padding: 2px 2px 10px; }
.kpr-vw-bar:empty { display: none; }
.kpr-vw-body { position: relative; flex: 1 1 auto; min-height: 0; overflow: hidden auto; overscroll-behavior: contain; padding: 2px 2px 24px; animation: kpr-vw-in .14s ease-out; }
@keyframes kpr-vw-in { from { opacity: 0; } }
.kpr-vw-meta, .kpr-vw-count { color: var(--kp-text-2); font-size: var(--rk-fs-sm); font-weight: var(--rk-fw-normal); }
.kpr-vw-note { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--rk-s-8); padding: 56px 16px; text-align: center; color: var(--kp-text-2); }
.kpr-vw-note p { flex: 1 0 100%; margin: 0 0 8px; }
.kpr-vw-dot { display: inline-block; flex: 0 0 auto; width: .6em; height: .6em; margin-right: .5em; border-radius: 50%; background: var(--c, var(--gn)); }

/* плитка *∕
.kpr-vw-film { display: flex; flex: 0 0 var(--w); flex-direction: column; min-width: 0; padding: 0; border: 0; background: none; color: inherit; text-align: left; cursor: pointer; }
.kpr-vw-pic { position: relative; display: block; aspect-ratio: 2 / 3; width: 100%; overflow: hidden; border-radius: var(--rk-r-sm); background: var(--kp-surface); }
.kpr-vw-pic img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; color: transparent; }
.kpr-vw-noimg { position: absolute; inset: 0; display: flex; flex-direction: column; justify-content: flex-end; gap: var(--rk-s-6); padding: 10px; border-top: 4px solid var(--c, var(--gn)); border-radius: inherit; background: var(--kp-surface); }
.kpr-vw-noimg b { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 5; color: var(--kp-text); font-size: var(--rk-fs-lg); font-weight: var(--rk-fw-bold); line-height: 1.15; overflow-wrap: anywhere; }
.kpr-vw-noimg small { color: var(--c, var(--kp-text-2)); font-size: var(--rk-fs-xs); font-weight: var(--rk-fw-bold); }
.kpr-vw-t { overflow: hidden; margin-top: 6px; font-size: var(--rk-fs-sm); font-weight: var(--rk-fw-bold); line-height: 1.3; white-space: nowrap; text-overflow: ellipsis; }
.kpr-vw-s { overflow: hidden; color: var(--kp-text-2); font-size: var(--rk-fs-xs); line-height: 1.3; white-space: nowrap; text-overflow: ellipsis; }
.kpr-vw-film .kpr-vw-pic img { transition: filter var(--rk-t-fast); }
.kpr-vw-film:not(.seen) .kpr-vw-pic img { filter: saturate(.35) brightness(.62); }
[data-bs-theme="light"] .kpr-vw-film:not(.seen) .kpr-vw-pic img { filter: saturate(.3) brightness(1.12) contrast(.75); }
.kpr-vw-film:not(.seen) .kpr-vw-noimg { border: 1px dashed var(--kp-text-2); background: var(--kp-bg); }
.kpr-vw-film:not(.seen):hover .kpr-vw-pic img, .kpr-vw-film:not(.seen):focus-visible .kpr-vw-pic img { filter: none; }
.kpr-vw-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--w), 1fr)); gap: var(--rk-s-16) var(--rk-s-12); }

/* полки *∕
.kpr-vw-shelf { margin: 0 0 28px; }
.kpr-vw-shelf-head { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--rk-s-4) var(--rk-s-12); margin-bottom: 8px; }
.kpr-vw-shelf-head h2, .kpr-vw-span h2, .kpr-vw-empty h2 { display: flex; flex-wrap: wrap; align-items: baseline; margin: 0; font-size: var(--rk-fs-xl); font-weight: var(--rk-fw-bold); }
.kpr-vw-link { margin-left: auto; padding: 2px 8px; border: 0; border-radius: var(--rk-r-xs); background: none; color: var(--kp-text-2); font-size: var(--rk-fs-sm); font-weight: var(--rk-fw-bold); cursor: pointer; }
.kpr-vw-link:hover { background: var(--kp-surface-2); color: var(--kp-text); }
.kpr-vw-rail { position: relative; }
.kpr-vw-row { display: flex; align-items: flex-start; gap: var(--rk-s-12); min-height: 15.5rem; padding: 3px; overflow-x: auto; overflow-y: hidden; scrollbar-width: none; }
.kpr-vw-row::-webkit-scrollbar { display: none; }
.kpr-vw-arrow { position: absolute; z-index: 2; top: calc(var(--w) * .75 - 1rem); font-size: var(--rk-fs-2xl); line-height: 1; opacity: 0; transition: opacity var(--rk-t-fast); }
.kpr-vw-arrow.prev { left: 6px; }
.kpr-vw-arrow.next { right: 6px; }
.kpr-vw-arrow[hidden] { display: none; }
.kpr-vw-rail:hover .kpr-vw-arrow, .kpr-vw-rail:focus-within .kpr-vw-arrow { opacity: 1; }
@media (hover: none) { .kpr-vw-arrow { display: none; } }
.kpr-vw-sep { display: flex; flex: 0 0 auto; align-items: center; justify-content: center; align-self: stretch; margin: 0 6px; padding-left: 10px; border-left: 2px solid var(--c, var(--gn)); color: var(--kp-text-2); font-size: var(--rk-fs-xs); font-weight: var(--rk-fw-bold); }
.kpr-vw-sep span { writing-mode: vertical-rl; transform: rotate(180deg); white-space: nowrap; }
.kpr-vw-rest { flex: 0 0 var(--w); aspect-ratio: 2 / 3; border: 0; border-radius: var(--rk-r-sm); background: var(--kp-surface); color: var(--kp-text); font-weight: var(--rk-fw-bold); cursor: pointer; }
.kpr-vw-shelf.open .kpr-vw-row { display: grid; grid-template-columns: repeat(auto-fill, minmax(var(--w), 1fr)); gap: var(--rk-s-16) var(--rk-s-12); overflow: visible; }
.kpr-vw-shelf.open .kpr-vw-sep { grid-column: 1 / -1; justify-content: flex-start; margin: 4px 0 0; padding: 10px 0 0; border-left: 0; border-top: 2px solid var(--c, var(--gn)); }
.kpr-vw-shelf.open .kpr-vw-sep span { writing-mode: horizontal-tb; transform: none; }
.kpr-vw-shelf.open .kpr-vw-arrow { display: none; }

/* таблица *∕
.kpr-vw-bar .kpr-vw-find { flex: 1 1 16rem; max-width: 22rem; }
.kpr-vw-bar .form-select { flex: 0 1 11rem; width: auto; min-width: 8rem; }
.kpr-vw-bar .kpr-vw-count { margin-left: auto; white-space: nowrap; }
.kpr-vw[data-view="table"] .kpr-vw-body { padding-top: 0; }
.kpr-vw-table { width: 100%; table-layout: fixed; border-collapse: separate; border-spacing: 0; font-size: var(--rk-fs-sm); }
.kpr-vw-table col.c-year { width: 4.5rem; }
.kpr-vw-table col.c-dir { width: 13rem; }
.kpr-vw-table col.c-group { width: 16rem; }
.kpr-vw-table col.c-country { width: 10rem; }
.kpr-vw-table col.c-min { width: 5rem; }
.kpr-vw-table col.c-rate { width: 5rem; }
.kpr-vw-table col.c-added { width: 6.5rem; }
.kpr-vw-table col.c-where { width: 10rem; }
.kpr-vw-table th { position: sticky; top: 0; z-index: 1; padding: 0 4px; border-bottom: 1px solid var(--kp-line); background: var(--kp-bg); text-align: left; }
.kpr-vw-table th button { width: 100%; overflow: hidden; padding: 10px 6px; border: 0; background: none; color: var(--kp-text-2); font-size: var(--rk-fs-xs); font-weight: var(--rk-fw-bold); text-align: left; white-space: nowrap; text-overflow: ellipsis; cursor: pointer; }
.kpr-vw-table th button:hover { color: var(--kp-text); }
.kpr-vw-table th[aria-sort] button { color: var(--kp-text); }
.kpr-vw-table th[aria-sort="ascending"] button::after { content: " ↑"; }
.kpr-vw-table th[aria-sort="descending"] button::after { content: " ↓"; }
.kpr-vw-table td { overflow: hidden; height: 52px; padding: 0 10px; border-bottom: 1px solid var(--kp-line); white-space: nowrap; text-overflow: ellipsis; }
.kpr-vw-gap td { padding: 0; border: 0; }
.kpr-vw-table .a, .kpr-vw-table .b { display: block; overflow: hidden; max-width: 100%; line-height: 1.35; white-space: nowrap; text-overflow: ellipsis; }
.kpr-vw-table .b { color: var(--kp-text-2); font-size: var(--rk-fs-xs); }
.kpr-vw-table .b:empty { display: none; }
.kpr-vw-table .c-name .a { padding: 0; border: 0; background: none; color: var(--kp-text); font-weight: var(--rk-fw-bold); text-align: left; text-decoration: none; cursor: pointer; }
.kpr-vw-table .lost .c-name .a { font-weight: var(--rk-fw-normal); text-decoration: underline; text-underline-offset: 3px; }
.kpr-vw-line { cursor: pointer; }
.kpr-vw-line.lost { cursor: default; }
.kpr-vw-line:hover td { background: var(--kp-surface-2); }
.kpr-vw-table.none { display: none; }
/* отметку сняли или убрали в кладбище: остаётся на месте до следующего действия, только бледнее *∕
.kpr-vw-table .off td { opacity: .5; }
.kpr-vw-film.no { opacity: .3; }

/* люди *∕
.kpr-vw-seg { display: flex; gap: var(--rk-s-6); margin-right: 8px; }
.kpr-vw-people { display: grid; grid-template-columns: repeat(auto-fill, minmax(17rem, 1fr)); gap: var(--rk-s-12); align-items: stretch; }
.kpr-vw-person { min-width: 0; border-radius: var(--rk-r-md); background: var(--kp-surface); }
.kpr-vw-person.open { grid-column: 1 / -1; padding-bottom: 16px; }
.kpr-vw-person.open > .kpr-vw-grid, .kpr-vw-person.open > h3 { margin-inline: 16px; }
.kpr-vw-person-head { display: flex; flex-direction: column; gap: var(--rk-s-4); width: 100%; height: 100%; padding: 14px 16px; border: 0; border-radius: inherit; background: none; color: inherit; text-align: left; cursor: pointer; }
.kpr-vw-person-head:hover { background: var(--kp-surface-2); }
.kpr-vw-person.open > .kpr-vw-person-head { height: auto; }
.kpr-vw-person-head b { font-size: var(--rk-fs-lg); line-height: 1.25; }
.kpr-vw-bar-line { display: block; height: 3px; width: 100%; margin: 4px 0; border-radius: var(--rk-r-full); background: var(--kp-line); }
.kpr-vw-bar-line i { display: block; height: 100%; border-radius: var(--rk-r-full); background: var(--kp-accent); }
.kpr-vw-minis { display: flex; gap: var(--rk-s-6); margin-top: 4px; }
.kpr-vw-mini { position: relative; flex: 0 1 3rem; aspect-ratio: 2 / 3; overflow: hidden; border-top: 3px solid var(--c, var(--gn)); border-radius: var(--rk-r-xs); background: var(--kp-surface-2); }
.kpr-vw-mini small { display: block; padding: 3px; overflow: hidden; font-size: var(--rk-fs-xs); line-height: 1.15; overflow-wrap: anywhere; }
.kpr-vw-mini img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; color: transparent; }
.kpr-vw-person h3, .kpr-vw-span h3, .kpr-vw-empty h3 { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--rk-s-8); margin-top: 16px; margin-bottom: 10px; font-size: var(--rk-fs-md); font-weight: var(--rk-fw-bold); }
.kpr-vw-morep { display: block; margin: 16px auto 0; }

/* годы *∕
.kpr-vw-chart { margin-bottom: 12px; }
.kpr-vw-bars { display: flex; align-items: stretch; height: clamp(9rem, 26vh, 17rem); }
.kpr-vw-col { display: flex; flex: 1 1 0; flex-direction: column; justify-content: flex-end; align-items: stretch; min-width: 0; padding: 0 1px; border: 0; background: none; color: var(--kp-text-2); cursor: pointer; }
.kpr-vw-col:hover, .kpr-vw-col.on { background: var(--kp-surface-2); }
.kpr-vw-n { display: block; height: 16px; font-size: var(--rk-fs-xs); line-height: 16px; text-align: center; white-space: nowrap; }
.kpr-vw-stack { display: flex; flex-direction: column-reverse; overflow: hidden; height: calc((100% - 16px) * var(--h, 0)); min-height: 0; border-radius: var(--rk-r-full) var(--rk-r-full) 0 0; }
.kpr-vw-stack i { flex: 1 1 0; min-height: 0; background: var(--c, var(--gn)); transition: opacity var(--rk-t-fast); }
.kpr-vw-stack i.dim { opacity: .15; }
.kpr-vw-axis { display: flex; }
.kpr-vw-dec { display: flex; flex: 1 1 0; flex-direction: column; align-items: center; overflow: hidden; min-width: 0; padding: 4px 1px; border: 0; border-top: 2px solid var(--kp-line); background: none; color: var(--kp-text); line-height: 1.25; white-space: nowrap; cursor: pointer; }
.kpr-vw-dec b { font-size: var(--rk-fs-sm); }
.kpr-vw-dec small { color: var(--kp-text-2); font-size: var(--rk-fs-xs); }
.kpr-vw-dec:hover { background: var(--kp-surface-2); }
.kpr-vw-dec.empty { border-top-style: dashed; }
.kpr-vw-dec.empty b { color: var(--kp-text-2); font-weight: var(--rk-fw-normal); }
.kpr-vw-dec.active { border-top-color: var(--kp-accent); }
.kpr-vw-col { overflow: hidden; }
@container (max-width: 1100px) { .kpr-vw-n { visibility: hidden; } .kpr-vw-dec b { font-size: var(--rk-fs-xs); } }
.kpr-vw-legend { display: flex; flex-wrap: wrap; gap: var(--rk-s-4) var(--rk-s-6); margin-bottom: 20px; }
.kpr-vw-key { display: inline-flex; align-items: center; padding: 3px 10px; border: 1px solid transparent; border-radius: var(--rk-r-full); background: none; color: var(--kp-text-2); font-size: var(--rk-fs-xs); cursor: pointer; }
.kpr-vw-key:not(.active):hover { color: var(--kp-text); }
.kpr-vw-span h2 { gap: var(--rk-s-12); margin-bottom: 12px; }
.kpr-vw-suggest h3 { margin-top: 24px; }
.kpr-vw-empty { margin-top: 32px; }

/* карточка поверх вида: тот же .kpr-mm-tip *∕
.kpr-vw-card { z-index: 8; grid-template-columns: 5.5rem minmax(0, 1fr); width: 21rem; max-height: calc(100% - 16px); }
.kpr-vw-card .kpr-mm-tip-pic { width: 5.5rem; height: 8.25rem; }
.kpr-vw-card > .kpr-mm-x { position: absolute; top: 4px; right: 4px; }
.kpr-vw-card .kpr-mm-seen { padding-right: 2rem; }
.kpr-vw-card .kpr-mm-tip-acts { display: grid; grid-template-columns: 1fr 1fr; }
.kpr-vw-card .kpr-mm-tip-acts > .kpr-mm-local, .kpr-vw-card .kpr-mm-tip-acts > :nth-child(odd):nth-last-child(2), .kpr-vw-card .kpr-mm-tip-acts > :nth-child(odd):last-child { grid-column: 1 / -1; }
.kpr-vw-card.sheet { left: 6px; right: 6px; bottom: 6px; width: auto; max-height: 80%; }
.kpr-mm--narrow .kpr-vw-on > .kpr-mm-side { margin: 8px 0 0; }
.kpr-mm--narrow .kpr-vw-tabs { order: 3; }
#kpr-news { color: var(--kp-text); }
#kpr-news .kp-page { max-width: 64rem; }
#kpr-news h1:focus { outline: none; }
.kpr-news-by { margin: 4px 0 0; }
.kpr-news-by a { color: var(--kp-text-2); }
.kpr-news-day { margin-top: 28px; }
.kpr-news-day > summary { display: flex; align-items: baseline; gap: var(--rk-s-12); cursor: pointer; list-style: none; }
.kpr-news-day > summary::-webkit-details-marker { display: none; }
.kpr-news-day h2 { flex: 0 0 auto; margin: 0; font-size: var(--rk-fs-2xl); font-weight: var(--rk-fw-bold); }
.kpr-news-day h2::before { content: ""; display: inline-block; width: 8px; height: 8px; margin: 0 12px 3px 2px; border: solid var(--kp-text-2); border-width: 0 2px 2px 0; transform: rotate(-45deg); }
.kpr-news-day[open] h2::before { margin-bottom: 5px; transform: rotate(45deg); }
.kpr-news-day > summary:hover h2 { color: var(--kp-accent); }
.kpr-news-about { overflow: hidden; color: var(--kp-text-2); text-overflow: ellipsis; white-space: nowrap; }
.kpr-news-day[open] .kpr-news-about { display: none; }
.kpr-news-cards { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: var(--rk-s-16); margin-top: 16px; }
.kpr-news-card { display: flex; gap: var(--rk-s-16); padding: 0; }
.kpr-news-card > i { display: grid; flex: 0 0 48px; place-items: center; height: 48px; border-radius: var(--rk-r-sm); background: color-mix(in srgb, var(--kp-accent) 14%, transparent); color: var(--kp-accent); font-size: var(--rk-fs-2xl); }
.kpr-news-text { display: flex; flex-direction: column; align-items: flex-start; min-width: 0; }
.kpr-news-in { color: var(--kp-text-2); font-size: var(--rk-fs-xs); font-weight: var(--rk-fw-medium); }
.kpr-news-card h3 { display: flex; flex-wrap: wrap; align-items: center; gap: var(--rk-s-8); margin: 2px 0 6px; font-size: var(--rk-fs-xl); font-weight: var(--rk-fw-bold); line-height: 1.3; }
.kpr-news-card p { margin: 0; line-height: 1.45; }
.kpr-news-card .kpr-news-how { margin-top: 8px; color: var(--kp-text-2); font-size: var(--rk-fs-md); }
.kpr-news-card .btn { margin-top: 12px; }
.kpr-news-more { margin-top: 14px; color: var(--kp-text-2); }
.kpr-news-more summary { width: fit-content; cursor: pointer; }
.kpr-news-more ul { margin: 8px 0 0; padding-left: 20px; line-height: 1.6; }
.kpr-news-miss { margin: 32px 0 0; color: var(--kp-text-2); }
.kpr-news-miss a { color: var(--kp-accent); }
@media (max-width: 767.98px) {
  .kpr-news-cards { grid-template-columns: minmax(0, 1fr); gap: var(--rk-s-12); }
  .kpr-news-card { gap: var(--rk-s-12); padding: 16px; }
}`;
const el = (tag, cls, txt) => { const n = D.createElement(tag); if (cls) n.className = cls; if (txt !== undefined) n.textContent = txt; return n; };
const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
// длительность в минутах, как на постерах: 158 → «2ч:38м»
const rikiClock = (min) => {
  const m = Math.round(min);
  return `${Math.floor(m / 60)}ч:${String(m % 60).padStart(2, '0')}м`;
};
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
    const extra = await read(plusLib, m.plus, m.feel, m.made, all.kps, m.links, m.places).catch((x) => { console.warn(x); return null; });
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
    ask(null, null, { films: t.films, details: t.details, year: year(), kind, plus: x.plus, feel: x.feel, links: x.links, places: x.places, made: x.made }).then(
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
    const extra = await rikiIdeasRead(rikiFilmPlus, x.plus, x.feel, x.made, all.kps, x.links, x.places).catch((e) => { console.warn(e); return null; });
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
  return '/item/search' + '?' + new URLSearchParams({ query: kpFind.query(f.ru, f.orig) }) + '#' + hint;
}
const kpPage = (kp) => 'https://www.kinopoisk.ru/film/' + kp + '/';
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
const posterSrc = (kp) => 'https://st.kp.yandex.net/images/' + 'film_iphone/iphone360_' + kp + '.jpg';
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

const rikiSiteCards = (() => {
  const DAY = 864e5, TTL = { found: 30 * DAY, no: 7 * DAY, doubt: DAY }, LIMIT = 300;   // около 100 КБ
  const TAGS = new Set(['span', 'i', 'small', 'b', 'strong', 'em', 'progress']);
  const DROP = 'img, script, style, template, noscript, iframe, object, embed, link, meta, form, input, button, select, textarea, video, audio, svg';
  const CLASS = /^(kp-|bi$|bi-|badge$)/, ATTR = /^(data-kp-|title$|aria-|value$|max$)/;
  const store = () => R.gm('sm.');
  const text = (root, sel) => (root.querySelector(sel)?.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  const siteId = (href) => (String(href || '').match(/\/item\/view\/(\d+)/) || [])[1] || '';

  // ---------- разбор ----------
  // дети узла в виде деревьев; ссылка и прочая чужая обёртка заменяется своим содержимым
  function trees(from, depth = 0) {
    const out = [];
    for (const n of from.childNodes) {
      if (n.nodeType === 3) { if (n.textContent.trim()) out.push(n.textContent.slice(0, 200)); continue; }
      if (n.nodeType !== 1 || n.matches(DROP) || n.matches('.kp-watched') || depth > 6) continue;
      const inner = trees(n, depth + 1);
      if (!TAGS.has(n.localName)) { out.push(...inner); continue; }
      const attrs = {};
      for (const a of n.attributes) if (ATTR.test(a.name)) attrs[a.name] = a.value.slice(0, 200);
      out.push([n.localName, [...n.classList].filter((c) => CLASS.test(c)).join(' '), attrs, ...inner]);
    }
    return out.slice(0, 40);
  }
  // со своего сайта только путь: зеркало может смениться
  function picture(img) {
    const raw = img && (img.getAttribute('data-src') || img.getAttribute('src'));
    if (!raw) return '';
    try {
      const u = new URL(raw, location.origin);
      if (!/^https?:$/.test(u.protocol)) return /^data:image\//.test(u.href) ? u.href : '';
      return (u.origin === location.origin ? u.pathname + u.search : u.href).replace('/small/', '/medium/');
    } catch (e) { return ''; }
  }
  // row — строка lookup(): card — карточка из выдачи. Поиск отвечает списком строк; постер берём как есть
  function parse(row) {
    const src = row.card, poster = src.matches('a.kp-poster');
    const data = { id: row.id, t: row.names[0], s: row.names[1] || '', y: row.year || 0 };
    if (poster) {
      const pic = src.querySelector('.kp-poster-img');
      data.s = text(src, '.kp-poster-sub');
      data.p = picture(pic && pic.querySelector('img'));
      data.o = pic ? trees(pic) : [];
      return data;
    }
    data.p = picture(src.querySelector('.kp-item-row-poster img'));
    data.o = [];
    const flags = src.querySelector('.kp-flags');
    if (flags) data.o.push(['span', 'kp-poster-top', {}, ['span', 'kp-flags', {}, ...trees(flags)]]);
    const pills = [...src.querySelectorAll('.kp-item-row-rating .kp-rating-pill')].flatMap((p) => {
      const box = p.ownerDocument.createElement('div');   // trees берёт детей: копия в пустой обёртке того же чужого документа
      box.append(p.cloneNode(true));
      return trees(box);
    });
    if (pills.length) data.o.push(['span', 'kp-rating', {}, ...pills]);
    return data;
  }

  // ---------- хранилище ----------
  const read = () => { const o = store().GM_getValue('cards'); return o && typeof o === 'object' ? o : {}; };
  const kind = (v) => (v === 0 ? 'no' : v === 1 ? 'doubt' : 'found');
  const alive = (x) => Array.isArray(x) && Date.now() - x[0] < TTL[kind(x[1])];
  // { state: 'yes', data } | { state: 'no' } | { state: 'doubt' } | null — не спрашивали
  function get(kp) {
    const x = read()[kp];
    if (!alive(x)) return null;
    const k = kind(x[1]);
    if (k !== 'found') return { state: k };
    return /^\d+$/.test(x[1].id) && Array.isArray(x[1].o) ? { state: 'yes', data: x[1] } : null;
  }
  function put(kp, value) {
    const list = Object.entries({ ...read(), [kp]: [Date.now(), value] }).filter((e) => alive(e[1]));
    list.sort((a, b) => b[1][0] - a[1][0]);
    store().GM_setValue('cards', Object.fromEntries(list.slice(0, LIMIT)));
  }
  // длительность из строки выдачи — туда же, где её держит durations.js: тогда тег на постере виден сразу
  function keepLength(row, kp) {
    const m = /(?:^|[^\d:])(\d{1,2}):([0-5]\d):([0-5]\d)(?![\d:])/.exec(text(row.card, '.kp-item-row-meta'));
    const lengths = R.gm('dur.');
    if (!m || row.serial || lengths.GM_getValue('v2:' + row.id)) return;
    lengths.GM_setValue('v2:' + row.id, { t: 'movie', d: m[1] * 3600 + m[2] * 60 + +m[3], kp, imdb: null });
  }
  // ответ lookup()
  function keep(kp, r) {
    if (r.state === 'yes' && r.row.card) { keepLength(r.row, kp); put(kp, parse(r.row)); }
    else if (r.state === 'no') put(kp, 0);
    else if (r.state === 'doubt') put(kp, 1);
  }

  // ---------- карточка ----------
  // подписи под постером, как у сайта: полный текст ещё и в подсказке, строка его обрезает
  function caption(meta, title, sub) {
    for (const [cls, s] of [['kp-poster-title', title], ['kp-poster-sub', sub]]) {
      const line = el('span', cls, s);
      if (s) line.title = s;
      meta.append(line);
    }
  }
  // отметка этой вкладки после since (catalog-seen.js): [1 | 0, когда] или null
  function markOf(id, since = 0) {
    try {
      const v = JSON.parse(sessionStorage.getItem('kpr-seen'))[id];
      return v && v[1] >= since ? v : null;
    } catch (e) { return null; }
  }
  // «просмотрено»: свежий ответ сайта (fresh: [да, когда спросили]), иначе только память отметок
  function watched(id, fresh) {
    const mark = markOf(id, fresh ? fresh[1] : 0);
    if (mark) return !!mark[0];
    if (fresh) return !!fresh[0];
    const own = rikiMyFilms.raw().f[id];
    return !!own && own[5] === 1;
  }
  function node(tree) {
    if (typeof tree === 'string') return D.createTextNode(tree);
    const [tag, cls, attrs, ...kids] = tree;
    const n = D.createElement(TAGS.has(tag) ? tag : 'span');
    for (const c of String(cls).split(' ')) if (CLASS.test(c)) n.classList.add(c);
    for (const [name, value] of Object.entries(attrs || {})) if (ATTR.test(name)) n.setAttribute(name, value);
    n.append(...kids.map(node));
    return n;
  }
  function build(data, fresh) {
    const a = el('a', 'kp-poster'), pic = el('span', 'kp-poster-img'), meta = el('span', 'kp-poster-meta');
    a.href = '/item/view/' + data.id;
    // сайт год на карточке не пишет; нужен years.js и «Моим фильмам», когда отметят кнопкой на постере
    if (data.y) a.dataset.year = data.y;
    if (data.p) {
      const img = el('img');
      img.alt = '';
      img.decoding = 'async';
      img.src = data.p;
      pic.append(img);
    }
    pic.append(...data.o.map(node));
    if (watched(data.id, fresh)) {
      a.classList.add('is-watched');
      const mark = el('span', 'kp-watched');
      mark.append(el('i', 'bi bi-check-lg'));
      pic.append(mark);
    }
    caption(meta, data.t, data.s);
    a.append(pic, meta);
    return a;
  }

  // ---------- что добавляет экран ----------
  // длительность в минутах: с сайта, пока она известна, иначе из базы — не два разных числа об одном фильме
  function minutes(f) {
    const hit = get(f.kp), known = readSite()[f.kp];
    const id = (hit && hit.state === 'yes' && hit.data.id) || (known && known[1] && known[2]);
    const x = id && R.gm('dur.').GM_getValue('v2:' + id);
    return x && x.t === 'movie' && x.d ? Math.round(x.d / 60) : f.min;
  }
  // как родной a.kp-poster; без постера — название на плашке
  function fallback(f) {
    const a = el('a', 'kp-poster kpr-sim-card'), pic = el('span', 'kp-poster-img'), meta = el('span', 'kp-poster-meta'), img = posterImg();
    const name = f.ru || f.orig;
    filmLink(a, f);
    img.loading = 'lazy';
    img.src = posterSrc(f.kp);
    pic.append(el('span', 'kpr-sim-noimg', name), img);
    caption(meta, name, f.orig && f.orig !== name ? f.orig : '');
    if (f.rate) {
      const row = el('span', 'kp-rating'), pill = el('span', 'kp-rating-pill');
      pill.append(el('span', 'kp-mark kp-mark-imdb', 'IMDb'), f.rate.toFixed(1));
      row.append(pill);
      pic.append(row);
    }
    a.append(pic, meta);
    return a;
  }
  // на сайте его нет: пометка, а щелчок открывает Кинопоиск (o.href — ссылка экрана, её не трогаем)
  function miss(a, f, o) {
    const pic = a.querySelector('.kp-poster-img');
    if (!pic.querySelector('.kpr-sim-miss')) pic.append(el('span', 'kpr-sim-miss', 'нет на Kinopub'));
    if (o.href) return;
    newTab(a).href = kpPage(f.kp);
    a.title = 'Открыть на Кинопоиске';
  }
  // плашка на постере. Длительность из базы: видна сразу, а когда свою допишет durations.js, эта уйдёт (card.css)
  function putFlag(a, cls, text) {
    let flags = a.querySelector('.kp-flags');
    if (!flags) {
      const top = el('span', 'kp-poster-top');
      flags = el('span', 'kp-flags');
      top.append(flags);
      a.querySelector('.kp-poster-img').append(top);
    }
    flags.append(el('span', 'kp-rating-pill ' + cls, text));
  }
  const seasons = (s) => (s.mini ? 'мини-сериал' : s.seasons ? s.seasons + ' ' + plural(s.seasons, 'сезон', 'сезона', 'сезонов') : 'сериал');
  // o: menu — меню «⋯» знает номер Кинопоиска; href — ссылка вместо фильма; ready(a) — на каждую собранную карточку
  function dress(a, f, o) {
    // у сериала вместо длительности — число сезонов
    if (f.show) putFlag(a, 'kpr-card-seasons', seasons(f.show));
    else { const min = minutes(f); if (min) putFlag(a, 'kpr-card-len', rikiClock(min)); }
    // показывает его years.js; нужен и «Моим фильмам», и меню
    a.dataset.year = f.year;
    // годы сериала «2011–2019» (years.js) и пометка: это не фильм (меню, «Мои фильмы», кнопка «Просмотрено»)
    if (f.show) {
      a.dataset.kprSerial = '1';
      if (f.show.end > f.year) a.dataset.span = f.year + '–' + f.show.end;
    }
    if (o.menu) a.dataset.kprKp = f.kp;
    if (o.href) a.setAttribute('href', o.href);
    if (o.ready) o.ready(a, f);
    return a;
  }
  // плашки под карточкой: [[подпись, тема | null]]. Плашка темы ведёт на её страницу и лежит рядом с карточкой:
  // ссылку в ссылку не кладут. link(подпись, адрес) — своя ссылка экрана
  function chips(list, link, kind) {
    const row = el('div', 'kpr-sim-chips');
    for (const [text, theme] of list) {
      let chip;
      const hash = () => baseHash(kind ? { theme, kind } : { theme });
      if (!theme || !R.val('filmbase')) chip = el('span', 'kpr-sim-chip', String(text));
      else if (link) chip = link(String(text), hash());
      else {
        chip = el('a', 'kpr-sim-chip', String(text));
        chip.href = hash();
        R.sheets.link(chip, chip.getAttribute('href'));
      }
      // длинная причина переносится, а не обрезается
      if (String(text).length > 28) chip.classList.add('kpr-sim-chip--wrap');
      row.append(chip);
    }
    return row;
  }

  // ---------- замена запасной на настоящую: очередь к сайту одна на страницу ----------
  const line = [], boxes = new WeakMap();   // line: коробки по порядку; boxes: коробка -> { f, o, d: колода }
  let running = false, shut = false;        // shut: сайт отказал, до следующей страницы не спрашиваем
  D.addEventListener('kp-softnav:load', () => { shut = false; });
  // картинка грузится до замены: постер не мигает
  const loaded = (node) => {
    const img = node.querySelector('img');
    if (!img) return null;
    return Promise.race([img.decode().catch(() => {}), new Promise((ok) => setTimeout(ok, 4000))]);
  };
  const stale = (box) => { const { d } = boxes.get(box); return d.ctl.signal.aborted || (!!d.see && !d.inView.has(box)); };
  const unline = (box) => { const at = line.indexOf(box); if (at >= 0) line.splice(at, 1); };
  async function swap(box) {
    const { f, o, d } = boxes.get(box);
    await calm();
    await idle();
    if (stale(box)) return;
    const at = Date.now();
    let r;
    try {
      r = await rikiMyFilms.find(f, d.ctl.signal);
    } catch (e) {
      if ([429, 403, 302].includes(e && e.status)) { shut = true; line.length = 0; }
      delete box.dataset.kprAsk;
      console.info('[Kinopub: карточки] поиск на сайте:', e && e.message);
      return;
    }
    if (d.ctl.signal.aborted) return;
    if (r.state === 'later') {   // пошло видео: вернёмся к этой же карточке
      await new Promise((ok) => setTimeout(ok, 500));
      if (!stale(box) && !line.includes(box)) line.unshift(box);
      return;
    }
    delete box.dataset.kprAsk;
    if (r.state === 'no') { miss(box.querySelector('a.kp-poster'), f, o); return; }
    const hit = r.state === 'yes' && get(f.kp);
    if (!hit || hit.state !== 'yes' || (o.taken && o.taken(hit.data.id, box))) return;
    const node = dress(build(hit.data, r.row && [r.row.seen, at]), f, o);
    await loaded(node);
    if (d.ctl.signal.aborted || !box.isConnected) return;
    const old = box.querySelector('a.kp-poster'), focused = old.contains(D.activeElement);
    old.replaceWith(node);
    if (focused) node.focus({ preventScroll: true });
  }
  async function run() {
    if (running) return;
    running = true;
    try {
      while (line.length && !shut) {
        const box = line.shift();
        // без kprAsk ответ уже есть: коробка ушла с экрана и вернулась, пока о ней спрашивали
        if (box.dataset.kprAsk && box.isConnected && !box.hasAttribute('data-riki-hide')) await swap(box);
      }
    } finally { running = false; }
  }
  // колода — карточки одного экрана или ряда. options — как у dress, и ещё: visible — спрашивать только о видимых
  // (иначе обо всех добавленных по go()); taken(id, box) — такая уже стоит (box — null, пока не добавлена)
  function deck(options = {}) {
    const d = { ctl: new AbortController(), inView: new Set(), waiting: [], see: null };
    const push = (box) => { if (box.dataset.kprAsk && !shut && !line.includes(box)) line.push(box); };
    if (options.visible) {
      d.see = new IntersectionObserver((list) => {
        for (const x of list) {
          if (x.isIntersecting) { d.inView.add(x.target); push(x.target); } else { d.inView.delete(x.target); unline(x.target); }
        }
        run();
      }, { rootMargin: '100px 0px' });
    }
    // коробка с карточкой или null — такая уже стоит. own — что у этой одной карточки своё
    function add(f, own) {
      const o = { ...options, ...own };
      const box = el('div', 'kpr-sim-item'), hit = get(f.kp), known = readSite()[f.kp];
      let a;
      if (hit && hit.state === 'yes') {
        if (o.taken && o.taken(hit.data.id, null)) return null;
        a = dress(build(hit.data), f, o);
        const img = a.querySelector('img');
        if (img) img.loading = 'lazy';
      } else {
        a = dress(fallback(f), f, o);
        if ((hit && hit.state === 'no') || (known && !known[1])) miss(a, f, o);
        else if (!hit) {
          box.dataset.kprAsk = '1';
          boxes.set(box, { f, o, d });
          if (d.see) d.see.observe(box); else d.waiting.push(box);
        }
      }
      box.append(a);
      return box;
    }
    // пора спрашивать обо всём добавленном (колода без visible)
    function go() {
      for (const box of d.waiting.splice(0)) push(box);
      run();
    }
    function stop() {
      d.ctl.abort();
      if (d.see) d.see.disconnect();
      for (let i = line.length - 1; i >= 0; i--) if (boxes.get(line[i]).d === d) line.splice(i, 1);
    }
    return { add, go, stop };
  }
  return { get, keep, siteId, deck, chips, minutes };
})();

(function () {
  'use strict';

  // ---------- страница фильма ----------
  // только по номеру: по названию ответ базы неуверенный. Ссылка в комментарии может вести на любой фильм — не берём
  function pageKp(main) {
    const links = [...main.querySelectorAll('a[href*="kinopoisk.ru/film/"], a[href*="kinopoisk.ru/series/"]')];
    const link = links.find((a) => a.closest('.kp-dl')) || links.find((a) => !a.closest('[class*="comment" i], [id*="comment" i]'));
    const num = link && link.getAttribute('href').match(/kinopoisk\.ru\/(?:film|series)\/(\d+)/);
    return num ? +num[1] : 0;
  }
  // сериалу — похожие сериалы. Его узнаём по сезонам на странице или в списке серий плеера
  const serial = (main) => !!main.querySelector('.kp-seasons, .kp-episode, .kp-episode-grid')
    || [...main.querySelectorAll('script')].some((s) => /PLAYER_(PLAYLIST|SEASONS)\b[\s\S]*?"season"\s*:\s*"?[1-9]/.test(s.textContent));
  // родной блок похожих: заголовок «Похожие» и первая за ним лента или сетка постеров
  function nativeBlock(main) {
    const heads = [...main.querySelectorAll('h1, h2, h3, h4, h5, h6, .kp-section-title')]
      .filter((h) => !h.closest('.player-shell, media-player, .up-root, .kp-page-head'));
    const after = (a, b) => !!(a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);
    const lists = [...main.querySelectorAll('.kp-strip-track, .kp-grid')];
    // «похож» может стоять и в чужом заголовке: берём первый, за которым есть карточки
    for (let at = 0; at < heads.length; at++) {
      if (!/похож/i.test(heads[at].textContent)) continue;
      const next = heads.slice(at + 1).find((h) => !heads[at].contains(h));
      const list = lists.find((x) => after(heads[at], x) && (!next || after(x, next)) && x.querySelector(':scope > a.kp-poster'));
      if (list) return { head: heads[at], list, strip: list.classList.contains('kp-strip-track') };
    }
    return null;
  }
  // карточка сайта по названию и подзаголовку: оригинал и год, если они есть
  function seen(title, sub) {
    const year = (title + ' ' + sub).match(/(?:\(|^|·\s*)((?:19|20)\d\d)(?=\)|$|\s*·)/);
    return { names: new Set([title, sub].flatMap((s) => s.split(' / ')).map(norm).filter(Boolean)), orig: norm(sub), year: year ? +year[1] : 0 };
  }
  function same(c, f) {
    const ru = norm(f.ru), orig = norm(f.orig);
    return (!c.year || Math.abs(c.year - f.year) <= 1)
      && ((!!orig && c.names.has(orig)) || (!!ru && c.names.has(ru) && (!orig || !c.orig || c.orig === orig)));
  }
  // то, что уже стоит в родном блоке
  const shownThere = (list) => [...list.querySelectorAll('a.kp-poster')].map((c) => {
    const text = (s) => c.querySelector(s)?.textContent.trim() || '';
    return seen(text('.kp-poster-title'), text('.kp-poster-sub'));
  });
  // «Неинтересно» (кладбище модуля catalog). Запись, подходящая сразу двум фильмам списка, неоднозначна: не прячем
  function buried(items) {
    const out = new Set();
    if (!R.val('bury')) return out;
    const cat = R.gm('cat.');
    for (const k of cat.GM_listValues()) {
      if (!k.startsWith('g.')) continue;
      const x = cat.GM_getValue(k);
      if (!x || x.off || !x.title) continue;
      const card = seen(String(x.title), String(x.sub || '')), hit = items.filter((f) => same(card, f));
      if (hit.length === 1) out.add(hit[0]);
    }
    return out;
  }

  const STEP = 3, EXTRA = 2 * STEP;   // STEP: сколько карточек за раз в ленте; EXTRA: сколько за страницу добираем вместо скрытых и повторных
  let on = R.val('similar'), job = null;
  const LINK_WHY = ['Читатели Википедии переходят отсюда', null];

  function stop() {
    if (!job) return;
    job.deck.stop();
    for (const o of [job.watch, job.size, job.see, job.gone]) if (o) o.disconnect();
    for (const n of job.added) n.remove();
    job = null;
  }

  // карточка и очередь к сайту — site-cards.js; здесь только плашки под ней. null — такая уже стоит
  function item(j, f) {
    const box = j.deck.add(f);
    // f.linked — связь по читателям Википедии: своя подпись вместо второй причины (или единственная)
    if (box) box.append(rikiSiteCards.chips(f.linked ? [...f.chips.slice(0, 1), LINK_WHY] : f.chips, undefined, j.kind));
    return box;
  }

  function render(j, data) {
    const block = j.block;
    const there = block ? shownThere(block.list) : [];
    const items = data.items.filter((f) => f && Number.isInteger(f.kp)), dead = buried(items);
    const list = items.filter((f) => !dead.has(f) && !there.some((c) => same(c, f)));
    if (!list.length) return;
    style();
    let host = block && block.list;
    if (!block) {   // родного блока нет: такой же свой внизу страницы
      const section = el('section', 'kp-section kpr-sim-own');
      host = el('div', 'kp-grid');
      section.append(el('h2', 'kp-section-title', 'Ещё из нашей базы'), host);
      (j.main.querySelector('.kp-page') || j.main).append(section);
      j.added.push(section);
    }
    host.classList.add('kpr-sim-host');
    const sep = el('div', 'kpr-sim-sep'), more = el('div', 'kpr-sim-more'), btn = el('button', 'btn btn-secondary', 'Показать ещё');
    sep.setAttribute('role', 'separator');
    sep.title = 'Открытая база Wikidata. Не все фильмы есть на Kinopub';
    sep.append(el('span', '', 'Ещё из нашей базы'));
    // входы в раздел от этого фильма: в ленте стоят столбиком после разделителя, в сетке — в его строке
    let tools = null;
    if (R.val('filmbase')) {
      tools = el('div', 'kpr-sim-tools');
      const like = ['Как этот, но…', baseHash(j.kind ? { tool: 'like', kp: j.kp, kind: j.kind } : { tool: 'like', kp: j.kp })];
      // карта кино только про фильмы
      for (const [text, hash] of j.kind ? [like] : [['На карте', baseHash([['map', ''], ['film', j.kp]])], like]) {
        const but = el('a', 'kpr-sim-but', text);
        but.href = hash;
        R.sheets.link(but, but.getAttribute('href'));
        tools.append(but);
      }
      if (!block || !block.strip) sep.append(tools);
    }
    btn.type = 'button';
    more.append(btn);
    let shown = 0, extra = 0;
    // в сетке добавляем целыми рядами, чтобы справа не было дыры
    const step = () => {
      if (block && block.strip) return STEP;
      const cols = getComputedStyle(host).gridTemplateColumns.split(' ').length;
      return cols * Math.ceil(STEP / cols);
    };
    const grow = (n = step()) => {
      const items = [];
      while (items.length < n && shown < list.length) {
        const x = item(j, list[shown++]);
        if (x) items.push(x);
      }
      for (const x of items) host.insertBefore(x, more.parentNode === host ? more : null);
      j.added.push(...items);
      if (shown >= list.length) more.remove();
      // ui.js пересчитывает стрелки ленты по прокрутке
      if (block && block.strip) host.dispatchEvent(new Event('scroll'));
      if (j.near) j.deck.go();
      return items;
    };
    // вместо скрытой («Неинтересно») или повторной — следующая из списка, чтобы ряд не пустел
    j.refill = () => { if (extra < EXTRA && shown < list.length) { extra++; grow(1); } };
    const counted = new WeakSet();
    j.gone = new MutationObserver((records) => {
      for (const { target } of records) {
        if (!target.classList.contains('kpr-sim-item') || !target.hasAttribute('data-riki-hide') || counted.has(target)) continue;
        counted.add(target);
        j.refill();
      }
    });
    j.gone.observe(host, { subtree: true, attributes: true, attributeFilter: ['data-riki-hide'] });
    if (block) { host.append(sep); j.added.push(sep); }
    if (tools && block && block.strip) { host.append(tools); j.added.push(tools); }
    host.append(more);
    j.added.push(more);
    grow();
    // запросы к сайту — только когда ряд рядом с экраном
    j.see = new IntersectionObserver((seenNow) => {
      if (!seenNow.some((x) => x.isIntersecting)) return;
      j.see.disconnect();
      j.near = true;
      j.deck.go();
    }, { rootMargin: '800px 0px' });
    j.see.observe(block && !block.strip ? sep : host);   // в чужой сетке — по разделителю; своя сетка и лента — целиком
    btn.addEventListener('click', (e) => {
      if (!e.isTrusted) return;
      const first = grow()[0];
      if (first && !e.detail) first.querySelector('a').focus({ preventScroll: true });   // с клавиатуры — на первую новую
    });
    // в ленте ширину карточке задают правила сайта по её классу; нашей обёртке — ту же
    const natives = block && block.strip ? [...block.list.querySelectorAll(':scope > a.kp-poster')] : [];
    if (natives.length) {
      // первая видимая: «Неинтересно» прячет карточки, в том числе уже после отрисовки
      const fit = () => {
        const shownCard = natives.find((c) => c.offsetWidth > 0);
        if (shownCard) host.style.setProperty('--kpr-w', shownCard.offsetWidth + 'px');
      };
      j.size = new ResizeObserver(fit);
      for (const c of natives) j.size.observe(c);
      fit();
      host.dispatchEvent(new Event('scroll'));
    }
  }

  // ждём, пока человек долистает до блока
  function near(j) {
    let target = j.block && j.block.head;
    if (!target) {
      target = el('div', 'kpr-sim-mark');
      target.style.height = '1px';
      (j.main.querySelector('.kp-page') || j.main).append(target);
      j.added.push(target);
    }
    return new Promise((ok) => {
      j.watch = new IntersectionObserver((list) => { if (list.some((x) => x.isIntersecting)) { j.watch.disconnect(); ok(); } }, { rootMargin: '800px 0px' });
      j.watch.observe(target);
    });
  }

  async function page() {
    const main = D.querySelector('main#content');
    if (!on || job || !main || !FILM_PAGE.test(location.pathname)) return;
    const kp = pageKp(main);
    if (!kp) return;
    const kind = serial(main) ? 'series' : '';
    const block = nativeBlock(main);
    // ids: номера на сайте, которые повторять незачем — открытый фильм и родные похожие
    const ids = new Set([location.pathname, ...[...(block ? block.list.querySelectorAll('a.kp-poster') : [])].map((a) => a.getAttribute('href'))].map(rikiSiteCards.siteId));
    const j = job = { main, kp, kind, block, added: [], ids };
    // это сам открытый фильм или уже стоит рядом: коробку, что уже на странице, убираем и берём следующую
    j.deck = rikiSiteCards.deck({
      taken(id, box) {
        if (!ids.has(id)) { ids.add(id); return false; }
        if (box) { box.remove(); j.refill(); }
        return true;
      },
    });
    try {
      let data = await db.result(kp);
      if (!fresh(data, await markKey()) || !Array.isArray(data.items)) {
        await near(j);
        await calm();
        await idle();
        if (job !== j) return;
        data = await compute(kp, kind || 'film');
      }
      if (job === j) render(j, data);
    } catch (e) { console.info('[Kinopub: похожие]', e.message || e); }   // нет сети или базы: страница остаётся как была
  }

  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', page, { once: true }); else page();
  D.addEventListener('kp-softnav:before', stop);
  D.addEventListener('kp-softnav:load', page);
  R.on('similar', (v) => { on = v; stop(); page(); });
  R.on('filmbase', () => { stop(); page(); });
  cut.on(() => { stop(); page(); });
})();


// ---------- файлы карты: из сети раз в неделю, лежат в IndexedDB ----------
const rikiMapFiles = () => {
  const WEEK = 7 * 864e5;
  let open = null;
  const idb = () => open || (open = new Promise((ok, fail) => {
    const r = indexedDB.open('riki-filmmap', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('files');
    r.onsuccess = () => ok(r.result);
    r.onerror = () => { open = null; fail(r.error); };
  }));
  const run = (mode, f) => idb().then((d) => new Promise((ok, fail) => {
    const t = d.transaction('files', mode), r = f(t.objectStore('files'));
    t.oncomplete = () => ok(r.result);
    t.onerror = t.onabort = () => fail(t.error);
  }));
  const download = (name, type, limit) => new Promise((ok, fail) => {
    const bad = (why) => fail(new Error(name + ': ' + why));
    const xhr = typeof rikiXhr === 'function' ? rikiXhr : GM_xmlhttpRequest;
    xhr({
      method: 'GET', url: db.base + name, responseType: type, anonymous: true, timeout: 90000,
      onload: (r) => {
        const x = r.response, size = x && (x.byteLength === undefined ? x.length : x.byteLength);
        if (r.status !== 200) bad('ответ ' + r.status); else if (!size || size > limit) bad('размер'); else ok(x);
      },
      onerror: () => bad('сеть'), ontimeout: () => bad('время вышло'), onabort: () => bad('прервано'),
    });
  });
  const fresh = async () => {
    await calm();
    const bin = await download('map.bin', 'arraybuffer', 2e6), labels = await download('map-labels.json', 'text', 1e6);
    const value = { bin, labels, checked: Date.now() };
    rikiMapParse(value.bin, value.labels);   // негодное в кэш не кладём
    try { await run('readwrite', (s) => s.put(value, 'map')); } catch (e) { /* без кэша скачаем ещё раз *∕ }
    return value;
  };
  return {
    async get() {
      let hit = null;
      try { hit = await run('readonly', (s) => s.get('map')); } catch (e) { /* без кэша *∕ }
      if (hit && hit.bin) {
        try {
          const r = rikiMapParse(hit.bin, hit.labels);
          if (Date.now() - hit.checked > WEEK) fresh().catch(() => {});
          return r;
        } catch (e) { console.info('[Kinopub: карта] кэш негоден:', e.message); }
      }
      const v = await fresh();
      return rikiMapParse(v.bin, v.labels);
    },
  };
};

function rikiMapParse(buf, labelsText) {
  const need = (c, what) => { if (!c) throw new Error('карта: ' + what); };
  const u8 = new Uint8Array(buf), v = new DataView(buf);
  need(u8.length > 24 && String.fromCharCode(...u8.subarray(0, 4)) === 'RKMP' && v.getUint16(4, true) === 1, 'не тот файл');
  const n = v.getUint32(8, true);
  need(n >= 1000 && n <= 100000, 'подозрительное число фильмов');
  const kp = new Int32Array(n);
  let p = 24, prev = 0;
  for (let i = 0; i < n; i++) {
    let s = 0, shift = 1, b;
    do { need(p < u8.length && shift < 3e9, 'обрыв'); b = u8[p++]; s += (b & 127) * shift; shift *= 128; } while (b & 128);
    prev += s;
    need(prev <= 2147483647, 'номер');
    kp[i] = prev;
  }
  p += p % 2;
  const half = Math.ceil(n / 2), quarter = Math.ceil(n / 4);
  need(u8.length >= p + 4 * n + half + quarter, 'обрыв');
  const x = new Float32Array(n), y = new Float32Array(n), group = new Uint8Array(n), conf = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    x[i] = v.getUint16(p + 2 * i, true) / 65535;
    y[i] = v.getUint16(p + 2 * n + 2 * i, true) / 65535;
    group[i] = Math.min(8, (u8[p + 4 * n + (i >> 1)] >> (4 * (i & 1))) & 15);
    conf[i] = (u8[p + 4 * n + half + (i >> 2)] >> (2 * (i & 3))) & 3;
  }
  const j = JSON.parse(labelsText);
  need(j && j.v === 1 && Array.isArray(j.l) && j.l.length <= 3000 && Array.isArray(j.groups) && j.groups.length <= 16, 'подписи');
  const labels = j.l.filter((l) => Array.isArray(l) && (l[0] === 1 || l[0] === 2 || l[0] === 3) && l[1] >= 0 && l[1] <= 1 && l[2] >= 0 && l[2] <= 1
    && typeof l[3] === 'string' && l[3].length <= 80).map((l) => ({ level: l[0], x: l[1], y: l[2], text: l[3], score: +l[4] || 0 }))
    .sort((a, b) => a.level - b.level || b.score - a.score);
  return { n, kp, x, y, group, conf, labels, groups: j.groups.slice(0, 9).map((g) => String(g).slice(0, 40)) };
}

// ---------- полотно ----------
const MAP_COLORS = {
  dark: ['#a39c8e', '#e8c65c', '#e57fba', '#459ce6', '#ff6a2b', '#72d3ff', '#f5a623', '#1fc291', '#b995ff'],
  light: ['#8b857a', '#94700f', '#c2568f', '#1267b0', '#cf4307', '#1c8cc4', '#b97600', '#008560', '#7446c9'],
};
const MAP_MAX = 120, MAP_POSTERS = 14, MAP_CARDS = 80;
const MAP_WIDE = .64;   // высота поля в долях ширины: так раскладывает tools/filmdb/map.py, по середине квадрата

const rikiFilmMap = (opt) => {
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const root = el('div', 'kpr-map'), layer = el('div', 'kpr-map-posters'), over = el('canvas', 'kpr-map-labels');
  const hit = newTab(el('a', 'kpr-map-hit')), tip = newTab(el('a', 'kpr-map-tip')), top = el('div', 'kpr-map-top');
  const tools = el('div', 'kpr-map-tools'), legend = el('div', 'kpr-map-legend'), note = el('div', 'kpr-map-note');
  const stage = el('div', 'kpr-map-stage'), foot = el('div', 'kpr-map-foot'), years = el('div', 'kpr-map-years');
  const bars = el('canvas', 'kpr-map-bars'), spanText = el('output', 'kpr-map-span'), ends = [el('input'), el('input')];
  stage.tabIndex = 0;
  stage.setAttribute('role', 'application');
  stage.setAttribute('aria-label', 'Карта фильмов: прокрутка, щипок, + и − меняют масштаб, перетаскивание и стрелки двигают, 0 показывает всё');
  hit.draggable = false;
  hit.tabIndex = -1;
  hit.setAttribute('aria-hidden', 'true');
  tip.hidden = hit.hidden = true;
  stage.append(layer, over, hit);
  ends.forEach((e, i) => {
    e.type = 'range';
    e.setAttribute('aria-label', i ? 'Годы на карте: по' : 'Годы на карте: с');
  });
  const track = el('div', 'kpr-map-track');
  track.append(bars, ...ends);
  years.append(spanText, track);
  years.hidden = true;
  foot.append(legend, years, tools);
  root.append(stage, top, foot, tip, note);

  let data = null, m = null;           // m — фильмы на карте: по возрастанию известности, чтобы известные были сверху
  let gl = null, glc = null, prog = null, loc = null, buffers = [], two = null;
  let w = 0, h = 0, dpr = 1, fit = 1, frame = 0, dead = false, dark = true, bg = [0, 0, 0], text = '#fff';
  const view = { x: .5, y: .5, z: 1 };
  let lit = null, litCount = 0, pinned = -1, hover = -1, hoverAt = [0, 0];
  let fly = null, glide = null, settle = 0, moving = false;
  const names = new Map(), asking = new Set(), cards = new Map(), spare = new Map(), noPoster = new Set();
  let shown = [];                      // постеры на экране: [номер, x, y, w, h]
  let grid = null, lostTimer = 0;
  // keep: кто вообще на карте (отсечка и шкала лет); vis: по паре «было, стало» для плавной смены; mark: 1 выбран, 2 просмотрен
  let passed = null, keep = null, vis = null, mark = null, gone = 0, seenIds = new Set(), fadeFrom = 0;
  let span = [0, 0], yearLo = 1920, yearHi = 2000, labelOk = null;
  const FADE = 260;

  const G = 160;
  const scale = () => fit * view.z;    // пикселей CSS на единицу карты
  const toScreen = (x, y) => [(x - view.x) * scale() + w / 2, (y - view.y) * scale() + h / 2];
  const toWorld = (sx, sy) => [(sx - w / 2) / scale() + view.x, (sy - h / 2) / scale() + view.y];
  const clampView = () => {
    view.z = Math.min(MAP_MAX, Math.max(.8, view.z));
    view.x = Math.min(1.05, Math.max(-.05, view.x));
    view.y = Math.min(1.05, Math.max(-.05, view.y));
  };
  const small = () => Math.min(1, Math.max(.45, fit / 1000));   // на узком экране точки и свечение мельче, иначе всё слипается
  const dot = () => Math.min(13, Math.max(1.7, 2 * Math.pow(view.z, .46))) * (view.z > 4 ? 1 : small());
  const diameter = (i) => dot() * (.7 + 1.3 * m.f[i] * m.f[i]);

  // ---------- данные ----------
  function build(d, films) {
    const order = [];
    for (let i = 0; i < d.n; i++) if (films.year[i]) order.push(i);
    order.sort((a, b) => films.fame[a] - films.fame[b]);
    const n = order.length, top_ = films.fame[order[n - 1]] || 1, low = films.fame[order[0]] || 1;
    m = { n, kp: new Int32Array(n), x: new Float32Array(n), y: new Float32Array(n), group: new Uint8Array(n), conf: new Uint8Array(n), f: new Float32Array(n), at: new Map(),
      year: new Uint16Array(n), min: new Uint16Array(n), land: new Uint16Array(n), lands: films.lands, rate: new Float32Array(n), votes: new Uint32Array(n) };
    keep = new Uint8Array(n).fill(1);
    vis = new Uint8Array(2 * n).fill(1);
    mark = new Uint8Array(n);
    order.forEach((i, k) => {
      m.kp[k] = d.kp[i]; m.x[k] = d.x[i]; m.y[k] = d.y[i]; m.group[k] = d.group[i]; m.conf[k] = d.conf[i];
      m.year[k] = films.year[i]; m.min[k] = films.min[i]; m.land[k] = films.land[i];
      if (films.rate) { m.rate[k] = films.rate[i]; m.votes[k] = films.votes[i]; }
      if (seenIds.has(d.kp[i])) mark[k] = 2;
      m.f[k] = Math.log(Math.max(films.fame[i], 1) / low) / Math.log(Math.max(top_ / low, 2));
      m.at.set(d.kp[i], k);
    });
    // сетка для поиска под курсором и видимого: номера по клеткам
    const cell = (k) => Math.min(G - 1, Math.floor(m.y[k] * G)) * G + Math.min(G - 1, Math.floor(m.x[k] * G));
    const start = new Int32Array(G * G + 1), items = new Int32Array(n);
    for (let k = 0; k < n; k++) start[cell(k) + 1]++;
    for (let c = 0; c < G * G; c++) start[c + 1] += start[c];
    const next = start.slice(0, G * G);
    for (let k = 0; k < n; k++) items[next[cell(k)]++] = k;
    grid = { start, items };
    // шкала лет: редкий хвост старых фильмов сложен в первый столбик
    const all = [...m.year].sort((a, b) => a - b);
    yearLo = Math.floor(all[Math.floor(n * .01)] / 10) * 10;
    yearHi = all[n - 1];
  }

  // ---------- кто на карте ----------
  function recut() {
    if (!m) return;
    const f = { kp: 0, year: 0, min: 0, countries: null };
    passed = new Uint8Array(m.n);
    for (let k = 0; k < m.n; k++) {
      f.kp = m.kp[k]; f.year = m.year[k]; f.min = m.min[k]; f.countries = m.lands[m.land[k]];
      f.rate = m.rate[k]; f.votes = m.votes[k];
      passed[k] = cut.passes(f) ? 1 : 0;   // общая отсечка: `cut` из films.js
    }
    refilter();
  }
  // отсечка и шкала → keep; перемену показывает шейдер: было → стало
  function refilter() {
    if (!m) return;
    const [a, b] = span;
    let changed = false;
    gone = 0;
    for (let k = 0; k < m.n; k++) {
      const v = passed[k] && (!a || m.year[k] >= a) && (!b || m.year[k] <= b) ? 1 : 0;
      vis[2 * k] = keep[k];
      vis[2 * k + 1] = v;
      if (v !== keep[k]) changed = true;
      keep[k] = v;
      if (!v) gone++;
    }
    labelOk = null;
    if (hover >= 0 && !keep[hover]) hideTip();
    if (changed) {
      fadeFrom = reduce.matches ? 0 : performance.now();
      upload(1, vis);
    }
    drawBars();
    request();
  }
  function upload(i, array) {
    if (!gl || gl.isContextLost()) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffers[i]);
    gl.bufferData(gl.ARRAY_BUFFER, array, gl.DYNAMIC_DRAW);
  }
  // остров подписан, пока от него что-то осталось: три фильма и двадцатая часть (при выбранном — хоть один выбранный)
  function labelStays(l) {
    if (!lit && !gone) return true;
    const r = [0, .05, .025, .01][l.level];
    let all = 0, left = 0, own = 0;
    within(l.x - r, l.y - r, l.x + r, l.y + r, (k) => { all++; if (keep[k]) { left++; if (!lit || lit[k]) own++; } });
    return own > 0 && (!gone || (left >= 3 && left >= all * .05));
  }

  // ---------- шкала лет ----------
  const spanOf = () => {
    let [a, b] = ends.map((e) => +e.value);
    if (a > b) [a, b] = [b, a];
    return [a > yearLo ? a : 0, b < yearHi ? b : 0];
  };
  function paintSpan() {
    const [a, b] = span;
    spanText.textContent = !a && !b ? 'Все годы' : a && b ? (a === b ? String(a) : a + '–' + b) : a ? 'С ' + a : 'По ' + b;
    years.classList.toggle('on', !!(a || b));
  }
  function setSpan(a, b) {
    span = [a, b];
    ends[0].value = a || yearLo;
    ends[1].value = b || yearHi;
    paintSpan();
    refilter();
  }
  function drawBars() {
    if (!m || !passed) return;
    const bw = bars.clientWidth, bh = bars.clientHeight;
    if (!bw) return;
    bars.width = Math.round(bw * dpr);
    bars.height = Math.round(bh * dpr);
    const n = yearHi - yearLo + 1, count = new Uint32Array(n);
    for (let k = 0; k < m.n; k++) if (passed[k] && (!lit || lit[k])) count[Math.max(0, m.year[k] - yearLo)]++;
    let top_ = 1;
    for (const c of count) if (c > top_) top_ = c;
    const ctx = bars.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, bw, bh);
    ctx.fillStyle = text;
    // края столбиков совпадают с центрами ручек (ручка 14 px)
    const step = (bw - 14) / Math.max(n - 1, 1);
    for (let i = 0; i < n; i++) {
      if (!count[i]) continue;
      const year = yearLo + i, inside = (!span[0] || year >= span[0]) && (!span[1] || year <= span[1]);
      const h_ = Math.max(1, Math.sqrt(count[i] / top_) * bh);
      ctx.globalAlpha = inside ? .75 : .18;
      ctx.fillRect(7 + i * step - step * .4, bh - h_, Math.max(1, step * .8), h_);
    }
    ctx.globalAlpha = 1;
  }
  function startYears() {
    for (const e of ends) { e.min = yearLo; e.max = yearHi; e.step = 1; }
    ends[0].value = yearLo;
    ends[1].value = yearHi;
    years.hidden = false;
    paintSpan();
  }
  ends.forEach((e) => {
    e.addEventListener('input', () => { span = spanOf(); paintSpan(); refilter(); });
    e.addEventListener('change', () => opt.onSpan(span[0] || span[1] ? (span[0] || '') + '-' + (span[1] || '') : ''));
  });
  // номера фильмов в прямоугольнике карты
  function within(x0, y0, x1, y1, run) {
    const c = (v) => Math.min(G - 1, Math.max(0, Math.floor(v * G)));
    for (let j = c(y0); j <= c(y1); j++) {
      for (let i = c(x0); i <= c(x1); i++) {
        for (let p = grid.start[j * G + i]; p < grid.start[j * G + i + 1]; p++) {
          const k = grid.items[p];
          if (m.x[k] >= x0 && m.x[k] <= x1 && m.y[k] >= y0 && m.y[k] <= y1) run(k);
        }
      }
    }
  }
  const visibleSet = (pad) => {
    const [x0, y0] = toWorld(-pad, -pad), [x1, y1] = toWorld(w + pad, h + pad), out = [];
    within(x0, y0, x1, y1, (k) => { if (keep[k] && (!lit || lit[k])) out.push(k); });
    return out.sort((a, b) => b - a);   // известные первыми
  };
  // названия и темы спрашиваем пачками и помним
  function want(list) {
    const ask = list.filter((k) => !names.has(k) && !asking.has(k)).slice(0, 200);
    if (!ask.length) return;
    for (const k of ask) asking.add(k);
    opt.peek(ask.map((k) => m.kp[k])).then((r) => {
      if (dead) return;
      r.forEach((f, i) => { if (f) names.set(ask[i], f); });
      for (const k of ask) asking.delete(k);
      request();
      if (hover >= 0 && ask.includes(hover)) showTip(hover);
    }, () => { for (const k of ask) asking.delete(k); });
  }

  // ---------- WebGL ----------
  const VS = `#version 300 es
in vec2 a_pos; in vec3 a_info; in vec2 a_vis; in float a_mark;
uniform vec2 u_center, u_half; uniform float u_scale, u_d, u_pass, u_filter, u_dpr, u_glow, u_small, u_t;
uniform vec3 u_colors[9]; uniform vec3 u_bg;
out vec4 v_color; out float v_size, v_seen;
void main() {
  float vis = mix(a_vis.x, a_vis.y, u_t);
  float on = u_filter > 0.5 ? mod(a_mark, 2.0) : 1.0;
  float seen = a_mark > 1.5 && on > 0.5 ? 1.0 : 0.0;
  float f = a_info.y / 255.0;
  float d = u_d * (0.7 + 1.3 * f * f) * u_dpr;
  vec3 c = u_colors[int(a_info.x)];
  float a = a_info.z > 1.5 ? 0.95 : 0.78;
  vec2 p = (a_pos - u_center) * u_scale / u_half;
  bool mine = u_filter < 0.5 || (u_pass > 0.5) == (on > 0.5);
  if (on < 0.5) { c = mix(c, u_bg, 0.45); a = 0.32; d *= 0.85; }
  else if (u_filter > 0.5) { d = d * 1.25 + 1.5 * u_dpr; a = 1.0; }
  if (u_glow > 0.5) { d = (d * 3.5 + 6.0 * u_dpr) * u_small; a = on > 0.5 ? 0.045 * u_small * u_small : 0.0; seen = 0.0; }
  else if (seen > 0.5) { d = max(d * 1.8, d + 5.0 * u_dpr); a = 1.0; }
  d *= 0.4 + 0.6 * vis; a *= vis;
  v_color = vec4(c * a, a); v_size = d; v_seen = seen;
  gl_Position = vec4(mine && vis > 0.01 ? vec2(p.x, -p.y) : vec2(4.0), 0.0, 1.0);
  gl_PointSize = d;
}`;
  const FS = `#version 300 es
precision mediump float;
in vec4 v_color; in float v_size, v_seen; uniform highp float u_glow; uniform vec3 u_ink; out vec4 o;
void main() {
  float r = length(gl_PointCoord - 0.5) * v_size;
  float a = u_glow > 0.5 ? max(0.0, 1.0 - r / (0.5 * v_size)) : clamp(0.5 * v_size - r, 0.0, 1.0);
  // просмотренный — точка в кольце цвета текста
  bool ring = v_seen > 0.5 && r > 0.5 * v_size - max(1.6, 0.2 * v_size);
  o = (ring ? vec4(u_ink * v_color.a, v_color.a) : v_color) * a;
}`;
  function startGl() {
    glc = el('canvas', 'kpr-map-points');
    gl = glc.getContext('webgl2', { antialias: false, alpha: true, powerPreference: 'low-power' });
    if (!gl) { glc = null; return false; }
    glc.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      // не вернулся за две секунды — рисуем без него
      lostTimer = setTimeout(() => { if (dead) return; dropGl(); start2d(); size(); }, 2000);
    });
    glc.addEventListener('webglcontextrestored', () => { clearTimeout(lostTimer); if (!dead && setupGl()) request(); });
    if (!setupGl()) { dropGl(); return false; }
    stage.prepend(glc);
    return true;
  }
  function setupGl() {
    const shader = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; };
    prog = gl.createProgram();
    gl.attachShader(prog, shader(gl.VERTEX_SHADER, VS));
    gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FS));
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      if (!gl.isContextLost()) console.info('[Kinopub: карта] WebGL не собрался:', gl.getProgramInfoLog(prog));
      return gl.isContextLost();
    }
    loc = {};
    for (const u of ['center', 'half', 'scale', 'd', 'pass', 'filter', 'dpr', 'glow', 'small', 't', 'ink', 'colors', 'bg']) loc[u] = gl.getUniformLocation(prog, 'u_' + u);
    const attr = (name, array, comps, type, norm) => {
      const b = gl.createBuffer(), at = gl.getAttribLocation(prog, name);
      gl.bindBuffer(gl.ARRAY_BUFFER, b);
      gl.bufferData(gl.ARRAY_BUFFER, array, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(at);
      gl.vertexAttribPointer(at, comps, type, norm, 0, 0);
      return b;
    };
    const pos = new Float32Array(2 * m.n), info = new Uint8Array(3 * m.n);
    for (let k = 0; k < m.n; k++) { pos[2 * k] = m.x[k]; pos[2 * k + 1] = m.y[k]; info[3 * k] = m.group[k]; info[3 * k + 1] = Math.round(m.f[k] * 255); info[3 * k + 2] = m.conf[k]; }
    buffers = [attr('a_pos', pos, 2, gl.FLOAT, false), attr('a_vis', vis, 2, gl.UNSIGNED_BYTE, false), attr('a_mark', mark, 1, gl.UNSIGNED_BYTE, false),
      attr('a_info', info, 3, gl.UNSIGNED_BYTE, false)];
    gl.useProgram(prog);
    gl.enable(gl.BLEND);
    return true;
  }
  function dropGl() {
    clearTimeout(lostTimer);
    if (gl) {
      for (const b of buffers) gl.deleteBuffer(b);
      if (prog) gl.deleteProgram(prog);
      const x = gl.getExtension('WEBGL_lose_context');
      if (x) x.loseContext();
    }
    if (glc) { glc.width = glc.height = 0; glc.remove(); }
    gl = glc = prog = null;
    buffers = [];
  }
  function start2d() {
    if (two) return;
    const c = el('canvas', 'kpr-map-points');
    two = c.getContext('2d');
    stage.prepend(c);
  }
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  function drawPoints() {
    const colors = MAP_COLORS[dark ? 'dark' : 'light'];
    if (gl && !gl.isContextLost()) {
      gl.viewport(0, 0, glc.width, glc.height);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.uniform2f(loc.center, view.x, view.y);
      gl.uniform2f(loc.half, w / 2, h / 2);
      gl.uniform1f(loc.scale, scale());
      gl.uniform1f(loc.d, dot());
      gl.uniform1f(loc.small, small());
      gl.uniform1f(loc.dpr, dpr);
      gl.uniform1f(loc.filter, lit ? 1 : 0);
      gl.uniform3fv(loc.colors, new Float32Array(colors.flatMap(rgb)));
      gl.uniform3fv(loc.bg, bg);
      gl.uniform1f(loc.t, fading);
      gl.uniform3fv(loc.ink, rgb(dark ? '#ffffff' : '#111118'));
      const pass = (p) => { gl.uniform1f(loc.pass, p); gl.drawArrays(gl.POINTS, 0, m.n); };
      // свечение островов издалека; вблизи оно только мешает
      if (view.z < 5) {
        gl.uniform1f(loc.glow, 1);
        gl.blendFunc(gl.ONE, dark ? gl.ONE : gl.ONE_MINUS_SRC_ALPHA);
        pass(lit ? 1 : 0);
      }
      gl.uniform1f(loc.glow, 0);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      pass(0);
      if (lit) pass(1);
    } else if (two) {
      const c = two.canvas;
      two.setTransform(dpr, 0, 0, dpr, 0, 0);
      two.clearRect(0, 0, c.width, c.height);
      const [x0, y0] = toWorld(-20, -20), [x1, y1] = toWorld(w + 20, h + 20), seen = [];
      within(x0, y0, x1, y1, (k) => { if (keep[k]) seen.push(k); });
      seen.sort((a, b) => a - b);
      const s = scale();
      for (const on of lit ? [0, 1] : [1]) {
        two.globalAlpha = on ? .9 : .18;
        for (let g = 0; g < 9; g++) {
          two.fillStyle = colors[g];
          for (const k of seen) {
            if (m.group[k] !== g || (lit && lit[k] !== on)) continue;
            const d = diameter(k) * (lit && on ? 1.3 : 1), px = (m.x[k] - view.x) * s + w / 2, py = (m.y[k] - view.y) * s + h / 2;
            two.fillRect(px - d / 2, py - d / 2, d, d);
          }
        }
      }
      two.globalAlpha = 1;
      // просмотренные — рамкой
      two.strokeStyle = dark ? '#ffffff' : '#111118';
      two.lineWidth = 1.5;
      for (const k of seen) {
        if (!(mark[k] & 2) || (lit && !lit[k])) continue;
        const d = diameter(k) + 3, px = (m.x[k] - view.x) * s + w / 2, py = (m.y[k] - view.y) * s + h / 2;
        two.strokeRect(px - d / 2, py - d / 2, d, d);
      }
    }
  }

  // ---------- подписи, названия, постеры ----------
  const boxes = [];
  const free = (x, y, bw, bh) => {
    for (const b of boxes) if (x < b[0] + b[2] && b[0] < x + bw && y < b[1] + b[3] && b[1] < y + bh) return false;
    boxes.push([x, y, bw, bh]);
    return true;
  };
  const fade = (z, a, b, c, d) => Math.min(1, Math.max(0, Math.min((z - a) / (b - a), (d - z) / (d - c))));
  function write(ctx, str, x, y, font, alpha, color, check) {
    ctx.font = font;
    const tw = ctx.measureText(str).width, th = parseInt(font.match(/(\d+)px/)[1], 10) * 1.25;
    if (check && (x - tw / 2 < 2 || x + tw / 2 > w - 2)) return false;   // обрезанные краем не ставим
    if (check && !free(x - tw / 2 - 3, y - th / 2, tw + 6, th)) return false;
    ctx.globalAlpha = alpha;
    ctx.lineWidth = 4;
    ctx.strokeStyle = dark ? 'rgba(9,8,7,.85)' : 'rgba(245,243,239,.92)';
    ctx.strokeText(str, x, y);
    ctx.fillStyle = color || text;
    ctx.fillText(str, x, y);
    ctx.globalAlpha = 1;
    return true;
  }
  const clip = (s, n) => (s.length > n ? s.slice(0, n - 1).trimEnd() + '…' : s);
  function drawOver() {
    const ctx = over.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    boxes.length = 0;
    for (const s of shown) boxes.push([s[1], s[2], s[3], s[4]]);
    const narrow = w < 600, z = view.z, font = 'system-ui, -apple-system, "Segoe UI", sans-serif';
    const alpha = [0, fade(z, -1, 0, 2.2, 3.4), fade(z, 1.7, 2.4, 9, 14), fade(z, 4, 5.5, 40, 70)];
    // под кнопками и легендой подписи не ставим
    const base = stage.getBoundingClientRect();
    for (const part of [...top.children, ...tools.children, legend, years]) {
      const r = part.getBoundingClientRect();
      if (r.width) boxes.push([r.x - base.x, r.y - base.y, r.width, r.height]);
    }
    const said = new Set();   // одно название на экране один раз, даже если есть на двух уровнях
    if (!labelOk) labelOk = data.labels.map(labelStays);
    for (let i = 0; i < data.labels.length; i++) {
      const l = data.labels[i];
      if (alpha[l.level] <= 0 || said.has(l.text) || !labelOk[i]) continue;
      const [x, y] = toScreen(l.x, l.y);
      if (x < -60 || x > w + 60 || y < -20 || y > h + 20) continue;
      const px = l.level === 1 ? (narrow ? 13 : 19) : l.level === 2 ? (narrow ? 12 : 14) : 12;
      if (write(ctx, l.text, x, y, `${l.level === 1 ? 800 : l.level === 2 ? 700 : 600} ${px}px ${font}`, alpha[l.level], '', true)) said.add(l.text);
    }
    // названия: под постерами, а между дальним и ближним — у самых известных
    if (shown.length) {
      for (const [k, x, y, pw, ph] of shown) {
        const f = names.get(k);
        if (f && pw >= 52) write(ctx, clip(f.ru || f.orig, Math.floor(pw / 6)), x + pw / 2, y + ph + 9, `600 11px ${font}`, 1, '', false);
      }
    } else if (z >= 4.5) {
      const seen = visibleSet(0).slice(0, narrow ? 24 : 60);
      want(seen);
      let count = 0;
      for (const k of seen) {
        const f = names.get(k);
        if (!f) continue;
        const [x, y] = toScreen(m.x[k], m.y[k]);
        if (write(ctx, clip(f.ru || f.orig, 30), x, y + diameter(k) / 2 + 8, `500 11px ${font}`, fade(z, 4.5, 6, 999, 1000), '', true) && ++count > 40) break;
      }
    }
    for (const k of [pinned, hover]) {
      if (k < 0 || !keep[k]) continue;
      const [x, y] = toScreen(m.x[k], m.y[k]);
      ctx.beginPath();
      ctx.arc(x, y, diameter(k) / 2 + (k === pinned ? 8 : 5), 0, 7);
      ctx.strokeStyle = text;
      ctx.lineWidth = 2;
      ctx.stroke();
      const f = names.get(k);
      if (k === pinned && f && k !== hover) write(ctx, clip(f.ru || f.orig, 40), x, y - diameter(k) / 2 - 18, `700 13px ${font}`, 1, '', false);
    }
  }
  function card(k) {
    let c = spare.get(k);
    if (c) spare.delete(k);
    else {
      c = posterImg();
      c.className = 'kpr-map-poster';
      c.addEventListener('load', () => { if (c.naturalWidth === 208 && c.naturalHeight === 304) { noPoster.add(k); request(); } else c.classList.add('in'); });
      c.addEventListener('error', () => { noPoster.add(k); request(); });
      c.src = posterSrc(m.kp[k]);
    }
    cards.set(k, c);
    layer.append(c);
    return c;
  }
  function release(k) {
    const c = cards.get(k);
    cards.delete(k);
    c.remove();
    spare.set(k, c);
    // отложенные не копим: самые старые забываем
    for (const [old, img] of spare) { if (spare.size <= MAP_CARDS) break; img.removeAttribute('src'); spare.delete(old); }
  }
  function placePosters() {
    shown = [];
    if (view.z >= MAP_POSTERS) {
      const narrow = w < 600;
      const pw = Math.min(narrow ? 64 : 120, Math.round((narrow ? 30 : 42) * Math.pow(view.z / MAP_POSTERS, .5))), ph = Math.round(pw * 1.5);
      boxes.length = 0;
      // тот, к которому летели, получает постер первым, даже рядом с более известными
      const seen = visibleSet(pw);
      if (pinned >= 0 && seen.includes(pinned)) seen.unshift(...seen.splice(seen.indexOf(pinned), 1));
      for (const k of seen) {
        if (noPoster.has(k)) continue;
        const [x, y] = toScreen(m.x[k], m.y[k]);
        if (!free(x - pw / 2 - 2, y - ph / 2 - 2, pw + 4, ph + (pw >= 56 ? 18 : 4))) continue;
        shown.push([k, Math.round(x - pw / 2), Math.round(y - ph / 2), pw, ph]);
        if (shown.length >= MAP_CARDS) break;
      }
      want(shown.map((s) => s[0]));
    }
    const keep = new Set(shown.map((s) => s[0]));
    for (const k of [...cards.keys()]) if (!keep.has(k)) release(k);
    for (const [k, x, y, pw, ph] of shown) {
      // пока карту тащат, новые картинки не запрашиваем
      const c = cards.get(k) || (!moving || spare.has(k) ? card(k) : null);
      if (!c) continue;
      c.classList.toggle('seen', !!(mark[k] & 2));
      c.style.transform = `translate(${x}px, ${y}px)`;
      c.style.width = pw + 'px';
      c.style.height = ph + 'px';
    }
  }

  // ---------- кадр ----------
  let fading = 1;
  function request() {
    if (!frame && !dead && m && !D.hidden) frame = requestAnimationFrame(draw);
  }
  function draw(now) {
    frame = 0;
    if (dead || !w) return;
    if (fly) {
      const t = Math.min(1, (now - fly.t0) / fly.ms), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      // далёкий перелёт: сначала отъезжаем, потом приближаемся
      view.z = Math.exp(fly.z0 + (fly.z1 - fly.z0) * e - fly.dip * Math.sin(Math.PI * t));
      view.x = fly.x0 + (fly.x1 - fly.x0) * e;
      view.y = fly.y0 + (fly.y1 - fly.y0) * e;
      if (t >= 1) { fly = null; moved(); } else request();
    } else if (glide) {
      const dt = Math.min(50, now - glide.t);
      glide.t = now;
      view.x -= glide.vx * dt / scale();
      view.y -= glide.vy * dt / scale();
      const slow = Math.exp(-dt / 300);
      glide.vx *= slow;
      glide.vy *= slow;
      clampView();
      if (Math.hypot(glide.vx, glide.vy) < .02) { glide = null; moved(); } else request();
    }
    fading = fadeFrom ? Math.min(1, Math.max(0, (now - fadeFrom) / FADE)) : 1;
    if (fading < 1) request(); else fadeFrom = 0;
    drawPoints();
    placePosters();
    drawOver();
    placeHit();
  }
  // карта двигалась: после паузы догружаем постеры и пишем место в адрес
  function moved() {
    clearTimeout(settle);
    moving = true;
    settle = setTimeout(() => {
      moving = false;
      if (dead) return;
      request();
      opt.onView([view.x.toFixed(4), view.y.toFixed(4), +view.z.toFixed(2)].join(','));
    }, 180);
  }
  function stopMotion() { fly = null; glide = null; }
  function flyTo(x, y, z) {
    stopMotion();
    hideTip();
    z = Math.min(MAP_MAX, Math.max(.8, z));
    if (reduce.matches) { view.x = x; view.y = y; view.z = z; clampView(); moved(); request(); return; }
    const far = Math.hypot(x - view.x, y - view.y) * fit * Math.min(view.z, z) / Math.max(w, 1);
    fly = { t0: performance.now(), ms: 700 + Math.min(700, far * 300), x0: view.x, y0: view.y, z0: Math.log(view.z), x1: x, y1: y, z1: Math.log(z), dip: Math.min(1.6, Math.log(1 + far)) };
    moving = true;
    request();
  }
  function zoomAt(sx, sy, factor) {
    const [x, y] = toWorld(sx, sy);
    view.z = Math.min(MAP_MAX, Math.max(.8, view.z * factor));
    view.x = x - (sx - w / 2) / scale();
    view.y = y - (sy - h / 2) / scale();
    clampView();
  }
  const home = () => flyTo(.5, .5, 1);
  function somewhere() {
    // при выбранном — к одному из подсвеченных, из тех, что поизвестнее
    if (lit && litCount) {
      const own = [];
      for (let k = m.n - 1; k >= 0 && own.length < 300; k--) if (keep[k] && lit[k]) own.push(k);
      if (own.length) {
        const k = own[Math.floor(Math.random() * own.length)];
        return flyTo(m.x[k], m.y[k], 9 + Math.random() * 14);
      }
    }
    const list = data.labels.filter((l) => l.level > 1 && (!gone || labelStays(l)));
    if (!list.length) return home();
    const l = list[Math.floor(Math.random() * list.length)];
    flyTo(l.x, l.y, l.level === 2 ? 7 : 16 + Math.random() * 12);
  }

  // ---------- курсор ----------
  function pick(sx, sy) {
    for (let i = shown.length - 1; i >= 0; i--) {
      const s = shown[i];
      if (cards.has(s[0]) && sx >= s[1] && sx <= s[1] + s[3] && sy >= s[2] && sy <= s[2] + s[4]) return s[0];
    }
    const [x, y] = toWorld(sx, sy), r = 16 / scale(), sc = scale();
    let best = -1, score = 1e9;
    within(x - r, y - r, x + r, y + r, (k) => {
      if (!keep[k] || (lit && !lit[k])) return;
      const d = Math.hypot(m.x[k] - x, m.y[k] - y) * sc - diameter(k) / 2;
      if (d > 7) return;
      const s = d - m.f[k] * 3;
      if (s < score) { score = s; best = k; }
    });
    return best;
  }
  function hideTip() {
    hover = -1;
    tip.hidden = hit.hidden = true;
    stage.classList.remove('over');
  }
  function placeHit() {
    if (hover < 0) return;
    const s = shown.find((x) => x[0] === hover), [x, y] = toScreen(m.x[hover], m.y[hover]);
    const r = s ? [s[1], s[2], s[3], s[4]] : [x - 12, y - 12, 24, 24];
    hit.style.cssText = `transform:translate(${r[0]}px,${r[1]}px);width:${r[2]}px;height:${r[3]}px`;
  }
  function showTip(k) {
    const f = names.get(k);
    if (!f) { want([k]); tip.hidden = true; return; }
    const href = opt.href(f), text_ = el('span', 'kpr-map-tip-text'), img = posterImg();
    hit.href = tip.href = href;
    hit.hidden = false;
    img.src = posterSrc(f.kp);
    text_.append(el('span', 'kpr-map-tip-name', f.ru || f.orig), el('span', 'kpr-map-tip-sub', [f.year, f.ru && f.orig !== f.ru ? f.orig : ''].filter(Boolean).join(' · ')));
    if (f.genres.length) text_.append(el('span', 'kpr-map-tip-sub', f.genres.join(', ')));
    if (f.spots) text_.append(el('span', 'kpr-map-tip-sub', 'Снимали: ' + f.spots.join(', ')));
    const chips = el('span', 'kpr-map-tip-chips');
    for (const t of f.tags) chips.append(el('span', 'kpr-sim-chip', t));
    text_.append(chips);
    tip.replaceChildren(img, text_);
    tip.hidden = false;
    const [x, y] = hoverAt, tw = tip.offsetWidth, th = tip.offsetHeight;
    tip.style.left = Math.max(6, x + 18 + tw > w ? x - tw - 18 : x + 18) + 'px';
    tip.style.top = Math.max(6, Math.min(h - th - 6, y - th / 3)) + 'px';
    placeHit();
  }
  function setHover(k, sx, sy) {
    hoverAt = [sx, sy];
    if (k === hover) return;
    if (k < 0) { hideTip(); request(); return; }
    hover = k;
    stage.classList.add('over');
    hit.hidden = true;
    showTip(k);
    request();
  }

  const pointers = new Map(), wheel = rikiWheel();
  let drag = null, dragged = false, lastTap = 0;
  const local = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
  stage.addEventListener('pointerdown', (e) => {
    // ctrl+щелчок на Mac открывает меню, отпускание не приходит: перетаскивание не начинаем
    if (!m || (e.pointerType === 'mouse' && (e.button !== 0 || e.ctrlKey))) return;
    const p = local(e);
    pointers.set(e.pointerId, p);
    stopMotion();
    if (pointers.size === 1) { dragged = false; drag = { from: p, last: p, trail: [[performance.now(), p[0], p[1]]] }; }
    if (!hit.contains(e.target)) { e.preventDefault(); stage.focus({ preventScroll: true }); }
  });
  stage.addEventListener('pointermove', (e) => {
    if (!m) return;
    const p = local(e);
    // кнопка отпущена, а отпускания не было (меню, потерянный фокус): жест кончился
    if (e.pointerType === 'mouse' && !e.buttons && pointers.delete(e.pointerId)) stage.classList.remove('drag');
    const old = pointers.get(e.pointerId);
    if (!old) { if (e.pointerType === 'mouse') setHover(pick(p[0], p[1]), p[0], p[1]); return; }
    pointers.set(e.pointerId, p);
    if (pointers.size === 2) {   // щипок
      const [a, b] = [...pointers.keys()].map((id) => (id === e.pointerId ? [old, p] : [pointers.get(id), pointers.get(id)]));
      const before = Math.hypot(a[0][0] - b[0][0], a[0][1] - b[0][1]), after = Math.hypot(a[1][0] - b[1][0], a[1][1] - b[1][1]);
      const cx = (a[1][0] + b[1][0]) / 2, cy = (a[1][1] + b[1][1]) / 2;
      if (before > 0) zoomAt(cx, cy, after / before);
      view.x -= (p[0] - old[0]) / 2 / scale();
      view.y -= (p[1] - old[1]) / 2 / scale();
      dragged = true;
    } else {
      if (!dragged && Math.hypot(p[0] - drag.from[0], p[1] - drag.from[1]) < (e.pointerType === 'mouse' ? 4 : 9)) return;
      if (!dragged) { dragged = true; hideTip(); stage.classList.add('drag'); stage.setPointerCapture(e.pointerId); }
      view.x -= (p[0] - drag.last[0]) / scale();
      view.y -= (p[1] - drag.last[1]) / scale();
      drag.last = p;
      drag.trail.push([performance.now(), p[0], p[1]]);
      if (drag.trail.length > 6) drag.trail.shift();
    }
    clampView();
    moved();
    request();
  });
  const up = (e) => {
    if (!pointers.delete(e.pointerId) || !m) return;
    stage.classList.remove('drag');
    if (pointers.size === 1) { const p = [...pointers.values()][0]; drag = { from: p, last: p, trail: [] }; return; }
    if (pointers.size) return;
    const t = performance.now();
    if (dragged && drag && !reduce.matches && e.type === 'pointerup') {
      const a = drag.trail.find((x) => t - x[0] < 90), b = drag.trail[drag.trail.length - 1];
      if (a && b && b[0] - a[0] > 8) { glide = { t, vx: (b[1] - a[1]) / (b[0] - a[0]), vy: (b[2] - a[2]) / (b[0] - a[0]) }; moving = true; request(); }
    } else if (!dragged && e.type === 'pointerup' && e.pointerType !== 'mouse') {
      // касание: первое показывает карточку, открывает уже она
      const p = local(e), k = pick(p[0], p[1]);
      if (k < 0 && t - lastTap < 350) flyTo(...toWorld(p[0], p[1]), view.z * 2.5);
      lastTap = t;
      setHover(k, p[0], p[1]);
    }
  };
  stage.addEventListener('pointerup', up);
  stage.addEventListener('pointercancel', up);
  stage.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pointers.size && !tip.matches(':hover') && !tip.contains(e.relatedTarget)) { hideTip(); request(); } });
  // ушли и с самой карточки мимо карты — она больше не нужна
  tip.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !stage.contains(e.relatedTarget)) { hideTip(); request(); } });
  // после перетаскивания щелчок по ссылке под курсором не считается
  stage.addEventListener('click', (e) => { if (dragged) { e.preventDefault(); e.stopPropagation(); } }, true);
  hit.addEventListener('click', () => { if (!dragged) opt.onLeave([view.x.toFixed(4), view.y.toFixed(4), +view.z.toFixed(2)].join(',')); });
  tip.addEventListener('click', () => opt.onLeave([view.x.toFixed(4), view.y.toFixed(4), +view.z.toFixed(2)].join(',')));
  stage.addEventListener('dblclick', (e) => { if (!m || hit.contains(e.target)) return; e.preventDefault(); const p = local(e); flyTo(...toWorld(p[0], p[1]), view.z * 2.5); });
  root.addEventListener('wheel', (e) => {
    if (!m || top.contains(e.target) || years.contains(e.target)) { if (e.ctrlKey) e.preventDefault(); return; }
    e.preventDefault();
    const k = wheel(e, h), p = local(e);
    if (k === 1) return;
    stopMotion();
    zoomAt(p[0], p[1], k);
    hideTip();
    moved();
    request();
  }, { passive: false });

  function keys(e) {
    if (!m || e.metaKey || e.ctrlKey || e.altKey || !root.contains(e.target) || top.contains(e.target) || years.contains(e.target)) return false;
    const step = 90 / scale(), pan = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (pan) flyTo(view.x + pan[0] * step, view.y + pan[1] * step, view.z);
    else if (e.key === '+' || e.key === '=') flyTo(view.x, view.y, view.z * 1.8);
    else if (e.key === '-' || e.key === '_') flyTo(view.x, view.y, view.z / 1.8);
    else if (e.key === '0') home();
    else if (e.key === 'Escape' && hover >= 0) { hideTip(); request(); }
    else return false;
    e.preventDefault();
    return true;
  }

  // ---------- размеры и тема ----------
  function size() {
    // полотно занимает всё, что ниже шапки раздела
    const above = root.getBoundingClientRect().top + window.scrollY;
    root.style.height = Math.max(320, Math.floor(window.innerHeight - above - below(root))) + 'px';
    w = root.clientWidth;
    h = root.clientHeight;
    dpr = Math.min(2, window.devicePixelRatio || 1);
    fit = Math.min(w, h / MAP_WIDE) * .98;
    for (const c of [glc, two && two.canvas, over]) {
      if (!c) continue;
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    drawBars();
    request();
  }
  function theme() {
    dark = D.documentElement.getAttribute('data-bs-theme') !== 'light';
    root.classList.toggle('kpr-map--light', !dark);
    const s = getComputedStyle(root);
    const c = (s.backgroundColor.match(/[\d.]+/g) || [16, 16, 20]).map(Number);
    bg = [c[0] / 255, c[1] / 255, c[2] / 255];
    text = s.color;
    paintLegend();
    drawBars();
    request();
  }
  function paintLegend() {
    if (!data) return;
    const colors = MAP_COLORS[dark ? 'dark' : 'light'];
    legend.replaceChildren(...data.groups.map((g, i) => { const s = el('span'), dot = el('i'); dot.style.background = colors[i]; s.append(dot, g); return s; }));
  }
  const sizer = new ResizeObserver(() => { if (root.clientWidth !== w) size(); });
  const themer = new MutationObserver(theme);
  const onResize = () => size();
  const onVisible = () => { if (D.hidden) { if (frame) cancelAnimationFrame(frame); frame = 0; stopMotion(); } else request(); };

  const button = (label, title, run) => {
    const b = el('button', 'kpr-map-btn', label);
    b.type = 'button';
    b.title = title;
    b.setAttribute('aria-label', title);
    b.addEventListener('click', (e) => { if (e.isTrusted && m) run(); });
    return b;
  };
  // легенда свёрнута: на широком экране она закрывала низ карты
  const colors = button('Цвета', 'Что означают цвета', () => { colors.setAttribute('aria-pressed', legend.classList.toggle('open')); request(); });
  colors.setAttribute('aria-pressed', false);
  colors.classList.add('kpr-map-colors');   // на телефоне легенды нет, как и раньше
  tools.append(colors, button('Куда-нибудь', 'Лететь в случайное место карты', somewhere), button('+', 'Приблизить', () => flyTo(view.x, view.y, view.z * 2)),
    button('−', 'Отдалить', () => flyTo(view.x, view.y, view.z / 2)), button('⤢', 'Вся карта', home));

  // ---------- наружу ----------
  let ready = null, wanted = null;
  async function load() {
    note.textContent = 'Открываю карту…';
    const d = await rikiMapFiles().get();
    const films = await opt.films(d.kp);
    if (dead) return;
    data = d;
    build(d, films);
    startYears();
    if (!startGl()) start2d();
    note.textContent = '';
    theme();
    size();
    recut();
    fadeFrom = 0;   // открытие без перехода
    cut.on(recut);
    sizer.observe(root);
    themer.observe(D.documentElement, { attributes: true, attributeFilter: ['data-bs-theme', 'class'] });
    window.addEventListener('resize', onResize);
    D.addEventListener('visibilitychange', onVisible);
  }
  // state: at — строка 'x,y,z' из адреса; kps — что подсвечено (null — всё); key — что выбрано, чтобы не прыгать зря
  let litKey = null, litCut = null, atSeen = null;
  function apply() {
    const s = wanted;
    if (!m || !s) return;
    const changed = s.key !== litKey, first = litKey === null;
    litKey = s.key;
    if (changed || s.cut !== litCut) {
      litCut = s.cut;
      lit = null;
      litCount = 0;
      if (s.kps) {
        lit = new Uint8Array(m.n);
        for (const kp of s.kps) { const k = m.at.get(kp); if (k !== undefined) { lit[k] = 1; litCount++; } }
      }
      for (let k = 0; k < m.n; k++) mark[k] = (mark[k] & 2) | (lit ? lit[k] : 0);
      upload(2, mark);
      labelOk = null;
      drawBars();
    }
    let [from, to] = String(s.span || '').split('-').map((v) => +v || 0);
    if (from && to && from > to) [from, to] = [to, from];   // перевёрнутые границы из адреса
    if (from !== span[0] || (to || 0) !== span[1]) setSpan(from, to || 0);
    const at = String(s.at || '').split(',').map(Number);
    if (s.at && at.length === 3 && at.every(Number.isFinite)) {
      if (s.at !== atSeen) { stopMotion(); [view.x, view.y, view.z] = at; clampView(); }
    } else if (changed && lit && litCount) {
      // выбранное целиком, без дальних одиночек
      const xs = [], ys = [];
      for (let k = 0; k < m.n; k++) if (keep[k] && lit[k]) { xs.push(m.x[k]); ys.push(m.y[k]); }
      if (!xs.length) { atSeen = s.at; request(); return; }
      xs.sort((a, b) => a - b);
      ys.sort((a, b) => a - b);
      const q = (a, p) => a[Math.min(a.length - 1, Math.floor(a.length * p))];
      const x0 = q(xs, .08), x1 = q(xs, .92), y0 = q(ys, .08), y1 = q(ys, .92);
      const z = Math.min(w / Math.max(x1 - x0, .02), h / Math.max(y1 - y0, .02)) / fit * .75;
      flyTo((x0 + x1) / 2, (y0 + y1) / 2, Math.min(Math.max(z, 1), 14));
    } else if (!s.at && atSeen) flyTo(.5, .5, 1);
    // узкий экран: целая карта мала, открываем крупнее (вся — кнопкой ⤢)
    else if (!s.at && first && w < 600) { view.z = Math.min(1.8, Math.max(1, h / MAP_WIDE / w)); clampView(); moved(); }
    atSeen = s.at;
    request();
  }
  return {
    el: root, top, stage, keys,
    // крючок для «Моей карты»: номера просмотренных фильмов, они подсвечиваются кольцом. Можно звать когда угодно
    setSeen(ids) {
      seenIds = new Set(ids);
      if (!m) return;
      for (let k = 0; k < m.n; k++) mark[k] = (mark[k] & 1) | (seenIds.has(m.kp[k]) ? 2 : 0);
      upload(2, mark);
      request();
    },
    // перед show(): адрес мы сами записали, повторно не применять
    wrote(at) { atSeen = at; if (wanted) wanted.at = at; },
    async show(state) {
      wanted = state;
      if (!ready) ready = load().catch((e) => { ready = null; note.textContent = ''; throw e; });
      await ready;
      if (!dead && wanted === state) apply();
    },
    async flyFilm(kp) {
      await ready;
      const k = m.at.get(kp);
      if (k === undefined) return false;
      // просили показать — временное сужение по годам уступает; отсечённого на карте нет
      if (!keep[k] && passed[k]) { setSpan(0, 0); opt.onSpan(''); }
      if (!keep[k]) {
        note.textContent = 'Этот фильм убран кнопкой «Скрыть лишнее»';
        setTimeout(() => { note.textContent = ''; }, 2600);
        return true;
      }
      pinned = k;
      want([k]);
      flyTo(m.x[k], m.y[k], 26);
      stage.focus({ preventScroll: true });
      return true;
    },
    destroy() {
      dead = true;
      cut.off(recut);
      bars.width = bars.height = 0;
      stopMotion();
      clearTimeout(settle);
      if (frame) cancelAnimationFrame(frame);
      sizer.disconnect();
      themer.disconnect();
      window.removeEventListener('resize', onResize);
      D.removeEventListener('visibilitychange', onVisible);
      dropGl();
      if (two) two.canvas.width = two.canvas.height = 0;
      over.width = over.height = 0;
      for (const c of [...cards.values(), ...spare.values()]) c.removeAttribute('src');
      cards.clear(); spare.clear(); names.clear(); asking.clear(); noPoster.clear();
      data = m = grid = lit = two = passed = keep = vis = mark = labelOk = null;
      shown = [];
      root.remove();
    },
  };
};

const rikiIdeasUI = (ui) => {
  const { link, button, go, ask, note, num } = ui;
  // входы на стене: новые (карты) добавляются строкой
  const TOOLS = [
    { tool: 'mymap', hash: MY_HASH, icon: 'diagram-3', title: 'Моя карта', sub: 'ваши фильмы и связи между ними' },
    { tool: 'map', hash: baseHash([['map', '']]), icon: 'map', title: 'Карта кино', sub: 'все фильмы на одном поле' },
    { tool: 'like', icon: 'sliders', title: 'Как этот, но…', sub: 'мрачнее, смешнее, новее' },
    { tool: 'mix', icon: 'intersect', title: 'Смешать два', sub: 'что-то между двумя фильмами' },
    { tool: 'wild', icon: 'shuffle', title: 'Дикая смесь', sub: 'редкие сочетания тем' },
    { tool: 'gems', icon: 'star', title: 'Спрятанное золото', sub: 'высокая оценка, мало кто знает' },
  ];
  const to = (tool, params = {}) => keepKind(baseHash({ tool, ...params }));
  const count = (n) => num(n) + ' ' + plural(n, kindWords().one, kindWords().few, kindWords().many);
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  const rnd = () => 1 + Math.floor(Math.random() * 1e6);
  // число из адреса: целое и не меньше нуля, иначе 0
  const whole = (s) => { const n = Math.floor(+s); return n > 0 && n <= 1e9 ? n : 0; };
  let asked = 0;

  // ---------- плитки ----------
  function tiles() {
    const row = el('nav', 'kpr-tools');
    row.setAttribute('aria-label', 'Способы поиска');
    for (const t of TOOLS) {
      const a = link('kpr-tool kpr-tool--' + t.tool, undefined, t.hash || to(t.tool));
      const icon = el('i', 'bi bi-' + t.icon), text = el('span', 'kpr-tool-text');
      icon.setAttribute('aria-hidden', 'true');
      text.append(el('b', '', t.title), el('span', '', t.sub));
      a.append(icon, text);
      row.append(a);
    }
    return row;
  }
  // плашки под карточкой и в шапке; themes — какие из слов темы: они ведут на свою страницу
  function words(list, themes, label) {
    const row = rikiSiteCards.chips(list.map((t) => [t, themes.has(t) ? t : null]), (text, hash) => link('kpr-sim-chip', text, hash));
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', label);
    row.title = label;
    return row;
  }
  // карточка и под ней: плашки, потом пояснения [класс, текст]; own — своё у карточки (site-cards.js)
  function withText(f, rows, lines = [], own = {}) {
    const box = ui.filmCard(f, own);
    box.lastChild.append(...rows, ...lines.map(([cls, text]) => el('p', 'kpr-idea-why ' + cls, text)));
    return box;
  }
  function head(title, sub) {
    const h = el('div', 'kpr-base-listhead');
    h.append(link('kpr-base-back', '← Все темы', BASE_HASH));
    if (title) h.append(el('h2', 'kpr-base-title', title));
    if (sub) h.append(el('p', 'kpr-idea-sub', sub));
    return h;
  }
  const grid = (items) => { const g = el('div', 'kp-grid kpr-base-grid'); g.append(...items); return g; };

  // ---------- поиск фильма с подсказками ----------
  function picker(label, pick, value = '') {
    const box = el('div', 'kpr-pick'), input = el('input', 'form-control'), list = el('div', 'kpr-base-hints');
    input.type = 'search';
    input.value = value;
    input.placeholder = label;
    input.autocomplete = 'off';
    input.dataset.key = 'pick:' + label;
    input.setAttribute('aria-label', label);
    list.hidden = true;
    const run = async () => {
      const turn = ++asked, text = input.value;
      const found = await ask('pick', text).catch(() => null);
      if (turn !== asked || input.value !== text || !found) return;
      list.textContent = '';
      list.hidden = text.trim().length < 3;
      for (const f of found) {
        const b = button('kpr-pick-item', `${f.ru || f.orig} · ${f.year}` + (f.ru && f.orig && f.ru !== f.orig ? ` · ${f.orig}` : ''), () => pick(f));
        list.append(b);
      }
      if (!found.length) list.append(el('p', '', 'Ничего не нашлось'));
    };
    input.addEventListener('focus', () => { if (!input.value) ask('pick', '').catch(() => {}); else if (list.childElementCount) list.hidden = false; });
    input.addEventListener('input', run);
    box.addEventListener('focusout', (e) => { if (!box.contains(e.relatedTarget)) list.hidden = true; });
    box.append(input, list);
    if (value) run();   // название уже вписано: сразу показываем, что на него есть
    return box;
  }
  // стрелки, Enter и Escape в подсказках (клавиши приходят от листа)
  function keys(e) {
    const box = e.target.closest && e.target.closest('.kpr-pick');
    if (!box) return false;
    const list = box.querySelector('.kpr-base-hints'), input = box.querySelector('input'), items = [...list.querySelectorAll('button')];
    if (list.hidden) return false;
    const at = items.indexOf(e.target);
    if (e.key === 'Escape') { list.hidden = true; input.focus(); }
    else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      const next = e.key === 'ArrowDown' ? at + 1 : at - 1;
      (next < 0 || next >= items.length ? input : items[next]).focus();
    } else if (e.key === 'Enter' && at < 0 && items[0]) items[0].click();
    else return false;
    e.preventDefault();
    return true;
  }

  // ---------- как этот, но… ----------
  const PAIRS = [['slow', 'fast']];
  const OWN = ['tool', 'kp', 'k', 't', 'o', 'y', 'kind'];   // всё остальное в адресе — фильтры стены
  let opened = false;   // панель фильтров раскрыта
  // название из адреса: он приходит извне, поэтому только короткий текст
  const said = (q, key) => (q.get(key) || '').slice(0, 200).trim();
  function lost(name) {
    const box = picker(`Название ${kindWords().few}`, (f) => go(to('like', { kp: f.kp })), name);
    return [head('Как этот, но…'), note(name ? `Этого ${kindWords().few} в нашей базе пока нет` : `Этого ${kindWords().few} нет в базе`, '', box)];
  }
  // пришли с постера сайта: ищем фильм в базе по названию и году, к сайту не ходим
  async function arrive(q, on) {
    const t = said(q, 't'), o = said(q, 'o'), y = whole(q.get('y'));
    const r = await ask('find', { t, o, y: y >= 1870 && y <= 2200 ? y : 0 });
    if (!on()) return null;
    if (r.kp) { go(to('like', { kp: r.kp }), true); return null; }
    if (!r.list) return lost(t || o);
    // та же карточка, только ведёт не в фильм, а к похожим на него; тёзок различает год под ней
    const items = r.list.map((f) => {
      const href = to('like', { kp: f.kp });
      return withText(f, [rikiSiteCards.chips([[f.year, null]])], [], { href, ready: (a) => ui.follow(a, href) });
    });
    return [head(items.length > 1 ? 'Какой из них?' : 'Это он?', `«${t || o}»: выберите ${kindWords().one}, от которого отталкиваться.`), grid(items)];
  }
  // случайная пара из базы; подходящей нет — кнопка говорит об этом
  function randomButton(text, on, use) {
    const b = button('btn btn-secondary', text, async () => {
      b.disabled = true;
      const pair = await ask('mixRandom', rnd()).catch(() => null);
      if (!on()) return;
      if (!pair) { b.textContent = 'Подходящих не нашлось'; return; }
      b.disabled = false;
      use(pair);
    });
    b.dataset.key = 'random';
    return b;
  }
  async function like(q, on) {
    const kp = +q.get('kp') || 0;
    if (!kp && (said(q, 't') || said(q, 'o'))) return arrive(q, on);
    if (!kp) {
      const random = randomButton(`Случайный ${kindWords().one}`, on, (pair) => go(to('like', { kp: pair.a })));
      return [head('Как этот, но…', `Выберите ${kindWords().one}, а потом, чем должно отличаться: мрачнее, смешнее, медленнее, новее.`),
        picker(`Название ${kindWords().few}`, (f) => go(to('like', { kp: f.kp }))), random];
    }
    const k = (q.get('k') || '').split(',').filter(Boolean);
    const pick = [...q].filter((x) => !OWN.includes(x[0])).slice(0, 60).map(([key, v]) => [key, v.slice(0, 100)]);
    // адрес этого экрана с такими «но» и фильтрами
    const at = (knobbed, filtered) => baseHash([['tool', 'like'], ['kp', kp], ...(knobbed.length ? [['k', knobbed.join(',')]] : []), ...filtered]);
    // сколько было открыто кнопкой «Показать ещё»: «Назад» с фильма возвращает столько же
    const r = await ask('like', { kp, on: k, pick, limit: Math.min(Math.max(ui.shown(), 24), 400) });
    if (!r) return lost(said(q, 't') || said(q, 'o'));
    const top = el('div', 'kp-grid kpr-idea-seed'), info = el('div', 'kpr-idea-info'), knobs = el('div', 'kpr-idea-knobs');
    knobs.setAttribute('role', 'group');
    knobs.setAttribute('aria-label', 'Чем отличаться');
    for (const [id, label] of r.knobs) {
      const yes = k.includes(id);
      const b = button('kpr-pill' + (yes ? ' active' : ''), label, () => {
        const other = PAIRS.flatMap(([a, b]) => (a === id ? [b] : b === id ? [a] : []));
        const next = yes ? k.filter((x) => x !== id) : [...k.filter((x) => !other.includes(x)), id];
        go(at(next, pick), true);
      });
      b.setAttribute('aria-pressed', yes);
      b.dataset.key = 'k:' + id;
      knobs.append(b);
    }
    const sieve = ui.filterBar(pick, r, (next) => go(at(k, next), true)), panel = el('div', 'kpr-idea-panel'), bar = el('div', 'kpr-idea-bar');
    const toggle = button('kpr-pill kpr-idea-filters' + (sieve.count ? ' active' : ''), sieve.count ? `Фильтры · ${sieve.count}` : 'Фильтры', () => {
      opened = !opened;
      panel.hidden = !opened;
      toggle.setAttribute('aria-expanded', opened);
    });
    toggle.setAttribute('aria-expanded', opened);
    toggle.dataset.key = 'filters';
    panel.hidden = !opened;
    panel.append(...sieve.nodes);
    bar.append(knobs, toggle);
    const narrowed = k.length || sieve.count;
    const found = el('p', 'kpr-idea-sub', narrowed ? 'Подходит: ' + num(Math.min(r.total, 400)) + (r.total >= 400 ? '+' : '') : 'Пока просто похожие. Нажмите, чем должно отличаться.');
    found.setAttribute('role', 'status');
    const seed = r.seed, name = seed.ru || seed.orig, meta = el('p', 'kpr-idea-meta');
    // длительность здесь та же, что в углу карточки: с сайта, как только он о фильме ответил
    const facts = () => {
      const min = rikiSiteCards.minutes(seed);
      meta.textContent = [min && !seed.show ? rikiClock(min) : '', seed.genres.join(', '), seed.dir && 'режиссёр ' + seed.dir].filter(Boolean).join(' · ');
    };
    info.append(el('h2', 'kpr-idea-title', `${name} (${seed.year})`));
    if (seed.ru && seed.orig && seed.ru !== seed.orig) info.append(el('p', 'kpr-idea-orig', seed.orig));
    facts();
    info.append(meta);
    if (seed.spots) info.append(el('p', 'kpr-idea-meta', 'Где снимали: ' + seed.spots.join(', ')));
    if (seed.tags.length) info.append(words(seed.tags, new Set(seed.tags), `Темы «${name}»`));
    info.append(el('p', 'kpr-idea-label', 'Похожее, но…'), bar, panel, found);
    if (r.approx) info.append(el('p', 'kpr-idea-sub', 'Про настроение этого названия данных нет, подбираю по жанрам и темам.'));
    info.append(link('kpr-base-back', `Выбрать другой ${kindWords().one}`, to('like')));
    top.append(ui.filmCard(seed, { ready: facts }), info);
    const item = (themes) => (f) => {
      const lines = f.why.map((w) => ['kpr-idea-shift', w]);
      if (f.approx && k.some((x) => x !== 'newer' && x !== 'quiet')) lines.push(['kpr-idea-approx', 'приблизительно']);
      return withText(f, f.share.length ? [words(f.share, themes, `Общее с «${name}»`)] : [], lines);
    };
    const out = [head(), top];
    if (!r.items.length) {
      out.push(sieve.count
        ? note('Ничего не нашлось', `Среди похожих под выбранные фильтры не подходит ни один ${kindWords().one}.`, button('btn btn-primary', 'Сбросить фильтры', sieve.reset))
        : note('Ничего не нашлось', 'С такими «но» похожих нет. Уберите одно из условий.', button('btn btn-primary', 'Сбросить', () => go(to('like', { kp }), true))));
      return out;
    }
    const list = grid(r.items.map(item(new Set(r.themes))));
    out.push(list);
    if (r.total > r.items.length) {
      const more = button('btn btn-secondary kpr-idea-more', 'Показать ещё', async () => {
        more.disabled = true;
        const have = list.childElementCount;
        const next = await ask('like', { kp, on: k, pick, limit: have + 24 }).catch(() => null);
        if (!on()) return;
        more.disabled = false;
        if (!next) return;
        list.append(...next.items.slice(have).map(item(new Set(next.themes))));
        ui.keep(list.childElementCount);
        if (list.childElementCount >= next.total) more.remove();
      });
      more.dataset.key = 'more';
      out.push(more);
    }
    return out;
  }

  // ---------- смешать два ----------
  async function mix(q, on) {
    const a = +q.get('a') || 0, b = +q.get('b') || 0;
    const [fa, fb, r] = await Promise.all([a ? ask('one', a) : null, b ? ask('one', b) : null, a && b && a !== b ? ask('mix', { a, b, limit: 18 }) : null]);
    const at = (x, y) => to('mix', Object.assign({}, x ? { a: x } : {}, y ? { b: y } : {}));
    const slot = (name, f, label, pick) => {
      const s = el('div', 'kpr-idea-slot kpr-idea-slot--' + name);
      if (!f) s.append(el('p', 'kpr-idea-title', label), picker(label, (x) => go(pick(x.kp), true)));
      else {
        const drop = button('kpr-pill', 'Другой', () => go(pick(0), true));
        drop.dataset.key = 'drop:' + name;
        s.append(ui.filmCard(f), drop);
      }
      return s;
    };
    const slots = el('div', 'kpr-idea-slots'), swap = button('kpr-pill kpr-idea-swap', '⇄', () => go(at(b, a), true));
    swap.setAttribute('aria-label', 'Поменять местами');
    swap.title = 'Поменять местами';
    swap.dataset.key = 'swap';
    swap.disabled = !a && !b;
    slots.append(slot('a', fa, `Первый ${kindWords().one}`, (kp) => at(kp, b)), swap, slot('b', fb, `Второй ${kindWords().one}`, (kp) => at(a, kp)));
    const random = randomButton('Случайная пара', on, (pair) => go(to('mix', pair), true));
    const out = [head(`Смешать два ${kindWords().few}`, 'Не «похожие на один», а то, что стоит между ними.'), slots, random];
    if (fa && a === b) out.push(note(`Выберите два разных ${kindWords().few}`, `Сейчас на обоих местах один и тот же ${kindWords().one}.`));
    if (!r) return out;
    const names = [r.a, r.b].map((x) => x.ru || x.orig);
    if (!r.items.length) out.push(note('Между ними ничего не нашлось', 'У этих двух нет общих тропинок. Попробуйте другую пару.'));
    else {
      const themes = new Set(r.themes);
      // ряд плашек со своей подписью: от кого это
      const from = (cls, label, list, said = `Общее с ${label}`) => {
        const row = words(list, themes, said);
        row.classList.add(cls);
        row.prepend(el('b', '', 'от ' + label));
        return row;
      };
      out.push(grid(r.items.map((f) => {
        const rows = [from('kpr-idea-a', `«${names[0]}»`, f.from[0]), from('kpr-idea-b', `«${names[1]}»`, f.from[1])];
        if (f.both.length) rows.push(from('kpr-idea-both', 'обоих', f.both, 'Общее с обоими'));
        return withText(f, rows);
      })));
    }
    return out;
  }

  // ---------- дикая смесь ----------
  async function wild(q) {
    const seed = whole(q.get('seed')), at = whole(q.get('at'));
    const r = await ask('wild', { seed, at });
    if (!r.items.length) return [head('Дикая смесь'), note('Редких сочетаний не нашлось', 'Для них нужны дополнения базы, или меньше скрывайте кнопкой «Скрыть лишнее».')];
    const next = button('btn btn-primary kpr-idea-next', 'Ещё', () => go(to('wild', { seed, at: at + 1 })));
    next.dataset.key = 'next';
    const title = head('Дикая смесь');
    const big = el('p', 'kpr-idea-wild');
    big.setAttribute('role', 'status');
    big.textContent = `${cap(r.keys.join(' × '))}: ${count(r.n)}`;
    title.append(big, el('p', 'kpr-idea-sub', `Всего редких сочетаний: ${num(r.total)}. Метки из открытых источников, изредка промахиваются.`), next);
    return [title, grid(r.items.map((f) => ui.filmCard(f)))];
  }

  // ---------- спрятанное золото ----------
  async function gems(q, on) {
    const genre = q.get('g') || '', page = +q.get('p') || 0;
    const r = extras.rated ? await ask('gems', { genre, page }) : null;
    if (!r || !r.ready) {
      const title = head('Спрятанное золото', `${kindWords().title} с высокой оценкой, о которых мало кто знает.`);
      const box = el('div', 'kpr-idea-offer');
      box.append(el('p', '', 'Для этого нужны оценки IMDb. Ваш браузер сам скачает их с datasets.imdbws.com (около 9 МБ) и будет держать у себя; раз в две недели обновит. Без них показывать нечего: выдумывать «золото» мы не станем.'),
        el('p', 'kpr-idea-sub', 'Только для личного использования. ' + IMDB_CREDIT));
      const status = el('p', 'kpr-idea-sub');
      status.setAttribute('role', 'status');
      const b = button('btn btn-primary', 'Включить оценки IMDb (около 9 МБ)', async () => {
        b.disabled = true;
        status.textContent = 'Скачиваю оценки…';
        const ok = await extras.enable(ui.made()).catch((e) => { console.info('[Kinopub: база]', e.message || e); return false; });
        const rec = ok === true ? await extras.ratings() : null;
        if (rec) await ask('ratings', rec);
        if (!on()) return;
        if (rec) { ui.redraw(); return; }
        b.disabled = false;
        status.textContent = ok === 'full' ? 'Не хватило места: оценки не сохранились в браузере, поэтому не включены. Освободите место и нажмите ещё раз.'
          : 'Не получилось скачать. Нужны связь с datasets.imdbws.com и дополнения базы (они скачиваются вместе с ней).';
      });
      b.dataset.key = 'imdb';
      box.append(b, status);
      return [title, box];
    }
    const select = el('select', 'form-select kpr-base-select');
    select.setAttribute('aria-label', 'Жанр');
    select.dataset.key = 'genre';
    for (const [v, text] of [['', 'Любой жанр'], ...r.genres.map((g) => [g, g])]) { const o = el('option', '', text); o.value = v; select.append(o); }
    select.value = genre;
    select.addEventListener('change', () => go(to('gems', select.value ? { g: select.value } : {}), true));
    const bar = el('div', 'kpr-base-filters');
    const next = button('kpr-pill', 'Ещё', () => go(to('gems', Object.assign({ p: (r.page + 1) % r.pages }, genre ? { g: genre } : {}))));
    next.dataset.key = 'next';
    next.disabled = r.pages < 2;
    bar.append(select, el('span', 'kpr-base-found', `Нашлось: ${num(r.found)} · страница ${r.page + 1} из ${r.pages}`), next);
    const off = button('btn btn-secondary btn-sm', 'Выключить оценки IMDb', async () => {
      await extras.disable();
      await ask('ratings', null).catch(() => {});
      ui.unrate();
      if (on()) ui.redraw();
    });
    off.dataset.key = 'off';
    const out = [head('Спрятанное золото', 'Высокая оценка IMDb при малой известности. Оценки с поправкой на число голосов и на щедрость зрителей страны.'), bar];
    out.push(r.items.length ? grid(r.items.map((f) => ui.filmCard(f))) : note('Ничего не нашлось', 'В этом жанре таких нет.'), off);
    return out;
  }

  // ---------- о базе ----------
  const SOURCES = [
    ['Wikidata', 'https://www.wikidata.org/', 'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/', 'Фильмы и сериалы, жанры, люди, серии, места съёмок, часть тем.',
      'Отдана в общественное достояние: можно всё, без условий.'],
    ['Википедия, английская и русская', 'https://ru.wikipedia.org/', 'CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/', 'Темы из категорий статей о фильмах. Авторы — участники Википедии.',
      'Можно брать, если назвать источник и отдать результат на той же лицензии.'],
    ['OMDb.org', 'https://www.omdb.org/', 'CC BY 2.0 DE', 'https://creativecommons.org/licenses/by/2.0/de/', 'Категории и ключевые слова.',
      'Можно брать и переделывать, если назвать источник.'],
    ['Tag Genome 2021, MovieLens (GroupLens)', 'https://grouplens.org/datasets/movielens/tag-genome-2021/', 'CC BY-NC 3.0', 'https://creativecommons.org/licenses/by-nc/3.0/',
      '«Ощущения» фильмов. Dmitrii Kotkov, Alexandr Maslov, Mats Neovius (2021); Jesse Vig, Shilad Sen, John Riedl (2012).',
      'Только некоммерческое использование: эта база бесплатна, и на ней никто не зарабатывает.'],
    ['Wikipedia Clickstream', 'https://dumps.wikimedia.org/other/clickstream/', 'CC0 1.0', 'https://creativecommons.org/publicdomain/zero/1.0/',
      'Обезличенные переходы читателей между статьями Википедии: из них «Читатели Википедии переходят отсюда».',
      'Отдана в общественное достояние: можно всё, без условий.'],
  ];
  function outer(text, url) {
    const a = el('a', '', text);
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener noreferrer';
    return a;
  }
  async function about() {
    const r = await ask('about');
    const roll = el('div', 'kpr-about'), date = String(r.made).slice(0, 10).split('-').reverse().join('.');
    const figures = el('dl', 'kpr-about-figures');
    const figure = (n, label) => { const d = el('div'); d.append(el('dt', '', label), el('dd', '', num(n))); figures.append(d); };
    figure(r.films, baseKind() === 'all' ? 'фильмов и сериалов' : kindWords().many);
    figure(r.topics, 'тем');
    if (r.feels) figure(r.feels, 'ощущений');
    figure(r.people, 'людей');
    figure(r.links, 'связей между ними');
    roll.append(el('p', 'kpr-about-kicker', 'База фильмов'), figures, el('p', 'kpr-idea-sub', 'Собрана ' + date + (r.plus ? '' : '. Дополнения (подробные темы и ощущения) сейчас не скачаны.')),
      el('h3', 'kpr-about-h', 'В ролях источников'));
    for (const [name, url, lic, licUrl, what, why] of SOURCES) {
      const block = el('section', 'kpr-about-source'), title = el('h4'), line = el('p', 'kpr-about-lic');
      title.append(outer(name, url));
      line.append('Лицензия: ', outer(lic, licUrl));
      block.append(title, el('p', '', what), line, el('p', 'kpr-about-why', why));
      roll.append(block);
    }
    const imdb = el('section', 'kpr-about-source'), t = el('h4'), line = el('p', 'kpr-about-lic');
    t.append(outer('IMDb, отдельно', 'https://developer.imdb.com/non-commercial-datasets/'));
    line.append(IMDB_CREDIT);
    imdb.append(t, el('p', '', 'Оценки — только после кнопки в «Спрятанном золоте».' + (r.rated ? ` Сейчас включены: ${count(r.rated)} с оценкой.` : '')), line,
      el('p', 'kpr-about-why', 'Для личного некоммерческого использования: файл ваш браузер берёт у самого IMDb и хранит только у себя.'));
    const map = el('section', 'kpr-about-source'), mt = el('h4'), ml = el('p', 'kpr-about-lic');
    mt.textContent = 'Карта кино';
    ml.append('Лицензия: ', outer('CC BY-SA 4.0', 'https://creativecommons.org/licenses/by-sa/4.0/'));
    map.append(mt, el('p', '', 'Раскладка построена по темам из тех же источников (Википедия, OMDb.org, Wikidata).'), ml);
    roll.append(map, imdb, el('h3', 'kpr-about-h', 'А ещё'),
      el('p', '', 'Постеры показываются с Кинопоиска по номеру фильма. Данные отобраны, переведены, объединены и переупакованы; авторы источников это не проверяли и не одобряли. Гарантий нет.'),
      el('p', 'kpr-about-end', 'Конец'));
    return [head('О базе'), roll];
  }

  // on(): экран всё ещё тот, ради которого считали
  async function draw(q, on) {
    const run = { like, mix, wild, gems, about }[q.get('tool')];
    if (!run) return null;
    return run(q, on);
  }
  // дикой смеси нужно зерно: ставим его в адрес, чтобы «Назад» показывал то же
  const complete = (q) => (q.get('tool') === 'wild' && !whole(q.get('seed')) ? to('wild', { seed: rnd() }) : '');
  const title = (q) => ({ like: 'Как этот, но…', mix: 'Смешать два', wild: 'Дикая смесь', gems: 'Спрятанное золото', about: 'О базе' })[q.get('tool')];

  return { tiles, draw, keys, complete, title, to };
};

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

const rikiMyFilms = (() => {
  // вся разметка сайта, на которую мы смотрим, здесь
  const SEL = {
    card: 'a.kp-poster, .kp-item-row',
    link: 'a[href*="/item/view/"]',
    title: '.kp-item-row-name, .kp-poster-title',
    sub: '.kp-item-row-sub, .kp-poster-sub',
    meta: '.kp-item-row-meta, .kp-poster-sub, time, [class*="year"]',
    kind: '.kp-type',
    user: 'a[href^="/watchlist/"]',
  };
  const ID = /\/item\/view\/(\d+)/;
  const PAUSE = 1200, WAIT = 20000;

  const text = (n) => (n ? n.textContent.replace(/\s+/g, ' ').trim().slice(0, 200) : '');
  // у сериала «2011-2019» и «2011-...» год — первый
  const yearIn = (s) => { const m = /(?:^|[^\d])((?:19|20)\d\d)(?![\d.:-])/.exec(String(s || '').replace(/((?:19|20)\d\d)\s*[-–—]\s*(?:(?:19|20)\d\d(?![-.]\d)|\.{3}|…)/g, '$1')); return m ? +m[1] : 0; };

  // в сетке постеров года текстом нет; берём его из атрибутов, если сайт его туда положил. Голое число в подсказке не год: это может быть название
  const ATTRS = ['title', 'data-bs-title', 'data-bs-content', 'data-original-title', 'aria-label', 'alt'];
  function yearAttr(card) {
    for (const n of [card, ...card.querySelectorAll('*')]) {
      const own = /^(?:19|20)\d\d$/.exec(n.getAttribute('data-year') || '');
      if (own) return +own[0];
      // наши кнопки на обложке год не несут
      if (String(n.className).includes('kpr-')) continue;
      for (const a of ATTRS) {
        const m = /\(((?:19|20)\d\d)\)|(?:^|[^\d])((?:19|20)\d\d)\s*(?:г\.|год)|Год(?: выхода)?:?\s*((?:19|20)\d\d)/.exec(n.getAttribute(a) || '');
        if (m) return +(m[1] || m[2] || m[3]);
      }
    }
    return 0;
  }

  // ---------- хранилище ----------
  // отдельно на каждый аккаунт, если его видно по странице (ссылка «Я смотрю»); иначе общее
  let user = null;
  function account() {
    const a = D.querySelector(SEL.user), m = a && /^\/watchlist\/([^/?#]{1,64})/.exec(a.getAttribute('href'));
    if (m) { if (user !== m[1]) { user = m[1]; if (GM_getValue('mf.user') !== user) GM_setValue('mf.user', user); } }
    if (user === null) user = String(GM_getValue('mf.user', '') || '');
    return user;
  }
  const key = () => 'mf:' + account();
  const obj = (x) => (x && typeof x === 'object' ? x : {});
  const read = () => { const o = obj(GM_getValue(key(), null)); return { f: obj(o.f), x: obj(o.x), s: obj(o.s) }; };
  const listeners = new Set();
  let reason = '';   // откуда изменение: 'check' — ответ сайта на наведение, 'collected' — конец сбора
  const tell = (why = reason) => { for (const f of listeners) f(why); };
  // каждое изменение — чтение, правка, запись: соседняя вкладка могла успеть своё
  function change(run) {
    rikiBackup.touch();   // снимок прежнего, первый раз за день
    const data = read();
    if (run(data) === false) return false;
    GM_setValue(key(), data);
    tell();
    return true;
  }
  // запись о фильме; true, если что-то изменилось
  function put(data, k, info, site) {
    const old = data.f[k];
    delete data.x[k];
    if (info.kp) delete data.x['k' + info.kp];
    // тот же фильм, отмеченный раньше только на карте, теперь виден и на сайте
    if (info.kp && k !== 'k' + info.kp) delete data.f['k' + info.kp];
    const next = [info.title || (old && old[0]) || '', info.sub || (old && old[1]) || '', info.year || (old && old[2]) || 0,
      info.kp || (old && old[3]) || 0, (old && old[4]) || Date.now(), site];
    if (!next[0] && !next[3]) return false;
    // old[6] < 0: пришёл из копии, этот сайт его ещё не подтверждал
    if (old && old.slice(0, 6).join('\u0001') === next.join('\u0001') && !(site === 1 && old[6] < 0)) return false;
    next.push(site === 1 ? (old && old[5] === 1 && old[6] > 0 && old[6]) || Date.now() : 0);
    if (old && old[7]) next.push(old[7]);
    data.f[k] = next;
    return true;
  }
  const drop = (data, k) => {
    if (!data.f[k]) return false;
    const kp = data.f[k][3];
    delete data.f[k];
    data.x[k] = Date.now();   // когда снято: старая копия из файла это не вернёт
    if (kp) data.x['k' + kp] = data.x[k];   // сайт потом скажет «просмотрен»: снятое человеком не возвращаем
    return true;
  };
  // для кнопки «Просмотрено» на постере
  const add = (id, info = {}) => change((d) => put(d, String(id), info, 1));
  // сайт говорит «просмотрен» (проверка или история): фильм становится «вашим», кроме снятых человеком
  const seenOnSite = (id, info) => change((d) => (d.x[String(id)] || (info.kp && d.x['k' + info.kp]) ? false : put(d, String(id), info, 1)));
  const remove = (id) => change((d) => {
    if (drop(d, String(id))) return true;
    if (d.x[String(id)]) return false;
    d.x[String(id)] = Date.now();
  });
  // снимок берёт данные сразу, до очистки
  const clear = () => { stopBulk(); jobs.length = 0; rikiBackup.snapshot('перед очисткой'); GM_setValue(key(), { f: {}, x: {}, s: {} }); tell(); };

  // всё для карты: записи, новые первыми
  function all() {
    const d = read();
    const list = Object.entries(d.f).filter((x) => Array.isArray(x[1])).sort((a, b) => b[1][4] - a[1][4]);
    return { entries: list.map(([k, x]) => [k, x[0], x[1], x[2], x[3], x[5]]), serials: Object.keys(d.s).length,
      when: Object.fromEntries(list.map(([k, x]) => [k, x[4]])) };   // когда добавлен: для «Таблицы»
  }

  // ---------- карточка сайта ----------
  function cardInfo(card) {
    const link = card.matches('a') ? card : card.querySelector(SEL.link);
    const href = (link && link.getAttribute('href')) || '';
    const id = (ID.exec(href) || [])[1] || card.getAttribute('data-kp-item');
    if (!id || !/^\d+$/.test(id)) return null;
    const title = text(card.querySelector(SEL.title)), sub = text(card.querySelector(SEL.sub));
    const meta = [...card.querySelectorAll(SEL.meta)].map(text).join(' · ');
    const year = yearIn(meta) || yearIn((/\((?:19|20)\d\d\)\s*$/.exec(title) || [''])[0]) || yearAttr(card);
    const serial = card.dataset.kprSerial === '1' || kpFind.serial({ kind: text(card.querySelector(SEL.kind)), href, meta });
    return { id, title, sub, year, serial };
  }
  const seenOn = (card) => card.classList.contains('is-watched') || !!card.querySelector('input[data-kp-watching]:checked');
  const serialPath = () => /^\/(serial|docuserial|tvshow)(\/|$)/.test(location.pathname);

  // ---------- попутный сбор, без запросов ----------
  let watcher = null, timer = 0;
  const marked = new Map(), unmarked = new Set(), unflag = new Map();
  const own = new Set();   // фильмы, чьи карточки сейчас перекрашивает наша же отметка с карты
  function flush() {
    clearTimeout(timer);
    timer = 0;
    if (!marked.size && !unmarked.size && !unflag.size) return;
    change((d) => {
      let yes = false;
      for (const [id, x] of marked) {
        if (x.serial) { if (!d.s[id]) { d.s[id] = 1; delete d.f[id]; yes = true; } } else if (put(d, id, x, 1)) yes = true;
      }
      for (const id of unmarked) if (drop(d, id)) yes = true;
      // свежая страница сервера важнее памяти: фильм был отмечен на сайте, а теперь в списке без отметки — гаснет.
      // Без записи в x: отметят снова (например, с телефона) — вернётся
      for (const [id, at] of unflag) {
        const x = d.f[id];
        if (x && x[5] === 1 && !(x[6] < 0) && (x[6] || x[4]) < at && !marked.has(id) && !own.has(id) && !busy(id)) { delete d.f[id]; yes = true; }
      }
      marked.clear();
      unmarked.clear();
      unflag.clear();
      return yes;
    });
  }
  const later = () => { if (!timer) timer = setTimeout(flush, 600); };
  // fresh: отметку поставили сейчас. Иначе это то, что нарисовал сервер: снятое здесь старой копией страницы не вернётся
  function note(card, fresh) {
    if (!seenOn(card)) return;
    const x = cardInfo(card);
    if (!x || own.has(x.id) || (!fresh && read().x[x.id])) return;
    if (serialPath()) x.serial = true;
    unmarked.delete(x.id);
    marked.set(x.id, x);
    later();
  }
  function unmark(card) {
    const x = cardInfo(card);
    if (!x || own.has(x.id)) return;
    marked.delete(x.id);
    unmarked.add(x.id);
    later();
  }
  // на странице фильма не смотрим вовсе: там плеер всё время меняет разметку
  function watch() {
    if (watcher) { watcher.disconnect(); watcher = null; }
    if (!R.val('filmbase') || FILM_PAGE.test(location.pathname)) return;
    const main = D.querySelector('main#content');
    if (!main) return;
    for (const c of main.querySelectorAll(SEL.card)) note(c);
    watcher = new MutationObserver((list) => {
      for (const r of list) {
        const t = r.target;
        if (r.type === 'attributes') {
          if (!t.matches(SEL.card)) continue;
          if (t.classList.contains('is-watched')) note(t, true);
          else if (/(^|\s)is-watched(\s|$)/.test(r.oldValue || '')) unmark(t);
          continue;
        }
        for (const n of r.addedNodes) {
          if (n.nodeType !== 1) continue;
          if (n.matches(SEL.card)) note(n);
          else for (const c of n.querySelectorAll(SEL.card)) note(c);
        }
      }
    });
    watcher.observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'], attributeOldValue: true });
  }

  // ---------- отметка на сайте ----------
  // stop: сигнал того, кто спрашивал (ушли со страницы) — обрывает и чтение ответа
  async function timed(run, stop) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), WAIT), off = () => ctl.abort();
    if (stop) { if (stop.aborted) off(); else stop.addEventListener('abort', off); }
    try { return await run(ctl.signal); } finally { clearTimeout(t); if (stop) stop.removeEventListener('abort', off); }
  }
  // один запрос поиска сайта: фильмы из выдачи, а при serial — только то, что точно сериал (3D не берём никогда).
  // card — сама карточка из ответа (чужой документ)
  async function search(query, stop, serial) {
    const html = await timed(async (signal) => {
      const r = await fetch(new URL('/item/search' + '?' + new URLSearchParams({ query }), location.origin),
        { credentials: 'same-origin', redirect: 'manual', signal });
      if (!r.ok) throw Object.assign(new Error('поиск: ответ ' + r.status), { status: r.status || 302 });
      return r.text();
    }, stop);
    const main = new DOMParser().parseFromString(html, 'text/html').querySelector('main#content');
    if (!main) throw new Error('поиск: незнакомая страница');
    const rows = [];
    for (const card of main.querySelectorAll(SEL.card)) {
      const c = cardInfo(card);
      if (!c || c.serial !== serial || /3d/i.test(text(card.querySelector(SEL.kind)))) continue;
      rows.push({ id: c.id, names: [c.title, /^[\s\d·,.-]*$/.test(c.sub) ? '' : c.sub], year: c.year, seen: seenOn(card), serial, card });
    }
    return { rows, more: !!main.querySelector('.pagination') };
  }
  // есть ли фильм на сайте: { state: 'yes', row: { id, seen, card } } | 'no' | 'doubt'. Не нашёлся сразу — одна попытка только по русскому.
  // stop — сигнал отмены; тогда же, если пошло видео, вторая попытка не делается: { state: 'later' }
  async function lookup(film, stop) {
    const query = kpFind.query(film.ru, film.orig);
    if (!query || !film.year) return { state: 'doubt' };
    const ask = async (q) => {
      const page = await search(q, stop, !!film.show), r = kpFind.pick(page.rows, film);
      return r.state === 'no' && page.more ? { state: 'doubt' } : r;
    };
    const first = await ask(query);
    if (first.state === 'yes' || !film.ru || query === film.ru) return first;
    await new Promise((ok) => setTimeout(ok, PAUSE));
    if (stop && (stop.aborted || playing())) return { state: 'later' };
    const second = await ask(film.ru);
    return second.state === 'no' ? first : second;
  }
  async function findOnSite(x) {
    const [title, sub, year] = x;
    const r = await lookup({ ru: title, orig: sub || title, year });
    return r.state === 'yes' ? { id: r.row.id, seen: r.row.seen } : null;
  }

  // ---------- есть ли на сайте: по задержке на фильме, по одному запросу за раз, с паузой ----------
  let shut = false, checks = Promise.resolve(), checkedAt = 0;   // shut: сайт просит притормозить или не пускает
  const unsure = new Set();
  const playing = () => [...D.querySelectorAll('video')].some((v) => !v.paused);
  // очередь общая: проверки на карте и карточки «Похожих» — по одной, с паузой
  function queued(run) {
    const next = checks.then(async () => {
      const wait = checkedAt + PAUSE - Date.now();
      if (wait > 0) await new Promise((ok) => setTimeout(ok, wait));
      return run();
    });
    checks = next.catch(() => {});
    return next;
  }
  // спросить сайт и запомнить ответ. absent: «нет на сайте» запоминать и для базы — тогда месяц «Моя карта» фильм не советует
  async function ask(film, stop, absent) {
    const r = await lookup(film, stop);
    rikiSiteCards.keep(film.kp, r);
    reason = 'check';
    try {
      if (r.state === 'yes') {
        noteSite(film.kp, true, r.row.id, r.row.seen);
        // «Моя карта» только про фильмы: у части сериалов есть фильм с тем же названием и годом
        if (r.row.seen && !film.show && R.val('filmbase')) seenOnSite(r.row.id, { title: film.ru || film.orig, sub: film.orig, year: film.year, kp: film.kp });
      } else if (r.state === 'no' && absent) noteSite(film.kp, false);
      else if (r.state === 'doubt') unsure.add(film.kp);
    } finally { reason = ''; }
    return r;
  }
  function check(film) {
    return queued(async () => {
      if (shut || !film.kp || !film.year || unsure.has(film.kp) || readSite()[film.kp] || playing()) return;
      try {
        await ask(film, undefined, true);
      } catch (e) {
        if (e && [429, 403, 302].includes(e.status)) shut = true; else unsure.add(film.kp);
        console.warn('[Kinopub: мои фильмы] проверка на сайте:', e && e.message);
      }
      checkedAt = Date.now();
    });
  }
  // для карточки сайта (similar.js): ответ из кеша site-cards.js, иначе lookup, или { state: 'later' } — сейчас не спрашивали
  // (видео, отмена). Отказ сайта — исключением: когда спрашивать снова, решает вызывающий. Один фильм дважды сразу не спрашиваем
  const pending = new Map();   // номер КП -> [обещание, сигнал спросившего]
  function find(film, stop) {
    const same = pending.get(film.kp);
    if (same && !same[1].aborted) return same[0];
    const next = queued(async () => {
      if (stop.aborted) return { state: 'later' };
      const kept = rikiSiteCards.get(film.kp);
      if (kept) return kept;
      if (playing()) return { state: 'later' };
      if (unsure.has(film.kp)) return { state: 'doubt' };
      try {
        return await ask(film, stop);
      } catch (e) {
        if (stop.aborted) return { state: 'later' };
        if (![429, 403, 302].includes(e && e.status)) unsure.add(film.kp);
        throw e;
      } finally { checkedAt = Date.now(); }
    });
    pending.set(film.kp, [next, stop]);
    const done = () => { const x = pending.get(film.kp); if (x && x[0] === next) pending.delete(film.kp); };
    next.then(done, done);
    return next;
  }
  // строка для карточки
  function onSite(kp) {
    const v = readSite()[kp];
    if (v) return 'На Kinopub: ' + (v[1] ? (v[3] ? 'есть, просмотрен' : 'есть, не просмотрен') : 'нет');
    return unsure.has(kp) ? 'На Kinopub: не удалось определить' : shut ? 'На Kinopub: сайт пока не отвечает на проверки' : '';
  }

  // ---------- сбор из истории: только чтение, по странице за раз ----------
  // Берутся только карточки фильмов с отметкой «просмотрено». Сама запись в истории, дата и позиция ничего не значат и не хранятся.
  // col:<логин> = { next: с какой страницы продолжать, page, total, n: собрано, ids, again: повторный обход } | { done, n, ids }
  const colKey = () => 'col:' + account();
  let col = null, stopCol = false;
  const pause = (ms) => new Promise((ok) => setTimeout(ok, ms));
  const pageOf = (u) => +u.searchParams.get('page') || 1;
  const STOPPED = {
    429: 'Сайт просит подождать. Нажмите позже — продолжим с того же места.',
    403: 'Сайт не пускает. Нажмите позже — продолжим с того же места.',
    302: 'Сайт просит войти. Войдите на Kinopub и нажмите ещё раз.',
  };
  async function collect() {
    if (col && col.running) return;
    const saved = obj(GM_getValue(colKey(), null));
    const st = saved.next ? saved : { next: '/history', page: 0, total: 0, n: 0, ids: [], again: !!saved.done };
    let message = '';
    stopCol = false;
    col = { ...st, running: true };
    tell();
    try {
      while (st.next && !stopCol) {
        if (playing()) { col.note = 'пауза: идёт фильм'; tell(); await pause(2000); continue; }
        const url = new URL(st.next, location.origin);
        const r = await timed((signal) => fetch(url, { credentials: 'same-origin', redirect: 'manual', signal }));
        if (!r.ok) throw Object.assign(new Error('история: ответ ' + r.status), { status: r.status || 302 });
        const main = new DOMParser().parseFromString(await r.text(), 'text/html').querySelector('main#content');
        if (!main) throw new Error('история: незнакомая страница');
        // у истории есть отдельная вкладка фильмов: сериалы не листаем
        if (!st.page && !url.pathname.endsWith('/movie')) {
          const tab = main.querySelector('a[href^="/history/index/"][href$="/movie"]');
          if (tab) { st.next = tab.getAttribute('href'); await pause(PAUSE); continue; }
        }
        const cards = [...main.querySelectorAll(SEL.card)], marked = cards.filter(seenOn);
        if (!st.page && cards.length && !marked.length) {
          message = 'На странице истории есть фильмы, но ни одной отметки «просмотрено». Собирать по этой странице нечего.';
          break;
        }
        let fresh = 0;
        for (const card of marked) {
          const c = cardInfo(card);
          if (!c || c.serial) continue;
          const d = read();
          if (d.f[c.id] || d.x[c.id]) continue;   // уже есть или снято человеком
          fresh++;
          if (seenOnSite(c.id, { title: c.title, sub: c.sub, year: c.year })) { st.n++; st.ids.push(c.id); }
        }
        const links = [...main.querySelectorAll('.pagination a[href]')].map((a) => new URL(a.getAttribute('href'), url));
        const cur = pageOf(url), after = links.find((u) => u.pathname.startsWith('/history') && pageOf(u) === cur + 1);
        st.page++;
        st.total = Math.max(st.total, cur, ...links.map(pageOf));
        // повторный обход: целая страница отмеченного уже известна — дальше только старое
        st.next = after && !(st.again && marked.length && !fresh) ? after.pathname + after.search : '';
        GM_setValue(colKey(), st.next ? st : { done: 1, n: st.n, ids: st.ids });
        col = { ...st, running: true };
        tell();
        if (st.next) await pause(PAUSE);
      }
    } catch (e) {
      message = STOPPED[e && e.status] || 'Не получилось прочитать страницу истории. Нажмите ещё раз — продолжим.';
      console.warn('[Kinopub: мои фильмы] сбор из истории:', e && e.message);
    }
    col = { ...st, running: false, message, finished: !st.next && !message };
    if (st.n) rikiBackup.touch(true);   // после сбора сегодняшний снимок должен быть полным
    tell('collected');
  }
  const stopCollect = () => { stopCol = true; };
  const collecting = () => col;

  // ---------- очередь к сайту ----------
  // на сайт пишем только по щелчку человека; по одному фильму за раз, с паузой
  const jobs = [];   // { k, on, entry, bulk }
  let working = null, bulk = null;   // bulk: { done, total }
  const busy = (k) => (working && working.k === k) || jobs.some((j) => j.k === k);
  const setSite = (k, site) => change((d) => { if (!d.f[k]) return false; d.f[k][5] = site; d.f[k][6] = site === 1 ? Date.now() : 0; });
  async function send(job) {
    let { k } = job;
    const entry = job.entry;
    let id = k[0] === 'k' ? '' : k, seen = null;
    try {
      if (!id) {
        const found = await findOnSite(entry);
        if (!found) { setSite(k, 2); return; }
        ({ id, seen } = found);
      }
      // отметку шлём только точному фильму
      const kind = await R.site.kind(id);
      if (kind === 'serial') { if (job.on) setSite(k, 2); return; }
      if (kind !== 'film') throw new Error('тип неизвестен');
      // пока искали и проверяли, отметку могли снять
      if (job.gone) return;
      if (k !== id) {
        change((d) => { const x = d.f[k]; if (!x) return false; d.f[id] = x; delete d.f[k]; delete d.x[id]; });
        k = job.k = id;
      }
      own.add(id);
      try {
        if (seen !== job.on) await R.site.mark(id, job.on); else R.site.painted(id, job.on);
      } finally { setTimeout(() => own.delete(id), 0); }   // после того как наблюдатель увидит перекраску
      if (job.on) setSite(k, 1);
      R.changed();
    } catch (e) {
      if (e && e.cancelled) return;
      // снять не получилось: свежая страница сайта вернёт фильм на карту
      if (!job.on && k[0] !== 'k') change((d) => { if (!d.x[k]) return false; delete d.x[k]; });
      console.warn('[Kinopub: мои фильмы] отметка на сайт не прошла:', e && e.message);
      if (job.on) setSite(k, 3);
      // сайт просит притормозить или не пускает: остальное не шлём
      if (e && (e.status === 429 || e.status === 403 || e.status === 302)) { for (const j of jobs.splice(0)) if (j.on) setSite(j.k, 3); bulk = null; }
    }
  }
  async function pump() {
    if (working || !jobs.length) return;
    working = jobs.shift();
    tell();
    await send(working);
    if (working.bulk && bulk) { bulk.done++; if (!jobs.some((j) => j.bulk)) bulk = null; }
    await new Promise((ok) => setTimeout(ok, PAUSE));
    working = null;
    tell();
    pump();
  }
  function unqueue(k) {
    for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].k === k) jobs.splice(i, 1);
    if (working && working.k === k) working.gone = true;
  }
  // отметка с карты. send: уходит ли она на сайт (в быстром старте — нет, только общей кнопкой)
  function mark(film, toSite) {
    const k = 'k' + film.kp;
    change((d) => put(d, k, { title: film.ru || film.orig, sub: film.orig, year: film.year, kp: film.kp }, 0));
    if (toSite) queue([k]);
  }
  function queue(keys, asBulk) {
    const d = read();
    let n = 0;
    for (const k of keys) {
      const x = d.f[k];
      if (!x || x[5] === 1 || busy(k)) continue;
      jobs.push({ k, on: true, entry: x, bulk: !!asBulk });
      n++;
    }
    if (asBulk && n) bulk = { done: bulk ? bulk.done : 0, total: (bulk ? bulk.total : 0) + n };
    pump();
  }
  // снять отметку по всем записям фильма; что было на сайте, снимается и там. Возвращает «вернуть»
  function unmarkKeys(keys) {
    const d = read(), was = keys.map((k) => [k, d.f[k]]).filter((x) => x[1]);
    const sent = [];
    for (const [k, x] of was) {
      const flying = working && working.k === k;
      unqueue(k);
      if (k[0] !== 'k' && (x[5] === 1 || flying)) sent.push([k, x]);
    }
    change((data) => { for (const [k] of was) drop(data, k); });
    for (const [k, x] of sent) jobs.push({ k, on: false, entry: x });
    pump();
    return () => {
      for (const [k] of sent) unqueue(k);
      // [7]: когда вернули. Без этого копия, снятая между «снял» и «вернул», считалась бы новее
      change((data) => { for (const [k, x] of was) { const y = x.slice(); while (y.length < 7) y.push(0); y[7] = Date.now(); data.f[k] = y; delete data.x[k]; } });
      for (const [k, x] of sent) jobs.push({ k, on: true, entry: x });
      pump();
    };
  }
  function stopBulk() {
    for (let i = jobs.length - 1; i >= 0; i--) if (jobs[i].bulk) jobs.splice(i, 1);
    bulk = null;
    tell();
  }
  const waiting = () => Object.entries(read().f).filter(([k, x]) => x[5] === 0 && !busy(k)).map((x) => x[0]);

  function start() { if (!R.val('filmbase')) { watch(); return; } account(); watch(); }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start, { once: true }); else start();
  D.addEventListener('kp-softnav:before', () => { flush(); if (watcher) { watcher.disconnect(); watcher = null; } });
  D.addEventListener('kp-softnav:load', start);
  window.addEventListener('pagehide', flush);
  R.on('filmbase', start);

  // для кнопки «Просмотрено» и разбора карточек (catalog-seen.js)
  R.myFilms = {
    add, remove,
    card: (card, on) => { const x = cardInfo(card); if (x && !x.serial) { if (on) add(x.id, x); else remove(x.id); } },
    unflagged: (id, at) => { if (R.val('filmbase')) { unflag.set(String(id), at); later(); } },
  };
  return {
    account, raw: read, change, tell, add, remove, clear, all, mark,cardInfo, seenOn, lookup, check, find, onSite, seenOnSite, collect, stopCollect, collecting, unmark: unmarkKeys, queue, waiting, stopBulk, busy,
    progress: () => bulk && { done: bulk.done, total: bulk.total },
    listen: (f) => { listeners.add(f); return () => listeners.delete(f); },
  };
})();

(() => {
  const check = () => {
    for (const n of D.querySelectorAll('.kpr-absent')) n.remove();
    if (location.pathname.replace(/\/+$/, '') !== '/item/search') return;
    const h = new URLSearchParams(location.hash.slice(1));
    const kp = +h.get('kpid'), year = +h.get('kpy'), name = h.get('kpn') || '';
    const page = D.querySelector('main#content .kp-page');
    if (h.get('kpx') !== '1' || !kp || !year || !name || !page) return;
    const cards = [...page.querySelectorAll('.kp-item-row, a.kp-poster')];
    const rows = [];
    for (const card of cards) {
      const c = rikiMyFilms.cardInfo(card);
      if (!c || c.serial !== (h.get('kps') === '1') || /3d/i.test((card.querySelector('.kp-type') || {}).textContent || '')) continue;
      rows.push({ id: c.id, names: [c.title, c.sub], year: c.year, seen: rikiMyFilms.seenOn(card) });
    }
    const found = kpFind.pick(rows, { ru: name, orig: h.get('kpo') || name, year });
    if (found.state === 'yes') { noteSite(kp, true, found.row.id, found.row.seen); return; }
    // не вышло по «русское / оригинал»: одна попытка по русскому названию (метка kpr, чтобы не по кругу)
    const asked = new URLSearchParams(location.search).get('query');
    if (!h.has('kpr') && asked !== name) {
      h.set('kpr', '1');
      location.replace('/item/search' + '?' + new URLSearchParams({ query: name }) + '#' + h);
      return;
    }
    // выдача в несколько страниц: фильм может быть дальше
    if (found.state === 'doubt' || page.querySelector('.pagination')) return;
    noteSite(kp, false);
    const line = el('div', 'kpr-absent alert alert-warning', `${name} (${year}) на Kinopub не нашёлся.${cards.length ? ' Ниже просто похожие по словам результаты.' : ''}`);
    const out = (text, href) => { const a = newTab(el('a', 'alert-link', text)); a.href = href; return a; };
    line.append(' Что это за фильм: ', out('Кинопоиск', kpPage(kp)), ', ',
      out('IMDb', 'https://www.imdb.com/find/?q=' + encodeURIComponent(`${h.get('kpo') || name} ${year}`)), '.');
    line.setAttribute('role', 'status');
    page.prepend(line);
  };
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', check, { once: true }); else check();
  D.addEventListener('kp-softnav:load', check);
})();

function rikiMyGraph(it, q) {
  const { row, by, more, d, wTag, telling, pw, scoreOf, year: thisYear } = it;
  const MAIN = 4, THEME_MAX = 1000;
  const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');

  // ---------- указатели, один раз ----------
  const ix = row.myIndex || (row.myIndex = (() => {
    const names = new Map(), reasons = new Map(), tagCount = more.tags.map(() => 0);
    const push = (m, k, v) => { const a = m.get(k); if (a) a.push(v); else m.set(k, [v]); };
    for (const r of row.values()) {
      for (const t of new Set([norm(r[6]), norm(r[7])])) if (t) push(names, t, r);
      const x = by.get(r[0]);
      if (x) for (const i of x[0]) tagCount[i]++;
    }
    // из дополнений приходят и ярлыки формы и обстановки: в скопление и причину они не годятся
    const SHAPE = ['эпик', 'говорящие животные', 'эксцентрическая комедия', 'в кинотеатре и на съёмках', 'в школе', 'пустыня', 'поезда', 'корабли и море', 'острова', 'необитаемый остров',
      'инвалидность', 'болезнь', 'приятельское кино', 'братья и сёстры', 'смерть и горе', 'отель', 'усыновление и сироты', 'принцессы и принцы', 'медведи, волки и хищники', 'собаки', 'кошки', 'лошади', 'животные', 'праздники', 'рождество', 'свадьба',
      'предрассудки и гомофобия', 'любовный треугольник', 'соперничество', 'предательство', 'музыканты', 'знаменитости и слава', 'деньги и долги', 'бедность', 'богачи'];
    const theme = more.tags.map((t, i) => !!telling[i] && !SHAPE.includes(t) && tagCount[i] <= THEME_MAX && wTag[i] >= 3);
    const keys = (kp) => {
      const x = by.get(kp);
      if (!x) return [];
      const out = [];
      for (const p of x[1]) out.push('d' + p);
      for (let j = 0; j < x[2].length && j < MAIN; j++) out.push('a' + x[2][j]);
      for (const s of x[3]) out.push('s' + s);
      // тема — причина, только если связь фильма с ней не слабая (сила 2–3 в дополнениях)
      for (const t of x[0]) if (theme[t] && pw(kp, t) > 1) out.push('t' + t);
      return out;
    };
    for (const r of row.values()) if (r[1] <= thisYear) for (const k of keys(r[0])) push(reasons, k, r);
    return { names, reasons, keys, series: new Map() };
  })());

  // таблица для отсечки: её правила проверяет основной поток
  if (q.table) return [...row.values()].map((r) => ({ kp: r[0], year: r[1], min: r[2], countries: r[4].map((i) => d.countries[i]), rate: scoreOf(r)[0], votes: scoreOf(r)[1] }));

  // серия по-русски и коротко: «серия фильмов о Человеке-пауке» называется по общему началу названий её фильмов
  const seriesName = (i) => {
    const known = ix.series.get(i);
    if (known) return known;
    let name = more.series[i];
    const about = /^(?:(?:серия|цикл|трилогия|дилогия|тетралогия)(?: [а-яё-]*фильмов)?|(?:мульт)?фильмы) (?:о|об|про|по вселенной) /i;
    if (about.test(name)) {
      const heads = new Map(), films = ix.reasons.get('s' + i) || [];
      for (const r of films) {
        const head = String(r[6] || '').split(/\s*[:.(]|\s+\d|\s+[—–]\s/)[0].trim();
        if (head.length > 3) heads.set(head, (heads.get(head) || 0) + 1);
      }
      const best = [...heads].sort((a, b) => b[1] - a[1] || a[0].length - b[0].length)[0];
      if (best && best[1] >= 2 && best[1] >= films.length * .3) name = best[0];
    } else name = name.replace(/^(серия фильмов|цикл фильмов|фильмы)\s+/i, '').replace(/^«(.*)»$/, '$1');
    name = name.replace(/^Кинематографическая вселенная /i, 'Вселенная ');
    if (/ о Средиземье$/.test(name)) name = 'Средиземье';
    name = name.charAt(0).toUpperCase() + name.slice(1);
    ix.series.set(i, name);
    return name;
  };

  const yo = (s) => s.replace(/([Чч])ерн(ая|ый|ое|ые|ой|ую|ого)(?![а-яё])/g, '$1ёрн$2');

  if (q.path) {
    const [from, to] = q.path, deny = new Set(q.deny || []);
    if (!row.has(from) || !row.has(to)) return null;
    const why = (k) => (k[0] === 'd' ? 'режиссёр ' + more.people[+k.slice(1)] : k[0] === 'a' ? 'играет ' + more.people[+k.slice(1)]
      : k[0] === 's' ? 'серия «' + seriesName(+k.slice(1)) + '»' : 'тема «' + yo(more.tags[+k.slice(1)]) + '»');
    for (const kinds of ['das', 'dast']) {
      const came = new Map([[from, null]]), done = new Set();
      let front = [from];
      for (let depth = 0; depth < 6 && front.length && !came.has(to); depth++) {
        const next = [];
        for (const kp of front) {
          for (const k of ix.keys(kp)) {
            if (!kinds.includes(k[0]) || done.has(k)) continue;
            done.add(k);
            for (const r of ix.reasons.get(k) || []) if (!came.has(r[0]) && (r[0] === to || !deny.has(r[0]))) { came.set(r[0], [kp, k]); next.push(r[0]); }
          }
        }
        // дальше идём сначала через известные фильмы
        front = next.sort((a, b) => row.get(b)[5] - row.get(a)[5] || a - b);
      }
      if (!came.has(to)) continue;
      const chain = [];
      for (let kp = to; kp; kp = came.get(kp) && came.get(kp)[0]) {
        const r = row.get(kp), link = came.get(kp);
        chain.unshift({ kp, ru: r[6], orig: r[7], year: r[1], label: link ? why(link[1]) : '' });
      }
      return chain;
    }
    return null;
  }

  // ---------- сопоставление с базой ----------
  // Тёзок по русскому названию много («Круг» — четыре фильма), поэтому неуверенное совпадение идёт в «не найдено».
  // Главное правило: название и точный год. Год ±1 — только с совпавшим оригиналом. Без года — только с обоими названиями
  const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9 };
  const plain = (s) => String(s).normalize('NFD').replace(/\p{M}+/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/&/g, ' and ')
    .trim().replace(/^(?:(?:the|an?|le|la|les|un|une|der|die|das|el|los|las|il|lo) |l['’])/, '')
    .split(/[^\p{L}\p{N}]+/u).map((w) => ROMAN[w] || w).join('');
  const head = (s) => s.split(/:|\s[-–—]\s/)[0];
  // подзаголовок после двоеточия или тире может быть только у одной стороны
  const sameTitle = (a, b) => plain(a) === plain(b) || (head(a) !== a && plain(head(a)) === plain(b)) || (head(b) !== b && plain(head(b)) === plain(a));
  const cut = (s) => {
    let year = 0;
    const list = String(s || '').split(/\s+\/\s+/).map((p) => p.replace(/\s*\(((?:19|20)\d\d)\)\s*$/, (m0, v) => { year = year || +v; return ''; }).trim())
      .filter((p) => p && !/^(?:19|20)\d\d$/.test(p));
    return { list, year };
  };
  const away = new Set(q.absent || []);
  function match(e) {
    const [, , , , kp, site] = e, found = kp && row.has(kp) ? kp : guess(e);
    // отмечен на сайте, а такого фильма на сайте не нашлось: значит, это не он
    return site === 1 && away.has(found) ? 0 : found;
  }
  function guess(e) {
    const [, title, sub, year] = e;
    const main = cut(title), extra = cut(sub), y = year || main.year || extra.year, all = [...main.list, ...extra.list];
    const look = (list) => { const set = new Set(); for (const n of list) for (const r of ix.names.get(norm(n)) || []) set.add(r); return [...set]; };
    let c = look(main.list);
    if (!c.length) c = look(extra.list);
    const orig = (r) => cut(r[7]).list.some((t) => all.some((m) => sameTitle(m, t)));
    const only = (list) => (list.length === 1 ? list[0][0] : 0);
    if (!y) return only(c.filter((r) => r[6] && main.list.some((t) => norm(t) === norm(r[6])) && orig(r)));
    const exact = c.filter((r) => r[1] === y), agree = exact.filter(orig);
    if (agree.length) return only(agree);
    const near = c.filter((r) => Math.abs(r[1] - y) === 1 && orig(r));
    if (near.length) return only(near);
    // год точный и фильм с таким названием в этот год один: разный оригинал тут почти всегда другое написание, а не другой фильм
    return only(exact);
  }
  // как фильм называется на сайте, если не так, как покажет карта
  const siteName = (e, kp) => {
    if (String(e[0])[0] === 'k') return null;
    const r = row.get(kp), main = cut(e[1]), y = e[3] || main.year, t = main.list[0];
    return (t && norm(t) !== norm(r[6] || r[7])) || (y && y !== r[1]) ? [t || r[6] || r[7], y] : null;
  };
  const seenSrc = new Map(), seeds = [];   // номер КП -> { keys: записи хранилища, site }
  let miss = 0;
  const lost = [];   // записи, которых в базе не нашлось
  for (const e of q.entries) {
    const kp = match(e);
    if (!kp) { miss++; lost.push(e[0]); continue; }
    let old = seenSrc.get(kp);
    if (!old) { seenSrc.set(kp, (old = { keys: [], site: e[5] })); seeds.push(kp); } else if (e[5] === 1) old.site = 1;
    old.keys.push(e[0]);
    old.as = old.as || siteName(e, kp);
  }

  if (q.seen) return seeds;   // только номера просмотренных: «Карта кино» обводит их
  // то же с записями хранилища: для «Полок», «Таблицы» и остальных (mymap-views-calc.js)
  if (q.matched) return { list: seeds.map((kp) => { const s = seenSrc.get(kp); return [kp, s.keys, s.site, s.as || null]; }), lost };

  // ---------- «Что вы смотрели?»: порция известных фильмов, дальше — по уже отмеченным ----------
  if (q.quick) {
    const famous = row.myFamous || (row.myFamous = [...row.values()].filter((r) => r[1] <= thisYear).sort((x, y) => y[5] - x[5] || x[0] - y[0]).slice(0, 2000));
    const deny = new Set(q.deny || []), offered = new Set(q.quick.offered || []);
    const taste = new Map(), genres = new Map(), series = new Set(), dirs = new Map();
    for (const kp of [...seeds, ...offered]) { const x = by.get(kp); if (x) for (const s of x[3]) series.add(s); }
    for (const kp of seeds) {
      for (const k of ix.keys(kp)) taste.set(k, (taste.get(k) || 0) + 1);
      for (const g of row.get(kp)[3]) genres.set(g, (genres.get(g) || 0) + 1 / seeds.length);
    }
    const doc = d.genres.indexOf('документальный'), local = [d.countries.indexOf('СССР'), d.countries.indexOf('Россия')];
    const list = [];
    famous.forEach((r, i) => {
      if (seenSrc.has(r[0]) || offered.has(r[0]) || deny.has(r[0]) || r[1] < 1950 || r[3].includes(doc)) return;
      let near = 0;
      if (seeds.length) {
        for (const k of ix.keys(r[0])) near += (k[0] === 'd' ? 2 : k[0] === 't' ? .6 : .9) * Math.sqrt(Math.min(taste.get(k) || 0, 6));
        for (const g of r[3]) near += 1.5 * (genres.get(g) || 0);
      }
      list.push({ r, v: (1 - i / 2400) * 3 + Math.min(near, 6) });
    });
    list.sort((x, y) => y.v - x.v);
    const n = q.quick.n || 30, out = [], count = new Map();
    const over = (k, max) => (count.get(k) || 0) >= max, bump = (k) => count.set(k, (count.get(k) || 0) + 1);
    const young = ['мультфильм', 'семейный', 'детский', 'аниме'].map((g) => d.genres.indexOf(g)).filter((i) => i >= 0);
    const kid = (r) => r[3].some((i) => young.includes(i)), kids = Math.floor(n / 12);
    const home = (r) => r[4].some((c) => local.includes(c));
    const pick = (ok, max) => {
      for (const c of list) {
        if (out.length >= max) break;
        const r = c.r, x = by.get(r[0]);
        if (c.used || !ok(r) || over('y' + Math.floor(r[1] / 10), Math.ceil(n / 4)) || over('g' + r[3][0], Math.ceil(n / 4))) continue;
        if (x && (x[3].some((s) => series.has(s)) || x[1].some((p) => dirs.has(p)))) continue;
        if (kid(r)) { if (over('kid', kids)) continue; bump('kid'); }
        c.used = true;
        if (x) { for (const s of x[3]) series.add(s); for (const p of x[1]) dirs.set(p, 1); }
        bump('y' + Math.floor(r[1] / 10)); bump('g' + r[3][0]);
        out.push({ kp: r[0], year: r[1], ru: r[6], orig: r[7] });
      }
    };
    pick(home, Math.round(n / 6));
    pick((r) => !home(r), n);
    // не по рядам «свои, потом чужие»: перемешать устойчиво
    return out.sort((a, b) => (Math.imul(a.kp, 2654435761) >>> 0) - (Math.imul(b.kp, 2654435761) >>> 0));
  }

  // ---------- причины ----------
  const TYPE = { d: 0, a: 1, s: 2, t: 3 };
  const allow = { all: 'dast', dir: 'd', act: 'a', theme: 't' }[q.mode] || 'dast';
  const far = Math.min(1, Math.max(0, (q.far === undefined ? 30 : q.far) / 100));
  const nameOf = (k) => (k[0] === 's' ? seriesName(+k.slice(1)) : k[0] === 't' ? yo(more.tags[+k.slice(1)]) : more.people[+k.slice(1)]);
  const weight = (k) => (k[0] === 'd' ? 7 * (1 - .5 * far) : k[0] === 's' ? 9 * (1 - .4 * far) : k[0] === 'a' ? 3 : .6 * wTag[+k.slice(1)] * (1 + .6 * far));
  const keysOf = (kp) => ix.keys(kp).filter((k) => allow.includes(k[0]));
  const shown = seeds.slice(0, q.maxSeen), shownAt = new Map(shown.map((kp, i) => [kp, i]));
  const mine = new Map();   // причина -> мои фильмы
  for (const kp of seeds) for (const k of keysOf(kp)) { const a = mine.get(k); if (a) a.push(kp); else mine.set(k, [kp]); }

  // ---------- серые: что связано с моими ----------
  const skip = new Set((q.skip || []).map(norm).filter(Boolean));
  // отсечка (посчитана снаружи) и выбранные темы: только для серых
  const deny = new Set(q.deny || []), hold = new Set(q.hold || []), keep = new Set(q.keep || []);
  const themes = new Set((q.themes || []).map((t) => more.tags.indexOf(t)));
  const fits = (kp) => !deny.has(kp) && (!themes.size || (by.get(kp) ? by.get(kp)[0] : []).some((t) => themes.has(t)));
  const found = new Map();
  for (const [k, own] of mine) {
    for (const r of ix.reasons.get(k) || []) {
      if (seenSrc.has(r[0]) || !(hold.has(r[0]) || fits(r[0]))) continue;
      let c = found.get(r[0]);
      if (!c) found.set(r[0], (c = { r, keys: [], score: 0, deg: 0 }));
      c.keys.push(k);
    }
  }
  const cartoon = d.genres.indexOf('мультфильм'), docu = d.genres.indexOf('документальный');
  let myCartoon = 0, myDocu = 0;
  for (const kp of seeds) { const g = row.get(kp)[3]; if (g.includes(cartoon)) myCartoon++; if (g.includes(docu)) myDocu++; }
  const breadth = .55 - .8 * far;
  let list = [];
  for (const c of found.values()) {
    if (skip.size && (skip.has(norm(c.r[6])) || skip.has(norm(c.r[7])))) continue;
    const parts = c.keys.map((k) => [k, weight(k) * Math.sqrt(Math.min(mine.get(k).length, 9))]).sort((x, y) => y[1] - x[1]);
    const used = { d: 0, a: 0, s: 0, t: 0 }, link = new Set();
    let sum = 0;
    for (const [k, w] of parts) {
      if (used[k[0]]++ >= (k[0] === 't' || k[0] === 'a' ? 2 : 1)) continue;   // десяток тегов одного рода — не десять причин
      sum += k[0] === 't' && pw(c.r[0], +k.slice(1)) > 2 ? w * 1.2 : w;   // тема — главное в этом фильме
      for (const s of mine.get(k)) if (link.size < 40) link.add(s);
    }
    c.deg = link.size;
    c.keys = parts.map((p) => p[0]);
    const odd = (c.r[3].includes(cartoon) && myCartoon < seeds.length * .08) || (c.r[3].includes(docu) && myDocu < seeds.length * .08) ? .35 : 1;
    c.score = sum * Math.max(.3, 1 + breadth * Math.log2(Math.max(1, c.deg))) * (.35 + Math.log(1 + c.r[5]) * (.2 + .06 * far)) * odd;
    list.push(c);
  }
  list.sort((x, y) => y.score - x.score || y.r[5] - x.r[5] || x.r[0] - y.r[0]);
  // разнообразие: следующий из-за той же причины стоит дешевле
  const grey = [], said = new Map();
  const take = (c, v) => { c.final = v; said.set(c.keys[0], (said.get(c.keys[0]) || 0) + 1); grey.push(c); };
  // только что отмеченный тянет своих соседей; снятый остаётся на месте; прежние серые по возможности остаются
  const at_ = new Map(list.map((c, i) => [c.r[0], i]));
  for (const kp of hold) if (found.has(kp)) take(found.get(kp), found.get(kp).score);
  if (q.focus && mine.size) {
    const own = new Set(keysOf(q.focus));
    let n = 0;
    for (const c of list) if (!keep.has(c.r[0]) && !hold.has(c.r[0]) && c.keys.some((k) => own.has(k))) { take(c, c.score); if (++n === 6) break; }
  }
  const room = q.maxGrey + (q.focus ? 6 : 0), taken_ = new Set(grey.map((c) => c.r[0]));
  for (const kp of q.keep || []) if (grey.length < room && !taken_.has(kp) && at_.has(kp)) { const c = list[at_.get(kp)]; take(c, c.score); taken_.add(kp); }
  const pool = list.filter((c) => !taken_.has(c.r[0])).slice(0, Math.max(600, q.maxGrey * 3));
  while (grey.length < q.maxGrey && pool.length) {
    let at = 0, top = -1;
    for (let i = 0; i < pool.length; i++) {
      if (pool[i].score <= top) break;   // дальше только меньше
      const s = pool[i].score / (1 + .22 * (said.get(pool[i].keys[0]) || 0));
      if (s > top) { top = s; at = i; }
    }
    take(pool.splice(at, 1)[0], top);
  }

  const on = new Set(grey.map((c) => c.r[0]));
  for (const kp of q.show || []) {
    if (seenSrc.has(kp) || on.has(kp) || !row.has(kp)) continue;
    const c = found.get(kp) || { r: row.get(kp), keys: [], score: 0, deg: 0 };
    c.final = c.final || c.score;
    grey.push(c);
  }

  // ---------- узлы ----------
  const info = (kp, src) => {
    const r = row.get(kp);
    return { kp, ru: r[6], orig: r[7], year: r[1], genres: r[3].slice(0, 2).map((i) => d.genres[i]), src, deg: 0, score: 0, rank: -1, group: -1, why: [] };
  };
  const nodes = shown.map((kp) => Object.assign(info(kp, 1), { site: seenSrc.get(kp).site, keys: seenSrc.get(kp).keys, as: seenSrc.get(kp).as }));
  const films = (n) => (n % 10 === 1 && n % 100 !== 11 ? 'фильм' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 > 20) ? 'фильма' : 'фильмов');
  const label = (k) => (k[0] === 'd' ? 'режиссёр ' + nameOf(k) : k[0] === 'a' ? 'играет ' + nameOf(k) : k[0] === 's' ? 'серия «' + nameOf(k) + '»' : 'тема «' + nameOf(k) + '»');
  const titles = (kps) => kps.slice(0, 3).map((kp) => row.get(kp)[6] || row.get(kp)[7]).join(', ') + (kps.length > 3 ? '…' : '');
  const why = (keys, self) => {
    const out = [];
    for (const k of keys) {
      const own = mine.get(k).filter((x) => x !== self);
      if (own.length) out.push([label(k), `у вас ${own.length} ${films(own.length)}: ${titles(own)}`]);
      if (out.length === 3) break;
    }
    return out;
  };
  nodes.forEach((n) => {
    const keys = keysOf(n.kp).filter((k) => mine.get(k).length > 1).sort((x, y) => weight(y) * mine.get(y).length - weight(x) * mine.get(x).length);
    n.why = why(keys, n.kp);
    const link = new Set();
    for (const k of keys) for (const s of mine.get(k)) if (s !== n.kp) link.add(s);
    n.deg = link.size;
  });

  // ---------- связи ----------
  const pairs = new Map();   // 'a b' -> { a, b, w, keys }
  const tie = (a, b, k) => {
    if (a === b) return;
    const id = a < b ? a + ' ' + b : b + ' ' + a;
    let p = pairs.get(id);
    if (!p) pairs.set(id, (p = { a: Math.min(a, b), b: Math.max(a, b), w: 0, keys: [] }));
    if (!p.keys.includes(k)) { p.keys.push(k); p.w += weight(k); }
  };
  const yearAt = (i) => nodes[i].year;
  for (const [k, own] of mine) {
    const at = own.map((kp) => shownAt.get(kp)).filter((x) => x !== undefined);
    if (at.length < 2) continue;
    // большая группа — не клика: каждый со своими соседями по годам
    at.sort((x, y) => yearAt(x) - yearAt(y) || x - y);
    if (at.length <= 5) { for (let i = 0; i < at.length; i++) for (let j = i + 1; j < at.length; j++) tie(at[i], at[j], k); }
    else for (let i = 0; i < at.length; i++) { tie(at[i], at[(i + 1) % at.length], k); if (i + 2 < at.length) tie(at[i], at[i + 2], k); }
  }
  const edges = [], used = new Array(nodes.length).fill(0);
  const sorted = [...pairs.values()].sort((x, y) => y.w - x.w || x.a - y.a || x.b - y.b);
  const addEdge = (p) => {
    p.keys.sort((x, y) => weight(y) - weight(x));
    edges.push([p.a, p.b, TYPE[p.keys[0][0]], p.keys.slice(0, 2).map(label).join(' · '), Math.round(p.w * 10) / 10]);
    used[p.a]++; used[p.b]++;
  };
  for (const p of sorted) if (used[p.a] < 3 && used[p.b] < 3) addEdge(p);
  // у каждого, у кого есть хоть одна связь, она остаётся
  for (const p of sorted) if (!used[p.a] || !used[p.b]) addEdge(p);

  // серые: не больше трёх связей, по одной на каждый мой фильм, сначала по разным причинам
  const rankSorted = [...grey].sort((x, y) => y.final - x.final);
  grey.forEach((c) => {
    const n = info(c.r[0], 0), at = nodes.length;
    n.score = c.final; n.deg = c.deg; n.rank = rankSorted.indexOf(c);
    n.why = why(c.keys, c.r[0]);
    nodes.push(n);
    const picked = new Map(), want = Math.min(3, 1 + Math.floor(Math.log2(Math.max(1, c.deg))));
    for (let round = 0; round < 3 && picked.size < want; round++) {
      for (const k of c.keys) {
        if (picked.size >= want) break;
        // из моих с этой причиной берём наименее занятого: связи расходятся, а не в одну точку
        let best = -1;
        for (const kp of mine.get(k)) { const i = shownAt.get(kp); if (i !== undefined && !picked.has(i) && (best < 0 || used[i] < used[best])) best = i; }
        if (best >= 0) picked.set(best, k);
      }
    }
    for (const [i, k] of picked) { used[i]++; edges.push([i, at, TYPE[k[0]], label(k), Math.round(weight(k) * 10) / 10]); }
  });

  // ---------- скопления и подписи ----------
  const female = (full) => { const f = full.split(' ')[0]; return /[ая]$/.test(f) && !/^(Никита|Илья|Лука|Саша|Женя|Миша|Паша|Коста|Джошуа|Эзра|Акира|Гильермо|Андреа|Микеланджело)$/.test(f); };
  const surname = (full) => { const p = full.split(' '); return p.length > 2 && /^(фон|ван|де|дель|ди|да|ле|ла)$/i.test(p[p.length - 2]) ? p.slice(-2).join(' ') : p[p.length - 1]; };
  const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
  // однофамильцы среди заметных режиссёров: тогда имя пишем целиком
  const twins = ix.twins || (ix.twins = (() => {
    const all = new Map();
    for (const [k, films] of ix.reasons) {
      if (k[0] !== 'd' || films.length < 3) continue;
      const s = surname(more.people[+k.slice(1)]);
      all.set(s, (all.get(s) || 0) + 1);
    }
    return new Set([...all].filter((x) => x[1] > 1).map((x) => x[0]));
  })());
  // имя зрителю знакомо: много заметных игровых фильмов (постановщиков мультфильмов по имени не знают) или классик из списка
  const CLASSIC = /(Миядзаки|Гайдай|Рязанов|Данелия|Балабанов|Тарковский|Хичкок|Кубрик|Нолан|Тарантино|Финчер|Бёртон|Бертон|Кэмерон|Вильнёв)$/;
  const known = (k) => {
    if (CLASSIC.test(more.people[+k.slice(1)])) return true;
    const cartoon = d.genres.indexOf('мультфильм');
    return (ix.reasons.get(k) || []).filter((r) => r[5] >= 33 && !r[3].includes(cartoon)).length >= 9;
  };
  const title = (k) => {
    const n = nameOf(k);
    if (k[0] === 'd') return (female(n) ? 'Ваша ' : 'Ваш ') + (twins.has(surname(n)) ? n : surname(n));
    if (k[0] === 's' || k[0] === 'a') return n;
    return cap(n);
  };
  const groups = [], taken = new Set(), named = new Set();
  // чем больше набор, тем крупнее должно быть скопление, чтобы получить своё название
  const least = shown.length > 150 ? 5 : shown.length > 60 ? 3 : 2;
  const put = (label, type, list) => {
    let text = label;
    for (let i = 2; named.has(text); i++) text = label + ' · ' + i;
    named.add(text);
    for (const i of list) { taken.add(i); nodes[i].group = groups.length; }
    groups.push({ label: text, n: list.length, type });
  };
  const cands = [...mine].map(([k, own]) => {
    const at = own.map((kp) => shownAt.get(kp)).filter((x) => x !== undefined);
    return { k, at, v: at.length * ({ d: 1.6, s: 2, a: .7, t: 1 })[k[0]] };
  }).filter((c) => c.at.length >= Math.max(least, c.k[0] === 'a' ? 3 : 2) && (c.k[0] !== 'd' || known(c.k))).sort((x, y) => y.v - x.v || (x.k < y.k ? -1 : 1));
  for (const c of cands) {
    const free = c.at.filter((i) => !taken.has(i));
    if (free.length < least || free.length < c.at.length * .5) continue;
    // слишком большая тема — это уже не скопление
    put(title(c.k), TYPE[c.k[0]], free.slice(0, 40));
  }
  // остальные не общей кучей: жанр и десятилетие, потом жанр, потом десятилетие
  const PLURAL = { драма: 'Драмы', комедия: 'Комедии', боевик: 'Боевики', триллер: 'Триллеры', ужасы: 'Ужасы', фантастика: 'Фантастика', фэнтези: 'Фэнтези',
    мультфильм: 'Мультфильмы', мелодрама: 'Мелодрамы', детектив: 'Детективы', приключения: 'Приключения', криминал: 'Криминал', военный: 'Военные', вестерн: 'Вестерны',
    исторический: 'Историческое', 'музыка и мюзикл': 'Мюзиклы', биография: 'Биографии', спорт: 'Про спорт', семейный: 'Семейные', документальный: 'Документальные',
    аниме: 'Аниме', нуар: 'Нуар', катастрофа: 'Катастрофы', эротика: 'Эротика' };
  const drama = d.genres.indexOf('драма');
  const genreOf = (i) => { const g = row.get(shown[i])[3], x = g.find((v) => v !== drama); const at = x === undefined ? g[0] : x; return at === undefined ? '' : PLURAL[d.genres[at]] || cap(d.genres[at]); };
  const era = (i) => { const y = nodes[i].year; return y < 1970 ? 'до 1970-го' : Math.floor(y / 10) * 10 + '-х'; };
  // распустить лишние скопления: одиночные всегда, дальше самые мелкие, пока не останется max.
  // Фильм уходит туда, где у него больше связей; без связей — к своему жанру, иначе в «Разное» (или в самое большое)
  const merge = (max) => {
    const of = groups.map(() => []);
    for (let i = 0; i < shown.length; i++) if (nodes[i].src && nodes[i].group >= 0) of[nodes[i].group].push(i);
    const alive = () => of.map((l, g) => g).filter((g) => of[g].length);
    const move = (i, from) => {
      const ties = new Map();
      for (const [a, b, , , w] of edges) {
        const j = a === i ? b : b === i ? a : -1;
        if (j < 0 || !nodes[j].src) continue;
        const g = nodes[j].group;
        if (g >= 0 && g !== from && of[g].length) ties.set(g, (ties.get(g) || 0) + w);
      }
      let to = [...ties].sort((x, y) => y[1] - x[1] || x[0] - y[0]).map((x) => x[0])[0];
      const rest = alive().filter((g) => g !== from);
      if (to === undefined) to = rest.find((g) => groups[g].type === 4 && genreOf(i) && groups[g].label.startsWith(genreOf(i)));
      if (to === undefined) to = rest.find((g) => groups[g].label === 'Разное');
      if (to === undefined) to = rest.sort((x, y) => of[y].length - of[x].length)[0];
      if (to === undefined) return false;
      of[to].push(i);
      nodes[i].group = to;
      return true;
    };
    for (;;) {
      const list = alive();
      const small = list.filter((g) => groups[g].label !== 'Разное').sort((x, y) => of[x].length - of[y].length || (groups[y].type === 4) - (groups[x].type === 4) || x - y)[0];
      const lone = list.find((g) => of[g].length === 1);
      const g = lone !== undefined ? lone : list.length > max ? small : undefined;
      if (g === undefined || list.length < 2) break;
      const films = of[g].filter((i) => move(i, g));
      if (films.length < of[g].length) break;
      of[g] = [];
    }
    // пустые убираются, номера скоплений идут подряд
    const map = new Map(alive().map((g, at) => [g, at]));
    const kept = [...map.keys()].map((g) => Object.assign(groups[g], { n: of[g].length }));
    for (const n of nodes) n.group = map.has(n.group) ? map.get(n.group) : -1;
    groups.splice(0, groups.length, ...kept);
  };
  const bucket = (key, min) => {
    const by_ = new Map();
    for (let i = 0; i < shown.length; i++) {
      if (taken.has(i)) continue;
      const k = key(i);
      if (k) { const a = by_.get(k); if (a) a.push(i); else by_.set(k, [i]); }
    }
    for (const [label, list] of [...by_].sort((x, y) => y[1].length - x[1].length)) {
      if (list.length < min) continue;
      for (let at = 0; at < list.length; at += 40) put(label, 4, list.slice(at, at + 40));
    }
  };
  const big = shown.length > 150 ? 10 : shown.length > 60 ? 6 : 3;
  bucket((i) => genreOf(i) && genreOf(i) + ' ' + era(i), big);
  bucket(genreOf, big > 6 ? 5 : 3);
  bucket(() => 'Разное', 1);
  merge(shown.length > 60 ? 22 : 30);
  for (const [a, b] of edges) if (!nodes[b].src && nodes[b].group < 0 && nodes[a].group >= 0) nodes[b].group = nodes[a].group;

  // ---------- что из этого следует ----------
  // сводка не зависит от выбранного режима связей
  const full = new Map();
  for (const kp of seeds) for (const k of ix.keys(kp)) { const a = full.get(k); if (a) a.push(kp); else full.set(k, [kp]); }
  const sumTop = (letter) => [...full].filter(([k, v]) => k[0] === letter && v.length >= 2)
    .sort((x, y) => y[1].length - x[1].length || (x[0] < y[0] ? -1 : 1)).slice(0, 6)
    .map(([k, v]) => [nameOf(k), v.length, v.map((kp) => shownAt.get(kp)).filter((i) => i !== undefined)]);
  const holes = [];
  if (seeds.length >= 10) {
    const famous = row.myFamous || (row.myFamous = [...row.values()].filter((r) => r[1] <= thisYear).sort((x, y) => y[5] - x[5]).slice(0, 2000));
    const mineRows = seeds.map((kp) => row.get(kp));
    const share = (list, has) => list.reduce((s, r) => s + (has(r) ? 1 : 0), 0) / list.length;
    const test = (text, filter, value, has) => {
      const all = share(famous, has), own = share(mineRows, has);
      if (all >= .06 && own < all / 3.5) holes.push({ text, filter, value, n: mineRows.filter(has).length, gap: all - own });
    };
    d.genres.forEach((g, i) => test(g, 'genre', g, (r) => r[3].includes(i)));
    d.countries.forEach((c, i) => test('кино: ' + c, 'country', c, (r) => r[4].includes(i)));
    for (const from of [1950, 1960, 1970, 1980, 1990, 2000, 2010]) test(`фильмы ${from}-х`, 'years', from + '-' + (from + 9), (r) => r[1] >= from && r[1] < from + 10);
    holes.sort((x, y) => y.gap - x.gap);
  }

  return {
    made: d.made, matched: seeds.length, miss, lost, shown: shown.length, more: found.size - grey.length,
    nodes, edges, groups,
    summary: { themes: sumTop('t'), dirs: sumTop('d'), actors: sumTop('a'), holes: holes.slice(0, 5) },
  };
}

function rikiMyLayout(nodes, o) {
  const COLORS = 9, GOLDEN = 2.39996, TAU = Math.PI * 2;
  const list = new Map();
  for (const n of nodes) {
    let c = list.get(n.cl);
    if (!c) list.set(n.cl, (c = { key: n.cl, mine: [], grey: [] }));
    (n.src ? c.mine : c.grey).push(n);
  }

  // ---------- внутри скопления ----------
  // свои — живым клубком: самый связанный в середине, связанных стягивают пружины, все расталкиваются до непересечения.
  // Счёт в сжатом по высоте пространстве (постер выше, чем шире); «случайность» берётся из номеров фильмов и повторяется
  const SQ = .67;
  const noise = (n) => ((Math.imul(n | 0, 2654435761) >>> 0) % 1000) / 1000;
  // раздвинуть пару до расстояния need; wa, wb — кому насколько уступать
  const apart = (a, b, need, wa, wb) => {
    let dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy);
    if (d >= need || wa + wb === 0) return;
    if (d < .01) { dx = 1; dy = noise(a.n.kp + b.n.kp) - .5; d = Math.hypot(dx, dy); }
    const k = (need - d) / d / (wa + wb);
    a.x -= dx * k * wa; a.y -= dy * k * wa;
    b.x += dx * k * wb; b.y += dy * k * wb;
  };
  for (const c of list.values()) {
    const old = o.prev.get(c.key);
    // связанные садятся рядом: обход в ширину от самого связанного
    const order = [], seen = new Set();
    for (const first of [...c.mine].sort((a, b) => b.deg - a.deg || a.kp - b.kp)) {
      const queue = [first];
      while (queue.length) {
        const n = queue.shift();
        if (seen.has(n)) continue;
        seen.add(n);
        order.push(n);
        for (const m of n.near) if (m.src && m.cl === c.key && !seen.has(m)) queue.push(m);
      }
    }
    const at = new Map();
    const bodies = order.map((n, i) => {
      // знакомые фильмы с места не трогаются
      const was = old && old.cells.get(n.kp), r = 40 * Math.sqrt(i), a = i * GOLDEN + noise(n.kp);
      const p = { n, x: was ? was[0] : Math.cos(a) * r, y: was ? was[1] * SQ : Math.sin(a) * r, w: was || !i ? 0 : 1 };
      at.set(n, p);
      return p;
    });
    const links = [];
    for (const p of bodies) for (const m of p.n.near) { const q = at.get(m); if (q && p.n.kp < m.kp) links.push([p, q]); }
    const loose = bodies.some((p) => p.w);
    for (let pass = 0; loose && pass < 200; pass++) {
      const pull = pass < 150;
      if (pull) {
        for (const [p, q] of links) {
          const dx = q.x - p.x, dy = q.y - p.y, d = Math.hypot(dx, dy) || 1, k = (d - 70) / d * .025;
          p.x += dx * k * p.w; p.y += dy * k * p.w;
          q.x -= dx * k * q.w; q.y -= dy * k * q.w;
        }
        for (const p of bodies) if (p.w) { p.x *= .975; p.y *= .975; }
      }
      for (let i = 0; i < bodies.length; i++) {
        for (let j = i + 1; j < bodies.length; j++) {
          const p = bodies[i], q = bodies[j];
          // в самом конце уступает и середина: наложений не остаётся
          apart(p, q, 60 + 14 * noise(p.n.kp * 31 + q.n.kp), pull ? p.w : 1, pull ? q.w : 1);
        }
      }
    }
    c.cells = new Map(bodies.map((p) => [p.n.kp, [p.x, p.y / SQ]]));
    const block = bodies.reduce((m, p) => Math.max(m, Math.hypot(p.x, p.y / SQ) + 36), 0);

    // серые веером снаружи: каждый со стороны своего фильма, лучшие ближе
    const greyAt = new Map(), taken = [];
    let R = block;
    const greys = [...c.grey].sort((a, b) => a.rank - b.rank || a.kp - b.kp);
    greys.forEach((n, i) => {
      const big = n.rank < 8, home = n.home && c.cells.get(n.home.kp);
      const base = home && Math.hypot(...home) > 1 ? Math.atan2(home[1] * SQ, home[0]) : i * GOLDEN;
      let r = bodies.length ? Math.max(home ? Math.hypot(home[0], home[1] * SQ) + 46 : 46, 40) : 24 * Math.sqrt(i), x = 0, y = 0;
      for (let t = 0; t < 600; t++) {
        const turn = t % 15, a = base + (turn % 2 ? 1 : -1) * Math.ceil(turn / 2) * .17 + (noise(n.kp) - .5) * .2;
        const d = r + Math.floor(t / 15) * 9 + noise(n.kp * 7) * 12;
        x = Math.cos(a) * d; y = Math.sin(a) * d;
        if (bodies.every((p) => Math.hypot(x - p.x, y - p.y) >= (big ? 56 : 44))
          && taken.every((q) => Math.hypot(x - q.x, y - q.y) >= (big && q.big ? 52 : big || q.big ? 40 : 28))) break;
      }
      taken.push({ x, y, big });
      greyAt.set(n.kp, [x, y / SQ]);
      R = Math.max(R, Math.hypot(x, y / SQ) + (big ? 24 : 10));
    });
    c.greyAt = greyAt;
    c.R = Math.max(R, 36) + 4;
    c.src = c.mine.length;
    c.all = c.src + c.grey.length;
  }

  // ---------- скопления по полотну ----------
  const W = Math.max(o.w - 60, 200), H = Math.max(o.h - 110, 200), aspect = Math.min(2.4, Math.max(.45, W / H));
  // на высоком экране скопления идут столбиком
  const stretch = Math.sqrt(aspect * (aspect > 1 ? 1.1 : .7));
  const step = 13 + [...list.values()].reduce((s, c) => s + c.R, 0) / (list.size || 1) * .08;
  const order = [...list.values()].sort((a, b) => b.src - a.src || b.all - a.all || (a.key < b.key ? -1 : 1));
  let z = Math.min(1.2, Math.sqrt((W * H) / order.reduce((s, c) => s + 5 * c.R * c.R, 1)));
  const pack = () => {
    const gap = Math.min(48, Math.max(14, 14 / z)), placed = [];
    // круг скопления и полоса названия над ним: [левый, верх, правый, низ] относительно центра
    for (const c of order) {
      const half = Math.min(o.measure(c.key) / 2 / z, c.R * 1.5 + 40);
      c.er = c.R + gap / 2;
      c.tag = half ? [-half, -c.R - Math.min(70, 24 / z), half, -c.R + Math.min(6, 2 / z)] : null;
    }
    const hits = (tag, x, y, q) => {
      const dx = Math.max(x + tag[0] - q.x, 0, q.x - x - tag[2]), dy = Math.max(y + tag[1] - q.y, 0, q.y - y - tag[3]);
      return Math.hypot(dx, dy) < q.R;
    };
    const clear = (c, x, y) => placed.every((q) => Math.hypot(x - q.x, y - q.y) >= c.R + q.R + gap
      && !(c.tag && hits(c.tag, x, y, q)) && !(q.tag && hits(q.tag, q.x, q.y, { x, y, R: c.R }))
      && !(c.tag && q.tag && x + c.tag[0] < q.x + q.tag[2] && q.x + q.tag[0] < x + c.tag[2] && y + c.tag[1] < q.y + q.tag[3] && q.y + q.tag[1] < y + c.tag[3]));
    const known = order.filter((c) => o.prev.has(c.key)), fresh = order.filter((c) => !o.prev.has(c.key));
    for (const c of known) { const p = o.prev.get(c.key); c.x = p.x; c.y = p.y; }
    // выросшее скопление раздвигает соседей, меньшее уступает сильнее
    for (let pass = 0; pass < 80; pass++) {
      let moved = false;
      for (let i = 0; i < known.length; i++) {
        for (let j = i + 1; j < known.length; j++) {
          const a = known[i], b = known[j], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1;
          const over = a.er + b.er - d;
          if (over <= .5) continue;
          const wa = b.er / (a.er + b.er), wb = 1 - wa;
          a.x -= (dx / d) * over * wa; a.y -= (dy / d) * over * wa;
          b.x += (dx / d) * over * wb; b.y += (dy / d) * over * wb;
          moved = true;
        }
      }
      if (!moved) break;
    }
    placed.push(...known);
    for (const c of fresh) {
      let x = 0, y = 0;
      for (let t = 0; t < 200000; t++) {
        const d = step * Math.sqrt(t), a = t * GOLDEN;
        x = Math.cos(a) * d * stretch;
        y = Math.sin(a) * d / stretch;
        if (clear(c, x, y)) break;
      }
      c.x = x; c.y = y;
      placed.push(c);
    }
  };
  pack();
  // названия на экране одной высоты: чем мельче вид, тем больше им надо места в мире — два уточнения
  if (!o.prev.size) {
    for (let k = 0; k < 2; k++) {
      let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
      for (const c of order) { x0 = Math.min(x0, c.x - c.R); x1 = Math.max(x1, c.x + c.R); y0 = Math.min(y0, c.y - c.R - 20 / z); y1 = Math.max(y1, c.y + c.R); }
      z = Math.min(1.2, W / (x1 - x0 || 1), H / (y1 - y0 || 1));
      pack();
    }
  }

  // цвет скопления: знакомые держат свой, новому — самый редкий среди ближайших
  const done = [];
  for (const c of order) {
    const p = o.prev.get(c.key);
    if (p) { c.color = p.color; done.push(c); }
  }
  order.forEach((c, i) => {
    if (o.prev.has(c.key)) return;
    const use = new Array(COLORS).fill(0);
    for (const q of [...done].sort((a, b) => Math.hypot(a.x - c.x, a.y - c.y) - Math.hypot(b.x - c.x, b.y - c.y)).slice(0, 5)) use[q.color]++;
    let best = i % COLORS;
    for (let j = 0; j < COLORS; j++) { const k = (i + j) % COLORS; if (use[k] < use[best]) best = k; }
    c.color = best;
    done.push(c);
  });
  for (const c of order) {
    for (const n of c.mine.concat(c.grey)) {
      const p = n.src ? c.cells.get(n.kp) : c.greyAt.get(n.kp);
      n.tx = n.pin ? n.pin[0] : c.x + p[0];
      n.ty = n.pin ? n.pin[1] : c.y + p[1];
    }
  }
  return list;
}

(function () {
  'use strict';

  const TITLE = 'Моя карта', FAR = 30, MORE_SEEN = 300;
  const COLORS = {
    dark: { group: ['#e3bd6a', '#ee86bf', '#4ea5f0', '#ff7a3d', '#63d6f5', '#2fcf9a', '#bd9cff', '#ff6b6b', '#a5d64c'], none: '#b9b2a4', grey: '#4f4a40', ring: '#8b857a', fill: '#1b1916', text: '#e6e2da', soft: '#a8a297', halo: 'rgba(9,8,7,.88)', top: '#ffd36b' },
    light: { group: ['#8a6414', '#bd4a89', '#1667b0', '#c94a0c', '#0f7fa8', '#00805c', '#6d42c4', '#c23b3b', '#5c8a0f'], none: '#6c665b', grey: '#cdc7bb', ring: '#7d766a', fill: '#ebe8e2', text: '#16140f', soft: '#565046', halo: 'rgba(245,243,239,.92)', top: '#a86400' },
  };
  const DASH = [[], [7, 5], [], [1.5, 4.5]], WIDTH = [1.6, 1.3, 3, 1.6], KIND = ['режиссёр', 'актёр', 'серия', 'тема'];
  const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif';
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)');
  const num = (n) => Number(n).toLocaleString('ru-RU');
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const hash32 = (n) => (Math.imul(n ^ (n >>> 13), 2654435761) >>> 0) / 4294967296;

  let S = null;        // всё, что живёт, пока лист открыт
  let host = null;

  // ---------- хеш ----------
  const params = () => new URLSearchParams(location.hash.slice(MY_HASH.length + 1));
  function readHash() {
    const p = params(), v = (p.get('v') || '').split(',').map(Number), far = p.get('far');
    return {
      mode: ['dir', 'act', 'theme'].includes(p.get('m')) ? p.get('m') : 'all', far: far !== null && +far >= 0 && +far <= 100 ? +far : FAR,
      more: clamp(Math.trunc(+p.get('more')) || 0, 0, 8), panel: ['quick', 'sum', 'filters'].includes(p.get('p')) ? p.get('p') : '',
      themes: p.getAll('t').slice(0, 12), view: v.length === 3 && v.every(Number.isFinite) && v[2] > 0 ? v : null,
    };
  }
  function writeHash() {
    if (!S || !location.hash.startsWith(MY_HASH)) return;
    const p = new URLSearchParams(), o = S.opt;
    if (o.mode !== 'all') p.set('m', o.mode);
    if (o.far !== FAR) p.set('far', o.far);
    if (o.more) p.set('more', o.more);
    if (o.panel && o.panel !== 'path') p.set('p', o.panel);
    for (const t of o.themes) p.append('t', t);
    if (S.touched) p.set('v', [S.view.x.toFixed(0), S.view.y.toFixed(0), S.view.z.toFixed(3)].join(','));
    const s = String(p), hash = s ? MY_HASH + '/' + s : MY_HASH;
    S.shownHash = hash;
    if (hash !== location.hash) history.replaceState(history.state, '', location.pathname + location.search + hash);
    keep();
  }
  // место на карте для этой вкладки: раскладка после перезагрузки другая, поэтому помним ближайший к центру фильм
  const KEEP_VIEW = 'kpr:mymap';
  function keep() {
    if (!S || !S.nodes.length) return;
    const { x, y, z } = S.view;
    let near = null, best = Infinity;
    for (const n of S.nodes) { const d = (n.tx - x) ** 2 + (n.ty - y) ** 2; if (d < best) { best = d; near = n; } }
    try { sessionStorage.setItem(KEEP_VIEW, JSON.stringify({ hash: S.shownHash, picked: S.picked, touched: S.touched, z, kp: near.kp, dx: x - near.tx, dy: y - near.ty })); } catch { /* хранилище закрыто *∕ }
  }
  function kept() {
    try { const m = JSON.parse(sessionStorage.getItem(KEEP_VIEW)); return m && m.hash === location.hash ? m : null; } catch { return null; }
  }
  function restore(m) {
    if (!m) return;
    if (S.byKp.has(m.picked)) S.picked = m.picked;
    if (!m.touched) return;
    const n = S.byKp.get(m.kp);
    if (n && [m.z, m.dx, m.dy].every(Number.isFinite) && m.z > 0) {
      S.view = { x: n.tx + m.dx, y: n.ty + m.dy, z: clamp(m.z, .06, 8) };
      S.touched = true;
    } else { S.touched = false; fit(false); }   // того места больше нет
    request();
  }
  function leave() { if (S) { S.touched = true; writeHash(); } }

  // ---------- лист ----------
  const button = (cls, text, run) => {
    const b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', (e) => { if (e.isTrusted && S) run(e); });
    return b;
  };
  function node() {
    style();
    host = el('div', 'kp-main');
    return host;
  }
  function build() {
    const box = el('div', 'kp-page kp-page--wide kpr-mm'), head = el('div', 'kpr-mm-head');
    const back = el('a', 'kpr-mm-back', '← База фильмов'), h1 = el('h1', '', TITLE);
    back.href = BASE_HASH;
    R.sheets.link(back, BASE_HASH);
    h1.tabIndex = -1;
    const bar = el('div', 'kpr-mm-bar');
    const addB = button('kpr-pill', 'Добавить фильмы', () => panel(S.opt.panel === 'quick' ? '' : 'quick'));
    const sumB = button('kpr-pill', 'Что из этого следует', () => panel(S.opt.panel === 'sum' ? '' : 'sum'));
    const filB = button('kpr-pill', 'Фильтры', () => panel(S.opt.panel === 'filters' ? '' : 'filters'));
    const pathB = button('kpr-pill', 'Путь между фильмами', () => {
      if (S.pathFrom === null) { startPath(); return; }
      S.pathFrom = null; S.ui.toasts.textContent = ''; S.ui.pathB.classList.remove('active');
    });
    const colB = button('kpr-pill', 'Собрать из истории', () => rikiMyFilms.collect());
    colB.title = 'Собрать мои просмотренные из истории Kinopub';
    const bakB = button('kpr-pill', 'Копия', () => panel(S.opt.panel === 'backup' ? '' : 'backup'));
    bar.append(addB, colB, bakB, sumB, pathB, filB);
    head.append(back, h1, bar);

    const frame = el('div', 'kpr-mm-box'), side = el('div', 'kpr-mm-side'), stage = el('div', 'kpr-mm-stage'), canvas = el('canvas');
    stage.tabIndex = 0;
    stage.setAttribute('role', 'application');
    stage.setAttribute('aria-label', 'Граф ваших фильмов: прокрутка, щипок, + и − меняют масштаб, перетаскивание и стрелки двигают, 0 показывает всё, V отмечает выбранный фильм');
    const hit = newTab(el('a', 'kpr-mm-hit')), check = button('kpr-mm-check', '', () => toggle(S.byKp.get(+check.dataset.kp)));
    hit.draggable = false;
    hit.tabIndex = -1;
    hit.setAttribute('aria-hidden', 'true');
    const tip = el('div', 'kpr-mm-tip'), status = el('div', 'kpr-mm-status'), collect = el('div', 'kpr-mm-collect'), note = el('div', 'kpr-mm-note'), toasts = el('div', 'kpr-mm-toasts');
    const tools = el('div', 'kpr-mm-tools'), legend = el('div', 'kpr-mm-legend');
    status.setAttribute('role', 'status');
    toasts.setAttribute('role', 'status');
    hit.hidden = check.hidden = tip.hidden = true;
    const tool = (label, title, run) => { const b = button('kpr-mm-btn', label, run); b.title = title; b.setAttribute('aria-label', title); return b; };
    tools.append(tool('+', 'Приблизить', () => flyTo(S.view.x, S.view.y, S.view.z * 1.6)), tool('−', 'Отдалить', () => flyTo(S.view.x, S.view.y, S.view.z / 1.6)),
      tool('⤢', 'Вся карта', () => { S.touched = false; fit(true); }));
    const best = button('kpr-mm-best', 'Главный непросмотренный', nextBest);
    for (const [cls, text] of [['site', 'отмечен на Kinopub'], ['local', 'только на карте'], ['grey', 'не видели']]) { const s = el('span'); s.append(el('i', cls), text); legend.append(s); }
    stage.append(canvas, note, status, hit, check, tip, legend, best, tools, toasts);
    frame.append(side, stage);
    box.append(head, frame);
    host.replaceChildren(box);
    return { box, frame, side, stage, canvas, hit, check, tip, status, collect, note, toasts, legend, best, h1, addB, colB, bakB, sumB, filB, pathB, tools };
  }

  function start() {
    const ui = build();
    S = {
      ui, ctx: ui.canvas.getContext('2d'), opt: readHash(), nodes: [], edges: [], groups: [], byKp: new Map(), data: null,
      clusters: new Map(), moving: false, route: null, pathFrom: null, posters: new Map(), loading: 0, view: { x: 0, y: 0, z: 1 }, w: 0, h: 0, dpr: 1, frame: 0,
      hover: -1, picked: -1, lit: null, touched: false, fly: null, glide: null, dragNode: null, dead: false, engine: null, turn: 0,
      deny: null, denyKey: '', offered: [], quick: [], bestAt: 0, quickBusy: false, dark: true, shownHash: location.hash, anim: 0,
      undo: null, saved: kept(),
    };
    if (S.opt.view) { [S.view.x, S.view.y, S.view.z] = S.opt.view; S.touched = true; }
    rikiBackup.touch(true);   // открытие карты: сегодняшний снимок, если его ещё нет
    listen();
    theme();
    size();
    ui.note.textContent = 'Открываю карту…';
    refresh({ first: true });
    rikiViews().mount(viewsApi());
  }
  // то, что «Полкам», «Таблице» и остальным видам (mymap-views.js) нужно от карты
  const viewsApi = () => ({
    S: () => S, ask, deny, buried, refresh, flyTo, request, panel, toggle,
    // карточка фильма одна: рисуем её в чужую коробку
    card: (box, n) => { const tip = S.ui.tip; S.ui.tip = box; try { card(n); } finally { S.ui.tip = tip; } },
  });

  // ---------- расчёт ----------
  const engineOf = () => S.engine || (S.engine = engine(true).catch((e) => { if (S) S.engine = null; throw e; }));
  const ask = async (op, arg) => (await engineOf()).ask(op, arg);
  async function deny() {
    const key = cutKey();
    if (S.denyKey === key && S.deny) return S.deny;
    if (!S.table) S.table = await ask('graph', { table: true, entries: [] });
    S.deny = S.table.filter((f) => !cut.passes(f)).map((f) => f.kp);
    S.denyKey = key;
    return S.deny;
  }
  function buried() {
    const g = R.gm('cat.'), out = [];
    for (const k of g.GM_listValues()) {
      if (!k.startsWith('g.')) continue;
      const x = g.GM_getValue(k);
      if (x && !x.off && x.title) out.push(...String(x.title).split(' / '), ...String(x.sub || '').split(' / '));
    }
    return out;
  }
  async function refresh(how = {}) {
    const me = S, turn = ++me.turn;
    try {
      const mine = rikiMyFilms.all();
      const denied = await deny();
      if (S !== me || turn !== me.turn) return;
      const seen = mine.entries.length, more = me.opt.more;
      const data = await ask('graph', {
        entries: mine.entries, mode: me.opt.mode, far: me.opt.far, themes: me.opt.themes, deny: denied, skip: buried(), absent: absent(),
        maxSeen: MORE_SEEN * (1 + more), maxGrey: clamp(Math.round(seen * 1.8) + 16, 36, 130) + 100 * more,
        keep: me.nodes.filter((n) => !n.src).map((n) => n.kp), show: me.route ? me.route.map((x) => x.kp) : me.want || [], focus: how.focus || 0, hold: how.hold ? [how.hold] : [],
      });
      if (S !== me || turn !== me.turn) return;
      me.data = data;
      me.serials = mine.serials;
      me.ui.note.textContent = '';
      apply(data, how);
      if (how.first) {
        restore(me.saved);
        if (!data.matched && !me.opt.panel) me.opt.panel = 'quick';
        paintPanel();
      } else if (me.opt.panel === 'sum') paintPanel();
      paintStatus();
      rikiViews().update();
    } catch (e) {
      if (S !== me || turn !== me.turn) return;
      console.info('[Kinopub: моя карта]', e.message || e);
      me.ui.note.replaceChildren(el('p', '', 'База фильмов не загрузилась. Проверьте интернет или блокировщик.'),
        button('btn btn-primary', 'Повторить', () => { S.ui.note.textContent = 'Открываю карту…'; db.retry().then(() => refresh({ first: true })); }));
      rikiViews().update();
    }
  }

  // новые данные: знакомые скопления и ячейки остаются на месте, новое укладывается рядом (mymap-layout.js)
  function apply(data, how) {
    const old = S.byKp, fresh = !old.size, now = performance.now();
    const nodes = data.nodes.map((n) => {
      const was = old.get(n.kp);
      return was ? Object.assign(was, n) : Object.assign({}, n, { x: NaN, y: NaN, vx: 0, vy: 0, born: 0, pop: 0, pin: null });
    });
    // фильм, который человек только что отметил или снял: остаётся на месте
    const anchor = old.get(how.focus || how.hold);
    for (const n of nodes) { n.near = new Set(); n.home = null; if (n.kp !== S.hover) n.geo = undefined; }
    S.nodes = nodes;
    S.byKp = new Map(nodes.map((n) => [n.kp, n]));
    S.groups = data.groups;
    S.edges = data.edges.map(([a, b, type, label, w]) => ({ a: nodes[a], b: nodes[b], type, label, w, main: false, show: true, bend: hash32(nodes[a].kp + nodes[b].kp) > .5 ? 1 : -1 }));
    for (const e of S.edges) { e.a.near.add(e.b); e.b.near.add(e.a); }
    // у каждого серого один «свой» фильм: вокруг него он и держится, остальные связи видны по наведению
    for (const e of S.edges) {
      for (const [g, m] of [[e.a, e.b], [e.b, e.a]]) {
        if (g.src || !m.src) continue;
        if (!g.home || (g.home.group !== g.group && m.group === g.group)) { g.home = m; g.homeEdge = e; }
      }
    }
    for (const n of nodes) if (!n.src && n.home) n.homeEdge.main = true;
    for (const n of nodes) {
      const m = n.src ? n : n.home;
      n.cl = m && m.group >= 0 ? 'g' + data.groups[m.group].label : 'n' + (m || n).kp;
    }
    // связей между скоплениями показываем только самые сильные, иначе они сплетаются в ком
    const cross = S.edges.filter((e) => e.a.src && e.b.src && e.a.cl !== e.b.cl).sort((a, b) => b.w - a.w);
    const mine = nodes.filter((n) => n.src).length;
    cross.forEach((e, i) => { e.show = i < Math.max(30, Math.round(mine * .14)); });
    if (!S.byKp.has(S.picked)) S.picked = -1;
    if (!S.byKp.has(S.hover)) S.hover = -1;

    S.ctx.font = `800 ${S.w < 600 ? 12 : 15}px ${FONT}`;
    if (fresh) S.born = now;
    lay();
    // сдвигаем всё его скопление так, чтобы сам он не поехал; соседи подтянутся пружинами
    const kept = anchor && S.byKp.get(anchor.kp);
    if (kept && Number.isFinite(kept.x)) {
      const dx = kept.x - kept.tx, dy = kept.y - kept.ty, c = S.clusters.get(kept.cl);
      for (const n of nodes) if (n.cl === kept.cl && !n.pin) { n.tx += dx; n.ty += dy; }
      if (c) { c.x += dx; c.y += dy; }
      kept.tx = kept.x; kept.ty = kept.y; kept.vx = kept.vy = 0;
      S.touched = true;
    }
    // серый на пути без своего фильма встаёт между соседями по цепочке
    if (S.route) {
      for (let i = 1; i + 1 < S.route.length; i++) {
        const n = S.byKp.get(S.route[i].kp), a = S.byKp.get(S.route[i - 1].kp), b = S.byKp.get(S.route[i + 1].kp);
        if (n && a && b && !n.src && !n.home && !n.pin) { n.tx = (a.tx + b.tx) / 2; n.ty = (a.ty + b.ty) / 2; }
      }
    }
    // первое открытие в жизни: карта зажигается по одному
    const ignite = fresh && !reduce.matches && nodes.length && !GM_getValue('mm.lit');
    if (ignite) GM_setValue('mm.lit', 1);
    let i = 0;
    const order = [...nodes].filter((n) => !n.born).sort((a, b) => b.src - a.src || a.group - b.group || a.year - b.year);
    for (const n of order) {
      const gap = reduce.matches ? 0 : ignite ? (n.src ? Math.min(60, 1800 / Math.max(data.shown, 1)) : 9) : fresh ? 1.5 : 70;
      n.born = now + i; i += gap;
      if (!fresh && !reduce.matches) n.pop = n.born;
    }
    for (const n of nodes) {
      if (Number.isFinite(n.x)) continue;
      const c = S.clusters.get(n.cl);
      if (reduce.matches) { n.x = n.tx; n.y = n.ty; } else if (!fresh && n.home && Number.isFinite(n.home.x)) { n.x = n.home.x; n.y = n.home.y; } else {
        n.x = c.x + (n.tx - c.x) * .55; n.y = c.y + (n.ty - c.y) * .55;
      }
    }
    S.moving = true;
    if (reduce.matches) { for (const n of nodes) { n.x = n.tx; n.y = n.ty; } S.moving = false; }
    if (!S.touched) fit(false);
    lightUp();
    request();
  }

  function lay() {
    S.ctx.font = `800 ${S.w < 600 ? 12 : 15}px ${FONT}`;
    S.clusters = rikiMyLayout(S.nodes, { prev: S.clusters, w: S.w, h: S.h, measure: (cl) => (cl[0] === 'g' ? S.ctx.measureText(cl.slice(1)).width : 0) });
    S.laid = S.w / Math.max(S.h, 1);
  }

  // ---------- движение ----------
  // каждый пружинит к своему месту; за перетаскиваемым чуть тянутся связанные. Дошли все — расчёт окончен
  function step() {
    const drag = S.dragNode;
    let moving = false;
    for (const n of S.nodes) {
      if (n === drag) continue;
      let tx = n.tx, ty = n.ty;
      // соседи тянутся за перетаскиваемым пружинами, соседи соседей слабее
      if (drag) {
        const k = drag.near.has(n) ? .45 : [...n.near].some((m) => drag.near.has(m)) ? .15 : 0;
        tx += (drag.x - drag.tx) * k; ty += (drag.y - drag.ty) * k;
      }
      const dx = tx - n.x, dy = ty - n.y;
      n.vx = (n.vx + dx * .09) * .7;
      n.vy = (n.vy + dy * .09) * .7;
      n.x += n.vx; n.y += n.vy;
      if (Math.abs(dx) + Math.abs(dy) > .4 || Math.abs(n.vx) + Math.abs(n.vy) > .1) moving = true;
      else { n.x = tx; n.y = ty; n.vx = n.vy = 0; }
    }
    S.moving = moving;
  }

  // ---------- вид ----------
  const toScreen = (n) => [(n.x - S.view.x) * S.view.z + S.w / 2, (n.y - S.view.y) * S.view.z + S.h / 2];
  const toWorld = (sx, sy) => [(sx - S.w / 2) / S.view.z + S.view.x, (sy - S.h / 2) / S.view.z + S.view.y];
  function fit(smooth) {
    if (!S.nodes.length) return;
    let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
    for (const n of S.nodes) { x0 = Math.min(x0, n.tx - 20); x1 = Math.max(x1, n.tx + 20); y0 = Math.min(y0, n.ty - 30); y1 = Math.max(y1, n.ty + 30); }
    const narrow = S.w < 600, z = clamp(Math.min((S.w - (narrow ? 16 : 70)) / (x1 - x0 || 1), (S.h - (narrow ? 120 : 104)) / (y1 - y0 || 1)), .06, 1.8);
    // сверху названия скоплений и строка состояния
    const x = (x0 + x1) / 2, y = (y0 + y1) / 2 - 6 / z;
    if (smooth) flyTo(x, y, z, true);
    else { Object.assign(S.view, { x, y, z }); request(); }
  }
  function flyTo(x, y, z, auto) {
    if (!auto) S.touched = true;
    S.glide = null;
    z = clamp(z, .1, 8);
    if (reduce.matches) { Object.assign(S.view, { x, y, z }); S.fly = null; request(); writeHash(); return; }
    S.fly = { t0: performance.now(), ms: 650, from: { ...S.view }, to: { x, y, z } };
    request();
  }
  function zoomAt(sx, sy, factor) {
    const [x, y] = toWorld(sx, sy);
    S.view.z = clamp(S.view.z * factor, .1, 8);
    S.view.x = x - (sx - S.w / 2) / S.view.z;
    S.view.y = y - (sy - S.h / 2) / S.view.z;
    S.touched = true;
  }
  function size() {
    const { box, frame, stage, canvas } = S.ui;
    const above = frame.getBoundingClientRect().top + window.scrollY;
    frame.style.height = Math.max(420, Math.floor(window.innerHeight - above - below(frame))) + 'px';
    box.classList.toggle('kpr-mm--narrow', window.innerWidth < 720);
    const w = stage.clientWidth, h = stage.clientHeight, dpr = Math.min(2, window.devicePixelRatio || 1);
    if (w === S.w && h === S.h && dpr === S.dpr) return;
    S.w = w; S.h = h; S.dpr = dpr;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    // место узнаётся не сразу: пока карта только открылась, раскладываем заново под настоящую форму
    if (S.nodes.length && !S.touched && !S.opt.panel && performance.now() - S.born < 2500 && Math.abs(Math.log(w / Math.max(h, 1) / S.laid)) > .25) {
      S.clusters = new Map();
      lay();
      for (const n of S.nodes) { n.x = n.tx; n.y = n.ty; }
    }
    if (!S.touched) fit(false);
    request();
  }
  function theme() {
    S.dark = D.documentElement.getAttribute('data-bs-theme') !== 'light';
    S.ui.frame.classList.toggle('kpr-mm--light', !S.dark);
    request();
  }

  // ---------- постеры ----------
  // маленькие копии: большая картинка отпускается сразу; серым — обесцвеченная
  function poster(kp) {
    let p = S.posters.get(kp);
    if (p) { S.posters.delete(kp); S.posters.set(kp, p); return p; }
    if (S.loading >= 6) return null;
    p = { color: null, grey: null };
    S.posters.set(kp, p);
    S.loading++;
    const img = posterImg(), me = S;
    const done = () => { img.onload = img.onerror = null; img.removeAttribute('src'); if (S === me) { me.loading--; request(); } };
    img.onload = () => {
      if (S === me && !(img.naturalWidth === 208 && img.naturalHeight === 304)) {
        p.color = D.createElement('canvas');
        p.color.width = 96; p.color.height = 144;
        p.color.getContext('2d').drawImage(img, 0, 0, 96, 144);
      }
      done();
    };
    img.onerror = done;
    img.src = posterSrc(kp);
    for (const [k, v] of S.posters) { if (S.posters.size <= 520) break; if (v.color) v.color.width = v.color.height = 0; if (v.grey) v.grey.width = v.grey.height = 0; S.posters.delete(k); }
    return p;
  }
  function greyOf(p) {
    if (!p.grey) {
      p.grey = D.createElement('canvas');
      p.grey.width = 96; p.grey.height = 144;
      const c = p.grey.getContext('2d');
      c.filter = 'grayscale(1) contrast(.9)';
      c.drawImage(p.color, 0, 0);
    }
    return p.grey;
  }

  // ---------- рисование ----------
  function request() { if (S && !S.frame && !S.dead && !D.hidden && !S.away) S.frame = requestAnimationFrame(render); }
  const colorOf = (n, c) => { const k = S.clusters.get(n.cl); return k && (n.src || n.home) ? c.group[k.color % c.group.length] : c.none; };
  // постеры появляются разом: свои и лучшие серые на одном масштабе, остальные серые ближе. Дальше точки
  const own = (n) => n.geo ?? n.src;   // каким он был нарисован под рукой: от этого зависят размер и место галочки
  const isPoster = (n) => S.view.z >= (S.w < 600 ? .4 : .46) * (own(n) || n.rank < 8 || (S.route && S.route.some((x) => x.kp === n.kp)) ? 1 : 2.8);
  // радиус на экране (постер: половина ширины); размеры в мире заданы раскладкой и наложений не дают
  const radius = (n) => (isPoster(n) ? (own(n) ? 20 : n.rank < 8 ? 17 : 10) * S.view.z
    : own(n) ? Math.max(3.2, 18 * S.view.z) : n.rank < 8 ? Math.max(3, 13 * S.view.z) : Math.max(1.4, 7 * S.view.z));
  // что под узлом занято: [x, y, w, h]
  const rect = (n) => {
    const [x, y] = toScreen(n), r = radius(n);
    return isPoster(n) ? [x - r, y - r * 1.5, r * 2, r * 3] : [x - r, y - r, r * 2, r * 2];
  };
  function lightUp() {
    const k = S.hover >= 0 ? S.hover : S.picked, n = S.byKp.get(k);
    const set = (list) => new Set(list.map((x) => S.byKp.get(x)).filter(Boolean));
    if (n) S.lit = new Set([n, ...n.near]);
    else if (S.route) S.lit = set(S.route.map((x) => x.kp));
    else if (S.mark) S.lit = set(S.mark);
    else S.lit = null;
  }
  function render(now) {
    S.frame = 0;
    if (S.dead || !S.w) return;
    let again = false;
    if (S.moving) { step(); again = true; }
    if (S.fly) {
      const f = S.fly, t = clamp((now - f.t0) / f.ms, 0, 1), e = t < .5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
      S.view.x = f.from.x + (f.to.x - f.from.x) * e;
      S.view.y = f.from.y + (f.to.y - f.from.y) * e;
      S.view.z = Math.exp(Math.log(f.from.z) + (Math.log(f.to.z) - Math.log(f.from.z)) * e);
      if (t >= 1) { S.fly = null; writeHash(); } else again = true;
    }
    if (S.glide) {
      const g = S.glide, dt = Math.min(50, now - g.t);
      g.t = now;
      S.view.x -= g.vx * dt / S.view.z; S.view.y -= g.vy * dt / S.view.z;
      const slow = Math.exp(-dt / 280);
      g.vx *= slow; g.vy *= slow;
      if (Math.hypot(g.vx, g.vy) < .02) { S.glide = null; writeHash(); } else again = true;
    }
    lightUp();
    if (paint(now)) again = true;
    placeOverlay();
    if (again) request();
  }
  // плавная дуга: опорная точка сбоку от середины
  function curve(a, b, bend) {
    const [x0, y0] = toScreen(a), [x1, y1] = toScreen(b);
    return [x0, y0, (x0 + x1) / 2 - (y1 - y0) * .16 * bend, (y0 + y1) / 2 + (x1 - x0) * .16 * bend, x1, y1];
  }
  const middle = ([x0, y0, cx, cy, x1, y1]) => [x0 * .25 + cx * .5 + x1 * .25, y0 * .25 + cy * .5 + y1 * .25];
  function stroke(ctx, p) {
    ctx.beginPath();
    ctx.moveTo(p[0], p[1]);
    ctx.quadraticCurveTo(p[2], p[3], p[4], p[5]);
    ctx.stroke();
  }
  function paint(now) {
    const c = COLORS[S.dark ? 'dark' : 'light'], ctx = S.ctx, { w, h, lit } = S;
    let moving = false;
    ctx.setTransform(S.dpr, 0, 0, S.dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);
    const shown = (n) => (reduce.matches ? 1 : clamp((now - n.born) / 320, 0, 1));
    const focus = S.byKp.get(S.hover >= 0 ? S.hover : S.picked);
    const many = S.nodes.length > 160, scale = clamp(S.view.z * 1.3, .5, 1.6);
    // связи: дальние между скоплениями бледнее, внутри скопления яркие и толще по силе, нити к серым тонкие
    ctx.lineCap = 'round';
    for (const pass of [0, 1, 2]) {
      for (const e of S.edges) {
        const both = !!e.a.src && !!e.b.src, inside = e.a.cl === e.b.cl;
        const on = !!focus && (e.a === focus || e.b === focus);
        const kind = on ? 2 : both && !inside ? 0 : 1;
        if (kind !== pass || (!on && (both ? !e.show : !e.main))) continue;
        const va = Math.min(shown(e.a), shown(e.b));
        if (va < 1) moving = true;
        if (va <= 0) continue;
        const p = curve(e.a, e.b, e.bend);
        if (Math.max(p[0], p[4]) < -40 || Math.min(p[0], p[4]) > w + 40 || Math.max(p[1], p[5]) < -40 || Math.min(p[1], p[5]) > h + 40) continue;
        const dim = lit && !on;
        ctx.globalAlpha = va * (dim ? .05 : on ? .95 : both ? (inside ? (S.view.z > 1 ? .6 : S.dark ? .85 : .75) : many ? .14 : (S.dark ? .42 : .4)) : (S.dark ? .48 : .55));
        ctx.strokeStyle = colorOf(e.a.src ? e.a : e.b, c);
        ctx.lineWidth = (both ? (inside ? clamp(1.4 + e.w / 8, 1.6, 4) : clamp(1 + e.w / 12, 1.2, 2.6)) : 1.1) * (on ? 1.4 : 1) * Math.min(scale, 1.15);
        ctx.setLineDash(DASH[e.type]);
        stroke(ctx, p);
      }
    }
    ctx.setLineDash([]);
    // путь между двумя фильмами
    if (S.route) {
      ctx.globalAlpha = 1;
      ctx.strokeStyle = c.top;
      ctx.lineWidth = 4;
      for (let i = 1; i < S.route.length; i++) {
        const a = S.byKp.get(S.route[i - 1].kp), b = S.byKp.get(S.route[i].kp);
        if (a && b) stroke(ctx, curve(a, b, 1));
      }
    }
    // узлы: серые под яркими, выбранный сверху
    const order = [...S.nodes].sort((a, b) => (a === focus) - (b === focus) || a.src - b.src);
    // постеров за кадр не больше, чем держит кэш: иначе они вытесняли бы друг друга без конца
    let used = 0;
    for (const n of order) {
      const v = shown(n);
      if (v < 1) moving = true;
      if (v <= 0) continue;
      let [x, y] = toScreen(n), r = radius(n);
      if (x < -60 || x > w + 60 || y < -90 || y > h + 90) continue;
      const pop = n.pop && !reduce.matches ? (now - n.pop) / 900 : 1;
      if (pop < 1) moving = true;
      if (pop >= 0 && pop < 1) r *= 1 + .5 * Math.sin(Math.PI * Math.min(1, pop * 1.6)) * (1 - pop);
      const big = isPoster(n), alpha = v * (lit && !lit.has(n) ? .16 : 1), col = colorOf(n, c), top = !n.src && n.rank < 8;
      // свечение своих
      if (n.src && S.dark && big) {
        const g = ctx.createRadialGradient(x, y, r * .5, x, y, r * 2.6);
        g.addColorStop(0, col + '40'); g.addColorStop(1, col + '00');
        ctx.globalAlpha = alpha;
        ctx.fillStyle = g;
        ctx.beginPath(); ctx.arc(x, y, r * 2.6, 0, 7); ctx.fill();
      }
      if (pop >= 0 && pop < 1) {
        ctx.globalAlpha = (1 - pop) * alpha;
        ctx.strokeStyle = n.src ? col : c.ring;
        ctx.lineWidth = 2;
        ctx.beginPath(); ctx.arc(x, y, r + 40 * pop, 0, 7); ctx.stroke();
      }
      ctx.globalAlpha = alpha;
      const p = big && used < 480 ? (used++, poster(n.kp)) : null;
      const path = () => {
        ctx.beginPath();
        if (big) ctx.roundRect(x - r, y - r * 1.5, r * 2, r * 3, Math.min(10, r * .22));
        else ctx.arc(x, y, r, 0, 7);
      };
      path();
      ctx.fillStyle = n.src ? col : big ? c.fill : c.grey;
      ctx.fill();
      if (p && p.color) {
        ctx.save();
        path(); ctx.clip();
        ctx.drawImage(n.src ? p.color : greyOf(p), x - r, y - r * 1.5, r * 2, r * 3);
        if (!n.src) { ctx.globalAlpha = alpha * (S.dark ? .42 : .35); ctx.fillStyle = c.fill; ctx.fillRect(x - r, y - r * 1.5, r * 2, r * 3); }
        ctx.restore();
        ctx.globalAlpha = alpha;
      } else if (big && r >= 18) {
        ctx.fillStyle = n.src ? '#111' : c.soft;
        ctx.font = `700 ${Math.min(12, r * .42)}px ${FONT}`;
        ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
        wrap(ctx, n.ru || n.orig, r * 1.8, 4).forEach((s, i, a) => ctx.fillText(s, x, y + (i - (a.length - 1) / 2) * Math.min(14, r * .5)));
      }
      path();
      if (n.src) {
        // своё: постер в рамке цвета скопления; не на сайте — пунктиром. Точкой — только пунктир, когда его видно
        const onSite = n.site === 1;
        if (big || (!onSite && r >= 6)) {
          ctx.lineWidth = big ? 2.5 : 1.5;
          ctx.strokeStyle = big ? col : S.dark ? '#fff' : '#1b1b22';
          if (!onSite) ctx.setLineDash([4, 3.5]);
          ctx.stroke();
          ctx.setLineDash([]);
        }
        if (big && (n.site === 2 || n.site === 3)) badge(ctx, x + r, y - r * 1.5, '?', c);
      } else {
        ctx.lineWidth = top ? 2 : 1;
        ctx.strokeStyle = top ? c.top : c.ring;
        ctx.stroke();
        if (top && big) {
          ctx.globalAlpha = alpha * .45;
          ctx.beginPath();
          ctx.roundRect(x - r - 3, y - r * 1.5 - 3, r * 2 + 6, r * 3 + 6, Math.min(12, r * .3));
          ctx.stroke();
        }
      }
    }
    labels(ctx, c, focus, shown);
    ctx.globalAlpha = 1;
    return moving || S.nodes.some((n) => n.pop && now - n.pop < 900);
  }
  function badge(ctx, x, y, text, c) {
    ctx.beginPath(); ctx.arc(x, y, 7, 0, 7); ctx.fillStyle = c.top; ctx.fill();
    ctx.fillStyle = S.dark ? '#111' : '#fff'; ctx.font = `800 10px ${FONT}`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.fillText(text, x, y + .5);
  }
  function wrap(ctx, text, width, lines) {
    const out = [];
    let cur = '';
    for (const word of String(text).split(' ')) {
      const next = cur ? cur + ' ' + word : word;
      if (ctx.measureText(next).width <= width || !cur) cur = next; else { out.push(cur); cur = word; }
    }
    out.push(cur);
    return out.slice(0, lines);
  }
  const clip = (s, n) => (s.length > n ? s.slice(0, Math.max(1, n - 1)).trimEnd() + '…' : s);
  function labels(ctx, c, focus, shown) {
    const boxes = [], { w, h } = S, z = S.view.z, narrow = w < 600;
    const free = (x, y, bw, bh) => {
      for (const b of boxes) if (x < b[0] + b[2] && b[0] < x + bw && y < b[1] + b[3] && b[1] < y + bh) return false;
      boxes.push([x, y, bw, bh]);
      return true;
    };
    const write = (text, x, y, font, px, color, alpha, force) => {
      ctx.font = font;
      const tw = ctx.measureText(text).width;
      if (!force && (x - tw / 2 < 2 || x + tw / 2 > w - 2 || y < 8 || y > h - 8)) return false;
      if (!free(x - tw / 2 - 2, y - px * .65, tw + 4, px * 1.3) && !force) return false;
      ctx.globalAlpha = alpha;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle'; ctx.lineJoin = 'round';
      ctx.lineWidth = 4; ctx.strokeStyle = c.halo; ctx.strokeText(text, x, y);
      ctx.fillStyle = color; ctx.fillText(text, x, y);
      return true;
    };
    // свои фильмы подписями не закрываем
    for (const n of S.nodes) if (n.src || n === focus) boxes.push(rect(n));
    const name = (n) => n.ru || n.orig;
    if (focus) {
      const said = new Set();
      for (const e of S.edges) {
        if (e.a !== focus && e.b !== focus) continue;
        const other = e.a === focus ? e.b : e.a, [ox, oy, ow, oh] = rect(other), [mx, my] = middle(curve(e.a, e.b, e.bend));
        write(clip(name(other), 26), ox + ow / 2, oy + oh + 9, `700 12px ${FONT}`, 12, c.text, 1);
        // одинаковую причину на всех лучах не повторяем
        if (!said.has(e.label) && write(clip(e.label, narrow ? 28 : 46), mx, my, `600 11px ${FONT}`, 11, colorOf(other.src ? other : focus, c), 1)) said.add(e.label);
      }
      const [x, y, bw, bh] = rect(focus);
      write(clip(name(focus), 36), x + bw / 2, y + bh + 10, `800 13px ${FONT}`, 13, c.text, 1, true);
    } else if (S.route) {
      for (let i = 0; i < S.route.length; i++) {
        const n = S.byKp.get(S.route[i].kp);
        if (!n) continue;
        const [x, y, bw, bh] = rect(n);
        write(clip(name(n), 30), x + bw / 2, y + bh + 10, `800 13px ${FONT}`, 13, c.text, 1, true);
        const prev = i && S.byKp.get(S.route[i - 1].kp);
        if (prev) { const [mx, my] = middle(curve(prev, n, 1)); write(clip(S.route[i].label, narrow ? 28 : 46), mx, my, `700 12px ${FONT}`, 12, c.top, 1, true); }
      }
    }
    // названия скоплений: над своим скоплением, где раскладка оставила под них место
    const px = narrow ? 12 : clamp(12 + z * 6, 13, 19);
    for (const g of [...S.clusters.values()].sort((a, b) => b.src - a.src || b.all - a.all)) {
      if (g.key[0] !== 'g' || !g.src) continue;
      const x = (g.x - S.view.x) * z + w / 2, y = (g.y - g.R - S.view.y) * z + h / 2;
      const color = c.group[g.color % c.group.length], alpha = focus || S.route ? .25 : 1;
      for (const dy of [-px * .5, px * .8, -px * 1.8, px * 2.1]) if (write(g.key.slice(1), x, y + dy, `800 ${px}px ${FONT}`, px, color, alpha)) break;
    }
    // названия фильмов: когда постер достаточно крупный, чтобы подпись поместилась под ним
    const few = S.nodes.filter((n) => n.src).length <= 14;
    const list = S.nodes.filter((n) => shown(n) >= 1 && (!S.lit || S.lit.has(n)) && n !== focus && !S.route
      && z >= (n.src ? (few ? .7 : 1) : n.rank < 8 ? 1 : 2)).sort((a, b) => b.src - a.src || a.rank - b.rank);
    let count = 0;
    for (const n of list) {
      const [x, y, bw, bh] = rect(n);
      const top = !n.src && n.rank < 8;
      if (write(clip(name(n), Math.min(30, Math.floor(70 * z / 6))), x + bw / 2, y + bh + 9, `${top ? 700 : 500} 11px ${FONT}`, 11, top ? c.top : n.src ? c.text : c.soft, 1) && ++count > 80) break;
    }
  }

  // ---------- карточка и отметка ----------
  const SITE = { 0: 'отмечено только здесь', 1: 'отмечено на Kinopub', 2: 'отмечено только здесь: на Kinopub не нашёлся', 3: 'отмечено только здесь: не отправилось на Kinopub' };
  const stateOf = (n) => (n.keys && n.keys.some((k) => rikiMyFilms.busy(k)) ? 'отправляю на Kinopub…' : SITE[n.site || 0]);
  const HISTORY = 'Kinopub добавит их в историю сегодняшним днём';
  const onlyHere = () => !!GM_getValue('mm.local');   // выбор «Только на карте» запоминается
  function card(n) {
    const { tip } = S.ui;
    const img = posterImg(), text = el('div', 'kpr-mm-tip-text'), acts = el('div', 'kpr-mm-tip-acts');
    img.src = posterSrc(n.kp);
    text.append(el('b', '', n.ru || n.orig), el('span', 'kpr-mm-sub', [n.year, n.ru && n.orig !== n.ru ? n.orig : ''].filter(Boolean).join(' · ')));
    if (n.genres.length) text.append(el('span', 'kpr-mm-sub', n.genres.join(', ')));
    const why = el('div', 'kpr-mm-why');
    if (n.why.length) why.append(el('span', 'kpr-mm-label', n.src ? `Связан с вашими: ${n.deg}` : `Почему он здесь: связан с вашими (${n.deg})`));
    for (const [a, b] of n.why) { const p = el('p'); p.append(el('b', '', a), ' — ' + b); why.append(p); }
    const film = { kp: n.kp, ru: n.ru, orig: n.orig, year: n.year };
    const open = newTab(el('a', 'btn btn-secondary btn-sm', 'Открыть'));
    open.href = searchHref(film);
    open.addEventListener('click', leave);
    const mark = button('btn btn-sm ' + (n.src ? 'btn-secondary' : 'btn-primary'), n.src ? 'Я это не смотрел' : '✓ Смотрел', () => toggle(n));
    let choice = null;
    if (!n.src) {
      const box = el('input');
      box.type = 'checkbox';
      box.checked = onlyHere();
      const hint = () => { mark.title = box.checked ? '' : 'Kinopub добавит фильм в историю сегодняшним днём'; };
      box.addEventListener('change', () => { GM_setValue('mm.local', box.checked ? 1 : 0); hint(); });
      hint();
      choice = el('label', 'kpr-mm-local');
      choice.append(box, document.createTextNode(' Только на карте'));
    }
    acts.append(mark, open, button('btn btn-secondary btn-sm kpr-mm-from', 'Путь отсюда', () => startPath(n)));
    // постер может не прийти: место под него держит обёртка
    const pic = el('span', 'kpr-mm-tip-pic');
    pic.append(img);
    // первым делом: смотрел человек этот фильм или карта его предлагает
    const seen = el('div', 'kpr-mm-seen' + (n.src ? ' kpr-mm-seen--on' : ''));
    seen.append(el('b', '', n.src ? '✓ Вы это смотрели' : 'Вы не смотрели'));
    if (n.src) seen.append(el('span', 'kpr-mm-sub kpr-mm-site kpr-mm-site--' + (n.site || 0), stateOf(n)));
    if (n.src && n.as) seen.append(el('span', 'kpr-mm-sub kpr-mm-as', 'На Kinopub: ' + n.as.filter(Boolean).join(', ')));
    // строка сайта есть всегда: ответ не сдвигает кнопки под курсором
    seen.append(el('span', 'kpr-mm-sub kpr-mm-onsite', siteLine(n)));
    tip.replaceChildren(seen, pic, text, why);
    if (n.src) {
      if (n.site !== 1 && n.keys && !n.keys.some((k) => rikiMyFilms.busy(k))) {
        why.append(button('btn btn-secondary btn-sm', n.site === 3 || n.site === 2 ? 'Повторить' : 'Отметить на Kinopub', () => { rikiMyFilms.queue(n.keys); card(n); placeOverlay(); }));
      }
    }
    tip.append(acts);
    if (choice) acts.append(choice);
    tip.dataset.kp = n.kp;
  }
  function siteLine(n) {
    const there = rikiMyFilms.onSite(n.kp);
    if (!there) return S.asking === n.kp ? 'Проверяю на Kinopub…' : '';
    return /есть, просмотрен/.test(there) ? 'На Kinopub уже отмечен просмотренным' : there;
  }
  // состояние открытой карточки поменялось (ответ сайта, очередь): правим надписи, ничего не переставляя
  function patchCard(n) {
    const { tip } = S.ui, seen = tip.querySelector('.kpr-mm-seen'), mark = tip.querySelector('.kpr-mm-tip-acts > button');
    if (!seen || !mark) return;
    seen.classList.toggle('kpr-mm-seen--on', !!n.src);
    seen.querySelector('b').textContent = n.src ? '✓ Вы это смотрели' : 'Вы не смотрели';
    seen.querySelector('.kpr-mm-onsite').textContent = siteLine(n);
    const state = seen.querySelector('.kpr-mm-site');
    if (state) state.textContent = stateOf(n);
    mark.textContent = n.src ? 'Я это не смотрел' : '✓ Смотрел';
    mark.classList.toggle('btn-primary', !n.src);
    mark.classList.toggle('btn-secondary', !!n.src);
    const choice = tip.querySelector('.kpr-mm-local'), open = tip.querySelector('.kpr-mm-tip-acts > a');
    if (choice) choice.style.visibility = n.src ? 'hidden' : '';
    if (open) open.href = searchHref(n);   // номер на сайте мог только что найтись
  }
  // задержались на фильме полсекунды: один раз спросить сайт, есть ли он там и просмотрен ли
  function lookAt(n) {
    const kp = n ? n.kp : 0;
    if (S.looked === kp) return;
    S.looked = kp;
    clearTimeout(S.lookTimer);
    S.asking = n && !rikiMyFilms.onSite(n.kp) ? n.kp : 0;
    if (!n) return;
    const me = S;
    S.lookTimer = setTimeout(async () => {
      await rikiMyFilms.check({ kp: n.kp, ru: n.ru, orig: n.orig, year: n.year });
      if (S !== me) return;
      if (S.asking === n.kp) S.asking = 0;
      request();
    }, 500);
  }
  function placeOverlay() {
    const { tip, hit, check } = S.ui, n = S.byKp.get(S.hover >= 0 ? S.hover : S.picked);
    if (!n || S.dragNode || S.glide || S.fly) { tip.hidden = hit.hidden = check.hidden = true; tip.dataset.kp = ''; lookAt(null); return; }
    lookAt(n);
    const v = `${n.src}.${n.site}.${stateOf(n)}.${siteLine(n)}`;
    if (tip.dataset.kp !== String(n.kp)) card(n); else if (tip.dataset.v !== v) patchCard(n);
    tip.dataset.v = v;
    const [x, y, w, h] = rect(n), touch = S.picked === n.kp && S.hover < 0;
    hit.href = searchHref(n);
    hit.hidden = false;
    hit.style.cssText = `left:${x - 3}px;top:${y - 3}px;width:${w + 6}px;height:${h + 6}px`;
    check.hidden = false;
    // щелчок отмечает тот фильм, у которого галочка нарисована, даже если наведение уже сменилось
    check.dataset.kp = n.kp;
    check.classList.toggle('on', !!n.src);
    check.textContent = '✓';
    check.title = n.src ? 'Я это не смотрел (V)' : 'Смотрел (V)';
    check.setAttribute('aria-label', n.src ? 'Я это не смотрел' : 'Смотрел');
    // у мелкой точки галочка стоит в стороне: щелчок по фильму не должен его отмечать
    check.style.left = x + w - (w < 30 ? -4 : 6) + 'px';
    check.style.top = y - (w < 30 ? 30 : 22) + 'px';
    tip.hidden = false;
    tip.classList.toggle('kpr-mm-tip--touch', touch);
    if (S.w < 600) { tip.style.left = tip.style.top = ''; return; }
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    const left = x + w + 26 + tw > S.w ? x - tw - 14 : x + w + 26;
    tip.style.left = clamp(left, 6, Math.max(6, S.w - tw - 6)) + 'px';
    tip.style.top = clamp(y - 10, 6, Math.max(6, S.h - th - 6)) + 'px';
  }
  function toast(text, undo) {
    const t = el('div', 'kpr-mm-toast'), me = S;
    t.append(el('span', '', text));
    if (undo) t.append(button('btn btn-secondary btn-sm', 'Вернуть', () => { t.remove(); undo(); }));
    me.ui.toasts.replaceChildren(t);
    clearTimeout(me.toastTimer);
    me.toastTimer = setTimeout(() => t.remove(), 7000);
  }
  // поставить или снять «смотрел». Из быстрого старта (local) на сайт не уходит
  function toggle(n, local = onlyHere()) {
    if (!n) return;
    const name = `${n.ru || n.orig} (${n.year})`;
    // состояние сменилось само меньше секунды назад: человек целился в прежнюю надпись
    if (n.flipped && performance.now() - n.flipped < 700 && !!n.src !== !!n.was) {
      toast(n.src ? `Уже отмечен: ${name}` : `Отметку только что сняли: ${name}`);
      return;
    }
    n.geo = own(n);
    n.flipped = 0;
    if (n.src) {
      S.pending = { hold: n.kp };
      const undo = rikiMyFilms.unmark(n.keys || []);
      Object.assign(n, { src: 0, keys: null, site: 0, rank: 0, r: 9, pop: performance.now() });
      toast(`Отметка снята: ${name}`, () => { S.pending = { focus: n.kp }; undo(); });
    } else {
      // сразу зажигаем, соседи подтянутся после расчёта
      Object.assign(n, { src: 1, site: 0, keys: ['k' + n.kp], r: 16, pop: performance.now() });
      S.pending = { focus: n.kp };
      rikiMyFilms.mark(n, !local);
      toast(`Отмечено: ${name}${local ? ' — только на карте' : ''}`, () => { S.pending = { hold: n.kp }; rikiMyFilms.unmark(['k' + n.kp, ...((S.byKp.get(n.kp) || {}).keys || [])]); });
    }
    S.ui.tip.dataset.kp = '';
    request();
  }
  // хранилище изменилось (отметка, ответ сайта, другая часть скрипта): пересчитать, когда утихнет
  // перекрасить на месте по свежему хранилищу: ни пересчёта, ни новой раскладки
  function repaint() {
    const d = rikiMyFilms.raw(), keys = new Map(), named = new Map(), site = readSite();
    const name = (t, y) => `${String(t || '').toLowerCase().replace(/ё/g, 'е')}|${y}`;
    for (const [k, x] of Object.entries(d.f)) {
      const kp = +x[3] || (k[0] === 'k' ? +k.slice(1) : 0);
      if (kp) (keys.get(kp) || keys.set(kp, []).get(kp)).push(k);
      else named.set(name(x[0], x[2]), k);
    }
    for (const n of S.nodes) {
      let mine = keys.get(n.kp) || (n.keys || []).filter((k) => d.f[k]);
      if (!mine.length) {
        const id = site[n.kp] && site[n.kp][2], same = id && d.f[id] ? id : named.get(name(n.ru || n.orig, n.year));
        if (same) mine = [same];
      }
      const src = mine.length ? 1 : 0;
      if (src !== (n.src ? 1 : 0)) {
        n.geo = own(n); n.was = n.src; n.flipped = performance.now();
        n.src = src;
      }
      n.keys = src ? mine : null;
      n.site = src ? d.f[mine[0]][5] : 0;
    }
  }
  function changed(why) {
    if (!S) return;
    // своё действие или очередь отметок: карточку строим заново (появляется «Повторить»); ответ на наведение только правит надписи
    if (why !== 'check') S.ui.tip.dataset.kp = '';
    paintStatus();
    paintFooter();
    request();
    // своё действие (S.pending) пересчитывает сразу. Остальное, пока карта под рукой, идёт сбор или отвечает сайт, —
    // только перекраска; новая раскладка будет при следующем действии человека
    if (!S.pending && S.data && S.data.matched) {
      // конец сбора — следствие своего щелчка: ждём, только пока под курсором сам фильм или открыта карточка
      const card = S.hover >= 0 || S.picked >= 0, busy = card || (S.over && why !== 'collected'), run = rikiMyFilms.collecting();
      if (why === 'collected' && card) S.after = true;
      if (busy || (run && run.running) || (why === 'check' && S.opt.panel !== 'quick')) { repaint(); return; }
    }
    clearTimeout(S.again);
    S.again = setTimeout(() => {
      if (!S) return;
      const how = S.pending || {};
      S.pending = null;
      refresh(how);
    }, 60);
  }
  function nextBest() {
    const list = S.nodes.filter((n) => !n.src).sort((a, b) => b.deg - a.deg || a.rank - b.rank);
    if (!list.length) return toast('Пока нечего показать: отметьте ещё несколько фильмов');
    const n = list[S.bestAt++ % list.length];
    S.picked = n.kp;
    S.hover = -1;
    flyTo(n.tx, n.ty, clamp(S.view.z, 1.1, 1.6));
    S.ui.stage.focus({ preventScroll: true });
    request();
  }

  // ---------- путь между двумя фильмами ----------
  function startPath(from) {
    if (S.route || S.opt.panel) panel('');
    S.pathFrom = from ? from.kp : 0;
    S.picked = S.hover = -1;
    S.ui.pathB.classList.add('active');
    toast(from ? `От «${from.ru || from.orig}». Щёлкните второй фильм` : 'Щёлкните первый фильм');
    request();
  }
  async function choose(n) {
    if (!S.pathFrom) { startPath(n); return; }
    if (n.kp === S.pathFrom) return;
    const me = S, from = S.pathFrom;
    S.pathFrom = null;
    S.ui.pathB.classList.remove('active');
    S.picked = S.hover = -1;
    const chain = await ask('graph', { path: [from, n.kp], entries: [], deny: await deny() }).catch(() => null);
    if (S !== me) return;
    if (!chain) { toast('Связи между этими фильмами не нашлось'); return; }
    me.ui.toasts.textContent = '';
    me.route = chain;
    me.opt.panel = 'path';
    paintPanel();
    size();
    await refresh();
    if (S !== me || !me.route) return;
    // показать цепочку целиком
    const list = me.route.map((x) => me.byKp.get(x.kp)).filter(Boolean);
    const xs = list.map((x) => x.tx), ys = list.map((x) => x.ty);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    flyTo((x0 + x1) / 2, (y0 + y1) / 2, clamp(Math.min((me.w - 160) / (x1 - x0 || 1), (me.h - 180) / (y1 - y0 || 1)), .1, 1.3));
  }
  function pathPanel(body) {
    const list = el('ol', 'kpr-mm-path');
    for (const x of S.route || []) {
      const li = el('li'), a = newTab(el('a', '', x.ru || x.orig));
      if (x.label) li.append(el('span', 'kpr-mm-sub', x.label));
      a.href = searchHref(x);
      a.addEventListener('click', leave);
      li.append(a, el('span', 'kpr-mm-sub', ' ' + x.year));
      list.append(li);
    }
    body.append(list, button('btn btn-secondary btn-sm', 'Другой путь', () => startPath()));
  }

  // ---------- панели ----------
  function panel(name) {
    S.opt.panel = name;
    S.mark = null;
    const had = !!S.route;
    if (name !== 'path') S.route = null;
    if (had && !S.route) refresh();
    S.picked = S.hover = -1;
    request();
    paintPanel();
    writeHash();
    size();
    requestAnimationFrame(() => { if (S) size(); });
  }
  function paintPanel() {
    const { side, frame, addB, bakB, sumB, filB } = S.ui, name = S.opt.panel;
    frame.dataset.panel = name;
    if (name !== 'backup') rikiBackup.reset();
    for (const [b, v] of [[addB, 'quick'], [bakB, 'backup'], [sumB, 'sum'], [filB, 'filters']]){ b.classList.toggle('active', name === v); b.setAttribute('aria-expanded', name === v); }
    side.hidden = !name;
    side.textContent = '';
    paintStatus();
    if (!name) return;
    const head = el('div', 'kpr-mm-side-head'), body = el('div', 'kpr-mm-side-body');
    head.append(el('h2', '', name === 'quick' ? 'Что вы смотрели?' : name === 'sum' ? 'Что из этого следует' : name === 'path' ? 'Путь между фильмами' : name === 'backup' ? 'Копия' : 'Фильтры'));
    const x = button('kpr-mm-x', '×', () => panel(''));
    x.setAttribute('aria-label', 'Закрыть');
    head.append(x);
    side.append(head, body);
    S.ui.body = body;
    if (name === 'quick') quickPanel(body); else if (name === 'sum') sumPanel(body); else if (name === 'path') pathPanel(body); else if (name === 'backup') rikiBackup.panel(body); else filterPanel(body);
  }

  // «Что вы смотрели?»
  function quickCard(f) {
    const b = el('button', 'kpr-mm-pick'), pic = el('span', 'kpr-mm-pick-pic'), img = posterImg();
    b.type = 'button';
    img.loading = 'lazy';
    img.src = posterSrc(f.kp);
    pic.append(el('span', 'kpr-mm-pick-name', f.ru || f.orig), img, el('i', '', '✓'));
    b.append(pic, el('span', 'kpr-mm-pick-title', f.ru || f.orig), el('span', 'kpr-mm-sub', f.year));
    b.dataset.kp = f.kp;
    const paint = () => b.setAttribute('aria-pressed', !!(S.byKp.get(f.kp) || {}).src || S.chosen.has(f.kp));
    paint();
    b.addEventListener('click', (e) => {
      if (!e.isTrusted || !S) return;
      const n = S.byKp.get(f.kp);
      if (b.getAttribute('aria-pressed') === 'true') {
        S.chosen.delete(f.kp);
        S.pending = {};
        rikiMyFilms.unmark((n && n.src && n.keys) || ['k' + f.kp]);
        if (n) Object.assign(n, { src: 0, keys: null, pop: performance.now() });
      } else {
        S.chosen.add(f.kp);
        if (n) Object.assign(n, { src: 1, site: 0, keys: ['k' + f.kp], r: 16, pop: performance.now() });
        S.pending = { focus: f.kp };
        rikiMyFilms.mark(f, false);
      }
      paint();
      request();
    });
    return b;
  }
  // «Что вы смотрели?»: те же проверки, по одной, только по показанному списку
  async function checkQuick(me, list) {
    for (const f of list) {
      await new Promise((ok) => setTimeout(ok, 300));
      if (S !== me || me.opt.panel !== 'quick') return;
      await rikiMyFilms.check(f);
      if (S !== me) return;
      if (/есть, просмотрен/.test(rikiMyFilms.onSite(f.kp))) {
        me.chosen.add(f.kp);
        const b = me.ui.stage.ownerDocument.querySelector(`.kpr-mm-pick[data-kp="${f.kp}"]`);
        if (b) b.setAttribute('aria-pressed', 'true');
      }
    }
  }
  async function moreQuick() {
    if (!S || S.quickBusy) return;
    const me = S;
    me.quickBusy = true;
    try {
      const denied = await deny(), mine = rikiMyFilms.all();
      const list = await ask('graph', { quick: { n: 30, offered: me.quick.map((f) => f.kp) }, entries: mine.entries, deny: denied, absent: absent() });
      if (S !== me) return;
      me.quick.push(...list);
      checkQuick(me, list);
      if (me.opt.panel === 'quick') { me.ui.grid.append(...list.map(quickCard)); me.ui.moreB.hidden = !list.length; }
    } catch (e) { console.info('[Kinopub: моя карта]', e.message || e); } finally { me.quickBusy = false; }
  }
  function quickPanel(body) {
    S.chosen = S.chosen || new Set();
    const intro = el('p', 'kpr-mm-intro', 'Отмечайте щелчком: карта растёт сразу. Отметки остаются в этом браузере; на Kinopub они уйдут, только если нажать кнопку внизу. Фильмы с отметкой «просмотрено» на страницах сайта, которые вы открываете, добавляются сами.');
    const input = el('input', 'form-control'), found = el('div', 'kpr-mm-grid'), grid = el('div', 'kpr-mm-grid');
    input.type = 'search';
    input.placeholder = 'Добавить по названию';
    input.setAttribute('aria-label', 'Добавить фильм по названию');
    let turn = 0;
    input.addEventListener('input', async () => {
      const mine = ++turn, text = input.value;
      const r = await ask('search', text).catch(() => null);
      if (!S || mine !== turn || input.value !== text) return;
      found.replaceChildren(...(r ? r.films.map(quickCard) : []));
      if (text.trim().length > 1 && r && !r.films.length) found.append(el('p', 'kpr-mm-sub', 'Ничего не нашлось'));
    });
    const moreB = button('btn btn-secondary kpr-mm-more', 'Ещё фильмы', moreQuick);
    const foot = el('div', 'kpr-mm-foot');
    body.append(intro, input, found, grid, moreB);
    S.ui.side.append(foot);
    Object.assign(S.ui, { grid, moreB, foot });
    if (S.quick.length) grid.append(...S.quick.map(quickCard)); else moreQuick();
    paintFooter();
  }
  function paintFooter() {
    if (!S || S.opt.panel !== 'quick' || !S.ui.foot) return;
    const foot = S.ui.foot, p = rikiMyFilms.progress(), wait = rikiMyFilms.waiting();
    if (p) {
      const bar = el('progress');
      bar.max = p.total; bar.value = p.done;
      foot.replaceChildren(el('span', '', `Отмечаю на Kinopub: ${p.done} из ${p.total}`), bar, button('btn btn-secondary btn-sm', 'Стоп', () => rikiMyFilms.stopBulk()));
    } else if (wait.length) {
      foot.replaceChildren(el('span', 'kpr-mm-sub kpr-mm-hist', HISTORY),
        button('btn btn-primary', `Отметить и на Kinopub (${wait.length})`, () => { rikiMyFilms.queue(rikiMyFilms.waiting(), true); paintFooter(); }));
    } else foot.replaceChildren();
  }

  function sumPanel(body) {
    const s = S.data && S.data.summary;
    if (!s || !S.data.matched) { body.append(el('p', 'kpr-mm-intro', 'Отметьте несколько фильмов, и здесь появятся любимые темы, режиссёры и белые пятна.')); return; }
    const group = (title, list) => {
      if (!list.length) return;
      const box = el('div', 'kpr-mm-sec'), row = el('div', 'kpr-mm-chips');
      for (const [name, n, idx] of list) {
        const kps = idx.map((i) => S.data.nodes[i] && S.data.nodes[i].kp).filter(Boolean);
        const b = button('kpr-pill', `${name} · ${n}`, () => {
          const on = b.classList.contains('active');
          for (const x of body.querySelectorAll('.kpr-pill.active')) x.classList.remove('active');
          b.classList.toggle('active', !on);
          S.mark = on ? null : [...new Set([...kps, ...kps.flatMap((kp) => [...((S.byKp.get(kp) || {}).near || [])].map((x) => x.kp))])];
          S.picked = S.hover = -1;
          request();
        });
        row.append(b);
      }
      box.append(el('h3', '', title), row);
      body.append(box);
    };
    group('Любимые темы', s.themes);
    group('Режиссёры', s.dirs);
    group('Актёры', s.actors);
    if (s.holes.length) {
      const box = el('div', 'kpr-mm-sec');
      box.append(el('h3', '', 'Белые пятна'));
      for (const x of s.holes) {
        const a = el('a', 'kpr-mm-hole', `${x.text}: ${x.n ? 'всего ' + x.n + ' из ' + num(S.data.matched) : 'ни одного'}`);
        a.href = baseHash([[x.filter, x.value], ['sort', 'fame']]);
        R.sheets.link(a, a.getAttribute('href'));
        a.addEventListener('click', leave);
        box.append(a);
      }
      body.append(box);
    }
    if (!s.themes.length && !s.dirs.length && !s.actors.length) body.append(el('p', 'kpr-mm-intro', 'Пока ни тема, ни режиссёр не повторились дважды.'));
  }

  function filterPanel(body) {
    const o = S.opt, set = cut.get(), now = year(), LOW = 1930;
    const sec = (title) => { const box = el('div', 'kpr-mm-sec'); box.append(el('h3', '', title)); body.append(box); return box; };
    const redo = () => { writeHash(); paintStatus(); refresh(); };
    // «Скрыть лишнее» (films-cut.js) общее с разделом: любая правка включает его, перерисует cut.on
    const change = (patch) => cut.set({ on: true, ...patch });
    const power = el('label', 'form-check form-switch'), box = el('input', 'form-check-input');
    box.type = 'checkbox';
    box.checked = set.on;
    box.addEventListener('change', () => cut.set({ on: box.checked }));
    power.append(box, el('span', '', 'Скрывать лишнее'));
    body.append(power);
    // годы: двойной ползунок
    const years = sec('Годы'), pair = el('div', 'kpr-mm-range'), label = el('span', 'kpr-mm-sub');
    const range = (v, name) => { const i = el('input'); i.type = 'range'; i.min = LOW; i.max = now; i.value = v; i.setAttribute('aria-label', name); return i; };
    const a = range(set.from || LOW, 'С какого года'), b = range(set.to || now, 'По какой год');
    const say = () => { label.textContent = `${+a.value <= LOW ? 'с самых старых' : 'с ' + a.value} ${+b.value >= now ? 'по сегодня' : 'по ' + b.value}`; };
    for (const i of [a, b]) {
      i.addEventListener('input', () => { if (+a.value > +b.value) (i === a ? b : a).value = i.value; say(); });
      i.addEventListener('change', () => change({ from: +a.value <= LOW ? '' : +a.value, to: +b.value >= now ? '' : +b.value }));
    }
    say();
    pair.append(a, b);
    years.append(pair, label);
    // вид связей
    const links = sec('Связи'), row = el('div', 'kpr-mm-chips');
    for (const [v, text] of [['all', 'Все'], ['dir', 'Режиссёры'], ['act', 'Актёры'], ['theme', 'Темы']]) {
      const chip = button('kpr-pill' + (o.mode === v ? ' active' : ''), text, () => { o.mode = v; redo(); paintPanel(); });
      chip.setAttribute('aria-pressed', o.mode === v);
      row.append(chip);
    }
    links.append(row);
    const lines = el('div', 'kpr-mm-lines');
    for (const [i, k] of KIND.entries()) { const s = el('span'); s.append(el('i', 'l' + i), k); lines.append(s); }
    links.append(lines);
    // темы среди серых
    const own = (S.data ? S.data.summary.themes.map((x) => x[0]) : []);
    const themes = [...new Set([...o.themes, ...own])];
    if (themes.length) {
      const box = sec('Искать среди тем'), list = el('div', 'kpr-mm-chips');
      for (const t of themes) {
        const on = o.themes.includes(t);
        const chip = button('kpr-pill' + (on ? ' active' : ''), t, () => { o.themes = on ? o.themes.filter((x) => x !== t) : [...o.themes, t]; redo(); paintPanel(); });
        chip.setAttribute('aria-pressed', on);
        list.append(chip);
      }
      box.append(list);
    }
    const lands = sec('Без стран'), list = el('div', 'kpr-mm-chips');
    for (const c of ['Индия', 'Россия', 'СССР', 'США', 'Франция', 'Китай', 'Япония', 'Южная Корея', 'Турция']) {
      const on = set.ban.includes(c);
      const chip = button('kpr-pill' + (on ? ' active' : ''), c, () => change({ ban: on ? set.ban.filter((x) => x !== c) : [...set.ban, c] }));
      chip.setAttribute('aria-pressed', on);
      list.append(chip);
    }
    lands.append(list);
    const dist = sec('Ближе к моему — дальше'), slide = range(0, 'Ближе к моему или дальше'), ends = el('div', 'kpr-mm-ends');
    slide.min = 0; slide.max = 100; slide.step = 5; slide.value = o.far;
    slide.addEventListener('change', () => { o.far = +slide.value; redo(); });
    ends.append(el('span', '', 'ближе к моему'), el('span', '', 'дальше'));
    dist.append(slide, ends);
    body.append(button('btn btn-secondary btn-sm', 'Сбросить', () => { Object.assign(o, { mode: 'all', far: FAR, themes: [] }); redo(); paintPanel(); cut.set({ on: false }); }));
    body.append(el('p', 'kpr-mm-sub', 'Лишнее по годам и странам скрывается только среди фильмов, которых вы не видели.'));
  }

  // сбор из истории: кнопка всегда в верхней строке, на пустой карте ещё крупная; здесь же ход и итог
  function paintCollect() {
    const box = S.ui.collect, c = rikiMyFilms.collecting(), d = S.data;
    S.ui.colB.disabled = !!(c && c.running);
    const start = (cls, text) => button(cls, text, () => rikiMyFilms.collect());
    const open = !!box.querySelector('details[open]');
    box.replaceChildren();
    if (!c) {
      if (d && !d.matched) box.append(start('btn btn-primary btn-sm', 'Собрать мои просмотренные'));
    } else if (c.running) {
      box.append(el('span', '', `Страница ${c.page} из ${c.total || '…'}, собрано ${c.n}${c.note ? ` (${c.note})` : ''}`),
        button('btn btn-secondary btn-sm', 'Стоп', () => rikiMyFilms.stopCollect()));
    } else if (c.finished) {
      const lost = new Set(((d && d.lost) || []).filter((k) => c.ids.includes(k)));
      box.append(el('span', '', c.n ? `Собрано ${c.n}, на карте ${c.n - lost.size}, не нашлось в базе ${lost.size}` : `Новых нет, всего ${num(rikiMyFilms.all().entries.length)}`));
      if (lost.size) {
        const det = el('details'), ul = el('ul');
        det.open = open;
        for (const e of rikiMyFilms.all().entries) if (lost.has(e[0])) ul.append(el('li', '', [e[1], e[3]].filter(Boolean).join(', ')));
        det.append(el('summary', '', 'Какие не нашлись'), ul);
        box.append(det);
      }
      box.append(start('btn btn-secondary btn-sm', 'Добрать новое'));
    } else {
      box.append(el('span', '', c.message || `Остановлено: собрано ${c.n}`), start('btn btn-secondary btn-sm', 'Продолжить'));
    }
  }
  function paintStatus() {
    if (!S) return;
    const { status, filB, note, best, legend, tools } = S.ui, d = S.data, o = S.opt;
    const count = (cutKey() ? 1 : 0) + (o.themes.length ? 1 : 0) + (o.mode !== 'all' ? 1 : 0) + (o.far !== FAR ? 1 : 0);
    filB.textContent = count ? `Фильтры · ${count}` : 'Фильтры';
    if (!d) return;
    status.textContent = '';
    paintCollect();
    status.append(S.ui.collect);
    const empty = !d.matched;
    best.hidden = legend.hidden = tools.hidden = empty;
    if (empty) {
      note.replaceChildren(el('b', '', 'Здесь появится ваша карта'), el('p', '', 'Отметьте фильмы, которые смотрели: вокруг них вырастут те, что связаны режиссёром, актёрами, серией или темой.'));
      if (o.panel !== 'quick') note.append(button('btn btn-primary', 'Что вы смотрели?', () => panel('quick')));
      return;
    }
    note.textContent = '';
    status.append(el('span', '', `Ваших: ${num(d.matched)}`));
    if (d.miss) status.append(el('span', '', `не нашлись в базе: ${num(d.miss)}`));
    if (S.serials) status.append(el('span', '', `сериалов (в базе их нет): ${num(S.serials)}`));
    if (d.shown < d.matched || (d.more > 0 && o.more < 8)) status.append(button('kpr-mm-morebtn', 'Показать больше', () => { o.more++; writeHash(); refresh(); }));
  }

  // ---------- ввод ----------
  function pick(sx, sy) {
    let best = null, score = 1e9;
    for (const n of S.nodes) {
      const [x, y, w, h] = rect(n);
      const dx = Math.max(x - sx, 0, sx - x - w), dy = Math.max(y - sy, 0, sy - y - h), d = Math.hypot(dx, dy);
      if (d > 7) continue;
      const v = d * 10 + Math.hypot(x + w / 2 - sx, y + h / 2 - sy) - (n.src ? 4 : 0);
      if (v < score) { score = v; best = n; }
    }
    return best;
  }
  function listen() {
    const { stage, hit, check, tip } = S.ui, me = S;
    const pointers = new Map();
    let drag = null, dragged = false, hideTimer = 0;
    const wheel = rikiWheel();
    const local = (e) => { const r = stage.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    stage.addEventListener('pointerenter', (e) => { if (e.pointerType === 'mouse') S.over = true; });
    stage.addEventListener('pointerleave', (e) => {
      if (e.pointerType !== 'mouse') return;
      S.over = false;
      // сбор из истории кончился, пока мышь была над картой
      if (S.after) { S.after = false; refresh(); }
    });
    const hover = (n) => {
      clearTimeout(hideTimer);
      if (n) { if (S.hover !== n.kp) { S.hover = n.kp; S.picked = -1; request(); } return; }
      if (S.hover < 0) return;
      // даём дойти мышью до карточки и галочки
      hideTimer = setTimeout(() => { if (S === me) { S.hover = -1; request(); } }, 260);
    };
    const over = (e) => tip.contains(e.target) || check.contains(e.target);
    const overlay = (e) => e.target.closest('.kpr-mm-tip, .kpr-mm-check, .kpr-mm-tools, .kpr-mm-best, .kpr-mm-status, .kpr-mm-toasts, .kpr-mm-note button');
    stage.addEventListener('pointerdown', (e) => {
      // ctrl+щелчок на Mac открывает меню, отпускание не приходит: перетаскивание не начинаем
      if (overlay(e) || (e.pointerType === 'mouse' && (e.button !== 0 || e.ctrlKey))) return;
      const p = local(e);
      pointers.set(e.pointerId, p);
      S.fly = S.glide = null;
      if (pointers.size === 1) { dragged = false; drag = { from: p, last: p, node: pick(p[0], p[1]), trail: [] }; }
      if (!hit.contains(e.target)) { e.preventDefault(); stage.focus({ preventScroll: true }); }
    });
    stage.addEventListener('pointermove', (e) => {
      const p = local(e);
      // кнопка отпущена, а отпускания не было (меню, потерянный фокус): жест кончился
      if (e.pointerType === 'mouse' && !e.buttons && pointers.delete(e.pointerId)) {
        stage.classList.remove('drag');
        drag = null;
        S.dragNode = null;
      }
      const old = pointers.get(e.pointerId);
      if (!old) {
        if (e.pointerType !== 'mouse') return;
        if (over(e)) { clearTimeout(hideTimer); return; }
        if (overlay(e)) return;
        hover(pick(p[0], p[1]));
        return;
      }
      pointers.set(e.pointerId, p);
      if (pointers.size === 2) {   // щипок
        const other = [...pointers].find((x) => x[0] !== e.pointerId)[1];
        const before = Math.hypot(old[0] - other[0], old[1] - other[1]), after = Math.hypot(p[0] - other[0], p[1] - other[1]);
        if (before > 0) zoomAt((p[0] + other[0]) / 2, (p[1] + other[1]) / 2, after / before);
        S.view.x -= (p[0] - old[0]) / 2 / S.view.z;
        S.view.y -= (p[1] - old[1]) / 2 / S.view.z;
        dragged = true;
      } else if (drag) {
        if (!dragged && Math.hypot(p[0] - drag.from[0], p[1] - drag.from[1]) < (e.pointerType === 'mouse' ? 4 : 9)) return;
        if (!dragged) { dragged = true; stage.setPointerCapture(e.pointerId); stage.classList.add('drag'); S.dragNode = drag.node; S.hover = -1; }
        if (S.dragNode) {
          [S.dragNode.x, S.dragNode.y] = toWorld(p[0], p[1]);
          if (!reduce.matches) S.moving = true;
        } else {
          S.view.x -= (p[0] - drag.last[0]) / S.view.z;
          S.view.y -= (p[1] - drag.last[1]) / S.view.z;
        }
        S.touched = true;
        drag.last = p;
        drag.trail.push([performance.now(), p[0], p[1]]);
        if (drag.trail.length > 6) drag.trail.shift();
      }
      request();
    });
    const up = (e) => {
      if (!pointers.delete(e.pointerId) || S !== me) return;
      stage.classList.remove('drag');
      if (pointers.size) { const p = [...pointers.values()][0]; drag = { from: p, last: p, node: null, trail: [] }; return; }
      const t = performance.now();
      if (S.dragNode) {
        const n = S.dragNode;
        n.pin = [n.x, n.y];
        [n.tx, n.ty] = n.pin;
        S.dragNode = null;
        S.moving = !reduce.matches;
      } else if (dragged && drag && !reduce.matches && e.type === 'pointerup') {
        const a = drag.trail.find((x) => t - x[0] < 90), b = drag.trail[drag.trail.length - 1];
        if (a && b && b[0] - a[0] > 8) S.glide = { t, vx: (b[1] - a[1]) / (b[0] - a[0]), vy: (b[2] - a[2]) / (b[0] - a[0]) };
      } else if (!dragged && e.type === 'pointerup' && e.pointerType !== 'mouse') {
        // касание: первое показывает карточку, открывают уже из неё
        const n = drag && drag.node;
        if (n && S.pathFrom !== null) choose(n);
        S.picked = n && S.pathFrom === null && !S.route ? n.kp : -1;
        S.hover = -1;
        S.mark = null;
      }
      drag = null;
      writeHash();
      request();
    };
    stage.addEventListener('pointerup', up);
    stage.addEventListener('pointercancel', up);
    stage.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !pointers.size) hover(null); });
    // ушли и с самой карточки мимо карты — она больше не нужна
    tip.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && !stage.contains(e.relatedTarget)) { S.picked = -1; hover(null); request(); } });
    stage.addEventListener('click', (e) => { if (dragged && !overlay(e)) { e.preventDefault(); e.stopPropagation(); } }, true);
    hit.addEventListener('click', (e) => {
      // палец: щелчок по узлу только показывает карточку
      if (e.pointerType && e.pointerType !== 'mouse') { e.preventDefault(); return; }
      // выбираем концы пути: щелчок не открывает фильм
      const n = S.byKp.get(S.hover >= 0 ? S.hover : S.picked);
      if (S.pathFrom !== null && n) { e.preventDefault(); choose(n); return; }
      leave();
    });
    hit.addEventListener('auxclick', leave);
    stage.addEventListener('wheel', (e) => {
      // карточка прокручивается сама, но щипок над ней не должен увеличивать всю страницу
      if (e.target.closest('.kpr-mm-tip')) { if (e.ctrlKey) e.preventDefault(); return; }
      e.preventDefault();
      // только масштаб, к точке под курсором (shared/wheel.js); боковая составляющая гасится вместе с жестом «назад»
      const k = wheel(e, S.h), p = local(e);
      if (k === 1) return;
      S.fly = S.glide = null;
      zoomAt(p[0], p[1], k);
      clearTimeout(S.wheelTimer);
      S.wheelTimer = setTimeout(() => { if (S === me) writeHash(); }, 200);
      request();
    }, { passive: false });

    S.sizer = new ResizeObserver(() => { if (S === me) size(); });
    S.sizer.observe(stage);
    S.themer = new MutationObserver(() => { if (S === me) theme(); });
    S.themer.observe(D.documentElement, { attributes: true, attributeFilter: ['data-bs-theme', 'class'] });
    S.onResize = () => { if (S === me) size(); };
    S.onVisible = () => {
      if (D.hidden) { if (S.frame) cancelAnimationFrame(S.frame); S.frame = 0; S.fly = S.glide = null; keep(); return; }
      // пока вкладки не было, фильм могли посмотреть: перекрашиваем на месте, ничего не переставляя
      if (S.data && S.data.matched) { repaint(); paintStatus(); S.looked = 0; }
      request();
    };
    S.onHide = () => { if (S === me) keep(); };
    window.addEventListener('pagehide', S.onHide);
    window.addEventListener('resize', S.onResize);
    D.addEventListener('visibilitychange', S.onVisible);
    S.unlisten = rikiMyFilms.listen(changed);
    // отсечку меняют и здесь, и в разделе
    S.onCut = (state) => {
      if (S !== me) return;
      me.quick = [];
      me.denyKey = '';
      if (me.engine) me.engine.then((b) => b.ask('cut', state)).catch(() => {});
      paintPanel();
      refresh();
    };
    cut.on(S.onCut);
  }
  function keys(e) {
    if (!S || e.metaKey || e.ctrlKey || e.altKey) return;
    if (rikiViews().keys(e)) return;
    if (e.key === 'Escape') {
      if (S.pathFrom !== null) { S.pathFrom = null; S.ui.toasts.textContent = ''; S.ui.pathB.classList.remove('active'); }
      else if (S.picked >= 0 || S.hover >= 0) { S.picked = S.hover = -1; request(); } else if (S.opt.panel) panel('');
      e.preventDefault();
      return;
    }
    if (!e.target.closest('.kpr-mm-stage') || e.target.closest('button, a.btn')) return;
    const step = 90 / S.view.z, pan = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key];
    if (pan) flyTo(S.view.x + pan[0] * step, S.view.y + pan[1] * step, S.view.z);
    else if (e.key === '+' || e.key === '=') flyTo(S.view.x, S.view.y, S.view.z * 1.6);
    else if (e.key === '-' || e.key === '_') flyTo(S.view.x, S.view.y, S.view.z / 1.6);
    else if (e.key === '0') { S.touched = false; fit(true); }
    else if (e.code === 'KeyV') toggle(S.byKp.get(S.hover >= 0 ? S.hover : S.picked));
    else if (e.key === 'Enter' && S.picked >= 0) S.ui.hit.click();
    else return;
    e.preventDefault();
  }

  // ---------- открыть и закрыть ----------
  function draw() {
    R.sheets.light(true);
    if (!S) { start(); return; }
    if (location.hash === S.shownHash) return;
    S.shownHash = location.hash;
    const o = readHash();
    S.opt = o;
    if (o.view) { [S.view.x, S.view.y, S.view.z] = o.view; S.touched = true; }
    paintPanel();
    refresh();
  }
  function closed() {
    R.sheets.light(false);
    if (!S) return;
    const me = S;
    rikiViews().unmount();
    S = null;
    me.dead = true;
    if (me.frame) cancelAnimationFrame(me.frame);
    clearTimeout(me.again); clearTimeout(me.toastTimer); clearTimeout(me.wheelTimer);
    me.sizer.disconnect();
    me.themer.disconnect();
    window.removeEventListener('pagehide', me.onHide);
    window.removeEventListener('resize', me.onResize);
    D.removeEventListener('visibilitychange', me.onVisible);
    me.unlisten();
    cut.off(me.onCut);
    clearTimeout(me.lookTimer);
    rikiMyFilms.stopBulk();
    rikiMyFilms.stopCollect();
    if (me.engine) me.engine.then((b) => b.close(), () => {});
    for (const p of me.posters.values()) { if (p.color) p.color.width = p.color.height = 0; if (p.grey) p.grey.width = p.grey.height = 0; }
    me.ui.canvas.width = me.ui.canvas.height = 0;
    host.textContent = '';
  }

  R.sheets.add({
    hash: MY_HASH, title: TITLE, enabled: () => R.val('filmbase'),
    match: (h) => h === MY_HASH || h.startsWith(MY_HASH + '/'),
    node, draw, closed, keys, heading: () => S && S.ui.stage,
  });
  window.addEventListener('pagehide', leave);
})();

(function () {
  'use strict';

  const NAME = 'База фильмов', PAGE = 24;
  const BETA = 'Экспериментальный раздел: пользоваться уже можно, но что-то ещё доделывается. Если страница сбилась, обновите её.';
  // источники базы в подписи внизу: [до ссылки, ссылка, её адрес, после]
  const SOURCES = [['База собрана из ', 'Wikidata', 'https://www.wikidata.org/', ' (открытые данные, CC0)']];
  const KINDS = [['', 'Фильмы'], ['series', 'Сериалы'], ['all', 'Всё']];
  let on = R.val('filmbase');
  let host = null, box = null, body = null, foot = null, input = null, hints = null, sieve = null, home = null, kinds = null;
  let open = false, drawn = 0, asked = 0, base = null, held = '', shows = 0, wall = null, lazy = null, openMulti = '';

  const num = (n) => Number(n).toLocaleString('ru-RU');

  // ---------- хеш ----------
  // pick: [вид признака или фильтр, значение]; что из этого что, знает расчёт
  const hashState = () => {
    const h = location.hash;
    if (!h.startsWith(BASE_HASH + '/')) return null;
    const all = [...new URLSearchParams(h.slice(BASE_HASH.length + 1))];
    const one = (k) => (all.find((x) => x[0] === k) || [0, ''])[1];
    if (all.every((x) => x[0] === 'kind')) return null;
    return { pick: all.filter((x) => !['sort', 'seed', 'all', 'map', 'at', 'film', 'span', 'kind'].includes(x[0])), sort: one('sort'), seed: +one('seed') || 0,
      map: all.some((x) => x[0] === 'map'), at: one('at'), film: +one('film') || 0, span: one('span') };
  };
  const hashOf = (s) => {
    const p = [...s.pick];
    if (s.sort) p.push(['sort', s.sort]);
    if (s.seed) p.push(['seed', s.seed]);
    if (s.map) p.unshift(['map', '']);
    if (s.span) p.push(['span', s.span]);
    if (s.at) p.push(['at', s.at]);
    if (s.film) p.push(['film', s.film]);
    return keepKind(baseHash(p.length ? p : [['all', '1']]));
  };
  const toMap = (pick = [], more) => hashOf({ map: true, pick, ...more });
  const to = (...pick) => hashOf({ pick });
  // то же состояние, где у ключа другие значения
  // место съёмок живёт внутри страны: сменили страну — оно сбрасывается
  const others = (pick, key) => pick.filter((x) => x[0] !== key && !(key === 'land' && x[0] === 'spot'));
  const having = (s, key, values) => hashOf({ ...s, pick: [...others(s.pick, key), ...values.map((v) => [key, v])] });
  const values = (s, key) => s.pick.filter((x) => x[0] === key).map((x) => x[1]);

  // место на странице и сколько карточек открыто — в записи истории: «Назад» и перезагрузка возвращают то же
  const place = () => { const s = history.state; return (s && s.kprb) || {}; };
  const save = (more) => {
    if (!open || !location.hash.startsWith(BASE_HASH)) return;
    history.replaceState(Object.assign({}, history.state, { kprb: Object.assign({}, place(), { y: window.scrollY }, more) }), '');
  };
  const go = (hash, replace) => {
    // replace — фильтры и сортировка: остаёмся там, где стоим, а открытые «Показать ещё» не переносятся на новый список
    save(replace ? { n: 0 } : undefined);
    R.sheets.open(keepKind(hash), replace);
  };
  // ссылка внутри раздела: щелчок без перезагрузки, ⌘ и средняя кнопка — как у любой ссылки
  function follow(a, hash) {
    a.addEventListener('click', (e) => {
      if (!e.isTrusted || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      go(hash);
    });
  }
  function link(cls, text, hash) {
    const a = el('a', cls, text);
    a.href = keepKind(hash);
    follow(a, hash);
    return a;
  }
  const button = (cls, text, run) => {
    const b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', (e) => { if (e.isTrusted) run(e); });
    return b;
  };

  // ---------- фильмы, сериалы или всё ----------
  // тот же экран с другим видом
  function ofKind(kind) {
    const q = baseParams();
    q.delete('kind');
    if (kind) q.set('kind', kind);
    return baseHash(q);
  }
  function kindSwitch() {
    const row = el('div', 'nav nav-pills kp-segment kpr-base-kinds');
    row.setAttribute('role', 'group');
    row.setAttribute('aria-label', 'Что показывать');
    row.hidden = true;
    for (const [kind, title] of KINDS) {
      const a = el('a', 'nav-link', title);
      a.dataset.kind = kind;
      a.addEventListener('click', (e) => {
        if (!e.isTrusted || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault();
        save();
        R.sheets.open(ofKind(kind));
      });
      row.append(a);
    }
    return row;
  }
  // переключатель и ссылка заголовка — по нынешнему адресу. Пока в базе нет сериалов, переключать нечего; карта — только фильмы
  function mark() {
    home.href = keepKind(BASE_HASH);
    kinds.hidden = (!shows && !baseKind()) || baseParams().has('map');
    for (const a of kinds.children) {
      const yes = a.dataset.kind === baseKind();
      a.href = ofKind(a.dataset.kind);
      a.classList.toggle('active', yes);
      if (yes) a.setAttribute('aria-current', 'true'); else a.removeAttribute('aria-current');
    }
  }

  // ---------- база ----------
  const ORDER = 4;
  // карта — всегда про фильмы
  const wanted = () => (baseParams().has('map') ? 'film' : baseKind() || 'film');
  // один разобранный экземпляр на всё время, пока раздел открыт и вид тот же
  const hold = (kind = wanted()) => {
    if (base && held !== kind) drop();
    if (!base) {
      held = kind;
      base = engine(true, kind).then((b) => { shows = b.shows; if (open) mark(); return b; }, (e) => { if (held === kind) base = null; throw e; });
    }
    return base;
  };
  const drop = () => { const b = base; base = null; if (b) b.then((x) => x.close(), () => {}); };
  async function ask(op, arg) { return (await hold()).ask(op, arg); }
  async function loadWall() {
    const kind = wanted();   // вид берётся один раз: пока ждём кэш, его могли сменить
    let key = await markKey();
    const name = kind === 'film' ? 'wall' : 'wall:' + kind;
    if (wall && wall.kind === kind && fresh(wall, key)) return wall;   // ORDER — порядок плиток: стена из кэша с прежним пересчитывается
    const cached = await db.result(name);
    // без дополнений стену считаем заново: раз открыли раздел, их пора скачать
    if (fresh(cached, key) && cached.order === ORDER && (await extras.stamp()) && Array.isArray(cached.sections)) { shows = cached.shows; mark(); return (wall = cached); }
    const b = await hold(kind);
    key = await markKey();
    wall = Object.assign(await b.ask('wall'), { cut: key, order: ORDER, kind, shows: b.shows });
    await db.put(name, b.made, wall);
    return wall;
  }

  // ---------- общее ----------
  function node() {
    style();
    host = el('div', 'kp-main');
    box = el('div', 'kp-page kp-page--wide kpr-base');
    const head = el('div', 'kp-page-head'), group = el('div', 'kp-title-group'), h1 = el('h1');
    h1.tabIndex = -1;
    home = link('kpr-base-home', NAME, BASE_HASH);
    h1.append(home);
    const beta = el('span', 'kpr-base-beta', 'Бета');
    beta.title = BETA;
    group.append(h1, beta);
    group.classList.add('kpr-base-name');
    sieve = cutPanel();
    kinds = kindSwitch();
    head.append(group, kinds, sieve.node, searchBox());
    body = el('div', 'kpr-base-body');
    foot = el('p', 'kpr-base-foot');
    box.append(head, body, foot);
    host.append(box);
    return host;
  }
  function note(title, text, extra) {
    const n = el('div', 'kpr-base-note');
    n.setAttribute('role', 'status');
    n.append(el('h2', 'kp-section-title', title));
    if (text) n.append(el('p', '', text));
    if (extra) n.append(extra);
    return n;
  }
  function source(made, total) {
    const date = String(made).slice(0, 10).split('-').reverse().join('.');
    foot.textContent = '';
    for (const [before, text, url, after] of SOURCES) {
      const a = el('a', '', text);
      a.href = url;
      a.target = '_blank';
      a.rel = 'noopener noreferrer';
      foot.append(before, a, after);
    }
    const what = { film: 'Фильмов', series: 'Сериалов', all: 'Фильмов и сериалов' }[wanted()];   // на карте только фильмы
    foot.append(`, обновлена ${date}. ${what}: ${num(total)}. Подробные темы и «ощущения»: Википедия (CC BY-SA 4.0), OMDb.org (CC BY 2.0 DE), Tag Genome (CC BY-NC 3.0). Места съёмок: Wikidata (CC0). Переходы читателей: Wikipedia Clickstream (CC0). Постеры: Кинопоиск. Не все фильмы есть на Kinopub. `);
    foot.append(link('kpr-base-about', 'О базе', ideas.to('about')));
    if (extras.rated) foot.append(el('br'), IMDB_CREDIT);
  }

  // ---------- стена ----------
  // постеры плиток грузятся только у тех, что на экране или рядом
  function watch() {
    if (lazy) lazy.disconnect();
    lazy = new IntersectionObserver((list) => {
      for (const x of list) {
        if (!x.isIntersecting) continue;
        lazy.unobserve(x.target);
        for (const img of x.target.querySelectorAll('img[data-kp]')) { img.src = posterSrc(+img.dataset.kp); img.removeAttribute('data-kp'); }
      }
    }, { rootMargin: '200px 0px' });
  }
  function tile(x) {
    const a = link('kpr-tile' + (x.big ? ' kpr-tile--big' : ''), undefined, to([x.kind, x.t])), pics = el('span', 'kpr-tile-pics'), text = el('span', 'kpr-tile-text');
    for (const kp of x.kps) { const img = posterImg(); img.dataset.kp = kp; pics.append(img); }
    const name = el('span', 'kpr-tile-name', x.t);
    name.lang = 'ru';   // перенос по слогам
    text.append(name, el('span', 'kpr-tile-n', num(x.n)));
    a.append(pics, text);
    lazy.observe(a);
    return a;
  }
  // неполный последний ряд прячем: эти темы есть в списке под плитками
  const evenRows = new ResizeObserver((list) => {
    for (const { target: grid } of list) {
      const cols = getComputedStyle(grid).gridTemplateColumns.split(' ').length, tiles = [...grid.children];
      const cells = tiles.reduce((n, t) => n + (t.classList.contains('kpr-tile--big') ? 4 : 1), 0), extra = cells > cols * 2 ? cells % cols : 0;
      tiles.forEach((t, i) => { t.hidden = i >= tiles.length - extra; });
    }
  });
  function wallView(w) {
    evenRows.disconnect();
    watch();
    const nav = el('nav', 'kpr-base-nav'), main = el('div', 'kpr-base-groups');
    nav.setAttribute('aria-label', 'Разделы');
    nav.append(link('kpr-base-jump kpr-base-all', kindWords().all, to()));
    for (const x of w.sections) {
      const s = el('section', 'kpr-base-group'), h = el('h2', 'kp-section-title', x.name), grid = el('div', 'kpr-tiles');
      h.tabIndex = -1;
      grid.append(...x.tiles.map(tile));
      s.append(h, grid);
      if (x.all) {
        evenRows.observe(grid);
        const more = el('div'), list = el('div', 'kpr-base-series');
        const toggle = button('btn btn-secondary', `${x.allLabel} (${num(x.all.length)})`, () => {
          for (const [kind, v, n] of x.all) list.append(link('kpr-pill', `${v} · ${n}`, to([kind, v])));
          toggle.remove();
        });
        more.append(toggle, list);
        s.append(more);
      }
      nav.append(button('kpr-base-jump', x.name, () => { h.scrollIntoView({ block: 'start', behavior: 'instant' }); h.focus({ preventScroll: true }); }));
      main.append(s);
    }
    if (w.sections.length) {
      main.prepend(el('h2', 'kpr-base-title', 'Темы всей базы'), el('p', 'kpr-base-own', 'Общий список, на ваши просмотры не смотрит'));
    }
    main.prepend(el('p', 'kpr-base-own', BETA), ideas.tiles());
    const layout = el('div', 'kpr-base-wall');
    layout.append(nav, main);
    if (w.sections.length || !cutKey()) body.replaceChildren(layout);
    else body.replaceChildren(cutNote('«Скрыть лишнее» убрало все темы.'));
  }

  // ---------- карточки ----------
  // карточки одного экрана (site-cards.js): сайт спрашиваем только о видимых, с уходом с экрана всё отменяется
  let deck = null;
  const cards = () => deck || (deck = rikiSiteCards.deck({ visible: true, menu: true }));
  const dropCards = () => { if (deck) deck.stop(); deck = null; };
  // коробка: карточка и под ней .kpr-card-under для плашек и пояснений экрана. own — своё у этой карточки (site-cards.js)
  function filmCard(f, own = {}) {
    const box = cards().add(f, { ...own, ready(a) {
      // перед уходом на фильм: «Назад» вернёт на это же место
      for (const type of ['click', 'auxclick']) a.addEventListener(type, () => save());
      if (own.ready) own.ready(a);
    } });
    box.classList.add('kpr-base-card');
    box.append(el('div', 'kpr-card-under'));
    return box;
  }
  // пункты меню «⋯» уводят с экрана мимо наших ссылок
  D.addEventListener('kpr-base:leave', () => save());
  function select(label, value, options, pick) {
    const s = el('select', 'form-select kpr-base-select');
    s.setAttribute('aria-label', label);
    for (const [v, text, n] of options) {
      const o = el('option', '', n === undefined ? text : `${text} (${num(n)})`);
      o.value = v;
      o.disabled = n === 0 && v !== value;
      s.append(o);
    }
    s.value = value;
    s.dataset.key = label;
    s.addEventListener('change', () => pick(s.value));
    return s;
  }
  // строка фильтров строится по описанию из расчёта
  function filters(s, r, set = (key, list) => go(having(s, key, list), true)) {
    const row = el('div', 'kpr-base-filters');
    for (const f of r.filters) {
      const picked = values(s, f.id);
      let choice = f.options;
      if (f.id === 'spot') {   // места — только выбранной страны
        const land = values(s, 'land')[0];
        if (!land && !picked.length) continue;
        if (land) choice = choice.filter((o) => o[0].startsWith(land + '|'));
      }
      if (!picked.length && !choice.some((o) => o[2] !== 0)) continue;
      if (f.multi) {
        const box_ = el('details', 'kpr-base-multi'), list = el('div', 'kpr-base-drop');
        box_.open = openMulti === f.id;
        box_.addEventListener('toggle', () => { if (box_.open) openMulti = f.id; else if (openMulti === f.id) openMulti = ''; });
        for (const [v, label, n] of f.options) {
          const yes = picked.includes(v);
          const b = button('kpr-pill' + (yes ? ' active' : ''), `${label} · ${num(n)}`, () => set(f.id, yes ? picked.filter((x) => x !== v) : [...picked, v]));
          b.setAttribute('aria-pressed', yes);
          b.disabled = !n && !yes;
          b.dataset.key = f.id + ':' + v;
          list.append(b);
        }
        const sum = el('summary', 'form-select kpr-base-select', picked.length ? `${f.title}: ${picked.length}` : f.title);
        sum.dataset.key = f.id;
        box_.append(sum, list);
        row.append(box_);
        continue;
      }
      const value = picked[0] || '', own = f.custom === 'years' && value.includes('-');
      const options = [['', f.any], ...choice];
      if (f.custom === 'years') options.push(['own', 'Свои…']);
      row.append(select(f.title, own ? 'own' : value, options, (v) => set(f.id, v === 'own' ? ['1990-'] : v ? [v] : [])));
      if (!own) continue;
      const [from, till] = value.split('-');
      const field = (label, x) => {
        const i = el('input', 'form-control kpr-base-year');
        i.type = 'number'; i.min = 1900; i.max = 2100; i.placeholder = label; i.value = x; i.dataset.key = label;
        i.setAttribute('aria-label', 'Год ' + label);
        return i;
      };
      const a = field('от', from), b = field('до', till);
      const good = (x) => (/^\d{4}$/.test(x) ? x : '');
      const apply = () => {
        let [x, y] = [good(a.value), good(b.value)];
        if (x && y && x > y) [x, y] = [y, x];
        set(f.id, x || y ? [x + '-' + y] : []);
      };
      a.addEventListener('change', apply);
      b.addEventListener('change', apply);
      row.append(a, b);
    }
    if (!r.sorts) return row;
    const sorts = el('div', 'kpr-base-sorts');
    sorts.setAttribute('role', 'group');
    sorts.setAttribute('aria-label', 'Сортировка');
    for (const [id, title, seeded] of r.sorts) {
      // повторный щелчок по «Вперемешку» мешает заново
      const b = button('kpr-pill' + (r.sort === id ? ' active' : ''), title, () => go(hashOf({ ...s, sort: id, seed: seeded ? 1 + Math.floor(Math.random() * 1e6) : 0 }), true));
      b.setAttribute('aria-pressed', r.sort === id);
      b.dataset.key = 'sort:' + id;
      sorts.append(b);
    }
    row.append(sorts);
    return row;
  }
  const filtered = (s, r) => r.filters.some((f) => values(s, f.id).length);
  // то же состояние без фильтров: остаётся только то, что выбрано как список
  const unfiltered = (s, r) => hashOf({ ...s, pick: s.pick.filter((x) => !r.filters.some((f) => f.id === x[0])) });
  function chosen(s, r, set = (key, list) => go(having(s, key, list), true), reset = () => go(unfiltered(s, r), true)) {
    const row = el('div', 'kpr-base-chosen');
    for (const f of r.filters) {
      const picked = values(s, f.id);
      for (const v of picked) {
        const known = f.options.find((o) => o[0] === v);
        const text = known ? known[1] : v.replace(/^-/, 'по ').replace(/-$/, ' и позже').replace('-', '–');
        const b = button('kpr-pill active', text + ' ×', () => set(f.id, picked.filter((x) => x !== v)));
        b.setAttribute('aria-label', 'Убрать: ' + text);
        row.append(b);
      }
    }
    if (filtered(s, r)) row.append(button('btn btn-secondary btn-sm', 'Сбросить', reset));
    const found = el('span', 'kpr-base-found', 'Подходит: ' + num(r.found));
    found.setAttribute('role', 'status');
    row.append(found);
    return row;
  }
  function listHead(s, r) {
    const head = el('div', 'kpr-base-listhead');
    head.append(link('kpr-base-back', '← Все темы', BASE_HASH));
    if (baseKind() !== 'series') head.append(' · ', link('kpr-base-back', 'Показать на карте', toMap(s.pick)));
    const title = el('h2', 'kpr-base-title');
    const without = (kind, v) => hashOf({ ...s, pick: s.pick.filter((x) => x[0] !== kind || x[1] !== v) });
    for (const [kind, v] of r.subjects) {
      const part = el('span', 'kpr-base-subject', v);
      if (r.subjects.length > 1) {
        const x = link('kpr-base-x', '×', without(kind, v));
        x.setAttribute('aria-label', 'Убрать: ' + v);
        part.append(x);
      }
      title.append(part);
    }
    if (!r.subjects.length) title.textContent = kindWords().all;
    head.append(title);
    const with_ = (kind, v) => hashOf({ ...s, pick: [...s.pick, [kind, v]] });
    if (r.near.length || r.add.length) {
      const near = el('div', 'kpr-base-near');
      near.append(el('span', 'kpr-base-label', 'Рядом'));
      for (const [kind, v, n] of r.near) {
        const pair = el('span', 'kpr-base-pair'), add = link('kpr-base-plus', '+', with_(kind, v));
        add.setAttribute('aria-label', 'Добавить: ' + v);
        add.title = 'Обе темы сразу';
        const name = link('kpr-base-neigh', `${v} · ${num(n)}`, to([kind, v]));
        name.title = 'Общих фильмов: ' + num(n);
        pair.append(name, add);
        near.append(pair);
      }
      if (r.add.length) {
        near.append(select('Добавить тему', '', [['', 'Добавить тему…'], ...r.add.map(([, v, n], i) => [String(i), v, n])],
          (i) => { const x = r.add[+i]; if (i !== '' && x) go(with_(x[0], x[1])); }));
      }
      head.append(near);
    }
    return head;
  }
  function listView(s, r, dropped) {
    const grid = el('div', 'kp-grid kpr-base-grid'), tail = el('div', 'kpr-base-tail');
    // отобрали по месту съёмок — под карточкой видно, где именно снимали
    const card = (f) => {
      const box = filmCard(f);
      if (f.spots && values(s, 'land').length) box.lastChild.append(el('p', 'kpr-base-spots', 'Снимали: ' + f.spots.join(', ')));
      return box;
    };
    grid.append(...r.items.map(card));
    // подпись под списком «Ещё»
    const more = button('btn btn-secondary', 'Показать ещё', async () => {
      more.disabled = true;
      const limit = grid.childElementCount + PAGE, turn = drawn;
      const next = await ask('list', { ...s, limit }).catch(() => null);
      if (turn !== drawn || !open) return;
      more.disabled = false;
      if (!next) return;
      const items = next.items.slice(grid.childElementCount).map(card);
      grid.append(...items);
      save({ n: grid.childElementCount });
      if (grid.childElementCount >= next.found) more.remove();
    });
    if (r.found > r.items.length) tail.append(more);
    const narrowed = filtered(s, r);
    const empty = !r.found && (r.hidden ? cutNote(`«Скрыть лишнее» убрало все подходящие ${kindWords().title.toLowerCase()}: ` + num(r.hidden) + '.') : note('Ничего не нашлось', narrowed ? `Под выбранные фильтры не подходит ни один ${kindWords().one}.` : `В этом списке пока нет ${kindWords().many}.`,
      narrowed ? button('btn btn-primary', 'Сбросить', () => go(unfiltered(s, r), true)) : link('btn btn-primary', 'К темам', BASE_HASH)));
    // перерисовка не должна ронять фокус с того, чем только что пользовались
    const focus = body.contains(D.activeElement) ? D.activeElement.dataset.key : '';
    const lost = dropped.length ? [el('p', 'kpr-base-dropped', 'Не получилось применить и убрано из отбора: ' + dropped.map((x) => x[1].slice(x[1].indexOf('|') + 1)).join(', ') + '.')] : [];
    body.replaceChildren(listHead(s, r), ...lost, filters(s, r), chosen(s, r), empty || grid, tail);
    if (focus) { const again = [...body.querySelectorAll('[data-key]')].find((x) => x.dataset.key === focus); if (again) again.focus({ preventScroll: true }); }
  }

  // те же фильтры для других экранов («Как этот, но…»). pick — пары из адреса, put(новые пары) — перейти с ними
  function filterBar(pick, r, put) {
    const s = { pick }, ids = r.filters.map((f) => f.id);
    const set = (key, list) => put([...others(pick, key), ...list.map((v) => [key, v])]);
    const reset = () => put(pick.filter((x) => !ids.includes(x[0])));
    const picked = chosen(s, r, set, reset);
    picked.querySelector('.kpr-base-found').remove();   // своё число у экрана уже есть
    return { nodes: [filters(s, r, set), picked], count: ids.reduce((n, id) => n + values(s, id).length, 0), reset };
  }

  // ---------- карта ----------
  let chart = null, flown = 0, shownState = null, mapPanel = false;
  // шкала лет на карте тоже в адресе: «Назад» с фильма её возвращает
  function spanned(span) {
    if (shownState) shownState.span = span;
    const s = hashState();
    if (!open || !chart || !s || !s.map) return;
    history.replaceState(history.state, '', location.pathname + location.search + hashOf({ ...s, span }));
  }
  // место на карте живёт в адресе: «Назад» с фильма возвращает на него
  function seen(at) {
    // фильтры над картой строят новый адрес из этого же объекта: место в нём должно быть нынешним
    if (shownState) Object.assign(shownState, { at, film: 0 });
    const s = hashState();
    if (!open || !chart || !s || !s.map) return;
    chart.wrote(at);
    history.replaceState(history.state, '', location.pathname + location.search + hashOf({ ...s, at, film: 0 }));
  }
  function dropMap() {
    if (!chart) return;
    chart.destroy();
    chart = null;
    shownState = null;
    flown = 0;
    box.classList.remove('kpr-base--map');
  }
  async function mapView(s, turn) {
    if (!chart) {
      chart = rikiFilmMap({ films: (kps) => ask('mapFilms', kps), peek: (kps) => ask('peek', kps), href: searchHref, onView: seen, onSpan: spanned, onLeave: (at) => { seen(at); save(); } });
      box.classList.add('kpr-base--map');
    }
    if (!chart.el.isConnected) body.replaceChildren(chart.el);
    const mine = chart;
    shownState = s;
    // просмотренные из «Моей карты» обведены и здесь
    ask('graph', { seen: true, entries: rikiMyFilms.all().entries, absent: absent() }).then((ids) => { if (mine === chart) mine.setSeen(ids); },
      (e) => console.info('[Kinopub: карта] просмотренные:', e && e.message));
    const r = await ask('list', { pick: s.pick, limit: 1, all: !!s.pick.length });
    if (turn !== drawn || !open || mine !== chart) return;
    if (!r) { go(toMap(), true); return; }   // в адресе незнакомое
    const row = el('div', 'kpr-base-chosen');
    row.append(link('kpr-pill', '← Все темы', BASE_HASH));
    for (const [kind, v] of r.subjects) {
      const x = button('kpr-pill active', v + ' ×', () => go(hashOf({ ...s, pick: s.pick.filter((p) => p[0] !== kind || p[1] !== v) }), true));
      x.setAttribute('aria-label', 'Убрать: ' + v);
      row.append(x);
    }
    const bar = chosen(s, r);
    if (!s.pick.length) bar.querySelector('.kpr-base-found').remove();
    // фильтры — за одной кнопкой с числом включённых; годы здесь выбирает шкала внизу
    const panel = filters(s, { ...r, filters: r.filters.filter((f) => f.id !== 'years') });
    const count = r.filters.reduce((n, f) => n + values(s, f.id).length, 0);
    const toggle = button('kpr-map-filters' + (count ? ' active' : ''), count ? `Фильтры · ${count}` : 'Фильтры', () => {
      mapPanel = !mapPanel;
      panel.hidden = !mapPanel;
      toggle.setAttribute('aria-expanded', mapPanel);
    });
    toggle.setAttribute('aria-expanded', mapPanel);
    toggle.dataset.key = 'map-filters';
    panel.classList.add('kpr-map-panel');
    panel.hidden = !mapPanel;
    row.firstChild.after(toggle);
    row.append(...bar.childNodes);
    chart.top.replaceChildren(row, panel);
    window.scrollTo({ top: 0, behavior: 'instant' });
    await mine.show({ at: s.at, span: s.span, kps: s.pick.length ? r.kps : null, key: JSON.stringify(s.pick), cut: cutKey() });
    if (turn !== drawn || !open || mine !== chart) return;
    if (s.film && s.film !== flown) { flown = s.film; await mine.flyFilm(s.film); }
    source(r.made, r.total);
  }

  // ---------- отсечка ----------
  const cutNote = (text) => note('Всё скрыто', text, button('btn btn-primary', 'Показать скрытое', () => cut.set({ on: false })));
  cut.on((state) => {
    wall = null;
    if (base) base.then((b) => b.ask('cut', state)).catch(() => {});
    if (!open) return;
    sieve.sync();
    hints.textContent = '';
    hideHints();
    save({ n: 0 });
    draw();
  });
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
          const b = button('kpr-pill active', c + ' ×', () => change({ [id]: cut.get()[id].filter((x) => x !== c) }));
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

  // ---------- «идеи» ----------
  const hashTool = () => {
    const h = location.hash;
    if (!h.startsWith(BASE_HASH + '/')) return null;
    const q = new URLSearchParams(h.slice(BASE_HASH.length + 1));
    return ideas.title(q) ? q : null;
  };
  const ideas = rikiIdeasUI({
    link, follow, button, go, ask, note, num, filterBar, filmCard: (f, own) => filmCard(f, own),
    redraw: () => { wall = null; if (sieve) sieve.sync(); draw(); },
    unrate: () => { if (cut.get().rate) cut.set({ rate: '' }); },
    made: () => (wall && wall.made) || '',
    shown: () => +place().n || 0, keep: (n) => save({ n }),
  });

  // ---------- ошибки ----------
  // не скачалось (сеть, сервер, кэш) — одно; сломалось внутри (битый адрес, расчёт) — другое, и интернет тут ни при чём
  const loadError = (e) => /^(films|details|map|map-labels|plus|feel)\.(json|bin): |^filmdb: (недавно|кэш не|в прошлый|на сервере)/.test((e && e.message) || '');
  const again = () => button('btn btn-primary', 'Повторить', () => { body.textContent = ''; Promise.all([db.retry(), extras.retry()]).then(draw); });
  const broken = () => note('Что-то пошло не так', 'Это не связь: сломалось при открытии этой страницы раздела.',
    location.hash === keepKind(BASE_HASH) ? again() : button('btn btn-primary', 'К началу раздела', () => go(BASE_HASH, true)));

  // ---------- рисование ----------
  // в этом виде такого нет или фильтр не загрузился: убираем только непригодное и говорим об этом.
  // Адрес не трогаем: в другом виде выбор вернётся
  async function usable(s, limit) {
    const pick = [], dropped = [];
    for (const x of s.pick) (await ask('list', { pick: [x], limit: 1 }) ? pick : dropped).push(x);
    for (const sort of [s.sort, '']) {   // сортировка могла держаться на убранном
      const list = { ...s, pick, sort }, r = await ask('list', { ...list, limit });
      if (r) return { list, r, dropped };
    }
    return { list: s, r: null, dropped: [] };
  }
  async function draw() {
    open = true;
    R.sheets.light(BASE_HASH);
    hideHints();
    mark();
    const turn = ++drawn, at = place();
    const tool = hashTool();
    if (tool && ideas.complete(tool)) { history.replaceState(history.state, '', location.pathname + location.search + ideas.complete(tool)); return draw(); }
    const s = tool ? null : hashState();
    dropCards();
    if (s && s.map) {
      body.removeAttribute('aria-busy');
      try { await mapView(s, turn); } catch (e) {
        if (turn !== drawn || !open) return;
        console.info('[Kinopub: карта]', e.message || e);
        dropMap();
        body.replaceChildren(loadError(e) ? note('Карта не открылась', 'Нет связи с сервером базы или карта ещё не опубликована.', again()) : broken());
      }
      return;
    }
    dropMap();
    // прежний экран остаётся, пока считается новый: пустоты нет
    const wait = setTimeout(() => {
      if (turn === drawn && !body.childElementCount) body.replaceChildren(note('Загружаю базу фильмов…', 'Около 3,5 МБ, один раз: дальше она лежит в браузере.'));
    }, 150);
    body.setAttribute('aria-busy', 'true');
    try {
      if (tool) {
        const nodes = await ideas.draw(tool, () => turn === drawn && open);
        if (turn !== drawn || !open) return;
        if (nodes) {
          const focus = body.contains(D.activeElement) ? D.activeElement.dataset.key : '';
          body.replaceChildren(...nodes);
          if (focus) { const again = [...body.querySelectorAll('[data-key]')].find((x) => x.dataset.key === focus); if (again) again.focus({ preventScroll: true }); }
          const about = await ask('about');
          if (turn !== drawn || !open) return;
          source(about.made, about.films);
          window.scrollTo({ top: at.y || 0, behavior: 'instant' });
          return;
        }
      }
      const limit = Math.min(Math.max(at.n || 0, PAGE), 480);
      let list = s, dropped = [], r = s && await ask('list', { ...s, limit });
      if (s && !r) ({ list, r, dropped } = await usable(s, limit));
      const w = s && r ? null : await loadWall();
      if (turn !== drawn || !open) return;
      if (r) { listView(list, r, dropped); source(r.made, r.total); }
      else { wallView(w); source(w.made, w.total); }
      // место на странице: при «Назад» и перезагрузке — прежнее, на новой странице раздела — начало
      window.scrollTo({ top: at.y || 0, behavior: 'instant' });
    } catch (e) {
      if (turn !== drawn || !open) return;
      console.info('[Kinopub: база фильмов]', e.message || e);
      // сервер ответил ошибкой — связь есть, дело не в интернете человека
      const down = /ответ \d{3}/.test(e.message || '');
      body.replaceChildren(loadError(e) ? note(down ? 'База пока недоступна' : 'База фильмов не загрузилась',
        down ? 'Сервер базы не отдаёт файлы. Повторите позже.' : 'Нет связи с сервером базы. Проверьте интернет или блокировщик и повторите.', again()) : broken());
      foot.textContent = '';
    } finally {
      clearTimeout(wait);
      if (turn === drawn) body.removeAttribute('aria-busy');
    }
  }
  function closed() {
    open = false;
    drawn++;
    asked++;
    R.sheets.light('');
    sieve.shut();
    if (lazy) lazy.disconnect();
    // всё, что держит фильмы, отпускаем
    dropCards();
    dropMap();
    body.textContent = '';
    input.value = '';
    hideHints();
    wall = null;
    drop();
  }

  // ---------- поиск ----------
  function searchBox() {
    const form = el('form', 'kpr-base-search');
    input = el('input', 'form-control');
    input.type = 'search';
    input.placeholder = 'Фильм, режиссёр, актёр, тема, серия';
    input.autocomplete = 'off';
    input.setAttribute('aria-label', 'Поиск по базе фильмов');
    hints = el('div', 'kpr-base-hints');
    hints.hidden = true;
    // указатель строится заранее, пока набирают первые буквы
    input.addEventListener('focus', () => { ask('search', '').catch(() => {}); if (hints.childElementCount) hints.hidden = false; });
    input.addEventListener('input', suggest);
    form.addEventListener('submit', (e) => { e.preventDefault(); const first = !hints.hidden && hints.querySelector('a'); if (first) first.click(); });
    // отправка по Enter — не нажатие мышью: переходим по первой подсказке сами
    form.addEventListener('focusout', (e) => { if (!form.contains(e.relatedTarget)) hints.hidden = true; });
    form.append(input, hints);
    return form;
  }
  function hideHints() { if (hints) hints.hidden = true; }
  async function suggest() {
    const turn = ++asked, text = input.value;
    const r = await ask('search', text).catch(() => null);
    if (turn !== asked || !open || input.value !== text) return;
    hints.textContent = '';
    hints.hidden = text.trim().length < 2;
    if (!r) { hints.append(el('p', '', 'База не загрузилась')); return; }
    const group = (title, items) => {
      if (!items.length) return;
      const s = el('div', 'kpr-base-hint-group');
      s.append(el('span', 'kpr-base-label', title), ...items);
      hints.append(s);
    };
    group(kindWords().title, r.films.map((f) => {
      const a = el('a', '', `${f.ru || f.orig} · ${f.year}`);
      filmLink(a, f);
      if (f.cut) a.append(el('span', 'kpr-base-cutmark', 'скрыт настройкой'));
      a.addEventListener('click', (e) => {
        // на карте — летим к нему; ⌘ и средняя кнопка открывают фильм как обычно
        if (!chart || f.cut || !e.isTrusted || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) { save(); return; }
        e.preventDefault();
        e.stopPropagation();
        asked++;
        hideHints();
        input.value = '';
        chart.flyFilm(f.kp).then((found) => { if (!found) location.assign(a.href); });
      });
      return a;
    }));
    for (const g of r.groups) group(g.title, g.items.map(([v, n]) => link('', `${v} · ${num(n)}`, chart ? toMap([[g.kind, v]]) : to([g.kind, v]))));
    if (!hints.childElementCount) hints.append(el('p', '', 'Ничего не нашлось'));
  }
  // открытый выпадающий список фильтра («Жанр»): закрыть и вернуть его
  function shutList() {
    const list = body && body.querySelector('.kpr-base-multi[open]');
    if (list) { list.open = false; openMulti = ''; }
    return list;
  }
  D.addEventListener('pointerdown', (e) => {
    const list = open && body && body.querySelector('.kpr-base-multi[open]');
    if (list && e.isTrusted && !list.contains(e.target)) shutList();
    if (open && sieve && e.isTrusted && !sieve.node.contains(e.target)) sieve.shut();
  }, true);
  // стрелки по подсказкам и Escape; Enter по ссылке и Tab браузер делает сам
  function keys(e) {
    if (e.key === 'Escape') {
      if (sieve.shut()) { e.preventDefault(); sieve.button.focus({ preventScroll: true }); return; }
      const list = shutList();
      if (list) { e.preventDefault(); list.querySelector('summary').focus({ preventScroll: true }); return; }
      const toggle = chart && mapPanel && chart.top.contains(e.target) && chart.top.querySelector('.kpr-map-filters');
      if (toggle) { e.preventDefault(); toggle.click(); mapPanel = false; chart.top.querySelector('.kpr-map-panel').hidden = true; toggle.focus(); return; }
    }
    if (chart && chart.keys(e)) return;
    if (ideas.keys(e)) return;
    const form = input.parentElement;
    if (!form.contains(e.target) || hints.hidden) return;
    const links = [...hints.querySelectorAll('a')], at = links.indexOf(e.target);
    if (e.key === 'Escape') { e.preventDefault(); asked++; hints.textContent = ''; hints.hidden = true; input.focus(); }
    else if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && links.length) {
      e.preventDefault();
      const next = e.key === 'ArrowDown' ? at + 1 : at - 1;
      (next < 0 || next >= links.length ? input : links[next]).focus();
    }
  }

  R.sheets.add({
    hash: BASE_HASH, title: NAME, enabled: () => on,
    match: (h) => h === BASE_HASH || h.startsWith(BASE_HASH + '/'),
    node, draw, closed, keys, heading: () => (chart ? chart.stage : host.querySelector('h1')),
  });

  // ---------- входы: меню слева и под аватаркой ----------
  const menus = () => R.sheets.menus(BASE_HASH, NAME, 'bi-bookshelf', { on, beta: true });
  function start() { menus(); if (open) R.sheets.light(BASE_HASH); }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start, { once: true }); else start();
  D.addEventListener('kp-softnav:load', start);
  window.addEventListener('pagehide', () => save());
  R.on('filmbase', (v) => { on = v; menus(); R.sheets.check(); });
})();

function rikiMyViews(it, q, graph) {
  const { row, by, more, d, wTag, telling, scoreOf, year: thisYear } = it;
  const CAST = 5, REST = 'Остальное';
  const norm = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
  const skip = new Set((q.skip || []).map(norm).filter(Boolean));
  const deny = new Set(q.deny || []), away = new Set(q.absent || []);

  const matched = graph(it, { entries: q.entries, matched: true, absent: q.absent });
  const seen = new Set(matched.list.map((x) => x[0]));
  // годится в советы: не видели, не отсеяно, не в кладбище, уже вышел, на сайте он не «не нашёлся»
  const open = (r) => !seen.has(r[0]) && !deny.has(r[0]) && !away.has(r[0]) && r[1] <= thisYear
    && !(skip.size && (skip.has(norm(r[6])) || skip.has(norm(r[7]))));
  const short = (r) => ({ kp: r[0], year: r[1], ru: r[6], orig: r[7], genres: r[3].slice(0, 2).map((i) => d.genres[i]) });
  const top = (list, n) => list.sort((a, b) => b[5] - a[5] || a[0] - b[0]).slice(0, n).map(short);
  // известное: один раз, без документальных
  const famous = () => row.myViewsFamous || (row.myViewsFamous = [...row.values()]
    .filter((r) => r[1] <= thisYear && !r[3].includes(d.genres.indexOf('документальный'))).sort((a, b) => b[5] - a[5] || a[0] - b[0]));
  const range = (from, to, n) => {
    const out = [];
    for (const r of famous()) {
      if (r[1] >= from && r[1] <= to && open(r)) { out.push(short(r)); if (out.length === n) break; }
    }
    return out;
  };

  // номер человека → все его фильмы: режиссёр или одна из первых ролей
  const people = () => row.myViewsPeople || (row.myViewsPeople = (() => {
    const m = new Map();
    const add = (k, r) => { const a = m.get(k); if (a) a.push(r); else m.set(k, [r]); };
    for (const r of row.values()) {
      const x = by.get(r[0]);
      if (!x || r[1] > thisYear) continue;
      for (const p of x[1]) add('d' + p, r);
      for (let j = 0; j < x[2].length && j < CAST; j++) add('a' + x[2][j], r);
    }
    return m;
  })());

  if (q.op === 'range') return range(q.from, q.to, q.n || 12);
  if (q.op === 'person') return top((people().get(q.id) || []).filter(open), 80);

  const names = (list) => list.map((p) => more.people[p]);
  const films = matched.list.map(([kp, keys, site, as]) => {
    const r = row.get(kp), x = by.get(kp);
    return Object.assign(short(r), {
      keys, site, as, min: r[2], countries: r[4].map((i) => d.countries[i]), rate: scoreOf(r)[0] || 0,
      dirs: x ? names(x[1].slice(0, 3)) : [], cast: x ? names(x[2].slice(0, CAST)) : [],
      themes: x ? x[0].filter((t) => telling[t]).sort((a, b) => wTag[b] - wTag[a] || a - b).slice(0, 3).map((t) => more.tags[t]) : [],
    });
  });

  // ---------- полки ----------
  // группы карты берём как есть; кто на карту не поместился, идёт туда, где у него больше общего
  const groups = (q.groups || []).map(([label, kps]) => ({ label, kps: kps.filter((kp) => seen.has(kp)) }));
  const placed = new Set(groups.flatMap((g) => g.kps));
  const keysOf = (kp) => {
    const x = by.get(kp), out = [];
    if (x) {
      for (const p of x[1]) out.push(['d' + p, 7]);
      for (const p of x[2].slice(0, CAST)) out.push(['a' + p, 3]);
      for (const s of x[3]) out.push(['s' + s, 9]);
      for (const t of x[0]) if (telling[t]) out.push(['t' + t, 1.2]);
    }
    for (const g of row.get(kp)[3]) out.push(['g' + g, .5]);
    return out;
  };
  const shared = groups.map((g) => {
    const m = new Map();
    for (const kp of g.kps) for (const [k] of keysOf(kp)) m.set(k, (m.get(k) || 0) + 1);
    return m;
  });
  const rest = [];
  for (const kp of seen) {
    if (placed.has(kp)) continue;
    let best = -1, score = .34;
    const keys = keysOf(kp);
    shared.forEach((m, i) => {
      // доля фильмов полки с тем же признаком: большая полка не выигрывает одним размером
      let s = 0;
      for (const [k, w] of keys) s += w * (m.get(k) || 0) / Math.max(1, groups[i].kps.length);
      if (s > score) { score = s; best = i; }
    });
    if (best >= 0) groups[best].kps.push(kp); else rest.push(kp);
  }
  if (rest.length) {
    const own = groups.find((g) => g.label === 'Разное');
    if (own) own.kps.push(...rest); else groups.push({ label: REST, kps: rest });
  }
  // самое частое на полке: режиссёр и актёр отдельно
  const often = (kps, at, n) => {
    const m = new Map();
    for (const kp of kps) { const x = by.get(kp); if (x) for (const p of x[at].slice(0, n)) m.set(p, (m.get(p) || 0) + 1); }
    const best = [...m].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    return best && best[1] >= 2 ? [more.people[best[0]], best[1]] : null;
  };
  for (const g of groups) { g.dir = often(g.kps, 1, 3); g.actor = often(g.kps, 2, CAST); }

  // ---------- люди ----------
  const persons = [];
  const mine = new Map();
  for (const kp of seen) {
    const x = by.get(kp);
    if (!x) continue;
    for (const p of x[1]) (mine.get('d' + p) || mine.set('d' + p, []).get('d' + p)).push(kp);
    for (const p of x[2].slice(0, CAST)) (mine.get('a' + p) || mine.set('a' + p, []).get('a' + p)).push(kp);
  }
  for (const role of ['d', 'a']) {
    let list = [...mine].filter(([k]) => k[0] === role);
    // пока повторов мало, показываем и тех, у кого видели один фильм
    const often2 = list.filter(([, v]) => v.length >= 2);
    if (often2.length >= 6) list = often2;
    const all = people();
    for (const [id, kps] of list.sort((a, b) => b[1].length - a[1].length || (all.get(b[0]) || []).reduce((s, r) => s + r[5], 0) - (all.get(a[0]) || []).reduce((s, r) => s + r[5], 0)).slice(0, 400)) {
      const films_ = all.get(id) || [];
      persons.push({ id, role, name: more.people[+id.slice(1)], seen: kps, total: Math.max(films_.length, kps.length), miss: films_.filter(open).length });
    }
  }

  // ---------- годы ----------
  const has = new Set([...seen].map((kp) => Math.floor(row.get(kp)[1] / 10) * 10));
  const first = Math.min(1950, ...has), empty = [];
  if (seen.size) {
    for (let from = first; from <= thisYear; from += 10) if (!has.has(from)) { const list = range(from, from + 9, 6); if (list.length) empty.push({ from, list }); }
  }

  return { films, lost: matched.lost, groups, persons, empty, first, now: thisYear };
}

function rikiViews() { return rikiViews.one || (rikiViews.one = rikiViewsMake()); }
function rikiViewsMake() {
  const NAMES = [['map', 'Карта'], ['shelves', 'Полки'], ['table', 'Таблица'], ['people', 'Люди'], ['years', 'Годы']];
  const ROW = 52, SHELF = 60, PEOPLE = 60;
  const REST = ['Разное', 'Остальное'];
  const still = window.matchMedia('(prefers-reduced-motion: reduce)');
  const num = (n) => Number(n).toLocaleString('ru-RU');
  const films = (n) => num(n) + ' ' + plural(n, 'фильм', 'фильма', 'фильмов');
  const day = (t) => (t ? new Date(t).toLocaleDateString('ru-RU', { day: '2-digit', month: '2-digit', year: '2-digit' }) : '');
  const flat = (s) => String(s || '').toLowerCase().replace(/ё/g, 'е');
  const WHERE = { 0: 'только на карте', 1: 'Kinopub', 2: 'нет на Kinopub', 3: 'не отправилось' };

  let api = null, view = 'map', tabs = null, layer = null, data = null, made = null, turn = 0, unlisten = null;
  let card = null, lookTimer = 0, rows = null, sizer = null, st = null;
  // next: свежие данные, пришедшие, пока вид на экране. Порядок строк и карточек меняется только по действию человека
  let next = null, painted = false, keepTimer = 0;
  const STORE = 'kpr-mm-views';
  const fresh = () => ({
    open: new Set(), limit: new Map(), sideways: new Map(), top: new Map(),
    sort: { key: 'added', dir: -1 }, find: '', group: '', country: '', decade: '', mark: '',
    role: 'd', person: '', people: PEOPLE, missed: new Map(),
    span: null, legend: -1, ranges: new Map(), buried: new Set(),
  });
  // место прокрутки, раскрытое, сортировка и фильтры переживают «Назад» и обновление страницы (только эта вкладка)
  function keep() {
    clearTimeout(keepTimer);
    if (!st) return;
    const { find, group, country, decade, mark, role, person, people, span, legend, sort } = st;
    try {
      sessionStorage.setItem(STORE, JSON.stringify({ view, find, group, country, decade, mark, role, person, people, span, legend, sort,
        open: [...st.open], limit: [...st.limit], sideways: [...st.sideways], top: [...st.top] }));
    } catch (e) {}
  }
  const keepSoon = () => { clearTimeout(keepTimer); keepTimer = setTimeout(keep, 150); };
  // хранилище общее со страницей сайта: берём только то, что похоже на наше
  function kept() {
    const s = fresh();
    try {
      const x = JSON.parse(sessionStorage.getItem(STORE));
      if (!x || typeof x !== 'object') return s;
      for (const k of ['find', 'group', 'country', 'decade', 'mark', 'person']) if (typeof x[k] === 'string') s[k] = x[k].slice(0, 200);
      if (x.role === 'a') s.role = 'a';
      if (x.people > 0) s.people = Math.min(x.people, 800);
      if (Number.isInteger(x.legend)) s.legend = x.legend;
      if (Array.isArray(x.span) && x.span.length === 2 && x.span.every(Number.isInteger)) s.span = x.span;
      if (x.sort && typeof x.sort.key === 'string') s.sort = { key: x.sort.key.slice(0, 10), dir: x.sort.dir === -1 ? -1 : 1 };
      if (Array.isArray(x.open)) s.open = new Set(x.open.map(String));
      for (const k of ['limit', 'sideways', 'top']) if (Array.isArray(x[k])) s[k] = new Map(x[k].filter((p) => Array.isArray(p) && typeof p[1] === 'number'));
      s.view = String(x.view);
    } catch (e) {}
    return s;
  }

  const button = (cls, text, run) => {
    const b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', (e) => { if (e.isTrusted && api) run(e); });
    return b;
  };
  const S = () => api && api.S();

  // ---------- переключатель ----------
  function mount(a) {
    api = a;
    st = kept();
    window.addEventListener('pagehide', keep);
    const { frame, h1, pathB, side } = S().ui;
    tabs = el('div', 'kpr-vw-tabs');
    tabs.setAttribute('role', 'tablist');
    tabs.setAttribute('aria-label', 'Вид');
    for (const [id, name] of NAMES) {
      const b = button('', name, () => set(id));
      b.setAttribute('role', 'tab');
      b.dataset.view = id;
      tabs.append(b);
    }
    h1.after(tabs);
    layer = el('div', 'kpr-vw');
    layer.hidden = true;
    frame.append(layer);
    // «Путь» и подсветка из «Что из этого следует» живут на карте: уходим на неё
    pathB.addEventListener('click', () => { if (view !== 'map') set('map'); }, true);
    side.addEventListener('click', (e) => { if (view !== 'map' && S().opt.panel === 'sum' && e.target.closest('.kpr-pill')) set('map'); }, true);
    frame.addEventListener('pointerdown', (e) => { if (card && !card.box.contains(e.target) && !e.target.closest('[data-kp]')) closeCard(); }, true);
    unlisten = rikiMyFilms.listen(() => { if (card) setTimeout(paintCard, 0); });
    sizer = new ResizeObserver(() => {
      if (!data || view === 'map') return;
      if (view === 'table' && body().querySelector('table')) {
        if (columnsOff(body().clientWidth).join() !== wide.join()) render(); else window_();
      }
      placeCard();
    });
    sizer.observe(layer);
    // в этой вкладке уже смотрели какой-то вид: возвращаем его, а не тот, что выбрали в соседней
    const saved = NAMES.some((x) => x[0] === st.view) ? st.view : GM_getValue('mm.view', 'map');
    apply(NAMES.some((x) => x[0] === saved) ? saved : 'map');
  }
  function unmount() {
    keep();
    window.removeEventListener('pagehide', keep);
    if (unlisten) unlisten();
    if (rows) rows.disconnect();
    if (sizer) sizer.disconnect();
    clearTimeout(lookTimer);
    api = unlisten = rows = sizer = data = next = made = card = tabs = layer = st = null;
    painted = false;
    view = 'map';
    turn++;
  }
  function set(name) {
    if (!api || name === view) return;
    GM_setValue('mm.view', name);
    apply(name);
    keep();
  }
  function apply(name) {
    const me = S(), { frame, stage, toasts } = me.ui, away = name !== 'map';
    closeCard();
    view = name;
    for (const b of tabs.children) {
      const on = b.dataset.view === name;
      b.classList.toggle('active', on);
      b.setAttribute('aria-selected', on);
      b.tabIndex = on ? 0 : -1;
    }
    frame.classList.toggle('kpr-vw-on', away);
    layer.hidden = !away;
    me.away = away;
    // «Отмечено · Вернуть» должна быть видна и поверх других видов
    (away ? frame : stage).append(toasts);
    if (!away) { api.request(); return; }
    me.picked = me.hover = -1;
    build();
    compute();
  }

  // ---------- данные ----------
  function update() {
    if (api && view !== 'map') compute();
  }
  function note(text, ...more) {
    const box = el('div', 'kpr-vw-note');
    box.append(el('p', '', text), ...more);
    return box;
  }
  async function compute() {
    const me = S(), now = ++turn;
    if (!me.data) {
      // база не пришла: сообщение и «Повторить» уже нарисованы картой, повторяем их здесь
      const failed = me.ui.note.querySelector('button');
      body().replaceChildren(failed ? note('База фильмов не загрузилась. Проверьте интернет или блокировщик.', button('btn btn-primary', 'Повторить', () => failed.click())) : note('Открываю…'));
      return;
    }
    if (made === me.data) { render(); return; }
    const source = me.data;
    try {
      const mine = rikiMyFilms.all(), deny = await api.deny();
      const groups = source.groups.map((g, i) => [g.label, source.nodes.filter((n) => n.src && n.group === i).map((n) => n.kp)]);
      const r = await api.ask('views', { op: 'main', entries: mine.entries, absent: absent(), deny, skip: api.buried(), groups });
      if (!api || now !== turn) return;
      const got = prepare(r, mine, source, deny);
      made = source;
      // вид уже на экране и фильтры те же (ответ сайта, отметка из фона, своя отметка): меняем только на месте
      if (painted && data && data.films.length + data.lost.length && data.rules === got.rules) { next = got; patch(); } else { take(got); render(); }
    } catch (e) {
      if (!api || now !== turn) return;
      console.info('[Kinopub: моя карта]', e.message || e);
      body().replaceChildren(note('Не получилось посчитать.', button('btn btn-primary', 'Повторить', compute)));
    }
  }
  function take(got) {
    data = got;
    next = null;
    st.missed.clear();
    st.ranges.clear();
  }
  const latest = () => next || data;
  function patch() {
    const lost = new Map(next.lost.map((f) => [f.id, f]));
    for (const f of data.films) {
      const n = next.byKp.get(f.kp);
      f.gone = !n;
      if (n) Object.assign(f, { site: n.site, keys: n.keys, as: n.as });
    }
    for (const f of data.lost) {
      const n = lost.get(f.id);
      f.gone = !n;
      if (n) f.site = n.site;
    }
    paint();
  }
  function paint() {
    for (const b of layer.querySelectorAll('.kpr-vw-film')) mark_(b, latest().byKp.has(+b.dataset.kp));
    const tb = body().querySelector('tbody');
    if (view === 'table' && tb) {
      const at = document.activeElement, row = at && at.closest('.kpr-vw-line');
      tb.dataset.from = '';
      window_();
      const again = row && body().querySelector(`.kpr-vw-line[data-i="${row.dataset.i}"] .c-name .a`);
      if (again) again.focus({ preventScroll: true });
    }
    if (card) paintCard();
  }
  function mark_(b, seen) {
    b.classList.toggle('seen', seen);
    b.classList.toggle('no', st.buried.has(+b.dataset.kp));
    b.setAttribute('aria-label', `${b.title}: ${seen ? 'смотрели' : 'не смотрели'}`);
  }
  function prepare(r, mine, source, deny) {
    const byKp = new Map(r.films.map((f) => [f.kp, f]));
    const added = (keys) => Math.min(...keys.map((k) => mine.when[k] || Infinity));
    for (const f of r.films) { f.added = added(f.keys); if (!Number.isFinite(f.added)) f.added = 0; }
    const lost = new Set(r.lost);
    const gone = mine.entries.filter((e) => lost.has(e[0])).map(([id, title, sub, year, , site]) => ({ id, ru: title, orig: sub, year, site, added: mine.when[id] || 0, lost: true }));
    const shelves = r.groups.map((g, i) => {
      const cluster = S().clusters.get('g' + g.label);
      const list = g.kps.map((kp) => byKp.get(kp)).filter(Boolean).sort((a, b) => a.year - b.year || a.kp - b.kp);
      // советы графа: серые узлы этой же группы
      const next = i < source.groups.length ? source.nodes.filter((n) => !n.src && n.group === i && !byKp.has(n.kp)).sort((a, b) => a.rank - b.rank) : [];
      return { label: g.label, color: cluster && !REST.includes(g.label) ? cluster.color % 9 : -1, films: list, next, dir: g.dir, actor: g.actor };
    }).filter((g) => g.films.length).sort((a, b) => REST.includes(a.label) - REST.includes(b.label) || b.films.length - a.films.length);
    shelves.forEach((g, i) => { for (const f of g.films) { f.group = i; f.color = g.color; } });
    return { byKp, films: r.films, lost: gone, shelves, persons: r.persons, empty: r.empty, first: r.first, now: r.now, deny, rules: JSON.stringify(cut.get()) };
  }

  // ---------- общее ----------
  // каркас вида: строка управления (переживает пересчёт, чтобы не терять набранное) и место под содержимое
  function build() {
    if (rows) rows.disconnect();
    rows = null;
    layer.replaceChildren(el('div', 'kpr-vw-bar'), el('div', 'kpr-vw-body'));
    layer.dataset.view = view;
    painted = false;
    body().addEventListener('scroll', () => {
      st.top.set(view, body().scrollTop);
      keepSoon();
      if (view === 'table') window_();
      if (card) placeCard();
    }, { passive: true });
  }
  const body = () => layer.lastElementChild;
  const head = () => layer.firstElementChild;
  function render() {
    if (next) take(next);
    painted = true;
    const box = body(), top = st.top.get(view) || 0;
    if (!data.films.length && !data.lost.length) {
      head().replaceChildren();
      box.replaceChildren(note('Здесь появятся ваши фильмы: отметьте, что смотрели.',
        button('btn btn-primary', 'Добавить фильмы', () => api.panel('quick')),
        button('btn btn-secondary', 'Собрать из истории', () => rikiMyFilms.collect())));
      return;
    }
    if (view === 'shelves') shelves(box); else if (view === 'table') table(box); else if (view === 'people') people(box); else years(box);
    if (view === 'table') window_();
    box.scrollTop = top;
    if (view === 'table') window_();
    keep();
  }

  // плитка фильма: постер, а пока его нет — крупное название на цвете полки
  function tile(f, seen, color, note_) {
    const b = button('kpr-vw-film' + (seen ? ' seen' : ''), '', () => openCard(f, b));
    const name = f.ru || f.orig;
    b.dataset.kp = f.kp;
    if (color >= 0) b.dataset.g = color;
    if (next) seen = next.byKp.has(f.kp);
    if (st.buried.has(f.kp)) b.classList.add('no');
    const pic = el('span', 'kpr-vw-pic'), back = el('span', 'kpr-vw-noimg'), img = posterImg();
    back.append(el('b', '', name), el('small', '', f.year));
    img.loading = 'lazy';
    img.src = posterSrc(f.kp);
    pic.append(back, img);
    b.append(pic, el('span', 'kpr-vw-t', name), el('span', 'kpr-vw-s', note_ || [f.year, f.dirs && f.dirs[0]].filter(Boolean).join(' · ')));
    b.setAttribute('aria-label', `${name}, ${f.year}: ${seen ? 'смотрели' : 'не смотрели'}`);
    b.title = name;
    return b;
  }
  const dot = (color) => { const i = el('i', 'kpr-vw-dot'); if (color >= 0) i.dataset.g = color; return i; };

  // ---------- полки ----------
  function shelves(box) {
    head().replaceChildren();
    if (rows) rows.disconnect();
    rows = new IntersectionObserver((list) => {
      for (const x of list) if (x.isIntersecting) { rows.unobserve(x.target); x.target.fill(); }
    }, { root: box, rootMargin: '600px 0px' });
    const all = data.shelves.map(shelf);
    box.replaceChildren(...all.map((x) => x[0]));
    // первые полки сразу: тогда место прокрутки восстанавливается точно
    const deep = st.top.get('shelves') > 0;
    all.forEach(([, row], i) => { if (i < 4 || deep) row.fill(); else rows.observe(row); });
  }
  function shelf(g) {
    const box = el('section', 'kpr-vw-shelf'), top = el('div', 'kpr-vw-shelf-head'), h2 = el('h2', ''), wrap = el('div', 'kpr-vw-rail'), row = el('div', 'kpr-vw-row');
    if (g.color >= 0) box.dataset.g = g.color;
    box.dataset.label = g.label;
    h2.append(dot(g.color), document.createTextNode(g.label));
    // у полки режиссёра самое частое — не он сам. Два фильма из тридцати ни о чём не говорят
    const often = (x) => x && x[1] >= (g.films.length > 8 ? 3 : 2) && !g.label.includes(x[0].split(' ').pop());
    const pick = often(g.dir) ? ['режиссёр', g.dir] : often(g.actor) ? ['актёр', g.actor] : null;
    const meta = el('span', 'kpr-vw-meta', [films(g.films.length), pick ? `чаще всего ${pick[0]} ${pick[1][0]} (${pick[1][1]})` : ''].filter(Boolean).join(' · '));
    const open = st.open.has(g.label);
    const more = button('kpr-vw-link', open ? 'Свернуть' : 'Раскрыть', () => {
      if (st.open.has(g.label)) st.open.delete(g.label); else st.open.add(g.label);
      const y = body().scrollTop;
      if (next) {
        st.top.set('shelves', y);
        render();
        const again = [...body().querySelectorAll('.kpr-vw-shelf')].find((x) => x.dataset.label === g.label);
        if (again) again.querySelector('.kpr-vw-link').focus({ preventScroll: true });
        return;
      }
      const [other, otherRow] = shelf(g);
      box.replaceWith(other);
      otherRow.fill();
      body().scrollTop = y;
      other.querySelector('.kpr-vw-link').focus();
      keep();
    });
    more.setAttribute('aria-expanded', open);
    top.append(h2, meta, more);
    box.classList.toggle('open', open);
    const arrow = (dir) => {
      const b = button('kpr-vw-arrow ' + (dir < 0 ? 'prev' : 'next'), dir < 0 ? '‹' : '›', () => row.scrollBy({ left: dir * row.clientWidth * .85, behavior: still.matches ? 'auto' : 'smooth' }));
      b.setAttribute('aria-label', dir < 0 ? 'Листать назад' : 'Листать вперёд');
      b.tabIndex = -1;
      return b;
    };
    const prev = arrow(-1), next = arrow(1);
    const ends = () => {
      prev.hidden = row.scrollLeft < 4;
      next.hidden = row.scrollLeft + row.clientWidth > row.scrollWidth - 4;
    };
    row.addEventListener('scroll', () => { st.sideways.set(g.label, row.scrollLeft); keepSoon(); ends(); if (card) placeCard(); }, { passive: true });
    // мышь: колесо листает ряд, пока есть куда; дальше листается страница. Трекпад листает ряд вбок сам
    // Трекпад узнаётся по мелким шагам с боковым сдвигом или по wheelDelta = -3*delta (мышь даёт кратные 120); при сомнении мышь
    let pad = -1e9;
    row.addEventListener('wheel', (e) => {
      const now = performance.now(), small = Math.abs(e.deltaX) < 50 && Math.abs(e.deltaY) < 50;
      // посреди жеста трекпада шаги бывают крупными
      if (e.deltaMode === 0 && (now - pad < 300 || (small && (e.deltaX !== 0 || (e.deltaY !== 0 && e.wheelDeltaY === -3 * e.deltaY))))) { pad = now; return; }
      if (st.open.has(g.label) || e.ctrlKey || e.shiftKey || !e.deltaY) return;
      const left = row.scrollLeft, end = row.scrollWidth - row.clientWidth;
      if (e.deltaY > 0 ? left >= end - 1 : left <= 0) return;
      e.preventDefault();
      row.scrollLeft = left + e.deltaY * (e.deltaMode === 1 ? 24 : 1);
    }, { passive: false });
    row.fill = () => {
      const limit = st.limit.get(g.label) || SHELF, all = [...g.films.map((f) => [f, true]), ...g.next.map((f) => [f, false])];
      const out = [];
      all.slice(0, limit).forEach(([f, seen], i) => {
        if (i === g.films.length) out.push(sep());
        out.push(tile(f, seen, g.color));
      });
      if (all.length > limit) out.push(button('kpr-vw-rest', `Ещё ${num(all.length - limit)}`, () => {
        const at = row.scrollLeft, y = body().scrollTop;
        st.limit.set(g.label, limit + SHELF * 2);
        if (next) { st.top.set('shelves', y); render(); return; }
        row.fill();
        row.scrollLeft = at;
        body().scrollTop = y;
        keep();
      }));
      row.replaceChildren(...out);
      row.scrollLeft = st.sideways.get(g.label) || 0;
      requestAnimationFrame(ends);
    };
    wrap.append(prev, row, next);
    box.append(top, wrap);
    prev.hidden = next.hidden = true;
    return [box, row];
  }
  function sep() {
    const s = el('div', 'kpr-vw-sep');
    s.append(el('span', '', 'Ещё посмотреть'));
    return s;
  }

  // ---------- таблица ----------
  const COLUMNS = [
    ['name', 'Название', (f) => flat(f.ru || f.orig)], ['year', 'Год', (f) => f.year], ['dir', 'Режиссёр', (f) => flat(f.dirs && f.dirs[0])],
    ['group', 'Группа и темы', (f) => flat(groupName(f))], ['country', 'Страна', (f) => flat(f.countries && f.countries[0])], ['min', 'Длина', (f) => f.min || 0],
    ['rate', 'Оценка', (f) => f.rate || 0], ['added', 'Добавлен', (f) => f.added], ['where', 'Где отмечен', (f) => WHERE[f.site || 0]],
  ];
  const groupName = (f) => (f.lost ? '' : data.shelves[f.group] ? data.shelves[f.group].label : '');
  // в узком окне второстепенные столбцы убираются, чтобы название не сжималось
  const columnsOff = (w) => [[1280, 'country'], [1150, 'min'], [1150, 'rate'], [1000, 'where'], [880, 'group'], [700, 'added'], [560, 'dir']].filter((x) => w < x[0]).map((x) => x[1]);
  let shownRows = [], wide = [];
  function table(box) {
    const rated = data.films.some((f) => f.rate);
    if (!head().firstElementChild) tools();
    fillSelects();
    const t = el('table', 'kpr-vw-table'), cols = el('colgroup'), th = el('thead'), tr = el('tr'), tb = el('tbody');
    wide = columnsOff(box.clientWidth);
    for (const [key, title] of COLUMNS) {
      if ((key === 'rate' && !rated) || wide.includes(key)) continue;
      cols.append(el('col', 'c-' + key));
      const cell = el('th', 'c-' + key), b = button('', title, () => {
        st.sort = st.sort.key === key ? { key, dir: -st.sort.dir } : { key, dir: ['year', 'min', 'rate', 'added'].includes(key) ? -1 : 1 };
        body().scrollTop = 0;
        st.top.set('table', 0);
        render();
        body().querySelector(`th.c-${key} button`).focus();
      });
      cell.scope = 'col';
      if (st.sort.key === key) cell.setAttribute('aria-sort', st.sort.dir > 0 ? 'ascending' : 'descending');
      cell.append(b);
      tr.append(cell);
    }
    th.append(tr);
    t.append(cols, th, tb);
    box.replaceChildren(t);
    filter();
  }
  function tools() {
    const find = el('input', 'form-control form-control-sm kpr-vw-find');
    find.type = 'search';
    find.placeholder = 'Название, режиссёр, тема, страна';
    find.setAttribute('aria-label', 'Поиск по своим фильмам');
    find.value = st.find;
    find.addEventListener('input', () => { st.find = find.value; narrow(); });
    const select = (key, label) => {
      const s = el('select', 'form-select form-select-sm');
      s.dataset.key = key;
      s.setAttribute('aria-label', label);
      s.addEventListener('change', () => { st[key] = s.value; narrow(); });
      return s;
    };
    const count = el('span', 'kpr-vw-count');
    count.setAttribute('role', 'status');
    head().replaceChildren(find, select('group', 'Группа'), select('country', 'Страна'), select('decade', 'Десятилетие'), select('mark', 'Отметка'), count);
  }
  function narrow() {
    body().scrollTop = 0;
    st.top.set('table', 0);
    if (next) { render(); return; }
    filter();
    window_();
    keep();
  }
  function fillSelects() {
    const all = [...data.films, ...data.lost];
    const uniq = (list) => [...new Set(list.filter(Boolean))].sort((a, b) => String(a).localeCompare(String(b), 'ru'));
    const options = {
      group: [['', 'Все группы'], ...data.shelves.map((g) => [g.label, g.label])],
      country: [['', 'Все страны'], ...uniq(data.films.flatMap((f) => f.countries)).map((c) => [c, c])],
      decade: [['', 'Все годы'], ...uniq(all.map((f) => f.year && Math.floor(f.year / 10) * 10)).reverse().map((d_) => [String(d_), d_ + '-е'])],
      mark: [['', 'Любая отметка'], ['site', 'Отмечены на Kinopub'], ['local', 'Только на карте'], ['lost', 'Не нашлись в базе']],
    };
    for (const s of head().querySelectorAll('select')) {
      const list = options[s.dataset.key];
      s.replaceChildren(...list.map(([v, text]) => { const o = el('option', '', text); o.value = v; return o; }));
      if (!list.some((x) => x[0] === st[s.dataset.key])) st[s.dataset.key] = '';
      s.value = st[s.dataset.key];
    }
  }
  function filter() {
    const all = [...data.films, ...data.lost], q = flat(st.find.trim());
    const words = q.split(/\s+/).filter(Boolean);
    const list = all.filter((f) => {
      if (st.group && groupName(f) !== st.group) return false;
      if (st.country && !(f.countries || []).includes(st.country)) return false;
      if (st.decade && Math.floor(f.year / 10) * 10 !== +st.decade) return false;
      if (st.mark === 'lost' && !f.lost) return false;
      if (st.mark === 'site' && f.site !== 1) return false;
      if (st.mark === 'local' && f.site === 1) return false;
      if (!words.length) return true;
      const hay = f.hay || (f.hay = flat([f.ru, f.orig, f.year, groupName(f), ...(f.dirs || []), ...(f.themes || []), ...(f.countries || [])].join(' ')));
      return words.every((w) => hay.includes(w));
    });
    const column = COLUMNS.find((c) => c[0] === st.sort.key) || COLUMNS[0], of = column[2], dir = st.sort.dir;
    const keyed = list.map((f) => [of(f), f]);
    // пустое всегда внизу, при равенстве — по названию
    keyed.sort((a, b) => (!a[0]) - (!b[0]) || (typeof a[0] === 'number' ? a[0] - b[0] : String(a[0]).localeCompare(String(b[0]), 'ru')) * dir
      || String(a[1].ru || a[1].orig).localeCompare(String(b[1].ru || b[1].orig), 'ru'));
    shownRows = keyed.map((x) => x[1]);
    head().querySelector('.kpr-vw-count').textContent = `Показано ${num(shownRows.length)} из ${num(all.length)}`;
    const t = body().querySelector('table');
    t.tBodies[0].dataset.from = '';
    t.classList.toggle('none', !shownRows.length);
    let none = body().querySelector('.kpr-vw-note');
    if (!shownRows.length && !none) body().append(note('Ничего не подошло.', button('btn btn-secondary', 'Сбросить', () => {
      Object.assign(st, { find: '', group: '', country: '', decade: '', mark: '' });
      head().replaceChildren();
      render();
    })));
    else if (shownRows.length && none) none.remove();
  }
  // в таблице только видимые строки: остальное заменяют две пустые нужной высоты
  function window_() {
    const t = body().querySelector('table');
    if (!t) return;
    const tb = t.tBodies[0], count = Math.ceil(body().clientHeight / ROW) + 16;
    const from = Math.max(0, Math.min(shownRows.length - count, Math.floor(body().scrollTop / ROW) - 8));
    const key = from + ':' + count + ':' + shownRows.length;
    if (tb.dataset.from === key) return;
    tb.dataset.from = key;
    const gap = (n) => { const tr = el('tr', 'kpr-vw-gap'), td = el('td'); td.colSpan = t.querySelectorAll('col').length; td.style.height = n * ROW + 'px'; tr.append(td); return tr; };
    const cols = [...t.querySelectorAll('col')].map((c) => c.className.slice(2));
    const list = shownRows.slice(from, from + count).map((f, i) => line(f, from + i, cols));
    tb.replaceChildren(...(from ? [gap(from)] : []), ...list, ...(from + list.length < shownRows.length ? [gap(shownRows.length - from - list.length)] : []));
  }
  function line(f, i, cols) {
    const tr = el('tr', 'kpr-vw-line' + (f.lost ? ' lost' : '') + (f.gone ? ' off' : ''));
    tr.dataset.i = i;
    const two = (a, b) => [el('span', 'a', a), el('span', 'b', b)];
    for (const c of cols) {
      const td = el('td', 'c-' + c);
      if (c === 'name') {
        const name = f.ru || f.orig, under = f.orig && f.orig !== name ? f.orig : '';
        let main;
        if (f.lost) {
          main = el('a', 'a', name);
          main.href = '/item/search' + '?' + new URLSearchParams({ query: name });
          main.title = 'Этого фильма нет в базе: искать на Kinopub';
          main.target = '_blank';
          main.rel = 'noopener';
          td.append(main, el('span', 'b', ['не нашёлся в базе', under].filter(Boolean).join(' · ')));
        } else {
          main = button('a', name, () => openCard(f, main));
          main.dataset.kp = f.kp;
          td.append(main, el('span', 'b', under));
        }
        td.title = under ? name + ' · ' + under : name;
      } else if (c === 'year') td.textContent = f.year || '';
      else if (c === 'dir') td.textContent = (f.dirs || []).join(', ');
      else if (c === 'group') {
        if (!f.lost) { const a = el('span', 'a'); a.append(dot(f.color), document.createTextNode(groupName(f))); td.append(a, el('span', 'b', (f.themes || []).join(', '))); td.title = [groupName(f), ...(f.themes || [])].join(', '); }
      } else if (c === 'country') { td.textContent = (f.countries || []).join(', '); td.title = td.textContent; }
      else if (c === 'min') td.textContent = f.min ? rikiClock(f.min) : '';
      else if (c === 'rate') td.textContent = f.rate ? f.rate.toFixed(1) : '';
      else if (c === 'added') td.textContent = day(f.added);
      else td.append(...two(f.gone ? 'отметка снята' : WHERE[f.site || 0], f.as ? 'как «' + f.as[0] + '»' : ''));
      tr.append(td);
    }
    if (!f.lost) tr.addEventListener('click', (e) => { if (e.isTrusted && !e.target.closest('button, a')) openCard(f, tr.querySelector('button')); });
    return tr;
  }

  // ---------- люди ----------
  function people(box) {
    const seg = el('div', 'kpr-vw-seg');
    for (const [role, name] of [['d', 'Режиссёры'], ['a', 'Актёры']]) {
      const b = button('kpr-pill' + (st.role === role ? ' active' : ''), name, () => {
        st.role = role; st.person = ''; st.people = PEOPLE; body().scrollTop = 0; st.top.set('people', 0); render();
        head().querySelector('.kpr-pill.active').focus();
      });
      b.setAttribute('aria-pressed', st.role === role);
      seg.append(b);
    }
    head().replaceChildren(seg, el('span', 'kpr-vw-count', 'По числу фильмов, которые вы смотрели'));
    const list = data.persons.filter((p) => p.role === st.role), grid = el('div', 'kpr-vw-people');
    grid.append(...list.slice(0, st.people).map(person));
    box.replaceChildren(list.length ? grid : note(st.role === 'd' ? 'Режиссёры ваших фильмов базе неизвестны.' : 'Актёры ваших фильмов базе неизвестны.'));
    if (list.length > st.people) box.append(button('btn btn-secondary kpr-vw-morep', 'Показать ещё', () => {
      st.people += PEOPLE;
      const y = body().scrollTop;
      render();
      body().scrollTop = y;
    }));
  }
  function person(p) {
    const box = el('div', 'kpr-vw-person'), open = st.person === p.id;
    box.dataset.id = p.id;
    const head_ = button('kpr-vw-person-head', '', () => {
      st.person = open ? '' : p.id;
      const y = body().scrollTop;
      render();
      body().scrollTop = y;
      const now = body().querySelector(`.kpr-vw-person[data-id="${p.id}"]`);
      if (now) { now.querySelector('button').focus({ preventScroll: true }); now.scrollIntoView({ block: 'nearest', behavior: still.matches ? 'auto' : 'smooth' }); }
    });
    head_.setAttribute('aria-expanded', open);
    const seen = p.seen.map((kp) => data.byKp.get(kp)).filter(Boolean).sort((a, b) => a.year - b.year);
    const bar = el('span', 'kpr-vw-bar-line'), fill = el('i');
    fill.style.width = Math.round(100 * p.seen.length / Math.max(p.total, 1)) + '%';
    bar.append(fill);
    head_.append(el('b', '', p.name), el('span', 'kpr-vw-meta', p.seen.length >= p.total ? `видели все: ${p.seen.length}` : `видели ${p.seen.length} из ${p.total}`), bar);
    box.append(head_);
    if (!open) {
      const strip = el('div', 'kpr-vw-minis');
      strip.setAttribute('aria-hidden', 'true');
      for (const f of seen.slice(-5).reverse()) {
        const m = el('span', 'kpr-vw-mini'), img = posterImg();
        if (f.color >= 0) m.dataset.g = f.color;
        img.loading = 'lazy';
        img.src = posterSrc(f.kp);
        m.append(el('small', '', f.ru || f.orig), img);
        strip.append(m);
      }
      head_.append(strip);
      return box;
    }
    box.classList.add('open');
    const section = (title, sub) => {
      const h = el('h3', '', title), grid = el('div', 'kpr-vw-grid');
      if (sub) h.append(el('span', 'kpr-vw-meta', sub));
      box.append(h, grid);
      return grid;
    };
    if (p.miss) {
      const grid = section('Пропустили', 'сначала самое известное');
      const show = (list) => grid.replaceChildren(...list.map((f) => tile(f, false, -1, String(f.year))));
      const known = st.missed.get(p.id);
      if (known) show(known);
      else {
        grid.append(el('p', 'kpr-vw-meta', 'Ищу…'));
        const now = data;
        api.ask('views', { op: 'person', id: p.id, entries: rikiMyFilms.all().entries, absent: absent(), deny: now.deny, skip: api.buried() }).then((list) => {
          if (data !== now) return;
          st.missed.set(p.id, list);
          show(list);
        }, () => show([]));
      }
    }
    section('Смотрели', '').append(...seen.map((f) => tile(f, true, f.color, String(f.year))));
    return box;
  }

  // ---------- годы ----------
  function years(box) {
    const perYear = new Map();
    for (const f of data.films) (perYear.get(f.year) || perYear.set(f.year, []).get(f.year)).push(f);
    const max = Math.max(1, ...[...perYear.values()].map((l) => l.length));
    const first = data.first, last = data.now;
    const perDecade = new Map();
    for (const f of data.films) { const d_ = Math.floor(f.year / 10) * 10; perDecade.set(d_, (perDecade.get(d_) || 0) + 1); }
    if (!st.span) {
      const best = [...perDecade].sort((a, b) => b[1] - a[1] || b[0] - a[0])[0];
      st.span = best ? [best[0], best[0] + 9] : [first, first + 9];
    }
    const [from, to] = st.span;
    const choose = (a, b, focus) => {
      st.span = [a, b];
      const y = body().scrollTop;
      render();
      body().scrollTop = y;
      const again = body().querySelector(focus);
      if (again) again.focus({ preventScroll: true });
    };
    head().replaceChildren();
    const chart = el('div', 'kpr-vw-chart'), bars = el('div', 'kpr-vw-bars'), axis = el('div', 'kpr-vw-axis');
    for (let y = first; y <= last; y++) {
      const list = (perYear.get(y) || []).slice().sort((a, b) => a.group - b.group);
      const on = y >= from && y <= to;
      const col = button('kpr-vw-col' + (on ? ' on' : ''), '', () => choose(y, y, `.kpr-vw-col[data-year="${y}"]`));
      col.dataset.year = y;
      col.title = list.length ? `${y}: ${films(list.length)}` : String(y);
      col.setAttribute('aria-label', list.length ? `${y}: ${films(list.length)}` : `${y}: ни одного`);
      col.setAttribute('aria-pressed', on);
      col.tabIndex = y === from ? 0 : -1;
      const stack = el('span', 'kpr-vw-stack');
      stack.style.setProperty('--h', list.length ? Math.max(.03, list.length / max) : 0);
      for (const f of list) { const s = el('i'); if (f.color >= 0) s.dataset.g = f.color; s.dataset.s = f.group; stack.append(s); }
      col.append(el('span', 'kpr-vw-n', list.length || ''), stack);
      bars.append(col);
    }
    for (let d_ = Math.floor(first / 10) * 10; d_ <= last; d_ += 10) {
      const n = perDecade.get(d_) || 0, b = button('kpr-vw-dec' + (n ? '' : ' empty') + (from === d_ && to === d_ + 9 ? ' active' : ''), '', () => choose(d_, d_ + 9, `.kpr-vw-dec[data-from="${d_}"]`));
      b.dataset.from = d_;
      b.style.flexGrow = Math.min(last, d_ + 9) - Math.max(first, d_) + 1;
      b.append(el('b', '', d_ + '-е'), el('small', '', n ? num(n) : 'пусто'));
      b.setAttribute('aria-label', `${d_}-е: ${n ? films(n) : 'ни одного'}`);
      axis.append(b);
    }
    chart.append(bars, axis);
    const legend = el('div', 'kpr-vw-legend');
    // выделение по группе, а не по цвету: цветов девять, и они повторяются
    const light = () => {
      for (const s of chart.querySelectorAll('.kpr-vw-stack i')) s.classList.toggle('dim', st.legend >= 0 && +s.dataset.s !== st.legend);
      keepSoon();
      for (const x of legend.children) { const on = +x.dataset.key === st.legend; x.classList.toggle('active', on); x.setAttribute('aria-pressed', on); }
    };
    data.shelves.forEach((g, i) => {
      if (g.color < 0 || legend.children.length >= 12) return;
      const b = button('kpr-vw-key', '', () => { st.legend = st.legend === i ? -1 : i; light(); });
      b.dataset.key = i;
      b.append(dot(g.color), document.createTextNode(g.label));
      legend.append(b);
    });
    if (st.legend >= data.shelves.length) st.legend = -1;
    light();
    const picked = data.films.filter((f) => f.year >= from && f.year <= to).sort((a, b) => a.year - b.year || a.kp - b.kp);
    const title = from === to ? String(from) : `${from}-е`;
    const list = el('section', 'kpr-vw-span'), h2 = el('h2', '', title);
    h2.append(el('span', 'kpr-vw-meta', picked.length ? `смотрели ${films(picked.length)}` : 'ничего не смотрели'));
    list.append(h2);
    if (picked.length) {
      const grid = el('div', 'kpr-vw-grid');
      grid.append(...picked.slice(0, 120).map((f) => tile(f, true, f.color)));
      list.append(grid);
      if (picked.length > 120) list.append(el('p', 'kpr-vw-meta', `и ещё ${num(picked.length - 120)}: все они есть в таблице`));
    }
    const next = el('div', 'kpr-vw-suggest');
    const show = (found) => {
      if (!found.length) return next.replaceChildren();
      const grid = el('div', 'kpr-vw-grid');
      grid.append(...found.map((f) => tile(f, false, -1, String(f.year))));
      next.replaceChildren(el('h3', '', picked.length ? 'Ещё посмотреть из этих лет' : 'Известное из этих лет'), grid);
    };
    const key = from + '-' + to, known = st.ranges.get(key);
    if (known) show(known);
    else {
      const now = data;
      api.ask('views', { op: 'range', from, to, n: 12, entries: rikiMyFilms.all().entries, absent: absent(), deny: now.deny, skip: api.buried() }).then((found) => {
        if (data !== now) return;
        st.ranges.set(key, found);
        show(found);
      }, () => {});
    }
    list.append(next);
    const out = [chart, legend, list];
    const empty = data.empty.filter((x) => x.from !== from || to !== x.from + 9);
    if (empty.length) {
      const holes = el('section', 'kpr-vw-empty');
      holes.append(el('h2', '', 'Пустые десятилетия'));
      for (const x of empty) {
        const grid = el('div', 'kpr-vw-grid');
        grid.append(...x.list.map((f) => tile(f, false, -1, String(f.year))));
        holes.append(el('h3', '', x.from + '-е'), grid);
      }
      out.push(holes);
    }
    box.replaceChildren(...out);
  }

  // ---------- карточка фильма ----------
  // та же, что на карте; узел берём с карты, а если его там нет, собираем из своих данных
  function nodeOf(f) {
    const onMap = S().byKp.get(f.kp), mine = data && latest().byKp.get(f.kp);
    if (onMap && !!onMap.src === !!mine) return onMap;
    return { kp: f.kp, ru: f.ru, orig: f.orig, year: f.year, genres: f.genres || [], why: [], deg: 0, src: mine ? 1 : 0, site: mine ? mine.site : 0, keys: mine ? mine.keys : null, as: mine ? mine.as : null };
  }
  function openCard(f, anchor) {
    closeCard();
    const box = el('div', 'kpr-mm-tip kpr-vw-card');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-label', f.ru || f.orig);
    box.tabIndex = -1;
    S().ui.frame.append(box);
    card = { box, f, anchor, rect: anchor.getBoundingClientRect() };
    paintCard();
    box.focus({ preventScroll: true });
    const now = card;
    lookTimer = setTimeout(async () => {
      await rikiMyFilms.check({ kp: f.kp, ru: f.ru, orig: f.orig, year: f.year });
      if (card === now) paintCard();
    }, 500);
  }
  function paintCard() {
    if (!card) return;
    const { box, f } = card, n = nodeOf(f), held = box.contains(document.activeElement);
    api.card(box, n);
    const x = button('kpr-mm-x', '×', () => closeCard(true));
    x.setAttribute('aria-label', 'Закрыть');
    box.prepend(x);
    const acts = box.querySelector('.kpr-mm-tip-acts'), from = acts.querySelector(':scope > .kpr-mm-from');
    // «Путь отсюда» идёт по карте: сначала на неё
    if (from) from.addEventListener('click', () => set('map'), true);
    acts.insertBefore(button('btn btn-secondary btn-sm', 'Показать на карте', () => toMap(f.kp)), from);
    // «Неинтересно» — то же кладбище, что у постеров сайта: ему нужен номер фильма на сайте
    const there = readSite()[f.kp], id = there && there[1] ? there[2] : '';
    if (!n.src && R.bury && R.val('bury') && /^\d+$/.test(id || '')) {
      acts.insertBefore(button('btn btn-secondary btn-sm', 'Неинтересно', () => bury(f, id)), from);
    }
    if (held) box.focus({ preventScroll: true });
    placeCard();
  }
  function bury(f, id) {
    const name = f.ru || f.orig;
    R.bury(id, { title: name, sub: f.orig });
    closeCard(true);
    st.buried.add(f.kp);
    paint();
    const t = el('div', 'kpr-mm-toast');
    const redo = () => { made = null; api.refresh(); };
    t.append(el('span', '', `«${name}» в кладбище`), button('btn btn-secondary btn-sm', 'Вернуть', () => { R.bury(id, null); t.remove(); st.buried.delete(f.kp); paint(); redo(); }));
    S().ui.toasts.replaceChildren(t);
    setTimeout(() => t.remove(), 7000);
    redo();
  }
  function placeCard() {
    if (!card) return;
    const { box, f } = card, frame = S().ui.frame.getBoundingClientRect();
    if (!card.anchor.isConnected) card.anchor = layer.querySelector(`[data-kp="${f.kp}"]`) || card.anchor;
    const r = card.anchor.isConnected ? card.anchor.getBoundingClientRect() : card.rect;
    card.rect = r;
    box.classList.toggle('sheet', frame.width < 640);
    if (frame.width < 640) { box.style.left = box.style.top = ''; return; }
    const w = box.offsetWidth, h = box.offsetHeight;
    let left = r.right - frame.left + 12;
    if (left + w > frame.width - 8) left = r.left - frame.left - w - 12;
    if (left < 8) left = Math.min(Math.max(8, r.left - frame.left), frame.width - w - 8);
    box.style.left = left + 'px';
    box.style.top = Math.min(Math.max(8, r.top - frame.top), Math.max(8, frame.height - h - 8)) + 'px';
  }
  function closeCard(back) {
    clearTimeout(lookTimer);
    if (!card) return;
    const { box, anchor, f } = card;
    card = null;
    box.remove();
    if (back) { const a = anchor.isConnected ? anchor : layer && layer.querySelector(`[data-kp="${f.kp}"]`); if (a) a.focus({ preventScroll: true }); }
  }

  // «Показать на карте»: если фильма на ней сейчас нет, просим расчёт добавить его
  async function toMap(kp) {
    const me = S(), mine = !!latest().byKp.get(kp);
    set('map');
    if (!me.byKp.has(kp)) {
      if (mine) me.opt.more = Math.min(8, Math.max(me.opt.more, Math.ceil(data.films.length / 300) - 1));
      else me.want = [kp];
      await api.refresh();
    }
    if (S() !== me) return;
    const n = me.byKp.get(kp);
    if (!n) return;
    me.picked = kp;
    me.hover = -1;
    api.flyTo(n.tx, n.ty, Math.max(me.view.z, 1.3));
  }

  // ---------- клавиши ----------
  // сюда их передаёт лист (sheets.js). true — карте не отдавать
  function keys(e) {
    if (!api || e.metaKey || e.ctrlKey || e.altKey) return false;
    const t = e.target, move = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1 }[e.key];
    const done = () => { e.preventDefault(); return true; };
    if (tabs.contains(t) && (e.key === 'ArrowLeft' || e.key === 'ArrowRight')) {
      const i = NAMES.findIndex((x) => x[0] === t.dataset.view);
      const next = NAMES[(i + move + NAMES.length) % NAMES.length][0];
      set(next);
      tabs.querySelector(`[data-view="${next}"]`).focus();
      return done();
    }
    if (view === 'map') return false;
    if (e.key === 'Escape') {
      if (card) { closeCard(true); return done(); }
      return false;
    }
    if (!layer.contains(t) || !move) return true;
    const side = e.key === 'ArrowLeft' || e.key === 'ArrowRight';
    const step = (list) => { const next = list[list.indexOf(t) + move]; if (next) { next.focus(); next.scrollIntoView({ block: 'nearest', inline: 'nearest' }); } };
    const rail = t.closest('.kpr-vw-row, .kpr-vw-grid');
    if (rail && side) { step([...rail.querySelectorAll('.kpr-vw-film')]); return done(); }
    if (t.closest('.kpr-vw-bars') && side) {
      const year = +t.dataset.year + move, next = body().querySelector(`.kpr-vw-col[data-year="${year}"]`);
      if (next) { next.focus(); next.click(); st.span = [year, year]; const y = body().scrollTop; render(); body().scrollTop = y; body().querySelector(`.kpr-vw-col[data-year="${year}"]`).focus(); }
      return done();
    }
    const line_ = t.closest('.kpr-vw-line');
    if (line_ && !side) {
      const i = +line_.dataset.i + move;
      if (i >= 0 && i < shownRows.length) {
        const box = body();
        if (i * ROW < box.scrollTop) box.scrollTop = i * ROW;
        else if ((i + 2) * ROW > box.scrollTop + box.clientHeight) box.scrollTop = (i + 2) * ROW - box.clientHeight;
        window_();
        const next = box.querySelector(`.kpr-vw-line[data-i="${i}"] .c-name button, .kpr-vw-line[data-i="${i}"] .c-name a`);
        if (next) next.focus({ preventScroll: true });
      }
      return done();
    }
    return true;
  }

  return { mount, unmount, update, keys };
}

(function () {
  'use strict';

  const HASH = '#riki-news', NAME = 'Что нового', DAYS = [{"d": "2026-12-28", "cards": [{"in": "Kinopub", "icon": "bookmark-check", "t": "Починили закладки за сам Kinopub", "d": "Жмёте на папку, а фильм в неё не попадает, и сайт молчит. Помогало только обновить страницу. Это ошибка самого сайта, была ещё до наших скриптов. Теперь скрипт замечает отказ и сразу повторяет запрос.", "how": "Работает само: папки, «Посмотреть позже», оценки и «Просмотрено»"}, {"in": "Kinopub", "icon": "palette", "t": "Весь сайт в новом виде", "d": "Золото на почти чёрном, днём золото на тёплом светлом. Рамок и коробок больше нет, между постерами воздух, в меню новые значки.", "how": "Уже включено, на всём сайте"}, {"in": "Плеер", "icon": "sliders", "t": "Пять кнопок вместо одиннадцати", "d": "Звук, картинка, кадр и остальное собраны в одном меню с выключателями. Озвучка и субтитры теперь в одном окне.", "how": "Справа внизу плеера: ползунки и микрофон"}, {"in": "Картинка", "icon": "stars", "t": "Аниме само становится чётче", "d": "Включили аниме, и нейросеть для чёткости запускается сама. На обычных фильмах ничего не меняется.", "how": "Выключить: ползунки в плеере → «Аниме»", "panel": "player-picture"}], "small": ["Отметили фильм просмотренным, и постер осыпается золотой пылью", "Новая озвучка включается сразу, без куска старого голоса", "Обложка до запуска с золотым узором. Рисунок меняется в настройках Плеера", "Субтитры названы словами, редкие языки убраны под «Другие языки»", "Рядом со временем видно, когда фильм закончится: «до 23:51 (22 мин)»"]}, {"d": "2026-12-27", "cards": [{"in": "Плеер", "icon": "lightning", "t": "Зажмите «15 секунд» и тяните", "d": "Крупная цифра растёт от 20 секунд до 10 минут. Отпустили, и фильм перемотан. Потянули обратно: отмена. Обычный щелчок работает как раньше.", "how": "Правую кнопку тяните вправо, левую влево"}, {"in": "Плеер", "icon": "tv", "t": "Соседние серии по названиям", "d": "Слева внизу видно предыдущую, текущую и следующую серию. Щёлкните по соседней, и она включится.", "how": "Сериал → проведите мышью по видео"}, {"in": "Плеер", "icon": "sliders", "t": "Полоса, по которой легко попасть", "d": "Под курсором она толстеет, и вести по ней ровно не нужно. Время над полосой крупное, видно с дивана.", "how": "Наведите на полосу внизу плеера"}, {"in": "Плеер", "icon": "collection-play", "t": "Все серии прямо в плеере", "d": "Список серий по сезонам: щёлкните по любой, и она включится. Просмотренные отмечены галочкой.", "how": "Сериал → кнопка «Серии» внизу плеера"}, {"in": "Kinopub", "icon": "tv", "t": "Сериалы в «Базе фильмов»", "beta": true, "d": "Больше 11 тысяч сериалов по темам, а под каждым сериалом есть похожие.", "how": "Меню слева → «База фильмов» → «Сериалы»", "open": "#riki-base"}, {"in": "Плеер", "icon": "image", "t": "Кадр, где вы остановились", "d": "Не досмотрели фильм: под кнопкой «Продолжить» виден тот самый кадр. Хранится неделю.", "how": "Сам появится на странице фильма"}, {"in": "Плеер", "icon": "mouse", "t": "Кнопки не выскакивают зря", "d": "Случайно задели мышь, и поверх фильма ничего не вылезет. Чтобы появились кнопки, проведите курсором чуть дальше.", "how": "Расстояние меняется в настройках Плеера → «Управление»", "panel": "player"}, {"in": "Плеер", "icon": "hourglass-split", "t": "Видно, что грузится", "d": "Под кружком загрузки написано, сколько скачано, какая скорость и сколько ещё ждать.", "how": "Само, когда фильм грузится дольше обычного"}, {"in": "Kinopub", "icon": "geo-alt", "t": "Где снято", "beta": true, "d": "Выберите страну или город, и база покажет, что там снимали.", "how": "«База фильмов» → «Все фильмы» → фильтр «Где снято»", "open": "#riki-base"}], "small": ["Кнопки «15 секунд» и «Как в оригинале» крупнее и без рамок", "На весь экран можно развернуть и до запуска видео", "Сведения о видео в углу крупнее. Скрыть совсем: настройки Плеера → «Управление»", "Ползунок громкости внизу плеера крупный, попасть по нему легко", "Нижняя панель проще: значки соседних серий и «Картинка в картинке» спрятаны. Вернуть: настройки Плеера → «Кнопки в плеере»", "«Следующая серия» больше не прыгает на вторую", "Если сервер не отдаёт видео, плеер пробует снова сам и показывает, когда следующая попытка", "Кнопки паузы внизу плеера больше нет: щёлкните по видео или нажмите пробел. Вернуть можно в настройках Плеера → «Кнопки в плеере»", "Название фильма в плеере крупнее, его можно скопировать", "Внизу списков видны соседние страницы и последняя, а по «…» можно ввести номер", "«Плавность» проще: два режима вместо кучи настроек"]}, {"d": "2026-12-26", "cards": [{"in": "Плеер", "icon": "arrow-counterclockwise", "t": "Как было в оригинале", "d": "Отматывает на 10–60 секунд и включает оригинальную озвучку с субтитрами. Потом сам возвращает всё как было.", "how": "Крупные кнопки справа на кадре или клавиша O"}, {"in": "Плеер", "icon": "eye-slash", "t": "Скрыть время", "d": "Убирает полосу и оставшееся время, чтобы не знать, скоро ли конец.", "how": "Щёлкните по времени внизу плеера"}, {"in": "Картинка", "icon": "brush", "t": "Аниме чётче", "d": "Нейросеть чистит линии и убирает мыло в аниме и мультфильмах.", "how": "Кнопка «Аниме» внизу плеера, режим A или B"}, {"in": "Картинка", "icon": "sliders", "t": "Картинка сама под сцену", "d": "«Авто» смотрит на кадр и подбирает свет, цвет и чёткость. Характер на выбор: «Чисто», «Кино» или «Дерзко».", "how": "«Улучшения» в плеере → «Картинка» → «Авто»"}, {"in": "Картинка", "icon": "film", "t": "24 киношных стиля", "d": "От «Плёнки» до «Нуара». Наведите на стиль, и он сразу виден на вашем фильме.", "how": "В настройках: «Дополнительные возможности» → «Экстра», потом «Улучшения» в плеере → «Экстра»", "panel": "player-picture"}, {"in": "Kinopub", "icon": "check-lg", "t": "Просмотрено в один щелчок", "d": "Отметьте фильм прямо на постере, а кнопка в каталоге уберёт всё, что вы уже видели.", "how": "Галочка на постере и «Скрыть просмотренное» вверху каталога"}, {"in": "Kinopub", "icon": "trash", "t": "Неинтересно", "d": "Фильм больше не попадается в списках. Передумали: верните его из «Кладбища».", "how": "Кнопка «⋯» на постере", "open": "#riki-graveyard", "btn": "Кладбище"}, {"in": "Kinopub", "icon": "collection", "t": "База фильмов", "beta": true, "d": "Почти 39 тысяч фильмов по темам и настроению, карта кино и карта того, что вы посмотрели.", "how": "Меню слева", "open": "#riki-base"}], "small": ["Год выхода виден прямо под постером", "«Посмотреть позже» на постере: фильм ложится в вашу папку закладок", "Под фильмом больше похожих", "Качество «Авто» быстрее доходит до 4K"]}, {"d": "2026-12-25", "cards": [{"in": "Плеер", "icon": "pause-btn", "t": "Пауза, когда вы отвлеклись", "d": "Ушли в другое окно, фильм встал. Вернулись, и он пошёл дальше.", "how": "Включается в настройках Плеера", "panel": "player"}], "small": []}, {"d": "2026-12-24", "cards": [{"in": "Kinopub", "icon": "lightning", "t": "Фильмы открываются сразу", "d": "Без перезагрузки страницы: щёлкнули по постеру, и плеер уже готов."}, {"in": "Плеер", "icon": "badge-hd", "t": "Качество само до 4K", "d": "«Авто» включает лучшее качество, которое тянут интернет и компьютер."}], "small": ["Короче меню слева: редкие разделы убраны под аватарку", "Пять новых рисунков обложки плеера"]}];
  const LATEST = DAYS[0].d + '/' + DAYS[0].cards.length;
  let host = null;

  const outside = (cls, text, url) => { const a = el('a', cls, text); a.href = url; a.target = '_blank'; a.rel = 'noopener noreferrer'; return a; };
  const credit = (cls) => { const p = el('p', cls); p.append(outside('', "сделано RikiLucy7", "https://t.me/RikiLucy7")); return p; };
  const day = (d) => new Date(d + 'T12:00').toLocaleDateString('ru', { day: 'numeric', month: 'long' });

  function card(c) {
    const box = el('article', 'kpr-news-card'), text = el('div', 'kpr-news-text'), h = el('h3', '', c.t);
    if (c.beta) h.append(el('span', 'kpr-base-beta', 'Бета'));
    text.append(el('span', 'kpr-news-in', c.in), h, el('p', '', c.d));
    if (c.how) text.append(el('p', 'kpr-news-how', c.how));
    if (c.open) { const a = el('a', 'btn btn-secondary btn-sm', c.btn || 'Открыть'); a.href = c.open; R.sheets.link(a, c.open); text.append(a); }
    if (c.panel) text.append(outside('btn btn-secondary btn-sm', 'Настройки', R.url + '#' + c.panel));
    box.append(el('i', 'bi bi-' + c.icon), text);
    return box;
  }
  // свежий день раскрыт, у прежних видно дату и о чём речь
  function section(x, i) {
    const box = el('details', 'kpr-news-day'), sum = el('summary'), grid = el('div', 'kpr-news-cards');
    box.open = !i;
    sum.append(el('h2', '', day(x.d)), el('span', 'kpr-news-about', x.cards.map((c) => c.t).join(' · ')));
    grid.append(...x.cards.map(card));
    box.append(sum, grid);
    if (x.small.length) {
      const more = el('details', 'kpr-news-more'), ul = el('ul');
      ul.append(...x.small.map((t) => el('li', '', t)));
      more.append(el('summary', '', 'И ещё по мелочи'), ul);
      box.append(more);
    }
    return box;
  }

  function node() {
    style();
    host = el('div', 'kp-main'); host.id = 'kpr-news';
    const page = el('div', 'kp-page'), h1 = el('h1', '', NAME);
    h1.tabIndex = -1;
    // карточки говорят и о Плеере с допами, а стоять они могут не все
    const miss = el('p', 'kpr-news-miss', 'Чего-то нет? Установите или обновите скрипты в ');
    miss.append(outside('', 'Панели', R.url), '.');
    page.append(h1, credit('kpr-news-by'), ...DAYS.map(section), miss);
    host.append(page);
    return host;
  }

  const dot = () => D.documentElement.classList.toggle('kpr-news-new', GM_getValue('news', '') !== LATEST);
  function draw() {
    R.sheets.light(HASH);
    if (GM_getValue('news', '') !== LATEST) { GM_setValue('news', LATEST); dot(); }
  }
  function mount() {
    R.sheets.menus(HASH, NAME, 'bi-megaphone', { last: true });
    if (!D.querySelector('.kpr-credit')) D.body.append(credit('kpr-credit'));
  }

  R.sheets.add({ hash: HASH, title: NAME, node, draw, closed: () => R.sheets.light(''), heading: () => host.querySelector('h1') });
  // нужно на каждой странице, а не только на листе (остальное в news.css)
  GM_addStyle('.kpr-credit{margin:0;padding:8px 16px 24px;text-align:center;font-size:var(--rk-fs-xs)}.kpr-credit a{color:var(--kp-text-3);text-decoration:none}.kpr-credit a:hover{color:var(--kp-text-2);text-decoration:underline}'
    + '@media (max-width:991.98px){.kpr-credit{padding-bottom:calc(var(--kp-tabbar-h,56px) + env(safe-area-inset-bottom) + 16px)}}'
    + 'html.kpr-news-new [data-kpr-sheet="#riki-news"] span::after{content:"";display:inline-block;width:.5em;height:.5em;margin-left:.5em;border-radius:50%;background:var(--kp-accent);vertical-align:middle}');
  dot();
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', mount, { once: true }); else mount();
  D.addEventListener('kp-softnav:load', mount);
})();

};

// ---------------------------------------------------------------------- модуль: settings
MODULES.settings = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';

  const HASH = '#riki-settings', NAME = 'Настройки оформления';
  const D = document, html = D.documentElement;
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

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

  // ---------- значения ----------
  const index = {}, groups = [];
  const add = (prefix, it) => { index[prefix + '/' + it.key] = { it, prefix }; };
  for (const s of KPSEC) { groups.push({ prefix: R.id, title: s.title, hint: s.hint, items: s.items }); for (const it of s.items) add(R.id, it); }
  groups.push({ prefix: 'shared', title: 'Адреса сайтов', items: KPSHARED });
  for (const it of KPSHARED) add('shared', it);
  // читаем по id: draw-row спрашивает и соседний список, передавая пункт своего («Включить» у «Не здесь»)
  const get = (id, asked) => {
    const it = index[id] ? index[id].it : asked;
    // неактивный выключатель R.val отдаёт как false, а на странице виден сохранённый
    if (it.type === 'bool' && R.why(it.key)) { const d = R._.doc.items[id]; return d && typeof d.v === 'boolean' ? d.v : it.def; }
    const v = R.val(it.key); return v === undefined ? it.def : v;
  };
  // с чем запущена эта вкладка: пункты без live действуют после перезагрузки
  const boot = {};
  for (const id in index) { const it = index[id].it; if (!it.live && it.type !== 'action') boot[id] = clone(get(id, it)); }
  const pending = () => Object.keys(boot).some((id) => index[id].prefix !== 'shared' && !same(boot[id], get(id, index[id].it)));

  let lost = false;   // адрес не записался в список сайтов: из «Не здесь» его в этом же щелчке не убираем
  function set(id, it, v) {
    if (id === 'shared/kinopub.skip' && lost) return;
    const host = location.hostname;
    if (id === 'shared/kinopub.hosts' && !v.some((x) => host === x || host.endsWith('.' + x))) { say('Это адрес открытой сейчас страницы. Убрать его можно в общей Панели'); return; }
    const old = R.rawGet('riki:i:' + id);
    const n = R._.merge({ [id]: { v, t: Math.max(Date.now(), ((old && +old.t) || 0) + 1) } });
    if (n >= 0) R.changed();
    if (n < 0 && id === 'shared/kinopub.hosts') { lost = true; queueMicrotask(() => { lost = false; }); }
    say(n < 0 ? 'Не сохранилось' : it.live ? 'Сохранено, уже действует' : 'Сохранено');
  }

  // ---------- что нужно отрисовке строк (draw-row.js) ----------
  const MAC = /Mac|iP(hone|ad)/.test(navigator.platform);
  const keys = (s) => (MAC ? String(s).replace(/ или Ctrl\+\w+/g, '') : String(s).replace(/⌘\w+ или (?=Ctrl\+)/g, ''));
  const el = (tag, cls, txt) => { const n = D.createElement(tag); if (cls) n.className = cls; if (txt != null) n.textContent = keys(txt); return n; };
  const btn = (cls, txt, f) => { const b = el('button', cls, txt); b.type = 'button'; b.addEventListener('click', f); return b; };
  const glyph = (d) => el('span', '', d);
  const ICONS = { undo: '↺' };
  const peers = {}, opened = new Set();   // соседних скриптов здесь нет: ни «глаза», ни переходов между вкладками
  const open = () => {}, hear = () => {}, fresh = () => {};
  const blockedAt = (id) => { const text = R.why(index[id].it.key); return text ? { text } : null; };
  const send = (type, o) => { const x = index[o.id + '/' + o.key]; let t; try { t = x.it.run() || 'Готово'; } catch (e) { t = 'Не получилось: ' + e.message; } say(t); };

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

  // ---------- страница ----------
  const CSS = `
:host{all:initial;display:block;color:var(--kp-text,#e9e9ee);font:clamp(16px,.75vw,26px)/1.45 var(--kp-font,system-ui,sans-serif)}
*{box-sizing:border-box}
[hidden]{display:none!important}
.w{max-width:52em;margin:0 auto;padding:1.5em 1em 6em}
h1{font-size:1.75em;line-height:1.2;margin:0}
h1:focus{outline:none}
h2{font-size:1.1em;margin:1.6em 0 .5em}
.sub,.hint,.why{color:var(--kp-text-2,#a2a3ad);font-size:.85em;line-height:1.4}
.box{padding:0}
.row{display:flex;align-items:center;justify-content:space-between;gap:1.2em;min-height:4em;padding:.6em 0;border-top:1px solid var(--kp-line,#2a2a30)}
.row:first-child{border-top:0}
.row.in{padding-left:1.4em}
.row.col{flex-wrap:wrap;gap:.6em}
.row.col>.l{flex:1 1 100%}
.row.col>.c{flex:1 1 100%;justify-content:flex-start}
.row.col>.c .undo{order:1}
.l{flex:1;min-width:0}
.c{display:flex;align-items:center;justify-content:flex-end;gap:.6em;flex-wrap:wrap}
label.lab{cursor:pointer}
.lab{display:block}
.dis .lab,.dis .seg,.dis .sw,.dis .b{opacity:.5}
.reload::after{content:"после перезагрузки";display:inline-block;margin-left:.6em;padding:0 .5em;border:1px solid var(--kp-line,#2a2a30);border-radius:var(--rk-r-full);color:var(--kp-text-3,#8b8c96);font-size:.7em;vertical-align:.12em;white-space:nowrap}
button,input,select{font:inherit;color:inherit}
:focus-visible{outline:3px solid var(--kp-accent);outline-offset:3px}
.b,.seg button,select,input[type=text]{min-height:2.75em;padding:0 1.1em;border:1px solid transparent;border-radius:var(--kp-radius-sm,var(--rk-r-sm));background:var(--kp-surface-2,#1f1f25)}
.b,.seg button,select,.undo,.li button{cursor:pointer}
.b:hover:not(:disabled),.seg button:hover:not(:disabled){background:var(--kp-surface-3,#2b2b33)}
:disabled{cursor:default}
.b.p{background:var(--kp-accent);border-color:transparent;color:var(--kp-on-accent);font-weight:var(--rk-fw-bold)}
.b.p:hover:not(:disabled){background:var(--kp-accent-hover)}
.seg{display:flex;flex-wrap:wrap;gap:.4em}
.seg button{display:flex;align-items:center;gap:.5em}
.seg button[aria-pressed=true]{border-color:var(--kp-accent);box-shadow:inset 0 0 0 1px var(--kp-accent);font-weight:var(--rk-fw-bold)}
.seg button:is([data-v=green],[data-v=orange],[data-v=blue],[data-v=red],[data-v=white],[data-v=gray],[data-v=own])::before{content:"";flex:none;width:1.1em;height:1.1em;border-radius:50%;box-shadow:0 0 0 1px rgba(128,128,140,.7)}
.seg button[data-v=green]::before{background:#2ac07f}
.seg button[data-v=orange]::before{background:#ff7a1a}
.seg button[data-v=blue]::before{background:#7ab0ff}
.seg button[data-v=red]::before{background:#ef4136}
.seg button[data-v=white]::before{background:#fff}
.seg button[data-v=gray]::before{background:#8b8f98}
.seg button[data-v=own]::before{background:conic-gradient(#ef4136,#ffd23f,#2fc277,#7ab0ff,#c56cf0,#ef4136)}
.clr{width:4.5em;height:2.75em;padding:.2em;border:1px solid var(--kp-line,#2a2a30);border-radius:var(--kp-radius-sm,var(--rk-r-sm));background:none;cursor:pointer}
.dis .clr,.dis .rng input{opacity:.5}
.rng{display:flex;align-items:center;gap:.8em}
.rng input{width:14em;min-height:2.75em;accent-color:var(--kp-accent)}
.sw{appearance:none;flex:none;width:3.5em;height:2em;margin:0;border-radius:var(--rk-r-full);background:var(--kp-surface-3,#3a3a44);position:relative;cursor:pointer}
.sw::after{content:"";position:absolute;top:.2em;left:.2em;width:1.6em;height:1.6em;border-radius:50%;background:#fff;box-shadow: var(--rk-shadow-1);transition:left var(--rk-t-fast)}
.sw:checked{background:var(--kp-accent)}
.sw:checked::after{left:1.7em}
/* на белом и почти белом акценте белый кружок не виден: там он тёмный *∕
.sw:checked::after{background:oklch(from var(--kp-accent) clamp(.2,(.82 - l)*999,1) 0 0)}
.undo{width:2.75em;height:2.75em;border:0;border-radius:50%;background:none;color:var(--kp-text-2,#a2a3ad)}
.undo:hover{background:var(--kp-surface-3,#2b2b33)}
.lst{flex:1 1 100%}
.li{display:flex;align-items:center;justify-content:space-between;gap:1em;min-height:2.75em;overflow-wrap:anywhere}
.li button{min-height:2.75em;border:0;background:none;color:var(--kp-text-2,#a2a3ad)}
.add{display:flex;gap:.6em;flex:1 1 100%}
.add input{flex:1;min-width:0}
.err{flex:1 1 100%;color:var(--kp-danger,#ff6b6b);font-size:.85em}
.err:empty{display:none}
.lnk{border:0;background:none;padding:0;text-decoration:underline;cursor:pointer}
a.b{display:inline-flex;align-items:center;margin-top:1.8em;color:inherit;text-decoration:none}
.bar{position:fixed;z-index:2000;left:50%;bottom:1em;transform:translateX(-50%);display:flex;flex-direction:column;align-items:center;gap:.6em;width:max-content;max-width:calc(100vw - 2em);pointer-events:none}
.bar>*{pointer-events:auto;background:var(--kp-surface-3,#2b2b33);border:1px solid var(--kp-line,#3a3a44);border-radius:var(--kp-radius,var(--rk-r-md));box-shadow:var(--rk-shadow-2);padding:.6em 1em}
.need{display:flex;align-items:center;flex-wrap:wrap;justify-content:center;gap:1em}
.say:empty{display:none}
@media (max-width:620px){.row:not(.col){flex-wrap:wrap}.row>.l{flex:1 1 14em}.row>.c{margin-left:auto}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}`;
  let host = null, root = null, body = null, need = null, note = null, noteT = 0;

  function say(t) { if (!note) return; note.textContent = t; clearTimeout(noteT); noteT = setTimeout(() => { note.textContent = ''; }, 3000); }

  // выбор из немногих вариантов крупными кнопками вместо списка; цветам (по значению) CSS рисует образец
  function segment(select, it, id, redraw) {
    const g = el('div', 'seg'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', it.label);
    it.options.forEach(([v, label], i) => {
      const b = btn('', label, () => { set(id, it, v); redraw(b.id); });
      b.id = select.id + (i ? '-' + i : ''); b.dataset.v = v; b.disabled = select.disabled; b.setAttribute('aria-pressed', String(get(id, it) === v)); g.append(b);
    });
    return g;
  }

  function draw(focus) {
    const uid = focus || (root.activeElement && root.activeElement.id);
    body.replaceChildren();
    for (const g of groups) {
      const box = el('div', 'box');
      body.append(el('h2', '', g.title));
      if (g.hint) body.append(el('div', 'hint', g.hint));
      body.append(box);
      for (const it of g.items) {
        const id = g.prefix + '/' + it.key, on = it.needs || (it.when && it.when.on), up = g.items.find((x) => x.key === on);
        const r = row(g.prefix, it, draw, false, up && up.label);
        const s = it.type === 'choice' && it.options.length <= 8 && r.querySelector('select');
        if (s) s.replaceWith(segment(s, it, id, draw));
        if (s && it.options.length > 4) r.classList.add('col');   // много вариантов: кнопки отдельной строкой под названием
        if (has(boot, id) && g.prefix !== 'shared') { const lab = r.querySelector('.lab'); if (lab) lab.classList.add('reload'); }
        box.append(r);
      }
    }
    need.hidden = !pending();
    const f = uid && root.getElementById(uid);
    if (f && !f.disabled) f.focus({ preventScroll: true });
  }

  function build() {
    host = el('div', 'kp-main'); host.id = 'kpr-settings';
    root = host.attachShadow({ mode: 'closed' });
    // события от кода, а не от человека, ничего не меняют
    for (const t of ['click', 'change', 'input', 'submit']) root.addEventListener(t, (e) => { if (!e.isTrusted) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
    const style = el('style'); style.textContent = CSS;
    const w = el('div', 'w'), h = el('h1', '', NAME), bar = el('div', 'bar'), more = el('a', 'b', 'Настройки плеера, звука и картинки');
    h.tabIndex = -1;
    more.href = R.url + '#player'; more.target = '_blank'; more.rel = 'noopener noreferrer';
    body = el('div'); need = el('div', 'need'); note = el('div', 'say'); note.setAttribute('role', 'status'); need.hidden = true;
    need.append(el('span', '', 'Часть изменений подействует после перезагрузки'), btn('b p', 'Перезагрузить', () => location.reload()));
    bar.append(note, need);
    w.append(h, el('div', 'sub', 'Kinopub: редизайн · версия ' + R.version + '. Сохраняется само.'), body, more);
    root.append(style, w, bar);
    // значения поменяли в другой вкладке или на общей странице
    for (const id in index) {
      const { it, prefix } = index[id];
      if (it.type !== 'action') R.on(prefix === 'shared' ? id.slice(7) : it.key, () => {
        const a = root.activeElement;
        if (host.isConnected && !(a && a.type === 'text' && a.value)) queueMicrotask(() => draw());
      });
    }
  }

  // открытие, «Назад», тишина и клавиши — общий код листов (sheets.js)
  R.sheets.add({
    hash: HASH, title: NAME,
    node: () => { build(); return host; },
    draw: () => draw(),
    heading: () => root.querySelector('h1'),
  });
  R.openSettings = () => R.sheets.open(HASH);

  // вход из меню под аватаркой, отдельно от родных настроек аккаунта
  function entry() {
    const a = D.querySelector('.kp-avatar'), menu = a && a.parentElement.querySelector('.dropdown-menu');
    if (!menu || menu.querySelector('[data-kpr-set]')) return;
    const li = el('li'), link = el('a', 'dropdown-item'), icon = el('i', 'bi bi-palette me-2');
    li.setAttribute('data-kpr-set', '');
    link.href = HASH; link.append(icon, NAME);
    R.sheets.link(link, HASH);
    li.append(link);
    // перед последней чертой (над «Выходом»)
    menu.insertBefore(li, [...menu.querySelectorAll(':scope > li')].filter((x) => x.querySelector(':scope > hr')).pop() || null);
  }

  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', entry, { once: true }); else entry();
})();

};

// ---------------------------------------------------------------------- модуль: light
MODULES.light = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';

  const html = document.documentElement;
  const MODES = ['auto', 'light', 'dark'];
  const ICONS = { auto: 'bi-circle-half', light: 'bi-sun', dark: 'bi-moon-stars' };
  const LABELS = { auto: 'Тема: как в системе', light: 'Тема: светлая', dark: 'Тема: тёмная' };

  let mode = GM_getValue('mode', 'auto');
  if (!MODES.includes(mode)) mode = 'auto';
  const sysDark = window.matchMedia('(prefers-color-scheme: dark)');
  let yielded = false, writes = [];
  let btn = null;  // кнопка в шапке (появится после загрузки DOM)

  // ======================================================================
  // Светлая палитра: подменяем токены сайта (--kp-*), всё остальное
  // на сайте и в моих скриптах перекрашивается само
  // ======================================================================
  const OURS = '/* kinopub-redesign: тема *∕';
  const foreign = () => [...document.querySelectorAll('style')].some((s) => s.textContent.includes('html.tl-light {') && !s.textContent.includes(OURS));
  if (foreign()) yielded = true;
  else GM_addStyle(OURS + `
    html.tl-light {
      --kp-bg: #f4f5f7;
      --kp-surface: #ffffff;
      --kp-surface-2: #f0f2f5;
      --kp-surface-3: #e4e7ec;
      --kp-line: rgba(16, 24, 40, .08);
      --kp-overlay: rgba(10, 12, 18, .55);

      --kp-text: #1c2230;
      --kp-text-2: #5a6272;
      --kp-text-3: #7b8394;

      --kp-warn: #b97c00;
      --kp-warn-rgb: 185, 124, 0;
      --kp-danger: #d63a3a;

      --kp-shadow: 0 8px 24px rgba(16, 24, 40, .07);
      --kp-select-chevron: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3e%3cpath fill='none' stroke='%235a6272' stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M2 5l6 6 6-6'/%3e%3c/svg%3e");
      --kp-select-chevron-up: url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 16 16'%3e%3cpath fill='none' stroke='%235a6272' stroke-linecap='round' stroke-linejoin='round' stroke-width='2' d='M2 11l6-6 6 6'/%3e%3c/svg%3e");
      color-scheme: light;
    }

    /* Bootstrap в светлом режиме — те же связки, что сайт делает для тёмного *∕
    html.tl-light[data-bs-theme=light] {
      --bs-body-bg: var(--kp-bg);
      --bs-body-color: var(--kp-text);
      --bs-body-font-family: var(--kp-font);
      --bs-emphasis-color: var(--kp-text);
      --bs-secondary-color: var(--kp-text-2);
      --bs-tertiary-color: var(--kp-text-3);
      --bs-secondary-bg: var(--kp-surface);
      --bs-tertiary-bg: var(--kp-surface-2);
      --bs-border-color: var(--kp-line);
      --bs-border-color-translucent: var(--kp-line);
      --bs-border-radius: var(--kp-radius-sm);
      --bs-border-radius-lg: var(--kp-radius);
      --bs-border-radius-xl: var(--kp-radius-lg);
      --bs-primary: var(--kp-accent);
      --bs-primary-rgb: var(--kp-accent-rgb);
      --bs-focus-ring-color: rgba(var(--kp-accent-rgb), .25);
    }

    /* --- места, где у сайта цвета вписаны напрямую (под тёмный фон) --- *∕
    html.tl-light .kp-item-row {
      background: #fff; border-color: rgba(16, 24, 40, .07);
      box-shadow: var(--rk-shadow-1);
    }
    html.tl-light .kp-cover,
    html.tl-light .kp-profile-avatar { box-shadow: var(--rk-shadow-1); }

    /* плашки поверх постеров и кадров остаются тёмными — текст на них светлый *∕
    html.tl-light .kp-flag:not(.kp-flag-accent):not(.kp-flag-winner),
    html.tl-light .kp-rating-pill,
    html.tl-light .kp-episode:not(.is-active) .kp-episode-num,
    html.tl-light .kp-media-dur { color: var(--rk-on-over); }
    html.tl-light .kp-item-row-rating .kp-rating-link { color: var(--rk-on-over); }

    html.tl-light .kp-cell .form-control { background: rgba(16, 24, 40, .035); }
    html.tl-light .kp-episode:hover { border-color: rgba(16, 24, 40, .16); }
    html.tl-light .kp-typeahead { box-shadow: var(--rk-shadow-3); }
    html.tl-light .kp-selection-tools .kp-iconbtn { box-shadow: var(--rk-shadow-2); color: var(--rk-on-over); }
    html.tl-light .table {
      --bs-table-striped-bg: rgba(16, 24, 40, .025);
      --bs-table-hover-bg: rgba(16, 24, 40, .045);
    }
    html.tl-light .tooltip { --bs-tooltip-bg: #1c2230; --bs-tooltip-color: #fff; }

    /* --- плавный переход при переключении (только в момент клика) --- *∕
    html.tl-anim, html.tl-anim *, html.tl-anim *::before, html.tl-anim *::after {
      transition: background-color var(--rk-t-base) ease, border-color var(--rk-t-base) ease, color var(--rk-t-base) ease, box-shadow var(--rk-t-base) ease !important;
    }

    /* --- кнопка в шапке --- *∕
    .tl-toggle { position: relative; }
    .tl-toggle .bi { transition: transform var(--rk-t-base) cubic-bezier(.2, .9, .3, 1.3); }
    .tl-toggle.tl-spin .bi { transform: rotate(-90deg) scale(.6); }
  `);

  // ======================================================================
  // Применение темы
  // ======================================================================
  const isLight = () => mode === 'light' || (mode === 'auto' && !sysDark.matches);

  // старый скрипт рядом (или кто-то ещё упорно ставит свою тему): отдаём управление, свою кнопку убираем
  function yieldTo() {
    if (yielded) return;
    yielded = true;
    watcher.disconnect();
    if (btn) { btn.remove(); btn = null; }
    html.classList.toggle('tl-light', html.getAttribute('data-bs-theme') === 'light');
    adopt();
  }
  // режим старого скрипта (подпись его кнопки) запоминаем, пока свой не выбирали: после его выключения тема не изменится
  function adopt() {
    const old = document.querySelector('.tl-toggle'), own = GM_getValue('mode', null);
    if (!old || (own !== null && own !== GM_getValue('adopted', null))) return;
    const m = MODES.find((k) => LABELS[k] === old.getAttribute('aria-label'));
    if (m && m !== own) { mode = m; GM_setValue('adopted', m); GM_setValue('mode', m); }
  }

  function apply(animate) {
    if (yielded) return;
    if (animate) {
      html.classList.add('tl-anim');
      setTimeout(() => html.classList.remove('tl-anim'), 400);
    }
    const light = isLight();
    html.classList.toggle('tl-light', light);
    html.setAttribute('data-bs-theme', light ? 'light' : 'dark');
    updateButton();
  }

  apply(false);  // сразу, до отрисовки — без вспышки тёмной темы

  // если сайт сам вернёт data-bs-theme="dark" — возвращаем как надо
  const watcher = new MutationObserver(() => {
    const want = isLight() ? 'light' : 'dark';
    if (html.getAttribute('data-bs-theme') === want) return;
    const now = performance.now();
    writes = writes.filter((t) => now - t < 2000); writes.push(now);
    if (foreign() || writes.length > 5) return yieldTo();
    html.setAttribute('data-bs-theme', want);
  });
  if (!yielded) watcher.observe(html, { attributes: true, attributeFilter: ['data-bs-theme'] });

  // в «авто» следим за macOS: мак переключился — сайт тоже
  sysDark.addEventListener('change', () => { if (mode === 'auto') apply(true); });

  function setMode(m) {
    mode = m;
    GM_setValue('mode', mode);
    R.changed();
    apply(true);
  }
  R.on('mode', (m) => { if (m !== mode) { mode = m; apply(true); } });
  R.on('themeBtn', (v) => { if (v) mountButton(); else if (btn) { btn.remove(); btn = null; } });

  // ======================================================================
  // Кнопка в шапке: авто → светлая → тёмная → авто
  // ======================================================================
  function updateButton() {
    if (!btn) return;
    const i = btn.querySelector('i');
    i.className = 'bi ' + ICONS[mode];
    btn.setAttribute('aria-label', LABELS[mode]);
  }

  function mountButton() {
    if (!yielded && foreign()) yieldTo();   // старый скрипт запустился позже нас с той же темой: наблюдатель этого не видел
    if (yielded) { setTimeout(adopt, 0); return; }
    if (!R.val('themeBtn') || document.querySelector('.tl-toggle')) return;
    const bar = document.querySelector('.kp-topbar .ms-auto');
    if (!bar) return;

    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kp-iconbtn tl-toggle';
    const i = document.createElement('i');
    btn.appendChild(i);

    btn.addEventListener('click', () => {
      btn.classList.add('tl-spin');
      setTimeout(() => {
        setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]);
        btn.classList.remove('tl-spin');
      }, 150);
    });

    let avatar = bar.querySelector('.dropdown');
    while (avatar && avatar.parentNode !== bar) avatar = avatar.parentNode;   // меню может лежать глубже
    bar.insertBefore(btn, avatar || null);
    updateButton();
  }

  document.addEventListener('kp-softnav:load', mountButton);   // шапку softnav не трогает, это на случай, если сайт её перерисовал
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountButton);
  } else {
    mountButton();
  }

  // ======================================================================
  // Меню Tampermonkey — на всякий случай
  // ======================================================================
  GM_registerMenuCommand('🌗 Тема: как в системе', () => setMode('auto'));
  GM_registerMenuCommand('☀️ Тема: светлая', () => setMode('light'));
  GM_registerMenuCommand('🌙 Тема: тёмная', () => setMode('dark'));
})();
};

// ---------------------------------------------------------------------- модуль: colors
MODULES.colors = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';

  GM_addStyle(`
/* ===== ТЁМНАЯ ===== *∕
html[data-bs-theme="dark"]:root {
  --kp-bg: #090807 !important;         /* фон страницы, шапка, меню слева *∕
  --kp-surface: #12110e !important;    /* карточки, меню, окна *∕
  --kp-surface-2: #1b1916 !important;  /* кнопки, поля *∕
  --kp-surface-3: #282520 !important;  /* наведение *∕
  --kp-line: rgba(255, 238, 208, .085) !important;
  --kp-text: #e6e2da !important;
  --kp-text-2: #a8a297 !important;
  --kp-text-3: #8b857a !important;
  --kp-overlay: rgba(0, 0, 0, .72) !important;
  --kp-shadow: 0 12px 32px rgba(0, 0, 0, .6) !important;
}
/* ===== СВЕТЛАЯ ===== *∕
html[data-bs-theme="light"]:root {
  --kp-bg: #f5f3ef !important;
  --kp-surface: #ffffff !important;
  --kp-surface-2: #ebe8e2 !important;
  --kp-surface-3: #dfdbd3 !important;
  --kp-line: rgba(40, 30, 10, .13) !important;
  --kp-text: #16140f !important;
  --kp-text-2: #565046 !important;
  --kp-text-3: #6c665b !important;
  --kp-warn: #8f5a00 !important;
  --kp-danger: #c62828 !important;
  --kp-shadow: 0 10px 28px rgba(0, 0, 0, .13) !important;
}
/* жёлтый текст на белом не читался *∕
html[data-bs-theme="light"] .kp-topbar .text-warning { color: #8f5a00 !important; }

/* ===== ОБЩЕЕ: плашки на постерах без синевы ===== *∕
.kp-rating-pill, .kp-flag:not(.kp-flag-accent) {
  background-color: var(--rk-over) !important;
}

/* ===== Кнопка «Верни обратно» (переключение на старый интерфейс) ===== *∕
a[href$="ui=1"], a[href*="ui=1&"], a[href$="ui=1#"],
a[aria-label*="старый интерфейс" i], a[aria-label*="старый дизайн" i],
a[title*="на старый" i]:has(.bi-toggle-on),
a.kp-old-ui-hidden, button.kp-old-ui-hidden, a.kp-days-hidden { display: none !important; }
`);

  // запасной путь: по тексту, в том числе для элементов, добавленных позже (меню, настройки)
  var RE = /верни\s+обратно|стар(ый|ую|ая|ого|ой)\s+(дизайн|верси|интерфейс)|на\s+старый/i;
  function sweep(root) {
    var list = (root.querySelectorAll ? root.querySelectorAll('a, button') : []);
    for (var i = 0; i < list.length; i++) {
      var e = list[i];
      if (e.classList.contains('kp-old-ui-hidden')) continue;
      var txt = (e.textContent || '').trim();
      var hay = txt.length <= 60 ? txt : '';
      if (RE.test(hay + ' ' + (e.getAttribute('aria-label') || '') + ' ' + (e.getAttribute('title') || ''))) {
        e.classList.add('kp-old-ui-hidden');
      }
    }
  }
  // бейдж «N дн.» подписки (ссылка на /donate): виден, только если осталось ≤ 30 дней
  function sweepDays(root) {
    var pills = root.querySelectorAll('a[href$="/donate"] .kp-pill');
    for (var i = 0; i < pills.length; i++) {
      var a = pills[i].closest('a');
      var m = /(\d+)\s*дн/i.exec(pills[i].textContent || '');
      if (!a || !m) continue; // не разобрали: оставляем как есть
      a.classList.toggle('kp-days-hidden', parseInt(m[1], 10) > 30);
    }
  }
  function sweepAll() { sweep(document); sweepDays(document); }
  var pending = false;
  function schedule() {
    if (pending) return;
    pending = true;
    setTimeout(function () { pending = false; sweepAll(); }, 150);
  }
  // плеер меняет свою разметку несколько раз в секунду весь фильм: такие изменения нам не нужны
  function inPlayer(r) {
    var el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
    return !!(el && el.closest('.up-root, .kp-player'));
  }
  new MutationObserver(function (records) {
    if (!pending && !records.every(inPlayer)) schedule();
  }).observe(document, { childList: true, characterData: true, subtree: true });
  document.addEventListener('DOMContentLoaded', sweepAll);
})();
};

// ---------------------------------------------------------------------- модуль: polish
MODULES.polish = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
// Стили вставляются раньше CSS сайта, поэтому у каждого правила в начале html: иначе при равном весе победит сайт.
(function () {
  'use strict';
  GM_addStyle(`
    /* --- плашки под названием: спокойный тон без рамок; важное (4K, HDR, AC3) темнее и жирнее, а не цветом --- *∕
    html .kp-chips { gap: var(--rk-s-6); }
    html .kp-chip {
      height: 26px; padding: 0 10px; border: 0; border-radius: var(--kp-radius-xs);
      background: color-mix(in srgb, var(--kp-text) 8%, transparent);
      color: var(--kp-text-2); font-size: var(--rk-fs-sm); font-weight: var(--rk-fw-medium); line-height: 1; font-variant-numeric: tabular-nums;
    }
    html .kp-chip.kp-chip-accent { color: var(--kp-text); font-weight: var(--rk-fw-bold); }
    html a.kp-chip:hover { background: color-mix(in srgb, var(--kp-text) 14%, transparent); color: var(--kp-text); }

    /* --- фокус с клавиатуры: одна рамка цвета сайта вместо синей браузерной --- *∕
    /* блоки названы поимённо, чтобы правило не касалось плеера: он меняет разметку всё время, пока идёт фильм *∕
    html :is(.kp-topbar, .kp-sidebar, .kp-tabbar, .kp-page-head, .kp-seasons, .kp-tabs, .kp-dl, .kp-strip, .kp-grid, .kp-episode-grid, .kp-item-rows, .kp-section-title, .kp-cats-side) :is(a, button):focus-visible:not(.btn) { outline: 2px solid var(--kp-accent); outline-offset: 2px; }
    html .kp-sidebar .kp-nav-link:focus-visible, html .dropdown-item:focus-visible, html .nav-tabs .nav-link:focus-visible, html .kp-cats-side .nav-link:focus-visible { outline-offset: -2px; }

    /* --- вкладки: подчёркивание вместо «папок» --- *∕
    html .nav-tabs { gap: var(--rk-s-24); border-bottom: 1px solid var(--kp-line); }
    html .nav-tabs .nav-link { margin: 0 0 -1px; padding: 10px 0; border: 0; border-radius: 0; background: none; color: var(--kp-text-2); font-weight: var(--rk-fw-medium); }
    html .nav-tabs .nav-link:hover { color: var(--kp-text); }
    html .nav-tabs .nav-link.active { background: none; color: var(--kp-text); box-shadow: inset 0 -2px 0 var(--kp-accent); }

    /* --- страница фильма: линия и заголовок как в остальных разделах, «Добавить» без яркой рамки --- *∕
    html .kp-main hr:not(.dropdown-divider) { border-top: 1px solid var(--kp-line); opacity: 1; }
    /* без :has() по странице с плеером: с ним браузер пересчитывал лишние стили при каждом изменении внутри плеера *∕
    html .kp-main hr + .lead { font-size: var(--rk-fs-xl); font-weight: var(--rk-fw-bold); line-height: 1.2; }
    html .kp-dl .btn-outline-primary { --bs-btn-border-color: transparent; --bs-btn-bg: rgba(var(--kp-accent-rgb), .1); --bs-btn-hover-border-color: transparent; --bs-btn-border-radius: var(--kp-radius-xs); }

    /* --- выпадающие меню: пункт внутри скруглённой панели сам скруглён --- *∕
    html .dropdown-menu { --bs-dropdown-padding-x: 6px; --bs-dropdown-padding-y: 6px; --bs-dropdown-item-padding-x: 10px; --bs-dropdown-divider-margin-y: 6px; --bs-dropdown-link-active-bg: rgba(var(--kp-accent-rgb), .12); --bs-dropdown-link-active-color: var(--kp-text); }
    html .dropdown-item { border-radius: var(--kp-radius-sm); }
    html .dropdown-item.active { font-weight: var(--rk-fw-medium); }

    /* --- сообщение сайта: в палитре сайта, а не голубое из Bootstrap --- *∕
    html .alert-info { --bs-alert-bg: rgba(var(--kp-accent-rgb), .1); --bs-alert-border-color: transparent; --bs-alert-color: var(--kp-text); --bs-alert-link-color: var(--kp-accent); }

    /* --- одна высота и одно скругление у соседей в шапке страницы и у страниц --- *∕
    html .kp-segment { border-radius: var(--kp-radius-sm); --bs-nav-pills-border-radius: var(--rk-r-xs); --bs-nav-pills-link-active-bg: var(--kpr-on-bg); --bs-nav-pills-link-active-color: var(--kpr-on-fg); }
    html .kp-filter-toggle { --bs-btn-border-radius: var(--kp-radius-sm); }
    html .pagination { --bs-pagination-border-radius: var(--kp-radius-sm); }

    /* --- лента серий: рамка текущей не срезается, погашенная стрелка не висит поверх первой карточки --- *∕
    html .kp-strip:not(.kp-strip--posters) > .kp-strip-track { padding-block: 3px; margin-block: -3px; }
    html .kp-strip-arrow[disabled] { opacity: 0; }   /* элемент остаётся: иначе двойной клик по стрелке попадёт в карточку под ней *∕
    html .kp-episode .kp-watched { color: #fff; }   /* зелёная галочка на тёмном круге в светлой теме не читалась *∕
    html .kp-strip-track > .kp-episode .kp-watched { display: none; }   /* в ленте сезона то же говорит уголок *∕

    /* --- название под постером: одна строка, карточки в ряду одной высоты; целиком — в подсказке при наведении на него --- *∕
    html .kp-poster .kp-poster-title { display: block; white-space: nowrap; text-overflow: ellipsis; }

    /* --- поиск и папки закладок: длинное название в две строки, переключатель и корзина на его линии --- *∕
    html .kp-item-row.tr-row .kp-item-row-title { flex-wrap: wrap; align-items: center; gap: var(--rk-s-4) var(--kp-space-2); }
    html .kp-item-row.tr-row .kp-item-row-name { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; white-space: normal; }
    html .kp-item-row.tr-row :is(.kp-item-row-check, .kp-item-row-actions) { margin: -12px -8px 0 calc(-1 * var(--kp-space-2)); }

    /* --- поиск в шапке: в покое незаметный и узкий, при фокусе растёт вправо --- *∕
    html .kp-topbar .kp-search :is(.form-control, .kp-search-btn) { border-radius: var(--kp-radius-sm); }
    /* только сетка шапки (от 992px): там правые кнопки стоят в своей колонке и не сдвигаются; уже поле и так делит строку с кнопками *∕
    @media (min-width: 992px) {
      /* поле сдвинуто влево на отступ значка внутри кнопки: сама лупа стоит на одной линии с названием и не двигается,
         а фон при наведении и фокусе проявляется вокруг неё *∕
      html .kp-topbar .kp-search { left: calc((1.05rem - var(--kp-tap)) / 2); max-width: 210px; transition: max-width var(--rk-t-fast) ease; }
      /* правый отступ меньше: иначе подсказка «Название или имя...» обрезается в 210px *∕
      html .kp-topbar .kp-search .form-control { padding-right: var(--kp-space-2); background-color: transparent; transition: background-color var(--rk-t-fast) ease; }
      html .kp-topbar .kp-search .form-control::placeholder, html .kp-topbar .kp-search .kp-search-btn { color: var(--kp-text-3); }
      html .kp-topbar .kp-search:hover .form-control { background-color: color-mix(in srgb, var(--kp-text) 5%, transparent); }
      /* развёрнуто и в обычном виде, пока фокус где-то в форме (поле, лупа, очистка, подсказка) или в поле остался текст;
         без текста подсказки не открываются *∕
      html .kp-topbar .kp-search:is(:focus-within, :has(.form-control:not(:placeholder-shown))) { max-width: 560px; }
      html .kp-topbar .kp-search:is(:focus-within, :has(.form-control:not(:placeholder-shown))) .form-control { background-color: var(--kp-bg); }
      html .kp-topbar .kp-search:is(:focus-within, :has(.form-control:not(:placeholder-shown))) .form-control::placeholder,
      html .kp-topbar .kp-search:is(:focus-within, :has(.form-control:not(:placeholder-shown))) .kp-search-btn { color: var(--kp-text-2); }
    }
    @media (prefers-reduced-motion: reduce) { html .kp-topbar .kp-search, html .kp-topbar .kp-search .form-control { transition: none; } }

    /* --- корзина в рядах списков и крестик на карточке серии: тихая круглая кнопка, красная только под курсором; на сенсорном 44px --- *∕
    /* color с !important: у кнопки сайта класс text-body-secondary, он сам с !important *∕
    html :is(.kp-item-row-actions .kp-iconbtn, .kp-iconbtn:is(.kp-episode-action, [data-kp-history-delete], [data-kp-fav-del], [data-kp-sel-del], [data-kp-notification-delete], [data-kp-wish-delete])) {
      border-radius: 50%; font-size: var(--rk-fs-lg); color: var(--kp-text-3) !important; transition: opacity var(--rk-t-fast) ease, color var(--rk-t-fast) ease, background-color var(--rk-t-fast) ease;
    }
    html :is(.kp-item-row-actions .kp-iconbtn, .kp-iconbtn:is(.kp-episode-action, [data-kp-history-delete], [data-kp-fav-del], [data-kp-sel-del], [data-kp-notification-delete], [data-kp-wish-delete])):is(:hover, :focus-visible) {
      color: var(--kp-danger) !important; background: color-mix(in srgb, var(--kp-danger) 14%, transparent);
    }
    html .kp-item-row .kp-item-row-actions { margin: -12px -8px 0 calc(-1 * var(--kp-space-2)); }
    @media (hover: hover) and (pointer: fine) {
      html :is(.kp-item-row-actions .kp-iconbtn, .kp-iconbtn:is(.kp-episode-action, [data-kp-history-delete], [data-kp-fav-del], [data-kp-sel-del], [data-kp-notification-delete], [data-kp-wish-delete])) { width: 32px; height: 32px; }
      /* по внутреннему отступу карточки, середина кнопки на первой строке названия *∕
      html .kp-item-row .kp-item-row-actions { margin: -5px 0 0 calc(-1 * var(--kp-space-2)); }
      html .kp-item-row.tr-row .kp-item-row-actions { margin: -6px 0 0 calc(-1 * var(--kp-space-2)); }
      html .kp-episode .kp-episode-action { right: var(--kp-space-1); bottom: var(--kp-space-1); }
      html :is(.kp-item-row, .kp-episode) :is(.kp-item-row-actions .kp-iconbtn, .kp-iconbtn:is(.kp-episode-action, [data-kp-history-delete])) { opacity: .4; }
      html :is(.kp-item-row, .kp-episode):is(:hover, :focus-within) :is(.kp-item-row-actions .kp-iconbtn, .kp-iconbtn:is(.kp-episode-action, [data-kp-history-delete])) { opacity: 1; }
    }

    /* --- кнопки поверх обложек папок и подборок: вид как у «убрать» на постере --- *∕
    html main#content .kp-selection-tools { top: 4px; left: 4px; }   /* в углу картинки, отступ как у плашек *∕
    html main#content .kp-selection-tools .kp-iconbtn {
      position: relative; width: 30px; height: 30px; background: var(--rk-over); box-shadow: none; color: var(--rk-on-over); font-size: var(--rk-fs-md); transition: opacity var(--rk-t-fast) ease, background-color var(--rk-t-fast) ease;
    }
    html main#content .kp-selection-tools .kp-iconbtn:is(:hover, :focus-visible) { background: var(--rk-over-hi); color: #fff; }
    html main#content .kp-selection-tools .kp-iconbtn[data-method]:is(:hover, :focus-visible) { background: color-mix(in srgb, var(--kp-danger) 55%, var(--rk-over-hi)); }
    @media (hover: hover) {
      html main#content .kp-selection-tools .kp-iconbtn { opacity: 0; }
      html main#content .kp-selection:is(:hover, :focus-within) .kp-selection-tools .kp-iconbtn,
      html main#content .kp-selection-tools .kp-iconbtn:focus-visible { opacity: 1; }
    }
    /* сенсорный экран: кнопки видны всегда, цель под палец 44px при том же круге 30px *∕
    @media (hover: none) {
      html main#content .kp-selection-tools { gap: var(--rk-s-12); }
      html main#content .kp-selection-tools .kp-iconbtn::after { content: ""; position: absolute; inset: -7px; }
    }
  `);

  // --- пункт меню не гаснет на соседних вкладках: сайт и softnav подсвечивают только точный адрес ---
  const NAVS = ['.kp-sidebar a.kp-nav-link[href]', 'nav.kp-tabbar a.kp-tab[href]'];
  const trim = (p) => p.replace(/\/+$/, '') || '/';
  const family = (p) => {
    if (/^\/(popular|new|hot)$/.test(p)) return '/popular';
    if (p === '/3d') return '/movie';
    const m = /^\/(history|selection|kinoblog|watchlist)(\/|$)/.exec(p);   // в закладках сервер подсвечивает сам
    return m ? '/' + m[1] : p;
  };
  // в меню есть и чужие сайты (их путь тоже «/»), и наши пункты с «#»: это не страницы раздела
  const linkPath = (a) => {
    const u = new URL(a.getAttribute('href'), location.href);
    return u.origin === location.origin && !u.hash ? trim(u.pathname) : '';
  };
  // data-kpr-nav = подсветили мы; подсвеченный сервером пункт не трогаем
  const off = (a) => { a.classList.remove('active'); a.removeAttribute('aria-current'); a.removeAttribute('data-kpr-nav'); };
  function lightNav() {
    const here = trim(location.pathname), want = family(here);
    for (const sel of NAVS) {
      const links = [...document.querySelectorAll(sel)];
      let pick = null;
      if (!links.some((a) => a.classList.contains('active') && !a.hasAttribute('data-kpr-nav'))) {
        const kin = links.filter((a) => family(linkPath(a)) === want);
        pick = kin.find((a) => linkPath(a) === here) || kin[0];
      }
      for (const a of links) if (a !== pick && a.hasAttribute('data-kpr-nav')) off(a);
      if (pick && !pick.classList.contains('active')) { pick.classList.add('active'); pick.setAttribute('aria-current', 'page'); pick.setAttribute('data-kpr-nav', ''); }
    }
  }

  // корзины без подписи получают её (подсказку рисует сам сайт); без наблюдателя: при загрузке, переходе и наведении
  const LABELS = [['data-kp-history-delete', 'Убрать из истории'], ['data-kp-sel-del', 'Убрать из подборки']];   // у корзины в закладках подпись есть у сайта
  const DEL = LABELS.map(([at]) => '[' + at + ']').join();
  function label(el) {
    if (el.textContent.trim() || ['title', 'aria-label', 'data-bs-original-title'].some((n) => el.hasAttribute(n))) return;
    const text = LABELS.find(([at]) => el.hasAttribute(at))[1];
    el.title = text;
    el.setAttribute('aria-label', text);
  }
  const labelAll = () => { for (const el of document.querySelectorAll(DEL)) label(el); };
  const labelAt = (e) => { const el = e.target.closest && e.target.closest(DEL); if (el) label(el); };
  document.addEventListener('pointerover', labelAt, { capture: true, passive: true });
  document.addEventListener('focusin', labelAt, true);

  // пока страница разбирается, меню подсвечивается сразу по мере появления (до первой отрисовки); потом наблюдатель выключен
  const ready = () => { lightNav(); labelAll(); };
  if (document.readyState === 'loading') {
    const mo = new MutationObserver(lightNav);
    mo.observe(document, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', () => { mo.disconnect(); ready(); }, { once: true });
  } else ready();
  // мягкий переход: свою подсветку снимаем до того, как softnav перенесёт серверную, и ставим в той же задаче после него
  document.addEventListener('kp-softnav:before', () => { for (const a of document.querySelectorAll('a[data-kpr-nav]')) off(a); });
  document.addEventListener('kp-softnav:load', ready);

  // Мягкий переход оставляет меню на месте, и пункт после клика мышью держит фокус: первая же клавиша (Shift, стрелка, Esc)
  // зажигала на нём рамку. После клика мышью фокус снимаем; у нажатия с клавиатуры detail = 0, там он остаётся.
  window.addEventListener('click', (e) => {
    if (!e.detail || !e.target.closest) return;
    const el = e.target.closest(':is(.kp-sidebar, .kp-tabbar) :is(a, button), .tl-toggle');
    if (el && el === document.activeElement) el.blur();
  });
})();

};

// ---------------------------------------------------------------------- модуль: pager
MODULES.pager = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';
  const NEAR = 2;
  const pageOf = (href) => { const n = parseInt(new URL(href, location.href).searchParams.get('page'), 10); return n > 0 ? n : 0; };
  GM_addStyle(`.kpr-page-go { width: 5.5em; min-height: var(--kp-tap); padding: 0 8px; border: 1px solid var(--kp-accent); border-radius: var(--bs-pagination-border-radius); background: var(--kp-surface); color: var(--kp-text); font-weight: var(--rk-fw-medium); text-align: center; }
    .pagination button.page-link { cursor: pointer; }`);

  function draw(list) {
    const items = [...list.children], arrow = (li) => li.matches('.first, .prev, .next, .last');
    const sample = list.querySelector('a[href*="page="]');
    if (!sample || list.dataset.kprPager) return;
    const numbers = items.filter((li) => !arrow(li));
    const active = numbers.find((li) => li.classList.contains('active'));
    const cur = pageOf(location.href) || (active && parseInt(active.textContent, 10)) || 1;
    const total = Math.max(cur, ...[...list.querySelectorAll('.page-item:not(.disabled) > a[href*="page="]')].map((a) => pageOf(a.href)), ...numbers.map((li) => parseInt(li.textContent, 10) || 0));
    const href = (n) => { const u = new URL(sample.href); u.searchParams.set('page', n); return u.pathname + u.search; };

    const item = (child, on) => { const li = document.createElement('li'); li.className = 'page-item' + (on ? ' active' : ''); if (on) li.setAttribute('aria-current', 'page'); li.append(child); return li; };
    const link = (n) => { const a = document.createElement('a'); a.className = 'page-link'; a.href = href(n); a.textContent = n; return a; };
    const gap = () => {
      const b = document.createElement('button');
      b.type = 'button'; b.className = 'page-link'; b.textContent = '…'; b.title = 'Перейти на страницу…'; b.setAttribute('aria-label', b.title);
      b.addEventListener('click', () => {
        const f = document.createElement('input');
        f.className = 'kpr-page-go'; f.inputMode = 'numeric'; f.placeholder = '1–' + total; f.setAttribute('aria-label', 'Номер страницы');
        // снятие поля само вызывает blur, поэтому сначала отписываемся
        const swap = (node) => { f.removeEventListener('blur', back); f.replaceWith(node); };
        const back = () => swap(b);
        f.addEventListener('blur', back);
        f.addEventListener('keydown', (e) => {
          if (e.key === 'Escape') { back(); return; }
          const n = Math.min(total, parseInt(f.value, 10));
          if (e.key !== 'Enter' || !(n > 0)) return;
          e.preventDefault();
          const a = link(n);
          swap(a);
          a.click();
        });
        b.replaceWith(f);
        f.focus();
      });
      return b;
    };

    const show = [];
    for (let n = 1; n <= total; n++) if (n === 1 || n === total || Math.abs(n - cur) <= NEAR) show.push(n);
    const out = [];
    show.forEach((n, i) => { if (i && n - show[i - 1] > 1) out.push(item(gap())); out.push(item(link(n), n === cur)); });
    const end = items.find((li) => li.matches('.next, .last')) || null;
    for (const li of numbers) li.remove();
    for (const li of out) list.insertBefore(li, end);
    list.dataset.kprPager = '1';
  }
  const all = () => { for (const list of document.querySelectorAll('main#content .pagination')) draw(list); };
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', all, { once: true }); else all();
  document.addEventListener('kp-softnav:load', all);
})();

};

// ---------------------------------------------------------------------- модуль: accent
MODULES.accent = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';
  const GOLD = '#d9ae62', ON_GOLD = '#17120a';
  const theme = (accent, rgb, hover, active, on) => `--kp-accent: ${accent} !important; --kp-accent-rgb: ${rgb} !important;
      --kp-accent-hover: ${hover} !important; --kp-accent-active: ${active} !important; --kp-on-accent: ${on} !important;
      --kp-accent-2: ${accent} !important; --kp-accent-2-rgb: ${rgb} !important; --kp-accent-2-hover: ${hover} !important;
      --bs-link-color: ${accent} !important; --bs-link-color-rgb: ${rgb} !important; --bs-link-hover-color: ${hover} !important; --bs-primary: ${accent} !important; --bs-primary-rgb: ${rgb} !important;`;
  // значки Bootstrap вшиты картинками, цвет переменной им не передать
  const icon = (body) => `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='${body}%3c/svg%3e")`;
  const dot = (r, c) => icon(`-4 -4 8 8'%3e%3ccircle r='${r}' fill='%23${c.slice(1)}'/%3e`);
  GM_addStyle(`
    html:root:root { ${theme(GOLD, '217, 174, 98', '#e8c27c', '#c4994e', ON_GOLD)} --kpr-gold: ${GOLD}; --kpr-on-gold: ${ON_GOLD}; }
    html:root:root[data-bs-theme="light"] { ${theme('#7a5410', '122, 84, 16', '#5f400a', '#4d3408', '#ffffff')} --kpr-on-bg: color-mix(in srgb, ${GOLD} 30%, var(--kp-surface)); }

    /* заливки: светлое золото и тёмные буквы в обеих темах *∕
    html .btn-primary {
      --bs-btn-bg: ${GOLD}; --bs-btn-border-color: ${GOLD}; --bs-btn-color: ${ON_GOLD}; --bs-btn-disabled-bg: ${GOLD}; --bs-btn-disabled-border-color: ${GOLD}; --bs-btn-disabled-color: ${ON_GOLD};
      --bs-btn-hover-bg: #e8c27c; --bs-btn-hover-border-color: #e8c27c; --bs-btn-hover-color: ${ON_GOLD}; --bs-btn-active-bg: #c4994e; --bs-btn-active-border-color: #c4994e; --bs-btn-active-color: ${ON_GOLD};
    }
    html :is(.kp-badge, .kp-flag-accent) { background: ${GOLD}; color: ${ON_GOLD}; }
    html ::selection { background: ${GOLD}; color: ${ON_GOLD}; }
    /* поверх картинки: одинаково в обеих темах *∕
    html:root :is(.kp-watched, .kp-rating-pill .kp-mark-kw) { color: ${GOLD}; }
    html:root .kp-episode .kp-watched { background: ${GOLD}; color: ${ON_GOLD}; }

    /* то, что Bootstrap и браузер красят своим синим, а сайт не перекрыл *∕
    html { accent-color: var(--kp-accent); }
    html .nav-link:focus-visible, html .btn-close:focus { box-shadow: 0 0 0 .25rem rgba(var(--kp-accent-rgb), .25); }
    html .btn-link { --bs-btn-focus-shadow-rgb: var(--kp-accent-rgb); }
    html .progress, html .progress-stacked { --bs-progress-bar-bg: var(--kp-accent); }
    html .form-check-input[type=checkbox]:indeterminate { background-color: var(--kp-accent); border-color: var(--kp-accent); }
    html .form-switch .form-check-input:focus:not(:checked) { --bs-form-switch-bg: ${dot(3, '#8a8478')}; }
    html :is(.kp-list-card, .kp-comment, .kp-post-body, .kp-auth-card, .alert, .table, .tab-content) a:not(.btn):focus-visible { outline: 2px solid var(--kp-accent); outline-offset: 2px; }
    /* белые галочка и точка на светлом золоте не видны *∕
    html[data-bs-theme="dark"] .form-check-input:checked[type=checkbox] { --bs-form-check-bg-image: ${icon(`0 0 20 20'%3e%3cpath fill='none' stroke='%23${ON_GOLD.slice(1)}' stroke-linecap='round' stroke-linejoin='round' stroke-width='3' d='m6 10 3 3 6-6'/%3e`)}; }
    html[data-bs-theme="dark"] .form-check-input:checked[type=radio] { --bs-form-check-bg-image: ${dot(2, ON_GOLD)}; }
    html[data-bs-theme="dark"] .form-switch .form-check-input:checked { --bs-form-switch-bg: ${dot(3, ON_GOLD)}; }
  `);

  const paintPlayer = () => {
    const s = document.documentElement.style, on = R.val('paintPlayer');
    for (const [k, v] of [['--kpr-player-accent', GOLD], ['--kpr-player-on-accent', ON_GOLD]]) if (on) s.setProperty(k, v); else s.removeProperty(k);
  };
  R.on('paintPlayer', paintPlayer);
  paintPlayer();
})();

};

// ---------------------------------------------------------------------- модуль: sidebar
MODULES.sidebar = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';

  const RAIL = 56;          // px — ширина свёрнутого меню (только иконки)
  const OPEN = 208;         // px — ширина раскрытого (у сайта было 248)
  const HOVER_DELAY = 80;   // мс — задержка перед раскрытием при наведении
  const LEAVE_DELAY = 200;  // мс — задержка перед сворачиванием (курсор чуть соскочил — не закрывается)
  const ANIM = 220;         // мс — длительность раскрытия/сворачивания
  const ROW_MIN = 420;      // px — минимальная ширина карточки в закладках/поиске (влезает 3 в ряд)
  const GUTTER = 12;        // px — зазор между полоской и текстом страницы (текст не уходит под полоску)

  const html = document.documentElement;
  let animTimer = null;
  const setPinned = (v) => {
    GM_setValue('pinned', v);
    if (typeof R !== 'undefined' && R.changed) R.changed();
    // анимация сдвига страницы — только при переключении кнопкой, не при загрузке
    html.classList.add('ks-anim');
    clearTimeout(animTimer);
    animTimer = setTimeout(() => html.classList.remove('ks-anim'), ANIM + 100);
    html.classList.toggle('ks-pinned', v);
    updateBtn();
  };

  // режим «полупрозрачная полоска поверх контента» (по умолчанию вкл), ключ GM `overlay`
  const setOverlay = (v) => {
    GM_setValue('overlay', v);
    if (typeof R !== 'undefined' && R.changed) R.changed();
    html.classList.add('ks-anim');
    clearTimeout(animTimer);
    animTimer = setTimeout(() => html.classList.remove('ks-anim'), ANIM + 100);
    html.classList.toggle('ks-ov', v);
    regOverlayCmd();
  };

  html.classList.add('ks-on');
  html.classList.toggle('ks-pinned', GM_getValue('pinned', false));
  html.classList.toggle('ks-ov', GM_getValue('overlay', true) !== false);

  GM_addStyle(`
    @media (min-width: 992px) {
      html.ks-on { --kp-sidebar-w: ${RAIL}px; }
      html.ks-on.ks-pinned { --kp-sidebar-w: ${OPEN}px; }

      /* --- шапка: логотип по ширине полоски --- *∕
      /* ссылка логотипа 44px (--kp-tap), значок 28px: ссылка по центру полоски, значок прижат к левому краю своего поля,
         поэтому стоит на месте и в узком, и в закреплённом меню *∕
      html.ks-on .kp-topbar .kp-brand { justify-content: flex-start; margin-left: ${(RAIL - 44) / 2}px; padding-left: ${(44 - 28) / 2}px; }
      html.ks-on:not(.ks-pinned) .kp-topbar .kp-brand span { display: none; }
      html.ks-anim .kp-topbar > .container-fluid { transition: grid-template-columns ${ANIM}ms ease; }
      html.ks-anim .kp-main { transition: margin-left ${ANIM}ms ease; }

      /* --- само меню --- *∕
      /* фон и граница — на самом меню, а внутренности всегда полной ширины и просто обрезаются:
         так сворачивание плавное, а не «щёлк» *∕
      html.ks-on .kp-sidebar {
        width: var(--kp-sidebar-w);
        overflow-x: hidden; overflow-y: auto;
        background: var(--kp-bg) !important;
        border-right: 0;
        transition: width ${ANIM}ms cubic-bezier(.4, 0, .2, 1) ${LEAVE_DELAY}ms,
                    box-shadow ${ANIM}ms ease ${LEAVE_DELAY}ms;
      }
      html.ks-on:not(.ks-pinned) .kp-sidebar:hover {
        width: ${OPEN}px;
        transition-delay: ${HOVER_DELAY}ms;
        box-shadow: 8px 0 24px rgba(0, 0, 0, .28);
      }
      html.ks-on.ks-pinned .kp-sidebar { transition: none; }
      html.ks-on.ks-anim .kp-sidebar { transition: width ${ANIM}ms ease; }
      html.ks-on .kp-nav { background: transparent; }

      /* пока страница грузится — никаких анимаций (иначе меню раскрывается и схлопывается при загрузке) *∕
      html.ks-on:not(.ks-ready) .kp-sidebar,
      html.ks-on:not(.ks-ready) .kp-sidebar *,
      html.ks-on:not(.ks-ready) .kp-sidebar *::after { transition: none !important; }

      /* пункты сужаются вместе с меню: подсветка текущего раздела — аккуратная плашка, а не обрезок;
         иконки стоят на месте, текст просто проявляется *∕
      html.ks-on .kp-nav-link { overflow: hidden; padding-left: ${(RAIL - 16 - 20) / 2}px; padding-right: ${(RAIL - 16 - 20) / 2}px; }
      html.ks-on .kp-nav-link span { flex: 1 1 auto; text-overflow: clip; }
      html.ks-on .kp-nav-link .kp-badge { flex: none; }
      html.ks-on .kp-nav-link span,
      html.ks-on .kp-nav-link .kp-badge { transition: opacity ${ANIM}ms ease ${LEAVE_DELAY}ms; }
      html.ks-on .kp-nav-title { transition: color ${ANIM}ms ease ${LEAVE_DELAY}ms; }
      html.ks-on .kp-sidebar:hover .kp-nav-link span,
      html.ks-on .kp-sidebar:hover .kp-nav-link .kp-badge,
      html.ks-on .kp-sidebar:hover .kp-nav-title,
      html.ks-on .kp-sidebar:hover .kp-nav-title::after,
      html.ks-on .kp-sidebar:hover .kp-nav-link::after { transition-delay: ${HOVER_DELAY}ms; }
      html.ks-on .kp-nav-title { position: relative; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }

      html.ks-on:not(.ks-pinned) .kp-sidebar:not(:hover) .kp-nav-link span,
      html.ks-on:not(.ks-pinned) .kp-sidebar:not(:hover) .kp-nav-link .kp-badge { opacity: 0; }
      html.ks-on:not(.ks-pinned) .kp-sidebar:not(:hover) .kp-nav-title { color: transparent; }   /* не opacity: она прятала и черту ::after *∕

      /* в свёрнутом виде вместо заголовков разделов — тонкая черта *∕
      html.ks-on .kp-nav-title::after {
        content: ""; position: absolute; left: 12px; right: 12px; bottom: 8px;
        border-top: 1px solid var(--kp-line); opacity: 0; transition: opacity ${ANIM}ms ease ${LEAVE_DELAY}ms;
      }
      html.ks-on:not(.ks-pinned) .kp-sidebar:not(:hover) .kp-nav-title::after { opacity: 1; }
      html.ks-on .kp-nav > .kp-nav-title:first-child::after { display: none; }

      /* у «Я смотрю» в свёрнутом — точка вместо числа *∕
      html.ks-on .kp-nav-link { position: relative; }
      html.ks-on .kp-nav-link:has(.kp-badge)::after {
        content: ""; position: absolute; top: 7px; left: ${(RAIL - 16 - 20) / 2 + 17}px;
        width: 7px; height: 7px; border-radius: 50%; background: var(--kp-accent);
        opacity: 0; transition: opacity ${ANIM}ms ease ${LEAVE_DELAY}ms;
      }
      html.ks-on:not(.ks-pinned) .kp-sidebar:not(:hover) .kp-nav-link:has(.kp-badge)::after { opacity: 1; }

      /* --- кнопка «держать открытым» внизу меню — обычный пункт меню под чертой --- *∕
      .ks-pin-wrap {
        position: sticky; bottom: 0; z-index: 1;
        margin: auto calc(-1 * var(--kp-space-2)) calc(-1 * var(--kp-space-2));
        padding: var(--kp-space-2);
        background: var(--kp-bg);   /* пункты не просвечивают сквозь кнопку *∕
      }
      .ks-pin { width: 100%; border: 0; background: none; font: inherit; font-size: var(--rk-fs-md); text-align: left; }

      /* --- «поверх контента»: свёрнутая полоска полупрозрачная и не занимает место (закреплённое меню — как раньше) ---
         цвета берутся из токенов сайта (--kp-surface), поэтому светлая и тёмная темы (kinopub-colors, kinopub-light-theme)
         работают сами *∕
      @supports (background: color-mix(in srgb, red 50%, transparent)) {
        html.ks-on.ks-ov:not(.ks-pinned) .kp-sidebar {
          background: transparent !important;
          transition: width ${ANIM}ms cubic-bezier(.4, 0, .2, 1) ${LEAVE_DELAY}ms,
                      box-shadow ${ANIM}ms ease ${LEAVE_DELAY}ms,
                      background-color 170ms ease ${LEAVE_DELAY}ms;
        }
        /* наведение: сразу непрозрачная (без задержки), меню выдвигается как обычно *∕
        html.ks-on.ks-ov:not(.ks-pinned) .kp-sidebar:hover {
          background: var(--kp-bg) !important;
          transition: width ${ANIM}ms cubic-bezier(.4, 0, .2, 1) ${HOVER_DELAY}ms,
                      box-shadow ${ANIM}ms ease ${HOVER_DELAY}ms,
                      background-color 150ms ease 0ms;
        }
        html.ks-on.ks-ov.ks-anim:not(.ks-pinned) .kp-sidebar {
          transition: width ${ANIM}ms ease, background-color 170ms ease;
        }
        html.ks-on.ks-ov .kp-nav-link .bi { transition: opacity var(--rk-t-fast) ease; }
        html.ks-on.ks-ov:not(.ks-pinned) .kp-sidebar:not(:hover) .kp-nav-link .bi { opacity: .7; }
        html.ks-on.ks-ov:not(.ks-pinned) .kp-sidebar:not(:hover) .kp-nav-link.active .bi { opacity: .85; }

        /* страница начинается от левого края окна: полоска лежит поверх, место под неё не резервируется. Левый отступ
           контента — только ${GUTTER}px от полоски, чтобы под ней не оказались заголовки, кнопки и подписи постеров
           первого столбца (проверено на стенде: если пустить сетку постеров под полоску, подписи первого столбца режутся) *∕
        html.ks-on.ks-ov:not(.ks-pinned) .kp-main { margin-left: 0; padding-left: ${RAIL + GUTTER}px; }
        /* поиск в шапке встаёт ровно над текстом страницы *∕
        html.ks-on.ks-ov:not(.ks-pinned) .kp-topbar .kp-search { margin-left: calc(${GUTTER}px - var(--kp-space-2)); }
        html.ks-anim .kp-main { transition: margin-left ${ANIM}ms ease, padding-left ${ANIM}ms ease; }
      }

      /* --- закладки и поиск: сколько влезет, а не жёстко 2 --- *∕
      html.ks-on .kp-item-rows { grid-template-columns: repeat(auto-fill, minmax(${ROW_MIN}px, 1fr)); }
    }
    @media (max-width: 991.98px) { .ks-pin-wrap { display: none !important; } }
  `);

  // ======================================================================
  // Кнопка внизу меню
  // ======================================================================
  let btn = null;

  function updateBtn() {
    if (!btn) return;
    const pinned = html.classList.contains('ks-pinned');
    btn.querySelector('i').className = 'bi ' + (pinned ? 'bi-layout-sidebar-inset' : 'bi-layout-sidebar');
    btn.querySelector('span').textContent = pinned ? 'Сворачивать' : 'Держать открытым';
    btn.title = (pinned ? 'Сворачивать меню' : 'Держать меню открытым') + ' (⌘B / Ctrl+B)';
  }

  function mount() {
    const nav = document.querySelector('.kp-sidebar .kp-nav');
    if (!nav || nav.querySelector('.ks-pin')) return;
    const wrap = document.createElement('div');
    wrap.className = 'ks-pin-wrap';
    btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'kp-nav-link ks-pin';
    btn.append(document.createElement('i'), document.createElement('span'));
    btn.addEventListener('click', () => setPinned(!html.classList.contains('ks-pinned')));
    wrap.appendChild(btn);
    nav.appendChild(wrap);
    updateBtn();
    // анимации включаем, только когда всё уже встало на место
    requestAnimationFrame(() => requestAnimationFrame(() => html.classList.add('ks-ready')));
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
  else mount();

  // ======================================================================
  // Cmd/Ctrl+B — как в VS Code
  // ======================================================================
  document.addEventListener('keydown', (e) => {
    if (e.code !== 'KeyB' || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey) return;
    const t = e.target;
    if (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) return;
    e.preventDefault();
    setPinned(!html.classList.contains('ks-pinned'));
  });

  GM_registerMenuCommand('📌 Меню: держать открытым / сворачивать', () =>
    setPinned(!html.classList.contains('ks-pinned')));

  let ovCmd = null;
  function regOverlayCmd() {
    const on = html.classList.contains('ks-ov');
    if (ovCmd != null && typeof GM_unregisterMenuCommand === 'function') { try { GM_unregisterMenuCommand(ovCmd); } catch (e) { /* ignore *∕ } }
    ovCmd = GM_registerMenuCommand(
      'Сайдбар: ' + (on ? 'полупрозрачный поверх контента ✓ (переключить на «как раньше»)' : 'как раньше ✓ (переключить на «полупрозрачный поверх контента»)'),
      () => setOverlay(!html.classList.contains('ks-ov')));
  }
  regOverlayCmd();
})();
};

// ---------------------------------------------------------------------- модуль: durations
MODULES.durations = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';

  const HOVER_DELAY = 550;  // мс задержки курсора на постере перед запросом
  const LATE_FROM = 3;      // если фильм кончится между 01:00…
  const LATE_TO = 6;        // …и 06:00 — время краснеет
  const EDGE = 4;           // px — отступ плашек от края постера (у сайта 8)
  const ROW_POSTER = 170;   // px — ширина постера в списках (закладки, поиск); у сайта 126

  // ======================================================================
  // Кэш в хранилище Tampermonkey — вечный, синхронизируется между компами
  // ======================================================================
  const PREFIX = 'v2:';
  const KEY = (id) => PREFIX + id;
  const getInfo = (id) => GM_getValue(KEY(id), null);
  const setInfo = (id, info) => GM_setValue(KEY(id), info);

  // разово чистим кэш v1 — там у части фильмов удвоенная длительность
  GM_listValues().filter(k => k.startsWith('d:')).forEach(k => GM_deleteValue(k));

  // ======================================================================
  // Разбор HTML страницы фильма
  // ======================================================================
  function parse(html) {
    const kp = (html.match(/kinopoisk\.ru\/film\/(\d+)/) || [])[1] || null;
    const imdb = (html.match(/imdb\.com\/title\/(tt\d+)/) || [])[1] || null;

    let list = null, seasons = null;
    const pl = html.match(/PLAYER_PLAYLIST\s*=\s*(\[[\s\S]*?\]);\s*window\.PLAYER_START_INDEX/);
    if (pl) { try { list = JSON.parse(pl[1]); } catch {} }
    const ss = html.match(/PLAYER_SEASONS\s*=\s*(\[[\s\S]*?\]);/);
    if (ss) { try { seasons = JSON.parse(ss[1]); } catch {} }

    const durs = (list || []).map(e => +e.duration || 0).filter(Boolean);
    const isSerial = (list || []).some(e => e.season > 0) || (seasons || []).some(s => s.season > 0);

    // ---- сериал: средняя серия × число серий ----
    if (isSerial) {
      if (!durs.length) return null;
      const avg = Math.round(durs.reduce((a, b) => a + b, 0) / durs.length);
      const n = seasons ? seasons.reduce((a, s) => a + (+s.count || 0), 0) : durs.length;
      return { t: 'serial', avg, n, kp, imdb };
    }

    // ---- фильм: 1) «Длительность 01:53:29» ----
    const hms = html.match(/Длительность<\/dt>\s*<dd>\s*(\d{1,2}):(\d{2}):(\d{2})/);
    if (hms) return { t: 'movie', d: +hms[1] * 3600 + +hms[2] * 60 + +hms[3], kp, imdb };

    // 2) «(113 мин)»
    const mins = html.match(/Длительность<\/dt>\s*<dd>[\s\S]*?\((\d+)\s*мин\)/);
    if (mins) return { t: 'movie', d: +mins[1] * 60, kp, imdb };

    // 3) самая длинная запись плеера (НЕ сумма — бывают версии 24/25 fps)
    if (durs.length) return { t: 'movie', d: Math.max(...durs), kp, imdb };

    return null;
  }

  // ======================================================================
  // Форматирование
  // ======================================================================
  const pad = (n) => String(n).padStart(2, '0');

// длительность в минутах, как на постерах: 158 → «2ч:38м»
const rikiClock = (min) => {
  const m = Math.round(min);
  return `${Math.floor(m / 60)}ч:${String(m % 60).padStart(2, '0')}м`;
};

  function hLong(sec) {
    const m = Math.round(sec / 60), h = Math.floor(m / 60);
    return h ? `${h} ч ${pad(m % 60)} мин` : `${m} мин`;
  }

  function endAt(sec) {
    const d = new Date(Date.now() + sec * 1000);
    const h = d.getHours();
    return { text: `${pad(h)}:${pad(d.getMinutes())}`, late: h >= LATE_FROM && h < LATE_TO };
  }

  function label(info) {
    if (info.t === 'movie') {
      const end = endAt(info.d), short = rikiClock(info.d / 60);
      return { short, long: `${short} · до ${end.text}`, late: end.late };
    }
    const avgMin = Math.round(info.avg / 60);
    const short = `${info.n} × ${avgMin}м`;
    return { short, long: `${short} · ≈ ${hLong(info.n * info.avg)}`, late: false };
  }

  // ======================================================================
  // Стили
  // ======================================================================
  const css = document.createElement('style');
  css.textContent = `
    /* --- верх: прячем родные теги, наш — в стиле нижних плашек --- *∕
    .kp-poster .kp-flags > .kp-flag,
    .kp-item-row-poster .kp-flags > .kp-flag { display: none !important; }

    .rikilucy7-flag { display: inline-flex !important; align-items: center; white-space: nowrap; }
    .rikilucy7-flag.is-late { color: #ff8a80 !important; }

    .rikilucy7-spin {
      width: 8px; height: 8px; margin: 2px 4px; border-radius: 50%;
      border: 1.5px solid currentColor; border-top-color: transparent;
      animation: rikilucy7-spin .7s linear infinite;
    }
    @keyframes rikilucy7-spin { to { transform: rotate(360deg); } }

    /* --- плашки ближе к краям постера: больше видно картинку --- *∕
    .kp-poster-img .kp-poster-top { top: ${EDGE}px !important; left: ${EDGE}px !important; right: ${EDGE}px !important; }
    .kp-poster-img .kp-rating { bottom: ${EDGE}px !important; left: ${EDGE}px !important; right: ${EDGE}px !important; }
    .kp-item-row-poster .kp-flags { top: ${EDGE}px !important; left: ${EDGE}px !important; right: ${EDGE}px !important; }

    /* --- низ: оценки в одну строку --- *∕
    .kp-poster .kp-rating, .tr-row-poster .kp-rating {
      display: flex !important; flex-wrap: nowrap !important;
      gap: var(--rk-s-2) !important; max-width: 100%;
    }
    .kp-poster .kp-rating-pill, .tr-row-poster .kp-rating-pill {
      display: inline-flex !important; align-items: center;
      gap: var(--rk-s-2) !important; padding: 1px 5px !important;
      font-size: var(--rk-fs-xs) !important; letter-spacing: -.2px;
      white-space: nowrap; flex-shrink: 1; min-width: 0;
    }
    .kp-poster .kp-rating-pill .kp-mark, .tr-row-poster .kp-rating-pill .kp-mark { margin: 0 2px 0 0 !important; }
    .kp-poster .kp-rating-pill .bi, .tr-row-poster .kp-rating-pill .bi { font-size: var(--rk-fs-xs) !important; }
    .kp-poster .kp-mark-imdb, .tr-row-poster .kp-mark-imdb { font-size: 7.5px !important; padding: 0 2px !important; line-height: 1.3 !important; } /* design: знак IMDb внутри плашки *∕
    .kp-poster .kp-mark-kinopoisk, .tr-row-poster .kp-mark-kinopoisk { width: 10px !important; height: 10px !important; background-size: contain !important; }
    .tr-row-poster .kp-rating-pill { height: 20px !important; }
    /* на узком постере три оценки иначе не встают в ряд *∕
    .tr-row-poster .kp-rating-pill { padding: 1px 3px !important; font-size: 10.5px !important; } /* design: узкий постер *∕
    @media (max-width: 991.98px) { .kp-poster .kp-rating-pill { padding: 1px 3px !important; font-size: 10.5px !important; } } /* design: узкий постер *∕

    /* --- «просмотрено»: свой элемент вместо круглого значка --- *∕
    .kp-poster .kp-watched,
    .kp-item-row-poster .kp-watched { display: none !important; }
    /* сайт приглушает постеры просмотренного (opacity .55) — возвращаем нормальную яркость *∕
    .kp-poster.is-watched .kp-poster-img img,
    .kp-item-row.is-watched .kp-item-row-poster img { opacity: 1 !important; }
    .rikilucy7-watched {
      position: absolute; top: 0; right: 0; z-index: 4;
      width: 26px; height: 26px;
      border-top-right-radius: inherit;
      background: radial-gradient(circle at 100% 0, var(--kpr-gold) 0 20px, transparent 21px);
      pointer-events: none;
    }

    /* --- карточки-списки (закладки, поиск): постер крупнее, оценки на постере, текст мельче --- *∕
    .tr-row-poster {
      position: relative; flex: none; align-self: flex-start;
      width: ${ROW_POSTER}px; overflow: hidden; border-radius: var(--kp-radius-sm);
    }
    .tr-row-poster .kp-item-row-poster { width: 100% !important; border-radius: 0; }
    .tr-row-poster::after {
      content: ""; position: absolute; inset: 0; z-index: 1; pointer-events: none;
      background: linear-gradient(180deg, rgba(0,0,0,.35) 0%, transparent 26%, transparent 66%, rgba(0,0,0,.78) 100%);
    }
    .tr-row-poster .kp-item-row-poster .kp-flags { z-index: 3; }
    .tr-row-poster .kp-item-row-rating {
      position: absolute; z-index: 2; margin: 0 !important; padding: 0 !important;
      left: ${EDGE}px; right: ${EDGE}px; bottom: ${EDGE}px; justify-content: center;
    }
    .tr-row-poster .kp-rating-link { margin: 0 !important; min-height: 0 !important; min-width: 0 !important; }
    @media (max-width: 575.98px) { .tr-row-poster { width: ${Math.round(ROW_POSTER * .75)}px; } }

    .kp-item-row.tr-row .kp-item-row-title { font-size: var(--rk-fs-lg); }
    .kp-item-row.tr-row .kp-type { font-size: var(--rk-fs-xs); padding: 2px 6px; }
    .kp-item-row.tr-row .kp-item-row-sub,
    .kp-item-row.tr-row .kp-item-row-meta,
    .kp-item-row.tr-row .kp-item-row-genres { font-size: var(--rk-fs-sm); }
    .kp-item-row.tr-row .kp-item-row-plot { font-size: var(--rk-fs-xs); line-height: 1.4; -webkit-line-clamp: 6; }

    /* --- год перед оригинальным названием (years.js) --- *∕
    .kp-poster-sub[data-kpr-year]::before { content: attr(data-kpr-year); color: var(--kp-text); font-weight: var(--rk-fw-medium); }

    /* --- страница фильма --- *∕
    .rikilucy7-end { opacity: .8; }
    .rikilucy7-end.is-late { color: #ff8a80; opacity: 1; }
  `;
  document.documentElement.appendChild(css);  // document-start: <head> ещё может не быть

  // ======================================================================
  // Тег на постере — внутри .kp-flags, вместо родных
  // ======================================================================
  // «карточка» — постер в сетке (a.kp-poster) или строка списка (.kp-item-row: закладки, поиск)
  const CARD_SEL = 'a.kp-poster, .kp-item-row';
  const IMG_SEL = '.kp-poster-img, .kp-item-row-poster';
  const hrefOf = (card) =>
    card.matches('a') ? card.getAttribute('href') : (card.querySelector('.kp-item-row-poster')?.getAttribute('href') || '');
  const idOf = (card) =>
    card.dataset.kpItem || (hrefOf(card).match(/\/item\/view\/(\d+)/) || [])[1] || null;

  function getFlag(a, create) {
    const img = a.querySelector(IMG_SEL);
    if (!img) return null;

    let f = img.querySelector('.rikilucy7-flag');
    if (f || !create) return f;

    let flags = img.querySelector('.kp-flags');
    if (!flags && img.matches('.kp-poster-img')) {
      let top = img.querySelector('.kp-poster-top');
      if (!top) {
        top = document.createElement('span');
        top.className = 'kp-poster-top';
        img.appendChild(top);
      }
      flags = document.createElement('span');
      flags.className = 'kp-flags';
      top.prepend(flags);
    } else if (!flags) {
      flags = document.createElement('span');
      flags.className = 'kp-flags';
      img.appendChild(flags);
    }

    f = document.createElement('span');
    f.className = 'kp-rating-pill rikilucy7-flag';
    flags.appendChild(f);
    return f;
  }

  function render(a, info, long = false) {
    const f = getFlag(a, true);
    const l = label(info);
    f.classList.toggle('is-late', long && l.late);
    f.textContent = long ? l.long : l.short;
  }

  function showLoader(a) {
    const f = getFlag(a, true);
    f.classList.remove('is-late');
    f.textContent = '';
    const s = document.createElement('span');
    s.className = 'rikilucy7-spin';
    f.appendChild(s);
  }

  function removeFlag(a) {
    const f = getFlag(a, false);
    if (f) f.remove();
  }

  function renderAll(id, info) {
    document.querySelectorAll(CARD_SEL).forEach(p => {
      if (idOf(p) === id) render(p, info, p.matches(':hover'));
    });
  }

  // ======================================================================
  // Золотой уголок «просмотрено»
  // ======================================================================
  function syncWatched(a) {
    const img = a.querySelector(IMG_SEL);
    if (!img) return;
    let w = img.querySelector('.rikilucy7-watched');

    if (a.classList.contains('is-watched')) {
      if (!w) {
        if (getComputedStyle(img).position === 'static') img.style.position = 'relative';
        w = document.createElement('span');
        w.className = 'rikilucy7-watched';
        w.setAttribute('role', 'img');
        w.setAttribute('aria-label', 'Просмотрено');
        img.appendChild(w);
      }
    } else if (w) {
      w.remove();
    }
  }

  // ======================================================================
  // Загрузка длительности
  // ======================================================================
  const inflight = new Set();

  // Страницу фильма по наведению уже берёт softnav.js (мир страницы): ждём её, а не качаем второй раз.
  let early = null;            // { id, text, at }
  const waiting = new Map();   // id -> продолжить
  document.addEventListener('kpr:film-html', (e) => {
    const s = String(e.detail || ''), i = s.indexOf('\n');
    if (i < 0) return;
    const id = s.slice(0, i), text = s.slice(i + 1);
    early = text ? { id, text, at: Date.now() } : null;
    const w = waiting.get(id);
    if (w) w(text);
  });
  function fromSoftnav(id) {
    if (early && early.id === id && Date.now() - early.at < 20000) return Promise.resolve(early.text);
    if (document.documentElement.getAttribute('data-kpr-pre') !== id) return Promise.resolve('');
    return new Promise((done) => {
      const finish = (text) => { clearTimeout(t); waiting.delete(id); done(text); };
      const t = setTimeout(finish, 8000, '');
      waiting.set(id, finish);
    });
  }

  // quiet — за годом (years.js), без курсора: постер не трогаем, пока нет ответа. Возвращает, пришла ли страница фильма
  async function load(a, id, quiet = false) {
    if (inflight.has(id)) return true;
    inflight.add(id);
    const drop = () => { if (!quiet) removeFlag(a); };
    if (!quiet) showLoader(a);

    try {
      let text = await fromSoftnav(id);
      if (!text && !quiet && !a.matches(':hover')) { drop(); return true; }   // увели курсор, запрос отменён: сами не качаем
      if (!text) {
        const res = await fetch(new URL(hrefOf(a), location.href), { credentials: 'include' });
        text = res.ok ? await res.text() : '';
      }
      const info = text ? parse(text) : null;
      if (info) { setInfo(id, info); renderAll(id, info); }
      else drop();
      return years.learn(id, text);
    } catch {
      drop();
      return false;
    } finally {
      inflight.delete(id);
    }
  }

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

  // строка списка: постер крупнее (и картинка чётче), оценки — поверх постера
  function restyleRow(row) {
    if (row.classList.contains('tr-row')) return;
    const poster = row.querySelector(':scope > .kp-item-row-poster');
    if (!poster) return;
    row.classList.add('tr-row');

    const wrap = document.createElement('div');
    wrap.className = 'tr-row-poster';
    poster.before(wrap);
    wrap.appendChild(poster);

    const rating = row.querySelector('.kp-item-row-rating');
    if (rating) wrap.appendChild(rating);

    const img = poster.querySelector('img');
    if (img && img.src.includes('/small/')) img.src = img.src.replace('/small/', '/medium/');
  }

  function setup(a) {
    // пока страница грузится — берём только дочитанные карточки (у недочитанной ещё нет постера/оценок)
    if (document.readyState === 'loading' && !a.nextElementSibling) return;
    if (!a.querySelector(IMG_SEL)) return;
    if (a.matches('.kp-item-row')) restyleRow(a);
    syncWatched(a);  // каждый проход — вдруг фильм отметили просмотренным

    if (a.dataset.rikilucy7Dur === '4') return;
    a.dataset.rikilucy7Dur = '4';
    a.querySelectorAll('.rikilucy7-dur, .rikilucy7-row, .rikilucy7-flag').forEach(el => el.remove()); // хвосты старых версий

    const id = idOf(a);
    years.card(a, id);
    if (!id) return;

    const cached = getInfo(id);
    if (cached) render(a, cached);

    let timer = null;
    a.addEventListener('mouseenter', () => {
      const info = getInfo(id);
      if (info) { render(a, info, true); return; }
      timer = setTimeout(() => load(a, id), HOVER_DELAY);
    });
    a.addEventListener('mouseleave', () => {
      clearTimeout(timer);
      const info = getInfo(id);
      if (info) render(a, info, false);
    });
  }

  let scanTimer = null;
  const scan = () => document.querySelectorAll(CARD_SEL).forEach(setup);
  // карточки перестраиваем прямо по ходу загрузки страницы, до первой отрисовки, —
  // раньше это делалось после загрузки, и было видно, как они прыгают
  // плеер меняет свою разметку несколько раз в секунду весь фильм: такие изменения карточек не касаются
  const inPlayer = (r) => {
    const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
    return !!(el && el.closest('.up-root, .kp-player'));
  };
  new MutationObserver((records) => {
    if (records.every(inPlayer)) return;
    if (document.readyState === 'loading') { scan(); return; }
    clearTimeout(scanTimer);
    scanTimer = setTimeout(scan, 150);
  }).observe(document.documentElement, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => { scan(); filmPage(); });
  else { scan(); filmPage(); }
  document.addEventListener('kp-softnav:load', filmPage);   // фильм открыт без перезагрузки; на списке filmPage ничего не делает

  // ======================================================================
  // Страница фильма: бесплатно кладём в кэш + «закончишь в …»
  // ======================================================================
  function filmPage() {
    const page = location.pathname.match(/^\/item\/view\/(\d+)/);
    if (page) {
      const html = document.documentElement.outerHTML, info = parse(html);
      years.learn(page[1], html);
      if (info) {
        setInfo(page[1], info);

        const dt = [...document.querySelectorAll('dl.kp-dl dt')].find(x => x.textContent.trim() === 'Длительность');
        const dd = dt && dt.nextElementSibling;
        if (dd && !dd.querySelector('.rikilucy7-end')) {
          const s = document.createElement('span');
          s.className = 'rikilucy7-end';
          const upd = () => {
            if (info.t === 'movie') {
              const end = endAt(info.d);
              s.textContent = ` · закончишь в ${end.text}`;
              s.classList.toggle('is-late', end.late);
            } else {
              s.textContent = ` · всего ≈ ${hLong(info.n * info.avg)}`;
            }
          };
          upd();
          const timer = setInterval(() => { if (s.isConnected) upd(); else clearInterval(timer); }, 30000);
          // мягкий уход с фильма: таймер держал бы снятую страницу до своего следующего срабатывания
          document.addEventListener('kp-softnav:before', () => clearInterval(timer), { once: true });
          dd.appendChild(s);
        }
      }
    }
  }

  // ======================================================================
  // Меню Tampermonkey
  // ======================================================================
  GM_registerMenuCommand('🗑 Очистить кэш длительностей', () => {
    GM_listValues().filter(k => k.startsWith(PREFIX)).forEach(k => GM_deleteValue(k));
    location.reload();
  });
})();
};

// ---------------------------------------------------------------------- модуль: sliders
MODULES.sliders = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';

  const ACCENT = 'var(--kp-accent)';
  const THUMB = 18; // px — диаметр ползунка

  // свои границы бегунков вместо сайтовых (null — как на сайте)
  const LIMITS = {
    years:     { min: 1980, max: null },
    kinopoisk: { min: null, max: null },
    imdb:      { min: null, max: null },
  };

  // фильтры, которые прячем (id их <select>). Убери строку — фильтр вернётся
  const HIDE_FILTERS = [
    'f-subtitle',     // Субтитры
    'f-age',          // Возраст
    'f-lang',         // Язык
    'f-voiceType',    // Перевод
    'f-voiceAuthor',  // Озвучка
  ];

  // быстрый выбор при наведении: id селекта → какие варианты показать
  // (null — все варианты; первым всегда идёт «Любой» как сброс)
  const QUICK = {
    'f-genre':   ['Комедия', 'Боевик', 'Триллер', 'Драма', 'Ужасы', 'Детектив', 'Аниме'],
    'f-country': ['США', 'Корея Южная', 'Таиланд', 'Китай', 'Филиппины', 'Индонезия', 'Ирландия', 'Гонконг', 'Канада'],
    'f-order':   null,
    'f-period':  null,
  };
  const QP_OPEN_DELAY = 120;   // мс — чтобы не открывалось, когда просто ведёшь мышь мимо
  const QP_CLOSE_DELAY = 200;  // мс — чтобы успеть довести курсор до панели

  // ======================================================================
  // Стили
  // ======================================================================
  GM_addStyle(`
    ${HIDE_FILTERS.map(id => `.kp-cell:has(#${id})`).join(', ')} { display: none !important; }

    /* --- компактная раскладка: правая колонка с галочками больше не нужна --- *∕
    .kp-filters-side { display: none !important; }
    .kp-filters-layout { display: block !important; }
    .kp-filters-fields { display: flex; flex-direction: column; width: 100%; }   /* зазор между карточками даёт сам сайт (16px) *∕
    html .kp-cell .form-select { padding-left: 0; }   /* значение под своей подписью *∕

    @media (min-width: 992px) {
      /* верх: 4 селекта в одну строку *∕
      .kp-filters-fields > .kp-list-card:first-child .kp-cell {
        flex: 1 1 0 !important; max-width: none !important; width: auto !important;
      }
      .kp-filters-fields > .kp-list-card:first-child .row { flex-wrap: nowrap; }

      /* низ: 3 бегунка + кнопки в одну строку *∕
      .kp-filters-fields > .kp-list-card.tr-sliders .row { flex-wrap: nowrap; align-items: stretch; }
      .kp-filters-fields > .kp-list-card.tr-sliders .kp-cell:not(.tr-actions) {
        flex: 1 1 0 !important; max-width: none !important; width: auto !important;
      }
    }

    /* кнопки — в одну строку, одной высоты, по центру строки бегунков *∕
    .kp-cell.tr-actions {
      flex: 0 0 auto !important; width: auto !important; max-width: none !important;
      display: flex !important; flex-direction: row !important; flex-wrap: nowrap !important;
      align-items: center !important; gap: var(--rk-s-8); padding-top: 0 !important; padding-bottom: 0 !important;
    }
    .tr-actions .btn {
      display: inline-flex !important; align-items: center; justify-content: center; gap: var(--rk-s-6);
      width: auto !important; height: 40px; margin: 0 !important;
      padding: 0 16px !important; white-space: nowrap; line-height: 1;
    }
    .tr-actions .tr-lucky, .tr-actions .tr-reset { width: 40px !important; padding: 0 !important; }
    .tr-actions .btn .bi { margin: 0 !important; }
    .tr-actions .tr-lucky .bi, .tr-actions .tr-reset .bi { font-size: 1.1em; }
    .tr-actions .tr-reset.is-clean { opacity: .4; }

    .tr-wrap { position: relative; height: 26px; margin-top: 10px; user-select: none; }
    .tr-track, .tr-fill {
      position: absolute; top: 50%; height: 4px; margin-top: -2px;
      border-radius: var(--rk-r-full); pointer-events: none;
    }
    .tr-track { left: 0; right: 0; background: rgba(127, 127, 127, .25); }
    .tr-fill  { background: ${ACCENT}; }

    .tr-wrap input[type=range] {
      position: absolute; inset: 0; width: 100%; height: 100%;
      margin: 0; padding: 0; background: transparent; outline: none;
      pointer-events: none; -webkit-appearance: none; appearance: none;
    }
    .tr-wrap input[type=range]::-webkit-slider-runnable-track { background: transparent; height: 100%; }
    .tr-wrap input[type=range]::-moz-range-track { background: transparent; }

    .tr-wrap input[type=range]::-webkit-slider-thumb {
      -webkit-appearance: none; pointer-events: auto;
      width: ${THUMB}px; height: ${THUMB}px; margin-top: ${(26 - THUMB) / 2}px;
      border-radius: 50%; background: ${ACCENT}; border: 0;
      box-shadow: var(--rk-shadow-1); cursor: grab;
    }
    .tr-wrap input[type=range]::-moz-range-thumb {
      pointer-events: auto;
      width: ${THUMB - 6}px; height: ${THUMB - 6}px;
      border-radius: 50%; background: ${ACCENT}; border: 0;
      box-shadow: var(--rk-shadow-1); cursor: grab;
    }
    .tr-wrap input[type=range]:active::-webkit-slider-thumb { cursor: grabbing; transform: scale(1.1); }

    /* --- быстрый выбор: панель с «веером» вариантов --- *∕
    .qp {
      position: fixed; z-index: 2000;
      display: flex; flex-wrap: wrap; gap: var(--rk-s-6); padding: 10px;
      background: var(--bs-body-bg, #1b1e27); color: var(--bs-body-color, #e6e6e6);
      border: 1px solid rgba(127, 127, 127, .25); border-radius: var(--rk-r-md);
      box-shadow: var(--rk-shadow-3);
      opacity: 0; pointer-events: none; transform: translateY(-4px);
      transition: opacity var(--rk-t-fast) ease, transform var(--rk-t-fast) ease;
    }
    .qp.open { opacity: 1; pointer-events: auto; transform: none; }

    .qp-chip {
      border: 1px solid rgba(127, 127, 127, .3); background: rgba(127, 127, 127, .12);
      color: inherit; border-radius: var(--rk-r-full); padding: 7px 13px;
      font: 500 13px/1 system-ui, -apple-system, sans-serif; white-space: nowrap; cursor: pointer;
      opacity: 0; transform: translate(-8px, -10px) rotate(-14deg) scale(.85); transform-origin: 0 50%;
      transition: transform var(--rk-t-base) cubic-bezier(.2, .9, .3, 1.35), opacity var(--rk-t-base) ease,
                  background .15s, border-color .15s;
    }
    .qp.open .qp-chip { opacity: 1; transform: none; transition-delay: calc(var(--i) * 10ms), calc(var(--i) * 10ms), 0s, 0s; }
    .qp-chip:hover { background: rgba(127, 127, 127, .26); }
    .qp-chip.is-on { background: ${ACCENT}; border-color: ${ACCENT}; color: var(--kp-on-accent); }
    .qp-chip.is-reset { border-style: dashed; background: transparent; }
    .qp-chip.is-reset.is-on { border-style: solid; background: ${ACCENT}; color: var(--kp-on-accent); }

    .kp-cell-hint.tr-hint { cursor: pointer; transition: color var(--rk-t-fast); }
    .kp-cell-hint.tr-active { color: ${ACCENT}; font-weight: var(--rk-fw-medium); }
  `);

  // ======================================================================
  // Утилиты
  // ======================================================================
  const decimals = (step) => (String(step).split('.')[1] || '').length;

  function setVal(el, v) {
    el.value = v;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }

  // ======================================================================
  // Бегунок для одного фильтра
  // ======================================================================
  function build(cell) {
    const out = cell.querySelector('input[data-kp-role="out"]');
    if (!out || cell.dataset.rikilucy7Range) return;

    const pair = out.dataset.kpPair;
    const from = cell.querySelector(`input[data-kp-pair="${pair}"][data-kp-role="from"]`);
    const to = cell.querySelector(`input[data-kp-pair="${pair}"][data-kp-role="to"]`);
    const row = cell.querySelector('.kp-range-row');
    if (!from || !to || !row) return;
    cell.dataset.rikilucy7Range = '1';

    const lim = LIMITS[pair] || {};
    const min = lim.min ?? +from.min;
    const max = lim.max ?? +from.max;
    const step = +from.step || 1;
    const dec = decimals(step);
    const fmt = (v) => String(Number((+v).toFixed(dec)));

    // начальные значения: из полей → из скрытого поля «a;b» → весь диапазон
    const [oa, ob] = (out.value || '').split(';');
    const startA = from.value !== '' ? +from.value : (oa !== undefined && oa !== '' ? +oa : min);
    const startB = to.value !== '' ? +to.value : (ob !== undefined && ob !== '' ? +ob : max);
    const clamp = (v) => Math.min(max, Math.max(min, v));
    // всё, что ниже нашей границы (напр. «до 1912» из старого фильтра), для бегунка бессмысленно
    let initA = isFinite(startA) ? clamp(startA) : min;
    let initB = isFinite(startB) && startB >= min ? clamp(startB) : max;
    if (initA > initB) { initA = min; initB = max; }

    // --- разметка ---
    const wrap = document.createElement('div');
    wrap.className = 'tr-wrap';

    const track = document.createElement('div');
    track.className = 'tr-track';
    const fill = document.createElement('div');
    fill.className = 'tr-fill';

    const mkRange = (v) => {
      const r = document.createElement('input');
      r.type = 'range';
      r.min = min; r.max = max; r.step = step; r.value = v;
      r.tabIndex = -1;
      return r;
    };
    const rA = mkRange(initA);
    const rB = mkRange(initB);

    wrap.append(track, fill, rA, rB);
    row.style.display = 'none';
    row.after(wrap);

    let hint = cell.querySelector('.kp-cell-hint');
    if (!hint) {
      hint = document.createElement('span');
      hint.className = 'kp-cell-hint';
      cell.querySelector('.form-label')?.after(hint);
    }
    hint.classList.add('tr-hint');
    hint.removeAttribute('title');

    // --- отрисовка ---
    function draw(src) {
      let a = +rA.value, b = +rB.value;
      if (a > b) {                      // ползунки не перескакивают друг через друга
        if (src === rA) { a = b; rA.value = a; }
        else { b = a; rB.value = b; }
      }

      // центр ползунка: THUMB/2 + p·(ширина − THUMB)
      const pa = (a - min) / (max - min);
      const pb = (b - min) / (max - min);
      const half = THUMB / 2;
      fill.style.left = `calc(${pa * 100}% + ${half - pa * THUMB}px)`;
      fill.style.width = `calc(${(pb - pa) * 100}% - ${(pb - pa) * THUMB}px)`;

      // если левый упёрся в правый край — он сверху, иначе его не вытащить
      rA.style.zIndex = pa > 0.95 ? 5 : 3;
      rB.style.zIndex = 4;

      const full = a <= min && b >= max;
      hint.textContent = `${fmt(a)} — ${fmt(b)}`;
      hint.classList.toggle('tr-active', !full);
      return { a, b, full };
    }

    // --- запись в поля сайта ---
    function commit() {
      const { a, b, full } = draw();
      setVal(from, a > min ? fmt(a) : '');
      setVal(to, b < max ? fmt(b) : '');
      // если сайт сам не собрал скрытое поле — собираем в его формате «a;b»
      if (full) out.value = '';
      else if (!out.value) out.value = `${fmt(a)};${fmt(b)}`;
    }

    rA.addEventListener('input', () => draw(rA));
    rB.addEventListener('input', () => draw(rB));
    rA.addEventListener('change', commit);  // в поля пишем только при отпускании —
    rB.addEventListener('change', commit);  // на случай если сайт сабмитит по change

    wrap.addEventListener('dblclick', () => {
      rA.value = min; rB.value = max;
      commit();
    });

    // клик по цифрам — показать/спрятать поля для ручного ввода
    hint.addEventListener('click', () => {
      row.style.display = row.style.display === 'none' ? '' : 'none';
    });

    // ручной ввод → бегунок
    const fromFields = () => {
      rA.value = from.value !== '' ? from.value : min;
      rB.value = to.value !== '' ? to.value : max;
      draw();
    };
    from.addEventListener('input', fromFields);
    to.addEventListener('input', fromFields);

    draw();

    // сайт подсунул значение вне нашего диапазона (напр. «1912;1933») —
    // сразу перезаписываем, иначе оно невидимо уйдёт в поиск
    if (initA !== startA || initB !== startB) {
      out.value = '';
      commit();
    }
  }

  // ======================================================================
  // Раскладка: убираем галочки, кнопки переносим к бегункам
  // ======================================================================
  function tidyLayout() {
    const root = document.querySelector('.kp-filters');
    if (!root || root.dataset.rikilucy7Layout) return;

    const side = root.querySelector('.kp-filters-side');
    const actions = root.querySelector('.kp-filters-actions');
    const slidersCard = root.querySelector('.kp-list-card:has(input[data-kp-role="out"])');
    const row = slidersCard && slidersCard.querySelector('.row');
    if (!side || !actions || !row) return;
    root.dataset.rikilucy7Layout = '1';

    // галочки прячем — и снимаем, чтобы невидимо не фильтровали
    side.querySelectorAll('input[type=checkbox]:checked').forEach(cb => {
      cb.checked = false;
      cb.dispatchEvent(new Event('change', { bubbles: true }));
    });

    // кнопки: «Найти» + кубик без текста
    const [go, lucky] = actions.querySelectorAll('button');
    if (go) {
      [...go.childNodes].forEach(n => { if (n.nodeType === 3) n.remove(); });
      go.append('Найти');
    }
    if (lucky) {
      [...lucky.childNodes].forEach(n => { if (n.nodeType === 3) n.remove(); });
      lucky.classList.add('tr-lucky');
      lucky.setAttribute('aria-label', 'Мне повезёт');
    }

    // сброс: открываем ту же страницу без параметров
    const reset = document.createElement('button');
    reset.type = 'button';
    reset.className = 'btn btn-secondary tr-reset';
    reset.setAttribute('aria-label', 'Сбросить фильтры');
    const ri = document.createElement('i');
    ri.className = 'bi bi-x-lg';
    reset.appendChild(ri);
    if (!location.search) reset.classList.add('is-clean'); // фильтров нет — кнопка приглушена
    reset.addEventListener('click', () => { location.href = location.pathname; });

    // чтобы Chrome не возвращал старые значения полей при F5
    const form = root.closest('form');
    if (form) form.setAttribute('autocomplete', 'off');

    const cell = document.createElement('div');
    cell.className = 'kp-cell tr-actions';
    if (go) cell.appendChild(go);
    if (lucky) cell.appendChild(lucky);
    cell.appendChild(reset);
    row.appendChild(cell);
    slidersCard.classList.add('tr-sliders');
  }

  // ======================================================================
  // Быстрый выбор при наведении
  // ======================================================================
  const canHover = window.matchMedia('(hover: hover)').matches;

  function quickPick() {
    if (!canHover) return;
    for (const [id, names] of Object.entries(QUICK)) {
      const sel = document.getElementById(id);
      if (!sel || sel.dataset.rikilucy7Quick) continue;
      const cell = sel.closest('.kp-cell') || sel.parentElement;
      sel.dataset.rikilucy7Quick = '1';

      // варианты: «Любой» + нужные по названию (или все)
      const opts = [...sel.options];
      const picked = names
        ? [opts[0], ...names.map(n => opts.find(o => o.text.trim().toLowerCase() === n.toLowerCase())).filter(Boolean)]
        : opts;

      const qp = document.createElement('div');
      qp.className = 'qp';
      const chips = picked.map((o, i) => {
        const c = document.createElement('button');
        c.type = 'button';
        c.className = 'qp-chip' + (names && i === 0 ? ' is-reset' : '');
        c.style.setProperty('--i', i);
        c.textContent = o.text.trim();
        c.addEventListener('click', () => {
          sel.value = o.value;
          sel.dispatchEvent(new Event('input', { bubbles: true }));
          sel.dispatchEvent(new Event('change', { bubbles: true }));
          mark();
          close();
        });
        qp.appendChild(c);
        return [c, o];
      });
      document.body.appendChild(qp);

      const mark = () => chips.forEach(([c, o]) => c.classList.toggle('is-on', o.value === sel.value));

      let openT = null, closeT = null;
      const open = () => {
        if (cell.offsetParent === null) return;          // фильтр спрятан
        const r = sel.getBoundingClientRect();
        qp.style.maxWidth = Math.max(r.width, 340) + 'px';
        qp.style.top = (r.bottom + 6) + 'px';
        qp.style.left = '0px';
        mark();
        const w = Math.min(qp.offsetWidth, window.innerWidth - 16);
        qp.style.left = Math.max(8, Math.min(r.left, window.innerWidth - w - 8)) + 'px';
        qp.classList.add('open');
      };
      const close = () => { clearTimeout(openT); qp.classList.remove('open'); };
      const planOpen = () => { clearTimeout(closeT); openT = setTimeout(open, QP_OPEN_DELAY); };
      const planClose = () => { clearTimeout(openT); closeT = setTimeout(close, QP_CLOSE_DELAY); };

      cell.addEventListener('mouseenter', planOpen);
      cell.addEventListener('mouseleave', planClose);
      qp.addEventListener('mouseenter', () => clearTimeout(closeT));
      qp.addEventListener('mouseleave', planClose);
      sel.addEventListener('mousedown', close);          // кликнул по селекту — пусть будет обычный список
      sel.addEventListener('change', mark);
      window.addEventListener('scroll', close, { passive: true });
    }
  }

  // ======================================================================
  // Поиск фильтров (и при динамической подгрузке)
  // ======================================================================
  // спрятанные фильтры сбрасываем на «Любой», чтобы невидимо ничего не фильтровали
  function resetHidden() {
    for (const id of HIDE_FILTERS) {
      const sel = document.getElementById(id);
      if (!sel || sel.dataset.rikilucy7Hidden) continue;
      sel.dataset.rikilucy7Hidden = '1';
      if (sel.selectedIndex > 0) {
        sel.selectedIndex = 0;
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      }
    }
  }

  const scan = () => {
    resetHidden();
    tidyLayout();
    quickPick();
    document.querySelectorAll('.kp-cell').forEach(cell => {
      if (cell.querySelector('input[data-kp-role="out"]')) build(cell);
    });
  };

  scan();
  let t = null;
  // плеер меняет свою разметку весь фильм, фильтрам это не нужно
  const inPlayer = (r) => {
    const el = r.target.nodeType === 1 ? r.target : r.target.parentElement;
    return !!(el && el.closest('.up-root, .kp-player'));
  };
  new MutationObserver((records) => {
    if (records.every(inPlayer)) return;
    clearTimeout(t);
    t = setTimeout(scan, 150);
  }).observe(document.body, { childList: true, subtree: true });
})();
};

// ---------------------------------------------------------------------- запуск
// каждый модуль в своём try/catch; prefix = префикс его ключей в хранилище
function run(name, prefix) {
  const g = R.gm(prefix);
  try { MODULES[name](g.GM_getValue, g.GM_setValue, g.GM_listValues, g.GM_deleteValue, g.GM_addValueChangeListener, g.GM_registerMenuCommand, g.GM_unregisterMenuCommand); } catch (e) { console.error('[' + R.id + ':' + name + ']', e); }
}
function whenReady(f) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(f, 0), { once: true }); else setTimeout(f, 0); }
const LOG = '[Kinopub: редизайн]';
// вторая копия (поставили по ссылке поверх прежней): прежняя запущена раньше, уступаем ей
if ([...document.querySelectorAll('style')].some((s) => s.textContent.includes('/* kinopub-redesign: тема *∕'))) { console.warn(LOG, 'скрипт стоит дважды: эта копия молчит, лишнюю удалите в Violentmonkey'); return; }
// сайт мог успеть нарисоваться в своей теме: меняем вид сразу, без его плавных переходов
try {
  const h = document.documentElement, st = document.createElement('style');
  st.textContent = 'html.kpr-boot,html.kpr-boot *,html.kpr-boot *::before,html.kpr-boot *::after{transition:none!important}';
  let done = false;
  const off = () => { if (done) return; done = true; h.classList.remove('kpr-boot'); st.remove(); };
  setTimeout(off, 1000);   // фоновая вкладка: rAF не идёт
  h.appendChild(st); h.classList.add('kpr-boot');
  requestAnimationFrame(() => requestAnimationFrame(off));
} catch (e) { console.error(LOG, 'не отключились переходы на старте:', e); }
run('design', 'ds.');   // шкала раньше всех, кто ей пользуется
run('icons');
run('menu', 'menu.');   // первым: прячет пункты до первой отрисовки
run('sheets', 'sh.');   // раньше каталога и настроек: они регистрируют в нём свои страницы
run('catalog', 'cat.');   // тоже до первой отрисовки: скрытые карточки не должны мелькнуть
run('similar', 'sm.');   // похожие под фильмом и раздел «База фильмов», оба из своей базы
// страница настроек на сайте: раньше softnav и прячет содержимое до отрисовки, если открыт её адрес
run('settings', 'ui.');
// второй вход, когда меню под аватаркой нет (узкое окно, не вошли)
GM_registerMenuCommand('Настройки оформления Kinopub', () => { if (R.openSettings) R.openSettings(); });
run('light', 'th.');   // до цветов: цвета перекрывают его светлую палитру
if (R.val('colors')) run('colors', 'col.');
run('polish', 'pl.');
run('pager', 'pg.');
run('accent', 'ac.');   // цвет сайта и плеера, действует и без «Строгих цветов»
if (R.val('sidebar')) run('sidebar', 'sb.');
if (R.val('durations')) run('durations', 'dur.');
if (R.val('sliders')) { const go = () => run('sliders', 'rs.'); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true }); else go(); }   // бегункам нужен body

// скрытый откат мягкого перехода на фильм: значение softFilm = false во вкладке «Значения» скрипта в Violentmonkey
if (GM_getValue('softFilm') === false) document.documentElement.setAttribute('data-kpr-nofilm', '1');
// --- мир страницы: свежий ключ форм, softnav и прыжок из поиска; один inline-<script>, у каждого модуля свой try/catch ---
(function () {
  const pageModules = [
    ['Свежий ключ форм', true, "(function () {\n  'use strict';\n  // send — fetch нужного мира. Ответ 400: берём ключ со свежей страницы и повторяем один раз; ключа из заголовка сайту достаточно\n  async function csrfFetch(send, url, init) {\n    const r = await send(url, init);\n    if (r.status !== 400) return r;\n    const META = 'meta[name=\"csrf-token\"]', to = document.querySelector(META);\n    const text = await send('/favorites', { credentials: 'same-origin' }).then((p) => (p.ok ? p.text() : ''), () => '');\n    const from = new DOMParser().parseFromString(text, 'text/html').querySelector(META);\n    if (!to || !from || !from.content) return r;\n    to.content = from.content;\n    const headers = new Headers(init.headers);\n    headers.set('X-CSRF-Token', from.content);\n    return send(url, { ...init, headers });\n  }\n\n  const send = window.fetch.bind(window);\n  window.fetch = (url, init) => (init && init.method === 'POST' && init.headers && new Headers(init.headers).has('X-CSRF-Token') ? csrfFetch(send, url, init) : send(url, init));\n})();\n"],
    ['Списки без перезагрузки', R.val('softnav'), "// Разбор ответа со страницей фильма для мягкого перехода (вставляется перед softnav.js). Чистые функции: документ и его текст на входе,\n// данные плеера и недостающие узлы на выходе, или Error с причиной, по которой переход будет обычным. Код из ответа не выполняется.\n// Всё, чего нет в белом списке, = обычный переход. Расширять список ТОЛЬКО здесь: SCRIPT_OK и FRAMES.\nconst kpFilm = (function () {\n  'use strict';\n\n  const FILM = /^\\/item\\/view\\/\\d+(\\/[^\\/]*)?\\/?$/;\n  const address = (src, base) => { try { const u = new URL(src, base); return u.origin + u.pathname; } catch (e) { return src; } };\n  // type, при котором браузер содержимое script не выполняет: это данные\n  const DATA_TYPE = /^(application\\/(ld\\+)?json|text\\/(template|html|x-template|plain))$/i;\n\n  // ---------- белый список (снят с живых страниц фильма и сериала) ----------\n  const own = (u, base) => { try { return new URL(u, base).origin === new URL(base).origin; } catch (e) { return false; } };\n  const pathOf = (u, base) => { try { return new URL(u, base).pathname; } catch (e) { return ''; } };\n  const VIDEOJS = /^\\/libs\\/video\\.js-[\\w.]+\\/video\\.min\\.js$/;\n  const VIDEOJS_CSS = /^\\/libs\\/video\\.js-[\\w.]+\\/video-js(\\.min)?\\.css$/;\n  const CAST = /^\\/cv\\/js\\/sender\\/v1\\/cast_(sender|framework)\\.js$/;\n  // script из ответа (не из noscript) допустим, если подходит хотя бы одно правило. Ничего из этого не выполняется.\n  const src = (s) => s.getAttribute('src');\n  const SCRIPT_OK = [\n    (s, c) => !!src(s) && c.paths.has(address(src(s), c.base)),                                // такой файл в документе уже есть\n    (s, c) => !!src(s) && own(src(s), c.base) && pathOf(src(s), c.base).startsWith('/shark/'),   // родной плеер и его значки\n    (s, c) => !!src(s) && own(src(s), c.base) && VIDEOJS.test(pathOf(src(s), c.base)),           // трейлер: подключим по вкладке\n    (s, c) => !!src(s) && CAST.test(pathOf(src(s), c.base)),                                    // Chromecast родного плеера\n    (s) => !src(s) && /PLAYER_PLAYLIST/.test(s.textContent),                                   // данные плеера: читаем\n    (s, c) => !src(s) && c.inline.has(s.textContent.trim()),                                   // дословно такой же уже есть\n    (s) => !src(s) && DATA_TYPE.test(s.getAttribute('type') || ''),\n    (s) => !src(s) && /^lucide\\.createIcons\\(\\);?$/.test(s.textContent.trim()),\n    (s) => !src(s) && s.textContent.length <= 600 && /vidstack/i.test(s.textContent) && !!s.closest('main'),   // заготовка родного плеера\n  ];\n  // <video> в разобранном ответе переименован в <kpr-video> (softnav.js): иначе Chrome не освобождает весь разобранный документ\n  const TRAILER = 'kpr-video#kpTrailerVideo';   // единственный video, который может быть в ответе\n  const FRAMES = 'iframe, video, kpr-video';\n  // стили родного плеера (мы его прячем) не берём; стили video.js подключаются вместе с трейлером\n  const skipCss = (href, base) => own(href, base) && (pathOf(href, base).startsWith('/shark/') || VIDEOJS_CSS.test(pathOf(href, base)));\n\n  // в причине отказа не должно быть адресов сайта и токенов: у файла только путь, у кода только первые имена\n  const label = (s, base) => {\n    const src = s.getAttribute('src');\n    if (src) { try { return 'скрипт ' + new URL(src, base).pathname.slice(0, 60); } catch (e) { return 'скрипт'; } }\n    const names = (s.textContent.match(/\\b(?:window|document)\\.[A-Za-z_$]{1,30}|\\b[A-Za-z_$]{2,20}(?=\\s*[(=.])/g) || []).slice(0, 3);\n    return 'inline-скрипт (' + names.join(', ') + '; ' + s.textContent.length + ' зн.)';\n  };\n  const real = (list) => [...list].filter((n) => !n.closest('noscript'));   // DOMParser разбирает noscript как обычную разметку\n  const fail = (why) => { throw new Error(why); };\n\n  // PLAYER_START_INDEX и т.п.: только число, строка в кавычках или null\n  function scalar(code, name, required) {\n    const m = new RegExp(name + '\\\\s*=\\\\s*(-?\\\\d+(?:\\\\.\\\\d+)?|null|\"[^\"\\\\\\\\\\\\n]*\"|\\'[^\\'\\\\\\\\\\\\n]*\\')\\\\s*(?:;|\\\\n|$)').exec(code);\n    if (!m) { if (required || new RegExp(name + '\\\\s*=').test(code)) fail('не разобран ' + name); return null; }\n    const v = m[1];\n    if (v === 'null') return null;\n    return /^[\"']/.test(v) ? v.slice(1, -1) : Number(v);\n  }\n  function json(text, what) { try { return JSON.parse(text); } catch (e) { return fail('не разобран ' + what); } }\n\n  // те же регулярки, что в durations.js и в adapter.refresh() плеера\n  function playerData(code, id) {\n    const pl = /PLAYER_PLAYLIST\\s*=\\s*(\\[[\\s\\S]*?\\]);\\s*window\\.PLAYER_START_INDEX/.exec(code);\n    if (!pl) fail('нет данных плеера');\n    const playlist = json(pl[1], 'PLAYER_PLAYLIST');\n    if (!Array.isArray(playlist) || !playlist.length) fail('пустой список записей');\n    for (const e of playlist) if (!e || e.id == null || e.media_id == null || typeof e.manifest !== 'string' || !/^https:/i.test(e.manifest)) fail('неполная запись плеера');\n    const ss = /PLAYER_SEASONS\\s*=\\s*(\\[[\\s\\S]*?\\]);/.exec(code);\n    if (!ss && /PLAYER_SEASONS\\s*=/.test(code)) fail('не разобран PLAYER_SEASONS');\n    const itemId = scalar(code, 'PLAYER_ITEM_ID', true);\n    if (String(itemId) !== id) fail('данные не от этого фильма');\n    return { v: 1, playlist, start: scalar(code, 'PLAYER_START_INDEX', true), itemId, seasons: ss ? json(ss[1], 'PLAYER_SEASONS') : [], curSeason: scalar(code, 'PLAYER_CURRENT_SEASON', false) };\n  }\n\n  // doc: разобранный ответ; base: его адрес; cur: живой документ\n  function read(doc, base, cur) {\n    const main = doc.querySelector('main#content');\n    if (!main || !main.querySelector(':scope > .kp-page')) fail('незнакомая разметка');\n    if (!main.querySelector('.player-shell') || !main.querySelector('media-player')) fail('нет места плеера');\n    const ctx = {\n      base,\n      paths: new Set([...cur.scripts].filter((s) => s.getAttribute('src')).map((s) => address(s.src, cur.baseURI))),\n      inline: new Set([...cur.scripts].filter((s) => !s.getAttribute('src')).map((s) => s.textContent.trim())),\n    };\n    const scripts = real(doc.querySelectorAll('script'));\n    for (const s of scripts) if (!SCRIPT_OK.some((ok) => ok(s, ctx))) fail('незнакомый ' + label(s, base));\n    const frame = real(doc.querySelectorAll(FRAMES)).find((f) => !(f.matches(TRAILER) && main.contains(f)));\n    if (frame) fail('на странице есть ' + frame.tagName.toLowerCase().replace('kpr-', ''));\n    // значки lucide рисует скрипт, который мы не выполняем: вне прячущегося родного плеера их быть не должно\n    if ([...main.querySelectorAll('[data-lucide]')].some((n) => !n.closest('.player-shell, media-player'))) fail('значки lucide вне плеера');\n    let trailer = null;\n    if (main.querySelector(TRAILER)) {\n      const js = scripts.find((s) => src(s) && own(src(s), base) && VIDEOJS.test(pathOf(src(s), base)));\n      if (!js) fail('трейлер без video.js');\n      const link = [...doc.querySelectorAll('link[rel~=\"stylesheet\"][href]')].find((l) => own(l.getAttribute('href'), base) && VIDEOJS_CSS.test(pathOf(l.getAttribute('href'), base)));\n      trailer = { js: new URL(src(js), base).href, css: link ? new URL(link.getAttribute('href'), base).href : null, lang: (doc.documentElement.lang || 'ru-ru').toLowerCase() };\n    }\n    const dataScript = scripts.find((s) => !src(s) && /PLAYER_PLAYLIST/.test(s.textContent));\n    if (!dataScript) fail('нет данных плеера');\n    const id = /^\\/item\\/view\\/(\\d+)/.exec(new URL(base).pathname)[1];\n    const data = playerData(dataScript.textContent, id);\n\n    // стили, которых у нас нет\n    const links = new Set([...cur.querySelectorAll('link[rel~=\"stylesheet\"][href]')].map((l) => l.href));\n    const styles = new Set([...cur.querySelectorAll('style')].map((s) => s.textContent.trim()));\n    const css = [];\n    for (const l of real(doc.querySelectorAll('link[rel~=\"stylesheet\"][href]'))) {\n      const href = new URL(l.getAttribute('href'), base).href;\n      if (!links.has(href) && !skipCss(href, base)) css.push({ href, media: l.getAttribute('media') });\n    }\n    for (const s of real(doc.querySelectorAll('head style'))) if (!styles.has(s.textContent.trim())) css.push({ text: s.textContent });\n    // окна вне main\n    const modals = real(doc.querySelectorAll('.modal[id], .offcanvas[id]')).filter((m) => !main.contains(m) && !cur.getElementById(m.id) && !m.parentElement.closest('.modal[id], .offcanvas[id]'));\n    return { data, css, modals, trailer, source: dataScript.textContent };\n  }\n\n  return { isFilm: (p) => FILM.test(p), read };\n})();\n\n// Что мягкое: внутренние переходы по ссылкам и GET-формам на известные виды страниц (SOFT, KNOWN, фильмы), с фильма\n// тоже (и с открытого напрямую, пока родной плеер не запускался). Подменяется `main#content` и окна вне него.\n// Незнакомый адрес уходит обычным переходом сразу, без пробного запроса: он мог бы оказаться действием или файлом.\n// Списки из SOFT принимаются по разметке; страницы из KNOWN только если все их скрипты общие для сайта (STOCK и то,\n// что было на списках), а блоков ui.js с таймерами (BUSY) нет. Так же проверяется страница, открытая напрямую,\n// перед уходом с неё. Вход, выход, формы POST, чужие сайты — обычный переход. Любое сомнение — обычный переход.\n//\n// Фильм со списка: клик, fetch, проверка по белому списку (softnav-film.js), подмена `main`, плеер встаёт вызовом\n// `__uniplayer.soft.mount(data)` (Плеер 3.6+, код плеера сайта не выполняется). «Назад» возвращает список на место (`unmount` до\n// запроса), «вперёд» открывает фильм снова. Любое сомнение — обычный переход,\n// причина: `console.info` и атрибут data-kpr-soft на <html>. Выключается GM-ключом softFilm = false (атрибут data-kpr-nofilm).\n// Любая ошибка (сеть, редирект на другую страницу, незнакомая разметка, скрипты внутри `main`) — тоже обычный переход.\n//\n// Скрипт сайта `ui.js` привязывает часть обработчиков к элементам при загрузке (вкладки истории, подсказки поиска в\n// подборках, ScrollSpy наград, заглушки картинок, сегменты, блок фильтров). После подмены его код прогоняется заново\n// с `document`, у которого querySelectorAll/querySelector смотрят только в новый `main`, а addEventListener на document\n// допускается лишь из колбэков forEach (поэлементные привязки): общие, делегированные на document обработчики\n// (удаление из закладок, голоса, «просмотрен» и т.п.) второй раз не вешаются.\n//\n// Для других скриптов: после подмены на document приходит событие `kp-softnav:load` (detail: { url, kind }, kind\n// 'push' для клика/формы, 'pop' для назад/вперёд), перед подменой `kp-softnav:before`. Скрипты-обработчики карточек\n// (durations, range-sliders, colors) подхватывают новые узлы сами через MutationObserver; search-jump слушает событие.\n\n(function () {\n  'use strict';\n\n  // страницы-списки принимаются по разметке; страницы из KNOWN проходят ещё проверку скриптов (см. pageTrouble)\n  const SOFT = [\n    /^\\/(popular|new|hot|movie|3d|serial|anime|concert|documovie|docuserial|tvshow|sport|favorites|award|plugin|telegram|selection)\\/?$/,\n    /^\\/favorites\\/view\\/?$/,\n    /^\\/selection\\/(top|views|categories|subscribe)\\/?$/,\n    /^\\/selection\\/view\\/\\d+(\\/[^\\/]*)?\\/?$/,\n    /^\\/kinoblog(\\/(index|search))?\\/?$/,\n    /^\\/history(\\/search(\\/[^\\/]+)?|\\/index(\\/[^\\/]+){1,2})?\\/?$/,\n    /^\\/watchlist\\/[^\\/]+\\/?$/,\n    /^\\/media\\/new-serial-episodes\\/?$/,\n    /^\\/item\\/search\\/?$/,\n  ];\n  const isSoftPath = (p) => SOFT.some((re) => re.test(p));\n  // остальные виды страниц, известные по ui.js и меню сайта; действий среди этих адресов нет (/wish/delete, /device/remove не подходят).\n  // «Мои подборки» только точным путём: под /selection/ есть и действия\n  const KNOWN = [/^\\/selection\\/my\\/?$/, /^\\/(wish|device(\\/user)?|notification\\/list|subtitle\\/view(\\/\\d+)?)\\/?$/, /^\\/kinoblog\\/view\\/\\d+(\\/[^\\/]*)?\\/?$/];\n  const isPagePath = (p) => isSoftPath(p) || KNOWN.some((re) => re.test(p));\n  // скрипты, общие для всего сайта\n  const STOCK = /\\/(jquery|yii|bootstrap|ui)([.-][^\\/]*)?\\.js$/i;\n  // блоки, которым ui.js заводит таймеры, воркеры или обработчики на document: снять их при уходе нечем\n  const BUSY = '[data-kp-countdown],[data-kp-cryptostatus],[data-kp-reload],[data-kp-slides],[data-kp-speed],[data-kp-twofa-box]';\n\n  const style = document.createElement('style');\n  // пелена, пока открывается страница: старая бледнеет, поверх неё чуть золота; обе части начинаются вместе\n  style.textContent = 'main#content.ksn-busy{opacity:.5;transition:opacity var(--rk-t-fast) ease var(--rk-t-fast)}'\n    + 'main#content.ksn-busy::after{content:\"\";position:fixed;inset:var(--kp-topbar-h,56px) 0 0;z-index:10;pointer-events:none;background:linear-gradient(transparent,var(--kpr-gold) 160px);opacity:.17;animation:ksn-tint var(--rk-t-fast) ease var(--rk-t-fast) backwards}'\n    + '@keyframes ksn-tint{from{opacity:0}}';\n  (document.head || document.documentElement).appendChild(style);\n\n  // проявление новой страницы: только opacity и только на время анимации, после неё на main ничего не остаётся. Начинается не с нуля\n  // (пустой кадр выглядел бы вспышкой фона); из затемнения ksn-busy продолжается с той же прозрачности\n  const FADE_MS = 180, FADE_FROM = .4;\n  let fade = null;\n  const stopFade = () => { if (fade) { fade.cancel(); fade = null; } };\n  function fadeIn(main, cur) {\n    // ждущее затемнение ksn-busy после снятия класса Chrome сам не отменяет: оно доиграло бы поверх новой страницы\n    if (main.getAnimations) for (const a of main.getAnimations()) a.cancel();\n    stopFade();\n    if (!main.animate || document.fullscreenElement || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;\n    if ([...main.querySelectorAll('video')].some((v) => !v.paused)) return;\n    fade = main.animate([{ opacity: cur <= .75 ? cur : FADE_FROM }, { opacity: 1 }], { duration: FADE_MS, easing: 'ease-out' });\n  }\n  // началось видео или полный экран: анимация снимается сразу, лишней композиции над видео не остаётся\n  document.addEventListener('play', stopFade, true);\n  document.addEventListener('fullscreenchange', stopFade);\n\n  const getMain = (d) => d.querySelector('main#content');\n  const DATA = /^(application\\/(ld\\+)?json|text\\/(plain|template|html))$/i;\n  // выполняемые скрипты документа: [адрес, ключ]; вставленные расширениями не в счёт\n  function scripts(d) {\n    const out = [];\n    for (const x of d.querySelectorAll('script')) {\n      if (DATA.test(x.type)) continue;\n      const at = x.getAttribute('src');\n      if (!at) { out.push(['', x.textContent.trim()]); continue; }\n      const u = new URL(at, location.href);\n      if (/^https?:$/.test(u.protocol)) out.push([u.pathname, u.href]);\n    }\n    return out;\n  }\n  const base = new Set();   // скрипты списков и первой страницы: они общие или уже отработали своё\n  const learn = (d) => { for (const [, key] of scripts(d)) base.add(key); };\n  function ownScript(d) {\n    const x = scripts(d).find(([path, key]) => !STOCK.test(path) && !base.has(key));\n    return x ? 'у страницы свои скрипты: ' + (x[0] || 'встроенные') : '';\n  }\n  // почему эту разметку подменять нельзя ('' = можно); list: путь из SOFT, доверяем ему скрипты вне main, как раньше\n  function pageTrouble(d, list) {\n    const m = getMain(d);\n    if (!m || !m.querySelector(':scope > .kp-page') || !d.querySelector('.kp-sidebar')) return 'незнакомая разметка';\n    if ([...m.querySelectorAll('script')].some((x) => !DATA.test(x.type))) return 'скрипты внутри main';\n    if (d.querySelector(BUSY)) return 'на странице таймеры или обработчики ui.js, их не снять';\n    if (d.querySelector('meta[http-equiv=\"refresh\" i]')) return 'страница перезагружает себя';\n    return list ? '' : ownScript(d);\n  }\n  // родной плеер сайта уже играл: его код что-то запомнил и может жить дальше, остановить его наверняка нечем\n  function nativeStarted() {\n    const mp = document.querySelector('media-player');\n    if (!mp) return false;\n    if (mp.paused === false || mp.currentTime > 0) return true;\n    return [...mp.querySelectorAll('video')].some((v) => !v.paused || v.currentTime > 0);\n  }\n  const casting = () => { try { return !!window.cast.framework.CastContext.getInstance().getCurrentSession(); } catch (e) { return false; } };\n  // можно ли подменить то, что открыто сейчас\n  let dirty = false;            // открыта напрямую страница со своими скриптами: их таймеры не снять\n  let shown = '';               // путь и запрос показанной страницы\n  const here = () => location.pathname + location.search;\n  function canLeave() {\n    if (dirty) return false;\n    const m = getMain(document);\n    if (!m || !m.querySelector(':scope > .kp-page') || !document.querySelector('.kp-sidebar') || document.querySelector(BUSY)) return false;\n    if (onFilm) return true;\n    if (nativeStarted() || casting()) return false;\n    const u = window.__uniplayer;\n    return !(m.querySelector('media-player') && u && u.claimed && !player());   // наш плеер стоит, а снять его нечем\n  }\n\n  // код ui.js сайта: берём из тега script (кэш браузера), компилируем один раз\n  let uiFn = null, uiLoad = null;\n  function loadUi() {\n    if (uiLoad) return uiLoad;\n    const sc = [...document.scripts].find((x) => /\\/ui\\.js(\\?|$)/.test(x.src));\n    uiLoad = (sc ? fetch(sc.src, { credentials: 'same-origin' }).then((r) => (r.ok ? r.text() : null)) : Promise.resolve(null))\n      .then((code) => { try { uiFn = code ? new Function('document', 'window', code) : null; } catch (e) { uiFn = null; } return uiFn; })\n      .catch(() => null);\n    return uiLoad;\n  }\n  // прогон ui.js для нового main (см. шапку)\n  let winBound = [];\n  function reinitUi(main) {\n    const real = document;\n    for (const [type, fn, o] of winBound) window.removeEventListener(type, fn, o);\n    winBound = [];\n    const wp = new Proxy(window, {\n      get(t, k) {\n        if (k === 'addEventListener') return (type, fn, o) => { winBound.push([type, fn, o]); t.addEventListener(type, fn, o); };\n        // подсказки ui.js делегированы на <html> первым прогоном; повторный добавлял бы Tooltip и MutationObserver на body при каждом переходе\n        if (k === 'matchMedia') return undefined;\n        const v = Reflect.get(t, k, t);\n        return typeof v === 'function' && !/^[A-Z]/.test(String(k)) ? v.bind(t) : v;\n      },\n      set(t, k, v) { t[k] = v; return true; },\n    });\n    let depth = 0;\n    const wrap = (nl) => {\n      const arr = [...nl];\n      arr.forEach = (cb, th) => Array.prototype.forEach.call([...nl], function () { depth++; try { return cb.apply(th, arguments); } finally { depth--; } });\n      return arr;\n    };\n    const dp = new Proxy(real, {\n      get(t, k) {\n        if (k === 'querySelectorAll') return (sel) => wrap(main.querySelectorAll(sel));\n        if (k === 'querySelector') return (sel) => main.querySelector(sel) || t.querySelector(sel);\n        if (k === 'addEventListener') return (type, fn, o) => { if (depth > 0) t.addEventListener(type, fn, o); };\n        const v = Reflect.get(t, k, t);\n        return typeof v === 'function' ? v.bind(t) : v;\n      },\n      set(t, k, v) { t[k] = v; return true; },\n    });\n    uiFn(dp, wp);\n  }\n\n  // ---------- мягкий фильм ----------\n  const html = document.documentElement;\n  const FILM_LIMIT = 30;        // предохранитель: после стольких фильмов в одном документе следующий открываем обычным переходом\n  const MOUNT_WAIT = 5000, CSS_WAIT = 1500;\n  let onFilm = false;           // сейчас мягко открыт фильм\n  let films = 0;\n  let cssAdded = [];\n  const why = (text) => { html.setAttribute('data-kpr-soft', text); console.info('[kp-softnav] обычный переход:', text); };\n  const player = () => { const u = window.__uniplayer, s = u && u.soft; return s && s.v === 1 ? s : null; };\n  // можно ли открыть этот фильм без перезагрузки прямо сейчас\n  function canFilm(path, quiet) {\n    if (quiet) { const s = player(); return !html.hasAttribute('data-kpr-nofilm') && films < FILM_LIMIT && !!s && s.ready(path); }\n    if (html.hasAttribute('data-kpr-nofilm')) return false;\n    if (films >= FILM_LIMIT) { why('предохранитель: ' + films + ' фильмов в документе'); return false; }\n    const s = player();\n    if (!s) { why('нет плеера, готового к мягкому переходу'); return false; }\n    if (!s.ready(path)) { why('плеер не готов открыть этот фильм'); return false; }\n    return true;\n  }\n  // Трейлер: video.js подключается только при первом открытии его вкладки, до этого ничего не качается.\n  let trailer = null;        // игрок video.js открытого фильма\n  let videoJs = null;        // промис загрузки video.js (один раз на документ)\n  function armTrailer(main, t) {\n    const v = main.querySelector('video#kpTrailerVideo');\n    if (!v || !t) return;\n    const film = films;\n    let setup = {};\n    try { setup = JSON.parse(v.getAttribute('data-setup') || '{}'); } catch (e) { /* пустые настройки *∕ }\n    v.removeAttribute('data-setup');   // иначе video.js поднял бы его сам\n    if (!setup.language) setup.language = t.lang;\n    const open = async () => {\n      for (const b of tabs) b.removeEventListener('click', open);\n      try {\n        if (!window.videojs && !videoJs) videoJs = new Promise((done, no) => {\n          const s = document.createElement('script');\n          s.src = t.js;\n          s.onload = done;\n          s.onerror = () => { videoJs = null; s.remove(); no(new Error('video.js не загрузился')); };\n          document.head.appendChild(s);\n        });\n        if (t.css) addCss([{ href: t.css }]).catch(() => {});\n        if (!window.videojs) await videoJs;\n        if (!onFilm || film !== films || !v.isConnected) return;\n        trailer = window.videojs(v, setup);\n      } catch (e) { console.warn('[kp-softnav] трейлер:', e && e.message); }\n    };\n    const tabs = [...main.querySelectorAll('[data-bs-target=\"#kpTrailer\"], [href=\"#kpTrailer\"]')];\n    for (const b of tabs) b.addEventListener('click', open);\n  }\n  // настоящий video создаём уже в живом документе, до вставки: источник не должен качаться, пока вкладку не открыли (у сайта так же)\n  function reviveVideo(root) {\n    for (const old of root.querySelectorAll ? root.querySelectorAll('kpr-video') : []) {\n      const v = document.createElement('video');\n      for (const a of old.attributes) if (a.name !== 'autoplay') v.setAttribute(a.name, a.value);\n      v.setAttribute('preload', 'none');\n      v.append(...old.childNodes);\n      old.replaceWith(v);\n    }\n    return root;\n  }\n  // фильм, открытый без подмены (прямая ссылка, F5): на странице родной плеер сайта, он ещё не запускался\n  const directFilm = () => !onFilm && !!document.querySelector('main#content media-player');\n  function stopNative() {\n    const mp = document.querySelector('main#content media-player');\n    if (!mp) return;\n    try { if (mp.pause) mp.pause(); } catch (e) { /* не играл *∕ }\n    try { if (mp.destroy) mp.destroy(); } catch (e) { console.warn('[kp-softnav] родной плеер:', e && e.message); }\n    (mp.closest('.player-shell') || mp).remove();\n    try {   // трейлер: video.js поднял его сам по data-setup\n      const all = window.videojs && window.videojs.getPlayers && window.videojs.getPlayers();\n      for (const k of Object.keys(all || {})) if (all[k]) all[k].dispose();\n    } catch (e) { console.warn('[kp-softnav] трейлер:', e && e.message); }\n    for (const v of document.querySelectorAll('main#content video')) v.pause();\n    // данные первого фильма вне main: их читают другие модули, после ухода они ничьи\n    for (const x of document.querySelectorAll('script:not([src])')) if (x.textContent.includes('window.PLAYER_PLAYLIST')) x.remove();\n  }\n  function leaveFilm() {\n    const direct = directFilm();\n    onFilm = false;\n    if (trailer) { try { trailer.dispose(); } catch (e) { console.warn('[kp-softnav] трейлер:', e && e.message); } trailer = null; }\n    try { const s = player(); if (s) s.unmount(); } catch (e) { console.error('[kp-softnav]', e); }\n    if (direct) stopNative();\n    dropExtra();\n    dropCss(cssAdded);\n  }\n  // окна и данные прошлой страницы вне main\n  function dropExtra() {\n    const x = document.getElementById('kpr-film-extra');\n    if (x) x.remove();\n    const old = document.querySelectorAll('body > .modal[id^=\"kp\"]');\n    if (!old.length) return;\n    for (const m of old) m.remove();\n    for (const b of document.querySelectorAll('body > .modal-backdrop')) b.remove();\n    document.body.classList.remove('modal-open');\n    document.body.style.removeProperty('overflow');\n    document.body.style.removeProperty('padding-right');\n  }\n  function dropCss(nodes) {\n    for (const n of nodes) n.remove();\n    cssAdded = cssAdded.filter((n) => !nodes.includes(n));\n  }\n  // стили обычной страницы, которых нет в документе (свои добавленные не в счёт: они уходят вместе с прошлой страницей)\n  function pageCss(d) {\n    const have = new Set();\n    for (const n of document.querySelectorAll('link[rel=\"stylesheet\"], head style')) if (!cssAdded.includes(n)) have.add(n.href || n.textContent);\n    const out = [];\n    for (const n of d.querySelectorAll('link[rel=\"stylesheet\"], head style')) {\n      const at = n.getAttribute('href');\n      const key = at ? new URL(at, location.href).href : n.textContent;\n      if (!have.has(key)) out.push(at ? { href: key, media: n.media } : { text: key });\n    }\n    return out;\n  }\n  // стили страницы фильма, которых нет у списка; false в промисе = не загрузились\n  function addCss(css) {\n    return Promise.all(css.map((c) => new Promise((done) => {\n      const n = document.createElement(c.href ? 'link' : 'style');\n      cssAdded.push(n);\n      if (!c.href) { n.textContent = c.text; document.head.appendChild(n); return done(); }\n      const t = setTimeout(() => done(new Error('стиль страницы фильма не загрузился')), CSS_WAIT);\n      n.rel = 'stylesheet'; if (c.media) n.media = c.media;\n      n.onload = () => { clearTimeout(t); done(); };\n      n.onerror = () => { clearTimeout(t); done(new Error('стиль страницы фильма не загрузился')); };\n      n.href = c.href;\n      document.head.appendChild(n);\n    }))).then((r) => { const bad = r.find(Boolean); if (bad) throw bad; });\n  }\n  // то, что у фильма лежит вне main: текст скрипта с данными (его читают другие модули, он не выполняется) и окна\n  function addExtra(film) {\n    const box = document.createElement('div');\n    box.id = 'kpr-film-extra';\n    const s = document.createElement('script');\n    s.type = 'text/plain';\n    s.textContent = film.source;\n    box.appendChild(s);\n    for (const m of film.modals) box.appendChild(document.importNode(m, true));\n    document.body.appendChild(box);\n  }\n  function copyCsrf(doc) {\n    for (const n of ['csrf-param', 'csrf-token']) {\n      const from = doc.querySelector('meta[name=\"' + n + '\"]'), to = document.querySelector('meta[name=\"' + n + '\"]');\n      if (from && to) to.setAttribute('content', from.getAttribute('content'));\n    }\n  }\n\n  // ---------- страница фильма заранее ----------\n  // Курсор задержался на карточке (или нажата кнопка): один тихий запрос страницы, клик заберёт готовую. Одна страница, не дольше\n  // PRE_TTL и на один переход: в ней место просмотра. Во время игры, в скрытой вкладке и при экономии трафика запросов нет.\n  const PRE_WAIT = 250, PRE_TTL = 20000, PRE_MAX = 10, PRE_LEAVE = 150;\n  let pre = null;            // { href, at, done, ctl, promise }\n  let preTimer = 0, leaveTimer = 0, overHref = '';\n  const preTimes = [];       // запросы по наведению за последнюю минуту\n  let styled = false;        // стили фильма уже взяты заранее: они общие, страницу второй раз не разбираем\n  let prepared = false;      // библиотеки плеера разобраны\n  const tell = (id, text) => {\n    if (html.getAttribute('data-kpr-pre') === id) html.removeAttribute('data-kpr-pre');\n    document.dispatchEvent(new CustomEvent('kpr:film-html', { detail: id + '\\n' + text }));   // строка проходит между мирами: durations.js\n  };\n  function dropPre() {\n    const p = pre;\n    pre = null;\n    if (p && !p.done) { p.ctl.abort(); p.told = true; tell(p.id, ''); }\n  }\n  function takePre(href) {\n    const p = pre;\n    if (!p || p.href !== href || Date.now() - p.at >= PRE_TTL) { dropPre(); return null; }\n    pre = null;\n    return p.promise;\n  }\n  function preAllowed() {\n    if (document.visibilityState !== 'visible' || (navigator.connection && navigator.connection.saveData)) return false;\n    return ![...document.querySelectorAll('video')].some((v) => !v.paused && !v.ended);\n  }\n  // один раз на документ: разобрать Artplayer и hls.js, пока браузер свободен\n  function preparePlayer() {\n    if (prepared) return;\n    prepared = true;\n    const run = () => { const s = player(); if (s && s.prepare) s.prepare(); };\n    if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 1000 }); else setTimeout(run, 50);\n  }\n  function preStyles(text, url) {\n    if (styled) return;\n    try {\n      const doc = new DOMParser().parseFromString(text.replace(/<(\\/?)video(?=[\\s/>])/gi, '<$1kpr-video'), 'text/html');\n      for (const c of kpFilm.read(doc, url, document).css) {\n        if (!c.href) continue;\n        const n = document.createElement('link');\n        n.rel = 'preload'; n.as = 'style'; n.href = c.href;\n        if (c.media) n.media = c.media;\n        document.head.appendChild(n);\n      }\n      styled = true;\n    } catch (e) { /* незнакомая страница: клик разберётся сам *∕ }\n  }\n  function preload(href, pressed) {\n    const now = Date.now();\n    if (pre && pre.href === href && now - pre.at < PRE_TTL) return;\n    dropPre();\n    const path = new URL(href).pathname;\n    const m = path.match(/^\\/item\\/view\\/(\\d+)/);\n    if (!m || !preAllowed() || !canFilm(path, true)) return;\n    while (preTimes.length && now - preTimes[0] >= 60000) preTimes.shift();\n    if (!pressed) { if (preTimes.length >= PRE_MAX) return; preTimes.push(now); }\n    preparePlayer();\n    const p = { href, id: m[1], at: now, done: false, ctl: new AbortController() };\n    pre = p;\n    html.setAttribute('data-kpr-pre', p.id);\n    p.promise = fetch(href, { credentials: 'same-origin', priority: 'low', signal: p.ctl.signal }).then(async (r) => {\n      const text = await r.text();\n      p.done = true;\n      if (!r.ok) { if (pre === p) pre = null; tell(p.id, ''); return null; }\n      tell(p.id, text);\n      if (pre === p) setTimeout(() => preStyles(text, r.url), 0);\n      return { url: r.url, ok: true, status: r.status, text: async () => text };\n    }).catch(() => {   // молча: по клику будет обычный запрос\n      if (pre === p) pre = null;\n      if (!p.told) tell(p.id, '');   // и тогда, когда запрос уже забрал клик: durations.js не должен ждать зря\n      return null;\n    });\n  }\n  // row: для наведения вся строка списка (.kp-item-row) считается карточкой, как в durations.js; нажатие только по ссылке\n  const filmHref = (e, row) => {\n    let a = e.target && e.target.closest ? e.target.closest('a[href]') : null;\n    if (!a && row && e.target && e.target.closest) {\n      const r = e.target.closest('.kp-item-row');\n      a = r && [...r.querySelectorAll('a[href]')].find((x) => kpFilm.isFilm(x.pathname));\n    }\n    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || a.hasAttribute('data-method') || a.hasAttribute('data-bs-toggle')) return '';\n    let u; try { u = new URL(a.href, location.href); } catch (er) { return ''; }\n    return u.origin === location.origin && !u.hash && kpFilm.isFilm(u.pathname) && canLeave() ? u.href : '';\n  };\n  const plainMouse = (e) => e.pointerType === 'mouse' && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;\n  function over(href) {\n    if (href === overHref) return;\n    overHref = href;\n    clearTimeout(preTimer);\n    clearTimeout(leaveTimer);\n    if (pre && pre.href === href) return;\n    // между постером и названием одной карточки курсор проходит по пустому месту: начатый запрос отменяем не сразу\n    if (pre && !pre.done) leaveTimer = setTimeout(dropPre, href ? 0 : PRE_LEAVE);\n    if (href) preTimer = setTimeout(() => preload(href, false), PRE_WAIT);\n  }\n  document.addEventListener('pointerover', (e) => { if (plainMouse(e)) over(filmHref(e, true)); }, { capture: true, passive: true });\n  document.addEventListener('pointerout', (e) => { if (!e.relatedTarget) over(''); }, { capture: true, passive: true });\n  document.addEventListener('pointerdown', (e) => {\n    // ⌘-щелчок или средняя кнопка: фильм открывается в новой вкладке, ждущий запрос не нужен\n    if (e.button !== 0 || !plainMouse(e)) { clearTimeout(preTimer); return; }\n    const href = filmHref(e);\n    if (!href) return;\n    clearTimeout(preTimer);\n    clearTimeout(leaveTimer);\n    preload(href, true);\n  }, { capture: true, passive: true });\n\n  let seq = 0, ctl = null;\n  // прокрутка записей истории: ключ записи хранится в history.state.k, позиции в памяти страницы\n  let nextK = 1, curK = 0, busy = false;\n  const ys = {};\n  window.addEventListener('scroll', () => { if (!busy && curK) ys[curK] = window.scrollY; }, { passive: true });\n  const mark = () => { const k = nextK++; curK = k; return { ksn: 1, k }; };\n\n  // пункт сайдбара и нижней панели: «активный» берём из ответа сервера\n  function syncActive(doc) {\n    for (const sel of ['.kp-sidebar a.kp-nav-link[href]', 'nav.kp-tabbar a.kp-tab[href]']) {\n      const fresh = new Map();\n      for (const a of doc.querySelectorAll(sel)) fresh.set(a.getAttribute('href'), a);\n      for (const a of document.querySelectorAll(sel)) {\n        const f = fresh.get(a.getAttribute('href'));\n        if (!f) continue;\n        a.classList.toggle('active', f.classList.contains('active'));\n        if (f.hasAttribute('aria-current')) a.setAttribute('aria-current', f.getAttribute('aria-current')); else a.removeAttribute('aria-current');\n      }\n    }\n  }\n\n  function closeMobileMenu() {\n    const oc = document.getElementById('kpSidebar');\n    if (oc && oc.classList.contains('show') && window.bootstrap && window.bootstrap.Offcanvas) {\n      const inst = window.bootstrap.Offcanvas.getInstance(oc);\n      if (inst) inst.hide();\n    }\n  }\n\n  // шапка при подмене остаётся, поэтому подсказки поиска закрываем сами, родным для ui.js способом: Esc в поле.\n  // Открыли фильм: запрос больше не нужен, поле пустое, как после обычной загрузки\n  function closeSuggest(film) {\n    const q = document.querySelector('.kp-topbar form[data-kp-typeahead] input[name=\"query\"]');\n    if (!q) return;\n    q.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));\n    if (film) q.value = '';\n    q.blur();\n  }\n\n  // kind: 'push' (клик, форма) | 'pop' (назад/вперёд); y — позиция прокрутки для 'pop'\n  async function go(href, kind, y) {\n    const my = ++seq;\n    busy = true;\n    if (ctl) ctl.abort();\n    ctl = new AbortController();\n    clearTimeout(preTimer);\n    clearTimeout(leaveTimer);\n    const early = takePre(href);   // взятая раз, второй раз не используется\n    overHref = '';\n    if (onFilm || directFilm()) leaveFilm();   // до запроса: звук замолкает в момент нажатия\n    html.removeAttribute('data-kpr-soft');\n    const main = getMain(document);\n    if (main) main.classList.add('ksn-busy');\n    const wantFilm = kpFilm.isFilm(new URL(href, location.href).pathname);\n    closeSuggest(wantFilm);\n    let doc = null, final = null, film = null, moved = false;\n    const oldCss = cssAdded.slice();   // стили прошлой страницы держим до самой подмены\n    // обычный переход; после смены адреса и при «назад»/«вперёд» — без новой записи в истории\n    const hard = (to, text) => {\n      busy = false;\n      why(text);\n      if (moved || kind === 'pop') location.replace(to); else location.href = to;\n    };\n    try {\n      if (wantFilm && !canFilm(new URL(href, location.href).pathname)) throw new Error(html.getAttribute('data-kpr-soft') || 'фильм без плеера');\n      const r = (early && await early) || await fetch(href, { credentials: 'same-origin', signal: ctl.signal });\n      if (my !== seq) return;\n      final = new URL(r.url);\n      if (!r.ok) throw new Error('ответ ' + r.status);\n      const list = isSoftPath(final.pathname);\n      if (final.origin !== location.origin || (wantFilm ? !kpFilm.isFilm(final.pathname) : !isPagePath(final.pathname))) throw new Error('перенаправление');\n      const type = r.headers && r.headers.get('content-type');\n      if ((type && !/html/i.test(type)) || (r.headers && /attachment/i.test(r.headers.get('content-disposition') || ''))) { ctl.abort(); throw new Error('это файл, а не страница'); }\n      const text = await r.text();\n      // с настоящим <video><source> разобранный документ остаётся в памяти навсегда (проверено замером), поэтому тег прячем до разбора\n      doc = new DOMParser().parseFromString(wantFilm ? text.replace(/<(\\/?)video(?=[\\s/>])/gi, '<$1kpr-video') : text, 'text/html');\n      if (wantFilm) film = kpFilm.read(doc, final.href, document);\n      else { const bad = pageTrouble(doc, list); if (bad) throw new Error(bad); if (list) learn(doc); }\n      if (!(await loadUi())) throw new Error('не загрузился ui.js');\n      if (my === seq) await addCss(film ? film.css : pageCss(doc));\n    } catch (e) {\n      if (my !== seq) return;   // за это время нажали другое\n      if (film) leaveFilm();\n      return hard(href, e && e.message === 'Failed to fetch' ? 'нет сети' : String(e && e.message));\n    }\n    if (my !== seq) return;\n    if (!main) return hard(href, 'нет main');\n    try {\n      const page = film ? 'film' : 'list';\n      document.dispatchEvent(new CustomEvent('kp-softnav:before', { detail: { url: final.href, kind, page } }));\n      // иначе при «назад» браузер сам прокручивает ещё старую страницу; перед перезагрузкой режим возвращается\n      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';\n      if (kind === 'push') {\n        if (final.href === location.href) history.replaceState(mark(), '', final.href);\n        else history.pushState(mark(), '', final.href);\n        moved = true;\n      }\n      shown = here();\n      // всплывашки быстрого выбора (range-sliders) привязаны к старым спискам: убираем, новые создадутся сами\n      for (const q of document.querySelectorAll('.qp')) q.remove();\n      const nm = getMain(doc);\n      for (const x of nm.querySelectorAll('script')) x.remove();\n      const dim = +window.getComputedStyle(main).opacity;\n      dropCss(oldCss);\n      dropExtra();\n      const modals = film ? [] : [...doc.querySelectorAll('body > .modal')];\n      main.className = nm.className.replace(/\\bksn-busy\\b/g, '');\n      main.replaceChildren(...[...nm.childNodes].map((n) => reviveVideo(document.importNode(n, true))));\n      main.classList.remove('ksn-busy');\n      fadeIn(main, dim);\n      copyCsrf(doc);\n      if (film) addExtra(film); else if (modals.length) addExtra({ source: '', modals });\n      syncActive(doc);\n      reinitUi(main);\n      closeMobileMenu();\n      if (doc.title) document.title = doc.title;\n      const top = kind === 'pop' ? (y || 0) : 0;   // «назад» встаёт на своё место до первого кадра\n      window.scrollTo({ top, behavior: 'instant' });\n      if (film) {\n        // клик во время плавной прокрутки: её остаток доезжает уже по новой странице\n        requestAnimationFrame(() => { if (onFilm) window.scrollTo({ top, behavior: 'instant' }); });\n        onFilm = true; films++;   // до mount: «назад» во время сборки должно снять плеер\n        armTrailer(main, film.trailer);\n        let timer = 0;\n        await Promise.race([\n          player().mount(film.data),\n          // предел только на сборку: если плеер уже на странице, а долго грузится поток (загрузка «сразу», медленная сеть), не перезагружаем\n          new Promise((done, no) => { timer = setTimeout(() => { if (!main.querySelector('.up-root')) no(new Error('плеер не ответил')); }, MOUNT_WAIT); }),\n        ]).finally(() => clearTimeout(timer));\n        if (my !== seq) return;\n      }\n      window.scrollTo({ top, behavior: 'instant' });   // плеер изменил высоту страницы\n      busy = false;\n      document.dispatchEvent(new CustomEvent('kp-softnav:load', { detail: { url: final.href, kind, page } }));\n    } catch (e) {\n      if (my !== seq) return;\n      console.error('[kp-softnav]', e);\n      if (onFilm) leaveFilm();\n      moved = true;\n      hard(location.href, String(e && e.message));\n    }\n  }\n\n  function init() {\n    if (!history.pushState) return;\n    shown = here();\n    // до первого перехода: что на открытой странице. Списки и фильм принимаются как есть, у остальных ищем свои скрипты\n    if (isSoftPath(location.pathname) || kpFilm.isFilm(location.pathname)) learn(document);\n    else dirty = !!ownScript(document);\n    // помечаем текущую запись: назад/вперёд между страницами этого документа идут без перезагрузки\n    if (canLeave()) {\n      loadUi();\n      try {\n        if (!history.state || !history.state.ksn) history.replaceState(Object.assign({}, history.state, mark()), '');\n        else { curK = history.state.k || 0; if (curK >= nextK) nextK = curK + 1; }\n      } catch (e) { /* ignore *∕ }\n    }\n  }\n  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();\n\n  // адрес, который можно открыть подменой ('' = обычный переход)\n  function softTarget(href) {\n    let u; try { u = new URL(href, location.href); } catch (er) { return ''; }\n    if (u.origin !== location.origin || u.hash || !/^https?:$/.test(u.protocol)) return '';\n    const filmLink = kpFilm.isFilm(u.pathname);\n    if (!filmLink && !isPagePath(u.pathname)) return '';\n    if (!canLeave() || (filmLink && !canFilm(u.pathname))) return '';\n    return u.href;\n  }\n  // на window и на всплытии: обработчики сайта (ui.js, yii.js, Bootstrap) отрабатывают раньше, их ссылки не трогаем\n  const onClick = (e) => {\n    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;\n    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;\n    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || a.hasAttribute('data-method') || a.hasAttribute('data-confirm') || a.hasAttribute('data-bs-toggle')) return;\n    const raw = a.getAttribute('href');\n    if (raw.startsWith('#') || raw.endsWith('#')) return;\n    const to = softTarget(a.href);\n    if (!to) return;\n    e.preventDefault();\n    go(to, 'push');\n  };\n  window.addEventListener('click', onClick);\n  // плашки на плеере (жанр, год): плеер не выпускает их щелчки наружу, поэтому они берутся на перехвате\n  document.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('.up-root')) onClick(e); }, true);\n  // Enter по выбранной подсказке поиска: ui.js уходит сам через location.href, перехватываем раньше него\n  document.addEventListener('keydown', (e) => {\n    if (e.key !== 'Enter' || e.metaKey || e.ctrlKey || !e.target.closest) return;\n    const f = e.target.closest('form[data-kp-typeahead]');\n    const a = f && f.querySelector('[role=\"option\"].active a[href]');\n    if (!a || a.closest('[hidden]')) return;\n    const to = softTarget(a.href);\n    if (!to) return;\n    e.preventDefault();\n    e.stopPropagation();\n    go(to, 'push');\n  }, true);\n\n  // формы с GET (фильтры, поиск, история, киноблог): ui.js слушает submit позже нас и собирает диапазоны «от;до»\n  // у фильтров, поэтому адрес читаем после него\n  document.addEventListener('submit', (e) => {\n    const f = e.target;\n    if (e.defaultPrevented || !(f instanceof HTMLFormElement) || (f.method || 'get').toLowerCase() !== 'get' || (f.target && f.target !== '_self')) return;\n    const sub = e.submitter;\n    if (sub && (sub.name || sub.hasAttribute('formaction') || sub.hasAttribute('formmethod') || sub.hasAttribute('formtarget'))) return;   // «Мне повезёт» и т.п.\n    if (!canLeave()) return;\n    let act; try { act = new URL(f.getAttribute('action') || location.pathname, location.href); } catch (er) { return; }\n    if (act.origin !== location.origin || !isPagePath(act.pathname)) return;\n    e.preventDefault();\n    setTimeout(() => {\n      const u = new URL(act.href);\n      u.search = new URLSearchParams(new FormData(f)).toString();\n      go(u.href, 'push');\n    }, 0);\n  }, true);\n\n  window.addEventListener('pagehide', () => { if ('scrollRestoration' in history) history.scrollRestoration = 'auto'; });\n  window.addEventListener('popstate', (e) => {\n    // тот же фильм под другим адресом: Плеер после play сам дописывает к нему /sNeM\n    const film = (p) => (kpFilm.isFilm(p) ? (p.match(/\\/item\\/view\\/(\\d+)/) || [])[1] : '');\n    const id = film(location.pathname);\n    const samePage = here() === shown || (!!id && id === film(shown.split('?')[0]));\n    if (!e.state || !e.state.ksn) {\n      // запись без нашей отметки (якорь): браузер не меняет страницу сам, а на экране может быть уже другая\n      if (shown && !samePage) location.reload();\n      return;\n    }\n    // та же запись той же страницы (вышли из «Настроек оформления» поверх неё или вернулись в них): подменять нечего\n    if (!busy && e.state.k === curK && samePage) return;\n    if (!canLeave()) { location.reload(); return; }\n    busy = true; curK = e.state.k || 0;\n    go(location.href, 'pop', ys[curK]);\n  });\n})();"],
    ['Прыжок из поиска', R.val('jump'), "const kpFind = (() => {\n  const ROMAN = { ii: 2, iii: 3, iv: 4, v: 5, vi: 6, vii: 7, viii: 8, ix: 9 };\n  const plain = (s) => String(s || '').normalize('NFD').replace(/\\p{M}+/gu, '').toLowerCase().replace(/ß/g, 'ss').replace(/æ/g, 'ae').replace(/ø/g, 'o').replace(/&/g, ' and ')\n    .trim().replace(/^(?:(?:the|an?|le|la|les|un|une|der|die|das|el|los|las|il|lo) |l['’])/, '')\n    .split(/[^\\p{L}\\p{N}]+/u).map((w) => ROMAN[w] || w).join('');\n  const parts = (s) => String(s || '').split(' / ').map((x) => plain(x.replace(/\\s*\\((?:19|20)\\d\\d\\)\\s*$/, ''))).filter(Boolean);\n  // «The Conjuring 2: The Enfield Poltergeist» -> «The Conjuring 2». Номер или «часть» после двоеточия — другой фильм серии: не режем\n  function short(orig) {\n    const s = String(orig || ''), i = s.indexOf(':');\n    if (i < 0 || /\\d|\\b(?:part|chapter|vol|volume|episode|book|[ivx]{2,})\\b|часть|глава/i.test(s.slice(i + 1))) return '';\n    const head = plain(s.slice(0, i));\n    return head.length >= 4 ? head : '';\n  }\n  // что набрать в поиске сайта: «русское / оригинал», как у кнопки Кинопоиска; иероглифы и прочее — только русское\n  function query(ru, orig) {\n    const latin = /^[\\x20-\\u024f\\u2018-\\u201d]+$/.test(orig || '');\n    if (ru && orig && latin && plain(ru) !== plain(orig)) return `${ru} / ${orig}`;\n    return ru || orig || '';\n  }\n  // rows: что в выдаче (сериалы и 3D вызывающий уже убрал); want: { ru, orig, year }.\n  // Ответ: { state: 'yes', row } | { state: 'no' } | { state: 'doubt' }. Совпадение: точный год и (русское или оригинал).\n  function pick(rows, want) {\n    const ru = parts(want.ru), orig = parts(want.orig), head = short(want.orig);\n    const hits = rows.map((row) => {\n      const names = new Set((row.names || []).flatMap(parts));\n      return { row, ru: ru.some((n) => names.has(n)), orig: orig.some((n) => names.has(n)), head: !!head && names.has(head) };\n    }).filter((h) => h.ru || h.orig || h.head);\n    const same = hits.filter((h) => h.row.year === want.year);\n    // короткое название без русского совпадения — только если кандидат один\n    let cand = same.filter((h) => h.ru || h.orig);\n    if (!cand.length && same.length === 1) cand = same;\n    if (hits.some((h) => !h.row.year)) return { state: 'doubt' };\n    if (cand.length > 1) cand = cand.filter((h) => h.ru && (h.orig || h.head));   // решает второе название\n    if (cand.length === 1) return { state: 'yes', row: cand[0].row };\n    return { state: same.length || hits.some((h) => Math.abs(h.row.year - want.year) <= 1) ? 'doubt' : 'no' };\n  }\n  // kind — подпись вида на карточке, href — куда она ведёт, meta — строки под названием (годы, сезоны)\n  const serial = ({ kind, href, meta }) => /сериал|шоу/i.test(kind || '') || /\\/s[1-9]\\d*e\\d+/.test(href || '')\n    || /\\d+\\s*(сезон|сери[яий]|эпизод)|(сезон|серия|эпизод)\\s*\\d/i.test(meta || '');\n  return { plain, parts, query, pick, serial };\n})();\n\n(function () {\n  'use strict';\n\n  const WAIT = 3000;   // мс — сколько ждём результатов, если они дорисовываются позже\n  const SETTLE = 300;  // мс тишины в DOM, после которой пересчитываем\n\n  const ID_RE = /\\/item\\/view\\/(\\d+)/;\n  const CARD_SEL = '.kp-item-row, a.kp-poster';\n  const MAIN_SEL = 'main#content, .kp-main';\n\n  // год и оригинальное название из Кинопоиска (kinopoisk-watch-buttons кладёт их в хеш: #kpy=2012&kpo=El+cuerpo);\n  // kpx=1 добавляет блок «Ещё похожие» (similar.js): прыгать только при точном названии\n  let hint = { year: 0, orig: '', exact: false };\n  const readHint = () => {\n    const h = new URLSearchParams(location.hash.replace(/^#/, ''));\n    const y = (h.get('kpy') || '').trim();\n    return { year: /^\\d{4}$/.test(y) ? +y : 0, name: (h.get('kpn') || '').trim(), orig: (h.get('kpo') || '').trim(), exact: h.get('kpx') === '1', serial: h.get('kps') === '1' };\n  };\n\n  // уникальные фильмы в основной части страницы: id → { href, el (карточка) }\n  function collect() {\n    const found = new Map();\n    const add = (a, card) => {\n      if (!a || a.closest('.kp-typeahead, nav, aside, header')) return;\n      const href = a.getAttribute('href') || '';\n      const m = href.match(ID_RE);\n      if (m && !found.has(m[1])) found.set(m[1], { href, el: card || a.closest('.kp-item-row, a.kp-poster, li, article') });\n    };\n\n    document.querySelectorAll(MAIN_SEL).forEach(main => {\n      const cards = main.querySelectorAll(CARD_SEL);\n      if (cards.length) {\n        // карточки: постер-ссылка (Durations прячет её в .tr-row-poster — поэтому без «>»)\n        cards.forEach(c => add(c.matches('a') ? c : (c.querySelector('.kp-item-row-poster[href]') || c.querySelector('a[href*=\"/item/view/\"]')), c));\n      } else {\n        // карточек нет — на всякий случай любые ссылки на фильмы\n        main.querySelectorAll('a[href*=\"/item/view/\"]').forEach(a => add(a));\n      }\n    });\n    return found;\n  }\n\n  // ---------- год и названия в карточке ----------\n  // «2012», «2012 г.», «2008–2013», «2011 – …»: токен-год целиком (берём первый год = старт сериала).\n  // «Blade Runner 2049» годом не считается — только отдельный токен или «(…2012…)».\n  const YEAR_TOKEN = /^(\\d{4})(?:\\s*(?:г\\.?|год))?(?:\\s*[–—-]\\s*(?:\\d{4}|\\.{2,3}|…|н\\.\\s?в\\.?)?)?$/i;\n  const okYear = (y) => (y >= 1880 && y <= new Date().getFullYear() + 5 ? y : 0);\n\n  function yearFromText(txt) {\n    for (const part of txt.split(/[·•|,;/\\n\\r\\t]+/)) {\n      const m = part.trim().match(YEAR_TOKEN);\n      if (m && okYear(+m[1])) return +m[1];\n    }\n    // «El cuerpo (2012)», «(сериал, 2008–2013)»\n    const p = txt.match(/\\([^()]*?(?<!\\d)((?:19|20)\\d\\d)(?!\\d)[^()]*\\)/);\n    return p && okYear(+p[1]) ? +p[1] : 0;\n  }\n\n  // null — год в карточке найти не удалось\n  function cardYear(el) {\n    if (!el) return null;\n    const rootText = (n) => n.textContent.replace(/\\s+/g, ' ').trim();\n    const SKIP = '.kp-item-row-plot, .kp-item-row-title, [class*=\"plot\"], [class*=\"title\"], [class*=\"rating\"], [class*=\"genre\"]';\n    // подзаголовок последним: там оригинальное название, а фильм может называться годом («1917», «2012»)\n    const sel = [\n      '.kp-item-row-meta',\n      '[itemprop=\"datePublished\"], time, [class*=\"year\" i]',\n      '.kp-item-row-sub',\n    ];\n    for (const q of sel) {\n      for (const n of el.querySelectorAll(q)) {\n        const y = yearFromText(rootText(n));\n        if (y) return y;\n      }\n    }\n    // листья карточки с текстом, равным году (вне названия, сюжета и рейтинга)\n    for (const n of el.querySelectorAll('*')) {\n      if (n.children.length || n.closest(SKIP)) continue;\n      const y = yearFromText(rootText(n));\n      if (y) return y;\n    }\n    // «Название (2012)» в заголовке\n    const t = el.querySelector('.kp-item-row-title, [class*=\"title\"]') || (el.matches('a') ? el : null);\n    const m = t && rootText(t).match(/\\(([^()]*)\\)\\s*$/);\n    const y = m && m[1].match(/(?:^|[^\\d])((?:19|20)\\d\\d)(?!\\d)/);\n    return y && okYear(+y[1]) ? +y[1] : null;\n  }\n\n  const norm = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^\\p{L}\\p{N}]+/gu, '');\n\n  // названия карточки: заголовок, подзаголовок и их части по « / »\n  function cardNames(el) {\n    if (!el) return [];\n    const out = new Set();\n    el.querySelectorAll('.kp-item-row-title, .kp-item-row-name, .kp-item-row-sub, [class*=\"title\"]').forEach(n => {\n      const t = n.textContent.replace(/\\s+/g, ' ').trim();\n      if (!t) return;\n      out.add(norm(t));\n      t.split(/\\s\\/\\s|\\/|\\|/).forEach(p => out.add(norm(p.replace(/\\(\\s*(?:19|20)\\d\\d[^)]*\\)/g, ''))));\n    });\n    out.delete('');\n    return [...out];\n  }\n\n  // решение по результатам: href для прыжка или null. Скрытые карточки (catalog.js) считаются наравне с видимыми: иначе из двух\n  // результатов после скрытия остался бы «единственный», и открылся бы не тот фильм. В сам похороненный фильм не прыгаем.\n  function pick(found) {\n    const f = best(found);\n    return f && !(f.el && f.el.closest('[data-riki-hide=\"grave\"]')) ? f.href : null;\n  }\n  // Фильм выбран из базы, а не набран человеком: прыгаем по общему правилу (shared/kp-find.js): точный год и русское или\n  // оригинальное название. Ищем фильм — сериалы не считаются, ищем сериал (kps=1) — считаются только они; 3D никогда. Сомнение = выдача\n  const rawNames = (el) => (el ? [...el.querySelectorAll('.kp-item-row-name, .kp-item-row-sub, [class*=\"title\"]')].map(n => n.textContent.replace(/\\s+/g, ' ').trim()) : []);\n  function exact(found) {\n    const kind = (f) => (f.el && f.el.querySelector('.kp-type')?.textContent) || '';\n    const meta = (f) => (f.el ? [...f.el.querySelectorAll('.kp-item-row-meta, .kp-poster-sub, time, [class*=\"year\"]')].map((n) => n.textContent).join(' · ') : '');\n    const rows = [...found.values()].filter(f => !/3d/i.test(kind(f)) && kpFind.serial({ kind: kind(f), href: f.href, meta: meta(f) }) === hint.serial).map(f => ({ f, names: rawNames(f.el), year: cardYear(f.el) }));\n    // в ссылке без kpn (сохранённой раньше) названием служит сам запрос\n    const r = kpFind.pick(rows, { ru: hint.name || new URLSearchParams(location.search).get('query') || '', orig:hint.orig || hint.name, year: hint.year });\n    return r.state === 'yes' ? r.row.f : null;\n  }\n  function best(found) {\n    if (hint.exact) return exact(found);\n    if (found.size === 1) return [...found.values()][0];\n    if (found.size < 2 || !hint.year) return null;\n\n    // год у всех карточек должен быть определён: иначе неизвестная может оказаться нужной\n    const rows = [...found.values()].map(f => ({ f, year: cardYear(f.el) }));\n    if (rows.some(r => r.year === null)) return null;\n\n    let hit = rows.filter(r => r.year === hint.year); // ±1 год — не совпадение\n    if (hit.length > 1 && hint.orig) {\n      const o = norm(hint.orig);\n      if (o) hit = hit.filter(r => cardNames(r.f.el).includes(o));\n    }\n    return hit.length === 1 ? hit[0].f : null;\n  }\n\n  let done = false;\n\n  // true — решение принято (прыгнули или результатов больше одного)\n  function check() {\n    if (done) return true;\n    const found = collect();\n    if (found.size === 0) return false; // пока пусто — ждём\n    done = true;\n    const href = pick(found);\n    if (href) location.replace(new URL(href, location.href));\n    return true;\n  }\n\n  let stopWatch = null;   // остановка наблюдения прошлого запуска (мягкий переход успел сменить страницу)\n\n  // soft — запуск после мягкого перехода по поиску (назад/вперёд при этом не прыгаем: событие с kind 'pop')\n  function start(soft) {\n    // только /item/search с непустым query\n    if (location.pathname.replace(/\\/+$/, '') !== '/item/search') return;\n    if (!(new URLSearchParams(location.search).get('query') || '').trim()) return;\n    // вернулись «Назад»/«Вперёд» — не прыгаем, иначе петля\n    if (!soft && performance.getEntriesByType('navigation')[0]?.type === 'back_forward') return;\n    if (stopWatch) stopWatch();\n    hint = readHint();\n    done = false;\n    if (check()) return;\n\n    // результатов ещё нет — наблюдаем до WAIT мс, считаем после затишья\n    let timer = null;\n    const obs = new MutationObserver(() => {\n      clearTimeout(timer);\n      timer = setTimeout(() => { if (check()) stop(); }, SETTLE);\n    });\n    const stop = () => { obs.disconnect(); clearTimeout(timer); done = true; stopWatch = null; };\n    stopWatch = stop;\n    obs.observe(document.body, { childList: true, subtree: true });\n    setTimeout(() => { if (stopWatch === stop) { check(); stop(); } }, WAIT);\n  }\n\n  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => start(false));\n  else start(false);\n  document.addEventListener('kp-softnav:load', (e) => { if (e.detail && e.detail.kind === 'push') start(true); });\n})();"],
  ].filter((m) => m[1]);
  const code = '(function(){var L="[Kinopub: редизайн]";\n' + pageModules.map((m) =>
    'try{' + m[2] + '\n}catch(e){console.error(L,"модуль «' + m[0] + '» упал:",e);}').join('\n') +
    '\ndocument.documentElement.setAttribute("data-kpr-page","1");})();';
  try {
    const sc = document.createElement('script');
    sc.textContent = code;
    (document.head || document.documentElement).appendChild(sc);
    sc.remove();
  } catch (e) { console.error(LOG, 'не вставился скрипт в мир страницы:', e); }
  if (!document.documentElement.hasAttribute('data-kpr-page')) {
    console.warn(LOG, 'код для мира страницы не выполнился (политика CSP?): списки без перезагрузки, прыжок из поиска и свежий ключ форм не работают');
  }
})();

*/};
  const text = (f) => { const t = f.toString(); return t.slice(t.indexOf('/*') + 2, t.lastIndexOf('*/')).replaceAll('*\u2215', '*/'); };
  const go = function () {
  let f;
  try { f = new Function("GM_getValue", "GM_setValue", "GM_listValues", "GM_deleteValue", "GM_addValueChangeListener", "GM_registerMenuCommand", "GM_openInTab", "GM_addStyle", "GM_xmlhttpRequest", "PAGE_CODE", text(CODE)); } catch (e) { console.error('[Kinopub: редизайн] не запустился:', e); return; }
  f(typeof GM_getValue === 'function' ? GM_getValue : undefined, typeof GM_setValue === 'function' ? GM_setValue : undefined, typeof GM_listValues === 'function' ? GM_listValues : undefined, typeof GM_deleteValue === 'function' ? GM_deleteValue : undefined, typeof GM_addValueChangeListener === 'function' ? GM_addValueChangeListener : undefined, typeof GM_registerMenuCommand === 'function' ? GM_registerMenuCommand : undefined, typeof GM_openInTab === 'function' ? GM_openInTab : undefined, typeof GM_addStyle === 'function' ? GM_addStyle : undefined, typeof GM_xmlhttpRequest === 'function' ? GM_xmlhttpRequest : undefined, '');
  };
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
  if (!(h === 'example.com' || mine())) { kpBus(go); return; }
  kpBus();
  go();
})();
