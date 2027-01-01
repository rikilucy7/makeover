// ==UserScript==
// @name         YouTube
// @namespace    riki.youtube
// @version      1.3.8
// @description  YouTube: быстрый запуск видео, нужное качество на каждом новом видео, громкость колесом мыши, тема как в системе. По желанию узкое меню слева. Настройки: https://example.com/RikiLucy7
// @author       RikiLucy7
// @homepageURL  https://example.com/RikiLucy7
// @match        https://www.youtube.com/*
// @match        https://example.com/*
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_listValues
// @grant        GM_deleteValue
// @grant        GM_addValueChangeListener
// @grant        GM_registerMenuCommand
// @grant        GM_openInTab
// @grant        GM_addStyle
// @grant        unsafeWindow
// @inject-into  page
// @run-at       document-start
// @updateURL    https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/youtube.user.js
// @downloadURL  https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/youtube.user.js
// ==/UserScript==

/*
 * YouTube = fast-start + wheel-volume + theme-sync + sidebar (собрано tools/build-youtube.py, не править руками).
 * Всё в мире страницы: быстрому старту и громкости нужны методы плеера. Ключи GM: `fs.*`, `ts.*`, `sb.*`.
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
const R = rikiInit(Object.assign({ name: "YouTube", version: "1.3.8" }, {
    id: 'youtube', icon: 'M5 6h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2zM10 9.500v5l4.500-2.500z', order: 8, shared: [],
    sections: [
      { title: 'Видео', items: [
        { key: 'fast', type: 'bool', def: true, label: 'Быстрый старт и качество' },
        { key: 'mode', gm: 'fs.mode', type: 'choice', def: 'on', needs: 'fast', label: 'Ускорение', options: [['on', 'Включено'], ['off', 'Выключено']] },
        { key: 'quality', type: 'choice', def: 'hd1080', needs: 'fast', label: 'Качество нового видео', hint: 'Не выше выбранного. Если поменяли качество сами, скрипт его не трогает.', options: [['hd720', 'До 720p'], ['hd1080', 'До 1080p'], ['hd1440', 'До 1440p'], ['hd2160', 'До 4K'], ['highres', 'Самое высокое'], ['off', 'Решает YouTube']] },
        { key: 'timing', type: 'bool', def: false, needs: 'fast', label: 'Показывать, за сколько запустилось видео' },
        { key: 'wheel', type: 'bool', def: true, label: 'Громкость колесом мыши над видео' },
      ] },
      { title: 'Вид', items: [
        { key: 'theme', gm: 'ts.enabled', type: 'bool', def: true, label: 'Тема как в системе, меняется сразу' },
        { key: 'sidebar', type: 'bool', def: false, label: 'Узкое меню слева', hint: 'Раскрывается, когда наводите курсор. Лишние разделы убраны.' },
        { key: 'pinned', gm: 'sb.pinned', type: 'bool', def: false, needs: 'sidebar', label: 'Держать меню раскрытым', hint: 'Клавиши ⌘B или Ctrl+B.' },
      ] },
    ],
  }));
R.menu();
if (R.off) return;   // выключен на странице настроек: дальше ни стилей, ни слушателей, ни запросов
if (R.page) return;
const MODULES = {};

// ---------------------------------------------------------------------- модуль: fast
MODULES.fast = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';

  // ======================================================================
  // Настройки
  // ======================================================================
  const HOLD_TIMEOUT = 3000;   // рекомендации покажутся максимум через 3 с
  const PREFERRED    = R.val('quality'); // качество нового видео: максимум из доступных, но не выше этого
  const QUALITY_TRY_MS = 5000;   // сколько ждать, пока плеер отдаст список уровней качества

  // ======================================================================
  // Режим: blind (монетка) / on / off
  // ======================================================================
  const MODES = ['on', 'off'];
  let mode = GM_getValue('mode', 'on');
  if (!MODES.includes(mode)) mode = 'on';

  let ACTIVE = false;     // включены ли оптимизации прямо сейчас
  let navActive = false;  // с какими настройками начался текущий переход (для статистики)

  function roll() {
    ACTIVE = mode === 'on' ? true : mode === 'off' ? false : Math.random() < 0.5;
  }
  roll();
  navActive = ACTIVE;

  const isWatch = () => location.pathname === '/watch';
  const isMainVideo = (v) =>
    v instanceof HTMLVideoElement &&
    v.classList.contains('html5-main-video') &&
    !v.closest('ytd-video-preview, #inline-preview-player');

  // ======================================================================
  // CSS
  // ======================================================================
  const style = document.createElement('style');
  style.textContent = `
    html.yfs-hold ytd-watch-flexy #related { display: none !important; }
    ytd-watch-flexy #related { animation: yfs-in .3s ease; }
    @keyframes yfs-in { from { opacity: 0; } to { opacity: 1; } }
  `;
  document.documentElement.appendChild(style);

  // ======================================================================
  // [A] Телеметрия → фейковый 204, в сеть не идём
  // ======================================================================
  // НЕ трогаем /api/stats/watchtime и /api/stats/playback — история и «продолжить просмотр»
  const BLOCK = ['/api/stats/qoe', '/ptracking', '/youtubei/v1/log_event', '/generate_204', '/csi_204'];
  let blocked = 0;

  const isJunk = (url) => {
    try {
      const p = new URL(url, location.href).pathname;
      return BLOCK.some(b => p.startsWith(b));
    } catch { return false; }
  };

  const origFetch = window.fetch;
  window.fetch = function (input, init) {
    if (ACTIVE) {
      const url = input instanceof Request ? input.url : String(input);
      if (isJunk(url)) { blocked++; return Promise.resolve(new Response(null, { status: 204 })); }
    }
    return origFetch.apply(this, arguments);
  };

  if (navigator.sendBeacon) {
    const origBeacon = navigator.sendBeacon.bind(navigator);
    navigator.sendBeacon = function (url, data) {
      if (ACTIVE && isJunk(url)) { blocked++; return true; }
      return origBeacon(url, data);
    };
  }

  // ======================================================================
  // [B] Рекомендации справа — только после первого кадра
  // ======================================================================
  let holdTimer = null;

  function hold() {
    document.documentElement.classList.add('yfs-hold');
    clearTimeout(holdTimer);
    holdTimer = setTimeout(release, HOLD_TIMEOUT);
  }

  function release() {
    clearTimeout(holdTimer);
    document.documentElement.classList.remove('yfs-hold');
  }

  if (isWatch() && navActive) hold();

  // ======================================================================
  // [1] Переход на нажатии кнопки мыши, а не на отпускании (~100 мс)
  // ======================================================================
  let lastDown = -1e9;
  let suppressClickUntil = 0;

  document.addEventListener('mousedown', (e) => {
    if (e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
    const a = e.target.closest && e.target.closest('a[href*="/watch?"]');
    if (!a) return;
    const btn = e.target.closest('button, [role="button"], yt-icon-button, ytd-menu-renderer');
    if (btn && a.contains(btn)) return;  // кнопки «⋮», «Смотреть позже» на превью не трогаем

    lastDown = performance.now();        // время засекаем в обоих режимах — замер честный
    if (!ACTIVE) return;

    preconnect(true);
    suppressClickUntil = lastDown + 1500;
    a.click();                           // синтетический клик → YouTube сразу начинает переход
  }, true);

  // настоящий клик после отпускания глушим — иначе он прилетит уже в плеер и поставит видео на паузу
  document.addEventListener('click', (e) => {
    if (!e.isTrusted || performance.now() > suppressClickUntil) return;
    e.preventDefault();
    e.stopImmediatePropagation();
    suppressClickUntil = 0;
  }, true);

  // ======================================================================
  // [2] Прогрев соединения с видеосервером googlevideo
  // ======================================================================
  const HOSTS_KEY = 'yfs:hosts';

  function loadHosts() {
    try { return JSON.parse(localStorage.getItem(HOSTS_KEY)) || []; } catch { return []; }
  }

  function rememberHost(host) {
    let hosts = loadHosts().filter(h => h !== host);
    hosts.unshift(host);
    localStorage.setItem(HOSTS_KEY, JSON.stringify(hosts.slice(0, 3)));
  }

  try {
    new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        if (e.name.includes('googlevideo.com/videoplayback')) {
          try { rememberHost(new URL(e.name).host); } catch {}
        }
      }
    }).observe({ type: 'resource', buffered: true });
  } catch {}

  let lastPre = -1e9;

  function preconnect(force) {
    if (!ACTIVE) return;
    const now = performance.now();
    if (!force && now - lastPre < 4000) return;  // соединение живёт ~10 с, чаще смысла нет
    lastPre = now;

    document.querySelectorAll('link[data-yfs]').forEach(l => l.remove());
    const parent = document.head || document.documentElement;
    for (const h of loadHosts()) {
      for (const cors of [false, true]) {        // разные пулы соединений — греем оба
        const l = document.createElement('link');
        l.rel = 'preconnect';
        l.href = 'https://' + h;
        if (cors) l.crossOrigin = 'anonymous';
        l.dataset.yfs = '1';
        parent.appendChild(l);
      }
    }
  }

  preconnect(true);

  document.addEventListener('mouseover', (e) => {
    if (e.target.closest && e.target.closest('a[href*="/watch?"]')) preconnect(false);
  }, true);

  // ======================================================================
  // [5] Качество нового видео: один раз на видео, потом руки прочь
  // ======================================================================
  // Для каждого НОВОГО video id (SPA-переход, плейлист, автопереход) один раз
  // ставим максимум из доступных, не выше PREFERRED. Никогда не ставим 'auto'.
  // После этого для данного видео не трогаем качество вообще: ни на loadstart,
  // ни на смене качества — ручной выбор в меню остаётся.
  const player = () => document.getElementById('movie_player');
  const Q_RANK = ['tiny', 'small', 'medium', 'large', 'hd720', 'hd1080', 'hd1440', 'hd2160', 'hd2880', 'highres'];
  let qDoneId = null;    // видео, для которого выставление уже сделано (или сдались)
  let qTimer = null;
  let qTryId = null;     // видео, для которого идут попытки

  function curVideoId() {
    try {
      const p = player();
      const id = p && p.getVideoData && p.getVideoData().video_id;
      if (id) return id;
    } catch {}
    return new URLSearchParams(location.search).get('v');
  }

  function pickQuality(levels) {
    const ranked = levels.filter(l => Q_RANK.includes(l)).sort((x, y) => Q_RANK.indexOf(y) - Q_RANK.indexOf(x));
    if (!ranked.length) return null;
    const cap = Q_RANK.indexOf(PREFERRED);
    return ranked.find(l => Q_RANK.indexOf(l) <= cap) || ranked[ranked.length - 1];
  }

  function applyQuality(id) {
    const p = player();
    if (!p || !p.getAvailableQualityLevels) return false;
    const q = pickQuality(p.getAvailableQualityLevels() || []);
    if (!q) return false;                    // плеер ещё не отдал уровни — повторим
    try { p.setPlaybackQualityRange(q, q); } catch {}
    try { if (p.setPlaybackQuality) p.setPlaybackQuality(q); } catch {}
    return true;
  }

  function ensureQuality() {
    if (PREFERRED === 'off' || !isWatch()) return;
    const id = curVideoId();
    if (!id || id === qDoneId || id === qTryId) return;   // уже сделано или уже пробуем
    clearTimeout(qTimer);
    qTryId = id;
    const t0 = performance.now();
    const step = () => {
      if (curVideoId() !== id || !isWatch()) { qTryId = null; return; }   // ушли — новое видео обработает своя проверка
      let ok = false;
      try { ok = applyQuality(id); } catch {}
      if (ok || performance.now() - t0 > QUALITY_TRY_MS) {
        qDoneId = id; qTryId = null;         // дальше этого видео не касаемся
        return;
      }
      qTimer = setTimeout(step, 250);
    };
    step();
  }

  // Только проверка «новое ли видео»; на уже обработанном видео ничего не делают.
  document.addEventListener('loadstart', (e) => { if (isMainVideo(e.target)) ensureQuality(); }, true);
  document.addEventListener('yt-navigate-finish', ensureQuality);
  document.addEventListener('yt-page-data-updated', ensureQuality);

  // ======================================================================
  // Навигация (YouTube — SPA)
  // ======================================================================
  let navStart = 0;     // 0 = начало загрузки вкладки
  let kind = 'full';    // full — открыл вкладку, spa — переход внутри YouTube
  let measured = false;

  document.addEventListener('yt-navigate-start', (e) => {
    const now = performance.now();
    navStart = now - lastDown < 1500 ? lastDown : now;  // считаем от нажатия кнопки мыши
    kind = 'spa';
    measured = false;
    navActive = ACTIVE;
    const url = (e.detail && e.detail.url) || '';
    if (navActive && url.includes('/watch')) hold();
  });

  document.addEventListener('yt-navigate-finish', () => {
    if (!isWatch()) release();
    roll();  // монетка для следующего перехода
  });

  // ======================================================================
  // [4] Замер + слепой тест
  // ======================================================================
  document.addEventListener('playing', (e) => {
    const v = e.target;
    if (!isMainVideo(v) || !isWatch()) return;

    release();

    ensureQuality();

    if (measured) return;
    measured = true;
    record(performance.now() - navStart);
  }, true);

  const STATS_KEY = 'yfs:stats';

  function loadStats() {
    try {
      const s = JSON.parse(localStorage.getItem(STATS_KEY));
      if (s && s.on && s.off) return s;
    } catch {}
    return { on: { full: [], spa: [] }, off: { full: [], spa: [] } };
  }

  function record(ms) {
    const s = loadStats();
    const arr = s[navActive ? 'on' : 'off'][kind];
    arr.push(Math.round(ms));
    if (arr.length > 50) arr.splice(0, arr.length - 50);
    localStorage.setItem(STATS_KEY, JSON.stringify(s));

    // в слепом режиме НЕ показываем, были ли оптимизации
    const label = kind === 'full' ? 'загрузка' : 'переход';
    const modeTag = mode === 'blind' ? '' : ` · ${navActive ? 'ВКЛ' : 'ВЫКЛ'}`;
    if (R.val('timing')) toast(`▶ ${(ms / 1000).toFixed(2)} с · ${label}${modeTag}`);
  }

  const median = (a) => {
    if (!a.length) return NaN;
    const s = [...a].sort((x, y) => x - y), m = s.length >> 1;
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  };
  const sec = (ms) => isNaN(ms) ? '—' : (ms / 1000).toFixed(2) + ' с';

  function showStats() {
    const s = loadStats();
    const lines = [];
    for (const [k, title] of [['spa', 'Переходы'], ['full', 'Загрузки']]) {
      const on = s.on[k], off = s.off[k];
      if (!on.length && !off.length) continue;
      const mOn = median(on), mOff = median(off);
      let line = `${title}:  ВКЛ ${sec(mOn)} (${on.length})  ·  ВЫКЛ ${sec(mOff)} (${off.length})`;
      if (on.length && off.length) {
        const d = Math.round((mOff - mOn) / mOff * 100);
        line += d >= 0 ? `  ·  быстрее на ${d}%` : `  ·  медленнее на ${-d}%`;
      }
      lines.push(line);
    }
    lines.push(`Режим: ${mode === 'blind' ? 'слепой тест' : mode === 'on' ? 'всегда ВКЛ' : 'всегда ВЫКЛ'}`);
    toast(lines.length > 1 ? lines.join('\n') : 'Замеров пока нет — посмотри пару видео', 9000);
    console.log('[YT Fast Start] stats', s);
  }

  // ======================================================================
  // Плашка (без innerHTML — на YouTube его режет Trusted Types)
  // ======================================================================
  let toastEl = null, hideTimer = null;

  function toast(msg, ms = 3500) {
    if (!document.body) return;
    if (!toastEl) {
      toastEl = document.createElement('div');
      Object.assign(toastEl.style, {
        position: 'fixed', top: '68px', right: '24px', zIndex: 2147483647,
        background: 'rgba(15,15,15,.92)', color: '#fff',
        padding: '9px 15px', borderRadius: '14px', whiteSpace: 'pre-line',
        font: '500 13px/1.5 system-ui, -apple-system, sans-serif',
        pointerEvents: 'none', opacity: '0', transform: 'translateY(-6px)',
        transition: 'opacity .2s ease, transform .2s ease',
      });
      document.body.appendChild(toastEl);
    }
    toastEl.textContent = msg;
    requestAnimationFrame(() => {
      toastEl.style.opacity = '1';
      toastEl.style.transform = 'translateY(0)';
    });
    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      toastEl.style.opacity = '0';
      toastEl.style.transform = 'translateY(-6px)';
    }, ms);
  }

  // ======================================================================
  // Хоткеи (на Маке Alt = Option)
  //   Option+Shift+Y — режим: слепой → всегда ВКЛ → всегда ВЫКЛ
  //   Option+Shift+S — статистика
  //   Option+Shift+R дважды — сбросить статистику
  // ======================================================================
  let resetArmed = 0;

  document.addEventListener('keydown', (e) => {
    if (!e.altKey || !e.shiftKey) return;

    if (e.code === 'KeyY') {
      e.preventDefault();
      mode = MODES[(MODES.indexOf(mode) + 1) % MODES.length];
      GM_setValue('mode', mode);
      roll();
      toast(mode === 'blind' ? '🎲 Слепой тест' : mode === 'on' ? '⚡ Всегда ВКЛ' : '⛔ Всегда ВЫКЛ');
    }

    if (e.code === 'KeyS') { e.preventDefault(); showStats(); }

    if (e.code === 'KeyR') {
      e.preventDefault();
      if (performance.now() - resetArmed < 2000) {
        localStorage.removeItem(STATS_KEY);
        toast('🗑 Статистика сброшена');
        resetArmed = 0;
      } else {
        resetArmed = performance.now();
        toast('Нажми ещё раз, чтобы сбросить статистику');
      }
    }
  }, true);
})();
};

// ---------------------------------------------------------------------- модуль: wheel
MODULES.wheel = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';
  if (window !== window.top) return;

  const STEP = 5;          // шаг громкости, %
  const NOTCH_PX = 100;    // один «щелчок» колеса мыши (Chrome даёт deltaY = 100)
  const SOFT_PX = 60;      // порог накопленной дельты для трекпада и мелких событий
  const GAP_MS = 350;      // пауза между жестами: накопленный остаток сбрасывается
  const OSD_MS = 800;      // сколько держится индикатор
  const LINE_PX = 33;      // deltaMode LINE (Firefox: 3 строки на щелчок) в пикселях

  // Всё, над чем колесо нужно оставить как есть: меню плеера (шестерёнка, качество, субтитры,
  // контекстное), панели и карточки поверх видео. Всё остальное с собственной прокруткой ловит
  // общая проверка overflow ниже.
  const KEEP = [
    '.ytp-popup', '.ytp-settings-menu', '.ytp-panel', '.ytp-panel-menu', '.ytp-contextmenu',
    '.ytp-playlist-menu', '.ytp-iv-drawer', '.ytp-cards-teaser', '.ytp-ce-element',
    '.ytp-ce-expanding-overlay', '.ytp-info-panel-detail', '.ytp-sb-subscribe',
    '.ytp-ad-overlay-container', '.ytp-suggested-action', '.ytp-endscreen-content',
    '.ytp-videowall-still', '.ytp-chapter-container',
  ].join(',');
  // Не плееры страницы видео: превью при наведении, Shorts, превью на главной/в ленте.
  const FOREIGN = 'ytd-video-preview, ytd-shorts, ytd-reel-video-renderer, ytd-reel-player-overlay-renderer, #inline-preview-player, ytd-inline-preview-player, ytd-ad-slot-renderer';

  let acc = 0, lastT = 0, lastSign = 0;

  const isShorts = () => location.pathname.startsWith('/shorts');

  function playerOf(target) {
    if (!(target instanceof Element)) return null;
    const p = target.closest('.html5-video-player');
    if (!p) return null;
    if (p.closest(FOREIGN)) return null;
    // запасная проверка: превью на главной помечено классами режима
    if (p.classList.contains('ytp-inline-preview-mode') || p.classList.contains('ytp-inline-preview-ui')) return null;
    return p;
  }

  // Внутри плеера есть элемент с собственной прокруткой (список, чат, описание): не трогаем.
  function insideScrollable(target, stop) {
    for (let el = target; el && el !== stop; el = el.parentElement) {
      if (el.scrollHeight > el.clientHeight + 1) {
        const oy = getComputedStyle(el).overflowY;
        if (oy === 'auto' || oy === 'scroll') return true;
      }
    }
    return false;
  }

  // Главное видео играет: API плеера (1 = PLAYING) либо сам <video> не на паузе и не закончился.
  // Пауза, конец, заставка до первого запуска, пауза во время рекламы: колесо не перехватываем.
  function isPlaying(player) {
    try { if (typeof player.getPlayerState === 'function' && player.getPlayerState() === 1) return true; } catch (e) { /* ignore */ }
    const v = player.querySelector('video.html5-main-video') || player.querySelector('video');
    return !!v && !v.paused && !v.ended;
  }

  // ------------------------------------------------------------------ громкость
  function state(player) {
    const video = player.querySelector('video');
    const api = typeof player.getVolume === 'function';
    const vol = api ? player.getVolume() : Math.round((video ? video.volume : 1) * 100);
    const muted = api && typeof player.isMuted === 'function' ? player.isMuted() : !!(video && video.muted);
    return { vol, muted, video, api };
  }

  // Возвращает { vol, muted } после изменения. Через API плеера: YouTube сам запоминает
  // громкость (yt-player-volume) и двигает свой ползунок. 0 = mute, как у родного ползунка.
  function change(player, steps) {
    const s = state(player);
    let vol = s.vol, muted = s.muted;
    const target = Math.max(0, Math.min(100, vol + steps * STEP));
    if (steps > 0) {
      if (muted || vol === 0) {
        // вверх из mute: снять mute; с нулевой запомненной громкостью начинаем с одного шага
        vol = vol === 0 ? Math.min(100, steps * STEP) : target;
        apply(player, s, vol, false);
        return { vol, muted: false };
      }
      apply(player, s, target, false);
      return { vol: target, muted: false };
    }
    if (muted) return { vol, muted: true };            // вниз в mute: ничего не меняем
    if (target === 0) {
      apply(player, s, 0, true);
      return { vol: 0, muted: true };
    }
    apply(player, s, target, false);
    return { vol: target, muted: false };
  }

  function apply(player, s, vol, mute) {
    if (s.api) {
      player.setVolume(vol);
      if (mute) player.mute();
      else if (s.muted && typeof player.unMute === 'function') player.unMute();
    } else if (s.video) {
      s.video.volume = vol / 100;
      s.video.muted = mute;
    }
    persist(vol, mute);
  }

  // API-вызов setVolume громкость между перезагрузками не запоминает (запоминает только родной
  // ползунок / клавиши), поэтому пишем в тот же ключ, что и сам YouTube, в его формате (30 дней).
  function persist(vol, mute) {
    try {
      const now = Date.now();
      localStorage.setItem('yt-player-volume', JSON.stringify({
        data: JSON.stringify({ volume: vol, muted: !!mute }),
        expiration: now + 30 * 864e5, creation: now,
      }));
    } catch (e) { /* хранилище недоступно: не критично */ }
  }

  // ------------------------------------------------------------------ индикатор
  const SVG = 'http://www.w3.org/2000/svg';
  const ICONS = {
    mute: 'M3 9v6h4l5 5V4L7 9H3zm13.6 3 2.4-2.4-1.4-1.4-2.4 2.4-2.4-2.4-1.4 1.4 2.4 2.4-2.4 2.4 1.4 1.4 2.4-2.4 2.4 2.4 1.4-1.4-2.4-2.4z',
    low: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4z',
    high: 'M3 9v6h4l5 5V4L7 9H3zm13.5 3A4.5 4.5 0 0 0 14 8v8a4.5 4.5 0 0 0 2.5-4zM14 3.2v2.1a7 7 0 0 1 0 13.4v2.1a9 9 0 0 0 0-17.6z',
  };

  function ensureStyle() {
    if (document.getElementById('ywv-style')) return;
    const st = document.createElement('style');
    st.id = 'ywv-style';
    st.textContent = `
      .ywv-osd { position: absolute; top: 12%; left: 50%; transform: translateX(-50%); z-index: 2000;
        display: flex; align-items: center; gap: 10px; padding: 9px 16px 9px 12px; border-radius: 999px;
        background: rgba(0,0,0,.7); color: #fff; font: 500 15px/1 Roboto, Arial, sans-serif;
        pointer-events: none; opacity: 0; transition: opacity .25s ease; }
      .ywv-osd.ywv-on { opacity: 1; transition: none; }
      .ywv-osd svg { width: 24px; height: 24px; fill: #fff; flex: none; }
      .ywv-bar { width: 110px; height: 4px; border-radius: 2px; background: rgba(255,255,255,.3); overflow: hidden; }
      .ywv-fill { display: block; height: 100%; background: #fff; }
      .ywv-num { min-width: 3.2ch; text-align: right; font-variant-numeric: tabular-nums; }
      .ytp-big-mode .ywv-osd, .ytp-fullscreen .ywv-osd { top: 10%; font-size: 18px; }
    `;
    (document.head || document.documentElement).appendChild(st);
  }

  function osd(player, r) {
    ensureStyle();
    let el = player.querySelector(':scope > .ywv-osd');
    if (!el) {
      el = document.createElement('div');
      el.className = 'ywv-osd';
      const svg = document.createElementNS(SVG, 'svg');
      svg.setAttribute('viewBox', '0 0 24 24');
      svg.appendChild(document.createElementNS(SVG, 'path'));
      const bar = document.createElement('span'); bar.className = 'ywv-bar';
      const fill = document.createElement('span'); fill.className = 'ywv-fill';
      bar.appendChild(fill);
      const num = document.createElement('span'); num.className = 'ywv-num';
      el.append(svg, bar, num);
      player.appendChild(el);
    }
    const v = r.muted ? 0 : r.vol;
    el.querySelector('path').setAttribute('d', v === 0 ? ICONS.mute : v < 50 ? ICONS.low : ICONS.high);
    el.querySelector('.ywv-fill').style.width = v + '%';
    el.querySelector('.ywv-num').textContent = v + '%';
    el.classList.add('ywv-on');
    clearTimeout(el._t);
    el._t = setTimeout(() => el.classList.remove('ywv-on'), OSD_MS);
  }

  // ------------------------------------------------------------------ колесо
  function onWheel(e) {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey) return;      // ctrl/⌘+колесо = зум страницы
    if (isShorts()) return;                                        // в Shorts колесо листает ролики
    const dy = e.deltaY, dx = e.deltaX;
    if (Math.abs(dx) > Math.abs(dy) || dy === 0) return;           // горизонтальный жест не трогаем
    const player = playerOf(e.target);
    if (!player) return;
    if (e.target.closest(KEEP)) return;
    if (insideScrollable(e.target, player)) return;
    if (!isPlaying(player)) return;                                // не играет: страница листается как обычно

    e.preventDefault();
    e.stopPropagation();

    const px = e.deltaMode === 1 ? dy * LINE_PX : e.deltaMode === 2 ? dy * 400 : dy;
    const now = e.timeStamp;
    const sign = Math.sign(px);
    // новый жест или смена направления: остаток не переносим
    if (now - lastT > GAP_MS || sign !== lastSign) acc = 0;
    lastT = now; lastSign = sign;

    let steps;
    if (Math.abs(px) >= NOTCH_PX) {
      // щелчок колеса мыши: один шаг на событие (быстрое колесо с большой дельтой даёт до 3)
      steps = sign * Math.min(3, Math.max(1, Math.round(Math.abs(px) / NOTCH_PX)));
      acc = 0;
    } else {
      acc += px;
      const n = Math.trunc(Math.abs(acc) / SOFT_PX);
      steps = n * sign;
      acc -= steps * SOFT_PX;
    }
    if (!steps) return;
    osd(player, change(player, -steps));                           // вверх (deltaY<0) = громче
  }

  // capture на window: раньше обработчиков страницы; passive:false обязателен для preventDefault
  window.addEventListener('wheel', onWheel, { passive: false, capture: true });
})();
};

// ---------------------------------------------------------------------- модуль: theme
MODULES.theme = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';
  if (window !== window.top) return; // чат, встраивания и прочие iframe не трогаем

  // YouTube сам переключает тему только перезагрузкой страницы (themeRefresh). Здесь то же самое,
  // но на месте. Что именно нужно поменять, выяснено сравнением страницы, загруженной родной
  // тёмной темой, и той же страницы с переключением вручную:
  //   1) атрибут `dark` на <html>: от него зависят все переменные --yt-spec-* и стили;
  //   2) свойства компонентов Polymer, у которых своя копия флага темы (шапка, значки, страница
  //      видео, комментарии, плейлист, описание), у части из них есть отражение в атрибут;
  //   3) <meta name="theme-color"> (цвет вкладки/адресной строки);
  //   3а) тема в контексте запросов (ytcfg INNERTUBE_CONTEXT.client.userInterfaceTheme): по ней сервер
  //      вшивает цвета в данные (описание видео: inline-стили color/background у ytAttributedString*),
  //      поэтому новые страницы после смены темы приходят уже правильными, а уже нарисованные
  //      цвета описания переводятся по таблице соответствий (PAIRS);
  //   4) сам CSS: главная таблица стилей YouTube (`/_/ss/k=…/am=…`) отдаётся сервером в двух
  //      вариантах, светлом и тёмном, и ~120 переменных-«токенов» (--t….), среди них цвет ВСЕГО
  //      текста, плюс пара градиентов вшиты в неё по теме. Атрибутом `dark` они не переключаются.
  //      Без этого пункта выходит «тёмный фон, тёмный текст».
  //
  // Как работает пункт 4 (версия 1.1.0). Версия 1.0.0 искала «таблицу другой темы» по равенству
  // адреса с тем, что отдаёт `/?theme=…`, и подменяла правила живой таблицы по номерам. Но в адресе
  // `am=…` часть битов случайна на каждый запрос (содержимое при этом то же), а набор модулей
  // зависит от аккаунта и экспериментов: адрес живой таблицы не совпадал с полученным, подмена
  // молча не происходила, и текст оставался от старой темы при уже тёмном фоне («тёмный на тёмном»).
  // Теперь адрес не сравнивается совсем:
  //   — берём у сервера обе таблицы (светлую и тёмную) и сравниваем их по селектору и свойству
  //     (не по номерам и не по адресу): получаем короткий список «селектор → свойство: тёмное/светлое
  //     значение» (токены и градиенты, около сотни свойств); тема таблицы определяется по атрибуту
  //     `dark` у <html> в ответе сервера, а не по параметру запроса;
  //   — тему ЖИВОЙ таблицы определяем по содержимому: сверяем значения этих свойств в ней;
  //   — если нужна другая тема, правим значения в правилах живой таблицы (CSSOM), а каждую правку
  //     пишем в журнал: возврат в родную тему = откат по журналу, всегда от нетронутого состояния;
  //     правило ищем по содержимому (где больше совпадений), а не по номеру;
  //   — список отличий кэшируется в GM по версии сборки (`k=…`) и готовится заранее, в простое после
  //     загрузки, так что смена темы системой проходит без запросов; неверный кэш определяется
  //     голосованием и один раз пересобирается;
  //   — если перевести таблицу не удалось (нет сети, согласие на cookies, другая сборка), атрибут
  //     `dark` НЕ ставится: страница остаётся целой в родной теме (читаемой), а не «наполовину»
  //     переключённой; повтор не чаще раза в минуту.
  // PREF (cookie f6) не трогаем: это настройка аккаунта, запись в неё небезопасна.

  let html = document.documentElement; // на самом раннем старте может ещё не быть
  const MQ = window.matchMedia('(prefers-color-scheme: dark)');
  const FLAG_PROPS = ['isDarkTheme', 'isDark', 'isDarkMode', 'pageDarkTheme']; // булевы флаги темы в компонентах
  const PW = typeof unsafeWindow !== 'undefined' ? unsafeWindow : window; // страница (ytcfg живёт там)
  // Inline-цвета, которые сервер вшивает в текст описания: [светлая тема, тёмная тема].
  const PAIRS = [
    ['color: rgb(19, 19, 19)', 'color: rgb(255, 255, 255)'],
    ['color: rgb(96, 96, 96)', 'color: rgb(170, 170, 170)'],
    ['color: rgb(6, 95, 212)', 'color: rgb(62, 166, 255)'],
    ['color: rgb(15, 15, 15)', 'color: rgb(241, 241, 241)'],
    ['background-color: rgba(0, 0, 0, 0.05)', 'background-color: rgba(255, 255, 255, 0.1)'],
  ];
  const INLINE_SCOPE = [
    '[class*="ytAttributedString"]', '[class*="ytListItemViewModel"]', '[class*="ytContentMetadata"]',
    '[class*="ytIconWrapperHost"]', '[class*="ytSpecTouchFeedbackShape"]', 'ytd-text-inline-expander span',
  ].map((x) => x + '[style]').join(', ');
  const META_COLOR = { dark: 'rgba(33, 33, 33, 0.98)', light: 'rgba(255, 255, 255, 0.98)' };

  const DEBUG = !!GM_getValue('debug', false);
  const log = (...a) => { if (DEBUG) console.log('[yt-theme-sync]', ...a); };
  let enabled = !!GM_getValue('enabled', true);
  let menuId = null;
  let obs = null;
  let fixes = [];       // метки времени наших исправлений атрибута (защита от драки с YouTube)
  let gaveUp = false;
  let syncTimer = 0;
  let lastShown = null; // тема, показанная в прошлый раз (null — ещё не применяли)
  let initialDark = null; // какую тему выбрал YouTube при загрузке (до нашего вмешательства): считаем, что в CSS вшита она, пока не проверим по содержимому

  const wantDark = () => MQ.matches;
  const themeName = (dark) => (dark ? 'dark' : 'light');

  // ---------------------------------------------------------------- CSS нужной темы: правка живой таблицы
  const SS_RE = /\/_\/ss\/k=([^/]+)\/am=[^/]+/;      // адрес главной таблицы стилей YouTube; k = версия сборки
  const MAP_KEY = 'cssmap2';
  const MAP_MAX = 4;      // сколько сборок помнить
  const MAX_ENTRIES = 400, MAX_PROPS = 2000; // в норме ~10 правил и ~120 свойств
  const RETRY_MS = 60000; // после неудачи перевода таблицы не чаще раза в минуту
  let cssMap = { last: '', byK: {} };
  try {
    const m = JSON.parse(GM_getValue(MAP_KEY, 'null'));
    if (m && m.byK) cssMap = m;
  } catch (e) { /* пустой кэш */ }
  const building = new Map();       // k -> Promise записи (или null)
  const failedAt = new Map();       // k -> время неудачи
  const rebuilt = new Set();        // k, для которых кэш уже пересобирали в этой сессии
  let cssNative = null;             // тема живой таблицы, когда известна
  const sheetState = new WeakMap(); // link -> {sheet, idx, native, journal, applied}: что мы знаем о живой таблице и что в ней изменили
  let appliedNow = null;            // тема, в которую мы перевели главную таблицу (null — таблица как отдал YouTube)
  let optimistic = false;           // есть кэш для последней сборки: таблица будет переведена до первой отрисовки
  let cssFailed = false;            // таблицу текущей сборки перевести не удалось

  const kOf = (href) => { const m = SS_RE.exec(href || ''); return m ? m[1] : ''; };
  const ssLinks = () => [...document.querySelectorAll('link[rel="stylesheet"]')].filter((l) => SS_RE.test(l.href));
  const mainLink = () => ssLinks()[0] || null;

  function saveMap() {
    const keys = Object.keys(cssMap.byK);
    for (const k of keys.slice(0, Math.max(0, keys.length - MAP_MAX))) delete cssMap.byK[k];
    try { GM_setValue(MAP_KEY, JSON.stringify(cssMap)); } catch (e) { /* ignore */ }
  }

  // Какую тему выбрал сервер, и адрес главной таблицы из HTML `/?theme=…`. Таблица лежит в <head>,
  // читаем поток только до неё и обрываем загрузку. Тема определяется по атрибуту dark у <html>
  // в ответе, а не по параметру запроса (сервер может проигнорировать параметр).
  async function findVariant(param, creds, k) {
    const ac = new AbortController();
    try {
      const r = await fetch('/?theme=' + param, { signal: ac.signal, cache: 'no-store', credentials: creds ? 'same-origin' : 'omit', headers: { Accept: 'text/html' } });
      if (!r.ok || !r.body) return null;
      const rd = r.body.getReader();
      const dec = new TextDecoder();
      let buf = '', dark = null;
      for (;;) {
        const { value, done } = await rd.read();
        if (done) break;
        buf += dec.decode(value, { stream: true });
        if (dark === null) {
          const m = /<html\b[^>]*>/i.exec(buf);
          if (m) dark = /\sdark(?=[\s=>])/.test(m[0]);
        }
        if (dark !== null) {
          const re = /<link\b[^>]*>/gi;
          let m;
          while ((m = re.exec(buf))) {
            if (!/\brel="stylesheet"/.test(m[0])) continue;
            const h = /\bhref="([^"]*)"/.exec(m[0]);
            if (!h) continue;
            const href = new URL(h[1].replace(/&amp;/g, '&'), location.href).href;
            if (kOf(href) === k) { ac.abort(); return { href, dark }; }
          }
        }
        if (buf.length > 4e6) break;
      }
    } catch (e) { /* сеть/согласие на cookies/обрыв: таблицу не переведём */ }
    ac.abort();
    return null;
  }

  // Заголовок группирующего правила (@media и т. п.) для ключа правила; null — не поддерживаем.
  function ctxHeader(r) {
    const n = r.constructor && r.constructor.name;
    if (n === 'CSSMediaRule') return '@media ' + r.conditionText;
    if (n === 'CSSSupportsRule') return '@supports ' + r.conditionText;
    if (n === 'CSSLayerBlockRule') return '@layer ' + r.name;
    if (n === 'CSSContainerRule') return '@container ' + r.conditionText;
    return null;
  }
  const keyOf = (ctx, sel) => ctx.join('\u0001') + '\u0002' + sel;
  const decl = (st, n) => st.getPropertyValue(n) + (st.getPropertyPriority(n) ? ' !important' : '');

  // Обход правил-стилей с контекстом; fn(rule, ctx).
  function walk(rules, ctx, fn) {
    for (const r of rules) {
      if (r.selectorText != null) { fn(r, ctx); continue; }
      if (r.cssRules && r.cssRules.length) {
        const h = ctxHeader(r);
        if (h) walk(r.cssRules, ctx.concat(h), fn);
      }
    }
  }

  // Различия двух таблиц по селектору и свойству: [{c: контекст, s: селектор, p: [[свойство, тёмное, светлое]]}].
  function diffSheets(dSheet, lSheet) {
    const flat = (sheet) => { const m = new Map(); walk(sheet.cssRules, [], (r, ctx) => { const k = keyOf(ctx, r.selectorText); let a = m.get(k); if (!a) m.set(k, a = { ctx, sel: r.selectorText, rules: [] }); a.rules.push(r); }); return m; };
    const D = flat(dSheet), L = flat(lSheet);
    const out = [];
    let props = 0, skipped = 0;
    for (const [k, da] of D) {
      const la = L.get(k);
      if (!la) continue;
      if (da.rules.length !== la.rules.length) skipped++;
      const n = Math.min(da.rules.length, la.rules.length);
      for (let i = 0; i < n; i++) {
        const sd = da.rules[i].style, sl = la.rules[i].style;
        if (sd.cssText === sl.cssText) continue;
        const names = new Set();
        for (let j = 0; j < sd.length; j++) names.add(sd[j]);
        for (let j = 0; j < sl.length; j++) names.add(sl[j]);
        const p = [];
        for (const nm of names) {
          const a = sd.getPropertyValue(nm) === '' ? null : decl(sd, nm);
          const b = sl.getPropertyValue(nm) === '' ? null : decl(sl, nm);
          if (a !== b) p.push([nm, a, b]);
        }
        if (p.length) { out.push({ c: da.ctx, s: da.sel, i, p }); props += p.length; }
      }
    }
    log('diff', out.length, 'правил', props, 'свойств, пропущено по числу правил:', skipped);
    return out.length && out.length <= MAX_ENTRIES && props <= MAX_PROPS ? out : null;
  }

  // Правила живой таблицы, у которых есть записи из списка отличий: ключ -> [правила].
  function indexLive(sheet, entries) {
    const keys = new Set(entries.map((e) => keyOf(e.c, e.s)));
    const idx = new Map();
    walk(sheet.cssRules, [], (r, ctx) => {
      const k = keyOf(ctx, r.selectorText);
      if (!keys.has(k)) return;
      let a = idx.get(k); if (!a) idx.set(k, a = []);
      a.push(r);
    });
    return idx;
  }
  const curVal = (st, nm) => (st.getPropertyValue(nm) === '' ? null : decl(st, nm));
  // Сколько свойств записи совпало с тёмным/светлым значением в правиле.
  function score(rule, e) {
    let d = 0, l = 0;
    for (const [nm, a, b] of e.p) {
      const v = curVal(rule.style, nm);
      if (v === null) continue;
      if (v === a) d++; else if (v === b) l++;
    }
    return [d, l];
  }
  // Правило живой таблицы, соответствующее записи: то, где больше всего совпадений со стороной side ('dark'|'light'),
  // если совпадений нет вовсе: по номеру вхождения.
  function pickRule(rules, e, side) {
    if (!rules || !rules.length) return null;
    let best = null, bs = 0;
    for (const r of rules) { const sc = score(r, e)[side === 'dark' ? 0 : 1]; if (sc > bs) { bs = sc; best = r; } }
    return best || rules[e.i] || null;
  }

  // Тема живой (нетронутой нами) таблицы по содержимому: какие из значений (тёмное/светлое) в ней стоят.
  function voteNative(idx, entries) {
    let vd = 0, vl = 0, total = 0;
    for (const e of entries) {
      total += e.p.length;
      const rules = idx.get(keyOf(e.c, e.s));
      if (!rules) continue;
      let best = [0, 0];
      for (const r of rules) { const sc = score(r, e); if (sc[0] + sc[1] > best[0] + best[1]) best = sc; }
      vd += best[0]; vl += best[1];
    }
    const m = vd + vl;
    log('голосование', 'тёмных', vd, 'светлых', vl, 'из', total);
    if (m < Math.max(3, total * 0.3)) return null;           // слишком мало совпадений: таблица не та
    if (vd >= m * 0.85) return 'dark';
    if (vl >= m * 0.85) return 'light';
    return null;
  }

  // Собирает список отличий светлой и тёмной таблиц для сборки k (сеть).
  function build(k) {
    if (building.has(k)) return building.get(k);
    const p = (async () => {
      let [a, b] = await Promise.all([findVariant('dark', true, k), findVariant('light', true, k)]);
      // Параметр `?theme=light` сервер игнорирует, если в аккаунте/cookie PREF выбрана тёмная: тогда нужную тему берём анонимным запросом.
      const have = (v, dark) => v && v.dark === dark;
      let D = have(a, true) ? a : have(b, true) ? b : null;
      let L = have(a, false) ? a : have(b, false) ? b : null;
      if (!L) { const v = await findVariant('light', false, k); if (have(v, false)) L = v; }
      if (!D) { const v = await findVariant('dark', false, k); if (have(v, true)) D = v; }
      log('варианты', D && D.href, L && L.href);
      if (!D || !L) return null;
      const [td, tl] = await Promise.all([D.href, L.href].map(async (h) => { const r = await fetch(h, { credentials: 'omit' }); if (!r.ok) throw new Error('css ' + r.status); return r.text(); }));
      const sd = new CSSStyleSheet(), sl = new CSSStyleSheet();
      sd.replaceSync(td); sl.replaceSync(tl);
      return diffSheets(sd, sl);
    })().catch((e) => { log('сборка не удалась', e); return null; }).finally(() => building.delete(k));
    building.set(k, p);
    return p;
  }

  const splitImp = (v) => (/\s*!important\s*$/.test(v) ? [v.replace(/\s*!important\s*$/, ''), 'important'] : [v, '']);

  // Возвращает таблицу к тому виду, в котором её отдал YouTube (по журналу наших правок).
  function revert(st) {
    for (let i = st.journal.length - 1; i >= 0; i--) {
      const [style, nm, v, pr] = st.journal[i];
      try { if (v === '') style.removeProperty(nm); else style.setProperty(nm, v, pr); } catch (e) { /* правило исчезло */ }
    }
    st.journal = [];
    st.applied = null;
  }

  // Переводит живую таблицу в тему theme, всегда от нетронутого состояния: сначала откат, потом правки.
  // Правим значения в самих правилах YouTube, а не накладываем слой сверху: в «целевой» таблице у свойства может не быть
  // значения в этом правиле (оно задано в соседнем, [dark]/[light]); слой такое «снять» не умеет (проверено: у плашек
  // длительности пропадал цвет текста), правка умеет.
  function applyTheme(st, entries, theme) {
    if ((st.applied || st.native) === theme) return true; // уже в нужной теме
    revert(st);
    if (theme === st.native) return true;
    const from = st.native;
    let done = 0;
    for (const e of entries) {
      const rule = pickRule(st.idx.get(keyOf(e.c, e.s)), e, from);
      if (!rule) continue;
      done++;
      const style = rule.style;
      for (const [nm, a, b] of e.p) {
        const tv = theme === 'dark' ? a : b;
        const curV = style.getPropertyValue(nm), curP = style.getPropertyPriority(nm);
        try {
          if (tv == null) {
            if (curV !== '') { st.journal.push([style, nm, curV, curP]); style.removeProperty(nm); }
          } else {
            const [v, pr] = splitImp(tv);
            if (curV !== v || curP !== pr) { st.journal.push([style, nm, curV, curP]); style.setProperty(nm, v, pr); }
          }
        } catch (err) { /* свойство не принято: пропускаем */ }
      }
    }
    st.applied = theme;
    log('применена тема', theme, 'записей', done, 'из', entries.length, 'правок', st.journal.length);
    return done >= entries.length * 0.8;
  }

  const nativeGuess = () => cssNative || themeName(initialDark);

  // Какую тему показываем сейчас: нужную системой, только если CSS это позволяет.
  function shownTheme() {
    const want = themeName(wantDark());
    const nat = nativeGuess();
    if (want === nat) return want;
    if (appliedNow === want) return want;
    if (optimistic && !cssFailed) return want;
    return nat; // таблица не переведена: не получилось или не успели: остаёмся в читаемой родной теме
  }

  // Синхронная часть: если всё нужное в кэше, правки таблицы делаются сразу (до первой отрисовки).
  function cssSync() {
    if (!enabled) return;
    const link = mainLink();
    if (!link) return;
    if (!link.sheet) { link.addEventListener('load', () => applyAll(), { once: true }); return; }
    optimistic = false;
    const k = kOf(link.href);
    const want = themeName(wantDark());
    const entries = cssMap.byK[k];
    if (!entries) {
      cssFailed = false;
      if (want === themeName(initialDark)) return; // подменять нечего, сеть не нужна
      const t = failedAt.get(k);
      if (t && Date.now() - t < RETRY_MS) { cssFailed = true; return; }
      if (building.has(k)) return;
      build(k).then((res) => {
        if (res) { cssMap.byK[k] = res; cssMap.last = k; failedAt.delete(k); saveMap(); }
        else { failedAt.set(k, Date.now()); console.warn('[yt-theme-sync] не удалось собрать CSS другой темы, остаёмся в родной теме YouTube'); }
        scheduleSync(); // компонентам нужно несколько проходов после смены флага темы
      });
      return;
    }
    let st = sheetState.get(link);
    if (st && (st.sheet !== link.sheet || st.entries !== entries)) { revert(st); st = null; } // таблицу или список заменили
    if (!st) {
      st = { sheet: link.sheet, entries, idx: indexLive(link.sheet, entries), native: undefined, journal: [], applied: null };
      sheetState.set(link, st);
    }
    if (st.native === undefined) st.native = voteNative(st.idx, entries); // таблица ещё нетронута: определяем её тему по содержимому
    if (st.native === null) {
      // кэш не подходит живой таблице (другой набор модулей): один раз пересобираем с нуля
      sheetState.delete(link);
      if (!rebuilt.has(k)) { rebuilt.add(k); delete cssMap.byK[k]; cssSync(); return; }
      cssFailed = true; failedAt.set(k, Date.now());
      return;
    }
    cssNative = st.native;
    cssMap.last = k;
    const ok = applyTheme(st, entries, want);
    if (!ok) { revert(st); log('правки не легли на таблицу, откат'); failedAt.set(k, Date.now()); }
    cssFailed = !ok;
    appliedNow = st.applied;
  }

  // Список отличий для новой сборки готовим заранее, в простое после загрузки (один раз на сборку YouTube):
  // тогда первая же смена темы системой проходит мгновенно, без запроса.
  function prefetchSoon() {
    const go = () => {
      if (!enabled || document.hidden) return;
      const link = mainLink();
      if (!link || !link.sheet) return;
      const k = kOf(link.href);
      if (cssMap.byK[k] || building.has(k) || failedAt.has(k)) return;
      build(k).then((res) => {
        if (res) { cssMap.byK[k] = res; cssMap.last = k; failedAt.delete(k); saveMap(); } else failedAt.set(k, Date.now());
      });
    };
    setTimeout(() => (window.requestIdleCallback ? requestIdleCallback(go, { timeout: 10000 }) : go()), 6000);
  }

  // Таблица подгружается во время разбора страницы: подменяем сразу, как она загрузилась.
  function watchLinks() {
    const w = new MutationObserver((muts) => {
      for (const m of muts) for (const n of m.addedNodes) {
        if (n.nodeType === 1 && n.localName === 'link' && SS_RE.test(n.href || '')) {
          if (n.sheet) applyAll(); else n.addEventListener('load', () => applyAll(), { once: true });
        }
      }
    });
    w.observe(document, { childList: true, subtree: true });
    document.addEventListener('DOMContentLoaded', () => setTimeout(() => w.disconnect(), 3000), { once: true });
  }

  // ---------------------------------------------------------------- применение
  function setHtmlAttr(dark) {
    if (!html) return;
    if (html.hasAttribute('dark') !== dark) html.toggleAttribute('dark', dark);
  }

  function syncMeta(dark) {
    const m = document.head && document.head.querySelector('meta[name="theme-color"]');
    if (!m) return;
    const v = dark ? META_COLOR.dark : META_COLOR.light;
    if (m.getAttribute('content') !== v) m.setAttribute('content', v);
  }

  function syncComponents(dark) {
    // Свойства Polymer-компонентов: присваиваем только булевым флагам, которые уже есть и отличаются.
    for (const el of document.querySelectorAll('*')) {
      if (el.tagName.indexOf('-') < 0) continue;
      for (const k of FLAG_PROPS) {
        let v;
        try { v = el[k]; } catch (e) { continue; }
        if (typeof v === 'boolean' && v !== dark) {
          try { el[k] = dark; } catch (e) { /* только для чтения: пропускаем */ }
        }
      }
    }
    // Шапка: родной пересчёт (учитывает, например, режим кинотеатра, где шапка всегда тёмная).
    const app = document.querySelector('ytd-app');
    if (app && typeof app.setMastheadTheme === 'function') {
      try { app.setMastheadTheme(); } catch (e) { /* внутренности YouTube изменились: остаётся прямое присваивание выше */ }
    }
    syncMeta(dark);
    syncContext(dark);
    syncInlineColors(dark);
  }

  function syncInlineColors(dark) {
    const from = dark ? 0 : 1, to = dark ? 1 : 0;
    for (const el of document.querySelectorAll(INLINE_SCOPE)) {
      const st = el.getAttribute('style');
      let n = st;
      for (const pr of PAIRS) {
        const i = n.indexOf(pr[from]);
        if (i >= 0 && (i === 0 || /[;\s]/.test(n[i - 1]))) n = n.slice(0, i) + pr[to] + n.slice(i + pr[from].length);
      }
      if (typeof el.className === 'string' && el.className.indexOf('ytSpecTouchFeedbackShape') >= 0) {
        // цветные «подсветки» аватаров: прозрачность 0.13 в светлой теме и 0.17 в тёмной
        n = n.replace(/(rgba\([^)]*, )0\.1[37]\)/g, '$1' + (dark ? '0.17' : '0.13') + ')');
      }
      if (n !== st) el.setAttribute('style', n);
    }
  }

  function syncContext(dark) {
    try {
      const ctx = PW.ytcfg && PW.ytcfg.get && PW.ytcfg.get('INNERTUBE_CONTEXT');
      if (ctx && ctx.client) ctx.client.userInterfaceTheme = dark ? 'USER_INTERFACE_THEME_DARK' : 'USER_INTERFACE_THEME_LIGHT';
    } catch (e) { /* ytcfg ещё нет: следующий проход */ }
  }

  function applyAll() {
    if (!enabled) return;
    cssSync();
    const dark = shownTheme() === 'dark';
    setHtmlAttr(dark);
    syncComponents(dark);
    if (lastShown !== null && lastShown !== dark) rescroll();
    lastShown = dark;
  }

  // Подложка шапки на странице видео/Shorts включается обработчиком прокрутки (inline opacity у
  // #background) и зависит от темы: после смены темы даём ему отработать ещё раз.
  function rescroll() {
    requestAnimationFrame(() => window.dispatchEvent(new Event('scroll')));
  }

  // Несколько проходов: компоненты создаются и получают свои флаги из данных страницы уже после старта.
  function scheduleSync() {
    if (!enabled) return;
    clearTimeout(syncTimer);
    let n = 0;
    const run = () => {
      applyAll();
      if (++n < 4) syncTimer = setTimeout(run, [0, 400, 1500, 4000][n]);
    };
    run();
  }

  // ---------------------------------------------------------------- наблюдатель за атрибутом
  function startObserver() {
    if (obs || !html) return;
    obs = new MutationObserver(() => {
      if (!enabled || gaveUp) return;
      const dark = shownTheme() === 'dark';
      if (html.hasAttribute('dark') === dark) return;
      // YouTube сам вернул старое значение (например, при навигации): ставим своё и синхронизируем компоненты.
      const now = Date.now();
      fixes = fixes.filter((t) => now - t < 2000);
      fixes.push(now);
      if (fixes.length > 20) { gaveUp = true; console.warn('[yt-theme-sync] YouTube постоянно меняет тему, синхронизация остановлена до перезагрузки'); return; }
      setHtmlAttr(dark);
      syncComponents(dark);
    });
    obs.observe(html, { attributes: true, attributeFilter: ['dark'] });
  }

  function stopObserver() {
    if (obs) { obs.disconnect(); obs = null; }
  }

  // ---------------------------------------------------------------- события
  MQ.addEventListener('change', () => { fixes = []; gaveUp = false; scheduleSync(); });
  for (const ev of ['yt-navigate-finish', 'yt-page-data-updated']) window.addEventListener(ev, () => scheduleSync(), true);
  document.addEventListener('DOMContentLoaded', () => { optimistic = false; scheduleSync(); });
  window.addEventListener('load', () => { scheduleSync(); prefetchSoon(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) scheduleSync(); }); // вкладка могла проспать смену темы системы
  window.addEventListener('pageshow', () => scheduleSync()); // возврат из bfcache мог быть при другой теме системы

  // ---------------------------------------------------------------- меню
  function registerMenu() {
    if (menuId != null && typeof GM_unregisterMenuCommand === 'function') {
      try { GM_unregisterMenuCommand(menuId); } catch (e) { /* ignore */ }
    }
    menuId = GM_registerMenuCommand('Синхронизация темы: ' + (enabled ? 'вкл' : 'выкл'), () => {
      enabled = !enabled;
      GM_setValue('enabled', enabled);
      if (enabled) { fixes = []; gaveUp = false; startObserver(); scheduleSync(); }
      else { stopObserver(); clearTimeout(syncTimer); } // выключено: тему больше не трогаем
      registerMenu();
    });
  }
  registerMenu();
  GM_registerMenuCommand('Тема: состояние (в консоль)', () => {
    const link = mainLink();
    const k = link ? kOf(link.href) : '';
    console.info('[yt-theme-sync] состояние', {
      версия: '1.1.0', система: themeName(wantDark()), показываем: shownTheme(), атрибутDark: document.documentElement.hasAttribute('dark'),
      темаТаблицы: cssNative, применено: appliedNow, исходнаяТемаСтраницы: themeName(initialDark), сборка: k, вКэше: !!cssMap.byK[k],
      сбой: cssFailed, строитсяСейчас: building.has(k), таблиц: ssLinks().length,
    });
  });

  // ---------------------------------------------------------------- старт
  function boot() {
    html = document.documentElement;
    initialDark = html.hasAttribute('dark');
    if (!enabled) return;
    // Если список отличий для последней сборки уже в кэше, таблица будет переведена, как только она загрузится
    // (до первой отрисовки), поэтому нужную тему ставим сразу; иначе остаёмся в родной, пока таблица не переведена.
    optimistic = !!(cssMap.last && cssMap.byK[cssMap.last]);
    setHtmlAttr(shownTheme() === 'dark'); // до первой отрисовки
    startObserver();
    watchLinks();
  }
  if (html) boot();
  else {
    const w = new MutationObserver(() => {
      if (!document.documentElement) return;
      w.disconnect();
      boot();
    });
    w.observe(document, { childList: true });
  }
})();
};

// ---------------------------------------------------------------------- модуль: sidebar
MODULES.sidebar = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';
  if (window !== window.top) return; // чат, встраивания и прочие iframe не трогаем

  const OPEN_DELAY = 150;    // мс — задержка перед выездом меню при наведении
  const CLOSE_DELAY = 300;   // мс — задержка перед закрытием (курсор чуть соскочил — не закрывается)
  const ANIM = 200;          // мс — длительность выезда
  const WIDE_MQ = '(min-width: 1313px)'; // выше этой ширины YouTube умеет «постоянное» меню; ниже — только оверлей

  const html = document.documentElement;
  const $ = (s) => document.querySelector(s);
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  let pinned = !!GM_getValue('pinned', false); // true — полное меню закреплено (родная раскладка YouTube)
  let warming = false;      // идёт «прогрев»: меню рендерится только после первого открытия
  let warmTries = 0;
  let isOpen = false;       // наше наведённое меню выехало
  let openTimer = 0, closeTimer = 0, closingTimer = 0;
  let suppressUntil = 0;    // после клика по пункту не открываем заново, пока страница не сменится
  let suppressUntilLeave = false; // после Esc / клика не открываем, пока курсор не покинет полоску
  const autoToggles = [];   // метки наших автоматических нажатий на гамбургер (защита от зацикливания)

  // ======================================================================
  // Стили
  // ======================================================================
  GM_addStyle(`
    /* выезд полного меню поверх страницы: родной контейнер гида, сдвинутый на место */
    html.ysb-open tp-yt-app-drawer#guide,
    html.ysb-closing tp-yt-app-drawer#guide { z-index: 2040 !important; pointer-events: none !important; }
    html.ysb-open tp-yt-app-drawer#guide #contentContainer,
    html.ysb-closing tp-yt-app-drawer#guide #contentContainer {
      visibility: visible !important; pointer-events: auto !important;
      position: fixed !important; top: 0 !important; left: 0 !important; bottom: 0 !important;
      height: auto !important; width: 240px !important; padding: 0 !important; box-sizing: border-box !important;
      background: var(--ysb-bg, #fff) !important;
      border-right: 1px solid rgba(0, 0, 0, .1);
      box-shadow: 6px 0 24px rgba(0, 0, 0, .28);
      transition: transform ${ANIM}ms cubic-bezier(.2, 0, 0, 1) !important;
    }
    html[dark].ysb-open tp-yt-app-drawer#guide #contentContainer,
    html[dark].ysb-closing tp-yt-app-drawer#guide #contentContainer { box-shadow: 6px 0 28px rgba(0, 0, 0, .7); border-right-color: rgba(255, 255, 255, .1); }
    html.ysb-open tp-yt-app-drawer#guide #contentContainer { transform: translateX(0) !important; }
    html.ysb-closing:not(.ysb-open) tp-yt-app-drawer#guide #contentContainer { transform: translateX(-250px) !important; }
    /* затемнение родного оверлея нам не нужно */
    html.ysb-open tp-yt-app-drawer#guide #scrim,
    html.ysb-closing tp-yt-app-drawer#guide #scrim { visibility: hidden !important; }

    /* --- убираем лишнее из меню (везде, включая оверлей на странице видео). Разделы опознаём по ссылкам, не по тексту --- */
    /* «Навигатор» (обзор): игры, тренды, подкасты, магазин, новости, прямые эфиры, каналы-рубрики */
    ytd-guide-section-renderer:has(a[href^="/gaming"], a[href^="/playables"], a[href^="/feed/trending"], a[href^="/feed/explore"],
      a[href^="/feed/storefront"], a[href^="/podcasts"], a[href^="/feed/news_destination"], a[href="/live"],
      a[href^="/channel/UC-9-kyTW8ZkZNDHQJ6FgpwQ"], a[href^="/channel/UCOpNcN46UbXVtpKMrmU4Abg"], a[href^="/channel/UCEgdi0XIXXZ-qJOFPf4JSKw"]),
    /* «Другие возможности»: Premium, Music, Детям, Studio, Labs */
    ytd-guide-section-renderer:has(a[href^="/premium"], a[href*="music.youtube.com"], a[href*="youtubekids.com"],
      a[href*="studio.youtube.com"], a[href^="/labs"]),
    /* «Жалобы»: сама строка, а раздел — если кроме неё в нём ничего нет (:has внутри :has нельзя, поэтому по числу строк) */
    ytd-guide-entry-renderer:has(a[href^="/reporthistory"]),
    ytd-guide-section-renderer:has(a[href^="/reporthistory"]):not(:has(ytd-guide-entry-renderer:nth-child(2))),
    /* подвал: «О сервисе», «Прессе», «Авторские права», условия и т. д. */
    ytd-guide-renderer #footer { display: none !important; }

    /* --- кнопка «закрепить» вместо ☰ (только там, где работает наша раскладка) --- */
    .ysb-ico { display: none; width: 24px; height: 24px; fill: currentColor; flex: none; pointer-events: none; transform: rotate(45deg); transition: transform 150ms ease; }
    html.ysb-pinned .ysb-ico { transform: none; }
    html.ysb-active #guide-button yt-icon { display: none !important; }
    html.ysb-active #guide-button .ysb-ico { display: block; }
    /* пункт «закрепить» вверху меню — как обычная строка гида */
    .ysb-pin-row { display: none; }
    html.ysb-active .ysb-pin-row {
      display: flex; align-items: center; gap: 24px; box-sizing: border-box; height: 40px; margin: 12px 12px 0; padding: 0 12px;
      border-radius: 10px; cursor: pointer; user-select: none; color: #0f0f0f; font: 400 14px/20px Roboto, Arial, sans-serif;
    }
    html.ysb-active .ysb-pin-row:hover { background: rgba(0, 0, 0, .05); }
    html[dark].ysb-active .ysb-pin-row { color: #f1f1f1; }
    html[dark].ysb-active .ysb-pin-row:hover { background: rgba(255, 255, 255, .1); }
    html.ysb-active .ysb-pin-row .ysb-ico { display: block; }

    /* «прогрев»: пока YouTube первый раз рисует меню, ничего не мелькает */
    html.ysb-warm tp-yt-app-drawer#guide,
    html.ysb-warm tp-yt-app-drawer#guide * { visibility: hidden !important; transition: none !important; }
    html.ysb-warm ytd-page-manager { visibility: hidden !important; }
  `);

  // ======================================================================
  // Состояние YouTube
  // ======================================================================
  const getApp = () => $('ytd-app');
  const getDrawer = () => $('tp-yt-app-drawer#guide');
  const getBurger = () => $('ytd-masthead #guide-button button') || $('ytd-masthead #guide-button') || $('#guide-button');
  const isPersistent = (app) => app.hasAttribute('guide-persistent-and-visible');
  // страница видео и Shorts остаются родными: ни полоски, ни закрепления, ☰ работает как обычно
  const isNative = (app) => app.hasAttribute('is-watch-page') || app.hasAttribute('is-shorts-page');
  const isActive = () => html.classList.contains('ysb-active');
  const canPersist = () => window.matchMedia(WIDE_MQ).matches;
  const guideRendered = () => document.querySelectorAll('tp-yt-app-drawer#guide ytd-guide-entry-renderer').length > 3;
  const stateKey = () => {
    const a = getApp(), d = getDrawer();
    return a && d ? [isPersistent(a), a.hasAttribute('mini-guide-visible'), d.hasAttribute('opened')].join() : '';
  };

  // Программный клик по родному ☰ (isTrusted=false — наш перехватчик его пропускает)
  function clickBurger() {
    const b = getBurger();
    if (b) b.click();
    return !!b;
  }

  // ======================================================================
  // Кнопка «закрепить» (вместо ☰ и строкой вверху меню)
  // ======================================================================
  const RU = /^ru/i.test(document.documentElement.lang || navigator.language || '');
  const KEY = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘B' : 'Ctrl+B';
  const T_PIN = (RU ? 'Закрепить меню' : 'Pin menu');
  const T_UNPIN = (RU ? 'Открепить меню' : 'Unpin menu');
  // Material «push_pin»: закреплено — вертикально, не закреплено — повёрнуто.
  // Строим через DOM: YouTube запрещает innerHTML (Trusted Types).
  const SVGNS = 'http://www.w3.org/2000/svg';
  function makePinSvg() {
    const svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'ysb-ico');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('focusable', 'false');
    const path = document.createElementNS(SVGNS, 'path');
    path.setAttribute('d', 'M16 9V4h1c.55 0 1-.45 1-1s-.45-1-1-1H7c-.55 0-1 .45-1 1s.45 1 1 1h1v5c0 1.66-1.34 3-3 3v2h5.97v7l1 1 1-1v-7H19v-2c-1.66 0-3-1.34-3-3z');
    svg.appendChild(path);
    return svg;
  }

  // сейчас «закреплено»: на широком экране — наш флаг, на узком (только оверлей) — открыт ли родной гид
  function effPinned() {
    if (canPersist()) return pinned;
    const d = getDrawer();
    return !!(d && d.hasAttribute('opened'));
  }

  function refreshPinUI() {
    const on = effPinned();
    html.classList.toggle('ysb-pinned', on && isActive());
    const label = on ? T_UNPIN : T_PIN;
    document.querySelectorAll('#guide-button button').forEach((b) => {
      if (isActive()) {
        if (b.dataset.ysbLabel === undefined) b.dataset.ysbLabel = b.getAttribute('aria-label') || '';
        b.setAttribute('aria-label', label);
        b.setAttribute('title', label + ' (' + KEY + ')');
      } else if (b.dataset.ysbLabel !== undefined) {
        b.setAttribute('aria-label', b.dataset.ysbLabel);
        b.removeAttribute('title');
        delete b.dataset.ysbLabel;
      }
    });
    const row = $('#ysb-pin-row');
    if (row) {
      const sp = row.querySelector('span');
      if (sp.textContent !== label) sp.textContent = label; // только при изменении: иначе наблюдатель за гидом зациклится
      if (row.title !== KEY) row.title = KEY;
    }
  }

  // иконка в обоих ☰ (шапка и заголовок выезжающего меню) и строка вверху меню
  function ensureUI() {
    document.querySelectorAll('#guide-button button').forEach((b) => {
      if (!b.querySelector('.ysb-ico')) b.appendChild(makePinSvg());
    });
    const inner = $('tp-yt-app-drawer#guide #guide-inner-content');
    if (inner && !inner.querySelector('#ysb-pin-row')) {
      const row = document.createElement('div');
      row.id = 'ysb-pin-row';
      row.className = 'ysb-pin-row';
      row.setAttribute('role', 'button');
      row.tabIndex = 0;
      row.appendChild(makePinSvg());
      row.appendChild(document.createElement('span'));
      row.addEventListener('click', (e) => { e.stopPropagation(); togglePinned(); });
      row.addEventListener('keydown', (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); togglePinned(); } });
      inner.insertBefore(row, inner.firstChild);
    }
    refreshPinUI();
  }

  // ======================================================================
  // Закрепление: полное меню в обычной раскладке YouTube
  // ======================================================================
  function setPinned(v) {
    pinned = !!v;
    GM_setValue('pinned', pinned);
  }

  function autoToggle() {
    const now = Date.now();
    while (autoToggles.length && now - autoToggles[0] > 5000) autoToggles.shift();
    if (autoToggles.length >= 3) return; // не получается — не зацикливаемся до следующей навигации
    autoToggles.push(now);
    clickBurger();
    // если клик открыл оверлей вместо смены раскладки — закрываем его обратно
    setTimeout(() => {
      const a = getApp(), d = getDrawer();
      if (!a || !d || warming) return;
      if (d.hasAttribute('opened') && !isPersistent(a)) clickBurger();
    }, 600);
  }

  let syncTimer = 0;
  const scheduleSync = () => { clearTimeout(syncTimer); syncTimer = setTimeout(sync, 60); };

  function sync() {
    const app = getApp();
    if (!app || warming) return;
    const persistent = isPersistent(app);
    // наша раскладка работает только на страницах с постоянным или мини-гидом (не видео, не Shorts)
    const active = !isNative(app) && (persistent || app.hasAttribute('mini-guide-visible'));
    html.classList.toggle('ysb-active', active);
    ensureUI();
    if (!active) { closeMenu(); return; }
    if (persistent && isOpen) closeMenu();
    // приводим раскладку к выбранному режиму (на узком экране постоянного меню нет — ничего не трогаем)
    if (canPersist() && persistent !== pinned) autoToggle();
  }

  // ⌘B / Ctrl+B и кнопка «закрепить»: закрепить / вернуть наведение
  function togglePinned() {
    if (!isActive()) return;
    closeMenu();
    if (canPersist()) {
      setPinned(!pinned);
      sync();
    } else {
      clickBurger(); // узкое окно: «закрепить» = открыть/закрыть родной оверлей-гид
      setTimeout(refreshPinUI, 300);
    }
    refreshPinUI();
  }

  // ======================================================================
  // Выезд меню при наведении
  // ======================================================================
  const INSIDE = 'ytd-mini-guide-renderer, tp-yt-app-drawer#guide #contentContainer';

  async function openMenu() {
    const app = getApp(), d = getDrawer();
    if (!app || !d || isOpen || warming || !isActive()) return;
    if (isPersistent(app) || d.hasAttribute('opened')) return; // уже виден родной гид
    if (document.fullscreenElement || suppressUntilLeave || Date.now() < suppressUntil) return;
    if (!guideRendered()) {
      await warm();
      if (!guideRendered() || !hoverStillInside) return;
    }
    clearTimeout(closingTimer);
    // фон меню = фон страницы текущей темы (светлая / тёмная)
    let bg = getComputedStyle(app).backgroundColor;
    if (!bg || /rgba\(.*,\s*0\)$|transparent/.test(bg)) bg = html.hasAttribute('dark') ? '#0f0f0f' : '#fff';
    html.style.setProperty('--ysb-bg', bg);
    html.classList.remove('ysb-closing');
    html.classList.add('ysb-open');
    isOpen = true;
  }

  function closeMenu() {
    clearTimeout(openTimer); clearTimeout(closeTimer);
    if (!isOpen) return;
    isOpen = false;
    html.classList.remove('ysb-open');
    html.classList.add('ysb-closing'); // контейнер задвигается плавно
    clearTimeout(closingTimer);
    closingTimer = setTimeout(() => html.classList.remove('ysb-closing'), ANIM + 40);
  }

  let hoverStillInside = false;
  document.addEventListener('mouseover', (e) => {
    const t = e.target;
    const inside = !!(t && t.closest && t.closest(INSIDE));
    hoverStillInside = inside;
    if (!inside) suppressUntilLeave = false;
    if (inside) {
      clearTimeout(closeTimer);
      if (!isOpen && !e.buttons && isActive()) { clearTimeout(openTimer); openTimer = setTimeout(openMenu, OPEN_DELAY); }
    } else {
      clearTimeout(openTimer);
      if (isOpen) { clearTimeout(closeTimer); closeTimer = setTimeout(() => closeMenu(), CLOSE_DELAY); }
    }
  }, true);

  // курсор ушёл за окно
  html.addEventListener('mouseleave', () => {
    hoverStillInside = false;
    clearTimeout(openTimer);
    if (isOpen) { clearTimeout(closeTimer); closeTimer = setTimeout(() => closeMenu(), CLOSE_DELAY); }
  });

  // Клик по ☰ (шапка или заголовок меню): на наших страницах это «закрепить», родное действие не выполняется.
  // Перехватываем всю цепочку жестов, иначе Polymer успеет получить mouseup/tap.
  const swallow = (e) => {
    if (!e.isTrusted || !isActive()) return false;
    const t = e.target;
    if (!(t && t.closest && t.closest('#guide-button'))) return false;
    e.stopImmediatePropagation();
    if (e.cancelable) e.preventDefault();
    return true;
  };
  for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend']) {
    document.addEventListener(type, swallow, true);
  }
  document.addEventListener('click', (e) => {
    if (swallow(e)) { togglePinned(); return; }
    // клик по пункту меню — закрываем и не открываем заново, пока курсор не уйдёт
    const t = e.target;
    if (e.isTrusted && isOpen && t && t.closest && t.closest('tp-yt-app-drawer#guide #contentContainer a')) {
      suppressUntil = Date.now() + 800;
      suppressUntilLeave = true;
      closeMenu();
    }
  }, true);

  const onNavigate = () => {
    suppressUntil = Date.now() + 300;
    closeMenu();
    autoToggles.length = 0;
    scheduleSync();
    setTimeout(warm, 800);
  };
  document.addEventListener('yt-navigate-start', () => closeMenu(), true);
  document.addEventListener('yt-navigate-finish', onNavigate, true);
  window.addEventListener('yt-navigate-finish', onNavigate, true);
  window.addEventListener('resize', scheduleSync);

  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && isOpen) { suppressUntilLeave = true; closeMenu(); }
    // ⌘B / Ctrl+B — только там, где работает наша раскладка
    if (e.code !== 'KeyB' || !(e.metaKey || e.ctrlKey) || e.shiftKey || e.altKey || !isActive()) return;
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    e.preventDefault();
    togglePinned();
  }, true);

  GM_registerMenuCommand('📌 Меню YouTube: держать открытым / по наведению', togglePinned);

  // ======================================================================
  // «Прогрев»: полное меню YouTube рисует только после первого открытия.
  // Один раз открываем и закрываем родной гид, пока он скрыт стилями.
  // ======================================================================
  async function warm() {
    if (warming || guideRendered() || warmTries >= 3 || !isActive()) return;
    const app = getApp(), d = getDrawer();
    if (!app || !d || !getBurger()) return;
    warming = true; warmTries++;
    html.classList.add('ysb-warm');
    try {
      const snap = stateKey();
      clickBurger();
      for (let i = 0; i < 60 && !guideRendered(); i++) await sleep(50);
      await sleep(150);
      // вернуть всё как было (с повторной попыткой)
      for (let k = 0; k < 2 && stateKey() !== snap; k++) {
        clickBurger();
        for (let i = 0; i < 16 && stateKey() !== snap; i++) await sleep(50);
      }
      await sleep(200);
    } finally {
      html.classList.remove('ysb-warm');
      warming = false;
      scheduleSync();
    }
  }

  // ======================================================================
  // Запуск: ждём, пока YouTube создаст ytd-app, ☰ и гид
  // ======================================================================
  let ensureTimer = 0;
  const scheduleEnsure = () => { clearTimeout(ensureTimer); ensureTimer = setTimeout(() => { if (!warming) ensureUI(); }, 100); };

  function init() {
    const app = getApp(), drawer = getDrawer();
    if (!app || !getBurger() || !drawer) return false;
    new MutationObserver(scheduleSync).observe(app, { attributes: true, attributeFilter: ['guide-persistent-and-visible', 'mini-guide-visible', 'is-watch-page', 'is-shorts-page'] });
    // гид перерисовывается Polymer'ом: следим, чтобы наши иконка и строка не пропали; и за «opened» (узкий режим)
    new MutationObserver(scheduleEnsure).observe(drawer, { childList: true, subtree: true });
    new MutationObserver(refreshPinUI).observe(drawer, { attributes: true, attributeFilter: ['opened'] });
    scheduleSync();
    setTimeout(warm, 1200);
    return true;
  }

  if (!init()) {
    const mo = new MutationObserver(() => { if (init()) mo.disconnect(); });
    mo.observe(html, { childList: true, subtree: true });
  }
})();
};

// ---------------------------------------------------------------------- запуск
// каждый модуль в своём try/catch; prefix = префикс его ключей в хранилище
function run(name, prefix) {
  const g = R.gm(prefix);
  try { MODULES[name](g.GM_getValue, g.GM_setValue, g.GM_listValues, g.GM_deleteValue, g.GM_addValueChangeListener, g.GM_registerMenuCommand, g.GM_unregisterMenuCommand); } catch (e) { console.error('[' + R.id + ':' + name + ']', e); }
}
function whenReady(f) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(f, 0), { once: true }); else setTimeout(f, 0); }
const EMBED = location.pathname.startsWith('/embed/');   // встроенный плеер на чужих сайтах: только быстрый старт, как у отдельных скриптов
if (R.val('fast')) run('fast', 'fs.');
if (R.val('wheel') && !EMBED) run('wheel');
if (R.val('theme') && !EMBED) run('theme', 'ts.');
if (R.val('sidebar') && !EMBED) run('sidebar', 'sb.');
})();
