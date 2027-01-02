// ==UserScript==
// @name         Плеер: звук
// @namespace    riki.player.sound
// @version      1.5.2
// @description  Дополнение к Плееру: ровная громкость (ночной режим), разборчивая речь, тихий режим, объём и бас, отдельно для наушников и телевизора. ⌥X звук вкл/выкл, ⌥N ровная громкость. После установки один раз откройте настройки: https://example.com/RikiLucy7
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
// @updateURL    https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/player-sound.user.js
// @downloadURL  https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/player-sound.user.js
// ==/UserScript==

/*
 * Плеер: звук: собрано tools/build-player-sound.py из kinopub-audio 0.3.1; не править руками. Без «Плеера» ничего не делает.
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
const mine = (k) => value(def.id + '/' + k);
  R.set = (key, v) => {
    const id = full(key); if (!own[id]) return;
    const items = { [id]: { v, t: stamp(id) } };
    for (const [k, x] of Object.entries(alsoSets(own[id], v, mine))) items[def.id + '/' + k] = { v: x, t: stamp(def.id + '/' + k) };
    merge(items);
  };
  R.describe = describe;
  // У раздела с page строки ложатся на свою страницу окна (заголовки разделов внутри неё). Старый Плеер страниц не знает: у него
  // повседневные пункты = main (не больше шести), остальное под «Ещё» под заголовками разделов. Выключатель 'on' не отдаётся: выключенный
  // доп на сайте не запускается, и включить его из окна было бы нечем. Пункт с hidden только хранится.
  function describe() {
    const rows = [], seeable = [];
    let main = 0;
    const row = (it, id, more, sec, b) => {
      const v = shownValue(it, value(id), mine), page = sec.page;
      const hint = it.hint && (page ? it.hint : !more ? it.hint.split(/(?<=\.)\s/)[0] : undefined);
      rows.push({
        key: id.slice(def.id.length + 1), label: it.label, value: v, fallback: it.def, changed: !same(v, it.def), more, group: sec.title, page, order: rows.length, hint,
        options: it.options && listed(it).map((o) => ({ value: o[0], label: o[1] })),
        min: it.min, max: it.max, step: it.step, unit: it.unit, div: it.div, color: it.type === 'color' || undefined, picture: def.picture, disabled: b ? b.text : undefined,
      });
    };
    for (const s of def.sections || []) {
      if (s.use && value(def.id + '/' + s.use[0]) !== s.use[1]) continue;   // раздел не того профиля
      // для проверки, и разделы выключенной группы («Дополнительные возможности»): в плеере их не видно вовсе
      if (s.quiet || blocked(def.id, def, s, {}, ownLook, () => true, 0)) continue;
      for (const it of s.items) {
        if (it.see) seeable.push([it.see === true ? it.key : it.see, it.label]);
        if (it.key === 'on' || it.hidden || !['bool', 'choice', 'range', 'color', 'checks'].includes(it.type)) continue;
        const id = def.id + '/' + it.key, b = ownBlocked(id);
        if (b && b.hide) continue;
        const more = !(it.main && main < 6);
        if (!more) main++;
        row(it, id, more, s, b);
      }
    }
    if ((def.sections || []).some((s) => s.page)) return rows;   // страницы идут в порядке разделов; список скрытого там слишком длинный, он на странице настроек
    if (seeable.length) row({ type: 'list', def: [], label: 'Что убрать из панели', options: seeable }, def.id + '/hide', true, { title: 'Панель' });
    return rows.sort((a, b) => a.more - b.more);
  }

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
const R = rikiInit(Object.assign({ name: "Плеер: звук", version: "1.5.2" }, {
    id: 'player-sound', icon: 'M2 10v4M6 6v12M10 3v18M14 8v8M18 5v14M22 10v4', order: 5.1, when: { script: 'player', name: 'Плеер', api: 2, why: 'Нужен «Плеер»' },
    shared: [{ key: 'kinopub.hosts', group: 'Адреса сайтов', type: 'hosts', def: [], label: 'Свой адрес Kinopub', placeholder: 'адрес из строки браузера',
      hint: 'Скрипты Kinopub работают только на этих адресах. Первый в списке используется для ссылок с Кинопоиска.' },
    { key: 'kinopub.skip', group: 'Адреса сайтов', type: 'hosts', def: [], label: 'Где вы ответили «Не здесь»', move: 'kinopub.hosts', moveLabel: 'Включить',
      hint: '«Включить» переносит адрес в список выше. «Убрать»: скрипты снова спросят на этом сайте.' }, { key: 'native.pages', group: 'Плеер', type: 'list', def: [], label: 'Страницы, где оставить плеер сайта', placeholder: 'адрес страницы без https://',
      hint: 'На этих страницах Плеер не включается. Чтобы добавить страницу, откройте на ней меню Violentmonkey и нажмите «Настройки».' }],
    sections: [
      { id: 'main', title: 'Звук', items: [
        { key: 'on', type: 'bool', def: true, live: true, label: 'Включён', hint: 'Выключено: кнопка и обработка исчезают целиком. Сравнить с оригиналом на ходу: ⌥X в плеере.' },
        { key: "master", gm: 'audio1', path: "master", live: true, needs: 'on', label: "Улучшать звук", def: true, type: "bool", main: true, hint: "Быстро сравнить с исходным: ⌥X" },
        { key: "mode", gm: 'audio1', path: "mode", live: true, needs: 'on', label: "Где слушаете", def: "hp", type: "choice", see: true, main: true, options: [["hp", "Наушники"], ["tv", "Телевизор"]] },
      ] },
      { id: 'hp', title: "Настройки для наушников", use: ['mode', 'hp'], items: [
        { key: "hp.lift", gm: 'audio1', path: "hp.lift", live: true, needs: 'on', label: "Громче", def: 0, type: "range", min: 0, max: 12, unit: " дБ", see: "lift", main: true, hint: "0: как в фильме. 12: намного громче. Поднимает громкость всего фильма. Самые громкие удары прижимаются, чтобы звук не хрипел" },
        { key: "hp.night.on", gm: 'audio1', path: "hp.night.on", live: true, needs: 'on', label: "Ровная громкость (ночной режим)", def: true, type: "bool", see: "night", main: true, hint: "Громкое тише, а при силе от 40 и тихое громче. Тембр не меняется" },
        { key: "hp.night.str", gm: 'audio1', path: "hp.night.str", live: true, needs: 'hp.night.on', label: "Ровная громкость (ночной режим): сила", def: 55, type: "range", min: 0, max: 100, unit: "%", see: "night.str", hint: "0: почти как в фильме. 100: почти всё одной громкости. Насколько сглаживать разницу между тихим и громким. При малой силе только прижимает громкое, тихое поднимает примерно с 40. Не слышно разговоров или орут взрывы: прибавьте. Звук стал плоским: убавьте" },
        { key: "hp.night.scream", gm: 'audio1', path: "hp.night.scream", live: true, needs: 'hp.night.on', label: "Смягчать резкие всплески", def: true, type: "bool", see: "night.scream" },
        { key: "hp.speech.on", gm: 'audio1', path: "hp.speech.on", live: true, needs: 'on', label: "Разборчивая речь", def: false, type: "bool", see: "speech", main: true, hint: "Голоса громче и чётче" },
        { key: "hp.speech.lvl", gm: 'audio1', path: "hp.speech.lvl", live: true, needs: 'hp.speech.on', label: "Разборчивая речь: сила", def: 50, type: "range", min: 0, max: 100, unit: "%", see: "speech.lvl", hint: "0: как в фильме. 100: голос далеко впереди. Голоса громче и чётче, а то, что звучит по бокам, и гул тише. Стало резко или слишком громко: убавьте" },
        { key: "hp.ess.on", gm: 'audio1', path: "hp.ess.on", live: true, needs: 'on', label: "Мягкие «с» и «ш»", def: false, type: "bool", see: "ess", hint: "Прижимает свистящие «с» и «ш»" },
        { key: "hp.ess.str", gm: 'audio1', path: "hp.ess.str", live: true, needs: 'hp.ess.on', label: "Мягкие «с» и «ш»: сила", def: 50, type: "range", min: 0, max: 100, unit: "%", see: "ess.str", hint: "0: чуть мягче. 100: свиста почти нет. Насколько прижимать свист, когда он громче самого голоса. Остальной звук не меняется. Голос стал шепелявым: убавьте" },
        { key: "hp.quiet.on", gm: 'audio1', path: "hp.quiet.on", live: true, needs: 'on', label: "Тихий режим", def: false, type: "bool", see: "quiet", hint: "Басы и верха слышны на малой громкости" },
        { key: "hp.quiet.str", gm: 'audio1', path: "hp.quiet.str", live: true, needs: 'hp.quiet.on', label: "Тихий режим: сила", def: 100, type: "range", min: 0, max: 100, unit: "%", see: "quiet.str", hint: "0: как в фильме. 100: больше баса и верхов. Работает, только когда громкость плеера ниже 80%: на малой громкости басы и верха слышны хуже" },
        { key: "hp.space.on", gm: 'audio1', path: "hp.space.on", live: true, needs: 'on', label: "Звук как из колонок", def: false, type: "bool", see: "space", hint: "Левое и правое не так резко разделены" },
        { key: "hp.space.str", gm: 'audio1', path: "hp.space.str", live: true, needs: 'hp.space.on', label: "Звук как из колонок: сила", def: 50, type: "range", min: 0, max: 100, unit: "%", see: "space.str", hint: "0: слабое смешивание. 100: сильное смешивание. Подмешивает каналы друг к другу, как бывает при колонках: левое и правое не так резко разделены" },
        { key: "hp.bass.on", gm: 'audio1', path: "hp.bass.on", live: true, needs: 'on', label: "Бас для слабых динамиков", def: false, type: "bool", see: "bass", hint: "Больше баса на маленьких динамиках" },
        { key: "hp.bass.str", gm: 'audio1', path: "hp.bass.str", live: true, needs: 'hp.bass.on', label: "Бас для слабых динамиков: сила", def: 50, type: "range", min: 0, max: 100, unit: "%", see: "bass.str", hint: "0: как в фильме. 100: баса заметно больше. Добавляет призвуки, с которыми маленькие динамики звучат басовитее" },
      ] },
      { id: 'tv', title: "Настройки для телевизора", use: ['mode', 'tv'], items: [
        { key: "tv.lift", gm: 'audio1', path: "tv.lift", live: true, needs: 'on', label: "Громче", def: 0, type: "range", min: 0, max: 12, unit: " дБ", see: "lift", main: true, hint: "0: как в фильме. 12: намного громче. Поднимает громкость всего фильма. Самые громкие удары прижимаются, чтобы звук не хрипел" },
        { key: "tv.night.on", gm: 'audio1', path: "tv.night.on", live: true, needs: 'on', label: "Ровная громкость (ночной режим)", def: true, type: "bool", see: "night", main: true, hint: "Громкое тише, а при силе от 40 и тихое громче. Тембр не меняется" },
        { key: "tv.night.str", gm: 'audio1', path: "tv.night.str", live: true, needs: 'tv.night.on', label: "Ровная громкость (ночной режим): сила", def: 62, type: "range", min: 0, max: 100, unit: "%", see: "night.str", hint: "0: почти как в фильме. 100: почти всё одной громкости. Насколько сглаживать разницу между тихим и громким. При малой силе только прижимает громкое, тихое поднимает примерно с 40. Не слышно разговоров или орут взрывы: прибавьте. Звук стал плоским: убавьте" },
        { key: "tv.night.scream", gm: 'audio1', path: "tv.night.scream", live: true, needs: 'tv.night.on', label: "Смягчать резкие всплески", def: true, type: "bool", see: "night.scream" },
        { key: "tv.speech.on", gm: 'audio1', path: "tv.speech.on", live: true, needs: 'on', label: "Разборчивая речь", def: false, type: "bool", see: "speech", main: true, hint: "Голоса громче и чётче" },
        { key: "tv.speech.lvl", gm: 'audio1', path: "tv.speech.lvl", live: true, needs: 'tv.speech.on', label: "Разборчивая речь: сила", def: 50, type: "range", min: 0, max: 100, unit: "%", see: "speech.lvl", hint: "0: как в фильме. 100: голос далеко впереди. Голоса громче и чётче, а то, что звучит по бокам, и гул тише. Стало резко или слишком громко: убавьте" },
        { key: "tv.ess.on", gm: 'audio1', path: "tv.ess.on", live: true, needs: 'on', label: "Мягкие «с» и «ш»", def: false, type: "bool", see: "ess", hint: "Прижимает свистящие «с» и «ш»" },
        { key: "tv.ess.str", gm: 'audio1', path: "tv.ess.str", live: true, needs: 'tv.ess.on', label: "Мягкие «с» и «ш»: сила", def: 50, type: "range", min: 0, max: 100, unit: "%", see: "ess.str", hint: "0: чуть мягче. 100: свиста почти нет. Насколько прижимать свист, когда он громче самого голоса. Остальной звук не меняется. Голос стал шепелявым: убавьте" },
        { key: "tv.quiet.on", gm: 'audio1', path: "tv.quiet.on", live: true, needs: 'on', label: "Тихий режим", def: false, type: "bool", see: "quiet", hint: "Басы и верха слышны на малой громкости" },
        { key: "tv.quiet.str", gm: 'audio1', path: "tv.quiet.str", live: true, needs: 'tv.quiet.on', label: "Тихий режим: сила", def: 100, type: "range", min: 0, max: 100, unit: "%", see: "quiet.str", hint: "0: как в фильме. 100: больше баса и верхов. Работает, только когда громкость плеера ниже 80%: на малой громкости басы и верха слышны хуже" },
        { key: "tv.space.on", gm: 'audio1', path: "tv.space.on", live: true, needs: 'on', label: "Шире звучание", def: false, type: "bool", see: "space", hint: "Стерео шире" },
        { key: "tv.space.str", gm: 'audio1', path: "tv.space.str", live: true, needs: 'tv.space.on', label: "Шире звучание: сила", def: 50, type: "range", min: 0, max: 100, unit: "%", see: "space.str", hint: "0: как в фильме. 100: стерео заметно шире. Раздвигает стерео: то, что звучит по бокам, громче" },
        { key: "tv.bass.on", gm: 'audio1', path: "tv.bass.on", live: true, needs: 'on', label: "Бас для слабых динамиков", def: false, type: "bool", see: "bass", hint: "Больше баса на маленьких динамиках" },
        { key: "tv.bass.str", gm: 'audio1', path: "tv.bass.str", live: true, needs: 'tv.bass.on', label: "Бас для слабых динамиков: сила", def: 50, type: "range", min: 0, max: 100, unit: "%", see: "bass.str", hint: "0: как в фильме. 100: баса заметно больше. Добавляет призвуки, с которыми маленькие динамики звучат басовитее" },
      ] },
      { id: 'panel', title: 'Кнопка и строки в плеере', fold: true, items: [
        { key: 'btn', type: 'bool', def: true, live: true, needs: 'on', label: 'Строка в меню «Улучшения»' },
        { key: 'hold', type: 'view', see: true, label: 'Кнопка «Удерживать: слушать оригинал»' },
        { key: 'keys', type: 'view', see: true, label: 'Подсказка с клавишами' },
        { key: 'stat', type: 'view', see: true, label: 'Индикатор и строка состояния' },
        { key: 'reset', type: 'view', see: true, label: 'Кнопка «Сбросить этот профиль»' },
      ] },
    ],
  }));
for (const [k, was, now] of [['hp.night.str', 35, 55], ['hp.speech.on', true, false], ['tv.speech.on', true, false], ['hp.quiet.on', true, false], ['tv.quiet.on', true, false], ['hp.space.on', true, false]]) {
  const id = 'player-sound/' + k, x = R._.doc.items[id];
  if (x && x.t === 1 && x.v === was) R._.merge({ [id]: { v: now, t: 2 } });
}
// 1.5.2: у «Разборчивой речи» шкала вдвое длиннее (speech.str → speech.lvl): прежние 100 = нынешние 50. Переводим один раз
// 1.5.2: «Ровная громкость» больше не делает тише, а раньше при силе от 75 заметно прибавляла на убавленном плеере: таким один раз
// ставим «Громче» 6. Значение пишем всегда, чтобы перенос не повторился
const a = R.rawGet('audio1') || {};
let moved = false;
for (const p of ['hp', 'tv']) {
  const x = a[p] = a[p] || {}, sp = x.speech;
  if (sp && typeof sp.str === 'number' && sp.lvl === undefined) { sp.lvl = Math.round(sp.str / 2); moved = true; }
  if (x.lift === undefined) { x.lift = x.night && x.night.str >= 75 ? 6 : 0; moved = true; }
}
if (moved) R.rawSet('audio1', a);
R.menu();
if (R.off) return;   // выключен на странице настроек: дальше ни стилей, ни слушателей, ни запросов
if (R.page) return;
// ======================================================================================================================
// МОСТ: модули, которым нужен мир страницы (плееры, перехват функций сайта), работают в нём БЕЗ функций GM.
// Скрипт стоит в мире расширения (@inject-into content): там проверка адреса, настройки и хранилище, страница туда не дотягивается.
// В мир страницы уходит inline-<script> с кодом модулей и снимком их собственных настроек (rikiPage в page.js). Обратно по событиям
// DOM (detail = строка JSON) приходят только такие просьбы:
//   { set: ключ, v }   записать родной ключ модуля: только из списка keys (точное имя или «начало*»), не больше 1 МБ
//   { del: ключ }      удалить такой же ключ
//   { lib: имя }       текст библиотеки из @resource, объявленной этим скриптом
//   { describe: 1 }    свои пункты для окна настроек плеера (src/shared/settings/describe.js)
//   { opt: ключ, v }   изменить один из них, как на странице настроек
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
    else if (m.describe) send({ rows: R.describe() });
    else if (typeof m.opt === 'string') { if (ids.includes(m.opt) && e.detail.length < 1e5) R.set(m.opt, m.v); }
    else if (typeof m.menu === 'string') {
      if (!Object.hasOwn(o.menu || {}, m.menu) || shown.has(m.menu) || typeof GM_registerMenuCommand !== 'function') return;
      shown.add(m.menu); GM_registerMenuCommand(o.menu[m.menu], () => send({ cmd: m.menu }));
    } else if ('set' in m) { if (allowed(m.set) && m.v !== undefined && e.detail.length < 1e6) G.GM_setValue(m.set, m.v); }
    else if ('del' in m) { if (allowed(m.del)) G.GM_deleteValue(m.del); }
  });
  // изменение со страницы настроек в этой же вкладке: модулям нужен и родной ключ (повтор своей записи страница отбрасывает)
  const native = (k) => { const it = R._.own[R.id + '/' + k]; if (it && it.gm && allowed(it.gm)) send({ gm: it.gm, v: G.GM_getValue(it.gm) }); };
  for (const k of ids) R.on(k, (v) => { send({ on: k, v, vals: vals() }); native(k); });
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
R.whenOn(() => rikiBridge(R, PAGE_CODE, {"keys": ["audio1"], "libs": [], "reload": true}));

*/};
  const PAGE = function () {/*
// Сторона страницы (см. bridge.js): тот же R, что у модулей в мире расширения, но поверх снимка настроек и моста. Функций GM здесь нет.
const unsafeWindow = window;
function rikiPage(BOOT) {
  'use strict';
  const D = document, clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));
  const G = BOOT.gm, subs = {}, hooks = {}, libs = {};
  const any = new Set();   // окно настроек: любое изменение своих пунктов
  let vals = BOOT.vals, rows = [];
  const ask = (m) => D.dispatchEvent(new CustomEvent(BOOT.ch + 'c', { detail: JSON.stringify(m) }));
  const each = (l, f) => { for (const x of l || []) { try { f(x); } catch (e) { console.error('[' + BOOT.id + ']', e); } } };
  D.addEventListener(BOOT.ch + 'p', (e) => {
    const m = JSON.parse(e.detail);
    if ('lib' in m) libs[m.lib] = m.text;
    else if ('rows' in m) rows = m.rows;
    else if ('cmd' in m) each(subs['cmd:' + m.cmd], (f) => f());
    else if ('on' in m) { vals = m.vals; each(subs[m.on], (f) => f(m.v)); each(any, (f) => f()); }
    else if ('gm' in m) { const old = G[m.gm]; if (JSON.stringify(old) === JSON.stringify(m.v)) return; if (m.v === undefined) delete G[m.gm]; else G[m.gm] = m.v; each(hooks[m.gm], (f) => f(old, clone(m.v), true)); }
  });
  ask({ hi: 1 });
  const here = (path) => location.hostname.replace(/^www\./, '') + (path || location.pathname).replace(/\/+$/, '');
  return {
    id: BOOT.id, version: BOOT.version, url: BOOT.url, page: false, settings: false,
    val: (k) => clone(vals[k]),
    on(k, f, now) { (subs[k] = subs[k] || []).push(f); if (now) f(clone(vals[k])); },
    // мост отвечает сразу, внутри того же события
    describe() { ask({ describe: 1 }); return rows; },
    set: (k, v) => ask({ opt: k, v }),
    watch(f) { any.add(f); return () => any.delete(f); },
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
// ИНТЕРФЕЙС ПЛЕЕРА. window.__uniplayer (мост нового плеера, включается в src/player/host/; в сборке «Плеер» свойство нельзя подменить):
//   contract: { v, min }     версия интерфейса; Плеер понимает допы с номером от min до v. Меняется что-то несовместимо: v и min растут
//   claimed, ready           страница занята плеером; плеер собран
//   video, root, media       один <video> на страницу, смена серии меняет только источник
//   addButton({ name, index, html, toggle })          строка в меню «Улучшения»: html = готовый элемент допа (название из его
//                            aria-label, подсказка из title, щелчок по строке жмёт его), toggle() = выключатель, положение
//                            рисуется по классу is-on / on самого элемента. Убрать: html.remove()
//   on(имя, f) / события window 'uniplayer:<имя>'     ready, source, fullscreen, audio, quality, subtitle, destroy
//   addPrompt({ label, button, ms, run })             пилюля Плеера с убывающей полоской, как «Вернуться к»; вернёт, чем убрать, или
//                            null. У старого Плеера члена нет: проверять и говорить своей подписью
//   addTimbre(f)             f(поправка | null): 4 фильтра «Исправить глухую озвучку»; вносит их доп, пока обрабатывает звук.
//                            Вернёт, чем отказаться. У старого Плеера члена нет
//   journal                  журнал просадок: add(кто, что, {числа, короткие строки}), probe(кто, f); без адресов и названий
//   CSS на root: переменные темы --up-* (--up-accent, --up-on-accent, --up-over-video, --up-over-video-text) и --up-ui (масштаб)
//   класс up-ext на панели допа: клики и колесо над ней плеер не трогает
// Функции GM и настройки через этот интерфейс не передаются.
//
// rikiAddon(R, { api, title, icon, parts, key, buttons, run(LIFE) })
//   api      номер интерфейса, под который написан доп
//   key      настройка-выключатель (живая)
//   parts    чужие части внутри допа, { name, url, author, licence, use? }: встают в «О плеере»; use (что делает) есть только у нейросетей
//   icon     имя значка (design/icons.js): тот же, что у строки допа в «Улучшениях», встаёт в список разделов окна
//   title    раздел в окне настроек плеера: пункты берутся из описания настроек (R.describe); старый Плеер окна не имеет
//   buttons  [[ключ настройки, селектор внутри .up-root]]: спрятать кнопку (строка меню: .up-row-<name>), не выключая доп
//   run      запускается один раз, когда плеер готов (раньше или позже допа, порядок загрузки любой). Всё, что держит доп живым, он берёт
//            из LIFE: LIFE.listen(цель, событие, f, опции), LIFE.setInterval / clearInterval, LIFE.MutationObserver, LIFE.addStyle. Выключение снимает
//            их все и зовёт off() из LIFE.hook({ off, on }); включение ставит обратно и зовёт on(). Фильм при этом не останавливается.
//
// SEE.watch(pop, раздел): «показывать в плеере». Зовётся в конце сборки панели допа; раздел = куда вести на странице настроек, если у
// Плеера нет своего окна настроек.
//   data-see="ключ родитель…"  пункт панели. Скрыт, если скрыт он сам или любой родитель (без выключателя его ползунок не нужен).
//                              Ключ = поле see пункта в описании настроек
//   data-see-box               группа: исчезает, когда в ней не осталось видимых пунктов
//   Верхнюю строку с выключателем допа не помечать: она видна всегда. Скрытие только в CSS: значения и работа допа не меняются.
//   Список скрытого = настройка 'hide' (её добавляет src/shared/settings/), меняется на ходу.
// ======================================================================================================================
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
    // веер цветных плашек
    extra: rkLine('M10 17.5V5A2.5 2.5 0 0 0 7.5 2.5H5A2.5 2.5 0 0 0 2.5 5v12.5a3.75 3.75 0 0 0 7.5 0zM10 8l2.7-2.7a2.5 2.5 0 0 1 3.5 0l1.8 1.8a2.5 2.5 0 0 1 0 3.5L9 19.6')
      + rkFill('M15.2 13.8H19a2.5 2.5 0 0 1 2.5 2.5v2.45a2.5 2.5 0 0 1-2.5 2.5H8.4z') + '<circle fill="currentColor" stroke="none" cx="6.25" cy="17.5" r="1.3"/>',
    fine: rkLine('M5 3v9M5 17v4M12 3v3M12 11v10M19 3v11M19 19v2') + rkDot(5, 14.5, 2.5) + rkDot(12, 8.5, 2.5) + rkDot(19, 16.5, 2.5),
    hdr: rkDot(12, 12, 4.2) + rkLine('M12 2v2.5M12 19.5V22M2 12h2.5M19.5 12H22M4.9 4.9l1.8 1.8M17.3 17.3l1.8 1.8M4.9 19.1l1.8-1.8M17.3 6.7l1.8-1.8'),
    hfx: rkLine('M1.5 12h21M18 5.5l1-1M5 19.5l1-1M18 18.5l1 1M5 4.5l1 1') + rkFill('M12 4.5l1.7 5.8L17.5 12l-3.8 1.7L12 19.5l-1.7-5.8L6.5 12l3.8-1.7z'),
    smooth: rkDot(16, 12, 5.5) + rkLine('M2 12h5M4.5 7.5h5M4.5 16.5h5'),
    anime: rkLine('M2.5 4.5c5 1.6 14 1.6 19 0M5 10.5h14M7.5 6v15M16.5 6v15M12 6v4.5'),
    frame: rkBox(2.5, 4, 19, 16, 2.5) + '<path fill="currentColor" stroke="none" d="M2.5 9V6.5A2.5 2.5 0 0 1 5 4h14a2.5 2.5 0 0 1 2.5 2.5V9zM2.5 15v2.5A2.5 2.5 0 0 0 5 20h14a2.5 2.5 0 0 0 2.5-2.5V15z"/>',
    bolt: rkFill('M13.5 2L4.5 13.5H11L9.5 22l10-12.5H13z'),
    skip: rkLine('M3 13.5a9 9 0 0 1 17.5-2.5M21 5.5V11h-5.5') + rkDot(12, 17, 2.5),
    away: rkBox(2.5, 4, 19, 16, 2.5) + '<path stroke-width="2.6" d="M9.7 9.3v5.4M14.3 9.3v5.4"/>',
    // ---------- общие ----------
    check: rkLine('M4.5 12.5l5 5 10-11'), left: rkLine('M15 5l-7 7 7 7'), right: rkLine('M9 5l7 7-7 7'),
    eye: rkLine('M2 12s3.6-6.5 10-6.5S22 12 22 12s-3.6 6.5-10 6.5S2 12 2 12z') + rkDot(12, 12, 3),
  };
  const rkIcon = (name, line = 1.75, size = 24) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${line}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${RK_ICON[name]}</svg>`;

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
      more.addEventListener('click', (e) => { const u = window.__uniplayer; if (u && u.openSettings && u.openSettings(R.id)) e.preventDefault(); });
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
    setInterval(f, ms) { let id = 0; const x = { on() { id = setInterval0(f, ms); }, off() { clear0(id); } }; add(x); return x; },
    clearInterval(x) { const i = all.indexOf(x); if (i >= 0) { all.splice(i, 1); x.off(); } },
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
  let life = null, told = false, handed = false;
  const player = () => { const u = window.__uniplayer; return u && u.claimed && u.ready && u.contract ? u : null; };
  const fits = (u) => {
    const c = u.contract; if (o.api >= c.min && o.api <= c.v) return true;
    if (!told) { told = true; console.warn('[' + R.id + '] нужна другая версия: у Плеера интерфейс ' + c.min + '–' + c.v + ', у допа ' + o.api + '. Обновите оба: ' + R.url); }
    return false;
  };
  function sync() {
    const u = player();
    if (u && u.addons) u.addons[R.id] = R.version;             // старый Плеер версий не показывает
    const ok = !!u && fits(u);
    if (ok && !handed && u.addSettings) {
      handed = true;
      const icon = document.createElement('i');
      icon.innerHTML = rkIcon(o.icon);
      u.addSettings({ id: R.id, icon: icon.firstChild, parts: o.parts, title: () => o.title, rows: () => R.describe(), set: (k, v) => R.set(k, v), watch: (f) => R.watch(f) });
    }
    const want = ok && R.val(o.key);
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
  window.addEventListener('uniplayer:destroy', () => { handed = false; later(); });   // у нового плеера своё окно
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

// ---------------------------------------------------------------------- модуль: audio
MODULES.audio = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';
  const ownBridge = (k, v) => { Object.defineProperty(window, k, { configurable: true, enumerable: true, get: () => v, set() { /* старый отдельный скрипт *∕ } }); };
  function cleanSource(W, ctx, video) {
    const own = Object.getPrototypeOf(ctx).constructor.prototype.createMediaElementSource;
    if (/\[native code\]/.test(Function.prototype.toString.call(own))) return own.call(ctx, video);
    const f = document.createElement('iframe'); f.style.display = 'none'; (document.body || document.documentElement).appendChild(f);
    try { return f.contentWindow.AudioContext.prototype.createMediaElementSource.call(ctx, video); } finally { f.remove(); }
  }

  // Окно страницы. С @grant unsafeWindow это настоящий window страницы, а не песочница.
  const W = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
  const LOG = (...a) => { try { console.log('[kpa]', ...a); } catch (e) { /* консоли нет *∕ } };
  const MOD = /Mac|iPhone|iPad/.test(navigator.platform) ? '⌥' : 'Alt+';
  const OWN_DELAY_MS = (W.__KPA_TEST__ && W.__KPA_TEST__.ownDelay) || 250;   // сколько ждать страницу после начала воспроизведения
  const SLEEP_MS = 1500;                // пауза видео дольше этого: наш AudioContext засыпает (suspend), на play просыпается
  const SUB_SAMPLES = 4;                // длина отрезка пересчёта выравнивания в воркле (log10/pow раз на отрезок)
  const LOOKAHEAD_MS = 5;               // упреждение лимитера (это и есть наша добавочная задержка)

  // ======================================================================
  // Настройки: у каждого профиля свои
  // ======================================================================
  // Профиль выбирается только вручную (mode: tv | hp), по умолчанию «Наушники»; выбор сохраняется
  const DEFAULTS = {
    master: true,
    mode: 'hp',
    tv: {
      lift: 0,                          // «Громче», дБ: 0…12, пики держит лимитер
      night: { on: true, str: 62, scream: true },
      speech: { on: false, lvl: 50 },
      ess: { on: false, str: 50 },
      quiet: { on: false, str: 100 },
      space: { on: false, str: 50 },    // у ТВ это расширение стерео
      bass: { on: false, str: 50 },
    },
    hp: {
      lift: 0,
      night: { on: true, str: 55, scream: true },
      speech: { on: false, lvl: 50 },
      ess: { on: false, str: 50 },
      quiet: { on: false, str: 100 },
      space: { on: false, str: 50 },    // у наушников это кроссфид
      bass: { on: false, str: 50 },
    },
  };

  function mergeDeep(base, extra) {
    if (!extra || typeof extra !== 'object') return JSON.parse(JSON.stringify(base));
    const out = Array.isArray(base) ? [] : {};
    for (const k of Object.keys(base)) {
      const b = base[k];
      if (b && typeof b === 'object') out[k] = mergeDeep(b, extra[k]);
      else out[k] = (k in extra && (typeof extra[k] === typeof b || b === null)) ? extra[k] : b;
    }
    return out;
  }
  let S;
  try { S = mergeDeep(DEFAULTS, GM_getValue('audio1', null)); } catch (e) { S = mergeDeep(DEFAULTS, null); }
  if (S.mode !== 'tv' && S.mode !== 'hp') S.mode = 'hp';          // старое значение «auto» и мусор → Наушники
  let saveTimer = null;
  let muteSave = false;
  const save = () => { if (muteSave) return; clearTimeout(saveTimer); saveTimer = setTimeout(() => { try { GM_setValue('audio1', S); } catch (e) { /* не сохранилось, не страшно *∕ } }, 300); };

  // ======================================================================
  // Профиль: ТВ или Наушники (только вручную)
  // ======================================================================
  const activeProfile = () => (S.mode === 'tv' ? 'tv' : 'hp');
  const PNAME = { tv: 'Телевизор', hp: 'Наушники' };

  // ======================================================================
  // Параметры обработки из настроек (+ текущая громкость плеера)
  // ======================================================================
  const clamp = (x, a, b) => Math.min(b, Math.max(a, x));
  // «Как в оригинале» в Плеере просит речь громче, пока идёт отрывок: сила 0–100, 0 = не просит. Действует и при выключенной
  // обработке, но тогда только речь: остальное, что человек выключил, не включаем
  let voiceAsk = 0;
  // поправка глухой озвучки от Плеера: { filters: 4 фильтра, lift: дБ на 2,8 кГц, cut: дБ на 100 Гц } или null
  let timbre = null;
  // срез низа у речи, ослабленный на то, что поправка уже убрала на 100 Гц (срез второго порядка)
  const lowerCut = (hz, db) => 100 * Math.pow(Math.max(0, Math.pow(10, Math.max(0, 10 * Math.log10(1 + Math.pow(hz / 100, 4)) - db) / 10) - 1), 0.25);
  const OFF = { on: false, str: 0 };
  function effective(vol) {
    const prof = activeProfile();
    const P = S.master ? S[prof] : { night: OFF, speech: OFF, ess: OFF, quiet: OFF, space: OFF, bass: OFF };
    const nightOn = !!P.night.on;
    const ns = P.night.str / 100;
    const voice = Math.max(P.speech.on ? P.speech.lvl : 0, voiceAsk) / 100;     // сила речи: своя настройка или просьба Плеера
    const sp = P.space.str / 100;
    // Тихий режим: 0 дБ при громкости ≥ 0.8, максимум при 0.15 и ниже
    const t = clamp((0.8 - vol) / (0.8 - 0.15), 0, 1) * (P.quiet.str / 100);
    const volDb = 20 * Math.log10(Math.max(vol, 0.03));
    const atten = -10 + 5 * sp;       // уровень кроссфида, дБ: от −10 до −5
    const hp = 35 + 45 * voice;
    return {
      prof,
      timbre,
      lift: S.master ? P.lift : 0,
      volDb,
      night: {
        on: nightOn,
        // порог, дБ: при 62% ≈ −30. Громкость плеера стоит до цепочки, поэтому порог едет за ней: сглаживание одинаково на любой громкости
        T: -14 - 26 * ns + volDb,
        R: 1.5 + 4.17 * ns,           // степень: при 62% ≈ 4
        K: 10, att: 0.005, rel: 0.25,
        scream: nightOn && !!P.night.scream,
        scH: 18 - 8 * ns,             // запас над средней громкостью, выше которого резко гасим
      },
      // голос (середина стерео) громче целиком (gain) и ещё на 2–4 кГц (pres), бока тише (side); пики держит лимитер в конце цепочки
      // подъём 2,8 кГц и срез низа меньше на то, что уже сделала поправка озвучки
      speech: { on: voice > 0, gain: 6 * voice * voice, pres: Math.max(0, 10 * voice - (timbre ? timbre.lift : 0)), side: -10 * voice, hp: timbre ? lowerCut(hp, timbre.cut) : hp },
      // cap: насколько верх голоса может подойти к его середине, max: сильнее не прижимаем, дБ
      ess: { on: P.ess.on && P.ess.str > 0, cap: -8 - P.ess.str / 10, max: 4 + 0.08 * P.ess.str },
      quiet: { on: P.quiet.on, low: 8 * t, high: 4 * t },
      cross: { on: prof === 'hp' && P.space.on, k: Math.pow(10, atten / 20) },
      wide: { on: prof === 'tv' && P.space.on, db: 4 * sp },
      bass: { on: P.bass.on, mix: 0.7 * (P.bass.str / 100) },
    };
  }

  // ======================================================================
  // AudioWorklet: выравнивание громкости + лимитер с упреждением 5 мс + гашение скримеров; смягчение «с» и «ш»
  // ======================================================================
  const WORKLET_SRC = `
const SUB = ${SUB_SAMPLES};
const BACK_S = 60;
class KpaNight extends AudioWorkletProcessor {
  constructor() {
    super();
    const sr = sampleRate;
    const N = Math.max(16, Math.round(${LOOKAHEAD_MS} / 1000 * sr));
    this.N = N; this.C = N + 1;
    this.dL = new Float32Array(N); this.dR = new Float32Array(N);
    this.wi = 0; this.idx = 0;
    this.stH = this.mkStage(); this.stS = this.mkStage();
    this.env = 1e-9; this.gr = 0; this.mk = 0; this.lf = 0; this.ls = 1e-6;
    this.pl = Math.exp(-1 / (1.5 * sr));
    this.mkc = Math.exp(-1 / (0.05 * sr));
    this.relH = Math.exp(-1 / (0.06 * sr));
    this.relS = Math.exp(-1 / (0.35 * sr));
    this.pa = Math.exp(-1 / (0.01 * sr));
    this.cfg = { on: false, T: -30, R: 4, K: 10, lift: 0, vol: 0, att: 0.005, rel: 0.25, scOn: false, scH: 12, ceil: 0.891 };
    this.ca = Math.exp(-1 / (0.005 * sr)); this.cr = Math.exp(-1 / (0.25 * sr));
    this.mGr = 0; this.mLim = 0; this.mCnt = 0;
    // сколько громкости снимает выравнивание, дБ: столько же возвращаем. Копится с начала фильма (newFilm сбрасывает), дальше окно BACK_S
    this.pIn = 0; this.pOut = 0; this.cut = 0; this.heard = 0;
    this.N2 = 2 * N + 2; this.sil = 0; this.grT = 0; this.lin = 1;
    this.tL = new Float32Array(128); this.tR = new Float32Array(128);
    this.port.onmessage = (e) => {
      const c = this.cfg; const m = e.data || {};
      if (m.newFilm) { this.heard = 0; this.cut = 0; return; }
      for (const k in m) c[k] = m[k];
      this.ca = Math.exp(-1 / (Math.max(0.0005, c.att) * sr));
      this.cr = Math.exp(-1 / (Math.max(0.005, c.rel) * sr));
    };
  }
  // энергия до и после выравнивания без громкости плеера; тишина не в счёт. Первые секунды опираемся на обычную речь, −24 дБ
  learn(env, gr, n) {
    const c = this.cfg, p = env * Math.pow(10, -c.vol / 10);
    if (!c.on || p < 1e-5) return;
    if (!this.heard) {
      this.pIn = 0.004;
      this.pOut = this.pIn * Math.pow(10, Math.min(0, (c.T - c.vol + 24) * (1 - 1 / c.R)) / 10);
    }
    const sec = n / sampleRate, k = sec / Math.min(BACK_S, this.heard + 2);
    this.heard = Math.min(BACK_S, this.heard + sec);
    this.pIn += k * (p - this.pIn);
    this.pOut += k * (p * Math.pow(10, gr / 10) - this.pOut);
    this.cut = 10 * Math.log10(this.pIn / this.pOut);
  }
  // сглаженное «Громче» через n отсчётов, дБ: идёт вровень с добавкой mk
  liftAfter(n) { const k = Math.pow(this.mkc, n); return k * this.lf + (1 - k) * this.cfg.lift; }
  mkStage() {
    const N = this.N;
    return { rr: new Float64Array(N), dq: new Float64Array(N + 1), head: 0, tail: 0, avg: new Float64Array(N).fill(1), sum: N, gp: 1, run: 0, calm: false };
  }
  // Один шаг лимитера с упреждением: r — требуемое усиление для отсчёта, rel — коэффициент отпускания.
  // Усиление = среднее по окну N от минимума по окну N: гарантирует, что отсчёт, прошедший задержку N-1, не выше потолка.
  step(st, i, r, rel) {
    const N = this.N, C = this.C, rr = st.rr, dq = st.dq;
    rr[i % N] = r;
    while (st.tail > st.head && rr[dq[(st.tail - 1) % C] % N] >= r) st.tail--;
    dq[st.tail % C] = i; st.tail++;
    while (dq[st.head % C] <= i - N) st.head++;
    const mf = rr[dq[st.head % C] % N];
    const k = i % N;
    st.sum += mf - st.avg[k]; st.avg[k] = mf;
    const ga = st.sum / N;
    const g = ga < st.gp ? ga : st.gp + (ga - st.gp) * (1 - rel);
    st.gp = g;
    return g;
  }
  // Стадия лимитера «в покое»: последние 2N+2 шагов r === 1 (окно минимума и среднее целиком из единиц) и усиление вернулось к 1.
  // Тогда g === 1 и шаг можно не делать: состояние в точности такое, каким его оставил бы шаг. Выход из покоя при первом r < 1.
  step2(st, i, r, rel) {
    if (st.calm) {
      if (r === 1) return 1;
      st.calm = false; st.run = 0;
    }
    const g = this.step(st, i, r, rel);
    if (r === 1) {
      if (++st.run >= this.N2 && st.gp >= 0.99999) { st.calm = true; st.gp = 1; st.sum = this.N; }
    } else st.run = 0;
    return g;
  }
  // Тишина на входе (блок < −120 дБ, окно задержки уже пустое, env затух): ни одного отсчёта математики.
  // Всё состояние уходит по замкнутым формулам (степени коэффициентов за n отсчётов), выход нули.
  silent(n, oL, oR) {
    const c = this.cfg;
    for (let s = 0; s < n; s++) oL[s] = 0;
    if (oR !== oL) for (let s = 0; s < n; s++) oR[s] = 0;
    const pe = Math.pow(this.pa, n);
    this.env = this.env * pe < 1e-30 ? 0 : this.env * pe;
    const cn = Math.pow(this.cr, n);
    this.gr = this.gr * cn > -1e-12 ? 0 : this.gr * cn;          // цель 0, gr ≤ 0 → отпускание
    const mn = Math.pow(this.mkc, n), mkT = c.lift + (c.on ? this.cut : 0);
    this.mk = mn * this.mk + (1 - mn) * mkT;
    this.lf = this.liftAfter(n);
    this.grT = 0;
    this.lin = Math.pow(10, (this.gr + this.mk) / 20);
    for (const st of [this.stH, this.stS]) {
      if (!st.calm) {
        const rel = st === this.stH ? this.relH : this.relS;
        st.gp = 1 - (1 - st.gp) * Math.pow(rel, n);
        if (st.gp >= 0.99999) { st.calm = true; st.gp = 1; st.sum = this.N; }
      }
      st.run += n;
    }
    this.idx += n; this.sil += n;
    if (this.gr < this.mGr) this.mGr = this.gr;
  }
  process(inputs, outputs) {
    const out = outputs[0];
    if (!out || !out.length) return true;
    const inp = inputs[0];
    const oL = out[0], oR = out[1] || out[0];
    const iL = inp && inp[0], iR = inp && (inp[1] || inp[0]);
    const n = oL.length, N = this.N, c = this.cfg;
    // быстрый выход на тишине
    if (this.sil >= this.N2 + n && this.env < 1e-12) {
      let m = 0;
      if (iL) for (let s = 0; s < n; s++) { const a = iL[s], b = iR[s]; const v = a < 0 ? -a : a, w = b < 0 ? -b : b; if (v > m) m = v; if (w > m) m = w; if (v !== v || w !== w) m = 1; }
      if (m < 1e-6) {
        this.silent(n, oL, oR);
        this.report(n);
        return true;
      }
    }
    // буферы очищенного входа
    if (this.tL.length < n) { this.tL = new Float32Array(n); this.tR = new Float32Array(n); }
    const tL = this.tL, tR = this.tR;
    const T = c.T, R = c.R, K = c.K, invR = 1 / R;
    const mkT = c.lift + (c.on ? this.cut : 0);
    const pa = this.pa, qa = 1 - this.pa, ca = this.ca, cr = this.cr, mkc = this.mkc;
    const ceilH = c.ceil * 0.999;
    let ceilS = 1e9;
    if (c.scOn) {
      const lsDb = 10 * Math.log10(this.ls + 1e-12);
      const cd = Math.min(-3, Math.max(-22, lsDb + c.scH));
      ceilS = Math.min(ceilH, Math.pow(10, cd / 20));
    }
    // всплески гасятся по звуку до «Громче»: порог и средняя громкость считаются без него, поэтому добавка не раскручивает сама себя
    // через возврат прижатого и не упирается в потолок всплесков; выше −1 дБ её держит пиковый лимитер
    this.lf = this.liftAfter(n);
    const up = Math.pow(10, this.lf / 20), cS = ceilS * up;
    const dL = this.dL, dR = this.dR, pl = this.pl, ql = 1 - this.pl;
    let env = this.env, gr = this.gr, mk = this.mk, mGr = this.mGr, ls = this.ls, wi = this.wi, minG = 1, grStart = this.grT, linA = this.lin, silN = 0, mAll = 0, soft = 0;
    // работа короткими отрезками по SUB отсчётов: log10/pow один раз на отрезок (цель выравнивания и усиление между отрезками линейно), всё остальное по отсчётам
    for (let s0 = 0; s0 < n; s0 += SUB) {
      const s1 = s0 + SUB < n ? s0 + SUB : n, L = s1 - s0;
      // огибающая по отсчётам, очистка входа
      let m = 0;
      for (let s = s0; s < s1; s++) {
        let xl = iL ? iL[s] : 0, xr = iR ? iR[s] : 0;
        if (!(xl === xl) || !(xr === xr) || xl > 1e6 || xl < -1e6 || xr > 1e6 || xr < -1e6) { xl = 0; xr = 0; }
        tL[s] = xl; tR[s] = xr;
        env = pa * env + qa * (0.5 * (xl * xl + xr * xr));
        const v = xl < 0 ? -xl : xl, w = xr < 0 ? -xr : xr;
        if (v > m) m = v; if (w > m) m = w;
      }
      if (m > mAll) mAll = m;
      // цель выравнивания в дБ по огибающей в конце отрезка
      let grEnd = 0;
      if (c.on) {
        const lv = 10 * Math.log10(env + 1e-12);
        const over = lv - T;
        let y = lv;
        if (2 * over < -K) y = lv;
        else if (2 * Math.abs(over) <= K) y = lv + (invR - 1) * (over + K / 2) * (over + K / 2) / (2 * K);
        else y = T + over * invR;
        grEnd = y - lv;
      }
      for (let s = 0; s < L; s++) {
        const grT = grStart + (grEnd - grStart) * ((s + 1) / L);
        const k = grT < gr ? ca : cr;
        gr = k * gr + (1 - k) * grT;
        mk = mkc * mk + (1 - mkc) * mkT;
        if (gr < mGr) mGr = gr;
      }
      grStart = grEnd;
      const linB = Math.pow(10, (gr + mk) / 20);
      for (let s = s0; s < s1; s++) {
        const lin = linA + (linB - linA) * ((s - s0 + 1) / L);
        const xl = tL[s] * lin, xr = tR[s] * lin;
        // средняя громкость для гашения скримеров (не учитываем тишину)
        const pp = 0.5 * (xl * xl + xr * xr) / (up * up);
        if (pp > 1e-7) ls = pl * ls + ql * pp;
        // лимитеры
        const pk = Math.max(Math.abs(xl), Math.abs(xr));
        const rH = pk > ceilH ? ceilH / pk : 1;
        const rS = pk > cS ? cS / pk : 1;
        const i = this.idx++;
        const gH = this.step2(this.stH, i, rH, this.relH);
        const gS = this.step2(this.stS, i, rS, this.relS);
        soft += gS * gS;
        // задержка на N-1 отсчётов
        dL[wi] = xl; dR[wi] = xr;
        const ri = (wi + 1) % N;
        const g = Math.min(gH, gS);   // берём сильнейший из двух: перемножение прижимало дважды, и громкое выходило тише тихого
        oL[s] = dL[ri] * g; if (oR !== oL) oR[s] = dR[ri] * g;
        wi = ri;
        if (g < minG) minG = g;
      }
      linA = linB;
    }
    this.env = env; this.gr = gr; this.mk = mk; this.mGr = mGr; this.ls = ls; this.wi = wi; this.grT = grStart; this.lin = linA;
    this.learn(env, gr + 10 * Math.log10(soft / n), n);
    this.sil = mAll < 1e-6 ? this.sil + n : 0;
    const gdb = 20 * Math.log10(minG);
    if (gdb < this.mLim) this.mLim = gdb;
    this.report(n);
    return true;
  }
  report(n) {
    this.mCnt += n;
    if (this.mCnt >= sampleRate * 0.1) {
      this.port.postMessage({ gr: this.mGr, lim: this.mLim, mk: this.mk });
      this.mGr = 0; this.mLim = 0; this.mCnt = 0;
    }
  }
}
registerProcessor('kpa-night', KpaNight);
// Свист узнаём не по громкости, а по соотношению: верх (от 4,5 кГц) рядом с недавней громкостью самого голоса (200–3000 Гц).
// Прижимается только верх и только на время звука. Выстрел и удар поднимают и низ, поэтому не трогаются; ровный шум (дождь, ветер)
// не трогается, потому что не выделяется над собственным средним.
const ESS_STEP = 8;                      // раз в столько отсчётов считаем усиление и коэффициенты полки
class KpaEss extends AudioWorkletProcessor {
  constructor() {
    super();
    const sr = sampleRate, k = (sec) => 1 - Math.exp(-ESS_STEP / (sec * sr));
    this.cfg = { on: false, cap: -12, max: 8 };
    this.hi = this.band(4500); this.lo = this.band(200); this.top = this.band(3000);
    this.f = Math.tan(Math.PI * 4500 / sr);
    this.k = { hUp: k(0.001), hDown: k(0.012), vUp: k(0.005), vDown: k(0.5), slow: k(1.5), down: k(0.0015), back: k(0.03) };
    this.h = this.v = 1e-9; this.bg = -90; this.gr = 0;
    this.s1 = this.s2 = 0; this.low = 0; this.cnt = 0;
    this.shelf(0);
    this.port.onmessage = (e) => Object.assign(this.cfg, e.data);
  }
  // фильтр с переменным состоянием: после step() в .hp и .lp верх и низ
  band(f) { const g = Math.tan(Math.PI * f / sampleRate), a = 1 / (1 + g * (g + Math.SQRT2)); return { g, a, s1: 0, s2: 0, hp: 0, lp: 0 }; }
  step(b, x) {
    b.hp = (x - (b.g + Math.SQRT2) * b.s1 - b.s2) * b.a;
    const bp = b.g * b.hp + b.s1;
    b.s1 = b.g * b.hp + bp;
    b.lp = b.g * bp + b.s2;
    b.s2 = b.g * bp + b.lp;
  }
  // верхняя полка на db дБ; при 0 выход равен входу
  shelf(db) {
    const A = Math.pow(10, db / 40), g = this.f * Math.sqrt(A), k = Math.SQRT2;
    this.a1 = 1 / (1 + g * (g + k)); this.a2 = g * this.a1; this.a3 = g * this.a2;
    this.m0 = A * A; this.m1 = k * (1 - A) * A; this.m2 = 1 - A * A;
  }
  process(inputs, outputs) {
    const x = inputs[0][0], y = outputs[0][0], c = this.cfg, k = this.k;
    if (!y) return true;
    if (!x) { y.fill(0); return true; }
    if (!c.on && this.gr > -0.01) {
      y.set(x); this.gr = 0;
      return true;
    }
    for (let i = 0; i < x.length; i += ESS_STEP) {
      let eh = 0, ev = 0;
      const n = Math.min(i + ESS_STEP, x.length);
      for (let s = i; s < n; s++) {
        this.step(this.hi, x[s]); this.step(this.lo, x[s]); this.step(this.top, this.lo.hp);
        eh += this.hi.hp * this.hi.hp; ev += this.top.lp * this.top.lp;
      }
      eh /= n - i; ev /= n - i;
      this.h += (eh > this.h ? k.hUp : k.hDown) * (eh - this.h);
      this.v += (ev > this.v ? k.vUp : k.vDown) * (ev - this.v);
      const h = 10 * Math.log10(this.h + 1e-12), over = Math.min(h - 10 * Math.log10(this.v + 1e-12) - c.cap, h - this.bg - 8);
      this.bg += k.slow * (h - this.bg);
      const want = c.on && h > -60 && over > 0 ? -Math.min(c.max, over) : 0;
      this.gr += (want < this.gr ? k.down : k.back) * (want - this.gr);
      this.shelf(this.gr);
      for (let s = i; s < n; s++) {
        const v3 = x[s] - this.s2, v1 = this.a1 * this.s1 + this.a2 * v3, v2 = this.s2 + this.a2 * this.s1 + this.a3 * v3;
        this.s1 = 2 * v1 - this.s1; this.s2 = 2 * v2 - this.s2;
        y[s] = this.m0 * x[s] + this.m1 * v1 + this.m2 * v2;
      }
      if (this.gr < this.low) this.low = this.gr;
    }
    this.cnt += x.length;
    if (this.cnt >= sampleRate * 0.25) { this.port.postMessage(this.low); this.cnt = 0; this.low = 0; }
    return true;
  }
}
registerProcessor('kpa-ess', KpaEss);
`;

  const workletCache = new WeakMap();
  function ensureWorklet(ctx) {
    let p = workletCache.get(ctx);
    if (!p) {
      p = (async () => {
        if (!ctx.audioWorklet) throw new Error('нет audioWorklet');
        const url = URL.createObjectURL(new Blob([WORKLET_SRC], { type: 'text/javascript' }));
        try { await ctx.audioWorklet.addModule(url); } finally { URL.revokeObjectURL(url); }
      })();
      workletCache.set(ctx, p);
    }
    return p;
  }

  // ======================================================================
  // Цепочка обработки. Топология постоянная: выключенная функция просто нейтральна (без щелчков).
  //   вход → [M/S: поправка глухой озвучки (середина), речь, мягкие «с» + расширение] → [кроссфид] → [бас] → [тихий режим] → [ночь: выравнивание + лимитер] → выход
  // ======================================================================
  const TAU = 0.03;                     // сглаживание изменений параметров, с
  function stereoGain(ctx) {
    const g = ctx.createGain();
    g.channelCount = 2; g.channelCountMode = 'explicit'; g.channelInterpretation = 'speakers';
    return g;
  }
  const gainNode = (ctx, v) => { const g = ctx.createGain(); g.gain.value = v; return g; };
  const biquad = (ctx, type, f, q, gain) => {
    const b = ctx.createBiquadFilter();
    b.type = type; b.frequency.value = f;
    if (q != null) b.Q.value = q;
    if (gain != null) b.gain.value = gain;
    return b;
  };
  const BW = -3.0103;                   // у lowpass/highpass в Web Audio Q в дБ: −3.01 дБ = Баттерворт (0.707)
  const ramp = (param, v, ctx) => param.setTargetAtTime(v, ctx.currentTime, TAU);

  async function createChain(ctx, { forceFallback = false } = {}) {
    let onGr = null;
    const input = stereoGain(ctx);

    // --- M/S: M=(L+R)/2, S=(L−R)/2 ---
    const spl = ctx.createChannelSplitter(2);
    input.connect(spl);
    const midBus = ctx.createGain(), sideBus = ctx.createGain();
    const mL = gainNode(ctx, 0.5), mR = gainNode(ctx, 0.5), sL = gainNode(ctx, 0.5), sR = gainNode(ctx, -0.5);
    spl.connect(mL, 0); spl.connect(mR, 1); spl.connect(sL, 0); spl.connect(sR, 1);
    mL.connect(midBus); mR.connect(midBus); sL.connect(sideBus); sR.connect(sideBus);
    const midHp = biquad(ctx, 'highpass', 0, BW);   // 0 Гц = пропускает без изменений, и фазу тоже
    const midPres = biquad(ctx, 'peaking', 2800, 0.9, 0);
    const sideWide = biquad(ctx, 'highshelf', 300, 0.7, 0);
    const sideGain = gainNode(ctx, 1);
    const midOut = gainNode(ctx, 1);
    // поправка глухой озвучки: 4 фильтра; при нулевом подъёме звук не меняют, и фазу тоже
    const tone = [0, 1, 2, 3].map(() => biquad(ctx, 'peaking', 1000, 1, 0));
    [midBus, ...tone, midHp].reduce((from, to) => (from.connect(to), to));
    midHp.connect(midPres); midPres.connect(midOut);
    sideBus.connect(sideWide); sideWide.connect(sideGain);
    const msMerge = ctx.createChannelMerger(2);
    const sideInv = gainNode(ctx, -1);
    // «с» и «ш»: только середина стерео, там голос. Без AudioWorklet этого шага нет
    let ess = null, voiceOut = midOut;
    const gr = { lev: 0, lim: 0, ess: 0 };
    try {
      if (forceFallback) throw new Error('принудительно');
      await ensureWorklet(ctx);
      ess = new AudioWorkletNode(ctx, 'kpa-ess', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit' });
      ess.port.onmessage = (e) => { gr.ess = e.data; };
      ess.onprocessorerror = () => { try { onGr && onGr('worklet-error'); } catch (e) { /* ничего *∕ } };
      midOut.connect(ess); voiceOut = ess;
    } catch (e) { /* причину запомнит шаг «ночь» *∕ }
    voiceOut.connect(msMerge, 0, 0); sideGain.connect(msMerge, 0, 0);       // L = M + S
    voiceOut.connect(msMerge, 0, 1); sideGain.connect(sideInv); sideInv.connect(msMerge, 0, 1); // R = M − S
    const afterMs = stereoGain(ctx);
    msMerge.connect(afterMs);

    // --- кроссфид (наушники): противоположный канал, ФНЧ 700 Гц, задержка 0.3 мс, ослабление ---
    const cSpl = ctx.createChannelSplitter(2);
    afterMs.connect(cSpl);
    const dryL = gainNode(ctx, 1), dryR = gainNode(ctx, 1);
    const lpL = biquad(ctx, 'lowpass', 700, BW), lpR = biquad(ctx, 'lowpass', 700, BW);
    const dlL = ctx.createDelay(0.01), dlR = ctx.createDelay(0.01);
    dlL.delayTime.value = 0.0003; dlR.delayTime.value = 0.0003;
    const xfL = gainNode(ctx, 0), xfR = gainNode(ctx, 0);
    const cMerge = ctx.createChannelMerger(2);
    cSpl.connect(dryL, 0); cSpl.connect(dryR, 1);
    cSpl.connect(lpL, 0); lpL.connect(dlL); dlL.connect(xfL);               // L → в правый
    cSpl.connect(lpR, 1); lpR.connect(dlR); dlR.connect(xfR);               // R → в левый
    dryL.connect(cMerge, 0, 0); xfR.connect(cMerge, 0, 0);
    dryR.connect(cMerge, 0, 1); xfL.connect(cMerge, 0, 1);
    const afterCross = stereoGain(ctx);
    cMerge.connect(afterCross);

    // --- психоакустический бас: <120 Гц → мягкий клиппер → 120–400 Гц → подмешать ---
    const bassSum = stereoGain(ctx);
    afterCross.connect(bassSum);
    const bLp = biquad(ctx, 'lowpass', 120, BW);
    const bDrive = gainNode(ctx, 4);
    const shaper = ctx.createWaveShaper();
    const curve = new Float32Array(2049);
    for (let i = 0; i < curve.length; i++) { const x = (i / 1024) - 1; curve[i] = Math.tanh(x * 2) / Math.tanh(2); }
    shaper.curve = curve; shaper.oversample = '2x';
    const bHp = biquad(ctx, 'highpass', 130, BW), bHp2 = biquad(ctx, 'highpass', 130, BW), bLp2 = biquad(ctx, 'lowpass', 400, BW);   // два ФВЧ подряд: основной тон не просачивается
    const bMix = gainNode(ctx, 0);
    afterCross.connect(bLp); bLp.connect(bDrive); bDrive.connect(shaper); shaper.connect(bHp); bHp.connect(bHp2); bHp2.connect(bLp2); bLp2.connect(bMix); bMix.connect(bassSum);

    // --- тихий режим: полки ---
    const qLow = biquad(ctx, 'lowshelf', 100, 0.7, 0), qHigh = biquad(ctx, 'highshelf', 8000, 0.7, 0);
    bassSum.connect(qLow); qLow.connect(qHigh);

    // --- ночь: AudioWorklet, при неудаче два DynamicsCompressor ---
    let night = null, mode = 'worklet', fallbackReason = '';
    try {
      if (forceFallback) throw new Error('принудительно');
      await ensureWorklet(ctx);
      night = new AudioWorkletNode(ctx, 'kpa-night', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [2], channelCount: 2, channelCountMode: 'explicit' });
      night.port.onmessage = (e) => { if (e.data) { gr.lev = e.data.gr; gr.lim = e.data.lim; gr.mk = e.data.mk; } };
      night.onprocessorerror = () => { try { onGr && onGr('worklet-error'); } catch (e) { /* ничего *∕ } };
      qHigh.connect(night);
    } catch (e) {
      mode = 'fallback'; fallbackReason = String((e && e.message) || e);
      night = null;
    }
    let lev = null, liftG = null;
    let output;
    if (mode === 'worklet') {
      output = night;
    } else {
      // Запасной путь: компрессор выравнивания (встроенное упреждение Chrome ~6 мс) + «Громче» + мягкий клиппер у −1 дБFS (без задержки).
      // Гашения скримеров здесь нет. Вход WaveShaper обрезается по ±1, поэтому выход не выше потолка.
      lev = ctx.createDynamicsCompressor();
      lev.knee.value = 10; lev.attack.value = 0.005; lev.release.value = 0.25; lev.ratio.value = 1; lev.threshold.value = 0;
      const clip = ctx.createWaveShaper();
      const a = 0.6, c = Math.pow(10, -1 / 20), cv = new Float32Array(4097);
      for (let i = 0; i < cv.length; i++) { const x = (i / 2048) - 1, ax = Math.abs(x); cv[i] = Math.sign(x) * (ax <= a ? ax : a + (c - a) * Math.tanh((ax - a) / (c - a))); }
      clip.curve = cv;
      liftG = gainNode(ctx, 1);
      qHigh.connect(lev); lev.connect(liftG); liftG.connect(clip);
      output = clip;
    }

    function update(e) {
      const now = ctx.currentTime;
      // поправка озвучки: тип и частота у фильтра всегда одни, плавно ходит только подъём
      tone.forEach((b, i) => {
        const f = e.timbre && e.timbre.filters[i];
        if (f) { b.type = f.type; b.frequency.value = f.frequency; b.Q.value = f.q; }
        ramp(b.gain, f ? f.gain : 0, ctx);
      });
      // речь
      ramp(midHp.frequency, e.speech.on ? e.speech.hp : 0, ctx);
      ramp(midPres.gain, e.speech.on ? e.speech.pres : 0, ctx);
      ramp(midOut.gain, Math.pow(10, (e.speech.on ? e.speech.gain : 0) / 20), ctx);
      if (ess) ess.port.postMessage(e.ess);
      ramp(sideGain.gain, Math.pow(10, (e.speech.on ? e.speech.side : 0) / 20), ctx);
      ramp(sideWide.gain, e.wide.on ? e.wide.db : 0, ctx);
      // кроссфид
      const k = e.cross.on ? e.cross.k : 0;
      ramp(xfL.gain, k, ctx); ramp(xfR.gain, k, ctx);
      const trim = 1 / (1 + 0.6 * k);
      ramp(dryL.gain, trim, ctx); ramp(dryR.gain, trim, ctx);
      // бас
      ramp(bMix.gain, e.bass.on ? e.bass.mix : 0, ctx);
      // тихий режим
      ramp(qLow.gain, e.quiet.on ? e.quiet.low : 0, ctx);
      ramp(qHigh.gain, e.quiet.on ? e.quiet.high : 0, ctx);
      // ночь
      const n = e.night;
      if (mode === 'worklet') {
        night.port.postMessage({ on: n.on, T: n.T, R: n.R, K: n.K, lift: e.lift, vol: e.volDb, att: n.att, rel: n.rel, scOn: n.scream, scH: n.scH, ceil: Math.pow(10, -1 / 20) });
      } else {
        lev.threshold.setTargetAtTime(n.on ? n.T : 0, now, TAU);
        lev.ratio.setTargetAtTime(n.on ? n.R : 1, now, TAU);
        ramp(liftG.gain, Math.pow(10, e.lift / 20), ctx);
        gr.mk = e.lift;
      }
    }
    // другой фильм: замер, сколько снимает выравнивание, начинается заново
    function newFilm() { if (night) night.port.postMessage({ newFilm: true }); }
    function getGr() {
      if (mode === 'worklet') return { lev: gr.lev, lim: gr.lim, mk: gr.mk, ess: gr.ess };
      return { lev: lev.reduction, lim: 0, mk: gr.mk };
    }
    function dispose() { try { input.disconnect(); output.disconnect(); } catch (e) { /* уже отключено *∕ } }
    return { input, output, update, newFilm, getGr, dispose, mode, fallbackReason, set onProcessorError(f) { onGr = f; } };
  }

  // ======================================================================
  // Перехват источника звука страницы и собственный источник
  // ======================================================================
  const engines = new Map();            // HTMLMediaElement → Engine
  // vx (плавность) публикует задержку видео в W.__vxFrc.lagMs и сообщает событием vx-frc; звук задерживаем на столько же
  const frcLagMs = () => { if (!LIFE.live) return 0; try { const v = W.__vxFrc && +W.__vxFrc.lagMs; return v > 0 && v < 500 ? v : 0; } catch (e) { return 0; } };
  LIFE.listen(W, 'vx-frc', () => {
    for (const eng of engines.values()) {
      try { eng.vd.delayTime.setTargetAtTime(frcLagMs() / 1000, eng.ctx.currentTime, 0.12); } catch (e) { LOG('lag', e); }
    }
    if (frcLagMs() > 0) resumeOwn();      // звук ещё не наш, а плавности нужна задержка
  });
  let sndAsked = false;                   // vx спрашивал удары в басу
  // для vx: удар в звуке у источника этого видео (null, если звук этого видео не наш)
  try {
    ownBridge('__kaSnd', LIFE.snd = {
      v: 1,
      read(video) {
        const eng = engines.get(video) || (engines.size === 1 ? engines.values().next().value : null);
        if (!eng && !sndAsked) { sndAsked = true; resumeOwn(); }      // спрашивают на каждом кадре: забираем звук один раз
        try { return eng ? eng.onset() : null; } catch (e) { return null; }
      },
    });
  } catch (e) { /* без моста *∕ }
  // Источник <video> забирается навсегда, вернуть его браузер не даёт: берём, только когда с ним есть что делать
  function needed(video) {
    if (voiceAsk > 0) return true;
    if (!S.master) return false;
    if (sndAsked || frcLagMs() > 0) return true;
    const p = S[activeProfile()];
    return !!timbre || p.lift > 0 || p.night.on || p.speech.on || p.ess.on || p.space.on || p.bass.on || (p.quiet.on && !video.muted && video.volume < 0.8);
  }
  let ownCtx = null, ownBusy = false;
  let sleeping = false;                 // наш контекст усыплён нами на паузе (а не браузером из-за автоплея)
  let lastNote = '';
  const FILL_MS = 200;

  class Engine {
    // ctx — контекст, node — MediaElementAudioSourceNode (страницы или наш)
    constructor(ctx, node, video, kind) {
      this.ctx = ctx; this.node = node; this.video = video; this.kind = kind;     // kind: page | own
      this.dests = [];                    // куда страница подключила источник: [dest, input]
      this.everConnected = false;
      this.chain = null; this.chainErr = ''; this.hold = false; this.bridge = null;
      this.input = stereoGain(ctx);
      this.out = ctx.createGain();
      this.dryG = ctx.createGain(); this.wetG = ctx.createGain(); this.wetG.gain.value = 0;
      this.inA = ctx.createAnalyser(); this.outA = ctx.createAnalyser();
      this.inA.fftSize = 2048; this.outA.fftSize = 2048;
      this.inBuf = new Float32Array(2048); this.outBuf = new Float32Array(2048);
      // Сначала только сухой путь: звук идёт как шёл, а цепочка достраивается асинхронно
      this.nativeConnect = W.AudioNode.prototype.connect;
      this.nativeDisconnect = W.AudioNode.prototype.disconnect;
      // задержка под плавность vx (интерполяция кадров отстаёт на кадр видео): 0 мс = звук как есть
      this.vd = ctx.createDelay(1.0);
      this.vd.delayTime.value = frcLagMs() / 1000;
      this.nativeConnect.call(node, this.vd);
      this.vd.connect(this.input);
      this.input.connect(this.dryG); this.dryG.connect(this.out);
      this.input.connect(this.inA); this.out.connect(this.outA);
      if (kind === 'own') {
        // звук забирают на ходу: 30 мс нарастания вместо щелчка
        this.out.gain.setValueAtTime(0, ctx.currentTime); this.out.gain.linearRampToValueAtTime(1, ctx.currentTime + 0.03);
        this.out.connect(ctx.destination); this.toDest = true;
      }
      this.patchNode();
      this.buildChain();
    }

    patchNode() {
      const self = this, node = this.node;
      const connect = function (dest, a, b) {
        try {
          if (dest && W.AudioNode && dest instanceof W.AudioNode) { self.addDest(dest, typeof b === 'number' ? b : 0); return dest; }
        } catch (e) { LOG('connect', e); }
        return self.nativeConnect.apply(node, arguments);
      };
      const disconnect = function (dest) {
        try {
          if (arguments.length === 0) { self.dropAll(); return; }
          if (dest && W.AudioNode && dest instanceof W.AudioNode) { self.drop(dest); return; }
        } catch (e) { LOG('disconnect', e); }
        return self.nativeDisconnect.apply(node, arguments);
      };
      Object.defineProperty(node, 'connect', { value: connect, configurable: true, writable: true });
      Object.defineProperty(node, 'disconnect', { value: disconnect, configurable: true, writable: true });
    }

    addDest(dest, input) {
      if (this.toDest) { try { this.out.disconnect(this.ctx.destination); } catch (e) { /* не был подключен *∕ } this.toDest = false; }
      this.everConnected = true;
      if (this.dests.some((d) => d[0] === dest && d[1] === input)) return;
      this.dests.push([dest, input]);
      if (!this.bridge) this.out.connect(dest, 0, input);
    }
    drop(dest) {
      this.dests = this.dests.filter((d) => {
        if (d[0] !== dest) return true;
        try { this.out.disconnect(dest, 0, d[1]); } catch (e) { /* уже нет *∕ }
        return false;
      });
    }
    dropAll() {
      for (const [d, i] of this.dests) { try { this.out.disconnect(d, 0, i); } catch (e) { /* уже нет *∕ } }
      this.dests = [];
    }

    // Страница позже запросила источник того же элемента из другого контекста: отдаём ей наш выход через MediaStream
    makeBridge(pageCtx) {
      if (!this.bridge) {
        this.bridge = this.ctx.createMediaStreamDestination();
        try { this.out.disconnect(); } catch (e) { /* ничего *∕ }
        this.toDest = false;
        this.out.connect(this.bridge);
        this.out.connect(this.outA);
      }
      return pageCtx.createMediaStreamSource(this.bridge.stream);
    }

    async buildChain() {
      try {
        const chain = await createChain(this.ctx, { forceFallback: !!(W.__KPA_TEST__ && W.__KPA_TEST__.forceFallback) });
        chain.onProcessorError = () => { this.chainErr = 'ошибка процессора, обход'; this.mix(); };
        this.input.connect(chain.input);
        chain.output.connect(this.wetG); this.wetG.connect(this.out);
        this.chain = chain;
        this.refresh();
      } catch (e) {
        this.chainErr = String((e && e.message) || e);
        LOG('цепочка не собралась, звук идёт напрямую:', e);
        this.mix();
      }
    }

    wetWanted() { return LIFE.live && (S.master || voiceAsk > 0) && !this.hold && !!this.chain && !this.chainErr; }
    // Обработка выключена: через ~0,4 с, когда её громкость уже 0, цепочка отсоединяется с обеих сторон и не считается. Включили: сначала
    // соединяем (её громкость ещё 0) и даём фильтрам FILL_MS наполниться звуком, потом обычный переход. Прямой путь не разрывается никогда.
    park(w) {
      if (w) {
        clearTimeout(this.parkT); this.parkT = 0;
        if (!this.parked) return;
        this.parked = false;
        this.input.connect(this.chain.input); this.wetG.connect(this.out);
        this.fillT = setTimeout(() => { this.fillT = 0; this.mix(); }, FILL_MS);
        return;
      }
      clearTimeout(this.fillT); this.fillT = 0;
      if (this.parked || this.parkT || !this.chain) return;
      const t0 = this.ctx.currentTime;
      this.parkT = setTimeout(() => {
        this.parkT = 0;
        if (this.wetWanted() || this.ctx.currentTime - t0 < 0.25) return;      // звук стоял на паузе и ещё не затих: повторит следующий mix
        this.parked = true;
        try { this.input.disconnect(this.chain.input); this.wetG.disconnect(this.out); } catch (e) { LOG('park', e); }
      }, 400);
    }
    mix() {
      this.park(this.wetWanted());
      const w = this.wetWanted() && !this.fillT, now = this.ctx.currentTime;
      this.wetG.gain.setTargetAtTime(w ? 1 : 0, now, 0.015);
      this.dryG.gain.setTargetAtTime(w ? 0 : 1, now, 0.015);
    }
    refresh() {
      try {
        if (this.chain) this.chain.update(effective(this.video.muted ? 1 : this.video.volume));
        this.mix();
      } catch (e) { this.chainErr = String((e && e.message) || e); LOG('refresh', e); this.mix(); }
    }

    // уровни в дБ: [rms, peak]
    level(an, buf) {
      an.getFloatTimeDomainData(buf);
      let pk = 0, sq = 0;
      for (let i = 0; i < buf.length; i++) { const a = Math.abs(buf[i]); if (a > pk) pk = a; sq += buf[i] * buf[i]; }
      const db = (x) => (x > 1e-6 ? 20 * Math.log10(x) : -Infinity);
      return [db(Math.sqrt(sq / buf.length)), db(pk)];
    }
    meter() {
      const g = this.chain && !this.parked ? this.chain.getGr() : { lev: 0, lim: 0 };
      return { inp: this.level(this.inA, this.inBuf), out: this.level(this.outA, this.outBuf), gr: g };
    }
    // Удар в звуке для vx («звук подтверждает вспышку», 0.3.0). Анализатор висит на источнике ДО задержки под плавность:
    // при включённой плавности звук здесь виден на lagMs раньше, чем его услышат (и чем покажут кадр).
    // Низкие 0–160 Гц: окно 4096 отсчётов (~85 мс), энергия последних 10 мс против самых старых ~32 мс и против медленного фона (~8 с).
    // Создаётся при первом запросе; без запросов ничего не стоит.
    onset() {
      if (!this.oA) {
        this.oLp = this.ctx.createBiquadFilter();
        this.oLp.type = 'lowpass'; this.oLp.frequency.value = 160; this.oLp.Q.value = 0.7;
        this.oA = this.ctx.createAnalyser(); this.oA.fftSize = 4096;
        this.oBuf = new Float32Array(4096); this.oBase = -60; this.oT = 0;
        this.nativeConnect.call(this.node, this.oLp); this.oLp.connect(this.oA);
      }
      const ct = this.ctx.currentTime;
      if (this.ctx.state !== 'running' || this.video.paused) return { ok: true, live: false, s: 0, lead: frcLagMs() };
      const b = this.oBuf, n = b.length, nNew = Math.round(this.ctx.sampleRate * 0.010), nOld = Math.round(n * 0.375);
      this.oA.getFloatTimeDomainData(b);
      let eN = 0, eO = 0;
      for (let i = n - nNew; i < n; i++) eN += b[i] * b[i];
      for (let i = 0; i < nOld; i++) eO += b[i] * b[i];
      const db = (e, k) => 10 * Math.log10(e / k + 1e-12);
      const dN = db(eN, nNew), dO = db(eO, nOld);
      const dt = this.oT ? Math.min(1, Math.max(0, ct - this.oT)) : 0; this.oT = ct;
      const live = this.oBase > -70;
      // первые 1,5 с фон ещё не известен: ударов не ищем
      this.oAge = (this.oAge || 0) + dt;
      const s = this.oAge < 1.5 ? 0 : Math.min(1, Math.max(0, (dN - dO - 9) / 12)) * Math.min(1, Math.max(0, (dN - this.oBase - 8) / 10));
      this.oBase += (Math.max(-100, dN) - this.oBase) * (1 - Math.exp(-dt / 8));
      return { ok: true, live, s, db: dN, base: this.oBase, lead: frcLagMs() };
    }
    latencyMs() {
      const c = this.ctx;
      return { out: ((c.baseLatency || 0) + (c.outputLatency || 0)) * 1000, ours: this.wetWanted() ? LOOKAHEAD_MS : 0 };
    }
  }

  // Своё создание источника: только если контекст реально запущен (иначе элемент замолчит) и звук можно читать
  function canTap(video) {
    const src = video.currentSrc || video.src || '';
    if (!src || src.startsWith('blob:')) return true;
    if (video.crossOrigin !== null && video.crossOrigin !== undefined && video.hasAttribute('crossorigin')) return true;
    try { return new URL(src, location.href).origin === location.origin; } catch (e) { return false; }
  }
  let ownPending = false;
  async function ensureOwn(video) {
    if (engines.has(video) || ownPending || !LIFE.live || !needed(video) || video.__rkaBlocked) return;
    if (!canTap(video)) { lastNote = 'источник без CORS, звук не трогаем'; return; }
    ownPending = true;
    try {
      const AC = W.AudioContext || W.webkitAudioContext;
      if (!AC) { lastNote = 'нет Web Audio'; return; }
      if (!ownCtx || ownCtx.state === 'closed') ownCtx = new AC({ latencyHint: 'interactive' });
      sleeping = false;
      if (ownCtx.state !== 'running') await Promise.race([ownCtx.resume().catch(() => {}), new Promise((r) => setTimeout(r, 600))]);
      if (ownCtx.state !== 'running') { lastNote = 'контекст не запущен (нужен клик)'; return; }
      if (engines.has(video)) return;   // страница успела раньше
      let node;
      ownBusy = true;
      try { node = cleanSource(W, ownCtx, video); } finally { ownBusy = false; }
      const eng = new Engine(ownCtx, node, video, 'own');
      engines.set(video, eng);
      lastNote = '';
    } catch (e) {
      if (e && e.name === 'InvalidStateError') { video.__rkaBlocked = true; lastNote = 'элемент уже занят страницей до загрузки скрипта: обработка недоступна, звук не тронут'; }
      else lastNote = 'не удалось: ' + String((e && e.message) || e);
      LOG('ensureOwn', e);
    } finally { ownPending = false; }
  }

  const hooked = true, installHooks = null;
  // Хук для тестов: отдаёт внутренности, только если страница заранее создала W.__KPA_TEST__
  if (W.__KPA_TEST__) W.__KPA_TEST__.api = { createChain, effective, WORKLET_SRC, engines, S, DEFAULTS, installHooks, get hooked() { return hooked; }, get lastNote() { return lastNote; }, ensureOwn, get ownCtx() { return ownCtx; } };

  // ======================================================================
  // Стили
  // ======================================================================
  LIFE.addStyle(`
    :is(.ka-pop, .vx-pop, .ka-toast, .vx-toast) {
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
      /* окно из той же семьи, что меню плеера: подложка и буквы темы; у сообщения на кадре свои *∕
      --rk-on-over: var(--up-text, #e6e8ea);
      --rk-over: var(--up-over-video, rgb(8 9 10 / .8));
      --rk-win: var(--up-surface-solid, #121315);   /* сплошной, как меню плеера: иначе просвечивает кнопка «играть» *∕
    }
    :is(.ka-pop, .vx-pop) { --kp-accent: var(--up-accent); }
    /* шапку с «назад» и крестиком рисует плеер; в нашем окне у неё наш фон и наши отступы *∕
    #uniplayer :is(.ka-pop, .vx-pop) > .up-bridge__head { top: calc(-1 * var(--rk-s-12)); margin: calc(-1 * var(--rk-s-12)) calc(-1 * var(--rk-s-12)) 8px; padding: var(--up-gap-3, 6px); background: var(--up-surface-solid, #121315); }
    :is(.ka-pop, .vx-pop) {
      position: absolute; right: 12px; bottom: 60px; z-index: 85; box-sizing: border-box; zoom: var(--up-ui, 1);   /* низ и масштаб те же, что у меню плеера *∕
      width: 300px; max-width: calc(100% - 24px); max-height: min(calc(100% - 80px), 640px); overflow-y: auto; overscroll-behavior: contain; scrollbar-width: thin;
      padding: var(--rk-s-12); border: 0; border-radius: var(--up-window-radius, 10px);
      background: var(--rk-win); box-shadow: var(--up-shadow-3, var(--rk-shadow-3)); scrollbar-color: var(--up-switch-off, auto) transparent;
      color: var(--rk-on-over); font: 14px/1.35 var(--up-font, system-ui, sans-serif); text-align: left; text-shadow: none;
      display: none; cursor: default; user-select: none;
      /* появляется и уходит как меню плеера *∕
      opacity: 0; translate: 0 6px;
      transition: opacity var(--up-window-time, .18s) var(--up-ease, ease), translate var(--up-window-time, .18s) var(--up-ease, ease), display var(--up-window-time, .18s) allow-discrete;
    }
    :is(.ka-pop, .vx-pop):not(.open) { pointer-events: none; }
    :is(.ka-pop, .vx-pop).open { display: block; opacity: 1; translate: 0 0; }
    @starting-style { :is(.ka-pop, .vx-pop).open { opacity: 0; translate: 0 6px; } }
    @media (prefers-reduced-motion: reduce) { :is(.ka-pop, .vx-pop) { transition: none; } }
    /* высокое окно: содержимое в две колонки. Не хватает ширины или одна колонка спрятана: в одну *∕
    :is(.ka-pop, .vx-pop).rk-wide:not(:has(.rk-cols > .rk-no)) { width: 592px; }
    .rk-cols { display: flex; flex-flow: row wrap; align-items: flex-start; gap: 0 var(--rk-s-16); }
    .rk-cols > div { flex: 1 1 260px; min-width: 0; }
    :is(.ka-head, .vx-head) { display: flex; align-items: center; justify-content: space-between; gap: var(--rk-s-8); margin-bottom: 8px; font-size: var(--up-size-3, 14px); font-weight: var(--up-weight-bold, 600); }
    :is(.ka-lab, .vx-lab) { display: flex; justify-content: space-between; margin-bottom: 4px; color: color-mix(in srgb, var(--rk-on-over) 74%, transparent); }
    :is(.ka-lab, .vx-lab) b { color: var(--up-text-strong, #fff); font-weight: var(--rk-fw-medium); font-variant-numeric: tabular-nums; }
    :is(.ka-pop, .vx-pop) input[type=range] { width: 100%; margin: 0; accent-color: var(--kp-accent, #2ecc71); cursor: pointer; }
    :is(.ka-body.ka-off, .vx-off) { opacity: .4; pointer-events: none; }

    /* выбор одного из нескольких *∕
    :is(.ka-seg, .vx-seg) { display: flex; flex-wrap: wrap; gap: var(--rk-s-4); padding: 3px; border-radius: calc(var(--rk-r-xs) + 3px); background: color-mix(in srgb, var(--rk-on-over) 6%, transparent); }
    :is(.ka-seg, .vx-seg) button { flex: 1; padding: 5px 0; border: 0; border-radius: var(--rk-r-xs); background: transparent; color: color-mix(in srgb, var(--rk-on-over) 82%, transparent); font: inherit; cursor: pointer; }
    :is(.ka-seg, .vx-seg) button:hover { background: color-mix(in srgb, var(--rk-on-over) 8%, transparent); }
    :is(.ka-seg, .vx-seg) button.on { background: var(--kp-accent, #2ecc71); color: var(--up-on-accent, #fff); }

    /* выключатель: тот же, что у плеера *∕
    :is(.ka-switch, .vx-switch) { position: relative; flex: none; width: var(--up-switch-width, 34px); height: var(--up-switch-height, 20px); cursor: pointer; }
    :is(.ka-switch, .vx-switch) input { position: absolute; inset: 0; margin: 0; opacity: 0; cursor: pointer; }
    :is(.ka-switch, .vx-switch) i { position: absolute; inset: 0; border-radius: var(--rk-r-full); background: var(--up-switch-off, rgb(255 255 255 / .24)); transition: background var(--rk-t-fast); pointer-events: none; }
    :is(.ka-switch, .vx-switch) i::after { content: ""; position: absolute; top: 2px; left: 2px; width: var(--up-switch-knob, 16px); height: var(--up-switch-knob, 16px); border-radius: 50%; background: var(--rk-on-over); transition: transform var(--rk-t-fast); }
    :is(.ka-switch, .vx-switch) input:checked + i { background: var(--up-accent-on-surface, var(--kp-accent, #2ecc71)); }
    :is(.ka-switch, .vx-switch) input:checked + i::after { background: var(--up-surface-solid, #121315); transform: translateX(calc(var(--up-switch-width, 34px) - var(--up-switch-height, 20px))); }

    :is(.ka-note, .vx-note) { margin: 4px 0 6px; color: color-mix(in srgb, var(--rk-on-over) 66%, transparent); font-size: var(--rk-fs-xs); line-height: 1.4; }
    :is(.ka-sep, .vx-sep) { height: 1px; margin: 10px 0; background: color-mix(in srgb, var(--rk-on-over) 8%, transparent); }
    :is(.ka-pop, .vx-pop) kbd { padding: 1px 4px; border-radius: 4px; background: color-mix(in srgb, var(--rk-on-over) 10%, transparent); color: color-mix(in srgb, var(--rk-on-over) 88%, transparent); font: 12px ui-monospace, monospace; }   /* design: клавиша мельче плашки, 6 на ней уже круг *∕
    :is(.ka-foot, .vx-foot) { margin-top: 10px; padding-top: 10px; border-top: 1px solid color-mix(in srgb, var(--rk-on-over) 8%, transparent); color: color-mix(in srgb, var(--rk-on-over) 66%, transparent); font-size: var(--rk-fs-xs); font-variant-numeric: tabular-nums; }
    :is(.vx-foot) { display: flex; align-items: flex-end; justify-content: space-between; gap: var(--rk-s-8); }
    :is(.ka-foot, .vx-foot) .err { color: #ff8a80; }
    :is(.ka-reset, .vx-reset) { flex: none; padding: 0; border: 0; background: none; color: color-mix(in srgb, var(--rk-on-over) 74%, transparent); font: inherit; cursor: pointer; }
    :is(.ka-reset, .vx-reset):hover { color: var(--up-text-strong, #fff); text-decoration: underline; }

    /* пока открыто окно, сообщение не ложится на его заголовок *∕
    .up-root:has(.up-settings:not([data-up-leaving]), :is(.ka-pop, .vx-pop).open) :is(.ka-toast, .vx-toast) { visibility: hidden; }

    /* короткое сообщение вверху кадра *∕
    :is(.ka-toast, .vx-toast) {
      position: absolute; top: 20px; left: 50%; z-index: 90; transform: translateX(-50%); padding: 7px 14px; border-radius: var(--rk-r-sm);
      background: var(--rk-over); color: #fff; font: 600 14px/1.3 var(--up-font, system-ui, sans-serif); pointer-events: none;
    }
    .ka-pop :is(.ka-lab, .ka-note) { margin-bottom: 2px; }
    .ka-pop .ka-lab { font-size: var(--rk-fs-xs); }
    .ka-pop .ka-reset { margin-top: 6px; }
    #uniplayer .ka-now { margin-top: 8px; padding-top: 8px; border-top: 1px solid color-mix(in srgb, var(--rk-on-over) 12%, transparent); font-size: var(--rk-fs-xs); line-height: 1.5; font-variant-numeric: tabular-nums; }
    #uniplayer .ka-now div { overflow-wrap: anywhere; }
    #uniplayer .ka-now b { display: inline-block; width: 7em; font-weight: var(--rk-fw-normal); opacity: .55; }
    #uniplayer .ka-now .ka-bar i { display: inline-block; width: 90px; height: 4px; margin-right: 8px; vertical-align: middle; border-radius: var(--rk-r-full); background: color-mix(in srgb, var(--rk-on-over) 15%, transparent); overflow: hidden; }
    #uniplayer .ka-now .ka-bar i i { display: block; margin: 0; height: 4px; background: var(--up-accent, #ff7a1a); }
    .ka-btn.is-err { color: var(--up-bad, #ff6b6b); }
    .ka-feat { margin: 10px 0; }
    .ka-ft { display: flex; align-items: center; justify-content: space-between; gap: var(--rk-s-8); color: var(--rk-on-over); font-weight: var(--rk-fw-medium); }
    .ka-sl { margin-top: 4px; }
    .ka-ends { display: flex; justify-content: space-between; gap: var(--rk-s-12); color: color-mix(in srgb, var(--rk-on-over) 64%, transparent); font-size: var(--rk-fs-xs); line-height: 1.3; }
    .ka-ends span:last-child { text-align: right; }
    .ka-feat.ka-off .ka-sl, .ka-feat:not(.ka-off) .ka-short { display: none; }
    .ka-sub { display: flex; align-items: center; justify-content: space-between; margin-top: 5px; color: color-mix(in srgb, var(--rk-on-over) 80%, transparent); font-size: var(--rk-fs-xs); }
    .ka-prof { color: color-mix(in srgb, var(--rk-on-over) 80%, transparent); font-size: var(--rk-fs-xs); margin-top: 6px; }
    .ka-prof b { color: var(--up-text-strong, #fff); }
    .ka-hold { width: 100%; margin-top: 8px; border: 1px solid color-mix(in srgb, var(--rk-on-over) 15%, transparent); border-radius: var(--rk-r-xs); padding: 6px 0; background: color-mix(in srgb, var(--rk-on-over) 6%, transparent); color: var(--rk-on-over); font: inherit; cursor: pointer; }
    .ka-hold.on, .ka-hold:active { background: var(--kp-accent, #2ecc71); color: var(--up-on-accent, #fff); }
  `);

  // ======================================================================
  // Панель в плеере
  // ======================================================================
  // ends: что значат 0 и 100 у ползунка силы, line: зачем его двигать. Те же слова в настройках (tools/build-player-sound.py)
  const FEATS = [
    { k: 'night', name: 'Ровная громкость (ночной режим)', hint: 'Громкое тише, а при силе от 40 и тихое громче. Тембр не меняется', ends: ['почти как в фильме', 'почти всё одной громкости'],
      line: 'Насколько сглаживать разницу между тихим и громким. При малой силе только прижимает громкое, тихое поднимает примерно с 40. Не слышно разговоров или орут взрывы: прибавьте. Звук стал плоским: убавьте' },
    { k: 'speech', name: 'Разборчивая речь', short: 'Голоса громче и чётче', key: 'lvl', ends: ['как в фильме', 'голос далеко впереди'], line: 'Голоса громче и чётче, а то, что звучит по бокам, и гул тише. Стало резко или слишком громко: убавьте' },
    { k: 'ess', name: 'Мягкие «с» и «ш»', short: 'Прижимает свистящие «с» и «ш»', ends: ['чуть мягче', 'свиста почти нет'], line: 'Насколько прижимать свист, когда он громче самого голоса. Остальной звук не меняется. Голос стал шепелявым: убавьте' },
    { k: 'quiet', name: 'Тихий режим', short: 'Басы и верха слышны на малой громкости', ends: ['как в фильме', 'больше баса и верхов'], line: 'Работает, только когда громкость плеера ниже 80%: на малой громкости басы и верха слышны хуже' },
    { k: 'space', name: 'Звук как из колонок', short: ' ' },
    { k: 'bass', name: 'Бас для слабых динамиков', short: 'Больше баса на маленьких динамиках', ends: ['как в фильме', 'баса заметно больше'], line: 'Добавляет призвуки, с которыми маленькие динамики звучат басовитее' },
  ];
  // «Громче»: ползунок без выключателя, 0 = как в фильме
  const LIFT = { name: 'Громче', ends: ['как в фильме', 'намного громче'], line: 'Поднимает громкость всего фильма. Самые громкие удары прижимаются, чтобы звук не хрипел' };
  const SPACE = {
    hp: { name: 'Звук как из колонок', short: 'Левое и правое не так резко разделены', ends: ['слабое смешивание', 'сильное смешивание'], line: 'Подмешивает каналы друг к другу, как бывает при колонках: левое и правое не так резко разделены' },
    tv: { name: 'Шире звучание', short: 'Стерео шире', ends: ['как в фильме', 'стерео заметно шире'], line: 'Раздвигает стерео: то, что звучит по бокам, громче' },
  };
  // под каким именем у функции лежит сила (у речи своя шкала, чем у остальных)
  const strKey = (k) => (FEATS.find((f) => f.k === k) || {}).key || 'str';
  // где лежит значение ползунка k: объект и поле в нём (из настроек или из умолчаний)
  const slot = (k, from = S) => (k === 'lift' ? [from[activeProfile()], 'lift'] : [from[activeProfile()][k], strKey(k)]);
  let ui = null;
  let curVideo = null;

  const switchHtml = (attr) => `<label class="ka-switch"><input type="checkbox" ${attr}><i></i></label>`;
  const rangeHtml = (k, max, f) => `
              <input type="range" min="0" max="${max}" step="1" data-str="${k}">
              <div class="ka-ends"><span data-end0>${f.ends ? f.ends[0] : ''}</span><span data-end1>${f.ends ? f.ends[1] : ''}</span></div>
              <div class="ka-note" data-line>${f.line || ''}</div>`;
  const liftHtml = `
          <div class="ka-feat" data-see="lift">
            <div class="ka-ft"><span>${LIFT.name}</span><b data-v="lift"></b></div>
            <div class="ka-sl">${rangeHtml('lift', 12, LIFT)}</div>
          </div>`;
  const featHtml = (f) => `
          <div class="ka-feat" data-feat="${f.k}" data-see="${f.k}">
            <div class="ka-ft"><span data-name>${f.name}</span>${switchHtml(`data-on="${f.k}"`)}</div>
            ${f.hint ? `<div class="ka-note">${f.hint}</div>` : ''}${f.short ? `<div class="ka-note ka-short" data-short>${f.short}</div>` : ''}
            <div class="ka-sl" data-see="${f.k}.${strKey(f.k)} ${f.k}"><div class="ka-lab"><span>Сила</span><b data-v="${f.k}"></b></div>${rangeHtml(f.k, 100, f)}</div>
            ${f.k === 'night' ? `<div class="ka-sub" data-see="night.scream night"><span>Смягчать резкие всплески</span>${switchHtml('data-scream')}</div>` : ''}
          </div>`;
  function buildPop() {
    const pop = document.createElement('div');
    pop.className = 'ka-pop rk-wide';
    pop.innerHTML = `
      <div class="ka-head"><span>Звук</span><label class="ka-switch" title="${MOD}X"><input type="checkbox" data-master><i></i></label></div>
      <div class="ka-body">
        <div class="ka-seg" data-modes data-see="mode">
          <button type="button" data-mode="tv">Телевизор</button><button type="button" data-mode="hp">Наушники</button>
        </div>
        <div class="ka-prof" data-prof data-see="mode"></div>
        <div class="ka-sep" data-see="mode"></div>
        <div class="rk-cols">
          <div data-see-box>${liftHtml}${FEATS.slice(0, 3).map(featHtml).join('')}</div>
          <div data-side>${FEATS.slice(3).map(featHtml).join('')}
        <button type="button" class="ka-hold" data-hold data-see="hold">Удерживать: слушать оригинал</button>
        <div class="ka-note" style="margin-top:6px" data-see="keys"><kbd>${MOD}N</kbd> ровная громкость · <kbd>${MOD}X</kbd> весь звук вкл/выкл</div>
          </div>
        </div>
      </div>
      <div class="ka-foot" data-see-box><div data-meter data-see="stat"></div><div data-state data-see="stat"></div><button type="button" class="ka-reset" data-reset data-see="reset">Сбросить этот профиль</button></div>`;

    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'wheel', 'keydown', 'keyup', 'touchstart', 'touchend']) {
      pop.addEventListener(ev, (e) => e.stopPropagation());
    }
    pop.querySelector('[data-master]').addEventListener('change', (e) => { S.master = e.target.checked; onAnyChange(); if (S.master) resumeOwn(); });
    pop.querySelectorAll('[data-mode]').forEach((b) => b.addEventListener('click', () => { S.mode = b.dataset.mode; onAnyChange(); }));
    pop.querySelectorAll('[data-on]').forEach((c) => c.addEventListener('change', () => { S[activeProfile()][c.dataset.on].on = c.checked; onAnyChange(); }));
    pop.querySelectorAll('[data-str]').forEach((r) => {
      r.addEventListener('input', () => { const [o, k] = slot(r.dataset.str); o[k] = +r.value; onAnyChange(); });
      r.addEventListener('dblclick', () => { const [o, k] = slot(r.dataset.str), [d] = slot(r.dataset.str, DEFAULTS); o[k] = d[k]; onAnyChange(); });
    });
    pop.querySelector('[data-scream]').addEventListener('change', (e) => { S[activeProfile()].night.scream = e.target.checked; onAnyChange(); });
    pop.querySelector('[data-reset]').addEventListener('click', () => { S[activeProfile()] = JSON.parse(JSON.stringify(DEFAULTS[activeProfile()])); onAnyChange(); });
    const hold = pop.querySelector('[data-hold]');
    const setHold = (v) => { holdOrig(v); hold.classList.toggle('on', v); };
    hold.addEventListener('pointerdown', (e) => { hold.setPointerCapture && e.pointerId != null && hold.setPointerCapture(e.pointerId); setHold(true); });
    for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) hold.addEventListener(ev, () => setHold(false));
    SEE.watch(pop, () => activeProfile());
    return pop;
  }

  function holdOrig(v) {
    for (const e of engines.values()) { e.hold = v; try { e.mix(); } catch (er) { /* ничего *∕ } }
  }

  function syncUi() {
    if (!ui) return;
    const { pop, btn } = ui;
    const prof = activeProfile(), P = S[prof];
    pop.querySelector('[data-master]').checked = S.master;
    pop.querySelector('.ka-body').classList.toggle('ka-off', !S.master);
    pop.querySelectorAll('[data-mode]').forEach((b) => b.classList.toggle('on', b.dataset.mode === S.mode));
    pop.querySelector('[data-prof]').innerHTML = `Сейчас: <b>${PNAME[prof]}</b>`;
    for (const f of FEATS) {
      const row = pop.querySelector(`[data-feat="${f.k}"]`);
      const on = P[f.k].on;
      row.querySelector(`[data-on="${f.k}"]`).checked = !!on;
      row.classList.toggle('ka-off', !on);
    }
    for (const r of pop.querySelectorAll('[data-str]')) {
      const k = r.dataset.str, [o, key] = slot(k), v = o[key];
      if (document.activeElement !== r) r.value = v;
      pop.querySelector(`[data-v="${k}"]`).textContent = k === 'lift' ? `${v ? '+' : ''}${v} дБ` : v + '%';
    }
    pop.querySelector('[data-scream]').checked = !!P.night.scream;
    const sf = pop.querySelector('[data-feat="space"]');
    const sp = SPACE[prof];
    sf.querySelector('[data-name]').textContent = sp.name;
    sf.querySelector('[data-end0]').textContent = sp.ends[0];
    sf.querySelector('[data-end1]').textContent = sp.ends[1];
    sf.querySelector('[data-line]').textContent = sp.line;
    sf.querySelector('[data-short]').textContent = sp.short;
    btn.classList.toggle('is-on', S.master);
    btn.title = S.master ? `Звук (${MOD}X вкл/выкл, ${MOD}N ровная громкость)` : `Улучшение звука выключено. Включить: ${MOD}X`;
    btn.classList.toggle('is-err', !!(curEngine() && curEngine().chainErr));
    updateFoot();
  }

  const curEngine = () => (curVideo ? engines.get(curVideo) : null) || null;
  const fmt = (x) => (x === -Infinity || x == null ? '−∞' : x.toFixed(1).replace('-', '−'));

  // «Сейчас»: дорожка, что на выходе, что делает обработка. Только измеренное: чего не знаем, того нет. Звук ради цифр не забираем.
  // Зовут 10 раз в секунду: числа переписываем раз в секунду (или когда что-то переключили), чаще двигаются только полоски
  let now = { at: 0, key: '', bars: [] };
  // прижато и лимитер из worklet, поднято = добавка ночного режима минус прижатое
  const levels = (e) => { const g = e.meter().gr, mk = g.mk || 0; return [-g.lev, mk + g.lev, -g.lim].map((db) => (isFinite(db) && db > 0 ? db : 0)); };
  function updateNow(e) {
    let box = ui.pop.querySelector('.ka-now');
    if (!box) { box = document.createElement('div'); box.className = 'ka-now'; ui.pop.querySelector('[data-side]').append(box); now.key = ''; }
    const p = S[activeProfile()], t0 = performance.now(), key = [!!e, activeProfile(), p.night.on].join();
    const db = e ? levels(e) : [];
    now.bars.forEach((b, i) => { b.fill.style.width = Math.min(100, (db[i] || 0) / 18 * 100) + '%'; });
    if (key === now.key && t0 - now.at < 1000) return;
    now = { at: t0, key, bars: [] };
    let t = null;
    try { t = UW.__uniplayer.track(); } catch (x) { /* не наш Плеер: о дорожке не знаем *∕ }
    const rows = [];
    if (t) rows.push(['Дорожка', [t.name, t.codec, t.channels, t.bitrate ? Math.round(t.bitrate / 1000) + ' кбит/с' : ''].filter(Boolean).join(' · ')]);
    if (e) {
      const c = e.ctx;
      rows.push(['На выходе', `${chanName(c.destination.channelCount)} · ${String(c.sampleRate / 1000).replace('.', ',')} кГц`]);
      rows.push(['Задержка', `${e.latencyMs().out.toFixed(0)} мс`]);
      rows.push(['Где слушаете', `${activeProfile() === 'hp' ? 'Наушники' : 'Телевизор'} · ровная громкость ${p.night.on ? 'вкл' : 'выкл'}`]);
    } else rows.push(['Улучшение звука', 'выключено']);
    box.textContent = '';
    for (const [k, v] of rows) {
      if (!v) continue;
      const r = document.createElement('div'), b = document.createElement('b');
      b.textContent = k; r.append(b, document.createTextNode(v)); box.append(r);
    }
    db.forEach((v, i) => {
      const r = document.createElement('div'), b = document.createElement('b'), bar = document.createElement('i'), fill = document.createElement('i');
      r.className = 'ka-bar'; b.textContent = ['прижато', 'поднято', 'лимитер'][i]; fill.style.width = Math.min(100, v / 18 * 100) + '%'; bar.append(fill);
      r.append(b, bar, document.createTextNode(v.toFixed(1).replace('.', ',') + ' дБ')); box.append(r);
      now.bars.push({ fill });
    });
  }
  const chanName = (n) => ({ 1: '1.0', 2: '2.0', 6: '5.1', 8: '7.1' })[n] || n + ' кан.';

  function updateFoot() {
    if (!ui) return;
    const e = curEngine();
    const m = ui.pop.querySelector('[data-meter]'), s = ui.pop.querySelector('[data-state]');
    updateNow(e);
    if (!e) {
      m.textContent = '';
      s.textContent = !hooked ? 'Перехват Web Audio не установился' : curVideo && !needed(curVideo) ? 'Обрабатывать нечего: звук идёт напрямую' : `Ждём запуска видео… ${lastNote}`;
      return;
    }
    const lv = e.meter(), lt = e.latencyMs();
    m.innerHTML = `Вход: ${fmt(lv.inp[0])} / пик ${fmt(lv.inp[1])} дБ<br>Выход: ${fmt(lv.out[0])} / пик ${fmt(lv.out[1])} дБ<br>` +
      `Ровная громкость: выравнивание ${fmt(lv.gr.lev)} дБ, лимитер ${fmt(lv.gr.lim)} дБ`;
    const src = e.kind === 'page' ? 'перехвачен источник плеера' : (e.bridge ? 'свой источник + мост к странице' : 'создан наш источник');
    const err = e.chainErr ? `<span class="err">обход: ${e.chainErr}</span><br>` : '';
    const mode = e.chain ? (e.chain.mode === 'worklet' ? 'AudioWorklet' : `запасной режим (компрессоры): ${e.chain.fallbackReason}`) : 'цепочка собирается';
    s.innerHTML = `${err}${src}<br>AudioContext: ${e.ctx.state} · ${mode}<br>Задержка вывода ${lt.out.toFixed(0)} мс, от нас +${lt.ours} мс`;
  }

  let noteSound = null;              // журнал Плеера (ставит сборка)
  function onAnyChange() {
    save();
    if (noteSound) noteSound();
    syncUi();
    for (const e of engines.values()) e.refresh();
    resumeOwn();      // включили «Ночь» и подобное: теперь звук нужен
  }

  function openPop(v) {
    ui.pop.classList.toggle('open', v);
    if (v) syncUi();
  }

    // ======================================================================
  // Плеер
  // ======================================================================
  // claimed = Плеер занял страницу. Пока он собирается (нет video/root), ничего не делаем.
  const UW = (typeof unsafeWindow !== 'undefined' && unsafeWindow) || window;
  const HOST = {
    up() { try { const u = UW.__uniplayer; return u && u.claimed && u.contract ? u : null; } catch (e) { return null; } },
    find() { const u = HOST.up(); return u && u.video && u.root ? { up: u, root: u.root, video: u.video } : null; },
    // строка в меню «Улучшения» (toggle = выключатель в строке); false = меню ещё нет, пробуем позже
    addButton(h, btn, name, index, toggle) {
      h.up.addButton({ name, index, html: btn, toggle });
      return btn.isConnected;
    },
    // панель внутри плеера: события не доходят до него (клик не ставит паузу), колесо не меняет громкость (.up-ext)
    isolate(pop) {
      pop.classList.add('up-ext');
      for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'click', 'dblclick', 'contextmenu', 'touchstart']) pop.addEventListener(ev, (e) => e.stopPropagation());
    },
  };

  function mountUi(h) {
    const player = h.root;
    if (ui && ui.player === player && ui.btn.isConnected && player.contains(ui.pop)) return;
    if (ui) { ui.btn.remove(); ui.pop.remove(); }
    const btn = document.createElement('div');
    btn.className = 'ka-btn';
    btn.setAttribute('aria-label', 'Звук');
    btn.title = `Звук (${MOD}X вкл/выкл, ${MOD}N ровная громкость)`;
    btn.innerHTML = rkIcon('sound');
    for (const ev of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'dblclick']) btn.addEventListener(ev, (e) => e.stopPropagation());
    btn.addEventListener('click', (e) => { e.stopPropagation(); openPop(!ui.pop.classList.contains('open')); });
    if (!HOST.addButton(h, btn, 'a-ka', 11, toggleMaster)) return;
    const pop = buildPop();
    HOST.isolate(pop);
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
    let t = ui.player.querySelector('.ka-toast');
    if (!t) { t = document.createElement('div'); t.className = 'ka-toast'; ui.player.appendChild(t); }
    t.textContent = text;
    clearTimeout(toast.timer);
    toast.timer = setTimeout(() => t.remove(), 1200);
  }

  // ⌥X и выключатель в «Улучшениях»
  function toggleMaster() { S.master = !S.master; onAnyChange(); if (S.master) resumeOwn(); toast(S.master ? 'Звук: обработка вкл' : 'Звук: оригинал'); }

  LIFE.listen(window, 'keydown', (e) => {
    const t = e.target;
    if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
    if (e.code === 'Escape' && ui && ui.pop.classList.contains('open')) { openPop(false); return; }
    if (!e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return;
    if (e.code === 'KeyX') toggleMaster();
    else if (e.code === 'KeyN' && !S.master) toast(`Сначала включите улучшение звука: ${MOD}X`);
    else if (e.code === 'KeyN') {
      const n = S[activeProfile()].night;
      n.on = !n.on;
      onAnyChange(); toast(n.on ? 'Ровная громкость: вкл' : 'Ровная громкость: выкл');
    } else return;
    e.preventDefault();
    e.stopImmediatePropagation();
  }, true);

  // ======================================================================
  // Слежение за плеером
  // ======================================================================
  function bindVideo(v) {
    if (v.__rkaBound) return;
    v.__rkaBound = true;
    // Свой источник создаём не сразу: даём странице шанс создать свой (тогда перехватим его)
    const go = () => {
      if (engines.has(v) || v.__rkaTimer) return;
      v.__rkaTimer = setTimeout(() => {
        v.__rkaTimer = 0; v.__rkaTried = true;
        if (!v.paused) ensureOwn(v).then(() => { const e = engines.get(v); if (e) e.refresh(); });
      }, OWN_DELAY_MS);
    };
    v.addEventListener('playing', go);
    // Пауза: граф Web Audio крутит рендер-квант 375 раз в с и на тишине (~6 п.п. ядра в замерах), поэтому наш контекст усыпляем; play будит
    v.addEventListener('play', wakeOwn);
    v.addEventListener('playing', wakeOwn);
    v.addEventListener('pause', () => armSleep(v));
    v.addEventListener('ended', () => armSleep(v));
    v.addEventListener('volumechange', () => { const e = engines.get(v); if (e) e.refresh(); else resumeOwn(); });
    if (!v.paused) go();
  }
  // Сон нашего контекста: только когда ВСЕ видео с нашими источниками на паузе (или закончились); чужие контексты страницы не трогаем
  let sleepTimer = 0;
  function armSleep(v) {
    clearTimeout(sleepTimer);
    if (!ownCtx || ownCtx.state !== 'running') return;
    sleepTimer = setTimeout(() => {
      sleepTimer = 0;
      if (!ownCtx || ownCtx.state !== 'running') return;
      for (const e of engines.values()) if (e.ctx === ownCtx && !e.video.paused) return;
      sleeping = true;
      ownCtx.suspend().catch(() => { sleeping = false; });
    }, SLEEP_MS);
  }
  function wakeOwn() {
    clearTimeout(sleepTimer); sleepTimer = 0;
    if (ownCtx && (ownCtx.state === 'suspended' || sleeping)) { sleeping = false; ownCtx.resume().catch(() => {}); }
  }
  const resumeOwn = () => {
    if (ownCtx && ownCtx.state === 'suspended' && !sleeping) ownCtx.resume().catch(() => {});
    const v = curVideo;
    if (v && v.__rkaTried && !v.paused && !engines.has(v)) ensureOwn(v).then(() => { const e = engines.get(v); if (e) e.refresh(); });   // только после выдержки: страница могла ещё создать свой источник
  };
  for (const ev of ['pointerdown', 'keydown']) LIFE.listen(window, ev, resumeOwn, true);

  function tick() {
    const h = HOST.find();
    if (!h) return;
    mountUi(h);
    const v = h.video;
    if (v) { curVideo = v; bindVideo(v); }
    // громкость плеера: освежаем параметры
    for (const e of engines.values()) e.refresh();
    if (ownCtx && ownCtx.state === 'suspended' && curVideo && !curVideo.paused) { sleeping = false; ownCtx.resume().catch(() => {}); }
  }
  LIFE.setInterval(tick, 1000);
  LIFE.setInterval(() => { if (ui && ui.pop.classList.contains('open')) updateFoot(); }, 100);

  GM_addValueChangeListener('audio1', (_k, _o, v) => {
    if (!v) return;
    muteSave = true;
    try { S = mergeDeep(DEFAULTS, v); if (S.mode !== 'tv') S.mode = 'hp'; if (S.master) resumeOwn(); onAnyChange(); } finally { muteSave = false; }
  });
  // Источник из <video> забирается навсегда, вернуть его браузер не даёт. Выключенный доп пропускает звук прямо, без обработки и задержки.
  const settle = () => { for (const e of engines.values()) { e.hold = false; e.refresh(); try { e.vd.delayTime.setTargetAtTime(frcLagMs() / 1000, e.ctx.currentTime, 0.12); } catch (x) { /* ignore *∕ } } };
  // Плеер предлагает «Исправить глухую озвучку», только пока доп обрабатывает звук: он и вносит поправку
  let timbreOff = null;
  const offerTimbre = () => {
    if (!LIFE.live || !S.master) {
      if (timbreOff) timbreOff();
      timbreOff = null; timbre = null;
      return;
    }
    const u = UW.__uniplayer;
    if (timbreOff || !u || !u.addTimbre) return;      // Плеер постарше поправку не считает
    timbreOff = u.addTimbre((t) => {
      timbre = t;
      for (const e of engines.values()) e.refresh();
      if (t) resumeOwn();
    });
  };
  LIFE.hook({
    off() {
      if (ui) { ui.btn.remove(); ui.pop.remove(); ui = null; }
      delete window.__kaSnd;
      offerTimbre();
      settle();
      // таймер засыпания выключен вместе с допом, поэтому усыпляем сразу; пока наше видео играет, звук идёт через этот контекст
      const playing = [...engines.values()].some((e) => e.ctx === ownCtx && e.video.isConnected && !e.video.paused);
      if (ownCtx && ownCtx.state === 'running' && !playing) { sleeping = true; ownCtx.suspend().catch(() => { sleeping = false; }); }
    },
    on() {
      ownBridge('__kaSnd', LIFE.snd);
      offerTimbre(); tick(); settle();
      if (curVideo && !curVideo.paused) wakeOwn();
      if (curVideo && !curVideo.paused) ensureOwn(curVideo).then(settle);
    },
  });
  try {
    UW.__uniplayer.on('original', ({ voice }) => {
      voiceAsk = clamp(+voice || 0, 0, 100);
      if (!LIFE.live) return;
      for (const e of engines.values()) e.refresh();
      if (voiceAsk) resumeOwn();
    });
  } catch (e) { /* плеер сайта: просить некому *∕ }
  // другой фильм или серия в том же <video>: качество и озвучка меняют только источник
  try {
    let film = (UW.__uniplayer.media || {}).id;
    UW.__uniplayer.on('source', ({ media }) => {
      if (media.id === film) return;
      film = media.id;
      for (const e of engines.values()) if (e.chain) e.chain.newFilm();
    });
  } catch (e) { /* плеер сайта: событий нет *∕ }
  // журнал просадок Плеера: переключатели и состояние звука. ход = сколько секунд звука прошло за секунду часов (1 = ровно)
  const flat = () => { const p = S[S.mode]; return { обработка: S.master, наушники: S.mode === 'hp', громче: p.lift > 0, 'ровная громкость': p.night.on, речь: p.speech.on, 'мягкие с': p.ess.on, тихий: p.quiet.on, колонки: p.space.on, бас: p.bass.on }; };
  let was = flat(), clock = null;
  const note = (what, data) => { try { UW.__uniplayer.journal.add('звук', what, data); } catch (e) { /* журнала нет *∕ } };
  // список устройств меняется, когда надели или сняли наушники; названий устройств не читаем
  try { navigator.mediaDevices.addEventListener('devicechange', () => { const c = ownCtx; note('смена устройств', c ? { контекст: c.state, частота: c.sampleRate, задержка_мс: Math.round((c.outputLatency || 0) * 1000) } : {}); }); } catch (e) { /* не HTTPS *∕ }
  const underruns = (c) => { try { const n = c.playbackStats.underrunEvents; return typeof n === 'number' ? n : null; } catch (e) { return null; } };
  noteSound = () => {
    offerTimbre();      // выключатель всего звука (⌥X) убирает и поправку
    const now = flat();
    for (const k in now) if (now[k] !== was[k]) { try { UW.__uniplayer.journal.add('звук', k + (now[k] ? ': вкл' : ': выкл')); } catch (e) { /* журнала нет *∕ } }
    was = now;
  };
  // peek: панель Плеера только смотрит, счёт срывов и хода остаётся за журналом
  const probe = (peek) => {
    const e = engines.get(curVideo) || engines.values().next().value;
    if (!e) return { вкл: LIFE.live, контекст: 'нет' };
    const c = e.ctx, now = performance.now(), last = clock;
    const u = underruns(c);
    if (peek !== true) clock = { c, t: c.currentTime, now, u };
    const r = { вкл: LIFE.live, контекст: c.state, частота: c.sampleRate, задержка_мс: Math.round((c.outputLatency || 0) * 1000), обработка: !!e.chain && !e.parked };
    if (u !== null) r.срывов_всего = u;
    if (r.обработка) {
      const p = S[activeProfile()], g = e.meter().gr;
      r.выключено = [!p.night.on && 'ровная громкость', !p.speech.on && 'речь', !p.ess.on && 'мягкие «с»', !p.quiet.on && 'тихий режим', !p.space.on && (activeProfile() === 'hp' ? 'как из колонок' : 'шире'), !p.bass.on && 'бас'].filter(Boolean).join(', ');
      const lift = S.master ? p.lift : 0;
      r.что = [lift > 0 && '«Громче» +' + lift + ' дБ', p.night.on && 'ровная громкость', p.speech.on && 'речь', p.ess.on && 'мягкие «с»' + (g.ess < -0.5 ? ' −' + Math.round(-g.ess) + ' дБ' : ''), p.space.on && (activeProfile() === 'hp' ? 'звук как из колонок' : 'шире звучание'), p.bass.on && 'бас'].filter(Boolean).join(', ');
      // итог ровной громкости и «Громче»: добавленная громкость минус то, что прижато сейчас
      const db = (g.lev || 0) + (g.mk || 0);
      if ((p.night.on || lift > 0) && isFinite(db)) r.дб = Math.round(db * 10) / 10;
    }
    if (peek !== true && last && last.c === c && u !== null && last.u !== null) { r.срывы = u - last.u; if (r.срывы > 0) r.плохо = true; }
    if (peek !== true && last && last.c === c && now - last.now < 11500) { r.ход = (c.currentTime - last.t) * 1000 / (now - last.now); if (Math.abs(r.ход - 1) > 0.03) r.плохо = true; }
    return r;
  };
  // новому плееру (пересобран на той же странице) предлагаем поправку заново
  try { UW.__uniplayer.on('ready', () => { if (timbreOff) timbreOff(); timbreOff = null; offerTimbre(); }); } catch (e) { /* плеер сайта *∕ }
  offerTimbre();
  try { UW.__uniplayer.journal.probe('звук', probe); } catch (e) { /* старый Плеер без журнала *∕ }
  tick();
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
rikiAddon(R, { api: 2, title: 'Звук', icon: 'sound', key: 'on', buttons: [['btn', '.up-row-a-ka']], run(life) { LIFE = life; run('audio'); } });

*/};
  const text = (f) => { const t = f.toString(); return t.slice(t.indexOf('/*') + 2, t.lastIndexOf('*/')).replaceAll('*\u2215', '*/'); };
  const go = function () {
  let f;
  try { f = new Function("GM_getValue", "GM_setValue", "GM_listValues", "GM_deleteValue", "GM_addValueChangeListener", "GM_registerMenuCommand", "GM_openInTab", "PAGE_CODE", text(CODE)); } catch (e) { console.error('[Плеер: звук] не запустился:', e); return; }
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
