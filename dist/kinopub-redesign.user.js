// ==UserScript==
// @name         Kinopub: редизайн
// @namespace    rikilucy7.kinopub.redesign
// @version      1.16.0
// @description  Интерфейс Kinopub одним скриптом: списки без перезагрузки, левое меню, тёмная и светлая темы с кнопкой в шапке, длительность фильма на постере, двойные бегунки фильтров, скрытие лишних пунктов меню и прыжок из поиска в единственный результат. Плеер сюда не входит. Настройки и свой адрес Kinopub: https://example.com/RikiLucy7
// @author       RikiLucy7
// @homepageURL  https://example.com/RikiLucy7
// @match        *://*/*
// @match        https://example.com/*
// @noframes
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_listValues
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @grant        GM_openInTab
// @grant        GM_addStyle
// @inject-into  content
// @run-at       document-start
// @updateURL    https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/kinopub-redesign.user.js
// @downloadURL  https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/kinopub-redesign.user.js
// ==/UserScript==

/*
 * Kinopub: редизайн = softnav + sidebar + light-theme + colors + durations + range-sliders + search-jump + menu (собрано tools/build-kinopub-redesign.py, не править руками).
 * Мир расширения. «Списки без перезагрузки» и «Прыжок из поиска» идут в мир страницы отдельным inline-<script> без функций GM.
 * Ключи GM: тема `th.*`, сайдбар `sb.*`, длительности `dur.*`, увиденные пункты меню `menu.items`.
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
.foot{position:sticky;bottom:0;display:grid;gap:8px;margin-top:12px;padding:10px 10px 14px;border-top:1px solid var(--ln);background:var(--side);font-size:12px;color:var(--tx2)}
.themes{display:flex;gap:2px;width:max-content;padding:2px;border:1px solid var(--ln);border-radius:10px}
.themes button{display:inline-flex;align-items:center;justify-content:center;width:40px;height:30px;border:0;border-radius:7px;background:none;cursor:pointer}
.themes button[aria-pressed=true]{background:var(--sel)}
.themes .ico{width:18px;height:18px}
.themes [aria-pressed=true] .ico{color:var(--ac)}
.by a{color:var(--tx2);text-underline-offset:3px}
.by a:hover{color:var(--tx)}
h1{font-size:17px;line-height:32px;font-weight:650;padding:0 10px;margin-bottom:12px}
nav button{display:flex;align-items:center;gap:11px;width:100%;border:0;background:none;padding:7px 10px;min-height:36px;border-radius:8px;text-align:left;cursor:pointer}
nav button:hover{background:color-mix(in srgb,var(--sel) 55%,transparent)}
nav button[aria-current=true]{background:var(--sel);font-weight:600}
nav button .nm{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
nav button.dep{padding-left:28px}
nav hr{border:0;border-top:1px solid var(--ln);margin:10px}
.ico{display:inline-flex;align-items:center;justify-content:center;flex:none;width:20px;height:20px;color:var(--tx2);font-weight:600;font-size:13px}
.ico svg{width:100%;height:100%;fill:none;stroke:currentColor;stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round}
[aria-current=true] .ico{color:var(--ac)}
.state{flex:none;font-size:12px;font-weight:400;color:var(--tx2)}
.state.wait{width:18px;height:18px;border-radius:50%;text-align:center;font:700 12px/18px system-ui,sans-serif;background:var(--ac);color:var(--on)}
nav button.isoff .nm,nav button.isoff .ico{color:var(--tx2)}
nav button{position:relative}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}
.top{position:sticky;top:0;z-index:5;display:flex;gap:10px;padding:14px 40px;background:var(--bg);border-bottom:1px solid var(--ln)}
.fbox{position:relative;flex:1;max-width:560px}
.find{width:100%;height:36px;padding:0 40px 0 12px;border:1px solid transparent;border-radius:8px;background:var(--field)}
::placeholder{color:var(--tx2);opacity:1}
.fbox kbd{position:absolute;right:9px;top:8px;width:20px;height:20px;border:1px solid var(--ln);border-radius:5px;text-align:center;font:12px/18px system-ui,sans-serif;color:var(--tx2);pointer-events:none;background:var(--bg)}
.find:focus+kbd,.find:not(:placeholder-shown)+kbd{display:none}
.burger{display:none;padding:0 9px;align-items:center}
.body{display:grid;grid-template-columns:minmax(0,1fr) 248px;gap:56px;padding:28px 40px 96px;align-items:start}
.body.solo{grid-template-columns:minmax(0,1fr)}
.head{display:flex;align-items:center;gap:14px;max-width:1360px;margin-bottom:24px}
.head>.ico{width:28px;height:28px;color:var(--ac);font-size:20px}
.ht{flex:1;min-width:0}
h2{font-size:24px;line-height:1.25;font-weight:650;letter-spacing:-.01em}
.sub{color:var(--tx2);font-size:14px;margin-top:2px}
.lead{margin:-12px 0 24px}
.pw{display:flex;align-items:center;flex:none}
.cols{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,500px),1fr));column-gap:64px;max-width:1360px;align-items:start}
main.one .head,.cols.one,main>section,main>details{max-width:820px}
.cols>div:empty{display:none}
section,details{margin:0 0 32px}
.sh{display:flex;align-items:center;gap:10px;min-height:32px;border-bottom:1px solid var(--ln);padding-bottom:6px}
h3{font-size:16px;line-height:1.35;font-weight:650;flex:1;min-width:0}
.sh small{font-size:12px;color:var(--tx2)}
summary.sh{cursor:pointer;list-style:none}
summary.sh::-webkit-details-marker{display:none}
summary.sh h3::before{content:"";display:inline-block;width:6px;height:6px;margin:0 10px 2px 2px;border:solid var(--tx2);border-width:0 1.75px 1.75px 0;transform:rotate(-45deg);transition:transform .15s}
details[open]>summary h3::before{transform:rotate(45deg)}
summary.sh:hover h3{color:var(--ac)}
details:not([open]){margin-bottom:14px}
.sh+.hint{margin:8px 0 2px}
.hit>.sh{border-color:var(--ac)}
h4{font-size:13px;font-weight:600;margin-bottom:8px}
.hint{color:var(--tx2);font-size:13px;line-height:1.4}
.row{display:flex;align-items:center;justify-content:space-between;gap:24px;padding:9px 0;min-height:50px;border-bottom:1px solid var(--ln)}
.row:last-child{border-bottom:0}
.row.col{flex-wrap:wrap;gap:0}
.row.col>.l{flex:1 1 60%}
.row.in{padding-left:22px}
.l{min-width:0;max-width:620px}
.c{display:flex;align-items:center;gap:10px;flex:none}
.lab{display:block}
.ch .lab::after{content:"";display:inline-block;width:6px;height:6px;border-radius:50%;background:var(--ac);margin:0 0 2px 8px}
.dis .lab{color:var(--tx2)}
.dis .sw,.dis .rng input,.dis .clr{opacity:.45}
.dis select,.dis output{color:var(--tx2);opacity:1}
.why{color:var(--tx2);font-size:13px;line-height:1.4;margin-top:1px}
.hid .why{font-style:normal}
.note{padding:10px 14px;margin:8px 0;border-radius:8px;background:var(--field);font-weight:600}
.sw{appearance:none;flex:none;width:40px;height:24px;border-radius:12px;background:var(--off);position:relative;cursor:pointer;margin:0;transition:background .15s}
.sw::after{content:"";position:absolute;left:3px;top:3px;width:18px;height:18px;border-radius:50%;background:#fff;transition:transform .15s}
.sw:checked{background:var(--ac)}
.sw:checked::after{transform:translateX(16px);background:var(--kn)}
.sw:disabled{cursor:default}
.rng{display:flex;align-items:center;gap:10px}
.rng input{appearance:none;width:160px;height:20px;margin:0;background:none;cursor:pointer}
.rng input::-webkit-slider-runnable-track{height:4px;border-radius:2px;background:linear-gradient(to right,var(--ac) var(--p),var(--sel) var(--p))}
.rng input::-webkit-slider-thumb{appearance:none;width:16px;height:16px;margin-top:-6px;border-radius:50%;background:var(--ac)}
.rng input::-moz-range-track{height:4px;border-radius:2px;background:var(--sel)}
.rng input::-moz-range-progress{height:4px;border-radius:2px;background:var(--ac)}
.rng input::-moz-range-thumb{width:16px;height:16px;border:0;border-radius:50%;background:var(--ac)}
.rng output{min-width:44px;text-align:right;color:var(--tx2);font-size:14px;font-variant-numeric:tabular-nums}
.clr{width:48px;height:32px;padding:2px;border:1px solid var(--ln);border-radius:8px;background:none}
select,input[type=text],textarea{background:var(--field);border:1px solid var(--ln);border-radius:8px;padding:5px 10px;min-height:34px}
select{max-width:240px;cursor:pointer}
input[type=text]{width:220px}
textarea{width:100%;min-height:84px;resize:vertical;font:12px/1.4 ui-monospace,Menlo,Consolas,monospace;word-break:break-all;margin:4px 0 0}
.b{border:1px solid var(--ln);background:var(--field);border-radius:8px;padding:5px 14px;min-height:34px;cursor:pointer;white-space:nowrap}
.b:hover{border-color:var(--off)}
.b:disabled{opacity:.5;cursor:default;border-color:var(--ln)}
.b.p{background:var(--ac);border-color:var(--ac);color:var(--on);font-weight:600}
a.b{display:inline-flex;align-items:center;justify-content:center;text-decoration:none;color:inherit}
a.b.p{color:var(--on)}
.eye,.undo,.eye0{flex:none;width:30px;height:30px;padding:5px;border:0;border-radius:7px;background:none;cursor:pointer}
.eye .ico,.undo .ico{color:inherit}
.eye,.undo{color:var(--tx2)}
.eye:hover,.undo:hover{background:var(--field);color:var(--tx)}
.eye[aria-pressed=false]{color:var(--off)}
.eye:disabled{opacity:.5;cursor:default;background:none}
.eye0{cursor:default}
.lnk{border:0;background:none;padding:0;color:var(--tx2);text-align:left;text-decoration:underline;text-underline-offset:3px;cursor:pointer;font-size:13px}
.lnk:hover{color:var(--tx)}
.crumb{flex:1;border:0;background:none;padding:0;text-align:left;font-weight:600;cursor:pointer}
.crumb:hover{color:var(--ac)}
.tools{position:sticky;top:92px;display:grid;gap:28px;max-height:calc(100vh - 110px);overflow-y:auto;scrollbar-width:thin;padding:2px}
.toc{display:grid;gap:2px}
.toc .lnk{text-decoration:none;font-size:14px;padding:4px 0}
.cnt{font-size:14px}
.see .hint{margin-top:10px}
.beta{font-weight:400;font-size:12px;color:var(--tx2);margin-left:6px}
.all{display:flex;gap:8px;flex-wrap:wrap;flex:none}
.add{display:flex;gap:8px;margin-top:10px;width:100%}
.row.col>.add+.hint{margin-top:12px;width:100%}
.add.wr{flex-wrap:wrap}
.add input{flex:1;min-width:0;width:auto}
.lst{width:100%}
.li{display:flex;justify-content:space-between;align-items:center;gap:12px;padding:4px 0 4px 12px;margin-top:8px;border-radius:8px;background:var(--field);overflow-wrap:anywhere}
.li button{border:0;background:none;cursor:pointer;color:var(--tx2);padding:4px 12px;font-size:13px}
.li button:hover{color:var(--tx)}
.err{color:var(--bad);font-size:13px;margin-top:6px;width:100%}
.err:empty{display:none}
.scr{display:grid;grid-template-columns:20px minmax(0,1fr) 128px 112px 40px;align-items:center;gap:4px 16px;padding:8px 0;min-height:56px;border-bottom:1px solid var(--ln)}
.scr:last-child{border-bottom:0}
.scr.dep{padding-left:24px}
.scr .nm{border:0;background:none;padding:0;font-weight:600;text-align:left;cursor:pointer}
.scr div.nm{cursor:default}
.scr button.nm:hover{color:var(--ac)}
.scr .d{overflow:hidden;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}
.scr[data-on="0"] .nm{color:var(--tx2)}
.scr .st{font-size:13px;color:var(--tx2);font-variant-numeric:tabular-nums}
.scr .b{width:100%;padding:5px 8px}
.pws{display:flex;justify-content:flex-end}
main>.wide{max-width:1360px}
.news{max-width:820px;padding:0 0 12px}
.wide .row.col{max-width:820px}
.t{position:fixed;left:50%;bottom:24px;z-index:20;transform:translate(-50%,16px);background:var(--tx);color:var(--bg);padding:10px 16px;border-radius:10px;opacity:0;pointer-events:none;transition:opacity .15s,transform .15s;max-width:calc(100vw - 32px)}
.t.s{opacity:1;transform:translate(-50%,0)}
:root[data-th=dark] .t{background:var(--sel);color:var(--tx);border:1px solid var(--ln)}
.row.hit{background:var(--field)}
.feat h4{margin:14px 0 2px}
.feat.absent h3,.feat.absent .rows{color:var(--tx2)}
.ft{display:flex;align-items:baseline;gap:10px;padding:6px 0;border-bottom:1px solid var(--ln)}
.ft>:first-child{flex:1;min-width:0}
.ftl{border:0;background:none;padding:0;text-align:left;cursor:pointer;text-decoration:underline;text-decoration-color:var(--off);text-underline-offset:3px}
.ftl:hover{color:var(--ac)}
.key,.defoff{flex:none;border:1px solid var(--ln);border-radius:5px;padding:0 6px;font:12px/18px system-ui,sans-serif;color:var(--tx2);white-space:nowrap}
.defoff{border-style:dashed}
.ver{margin:0;border-bottom:1px solid var(--ln)}
.ver>summary{cursor:pointer;padding:8px 0;font-weight:600}
.ver>summary small{font-weight:400;color:var(--tx2);margin-left:10px}
.notes{padding:0 0 10px;max-width:760px}
.notes h4{margin:8px 0 4px}
.notes ul{margin:0;padding-left:20px}
.newlog{padding:2px 0 6px 36px;border-bottom:1px solid var(--ln)}
.newlog[hidden]{display:none}
.scr .go{display:flex;flex-direction:column;align-items:center;gap:4px}
.veil{display:none}
@media(max-width:1220px){.body{grid-template-columns:minmax(0,1fr);gap:0}.tools{position:static;max-height:none;gap:16px;margin-bottom:28px;max-width:820px}.tools:empty,.toc h4{display:none}.toc{display:flex;flex-wrap:wrap;gap:4px 18px}.see{display:grid;grid-template-columns:auto 1fr;gap:4px 18px;align-items:center;padding:12px 0;border:solid var(--ln);border-width:1px 0}.see h4{margin:0}.see .add{margin:0;justify-content:flex-end;width:auto;grid-area:1/2/3/3}.see .hint{grid-column:1/-1;margin:4px 0 0}.rst{display:flex;gap:14px;align-items:baseline}.rst h4{margin:0}}
@media(max-width:860px){.app{grid-template-columns:minmax(0,1fr)}.side{position:fixed;z-index:15;left:0;width:280px;visibility:hidden;transform:translateX(-100%);transition:transform .18s,visibility .18s}.menu .side{visibility:visible;transform:none}.menu .veil{display:block;position:fixed;inset:0;z-index:14;background:rgba(0,0,0,.45)}.burger{display:inline-flex}.top{padding:12px 20px}.body{padding:20px 20px 80px}.scr{grid-template-columns:20px minmax(0,1fr) 112px 40px}.scr .st{grid-column:2;grid-row:2}.scr .txt{grid-row:1}.scr .go{grid-column:3;grid-row:1/3}.scr .pws{grid-column:4;grid-row:1/3}.scr .ico{grid-row:1/3}.scr .go>.cfg{display:none}.scr button.nm::after{content:" ›";color:var(--tx2)}}
@media(max-width:560px){.toc{flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.toc .lnk{white-space:nowrap}.row:not(.col){flex-wrap:wrap;gap:6px 12px}.row>.l{flex:1 1 200px}.row>.c{margin-left:auto}.head{flex-wrap:wrap}.ht{flex:1 1 200px}.see{grid-template-columns:1fr}.see .add{grid-area:auto;justify-content:flex-start}.scr{grid-template-columns:20px minmax(0,1fr) 40px;gap:4px 12px}.scr .go{grid-column:2;grid-row:3}.scr .pws{grid-column:3;grid-row:1}.scr .d{-webkit-line-clamp:4}.scr .b{width:auto;padding:5px 14px}}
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
    themes.setAttribute('role', 'group'); themes.setAttribute('aria-label', 'Тема');
    me.href = 'https://t.me/' + AUTHOR; me.target = '_blank'; me.rel = 'noopener noreferrer'; by.append(me);
    const code = el('a', '', 'Исходный код'); code.href = 'https://github.com/' + REPO; code.target = '_blank'; code.rel = 'noopener noreferrer';
    by.append(' · ', code); foot.append(themes, by);
    side.append(el('h1', '', 'Настройки'), nav, foot); app.append(side, veil, page);
    D.body.replaceChildren(app, toast);
    const say = (t, ms) => { toast.textContent = t; toast.classList.add('s'); clearTimeout(toastT); toastT = setTimeout(() => toast.classList.remove('s'), ms || 2600); };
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
      for (const b of themes.children) b.setAttribute('aria-pressed', String(b.dataset.theme === v));
    }
    function themeButtons() {
      for (const [v, name] of UI_ITEM.options) {
        const b = btn('', '', () => { set('shared/ui.theme', UI_ITEM, v); keep(b.id); });
        b.id = 'riki-th-' + v; b.dataset.theme = v; b.title = 'Тема: ' + name.toLowerCase(); b.setAttribute('aria-label', b.title); b.append(glyph(ICONS[v])); themes.append(b);
      }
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
    // список с выключателями: своя строка на каждый пункт, в значении лежат выключенные
    function checks(prefix, it, redraw) {
      const id = prefix + '/' + it.key, uid = uidOf(id), off = !!blockedAt(id), out = D.createDocumentFragment(), hid = new Set(get(id, it));
      const line = (label, hint, ctl) => { const r = el('div', off ? 'row dis' : 'row'), l = el('div', 'l'), c = el('div', 'c'); r.dataset.id = id; l.append(label); if (hint) l.append(el('div', 'hint', hint)); if (ctl) c.append(ctl); r.append(l, c); out.append(r); };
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
        const str = text.encode(snapshot()); let ok = false;
        try { await navigator.clipboard.writeText(str); ok = true; } catch (e) {
          const t = el('textarea'); t.value = str; D.body.append(t); t.select(); try { ok = D.execCommand('copy'); } catch (x) { /* ignore *∕ } t.remove();
        }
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
      main, el, btn, sect, head, say, urlOf, glyph, low, peers: () => peers, open,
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
const R = rikiInit(Object.assign({ name: "Kinopub: редизайн", version: "1.16.0" }, {
    id: 'kinopub-redesign', icon: 'M4 4h16v16H4zM9 4v16', order: 1, when: { set: 'shared/kinopub.hosts', why: 'Укажите адрес Kinopub' },
    shared: KPSHARED = [{ key: 'kinopub.hosts', group: 'Адреса сайтов', type: 'hosts', def: [], label: 'Свой адрес Kinopub', placeholder: 'адрес из строки браузера',
      hint: 'Скрипты Kinopub работают только на этих адресах. Первый в списке используется для ссылок с Кинопоиска.' },
    { key: 'kinopub.skip', group: 'Адреса сайтов', type: 'hosts', def: [], label: 'Где вы ответили «Не здесь»', move: 'kinopub.hosts', moveLabel: 'Включить',
      hint: '«Включить» переносит адрес в список выше. «Убрать»: скрипты снова спросят на этом сайте.' }],
    sections: KPSEC = [
      { id: 'color', title: 'Цвет', items: [
        { key: 'accent', type: 'choice', def: 'green', live: true, label: 'Цвет сайта', find: 'акцент, зелёный, оранжевый, красный, серый',
          options: [['green', 'Зелёный'], ['orange', 'Оранжевый'], ['blue', 'Синий'], ['red', 'Красный'], ['white', 'Белый'], ['gray', 'Серый'], ['own', 'Свой цвет']] },
        { key: 'accentOwn', type: 'color', def: '#ff7a1a', live: true, when: { on: 'accent', eq: 'own', why: 'Выберите выше «Свой цвет»' }, label: 'Свой цвет сайта' },
        { key: 'paintPlayer', type: 'bool', def: true, live: true, label: 'Перекрывать цвет плеера', hint: 'Плеер и дополнения на Kinopub берут цвет сайта. Выключено: у плеера свой цвет из настроек «Плеера».' },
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
      { title: 'Списки и поиск', items: [
        { key: 'softnav', type: 'bool', def: true, label: 'Листать каталог и открывать фильм без перезагрузки' },
        { key: 'jump', type: 'bool', def: true, label: 'Сразу открывать фильм, если поиск нашёл один' },
        { key: 'sliders', type: 'bool', def: true, label: 'Удобные бегунки в фильтрах' },
        { key: 'durations', type: 'bool', def: true, label: 'Длительность и оценки на постерах' },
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
        { key: 'clear', type: 'action', label: 'Собрать длительности заново', hint: 'Если на постерах неверные длительности или оценки.', button: 'Собрать', run() { const g = R.gm('dur.'), k = g.GM_listValues().filter((x) => x.startsWith('v2:')); k.forEach((x) => g.GM_deleteValue(x)); return 'Готово: длительности соберутся заново'; } },
      ] },
    ],
  }));
R.menu();
if (R.off) return;   // выключен на странице настроек: дальше ни стилей, ни слушателей, ни запросов
if (R.page) return;
const MODULES = {};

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
    + '.kpr-chev{transition:transform .15s}[aria-expanded=true]>.kpr-chev{transform:rotate(180deg)}'
    + '.kpr-sub{list-style:none;margin:0;padding:0}.kpr-sub .dropdown-item{padding-left:2.2rem}'
    + '.kpr-note{padding:.2rem 1rem .45rem 2.2rem;max-width:17rem;font-size:.75rem;line-height:1.35;white-space:normal;opacity:.65}.kpr-note a{color:inherit;text-decoration:underline}');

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
    // список с выключателями: своя строка на каждый пункт, в значении лежат выключенные
    function checks(prefix, it, redraw) {
      const id = prefix + '/' + it.key, uid = uidOf(id), off = !!blockedAt(id), out = D.createDocumentFragment(), hid = new Set(get(id, it));
      const line = (label, hint, ctl) => { const r = el('div', off ? 'row dis' : 'row'), l = el('div', 'l'), c = el('div', 'c'); r.dataset.id = id; l.append(label); if (hint) l.append(el('div', 'hint', hint)); if (ctl) c.append(ctl); r.append(l, c); out.append(r); };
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
.box{background:var(--kp-surface,#17171c);border:1px solid var(--kp-line,#2a2a30);border-radius:var(--kp-radius,16px);padding:0 1.1em}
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
.reload::after{content:"после перезагрузки";display:inline-block;margin-left:.6em;padding:0 .5em;border:1px solid var(--kp-line,#2a2a30);border-radius:99px;color:var(--kp-text-3,#8b8c96);font-size:.7em;vertical-align:.12em;white-space:nowrap}
button,input,select{font:inherit;color:inherit}
:focus-visible{outline:3px solid var(--kp-accent,#2ac07f);outline-offset:3px}
.b,.seg button,select,input[type=text]{min-height:2.75em;padding:0 1.1em;border:1px solid var(--kp-line,#2a2a30);border-radius:var(--kp-radius-sm,10px);background:var(--kp-surface-2,#1f1f25)}
.b,.seg button,select,.undo,.li button{cursor:pointer}
.b:hover:not(:disabled),.seg button:hover:not(:disabled){background:var(--kp-surface-3,#2b2b33)}
:disabled{cursor:default}
.b.p{background:var(--kp-accent,#2ac07f);border-color:transparent;color:var(--kp-on-accent,#08140e);font-weight:700}
.b.p:hover:not(:disabled){background:var(--kp-accent-hover,#35d28f)}
.seg{display:flex;flex-wrap:wrap;gap:.4em}
.seg button{display:flex;align-items:center;gap:.5em}
.seg button[aria-pressed=true]{border-color:var(--kp-accent,#2ac07f);box-shadow:inset 0 0 0 1px var(--kp-accent,#2ac07f);font-weight:700}
.seg button:is([data-v=green],[data-v=orange],[data-v=blue],[data-v=red],[data-v=white],[data-v=gray],[data-v=own])::before{content:"";flex:none;width:1.1em;height:1.1em;border-radius:50%;box-shadow:0 0 0 1px rgba(128,128,140,.7)}
.seg button[data-v=green]::before{background:#2ac07f}
.seg button[data-v=orange]::before{background:#ff7a1a}
.seg button[data-v=blue]::before{background:#7ab0ff}
.seg button[data-v=red]::before{background:#ef4136}
.seg button[data-v=white]::before{background:#fff}
.seg button[data-v=gray]::before{background:#8b8f98}
.seg button[data-v=own]::before{background:conic-gradient(#ef4136,#ffd23f,#2fc277,#7ab0ff,#c56cf0,#ef4136)}
.clr{width:4.5em;height:2.75em;padding:.2em;border:1px solid var(--kp-line,#2a2a30);border-radius:var(--kp-radius-sm,10px);background:none;cursor:pointer}
.dis .clr,.dis .rng input{opacity:.5}
.rng{display:flex;align-items:center;gap:.8em}
.rng input{width:14em;min-height:2.75em;accent-color:var(--kp-accent,#2ac07f)}
.sw{appearance:none;flex:none;width:3.5em;height:2em;margin:0;border-radius:99px;background:var(--kp-surface-3,#3a3a44);position:relative;cursor:pointer}
.sw::after{content:"";position:absolute;top:.2em;left:.2em;width:1.6em;height:1.6em;border-radius:50%;background:#fff;box-shadow:0 1px 3px rgba(0,0,0,.35);transition:left .15s}
.sw:checked{background:var(--kp-accent,#2ac07f)}
.sw:checked::after{left:1.7em}
/* на белом и почти белом акценте белый кружок не виден: там он тёмный *∕
.sw:checked::after{background:oklch(from var(--kp-accent,#2ac07f) clamp(.2,(.82 - l)*999,1) 0 0)}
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
.bar>*{pointer-events:auto;background:var(--kp-surface-3,#2b2b33);border:1px solid var(--kp-line,#3a3a44);border-radius:var(--kp-radius,16px);box-shadow:var(--kp-shadow,0 8px 30px rgba(0,0,0,.4));padding:.6em 1em}
.need{display:flex;align-items:center;flex-wrap:wrap;justify-content:center;gap:1em}
.say:empty{display:none}
@media (max-width:620px){.row:not(.col){flex-wrap:wrap}.row>.l{flex:1 1 14em}.row>.c{margin-left:auto}}
@media (prefers-reduced-motion:reduce){*{transition:none!important}}`;
  let host = null, root = null, body = null, need = null, note = null, veil = null, shown = false, stale = false, under = '', scroll = 0, title = '', noteT = 0;
  const ours = () => location.hash === HASH;
  const page = () => location.pathname + location.search;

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
        if (shown && !(a && a.type === 'text' && a.value)) queueMicrotask(() => draw());
      });
    }
  }

  // спрятать содержимое сайта; нужно ещё до появления body, чтобы каталог не мелькал
  function cover() {
    if (veil) return;
    veil = el('style'); veil.textContent = 'html.kpr-set main#content{display:none!important}main#content.ksn-busy~#kpr-settings{opacity:.5}';
    html.appendChild(veil); html.classList.add('kpr-set');
  }
  function uncover() { if (veil) { veil.remove(); veil = null; } html.classList.remove('kpr-set'); }

  // сайт прокручивает плавно: при открытии и «Назад» место ставим сразу
  const jump = (y) => window.scrollTo({ top: y, behavior: 'instant' });
  // пока настройки открыты, под ними ничего не играет: поток мог ещё грузиться, есть кнопка наушников
  const hush = (e) => { if (e.target && e.target.pause) e.target.pause(); };
  // клавиши не доходят до спрятанного плеера (он слушает document). Только остановка: набор, пробел на выключателе и Tab
  // браузер делает сам. Поля и меню сайта в шапке получают клавиши как обычно
  const mute = (e) => {
    const t = e.target;
    if (t !== host && t.closest && !t.closest('main#content') && (t.isContentEditable || t.closest('input,textarea,select,.dropdown'))) return;
    e.stopImmediatePropagation();
  };
  function guard(on) {
    const f = on ? 'addEventListener' : 'removeEventListener';
    D[f]('play', hush, true); D[f]('playing', hush, true); window[f]('keydown', mute, true);
  }

  function show() {
    cover();
    if (D.readyState === 'loading') return;   // соберём на DOMContentLoaded
    if (!host) build();
    const main = D.querySelector('main#content');
    if (!host.isConnected) { if (main) main.after(host); else D.body.append(host); }
    if (D.title !== NAME) { title = D.title; D.title = NAME; }
    if (shown) return;
    shown = true; under = page();
    guard(true);
    for (const v of D.querySelectorAll('video')) v.pause();
    // и после закрытия Плеер не берёт пробел и стрелки, пока по нему не щёлкнули: для него это нажатие мимо
    host.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    draw();
    jump(0);
    root.querySelector('h1').focus({ preventScroll: true });
  }
  function hide(back) {
    uncover();
    if (!shown) return;
    shown = false;
    guard(false);
    host.remove();
    if (D.title === NAME) D.title = title;
    if (back) jump(scroll);
  }

  const film = (p) => (p.split('?')[0].match(/\/item\/view\/(\d+)/) || [])[1];
  const sameFilm = (a, b) => !!film(a) && film(a) === film(b);
  // адрес сменился: кнопки браузера, ручная правка, переход без перезагрузки
  function history_(e) {
    if (ours()) { if (stale) location.reload(); else { if (!shown) scroll = window.scrollY; show(); } }
    // ушли на другую страницу: прежнюю не показываем, ждём, пока softnav подменит содержимое
    // Тот же фильм под другим адресом (Плеер дописал /sNeM, пока настройки были открыты) — та же страница
    else if (shown && (!e || page() === under || sameFilm(page(), under))) hide(true);
  }
  function swapped() {
    if (!shown) return;
    if (!ours()) { hide(false); return; }
    under = page(); show();
  }
  window.addEventListener('popstate', history_);
  window.addEventListener('hashchange', history_);
  D.addEventListener('kp-softnav:before', () => { if (shown) queueMicrotask(swapped); });
  D.addEventListener('kp-softnav:load', swapped);
  // вернулись «Назад» из кэша браузера: значения GM в этой вкладке старые
  window.addEventListener('pageshow', (e) => { if (e.persisted) { stale = true; if (shown) location.reload(); } });

  function enter() {
    if (shown) return;
    scroll = window.scrollY;
    // копия состояния записи softnav: по ней он узнаёт, что страница под настройками та же
    if (!ours()) history.pushState(Object.assign({}, history.state), '', page() + HASH);
    if (stale) location.reload(); else show();
  }
  R.openSettings = enter;

  // вход из меню под аватаркой, отдельно от родных настроек аккаунта
  function entry() {
    const a = D.querySelector('.kp-avatar'), menu = a && a.parentElement.querySelector('.dropdown-menu');
    if (!menu || menu.querySelector('[data-kpr-set]')) return;
    const li = el('li'), link = el('a', 'dropdown-item'), icon = el('i', 'bi bi-palette me-2');
    li.setAttribute('data-kpr-set', '');
    link.href = HASH; link.append(icon, NAME);
    link.addEventListener('click', (e) => {
      if (!e.isTrusted || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault(); enter();
    });
    li.append(link);
    // перед последней чертой (над «Выходом»)
    menu.insertBefore(li, [...menu.querySelectorAll(':scope > li')].filter((x) => x.querySelector(':scope > hr')).pop() || null);
  }

  function ready() {
    entry();
    if (!ours()) return;
    if (D.querySelector('main#content')) show(); else uncover();
  }
  if (ours()) cover();
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', ready, { once: true }); else ready();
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

      --kp-accent: #1f9e67;
      --kp-accent-rgb: 31, 158, 103;
      --kp-accent-hover: #23b073;
      --kp-accent-active: #1a8758;
      --kp-on-accent: #ffffff;
      --kp-accent-2: #3b5fd9;
      --kp-accent-2-rgb: 59, 95, 217;
      --kp-accent-2-hover: #2c4cbd;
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
      --bs-link-color: var(--kp-accent-2);
      --bs-link-color-rgb: var(--kp-accent-2-rgb);
      --bs-link-hover-color: var(--kp-accent-2-hover);
      --bs-link-hover-color-rgb: 44, 76, 189;
      --bs-primary: var(--kp-accent);
      --bs-primary-rgb: var(--kp-accent-rgb);
      --bs-focus-ring-color: rgba(var(--kp-accent-rgb), .25);
    }

    /* --- места, где у сайта цвета вписаны напрямую (под тёмный фон) --- *∕
    html.tl-light .kp-poster,
    html.tl-light .kp-item-row {
      background: #fff; border-color: rgba(16, 24, 40, .07);
      box-shadow: 0 1px 2px rgba(16, 24, 40, .04);
    }
    html.tl-light .kp-poster:hover,
    html.tl-light .kp-poster:focus-visible {
      background: #fff; box-shadow: 0 10px 24px rgba(16, 24, 40, .10);
    }
    html.tl-light .kp-poster-img,
    html.tl-light .kp-cover,
    html.tl-light .kp-profile-avatar { box-shadow: 0 4px 14px rgba(16, 24, 40, .12); }

    /* плашки поверх постеров и кадров остаются тёмными — текст на них светлый *∕
    html.tl-light .kp-flag:not(.kp-flag-accent):not(.kp-flag-winner),
    html.tl-light .kp-rating-pill,
    html.tl-light .kp-episode:not(.is-active) .kp-episode-num,
    html.tl-light .kp-media-dur { color: #eef1f5; }
    html.tl-light .kp-item-row-rating .kp-rating-link { color: #eef1f5; }

    html.tl-light .kp-cell .form-control { background: rgba(16, 24, 40, .035); }
    html.tl-light .kp-episode:hover { border-color: rgba(16, 24, 40, .16); }
    html.tl-light .kp-segment .nav-link.active { box-shadow: 0 1px 4px rgba(16, 24, 40, .12); }
    html.tl-light .kp-typeahead { box-shadow: 0 12px 32px rgba(16, 24, 40, .12); }
    html.tl-light .kp-selection-tools .kp-iconbtn { box-shadow: 0 2px 8px rgba(16, 24, 40, .2); color: #eef1f5; }
    html.tl-light .table {
      --bs-table-striped-bg: rgba(16, 24, 40, .025);
      --bs-table-hover-bg: rgba(16, 24, 40, .045);
    }
    html.tl-light .tooltip { --bs-tooltip-bg: #1c2230; --bs-tooltip-color: #fff; }
    html.tl-light .kp-topbar { border-bottom-color: rgba(16, 24, 40, .07); }

    /* --- плавный переход при переключении (только в момент клика) --- *∕
    html.tl-anim, html.tl-anim *, html.tl-anim *::before, html.tl-anim *::after {
      transition: background-color .35s ease, border-color .35s ease, color .35s ease, box-shadow .35s ease !important;
    }

    /* --- кнопка в шапке --- *∕
    .tl-toggle { position: relative; }
    .tl-toggle .bi { transition: transform .35s cubic-bezier(.2, .9, .3, 1.3); }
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
  --kp-bg: #08080a !important;         /* фон страницы *∕
  --kp-surface: #0e0e11 !important;    /* шапка, меню слева, панели *∕
  --kp-surface-2: #17171b !important;  /* кнопки, выпадашки *∕
  --kp-surface-3: #232328 !important;  /* наведение *∕
  --kp-line: rgba(255, 255, 255, .075) !important;
  --kp-text: #dcdde1 !important;
  --kp-text-2: #9d9ea7 !important;
  --kp-text-3: #81828c !important;
  --kp-overlay: rgba(0, 0, 0, .72) !important;
  --kp-shadow: 0 12px 32px rgba(0, 0, 0, .6) !important;
}
html[data-bs-theme="dark"] .kp-poster:hover,
html[data-bs-theme="dark"] .kp-poster:focus-visible {
  background-color: rgba(255, 255, 255, .06) !important;
  border-color: rgba(255, 255, 255, .18) !important;
}

/* ===== СВЕТЛАЯ ===== *∕
html[data-bs-theme="light"]:root {
  --kp-bg: #f0f0f3 !important;
  --kp-surface: #ffffff !important;
  --kp-surface-2: #f6f6f8 !important;
  --kp-surface-3: #e2e2e7 !important;
  --kp-line: rgba(0, 0, 0, .1) !important;
  --kp-text: #101013 !important;
  --kp-text-2: #4e4f58 !important;
  --kp-text-3: #666771 !important;
  --kp-accent: #0c8350 !important;
  --kp-accent-rgb: 12, 131, 80 !important;
  --kp-accent-hover: #0a7346 !important;
  --kp-accent-active: #08613b !important;
  --kp-on-accent: #ffffff !important;
  --kp-warn: #8f5a00 !important;
  --kp-danger: #c62828 !important;
  --kp-shadow: 0 10px 28px rgba(0, 0, 0, .13) !important;
}
html[data-bs-theme="light"] .kp-poster {
  border-color: rgba(0, 0, 0, .09) !important;
  box-shadow: 0 1px 3px rgba(0, 0, 0, .06) !important;
}
html[data-bs-theme="light"] .kp-poster:hover,
html[data-bs-theme="light"] .kp-poster:focus-visible {
  border-color: rgba(0, 0, 0, .22) !important;
  box-shadow: 0 8px 22px rgba(0, 0, 0, .12) !important;
}
/* жёлтый текст на белом не читался *∕
html[data-bs-theme="light"] .kp-topbar .text-warning { color: #8f5a00 !important; }

/* ===== ОБЩЕЕ: плашки на постерах без синевы ===== *∕
.kp-rating-pill, .kp-flag:not(.kp-flag-accent) {
  background-color: rgba(8, 8, 10, .8) !important;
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
    html .kp-chips { gap: 6px; }
    html .kp-chip {
      height: 26px; padding: 0 10px; border: 0; border-radius: var(--kp-radius-xs);
      background: color-mix(in srgb, var(--kp-text) 8%, transparent);
      color: var(--kp-text-2); font-size: .8125rem; font-weight: 600; line-height: 1; font-variant-numeric: tabular-nums;
    }
    html .kp-chip.kp-chip-accent { color: var(--kp-text); font-weight: 700; }
    html a.kp-chip:hover { background: color-mix(in srgb, var(--kp-text) 14%, transparent); color: var(--kp-text); }

    /* --- фокус с клавиатуры: одна рамка цвета сайта вместо синей браузерной --- *∕
    /* блоки названы поимённо, чтобы правило не касалось плеера: он меняет разметку всё время, пока идёт фильм *∕
    html :is(.kp-topbar, .kp-sidebar, .kp-tabbar, .kp-page-head, .kp-seasons, .kp-tabs, .kp-dl, .kp-strip, .kp-grid, .kp-episode-grid, .kp-item-rows, .kp-section-title, .kp-cats-side) :is(a, button):focus-visible:not(.btn) { outline: 2px solid var(--kp-accent); outline-offset: 2px; }
    html .kp-sidebar .kp-nav-link:focus-visible, html .dropdown-item:focus-visible, html .nav-tabs .nav-link:focus-visible, html .kp-cats-side .nav-link:focus-visible { outline-offset: -2px; }

    /* --- вкладки: подчёркивание вместо «папок» --- *∕
    html .nav-tabs { gap: 24px; border-bottom: 1px solid var(--kp-line); }
    html .nav-tabs .nav-link { margin: 0 0 -1px; padding: 10px 0; border: 0; border-radius: 0; background: none; color: var(--kp-text-2); font-weight: 600; }
    html .nav-tabs .nav-link:hover { color: var(--kp-text); }
    html .nav-tabs .nav-link.active { background: none; color: var(--kp-text); box-shadow: inset 0 -2px 0 var(--kp-accent); }

    /* --- страница фильма: линия и заголовок как в остальных разделах, «Добавить» без яркой рамки --- *∕
    html .kp-main hr:not(.dropdown-divider) { border-top: 1px solid var(--kp-line); opacity: 1; }
    /* без :has() по странице с плеером: с ним браузер пересчитывал лишние стили при каждом изменении внутри плеера *∕
    html .kp-main hr + .lead { font-size: 1.125rem; font-weight: 700; line-height: 1.2; }
    html .kp-dl .btn-outline-primary { --bs-btn-border-color: transparent; --bs-btn-bg: rgba(var(--kp-accent-rgb), .1); --bs-btn-hover-border-color: transparent; --bs-btn-border-radius: var(--kp-radius-xs); }

    /* --- выпадающие меню: пункт внутри скруглённой панели сам скруглён --- *∕
    html .dropdown-menu { --bs-dropdown-padding-x: 6px; --bs-dropdown-padding-y: 6px; --bs-dropdown-item-padding-x: 10px; --bs-dropdown-divider-margin-y: 6px; --bs-dropdown-link-active-bg: rgba(var(--kp-accent-rgb), .12); --bs-dropdown-link-active-color: var(--kp-text); }
    html .dropdown-item { border-radius: var(--kp-radius-sm); }
    html .dropdown-item.active { font-weight: 600; }

    /* --- сообщение сайта: в палитре сайта, а не голубое из Bootstrap --- *∕
    html .alert-info { --bs-alert-bg: rgba(var(--kp-accent-rgb), .1); --bs-alert-border-color: transparent; --bs-alert-color: var(--kp-text); }

    /* --- одна высота и одно скругление у соседей в шапке страницы и у страниц --- *∕
    html .kp-segment { border-radius: var(--kp-radius-sm); --bs-nav-pills-border-radius: 7px; }
    html .kp-segment .nav-link.active { box-shadow: none; }
    html .kp-filter-toggle { --bs-btn-border-radius: var(--kp-radius-sm); min-height: 46px; --bs-btn-border-color: transparent; }
    html .pagination { --bs-pagination-border-radius: var(--kp-radius-sm); }

    /* --- лента серий: рамка текущей не срезается, погашенная стрелка не висит поверх первой карточки --- *∕
    html .kp-strip:not(.kp-strip--posters) > .kp-strip-track { padding-block: 3px; margin-block: -3px; }
    html .kp-strip-arrow[disabled] { opacity: 0; }   /* элемент остаётся: иначе двойной клик по стрелке попадёт в карточку под ней *∕
    html .kp-episode .kp-watched { color: #fff; }   /* зелёная галочка на тёмном круге в светлой теме не читалась *∕
    html .kp-strip-track > .kp-episode .kp-watched { display: none; }   /* в ленте сезона то же говорит галочка в углу *∕

    /* --- поиск и папки закладок: длинное название в две строки, переключатель и корзина на его линии --- *∕
    html .kp-item-row.tr-row .kp-item-row-title { flex-wrap: wrap; align-items: center; gap: 4px var(--kp-space-2); }
    html .kp-item-row.tr-row .kp-item-row-name { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; white-space: normal; }
    html .kp-item-row.tr-row :is(.kp-item-row-check, .kp-item-row-actions) { margin: -12px -8px 0 calc(-1 * var(--kp-space-2)); }

    /* --- поиск в шапке: в покое незаметный и узкий, при фокусе растёт вправо --- *∕
    html .kp-topbar .kp-search :is(.form-control, .kp-search-btn) { border-radius: var(--kp-radius-sm); }
    /* только сетка шапки (от 992px): там правые кнопки стоят в своей колонке и не сдвигаются; уже поле и так делит строку с кнопками *∕
    @media (min-width: 992px) {
      /* поле сдвинуто влево на отступ значка внутри кнопки: сама лупа стоит на одной линии с названием и не двигается,
         а фон при наведении и фокусе проявляется вокруг неё *∕
      html .kp-topbar .kp-search { left: calc((1.05rem - var(--kp-tap)) / 2); max-width: 210px; transition: max-width .18s ease; }
      /* правый отступ меньше: иначе подсказка «Название или имя...» обрезается в 210px *∕
      html .kp-topbar .kp-search .form-control { padding-right: var(--kp-space-2); background-color: transparent; transition: background-color .18s ease; }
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

  `);

  // Мягкий переход оставляет меню на месте, и пункт после клика мышью держит фокус: первая же клавиша (Shift, стрелка, Esc)
  // зажигала на нём рамку. После клика мышью фокус снимаем; у нажатия с клавиатуры detail = 0, там он остаётся.
  window.addEventListener('click', (e) => {
    if (!e.detail || !e.target.closest) return;
    const el = e.target.closest(':is(.kp-sidebar, .kp-tabbar) :is(a, button), .tl-toggle');
    if (el && el === document.activeElement) el.blur();
  });
})();

};

// ---------------------------------------------------------------------- модуль: accent
MODULES.accent = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';
  // у оранжевого оттенки подобраны руками
  const ORANGE = {
    dark: { accent: '#ff7a1a', hover: '#ff8f3d', active: '#e86a0c', on: '#1c0f05' },
    light: { accent: '#a04400', hover: '#8f3c00', active: '#7d3400', on: '#ffffff' },
  };
  const BASE = { orange: '#ff7a1a', blue: '#7ab0ff', red: '#ef4136', white: '#ffffff', gray: '#9aa0a8' };
  const GREEN = '#2ac07f';

  // ---------- цвет ----------
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
  const hex = (a) => '#' + a.map((x) => Math.round(Math.min(255, Math.max(0, x))).toString(16).padStart(2, '0')).join('');
  const lin = (x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); };
  const gam = (x) => 255 * (x <= 0.0031308 ? x * 12.92 : 1.055 * Math.pow(x, 1 / 2.4) - 0.055);
  const lum = (h) => { const [r, g, b] = rgb(h).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
  const mix = (c, bg, k) => { const a = rgb(c), b = rgb(bg); return hex(a.map((x, i) => x * k + b[i] * (1 - k))); };
  function toLch(h) {
    const [r, g, b] = rgb(h).map(lin);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    const A = 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, B = 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s;
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, Math.hypot(A, B), Math.atan2(B, A)];
  }
  // не помещается в sRGB: убираем насыщенность, тон и светлота те же
  function fromLch(L, C, h) {
    for (;; C -= 0.004) {
      const A = Math.max(0, C) * Math.cos(h), B = Math.max(0, C) * Math.sin(h);
      const l = Math.pow(L + 0.3963377774 * A + 0.2158037573 * B, 3), m = Math.pow(L - 0.1055613458 * A - 0.0638541728 * B, 3), s = Math.pow(L - 0.0894841775 * A - 1.291485548 * B, 3);
      const c = [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
      if (C <= 0 || c.every((x) => x >= -0.001 && x <= 1.001)) return hex(c.map((x) => gam(Math.min(1, Math.max(0, x)))));
    }
  }
  // двигать светлоту от L с шагом, пока цвет не подойдёт
  function fit(L, C, h, step, good) {
    let c = fromLch(L, C, h);
    while (!good(c) && L + step >= 0 && L + step <= 1) { L += step; c = fromLch(L, C, h); }
    return c;
  }
  const onFor = (c) => (ratio(c, '#ffffff') >= ratio(c, '#121212') ? '#ffffff' : '#121212');
  // наведение и нажатие: дальше от цвета текста на акценте; упёрлись в чёрное или белое — в другую сторону, не теряя читаемости
  function states(accent) {
    const [L, C, h] = toLch(accent), on = onFor(accent);
    let d = on === '#ffffff' ? -0.05 : 0.05;
    if (L + 2 * d < 0.1 || L + 2 * d > 0.98) d = -d;
    if (L < 0.2 && d > 0) d = 0.18;   // у самого чёрного мелкий шаг на глаз не виден
    const at = (k) => { for (let x = L + d * k; Math.abs(x - L) > 0.005; x -= d / 5) { const c = fromLch(x, C, h); if (ratio(on, c) >= 4.5) return c; } return accent; };
    return { accent, hover: at(1), active: at(2), on };
  }
  // тёмная тема: не темнее 0,65 и читается на тонированной подложке самого светлого из тёмных фонов страницы
  function dark(base) {
    const [L, C, h] = toLch(base);
    return states(fit(Math.max(L, 0.65), C, h, 0.005, (c) => ratio(c, mix(c, '#1c202b', 0.14)) >= 4.6));
  }
  // светлая: то же на светлом фоне. Белый и серый уводим в графит: средне-серый акцент не отличить от обычных подписей
  function light(base) {
    const [L, C, h] = toLch(base);
    return states(fit(C < 0.04 ? Math.min(L, 0.3 + (1 - L) * 0.25) : L, C, h, -0.005, (c) => ratio(c, mix(c, '#f0f0f3', 0.14)) >= 4.6));
  }
  // плеер всегда на тёмном кадре: слишком тёмный цвет осветляем
  function video(base) { const [L, C, h] = toLch(base); return fit(L, C, h, 0.005, (c) => ratio(c, '#121212') >= 4.5); }

  // наведение на ссылку: в тёмной теме светлее (dir = 1), в светлой темнее (-1); у самого белого и чёрного в обратную сторону
  function linkHover(c, dir) {
    const [L, C, h] = toLch(c);
    const k = dir > 0 && L > 0.93 ? -0.1 : dir < 0 && L < 0.2 ? 0.18 : dir * 0.07;
    return fromLch(Math.min(1, Math.max(0, L + k)), C, h);
  }

  // ---------- правила сайта ----------
  // --kp-accent-2 у сайта отвечает только за цвет ссылок
  const vars = (s, dir) => {
    const over = linkHover(s.accent, dir);
    return `--kp-accent: ${s.accent} !important; --kp-accent-rgb: ${rgb(s.accent).join(', ')} !important;
      --kp-accent-hover: ${s.hover} !important; --kp-accent-active: ${s.active} !important; --kp-on-accent: ${s.on} !important;
      --kp-accent-2: ${s.accent} !important; --kp-accent-2-rgb: ${rgb(s.accent).join(', ')} !important; --kp-accent-2-hover: ${over} !important;
      --bs-link-color: var(--kp-accent-2) !important; --bs-link-color-rgb: var(--kp-accent-2-rgb) !important;
      --bs-link-hover-color: var(--kp-accent-2-hover) !important; --bs-link-hover-color-rgb: ${rgb(over).join(', ')} !important;`;
  };
  // белые галочки, точки и бегунки выключателей Bootstrap на почти белом акценте не видны
  const icon = (body) => `url("data:image/svg+xml,%3csvg xmlns='http://www.w3.org/2000/svg' viewBox='${body}%3c/svg%3e")`;
  const DARK_MARKS = `
    html:root .form-check-input:checked[type=checkbox] { --bs-form-check-bg-image: ${icon("0 0 20 20'%3e%3cpath fill='none' stroke='%23121212' stroke-linecap='round' stroke-linejoin='round' stroke-width='3' d='m6 10 3 3 6-6'/%3e")}; }
    html:root .form-check-input:checked[type=radio] { --bs-form-check-bg-image: ${icon("-4 -4 8 8'%3e%3ccircle r='2' fill='%23121212'/%3e")}; }
    html:root .form-switch .form-check-input:checked { --bs-form-switch-bg: ${icon("-4 -4 8 8'%3e%3ccircle r='3' fill='%23121212'/%3e")}; }`;
  // то, что Bootstrap и браузер красят своим синим, а сайт не перекрыл
  const knob = (c) => icon(`-4 -4 8 8'%3e%3ccircle r='3' fill='%23${c.slice(1)}'/%3e`);
  const rest = (d, l) => `
    html { accent-color: var(--kp-accent); }
    html ::selection { background: var(--kp-accent); color: var(--kp-on-accent); }
    html .nav-link:focus-visible, html .btn-close:focus { box-shadow: 0 0 0 .25rem rgba(var(--kp-accent-rgb), .25); }
    html .btn-link { --bs-btn-focus-shadow-rgb: var(--kp-accent-rgb); }
    html .progress, html .progress-stacked { --bs-progress-bar-bg: var(--kp-accent); }
    html .form-check-input[type=checkbox]:indeterminate { background-color: var(--kp-accent); border-color: var(--kp-accent); }
    html .form-switch .form-check-input:focus:not(:checked) { --bs-form-switch-bg: ${knob(d.accent)}; }
    html[data-bs-theme="light"] .form-switch .form-check-input:focus:not(:checked) { --bs-form-switch-bg: ${knob(l.accent)}; }
    html :is(.kp-list-card, .kp-comment, .kp-post-body, .kp-auth-card, .alert, .table, .tab-content) a:not(.btn):focus-visible { outline: 2px solid var(--kp-accent); outline-offset: 2px; }`;
  // белая или серая ссылка похожа на обычный текст: там, где сайт не подчёркивает, подчёркиваем сами.
  // Ссылки, которые сайт сам красит цветом текста (названия, «Информация»), не трогаем
  const PLAIN = '.kp-dl, .kp-cell--row, .kp-media, .kp-item-row-title, .kp-section-title, .kp-post-title, .kp-page-head, .kp-typeahead, .kp-comment .btn-link';
  const LINKS = `html :is(.kp-main, .kp-auth-main) :is(a:not([class]), a.text-primary, a.btn-link, a.alert-link):not(:is(${PLAIN}) a, .kp-comment .btn-link), html .kp-item-row-genres a`;
  const UNDERLINE = `
    ${LINKS} { text-decoration-line: underline; text-decoration-thickness: 1px; text-underline-offset: .2em; text-decoration-color: color-mix(in srgb, currentColor 45%, transparent); }
    :is(${LINKS}):hover { text-decoration-color: currentColor; }
    /* строка жанров в списке низкая и с overflow: hidden: черту под ней срезает. Добавляем снизу место, высота строки прежняя *∕
    html .kp-item-row-genres { padding-bottom: 3px; margin-bottom: -3px; }`;
  function site(d, l, mark, gray) {
    // селекторы с запасом по весу: colors.js задаёт свой зелёный светлой темы тоже с !important
    return `
    html:root:root { ${vars(d, 1)} --bs-primary: var(--kp-accent) !important; --bs-primary-rgb: var(--kp-accent-rgb) !important; }
    html:root:root[data-bs-theme="light"] { ${vars(l, -1)} }
    /* кнопки бегунков пишут по акценту белым *∕
    html:root .qp-chip.is-on, html:root .qp-chip.is-reset.is-on { color: var(--kp-on-accent) !important; }
    /* значок «просмотрено» стоит на тёмном круге и в светлой теме: ему яркий оттенок *∕
    html .kp-watched { color: ${mark}; }
    /* у серии он на кадре, в светлой теме почти белом: заливаем круг цветом темы (polish.js задаёт здесь белый значок) *∕
    html:root .kp-episode .kp-watched { background: var(--kp-accent); color: var(--kp-on-accent); }
    /* уголок «просмотрено» (durations.js): почти непрозрачный, чтобы галочка читалась на любом постере; галочка белая или чёрная по контрасту *∕
    html .rikilucy7-watched { background: radial-gradient(circle at 100% 0, rgba(var(--kp-accent-rgb), .9) 0 20px, transparent 21px); }
    html .rikilucy7-watched .bi { color: var(--kp-on-accent); }`
      + rest(d, l)
      + (gray ? UNDERLINE : '')
      + (ratio(d.accent, '#ffffff') < 2 ? DARK_MARKS.replace(/html:root /g, 'html:root[data-bs-theme="dark"] ') : '');
  }

  const HEX = /^#[0-9a-f]{6}$/i;
  const st = document.createElement('style');
  st.id = 'kpr-accent';
  const paint = () => {
    const name = R.val('accent'), own = String(R.val('accentOwn'));
    const base = name === 'own' ? (HEX.test(own) ? own : '') : BASE[name] || '';   // пусто = зелёный сайта
    const player = base ? video(base) : GREEN;
    let css = '';
    const gray = !!base && toLch(base)[1] < 0.05;
    if (base) css = name === 'orange' ? site(ORANGE.dark, ORANGE.light, player) : site(dark(base), light(base), player, gray);
    if (R.val('paintPlayer')) css += `\n    html:root { --kpr-player-accent: ${player}; --kpr-player-on-accent: #121212; }`;
    st.textContent = css;
    if (!css) st.remove(); else if (!st.isConnected) document.documentElement.appendChild(st);
  };
  R.on('accent', paint);
  R.on('accentOwn', paint);
  R.on('paintPlayer', paint);
  paint();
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
  const RAIL_ALPHA = 62;    // % — непрозрачность свёрнутой полоски в режиме «поверх контента»
  const GUTTER = 12;        // px — зазор между полоской и текстом страницы (текст не уходит под полоску)

  const html = document.documentElement;
  let animTimer = null;
  const setPinned = (v) => {
    GM_setValue('pinned', v);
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
        background: var(--kp-surface) !important;
        border-right: 1px solid var(--kp-line);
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
        border-top: 1px solid var(--kp-line);
        background: var(--kp-surface);
      }
      .ks-pin { width: 100%; border: 0; background: none; font: inherit; font-size: .9375rem; text-align: left; }

      /* --- «поверх контента»: свёрнутая полоска полупрозрачная и не занимает место (закреплённое меню — как раньше) ---
         цвета берутся из токенов сайта (--kp-surface), поэтому светлая и тёмная темы (kinopub-colors, kinopub-light-theme)
         работают сами *∕
      @supports (background: color-mix(in srgb, red 50%, transparent)) {
        html.ks-on.ks-ov:not(.ks-pinned) .kp-sidebar {
          background: color-mix(in srgb, var(--kp-surface) ${RAIL_ALPHA}%, transparent) !important;
          -webkit-backdrop-filter: blur(14px) saturate(1.35); backdrop-filter: blur(14px) saturate(1.35);
          transition: width ${ANIM}ms cubic-bezier(.4, 0, .2, 1) ${LEAVE_DELAY}ms,
                      box-shadow ${ANIM}ms ease ${LEAVE_DELAY}ms,
                      background-color 170ms ease ${LEAVE_DELAY}ms;
        }
        /* наведение: сразу непрозрачная (без задержки), меню выдвигается как обычно *∕
        html.ks-on.ks-ov:not(.ks-pinned) .kp-sidebar:hover {
          background: var(--kp-surface) !important;
          transition: width ${ANIM}ms cubic-bezier(.4, 0, .2, 1) ${HOVER_DELAY}ms,
                      box-shadow ${ANIM}ms ease ${HOVER_DELAY}ms,
                      background-color 150ms ease 0ms;
        }
        html.ks-on.ks-ov.ks-anim:not(.ks-pinned) .kp-sidebar {
          transition: width ${ANIM}ms ease, background-color 170ms ease;
        }
        /* непрозрачный фон того же оттенка, что полоска: иначе пункты меню просвечивают сквозь кнопку *∕
        html.ks-on.ks-ov:not(.ks-pinned) .kp-sidebar:not(:hover) .ks-pin-wrap { background: color-mix(in srgb, var(--kp-surface) ${RAIL_ALPHA}%, var(--kp-bg)); }
        html.ks-on.ks-ov .kp-nav-link .bi { transition: opacity 170ms ease; }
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
    if (isSerial && durs.length) {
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

  // 6300 → «1:45», 2700 → «0:45»
  function hm(sec) {
    const m = Math.round(sec / 60);
    return `${Math.floor(m / 60)}ч:${pad(m % 60)}м`;
  }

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
      const end = endAt(info.d);
      return { short: hm(info.d), long: `${hm(info.d)} · до ${end.text}`, late: end.late };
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
      gap: 3px !important; max-width: 100%;
    }
    .kp-poster .kp-rating-pill, .tr-row-poster .kp-rating-pill {
      display: inline-flex !important; align-items: center;
      gap: 2px !important; padding: 1px 5px !important;
      font-size: 10.5px !important; letter-spacing: -.2px;
      white-space: nowrap; flex-shrink: 1; min-width: 0;
    }
    .kp-poster .kp-rating-pill .kp-mark, .tr-row-poster .kp-rating-pill .kp-mark { margin: 0 2px 0 0 !important; }
    .kp-poster .kp-rating-pill .bi, .tr-row-poster .kp-rating-pill .bi { font-size: 9px !important; }
    .kp-poster .kp-mark-imdb, .tr-row-poster .kp-mark-imdb { font-size: 7.5px !important; padding: 0 2px !important; line-height: 1.3 !important; }
    .kp-poster .kp-mark-kinopoisk, .tr-row-poster .kp-mark-kinopoisk { width: 10px !important; height: 10px !important; background-size: contain !important; }
    .tr-row-poster .kp-rating-pill { height: 20px !important; }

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
      background: radial-gradient(circle at 100% 0, rgba(46, 204, 113, .5) 0 20px, transparent 21px);
      pointer-events: none;
    }
    .rikilucy7-watched .bi {
      position: absolute; top: 5px; right: 5px;
      color: rgba(255, 255, 255, 1); font-size: 10px; line-height: 1;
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

    .kp-item-row.tr-row .kp-item-row-title { font-size: .95rem; }
    .kp-item-row.tr-row .kp-type { font-size: .625rem; padding: 2px 6px; }
    .kp-item-row.tr-row .kp-item-row-sub,
    .kp-item-row.tr-row .kp-item-row-meta,
    .kp-item-row.tr-row .kp-item-row-genres { font-size: .8125rem; }
    .kp-item-row.tr-row .kp-item-row-plot { font-size: .78rem; line-height: 1.4; -webkit-line-clamp: 6; }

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
  // Зелёный уголок «просмотрено»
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
        const i = document.createElement('i');
        i.className = 'bi bi-check-lg';
        w.appendChild(i);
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

  async function load(a, id) {
    if (inflight.has(id)) return;
    inflight.add(id);
    showLoader(a);

    try {
      let text = await fromSoftnav(id);
      if (!text && !a.matches(':hover')) { removeFlag(a); return; }   // увели курсор, запрос отменён: сами не качаем
      if (!text) {
        const res = await fetch(new URL(hrefOf(a), location.href), { credentials: 'include' });
        text = res.ok ? await res.text() : '';
      }
      const info = text ? parse(text) : null;
      if (info) { setInfo(id, info); renderAll(id, info); }
      else removeFlag(a);
    } catch {
      removeFlag(a);
    } finally {
      inflight.delete(id);
    }
  }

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
      const info = parse(document.documentElement.outerHTML);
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

  const ACCENT = 'var(--bs-primary, #ff6b35)';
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
      align-items: center !important; gap: 8px; padding-top: 0 !important; padding-bottom: 0 !important;
    }
    .tr-actions .btn {
      display: inline-flex !important; align-items: center; justify-content: center; gap: 6px;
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
      border-radius: 2px; pointer-events: none;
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
      border-radius: 50%; background: #fff; border: 3px solid ${ACCENT};
      box-shadow: 0 1px 4px rgba(0, 0, 0, .4); cursor: grab;
    }
    .tr-wrap input[type=range]::-moz-range-thumb {
      pointer-events: auto;
      width: ${THUMB - 6}px; height: ${THUMB - 6}px;
      border-radius: 50%; background: #fff; border: 3px solid ${ACCENT};
      box-shadow: 0 1px 4px rgba(0, 0, 0, .4); cursor: grab;
    }
    .tr-wrap input[type=range]:active::-webkit-slider-thumb { cursor: grabbing; transform: scale(1.1); }

    /* --- быстрый выбор: панель с «веером» вариантов --- *∕
    .qp {
      position: fixed; z-index: 2000;
      display: flex; flex-wrap: wrap; gap: 6px; padding: 10px;
      background: var(--bs-body-bg, #1b1e27); color: var(--bs-body-color, #e6e6e6);
      border: 1px solid rgba(127, 127, 127, .25); border-radius: 14px;
      box-shadow: 0 14px 36px rgba(0, 0, 0, .5);
      opacity: 0; pointer-events: none; transform: translateY(-4px);
      transition: opacity .15s ease, transform .15s ease;
    }
    .qp.open { opacity: 1; pointer-events: auto; transform: none; }

    .qp-chip {
      border: 1px solid rgba(127, 127, 127, .3); background: rgba(127, 127, 127, .12);
      color: inherit; border-radius: 999px; padding: 7px 13px;
      font: 500 13px/1 system-ui, -apple-system, sans-serif; white-space: nowrap; cursor: pointer;
      opacity: 0; transform: translate(-8px, -10px) rotate(-14deg) scale(.85); transform-origin: 0 50%;
      transition: transform .32s cubic-bezier(.2, .9, .3, 1.35), opacity .2s ease,
                  background .15s, border-color .15s;
    }
    .qp.open .qp-chip { opacity: 1; transform: none; transition-delay: calc(var(--i) * 10ms), calc(var(--i) * 10ms), 0s, 0s; }
    .qp-chip:hover { background: rgba(127, 127, 127, .26); }
    .qp-chip.is-on { background: ${ACCENT}; border-color: ${ACCENT}; color: #fff; }
    .qp-chip.is-reset { border-style: dashed; background: transparent; }
    .qp-chip.is-reset.is-on { border-style: solid; background: ${ACCENT}; color: #fff; }

    .kp-cell-hint.tr-hint { cursor: pointer; transition: color .15s; }
    .kp-cell-hint.tr-active { color: ${ACCENT}; font-weight: 600; }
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
run('menu', 'menu.');   // первым: прячет пункты до первой отрисовки
// страница настроек на сайте: раньше softnav (её popstate) и прячет содержимое до отрисовки, если открыт её адрес
run('settings', 'ui.');
// второй вход, когда меню под аватаркой нет (узкое окно, не вошли)
GM_registerMenuCommand('Настройки оформления Kinopub', () => { if (R.openSettings) R.openSettings(); });
run('light', 'th.');   // до цветов: цвета перекрывают его светлую палитру
if (R.val('colors')) run('colors', 'col.');
run('polish', 'pl.');
run('accent', 'ac.');   // цвет сайта и плеера, действует и без «Строгих цветов»
if (R.val('sidebar')) run('sidebar', 'sb.');
if (R.val('durations')) run('durations', 'dur.');
if (R.val('sliders')) { const go = () => run('sliders', 'rs.'); if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', go, { once: true }); else go(); }   // бегункам нужен body

// скрытый откат мягкого перехода на фильм: значение softFilm = false во вкладке «Значения» скрипта в Violentmonkey
if (GM_getValue('softFilm') === false) document.documentElement.setAttribute('data-kpr-nofilm', '1');
// --- мир страницы: softnav и прыжок из поиска; один inline-<script>, у каждого модуля свой try/catch ---
(function () {
  const pageModules = [
    ['Списки без перезагрузки', R.val('softnav'), "// Разбор ответа со страницей фильма для мягкого перехода (вставляется перед softnav.js). Чистые функции: документ и его текст на входе,\n// данные плеера и недостающие узлы на выходе, или Error с причиной, по которой переход будет обычным. Код из ответа не выполняется.\n// Всё, чего нет в белом списке, = обычный переход. Расширять список ТОЛЬКО здесь: SCRIPT_OK и FRAMES.\nconst kpFilm = (function () {\n  'use strict';\n\n  const FILM = /^\\/item\\/view\\/\\d+(\\/[^\\/]*)?\\/?$/;\n  const address = (src, base) => { try { const u = new URL(src, base); return u.origin + u.pathname; } catch (e) { return src; } };\n  // type, при котором браузер содержимое script не выполняет: это данные\n  const DATA_TYPE = /^(application\\/(ld\\+)?json|text\\/(template|html|x-template|plain))$/i;\n\n  // ---------- белый список (снят с живых страниц фильма и сериала) ----------\n  const own = (u, base) => { try { return new URL(u, base).origin === new URL(base).origin; } catch (e) { return false; } };\n  const pathOf = (u, base) => { try { return new URL(u, base).pathname; } catch (e) { return ''; } };\n  const VIDEOJS = /^\\/libs\\/video\\.js-[\\w.]+\\/video\\.min\\.js$/;\n  const VIDEOJS_CSS = /^\\/libs\\/video\\.js-[\\w.]+\\/video-js(\\.min)?\\.css$/;\n  const CAST = /^\\/cv\\/js\\/sender\\/v1\\/cast_(sender|framework)\\.js$/;\n  // script из ответа (не из noscript) допустим, если подходит хотя бы одно правило. Ничего из этого не выполняется.\n  const src = (s) => s.getAttribute('src');\n  const SCRIPT_OK = [\n    (s, c) => !!src(s) && c.paths.has(address(src(s), c.base)),                                // такой файл в документе уже есть\n    (s, c) => !!src(s) && own(src(s), c.base) && pathOf(src(s), c.base).startsWith('/shark/'),   // родной плеер и его значки\n    (s, c) => !!src(s) && own(src(s), c.base) && VIDEOJS.test(pathOf(src(s), c.base)),           // трейлер: подключим по вкладке\n    (s, c) => !!src(s) && CAST.test(pathOf(src(s), c.base)),                                    // Chromecast родного плеера\n    (s) => !src(s) && /PLAYER_PLAYLIST/.test(s.textContent),                                   // данные плеера: читаем\n    (s, c) => !src(s) && c.inline.has(s.textContent.trim()),                                   // дословно такой же уже есть\n    (s) => !src(s) && DATA_TYPE.test(s.getAttribute('type') || ''),\n    (s) => !src(s) && /^lucide\\.createIcons\\(\\);?$/.test(s.textContent.trim()),\n    (s) => !src(s) && s.textContent.length <= 600 && /vidstack/i.test(s.textContent) && !!s.closest('main'),   // заготовка родного плеера\n  ];\n  // <video> в разобранном ответе переименован в <kpr-video> (softnav.js): иначе Chrome не освобождает весь разобранный документ\n  const TRAILER = 'kpr-video#kpTrailerVideo';   // единственный video, который может быть в ответе\n  const FRAMES = 'iframe, video, kpr-video';\n  // стили родного плеера (мы его прячем) не берём; стили video.js подключаются вместе с трейлером\n  const skipCss = (href, base) => own(href, base) && (pathOf(href, base).startsWith('/shark/') || VIDEOJS_CSS.test(pathOf(href, base)));\n\n  // в причине отказа не должно быть адресов сайта и токенов: у файла только путь, у кода только первые имена\n  const label = (s, base) => {\n    const src = s.getAttribute('src');\n    if (src) { try { return 'скрипт ' + new URL(src, base).pathname.slice(0, 60); } catch (e) { return 'скрипт'; } }\n    const names = (s.textContent.match(/\\b(?:window|document)\\.[A-Za-z_$]{1,30}|\\b[A-Za-z_$]{2,20}(?=\\s*[(=.])/g) || []).slice(0, 3);\n    return 'inline-скрипт (' + names.join(', ') + '; ' + s.textContent.length + ' зн.)';\n  };\n  const real = (list) => [...list].filter((n) => !n.closest('noscript'));   // DOMParser разбирает noscript как обычную разметку\n  const fail = (why) => { throw new Error(why); };\n\n  // PLAYER_START_INDEX и т.п.: только число, строка в кавычках или null\n  function scalar(code, name, required) {\n    const m = new RegExp(name + '\\\\s*=\\\\s*(-?\\\\d+(?:\\\\.\\\\d+)?|null|\"[^\"\\\\\\\\\\\\n]*\"|\\'[^\\'\\\\\\\\\\\\n]*\\')\\\\s*(?:;|\\\\n|$)').exec(code);\n    if (!m) { if (required || new RegExp(name + '\\\\s*=').test(code)) fail('не разобран ' + name); return null; }\n    const v = m[1];\n    if (v === 'null') return null;\n    return /^[\"']/.test(v) ? v.slice(1, -1) : Number(v);\n  }\n  function json(text, what) { try { return JSON.parse(text); } catch (e) { return fail('не разобран ' + what); } }\n\n  // те же регулярки, что в durations.js и в adapter.refresh() плеера\n  function playerData(code, id) {\n    const pl = /PLAYER_PLAYLIST\\s*=\\s*(\\[[\\s\\S]*?\\]);\\s*window\\.PLAYER_START_INDEX/.exec(code);\n    if (!pl) fail('нет данных плеера');\n    const playlist = json(pl[1], 'PLAYER_PLAYLIST');\n    if (!Array.isArray(playlist) || !playlist.length) fail('пустой список записей');\n    for (const e of playlist) if (!e || e.id == null || e.media_id == null || typeof e.manifest !== 'string' || !/^https:/i.test(e.manifest)) fail('неполная запись плеера');\n    const ss = /PLAYER_SEASONS\\s*=\\s*(\\[[\\s\\S]*?\\]);/.exec(code);\n    if (!ss && /PLAYER_SEASONS\\s*=/.test(code)) fail('не разобран PLAYER_SEASONS');\n    const itemId = scalar(code, 'PLAYER_ITEM_ID', true);\n    if (String(itemId) !== id) fail('данные не от этого фильма');\n    return { v: 1, playlist, start: scalar(code, 'PLAYER_START_INDEX', true), itemId, seasons: ss ? json(ss[1], 'PLAYER_SEASONS') : [], curSeason: scalar(code, 'PLAYER_CURRENT_SEASON', false) };\n  }\n\n  // doc: разобранный ответ; base: его адрес; cur: живой документ\n  function read(doc, base, cur) {\n    const main = doc.querySelector('main#content');\n    if (!main || !main.querySelector(':scope > .kp-page')) fail('незнакомая разметка');\n    if (!main.querySelector('.player-shell') || !main.querySelector('media-player')) fail('нет места плеера');\n    const ctx = {\n      base,\n      paths: new Set([...cur.scripts].filter((s) => s.getAttribute('src')).map((s) => address(s.src, cur.baseURI))),\n      inline: new Set([...cur.scripts].filter((s) => !s.getAttribute('src')).map((s) => s.textContent.trim())),\n    };\n    const scripts = real(doc.querySelectorAll('script'));\n    for (const s of scripts) if (!SCRIPT_OK.some((ok) => ok(s, ctx))) fail('незнакомый ' + label(s, base));\n    const frame = real(doc.querySelectorAll(FRAMES)).find((f) => !(f.matches(TRAILER) && main.contains(f)));\n    if (frame) fail('на странице есть ' + frame.tagName.toLowerCase().replace('kpr-', ''));\n    // значки lucide рисует скрипт, который мы не выполняем: вне прячущегося родного плеера их быть не должно\n    if ([...main.querySelectorAll('[data-lucide]')].some((n) => !n.closest('.player-shell, media-player'))) fail('значки lucide вне плеера');\n    let trailer = null;\n    if (main.querySelector(TRAILER)) {\n      const js = scripts.find((s) => src(s) && own(src(s), base) && VIDEOJS.test(pathOf(src(s), base)));\n      if (!js) fail('трейлер без video.js');\n      const link = [...doc.querySelectorAll('link[rel~=\"stylesheet\"][href]')].find((l) => own(l.getAttribute('href'), base) && VIDEOJS_CSS.test(pathOf(l.getAttribute('href'), base)));\n      trailer = { js: new URL(src(js), base).href, css: link ? new URL(link.getAttribute('href'), base).href : null, lang: (doc.documentElement.lang || 'ru-ru').toLowerCase() };\n    }\n    const dataScript = scripts.find((s) => !src(s) && /PLAYER_PLAYLIST/.test(s.textContent));\n    if (!dataScript) fail('нет данных плеера');\n    const id = /^\\/item\\/view\\/(\\d+)/.exec(new URL(base).pathname)[1];\n    const data = playerData(dataScript.textContent, id);\n\n    // стили, которых у нас нет\n    const links = new Set([...cur.querySelectorAll('link[rel~=\"stylesheet\"][href]')].map((l) => l.href));\n    const styles = new Set([...cur.querySelectorAll('style')].map((s) => s.textContent.trim()));\n    const css = [];\n    for (const l of real(doc.querySelectorAll('link[rel~=\"stylesheet\"][href]'))) {\n      const href = new URL(l.getAttribute('href'), base).href;\n      if (!links.has(href) && !skipCss(href, base)) css.push({ href, media: l.getAttribute('media') });\n    }\n    for (const s of real(doc.querySelectorAll('head style'))) if (!styles.has(s.textContent.trim())) css.push({ text: s.textContent });\n    // окна вне main\n    const modals = real(doc.querySelectorAll('.modal[id], .offcanvas[id]')).filter((m) => !main.contains(m) && !cur.getElementById(m.id) && !m.parentElement.closest('.modal[id], .offcanvas[id]'));\n    return { data, css, modals, trailer, source: dataScript.textContent };\n  }\n\n  return { isFilm: (p) => FILM.test(p), read };\n})();\n\n// Что мягкое: внутренние переходы по ссылкам и GET-формам на известные виды страниц (SOFT, KNOWN, фильмы), с фильма\n// тоже (и с открытого напрямую, пока родной плеер не запускался). Подменяется `main#content` и окна вне него.\n// Незнакомый адрес уходит обычным переходом сразу, без пробного запроса: он мог бы оказаться действием или файлом.\n// Списки из SOFT принимаются по разметке; страницы из KNOWN только если все их скрипты общие для сайта (STOCK и то,\n// что было на списках), а блоков ui.js с таймерами (BUSY) нет. Так же проверяется страница, открытая напрямую,\n// перед уходом с неё. Вход, выход, формы POST, чужие сайты — обычный переход. Любое сомнение — обычный переход.\n//\n// Фильм со списка: клик, fetch, проверка по белому списку (softnav-film.js), подмена `main`, плеер встаёт вызовом\n// `__uniplayer.soft.mount(data)` (Плеер 3.6+, код плеера сайта не выполняется). «Назад» возвращает список на место (`unmount` до\n// запроса), «вперёд» открывает фильм снова. Любое сомнение — обычный переход,\n// причина: `console.info` и атрибут data-kpr-soft на <html>. Выключается GM-ключом softFilm = false (атрибут data-kpr-nofilm).\n// Любая ошибка (сеть, редирект на другую страницу, незнакомая разметка, скрипты внутри `main`) — тоже обычный переход.\n//\n// Скрипт сайта `ui.js` привязывает часть обработчиков к элементам при загрузке (вкладки истории, подсказки поиска в\n// подборках, ScrollSpy наград, заглушки картинок, сегменты, блок фильтров). После подмены его код прогоняется заново\n// с `document`, у которого querySelectorAll/querySelector смотрят только в новый `main`, а addEventListener на document\n// допускается лишь из колбэков forEach (поэлементные привязки): общие, делегированные на document обработчики\n// (удаление из закладок, голоса, «просмотрен» и т.п.) второй раз не вешаются.\n//\n// Для других скриптов: после подмены на document приходит событие `kp-softnav:load` (detail: { url, kind }, kind\n// 'push' для клика/формы, 'pop' для назад/вперёд), перед подменой `kp-softnav:before`. Скрипты-обработчики карточек\n// (durations, range-sliders, colors) подхватывают новые узлы сами через MutationObserver; search-jump слушает событие.\n\n(function () {\n  'use strict';\n\n  // страницы-списки принимаются по разметке; страницы из KNOWN проходят ещё проверку скриптов (см. pageTrouble)\n  const SOFT = [\n    /^\\/(popular|new|hot|movie|3d|serial|anime|concert|documovie|docuserial|tvshow|sport|favorites|award|plugin|telegram|selection)\\/?$/,\n    /^\\/favorites\\/view\\/?$/,\n    /^\\/selection\\/(top|views|categories|subscribe)\\/?$/,\n    /^\\/selection\\/view\\/\\d+(\\/[^\\/]*)?\\/?$/,\n    /^\\/kinoblog(\\/(index|search))?\\/?$/,\n    /^\\/history(\\/search(\\/[^\\/]+)?|\\/index(\\/[^\\/]+){1,2})?\\/?$/,\n    /^\\/watchlist\\/[^\\/]+\\/?$/,\n    /^\\/media\\/new-serial-episodes\\/?$/,\n    /^\\/item\\/search\\/?$/,\n  ];\n  const isSoftPath = (p) => SOFT.some((re) => re.test(p));\n  // остальные виды страниц, известные по ui.js и меню сайта; действий среди этих адресов нет (/wish/delete, /device/remove не подходят).\n  // «Мои подборки» только точным путём: под /selection/ есть и действия\n  const KNOWN = [/^\\/selection\\/my\\/?$/, /^\\/(wish|device(\\/user)?|notification\\/list|subtitle\\/view(\\/\\d+)?)\\/?$/, /^\\/kinoblog\\/view\\/\\d+(\\/[^\\/]*)?\\/?$/];\n  const isPagePath = (p) => isSoftPath(p) || KNOWN.some((re) => re.test(p));\n  // скрипты, общие для всего сайта\n  const STOCK = /\\/(jquery|yii|bootstrap|ui)([.-][^\\/]*)?\\.js$/i;\n  // блоки, которым ui.js заводит таймеры, воркеры или обработчики на document: снять их при уходе нечем\n  const BUSY = '[data-kp-countdown],[data-kp-cryptostatus],[data-kp-reload],[data-kp-slides],[data-kp-speed],[data-kp-twofa-box]';\n\n  const style = document.createElement('style');\n  style.textContent = 'main#content.ksn-busy{opacity:.5;transition:opacity .18s ease .12s}';\n  (document.head || document.documentElement).appendChild(style);\n\n  // проявление новой страницы: только opacity и только на время анимации, после неё на main ничего не остаётся. Начинается не с нуля\n  // (пустой кадр выглядел бы вспышкой фона); из затемнения ksn-busy продолжается с той же прозрачности\n  const FADE_MS = 180, FADE_FROM = .4;\n  let fade = null;\n  const stopFade = () => { if (fade) { fade.cancel(); fade = null; } };\n  function fadeIn(main, cur) {\n    // ждущее затемнение ksn-busy после снятия класса Chrome сам не отменяет: оно доиграло бы поверх новой страницы\n    if (main.getAnimations) for (const a of main.getAnimations()) a.cancel();\n    stopFade();\n    if (!main.animate || document.fullscreenElement || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;\n    if ([...main.querySelectorAll('video')].some((v) => !v.paused)) return;\n    fade = main.animate([{ opacity: cur <= .75 ? cur : FADE_FROM }, { opacity: 1 }], { duration: FADE_MS, easing: 'ease-out' });\n  }\n  // началось видео или полный экран: анимация снимается сразу, лишней композиции над видео не остаётся\n  document.addEventListener('play', stopFade, true);\n  document.addEventListener('fullscreenchange', stopFade);\n\n  const getMain = (d) => d.querySelector('main#content');\n  const DATA = /^(application\\/(ld\\+)?json|text\\/(plain|template|html))$/i;\n  // выполняемые скрипты документа: [адрес, ключ]; вставленные расширениями не в счёт\n  function scripts(d) {\n    const out = [];\n    for (const x of d.querySelectorAll('script')) {\n      if (DATA.test(x.type)) continue;\n      const at = x.getAttribute('src');\n      if (!at) { out.push(['', x.textContent.trim()]); continue; }\n      const u = new URL(at, location.href);\n      if (/^https?:$/.test(u.protocol)) out.push([u.pathname, u.href]);\n    }\n    return out;\n  }\n  const base = new Set();   // скрипты списков и первой страницы: они общие или уже отработали своё\n  const learn = (d) => { for (const [, key] of scripts(d)) base.add(key); };\n  function ownScript(d) {\n    const x = scripts(d).find(([path, key]) => !STOCK.test(path) && !base.has(key));\n    return x ? 'у страницы свои скрипты: ' + (x[0] || 'встроенные') : '';\n  }\n  // почему эту разметку подменять нельзя ('' = можно); list: путь из SOFT, доверяем ему скрипты вне main, как раньше\n  function pageTrouble(d, list) {\n    const m = getMain(d);\n    if (!m || !m.querySelector(':scope > .kp-page') || !d.querySelector('.kp-sidebar')) return 'незнакомая разметка';\n    if ([...m.querySelectorAll('script')].some((x) => !DATA.test(x.type))) return 'скрипты внутри main';\n    if (d.querySelector(BUSY)) return 'на странице таймеры или обработчики ui.js, их не снять';\n    if (d.querySelector('meta[http-equiv=\"refresh\" i]')) return 'страница перезагружает себя';\n    return list ? '' : ownScript(d);\n  }\n  // родной плеер сайта уже играл: его код что-то запомнил и может жить дальше, остановить его наверняка нечем\n  function nativeStarted() {\n    const mp = document.querySelector('media-player');\n    if (!mp) return false;\n    if (mp.paused === false || mp.currentTime > 0) return true;\n    return [...mp.querySelectorAll('video')].some((v) => !v.paused || v.currentTime > 0);\n  }\n  const casting = () => { try { return !!window.cast.framework.CastContext.getInstance().getCurrentSession(); } catch (e) { return false; } };\n  // можно ли подменить то, что открыто сейчас\n  let dirty = false;            // открыта напрямую страница со своими скриптами: их таймеры не снять\n  let shown = '';               // путь и запрос показанной страницы\n  const here = () => location.pathname + location.search;\n  function canLeave() {\n    if (dirty) return false;\n    const m = getMain(document);\n    if (!m || !m.querySelector(':scope > .kp-page') || !document.querySelector('.kp-sidebar') || document.querySelector(BUSY)) return false;\n    if (onFilm) return true;\n    if (nativeStarted() || casting()) return false;\n    const u = window.__uniplayer;\n    return !(m.querySelector('media-player') && u && u.claimed && !player());   // наш плеер стоит, а снять его нечем\n  }\n\n  // код ui.js сайта: берём из тега script (кэш браузера), компилируем один раз\n  let uiFn = null, uiLoad = null;\n  function loadUi() {\n    if (uiLoad) return uiLoad;\n    const sc = [...document.scripts].find((x) => /\\/ui\\.js(\\?|$)/.test(x.src));\n    uiLoad = (sc ? fetch(sc.src, { credentials: 'same-origin' }).then((r) => (r.ok ? r.text() : null)) : Promise.resolve(null))\n      .then((code) => { try { uiFn = code ? new Function('document', 'window', code) : null; } catch (e) { uiFn = null; } return uiFn; })\n      .catch(() => null);\n    return uiLoad;\n  }\n  // прогон ui.js для нового main (см. шапку)\n  let winBound = [];\n  function reinitUi(main) {\n    const real = document;\n    for (const [type, fn, o] of winBound) window.removeEventListener(type, fn, o);\n    winBound = [];\n    const wp = new Proxy(window, {\n      get(t, k) {\n        if (k === 'addEventListener') return (type, fn, o) => { winBound.push([type, fn, o]); t.addEventListener(type, fn, o); };\n        // подсказки ui.js делегированы на <html> первым прогоном; повторный добавлял бы Tooltip и MutationObserver на body при каждом переходе\n        if (k === 'matchMedia') return undefined;\n        const v = Reflect.get(t, k, t);\n        return typeof v === 'function' && !/^[A-Z]/.test(String(k)) ? v.bind(t) : v;\n      },\n      set(t, k, v) { t[k] = v; return true; },\n    });\n    let depth = 0;\n    const wrap = (nl) => {\n      const arr = [...nl];\n      arr.forEach = (cb, th) => Array.prototype.forEach.call([...nl], function () { depth++; try { return cb.apply(th, arguments); } finally { depth--; } });\n      return arr;\n    };\n    const dp = new Proxy(real, {\n      get(t, k) {\n        if (k === 'querySelectorAll') return (sel) => wrap(main.querySelectorAll(sel));\n        if (k === 'querySelector') return (sel) => main.querySelector(sel) || t.querySelector(sel);\n        if (k === 'addEventListener') return (type, fn, o) => { if (depth > 0) t.addEventListener(type, fn, o); };\n        const v = Reflect.get(t, k, t);\n        return typeof v === 'function' ? v.bind(t) : v;\n      },\n      set(t, k, v) { t[k] = v; return true; },\n    });\n    uiFn(dp, wp);\n  }\n\n  // ---------- мягкий фильм ----------\n  const html = document.documentElement;\n  const FILM_LIMIT = 30;        // предохранитель: после стольких фильмов в одном документе следующий открываем обычным переходом\n  const MOUNT_WAIT = 5000, CSS_WAIT = 1500;\n  let onFilm = false;           // сейчас мягко открыт фильм\n  let films = 0;\n  let cssAdded = [];\n  const why = (text) => { html.setAttribute('data-kpr-soft', text); console.info('[kp-softnav] обычный переход:', text); };\n  const player = () => { const u = window.__uniplayer, s = u && u.soft; return s && s.v === 1 ? s : null; };\n  // можно ли открыть этот фильм без перезагрузки прямо сейчас\n  function canFilm(path, quiet) {\n    if (quiet) { const s = player(); return !html.hasAttribute('data-kpr-nofilm') && films < FILM_LIMIT && !!s && s.ready(path); }\n    if (html.hasAttribute('data-kpr-nofilm')) return false;\n    if (films >= FILM_LIMIT) { why('предохранитель: ' + films + ' фильмов в документе'); return false; }\n    const s = player();\n    if (!s) { why('нет плеера, готового к мягкому переходу'); return false; }\n    if (!s.ready(path)) { why('плеер не готов открыть этот фильм'); return false; }\n    return true;\n  }\n  // Трейлер: video.js подключается только при первом открытии его вкладки, до этого ничего не качается.\n  let trailer = null;        // игрок video.js открытого фильма\n  let videoJs = null;        // промис загрузки video.js (один раз на документ)\n  function armTrailer(main, t) {\n    const v = main.querySelector('video#kpTrailerVideo');\n    if (!v || !t) return;\n    const film = films;\n    let setup = {};\n    try { setup = JSON.parse(v.getAttribute('data-setup') || '{}'); } catch (e) { /* пустые настройки *∕ }\n    v.removeAttribute('data-setup');   // иначе video.js поднял бы его сам\n    if (!setup.language) setup.language = t.lang;\n    const open = async () => {\n      for (const b of tabs) b.removeEventListener('click', open);\n      try {\n        if (!window.videojs && !videoJs) videoJs = new Promise((done, no) => {\n          const s = document.createElement('script');\n          s.src = t.js;\n          s.onload = done;\n          s.onerror = () => { videoJs = null; s.remove(); no(new Error('video.js не загрузился')); };\n          document.head.appendChild(s);\n        });\n        if (t.css) addCss([{ href: t.css }]).catch(() => {});\n        if (!window.videojs) await videoJs;\n        if (!onFilm || film !== films || !v.isConnected) return;\n        trailer = window.videojs(v, setup);\n      } catch (e) { console.warn('[kp-softnav] трейлер:', e && e.message); }\n    };\n    const tabs = [...main.querySelectorAll('[data-bs-target=\"#kpTrailer\"], [href=\"#kpTrailer\"]')];\n    for (const b of tabs) b.addEventListener('click', open);\n  }\n  // настоящий video создаём уже в живом документе, до вставки: источник не должен качаться, пока вкладку не открыли (у сайта так же)\n  function reviveVideo(root) {\n    for (const old of root.querySelectorAll ? root.querySelectorAll('kpr-video') : []) {\n      const v = document.createElement('video');\n      for (const a of old.attributes) if (a.name !== 'autoplay') v.setAttribute(a.name, a.value);\n      v.setAttribute('preload', 'none');\n      v.append(...old.childNodes);\n      old.replaceWith(v);\n    }\n    return root;\n  }\n  // фильм, открытый без подмены (прямая ссылка, F5): на странице родной плеер сайта, он ещё не запускался\n  const directFilm = () => !onFilm && !!document.querySelector('main#content media-player');\n  function stopNative() {\n    const mp = document.querySelector('main#content media-player');\n    if (!mp) return;\n    try { if (mp.pause) mp.pause(); } catch (e) { /* не играл *∕ }\n    try { if (mp.destroy) mp.destroy(); } catch (e) { console.warn('[kp-softnav] родной плеер:', e && e.message); }\n    (mp.closest('.player-shell') || mp).remove();\n    try {   // трейлер: video.js поднял его сам по data-setup\n      const all = window.videojs && window.videojs.getPlayers && window.videojs.getPlayers();\n      for (const k of Object.keys(all || {})) if (all[k]) all[k].dispose();\n    } catch (e) { console.warn('[kp-softnav] трейлер:', e && e.message); }\n    for (const v of document.querySelectorAll('main#content video')) v.pause();\n    // данные первого фильма вне main: их читают другие модули, после ухода они ничьи\n    for (const x of document.querySelectorAll('script:not([src])')) if (x.textContent.includes('window.PLAYER_PLAYLIST')) x.remove();\n  }\n  function leaveFilm() {\n    const direct = directFilm();\n    onFilm = false;\n    if (trailer) { try { trailer.dispose(); } catch (e) { console.warn('[kp-softnav] трейлер:', e && e.message); } trailer = null; }\n    try { const s = player(); if (s) s.unmount(); } catch (e) { console.error('[kp-softnav]', e); }\n    if (direct) stopNative();\n    dropExtra();\n    dropCss(cssAdded);\n  }\n  // окна и данные прошлой страницы вне main\n  function dropExtra() {\n    const x = document.getElementById('kpr-film-extra');\n    if (x) x.remove();\n    const old = document.querySelectorAll('body > .modal[id^=\"kp\"]');\n    if (!old.length) return;\n    for (const m of old) m.remove();\n    for (const b of document.querySelectorAll('body > .modal-backdrop')) b.remove();\n    document.body.classList.remove('modal-open');\n    document.body.style.removeProperty('overflow');\n    document.body.style.removeProperty('padding-right');\n  }\n  function dropCss(nodes) {\n    for (const n of nodes) n.remove();\n    cssAdded = cssAdded.filter((n) => !nodes.includes(n));\n  }\n  // стили обычной страницы, которых нет в документе (свои добавленные не в счёт: они уходят вместе с прошлой страницей)\n  function pageCss(d) {\n    const have = new Set();\n    for (const n of document.querySelectorAll('link[rel=\"stylesheet\"], head style')) if (!cssAdded.includes(n)) have.add(n.href || n.textContent);\n    const out = [];\n    for (const n of d.querySelectorAll('link[rel=\"stylesheet\"], head style')) {\n      const at = n.getAttribute('href');\n      const key = at ? new URL(at, location.href).href : n.textContent;\n      if (!have.has(key)) out.push(at ? { href: key, media: n.media } : { text: key });\n    }\n    return out;\n  }\n  // стили страницы фильма, которых нет у списка; false в промисе = не загрузились\n  function addCss(css) {\n    return Promise.all(css.map((c) => new Promise((done) => {\n      const n = document.createElement(c.href ? 'link' : 'style');\n      cssAdded.push(n);\n      if (!c.href) { n.textContent = c.text; document.head.appendChild(n); return done(); }\n      const t = setTimeout(() => done(new Error('стиль страницы фильма не загрузился')), CSS_WAIT);\n      n.rel = 'stylesheet'; if (c.media) n.media = c.media;\n      n.onload = () => { clearTimeout(t); done(); };\n      n.onerror = () => { clearTimeout(t); done(new Error('стиль страницы фильма не загрузился')); };\n      n.href = c.href;\n      document.head.appendChild(n);\n    }))).then((r) => { const bad = r.find(Boolean); if (bad) throw bad; });\n  }\n  // то, что у фильма лежит вне main: текст скрипта с данными (его читают другие модули, он не выполняется) и окна\n  function addExtra(film) {\n    const box = document.createElement('div');\n    box.id = 'kpr-film-extra';\n    const s = document.createElement('script');\n    s.type = 'text/plain';\n    s.textContent = film.source;\n    box.appendChild(s);\n    for (const m of film.modals) box.appendChild(document.importNode(m, true));\n    document.body.appendChild(box);\n  }\n  function copyCsrf(doc) {\n    for (const n of ['csrf-param', 'csrf-token']) {\n      const from = doc.querySelector('meta[name=\"' + n + '\"]'), to = document.querySelector('meta[name=\"' + n + '\"]');\n      if (from && to) to.setAttribute('content', from.getAttribute('content'));\n    }\n  }\n\n  // ---------- страница фильма заранее ----------\n  // Курсор задержался на карточке (или нажата кнопка): один тихий запрос страницы, клик заберёт готовую. Одна страница, не дольше\n  // PRE_TTL и на один переход: в ней место просмотра. Во время игры, в скрытой вкладке и при экономии трафика запросов нет.\n  const PRE_WAIT = 250, PRE_TTL = 20000, PRE_MAX = 10, PRE_LEAVE = 150;\n  let pre = null;            // { href, at, done, ctl, promise }\n  let preTimer = 0, leaveTimer = 0, overHref = '';\n  const preTimes = [];       // запросы по наведению за последнюю минуту\n  let styled = false;        // стили фильма уже взяты заранее: они общие, страницу второй раз не разбираем\n  let prepared = false;      // библиотеки плеера разобраны\n  const tell = (id, text) => {\n    if (html.getAttribute('data-kpr-pre') === id) html.removeAttribute('data-kpr-pre');\n    document.dispatchEvent(new CustomEvent('kpr:film-html', { detail: id + '\\n' + text }));   // строка проходит между мирами: durations.js\n  };\n  function dropPre() {\n    const p = pre;\n    pre = null;\n    if (p && !p.done) { p.ctl.abort(); p.told = true; tell(p.id, ''); }\n  }\n  function takePre(href) {\n    const p = pre;\n    if (!p || p.href !== href || Date.now() - p.at >= PRE_TTL) { dropPre(); return null; }\n    pre = null;\n    return p.promise;\n  }\n  function preAllowed() {\n    if (document.visibilityState !== 'visible' || (navigator.connection && navigator.connection.saveData)) return false;\n    return ![...document.querySelectorAll('video')].some((v) => !v.paused && !v.ended);\n  }\n  // один раз на документ: разобрать Artplayer и hls.js, пока браузер свободен\n  function preparePlayer() {\n    if (prepared) return;\n    prepared = true;\n    const run = () => { const s = player(); if (s && s.prepare) s.prepare(); };\n    if (window.requestIdleCallback) window.requestIdleCallback(run, { timeout: 1000 }); else setTimeout(run, 50);\n  }\n  function preStyles(text, url) {\n    if (styled) return;\n    try {\n      const doc = new DOMParser().parseFromString(text.replace(/<(\\/?)video(?=[\\s/>])/gi, '<$1kpr-video'), 'text/html');\n      for (const c of kpFilm.read(doc, url, document).css) {\n        if (!c.href) continue;\n        const n = document.createElement('link');\n        n.rel = 'preload'; n.as = 'style'; n.href = c.href;\n        if (c.media) n.media = c.media;\n        document.head.appendChild(n);\n      }\n      styled = true;\n    } catch (e) { /* незнакомая страница: клик разберётся сам *∕ }\n  }\n  function preload(href, pressed) {\n    const now = Date.now();\n    if (pre && pre.href === href && now - pre.at < PRE_TTL) return;\n    dropPre();\n    const path = new URL(href).pathname;\n    const m = path.match(/^\\/item\\/view\\/(\\d+)/);\n    if (!m || !preAllowed() || !canFilm(path, true)) return;\n    while (preTimes.length && now - preTimes[0] >= 60000) preTimes.shift();\n    if (!pressed) { if (preTimes.length >= PRE_MAX) return; preTimes.push(now); }\n    preparePlayer();\n    const p = { href, id: m[1], at: now, done: false, ctl: new AbortController() };\n    pre = p;\n    html.setAttribute('data-kpr-pre', p.id);\n    p.promise = fetch(href, { credentials: 'same-origin', priority: 'low', signal: p.ctl.signal }).then(async (r) => {\n      const text = await r.text();\n      p.done = true;\n      if (!r.ok) { if (pre === p) pre = null; tell(p.id, ''); return null; }\n      tell(p.id, text);\n      if (pre === p) setTimeout(() => preStyles(text, r.url), 0);\n      return { url: r.url, ok: true, status: r.status, text: async () => text };\n    }).catch(() => {   // молча: по клику будет обычный запрос\n      if (pre === p) pre = null;\n      if (!p.told) tell(p.id, '');   // и тогда, когда запрос уже забрал клик: durations.js не должен ждать зря\n      return null;\n    });\n  }\n  // row: для наведения вся строка списка (.kp-item-row) считается карточкой, как в durations.js; нажатие только по ссылке\n  const filmHref = (e, row) => {\n    let a = e.target && e.target.closest ? e.target.closest('a[href]') : null;\n    if (!a && row && e.target && e.target.closest) {\n      const r = e.target.closest('.kp-item-row');\n      a = r && [...r.querySelectorAll('a[href]')].find((x) => kpFilm.isFilm(x.pathname));\n    }\n    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || a.hasAttribute('data-method') || a.hasAttribute('data-bs-toggle')) return '';\n    let u; try { u = new URL(a.href, location.href); } catch (er) { return ''; }\n    return u.origin === location.origin && !u.hash && kpFilm.isFilm(u.pathname) && canLeave() ? u.href : '';\n  };\n  const plainMouse = (e) => e.pointerType === 'mouse' && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;\n  function over(href) {\n    if (href === overHref) return;\n    overHref = href;\n    clearTimeout(preTimer);\n    clearTimeout(leaveTimer);\n    if (pre && pre.href === href) return;\n    // между постером и названием одной карточки курсор проходит по пустому месту: начатый запрос отменяем не сразу\n    if (pre && !pre.done) leaveTimer = setTimeout(dropPre, href ? 0 : PRE_LEAVE);\n    if (href) preTimer = setTimeout(() => preload(href, false), PRE_WAIT);\n  }\n  document.addEventListener('pointerover', (e) => { if (plainMouse(e)) over(filmHref(e, true)); }, { capture: true, passive: true });\n  document.addEventListener('pointerout', (e) => { if (!e.relatedTarget) over(''); }, { capture: true, passive: true });\n  document.addEventListener('pointerdown', (e) => {\n    // ⌘-щелчок или средняя кнопка: фильм открывается в новой вкладке, ждущий запрос не нужен\n    if (e.button !== 0 || !plainMouse(e)) { clearTimeout(preTimer); return; }\n    const href = filmHref(e);\n    if (!href) return;\n    clearTimeout(preTimer);\n    clearTimeout(leaveTimer);\n    preload(href, true);\n  }, { capture: true, passive: true });\n\n  let seq = 0, ctl = null;\n  // прокрутка записей истории: ключ записи хранится в history.state.k, позиции в памяти страницы\n  let nextK = 1, curK = 0, busy = false;\n  const ys = {};\n  window.addEventListener('scroll', () => { if (!busy && curK) ys[curK] = window.scrollY; }, { passive: true });\n  const mark = () => { const k = nextK++; curK = k; return { ksn: 1, k }; };\n\n  // пункт сайдбара и нижней панели: «активный» берём из ответа сервера\n  function syncActive(doc) {\n    for (const sel of ['.kp-sidebar a.kp-nav-link[href]', 'nav.kp-tabbar a.kp-tab[href]']) {\n      const fresh = new Map();\n      for (const a of doc.querySelectorAll(sel)) fresh.set(a.getAttribute('href'), a);\n      for (const a of document.querySelectorAll(sel)) {\n        const f = fresh.get(a.getAttribute('href'));\n        if (!f) continue;\n        a.classList.toggle('active', f.classList.contains('active'));\n        if (f.hasAttribute('aria-current')) a.setAttribute('aria-current', f.getAttribute('aria-current')); else a.removeAttribute('aria-current');\n      }\n    }\n  }\n\n  function closeMobileMenu() {\n    const oc = document.getElementById('kpSidebar');\n    if (oc && oc.classList.contains('show') && window.bootstrap && window.bootstrap.Offcanvas) {\n      const inst = window.bootstrap.Offcanvas.getInstance(oc);\n      if (inst) inst.hide();\n    }\n  }\n\n  // kind: 'push' (клик, форма) | 'pop' (назад/вперёд); y — позиция прокрутки для 'pop'\n  async function go(href, kind, y) {\n    const my = ++seq;\n    busy = true;\n    if (ctl) ctl.abort();\n    ctl = new AbortController();\n    clearTimeout(preTimer);\n    clearTimeout(leaveTimer);\n    const early = takePre(href);   // взятая раз, второй раз не используется\n    overHref = '';\n    if (onFilm || directFilm()) leaveFilm();   // до запроса: звук замолкает в момент нажатия\n    html.removeAttribute('data-kpr-soft');\n    const main = getMain(document);\n    if (main) main.classList.add('ksn-busy');\n    const wantFilm = kpFilm.isFilm(new URL(href, location.href).pathname);\n    let doc = null, final = null, film = null, moved = false;\n    const oldCss = cssAdded.slice();   // стили прошлой страницы держим до самой подмены\n    // обычный переход; после смены адреса и при «назад»/«вперёд» — без новой записи в истории\n    const hard = (to, text) => {\n      busy = false;\n      why(text);\n      if (moved || kind === 'pop') location.replace(to); else location.href = to;\n    };\n    try {\n      if (wantFilm && !canFilm(new URL(href, location.href).pathname)) throw new Error(html.getAttribute('data-kpr-soft') || 'фильм без плеера');\n      const r = (early && await early) || await fetch(href, { credentials: 'same-origin', signal: ctl.signal });\n      if (my !== seq) return;\n      final = new URL(r.url);\n      if (!r.ok) throw new Error('ответ ' + r.status);\n      const list = isSoftPath(final.pathname);\n      if (final.origin !== location.origin || (wantFilm ? !kpFilm.isFilm(final.pathname) : !isPagePath(final.pathname))) throw new Error('перенаправление');\n      const type = r.headers && r.headers.get('content-type');\n      if ((type && !/html/i.test(type)) || (r.headers && /attachment/i.test(r.headers.get('content-disposition') || ''))) { ctl.abort(); throw new Error('это файл, а не страница'); }\n      const text = await r.text();\n      // с настоящим <video><source> разобранный документ остаётся в памяти навсегда (проверено замером), поэтому тег прячем до разбора\n      doc = new DOMParser().parseFromString(wantFilm ? text.replace(/<(\\/?)video(?=[\\s/>])/gi, '<$1kpr-video') : text, 'text/html');\n      if (wantFilm) film = kpFilm.read(doc, final.href, document);\n      else { const bad = pageTrouble(doc, list); if (bad) throw new Error(bad); if (list) learn(doc); }\n      if (!(await loadUi())) throw new Error('не загрузился ui.js');\n      if (my === seq) await addCss(film ? film.css : pageCss(doc));\n    } catch (e) {\n      if (my !== seq) return;   // за это время нажали другое\n      if (film) leaveFilm();\n      return hard(href, e && e.message === 'Failed to fetch' ? 'нет сети' : String(e && e.message));\n    }\n    if (my !== seq) return;\n    if (!main) return hard(href, 'нет main');\n    try {\n      const page = film ? 'film' : 'list';\n      document.dispatchEvent(new CustomEvent('kp-softnav:before', { detail: { url: final.href, kind, page } }));\n      // иначе при «назад» браузер сам прокручивает ещё старую страницу; перед перезагрузкой режим возвращается\n      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';\n      if (kind === 'push') {\n        if (final.href === location.href) history.replaceState(mark(), '', final.href);\n        else history.pushState(mark(), '', final.href);\n        moved = true;\n      }\n      shown = here();\n      // всплывашки быстрого выбора (range-sliders) привязаны к старым спискам: убираем, новые создадутся сами\n      for (const q of document.querySelectorAll('.qp')) q.remove();\n      const nm = getMain(doc);\n      for (const x of nm.querySelectorAll('script')) x.remove();\n      const dim = +window.getComputedStyle(main).opacity;\n      dropCss(oldCss);\n      dropExtra();\n      const modals = film ? [] : [...doc.querySelectorAll('body > .modal')];\n      main.className = nm.className.replace(/\\bksn-busy\\b/g, '');\n      main.replaceChildren(...[...nm.childNodes].map((n) => reviveVideo(document.importNode(n, true))));\n      main.classList.remove('ksn-busy');\n      fadeIn(main, dim);\n      copyCsrf(doc);\n      if (film) addExtra(film); else if (modals.length) addExtra({ source: '', modals });\n      syncActive(doc);\n      reinitUi(main);\n      closeMobileMenu();\n      if (doc.title) document.title = doc.title;\n      const top = kind === 'pop' ? (y || 0) : 0;   // «назад» встаёт на своё место до первого кадра\n      window.scrollTo({ top, behavior: 'instant' });\n      if (film) {\n        // клик во время плавной прокрутки: её остаток доезжает уже по новой странице\n        requestAnimationFrame(() => { if (onFilm) window.scrollTo({ top, behavior: 'instant' }); });\n        onFilm = true; films++;   // до mount: «назад» во время сборки должно снять плеер\n        armTrailer(main, film.trailer);\n        let timer = 0;\n        await Promise.race([\n          player().mount(film.data),\n          // предел только на сборку: если плеер уже на странице, а долго грузится поток (загрузка «сразу», медленная сеть), не перезагружаем\n          new Promise((done, no) => { timer = setTimeout(() => { if (!main.querySelector('.up-root')) no(new Error('плеер не ответил')); }, MOUNT_WAIT); }),\n        ]).finally(() => clearTimeout(timer));\n        if (my !== seq) return;\n      }\n      window.scrollTo({ top, behavior: 'instant' });   // плеер изменил высоту страницы\n      busy = false;\n      document.dispatchEvent(new CustomEvent('kp-softnav:load', { detail: { url: final.href, kind, page } }));\n    } catch (e) {\n      if (my !== seq) return;\n      console.error('[kp-softnav]', e);\n      if (onFilm) leaveFilm();\n      moved = true;\n      hard(location.href, String(e && e.message));\n    }\n  }\n\n  function init() {\n    if (!history.pushState) return;\n    shown = here();\n    // до первого перехода: что на открытой странице. Списки и фильм принимаются как есть, у остальных ищем свои скрипты\n    if (isSoftPath(location.pathname) || kpFilm.isFilm(location.pathname)) learn(document);\n    else dirty = !!ownScript(document);\n    // помечаем текущую запись: назад/вперёд между страницами этого документа идут без перезагрузки\n    if (canLeave()) {\n      loadUi();\n      try {\n        if (!history.state || !history.state.ksn) history.replaceState(Object.assign({}, history.state, mark()), '');\n        else { curK = history.state.k || 0; if (curK >= nextK) nextK = curK + 1; }\n      } catch (e) { /* ignore *∕ }\n    }\n  }\n  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init); else init();\n\n  // адрес, который можно открыть подменой ('' = обычный переход)\n  function softTarget(href) {\n    let u; try { u = new URL(href, location.href); } catch (er) { return ''; }\n    if (u.origin !== location.origin || u.hash || !/^https?:$/.test(u.protocol)) return '';\n    const filmLink = kpFilm.isFilm(u.pathname);\n    if (!filmLink && !isPagePath(u.pathname)) return '';\n    if (!canLeave() || (filmLink && !canFilm(u.pathname))) return '';\n    return u.href;\n  }\n  // на window и на всплытии: обработчики сайта (ui.js, yii.js, Bootstrap) отрабатывают раньше, их ссылки не трогаем\n  const onClick = (e) => {\n    if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;\n    const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;\n    if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || a.hasAttribute('data-method') || a.hasAttribute('data-confirm') || a.hasAttribute('data-bs-toggle')) return;\n    const raw = a.getAttribute('href');\n    if (raw.startsWith('#') || raw.endsWith('#')) return;\n    const to = softTarget(a.href);\n    if (!to) return;\n    e.preventDefault();\n    go(to, 'push');\n  };\n  window.addEventListener('click', onClick);\n  // плашки на плеере (жанр, год): плеер не выпускает их щелчки наружу, поэтому они берутся на перехвате\n  document.addEventListener('click', (e) => { if (e.target && e.target.closest && e.target.closest('.up-root')) onClick(e); }, true);\n  // Enter по выбранной подсказке поиска: ui.js уходит сам через location.href, перехватываем раньше него\n  document.addEventListener('keydown', (e) => {\n    if (e.key !== 'Enter' || e.metaKey || e.ctrlKey || !e.target.closest) return;\n    const f = e.target.closest('form[data-kp-typeahead]');\n    const a = f && f.querySelector('[role=\"option\"].active a[href]');\n    if (!a || a.closest('[hidden]')) return;\n    const to = softTarget(a.href);\n    if (!to) return;\n    e.preventDefault();\n    e.stopPropagation();\n    go(to, 'push');\n  }, true);\n\n  // формы с GET (фильтры, поиск, история, киноблог): ui.js слушает submit позже нас и собирает диапазоны «от;до»\n  // у фильтров, поэтому адрес читаем после него\n  document.addEventListener('submit', (e) => {\n    const f = e.target;\n    if (e.defaultPrevented || !(f instanceof HTMLFormElement) || (f.method || 'get').toLowerCase() !== 'get' || (f.target && f.target !== '_self')) return;\n    const sub = e.submitter;\n    if (sub && (sub.name || sub.hasAttribute('formaction') || sub.hasAttribute('formmethod') || sub.hasAttribute('formtarget'))) return;   // «Мне повезёт» и т.п.\n    if (!canLeave()) return;\n    let act; try { act = new URL(f.getAttribute('action') || location.pathname, location.href); } catch (er) { return; }\n    if (act.origin !== location.origin || !isPagePath(act.pathname)) return;\n    e.preventDefault();\n    setTimeout(() => {\n      const u = new URL(act.href);\n      u.search = new URLSearchParams(new FormData(f)).toString();\n      go(u.href, 'push');\n    }, 0);\n  }, true);\n\n  window.addEventListener('pagehide', () => { if ('scrollRestoration' in history) history.scrollRestoration = 'auto'; });\n  window.addEventListener('popstate', (e) => {\n    // тот же фильм под другим адресом: Плеер после play сам дописывает к нему /sNeM\n    const film = (p) => (kpFilm.isFilm(p) ? (p.match(/\\/item\\/view\\/(\\d+)/) || [])[1] : '');\n    const id = film(location.pathname);\n    const samePage = here() === shown || (!!id && id === film(shown.split('?')[0]));\n    if (!e.state || !e.state.ksn) {\n      // запись без нашей отметки (якорь): браузер не меняет страницу сам, а на экране может быть уже другая\n      if (shown && !samePage) location.reload();\n      return;\n    }\n    // та же запись той же страницы (вышли из «Настроек оформления» поверх неё или вернулись в них): подменять нечего\n    if (!busy && e.state.k === curK && samePage) return;\n    if (!canLeave()) { location.reload(); return; }\n    busy = true; curK = e.state.k || 0;\n    go(location.href, 'pop', ys[curK]);\n  });\n})();"],
    ['Прыжок из поиска', R.val('jump'), "(function () {\n  'use strict';\n\n  const WAIT = 3000;   // мс — сколько ждём результатов, если они дорисовываются позже\n  const SETTLE = 300;  // мс тишины в DOM, после которой пересчитываем\n\n  const ID_RE = /\\/item\\/view\\/(\\d+)/;\n  const CARD_SEL = '.kp-item-row, a.kp-poster';\n  const MAIN_SEL = 'main#content, .kp-main';\n\n  // год и оригинальное название из Кинопоиска (kinopoisk-watch-buttons кладёт их в хеш: #kpy=2012&kpo=El+cuerpo)\n  let hint = { year: 0, orig: '' };\n  const readHint = () => {\n    const h = new URLSearchParams(location.hash.replace(/^#/, ''));\n    const y = (h.get('kpy') || '').trim();\n    return { year: /^\\d{4}$/.test(y) ? +y : 0, orig: (h.get('kpo') || '').trim() };\n  };\n\n  // уникальные фильмы в основной части страницы: id → { href, el (карточка) }\n  function collect() {\n    const found = new Map();\n    const add = (a, card) => {\n      if (!a || a.closest('.kp-typeahead, nav, aside, header')) return;\n      const href = a.getAttribute('href') || '';\n      const m = href.match(ID_RE);\n      if (m && !found.has(m[1])) found.set(m[1], { href, el: card || a.closest('.kp-item-row, a.kp-poster, li, article') });\n    };\n\n    document.querySelectorAll(MAIN_SEL).forEach(main => {\n      const cards = main.querySelectorAll(CARD_SEL);\n      if (cards.length) {\n        // карточки: постер-ссылка (Durations прячет её в .tr-row-poster — поэтому без «>»)\n        cards.forEach(c => add(c.matches('a') ? c : (c.querySelector('.kp-item-row-poster[href]') || c.querySelector('a[href*=\"/item/view/\"]')), c));\n      } else {\n        // карточек нет — на всякий случай любые ссылки на фильмы\n        main.querySelectorAll('a[href*=\"/item/view/\"]').forEach(a => add(a));\n      }\n    });\n    return found;\n  }\n\n  // ---------- год и названия в карточке ----------\n  // «2012», «2012 г.», «2008–2013», «2011 – …»: токен-год целиком (берём первый год = старт сериала).\n  // «Blade Runner 2049» годом не считается — только отдельный токен или «(…2012…)».\n  const YEAR_TOKEN = /^(\\d{4})(?:\\s*(?:г\\.?|год))?(?:\\s*[–—-]\\s*(?:\\d{4}|\\.{2,3}|…|н\\.\\s?в\\.?)?)?$/i;\n  const okYear = (y) => (y >= 1880 && y <= new Date().getFullYear() + 5 ? y : 0);\n\n  function yearFromText(txt) {\n    for (const part of txt.split(/[·•|,;/\\n\\r\\t]+/)) {\n      const m = part.trim().match(YEAR_TOKEN);\n      if (m && okYear(+m[1])) return +m[1];\n    }\n    // «El cuerpo (2012)», «(сериал, 2008–2013)»\n    const p = txt.match(/\\([^()]*?(?<!\\d)((?:19|20)\\d\\d)(?!\\d)[^()]*\\)/);\n    return p && okYear(+p[1]) ? +p[1] : 0;\n  }\n\n  // null — год в карточке найти не удалось\n  function cardYear(el) {\n    if (!el) return null;\n    const rootText = (n) => n.textContent.replace(/\\s+/g, ' ').trim();\n    const SKIP = '.kp-item-row-plot, .kp-item-row-title, [class*=\"plot\"], [class*=\"title\"], [class*=\"rating\"], [class*=\"genre\"]';\n    const sel = [\n      '[itemprop=\"datePublished\"], time, [class*=\"year\" i]',\n      '.kp-item-row-sub, .kp-item-row-meta',\n    ];\n    for (const q of sel) {\n      for (const n of el.querySelectorAll(q)) {\n        const y = yearFromText(rootText(n));\n        if (y) return y;\n      }\n    }\n    // листья карточки с текстом, равным году (вне названия, сюжета и рейтинга)\n    for (const n of el.querySelectorAll('*')) {\n      if (n.children.length || n.closest(SKIP)) continue;\n      const y = yearFromText(rootText(n));\n      if (y) return y;\n    }\n    // «Название (2012)» в заголовке\n    const t = el.querySelector('.kp-item-row-title, [class*=\"title\"]') || (el.matches('a') ? el : null);\n    const m = t && rootText(t).match(/\\(([^()]*)\\)\\s*$/);\n    const y = m && m[1].match(/(?:^|[^\\d])((?:19|20)\\d\\d)(?!\\d)/);\n    return y && okYear(+y[1]) ? +y[1] : null;\n  }\n\n  const norm = (s) => s.toLowerCase().replace(/ё/g, 'е').replace(/[^\\p{L}\\p{N}]+/gu, '');\n\n  // названия карточки: заголовок, подзаголовок и их части по « / »\n  function cardNames(el) {\n    if (!el) return [];\n    const out = new Set();\n    el.querySelectorAll('.kp-item-row-title, .kp-item-row-sub, [class*=\"title\"]').forEach(n => {\n      const t = n.textContent.replace(/\\s+/g, ' ').trim();\n      if (!t) return;\n      out.add(norm(t));\n      t.split(/\\s\\/\\s|\\/|\\|/).forEach(p => out.add(norm(p.replace(/\\(\\s*(?:19|20)\\d\\d[^)]*\\)/g, ''))));\n    });\n    out.delete('');\n    return [...out];\n  }\n\n  // решение по результатам: href для прыжка или null\n  function pick(found) {\n    if (found.size === 1) return [...found.values()][0].href;\n    if (found.size < 2 || !hint.year) return null;\n\n    // год у всех карточек должен быть определён: иначе неизвестная может оказаться нужной\n    const rows = [...found.values()].map(f => ({ f, year: cardYear(f.el) }));\n    if (rows.some(r => r.year === null)) return null;\n\n    let hit = rows.filter(r => r.year === hint.year); // ±1 год — не совпадение\n    if (hit.length > 1 && hint.orig) {\n      const o = norm(hint.orig);\n      if (o) hit = hit.filter(r => cardNames(r.f.el).includes(o));\n    }\n    return hit.length === 1 ? hit[0].f.href : null;\n  }\n\n  let done = false;\n\n  // true — решение принято (прыгнули или результатов больше одного)\n  function check() {\n    if (done) return true;\n    const found = collect();\n    if (found.size === 0) return false; // пока пусто — ждём\n    done = true;\n    const href = pick(found);\n    if (href) location.replace(new URL(href, location.href));\n    return true;\n  }\n\n  let stopWatch = null;   // остановка наблюдения прошлого запуска (мягкий переход успел сменить страницу)\n\n  // soft — запуск после мягкого перехода по поиску (назад/вперёд при этом не прыгаем: событие с kind 'pop')\n  function start(soft) {\n    // только /item/search с непустым query\n    if (location.pathname.replace(/\\/+$/, '') !== '/item/search') return;\n    if (!(new URLSearchParams(location.search).get('query') || '').trim()) return;\n    // вернулись «Назад»/«Вперёд» — не прыгаем, иначе петля\n    if (!soft && performance.getEntriesByType('navigation')[0]?.type === 'back_forward') return;\n    if (stopWatch) stopWatch();\n    hint = readHint();\n    done = false;\n    if (check()) return;\n\n    // результатов ещё нет — наблюдаем до WAIT мс, считаем после затишья\n    let timer = null;\n    const obs = new MutationObserver(() => {\n      clearTimeout(timer);\n      timer = setTimeout(() => { if (check()) stop(); }, SETTLE);\n    });\n    const stop = () => { obs.disconnect(); clearTimeout(timer); done = true; stopWatch = null; };\n    stopWatch = stop;\n    obs.observe(document.body, { childList: true, subtree: true });\n    setTimeout(() => { if (stopWatch === stop) { check(); stop(); } }, WAIT);\n  }\n\n  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => start(false));\n  else start(false);\n  document.addEventListener('kp-softnav:load', (e) => { if (e.detail && e.detail.kind === 'push') start(true); });\n})();"],
  ].filter((m) => m[1]);
  if (!pageModules.length) return;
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
    console.warn(LOG, 'код для мира страницы не выполнился (политика CSP?): списки без перезагрузки и прыжок из поиска не работают');
  }
})();

*/};
  const text = (f) => { const t = f.toString(); return t.slice(t.indexOf('/*') + 2, t.lastIndexOf('*/')).replaceAll('*\u2215', '*/'); };
  const go = function () {
  let f;
  try { f = new Function("GM_getValue", "GM_setValue", "GM_listValues", "GM_deleteValue", "GM_addValueChangeListener", "GM_registerMenuCommand", "GM_openInTab", "GM_addStyle", "PAGE_CODE", text(CODE)); } catch (e) { console.error('[Kinopub: редизайн] не запустился:', e); return; }
  f(typeof GM_getValue === 'function' ? GM_getValue : undefined, typeof GM_setValue === 'function' ? GM_setValue : undefined, typeof GM_listValues === 'function' ? GM_listValues : undefined, typeof GM_deleteValue === 'function' ? GM_deleteValue : undefined, typeof GM_addValueChangeListener === 'function' ? GM_addValueChangeListener : undefined, typeof GM_registerMenuCommand === 'function' ? GM_registerMenuCommand : undefined, typeof GM_openInTab === 'function' ? GM_openInTab : undefined, typeof GM_addStyle === 'function' ? GM_addStyle : undefined, '');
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
