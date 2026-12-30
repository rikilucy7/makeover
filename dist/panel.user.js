// ==UserScript==
// @name         Панель скриптов
// @namespace    riki.panel
// @version      1.6.32
// @description  Одна страница, с которой ставятся, обновляются и настраиваются все скрипты. Откройте https://example.com/RikiLucy7
// @author       RikiLucy7
// @homepageURL  https://example.com/RikiLucy7
// @match        https://example.com/*
// @noframes
// @connect      gist.githubusercontent.com
// @connect      raw.githubusercontent.com
// @connect      127.0.0.1
// @connect      *
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_listValues
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @grant        GM_openInTab
// @grant        GM_xmlhttpRequest
// @inject-into  content
// @run-at       document-start
// @updateURL    https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/panel.user.js
// @downloadURL  https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/panel.user.js
// ==/UserScript==

/*
 * Панель скриптов (собрано tools/build-panel.py, не править руками). Работает только на странице настроек.
 */

(function () {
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
  const rawDel = (k) => { try { GM_deleteValue(k); } catch (e) { /* ignore */ } };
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
    if (def.panel) { try { ids = GM_listValues().filter((k) => k.startsWith(ITEM)).map((k) => k.slice(ITEM.length)); } catch (e) { /* ignore */ } }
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
    try { ids = GM_listValues().filter((k) => k.startsWith(ITEM)).map((k) => k.slice(ITEM.length)); } catch (e) { /* ignore */ }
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
  const listen = (k, f) => { try { GM_addValueChangeListener(k, (n, o, v, remote) => { if (remote) f(v); }); } catch (e) { /* ignore */ } };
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
      GM_deleteValue: (k) => { try { GM_deleteValue(p + k); } catch (e) { /* ignore */ } },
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
      }); } catch (e) { /* ignore */ }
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
/* единицу --rk-u задаёт место до вставки: на сайте .0625rem (1px при обычном шрифте), в плеере calc(1px * var(--up-ui, 1)) */
/* буквы: 12 нижняя граница */
--rk-fs-xs: calc(12 * var(--rk-u)); --rk-fs-sm: calc(13 * var(--rk-u)); --rk-fs-md: calc(14 * var(--rk-u)); --rk-fs-lg: calc(16 * var(--rk-u));
--rk-fs-xl: calc(18 * var(--rk-u)); --rk-fs-2xl: calc(22 * var(--rk-u)); --rk-fs-3xl: calc(30 * var(--rk-u));
--rk-fw-normal: 400; --rk-fw-head: 500; --rk-fw-medium: 600; --rk-fw-bold: 700;
/* отступы */
--rk-s-2: calc(2 * var(--rk-u)); --rk-s-4: calc(4 * var(--rk-u)); --rk-s-6: calc(6 * var(--rk-u)); --rk-s-8: calc(8 * var(--rk-u));
--rk-s-12: calc(12 * var(--rk-u)); --rk-s-16: calc(16 * var(--rk-u)); --rk-s-24: calc(24 * var(--rk-u)); --rk-s-32: calc(32 * var(--rk-u));
/* скругления: те же, что у Kinopub (--kp-radius-*) */
--rk-r-xs: calc(6 * var(--rk-u)); --rk-r-sm: calc(10 * var(--rk-u)); --rk-r-md: calc(16 * var(--rk-u)); --rk-r-lg: calc(22 * var(--rk-u)); --rk-r-full: 999px;
/* высота кнопок и полей: мелкая, обычная, в шапке страницы */
--rk-h-sm: calc(32 * var(--rk-u)); --rk-h-md: calc(40 * var(--rk-u)); --rk-h-lg: calc(46 * var(--rk-u));
/* высота над страницей: карточка, всплывающее, окно */
--rk-shadow-1: 0 1px 4px rgba(0, 0, 0, .2); --rk-shadow-2: 0 10px 28px rgba(0, 0, 0, .35); --rk-shadow-3: 0 16px 40px rgba(0, 0, 0, .5);
/* движение: отклик на курсор и появление */
--rk-t-fast: .15s; --rk-t-base: .25s; --rk-ease: cubic-bezier(.2, 0, 0, 1);
/* поверх картинки, в обеих темах одинаково: подложка, она же под курсором, буквы, окно над фильмом */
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
.body{display:grid;grid-template-columns:minmax(0,1fr) 248px;gap:56px;padding:28px 40px 96px;align-items:start} /* design: две колонки страницы */
.body.solo{grid-template-columns:minmax(0,1fr)}
.head{display:flex;align-items:center;gap:var(--rk-s-12);max-width:1360px;margin-bottom:24px}
.head>.ico{width:28px;height:28px;color:var(--ac);font-size:var(--rk-fs-xl)}
.ht{flex:1;min-width:0}
h2{font-size:var(--rk-fs-2xl);line-height:1.25;font-weight:var(--rk-fw-medium);letter-spacing:-.01em}
.sub{color:var(--tx2);font-size:var(--rk-fs-md);margin-top:2px}
.lead{margin:-12px 0 24px}
.pw{display:flex;align-items:center;flex:none}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,500px),1fr));column-gap:64px;max-width:1360px;align-items:start} /* design: две колонки страницы */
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
        const t = el('textarea'); let ok = false; t.value = str; D.body.append(t); t.select(); try { ok = D.execCommand('copy'); } catch (x) { /* ignore */ } t.remove(); return ok;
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
      s.addEventListener('toggle', () => { if (s.open !== !!open) opened.add(k); else opened.delete(k); try { sessionStorage.setItem('riki:open', JSON.stringify([...opened])); } catch (e) { /* ignore */ } });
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
      if (!cur && !from && !onPath()) { try { cur = sessionStorage.getItem('riki:tab'); } catch (e) { /* ignore */ } }
      if (!known(cur)) { cur = tabs.length && !from ? tabs[0].id : 'common'; at = ''; }
      try { sessionStorage.setItem('riki:tab', cur); } catch (e) { /* ignore */ }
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
const R = rikiInit(Object.assign({ name: "Панель скриптов", version: "1.6.32" }, {
    id: 'panel', icon: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6M14 17h6', order: 0, panel: true, shared: [],
    sections: [
      { title: 'Другие источники скриптов', items: [
        { key: 'catalogs', type: 'urls', def: [], omit: ["http://127.0.0.1:8765/catalog.json", "https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/catalog.json"], live: true, label: 'Ссылки на списки', placeholder: 'https://' },
      ] },
    ],
  }));
R.menu();
if (R.off) return;   // выключен на странице настроек: дальше ни стилей, ни слушателей, ни запросов
const rikiLog = (function () {
  'use strict';
  const PARTS = [['new', 'Добавлено'], ['fix', 'Исправлено'], ['better', 'Улучшено']];
  const day = (d) => (d ? new Date(d + 'T12:00').toLocaleDateString('ru', { day: 'numeric', month: 'long', year: 'numeric' }) : '');
  // что изменилось в одной версии; только текстом
  function notes(el, e) {
    const box = el('div', 'notes');
    for (const [k, label] of PARTS) {
      if (!e[k].length) continue;
      const ul = el('ul'); for (const t of e[k]) ul.append(el('li', '', t)); box.append(el('h4', '', label), ul);
    }
    return box;
  }
  // версии сверху вниз: первая раскрыта, прежние свёрнуты; installed: версия, что стоит здесь
  function list(api, id, log, installed, newer) {
    const box = api.el('div');
    log.forEach((e, i) => {
      const d = api.el('details', 'ver'), s = api.el('summary', '', 'Версия ' + e.v), note = [day(e.d), installed && newer(e.v, installed) ? 'ещё не установлена' : ''].filter(Boolean).join(' · ');
      if (note) s.append(api.el('small', '', note));
      api.folding(d, 'log/' + id + '/' + e.v, !i); d.append(s, notes(api.el, e)); box.append(d);
    });
    return box;
  }
  return { PARTS, day, notes, list };
})();
// ======================================================================================================================
// Вкладка «Скрипты» для «Панели»: каталог установки. Вставляется только в dist/panel.user.js (tools/build-panel.py).
// Каталог = JSON по адресу: { schema: 1, name, scripts: [{ id, name, version, description, url, needs, beta }] }, id = id скрипта в rikiInit,
// needs = id скрипта, без которого этот не работает (в списке стоит под ним), beta: true = эксперимент,
// changes: [{ v, d: 'ГГГГ-ММ-ДД', new, fix, better }] = история версий, новые сверху (сохранённая копия каталога показывает её и без связи).
// Данные каталога недоверенные: в страницу идут только текстом, ссылки только https: или http://127.0.0.1, лишние поля не читаются.
// Один и тот же id в нескольких каталогах: действует тот, что выше в списке, иначе чужой каталог подменил бы ссылку на обновление.
// ======================================================================================================================
function rikiCatalog(R, urls) {
  'use strict';
  // id приходит из чужого каталога и может совпасть с именем из Object.prototype («constructor»)
  const own = (o, k) => (Object.prototype.hasOwnProperty.call(o, k) ? o[k] : undefined);
  const isObj = (v) => !!v && typeof v === 'object' && !Array.isArray(v);
  const str = (v, n) => (typeof v === 'string' ? v.replace(/[\u0000-\u001f\u007f\u200b-\u200f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, n) : '');
  const VER = /^\d{1,6}(\.\d{1,6}){0,4}$/;
  const cmp = (a, b) => { const x = String(a).split('.'), y = String(b).split('.'); for (let i = 0; i < Math.max(x.length, y.length); i++) { const d = (+x[i] || 0) - (+y[i] || 0); if (d) return d; } return 0; };
  const scriptUrl = (s) => { const u = R.urlOf(s); return u && /\.user\.js$/.test(new URL(u).pathname) ? u : ''; };

  // история из каталога: те же пределы, что и на остальное, только текст
  function logOf(a) {
    const out = [];
    for (const x of Array.isArray(a) ? a.slice(0, 40) : []) {
      if (!isObj(x) || !VER.test(str(x.v, 40))) continue;
      const e = { v: str(x.v, 40), d: /^\d{4}-\d\d-\d\d$/.test(x.d) ? x.d : '' };
      for (const [k] of rikiLog.PARTS) e[k] = (Array.isArray(x[k]) ? x[k].slice(0, 30) : []).map((t) => str(t, 400)).filter(Boolean);
      out.push(e);
    }
    return out;
  }

  // разобранный каталог или null
  function parse(text) {
    let d; try { d = JSON.parse(text); } catch (e) { return null; }
    if (!isObj(d) || !Array.isArray(d.scripts) || +d.schema !== 1) return null;
    const ids = new Set(), scripts = [];
    for (const x of d.scripts.slice(0, 200)) {
      if (!isObj(x)) continue;
      const o = { id: str(x.id, 60), name: str(x.name, 80), version: str(x.version, 40), description: str(x.description, 300), url: scriptUrl(x.url), needs: str(x.needs, 60), beta: x.beta === true, changes: logOf(x.changes) };
      if (!/^[a-z0-9][a-z0-9-]*$/.test(o.id) || !o.name || !VER.test(o.version) || !o.url || ids.has(o.id)) continue;
      ids.add(o.id); scripts.push(o);
    }
    return { name: str(d.name, 80) || 'Каталог', scripts };
  }

  // ---------- загрузка и кэш ----------
  const KEY = 'cat', state = {};   // адрес -> { busy, err }
  const cache = () => { const c = R.rawGet(KEY); return isObj(c) ? c : {}; };
  function load(url, done) {
    if (state[url]) return;
    const st = state[url] = { busy: true, err: '' };
    const end = (err, text) => {
      if (!st.busy) return;
      st.busy = false; st.err = err;
      if (!err) { const c = cache(), keep = {}; for (const u of urls()) if (c[u]) keep[u] = c[u]; keep[url] = { t: Date.now(), text }; R.rawSet(KEY, keep); }
      done();
    };
    try {
      GM_xmlhttpRequest({
        method: 'GET', url, timeout: 15000, anonymous: true, headers: { 'Cache-Control': 'no-cache' },
        onload: (r) => {
          const t = String(r.responseText || '');
          if (r.finalUrl && !R.urlOf(r.finalUrl)) end('адрес ведёт не на https');
          else if (r.status !== 200) end('сервер ответил ' + r.status);
          else if (t.length > 1e6 || !parse(t)) end('по этой ссылке не каталог скриптов');
          else end('', t);
        },
        onerror: () => end('нет связи'), ontimeout: () => end('нет связи'),
      });
    } catch (e) { end('нет связи'); }
  }

  // ---------- установка: после возврата на страницу перечитываем её, иначе новый скрипт здесь не появится ----------
  const PEND = 'riki:pending', LONG = 10 * 60e3;
  const pend = () => { try { const p = JSON.parse(sessionStorage.getItem(PEND)); return isObj(p) && Date.now() - p.t < LONG ? p : null; } catch (e) { return null; } };
  const setPend = (p) => { try { if (p) sessionStorage.setItem(PEND, JSON.stringify(p)); else sessionStorage.removeItem(PEND); } catch (e) { /* ignore */ } };
  let left = false;
  const away = () => { if (document.visibilityState === 'hidden' || !document.hasFocus()) left = true; };
  const back = () => { if (left && pend() && document.visibilityState === 'visible') { left = false; location.reload(); } };
  document.addEventListener('visibilitychange', () => { away(); back(); });
  window.addEventListener('blur', () => { left = true; });
  window.addEventListener('focus', back);

  const when = (t) => new Date(t).toLocaleString('ru', { day: 'numeric', month: 'long', hour: '2-digit', minute: '2-digit' });
  let told = false;

  // ---------- «Выключить все» и «Вернуть как было» ----------
  // Помним, кого и когда выключила кнопка: { id: время записи }. Вернём только тех, кого после этого никто не трогал: у настройки то же время
  // и то же «выключено». Повторное «Выключить все» добавляет новых и не забывает прежних. Хранилище «Панели», поэтому переживает перезапуск.
  const BACK = 'back';
  const swept = (api) => { const b = R.rawGet(BACK), o = {}; if (isObj(b)) for (const id in b) { const x = api.item(id + '/on'); if (x && x.v === false && x.t === b[id]) o[id] = b[id]; } return o; };
  const awake = (api) => Object.values(api.peers()).filter((p) => { const w = api.power(p); return w && w.on; });
  const each = (ids, v) => { const o = {}; for (const id of ids) o[id + '/on'] = v; return o; };
  const RELOAD = 'Обновите открытые вкладки сайтов';
  function allOff(api) {
    api.fresh();
    const ids = awake(api).map((p) => p.id), b = swept(api); if (!ids.length) return;
    // старые версии выключателя не имеют: не обещаем, что выключилось всё
    const deaf = Object.values(api.peers()).some((p) => !p.def.panel && !api.power(p));
    api.push(each(ids, false), (deaf ? 'Выключено: ' + ids.length + '. Остальные выключатся после обновления скриптов. ' : 'Все скрипты выключены. ') + RELOAD, (out) => { for (const id of ids) b[id] = out[id + '/on'].t; R.rawSet(BACK, b); });
  }
  function allBack(api) {
    api.fresh();
    const ids = Object.keys(swept(api)); if (!ids.length) return;
    api.push(each(ids, true), 'Включены снова: ' + ids.length + '. ' + RELOAD); R.rawSet(BACK, {});
  }
  function allBar(api) {
    const { el, btn } = api, bar = el('div', 'all'), n = Object.keys(swept(api)).length;
    const off = btn('b', 'Выключить все', () => { allOff(api); api.draw('riki-back'); }), back = btn('b', 'Вернуть как было' + (n ? ' (' + n + ')' : ''), () => { allBack(api); api.draw('riki-off'); });
    off.id = 'riki-off'; back.id = 'riki-back'; off.disabled = !awake(api).length; back.disabled = !n;
    bar.append(back, off); return bar;
  }
  function toggle(api, p, w) {
    const c = api.el('input', 'sw'); c.type = 'checkbox'; c.id = 'on-' + p.id; c.checked = w.on;
    c.setAttribute('role', 'switch'); c.setAttribute('aria-label', '«' + p.name + '» включён');
    c.addEventListener('change', () => {
      const no = c.checked && api.why(p);   // включили, но ему мешает другое (выключен «Плеер», не задан адрес)
      api.push(each([p.id], c.checked), '«' + p.name + '» ' + (c.checked ? 'включён' : 'выключен') + (no ? ', но пока не работает: ' + no.text.charAt(0).toLowerCase() + no.text.slice(1) : w.live ? ', уже действует' : '. ' + RELOAD));
      api.draw(c.id);
    });
    return c;
  }
  let heard = false;

  // история скрипта: из первого по списку каталога, где он есть
  const parsed = {};
  const catOf = (url) => { const c = cache()[url]; if (!c) return null; if (!parsed[url] || parsed[url].text !== c.text) parsed[url] = { text: c.text, cat: parse(c.text) }; return parsed[url].cat; };
  const logs = () => {
    const out = new Map();
    for (const url of urls()) for (const s of (catOf(url) || { scripts: [] }).scripts) if (!out.has(s.id)) out.set(s.id, s);
    return out;
  };
  const after = (a, b) => cmp(a, b) > 0;
  function history(api, id, title) {
    const s = logs().get(id), on = own(api.peers(), id);
    if (!s || !s.changes.length) return;
    const c = api.sect(title, '', { id: 'log', wide: true });
    c.append(rikiLog.list(api, id, s.changes, on && on.version, after));
  }
  // внизу страницы скрипта
  function foot(api, p) { for (const url of urls()) load(url, api.redraw); history(api, p.id, 'Изменения'); }
  function search(api, fits) {
    const out = [], HELP = 'Установка, обновление и выключение на вкладке «Скрипты». Удалить скрипт можно в самом Violentmonkey, здесь он только выключается';
    if (fits('обновить обновление установить установка удалить удаление выключить отключить')) out.push({ crumb: 'Скрипты', rows: [HELP], make: (t) => api.el('div', 'ft', t), go: () => api.open('scripts') });
    for (const s of logs().values()) for (const e of s.changes) {
      const rows = [];
      for (const [k, label] of rikiLog.PARTS) for (const t of e[k]) if (fits(s.name + ' изменения что нового ' + label + ' ' + e.v + ' ' + t)) rows.push(label + ': ' + t);
      if (rows.length) out.push({ crumb: 'Изменения › ' + s.name + ' ' + e.v, rows, make: (t) => api.el('div', 'ft', t), go: () => api.open(api.has(s.id) && s.id !== 'panel' ? s.id : 'scripts', 'log') });
    }
    return out;
  }
  // с этих версий у скрипта другой @namespace: установка по ссылке положит вторую копию, а обновление из самого Violentmonkey заменит старую на месте
  const RENAMED = { udar: '1.4.8', 'kinopub-redesign': '1.10.1' };
  const newsOpen = new Set();   // у кого раскрыто «Что нового»

  function draw(api) {
    const { el, btn, sect, low } = api, peers = api.peers(), list = urls(), c = cache(), taken = new Set();
    api.head('', 'Скрипты', 'Выключатель останавливает скрипт на сайтах, настройки сохраняются. Дополнения Плеера переключаются сразу, для остальных обновите вкладку сайта.').append(allBar(api));
    if (!heard) { heard = true; api.listen(BACK, api.redraw); }   // нажали в другой вкладке
    // что видели на этой странице раньше: удалённый и выключенный скрипты молчат одинаково
    const seen0 = R.rawGet('seen'), seen = isObj(seen0) ? seen0 : {}; let dirty = false;
    for (const id of Object.keys(peers)) if (own(seen, id) !== peers[id].version) { seen[id] = peers[id].version; dirty = true; }
    if (dirty) R.rawSet('seen', seen);
    const p = pend();
    if (p) {
      const now = own(peers, p.id);
      if (now && cmp(now.version, p.version) >= 0) { setPend(null); if (!told) { told = true; api.say('«' + now.name + '» ' + now.version + ' работает', 5000); } }
    }

    const states = [];
    // каталог на этом же компьютере (127.0.0.1): на другом его нет, и это не поломка
    const local = (url) => new URL(url).hostname === '127.0.0.1';
    const noNews = (url, err) => (local(url) ? 'Этот список лежит на этом компьютере и сейчас не открывается. Установленные скрипты работают как обычно.' : 'Каталог сейчас не открылся: ' + err + '. На работу скриптов это не влияет.');
    const again = (url) => btn('lnk', 'Проверить ещё раз', () => { delete state[url]; api.redraw(); });
    let blind = false;   // каталог выше по списку не загружен: чей это id, неизвестно, поэтому обновлять установленное отсюда не предлагаем
    let dead = false;   // ссылки каталога отсюда не открыть: кнопок установки не показываем
    let buttons = null;   // список, где есть «Установить» или «Обновить»
    // строка скрипта; all: соседи по списку, среди них ищем главный скрипт допа
    function line(card, s, all) {
      let after1 = null;   // список «Что нового» под строкой
      const on = own(peers, s.id), old = on && !blind && cmp(on.version, s.version) < 0, off = on && api.why(on), w = on && api.power(on), sleep = !!w && !w.on;
      const r = el('div', 'scr'), l = el('div', 'txt'), go = el('div', 'go'), pws = el('div', 'pws'); r.dataset.script = s.id;
      r.dataset.state = !on ? 'none' : old ? 'old' : 'ok'; states.push(r.dataset.state); if (on) r.dataset.on = sleep ? '0' : '1';
      const set = on && !on.def.panel, nm = set ? btn('nm', s.name, () => api.open(s.id)) : el('div', 'nm', s.name), note = (t) => l.append(el('div', 'why', t));
      if (s.beta) nm.append(el('small', 'beta', 'эксперимент'));
      const boss = s.needs && all.find((x) => x.id === s.needs); if (boss) r.classList.add('dep');
      const d = el('div', 'hint d', s.description); d.title = s.description; l.append(nm, d);
      if (!on) note((own(seen, s.id) ? 'Раньше работал, сейчас не отвечает: удалён или выключен в Violentmonkey' : 'Не установлен. Если ставили, проверьте, что он включён в Violentmonkey') + (!own(seen, s.id) && own(RENAMED, s.id) ? '. Если ставили раньше, не жмите «Установить», а обновите в самом Violentmonkey: иначе будет вторая копия' : '') + (boss && !own(peers, boss.id) ? '. Сначала поставьте «' + boss.name + '»' : ''));
      if (on && !w && !on.def.panel) note('Выключатель появится, когда обновите скрипт');
      if (off && !sleep) note('Не работает: ' + low(off.text));
      if (p && p.id === s.id && (!on || old)) note('Новая версия пока не отвечает. Если вы её подтвердили, проверьте, что скрипт включён в Violentmonkey');
      const st1 = el('div', 'st', !on ? s.version : old ? on.version + ' → ' + s.version : on.version); st1.title = !on ? 'Доступная версия' : old ? 'Есть обновление' : 'Установленная версия';
      // выключенный молчит: что он стоял, видно по старым отметкам или по его настройкам
      const was = own(RENAMED, s.id) && (on ? on.version : own(seen, s.id) || (Object.keys(R._.doc.items).some((k) => k.startsWith(s.id + '/')) ? '0' : ''));
      const moved = !!was && cmp(was, RENAMED[s.id]) < 0;
      if (moved) note('Обновите в самом Violentmonkey: кнопка «Обновить все скрипты», а у выключенного скрипта кнопка «Обновить». Установка отсюда добавит вторую копию');
      if ((!on || old) && s.url && !dead && !moved) {
        const a = el('a', 'b p', on ? 'Обновить' : 'Установить'); a.href = s.url; a.target = '_blank'; a.rel = 'noopener noreferrer'; a.title = s.url; a.setAttribute('aria-label', a.textContent + ' «' + s.name + '»');
        a.addEventListener('click', () => { setPend({ id: s.id, version: s.version, t: Date.now() }); });
        go.append(a); buttons = card;
      } else if (set) { const x = btn('b cfg', 'Настроить', () => api.open(s.id)); x.setAttribute('aria-label', 'Настроить «' + s.name + '»'); go.append(x); }
      const news = old ? s.changes.filter((e) => after(e.v, on.version) && !after(e.v, s.version)) : [];
      if (news.length) {
        const box = el('div', 'newlog'); box.id = 'new-' + s.id; box.hidden = !newsOpen.has(s.id);
        for (const e of news) { if (news.length > 1) box.append(el('h4', '', 'Версия ' + e.v + (e.d ? ' · ' + rikiLog.day(e.d) : ''))); box.append(rikiLog.notes(el, e)); }
        const more = btn('lnk', 'Что нового', () => { box.hidden = !box.hidden; more.setAttribute('aria-expanded', String(!box.hidden)); if (box.hidden) newsOpen.delete(s.id); else newsOpen.add(s.id); });
        more.id = 'more-' + s.id; more.setAttribute('aria-controls', box.id); more.setAttribute('aria-expanded', String(!box.hidden)); go.append(more); after1 = box;
      }
      if (w) pws.append(toggle(api, on, w));
      r.append(api.glyph(on && on.def.icon, s.name), l, st1, go, pws); card.append(r); if (after1) card.append(after1);
    }
    for (const url of list) {
      load(url, api.redraw);
      const st = state[url], cat = c[url] ? parse(c[url].text) : null, host = new URL(url).hostname;
      const card = sect(list.length > 1 ? (cat ? cat.name : host) : '', list.length > 1 && cat ? 'Источник: ' + host : '', { wide: true });
      if (!cat || st.err) { const r = el('div', 'news hint'); r.append(st.err ? noNews(url, st.err) + (cat ? ' Показан список от ' + when(c[url].t) + '.' : '') + ' ' : 'Загружаю список'); if (st.err) r.append(again(url)); card.append(r); }
      if (!cat) { blind = true; continue; }
      dead = st.err && local(url);
      let n = 0;
      for (const s of cat.scripts) {
        if (taken.has(s.id)) continue;
        taken.add(s.id); n++;
        try { line(card, s, cat.scripts); }   // одна плохая запись не должна прятать остальные и поле «Ещё каталоги»
        catch (e) { const r = el('div', 'news hint', 'Не удалось показать «' + s.name + '»'); card.append(r); }
      }
      if (!n) { const r = el('div', 'row'); r.append(el('div', 'hint', 'Новых скриптов здесь нет')); card.append(r); }
    }
    // установленные, которых нет ни в одном каталоге (или каталог недоступен): их выключатели и настройки нужны всё равно
    if (list.every((u) => c[u] || state[u].err)) {
      const boss = (p) => { const w = [].concat(p.def.when || []).find((x) => x && x.script); return w ? str(w.script, 60) : ''; };
      const own1 = Object.values(peers).filter((p) => !taken.has(p.id)).sort((a, b) => (a.def.order ?? 99) - (b.def.order ?? 99)).map((p) => ({ id: p.id, name: p.name, version: p.version, description: '', needs: boss(p), url: '' }));
      if (own1.length) { const card = sect(taken.size ? 'Установлены, но в каталоге их нет' : 'Установленные скрипты', '', { wide: true }); for (const s of own1) line(card, s, own1); }
    }
    if (!list.length) { const r = el('div', 'row'); r.append(el('div', 'hint', 'Добавьте ссылку на каталог ниже')); sect('').append(r); }
    if (buttons) buttons.append(el('div', 'news hint', 'После «Установить» или «Обновить» подтвердите в окне Violentmonkey, эта страница обновится сама.'));
    sect('Другие источники скриптов', 'Ссылка на чужой список скриптов. Добавляйте только от тех, кому доверяете.', { id: 'sources', fold: true, wide: true }).append(api.row('catalogs'));
    history(api, 'panel', 'Изменения Панели');   // своей страницы у «Панели» нет
  }
  return { id: 'scripts', title: 'Скрипты', icon: 'M4 4h6v6H4zM14 4h6v6h-6zM4 14h6v6H4zM17 14v6M14 17h6', draw, foot, search, _: { parse, cmp } };
}
function rikiFeatures(data) {
  'use strict';
  const count = (s) => s.groups.reduce((n, g) => n + g.items.length, 0);
  // строка пункта: ведёт к настройке, только если скрипт установлен и такая настройка у него есть
  function line(api, s, it) {
    const { el, btn } = api, r = el('div', 'ft');
    r.append(it.set && api.has(s.id) && api.setting(it.set) ? btn('ftl', it.t, () => api.goTo(it.set)) : el('span', '', it.t));
    if (it.off) r.append(el('small', 'defoff', 'выключено'));
    if (it.k) r.append(el('kbd', 'key', it.k));
    return r;
  }
  function draw(api) {
    const { el, btn, sect, head } = api, cards = [];
    const h = head('', 'Что умеют', 'Всё, что делают скрипты. Подчёркнутый пункт открывает свою настройку.');
    const all = btn('b', '', () => { const v = cards.some((d) => !d.open); for (const d of cards) d.open = v; label(); });
    all.id = 'riki-unfold'; h.append(all);
    const label = () => { all.textContent = cards.every((d) => d.open) ? 'Свернуть всё' : 'Развернуть всё'; };
    for (const s of data) {
      const here = api.has(s.id), c = sect(s.name, '', { id: 'f-' + s.id, fold: true, wide: true, note: here ? String(count(s)) : 'не установлен' }), d = c.parentElement;
      d.classList.add('feat'); if (!here) d.classList.add('absent');
      cards.push(d); d.addEventListener('toggle', label);
      for (const g of s.groups) { const box = el('div', 'fg'); box.append(el('h4', '', g.title)); for (const it of g.items) box.append(line(api, s, it)); c.append(box); }
    }
    label();
  }
  function search(api, fits) {
    const out = [];
    for (const s of data) for (const g of s.groups) {
      const rows = g.items.filter((it) => fits(s.name + ' ' + g.title + ' ' + it.t + ' ' + it.k));
      if (rows.length) out.push({ crumb: 'Что умеют › ' + s.name + ' › ' + g.title, go: () => api.open('features', 'f-' + s.id), rows, make: (it) => line(api, s, it) });
    }
    return out;
  }
  return { id: 'features', title: 'Что умеют', icon: 'M9 6h11M9 12h11M9 18h11M4 6h1M4 12h1M4 18h1', draw, search };
}
const catalog = rikiCatalog(R, () => ["https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/catalog.json", ...R.val('catalogs')]);
R.tab(catalog); R.tab(rikiFeatures([{"id": "panel", "groups": [{"title": "Установка и обновление", "items": [{"t": "Все скрипты в одном списке: что установлено, какая версия и есть ли новая", "k": "", "set": ""}, {"t": "Кнопки «Установить» и «Обновить»: остаётся подтвердить в окне Violentmonkey, страница обновится сама", "k": "", "set": ""}, {"t": "Видно, если скрипт не работает, и написано почему", "k": "", "set": ""}, {"t": "Можно добавить ссылки на другие каталоги скриптов", "k": "", "set": "panel/catalogs"}]}, {"title": "Включить и выключить", "items": [{"t": "Выключатель у каждого скрипта: он перестаёт работать, а настройки остаются", "k": "", "set": ""}, {"t": "«Выключить все» одной кнопкой и «Вернуть как было»", "k": "", "set": ""}]}, {"title": "Настройки", "items": [{"t": "Настройки всех скриптов на одной странице, сохраняются сразу", "k": "", "set": ""}, {"t": "Поиск по всем настройкам, даже если помните только часть слова", "k": "/", "set": ""}, {"t": "Глазок у пункта убирает его из панели в плеере, сама настройка продолжает работать", "k": "", "set": ""}, {"t": "«Только главное» оставляет в панели плеера самые нужные пункты", "k": "", "set": ""}, {"t": "Видно, сколько настроек вы изменили, и всё можно вернуть к исходному", "k": "", "set": ""}, {"t": "Перенос настроек на другой компьютер одной строкой: скопировать здесь, вставить там", "k": "", "set": ""}, {"t": "Светлая и тёмная страница настроек, сама или по вашему выбору", "k": "", "set": ""}]}], "name": "Панель скриптов"}, {"id": "player", "groups": [{"title": "Просмотр", "items": [{"t": "Один и тот же удобный плеер на Kinopub вместо родного", "k": "", "set": "player/kinopub"}, {"t": "Тот же плеер на Krasview вместо родного", "k": "", "set": "player/krasview"}, {"t": "Фильм продолжается с того места, где вы остановились", "k": "", "set": ""}, {"t": "Кнопка «Сначала» на обложке, если фильм уже начат", "k": "Home", "set": ""}, {"t": "Видео загружается только после «Играть», страница открывается легче", "k": "", "set": "player/lazy"}, {"t": "Курсор на плеере: видео готовится заранее, и на Kinopub запуск быстрее", "k": "", "set": "player/prewarm.kinopub"}, {"t": "На Krasview начало фильма скачивается, когда курсор на плеере, и запуск быстрее", "k": "", "set": "player/prewarm.krasview"}, {"t": "На любой странице можно вернуть плеер сайта через меню Violentmonkey", "k": "", "set": ""}]}, {"title": "Серии, озвучка, субтитры", "items": [{"t": "Следующая серия: щелчок по названию слева внизу или клавиша", "k": "N", "set": "player/btn.episodes"}, {"t": "Предыдущая серия: щелчок по названию слева внизу или клавиша", "k": "P", "set": "player/btn.episodes"}, {"t": "Слева внизу три серии: предыдущая, текущая и следующая. Щелчок по соседней включает её", "k": "", "set": "player/btn.episodes"}, {"t": "Список всех серий и сезонов в плеере, щелчок включает любую (Kinopub)", "k": "", "set": "player/btn.list"}, {"t": "Следующая серия на Kinopub включается сама: как на сайте, всегда или никогда", "k": "", "set": "player/autonext"}, {"t": "Заставка и «в прошлых сериях» пропускаются сами (Kinopub). Передумали: кнопка «Вернуть»", "k": "", "set": "player/skip"}, {"t": "На титрах сразу включается следующая серия, а сцена после титров не пропадает", "k": "", "set": "player/skipCredits"}, {"t": "На титрах фильма плеер предупреждает: не выключайте, будет ещё сцена", "k": "", "set": "player/skipCredits"}, {"t": "Заставка и титры находятся по звуку даже в сериалах, которых нет в базе: сначала кнопка, после трёх серий пропуск сам", "k": "", "set": "player/skipIntro"}, {"t": "Перед пропуском идёт отсчёт с кнопкой «Отмена». Подвигали мышью: он стоит", "k": "", "set": "player/skipWait"}, {"t": "Окно «Пропуск» в «Улучшениях»: метки серии, ход поиска и правка времени", "k": "", "set": "player/skipIntro"}, {"t": "В фильмах титры перепрыгиваются прямо к сцене после них, если известно её время", "k": "", "set": "player/skipCredits"}, {"t": "Выбор озвучки в плеере, клавиша переключает по кругу", "k": "A", "set": "player/btn.audio"}, {"t": "«Приглушить оригинал»: чужая речь под закадровым переводом тише, музыка и шумы на месте (Kinopub, меню озвучки)", "k": "", "set": "player/btn.audio"}, {"t": "Субтитры: выбор в меню, клавиша включает и выключает", "k": "C", "set": "player/btn.audio"}, {"t": "Вид субтитров: размер, цвет, фон (тень, плашка, обводка) и высота", "k": "", "set": "player/subSize"}, {"t": "Субтитры спешат или отстают: сдвиг по 0,1 секунды, запоминается для фильма или сериала", "k": "G и H", "set": "player/btn.audio"}, {"t": "Свой файл субтитров (.srt, .vtt, .ass): «Открыть файл…» или бросьте файл на плеер", "k": "", "set": "player/btn.audio"}, {"t": "Сдвиг звука, когда голос не совпадает с губами (там, где плеер это умеет)", "k": "", "set": "player/btn.audio"}, {"t": "«Как было в оригинале»: назад на 10–60 секунд с оригинальной озвучкой и субтитрами на двух языках, потом всё возвращается само", "k": "O", "set": "player/origBtn"}, {"t": "«Скрыть время»: щелчок по времени прячет полосу и сколько осталось, чтобы не знать, скоро ли конец", "k": "", "set": "player/hideTime"}]}, {"title": "Качество и плохая связь", "items": [{"t": "Из коробки стоит «Авто»: качество само подбирается под скорость интернета, вплоть до 4K на большом экране", "k": "", "set": "player/btn.quality"}, {"t": "В меню качества написано, почему сейчас выбрано именно такое", "k": "", "set": "player/btn.quality"}, {"t": "Качество, выбранное вручную, не сбрасывается при обрыве связи", "k": "", "set": ""}, {"t": "После обрыва связи фильм продолжается сам с того же места", "k": "", "set": ""}, {"t": "Если ссылка на видео устарела на Kinopub, плеер сам берёт новую", "k": "", "set": ""}, {"t": "Сведения в углу: время фильма, кадры, качество, сеть, звук, что включено и выключено и успевает ли видеокарта", "k": "", "set": "player/fps"}, {"t": "Закрепить сведения в углу щелчком, а щелчком по названию строки свернуть её", "k": "", "set": "player/fps"}, {"t": "Фильм качается на несколько минут вперёд и переживает провалы интернета", "k": "", "set": "player/ahead"}, {"t": "Когда интернет не успевает, в углу видно его скорость и на сколько хватит скачанного", "k": "", "set": "player/netWarn"}, {"t": "Если фильм тормозил, журнал можно сохранить в файл через меню Violentmonkey", "k": "", "set": ""}]}, {"title": "Управление", "items": [{"t": "Пауза и продолжение с клавиатуры", "k": "Пробел или K", "set": ""}, {"t": "Фильм сам встаёт на паузу, когда уходите в другое окно, и продолжается, когда вернётесь. Включается прямо в плеере: «Улучшения» → «Пауза при уходе»", "k": "", "set": "player/awayPause"}, {"t": "Случайный толчок мыши не вызывает кнопки поверх фильма: нужно провести курсором. Расстояние выбирается в настройках", "k": "", "set": "player/wake"}, {"t": "Пока фильм грузится, видно, сколько скачано, скорость и сколько ждать", "k": "", "set": "player/loadInfo"}, {"t": "Под кнопкой «Продолжить» кадр, на котором вы остановились", "k": "", "set": "player/coverLast"}, {"t": "Перемотка на 5 секунд, с Shift на 30", "k": "← →", "set": ""}, {"t": "Кнопки «назад» и «вперёд» на 15 секунд. Зажмите и тяните в сторону: 20, 30, 45 секунд и дальше, до 10 минут", "k": "", "set": "player/btn.skip"}, {"t": "Прыжок по фильму цифрами: 5 это середина", "k": "0–9", "set": ""}, {"t": "Громкость колесом в правом нижнем углу плеера, на весь экран в любом месте кадра", "k": "", "set": "player/wheel"}, {"t": "Громкость стрелками", "k": "↑ ↓", "set": ""}, {"t": "Выключить и включить звук", "k": "M", "set": ""}, {"t": "Скорость фильма: медленнее и быстрее, выбор запоминается", "k": "< >", "set": "player/btn.speed"}, {"t": "Во весь экран", "k": "F", "set": "player/btn.fullscreen"}, {"t": "Кнопки на наушниках и клавиши паузы на клавиатуре управляют фильмом", "k": "", "set": "player/mediaKeys"}, {"t": "Фильм в маленьком окне поверх других программ. Кнопка включается в настройках", "k": "", "set": "player/btn.pip"}, {"t": "Отправить фильм на телевизор через AirPlay, если браузер это умеет", "k": "", "set": "player/btn.airplay"}]}, {"title": "Вид плеера", "items": [{"t": "Видно, сколько осталось и во сколько закончится фильм", "k": "", "set": "player/timeLeft"}, {"t": "Большой значок на паузе исчезает и не закрывает кадр", "k": "", "set": "player/pausehide"}, {"t": "Цвет плеера: пять готовых или свой", "k": "", "set": "player/accent"}, {"t": "Случайно перемотали далеко: кнопка «Вернуться» и булавка на прежнем месте полосы", "k": "Enter", "set": ""}, {"t": "Ведёте по полосе перемотки и видите кадр этого места (Kinopub)", "k": "", "set": "player/barFrames"}, {"t": "Толщина полосы перемотки: тонкая, обычная или толстая", "k": "", "set": "player/bar"}, {"t": "Обложка до запуска: спокойный узор или размытый постер", "k": "", "set": "player/cover"}, {"t": "Обложка светлая или тёмная, как сайт или по вашему выбору", "k": "", "set": "player/coverTheme"}, {"t": "Рисунок обложки на выбор из восьми: замша, лён, ромбы, волны, дюны, грани, кожа, плетёнка", "k": "", "set": "player/coverPat"}, {"t": "Таймкоды Krasview отмечены прямо на полосе перемотки", "k": "", "set": ""}, {"t": "Справа внизу пять кнопок: звук, картинка, кадр и другие улучшения собраны под кнопкой «Улучшения», озвучка и субтитры в одном окне", "k": "", "set": ""}, {"t": "Ненужные кнопки можно спрятать, их клавиши продолжат работать", "k": "", "set": "player/btn.volume"}]}, {"title": "Чёрные полосы и подсветка", "items": [{"t": "Чёрные полосы убираются увеличением кадра", "k": "⌥Z", "set": "player/zoom"}, {"t": "На выбор: только убрать полосы или заполнить весь экран", "k": "", "set": "player/kf.mode"}, {"t": "Можно задать, сколько картинки разрешено обрезать по бокам", "k": "", "set": "player/kf.maxCrop"}, {"t": "Кадр можно увеличить ещё немного вручную", "k": "", "set": "player/kf.extra"}, {"t": "Мягкая подсветка вокруг кадра вместо чёрных полос", "k": "⌥A", "set": "player/ambi"}, {"t": "Картинка плавно продолжается за край кадра", "k": "", "set": "player/kf.cont", "off": true}, {"t": "Подсветка движется вслед за камерой", "k": "", "set": "player/kf.motion", "off": true}, {"t": "Мягкая подсветка, как на YouTube", "k": "", "set": "player/kf.soft"}, {"t": "В тёмных сценах подсветка тускнеет и не отвлекает", "k": "", "set": "player/kf.adapt"}, {"t": "Окна, лампы и взрывы светят на соседнюю полосу", "k": "", "set": "player/kf.spill"}, {"t": "Яркость, размытие и затухание подсветки настраиваются", "k": "", "set": "player/kf.bright"}, {"t": "Край кадра может переходить в подсветку без резкой линии", "k": "", "set": "player/kf.seam", "off": true}]}], "name": "Плеер"}, {"id": "player-sound", "groups": [{"title": "Что меняется в звуке", "items": [{"t": "Ровная громкость (ночной режим): громкое тише, а при силе от 40 и тихое громче. Тембр не меняется", "k": "⌥N", "set": "player-sound/hp.night.on"}, {"t": "Резкие всплески и крики смягчаются", "k": "", "set": "player-sound/hp.night.scream"}, {"t": "Голоса разборчивее и громче остального", "k": "", "set": "player-sound/hp.speech.on", "off": true}, {"t": "Свистящие «с» и «ш» в голосе мягче", "k": "", "set": "player-sound/hp.ess.on", "off": true}, {"t": "На малой громкости басы и верха не пропадают", "k": "", "set": "player-sound/hp.quiet.on", "off": true}, {"t": "В наушниках левое и правое не так резко разделены, как от колонок", "k": "", "set": "player-sound/hp.space.on", "off": true}, {"t": "Больше баса для слабых динамиков, например ноутбука", "k": "", "set": "player-sound/hp.bass.on", "off": true}, {"t": "Шире стерео для телевизора", "k": "", "set": "player-sound/tv.space.on", "off": true}]}, {"title": "Управление", "items": [{"t": "Отдельные настройки для наушников и телевизора, переключаются одной кнопкой", "k": "", "set": "player-sound/mode"}, {"t": "Вся обработка звука включается и выключается сразу, чтобы сравнить", "k": "⌥X", "set": "player-sound/master"}, {"t": "Кнопка «Удерживать»: пока держите, слышен исходный звук", "k": "", "set": ""}, {"t": "Сила каждого эффекта настраивается, профиль можно сбросить", "k": "", "set": "player-sound/hp.night.str"}, {"t": "Видно, какая дорожка играет и что сейчас делает обработка", "k": "", "set": ""}]}], "name": "Плеер: звук"}, {"id": "player-picture", "groups": [{"title": "Картинка", "items": [{"t": "Картинка чётче и выразительнее, включается одной клавишей", "k": "⌥E", "set": "player-picture/pic"}, {"t": "Стоп-кадр: на паузе посчитать кадр тяжёлой нейросетью и сравнить варианты", "set": "player-picture/sr", "off": true}, {"t": "Нейросеть чёткости: сравнить тот же кадр с ней и без неё", "k": "⌥Q", "set": "player-picture/sr", "off": true}, {"t": "Шторка: слева было, справа стало", "k": "⌥C", "set": "player-picture/split", "off": true}, {"t": "Тени и чёткость сами подстраиваются под каждую сцену", "k": "", "set": "player-picture/auto"}, {"t": "Контуры и крупные детали выразительнее", "k": "", "set": "player-picture/detail"}, {"t": "Мелкие детали резче: волосы, ткань, буквы", "k": "", "set": "player-picture/sharp"}, {"t": "В тёмных местах видно больше", "k": "", "set": "player-picture/shadows"}, {"t": "Бледные цвета живее, кожа остаётся естественной", "k": "", "set": "player-picture/vibr"}, {"t": "Исчезает размытость на границах цветов", "k": "", "set": "player-picture/chroma"}, {"t": "Небо и тёмные стены без ступенек", "k": "", "set": "player-picture/deband"}, {"t": "Лёгкое зерно, как на плёнке", "k": "", "set": "player-picture/grain"}, {"t": "Убирает плёночное зерно в старых и зернистых фильмах", "k": "", "set": "player-picture/degrain", "off": true}, {"t": "Убирает соринки и царапины старой плёнки", "k": "", "set": "player-picture/degrainDust", "off": true}, {"t": "В меню «Качество» написано, настоящий ли 4K или растянутый из 1080p", "k": ""}, {"t": "На большом экране видео растягивается чётче, есть вариант ещё резче", "k": "", "set": "player-picture/scaler"}, {"t": "Если компьютер не успевает, тяжёлое временно отключается само", "k": "", "set": "player-picture/autoEase"}, {"t": "Больше объёма в кадре", "k": "", "set": "player-picture/ml"}, {"t": "Убирает дымку и туман", "k": "", "set": "player-picture/dehazeOn", "off": true}, {"t": "Своя яркость, контраст и насыщенность", "k": "", "set": "player-picture/tone"}]}, {"title": "Экстра и «Авто»", "items": [{"t": "Картинка сама подстраивается под каждую сцену: режим «Авто» с характером «Чисто», «Кино» или «Дерзко»", "k": "", "set": "player-picture/pilot", "off": true}, {"t": "Глубина: ближнее ярче и сочнее, дальнее спокойнее", "k": "", "set": "player-picture/gExtra", "off": true}, {"t": "24 киношных стиля, выбираются по картинкам текущего кадра", "k": "", "set": "player-picture/gExtra", "off": true}, {"t": "Окно светится, а лицо в тени видно: «HDR из кадра»", "k": "", "set": "player-picture/eHdr", "off": true}, {"t": "Густой цвет, как на плёнке", "k": "", "set": "player-picture/eDense", "off": true}]}, {"title": "Тонкая настройка", "items": [{"t": "Мелкие настройки картинки отдельной строкой в «Улучшения»", "k": "", "set": "player-picture/gFine", "off": true}, {"t": "Какие детали усиливать: мелкие, средние или крупные", "k": "", "set": "player-picture/radius", "off": true}, {"t": "Более сильный вид резкости", "k": "", "set": "player-picture/sharpMode", "off": true}, {"t": "Фактура: самые мелкие детали ткани, коры, титров", "k": "", "set": "player-picture/fineOn", "off": true}, {"t": "Технические числа внизу панелей", "k": "", "set": "player-picture/nums", "off": true}]}, {"title": "HDR, нужен экран с HDR", "items": [{"t": "Блики, лампы и огонь светятся ярче белого", "k": "⌥H", "set": "player-picture/hdr", "off": true}, {"t": "Отдельно настраиваются блики, огонь, свечение и предел яркости", "k": "", "set": "player-picture/hdrStr", "off": true}, {"t": "Субтитры внизу кадра не слепят", "k": "", "set": "player-picture/hdrZone", "off": true}, {"t": "Вокруг огня чуть темнее, и он кажется ярче", "k": "", "set": "player-picture/hdrCs", "off": true}, {"t": "Вспышка ярче, когда вместе с ней слышен удар", "k": "", "set": "player-picture/hdrSnd", "off": true}, {"t": "Без огня и бликов HDR отдыхает и не греет компьютер", "k": "", "set": "player-picture/hdrIdle", "off": true}]}, {"title": "Эффекты HDR, для опытов", "items": [{"t": "Горизонтальные полосы света от огней, как в кино", "k": "", "set": "player-picture/xStreak", "off": true}, {"t": "Широкий ореол вокруг взрывов", "k": "", "set": "player-picture/xBloom", "off": true}, {"t": "Лучи от самых ярких мест", "k": "", "set": "player-picture/xRays", "off": true}, {"t": "Искры и огонь оставляют след", "k": "", "set": "player-picture/xAfter", "off": true}, {"t": "Другая середина у большого пламени", "k": "", "set": "player-picture/xHeat", "off": true}, {"t": "Пятна поверх взрыва, как на грязном объективе", "k": "", "set": "player-picture/xDirt", "off": true}, {"t": "Кадр на миг темнеет перед громким ударом", "k": "", "set": "player-picture/hdrPre", "off": true}, {"t": "Можно отметить место, где HDR ошибся, и сохранить пометки в файл", "k": "⌥B", "set": "player-picture/hdrRing", "off": true}]}, {"title": "Плавность", "items": [{"t": "Движение плавнее: недостающие кадры достраиваются", "k": "⌥M", "set": "player-picture/frc", "off": true}, {"t": "Ползунок между плавностью и чистой картинкой", "k": "", "set": "player-picture/frcClean", "off": true}, {"t": "Частота на выбор: как у экрана, 60 или 30 кадров", "k": "", "set": "player-picture/frcFps", "off": true}, {"t": "В драках и мельтешении остаются настоящие кадры, без рваных краёв", "k": "", "set": "player-picture/frc", "off": true}, {"t": "Если с плавностью звук расходится с картинкой, его можно сдвинуть", "k": "", "set": "player-picture/frcAdj", "off": true}]}, {"title": "Аниме", "items": [{"t": "Нейросети для рисованного: перерисовывают линии и заливки, режим A для мыльного, B для почти чистого. На аниме с Kinopub включаются сами", "k": "", "set": "player-picture/anime"}]}, {"title": "Нейросети и зоны, для опытов", "items": [{"t": "Нейросеть чёткости: дорисовывает мелкие детали на том, что в фокусе, или на всём кадре", "k": "", "set": "player-picture/sr", "off": true}, {"t": "Резкость только на контурах, размытый фон не трогается", "k": "", "set": "player-picture/zn", "off": true}, {"t": "Чистка пережатого заднего плана", "k": "", "set": "player-picture/zb", "off": true}, {"t": "Нейросеть чистит огонь и блики от квадратиков", "k": "", "set": "player-picture/nnFire", "off": true}, {"t": "Нейросеть чистит края букв", "k": "", "set": "player-picture/nnText", "off": true}, {"t": "Нейросеть чистит лица", "k": "", "set": "player-picture/nnFace", "off": true}, {"t": "Нейросеть побольше для мощной видеокарты", "k": "", "set": "player-picture/nnUL", "off": true}]}], "name": "Плеер: картинка"}, {"id": "udar", "groups": [{"title": "Огонь и свет из фильма", "items": [{"t": "«Удар» целиком: в тёмных сценах огонь из фильма оживает. При первом включении загружает 99 МБ", "k": "", "set": "udar/on", "off": true}, {"t": "Пламя из фильма продолжается на чёрных полосах", "k": "", "set": "udar/mod.phys-fire", "off": true}, {"t": "Огонь и взрывы освещают лица, стены и предметы вокруг", "k": "", "set": "udar/mod.relight", "off": true}, {"t": "Свет огня виден в дыму и пыли", "k": "", "set": "udar/mod.air", "off": true}, {"t": "Огонь освещает чёрные полосы вокруг фильма", "k": "", "set": "udar/mod.frame", "off": true}, {"t": "Искры летят из огня и вылетают за кадр", "k": "", "set": "udar/mod.phys-sparks", "off": true}, {"t": "Низкий удар в звуке в момент взрыва", "k": "", "set": "udar/mod.phys-bass", "off": true}]}, {"title": "Вид кино", "items": [{"t": "Лица и предметы выходят вперёд, фон отступает", "k": "", "set": "udar/mod.film-volume", "off": true}, {"t": "Ночью видно больше, лампы светят на всё вокруг", "k": "", "set": "udar/mod.film-night", "off": true}, {"t": "Больше деталей у кожи, ткани и камня", "k": "", "set": "udar/mod.film-texture", "off": true}, {"t": "Цвет гуще, как на плёнке", "k": "", "set": "udar/mod.film-color", "off": true}]}, {"title": "Управление", "items": [{"t": "Все эффекты сразу включаются и выключаются в «Улучшения» или клавишей", "k": "⌥U", "set": "udar/fx", "off": true}, {"t": "У каждого эффекта своя сила", "k": "", "set": "udar/mod.phys-fire.strength", "off": true}]}], "name": "Удар"}, {"id": "kinopub-redesign", "groups": [{"title": "Каталог и поиск", "items": [{"t": "Каталог листается, а фильм открывается без перезагрузки страницы", "k": "", "set": "kinopub-redesign/softnav"}, {"t": "Кнопка «Назад» возвращает к тому же месту списка", "k": "", "set": "kinopub-redesign/softnav"}, {"t": "Если поиск нашёл один фильм, он открывается сразу", "k": "", "set": "kinopub-redesign/jump"}, {"t": "С Кинопоиска попадаете сразу на нужный фильм, даже если названия совпадают", "k": "", "set": "kinopub-redesign/jump"}, {"t": "Год и оценки в фильтрах выбираются бегунками", "k": "", "set": "kinopub-redesign/sliders"}, {"t": "Жанр, страна и сортировка выбираются в один клик при наведении", "k": "", "set": "kinopub-redesign/sliders"}, {"t": "Редкие фильтры убраны, остальные стоят компактно", "k": "", "set": "kinopub-redesign/sliders"}]}, {"title": "Что не показывать", "items": [{"t": "Кнопка «Скрыть просмотренное» в шапке каталога и поиска, рядом с вкладками", "k": "", "set": "kinopub-redesign/watched"}, {"t": "Кнопка «Просмотрено» на постере: один щелчок отмечает фильм на самом Kinopub, повторный снимает отметку", "k": "", "set": "kinopub-redesign/seen"}, {"t": "«Посмотреть позже» на постере и на странице фильма: фильм или сериал ложится в вашу папку закладок на самом Kinopub, повторный щелчок убирает", "k": "", "set": "kinopub-redesign/later"}, {"t": "«Как этот, но…» в меню на постере и на странице фильма: переход в «Базу фильмов» к похожим на этот фильм", "k": "", "set": "kinopub-redesign/filmbase"}, {"t": "Действия на постере собраны под кнопкой «⋯» в правом нижнем углу: наведите на неё, на сенсорном экране коснитесь", "k": "", "set": ""}, {"t": "Кнопка «Неинтересно» на постере: фильм пропадает из каталога, поиска и похожих", "k": "", "set": "kinopub-redesign/bury"}, {"t": "«Кладбище» в меню под аватаркой: все убранные фильмы, любой можно вернуть", "k": "", "set": "kinopub-redesign/bury"}, {"t": "Если после скрытия на странице осталось мало, следующие фильмы догружаются сами", "k": "", "set": ""}]}, {"title": "Что посмотреть", "items": [{"t": "О фильме в таблице «Информация»: возраст по странам, первоисточник, «Осторожно» и есть ли сцена после титров", "k": "", "set": ""}, {"t": "«База фильмов»: фильтр по возрасту, «без насилия», «без ужасов», «без грубого языка» и все экранизации одного автора", "k": "", "set": "kinopub-redesign/filmbase"}, {"t": "Сериал: график оценок серий по TVmaze с отметкой, где вы сейчас, и названия там, где сайт их не показывает", "k": "", "set": ""}, {"t": "«База фильмов»: темы про исторических людей, персонажей, студии, праздники и награды", "k": "", "set": "kinopub-redesign/filmbase"}, {"t": "Похожие: под фильмом после похожих сайта идут ещё фильмы из открытой базы, с причиной сходства", "k": "", "set": "kinopub-redesign/similar"}, {"t": "«Что нового» в меню слева: какие обновления вышли, без захода на GitHub", "k": "", "set": ""}, {"t": "База фильмов в меню слева: темы, ощущения, серии, режиссёры и актёры, общий поиск и фильтры. Фильмы и сериалы", "k": "", "set": "kinopub-redesign/filmbase"}, {"t": "Скрыть лишнее: старые и короткие фильмы, лишние страны и низкие оценки не показываются нигде: ни в базе, ни в похожих, ни на карте", "k": "", "set": "kinopub-redesign/filmbase"}, {"t": "Карта кино: все фильмы на одном поле, похожие рядом", "k": "", "set": "kinopub-redesign/filmbase"}, {"t": "Моя карта: ваши просмотренные фильмы, связи между ними и что посмотреть дальше", "k": "", "set": "kinopub-redesign/filmbase"}, {"t": "Моя карта сама собирает просмотренные фильмы из вашей истории Kinopub, по кнопке", "k": "", "set": "kinopub-redesign/filmbase"}, {"t": "Те же ваши фильмы полками, таблицей, по режиссёрам и актёрам и по годам", "k": "", "set": "kinopub-redesign/filmbase"}, {"t": "Моя карта: отметки можно сохранить в файл и загрузить обратно, ничего имеющегося не теряя", "k": "", "set": "kinopub-redesign/filmbase"}, {"t": "«Как этот, но…»: тот же фильм, только мрачнее, смешнее или новее. Жанр, годы, страна и длительность сужают выбор", "k": "", "set": "kinopub-redesign/filmbase"}, {"t": "«Смешать два»: что-то между двумя выбранными фильмами", "k": "", "set": "kinopub-redesign/filmbase"}, {"t": "«Дикая смесь»: редкие сочетания тем, одно за другим", "k": "", "set": "kinopub-redesign/filmbase"}, {"t": "«Спрятанное золото»: фильмы с высокой оценкой, о которых мало кто знает", "k": "", "set": "kinopub-redesign/filmbase"}, {"t": "«О базе»: откуда данные и под какими лицензиями", "k": "", "set": "kinopub-redesign/filmbase"}]}, {"title": "Постеры", "items": [{"t": "На постере видно, сколько идёт фильм или сколько серий в сериале", "k": "", "set": "kinopub-redesign/durations"}, {"t": "Наведите курсор, и видно, во сколько фильм закончится; слишком позднее время красное", "k": "", "set": "kinopub-redesign/durations"}, {"t": "Время окончания есть и на странице фильма, у сериала общая длительность", "k": "", "set": "kinopub-redesign/durations"}, {"t": "Оценки на постере в одну строку", "k": "", "set": "kinopub-redesign/durations"}, {"t": "Год выхода написан под постером, перед оригинальным названием", "k": "", "set": "kinopub-redesign/years"}, {"t": "Просмотренное отмечено зелёным уголком, постер не тускнеет", "k": "", "set": "kinopub-redesign/durations"}, {"t": "В закладках и поиске постеры крупнее и чётче", "k": "", "set": "kinopub-redesign/durations"}]}, {"title": "Меню слева", "items": [{"t": "Узкая полоска со значками, раскрывается при наведении", "k": "", "set": "kinopub-redesign/sidebar"}, {"t": "Меню можно держать раскрытым", "k": "⌘B или Ctrl+B", "set": "kinopub-redesign/pinned", "off": true}, {"t": "Полоска полупрозрачная и не отнимает место у страницы", "k": "", "set": "kinopub-redesign/overlay"}, {"t": "Редкие разделы из меню убраны; любой пункт можно вернуть или скрыть", "k": "", "set": "kinopub-redesign/menu.hidden"}, {"t": "Убранное из меню открывается из меню под аватаркой", "k": "", "set": "kinopub-redesign/avatar"}]}, {"title": "Вид", "items": [{"t": "Настройки оформления открываются прямо на Kinopub: из меню под аватаркой", "k": "", "set": ""}, {"t": "Светлая и тёмная тема: как в системе или по вашему выбору", "k": "", "set": "kinopub-redesign/mode"}, {"t": "Экспериментальная тема «Закат»: за день светлая шагами становится тёмной, сама или по вашим часам", "k": "", "set": "kinopub-redesign/mode"}, {"t": "Кнопка темы прямо в шапке сайта", "k": "", "set": "kinopub-redesign/themeBtn"}, {"t": "Почти чёрный фон в тёмной теме и больше контраста в светлой", "k": "", "set": "kinopub-redesign/colors"}, {"t": "Золото на почти чёрном и на тёплом светлом: у каждой темы свой подобранный оттенок", "k": "", "set": ""}, {"t": "Золотая пыль, когда отмечаете фильм просмотренным", "k": "", "set": ""}, {"t": "Плеер и дополнения того же цвета, что и сайт", "k": "", "set": "kinopub-redesign/paintPlayer"}, {"t": "Кнопка возврата к старому дизайну скрыта, остаток подписки виден за 30 дней до конца", "k": "", "set": "kinopub-redesign/colors"}, {"t": "Поиск в шапке не мешает и раскрывается, когда нажимаете", "k": "", "set": ""}, {"t": "Вкладки, плашки, меню и кнопки сайта в одном спокойном стиле", "k": "", "set": ""}]}], "name": "Kinopub: редизайн"}, {"id": "krasview-redesign", "groups": [{"title": "Каталог", "items": [{"t": "Клик по постеру открывает сразу фильм, без промежуточной страницы", "k": "", "set": "krasview-redesign/direct"}, {"t": "Сериал открывается на серии, где вы остановились", "k": "", "set": "krasview-redesign/direct"}, {"t": "Чёткие вертикальные постеры, часть берётся с Кинопоиска", "k": "", "set": "krasview-redesign/cards"}, {"t": "На постере длительность, качество, просмотры и оценки Krasview, Кинопоиска и IMDb", "k": "", "set": "krasview-redesign/cards"}, {"t": "Наведите курсор, и видно, во сколько фильм закончится", "k": "", "set": "krasview-redesign/cards"}, {"t": "Записи с экрана кинотеатра и удалённые фильмы серые и подписаны", "k": "", "set": "krasview-redesign/cards"}, {"t": "Их можно совсем убрать из каталога кнопкой «Без экранок»", "k": "", "set": "krasview-redesign/nocam", "off": true}, {"t": "Вкладки и страницы каталога переключаются без перезагрузки", "k": "", "set": "krasview-redesign/side"}]}, {"title": "Меню, поиск, теги", "items": [{"t": "Узкое меню слева раскрывается при наведении", "k": "", "set": "krasview-redesign/side"}, {"t": "Меню можно держать раскрытым", "k": "⌘B или Ctrl+B", "set": "krasview-redesign/pinned", "off": true}, {"t": "Поиск всегда сверху, рядом кнопка «Умный» для поиска по смыслу", "k": "", "set": "krasview-redesign/side"}, {"t": "Найденное разложено по вкладкам: фильмы, сериалы, аниме, видео, каналы, люди", "k": "", "set": "krasview-redesign/side"}, {"t": "С Кинопоиска попадаете сразу на нужный фильм", "k": "", "set": ""}, {"t": "Облако тегов с поиском: популярные крупнее или всё по алфавиту", "k": "", "set": "krasview-redesign/side"}, {"t": "Выбранные теги видны над каталогом и снимаются крестиком", "k": "", "set": "krasview-redesign/side"}]}, {"title": "Страница фильма", "items": [{"t": "Плеер сверху, под ним постер, описание, кадры, таймкоды и все сведения", "k": "", "set": "krasview-redesign/layout"}, {"t": "Серии карточками, сезоны вкладками", "k": "", "set": "krasview-redesign/layout"}, {"t": "Оценки Кинопоиска и IMDb со ссылками на их страницы", "k": "", "set": "krasview-redesign/layout"}, {"t": "Похожие фильмы лентой, рецензии и комментарии аккуратными карточками", "k": "", "set": "krasview-redesign/layout"}, {"t": "Видео запускается быстрее: начало загружается заранее", "k": "", "set": "krasview-redesign/warm"}]}, {"title": "Вид и реклама", "items": [{"t": "Тёмная и светлая темы: как в системе или по вашему выбору", "k": "", "set": "krasview-redesign/mode"}, {"t": "Страница во всю ширину, без шапки и подвала сайта", "k": "", "set": "krasview-redesign/hideChrome"}, {"t": "Кнопка «Наверх» на длинных страницах", "k": "", "set": "krasview-redesign/theme"}, {"t": "Реклама и счётчики не загружаются, страницы открываются быстрее", "k": "", "set": "krasview-redesign/adb"}]}], "name": "Krasview: редизайн"}, {"id": "kinopoisk-redesign", "groups": [{"title": "Кнопки «Смотреть»", "items": [{"t": "Кнопка Kinopub на странице фильма: одно нажатие, и он найден там", "k": "", "set": "kinopoisk-redesign/btn.kinopub"}, {"t": "Кнопка HDRezka: ищет там этот фильм. Появляется при наведении на первую кнопку", "k": "", "set": "kinopoisk-redesign/btn.hdrezka"}, {"t": "Кнопка Krasview: ищет там этот фильм. Появляется при наведении на первую кнопку", "k": "", "set": "kinopoisk-redesign/btn.krasview"}, {"t": "Если стоят скрипты «Kinopub: редизайн» и «Krasview: редизайн», фильм открывается сразу, без выбора из поиска", "k": "", "set": ""}]}, {"title": "Вид", "items": [{"t": "Тёмная и светлая темы на всех страницах: как в системе или по вашему выбору", "k": "", "set": "kinopoisk-redesign/mode"}, {"t": "Кнопка темы в углу страницы", "k": "", "set": "kinopoisk-redesign/theme"}, {"t": "Старые страницы сайта в том же спокойном виде: списки, премьеры, рецензии, оценки", "k": "", "set": "kinopoisk-redesign/theme"}, {"t": "Нет рекламы, Плюса, онлайн-кинотеатра, подвала и плашки про cookies", "k": "", "set": "kinopoisk-redesign/clean"}, {"t": "Кнопка «Наверх» на длинных страницах", "k": "", "set": "kinopoisk-redesign/theme"}]}, {"title": "Скорость", "items": [{"t": "Счётчики и скрытые блоки не загружаются", "k": "", "set": "kinopoisk-redesign/block"}, {"t": "Фоновый ролик на странице фильма не загружается, пока вы не нажмёте", "k": "", "set": "kinopoisk-redesign/player"}]}], "name": "Кинопоиск: редизайн"}, {"id": "hdrezka", "groups": [{"title": "Плеер", "items": [{"t": "Фильм не встаёт на паузу, когда вы ушли на другую вкладку", "k": "", "set": "hdrezka/visible"}]}], "name": "HDRezka"}, {"id": "youtube", "groups": [{"title": "Видео", "items": [{"t": "Видео запускается быстрее после клика", "k": "", "set": "youtube/fast"}, {"t": "Ускорение можно переключить прямо на странице", "k": "⌥⇧Y", "set": "youtube/mode"}, {"t": "Каждое новое видео сразу в хорошем качестве, до 1080p или как выберете", "k": "", "set": "youtube/quality"}, {"t": "Качество, которое вы поменяли сами, скрипт не трогает", "k": "", "set": "youtube/quality"}, {"t": "Видно, за сколько запустилось видео", "k": "", "set": "youtube/timing", "off": true}, {"t": "Статистика запусков: насколько помогает ускорение", "k": "⌥⇧S", "set": ""}, {"t": "Сбросить статистику запусков: нажать дважды", "k": "⌥⇧R", "set": ""}, {"t": "Громкость колесом мыши над видео, пока оно играет", "k": "", "set": "youtube/wheel"}]}, {"title": "Вид", "items": [{"t": "Тема меняется вместе с системой сразу, видео не прерывается", "k": "", "set": "youtube/theme"}, {"t": "Узкое меню слева, раскрывается при наведении, без лишних разделов", "k": "", "set": "youtube/sidebar", "off": true}, {"t": "Меню можно держать раскрытым", "k": "⌘B или Ctrl+B", "set": "youtube/pinned", "off": true}]}], "name": "YouTube"}, {"id": "fishki", "groups": [{"title": "Выделенный текст", "items": [{"t": "Выделили текст мышью или с клавиатуры, и он уже скопирован", "k": "", "set": "fishki/copy"}, {"t": "Копирование быстро выключается и включается", "k": "⌥⇧C", "set": "fishki/copy"}, {"t": "Короткая подпись «Скопировано», чтобы было видно, что сработало", "k": "", "set": "fishki/toast"}, {"t": "Кнопка «Google» рядом с выделенным: поиск в новой вкладке", "k": "", "set": "fishki/pill"}, {"t": "Список сайтов, где копирование не работает", "k": "", "set": "fishki/blocked"}]}], "name": "Быстрое копирование"}]));
const MODULES = {};


// ---------------------------------------------------------------------- запуск
// каждый модуль в своём try/catch; prefix = префикс его ключей в хранилище
function run(name, prefix) {
  const g = R.gm(prefix);
  try { MODULES[name](g.GM_getValue, g.GM_setValue, g.GM_listValues, g.GM_deleteValue, g.GM_addValueChangeListener, g.GM_registerMenuCommand, g.GM_unregisterMenuCommand); } catch (e) { console.error('[' + R.id + ':' + name + ']', e); }
}
function whenReady(f) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(f, 0), { once: true }); else setTimeout(f, 0); }

})();
