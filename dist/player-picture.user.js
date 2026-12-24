// ==UserScript==
// @name         Плеер: картинка
// @namespace    riki.player.picture
// @version      1.5.6
// @description  Дополнение к Плееру: резкость, цвет и масштабирование на видеокарте. Отдельно включаются HDR для огня и бликов, плавное движение и эксперименты. ⌥E вкл/выкл, ⌥C шторка, ⌥H HDR, ⌥M плавность. Нужен WebGPU. После установки один раз откройте настройки: https://example.com/RikiLucy7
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
// @inject-into  content
// @run-at       document-start
// @updateURL    https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/player-picture.user.js
// @downloadURL  https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/player-picture.user.js
// ==/UserScript==

/*
 * Плеер: картинка: собрано tools/build-player-picture.py из kinopub-vx 0.14.1; не править руками. Без «Плеера» ничего не делает.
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
const R = rikiInit(Object.assign({ name: "Плеер: картинка", version: "1.5.6" }, {
    id: 'player-picture', icon: 'M12 3l2.200 6.800L21 12l-6.800 2.200L12 21l-2.200-6.800L3 12l6.800-2.200z', order: 5.2, when: { script: 'player', name: 'Плеер', api: 1, why: 'Нужен «Плеер»' },
    shared: [{ key: 'kinopub.hosts', group: 'Адреса сайтов', type: 'hosts', def: [], label: 'Свой адрес Kinopub', placeholder: 'адрес из строки браузера',
      hint: 'Скрипты Kinopub работают только на этих адресах. Первый в списке используется для ссылок с Кинопоиска.' },
    { key: 'kinopub.skip', group: 'Адреса сайтов', type: 'hosts', def: [], label: 'Где вы ответили «Не здесь»', move: 'kinopub.hosts', moveLabel: 'Включить',
      hint: '«Включить» переносит адрес в список выше. «Убрать»: скрипты снова спросят на этом сайте.' }, { key: 'native.pages', group: 'Плеер', type: 'list', def: [], label: 'Страницы, где оставить плеер сайта', placeholder: 'адрес страницы без https://',
      hint: 'На этих страницах Плеер не включается. Чтобы добавить страницу, откройте на ней меню Violentmonkey и нажмите «Настройки».' }],
    sections: [
      { id: 'main', title: "Картинка", items: [
        { key: 'on', type: 'bool', def: true, live: true, label: 'Включена', hint: 'Выключено: кнопки и обработка исчезают целиком. Сравнить с оригиналом на ходу: ⌥E или шторка ⌥C в плеере.' },
        { key: "pic", gm: 'settings3', path: "on", type: 'bool', def: true, live: true, needs: 'on', label: "Улучшать картинку", hint: "Быстро сравнить с исходным: ⌥E" },
        { key: "auto", gm: 'settings3', path: "auto", type: 'bool', def: true, live: true, needs: 'on', label: "Подстраиваться под сцену", hint: "Сама подбирает силу теней и чёткости под каждую сцену: тёмную, светлую, туманную.", see: true },
        { key: "detail", gm: 'settings3', path: "detail", type: 'range', def: 20, live: true, needs: 'on', label: "Чёткость", hint: "Делает крупные детали и контуры выразительнее. Много может выглядеть неестественно.", min: 0, max: 100, unit: "%", see: true, main: true },
        { key: "sharp", gm: 'settings3', path: "sharp", type: 'range', def: 20, live: true, needs: 'on', label: "Резкость", hint: "Подчёркивает мелкие детали: волосы, ткань, буквы. На слабом видео вместе с ними заметнее и помехи.", min: 0, max: 100, unit: "%", see: true, main: true },
        { key: "shadows", gm: 'settings3', path: "shadows", type: 'range', def: 20, live: true, needs: 'on', label: "Тени", hint: "Осветляет тёмные места, чтобы в них было видно детали.", min: 0, max: 100, unit: "%", see: true, main: true },
        { key: "vibr", gm: 'settings3', path: "vibr", type: 'bool', def: true, live: true, needs: 'on', label: "Живые цвета", hint: "Усиливает бледные цвета сильнее, чем и так яркие. Кожу старается не трогать.", see: true, main: true },
        { key: "vibrance", gm: 'settings3', path: "vibrance", type: 'range', def: 20, live: true, needs: 'vibr', label: "Живые цвета: сила", min: 0, max: 100, unit: "%", see: true },
        { key: "split", gm: 'settings3', path: "split", type: 'bool', def: false, live: true, needs: 'on', label: "Шторка: слева оригинал", hint: "Слева картинка до обработки, справа после. Клавиши ⌥C.", see: true },
        { key: "autoEase", gm: 'settings3', path: "autoEase", type: 'bool', def: true, live: true, needs: 'on', label: "Облегчать, если компьютер не успевает", hint: "Если компьютер не успевает, временно убирает тяжёлые эффекты и потом возвращает. Настройки не меняются.", see: true },
      ] },
      { id: 'panel', title: "Дополнительные возможности", hint: "Включённая возможность получает кнопку в плеере. Выключенная не работает и не нагружает компьютер, её настройки сохраняются.", items: [
        { key: 'btn.vx', type: 'bool', def: true, live: true, needs: 'on', label: 'Картинка (✦)' },
        { key: "gFine", gm: 'settings3', path: "gFine", type: 'bool', def: false, live: true, needs: 'on', label: "Тонкая настройка", hint: "Мелкие настройки, разницу видно редко. Выключено: действуют заводские значения, ваши сохраняются.", see: false },
        { key: "gHdr", gm: 'settings3', path: "gHdr", type: 'bool', def: false, live: true, needs: 'on', label: "HDR", hint: "Блики и огонь ярче белого. Нужен экран с HDR. Выключено: HDR не работает, ⌥H молчит.", see: false },
        { key: "gHfx", gm: 'settings3', path: "gHfx", type: 'bool', def: false, live: true, needs: 'gHdr', label: "Эффекты HDR", hint: "Полосы, ореолы, лучи. Часть портит кадр. Работают только с HDR.", see: false },
        { key: "gSmooth", gm: 'settings3', path: "gSmooth", type: 'bool', def: false, live: true, needs: 'on', label: "Плавность", hint: "Достраивает кадры, движение плавнее. Сильно нагружает видеокарту. Выключено: ⌥M молчит.", see: false },
        { key: "gNets", gm: 'settings3', path: "gNets", type: 'bool', def: false, live: true, needs: 'on', label: "Нейросети и зоны", hint: "Почти не видно, нагрузка заметная. Для опытов.", see: false },
      ] },
      { id: 'more', title: "Картинка: ещё", fold: true, more: true, when: { on: 'on' }, items: [
        { key: "ml", gm: 'settings3', path: "ml", type: 'bool', def: true, live: true, needs: 'on', label: "Объём", hint: "Усиливает крупные переходы света, кадр выглядит объёмнее.", see: true },
        { key: "volume", gm: 'settings3', path: "volume", type: 'range', def: 20, live: true, needs: 'ml', label: "Объём: сила", min: 0, max: 100, unit: "%", see: true },
        { key: "dehazeOn", gm: 'settings3', path: "dehazeOn", type: 'bool', def: false, live: true, needs: 'on', label: "Убирать дымку", hint: "Возвращает контраст в тумане и дымке. Сильно меняет картинку, в тёмных сценах отключается сама.", see: true },
        { key: "dehaze", gm: 'settings3', path: "dehaze", type: 'range', def: 50, live: true, needs: 'dehazeOn', label: "Дымка: сила", min: 0, max: 100, unit: "%", see: true },
        { key: "tone", gm: 'settings3', path: "tone", type: 'bool', def: true, live: true, needs: 'on', label: "Свет и контраст", hint: "Своя яркость, контраст и насыщенность поверх остальных настроек.", see: true },
        { key: "bgamma", gm: 'settings3', path: "bgamma", type: 'range', def: 5, live: true, needs: 'tone', label: "Яркость", hint: "Делает средние тона светлее или темнее. Чёрное и белое остаются на месте.", min: -100, max: 100, unit: "", see: true },
        { key: "bcontrast", gm: 'settings3', path: "bcontrast", type: 'range', def: 5, live: true, needs: 'tone', label: "Контраст", hint: "Разница между светлым и тёмным.", min: -100, max: 100, unit: "", see: true },
        { key: "bsat", gm: 'settings3', path: "bsat", type: 'range', def: 5, live: true, needs: 'tone', label: "Насыщенность", hint: "Делает все цвета сразу ярче или бледнее.", min: -100, max: 100, unit: "", see: true },
        { key: "grain", gm: 'settings3', path: "grain", type: 'range', def: 20, live: true, needs: 'on', label: "Зерно", hint: "Добавляет мелкий шум, похожий на плёнку. На малых значениях почти не виден.", min: 0, max: 100, unit: "%", see: true },
        { key: "scaler", gm: 'settings3', path: "scaler", type: 'choice', def: 2, live: true, needs: 'on', label: "Увеличение", hint: "Как растянуть видео на весь экран. Чем резче, тем больше нагрузка.", see: true, warn: [1, "gFine", "Для «Среднего» включите «Тонкую настройку»"], options: [[0, "Как в браузере"], [1, "Среднее (бикубическое)"], [2, "Чёткое (Lanczos)"], [4, "Самое резкое (RAVU)"]] },
      ] },
      { id: 'fine', title: "Тонкая настройка", fold: true, more: true, hint: "Эти настройки меняют картинку мало.", when: [{ on: 'on' }, { on: 'gFine', why: 'Сначала включите «Тонкая настройка» в разделе «Дополнительные возможности»' }], items: [
        { key: "radius", gm: 'settings3', path: "radius", type: 'choice', def: 1, live: true, needs: 'on', label: "Размер деталей у «Чёткости»", hint: "Какие детали усиливает «Чёткость». Смотрите на лицо крупным планом или кирпичную стену при «Чёткости» от 60. На обычных 30 почти не видно.", see: true, options: [[0, "Мелкие"], [1, "Средние"], [2, "Крупные"]] },
        { key: "sharpMode", gm: 'settings3', path: "sharpMode", type: 'choice', def: 0, live: true, needs: 'on', label: "Вид резкости", hint: "«Сильная» заметнее и тяжелее. Смотрите на волосы, траву и ткань крупным планом.", see: true, options: [[0, "Обычная"], [1, "Сильная"]] },
        { key: "fineOn", gm: 'settings3', path: "fineOn", type: 'bool', def: false, live: true, needs: 'on', label: "Фактура", hint: "Усиливает самые мелкие детали. Смотрите на титры, ткань, кору дерева. Очень похоже на «Резкость».", see: true },
        { key: "fine", gm: 'settings3', path: "fine", type: 'range', def: 50, live: true, needs: 'fineOn', label: "Фактура: сила", min: 0, max: 100, unit: "%", see: true },
        { key: "chroma", gm: 'settings3', path: "chroma", type: 'bool', def: true, live: true, needs: 'on', label: "Чёткие границы цвета", hint: "Убирает размытость цвета на границах. Смотрите на красную или синюю надпись, яркую одежду на тёмном фоне. В остальных сценах не видно.", see: true },
        { key: "chromaK", gm: 'settings3', path: "chromaK", type: 'range', def: 100, live: true, needs: 'chroma', label: "Границы цвета: сила", hint: "Сила предыдущего пункта. Разницы почти никогда не видно, оставьте 100.", min: 0, max: 100, unit: "%", see: true },
        { key: "deband", gm: 'settings3', path: "deband", type: 'bool', def: true, live: true, needs: 'on', label: "Убирать ступеньки на градиентах", hint: "Сглаживает ступеньки. Смотрите на вечернее небо, дым, тёмную стену, луч фонаря. Где ступенек нет, ничего не меняет.", see: true },
        { key: "scalerK", gm: 'settings3', path: "scalerK", type: 'range', def: 100, live: true, needs: 'on', label: "Сила способа увеличения", hint: "100 = способ увеличения работает полностью, 0 = как в браузере. Смотрите на титры и мелкие буквы, когда видео меньше экрана.", min: 0, max: 100, unit: "%", see: true },
        { key: "snap", gm: 'settings3', path: "snap", type: 'bool', def: true, live: true, needs: 'on', label: "По точкам экрана", hint: "Рисует кадр ровно по точкам экрана. Выключайте, только если у края видна полоска.", see: true },
        { key: "pf", gm: 'settings3', path: "pf", type: 'bool', def: true, live: true, needs: 'on', label: "Учитывать фильтры сайта", hint: "Если сайт или другой скрипт меняет цвета видео, сохраняет это. Обычно разницы нет.", see: true },
        { key: "bypass", gm: 'settings3', path: "bypass", type: 'bool', def: true, live: true, needs: 'on', label: "Без обработки показывать само видео", hint: "Когда все настройки на нуле, показывает исходное видео и не тратит видеокарту. На картинку не влияет.", see: true },
      ] },
      { id: 'hdr', title: "HDR", fold: true, more: true, hint: "Блики, лампы и огонь ярче белого. Нужен экран с HDR.", when: [{ on: 'on' }, { on: 'gHdr', why: 'Сначала включите «HDR» в разделе «Дополнительные возможности»' }], items: [
        { key: "hdr", gm: 'settings3', path: "hdr", type: 'bool', def: false, live: true, needs: 'on', label: "HDR для бликов и огня", hint: "Показывает блики, лампы и огонь ярче обычного белого. Нужен экран с HDR. Клавиши ⌥H.", see: true, main: true },
        { key: "hdrStr", gm: 'settings3', path: "hdrStr", type: 'range', def: 60, live: true, needs: 'hdr', label: "Блики", hint: "Насколько ярче становятся маленькие яркие точки: искры, лампы, отблески.", min: 0, max: 100, unit: "%", see: true },
        { key: "hdrFire", gm: 'settings3', path: "hdrFire", type: 'range', def: 70, live: true, needs: 'hdr', label: "Огонь и вспышки", hint: "Насколько ярче становятся огонь, взрывы и вспышки.", min: 0, max: 100, unit: "%", see: true },
        { key: "hdrGlow", gm: 'settings3', path: "hdrGlow", type: 'range', def: 20, live: true, needs: 'hdr', label: "Свечение", hint: "Мягкий свет вокруг самых ярких мест.", min: 0, max: 100, unit: "%", see: true },
        { key: "hdrCeil", gm: 'settings3', path: "hdrCeil", type: 'range', def: 30, live: true, needs: 'hdr', label: "Предел яркости", hint: "Во сколько раз самое яркое место может быть ярче белого. Больше, чем умеет экран, не будет.", min: 15, max: 40, unit: "", see: true, div: 10 },
        { key: "hdrZone", gm: 'settings3', path: "hdrZone", type: 'bool', def: true, live: true, needs: 'hdr', label: "Не трогать субтитры", hint: "Не делает ярче низ кадра, чтобы субтитры не слепили.", see: true },
        { key: "hdrCs", gm: 'settings3', path: "hdrCs", type: 'bool', def: true, live: true, needs: 'hdr', label: "Темнее вокруг огня", hint: "Немного затемняет место вокруг огня, чтобы он казался ярче. Почти не видно.", see: true },
        { key: "hdrSnd", gm: 'settings3', path: "hdrSnd", type: 'bool', def: true, live: true, needs: 'hdr', label: "Вспышка по звуку", hint: "Вспышка ярче, если вместе с ней слышен удар. Нужно дополнение «Плеер: звук».", see: true },
        { key: "hdrSplit", gm: 'settings3', path: "hdrSplit", type: 'bool', def: true, live: true, needs: 'hdr', label: "Шторка: слева без HDR", hint: "При включённом HDR слева на шторке та же картинка без HDR, а не исходное видео.", see: true },
        { key: "hdrIdle", gm: 'settings3', path: "hdrIdle", type: 'bool', def: true, live: true, needs: 'hdr', label: "Отдыхать без огня и бликов", hint: "Пока в кадре нет огня и бликов, HDR отдыхает и экономит видеокарту. На картинку не влияет.", see: true },
      ] },
      { id: 'film', title: "Эффекты HDR", fold: true, more: true, hint: "Часть эффектов портит кадр.", when: [{ on: 'on' }, { on: 'gHfx', why: 'Сначала включите «Эффекты HDR» в разделе «Дополнительные возможности»' }, { on: 'hdr', why: 'Сначала включите «HDR для бликов и огня»' }], items: [
        { key: "xStreak", gm: 'settings3', path: "xStreak", type: 'bool', def: false, live: true, needs: 'on', label: "Полосы от огней", hint: "Горизонтальные полосы света от ярких точек, как у кинообъективов.", see: true },
        { key: "xStreakV", gm: 'settings3', path: "xStreakV", type: 'range', def: 50, live: true, needs: 'xStreak', label: "Полосы: сила", min: 0, max: 100, unit: "%", see: true },
        { key: "xStreakL", gm: 'settings3', path: "xStreakL", type: 'range', def: 50, live: true, needs: 'xStreak', label: "Полосы: длина", min: 0, max: 100, unit: "%", see: true },
        { key: "xBloom", gm: 'settings3', path: "xBloom", type: 'bool', def: false, live: true, needs: 'on', label: "Ореол взрыва", hint: "Широкое свечение вокруг взрывов и большого огня. Без огня ничего не меняет.", see: true },
        { key: "xBloomV", gm: 'settings3', path: "xBloomV", type: 'range', def: 50, live: true, needs: 'xBloom', label: "Ореол: сила", min: 0, max: 100, unit: "%", see: true },
        { key: "xRays", gm: 'settings3', path: "xRays", type: 'bool', def: false, live: true, needs: 'on', label: "Лучи", hint: "Лучи от самых ярких мест. Может испортить кадр: серая муть даже днём.", see: true },
        { key: "xRaysV", gm: 'settings3', path: "xRaysV", type: 'range', def: 50, live: true, needs: 'xRays', label: "Лучи: сила", min: 0, max: 100, unit: "%", see: true },
        { key: "xRaysL", gm: 'settings3', path: "xRaysL", type: 'range', def: 60, live: true, needs: 'xRays', label: "Лучи: длина", min: 0, max: 100, unit: "%", see: true },
        { key: "xAfter", gm: 'settings3', path: "xAfter", type: 'bool', def: false, live: true, needs: 'on', label: "След искр", hint: "Искры и огонь оставляют след. Может испортить кадр: рваные края у огня.", see: true },
        { key: "xAfterL", gm: 'settings3', path: "xAfterL", type: 'range', def: 40, live: true, needs: 'xAfter', label: "След: длина", min: 0, max: 100, unit: "%", see: true },
        { key: "xHeat", gm: 'settings3', path: "xHeat", type: 'bool', def: false, live: true, needs: 'on', label: "Жар огня", hint: "Чуть другая середина пламени. Почти не видно, смотрите на большой огненный шар.", see: true },
        { key: "xHeatV", gm: 'settings3', path: "xHeatV", type: 'range', def: 50, live: true, needs: 'xHeat', label: "Жар: сила", min: 0, max: 100, unit: "%", see: true },
        { key: "xDirt", gm: 'settings3', path: "xDirt", type: 'bool', def: false, live: true, needs: 'on', label: "Грязная линза", hint: "Пятна и дуги поверх взрыва, как на грязном объективе. Может испортить кадр.", see: true },
        { key: "xDirtV", gm: 'settings3', path: "xDirtV", type: 'range', def: 50, live: true, needs: 'xDirt', label: "Линза: сила", min: 0, max: 100, unit: "%", see: true },
        { key: "hdrPre", gm: 'settings3', path: "hdrPre", type: 'bool', def: false, live: true, needs: 'on', label: "Темнее перед ударом", hint: "Перед громким ударом кадр на миг темнеет. Срабатывает и там, где вспышки нет: может мигать.", see: true },
      ] },
      { id: 'smooth', title: "Плавность", fold: true, more: true, hint: "Кадры достраиваются до частоты экрана.", when: [{ on: 'on' }, { on: 'gSmooth', why: 'Сначала включите «Плавность» в разделе «Дополнительные возможности»' }], items: [
        { key: "frc", gm: 'settings3', path: "frc", type: 'choice', def: 0, live: true, needs: 'on', label: "Качество", hint: "Достраивает промежуточные кадры, движение становится плавнее. Тяжёлое. Клавиши ⌥M. «Обычная»: лучший выбор. «Тщательная»: немного точнее у краёв, нагрузка почти вдвое больше. «Только проезды»: в обычных сценах ничего не меняет.", see: true, main: true, options: [...[[0, "Выключена"], [1, "Только проезды камеры"], [2, "Обычная"], [3, "Тщательная"]], ...((() => { try { const s = GM_getValue('settings3', null) || {}; return !!GM_getValue('rife:have', 0) || s.frc >= 4 || s.frcLast >= 4; } catch (e) { return false; } })() ? [[6, "Нейросеть: кусками (эксперимент)"], [4, "Нейросеть: быстрая (эксперимент)"], [5, "Нейросеть: подробная (эксперимент)"]] : [])] },
        { key: "frcClean", gm: 'settings3', path: "frcClean", type: 'range', def: 40, live: true, when: { on: 'frc', why: 'Сначала выберите уровень плавности' }, label: "Чистота вместо плавности", hint: "Ближе к «чище»: в сложных местах показывается настоящий кадр, меньше искажений, но движение менее плавное.", min: 0, max: 100, unit: "%", see: true, main: true, step: 5 },
        { key: "frcFps", gm: 'settings3', path: "frcFps", type: 'choice', def: 0, live: true, when: { on: 'frc', why: 'Сначала выберите уровень плавности' }, label: "Частота", see: true, options: [[0, "Как у экрана"], [60, "60"], [48, "48"], [30, "30"]] },
        { key: "frcChaos", gm: 'settings3', path: "frcChaos", type: 'bool', def: true, live: true, when: { on: 'frc', why: 'Сначала выберите уровень плавности' }, label: "Не достраивать хаотичные сцены", hint: "В драках и мельтешении показывает настоящие кадры вместо рваных. Оставьте включённым.", see: true },
        { key: "frcAdj", gm: 'settings3', path: "frcAdj", type: 'range', def: 0, live: true, when: { on: 'frc', why: 'Сначала выберите уровень плавности' }, label: "Сдвиг звука, мс", hint: "Сдвиг звука, если при включённой плавности он расходится с картинкой.", min: -60, max: 60, unit: "", see: true },
      ] },
      ...((() => { try { const s = GM_getValue('settings3', null) || {}; return !!GM_getValue('rife:have', 0) || s.frc >= 4 || s.frcLast >= 4; } catch (e) { return false; } })() ? [
      { id: 'rife', title: "Плавность: нейросеть RIFE", fold: true, more: true, with: 'gSmooth', into: 'check', hint: "Действует на уровнях с нейросетью.", when: [{ on: 'on' }, { on: 'gSmooth', why: 'Сначала включите «Плавность» в разделе «Дополнительные возможности»' }], items: [
        { key: 'rife', type: 'view', see: true, label: 'Загрузка моделей', hint: 'Файл модели загружается в панели плеера «Плавность».' },
        { key: "rfDs", gm: 'settings3', path: "rfDs", type: 'choice', def: 0, live: true, when: { on: 'frc', why: 'Сначала выберите уровень с RIFE' }, label: "Разрешение сети", hint: "Насколько подробный кадр получает нейросеть. Подробнее = намного тяжелее.", see: true, options: [[0, "По уровню"], [4, "1/4"], [2, "1/2"], [1, "Полное"]] },
        { key: "tlPct", gm: 'settings3', path: "tlPct", type: 'choice', def: 5, live: true, when: { on: 'frc', eq: 6, why: 'Сначала выберите уровень «Нейросеть: кусками»' }, label: "Куски: доля кадра", hint: "Какую часть кадра считает нейросеть. Больше = тяжелее.", see: true, options: [[2, "2%"], [5, "5%"], [10, "10%"], [20, "20%"]] },
      ] },
      ] : []),
      { id: 'zones', title: "Нейросети и зоны", fold: true, more: true, hint: "Почти не видно, нагрузка заметная.", when: [{ on: 'on' }, { on: 'gNets', why: 'Сначала включите «Нейросети и зоны» в разделе «Дополнительные возможности»' }], items: [
        { key: "zn", gm: 'settings3', path: "zn", type: 'bool', def: false, live: true, needs: 'on', label: "Резкость по зонам", hint: "Резкость только там, где есть контуры, а не на размытом фоне. Почти не видно.", see: true },
        { key: "znStr", gm: 'settings3', path: "znStr", type: 'range', def: 100, live: true, needs: 'zn', label: "Зоны: сила", min: 0, max: 100, unit: "%", see: true },
        { key: "zb", gm: 'settings3', path: "zb", type: 'bool', def: false, live: true, needs: 'on', label: "Задний план", hint: "Чистит пережатый фон. На титрах может испортить буквы.", see: true },
        { key: "zbStr", gm: 'settings3', path: "zbStr", type: 'range', def: 50, live: true, needs: 'zb', label: "Задний план: сила", min: 0, max: 100, unit: "%", see: true },
        { key: "nnFire", gm: 'settings3', path: "nnFire", type: 'bool', def: false, live: true, needs: 'on', label: "Нейросеть на огне", hint: "Чистит огонь от квадратиков сжатия. Почти не видно, тяжёлое.", see: true },
        { key: "nnBlik", gm: 'settings3', path: "nnBlik", type: 'bool', def: false, live: true, needs: 'nnFire', label: "Нейросеть на бликах", hint: "То же на бликах. Работает только вместе с «На огне», почти не видно.", see: true },
        { key: "nnText", gm: 'settings3', path: "nnText", type: 'bool', def: false, live: true, needs: 'on', label: "Нейросеть на тексте", hint: "Чистит края букв. Видно на титрах, в остальном нет. Тяжёлое.", see: true },
        { key: "nnFace", gm: 'settings3', path: "nnFace", type: 'bool', def: false, live: true, needs: 'on', label: "Нейросеть на лицах", hint: "Чистит лица. Почти не видно, самое тяжёлое.", see: true },
        { key: "nnUL", gm: 'settings3', path: "nnUL", type: 'bool', def: false, live: true, needs: 'on', label: "Мощная сеть", hint: "Сеть побольше, для сильной видеокарты. Почти не видно, очень тяжёлое.", see: true },
        { key: "nnBig", gm: 'settings3', path: "nnBig", type: 'bool', def: false, live: true, needs: 'on', label: "До 30% кадра", hint: "Обрабатывает вдвое больше кадра. Тяжёлое.", see: true },
      ] },
      { id: 'menu', title: "Что ещё показывать в меню плеера", fold: true, more: true, when: { on: 'on' }, items: [
        { key: 'stat', type: 'view', see: true, label: "Строка состояния в панелях" },
        { key: 'reset', type: 'view', see: true, label: "Кнопка «Сбросить»" },
      ] },
      { id: 'check', title: "Для проверки", fold: true, quiet: true, more: true, hint: "Для обычного просмотра не нужно.", items: [
        { key: "hdrMask", gm: 'settings3', path: "hdrMask", type: 'bool', def: false, live: true, when: [{ on: 'on' }, { on: 'gHfx', why: 'Сначала включите «Эффекты HDR»' }, { on: 'hdr', why: 'Сначала включите «HDR для бликов и огня»' }], label: "Показать, что стало ярче", hint: "Красит места, которые HDR делает ярче. Только для проверки, смотреть фильм так нельзя.", see: true },
        { key: "hdrRing", gm: 'settings3', path: "hdrRing", type: 'bool', def: false, live: true, when: [{ on: 'on' }, { on: 'gHfx', why: 'Сначала включите «Эффекты HDR»' }, { on: 'hdr', why: 'Сначала включите «HDR для бликов и огня»' }], label: "Записывать для пометок", hint: "Хранит последние 2 секунды, чтобы ⌥B сохранил место, где HDR ошибся. Для разбора ошибок.", see: true },
        { key: "frcDbg", gm: 'settings3', path: "frcDbg", type: 'choice', def: 0, live: true, when: [{ on: 'on' }, { on: 'gSmooth', why: 'Сначала включите «Плавность»' }, { on: 'frc', why: 'Сначала выберите уровень плавности' }], label: "Показать расчёт движения", hint: "Показывает, как считается движение. Только для проверки.", see: true, options: [[0, "Выключено"], [1, "Векторы"], [2, "Доверие"], [3, "Кандидат"], [4, "Маска"], [5, "Куски"]] },
        { key: "znDbg", gm: 'settings3', path: "znDbg", type: 'choice', def: 0, live: true, when: [{ on: 'on' }, { on: 'gNets', why: 'Сначала включите «Нейросети и зоны»' }], label: "Показать зоны", hint: "Показывает, где и что изменилось. Только для проверки.", see: true, options: [[0, "Выключено"], [1, "Зоны"], [2, "Разница ×8"]] },
        { key: "nums", gm: 'settings3', path: "nums", type: 'bool', def: false, live: true, needs: 'on', label: "Показывать числа в панелях", hint: "Нагрузка на видеокарту, размеры и другие технические числа внизу панелей.", see: false },
        { key: "frcVec", gm: 'settings3', path: "frcVec", type: 'bool', def: true, live: true, when: [{ on: 'on' }, { on: 'gSmooth', why: 'Сначала включите «Плавность»' }, { on: 'frc', why: 'Сначала выберите уровень плавности' }], label: "Точные векторы", hint: "Точнее следит за движением. Почти не видно, оставьте включённым.", see: true },
        { key: "frcHalf", gm: 'settings3', path: "frcHalf", type: 'bool', def: false, live: true, when: [{ on: 'on' }, { on: 'gSmooth', why: 'Сначала включите «Плавность»' }, { on: 'frc', why: 'Сначала выберите уровень плавности' }], label: "Подробный расчёт", hint: "Подробнее считает движение. Разницы не нашли, нагрузка больше.", see: true },
        { key: "tlF32", gm: 'settings3', path: "tlF32", type: 'bool', def: false, live: true, when: [{ on: 'on' }, { on: 'gSmooth', why: 'Сначала включите «Плавность»' }, { on: 'frc', eq: 6, why: 'Сначала выберите уровень «Нейросеть: кусками»' }], label: "Куски: точность f32", hint: "Точнее считает. На глаз не видно, тяжелее.", see: true },
        { key: "tlMode", gm: 'settings3', path: "tlMode", type: 'choice', def: 0, live: true, when: [{ on: 'on' }, { on: 'gSmooth', why: 'Сначала включите «Плавность»' }, { on: 'frc', eq: 6, why: 'Сначала выберите уровень «Нейросеть: кусками»' }], label: "Куски: запуск сети", hint: "«Для каждого кадра» точнее и до трёх раз тяжелее.", see: true, options: [[0, "Один на пару кадров"], [1, "Для каждого кадра"]] },
        { key: "tlPred", gm: 'settings3', path: "tlPred", type: 'bool', def: true, live: true, when: [{ on: 'on' }, { on: 'gSmooth', why: 'Сначала включите «Плавность»' }, { on: 'frc', eq: 6, why: 'Сначала выберите уровень «Нейросеть: кусками»' }], label: "Куски: выбирать по прошлой паре", hint: "Выбирает места по прошлому кадру. Быстрее, но иногда ошибается.", see: true },
      ] },
    ],
  }));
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
R.whenOn(() => rikiBridge(R, PAGE_CODE, {"keys": ["settings3"], "libs": [], "reload": true}));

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
//   addButton({ name, index, html })                  кнопка в правом ряду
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
    s.textContent = '.rk-no{display:none!important}.rk-more{display:block;margin-top:10px;font-size:12px;line-height:1.4;color:#a3a4ae!important;text-decoration:none!important;cursor:pointer}.rk-more:hover,.rk-more:focus-visible{color:#fff!important;text-decoration:underline!important}';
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
    const u = player(), want = !!u && R.val(o.key) && fits(u);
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

// ---------------------------------------------------------------------- модуль: vx
MODULES.vx = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';
  const ownBridge = (k, v) => { Object.defineProperty(window, k, { configurable: true, enumerable: true, get: () => v, set() { /* старый отдельный скрипт *∕ } }); };
  if (!navigator.gpu) return;

  // ======================================================================
  // Настройки
  // ======================================================================
  const DEFAULTS = {
    on: true, auto: true, deband: true, detail: 20, radius: 1, sharp: 20, shadows: 20, grain: 20, split: false,
    chroma: true, chromaK: 100,          // чёткий цвет (joint bilateral по яркости)
    vibr: true, vibrance: 20,            // живые цвета
    dehazeOn: false, dehaze: 50,         // дымка (dark channel prior)
    ml: true, volume: 20,               // «Объём»: крупная яркость (середина между объектами)
    fineOn: false, fine: 50,             // «Фактура»: мелкая текстура 3×3 («Тонкая настройка»)
    sharpMode: 0,                        // 0 = RCAS, 1 = Adaptive Sharpen
    more: false,                         // раскрыт ли раздел «Ещё»
    // «База» (всё по умолчанию нейтрально: картинка как у обычного <video>)
    baseOpen: true,                      // раскрыт ли раздел «База»
    snap: true,                          // холст по пикселям экрана (без субпиксельной передискретизации браузером)
    pf: true,                            // переносить на холст CSS-фильтры страницы с <video> (например, «Резкость видео»)
    bypass: true,                        // если все эффекты по нулям, показывать исходное видео, а не холст
    scaler: 2,                           // 0 = билинейное (как в браузере), 1 = бикубическое (Catmull-Rom), 2 = Lanczos-2 (приведение обработанного кадра к размеру экрана)
    scalerK: 100,                        // сила фильтра масштабирования (смесь с билинейным)
    tone: true, bgamma: 5, bcontrast: 5, bsat: 5,    // «Свет и контраст»: яркость (гамма) / контраст / насыщенность, -100..100, 0 = без изменений
    autoEase: true,                      // авто-облегчение: при просадках по шагам отключает тяжёлое (Adaptive → RCAS, Фактура, дымка)
    // HDR: блики и источники света выше диффузного белого (белая точка = 1.0, кожа/стены/небо/субтитры не меняются)
    hdr: false,                          // выключено по умолчанию: холст остаётся в обычном формате
    hdrStr: 60,                          // «Блики» 0..100: искры, лампы, вспышки (60% ≈ почти до потолка; 0 и «Огонь» 0 = как без HDR)
    hdrFire: 70,                         // «Огонь» 0..100: крупное яркое тёплое (огненные шары, взрывы, крупные вспышки)
    hdrGlow: 20,                         // «Свечение» 0..100: лёгкое свечение вокруг сильных источников (в HDR-значениях)
    hdrCeil: 30,                         // «Потолок ×» в десятых: 15..40 = ×1.5..×4.0 от диффузного белого (в линейном свете)
    hdrV: 4,                             // версия настроек HDR (при смене сбрасывает сохранённые потолок и свечение на новые значения по умолчанию)
    hdrZone: true,                       // не трогать нижнюю часть кадра (вшитые субтитры)
    hdrSplit: true,                      // шторка при HDR: слева тот же кадр без HDR (а не исходное видео)
    hdrMask: false,                      // показать маску (для настройки)
    hdrOpen: false,                      // раскрыт ли раздел «HDR»
    hdrRing: false,                      // пока HDR работает, держать кольцевой буфер последних ~2 с для пометок ⌥B («тут лажа»)
    hdrIdle: true,                       // HDR по требованию: нет бликов/огня/вспышки дольше HDR_IDLE_MS -> обычный холст (или само видео, если всё остальное по нулям)
    hdrCs: true,                         // противотень (Корнсвит): окружение огня и бликов чуть темнее, источник кажется ярче без лишних нитов
    hdrSnd: true,                        // звук подтверждает вспышку (нужен «Kinopub: звук» 0.3+): удар в басу поднимает потолок и свечение канала «Вспышка»; без удара всё как раньше
    hdrPre: false,                       // предвспышка: перед ударом (виден в звуке заранее только при плавности) кадр на мгновение чуть темнее
    // «Эксперименты» (поверх HDR; всё выключено, выключенное не стоит ничего)
    xOpen: false,
    xBloom: false, xBloomV: 50,          // широкий мягкий ореол взрыва (по маскам огня и вспышки)
    xStreak: false, xStreakV: 50, xStreakL: 50,   // анаморфные горизонтальные полосы от точечных источников
    xAfter: false, xAfterL: 40,          // послесвечение искр (след)
    xHeat: false, xHeatV: 50,            // жар ядра пламени и локальный контраст по маске огня
    xDirt: false, xDirtV: 50,            // грязная линза: проступает при ярком взрыве
    xRays: false, xRaysV: 50, xRaysL: 60,         // лучи света (god rays) от самых сильных источников
    hdrForce: false,                     // служебное: считать экран HDR-способным, даже если браузер говорит нет
    // Плавность (интерполяция кадров): отдельная кнопка рядом с ✦
    frc: 0, frcLast: 2,                  // уровень 0..6 (0 = выкл, ровно прежний путь; 6 = «Классика + RIFE (куски)»), последний включённый уровень (для ⌥M)
    frcFps: 0,                           // целевая частота: 0 = авто (частота экрана), иначе 60 / 48 / 30
    frcDbg: 0,                           // отладка: 0 нет, 1 векторы, 2 доверие, 3 выбранный кандидат, 4 маска чистоты, 5 куски RIFE (рамки блоков)
    frcClean: 40,                        // «Плавность ↔ Чистота» 0..100: 0 = как в 0.11.1, выше = сомнительные места показывают ближайший настоящий кадр
    frcVec: true,                        // точнее векторы: предсказатель из прошлого потока на грубом уровне + медиана 3×3 (только выбросы)
    frcChaos: true,                      // отказ на хаотичных сценах: плавно уходит в повтор кадра и возвращается медленнее (при «Чистота» > 0)
    frcHalf: false,                      // «Классика» тоже уточняет поток на 1/2 кадра (дороже)
    frcAdj: 0,                           // подстройка задержки звука, мс
    rfDs: 0,                             // RIFE: во сколько раз уменьшать кадр для сети (0 = по уровню: 4 → 1/4, 5 → 1/2; 1 = полный кадр)
    tlPred: true,                        // куски RIFE: тайлы по карте прошлой пары (быстрее на ~10 мс), false = ждать карту этой пары
    tlPct: 5,                            // куски RIFE (уровень 6): доля тайлов 64 px, на которых считается сеть: 2 / 5 / 10 / 20 %
    tlMode: 0,                           // 0 = один прогон сети на пару (t = ½, поток масштабируется), 1 = на каждое t (до 3 положений)
    tlF32: false,                        // сеть кусков в f32 (по умолчанию f16, если у GPU есть shader-f16)
    // Резкость по зонам и нейро-режимы (секция в панели плавности; всё выкл, выключенное не стоит ничего)
    zn: false, znStr: 100, znDbg: 0,     // зоны: сила 0..100 %, отладка 0 нет / 1 зоны / 2 разница ×8
    nnFire: false, nnBlik: false, nnText: false, nnFace: false,   // сети: огонь (и блики), текст, лица
    nnUL: false, nnBig: false,           // «Мощный» (Anime4K UL вместо Soft_M/M/VL), лимит 30% кадра вместо 15%
    zb: false, zbStr: 50,                // «Задний план»: пережатый фон (deblock + средние частоты), сила 0..100 %
    // выключатели кнопок в плеере (что в какой группе: groups.js); «Картинка» ✦ есть всегда
    gFine: false, gHdr: false, gHfx: false, gSmooth: false, gNets: false,
    gV: 1,                               // версия раскладки по группам (перенос настроек 1.3.x — один раз)
    nums: false,                         // числа в панелях (время GPU, размеры, доли кадра)
  };
  const RADII = [3, 6, 12];            // σ guided filter в пикселях кадра 1/4 (×4 = в пикселях видео)
  const RADIUS_NAMES = ['Мелкий', 'Средний', 'Крупный'];
  const GUIDED_EPS = 0.006;            // чем меньше, тем строже держит контуры (меньше ореолов)
  const MAX_OUT_W = 3840;
  const STATS_EVERY = 3;               // анализ сцены раз в N кадров
  const HDR_IDLE_MS = 4000;              // HDR по требованию: столько мс без источников (усиление ≤ HDR_IDLE_G, нет огня и вспышки) -> HDR-вывод отдыхает
  const HDR_IDLE_G = 1.02;
  // 0.14.0: противотень и звук ↔ вспышка
  const CS_K = 0.07;                    // противотень: на сколько темнеет окружение сильного источника (доля линейного света)
  const CS_TAU = 250;                   // противотень: сглаживание поля во времени, мс
  const SND_BOOST = 0.4;                // удар в звуке: потолок вспышки × (1 + 0,4)
  const SND_GLOW = 1.0;                 // и свечение × (1 + 1)
  const SND_TAU = 400;                  // спад подъёма после удара, мс
  const SND_ATT = 0;                    // вспышка без удара в звуке (±300 мс) слабее на эту долю. 0: замер 0.14.0 — канал «Вспышка» совпадает с ударом в звуке лишь в ~7% кадров, отсев гасил бы почти все вспышки (а взрывы и так просили ярче)
  const SND_HOLD = 300;
  const PRE_K = 0.05;                   // предвспышка: окружение темнеет на 5% к моменту удара              // усиление, ниже которого блок считается «не поднятым» (разница с обычным холстом меньше 2% яркости)
  const HIST_BINS = 256;
  const SNAP_EVERY = 3;                // кольцевой буфер пометок: каждый N-й новый кадр (не раньше SNAP_MIN_DT секунд видео от прошлого)
  const SNAP_MIN_DT = 0.07;
  const SNAP_SHORT = 120;              // короткая сторона кадра в буфере, пикселей
  const SNAP_BIG_W = 640;              // ширина кадра, который снимается в момент пометки
  const RING_MS = 2000;                // сколько последних миллисекунд держит буфер
  const SNAP_POOL = 3;                 // буферов чтения с GPU (если все заняты, кадр пропускается)
  const MARKS_DB = 'vx-marks';
  const VERSION = '0.11.2';
  const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌥' : 'Alt+';

  const saved = { ...GM_getValue('settings3', {}) };
  if (saved.hdrV !== undefined && (saved.hdrV | 0) < 3) { delete saved.hdrCeil; delete saved.hdrGlow; }   // 0.8.2: потолок ×3 (раньше ×2,5 застревал в сохранённых настройках), свечение 20
  if (saved.hdrV !== undefined && (saved.hdrV | 0) < 4) delete saved.hdrRing;   // пометки писались у всех по умолчанию: один раз выключаем
  // перенос с 1.3.x: кнопки появляются по тому, что человек менял, картинка на экране не меняется
  let hiddenNow = [];                              // что было включено и после обновления спрятано: об этом один раз говорим
  function migrate(o) {                            // o = { ...DEFAULTS, ...saved }
    if (saved.gV) return o;
    o.gV = DEFAULTS.gV;
    if (!Object.keys(saved).length) return o;
    // без hdrV в хранилище только то, что записала страница настроек (скрипт всегда пишет всё сразу): набор неполный
    const full = saved.hdrV !== undefined;
    const had = (k) => k in saved && saved[k] !== DEFAULTS[k];
    if (!('fineOn' in saved)) o.fineOn = !!saved.ml && saved.fine > 0; if (!(saved.fine > 0)) o.fine = DEFAULTS.fine;
    if (!(saved.volume > 0)) { if (full || saved.fine > 0) o.ml = false; o.volume = full ? 50 : DEFAULTS.volume; }
    if (full && !('scaler' in saved) && !Object.keys(saved).some((k) => /^g[A-Z]/.test(k))) o.scaler = 0;   // раньше по умолчанию было 0
    const flag = (k, v) => { if (!(k in saved)) o[k] = v; };
    flag('gFine', o.fineOn || o.scaler === 1 || ['radius', 'sharpMode', 'chroma', 'chromaK', 'deband', 'scalerK', 'snap', 'pf', 'bypass'].some(had));
    flag('gHdr', !!saved.hdr);
    if (saved.frc > 0 && !o.gSmooth) hiddenNow.push('Плавность');
    if (saved.hdr && !o.gHfx && ['xBloom', 'xStreak', 'xAfter', 'xHeat', 'xDirt', 'xRays', 'hdrPre'].some((k) => saved[k])) hiddenNow.push('Эффекты HDR');
    if (!o.gNets && ['zn', 'zb', 'nnFire', 'nnText', 'nnFace'].some((k) => saved[k])) hiddenNow.push('Нейросети и зоны');
    return o;
  }
  // До 1.5.4 умолчания были другими. Кто уже пользовался «Картинкой» (она пишет настройки вместе с hdrV), нового не получает:
  // чего нет в его сохранённом, берётся по-прежнему
  const BEFORE = { detail: 30, sharp: 30, shadows: 30, grain: 10, vibrance: 25, ml: false, volume: 50, tone: false, bgamma: 0, bcontrast: 0, bsat: 0 };
  const used = saved.hdrV !== undefined;
  const RAW = migrate({ ...DEFAULTS, ...(used ? BEFORE : null), ...saved, hdrV: DEFAULTS.hdrV });   // сохранённое
  const S = {};                                    // действующее: заполняет apply() из groups.js
  if (!saved.gV) GM_setValue('settings3', RAW);    // перенос записываем сразу: повторный запуск ничего не меняет
  let saveTimer = null;
  let muteSave = false;
  const save = () => { if (muteSave) return; clearTimeout(saveTimer); saveTimer = setTimeout(() => GM_setValue('settings3', RAW), 300); };

  const TIPS = {
    on: 'Включает и выключает всю обработку картинки. Клавиши ⌥E.',
    auto: 'Сама подбирает силу теней и чёткости под каждую сцену: тёмную, светлую, туманную.',
    detail: 'Делает крупные детали и контуры выразительнее. Много может выглядеть неестественно.',
    sharp: 'Подчёркивает мелкие детали: волосы, ткань, буквы. На слабом видео вместе с ними заметнее и помехи.',
    shadows: 'Осветляет тёмные места, чтобы в них было видно детали.',
    vibr: 'Усиливает бледные цвета сильнее, чем и так яркие. Кожу старается не трогать.',
    vibrance: 'Насколько усиливать бледные цвета.',
    split: 'Слева картинка до обработки, справа после. Клавиши ⌥C.',
    ml: 'Усиливает крупные переходы света, кадр выглядит объёмнее.',
    volume: 'Насколько усиливать крупные переходы света.',
    dehazeOn: 'Возвращает контраст в тумане и дымке. Сильно меняет картинку, в тёмных сценах отключается сама.',
    dehaze: 'Насколько убирать дымку.',
    tone: 'Своя яркость, контраст и насыщенность поверх остальных настроек.',
    bgamma: 'Делает средние тона светлее или темнее. Чёрное и белое остаются на месте.',
    bcontrast: 'Разница между светлым и тёмным.',
    bsat: 'Делает все цвета сразу ярче или бледнее.',
    grain: 'Добавляет мелкий шум, похожий на плёнку. На малых значениях почти не виден.',
    scaler: 'Как растянуть видео, если экран больше него. «Обычное»: как в браузере, самое мягкое и бесплатное. «Lanczos»: чуть чётче буквы и тонкие линии, нагрузка маленькая. «RAVU»: резче титры и линии, на сжатом видео могут появиться точки у букв, нагрузка средняя. На телевизоре это работает, только когда компьютер выводит на него 4K, иначе картинку растягивает сам телевизор.',
    autoEase: 'Если компьютер не успевает, временно убирает тяжёлые эффекты и потом возвращает. Настройки не меняются.',
    nums: 'Нагрузка на видеокарту, размеры и другие технические числа внизу панелей.',
    reset: 'Возвращает исходные значения только этой панели. Двойной щелчок по ползунку сбрасывает только его.',

    radius: 'Какие детали усиливает «Чёткость». Смотрите на лицо крупным планом или кирпичную стену при «Чёткости» от 60. На обычных 30 почти не видно.',
    sharpMode: '«Сильная» заметнее и тяжелее. Смотрите на волосы, траву и ткань крупным планом.',
    fineOn: 'Усиливает самые мелкие детали. Смотрите на титры, ткань, кору дерева. Очень похоже на «Резкость».',
    fine: 'Насколько усиливать мелкие детали.',
    chroma: 'Убирает размытость цвета на границах. Смотрите на красную или синюю надпись, яркую одежду на тёмном фоне. В остальных сценах не видно.',
    chromaK: 'Сила предыдущего пункта. Разницы почти никогда не видно, оставьте 100.',
    deband: 'Сглаживает ступеньки. Смотрите на вечернее небо, дым, тёмную стену, луч фонаря. Где ступенек нет, ничего не меняет.',
    bicubic: 'Бикубическое увеличение: почти как Lanczos.',
    scalerK: '100 = способ увеличения работает полностью, 0 = как в браузере. Смотрите на титры и мелкие буквы, когда видео меньше экрана.',
    snap: 'Рисует кадр ровно по точкам экрана. Выключайте, только если у края видна полоска.',
    pf: 'Если сайт или другой скрипт меняет цвета видео, сохраняет это. Обычно разницы нет.',
    bypass: 'Когда все настройки на нуле, показывает исходное видео и не тратит видеокарту. На картинку не влияет.',

    hdr: 'Показывает блики, лампы и огонь ярче обычного белого. Нужен экран с HDR. Клавиши ⌥H.',
    hdrStr: 'Насколько ярче становятся маленькие яркие точки: искры, лампы, отблески.',
    hdrFire: 'Насколько ярче становятся огонь, взрывы и вспышки.',
    hdrGlow: 'Мягкий свет вокруг самых ярких мест.',
    hdrCeil: 'Во сколько раз самое яркое место может быть ярче белого. Больше, чем умеет экран, не будет.',
    hdrZone: 'Не делает ярче низ кадра, чтобы субтитры не слепили.',
    hdrCs: 'Немного затемняет место вокруг огня, чтобы он казался ярче. Почти не видно.',
    hdrSnd: 'Вспышка ярче, если вместе с ней слышен удар. Нужно дополнение «Плеер: звук».',
    hdrSplit: 'При включённом HDR слева на шторке та же картинка без HDR, а не исходное видео.',
    hdrIdle: 'Пока в кадре нет огня и бликов, HDR отдыхает и экономит видеокарту. На картинку не влияет.',
    xStreak: 'Горизонтальные полосы света от ярких точек, как у кинообъективов.',
    xStreakV: 'Яркость полос.',
    xStreakL: 'Длина полос.',
    xBloom: 'Широкое свечение вокруг взрывов и большого огня. Без огня ничего не меняет.',
    xBloomV: 'Яркость ореола.',
    xRays: 'Лучи от самых ярких мест. Может испортить кадр: серая муть даже днём.',
    xRaysV: 'Яркость лучей.',
    xRaysL: 'Длина лучей.',
    xAfter: 'Искры и огонь оставляют след. Может испортить кадр: рваные края у огня.',
    xAfterL: 'Сколько держится след.',
    xHeat: 'Чуть другая середина пламени. Почти не видно, смотрите на большой огненный шар.',
    xHeatV: 'Насколько менять середину пламени.',
    xDirt: 'Пятна и дуги поверх взрыва, как на грязном объективе. Может испортить кадр.',
    xDirtV: 'Яркость пятен.',
    hdrPre: 'Перед громким ударом кадр на миг темнеет. Срабатывает и там, где вспышки нет: может мигать.',
    hdrMask: 'Красит места, которые HDR делает ярче. Только для проверки, смотреть фильм так нельзя.',
    hdrRing: 'Хранит последние 2 секунды, чтобы ⌥B сохранил место, где HDR ошибся. Для разбора ошибок.',

    frc: 'Достраивает промежуточные кадры, движение становится плавнее. Тяжёлое. Клавиши ⌥M. «Обычная»: лучший выбор. «Тщательная»: немного точнее у краёв, нагрузка почти вдвое больше. «Только проезды»: в обычных сценах ничего не меняет.',
    frcClean: 'Ближе к «чище»: в сложных местах показывается настоящий кадр, меньше искажений, но движение менее плавное.',
    frcFps: 'До скольких кадров в секунду достраивать.',
    frcVec: 'Точнее следит за движением. Почти не видно, оставьте включённым.',
    frcChaos: 'В драках и мельтешении показывает настоящие кадры вместо рваных. Оставьте включённым.',
    frcHalf: 'Подробнее считает движение. Разницы не нашли, нагрузка больше.',
    frcAdj: 'Сдвиг звука, если при включённой плавности он расходится с картинкой.',
    rife: 'Файл модели для нейросети. Без него уровни с нейросетью работают как «Тщательная».',
    rfDs: 'Насколько подробный кадр получает нейросеть. Подробнее = намного тяжелее.',
    tlPct: 'Какую часть кадра считает нейросеть. Больше = тяжелее.',
    tlMode: '«Для каждого кадра» точнее и до трёх раз тяжелее.',
    tlPred: 'Выбирает места по прошлому кадру. Быстрее, но иногда ошибается.',
    tlF32: 'Точнее считает. На глаз не видно, тяжелее.',
    frcDbg: 'Показывает, как считается движение. Только для проверки.',

    zn: 'Резкость только там, где есть контуры, а не на размытом фоне. Почти не видно.',
    znStr: 'Насколько сильно зоны меняют резкость.',
    zb: 'Чистит пережатый фон. На титрах может испортить буквы.',
    zbStr: 'Насколько сильно чистить фон.',
    nnFire: 'Чистит огонь от квадратиков сжатия. Почти не видно, тяжёлое.',
    nnBlik: 'То же на бликах. Работает только вместе с «На огне», почти не видно.',
    nnText: 'Чистит края букв. Видно на титрах, в остальном нет. Тяжёлое.',
    nnFace: 'Чистит лица. Почти не видно, самое тяжёлое.',
    nnUL: 'Сеть побольше, для сильной видеокарты. Почти не видно, очень тяжёлое.',
    nnBig: 'Обрабатывает вдвое больше кадра. Тяжёлое.',
    znDbg: 'Показывает, где и что изменилось. Только для проверки.',
  };

  // RAW = что сохранено, S = что действует. Рендер, облегчение, клавиши и панели читают только S.
  // Все настройки вне групп — это кнопка ✦, она есть всегда.
  const GROUPS = {
    fine: { flag: 'gFine', btn: 'a-vxt', index: 12.1,
      keys: ['radius', 'sharpMode', 'fineOn', 'fine', 'chroma', 'chromaK', 'deband', 'scalerK', 'snap', 'pf', 'bypass'] },
    hdr: { flag: 'gHdr', btn: 'a-vxh', index: 12.2,
      keys: ['hdr', 'hdrStr', 'hdrFire', 'hdrGlow', 'hdrCeil', 'hdrIdle', 'hdrZone', 'hdrCs', 'hdrSnd', 'hdrSplit'] },
    hfx: { flag: 'gHfx', btn: 'a-vxe', index: 12.3, up: 'hdr',
      keys: ['xBloom', 'xBloomV', 'xStreak', 'xStreakV', 'xStreakL', 'xAfter', 'xAfterL', 'xHeat', 'xHeatV', 'xDirt', 'xDirtV', 'xRays', 'xRaysV', 'xRaysL', 'hdrPre', 'hdrMask', 'hdrRing'] },
    smooth: { flag: 'gSmooth', btn: 'a-vxf', index: 12.4,
      keys: ['frc', 'frcLast', 'frcFps', 'frcDbg', 'frcClean', 'frcVec', 'frcChaos', 'frcHalf', 'frcAdj', 'rfDs', 'tlPred', 'tlPct', 'tlMode', 'tlF32'] },
    nets: { flag: 'gNets', btn: 'a-vxn', index: 12.5,
      keys: ['zn', 'znStr', 'znDbg', 'nnFire', 'nnBlik', 'nnText', 'nnFace', 'nnUL', 'nnBig', 'zb', 'zbStr'] },
  };
  const groupOn = (id) => { const g = GROUPS[id]; return !!RAW[g.flag] && (!g.up || groupOn(g.up)); };
  // пересчитать действующие настройки из сохранённых
  function apply() {
    for (const k in DEFAULTS) S[k] = RAW[k];
    for (const id in GROUPS) {
      if (groupOn(id)) continue;
      for (const k of GROUPS[id].keys) S[k] = DEFAULTS[k];
    }
    // бикубическое увеличение живёт в «Тонкой настройке»: без неё действует заводское
    if (!groupOn('fine') && S.scaler === 1) S.scaler = DEFAULTS.scaler;
  }
  function put(k, v) { RAW[k] = v; apply(); }
  apply();

  // ---- что поднимается и уносится вместе с кнопкой группы ---------------------------------------------------------
  // остальное (конвейеры, текстуры, сети) создаётся по первому использованию
  const GROUP_RUN = {
    fine: {},
    hdr: { stop() { if (!st) return; hdrFree(st); st.snd = null; if (st.frc) { st.frc.fin = null; st.frc.have = false; } } },
    hfx: { start: hfxStart, stop: hfxStop },
    smooth: { start: smoothStart, stop: smoothStop },
    nets: { stop() { if (st) znFree(st); } },
  };
  const groupLive = new Set();
  function groupSync() {
    for (const id in GROUPS) {
      const on = groupOn(id);
      if (on === groupLive.has(id)) continue;
      if (on) { groupLive.add(id); GROUP_RUN[id].start?.(); }
      else { groupLive.delete(id); GROUP_RUN[id].stop?.(); if (st) resetEase(st); }
    }
  }
  // доп выключают: уносим всё, что подняли группы
  function groupsOff() { for (const id of groupLive) GROUP_RUN[id].stop?.(); groupLive.clear(); }

  function hfxStart() {
    document.addEventListener('mousemove', marksMouse, { capture: true, passive: true });
    document.documentElement.addEventListener('mouseleave', marksLeave);
    document.addEventListener('mousemove', dbgMouse, true);
    refreshMarks();
  }
  function hfxStop() {
    document.removeEventListener('mousemove', marksMouse, { capture: true });
    document.documentElement.removeEventListener('mouseleave', marksLeave);
    document.removeEventListener('mousemove', dbgMouse, true);
    lastMouse = null;
    marksMenuOff();
    if (dbgEl) dbgEl.style.display = 'none';
    if (!st) return;
    st.xp?.destroy(); st.xp = null;
    snapFree(st);
    st.dbgUv = null;
    if (st.frc) { st.frc.fin = null; st.frc.have = false; }
  }

  // давление на процессор и GPU от браузера (учитывает и температуру)
  let pressure = null;
  function smoothStart() {
    rfRefreshModels();
    try {
      if (typeof PressureObserver !== 'function') return;
      pressure = new PressureObserver((rec) => { const l = rec[rec.length - 1]; if (st && st.frc) st.frc.pressure = l.state; });
      pressure.observe('cpu', { sampleInterval: 2000 }).catch(() => {});
    } catch (e) { /* без наблюдателя *∕ }
  }
  function smoothStop() {
    pressure?.disconnect(); pressure = null;
    if (st && st.frc) { frcOff(st); frcFreeRes(st.frc); st.frc.pressure = ''; }
    rfStop();
    tlStop();
  }

  // ======================================================================
  // Шейдеры
  // ======================================================================
  const COMMON = /* wgsl *∕ `
struct VO { @builtin(position) pos: vec4f, @location(0) uv: vec2f };
@vertex fn vs(@builtin(vertex_index) i: u32) -> VO {
  var p = array<vec2f, 3>(vec2f(-1.0, -1.0), vec2f(3.0, -1.0), vec2f(-1.0, 3.0));
  var o: VO;
  o.pos = vec4f(p[i], 0.0, 1.0);
  o.uv = vec2f((p[i].x + 1.0) * 0.5, (1.0 - p[i].y) * 0.5);
  return o;
}
fn luma(c: vec3f) -> f32 { return dot(c, vec3f(0.2126, 0.7152, 0.0722)); }
fn hash(q: vec2f) -> f32 { return fract(sin(dot(q, vec2f(127.1, 311.7))) * 43758.5453); }
// зерно (сильнее в полутонах) и итоговое ограничение
fn addGrain(c0: vec3f, pos: vec2f, grain: f32, frame: f32, hi: f32) -> vec3f {
  var c = c0;
  if (grain > 0.0) {
    let l = clamp(luma(c), 0.0, 1.0);
    let n = hash(pos + vec2f(frame * 17.0, frame * 31.0)) - 0.5;
    c = c + vec3f(n * grain * 4.0 * l * (1.0 - l));
  }
  return clamp(c, vec3f(0.0), vec3f(hi));
}
fn toLin(c: vec3f) -> vec3f { return select(pow((c + 0.055) / 1.055, vec3f(2.4)), c / 12.92, c <= vec3f(0.04045)); }
fn toSrgb(c: vec3f) -> vec3f { return select(1.055 * pow(c, vec3f(1.0 / 2.4)) - 0.055, c * 12.92, c <= vec3f(0.0031308)); }
fn oklab(c: vec3f) -> vec3f {
  let l = 0.4122214708 * c.r + 0.5363325363 * c.g + 0.0514459929 * c.b;
  let m = 0.2119034982 * c.r + 0.6806995451 * c.g + 0.1073969566 * c.b;
  let s = 0.0883024619 * c.r + 0.2817188376 * c.g + 0.6299787005 * c.b;
  let q = pow(max(vec3f(l, m, s), vec3f(0.0)), vec3f(1.0 / 3.0));
  return vec3f(0.2104542553 * q.x + 0.7936177850 * q.y - 0.0040720468 * q.z,
               1.9779984951 * q.x - 2.4285922050 * q.y + 0.4505937099 * q.z,
               0.0259040371 * q.x + 0.7827717662 * q.y - 0.8086757660 * q.z);
}
fn fromOklab(o: vec3f) -> vec3f {
  let l = o.x + 0.3963377774 * o.y + 0.2158037573 * o.z;
  let m = o.x - 0.1055613458 * o.y - 0.0638541728 * o.z;
  let s = o.x - 0.0894841775 * o.y - 1.2914855480 * o.z;
  let l3 = l * l * l;
  let m3 = m * m * m;
  let s3 = s * s * s;
  return vec3f( 4.0767416621 * l3 - 3.3077115913 * m3 + 0.2309699292 * s3,
               -1.2684380046 * l3 + 2.6097574011 * m3 - 0.3413193965 * s3,
               -0.0041960771 * l3 - 0.7034186147 * m3 + 1.7076147010 * s3);
}
struct P {
  detail: f32, sharp: f32, grain: f32, frame: f32,
  split: f32, shadowK: f32, blackPt: f32, debandThr: f32,
  texel: vec2f, debandRange: f32, chromaK: f32,
  vibr: f32, fine: f32, coarse: f32, dhOmega: f32,
  dhA: vec4f,                       // rgb = свет атмосферы, a = t0
  tone: vec4f,                      // x = гамма, y = контраст, z = насыщенность базы (0 = без изменений)
  scl: vec4f,                       // x = фильтр масштабирования (0 билинейный, 1 Catmull-Rom, 2 Lanczos-2), y = сила
  hdr: vec4f,                       // x = сила HDR 0..1, y = потолок (линейный множитель), z = защита нижней зоны, w = шторка «без HDR» (слева обрабатываем так же, как справа)
  hdr2: vec4f,                      // x = показать маску, y = нижняя граница «верхней яркости» (относительно сцены), z = сила «Огня» после кривой, w = усиление свечения
  hdr3: vec4f,                      // x = 1 / число блоков карты (для доли площади огня и вспышки), y = порог «блика» (близко к белому, не ниже 0,84)
  hdr4: vec4f,                      // x = противотень, y = потолок огня и вспышки при ударе в звуке, z = множитель свечения, w = множитель вспышки (без удара < 1)
  hdr5: vec4f,                      // x = предвспышка (затемнение окружения), y = 1: звук ↔ вспышка работает, zw = поправка размера холста к размеру картинки в <video>
};
`;

  // 1. Кадр 1/4: (Y, Y²) — 4 билинейных выборки = среднее 4×4
  const FS_DOWN = /* wgsl *∕ `
struct D { texel: vec2f, pad: vec2f };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var<uniform> d: D;
fn y(uv: vec2f) -> f32 { return luma(textureSampleBaseClampToEdge(src, samp, uv).rgb); }
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let t = d.texel;
  let a = y(vin.uv + vec2f(-t.x, -t.y));
  let b = y(vin.uv + vec2f( t.x, -t.y));
  let c = y(vin.uv + vec2f(-t.x,  t.y));
  let e = y(vin.uv + vec2f( t.x,  t.y));
  return vec4f((a + b + c + e) * 0.25, (a * a + b * b + c * c + e * e) * 0.25, 0.0, 1.0);
}`;

  // 2. Гаусс по одной оси, два канала
  const FS_BLUR = /* wgsl *∕ `
struct B { dir: vec2f, sigma: f32, pad: f32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> bu: B;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let r = min(i32(ceil(bu.sigma * 3.0)), 40);
  let k2 = 1.0 / (2.0 * bu.sigma * bu.sigma);
  var s = vec2f(0.0);
  var w = 0.0;
  for (var i = -r; i <= r; i++) {
    let fi = f32(i);
    let k = exp(-fi * fi * k2);
    s += textureSampleLevel(tex, samp, vin.uv + bu.dir * fi, 0.0).rg * k;
    w += k;
  }
  return vec4f(s / w, 0.0, 1.0);
}`;

  // 3. Коэффициенты guided filter: a = var / (var + eps), b = mean − a·mean
  const FS_COEF = /* wgsl *∕ `
struct C { eps: f32, p0: f32, p1: f32, p2: f32 };
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var<uniform> cu: C;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let m = textureLoad(tex, vec2i(vin.pos.xy), 0).rg;
  let v = max(m.y - m.x * m.x, 0.0);
  let a = v / (v + cu.eps);
  return vec4f(a, m.x - a * m.x, 0.0, 1.0);
}`;

  // 4. Гистограмма яркости по центру кадра (без полос сверху/снизу)
  const CS_HIST = /* wgsl *∕ `
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> hist: array<atomic<u32>, ${HIST_BINS}>;
var<workgroup> lh: array<atomic<u32>, ${HIST_BINS}>;
@compute @workgroup_size(16, 16)
fn cs(@builtin(global_invocation_id) gid: vec3u, @builtin(local_invocation_index) li: u32) {
  atomicStore(&lh[li], 0u);
  workgroupBarrier();
  let sz = textureDimensions(tex);
  let x0 = sz.x / 20u;
  let y0 = sz.y * 3u / 20u;
  if (gid.x >= x0 && gid.x < sz.x - x0 && gid.y >= y0 && gid.y < sz.y - y0) {
    let v = textureLoad(tex, vec2i(gid.xy), 0).r;
    atomicAdd(&lh[min(u32(clamp(v, 0.0, 1.0) * ${HIST_BINS}.0), ${HIST_BINS - 1}u)], 1u);
  }
  workgroupBarrier();
  let n = atomicLoad(&lh[li]);
  if (n > 0u) { atomicAdd(&hist[li], n); }
}`;

  // 4б. Дымка (dark channel prior), всё в кадре 1/4.
  // Кадр → (R, G, B, min RGB)
  const FS_DHDOWN = /* wgsl *∕ `
struct D { texel: vec2f, pad: vec2f };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var<uniform> d: D;
fn s(uv: vec2f) -> vec4f {
  let c = textureSampleBaseClampToEdge(src, samp, uv).rgb;
  return vec4f(c, min(c.r, min(c.g, c.b)));
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let t = d.texel;
  let a = s(vin.uv + vec2f(-t.x, -t.y));
  let b = s(vin.uv + vec2f( t.x, -t.y));
  let c = s(vin.uv + vec2f(-t.x,  t.y));
  let e = s(vin.uv + vec2f( t.x,  t.y));
  return vec4f((a.rgb + b.rgb + c.rgb + e.rgb) * 0.25, min(min(a.w, b.w), min(c.w, e.w)));
}`;

  // локальный минимум по одной оси (радиус 7 пикселей кадра 1/4 → окно 15)
  const FS_MINH = /* wgsl *∕ `
struct M { dir: vec2i, pad: vec2i };
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var<uniform> mu: M;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let hi = vec2i(textureDimensions(tex)) - vec2i(1);
  var m = 1.0;
  for (var i = -7; i <= 7; i++) {
    m = min(m, textureLoad(tex, clamp(q + mu.dir * i, vec2i(0), hi), 0).a);
  }
  return vec4f(m, 0.0, 0.0, 1.0);
}`;

  // второй проход минимума (по вертикали) = тёмный канал D; пакуем (Y, Y², D, Y·D) для guided filter
  const FS_MINV = /* wgsl *∕ `
@group(0) @binding(0) var tmp: texture_2d<f32>;
@group(0) @binding(1) var qy: texture_2d<f32>;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let hi = vec2i(textureDimensions(tmp)) - vec2i(1);
  var m = 1.0;
  for (var i = -7; i <= 7; i++) {
    m = min(m, textureLoad(tmp, clamp(q + vec2i(0, i), vec2i(0), hi), 0).r);
  }
  let yy = textureLoad(qy, q, 0).rg;
  return vec4f(yy.x, yy.y, m, yy.x * m);
}`;

  // Гаусс по одной оси, четыре канала
  const FS_BLUR4 = /* wgsl *∕ `
struct B { dir: vec2f, sigma: f32, pad: f32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> bu: B;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let r = min(i32(ceil(bu.sigma * 3.0)), 40);
  let k2 = 1.0 / (2.0 * bu.sigma * bu.sigma);
  var s = vec4f(0.0);
  var w = 0.0;
  for (var i = -r; i <= r; i++) {
    let fi = f32(i);
    let k = exp(-fi * fi * k2);
    s += textureSampleLevel(tex, samp, vin.uv + bu.dir * fi, 0.0) * k;
    w += k;
  }
  return s / w;
}`;

  // guided filter для пропускания: гайд = Y, p = тёмный канал. a = cov(Y,D) / (var(Y) + eps), b = mean(D) − a·mean(Y)
  const FS_COEFT = /* wgsl *∕ `
@group(0) @binding(0) var tex: texture_2d<f32>;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let m = textureLoad(tex, vec2i(vin.pos.xy), 0);
  let v = max(m.y - m.x * m.x, 0.0);
  let cv = m.w - m.x * m.z;
  let a = cv / (v + 0.01);
  return vec4f(a, m.z - a * m.x, 0.0, 1.0);
}`;

  // свет атмосферы: по гистограмме тёмного канала (256 бинов) + суммы RGB в каждом бине для D >= 1/8
  // буфер: [0..255] число пикселей, [256..511] ΣR, [512..767] ΣG, [768..1023] ΣB (×255)
  const CS_HISTA = /* wgsl *∕ `
@group(0) @binding(0) var dA: texture_2d<f32>;
@group(0) @binding(1) var dC: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> acc: array<atomic<u32>, 1024>;
var<workgroup> lc: array<atomic<u32>, 1024>;
@compute @workgroup_size(16, 16)
fn cs(@builtin(global_invocation_id) gid: vec3u, @builtin(local_invocation_index) li: u32) {
  for (var k = 0u; k < 4u; k++) { atomicStore(&lc[li + k * 256u], 0u); }
  workgroupBarrier();
  let sz = textureDimensions(dC);
  if (gid.x < sz.x && gid.y < sz.y) {
    let d = clamp(textureLoad(dC, vec2i(gid.xy), 0).b, 0.0, 0.9999);
    let bin = u32(d * 256.0);
    atomicAdd(&lc[bin], 1u);
    if (bin >= 32u) {
      let c = clamp(textureLoad(dA, vec2i(gid.xy), 0).rgb, vec3f(0.0), vec3f(1.0)) * 255.0 + vec3f(0.5);
      atomicAdd(&lc[256u + bin], u32(c.r));
      atomicAdd(&lc[512u + bin], u32(c.g));
      atomicAdd(&lc[768u + bin], u32(c.b));
    }
  }
  workgroupBarrier();
  for (var k = 0u; k < 4u; k++) {
    let n = atomicLoad(&lc[li + k * 256u]);
    if (n > 0u) { atomicAdd(&acc[li + k * 256u], n); }
  }
}`;

  // 4в. Крупная яркость для «Объёма»: кадр 1/16 (Y, Y²) из qY
  const FS_DOWN2 = /* wgsl *∕ `
struct D { texel: vec2f, pad: vec2f };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> d: D;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let t = d.texel;
  let a = textureSampleLevel(tex, samp, vin.uv + vec2f(-t.x, -t.y), 0.0).rg;
  let b = textureSampleLevel(tex, samp, vin.uv + vec2f( t.x, -t.y), 0.0).rg;
  let c = textureSampleLevel(tex, samp, vin.uv + vec2f(-t.x,  t.y), 0.0).rg;
  let e = textureSampleLevel(tex, samp, vin.uv + vec2f( t.x,  t.y), 0.0).rg;
  return vec4f((a + b + c + e) * 0.25, 0.0, 1.0);
}`;

  // 5. Разрешение обработки (= разрешение видео, а если экран меньше, то размер экрана): deband → чёткий цвет →
  //    тон (чёрная точка + тени) по гладкой основе → чёткость (3 масштаба) → светлота + живые цвета в OKLab → дымка
  const FS_MAIN = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var gab: texture_2d<f32>;
@group(0) @binding(3) var<uniform> p: P;
@group(0) @binding(4) var dht: texture_2d<f32>;
@group(0) @binding(5) var big: texture_2d<f32>;
fn px(uv: vec2f) -> vec3f { return textureSampleBaseClampToEdge(src, samp, uv).rgb; }

// Эта константа подменяется при сборке шейдера (mainPipe): в выключенном виде код не тратит ни одной инструкции
const TONE: bool = false;

// «Тон базы»: гамма, контраст (S-кривая), насыщенность. На нулях — тождество.
fn baseTone(c0: vec3f) -> vec3f {
  var c = clamp(c0, vec3f(0.0), vec3f(1.0));
  if (!TONE) { return c; }
  if (p.tone.x != 0.0) { c = pow(c, vec3f(exp2(-p.tone.x * 0.6))); }
  if (p.tone.y != 0.0) {
    let sc = c * c * (3.0 - 2.0 * c);
    c = c + (sc - c) * p.tone.y;
  }
  if (p.tone.z != 0.0) {
    let y = luma(c);
    c = vec3f(y) + (c - vec3f(y)) * (1.0 + p.tone.z);
  }
  return clamp(c, vec3f(0.0), vec3f(1.0));
}

// Чёткий цвет. Хрома 4:2:0 вдвое грубее яркости. Берём 4 ближайших отсчёта хромы (RGB в центрах хрома-текселей
// содержит чистую хрому того тексела), весим по билинейке и по похожести яркости на центральную (joint bilateral):
// цвет у контура не «растекается» через границу яркости. Далеко от контуров (confidence = 0) остаётся родная интерполяция.
fn chromaFix(c: vec3f, uv: vec2f) -> vec3f {
  let ws = vec2f(1.0) / p.texel;
  let cs = ceil(ws * 0.5);
  let u = uv * ws * 0.5 - vec2f(0.5);
  let k0 = floor(u);
  let f = u - k0;
  let uv0 = (k0 + vec2f(0.5)) / cs;
  let dx = vec2f(1.0 / cs.x, 0.0);
  let dy = vec2f(0.0, 1.0 / cs.y);
  let s00 = px(uv0);
  let s10 = px(uv0 + dx);
  let s01 = px(uv0 + dy);
  let s11 = px(uv0 + dx + dy);
  let y0 = luma(s00);
  let y1 = luma(s10);
  let y2 = luma(s01);
  let y3 = luma(s11);
  let yc = luma(c);
  let r0 = exp(-(y0 - yc) * (y0 - yc) * 100.0) + 0.03;
  let r1 = exp(-(y1 - yc) * (y1 - yc) * 100.0) + 0.03;
  let r2 = exp(-(y2 - yc) * (y2 - yc) * 100.0) + 0.03;
  let r3 = exp(-(y3 - yc) * (y3 - yc) * 100.0) + 0.03;
  let w0 = (1.0 - f.x) * (1.0 - f.y) * r0;
  let w1 = f.x * (1.0 - f.y) * r1;
  let w2 = (1.0 - f.x) * f.y * r2;
  let w3 = f.x * f.y * r3;
  let cdJ = ((s00 - vec3f(y0)) * w0 + (s10 - vec3f(y1)) * w1 + (s01 - vec3f(y2)) * w2 + (s11 - vec3f(y3)) * w3) / (w0 + w1 + w2 + w3);
  let cdB = (s00 - vec3f(y0)) * ((1.0 - f.x) * (1.0 - f.y)) + (s10 - vec3f(y1)) * (f.x * (1.0 - f.y))
          + (s01 - vec3f(y2)) * ((1.0 - f.x) * f.y) + (s11 - vec3f(y3)) * (f.x * f.y);
  let spread = max(max(abs(y0 - yc), abs(y1 - yc)), max(abs(y2 - yc), abs(y3 - yc)));
  let conf = smoothstep(0.02, 0.10, spread) * p.chromaK;
  // добавляем только поправку (joint bilateral − обычная билинейка по тем же отсчётам): на ровных местах она ≈ 0
  // и не зависит от обрезания насыщенных цветов; у контуров цвет сдвигается к стороне с похожей яркостью
  return c + (cdJ - cdB) * conf;
}

@fragment fn fs(vin: VO) -> @location(0) vec4f {
  var c = px(vin.uv);
  let craw = c;
  if (vin.uv.x < p.split && p.hdr.w < 0.5) { return vec4f(c, 0.0); }

  // deband: 4 соседа на случайном расстоянии; если все почти равны — это ступенька, сглаживаем
  if (p.debandThr > 0.0) {
    let h1 = hash(vin.pos.xy + vec2f(p.frame * 3.1, 0.0));
    let h2 = hash(vin.pos.yx + vec2f(0.0, p.frame * 5.7));
    let ang = h1 * 6.2831853;
    let r = mix(0.5, 1.0, h2) * p.debandRange;
    let dv = vec2f(cos(ang), sin(ang)) * r * p.texel;
    let pv = vec2f(-dv.y, dv.x);
    // один сосед уже отличается на порог: итог всё равно c, остальные выборки (дорогие: перевод YUV) не нужны
    let s1 = px(vin.uv + dv);
    let d1 = abs(s1 - c);
    if (max(d1.r, max(d1.g, d1.b)) < p.debandThr) {
      let s2 = px(vin.uv - dv);
      let d2 = abs(s2 - c);
      if (max(d2.r, max(d2.g, d2.b)) < p.debandThr) {
        let s3 = px(vin.uv + pv);
        let s4 = px(vin.uv - pv);
        let avg = (s1 + s2 + s3 + s4) * 0.25;
        let md = max(max(d1, d2), max(abs(s3 - c), abs(s4 - c)));
        let m = max(md.r, max(md.g, md.b));
        c = mix(c, avg, 1.0 - smoothstep(p.debandThr * 0.5, p.debandThr, m));
      }
    }
  }

  // коэффициент a guided filter ≈ «рядом есть перепады яркости»: на ровных местах (небо, стены) чёткий цвет и «Фактура»
  // не нужны, и 4+4 выборки кадра не тратим
  let ab = textureSampleLevel(gab, samp, vin.uv, 0.0).rg;
  if (p.chromaK > 0.0 && ab.x > 0.02) { c = chromaFix(c, vin.uv); }
  // внешняя текстура отдаёт RGB без обрезания: у насыщенных цветов бывают отрицательные значения, дальше они вредны
  c = clamp(c, vec3f(0.0), vec3f(1.0));

  // всё по нулям: цвет и яркость остаются как есть (без круга через OKLab и без дымки), экономим работу и ошибки округления
  if (p.detail <= 0.0 && p.shadowK <= 0.0 && p.blackPt <= 0.0 && p.vibr <= 0.0 && p.fine <= 0.0 && p.coarse <= 0.0 && p.dhOmega <= 0.0 && p.sharp <= 0.0) {
    return vec4f(baseTone(c), 0.0);
  }

  // guided filter: основа без ореолов (контуры держит), детали = кадр − основа
  let y = luma(c);
  let base = clamp(ab.x * y + ab.y, 0.0, 1.0);
  let detail = y - base;

  // тон считаем по основе, а не по пикселю: локальный контраст не страдает
  let bp = p.blackPt;
  var b2 = max(base - bp, 0.0) / (1.0 - bp);
  b2 = b2 + p.shadowK * b2 * pow(1.0 - b2, 4.0);
  // кожа: оттенок примерно 17–83° в OKLab, умеренная насыщенность, не самые тёмные и светлые места
  let lab = oklab(toLin(c));
  let hue = atan2(lab.z, lab.y);
  let chroma = length(lab.yz);
  let skin = smoothstep(0.30, 0.50, hue) * (1.0 - smoothstep(1.25, 1.45, hue))
           * smoothstep(0.015, 0.035, chroma) * (1.0 - smoothstep(0.16, 0.22, chroma))
           * smoothstep(0.25, 0.40, lab.x) * (1.0 - smoothstep(0.88, 0.97, lab.x));

  // слабую текстуру (поры, шум) почти не усиливаем, крупные перепады — как надо;
  // на коже, в пересветах и в самом чёрном усиление слабее
  let core = smoothstep(0.008, 0.03, abs(detail));
  let range = smoothstep(0.0, 0.05, b2) * (1.0 - smoothstep(0.85, 1.0, b2));
  let gain = p.detail * core * (1.0 - 0.8 * skin) * range;
  var yn = b2 + detail * (1.0 + gain) / (1.0 - bp);

  // многослойность: «Фактура» (3×3 на полном размере) и «Объём» (крупная яркость из кадра 1/16)
  if (p.fine > 0.0 && ab.x > 0.01) {
    let o = 0.5 * p.texel;
    let b3 = 0.25 * (luma(px(vin.uv + vec2f(-o.x, -o.y))) + luma(px(vin.uv + vec2f(o.x, -o.y)))
                   + luma(px(vin.uv + vec2f(-o.x, o.y))) + luma(px(vin.uv + vec2f(o.x, o.y))));
    let d1 = luma(craw) - b3;
    yn += p.fine * d1 * smoothstep(0.004, 0.02, abs(d1)) * (1.0 - 0.9 * skin) * range;
  }
  if (p.coarse > 0.0) {
    let band = base - textureSampleLevel(big, samp, vin.uv, 0.0).r;
    // большие перепады не трогаем: там у гаусса были бы ореолы
    yn += p.coarse * band * (1.0 - smoothstep(0.06, 0.22, abs(band))) * (1.0 - 0.7 * skin) * range;
  }
  yn = clamp(yn, 0.0, 1.0);

  // светлота меняется в OKLab, оттенок остаётся; насыщенность — только живые цвета
  let l2 = clamp(lab.x + (yn - y), 0.0, 1.0);
  var ab2 = lab.yz;
  if (p.vibr > 0.0) {
    // чем бледнее цвет, тем сильнее подтягиваем; насыщенные и серые почти не трогаем; кожу не трогаем
    let amt = p.vibr * (1.0 - smoothstep(0.06, 0.26, chroma)) * smoothstep(0.003, 0.03, chroma) * (1.0 - skin);
    ab2 = ab2 * (1.0 + amt);
  }
  var lin = fromOklab(vec3f(l2, ab2));
  // не выходим из гаммы жёстким обрезанием: сжимаем цвет к серому той же яркости
  let yl = clamp(luma(lin), 0.0, 1.0);
  let lo = min(lin.r, min(lin.g, lin.b));
  let hi = max(lin.r, max(lin.g, lin.b));
  var kc = 1.0;
  if (lo < 0.0) { kc = min(kc, yl / max(yl - lo, 1e-5)); }
  if (hi > 1.0) { kc = min(kc, (1.0 - yl) / max(hi - yl, 1e-5)); }
  lin = vec3f(yl) + (lin - vec3f(yl)) * kc;
  c = toSrgb(max(lin, vec3f(0.0)));

  // дымка: J = (I − A) / max(t, t0) + A. t = 1 − ω·D/A по тёмному каналу, уточнённому guided filter (гайд Y)
  if (p.dhOmega > 0.0) {
    let al = luma(p.dhA.rgb);
    let tb = textureSampleLevel(dht, samp, vin.uv, 0.0).rg;
    let dk = clamp((tb.x * y + tb.y) / al, 0.0, 1.0);
    var t = clamp(1.0 - p.dhOmega * dk, p.dhA.a, 1.0);
    t = mix(t, 1.0, 0.8 * skin);        // кожу почти не трогаем
    c = (c - p.dhA.rgb) / t + p.dhA.rgb;
  }
  return vec4f(baseTone(c), skin);   // в альфе — маска кожи для резкости
}`;

  // 6а. RCAS только по яркости + подавление шума. Работает в разрешении обработки; зерно и шторка в 7
  //
  // RCAS из AMD FidelityFX Super Resolution 1.0 (FSR 1), переписан на WGSL и изменён (только яркость, защита кожи).
  // https://github.com/GPUOpen-Effects/FidelityFX-FSR
  //
  // Copyright (c) 2021 Advanced Micro Devices, Inc. All rights reserved.
  //
  // Permission is hereby granted, free of charge, to any person obtaining a copy of this software and associated
  // documentation files (the "Software"), to deal in the Software without restriction, including without limitation
  // the rights to use, copy, modify, merge, publish, distribute, sublicense, and/or sell copies of the Software, and
  // to permit persons to whom the Software is furnished to do so, subject to the following conditions:
  //
  // The above copyright notice and this permission notice shall be included in all copies or substantial portions of
  // the Software.
  //
  // THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR IMPLIED, INCLUDING BUT NOT LIMITED TO
  // THE WARRANTIES OF MERCHANTABILITY, FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
  // AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER LIABILITY, WHETHER IN AN ACTION OF
  // CONTRACT, TORT OR OTHERWISE, ARISING FROM, OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER
  // DEALINGS IN THE SOFTWARE.
  const FS_RCAS = /* wgsl *∕ `
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var<uniform> p: P;
fn ld(q: vec2i) -> vec3f {
  let sz = vec2i(textureDimensions(tex));
  return textureLoad(tex, clamp(q, vec2i(0), sz - vec2i(1)), 0).rgb;
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let e = ld(q);
  if (vin.uv.x < p.split && p.hdr.w < 0.5) { return vec4f(e, 1.0); }

  let ey = luma(e);
  let yn = luma(ld(q + vec2i(0, -1)));
  let yw = luma(ld(q + vec2i(-1, 0)));
  let ye = luma(ld(q + vec2i(1, 0)));
  let ys = luma(ld(q + vec2i(0, 1)));
  let mn = min(min(yn, yw), min(ye, ys));
  let mx = max(max(yn, yw), max(ye, ys));
  let hitMin = min(mn, ey) / (4.0 * mx + 1e-4);
  let hitMax = (1.0 - max(mx, ey)) / (4.0 * mn - 4.0 - 1e-4);
  let skin = textureLoad(tex, q, 0).a;
  var lobe = max(-0.1875, min(max(-hitMin, hitMax), 0.0)) * p.sharp * (1.0 - 0.6 * skin);
  // одиночные выбросы (шум, мусор сжатия) режем слабее
  let nz0 = 0.25 * (yn + yw + ye + ys) - ey;
  let rng = max(max(mx, ey) - min(mn, ey), 1e-4);
  lobe *= 1.0 - 0.5 * clamp(abs(nz0) / rng, 0.0, 1.0);
  let ysh = (lobe * (yn + yw + ye + ys) + ey) / (4.0 * lobe + 1.0);
  return vec4f(e + vec3f(ysh - ey), 1.0);
}`;

  // 7. Итог: приведение кадра в разрешении обработки к размеру экрана (билинейно, Catmull-Rom или Lanczos-2), зерно и линия шторки.
  //    Работает в размере экрана, поэтому зерно мелкое, а линия шторки чёткая.
  //    Catmull-Rom и Lanczos-2: веса 4×4 соседей, но выборок 3×3: два средних соседа берутся одной аппаратной билинейной выборкой.
  const FS_FINAL = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> p: P;

// Эти константы подменяются при сборке шейдера (finalPipe). 0 = родная билинейка (так видео показывает и сам браузер)
const SCALER: f32 = 0.0;
const HDR: bool = false;
//@HDR_FN

fn lz(x: f32) -> f32 {
  let a = max(abs(x), 1e-4);
  return select(0.0, sin(3.14159265 * a) / (3.14159265 * a) * (sin(1.57079633 * a) / (1.57079633 * a)), a < 2.0);
}
fn wts(f: f32, kind: f32) -> vec4f {
  if (kind < 1.5) {
    let f2 = f * f;
    let f3 = f2 * f;
    return vec4f(-0.5 * f3 + f2 - 0.5 * f, 1.5 * f3 - 2.5 * f2 + 1.0, -1.5 * f3 + 2.0 * f2 + 0.5 * f, 0.5 * f3 - 0.5 * f2);
  }
  let w = vec4f(lz(1.0 + f), lz(f), lz(1.0 - f), lz(2.0 - f));
  return w / (w.x + w.y + w.z + w.w);
}
fn tx(uv: vec2f) -> vec3f { return textureSampleLevel(tex, samp, uv, 0.0).rgb; }
fn scaled(uv: vec2f) -> vec3f {
  if (SCALER < 0.5) { return tx(uv); }
  let ws = vec2f(textureDimensions(tex));
  let pos = uv * ws - vec2f(0.5);
  let i = floor(pos);
  let f = pos - i;
  let wx = wts(f.x, SCALER);
  let wy = wts(f.y, SCALER);
  let ax = wx.z / (wx.y + wx.z);
  let ay = wy.z / (wy.y + wy.z);
  let x0 = (i.x - 0.5) / ws.x;
  let x1 = (i.x + ax + 0.5) / ws.x;
  let x2 = (i.x + 2.5) / ws.x;
  let y0 = (i.y - 0.5) / ws.y;
  let y1 = (i.y + ay + 0.5) / ws.y;
  let y2 = (i.y + 2.5) / ws.y;
  let cx = vec3f(wx.x, wx.y + wx.z, wx.w);
  let cy = vec3f(wy.x, wy.y + wy.z, wy.w);
  let r0 = tx(vec2f(x0, y0)) * cx.x + tx(vec2f(x1, y0)) * cx.y + tx(vec2f(x2, y0)) * cx.z;
  let r1 = tx(vec2f(x0, y1)) * cx.x + tx(vec2f(x1, y1)) * cx.y + tx(vec2f(x2, y1)) * cx.z;
  let r2 = tx(vec2f(x0, y2)) * cx.x + tx(vec2f(x1, y2)) * cx.y + tx(vec2f(x2, y2)) * cx.z;
  let k = r0 * cy.x + r1 * cy.y + r2 * cy.z;
  return mix(tx(uv), k, p.scl.y);
}

@fragment fn fs(vin: VO) -> @location(0) vec4f {
  if (p.split > 0.0 && abs(vin.pos.x - p.split * p.scl.z) < 1.0) { return vec4f(0.85, 0.85, 0.85, 1.0); }
  let uv = vin.uv * (vec2f(1.0) + p.hdr5.zw);   // доля пикселя, на которую целый холст отличается от места картинки в <video>
  let c = scaled(uv);
  let left = uv.x < p.split;
  if (left && !(HDR && p.hdr.w > 0.5)) { return vec4f(clamp(c, vec3f(0.0), vec3f(1.0)), 1.0); }
  if (HDR) {
    let hiE = toSrgb(vec3f(p.hdr.y)).x;
    // слева (шторка) остаётся обычный SDR-кадр; справа блики поднимаются выше белой точки
    let o = hdrLift(clamp(c, vec3f(0.0), vec3f(1.0)), uv, left);
    if (p.hdr2.x > 0.5 && !left) { return vec4f(o, 1.0); }
    return vec4f(addGrain(o, vin.pos.xy, p.grain, p.frame, hiE), 1.0);
  }
  return vec4f(addGrain(c, vin.pos.xy, p.grain, p.frame, 1.0), 1.0);
}`;

  // Усиление света (общая функция итогового прохода и карты). K = потолок (линейный множитель), sE и fE = «Блики» и «Огонь» (0..1 после кривой),
  // wS и wF = вес источника (0..1) по блику и по огню. Кривая e(w) = 1 − (1 − w)²: у потолка наклон нулевой, срез экраном мягкий, без ступеньки.
  // Источник с весом около 1 при «Блики» 60% подходит к потолку вплотную (sE = 1 − (1 − Сила)^2.5 ≈ 0,9), и roll-off остаётся только у самого потолка.
  const HDR_GAIN = /* wgsl *∕ `
const HDR_BOOST: f32 = 1.6;
// «Купол»: dm 0..1 множитель добавки огня и вспышки по глубине внутри яркого пятна (края слабее, середина полная); у «Бликов» его нет.
fn hdrGain(wS: f32, wF: f32, K: f32, sE: f32, fE: f32, dm: f32) -> f32 {
  let eS = 1.0 - (1.0 - wS) * (1.0 - wS);
  let eF = 1.0 - (1.0 - wF) * (1.0 - wF);
  return 1.0 + (K - 1.0) * max(sE * eS, fE * eF * dm);
}
const DOME_R: f32 = 7.0;       // ближняя часть купола: быстрый подъём от края на 7 блоков 4×4 (≈ 28 px видео)
const DOME_R2: f32 = 32.0;     // дальняя часть: ровный подъём ещё до 32 блоков (≈ 128 px): у большого ядра яркость растёт до самой середины
const DOME_E: f32 = 0.50;      // доля подъёма у самого края пятна (у малого источника без глубины остаётся не меньше половины)
const DOME_WHITE: f32 = 0.5;   // насколько в глубине купола цвет уходит к белому (0 = цвет не меняется)
fn domeU(d: f32) -> f32 {
  let t = clamp(d / DOME_R, 0.0, 1.0);
  return 0.55 * sqrt(1.0 - (1.0 - t) * (1.0 - t)) + 0.45 * clamp(d / DOME_R2, 0.0, 1.0);
}
fn domeD(d: f32) -> f32 { let t = clamp(d / DOME_R2, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
fn domeF(d: f32) -> f32 { return mix(DOME_E, 1.0, domeU(d)); }`;

  // HDR-часть итогового прохода: поднимает блики и источники света выше диффузного белого (1.0).
  // Карта hm (кадр 1/4, билинейно): x = «это небольшой контрастный источник света», y = множитель «купола» плато (внутри выбитого пятна выше, у края слабее),
  // w = «здесь огонь» (крупное яркое тёплое). hg = свечение (размытая избыточная энергия поднятых источников, линейный свет).
  // Порог «верхней яркости» относительный: lo = p.hdr2.y зависит от ключа сцены (средняя яркость), в тёмной сцене ниже, в светлой 0,84 как раньше.
  // Подъём получают только пиксели от lo до lo + 0,13 по яркости: так край пятна остаётся чётким, а кожа, стены и небо (яркость ниже) не меняются бит-в-бит.
  // Множитель g применяется ко всем каналам линейного света одинаково: оттенок и относительная насыщенность сохраняются (огонь не белеет).
  const HDR_W = /* wgsl *∕ `
struct HW { wS: f32, wFire: f32, wFl: f32, lvl: f32, lvlS: f32, fAtt: f32, fAttT: f32, zone: f32 };
// Веса подъёма для пикселя (общая функция итогового прохода и отладки под курсором).
// m = карта (блики, купол, вспышка, огонь), fa и ta = доли площади «огня» и «вспышки» в кадре (по счётчикам compute-прохода этого же кадра).
fn hdrW(c: vec3f, uv: vec2f, m: vec4f, fa: f32, ta: f32, lo: f32, loS: f32, zoneK: f32, dd: f32) -> HW {
  let bc = 0.5 * (luma(c) + max(c.r, max(c.g, c.b)));   // «яркость для HDR», как в карте
  let lvl = smoothstep(lo, lo + 0.13, bc);
  let lvlS = smoothstep(loS, loS + 0.13, bc);           // блик: только близко к белому, тусклый отсвет ткани и листвы не в счёт
  // нижняя зона кадра (вшитые субтитры): плавно выключаем подъём
  let zone = 1.0 - zoneK * smoothstep(0.76, 0.84, uv.y);
  let ctx = clamp(m.x * m.y * zone * HDR_BOOST, 0.0, 1.0);
  // огонь занимает большую часть кадра (закат, оранжевая стена, весь кадр в тёплом): это не огонь, подъём плавно снимаем.
  // Вспышка (резкий рост яркости) занимает до половины кадра, дальше это уже не вспышка, а смена света
  let fAtt = 1.0 - smoothstep(0.30, 0.50, fa);
  let fAttT = 1.0 - smoothstep(0.40, 0.65, ta);
  // белое ядро большого огненного шара не тёплое по цвету, плотность огня в его середине ниже: глубоко внутри яркого пятна, где огонь заметно есть, берём её полной
  let mw = max(m.w, domeD(dd) * smoothstep(0.30, 0.50, m.w));
  var wF = clamp(mw * zone, 0.0, 1.0) * lvl * fAtt;
  if (wF > 0.001) {
    // белое ядро внутри огня берём не на полную: вблизи огня, но нейтральное
    let lab = oklab(toLin(c));
    // глубоко внутри яркого пятна огня белое ядро берётся целиком (иначе середина купола была бы тусклее краёв)
    wF *= mix(0.6, 1.0, max(smoothstep(0.04, 0.10, length(lab.yz)), domeD(dd) * smoothstep(0.30, 0.50, m.w)));
  }
  let wFl = clamp(m.z * zone, 0.0, 1.0) * lvl * fAttT;   // вспышка: цвет не важен (бледный кремовый взрыв), ядро поднимается целиком
  return HW(ctx * lvlS, wF, wFl, lvl, lvlS, fAtt, fAttT, zone);
}`;
  const HDR_FN = /* wgsl *∕ `
@group(0) @binding(3) var hm: texture_2d<f32>;
@group(0) @binding(4) var hg: texture_2d<f32>;
@group(0) @binding(5) var<storage, read> pkr: array<u32, 4>;
@group(0) @binding(6) var hD: texture_2d<f32>;
@group(0) @binding(9) var hC: texture_2d<f32>;
//@XDECL
${HDR_GAIN}
${HDR_W}
fn hdrLift(c: vec3f, uv: vec2f, left: bool) -> vec3f {
  if (left) { return c; }
  let m = textureSampleLevel(hm, samp, uv, 0.0);
  let dd = textureSampleLevel(hD, samp, uv, 0.0).r;     // глубина внутри яркого пятна (блоки от края)
  let w = hdrW(c, uv, m, f32(pkr[2]) * p.hdr3.x, f32(pkr[3]) * p.hdr3.x, p.hdr2.y, p.hdr3.y, p.hdr.z, dd);
  if (p.hdr2.x > 0.5) {
    // маска: серая картинка + красное = что поднимается блик-путём, жёлтое = огонь, голубое = вспышка (рост яркости),
    // синее = «разрешено контекстом, но пиксель ещё не в верхних яркостях»
    let ctxAny = clamp(max(max(m.x * m.y * HDR_BOOST, m.w), m.z) * w.zone, 0.0, 1.0);
    return vec3f(luma(c) * 0.3) + vec3f(0.95, 0.12, 0.05) * w.wS + vec3f(0.9, 0.7, 0.0) * w.wFire + vec3f(0.0, 0.85, 0.8) * w.wFl
      + vec3f(0.0, 0.18, 0.45) * ctxAny * (1.0 - max(w.lvl, w.lvlS));
  }
  var g = hdrGain(w.wS, max(w.wFire, w.wFl), p.hdr.y, p.hdr.x, p.hdr2.z, domeF(dd));
  var gl = textureSampleLevel(hg, samp, uv, 0.0).rgb * (p.hdr2.w * w.zone * min(w.fAtt, w.fAttT));
  var Kc = p.hdr.y;
  if (p.hdr5.y > 0.5) {
    // звук ↔ вспышка: только канал «Вспышка» (резкий рост яркости): при ударе в звуке свой потолок выше и свечение у вспышки сильнее,
    // без удара вспышка слабее. Блики и огонь (ровный, костёр) не трогаются: иначе огонь «дышал» бы под речь и музыку
    let dmF = domeF(dd);
    g = max(hdrGain(w.wS, w.wFire, p.hdr.y, p.hdr.x, p.hdr2.z, dmF), hdrGain(0.0, w.wFl * p.hdr4.w, p.hdr4.y, p.hdr.x, p.hdr2.z, dmF));
    gl *= 1.0 + (p.hdr4.z - 1.0) * clamp(m.z * 2.0 * w.zone, 0.0, 1.0);
    Kc = max(Kc, p.hdr4.y);
  }
  // противотень и предвспышка: окружение (неподнятые пиксели) темнее; поле hC = размытый подъём вокруг (σ ≈ 50 px видео)
  var dk = 0.0;
  if (p.hdr4.x > 0.0 || p.hdr5.x > 0.0) {
    let lf = clamp((g - 1.0) * 8.0, 0.0, 1.0);
    let fc = textureSampleLevel(hC, samp, uv, 0.0).r / max(p.hdr.y - 1.0, 0.1);
    dk = (p.hdr4.x * smoothstep(0.002, 0.06, fc) * (1.0 - smoothstep(0.55, 0.95, luma(c))) * w.zone + p.hdr5.x) * (1.0 - lf);
  }
  var xl = vec3f(0.0);
  //@XL
  let any = gl.r + gl.g + gl.b + xl.r + xl.g + xl.b;
  if (g <= 1.0001 && any < 1e-4) {
    if (dk > 0.0) { return toSrgb(toLin(c) * (1.0 - dk)); }
    return c;
  }
  var lin = toLin(c) * g;
  // цвет в середине купола уходит от тёплого края к белому: слабые каналы подтягиваются к сильному (яркость по сильному каналу не меняется)
  let wh = DOME_WHITE * domeD(dd) * clamp(max(w.wFire, w.wFl) * 1.5, 0.0, 1.0);
  lin = mix(lin, vec3f(max(lin.r, max(lin.g, lin.b))), wh);
  //@XHEAT
  let bl = lin + gl;
  // свечение не уводит в HDR диффузные пиксели: у неподнятых пикселей итог не выше 1.0 (или их собственного значения)
  let lifted = clamp((g - 1.0) * 8.0, 0.0, 1.0);
  var res = mix(min(bl, max(lin, vec3f(1.0))), min(bl, vec3f(Kc)), lifted);
  //@XADD
  return toSrgb(res * (1.0 - dk));
}`;
  const HDR_STUB = 'fn hdrLift(c: vec3f, uv: vec2f, left: bool) -> vec3f { return c; }';

  // Снимок для пометок («тут лажа»): три панели одной шириной подряд: [кадр | маска | контекст], каждая усреднена по 4×4 выборкам (без муара).
  // Кадр: исходное видео (то, что отдаёт плеер, до обработки). Маска: R = блики, G = огонь, B = вспышка (веса подъёма, те же, что рисует итоговый проход и
  // «Показать маску»). Контекст: R = «контекст разрешает» (карта до порога яркости), G/B = уровень пикселя для огня/вспышки и для бликов (яркость выше порога).
  // sn.xy = размер одной панели в пикселях. Холст rgba8unorm, альфа 1 (при PNG канал не теряется на премультипликации).
  const FS_SNAP = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var tex: texture_2d<f32>;
@group(0) @binding(3) var hm: texture_2d<f32>;
@group(0) @binding(4) var<storage, read> pkr: array<u32, 4>;
@group(0) @binding(5) var<uniform> p: P;
@group(0) @binding(6) var<uniform> sn: vec4f;
@group(0) @binding(7) var hD: texture_2d<f32>;
${HDR_GAIN}
${HDR_W}
const NF: i32 = 2;   // выборок на сторону для панели кадра (усреднение по пикселю; 4 выборки вместо 16: цена прохода ÷ 1,5)
const NM: i32 = 2;   // то же для масок (маска усредняется по 4 точкам внутри пикселя полотна)
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let fx = floor(vin.pos.x);
  let pan = floor(fx / sn.x);
  let org = vec2f(fx - pan * sn.x, floor(vin.pos.y));
  if (pan < 0.5) {
    var acc = vec3f(0.0);
    for (var j = 0; j < NF; j++) {
      for (var i = 0; i < NF; i++) {
        let uv = (org + (vec2f(f32(i), f32(j)) + vec2f(0.5)) / f32(NF)) / sn.xy;
        acc += textureSampleBaseClampToEdge(src, samp, uv).rgb;
      }
    }
    return vec4f(acc / f32(NF * NF), 1.0);
  }
  let fa = f32(pkr[2]) * p.hdr3.x;
  let ta = f32(pkr[3]) * p.hdr3.x;
  var acc = vec3f(0.0);
  for (var j = 0; j < NM; j++) {
    for (var i = 0; i < NM; i++) {
      let uv = (org + (vec2f(f32(i), f32(j)) + vec2f(0.5)) / f32(NM)) / sn.xy;
      let c = clamp(textureSampleLevel(tex, samp, uv, 0.0).rgb, vec3f(0.0), vec3f(1.0));
      let m = textureSampleLevel(hm, samp, uv, 0.0);
      let w = hdrW(c, uv, m, fa, ta, p.hdr2.y, p.hdr3.y, p.hdr.z, textureSampleLevel(hD, samp, uv, 0.0).r);
      if (pan < 1.5) {
        acc += vec3f(w.wS, w.wFire, w.wFl);
      } else {
        acc += vec3f(clamp(max(max(m.x * m.y * HDR_BOOST, m.w), m.z) * w.zone, 0.0, 1.0), w.lvl, w.lvlS);
      }
    }
  }
  return vec4f(acc / f32(NM * NM), 1.0);
}`;

  // HDR-карта. 1) Блок 4×4 пикселя источника. «Яркость для HDR» B = среднее из яркости и максимума каналов: у огня (1; 0,75; 0,4)
  //    яркость 0,78, но канал R выбит, и B = 0,89; у белого B = 1; у чисто красного и синего B низкая (их не поднимаем).
  //    «Горячий» пиксель: B от lo до lo + 0,13 (lo относительный к сцене, приходит из JS).
  //    Выход 0: (средняя яркость, доля ярких B ≥ lo + 0,02 в слоте «выбитые» остаётся доля каналов ≥ 0,97, плотность перепадов).
  //    Выход 1: (максимум B в блоке (для морфологии: пятно размера меньше окна исчезает), доля горячих, «блок = огонь», рост яркости относительно медленного фона); во втором канале скачок яркости за последние кадры (доля горячих не нужна).
  //    «Огонь» = средний цвет горячих пикселей блока в OKLab: тёплый оттенок и заметная хрома. Два класса: оранжевый (хрома от 0,135, оттенок от 31°)
  //    и жёлтый (оттенок от 62°, хрома от 0,115): кожа в тёплом свете и её блики (оттенок ≤ 66°, хрома ≤ 0,12) в оба практически не попадают.
  //    Выход 2: энергия горячих пикселей (сумма вес·цвет / 16) для свечения.
  const FS_HSRC = (() => {
    const px = Array.from({ length: 16 }, (_, i) =>
      `  let c${i} = clamp(ld(o + vec2i(${i % 4}, ${i >> 2})), vec3f(0.0), vec3f(1.0));\n  let y${i} = luma(c${i});\n  let m${i} = max(c${i}.r, max(c${i}.g, c${i}.b));\n  let b${i} = 0.5 * (y${i} + m${i});\n  let w${i} = smoothstep(d.lo, d.lo + 0.13, b${i});`);
    const sel = (e) => `select(0.0, 1.0, ${e})`;
    const sum = (arr) => arr.join(' + ');
    const idx = Array.from({ length: 16 }, (_, i) => i);
    const edges = [];
    for (let y = 0; y < 4; y++) for (let x = 0; x < 3; x++) edges.push([y * 4 + x, y * 4 + x + 1]);
    for (let y = 0; y < 3; y++) for (let x = 0; x < 4; x++) edges.push([y * 4 + x, y * 4 + x + 4]);
    return /* wgsl *∕ `
struct D { scale: vec2f, lo: f32, rst: f32 };
struct FO { @location(0) a: vec4f, @location(1) b: vec4f, @location(2) c: vec4f };
@group(0) @binding(0) var src: texture_external;
@group(0) @binding(1) var<uniform> d: D;
@group(0) @binding(2) var slowT: texture_2d<f32>;   // состояние прошлого кадра: .r медленный фон (скользящее среднее максимума B блока, τ ≈ 1,5 с вверх), .b быстрый (τ ≈ 120 мс)
fn ld(q: vec2i) -> vec3f { return textureLoad(src, clamp(q, vec2i(0), vec2i(textureDimensions(src)) - vec2i(1))).rgb; }
@fragment fn fs(vin: VO) -> FO {
  let o = vec2i(floor(floor(vin.pos.xy) * d.scale));
${px.join('\n')}
  let mean = (${sum(idx.map((i) => `y${i}`))}) / 16.0;
  let clip = (${sum(idx.map((i) => sel(`m${i} >= 0.97`)))}) / 16.0;
  let bright = (${sum(idx.map((i) => sel(`b${i} >= d.lo + 0.02`)))}) / 16.0;
  let mxb = max(max(max(b0, b1), max(b2, b3)), max(max(max(b4, b5), max(b6, b7)), max(max(max(b8, b9), max(b10, b11)), max(max(b12, b13), max(b14, b15)))));
  let edge = (${sum(edges.map(([a, b]) => sel(`abs(y${a} - y${b}) > 0.30`)))}) / 24.0;
  let hot = ${sum(idx.map((i) => `w${i}`))};
  let hcol = ${sum(idx.map((i) => `c${i} * w${i}`))};
  let hotFrac = hot / 16.0;
  let col = hcol / max(hot, 1e-4);
  let lab = oklab(toLin(col));
  let ch = length(lab.yz);
  let hue = atan2(lab.z, lab.y);
  let hueTop = 1.0 - smoothstep(1.85, 2.05, hue);
  let wOr = smoothstep(0.135, 0.165, ch) * smoothstep(0.55, 0.75, hue) * hueTop;
  let wYe = smoothstep(0.115, 0.14, ch) * smoothstep(1.08, 1.30, hue) * hueTop;
  let fire = max(wOr, wYe) * smoothstep(0.12, 0.40, hotFrac);
  // рост: на сколько блок ярче своего медленного фона (на склейке и в первом кадре 0). Вспышка и взрыв появляются за 1–3 кадра, стена и небо стоят
  let sl = textureLoad(slowT, vec2i(vin.pos.xy), 0);
  let rise = select(clamp(mxb - sl.r, 0.0, 1.0), 0.0, d.rst > 0.5);
  // скачок (со знаком): на сколько блок ярче или темнее, чем был за последние ~3 кадра. Взрыв и вспышка дают его сразу на большой площади и только вверх;
  // движущийся предмет даёт полоску вверх спереди и такую же вниз сзади, после размытия они гасят друг друга
  let jump = select(clamp(mxb - sl.b, -1.0, 1.0), 0.0, d.rst > 0.5);
  var r: FO;
  r.a = vec4f(mean, clip, bright, edge);
  r.b = vec4f(mxb, jump, fire, rise);
  r.c = vec4f(hcol / 16.0, 1.0);
  return r;
}`;
  })();

  // 2) окружение: гауссиан σ ≈ 24 пикселя видео по блокам 4×4, в два прохода (по x в кадр 1/16 × 1/4, по y в кадр 1/16).
  //    13 билинейных выборок через блок на проход (каждая берёт среднее 2 блоков). FS_HWIDE: одна текстура (свечение), FS_HWIDE2: две сразу
  //    (карта 0 и карта 1) в две цели: на один проход меньше; карта 1 с вдвое большим радиусом
  const FS_HWIDE = /* wgsl *∕ `
struct W { dir: vec2f, pad: vec2f };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> wu: W;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let dims = vec2f(textureDimensions(tex));
  let p0 = vin.uv * dims;
  var s = vec4f(0.0);
  var w = 0.0;
  for (var i = -6; i <= 6; i++) {
    let o = f32(i) * 1.5;
    let k = exp(-o * o / 24.5);       // σ = 3,5 блока (≈ 14 px): свечение тесное, не молочное облако на пол-экрана
    s += textureSampleLevel(tex, samp, (p0 + wu.dir * o) / dims, 0.0) * k;
    w += k;
  }
  return s / w;
}`;
  // противотень: поле «подъём вокруг» на кадре 1/16 из размытого свечения (альфа = усиление блока), σ = 3 блока 1/16 (≈ 48 px видео) по каждой оси
  const FS_CSB = /* wgsl *∕ `
struct W { dir: vec2f, pad: vec2f };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tex: texture_2d<f32>;
@group(0) @binding(2) var<uniform> wu: W;
@group(0) @binding(3) var prev: texture_2d<f32>;
@group(0) @binding(4) var<storage, read> cutc: array<u32, 4>;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let dims = vec2f(textureDimensions(tex));
  let p0 = vin.uv * dims;
  var s = 0.0;
  var w = 0.0;
  for (var i = -9; i <= 9; i++) {
    let o = f32(i);
    let k = exp(-o * o / 18.0);
    let v = textureSampleLevel(tex, samp, (p0 + wu.dir * o) / dims, 0.0);
    s += select(v.r, max(v.a - 1.0, 0.0), wu.pad.x > 0.5) * k;
    w += k;
  }
  // второй проход сглаживает поле во времени (pad.y = доля нового кадра): мигающая лампа не «качает» затемнение вокруг; на новом плане берём новое
  let pv = textureLoad(prev, vec2i(vin.pos.xy), 0).r;
  return vec4f(mix(pv, s / w, select(wu.pad.y, 1.0, cutc[2] > 0u)), 0.0, 0.0, 1.0);
}`;
  const FS_HWIDE2 = /* wgsl *∕ `
struct W { dir: vec2f, pad: vec2f };
struct WO { @location(0) a: vec4f, @location(1) b: vec4f };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var ta: texture_2d<f32>;
@group(0) @binding(2) var tb: texture_2d<f32>;
@group(0) @binding(3) var<uniform> wu: W;
@fragment fn fs(vin: VO) -> WO {
  let dims = vec2f(textureDimensions(ta));
  let p0 = vin.uv * dims;
  var sa = vec4f(0.0);
  var sb = vec4f(0.0);
  var w = 0.0;
  for (var i = -6; i <= 6; i++) {
    let o = f32(i) * 2.0;
    let k = exp(-o * o / 72.0);       // σ = 6 блоков для карты 0
    sa += textureSampleLevel(ta, samp, (p0 + wu.dir * o) / dims, 0.0) * k;
    // карта 1 (плотность огня) шире, σ = 12 блоков ≈ 48 px: белое ядро большого огненного шара (оно не тёплое по цвету) попадает внутрь пятна
    sb += textureSampleLevel(tb, samp, (p0 + wu.dir * o * 2.0) / dims, 0.0) * k;
    w += k;
  }
  var r: WO;
  r.a = sa / w;
  r.b = sb / w;
  return r;
}`;

  // 3а) морфология по максимуму «яркости для HDR» в блоке (кадр 1/4): серая эрозия (минимум), затем дилатация (максимум) одного радиуса = открытие.
  //     Всё, что меньше окна (искра, лампочка, блик, тонкий штрих), при открытии пропадает; крупное светлое (окно, стена, небо с облаками) остаётся.
  //     «Белая шляпа» (максимум − открытие) = на сколько небольшой яркий пятачок выше своего фона
  const FS_MORPH = /* wgsl *∕ `
struct M { dir: vec2i, r: i32, mode: i32, ch: i32, p0: i32, p1: i32, p2: i32 };
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var<uniform> mu: M;
fn rd(q: vec2i) -> f32 { let t = textureLoad(tex, q, 0); return select(t.r, t.b, mu.ch == 1); }
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let hi = vec2i(textureDimensions(tex)) - vec2i(1);
  let dil = mu.mode == 1;
  var m = select(1.0, 0.0, dil);
  for (var i = -mu.r; i <= mu.r; i++) {
    let v = rd(clamp(q + mu.dir * i, vec2i(0), hi));
    m = select(min(m, v), max(m, v), dil);
  }
  return vec4f(m, 0.0, 0.0, 1.0);
}`;

  // 3б) «купол»: расстояние внутри яркого пятна до его края (блоки 4×4, кадр 1/4). Точное евклидово расстояние, раздельно (Felzenszwalb, радиус R):
  //     проход 0 по строке: сколько блоков вдоль x до ближайшего «не яркого» (яркий = доля ярких пикселей ≥ 0,5, h0.b), проход 1 по столбцу:
  //     D² = min по j (dx(x, y + j)² + j²). Вне пятна 0, внутри растёт к середине, на краю кадра пятно продолжается (кадр не край).
  const FS_HDOME = /* wgsl *∕ `
struct DM { ax: i32, r: i32, p0: i32, p1: i32 };
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var<uniform> mu: DM;
fn ins(q: vec2i) -> bool {
  let hi = vec2i(textureDimensions(tex)) - vec2i(1);
  return textureLoad(tex, clamp(q, vec2i(0), hi), 0).b >= 0.5;
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let R = f32(mu.r);
  if (mu.ax == 0) {                                 // в строке: расстояние до первого неяркого, дальше смотреть незачем
    if (!ins(q)) { return vec4f(0.0, 0.0, 0.0, 1.0); }
    var d = R;
    for (var i = 1; i <= 32; i++) {
      if (!(ins(q + vec2i(i, 0)) && ins(q - vec2i(i, 0)))) { d = min(d, f32(i)); break; }
    }
    return vec4f(d, 0.0, 0.0, 1.0);
  }
  // в столбце: от центра наружу, и только пока j² меньше уже найденного (дальше ближе не будет)
  let hi = vec2i(textureDimensions(tex)) - vec2i(1);
  let d0 = textureLoad(tex, q, 0).r;
  var m = min(R * R * 2.0, d0 * d0);
  for (var j = 1; j <= 32; j++) {
    let j2 = f32(j * j);
    if (j2 >= m) { break; }
    let a = textureLoad(tex, clamp(q + vec2i(0, j), vec2i(0), hi), 0).r;
    let b = textureLoad(tex, clamp(q - vec2i(0, j), vec2i(0), hi), 0).r;
    m = min(m, min(a * a, b * b) + j2);
  }
  return vec4f(sqrt(m), 0.0, 0.0, 1.0);
}`;

  // 3) контексты (общая часть карты и отладки под курсором). Блики: «небольшой контрастный источник света» (Meylan/Daly/Süsstrunk: низкие частоты
  //    двух масштабов + размер пятна по морфологии), без текста (по форме: плотные тонкие штрихи), без одиночных точек шума, без вытянутых
  //    полос (отсвет на краю ткани) и только близко к белому. Огонь: крупное яркое тёплое (плотность огненных блоков в окружении σ ≈ 24 px,
  //    без привязки к размеру пятна). Вспышка: блок резко ярче своего медленного фона и таких блоков вокруг много (цвет не важен: бледный кремовый
  //    взрыв на сепии, выстрел, молния); стена и небо стоят, поэтому не поднимаются.
  const HC_CTX = /* wgsl *∕ `
struct HF { th: f32, pres: f32, con: f32, txt: f32, spec: f32, comp: f32, mk: f32, bump: f32, fireCtx: f32, gate: f32, loc: f32, flash: f32, ha: f32, bg: f32, c1: f32, ring: f32, src: f32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var h0t: texture_2d<f32>;
@group(0) @binding(2) var hwt: texture_2d<f32>;
@group(0) @binding(3) var opt: texture_2d<f32>;
@group(0) @binding(4) var h1t: texture_2d<f32>;
@group(0) @binding(5) var hbt: texture_2d<f32>;
fn hcF(q: vec2i, uv: vec2f, gm: f32, gc: f32, full: bool) -> HF {
  let h0 = textureLoad(h0t, q, 0);                    // блок 4×4: (средняя, выбитые, яркие, перепады)
  let hw = textureSampleLevel(hwt, samp, uv, 0.0);    // то же, размыто σ ≈ 24 пикселя видео: «что вокруг»
  let op = textureLoad(opt, q, 0).r;                  // открытие максимума B: остаётся только крупное
  let hb = textureLoad(h1t, q, 0);                    // (максимум B, скачок яркости, блок-огонь, рост яркости)
  let hbw = textureSampleLevel(hbt, samp, uv, 0.0);   // то же, размыто
  var f: HF;
  // небольшое яркое пятно: на сколько оно выше своего фона (фон = открытие, то есть то, что осталось после удаления мелкого).
  // Крупное светлое (окно, стена, небо) выше фона не поднимается: th ≈ 0
  let mxb = hb.r;
  // у лампы со свечением открытие видит ореол как «фон»: тогда фоном считаем среднюю яркость вокруг (если открытие не говорит «большой светлый объект»)
  f.bg = mix(min(op, hw.r), op, smoothstep(0.55, 0.75, op));
  f.th = smoothstep(0.25, 0.55, mxb - f.bg);
  // скопление из ≥ 2–3 ярких пикселей (одиночные яркие точки шума и артефакты сжатия не считаются)
  f.pres = smoothstep(0.08, 0.22, h0.b);
  // контраст с окружением
  f.con = smoothstep(0.04, 0.20, h0.r - hw.r);
  // текст/субтитры: вокруг много тонких перепадов в одной области. Берём максимум по соседним отсчётам (расширяем область текста на ~24 px),
  // иначе первые и последние буквы строки, у которых текст только с одной стороны, остаются неотмеченными
  let tw = 1.0 / vec2f(textureDimensions(hwt));
  f.ha = max(max(hw.a, textureSampleLevel(hwt, samp, uv + vec2f(1.5 * tw.x, 0.0), 0.0).a), max(textureSampleLevel(hwt, samp, uv - vec2f(1.5 * tw.x, 0.0), 0.0).a,
           max(textureSampleLevel(hwt, samp, uv + vec2f(0.0, tw.y), 0.0).a, textureSampleLevel(hwt, samp, uv - vec2f(0.0, tw.y), 0.0).a)));
  f.txt = smoothstep(0.012, 0.04, f.ha);
  // блик = пик почти до белого: у отсвета на ткани и листьев максимум канала ниже, он тусклее (0,6–0,85)
  f.spec = smoothstep(0.84, 0.92, mxb);
  // блик остаётся, только если все прочие множители не ноль: тогда (и в отладке) берём 17 отсчётов компактности и вытянутости
  let pre = f.th * f.pres * f.con * f.spec * (1.0 - f.txt);
  if (full || pre > 0.0) {
    // компактность: у точки и лампы яркие блоки занимают малую долю окружения, у вытянутой полосы (край формы, лямка) заметно больше.
    // c1 = доля ярких в окне ≈ 5×5 блоков (9 отсчётов), c2 = доля в окружении σ ≈ 24 px; у пятна c1/c2 велико (≥ 3), у полосы около 1
    let t0 = 1.0 / vec2f(textureDimensions(h0t));
    f.c1 = (textureSampleLevel(h0t, samp, uv, 0.0).b + textureSampleLevel(h0t, samp, uv + vec2f(2.0 * t0.x, 0.0), 0.0).b + textureSampleLevel(h0t, samp, uv - vec2f(2.0 * t0.x, 0.0), 0.0).b
      + textureSampleLevel(h0t, samp, uv + vec2f(0.0, 2.0 * t0.y), 0.0).b + textureSampleLevel(h0t, samp, uv - vec2f(0.0, 2.0 * t0.y), 0.0).b
      + textureSampleLevel(h0t, samp, uv + 2.0 * t0, 0.0).b + textureSampleLevel(h0t, samp, uv - 2.0 * t0, 0.0).b
      + textureSampleLevel(h0t, samp, uv + vec2f(2.0 * t0.x, -2.0 * t0.y), 0.0).b + textureSampleLevel(h0t, samp, uv + vec2f(-2.0 * t0.x, 2.0 * t0.y), 0.0).b) / 9.0;
    // вытянутость: у полосы яркие блоки есть по обе стороны от точки вдоль какой-то оси (на расстоянии 6 блоков ≈ 24 px), у пятна и точки нет.
    // Берём лучшую из 4 осей: min(одна сторона, другая); у пятна любой стороны мало, у полосы любой ширины обе стороны яркие
    let rx = 6.0 * t0.x;
    let ry = 6.0 * t0.y;
    let r0 = min(textureSampleLevel(h0t, samp, uv + vec2f(rx, 0.0), 0.0).b, textureSampleLevel(h0t, samp, uv - vec2f(rx, 0.0), 0.0).b);
    let r1 = min(textureSampleLevel(h0t, samp, uv + vec2f(0.0, ry), 0.0).b, textureSampleLevel(h0t, samp, uv - vec2f(0.0, ry), 0.0).b);
    let r2 = min(textureSampleLevel(h0t, samp, uv + vec2f(rx, ry) * 0.75, 0.0).b, textureSampleLevel(h0t, samp, uv - vec2f(rx, ry) * 0.75, 0.0).b);
    let r3 = min(textureSampleLevel(h0t, samp, uv + vec2f(rx, -ry) * 0.75, 0.0).b, textureSampleLevel(h0t, samp, uv - vec2f(rx, -ry) * 0.75, 0.0).b);
    f.ring = max(max(r0, r1), max(r2, r3));
    f.comp = smoothstep(1.5, 2.8, f.c1 / (hw.b + 0.005)) * (1.0 - smoothstep(0.02, 0.10, f.ring));
  }
  f.mk = pre * f.comp;
  // «купол» плато (Rempel): у границы среднего по размеру выбитого пятна подъём слабее, в середине полный; малые источники не ослабляем
  f.bump = smoothstep(0.12, 0.30, hw.g) * (1.0 - smoothstep(0.35, 0.65, hw.g));
  // огонь: плотность тёплых горячих блоков вокруг. Плавный подъём к середине пятна (внутренний «купол»), по краю слабее
  f.fireCtx = smoothstep(0.04, 0.35, hbw.b) * (1.0 - smoothstep(0.004, 0.02, f.ha));   // текст (жёлтые субтитры) гасит огонь раньше, чем блики
  // вспышка: блок ярче своего медленного фона (loc) и недавно был сильный скачок яркости на большой площади (gate: тонкая кромка движущегося предмета
  // при размытии σ ≈ 48 px не набирает; белая одежда и предметы в кадре, плавно ярчающие или едущие, не вспышка). gm = память скачка (затухает ~0,8 с),
  // чтобы взрыв, длящийся секунды, держался, пока блок ярче своего фона
  // gc = «сменился весь кадр» (склейка, резкая смена плана): рост и скачок тогда не вспышка
  f.loc = smoothstep(0.15, 0.35, hb.a * (1.0 - gc));
  f.gate = max(smoothstep(0.14, 0.24, hbw.g * (1.0 - gc)), gm);
  // источник или освещённая вспышкой поверхность. Измерено на взрыве органа в Tears of Steel (кадры 12033–12038, источник против колонн, труб и арки,
  // которые он освещает; 17620 кадров фильма, оценка по блокам): не разделяют насыщенность цвета, перепад цвета при смене кадра и гладкость отношения
  // кадра к фону (AUC 0,5–0,64), «узор» как гладкость отношения тоже нет. Разделяют: (а) плотность выбитых каналов вокруг (σ ≈ 24 px): у ядра взрыва 0,4–0,6,
  // у освещённой поверхности 0,05–0,1 (диффузная не доходит до белого), AUC 0,96; (б) «плато»: внутри источника яркость почти не отличается от окружения
  // (|средняя − окружение| ≈ 0,02–0,05), у освещённых деталей поверхности на фоне тёмного 0,12–0,2. (б) нужно для бледного взрыва без выбитых каналов
  // (сепия: только (а) терял 26% его площади)
  f.src = max(smoothstep(0.10, 0.30, hw.g), 1.0 - smoothstep(0.03, 0.07, abs(h0.r - hw.r)));
  f.flash = f.loc * f.gate * f.src * (1.0 - smoothstep(0.004, 0.02, f.ha));
  return f;
}`;

  // 3а) карта: временное сглаживание контекстов: мгновенно вверх (вспышка в 1–3 кадра успевает), медленнее вниз (без мерцания);
  //     на склейке и после перемотки берём новую карту как есть. Вспышка держится, пока блок ярче своего медленного фона (τ ≈ 1,5 с).
  //     Выход 0: (блики, купол, вспышка, огонь); выход 1: избыточная энергия поднятых источников (для свечения), в альфе усиление блока (для строки
  //     состояния «пик»); выход 2: (медленный фон, средняя яркость блока в этом кадре, быстрый фон, память скачка)
  const FS_HCM = /* wgsl *∕ `
struct E { kUp: f32, kDown: f32, reset: f32, lo: f32, K: f32, sE: f32, fE: f32, kSu: f32, kSd: f32, loS: f32, hold: f32, kF: f32, hard: f32, pa: f32, pb: f32, pc: f32 };
struct CO { @location(0) m: vec4f, @location(1) g: vec4f, @location(2) s: vec4f };
${HC_CTX}
@group(0) @binding(6) var hct: texture_2d<f32>;
@group(0) @binding(7) var prev: texture_2d<f32>;
@group(0) @binding(8) var<uniform> eu: E;
@group(0) @binding(9) var prevS: texture_2d<f32>;
@group(0) @binding(10) var hDt: texture_2d<f32>;
@group(0) @binding(11) var<storage, read> cutc: array<u32, 4>;
${HDR_GAIN}
@fragment fn fs(vin: VO) -> CO {
  let q = vec2i(vin.pos.xy);
  let ps = textureLoad(prevS, q, 0);                  // (медленный фон, средняя яркость блока, быстрый фон, память скачка) в прошлом кадре
  // склейка по самому кадру: доля блоков, у которых средняя яркость заметно изменилась против прошлого кадра (считает CS_HCUT по всем блокам этого же кадра).
  // Склейка меняет почти все блоки, взрыв только свою часть. (Гистограмма принимает крупный взрыв за склейку, поэтому ей состояние вспышки не доверяем.)
  // Раньше брали 16 точек сетки: резкая склейка на светлый план могла не пройти порог (0,46 против 0,45), и несколько секунд весь светлый план числился «вспышкой»
  let gc = smoothstep(0.45, 0.65, f32(cutc[0]) * eu.pa);
  // наплыв: план сменился за ~0,5 с, а не за кадр (CS_HPLAN). Пока он не позади, рост яркости не вспышка: иначе на новом светлом плане горел бы силуэт прошлого
  let plan = f32(cutc[1]) / 65535.0;
  let fresh = cutc[2] > 0u;                           // рисунок кадра другой: от прошлой карты ничего не берём
  let frs = plan > 0.5 || eu.hard > 0.5 || gc > 0.5;                // состояние вспышки сбрасываем: первый кадр, перемотка, склейка
  let f = hcF(q, vin.uv, select(ps.a * eu.hold, 0.0, frs), select(max(gc, plan), 1.0, eu.hard > 0.5), false);
  let h0 = textureLoad(h0t, q, 0);
  let mxb = textureLoad(h1t, q, 0).r;
  let cur = vec4f(f.mk, 1.0 - 0.45 * f.bump, f.flash, f.fireCtx);
  var nw = cur;
  var slow = mxb;
  var fast = mxb;
  if (eu.reset < 0.5 && !fresh) {
    let pm = textureLoad(prev, q, 0);                 // (блики, купол, вспышка, огонь) в прошлом кадре
    // где содержимое блока резко сменилось (склейка, быстрое движение), прошлое не тянем: иначе «призрак» подъёма на новом месте
    let chg = smoothstep(0.08, 0.25, abs(h0.r - ps.g));
    // у огня и вспышки сброс по смене содержимого вдвое слабее: у затухающей вспышки яркость падает за 2–4 кадра, карта должна спадать плавно, а не обрываться
    var k = max(select(vec4f(eu.kDown), vec4f(eu.kUp), cur > pm), vec4f(chg, chg, chg * 0.5, chg * 0.5));
    // «здесь уже не источник» (исчез, стал частью большого светлого): сбрасываем сразу, иначе на его месте остаётся призрак подъёма.
    // Плавно спадает только неуверенная карта (мерцание значений между 0,1 и 1), это и есть защита от мерцания
    if (cur.x < 0.1) { k.x = 1.0; }
    nw = pm + (cur - pm) * k;
  }
  if (!frs) {
    let ps2 = ps;
    slow = ps2.r + (mxb - ps2.r) * select(eu.kSd, eu.kSu, mxb > ps2.r);
    fast = ps2.b + (mxb - ps2.b) * eu.kF;
  }
  // усиление блока и избыточная энергия (линейный свет) для свечения. Светят только сильные источники (усиление ≥ 55–90% от возможного): диффузный отсвет не светится
  let lvlB = smoothstep(eu.lo, eu.lo + 0.13, mxb);
  let lvlS = smoothstep(eu.loS, eu.loS + 0.13, mxb);
  let wS = clamp(nw.x * nw.y * HDR_BOOST, 0.0, 1.0) * lvlS;
  let wF = max(nw.w, nw.z) * lvlB;
  let g = hdrGain(wS, wF, eu.K, eu.sE, eu.fE, domeF(textureLoad(hDt, q, 0).r));
  let he = toLin(textureLoad(hct, q, 0).rgb);
  let strong = smoothstep(0.55, 0.90, (g - 1.0) / max(eu.K - 1.0, 0.1));
  var o: CO;
  o.m = nw;
  o.g = vec4f(he * (g - 1.0) * strong, g);
  o.s = vec4f(slow, h0.r, fast, f.gate);
  return o;
}`;

  // 3в) «пик»: максимум усиления по блокам и число поднятых блоков (для строки состояния). Один сброс атомика на группу.
  //     pk[2] = блоки «огня», pk[3] = блоки «вспышки» (по карте, до ослабления по площади)
  const CS_HPK = /* wgsl *∕ `
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var hmap: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> pk: array<atomic<u32>, 4>;
var<workgroup> wm: atomic<u32>;
var<workgroup> wc: atomic<u32>;
var<workgroup> wf: atomic<u32>;
var<workgroup> wt: atomic<u32>;
@compute @workgroup_size(16, 16)
fn cs(@builtin(global_invocation_id) gid: vec3u, @builtin(local_invocation_index) li: u32) {
  if (li == 0u) { atomicStore(&wm, 0u); atomicStore(&wc, 0u); atomicStore(&wf, 0u); atomicStore(&wt, 0u); }
  workgroupBarrier();
  let sz = textureDimensions(tex);
  if (gid.x < sz.x && gid.y < sz.y) {
    let g = textureLoad(tex, vec2i(gid.xy), 0).a;
    atomicMax(&wm, u32(clamp(g, 0.0, 16.0) * 1000.0));
    if (g > 1.1) { atomicAdd(&wc, 1u); }
    let hv = textureLoad(hmap, vec2i(gid.xy), 0);
    if (hv.a > 0.2) { atomicAdd(&wf, 1u); }   // блоки «огня» (по карте, до ослабления по площади)
    if (hv.b > 0.2) { atomicAdd(&wt, 1u); }   // блоки «вспышки»
  }
  workgroupBarrier();
  if (li == 0u) { atomicMax(&pk[0], atomicLoad(&wm)); atomicAdd(&pk[1], atomicLoad(&wc)); atomicAdd(&pk[2], atomicLoad(&wf)); atomicAdd(&pk[3], atomicLoad(&wt)); }
}`;

  // 3в') склейка: сумма «блок заметно изменился» (smoothstep(0,04; 0,15; |Δ средней яркости|) × 255) по всем блокам кадра 1/4 → cc[0]
  const CS_HCUT = /* wgsl *∕ `
struct R { stride: u32, head: u32, back: u32, adv: u32, slots: u32, hard: u32, inv: f32, pa: u32 };
@group(0) @binding(0) var cur: texture_2d<f32>;
@group(0) @binding(1) var prv: texture_2d<f32>;
@group(0) @binding(2) var<storage, read_write> cc: array<atomic<u32>, 4>;
@group(0) @binding(3) var<storage, read_write> ring: array<f32>;
@group(0) @binding(4) var<uniform> r: R;
var<workgroup> wa: atomic<u32>;
var<workgroup> wm: atomic<u32>;
var<workgroup> wn: atomic<u32>;
@compute @workgroup_size(16, 16)
fn cs(@builtin(global_invocation_id) gid: vec3u, @builtin(local_invocation_index) li: u32, @builtin(workgroup_id) wid: vec3u, @builtin(num_workgroups) nw: vec3u) {
  if (li == 0u) { atomicStore(&wa, 0u); atomicStore(&wm, 0u); atomicStore(&wn, 0u); }
  workgroupBarrier();
  let sz = textureDimensions(cur);
  if (gid.x < sz.x && gid.y < sz.y) {
    let y = textureLoad(cur, vec2i(gid.xy), 0).r;
    let d = abs(y - textureLoad(prv, vec2i(gid.xy), 0).g);
    atomicAdd(&wa, u32(smoothstep(0.04, 0.15, d) * 255.0 + 0.5));
    atomicAdd(&wm, u32(clamp(y, 0.0, 1.0) * 4095.0 + 0.5));
    atomicAdd(&wn, 1u);
  }
  workgroupBarrier();
  if (li == 0u) {
    atomicAdd(&cc[0], atomicLoad(&wa));
    ring[4u + r.head * r.stride + wid.y * nw.x + wid.x] = f32(atomicLoad(&wm)) / (4095.0 * f32(max(1u, atomicLoad(&wn))));
  }
}`;

  // 3в'') смена плана наплывом: крупный рисунок кадра против рисунка до 0,5 с назад → cc[1], cc[2]
  const CS_HPLAN = /* wgsl *∕ `
struct R { stride: u32, head: u32, back: u32, adv: u32, slots: u32, hard: u32, inv: f32, pa: u32 };
@group(0) @binding(0) var<storage, read_write> cc: array<u32, 4>;   // (изменённые блоки, план сменился 0..65535, карту взять заново, —)
@group(0) @binding(1) var<storage, read_write> ring: array<f32>;    // [0] = сколько записей назад был последний сброс, дальше кольцо рисунков
@group(0) @binding(2) var<uniform> r: R;
// (корреляция с рисунком на b записей раньше, доля светлых клеток в нём)
fn cmp(b: u32) -> vec2f {
  let o = 4u + r.head * r.stride;
  let p = 4u + ((r.head + r.slots - b) % r.slots) * r.stride;
  let n = f32(r.stride);
  var ma = 0.0; var mb = 0.0; var lit = 0.0;
  for (var i = 0u; i < r.stride; i++) { ma += ring[o + i]; mb += ring[p + i]; lit += select(0.0, 1.0, ring[p + i] > 0.4); }
  ma /= n; mb /= n;
  var ab = 0.0; var aa = 0.0; var bb = 0.0;
  for (var i = 0u; i < r.stride; i++) {
    let a = ring[o + i] - ma; let c = ring[p + i] - mb;
    ab += a * c; aa += a * a; bb += c * c;
  }
  return vec2f(ab / sqrt(aa * bb + 1e-6), lit / n);
}
@compute @workgroup_size(1)
fn cs() {
  let cut = smoothstep(0.45, 0.65, f32(cc[0]) * r.inv) > 0.5;
  var age = min(ring[0] + f32(r.adv), 1000.0);
  var plan = 0.0;
  var fresh = r.hard > 0u;
  if (fresh) {
    age = 0.0;
  } else if (cut) {
    // после склейки сравниваем только кадры нового плана; карту начинаем заново, если рисунок и правда другой (крупный взрыв рисунок сохраняет)
    fresh = cmp(1u).x < 0.5;
    age = 0.0;
  } else {
    let b = min(r.back, u32(age));
    if (b > 0u) {
      // силуэт оставляет только светлый прошлый план; из темноты вспышка гореть должна
      let c = cmp(b);
      plan = (1.0 - smoothstep(0.35, 0.50, c.x)) * smoothstep(0.02, 0.06, c.y);
      fresh = plan > 0.5;
    }
  }
  ring[0] = age;
  cc[1] = u32(plan * 65535.0 + 0.5);
  cc[2] = select(0u, 1u, fresh);
}`;

  // 3г) отладка под курсором (только при включённой маске): все множители карты и веса подъёма для пикселя под мышью, 1 поток
  const CS_HDBG = /* wgsl *∕ `
struct DU { uv: vec2f, lo: f32, loS: f32, K: f32, sE: f32, fE: f32, zoneK: f32, inv: f32, pa: f32, pb: f32, pc: f32 };
${HC_CTX}
@group(0) @binding(6) var src8: texture_2d<f32>;
@group(0) @binding(7) var hE: texture_2d<f32>;
@group(0) @binding(8) var hS: texture_2d<f32>;
@group(0) @binding(9) var<uniform> du: DU;
@group(0) @binding(10) var<storage, read> pkr: array<u32, 4>;
@group(0) @binding(11) var<storage, read_write> outv: array<f32, 64>;
@group(0) @binding(12) var hDd: texture_2d<f32>;
${HDR_GAIN}
${HDR_W}
@compute @workgroup_size(1)
fn cs() {
  let q = clamp(vec2i(du.uv * vec2f(textureDimensions(h0t))), vec2i(0), vec2i(textureDimensions(h0t)) - vec2i(1));
  let qs = clamp(vec2i(du.uv * vec2f(textureDimensions(src8))), vec2i(0), vec2i(textureDimensions(src8)) - vec2i(1));
  let c = clamp(textureLoad(src8, qs, 0).rgb, vec3f(0.0), vec3f(1.0));
  let sl = textureLoad(hS, q, 0);
  let f = hcF(q, du.uv, sl.a, 0.0, true);
  let h0 = textureLoad(h0t, q, 0);
  let hb = textureLoad(h1t, q, 0);
  let hw = textureSampleLevel(hwt, samp, du.uv, 0.0);
  let hbw = textureSampleLevel(hbt, samp, du.uv, 0.0);
  let m = textureSampleLevel(hE, samp, du.uv, 0.0);
  let lab = oklab(toLin(c));
  let dd = textureSampleLevel(hDd, samp, du.uv, 0.0).r;
  let w = hdrW(c, du.uv, m, f32(pkr[2]) * du.inv, f32(pkr[3]) * du.inv, du.lo, du.loS, du.zoneK, dd);
  let g = hdrGain(w.wS, max(w.wFire, w.wFl), du.K, du.sE, du.fE, domeF(dd));
  let bc = 0.5 * (luma(c) + max(c.r, max(c.g, c.b)));
  var v = array<f32, 45>(
    luma(c), bc, length(lab.yz), atan2(lab.z, lab.y), max(c.r, max(c.g, c.b)),
    h0.r, h0.g, h0.b, h0.a,
    hb.r, hb.g, hb.b, hb.a,
    hw.r, hw.b, f.bg, hbw.b, hbw.g, sl.r, f.ha,
    f.th, f.pres, f.con, f.txt, f.spec, f.comp, f.mk, f.fireCtx, f.gate, f.loc, f.flash,
    m.x, m.y, m.z, m.w, w.lvl, w.lvlS, g, w.fAtt, w.fAttT, f.c1, f.ring, dd, domeF(dd), f.src);
  for (var i = 0; i < 45; i++) { outv[i] = v[i]; }
}`;


  // 6б. Adaptive Sharpen (bacondither), порт без изменения алгоритма, версия 2018-04-14.
  //
  // Copyright (c) 2015-2018, bacondither
  // All rights reserved.
  //
  // Redistribution and use in source and binary forms, with or without
  // modification, are permitted provided that the following conditions
  // are met:
  // 1. Redistributions of source code must retain the above copyright
  //    notice, this list of conditions and the following disclaimer
  //    in this position and unchanged.
  // 2. Redistributions in binary form must reproduce the above copyright
  //    notice, this list of conditions and the following disclaimer in the
  //    documentation and/or other materials provided with the distribution.
  //
  // THIS SOFTWARE IS PROVIDED BY THE AUTHORS ``AS IS'' AND ANY EXPRESS OR
  // IMPLIED WARRANTIES, INCLUDING, BUT NOT LIMITED TO, THE IMPLIED WARRANTIES
  // OF MERCHANTABILITY AND FITNESS FOR A PARTICULAR PURPOSE ARE DISCLAIMED.
  // IN NO EVENT SHALL THE AUTHOR BE LIABLE FOR ANY DIRECT, INDIRECT,
  // INCIDENTAL, SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT
  // NOT LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
  // DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
  // THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
  // (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE OF
  // THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
  //
  // Что изменено относительно оригинала: два прохода сохранены (карта границ отдельно), карта хранит (яркость, граница)
  // без смещения a_offset; границы текстуры берутся с зажимом; добавлено ослабление на коже; curve_height берётся
  // из ползунка «Резкость». Зерно и шторка вынесены в итоговый проход (7), здесь только резкость в разрешении обработки.
  // Проход 1: яркость CtL и граница edge*c_comp для каждого пикселя
  const FS_AEDGE = /* wgsl *∕ `
@group(0) @binding(0) var tex: texture_2d<f32>;
fn g(q: vec2i, o: vec2i) -> vec3f {
  let sz = vec2i(textureDimensions(tex));
  return clamp(textureLoad(tex, clamp(q + o, vec2i(0), sz - vec2i(1)), 0).rgb, vec3f(0.0), vec3f(1.0));
}
fn ctl(c: vec3f) -> f32 { return sqrt(dot(vec3f(0.2558, 0.6511, 0.0931), clamp(c * abs(c), vec3f(0.0), vec3f(1.0)))); }
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let c0 = g(q, vec2i(0, 0));
  let c1 = g(q, vec2i(-1, -1));
  let c2 = g(q, vec2i(0, -1));
  let c3 = g(q, vec2i(1, -1));
  let c4 = g(q, vec2i(-1, 0));
  let c5 = g(q, vec2i(1, 0));
  let c6 = g(q, vec2i(-1, 1));
  let c7 = g(q, vec2i(0, 1));
  let c8 = g(q, vec2i(1, 1));
  let c9 = g(q, vec2i(0, -2));
  let c10 = g(q, vec2i(-2, 0));
  let c11 = g(q, vec2i(2, 0));
  let c12 = g(q, vec2i(0, 2));
  // Blur, gauss 3x3
  let blur = (2.0 * (c2 + c4 + c5 + c7) + (c1 + c3 + c6 + c8) + 4.0 * c0) / 16.0;
  // Contrast compression, center = 0.5, scaled to 1/3
  let cComp = saturate(4.0 / 15.0 + 0.9 * exp2(dot(blur, vec3f(-37.0 / 15.0))));
  // Edge detection
  let edge = length(1.38 * abs(blur - c0)
                  + 1.15 * (abs(blur - c2) + abs(blur - c4) + abs(blur - c5) + abs(blur - c7))
                  + 0.92 * (abs(blur - c1) + abs(blur - c3) + abs(blur - c6) + abs(blur - c8))
                  + 0.23 * (abs(blur - c9) + abs(blur - c10) + abs(blur - c11) + abs(blur - c12)));
  return vec4f(ctl(c0), edge * cComp, 0.0, 1.0);
}`;

  // Проход 2: сама резкость. WGSL собирается из JS с полностью развёрнутыми циклами: индексация массивов по переменной
  // в шейдере уходит в память потока (на M4 это +15 мс), со скалярами всё живёт в регистрах.
  const FS_ADAPT = (() => {
    const N = 25;
    const OFS = [[0, 0], [-1, -1], [0, -1], [1, -1], [-1, 0], [1, 0], [-1, 1], [0, 1], [1, 1], [0, -2], [-2, 0], [2, 0], [0, 2],
      [0, 3], [1, 2], [-1, 2], [3, 0], [2, 1], [2, -1], [-3, 0], [-2, 1], [-2, -1], [0, -3], [1, -2], [-1, -2]];
    const range = (n) => Array.from({ length: n }, (_, i) => i);
    // mdiff(a,b,c,d,e,f,g) из оригинала
    const md = (a, b, c, d, e, f, g) => `(abs(l${g} - l${a}) + abs(l${g} - l${b}) + abs(l${g} - l${c}) + abs(l${g} - l${d}) + 0.5 * (abs(l${g} - l${e}) + abs(l${g} - l${f})))`;
    const softIf = (a, b, c) => `softIf(e${a}, e${b}, e${c}, maxedge)`;
    const W = [ // [индекс веса, аргументы mdiff, какой dW]
      [0, [24, 21, 2, 4, 9, 10, 1], 'y'], [2, [23, 18, 5, 2, 9, 11, 3], 'y'], [5, [4, 20, 15, 7, 10, 12, 6], 'y'], [7, [5, 7, 17, 14, 12, 11, 8], 'y'],
      [8, [2, 24, 23, 22, 1, 3, 9], 'z'], [9, [20, 19, 21, 4, 1, 6, 10], 'z'], [10, [17, 5, 18, 16, 3, 8, 11], 'z'], [11, [13, 15, 7, 14, 6, 8, 12], 'z'],
    ];
    const lines = [];
    lines.push(...range(N).map((i) => `  let v${i} = textureLoad(aeT, clamp(q + vec2i(${OFS[i][0]}, ${OFS[i][1]}), vec2i(0), sz), 0).rg;`));
    lines.push(...range(N).map((i) => `  var l${i} = v${i}.x;\n  let e${i} = v${i}.y;`));
    lines.push(`  let cEdge = e0;`);
    lines.push(`  let maxedge = max(max(max(max(e1, e2), max(e3, e4)), max(max(e5, e6), max(e7, e8))), max(max(max(e9, e10), max(e11, e12)), e0));`);
    lines.push(`  let sbe = ${softIf(2, 9, 22)} * ${softIf(7, 12, 13)} + ${softIf(4, 10, 19)} * ${softIf(5, 11, 16)}
          + ${softIf(1, 24, 21)} * ${softIf(8, 14, 17)} + ${softIf(3, 23, 18)} * ${softIf(6, 20, 15)};`);
    lines.push(`  let cs = mix(vec2f(L_compr_low, D_compr_low), vec2f(L_compr_high, D_compr_high), smoothstep(2.0, 3.1, sbe));`);
    lines.push(`  let c0Y = ctl(c0);`);
    lines.push(`  let W1 = vec3f(0.5, 1.0, 1.41421356237);
  let W2 = vec3f(0.86602540378, 1.0, 0.54772255751);
  let dW = pow(mix(W1, W2, smoothstep(dW_lothr, dW_hithr, cEdge)), vec3f(2.0));`);
    lines.push(`  let mdiffC0 = 0.02 + 3.0 * (abs(l0 - l2) + abs(l0 - l4) + abs(l0 - l5) + abs(l0 - l7) + 0.25 * (abs(l0 - l1) + abs(l0 - l3) + abs(l0 - l6) + abs(l0 - l8)));`);
    for (const [i, args, k] of W) lines.push(`  var w${i} = min(mdiffC0 / max(${md(...args)}, 1e-6), dW.${k});`);
    for (const i of [1, 3, 4, 6]) lines.push(`  let w${i} = dW.x;`);
    lines.push(`  w0 = (max(max((w8 + w9) / 4.0, w0), 0.25) + w0) / 2.0;
  w2 = (max(max((w8 + w10) / 4.0, w2), 0.25) + w2) / 2.0;
  w5 = (max(max((w9 + w11) / 4.0, w5), 0.25) + w5) / 2.0;
  w7 = (max(max((w10 + w11) / 4.0, w7), 0.25) + w7) / 2.0;`);
    for (let i = 0; i < 12; i++) {
      lines.push(`  let t${i} = saturate((e${i + 1} - 0.01) / (lowthr_mxw - 0.01));
  let lt${i} = t${i} * t${i} * (2.97 - 1.98 * t${i}) + 0.01;
  let wl${i} = w${i} * lt${i};`);
    }
    lines.push(`  let negSum = ${range(12).map((i) => `pow(l${i + 1} + 0.06, 2.4) * wl${i}`).join(' + ')};`);
    lines.push(`  let weightsum = ${range(12).map((i) => `wl${i}`).join(' + ')};`);
    lines.push(`  let lowthrsum = (${range(12).map((i) => `lt${i}`).join(' + ')}) / 12.0;`);
    lines.push(`  let negLaplace = pow(abs(negSum / weightsum), 1.0 / 2.4) - 0.06;`);
    lines.push(`  let sharpenVal = curveHeight / (curveHeight * curveslope * pow(abs(cEdge), 3.5) + 0.625);
  var sharpdiff = (c0Y - negLaplace) * (lowthrsum * sharpenVal + 0.01);
  sharpdiff *= 1.0 - 0.6 * skin;`);
    // частичная сортировка (ближайшие минимум и максимум)
    const cmpMinMax = (a, b) => `  { let t = l${a}; l${a} = min(l${a}, l${b}); l${b} = max(t, l${b}); }`;
    for (let i = 0; i < 3; i++) {
      for (let j = i; j < 24 - i; j += 2) lines.push(cmpMinMax(j, j + 1));
      for (let jj = 24 - i; jj > i; jj -= 2) {
        lines.push(cmpMinMax(i, jj));
        lines.push(`  { let t = l${24 - i}; l${24 - i} = max(l${24 - i}, l${jj - 1}); l${jj - 1} = min(t, l${jj - 1}); }`);
      }
    }
    return /* wgsl *∕ `
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var aeT: texture_2d<f32>;
@group(0) @binding(2) var<uniform> p: P;

const L_overshoot = 0.003;
const L_compr_low = 0.167;
const L_compr_high = 0.334;
const D_overshoot = 0.009;
const D_compr_low = 0.25;
const D_compr_high = 0.5;
const scale_lim = 0.1;
const scale_cs = 0.056;
const curveslope = 0.5;
const dW_lothr = 0.3;
const dW_hithr = 0.8;
const lowthr_mxw = 0.1;
const pm_p = 0.7;

fn softIf(a: f32, b: f32, c: f32, maxedge: f32) -> f32 { return saturate((a + b + c + 0.056) / (abs(maxedge) + 0.03) - 0.85); }
fn softLim(v: f32, s: f32) -> f32 {
  let e = exp(2.0 * min(abs(v), s * 24.0) / s);
  return (e - 1.0) / (e + 1.0) * s;
}
fn wpmean(a: f32, b: f32, w: f32) -> f32 { return pow(w * pow(abs(a), pm_p) + abs(1.0 - w) * pow(abs(b), pm_p), 1.0 / pm_p); }
fn ctl(c: vec3f) -> f32 { return sqrt(dot(vec3f(0.2558, 0.6511, 0.0931), clamp(c * abs(c), vec3f(0.0), vec3f(1.0)))); }

@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let m = textureLoad(tex, q, 0);
  if (vin.uv.x < p.split && p.hdr.w < 0.5) { return vec4f(m.rgb, 1.0); }
  let c0 = clamp(m.rgb, vec3f(0.0), vec3f(1.0));
  if (p.sharp <= 0.001) { return vec4f(c0, 1.0); }
  let curveHeight = p.sharp * 2.8;   // ползунок 30% ≈ 0.84 (дефолт оригинала 1.0), 100% ≈ 2.8
  let skin = m.a;
  let sz = vec2i(textureDimensions(aeT)) - vec2i(1);
${lines.join('\n')}

  // Calculate tanh scale factors
  let nmax = (max(l22 + l23 * 2.0, c0Y * 3.0) + l24) / 4.0;
  let nmin = (min(l2 + l1 * 2.0, c0Y * 3.0) + l0) / 4.0;
  let minDist = min(abs(nmax - c0Y), abs(c0Y - nmin));
  var posScale = minDist + min(L_overshoot, 1.0001 - minDist - c0Y);
  var negScale = minDist + min(D_overshoot, 0.0001 + c0Y - minDist);
  posScale = min(posScale, scale_lim * (1.0 - scale_cs) + posScale * scale_cs);
  negScale = min(negScale, scale_lim * (1.0 - scale_cs) + negScale * scale_cs);

  // Soft limited anti-ringing with tanh, wpmean to control compression slope
  sharpdiff = wpmean(max(sharpdiff, 0.0), softLim(max(sharpdiff, 0.0), posScale), cs.x)
            - wpmean(min(sharpdiff, 0.0), softLim(min(sharpdiff, 0.0), negScale), cs.y);

  // Compensate for saturation loss/gain while making pixels brighter/darker
  let sharpdiffLim = saturate(c0Y + sharpdiff) - c0Y;
  let satmul = (c0Y + max(sharpdiffLim * 0.9, sharpdiffLim) * 1.03 + 0.03) / (c0Y + 0.03);
  let res = vec3f(c0Y + (sharpdiffLim * 3.0 + sharpdiff) / 4.0) + (c0 - vec3f(c0Y)) * satmul;
  return vec4f(res, 1.0);
}`;
  })();

  // ======================================================================
  // «Эксперименты» (0.8.4): добавки света поверх HDR-масок. Всё выключено по умолчанию; выключенное не стоит ничего (проходы не строятся, итоговый шейдер прежний).
  // Слой света xC (линейный, кадр 1/4) собирается из: ореола (dual Kawase по маске огня и вспышки), анаморфных полос и послесвечения (маска бликов),
  // грязной линзы (широкий ореол × процедурная текстура), лучей (радиальное размытие от ≤ 4 самых сильных источников). «Жар» ядра пламени считается в итоговом проходе.
  // ======================================================================
  const XU = `struct XU { a: vec4f, b: vec4f, c: vec4f };`;   // a: ореол, полосы, длина полос, послесвечение; b: линза, лучи, длина лучей, сброс; c: затухание, k позиции, k вверх, k вниз

  // источники: (энергия огня и вспышки, энергия бликов, излучатели для лучей: огонь, блики, вспышка и очень яркие крупные зоны (небо, окна)); alpha = сила 0..1
  const FS_XSRC = /* wgsl *∕ `
struct XO { @location(0) f: vec4f, @location(1) s: vec4f, @location(2) e: vec4f };
@group(0) @binding(0) var hE: texture_2d<f32>;
@group(0) @binding(1) var hct: texture_2d<f32>;
@group(0) @binding(2) var h1t: texture_2d<f32>;
@group(0) @binding(3) var h0t: texture_2d<f32>;
@group(0) @binding(4) var hwt: texture_2d<f32>;      // окружение σ ≈ 24 px: (средняя яркость, …)
@fragment fn fs(vin: VO) -> XO {
  let q = vec2i(vin.pos.xy);
  let m = textureLoad(hE, q, 0);                      // (блики, купол, вспышка, огонь)
  let hc = textureLoad(hct, q, 0).rgb;
  let h1 = textureLoad(h1t, q, 0);
  let h0 = textureLoad(h0t, q, 0);
  let mx = max(hc.r, max(hc.g, hc.b));
  let col = toLin(hc / max(mx, 1e-3));                // цвет горячих пикселей блока, нормирован
  let eF = max(m.z, m.w);
  let eS = clamp(m.x * m.y * 1.6, 0.0, 1.0);
  // очень яркая крупная зона заметно ярче окружения (окно в тёмной комнате, просвет неба над горизонтом); белая стена и сплошное небо излучателем не считаются
  let zb = smoothstep(0.78, 0.90, h0.r) * smoothstep(0.88, 0.96, h1.r) * smoothstep(0.15, 0.35, h0.r - textureLoad(hwt, q, 0).r) * 0.45;
  let eE = max(max(eF, eS), zb);
  var o: XO;
  o.f = vec4f(col * eF * 3.0, eF);
  o.s = vec4f(col * eS * 3.0, eS);
  o.e = vec4f(col * eE * 3.0, eE);
  return o;
}`;

  // dual Kawase: вниз (в два раза меньше), 5 выборок
  const FS_XDOWN = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_2d<f32>;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(src));
  let uv = vin.uv;
  let s = textureSampleLevel(src, samp, uv, 0.0) * 4.0
    + textureSampleLevel(src, samp, uv + vec2f(-t.x, -t.y), 0.0) + textureSampleLevel(src, samp, uv + vec2f(t.x, -t.y), 0.0)
    + textureSampleLevel(src, samp, uv + vec2f(-t.x, t.y), 0.0) + textureSampleLevel(src, samp, uv + vec2f(t.x, t.y), 0.0);
  return s * 0.125;
}`;

  // dual Kawase: вверх, 8 выборок грубого уровня + тот же уровень более мелкого
  const FS_XUP = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var coarse: texture_2d<f32>;
@group(0) @binding(2) var fine: texture_2d<f32>;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let t = 1.0 / vec2f(textureDimensions(coarse));
  let uv = vin.uv;
  let ax = textureSampleLevel(coarse, samp, uv + vec2f(2.0 * t.x, 0.0), 0.0) + textureSampleLevel(coarse, samp, uv - vec2f(2.0 * t.x, 0.0), 0.0)
         + textureSampleLevel(coarse, samp, uv + vec2f(0.0, 2.0 * t.y), 0.0) + textureSampleLevel(coarse, samp, uv - vec2f(0.0, 2.0 * t.y), 0.0);
  let dg = textureSampleLevel(coarse, samp, uv + vec2f(t.x, t.y), 0.0) + textureSampleLevel(coarse, samp, uv + vec2f(-t.x, t.y), 0.0)
         + textureSampleLevel(coarse, samp, uv + vec2f(t.x, -t.y), 0.0) + textureSampleLevel(coarse, samp, uv + vec2f(-t.x, -t.y), 0.0);
  return textureSampleLevel(fine, samp, uv, 0.0) * 0.45 + (ax + dg * 2.0) * (1.0 / 12.0) * 1.05;
}`;

  // 0.12.1: анаморфные полосы переписаны (в 0.12.0 источником была вся маска бликов, ядро полосы — финитное à-trous без вертикали: вместо тонкой нити выходил
  // плоский белый прямоугольник высотой с пятно лампы). Остальные эксперименты и ничего-не-включено не менялись (холст при xStreak выкл побитно как 0.12.0).
  // Анаморфные полосы (0.12.1). Настоящая полоса идёт от ПЕРЕСВЕЧЕННОГО ядра источника, тонкая по вертикали и длинная по горизонтали с плавным спадом.
  // 1) FS_XKS: ядро = блоки, где выбиты каналы (доля выбитых пикселей блока h0.g), внутри маски бликов; тусклые источники без выбитых каналов дают только слабый след.
  //    Ореол вокруг лампы, окно и туман ядром не считаются (раньше источником была вся маска бликов, и полоса выходила прямоугольником высотой во всё пятно).
  const FS_XKS = /* wgsl *∕ `
@group(0) @binding(0) var hE: texture_2d<f32>;
@group(0) @binding(1) var hct: texture_2d<f32>;
@group(0) @binding(2) var h1t: texture_2d<f32>;
@group(0) @binding(3) var h0t: texture_2d<f32>;
fn kf(p: vec2i) -> vec4f {
  let sz = vec2i(textureDimensions(hE));
  let q = vec2i(p.x, clamp(p.y, 0, sz.y - 1));
  let m = textureLoad(hE, q, 0);
  let hc = textureLoad(hct, q, 0).rgb;
  let h1 = textureLoad(h1t, q, 0);
  let h0 = textureLoad(h0t, q, 0);
  let mx = max(hc.r, max(hc.g, hc.b));
  let col = toLin(hc / max(mx, 1e-3));
  // маска бликов без «купола» (купол занижает центр ядра и рвёт его пробежку); у лампы в тумане она ≈0,4, у точки с широким ореолом ≈0,09: берём как допуск
  // «это компактный источник» (стена и крупное светлое дают 0), а сила идёт от выбитых каналов
  let eS = smoothstep(0.02, 0.07, m.x) * (0.5 + 0.5 * smoothstep(0.05, 0.35, m.x));
  let k = eS * (0.10 * smoothstep(0.88, 0.98, h1.r) + 0.90 * smoothstep(0.30, 0.85, h0.g));
  return vec4f(col * k, k);
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  // замыкание по вертикали на ±1 блок: тёмная перекладина или рама в ядре не разрывает его на две полосы
  let q = vec2i(vin.pos.xy);
  let a = kf(q);
  let b = kf(q + vec2i(0, 1));
  let c = kf(q - vec2i(0, 1));
  return select(select(a, b, b.a > a.a), c, c.a > max(a.a, b.a));
}`;

  // 2) FS_XKV: «тонкость». Для каждого блока ядра считаем вертикальную пробежку ядра (сколько блоков ядра выше и ниже) и оставляем только узкую полоску около
  //    её середины: толщина ≈ 0,7 + 0,1·высота ядра блоков (около четверти высоты ядра), мягкий гауссов спад. Очень высокие пробежки (большое светлое пятно) гасятся.
  const FS_XKV = /* wgsl *∕ `
@group(0) @binding(0) var src: texture_2d<f32>;
fn ka(x: i32, y: i32, h: i32) -> f32 { return textureLoad(src, vec2i(x, clamp(y, 0, h - 1)), 0).a; }
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let h = i32(textureDimensions(src).y);
  let c = textureLoad(src, q, 0);
  if (c.a < 0.25) { return vec4f(0.0); }
  var up = 0; var dn = 0; var go = true;
  for (var j = 1; j <= 14; j++) { if (go && ka(q.x, q.y - j, h) > 0.25) { up++; } else { go = false; } }
  go = true;
  for (var j = 1; j <= 14; j++) { if (go && ka(q.x, q.y + j, h) > 0.25) { dn++; } else { go = false; } }
  let run = f32(up + dn + 1);
  let off = f32(up - dn) * 0.5;
  let sg = 0.55 + 0.06 * run;
  let w = exp(-0.5 * off * off / (sg * sg)) * (1.0 - smoothstep(17.0, 27.0, run));
  return c * w;
}`;

  // 3) CS_XSK: горизонтальная пирамида одним проходом, группа на строку кадра 1/4 (строки без ядра выходят сразу). Вниз в два раза с мягким фильтром (D_1..D_6) в общей памяти,
  //    вверх суммой R_k = f_k·D_k + тент(R_{k+1}) (билинейно + тент 0,25/0,5/0,25). Вклад уровня k — гладкое ядро σ ≈ 2^k блоков; с весами f_k = 2^(k(1−q)) получается
  //    степенной хвост ~1/d^q без обрыва: полоса плавно гаснет, конец не режется. «Длина» двигает мягкий срез по уровням. Один проход вместо 12 (на Apple GPU каждый
  //    проход стоит ≈40 мкс сам по себе). Ширина кадра 1/4 не больше 1024 (видео ≤ 4096 px), иначе полосы не строятся.
  const CS_XSK = (() => {
    const dn = [], up = [];
    dn.push(`    let w1 = (w0 + 1u) / 2u; let o1 = 0u;
    for (var i = lid; i < w1; i += 256u) {
      let m = i32(w0) - 1; let b = i32(2u * i);
      let t = ld(b - 1, row, m) * 0.125 + ld(b, row, m) * 0.375 + ld(b + 1, row, m) * 0.375 + ld(b + 2, row, m) * 0.125;
      sR[i] = t.x; sG[i] = t.y; sB[i] = t.z;
    }
    workgroupBarrier();`);
    for (let k = 2; k <= 6; k++) {
      const c = (v) => `${v}[o${k} + i] = ${v}[a0] * 0.125 + ${v}[a1] * 0.375 + ${v}[a2] * 0.375 + ${v}[a3] * 0.125;`;
      dn.push(`    let w${k} = (w${k - 1} + 1u) / 2u; let o${k} = o${k - 1} + w${k - 1};
    for (var i = lid; i < w${k}; i += 256u) {
      let m = i32(w${k - 1}) - 1; let b = i32(2u * i);
      let a0 = o${k - 1} + u32(clamp(b - 1, 0, m)); let a1 = o${k - 1} + u32(clamp(b, 0, m)); let a2 = o${k - 1} + u32(clamp(b + 1, 0, m)); let a3 = o${k - 1} + u32(clamp(b + 2, 0, m));
      ${c('sR')} ${c('sG')} ${c('sB')}
    }
    workgroupBarrier();`);
    }
    const fk = ['u.a.x', 'u.a.y', 'u.a.z', 'u.a.w', 'u.b.x', 'u.b.y', 'u.b.z'];
    up.push(`    for (var i = lid; i < w6; i += 256u) { sR[o6 + i] *= ${fk[6]}; sG[o6 + i] *= ${fk[6]}; sB[o6 + i] *= ${fk[6]}; }
    workgroupBarrier();`);
    for (let k = 5; k >= 0; k--) {
      const body = k === 0
        ? `textureStore(dst, vec2i(i32(i), row), vec4f(t, 1.0));`
        : `sR[o${k} + i] = sR[o${k} + i] * ${fk[k]} + t.x; sG[o${k} + i] = sG[o${k} + i] * ${fk[k]} + t.y; sB[o${k} + i] = sB[o${k} + i] * ${fk[k]} + t.z;`;
      up.push(`    for (var i = lid; i < w${k}; i += 256u) {
      let cx = (f32(i) + 0.5) * f32(w${k + 1}) / f32(w${k}) - 0.5;
      let t = (bl(o${k + 1}, w${k + 1}, cx - 0.75) + 2.0 * bl(o${k + 1}, w${k + 1}, cx) + bl(o${k + 1}, w${k + 1}, cx + 0.75)) * 0.25;
      ${body}
    }
    workgroupBarrier();`);
    }
    return /* wgsl *∕ `
struct KU { a: vec4f, b: vec4f };
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<rgba16float, write>;
@group(0) @binding(2) var<uniform> u: KU;
var<workgroup> sR: array<f32, 1056>;
var<workgroup> sG: array<f32, 1056>;
var<workgroup> sB: array<f32, 1056>;
var<workgroup> tm: array<f32, 256>;
var<workgroup> rm: f32;
fn ld(x: i32, row: i32, m: i32) -> vec3f { return textureLoad(src, vec2i(clamp(x, 0, m), row), 0).rgb; }
fn bl(off: u32, wc: u32, x: f32) -> vec3f {
  let xc = clamp(x, 0.0, f32(wc) - 1.0);
  let i0 = u32(floor(xc));
  let i1 = min(i0 + 1u, wc - 1u);
  let t = xc - f32(i0);
  return mix(vec3f(sR[off + i0], sG[off + i0], sB[off + i0]), vec3f(sR[off + i1], sG[off + i1], sB[off + i1]), t);
}
@compute @workgroup_size(256)
fn cs(@builtin(workgroup_id) wid: vec3u, @builtin(local_invocation_index) lid: u32) {
  let row = i32(wid.y);
  let w0 = textureDimensions(src).x;
  var lm = 0.0;
  for (var i = lid; i < w0; i += 256u) {
    let v = textureLoad(src, vec2i(i32(i), row), 0).rgb;
    lm = max(lm, max(v.r, max(v.g, v.b)));
  }
  tm[lid] = lm;
  workgroupBarrier();
  if (lid == 0u) { var m = 0.0; for (var j = 0u; j < 256u; j++) { m = max(m, tm[j]); } rm = m; }
  let any = workgroupUniformLoad(&rm) > 1e-4;
  if (any) {
${dn.join('\n')}
${up.join('\n')}
  } else {
    for (var i = lid; i < w0; i += 256u) { textureStore(dst, vec2i(i32(i), row), vec4f(0.0, 0.0, 0.0, 1.0)); }
  }
}`;
  })();

  // послесвечение: максимум из текущей карты бликов и затухающего прошлого; на склейке и перемотке начинается заново
  const FS_XAG = /* wgsl *∕ `
${XU}
@group(0) @binding(0) var cur: texture_2d<f32>;
@group(0) @binding(1) var prv: texture_2d<f32>;
@group(0) @binding(2) var<uniform> u: XU;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let k = select(u.c.x, 0.0, u.b.w > 0.5);
  return vec4f(max(textureLoad(cur, q, 0).rgb, textureLoad(prv, q, 0).rgb * k), 1.0);
}`;

  // положения источников для лучей: ячейки 6×3, в каждой сумма w = e² и центр масс (взвешенный по e²)
  const CS_XPT = /* wgsl *∕ `
@group(0) @binding(0) var xe: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> cells: array<atomic<u32>, 54>;
var<workgroup> wc: array<atomic<u32>, 54>;
@compute @workgroup_size(16, 16)
fn cs(@builtin(global_invocation_id) gid: vec3u, @builtin(local_invocation_index) li: u32) {
  if (li < 54u) { atomicStore(&wc[li], 0u); }
  workgroupBarrier();
  let sz = textureDimensions(xe);
  if (gid.x < sz.x && gid.y < sz.y) {
    let e = clamp(textureLoad(xe, vec2i(gid.xy), 0).a, 0.0, 1.0);
    if (e > 0.05) {
      let uvp = (vec2f(gid.xy) + 0.5) / vec2f(sz);
      let ci = min(u32(uvp.y * 3.0), 2u) * 6u + min(u32(uvp.x * 6.0), 5u);
      let ew = u32(e * e * 255.0 + 0.5);
      atomicAdd(&wc[ci * 3u], ew);
      atomicAdd(&wc[ci * 3u + 1u], ew * u32(uvp.x * 255.0));
      atomicAdd(&wc[ci * 3u + 2u], ew * u32(uvp.y * 255.0));
    }
  }
  workgroupBarrier();
  if (li < 54u) {
    let n = atomicLoad(&wc[li]);
    if (n > 0u) { atomicAdd(&cells[li], n); }
  }
}`;

  // сглаживание положений и силы по времени (позиция не дёргается; сила вверх быстро, вниз медленно); берутся 4 самых сильных ячейки
  const FS_XSM = /* wgsl *∕ `
${XU}
@group(0) @binding(0) var<storage, read> cells: array<u32, 54>;
@group(0) @binding(1) var prv: texture_2d<f32>;
@group(0) @binding(2) var<uniform> u: XU;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let i = i32(vin.pos.x);
  let ew = f32(cells[i * 3]) / 255.0;
  var rank = 0;
  for (var j = 0; j < 18; j++) {
    let ej = f32(cells[j * 3]) / 255.0;
    if (ej > ew || (ej == ew && j < i)) { rank++; }
  }
  let wRaw = select(0.0, smoothstep(0.5, 6.0, ew), rank < 4);
  let reset = u.b.w > 0.5;
  let pv = select(textureLoad(prv, vec2i(i, 0), 0), vec4f(0.0), reset);
  var pos = pv.xy;
  if (wRaw > 0.0) {
    let np = vec2f(f32(cells[i * 3 + 1]), f32(cells[i * 3 + 2])) / max(f32(cells[i * 3]), 1.0) / 255.0;
    pos = mix(pv.xy, np, select(u.c.y, 1.0, pv.z < 0.05));
  }
  let w = pv.z + (wRaw - pv.z) * select(u.c.w, u.c.z, wRaw > pv.z);
  return vec4f(pos, w, 0.0);
}`;

  // лучи: для каждого из источников радиальное накопление излучателей от пикселя в сторону источника (Mitchell, GPU Gems 3), тёмные блоки гасят луч
  const FS_XRAY = /* wgsl *∕ `
${XU}
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var em: texture_2d<f32>;      // размытые излучатели
@group(0) @binding(2) var h0t: texture_2d<f32>;     // блок: средняя яркость (тёмное перекрывает)
@group(0) @binding(3) var srcs: texture_2d<f32>;
@group(0) @binding(4) var<uniform> u: XU;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  var acc = vec3f(0.0);
  for (var s = 0; s < 18; s++) {
    let sp = textureLoad(srcs, vec2i(s, 0), 0);
    if (sp.z < 0.02) { continue; }
    let d = (sp.xy - vin.uv) * (u.b.z / 24.0);
    var T = 1.0;
    var f = 1.0;
    var a = vec3f(0.0);
    for (var j = 0; j < 24; j++) {
      let p = vin.uv + d * f32(j);
      a += textureSampleLevel(em, samp, p, 0.0).rgb * T * f;
      let dark = 1.0 - smoothstep(0.08, 0.40, textureSampleLevel(h0t, samp, p, 0.0).r);
      T *= 1.0 - 0.14 * dark;
      f *= 0.94;
    }
    acc += a * (sp.z / 80.0);
  }
  return vec4f(acc, 1.0);
}`;

  // сборка слоя света (линейный, кадр 1/4)
  const FS_XCOMP = /* wgsl *∕ `
${XU}
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var u1t: texture_2d<f32>;
@group(0) @binding(2) var u2t: texture_2d<f32>;
@group(0) @binding(3) var dirt: texture_2d<f32>;
@group(0) @binding(4) var skt: texture_2d<f32>;    // полосы (линейный свет, вес по ядру)
@group(0) @binding(5) var agt: texture_2d<f32>;
@group(0) @binding(6) var xst: texture_2d<f32>;
@group(0) @binding(7) var xrt: texture_2d<f32>;
@group(0) @binding(8) var<uniform> u: XU;
@group(0) @binding(9) var hwt: texture_2d<f32>;   // окружение блоков: в альфе плотность тонких перепадов (текст, субтитры)
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let uv = vin.uv;
  var o = vec3f(0.0);
  if (u.a.x > 0.0) { o += textureSampleLevel(u1t, samp, uv, 0.0).rgb * u.a.x; }
  if (u.a.y > 0.0) {
    // яркость ∝ энергии ядра (площадь пересвета), мягкий потолок: ниже ~0,5 почти линейно, выше плавно к 1,4 (вместо прежнего ×70 до плато)
    let s = textureSampleLevel(skt, samp, uv, 0.0).rgb * (u.a.y * 18.0);
    let m = max(s.r, max(s.g, s.b));
    let kn = 1.4 * (1.0 - exp(-m / 1.4)) / max(m, 1e-4);
    let sk = s * kn;
    o += mix(sk, vec3f(0.55, 0.75, 1.0) * (m * kn), 0.3);
  }
  if (u.a.w > 0.0) { o += max(textureSampleLevel(agt, samp, uv, 0.0).rgb - textureSampleLevel(xst, samp, uv, 0.0).rgb, vec3f(0.0)) * u.a.w; }
  if (u.b.x > 0.0) {
    let w = textureSampleLevel(u2t, samp, uv, 0.0).rgb;
    let wl = max(w.r, max(w.g, w.b));
    o += w * textureSampleLevel(dirt, samp, uv, 0.0).r * smoothstep(0.30, 1.10, wl) * u.b.x;
  }
  if (u.b.y > 0.0) { o += textureSampleLevel(xrt, samp, uv, 0.0).rgb * u.b.y; }
  // текст и субтитры не трогаем: поверх них свет не добавляется
  o *= 1.0 - smoothstep(0.004, 0.02, textureSampleLevel(hwt, samp, uv, 0.0).a);
  return vec4f(o, 1.0);
}`;

  /*
   * RAVU-Lite r2 (Rapid and Accurate Video Upscaling), bjin/mpv-prescalers, GNU LGPL v3 или новее.
   * Анализ градиента и таблица весов (официальные веса ravu-lite-r2, сжаты до f16) перенесены с GLSL на WGSL без изменения алгоритма.
   * Исходник и текст лицензии: https://github.com/bjin/mpv-prescalers . Copyright (C) bjin и участники проекта.
   * Эта часть распространяется на условиях LGPL-3.0-or-later: https://www.gnu.org/licenses/lgpl-3.0.html
   *∕
  // шаг 2 (выбор из сетки 2x) в итоговом проходе, вместо scaled(); сетка лежит в binding 10
  const SC_RAVU = /* wgsl *∕ `
@group(0) @binding(10) var rv: texture_2d<f32>;
fn vg(ix: i32, iy: i32) -> f32 {
  let sz = vec2i(textureDimensions(tex));
  let cx = clamp(ix, 0, 2 * sz.x - 1);
  let cy = clamp(iy, 0, 2 * sz.y - 1);
  let v = textureLoad(rv, vec2i(cx >> 1, cy >> 1), 0);
  let k = (cx & 1) * 2 + (cy & 1);
  return select(select(select(v.x, v.y, k == 1), v.z, k == 2), v.w, k == 3);
}
fn scaled(uv: vec2f) -> vec3f {
  let ws = vec2f(textureDimensions(tex));
  let cb = tx(uv);
  let v = uv * ws * 2.0 - vec2f(0.5);
  let fl = floor(v);
  let f = v - fl;
  let ix = i32(fl.x);
  let iy = i32(fl.y);
  var yr = 0.0;
  if (max(f.x, f.y) < 0.002) {
    yr = vg(ix, iy);
  } else {
    let wx = wts(f.x, 1.0);
    let wy = wts(f.y, 1.0);
    for (var j = 0; j < 4; j++) {
      var row = 0.0;
      for (var i = 0; i < 4; i++) { row += vg(ix - 1 + i, iy - 1 + j) * wx[i]; }
      yr += row * wy[j];
    }
  }
  yr = clamp(yr, 0.0, 1.0);
  return mix(cb, cb + vec3f(yr - luma(cb)), p.scl.y);
}`;

  const RAVU_ROWS = 288;
  const RAVU = { cols: 5, lut: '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' };
  // шаг 1: четыре подпикселя 2x на каждый пиксель кадра
  const RAVU_WGSL = /* wgsl *∕ `
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var lut: texture_2d<f32>;
fn ld(q: vec2i, o: vec2i) -> f32 {
  let sz = vec2i(textureDimensions(tex));
  return luma(clamp(textureLoad(tex, clamp(q + o, vec2i(0), sz - vec2i(1)), 0).rgb, vec3f(0.0), vec3f(1.0)));
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let luma0 = ld(q, vec2i(-1, -1));
  let luma1 = ld(q, vec2i(-1, 0));
  let luma2 = ld(q, vec2i(-1, 1));
  let luma3 = ld(q, vec2i(0, -1));
  let luma4 = ld(q, vec2i(0, 0));
  let luma5 = ld(q, vec2i(0, 1));
  let luma6 = ld(q, vec2i(1, -1));
  let luma7 = ld(q, vec2i(1, 0));
  let luma8 = ld(q, vec2i(1, 1));
  var abd = vec3f(0.0);
  var gx = 0.0;
  var gy = 0.0;
  gx = (luma3-luma0);
  gy = (luma1-luma0);
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.1018680644198163;
  gx = (luma4-luma1);
  gy = (luma2-luma0)/2.0;
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.11543163961422666;
  gx = (luma5-luma2);
  gy = (luma2-luma1);
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.1018680644198163;
  gx = (luma6-luma0)/2.0;
  gy = (luma4-luma3);
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.11543163961422666;
  gx = (luma7-luma1)/2.0;
  gy = (luma5-luma3)/2.0;
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.13080118386382833;
  gx = (luma8-luma2)/2.0;
  gy = (luma5-luma4);
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.11543163961422666;
  gx = (luma6-luma3);
  gy = (luma7-luma6);
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.1018680644198163;
  gx = (luma7-luma4);
  gy = (luma8-luma6)/2.0;
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.11543163961422666;
  gx = (luma8-luma5);
  gy = (luma8-luma7);
  abd += vec3f(gx * gx, gx * gy, gy * gy) * 0.1018680644198163;
  let a = abd.x;
  let b = abd.y;
  let d = abd.z;
  let T = a + d;
  let D = a * d - b * b;
  let delta = sqrt(max(T * T / 4.0 - D, 0.0));
  let L1 = T / 2.0 + delta;
  let L2 = max(T / 2.0 - delta, 0.0);
  let sqrtL1 = sqrt(L1);
  let sqrtL2 = sqrt(L2);
  let th = atan2(L1 - a, b) + 3.141592653589793;
  let theta = select(th - 3.141592653589793 * floor(th / 3.141592653589793), 0.0, abs(b) < 1.192092896e-7);
  let lambda = sqrtL1;
  let mu = select((sqrtL1 - sqrtL2) / (sqrtL1 + sqrtL2), 0.0, sqrtL1 + sqrtL2 < 1.192092896e-7);
  let angle = min(floor(theta * 24.0 / 3.141592653589793), 23.0);
  let strength = select(select(0.0, 1.0, lambda >= 0.004), select(2.0, 3.0, lambda >= 0.05), lambda >= 0.016);
  let coherence = select(select(0.0, 1.0, mu >= 0.25), 2.0, mu >= 0.5);
  let row = i32((angle * 4.0 + strength) * 3.0 + coherence);
  var res = vec4f(0.0);
  var w = vec4f(0.0);
  w = textureLoad(lut, vec2i(0, row), 0);
  res += luma0 * w + luma8 * w.wzyx;
  w = textureLoad(lut, vec2i(1, row), 0);
  res += luma1 * w + luma7 * w.wzyx;
  w = textureLoad(lut, vec2i(2, row), 0);
  res += luma2 * w + luma6 * w.wzyx;
  w = textureLoad(lut, vec2i(3, row), 0);
  res += luma3 * w + luma5 * w.wzyx;
  w = textureLoad(lut, vec2i(4, row), 0);
  res += luma4 * w;
  res = clamp(res, vec4f(0.0), vec4f(1.0));
  return res;
}`;
  const b64 = (s) => Uint8Array.from(atob(s), (ch) => ch.charCodeAt(0));
  function ravuTable(device) {
    const t = device.createTexture({ size: [RAVU.cols, RAVU_ROWS], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    device.queue.writeTexture({ texture: t }, b64(RAVU.lut), { bytesPerRow: RAVU.cols * 8 }, [RAVU.cols, RAVU_ROWS]);
    return t;
  }

  // ======================================================================
  // Плавность (интерполяция кадров), 0.10.0: шейдеры
  // Цепочка vx считается на кадр видео, как раньше. Поток движения (DIS-подобный: патчи 8×8, пирамида 1/4 → 1/8 → 1/16, вперёд и назад)
  // считается на кадр видео, а «варп» (кадр между двумя соседними) на кадр экрана и отдаёт картинку итоговому проходу vx.
  // Все циклы с константными границами, массивов с индексом-переменной нет (медленно на Apple GPU).
  // ======================================================================
  // уровень 0 пирамиды: (I, Ix, Iy) из кадра 1/4 (Y в красном канале)
  const FS_FP0 = /* wgsl *∕ `
@group(0) @binding(0) var src: texture_2d<f32>;
fn Y0(c: vec2i) -> f32 { let d = vec2i(textureDimensions(src)); return textureLoad(src, clamp(c, vec2i(0), d - vec2i(1)), 0).r; }
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let c = vec2i(vin.pos.xy);
  return vec4f(Y0(c), (Y0(c + vec2i(1, 0)) - Y0(c - vec2i(1, 0))) * 0.5, (Y0(c + vec2i(0, 1)) - Y0(c - vec2i(0, 1))) * 0.5, 0.0);
}`;

  // следующий уровень пирамиды: среднее 2×2 родителя + градиент
  const FS_FPN = /* wgsl *∕ `
@group(0) @binding(0) var src: texture_2d<f32>;
fn Yb(c0: vec2i) -> f32 {
  let d = vec2i(textureDimensions(src));
  let dl = (d + vec2i(1)) / 2;
  let c = clamp(c0, vec2i(0), dl - vec2i(1)) * 2;
  let m = d - vec2i(1);
  return (textureLoad(src, clamp(c, vec2i(0), m), 0).r + textureLoad(src, clamp(c + vec2i(1, 0), vec2i(0), m), 0).r
        + textureLoad(src, clamp(c + vec2i(0, 1), vec2i(0), m), 0).r + textureLoad(src, clamp(c + vec2i(1, 1), vec2i(0), m), 0).r) * 0.25;
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let c = vec2i(vin.pos.xy);
  return vec4f(Yb(c), (Yb(c + vec2i(1, 0)) - Yb(c - vec2i(1, 0))) * 0.5, (Yb(c + vec2i(0, 1)) - Yb(c - vec2i(0, 1))) * 0.5, 0.0);
}`;

  // уровень 1/2 кадра («Классика+»): (I, Ix, Iy) прямо из видео
  const FS_FPH = /* wgsl *∕ `
struct HU { texel: vec2f, pad: vec2f };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var<uniform> hu: HU;
fn yy(uv: vec2f) -> f32 { return luma(textureSampleBaseClampToEdge(src, samp, uv).rgb); }
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let t = hu.texel;
  return vec4f(yy(vin.uv), (yy(vin.uv + vec2f(t.x, 0.0)) - yy(vin.uv - vec2f(t.x, 0.0))) * 0.5, (yy(vin.uv + vec2f(0.0, t.y)) - yy(vin.uv - vec2f(0.0, t.y))) * 0.5, 0.0);
}`;

  // поток: один рабочий блок (8×8 потоков) = одна ячейка потока, поток = пиксель патча 8×8 вокруг центра ячейки; суммы по патчу идут через общую память.
  // Выход: (u, v в пикселях уровня, остаток, сумма |∇|² патча). Грубейший уровень: перебор ±R целых; остальные: старт с потока грубого уровня ×2
  // (или нуля, если ноль точнее), затем обратный Лукас-Канаде. Последовательный код на ячейку (по одному потоку) упирался в задержку, поэтому патч параллельный.
  const CS_FLOW = /* wgsl *∕ `
struct FP { lv: vec4f, a: vec4f, b: vec4f, c: vec4f };   // c.x = 1: у грубейшего уровня есть поток прошлой пары (cf)
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tm: texture_2d<f32>;
@group(0) @binding(2) var tg: texture_2d<f32>;
@group(0) @binding(3) var cf: texture_2d<f32>;
@group(0) @binding(4) var<uniform> fp: FP;
@group(0) @binding(5) var outT: texture_storage_2d<rgba16float, write>;
var<workgroup> sh: array<vec4f, 64>;
var<workgroup> wgC: vec4f;
fn T(p: vec2i) -> vec4f {
  let d = vec2i(textureDimensions(tm));
  return textureLoad(tm, clamp(p, vec2i(0), d - vec2i(1)), 0);
}
fn G(p: vec2f) -> f32 { return textureSampleLevel(tg, samp, p / fp.lv.xy, 0.0).r; }
fn red(tid: u32, v: vec4f) -> vec4f {
  sh[tid] = v;
  for (var s = 32u; s > 0u; s = s >> 1u) {
    workgroupBarrier();
    if (tid < s) { sh[tid] += sh[tid + s]; }
  }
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
  // «Классика+»: тонкий уровень считаем только там, где остаток грубого потока выше порога; в остальных ячейках берём грубый поток
  if (fp.a.w > 0.5 && fp.b.w > 0.0 && cs0.z < fp.b.w) {
    if (tid == 0u) { textureStore(outT, cell, vec4f(cs0.xy * 2.0, cs0.z, cs0.w)); }
    return;
  }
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
      if (c < W * W + select(0, 1, fp.c.x > 0.5)) {
        var uu = vec2f(f32(c % W - R), f32(c / W - R));
        // предсказатель: поток этой ячейки в прошлой паре (постоянное движение): лишний кандидат без штрафа за длину, дальше радиуса перебора
        if (c == W * W) { uu = clamp(textureLoad(cf, cell, 0).xy, vec2f(-40.0), vec2f(40.0)); }
        var s = 0.0;
        for (var j = 0; j < 8; j++) {
          for (var i = 0; i < 8; i++) {
            let q = ac + vec2i(i - 4, j - 4);
            s += abs(G(vec2f(q) + vec2f(0.5) + uu) - T(q).r);
          }
        }
        s = s * (1.0 / 64.0) + 0.003 * length(uu);
        if (s < best.x) { best = vec4f(s, uu, 0.0); }
      }
    }
    sh[tid] = best;
    for (var s = 32u; s > 0u; s = s >> 1u) {
      workgroupBarrier();
      if (tid < s && sh[tid + s].x < sh[tid].x) { sh[tid] = sh[tid + s]; }
    }
    workgroupBarrier();
    let bb = sh[0];
    workgroupBarrier();
    u = bb.yz;
  }
  let hh = red(tid, vec4f(t.g * t.g, t.g * t.b, t.b * t.b, 0.0));
  let hxx = hh.x + 0.004;
  let hyy = hh.z + 0.004;
  let hxy = hh.y;
  let det = hxx * hyy - hxy * hxy;
  let iters = i32(fp.a.y);
  for (var it = 0; it < 8; it++) {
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

  // статистика пары (один рабочий блок): средний поток, разброс, остаток с потоком и без, доля слабых ячеек → ворота (fst[1] = «Классика», fst[2] = «Проезды», fst[0] = склейка).
  // 0.11.2: ещё доля ячеек с несогласием потока вперёд/назад («замаскировано»), «хаос» сцены (EMA с разными скоростями: вверх быстро, вниз медленно = гистерезис) и его ворота
  // fst[10] = состояние хаоса, fst[11] = доля ухода в повтор 0..1, fst[12] = доля замаскированных ячеек, fst[13] = доля несогласных ячеек
  const CS_FSTAT = /* wgsl *∕ `
@group(0) @binding(0) var fab: texture_2d<f32>;
@group(0) @binding(1) var ya: texture_2d<f32>;
@group(0) @binding(2) var yb: texture_2d<f32>;
@group(0) @binding(3) var<storage, read_write> fst: array<f32, 16>;
struct SU { a: vec4f, d: vec4f, e: vec4f };   // a: шаг ячеек, чистота, хаос вкл; d: веса признаков доверия; e: их пороги (как в варпе)
@group(0) @binding(4) var<uniform> su: SU;
@group(0) @binding(5) var fbaT: texture_2d<f32>;
var<workgroup> smA: array<vec4f, 256>;
var<workgroup> smB: array<vec4f, 256>;
fn red(tid: u32) {
  for (var s = 128u; s > 0u; s = s >> 1u) {
    workgroupBarrier();
    if (tid < s) { smA[tid] += smA[tid + s]; smB[tid] += smB[tid + s]; }
  }
  workgroupBarrier();
}
@compute @workgroup_size(256) fn cs(@builtin(local_invocation_index) tid: u32) {
  let cd = vec2i(textureDimensions(fab));
  let n = cd.x * cd.y;
  var acc = vec4f(0.0);
  for (var k = i32(tid); k < n; k += 256) {
    let f = textureLoad(fab, vec2i(k % cd.x, k / cd.x), 0);
    acc += vec4f(f.x, f.y, 0.0, 1.0);
  }
  smA[tid] = acc;
  smB[tid] = vec4f(0.0);
  red(tid);
  let mean = smA[0].xy / max(smA[0].w, 1.0);
  workgroupBarrier();
  var a2 = vec4f(0.0);
  var b2 = vec4f(0.0);
  let d1 = vec2i(textureDimensions(ya));
  let stride = i32(su.a.x);
  for (var k = i32(tid); k < n; k += 256) {
    let cell = vec2i(k % cd.x, k / cd.x);
    let f = textureLoad(fab, cell, 0);
    let dv = length(f.xy - mean);
    let an = clamp((cell * stride + vec2i(stride / 2)) / 2, vec2i(0), d1 - vec2i(1));
    let za = abs(textureLoad(ya, an, 0).r - textureLoad(yb, an, 0).r);
    // «шероховатость»: соседние ячейки двигаются по-разному (край движущегося предмета); у проезда камеры поле гладкое
    let fr = textureLoad(fab, min(cell + vec2i(1, 0), cd - vec2i(1)), 0).xy;
    let fd = textureLoad(fab, min(cell + vec2i(0, 1), cd - vec2i(1)), 0).xy;
    let rough = max(length(f.xy - fr), length(f.xy - fd)) > 1.0 + 0.1 * length(f.xy);
    // несогласие потока вперёд и назад: по вектору пришли в ячейку, обратный поток там должен вернуть назад
    let dc = clamp(vec2i(floor((vec2f(cell * stride + vec2i(stride / 2)) + f.xy) / f32(stride))), vec2i(0), cd - vec2i(1));
    let bk = textureLoad(fbaT, dc, 0).xy;
    let incons = length(f.xy + bk) > 1.7 + 0.1 * length(f.xy);
    // оценка доли замаскированного по потоку: те же признаки и веса, что в варпе (без разницы цвета: она считается по пикселям)
    let vm = length(f.xy);
    let rg4 = max(max(length(textureLoad(fab, min(cell + vec2i(1, 0), cd - vec2i(1)), 0).xy - f.xy), length(textureLoad(fab, max(cell - vec2i(1, 0), vec2i(0)), 0).xy - f.xy)),
                  max(length(textureLoad(fab, min(cell + vec2i(0, 1), cd - vec2i(1)), 0).xy - f.xy), length(textureLoad(fab, max(cell - vec2i(0, 1), vec2i(0)), 0).xy - f.xy)));
    let cq = mix(1.0, 1.0 - smoothstep(su.e.x + 0.1 * vm, su.e.y + 0.1 * vm, length(f.xy + bk)), su.d.x) * mix(1.0, 1.0 - smoothstep(su.e.z + 0.1 * vm, su.e.w + 0.1 * vm, rg4), su.d.y);
    a2 += vec4f(dv, select(0.0, 1.0, rough), f.z, za);
    b2 += vec4f(select(0.0, 1.0, f.z > 0.06), 1.0 - cq, select(0.0, 1.0, incons), 0.0);
  }
  smA[tid] = a2;
  smB[tid] = b2;
  red(tid);
  if (tid == 0u) {
    let inv = 1.0 / f32(max(n, 1));
    let dev = smA[0].x * inv;
    let outl = smA[0].y * inv;
    let res = smA[0].z * inv;
    let zres = smA[0].w * inv;
    let low = smB[0].x * inv;
    let cut = (zres > 0.07 && res > 0.6 * zres) || res > 0.14;
    let g2 = select(1.0, 0.0, cut);
    let ratio = select(0.0, res / (zres + 0.001), zres > 0.01);
    let g1 = g2 * (1.0 - smoothstep(0.015, 0.05, outl)) * (1.0 - smoothstep(0.5, 0.8, ratio)) * (1.0 - smoothstep(0.05, 0.12, low));
    fst[0] = select(0.0, 1.0, cut);
    fst[1] = g2;
    fst[2] = g1;
    fst[3] = res;
    fst[4] = zres;
    fst[5] = outl;
    fst[6] = low;
    fst[7] = mean.x;
    fst[8] = mean.y;
    fst[9] = dev;
    // хаос: много «шероховатых» и слабых ячеек. Вверх быстро (0,55 за пару), вниз медленно (0,12): плавный уход в повтор и возврат с гистерезисом
    let raw = clamp(smoothstep(0.20, 0.55, low), 0.0, 1.0);
    var cst = fst[10];
    if (!cut) { cst = cst + select(0.12, 0.55, raw > cst) * (raw - cst); }
    fst[10] = cst;
    let c0 = mix(0.80, 0.30, su.a.y);
    fst[11] = select(0.0, smoothstep(c0, c0 + 0.30, cst), su.a.z > 0.5 && su.a.y > 0.01);
    fst[12] = smB[0].y * inv;
    fst[13] = smB[0].z * inv;
  }
}`;

  // 0.11.2: медиана потока 3×3 только по выбросам: если ячейка согласна меньше чем с тремя из восьми соседей (в пределах 1 px + 15% длины), берётся покомпонентная медиана,
  // иначе вектор остаётся как есть (края и тонкие предметы не размываются там, где поле гладкое)
  const CS_FMED = /* wgsl *∕ `
@group(0) @binding(0) var src: texture_2d<f32>;
@group(0) @binding(1) var dst: texture_storage_2d<rgba16float, write>;
fn L(p: vec2i, d: vec2i) -> vec4f { return textureLoad(src, clamp(p, vec2i(0), d - vec2i(1)), 0); }
fn med9(a0: f32, a1: f32, a2: f32, a3: f32, a4: f32, a5: f32, a6: f32, a7: f32, a8: f32) -> f32 {
  var p0 = a0; var p1 = a1; var p2 = a2; var p3 = a3; var p4 = a4; var p5 = a5; var p6 = a6; var p7 = a7; var p8 = a8;
  var t = 0.0;
  t = min(p1, p2); p2 = max(p1, p2); p1 = t;
  t = min(p4, p5); p5 = max(p4, p5); p4 = t;
  t = min(p7, p8); p8 = max(p7, p8); p7 = t;
  t = min(p0, p1); p1 = max(p0, p1); p0 = t;
  t = min(p3, p4); p4 = max(p3, p4); p3 = t;
  t = min(p6, p7); p7 = max(p6, p7); p6 = t;
  t = min(p1, p2); p2 = max(p1, p2); p1 = t;
  t = min(p4, p5); p5 = max(p4, p5); p4 = t;
  t = min(p7, p8); p8 = max(p7, p8); p7 = t;
  t = min(p0, p3); p3 = max(p0, p3); p0 = t;
  t = min(p5, p8); p8 = max(p5, p8); p5 = t;
  t = min(p4, p7); p7 = max(p4, p7); p4 = t;
  t = min(p3, p6); p6 = max(p3, p6); p3 = t;
  t = min(p1, p4); p4 = max(p1, p4); p1 = t;
  t = min(p2, p5); p5 = max(p2, p5); p2 = t;
  t = min(p4, p7); p7 = max(p4, p7); p4 = t;
  t = min(p4, p2); p2 = max(p4, p2); p4 = t;
  t = min(p6, p4); p4 = max(p6, p4); p6 = t;
  t = min(p4, p2); p2 = max(p4, p2); p4 = t;
  return p4;
}
@compute @workgroup_size(8, 8) fn cs(@builtin(global_invocation_id) g: vec3u) {
  let d = vec2i(textureDimensions(src));
  if (i32(g.x) >= d.x || i32(g.y) >= d.y) { return; }
  let p = vec2i(g.xy);
  let c = L(p, d);
  let n0 = L(p + vec2i(-1, -1), d); let n1 = L(p + vec2i(0, -1), d); let n2 = L(p + vec2i(1, -1), d);
  let n3 = L(p + vec2i(-1, 0), d);                                    let n5 = L(p + vec2i(1, 0), d);
  let n6 = L(p + vec2i(-1, 1), d); let n7 = L(p + vec2i(0, 1), d); let n8 = L(p + vec2i(1, 1), d);
  let tol = 1.0 + 0.15 * length(c.xy);
  let agree = select(0.0, 1.0, length(n0.xy - c.xy) < tol) + select(0.0, 1.0, length(n1.xy - c.xy) < tol) + select(0.0, 1.0, length(n2.xy - c.xy) < tol)
            + select(0.0, 1.0, length(n3.xy - c.xy) < tol) + select(0.0, 1.0, length(n5.xy - c.xy) < tol)
            + select(0.0, 1.0, length(n6.xy - c.xy) < tol) + select(0.0, 1.0, length(n7.xy - c.xy) < tol) + select(0.0, 1.0, length(n8.xy - c.xy) < tol);
  var o = c;
  if (agree < 2.5) {
    o = vec4f(med9(n0.x, n1.x, n2.x, n3.x, c.x, n5.x, n6.x, n7.x, n8.x), med9(n0.y, n1.y, n2.y, n3.y, c.y, n5.y, n6.y, n7.y, n8.y), c.z, c.w);
  }
  textureStore(dst, p, o);
}`;

  // варп: кадр между A и B в фазе t. Кандидаты вектора A→B: ноль, поток вперёд, обратный поток с минусом; берём с наименьшей разницей цвета
  // (по трём точкам); доверие = мало ли разницы; при низком доверии или закрытых воротах показывается ближайший по времени кадр (повтор).
  // 0.11.2: доверие ещё режется по «Чистоте» (w.d.x): порог разницы цвета ниже, несогласие потока вперёд/назад, шероховатость поля рядом (край движущегося предмета),
  // ворота сцены (хаос, fst[11]) уводят в повтор целиком. ТОЧКА ПОДКЛЮЧЕНИЯ НЕЙРО-ДОРАБОТКИ: frcFinal() ниже: ей достаются карта доверия conf, выбранный вектор vv
  // и оба кадра (cA/cB в этой точке), нейросеть может вернуть свой цвет; на JS-стороне это frcWarp() (один вызов на кадр экрана)
  const FS_WARP = /* wgsl *∕ `
struct WU { a: vec4f, b: vec4f, c: vec4f, d: vec4f, e: vec4f };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var ta: texture_2d<f32>;
@group(0) @binding(2) var tb: texture_2d<f32>;
@group(0) @binding(3) var fab: texture_2d<f32>;
@group(0) @binding(4) var fba: texture_2d<f32>;
@group(0) @binding(5) var<uniform> w: WU;
@group(0) @binding(6) var<storage, read> fst: array<f32, 16>;
fn cA(uv: vec2f) -> vec3f { return textureSampleLevel(ta, samp, uv, 0.0).rgb; }
fn cB(uv: vec2f) -> vec3f { return textureSampleLevel(tb, samp, uv, 0.0).rgb; }
fn dist(a: vec3f, b: vec3f) -> f32 { return dot(abs(a - b), vec3f(0.3333)); }
fn cost(uv: vec2f, v: vec2f, t: f32) -> f32 {
  let o = w.c.xy * 2.0;
  let pa = -t * v;
  let pb = (1.0 - t) * v;
  var e = dist(cA(uv + pa), cB(uv + pb));
  e += dist(cA(uv + pa + vec2f(o.x, 0.0)), cB(uv + pb + vec2f(o.x, 0.0)));
  e += dist(cA(uv + pa - vec2f(o.x, 0.0)), cB(uv + pb - vec2f(o.x, 0.0)));
  return e * 0.3333;
}
fn hue(h: f32) -> vec3f { return clamp(abs(fract(h + vec3f(0.0, 0.6667, 0.3333)) * 6.0 - 3.0) - 1.0, vec3f(0.0), vec3f(1.0)); }
fn cellV(c: vec2i, dm: vec2i) -> vec2f { return textureLoad(fab, clamp(c, vec2i(0), dm - vec2i(1)), 0).xy; }
// несогласие потока вперёд и назад (пиксели уровня потока): по f1 пришли в точку, обратный поток там должен вернуть назад
fn fbErr(fuv: vec2f, f1: vec2f) -> f32 {
  let bk = textureSampleLevel(fba, samp, fuv + (f1 * w.b.xy) * w.b.zw, 0.0).xy;
  return length(f1 + bk);
}
// шероховатость поля: наибольшая разница вектора с четырьмя соседними ячейками (край движущегося предмета, окклюзия)
fn rough(fuv: vec2f) -> f32 {
  let dm = vec2i(textureDimensions(fab));
  let c = clamp(vec2i(floor(fuv * vec2f(dm))), vec2i(0), dm - vec2i(1));
  let v = cellV(c, dm);
  return max(max(length(cellV(c + vec2i(1, 0), dm) - v), length(cellV(c - vec2i(1, 0), dm) - v)), max(length(cellV(c + vec2i(0, 1), dm) - v), length(cellV(c - vec2i(0, 1), dm) - v)));
}
// итог: цвет кадра между A и B. Здесь сегодня просто смешение «ближайший настоящий кадр» ↔ «варп»; сюда же подключается нейро-доработка
fn frcFinal(uv: vec2f, t: f32, fb: vec3f, bl: vec3f, conf: f32, vv: vec2f) -> vec3f {
  return mix(fb, bl, conf);
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let uv = vin.uv;
  let t = w.a.x;
  let a0 = cA(uv);
  let b0 = cB(uv);
  let fb = select(a0, b0, t >= 0.5);
  let gate = w.a.w * select(fst[1], fst[2], w.a.y < 1.5) * (1.0 - fst[11]);
  var o = fb;
  var conf = 0.0;
  var conf0 = 0.0;
  var pick = 0.0;
  var vv = vec2f(0.0);
  if (gate > 0.001) {
    let fuv = uv * w.b.zw;
    let f1 = textureSampleLevel(fab, samp, fuv, 0.0).xy;
    let v0 = vec2f(0.0);
    let v1 = f1 * w.b.xy;
    let v2 = -textureSampleLevel(fba, samp, fuv, 0.0).xy * w.b.xy;
    let e0 = cost(uv, v0, t) * 0.9;
    let e1 = cost(uv, v1, t);
    let e2 = cost(uv, v2, t);
    var eb = e0;
    vv = v0;
    if (e1 < eb) { eb = e1; vv = v1; pick = 1.0; }
    if (e2 < eb) { eb = e2; vv = v2; pick = 2.0; }
    // «Классика+»: векторы четырёх ближайших ячеек по отдельности (на краю предмета смесь двух движений даёт ложный вектор, а один из соседей верный)
    if (w.a.y > 2.5) {
      let dm = vec2f(textureDimensions(fab));
      let cp = fuv * dm - vec2f(0.5);
      let c0 = vec2i(floor(cp));
      for (var kk = 0; kk < 4; kk++) {
        let cc = clamp(c0 + vec2i(kk % 2, kk / 2), vec2i(0), vec2i(dm) - vec2i(1));
        let va = textureLoad(fab, cc, 0).xy * w.b.xy;
        let vb = -textureLoad(fba, cc, 0).xy * w.b.xy;
        let ea = cost(uv, va, t);
        if (ea < eb) { eb = ea; vv = va; pick = 3.0; }
        let ec = cost(uv, vb, t);
        if (ec < eb) { eb = ec; vv = vb; pick = 3.0; }
      }
    }
    conf0 = (1.0 - smoothstep(w.c.z, w.c.w, eb)) * gate;
    var cq = 1.0 - smoothstep(w.c.z * (1.0 - 0.5 * w.d.z), w.c.w * (1.0 - 0.4 * w.d.z), eb);
    if (pick > 0.5) {
      let vm = length(f1);
      cq = cq * mix(1.0, 1.0 - smoothstep(w.e.x + 0.1 * vm, w.e.y + 0.1 * vm, fbErr(fuv, f1)), w.d.x);
      cq = cq * mix(1.0, 1.0 - smoothstep(w.e.z + 0.1 * vm, w.e.w + 0.1 * vm, rough(fuv)), w.d.y);
    }
    conf = cq * gate;
    let bl = mix(cA(uv - t * vv), cB(uv + (1.0 - t) * vv), t);
    o = frcFinal(uv, t, fb, bl, conf, vv);
  }
  if (w.a.z > 0.5 && w.a.z < 1.5) {
    let m = length(vv / w.b.xy);
    o = mix(o, hue(atan2(vv.y, vv.x) / 6.2831853 + 0.5) * min(1.0, m * 0.25 + 0.15), select(0.0, 0.7, m > 0.05));
  } else if (w.a.z > 1.5 && w.a.z < 2.5) {
    o = mix(o, vec3f(1.0 - conf, conf, 0.1), 0.55);
  } else if (w.a.z > 2.5 && w.a.z < 3.5) {
    o = mix(o, select(select(select(vec3f(0.5), vec3f(0.2, 0.5, 1.0), pick > 0.5), vec3f(1.0, 0.6, 0.1), pick > 1.5), vec3f(0.9, 0.2, 0.9), pick > 2.5), 0.55);
  } else if (w.a.z > 3.5) {
    // маска чистоты: красный = закрыто сверх прежнего (0.11.1), синий = ворота сцены (хаос) ушли в повтор
    o = mix(o, vec3f(1.0, 0.1, 0.1), clamp(max(conf0 - conf, 0.0) * 1.6, 0.0, 0.85));
    o = mix(o, vec3f(0.2, 0.35, 1.0), fst[11] * 0.35);
  }
  return vec4f(o, 1.0);
}`;

  // 0.12.0 «Классика + RIFE (куски)»: FS_WARP + (1) режим 6 = карта трудности (1 − доверие классики ДО ворот; по ней выбираются тайлы),
  // (2) поверх результата вклеиваются куски RIFE: поток и маска сети на t = tk лежат в атласе (по слою на положение), для фазы t поток масштабируется
  // линейно (в A: ×t/tk, в B: ×(1−t)/(1−tk)), кадры берутся прямо из кольца A/B (резче, чем собственный выход сети). Исходный FS_WARP не менялся: при других
  // уровнях работает он сам, байт в байт как в 0.11.2.
  const FS_TL_DECL = /* wgsl *∕ `
struct TLB { r: vec4f, a: vec4f };
struct TLU { a: vec4f, b: vec4f, c: vec4f };
@group(1) @binding(0) var tlF: texture_2d_array<f32>;
@group(1) @binding(1) var tlM: texture_2d_array<f32>;
@group(1) @binding(2) var<storage, read> tlT: array<u32>;
@group(1) @binding(3) var<storage, read> tlW: array<f32>;
@group(1) @binding(4) var<uniform> tlB: array<TLB, 96>;
@group(1) @binding(5) var<uniform> tl: TLU;
fn tlWeight(tx: i32, ty: i32) -> f32 {
  let ntx = i32(tl.a.z);
  let nty = i32(tl.a.w);
  if (tx < 0 || ty < 0 || tx >= ntx || ty >= nty) { return 0.0; }
  return tlW[ty * ntx + tx];
}
// вес куска в точке: вес своего тайла, у границы тайла плавно сходится с соседним (перо 8 px)
fn tlWt(p: vec2f, tc: vec2i) -> f32 {
  let lt = p / 64.0 - vec2f(tc);
  let sx = select(-1, 1, lt.x >= 0.5);
  let sy = select(-1, 1, lt.y >= 0.5);
  let dx = select(lt.x, 1.0 - lt.x, lt.x >= 0.5) * 64.0;
  let dy = select(lt.y, 1.0 - lt.y, lt.y >= 0.5) * 64.0;
  let fx = 0.5 * (1.0 - smoothstep(0.0, 8.0, dx));
  let fy = 0.5 * (1.0 - smoothstep(0.0, 8.0, dy));
  let w00 = tlWeight(tc.x, tc.y);
  let w10 = tlWeight(tc.x + sx, tc.y);
  let w01 = tlWeight(tc.x, tc.y + sy);
  let w11 = tlWeight(tc.x + sx, tc.y + sy);
  return mix(mix(w00, w10, fx), mix(w01, w11, fx), fy);
}
fn tlRife(uv: vec2f, p: vec2f, t: f32) -> vec4f {
  let ntx = i32(tl.a.z);
  let nty = i32(tl.a.w);
  let tc = vec2i(floor(p / 64.0));
  if (tc.x < 0 || tc.y < 0 || tc.x >= ntx || tc.y >= nty) { return vec4f(0.0); }
  let bid = tlT[tc.y * ntx + tc.x];
  if (bid == 0u) { return vec4f(0.0); }
  let b = tlB[bid - 1u];
  let lp = p - b.r.xy;
  let big = 100000.0;
  let dl = select(lp.x, big, b.r.x < 0.5);
  let dr = select(b.r.z - lp.x, big, b.r.x + b.r.z > tl.c.x - 0.5);
  let dt = select(lp.y, big, b.r.y < 0.5);
  let db = select(b.r.w - lp.y, big, b.r.y + b.r.w > tl.c.y - 0.5);
  let al = smoothstep(0.0, 8.0, min(min(dl, dr), min(dt, db))) * tlWt(p, tc) * tl.b.w;
  if (al < 0.002) { return vec4f(0.0); }
  let ap = vec2i(floor(lp + b.a.xy));
  var k = 0;
  var tk = tl.b.x;
  var best = abs(t - tl.b.x);
  let K = i32(tl.a.y);
  if (K > 1 && abs(t - tl.b.y) < best) { best = abs(t - tl.b.y); k = 1; tk = tl.b.y; }
  if (K > 2 && abs(t - tl.b.z) < best) { k = 2; tk = tl.b.z; }
  let fl = textureLoad(tlF, ap, k, 0);
  let m = textureLoad(tlM, ap, k, 0).x;
  let c0 = cA(uv + fl.xy * (t / tk) * w.c.xy);
  let c1 = cB(uv + fl.zw * ((1.0 - t) / (1.0 - tk)) * w.c.xy);
  return vec4f(mix(c1, c0, m), al);
}
// отладка «Куски»: рамка блока (зелёная = RIFE готова, оранжевая = ещё считается), в блоке лёгкий тон по весу
fn tlDbg(p: vec2f) -> vec4f {
  let ntx = i32(tl.a.z);
  let nty = i32(tl.a.w);
  let tc = vec2i(floor(p / 64.0));
  if (tc.x < 0 || tc.y < 0 || tc.x >= ntx || tc.y >= nty) { return vec4f(0.0); }
  let bid = tlT[tc.y * ntx + tc.x];
  if (bid == 0u) { return vec4f(0.0); }
  let b = tlB[bid - 1u];
  let lp = p - b.r.xy;
  let d = min(min(lp.x, b.r.z - lp.x), min(lp.y, b.r.w - lp.y));
  let col = select(vec3f(1.0, 0.6, 0.1), vec3f(0.2, 1.0, 0.3), tl.a.x < 1.5);
  return vec4f(col, max((1.0 - smoothstep(1.0, 3.0, d)) * 0.9, 0.18 * tlWt(p, tc)));
}
`;
  const FS_TL_APPLY = `
  if (w.a.z > 5.5) { return vec4f(1.0 - cqRaw, 0.0, 0.0, 1.0); }
  if (tl.a.x > 0.5) {
    let tpx = uv / w.c.xy;
    if (tl.a.x < 1.5 && gate > 0.001) {   // на склейке (ворота классики закрыты) кусков нет: показывается повтор кадра
      let rr = tlRife(uv, tpx, t);
      o = mix(o, rr.rgb, rr.a);
    }
    if (w.a.z > 4.5 && w.a.z < 5.5) {
      let dd = tlDbg(tpx);
      o = mix(o, dd.rgb, dd.a);
    }
  }
`;
  const FS_WARP_TL = (() => {
    let s = FS_WARP;
    const rep = (a, b) => { if (!s.includes(a)) throw new Error('FS_WARP: нет ' + a.slice(0, 40)); s = s.replace(a, b); };
    rep('@fragment fn fs(vin: VO) -> @location(0) vec4f {', FS_TL_DECL + '@fragment fn fs(vin: VO) -> @location(0) vec4f {');
    rep('  var conf0 = 0.0;\n', '  var conf0 = 0.0;\n  var cqRaw = 0.0;\n');
    rep('  if (gate > 0.001) {', '  if (gate > 0.001 || w.a.z > 5.5) {');
    rep('    conf = cq * gate;\n', '    conf = cq * gate;\n    cqRaw = cq;\n');
    rep('  if (w.a.z > 0.5 && w.a.z < 1.5) {', FS_TL_APPLY + '  if (w.a.z > 0.5 && w.a.z < 1.5) {');
    rep('} else if (w.a.z > 3.5) {', '} else if (w.a.z > 3.5 && w.a.z < 4.5) {');
    return s;
  })();

  // карта трудности по тайлам: среднее по 16×16 отсчётам карты 1/4 кадра (тайл 64 px)
  const CS_TLS = /* wgsl *∕ `
@group(0) @binding(0) var cm: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> sc: array<f32>;
@group(0) @binding(2) var<uniform> su: vec4<u32>;
var<workgroup> ws: array<f32, 256>;
var<workgroup> wn: array<f32, 256>;
@compute @workgroup_size(16, 16, 1)
fn cs(@builtin(local_invocation_index) li: u32, @builtin(local_invocation_id) lid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {
  let d = vec2<u32>(textureDimensions(cm));
  let p = wid.xy * 16u + lid.xy;
  var v = 0.0;
  var c = 0.0;
  if (p.x < d.x && p.y < d.y) { v = textureLoad(cm, vec2<i32>(p), 0).x; c = 1.0; }
  ws[li] = v;
  wn[li] = c;
  workgroupBarrier();
  for (var s = 128u; s > 0u; s = s >> 1u) {
    if (li < s) { ws[li] = ws[li] + ws[li + s]; wn[li] = wn[li] + wn[li + s]; }
    workgroupBarrier();
  }
  if (li == 0u) { sc[wid.y * su.x + wid.x] = ws[0] / max(wn[0], 1.0); }
}`;

  // вход сети: кроп C×C вокруг блока из кадров A и B (повтор края кадра), vec4<T> [кроп][A/B][C·C]
  const tlXSrc = (C, f16) => `${f16 ? 'enable f16;\n' : ''}alias T = ${f16 ? 'f16' : 'f32'};
@group(0) @binding(0) var tA: texture_2d<f32>;
@group(0) @binding(1) var tB: texture_2d<f32>;
@group(0) @binding(2) var<storage, read> org: array<vec2<i32>>;
@group(0) @binding(3) var<storage, read_write> img: array<vec4<T>>;
const C = ${C}u; const P = ${C * C}u;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {
  if (gid.x >= C || gid.y >= C) { return; }
  let n = wid.z;
  let dm = vec2<i32>(textureDimensions(tA));
  let p = clamp(org[n] + vec2<i32>(i32(gid.x), i32(gid.y)), vec2<i32>(0), dm - vec2<i32>(1));
  let a = clamp(textureLoad(tA, p, 0).rgb, vec3<f32>(0.0), vec3<f32>(1.0));
  let b = clamp(textureLoad(tB, p, 0).rgb, vec3<f32>(0.0), vec3<f32>(1.0));
  let q = gid.y * C + gid.x;
  img[(n * 2u) * P + q] = vec4<T>(vec4<f32>(a, 1.0));
  img[(n * 2u + 1u) * P + q] = vec4<T>(vec4<f32>(b, 1.0));
}`;

  // выход сети: поток (в A и в B) и маска (сигмоида) внутренней области блока в слой атласа
  const tlESrc = (C) => `
@group(0) @binding(0) var<storage, read> flw: array<vec4<f32>>;
@group(0) @binding(1) var<storage, read> mf: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> dst: array<vec4<i32>>;
@group(0) @binding(3) var aF: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(4) var aM: texture_storage_2d_array<rgba16float, write>;
@group(0) @binding(5) var<uniform> ek: vec4<u32>;
const C = ${C}u; const P = ${C * C}u;
@compute @workgroup_size(8, 8, 1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {
  let n = wid.z;
  let d = dst[n];
  if (i32(gid.x) >= d.z || i32(gid.y) >= d.w) { return; }
  let q = n * P + (gid.y + 32u) * C + gid.x + 32u;
  let fl = clamp(flw[q], vec4<f32>(-600.0), vec4<f32>(600.0));
  let m = 1.0 / (1.0 + exp(-mf[q * 3u].x));
  let at = vec2<i32>(d.x + i32(gid.x), d.y + i32(gid.y));
  textureStore(aF, at, ek.x, fl);
  textureStore(aM, at, ek.x, vec4<f32>(m, 0.0, 0.0, 1.0));
}`;


  // RIFE (0.10.1): вход сети. Кадры A и B (кольцо плавности, rgba16float) приводятся к 1/ds (бокс ds×ds билинейными выборками: ds 2 = одна выборка,
  // ds 4 = четыре со сдвигом ±1 пиксель), кладутся NCHW f32 в один буфер [A (3 плоскости) | B (3 плоскости)] с повтором края до кратного 128 (требование сети).
  // Заодно доля пикселей с заметной разницей яркости A и B (склейка): atomic в cutc[0].
  const CS_RFIN = /* wgsl *∕ `
struct RU { ds: f32, W: u32, H: u32, vw: u32, vh: u32, pw: f32, ph: f32, n: u32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tA: texture_2d<f32>;
@group(0) @binding(2) var tB: texture_2d<f32>;
@group(0) @binding(3) var<storage, read_write> buf: array<f32>;
@group(0) @binding(4) var<storage, read_write> cutc: array<atomic<u32>, 2>;
@group(0) @binding(5) var<uniform> u: RU;
var<workgroup> wc: atomic<u32>;
fn tap(t: texture_2d<f32>, c: vec2f) -> vec3f {
  var s = vec3f(0.0);
  let n = i32(u.n);
  for (var j = 0; j < n; j++) {
    for (var i = 0; i < n; i++) {
      let o = (vec2f(f32(i), f32(j)) + vec2f(0.5)) / f32(n) - vec2f(0.5);
      s += textureSampleLevel(t, samp, (c + o * u.ds) / vec2f(u.pw, u.ph), 0.0).rgb;
    }
  }
  return s / f32(n * n);
}
@compute @workgroup_size(8, 8)
fn cs(@builtin(global_invocation_id) g: vec3u, @builtin(local_invocation_index) li: u32) {
  if (li == 0u) { atomicStore(&wc, 0u); }
  workgroupBarrier();
  if (g.x < u.W && g.y < u.H) {
    let x = min(g.x, u.vw - 1u);
    let y = min(g.y, u.vh - 1u);
    let c = (vec2f(f32(x), f32(y)) + vec2f(0.5)) * u.ds;
    let a = clamp(tap(tA, c), vec3f(0.0), vec3f(1.0));
    let b = clamp(tap(tB, c), vec3f(0.0), vec3f(1.0));
    let pl = u.W * u.H;
    let idx = g.y * u.W + g.x;
    buf[idx] = a.r; buf[idx + pl] = a.g; buf[idx + 2u * pl] = a.b;
    buf[3u * pl + idx] = b.r; buf[4u * pl + idx] = b.g; buf[5u * pl + idx] = b.b;
    if (g.x < u.vw && g.y < u.vh && abs(luma(a) - luma(b)) > 0.2) { atomicAdd(&wc, 1u); }
  }
  workgroupBarrier();
  if (li == 0u) { atomicAdd(&cutc[0], atomicLoad(&wc)); }
}`;

  // RIFE: кадр между A и B. Сеть вернула (на сетке 1/ds, NCHW f32) поток в A и в B (4 плоскости, пиксели сетки) и маску; применяем в полном размере:
  // билинейно поднимаем поток, умножаем на ds, выбираем A и B со сдвигом и смешиваем (как fastmode RIFE 4.25). mode 1 = A, 2 = B (повтор кадра)
  const FS_RFWARP = /* wgsl *∕ `
struct WU { ds: f32, W: u32, H: u32, vw: u32, vh: u32, pw: f32, ph: f32, mode: u32, dbg: u32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var tA: texture_2d<f32>;
@group(0) @binding(2) var tB: texture_2d<f32>;
@group(0) @binding(3) var<storage, read> fl: array<f32>;
@group(0) @binding(4) var<uniform> u: WU;
fn F(ch: u32, x: i32, y: i32) -> f32 {
  let cx = u32(clamp(x, 0, i32(u.vw) - 1));
  let cy = u32(clamp(y, 0, i32(u.vh) - 1));
  return fl[ch * u.W * u.H + cy * u.W + cx];
}
fn bil(ch: u32, i0: vec2i, f: vec2f) -> f32 {
  return mix(mix(F(ch, i0.x, i0.y), F(ch, i0.x + 1, i0.y), f.x), mix(F(ch, i0.x, i0.y + 1), F(ch, i0.x + 1, i0.y + 1), f.x), f.y);
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let p = vec2i(vin.pos.xy);
  if (u.mode == 1u) { return textureLoad(tA, p, 0); }
  if (u.mode == 2u) { return textureLoad(tB, p, 0); }
  let lp = (vec2f(p) + vec2f(0.5)) / u.ds - vec2f(0.5);
  let fl0 = floor(lp);
  let i0 = vec2i(fl0);
  let f = lp - fl0;
  let f0 = vec2f(bil(0u, i0, f), bil(1u, i0, f)) * u.ds;
  let f1 = vec2f(bil(2u, i0, f), bil(3u, i0, f)) * u.ds;
  let m = bil(4u, i0, f);
  let ip = vec2f(p) + vec2f(0.5);
  let dims = vec2f(u.pw, u.ph);
  let a = textureSampleLevel(tA, samp, (ip + f0) / dims, 0.0);
  let b = textureSampleLevel(tB, samp, (ip + f1) / dims, 0.0);
  var o = mix(b, a, m);
  if (u.dbg == 1u) { o = mix(o, vec4f(0.5 + 0.5 * clamp(f0 / 16.0, vec2f(-1.0), vec2f(1.0)), 0.5, 1.0), 0.6); }   // векторы потока в A: цвет = направление и длина (16 px = край)
  if (u.dbg == 2u) { o = mix(o, vec4f(vec3f(m), 1.0), 0.7); }   // маска смешения сети (1 = берём A, 0 = берём B)
  return o;
}`;

  // ======================================================================
  // GPU
  // ======================================================================
  let gpu = null;
  let gpuPromise = null;

  // устройство пропало (сон, сброс видеокарты, упал процесс GPU): подключаемся заново через 2, 10, 30, 120, 300 секунд, потом сдаёмся
  const GPU_AGAIN = [2, 10, 30, 120, 300];
  let gpuTry = 0, gpuT = -1e9;
  function gpuAgain(dead, why) {
    const now = performance.now();
    if (now - gpuT > 600000) gpuTry = 0;
    if (gpuTry >= GPU_AGAIN.length) return;
    gpuT = now;
    easeNote('видеокарта потеряна', { wait: GPU_AGAIN[gpuTry], ...(why ? { why: why.slice(0, 160) } : {}) });
    setTimeout(() => {
      if (st !== dead || !S.on) return;               // уже подключились заново или картинку выключили
      if (!dead.video.isConnected) return;
      revive(dead);
    }, GPU_AGAIN[gpuTry++] * 1000);
  }
  // подключиться к тому же видео ещё раз; не вышло: прежнее состояние остаётся, и попытки идут дальше
  function revive(dead) {
    lastError = '';
    attach(dead.video).then(() => { syncUi(); if (st && !st.dead) easeNote('видеокарта вернулась'); })
      .catch((e) => { if (st && st !== dead) return; st = dead; fail(e); gpuAgain(dead, String((e && e.message) || e)); });
  }

  function getGpu() {
    if (gpuPromise) return gpuPromise;
    const p = gpuPromise = (async () => {
      const adapter = await navigator.gpu.requestAdapter({ powerPreference: 'high-performance' });
      if (!adapter) throw new Error('нет WebGPU-адаптера');
      const ts = adapter.features.has('timestamp-query');
      const f16 = adapter.features.has('shader-f16');
      const device = await adapter.requestDevice({
        requiredFeatures: [...(ts ? ['timestamp-query'] : []), ...(f16 ? ['shader-f16'] : [])],
        requiredLimits: { maxStorageBufferBindingSize: adapter.limits.maxStorageBufferBindingSize, maxBufferSize: adapter.limits.maxBufferSize },
      });
      const format = navigator.gpu.getPreferredCanvasFormat();
      device.pushErrorScope('validation');
      const mod = (code) => device.createShaderModule({ code: COMMON + code });
      const mk = (code, target) => {
        const module = mod(code);
        return device.createRenderPipeline({
          layout: 'auto',
          vertex: { module, entryPoint: 'vs' },
          fragment: { module, entryPoint: 'fs', targets: [].concat(target).map((format) => ({ format })) },
          primitive: { topology: 'triangle-list' },
        });
      };
      // главный шейдер собирается под тон базы, итоговый под выбранное масштабирование (при нулях это ровно прежний код)
      const variants = new Map();
      const variant = (key, make) => {
        let pipe = variants.get(key);
        if (!pipe) { pipe = make(); variants.set(key, pipe); }
        return pipe;
      };
      const mainPipe = (tone, z) => variant((tone ? 'main-t' : 'main') + (z ? 'z' + z : ''), () =>
        mk((z ? znPatchMain(FS_MAIN, z === 2) : FS_MAIN).replace('const TONE: bool = false;', `const TONE: bool = ${tone};`), 'rgba16float'));
      // итоговый проход: вариант под масштабирование и под HDR (холст rgba16float + extended; без HDR код прежний)
      // xm: биты «Экспериментов» (1 = слой света xC, 2 = «жар» ядра); при 0 код и привязки ровно прежние
      const finalPipe = (scaler, hdr, xm = 0) => variant('final' + scaler + (hdr ? 'h' + xm : ''), () => {
        const fn = !hdr ? HDR_STUB : HDR_FN
          .replace('//@XDECL', (xm & 1 ? '@group(0) @binding(7) var xC: texture_2d<f32>;\n' : '') + (xm & 2 ? '@group(0) @binding(8) var hwx: texture_2d<f32>;' : ''))
          .replace('//@XL', xm & 1 ? 'xl = textureSampleLevel(xC, samp, uv, 0.0).rgb * w.zone * smoothstep(0.10, 0.25, luma(c));' : '')
          .replace('//@XHEAT', xm & 2 ? XHEAT : '')
          .replace('//@XADD', xm & 1 ? 'res = min(res + xl, vec3f(p.hdr.y));' : '');
        let src = FS_FINAL;
        if (scaler === 4) {            // RAVU: своя scaled(), сетка 2x из отдельного прохода
          const i = src.indexOf('fn scaled(');
          src = src.slice(0, i) + SC_RAVU + src.slice(src.indexOf('\n}', i) + 2);
        }
        return mk(src.replace('const SCALER: f32 = 0.0;', `const SCALER: f32 = ${scaler}.0;`)
          .replace('const HDR: bool = false;', `const HDR: bool = ${!!hdr};`)
          .replace('//@HDR_FN', fn), hdr ? 'rgba16float' : format);
      });
      // «жар» ядра пламени (по маске огня/вспышки): локальный контраст относительно окружения и температура цвета, край глубже, середина жёлто-белая
      const XHEAT = `
  let fw = clamp(max(w.wFire, w.wFl), 0.0, 1.0) * p.hdr3.z;
  if (fw > 0.002) {
    let hwv = textureSampleLevel(hwx, samp, uv, 0.0);
    let core = domeD(dd);
    let dy = clamp((luma(c) - hwv.r) * 2.0, -0.5, 0.5);
    lin = lin * (1.0 + 3.0 * fw * dy);
    let ymax = max(lin.r, max(lin.g, lin.b));
    lin = mix(lin, mix(vec3f(1.0, 0.72, 0.38), vec3f(1.0, 0.95, 0.70), core) * ymax, 0.85 * fw);
  }`;
      const g = {
        device, format, ts, f16, mainPipe, finalPipe, mk, mod,
        ravuPipe: () => variant('ravu', () => mk(RAVU_WGSL, 'rgba16float')),
        ravuLut: () => g.lut || (g.lut = ravuTable(device)),     // таблица весов: при первом выборе
        sampler: device.createSampler({ magFilter: 'linear', minFilter: 'linear', addressModeU: 'clamp-to-edge', addressModeV: 'clamp-to-edge' }),
        pipes: {
          down: mk(FS_DOWN, 'rg16float'),
          blur: mk(FS_BLUR, 'rg16float'),
          coef: mk(FS_COEF, 'rg16float'),
          rcas: mk(FS_RCAS, 'rgba16float'),
          hist: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_HIST), entryPoint: 'cs' } }),
          down2: mk(FS_DOWN2, 'rg16float'),
          dhDown: mk(FS_DHDOWN, 'rgba16float'),
          minH: mk(FS_MINH, 'r16float'),
          minV: mk(FS_MINV, 'rgba16float'),
          blur4: mk(FS_BLUR4, 'rgba16float'),
          coefT: mk(FS_COEFT, 'rg16float'),
          histA: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_HISTA), entryPoint: 'cs' } }),
          aedge: mk(FS_AEDGE, 'rg16float'),
          adapt: mk(FS_ADAPT, 'rgba16float'),
        },
      };
      // конвейеры HDR собираются при первом обращении: без HDR они не нужны
      const HDR_PIPES = {
        hsrc: () => mk(FS_HSRC, ['rgba16float', 'rgba16float', 'rgba16float']),
        hwide: () => mk(FS_HWIDE, 'rgba16float'),
        csb: () => mk(FS_CSB, 'r16float'),
        hwide2: () => mk(FS_HWIDE2, ['rgba16float', 'rgba16float']),
        morph: () => mk(FS_MORPH, 'r16float'),
        hdome: () => mk(FS_HDOME, 'r16float'),
        hcm: () => mk(FS_HCM, ['rgba16float', 'rgba16float', 'rgba16float']),
        hpk: () => device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_HPK), entryPoint: 'cs' } }),
        hcut: () => device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_HCUT), entryPoint: 'cs' } }),
        hplan: () => device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_HPLAN), entryPoint: 'cs' } }),
        hdbg: () => device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_HDBG), entryPoint: 'cs' } }),
        snap: () => mk(FS_SNAP, 'rgba8unorm'),
      };
      for (const [name, make] of Object.entries(HDR_PIPES)) {
        Object.defineProperty(g.pipes, name, { configurable: true, enumerable: true, get() { const value = make(); Object.defineProperty(g.pipes, name, { value }); return value; } });
      }
      let xpp = null;
      g.xpPipes = () => (xpp ||= {
        src: mk(FS_XSRC, ['rgba16float', 'rgba16float', 'rgba16float']), down: mk(FS_XDOWN, 'rgba16float'), up: mk(FS_XUP, 'rgba16float'),
        ks: mk(FS_XKS, 'rgba16float'), kv: mk(FS_XKV, 'rgba16float'), sk: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_XSK), entryPoint: 'cs' } }), ag: mk(FS_XAG, 'rgba16float'), sm: mk(FS_XSM, 'rgba16float'), ray: mk(FS_XRAY, 'rgba16float'), comp: mk(FS_XCOMP, 'rgba16float'),
        pt: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_XPT), entryPoint: 'cs' } }),
      });
      mainPipe(false); finalPipe(0, false);       // варианты по умолчанию проверяем здесь же
      const verr = await device.popErrorScope();
      if (verr) throw new Error('шейдеры: ' + verr.message);
      device.addEventListener('uncapturederror', (e) => fail(e.error));
      device.lost.then((info) => { if (st) fail(new Error('GPU потерян: ' + info.message)); gpu = null; gpuPromise = null; });
      gpu = g;
      return g;
    })();
    p.catch(() => { if (gpuPromise === p) gpuPromise = null; });      // отказ не запоминаем: следующая попытка спросит видеокарту заново
    return p;
  }

  // ======================================================================
  // Анализ сцены → автоподстройка
  // ======================================================================
  const MANUAL = { detailMul: 1, shadowMul: 0.4, blackPt: 0, sharpMul: 1, debandMul: 1 };
  const AUTO_START = { detailMul: 1, shadowMul: 0.5, blackPt: 0, sharpMul: 1, debandMul: 1 };
  const clamp01 = (x) => Math.min(1, Math.max(0, x));

  function sceneStats(h) {
    let total = 0;
    for (let i = 0; i < HIST_BINS; i++) total += h[i];
    if (total < 200) return null;
    let mean = 0, sq = 0, acc = 0, p1 = -1, p99 = -1;
    for (let i = 0; i < HIST_BINS; i++) {
      const v = (i + 0.5) / HIST_BINS, f = h[i] / total;
      mean += v * f; sq += v * v * f;
      acc += f;
      if (p1 < 0 && acc >= 0.01) p1 = v;
      if (p99 < 0 && acc >= 0.99) p99 = v;
    }
    const norm = Array.from(h, (x) => x / total);
    return { mean, std: Math.sqrt(Math.max(0, sq - mean * mean)), p1, p99, norm };
  }

  // что хотим для этой сцены
  function targetsFor(s) {
    const dark = clamp01((0.28 - s.mean) / 0.22);      // тёмная сцена
    const flat = clamp01((0.17 - s.std) / 0.10);       // мутная, малоконтрастная
    // «молочный» чёрный: самое тёмное в кадре заметно выше нуля. Не трогаем почти однотонные кадры
    const blackPt = s.p99 - s.p1 > 0.25 ? Math.min(0.06, Math.max(0, s.p1 - 0.015)) * 0.5 : 0;
    return {
      detailMul: 0.8 + 0.4 * flat,
      shadowMul: 0.15 + 1.0 * dark,   // в светлых сценах тени почти не трогаем
      blackPt,
      sharpMul: 1 - 0.45 * dark,      // в темноте шум, резкость слабее
      debandMul: 1 + 1.2 * dark,      // в темноте ступеньки, deband сильнее
    };
  }

  function onStats(cur, h) {
    const s = sceneStats(h);
    if (!s) return;
    const now = performance.now();
    let cut = false;
    if (cur.prevNorm) {
      let d = 0;
      for (let i = 0; i < HIST_BINS; i++) d += Math.abs(s.norm[i] - cur.prevNorm[i]);
      cut = d > 0.6;                  // склейка: подстраиваемся быстро
      if (cut) cur.cutT = now;
    }
    cur.prevNorm = s.norm;
    const dt = cur.statsT ? (now - cur.statsT) / 1000 : 1;
    cur.statsT = now;
    // ключ сцены для HDR: вспышка поднимает среднюю яркость кадра, но ключ догоняет её медленно (τ 2 с), а падает быстро (τ 0,5 с)
    if (!cur.Tset) { cur.T = s.mean; cur.Tset = true; }
    else cur.T += (s.mean - cur.T) * (1 - Math.exp(-dt / (s.mean > cur.T ? (cut ? 0.8 : 2.0) : (cut ? 0.12 : 0.5))));
    const k = 1 - Math.exp(-dt / (cut ? 0.12 : 1.2));
    const t = targetsFor(s);
    for (const key in t) cur.A[key] += (t[key] - cur.A[key]) * k;
    cur.scene = s;
    if (cut) cur.cuts++;
  }

  // свет атмосферы и «насколько дымка применима» из гистограммы тёмного канала
  const smooth = (a, b, x) => { const t = clamp01((x - a) / (b - a)); return t * t * (3 - 2 * t); };
  const lum3 = (c) => 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];

  function onDehaze(cur, u) {
    const N = cur.qw * cur.qh;
    const dh = cur.dh;
    if (!N || !dh) return;
    const now = performance.now();
    // 0,1% самых светлых пикселей тёмного канала (бины с D >= 1/8)
    const target = Math.max(8, Math.round(N * 0.001));
    let acc = 0;
    const sum = [0, 0, 0];
    for (let b = 255; b >= 32 && acc < target; b--) {
      acc += u[b]; sum[0] += u[256 + b]; sum[1] += u[512 + b]; sum[2] += u[768 + b];
    }
    const valid = acc >= target * 0.5 && acc > 0;
    const est = valid ? sum.map((x) => Math.min(0.97, Math.max(0.2, x / acc / 255))) : dh.A;
    const al = lum3(est);
    // тёмные сцены и сцены без светлой «воздушной» точки дымкой не портим
    const sc = cur.scene ? cur.scene.mean : 0.3;
    const mulT = valid ? smooth(0.12, 0.30, sc) * smooth(0.35, 0.55, al) : 0;
    const cut = cur.cutT && now - cur.cutT < 500;
    const dt = dh.t ? (now - dh.t) / 1000 : 1;
    dh.t = now;
    const k = 1 - Math.exp(-dt / (cut ? 0.12 : 1.0));
    if (!dh.have && valid) { dh.A = est.slice(); dh.have = true; }
    else if (valid) for (let i = 0; i < 3; i++) dh.A[i] += (est[i] - dh.A[i]) * k;
    dh.mul += (mulT - dh.mul) * k;
    // средняя прозрачность (по гистограмме, до уточнения) — для строки состояния
    const omega = 0.9 * S.dehaze / 100 * dh.mul, aL = Math.max(lum3(dh.A), 0.2);
    let tm = 0;
    for (let b = 0; b < 256; b++) tm += u[b] * Math.min(1, Math.max(0.25, 1 - omega * ((b + 0.5) / 256) / aL));
    dh.tmean = tm / N;
  }

  // ======================================================================
  // Тракт для одного <video>
  // ======================================================================
  let st = null;
  let attaching = null;

  async function attach(video) {
    if (attaching === video) return;
    attaching = video;
    detach();
    let g;
    try { g = await getGpu(); } finally { attaching = null; }
    if (!LIFE.live) return;
    if (!video.isConnected) return;    // пока ждали видеокарту, видео убрали (выключенный доп проверяет сборка)
    const { device } = g;
    const canvas = document.createElement('canvas');
    canvas.className = 'vx-canvas';
    const ctx = canvas.getContext('webgpu');
    ctx.configure({ device, format: g.format, alphaMode: 'opaque' });
    const prov = video.parentElement;
    if (getComputedStyle(prov).position === 'static') prov.style.position = 'relative';
    video.after(canvas);

    const ub = (size) => device.createBuffer({ size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const histBytes = HIST_BINS * 4;
    st = {
      video, canvas, ctx, dead: false, frame: 0, ms: 0, msSrc: g.ts ? 'gpu' : 'wall', raf: 0, cssKey: '',
      outW: 0, outH: 0, pw: 0, ph: 0, vw: 0, vh: 0, cuts: 0, vis: false, pageFilter: '', pass: false,
      fi: 1000 / 24, lastMT: -1, msHist: [], eased: [], easeT: 0, dropLog: [], lagLog: [], calmT: 0, probeN: 0, probeTex: null, quietUntil: 0, base: 0, baseT: 0, fiLog: [], fiDrop: 0, lastW: 0, jump: false, trial: 0, soft: false, fadeT: 0,   // интервал кадров видео, последние замеры GPU, шаги облегчения, потерянные кадры за окно
      A: { ...AUTO_START }, scene: null, prevNorm: null, statsT: 0,
      ubDown: ub(16), ubBlurH: ub(16), ubBlurV: ub(16), ubCoef: ub(16), ubP: ub(192),
      planHead: 0, planAcc: 0, hdrKey: '',          // ресурсы HDR создаёт hdrEnsure по первой карте источников
      hPeak: [], hArea: 0, hFlash: 0, hFire: 0, T: 0.3, Tset: false, hIdle: false, hIdleAt: 0, hSeen: 0, hWake: 0, hIdleMs: 0, hIdleT: 0, snd: null,
      pollId: 0, probeId: 0, probeT: 0, slow: false, slowN: 0, iv: [], fastN: 0, pts: null, sync: false, pollErr: 0,
      dbgBusy: false, dbgVals: null, inFlight: 0, held: false, vfc: 0, waitQ: 0, relieved: false, vh: video.videoHeight, dhKey: '',
      hdrCfg: false, hdrHave: false, hdrReset: true, hI: 0, hdrCutSeen: 0,
      snap: { key: '', tex: null, W: 0, H: 0, bpr: 0, pool: [], ring: [], mt: -1 }, dbgRbM: null, srcView: null,
      ubDown2: ub(16), ubB16H: ub(16), ubB16V: ub(16), ubMinH: ub(16), ubB4H: ub(16), ubB4V: ub(16),
      dh: { A: [0.9, 0.9, 0.9], mul: 0, have: false, tmean: 1, t: 0 },
      dhHist: device.createBuffer({ size: 4096, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST }),
      rbA: [0, 1].map(() => ({ busy: false, buf: device.createBuffer({ size: 4096, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }) })),
      hist: device.createBuffer({ size: histBytes, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST }),
      rb: [0, 1, 2].map(() => ({ busy: false, buf: device.createBuffer({ size: histBytes + 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }) })),
      qs: g.ts ? device.createQuerySet({ type: 'timestamp', count: 2 }) : null,
      qsBuf: g.ts ? device.createBuffer({ size: 256, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }) : null,
      dropped0: video.getVideoPlaybackQuality?.().droppedVideoFrames || 0,
      ro: new ResizeObserver(() => kick()),
      frc: frcNew(), frcHard: false, zn: null, znReset: true,
    };
    st.ro.observe(prov);
    easeTell();
    for (const ev of ['loadeddata', 'seeked', 'resize']) video.addEventListener(ev, vidEvent);
    for (const ev of JUMP_EV) video.addEventListener(ev, jumpEvent);
    // рендер только на новый кадр видео (rVFC): 24 fps видео на экране 120 Гц = 24 прогона цепочки в секунду, а не 120
    const my = st;     // цикл живёт ровно столько, сколько его подключение: на паузе запрос кадра ждёт, и после повторного подключения циклов стало бы два
    // новый кадр: mt = его время в фильме, shown = когда окажется на экране (оба могут не прийти)
    const onFrame = (mt, shown) => {
      const nowp = performance.now();
      let tB = shown;
      if (!(tB > 0) || Math.abs(tB - nowp) > 250) tB = nowp;
      st.frc.tB = tB;
      if (mt != null && !video.paused) {
        const rate = video.playbackRate || 1, dm = mt - st.lastMT, wall = (nowp - st.lastW) / 1000 * rate, was = st.lastMT >= 0 && !st.jump;
        st.lastW = nowp; st.jump = false;
        if (st.sync) {                                    // сменили источник кадров: шаг между разными часами не считаем
          st.sync = false;
          if (!was) { quiet(st); st.frcHard = true; }     // а после паузы и перемотки тишина нужна и тут
        }
        else if (was && dm > 0.004 && dm < 0.2) {
          learnFi(st, dm * 1000 / rate);
          st.frc.pairDt = Math.min(120, Math.max(8, dm * 1000 / (video.playbackRate || 1)));
        } else {
          // перемотка, пауза, скачок: потерянные кадры вокруг этого не считаем. Но если время фильма ушло на столько же, сколько прошло по часам,
          // это пропущенные кадры, та самая просадка: замеры не стираем. Пара кольца недействительна в обоих случаях
          if (!(was && dm >= 0 && dm < 3 && (dm <= 0.004 || Math.abs(dm - wall) < Math.max(0.35, wall * 0.3)))) quiet(st);
          st.frcHard = true; st.frc.pairDt = st.fi;
        }
        st.lastMT = mt;
      } else { st.lastMT = -1; quiet(st); st.frcHard = true; }
      safeRender(true);
    };
    const usePoll = () => my.slow && !video.paused && S.frc <= 0 && my.pollErr < POLL_ERR && typeof VideoFrame === 'function';
    const loop = (now, md) => {
      if (st !== my || my.dead) return;
      onFrame(md && md.mediaTime, md && md.expectedDisplayTime);
      if (my.dead) return;
      if (!video.paused && now - my.probeT > PROBE_MS) probeHz(my);
      if (!usePoll()) { my.vfc = video.requestVideoFrameCallback(loop); return; }
      my.pts = null; my.sync = true; my.iv.length = 0; my.fastN = 0;
      let last = 0;
      const poll = (t) => {
        if (st !== my || my.dead) return;
        my.pollId = 0;
        if (last) pollHz(my, t - last);
        const step = last ? Math.min(50, t - last) : 1000 / POLL_ON_HZ;
        last = t;
        if (!usePoll()) { my.sync = true; my.vfc = video.requestVideoFrameCallback(loop); return; }
        const ts = frameStamp(my, video);
        if (ts !== null && ts !== my.pts) { my.pts = ts; onFrame(ts / 1e6, t + step); }
        if (!my.dead) my.pollId = requestAnimationFrame(poll);
      };
      my.pollId = requestAnimationFrame(poll);
    };
    my.vfc = video.requestVideoFrameCallback(loop);
    kick();
  }

  // ---- откуда узнаём о новом кадре ------------------------------------------------------------------------------
  // Обычно requestVideoFrameCallback. Когда Chrome в энергосбережении держит страницу на 30 Гц, он теряет кадры (24 к/с выходят как 16–19):
  // тогда на каждом кадре страницы спрашиваем у видео отметку текущего кадра. Пороги с запасом: фильму 24 к/с нужно 48 Гц
  const POLL_ON_HZ = 43, POLL_OFF_HZ = 47, PROBE_MS = 2000, PROBE_N = 9, POLL_ERR = 30;

  const median = (a) => a.slice().sort((x, y) => x - y)[a.length >> 1];

  // короткий замер частоты страницы; две медленные пробы подряд = страница и правда медленная, а не занята на миг
  function probeHz(s) {
    if (s.probeId || document.hidden) return;
    s.probeT = performance.now();
    const t = [];
    const step = (now) => {
      if (st !== s || s.dead) return;
      t.push(now);
      if (t.length <= PROBE_N) { s.probeId = requestAnimationFrame(step); return; }
      s.probeId = 0;
      const hz = 1000 / median(t.slice(1).map((x, i) => x - t[i]));
      if (hz >= POLL_ON_HZ) { s.slowN = 0; if (hz > POLL_OFF_HZ) s.slow = false; return; }
      if (++s.slowN >= 2) s.slow = true; else s.probeT -= PROBE_MS - 300;
    };
    s.probeId = requestAnimationFrame(step);
  }

  // при опросе частоту видно по самому циклу: два быстрых окна подряд (зарядка, другой экран) возвращают rVFC
  function pollHz(s, dt) {
    s.iv.push(dt);
    if (s.iv.length < 12) return;
    s.fastN = 1000 / median(s.iv) > POLL_OFF_HZ ? s.fastN + 1 : 0;
    s.iv.length = 0;
    if (s.fastN >= 2) { s.slow = false; s.slowN = 0; s.probeT = performance.now(); }
  }

  // отметка кадра, который сейчас на экране (мкс); VideoFrame держит буфер декодера, поэтому закрываем сразу
  function frameStamp(s, video) {
    if (video.readyState < 2) return null;
    let f = null;
    try { f = new VideoFrame(video); s.pollErr = 0; return f.timestamp; } catch (e) { s.pollErr++; return null; } finally { f?.close(); }
  }

  function destroyRes(s) {
    s.rv?.destroy(); s.rv = null;
    for (const t of [s.mid, s.ae, s.sh, s.qY, s.qT, s.qM, s.qAB, s.q16A, s.q16B]) t?.destroy();
    dhFree(s);
    hdrFree(s);
    frcFree(s);
    s.xp?.destroy(); s.xp = null;
    znFree(s);
    s.probeTex?.destroy();
  }

  // всё, что осталось у <video> на видеокарте: буферы, текстуры, замеры времени. Без этого каждое выключение допа оставляло ~45 буферов
  function freeAll(s) {
    const kinds = [GPUBuffer, GPUTexture, GPUQuerySet];
    const free = (x) => {
      if (!x || typeof x !== 'object') return;
      if (kinds.some((K) => x instanceof K)) x.destroy();
      else if (Array.isArray(x)) x.forEach(free);
      else if (x.buf) free(x.buf);
    };
    Object.values(s).forEach(free);
    try { s.ctx.unconfigure(); } catch (e) { /* устройства уже нет *∕ }
  }

  // всё, что держит тракт живым: наблюдатель, слушатели <video>, цикл по кадрам, холст, ресурсы видеокарты
  function release(s) {
    if (s.freed) return;
    s.dead = s.freed = true;
    easeTell();
    s.ro.disconnect();
    for (const ev of ['loadeddata', 'seeked', 'resize']) s.video.removeEventListener(ev, vidEvent);
    for (const ev of JUMP_EV) s.video.removeEventListener(ev, jumpEvent);
    s.video.cancelVideoFrameCallback?.(s.vfc);
    cancelAnimationFrame(s.raf);
    cancelAnimationFrame(s.pollId);
    cancelAnimationFrame(s.probeId);
    clearTimeout(s.fadeT);
    s.canvas.remove();
    try { destroyRes(s); freeAll(s); } catch (e) { console.warn('[vx] ресурсы', e); }
  }

  function detach() {
    if (!st) return;
    release(st);
    document.documentElement.classList.remove('vx-on');
    st = null;
  }

  // сбой (шейдер, видеокарта): всё освобождаем и пробуем снова через gpuAgain. st остаётся мёртвым, чтобы tick() не подключал заново сразу
  function fail(e) {
    console.error('[vx]', (e && e.message) || e);
    lastError = String((e && e.message) || e);
    if (st && !st.freed) { release(st); gpuAgain(st, lastError); }
    document.documentElement.classList.remove('vx-on');
    syncUi();
  }

  const JUMP_EV = ['seeking', 'pause', 'emptied'];
  function jumpEvent(e) { if (st) { st.jump = true; if (e.type === 'emptied') { st.fi = 1000 / 24; st.fiLog.length = 0; st.base = 0; st.waitQ = 0; st.relieved = false; st.vh = 0; } } }

  // кадр сменился не по rVFC (перемотка, новый файл, смена размера): карту HDR считаем заново, без сглаживания с прошлым
  function vidEvent() {
    if (st) { easeVideo(st); st.hdrHave = false; st.snap.ring.length = 0; st.frc.have = false; }       // перемотка или новый файл: старый буфер пометок к новому месту не относится
    kick();
  }

  function kick() {
    if (!st || st.raf || st.dead) return;
    st.raf = requestAnimationFrame(() => { if (st) { st.raf = 0; safeRender(false); } });
  }

  function safeRender(newFrame) {
    try { render(newFrame); } catch (e) { fail(e); }
  }

  // soft: холст растворяется в обычном видео и обратно (облегчение), остальное сразу
  const FADE = 200;
  function setVisible(on, soft) {
    if (on === st.vis) return;
    if (on) syncPageFilter();
    st.vis = on;
    const c = st.canvas.style;
    clearTimeout(st.fadeT);
    c.transition = soft ? `opacity ${FADE}ms linear` : 'none';
    if (!soft) { c.opacity = ''; c.visibility = on ? 'visible' : 'hidden'; }
    else if (on) { c.transition = 'none'; c.opacity = '0'; c.visibility = 'visible'; void st.canvas.offsetWidth; c.transition = `opacity ${FADE}ms linear`; c.opacity = '1'; }
    else { c.opacity = '0'; st.fadeT = setTimeout(() => { c.visibility = 'hidden'; }, FADE + 30); }
    document.documentElement.classList.toggle('vx-on', on);
  }

  function mkTex(w, h, format, extra = 0) {
    return gpu.device.createTexture({ size: [w, h], format, usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | extra });
  }

  // Зум «Кадра» растягивает холст за края плеера: при фильме 2,4:1 это четверть кадра и больше. Полноразмерные проходы считают только видимую
  // часть с запасом SEEN_PAD точек (соседи для резкости и масштабирования). Если плеер лишнее не обрезает, считаем всё
  const SEEN_PAD = 8;
  function seenRect(box, pr, clip) {
    if (!clip) return null;
    const x0 = Math.max(0, (pr.left - box.x) / box.w), x1 = Math.min(1, (pr.right - box.x) / box.w);
    const y0 = Math.max(0, (pr.top - box.y) / box.h), y1 = Math.min(1, (pr.bottom - box.y) / box.h);
    if (!(x1 > x0 && y1 > y0) || (x1 - x0) * (y1 - y0) > 0.97) return null;
    return [x0, y0, x1, y1];
  }
  function cutOf(r, w, h) {
    if (!r) return undefined;
    const x = Math.max(0, Math.floor(r[0] * w) - SEEN_PAD), y = Math.max(0, Math.floor(r[1] * h) - SEEN_PAD);
    return [x, y, Math.min(w, Math.ceil(r[2] * w) + SEEN_PAD) - x, Math.min(h, Math.ceil(r[3] * h) + SEEN_PAD) - y];
  }

  const bindOf = (pipe, entries) => gpu.device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: entries.map((resource, binding) => ({ binding, resource })) });

  // Adaptive Sharpen: полноразмерная карта (яркость, граница) и привязки. Создаются при первом проходе Adaptive
  function aeEnsure(s) {
    if (s.ae) return;
    s.ae = mkTex(s.pw, s.ph, 'rg16float');
    s.bgEdge = bindOf(gpu.pipes.aedge, [s.midView]);
    s.bgAdapt = bindOf(gpu.pipes.adapt, [s.midView, s.ae.createView(), { buffer: s.ubP }]);
  }

  // дымка: текстуры 1/4 и привязки. Создаются при первом включении «Убрать дымку» (до этого главный шейдер видит пустышку)
  function dhEnsure(s) {
    const key = s.vw + 'x' + s.vh;
    if (s.dhKey === key) return;
    dhFree(s);
    s.dhKey = key;
    const { device, pipes, sampler } = gpu, bg = bindOf;
    // дымка: (R,G,B,min) → минимум по осям → (Y,Y²,D,Y·D) → размытие → коэффициенты a,b
    s.dhA = mkTex(s.qw, s.qh, 'rgba16float');
    s.dhB = mkTex(s.qw, s.qh, 'r16float');
    s.dhC = mkTex(s.qw, s.qh, 'rgba16float');
    s.dhT = mkTex(s.qw, s.qh, 'rgba16float');
    s.dhM = mkTex(s.qw, s.qh, 'rgba16float');
    s.dhAB = mkTex(s.qw, s.qh, 'rg16float');
    const DH_SIGMA = 5;
    s.bgMinH = bg(pipes.minH, [s.dhA.createView(), { buffer: s.ubMinH }]);
    s.bgMinV = bg(pipes.minV, [s.dhB.createView(), s.qY.createView()]);
    s.bgB4H = bg(pipes.blur4, [sampler, s.dhC.createView(), { buffer: s.ubB4H }]);
    s.bgB4V = bg(pipes.blur4, [sampler, s.dhT.createView(), { buffer: s.ubB4V }]);
    s.bgCoefT = bg(pipes.coefT, [s.dhM.createView()]);
    s.bgHistA = bg(pipes.histA, [s.dhA.createView(), s.dhC.createView(), { buffer: s.dhHist }]);
    s.dhABView = s.dhAB.createView();
    device.queue.writeBuffer(s.ubMinH, 0, new Int32Array([1, 0, 0, 0]));
    device.queue.writeBuffer(s.ubB4H, 0, new Float32Array([1 / s.qw, 0, DH_SIGMA, 0]));
    device.queue.writeBuffer(s.ubB4V, 0, new Float32Array([0, 1 / s.qh, DH_SIGMA, 0]));
  }
  function dhFree(s) {
    for (const t of [s.dhA, s.dhB, s.dhC, s.dhT, s.dhM, s.dhAB]) t?.destroy();
    s.dhA = s.dhB = s.dhC = s.dhT = s.dhM = s.dhAB = s.dhABView = null;
    s.dhKey = '';
  }

  // HDR: карта источников света, свечение, противотень, отладка и пометки. Создаётся по первой карте (HDR или сеть на огне)
  function hdrEnsure(s) {
    const key = s.vw + 'x' + s.vh;
    if (s.hdrKey === key) return;
    hdrFree(s);
    s.hdrKey = key;
    const { device, pipes, sampler } = gpu, bg = bindOf;
    const ub = (size) => device.createBuffer({ size, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST });
    const small = (size, usage) => device.createBuffer({ size, usage });
    Object.assign(s, {
      ubHsrc: ub(16), ubHEma: ub(64), ubHDbg: ub(48), ubHW: [ub(16), ub(16)], ubCs: [ub(16), ub(16)], ubPlan: ub(32), ubHM: [0, 1, 2, 3].map(() => ub(32)), ubHDome: [ub(16), ub(16)],
      ubSnap: ub(16), ubSnapBig: ub(16),
      hpkBuf: small(16, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST),
      cutBuf: small(16, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST),
      rbH: [0, 1].map(() => ({ busy: false, buf: small(16, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST) })),
      dbgBuf: small(256, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC),
      dbgRb: small(256, GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST),
    });
    // HDR-карта: блоки 4×4 (кадр 1/4) → окружение σ ≈ 24 px (кадр 1/16) и открытие по максимуму → контекст со сглаживанием во времени
    s.hdrHave = false;
    s.hH0 = mkTex(s.qw, s.qh, 'rgba16float');       // блок: (средняя, выбитые, яркие, перепады)
    s.hH1 = mkTex(s.qw, s.qh, 'rgba16float');       // блок: (максимум B, доля горячих, огонь)
    s.hHC = mkTex(s.qw, s.qh, 'rgba16float');       // блок: энергия горячих пикселей
    s.hWA = mkTex(s.q16w, s.qh, 'rgba16float');     // размытие по x карты 0 и карты 1
    s.hWB = mkTex(s.q16w, s.qh, 'rgba16float');
    s.hW = mkTex(s.q16w, s.q16h, 'rgba16float');    // окружение (σ ≈ 24 px) карты 0
    s.hW1 = mkTex(s.q16w, s.q16h, 'rgba16float');   // окружение карты 1 (плотность огня)
    s.hMA = mkTex(s.qw, s.qh, 'r16float');
    s.hMB = mkTex(s.qw, s.qh, 'r16float');
    s.hDA = mkTex(s.qw, s.qh, 'r16float');          // купол: расстояние до не яркого блока вдоль x
    s.hD = mkTex(s.qw, s.qh, 'r16float');           // купол: глубина внутри яркого пятна (блоки)
    s.hE = [mkTex(s.qw, s.qh, 'rgba16float'), mkTex(s.qw, s.qh, 'rgba16float')];
    s.hEView = s.hE.map((t) => t.createView());
    s.hS = [mkTex(s.qw, s.qh, 'rgba16float'), mkTex(s.qw, s.qh, 'rgba16float')];   // медленный фон (рост яркости) и средняя яркость блока, по кадрам
    s.hSView = s.hS.map((t) => t.createView());
    s.hGs = mkTex(s.qw, s.qh, 'rgba16float');       // источник свечения (избыточная энергия) и усиление блока в альфе
    s.hGA = mkTex(s.q16w, s.qh, 'rgba16float');
    s.hG = mkTex(s.q16w, s.q16h, 'rgba16float');    // размытое свечение
    s.hGView = s.hG.createView();
    s.hCA = mkTex(s.q16w, s.q16h, 'r16float');     // противотень: поле подъёма вокруг (по x, затем по y)
    s.hCs = [mkTex(s.q16w, s.q16h, 'r16float'), mkTex(s.q16w, s.q16h, 'r16float')];   // по кругу: прошлое поле сглаживается с новым
    s.hCi = 0;
    s.hCViews = s.hCs.map((t) => t.createView());
    device.queue.writeBuffer(s.ubCs[0], 0, new Float32Array([1, 0, 1, 1]));
    device.queue.writeBuffer(s.ubCs[1], 0, new Float32Array([0, 1, 0, 0]));
    s.bgCs = [bg(pipes.csb, [sampler, s.hGView, { buffer: s.ubCs[0] }, s.hCViews[1], { buffer: s.cutBuf }]),
      ...[0, 1].map((i) => bg(pipes.csb, [sampler, s.hCA.createView(), { buffer: s.ubCs[1] }, s.hCViews[1 - i], { buffer: s.cutBuf }]))];
    s.bgHWide = [bg(pipes.hwide2, [sampler, s.hH0.createView(), s.hH1.createView(), { buffer: s.ubHW[0] }]), bg(pipes.hwide2, [sampler, s.hWA.createView(), s.hWB.createView(), { buffer: s.ubHW[1] }])];
    s.bgGlow = [bg(pipes.hwide, [sampler, s.hGs.createView(), { buffer: s.ubHW[0] }]), bg(pipes.hwide, [sampler, s.hGA.createView(), { buffer: s.ubHW[1] }])];
    s.bgHpk = [0, 1].map((i) => bg(pipes.hpk, [s.hGs.createView(), s.hEView[i], { buffer: s.hpkBuf }]));
    device.queue.writeBuffer(s.ubHW[0], 0, new Float32Array([1, 0, 0, 0]));
    device.queue.writeBuffer(s.ubHW[1], 0, new Float32Array([0, 1, 0, 0]));
    // открытие по максимуму B: эрозия (по x, по y) → дилатация (по x, по y); окно ≈ 4–4,5% высоты кадра: пятна меньше него исчезают
    const mr = Math.min(6, Math.max(2, Math.round(s.qh * 0.018)));
    s.bgHM = [bg(pipes.morph, [s.hH1.createView(), { buffer: s.ubHM[0] }]), bg(pipes.morph, [s.hMA.createView(), { buffer: s.ubHM[1] }]),
      bg(pipes.morph, [s.hMB.createView(), { buffer: s.ubHM[2] }]), bg(pipes.morph, [s.hMA.createView(), { buffer: s.ubHM[3] }])];
    // дилатация на 2 блока шире эрозии: у круглых пятен квадратное окно оставляет дуги на крайних точках, их нужно накрыть
    [[1, 0, 0, 0, mr], [0, 1, 0, 0, mr], [1, 0, 1, 0, mr + 2], [0, 1, 1, 0, mr + 2]].forEach(([dx, dy, mode, ch, r], i) =>
      device.queue.writeBuffer(s.ubHM[i], 0, new Int32Array([dx, dy, r, mode, ch, 0, 0, 0])));
    s.hDView = s.hD.createView();
    s.bgHDome = [bg(pipes.hdome, [s.hH0.createView(), { buffer: s.ubHDome[0] }]), bg(pipes.hdome, [s.hDA.createView(), { buffer: s.ubHDome[1] }])];
    device.queue.writeBuffer(s.ubHDome[0], 0, new Int32Array([0, 32, 0, 0]));
    device.queue.writeBuffer(s.ubHDome[1], 0, new Int32Array([1, 32, 0, 0]));
    s.bgHcm = [0, 1].map((i) => bg(pipes.hcm, [sampler, s.hH0.createView(), s.hW.createView(), s.hMB.createView(), s.hH1.createView(), s.hW1.createView(), s.hHC.createView(), s.hEView[i], { buffer: s.ubHEma }, s.hSView[i], s.hDView, { buffer: s.cutBuf }]));
    s.planN = Math.ceil(s.qw / 16) * Math.ceil(s.qh / 16);
    s.planBuf = device.createBuffer({ size: 16 + s.planN * PLAN_SLOTS * 4, usage: GPUBufferUsage.STORAGE });
    s.hdrReset = true;                                // кольцо рисунков пустое
    s.bgHcut = [0, 1].map((i) => bg(pipes.hcut, [s.hH0.createView(), s.hSView[i], { buffer: s.cutBuf }, { buffer: s.planBuf }, { buffer: s.ubPlan }]));
    s.bgHplan = bg(pipes.hplan, [{ buffer: s.cutBuf }, { buffer: s.planBuf }, { buffer: s.ubPlan }]);
    device.queue.writeBuffer(s.ubHsrc, 0, new Float32Array([s.vw / s.qw, s.vh / s.qh, 0.84, 0]));
  }
  // пока дымку не включали, в привязке 4 главного шейдера пустышка 1×1 (он читает её только при dhOmega > 0)
  const dhNone = () => (gpu.noDh ||= mkTex(1, 1, 'rg16float').createView());
  const HDR_RES = ['hH0', 'hH1', 'hHC', 'hWA', 'hWB', 'hW', 'hW1', 'hMA', 'hMB', 'hDA', 'hD', 'hGs', 'hGA', 'hG', 'hCA', 'hCs', 'hE', 'hS', 'planBuf', 'ubHsrc', 'ubHEma', 'ubHDbg', 'ubHW', 'ubCs',
    'ubPlan', 'ubHM', 'ubHDome', 'ubSnap', 'ubSnapBig', 'hpkBuf', 'cutBuf', 'rbH', 'dbgBuf', 'dbgRb', 'dbgRbM'];
  function hdrFree(s) {
    snapFree(s);
    const free = (x) => { if (Array.isArray(x)) x.forEach(free); else if (x?.buf) x.buf.destroy(); else x?.destroy?.(); };
    for (const k of HDR_RES) { free(s[k]); s[k] = null; }
    s.hEView = s.hSView = s.hGView = s.hCViews = s.hDView = null;
    s.hdrKey = ''; s.hdrHave = false; s.hCOn = false;
  }

  // где реально нарисован кадр внутри <video> (object-fit: contain)
  function layout() {
    const { video: v, canvas } = st;
    const pr = v.parentElement.getBoundingClientRect();
    const vr = v.getBoundingClientRect();
    const ar = v.videoWidth / v.videoHeight;
    let x = vr.left - pr.left, y = vr.top - pr.top, w = vr.width, h = vr.height;
    if (w / h > ar) { const nw = h * ar; x += (w - nw) / 2; w = nw; }
    else { const nh = w / ar; y += (h - nh) / 2; h = nh; }

    const dpr = window.devicePixelRatio || 1;
    let ow = Math.max(1, Math.round(w * dpr)), oh = Math.max(1, Math.round(h * dpr));
    let fw = 0, fh = 0;
    if (S.snap) {
      // холст ровно по пикселям экрана, браузер его не пересэмплирует. Где браузер рисует сам <video> (измерено снимками при
      // масштабе 1 / 1,5 / 2, с зумом и без): место и размер картинки внутри рамки округлены до целых точек ДО зума, потом
      // зум, и ещё раз округляется начало. Размер после зума дробный: холст берёт целый, а долю пикселя добирает итоговый проход
      const zoom = (r, o) => { const k = o ? r / o : 1; return (Math.abs(k - 1) < 0.002 ? 1 : k) / dpr; };
      const zx = zoom(vr.width, v.offsetWidth), zy = zoom(vr.height, v.offsetHeight);
      const rn = (n) => Math.floor(n + 0.5 + 1e-3);
      const ax = rn((vr.left + rn((x + pr.left - vr.left) / zx) * zx) * dpr), ay = rn((vr.top + rn((y + pr.top - vr.top) / zy) * zy) * dpr);
      fw = rn(w / zx) * zx * dpr; fh = rn(h / zy) * zy * dpr;
      ow = Math.max(1, Math.round(fw)); oh = Math.max(1, Math.round(fh));
      x = ax / dpr - pr.left; y = ay / dpr - pr.top; w = ow / dpr; h = oh / dpr;
    }
    // при обработке в размере экрана (видео больше экрана) итоговый проход идёт 1:1: второй раз не пересэмплируем
    const one = ow < v.videoWidth || oh < v.videoHeight;
    st.fitX = fw && !one ? ow / fw - 1 : 0; st.fitY = fh && !one ? oh / fh - 1 : 0;
    const key = [x, y, w, h].map((n) => Math.round(n * 64)).join();
    if (key !== st.cssKey) {
      st.cssKey = key;
      Object.assign(canvas.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' });
    }
    const clip = getComputedStyle(v.parentElement).overflow;
    st.seen = seenRect({ x: x + pr.left, y: y + pr.top, w, h }, pr, /hidden|clip/.test(clip));
    st.needW = ow; st.baseW = Math.min(pr.width, pr.height * ar) * dpr;   // для надписи в панели: ширина кадра на экране до потолка и без увеличения
    if (ow > MAX_OUT_W) { oh = Math.round(oh * MAX_OUT_W / ow); ow = MAX_OUT_W; }
    const { device, pipes, sampler } = gpu;
    const bg = (pipe, entries) => device.createBindGroup({
      layout: pipe.getBindGroupLayout(0),
      entries: entries.map((resource, binding) => ({ binding, resource })),
    });

    if (ow !== st.outW || oh !== st.outH) {
      st.outW = ow; st.outH = oh;
      if (!st.trial) resetEase(st);                // другой размер холста: прошлое облегчение уже не показатель (в репетиции холст просто догоняет размер)
      canvas.width = ow; canvas.height = oh;
    }

    // разрешение обработки: родное разрешение видео; если экран меньше видео, то размер экрана (дальше только 1:1)
    const [pw, ph] = one ? [ow, oh] : [v.videoWidth, v.videoHeight];
    if (pw !== st.pw || ph !== st.ph) {
      st.pw = pw; st.ph = ph;
      for (const t of [st.mid, st.ae, st.sh]) t?.destroy();
      st.ae = null;
      st.mid = mkTex(pw, ph, 'rgba16float', GPUTextureUsage.COPY_SRC);    // результат главного шейдера (в альфе маска кожи)
      st.sh = mkTex(pw, ph, 'rgba16float', GPUTextureUsage.COPY_SRC);     // после резкости
      st.midView = st.mid.createView();
      st.shView = st.sh.createView();
      st.bgRcas = bg(pipes.rcas, [st.midView, { buffer: st.ubP }]);
    }

    if (v.videoWidth !== st.vw || v.videoHeight !== st.vh) {
      st.vw = v.videoWidth; st.vh = v.videoHeight;
      st.qw = Math.max(1, Math.round(st.vw / 4)); st.qh = Math.max(1, Math.round(st.vh / 4));
      for (const t of [st.qY, st.qT, st.qM, st.qAB, st.q16A, st.q16B]) t?.destroy();
      dhFree(st);
      hdrFree(st);
      st.qY = mkTex(st.qw, st.qh, 'rg16float');
      // основа guided filter размыта на σ ≥ 3 точек кадра 1/4: у 4K её хватает на сетке 1/8, это вчетверо дешевле (радиус в точках видео тот же)
      const gk = st.vw > 2600 ? 2 : 1, gw = Math.ceil(st.qw / gk), gh = Math.ceil(st.qh / gk);
      st.qT = mkTex(gw, gh, 'rg16float');
      st.qM = mkTex(gw, gh, 'rg16float');
      st.qAB = mkTex(gw, gh, 'rg16float');
      st.bgBlurH1 = bg(pipes.blur, [sampler, st.qY.createView(), { buffer: st.ubBlurH }]);
      st.bgBlurV = bg(pipes.blur, [sampler, st.qT.createView(), { buffer: st.ubBlurV }]);
      st.bgCoef = bg(pipes.coef, [st.qM.createView(), { buffer: st.ubCoef }]);
      st.bgBlurH2 = bg(pipes.blur, [sampler, st.qAB.createView(), { buffer: st.ubBlurH }]);
      st.bgHist = bg(pipes.hist, [st.qY.createView(), { buffer: st.hist }]);
      st.qMView = st.qM.createView();

      // «Объём»: кадр 1/16 и его размытие
      st.q16w = Math.max(1, Math.ceil(st.qw / 4)); st.q16h = Math.max(1, Math.ceil(st.qh / 4));
      st.q16A = mkTex(st.q16w, st.q16h, 'rg16float');
      st.q16B = mkTex(st.q16w, st.q16h, 'rg16float');
      st.bgDown2 = bg(pipes.down2, [sampler, st.qY.createView(), { buffer: st.ubDown2 }]);
      st.bgB16H = bg(pipes.blur, [sampler, st.q16A.createView(), { buffer: st.ubB16H }]);
      st.bgB16V = bg(pipes.blur, [sampler, st.q16B.createView(), { buffer: st.ubB16V }]);
      st.q16View = st.q16A.createView();
      device.queue.writeBuffer(st.ubDown2, 0, new Float32Array([1 / st.qw, 1 / st.qh, 0, 0]));
      device.queue.writeBuffer(st.ubB16H, 0, new Float32Array([1 / st.q16w, 0, 2.5, 0]));
      device.queue.writeBuffer(st.ubB16V, 0, new Float32Array([0, 1 / st.q16h, 2.5, 0]));

      device.queue.writeBuffer(st.ubDown, 0, new Float32Array([1 / st.vw, 1 / st.vh, 0, 0]));
      device.queue.writeBuffer(st.ubCoef, 0, new Float32Array([GUIDED_EPS, 0, 0, 0]));
    }
  }

  // ---- «Эксперименты»: ресурсы и проходы ------------------------------------------------------------------------------------------
  // процедурная грязь линзы (один раз): пятна, мазки, пыль, капли; r8unorm 256×128, без внешних файлов
  function makeDirt(W, H) {
    let seed = 20261218;
    const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296);
    const a = new Float32Array(W * H);
    const blob = (cx, cy, r, v) => {
      const x0 = Math.max(0, Math.floor(cx - r)), x1 = Math.min(W - 1, Math.ceil(cx + r)), y0 = Math.max(0, Math.floor(cy - r)), y1 = Math.min(H - 1, Math.ceil(cy + r));
      for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
        const d = Math.hypot(x - cx, y - cy) / r;
        if (d < 1) { const f = 1 - d * d; a[y * W + x] += v * f * f; }
      }
    };
    for (let i = 0; i < 70; i++) blob(rnd() * W, rnd() * H, 3 + rnd() * 13, 0.25 + rnd() * 0.6);                  // пятна
    for (let i = 0; i < 16; i++) {                                                                               // мазки
      const x = rnd() * W, y = rnd() * H, ang = rnd() * 6.283, len = 20 + rnd() * 50;
      for (let s = 0; s < len; s++) blob(x + Math.cos(ang) * s, y + Math.sin(ang) * s * 0.6, 2 + rnd() * 1.5, 0.09);
    }
    for (let i = 0; i < 420; i++) blob(rnd() * W, rnd() * H, 0.8 + rnd() * 1.4, 0.5 + rnd() * 0.5);               // пыль
    for (let i = 0; i < 14; i++) {                                                                               // капли: яркое кольцо
      const cx = rnd() * W, cy = rnd() * H, r = 4 + rnd() * 8;
      for (let y = Math.max(0, Math.floor(cy - r - 2)); y <= Math.min(H - 1, Math.ceil(cy + r + 2)); y++) for (let x = Math.max(0, Math.floor(cx - r - 2)); x <= Math.min(W - 1, Math.ceil(cx + r + 2)); x++) {
        const d = Math.abs(Math.hypot(x - cx, y - cy) / r - 1);
        if (d < 0.22) a[y * W + x] += 0.55 * (1 - d / 0.22);
      }
    }
    const u = new Uint8Array(W * H);
    for (let i = 0; i < u.length; i++) u[i] = Math.round(Math.min(1, a[i]) * 255);
    return u;
  }

  // текстуры, группы привязок и буферы «Экспериментов» (создаются при первом включении; при смене размера кадра пересоздаются)
  function xpEnsure(s) {
    const { device, sampler } = gpu;
    const key = s.qw + 'x' + s.qh;
    if (s.xp && s.xp.key === key && s.xp.h0 === s.hH0) return s.xp;
    s.xp?.destroy();
    const pp = gpu.xpPipes();
    const x = { key, h0: s.hH0, tex: [], buf: [], active: false, agI: 0, smI: 0 };
    const c2 = (n, k) => Math.max(1, Math.ceil(n / k));
    const T = (w, h, f) => { const t = mkTex(Math.max(1, w), Math.max(1, h), f || 'rgba16float'); x.tex.push(t); return t; };
    const qw = s.qw, qh = s.qh;
    x.xF = T(qw, qh); x.xS = T(qw, qh); x.xE = T(qw, qh);
    x.bl = [2, 4, 8, 16].map((k) => T(c2(qw, k), c2(qh, k)));
    x.u3 = T(c2(qw, 8), c2(qh, 8)); x.u2 = T(c2(qw, 4), c2(qh, 4)); x.u1 = T(c2(qw, 2), c2(qh, 2));
    x.e1 = T(c2(qw, 2), c2(qh, 2)); x.e2 = T(c2(qw, 4), c2(qh, 4));
    x.xK = T(qw, qh); x.xV = T(qw, qh);
    x.sk = mkTex(qw, qh, 'rgba16float', GPUTextureUsage.STORAGE_BINDING); x.tex.push(x.sk);   // слой полос (линейный свет)
    x.skOk = qw <= 1024;
    x.ag = [T(qw, qh), T(qw, qh)];
    x.sm = [T(18, 1), T(18, 1)];
    x.xr = T(c2(qw, 2), c2(qh, 2));
    x.xC = T(qw, qh);
    x.xCView = x.xC.createView();
    const B = (size, usage) => { const b = device.createBuffer({ size, usage }); x.buf.push(b); return b; };
    x.ubU = B(48, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);
    x.ubL = B(32, GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST);   // веса уровней полос f_0..f_6
    x.cells = B(256, GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST);
    x.dirt = device.createTexture({ size: [256, 128], format: 'r8unorm', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST });
    x.tex.push(x.dirt);
    device.queue.writeTexture({ texture: x.dirt }, makeDirt(256, 128), { bytesPerRow: 256 }, [256, 128]);
    const V = (t) => t.createView();
    const bg = (pipe, entries) => device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: entries.map((resource, binding) => ({ binding, resource })) });
    x.bgSrc = [0, 1].map((i) => bg(pp.src, [V(s.hE[i]), V(s.hHC), V(s.hH1), V(s.hH0), V(s.hW)]));
    x.bgDown = [[x.xF, x.bl[0]], [x.bl[0], x.bl[1]], [x.bl[1], x.bl[2]], [x.bl[2], x.bl[3]]].map(([a]) => bg(pp.down, [sampler, V(a)]));
    x.bgUp = [[x.bl[3], x.bl[2]], [x.u3, x.bl[1]], [x.u2, x.bl[0]]].map(([a, b]) => bg(pp.up, [sampler, V(a), V(b)]));
    x.bgRDown = [x.xE, x.e1].map((a) => bg(pp.down, [sampler, V(a)]));
    x.bgKs = [0, 1].map((i) => bg(pp.ks, [V(s.hE[i]), V(s.hHC), V(s.hH1), V(s.hH0)]));
    x.bgKv = bg(pp.kv, [V(x.xK)]);
    x.bgSk = bg(pp.sk, [V(x.xV), V(x.sk), { buffer: x.ubL }]);
    x.bgAg = [0, 1].map((i) => bg(pp.ag, [V(x.xS), V(x.ag[i]), { buffer: x.ubU }]));
    x.bgPt = bg(pp.pt, [V(x.xE), { buffer: x.cells }]);
    x.bgSm = [0, 1].map((i) => bg(pp.sm, [{ buffer: x.cells }, V(x.sm[i]), { buffer: x.ubU }]));
    x.bgRay = [0, 1].map((i) => bg(pp.ray, [sampler, V(x.e2), V(s.hH0), V(x.sm[i]), { buffer: x.ubU }]));
    x.bgComp = [0, 1].map((i) => bg(pp.comp, [sampler, V(x.u1), V(x.u2), V(x.dirt), V(x.sk), V(x.ag[i]), V(x.xS), V(x.xr), { buffer: x.ubU }, V(s.hW)]));
    x.destroy = () => { for (const t of x.tex) t.destroy(); for (const b of x.buf) b.destroy(); };
    s.xp = x;
    return x;
  }

  // веса уровней горизонтальной пирамиды полос f_k (k = 0..6; f_0 = 0: само ядро в слой не добавляем): степенной хвост f_k = 2^(k(1−q)), q = 1,25 (чуть круче 1/d),
  // «Длина» двигает мягкий срез по уровням (от ~3 до ~7 уровней; уровень 6 ≈ ±64 блока кадра 1/4); срез плавный, без обрыва ядра
  function xsWeights(L) {
    const kL = 2.6 + 4.2 * L / 100;
    const f = [0];
    for (let k = 1; k <= 6; k++) f.push(Math.pow(2, k * (1 - 1.0)) * (1 - smooth(kL - 1.4, kL + 0.9, k)));
    return f;
  }

  // проходы источников и обработки на каждый новый кадр карты (после FS_HCM); f = какие эффекты включены
  function xpSources(enc, s, x, f, hI) {
    const pp = gpu.xpPipes();
    pass(enc, pp.src, x.bgSrc[hI], [x.xF, x.xS, x.xE]);
    if (f.bloom) {
      const dn = [x.bl[0], x.bl[1], x.bl[2], x.bl[3]];
      for (let i = 0; i < 4; i++) pass(enc, pp.down, x.bgDown[i], dn[i]);
      pass(enc, pp.up, x.bgUp[0], x.u3);
      pass(enc, pp.up, x.bgUp[1], x.u2);
      pass(enc, pp.up, x.bgUp[2], x.u1);
    }
    if (f.streak) {
      pass(enc, pp.ks, x.bgKs[hI], x.xK);
      pass(enc, pp.kv, x.bgKv, x.xV);
      if (x.skOk) {
        const cp = enc.beginComputePass();
        cp.setPipeline(pp.sk);
        cp.setBindGroup(0, x.bgSk);
        cp.dispatchWorkgroups(1, s.qh);
        cp.end();
      }
    }
    if (f.after) { pass(enc, pp.ag, x.bgAg[x.agI], x.ag[1 - x.agI]); x.agI = 1 - x.agI; }
    if (f.rays) {
      pass(enc, pp.down, x.bgRDown[0], x.e1);
      pass(enc, pp.down, x.bgRDown[1], x.e2);
      enc.clearBuffer(x.cells);
      const cp = enc.beginComputePass();
      cp.setPipeline(pp.pt);
      cp.setBindGroup(0, x.bgPt);
      cp.dispatchWorkgroups(Math.ceil(s.qw / 16), Math.ceil(s.qh / 16));
      cp.end();
      pass(enc, pp.sm, x.bgSm[x.smI], x.sm[1 - x.smI]);
      x.smI = 1 - x.smI;
      pass(enc, pp.ray, x.bgRay[x.smI], x.xr);
    }
  }

  // cut = [x, y, w, h]: рисовать только эту часть цели (видимую на экране, см. seenRect)
  function pass(enc, pipe, bg, target, ts, cut) {
    const desc = { colorAttachments: [].concat(target).map((t) => ({ view: t.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] })) };
    if (ts) desc.timestampWrites = ts;
    const p = enc.beginRenderPass(desc);
    p.setPipeline(pipe);
    p.setBindGroup(0, bg);
    if (cut) p.setScissorRect(...cut);
    p.draw(3);
    p.end();
  }

  // итоговые параметры шейдера = ползунки × автоподстройка
  function params() {
    const A = S.auto ? st.A : MANUAL;
    return {
      detail: S.detail / 100 * 1.5 * A.detailMul,
      shadowK: S.shadows / 100 * A.shadowMul,
      blackPt: S.auto ? A.blackPt * Math.min(1, S.detail / 40) : 0,
      sharp: S.sharp / 100 * A.sharpMul,
      debandThr: S.deband ? 0.010 * A.debandMul : 0,
      grain: S.grain / 100 * 0.08,
      chromaK: S.chroma ? S.chromaK / 100 : 0,
      vibr: S.vibr ? S.vibrance / 100 * 0.8 : 0,
      fine: S.fineOn && !st.eased.includes('fine') ? S.fine / 100 : 0,
      coarse: S.ml ? S.volume / 100 * 0.8 : 0,
      bgamma: S.tone ? S.bgamma / 100 : 0,
      bcontrast: S.tone ? S.bcontrast / 100 : 0,
      bsat: S.tone ? S.bsat / 100 : 0,
      scaler: scalerNow(),
      scalerK: scalerNow() ? S.scalerK / 100 : 0,
    };
  }

  // увеличивать нечего (видео не меньше экрана) — способ не действует; до первого кадра размер холста ещё не известен
  const scalerNow = () => (!st || !st.outW || st.outW > st.vw ? S.scaler | 0 : 0);
  // RAVU считается на кадр видео, а при плавности и отладке зон итоговый проход рисует другое: тогда и при нехватке мощности Lanczos
  const effScaler = (other) => (scalerNow() === 4 && (other || st.eased.includes('scaler')) ? 2 : scalerNow());

  // «всё по нулям»: ни один эффект не меняет картинку, база тоже нейтральна
  function isNeutral(P, dhOn) {
    const fx = P.detail <= 0 && P.shadowK <= 0 && P.blackPt <= 0 && P.vibr <= 0 && P.fine <= 0 && P.coarse <= 0 && P.sharp <= 0 && !dhOn;
    const base = P.scaler === 0 && P.bgamma === 0 && P.bcontrast === 0 && P.bsat === 0;
    return { fx, pass: fx && base && P.grain <= 0 && P.debandThr <= 0 && P.chromaK <= 0 };
  }

  // ---- HDR -------------------------------------------------------------------------------------------------------
  // Расширенный диапазон нужен экрану с HDR (matchMedia dynamic-range: high). На обычном экране раздел выключен и холст остаётся прежним.
  // Холст: rgba16float + toneMapping extended; значения выше 1.0 = ярче диффузного белого (sRGB-кодирование, как у обычного холста).
  const hdrMq = window.matchMedia ? matchMedia('(dynamic-range: high)') : null;
  if (hdrMq) LIFE.listen(hdrMq, 'change', () => { syncUi(); kick(); });
  let hdrBad = '';                      // браузер не принял extended: до перезагрузки страницы HDR не включаем
  const hdrAvail = () => !!(S.hdrForce || (hdrMq && hdrMq.matches));
  const hdrWant = () => S.hdr && (S.hdrStr > 0 || S.hdrFire > 0) && !hdrBad && hdrAvail();
  const hdrCeil = () => Math.min(4, Math.max(1.5, S.hdrCeil / 10));
  // ползунок → сила подъёма: 60% уже ≈ 0,9 от полного подъёма, 100% = полный (источники подходят к потолку, roll-off только у него)
  const hdrCurve = (pct) => 1 - Math.pow(1 - Math.min(1, Math.max(0, pct / 100)), 2.5);
  // «верхняя яркость» относительна сцене: в тёмной сцене (ночной взрыв, выстрел в темноте) порог ниже (но не ниже 0,5: шум и тусклое не трогаем),
  // в обычной и светлой 0,84, как раньше. Ключ T = средняя яркость кадра (гистограмма по центру, медленно вверх, быстрее вниз).
  // Этот порог только для огня и вспышки (их выбирает цвет или рост яркости). Блики (небольшие источники) отдельно требуют ≥ 0,84 (HDR_LOS):
  // отсвет на ткани и листва в тёмной сцене не поднимаются
  const hdrLo = (T) => 0.50 + 0.34 * smooth(0.06, 0.32, T);
  const HDR_LOS = 0.84;                 // «блик» (небольшой яркий источник): только близко к белому, в тёмной сцене порог не снижается (отсвет на ткани, листва)
  const HDR_TAU_SLOW = [1500, 300, 120, 800];   // мс «вспышки»: медленный фон (вверх, вниз), быстрый фон (для скачка), память скачка
  const PLAN_SLOTS = 20, PLAN_STEP = 30, PLAN_BACK = 540;   // смена плана наплывом: рисунков в кольце, не чаще (мс), с каким по давности сравнивать (мс)

  // переключает формат холста; возвращает, включён ли HDR на самом деле
  // keep: переключение «HDR по требованию» (карта источников считается и дальше), состояние вспышки не сбрасывается
  function cfgCanvas(s, hdr, keep) {
    if (s.hdrCfg === hdr) return hdr;
    const { device, format } = gpu;
    if (hdr) {
      s.ctx.configure({ device, format: 'rgba16float', alphaMode: 'opaque', toneMapping: { mode: 'extended' } });
      const cfg = s.ctx.getConfiguration?.();
      if (cfg && (!cfg.toneMapping || cfg.toneMapping.mode !== 'extended')) {
        hdrBad = 'браузер не поддерживает extended-диапазон холста';
        s.ctx.configure({ device, format, alphaMode: 'opaque' });
        s.hdrCfg = false;
        syncUi();
        return false;
      }
    } else {
      s.ctx.configure({ device, format, alphaMode: 'opaque' });
    }
    s.hdrCfg = hdr;
    if (!keep) s.hdrHave = false;
    return hdr;
  }

  // CSS-фильтр, который страница или другой скрипт накладывает на <video> (например, «Резкость видео»: url(#…) contrast(…)).
  // importExternalTexture его не видит, поэтому раньше с включённым ✦ картинка теряла эти фильтры. Читаем вычисленный фильтр
  // у <video> (на миг сняв наше vx-on, которое его обнуляет) и вешаем тот же фильтр на холст.
  let pfKey = '';
  function syncPageFilter() {
    if (!st) return;
    const root = document.documentElement;
    let f = '';
    if (S.pf) {
      const had = root.classList.contains('vx-on');
      if (had) root.classList.remove('vx-on');
      f = getComputedStyle(st.video).filter;
      if (had) root.classList.add('vx-on');
      if (f === 'none') f = '';
    }
    if (f !== st.pageFilter) { st.pageFilter = f; st.canvas.style.filter = f; }
    pfKey = root.className.replace(/\bvx-on\b/, '').trim();
  }
  new LIFE.MutationObserver(() => {
    const k = document.documentElement.className.replace(/\bvx-on\b/, '').trim();
    if (k !== pfKey) syncPageFilter();
  }).observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });

  // ---- авто-облегчение -------------------------------------------------------------------------------------------
  // Шаги по порядку; шаг применяется, только если эта возможность сейчас включена. Настройки не меняются: список шагов живёт в st.eased.
  // Третий элемент: подпись в панели и в журнале. Четвёртый: шаг виден глазом, поэтому нужен только при отставании холста (lagging), а не
  // при паре потерянных кадров. Пятый: своя доля опоздавших кадров (без HDR на 25–30 % фильм ещё идёт ровно, холст убираем только с 40 %).
  const EASE_STEPS = [
    ['scaler', () => scalerNow() === 4, 'увеличение проще'],          // на глаз заметно меньше всего остального
    ['nnUL', () => nnWanted() && S.nnUL, 'нейро-режимы: Мощный → обычные'],
    ['nn', () => nnWanted(), 'без нейро-режимов'],
    ['adaptive', () => S.sharpMode === 1, 'Adaptive → RCAS'],
    ['fine', () => S.fineOn && S.fine > 0, 'без Фактуры'],
    ['dehaze', () => !!S.dehazeOn, 'без дымки'],
    ['smooth', () => frcPlan(st) > 0, 'без плавности', true],
    ['hdr', () => hdrWant(), 'без HDR', true],
    ['canvas', () => !S.split, 'без обработки, исходное видео', true, 0.4],
  ];
  const easeText = (s) => EASE_STEPS.filter(([k]) => s.eased.includes(k)).map(([, , t]) => t).join(', ');
  const EASE_COOLDOWN = 4000;       // мс между шагами: чтобы увидеть эффект предыдущего
  const DROP_WINDOW = 5000;         // мс, окно подсчёта потерянных кадров
  const DROP_LIMIT = 3;             // столько потерянных кадров за окно считается «просадками»
  const GPU_SHARE = 0.7;            // доля интервала кадра видео, выше которой GPU считается перегруженным
  // Отставание холста: время от отправки кадра до готовности на видеокарте. Без посторонней нагрузки 9 мс, худшее 28 мс (M4, полный экран);
  // при ней четверть кадров и больше приходит позже своего срока, хотя сам <video> кадров почти не теряет.
  const LAG_WINDOW = 2500, LAG_MIN = 30;                     // мс и число кадров для вывода; при показе реже 12 к/с хватает полного по времени окна
  const HEAVY_MS = 1500, HEAVY_SHARE = 0.6;                  // тяжёлая просадка: столько мс большинство кадров опаздывает в полтора срока и больше
  const LAG_SHARE = 0.25;                                    // столько опоздавших кадров = холст не успевает
  const CALM_SHARE = 0.15, CALM_MIN = 10;                    // не больше стольких медленных кадров = спокойно
  const lagLimit = (s) => Math.max(s.fi, 30);                // при 60 к/с один кадр в очереди ещё не опоздание
  // Спокойно = как обычно на этой машине и этом видео: s.base, 90-й процентиль задержки до облегчения. 4K на M4: в покое 18–25 мс, под чужими
  // заданиями по 30 мс 130–240. Без холста меряем крошечной пробой, у неё в покое 2 мс
  const calmLimit = (s) => (s.eased.includes('canvas') ? 10 : Math.min(lagLimit(s), Math.max(s.base * 1.3, lagLimit(s) * 0.7)));
  const BACK_HOLD = 30000, BACK_HOLD_MAX = 120000;           // мс спокойствия перед возвратом одного шага; повторная просадка удваивает
  const BACK_FORGET = 300000;                                // столько без просадок после возврата: ожидание снова самое короткое
  const TRIAL_MS = 1500, BACK_WATCH = 10000;                 // репетиция возврата холста; сразу после возврата следим строже
  const EASE = { hold: BACK_HOLD, backT: -1e9, last: '' };   // общее для всех видео на странице
  const HDR_TAU_UP = 4, HDR_TAU_DOWN = 150;   // мс: карта HDR растёт мгновенно (дульная вспышка 1–3 кадра успевает), спадает за ~150 мс (без мерцания)
  const HDR_GLOW_K = 3;                       // «Свечение» 100% = избыточная энергия источника × 3 после размытия
  const droppedOf = (s) => s.video.getVideoPlaybackQuality?.().droppedVideoFrames || 0;

  function quiet(s) { const now = performance.now(); s.quietUntil = now + 2500; s.dropLog.length = 0; s.lagLog.length = 0; s.calmT = now + 2500; s.hdrReset = true; s.znReset = true; if (s.trial) s.trial = now; }
  function easeFresh(s, now) { s.easeT = s.calmT = now; s.msHist = []; s.dropLog.length = 0; s.lagLog.length = 0; easeTell(); }
  // ---- договор с «Авто» Плеера: сначала уходим с 4K, потом снимаем видимое ----------------------------------------
  const QUALITY_WAIT = 15000;       // столько ждём эффекта от 1080p, прежде чем снимать видимое
  const easeQ = () => UW.__uniplayer?.quality;      // у старого Плеера его нет: всё как без договора
  // true / false = слежу за нагрузкой, снято / не снято; null = не слежу, за потерями на 4K смотрит сам Плеер
  function easeTell() {
    const Q = easeQ();
    if (!Q?.busy) return;
    const s = st, v = !S.on || !S.autoEase || !s || s.dead ? null : s.eased.length > 0 || !!s.trial;
    if (EASE.toldQ === Q && EASE.told === v) return;
    EASE.toldQ = Q; EASE.told = v;
    try { Q.busy('картинка', v); } catch (e) { /* ошибка Плеера не должна ронять обработку *∕ }
  }
  // Плеер ушёл с 4K по нашей просьбе и высота кадра сменилась: ждать больше нечего, а обычная задержка на 4K и 1080p разная
  function easeVideo(s) {
    const h = s.video.videoHeight;
    if (!h) return;
    if (s.relieved && s.vh && h !== s.vh) { s.relieved = false; s.waitQ = 0; quiet(s); s.base = 0; s.baseT = 0; }
    s.vh = h;
  }
  function resetEase(s) { if (s.eased.includes('hdr') || s.eased.includes('canvas')) hdrAgain(s); s.eased = []; s.trial = 0; easeFresh(s, performance.now()); }
  // потерянные кадры за окно. Пополняем и подрезаем на каждом кадре фильма, с холстом и без: иначе после снятия холста окно не стареет
  // и три потерянных кадра не пускают обработку назад до перемотки
  function dropSeen(s, now) {
    s.dropLog.push([now, droppedOf(s)]);
    while (s.dropLog.length > 1 && now - s.dropLog[0][0] > DROP_WINDOW) s.dropLog.shift();
  }
  // мешают ли потери вернуть шаг. HDR, холст и плавность снимаются только по отставанию, поэтому редкие потери самого видео им не помеха:
  // считаем с десятой доли кадров
  const lossy = (s) => { const x = EASE_STEPS.find((y) => y[0] === s.eased[s.eased.length - 1]); return droppedRecent(s) >= (x && x[3] ? Math.max(DROP_LIMIT, DROP_WINDOW / s.fi / 10) : DROP_LIMIT); };
  const droppedRecent = (s) => (s.dropLog.length ? droppedOf(s) - s.dropLog[0][1] : 0);
  // карта источников стояла: начинаем её заново и не отдыхаем, пока не увидим кадр
  function hdrAgain(s) { s.hdrReset = true; s.hdrHave = false; s.hIdle = false; s.hSeen = performance.now(); }

  const easeNote = (what, data) => { try { UW.__uniplayer?.journal?.add('картинка', what, data); } catch (e) { /* журнал не обязателен *∕ } };

  // готов очередной кадр (или проба, пока холст убран): lag = от отправки до готовности
  function lagSeen(cur, lag) {
    if (cur.dead || cur.video.paused || cur.video.seeking || document.hidden) return;
    const now = performance.now();
    if (now < cur.quietUntil) return;
    cur.lagLog.push([now, lag]);
    const dt = Math.min(200, now - (cur.lagLog.length > 1 ? cur.lagLog[cur.lagLog.length - 2][0] : now));
    while (now - cur.lagLog[0][0] > LAG_WINDOW) cur.lagLog.shift();
    dropSeen(cur, now);
    if (cur.trial) { checkTrial(cur, now); return; }
    learnBase(cur, now);
    checkEase(cur);
    easeBack(cur, now, dt);
  }
  // обычная задержка этой машины на этом видео: учимся, пока ничего не снято и кадры успевают
  function learnBase(s, now) {
    if (s.eased.length || s.lagLog.length < LAG_MIN || now - s.baseT < 1000 || lagShare(s, lagLimit(s)) > 0.1) return;
    s.baseT = now;
    const l = s.lagLog.map((x) => x[1]).sort((a, b) => a - b), p = l[Math.floor(l.length * 0.9)];
    s.base = s.base ? s.base * 0.9 + p * 0.1 : p;
  }
  // интервал кадров видео. Под нагрузкой кадры пропускаются и шаг времени кратно больше: так не учимся. Реже кадры и правда идут,
  // только если шаг долго один и тот же и потерянных кадров нет
  function learnFi(s, ms) {
    if (ms < s.fi * 1.5) { s.fi += (ms - s.fi) * 0.1; s.fiLog.length = 0; return; }
    const d = droppedOf(s);
    if (s.fiLog.length && (d !== s.fiDrop || Math.abs(ms - s.fiLog[0]) > ms * 0.05)) s.fiLog.length = 0;
    s.fiDrop = d;
    if (s.fiLog.push(ms) >= 24) { s.fi = ms; s.fiLog.length = 0; }
  }
  const lagShare = (s, lim) => s.lagLog.reduce((n, [, l]) => n + (l > lim ? 1 : 0), 0) / Math.max(1, s.lagLog.length);

  // холст убран облегчением: сколько ждёт видеокарта, узнаём крошечной работой раз в 2 кадра
  function easeProbe(cur) {
    if (!gpu || ++cur.probeN % 2) return;
    const { device } = gpu;
    cur.probeTex ||= mkTex(8, 8, 'rgba8unorm');
    const enc = device.createCommandEncoder();
    enc.beginRenderPass({ colorAttachments: [{ view: cur.probeTex.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] }).end();
    const t0 = performance.now();
    device.queue.submit([enc.finish()]);
    device.queue.onSubmittedWorkDone().then(() => lagSeen(cur, performance.now() - t0)).catch(() => {});
  }

  const lagSpan = (s) => (s.lagLog.length ? s.lagLog[s.lagLog.length - 1][0] - s.lagLog[0][0] : 0);
  const rifeOn = (s) => frcPlan(s) > 0 && frcEff(s) >= 4;    // RIFE сама держит очередь длинной и облегчает себя сама (frcSecond): по отставанию не судим
  // большинство кадров за последние HEAVY_MS опаздывает намного: ждать по шагу незачем, сразу обычное видео
  function heavy(s, now) {
    if (lagSpan(s) < HEAVY_MS) return false;
    const l = s.lagLog.filter((x) => now - x[0] <= HEAVY_MS), lim = lagLimit(s) * 1.5;
    return l.length >= 8 && l.filter((x) => x[1] > lim).length / l.length >= HEAVY_SHARE;
  }
  function harder(now) {
    if (now - EASE.backT < Math.max(120000, EASE.hold)) EASE.hold = Math.min(BACK_HOLD_MAX, EASE.hold * 2);
    else if (now - EASE.backT > BACK_FORGET) EASE.hold = BACK_HOLD;
  }

  function checkEase(cur) {
    if (cur.dead || cur.trial || (cur.pass && !cur.hIdleOn) || cur.video.paused || cur.video.seeking || document.hidden) return;
    const now = performance.now();
    if (now < cur.quietUntil) return;
    dropSeen(cur, now);
    if (!S.autoEase || cur !== st) return;
    const n = cur.lagLog.length, share = lagShare(cur, lagLimit(cur)), rife = rifeOn(cur), can = (x) => !cur.eased.includes(x[0]) && x[1]();
    let steps = [], isHeavy = false;
    const back = EASE_STEPS.find((x) => x[0] === EASE.last);
    if (!rife && heavy(cur, now)) { steps = EASE_STEPS.filter((x) => x[3] && can(x)); isHeavy = steps.length > 0; }
    // только что вернули шаг, а кадры снова опаздывают: снимаем его же, не дожидаясь полного окна
    else if (!rife && back && now - EASE.backT < BACK_WATCH && lagSpan(cur) >= 1000 && n >= 8 && share >= 0.4 && can(back)) steps = [back];
    const med = cur.msHist.length >= 9 ? cur.msHist.slice().sort((a, b) => a - b)[4] : 0;   // медиана: разовые скачки (компиляция) не в счёт
    const dn = droppedRecent(cur);
    if (!steps.length) {
      if (now - cur.easeT < EASE_COOLDOWN) return;
      const lagging = (n >= LAG_MIN || (n >= 10 && lagSpan(cur) >= LAG_WINDOW * 0.8)) && share >= LAG_SHARE && !rife;
      if (!(med > GPU_SHARE * cur.fi) && dn < DROP_LIMIT && !lagging) return;
      const step = EASE_STEPS.find((x) => can(x) && (!x[3] || (lagging && share >= (x[4] || 0))));
      if (!step) return;
      steps = [step];
    }
    // видимые шаги ждут, пока Плеер уходит с 4K; до harder, чтобы ожидание не удваивало паузу возврата. Тяжёлая просадка не ждёт
    const seen = steps.some((x) => x[3]);
    if (seen && !isHeavy && now < cur.waitQ) return;
    let relieved = false;
    try { relieved = seen && !!easeQ()?.relieve?.('картинка'); } catch (e) { /* ошибка Плеера: снимаем сами *∕ }
    if (relieved) {
      cur.waitQ = now + QUALITY_WAIT; cur.relieved = true;
      easeNote('просим 1080p вместо 4K', { late: Math.round(share * 100), drop: dn });
      if (!isHeavy) { easeFresh(cur, now); return; }
    }
    harder(now);
    easeNote('облегчено: ' + steps.map((x) => x[2]).join(', '), { late: Math.round(share * 100), med: Math.round(med), drop: dn });
    for (const x of steps) cur.eased.push(x[0]);
    easeFresh(cur, now);
    cur.ms = 0;
    syncUi();
    kick();
  }

  // спокойно дольше EASE.hold: возвращаем последний снятый шаг, следующий только ещё через столько же
  function easeBack(cur, now, dt) {
    if (!cur.eased.length || cur !== st || cur.lagLog.length < CALM_MIN) return;
    if (lagShare(cur, calmLimit(cur)) > CALM_SHARE) { cur.calmT = now; return; }
    if (lossy(cur)) { cur.calmT = Math.min(now, cur.calmT + 2 * dt); return; }      // время с потерями вычитается из спокойного, а не обнуляет его
    if (now - cur.calmT < EASE.hold) return;
    const k = cur.eased.pop();
    if (k === 'hdr' || k === 'canvas') hdrAgain(cur);
    if (k === 'canvas') { cur.trial = now; easeFresh(cur, now); kick(); return; }
    EASE.backT = now; EASE.last = k;
    easeNote('возвращено: ' + EASE_STEPS.find((x) => x[0] === k)[2], { wait: Math.round(EASE.hold / 1000) });
    easeFresh(cur, now);
    syncUi();
    kick();
  }

  // репетиция: кадры считаются за видео, холст ещё не виден. Успевает: показываем, нет: зритель ничего не заметил, ждём дольше
  function checkTrial(cur, now) {
    if (lagSpan(cur) < TRIAL_MS * 0.8 && now - cur.trial < TRIAL_MS * 3) return;
    const ok = rifeOn(cur) || (cur.lagLog.length >= 12 && lagShare(cur, lagLimit(cur)) < LAG_SHARE);
    cur.trial = 0;
    EASE.backT = now; EASE.last = 'canvas';
    if (ok) { cur.soft = true; easeNote('возвращено: ' + EASE_STEPS.find((x) => x[0] === 'canvas')[2], { wait: Math.round(EASE.hold / 1000) }); }
    else { cur.eased.push('canvas'); harder(now); easeNote('рано возвращать обработку', { late: Math.round(lagShare(cur, lagLimit(cur)) * 100), wait: Math.round(EASE.hold / 1000) }); }
    easeFresh(cur, now);
    syncUi();
    kick();
  }

  // строка журнала: зовёт Плеер раз в 10 секунд
  let canvasFrames = 0;     // сколько кадров холст показал за всё время: по нему счётчик Плеера в углу считает честно
  function easeJournal() {
    const s = st;
    if (!s || s.dead) return { вкл: false };
    const l = s.lagLog.map((x) => x[1]).sort((a, b) => a - b), at = (p) => (l.length ? Math.round(l[Math.min(l.length - 1, Math.floor(l.length * p))]) : 0);
    return { вкл: S.on, холст: s.vis, HDR: !!s.hdrCfg && s.vis, кадров_холста: canvasFrames, gpu: s.vis ? +s.ms.toFixed(1) : 0, задержка: at(0.5), задержка95: at(0.95), облегчено: easeText(s) };
  }

  function render(newFrame) {
    if (!st || st.dead || !gpu) return;
    const v = st.video;
    if (!S.on || v.readyState < 2 || !v.videoWidth) { setVisible(false); return; }

    const P = params();
    const dhOn = !!S.dehazeOn && !st.eased.includes('dehaze');
    const nt = isNeutral(P, dhOn);
    const znp = znPlan(st);
    const away = st.eased.includes('canvas');       // облегчение убрало холст: играет само видео
    const frcL = S.frc > 0 && !away ? frcPlan(st) : 0;      // 0 = прежний путь без единого лишнего прохода
    if (S.frc > 0) frcKick(st);
    if (!frcL && st.frc.fin) frcOff(st);
    const hdrC = hdrWant() && !st.eased.includes('hdr');                          // карта источников HDR считается (и в покое: по ней HDR просыпается)
    const basePass = away || (S.bypass && nt.pass && !S.split && !hdrC && !frcL && !znp.use);
    // HDR по требованию: источников нет дольше HDR_IDLE_MS -> вывод без HDR (обычный холст), а если всё остальное по нулям, само видео;
    // карта считается на каждый кадр, просыпание по первому признаку (чтение 16 байт каждый кадр, пока отдыхаем)
    const hIdle = hdrC && S.hdrIdle && st.hIdle && !S.hdrMask && !S.split;
    const idlePass = hIdle && S.bypass && nt.pass && !frcL && !znp.use;
    st.pass = basePass || idlePass;
    st.hIdleOn = hIdle;
    if (hdrC && newFrame) hdrIdleClock(st, hIdle);
    if (basePass) { setVisible(false, away); if (newFrame && st.eased.length) easeProbe(st); return; }   // ничего не меняем: показываем само видео (оно 1:1 как без скрипта)
    // видеокарта не успевает: три кадра ещё не готовы, этот не отправляем (иначе очередь растёт, и картинка отстаёт всё сильнее)
    if (st.inFlight >= 3) { st.held = true; return; }
    layout();
    const frcR = frcL ? frcEnsure(st, frcL === 3 || (frcL === 2 && S.frcHalf)) : null;
    if (frcR && newFrame) st.frc.srcN++;
    const hdr = idlePass ? false : cfgCanvas(st, hdrC && !hIdle, hdrC);
    const hmap = hdrC || znp.fire;                    // карта источников света нужна и «сети на огне» (без HDR-холста)
    if (hmap) hdrEnsure(st);
    if (dhOn) dhEnsure(st);
    const znz = znp.use ? znEnsure(st) : null;
    const { device, pipes, sampler } = gpu;
    const dh = st.dh;
    if (!dhOn) { dh.mul = 0; dh.have = false; dh.tmean = 1; }
    // свет атмосферы чуть обесцвечиваем (на 50% к серому той же яркости): цветной свет сдвинул бы оттенки
    const aL = lum3(dh.A);
    const dhA = dh.A.map((x) => aL + (x - aL) * 0.5);
    const dhOmega = dhOn ? 0.9 * S.dehaze / 100 * dh.mul : 0;
    const sigma = RADII[S.radius] ?? RADII[1];
    // звук ↔ вспышка (опрос анализатора «Kinopub: звук» на каждый прогон; удар будит отдыхающий HDR)
    const sn = hdrC && S.hdrSnd ? sndPoll(st) : null;
    const sndOn = !!(hdr && sn && sn.live);
    const tNow = performance.now();
    const sndAtt = sndOn ? 1 - SND_ATT * (1 - Math.min(1, Math.max(0, 1 - (tNow - sn.hitT - SND_HOLD) / 150))) : 1;
    const preV = sndOn && S.hdrPre ? sndPre(sn, tNow) : 0;
    const debandRange = Math.max(6, 12 * st.vh / 1080);   // в пикселях видео
    device.queue.writeBuffer(st.ubBlurH, 0, new Float32Array([1 / st.qw, 0, sigma, 0]));
    device.queue.writeBuffer(st.ubBlurV, 0, new Float32Array([0, 1 / st.qh, sigma, 0]));
    device.queue.writeBuffer(st.ubP, 0, new Float32Array([
      P.detail, P.sharp, P.grain, st.frame % 61,
      S.split ? 0.5 : -1, P.shadowK, P.blackPt, P.debandThr,
      1 / st.vw, 1 / st.vh, debandRange, P.chromaK,
      P.vibr, P.fine, P.coarse, dhOmega,
      dhA[0], dhA[1], dhA[2], 0.25,
      P.bgamma, P.bcontrast, P.bsat, 0,
      P.scaler, P.scalerK, st.outW, st.outH,
      hdr ? hdrCurve(S.hdrStr) : 0, hdrCeil(), S.hdrZone ? 1 : 0, hdr && S.hdrSplit && S.split ? 1 : 0,
      hdr && S.hdrMask ? 1 : 0, hdrLo(st.T), hdr ? hdrCurve(S.hdrFire) : 0, hdr ? S.hdrGlow / 100 * HDR_GLOW_K : 0,
      1 / Math.max(1, st.qw * st.qh), HDR_LOS, hdr && S.xHeat ? S.xHeatV / 100 : 0, 0,
      hdr && S.hdrCs ? CS_K : 0, sndOn ? hdrCeil() * (1 + SND_BOOST * sn.conf) : hdrCeil(), sndOn ? 1 + SND_GLOW * sn.conf : 1, sndAtt,
      preV, sndOn ? 1 : 0, st.fitX || 0, st.fitY || 0,
    ]));
    if (newFrame) st.frame++;

    const ext = device.importExternalTexture({ source: v });
    const bgDown = device.createBindGroup({
      layout: pipes.down.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: ext }, { binding: 2, resource: { buffer: st.ubDown } }],
    });
    const toneOn = P.bgamma !== 0 || P.bcontrast !== 0 || P.bsat !== 0;
    const mainP = gpu.mainPipe(toneOn, znp.use ? (znp.mush ? 2 : 1) : 0);
    // зоны и добавка сетей: привязки берутся в момент рисования (после прохода зон: текстура зон идёт по кругу)
    const zViews = () => (znz ? [znp.needZone && znz.haveZ ? znz.ztV[znz.zi] : gpu.znG.dummyZ, znp.nets && znz.have ? znz.dV : gpu.znG.dummyD] : null);
    const mkBgMain = () => device.createBindGroup({
      layout: mainP.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: ext }, { binding: 2, resource: st.qMView }, { binding: 3, resource: { buffer: st.ubP } },
        { binding: 4, resource: st.dhABView || dhNone() }, { binding: 5, resource: st.q16View }].concat(znz ? zViews().map((resource, i) => ({ binding: 6 + i, resource })) : [], znz && znp.mush ? [{ binding: 8, resource: znz.zmV[znz.zmi] }, { binding: 9, resource: { buffer: znz.ubM } }] : []),
    });
    const bgDhDown = dhOn ? device.createBindGroup({
      layout: pipes.dhDown.getBindGroupLayout(0),
      entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: ext }, { binding: 2, resource: { buffer: st.ubDown } }],
    }) : null;

    // анализ сцены: раз в N новых кадров, если есть свободный буфер для чтения
    // guided filter, гистограмма и кадр 1/4 нужны, только если что-то их использует; при нулях (и без автоподстройки) пропускаем
    const needGF = !nt.fx || P.chromaK > 0;
    const needDown = needGF || S.auto || dhOn || hmap || znp.nets || !!frcR;     // гистограмма нужна и HDR: ключ сцены (порог яркости относителен сцене)
    const rb = (newFrame && st.frame % STATS_EVERY === 0) || (hmap && !st.scene) ? st.rb.find((r) => !r.busy) : null;
    const ts = rb && st.qs && !idlePass;
    const rbA = dhOn && newFrame && st.frame % STATS_EVERY === 0 ? st.rbA.find((r) => !r.busy) : null;
    const sharpOn = P.sharp > 0.001;
    const adaptive = S.sharpMode === 1 && !st.eased.includes('adaptive');
    if (sharpOn && adaptive) aeEnsure(st);
    const xf = { bloom: hdr && (S.xBloom || S.xDirt), streak: hdr && S.xStreak, after: hdr && S.xAfter, rays: hdr && S.xRays };
    const xAny = xf.bloom || xf.streak || xf.after || xf.rays;
    const xm = (xAny ? 1 : 0) | (hdr && S.xHeat ? 2 : 0);
    if (!xAny && st.xp) st.xp.active = false;
    const xpx = xAny ? xpEnsure(st) : null;
    const scaler = effScaler(!!(znz && znp.dbg) || frcPlan(st) > 0);
    const finalP = gpu.finalPipe(scaler, hdr, xm);
    st.srcView = sharpOn ? st.shView : st.midView;     // что видит итоговый проход (для снимков пометок и отладки под курсором)

    // HDR-карта считается на каждый новый кадр; перерисовка без нового кадра (ползунок, размер) берёт готовую
    let hdrDo = false, hPrev = st.hI, xReset = false;
    // чтение карты: раз в STATS_EVERY кадров; при «по требованию» около покоя и в покое на каждый новый кадр, а также после перемотки (карта заново)
    const rbH = hdrC && ((newFrame && st.frame % STATS_EVERY === 1) || (S.hdrIdle && (newFrame || !st.hdrHave) && (hIdle || !st.hdrHave || performance.now() - st.hSeen > HDR_IDLE_MS - 200))) ? st.rbH.find((r) => !r.busy) : null;
    if (hmap && (newFrame || !st.hdrHave)) {
      hdrDo = true;
      const cutFresh = !!st.cutT && st.cutT !== st.hdrCutSeen;
      st.hdrCutSeen = st.cutT || 0;
      const hard = !st.hdrHave || st.hdrReset;            // первый кадр, перемотка, пауза: состояние вспышки сбрасываем всегда
      const reset = hard || cutFresh;
      xReset = reset;                      // склейка по гистограмме сбрасывает только карту (крупный взрыв гистограмма тоже принимает за склейку)
      const kUp = 1 - Math.exp(-st.fi / HDR_TAU_UP), kDown = 1 - Math.exp(-st.fi / HDR_TAU_DOWN);
      const lo = hdrLo(st.T);
      const kSu = 1 - Math.exp(-st.fi / HDR_TAU_SLOW[0]), kSd = 1 - Math.exp(-st.fi / HDR_TAU_SLOW[1]);
      device.queue.writeBuffer(st.ubHEma, 0, new Float32Array([kUp, kDown, reset ? 1 : 0, lo, hdrCeil(), hdrCurve(S.hdrStr), hdrCurve(S.hdrFire), kSu, kSd, HDR_LOS,
        Math.exp(-st.fi / HDR_TAU_SLOW[3]), 1 - Math.exp(-st.fi / HDR_TAU_SLOW[2]), hard ? 1 : 0, 1 / (255 * st.qw * st.qh), 0, 0]));
      device.queue.writeBuffer(st.ubHsrc, 0, new Float32Array([st.vw / st.qw, st.vh / st.qh, lo, hard ? 1 : 0]));
      // кольцо крупных рисунков кадра (CS_HPLAN): при 24–30 к/с каждый кадр, при 60 через один
      st.planAcc += st.fi;
      const adv = hard || st.planAcc >= PLAN_STEP;
      if (adv) { st.planStep = Math.max(PLAN_STEP, st.planAcc); st.planAcc = 0; st.planHead = (st.planHead + 1) % PLAN_SLOTS; }
      const pu = new Uint32Array([st.planN, st.planHead, Math.min(PLAN_SLOTS - 1, Math.max(1, Math.round(PLAN_BACK / st.planStep))), adv ? 1 : 0, PLAN_SLOTS, hard ? 1 : 0, 0, 0]);
      new Float32Array(pu.buffer)[6] = 1 / (255 * st.qw * st.qh);
      device.queue.writeBuffer(st.ubPlan, 0, pu);
      st.hI = 1 - st.hI;
      st.hdrHave = true;
      st.hdrReset = false;
    }
    const finalEntries = [{ binding: 0, resource: sampler }, { binding: 1, resource: frcR ? frcR.outView : sharpOn ? st.shView : st.midView }, { binding: 2, resource: { buffer: st.ubP } }];
    if (hdr) finalEntries.push({ binding: 3, resource: st.hEView[st.hI] }, { binding: 4, resource: st.hGView }, { binding: 5, resource: { buffer: st.hpkBuf } }, { binding: 6, resource: st.hDView }, { binding: 9, resource: st.hCViews[st.hCi] });
    if (hdr && (xm & 1)) finalEntries.push({ binding: 7, resource: xpx.xCView });
    if (hdr && (xm & 2)) finalEntries.push({ binding: 8, resource: st.hW.createView() });
    let ravu = null;
    if (scaler === 4) {
      if (!st.rv || st.rv.width !== st.pw || st.rv.height !== st.ph) { st.rv?.destroy(); st.rv = device.createTexture({ size: [st.pw, st.ph], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.RENDER_ATTACHMENT }); }
      const rp = gpu.ravuPipe();
      ravu = { pipe: rp, bg: device.createBindGroup({ layout: rp.getBindGroupLayout(0), entries: [{ binding: 0, resource: sharpOn ? st.shView : st.midView }, { binding: 1, resource: gpu.ravuLut().createView() }] }) };
      finalEntries.push({ binding: 10, resource: st.rv.createView() });
    } else if (st.rv && S.scaler !== 4) { st.rv.destroy(); st.rv = null; }
    const bgFinal = device.createBindGroup({ layout: finalP.getBindGroupLayout(0), entries: finalEntries });
    if (frcR) st.frc.fin = { pipe: finalP, entries: finalEntries };
    if (xpx) {                                      // параметры «Экспериментов» (каждый прогон: ползунки действуют и без нового кадра)
      const fiK = (t) => 1 - Math.exp(-st.fi / t);
      const rst = hdrDo && (xReset || !xpx.active);
      device.queue.writeBuffer(xpx.ubU, 0, new Float32Array([
        S.xBloom ? S.xBloomV / 100 * 1.5 : 0, xf.streak ? S.xStreakV / 100 : 0, S.xStreakL / 100, xf.after ? 1 : 0,
        S.xDirt ? S.xDirtV / 100 * 4 : 0, xf.rays ? S.xRaysV / 100 * 2 : 0, 0.80 + 0.17 * S.xRaysL / 100, rst ? 1 : 0,
        Math.exp(-st.fi / (80 + S.xAfterL / 100 * 700)), fiK(100), fiK(30), fiK(250),
      ]));
      if (xf.streak) {
        const fw = xsWeights(S.xStreakL);
        device.queue.writeBuffer(xpx.ubL, 0, new Float32Array([fw[0], fw[1], fw[2], fw[3], fw[4], fw[5], fw[6], 0]));
      }
    }

    // плавность, зоны и «Эксперименты» берут кадр целиком: для них без среза
    const seen = frcR || znz || xpx || (hdr && S.hdrMask) ? null : st.seen;
    const cutP = cutOf(seen, st.pw, st.ph), cutO = cutOf(seen, st.outW, st.outH);
    const enc = device.createCommandEncoder();
    let tsB = ts ? { querySet: st.qs, beginningOfPassWriteIndex: 0 } : null;
    const take = () => { const t = tsB; tsB = null; return t; };   // метка начала ставится на самом первом проходе
    if (needDown) pass(enc, pipes.down, bgDown, st.qY, take());
    if (rb && needDown) {
      enc.clearBuffer(st.hist);
      const cp = enc.beginComputePass();
      cp.setPipeline(pipes.hist);
      cp.setBindGroup(0, st.bgHist);
      cp.dispatchWorkgroups(Math.ceil(st.qw / 16), Math.ceil(st.qh / 16));
      cp.end();
    }
    if (needGF) {
      pass(enc, pipes.blur, st.bgBlurH1, st.qT);
      pass(enc, pipes.blur, st.bgBlurV, st.qM);      // qM = mean(Y), mean(Y²)
      pass(enc, pipes.coef, st.bgCoef, st.qAB);      // qAB = a, b
      pass(enc, pipes.blur, st.bgBlurH2, st.qT);
      pass(enc, pipes.blur, st.bgBlurV, st.qM);      // qM = mean(a), mean(b)
    }
    if (S.ml && S.volume > 0) {                    // крупная яркость для «Объёма»
      pass(enc, pipes.down2, st.bgDown2, st.q16A);
      pass(enc, pipes.blur, st.bgB16H, st.q16B);
      pass(enc, pipes.blur, st.bgB16V, st.q16A);
    }
    if (dhOn) {                                    // прозрачность по тёмному каналу
      pass(enc, pipes.dhDown, bgDhDown, st.dhA);
      pass(enc, pipes.minH, st.bgMinH, st.dhB);
      pass(enc, pipes.minV, st.bgMinV, st.dhC);
      if (rbA) {
        enc.clearBuffer(st.dhHist);
        const cp = enc.beginComputePass();
        cp.setPipeline(pipes.histA);
        cp.setBindGroup(0, st.bgHistA);
        cp.dispatchWorkgroups(Math.ceil(st.qw / 16), Math.ceil(st.qh / 16));
        cp.end();
      }
      pass(enc, pipes.blur4, st.bgB4H, st.dhT);
      pass(enc, pipes.blur4, st.bgB4V, st.dhM);
      pass(enc, pipes.coefT, st.bgCoefT, st.dhAB);
    }
    if (hdrDo) {                                   // карта бликов и источников света (всё на кадрах 1/4 и 1/16)
      const bgHsrc = device.createBindGroup({
        layout: pipes.hsrc.getBindGroupLayout(0),
        entries: [{ binding: 0, resource: ext }, { binding: 1, resource: { buffer: st.ubHsrc } }, { binding: 2, resource: st.hSView[hPrev] }],
      });
      pass(enc, pipes.hsrc, bgHsrc, [st.hH0, st.hH1, st.hHC], take());
      pass(enc, pipes.hwide2, st.bgHWide[0], [st.hWA, st.hWB]);
      pass(enc, pipes.hwide2, st.bgHWide[1], [st.hW, st.hW1]);
      pass(enc, pipes.morph, st.bgHM[0], st.hMA);
      pass(enc, pipes.morph, st.bgHM[1], st.hMB);
      pass(enc, pipes.morph, st.bgHM[2], st.hMA);
      pass(enc, pipes.morph, st.bgHM[3], st.hMB);
      pass(enc, pipes.hdome, st.bgHDome[0], st.hDA);
      pass(enc, pipes.hdome, st.bgHDome[1], st.hD);
      enc.clearBuffer(st.cutBuf);
      { const cc = enc.beginComputePass(); cc.setPipeline(pipes.hcut); cc.setBindGroup(0, st.bgHcut[hPrev]); cc.dispatchWorkgroups(Math.ceil(st.qw / 16), Math.ceil(st.qh / 16)); cc.setPipeline(pipes.hplan); cc.setBindGroup(0, st.bgHplan); cc.dispatchWorkgroups(1); cc.end(); }
      pass(enc, pipes.hcm, st.bgHcm[hPrev], [st.hE[st.hI], st.hGs, st.hS[st.hI]]);
      if (hdr && (S.hdrGlow > 0 || S.hdrCs)) {     // свечение: избыточная энергия сильных источников, размытая по σ ≈ 14 px
        pass(enc, pipes.hwide, st.bgGlow[0], st.hGA);
        pass(enc, pipes.hwide, st.bgGlow[1], st.hG);
      }
      if (hdr && S.hdrCs) {                        // противотень: поле подъёма вокруг, σ ≈ 50 px, сглаженное во времени (τ CS_TAU)
        const ni = 1 - st.hCi;
        device.queue.writeBuffer(st.ubCs[1], 0, new Float32Array([0, 1, 0, xReset || !st.hCOn ? 1 : 1 - Math.exp(-st.fi / CS_TAU)]));
        pass(enc, pipes.csb, st.bgCs[0], st.hCA);
        pass(enc, pipes.csb, st.bgCs[1 + ni], st.hCs[ni]);
        st.hCi = ni;
      }
      st.hCOn = hdr && S.hdrCs;
      if (xpx) {                                   // «Эксперименты»: источники, ореол, полосы, послесвечение, лучи
        xpSources(enc, st, xpx, xf, st.hI);
        xpx.active = true;
      }
      // пик усиления, поднятая площадь (для строки состояния) и площадь огня (для ослабления в итоговом проходе этого же кадра)
      if (hdrC) {
        enc.clearBuffer(st.hpkBuf);
        const cp = enc.beginComputePass();
        cp.setPipeline(pipes.hpk);
        cp.setBindGroup(0, st.bgHpk[st.hI]);
        cp.dispatchWorkgroups(Math.ceil(st.qw / 16), Math.ceil(st.qh / 16));
        cp.end();
        if (rbH) enc.copyBufferToBuffer(st.hpkBuf, 0, rbH.buf, 0, 16);
      }
    }
    // отладка под курсором: пока включена маска, считаем все множители для пикселя под мышью (1 поток) и показываем рядом с кадром
    let dbgNow = false;
    if (hdr && S.hdrMask && st.hdrHave && st.dbgUv && !st.dbgBusy) {
      dbgNow = true;
      dbgEncode(enc, st, st.dbgUv, st.srcView, st.dbgRb);
    }
    if (znz) znEncode(enc, st, znz, ext, znp, newFrame);          // зоны, тайлы и сети, добавка (до главного шейдера)
    if (!idlePass) pass(enc, mainP, mkBgMain(), st.mid, take(), cutP);
    const tsEnd = ts ? { querySet: st.qs, endOfPassWriteIndex: 1 } : null;
    if (sharpOn) {                                 // резкость в разрешении обработки
      if (znz) {                                   // то же с весом зон и ослаблением там, где работает сеть
        const zv = zViews(), Gz = gpu.znG;
        if (adaptive) {
          pass(enc, pipes.aedge, st.bgEdge, st.ae);
          pass(enc, Gz.adapt, device.createBindGroup({ layout: Gz.adapt.getBindGroupLayout(0), entries: [st.midView, st.ae.createView(), { buffer: st.ubP }, zv[0], zv[1], sampler].map((resource, binding) => ({ binding, resource })) }), st.sh);
        } else {
          pass(enc, Gz.rcas, device.createBindGroup({ layout: Gz.rcas.getBindGroupLayout(0), entries: [st.midView, { buffer: st.ubP }, zv[0], zv[1], sampler].map((resource, binding) => ({ binding, resource })) }), st.sh);
        }
      } else if (adaptive) {
        pass(enc, pipes.aedge, st.bgEdge, st.ae, null, cutP);
        pass(enc, pipes.adapt, st.bgAdapt, st.sh, null, cutP);
      } else {
        pass(enc, pipes.rcas, st.bgRcas, st.sh, null, cutP);
      }
    }
    if (xpx) pass(enc, gpu.xpPipes().comp, xpx.bgComp[xpx.agI], xpx.xC);   // слой света «Экспериментов»
    if (frcR) {                                    // плавность: кольцо A/B, поток (на новый кадр), варп в фазе t по времени показа
      const srcTex = sharpOn ? st.sh : st.mid;
      const hardF = newFrame && st.frcHard;
      st.frcHard = false;
      if (newFrame || !st.frc.have) frcFrame(enc, st, srcTex, ext, hardF); else frcRefresh(enc, st, srcTex);
      frcWarp(enc, st, frcT(st));
    }
    let bgF = bgFinal;
    if (znz && znp.dbg && !frcR) {                 // отладка зон: вместо кадра показываем наложение
      const e2 = finalEntries.slice();
      e2[1] = { binding: 1, resource: znDbgPass(enc, st, znz, sharpOn ? st.shView : st.midView, znp.dbg, znp) };
      bgF = device.createBindGroup({ layout: finalP.getBindGroupLayout(0), entries: e2 });
    }
    if (ravu && !idlePass) pass(enc, ravu.pipe, ravu.bg, st.rv, null, cutP);
    if (!idlePass) pass(enc, finalP, bgF, st.ctx.getCurrentTexture(), tsEnd, cutO);   // к размеру экрана + зерно + шторка (в покое HDR при нулях холст не рисуется: видно само видео)
    if (frcR) { st.frc.drawN++; st.frc.lastDraw = performance.now(); }
    if (!idlePass && st.vis && (newFrame || frcR)) canvasFrames++;
    // кольцевой буфер пометок: маленькая копия кадра + маски в тот же кадр, чтение с GPU асинхронно (кадр пропускается, если все буферы чтения заняты)
    let snapJob = null;
    if (hdr && hdrDo && newFrame && S.hdrRing && st.frame % SNAP_EVERY === 2 && st.hdrHave
      && (v.paused || v.currentTime < st.snap.mt || v.currentTime - st.snap.mt >= SNAP_MIN_DT)) {
      snapJob = snapCapture(enc, st, ext);
    }
    if (rbA) enc.copyBufferToBuffer(st.dhHist, 0, rbA.buf, 0, 4096);

    if (rb) {
      enc.copyBufferToBuffer(st.hist, 0, rb.buf, 0, HIST_BINS * 4);
      if (ts) {
        enc.resolveQuerySet(st.qs, 0, 2, st.qsBuf, 0);
        enc.copyBufferToBuffer(st.qsBuf, 0, rb.buf, HIST_BINS * 4, 16);
      }
    }

    const t0 = performance.now();
    device.queue.submit([enc.finish()]);
    if (znz) znPost(st, znz);
    if (frcR) frcPost(st);
    const cur = st;
    const ema = (ms) => {
      cur.ms = cur.ms ? cur.ms * 0.9 + ms * 0.1 : ms;
      cur.msHist.push(ms);
      if (cur.msHist.length > 9) cur.msHist.shift();
      checkEase(cur);
    };
    cur.inFlight++;
    const done = () => {
      cur.inFlight--;
      // во время игры следующий кадр нарисуется сам; на паузе пропущенную перерисовку надо повторить
      if (cur.held) { cur.held = false; if (cur === st && cur.video.paused) kick(); }
    };
    device.queue.onSubmittedWorkDone().then(() => {
      done();
      const lag = performance.now() - t0;
      if (!ts) ema(lag);
      if (newFrame) lagSeen(cur, lag);
    }, done);

    if (snapJob) snapSubmitted(cur, snapJob);

    if (dbgNow) {
      st.dbgBusy = true;
      st.dbgRb.mapAsync(GPUMapMode.READ).then(() => {
        if (!cur.dead) { cur.dbgVals = new Float32Array(cur.dbgRb.getMappedRange().slice(0, 180)); drawDbg(cur); }
        cur.dbgRb.unmap();
        cur.dbgBusy = false;
      }).catch(() => { cur.dbgBusy = false; });
    }

    if (rbH && hdrDo) {
      rbH.busy = true;
      rbH.buf.mapAsync(GPUMapMode.READ).then(() => {
        if (!cur.dead) {
          const u = new Uint32Array(rbH.buf.getMappedRange().slice(0));
          const now = performance.now();
          cur.hPeak.push([now, u[0] / 1000]);
          while (cur.hPeak.length > 1 && now - cur.hPeak[0][0] > 1500) cur.hPeak.shift();
          cur.hArea = u[1] / Math.max(1, cur.qw * cur.qh);
          cur.hFire = u[2] / Math.max(1, cur.qw * cur.qh);
          cur.hFlash = u[3] / Math.max(1, cur.qw * cur.qh);
          hdrIdleSeen(cur, u, now);
        }
        rbH.buf.unmap();
        rbH.busy = false;
      }).catch(() => { rbH.busy = false; });
    }

    if (rbA) {
      rbA.busy = true;
      rbA.buf.mapAsync(GPUMapMode.READ).then(() => {
        if (!cur.dead) onDehaze(cur, new Uint32Array(rbA.buf.getMappedRange()).slice());
        rbA.buf.unmap();
        rbA.busy = false;
      }).catch(() => { rbA.busy = false; });
    }

    const hasHist = !!(rb && needDown);
    if (rb) {
      rb.busy = true;
      rb.buf.mapAsync(GPUMapMode.READ).then(() => {
        if (cur.dead) return;
        const data = rb.buf.getMappedRange();
        const h = new Uint32Array(data, 0, HIST_BINS).slice();
        if (ts) {
          const t = new BigUint64Array(data, HIST_BINS * 4, 2);
          const ms = Number(t[1] - t[0]) / 1e6;
          if (ms > 0 && ms < 1000) ema(ms);
        }
        rb.buf.unmap();
        rb.busy = false;
        if (hasHist) onStats(cur, h);
      }).catch(() => { rb.busy = false; });
    }
    setVisible(!idlePass && !st.trial, st.soft);
    if (st.vis) st.soft = false;
  }

  // HDR по требованию. Источник есть, если хоть один блок поднят сильнее HDR_IDLE_G или на карте есть огонь/вспышка.
  // Просыпание: чтение приходит через ~1–5 мс после отправки кадра, сразу перерисовываем ЭТОТ ЖЕ кадр с HDR (kick -> rAF),
  // так что без подъёма остаётся только первый показ кадра с источником (до одного обновления экрана), а не весь кадр видео.
  function hdrIdleSeen(cur, u, now) {
    const act = u[0] > HDR_IDLE_G * 1000 || u[2] > 0 || u[3] > 0;
    if (act) {
      cur.hSeen = now;
      if (cur.hIdle) { hdrWake(cur, 'картинка'); if (cur === st) kick(); }
    } else if (!cur.hIdle && S.hdrIdle && now - cur.hSeen > HDR_IDLE_MS && !cur.video.paused) {
      cur.hIdle = true;
      cur.hIdleAt = now;
      if (cur === st) kick();
    }
  }
  // пробуждения идут в журнал Плеера: по ним видно, как часто HDR засыпает и сколько спал
  function hdrWake(cur, why) {
    cur.hIdle = false;
    cur.hWake++;
    easeNote('HDR проснулся', { по: why, спал: Math.round((performance.now() - cur.hIdleAt) / 100) / 10, раз: cur.hWake });
  }
  // «Звук подтверждает вспышку»: удар в низких частотах (анализатор «Kinopub: звук» до задержки под плавность)
  function sndPoll(cur) {
    const now = performance.now();
    const sn = cur.snd || (cur.snd = { ok: false, live: false, conf: 0, t: 0, hitT: -1e9, preT: -1e9, lead: 0, n: 0 });
    let r = null;
    try { const k = UW.__kaSnd; r = k && typeof k.read === 'function' ? k.read(cur.video) : null; } catch (e) { r = null; }
    const dt = sn.t ? Math.min(1000, now - sn.t) : 0;
    sn.t = now;
    sn.conf *= Math.exp(-dt / SND_TAU);
    sn.ok = !!(r && r.ok);
    sn.live = sn.ok && !!r.live;
    sn.lead = sn.ok ? +r.lead || 0 : 0;
    if (!sn.live) { sn.conf = 0; return sn; }
    if (r.s > 0.25) {
      if (now - sn.hitT > 250) { sn.n++; if (r.s > 0.6 && sn.lead >= 25) sn.preT = now; }
      sn.hitT = now;
      sn.conf = Math.max(sn.conf, r.s);
      if (cur.hIdle) { cur.hSeen = now; hdrWake(cur, 'звук'); if (cur === st) kick(); }
    }
    return sn;
  }
  // предвспышка: удар виден в звуке за lead мс до показа (только при плавности); к удару окружение темнеет на PRE_K, после него за 120 мс отпускает
  function sndPre(sn, now) {
    const L = sn.lead, d = now - sn.preT;
    if (L < 25 || d < 0 || d > L + 120) return 0;
    if (d < L) { const t = d / L; return PRE_K * t * t * (3 - 2 * t); }
    return PRE_K * (1 - (d - L) / 120);
  }
  // доля времени в покое (для строки состояния): считается по кадрам видео
  function hdrIdleClock(s, idle) {
    const now = performance.now();
    if (s.hIdleT && now - s.hIdleT < 250) { const dt = now - s.hIdleT; s.hIdleMs = s.hIdleMs * Math.exp(-dt / 30000) + (idle ? dt : 0); s.hAllMs = (s.hAllMs || 0) * Math.exp(-dt / 30000) + dt; }
    s.hIdleT = now;
  }


  // ======================================================================
  // Пометки «тут лажа» (⌥B): кольцевой буфер последних ~2 с + снимок в IndexedDB + выгрузка .json
  // ======================================================================
  // Пока HDR работает, каждый ~3-й новый кадр в маленькую текстуру (короткая сторона SNAP_SHORT) рисуется [кадр | маска | контекст] (FS_SNAP) и
  // асинхронно (copyTextureToBuffer + mapAsync, пул из SNAP_POOL буферов, без ожидания в кадре) копируется в кольцо в памяти. ⌥B забирает кольцо,
  // снимает кадр покрупнее (SNAP_BIG_W) и данные под курсором, кодирует PNG и кладёт запись в IndexedDB страницы; выгрузка собирает всё в один .json.
  const r3 = (x) => Math.round(x * 1000) / 1000;
  const r4 = (x) => (Number.isFinite(x) ? Math.round(x * 10000) / 10000 : null);

  function snapGeom(vw, vh) {
    const [W, H] = vw >= vh ? [Math.round(SNAP_SHORT * vw / vh), SNAP_SHORT] : [SNAP_SHORT, Math.round(SNAP_SHORT * vh / vw)];
    return [Math.max(8, W), Math.max(8, H)];
  }
  const snapBpr = (W) => Math.ceil(W * 12 / 256) * 256;     // три панели по W пикселей, 4 байта; строка кратна 256

  function snapFree(s) {
    const sn = s.snap;
    sn.tex?.destroy();
    for (const x of sn.pool) x.buf.destroy();
    sn.tex = null; sn.pool = []; sn.ring.length = 0; sn.key = '';
  }

  function snapEnsure(s) {
    const sn = s.snap, key = s.vw + 'x' + s.vh;
    if (sn.key === key) return;
    snapFree(s);
    const { device } = gpu;
    [sn.W, sn.H] = snapGeom(s.vw, s.vh);
    sn.bpr = snapBpr(sn.W);
    sn.key = key;
    sn.tex = device.createTexture({ size: [sn.W * 3, sn.H], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
    sn.pool = Array.from({ length: SNAP_POOL }, () => ({ busy: false, buf: device.createBuffer({ size: sn.bpr * sn.H, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }) }));
  }

  // общий проход снимка; s.srcView и карта берутся из последнего render()
  function snapPass(enc, s, tex, W, H, ubo, ext) {
    const { device, pipes, sampler } = gpu;
    device.queue.writeBuffer(ubo, 0, new Float32Array([W, H, 0, 0]));
    const bg = device.createBindGroup({
      layout: pipes.snap.getBindGroupLayout(0),
      entries: [sampler, ext, s.srcView, s.hEView[s.hI], { buffer: s.hpkBuf }, { buffer: s.ubP }, { buffer: ubo }, s.hDView].map((resource, binding) => ({ binding, resource })),
    });
    pass(enc, pipes.snap, bg, tex);
  }

  // числа из строки состояния и около них (на момент снимка)
  function hdrStats(s) {
    const pk = s.hPeak.reduce((m, [, g]) => Math.max(m, g), 1);
    return {
      peak: r3(pk), ceil: r3(hdrCeil()), liftedArea: r4(s.hArea), fireArea: r4(s.hFire), flashArea: r4(s.hFlash),
      thrFireFlash: r3(hdrLo(s.T)), thrSpark: HDR_LOS, sceneT: r3(s.T), sceneMean: s.scene ? r3(s.scene.mean) : null,
      frame: s.frame, mediaTime: r3(s.lastMT >= 0 ? s.lastMT : s.video.currentTime),
    };
  }

  function snapCapture(enc, s, ext) {
    snapEnsure(s);
    const sn = s.snap;
    const slot = sn.pool.find((x) => !x.busy);
    if (!slot) return null;                      // все буферы чтения заняты: кадр пропускаем, кадр не ждёт
    slot.busy = true;
    snapPass(enc, s, sn.tex, sn.W, sn.H, s.ubSnap, ext);
    enc.copyTextureToBuffer({ texture: sn.tex }, { buffer: slot.buf, bytesPerRow: sn.bpr }, [sn.W * 3, sn.H]);
    sn.mt = s.video.currentTime;
    return { slot, mt: sn.mt, W: sn.W, H: sn.H, bpr: sn.bpr, stats: hdrStats(s), data: null };
  }

  function snapSubmitted(cur, job) {
    const { slot } = job;
    delete job.slot;
    slot.buf.mapAsync(GPUMapMode.READ).then(() => {
      if (!cur.dead) {
        job.data = slot.buf.getMappedRange().slice(0);
        const ring = cur.snap.ring, last = ring[ring.length - 1];
        if (last && (job.mt < last.mt - 0.02 || job.mt - last.mt > 1.5)) ring.length = 0;     // была перемотка
        ring.push(job);
        while (ring.length > 1 && job.mt - ring[0].mt > RING_MS / 1000 + 0.3) ring.shift();
      }
      slot.buf.unmap();
    }).catch(() => {}).finally(() => { slot.busy = false; });
  }

  // кадр покрупнее в момент пометки (отдельная текстура, одноразово)
  async function snapBig(s) {
    const { device } = gpu;
    const W = SNAP_BIG_W, H = Math.max(8, Math.round(W * s.vh / s.vw)), bpr = snapBpr(W);
    const tex = device.createTexture({ size: [W * 3, H], format: 'rgba8unorm', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.COPY_SRC });
    const buf = device.createBuffer({ size: bpr * H, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const enc = device.createCommandEncoder();
    snapPass(enc, s, tex, W, H, s.ubSnapBig, device.importExternalTexture({ source: s.video }));
    enc.copyTextureToBuffer({ texture: tex }, { buffer: buf, bytesPerRow: bpr }, [W * 3, H]);
    device.queue.submit([enc.finish()]);
    await buf.mapAsync(GPUMapMode.READ);
    const data = buf.getMappedRange().slice(0);
    buf.unmap(); buf.destroy(); tex.destroy();
    return { W, H, bpr, data };
  }

  // разбор одного пикселя (compute в 1 поток): общий код для «Показать маску» и для пометки под курсором
  function dbgEncode(enc, s, uv, srcView, dst) {
    const { device, pipes, sampler } = gpu;
    device.queue.writeBuffer(s.ubHDbg, 0, new Float32Array([uv[0], uv[1], hdrLo(s.T), HDR_LOS, hdrCeil(), hdrCurve(S.hdrStr), hdrCurve(S.hdrFire), S.hdrZone ? 1 : 0,
      1 / Math.max(1, s.qw * s.qh), 0, 0, 0]));
    const bgD = device.createBindGroup({
      layout: pipes.hdbg.getBindGroupLayout(0),
      entries: [sampler, s.hH0.createView(), s.hW.createView(), s.hMB.createView(), s.hH1.createView(), s.hW1.createView(), srcView,
        s.hEView[s.hI], s.hSView[s.hI], { buffer: s.ubHDbg }, { buffer: s.hpkBuf }, { buffer: s.dbgBuf }, s.hDView].map((resource, binding) => ({ binding, resource })),
    });
    const cpd = enc.beginComputePass();
    cpd.setPipeline(pipes.hdbg);
    cpd.setBindGroup(0, bgD);
    cpd.dispatchWorkgroups(1);
    cpd.end();
    enc.copyBufferToBuffer(s.dbgBuf, 0, dst, 0, 256);
  }

  async function dbgAt(s, uv) {
    const { device } = gpu;
    s.dbgRbM ||= device.createBuffer({ size: 256, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST });
    const enc = device.createCommandEncoder();
    dbgEncode(enc, s, uv, s.srcView, s.dbgRbM);
    device.queue.submit([enc.finish()]);
    await s.dbgRbM.mapAsync(GPUMapMode.READ);
    const vals = new Float32Array(s.dbgRbM.getMappedRange().slice(0, 180));
    s.dbgRbM.unmap();
    return vals;
  }

  // PNG из полосы [кадр | маска | контекст] (строки в буфере выровнены по 256 байт)
  async function pngOf(data, W3, H, bpr) {
    const img = new ImageData(W3, H), src = new Uint8Array(data);
    for (let y = 0; y < H; y++) img.data.set(src.subarray(y * bpr, y * bpr + W3 * 4), y * W3 * 4);
    const cv = typeof OffscreenCanvas === 'function' ? new OffscreenCanvas(W3, H) : Object.assign(document.createElement('canvas'), { width: W3, height: H });
    cv.getContext('2d').putImageData(img, 0, 0);
    return cv.convertToBlob ? cv.convertToBlob({ type: 'image/png' }) : new Promise((r) => cv.toBlob(r, 'image/png'));
  }

  function pageTitle() {
    const h1 = (document.querySelector('h1')?.textContent || '').replace(/\s+/g, ' ').trim();
    const og = document.querySelector('meta[property="og:title"]')?.content || '';
    return { title: h1 || og || document.title, titleSrc: { h1, og, doc: document.title } };
  }

  let lastMouse = null;
  // слушатели вешает группа «Эффекты HDR» (groups.js)
  const marksMouse = (e) => { lastMouse = [e.clientX, e.clientY]; };
  const marksLeave = () => { lastMouse = null; };
  function cursorInfo(s) {
    if (!lastMouse) return null;
    const r = s.canvas.getBoundingClientRect(), [x, y] = lastMouse;
    if (r.width < 2 || r.height < 2 || x < r.left || x > r.right || y < r.top || y > r.bottom) return null;
    return { client: [x, y], uv: [(x - r.left) / r.width, (y - r.top) / r.height] };
  }

  // ---- IndexedDB страницы ----------------------------------------------------------------------------------------
  let dbP = null;
  function idb() {
    return dbP || (dbP = new Promise((res, rej) => {
      const rq = indexedDB.open(MARKS_DB, 1);
      rq.onupgradeneeded = () => rq.result.createObjectStore('marks', { keyPath: 'id', autoIncrement: true });
      rq.onsuccess = () => res(rq.result);
      rq.onerror = () => { dbP = null; rej(rq.error); };
    }));
  }
  async function idbTx(mode, fn) {
    const db = await idb();
    return new Promise((res, rej) => {
      const tx = db.transaction('marks', mode);
      const rq = fn(tx.objectStore('marks'));
      tx.oncomplete = () => res(rq ? rq.result : undefined);
      tx.onerror = tx.onabort = () => rej(tx.error);
    });
  }

  let markCount = 0, marking = false, menuId = null, clearAsk = false;
  function setMarkCount(n) {
    markCount = n;
    if (typeof GM_registerMenuCommand === 'function') {
      try { if (menuId != null && typeof GM_unregisterMenuCommand === 'function') GM_unregisterMenuCommand(menuId); } catch (e) { /* старая версия: пункт обновится после перезагрузки *∕ }
      menuId = GM_registerMenuCommand(`Выгрузить пометки (${n})`, exportMarks);
    }
    syncUi();
  }
  function marksMenuOff() {
    try { if (menuId != null && typeof GM_unregisterMenuCommand === 'function') { GM_unregisterMenuCommand(menuId); menuId = null; } } catch (e) { /* пункт уйдёт после перезагрузки *∕ }
  }
  const refreshMarks = () => idbTx('readonly', (o) => o.count()).then(setMarkCount, (e) => console.error('[vx] пометки:', e));

  async function markNow() {
    const s = st;
    if (!s || s.dead || !gpu || !S.on) { toast('Пометка: нет кадра'); return; }
    if (!S.hdr || !s.hdrCfg || !s.hdrHave) { toast(`Пометка: нужен включённый HDR (${MOD}H)`); return; }
    if (marking) return;
    marking = true;
    try {
      const v = s.video, t = v.currentTime, cur = cursorInfo(s);
      const ring = s.snap.ring.filter((e) => e.data && e.mt <= t + 0.3 && t - e.mt <= RING_MS / 1000 + 0.3).slice();
      const [big, dbg] = await Promise.all([snapBig(s), cur ? dbgAt(s, cur.uv) : null]);
      const stats = hdrStats(s);
      const pngs = await Promise.all([pngOf(big.data, big.W * 3, big.H, big.bpr), ...ring.map((e) => pngOf(e.data, e.W * 3, e.H, e.bpr))]);
      const rec = {
        format: 1, ts: Date.now(), iso: new Date().toISOString(), script: VERSION,
        ...pageTitle(), url: location.origin + location.pathname,
        videoTime: r3(t), duration: r3(v.duration), paused: v.paused, playbackRate: v.playbackRate,
        video: [s.vw, s.vh], canvas: [s.outW, s.outH], dpr: window.devicePixelRatio || 1, ringFrames: ring.length,
        settings: { ...S }, stats,
        cursor: cur && {
          client: cur.client.map(Math.round), uv: cur.uv.map(r4), videoPx: [Math.round(cur.uv[0] * s.vw), Math.round(cur.uv[1] * s.vh)],
          dbg: { values: Object.fromEntries(DBG_NAMES.map((n, i) => [n, r4(dbg[i])])), lines: dbgLines(s, dbg) },
        },
        big: { w: big.W, h: big.H, stats, png: pngs[0] },
        ring: ring.map((e, i) => ({ dt: r3(e.mt - t), mediaTime: r3(e.mt), w: e.W, h: e.H, stats: e.stats, png: pngs[i + 1] })),
      };
      await idbTx('readwrite', (o) => o.add(rec));
      await refreshMarks();
      toast(`Помечено · всего ${markCount}`);
    } catch (e) {
      console.error('[vx] пометка не сохранена:', e);
      toast('Пометка не сохранилась: ' + ((e && e.message) || e));
    } finally { marking = false; }
  }

  const blobB64 = (b) => new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).slice(String(r.result).indexOf(',') + 1)); r.onerror = () => rej(r.error); r.readAsDataURL(b); });
  const LEGEND = 'Каждый PNG: три панели одной ширины подряд (w пикселей) [кадр | маска | контекст]. Кадр: исходное видео до обработки. Маска: R = блики, G = огонь, B = вспышка '
    + '(вес подъёма 0..1 = то, что рисует «Показать маску»). Контекст: R = карта разрешает (до порога яркости), G = уровень пикселя для огня и вспышки, B = уровень для бликов. '
    + 'ring: кадры за последние ~2 с до нажатия (dt, с: относительно момента нажатия, ≤ 0), big: кадр в момент нажатия крупнее. cursor: данные разбора под курсором, если он был над видео. '
    + 'Метки: негатив = «тут лажа» (ложный подъём HDR) в тех областях, где маска ненулевая и кадр не похож на настоящий источник света.';

  async function exportMarks() {
    try {
      const all = await idbTx('readonly', (o) => o.getAll());
      if (!all.length) { toast('Пометок нет'); return; }
      const parts = [`{"format":"vx-marks/1","script":${JSON.stringify(VERSION)},"exported":${JSON.stringify(new Date().toISOString())},"count":${all.length},"legend":${JSON.stringify(LEGEND)},"marks":[`];
      for (let i = 0; i < all.length; i++) {
        const m = all[i];
        const out = {
          ...m,
          big: { ...m.big, png: undefined, pngBase64: await blobB64(m.big.png) },
          ring: await Promise.all(m.ring.map(async (f) => ({ ...f, png: undefined, pngBase64: await blobB64(f.png) }))),
        };
        parts.push(new Blob([(i ? ',' : '') + JSON.stringify(out)]));
      }
      parts.push(']}');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob(parts, { type: 'application/json' }));
      a.download = 'vx-marks-' + new Date().toISOString().replace(/[-:]/g, '').replace(/\..*∕, '').replace('T', '-') + `-${all.length}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
      toast(`Выгружено пометок: ${all.length}`);
    } catch (e) {
      console.error('[vx] выгрузка:', e);
      toast('Выгрузка не удалась: ' + ((e && e.message) || e));
    }
  }

  async function clearMarks() {
    try { await idbTx('readwrite', (o) => o.clear()); } catch (e) { console.error('[vx] очистка:', e); }
    clearAsk = false;
    await refreshMarks();
    toast('Пометки очищены');
  }

  // ======================================================================
  // Стили
  // ======================================================================
  LIFE.addStyle(`
    html.vx-on media-player video, html.vx-on #uniplayer video { filter: none !important; }
    .vx-canvas { position: absolute; display: block; pointer-events: none; visibility: hidden; }
    /* в Uniplayer: холст над <video> (Artplayer, z-index 10), под субтитрами (20) и панелью управления (60) *∕
    #uniplayer .vx-canvas { z-index: 12; }
    #uniplayer .vx-btn { --kp-accent: var(--art-theme, #7ab0ff); }
    #uniplayer .vx-btn svg { width: calc(26px * var(--up-ui, 1)); height: calc(26px * var(--up-ui, 1)); }
    #uniplayer .vx-pop {
      --kp-accent: var(--art-theme, #7ab0ff); z-index: 85; text-shadow: none;
      zoom: var(--up-ui, 1);   /* как интерфейс плеера (на Krasview тема увеличивает его через --up-ui) *∕
      bottom: calc(44px + 28px); max-height: min(calc(100% - 92px), 640px);
    }
    #uniplayer .vx-toast { z-index: 90; }

    .vx-btn.is-err { color: #ff6b6b; }

    .vx-pop {
      position: absolute; right: 12px; bottom: calc(var(--player-bottom-height, 84px) + 8px); z-index: 60;
      width: 300px; padding: 14px; border-radius: 14px;
      max-height: min(72vh, 640px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin;
      background: rgba(14, 14, 18, .94); color: #e8e8ec;
      border: 1px solid rgba(255, 255, 255, .08);
      box-shadow: 0 16px 40px rgba(0, 0, 0, .55);
      backdrop-filter: blur(12px);
      font: 13px/1.35 system-ui, -apple-system, sans-serif;
      display: none; cursor: default; user-select: none;
    }
    .vx-pop.open { display: block; }
    #uniplayer .vx-btn svg { fill: none; }
    #uniplayer .vx-pop { width: min(300px, calc(100% - 24px)); box-sizing: border-box; padding: 12px; }
    .vx-pop [hidden] { display: none !important; }
    .vx-s { display: grid; grid-template-columns: 104px 1fr 40px; align-items: center; gap: 6px; margin: 4px 0; min-height: 22px; color: #b9bac3; }
    .vx-s b { color: #fff; font-weight: 600; text-align: right; font-variant-numeric: tabular-nums; white-space: nowrap; font-size: 12px; }
    .vx-s.vx-pick { grid-template-columns: 104px 1fr; }
    .vx-pop select { width: 100%; min-width: 0; background: rgba(255, 255, 255, .08); color: #e8e8ec; border: 0; border-radius: 6px; padding: 4px 6px; font: inherit; }
    .vx-pop select option, .vx-pop select optgroup { background: #1c1c22; }
    .vx-pop .vx-line { margin: 5px 0; }
    .vx-pop .vx-row { margin: 6px 0; }
    .vx-pop .vx-head { margin-bottom: 6px; }
    .vx-nav { display: flex; gap: 4px; margin-bottom: 8px; }
    .vx-navb { display: flex; align-items: center; justify-content: center; flex: 1; height: 30px; border: 0; border-radius: 8px; background: rgba(255, 255, 255, .06); color: #e8e8ec; cursor: pointer; padding: 0; }
    #uniplayer .vx-navb svg { width: 20px; height: 20px; fill: none; }
    .vx-back { margin-bottom: 6px; }
    .vx-btn2 { display: block; width: 100%; margin: 4px 0 8px; border: 0; border-radius: 8px; padding: 6px; background: var(--kp-accent, #2ecc71); color: var(--up-on-accent, #fff); font: inherit; cursor: pointer; }
    .vx-head { display: flex; align-items: center; justify-content: space-between; font-weight: 600; font-size: 14px; margin-bottom: 8px; }
    .vx-row { margin: 9px 0; }
    .vx-off { opacity: .4; pointer-events: none; }
    .vx-lab { display: flex; justify-content: space-between; margin-bottom: 4px; color: #b9bac3; }
    .vx-lab b { color: #fff; font-weight: 600; font-variant-numeric: tabular-nums; }
    .vx-pop input[type=range] { width: 100%; margin: 0; accent-color: var(--kp-accent, #2ecc71); cursor: pointer; }

    .vx-seg { display: flex; flex-wrap: wrap; gap: 4px; background: rgba(255, 255, 255, .06); border-radius: 8px; padding: 3px; }
    .vx-seg button { flex: 1; border: 0; border-radius: 6px; padding: 5px 0; background: transparent; color: #c9cad2; font: inherit; cursor: pointer; }
    .vx-seg button:hover { background: rgba(255, 255, 255, .08); }
    .vx-seg button.on { background: var(--kp-accent, #2ecc71); color: var(--up-on-accent, #fff); }

    .vx-switch { position: relative; width: 36px; height: 20px; flex: none; cursor: pointer; }
    .vx-switch input { position: absolute; opacity: 0; inset: 0; margin: 0; cursor: pointer; }
    .vx-switch i { position: absolute; inset: 0; border-radius: 10px; background: rgba(255, 255, 255, .18); transition: background .15s; pointer-events: none; }
    .vx-switch i::after { content: ""; position: absolute; top: 2px; left: 2px; width: 16px; height: 16px; border-radius: 50%; background: #fff; transition: transform .15s; }
    .vx-switch input:checked + i { background: var(--kp-accent, #2ecc71); }
    .vx-switch input:checked + i::after { background: var(--up-on-accent, #fff); }
    .vx-switch input:checked + i::after { transform: translateX(16px); }

    .vx-more { margin-top: 6px; }
    .vx-more > summary { cursor: pointer; color: #b9bac3; padding: 4px 0; font-weight: 600; list-style-position: inside; }
    .vx-more > summary:hover { color: #fff; }
    .vx-more[open] > summary { margin-bottom: 2px; }
    .vx-note { margin: 4px 0 6px; color: #8f909a; font-size: 12px; }
    .vx-line { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 9px 0; color: #b9bac3; }
    .vx-sep { height: 1px; background: rgba(255, 255, 255, .08); margin: 10px 0; }
    .vx-pop kbd { font: 11px ui-monospace, monospace; padding: 1px 4px; border-radius: 4px; background: rgba(255, 255, 255, .1); color: #ddd; }
    .vx-foot { display: flex; align-items: flex-end; justify-content: space-between; gap: 8px; margin-top: 10px; padding-top: 10px;
      border-top: 1px solid rgba(255, 255, 255, .08); color: #8f909a; font-size: 12px; font-variant-numeric: tabular-nums; }
    .vx-foot .err { color: #ff8a80; }
    .vx-reset { border: 0; background: none; color: #b9bac3; font: inherit; cursor: pointer; padding: 0; flex: none; }
    .vx-reset:hover { color: #fff; text-decoration: underline; }
    .vx-confirm { color: #ffb4a8; }
    .vx-confirm[hidden] { display: none; }

    .vx-lvls { display: flex; flex-direction: column; gap: 4px; }
    .vx-lvl { display: flex; flex-direction: column; align-items: flex-start; gap: 1px; border: 0; border-radius: 8px; padding: 6px 9px; text-align: left;
      background: rgba(255, 255, 255, .06); color: #c9cad2; font: inherit; cursor: pointer; }
    .vx-lvl b { font-weight: 600; color: #e8e8ec; }
    .vx-lvl span { font-size: 12px; color: #8f909a; }
    .vx-lvl:hover { background: rgba(255, 255, 255, .1); }
    .vx-lvl.on { background: var(--kp-accent, #2ecc71); }
    .vx-lvl.on b, .vx-lvl.on span { color: var(--up-on-accent, #fff); }
    .vx-lvl:disabled { opacity: .35; cursor: default; }

    .vx-toast {
      position: absolute; top: 20px; left: 50%; transform: translateX(-50%); z-index: 61;
      padding: 7px 14px; border-radius: 8px; background: rgba(0, 0, 0, .8); color: #fff;
      font: 14px/1.3 system-ui, sans-serif; pointer-events: none;
    }
  `);

  // ======================================================================
  // Основа панелей
  // ======================================================================
  const svg = (body) => '<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' + body + '</svg>';

  // id -> { btn: имя кнопки, index, title, key: подсказка клавиши, icon, build() -> html, bind(pop), sync(pop), lit(), err(), reset: ключи }
  // порядок совпадает с порядком кнопок в ряду
  const PANELS = {};
  const POP = {};          // построенные панели
  const BTN = {};          // их кнопки (в ряду плеера или пока нигде: узкий плеер)
  let ui = null;           // { player, btn, pop } кнопки ✦: подсказки, Escape
  let openId = null;
  let narrow = false;      // кнопки групп не помещаются в ряд: открываются из ✦
  let lastError = '';

  const esc = (t) => String(t).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
  const tip = (k) => (TIPS[k] ? ` title="${esc(TIPS[k].replace(/⌥/g, MOD))}"` : '');
  const seeAttr = (k, dep) => `data-see="${dep ? k + ' ' + dep : k}"`;
  const depAttr = (dep) => (dep ? ` data-dep="${dep}"` : '');

  const slider = (k, name, { dep, min = 0, max = 100, step = 1 } = {}) =>
    `<div class="vx-s" ${seeAttr(k, dep)}${depAttr(dep)}${tip(k)}><span>${name}</span><input type="range" min="${min}" max="${max}" step="${step}" data-k="${k}"><b data-val="${k}"></b></div>`;
  const sw = (k, name, { dep, tipKey = k } = {}) =>
    `<div class="vx-line" ${seeAttr(k, dep)}${depAttr(dep)}${tip(tipKey)}><span>${name}</span><label class="vx-switch"><input type="checkbox" data-k="${k}"><i></i></label></div>`;
  const seg = (k, name, opts, { dep, tipKey = k } = {}) =>
    `<div class="vx-row" ${seeAttr(k, dep)}${depAttr(dep)}${tip(tipKey)}>${name ? `<div class="vx-lab"><span>${name}</span></div>` : ''}<div class="vx-seg" data-seg="${k}">${opts.map(([v, n]) => `<button type="button" data-v="${v}">${n}</button>`).join('')}</div></div>`;
  // разделы с одним name браузер держит открытым по одному: панель не растягивается
  const sect = (panel, title, body, { open = false, flag = '' } = {}) =>
    `<details class="vx-more" data-see-box name="vx-${panel}"${open ? ' open' : ''}${flag ? ` data-flag="${flag}"` : ''}><summary>${title}</summary>${body}</details>`;
  const headHtml = (title, k, hint) =>
    `<div class="vx-head"${k ? tip(k) : ''}><span>${title}</span>${k ? `<label class="vx-switch"${hint ? ` title="${hint}"` : ''}><input type="checkbox" data-k="${k}"><i></i></label>` : ''}</div>`;
  const footHtml = () =>
    `<div class="vx-foot" data-see-box><span data-stat data-see="stat"></span><button type="button" class="vx-reset" data-see="reset" data-reset${tip('reset')}>Сбросить</button></div>`;

  // кто исполняет изменение настройки: у плавности и зон свои побочные действия
  const setAny = (k, v) => (/^(frc|rf|tl)/.test(k) ? frcSet : /^(zn|nn|zb)/.test(k) ? znSet : set)(k, v);
  const typed = (k, v) => (typeof DEFAULTS[k] === 'boolean' ? !!+v : typeof DEFAULTS[k] === 'number' ? +v : v);

  function buildPanel(id) {
    const p = PANELS[id];
    const pop = document.createElement('div');
    pop.className = 'vx-pop vx-pop-' + id;
    pop.innerHTML = (id === 'main' ? '' : `<button type="button" class="vx-reset vx-back" data-open="main" hidden>‹ Картинка</button>`) + p.build();
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'wheel', 'keydown', 'keyup', 'touchstart', 'touchend']) {
      pop.addEventListener(ev, (e) => e.stopPropagation());
    }
    pop.querySelectorAll('input[type=range][data-k]').forEach((r) => {
      r.addEventListener('input', () => setAny(r.dataset.k, +r.value));
      r.addEventListener('dblclick', () => setAny(r.dataset.k, DEFAULTS[r.dataset.k]));
    });
    pop.querySelectorAll('input[type=checkbox][data-k]').forEach((c) => c.addEventListener('change', () => setAny(c.dataset.k, c.checked)));
    pop.querySelectorAll('select[data-k]').forEach((el) => el.addEventListener('change', () => setAny(el.dataset.k, typed(el.dataset.k, el.value))));
    pop.querySelectorAll('[data-seg] button').forEach((b) => b.addEventListener('click', () => { const k = b.parentNode.dataset.seg; setAny(k, typed(k, b.dataset.v)); }));
    pop.querySelectorAll('details[data-flag]').forEach((d) => d.addEventListener('toggle', () => { put(d.dataset.flag, d.open); save(); }));
    pop.addEventListener('click', (e) => {
      const b = e.target.closest && e.target.closest('[data-open]');
      if (b) openPanel(b.dataset.open);
    }, true);
    const rs = pop.querySelector('[data-reset]');
    if (rs) rs.addEventListener('click', () => resetPanel(id));
    if (p.bind) p.bind(pop);
    SEE.watch(pop, p.see);
    return pop;
  }

  // «Сбросить»: только ключи этой панели; выключатели on, hdr, frc, шторка и кнопки групп не трогаются
  function resetPanel(id) {
    for (const k of PANELS[id].reset) if (RAW[k] !== DEFAULTS[k]) setAny(k, DEFAULTS[k]);
    if (st) resetEase(st);
    syncUi();
  }

  function syncPop(pop) {
    pop.querySelectorAll('[data-k]').forEach((el) => {
      const k = el.dataset.k;
      if (el.type === 'checkbox') el.checked = !!S[k]; else el.value = S[k];
    });
    pop.querySelectorAll('[data-val]').forEach((el) => { const k = el.dataset.val; el.textContent = (FMT[k] || FMT.pct)(S[k]); });
    pop.querySelectorAll('[data-seg]').forEach((g) => { const k = g.dataset.seg; g.querySelectorAll('button').forEach((b) => b.classList.toggle('on', typed(k, b.dataset.v) === S[k])); });
    pop.querySelectorAll('[data-dep]').forEach((r) => { r.hidden = !S[r.dataset.dep]; });
    const back = pop.querySelector('.vx-back');
    if (back) back.hidden = !narrow;
  }
  const signed = (v) => (v > 0 ? '+' : '') + v;
  const FMT = {
    pct: (v) => v + '%', bgamma: signed, bcontrast: signed, bsat: signed, frcAdj: signed,
    hdrCeil: (v) => '×' + (v / 10).toFixed(1),
    frcClean: (v) => (v === 0 ? 'плавность' : v === 100 ? 'чистота' : v + '%'),
  };

  function setStat(pop, lines, err) {
    const el = pop.querySelector('[data-stat]');
    if (!el) return;
    el.textContent = '';
    el.classList.toggle('err', !!err);
    lines.forEach((t, i) => { if (i) el.appendChild(document.createElement('br')); el.appendChild(document.createTextNode(t)); });
  }
  // строки состояния без чисел: общие для всех панелей; null = всё в порядке
  function stateLines() {
    if (lastError) return ['Ошибка: ' + lastError];
    if (!st || !S.on) return [S.on ? 'Ждём видео…' : 'Выключено'];
    if (st.eased.includes('canvas')) return ['Компьютер не успевает: показано обычное видео, обработка вернётся сама'];
    if (st.eased.length) return ['Компьютер не успевает, временно убрано: ' + easeText(st)];
    return null;
  }

  function panelTick() {
    if (!openId || !POP[openId]) return;
    const p = PANELS[openId];
    if (p.tick) p.tick(POP[openId]);
  }
  function syncUi() {
    for (const id in BTN) {
      const p = PANELS[id];
      BTN[id].classList.toggle('is-on', !!(p.lit && p.lit()));
      BTN[id].classList.toggle('is-err', !!(p.err && p.err()));
    }
    if (!openId || !POP[openId]) return;
    const pop = POP[openId];
    syncPop(pop);
    const p = PANELS[openId];
    if (p.sync) p.sync(pop);
    panelTick();
  }
  function frcSyncUi() { syncUi(); }

  function openPanel(id) {
    if (id && !POP[id]) return;
    openId = id;
    for (const k in POP) POP[k].classList.toggle('open', k === id);
    if (id !== 'hfx') clearAsk = false;
    if (id) syncUi();
  }

  function newButton(h, id) {
    const p = PANELS[id];
    const btn = document.createElement(h.up ? 'div' : 'button');
    if (!h.up) { btn.type = 'button'; btn.className = 'control-button vx-btn'; } else btn.className = 'vx-btn';
    btn.setAttribute('aria-label', p.title);
    btn.title = p.title + (p.key ? ` (${MOD}${p.key} вкл/выкл)` : '');
    btn.innerHTML = p.icon;
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick']) btn.addEventListener(ev, (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => { e.stopPropagation(); openPanel(openId === id ? null : id); });
    return btn;
  }
  function dropPanel(h, id) {
    if (openId === id) openId = null;
    if (BTN[id]) { BTN[id].remove(); delete BTN[id]; if (h) HOST.dropButton(h, PANELS[id].btn); }
    if (POP[id]) { POP[id].remove(); delete POP[id]; }
  }
  function dropPanels(h) {
    for (const id in PANELS) dropPanel(h, id);
    ui = null; openId = null;
  }

  // хватает ли ряда управления на кнопки всех включённых групп. Считается без самих кнопок групп, поэтому туда-обратно не прыгает
  function fitRow(h, n) {
    if (!h.up || !n) return true;
    const tpl = h.up.art && h.up.art.template;
    if (!tpl || !tpl.$controlsLeft || !tpl.$controlsRight) return !narrow;
    const row = tpl.$controlsLeft.parentElement;
    if (!row.clientWidth) return !narrow;
    const skip = new Set(Object.keys(PANELS).filter((id) => id !== 'main').map((id) => 'art-control-' + PANELS[id].btn));
    skip.add('art-control-timeleft');
    let sum = 0, one = 0;
    for (const box of [tpl.$controlsLeft, tpl.$controlsRight]) {
      for (const c of box.children) {
        if ([...c.classList].some((x) => skip.has(x))) continue;
        sum += c.offsetWidth;
        if (box === tpl.$controlsRight && c.offsetWidth && (!one || c.classList.contains('art-control-' + PANELS.main.btn))) one = c.offsetWidth;
      }
    }
    return sum + n * (one || 44) + 8 <= row.clientWidth;
  }

  let sizeSeen = null, sizeFrame = 0;
  function watchSize(root) {
    if (typeof ResizeObserver !== 'function' || (sizeSeen && sizeSeen.root === root)) return;
    if (sizeSeen) sizeSeen.ro.disconnect();
    const ro = new ResizeObserver(() => { cancelAnimationFrame(sizeFrame); sizeFrame = requestAnimationFrame(() => { const h = HOST.find(); if (h && ui) mountPanels(h); }); });
    ro.observe(root);
    sizeSeen = { root, ro };
  }
  function unwatchSize() { cancelAnimationFrame(sizeFrame); if (sizeSeen) sizeSeen.ro.disconnect(); sizeSeen = null; }

  // раз в секунду, при смене группы и размера: кнопки и панели по включённым группам
  function mountPanels(h) {
    frcExpose();
    const player = h.root;
    if (ui && (ui.player !== player || !ui.btn.isConnected || !player.contains(ui.pop))) dropPanels(h);
    if (!ui) {
      const btn = newButton(h, 'main');
      if (!HOST.addButton(h, btn, PANELS.main.btn, PANELS.main.index)) return;
      BTN.main = btn;
      POP.main = buildPanel('main');
      if (h.up) HOST.isolate(POP.main);
      player.appendChild(POP.main);
      ui = { player, btn, pop: POP.main };
      watchSize(player);
    }
    let changed = false;
    const ids = Object.keys(PANELS).filter((id) => id !== 'main');
    for (const id of ids) {
      const on = groupOn(id);
      if (on && !POP[id]) {
        BTN[id] = newButton(h, id);
        POP[id] = buildPanel(id);
        if (h.up) HOST.isolate(POP[id]);
        player.appendChild(POP[id]);
        if (PANELS[id].mounted) PANELS[id].mounted(POP[id]);
        changed = true;
      } else if (!on && POP[id]) { dropPanel(h, id); changed = true; }
    }
    const live = ids.filter((id) => POP[id]);
    const fit = fitRow(h, live.length);
    for (const id of live) {
      const btn = BTN[id];
      if (fit && !btn.isConnected) { HOST.addButton(h, btn, PANELS[id].btn, PANELS[id].index); changed = true; }
      else if (!fit && btn.isConnected) { HOST.dropButton(h, PANELS[id].btn); btn.remove(); changed = true; }
    }
    if (narrow !== !fit) { narrow = !fit; changed = true; }
    if (changed) {
      const nav = POP.main.querySelector('[data-nav]');
      nav.hidden = !(narrow && live.length);
      nav.innerHTML = narrow ? live.map((id) => `<button type="button" class="vx-navb" data-open="${id}" title="${esc(PANELS[id].title)}" aria-label="${esc(PANELS[id].title)}">${PANELS[id].icon}</button>`).join('') : '';
      syncUi();
    }
  }

  // ======================================================================
  // ✦ Картинка
  // ======================================================================
  // Значок «sparkles» из Lucide (lucide.dev), ISC License, Copyright (c) Lucide Contributors. Permission to use, copy, modify, and/or distribute this software
  // for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
  // THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE.
  const ICON = svg('<path d="M9.937 15.5A2 2 0 0 0 8.5 14.063l-6.135-1.582a.5.5 0 0 1 0-.962L8.5 9.936A2 2 0 0 0 9.937 8.5l1.582-6.135a.5.5 0 0 1 .963 0L14.063 8.5A2 2 0 0 0 15.5 9.937l6.135 1.581a.5.5 0 0 1 0 .964L15.5 14.063a2 2 0 0 0-1.437 1.437l-1.582 6.135a.5.5 0 0 1-.963 0z"/><path d="M20 3v4"/><path d="M22 5h-4"/><path d="M4 17v2"/><path d="M5 18H3"/>');
  const RADIUS_PICK = ['Мелкие', 'Средние', 'Крупные'];
  const SCALER_LIST = [[0, 'Как в браузере'], [2, 'Чёткое (Lanczos)'], [4, 'Самое резкое (RAVU)'], [1, 'Среднее (бикубическое), из «Тонкой настройки»']];

  // под списком увеличения: что происходит сейчас (по этому видно, доходит ли до телевизора 4K)
  function scalerText() {
    if (!st || !st.outW || !S.on) return '';
    // 1–2 точки разницы = округление, а не увеличение
    if (st.needW <= st.vw + 2) return 'Сейчас увеличивать нечего: видео не меньше экрана';
    if (st.outW <= st.vw) {       // холст упёрся в потолок, свой способ не действует
      return 'Сейчас кадр дотягивает браузер' + (st.needW > st.baseW + 2 && st.baseW <= st.vw + 2 ? ': полосы убраны, видео и так не меньше экрана' : '');
    }
    const rest = st.needW > st.outW + 2 ? ', остаток дотягивает браузер' : '';
    if (S.scaler === 4 && effScaler(frcPlan(st) > 0) !== 4) return 'Сейчас работает Lanczos: ' + (st.eased.includes('scaler') ? 'компьютер не успевает' : 'включена плавность') + rest;
    return `Сейчас: видео ${st.vw}×${st.vh}, вывод ${st.outW}×${st.outH}${rest}`;
  }

  PANELS.main = {
    btn: 'a-vx', index: 12, title: 'Картинка', key: 'E', icon: ICON, see: 'main',
    reset: ['auto', 'detail', 'sharp', 'shadows', 'vibr', 'vibrance', 'ml', 'volume', 'dehazeOn', 'dehaze', 'tone', 'bgamma', 'bcontrast', 'bsat', 'grain', 'scaler'],
    lit: () => S.on && !lastError,
    err: () => !!lastError,
    build: () => `${headHtml('Картинка', 'on')}
      <div class="vx-nav" data-nav hidden></div>
      <div class="vx-body">
        ${sw('auto', 'Подстраиваться под сцену')}
        ${slider('detail', 'Чёткость')}
        ${slider('sharp', 'Резкость')}
        ${slider('shadows', 'Тени')}
        ${sw('vibr', 'Живые цвета')}
        ${slider('vibrance', 'Сила', { dep: 'vibr' })}
        ${sect('main', 'Ещё', `
          ${sw('ml', 'Объём')}${slider('volume', 'Сила', { dep: 'ml' })}
          ${sw('dehazeOn', 'Убирать дымку')}${slider('dehaze', 'Сила', { dep: 'dehazeOn' })}
          ${sw('tone', 'Свет и контраст')}
          ${slider('bgamma', 'Яркость', { dep: 'tone', min: -100 })}
          ${slider('bcontrast', 'Контраст', { dep: 'tone', min: -100 })}
          ${slider('bsat', 'Насыщенность', { dep: 'tone', min: -100 })}
          ${slider('grain', 'Зерно')}
          <div class="vx-s vx-pick" ${seeAttr('scaler')}${tip('scaler')}><span>Увеличение</span><select data-k="scaler">${SCALER_LIST.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</select></div>
          <div class="vx-note" data-scnow ${seeAttr('scaler')}></div>`,
          { open: S.more, flag: 'more' })}
      </div>
      ${footHtml()}`,
    sync(pop) {
      pop.querySelector('.vx-body').classList.toggle('vx-off', !S.on);
      const bic = pop.querySelector('option[value="1"]');
      bic.hidden = bic.disabled = S.scaler !== 1;
      pop.querySelector('[data-scnow]').textContent = scalerText();
    },
    tick(pop) {
      pop.querySelector('[data-scnow]').textContent = scalerText();
      const lines = stateLines();
      if (!S.nums || lastError || !st || !S.on) return setStat(pop, lines || [], lastError);
      const dropped = droppedOf(st) - st.dropped0;
      const out = lines || [];
      if (st.pass) out.push(st.hIdleOn ? 'HDR ждёт источник: показано исходное видео' : 'нейтрально: показано исходное видео, GPU не занят');
      else out.push(`${st.msSrc === 'gpu' ? 'GPU' : '≈'} ${st.ms.toFixed(1)} мс из ${st.fi.toFixed(1)} мс на кадр`, `обработка ${st.pw}×${st.ph} → вывод ${st.outW}×${st.outH}`);
      out.push(`пропуск: ${droppedRecent(st)} за ${DROP_WINDOW / 1000} с, ${dropped} всего`);
      if (S.pf && st.pageFilter && !st.pass) out.push('фильтр страницы перенесён на холст');
      if (S.dehazeOn && st.dh) out.push(`дымка: A = (${st.dh.A.map((x) => x.toFixed(2)).join(', ')}) · t̄ ${st.dh.tmean.toFixed(2)}`);
      if (S.auto && st.scene) {
        out.push(`сцена: яркость ${Math.round(st.scene.mean * 100)}% · чёрный ${Math.round(st.scene.p1 * 100)}%`);
        out.push(`авто: тени ×${st.A.shadowMul.toFixed(1)} · чёткость ×${st.A.detailMul.toFixed(1)} · чёрная точка ${(st.A.blackPt * 100).toFixed(1)}%`);
      }
      setStat(pop, out, false);
    },
  };

  // эти настройки меняют цену кадра: после правки облегчение начинается заново
  const EASE_KEYS = ['sharpMode', 'ml', 'fineOn', 'fine', 'volume', 'dehazeOn', 'autoEase', 'scaler', 'chroma', 'vibr', 'on', 'hdr', 'split'];

  const NOTE = { on: 'обработка', hdr: 'HDR', split: 'шторка', auto: 'автоподстройка', autoEase: 'облегчение', ml: 'многослойная чёткость', dehazeOn: 'дымка' };

  function set(k, val) {
    if (NOTE[k] && S[k] !== val) easeNote(NOTE[k] + (val ? ': вкл' : ': выкл'));
    put(k, val);
    if (/^g[A-Z]/.test(k)) { groupSync(); const h = HOST.find(); if (h && ui) mountPanels(h); }
    if (st && EASE_KEYS.includes(k)) resetEase(st);
    if (k === 'hdr' && val) hdrBad = '';         // новая попытка включить extended-холст
    save();
    syncUi();
    if (k === 'on' && val && st && st.dead) { gpuTry = 0; revive(st); }
    if (k === 'pf') syncPageFilter();
    kick();
  }

  PANELS.fine = {
    btn: 'a-vxt', index: 12.1, title: 'Тонкая настройка', see: 'fine',
    // Значок «sliders-vertical» из Lucide (lucide.dev), ISC License, Copyright (c) Lucide Contributors. Permission to use, copy, modify, and/or distribute this software
    // for any purpose with or without fee is hereby granted, provided that the above copyright notice and this permission notice appear in all copies.
    // THE SOFTWARE IS PROVIDED "AS IS" AND THE AUTHOR DISCLAIMS ALL WARRANTIES WITH REGARD TO THIS SOFTWARE.
    icon: svg('<path d="M4 21v-7M4 10V3M12 21v-9M12 8V3M20 21v-5M20 12V3M2 14h4M10 8h4M18 16h4"/>'),
    reset: ['radius', 'sharpMode', 'fineOn', 'fine', 'chroma', 'chromaK', 'deband', 'scalerK', 'snap', 'pf', 'bypass'],
    build: () => `${headHtml('Тонкая настройка')}
      <div class="vx-note">Эти настройки меняют картинку мало. Если разницы не видно, оставьте как есть.</div>
      <div class="vx-body">
        ${sect('fine', 'Резкость', `
          ${seg('radius', 'Размер деталей у «Чёткости»', RADIUS_PICK.map((n, i) => [i, n]))}
          ${seg('sharpMode', 'Вид резкости', [[0, 'Обычная'], [1, 'Сильная']])}
          ${sw('fineOn', 'Фактура')}${slider('fine', 'Сила', { dep: 'fineOn' })}`, { open: true })}
        ${sect('fine', 'Цвет и градиенты', `
          ${sw('chroma', 'Чёткие границы цвета')}${slider('chromaK', 'Сила', { dep: 'chroma' })}
          ${sw('deband', 'Убирать ступеньки на градиентах')}`)}
        ${sect('fine', 'Увеличение', `
          <div class="vx-line" ${seeAttr('scaler')}${tip('bicubic')}><span>Среднее (бикубическое)</span><label class="vx-switch"><input type="checkbox" data-bicubic><i></i></label></div>
          ${slider('scalerK', 'Сила способа увеличения', { dep: 'scaler' })}`)}
        ${sect('fine', 'Технические', `
          ${sw('snap', 'По точкам экрана')}
          ${sw('pf', 'Учитывать фильтры сайта')}
          ${sw('bypass', 'Без обработки показывать само видео')}`)}
      </div>
      ${footHtml()}`,
    bind(pop) { pop.querySelector('[data-bicubic]').addEventListener('change', (e) => set('scaler', e.target.checked ? 1 : DEFAULTS.scaler)); },
    sync(pop) {
      pop.querySelector('[data-bicubic]').checked = S.scaler === 1;
      pop.querySelector('.vx-body').classList.toggle('vx-off', !S.on);
    },
    tick(pop) { setStat(pop, stateLines() || [], lastError); },
  };

  const hdrLit = () => S.on && S.hdr && hdrAvail() && !hdrBad;

  PANELS.hdr = {
    btn: 'a-vxh', index: 12.2, title: 'HDR', key: 'H', see: 'hdr',
    icon: svg('<rect x="1.5" y="6" width="21" height="12" rx="2.5"/><text x="12" y="14.8" text-anchor="middle" font-size="7.5" font-weight="700" fill="currentColor" stroke="none">HDR</text>'),
    reset: ['hdrStr', 'hdrFire', 'hdrGlow', 'hdrCeil', 'hdrIdle', 'hdrZone', 'hdrCs', 'hdrSnd', 'hdrSplit'],
    lit: hdrLit,
    build: () => `${headHtml('HDR', 'hdr')}
      <div class="vx-note" data-hdr-note></div>
      <div class="vx-body">
        ${slider('hdrStr', 'Блики')}
        ${slider('hdrFire', 'Огонь и вспышки')}
        ${slider('hdrGlow', 'Свечение')}
        ${slider('hdrCeil', 'Предел яркости', { min: 15, max: 40 })}
        ${sect('hdr', 'Ещё', `
          ${sw('hdrZone', 'Не трогать субтитры')}
          ${sw('hdrCs', 'Темнее вокруг огня')}
          ${sw('hdrSnd', 'Вспышка по звуку')}
          ${sw('hdrSplit', 'Шторка: слева без HDR')}
          ${sw('hdrIdle', 'Отдыхать без огня и бликов')}`)}
      </div>
      ${footHtml()}`,
    sync(pop) {
      const av = hdrAvail(), note = pop.querySelector('[data-hdr-note]');
      pop.querySelector('.vx-body').classList.toggle('vx-off', !av || !S.on);
      note.textContent = hdrBad ? 'HDR выключен: ' + hdrBad : av ? '' : 'Этот экран не показывает HDR';
      note.hidden = !note.textContent;
    },
    tick(pop) {
      const out = stateLines() || [];
      if (S.nums && st && S.on && S.hdr && hdrWant() && !st.pass && !st.eased.includes('hdr') && !st.eased.includes('canvas')) {
        if (S.hdrStr <= 0 && S.hdrFire <= 0) out.push('блики и огонь 0, как без HDR');
        else if (st.hIdleOn) out.push('в кадре нет источников, обычный холст');
        else if (st.hdrCfg) {
          const pk = st.hPeak.reduce((m, [, g]) => Math.max(m, g), 1);
          out.push(`пик ×${pk.toFixed(1)} из ×${hdrCeil().toFixed(1)} · поднято ${(st.hArea * 100).toFixed(1)}% кадра · порог ${hdrLo(st.T).toFixed(2)}`);
          if (st.hFire > 0.002 || st.hFlash > 0.002) out.push(`огонь ${(st.hFire * 100).toFixed(1)}% кадра · вспышка ${(st.hFlash * 100).toFixed(1)}% кадра`);
        }
        if (S.hdrIdle && st.hAllMs > 2000) out.push(`по требованию: ${st.hIdleOn ? 'отдыхает' : 'работает'} · отдых ${Math.round(st.hIdleMs / st.hAllMs * 100)}% за ~30 с · просыпался ${st.hWake} раз`);
        if (S.hdrSnd) out.push(st.snd && st.snd.live ? `звук ↔ вспышка: ударов ${st.snd.n}` : 'звук ↔ вспышка: нет звука от дополнения «Плеер: звук»');
      }
      setStat(pop, out, lastError);
    },
  };

  const HFX_ON = ['xBloom', 'xStreak', 'xAfter', 'xHeat', 'xDirt', 'xRays', 'hdrPre'];

  PANELS.hfx = {
    btn: 'a-vxe', index: 12.3, title: 'Эффекты HDR', see: 'film',
    icon: svg('<circle cx="12" cy="12" r="3"/><path d="M1.5 12h5M17.5 12h5M12 5v1.5M12 17.5V19M7.4 7.4l1 1M15.6 15.6l1 1M16.6 7.4l-1 1M8.4 15.6l-1 1"/>'),
    reset: ['xBloom', 'xBloomV', 'xStreak', 'xStreakV', 'xStreakL', 'xAfter', 'xAfterL', 'xHeat', 'xHeatV', 'xDirt', 'xDirtV', 'xRays', 'xRaysV', 'xRaysL', 'hdrPre', 'hdrMask', 'hdrRing'],
    lit: () => hdrLit() && HFX_ON.some((k) => S[k]),
    build: () => `${headHtml('Эффекты HDR')}
      <div class="vx-note" data-hfx-note></div>
      <button type="button" class="vx-btn2" data-hdr-on hidden>Включить HDR</button>
      <div class="vx-body">
        ${sect('hfx', 'Свет', `
          ${sw('xStreak', 'Полосы от огней')}${slider('xStreakV', 'Сила', { dep: 'xStreak' })}${slider('xStreakL', 'Длина', { dep: 'xStreak' })}
          ${sw('xBloom', 'Ореол взрыва')}${slider('xBloomV', 'Сила', { dep: 'xBloom' })}
          ${sw('xRays', 'Лучи')}${slider('xRaysV', 'Сила', { dep: 'xRays' })}${slider('xRaysL', 'Длина', { dep: 'xRays' })}`, { open: true })}
        ${sect('hfx', 'Огонь и линза', `
          ${sw('xAfter', 'След искр')}${slider('xAfterL', 'Длина', { dep: 'xAfter' })}
          ${sw('xHeat', 'Жар огня')}${slider('xHeatV', 'Сила', { dep: 'xHeat' })}
          ${sw('xDirt', 'Грязная линза')}${slider('xDirtV', 'Сила', { dep: 'xDirt' })}
          ${sw('hdrPre', 'Темнее перед ударом')}
          <div class="vx-note" data-see="hdrPre">Нужны включённая плавность и дополнение «Плеер: звук».</div>`)}
        ${sect('hfx', 'Для проверки', `
          ${sw('hdrMask', 'Показать, что стало ярче')}
          ${sw('hdrRing', `Записывать для пометок <kbd>${MOD}B</kbd>`)}
          <div class="vx-line" data-see="hdrRing"><span data-marks-n></span>
            <span><button type="button" class="vx-reset" data-act="export">Выгрузить</button> · <button type="button" class="vx-reset" data-act="clear">Очистить</button></span></div>
          <div class="vx-line vx-confirm" data-marks-confirm data-see="hdrRing" hidden><span>Удалить все пометки без возврата?</span>
            <span><button type="button" class="vx-reset" data-act="clear-yes">Удалить</button> · <button type="button" class="vx-reset" data-act="clear-no">Отмена</button></span></div>`)}
      </div>
      ${footHtml()}`,
    bind(pop) {
      pop.querySelector('[data-hdr-on]').addEventListener('click', () => set('hdr', true));
      pop.querySelectorAll('[data-act]').forEach((b) => b.addEventListener('click', () => {
        const a = b.dataset.act;
        if (a === 'export') exportMarks();
        else if (a === 'clear') { if (markCount) { clearAsk = true; syncUi(); } }
        else if (a === 'clear-no') { clearAsk = false; syncUi(); }
        else if (a === 'clear-yes') clearMarks();
      }));
    },
    sync(pop) {
      const av = hdrAvail(), note = pop.querySelector('[data-hfx-note]');
      note.textContent = !av ? 'Этот экран не показывает HDR, эффекты не работают' : !S.hdr ? 'HDR выключен, эффекты не работают' : '';
      note.hidden = !note.textContent;
      pop.querySelector('[data-hdr-on]').hidden = !av || S.hdr;
      pop.querySelector('.vx-body').classList.toggle('vx-off', !av || !S.hdr || !S.on);
      pop.querySelector('[data-marks-n]').textContent = `Пометок: ${markCount}`;
      pop.querySelector('[data-marks-confirm]').hidden = !(clearAsk && markCount);
      pop.querySelector('[data-act="export"]').disabled = !markCount;
    },
    tick(pop) { setStat(pop, stateLines() || [], lastError); },
  };

  // ---- отладка под курсором (при включённой маске HDR) ---------------------------------------------------------------
  let dbgEl = null;
  const f2 = (x) => (Number.isFinite(x) ? x.toFixed(2) : '–');
  const DBG_NAMES = ['L', 'B', 'C', 'H', 'MX', 'mean', 'clip', 'bright', 'edge', 'mxb', 'hotF', 'fireB', 'rise', 'hwr', 'hwb', 'bg', 'fireD', 'riseW', 'slow', 'ha',
    'th', 'pres', 'con', 'txt', 'spec', 'comp', 'mk', 'fireCtx', 'gate', 'loc', 'flash', 'mS', 'mDome', 'mFl', 'mFire', 'lvl', 'lvlS', 'g', 'fAtt', 'fAttT', 'c1', 'ring', 'dd', 'domeF', 'src'];
  function dbgLines(cur, v) {
    const [L, B, C, H, MX, mean, clip, bright, edge, mxb, hotF, fireB, rise, hwr, hwb, bg, fireD, riseW, slow, ha,
      th, pres, con, txt, spec, comp, mk, fireCtx, gate, loc, flash, mS, mDome, mFl, mFire, lvl, lvlS, g, fAtt, fAttT, c1, ring, dd, domeFv, src] = v;
    const worst = (arr) => arr.filter(([, x]) => x < 0.5).map(([n]) => n).join(', ') || 'все выше 0,5';
    return [
      `пиксель: L ${f2(L)} · B ${f2(B)} · макс.канал ${f2(MX)} · хрома ${f2(C)} · оттенок ${Math.round(H * 180 / Math.PI)}°`,
      `блок: средняя ${f2(mean)} · пик B ${f2(mxb)} · ярких ${f2(bright)} · выбитых ${f2(clip)} · перепады ${f2(edge)}`,
      `порог: «огонь/вспышка» ${f2(hdrLo(cur.T))}, «блик» ${f2(HDR_LOS)} · уровень пикселя ${f2(lvl)} / ${f2(lvlS)}`,
      `блики: пятно ${f2(th)} · скопление ${f2(pres)} · контраст ${f2(con)} · близко к белому ${f2(spec)} · компактность ${f2(comp)} (плотность ${f2(c1)} / окр. ${f2(hwb)}, полоса ${f2(ring)}) · не текст ${f2(1 - txt)} → ${f2(mk)} (карта ${f2(mS)})`,
      `  не прошло: ${worst([['пятно выше своего фона', th], ['скопление ярких', pres], ['контраст с окружением', con], ['близко к белому', spec], ['компактность (не полоса)', comp], ['не текст', 1 - txt]])}`,
      `огонь: блок-огонь ${f2(fireB)} · плотность вокруг ${f2(fireD)} → ${f2(fireCtx)} (карта ${f2(mFire)})`,
      `вспышка: рост блока ${f2(rise)} (медленный фон ${f2(slow)}) → ${f2(loc)} · скачок блока ${f2(hotF)}, вокруг ${f2(riseW)} → окрестность ${f2(gate)} · источник (плотность выбитых вокруг) ${f2(src)} → ${f2(flash)} (карта ${f2(mFl)})`,
      `купол: глубина ${f2(dd)} бл. от края яркого пятна → доля подъёма ×${f2(domeFv)}`,
      `ослабление по площади: огонь ×${f2(fAtt)} · вспышка ×${f2(fAttT)} · итоговое усиление ×${f2(g)}`,
    ];
  }
  function drawDbg(cur) {
    if (!S.hdr || !S.hdrMask || !cur.dbgUv || !cur.dbgVals) { if (dbgEl) dbgEl.style.display = 'none'; return; }
    if (!dbgEl) {
      dbgEl = document.createElement('pre');
      dbgEl.style.cssText = 'position:fixed;z-index:2147483000;pointer-events:none;margin:0;padding:6px 8px;border-radius:6px;background:rgba(0,0,0,.78);color:#e8e8e8;font:11px/1.35 ui-monospace,Menlo,monospace;white-space:pre-wrap;width:max-content;max-width:min(640px,90vw)';
      document.body.appendChild(dbgEl);
    }
    const lines = dbgLines(cur, cur.dbgVals);
    dbgEl.textContent = lines.join('\n');
    const r = cur.canvas.getBoundingClientRect();
    dbgEl.style.display = 'block';
    dbgEl.style.left = Math.max(4, Math.min(innerWidth - 660, r.left + 8)) + 'px';
    dbgEl.style.top = Math.max(4, r.top + 8) + 'px';
  }
  // слушатель вешает группа «Эффекты HDR» (groups.js)
  function dbgMouse(e) {
    if (!st || st.dead || !S.hdr || !S.hdrMask) { if (dbgEl) dbgEl.style.display = 'none'; return; }
    const r = st.canvas.getBoundingClientRect();
    if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom || r.width < 2) { st.dbgUv = null; if (dbgEl) dbgEl.style.display = 'none'; return; }
    st.dbgUv = [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height];
    kick();
  }


  // ======================================================================
  // Плавность (интерполяция кадров): ресурсы, кадр, показ на частоте экрана, авто-облегчение
  // Уровни: 0 Выкл · 1 Только проезды · 2 Классика · 3 Классика+ (уточнение на 1/2 в местах, где поток неуверен) · 4 и 5 RIFE (отдельной версией).
  // Выкл = ровно прежний путь (ни ресурсов, ни проходов, ни rAF-цикла). Включено: цепочка vx считается на кадр видео, как раньше; результат
  // копируется в кольцо из двух кадров (A, B), считается поток A↔B на кадре 1/4, а на каждый кадр экрана варп рисует кадр между A и B
  // (фаза t по времени показа) и отдаёт итоговому проходу vx. Картинка идёт с отставанием на один интервал кадров видео (звук задерживает kinopub-audio).
  // ======================================================================
  const FRC_S0 = 4;                      // шаг ячеек потока на уровне 1/4 (пиксели этого уровня)
  const FRC_R = 4;                       // радиус перебора на грубейшем уровне
  const FRC_GATE = 0.035;                // «Классика+»: тонкий уровень считается только там, где остаток грубого потока выше
  const FRC_MAX = 6;                     // самый высокий уровень (4 и 5 = RIFE через ORT, если загружена модель; 6 = RIFE на кусках; иначе считаются как 3)
  const FRC_THR = [0.08, 0.22];          // разница цвета, при которой доверие к потоку падает с 1 до 0
  const FRC_NAMES = ['Выкл', 'Только проезды камеры', 'Обычная', 'Тщательная', 'Нейросеть: быстрая', 'Нейросеть: подробная', 'Нейросеть: кусками'];
  const FRC_DESC = [
    'Интерполяции нет, всё как раньше (стоимость 0).',
    'Только плавные проезды камеры; остальное повтор кадра. Самый безопасный.',
    'Поток движения на 1/4 кадра, повтор кадра там, где ему нельзя верить.',
    'Классика + уточнение потока на 1/2 кадра в проблемных местах.',
    'Нейросеть RIFE 4.25 на 1/4 кадра, поток и маска применяются в полном размере. Нужна модель (раздел ниже). Тяжело.',
    'То же на 1/2 кадра (точнее при быстром движении). Очень тяжело.',
    'Классика+ везде, а самые трудные места кадра (быстрое движение, перекрытия) считает нейросеть RIFE на WebGPU. Нужны веса (раздел «Куски RIFE» ниже). Тяжело, зависит от доли тайлов.',
  ];

  // секции панели плавности: другие модули (RIFE, потом «сетевая резкость по зонам») добавляют свои через frcAddSection / UW.__vxPanel.addSection
  // секция = { id, html, bind(el) (один раз), sync(el) (при обновлении панели) }
  const FRC_SECTIONS = [];
  function frcAddSection(sec) {
    if (FRC_SECTIONS.some((x) => x.id === sec.id)) return;
    FRC_SECTIONS.push(sec);
    if (POP.smooth) frcMountSection(sec);
  }
  // выставить наружу (UW объявлен ниже по файлу, поэтому вызывается из mountPanels, а не при разборе)
  let frcExposed = false;
  function frcExpose() {
    if (frcExposed) return;
    frcExposed = true;
    try { publish(); } catch (e) { /* без доступа извне *∕ }
  }

  // шейдеры и конвейеры создаются один раз на устройство; ошибка шейдера не роняет vx, плавность просто не включается
  function frcInit() {
    const g = gpu;
    if (g.frcP) return g.frcP;
    if (g.frcBuilding || g.frcErr) return null;
    g.frcBuilding = true;
    const { device, mk, mod } = g;
    device.pushErrorScope('validation');
    const p = {
      fp0: mk(FS_FP0, 'rgba16float'), fpn: mk(FS_FPN, 'rgba16float'), half: mk(FS_FPH, 'rgba16float'),
      flow: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_FLOW), entryPoint: 'cs' } }), warp: mk(FS_WARP, 'rgba16float'),
      stat: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_FSTAT), entryPoint: 'cs' } }),
      med: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_FMED), entryPoint: 'cs' } }),
      rfin: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_RFIN), entryPoint: 'cs' } }), rfwarp: mk(FS_RFWARP, 'rgba16float'),
    };
    device.popErrorScope().then((e) => {
      g.frcBuilding = false;
      if (e) { g.frcErr = e.message; console.error('[vx] плавность: шейдеры:', e.message); } else g.frcP = p;
      frcSyncUi();
      kick();
    });
    return null;
  }

  const frcNew = () => ({
    hz: 60, rafDt: 16.7, lastRaf: 0, rafId: 0, lastDraw: 0, miss: [], cap: 99, back: [], hold: BACK_HOLD, backT: -1e9, calmT: 0, have: false, iB: 0, pairOK: 0, tB: 0, pairDt: 41.7,
    rf: null, rfOn: false, srcN: 0, drawN: 0, srcFps: 0, outFps: 0, msFlow: 0, msDraw: 0, easeT: 0, key: '', fin: null, post: [], stat: null, statN: 0, pressure: '', skipped: 0,
    res: null, tl: null, tlOn: false, tlWant: false, tlStep: 0, tlWin: null,
  });

  function frcFreeRes(fr) {
    rfFreeStream(fr);
    tlFreeFrame(fr);
    const r = fr.res;
    if (!r) return;
    for (const t of [...r.R, r.out, r.dummy, ...r.Q.flat(), ...r.F[0], ...r.F[1], ...r.M, ...r.P]) t.destroy();
    for (const b of [r.fst, r.stRb, ...r.ubFP, r.ubWarp, r.ubStat, r.ubHalf]) b.destroy();
    for (const t of r.timers) { t.qs.destroy(); t.buf.destroy(); t.rb.destroy(); }
    fr.res = null; fr.fin = null; fr.have = false;
  }

  function frcFree(s) { if (s.frc) { s.frc.dead = true; frcFreeRes(s.frc); } }

  // ресурсы под размеры обработки (pw×ph), кадра 1/4 (qw×qh) и режим (plus = есть уровень 1/2 кадра)
  function frcEnsure(s, plus) {
    const fr = s.frc;
    const key = [s.pw, s.ph, s.qw, s.qh, s.vw, s.vh, plus ? 1 : 0].join();
    if (fr.res && fr.key === key) return fr.res;
    frcFreeRes(fr);
    fr.key = key;
    const { device, sampler } = gpu;
    const P = gpu.frcP;
    const T = (w, h, extra = 0) => device.createTexture({ size: [Math.max(1, w), Math.max(1, h)], format: 'rgba16float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | extra });
    const L = [];
    if (plus) L.push({ half: true, w: Math.max(1, Math.round(s.vw / 2)), h: Math.max(1, Math.round(s.vh / 2)), stride: 4, iters: 3 });
    let w = s.qw, h = s.qh;
    const strides = [FRC_S0, 4, 4], its = [2, 3, 3];
    for (let i = 0; i < 3; i++) { L.push({ q: i, w, h, stride: strides[i], iters: its[i] }); w = Math.ceil(w / 2); h = Math.ceil(h / 2); }
    for (const l of L) { l.cw = Math.ceil(l.w / l.stride); l.ch = Math.ceil(l.h / l.stride); }
    const r = {
      L, plus,
      R: [0, 1].map(() => T(s.pw, s.ph, GPUTextureUsage.COPY_DST)),
      out: T(s.pw, s.ph),
      dummy: T(1, 1),
      Q: [0, 1].map(() => L.map((l) => T(l.w, l.h))),
      F: [L.map((l) => T(l.cw, l.ch, GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC)), L.map((l) => T(l.cw, l.ch, GPUTextureUsage.STORAGE_BINDING | GPUTextureUsage.COPY_SRC))],       // [0] = A→B, [1] = B→A
      M: [0, 1].map(() => T(L[0].cw, L[0].ch, GPUTextureUsage.STORAGE_BINDING)),                    // поток тонкого уровня после медианы выбросов (0.11.2)
      P: [0, 1].map(() => T(L[L.length - 1].cw, L[L.length - 1].ch, GPUTextureUsage.COPY_DST)),     // поток грубейшего уровня прошлой пары: предсказатель (0.11.2)
      fst: device.createBuffer({ size: 64, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC }),
      stRb: device.createBuffer({ size: 64, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), stBusy: false,
      ubFP: L.map(() => device.createBuffer({ size: 64, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST })),
      ubWarp: device.createBuffer({ size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      ubStat: device.createBuffer({ size: 48, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      ubHalf: device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      timers: gpu.ts ? [0, 1, 2].map(() => ({
        qs: device.createQuerySet({ type: 'timestamp', count: 2 }),
        buf: device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC }),
        rb: device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }), busy: false,
      })) : [],
    };
    for (const t of r.timers) { t.b = { querySet: t.qs, beginningOfPassWriteIndex: 0 }; t.e = { querySet: t.qs, endOfPassWriteIndex: 1 }; }
    L.forEach((l, i) => {
      const c = L[i + 1];
      device.queue.writeBuffer(r.ubFP[i], 0, new Float32Array([l.w, l.h, l.cw, l.ch, l.stride, l.iters, FRC_R, c ? 1 : 0,
        c ? c.cw : 1, c ? c.ch : 1, c ? c.stride : 4, l.half ? FRC_GATE : 0, 0, 0, 0, 0]));
    });
    const si = plus ? 1 : 0;                          // уровень 1/4 (по нему считаем статистику пары)
    device.queue.writeBuffer(r.ubStat, 0, new Float32Array([L[si].stride, 0, 0, 0]));
    device.queue.writeBuffer(r.ubHalf, 0, new Float32Array([1 / L[0].w, 1 / L[0].h, 0, 0]));
    const bg = (pipe, entries) => device.createBindGroup({ layout: pipe.getBindGroupLayout(0), entries: entries.map((resource, binding) => ({ binding, resource })) });
    const V = (t) => t.createView();
    r.bgPyr = [0, 1].map((sl) => L.map((l, i) => (l.half ? null : bg(l.q === 0 ? P.fp0 : P.fpn, [V(l.q === 0 ? s.qY : r.Q[sl][i - 1])]))));
    // чётность: iB = слот самого нового кадра; A = 1 - iB
    r.bgFlow = [0, 1].map((dir) => [0, 1].map((b) => L.map((l, i) => {
      const tm = dir === 0 ? 1 - b : b, tg = dir === 0 ? b : 1 - b;
      return bg(P.flow, [sampler, V(r.Q[tm][i]), V(r.Q[tg][i]), V(i + 1 < L.length ? r.F[dir][i + 1] : r.P[dir]), { buffer: r.ubFP[i] }, V(r.F[dir][i])]);
    })));
    r.bgStat = [0, 1].map((b) => bg(P.stat, [V(r.F[0][si]), V(r.Q[1 - b][si + 1]), V(r.Q[b][si + 1]), { buffer: r.fst }, { buffer: r.ubStat }, V(r.F[1][si])]));
    r.bgMed = [0, 1].map((dir) => bg(P.med, [V(r.F[dir][0]), V(r.M[dir])]));
    r.bgWarp = [0, 1].map((b) => bg(P.warp, [sampler, V(r.R[1 - b]), V(r.R[b]), V(r.F[0][0]), V(r.F[1][0]), { buffer: r.ubWarp }, { buffer: r.fst }]));
    r.bgWarpM = [0, 1].map((b) => bg(P.warp, [sampler, V(r.R[1 - b]), V(r.R[b]), V(r.M[0]), V(r.M[1]), { buffer: r.ubWarp }, { buffer: r.fst }]));
    r.outView = V(r.out);
    fr.res = r;
    fr.have = false;
    return r;
  }

  // источник вместо ресурсов, пока шейдеры строятся или сломаны
  const frcErr = () => (gpu && gpu.frcErr) || '';

  // эффективный уровень (ползунок и облегчение) и можно ли им пользоваться сейчас: источник заметно медленнее экрана
  const frcEff = (s) => Math.min(S.frc | 0, FRC_MAX, s.frc ? s.frc.cap : 99);
  function frcPlan(s) {
    const fr = s.frc;
    const lvl = frcEff(s);
    if (!S.on || lvl <= 0 || !gpu || frcErr() || s.eased.includes('smooth')) return 0;
    if (!frcInit()) return 0;
    const fps = 1000 / s.fi;
    const target = S.frcFps ? Math.min(S.frcFps, fr.hz * 1.05) : fr.hz;
    if (fps < 8 || fps > target * 0.85) return 0;
    fr.tlWant = lvl === 6;
    if (fr.tlWant) {                           // куски RIFE: классика+ везде, нейросеть только на трудных тайлах; пока не готова (нет весов, строится, ошибка) — просто «Классика+»
      fr.tlOn = tlReady(s);
      if (fr.rfOn) { fr.rfOn = false; fr.have = false; }
      return 3;
    }
    fr.tlOn = false;
    const rifeWanted = lvl >= 4;
    const useRf = rifeWanted && rfReady(s, lvl);
    if (useRf !== fr.rfOn) { fr.rfOn = useRf; fr.have = false; }
    return rifeWanted && !useRf ? 3 : lvl;     // RIFE ещё не готова (нет модели, грузится, ошибка): считаем «Классикой+»
  }

  function frcOff(s) {
    const fr = s.frc;
    if (!fr) return;
    fr.have = false; fr.fin = null;
    frcPublish(0);
  }

  // видео отстаёт от нормы на один интервал кадров источника: звук должен быть задержан на столько же (его читает kinopub-audio)
  let frcLagPub = 0;
  function frcPublish(ms) {
    const v = ms > 0 ? Math.max(0, Math.round(ms + S.frcAdj)) : 0;
    if (v === frcLagPub || (v && frcLagPub && Math.abs(v - frcLagPub) < 2)) return;
    frcLagPub = v;
    try { ownBridge('__vxFrc', { lagMs: v, level: S.frc }); UW.dispatchEvent(new UW.Event('vx-frc')); } catch (e) { /* без события *∕ }
  }

  // фаза между A и B по времени показа: B (новый кадр) показывается в tB, A занимает [tB, tB + интервал пары), потом приходит следующий
  function frcT(s) {
    const fr = s.frc;
    if (s.video.paused || s.video.seeking || !fr.have) return 1;
    return clamp01((performance.now() + fr.rafDt - fr.tB) / fr.pairDt);
  }

  function frcTimer(fr) {
    const r = fr.res;
    return r && r.timers.find((t) => !t.busy) || null;
  }
  function frcTimerEnd(enc, t) { enc.resolveQuerySet(t.qs, 0, 2, t.buf, 0); enc.copyBufferToBuffer(t.buf, 0, t.rb, 0, 16); }
  function frcTimerRead(fr, t, kind) {
    t.busy = true;
    t.rb.mapAsync(GPUMapMode.READ).then(() => {
      const a = new BigUint64Array(t.rb.getMappedRange().slice(0));
      t.rb.unmap();
      t.busy = false;
      const ms = Number(a[1] - a[0]) / 1e6;
      if (ms > 0 && ms < 500) { const k = kind === 'flow' ? 'msFlow' : 'msDraw'; fr[k] = fr[k] ? fr[k] * 0.9 + ms * 0.1 : ms; }
    }).catch(() => { t.busy = false; });
  }
  // чтение того, что нужно после submit (таймеры, статистика пары)
  function frcPost(s) {
    const fr = s.frc;
    for (const f of fr.post) f();
    fr.post.length = 0;
  }

  // новый кадр видео: копия обработанного кадра в кольцо, пирамида, поток вперёд и назад, статистика пары.
  // src = результат цепочки (резкость или главный проход), ext = внешняя текстура видео (для уровня 1/2)
  function frcFrame(enc, s, src, ext, hard) {
    if (s.frc.rfOn) { rfFrame(enc, s, src, hard); return; }
    const fr = s.frc, r = fr.res, P = gpu.frcP, { device, sampler } = gpu;
    const a = 1 - fr.iB;                           // слот старого кадра: в него пишем новый
    const first = !fr.have || hard;
    enc.copyTextureToTexture({ texture: src }, { texture: r.R[a] }, [s.pw, s.ph]);
    if (first) enc.copyTextureToTexture({ texture: src }, { texture: r.R[fr.iB] }, [s.pw, s.ph]);
    const tm = first ? null : frcTimer(fr);
    let tb = tm ? tm.b : null;
    const take = () => { const t = tb; tb = null; return t; };
    r.L.forEach((l, i) => {
      if (l.half) {
        const bg = device.createBindGroup({ layout: P.half.getBindGroupLayout(0), entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: ext }, { binding: 2, resource: { buffer: r.ubHalf } }] });
        pass(enc, P.half, bg, r.Q[a][i], take());
      } else pass(enc, l.q === 0 ? P.fp0 : P.fpn, r.bgPyr[a][i], r.Q[a][i], take());
    });
    fr.iB = a;
    if (first) { fr.have = true; fr.pairOK = 0; fr.prevOK = false; if (fr.tl) { fr.tl.pairId++; fr.tl.ready = false; fr.tl.nBlocks = 0; fr.tl.W.fill(0); } return; }
    fr.pairOK = 1;
    const lastL = r.L.length - 1;
    device.queue.writeBuffer(r.ubFP[lastL], 48, new Float32Array([S.frcVec && fr.prevOK ? 1 : 0, 0, 0, 0]));
    device.queue.writeBuffer(r.ubStat, 0, new Float32Array([r.L[r.plus ? 1 : 0].stride, S.frcClean / 100, S.frcChaos ? 1 : 0, 0, ...frcWeights()]));
    const fp = enc.beginComputePass();
    fp.setPipeline(P.flow);
    for (let i = r.L.length - 1; i >= 0; i--) {
      for (const dir of [0, 1]) { fp.setBindGroup(0, r.bgFlow[dir][a][i]); fp.dispatchWorkgroups(r.L[i].cw, r.L[i].ch); }
    }
    fp.end();
    if (S.frcVec) {                                 // медиана выбросов потока тонкого уровня; поток грубейшего уровня запоминается как предсказатель следующей пары
      const mp = enc.beginComputePass();
      mp.setPipeline(P.med);
      for (const dir of [0, 1]) { mp.setBindGroup(0, r.bgMed[dir]); mp.dispatchWorkgroups(Math.ceil(r.L[0].cw / 8), Math.ceil(r.L[0].ch / 8)); }
      mp.end();
      for (const dir of [0, 1]) enc.copyTextureToTexture({ texture: r.F[dir][lastL] }, { texture: r.P[dir] }, [r.L[lastL].cw, r.L[lastL].ch]);
    }
    fr.prevOK = !!S.frcVec;
    const cp = enc.beginComputePass();
    cp.setPipeline(P.stat);
    cp.setBindGroup(0, r.bgStat[a]);
    cp.dispatchWorkgroups(1);
    cp.end();
    if (fr.tlOn) tlFrame(enc, s);                   // куски RIFE (уровень 6): карта трудности и чтение тайлов
    if (tm) {                                       // метка конца: крошечный проход (метки на compute-проходах Dawn/Metal портят соседние результаты)
      pass(enc, P.fp0, r.bgPyr[a][r.plus ? 1 : 0], r.dummy, tm.e);
      frcTimerEnd(enc, tm);
      fr.post.push(() => frcTimerRead(fr, tm, 'flow'));
    }
    if (++fr.statN % 12 === 0 && !r.stBusy) {       // раз в ~0,5 с снимок статистики для панели
      enc.copyBufferToBuffer(r.fst, 0, r.stRb, 0, 64);
      r.stBusy = true;
      fr.post.push(() => r.stRb.mapAsync(GPUMapMode.READ).then(() => {
        fr.stat = new Float32Array(r.stRb.getMappedRange().slice(0));
        r.stRb.unmap();
        r.stBusy = false;
      }).catch(() => { r.stBusy = false; }));
    }
  }

  // кадр уже посчитан заново (ползунок, размер) без нового кадра видео: обновляем только последний слот кольца
  function frcRefresh(enc, s, src) {
    const fr = s.frc;
    if (fr.rfOn) { rfRefresh(enc, s, src); return; }
    enc.copyTextureToTexture({ texture: src }, { texture: fr.res.R[fr.iB] }, [s.pw, s.ph]);
  }

  // варп: кадр между A и B в фазе t в fr.res.out
  // веса признаков доверия по ползунку «Чистота»: [несогласие вперёд/назад, шероховатость поля, снижение порога разницы цвета, -]
  function frcWeights() {
    const k = S.frcClean / 100, w = S.frcW || [0.8, 1, 0.5];
    const t = S.frcT || [3, 8, 4, 10];
    return [k * w[0], k * w[1], k * w[2], 0, t[0], t[1], t[2], t[3]];
  }
  function frcWarp(enc, s, t, ts) {
    if (s.frc.rfOn && s.frc.rf) { rfWarp(enc, s, ts); return; }
    if (s.frc.tlOn && s.frc.tl && s.frc.tl.res === s.frc.res) { tlWarp(enc, s, t, ts); return; }
    const fr = s.frc, r = fr.res, L0 = r.L[0];
    gpu.device.queue.writeBuffer(r.ubWarp, 0, new Float32Array([
      t, frcEff(s), (S.frcDbg | 0) === 5 ? 0 : S.frcDbg | 0, fr.pairOK,
      1 / L0.w, 1 / L0.h, L0.w / (L0.cw * L0.stride), L0.h / (L0.ch * L0.stride),
      1 / s.pw, 1 / s.ph, FRC_THR[0], FRC_THR[1],
      ...frcWeights(),
    ]));
    pass(enc, gpu.frcP.warp, (S.frcVec ? r.bgWarpM : r.bgWarp)[fr.iB], r.out, ts);
  }

  // показ без нового кадра видео (кадр экрана между кадрами видео): варп + итоговый проход
  function frcDrawOnly(s) {
    const fr = s.frc;
    if (!fr.fin || !fr.have || !fr.res || s.dead) return;
    const { device } = gpu;
    const tm = frcTimer(fr);
    const enc = device.createCommandEncoder();
    frcWarp(enc, s, frcT(s), tm ? tm.b : null);
    const bg = device.createBindGroup({ layout: fr.fin.pipe.getBindGroupLayout(0), entries: fr.fin.entries });
    pass(enc, fr.fin.pipe, bg, s.ctx.getCurrentTexture(), tm ? tm.e : null);
    if (tm) frcTimerEnd(enc, tm);
    device.queue.submit([enc.finish()]);
    if (tm) frcTimerRead(fr, tm, 'draw');
    fr.drawN++;
    if (s.vis) canvasFrames++;
    fr.lastDraw = performance.now();
  }

  // цикл на частоте экрана: рисует варп между кадрами видео. Не крутится на паузе, в скрытой вкладке и при выключенной плавности
  function frcKick(s) {
    const fr = s.frc;
    if (fr && !fr.rafId && !fr.dead) fr.rafId = requestAnimationFrame((t) => frcRaf(t, fr));
  }
  function frcRaf(now, my) {
    const s = st;
    if (!s || s.dead || !s.frc || s.frc !== my) return;      // цикл прошлого подключения: у нового свой
    const fr = s.frc;
    fr.rafId = 0;
    if (!S.on || S.frc <= 0 || s.video.paused || document.hidden) return;
    const dt = now - fr.lastRaf;
    fr.lastRaf = now;
    if (dt > 3 && dt < 60 && !s.video.seeking) {
      fr.rafDt += (dt - fr.rafDt) * 0.05;
      fr.hz = 1000 / fr.rafDt;
      if (dt > fr.rafDt * 1.7 && fr.have) { fr.miss.push(now); fr.skipped++; }
    }
    fr.rafId = requestAnimationFrame((t) => frcRaf(t, fr));
    if (S.frcFps && S.frcFps < fr.hz * 0.93) fr.limPh = Math.min((fr.limPh || 0) + S.frcFps / fr.hz, 2); else fr.limPh = 1;
    if (!fr.have || !fr.fin || !frcPlan(s)) return;
    // ручная частота ниже экрана: кадры rAF выбираются по накопленной фазе (без дрейфа и порога по времени: джиттер rAF ±1-2 мс раньше съедал ~10% кадров при «60» на 60 Гц);
    // равная частоте экрана или выше = как «Авто»
    if (fr.limPh >= 1 - 1e-6) { fr.limPh -= 1; if (fr.limPh > 1) fr.limPh = 1; } else if (S.frcFps && S.frcFps < fr.hz * 0.93) return;
    if (now - fr.lastDraw < fr.rafDt * 0.5) return;
    try { frcDrawOnly(s); } catch (e) { fail(e); }
  }

  // снятые ступени плавности возвращаются так же, как шаги в ease.js: спокойно дольше hold — на ступень назад;
  // снова тяжело вскоре после возврата — ждём вдвое дольше
  function frcBack(s, now, util) {
    const fr = s.frc;
    if (!fr.back.length) return;
    if (util > 0.3 || fr.miss.length >= 3 || fr.pressure === 'serious' || fr.pressure === 'critical' || s.eased.includes('smooth')
      || droppedRecent(s) >= DROP_LIMIT || (s.lagLog.length >= CALM_MIN && lagShare(s, calmLimit(s)) > CALM_SHARE)) { fr.calmT = now; return; }
    if (now - fr.calmT < fr.hold) return;
    Object.assign(fr, fr.back.pop());
    fr.backT = fr.calmT = fr.easeT = now;
    fr.miss.length = 0;
    fr.msFlow = 0; fr.msDraw = 0; fr.rfWin = null; fr.tlWin = null; TL.ms = 0;
    fr.have = false;
    easeNote('возвращено: плавность', { уровень: frcEff(s), wait: Math.round(fr.hold / 1000) });
    frcSyncUi();
    kick();
  }
  // настройку плавности сменили: облегчение начинается с чистого листа
  function frcFresh(fr) { fr.cap = 99; fr.tlStep = 0; fr.back.length = 0; fr.hold = BACK_HOLD; }

  // раз в секунду: скорость входа и выхода, цена, облегчение
  const FRC_EASE_COOLDOWN = 4000;
  function frcSecond() {
    const s = st;
    if (!s || s.dead || !s.frc) return;
    const fr = s.frc;
    fr.srcFps = fr.srcN; fr.srcN = 0;
    fr.outFps = fr.drawN; fr.drawN = 0;
    TL.drawWin.push([TL.drawN, TL.drawOn]); TL.drawN = 0; TL.drawOn = 0;
    if (TL.drawWin.length > 5) TL.drawWin.shift();
    const now = performance.now();
    while (fr.miss.length && now - fr.miss[0] > 5000) fr.miss.shift();
    frcPublish(frcPlan(s) && fr.have ? s.fi + (fr.rfOn ? RF.D : 0) : 0);
    if (s.video.paused || document.hidden || now < s.quietUntil || !S.autoEase) { fr.calmT = now; return; }
    if (!frcPlan(s)) { frcBack(s, now, 0); return; }        // облегчение сняло плавность целиком: ждём спокойствия без неё
    if (!fr.have) return;
    if (now - fr.easeT < FRC_EASE_COOLDOWN) return;
    const util = (fr.msFlow * fr.srcFps + fr.msDraw * fr.outFps) / 1000;
    let heavy = util > 0.45 || fr.msFlow > s.fi * 0.6;
    if (fr.tlOn) {                               // куски RIFE: сеть не укладывается в интервал пары или не успевает брать пары (скользящее окно ~5 с)
      const w = fr.tlWin || (fr.tlWin = []);
      w.push([TL.jobs, TL.skipped]);
      if (w.length > 6) w.shift();
      const dj = w[w.length - 1][0] - w[0][0], dd = w[w.length - 1][1] - w[0][1];
      heavy = heavy || TL.ms > 0.95 * fr.pairDt || (dj + dd >= 24 && dd / (dj + dd) > 0.3);   // TL.ms — время с ожиданием очереди (не чистая цена), поэтому порог высокий: ступень вниз при задержке, не успевающей за парой
    } else fr.tlWin = null;
    if (fr.rfOn) {                               // RIFE: доля пар, которые сеть не успела взять за последние ~5 с (скользящее окно из секундных отсчётов)
      const w = fr.rfWin || (fr.rfWin = []);
      w.push([RF.jobs, RF.dropped]);
      if (w.length > 6) w.shift();
      const dj = w[w.length - 1][0] - w[0][0], dd = w[w.length - 1][1] - w[0][1];
      heavy = heavy || (dj + dd >= 24 && dd / (dj + dd) > 0.3);
    } else fr.rfWin = null;
    if (heavy || fr.miss.length >= 8 || fr.pressure === 'serious' || fr.pressure === 'critical') {
      const cur = frcEff(s);
      if (now - fr.backT < BACK_HOLD) fr.hold = Math.min(BACK_HOLD_MAX, fr.hold * 2);
      else if (now - fr.backT > BACK_FORGET) fr.hold = BACK_HOLD;
      fr.back.push({ cap: fr.cap, tlStep: fr.tlStep });
      fr.calmT = now;
      if (fr.tlOn && fr.cap > 3) tlEaseNext(fr);   // кусков RIFE: сначала доля тайлов 20→10→5→2%, потом один прогон на пару, потом «Классика+»
      else fr.cap = Math.max(0, cur - 1);
      fr.easeT = now;
      fr.miss.length = 0;
      fr.msFlow = 0; fr.msDraw = 0; fr.rfWin = null; fr.tlWin = null; TL.ms = 0;
      fr.have = false;
      frcSyncUi();
    } else frcBack(s, now, util);
  }

  // ======================================================================
  // Плавность: кнопка и панель (отдельные от ✦)
  // ======================================================================
  function frcMountSection(sec) {
    const box = POP.smooth && POP.smooth.querySelector('.vx-secs');
    if (!box || box.querySelector('[data-sec="' + sec.id + '"]')) return;
    const el = document.createElement('div');
    el.className = 'vx-row vx-sec';
    el.dataset.sec = sec.id; el.dataset.seeBox = '';
    el.innerHTML = sec.html;
    box.appendChild(el);
    try { if (sec.bind) sec.bind(el); } catch (e) { console.error('[vx] секция панели', sec.id, e); }
    try { if (sec.sync) sec.sync(el); } catch (e) { /* ок *∕ }
  }

  function frcSet(k, val) {
    if (k === 'frc' && S[k] !== val) easeNote('плавность: ' + (FRC_NAMES[val] || val));
    put(k, val);
    if (k === 'frc') {
      if (val > 0) put('frcLast', val);
      if (st) resetEase(st);
      if (st && st.frc) { frcFresh(st.frc); st.frc.have = false; st.frc.msFlow = 0; st.frc.msDraw = 0; if (!val) frcOff(st); }
    }
    if ((k === 'frcFps' || k === 'frcHalf' || k === 'rfDs') && st && st.frc) st.frc.have = false;
    if (k === 'tlPct' || k === 'tlMode') { if (st && st.frc) frcFresh(st.frc); }
    save();
    frcSyncUi();
    kick();
  }

  function frcStatLines() {
    if (!S.on) return [`Улучшение картинки выключено (${MOD}E)`];
    if (frcErr()) return ['Ошибка шейдеров: ' + frcErr()];
    if (!st) return ['Ждём видео…'];
    const fr = st.frc;
    if (S.frc <= 0) return ['Выключено: GPU и память не заняты'];
    const lvl = frcEff(st);
    const lines = [];
    const fps = 1000 / st.fi;
    if (!frcPlan(st)) {
      lines.push(lvl <= 0 ? 'Облегчение дошло до «Выкл»: GPU не тянет' : `Не включается: источник ${fps.toFixed(1)} fps при экране ${fr.hz.toFixed(0)} Гц (интерполяция нужна, когда источник заметно медленнее).`);
      return lines;
    }
    lines.push(`вход ${fr.srcFps} → выход ${fr.outFps} кадров/с (экран ${fr.hz.toFixed(0)} Гц)`);
if (fr.rfOn) {
      lines.push(`RIFE: ${RF.tau.toFixed(0)} мс на положение, ${RF.K} на пару, показ ${fr.msDraw.toFixed(2)} мс · отложено на ${Math.round(RF.D)} мс · пар посчитано ${RF.jobs}, пропущено ${RF.dropped}, склеек ${RF.cuts}`);
    } else lines.push(`GPU: поток ${fr.msFlow.toFixed(2)} мс на кадр видео, показ ${fr.msDraw.toFixed(2)} мс на кадр экрана ≈ ${((fr.msFlow * fr.srcFps + fr.msDraw * fr.outFps) / 10).toFixed(1)}% GPU`);
    if (lvl === 6) lines.push(...tlStatLines(fr));
    lines.push(`пропуски кадров экрана: ${fr.miss.length} за 5 с, ${fr.skipped} всего · задержка видео ${Math.round(frcLagPub)} мс`);
    if (lvl < Math.min(S.frc, FRC_MAX)) lines.push('облегчено до «' + FRC_NAMES[lvl] + '»');
    if ((S.frc === 4 || S.frc === 5) && !fr.rfOn) lines.push('RIFE пока не готова (см. раздел ниже): считается «Тщательная»');
    const f = fr.rfOn ? null : fr.stat;
    if (f && fr.have) lines.push(`пара: ${f[0] > 0.5 ? 'СКЛЕЙКА (повтор)' : 'связна'} · остаток ${(f[3] * 100).toFixed(1)}% против ${(f[4] * 100).toFixed(1)}% без потока · слабых ячеек ${(f[6] * 100).toFixed(0)}% · разброс ${(f[5] * 100).toFixed(1)}%`);
    if (f && fr.have) lines.push(`чистота ${S.frcClean}%: замаскировано ≈ ${(f[12] * 100).toFixed(0)}% по потоку (без учёта цвета) · хаос ${(f[10] * 100).toFixed(0)}%${f[11] > 0.02 ? ', повтор кадра ' + (f[11] * 100).toFixed(0) + '%' : ''}`);
    if (fr.pressure && fr.pressure !== 'nominal') lines.push('давление на процессор: ' + fr.pressure);
    return lines;
  }

  // «Качество»: номера уровней не меняются, подписи короткие
  const FRC_PICK = [['Обычные', [[2, 'Обычная'], [3, 'Тщательная'], [1, 'Только проезды камеры']]],
    ['Нейросеть, нужен файл модели', [[6, 'Кусками'], [4, 'Быстрая'], [5, 'Подробная']]]];
  // строки без чисел (числа — по настройке «Показывать числа в панелях»)
  function frcShortLines() {
    const lines = stateLines();
    if (!st || !S.on || frcErr()) return frcStatLines();
    const out = lines || [];
    if (S.frc <= 0) return out;
    if (!frcPlan(st)) out.push(frcEff(st) <= 0 ? 'Компьютер не успевает, плавность временно выключена' : 'Видео и так идёт с частотой экрана');
    else if (frcEff(st) < Math.min(S.frc, FRC_MAX)) out.push('Компьютер не успевает: качество временно ниже');
    return out;
  }

  PANELS.smooth = {
    btn: 'a-vxf', index: 12.4, title: 'Плавность', key: 'M', see: 'smooth',
    icon: svg('<rect x="2" y="7" width="5" height="10" rx="1"/><rect x="9.5" y="7" width="5" height="10" rx="1" stroke-dasharray="2 2"/><rect x="17" y="7" width="5" height="10" rx="1"/>'),
    reset: ['frcFps', 'frcDbg', 'frcClean', 'frcVec', 'frcChaos', 'frcHalf', 'frcAdj', 'rfDs', 'tlPred', 'tlPct', 'tlMode', 'tlF32'],
    lit: () => S.on && S.frc > 0 && !frcErr(),
    err: () => !!frcErr(),
    build: () => `<div class="vx-head"${tip('frc')}><span>Плавность</span><label class="vx-switch"><input type="checkbox" data-frcon><i></i></label></div>
      <div class="vx-body">
        <div class="vx-s vx-pick" ${seeAttr('frc')}${tip('frc')}><span>Качество</span><select data-frcq>${FRC_PICK.map(([g, list]) => `<optgroup label="${g}">${list.map(([v, n]) => `<option value="${v}">${n}</option>`).join('')}</optgroup>`).join('')}</select></div>
        ${slider('frcClean', 'Чистота вместо плавности', { step: 5 })}
        ${sect('smooth', 'Точность', `
          ${seg('frcFps', 'Частота', [[0, 'Как у экрана'], [60, '60'], [48, '48'], [30, '30']])}
          ${sw('frcVec', 'Точные векторы')}
          ${sw('frcChaos', 'Не достраивать хаотичные сцены')}
          ${sw('frcHalf', 'Подробный расчёт')}
          ${slider('frcAdj', 'Сдвиг звука, мс', { min: -60, max: 60 })}`)}
        <div data-rife style="display:none">${sect('smooth', 'Нейросеть RIFE', '<div class="vx-secs" data-see-box></div>')}</div>
        ${sect('smooth', 'Для проверки', seg('frcDbg', '', ['Выкл', 'Векторы', 'Доверие', 'Кандидат', 'Маска', 'Куски'].map((n, i) => [i, n])))}
      </div>
      ${footHtml()}`,
    bind(pop) {
      pop.querySelector('[data-frcon]').addEventListener('change', (e) => frcSet('frc', e.target.checked ? (S.frcLast || 2) : 0));
      pop.querySelector('[data-frcq]').addEventListener('change', (e) => frcSet('frc', +e.target.value));
    },
    mounted() { for (const sec of FRC_SECTIONS) frcMountSection(sec); rfRefreshModels(); },
    sync(pop) {
      pop.querySelector('[data-frcon]').checked = S.frc > 0;
      const rife = rfShown();
      for (const n of pop.querySelectorAll('[data-frcq] optgroup:last-child, [data-rife]')) { n.style.display = rife ? '' : 'none'; n.disabled = !rife; }
      pop.querySelector('[data-frcq]').value = S.frc > 0 ? S.frc : (S.frcLast || 2);
      pop.querySelector('.vx-body').classList.toggle('vx-off', !S.on);
      for (const sec of FRC_SECTIONS) { const el = pop.querySelector('[data-sec="' + sec.id + '"]'); if (el && sec.sync) { try { sec.sync(el); } catch (e) { /* ок *∕ } } }
    },
    tick(pop) { setStat(pop, S.nums ? frcStatLines() : frcShortLines(), !!frcErr()); },
  };

  // ======================================================================
  // ML: загрузка onnxruntime-web и хранение моделей (переиспользуемая часть; через UW.__vxML доступна и другим модулям, например «сетевой резкости»)
  // ----------------------------------------------------------------------
  // ORT-web 1.31.1 (WebGPU EP) тянется с jsdelivr обычным fetch без cookie (jsdelivr разрешает чтение с любого сайта): модуль, загрузчик wasm и сам wasm (~29 МБ, кэшируется в IndexedDB).
  // Каждый файл сверяется с вписанной SHA-256 и только потом исполняется из blob:-адреса; другой файл не запускается. Модели (.onnx) лежат в IndexedDB
  // страницы (база «vx-ml», хранилище «blobs»), пользователь выбирает файл один раз. ORT создаёт СВОЁ устройство WebGPU: общее с vx устройство
  // ORT 1.31 для GPU-тензоров не принимает (id устройства у тензоров всегда 0), поэтому вход и выход идут через CPU (см. ниже в RIFE).
  // API: ML.store {get, put, del, list}; ML.loadOrt() → модуль ort; ML.session(bytes, freeDims) → InferenceSession; ML.device() → GPUDevice самого ORT.
  // ======================================================================
  const ML = (() => {
    const ORT_VER = '1.31.1';
    const base = () => (UW.__vxMLBase || 'https://cdn.jsdelivr.net/npm/onnxruntime-web@' + ORT_VER + '/dist/');
    const SHA = {   // суммы файлов этой версии; меняется ORT_VER — меняются и они
      'ort.webgpu.min.mjs': '329cd956772397a1aedd668e911195d39afefb182f6fc14aafa4f08ac8d8f379',
      'ort-wasm-simd-threaded.asyncify.mjs': '59cf781530e1a16df2a291d78798e3ec1152467edaec402d6f9599d85047c302',
      'ort-wasm-simd-threaded.asyncify.wasm': 'ca319e9539cd0f1e291cf56074760121eaf39650f5dbf84b6e52c07f4b2944ec',
    };
    const good = async (name, buf) => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', buf)), (b) => b.toString(16).padStart(2, '0')).join('') === SHA[name];
    let dbP = null;
    const db = () => dbP || (dbP = new Promise((res, rej) => {
      const r = indexedDB.open('vx-ml', 1);
      r.onupgradeneeded = () => r.result.createObjectStore('blobs');
      r.onsuccess = () => res(r.result);
      r.onerror = () => { dbP = null; rej(r.error); };
    }));
    const tx = async (mode, fn) => {
      const d = await db();
      return new Promise((res, rej) => {
        const t = d.transaction('blobs', mode), s = t.objectStore('blobs');
        const q = fn(s);
        t.oncomplete = () => res(q && q.result);
        t.onerror = t.onabort = () => rej(t.error);
      });
    };
    const store = {
      get: (k) => tx('readonly', (s) => s.get(k)),
      put: (k, buf) => tx('readwrite', (s) => s.put(buf, k)),
      del: (k) => tx('readwrite', (s) => s.delete(k)),
      list: async () => {
        const d = await db();
        return new Promise((res, rej) => {
          const out = [], t = d.transaction('blobs', 'readonly'), c = t.objectStore('blobs').openCursor();
          c.onsuccess = () => { const cur = c.result; if (cur) { out.push({ key: cur.key, size: cur.value.byteLength }); cur.continue(); } else res(out); };
          c.onerror = () => rej(c.error);
        });
      },
    };
    // обычный fetch: модуль работает в мире страницы, функций GM здесь нет
    const download = async (url) => {
      let r;
      try { r = await fetch(url, { credentials: 'omit', referrerPolicy: 'no-referrer', signal: AbortSignal.timeout(180000) }); } catch (e) { throw new Error((e.name === 'TimeoutError' ? 'таймаут: ' : 'сеть: ') + url); }
      if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + url);
      return r.arrayBuffer();
    };
    let ortP = null;
    const state = { how: '', err: '' };
    function loadOrt() {
      if (ortP) return ortP;
      ortP = (async () => {
        const b = base();
        const fetched = async (name) => {
          const buf = await download(b + name);
          if (!(await good(name, buf))) throw new Error(name + ': контрольная сумма не совпала, код не запущен');
          return buf;
        };
        const burl = (x, type) => URL.createObjectURL(new Blob([x], { type }));
        const js = await fetched('ort.webgpu.min.mjs'), loader = await fetched('ort-wasm-simd-threaded.asyncify.mjs');
        const name = 'ort-wasm-simd-threaded.asyncify.wasm', wkey = 'ort-wasm:' + ORT_VER;
        let wasm = await store.get(wkey);
        if (!wasm || !(await good(name, wasm))) { wasm = await fetched(name); await store.put(wkey, wasm); }
        const mod = await import(/* @vite-ignore *∕ burl(js, 'text/javascript'));
        mod.env.wasm.wasmPaths = { mjs: burl(loader, 'text/javascript'), wasm: burl(wasm, 'application/wasm') };
        state.how = 'суммы проверены';
        mod.env.wasm.numThreads = 1;
        return mod;
      })();
      ortP.catch((e) => { ortP = null; state.err = String(e && e.message || e); });
      return ortP;
    }
    async function session(bytes, freeDims) {
      const ort = await loadOrt();
      return ort.InferenceSession.create(new Uint8Array(bytes), { executionProviders: ['webgpu'], freeDimensionOverrides: freeDims, graphOptimizationLevel: 'all' });
    }
    const device = async () => (await loadOrt()).env.webgpu.device;
    return { ORT_VER, store, loadOrt, session, device, state };
  })();

  // ======================================================================
  // RIFE 4.25 (hzwer/Practical-RIFE, MIT), ONNX с входами (img0, img1, t, grid, norm) и выходом (поток в A, поток в B, маска) на сетке 1/ds.
  // Кадры A и B (кольцо плавности) уменьшаются шейдером до 1/ds (уровни: 4 = 1/4, 5 = 1/2) и кладутся в буфер NCHW f32; через CPU (mapAsync) уходят в ORT,
  // поток и маска приходят обратно и пишутся в буфер vx (writeBuffer), а в полном размере кадр собирает FS_RFWARP. На одну пару кадров считается
  // K промежуточных положений t = j/(K+1) (K по отношению частоты экрана к источнику); для кадра экрана берётся ближайшее готовое положение,
  // иначе повтор ближайшего кадра. Чтобы сеть успела, показ откладывается на D мс (задержку берёт звук). Не успевает: пары пропускаются (повтор),
  // а при включённом авто-облегчении уровень падает до «Классики+».
  // ======================================================================
  const RF = {
    status: 'idle',          // idle | loading | ready | none (нет модели) | error
    err: '', key: '', model: '', models: [], sess: null, ort: null, dev: null, grid: null, norm: null, dims: null,
    preparing: false, tau: 0, D: 8, K: 1, dropped: 0, jobs: 0, cuts: 0, busy: false, gen: 0, errKey: '',
  };
  const RF_CUT = 0.45;       // доля пикселей с разницей яркости > 0,2, выше которой пара считается склейкой

  function rfDims(s, lvl) {
    const ds = S.rfDs >= 1 ? S.rfDs : lvl >= 5 ? 2 : 4;   // rfDs: 0 = по уровню, иначе 1 (полный кадр), 2, 4
    const vw = Math.ceil(s.pw / ds), vh = Math.ceil(s.ph / ds);
    return { ds, vw, vh, W: Math.ceil(vw / 128) * 128, H: Math.ceil(vh / 128) * 128 };
  }
  const rfDimKey = (d) => d.W + 'x' + d.H;

  // Нейросеть показывается только тому, у кого она есть: модель лежит в этом браузере, уровень с ней уже выбирали или на сайте
  // стоит localStorage vx-rife=1 (так загружают модель в новом браузере)
  const rfWanted = () => { try { return window.localStorage.getItem('vx-rife') === '1'; } catch (e) { return false; } };
  const rfShown = () => RF.models.length > 0 || S.frc >= 4 || S.frcLast >= 4 || rfWanted();
  async function rfRefreshModels() {
    try { RF.models = (await ML.store.list()).filter((m) => !m.key.startsWith('ort-wasm:')); } catch (e) { RF.models = []; }
    TL.models = RF.models.filter((m) => m.key.startsWith('wgsl:'));
    if (RF.models.length) { try { GM_setValue('rife:have', 1); } catch (e) { /* без хранилища страница настроек узнаёт по выбранному уровню *∕ } }
    frcSyncUi();
  }
  // подготовка сессии под размер сетки (один раз на размер); во время подготовки плавность работает как «Классика+»
  async function rfPrepare(d) {
    if (RF.preparing) return;
    RF.preparing = true; RF.status = 'loading'; RF.err = '';
    const epoch = RF.epoch | 0;
    frcSyncUi();
    try {
      await rfRefreshModels();
      const names = RF.models.map((m) => m.key).filter((k) => !k.startsWith('wgsl:'));
      const pref = ['rife425_h', 'rife425'];
      const picks = pref.filter((k) => names.includes(k)).concat(names.filter((k) => /rife/i.test(k) && !pref.includes(k)));
      if (!picks.length) { RF.status = 'none'; return; }
      const ort = await ML.loadOrt();
      if (RF.sess) { try { await RF.sess.release(); } catch (e) { /* уже освобождена *∕ } RF.sess = null; }
      let sess = null, pick = '', lastErr = null;
      for (const k of picks) {                 // fp16 первой (вдвое меньше, на ряде GPU быстрее), не поднялась — fp32
        try { sess = await ML.session(await ML.store.get(k), { h: d.H, w: d.W }); pick = k; break; } catch (e) { lastErr = e; }
      }
      if (!sess) throw lastErr || new Error('модель не открылась');
      const dev = await ML.device();
      if (epoch !== (RF.epoch | 0)) { await sess.release(); return; }
      if (RF.grid) { try { RF.grid.dispose(); } catch (e) { /* ок *∕ } }
      const g = new Float32Array(2 * d.H * d.W);
      const pl = d.H * d.W;
      for (let y = 0; y < d.H; y++) for (let x = 0; x < d.W; x++) { g[y * d.W + x] = x / (d.W - 1) * 2 - 1; g[pl + y * d.W + x] = y / (d.H - 1) * 2 - 1; }
      const gb = dev.createBuffer({ size: g.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_SRC | GPUBufferUsage.COPY_DST });
      dev.queue.writeBuffer(gb, 0, g);
      RF.ort = ort; RF.sess = sess; RF.dev = dev; RF.model = pick;
      RF.grid = ort.Tensor.fromGpuBuffer(gb, { dataType: 'float32', dims: [1, 2, d.H, d.W] });
      RF.norm = new ort.Tensor('float32', new Float32Array([(d.W - 1) / 2, (d.H - 1) / 2]), [1, 2, 1, 1]);
      RF.dims = rfDimKey(d); RF.status = 'ready'; RF.tau = 0;
    } catch (e) {
      if (epoch !== (RF.epoch | 0)) return;
      RF.status = 'error'; RF.err = String(e && e.message || e).slice(0, 300); RF.errKey = rfDimKey(d);
      console.error('[vx] RIFE:', e);
    } finally {
      RF.preparing = false;
      frcSyncUi();
      if (st && st.frc) st.frc.have = false;
      kick();
    }
  }

  // можно ли сейчас считать RIFE на этом кадре (иначе plan отдаст «Классику+»)
  function rfReady(s, lvl) {
    const d = rfDims(s, lvl);
    if (RF.status === 'ready' && RF.dims === rfDimKey(d) && RF.sess) return true;
    if (RF.preparing) return false;
    if (RF.status === 'error' && RF.errKey === rfDimKey(d)) return false;
    if (RF.status === 'none' && RF.models.length === 0 && RF.noneChecked) return false;
    RF.noneChecked = true;
    rfPrepare(d);
    return false;
  }

  // «Плавность» убрали: сессию ORT закрываем, при возврате она откроется заново
  function rfStop() {
    const s = RF.sess, g = RF.grid;
    RF.epoch = (RF.epoch | 0) + 1;
    RF.sess = null; RF.grid = null; RF.dims = null; RF.status = 'idle'; RF.err = '';
    try { g?.dispose(); } catch (e) { /* ок *∕ }
    if (s) Promise.resolve(s.release()).catch(() => {});
  }

  function rfFreeStream(fr) {
    const rf = fr.rf;
    if (!rf) return;
    rf.gen = ++RF.gen;
    for (const t of rf.ring) t.destroy();
    for (const b of [rf.inBuf, rf.inRb, rf.cutBuf, rf.cutRb, rf.ubIn, rf.ubWarp, ...rf.slots.flat()]) b.destroy();
    fr.rf = null;
  }

  function rfEnsure(s, fr, lvl) {
    const d = rfDims(s, lvl);
    const key = [s.pw, s.ph, d.ds, d.W, d.H].join();
    if (fr.rf && fr.rf.key === key) return fr.rf;
    rfFreeStream(fr);
    const { device, sampler } = gpu, P = gpu.frcP;
    const U = GPUBufferUsage, bsz = (n) => Math.max(16, n);
    const ring = [0, 1, 2].map(() => device.createTexture({ size: [s.pw, s.ph], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }));
    const rf = {
      key, d, ring, n: 0, pairs: [], gen: ++RF.gen,
      inBuf: device.createBuffer({ size: bsz(6 * d.W * d.H * 4), usage: U.STORAGE | U.COPY_SRC }),
      inRb: device.createBuffer({ size: bsz(6 * d.W * d.H * 4), usage: U.MAP_READ | U.COPY_DST }),
      cutBuf: device.createBuffer({ size: 16, usage: U.STORAGE | U.COPY_SRC | U.COPY_DST }),
      cutRb: device.createBuffer({ size: 16, usage: U.MAP_READ | U.COPY_DST }),
      ubIn: device.createBuffer({ size: 32, usage: U.UNIFORM | U.COPY_DST }),
      ubWarp: device.createBuffer({ size: 48, usage: U.UNIFORM | U.COPY_DST }),
      slots: [0, 1].map(() => [0, 1, 2].map(() => device.createBuffer({ size: bsz(5 * d.W * d.H * 4), usage: U.STORAGE | U.COPY_DST }))),
    };
    const un = new ArrayBuffer(32), uf = new Float32Array(un), uu = new Uint32Array(un);
    uf[0] = d.ds; uu[1] = d.W; uu[2] = d.H; uu[3] = d.vw; uu[4] = d.vh; uf[5] = s.pw; uf[6] = s.ph; uu[7] = d.ds >= 4 ? 2 : 1;
    device.queue.writeBuffer(rf.ubIn, 0, un);
    rf.bgIn = (a, b) => device.createBindGroup({ layout: P.rfin.getBindGroupLayout(0), entries: [
      { binding: 0, resource: sampler }, { binding: 1, resource: a.createView() }, { binding: 2, resource: b.createView() },
      { binding: 3, resource: { buffer: rf.inBuf } }, { binding: 4, resource: { buffer: rf.cutBuf } }, { binding: 5, resource: { buffer: rf.ubIn } }] });
    fr.rf = rf;
    return rf;
  }

  function rfK(fr) {
    const r = fr.hz / Math.max(1, 1000 / Math.max(8, fr.pairDt));
    let K = r < 1.7 ? 1 : r < 3.4 ? 2 : 3;
    while (K > 1 && RF.tau * K > 0.85 * fr.pairDt) K--;
    return K;
  }
  // на сколько отложить показ, чтобы k-е положение успело: кадр k готов через ~6 мс + k·τ после прихода B, нужен в D + k·интервал/(K+1)
  function rfD(fr, K) {
    let need = 6;
    for (let j = 1; j <= K; j++) need = Math.max(need, 6 + j * (RF.tau - fr.pairDt / (K + 1)) + 4);
    const cap = 0.9 * fr.pairDt;
    const d = Math.min(cap, Math.max(8, need));
    RF.D = Math.abs(d - RF.D) >= 5 ? d : RF.D;
    return RF.D;
  }

  // новый кадр видео (в кодировщике кадра vx): копия в кольцо, пара (A,B), при свободной сети вход в сеть и склейка
  function rfFrame(enc, s, src, hard) {
    const fr = s.frc, P = gpu.frcP;
    const rf = rfEnsure(s, fr, frcEff(s));
    const n = rf.n++;
    enc.copyTextureToTexture({ texture: src }, { texture: rf.ring[n % 3] }, [s.pw, s.ph]);
    if (hard || n === 0) {
      rf.gen = ++RF.gen; rf.pairs.length = 0; rf.n = 1;
      if (n % 3 !== 0) enc.copyTextureToTexture({ texture: src }, { texture: rf.ring[0] }, [s.pw, s.ph]);
      fr.have = true;
      return;
    }
    const slot = n % 3, prev = (n - 1 + 3) % 3;
    const K = rfK(fr);
    RF.K = K;
    const D = rfD(fr, K);
    const pair = { n, A: rf.ring[prev], B: rf.ring[slot], tStart: fr.tB + D, dur: fr.pairDt, par: n % 2, K, ready: [false, false, false], cut: false, job: false };
    for (const o of rf.pairs) if (o.par === pair.par) o.ready.fill(false);
    rf.pairs.push(pair);
    if (rf.pairs.length > 3) rf.pairs.shift();
    fr.have = true;
    if (RF.busy) { RF.dropped++; return; }
    RF.busy = true; pair.job = true;
    enc.clearBuffer(rf.cutBuf);
    const cp = enc.beginComputePass();
    cp.setPipeline(P.rfin);
    cp.setBindGroup(0, rf.rfBg = rf.bgIn(pair.A, pair.B));
    cp.dispatchWorkgroups(Math.ceil(rf.d.W / 8), Math.ceil(rf.d.H / 8));
    cp.end();
    enc.copyBufferToBuffer(rf.inBuf, 0, rf.inRb, 0, 6 * rf.d.W * rf.d.H * 4);
    enc.copyBufferToBuffer(rf.cutBuf, 0, rf.cutRb, 0, 16);
    fr.post.push(() => rfJob(s, rf, pair));
  }

  async function rfJob(s, rf, pair) {
    const gen = rf.gen, d = rf.d, HW = d.W * d.H;
    try {
      await Promise.all([rf.inRb.mapAsync(GPUMapMode.READ), rf.cutRb.mapAsync(GPUMapMode.READ)]);
      const all = new Float32Array(rf.inRb.getMappedRange().slice(0));
      const cutN = new Uint32Array(rf.cutRb.getMappedRange().slice(0))[0];
      rf.inRb.unmap(); rf.cutRb.unmap();
      if (gen !== rf.gen || !RF.sess) return;
      if (cutN > RF_CUT * d.vw * d.vh) { pair.cut = true; RF.cuts++; return; }
      const ort = RF.ort, A = all.subarray(0, 3 * HW), B = all.subarray(3 * HW);
      for (let j = 0; j < pair.K; j++) {
        if (gen !== rf.gen || !RF.sess) return;
        const t0 = performance.now();
        const o = await RF.sess.run({
          img0: new ort.Tensor('float32', A, [1, 3, d.H, d.W]), img1: new ort.Tensor('float32', B, [1, 3, d.H, d.W]),
          t: new ort.Tensor('float32', Float32Array.of((j + 1) / (pair.K + 1)), [1, 1, 1, 1]), grid: RF.grid, norm: RF.norm });
        const data = await o.out.getData();
        if (gen !== rf.gen) { try { o.out.dispose(); } catch (e) { /* ок *∕ } return; }
        gpu.device.queue.writeBuffer(rf.slots[pair.par][j], 0, data, 0, 5 * HW);
        try { o.out.dispose(); } catch (e) { /* ок *∕ }
        pair.ready[j] = true;
        const ms = performance.now() - t0;
        RF.tau = RF.tau ? RF.tau * 0.8 + ms * 0.2 : ms;
        s.frc.msFlow = RF.tau * pair.K;
      }
      RF.jobs++;
    } catch (e) {
      if (gen !== rf.gen) return;               // кадры сброшены (перемотка, смена размера): ошибка отмены не в счёт
      RF.status = 'error'; RF.err = String(e && e.message || e).slice(0, 300); RF.errKey = rfDimKey(d);
      console.error('[vx] RIFE: вывод:', e);
      frcSyncUi();
    } finally {
      try { if (rf.inRb.mapState === 'mapped') rf.inRb.unmap(); if (rf.cutRb.mapState === 'mapped') rf.cutRb.unmap(); } catch (e) { /* ок *∕ }
      RF.busy = false;
    }
  }

  function rfT(s, pair, now) { return s.video.paused || s.video.seeking ? 1 : Math.min(1, Math.max(0, (now - pair.tStart) / pair.dur)); }

  // кадр экрана: пара по времени, положение по фазе, результат в fr.res.out
  function rfWarp(enc, s, ts) {
    const fr = s.frc, rf = fr.rf, r = fr.res, d = rf.d;
    const now = performance.now() + fr.rafDt;
    let pair = null;
    for (const p of rf.pairs) if (p.tStart <= now) pair = p;
    if (!pair && rf.pairs.length) pair = rf.pairs[0];
    let mode = 1, A, B, buf = rf.slots[0][0];
    if (!pair) { A = B = rf.ring[(Math.max(rf.n, 1) - 1) % 3]; }
    else {
      A = pair.A; B = pair.B;
      const t = rfT(s, pair, now);
      const j = Math.round(t * (pair.K + 1));
      if (j >= pair.K + 1) mode = 2;
      else if (j === 0) mode = 1;
      else if (pair.ready[j - 1] && !pair.cut) { mode = 0; buf = rf.slots[pair.par][j - 1]; }
      else mode = t < 0.5 ? 1 : 2;
    }
    const un = new ArrayBuffer(32), uf = new Float32Array(un), uu = new Uint32Array(un);
    uf[0] = d.ds; uu[1] = d.W; uu[2] = d.H; uu[3] = d.vw; uu[4] = d.vh; uf[5] = s.pw; uf[6] = s.ph; uu[7] = mode;
    const un2 = new Uint32Array(12); un2.set(new Uint32Array(un)); un2[8] = (S.frcDbg | 0) === 1 || (S.frcDbg | 0) === 2 ? (S.frcDbg | 0) : 0;
    gpu.device.queue.writeBuffer(rf.ubWarp, 0, un2);
    const bg = gpu.device.createBindGroup({ layout: gpu.frcP.rfwarp.getBindGroupLayout(0), entries: [
      { binding: 0, resource: gpu.sampler }, { binding: 1, resource: A.createView() }, { binding: 2, resource: B.createView() },
      { binding: 3, resource: { buffer: buf } }, { binding: 4, resource: { buffer: rf.ubWarp } }] });
    pass(enc, gpu.frcP.rfwarp, bg, r.out, ts);
  }
  function rfRefresh(enc, s, src) {
    const rf = s.frc.rf;
    if (rf && rf.n > 0) enc.copyTextureToTexture({ texture: src }, { texture: rf.ring[(rf.n - 1) % 3] }, [s.pw, s.ph]);
  }

  // панель: секция «Нейросеть RIFE»
  frcAddSection({
    id: 'rife',
    html: `<div data-see="rife frc"><div class="vx-lab"><span>Нейросеть RIFE (уровни 4 и 5), загрузка весов для кусков</span></div>
      <div class="vx-note" data-rf-note></div></div>
      <div data-see="rfDs frc"><div class="vx-lab"><span>Разрешение сети</span></div>
      <div class="vx-seg" data-rf-ds><button type="button" data-v="0">По уровню</button><button type="button" data-v="4">1/4</button><button type="button" data-v="2">1/2</button><button type="button" data-v="1">Полное</button></div></div>
      <div class="vx-seg" data-see="rife frc"><button type="button" data-rf-load>Загрузить модель…</button><button type="button" data-rf-del>Удалить модели</button></div>
      <input type="file" accept=".onnx,.bin" multiple hidden data-rf-file>`,
    bind(el) {
      const fi = el.querySelector('[data-rf-file]');
      el.querySelectorAll('[data-rf-ds] button').forEach((b) => b.addEventListener('click', () => { frcSet('rfDs', +b.dataset.v); if (st && st.frc) st.frc.have = false; kick(); }));
      el.querySelector('[data-rf-load]').addEventListener('click', () => fi.click());
      fi.addEventListener('change', async () => {
        for (const f of fi.files) {
          const wg = /\.bin$/i.test(f.name);       // .bin = веса WGSL для «кусков» (rife425_wgsl_f16.bin), .onnx = модели ORT
          try { await ML.store.put(wg ? 'wgsl:' + f.name.replace(/\.bin$/i, '').toLowerCase() : f.name.replace(/\.onnx$/i, '').toLowerCase(), await f.arrayBuffer()); } catch (e) { RF.err = 'не удалось сохранить: ' + (e && e.message || e); RF.status = 'error'; }
        }
        fi.value = '';
        TL.status = 'idle'; TL.noneChecked = false; TL.errKey = ''; TL.wname = '';
        RF.status = 'idle'; RF.noneChecked = false; RF.errKey = ''; RF.dims = null;
        await rfRefreshModels();
        if (st && st.frc) st.frc.have = false;
        kick();
      });
      el.querySelector('[data-rf-del]').addEventListener('click', async () => {
        if (!confirm('Удалить загруженные модели RIFE из хранилища страницы?')) return;
        for (const m of RF.models) await ML.store.del(m.key);
        if (RF.sess) { try { await RF.sess.release(); } catch (e) { /* ок *∕ } RF.sess = null; }
        RF.status = 'idle'; RF.noneChecked = false; RF.dims = null;
        TL.status = 'idle'; TL.noneChecked = false; TL.errKey = ''; TL.wname = '';
        tlFreeNets(); if (TL.wbuf) { TL.wbuf.destroy(); TL.wbuf = null; }
        await rfRefreshModels();
        if (st && st.frc) st.frc.have = false;
        kick();
      });
    },
    sync(el) {
      const mb = (n) => (n / 1048576).toFixed(1) + ' МБ';
      const lines = [];
      lines.push('Модели: ' + (RF.models.length ? RF.models.map((m) => m.key + ' ' + mb(m.size)).join(', ') : 'нет (кнопка ниже: rife425_h.onnx или rife425.onnx для уровней 4 и 5; rife425_wgsl_f16.bin для кусков)'));
      if (RF.status === 'loading') lines.push('Загрузка ORT и модели…');
      if (RF.status === 'none') lines.push('Модель не загружена: «Быстрая» и «Подробная» работают как «Тщательная».');
      if (RF.status === 'error') lines.push('Ошибка: ' + RF.err + ' (пока работает «Тщательная»)');
      if (RF.status === 'ready') lines.push(`Готово: ${RF.model}, сетка ${RF.dims}, ORT ${ML.ORT_VER} (${ML.state.how || 'не загружен'}).`);
      el.querySelector('[data-rf-note]').textContent = lines.join('\n');
      el.querySelector('[data-rf-del]').disabled = !RF.models.length;
      el.querySelectorAll('[data-rf-ds] button').forEach((b) => b.classList.toggle('on', +b.dataset.v === (S.rfDs | 0)));
    },
  });

  // ----- RIFE 4.25 на WebGPU (WGSL): генераторы свёрток IFRNet/RIFE (сверено с PyTorch: f16 62–76 дБ, f32 129–141 дБ) -----
  const WG = (() => {
  const SB = () => GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC;
  const u = (v) => (v >>> 0) + 'u';
  const hdrOf = (f16, accF32) => (f16 ? 'enable f16;\n' : '') + `alias T = ${f16 ? 'f16' : 'f32'};\nalias A = ${f16 && !accF32 ? 'f16' : 'f32'};\n`;
  const TYN = (ty) => (ty === 'f32' ? 'f32' : 'T');

  // ---------------------------------------------------------------- обычная свёртка 3x3
  // s: {OW,OH,WIN,HIN,stride, segs:[{bi,ty,nv,ps,bs,bo,c4}|{konst:true}], cin4,cout4,wo,bo,ao, prelu, res:{ty,ps,bs,bo,c4}|null,
  //     outA:{ty,ps,bs,bo,c4}, outB:{split,ty,ps,bs,bo,c4}|null, ocb, tx,ty (размер workgroup), px,py (плитка выходных пикселей на поток)}
  function genConv(s, hdr) {
    const ocb = s.ocb, NG = Math.ceil(s.cout4 / ocb), PX = s.px || 1, PY = s.py || 1, S = s.stride;
    const RR = S * (PY - 1) + 3, CC = S * (PX - 1) + 3;
    let src = hdr + '@group(0) @binding(0) var<storage, read> wts: array<vec4<T>>;\n';
    const usedIn = new Set(s.segs.filter((q) => !q.konst).map((q) => q.bi));
    const inTy = {}; s.segs.forEach((q) => { if (!q.konst) inTy[q.bi] = q.ty; });
    for (const bi of usedIn) src += `@group(0) @binding(${1 + bi}) var<storage, read> in${bi}: array<vec4<${TYN(inTy[bi])}>>;\n`;
    if (s.res) src += `@group(0) @binding(3) var<storage, read> rs: array<vec4<${TYN(s.res.ty)}>>;\n`;
    src += `@group(0) @binding(4) var<storage, read_write> oa: array<vec4<${TYN(s.outA.ty)}>>;\n`;
    if (s.outB) src += `@group(0) @binding(5) var<storage, read_write> ob_: array<vec4<${TYN(s.outB.ty)}>>;\n`;
    if (s.segs.some((q) => q.konst)) src += '@group(0) @binding(6) var<uniform> tt: vec4<f32>;\n';
    src += `const OW=${u(s.OW)}; const OH=${u(s.OH)}; const WIN=${u(s.WIN)}; const HIN=${u(s.HIN)}; const CIN4=${u(s.cin4)}; const COUT4=${u(s.cout4)};\n`;
    src += `@compute @workgroup_size(${s.tx},${s.ty},1)\nfn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {\n`;
    src += `  let ox0 = gid.x * ${PX}u; let oy0 = gid.y * ${PY}u;\n  if (ox0 >= OW || oy0 >= OH) { return; }\n  let n = wid.z / ${u(NG)};\n  let gs = (wid.z % ${u(NG)}) * ${u(ocb)};\n`;
    src += `  let iyb = i32(oy0) * ${S} - 1; let ixb = i32(ox0) * ${S} - 1;\n`;
    // патч входа RR x CC
    for (let r = 0; r < RR; r++) {
      src += `  let iy${r} = iyb + ${r}; let vy${r} = iy${r} >= 0 && iy${r} < i32(HIN);\n`;
    }
    for (let c = 0; c < CC; c++) src += `  let ix${c} = ixb + ${c}; let vx${c} = ix${c} >= 0 && ix${c} < i32(WIN);\n`;
    for (let r = 0; r < RR; r++) for (let c = 0; c < CC; c++)
      src += `  let v${r}_${c} = vy${r} && vx${c}; let p${r}_${c} = select(0u, u32(iy${r}) * WIN + u32(ix${c}), v${r}_${c});\n`;
    for (let b = 0; b < ocb; b++) {
      src += `  let g${b} = min(gs + ${b}u, COUT4 - 1u);\n  let wb${b} = (g${b} * CIN4) * 36u + ${u(s.wo)};\n`;
      for (let y = 0; y < PY; y++) for (let x = 0; x < PX; x++) src += `  var acc${b}_${y}_${x} = vec4<A>(0.0);\n`;
    }
    const fmaTap = (xexpr, ky, kx, jOff) => {
      // для всех b: weights, затем все пиксели плитки
      let o = '';
      for (let b = 0; b < ocb; b++) for (let c = 0; c < 4; c++) {
        o += `    { let w = vec4<A>(wts[${jOff(b)} + ${(ky * 3 + kx) * 4 + c}u]);\n`;
        for (let y = 0; y < PY; y++) for (let x = 0; x < PX; x++)
          o += `      acc${b}_${y}_${x} = fma(vec4<A>(${xexpr(S * y + ky, S * x + kx)}.${'xyzw'[c]}), w, acc${b}_${y}_${x});\n`;
        o += '    }\n';
      }
      return o;
    };
    let off = 0;
    s.segs.forEach((q, k) => {
      if (q.konst) {
        for (let r = 0; r < RR; r++) for (let c = 0; c < CC; c++) src += `  let k${k}_${r}_${c} = select(vec4<A>(0.0), vec4<A>(A(tt.x), A(0.0), A(0.0), A(0.0)), v${r}_${c});\n`;
        // только канал x ненулевой
        for (let ky = 0; ky < 3; ky++) for (let kx = 0; kx < 3; kx++) for (let b = 0; b < ocb; b++) {
          src += `  { let w = vec4<A>(wts[wb${b} + ${(off * 9 + ky * 3 + kx) * 4}u]);\n`;
          for (let y = 0; y < PY; y++) for (let x = 0; x < PX; x++) src += `    acc${b}_${y}_${x} = fma(vec4<A>(k${k}_${S * y + ky}_${S * x + kx}.x), w, acc${b}_${y}_${x});\n`;
          src += '  }\n';
        }
        off += 1;
      } else {
        const tn = TYN(q.ty);
        src += `  for (var j = 0u; j < ${u(q.nv)}; j = j + 1u) {\n`;
        for (let r = 0; r < RR; r++) for (let c = 0; c < CC; c++)
          src += `    let x${r}_${c} = vec4<A>(select(vec4<${tn}>(0.0), in${q.bi}[n * ${u(q.bs)} + ${u(q.bo)} + (${u(q.c4)} + j) * ${u(q.cs)} + p${r}_${c} * ${u(q.ps)}], v${r}_${c}));\n`;
        for (let b = 0; b < ocb; b++) src += `    let wj${b} = wb${b} + (${u(off)} + j) * 36u;\n`;
        for (let ky = 0; ky < 3; ky++) for (let kx = 0; kx < 3; kx++)
          src += fmaTap((r, c) => `x${r}_${c}`, ky, kx, (b) => `wj${b}`);
        src += '  }\n';
        off += q.nv;
      }
    });
    if (off !== s.cin4) throw new Error(`cin4 mismatch ${off} != ${s.cin4} (${s.name})`);
    for (let b = 0; b < ocb; b++) {
      src += `  { let gg = gs + ${b}u;\n    if (gg < COUT4) {\n      let bias = vec4<A>(wts[${u(s.bo)} + gg]);\n`;
      if (s.prelu) src += `      let al = vec4<A>(wts[${u(s.ao)} + gg]);\n`;
      for (let y = 0; y < PY; y++) for (let x = 0; x < PX; x++) {
        src += `      { let oy = oy0 + ${y}u; let ox = ox0 + ${x}u;\n        if (oy < OH && ox < OW) { let pix = oy * OW + ox;\n          var v = acc${b}_${y}_${x} + bias;\n`;
        if (s.res) src += `          v = v + vec4<A>(rs[n * ${u(s.res.bs)} + ${u(s.res.bo)} + (${u(s.res.c4)} + gg) * ${u(s.res.cs)} + pix * ${u(s.res.ps)}]);\n`;
        if (s.prelu) src += `          v = select(v * al, v, v > vec4<A>(0.0));\n`;
        const a = s.outA;
        if (s.outB) {
          const bq = s.outB;
          src += `          if (gg < ${u(bq.split)}) { oa[n * ${u(a.bs)} + ${u(a.bo)} + (${u(a.c4)} + gg) * ${u(a.cs)} + pix * ${u(a.ps)}] = vec4<${TYN(a.ty)}>(v); }\n`;
          src += `          else { ob_[n * ${u(bq.bs)} + ${u(bq.bo)} + (${u(bq.c4)} + gg - ${u(bq.split)}) * ${u(bq.cs)} + pix * ${u(bq.ps)}] = vec4<${TYN(bq.ty)}>(v); }\n`;
        } else src += `          oa[n * ${u(a.bs)} + ${u(a.bo)} + (${u(a.c4)} + gg) * ${u(a.cs)} + pix * ${u(a.ps)}] = vec4<${TYN(a.ty)}>(v);\n`;
        src += '        }\n      }\n';
      }
      src += '    }\n  }\n';
    }
    src += '}\n';
    return { src, grid: [Math.ceil(s.OW / (s.tx * PX)), Math.ceil(s.OH / (s.ty * PY)), s.nb * NG] };
  }

  // ---------------------------------------------------------------- ConvTranspose2d 4x4 stride 2 pad 1 (фазовая форма)
  // поток группа 0 -> outF (+ 2*bilinear_up(prev), если accum), группы >=1 -> outX, слот gg-1
  const DYT = [[-1, 0], [0, 1]];
  function genConvT(s, hdr) {
    const ocb = s.ocb, NG = Math.ceil(s.cout4 / ocb), q = s.seg;
    let src = hdr + '@group(0) @binding(0) var<storage, read> wts: array<vec4<T>>;\n';
    src += `@group(0) @binding(1) var<storage, read> in0: array<vec4<${TYN(q.ty)}>>;\n`;
    if (s.accum) src += '@group(0) @binding(3) var<storage, read> prev: array<vec4<f32>>;\n';
    if (!s.plain) src += '@group(0) @binding(4) var<storage, read_write> of_: array<vec4<f32>>;\n';
    if (s.plain || s.cout4 > 1) src += `@group(0) @binding(5) var<storage, read_write> ox_: array<vec4<${TYN(s.outX.ty)}>>;\n`;
    src += `const WIN=${u(s.WIN)}; const HIN=${u(s.HIN)}; const CIN4=${u(s.cin4)}; const COUT4=${u(s.cout4)}; const OWD=${u(s.WIN * 2)};\n`;
    if (s.accum) {
      src += `const HP=${u(s.accum.HP)}; const WP=${u(s.accum.WP)};\n`;
      src += `fn upflow(n: u32, oy: u32, ox: u32) -> vec4<f32> {
  let sy = max((f32(oy) + 0.5) * 0.5 - 0.5, 0.0); let sx = max((f32(ox) + 0.5) * 0.5 - 0.5, 0.0);
  let y0f = floor(sy); let x0f = floor(sx);
  let y0 = u32(y0f); let x0 = u32(x0f); let y1 = min(y0 + 1u, HP - 1u); let x1 = min(x0 + 1u, WP - 1u);
  let ly = sy - y0f; let lx = sx - x0f; let b = n * HP * WP;
  return mix(mix(prev[b + y0 * WP + x0], prev[b + y0 * WP + x1], lx), mix(prev[b + y1 * WP + x0], prev[b + y1 * WP + x1], lx), ly);
}\n`;
    }
    src += `@compute @workgroup_size(${s.tx},${s.ty},1)\nfn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {\n`;
    src += `  let mx = gid.x; let my = gid.y;\n  if (mx >= WIN || my >= HIN) { return; }\n  let n = wid.z / ${u(NG)};\n  let gs = (wid.z % ${u(NG)}) * ${u(ocb)};\n`;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const k = `${dy + 1}${dx + 1}`;
      src += `  let yy${k} = i32(my) + (${dy}); let xx${k} = i32(mx) + (${dx});\n`;
      src += `  let v${k} = yy${k} >= 0 && yy${k} < i32(HIN) && xx${k} >= 0 && xx${k} < i32(WIN);\n`;
      src += `  let p${k} = select(0u, u32(yy${k}) * WIN + u32(xx${k}), v${k});\n`;
    }
    for (let b = 0; b < ocb; b++) {
      src += `  let g${b} = min(gs + ${b}u, COUT4 - 1u);\n  let wb${b} = (g${b} * CIN4) * 64u + ${u(s.wo)};\n`;
      for (let ph = 0; ph < 4; ph++) src += `  var a${ph}_${b} = vec4<A>(0.0);\n`;
    }
    src += `  for (var j = 0u; j < CIN4; j = j + 1u) {\n`;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const k = `${dy + 1}${dx + 1}`;
      src += `    let x${k} = vec4<A>(select(vec4<${TYN(q.ty)}>(0.0), in0[n * ${u(q.bs)} + ${u(q.bo)} + (${u(q.c4)} + j) * ${u(q.cs)} + p${k} * ${u(q.ps)}], v${k}));\n`;
    }
    for (let b = 0; b < ocb; b++) src += `    let wj${b} = wb${b} + j * 64u;\n`;
    for (let py = 0; py < 2; py++) for (let px = 0; px < 2; px++) for (let sy = 0; sy < 2; sy++) for (let sx = 0; sx < 2; sx++) {
      const dy = DYT[py][sy], dx = DYT[px][sx], k = `${dy + 1}${dx + 1}`, tap = ((py * 2 + px) * 2 + sy) * 2 + sx;
      for (let b = 0; b < ocb; b++) for (let c = 0; c < 4; c++)
        src += `    a${py * 2 + px}_${b} = fma(vec4<A>(x${k}.${'xyzw'[c]}), vec4<A>(wts[wj${b} + ${tap * 4 + c}u]), a${py * 2 + px}_${b});\n`;
    }
    src += '  }\n';
    for (let b = 0; b < ocb; b++) {
      src += `  { let gg = gs + ${b}u;\n    if (gg < COUT4) {\n      let bias = vec4<A>(wts[${u(s.bo)} + gg]);\n`;
      for (let ph = 0; ph < 4; ph++) {
        const py = ph >> 1, px = ph & 1;
        src += `      { let oy = my * 2u + ${py}u; let ox = mx * 2u + ${px}u; let pix = oy * OWD + ox;\n        var v = a${ph}_${b} + bias;\n`;
        if (s.plain) { src += `        ox_[n * ${u(s.outX.bs)} + ${u(s.outX.bo)} + (${u(s.outX.c4)} + gg) * ${u(s.outX.cs)} + pix * ${u(s.outX.ps)}] = vec4<${TYN(s.outX.ty)}>(v);\n      }\n`; continue; }
        src += '        if (gg == 0u) {\n          var f = vec4<f32>(v);\n';
        if (s.accum) src += '          f = f + 2.0 * upflow(n, oy, ox);\n';
        src += `          of_[n * ${u(s.outF.bs)} + pix] = f;\n        }`;
        if (s.cout4 > 1) src += ` else { ox_[n * ${u(s.outX.bs)} + ${u(s.outX.bo)} + (${u(s.outX.c4)} + gg - 1u) * ${u(s.outX.cs)} + pix * ${u(s.outX.ps)}] = vec4<${TYN(s.outX.ty)}>(v); }`;
        src += '\n      }\n';
      }
      src += '    }\n  }\n';
    }
    src += '}\n';
    return { src, grid: [Math.ceil(s.WIN / s.tx), Math.ceil(s.HIN / s.ty), s.nb * NG] };
  }


  const padMult = (scale) => Math.round(64 / scale);  // H/s0 должно делиться на 4, s0 = 16/scale

  // ---- вход блока 0: resize 1/S (bilinear, align_corners=False) [img0, img1, f0, f1, t] -> 4 группы (15 канала + 0)
  function genPrep0(s, hdr) {
    const P = s.PW * s.PH;
    let src = hdr + `@group(0) @binding(1) var<storage, read> img: array<vec4<T>>;
@group(0) @binding(2) var<storage, read> hf: array<vec4<T>>;
@group(0) @binding(4) var<storage, read_write> inb: array<vec4<T>>;
@group(0) @binding(6) var<uniform> tt: vec4<f32>;
const PW=${u(s.PW)}; const PH=${u(s.PH)}; const P=${u(P)}; const OW=${u(s.OW)}; const OH=${u(s.OH)};
@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {
  let x = gid.x; let y = gid.y; if (x >= OW || y >= OH) { return; }
  let n = wid.z;
  let sy = max((f32(y) + 0.5) * ${s.S.toFixed(1)} - 0.5, 0.0); let sx = max((f32(x) + 0.5) * ${s.S.toFixed(1)} - 0.5, 0.0);
  let y0f = floor(sy); let x0f = floor(sx); let y0 = u32(y0f); let x0 = u32(x0f); let y1 = min(y0 + 1u, PH - 1u); let x1 = min(x0 + 1u, PW - 1u);
  let ly = sy - y0f; let lx = sx - x0f;
  let i00 = y0 * PW + x0; let i01 = y0 * PW + x1; let i10 = y1 * PW + x0; let i11 = y1 * PW + x1;
  let b0 = (n * 2u) * P; let b1 = (n * 2u + 1u) * P;
  let a0 = mix(mix(vec4<f32>(img[b0 + i00]), vec4<f32>(img[b0 + i01]), lx), mix(vec4<f32>(img[b0 + i10]), vec4<f32>(img[b0 + i11]), lx), ly);
  let a1 = mix(mix(vec4<f32>(img[b1 + i00]), vec4<f32>(img[b1 + i01]), lx), mix(vec4<f32>(img[b1 + i10]), vec4<f32>(img[b1 + i11]), lx), ly);
  let f0 = mix(mix(vec4<f32>(hf[b0 + i00]), vec4<f32>(hf[b0 + i01]), lx), mix(vec4<f32>(hf[b0 + i10]), vec4<f32>(hf[b0 + i11]), lx), ly);
  let f1 = mix(mix(vec4<f32>(hf[b1 + i00]), vec4<f32>(hf[b1 + i01]), lx), mix(vec4<f32>(hf[b1 + i10]), vec4<f32>(hf[b1 + i11]), lx), ly);
  let o = n * ${u(s.inb.bs)} + (y * OW + x) * ${u(s.inb.ps)};
  inb[o] = vec4<T>(vec4<f32>(a0.x, a0.y, a0.z, a1.x));
  inb[o + ${u(s.inb.cs)}] = vec4<T>(vec4<f32>(a1.y, a1.z, f0.x, f0.y));
  inb[o + ${u(2 * s.inb.cs)}] = vec4<T>(vec4<f32>(f0.z, f0.w, f1.x, f1.y));
  inb[o + ${u(3 * s.inb.cs)}] = vec4<T>(vec4<f32>(f1.z, f1.w, tt.x, 0.0));
}\n`;
    return { src, grid: [Math.ceil(s.OW / 8), Math.ceil(s.OH / 8), s.N] };
  }

  // ---- вход блоков 1..4: warp на полном разрешении (PH x PW), затем resize 1/S; 7 групп = 28 каналов
  // порядок: w0(3) w1(3) wf0(4) wf1(4) t mask feat(8) flow(4)/S
  function genPrep(s, hdr) {
    const P = s.PW * s.PH, S = s.S;
    let src = hdr + `@group(0) @binding(1) var<storage, read> img: array<vec4<T>>;
@group(0) @binding(2) var<storage, read> hf: array<vec4<T>>;
@group(0) @binding(3) var<storage, read> flw: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read> mf: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read_write> inb: array<vec4<T>>;
@group(0) @binding(6) var<uniform> tt: vec4<f32>;
const PW=${u(s.PW)}; const PH=${u(s.PH)}; const P=${u(P)}; const OW=${u(s.OW)}; const OH=${u(s.OH)};
fn simg(n: u32, fr: u32, px: f32, py: f32) -> vec4<f32> {
  let cx = clamp(px, 0.0, f32(PW - 1u)); let cy = clamp(py, 0.0, f32(PH - 1u));
  let x0f = floor(cx); let y0f = floor(cy); let wx = cx - x0f; let wy = cy - y0f;
  let x0 = u32(x0f); let y0 = u32(y0f); let x1 = min(x0 + 1u, PW - 1u); let y1 = min(y0 + 1u, PH - 1u);
  let b = (n * 2u + fr) * P;
  return mix(mix(vec4<f32>(img[b + y0 * PW + x0]), vec4<f32>(img[b + y0 * PW + x1]), wx), mix(vec4<f32>(img[b + y1 * PW + x0]), vec4<f32>(img[b + y1 * PW + x1]), wx), wy);
}
fn shf(n: u32, fr: u32, px: f32, py: f32) -> vec4<f32> {
  let cx = clamp(px, 0.0, f32(PW - 1u)); let cy = clamp(py, 0.0, f32(PH - 1u));
  let x0f = floor(cx); let y0f = floor(cy); let wx = cx - x0f; let wy = cy - y0f;
  let x0 = u32(x0f); let y0 = u32(y0f); let x1 = min(x0 + 1u, PW - 1u); let y1 = min(y0 + 1u, PH - 1u);
  let b = (n * 2u + fr) * P;
  return mix(mix(vec4<f32>(hf[b + y0 * PW + x0]), vec4<f32>(hf[b + y0 * PW + x1]), wx), mix(vec4<f32>(hf[b + y1 * PW + x0]), vec4<f32>(hf[b + y1 * PW + x1]), wx), wy);
}
@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {
  let x = gid.x; let y = gid.y; if (x >= OW || y >= OH) { return; }
  let n = wid.z;
  let sy = max((f32(y) + 0.5) * ${S.toFixed(1)} - 0.5, 0.0); let sx = max((f32(x) + 0.5) * ${S.toFixed(1)} - 0.5, 0.0);
  let y0f = floor(sy); let x0f = floor(sx); let y0 = u32(y0f); let x0 = u32(x0f); let y1 = min(y0 + 1u, PH - 1u); let x1 = min(x0 + 1u, PW - 1u);
  let ly = sy - y0f; let lx = sx - x0f;
`;
    for (let g = 0; g < 7; g++) src += `  var o${g} = vec4<f32>(0.0);\n`;
    const corners = S === 1 ? [['y0', 'x0', '1.0']] : [['y0', 'x0', '(1.0 - ly) * (1.0 - lx)'], ['y0', 'x1', '(1.0 - ly) * lx'], ['y1', 'x0', 'ly * (1.0 - lx)'], ['y1', 'x1', 'ly * lx']];
    corners.forEach(([cy, cx, w], k) => {
      src += `  {\n    let qy = ${cy}; let qx = ${cx}; let wgt = ${w}; let q = n * P + qy * PW + qx;
    let fl = flw[q]; let m0 = mf[q * 3u]; let m1 = mf[q * 3u + 1u]; let m2 = mf[q * 3u + 2u];
    let fx = f32(qx); let fy = f32(qy);
    let w0 = simg(n, 0u, fx + fl.x, fy + fl.y); let w1 = simg(n, 1u, fx + fl.z, fy + fl.w);
    let e0 = shf(n, 0u, fx + fl.x, fy + fl.y); let e1 = shf(n, 1u, fx + fl.z, fy + fl.w);
    o0 = o0 + wgt * vec4<f32>(w0.x, w0.y, w0.z, w1.x);
    o1 = o1 + wgt * vec4<f32>(w1.y, w1.z, e0.x, e0.y);
    o2 = o2 + wgt * vec4<f32>(e0.z, e0.w, e1.x, e1.y);
    o3 = o3 + wgt * vec4<f32>(e1.z, e1.w, tt.x, m0.x);
    o4 = o4 + wgt * vec4<f32>(m0.y, m0.z, m0.w, m1.x);
    o5 = o5 + wgt * vec4<f32>(m1.y, m1.z, m1.w, m2.x);
    o6 = o6 + wgt * fl * ${(1 / S).toFixed(8)};
  }\n`;
    });
    src += `  let o = n * ${u(s.inb.bs)} + (y * OW + x) * ${u(s.inb.ps)};\n`;
    for (let g = 0; g < 7; g++) src += `  inb[o + ${u(g * s.inb.cs)}] = vec4<T>(o${g});\n`;
    src += '}\n';
    return { src, grid: [Math.ceil(s.OW / 8), Math.ceil(s.OH / 8), s.N] };
  }

  // ---- пост-обработка блока: PixelShuffle (раскладка группа=канал, 2x2 в компонентах), resize x S, flow*S, накопление
  function genPost(s, hdr) {
    const P = s.PW * s.PH, S = s.S, h0 = s.PH / S, w0 = s.PW / S, T_ = s.tmp;
    let src = hdr + `@group(0) @binding(1) var<storage, read> tmp: array<vec4<T>>;
@group(0) @binding(2) var<storage, read_write> flw: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read_write> mf: array<vec4<f32>>;
const PW=${u(s.PW)}; const PH=${u(s.PH)}; const P=${u(P)}; const H0=${u(h0)}; const W0=${u(w0)}; const WH=${u(w0 / 2)};
@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {
  let x = gid.x; let y = gid.y; if (x >= PW || y >= PH) { return; }
  let n = wid.z;
`;
    for (let c = 0; c < 13; c++) src += `  var a${c} = 0.0;\n`;
    if (S === 1) {
      src += '  let ly = 0.0; let lx = 0.0; let y0 = y; let x0 = x; let y1 = y; let x1 = x;\n';
    } else {
      src += `  let sy = max((f32(y) + 0.5) / ${S.toFixed(1)} - 0.5, 0.0); let sx = max((f32(x) + 0.5) / ${S.toFixed(1)} - 0.5, 0.0);
  let y0f = floor(sy); let x0f = floor(sx); let y0 = u32(y0f); let x0 = u32(x0f); let y1 = min(y0 + 1u, H0 - 1u); let x1 = min(x0 + 1u, W0 - 1u);
  let ly = sy - y0f; let lx = sx - x0f;
`;
    }
    const corners = S === 1 ? [['y0', 'x0', '1.0']] : [['y0', 'x0', '(1.0 - ly) * (1.0 - lx)'], ['y0', 'x1', '(1.0 - ly) * lx'], ['y1', 'x0', 'ly * (1.0 - lx)'], ['y1', 'x1', 'ly * lx']];
    corners.forEach(([cy, cx, w]) => {
      src += `  {\n    let cy = ${cy}; let cx = ${cx}; let wgt = ${w}; let comp = (cy & 1u) * 2u + (cx & 1u);
    let base = n * ${u(T_.bs)} + ((cy >> 1u) * WH + (cx >> 1u)) * ${u(T_.ps)};\n`;
      for (let c = 0; c < 13; c++) src += `    a${c} = a${c} + wgt * f32(tmp[base + ${u(c * T_.cs)}][comp]);\n`;
      src += '  }\n';
    });
    src += `  let q = n * P + y * PW + x;
  var fl = vec4<f32>(a0, a1, a2, a3) * ${S.toFixed(1)};
${s.first ? '' : '  fl = fl + flw[q];\n'}  flw[q] = fl;
  mf[q * 3u] = vec4<f32>(a4, a5, a6, a7);
  mf[q * 3u + 1u] = vec4<f32>(a8, a9, a10, a11);
  mf[q * 3u + 2u] = vec4<f32>(a12, 0.0, 0.0, 0.0);
}\n`;
    return { src, grid: [Math.ceil(s.PW / 8), Math.ceil(s.PH / 8), s.N] };
  }

  // ---- финал: warp кадров потоком, mask=sigmoid, смешение, clamp
  function genFinalR(s, hdr) {
    const P = s.PW * s.PH;
    const src = hdr + `@group(0) @binding(1) var<storage, read> img: array<vec4<T>>;
@group(0) @binding(3) var<storage, read> flw: array<vec4<f32>>;
@group(0) @binding(5) var<storage, read> mf: array<vec4<f32>>;
@group(0) @binding(4) var<storage, read_write> outb: array<vec4<f32>>;
const PW=${u(s.PW)}; const PH=${u(s.PH)}; const P=${u(P)};
fn simg(n: u32, fr: u32, px: f32, py: f32) -> vec4<f32> {
  let cx = clamp(px, 0.0, f32(PW - 1u)); let cy = clamp(py, 0.0, f32(PH - 1u));
  let x0f = floor(cx); let y0f = floor(cy); let wx = cx - x0f; let wy = cy - y0f;
  let x0 = u32(x0f); let y0 = u32(y0f); let x1 = min(x0 + 1u, PW - 1u); let y1 = min(y0 + 1u, PH - 1u);
  let b = (n * 2u + fr) * P;
  return mix(mix(vec4<f32>(img[b + y0 * PW + x0]), vec4<f32>(img[b + y0 * PW + x1]), wx), mix(vec4<f32>(img[b + y1 * PW + x0]), vec4<f32>(img[b + y1 * PW + x1]), wx), wy);
}
@compute @workgroup_size(8,8,1)
fn main(@builtin(global_invocation_id) gid: vec3<u32>, @builtin(workgroup_id) wid: vec3<u32>) {
  let x = gid.x; let y = gid.y; if (x >= PW || y >= PH) { return; }
  let n = wid.z; let q = n * P + y * PW + x;
  let fl = flw[q]; let mk = 1.0 / (1.0 + exp(-mf[q * 3u].x));
  let w0 = simg(n, 0u, f32(x) + fl.x, f32(y) + fl.y); let w1 = simg(n, 1u, f32(x) + fl.z, f32(y) + fl.w);
  outb[q] = vec4<f32>(clamp(w0.xyz * mk + w1.xyz * (1.0 - mk), vec3<f32>(0.0), vec3<f32>(1.0)), 1.0);
}\n`;
    return { src, grid: [Math.ceil(s.PW / 8), Math.ceil(s.PH / 8), s.N] };
  }

  async function create(dev, o) {   // o: {N, f16, weights | wbuf, layout, PW, PH, scale, nT, pipeCache, noFinal}
    const { N, f16, weights, layout } = o;
    const scale = o.scale || 1, nT = o.nT || 2, accF32 = o.accF32 !== false;
    const mult = padMult(scale);
    const PW = o.PW, PH = o.PH;   // уже дополненный размер
    if (PW % mult || PH % mult) throw new Error(`PW,PH кратны ${mult}`);
    const P = PW * PH;
    const hdr = hdrOf(f16, accF32);
    const TB = f16 ? 8 : 16, L = layout.layers;
    const mk = (n4, f32) => dev.createBuffer({ size: Math.max(16, n4 * (f32 ? 16 : TB)), usage: SB() });
    let wbuf = o.wbuf;
    if (!wbuf) { wbuf = dev.createBuffer({ size: weights.byteLength, usage: SB() }); dev.queue.writeBuffer(wbuf, 0, weights); }
    const planar = !!o.planar;
    const D = (Pn, C4) => (planar ? { ps: 1, cs: Pn, bs: Pn * C4 } : { ps: C4, cs: 1, bs: Pn * C4 });
    const OCB = Object.assign({ head: 2, blk: 2 }, o.ocb || {});
    const TL = Object.assign({ px: 1, py: 1 }, o.tile || {});
    const tile = (w) => (w >= 8 ? [8, 8] : [4, 4]);
    const B = {};
    B.img = mk(N * 2 * P);
    B.hx0 = mk(2 * N * (P / 4) * 4); B.hx1 = mk(2 * N * (P / 4) * 4); B.hf = mk(2 * N * P);
    B.flw = mk(N * P, true); B.mf = mk(N * P * 3, true);
    B.out = []; B.tb = [];
    for (let i = 0; i < nT; i++) {
      if (!o.noFinal) B.out.push(dev.createBuffer({ size: N * P * 16, usage: SB() }));
      B.tb.push(dev.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }));
    }
    const CS = o.CS || [192, 128, 96, 64, 32];
    const Ss = [16, 8, 4, 2, 1].map((v) => Math.round(v / scale));
    const blk = CS.map((c, b) => {
      const S = Ss[b], h0 = PH / S, w0 = PW / S, h1 = h0 / 2, w1 = w0 / 2, h2 = h0 / 4, w2 = w0 / 4;
      const g = { c, S, h0, w0, h1, w1, h2, w2, cin4: b === 0 ? 4 : 7 };
      g.inb = mk(N * h0 * w0 * g.cin4); g.a1 = mk(N * h1 * w1 * (c / 8)); g.a2 = mk(N * h2 * w2 * (c / 4));
      g.r0 = mk(N * h2 * w2 * (c / 4)); g.r1 = mk(N * h2 * w2 * (c / 4)); g.tmp = mk(N * h1 * w1 * 13);
      return g;
    });
    const jobsHead = [], jobsT = Array.from({ length: nT }, () => []);
    function conv(list, name, lay, p) {
      const ly = L[lay], [tx, ty] = tile(p.OW);
      const s = Object.assign({ name, cin4: ly.cin4, cout4: ly.cout4, wo: ly.w, bo: ly.b, ao: ly.a, prelu: true, ocb: p.ocb || OCB.blk, tx, ty, px: p.OW >= 16 ? TL.px : 1, py: p.OW >= 16 ? TL.py : 1 }, p);
      const g = genConv(s, hdr);
      list.push({ name, src: g.src, grid: g.grid, bind: p.bind });
    }
    function convT(list, name, lay, p) {
      const ly = L[lay], [tx, ty] = tile(p.WIN);
      const s = Object.assign({ cin4: ly.cin4, cout4: ly.cout4, wo: ly.w, bo: ly.b, ocb: OCB.blk, tx, ty, plain: true }, p);
      const g = genConvT(s, hdr);
      list.push({ name, src: g.src, grid: g.grid, bind: p.bind });
    }
    const T = (o2) => Object.assign({ ty: 'T', bo: 0, c4: 0 }, o2);
    // ---- Head (оба кадра: батч 2N поверх IMG [n][fr][P])
    {
      const hw = PW / 2, hh = PH / 2, Ph = hw * hh, nb = 2 * N;
      conv(jobsHead, 'h0', 'h0', { OW: hw, OH: hh, WIN: PW, HIN: PH, stride: 2, nb, ocb: OCB.head, segs: [Object.assign({ bi: 0, ty: 'T', nv: 1, bo: 0, c4: 0 }, D(P, 1))], outA: T(D(Ph, 4)), bind: { 0: wbuf, 1: B.img, 4: B.hx0 } });
      conv(jobsHead, 'h1', 'h1', { OW: hw, OH: hh, WIN: hw, HIN: hh, stride: 1, nb, ocb: OCB.head, segs: [Object.assign({ bi: 0, ty: 'T', nv: 4, bo: 0, c4: 0 }, D(Ph, 4))], outA: T(D(Ph, 4)), bind: { 0: wbuf, 1: B.hx0, 4: B.hx1 } });
      conv(jobsHead, 'h2', 'h2', { OW: hw, OH: hh, WIN: hw, HIN: hh, stride: 1, nb, ocb: OCB.head, segs: [Object.assign({ bi: 0, ty: 'T', nv: 4, bo: 0, c4: 0 }, D(Ph, 4))], outA: T(D(Ph, 4)), bind: { 0: wbuf, 1: B.hx1, 4: B.hx0 } });
      convT(jobsHead, 'h3', 'h3', { WIN: hw, HIN: hh, nb, seg: T(D(Ph, 4)), outX: T(D(P, 1)), bind: { 0: wbuf, 1: B.hx0, 5: B.hf } });
    }
    // ---- блоки
    for (let ti = 0; ti < nT; ti++) {
      const jobs = jobsT[ti];
      blk.forEach((g, b) => {
        const { c, S, h0, w0, h1, w1, h2, w2 } = g;
        // вход
        const inb = D(h0 * w0, g.cin4);
        if (b === 0) {
          const p = genPrep0({ PW, PH, OW: w0, OH: h0, S, N, inb }, hdr);
          jobs.push({ name: 'b0prep', src: p.src, grid: p.grid, bind: { 1: B.img, 2: B.hf, 4: g.inb, 6: B.tb[ti] } });
        } else {
          const p = genPrep({ PW, PH, OW: w0, OH: h0, S, N, inb }, hdr);
          jobs.push({ name: `b${b}prep`, src: p.src, grid: p.grid, bind: { 1: B.img, 2: B.hf, 3: B.flw, 5: B.mf, 4: g.inb, 6: B.tb[ti] } });
        }
        const c4a = c / 8, c4b = c / 4;
        conv(jobs, `b${b}a`, `b${b}a`, { OW: w1, OH: h1, WIN: w0, HIN: h0, stride: 2, nb: N, segs: [Object.assign({ bi: 0, ty: 'T', nv: g.cin4 }, T(inb))], outA: T(D(h1 * w1, c4a)), bind: { 0: wbuf, 1: g.inb, 4: g.a1 } });
        conv(jobs, `b${b}b`, `b${b}b`, { OW: w2, OH: h2, WIN: w1, HIN: h1, stride: 2, nb: N, segs: [Object.assign({ bi: 0, ty: 'T', nv: c4a }, T(D(h1 * w1, c4a)))], outA: T(D(h2 * w2, c4b)), bind: { 0: wbuf, 1: g.a1, 4: g.a2 } });
        const rd = T(D(h2 * w2, c4b));
        for (let k = 0; k < 8; k++) {
          const ib = k === 0 ? g.a2 : (k % 2 ? g.r0 : g.r1), ob = k % 2 ? g.r1 : g.r0;
          conv(jobs, `b${b}r${k}`, `b${b}r${k}`, { OW: w2, OH: h2, WIN: w2, HIN: h2, stride: 1, nb: N, segs: [Object.assign({ bi: 0, nv: c4b }, rd)], res: rd, outA: rd, bind: { 0: wbuf, 1: ib, 3: ib, 4: ob } });
        }
        const tmpd = T(D(h1 * w1, 13));
        convT(jobs, `b${b}t`, `b${b}t`, { WIN: w2, HIN: h2, nb: N, seg: rd, outX: tmpd, bind: { 0: wbuf, 1: g.r1, 5: g.tmp } });
        const po = genPost({ PW, PH, S, N, tmp: tmpd, first: b === 0 }, hdr);
        jobs.push({ name: `b${b}post`, src: po.src, grid: po.grid, bind: { 1: g.tmp, 2: B.flw, 4: B.mf } });
      });
      if (!o.noFinal) {
        const fg = genFinalR({ PW, PH, N }, hdr);
        jobs.push({ name: 'final', src: fg.src, grid: fg.grid, bind: { 1: B.img, 3: B.flw, 5: B.mf, 4: B.out[ti] } });
      }
    }
    const cache = o.pipeCache || new Map(), errs = [];
    const all = [...jobsHead, ...jobsT.flat()];
    for (const j of all) if (!cache.has(j.src)) {
      const mod = dev.createShaderModule({ code: j.src });
      cache.set(j.src, { mod, p: null });
      mod.getCompilationInfo().then((ci) => { for (const m of ci.messages) if (m.type === 'error') errs.push(`${j.name}: ${m.message} @${m.lineNum}`); });
    }
    await Promise.all([...cache.values()].filter((c) => !c.p).map(async (c) => { c.p = await dev.createComputePipelineAsync({ layout: 'auto', compute: { module: c.mod, entryPoint: 'main' } }); }));
    for (const j of all) {
      j.pipe = cache.get(j.src).p;
      j.bg = dev.createBindGroup({ layout: j.pipe.getBindGroupLayout(0), entries: Object.entries(j.bind).map(([b, buf]) => ({ binding: +b, resource: { buffer: buf } })) });
    }
    const run = (enc, jobs, pass, nUse) => {
      if (nUse === 0) return;
      const ps = pass || enc.beginComputePass();
      for (const j of jobs) {
        ps.setPipeline(j.pipe); ps.setBindGroup(0, j.bg);
        ps.dispatchWorkgroups(j.grid[0], j.grid[1], nUse && nUse < N ? Math.ceil(j.grid[2] * nUse / N) : j.grid[2]);
      }
      if (!pass) ps.end();
    };
    return {
      PW, PH, N, f16, scale, B, errs, jobsHead, jobsT, nPipes: cache.size, blk, wbuf,
      setT(ti, t) { dev.queue.writeBuffer(B.tb[ti], 0, new Float32Array([t, 0, 0, 0])); },
      encodeHead(enc, pass, n) { run(enc, jobsHead, pass, n); },
      encodeT(enc, ti, pass, n) { run(enc, jobsT[ti], pass, n); },
      runJobs: run, out: B.out,
    };
  }
    return { create, padMult };
  })();

  // ======================================================================
  // «Классика + RIFE (куски)» (0.12.0): уровень 6 плавности. Классика (как «Классика+» с маскировкой 0.11.2) считает всё; нейросеть RIFE 4.25 (hzwer, MIT)
  // считается только на самых трудных тайлах и вклеивается поверх (в FS_WARP_TL). Своё устройство WebGPU vx, не ORT: WGSL-порт сети (WG выше) на кропах.
  // ----------------------------------------------------------------------
  // На каждую новую пару кадров: (1) проход FS_WARP_TL в режиме 6 на 1/4 кадра при t=½ даёт «трудность» (1 − доверие до ворот), CS_TLS усредняет по тайлам
  // 64 px, значения читаются на CPU (~400 float); (2) tlPlan выбирает top-N% тайлов с трудностью > 0,02 (N = 2/5/10/20, гистерезис: вес тайла вверх за 2 пары,
  // вниз за 3), покрывает их квадратными блоками 1×1, 2×2 или 3×3 тайла (кроп = блок + поле 32 px, размеры 128/192/256, повтор края кадра) под бюджет по площади,
  // кладёт внутренности блоков в атлас; (3) одним батчем на размер: вход (tlXSrc) → Head → IFBlock'и на каждое t (K положений) → выход (tlESrc) в слой атласа
  // (поток в A и в B, маска). Режим «один прогон на пару»: K = 1, t = ½, дальше для показа поток масштабируется линейно (F_t→0 = (t/tk)·F_tk→0, F_t→1 = ((1−t)/(1−tk))·F_tk→1),
  // «каждое t»: K = число кадров экрана на пару (1..3), берётся ближайшее положение. Показ (frcWarp → tlWarp) идёт на каждый кадр экрана; пока результат пары не готов
  // (onSubmittedWorkDone), в кусках стоит классика. Перо 8 px по краю блока и по тайлам (веса).
  // ======================================================================
  const TL_LAYOUT = {"layers":{"h0":{"cin4":1,"cout4":4,"w":0,"b":144,"a":148},"h1":{"cin4":4,"cout4":4,"w":152,"b":728,"a":732},"h2":{"cin4":4,"cout4":4,"w":736,"b":1312,"a":1316},"h3":{"cin4":4,"cout4":1,"w":1320,"b":1576,"a":1577},"b0a":{"cin4":4,"cout4":24,"w":1578,"b":5034,"a":5058},"b0b":{"cin4":24,"cout4":48,"w":5082,"b":46554,"a":46602},"b0r0":{"cin4":48,"cout4":48,"w":46650,"b":129594,"a":129642},"b0r1":{"cin4":48,"cout4":48,"w":129690,"b":212634,"a":212682},"b0r2":{"cin4":48,"cout4":48,"w":212730,"b":295674,"a":295722},"b0r3":{"cin4":48,"cout4":48,"w":295770,"b":378714,"a":378762},"b0r4":{"cin4":48,"cout4":48,"w":378810,"b":461754,"a":461802},"b0r5":{"cin4":48,"cout4":48,"w":461850,"b":544794,"a":544842},"b0r6":{"cin4":48,"cout4":48,"w":544890,"b":627834,"a":627882},"b0r7":{"cin4":48,"cout4":48,"w":627930,"b":710874,"a":710922},"b0t":{"cin4":48,"cout4":13,"w":710970,"b":750906,"a":750919},"b1a":{"cin4":7,"cout4":16,"w":750932,"b":754964,"a":754980},"b1b":{"cin4":16,"cout4":32,"w":754996,"b":773428,"a":773460},"b1r0":{"cin4":32,"cout4":32,"w":773492,"b":810356,"a":810388},"b1r1":{"cin4":32,"cout4":32,"w":810420,"b":847284,"a":847316},"b1r2":{"cin4":32,"cout4":32,"w":847348,"b":884212,"a":884244},"b1r3":{"cin4":32,"cout4":32,"w":884276,"b":921140,"a":921172},"b1r4":{"cin4":32,"cout4":32,"w":921204,"b":958068,"a":958100},"b1r5":{"cin4":32,"cout4":32,"w":958132,"b":994996,"a":995028},"b1r6":{"cin4":32,"cout4":32,"w":995060,"b":1031924,"a":1031956},"b1r7":{"cin4":32,"cout4":32,"w":1031988,"b":1068852,"a":1068884},"b1t":{"cin4":32,"cout4":13,"w":1068916,"b":1095540,"a":1095553},"b2a":{"cin4":7,"cout4":12,"w":1095566,"b":1098590,"a":1098602},"b2b":{"cin4":12,"cout4":24,"w":1098614,"b":1108982,"a":1109006},"b2r0":{"cin4":24,"cout4":24,"w":1109030,"b":1129766,"a":1129790},"b2r1":{"cin4":24,"cout4":24,"w":1129814,"b":1150550,"a":1150574},"b2r2":{"cin4":24,"cout4":24,"w":1150598,"b":1171334,"a":1171358},"b2r3":{"cin4":24,"cout4":24,"w":1171382,"b":1192118,"a":1192142},"b2r4":{"cin4":24,"cout4":24,"w":1192166,"b":1212902,"a":1212926},"b2r5":{"cin4":24,"cout4":24,"w":1212950,"b":1233686,"a":1233710},"b2r6":{"cin4":24,"cout4":24,"w":1233734,"b":1254470,"a":1254494},"b2r7":{"cin4":24,"cout4":24,"w":1254518,"b":1275254,"a":1275278},"b2t":{"cin4":24,"cout4":13,"w":1275302,"b":1295270,"a":1295283},"b3a":{"cin4":7,"cout4":8,"w":1295296,"b":1297312,"a":1297320},"b3b":{"cin4":8,"cout4":16,"w":1297328,"b":1301936,"a":1301952},"b3r0":{"cin4":16,"cout4":16,"w":1301968,"b":1311184,"a":1311200},"b3r1":{"cin4":16,"cout4":16,"w":1311216,"b":1320432,"a":1320448},"b3r2":{"cin4":16,"cout4":16,"w":1320464,"b":1329680,"a":1329696},"b3r3":{"cin4":16,"cout4":16,"w":1329712,"b":1338928,"a":1338944},"b3r4":{"cin4":16,"cout4":16,"w":1338960,"b":1348176,"a":1348192},"b3r5":{"cin4":16,"cout4":16,"w":1348208,"b":1357424,"a":1357440},"b3r6":{"cin4":16,"cout4":16,"w":1357456,"b":1366672,"a":1366688},"b3r7":{"cin4":16,"cout4":16,"w":1366704,"b":1375920,"a":1375936},"b3t":{"cin4":16,"cout4":13,"w":1375952,"b":1389264,"a":1389277},"b4a":{"cin4":7,"cout4":4,"w":1389290,"b":1390298,"a":1390302},"b4b":{"cin4":4,"cout4":8,"w":1390306,"b":1391458,"a":1391466},"b4r0":{"cin4":8,"cout4":8,"w":1391474,"b":1393778,"a":1393786},"b4r1":{"cin4":8,"cout4":8,"w":1393794,"b":1396098,"a":1396106},"b4r2":{"cin4":8,"cout4":8,"w":1396114,"b":1398418,"a":1398426},"b4r3":{"cin4":8,"cout4":8,"w":1398434,"b":1400738,"a":1400746},"b4r4":{"cin4":8,"cout4":8,"w":1400754,"b":1403058,"a":1403066},"b4r5":{"cin4":8,"cout4":8,"w":1403074,"b":1405378,"a":1405386},"b4r6":{"cin4":8,"cout4":8,"w":1405394,"b":1407698,"a":1407706},"b4r7":{"cin4":8,"cout4":8,"w":1407714,"b":1410018,"a":1410026},"b4t":{"cin4":8,"cout4":13,"w":1410034,"b":1416690,"a":1416703}},"vec4":1416716};
  const TL_CLS = [128, 192, 256];                   // размер кропа = 64·k + 64, k = 1..3 (блок k×k тайлов с полем 32 px)
  const TL_EASE = [20, 10, 5, 2];                   // ступени облегчения по доле тайлов
  const TL_NEED = { 1: 1, 2: 3, 3: 5 };             // минимум трудных тайлов в блоке k×k (иначе дешевле несколько мелких)
  const TL_MAXB = 96;
  const TL_HYST = 0.08;
  const TL_FADE = 30;                                  // мс: плавное появление кусков, если результат пришёл посреди пары                             // добавка к трудности тайла, который уже выбран (против мигания)
  const TL = {
    status: 'idle',            // idle | loading | ready | none (нет весов) | error
    err: '', key: '', errKey: '', preparing: false, noneChecked: false,
    nets: null, pipeCache: new Map(), wbuf: null, wbufF16: false, wname: '', models: [], mem: 0,
    busy: false, jobs: 0, skipped: 0, cuts: 0, ms: 0, latRead: 0, latDone: 0, hitN: 0, hitOk: 0, drawN: 0, drawOn: 0, drawWin: [],
    last: { tiles: 0, blocks: 0, cls: [0, 0, 0], area: 0, share: 0, K: 1 },
  };
  const tlGrid = (s) => { const ntx = Math.ceil(s.pw / 64), nty = Math.ceil(s.ph / 64); return { ntx, nty, nt: ntx * nty }; };
  // ёмкость под выбранную пользователем долю (сети и атлас под неё, при облегчении используется меньше)
  function tlCaps(s) {
    const g = tlGrid(s);
    const nSel = Math.max(1, Math.round(S.tlPct / 100 * g.nt));
    const A = nSel * 4096 * 2.2;
    const N = {};
    TL_CLS.forEach((c, i) => { N[c] = Math.min([48, 24, 12][i], Math.max(1, Math.ceil(A / (c * c)))); });
    return { ...g, nSel, A, N };
  }
  const tlF16 = () => !!(gpu && gpu.f16) && !S.tlF32;
  const tlKey = (caps) => [tlF16() ? 16 : 32, caps.N[128], caps.N[192], caps.N[256]].join('/');

  // конвейеры карты трудности и вклейки, один раз на устройство (как frcInit)
  function tlInitGpu() {
    const g = gpu;
    if (g.tlP) return g.tlP;
    if (g.tlBuilding || g.tlErr) return null;
    g.tlBuilding = true;
    const { device, mk, mod } = g;
    device.pushErrorScope('validation');
    const p = { warp: mk(FS_WARP_TL, 'rgba16float'), scs: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_TLS), entryPoint: 'cs' } }) };
    device.popErrorScope().then((e) => {
      g.tlBuilding = false;
      if (e) { g.tlErr = e.message; TL.status = 'error'; TL.err = 'шейдер: ' + e.message; console.error('[vx] куски RIFE: шейдеры:', e.message); } else g.tlP = p;
      frcSyncUi(); kick();
    });
    return null;
  }

  function tlBufs(net) {
    const out = [];
    const add = (b) => { if (b && typeof b.destroy === 'function') out.push(b); };
    for (const v of Object.values(net.B)) { if (Array.isArray(v)) v.forEach(add); else add(v); }
    for (const g of net.blk) for (const v of Object.values(g)) add(v);
    return out;
  }
  function tlDropNets(nets) {
    for (const c of TL_CLS) {
      const n = nets[c];
      if (!n) continue;
      for (const b of tlBufs(n.net)) b.destroy();
      n.orgBuf.destroy(); n.dstBuf.destroy(); n.ek.forEach((b) => b.destroy());
    }
  }
  function tlFreeNets() {
    if (!TL.nets) return;
    tlDropNets(TL.nets);
    TL.nets = null; TL.key = ''; TL.mem = 0;
  }

  // веса: файл rife425_wgsl_f16.bin (export_rife.py), лежит в IndexedDB страницы под ключом «wgsl:имя»; сети и конвейеры строятся один раз
  async function tlPrepare(s, caps, key) {
    if (TL.preparing) return;
    TL.preparing = true; TL.status = 'loading'; TL.err = '';
    const epoch = TL.epoch | 0, nets = {}, stale = () => epoch !== (TL.epoch | 0);
    frcSyncUi();
    const dev = gpu.device, f16 = tlF16();
    let scoped = true;
    dev.pushErrorScope('validation');
    try {
      TL.models = (await ML.store.list()).filter((m) => m.key.startsWith('wgsl:'));
      if (!TL.models.length) { TL.status = 'none'; return; }
      const m = TL.models[0], need = TL_LAYOUT.vec4 * 8;
      if (!TL.wbuf || TL.wbufF16 !== f16 || TL.wname !== m.key) {
        const raw = await ML.store.get(m.key);
        if (stale()) return;
        if (!raw || raw.byteLength !== need) throw new Error(`файл весов «${m.key.slice(5)}» не подходит: ${raw ? raw.byteLength : 0} байт, нужно ${need} (rife425_wgsl_f16.bin)`);
        const h = new Uint16Array(raw);
        let data = h;
        if (!f16) {
          const lut = new Float32Array(65536);
          for (let i = 0; i < 65536; i++) lut[i] = h2f(i);
          data = new Float32Array(h.length);
          for (let i = 0; i < h.length; i++) data[i] = lut[h[i]];
        }
        if (TL.wbuf) TL.wbuf.destroy();
        TL.wbuf = dev.createBuffer({ size: data.byteLength, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
        dev.queue.writeBuffer(TL.wbuf, 0, data);
        TL.wbufF16 = f16; TL.wname = m.key;
      }
      if (stale()) return;
      tlFreeNets();
      let mem = 0;
      const U = GPUBufferUsage;
      for (const c of TL_CLS) {
        const N = caps.N[c];
        const net = await WG.create(dev, { N, f16, wbuf: TL.wbuf, layout: TL_LAYOUT, PW: c, PH: c, scale: 1, nT: 3, noFinal: true, pipeCache: TL.pipeCache });
        if (net.errs.length) throw new Error('шейдер сети ' + c + ': ' + net.errs[0]);
        const mkp = (code) => dev.createComputePipelineAsync({ layout: 'auto', compute: { module: dev.createShaderModule({ code }), entryPoint: 'main' } });
        const [xp, ep] = await Promise.all([mkp(tlXSrc(c, f16)), mkp(tlESrc(c))]);
        nets[c] = {
          c, N, net, xp, ep,
          orgBuf: dev.createBuffer({ size: Math.max(16, N * 8), usage: U.STORAGE | U.COPY_DST }),
          dstBuf: dev.createBuffer({ size: Math.max(16, N * 16), usage: U.STORAGE | U.COPY_DST }),
          ek: [0, 1, 2].map((i) => { const b = dev.createBuffer({ size: 16, usage: U.UNIFORM | U.COPY_DST }); dev.queue.writeBuffer(b, 0, new Uint32Array([i, 0, 0, 0])); return b; }),
        };
        for (const b of tlBufs(net)) mem += b.size;
      }
      const err = await dev.popErrorScope();
      scoped = false;
      if (err) throw new Error(err.message);
      if (stale()) { tlDropNets(nets); return; }
      TL.nets = nets; TL.key = key; TL.mem = mem; TL.status = 'ready';
    } catch (e) {
      if (stale()) { try { tlDropNets(nets); } catch (x) { /* не всё успело создаться *∕ } return; }
      TL.status = 'error'; TL.err = String(e && e.message || e).slice(0, 300); TL.errKey = key;
      console.error('[vx] куски RIFE:', e);
    } finally {
      if (scoped) { try { await dev.popErrorScope(); } catch (e) { /* ок *∕ } }
      TL.preparing = false;
      frcSyncUi();
      kick();
    }
  }

  // готово ли всё для кусков на этом кадре (иначе уровень работает как «Классика+»)
  function tlReady(s) {
    if (!tlInitGpu()) return false;
    const caps = tlCaps(s), key = tlKey(caps);
    if (TL.status === 'ready' && TL.key === key) return true;
    if (TL.preparing) return false;
    if (TL.status === 'error' && TL.errKey === key) return false;
    if (TL.status === 'none' && TL.noneChecked) return false;
    TL.noneChecked = true;
    tlPrepare(s, caps, key);
    return false;
  }

  // ресурсы под размер кадра: карта трудности, оценка по тайлам, атлас (по слою на положение t), таблицы для шейдера
  function tlEnsureFrame(s) {
    const fr = s.frc, r = fr.res;
    const caps = tlCaps(s);
    const AW = 1024;
    const AH = Math.min(4096, Math.max(256, Math.ceil(caps.A * 0.56 * 1.5 / AW / 64) * 64 + 192));
    const cw = Math.ceil(s.pw / 4), ch = Math.ceil(s.ph / 4);
    const key = [s.pw, s.ph, AH].join();
    if (fr.tl && fr.tl.key === key && fr.tl.res === r) return fr.tl;
    tlFreeFrame(fr);
    const { device } = gpu, P = gpu.tlP, U = GPUBufferUsage, TU = GPUTextureUsage;
    const nt = caps.nt;
    const tl = {
      key, res: r, ntx: caps.ntx, nty: caps.nty, nt, cw, ch, AW, AH,
      cm: device.createTexture({ size: [cw, ch], format: 'rgba16float', usage: TU.RENDER_ATTACHMENT | TU.TEXTURE_BINDING }),
      tsBuf: device.createBuffer({ size: Math.max(16, nt * 4), usage: U.STORAGE | U.COPY_SRC }),
      tsRb: device.createBuffer({ size: Math.max(16, nt * 4), usage: U.MAP_READ | U.COPY_DST }),
      su: device.createBuffer({ size: 16, usage: U.UNIFORM | U.COPY_DST }),
      ubConf: device.createBuffer({ size: 80, usage: U.UNIFORM | U.COPY_DST }),
      aF: device.createTexture({ size: [AW, AH, 3], format: 'rgba16float', usage: TU.STORAGE_BINDING | TU.TEXTURE_BINDING }),
      aM: device.createTexture({ size: [AW, AH, 3], format: 'rgba16float', usage: TU.STORAGE_BINDING | TU.TEXTURE_BINDING }),
      tT: device.createBuffer({ size: Math.max(16, nt * 4), usage: U.STORAGE | U.COPY_DST }),
      tW: device.createBuffer({ size: Math.max(16, nt * 4), usage: U.STORAGE | U.COPY_DST }),
      tB: device.createBuffer({ size: TL_MAXB * 32, usage: U.UNIFORM | U.COPY_DST }),
      tU: device.createBuffer({ size: 48, usage: U.UNIFORM | U.COPY_DST }),
      W: new Float32Array(nt), u: new Float32Array(12), bg0: new Map(),
      pairId: 0, ready: false, rbBusy: false, nBlocks: 0, K: 1, tk: [0.5, 0.5, 0.5],
    };
    device.queue.writeBuffer(tl.su, 0, new Uint32Array([caps.ntx, caps.nty, 0, 0]));
    tl.bgS = device.createBindGroup({ layout: P.scs.getBindGroupLayout(0), entries: [
      { binding: 0, resource: tl.cm.createView() }, { binding: 1, resource: { buffer: tl.tsBuf } }, { binding: 2, resource: { buffer: tl.su } }] });
    tl.bg1 = device.createBindGroup({ layout: P.warp.getBindGroupLayout(1), entries: [
      { binding: 0, resource: tl.aF.createView({ dimension: '2d-array' }) }, { binding: 1, resource: tl.aM.createView({ dimension: '2d-array' }) },
      { binding: 2, resource: { buffer: tl.tT } }, { binding: 3, resource: { buffer: tl.tW } }, { binding: 4, resource: { buffer: tl.tB } }, { binding: 5, resource: { buffer: tl.tU } }] });
    fr.tl = tl;
    return tl;
  }
  function tlFreeFrame(fr) {
    const tl = fr.tl;
    if (!tl) return;
    tl.dead = true;
    for (const t of [tl.cm, tl.aF, tl.aM, tl.tsBuf, tl.tsRb, tl.su, tl.ubConf, tl.tT, tl.tW, tl.tB, tl.tU]) t.destroy();
    fr.tl = null;
  }

  // uniform FS_WARP (раскладка как в frcWarp)
  function tlWarpU(s, t, dbg) {
    const fr = s.frc, r = fr.res, L0 = r.L[0];
    return new Float32Array([
      t, frcEff(s), dbg, fr.pairOK,
      1 / L0.w, 1 / L0.h, L0.w / (L0.cw * L0.stride), L0.h / (L0.ch * L0.stride),
      1 / s.pw, 1 / s.ph, FRC_THR[0], FRC_THR[1],
      ...frcWeights(),
    ]);
  }
  function tlBg0(s, tl, ub, tag) {
    const fr = s.frc, r = fr.res, b = fr.iB, vec = !!S.frcVec;
    const k = tag + b + (vec ? 1 : 0);
    let bg = tl.bg0.get(k);
    if (!bg) {
      const V = (t) => t.createView();
      bg = gpu.device.createBindGroup({ layout: gpu.tlP.warp.getBindGroupLayout(0), entries: [
        { binding: 0, resource: gpu.sampler }, { binding: 1, resource: V(r.R[1 - b]) }, { binding: 2, resource: V(r.R[b]) },
        { binding: 3, resource: V(vec ? r.M[0] : r.F[0][0]) }, { binding: 4, resource: V(vec ? r.M[1] : r.F[1][0]) },
        { binding: 5, resource: { buffer: ub } }, { binding: 6, resource: { buffer: r.fst } }] });
      tl.bg0.set(k, bg);
    }
    return bg;
  }
  function passTL(enc, pipe, bg0, bg1, target, ts) {
    const desc = { colorAttachments: [{ view: target.createView(), loadOp: 'clear', storeOp: 'store', clearValue: [0, 0, 0, 1] }] };
    if (ts) desc.timestampWrites = ts;
    const p = enc.beginRenderPass(desc);
    p.setPipeline(pipe);
    p.setBindGroup(0, bg0);
    p.setBindGroup(1, bg1);
    p.draw(3);
    p.end();
  }

  // эффективные настройки с учётом облегчения: доля тайлов, один прогон на пару, выключение (ступени: 20→10→5→2 % → один прогон → «Классика+»)
  function tlEff(fr) {
    const steps = TL_EASE.filter((p) => p <= S.tlPct);
    if (!steps.length) steps.push(2);
    const i = Math.min(fr.tlStep | 0, steps.length - 1);
    return { pct: steps[i], once: S.tlMode === 0 || (fr.tlStep | 0) >= steps.length, steps };
  }
  function tlEaseNext(fr) {
    const e = tlEff(fr);
    let n = (fr.tlStep | 0) + 1;
    if (n === e.steps.length && S.tlMode === 0) n++;       // «один прогон» уже включён: ступень пропускаем
    fr.tlStep = n;
    if (n > e.steps.length) fr.cap = 3;                    // всё исчерпано: «Классика+»
  }

  // новая пара: карта трудности (1/4 кадра) → тайлы → чтение на CPU; в кодировщике кадра vx после потока и статистики
  function tlFrame(enc, s) {
    const fr = s.frc, r = fr.res, P = gpu.tlP;
    const tl = tlEnsureFrame(s);
    tl.pairId++; tl.ready = false;
    if (TL.busy || tl.rbBusy) { TL.skipped++; return; }
    tl.rbBusy = true;
    tl.t0 = performance.now();
    gpu.device.queue.writeBuffer(tl.ubConf, 0, tlWarpU(s, 0.5, 6));
    passTL(enc, P.warp, tlBg0(s, tl, tl.ubConf, 'c'), tl.bg1, tl.cm);
    const cp = enc.beginComputePass();
    cp.setPipeline(P.scs);
    cp.setBindGroup(0, tl.bgS);
    cp.dispatchWorkgroups(tl.ntx, tl.nty);
    cp.end();
    enc.copyBufferToBuffer(tl.tsBuf, 0, tl.tsRb, 0, tl.nt * 4);
    const id = tl.pairId;
    // выбор тайлов по карте ПРЕДЫДУЩЕЙ пары (S.tlPred, по умолчанию вкл): сеть стартует сразу после кадра, не ждёт чтения карты (~10 мс из ~40 мс пары);
    // карта этой пары читается параллельно и пойдёт на следующую
    const pred = S.tlPred !== false && tl.lastSc && tl.lastSc.length === tl.nt && tl.lastId === id - 1;
    if (pred) fr.post.push(() => {
      if (s.dead || tl.dead || id !== tl.pairId || !fr.tlOn || !TL.nets || TL.busy) { TL.skipped++; return; }
      tl.predId = id;
      tlGo(s, tl, tl.lastSc, id);
    });
    fr.post.push(() => {
      tl.tsRb.mapAsync(GPUMapMode.READ).then(() => {
        const sc = new Float32Array(tl.tsRb.getMappedRange().slice(0));
        tl.tsRb.unmap();
        tl.rbBusy = false;
        if (s.dead || tl.dead || !fr.tlOn || !TL.nets) { return; }
        const lr = performance.now() - tl.t0;
        TL.latRead = TL.latRead ? TL.latRead * 0.9 + lr * 0.1 : lr;
        if (tl.predId === id) {                                 // совпадение выбранного по прошлой карте с трудными тайлами этой пары (в статусе «попадание»)
          let sum = 0; for (let i = 0; i < tl.nt; i++) sum += sc[i];
          if (sum / tl.nt <= 0.6 && tl.W) {
            const nSel = Math.max(1, Math.round(tlEff(fr).pct / 100 * tl.nt));
            const ord = Array.from({ length: tl.nt }, (_, i) => i).sort((a, b) => sc[b] - sc[a]).slice(0, nSel).filter((i) => sc[i] > 0.02);
            let hit = 0; for (const i of ord) if (tl.W[i] > 0.03) hit++;
            if (ord.length) { TL.hitN += ord.length; TL.hitOk += hit; }
          }
        }
        tl.lastSc = sc; tl.lastId = id;
        if (pred) return;                                      // этой парой уже занята сеть по прошлой карте
        if (id !== tl.pairId) { TL.skipped++; return; }
        tlGo(s, tl, sc, id);
      }).catch(() => { tl.rbBusy = false; });
    });
  }

  // выбор тайлов, блоки, атлас
  function tlPlan(s, tl, sc, eff) {
    const { ntx, nty, nt, W } = tl;
    let sum = 0;
    for (let i = 0; i < nt; i++) sum += sc[i];
    if (sum / nt > 0.6) return null;                             // склейка: всё «трудное», пара не считается
    const nSel = Math.max(1, Math.round(eff.pct / 100 * nt));
    const key = (i) => sc[i] + (W[i] > 0.4 ? TL_HYST : 0);
    const order = Array.from({ length: nt }, (_, i) => i).sort((a, b) => key(b) - key(a));
    const sel = new Uint8Array(nt);
    let ns = 0;
    for (let k = 0; k < nt && ns < nSel; k++) { const i = order[k]; if (sc[i] > 0.02) { sel[i] = 1; ns++; } }
    for (let i = 0; i < nt; i++) W[i] = sel[i] ? Math.min(1, W[i] + 0.5) : Math.max(0, W[i] - 0.34);
    const seeds = [];
    for (let i = 0; i < nt; i++) if (W[i] > 0.03) seeds.push(i);
    seeds.sort((a, b) => W[b] * (0.3 + sc[b]) - W[a] * (0.3 + sc[a]));
    const Acap = nSel * 4096 * 2.2 + 16384;
    const asg = new Uint8Array(nt), blocks = [], cnt = [0, 0, 0];
    let area = 0;
    for (const sd of seeds) {
      if (asg[sd] || blocks.length >= TL_MAXB) continue;
      const sx = sd % ntx, sy = (sd / ntx) | 0;
      for (const k of [3, 2, 1]) {
        const C = k * 64 + 64, ci = k - 1;
        if (cnt[ci] >= TL.nets[C].N || area + C * C > Acap) continue;
        let best = null, bc = 0;
        for (let oy = 0; oy < k; oy++) for (let ox = 0; ox < k; ox++) {
          const x0 = sx - ox, y0 = sy - oy;
          if (x0 < 0 || y0 < 0 || x0 + k > ntx || y0 + k > nty) continue;
          let c = 0, bad = false;
          for (let yy = 0; yy < k && !bad; yy++) for (let xx = 0; xx < k; xx++) {
            const i = (y0 + yy) * ntx + x0 + xx;
            if (asg[i]) { bad = true; break; }
            if (W[i] > 0.03) c++;
          }
          if (!bad && c > bc) { bc = c; best = [x0, y0]; }
        }
        if (best && bc >= TL_NEED[k]) {
          const [x0, y0] = best;
          for (let yy = 0; yy < k; yy++) for (let xx = 0; xx < k; xx++) asg[(y0 + yy) * ntx + x0 + xx] = 1;
          blocks.push({ x0, y0, k, C, ci });
          cnt[ci]++; area += C * C;
          break;
        }
      }
    }
    // атлас: полки по убыванию размера
    blocks.sort((a, b) => b.k - a.k);
    const placed = [];
    let px = 0, py = 0, rowH = 0;
    for (const b of blocks) {
      const x = b.x0 * 64, y = b.y0 * 64;
      b.rx = x; b.ry = y; b.rw = Math.min(b.k * 64, s.pw - x); b.rh = Math.min(b.k * 64, s.ph - y);
      if (px + b.rw > tl.AW) { px = 0; py += rowH; rowH = 0; }
      if (py + b.rh > tl.AH) continue;                        // в атлас не влез: блок отбрасывается
      b.ax = px; b.ay = py; px += b.rw; rowH = Math.max(rowH, b.rh);
      placed.push(b);
    }
    return { blocks: placed, sel, ns, nSel };
  }

  function tlGo(s, tl, sc, id) {
    const fr = s.frc, eff = tlEff(fr), { device } = gpu;
    const plan = tlPlan(s, tl, sc, eff);
    if (!plan) { tl.W.fill(0); tl.nBlocks = 0; TL.cuts++; return; }
    const { blocks } = plan;
    const K = eff.once ? 1 : Math.max(1, Math.min(3, Math.round(fr.hz * fr.pairDt / 1000)));
    const tk = K === 1 ? [0.5, 0.5, 0.5] : K === 2 ? [1 / 3, 2 / 3, 0.5] : [0.25, 0.5, 0.75];
    const nt = tl.nt;
    const tT = new Uint32Array(nt), tW = new Float32Array(nt), tB = new Float32Array(TL_MAXB * 8);
    const per = { 128: { org: [], dst: [] }, 192: { org: [], dst: [] }, 256: { org: [], dst: [] } };
    let tiles = 0;
    blocks.forEach((b, bi) => {
      for (let yy = 0; yy < b.k; yy++) for (let xx = 0; xx < b.k; xx++) {
        const i = (b.y0 + yy) * tl.ntx + b.x0 + xx;
        tT[i] = bi + 1; tW[i] = tl.W[i]; if (tl.W[i] > 0.03) tiles++;
      }
      tB.set([b.rx, b.ry, b.rw, b.rh, b.ax, b.ay, b.C, b.k], bi * 8);
      per[b.C].org.push(b.rx - 32, b.ry - 32);
      per[b.C].dst.push(b.ax, b.ay, b.rw, b.rh);
    });
    device.queue.writeBuffer(tl.tT, 0, tT);
    device.queue.writeBuffer(tl.tW, 0, tW);
    device.queue.writeBuffer(tl.tB, 0, tB);
    tl.nBlocks = blocks.length; tl.K = K; tl.tk = tk; tl.blocks = blocks;
    if (!blocks.length) {
      TL.last = { tiles: 0, blocks: 0, cls: [0, 0, 0], area: 0, share: 0, K };
      tl.ready = true;                                         // кусков нет: показывается классика, считать нечего
      return;
    }
    const r = fr.res, A = r.R[1 - fr.iB], B = r.R[fr.iB];
    const enc = device.createCommandEncoder();
    const ps = enc.beginComputePass();
    let area = 0;
    const cls = [0, 0, 0];
    TL_CLS.forEach((c, ci) => {
      const n = per[c].org.length / 2;
      if (!n) return;
      cls[ci] = n; area += n * c * c;
      const cn = TL.nets[c], net = cn.net;
      device.queue.writeBuffer(cn.orgBuf, 0, new Int32Array(per[c].org));
      device.queue.writeBuffer(cn.dstBuf, 0, new Int32Array(per[c].dst));
      for (let k = 0; k < K; k++) device.queue.writeBuffer(net.B.tb[k], 0, new Float32Array([tk[k], 0, 0, 0]));
      const xbg = device.createBindGroup({ layout: cn.xp.getBindGroupLayout(0), entries: [
        { binding: 0, resource: A.createView() }, { binding: 1, resource: B.createView() },
        { binding: 2, resource: { buffer: cn.orgBuf } }, { binding: 3, resource: { buffer: net.B.img } }] });
      ps.setPipeline(cn.xp); ps.setBindGroup(0, xbg); ps.dispatchWorkgroups(c / 8, c / 8, n);
      net.encodeHead(enc, ps, n);
      for (let k = 0; k < K; k++) {
        net.encodeT(enc, k, ps, n);
        const ebg = device.createBindGroup({ layout: cn.ep.getBindGroupLayout(0), entries: [
          { binding: 0, resource: { buffer: net.B.flw } }, { binding: 1, resource: { buffer: net.B.mf } }, { binding: 2, resource: { buffer: cn.dstBuf } },
          { binding: 3, resource: tl.aF.createView({ dimension: '2d-array' }) }, { binding: 4, resource: tl.aM.createView({ dimension: '2d-array' }) },
          { binding: 5, resource: { buffer: cn.ek[k] } }] });
        ps.setPipeline(cn.ep); ps.setBindGroup(0, ebg); ps.dispatchWorkgroups((c - 64) / 8, (c - 64) / 8, n);
      }
    });
    ps.end();
    TL.busy = true;
    const t0 = performance.now();
    device.queue.submit([enc.finish()]);
    TL.last = { tiles, blocks: blocks.length, cls, area, share: area / (s.pw * s.ph), K };
    device.queue.onSubmittedWorkDone().then(() => {
      const ms = performance.now() - t0;
      TL.ms = TL.ms ? TL.ms * 0.8 + ms * 0.2 : ms;
      const ld = performance.now() - tl.t0;
      TL.latDone = TL.latDone ? TL.latDone * 0.9 + ld * 0.1 : ld;
      TL.busy = false; TL.jobs++;
      if (!tl.dead && id === tl.pairId) { tl.ready = true; tl.readyAt = performance.now(); }
    }).catch(() => { TL.busy = false; });
  }

  // кадр экрана: классика + куски (если результат пары готов)
  function tlWarp(enc, s, t, ts) {
    const fr = s.frc, r = fr.res, tl = fr.tl, { device } = gpu;
    const dbg = S.frcDbg | 0;
    device.queue.writeBuffer(r.ubWarp, 0, tlWarpU(s, t, dbg > 5 ? 0 : dbg));
    const state = tl.ready && tl.nBlocks ? 1 : (dbg === 5 && tl.nBlocks ? 2 : 0);
    const fade = state === 1 ? Math.min(1, (performance.now() - (tl.readyAt || 0)) / TL_FADE) : 1;   // результат пришёл посреди пары: куски вплывают за ~30 мс, а не выскакивают
    tl.u.set([state, tl.K, tl.ntx, tl.nty, tl.tk[0], tl.tk[1], tl.tk[2], fade * fade * (3 - 2 * fade), s.pw, s.ph, 0, 0]);
    device.queue.writeBuffer(tl.tU, 0, tl.u);
    TL.drawN++; if (state === 1) TL.drawOn++;
    passTL(enc, gpu.tlP.warp, tlBg0(s, tl, r.ubWarp, 'w'), tl.bg1, r.out, ts);
  }

  function tlStatLines(fr) {
    const L = [];
    const mb = (n) => (n / 1048576).toFixed(0);
    if (!fr.tlOn) {
      if (TL.status === 'none') L.push('Куски RIFE: нет весов WGSL (rife425_wgsl_f16.bin, раздел «Нейросеть RIFE» → «Загрузить модель…»): пока «Тщательная»');
      else if (TL.status === 'loading') L.push('Куски RIFE: строю сеть…');
      else if (TL.status === 'error') L.push('Куски RIFE: ошибка ' + TL.err + ' (пока «Тщательная»)');
      else L.push('Куски RIFE: ждём кадры…');
      return L;
    }
    const e = tlEff(fr), l = TL.last;
    L.push(`куски RIFE: ${e.pct}% тайлов${e.once ? ', один прогон на пару' : ', каждое t (K=' + l.K + ')'} · ${l.tiles} тайлов в ${l.blocks} блоках (1×1: ${l.cls[0]}, 2×2: ${l.cls[1]}, 3×3: ${l.cls[2]}), кроп ${(l.share * 100).toFixed(1)}% кадра · ${tlF16() ? 'f16' : 'f32'}, память ${mb(TL.mem)} МБ`);
    const dw = TL.drawWin.length ? TL.drawWin.reduce((a, b) => a + b[1], 0) / Math.max(1, TL.drawWin.reduce((a, b) => a + b[0], 0)) : 0;
    L.push(`RIFE ${TL.ms.toFixed(1)} мс на пару (с ожиданием очереди) · результат готов через ${TL.latDone.toFixed(0)} мс после кадра (карта тайлов ${TL.latRead.toFixed(0)}), пар посчитано ${TL.jobs}, пропущено ${TL.skipped}, склеек ${TL.cuts}${TL.hitN ? ', тайлы по прошлой карте попали в трудные ' + Math.round(100 * TL.hitOk / TL.hitN) + '%' : ''} · кусками показано ${(dw * 100).toFixed(0)}% кадров экрана`);
    if (fr.tlStep) L.push(`облегчено: ${e.pct}% тайлов${e.once ? ', один прогон на пару' : ''}`);
    return L;
  }

  // панель: выбор весов, доля тайлов, режим и точность
  frcAddSection({
    id: 'tiles',
    html: `<div data-see="tlPct frc"><div class="vx-lab"><span>Куски RIFE (уровень «Кусками»)</span></div>
      <div class="vx-note" data-tl-note></div>
      <div class="vx-lab"><span>Куски: доля кадра</span></div>
      <div class="vx-seg" data-tl-pct>${[2, 5, 10, 20].map((p) => `<button type="button" data-v="${p}">${p}%</button>`).join('')}</div></div>
      <div data-see="tlMode frc"><div class="vx-lab"><span>Куски: запуск сети</span></div>
      <div class="vx-seg" data-tl-mode><button type="button" data-v="0">Один на пару</button><button type="button" data-v="1">Каждое t</button></div></div>
      <div data-see="tlPred frc"><div class="vx-lab"><span>Куски: выбирать по прошлой паре</span></div>
      <div class="vx-seg" data-tl-pred><button type="button" data-v="1">По карте прошлой пары (быстрее)</button><button type="button" data-v="0">По этой паре (точнее)</button></div></div>
      <div data-see="tlF32 frc"><div class="vx-lab"><span>Куски: точность f32</span></div>
      <div class="vx-seg" data-tl-prec><button type="button" data-v="0">f16 (авто)</button><button type="button" data-v="1">f32</button></div></div>`,
    bind(el) {
      const again = () => { if (st && st.frc) frcFresh(st.frc); };
      el.querySelectorAll('[data-tl-pct] button').forEach((b) => b.addEventListener('click', () => { frcSet('tlPct', +b.dataset.v); again(); }));
      el.querySelectorAll('[data-tl-mode] button').forEach((b) => b.addEventListener('click', () => { frcSet('tlMode', +b.dataset.v); again(); }));
      el.querySelectorAll('[data-tl-pred] button').forEach((b) => b.addEventListener('click', () => { frcSet('tlPred', !!+b.dataset.v); again(); }));
      el.querySelectorAll('[data-tl-prec] button').forEach((b) => b.addEventListener('click', () => { frcSet('tlF32', !!+b.dataset.v); again(); }));
    },
    sync(el) {
      const lines = [];
      const m = TL.models.length ? TL.models[0] : null;
      lines.push('Веса WGSL: ' + (m ? m.key.slice(5) + ' ' + (m.size / 1048576).toFixed(1) + ' МБ' : 'нет: «Загрузить модель…» в разделе «Нейросеть RIFE» ниже, файл rife425_wgsl_f16.bin (models/ в проекте)') + '.');
      lines.push('Считает куски кадра нейросетью на своём устройстве WebGPU (не ORT). По умолчанию уровень выкл; вне кусков работает «Тщательная» с маскировкой.');
      el.querySelector('[data-tl-note]').textContent = lines.join('\n');
      el.querySelectorAll('[data-tl-pct] button').forEach((b) => b.classList.toggle('on', +b.dataset.v === S.tlPct));
      el.querySelectorAll('[data-tl-mode] button').forEach((b) => b.classList.toggle('on', +b.dataset.v === S.tlMode));
      el.querySelectorAll('[data-tl-pred] button').forEach((b) => b.classList.toggle('on', !!+b.dataset.v === (S.tlPred !== false)));
      el.querySelectorAll('[data-tl-prec] button').forEach((b) => b.classList.toggle('on', !!+b.dataset.v === !!S.tlF32));
    },
  });
  // «Плавность» убрали: буферы сетей и веса освобождаем, при возврате загрузятся из IndexedDB
  function tlStop() {
    TL.epoch = (TL.epoch | 0) + 1;
    tlFreeNets();
    TL.wbuf?.destroy();
    TL.wbuf = null; TL.wname = ''; TL.status = 'idle'; TL.err = '';
  }

  // ======================================================================
  // Резкость по зонам и нейро-режимы (0.11.0). Всё выключено по умолчанию; выключенное не стоит ничего (ни прохода, ни привязки, шейдеры прежние).
  // ----------------------------------------------------------------------
  // Зоны: на кадре 16×16 (по тайлу 16 px видео) считаются «резкость» (есть ли настоящие перепады, а не боке, ровное и шум), доля кожи, доля огня
  // (ярко-тёплое), «буквы» (сильные перепады по обеим осям). Из них вес чёткости и RCAS по тайлу: резкое ×1, боке и ровное ×0, лица слабее, огонь ×0.
  // Нейро-режимы: Anime4K Restore CNN (bloc97/Anime4K v4.0.1, MIT; веса вшиты в f16, см. NN_W) по тайлам 128 px с полями, собранным в атлас.
  // Выбор тайлов, лимит доли кадра, гистерезис и плавное включение идут на GPU (одна рабочая группа + indirect dispatch), CPU ничего не читает в кадре.
  // Добавка сети D = вес·(clamp(кадр + остаток) − кадр) пишется в текстуру и прибавляется в начале главного шейдера (до тона и HDR); RCAS в этих местах слабее.
  // Anime4K (MIT, Copyright (c) 2019-2021 bloc97): Permission is hereby granted, free of charge, to any person obtaining a copy of this software and
  // associated documentation files, to deal in the Software without restriction, including without limitation the rights to use, copy, modify, merge,
  // publish, distribute, sublicense, and/or sell copies, subject to the inclusion of this notice. The software is provided «as is», without warranty.
  // ======================================================================
  const NN_W = {"softM":{"co":1,"n":7,"f0":0,"f1":7,"b64":"rawKtA0sAABdL4utMCQAADgnNjYcLAAAk6WiNlEwAABmLGY09asAAAyw8CPGLAAAHTb3MlkwAADBMTAzx6gAAK8u867hLAAA2bgGMemuAACDJq00qS0AAPwu3Sk3LQAAp6uKsRqvAADzp1Qszx8AAFUpGagRLgAAojU0LnSrAADzNe0zyTIAAJAmZC5VrQAAeraIuDm4AACjtlS5UqQAAHCpOzgKsAAA2K8XokYtAAA4Lx+tu6AAALuvkivprAAAs6+stvuuAAAGJ6OrD6QAAL2mi7RbpwAAeaZyrD6sAAAWr0WwVa4AAEmh9xwCKAAANi/+NZ00AACoHXa2d6kAAKGvBLB4LwAAfjCLrayeAAATrlGpBqYAAIsqJirPJwAA7ayWNm0plq0Hrpooqi1Asouv76oDsOUyGC54p70rKynjM0qieyp9tBItszA7sD0xCy1bJ/Qyhay2pdWz87DfKFOwfLTRKcorRjDTqSwxfJ0WtnQdrTJFsogw7K7jLHi3hi4xquIz1hhxrBCu3rCUMBs29qbRsOQs3yZIsQS0hzcwqVAv9a67KeQW7p37sAEdW6NAmuCqCycKuGunIKtzJDYqPrEwsFGsjaHQJGIuPKoyMN4r/Sm2rdI0Gy+0qQcneTLrJJwvkSdpsKSnsS9nLYAxprGWrWEudCxnKJAv9qtmHUEqAjU3NBgu5zSQnR0rVLFhqDY0SKOUtSC00SCyKHimQzLqs9iwhjT+MeitbLSzsCI2HLTiL7QzjC1ur2ConrXPMCQzarYntLy0STQDJSMvqKOgNpmvYalHLpYqeTDLnqco5TjCKbMpWi+MKAoxnbHkK4k0rjZEtEKwazA2ssIwISwEHowsrK4pGzUsZrUENYKyibD6tqkwVS2arRMxXirDrd00tbNQLsGtujKarX+r7THnKC6g9qHXIdekpjRdpbYy5SqZMMqsxLXGLoYwlSHAoWuvhiWAKLo9Fa/KtcAvHzkfMjKtNp/Lq5wsujLKMe20358etMiy9xy9Jnqs56+yK76UMzVGqQGsfBzts/awHjRELm0wTzUNrcEgfipqr4u5WjT+tuWxDDEbLL8zE6sWopGkCDFeJP8tvy+XM1evYSsArO0lgTBKImcpjLUyLriz8rJyqLylbrdBpK60KaMltDQwU7Bqre2lY6s1rXA0cR4UqC4weilWMrSrY6zzJCCZry2SqN65JzHUrmewgiw0rKKy1C2wsUGoNjAvsAYxOzN6qzir8LCzphgz9KafsQUeprAMK4k4AbRvMdkuPStHsk4q9hZdpf0k3TFvMnY1BqX0MVAvibTxNaObR7HDqag0/C6WmIK2WrJ+tuCyXi3krAAupaypMv2ut7H4pdMnVrJ+KJcyXbAlsLmp5TR5LecwAq8qsWUsRzO5M1kwhbE2M7GxBK4dsLEzOy09IsezFLJTsNqpRa1eqSEoHLBGLWc2x6x0tDMqFrUUM2AraytMLZMuDyjmsGyt+zJ3MCQuY7a8LwwwKavJLje26iHONQaxhym1sX+rnbRJJuU2z7ZZp62qg68cNWGmLzbmMnIUFDT4tlC0HTMnOb6xkay8M+QxsrjdLFW1G7LdpGQ0uCXklYEskbU2Mbst26cxqVu0T60AKCOylLYrneI1DySQqZquyK2FMUcwpzgzuBYipi7LrQMvtTUGKpmkL7QmNWatlLHorHstXKqCrmIqC61gsb01STAmLO2wHzD0qoIrRy6iKAqwByqqr1qnmjAdreUrh7YdKUeqWjB3qEkyCq0/M52qIy3Zs4GyHLAFrJAzojJvODisjan8sdoza6uGMEmyPbGHsp0xmjDiIMsjPaIptOi1DK+PsdMWKqp9rNSwii5hKeMwOKpLr72w/6w6LJetci5prloweKS9rC208TJ1tB61uy5aMfwwpzTgs7MigCwUrj+lfa11MUQzDjCErFMedqfcpgUnxCwsrIOoca8MreoziqgrrIW0YC7Mrt207zM7tA20ASQlLdesgzJGL4CvErRlNfydTjKFNecwoDRyNJusWLMyLFawG7D3L16hUypyopk1gSzCo6AiKbH4sEIwPCBGtDowO7AwMaYrMKwDsHC2KirorjA0UbAMtNCyGDCFrrEy8rQ6LQIWKahgswAVEqxVs0c0hDRhKZ6y6jDINUGrm5ytsWMvdLA8G44xdK8etA02d7QfsB+vJCtKsAodQ6j0sBExHbK6M0EwNLAttAKvdyxFsaCwBiwSMaSnibFyKSu2cTSmseCw+KEzrISmmDAzmy6oybB9MoqxsbJkJB8zULBRuBqusDDHN4y2SrYbNjk1vqrpMyaurjBDqdCyESwbNAqfMjFGtICzzzi1L76zN7NENlavtbKgtBaw2jMjsF+1T6WDsb6wDbDpsD0tdq2vqGcyc65qKiy1ZDOwJ0Yr47BZspw2Wa+zMK0tbrXJpYM1tLIkrDovlS2gtFc2N65RrXgx4CPLrEqxBLSMsEK0f7MZqygtB7Lcr6osQzXdLUWwYadgMSKs9SkaMwGvO6xJpQCzhK90F52w467LMBOiGq7HIrUtxCXhMCa2w6ROn+wyqa1RJEOuvKwDngA1KbCcrUW1bTaNsZymgDXfKc6gpq5rMy4ojTFsIvupCDXuNLoobjIYK2etnqOWoZ60ASwxLwOsyjX5pZ+yei1ONaSkfrOZMz4yvCl2MyqvmTFIqOYytyyEs7crqCyksWinFRjzMCq23CXKI8AxwaKNro8wCi/aLNa0bi2IsWWxwjPQGVgyubJHn9UvfywVMOkwOLNUpm+uci3UsDssPzHzrSal0bM9MRqobS53qiyi+7fOsOIvNLSyM/k0bC8UsIunh7SpMZ+4jzEesz4umC1WNaor/7LVLeavLifMp/AqhTNXrHapcK1ksyAvBZwoKvit164Gr/EjYDD8Lz0kI7IXLLQwE685tCwt9S6Osc6l6S1SrcmokjGjtfQqX7HtLPmtsTEOMB0ul6hPpYAxJx/WLdGvRirksKS2mTIUst6xabSEpBQv4bFcrjizh6meJzsxryr5qgIuZTPBsZoxmyrQMk+giLAAtIs0vy2CrC8fLy0Mt6WtrTEusai5YKvvtzovXbPqMCe20jMMOVqq4jFwqiMyFDY+k+MyPDoJLMI0HzEPsDMy4zMqtQG3MatumCUoNDSitpQ4mq3HMAy0FDRzrPw06La+NzSt+p9nrNMwUrGSsiwza65rsSYycS7CsHexD6mlNGCyiSRPrSY1bq+fsXKxTzBQLWSy4qn0NZ8ycqi6LrUwdrDrsEWufjPrJ7guYzI2q+4eajKdqlOysbEuJuws6i4DqFs45ye/s1CsfTGXrzcpSSsANSWoEqdVtCwyKixVtQUqvTIRtWw2oy40t4kscrTJMiKx0jJStVEyfbGLrNSlZzEzsX0xwLEqLkyw7zBVtZIxfK53MpexXK6ZLVYzF6oXrBMksqyXLyisZrD/qFk0nLDELAir8SznKVmoVCxHqFAxfq0eLDGyoi1hKtYmhirmrmYoRTTiMigxwBIFtY6sfTFIsLYsOS9tsHyqqjJIrqKrD7A5sbwypbEZsiCx9KtyMK0qMDGCrMOvXLDypWEuuq6hNDexpaiMqKuyBDGxqoOytiyAqVOzv6wqr620ybLzrZGyKaR8siw4vjWEKKC0Ya5+lFcsmB9ps8axGCSLIIA0kzIasqmwVK2iq9wrEDKztJUwvDF6sBwo4iJaFAa2tjDrrl6eTjRIsBGtKzBSsV0oMbVzIq6pzbQTsxa2uzYctq0nWCnimn8xmC1pss62MTCtMRwsiCufqxAxzjcZM/crti6RsXMeLa3jtxywdqi1NQm4ijB1rSAxpyBYs78xFqvzMwo4ISYwtH6zt7ctqaUwfqyiuO2vSziZMuM4Ia5mOOciM5O6sFm0Q6qrLzc0BjrNqyIsiqvQKJ2wYbO8rBEzQrSqJuenEbTKNgqi4an/MrisOKYzqXAwJ7VrM0cvSjLnJySyLjcRNEy0D6zaMnmzsLDZL3U257ZmMUG0GjCetTgwGrCZsMgwGi3HNPkvHDCGNHW0qy9anPAo36zIpHspfrFjsC8tqC78MIMubbPWqaixdjE6tgoxvzA1szewqq51qyk0EqlOsjUtzZ+ENLMx+bGrMBY1wDIxNLYspKfVrqGuEaWjNPywpjN4rdkzBS94KO2nHrJlsJaw9i7st8QpPacPL5sti6cur1+uEa9EqVg0BjClJmCkZKG2MJahCytOqKCuNikYLAsvRDDDsOUxTDUTre2te62qsEWp8qtMsc6oA6R6MBEnvLV8Jc8ssy/nKKKsyLKhsYeuILTEr4Yxn6UBK7murjHpMf4vxqaVq0kv2DFrsQkp77G5ogcz5auoKRiyzCdrrGSpfx+JMNuzH6s5MD02K7BqNNixqK5HsVEhGCy6JIqoDjEMMhI0TjXCqYczmKvOrWQQyrFkMH6cZqvtrEWmoqpat4Wwc60fNbOv3bUDMkW0mjGStH8zbC1KLFmzhCXnoooyyihSMYOuRTQMOH6zdK86J9acp6x2IHMp0hcvEVyiLDWhMgA28K1cMh4uA6hVsFg1ui+PLqs6WTZEswkoiStar7UzOrPUodeovzTDN7KkJrIltlEuCqrdH20vI7TdNOWwtjF0NkOyAzEVMR2t3zW4MIi5iDT8uHGzl7bSLom48bIpNCGsR6zkK/MpWjeftzusC6o0sMs28jNVMKq5LjmCsE01ra9vMAC1IKJuL9Geo6nIsCywYLYkIxyvvagerUstHC48LJqsci/QNUy0lLI4rTWtAjT/MiKqqK5BKRcwoLG/MgYz57deMQo1qTBEuGolS7Q/rkcuSzIdMoqz+Cp0tFs2iTPVr6OxTy3NtIY22Tf+sG60nxUZtbWfvS/2s5uxILM2NJoz1SE8qF0uDrgZtykucylPL5Krkirnr3Y0JTQRNi8rubUqtKw0pCXaLF4QfbLRtPov9yOpsLQ3XCy8rZWpuCnQLdsxoqf6KWO046wuss600TVGL3aoxawKMWY4LTQWstywFzYjNF40DSYIJOev0zY3L/qedrBXMRAplLLRrjuniy24p1wlHS8iJXGY4CnMKiAqoyNKKgEsPSkAAAAAAAAAAFMpSirqLQOrWaAMq6YuVa4xGCesIS7GrQAAAAAAAAAAqTJcrnqwD7JLLTawtSJ+rCkperDkGAmqAAAAAAAAAAAtrjozXSo2MSkttDPUIzUqsi47M9Sc6CgAAAAAAAAAAEGuBrASpD+voqk3sIcsArACq/iuQS3CrgAAAAAAAAAAijDaJBkqIC9+MBkksakPLiowNSEprKwtAAAAAAAAAABNsS2m46veJ5WxoB/9qasoPbEMIBWprygAAAAAAAAAAGEtNh27LsOqai6rpr8tOqw4Lfum9ywNqwAAAAAAAAAAByBrqdEn0ycWIeer1ykXIiUi3KplKZUfAAAAAAAAAAAOKb4q8qstnIUpXSxTrFMeHSlxKwSrKiQAAAAAAAAAAFYfN6pfFk8v8hyPq7MgUTApmD+r5yBRLwAAAAAAAAAA8iRKJLkvIqNAJx4kXDBMowMn4iZELzigAAAAAAAAAAAGmeikJq69oaeeW6Ynr5KhDKBApbmu1aMAAAAAAAAAADIuP61JKVCuRS/FrS8qi6+rLnutfylRrgAAAAAAAAAAAJxioMaiAAA=","nfl":2128},"m":{"co":1,"n":7,"f0":0,"f1":7,"b64":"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","nfl":2128},"vl":{"co":2,"n":8,"f0":1,"f1":8,"b64":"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","nfl":8868},"ul":{"co":3,"n":8,"f0":3,"f1":8,"b64":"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","nfl":19156}};
  const ZN_TILE = 128;                  // тайл сети в пикселях видео
  const ZN_FIRE_T0 = 0.15, ZN_FIRE_T1 = 0.50;   // вес огня: (max(огонь, 0,7·вспышка) − T0) / (T1 − T0)
  const ZN_FLASH_K = 0.7;
  const ZN_MAX_ATLAS = 256 * 1048576;   // потолок памяти на атлас одной сети, байт
  const h2f = (h) => { const s = h & 0x8000 ? -1 : 1, e = (h >> 10) & 31, m = h & 1023; return e === 0 ? s * m * 2 ** -24 : e === 31 ? (m ? NaN : s * Infinity) : s * (1 + m / 1024) * 2 ** (e - 15); };

  const ZN_SU = /* wgsl *∕ `
struct SU { cols: u32, rows: u32, K: u32, cap: u32, wmW: u32, wmH: u32, vw: u32, vh: u32, up: f32, down: f32, hard: u32, S: u32, chan: vec4f, blend: f32, halo: u32, p1: u32, p2: u32 };`;

  // зоны: тайл 16×16 → (вес резкости, «буквы», лицо, огонь), сглаживание во времени
  const FS_ZONE = /* wgsl *∕ `
struct ZU { vw: f32, vh: f32, ema: f32, str: f32, hard: f32, p0: f32, p1: f32, p2: f32 };
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var prevZ: texture_2d<f32>;
@group(0) @binding(3) var<uniform> zu: ZU;
fn skinOf(c: vec3f) -> f32 {
  let lab = oklab(toLin(c));
  let hue = atan2(lab.z, lab.y);
  let chroma = length(lab.yz);
  return smoothstep(0.30, 0.50, hue) * (1.0 - smoothstep(1.25, 1.45, hue))
       * smoothstep(0.015, 0.035, chroma) * (1.0 - smoothstep(0.16, 0.22, chroma))
       * smoothstep(0.25, 0.40, lab.x) * (1.0 - smoothstep(0.88, 0.97, lab.x));
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let o = vec2f(q) * 16.0;
  var Y: array<f32, 100>;
  var skinN = 0.0;
  var fireN = 0.0;
  for (var j = 0; j < 10; j++) {
    for (var i = 0; i < 10; i++) {
      let pp = o + vec2f(f32(2 * i - 2) + 0.5, f32(2 * j - 2) + 0.5);
      let c = textureSampleBaseClampToEdge(src, samp, pp / vec2f(zu.vw, zu.vh)).rgb;
      Y[j * 10 + i] = luma(c);
      if (i >= 2 && i <= 8 && j >= 2 && j <= 8 && (i & 1) == 0 && (j & 1) == 0) {
        let sk = skinOf(c);
        skinN += sk;
        let warm = c.r > c.g * 1.08 && c.g > c.b * 1.15 && (c.r - c.b) > 0.2 && luma(c) > 0.62;
        if (warm && sk < 0.3) { fireN += 1.0; }
      }
    }
  }
  var ymin = 1.0;
  var ymax = 0.0;
  for (var k = 0; k < 100; k++) { ymin = min(ymin, Y[k]); ymax = max(ymax, Y[k]); }
  var strong = 0.0;
  var hs = 0.0;
  var vs = 0.0;
  for (var j = 1; j < 9; j++) {
    for (var i = 1; i < 9; i++) {
      let gx = Y[j * 10 + i + 1] - Y[j * 10 + i - 1];
      let gy = Y[(j + 1) * 10 + i] - Y[(j - 1) * 10 + i];
      if (max(abs(gx), abs(gy)) > 0.05) { strong += 1.0; }
      if (abs(gx) > 0.10) { hs += 1.0; }
      if (abs(gy) > 0.10) { vs += 1.0; }
    }
  }
  let faceW = smoothstep(0.30, 0.70, skinN / 16.0);
  let fireW = smoothstep(0.12, 0.45, fireN / 16.0);
  let sharp = smoothstep(2.0, 8.0, strong);
  var zk = 1.0 - zu.str * (1.0 - sharp);
  zk = zk * (1.0 - 0.35 * zu.str * faceW) * (1.0 - 0.85 * zu.str * fireW);
  // «буквы»: штрихи в обе стороны, сильный контраст в тайле, но не сплошная фактура (камень, чешуя, трава дают штрихи везде)
  let text = smoothstep(1.0, 4.0, min(hs, vs)) * smoothstep(0.30, 0.50, ymax - ymin) * (1.0 - smoothstep(36.0, 50.0, strong)) * (1.0 - faceW) * (1.0 - fireW);
  let nw = vec4f(zk, text, faceW, fireW);
  if (zu.hard > 0.5) { return nw; }
  return mix(textureLoad(prevZ, q, 0), nw, zu.ema);
}`;

  // «каша» (пережатый задний план): по тайлу 16×16 энергия средних (форма, контуры) и высоких (мелкая фактура) частот, плюс блочность сетки 8 px.
  // Средние есть, высоких почти нет → каша (поднимаем); нет ни тех ни других → боке/небо (не трогаем); высоких много → и так резко (не трогаем).
  // Выход: r вес каши (вверх быстро, вниз медленно), g блочность 0..1, b высокие, a средние (для отладки)
  const FS_ZMUSH = /* wgsl *∕ `
@group(0) @binding(0) var samp: sampler;
@group(0) @binding(1) var src: texture_external;
@group(0) @binding(2) var prevM: texture_2d<f32>;
@group(0) @binding(3) var<uniform> zu: vec4f;      // vw, vh, жёсткий сброс, 0
@group(0) @binding(4) var zt: texture_2d<f32>;     // лицо и огонь из зон: исключаем
fn yat(p: vec2f) -> f32 { return dot(textureSampleBaseClampToEdge(src, samp, p / zu.xy).rgb, vec3f(0.2126, 0.7152, 0.0722)); }
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let o = vec2f(q) * 16.0 + 0.5;
  var hf = 0.0;
  var mf = 0.0;
  for (var j = 0; j < 4; j++) {
    for (var i = 0; i < 4; i++) {
      let p = o + vec2f(f32(2 + 4 * i), f32(2 + 4 * j));
      let c0 = yat(p);
      let a1 = 0.25 * (yat(p + vec2f(1.0, 0.0)) + yat(p - vec2f(1.0, 0.0)) + yat(p + vec2f(0.0, 1.0)) + yat(p - vec2f(0.0, 1.0)));
      let a3 = 0.25 * (yat(p + vec2f(3.0, 0.0)) + yat(p - vec2f(3.0, 0.0)) + yat(p + vec2f(0.0, 3.0)) + yat(p - vec2f(0.0, 3.0)));
      hf += abs(c0 - a1);
      mf += abs(a1 - a3);
    }
  }
  hf = hf / 16.0;
  mf = mf / 16.0;
  // блочность: скачок через границу сетки 8 px (между пикселями 7 и 8 тайла) против скачков внутри блока (между 5|6 и 9|10)
  var jb = 0.0;
  var ji = 0.0;
  for (var k = 0; k < 4; k++) {
    let t = f32(4 * k + 1);
    jb += abs(yat(o + vec2f(8.0, t)) - yat(o + vec2f(7.0, t))) + abs(yat(o + vec2f(t, 8.0)) - yat(o + vec2f(t, 7.0)));
    ji += abs(yat(o + vec2f(6.0, t)) - yat(o + vec2f(5.0, t))) + abs(yat(o + vec2f(10.0, t)) - yat(o + vec2f(9.0, t)))
        + abs(yat(o + vec2f(t, 6.0)) - yat(o + vec2f(t, 5.0))) + abs(yat(o + vec2f(t, 10.0)) - yat(o + vec2f(t, 9.0)));
  }
  let blk = clamp((jb / (0.5 * ji + 0.0015) - 1.0) / 1.0, 0.0, 1.0);
  let z = textureLoad(zt, q, 0);
  let mush = smoothstep(ZB_MF0, ZB_MF1, mf) * (1.0 - smoothstep(ZB_R0, ZB_R1, hf / (mf + 0.0001))) * (1.0 - z.b) * (1.0 - z.a);
  let nw = vec4f(mush, blk, hf, mf);
  if (zu.z > 0.5) { return nw; }
  let pv = textureLoad(prevM, q, 0);
  let up = select(0.15, 0.6, nw.x > pv.x);
  return vec4f(mix(pv.x, nw.x, up), mix(pv.yzw, nw.yzw, 0.4));
}`.replace(/ZB_MF0/g, '0.006').replace(/ZB_MF1/g, '0.018').replace(/ZB_R0/g, '0.20').replace(/ZB_R1/g, '0.50');

  // огонь/вспышка (карта HDR, кадр 1/4) → вес 0..1, усреднённый 5×5 (≈ 20 px): перо
  const FS_ZW = /* wgsl *∕ `
@group(0) @binding(0) var he: texture_2d<f32>;
@group(0) @binding(1) var<uniform> zw: vec4f;   // T0, T1, блики (0/1), вес вспышки
fn wv(q: vec2i, sz: vec2i) -> f32 {
  let e = textureLoad(he, clamp(q, vec2i(0), sz - vec2i(1)), 0);
  var v = max(e.a, zw.w * e.b);
  if (zw.z > 0.5) { v = max(v, e.r); }
  return clamp((v - zw.x) / (zw.y - zw.x), 0.0, 1.0);
}
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let sz = vec2i(textureDimensions(he));
  var s = 0.0;
  for (var j = -2; j <= 2; j++) { for (var i = -2; i <= 2; i++) { s += wv(q + vec2i(i, j), sz); } }
  return vec4f(s / 25.0, 0.0, 0.0, 1.0);
}`;

  // тайлы: среднее и максимум веса по тайлу 128 px (одна рабочая группа на тайл)
  const CS_ZSTAT = /* wgsl *∕ `
${ZN_SU}
@group(0) @binding(0) var wm: texture_2d<f32>;
@group(0) @binding(1) var<storage, read_write> tstat: array<vec2f>;
@group(0) @binding(2) var<uniform> su: SU;
var<workgroup> rs: array<f32, 64>;
var<workgroup> rm: array<f32, 64>;
@compute @workgroup_size(64) fn stat(@builtin(workgroup_id) wg: vec3u, @builtin(local_invocation_index) li: u32) {
  let fw = f32(su.wmW) / f32(su.vw);
  let fh = f32(su.wmH) / f32(su.vh);
  let x0 = u32(floor(f32(wg.x * 128u) * fw));
  let y0 = u32(floor(f32(wg.y * 128u) * fh));
  let x1 = max(x0 + 1u, min(su.wmW, u32(ceil(f32(min((wg.x + 1u) * 128u, su.vw)) * fw))));
  let y1 = max(y0 + 1u, min(su.wmH, u32(ceil(f32(min((wg.y + 1u) * 128u, su.vh)) * fh))));
  let nx = x1 - x0;
  let n = nx * (y1 - y0);
  var s = 0.0;
  var m = 0.0;
  for (var i = li; i < n; i += 64u) {
    let v = dot(textureLoad(wm, vec2i(vec2u(x0 + i % nx, y0 + i / nx)), 0), su.chan);
    s += v;
    m = max(m, v);
  }
  rs[li] = s;
  rm[li] = m;
  workgroupBarrier();
  for (var k = 32u; k > 0u; k = k >> 1u) {
    if (li < k) { rs[li] += rs[li + k]; rm[li] = max(rm[li], rm[li + k]); }
    workgroupBarrier();
  }
  if (li == 0u) { tstat[wg.y * su.cols + wg.x] = vec2f(rs[0] / f32(n), rm[0]); }
}`;

  // отбор: приоритет = среднее + 0,1, если тайл был выбран в прошлом кадре; верхние K (гистограмма на 256 корзин); вес тайла вверх +0,6, вниз −0,15 за кадр;
  // список активных (выбранные и затухающие) в lst, аргументы dispatch/draw и счётчики в args
  const CS_ZSEL = /* wgsl *∕ `
${ZN_SU}
@group(0) @binding(0) var<storage, read> tstat: array<vec2f>;
@group(0) @binding(1) var<storage, read_write> twb: array<f32>;
@group(0) @binding(2) var<storage, read_write> selb: array<u32>;
@group(0) @binding(3) var<storage, read_write> lst: array<u32>;
@group(0) @binding(4) var<storage, read_write> args: array<u32>;
@group(0) @binding(5) var<uniform> su: SU;
var<workgroup> hist: array<atomic<u32>, 256>;
var<workgroup> thr: u32;
var<workgroup> cnt: atomic<u32>;
var<workgroup> nsel: atomic<u32>;
fn prio(t: u32) -> f32 {
  let s = tstat[t];
  let was = select(selb[t], 0u, su.hard != 0u);
  return select(-1.0, s.x + 0.1 * f32(was), s.y > 0.05);
}
@compute @workgroup_size(256) fn sel(@builtin(local_invocation_index) li: u32) {
  let N = su.cols * su.rows;
  atomicStore(&hist[li], 0u);
  if (li == 0u) { atomicStore(&cnt, 0u); atomicStore(&nsel, 0u); thr = 256u; }
  workgroupBarrier();
  for (var t = li; t < N; t += 256u) {
    let pr = prio(t);
    if (pr >= 0.0) { atomicAdd(&hist[min(255u, u32(pr * 230.0))], 1u); }
  }
  workgroupBarrier();
  if (li == 0u) {
    var acc = 0u;
    var th = 256u;
    for (var b = 255; b >= 0; b--) {
      let c = atomicLoad(&hist[u32(b)]);
      if (c == 0u) { continue; }
      if (acc + c <= su.K || (acc == 0u && c <= su.cap)) { acc += c; th = u32(b); } else { break; }
    }
    thr = th;
  }
  workgroupBarrier();
  // 1) выбранные
  for (var t = li; t < N; t += 256u) {
    let pr = prio(t);
    let tw0 = select(twb[t], 0.0, su.hard != 0u);
    if (pr >= 0.0 && min(255u, u32(pr * 230.0)) >= thr) {
      let slot = atomicAdd(&cnt, 1u);
      atomicAdd(&nsel, 1u);
      lst[1u + 2u * slot] = t % su.cols;
      lst[2u + 2u * slot] = t / su.cols;
      twb[t] = min(1.0, tw0 + su.up);
      selb[t] = 1u;
    }
  }
  workgroupBarrier();
  // 2) затухающие (не выбранные, вес ещё есть)
  for (var t = li; t < N; t += 256u) {
    let pr = prio(t);
    let tw0 = select(twb[t], 0.0, su.hard != 0u);
    if (!(pr >= 0.0 && min(255u, u32(pr * 230.0)) >= thr)) {
      let tw1 = tw0 - su.down;
      selb[t] = 0u;
      if (tw1 > 0.01) {
        let slot = atomicAdd(&cnt, 1u);
        if (slot < su.cap) {
          lst[1u + 2u * slot] = t % su.cols;
          lst[2u + 2u * slot] = t / su.cols;
          twb[t] = tw1;
        } else { twb[t] = 0.0; }
      } else { twb[t] = 0.0; }
    }
  }
  workgroupBarrier();
  if (li == 0u) {
    let n = min(atomicLoad(&cnt), su.cap);
    lst[0] = n;
    args[0] = (su.S + 8u * su.p1 - 1u) / (8u * su.p1); args[1] = (n * su.S + 7u) / 8u; args[2] = 1u;
    args[4] = (su.S + 7u) / 8u;   args[5] = (n * su.S + 7u) / 8u; args[6] = 1u;
    args[8] = 4u; args[9] = n; args[10] = 0u; args[11] = 0u;
    args[12] = n; args[13] = atomicLoad(&nsel);
  }
}`;

  const znGatherSrc = (f16) => /* wgsl *∕ `${f16 ? 'enable f16;' : ''}
@group(0) @binding(0) var src: texture_external;
@group(0) @binding(1) var<storage, read> lst: array<u32>;
@group(0) @binding(2) var<storage, read_write> xin: array<vec4<${f16 ? 'f16' : 'f32'}>>;
@group(0) @binding(3) var<uniform> gu: vec4u;   // S, поле
@compute @workgroup_size(8, 8) fn main(@builtin(global_invocation_id) g: vec3u) {
  let S = gu.x;
  let n = lst[0];
  if (g.y >= n * S || g.x >= S) { return; }
  let t = g.y / S;
  let yy = g.y - t * S;
  let tx = lst[1u + 2u * t];
  let ty = lst[2u + 2u * t];
  let sz = vec2i(textureDimensions(src));
  let q = clamp(vec2i(i32(tx * 128u + g.x) - i32(gu.y), i32(ty * 128u + yy) - i32(gu.y)), vec2i(0), sz - vec2i(1));
  xin[g.y * S + g.x] = vec4<${f16 ? 'f16' : 'f32'}>(vec4f(textureLoad(src, q).rgb, 0.0));
}`;

  // добавка по тайлам: instanced-четырёхугольники по списку активных тайлов; вес пикселя = размытая карта × вес тайла (с пером 8 px у не выбранных соседей)
  const znScatterSrc = (f16, net, S, PT) => /* wgsl *∕ `${f16 ? 'enable f16;' : ''}
${ZN_SU}
@group(0) @binding(0) var src: texture_external;
@group(0) @binding(1) var<storage, read> lst: array<u32>;
@group(0) @binding(2) var<storage, read> act: array<vec4<${f16 ? 'f16' : 'f32'}>>;
@group(0) @binding(3) var<storage, read> twb: array<f32>;
@group(0) @binding(4) var wm: texture_2d<f32>;
@group(0) @binding(5) var samp: sampler;
@group(0) @binding(6) var<uniform> su: SU;
struct VS { @builtin(position) pos: vec4f, @location(0) @interpolate(flat) slot: u32, @location(1) @interpolate(flat) tile: vec2u };
@vertex fn vs(@builtin(vertex_index) vi: u32, @builtin(instance_index) ii: u32) -> VS {
  let tx = lst[1u + 2u * ii];
  let ty = lst[2u + 2u * ii];
  let c = vec2f(f32(vi & 1u), f32(vi >> 1u));
  let px = (vec2f(f32(tx), f32(ty)) + c) * 128.0;
  var o: VS;
  o.pos = vec4f(px.x / f32(su.vw) * 2.0 - 1.0, 1.0 - px.y / f32(su.vh) * 2.0, 0.0, 1.0);
  o.slot = ii;
  o.tile = vec2u(tx, ty);
  return o;
}
fn ntw(x: i32, y: i32) -> f32 {
  if (x < 0 || y < 0 || x >= i32(su.cols) || y >= i32(su.rows)) { return -1.0; }
  return twb[u32(y) * su.cols + u32(x)];
}
fn axis(sv: f32, nb: f32, d: f32) -> f32 {
  if (nb < 0.0 || d >= 8.0) { return sv; }
  if (nb > 0.005) { return mix(sv, nb, 0.5 * (1.0 - d / 8.0)); }
  return sv * smoothstep(0.0, 8.0, d);
}
@fragment fn fs(v: VS) -> @location(0) vec4f {
  let p = vec2i(v.pos.xy);
  let tile = vec2i(v.tile);
  let lp = v.pos.xy - vec2f(tile * 128);
  let tw = twb[v.tile.y * su.cols + v.tile.x];
  let wx = min(axis(tw, ntw(tile.x - 1, tile.y), lp.x), axis(tw, ntw(tile.x + 1, tile.y), 128.0 - lp.x));
  let wy = min(axis(tw, ntw(tile.x, tile.y - 1), lp.y), axis(tw, ntw(tile.x, tile.y + 1), 128.0 - lp.y));
  let te = min(wx, wy);
  let ax = u32(p.x - tile.x * 128 + i32(su.halo));
  let ay = v.slot * ${S}u + u32(p.y - tile.y * 128 + i32(su.halo));
  let r = vec3f(act[${net.n * net.co}u * ${PT}u + ay * ${S}u + ax].rgb);
  let s = textureLoad(src, p).rgb;
  let d = clamp(s + r, vec3f(0.0), vec3f(1.0)) - s;
  let wmv = dot(textureSampleLevel(wm, samp, (vec2f(p) + 0.5) / vec2f(f32(su.vw), f32(su.vh)), 0.0), su.chan);
  let w = clamp(wmv, 0.0, 1.0) * te * su.blend;
  return vec4f(d * w, w);
}`;

  // отладка: 1 = зоны (красное = резкость снята, зелёное = полная; пурпур буквы, бирюза лица, оранж огонь; синее = вес сети), 2 = разница ×8 (добавка сети)
  const FS_ZDBG = /* wgsl *∕ `
@group(0) @binding(0) var tex: texture_2d<f32>;
@group(0) @binding(1) var zt: texture_2d<f32>;
@group(0) @binding(2) var dt: texture_2d<f32>;
@group(0) @binding(3) var samp: sampler;
@group(0) @binding(4) var<uniform> mode: vec4f;
@group(0) @binding(5) var zm: texture_2d<f32>;
@fragment fn fs(vin: VO) -> @location(0) vec4f {
  let q = vec2i(vin.pos.xy);
  let c = textureLoad(tex, q, 0).rgb;
  let z = textureSampleLevel(zt, samp, vin.uv, 0.0);
  let d = textureSampleLevel(dt, samp, vin.uv, 0.0);
  if (mode.x > 1.5) { return vec4f(vec3f(0.5) + d.rgb * 8.0, 1.0); }
  var col = c * 0.55 + vec3f(0.5 * (1.0 - z.r), 0.5 * z.r, 0.0) * 0.6;
  col = mix(col, vec3f(1.0, 0.0, 1.0), 0.45 * z.g);
  col = mix(col, vec3f(0.0, 1.0, 1.0), 0.35 * z.b);
  col = mix(col, vec3f(1.0, 0.55, 0.0), 0.35 * z.a);
  col = col + vec3f(0.0, 0.0, 0.7) * clamp(d.a, 0.0, 1.0);
  if (mode.y > 0.5) {   // «Задний план»: боке и ровное (синее, не трогаем), каша (жёлтое, поднимаем)
    let zmv = textureSampleLevel(zm, samp, vin.uv, 0.0);
    col = mix(col, vec3f(0.15, 0.35, 1.0), 0.6 * (1.0 - smoothstep(0.002, 0.006, zmv.a + zmv.b)));
    col = mix(col, vec3f(1.0, 0.9, 0.0), 0.75 * zmv.r);
  }
  return vec4f(col, 1.0);
}`;

  // ---- свёртка Anime4K (NHWC по атласу тайлов, 2 пикселя на поток, всё развёрнуто на этапе сборки шейдера) --------------------------------------
  function znNetDesc(key) {
    const d = NN_W[key];
    const co = d.co, n = d.n, nF = d.f1 - d.f0;
    const layers = [];
    let off = 0;
    for (let l = 0; l < n; l++) {
      const first = l === 0, cin = first ? 1 : co, nw = first ? 1 : 2;
      const wn = co * 9 * cin * nw * 4;
      layers.push({ kind: first ? 0 : 1, K: 3, cin, nw, wb: off, bb: off + wn, inS: first ? 0 : (l - 1) * co, outS: l * co });
      off += wn + co;
    }
    const cinF = nF * co, wnF = cinF * 2 * 4;
    layers.push({ kind: 2, K: 1, cin: cinF, nw: 2, wb: off, bb: off + wnF, inS: d.f0 * co, outS: n * co });
    off += wnF + 1;
    const halo = n + 1;
    return { key, co, n, layers, cat: n * co + 1, total: off, halo, S: ZN_TILE + 2 * halo };
  }

  function znConvSrc(net, L, f16) {
    const T = f16 ? 'f16' : 'f32', V = `vec4<${T}>`, CO = L.kind === 2 ? 1 : net.co, K = L.K, R = K >> 1, KK = K * K, NW = L.nw, CIN = L.cin, S = net.S, PT = net.PT, PX = net.PX;
    const o = [];
    if (f16) o.push('enable f16;');
    if (L.kind === 0) o.push(`@group(0) @binding(0) var<storage, read> xin: array<${V}>;`);
    o.push(`@group(0) @binding(1) var<storage, read> wts: array<${V}>;`);
    o.push(`@group(0) @binding(2) var<storage, read_write> act: array<${V}>;`);
    o.push('@group(0) @binding(3) var<storage, read> lst: array<u32>;');
    o.push('@compute @workgroup_size(8, 8, 1) fn main(@builtin(global_invocation_id) g: vec3u) {');
    o.push(`  let rows = lst[0] * ${S}u;`);
    o.push(`  let x0 = g.x * ${PX}u;`);
    o.push(`  if (g.y >= rows || x0 >= ${S}u) { return; }`);
    o.push('  let y = i32(g.y);');
    for (let p = 0; p < PX; p++) for (let q = 0; q < CO; q++) o.push(`  var a${p}_${q} = wts[${L.bb + q}u];`);
    // обход по окну свёртки циклом (не развёрнут: полностью развёрнутый код на Apple GPU в 6-8 раз медленнее), каналы внутри развёрнуты
    const QS = KK * CIN * NW * 4, TS = CIN * NW * 4;
    o.push(`  for (var ky = 0; ky < ${K}; ky++) {`);
    o.push(`    let iy = u32(clamp(y + ky - ${R}, 0, i32(rows) - 1));`);
    o.push(`    for (var kx = 0; kx < ${K}; kx++) {`);
    o.push(`      let tb = ${L.wb}u + u32(ky * ${K} + kx) * ${TS}u;`);
    for (let p = 0; p < PX; p++) {
      o.push(`      let ix${p} = u32(clamp(i32(x0) + ${p} + kx - ${R}, 0, ${S - 1}));`);
      o.push(L.kind === 0 ? `      let b${p} = iy * ${S}u + ix${p};` : `      let b${p} = ${L.inS}u * ${PT}u + iy * ${S}u + ix${p};`);
    }
    for (let ci = 0; ci < CIN; ci++) {
      for (let p = 0; p < PX; p++) {
        o.push(`      let v${p}_${ci} = ${L.kind === 0 ? 'xin[b' + p + ']' : 'act[b' + p + ' + ' + ci * PT + 'u]'};`);
        if (NW === 2) { o.push(`      let vp${p}_${ci} = max(v${p}_${ci}, ${V}(0));`); o.push(`      let vn${p}_${ci} = max(-v${p}_${ci}, ${V}(0));`); }
      }
      for (let q = 0; q < CO; q++) {
        for (let h = 0; h < NW; h++) {
          const base = q * QS + (ci * NW + h) * 4;
          o.push('      {');
          for (let j = 0; j < 4; j++) o.push(`        let w${j} = wts[tb + ${base + j}u];`);
          for (let p = 0; p < PX; p++) {
            const x = NW === 2 ? (h === 0 ? `vp${p}_${ci}` : `vn${p}_${ci}`) : `v${p}_${ci}`;
            o.push(`        a${p}_${q} += ${V}(dot(w0, ${x}), dot(w1, ${x}), dot(w2, ${x}), dot(w3, ${x}));`);
          }
          o.push('      }');
        }
      }
    }
    o.push('    }');
    o.push('  }');
    for (let p = 0; p < PX; p++) {
      o.push(`  if (x0 + ${p}u < ${S}u) {`);
      o.push(`    let ob = ${L.outS}u * ${PT}u + g.y * ${S}u + x0 + ${p}u;`);
      for (let q = 0; q < CO; q++) o.push(`    act[ob + ${q * PT}u] = a${p}_${q};`);
      o.push('  }');
    }
    o.push('}');
    return o.join('\n');
  }

  // конвейеры сети на устройство (кэш): стат, отбор, сборка, слои, добавка
  const ZN_PX = {};   // пикселей на поток по сетям (по умолчанию 2; 4 на M4 не выиграло)
  function znNetPipes(key, cap) {
    const g = gpu, { device } = g;
    const ck = key + (g.f16 ? 'h' : 'f') + cap;
    g.znNet ||= {};
    if (g.znNet[ck]) return g.znNet[ck];
    const net = znNetDesc(key);
    net.PX = ZN_PX[key] || 2;
    net.PT = cap * net.S * net.S;   // слои лежат плоско (слой за слоем), а не вперемешку по пикселям: иначе чтение шагом 64 байта, ×6-8 по времени
    const mkc = (code) => device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code }), entryPoint: 'main' } });
    const P = {
      net,
      gather: device.createComputePipeline({ layout: 'auto', compute: { module: device.createShaderModule({ code: znGatherSrc(g.f16) }), entryPoint: 'main' } }),
      conv: net.layers.map((L) => mkc(znConvSrc(net, L, g.f16))),
    };
    const sm = device.createShaderModule({ code: znScatterSrc(g.f16, net, net.S, net.PT) });
    const add = { srcFactor: 'one', dstFactor: 'one', operation: 'add' };
    P.scatter = device.createRenderPipeline({
      layout: 'auto', vertex: { module: sm, entryPoint: 'vs' },
      fragment: { module: sm, entryPoint: 'fs', targets: [{ format: 'rgba16float', blend: { color: add, alpha: add } }] },
      primitive: { topology: 'triangle-strip' },
    });
    // вес сети: f16 как есть, иначе f32
    const bin = atob(NN_W[key].b64);
    const u8 = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
    const half = new Uint16Array(u8.buffer);
    const data = g.f16 ? half : Float32Array.from(half, h2f);
    P.wts = device.createBuffer({ size: Math.ceil(data.byteLength / 16) * 16, usage: GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST });
    device.queue.writeBuffer(P.wts, 0, data);
    g.znNet[ck] = P;
    return P;
  }

  // общие конвейеры зон (один раз): зоны, вес огня, статистика, отбор, отладка, варианты главного шейдера, RCAS и Adaptive с зонами
  function znGlobalPipes() {
    const g = gpu;
    if (g.znG) return g.znG;
    const { device, mk, mod } = g;
    g.znG = {
      zone: mk(FS_ZONE, 'rgba16float'), mush: mk(FS_ZMUSH, 'rgba16float'), zw: mk(FS_ZW, 'rgba16float'), dbg: mk(FS_ZDBG, 'rgba16float'),
      stat: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_ZSTAT), entryPoint: 'stat' } }),
      sel: device.createComputePipeline({ layout: 'auto', compute: { module: mod(CS_ZSEL), entryPoint: 'sel' } }),
      rcas: mk(znPatchRcas(FS_RCAS), 'rgba16float'),
      adapt: mk(znPatchAdapt(FS_ADAPT), 'rgba16float'),
    };
    const px = (v) => { const t = device.createTexture({ size: [1, 1], format: 'rgba16float', usage: GPUTextureUsage.TEXTURE_BINDING | GPUTextureUsage.COPY_DST }); device.queue.writeTexture({ texture: t }, new Uint16Array(v), { bytesPerRow: 8 }, [1, 1]); return t.createView(); };
    g.znG.dummyZ = px([0x3c00, 0, 0, 0]);       // (1, 0, 0, 0): вес резкости 1 = без зон
    g.znG.dummyD = px([0, 0, 0, 0]);            // нет добавки сети
    return g.znG;
  }

  const rep1 = (src, a, b) => { if (!src.includes(a)) throw new Error('vx: нет якоря для зон: ' + a.slice(0, 50)); return src.replace(a, b); };
  function znPatchMain(src, mush) {
    src = rep1(src, '@group(0) @binding(5) var big: texture_2d<f32>;', '@group(0) @binding(5) var big: texture_2d<f32>;\n@group(0) @binding(6) var zt: texture_2d<f32>;\n@group(0) @binding(7) var dt: texture_2d<f32>;'
      + (mush ? '\n@group(0) @binding(8) var zm: texture_2d<f32>;\n@group(0) @binding(9) var<uniform> zmu: vec4f;   // сила, deblock возможен (сетка совпадает с пикселями), ширина и высота видео' : ''));
    // «Задний план»: deblock только там, где есть блочность и скачок мал (настоящие края не трогаем), и подъём средних частот (разность от кольца r=2 px) с ограничителем по локальным min/max
    const back = !mush ? '' : `
  {
    let zmv = textureSampleLevel(zm, samp, vin.uv, 0.0);
    let mw = zmv.r * zmu.x;
    if (mw > 0.06) {
      let yc0 = luma(c);
      if (zmu.y > 0.5) {
        let ip = vec2u(floor(vin.uv * zmu.zw));
        let mx = ip.x & 7u;
        let my = ip.y & 7u;
        let dw = mw * clamp(zmv.g + 0.25, 0.0, 1.0);
        var acc = vec3f(0.0);
        if (mx < 2u || mx > 5u) {
          let l = px(vin.uv - vec2f(p.texel.x, 0.0));
          let r = px(vin.uv + vec2f(p.texel.x, 0.0));
          let j = max(abs(luma(l) - yc0), abs(luma(r) - yc0));
          acc += (0.25 * l + 0.5 * c + 0.25 * r - c) * (1.0 - smoothstep(0.035, 0.07, j));
        }
        if (my < 2u || my > 5u) {
          let u = px(vin.uv - vec2f(0.0, p.texel.y));
          let d = px(vin.uv + vec2f(0.0, p.texel.y));
          let j = max(abs(luma(u) - yc0), abs(luma(d) - yc0));
          acc += (0.25 * u + 0.5 * c + 0.25 * d - c) * (1.0 - smoothstep(0.035, 0.07, j));
        }
        c = clamp(c + acc * dw * 1.6, vec3f(0.0), vec3f(1.0));
      }
      let t2 = 2.0 * p.texel;
      let s0 = luma(px(vin.uv + vec2f(t2.x, 0.0)));
      let s1 = luma(px(vin.uv - vec2f(t2.x, 0.0)));
      let s2 = luma(px(vin.uv + vec2f(0.0, t2.y)));
      let s3 = luma(px(vin.uv - vec2f(0.0, t2.y)));
      let yc = luma(c);
      let ring = 0.25 * (s0 + s1 + s2 + s3);
      let lo = min(min(s0, s1), min(s2, s3));
      let hi = max(max(s0, s1), max(s2, s3));
      var yb = yc + 0.6 * mw * (yc - ring);
      yb = clamp(yb, min(lo, yc) - 0.02, max(hi, yc) + 0.02);
      c = clamp(c + vec3f(yb - yc), vec3f(0.0), vec3f(1.0));
    }
  }
`;
    src = rep1(src, '  c = clamp(c, vec3f(0.0), vec3f(1.0));\n\n  // всё по нулям',
      '  c = clamp(c, vec3f(0.0), vec3f(1.0));\n  let zk = textureSampleLevel(zt, samp, vin.uv, 0.0).r;\n  c = clamp(c + textureSampleLevel(dt, samp, vin.uv, 0.0).rgb, vec3f(0.0), vec3f(1.0));' + back + '\n  // всё по нулям');
    src = rep1(src, 'let gain = p.detail * core * (1.0 - 0.8 * skin) * range;', 'let gain = p.detail * core * (1.0 - 0.8 * skin) * range * zk;');
    src = rep1(src, 'yn += p.fine * d1 * smoothstep(0.004, 0.02, abs(d1)) * (1.0 - 0.9 * skin) * range;', 'yn += p.fine * d1 * smoothstep(0.004, 0.02, abs(d1)) * (1.0 - 0.9 * skin) * range * zk;');
    return src;
  }
  function znPatchRcas(src) {
    src = rep1(src, '@group(0) @binding(1) var<uniform> p: P;', '@group(0) @binding(1) var<uniform> p: P;\n@group(0) @binding(2) var zt: texture_2d<f32>;\n@group(0) @binding(3) var dt: texture_2d<f32>;\n@group(0) @binding(4) var zsamp: sampler;');
    return rep1(src, '  lobe *= 1.0 - 0.5 * clamp(abs(nz0) / rng, 0.0, 1.0);',
      '  lobe *= 1.0 - 0.5 * clamp(abs(nz0) / rng, 0.0, 1.0);\n  let zuv = (vec2f(q) + 0.5) / vec2f(textureDimensions(tex));\n  lobe *= textureSampleLevel(zt, zsamp, zuv, 0.0).r * (1.0 - clamp(textureSampleLevel(dt, zsamp, zuv, 0.0).a, 0.0, 1.0));');
  }
  function znPatchAdapt(src) {
    src = rep1(src, '@group(0) @binding(2) var<uniform> p: P;', '@group(0) @binding(2) var<uniform> p: P;\n@group(0) @binding(3) var zt: texture_2d<f32>;\n@group(0) @binding(4) var dt: texture_2d<f32>;\n@group(0) @binding(5) var zsamp: sampler;');
    return rep1(src, '  sharpdiff *= 1.0 - 0.6 * skin;',
      '  sharpdiff *= 1.0 - 0.6 * skin;\n  { let zuv = (vec2f(q) + 0.5) / vec2f(textureDimensions(tex)); sharpdiff *= textureSampleLevel(zt, zsamp, zuv, 0.0).r * (1.0 - clamp(textureSampleLevel(dt, zsamp, zuv, 0.0).a, 0.0, 1.0)); }');
  }

  // ---- план кадра: что включено и что уже облегчено -----------------------------------------------------------------------------------------
  const nnWanted = () => S.nnFire || S.nnText || S.nnFace;
  function znPlan(s) {
    const eased = s.eased;
    const nets = !eased.includes('nn');
    const ul = S.nnUL && !eased.includes('nnUL');
    const frac = S.nnBig ? 0.30 : 0.15, fracT = S.nnBig ? 0.20 : 0.10, fracF = S.nnBig ? 0.16 : 0.08;   // огонь / текст / лица: доля кадра в тайлах (текст и лица реже, VL и UL дороже)
    const modes = [];
    if (nets && S.nnFire) modes.push({ id: 'fire', net: ul ? 'ul' : 'softM', frac, src: 'fire', chan: [1, 0, 0, 0], blend: 1 });
    if (nets && S.nnText) modes.push({ id: 'text', net: ul ? 'ul' : 'm', frac: fracT, src: 'zone', chan: [0, 1, 0, 0], blend: 1 });
    if (nets && S.nnFace) modes.push({ id: 'face', net: ul ? 'ul' : 'vl', frac: fracF, src: 'zone', chan: [0, 0, 1, 0], blend: 0.5 });
    const zones = !!S.zn;
    const dbg = S.znDbg | 0;
    const mush = !!S.zb;
    const needZone = zones || mush || modes.some((m) => m.src === 'zone') || dbg === 1;
    return { use: zones || mush || modes.length > 0 || dbg > 0, zones, mush, modes, dbg, needZone, fire: modes.some((m) => m.id === 'fire'), nets: modes.length > 0 };
  }

  // ---- ресурсы (по размеру кадра), экземпляры сетей ------------------------------------------------------------------------------------------
  function znFreeInst(it) {
    for (const b of [it.xin, it.act, it.lst, it.args, it.twb, it.selb, it.tstat, it.su, it.gu, ...it.rb.map((r) => r.buf)]) b?.destroy();
  }
  function znFree(s) {
    const z = s.zn;
    if (!z) return;
    for (const it of Object.values(z.inst)) znFreeInst(it);
    for (const t of [...z.zt, ...(z.zm || []), z.zwT, z.d, z.dbg]) t?.destroy();
    for (const b of [z.ubZ, z.ubM, z.ubZM, z.ubZW, z.ubDbg, z.qsBuf, z.qrb?.[0]?.buf, z.qrb?.[1]?.buf]) b?.destroy();
    z.qs?.destroy();
    s.zn = null;
  }
  function znEnsure(s) {
    const g = gpu, { device } = g;
    const key = `${s.vw}x${s.vh}:${s.pw}x${s.ph}`;
    if (s.zn && s.zn.key === key) return s.zn;
    znFree(s);
    znGlobalPipes();
    const T = (w, h, extra = 0) => device.createTexture({ size: [w, h], format: 'rgba16float', usage: GPUTextureUsage.RENDER_ATTACHMENT | GPUTextureUsage.TEXTURE_BINDING | extra });
    const zw = Math.ceil(s.vw / 16), zh = Math.ceil(s.vh / 16);
    const z = s.zn = {
      key, zw, zh, cols: Math.ceil(s.vw / ZN_TILE), rows: Math.ceil(s.vh / ZN_TILE),
      zt: [T(zw, zh), T(zw, zh)], zi: 0, haveZ: false, zm: [T(zw, zh, GPUTextureUsage.COPY_SRC), T(zw, zh, GPUTextureUsage.COPY_SRC)], zmi: 0, haveM: false,
      zwT: T(s.qw, s.qh), d: T(s.vw, s.vh), dbg: T(s.pw, s.ph), have: false, inst: {}, cutSeen: 0,
      ubZ: device.createBuffer({ size: 32, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      ubM: device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      ubZM: device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      ubZW: device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      ubDbg: device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      ms: 0, msN: 0, tilesPct: {}, qs: null,
    };
    z.ztV = z.zt.map((t) => t.createView());
    z.zmV = z.zm.map((t) => t.createView());
    z.dV = z.d.createView();
    z.zwV = z.zwT.createView();
    z.dbgV = z.dbg.createView();
    if (g.ts) {
      z.qs = device.createQuerySet({ type: 'timestamp', count: 2 });
      z.qsBuf = device.createBuffer({ size: 16, usage: GPUBufferUsage.QUERY_RESOLVE | GPUBufferUsage.COPY_SRC });
      z.qrb = [0, 1].map(() => ({ busy: false, buf: device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }) }));
    }
    return z;
  }

  function znInst(s, z, m) {
    const g = gpu, { device } = g;
    let it = z.inst[m.id];
    if (it && it.netKey === m.net && it.frac === m.frac) return it;
    if (it) { znFreeInst(it); delete z.inst[m.id]; }
    const net0 = znNetDesc(m.net), esz = g.f16 ? 2 : 4, nT = z.cols * z.rows;
    const maxBind = device.limits.maxStorageBufferBindingSize;
    const perTile = net0.S * net0.S * net0.cat * 4 * esz;
    let K = Math.max(1, Math.round(m.frac * nT));
    let cap = Math.min(nT, K + Math.ceil(K * 0.6) + 2);
    const lim = Math.max(2, Math.floor(Math.min(ZN_MAX_ATLAS, maxBind) / perTile));
    if (cap > lim) { cap = lim; K = Math.max(1, Math.floor(cap / 1.4)); }
    const P = znNetPipes(m.net, cap), net = P.net;
    const SB = GPUBufferUsage.STORAGE | GPUBufferUsage.COPY_DST | GPUBufferUsage.COPY_SRC;
    const buf = (size, usage = SB) => device.createBuffer({ size: Math.max(16, Math.ceil(size / 16) * 16), usage });
    it = z.inst[m.id] = {
      id: m.id, netKey: m.net, frac: m.frac, P, net, K, cap, nT,
      xin: buf(cap * net.S * net.S * 4 * esz), act: buf(cap * net.S * net.S * net.cat * 4 * esz),
      lst: buf(4 * (1 + 2 * cap)), args: buf(64, SB | GPUBufferUsage.INDIRECT),
      twb: buf(4 * nT), selb: buf(4 * nT), tstat: buf(8 * nT),
      su: device.createBuffer({ size: 80, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      gu: device.createBuffer({ size: 16, usage: GPUBufferUsage.UNIFORM | GPUBufferUsage.COPY_DST }),
      rb: [0, 1].map(() => ({ busy: false, buf: device.createBuffer({ size: 16, usage: GPUBufferUsage.MAP_READ | GPUBufferUsage.COPY_DST }) })),
      nAct: 0, nSel: 0, n: 0, blend: m.blend, chan: m.chan,
    };
    device.queue.writeBuffer(it.gu, 0, new Uint32Array([net.S, net.halo, 0, 0]));
    // состояние тайлов нулевое
    device.queue.writeBuffer(it.twb, 0, new Float32Array(nT));
    device.queue.writeBuffer(it.selb, 0, new Uint32Array(nT));
    it.bgConv = P.conv.map((p, l) => device.createBindGroup({
      layout: p.getBindGroupLayout(0),
      entries: (net.layers[l].kind === 0 ? [{ binding: 0, resource: { buffer: it.xin } }] : [])
        .concat([{ binding: 1, resource: { buffer: P.wts } }, { binding: 2, resource: { buffer: it.act } }, { binding: 3, resource: { buffer: it.lst } }]),
    }));
    it.bgSel = device.createBindGroup({
      layout: gpu.znG.sel.getBindGroupLayout(0),
      entries: [it.tstat, it.twb, it.selb, it.lst, it.args, it.su].map((b, i) => ({ binding: i, resource: { buffer: b } })),
    });
    return it;
  }

  function znWriteSU(s, z, it, hard, wmW, wmH, chan) {
    const ab = new ArrayBuffer(80), u = new Uint32Array(ab), f = new Float32Array(ab);
    u[0] = z.cols; u[1] = z.rows; u[2] = it.K; u[3] = it.cap; u[4] = wmW; u[5] = wmH; u[6] = s.vw; u[7] = s.vh;
    f[8] = 0.6; f[9] = 0.15; u[10] = hard ? 1 : 0; u[11] = it.net.S;
    f.set(chan, 12); f[16] = it.blend; u[17] = it.net.halo; u[18] = it.net.PX;
    gpu.device.queue.writeBuffer(it.su, 0, ab);
  }

  // кодирование всех проходов модуля для кадра (в порядке: зоны, вес огня, тайлы+сети, добавка); возвращает, нужны ли привязки зон/добавки
  function znEncode(enc, s, z, ext, plan, newFrame) {
    const g = gpu, { device, sampler } = g, G = g.znG;
    const doNew = newFrame || !z.have || (plan.needZone && !z.haveZ);
    z.active = false;
    if (plan.mush) device.queue.writeBuffer(z.ubM, 0, new Float32Array([S.zbStr / 100, s.pw === s.vw && s.ph === s.vh ? 1 : 0, s.vw, s.vh]));
    if (!doNew) return;
    const cutFresh = !!s.cutT && s.cutT !== z.cutSeen;
    z.cutSeen = s.cutT || 0;
    const hard = s.znReset || cutFresh || !z.have;
    s.znReset = false;
    const steps = [];
    // зоны 16×16
    if (plan.needZone) {
      const prev = z.zi, cur = 1 - z.zi;
      device.queue.writeBuffer(z.ubZ, 0, new Float32Array([s.vw, s.vh, 0.4, S.zn ? S.znStr / 100 : 0, hard || !z.haveZ ? 1 : 0, 0, 0, 0]));
      const bg = device.createBindGroup({ layout: G.zone.getBindGroupLayout(0), entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: ext }, { binding: 2, resource: z.ztV[prev] }, { binding: 3, resource: { buffer: z.ubZ } }] });
      steps.push((tw) => pass(enc, G.zone, bg, z.zt[cur], tw));
      z.zi = cur; z.haveZ = true;
    }
    if (plan.mush && (hard || !z.haveM || s.frame % 2 === 0)) {   // детектор через кадр (EMA и так сглаживает)
      const hardM = hard || !z.haveM;
      const cm = 1 - z.zmi;
      device.queue.writeBuffer(z.ubZM, 0, new Float32Array([s.vw, s.vh, hardM ? 1 : 0, 0]));
      const bgm = device.createBindGroup({ layout: G.mush.getBindGroupLayout(0), entries: [{ binding: 0, resource: sampler }, { binding: 1, resource: ext }, { binding: 2, resource: z.zmV[z.zmi] }, { binding: 3, resource: { buffer: z.ubZM } }, { binding: 4, resource: z.ztV[z.zi] }] });
      steps.push((tw) => pass(enc, G.mush, bgm, z.zm[cm], tw));
      z.zmi = cm; z.haveM = true;
    }
    // вес огня из карты HDR (кадр 1/4)
    if (plan.fire && s.hdrHave) {
      device.queue.writeBuffer(z.ubZW, 0, new Float32Array([ZN_FIRE_T0, ZN_FIRE_T1, S.nnBlik ? 1 : 0, ZN_FLASH_K]));
      const bg = device.createBindGroup({ layout: G.zw.getBindGroupLayout(0), entries: [{ binding: 0, resource: s.hEView[s.hI] }, { binding: 1, resource: { buffer: z.ubZW } }] });
      steps.push((tw) => pass(enc, G.zw, bg, z.zwT, tw));
    }
    // сети
    let first = true;
    for (const m of plan.modes) {
      const it = znInst(s, z, m);
      it.blend = m.blend; it.chan = m.chan;
      const wmV = m.src === 'fire' ? z.zwV : z.ztV[z.zi];
      const wmW = m.src === 'fire' ? s.qw : z.zw, wmH = m.src === 'fire' ? s.qh : z.zh;
      if (m.src === 'fire' && !s.hdrHave) continue;
      znWriteSU(s, z, it, hard, wmW, wmH, m.chan);
      const bgStat = device.createBindGroup({ layout: G.stat.getBindGroupLayout(0), entries: [{ binding: 0, resource: wmV }, { binding: 1, resource: { buffer: it.tstat } }, { binding: 2, resource: { buffer: it.su } }] });
      const bgGather = device.createBindGroup({ layout: it.P.gather.getBindGroupLayout(0), entries: [{ binding: 0, resource: ext }, { binding: 1, resource: { buffer: it.lst } }, { binding: 2, resource: { buffer: it.xin } }, { binding: 3, resource: { buffer: it.gu } }] });
      steps.push((tw) => {
        const cp = enc.beginComputePass(tw ? { timestampWrites: tw } : {});
        cp.setPipeline(G.stat); cp.setBindGroup(0, bgStat); cp.dispatchWorkgroups(z.cols, z.rows);
        cp.setPipeline(G.sel); cp.setBindGroup(0, it.bgSel); cp.dispatchWorkgroups(1);
        cp.setPipeline(it.P.gather); cp.setBindGroup(0, bgGather); cp.dispatchWorkgroupsIndirect(it.args, 16);
        for (let l = 0; l < it.P.conv.length; l++) { cp.setPipeline(it.P.conv[l]); cp.setBindGroup(0, it.bgConv[l]); cp.dispatchWorkgroupsIndirect(it.args, 0); }
        cp.end();
      });
      const bgSc = device.createBindGroup({ layout: it.P.scatter.getBindGroupLayout(0), entries: [{ binding: 0, resource: ext }, { binding: 1, resource: { buffer: it.lst } }, { binding: 2, resource: { buffer: it.act } },
        { binding: 3, resource: { buffer: it.twb } }, { binding: 4, resource: wmV }, { binding: 5, resource: sampler }, { binding: 6, resource: { buffer: it.su } }] });
      const isFirst = first;
      steps.push((tw) => {
        const desc = { colorAttachments: [{ view: z.dV, loadOp: isFirst ? 'clear' : 'load', storeOp: 'store', clearValue: [0, 0, 0, 0] }] };
        if (tw) desc.timestampWrites = tw;
        const p = enc.beginRenderPass(desc);
        p.setPipeline(it.P.scatter); p.setBindGroup(0, bgSc); p.drawIndirect(it.args, 32); p.end();
      });
      first = false;
      z.active = true;
    }
    // выполнить; метки времени на первом и последнем проходе
    const ts = z.qs && z.qrb.find((r) => !r.busy) && newFrame && s.frame % STATS_EVERY === 1 ? z.qrb.find((r) => !r.busy) : null;
    steps.forEach((fn, i) => {
      let tw = null;
      if (ts) {
        tw = {};
        if (i === 0) { tw.querySet = z.qs; tw.beginningOfPassWriteIndex = 0; }
        if (i === steps.length - 1) { tw.querySet = z.qs; tw.endOfPassWriteIndex = 1; }
        if (!tw.querySet) tw = null;
      }
      fn(tw);
    });
    if (steps.length) z.have = true;
    if (ts && steps.length) {
      enc.resolveQuerySet(z.qs, 0, 2, z.qsBuf, 0);
      enc.copyBufferToBuffer(z.qsBuf, 0, ts.buf, 0, 16);
      z.pendingTs = ts;
    }
    // счётчики тайлов (каждый 3-й кадр)
    z.pendingRb = [];
    if (newFrame && s.frame % STATS_EVERY === 2) {
      for (const m of plan.modes) {
        const it = z.inst[m.id];
        const r = it && it.rb.find((x) => !x.busy);
        if (r) { enc.copyBufferToBuffer(it.args, 48, r.buf, 0, 16); z.pendingRb.push([it, r]); }
      }
    }
    if (!plan.nets) z.active = false;
  }

  // после submit: асинхронное чтение времени и счётчиков
  function znPost(s, z) {
    const ts = z.pendingTs;
    z.pendingTs = null;
    if (ts) {
      ts.busy = true;
      ts.buf.mapAsync(GPUMapMode.READ).then(() => {
        const t = new BigUint64Array(ts.buf.getMappedRange().slice(0, 16));
        const ms = Number(t[1] - t[0]) / 1e6;
        if (ms > 0 && ms < 1000) { z.ms = z.msN ? z.ms * 0.8 + ms * 0.2 : ms; z.msN++; }
        ts.buf.unmap(); ts.busy = false;
      }).catch(() => { ts.busy = false; });
    }
    for (const [it, r] of z.pendingRb || []) {
      r.busy = true;
      r.buf.mapAsync(GPUMapMode.READ).then(() => {
        const u = new Uint32Array(r.buf.getMappedRange().slice(0, 16));
        it.nAct = u[0]; it.nSel = u[1];
        r.buf.unmap(); r.busy = false;
      }).catch(() => { r.busy = false; });
    }
    z.pendingRb = [];
  }

  // отладочный проход: зоны или разница ×8 (читает то, что уходит в итоговый шейдер, пишет в z.dbg)
  function znDbgPass(enc, s, z, srcView, mode, plan) {
    const g = gpu, G = g.znG;
    g.device.queue.writeBuffer(z.ubDbg, 0, new Float32Array([mode, plan.mush ? 1 : 0, 0, 0]));
    const bg = g.device.createBindGroup({ layout: G.dbg.getBindGroupLayout(0), entries: [{ binding: 0, resource: srcView }, { binding: 1, resource: z.ztV[z.zi] }, { binding: 2, resource: plan.nets ? z.dV : G.dummyD }, { binding: 3, resource: g.sampler }, { binding: 4, resource: { buffer: z.ubDbg } }, { binding: 5, resource: plan.mush ? z.zmV[z.zmi] : G.dummyD }] });
    pass(enc, G.dbg, bg, z.dbg);
    return z.dbgV;
  }

  // ---- настройки и панель ---------------------------------------------------------------------------------------------------------------------
  function znSet(k, val) {
    put(k, val);
    if (st) {
      if (st.zn) { st.zn.have = false; st.zn.haveZ = false; st.zn.haveM = false; }
      st.znReset = true;
      if (k === 'zb' || k === 'zbStr') { if (st.zn) st.zn.haveM = false; }
      if (k === 'nnUL' || k === 'nnBig') st.eased = st.eased.filter((x) => x !== 'nnUL' && x !== 'nn');
      if (/^nn/.test(k) && val) st.eased = st.eased.filter((x) => x !== 'nn');
    }
    save();
    syncUi();
    kick();
  }

  function znStatLines() {
    const lines = [];
    if (!st) return ['Ждём видео…'];
    const z = st.zn, plan = znPlan(st);
    if (!plan.use) return ['Выключено: GPU и память не заняты'];
    if (!z) return ['Ждём кадр…'];
    if (st.eased.includes('nn')) lines.push('облегчено: нейро-режимы выключены автоматически (GPU не тянет); вернутся сами, когда станет свободнее');
    else if (st.eased.includes('nnUL')) lines.push('облегчено: «Мощный» сменён на обычные сети');
    lines.push(`GPU модуля: ${z.msN ? z.ms.toFixed(2) + ' мс' : g_ts_none()} на кадр видео${plan.fire && !S.hdr ? ' (без карты огня; её считает отдельно, ~0,5–0,7 мс)' : ''}`);
    for (const m of plan.modes) {
      const it = z.inst[m.id];
      if (!it) { lines.push(`${m.id}: готовим сеть…`); continue; }
      lines.push(`${{ fire: 'Огонь', text: 'Текст', face: 'Лица' }[m.id]}: сеть ${m.net}, тайлов в работе ${it.nAct} из ${it.nT} (${(it.nAct / it.nT * 100).toFixed(0)}% кадра), выбрано ${it.nSel}, лимит ${it.K}`);
    }
    return lines;
  }
  const g_ts_none = () => (gpu && gpu.ts ? '…' : 'нет timestamp-query');

  PANELS.nets = {
    btn: 'a-vxn', index: 12.5, title: 'Нейросети и зоны', see: 'zones',
    icon: svg('<circle cx="5" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="12" cy="12" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M6.5 7.3l4 3.4M6.5 16.7l4-3.4M13.5 10.7l4-3.4M13.5 13.3l4 3.4"/>'),
    reset: ['zn', 'znStr', 'znDbg', 'nnFire', 'nnBlik', 'nnText', 'nnFace', 'nnUL', 'nnBig', 'zb', 'zbStr'],
    lit: () => S.on && ['zn', 'zb', 'nnFire', 'nnText', 'nnFace'].some((k) => S[k]),
    build: () => `${headHtml('Нейросети и зоны')}
      <div class="vx-note">Почти не видно, нагрузка заметная.</div>
      <div class="vx-body">
        ${sect('nets', 'Зоны', `
          ${sw('zn', 'Резкость по зонам')}${slider('znStr', 'Сила', { dep: 'zn', step: 5 })}
          ${sw('zb', 'Задний план')}${slider('zbStr', 'Сила', { dep: 'zb', step: 5 })}`, { open: true })}
        ${sect('nets', 'Нейросети', `
          ${sw('nnFire', 'Нейросеть на огне')}${sw('nnBlik', 'Нейросеть на бликах', { dep: 'nnFire' })}
          ${sw('nnText', 'Нейросеть на тексте')}
          ${sw('nnFace', 'Нейросеть на лицах')}
          ${sw('nnUL', 'Мощная сеть')}
          ${sw('nnBig', 'До 30% кадра')}`)}
        ${sect('nets', 'Для проверки', seg('znDbg', '', [[0, 'Выкл'], [1, 'Зоны'], [2, 'Разница ×8']]))}
      </div>
      ${footHtml()}`,
    sync(pop) { pop.querySelector('.vx-body').classList.toggle('vx-off', !S.on); },
    tick(pop) {
      let out = stateLines() || [];
      if (S.nums && st && S.on) out = out.concat(znStatLines());
      else if (st && S.on && st.eased.some((x) => x === 'nn' || x === 'nnUL')) out = ['Компьютер не успевает, нейросети временно упрощены'];
      setStat(pop, out, lastError);
    },
  };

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
    // кнопка в ряду управления: у Uniplayer через addButton (правый ряд Artplayer), у родного плеера перед «Настройки»;
    // false = ряда ещё нет
    addButton(h, btn, name, index) {
      if (h.up) {
        try { if (h.up.art && h.up.art.controls[name]) h.up.art.controls.remove(name); } catch (e) { /* ignore *∕ }
        btn.classList.add('up-btn');
        h.up.addButton({ name, index, html: btn });
        return btn.isConnected;   // addButton отдаёт не элемент, а компонент Artplayer: проверяем по самой кнопке
      }
      const row = h.root.querySelector('.player-controls-row');
      if (!row) return false;
      row.insertBefore(btn, row.querySelector('.btn-settings') || null);
      return true;
    },
    dropButton(h, name) {
      try { if (h && h.up && h.up.art && h.up.art.controls[name]) h.up.art.controls.remove(name); } catch (e) { /* ignore *∕ }
    },
    // панель внутри Uniplayer: события не доходят до плеера (клик не ставит паузу), колесо не меняет громкость (.up-ext)
    isolate(pop) {
      pop.classList.add('up-ext');
      for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart']) pop.addEventListener(ev, (e) => e.stopPropagation());
    },
  };

  // щелчок мимо панели и кнопок закрывает её
  LIFE.listen(document, 'pointerdown', (e) => {
    if (!openId || !POP[openId]) return;
    if (POP[openId].contains(e.target) || Object.values(BTN).some((b) => b.contains(e.target))) return;
    openPanel(null);
  }, true);

  function toast(text, ms = 1200) {
    if (!ui) return;
    let t = ui.player.querySelector('.vx-toast');
    if (!t) { t = document.createElement('div'); t.className = 'vx-toast'; ui.player.appendChild(t); }
    t.textContent = text;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.remove(), ms);
  }

  LIFE.listen(window, 'keydown', (e) => {
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.code === 'Escape' && openId) { openPanel(null); return; }
    if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    const g = { KeyH: 'hdr', KeyB: 'hfx', KeyM: 'smooth' }[e.code];
    if (g && !groupOn(g)) return;
    if (e.code === 'KeyE') { set('on', !S.on); toast(S.on ? 'Улучшение: вкл' : 'Улучшение: выкл'); }
    else if (e.code === 'KeyC') { set('split', !S.split); toast(S.split ? (S.hdr && hdrWant() && S.hdrSplit ? 'Шторка: слева без HDR' : 'Шторка: слева оригинал') : 'Шторка выключена'); }
    else if (e.code === 'KeyH') {
      if (!hdrAvail()) { toast('HDR: экран без HDR'); }
      else { set('hdr', !S.hdr); toast(S.hdr ? 'HDR: вкл' : 'HDR: выкл'); }
    }
    else if (e.code === 'KeyB') { if (!e.repeat) markNow(); }
    else if (e.code === 'KeyM') { if (e.repeat) return; frcSet('frc', S.frc > 0 ? 0 : (S.frcLast || 2)); toast(S.frc > 0 ? 'Плавность: ' + FRC_NAMES[Math.min(S.frc, FRC_MAX)] : 'Плавность: выкл'); }
    else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  // ======================================================================
  // Поиск плеера
  // ======================================================================
  let failT = -1e9;      // WebGPU нет или не собрался: спрашиваем снова не каждую секунду
  function tick() {
    const h = HOST.find();
    if (!h) { if (st && !st.video.isConnected) detach(); return; }
    mountPanels(h);
    if (hiddenNow.length && ui) { toast(`Спрятано: ${hiddenNow.join(", ")}. Вернуть: настройки «Картинки» → «Кнопки в плеере»`, 8000); hiddenNow = []; }
    const v = h.video;
    if (v && attaching !== v && (!st || st.video !== v) && performance.now() - failT > 30000) {
      lastError = '';
      attach(v).catch((e) => { failT = performance.now(); fail(e); });
    }
  }
  groupSync();
  tick();
  LIFE.setInterval(() => { tick(); syncPageFilter(); frcSecond(); easeTell(); }, 1000);
  LIFE.setInterval(panelTick, 500);

  GM_addValueChangeListener('settings3', (_k, _o, v) => {
    if (!v) return;
    muteSave = true;
    try {
      for (const k in DEFAULTS) {
        if (!(k in v) || typeof v[k] !== typeof DEFAULTS[k] || RAW[k] === v[k] || /Open$|^more$|^hdrV$|^gV$/.test(k)) continue;
        (/^(frc|rf|tl)/.test(k) ? frcSet : /^(zn|nn|zb)/.test(k) ? znSet : set)(k, v[k]);
      }
    } finally { muteSave = false; }
  });
  try { UW.__uniplayer.journal.probe('картинка', easeJournal); } catch (e) { /* старый Плеер без журнала *∕ }
  function publish() { ownBridge('__vxPanel', { addSection: frcAddSection, sync: () => frcSyncUi() }); ownBridge('__vxML', ML); }
  LIFE.hook({
    off() {
      frcPublish(0);
      detach();
      groupsOff();
      dropPanels(HOST.find());
      unwatchSize();
      for (const k of ['__vxPanel', '__vxML', '__vxFrc']) delete window[k];
    },
    on() { publish(); groupSync(); tick(); },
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
let LIFE = null;
rikiAddon(R, { api: 1, key: 'on', buttons: [['btn.vx', '.art-control-a-vx']], run(life) { LIFE = life; run('vx'); } });

*/};
  const text = (f) => { const t = f.toString(); return t.slice(t.indexOf('/*') + 2, t.lastIndexOf('*/')).replaceAll('*\u2215', '*/'); };
  const go = function () {
  let f;
  try { f = new Function("GM_getValue", "GM_setValue", "GM_listValues", "GM_deleteValue", "GM_addValueChangeListener", "GM_registerMenuCommand", "GM_openInTab", "PAGE_CODE", text(CODE)); } catch (e) { console.error('[Плеер: картинка] не запустился:', e); return; }
  f(typeof GM_getValue === 'function' ? GM_getValue : undefined, typeof GM_setValue === 'function' ? GM_setValue : undefined, typeof GM_listValues === 'function' ? GM_listValues : undefined, typeof GM_deleteValue === 'function' ? GM_deleteValue : undefined, typeof GM_addValueChangeListener === 'function' ? GM_addValueChangeListener : undefined, typeof GM_registerMenuCommand === 'function' ? GM_registerMenuCommand : undefined, typeof GM_openInTab === 'function' ? GM_openInTab : undefined, text(PAGE));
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
