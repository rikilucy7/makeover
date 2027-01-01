// ==UserScript==
// @name         Кинопоиск: редизайн
// @namespace    riki.kinopoisk.redesign
// @version      1.4.7
// @description  Тёмная и светлая темы Кинопоиска, без рекламы и лишних блоков, быстрая загрузка и кнопки «Смотреть» на Kinopub, HDRezka и Krasview на странице фильма. Настройки и адреса сайтов: https://example.com/RikiLucy7
// @author       RikiLucy7
// @homepageURL  https://example.com/RikiLucy7
// @match        https://www.kinopoisk.ru/*
// @match        https://example.com/*
// @connect      yastatic.net
// @connect      yandex.net
// @connect      kinopoisk.ru
// @connect      kinopoisk-ru.clstorage.net
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_listValues
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @grant        GM_openInTab
// @grant        GM_xmlhttpRequest
// @grant        unsafeWindow
// @run-at       document-start
// @updateURL    https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/kinopoisk-redesign.user.js
// @downloadURL  https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/kinopoisk-redesign.user.js
// ==/UserScript==

/*
 * Кинопоиск: редизайн = темы + скорость + кнопки просмотра (собрано tools/build-kinopoisk-redesign.py, не править руками).
 * Порядок важен: тема первой пишет в localStorage `kt-clean`, спрятаны ли Плюс и промо, скорость это читает.
 * Ключи GM: темы `th.*`, скорость `sp.*`. Скорость и кнопки работают только в основном окне, темы и во фреймах сайта.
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
  // пункт с sets: { key, last?, def? } = выключатель возможности. Включён, только когда включено и то, что он включает, а включают
  // их вместе: выбор получает последний уровень (из пункта last) или def, без def это bool и он получает true. get(ключ) = значение пункта того же скрипта
  const shownValue = (it, v, get) => (it.sets ? !!(v && get(it.sets.key)) : v);
  const alsoSets = (it, v, get) => (it.sets && v && !get(it.sets.key) ? { [it.sets.key]: (it.sets.last && get(it.sets.last)) || it.sets.def || true } : {});
  // варианты, которые рисуются: unlisted = «выключено», им управляет выключатель с sets, а не эта строка
  const listed = (it) => (it.unlisted === undefined ? it.options : it.options.filter((o) => o[0] !== it.unlisted));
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
  // look(полный ключ) -> { it, sec, def, v } или null; hasScript(id) -> bool. Возвращает { text, set?, on?, hide? } или null, если всё выполнено
  const conds = (o) => [].concat((o && o.when) || [], (o && o.needs) ? { on: o.needs } : []);
  function blocked(sid, d, sec, it, look, hasScript, depth) {
    for (const c of [...conds(d), ...conds(sec), ...conds(it)]) {
      if (c.script) { const r = hasScript(c.script, c); if (r !== true) return { text: r || c.why || 'Нужен скрипт «' + (c.name || c.script) + '»' }; continue; }
      const key = c.set || c.on; if (!key) continue;
      const id = key.includes('/') ? key : sid + '/' + key, x = look(id);
      if (!x) { if (hasScript(id.split('/')[0])) continue; return { text: c.why || 'Нужен другой скрипт' }; }
      if (c.set) { if (Array.isArray(x.v) ? !x.v.length : !x.v) return { text: c.why || 'Заполните «' + x.it.label + '»', set: id }; continue; }
      const up = depth < 8 && x.def ? blocked(id.split('/')[0], x.def, x.sec, x.it, look, hasScript, depth + 1) : null;
      if (up) return { ...up, hide: up.hide || c.hide };
      if (has(c, 'eq') ? x.v === c.eq : x.v) continue;
      const alt = c.or && look(sid + '/' + c.or.on);
      if (!alt || !alt.v.includes(c.or.has)) return { text: c.why || 'Сначала включите «' + x.it.label + '»', on: id, hide: c.hide };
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
    const set = (id, it, v) => { const p = id.split('/')[0], also = Object.entries(alsoSets(it, v, mine(p))).map(([k, x]) => [p + '/' + k, x]); push({ [id]: v, ...Object.fromEntries(also) }, it.live ? 'Сохранено, уже действует' : 'Сохранено. Открытые вкладки сайта обновите'); theme(); };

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
    const ACCENTS = { gold: '#d9ae62', ice: '#7fbfe9', paper: '#58c4a4' };   // цвета тем плеера
    const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
    const lum = (c) => { const [r, g, b] = c.map((x) => { x /= 255; return x <= 0.04045 ? x / 12.92 : Math.pow((x + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => { const x = lum(a), y = lum(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
    function theme() {
      const v = get('shared/ui.theme', UI_ITEM), dark = v === 'auto' ? mq.matches : v === 'dark', root = D.documentElement;
      const t = index['player/theme'] ? get('player/theme', index['player/theme'].it) : 'gold';
      let c = rgb(ACCENTS[t] || ACCENTS.gold);
      // цвет темы плеера рассчитан на тёмный фон: сдвигаем, пока переключатель не станет виден на этой странице (контраст 3:1)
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

    // значение соседнего пункта того же скрипта (для sets)
    const mine = (prefix) => (k) => { const x = index[prefix + '/' + k]; return x ? get(prefix + '/' + k, x.it) : undefined; };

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
        const c = put(el('input', 'sw')); c.type = 'checkbox'; c.setAttribute('role', 'switch'); c.checked = shownValue(it, get(id, it), mine(prefix));
        c.addEventListener('change', () => { set(id, it, c.checked); redraw(uid); });
      } else if (it.type === 'choice') {
        const c = put(el('select')), options = listed(it); options.forEach((o, i) => { const x = el('option', '', o[1]); x.value = i; x.selected = o[0] === get(id, it); c.append(x); });
        c.addEventListener('change', () => { set(id, it, options[c.value][0]); redraw(uid); });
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
      // разделы с more лежат под одной кнопкой «Все настройки»
      const key = p.id + '/all', tail = secs.filter((s) => s.more), box = tail.length ? el('div', 'allsec') : null;
      if (tail.some((s, i) => at && at === secId(s, secs.indexOf(s)))) opened.add(key);
      secs.forEach((s, i) => {
        if (s.more && !opened.has(key)) return;
        const its = s.items.filter((it) => !(it.key === 'on' && it === pw) && !it.hidden && !(blockedAt(p.id + '/' + it.key) || {}).hide); if (!its.length) return;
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
      const all = (p.def.sections || []).flatMap((s) => s.items).filter((it) => it.key !== 'on' && !it.hidden && changed(p.id + '/' + it.key, it));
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
      for (const p of list()) (p.def.sections || []).forEach((s, i) => group(p.name + ' › ' + s.title, () => (p.def.panel ? open(def.tabs[0].id) : open(p.id, secId(s, i))), s.items.filter((it) => !it.hidden && !(blockedAt(p.id + '/' + it.key) || {}).hide && fits(p.name + ' ' + s.title + ' ' + words1(it)) && fits1(it, s, p)).map((it) => [p.id, it])));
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
const R = rikiInit(Object.assign({ name: "Кинопоиск: редизайн", version: "1.4.7" }, {
    id: 'kinopoisk-redesign', icon: 'M12 3.500l2.600 5.400 5.900.800-4.300 4.100 1 5.900-5.200-2.800-5.200 2.800 1-5.900L3.500 9.700l5.900-.800z', order: 3,
    shared: [{ key: 'kinopub.hosts', group: 'Адреса сайтов', type: 'hosts', def: [], label: 'Свой адрес Kinopub', placeholder: 'адрес из строки браузера',
      hint: 'Скрипты Kinopub работают только на этих адресах. Первый в списке используется для ссылок с Кинопоиска.' },
    { key: 'kinopub.skip', group: 'Адреса сайтов', type: 'hosts', def: [], label: 'Где вы ответили «Не здесь»', move: 'kinopub.hosts', moveLabel: 'Включить',
      hint: '«Включить» переносит адрес в список выше. «Убрать»: скрипты снова спросят на этом сайте.' }, { key: 'rezka.host', group: 'Адреса сайтов', type: 'text', def: 'hdrezka.world', label: 'Адрес HDRezka', hint: 'Для кнопки на Кинопоиске.' }, { key: 'krasview.host', group: 'Адреса сайтов', type: 'text', def: 'zseek.ru', label: 'Адрес Krasview', hint: 'Для кнопки на Кинопоиске.' }],
    sections: [
      { title: 'Вид', items: [
        { key: 'theme', type: 'bool', def: true, label: 'Тёмная и светлая темы' },
        { key: 'mode', gm: 'th.mode', type: 'choice', def: 'auto', live: true, needs: 'theme', label: 'Тема сайта', options: [['auto', 'Как в системе'], ['light', 'Светлая'], ['dark', 'Тёмная']] },
        { key: 'clean', gm: 'th.clean', type: 'bool', def: true, live: true, needs: 'theme', label: 'Убирать лишнее', hint: 'Реклама, Плюс, онлайн-кинотеатр, подвал, плашка про cookies.' },
      ] },
      { title: 'Кнопки «Смотреть» на странице фильма', items: [
        { key: 'btn.kinopub', type: 'bool', def: true, when: { set: 'shared/kinopub.hosts', why: 'Укажите адрес Kinopub' }, label: 'Kinopub' },
        { key: 'btn.hdrezka', type: 'bool', def: true, label: 'HDRezka' },
        { key: 'btn.krasview', type: 'bool', def: true, label: 'Krasview' },
      ] },
      { title: 'Скорость', items: [
        { key: 'block', gm: 'sp.block', type: 'bool', def: true, label: 'Не загружать счётчики и скрытые блоки' },
        { key: 'player', gm: 'sp.player', type: 'bool', def: true, label: 'Не загружать плеер, пока он не нужен', hint: 'На странице фильма вместо фонового ролика остаётся картинка.' },
      ] },
    ],
  }));
R.menu();
if (R.off) return;   // выключен на странице настроек: дальше ни стилей, ни слушателей, ни запросов
if (R.page) return;
const GM_xhr0 = GM_xmlhttpRequest;
function rikiXhr(o) {
  const host = /^https:\/\/([a-z0-9.-]+)(?:[/?#]|$)/.exec(o.url), ok = ["yastatic.net", "yandex.net", "kinopoisk.ru", "kinopoisk-ru.clstorage.net"];
  let good = false;
  if (host) for (let i = 0; i < ok.length; i++) { const h = host[1], d = h.length - ok[i].length; if (h === ok[i] || (d > 0 && h[d - 1] === '.' && h.slice(d) === ok[i])) good = true; }
  if (!good) { console.warn('[' + R.id + '] запрос не разрешён:', o.url); if (o.onerror) o.onerror({ error: 'address' }); return { abort() {} }; }
  return GM_xhr0(o);
}
const MODULES = {};

// ---------------------------------------------------------------------- модуль: theme
MODULES.theme = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
/*
 * Как это устроено
 * ----------------
 * У Кинопоиска нет собственного переключателя темы: каждый компонент заранее
 * рендерится в «светлом» или «тёмном» варианте (rootDark/rootLight и т. п.), а
 * цвета вписаны прямо в CSS-модули. Поэтому класс или атрибут на <html> ничего
 * не даст. Делаем так:
 *
 *  1. Во всех таблицах стилей каждый нейтральный цвет заменяется на
 *     var(--kt-<тип>-<цвет>, исходный цвет). Пока переменная не задана, страница
 *     выглядит как раньше. Таблицы с чужого домена без CORS (старые страницы:
 *     поиск, списки) скачиваем через GM_xmlhttpRequest и подключаем копией.
 *  2. По вычисленному фону находим «поверхности» и помечаем их data-kt:
 *       l — сайт нарисовал здесь светлое, d — тёмное, c — цветное/картинка
 *     (внутри c палитра не трогается: белый текст на оранжевой кнопке остаётся).
 *  3. Палитры (переменные --kt-*) задаются на элементах [data-kt=l|d] для
 *     текущей темы: светлое → тёмное, тёмное → светлое и т. д. Переменные
 *     наследуются, поэтому всё содержимое поверхности перекрашивается само.
 *  4. Монохромные иконки (data:svg), которые на новом фоне пропали бы,
 *     получают filter: invert(1).
 */
(function () {
  'use strict';
  // на document-start <html> может ещё не существовать
  if (!document.documentElement) {
    new MutationObserver((_, o) => { if (document.documentElement) { o.disconnect(); main(); } }).observe(document, { childList: true });
  } else main();

  function main() {

  const DOC = document.documentElement;
  const MODES = ['auto', 'dark', 'light'];
  const LABELS = { auto: 'Тема: как в системе', dark: 'Тема: тёмная', light: 'Тема: светлая' };
  const sysDark = matchMedia('(prefers-color-scheme: dark)');

  let mode = GM_getValue('mode', 'auto');
  if (!MODES.includes(mode)) mode = 'auto';
  let clean = GM_getValue('clean', true) !== false;   // «Убрать лишнее», по умолчанию включено
  try { localStorage.setItem('kt-clean', clean ? '1' : '0'); } catch (e) { /* для скрипта «Kinopoisk: скорость»: прячем ли Плюс и промо */ }
  const theme = () => (mode === 'auto' ? (sysDark.matches ? 'dark' : 'light') : mode);

  // ======================================================================
  // Цвет: sRGB <-> OKLab
  // ======================================================================
  const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
  function toOK(r, g, b) {
    r = lin(r / 255); g = lin(g / 255); b = lin(b / 255);
    const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
    const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
    const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
    return [
      0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
    ];
  }
  function okToRgb(L, a, b) {
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
    return [
      4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
    ];
  }
  // Цвет из OKLCH-подобных параметров; если не влезает в sRGB — уменьшаем насыщенность
  function fromOK(L, a, b) {
    for (let k = 0; k < 12; k++) {
      const [r, g, bl] = okToRgb(L, a, b);
      if (r >= -0.0005 && r <= 1.0005 && g >= -0.0005 && g <= 1.0005 && bl >= -0.0005 && bl <= 1.0005) {
        return [r, g, bl].map((v) => Math.round(255 * gam(Math.min(1, Math.max(0, v)))));
      }
      a *= 0.8; b *= 0.8;
    }
    const v = Math.round(255 * gam(Math.min(1, Math.max(0, L ** 3))));
    return [v, v, v];
  }
  // Кусочно-линейная кривая по точкам [x, y] (x по возрастанию)
  function pw(pts, x) {
    if (x <= pts[0][0]) return pts[0][1];
    for (let i = 1; i < pts.length; i++) {
      if (x <= pts[i][0]) {
        const [x0, y0] = pts[i - 1], [x1, y1] = pts[i];
        return y0 + ((y1 - y0) * (x - x0)) / (x1 - x0);
      }
    }
    return pts[pts.length - 1][1];
  }
  const hex2 = (n) => n.toString(16).padStart(2, '0');
  const hexOf = (rgb) => '#' + rgb.map(hex2).join('');

  // ======================================================================
  // Палитры (всё в OKLab-светлоте L: 0 — чёрный, 1 — белый)
  // ======================================================================
  const TINT_A = -0.0035, TINT_B = -0.0085;     // лёгкий холодный оттенок нейтралей светлой темы
  const TONES = {
    // тёмная тема: светлые поверхности -> тёмные (фон страницы почти чёрный)
    darkBg: [[0.5, 0.5], [0.65, 0.42], [0.8, 0.32], [0.88, 0.25], [0.93, 0.205], [0.97, 0.17], [1, 0.14]],
    // тёмная тема: тёмный текст -> светлый
    darkFg: [[0, 0.935], [0.15, 0.89], [0.3, 0.82], [0.45, 0.745], [0.57, 0.68], [0.7, 0.63], [0.78, 0.6]],
    // светлая тема: тёмные поверхности -> светлые
    lightBgFromDark: [[0, 1], [0.14, 0.99], [0.2, 0.972], [0.26, 0.948], [0.32, 0.925], [0.4, 0.885], [0.5, 0.84], [0.6, 0.79]],
    // светлая тема: светлый текст -> тёмный
    lightFgFromDark: [[0.5, 0.5], [0.6, 0.47], [0.7, 0.4], [0.8, 0.31], [0.9, 0.24], [1, 0.19]],
    // светлая тема: собственный тёмный текст — мягче и контрастнее серый
    lightFg: [[0, 0.19], [0.3, 0.34], [0.45, 0.42], [0.57, 0.47], [0.7, 0.5], [0.78, 0.52]],
  };
  const INK_DARK = 0.93;   // текст в тёмной теме поверх альфы
  const INK_LIGHT = 0.19;  // текст в светлой теме поверх альфы

  // Возвращает [r,g,b,a] — во что превратить цвет, либо null (оставить как есть)
  // Полупрозрачный текст (подписи, даты, «отключённые» пункты) на тёмном/светлом фоне часто даёт контраст ниже 4,5:1:
  // подтягиваем только прозрачность текста, цвет не трогаем
  function mapColor(T, region, cls, r, g, b, a) {
    const o = mapColor0(T, region, cls, r, g, b, a);
    if (cls !== 'f' || (region !== 'l' && region !== 'd')) return o;
    const c = o || [r, g, b, a];
    if (c[3] < 0.15) return o;
    const [L, A, B] = toOK(c[0], c[1], c[2]);
    if ((T === 'dark' ? L >= 0.5 : L < 0.62) === false) return o;   // нужен только «чернильный» цвет темы: светлый в тёмной, тёмный в светлой
    const neutral = Math.hypot(A, B) < 0.045;
    const floor = T === 'dark' ? (neutral ? 0.5 : 0.75) : (neutral ? 0.8 : 0.85);
    if (c[3] >= floor) return o;
    return [c[0], c[1], c[2], floor];
  }
  function mapColor0(T, region, cls, r, g, b, a) {
    if (a < 0.02) return null;
    const [L, A, B] = toOK(r, g, b);
    const C = Math.hypot(A, B);
    const neutral = C < 0.045;
    // нейтраль светлой темы получает лёгкий холодный оттенок (чистый белый остаётся белым)
    const mk = (l, aa = a) => (neutral
      ? [...fromOK(l, l >= 0.999 ? 0 : TINT_A, l >= 0.999 ? 0 : TINT_B), aa]
      : [...fromOK(l, A, B), aa]);
    const flat = (l, aa = a) => [...fromOK(l, 0, 0), aa];

    if (T === 'dark' && region === 'l') {
      if (cls === 'b') {
        if (!neutral) return null;
        if (a >= 0.85) return L >= 0.5 ? flat(pw(TONES.darkBg, L), a) : null;
        if (L < 0.35) return a <= 0.4 ? [255, 255, 255, a] : null;   // тонкие чёрные заливки/линии -> белые
        if (L >= 0.7) return flat(pw(TONES.darkBg, L), a);
        return null;
      }
      if (cls === 'f') {
        if (!neutral) return L < 0.74 ? [...fromOK(0.74, A, B), a] : null;
        if (L >= 0.78) return null;
        return flat(a >= 0.85 ? pw(TONES.darkFg, L) : (L < 0.35 ? INK_DARK : pw(TONES.darkFg, L)), a);
      }
    }
    if (T === 'dark' && region === 'd') {
      if (cls === 'b' && neutral && a >= 0.85 && L < 0.14) return flat(0.14, a);   // чисто чёрный -> фон темы
      return null;
    }
    if (T === 'light' && region === 'l') {
      if (cls === 'b') {
        if (!neutral || a < 0.85 || L < 0.8 || L >= 0.999) return null;
        return mk(Math.max(0.66, 1 - (1 - L) * 1.6), a);
      }
      if (cls === 'f') {
        if (!neutral) return L > 0.45 ? [...fromOK(0.45, A, B), a] : null;
        if (L >= 0.78) return null;
        return mk(pw(TONES.lightFg, L), a);
      }
    }
    if (T === 'light' && region === 'd') {
      if (cls === 'b') {
        if (!neutral) return null;
        if (a >= 0.85) return L < 0.6 ? mk(pw(TONES.lightBgFromDark, L), a) : null;
        if (L >= 0.7) return mk(INK_LIGHT, a);                           // полупрозрачный белый -> полупрозрачный тёмный
        if (L < 0.35) return [255, 255, 255, a];                         // чёрные виньетки/подложки -> белые, под цвет новой поверхности
        return null;
      }
      if (cls === 'f') {
        if (!neutral) return L > 0.55 ? [...fromOK(0.55, A, B), a] : null;
        if (L < 0.5) return null;
        return mk(pw(TONES.lightFgFromDark, L), a);
      }
    }
    return null;
  }

  // ======================================================================
  // Разбор значений CSS
  // ======================================================================
  const NAMED = { white: [255, 255, 255, 1], black: [0, 0, 0, 1] };
  function parseColor(s) {
    s = s.trim().toLowerCase();
    if (NAMED[s]) return NAMED[s];
    let m;
    if (s[0] === '#') {
      let h = s.slice(1);
      if (h.length === 3 || h.length === 4) h = h.split('').map((c) => c + c).join('');
      if (h.length !== 6 && h.length !== 8) return null;
      const v = [0, 2, 4].map((i) => parseInt(h.substr(i, 2), 16));
      return [...v, h.length === 8 ? parseInt(h.substr(6, 2), 16) / 255 : 1];
    }
    if ((m = /^(rgba?|hsla?)\(([^)]*)\)$/.exec(s))) {
      const parts = m[2].split(/[\s,/]+/).filter(Boolean);
      if (parts.length < 3) return null;
      const num = (p, scale) => (p.endsWith('%') ? (parseFloat(p) / 100) * scale : parseFloat(p));
      let a = parts[3] === undefined ? 1 : num(parts[3], 1);
      if (!isFinite(a)) return null;
      if (m[1][0] === 'r') {
        const v = [num(parts[0], 255), num(parts[1], 255), num(parts[2], 255)];
        if (v.some((x) => !isFinite(x))) return null;
        return [...v.map((x) => Math.round(Math.min(255, Math.max(0, x)))), Math.min(1, Math.max(0, a))];
      }
      const h = (((parseFloat(parts[0]) % 360) + 360) % 360) / 360;
      const sat = num(parts[1], 1), lig = num(parts[2], 1);
      if (![h, sat, lig].every(isFinite)) return null;
      const q = lig < 0.5 ? lig * (1 + sat) : lig + sat - lig * sat, p = 2 * lig - q;
      const f = (t) => {
        t = (t + 1) % 1;
        return t < 1 / 6 ? p + (q - p) * 6 * t : t < 1 / 2 ? q : t < 2 / 3 ? p + (q - p) * (2 / 3 - t) * 6 : p;
      };
      return [...[h + 1 / 3, h, h - 1 / 3].map((t) => Math.round(255 * f(t))), Math.min(1, Math.max(0, a))];
    }
    return null;
  }
  const keyOf = (c) => c.slice(0, 3).map(hex2).join('') + hex2(Math.round(c[3] * 255));
  const fromKey = (k) => [0, 2, 4].map((i) => parseInt(k.substr(i, 2), 16)).concat(parseInt(k.substr(6, 2), 16) / 255);
  const cssRgba = (c) => (c[3] >= 0.999 ? hexOf(c.slice(0, 3)) : `rgba(${c[0]},${c[1]},${c[2]},${+c[3].toFixed(3)})`);

  // Какие свойства красим и как: f — цвет текста/заливки символов, b — фон/рамки
  const FG_PROP = /^(color|fill|stroke|caret-color|text-decoration-color|-webkit-text-fill-color|text-emphasis-color|-webkit-text-stroke-color)$/;
  const BG_PROP = /^(background|background-color|background-image|border(-(top|right|bottom|left|block|inline)(-(start|end))?)?-color|border(-(top|right|bottom|left))?|outline(-color)?|column-rule-color)$/;
  function classify(prop) {
    if (FG_PROP.test(prop)) return 'f';
    if (BG_PROP.test(prop)) return 'b';
    if (prop.startsWith('--')) {
      if (/shadow/i.test(prop)) return null;
      return /text|font|fill|stroke|icon|foreground|(^|-)fg(-|$)/i.test(prop) ? 'f' : 'b';
    }
    return null;
  }
  const TOKEN_RE = /#(?:[0-9a-f]{8}|[0-9a-f]{6}|[0-9a-f]{4}|[0-9a-f]{3})\b|rgba?\([^()]*\)|hsla?\([^()]*\)|\b(?:white|black)\b|var\(\s*(--[\w-]+)\s*\)/gi;
  const rootVars = new Map();   // имя -> [r,g,b,a] (--white-10 и т. п. из :root)

  const mappableCache = new Map();
  function mappable(cls, key) {
    const id = cls + key;
    let v = mappableCache.get(id);
    if (v === undefined) {
      const [r, g, b, a] = fromKey(key);
      v = ['dark', 'light'].some((T) => ['l', 'd'].some((R) => mapColor(T, R, cls, r, g, b, a)));
      mappableCache.set(id, v);
    }
    return v;
  }

  const usedTokens = new Set();   // "f|ffffffff"
  let paletteDirty = false;

  const URL_RE = /url\(\s*(?:"[^"]*"|'[^']*'|[^)]*)\)/gi;
  function rewriteValue(cls, value) {
    // внутри url(...) (data:svg) переменные не работают, эти куски не трогаем
    if (/url\(/i.test(value)) {
      const parts = [];
      let last = 0, m;
      URL_RE.lastIndex = 0;
      while ((m = URL_RE.exec(value))) { parts.push(rewriteValue(cls, value.slice(last, m.index)), m[0]); last = m.index + m[0].length; }
      parts.push(rewriteValue(cls, value.slice(last)));
      return parts.join('');
    }
    return value.replace(TOKEN_RE, (tok, vname) => {
      let c;
      if (vname) {
        c = rootVars.get(vname);
        if (!c) { sawUnresolved = true; return tok; }   // переменная может определиться в таблице, которая загрузится позже
      } else {
        c = parseColor(tok);
        if (!c) return tok;
      }
      const key = keyOf(c);
      if (!mappable(cls, key)) return tok;
      usedTokens.add(cls + '|' + key);
      paletteDirty = true;
      return `var(--kt-${cls}-${key},${tok})`;
    });
  }

  // Делим список деклараций по верхнему уровню «;»
  function splitDecls(css) {
    const out = [];
    let depth = 0, quote = '', start = 0;
    for (let i = 0; i < css.length; i++) {
      const ch = css[i];
      if (quote) { if (ch === '\\') i++; else if (ch === quote) quote = ''; continue; }
      if (ch === '"' || ch === "'") quote = ch;
      else if (ch === '(') depth++;
      else if (ch === ')') depth--;
      else if (ch === ';' && depth === 0) { out.push(css.slice(start, i)); start = i + 1; }
    }
    if (css.slice(start).trim()) out.push(css.slice(start));
    return out;
  }

  const QUICK_RE = /#[0-9a-f]{3}|rgb|hsl|white|black|var\(|invert/i;
  const INVERT_RE = /^\s*invert\(\s*(1|100%)\s*\)\s*(!important)?\s*$/i;
  let usesInv = false, usesPI = false;
  const PSEUDO_RE = /::?(before|after)\s*(,|$)/i;
  let sawUnresolved = false;
  const retryRules = new Set();   // правила, где остались var(--x) из :root, которого ещё не было
  function rewriteStyleRule(rule, isRoot) {
    const st = rule.style;
    const css = st.cssText;
    if (!css || css.indexOf('--kt-') >= 0) return;
    sawUnresolved = false;
    try { rewriteStyleRule1(rule, isRoot, st, css); } finally { if (sawUnresolved && !isRoot) retryRules.add(rule); }
  }
  // повтор для правил с неразрешёнными var(--x): когда :root из другой таблицы появился позже
  const BARE_VAR_RE = /var\(\s*(--[\w-]+)\s*\)/g;
  function retryUnresolved() {
    for (const rule of retryRules) {
      const st = rule.style;
      let changed = false, left = false;
      const out = splitDecls(st.cssText).map((d) => {
        const i = d.indexOf(':');
        if (i < 0) return d;
        const prop = d.slice(0, i).trim().toLowerCase();
        const cls = classify(prop);
        if (!cls || prop.startsWith('--')) return d;
        const val = d.slice(i + 1);
        if (/url\(/i.test(val)) return d;
        const nv = val.replace(BARE_VAR_RE, (tok, name) => {
          const c = rootVars.get(name);
          if (!c) { left = true; return tok; }
          const key = keyOf(c);
          if (!mappable(cls, key)) return tok;
          usedTokens.add(cls + '|' + key);
          paletteDirty = true;
          return `var(--kt-${cls}-${key},${tok})`;
        });
        if (nv === val) return d;
        changed = true;
        return `${prop}:${nv}`;
      });
      if (changed) st.cssText = out.join(';');
      if (!left) retryRules.delete(rule);
    }
  }
  function rewriteStyleRule1(rule, isRoot, st, css) {
    // иконка-картинка на ::before/::after: элемента для разметки нет, красим фильтром по переменной области
    if (!isRoot && /data:image\/svg/i.test(css) && PSEUDO_RE.test(rule.selectorText || '') && !/(^|;)\s*(-webkit-)?filter\s*:/i.test(css)) {
      const m = /url\(\s*["']?(data:image\/svg[^"')]*(?:\\"[^")]*)*)/i.exec(css);
      const nat = m ? dataSvgNature(m[1].replace(/\\"/g, "'")) : '';
      if (nat) {
        st.setProperty('filter', `var(--kt-pi-${nat}, none)`);
        usesPI = true; paletteDirty = true;
      }
    }
    if (!QUICK_RE.test(css)) return;
    let changed = false;
    const out = splitDecls(st.cssText).map((d) => {
      const i = d.indexOf(':');
      if (i < 0) return d;
      const prop = d.slice(0, i).trim().toLowerCase();
      const val = d.slice(i + 1);
      if ((prop === 'filter' || prop === '-webkit-filter') && INVERT_RE.test(val)) {
        // сайт сам инвертирует белые иконки под светлый фон; на тёмном этот фильтр надо снять
        usesInv = true;
        paletteDirty = true;
        changed = true;
        return `${prop}:var(--kt-inv,${val.trim()})`;
      }
      const cls = classify(prop);
      if (!cls) return d;
      if (isRoot && prop.startsWith('--')) return d;   // палитра сайта не трогается, красим места использования
      const nv = rewriteValue(cls, val);
      if (nv === val) return d;
      changed = true;
      return `${prop}:${nv}`;
    });
    if (changed) st.cssText = out.join(';');
  }

  function collectRootVars(rules, into = rootVars) {
    for (const r of rules) {
      if (r.type === 1 && /^(:root|html)$/.test(r.selectorText.trim())) {
        const st = r.style;
        for (let i = 0; i < st.length; i++) {
          const p = st[i];
          if (p.startsWith('--')) {
            const c = parseColor(st.getPropertyValue(p));
            if (c) into.set(p, c);
          }
        }
      } else if (r.cssRules && r.type !== 7) collectRootVars(r.cssRules, into);
    }
  }
  function rewriteRules(rules) {
    for (const r of rules) {
      if (r.type === 1) rewriteStyleRule(r, /^(:root|html|body)$/.test(r.selectorText.trim()));
      else if (r.cssRules && r.type !== 7 && r.type !== 5) rewriteRules(r.cssRules);
    }
  }
  function processRuleList(rules) {
    collectRootVars(rules);
    rewriteRules(rules);
  }

  // ======================================================================
  // Базовые стили, палитры, переключатель
  // ======================================================================
  const baseStyle = document.createElement('style');
  baseStyle.id = 'kt-base';
  const palStyle = document.createElement('style');
  palStyle.id = 'kt-palette';
  const BG_DARK = hexOf(fromOK(0.14, 0, 0));
  const BG_LIGHT = hexOf(fromOK(0.955, TINT_A, TINT_B));
  baseStyle.textContent = `
html.kt-dark { color-scheme: dark; background-color: ${BG_DARK}; }
html.kt-light { color-scheme: light; background-color: ${BG_LIGHT}; }
html.kt-pending body { visibility: hidden !important; }
/* на время замеров и сразу после них переходы отключены, иначе getComputedStyle видит промежуточные цвета */
html.kt-nt, html.kt-nt *, html.kt-nt *::before, html.kt-nt *::after { transition: none !important; }
html.kt-anim, html.kt-anim *, html.kt-anim *::before, html.kt-anim *::after {
  transition: background-color .25s ease, color .25s ease, border-color .25s ease, fill .25s ease !important;
}
/* монохромные иконки, которые на новом фоне пропали бы */
html.kt-dark:not(.kt-off) [data-kt-ico="d"][data-kt-reg="l"],
html.kt-light:not(.kt-off) [data-kt-ico="l"][data-kt-reg="d"] { filter: invert(1); }

/* чужие виджеты-iframe со светлым внутренним фоном (если «Убрать лишнее» выключено) */
html.kt-dark iframe[src*="music.yandex"] { filter: invert(.92) hue-rotate(180deg); }
html.kt-dark:not(.kt-off) [data-kt-flat] { background-image: none !important; background-color: var(--kt-ui-bg) !important; }

/* приглушённая подложка героя в светлой теме, чтобы тёмный текст читался */
html.kt-light:not(.kt-off) [data-kt-dim] { opacity: .3 !important; }
/* белые иконки меню в шапке, которая в светлой теме стала светлой */
html.kt-light:not(.kt-off) .kinopoisk-header-featured-menu__item img { filter: invert(1) hue-rotate(180deg); }

/* кнопка темы: маленькая, полупрозрачная, в правом нижнем углу (на всех типах страниц одинаково) */
#kt-toggle {
  all: unset; box-sizing: border-box; cursor: pointer; flex: none;
  position: fixed; right: 14px; bottom: 14px; z-index: 2147483000; width: 36px; height: 36px;
  display: inline-flex; align-items: center; justify-content: center; border-radius: 50%;
  color: var(--kt-ui-fg); background: var(--kt-ui-bg); box-shadow: 0 1px 8px rgba(0,0,0,.3);
  opacity: .35; transition: opacity .15s;
}
#kt-toggle:hover, #kt-toggle:focus-visible { opacity: 1; }
#kt-toggle:focus-visible { outline: 2px solid #ff5500; outline-offset: 1px; }
#kt-toggle svg { width: 20px; height: 20px; display: block; }
/* штатная «наверх» сайта (полоса слева у нового сайта, #GOWrapper у старых страниц) заменена нашей кнопкой */
button[aria-label="В начало страницы"], #GOWrapper { display: none !important; }
/* наша «наверх»: над кнопкой темы, появляется после прокрутки примерно на экран */
#kt-top {
  all: unset; box-sizing: border-box; cursor: pointer; flex: none;
  position: fixed; right: 14px; bottom: 60px; z-index: 2147483000; width: 36px; height: 36px;
  display: inline-flex; align-items: center; justify-content: center; border-radius: 50%;
  color: var(--kt-ui-fg); background: var(--kt-ui-bg); box-shadow: 0 1px 8px rgba(0,0,0,.3);
  opacity: 0; pointer-events: none; transform: translateY(6px); transition: opacity .2s, transform .2s;
}
#kt-top.kt-show { opacity: .4; pointer-events: auto; transform: none; }
#kt-top.kt-show:hover, #kt-top.kt-show:focus-visible { opacity: 1; }
#kt-top:focus-visible { outline: 2px solid #ff5500; outline-offset: 1px; }
/* над плеером/трейлером кнопки не показываем */
#kt-toggle.kt-away, #kt-top.kt-away { opacity: 0 !important; pointer-events: none !important; }
#kt-top svg { width: 20px; height: 20px; display: block; }
html.kt-dark { --kt-ui-fg: #c9cad1; --kt-ui-hover: rgba(255,255,255,.1); --kt-ui-bg: #1c1c20; }
html.kt-light { --kt-ui-fg: #3a3f4a; --kt-ui-hover: rgba(20,24,34,.08); --kt-ui-bg: #ffffff; }
/* ==== Старый движок: виджет оценок. Только вид: элементы и обработчики сайта (KP.Stars, ClickFolders) не трогаем ==== */
html.kt-dark { --kl-page: #090909; --kl-card: #121214; --kl-soft: #1e1e22; --kl-soft2: #29292e; --kl-line: #26262b; --kl-text: #e9e9e9; --kl-2: #c4c4c4; --kl-3: #96969c; --kl-star: #45454c; --kl-own: #6ea1ff; --kl-accent: #ff6600; }
html.kt-light { --kl-page: #ebf1f6; --kl-card: #f1f6fc; --kl-soft: #e2e7ec; --kl-soft2: #d5dce3; --kl-line: #d9e0e7; --kl-text: #111418; --kl-2: #3c4147; --kl-3: #575c61; --kl-star: #bcc5ce; --kl-own: #2563c9; --kl-accent: #b54800; }
html[class*="kt-"] { --kl-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 22 20'%3E%3Cpath d='M11 1.6l2.5 5.2 5.6.8-4.1 3.9 1 5.6-5-2.7-5 2.7 1-5.6-4.1-3.9 5.6-.8z'/%3E%3C/svg%3E"); }

/* пустые звёзды, заливка по оценке (ширину ставит сайт: 22 px на звезду), цифры под звёздами */
html[class*="kt-"]:not(.kt-off) .starbar .outer { background: none !important; }
html[class*="kt-"]:not(.kt-off) .starbar .outer::before { content: ""; position: absolute; left: 0; top: 0; width: 220px; height: 20px; background: var(--kl-star); -webkit-mask: var(--kl-mask) 0 0 / 22px 20px repeat-x; mask: var(--kl-mask) 0 0 / 22px 20px repeat-x; pointer-events: none; }
html[class*="kt-"]:not(.kt-off) .starbar .starbar_w, html[class*="kt-"]:not(.kt-off) .starbar .in, html[class*="kt-"]:not(.kt-off) .starbar .user { background: #ff6600 !important; height: 20px !important; -webkit-mask: var(--kl-mask) 0 0 / 22px 20px repeat-x; mask: var(--kl-mask) 0 0 / 22px 20px repeat-x; }
html[class*="kt-"]:not(.kt-off) .starbar .user { background: var(--kl-own) !important; }
html[class*="kt-"]:not(.kt-off) .starbar .outerOver .starbar_w { visibility: hidden; }
html[class*="kt-"]:not(.kt-off) .starbar a { background: none !important; cursor: pointer; }
html[class*="kt-"]:not(.kt-off) .starbar a::after { content: attr(data-title); position: absolute; left: 0; top: 20px; width: 22px; text-align: center; font: 10px/12px Arial, sans-serif; color: var(--kl-3); }
html[class*="kt-"]:not(.kt-off) .starbar a.hoverstars::before, html[class*="kt-"]:not(.kt-off) .starbar a.hoverstars ~ a::before { content: ""; position: absolute; left: 0; top: 0; width: 22px; height: 20px; background: #ff6600; -webkit-mask: var(--kl-mask) 0 0 / 22px 20px no-repeat; mask: var(--kl-mask) 0 0 / 22px 20px no-repeat; }
html[class*="kt-"]:not(.kt-off) .starbar a.hoverstars::after { color: var(--kl-text); font-weight: 700; }
html[class*="kt-"]:not(.kt-off) .rating_bottom * { color: var(--kl-3) !important; }
html[class*="kt-"]:not(.kt-off) .active .starbar .outer::before { opacity: .9; }

/* плашка рейтинга, IMDb, своя оценка */
html[class*="kt-"]:not(.kt-off) .numVoteRecomm { box-sizing: border-box; height: 28px; line-height: 28px; padding: 0; border-radius: 8px; width: 106px; }
html[class*="kt-"]:not(.kt-off) .numVoteRecomm span, html[class*="kt-"]:not(.kt-off) .numVoteRecomm a { line-height: 28px; }
html[class*="kt-"]:not(.kt-off) .numVoteRecomm.ratingGreenBG { background: #1f7a35 !important; }
html[class*="kt-"]:not(.kt-off) .numVoteRecomm.ratingRedBG { background: #b3261e !important; }
html[class*="kt-"]:not(.kt-off) .numVoteRecomm.ratingGreyBG, html[class*="kt-"]:not(.kt-off) .numVoteRecomm:not([class*="BG"]) { background: #5f5f66 !important; }
html[class*="kt-"]:not(.kt-off) .myVote { box-sizing: border-box; height: 28px !important; line-height: 28px; padding: 0 !important; border-radius: 8px; background: var(--kl-own) !important; color: #fff !important; }

/* «Мои фильмы» и «Рекомендовать» */
html[class*="kt-"]:not(.kt-off) .to_recom, html[class*="kt-"]:not(.kt-off) .MyKP_Folder_Select .select .title { box-sizing: border-box; height: 30px; line-height: 30px; padding: 0 !important; border: 0 !important; border-radius: 8px; background: var(--kl-soft) !important; color: var(--kl-text) !important; font: 600 11px/30px Tahoma, Verdana, sans-serif; }
html[class*="kt-"]:not(.kt-off) .to_not_recom { font-size: 10px !important; white-space: nowrap; }
html[class*="kt-"]:not(.kt-off) .to_recom:hover, html[class*="kt-"]:not(.kt-off) .MyKP_Folder_Select .select .title:hover { background: var(--kl-soft2) !important; }
html[class*="kt-"]:not(.kt-off) .MyKP_Folder_Select .select .title { padding: 0 20px 0 8px !important; position: relative; white-space: nowrap; overflow: hidden; }
html[class*="kt-"]:not(.kt-off) .MyKP_Folder_Select .select .title::after { content: ""; position: absolute; right: 10px; top: 11px; width: 5px; height: 5px; border: solid var(--kl-3); border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); }
html[class*="kt-"]:not(.kt-off) .MyKP_Folder_Select_added .title { box-shadow: inset 0 0 0 1px var(--kl-accent) !important; }
html[class*="kt-"]:not(.kt-off) .MyKP_Folder_Select .select .list_title { background: var(--kl-soft2) !important; color: var(--kl-text) !important; border-radius: 8px 8px 0 0; box-sizing: border-box; width: 215px; height: 30px; line-height: 30px; padding: 0 0 0 10px; }
html[class*="kt-"]:not(.kt-off) .MyKP_Folder_Select .select .list { background: var(--kl-soft) !important; border: 0; border-radius: 0 0 8px 8px; top: 30px; box-shadow: 0 10px 28px rgba(0, 0, 0, .35); }
html[class*="kt-"]:not(.kt-off) .MyKP_Folder_Select .select .list dd { background: none !important; color: var(--kl-text) !important; }
html[class*="kt-"]:not(.kt-off) .MyKP_Folder_Select .select .list dd:hover, html[class*="kt-"]:not(.kt-off) .MyKP_Folder_Select .select .list dd.act, html[class*="kt-"]:not(.kt-off) .MyKP_Folder_Select .select .list dd.act_slc { background: var(--kl-soft2) !important; }

/* расстановка в списках фильмов (рекомендации, похожие): звёзды, рейтинги, ряд кнопок */
html[class*="kt-"]:not(.kt-off) .ten_items td > div[style*="relative"] { min-height: 112px; }
html[class*="kt-"]:not(.kt-off) .ten_items .numVoteRecomm { margin: 0 !important; top: 40px; left: 0; }
html[class*="kt-"]:not(.kt-off) .ten_items .numVoteRecomm + div:not([id]) { margin: 0 !important; top: 41px; left: 118px; color: var(--kl-2) !important; font: 12px/13px Arial, sans-serif; }
html[class*="kt-"]:not(.kt-off) .ten_items .numVoteRecomm + div:not([id]) small { color: var(--kl-3); }
html[class*="kt-"]:not(.kt-off) .ten_items .myVote { margin: 0 !important; top: 40px; left: 194px; width: 26px !important; }
html[class*="kt-"]:not(.kt-off) .ten_items .to_recom { top: 78px !important; left: 114px !important; width: 106px; margin: 0 !important; }
html[class*="kt-"]:not(.kt-off) .ten_items .MyKP_Folder_Select { position: absolute; top: 78px; left: 0; width: 106px; margin: 0; }
html[class*="kt-"]:not(.kt-off) .ten_items .MyKP_Folder_Select .select { margin: 0; min-height: 30px; }
html[class*="kt-"]:not(.kt-off) .ten_items .MyKP_Folder_Select .select .title { width: 106px !important; }
/* ==== Старый движок: общий вид (html.kt-legacy:not(.kt-off) ставит скрипт). Раскладку не трогаем ==== */
html.kt-legacy:not(.kt-off) body { background: var(--kl-page) !important; }

/* оранжевые плашки «прокатчики / жанры»: тёмный текст читается в обеих темах */
html.kt-legacy:not(.kt-off) td[bgcolor="#ff6600"], html.kt-legacy:not(.kt-off) td[bgcolor="#ff6600"] * { color: #111 !important; }
/* мелкий оранжевый текст на светлом темнее */
html.kt-light.kt-legacy:not(.kt-off) font[color="#ff6600"], html.kt-light.kt-legacy:not(.kt-off) .cal_news p, html.kt-light.kt-legacy:not(.kt-off) #content_block div.item > span:not(:has(a)) { color: #a84300 !important; }
/* дата рецензии: белое на сером не читалось */
html.kt-light.kt-legacy:not(.kt-off) .reviewItem span.date { color: #111418 !important; }
/* карусель премьер: скрытые за краем названия скан не красит */
html.kt-dark.kt-legacy:not(.kt-off) #content_block div.item > span > a { color: #8aa8ff !important; }
/* календарь премьер: картинку-подложку убираем, цвета ячеек даёт палитра */
html.kt-legacy:not(.kt-off) #datepicker, html.kt-legacy:not(.kt-off) #datepicker_star { background: var(--kl-soft) !important; border-radius: 8px; }
html.kt-legacy:not(.kt-off) #datepicker table th, html.kt-legacy:not(.kt-off) #datepicker table td { border-color: var(--kl-soft) !important; }
html.kt-legacy:not(.kt-off) #datepicker table td { background: var(--kl-card) !important; }
/* сайт красит всё внутри календаря через «#datepicker *», перебиваем тем же id */
html.kt-legacy:not(.kt-off) #datepicker * { color: var(--kl-text) !important; }
html.kt-legacy:not(.kt-off) #datepicker .ui-datepicker-unselectable * { color: var(--kl-3) !important; }
html.kt-dark.kt-legacy:not(.kt-off) #datepicker .ui-datepicker-week-end * { color: #ff8a3d !important; }
html.kt-light.kt-legacy:not(.kt-off) #datepicker .ui-datepicker-week-end * { color: #9c3f00 !important; }
/* наведение на день: сайт ставит светлый фон, нужен тёмный текст и на выходных */
html.kt-dark.kt-legacy:not(.kt-off) #datepicker td a:hover, html.kt-light.kt-legacy:not(.kt-off) #datepicker td a:hover, html.kt-dark.kt-legacy:not(.kt-off) #datepicker .ui-datepicker-week-end a:hover, html.kt-light.kt-legacy:not(.kt-off) #datepicker .ui-datepicker-week-end a:hover { background: #ffbd92 !important; color: #111418 !important; }
/* числа дат в списке премьер нарисованы картинками на белом */
html.kt-dark.kt-legacy:not(.kt-off) .prem_day img { filter: invert(.91) hue-rotate(180deg); }
/* число рядом с заголовком списка (атрибут color="#0000555") */
html.kt-legacy:not(.kt-off) h1 font[color^="#0000"] { color: var(--kl-3) !important; }
/* кнопки форм (inputs.gif) — плоские */
html.kt-legacy:not(.kt-off) input.nice_button { background: var(--kl-soft2) !important; color: var(--kl-text) !important; border: 0 !important; border-radius: 8px; }
/* рецензии: белая таблица-обёртка давала полосы между карточками; «подробнее» в колонке тоже белое */
html.kt-legacy:not(.kt-off) #content_block table:has(> tbody > tr > td > .reviewItem), html.kt-legacy:not(.kt-off) #content_block td > table:has(.reviewItem) { background: transparent !important; }
html.kt-legacy:not(.kt-off) #block_right dl.block dd.more { background: transparent !important; }
/* кнопка «Мои фильмы» в списке премьер обрезалась по высоте */
html.kt-legacy:not(.kt-off) .premier_item .MyKP_Folder_Select .select .title { height: 26px !important; line-height: 26px !important; }
html.kt-legacy:not(.kt-off) .MyKP_Folder_Select .select .title { font-size: 10.5px !important; }
html.kt-legacy:not(.kt-off) .shadow, html.kt-legacy:not(.kt-off) .shadow-restyle, html.kt-legacy:not(.kt-off) #content_block { box-shadow: none !important; background-image: none !important; }
html.kt-legacy:not(.kt-off) .shadow-restyle { background: transparent !important; }
html.kt-legacy:not(.kt-off) #content_block { background: var(--kl-card) !important; border: 0 !important; border-radius: 12px; }
html.kt-legacy:not(.kt-off) #content_block > table, html.kt-legacy:not(.kt-off) #block_right_wrapper, html.kt-legacy:not(.kt-off) #block_right { background: transparent !important; }

/* правая колонка: спокойные карточки без градиентных шапок */
html.kt-legacy:not(.kt-off) .right-sidebar dl.block { background: var(--kl-soft) !important; border: 0 !important; border-radius: 12px; overflow: hidden; margin: 0 0 12px !important; padding: 0 0 4px; }
html.kt-legacy:not(.kt-off) .right-sidebar dl.block > dt, html.kt-legacy:not(.kt-off) .right-sidebar dl.block > dd { background-color: transparent !important; background-image: none !important; border-color: var(--kl-line) !important; }
html.kt-legacy:not(.kt-off) .right-sidebar dl.block > dt { padding-left: 14px !important; }
html.kt-legacy:not(.kt-off) .right-sidebar dd.more a { background-image: none !important; }
html.kt-legacy:not(.kt-off) .right-sidebar .randomMovie .title { background-image: none !important; height: auto !important; color: var(--kl-3); font: 700 11px/24px Tahoma, sans-serif; }
html.kt-legacy:not(.kt-off) .right-sidebar .randomMovie .title::after { content: "Случайный фильм"; }

/* пунктиры старого дизайна -> тонкая линия */
html.kt-legacy:not(.kt-off) #content_block [style*="border-bottom"][style*="dotted"] { border-bottom-style: solid !important; border-bottom-color: var(--kl-line) !important; }

/* растровые градиенты, спрайты и светлые плашки, которые перекраска цветов не берёт */
html.kt-legacy:not(.kt-off) .right-sidebar dl.block dd.more, html.kt-legacy:not(.kt-off) .right-sidebar dl.block dd.more a, html.kt-legacy:not(.kt-off) .right-sidebar dl.block dd.more s { background: transparent !important; }
html.kt-legacy:not(.kt-off) td.border-tb { background: var(--kl-soft) !important; border-color: var(--kl-line) !important; }
html.kt-legacy:not(.kt-off) #content_block td[background*="tech-bg"], html.kt-legacy:not(.kt-off) #content_block td[style*="tech-bg"] { background: var(--kl-soft) !important; border-radius: 12px; }
html.kt-legacy:not(.kt-off) .selectCustom { background: var(--kl-soft) !important; border: 0 !important; border-radius: 8px; color: var(--kl-text) !important; position: relative; }
html.kt-legacy:not(.kt-off) .selectCustom::after { content: ""; position: absolute; right: 10px; top: 7px; width: 5px; height: 5px; border: solid var(--kl-3); border-width: 0 1.5px 1.5px 0; transform: rotate(45deg); }
html.kt-dark.kt-legacy:not(.kt-off) .whiteBlock { filter: invert(.91) hue-rotate(180deg); border-radius: 8px; }
html.kt-legacy:not(.kt-off) font[color="#999999"], html.kt-legacy:not(.kt-off) font[color="#999"], html.kt-legacy:not(.kt-off) font[color="#666666"] { color: var(--kl-3); }
html.kt-legacy:not(.kt-off) span.promo { color: var(--kl-2) !important; background: var(--kl-soft2) !important; }

html.kt-legacy:not(.kt-off) td[style*="tech-bg"] td, html.kt-legacy:not(.kt-off) td[style*="tech-bg"] td b { color: var(--kl-2) !important; }

/* вкладки над списками («оценки / Top250 / списки / навигатор») */
html.kt-legacy:not(.kt-off) div.insert li, html.kt-legacy:not(.kt-off) div.insert li a { background: none !important; border: 0 !important; }
html.kt-legacy:not(.kt-off) div.insert li a, html.kt-legacy:not(.kt-off) div.insert li.act { background: var(--kl-soft) !important; color: var(--kl-text) !important; border-radius: 0 0 8px 8px !important; }
html.kt-legacy:not(.kt-off) div.insert li.act { background: #ff6600 !important; color: #111 !important; }

/* формы: поля и списки одним видом */
html.kt-legacy:not(.kt-off) #content_block select, html.kt-legacy:not(.kt-off) #content_block textarea, html.kt-legacy:not(.kt-off) #content_block input[type="text"] { background-color: var(--kl-soft) !important; color: var(--kl-text) !important; border: 1px solid var(--kl-soft2) !important; border-radius: 6px; }
html.kt-dark.kt-legacy:not(.kt-off) .whiteBlock input[type="text"] { background-color: #fff !important; color: #111 !important; border-color: #ccc !important; }   /* весь блок инвертирован фильтром */
`;
  // «Убрать лишнее»: прячем всё, что не про кино. Опознаём по href, data-tid и устойчивым префиксам классов;
  // обёртки пустых блоков сворачиваем через :has(), чтобы не оставалось дыр.
  const H = 'html.kt-clean';
  // Только точечные правила: реклама, вход/подписка/Плюс, онлайн-кинотеатр, подвал, cookies.
  // Нельзя скрывать общие обёртки (data-tid="517927c6" — это ЛЮБАЯ секция страницы, в т. ч. фильмография и биография)
  // и нельзя опираться на :has() по ссылкам (в фильмографии есть ссылки на hd.kinopoisk.ru, в «Материалах» — на /media/).
  // Страховка NC: что бы ни совпало, блок со ссылками на фильмы/персоны/сериалы остаётся.
  const NC = ':not(:has(a[href*="/name/"], a[href*="/film/"], a[href*="/series/"]))';
  const HIDE = [
    // --- шапка: онлайн-кинотеатр, «Установить на ТВ», бургер-меню сервисов, Плюс/«Смотреть кино», «Войти»
    'header [class*="styles_featureMenuContainer__"]', 'header [class*="kinopoisk-header-featured-menu"]',
    'header [class*="styles_userContainer__"]', 'header [class*="styles_burger__"]',
    'header [class*="styles_navigationWithSidebar__"]',
    // у старых страниц (поиск и т. п.) хэш-классы шапки другие: опираемся на устойчивое имя и положение — первая колонка (бургер), последняя (Плюс/«Войти»)
    'header [class~="header-navigation"] > :first-child button', 'header [class~="header-navigation"] > :last-child:not(:first-child)',
    '[class*="header-v4__user-bar"]', '[class*="header-v4__plus"]',
    'header a[href*="hd.kinopoisk.ru"]', 'header a[href*="plus.yandex"]', 'header a[href*="passport.yandex"]',
    // --- боковое меню главной: онлайн-кинотеатр, билеты, медиа (только пункты меню внутри <nav>)
    '[class*="styles_sidebarContainer__"] nav a[href*="hd.kinopoisk.ru"]',
    '[class*="styles_sidebarContainer__"] nav a[href*="/media/"]',
    '[class*="styles_sidebarContainer__"] nav a[href*="movies-in-cinema"]',
    '[class*="styles_sidebarContainer__"] nav a[href*="/mykp"]',
    // --- реклама (сами рекламные узлы, без обёрток)
    `[class*="adfox"]${NC}`, `[id*="adfox"]${NC}`, `[class*="foxad"]${NC}`, `[id*="foxad"]${NC}`, '[id*="superbanner"]', '.underheader-superbanner-wrapper', '[id^="promo-partial"]',
    '#footer_wrapper', '[id^="toaster-container"]', 'iframe[src*="ads."]', 'iframe[src*="yabs.yandex"]',
    // --- cookies, модальные окна, всплывашки
    '[id^="gdpr-popup"]', '[class*="gdpr-popup"]', '#modal-container', '[class*="promoPopover"]', '[class*="adfoxSpecialPopup"]',
    // --- подвал: приложения, соцсети, юридическое
    '[class*="styles_footerContainer__"]', 'footer#footer',
    // --- промо-карусели и «Билеты в кино» по устойчивым id
    '#trailer-promo-block', '#today-in-cinema-block', '#editors-choice-block', '#media-preview-block',
    // --- страница фильма: кнопки «Смотреть»/«Буду смотреть», подписка Плюс, HD-таблица (дорожки/субтитры/качество), шаринг/«Нашли ошибку», «Друзья»
    `[data-tid="bda26fa2"]${NC}`, `[data-tid="14985c6b"]${NC}`, `[class*="styles_watchOnlineBlock__"]${NC}`, '[class*="styles_hdMetaTableContainer__"]',
    '[class*="styles_subscriptionOffer__"]', '[class*="styles_userControlsContainer__"]', '[class*="styles_socialControlsContainer__"]',
    // --- «Саундтреки»: виджет Яндекс Музыки (чужой iframe, внутри белый — перекрасить нельзя); сам iframe, без обёрток
    'iframe[src*="music.yandex"]',
    // --- ссылки-промо Плюса и ТВ
    'a[href*="/special/smarttv_instruction"]',
  ];
  // Правила только для главной страницы (html.kt-home): там блоки соседствуют с промо и опознаются по соседям/ссылкам
  const HIDE_HOME = [
    '[data-tid="90689bfb"]', '[data-tid="940b8599"]',
    '#trailer-promo-block + *', '#today-in-cinema-block + *', '#editors-choice-block + *', '#media-preview-block + *',
    '[data-tid="517927c6"]:has(a[href*="hd.kinopoisk.ru"])', '[data-tid="517927c6"]:has(a[href*="/special/smarttv"])',
    '[data-tid="517927c6"]:has(a[href*="movies-in-cinema"])', '[data-tid="517927c6"]:has(a[href*="plus.yandex"])',
  ];
  const cleanStyle = document.createElement('style');
  cleanStyle.id = 'kt-clean-css';
  cleanStyle.textContent = HIDE.map((x) => `${H} ${x}`).join(',\n') + ' { display: none !important; }\n'
    + HIDE_HOME.map((x) => `${H}.kt-home ${x}`).join(',\n') + ' { display: none !important; }\n';
  (document.head || DOC).append(baseStyle, palStyle, cleanStyle);

  function setTheme(animate) {
    const T = theme();
    if (animate) {
      DOC.classList.add('kt-anim');
      setTimeout(() => DOC.classList.remove('kt-anim'), 350);
    }
    DOC.classList.toggle('kt-dark', T === 'dark');
    DOC.classList.toggle('kt-light', T === 'light');
    DOC.classList.toggle('kt-clean', clean);
    DOC.classList.toggle('kt-home', location.pathname === '/');
    DOC.setAttribute('data-kt', 'l');   // страница по умолчанию — «светлая» (белый холст)
    updateButton();
  }

  function buildPalette() {
    paletteDirty = false;
    const names = [];
    const defs = { 'dark|l': {}, 'dark|d': {}, 'light|l': {}, 'light|d': {} };
    for (const t of usedTokens) {
      const [cls, key] = t.split('|');
      const [r, g, b, a] = fromKey(key);
      const name = `--kt-${cls}-${key}`;
      names.push(name);
      for (const T of ['dark', 'light']) {
        for (const R of ['l', 'd']) {
          const o = mapColor(T, R, cls, r, g, b, a);
          if (o) defs[T + '|' + R][name] = cssRgba(o);
        }
      }
    }
    // переменные наследуются: там, где цвет не меняется, их надо явно сбросить,
    // иначе внутрь «тёмной» поверхности протечёт палитра внешней «светлой»
    if (usesPI) {
      names.push('--kt-pi-d', '--kt-pi-l');
      defs['dark|l']['--kt-pi-d'] = 'invert(1)';
      defs['light|d']['--kt-pi-l'] = 'invert(1)';
    }
    if (usesInv) {
      names.push('--kt-inv');
      defs['dark|l']['--kt-inv'] = 'none';
      defs['light|d']['--kt-inv'] = 'none';
    }
    let css = '';
    for (const T of ['dark', 'light']) {
      for (const R of ['l', 'd']) {
        const d = defs[T + '|' + R];
        const body = names.map((n) => `${n}:${d[n] || 'initial'}`).join(';');
        if (!body) continue;
        const pre = `html.kt-${T}:not(.kt-off)`;
        css += `${pre} [data-kt="${R}"],${pre}[data-kt="${R}"]{${body}}\n`;
      }
    }
    if (names.length) css += `html [data-kt="c"],html [data-kt="k"]{${names.map((n) => n + ':initial').join(';')}}\n`;
    palStyle.textContent = css;
  }

  // ======================================================================
  // Таблицы стилей
  // ======================================================================
  let pendingSheets = 0;
  let scanTimer = 0, fullScanNeeded = true;
  const ownNode = (n) => n.id === 'kt-base' || n.id === 'kt-palette' || n.id === 'kt-clean-css' || (n.id && n.id.startsWith('rikilucy7')) || n.hasAttribute('data-kt-copy');

  // Сначала собираем переменные :root со всех таблиц, потом красим (порядок загрузки таблиц случаен)
  const toRewrite = [];
  const foreignQueue = [];   // скачанные таблицы без CORS: { link, url, cs, rv }
  function afterSheet() {
    // пока <body> не начался, не все <link> шапки ещё разобраны: красить рано (переменные :root могут оказаться в следующей таблице)
    if (pendingSheets === 0 && document.body && (toRewrite.length || foreignQueue.length)) {
      while (toRewrite.length) rewriteRules(toRewrite.shift().cssRules);
      // скачанные таблицы красим тоже только когда известны переменные :root из всех таблиц
      while (foreignQueue.length) {
        const f = foreignQueue.shift();
        rewriteRules(f.cs.cssRules);
        const css = Array.from(f.cs.cssRules).map((r) => r.cssText).join('\n');
        cachePut(f.url, { at: Date.now(), css, rv: [...f.rv] });
        installCopy(f.link, css);
      }
    }
    if (document.body && retryRules.size && rootVars.size !== retryRootSize) { retryRootSize = rootVars.size; retryUnresolved(); }
    if (paletteDirty) buildPalette();
    fullScanNeeded = true;
    // пока страница скрыта (kt-pending), каждая лишняя миллисекунда задерживает первую отрисовку
    scheduleScan(DOC.classList.contains('kt-pending') ? 0 : 60);
  }
  let retryRootSize = -1;

  function processSheetInPlace(sheet) {
    try {
      collectRootVars(sheet.cssRules);
      toRewrite.push(sheet);
      return true;
    } catch (e) {
      return false;   // SecurityError — таблица с чужого домена без CORS
    }
  }

  const CACHE_KEY = (u) => 'css3:' + u;   // css3: в копиях css2: были испорчены ссылки внутри svg из data: (их удаляем)
  // Адреса прокси (clstorage.net, им Яндекс раздаёт стили при блокировщике) со временем меняются, а копии большие
  // (до 1,5 МБ) и Violentmonkey передаёт все значения в скрипт на каждой странице: держим только свежие.
  // На одной старой странице бывает 12 чужих таблиц, на разных типах страниц около 18: предел с запасом.
  const CACHE_MAX = 6e6, CACHE_COUNT = 40, CACHE_AGE = 14 * 864e5;
  function cachePut(url, value) {
    GM_setValue(CACHE_KEY(url), value);
    let size = 0, n = 0;
    GM_listValues().filter((k) => k.startsWith('css2:')).forEach((k) => GM_deleteValue(k));
    GM_listValues().filter((k) => k.startsWith('css3:'))
      .map((k) => { const v = GM_getValue(k); return { k, at: (v && v.at) || 0, size: (v && v.css && v.css.length) || 0 }; })
      .sort((a, b) => b.at - a.at)
      .forEach((e) => {
        if (Date.now() - e.at > CACHE_AGE) { GM_deleteValue(e.k); return; }
        size += e.size;
        if (++n > 1 && (size > CACHE_MAX || n > CACHE_COUNT)) GM_deleteValue(e.k);
      });
  }
  // url(…) разбираем целиком, вместе с кавычками: внутри data:-картинок свои url(%23id), трогать их нельзя
  const absolutizeUrls = (text, base) =>
    text.replace(/url\(\s*(?:"((?:\\[\s\S]|[^"\\])*)"|'((?:\\[\s\S]|[^'\\])*)'|([^)'"\s]+))\s*\)/gi, (m, d, q, bare) => {
      const u = d !== undefined ? d : q !== undefined ? q : bare;
      if (!u || /^(data:|https?:|\/\/|#|%23)/i.test(u)) return m;
      try { return `url("${new URL(u, base).href}")`; } catch (e) { return m; }
    });

  function parseForeign(text, href) {
    const cs = new CSSStyleSheet();
    cs.replaceSync(absolutizeUrls(text, href));
    const rv = new Map();
    collectRootVars(cs.cssRules, rv);
    for (const [k, v] of rv) rootVars.set(k, v);
    return { cs, rv };
  }
  // для фонового обновления кэша: к этому моменту переменные всех таблиц уже известны
  function processCssText(text, href) {
    const { cs, rv } = parseForeign(text, href);
    rewriteRules(cs.cssRules);
    return { css: Array.from(cs.cssRules).map((r) => r.cssText).join('\n'), rv: [...rv] };
  }

  function installCopy(link, css) {
    const st = document.createElement('style');
    st.setAttribute('data-kt-copy', '');
    st.textContent = css;
    link.after(st);
    link.disabled = true;
    return st;
  }

  // при блокировщике Яндекс отдаёт стили через этот прокси (без CORS)
  const PROXY = 'https://kinopoisk-ru.clstorage.net/';
  // Violentmonkey 2.50.0 не сверяет @connect после переадресации, поэтому конечный адрес проверяем сами
  const trustedFinal = (u) => /^https:\/\/([a-z0-9.-]+\.)?(yastatic\.net|yandex\.net|kinopoisk\.ru)\//.test(u || '') || String(u || '').startsWith(PROXY);
  // только настоящая таблица стилей: страница проверки Яндекса с кодом 200 не должна лечь в кэш
  const isCss = (r) => r.status >= 200 && r.status < 300 && trustedFinal(r.finalUrl) && /^content-type:\s*text\/css/im.test(r.responseHeaders);
  // base — конечный адрес после переадресации: от него разворачиваются относительные url()
  function request(url, anonymous) {
    return new Promise((resolve, reject) => {
      rikiXhr({
        method: 'GET', url, anonymous,
        onload: (r) => (isCss(r) ? resolve({ text: r.responseText, base: r.finalUrl }) : reject(new Error('http ' + r.status))),
        onerror: () => reject(new Error('net')),
        ontimeout: () => reject(new Error('timeout')),
      });
    });
  }
  // cookie стилям обычно не нужны; если без них не отдали (прокси это может), один раз повторяем обычным запросом
  const fetchText = (url) => request(url, true).catch(() => request(url, false));

  // из готовой (кэшированной) копии вспоминаем, какие переменные палитры в ней используются
  function restoreTokens(css) {
    const re = /var\(--kt-([fb])-([0-9a-f]{8})/g;
    let m;
    while ((m = re.exec(css))) usedTokens.add(m[1] + '|' + m[2]);
    if (css.indexOf('--kt-pi-') >= 0) usesPI = true;
    if (css.indexOf('--kt-inv') >= 0) usesInv = true;
    paletteDirty = true;
  }

  // таблица без CORS: скачиваем, красим (когда загрузятся все таблицы), подключаем копией и кладём в кэш
  function handleForeignLink(link) {
    link.__ktForeign = true;
    const url = link.href;
    const cached = GM_getValue(CACHE_KEY(url));
    if (cached && cached.css) {
      restoreTokens(cached.css);   // без этого палитра не знает цветов из кэшированной копии и страница остаётся светлой
      if (cached.rv) for (const [k, v] of cached.rv) rootVars.set(k, v);
      const st = installCopy(link, cached.css);
      afterSheet();
      // у кэша один суточный срок — потом тихо обновим
      if (Date.now() - cached.at > 864e5) refresh(link, url, st);
      return;
    }
    pendingSheets++;
    link.disabled = true;   // на время загрузки, чтобы не мигала нестилизованная копия
    fetchText(url).then(({ text, base }) => {
      const { cs, rv } = parseForeign(text, base);
      foreignQueue.push({ link, url, cs, rv });
    }).catch(() => { link.disabled = false; }).finally(() => { pendingSheets--; afterSheet(); });
  }
  function refresh(link, url, st) {
    fetchText(url).then(({ text, base }) => {
      const { css, rv } = processCssText(text, base);
      cachePut(url, { at: Date.now(), css, rv });
      if (st.isConnected && st.textContent !== css) { st.textContent = css; afterSheet(); }
    }).catch(() => {});
  }

  function handleLink(link) {
    if (!link.href || !/stylesheet/i.test(link.rel) || ownNode(link)) return;
    if (link.__kt) {
      // Next.js при смене страницы переставляет <link>/<style>: браузер создаёт новую таблицу из исходного текста,
      // и наши правки (var(--kt-…)) пропадают. Узнаём по смене объекта таблицы и красим заново.
      if (link.__ktForeign) return;
      if (link.sheet && link.sheet !== link.__ktSheet) { if (!processSheetInPlace(link.sheet)) return; link.__ktSheet = link.sheet; afterSheet(); }
      else if (!link.sheet && !link.__ktWait) {
        link.__ktWait = true;
        link.addEventListener('load', () => {
          link.__ktWait = false;
          if (link.sheet && link.sheet !== link.__ktSheet && processSheetInPlace(link.sheet)) { link.__ktSheet = link.sheet; afterSheet(); }
        }, { once: true });
      }
      return;
    }
    link.__kt = true;
    let cross = true;
    try { cross = new URL(link.href).origin !== location.origin; } catch (e) { return; }
    if (cross && link.crossOrigin === null) { handleForeignLink(link); return; }
    // своя таблица или чужая с CORS: правим правила на месте, когда загрузится
    const finish = () => {
      if (link.sheet && !processSheetInPlace(link.sheet)) handleForeignLink(link);   // CORS не сработал
      else link.__ktSheet = link.sheet;
      afterSheet();
    };
    if (link.sheet) { finish(); return; }
    pendingSheets++;
    // таблица, которая так и не сообщила о загрузке (alternate, расширение/блокировщик), не должна навсегда останавливать тему
    let settled = false;
    const release1 = () => { if (!settled) { settled = true; clearTimeout(guard); pendingSheets--; } };
    const guard = setTimeout(() => { release1(); afterSheet(); }, 5000);
    link.addEventListener('load', () => { release1(); finish(); }, { once: true });   // опоздавшая таблица всё равно будет обработана
    link.addEventListener('error', () => { release1(); afterSheet(); }, { once: true });
  }

  function handleStyle(st, force) {
    if (ownNode(st)) return;
    // та же <style>, но таблица уже другая (элемент переставили при смене страницы) — красим заново
    if (st.__kt && !force && (!st.sheet || st.sheet === st.__ktSheet)) return;
    st.__kt = true;
    const run = () => { if (st.sheet && (force || st.sheet !== st.__ktSheet) && processSheetInPlace(st.sheet)) { st.__ktSheet = st.sheet; afterSheet(); } };
    if (st.sheet) run(); else queueMicrotask(run);
  }

  // ======================================================================
  // Поверхности: определяем, где сайт нарисовал светлое / тёмное / цветное
  // ======================================================================
  const SKIP = new Set(['SCRIPT', 'STYLE', 'LINK', 'META', 'NOSCRIPT', 'HEAD', 'TITLE', 'BR', 'IMG', 'VIDEO', 'CANVAS', 'PICTURE', 'IFRAME', 'SOURCE', 'TRACK']);
  const colorInfo = (rgba) => {
    const [L, A, B] = toOK(rgba[0], rgba[1], rgba[2]);
    return { L, C: Math.hypot(A, B) };
  };
  // l / d / c для непрозрачного цвета
  function natureOf(rgba) {
    const { L, C } = colorInfo(rgba);
    if (C >= 0.09) return L < 0.12 ? 'd' : 'c';           // насыщенный (жёлтая кнопка, оранжевая) — всегда цветное
    if (C >= 0.05) return L > 0.86 ? 'l' : L < 0.15 ? 'd' : 'c';
    if (L >= 0.7) return 'l';
    if (L <= 0.42) return 'd';
    return 'c';   // средние серые (плашки рейтингов и т. п.) одинаково годятся на любом фоне
  }
  const FLAG_BG = /\/images\/flags\//;   // флаг страны за блоком наград: картинка с прозрачным краем, текст поверх следует странице
  const LEGACY_FLAT = /\/(bg-chapter\.jpg|block_right\.jpg|block_right_more\.gif|randomMovieDescrBg\.png)/;
  const GRAD_RE = /(?:rgba?|hsla?)\([^()]*\)/gi;
  // Тип монохромной иконки по цветам внутри SVG: 'd' тёмная, 'l' светлая, '' — цветная/неясно
  const iconCache = new Map();
  function svgIconNature(svgText, noColor) {
    const cols = [];
    const re = /(?:fill|stroke|stop-color|color)\s*[=:]\s*["']?\s*(#[0-9a-f]{3,8}|rgba?\([^)]*\)|white|black|currentcolor|none)/gi;
    let m;
    while ((m = re.exec(svgText))) {
      const t = m[1].toLowerCase();
      if (t === 'none') continue;
      if (t === 'currentcolor') return '';
      const c = parseColor(t);
      if (c && c[3] > 0.3) cols.push(c);
    }
    if (!cols.length) return noColor;
    let sum = 0;
    for (const c of cols) {
      const { L, C } = colorInfo(c);
      if (C >= 0.05) return '';
      sum += L;
    }
    const avg = sum / cols.length;
    return avg < 0.42 ? 'd' : avg > 0.7 ? 'l' : '';
  }
  function dataSvgNature(url) {
    let v = iconCache.get(url);
    if (v !== undefined) return v;
    let text = '';
    try {
      const comma = url.indexOf(',');
      const meta = url.slice(0, comma);
      const body = url.slice(comma + 1);
      text = /;base64/i.test(meta) ? atob(body) : decodeURIComponent(body);
    } catch (e) { text = ''; }
    v = text ? svgIconNature(text, 'd') : '';
    iconCache.set(url, v);
    return v;
  }
  // style="..." и bgcolor="..." не лежат в таблицах стилей — переписываем у элемента
  function rewriteInline(el) {
    const css = el.getAttribute('style');
    if (!css || !QUICK_RE.test(css) || css.indexOf('--kt-') >= 0) return;
    let changed = false;
    const out = splitDecls(css).map((d) => {
      const i = d.indexOf(':');
      if (i < 0) return d;
      const prop = d.slice(0, i).trim().toLowerCase();
      const val = d.slice(i + 1);
      const cls = classify(prop);
      if (!cls || prop.startsWith('--')) return d;
      const nv = rewriteValue(cls, val);
      if (nv === val) return d;
      changed = true;
      return `${prop}:${nv}`;
    });
    if (changed) el.setAttribute('style', out.join(';'));
  }
  function rewriteBgcolorAttr(el, computedBg) {
    const attr = el.getAttribute('bgcolor');
    const a = attr && parseColor(/^[0-9a-f]{6}$/i.test(attr) ? '#' + attr : attr);
    const c = computedBg && parseColor(computedBg);
    if (!a || !c || a[0] !== c[0] || a[1] !== c[1] || a[2] !== c[2] || c[3] < 1) return;   // перебит CSS — не трогаем
    const v = rewriteValue('b', cssRgba(a));
    if (v !== cssRgba(a) && !el.style.backgroundColor) el.style.backgroundColor = v;
  }
  const regionOfEl = (el) => { const a = el.closest('[data-kt]'); return a ? a.getAttribute('data-kt') : 'l'; };

  function collectNodes(root, list, shallow) {
    if (root.nodeType !== 1) return;
    const walk = (el) => {
      const n = el.nodeName;
      if (n === 'IMG') { if (el.src && el.src.startsWith('data:image/svg')) list.push(el); return; }
      if (SKIP.has(n)) return;
      list.push(el);
      if (shallow || n === 'svg' || n === 'SVG') return;
      for (let c = el.firstElementChild; c; c = c.nextElementSibling) walk(c);
    };
    walk(root);
  }

  let bodySeen = false;
  const dirtyRoots = new Set();   // добавленные поддеревья
  const dirtyEls = new Set();     // элементы, у которых сменился class (только они сами)
  // любая ошибка в разметке не должна оставить палитру выключенной (.kt-off) или страницу скрытой
  function scan() {
    try { scanInner(); } catch (e) {
      DOC.classList.remove('kt-off');
      requestAnimationFrame(() => DOC.classList.remove('kt-nt'));
      if (paletteDirty) buildPalette();
      release();
      console.warn('[kinopoisk-theme] scan', e);
    }
  }
  function scanInner() {
    scanTimer = 0;
    if (pendingSheets > 0 || !document.body) return;
    const list = [];
    if (fullScanNeeded) { fullScanNeeded = false; dirtyRoots.clear(); dirtyEls.clear(); collectNodes(document.body, list); }
    else {
      for (const r of dirtyRoots) if (r.isConnected) collectNodes(r, list);
      for (const e of dirtyEls) if (e.isConnected && !list.includes(e)) collectNodes(e, list, true);
      dirtyRoots.clear();
      dirtyEls.clear();
    }
    if (!list.length) { release(); return; }

    // чтение стилей при выключенной палитре — видим «настоящие» цвета сайта
    DOC.classList.add('kt-nt', 'kt-off');
    const info = new Array(list.length);
    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      if (el.nodeName === 'IMG') { info[i] = [el.src && el.src.startsWith('data:image/svg') ? el.src : null, null, null]; continue; }
      const cs = getComputedStyle(el);
      info[i] = [null, cs.backgroundColor, cs.backgroundImage, el.nodeName.toLowerCase() === 'svg' ? cs.fill : '', el.nodeName.toLowerCase() === 'svg' ? cs.stroke : ''];
    }
    DOC.classList.remove('kt-off');
    getComputedStyle(DOC).color;   // применить возврат палитры, пока переходы ещё выключены
    requestAnimationFrame(() => requestAnimationFrame(() => DOC.classList.remove('kt-nt')));

    // крупные картинки/видео: поверх них текст и плашки не должны перекрашиваться
    const vw = innerWidth;
    const medias = [];
    // карусели (overflow: hidden/auto) держат невидимые за краем постеры; их прямоугольник не должен считаться перекрытием
    const clipCache = new Map();
    const visRect = (el, r) => {
      let L = r.left, T = r.top, R = r.right, Bm = r.bottom;
      for (let a = el.parentElement; a && a !== document.body && a !== DOC; a = a.parentElement) {
        let c = clipCache.get(a);
        if (c === undefined) {
          const cs = getComputedStyle(a);
          c = /(hidden|clip|auto|scroll)/.test(cs.overflowX + cs.overflowY) ? a.getBoundingClientRect() : null;
          clipCache.set(a, c);
        }
        if (c) { L = Math.max(L, c.left); T = Math.max(T, c.top); R = Math.min(R, c.right); Bm = Math.min(Bm, c.bottom); }
      }
      return { left: L, top: T, right: Math.max(L, R), bottom: Math.max(T, Bm), width: Math.max(0, R - L), height: Math.max(0, Bm - T) };
    };
    for (const m of document.querySelectorAll('img,video,canvas')) {
      if (m.nodeName === 'IMG' && m.src.startsWith('data:')) continue;
      const r0 = m.getBoundingClientRect();
      if (r0.width * r0.height < 15000) continue;
      const r = visRect(m, r0);
      if (r.width * r.height >= 15000) medias.push({ el: m, r, dim: false });
    }
    for (let i = 0; i < list.length; i++) {   // фото в виде background-image тоже считаем картинкой
      const bi = info[i][2];
      if (bi && bi.includes('url(') && !/url\("?data:/.test(bi) && !LEGACY_FLAT.test(bi) && !FLAG_BG.test(bi)) {
        const r0 = list[i].getBoundingClientRect();
        if (r0.width * r0.height < 15000) continue;
        const r = visRect(list[i], r0);
        if (r.width * r.height >= 15000) medias.push({ el: list[i], r, dim: false });
      }
    }
    const overlaps = (er) => {
      const ea = er.width * er.height;
      if (ea <= 0) return null;
      for (const m of medias) {
        if (m.dim) continue;
        const w = Math.min(er.right, m.r.right) - Math.max(er.left, m.r.left);
        const h = Math.min(er.bottom, m.r.bottom) - Math.max(er.top, m.r.top);
        if (w > 0 && h > 0 && (w * h) / ea >= 0.5) return m;
      }
      return null;
    };
    const hasOwnText = (el) => {
      for (let n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && n.nodeValue.trim()) return true;
      return false;
    };

    // проход 1: что это за элемент (иконка / поверхность какого рода)
    const kinds = new Array(list.length).fill('');
    const trans = new Array(list.length).fill(false);
    const icos = new Array(list.length).fill('');
    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      const [imgSrc, bg, bi] = info[i];
      const nodeName = el.nodeName.toLowerCase();
      if (el.hasAttribute('style')) rewriteInline(el);
      if (el.hasAttribute('bgcolor')) rewriteBgcolorAttr(el, bg);
      let ico = '';
      if (imgSrc) ico = dataSvgNature(imgSrc);
      else if (nodeName === 'svg') {
        let t = el.hasAttribute('fill') ? `fill=${el.getAttribute('fill')};` : '';
        for (const n of el.querySelectorAll('[fill],[stroke]')) t += `fill=${n.getAttribute('fill') || 'none'};stroke=${n.getAttribute('stroke') || 'none'};`;
        ico = svgIconNature(t, null);
        if (ico === null) {
          // цвета в атрибутах не заданы — красит CSS или действует чёрный по умолчанию: смотрим на вычисленный fill/stroke
          const f = info[i][3], st = info[i][4];
          const c = parseColor(f && f !== 'none' ? f : (st && st !== 'none' ? st : ''));
          ico = '';
          if (c && c[3] > 0.3) {
            const ci = colorInfo(c);
            if (ci.C < 0.05) ico = ci.L < 0.42 ? 'd' : ci.L > 0.7 ? 'l' : '';
          }
        }
      } else if (bi && bi.startsWith('url("data:image/svg')) {
        const mm = /^url\("(data:image\/svg.*?)"\)/s.exec(bi.replace(/\\"/g, "'"));
        if (mm) ico = dataSvgNature(mm[1]);
      }
      icos[i] = ico;
      if (nodeName === 'svg' || imgSrc || (!bg && !bi)) continue;

      let kind = '';
      if (bi && bi !== 'none') {
        if (/url\(/.test(bi)) {
          if (/url\("?data:image\/svg/.test(bi) || FLAG_BG.test(bi)) kind = '';
          else if (LEGACY_FLAT.test(bi)) {
            // растровые светлые полосы старого дизайна (шапки блоков, «К описанию фильма»): в тёмной теме заливаем плоским цветом
            el.setAttribute('data-kt-flat', '');
            kind = '';
          } else {
            // маленький растровый значок на фоне (смайлики рецензий и т. п.) поверхность не делает: текст на нём следует странице
            const r = el.getBoundingClientRect();
            kind = r.width * r.height < 15000 ? '' : 'c';   // фото/постер как фон -> цветное
          }
        } else if (/gradient/.test(bi)) {
          const cols = (bi.match(GRAD_RE) || []).map(parseColor).filter(Boolean);
          if (cols.length && cols.every((c) => c[3] >= 0.85)) {
            let anyC = false, sumL = 0;
            for (const c of cols) { const ci = colorInfo(c); sumL += ci.L; if (ci.C >= 0.08 && ci.L > 0.15 && ci.L < 0.86) anyC = true; }
            kind = anyC ? 'c' : natureOf(fromOK(sumL / cols.length, 0, 0));
          } else if (cols.length) trans[i] = true;
        }
      }
      if (!kind && bg) {
        const c = parseColor(bg);
        if (c && c[3] >= 0.85) kind = natureOf(c);
        else if (c && c[3] > 0.04) trans[i] = true;
      }
      kinds[i] = kind;
    }

    // проход 2: полноширинные тёмные поверхности (герой страницы фильма) — подложку-видео приглушаем в светлой теме
    for (let i = 0; i < list.length; i++) {
      if (kinds[i] !== 'd') continue;
      const el = list[i];
      if (el.getBoundingClientRect().width < vw * 0.9) continue;
      for (const m of medias) if (!m.dim && m.r.width >= vw * 0.5 && el.contains(m.el)) { m.dim = true; m.el.setAttribute('data-kt-dim', ''); }
    }

    // проход 3: расставляем области
    for (let i = 0; i < list.length; i++) {
      const el = list[i];
      const nodeName = el.nodeName.toLowerCase();
      const ico = icos[i];
      if (ico) el.setAttribute('data-kt-ico', ico); else el.removeAttribute('data-kt-ico');
      const parentRegion = el.parentElement ? regionOfEl(el.parentElement) : 'l';
      const setKind = (k) => {
        if (k && k !== parentRegion) el.setAttribute('data-kt', k);
        else if (el.hasAttribute('data-kt')) el.removeAttribute('data-kt');
      };
      const bare = nodeName === 'svg' || nodeName === 'img' || (!info[i][1] && !info[i][2]);
      if (bare) { if (ico) el.setAttribute('data-kt-reg', regionOfEl(el)); continue; }
      if (parentRegion === 'k') { setKind(''); if (ico) el.setAttribute('data-kt-reg', 'k'); continue; }   // внутри «как есть» ничего не меняем

      let kind = kinds[i];
      if (el.classList.contains('gdpr-popup-v3-main')) kind = 'k';   // плашка cookies у Яндекса — всегда как есть
      else if (kind === 'l' || kind === 'd') {
        // поверхность с крупной картинкой внутри (баннер, карточка-промо) — «как есть»
        const er = el.getBoundingClientRect();
        if (er.width < vw * 0.9) {
          const area = Math.max(1, er.width * er.height);
          for (const m of medias) {
            if (m.el !== el && el.contains(m.el) && (m.r.width * m.r.height) / area >= 0.4) { kind = 'k'; break; }
          }
        }
      } else if (!kind && (trans[i] || hasOwnText(el)) && medias.length) {
        // текст/плашка поверх картинки (кроме приглушённой подложки героя)
        const er = el.getBoundingClientRect();
        const m = overlaps(er);
        if (m && !el.contains(m.el)) kind = 'k';
      }
      setKind(kind);
      if (ico) el.setAttribute('data-kt-reg', regionOfEl(el));
    }
    if (paletteDirty) buildPalette();
    release();
  }

  function release() {
    if (pendingSheets === 0 && document.readyState !== 'loading') DOC.classList.remove('kt-pending');
  }
  function scheduleScan(delay = 60) {
    if (scanTimer) return;
    scanTimer = setTimeout(scan, delay);
  }

  // ======================================================================
  // Наблюдатель за DOM
  // ======================================================================
  const handleNodes = (nodes) => {
    for (const n of nodes) {
      if (n.nodeType !== 1) continue;
      if (n.nodeName === 'LINK') handleLink(n);
      else if (n.nodeName === 'STYLE') handleStyle(n);
      else {
        dirtyRoots.add(n);
        if (n.nodeName === 'VIDEO' || n.nodeName === 'CANVAS' || (n.querySelector && n.querySelector('video,canvas'))) fullScanNeeded = true;
        if (n.querySelectorAll) {
          n.querySelectorAll('link[rel~="stylesheet"]').forEach(handleLink);
          n.querySelectorAll('style').forEach(handleStyle);
        }
      }
    }
  };
  new MutationObserver((muts) => {
    let any = false;
    for (const m of muts) {
      if (m.type === 'childList') {
        if (m.target.nodeName === 'STYLE') handleStyle(m.target, true);   // текст <style> дописали — таблица пересоздалась
        if (m.addedNodes.length) { handleNodes(m.addedNodes); any = true; }
      } else if (m.type === 'attributes' && m.target !== DOC && m.target.nodeType === 1) {
        dirtyEls.add(m.target); any = true;
      }
    }
    if (any) scheduleScan();
    if (!bodySeen && document.body) { bodySeen = true; afterSheet(); }
    keepOurNodes();
    checkRoute();
    mountButton();
  }).observe(DOC, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });

  // Next.js при смене страницы может вычистить чужие узлы из <head>: наши стили должны остаться
  function keepOurNodes() {
    const head = document.head;
    if (!head) return;
    for (const st of [baseStyle, palStyle, cleanStyle]) if (!st.isConnected) head.append(st);
  }
  // переход между страницами без перезагрузки (Next.js): пересчитываем «главная ли страница» и полностью пересканируем
  let lastPath = location.pathname + location.search;
  function checkRoute() {
    const now = location.pathname + location.search;
    if (now === lastPath) return;
    lastPath = now;
    DOC.classList.toggle('kt-home', location.pathname === '/');
    document.querySelectorAll('link[rel~="stylesheet"]').forEach(handleLink);
    document.querySelectorAll('style').forEach((st) => handleStyle(st));
    fullScanNeeded = true;
    scheduleScan(120);
    setTimeout(() => { fullScanNeeded = true; scheduleScan(0); }, 1200);   // контент нового маршрута подгружается с задержкой
  }
  addEventListener('popstate', checkRoute);
  addEventListener('hashchange', checkRoute);
  // Navigation API ловит и pushState Next.js; опрос раз в 400 мс нужен только в браузерах без неё
  if (window.navigation && typeof navigation.addEventListener === 'function') navigation.addEventListener('currententrychange', checkRoute);
  else setInterval(checkRoute, 400);

  // уже имеющиеся (на случай запуска позже document-start)
  document.querySelectorAll('link[rel~="stylesheet"]').forEach(handleLink);
  document.querySelectorAll('style').forEach(handleStyle);

  // ======================================================================
  // Кнопка в шапке
  // ======================================================================
  const ICONS = {
    auto: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="8.5"/><path d="M12 3.5v17a8.5 8.5 0 0 0 0-17z" fill="currentColor" stroke="none"/></svg>',
    dark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 14.2A8.2 8.2 0 0 1 9.8 4a8.3 8.3 0 1 0 10.2 10.2z"/></svg>',
    light: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.8v2.4M12 18.8v2.4M2.8 12h2.4M18.8 12h2.4M5.5 5.5l1.7 1.7M16.8 16.8l1.7 1.7M5.5 18.5l1.7-1.7M16.8 7.2l1.7-1.7"/></svg>',
  };
  let btn = null;
  function updateButton() {
    if (!btn) return;
    btn.innerHTML = ICONS[mode];
    btn.title = LABELS[mode] + ' (нажмите, чтобы сменить)';
    btn.setAttribute('aria-label', LABELS[mode]);
  }
  function setMode(m) {
    mode = m;
    GM_setValue('mode', mode);
    setTheme(true);
  }
  // Кнопка живёт в углу, вне корня React (#__next): гидратации не мешает. Вешаем её после загрузки.
  let loadedAt = 0;
  function mountButton() {
    if (!document.body || !loadedAt || btn && btn.isConnected) return;
    if (!btn) {
      btn = document.createElement('button');
      btn.id = 'kt-toggle';
      btn.type = 'button';
      btn.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]);
      });
      updateButton();
    }
    document.body.append(btn);
    mountTop();
  }

  // «наверх»: показывается после прокрутки на экран, плавно возвращает к началу
  let topBtn = null, topTick = 0;
  function updateTop() {
    topTick = 0;
    if (topBtn) topBtn.classList.toggle('kt-show', scrollY > innerHeight * 0.9);
    updateAway();
  }
  // кнопки уходят, если в их углу сейчас виден плеер (video/iframe трейлера); полноэкранный режим их и так скрывает
  function updateAway() {
    if (!btn || !topBtn) return;
    const zone = { l: innerWidth - 14 - 36 - 12, t: innerHeight - 60 - 36 - 12, r: innerWidth, b: innerHeight };
    let hit = false;
    for (const m of document.querySelectorAll('video,iframe')) {
      const r = m.getBoundingClientRect();
      if (r.width * r.height < 15000) continue;
      const cs = getComputedStyle(m);
      if (cs.display === 'none' || cs.visibility === 'hidden' || +cs.opacity === 0) continue;
      if (r.left < zone.r && r.right > zone.l && r.top < zone.b && r.bottom > zone.t) { hit = true; break; }
    }
    btn.classList.toggle('kt-away', hit);
    topBtn.classList.toggle('kt-away', hit);
  }
  function mountTop() {
    if (topBtn && topBtn.isConnected) return;
    if (!topBtn) {
      topBtn = document.createElement('button');
      topBtn.id = 'kt-top';
      topBtn.type = 'button';
      topBtn.title = 'Наверх';
      topBtn.setAttribute('aria-label', 'Наверх');
      topBtn.innerHTML = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 19V5M5.5 11.5L12 5l6.5 6.5"/></svg>';
      topBtn.addEventListener('click', (e) => {
        e.preventDefault(); e.stopPropagation();
        scrollTo({ top: 0, behavior: 'smooth' });
      });
      addEventListener('scroll', () => { if (!topTick) topTick = requestAnimationFrame(updateTop); }, { passive: true });
      addEventListener('resize', () => { if (!topTick) topTick = requestAnimationFrame(updateTop); });
      setInterval(() => { if (!document.hidden) updateAway(); }, 1200);   // плеер может появиться и без прокрутки
    }
    document.body.append(topBtn);
    updateTop();
  }

  R.on('mode', (m) => { if (m !== mode) { mode = m; setTheme(true); } });
  R.on('clean', (v) => { if (v !== clean) { clean = v; try { localStorage.setItem('kt-clean', clean ? '1' : '0'); } catch (e) { /* ignore */ } DOC.classList.toggle('kt-clean', clean); } });
  GM_registerMenuCommand('Тема: тёмная', () => setMode('dark'));
  GM_registerMenuCommand('Тема: светлая', () => setMode('light'));
  GM_registerMenuCommand('Убрать лишнее: вкл/выкл', () => {
    clean = !clean;
    GM_setValue('clean', clean);
    try { localStorage.setItem('kt-clean', clean ? '1' : '0'); } catch (e) { /* ignore */ }
    DOC.classList.toggle('kt-clean', clean);
  });
  sysDark.addEventListener('change', () => { if (mode === 'auto') setTheme(true); });

  // ======================================================================
  // Старт
  // ======================================================================
  DOC.classList.add('kt-pending');
  setTheme(false);
  document.addEventListener('DOMContentLoaded', () => {
    DOC.classList.toggle('kt-legacy', !!document.querySelector('#block_right_wrapper, .shadow-restyle, #block_left_pad'));   // старый движок
    afterSheet();
    fullScanNeeded = true;
    scheduleScan(0);
    mountButton();
    setTimeout(() => { DOC.classList.remove('kt-pending'); }, 2000);   // страховка
  });
  window.addEventListener('load', () => {
    loadedAt = Date.now();
    fullScanNeeded = true;
    scheduleScan(0);
    mountButton();
  });
  }
})();
};

// ---------------------------------------------------------------------- модуль: speed
MODULES.speed = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
/*
 * Что и почему
 * ------------
 * uBlock Origin Lite уже режет рекламу и известные трекеры. Остаётся то, что он не знает или не должен трогать:
 *
 *  1. «Лишнее» (вкл по умолчанию, меню «Не грузить лишнее»):
 *     - счётчики кликов yandex.ru/clck/click (десятки пингов), логи плеера log.strm,
 *       обновлялка браузера, iframe tag-manager;
 *     - Яндекс Плюс (payment-widget, offers, events): блок спрятан скриптом «Kinopoisk: темы» («Убрать лишнее»),
 *       а запросы идут; отключается, если «Убрать лишнее» выключено (тема кладёт это в localStorage `kt-clean`);
 *     - промо-трейлер главной (iframe widgets.kinopoisk.ru/discovery/trailer): тоже спрятан темой.
 *     Запрос получает такую же ошибку, как от блокировщика (fetch отклоняется, у скрипта/картинки/iframe — error).
 *
 *  2. Видеоплеер по требованию (вкл по умолчанию, меню «Плеер по требованию»): на главной и на странице фильма/сериала
 *     Кинопоиск сразу грузит Яндекс-плеер (~700 КБ скриптов, воркер, свой HLS) ради фонового видео героя.
 *     Скрипты плеера придерживаются до первого нажатия не по ссылке (кнопка, звук, оценка и т. п.);
 *     до этого в герое остаётся постер. Страницы трейлеров и просмотра (/video/ и др.) не затрагиваются.
 *     Выкл: фоновое видео играет как раньше.
 *
 * Перехват: fetch, XMLHttpRequest, sendBeacon, src у script/iframe/img (свойство и setAttribute) в мире страницы.
 * Перезагрузка страницы нужна после смены пунктов меню.
 */
(function () {
  'use strict';
  const W = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;

  let optBlock = GM_getValue('block', true) !== false;
  let optPlayer = GM_getValue('player', true) !== false;
  GM_registerMenuCommand(`Не грузить лишнее: ${optBlock ? 'вкл' : 'выкл'} (нажать = переключить, нужна перезагрузка)`, () => { GM_setValue('block', !optBlock); optBlock = !optBlock; });
  GM_registerMenuCommand(`Плеер по требованию: ${optPlayer ? 'вкл' : 'выкл'} (нажать = переключить, нужна перезагрузка)`, () => { GM_setValue('player', !optPlayer); optPlayer = !optPlayer; });
  if (!optBlock && !optPlayer) return;

  // «Убрать лишнее» в теме выключено — Плюс и промо-трейлер на виду, их не трогаем
  let cleanOn = true;
  try { cleanOn = W.localStorage.getItem('kt-clean') !== '0'; } catch (e) { /* без localStorage считаем, что включено */ }

  // static-mon (мониторинг доступности статики) НЕ блокируем: Яндекс по его провалу решает, что стоит блокировщик,
  // и со второго захода отдаёт всю статику через прокси kinopoisk-ru.clstorage.net без общего кэша (проверено: +2 МБ, FCP вдвое дольше)
  const JUNK = [
    /^https?:\/\/(browser-updater\.yandex\.net|log\.strm\.yandex\.ru)\//i,
    /^https?:\/\/yastatic\.net\/browser-updater\//i,
    /^https?:\/\/yandex\.ru\/clck\/click/i,
    /\/tag-manager\/release\//i,
  ];
  const HIDDEN = [
    /^https?:\/\/(payment-widget\.plus\.kinopoisk\.ru|api\.acquisition-gwe\.plus\.kinopoisk\.ru|api\.events\.plus\.yandex\.net)\//i,
    /^https?:\/\/widgets\.kinopoisk\.ru\/discovery\/trailer\//i,
  ];
  const PLAYER = /^https?:\/\/yastatic\.net\/(yandex-video-player-iframe-api|s3\/kinopoisk-frontend\/ott\/)/i;
  // страницы, где плеер нужен только для фонового видео: карточка фильма/сериала и (если промо спрятано темой) главная
  const lazyPage = () => /^\/(film|series)\/\d+\/?$/.test(W.location.pathname) || (cleanOn && W.location.pathname === '/');

  const abs = (u) => { try { return new URL(String(u), W.location.href).href; } catch (e) { return ''; } };
  // 'block' | 'hold' | ''
  let released = false;
  function classify(url) {
    const u = abs(url);
    if (!u || u.startsWith('data:') || u.startsWith('blob:')) return '';
    if (optBlock) {
      for (const re of JUNK) if (re.test(u)) return 'block';
      if (cleanOn) for (const re of HIDDEN) if (re.test(u)) return 'block';
    }
    if (optPlayer && !released && PLAYER.test(u) && lazyPage()) return 'hold';
    return '';
  }

  // ---------- fetch / XHR / beacon ----------
  const nativeFetch = W.fetch;
  W.fetch = function (input) {
    let u = '';
    try { u = typeof input === 'string' ? input : (input && input.url) || String(input); } catch (e) { /* пусть решит браузер */ }
    if (u && classify(u) === 'block') return Promise.reject(new TypeError('Failed to fetch'));
    return nativeFetch.apply(this, arguments);
  };

  const XP = W.XMLHttpRequest.prototype;
  const xOpen = XP.open, xSend = XP.send;
  const xBlocked = new WeakSet();
  XP.open = function (method, url) {
    try { if (classify(url) === 'block') xBlocked.add(this); else xBlocked.delete(this); } catch (e) { /* ignore */ }
    return xOpen.apply(this, arguments);
  };
  XP.send = function () {
    if (xBlocked.has(this)) {
      const x = this;
      W.setTimeout(() => {
        for (const t of ['error', 'loadend']) x.dispatchEvent(new W.ProgressEvent(t));
      }, 0);
      return undefined;
    }
    return xSend.apply(this, arguments);
  };

  const NP = W.Navigator && W.Navigator.prototype;
  if (NP && NP.sendBeacon) {
    const nb = NP.sendBeacon;
    NP.sendBeacon = function (url) {
      let k = '';
      try { k = classify(url); } catch (e) { /* ignore */ }
      return k === 'block' ? true : nb.apply(this, arguments);
    };
  }

  // ---------- src у script / iframe / img ----------
  const DEAD = 'blob:' + W.location.origin + '/00000000-0000-4000-8000-000000000000';   // мёртвый адрес: загрузка сразу падает с событием error
  const held = [];   // { el, url, apply }
  try { W.__ksSpeed = { held, get released() { return released; } }; } catch (e) { /* ignore */ }
  function intercept(el, url, apply) {
    const k = classify(url);
    if (k === 'block') {
      if (el.nodeName === 'IFRAME') apply('about:blank'); else apply(DEAD);
      return true;
    }
    if (k === 'hold' && el.nodeName === 'SCRIPT') {
      held.push({ el, url: String(url), apply });
      return true;
    }
    return false;
  }
  for (const [ctor, name] of [[W.HTMLScriptElement, 'SCRIPT'], [W.HTMLIFrameElement, 'IFRAME'], [W.HTMLImageElement, 'IMG']]) {
    if (!ctor) continue;
    const d = Object.getOwnPropertyDescriptor(ctor.prototype, 'src');
    if (!d || !d.set) continue;
    Object.defineProperty(ctor.prototype, 'src', {
      configurable: true, enumerable: d.enumerable, get: d.get,
      set(v) {
        const el = this;
        try { if (intercept(el, v, (u) => d.set.call(el, u))) return; } catch (e) { /* ignore */ }
        d.set.call(el, v);
      },
    });
  }
  const nativeSetAttr = W.Element.prototype.setAttribute;
  W.Element.prototype.setAttribute = function (name, value) {
    if (typeof name === 'string' && name.toLowerCase() === 'src') {
      const n = this.nodeName;
      if (n === 'SCRIPT' || n === 'IFRAME' || n === 'IMG') {
        const el = this;
        try { if (intercept(el, value, (u) => nativeSetAttr.call(el, 'src', u))) return; } catch (e) { /* ignore */ }
      }
    }
    return nativeSetAttr.apply(this, arguments);
  };

  // ---------- плеер по требованию ----------
  function release() {
    if (released) return;
    released = true;
    for (const h of held.splice(0)) { try { h.apply(h.url); } catch (e) { /* ignore */ } }
  }
  if (optPlayer) {
    const isNav = (t) => {
      const a = t && t.closest && t.closest('a[href]');
      if (!a) return false;
      if (a.target && a.target !== '_self') return false;
      return abs(a.getAttribute('href')).startsWith(W.location.origin + '/');
    };
    const onUser = (e) => {
      if (released || !e.isTrusted) return;
      const t = e.target;
      if (e.type === 'keydown') {
        if (e.key !== 'Enter' && e.key !== ' ') return;
        if (t && /^(INPUT|TEXTAREA|SELECT)$/.test(t.nodeName)) return;
      }
      if (isNav(t)) return;
      release();
    };
    W.addEventListener('pointerdown', onUser, true);
    W.addEventListener('keydown', onUser, true);
  }
})();
};

// ---------------------------------------------------------------------- модуль: buttons
MODULES.buttons = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';

  const WRAP_ID = 'rikilucy7-watch';

  // ---------- сайты: первый — основной ----------
  const enc = encodeURIComponent;
  const SITES = [
    {
      name: 'Kinopub',
      // год и оригинальное название идут в хеше (#kpy=…&kpo=…): сервер Kinopub его не видит,
      // поиск не меняется; их читает kinopub-search-jump, чтобы выбрать фильм из нескольких
      url: ({ q, year, orig, ru }) => {
        const hash = new URLSearchParams();
        if (year) {
          hash.set('kpy', year);
          if (orig && orig !== ru) hash.set('kpo', orig);
        }
        const h = hash.toString();
        return `https://${R.kinopub()}/item/search?${new URLSearchParams({ query: q })}${h ? '#' + h : ''}`;
      },
    },
    {
      name: 'HDrezka',
      url: ({ q }) => `https://${R.val('rezka.host')}/search/?q=${enc(q)}`,
    },
    {
      name: 'Krasview',
      // поиск «Сериалы и фильмы» (kino); в хеше слэш должен остаться настоящим «/», не %2F.
      // Год и оригинальное название идут параметрами адреса (?kpy=…&kpo=…): хеш целиком читает сам сайт как запрос;
      // их читает krasview-layout, чтобы открыть единственный подходящий фильм сразу
      url: ({ ru, orig, year }) => {
        const has = orig && orig !== ru;
        const qs = new URLSearchParams();
        if (year) { qs.set('kpy', year); if (has) qs.set('kpo', orig); }
        const q = qs.toString();
        return `https://${R.val('krasview.host')}/movie${q ? '?' + q : ''}#search/kino/${has ? `${enc(ru)}%20/%20${enc(orig)}` : enc(ru)}`;
      },
    },
  ].filter((s) => R.val('btn.' + s.name.toLowerCase()));
  if (!SITES.length) return;

  const PLAY_SVG =
    '<svg width="12" height="12" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4.5v15a1 1 0 0 0 1.5.86l12.5-7.5a1 1 0 0 0 0-1.72L8.5 3.64A1 1 0 0 0 7 4.5z"/></svg>';

  const isTitlePage = () => /^\/(film|series)\/\d+\/?$/.test(location.pathname);

  // ---------- год выхода ----------
  const YEAR_MIN = 1880, YEAR_MAX = new Date().getFullYear() + 5;
  const validYear = (y) => (y >= YEAR_MIN && y <= YEAR_MAX ? String(y) : '');
  const pageId = () => (location.pathname.match(/^\/(?:film|series)\/(\d+)/) || [])[1] || '';

  function yearFromLd() {
    const id = pageId();
    const walk = (n, out) => {
      if (Array.isArray(n)) n.forEach(x => walk(x, out));
      else if (n && typeof n === 'object') {
        out.push(n);
        if (n['@graph']) walk(n['@graph'], out);
      }
      return out;
    };
    for (const sc of document.querySelectorAll('script[type="application/ld+json"]')) {
      let data;
      try { data = JSON.parse(sc.textContent); } catch { continue; }
      for (const o of walk(data, [])) {
        // после SPA-перехода старый JSON-LD может остаться — сверяем id в url
        if (o.url && id && !String(o.url).includes('/' + id + '/')) continue;
        for (const k of ['datePublished', 'dateCreated']) {
          const m = typeof o[k] === 'string' && o[k].match(/^\s*(\d{4})/);
          const y = m && validYear(+m[1]);
          if (y) return y;
        }
      }
    }
    return '';
  }

  function yearFromMeta() {
    // og:title: «Тело» (El cuerpo, 2012) / «Игра престолов» (сериал, 2011 – 2019)
    const og = document.querySelector('meta[property="og:title"]')?.content || '';
    const m = og.match(/\(([^()]*)\)\s*$/);
    const y = m && m[1].match(/(?:^|[^\d])((?:19|20)\d\d)(?!\d)/);
    return y ? validYear(+y[1]) : '';
  }

  function yearFromRow() {
    const el = document.querySelector('[data-test-id="year"]');
    const m = el && el.textContent.match(/(?:^|[^\d])((?:19|20)\d\d)(?!\d)/);
    return m ? validYear(+m[1]) : '';
  }

  const getYear = () => yearFromLd() || yearFromMeta() || yearFromRow();

  function getTitles() {
    const h1 = document.querySelector('h1[itemprop="name"]');
    if (!h1) return null;
    const ru = h1.textContent.replace(/\s*\([^)]*\)\s*$/, '').trim();
    const origEl = document.querySelector('[class*="originalTitle"]');
    const orig = origEl ? origEl.textContent.trim() : '';
    const q = orig && orig !== ru ? `${ru} / ${orig}` : ru;
    return { ru, orig, q, h1, year: getYear() };
  }

  // ---------- стили ----------
  function injectCss() {
    if (document.getElementById(WRAP_ID + '-css')) return;
    const css = document.createElement('style');
    css.id = WRAP_ID + '-css';
    css.textContent = `
      #${WRAP_ID} { display:flex; align-items:center; gap:6px; margin:10px 0; width:fit-content; }
      #${WRAP_ID} a {
        display:inline-flex;
        align-items:center;
        gap:5px;
        height:30px;
        padding:0 10px;
        border-radius:20px;
        text-decoration:none;
        white-space:nowrap;
        color:#fff !important;
        font:600 16px/1 system-ui, -apple-system, sans-serif;
        transition:background .2s;
      }

      #${WRAP_ID} .main { background:#ff6b35; color:#111 !important; }
      #${WRAP_ID} .main:hover { background:#e85a25; }

      #${WRAP_ID} .alt { color:#111 !important; }
      #${WRAP_ID} .alt:nth-child(1) { background:#ff8a5c; }
      #${WRAP_ID} .alt:nth-child(1):hover { background:#f57a4a; }
      #${WRAP_ID} .alt:nth-child(2) { background:#ffa883; }
      #${WRAP_ID} .alt:nth-child(2):hover { background:#f59770; }

      #${WRAP_ID} .extra { display:flex; gap:6px; max-width:0; opacity:0; overflow:hidden;
        transform:translateX(-6px); transition:max-width .28s ease, opacity .2s ease, transform .28s ease; }
      #${WRAP_ID}:hover .extra, #${WRAP_ID}:focus-within .extra { max-width:320px; opacity:1; transform:none; }
    `;
    document.head.appendChild(css);
  }

  // ---------- разметка ----------
  function build() {
    const wrap = document.createElement('div');
    wrap.id = WRAP_ID;

    const [main, ...alts] = SITES;

    const a = document.createElement('a');
    a.className = 'main';
    a.dataset.site = 0;
    a.innerHTML = `${PLAY_SVG}<span>${main.name}</span>`;
    wrap.appendChild(a);

    const extra = document.createElement('div');
    extra.className = 'extra';
    alts.forEach((s, i) => {
      const b = document.createElement('a');
      b.className = 'alt';
      b.dataset.site = i + 1;
      b.textContent = s.name;
      extra.appendChild(b);
    });
    wrap.appendChild(extra);

    wrap.querySelectorAll('a').forEach(el => { el.target = '_blank'; el.rel = 'noopener'; });
    return wrap;
  }

  function render() {
    const existing = document.getElementById(WRAP_ID);
    if (!isTitlePage()) { existing?.remove(); return; }

    const t = getTitles();
    if (!t || !t.ru) return;

    injectCss();
    const wrap = existing || build();

    wrap.querySelectorAll('a').forEach(el => {
      const url = SITES[el.dataset.site].url(t);
      if (el.href !== url) el.href = url;
      el.title = url;
    });

    if (wrap.previousElementSibling !== t.h1) t.h1.insertAdjacentElement('afterend', wrap);
  }

  // ---------- SPA ----------
  let scheduled = false;
  new MutationObserver(() => {
    if (scheduled) return;
    scheduled = true;
    requestAnimationFrame(() => { scheduled = false; render(); });
  }).observe(document.body, { childList: true, subtree: true });

  render();
})();
};

// ---------------------------------------------------------------------- запуск
// каждый модуль в своём try/catch; prefix = префикс его ключей в хранилище
function run(name, prefix) {
  const g = R.gm(prefix);
  try { MODULES[name](g.GM_getValue, g.GM_setValue, g.GM_listValues, g.GM_deleteValue, g.GM_addValueChangeListener, g.GM_registerMenuCommand, g.GM_unregisterMenuCommand); } catch (e) { console.error('[' + R.id + ':' + name + ']', e); }
}
function whenReady(f) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(f, 0), { once: true }); else setTimeout(f, 0); }
const TOP = window === window.top;
if (R.val('theme')) run('theme', 'th.');
else if (TOP) { try { localStorage.setItem('kt-clean', '0'); } catch (e) { /* ignore */ } }   // без темы Плюс и промо на виду: их запросы не режем
if (TOP) run('speed', 'sp.');
if (TOP) whenReady(() => run('buttons'));
})();
