// ==UserScript==
// @name         Krasview: редизайн
// @namespace    krasview.redesign
// @version      2.8.6
// @description  Тёмная и светлая темы, новая раскладка каталога и страницы видео (меню слева, карточки 2:3, плашки качества и оценок, постеры Кинопоиска), встроенная блокировка рекламы и быстрый старт видео. Для zseek, smartkino, sersoap, hlamer, qanime. Настройки: https://example.com/RikiLucy7
// @author       RikiLucy7
// @homepageURL  https://example.com/RikiLucy7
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
// @connect      zseek.ru
// @connect      smartkino.ru
// @connect      sersoap.ru
// @connect      hlamer.ru
// @connect      krasview.ru
// @connect      qanime.ru
// @connect      rating.kinopoisk.ru
// @connect      st.kp.yandex.net
// @connect      avatars.mds.yandex.net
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
// @updateURL    https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/krasview-redesign.user.js
// @downloadURL  https://raw.githubusercontent.com/rikilucy7/makeover/main/dist/krasview-redesign.user.js
// ==/UserScript==

/*
 * Krasview: редизайн = тема + раскладка + скорость в одном файле (собрано tools/build-redesign.py, не править руками).
 * Порядок запуска: тема (стиль первым ребёнком <html>) -> раскладка (и блокировка рекламы) -> прогрев видео.
 * Плеер в сборку не входит: если он стоит, прогрев уступает ему сам.
 */

(function () {
  // во фрейме работаем только в своём: Krasview, фильм поверх каталога (тот же домен, id kvl-film)
  if (window.top !== window.self) {
    let f = null; try { f = window.frameElement; } catch (e) { /* чужой домен */ }
    if (!f || f.id !== 'kvl-film' || !/(^|\.)(zseek|smartkino|sersoap|hlamer|krasview|qanime)\.ru$/.test(location.hostname)) return;
  }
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
const R = rikiInit(Object.assign({ name: "Krasview: редизайн", version: "2.8.6" }, {
    id: 'krasview-redesign', icon: 'M3 5h18v14H3zM8 5v14M16 5v14M3 12h5M16 12h5', order: 2,
    shared: [],
    sections: [
      { title: 'Вид', items: [
        { key: 'theme', type: 'bool', def: true, label: 'Тёмная и светлая темы' },
        { key: 'mode', gm: 'mode', type: 'choice', def: 'auto', live: true, needs: 'theme', label: 'Тема сайта', options: [['auto', 'Как в системе'], ['light', 'Светлая'], ['dark', 'Тёмная']] },
        { key: 'hideChrome', gm: 'hideChrome', type: 'bool', def: true, needs: 'theme', label: 'Скрыть шапку и подвал сайта' },
        { key: 'side', gm: 'side', type: 'bool', def: true, label: 'Меню слева и поиск сверху' },
        { key: 'pinned', gm: 'kvs-pinned', type: 'bool', def: false, needs: 'side', label: 'Держать меню раскрытым', hint: 'Клавиши ⌘B или Ctrl+B.' },
      ] },
      { title: 'Каталог', items: [
        { key: 'cards', gm: 'cards', type: 'bool', def: true, label: 'Карточки с постерами, оценками и качеством' },
        { key: 'direct', gm: 'direct', type: 'bool', def: true, label: 'Открывать фильм сразу, без страницы описания' },
        { key: 'filmframe', gm: 'filmframe', type: 'bool', def: true, needs: 'direct', label: 'Открывать фильм поверх каталога', hint: 'Каталог остаётся на месте, «Назад» закрывает фильм. Каталоги переезжают с zseek.ru: фильмы на smartkino.ru, сериалы на sersoap.ru, аниме на qanime.ru. Фильтр по тегам там надо выбрать заново.' },
        { key: 'nocam', gm: 'nocam', type: 'bool', def: false, needs: 'cards', label: 'Скрывать экранки и удалённое' },
        { key: 'forget', type: 'action', label: 'Забыть, на какой серии остановились', button: 'Забыть', confirm: 'Точно забыть? Нажмите ещё раз', run() { R.gm('').GM_setValue('last', {}); return 'Готово: сериалы откроются с первой серии'; } },
      ] },
      { title: 'Страница видео', items: [
        { key: 'layout', gm: 'layout', type: 'bool', def: true, label: 'Новая раскладка страницы' },
        { key: 'warm', gm: 'warm', type: 'bool', def: true, label: 'Быстрый старт видео', hint: 'Начало фильма загружается заранее, около 0,7 МБ на страницу.' },
      ] },
      { title: 'Реклама', items: [
        { key: 'adb', gm: 'adb', type: 'bool', def: true, label: 'Не загружать рекламу и счётчики' },
      ] },
    ],
  }));
R.menu();
if (R.off) return;   // выключен на странице настроек: дальше ни стилей, ни слушателей, ни запросов
if (R.page) return;
if (window.top === window.self && /(^|\.)zseek\.ru$/.test(location.hostname) && R.val('filmframe') && R.val('direct')) {
  const m = /^\/(movie|series|anime)(\/|$)/.exec(location.pathname);
  let back = false; try { back = performance.getEntriesByType('navigation')[0].type === 'back_forward'; } catch (e) { /* ignore */ }
  if (m && !back) { location.replace('https://' + { '/movie': 'smartkino.ru', '/series': 'sersoap.ru', '/anime': 'qanime.ru' }['/' + m[1]] + location.pathname + location.search + location.hash); return; }
}
const GM_xhr0 = GM_xmlhttpRequest;
function rikiXhr(o) {
  const host = /^https:\/\/([a-z0-9.-]+)(?:[/?#]|$)/.exec(o.url), ok = ["zseek.ru", "smartkino.ru", "sersoap.ru", "hlamer.ru", "krasview.ru", "qanime.ru", "rating.kinopoisk.ru", "st.kp.yandex.net", "avatars.mds.yandex.net"];
  let good = false;
  if (host) for (let i = 0; i < ok.length; i++) { const h = host[1], d = h.length - ok[i].length; if (h === ok[i] || (d > 0 && h[d - 1] === '.' && h.slice(d) === ok[i])) good = true; }
  if (!good) { console.warn('[' + R.id + '] запрос не разрешён:', o.url); if (o.onerror) o.onerror({ error: 'address' }); return { abort() {} }; }
  return GM_xhr0(o);
}
const CREDIT = "сделано RikiLucy7";   // подпись в самом низу страницы; пусто = без подписи
const CREDIT_URL = "https://t.me/RikiLucy7";
const MODULES = {};

// ---------------------------------------------------------------------- модуль: theme
MODULES.theme = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';

  function main() {
    // Сайт один, а доменов несколько (zseek, smartkino, sersoap, hlamer); разметка и
    // krasview.min.css везде одинаковые. У сайта нет ни CSS-переменных, ни своей темы,
    // поэтому перекрашиваем «в лоб»: свои переменные --kv-* + переопределение правил сайта.
    // Выбор темы хранится через GM_setValue, то есть общий для всех доменов.

    const html = document.documentElement;
    const KEY = 'mode';
    const MODES = ['auto', 'dark', 'light'];
    const NAMES = { auto: 'Авто', dark: 'Тёмная', light: 'Светлая' };
    const sysDark = window.matchMedia('(prefers-color-scheme: dark)');

    let btn = null;  // кнопка темы (появится после разбора шапки)
    let mode = GM_getValue(KEY, 'auto');
    if (!MODES.includes(mode)) mode = 'auto';

    // ======================================================================
    // Стили
    // ======================================================================
    // Палитры согласованы с Kinopub: тёмная «почти чёрная», светлая контрастная.
    // Акцент — синий (из родных ссылок Krasview), зелёный «ок» и розовый как у сайта.
    const CSS = `
    /* ---------- переменные ---------- */
    html[data-kvt=dark] {
      --kv-bg: #08080a;          /* фон страницы */
      --kv-surface: #0e0e11;     /* карточка с контентом */
      --kv-surface-2: #17171b;   /* вложенные блоки, поля */
      --kv-surface-3: #232328;   /* наведение, заглушки */
      --kv-line: rgba(255,255,255,.075);
      --kv-line-2: rgba(255,255,255,.16);
      --kv-text: #dcdde1;
      --kv-text-2: #a3a4ad;
      --kv-text-3: #8d8e98;
      --kv-link: #6ea8ff;
      --kv-link-hover: #9bc3ff;
      --kv-pink: #ff6f9c;
      --kv-ok: #3fbf84;
      --kv-err: #ff7b7b;
      --kv-warn: #f0b94a;
      --kv-hdr: rgba(11,11,14,.92);
      --kv-hdr-2: #17171b;
      --kv-hdr-line: rgba(255,255,255,.09);
      --kv-hdr-text: #dfe2e8;
      --kv-btn-ok: #12794d;
      --kv-btn-i: #2563d0;
      --kv-btn-err: #c62828;
      --kv-btn-gold: #9c6200;
      --kv-shadow: 0 10px 28px rgba(0,0,0,.55);
      --kv-search: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 16 16' fill='none' stroke='%238d8e98' stroke-width='1.8' stroke-linecap='round'%3E%3Ccircle cx='7' cy='7' r='4.8'/%3E%3Cpath d='M10.6 10.6L14 14'/%3E%3C/svg%3E");
      color-scheme: dark;
    }
    html[data-kvt=light] {
      --kv-bg: #f0f0f3;
      --kv-surface: #ffffff;
      --kv-surface-2: #f6f6f8;
      --kv-surface-3: #e2e2e7;
      --kv-line: rgba(0,0,0,.1);
      --kv-line-2: rgba(0,0,0,.2);
      --kv-text: #101013;
      --kv-text-2: #4e4f58;
      --kv-text-3: #5e5f69;
      --kv-link: #1b5fc7;
      --kv-link-hover: #0f47a0;
      --kv-pink: #b8165a;
      --kv-ok: #0a7345;
      --kv-err: #b92424;
      --kv-warn: #85530a;
      --kv-hdr: rgba(27,32,43,.97);
      --kv-hdr-2: #262c39;
      --kv-hdr-line: rgba(255,255,255,.1);
      --kv-hdr-text: #dfe2e8;
      --kv-btn-ok: #0a7345;
      --kv-btn-i: #1b5fc7;
      --kv-btn-err: #c62828;
      --kv-btn-gold: #85530a;
      --kv-shadow: 0 10px 28px rgba(0,0,0,.13);
      --kv-search: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='16' height='16' viewBox='0 0 16 16' fill='none' stroke='%235e5f69' stroke-width='1.8' stroke-linecap='round'%3E%3Ccircle cx='7' cy='7' r='4.8'/%3E%3Cpath d='M10.6 10.6L14 14'/%3E%3C/svg%3E");
      color-scheme: light;
    }
    html[data-kvt] { background: var(--kv-bg); }

    /* ---------- база ---------- */
    body, #body {
      background: var(--kv-bg) !important;   /* заодно убирает рекламный «скин» из inline-стиля */
      color: var(--kv-text);
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
    }
    a:link, a:visited { color: var(--kv-link); }
    a:hover { color: var(--kv-link-hover); }
    a.js { border-bottom-color: currentColor; }
    a.j:link, a.j:visited, a.j:hover { color: var(--kv-ok); border-bottom-color: var(--kv-ok); }
    a.mod:link, a.mod:visited { color: var(--kv-ok); }
    a.mod-series:link, a.mod-series:visited { color: #b58cf0; }
    a.adm:link, a.adm:visited { color: var(--kv-err); }
    a.i { color: inherit !important; }
    a:focus-visible, button:focus-visible, input:focus-visible, select:focus-visible, textarea:focus-visible,
    [tabindex]:focus-visible { outline: 2px solid var(--kv-link); outline-offset: 2px; border-radius: 3px; }
    ::selection { background: rgba(110,168,255,.35); color: inherit; }
    h2, h2 span, h2 a, h2 a:link, h2 a:visited { color: var(--kv-text-2); }
    small, .small, .gray, small.overlink a { color: var(--kv-text-3); }
    small.overlink a:visited { color: inherit; }
    .pale { color: var(--kv-text-3) !important; }
    .pink { color: var(--kv-pink); }
    .gold { color: var(--kv-warn); }
    small.on, span.p { color: var(--kv-ok) !important; }
    span.m { color: var(--kv-err) !important; }
    span.g { color: var(--kv-text-2) !important; }
    span.pale { color: var(--kv-text-3) !important; }
    div.hr, div.hr2 { border-top-color: var(--kv-line); }
    .free { background: #2a7a07; }
    .new { background: #b32020; }
    #scrollup { color: var(--kv-text-2); }
    #scrollup:hover { color: var(--kv-text); background-color: var(--kv-surface-3); box-shadow: none; }
    .tooltip { background: #000; color: #fff; }

    /* фон самого <html>: закрашивает холст ещё до появления <body> (меньше вспышка при переходах) */
    html[data-kvt] { background: var(--kv-bg) !important; }

    /* iframe (плеер, реклама) не должны получать непрозрачный белый фон из-за color-scheme страницы */
    iframe { color-scheme: normal; }

    /* плашка рейтинга IMDb (подгружается чужим скриптом, рассчитана на светлый фон) */
    .imdbRatingPlugin { display: inline-block; background: #fff; border-radius: 4px; padding: 2px 4px; }
    .imdbRatingPlugin span, .imdbRatingPlugin div { color: #1a1a1a !important; }

    /* ---------- шапка (тёмная в обеих темах: логотип белый) ---------- */
    #user-bar, #user-bar.x-bg-black {
      background: var(--kv-hdr) !important;
      color: var(--kv-hdr-text);
      box-shadow: 0 1px 0 var(--kv-hdr-line), 0 6px 20px rgba(0,0,0,.18);
      -webkit-backdrop-filter: saturate(1.4) blur(10px);
      backdrop-filter: saturate(1.4) blur(10px);
    }
    #user-bar a, #user-bar a:link, #user-bar a:visited { color: var(--kv-hdr-text); }
    #user-bar a:hover { color: #fff; }
    #user-bar .links a em, #user-bar .links-dropdown a em,
    #user-bar.x-bg-black .links a em, #user-bar.x-bg-black .links-dropdown a em { background: var(--kv-btn-i); color: #fff; }
    #user-bar .dropdown-active, #user-bar.x-bg-black .links-dropdown:hover { background-color: var(--kv-hdr-2); }
    #user-bar .dropdown, #user-bar.x-bg-black .dropdown { background: var(--kv-hdr-2); box-shadow: 0 8px 20px rgba(0,0,0,.35); }
    #user-bar .dropdown div:first-child, #user-bar .dropdown-wide div:first-of-type { border-color: var(--kv-hdr-line); }
    .popup-new-message { background: var(--kv-hdr-2); color: var(--kv-hdr-text); }
    .popup-new-message .user-small a { color: #8ec0ff; }

    /* ---------- меню разделов ---------- */
    #nav {
      background: var(--kv-surface); border: 1px solid var(--kv-line); border-bottom-color: var(--kv-line);
      border-radius: 10px;
    }
    #nav > li > a, #nav > li > a:link, #nav > li > a:visited { color: var(--kv-text-2); }
    #nav > li > a:hover, #nav > li > a.hover { color: var(--kv-text); text-decoration: none; }
    #nav li > a.s:visited, #nav > li > a.s:link {
      background: none; color: var(--kv-text); font-weight: 600;
      box-shadow: inset 0 -2px 0 var(--kv-link);
    }
    #nav-dropdown > a.s, #nav-dropdown > a:hover { color: var(--kv-text) !important; }
    #nav sup { color: var(--kv-pink); }
    #nav > li.age-warning a { background: #b32020; color: #fff; }
    #nav > li.age-warning a:hover { background: #000; }
    #nav-sub {
      background: var(--kv-surface-2); border: 1px solid var(--kv-line); border-top: 0;
      border-bottom: 3px solid var(--kv-line-2); border-radius: 0 0 10px 10px;
    }
    #nav-sub a, #nav-sub a:link, #nav-sub a:visited { color: var(--kv-text-2); }
    #nav-sub a:hover { color: var(--kv-text); background: var(--kv-surface-3); text-decoration: none; }
    #nav-sub a.s:link, #nav-sub a.s:visited { color: var(--kv-text); font-weight: 600; }
    .nav-sub-dropdown { background: var(--kv-surface-2); border-bottom-color: var(--kv-line-2); box-shadow: var(--kv-shadow); }
    .nav-sub-dropdown a, .nav-sub-dropdown a:link, .nav-sub-dropdown a:visited { color: var(--kv-text-2); }
    .nav-sub-dropdown a:hover { color: var(--kv-text); background: var(--kv-surface-3); text-decoration: none; }
    .nav-sub-dropdown li.div { border-top-color: var(--kv-line); }
    .nav-sub-dropdown li.section { color: var(--kv-text-3); background: var(--kv-surface-3); }

    /* мобильная полоса с логотипом: на светлой странице белый логотип пропал бы */
    #main-menu { background-color: var(--kv-hdr) !important; border-radius: 8px; }
    #main-menu > a, #main-menu > #menu-search, #main-menu > #vector-menu-search { background-color: #d7dae1; }
    #menu-nav span, #menu-nav span::after, #menu-nav span::before { background: #3f4656; }

    /* ---------- карточка контента ---------- */
    div.content {
      background: var(--kv-surface); border: 1px solid var(--kv-line); border-radius: 10px;
      box-shadow: 0 1px 2px rgba(0,0,0,.06);
    }
    table.main { background: transparent; }
    footer, footer.bottom { color: var(--kv-text-2); }
    footer a:link, footer a:visited { color: var(--kv-link); text-decoration: underline; }
    footer a[style*="ff6666"] { color: var(--kv-err) !important; }

    /* ---------- блоки и заголовки ---------- */
    div.block > .block-title, div.block-orange > .block-title {
      color: var(--kv-text); background: var(--kv-surface-2);
      border: 1px solid var(--kv-line); border-left: 3px solid var(--kv-link); border-radius: 6px;
    }
    div.block-orange > .block-title {
      background: color-mix(in srgb, var(--kv-warn) 14%, var(--kv-surface));
      border-color: color-mix(in srgb, var(--kv-warn) 40%, transparent); border-left-color: var(--kv-warn);
    }
    div.block > .block-title a, div.block-orange > .block-title a { font-weight: 400; }
    div.block > .block-content, div.block-orange > .block-content { background: none; }
    div.block > .block-title .plus:before { border-top-color: var(--kv-text-3); }
    div.block > .block-title .minus:before { border-bottom-color: var(--kv-text-3); }
    div.block > .block-title .minus:hover:before { border-bottom-color: var(--kv-link); }
    div.block > .block-title .plus:hover:before { border-top-color: var(--kv-link); }
    h1 { font-weight: 600; }
    div.block-side, div.counters, #video-counters, .box-info-gray, div.awards, div.payment,
    div.block-side-top, #user-photo-bg, #user-avatar-container, .thread-form, #image-uploader {
      background: var(--kv-surface-2);
    }
    div.block-side-extra, div.block-center-pale, div.block-left-pale, div.blog-announce,
    div.editor-buttons, ul.thread-type-list, .object-rating, div.payment .price, div.payment .currency {
      background: var(--kv-surface-2); color: var(--kv-text);
    }
    div.payment .pay { background-color: var(--kv-surface-3); }
    div.payment .pay-no { background-color: color-mix(in srgb, var(--kv-err) 18%, var(--kv-surface)); color: var(--kv-err); }
    .block-side i, .block-side-extra i { color: var(--kv-text-3); }
    .block-side .i-star, .block-side-extra .i-star { color: var(--kv-warn); }
    div.counter, div.counter i { color: var(--kv-text-2); }
    div.counter div, .object-rating > span:first-child { color: var(--kv-text); }
    div.tags a:link, div.tags a:visited { color: var(--kv-text); }
    div.tags a:hover { background: var(--kv-link); color: #fff; }
    #dialog-form-container, div.buttons, .video-etc { border-top-color: var(--kv-line); }
    #dialog-form-container #image-uploader { background: var(--kv-surface-2); }
    #image-uploader div.zone { border-color: var(--kv-line-2); color: var(--kv-text-3); }

    /* сообщения */
    .box-error { background: color-mix(in srgb, var(--kv-err) 16%, var(--kv-surface)); color: var(--kv-err); border-left: 3px solid var(--kv-err); border-radius: 4px; }
    .box-error span.e { color: var(--kv-err); }
    .box-info { background: color-mix(in srgb, var(--kv-link) 14%, var(--kv-surface)); color: var(--kv-link); border-left: 3px solid var(--kv-link); border-radius: 4px; }
    .box-ok { background: color-mix(in srgb, var(--kv-ok) 14%, var(--kv-surface)); color: var(--kv-ok); border-left: 3px solid var(--kv-ok); border-radius: 4px; }

    /* ---------- постеры (каналы) ---------- */
    ul.channel-gallery li, ul.channel-gallery-small li div.image, ul.video-gallery li div.image,
    ul.video-gallery-small li div.image, #tv-gallery li .image, ul.tv-gallery li .image {
      background-color: var(--kv-surface-3);
    }
    ul.channel-gallery li {
      border-radius: 8px; overflow: hidden;
      box-shadow: 0 1px 3px rgba(0,0,0,.18);
      transition: transform .18s ease, box-shadow .18s ease;
    }
    ul.channel-gallery li:hover, ul.channel-gallery li:focus-within {
      transform: translateY(-3px);
      box-shadow: 0 10px 22px rgba(0,0,0,.32);
    }
    ul.channel-gallery li > a, ul.channel-gallery li > a:link, ul.channel-gallery li > a:visited,
    ul.channel-gallery li > a:hover { color: #fff; }
    ul.channel-gallery li > a:focus-visible { outline: 3px solid var(--kv-link); outline-offset: -3px; border-radius: 8px; }

    /* ---------- видео (серии, трейлеры) ---------- */
    ul.video-gallery li div.image { border-radius: 6px; }
    ul.video-gallery li > div > a, ul.video-gallery li > div > a:link { color: var(--kv-text); }
    ul.video-gallery a:hover, ul.video-gallery li:hover a { color: var(--kv-link-hover); text-decoration: none; }
    ul.video-gallery li > div > a:visited > div.text,
    #video-side > div > ul > li > a:visited, #video-side > div > ul > li > div > a:visited { color: var(--kv-text-2); }
    ul.video-gallery li div.i, ul.video-gallery li div.ic { background: rgba(0,0,0,.72); color: #fff; }
    ul.video-gallery i { color: var(--kv-text-3); }
    ul.video-gallery li.video-last { border-color: color-mix(in srgb, var(--kv-ok) 60%, transparent); background-color: color-mix(in srgb, var(--kv-ok) 10%, transparent); border-radius: 6px; }
    li.selected div.image { border-color: var(--kv-link) !important; }
    div.video-progress-small, ul.video-gallery-converting li div.image { background: var(--kv-surface-3); }
    div.video-progress-small div { background: var(--kv-link); }

    /* ---------- сезоны / категории ---------- */
    #channel-category-line li { background: var(--kv-surface-2); border: 1px solid var(--kv-line); border-radius: 6px; overflow: hidden; }
    #channel-category-line li.selected { background: var(--kv-surface-3); border-color: var(--kv-line-2); }
    #channel-category-line li.selected a, #channel-category-line li.selected a:hover { color: var(--kv-text); background: var(--kv-surface-3); font-weight: 600; }
    #channel-category-line a, #channel-category-line a:link, #channel-category-line a:visited { color: var(--kv-text-2); }
    #channel-category-line a:hover { background: var(--kv-surface-3); color: var(--kv-text); }
    #channel-category-line li.organize-active { border-color: var(--kv-line-2); }
    #channel-category-line li.organize-over { background: var(--kv-btn-i); color: #fff; border-color: var(--kv-btn-i); }

    /* ---------- пагинация ---------- */
    .pager, .pager-tiny { background: transparent; }
    .pager a, .pager em, .pager span, .pager-tiny a, .pager-tiny em, .pager-tiny span {
      display: inline-block; padding: 2px 8px; margin: 0 1px; border-radius: 5px; font-style: normal;
    }
    .pager span, .pager-tiny span { color: var(--kv-text); background: var(--kv-surface-3); font-weight: 600; }
    .pager em { color: var(--kv-text-3); }
    .pager a:hover, .pager-tiny a:hover { background: var(--kv-surface-2); text-decoration: none; }

    /* ---------- формы ---------- */
    input[type=date], input[type=email], input[type=number], input[type=password], input[type=text], textarea,
    input.text, .btext, select, form.wide select {
      background-color: var(--kv-surface-2); background-image: none; color: var(--kv-text);
      border: 1px solid var(--kv-line-2); border-radius: 6px;
    }
    input::placeholder, textarea::placeholder { color: var(--kv-text-3); opacity: 1; }
    input[type=date]:focus, input[type=email]:focus, input[type=number]:focus, input[type=password]:focus,
    input[type=text]:focus, textarea:focus, select:focus { border-color: var(--kv-link); box-shadow: 0 0 0 3px color-mix(in srgb, var(--kv-link) 28%, transparent); }
    option, optgroup { background: var(--kv-surface-2); color: var(--kv-text); }
    div.search { background: var(--kv-surface-2); border-radius: 8px; }
    div.search input[type=text], #search-form input[type=text] {
      background-color: var(--kv-surface); background-image: var(--kv-search); background-repeat: no-repeat; background-position: 6px center;
      padding-left: 26px; border-radius: 6px;
    }

    button, input[type=button], input[type=submit] {
      background: var(--kv-surface-3); border: 1px solid var(--kv-line-2); color: var(--kv-text);
      box-shadow: none; text-shadow: none; border-radius: 6px;
    }
    button:hover, input[type=button]:hover, input[type=submit]:hover { border-color: var(--kv-link); }
    a.button-ok, button.button-ok, input.button-ok {
      background: var(--kv-btn-ok); border: 1px solid rgba(0,0,0,.25); box-shadow: none; color: #fff !important; text-shadow: none; border-radius: 6px;
    }
    a.button-i, button.button-i, input.button-i {
      background: var(--kv-btn-i); border: 1px solid rgba(0,0,0,.25); box-shadow: none; color: #fff !important; text-shadow: none; border-radius: 6px;
    }
    a.button-error, button.button-error, input.button-error {
      background: var(--kv-btn-err); border: 1px solid rgba(0,0,0,.25); box-shadow: none; color: #fff !important; text-shadow: none; border-radius: 6px;
    }
    a.button-gold, button.button-gold, input.button-gold {
      background: var(--kv-btn-gold); border: 1px solid rgba(0,0,0,.25); box-shadow: none; color: #fff !important; text-shadow: none; border-radius: 6px;
    }
    a.button-r { background: var(--kv-btn-err); }
    a.button-ok:hover, button.button-ok:hover, a.button-i:hover, button.button-i:hover, input.button-ok:hover, input.button-i:hover,
    a.button-error:hover, a.button-gold:hover { box-shadow: 0 0 0 3px color-mix(in srgb, var(--kv-link) 35%, transparent); }
    a.button-i.button-block:active, a.button-ok.button-block:active, input[type=submit]:active { box-shadow: none; }
    .tree-item { border-color: var(--kv-line-2); box-shadow: none; }

    /* select2 (теги в фильтре) */
    .select2-container-multi .select2-choices, .select2-choices {
      background-color: var(--kv-surface-2); background-image: none; border: 1px solid var(--kv-line-2) !important; border-radius: 6px;
    }
    .select2-container-multi .select2-choices .select2-search-field input { color: var(--kv-text); }
    .select2-container-multi .select2-choices .select2-search-choice {
      background: var(--kv-surface-3); color: var(--kv-text); border-color: var(--kv-line-2);
    }
    .select2-container-multi .select2-choices .select2-search-choice-focus { background: var(--kv-line-2); }
    .select2-container-active .select2-choice, .select2-container-active .select2-choices,
    .select2-container-multi.select2-container-active .select2-choices { border-color: var(--kv-link) !important; box-shadow: 0 0 0 3px color-mix(in srgb, var(--kv-link) 28%, transparent); }
    .select2-drop { background: var(--kv-surface-2); color: var(--kv-text); border-color: var(--kv-line-2); box-shadow: var(--kv-shadow); }
    .select2-drop-active { border-color: var(--kv-link); }
    .select2-results .select2-highlighted { background: var(--kv-btn-i); color: #fff; }
    .select2-results .select2-highlighted ul { background: var(--kv-surface-2); color: var(--kv-text); }
    .select2-results .select2-no-results, .select2-results .select2-searching, .select2-results .select2-selection-limit { background: var(--kv-surface-3); color: var(--kv-text-2); }
    .select2-results li em { background: color-mix(in srgb, var(--kv-warn) 30%, transparent); color: inherit; }
    .select2-search input { background-color: var(--kv-surface); color: var(--kv-text); border-color: var(--kv-line-2); }
    .select2-container-multi.select2-container-disabled .select2-choices { background-color: var(--kv-surface-3); border-color: var(--kv-line); }

    /* ---------- комментарии и обсуждения ---------- */
    ul.thread-list > li, ul.thread > li, ul.blog > li { border-top-color: var(--kv-line); background: transparent; }
    ul.thread > li.mark { background-color: color-mix(in srgb, var(--kv-link) 14%, transparent); }
    ul.thread-side > li, ul.user-video-side li, .radio-list li { border-top-color: var(--kv-line-2); background: transparent; }
    ul.thread li.load { background: var(--kv-surface-2); }
    ul.thread li.loaded { color: var(--kv-text-2); }
    ul.thread .rating span { color: var(--kv-text-3); }
    ul.thread-tree span.reply a { color: var(--kv-text-2) !important; }
    ul.thread span.post-controls { background: var(--kv-surface); }
    .quote { color: var(--kv-text-2); border-left-color: var(--kv-line-2); }
    span.spoiler:not(:hover), span.spoiler:not(:hover) > a, span.spoiler:not(:hover) > span { background: var(--kv-surface-3); color: var(--kv-surface-3) !important; }
    ul.post-images li img { border-color: var(--kv-line-2); }
    .dialog-list li.unread { background: var(--kv-surface-2) !important; }
    .dialog li.sent { background: var(--kv-surface-3) !important; }
    .dialog li.div { border-bottom-color: var(--kv-line) !important; }
    div.editor-buttons i.button:hover { background: var(--kv-surface-3); }
    ul.thread-type-list li a:hover { background-color: var(--kv-surface-3); }
    ul.thread-type-list li a.selected { background-color: var(--kv-btn-i); color: #fff; }
    .rating-val { color: var(--kv-text-3); }
    table.karma a:link, table.karma a:visited { color: var(--kv-text-2); }
    #news-block > div > a, #news-block > div > a > div.heading { color: var(--kv-ok); }
    .atwho-view { background: var(--kv-surface-2); color: var(--kv-text); border-color: var(--kv-line-2); box-shadow: var(--kv-shadow); }
    .atwho-view .atwho-header { border-bottom-color: var(--kv-line); color: var(--kv-text-2); }
    .atwho-view .atwho-header .small { color: var(--kv-text-2); }
    .atwho-view .cur { background: var(--kv-btn-i); color: #fff; }
    .atwho-view ul li { border-bottom-color: var(--kv-line); }
    .atwho-view small { color: var(--kv-text-3); }
    .atwho-view .cur small { color: #fff; }

    /* ---------- таблицы ---------- */
    table.list2 { border-bottom-color: var(--kv-line-2); }
    table.list2 th { background: var(--kv-surface-2); color: var(--kv-text-2); border-left-color: var(--kv-line); }
    table.list2 td { background: var(--kv-surface); border-left-color: var(--kv-line); }
    table.list2 tr:nth-child(2n) td { background: var(--kv-surface-2); }
    table.list th, table.list td.info small, table.list td.info small a, table.list td.info small a:visited,
    table.list td.info small a.js, table.list td.info small a.js:visited { color: var(--kv-text-3); }
    table.list tr { border-top-color: var(--kv-line); }
    table.ilist tr.h td, table.plist tr.h td, tr.c1 td, .wp, .wcc, .wcc2 { background: var(--kv-surface-2); color: var(--kv-text); }
    table.plist { background: var(--kv-line); }
    table.plist td { background: var(--kv-surface); }
    table.user-info { background: var(--kv-line); }
    table.user-info tr td { background: var(--kv-surface); border-left-color: var(--kv-line); }
    table.user-info tr td:first-child, #user-info dt { color: var(--kv-text-2); }
    #user-info dd { border-left-color: var(--kv-line); }
    .wch, .wch2, .wc, .wcc, .wcc2 { border-color: var(--kv-line); color: var(--kv-text-2); }
    .tags0 { color: var(--kv-text-2); }

    /* ---------- диалоги, меню, плеер-закладки ---------- */
    #dialog { background: var(--kv-hdr-2); border: 1px solid var(--kv-hdr-line); box-shadow: 0 12px 40px rgba(0,0,0,.5); }
    #dialog .title { color: var(--kv-hdr-text); }
    #dialog-content-top { background: var(--kv-surface); color: var(--kv-text); }
    #dialog-content-sub { background: var(--kv-surface-2); color: var(--kv-text); }
    .contextmenu { background: var(--kv-hdr-2); border-color: var(--kv-hdr-line); }
    .contextmenu .contextmenu-separator { background: var(--kv-hdr-line); }
    .contextmenu .contextmenu-item:hover { background: var(--kv-btn-i); }
    .audio-menu, div.audio-playlist-header { background: var(--kv-hdr-2); }
    .side, .audio-list-place { background-color: var(--kv-surface-2); }
    .audio-list li { background: var(--kv-surface); border-top-color: var(--kv-line); }
    .audio-list span.p { color: var(--kv-ok); }
    #files > li, label.uploadbutton .button { background-color: var(--kv-surface-2); color: var(--kv-text); }
    .settings { background-color: rgba(0,0,0,.45); }
    .settings i::before { color: #fff; }
    #block-main-content > table > tbody > tr > td > img { background-color: var(--kv-surface-2); }
    .video_tabs label { background: var(--kv-surface-2); border-color: var(--kv-line-2); color: var(--kv-text); }
    .video_tabs input[type=radio]:checked + label { background: var(--kv-surface-3); border-bottom-color: var(--kv-surface-3); }
    #video .video-image, #video .video-image { border-color: var(--kv-line-2); }

    /* ---------- плоская раскладка: никаких «карточек» с зазорами, скруглениями и тенями ---------- */
    #nav, #nav-sub, div.content, div.search, div.block-side, div.block > .block-title, div.block-orange > .block-title,
    div.block-side-extra, div.block-side-top, div.counters { border-radius: 0; }
    div.content, #nav a.s { box-shadow: none; }
    #nav-sub { border-bottom: 1px solid var(--kv-line); }
    #nav { border-bottom: 1px solid var(--kv-line); }
    div.search, div.block-side { margin-bottom: 0; border-bottom: 1px solid var(--kv-line); }
    #dynamic-content, #static-content, #user-bar-after { background: none !important; }
    /* родная полоса «наверх» убрана: вместо неё своя кнопка */
    #scrollup { display: none !important; }

    /* ---------- шапка и подвал: скрыты; вернуть можно командой меню VM ---------- */
    html[data-kvt-chrome=hidden] #user-bar { display: none !important; }
    html[data-kvt-chrome=hidden] #user-bar-after, html[data-kvt-chrome=hidden] #static-content { display: none !important; }
    html[data-kvt-chrome=hidden] #ads-top { display: none !important; }   /* рекламный слот над меню: пустая полоса с отступами */
    html[data-kvt-chrome=hidden] #footer, html[data-kvt-chrome=hidden] footer { display: none !important; }
    html[data-kvt-chrome=hidden] #align { margin-top: 0; }
    @media (max-width: 979px) { html[data-kvt-chrome=hidden] #align { margin-top: 0; } }

    /* ---------- контент на всю ширину окна (только широкие экраны; планшет и телефон — как у сайта) ---------- */
    .video-block-top-ad { display: none !important; }   /* рекламный видеоблок 600x320 над плеером */
    @media (min-width: 980px) {
      /* никаких полей вокруг карточки: контент начинается у края окна (иначе в них просвечивает фон сайта) */
      #align, #navigation { width: 100%; max-width: none; margin-left: 0; margin-right: 0; box-sizing: border-box; }
      #align { margin-top: 0 !important; padding-bottom: 0; }
      #nav, #nav-sub, div.content { border-left-width: 0; border-right-width: 0; border-radius: 0; }
      #nav { border-top-width: 0; margin: 0; }
      #navigation { margin-bottom: 0; }
      #nav-sub { margin: 0; }
      #nav-sub, div.content { border-top-width: 0; }
      table.main, .vc-wide { max-width: none; }   /* у сайта на широких экранах max-width: 1004px */
      textarea, ul.thread-wide .post-text { max-width: none; }
      table.main td.middle { width: 24px; }
      .vc { width: calc(100% - 320px); }
      #video-comments { width: calc(100% - 320px); margin-right: 0; }
      #html5-container.vfc-wide, #html5-container.vfc, #video-flash-container.vfc-wide, #video-flash-container.vfc {
        width: 100%; height: auto; aspect-ratio: 16 / 9; min-height: 300px; max-height: calc((100vh - 190px) / var(--kvz));
      }
    }
    /* масштаб интерфейса по ширине окна (замена ручному зуму браузера 150%): zoom на body, ширина раскладки
       делится на него, поэтому колонка снова заполняет окно */
    html[data-kvt] { --kvz: 1; }
    @media (min-width: 1100px) { html[data-kvt] { --kvz: 1.1; } }
    @media (min-width: 1400px) { html[data-kvt] { --kvz: 1.25; } }
    @media (min-width: 1700px) { html[data-kvt] { --kvz: 1.4; } }
    @media (min-width: 1900px) { html[data-kvt] { --kvz: 1.5; } }
    @media (min-width: 2500px) { html[data-kvt] { --kvz: 1.75; } }
    @media (min-width: 3200px) { html[data-kvt] { --kvz: 2; } }
    body { zoom: var(--kvz); }

    /* сетка постеров: 4 в ряд на широких окнах, на узких по минимальной ширине */
    @media (min-width: 768px) {
      div.block ul.channel-gallery {
        display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 12px; margin: 0; text-align: left;
      }
      div.block ul.channel-gallery li { width: auto; height: auto; aspect-ratio: 1 / 1; margin: 0; display: block; }
      div.block ul.channel-gallery li > a { height: 100%; }
      div.block ul.channel-gallery li > a > img { width: 100%; height: 100%; object-fit: cover; display: block; }
      div.block ul.channel-gallery li > a > div { width: 100%; height: 100%; }
      div.block ul.channel-gallery li > a > div > div { width: auto; right: 10px; }
    }
    @media (min-width: 1100px) {
      div.block ul.channel-gallery { grid-template-columns: repeat(4, minmax(0, 1fr)); }
    }

    /* ---------- кнопки в правом нижнем углу: «наверх» (после прокрутки) и переключатель темы ---------- */
    .kvt-fixed {
      position: fixed; right: 14px; bottom: 14px; z-index: 2147483000;
      display: flex; flex-direction: column; align-items: center; gap: 8px;
      opacity: .4; transition: opacity .2s ease;
    }
    .kvt-fixed:hover, .kvt-fixed:focus-within { opacity: 1; }
    .kvt-fixed .kvt-btn {
      display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; padding: 0; box-sizing: border-box;
      border-radius: 50%; cursor: pointer; text-decoration: none; line-height: 1;
      background: var(--kv-surface-3); color: var(--kv-text); border: 1px solid var(--kv-line-2); box-shadow: var(--kv-shadow);
    }
    .kvt-fixed .kvt-btn:hover { color: var(--kv-link); text-decoration: none; }
    .kvt-fixed .kvt-btn:focus-visible { outline: 2px solid var(--kv-link); outline-offset: 2px; }
    .kvt-fixed .kvt-top { display: none; }
    .kvt-fixed.kvt-scrolled .kvt-top { display: flex; }
    #nav > li.age-warning, #nav > li:has(> a[href$="/help/age"]), a.age-warning, .age-warning { display: none !important; }   /* красный бейдж 18+ */
    #nav > li.kvt-nav { position: absolute; top: 0; right: 8px; height: 100%; }
    #nav > li.kvt-nav > a { display: flex; align-items: center; justify-content: center; float: none; height: 100%; padding: 0 12px; box-sizing: border-box; cursor: pointer; }
    #nav > li.kvt-nav > a:focus-visible { outline-offset: -2px; }
    .kvt-fixed.kvt-covered { opacity: 0 !important; pointer-events: none; }
    .kvt-btn svg, .kvt-nav-btn svg { width: 16px; height: 16px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    .kvt-nav-btn svg { width: 20px; height: 20px; }
    html.kvt-anim, html.kvt-anim *, html.kvt-anim *::before, html.kvt-anim *::after {
      transition: background-color .3s ease, border-color .3s ease, color .3s ease !important;
    }
    `;

    // Добавляем префикс html[data-kvt] ко всем селекторам (чтобы стили шли выше
    // правил сайта, даже если стили сайта подгрузились позже). Правила,
    // начинающиеся с «html», остаются как есть.
    function scope(css) {
      return css
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/([^{}]+)\{/g, (m, sel) => {
          const t = sel.trim();
          if (t[0] === '@') return m;
          return sel.split(',').map((s) => {
            s = s.trim();
            return s.startsWith('html') ? s : 'html[data-kvt] ' + s;
          }).join(',') + '{';
        });
    }

    // Стиль вставляем сами и синхронно, самым первым ребёнком <html> (GM_addStyle из песочницы
    // может уйти через мост и опоздать к первой отрисовке). GM_addStyle — запасной путь.
    const styleEl = document.createElement('style');
    styleEl.id = 'kvt-style';
    styleEl.textContent = scope(CSS);
    html.prepend(styleEl);
    if (!styleEl.sheet) GM_addStyle(scope(CSS));

    // Страховка: фон html и body задаём ещё и инлайн с !important и следим, чтобы никто (скрипты сайта,
    // «скины» рекламы) его не перебил. Без этого body остаётся синим #596c84.
    const BG = 'var(--kv-bg)';
    function pin(el) {
      if (!el || el.__kvtPinned) return;
      el.__kvtPinned = true;
      const set = () => {
        const st = el.style;
        if (st.getPropertyValue('background') !== BG || st.getPropertyPriority('background') !== 'important') {
          st.setProperty('background', BG, 'important');
        }
      };
      set();
      new MutationObserver(set).observe(el, { attributes: true, attributeFilter: ['style'] });
    }
    pin(html);
    if (document.body) pin(document.body);
    else {
      const bodyWatch = new MutationObserver(() => { if (document.body) { bodyWatch.disconnect(); pin(document.body); } });
      bodyWatch.observe(html, { childList: true });
    }

    // ======================================================================
    // Применение темы
    // ======================================================================
    const isDark = () => mode === 'dark' || (mode === 'auto' && sysDark.matches);

    function apply(animate) {
      if (animate) {
        html.classList.add('kvt-anim');
        setTimeout(() => html.classList.remove('kvt-anim'), 400);
      }
      html.setAttribute('data-kvt', isDark() ? 'dark' : 'light');
      html.setAttribute('data-kvt-mode', mode);
      updateButton();
    }

    function setMode(m, animate) {
      if (!MODES.includes(m)) return;
      mode = m;
      GM_setValue(KEY, mode);
      apply(animate !== false);
    }

    const cycle = () => setMode(MODES[(MODES.indexOf(mode) + 1) % MODES.length]);

    // сразу, до первой отрисовки: никакой вспышки не той темы
    apply(false);

    // шапка (#user-bar) и подвал скрыты; в них только логин, «отключить рекламу» и справочные ссылки
    let chromeHidden = GM_getValue('hideChrome', true) !== false;
    const applyChrome = () => html.setAttribute('data-kvt-chrome', chromeHidden ? 'hidden' : 'shown');
    applyChrome();

    sysDark.addEventListener('change', () => { if (mode === 'auto') apply(true); });

    // выбор, сделанный в другой вкладке или на другом домене
    if (typeof GM_addValueChangeListener === 'function') {
      GM_addValueChangeListener(KEY, (name, oldVal, newVal, remote) => {
        if (remote && MODES.includes(newVal) && newVal !== mode) { mode = newVal; apply(true); }
      });
    }

    // меню Violentmonkey
    GM_registerMenuCommand('Тема: Авто (как в системе)', () => setMode('auto'));
    GM_registerMenuCommand('Тема: Тёмная', () => setMode('dark'));
    GM_registerMenuCommand('Тема: Светлая', () => setMode('light'));
    GM_registerMenuCommand('Тема: переключить по кругу', cycle);
    GM_registerMenuCommand('Шапка и подвал сайта: показать / скрыть', () => {
      chromeHidden = !chromeHidden;
      GM_setValue('hideChrome', chromeHidden);
      applyChrome();
    });

    // ======================================================================
    // Кнопка темы (в углу)
    // ======================================================================
    const ICONS = {
      auto: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="6"/><path d="M8 2v12" /><path d="M8 2a6 6 0 0 1 0 12z" fill="currentColor"/></svg>',
      dark: '<svg viewBox="0 0 16 16"><path d="M13.5 9.6A5.6 5.6 0 0 1 6.4 2.5a5.6 5.6 0 1 0 7.1 7.1z"/></svg>',
      light: '<svg viewBox="0 0 16 16"><circle cx="8" cy="8" r="2.8"/><path d="M8 1.4v1.6M8 13v1.6M1.4 8H3M13 8h1.6M3.3 3.3l1.1 1.1M11.6 11.6l1.1 1.1M3.3 12.7l1.1-1.1M11.6 4.4l1.1-1.1"/></svg>',
    };

    function updateButton() {
      if (!btn) return;
      const next = NAMES[MODES[(MODES.indexOf(mode) + 1) % MODES.length]];
      btn.innerHTML = ICONS[mode];
      btn.title = 'Тема: ' + NAMES[mode] + ' (нажмите: ' + next + ')';
      btn.setAttribute('aria-label', btn.title);
    }

    // плеер: кнопки в углу не должны его перекрывать, пока курсор/кадр под ними, их прячем
    const PLAYER = '#html5-container, #video-flash-container, .mejs-container';
    function watchPlayerOverlap(box) {
      let raf = 0;
      const check = () => {
        raf = 0;
        const r = box.getBoundingClientRect();
        let covered = false;
        if (r.width > 0) {
          for (const p of document.querySelectorAll(PLAYER)) {
            const q = p.getBoundingClientRect();
            if (q.width > 0 && q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top) { covered = true; break; }
          }
        }
        box.classList.toggle('kvt-covered', covered);
      };
      const sched = () => { if (!raf) raf = requestAnimationFrame(check); };
      window.addEventListener('scroll', sched, { passive: true });
      window.addEventListener('resize', sched);
      setTimeout(sched, 500);
      setTimeout(sched, 2000);   // плеер подгружается позже
    }

    function mount() {
      if (btn && btn.isConnected) return;
      const box = document.createElement('div');
      box.className = 'kvt-fixed';

      // «наверх»: появляется после прокрутки примерно на экран
      const top = document.createElement('a');
      top.href = '#';
      top.className = 'kvt-btn kvt-top';
      top.setAttribute('role', 'button');
      top.title = 'Наверх';
      top.setAttribute('aria-label', 'Наверх');
      top.innerHTML = '<svg viewBox="0 0 16 16"><path d="M3.5 10L8 5.5 12.5 10"/></svg>';
      top.addEventListener('click', (e) => { e.preventDefault(); window.scrollTo({ top: 0, behavior: 'smooth' }); });
      box.appendChild(top);
      const onScroll = () => box.classList.toggle('kvt-scrolled', window.scrollY > window.innerHeight);
      window.addEventListener('scroll', onScroll, { passive: true });
      onScroll();

      // кнопка темы: пункт верхнего меню (#nav); нет меню на странице: круглая кнопка в углу
      const nav = document.getElementById('nav');
      btn = document.createElement('a');
      btn.href = '#';
      btn.setAttribute('role', 'button');
      btn.addEventListener('click', (e) => { e.preventDefault(); cycle(); });
      if (nav) {
        const li = document.createElement('li');
        li.className = 'kvt-nav';
        btn.className = 'kvt-nav-btn';
        li.appendChild(btn);
        nav.appendChild(li);
      } else {
        btn.className = 'kvt-btn';
        box.appendChild(btn);
      }
      (document.body || html).appendChild(box);
      watchPlayerOverlap(box);
      updateButton();
    }

    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', mount);
    else mount();
  }

  // при document-start корневого элемента ещё может не быть
  if (document.documentElement) {
    main();
  } else {
    const rootWatch = new MutationObserver(() => {
      if (document.documentElement) { rootWatch.disconnect(); main(); }
    });
    rootWatch.observe(document, { childList: true });
  }
})();
};

// ---------------------------------------------------------------------- модуль: layout
MODULES.layout = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
(function () {
  'use strict';

  // Устройство сайта (Krasview, он же zseek / smartkino / sersoap / hlamer):
  //  - каталог (/movie, /series, /anime): карточки ul.channel-gallery li > a ведут на страницу КАНАЛА /movie/<slug>
  //    (на другом домене: фильмы на smartkino.ru, сериалы на sersoap.ru) — это «предбанник»: постер, инфо и список видео;
  //  - в списке видео страницы канала ссылки a[itemprop=url][href^="/video/"], подпись в title: «Название - Фильм»;
  //    у сериала список серий (новые первыми, с пагинацией) и категории-сезоны #channel-category-line;
  //  - страница плеера /video/<id>-<slug>: заголовок .block-title.video со ссылкой на канал, #video-container, #video-side
  //    (баннер, загрузивший, описание, теги, таймкоды), #video-comments.
  // Скрипт: (1) переводит с канала на видео, (2) перекладывает страницу видео.

  const D = document;
  const root = D.documentElement;
  const HOSTS = /(^|\.)(zseek|smartkino|sersoap|hlamer|krasview|qanime)\.ru$/;
  const CH_RE = /^\/(movie|series|anime)\/([^\/?#]+)\/?$/;
  const LISTS = /^(fresh|top|topfollow|discussions|kinopoisk|user|tag|search|add|new|genre|year|country|filter)$/i;
  const TRAILER = /трейлер|тизер|trailer|teaser|ролик|превью|отрывок|кадры|за кадром|making|обзор|интервью|бонус|клип|саундтрек/i;
  const TTL_RV = 3 * 24 * 3600e3, TTL_INFO = 12 * 3600e3;

  const get = (k, d) => { try { return GM_getValue(k, d); } catch (e) { return d; } };
  const set = (k, v) => { try { GM_setValue(k, v); } catch (e) { /* ignore */ } };
  const S = { direct: get('direct', true) !== false, layout: get('layout', true) !== false, side: get('side', true) !== false, cards: get('cards', true) !== false, nocam: get('nocam', false) === true, filmframe: get('filmframe', true) !== false, adb: get('adb', true) !== false };

  // ---------- блокировка рекламы и счётчиков (свой модуль, ничего не знает про тему и раскладку) ----------
  // Зачем: без блокировщика Krasview тянет 150-160 запросов и 2-3,5 МБ (реклама Яндекса, Digital Caramel, счётчики, «скин» body, баннер 300x500, VAST).
  // Как: в мир страницы вставляется скрипт, который до остальных скриптов страницы перехватывает fetch / XHR / sendBeacon / src у script, iframe, img
  // и window.open, а MutationObserver убирает рекламные узлы и <style> «скина» до загрузки. Блокировщик (uBO Lite) не мешает: если он уже срезал запрос, наш перехват просто не видит его.
  // НЕ блокируем /resource/js/adframe.js (антиадблок сайта по нему ставит куку user-hal; он первой стороны и без блокировщика отдаётся как обычно).
  function adBlockInit() {
    const page = function (CFG) {
      if (window.__kvAdb) return;
      const stat = window.__kvAdb = { n: 0, urls: [] };
      let RE;
      try { RE = new RegExp(CFG.re, 'i'); } catch (e) { return; }
      const base = location.href;
      const abs = (u) => { try { return new URL(String(u), base).href; } catch (e) { return ''; } };
      const bad = (u) => {
        const a = abs(u);
        if (!a || a.startsWith('data:') || a.startsWith('blob:') || a.startsWith('about:')) return false;
        if (!RE.test(a)) return false;
        stat.n++; if (stat.urls.length < 200) stat.urls.push(a.slice(0, 140));
        return true;
      };
      const nativeFetch = window.fetch;
      window.fetch = function (input) {
        let u = '';
        try { u = typeof input === 'string' ? input : (input && input.url) || String(input); } catch (e) { /* пусть решит браузер */ }
        if (u && bad(u)) return Promise.reject(new TypeError('Failed to fetch'));
        return nativeFetch.apply(this, arguments);
      };
      const XP = window.XMLHttpRequest.prototype, xOpen = XP.open, xSend = XP.send, xb = new WeakSet();
      XP.open = function (m, url) { try { if (bad(url)) xb.add(this); else xb.delete(this); } catch (e) { /* ignore */ } return xOpen.apply(this, arguments); };
      XP.send = function () {
        if (xb.has(this)) { const x = this; setTimeout(() => { for (const t of ['error', 'loadend']) x.dispatchEvent(new ProgressEvent(t)); }, 0); return undefined; }
        return xSend.apply(this, arguments);
      };
      const NP = window.Navigator && window.Navigator.prototype;
      if (NP && NP.sendBeacon) { const nb = NP.sendBeacon; NP.sendBeacon = function (url) { let k = false; try { k = bad(url); } catch (e) { /* ignore */ } return k ? true : nb.apply(this, arguments); }; }
      const nativeOpen = window.open;
      window.open = function (url) { let k = false; try { k = url && bad(url); } catch (e) { /* ignore */ } return k ? null : nativeOpen.apply(this, arguments); };
      const DEAD = 'blob:' + location.origin + '/00000000-0000-4000-8000-000000000000';   // мёртвый адрес: загрузка падает сразу, с событием error
      for (const ctor of [window.HTMLScriptElement, window.HTMLIFrameElement, window.HTMLImageElement]) {
        if (!ctor) continue;
        const d = Object.getOwnPropertyDescriptor(ctor.prototype, 'src');
        if (!d || !d.set) continue;
        Object.defineProperty(ctor.prototype, 'src', { configurable: true, enumerable: d.enumerable, get: d.get,
          set(v) { let k = false; try { k = bad(v); } catch (e) { /* ignore */ } d.set.call(this, k ? (this.nodeName === 'IFRAME' ? 'about:blank' : DEAD) : v); } });
      }
      const nativeSetAttr = Element.prototype.setAttribute;
      Element.prototype.setAttribute = function (name, value) {
        if (typeof name === 'string' && name.toLowerCase() === 'src') {
          const n = this.nodeName;
          if (n === 'SCRIPT' || n === 'IFRAME' || n === 'IMG') { let k = false; try { k = bad(value); } catch (e) { /* ignore */ } if (k) return nativeSetAttr.call(this, 'src', n === 'IFRAME' ? 'about:blank' : DEAD); }
        }
        return nativeSetAttr.apply(this, arguments);
      };
      // узлы, уже стоящие в разметке (скрипты и пиксели в HTML, «скин» body как <style>): убираем сразу после вставки парсером
      const sweep = (n) => {
        if (n.nodeType !== 1) return;
        const t = n.nodeName;
        if ((t === 'SCRIPT' || t === 'IFRAME' || t === 'IMG') && n.getAttribute('src') && bad(n.getAttribute('src'))) { n.remove(); return; }
        if (t === 'STYLE' && /\/content\/stargate\//i.test(n.textContent)) { stat.n++; n.remove(); return; }
        if (n.firstElementChild) for (const x of n.querySelectorAll('script[src],iframe[src],img[src],style')) sweep(x);
      };
      new MutationObserver((ms) => { for (const m of ms) for (const n of m.addedNodes) sweep(n); }).observe(document, { childList: true, subtree: true });
    };
    const HOST = '(?:[^/?#]*\\.)?';
    const third = ['digitalcaramel\\.com', 'skcrtxr\\.com', 'acint\\.net', 'sape\\.ru', 'buzzoola\\.com', 'kimberlite\\.io', 'privacy-cs\\.mail\\.ru', 'alfasense\\.com', 'videonow\\.ru',
      'betweendigital\\.com', 'otm-r\\.com', 'ussp\\.io', 'hybrid\\.ai', 'adhigh\\.net', 'dynotech\\.io', 'aidata\\.io', 'a\\.mts\\.ru', 'videoroll\\.net', 'bidswitch\\.net', 'adpod\\.in',
      'adriver\\.ru', 'ad\\.mail\\.ru', 'top-fwz1\\.mail\\.ru', 'googletagmanager\\.com', 'google-analytics\\.com', 'yandexadexchange\\.net', 'doubleclick\\.net', 'adfox\\.ru',
      'adfox\\.yandex\\.ru', 'mc\\.yandex\\.(?:ru|com)', 'an\\.yandex\\.ru', 'awaps\\.yandex\\.net', 'yabs\\.yandex\\.ru', 'adstat\\.yandex\\.ru', 'sba\\.yandex\\.net'];
    const re = '^https?://' + HOST + '(?:' + third.join('|') + ')(?:[:/?#]|$)'
      + '|^https?://(?:www\\.)?yandex\\.ru/ads/'
      + '|^https?://yastatic\\.net/(?:partner-code-bundles|safeframe-bundles)/'
      + '|^https?://' + HOST + '(?:zseek|smartkino|sersoap|hlamer|krasview|qanime)\\.ru/(?:content/stargate[/.]|stargate[/?])';
    try {
      const sc = D.createElement('script');
      sc.textContent = '(' + page.toString() + ')(' + JSON.stringify({ re }) + ');';
      (D.head || root).appendChild(sc); sc.remove();
    } catch (e) { /* ignore */ }
    // пустые рекламные слоты: места не занимают
    const st = D.createElement('style'); st.id = 'kvl-adb-css';
    st.textContent = '[id^="yandex_rtb_"],[id^="adfox_"],[id^="caramel"],[class*="caramel-"],ins.adsbygoogle,.video-block-top-ad{display:none !important}';
    root.insertBefore(st, root.firstChild);
  }
  if (S.adb) adBlockInit();

  // ---------- без мелькания старого вида: пока раскладка не собрана, содержимое страницы скрыто ----------
  // стиль вставляется синхронно первым ребёнком <html> (как в теме), снимается после сборки; страховка 1,5 с (показать как есть)
  const hold = { n: 0, on: false, t: 0 };
  function holdTask() {
    hold.n++;
    if (hold.on) return;
    hold.on = true;
    const st = D.createElement('style'); st.id = 'kvl-pend-css';
    st.textContent = 'html.kvl-pend{background:var(--kv-bg,Canvas) !important}html.kvl-pend body{visibility:hidden !important}';
    root.insertBefore(st, root.firstChild); root.classList.add('kvl-pend');
    hold.t = setTimeout(() => { hold.n = 0; root.classList.remove('kvl-pend'); }, 1500);
  }
  function holdDone() {
    if (--hold.n > 0 || !hold.on) return;
    hold.n = 0; clearTimeout(hold.t);
    requestAnimationFrame(() => requestAnimationFrame(() => root.classList.remove('kvl-pend')));
    setTimeout(() => root.classList.remove('kvl-pend'), 400);   // вкладка в фоне: rAF не придёт
  }

  // ---------- хранилище: кэш в localStorage домена, история серий в GM (общая для доменов) ----------
  const ls = {
    get(k) { try { const o = JSON.parse(localStorage.getItem('kvl:' + k)); return o && typeof o === 'object' ? o : null; } catch (e) { return null; } },
    set(k, v) { try { localStorage.setItem('kvl:' + k, JSON.stringify({ t: Date.now(), v })); } catch (e) { /* ignore */ } },
    del(k) { try { localStorage.removeItem('kvl:' + k); } catch (e) { /* ignore */ } },
    fresh(k, ttl) { const o = ls.get(k); return o && Date.now() - o.t < ttl ? o.v : null; },
  };
  function histGet(chPath) { const h = get('last', {}); const e = h[chPath]; return e && e[0] ? e[0] : null; }
  function histSet(chPath, vPath) {
    const h = get('last', {}); delete h[chPath]; h[chPath] = [vPath, Date.now()];
    const keys = Object.keys(h); if (keys.length > 200) for (const k of keys.slice(0, keys.length - 200)) delete h[k];
    set('last', h);
  }

  // ---------- разбор адресов ----------
  function chInfo(href) {
    let u; try { u = new URL(href, location.href); } catch (e) { return null; }
    if (!HOSTS.test(u.hostname) || u.search) return null;
    const m = CH_RE.exec(u.pathname); if (!m || LISTS.test(m[2])) return null;
    const path = u.pathname.replace(/\/$/, '');
    return { href: u.origin + path, origin: u.origin, path, key: u.origin + path };
  }
  const labelOf = (a) => { const t = (a.getAttribute('title') || a.textContent || '').trim(); const i = t.lastIndexOf(' - '); return i >= 0 ? t.slice(i + 3) : t; };
  const epKey = (a) => { const t = a.getAttribute('title') || a.textContent || ''; const s = /(\d+)\s*сезон/i.exec(t), e = /(\d+)(?:-\d+)?\s*сери/i.exec(t); return [s ? +s[1] : 0, e ? +e[1] : 0]; };

  // ---------- сеть ----------
  async function fetchText(url) {
    const u = new URL(url, location.href);
    if (u.origin === location.origin) {
      const r = await fetch(u.href, { credentials: 'same-origin' });
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const cs = (/charset=([\w-]+)/i.exec(r.headers.get('content-type') || '') || [])[1] || 'windows-1251';
      return new TextDecoder(cs).decode(await r.arrayBuffer());
    }
    return new Promise((res, rej) => {
      rikiXhr({
        method: 'GET', url: u.href, timeout: 15000, anonymous: u.hostname === 'rating.kinopoisk.ru',   // оценки без cookie; соседним доменам Krasview cookie нужны
        overrideMimeType: 'text/html; charset=windows-1251',
        onload: (r) => (r.status === 200 ? res(r.responseText) : rej(new Error('HTTP ' + r.status))),
        onerror: () => rej(new Error('net')), ontimeout: () => rej(new Error('timeout')),
      });
    });
  }
  // то же, но возвращает и конечный адрес (редирект: /movie/tag/X ставит фильтр и отдаёт /movie)
  async function fetchPage(url) {
    const u = new URL(url, location.href);
    const r = await fetch(u.href, { credentials: 'same-origin' });
    if (!r.ok) throw new Error('HTTP ' + r.status);
    const cs = (/charset=([\w-]+)/i.exec(r.headers.get('content-type') || '') || [])[1] || 'windows-1251';
    return { text: new TextDecoder(cs).decode(await r.arrayBuffer()), url: r.url || u.href };
  }
  const parseDoc = (t) => new DOMParser().parseFromString(t, 'text/html');

  // ---------- выбор видео на странице канала (живой документ или скачанный) ----------
  function pickMovie(anchors, final) {
    const a = anchors.find((x) => !TRAILER.test(labelOf(x)));
    return a || (final ? anchors[0] : null);
  }
  // Сериал: первая серия первого сезона («Сезон 1», иначе первая не «Все/Бонусы» категория)
  async function firstEpisode(doc, base) {
    const cats = [...doc.querySelectorAll('#channel-category-line li a')].map((a) => ({ t: a.textContent.trim(), h: a.getAttribute('href') }));
    let pick = null, best = 1e9;
    for (const c of cats) { const m = /^Сезон\s*(\d+)/i.exec(c.t); if (m && +m[1] < best) { best = +m[1]; pick = c; } }
    if (!pick) pick = cats.find((c) => c.h && !/^(Все|Бонус|Трейлер|Спец|Дополнит)/i.test(c.t)) || null;
    let d = doc, url = base;
    if (pick && pick.h) { url = new URL(pick.h, base).href; d = parseDoc(await fetchText(url)); }
    const pages = [...d.querySelectorAll('#thread-navchannel a, .pager a')].map((a) => +((/[?&]page=(\d+)/.exec(a.getAttribute('href') || '') || [])[1])).filter(Boolean);
    const last = Math.max(1, ...pages);
    if (last > 1) { const u = new URL(url); u.searchParams.set('page', String(last)); d = parseDoc(await fetchText(u.href)); }
    const all = [...d.querySelectorAll('ul.video-gallery a[itemprop="url"][href^="/video/"]')];
    if (!all.length) return null;
    // у ролика сезона («TV ролик к 1 сезону») нет номера серии: без этого он считается самым ранним, а его страница отвечает 404
    const eps = all.filter((a) => epKey(a)[1] > 0);
    const list = eps.length ? eps : all;
    let b = list[list.length - 1], bk = epKey(b);
    for (const a of list) { const k = epKey(a); if (k[0] < bk[0] || (k[0] === bk[0] && k[1] <= bk[1])) { b = a; bk = k; } }
    return new URL(b.getAttribute('href'), base).href;
  }
  async function decideDoc(doc, base) {
    if (doc.getElementById('channel-category-line')) return firstEpisode(doc, base);
    const a = pickMovie([...doc.querySelectorAll('ul.video-gallery a[itemprop="url"][href^="/video/"]')], true);
    return a ? new URL(a.getAttribute('href'), base).href : null;
  }

  // Удалённое правообладателем целиком: страница КАНАЛА (та же, что качается для плашек) содержит «.box-error > div» с текстом
  // «Удалено по требованию правообладателя.» и при этом список видео не пуст (у ещё не вышедших фильмов тот же блок, но видео нет: их не помечаем).
  // Частично удалённый сериал (отдельные серии) на странице канала не виден и не помечается. Цена: 0 запросов сверх страницы канала.
  const removedDoc = (doc) => [...doc.querySelectorAll('.box-error > div')].some((d) => /Удалено по требованию правообладателя/i.test(d.textContent))
    && !!doc.querySelector('ul.video-gallery:not(.carusel) li');
  const isRm = (ci) => { const o = ls.fresh('cd:' + ci.key, 12 * 3600e3); return !!(o && o.rm) || !!ls.fresh('rm:' + ci.key, 12 * 3600e3); };

  // Видео для канала: история (сериалы) → кэш → загрузка страницы канала
  const inflight = new Map();
  function cachedVideo(ci) {
    const h = histGet(ci.path); if (h) return new URL(h, ci.origin).href;
    return ls.fresh('rv:' + ci.key, TTL_RV);
  }
  function resolveChannel(ci) {
    if (isRm(ci)) return Promise.resolve(null);   // удалён: в мёртвое видео не ведём
    const c = cachedVideo(ci); if (c) return Promise.resolve(c);
    if (inflight.has(ci.key)) return inflight.get(ci.key);
    const p = (async () => {
      const doc = parseDoc(await fetchText(ci.href));
      if (removedDoc(doc)) { ls.set('rm:' + ci.key, 1); return null; }
      const v = await decideDoc(doc, ci.href);
      if (v) ls.set('rv:' + ci.key, v);
      return v;
    })().catch(() => null).finally(() => inflight.delete(ci.key));
    inflight.set(ci.key, p);
    return p;
  }

  // =====================================================================
  // 1. Страница канала: мгновенный переход на видео (запасной путь для любых ссылок: поиск, похожие, закладки)
  // =====================================================================
  function goVideo(url, ci) {
    try { sessionStorage.setItem('kvl-from', JSON.stringify({ u: ci.href, v: new URL(url).pathname, t: Date.now() })); } catch (e) { /* ignore */ }
    try { window.stop(); } catch (e) { /* ignore */ }
    location.replace(url);
  }
  function channelRedirect() {
    if (!S.direct || location.search || /kvl-stay/.test(location.hash)) return;
    const ci = chInfo(location.href); if (!ci || ci.origin !== location.origin) return;
    if (isRm(ci)) return;   // удалён: остаёмся на странице канала
    const cached = cachedVideo(ci);
    if (cached) { goVideo(cached, ci); return; }   // всё известно: уходим до разбора страницы
    // не знаем: прячем страницу и ждём, пока в потоке HTML появится список видео
    const st = D.createElement('style'); st.textContent = 'html.kvl-wait{visibility:hidden !important}';
    root.insertBefore(st, root.firstChild); root.classList.add('kvl-wait');
    let done = false, busy = false;
    const finish = (url) => {
      done = true; mo.disconnect();
      if (url) { ls.set('rv:' + ci.key, url); goVideo(url, ci); } else root.classList.remove('kvl-wait');
    };
    const check = async (final) => {
      if (done || busy) return;
      if (D.getElementById('channels')) return finish(null);   // это список, а не канал
      if (removedDoc(D)) { ls.set('rm:' + ci.key, 1); return finish(null); }
      const anchors = [...D.querySelectorAll('ul.video-gallery a[itemprop="url"][href^="/video/"]')];
      if (!anchors.length) { if (final) finish(null); return; }
      if (D.getElementById('channel-category-line')) {
        busy = true;
        try { finish(await firstEpisode(D, location.href)); } catch (e) { finish(null); }
        return;
      }
      const a = pickMovie(anchors, final);
      if (a) finish(new URL(a.getAttribute('href'), location.href).href); else if (final) finish(null);
    };
    const mo = new MutationObserver(() => check(false));
    mo.observe(root, { childList: true, subtree: true });
    D.addEventListener('DOMContentLoaded', () => check(true), { once: true });
    setTimeout(() => { if (!done && !busy) finish(null); }, 6000);
    setTimeout(() => { if (!done) root.classList.remove('kvl-wait'); }, 9000);   // страховка от залипшей невидимой страницы
  }

  // =====================================================================
  // 2. Каталоги и блоки карточек: ссылка ведёт сразу на видео (по наведению узнаём адрес и подменяем href)
  // =====================================================================
  const CARD = 'ul.channel-gallery li > a, ul.channel-gallery-small li > a, .kvl-grid > a.kvl-card';
  function initCards() {
    if (!S.direct) return;
    const cardOf = (t) => { const a = t && t.closest ? t.closest(CARD) : null; return a && chInfo(a.href) ? a : (a && a.dataset.kvlOrig ? a : null); };
    let timer = 0, cur = null;
    const apply = (a, v) => { if (!v || a.dataset.kvlOrig) return; a.dataset.kvlOrig = a.href; a.href = v; };
    const warm = (a) => {
      const ci = chInfo(a.dataset.kvlOrig || a.href); if (!ci || a.dataset.kvlOrig || isRm(ci)) return;
      const c = cachedVideo(ci);
      if (c) { apply(a, c); return; }
      resolveChannel(ci).then((v) => apply(a, v));
    };
    D.addEventListener('pointerover', (e) => {
      const a = cardOf(e.target); if (!a || a === cur) return;
      cur = a; clearTimeout(timer);
      if (e.pointerType === 'touch') warm(a); else timer = setTimeout(() => warm(a), 130);
    }, true);
    D.addEventListener('pointerout', (e) => { if (cur && !cur.contains(e.relatedTarget)) { clearTimeout(timer); cur = null; } }, true);
    D.addEventListener('touchstart', (e) => { const a = cardOf(e.target); if (a) warm(a); }, { capture: true, passive: true });
    // ⌘/Ctrl/Shift/Alt/средняя кнопка: как раньше, на страницу канала (метка kvl-stay отключает переход)
    // Подмена временная: перед следующим обычным щелчком или Enter ссылка возвращается как была
    const stay = (a) => {
      if (a.dataset.kvlBack) return;
      const o = a.dataset.kvlOrig || a.href; if (/kvl-stay/.test(o)) return;
      a.dataset.kvlBack = a.href; a.dataset.kvlOrig = o; a.href = o.replace(/#.*$/, '') + '#kvl-stay';
    };
    const unstay = (a) => {
      const b = a.dataset.kvlBack; if (!b) return;
      delete a.dataset.kvlBack;
      if (b === a.dataset.kvlOrig) delete a.dataset.kvlOrig;   // адрес видео ещё не был известен: пусть наведение найдёт его снова
      a.href = b;
    };
    const onDown = (e) => {
      const a = cardOf(e.target); if (!a) return;
      if (e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) stay(a); else unstay(a);
    };
    D.addEventListener('pointerdown', onDown, true);
    D.addEventListener('keydown', (e) => { if (e.key === 'Enter') onDown(e); }, true);
  }

  // =====================================================================
  // 3. Страница видео
  // =====================================================================
  const isVideoPath = () => /^\/video\/[^\/]+/.test(location.pathname);
  const vidId = () => ((/^\/video\/(\d+)/.exec(location.pathname)) || [])[1] || '';

  const CSS = `
  /* ---- токены Kinopub (components.css + kinopub-colors): --kl-* поверх --kv-* темы ---- */
  html[data-kvt] { --kl-font: system-ui, -apple-system, "Segoe UI", Roboto, "Helvetica Neue", Arial, "Noto Sans", sans-serif; }
  html[data-kvt=light] {
    --kl-accent: #0c8350; --kl-accent-rgb: 12, 131, 80; --kl-on-accent: #fff; --kl-warn: #8f5a00; --kl-warn-rgb: 185, 124, 0; --kl-danger: #c62828;
    --kl-pbg: #fff; --kl-pline: rgba(0,0,0,.09); --kl-pshadow: 0 1px 3px rgba(0,0,0,.06); --kl-pimg: 0 4px 14px rgba(16,24,40,.12);
    --kl-phbg: #fff; --kl-phline: rgba(0,0,0,.22); --kl-phshadow: 0 8px 22px rgba(0,0,0,.12);
  }
  html[data-kvt=dark] {
    --kl-accent: #2ac07f; --kl-accent-rgb: 42, 192, 127; --kl-on-accent: #0d1a14; --kl-warn: #f0b429; --kl-warn-rgb: 240, 180, 41; --kl-danger: #ef5b5b;
    --kl-pbg: rgba(255,255,255,.025); --kl-pline: rgba(255,255,255,.06); --kl-pshadow: none; --kl-pimg: 0 6px 18px rgba(0,0,0,.4);
    --kl-phbg: rgba(255,255,255,.06); --kl-phline: rgba(255,255,255,.18); --kl-phshadow: none;
  }
  html[data-kvs][data-kvt=light] { --kv-text-3: #666771; }
  html[data-kvs][data-kvt=dark] { --kv-text-2: #9d9ea7; --kv-text-3: #81828c; }

  /* ---- родные блоки страницы видео: убираем лишнее, остальное приводим к общему виду ---- */
  html[data-kvl] #video-side, html[data-kvl] #vip-offer-wide, html[data-kvl] #vip-offer-short, html[data-kvl] #video-overlay-caramel,
  html[data-kvl] .block-title.video, html[data-kvl] .video-block-top-ad, html[data-kvl] #video-line, html[data-kvl] #video-counters { display: none !important; }
  /* таблица сайта подгоняет ширину под содержимое, и лента «похожих» растягивала страницу на окнах до 991 px: теперь ширину задаёт окно */
  html[data-kvl] table#content-table { table-layout: fixed; width: 100%; }
  html[data-kvl] #video-container, html[data-kvl] #video-container.vc, html[data-kvl] #video-container.vc-wide {
    width: auto !important; max-width: none !important; float: none !important; margin: 0 0 24px !important; border-radius: 16px; overflow: hidden;
  }
  html[data-kvl] #video-container .up-root { border-radius: 16px; }   /* рамка плеера повторяет углы блока */
  html[data-kvl] #video-comments { width: 100% !important; max-width: 800px; margin: 32px 0 0 !important; float: none !important; padding: 0; box-sizing: border-box; }
  html[data-kvl] #video-comments .block-title {
    background: none !important; border: 0 !important; box-shadow: none !important; padding: 0; margin: 0 0 12px; font-size: 18px; font-weight: 700; color: var(--kv-text); border-radius: 0;
    display: flex; align-items: baseline; justify-content: space-between; flex-wrap: wrap; gap: 4px 16px;
  }
  html[data-kvl] #video-comments .block-title .left { display: flex; align-items: baseline; gap: 6px; float: none; font-size: 18px; font-weight: 700; color: var(--kv-text); }
  html[data-kvl] #video-comments .block-title .left > a { order: 2; margin-left: 10px; font-size: 13px; font-weight: 400; }
  html[data-kvl] #video-comments .block-title .left > #thread-total { order: 1; color: var(--kv-text-3); font-weight: 600; font-size: 14px; }
  html[data-kvl] #video-comments .block-title .right { float: none; margin: 0; font-size: 13px; font-weight: 400; color: var(--kv-text-3); }
  html[data-kvl] #video-comments .block-title .right a { font-size: 13px; font-weight: 400; }
  html[data-kvl] #video-comments .block-content { padding: 0; }
  html[data-kvl] #video-comments .block-left-pale { margin: 0 0 16px; padding: 10px 14px; border: 0; border-radius: 10px; background: var(--kv-surface); box-shadow: inset 0 0 0 1px var(--kv-line); color: var(--kv-text-2); font-size: 14px; }
  html[data-kvl] #video-comments ul.thread { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 10px; }
  html[data-kvl] #video-comments ul.thread > li { margin: 0; padding: 14px 18px 15px; border-radius: 16px; background: var(--kv-surface) !important; border: 1px solid var(--kv-line) !important; box-shadow: none; }
  html[data-kvl] #video-comments ul.thread ul { margin-top: 10px; padding-left: 14px; border-left: 2px solid var(--kv-line); list-style: none; }
  html[data-kvl] #video-comments ul.thread ul > li { padding: 10px 0 0; margin: 0; background: none !important; border: 0 !important; }
  html[data-kvl] #video-comments .user-small { display: flex; align-items: center; gap: 12px; margin: 0; padding: 0; background: none !important; border: 0; }
  html[data-kvl] #video-comments .user-small .avatar { flex: none; width: 40px !important; height: 40px; padding: 0 !important; margin: 0; box-sizing: content-box; line-height: 0; }
  html[data-kvl] #video-comments .user-small .avatar a { display: block; line-height: 0; }
  html[data-kvl] #video-comments .user-small .avatar img { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; background: var(--kv-surface-3); }
  html[data-kvl] #video-comments .user-small .info { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: baseline; gap: 2px 10px; margin: 0 !important; padding: 0 !important; font-size: 13px; color: var(--kv-text-3); }
  html[data-kvl] #video-comments .user-small .info > a:first-child { font-size: 15px; font-weight: 600; color: var(--kv-text) !important; }
  html[data-kvl] #video-comments .user-small .info small { display: none; }
  html[data-kvl] #video-comments .user-small .info a.i { color: var(--kv-text-3) !important; }
  html[data-kvl] #video-comments .user-small .rating { flex: none; margin: 0; }
  html[data-kvl] #video-comments .rating-value { display: inline-block; min-width: 24px; padding: 2px 10px; border-radius: 999px; background: var(--kv-surface-2); font-size: 13px; font-weight: 700; text-align: center; color: var(--kv-text-3); }
  html[data-kvl] #video-comments .rating-value.p { color: var(--kl-accent); }
  html[data-kvl] #video-comments .rating-value.m { color: var(--kl-danger); }
  html[data-kvl] #video-comments .post-text { margin: 9px 0 0 52px; max-width: 100%; box-sizing: border-box; word-break: break-word; padding: 0; background: none; font-size: 16px; line-height: 1.5; color: var(--kv-text); overflow-wrap: anywhere; }
  html[data-kvl] #video-comments .post-text > br:last-child { display: none; }
  html[data-kvl] #video-comments .post-text a { color: var(--kl-accent); }
  html[data-kvl] #video-comments ul.thread > li#thread-load { padding: 0; border: 0 !important; background: none !important; text-align: center; }
  html[data-kvl] #video-comments ul.thread > li#thread-load > a { display: inline-block; padding: 6px 24px; border-radius: 10px; border: 1px solid var(--kv-line); background: var(--kv-surface-2); color: var(--kv-text) !important; font-size: 16px; font-weight: 600; text-decoration: none; }
  html[data-kvl] #video-comments ul.thread > li#thread-load > a:hover { background: var(--kv-surface-3); }

  /* ---- общие компоненты Kinopub ---- */
  .kvl-sec { min-width: 0; margin: 0 0 32px; padding: 0; color: var(--kv-text); font-family: var(--kl-font); }
  html .kvl-h, .kvl-h { display: flex; align-items: center; gap: 8px; margin: 0 0 12px; font-size: 18px; font-weight: 700 !important; line-height: 1.2; color: var(--kv-text) !important; }
  .kvl-h small { font-size: 14px; font-weight: 600; color: var(--kv-text-3); background: none; border: 0; padding: 0; }
  .kvl-chip { display: inline-flex; align-items: center; height: 30px; padding: 0 12px; box-sizing: border-box; border: 1px solid var(--kv-line); border-radius: 10px; background: var(--kv-surface-2); color: var(--kv-text) !important; font-size: 14px; font-weight: 600; line-height: 21px; text-decoration: none !important; white-space: nowrap; }
  a.kvl-chip:hover { background: var(--kv-surface-3); }
  .kvl-chip.acc { color: var(--kl-accent) !important; border-color: rgba(var(--kl-accent-rgb), .35); background: rgba(var(--kl-accent-rgb), .08); }
  .kvl-chip.age { color: var(--kl-warn) !important; border-color: rgba(var(--kl-warn-rgb), .32); background: rgba(var(--kl-warn-rgb), .09); }
  .kvl-btn { display: flex; align-items: center; justify-content: center; gap: 6px; box-sizing: border-box; width: 100%; margin: 0; padding: 6px 12px; border: 1px solid var(--kv-line); border-radius: 10px; background: var(--kv-surface-2); color: var(--kv-text) !important; font: inherit; font-size: 16px; font-weight: 600; line-height: 24px; text-align: center; text-decoration: none !important; cursor: pointer; }
  .kvl-btn:hover { background: var(--kv-surface-3); }
  html[data-kvt] button.kvl-btn { background: var(--kv-surface-2); border: 1px solid var(--kv-line); border-radius: 10px; }
  html[data-kvt] button.kvl-btn:hover { background: var(--kv-surface-3); border-color: var(--kv-line); }
  .kvl-btn svg { width: 16px; height: 16px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }

  /* карточка постера: kp-poster */
  .kvl-card { display: flex; flex-direction: column; min-width: 0; padding: 6px; font-size: 16px; line-height: 24px; box-sizing: border-box; border: 1px solid var(--kl-pline); border-radius: 20px; background: var(--kl-pbg); box-shadow: var(--kl-pshadow); color: var(--kv-text) !important; font-family: var(--kl-font); text-decoration: none !important; transition: transform .2s ease, background-color .2s ease, border-color .2s ease, box-shadow .2s ease; }
  .kvl-card:hover, .kvl-card:focus-visible { transform: translateY(-2px); background: var(--kl-phbg); border-color: var(--kl-phline); box-shadow: var(--kl-phshadow); }
  .kvl-cp { position: relative; display: block; aspect-ratio: 2 / 3; overflow: hidden; border-radius: 16px; background: var(--kv-surface-2); box-shadow: var(--kl-pimg); }
  .kvl-cp img { display: block; width: 100%; height: 100%; object-fit: cover; }
  .kvl-cp::after { content: ""; position: absolute; inset: 0; background: linear-gradient(180deg, rgba(0,0,0,.35) 0%, transparent 28%, transparent 62%, rgba(0,0,0,.78) 100%); pointer-events: none; }
  .kvl-rt { position: absolute; z-index: 1; right: 4px; bottom: 4px; left: 4px; display: flex; flex-wrap: wrap; justify-content: center; gap: 3px; }
  .kvl-pill { display: inline-flex; align-items: center; box-sizing: border-box; gap: 4px; height: 20px; padding: 0 8px; border: 1px solid rgba(255,255,255,.14); border-radius: 999px; background: rgba(8,8,10,.8); color: #eef1f5 !important; font-size: 11px; font-weight: 700; line-height: 1; white-space: nowrap; }
  .kvl-pill svg { width: 11px; height: 11px; fill: none; stroke: currentColor; stroke-width: 2; stroke-linecap: round; stroke-linejoin: round; }
  /* плашки рейтинга и счётчиков на постере: как .kp-rating-pill на Kinopub (20px, 1/5, 10.5px/700, фон rgba(8,8,10,.8), gap 2) */
  .kvl-pill.kvl-rp { gap: 2px; height: 20px; padding: 1px 5px; border: 0; font-size: 10.5px; font-weight: 700; line-height: 1; color: #eef1f5 !important; }
  html .kvl-cp .kvl-pill.kvl-rp, html[data-kvt] .kvl-cp .kvl-pill.kvl-rp.p, html[data-kvt] .kvl-cp .kvl-pill.kvl-rp.m { color: #eef1f5 !important; }
  @media (max-width: 575px) { .kvl-pill.kvl-rp { height: 18px; padding: 0 3px; font-size: 10px; } }
  .kvl-pill.kvl-rp svg { width: 10px; height: 10px; flex: none; }
  .kvl-pill.kvl-rp svg.kvl-kw, .kvl-chip svg.kvl-kw { fill: currentColor; stroke: none; }
  .kvl-mk { display: inline-block; flex: none; font-style: normal; }
  .kvl-mk-kp { width: 10px; height: 10px; background-color: #ff6600; -webkit-mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 215 215'%3E%3Cpath d='M215 121.415l-99.297-6.644 90.943 36.334a106.416 106.416 0 0 0 8.354-29.69zM194.608 171.609C174.933 197.942 143.441 215 107.948 215 48.33 215 0 166.871 0 107.5 0 48.13 48.33 0 107.948 0c35.559 0 67.102 17.122 86.77 43.539l-90.181 48.07L162.57 32.25h-32.169L90.892 86.862V32.25H64.77v150.5h26.123v-54.524l39.509 54.524h32.169l-56.526-57.493 88.564 46.352zM206.646 63.895l-90.308 36.076L215 93.583a106.396 106.396 0 0 0-8.354-29.688z'/%3E%3C/svg%3E") center / contain no-repeat; mask: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 215 215'%3E%3Cpath d='M215 121.415l-99.297-6.644 90.943 36.334a106.416 106.416 0 0 0 8.354-29.69zM194.608 171.609C174.933 197.942 143.441 215 107.948 215 48.33 215 0 166.871 0 107.5 0 48.13 48.33 0 107.948 0c35.559 0 67.102 17.122 86.77 43.539l-90.181 48.07L162.57 32.25h-32.169L90.892 86.862V32.25H64.77v150.5h26.123v-54.524l39.509 54.524h32.169l-56.526-57.493 88.564 46.352zM206.646 63.895l-90.308 36.076L215 93.583a106.396 106.396 0 0 0-8.354-29.688z'/%3E%3C/svg%3E") center / contain no-repeat; }
  .kvl-mk-imdb { padding: 0 2px; border-radius: 6px; background: #f5c518; color: #000 !important; font-size: 7.5px; font-weight: 800; line-height: 9.75px; letter-spacing: 0; }
  .kvl-chip .kvl-mk-kp { width: 16px; height: 16px; margin-right: 6px; }
  .kvl-chip .kvl-mk-imdb { margin-right: 6px; padding: 0 3px; border-radius: 6px; font-size: 11px; line-height: 14px; }
  .kvl-chip b { margin-left: 0; }
  .kvl-cm { display: block; padding: 8px 4px 2px; }
  .kvl-cn { margin: 0; min-height: 1.3em; font-size: 14px; font-weight: 700; letter-spacing: -.01em; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; word-break: break-word; }
  .kvl-cs { display: block; min-height: 18px; margin-top: 2px; overflow: hidden; color: var(--kv-text-2); font-size: 12px; line-height: 18px; text-overflow: ellipsis; white-space: nowrap; }
  /* сетка карточек: 3 / 4 / 6 колонок, как kp-grid */
  .kvl-grid { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 8px; }
  /* как .kp-grid на Kinopub: резиновая, от 576 px 4 колонки, от 1200 px 6, от 1920 px auto-fill от 236 px; зазор 16 px (при окне 1503 карточка 220,6 px) */
  @media (min-width: 576px) { .kvl-grid { grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 16px; } }
  @media (min-width: 1200px) { .kvl-grid { grid-template-columns: repeat(6, minmax(0, 1fr)); } }
  @media (min-width: 1920px) { .kvl-grid { grid-template-columns: repeat(auto-fill, minmax(236px, 1fr)); } }
  /* плашки по данным страницы канала: длительность, качество, CAM */
  /* верхний ряд как .kp-poster-top: 4 px от края постера, gap 4, высота 20; слева длительность, справа качество (та же пилюля .kvl-rp), CAM красным */
  .kvl-top { position: absolute; z-index: 1; top: 4px; right: 4px; left: 4px; display: flex; align-items: flex-start; justify-content: flex-start; gap: 4px; pointer-events: none; }
  .kvl-pill.kvl-q { margin-left: auto; }
  .kvl-pill.kvl-cam { margin-left: auto; background: rgba(198,40,40,.92); color: #fff !important; letter-spacing: .04em; }
  .kvl-spin { position: absolute; z-index: 2; top: 10px; left: 50%; width: 14px; height: 14px; margin-left: -7px; box-sizing: border-box; border: 2px solid rgba(255,255,255,.28); border-top-color: rgba(255,255,255,.9); border-radius: 50%; background: rgba(8,8,10,.35); pointer-events: none; animation: kvl-spin .7s linear infinite; transition: opacity .15s; }
  .kvl-spin.off { opacity: 0; }
  @keyframes kvl-spin { to { transform: rotate(360deg); } }
  @media (prefers-reduced-motion: reduce) { .kvl-spin { animation-duration: 1.6s; } }
  .kvl-card.kvl-bad .kvl-cp img { filter: grayscale(.9) brightness(.6); }
  .kvl-card.kvl-bad { opacity: .82; }
  html.kvl-nocam .kvl-grid > .kvl-card.kvl-bad { display: none; }
  .kvl-seg { flex: none; display: inline-flex; align-self: center; margin: 0 0 2px auto; padding: 2px; border: 1px solid var(--kv-line); border-radius: 10px; background: var(--kv-surface-2); }
  .kvl-seg a, .kvl-seg button { appearance: none; -webkit-appearance: none; margin: 0; padding: 3px 12px; border: 0 !important; border-radius: 8px; background: none !important; box-shadow: none !important; color: var(--kv-text-2) !important; font: inherit; font-size: 14px; line-height: 22px; cursor: pointer; white-space: nowrap; }
  .kvl-seg a.on, .kvl-seg button[aria-pressed=true] { background: var(--kv-surface) !important; color: var(--kv-text) !important; box-shadow: 0 0 0 1px var(--kv-line) !important; }
  /* лента: kp-strip--posters */
  .kvl-strip { position: relative; display: flow-root; }
  .kvl-strip-track { display: flex; gap: 8px; overflow-x: auto; overscroll-behavior-x: contain; scroll-snap-type: x mandatory; scrollbar-width: none; padding-block: 4px; margin-block: -4px; }
  .kvl-strip-track::-webkit-scrollbar { display: none; }
  .kvl-strip-track > .kvl-card { flex: 0 0 auto; width: calc((100% - 3 * 8px) / 3.25); scroll-snap-align: start; }
  @media (min-width: 576px) { .kvl-strip-track { gap: 16px; } .kvl-strip-track > .kvl-card { width: calc((100% - 4 * 16px) / 4.25); } }
  @media (min-width: 1200px) { .kvl-strip-track > .kvl-card { width: calc((100% - 6 * 16px) / 6.25); } }
  html[data-kvt] .kvl-strip-arrow { border-radius: 50%; border: 1px solid var(--kv-line); background: var(--kv-surface-2); }
  html[data-kvt] .kvl-strip-arrow:hover { background: var(--kv-surface-3); border-color: var(--kv-line); }
  .kvl-strip-arrow { position: absolute; top: 50%; z-index: 2; display: none; align-items: center; justify-content: center; width: 44px; height: 44px; padding: 0; border: 1px solid var(--kv-line); border-radius: 50%; background: var(--kv-surface-2); color: var(--kv-text); box-shadow: var(--kv-shadow); transform: translateY(-50%); cursor: pointer; }
  .kvl-strip-arrow svg { width: 20px; height: 20px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }
  .kvl-strip-arrow:hover { background: var(--kv-surface-3); }
  .kvl-strip-arrow[disabled] { opacity: .35; }
  .kvl-strip-arrow.prev { left: -8px; } .kvl-strip-arrow.next { right: -8px; }
  @media (min-width: 992px) { .kvl-strip.has-overflow .kvl-strip-arrow { display: inline-flex; } }

  /* заголовок страницы фильма */
  #kvl-head { margin: 0 0 20px; font-family: var(--kl-font); color: var(--kv-text); }
  #kvl-head .kvl-title { margin: 0 0 8px; font-size: 37.6px; font-weight: 800; line-height: 1.1; letter-spacing: -.01em; color: var(--kv-text); }
  #kvl-head .kvl-orig { font-size: 18px; line-height: 1.4; color: var(--kv-text-2); }
  #kvl-head .kvl-ep { margin-top: 4px; font-size: 16px; color: var(--kv-text-2); }
  #kvl-head .kvl-chips { display: flex; flex-wrap: wrap; gap: 8px; margin-top: 16px; min-height: 30px; }
  #kvl-head .kvl-hr { height: 1px; margin-top: 20px; background: var(--kv-line); }

  /* две колонки: постер + кнопки | вкладки + информация */
  #kvl-info { margin-bottom: 32px; }
  #kvl-info .kvl-wrap { display: grid; grid-template-columns: calc((100% + 24px) / 3 - 24px) minmax(0, 1fr); gap: 24px; align-items: start; }
  @media (min-width: 992px) { #kvl-info .kvl-wrap { grid-template-columns: calc((100% + 24px) / 4 - 24px) minmax(0, 1fr); } }
  @media (max-width: 767px) { #kvl-info .kvl-wrap { grid-template-columns: 1fr; } #kvl-info .kvl-poster { max-width: 240px; } }
  #kvl-info .kvl-poster img.kvl-cover { display: block; width: 100%; aspect-ratio: 2 / 3; object-fit: cover; border-radius: 16px; background: var(--kv-surface-2); box-shadow: var(--kl-pimg); }
  #kvl-info .kvl-vote { display: flex; gap: 8px; margin-top: 12px; }
  #kvl-info .kvl-vote .kvl-btn { flex: 1 1 0; width: auto; min-width: 0; }
  #kvl-info .kvl-vote .kvl-btn.up svg { color: var(--kl-accent); } #kvl-info .kvl-vote .kvl-btn.dn svg { color: var(--kl-danger); }
  #kvl-info .kvl-vote .kvl-btn.off { opacity: .75; }
  #kvl-info .kvl-stack { display: flex; flex-direction: column; gap: 8px; margin-top: 12px; }
  .kvl-tabnav { display: flex; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; border-bottom: 1px solid var(--kv-line); margin: 0 0 16px; padding: 0; list-style: none; }
  .kvl-tabnav::-webkit-scrollbar { display: none; }
  html[data-kvt] .kvl-tabnav button { appearance: none; -webkit-appearance: none; flex: none; margin: 0 0 -1px; padding: 8px 16px; border: 1px solid transparent; border-radius: 10px 10px 0 0; background: none !important; box-shadow: none; text-shadow: none; color: var(--kv-text-2); font: inherit; font-family: var(--kl-font); font-size: 16px; line-height: 24px; cursor: pointer; }
  html[data-kvt] .kvl-tabnav button:hover { color: var(--kv-text); border-color: transparent; }
  html[data-kvt] .kvl-tabnav button.on:hover, html[data-kvt] .kvl-tabnav button.on { color: var(--kv-text); background: var(--kv-surface) !important; border-color: var(--kv-line); border-bottom-color: var(--kv-surface); }
  #kvl-info .kvl-pane[hidden] { display: none; }
  #kvl-info .kvl-desc { margin: 0 0 16px; font-size: 16px; line-height: 24px; color: var(--kv-text); white-space: pre-line; }
  #kvl-info .kvl-desc.none { color: var(--kv-text-3); }
  #kvl-info .kvl-hr2 { height: 1px; margin: 16px 0; background: var(--kv-line); }
  #kvl-info .kvl-lead { margin: 0 0 8px; font-size: 20px; font-weight: 300; line-height: 30px; color: var(--kv-text); }
  #kvl-info dl.kvl-dl { margin: 0; }
  #kvl-info dl.kvl-dl > div { display: grid; grid-template-columns: 172px minmax(0, 1fr); gap: 12px; padding: 12px 0; }
  #kvl-info dl.kvl-dl > div + div { border-top: 1px solid var(--kv-line); }
  @media (max-width: 767px) { #kvl-info dl.kvl-dl > div { grid-template-columns: minmax(0, 1fr); gap: 2px; } }
  #kvl-info dl.kvl-dl dt { margin: 0; color: var(--kv-text-2); font-size: 16px; font-weight: 600; line-height: 24px; }
  #kvl-info dl.kvl-dl dd { margin: 0; min-width: 0; font-size: 16px; line-height: 24px; color: var(--kv-text); overflow-wrap: anywhere; }
  #kvl-info dl.kvl-dl dd a:not(.kvl-btn) { color: var(--kv-text); text-decoration: none; }
  #kvl-info dl.kvl-dl dd a:not(.kvl-btn):hover { color: var(--kl-accent); }
  #kvl-info dl.kvl-dl dd .kvl-sm { font-size: 13px; color: var(--kv-text-3); }
  #kvl-info dl.kvl-dl dd .kvl-krs { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
  .kvl-chip b { font-weight: 800; }
  .kvl-chip small { margin-left: 6px; font-size: 12px; font-weight: 400; color: var(--kv-text-3); }
  #kvl-info dl.kvl-dl dd img.kvl-kp { display: block; height: 32px; width: auto; border-radius: 6px; }
  #kvl-info dl.kvl-dl dd .video-etc { margin-top: 10px; padding: 12px 14px; border: 1px solid var(--kv-line); border-radius: 10px; background: var(--kv-surface); font-size: 14px; }
  #kvl-info dl.kvl-dl dd .video-etc input, #kvl-info dl.kvl-dl dd .video-etc textarea { width: 100%; box-sizing: border-box; margin: 4px 0 0; }
  #kvl-info dl.kvl-dl dd .kvl-share a { margin-right: 10px; }
  #kvl-info .kvl-frames { width: 0; min-width: 100%; display: flex; gap: 10px; overflow-x: auto; padding: 2px 0 10px; scrollbar-width: thin; }
  #kvl-info .kvl-frames a { flex: none; line-height: 0; }
  #kvl-info .kvl-frames img { height: 110px; width: auto; border-radius: 10px; box-shadow: 0 0 0 1px var(--kv-line); background: var(--kv-surface-2); }
  #kvl-info .kvl-tcbox .block-side { border: 0; padding: 0; margin: 0; background: none; max-width: 560px; }
  #kvl-info.kvl-loading .kvl-main { opacity: .9; }

  /* ---- серии (kp-episode) ---- */
  #kvl-eps .kvl-tabnav { margin-bottom: 14px; }
  #kvl-eps .kvl-eps-row { width: 0; min-width: 100%; display: flex; gap: 12px; overflow-x: auto; padding: 4px 2px 12px; scroll-snap-type: x proximity; scrollbar-width: thin; }
  #kvl-eps .kvl-ep { flex: none; width: 260px; overflow: hidden; scroll-snap-align: start; border: 1px solid var(--kv-line); border-radius: 16px; background: var(--kv-surface); color: var(--kv-text) !important; text-decoration: none !important; transition: border-color .15s ease; }
  #kvl-eps .kvl-ep:hover { border-color: var(--kv-line-2); }
  #kvl-eps .kvl-ep.cur { border-color: var(--kl-accent); box-shadow: 0 0 0 2px rgba(var(--kl-accent-rgb), .45); }
  #kvl-eps .kvl-et { position: relative; display: block; aspect-ratio: 16 / 9; overflow: hidden; background: var(--kv-surface-2); }
  #kvl-eps .kvl-et img { display: block; width: 100%; height: 100%; object-fit: cover; }
  #kvl-eps .kvl-dur { position: absolute; right: 8px; bottom: 8px; padding: 1px 7px; border-radius: 6px; background: rgba(8,10,15,.72); color: #eef1f5; font-size: 12px; font-weight: 700; }
  #kvl-eps .kvl-em { display: flex; flex-direction: column; gap: 2px; padding: 8px 12px 12px; }
  #kvl-eps .kvl-en { font-size: 14px; font-weight: 600; line-height: 1.3; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #kvl-eps .kvl-ep.cur .kvl-en { color: var(--kl-accent); }
  #kvl-eps .kvl-es { font-size: 12px; color: var(--kv-text-3); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  #kvl-eps .kvl-note { padding: 8px 0; font-size: 14px; color: var(--kv-text-3); }

  /* ---- рецензии ---- */
  #kvl-reviews .kvl-rvs { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 520px), 1fr)); gap: 16px; align-items: start; }
  .kvl-rv { padding: 16px 20px; border-radius: 16px; background: var(--kv-surface); border: 1px solid var(--kv-line); min-width: 0; }
  .kvl-rv-h { display: flex; align-items: center; gap: 12px; }
  .kvl-rv-h img { width: 40px; height: 40px; border-radius: 50%; object-fit: cover; background: var(--kv-surface-3); flex: none; }
  .kvl-rv-who { min-width: 0; flex: 1; }
  .kvl-rv-who a { font-size: 15px; font-weight: 600; color: var(--kv-text) !important; text-decoration: none; }
  .kvl-rv-who .gold { color: var(--kl-warn); margin-right: 3px; }
  .kvl-rv-who small { display: block; margin-top: 1px; font-size: 13px; color: var(--kv-text-3); }
  .kvl-rv-rate { flex: none; display: inline-flex; align-items: center; height: 26px; padding: 0 10px; box-sizing: border-box; border: 1px solid rgba(var(--kl-accent-rgb), .35); border-radius: 8px; font-size: 13px; font-weight: 700; color: var(--kl-accent); background: rgba(var(--kl-accent-rgb), .08); }
  .kvl-rv-rate.mid { color: var(--kl-warn); border-color: rgba(var(--kl-warn-rgb), .32); background: rgba(var(--kl-warn-rgb), .09); }
  .kvl-rv-rate.low { color: var(--kl-danger); border-color: color-mix(in srgb, var(--kl-danger) 35%, transparent); background: color-mix(in srgb, var(--kl-danger) 8%, transparent); }
  .kvl-rv-t { margin: 12px 0 6px; font-size: 16px; font-weight: 700; line-height: 1.3; }
  .kvl-rv-x { font-size: 15px; line-height: 1.55; color: var(--kv-text); white-space: pre-line; overflow-wrap: anywhere; }
  .kvl-rv-x.clamp { display: -webkit-box; -webkit-line-clamp: 7; -webkit-box-orient: vertical; overflow: hidden; }
  .kvl-rv-more { appearance: none; -webkit-appearance: none; margin-top: 6px; padding: 0; border: 0 !important; box-shadow: none !important; background: none !important; cursor: pointer; font: inherit; font-size: 14px; color: var(--kl-accent) !important; }
  html #kvl-reviews .kvl-rv-more { color: var(--kl-accent) !important; }
  .kvl-rv-f { display: flex; gap: 16px; margin-top: 12px; font-size: 13px; color: var(--kv-text-3); }
  html .kvl-rv-f a { color: var(--kv-text-3) !important; text-decoration: none; }
  .kvl-rv-f .p { color: var(--kl-accent); } .kvl-rv-f .m { color: var(--kl-danger); }
  `;
  function addCss() {
    if (D.getElementById('kvl-css')) return;
    const st = D.createElement('style'); st.id = 'kvl-css'; st.textContent = CSS;
    root.insertBefore(st, root.firstChild);
  }

  const el = (tag, cls, text) => { const e = D.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
  const sp = (s) => (s || '').replace(/\s+/g, ' ').trim();
  const nlText = (n) => { const c = n.cloneNode(true); for (const b of c.querySelectorAll('br')) b.replaceWith('\n'); return c.textContent.replace(/[ \t\u00a0]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim(); };
  function importHtml(html) {   // кусок HTML самого сайта (из его страницы канала): через DOMParser, без скриптов и microdata
    const d = parseDoc('<body>' + html + '</body>');
    for (const n of d.querySelectorAll('script, iframe, style')) n.remove();
    for (const n of d.querySelectorAll('[itemprop],[itemscope],[itemtype]')) { n.removeAttribute('itemprop'); n.removeAttribute('itemscope'); n.removeAttribute('itemtype'); }
    return [...d.body.childNodes].map((n) => D.importNode(n, true));
  }
  const NON_GENRE = /^(\d{4}|\d+\+|full ?hd|hd|uhd|4k|bdrip|web-?dl\w*|webrip|hdtv\w*|dvdrip|ts|camrip|hdrip|bd\w*|netflix|.*\b1080p|.*\b720p)$/i;
  const fmtDur = (d) => {
    if (!d) return ''; const p = d.split(':').map(Number); if (!p.length || p.some(isNaN)) return '';
    let h = 0, m = 0; if (p.length === 3) { h = p[0]; m = p[1] + (p[2] >= 30 ? 1 : 0); } else if (p.length === 2) { m = p[0] + (p[1] >= 30 ? 1 : 0); }
    if (m === 60) { h++; m = 0; }
    if (!h && !m) return '<1 мин'; return (h ? h + ' ч ' : '') + (m ? m + ' мин' : '');
  };

  // компактные числа на плашках постера: <1000 как есть, тысячи округлённо «2K», от миллиона «1,2M»; полное число идёт в title
  const cnumParse = (s) => { const m = /^([+\-\u2212]?)\s*(\d[\d\s\u00a0]*)$/.exec(String(s == null ? '' : s).trim()); return m ? { sg: m[1] === '\u2212' ? '-' : m[1], n: parseInt(m[2].replace(/[\s\u00a0]/g, ''), 10) } : null; };
  const cnum = (s) => {
    const r = cnumParse(s); if (!r) return String(s == null ? '' : s);
    if (r.n < 1000) return r.sg + r.n;
    if (r.n < 999500) return r.sg + Math.round(r.n / 1000) + 'K';
    return r.sg + (r.n / 1e6).toFixed(1).replace('.', ',').replace(/,0$/, '') + 'M';
  };
  const cfull = (s) => { const r = cnumParse(s); return r ? r.sg + r.n.toLocaleString('ru-RU') : String(s == null ? '' : s); };
  // значок «Мне нравится / не нравится» (bootstrap-icons hand-thumbs-up-fill, MIT); «не нравится» — тот же путь, перевёрнутый
  function thumbFill(down) {
    const s = D.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '0 0 16 16'); s.setAttribute('class', 'kvl-kw'); s.setAttribute('aria-hidden', 'true');
    const p = D.createElementNS(SVGNS, 'path');
    p.setAttribute('d', 'M6.956 1.745C7.021.81 7.908.087 8.864.325l.261.066c.463.116.874.456 1.012.965.22.816.533 2.511.062 4.51a10 10 0 0 1 .443-.051c.713-.065 1.669-.072 2.516.21.518.173.994.681 1.2 1.273.184.532.16 1.162-.234 1.733q.086.18.138.363c.077.27.113.567.113.856s-.036.586-.113.856c-.039.135-.09.273-.16.404.169.387.107.819-.003 1.148a3.2 3.2 0 0 1-.488.901c.054.152.076.312.076.465 0 .305-.089.625-.253.912C13.1 15.522 12.437 16 11.5 16H8c-.605 0-1.07-.081-1.466-.218a4.8 4.8 0 0 1-.97-.484l-.048-.03c-.504-.307-.999-.609-2.068-.722C2.682 14.464 2 13.846 2 13V9c0-.85.685-1.432 1.357-1.615.849-.232 1.574-.787 2.132-1.41.56-.627.914-1.28 1.039-1.639.199-.575.356-1.539.428-2.59z');
    if (down) p.setAttribute('transform', 'translate(0 16) scale(1 -1)');
    s.appendChild(p); return s;
  }
  const mkKp = () => el('i', 'kvl-mk kvl-mk-kp');
  const mkImdb = () => el('i', 'kvl-mk kvl-mk-imdb', 'IMDb');
  // порядок плашек как на Kinopub: оценка Krasview, Кинопоиск, IMDb, затем просмотры и комментарии
  function orderPills(rt) {
    const rank = (e) => (e.classList.contains('kvl-rate') ? 0 : e.classList.contains('kvl-pk') ? 1 : e.classList.contains('kvl-pi') ? 2 : e.classList.contains('kvl-eyep') ? 3 : 4);
    for (const e of [...rt.children].sort((x, y) => rank(x) - rank(y))) rt.appendChild(e);
  }

  // карточка постера (одна на «похожие», каталоги и результаты): 2:3, название в 2 строки, мелкая строка, плашка оценки
  function cardEl(c) {
    const a = el('a', 'kvl-card'); a.href = c.href; if (c.title) a.title = c.title;
    const p = el('span', 'kvl-cp');
    if (c.img) { const im = el('img'); im.src = posterOf(c.img); im.alt = ''; im.loading = 'lazy'; im.decoding = 'async'; p.appendChild(im); }
    const rt = el('span', 'kvl-rt');
    if (c.rate) { const r = el('span', 'kvl-pill kvl-rp kvl-rate ' + c.rate.c); r.title = 'Рейтинг Krasview: ' + cfull(c.rate.t); r.appendChild(thumbFill(c.rate.c === 'm')); r.appendChild(D.createTextNode(cnum(c.rate.t))); rt.appendChild(r); }
    if (c.views) { const vs = c.views.replace(/\u00a0/g, ' ').trim(); const vt = /^\d[\d ]*$/.test(vs) ? vs : vs.split(/\s+/)[0]; const v = el('span', 'kvl-pill kvl-rp kvl-eyep'); v.title = 'Просмотров: ' + cfull(vt); v.appendChild(icon('eye', 'kvl-i')); v.appendChild(D.createTextNode(cnum(vt))); rt.appendChild(v); }
    p.appendChild(rt);   // контейнер плашек нужен всегда: на вкладках без оценки и просмотров в карточке плашки приходят позже со страницы канала
    a.appendChild(p);
    let ttl = c.title || '', yr = '';
    if (c.sy) { const ym = /^(.*?)\s+((?:19|20)\d\d)$/.exec(ttl); if (ym) { ttl = ym[1]; yr = ym[2]; } }   // выдача поиска: год приписан к названию, показываем отдельно
    const parts = ttl.split(' / ');
    const m = el('span', 'kvl-cm'); m.appendChild(el('span', 'kvl-cn', parts[0].trim()));
    const sub = parts.slice(1).join(' / ').trim().replace(/\s+/g, ' '); const sub2 = [sub, yr].filter(Boolean).join(' \u00b7 '); if (sub2) m.appendChild(el('span', 'kvl-cs', sub2));
    a.appendChild(m);
    return a;
  }
  function parseCards(list) {
    if (!list) return [];
    return [...list.querySelectorAll('li > a')].map((a) => {
      const im = a.querySelector('img'); const r = a.querySelector('span > span'); let rate = null;
      if (r && /^(p|m)$/.test(r.className)) rate = { t: sp(r.textContent).replace('\u2212', '-'), c: r.className };
      const eye = a.querySelector('.i-eye'); let views = '';
      if (eye && eye.parentNode) views = sp(eye.parentNode.textContent);
      return { href: a.getAttribute('href'), title: a.getAttribute('title') || (im && im.alt) || '', img: im ? im.getAttribute('src') : '', img2: im ? im.getAttribute('srcset') || '' : '', rate, views };
    }).filter((c) => c.href);
  }
  function parseReviews(doc) {
    return [...doc.querySelectorAll('#review > li.review')].map((li) => {
      const a = li.querySelector('.info > a'); const av = li.querySelector('.avatar img');
      const rt = sp((li.querySelector('.rate') || {}).textContent); const rm = /(\d+)\s*из\s*(\d+)/.exec(rt);
      const pc = li.querySelector('.post_count a'); const rg = li.querySelector('.rating .p, .rating .m');
      return {
        name: a ? sp(a.textContent.replace('\u2605', '')) : '', href: a ? a.getAttribute('href') : '', vip: !!(a && a.querySelector('.gold')),
        avatar: av ? av.getAttribute('src') : '', date: sp((li.querySelector('.info small') || {}).textContent),
        title: sp((li.querySelector('.title') || {}).textContent), text: li.querySelector('.text') ? nlText(li.querySelector('.text')) : '',
        rate: rm ? [+rm[1], +rm[2]] : null, comments: pc ? sp(pc.textContent) : '', commentsHref: pc ? pc.getAttribute('href') : '',
        rating: rg ? sp(rg.textContent).replace('\u2212', '-') : '',
      };
    });
  }

  // данные страницы канала → компактный объект (его же кладём в кэш)
  function parseChannel(doc) {
    const h1 = doc.querySelector('#content-table h1') || doc.querySelector('h1[itemprop="name"]');
    const nameRaw = h1 ? sp(h1.textContent) : '';
    let year = ''; let nm = nameRaw; const ym = /^(.*?)\s+((?:19|20)\d{2})$/.exec(nameRaw); if (ym) { nm = ym[1]; year = ym[2]; }
    const parts = nm.split(' / '); const title = parts[0].trim(); const orig = parts.slice(1).join(' / ').trim();
    const av = doc.getElementById('avatar'); const big = av && av.closest('a');
    const o = { title, orig, year, poster: av ? av.getAttribute('src') : '', posterBig: big ? big.getAttribute('href') : '', rows: [], desc: '', tags: [], kp: null, followers: '', created: '',
      similar: [], reviews: [], cats: [], videos: [], frames: [] };
    const side = [...doc.querySelectorAll('.block-side')].find((n) => n.querySelector('b')) || null;
    if (side) {
      let label = '', buf = [];
      const flush = () => {
        if (label && buf.length) {
          const tmp = D.createElement('div'); for (const n of buf) tmp.appendChild(n.cloneNode(true));
          const html = tmp.innerHTML.replace(/^\s*:\s*/, '').trim(); if (html) o.rows.push({ l: label.replace(/:$/, ''), h: html });
        }
        label = ''; buf = [];
      };
      for (const n of [...side.childNodes]) {
        if (n.nodeType === 1 && n.classList.contains('hr2')) { flush(); break; }
        if (n.nodeType === 1 && n.tagName === 'BR') { flush(); continue; }
        if (n.nodeType === 1 && n.tagName === 'B' && !label) { label = n.textContent.trim(); continue; }
        if (label) buf.push(n);
      }
      flush();
      const d = side.querySelector('[itemprop="description"]'); if (d) o.desc = d.textContent.trim();
      const g = side.querySelector('span.gray');
      if (g) {
        o.tags = [...g.querySelectorAll('a')].map((a) => ({ t: a.textContent.trim(), h: a.getAttribute('href') }));
        const cm = /Дата создания:\s*([^\n]+?)(?:Теги|$)/i.exec(g.textContent.replace(/\s+/g, ' ')); if (cm) o.created = cm[1].trim();
      }
    }
    const kpa = doc.querySelector('#info a[href*="kinopoisk"]');
    if (kpa) { const im = kpa.querySelector('img'); o.kp = { h: kpa.getAttribute('href'), i: im ? im.getAttribute('src') : '', t: kpa.getAttribute('title') || '' }; }
    const ia = doc.querySelector('#info a[href*="imdb.com/title"]'); o.imdb = ia ? (ia.getAttribute('href') || '').replace(/\?.*$/, '') : '';
    if (!o.imdb) { const ip = doc.querySelector('.imdbRatingPlugin[data-title]'); const tt = ip && /^tt\d+$/.test(ip.getAttribute('data-title') || '') ? ip.getAttribute('data-title') : ''; if (tt) o.imdb = 'https://www.imdb.com/title/' + tt + '/'; }
    const fl = doc.getElementById('count-follower'); if (fl) o.followers = fl.textContent.trim();
    o.similar = parseCards(doc.getElementById('similar'));
    o.reviews = parseReviews(doc);
    o.cats = [...doc.querySelectorAll('#channel-category-line li a')].map((a) => ({ t: sp(a.textContent), h: a.getAttribute('href') }));
    o.videos = [...doc.querySelectorAll('ul.video-gallery:not(.carusel) li[id^="v-"]')].slice(0, 12).map((li) => ({ id: li.id.slice(2), dur: sp((li.querySelector('.ic') || {}).textContent) }));
    o.frames = [...doc.querySelectorAll('ul.video-gallery.carusel li')].map((li) => { const a = li.querySelector('a'); const im = li.querySelector('img'); return im ? { t: im.getAttribute('src'), t2: im.getAttribute('srcset') || '', f: a ? a.getAttribute('href') : '' } : null; }).filter(Boolean);
    return o;
  }

  function pageData(doc) {   // то, что есть на самой странице видео: сразу, без сети
    const o = { title: '', orig: '', year: '', poster: '', posterBig: '', rows: [], desc: '', tags: [], kp: null, followers: '', created: '', similar: [], reviews: [], cats: [], videos: [], frames: [], partial: true };
    const a = doc.querySelector('.block-title.video h1 a'); const nm = a ? sp(a.textContent) : '';
    const parts = nm.split(' / '); o.title = (parts[0] || '').trim(); o.orig = parts.slice(1).join(' / ').trim();
    const im = doc.querySelector('.block-title.video img.channel');
    if (im) o.poster = (im.getAttribute('src') || '').replace(/_48(\.\w+)$/, '$1');
    const d = doc.querySelector('#video-side .breakword-250'); if (d) o.desc = d.textContent.trim();
    o.tags = [...doc.querySelectorAll('#video-side a[href^="/video/tags/"]')].map((x) => ({ t: x.textContent.trim(), h: x.getAttribute('href') }));
    return o;
  }

  const linksOf = (h) => importHtml(h).filter((n) => n.tagName === 'A').map((n) => ({ t: sp(n.textContent), h: n.getAttribute('href') }));

  const QUAL = /^(full ?hd|hd|uhd|4k|bdrip.*|web-?dl.*|webrip.*|hdtv.*|dvdrip|ts|camrip|hdrip|bd.*|.*\b1080p|.*\b720p|.*\b2160p)$/i;
  function ageOf(data) {
    const r = (data.rows.find((x) => x.l === 'Возрастной рейтинг') || {}).h;
    const t = r ? sp(importHtml(r).map((n) => n.textContent).join('')) : '';
    if (t) return t;
    const g = (data.tags || []).find((x) => /^\d+\+$/.test(x.t)); return g ? g.t : '';
  }
  function buildHead(box, data, ctx) {
    box.textContent = '';
    box.appendChild(el('h1', 'kvl-title', data.title || ctx.title));
    if (data.orig) box.appendChild(el('div', 'kvl-orig', data.orig));
    if (ctx.sub) box.appendChild(el('div', 'kvl-ep', ctx.sub));
    const chips = el('div', 'kvl-chips');
    const year = data.year || ((data.tags || []).find((x) => /^(19|20)\d\d$/.test(x.t)) || {}).t;
    if (year) { const a = el('a', 'kvl-chip', year); a.href = (ctx.sec || '/movie') + '/tag/' + year; chips.appendChild(a); }
    const seen = new Set();
    const qrow = (data.rows.find((x) => x.l === 'Качество') || {}).h;
    const ql = [].concat(qrow ? linksOf(qrow) : [], (data.tags || []).filter((x) => QUAL.test(x.t)));
    for (const q of ql) { const k = q.t.toLowerCase(); if (!q.t || seen.has(k)) continue; seen.add(k); const a = el('a', 'kvl-chip acc', q.t); if (q.h) a.href = q.h; chips.appendChild(a); }
    const age = ageOf(data); if (age) chips.appendChild(el('span', 'kvl-chip age', age));
    box.appendChild(chips); box.appendChild(el('div', 'kvl-hr'));
  }

  function buildInfo(box, data, ctx) {
    box.textContent = '';
    box.classList.toggle('kvl-loading', !!data.partial);
    box.dataset.imdb = data.imdb || '';   // его читает Плеер: ссылка на IMDb рисуется не всегда
    const wrap = el('div', 'kvl-wrap');
    const poster = el('div', 'kvl-poster');
    if (data.poster) {
      const a = el('a'); a.href = data.posterBig || data.poster; a.target = '_blank'; a.rel = 'noopener';
      const im = el('img', 'kvl-cover'); const kid0 = kpIdOf(data.kp); im.src = kpKnown(kid0, 'big') || posterOf(data.poster); im.alt = data.title || ''; im.decoding = 'async'; a.appendChild(im); poster.appendChild(a);
      im.addEventListener('error', () => { const f = posterOf(data.poster); if (kid0 && f && im.src !== f) { kpuDel(kid0, 'big'); im.src = f; } });
      if (kid0) kpPoster(im, kid0, 'big');
    }
    if (ctx.vote) poster.appendChild(ctx.vote);
    const stack = el('div', 'kvl-stack');
    if (ctx.download) { ctx.download.className = 'kvl-btn'; stack.appendChild(ctx.download); }
    if (ctx.chHref) { const a = el('a', 'kvl-btn'); a.href = ctx.chHref + '#kvl-stay'; a.appendChild(icon(ctx.series ? 'list' : 'film', 'kvl-i')); a.appendChild(D.createTextNode(ctx.series ? 'Все серии и сезоны' : 'Страница фильма')); stack.appendChild(a); }
    if (filmHost) { const a = el('a', 'kvl-btn'); a.href = location.href; a.target = '_top'; a.appendChild(icon('film', 'kvl-i')); a.appendChild(D.createTextNode('Открыть отдельно')); stack.appendChild(a); }   // фильм поверх каталога: адрес в строке
    if (stack.childNodes.length) poster.appendChild(stack);

    const main = el('div', 'kvl-main');
    const rowOf = (l) => (data.rows.find((r) => r.l === l) || {}).h || '';
    // вкладки: Сюжет / Кадры / Таймкоды
    const panes = [];
    const desc = el('p', 'kvl-desc' + (data.desc ? '' : ' none'), data.desc || 'Описание отсутствует');
    panes.push({ t: 'Сюжет', n: desc });
    if (data.frames && data.frames.length) {
      const fr = el('div', 'kvl-frames');
      for (const f of data.frames) { const a = el('a'); a.href = f.f || f.t; a.target = '_blank'; a.rel = 'noopener'; const im = el('img'); im.src = f.t; if (f.t2) im.srcset = f.t2; im.loading = 'lazy'; im.alt = ''; a.appendChild(im); fr.appendChild(a); }
      panes.push({ t: 'Кадры', n: fr });
    }
    if (ctx.timecodes) { const tb = el('div', 'kvl-tcbox'); tb.appendChild(ctx.timecodes); panes.push({ t: 'Таймкоды', n: tb }); }
    const nav = el('div', 'kvl-tabnav'); nav.setAttribute('role', 'tablist'); const pw = el('div', 'kvl-panes');
    const btns = panes.map((p, i) => {
      const b = el('button', i ? '' : 'on', p.t); b.type = 'button'; b.setAttribute('role', 'tab');
      const pane = el('div', 'kvl-pane'); pane.appendChild(p.n); pane.hidden = !!i; pw.appendChild(pane); p.pane = pane;
      b.addEventListener('click', () => { panes.forEach((q, j) => { q.pane.hidden = j !== i; btns[j].classList.toggle('on', j === i); }); });
      nav.appendChild(b); return b;
    });
    main.appendChild(nav); main.appendChild(pw);
    main.appendChild(el('div', 'kvl-hr2'));
    main.appendChild(el('p', 'kvl-lead', 'Информация'));

    // таблица «Информация»
    const dl = el('dl', 'kvl-dl');
    const row = (label, node) => { if (!node) return; const d = el('div'); d.appendChild(el('dt', '', label)); const dd = el('dd'); if (typeof node === 'string') dd.textContent = node; else dd.appendChild(node); d.appendChild(dd); dl.appendChild(d); };
    const rowNodes = (label) => {
      const h = rowOf(label); if (!h) return null;
      const ls2 = linksOf(h);
      const w = el('span');
      if (ls2.length) { ls2.forEach((c, i) => { if (i) w.appendChild(D.createTextNode(', ')); const a = el('a', '', c.t); a.href = c.h; w.appendChild(a); }); return w; }
      const nodes = importHtml(h); if (!nodes.length || !sp(nodes.map((n) => n.textContent).join(''))) return null;
      for (const n of nodes) w.appendChild(n); return w;
    };
    if (data.kp && data.kp.h) {
      const w = el('span', 'kvl-krs');
      const a = el('a'); a.href = data.kp.h; a.target = '_blank'; a.rel = 'noopener'; a.title = data.kp.t || 'Кинопоиск';
      if (data.kp.i) { const im = el('img', 'kvl-kp'); im.src = data.kp.i; im.alt = 'Кинопоиск'; a.appendChild(im); } else a.textContent = 'Кинопоиск';
      w.appendChild(a);
      const kid = kpIdOf(data.kp);
      if (kid) kpLoad(kid).then((r) => {   // число вместо картинки 88x31: чипы «Кинопоиск 8.87» и «IMDb 8.5»
        if (!r) return; w.textContent = '';
        const chip = (name, v, votes, href, cls) => {
          const c = el(href ? 'a' : 'span', 'kvl-chip' + (cls ? ' ' + cls : '')); if (href) { c.href = href; c.target = '_blank'; c.rel = 'noopener'; }
          c.appendChild(name === 'IMDb' ? mkImdb() : mkKp()); c.appendChild(el('b', '', v)); c.appendChild(el('small', '', nfmt(votes))); c.title = name + ' ' + v + ' (' + nfmt(votes) + ' оценок)'; return c;
        };
        const imdbHref = data.imdb || 'https://www.imdb.com/find/?q=' + encodeURIComponent(((data.orig || data.title || '') + ' ' + (data.year || '')).trim()) + '&s=tt';
        if (r.k) w.appendChild(chip('Кинопоиск', r.k.toFixed(2), r.kv, 'https://www.kinopoisk.ru/film/' + kid + '/'));
        if (r.i) w.appendChild(chip('IMDb', r.i.toFixed(1), r.iv, imdbHref));
      });
      row('Рейтинг', w);
    }
    if (data.followers) row('Подписчики', data.followers);
    if (ctx.viewTotal) { const w = el('span'); w.appendChild(ctx.viewTotal); if (ctx.viewToday) { w.appendChild(D.createTextNode(' \u00b7 ')); w.appendChild(el('span', 'kvl-sm', 'сегодня ')); ctx.viewToday.style.display = 'inline'; w.appendChild(ctx.viewToday); } row('Просмотры', w); }
    const year = data.year || ((data.tags || []).find((x) => /^(19|20)\d\d$/.test(x.t)) || {}).t; if (year) row('Год выхода', year);
    row('Страна', rowNodes('Страна'));
    if (!data.partial) {
      const known = new Set(); for (const l of ['Год', 'Страна', 'Производство', 'Качество', 'Возрастной рейтинг', 'Режиссёр', 'Актер']) for (const x of linksOf(rowOf(l))) known.add(x.t.toLowerCase());
      const genres = (data.tags || []).filter((t) => t.t && !known.has(t.t.toLowerCase()) && !QUAL.test(t.t) && !/^((19|20)\d\d|\d+\+)$/.test(t.t));
      if (genres.length) { const w = el('span'); genres.forEach((g, i) => { if (i) w.appendChild(D.createTextNode(', ')); const a = el('a', '', g.t); a.href = g.h; w.appendChild(a); }); row('Жанр', w); }
    }
    row('Режиссёр', rowNodes('Режиссёр')); row('В ролях', rowNodes('Актер') || rowNodes('Актёр'));
    const dur = fmtDur(((data.videos || []).find((v) => v.id === ctx.vid) || {}).dur || ctx.dur); if (dur) row('Длительность', dur);
    const age = ageOf(data); if (age) row('Возраст', age);
    row('Качество', rowNodes('Качество'));
    const SKIP = /^(Год|Страна|Качество|Возрастной рейтинг|Режиссёр|Актер|Актёр)$/;
    for (const r of data.rows) { if (SKIP.test(r.l)) continue; row(r.l, rowNodes(r.l)); }
    if (data.created) row('Добавлено', data.created);
    if (ctx.uploader) row('Загрузил', ctx.uploader);
    if (ctx.share) { const w = el('div'); w.appendChild(ctx.share); if (ctx.shareLinks) w.appendChild(ctx.shareLinks); row('Поделиться', w); }
    main.appendChild(dl);
    wrap.appendChild(poster); wrap.appendChild(main); box.appendChild(wrap);
  }

  function section(id, title, count) {
    const s = el('section', 'kvl-sec'); s.id = id;
    const h = el('h2', 'kvl-h', title); if (count) h.appendChild(el('small', '', String(count)));
    s.appendChild(h); return s;
  }
  // горизонтальная лента карточек со стрелками (kp-strip)
  function strip(items) {
    const box = el('div', 'kvl-strip'); const tr = el('div', 'kvl-strip-track');
    for (const c of items) tr.appendChild(cardEl(c));
    const mk = (cls, name) => { const b = el('button', 'kvl-strip-arrow ' + cls); b.type = 'button'; b.setAttribute('aria-label', cls === 'prev' ? 'Назад' : 'Вперёд'); b.appendChild(icon(name, 'kvl-i')); return b; };
    const pv = mk('prev', 'chevL'), nx = mk('next', 'chevR');
    const upd = () => {
      const over = tr.scrollWidth > tr.clientWidth + 4; box.classList.toggle('has-overflow', over);
      pv.disabled = tr.scrollLeft < 4; nx.disabled = tr.scrollLeft + tr.clientWidth > tr.scrollWidth - 4;
    };
    pv.addEventListener('click', () => tr.scrollBy({ left: -tr.clientWidth * 0.85, behavior: 'smooth' }));
    nx.addEventListener('click', () => tr.scrollBy({ left: tr.clientWidth * 0.85, behavior: 'smooth' }));
    tr.addEventListener('scroll', upd, { passive: true });
    window.addEventListener('resize', upd);
    box.appendChild(pv); box.appendChild(tr); box.appendChild(nx);
    setTimeout(upd, 50); setTimeout(upd, 800);
    return box;
  }
  function putSimilar(box, items) {
    box.textContent = ''; box.hidden = !items.length; if (!items.length) return;
    box.appendChild(el('h2', 'kvl-h', 'Вас также могут заинтересовать'));
    box.appendChild(strip(items));
    try { watchCardData(); } catch (e) { /* ignore */ }
  }
  function putReviews(box, list) {
    box.textContent = ''; box.hidden = !list.length; if (!list.length) return;
    const h = el('h2', 'kvl-h', 'Рецензии'); h.appendChild(el('small', '', String(list.length))); box.appendChild(h);
    const g = el('div', 'kvl-rvs');
    for (const r of list) {
      const c = el('article', 'kvl-rv'); const hd = el('div', 'kvl-rv-h');
      if (r.avatar) { const im = el('img'); im.src = r.avatar; im.alt = ''; im.loading = 'lazy'; hd.appendChild(im); }
      const who = el('div', 'kvl-rv-who'); const a = el('a'); a.href = r.href || '#';
      if (r.vip) a.appendChild(el('span', 'gold', '\u2605')); a.appendChild(D.createTextNode(r.name)); who.appendChild(a); if (r.date) who.appendChild(el('small', '', r.date)); hd.appendChild(who);
      if (r.rate) { const k = r.rate[0] / (r.rate[1] || 5); hd.appendChild(el('span', 'kvl-rv-rate' + (k < 0.5 ? ' low' : k < 0.8 ? ' mid' : ''), r.rate[0] + ' из ' + r.rate[1])); }
      c.appendChild(hd);
      if (r.title) c.appendChild(el('div', 'kvl-rv-t', r.title));
      const x = el('div', 'kvl-rv-x', r.text); c.appendChild(x);
      if (r.text.length > 520) { x.classList.add('clamp'); const b = el('button', 'kvl-rv-more', 'Читать полностью'); b.type = 'button'; b.addEventListener('click', () => { const open = x.classList.toggle('clamp'); b.textContent = open ? 'Читать полностью' : 'Свернуть'; }); c.appendChild(b); }
      const f = el('div', 'kvl-rv-f');
      if (r.comments) { const cm = el('a', '', r.comments); if (r.commentsHref) cm.href = r.commentsHref; f.appendChild(cm); }
      if (r.rating) f.appendChild(el('span', /^-/.test(r.rating) ? 'm' : 'p', r.rating));
      if (f.childNodes.length) c.appendChild(f);
      g.appendChild(c);
    }
    box.appendChild(g);
  }

  // ---------- серии ----------
  const epOf = (a) => {
    const t = a.getAttribute('title') || '';
    const m = /(\d+)\s*сезон,?\s*(\d+(?:-\d+)?)\s*сери[яи]\s*(?:["«\u201c](.*?)["»\u201d])?\s*$/i.exec(t);
    return m ? { n: m[2] + ' серия', name: m[3] || '' } : { n: sp(t.replace(/^.*? - /, '')), name: '' };
  };
  const epItems = (d) => [...d.querySelectorAll('ul.video-gallery li')].map((li) => {
    const a = li.querySelector('a[itemprop="url"]'); if (!a) return null;
    const im = li.querySelector('img'); const e = epOf(a); const href = a.getAttribute('href');
    return { id: ((/\/video\/(\d+)/.exec(href)) || [])[1] || '', href, k: epKey(a), n: e.n, name: e.name, dur: sp((li.querySelector('.ic') || {}).textContent), t: im ? im.getAttribute('src') : '', t2: im ? im.getAttribute('srcset') || '' : '' };
  }).filter(Boolean);
  async function fetchSeason(chHref, cat) {
    const key = 's:' + chHref + '|' + cat.h; const c = ls.fresh(key, 6 * 3600e3); if (c) return c;
    const base = new URL(cat.h, chHref).href; let d = parseDoc(await fetchText(base)); let items = epItems(d);
    const pages = [...d.querySelectorAll('#thread-navchannel a, .pager a')].map((a) => +((/[?&]page=(\d+)/.exec(a.getAttribute('href') || '') || [])[1])).filter(Boolean);
    for (let p = 2; p <= Math.min(Math.max(1, ...pages), 5); p++) { const u = new URL(base); u.searchParams.set('page', String(p)); items = items.concat(epItems(parseDoc(await fetchText(u.href)))); }
    items.sort((x, y) => x.k[0] - y.k[0] || x.k[1] - y.k[1]);
    ls.set(key, items); return items;
  }
  function putEpisodes(box, data, ctx) {
    const cats = (data.cats || []).filter((c) => !/^Все$/i.test(c.t));
    if (!cats.length || !ctx.series) { box.hidden = true; return; }
    box.hidden = false; box.textContent = '';
    box.appendChild(el('h2', 'kvl-h', 'Серии'));
    const tabs = el('div', 'kvl-tabnav'); const row = el('div', 'kvl-eps-row');
    box.appendChild(tabs); box.appendChild(row);
    let cur = cats.find((c) => ctx.season && new RegExp('^Сезон\\s*' + ctx.season + '$', 'i').test(c.t)) || cats.find((c) => /^Сезон/i.test(c.t)) || cats[0];
    const btns = new Map(); let token = 0;
    const show = async (cat) => {
      const my = ++token; for (const [c, b] of btns) b.classList.toggle('on', c === cat);
      row.textContent = ''; row.appendChild(el('div', 'kvl-note', 'Загрузка…'));
      let items; try { items = await fetchSeason(ctx.chHref, cat); } catch (e) { if (my === token) { row.textContent = ''; row.appendChild(el('div', 'kvl-note', 'Не удалось загрузить список серий')); } return; }
      if (my !== token) return; row.textContent = '';
      let curEl = null;
      for (const it of items) {
        const a = el('a', 'kvl-ep' + (it.id === ctx.vid ? ' cur' : '')); a.href = it.href;
        const t = el('span', 'kvl-et'); if (it.t) { const im = el('img'); im.src = it.t; if (it.t2) im.srcset = it.t2; im.loading = 'lazy'; im.alt = ''; t.appendChild(im); }
        if (it.dur) t.appendChild(el('span', 'kvl-dur', it.dur)); a.appendChild(t);
        const m = el('span', 'kvl-em'); m.appendChild(el('span', 'kvl-en', it.n)); if (it.name) m.appendChild(el('span', 'kvl-es', it.name)); a.appendChild(m);
        row.appendChild(a); if (it.id === ctx.vid) curEl = a;
      }
      if (curEl) row.scrollLeft = Math.max(0, curEl.offsetLeft - row.offsetLeft - 8);
    };
    for (const c of cats) { const b = el('button', '', c.t); b.type = 'button'; b.addEventListener('click', () => show(c)); tabs.appendChild(b); btns.set(c, b); }
    show(cur);
  }

  function makeVote(counters) {
    const w = counters && counters.querySelector('.object-rating'); if (!w) return null;
    const up = w.querySelector('img.rating-up'), dn = w.querySelector('img.rating-down');
    const vals = w.querySelectorAll('.rating-val');   // [не нравится, нравится]
    const box = el('div', 'kvl-vote');
    const mk = (cls, name, img) => {
      const b = el('button', 'kvl-btn ' + cls); b.type = 'button'; b.appendChild(icon(name, 'kvl-i')); const n = el('span'); b.appendChild(n);
      b.addEventListener('click', () => { if (img) img.click(); setTimeout(sync, 700); setTimeout(sync, 2000); });
      return { b, n, img };
    };
    const U = mk('up', 'thumbUp', up), N = mk('dn', 'thumbDown', dn);
    const sync = () => {
      const v = w.querySelectorAll('.rating-val'); U.n.textContent = v[1] ? v[1].textContent : ''; N.n.textContent = v[0] ? v[0].textContent : '';
      const net = w.querySelector('span.p, span.m'); const t = net ? 'Итог: ' + net.textContent : '';
      U.b.title = 'Мне нравится' + (t ? ' (' + t + ')' : ''); N.b.title = 'Мне не нравится';
      U.b.classList.toggle('off', !!(up && up.classList.contains('inactive'))); N.b.classList.toggle('off', !!(dn && dn.classList.contains('inactive')));
    };
    sync(); try { new MutationObserver(sync).observe(w, { childList: true, subtree: true, characterData: true, attributes: true }); } catch (e) { /* ignore */ }
    box.appendChild(U.b); box.appendChild(N.b);
    void vals; return box;
  }

  // теги страницы фильма ведут в каталог раздела с этим тегом (сервер ставит фильтр и редиректит), каталог показывает полосу фильтра
  function tagHints(box, ctx) {
    const what = ctx.sec === '/series' ? 'сериалы' : ctx.sec === '/anime' ? 'аниме' : 'фильмы';
    for (const a of box.querySelectorAll('a[href*="/tag/"]')) {
      if (!/\/(movie|series|anime)\/tag\//.test(a.getAttribute('href') || '')) continue;
      a.title = (what === 'аниме' ? 'Показать всё аниме' : 'Показать все ' + what) + ' с тегом «' + sp(a.textContent) + '»';
    }
  }

  function initVideoLayout() {
    const cont = D.getElementById('video-container');
    if (!cont) return;
    const wrap = cont.parentNode;
    const side = D.getElementById('video-side');
    // что берём из родных блоков (они скрыты CSS)
    let download = null, timecodes = null, uploader = null;
    const counters = D.getElementById('video-counters');
    if (side) {
      const dl = side.querySelector(':scope > a.button-i'); if (dl) { download = dl; }
      const tcul = side.querySelector('ul.user-video-side'); const tcb = tcul && tcul.closest('.block-side');
      if (tcb) { const h = tcb.querySelector('h2'); if (h) h.remove(); timecodes = tcb; }
      const up = side.querySelector('table.list td.info > a'); if (up) { uploader = el('a', '', up.textContent.replace(/^[\s\u2605]+/, '').trim()); uploader.href = up.getAttribute('href'); }
    }
    let share = null, shareLinks = null, viewTotal = null, viewToday = null;
    if (counters) {
      viewTotal = counters.querySelector('#count-view'); viewToday = counters.querySelector('#count-view-today');
      const sc = [...counters.querySelectorAll(':scope > .counter')].find((c) => /Поделиться/.test(c.textContent));
      if (sc) { share = sc.querySelector(':scope > div'); if (share) share.classList.add('kvl-share'); }
      shareLinks = counters.querySelector('#video-links');
    }
    const chA = [...D.querySelectorAll('.block-title.video a[href]')].find((a) => /^\/(movie|series|anime)\//.test(a.getAttribute('href')));
    const chCi = chA ? chInfo(chA.getAttribute('href')) : null;
    const h1 = D.querySelector('.block-title.video h1');
    const sm = h1 && /(\d+)\s*сезон/i.exec(h1.textContent);
    let sub = '';
    if (h1) { const c = h1.cloneNode(true); for (const n of c.querySelectorAll('a, span')) n.remove(); sub = sp(c.textContent).replace(/^[\u2014\-\s]+/, ''); if (/^Фильм$/i.test(sub)) sub = ''; }
    const ctx = { title: (chA && chA.textContent.trim()) || '', chHref: chCi ? chCi.href : '', series: !!(chCi && /^\/(series|anime)\//.test(chCi.path)) || !!sm, season: sm ? +sm[1] : 0, vid: vidId(), download, timecodes, uploader, counters, share, shareLinks, viewTotal, viewToday, sub, vote: makeVote(counters) };
    if (chCi && !ctx.chHref.startsWith(location.origin)) ctx.chHref = location.origin + chCi.path;
    ctx.sec = chCi ? secOf(chCi.path) : '';

    const head = el('header'); head.id = 'kvl-head';
    const info = el('section', 'kvl-sec'); info.id = 'kvl-info';
    const eps = el('section', 'kvl-sec'); eps.id = 'kvl-eps'; eps.hidden = true;
    const sim = el('section', 'kvl-sec'); sim.id = 'kvl-similar'; sim.hidden = true;
    const rev = el('section', 'kvl-sec'); rev.id = 'kvl-reviews'; rev.hidden = true;
    wrap.insertBefore(head, cont);
    const ref = side && side.parentNode === wrap ? side : cont.nextSibling;
    for (const n of [eps, info, sim, rev]) wrap.insertBefore(n, ref);

    const fill = (data) => { buildHead(head, data, ctx); buildInfo(info, data, ctx); tagHints(head, ctx); tagHints(info, ctx); putEpisodes(eps, data, ctx); putSimilar(sim, data.similar || []); putReviews(rev, data.reviews || []); };
    const key = chCi ? 'i2:' + chCi.key : '';
    const cached = key ? ls.fresh(key, TTL_INFO) : null;
    if (cached) { fill(cached); return; }
    const pd = pageData(D); buildHead(head, pd, ctx); buildInfo(info, pd, ctx); tagHints(head, ctx); tagHints(info, ctx);
    if (!chCi) return;
    fetchText(chCi.href).then((t) => {
      const data = parseChannel(parseDoc(t));
      if (!data.title && !data.rows.length && !data.desc) return;
      ls.set(key, data); pruneInfo();
      fill(data);
    }).catch(() => { /* остаётся то, что есть на странице видео */ });
  }
  function pruneInfo() {
    try {
      const ks = []; for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k && /^kvl:(i2?|s):/.test(k)) { const o = ls.get(k.slice(4)); ks.push([k, o ? o.t : 0]); } }
      if (ks.length > 60) { ks.sort((a, b) => a[1] - b[1]); for (const [k] of ks.slice(0, ks.length - 60)) localStorage.removeItem(k); }
    } catch (e) { /* ignore */ }
  }

  // перед нашим плеером мелькали родной постер (<video id="video-flash" poster>, ~150 мс до сборки Плеера) и кадр постера
  // самого <video> плеера (до появления обложки): прячем их и заливаем область фоном. Снимаем, когда есть обложка Плеера
  // (.up-root[data-up-cover]) или родной плеер (.mejs-container: Плеер выкл/не взял страницу), через 0,7 с после .up-root
  // (обложки нет: старт без клика), по load + 0,3 с или через 4 с. Выбран родной плеер на странице (sessionStorage
  // up-native): не включаем.
  function playerGate() {
    try { if (sessionStorage.getItem('up-native:' + location.pathname)) return; } catch (e) { /* ignore */ }
    const st = D.createElement('style'); st.id = 'kvl-pl-css';
    st.textContent = 'html.kvl-pl #video-flash,html.kvl-pl .up-root{visibility:hidden !important}html.kvl-pl #html5-container{background:var(--kv-bg,#0b0b0d) !important}';
    root.insertBefore(st, root.firstChild); root.classList.add('kvl-pl');
    let mo = null, t = 0, t2 = 0;
    const done = () => {
      if (!root.classList.contains('kvl-pl')) return;
      root.classList.remove('kvl-pl'); if (mo) mo.disconnect(); clearTimeout(t); clearTimeout(t2); st.remove();
    };
    const check = () => {
      if (D.querySelector('.up-root[data-up-cover], .mejs-container')) { done(); return true; }
      if (!t2 && D.querySelector('.up-root')) t2 = setTimeout(done, 700);
      return false;
    };
    if (check()) return;
    mo = new MutationObserver(check); mo.observe(root, { childList: true, subtree: true, attributes: true, attributeFilter: ['class'] });
    window.addEventListener('load', () => setTimeout(done, 300), { once: true });
    t = setTimeout(done, 4000);
  }

  function videoPage() {
    if (!isVideoPath()) return;
    if (S.layout) { root.setAttribute('data-kvl', '1'); addCss(); holdTask(); playerGate(); }
    const ready0 = () => {
      if (!D.getElementById('video-container')) {
        if (filmHost) return;   // во фрейме: каталог сам откроет фильм обычным переходом (filmSignal)
        // страницы нет (удалено, не найдено): если пришли нашим переходом, возвращаем на страницу канала
        try {
          const f = JSON.parse(sessionStorage.getItem('kvl-from') || 'null');
          if (f && Date.now() - f.t < 120000 && f.v === location.pathname) {
            sessionStorage.removeItem('kvl-from');
            const ci = chInfo(f.u); if (ci) ls.del('rv:' + ci.key);
            location.replace(f.u + '#kvl-stay');
          }
        } catch (e) { /* ignore */ }
        return;
      }
      const chA = [...D.querySelectorAll('.block-title.video a[href]')].find((a) => /^\/(movie|series|anime)\//.test(a.getAttribute('href')));
      const ci = chA ? chInfo(chA.getAttribute('href')) : null;
      if (ci) histSet(ci.path, location.pathname);
      if (S.layout) { try { initVideoLayout(); } catch (e) { console.error('[kvl]', e); } }
    };
    const ready = () => { try { ready0(); } finally { if (S.layout) holdDone(); filmSignal(); } };
    if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', ready, { once: true }); else ready();
  }

  // =====================================================================
  // 5. Сайдбар как на Kinopub, поиск в шапке, вкладки, пагинация снизу, карточки каталога 2:3
  // =====================================================================
  const RAIL = 56, OPEN = 208, HOVER_DELAY = 80, LEAVE_DELAY = 200, ANIM = 220;
  const SVGNS = 'http://www.w3.org/2000/svg';
  const ICONS = {
    home: 'M3 11l9-8 9 8v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
    channels: 'M4 7h16a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1z M8 3l4 4 4-4',
    series: 'M12 2l9 5-9 5-9-5 9-5z M3 12l9 5 9-5 M3 17l9 5 9-5',
    movie: 'M4 4h16v16H4z M8 4v16 M16 4v16 M4 9h4 M4 15h4 M16 9h4 M16 15h4',
    anime: 'M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z',
    radio: 'M3 9h18v11H3z M7 9l10-5 M7 14.5h6 M17 14.5h.01',
    people: 'M16 21v-2a4 4 0 0 0-4-4H7a4 4 0 0 0-4 4v2 M9.5 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8z M21 21v-2a4 4 0 0 0-3-3.9 M16 3.1a4 4 0 0 1 0 7.8',
    chat: 'M21 12a8 8 0 0 1-11.6 7.1L3 21l1.9-5.9A8 8 0 1 1 21 12z',
    filter: 'M4 6h8 M18 6h2 M4 12h2 M12 12h8 M4 18h10 M20 18h0 M15 4v4 M9 10v4 M17 16v4',
    clock: 'M12 7v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z',
    bell: 'M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9 M10.3 21a1.9 1.9 0 0 0 3.4 0',
    pen: 'M12 20h9 M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
    tag: 'M19.61 13.49l-6.12 6.12a1.7 1.7 0 0 1-2.38 0L3.8 12.3V3.8h8.5l7.31 7.31a1.7 1.7 0 0 1 0 2.38z M8.05 8.05h.01',
    menu: 'M4 6h16 M4 12h16 M4 18h16',
    search: 'M21 21l-4.3-4.3 M11 18a7 7 0 1 0 0-14 7 7 0 0 0 0 14z',
    dot: 'M12 12h.01',
    award: 'M12 15a6 6 0 1 0 0-12 6 6 0 0 0 0 12z M8.2 13.9L7 22l5-3 5 3-1.2-8.1',
    heart: 'M20.8 5.6a5.5 5.5 0 0 0-7.8 0L12 6.7l-1-1.1a5.5 5.5 0 0 0-7.8 7.8l1 1L12 22l7.8-7.6 1-1a5.5 5.5 0 0 0 0-7.8z',
    chart: 'M4 20V10 M10 20V4 M16 20v-7 M22 20H2',
    msgs: 'M15 3H5a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h1v3.5L10 15h5a2 2 0 0 0 2-2V5a2 2 0 0 0-2-2z M20 8v7a2 2 0 0 1-2 2h-3.5 M7 8h5 M7 11h3',
    list: 'M8 6h13 M8 12h13 M8 18h13 M3 6h.01 M3 12h.01 M3 18h.01',
    film: 'M4 4h16v16H4z M8 4v16 M16 4v16 M4 9h4 M4 15h4 M16 9h4 M16 15h4',
    eye: 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6z',
    thumbUp: 'M7 10v12 M15 5.9L14 10h5.8a2 2 0 0 1 1.9 2.5l-2.3 8A2 2 0 0 1 17.5 22H4a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h2.8a2 2 0 0 0 1.8-1.1L12 2a3.1 3.1 0 0 1 3 3.9z',
    thumbDown: 'M17 14V2 M9 18.1L10 14H4.2a2 2 0 0 1-1.9-2.5l2.3-8A2 2 0 0 1 6.5 2H20a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2h-2.8a2 2 0 0 0-1.8 1.1L12 22a3.1 3.1 0 0 1-3-3.9z',
    chevL: 'M15 18l-6-6 6-6',
    chevR: 'M9 18l6-6-6-6',
    x: 'M6 6l12 12 M18 6L6 18',
    sidebar: 'M3 5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z M9 3v18',
  };
  const icon = (name, cls) => {
    const s = D.createElementNS(SVGNS, 'svg'); s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('class', cls || 'kvs-ic');
    const p = D.createElementNS(SVGNS, 'path'); p.setAttribute('d', ICONS[name] || ICONS.dot); s.appendChild(p); return s;
  };
  const navIcon = (href) => {
    let p = ''; try { p = new URL(href, location.href).pathname.replace(/\/+$/, ''); } catch (e) { /* ignore */ }
    return { '': 'home', '/channel': 'channels', '/series': 'series', '/movie': 'movie', '/anime': 'anime', '/radio': 'radio', '/people': 'people', '/thread/forum': 'chat' }[p] || 'list';
  };
  const sideIcon = (href, text) => {
    if (/Фильтр/i.test(text)) return 'filter'; if (/Облако|тег/i.test(text)) return 'tag'; if (/Награды/i.test(text)) return 'award'; if (/Интерес/i.test(text)) return 'heart'; if (/Статист/i.test(text)) return 'chart';
    if (/review/.test(href || '')) return 'pen'; if (/topfollow/.test(href || '')) return 'bell'; if (/fresh/.test(href || '')) return 'clock'; if (/thread|discuss/.test(href || '')) return 'msgs';
    return 'list';
  };

  const SIDE_CSS = `
  html[data-kvs] #kvs-top, html[data-kvs] #kvs-side, html[data-kvs] #kvs-tabs, html[data-kvs] #kvs-panel, html[data-kvs] #kvs-fbar { display: none; }
  html[data-kvs] { --kvs-rail: ${RAIL}px; --kvs-open: ${OPEN}px; --kvs-h: 56px; --kvs-w: var(--kvs-rail); }
  html[data-kvs].kvs-pinned { --kvs-w: var(--kvs-open); }
  /* размеры как на Kinopub: без масштабирования страницы темой (оно сдвигало все px) */
  html[data-kvs-side][data-kvt] { --kvz: 1; }
  .kvs-hide { display: none !important; }

  /* пагинация как на Kinopub: по центру, gap 8, кнопки от 44x44, radius 12, 16/600, без теней */
  html[data-kvs] div.pager { display: flex; flex-wrap: wrap; justify-content: center; align-items: center; gap: 8px; margin: 24px 0 16px; padding: 0; background: none; font-family: var(--kl-font); }
  html[data-kvs] div.pager a, html[data-kvs] div.pager span, html[data-kvs] div.pager em {
    box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; min-width: 44px; height: 44px; padding: 6px 12px; margin: 0;
    border: 1px solid var(--kv-line); border-radius: 12px; font-size: 16px; font-weight: 600; font-style: normal; line-height: 24px; text-decoration: none; box-shadow: none;
    background: var(--kv-surface); color: var(--kv-text) !important; transition: background .15s;
  }
  html[data-kvs][data-kvt=light] div.pager a, html[data-kvs][data-kvt=light] div.pager span { background: #fff; color: #101013 !important; border-color: rgba(0,0,0,.1); }
  html[data-kvs] div.pager a:hover { background: var(--kv-surface-2); text-decoration: none; }
  html[data-kvs][data-kvt=light] div.pager a:hover { background: var(--kv-surface-2); }
  html[data-kvs] div.pager span.kvs-cur, html[data-kvs][data-kvt] div.pager span.kvs-cur { background: var(--kl-accent); border-color: var(--kl-accent); color: var(--kl-on-accent) !important; }
  html[data-kvs] div.pager em { border-color: transparent; background: none; min-width: 0; padding: 6px 4px; color: var(--kv-text-3) !important; }
  html[data-kvs] div.pager span.kvs-dis, html[data-kvs][data-kvt=light] div.pager span.kvs-dis { opacity: .45; pointer-events: none; }

  @media (min-width: 992px) {
    html[data-kvs-side] #navigation, html[data-kvs-side] #content-sidebar, html[data-kvs-side] table.main td.middle { display: none !important; }
    html[data-kvs-side] table.main, html[data-kvs-side] table.main > tbody, html[data-kvs-side] table.main > tbody > tr, html[data-kvs-side] table.main td.left { display: block; width: 100%; box-sizing: border-box; padding: 0; }
    html[data-kvs-side] #align {
      box-sizing: border-box; width: auto !important; max-width: none !important; margin: 0 !important; min-height: 100vh; background: var(--kv-bg); font-family: var(--kl-font);
      padding: calc(var(--kvs-h) + 24px) 32px 24px calc(var(--kvs-w) + 12px);
    }
    html[data-kvs-side] #align #content, html[data-kvs-side] #align .content2, html[data-kvs-side] #align table#content-table {
      width: 100% !important; max-width: none !important; margin: 0 !important; padding: 0 !important; border: 0 !important; border-radius: 0 !important; box-shadow: none !important; background: none !important; border-spacing: 0;
    }
    html[data-kvs-side].kvs-anim #align { transition: padding-left ${ANIM}ms ease; }

    /* шапка: логотип по ширине полоски, поиск от левого края контента */
    html[data-kvs-side] #kvs-top {
      display: flex; align-items: center; position: fixed; z-index: 1002; top: 0; left: 0; right: 0; height: var(--kvs-h); box-sizing: border-box; padding: 0 12px 0 0;
      background: var(--kv-surface); border-bottom: 1px solid var(--kv-line); font-family: var(--kl-font);
    }
    #kvs-top .kvs-brand { flex: none; display: flex; align-items: center; justify-content: center; width: var(--kvs-rail); height: 100%; text-decoration: none !important; }
    #kvs-top .kvs-logo { display: flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 50%; background: var(--kv-text); color: var(--kv-surface); font-size: 16px; font-weight: 800; line-height: 1; }
    /* в покое незаметный и узкий, при фокусе растёт вправо (как на Kinopub); значок лупы стоит на линии содержимого */
    #kvs-search { position: relative; left: -13.6px; flex: 1 1 auto; max-width: 210px; min-width: 0; margin: 0 0 0 calc(var(--kvs-w) - var(--kvs-rail) + 12px); transition: max-width .18s ease; }
    #kvs-search:is(:focus-within, :has(input:not(:placeholder-shown)), :has(.kvs-smart[aria-pressed=true])) { max-width: 560px; }
    #kvs-search input[type=text] {
      box-sizing: border-box; display: block; width: 100%; height: 40px; padding: 0 8px 0 42px; margin: 0; border-radius: 10px; font: inherit; font-size: 16px; line-height: 24px;
      background-color: transparent; border: 1px solid transparent; color: var(--kv-text); outline: none; box-shadow: none; transition: background-color .18s ease;
    }
    #kvs-search:hover input[type=text] { background-color: color-mix(in srgb, var(--kv-text) 5%, transparent); }
    #kvs-search:is(:focus-within, :has(input:not(:placeholder-shown)), :has(.kvs-smart[aria-pressed=true])) input[type=text] { padding-right: 104px; background-color: var(--kv-bg); }
    #kvs-search input[type=text]:focus { border-color: var(--kl-accent); box-shadow: 0 0 0 4px rgba(var(--kl-accent-rgb), .25); }
    #kvs-search input::placeholder { color: var(--kv-text-3); }
    #kvs-search:is(:focus-within, :has(input:not(:placeholder-shown)), :has(.kvs-smart[aria-pressed=true])) input::placeholder, #kvs-search:is(:focus-within, :has(input:not(:placeholder-shown)), :has(.kvs-smart[aria-pressed=true])) .kvs-si { color: var(--kv-text-2); }
    #kvs-search .kvs-si { position: absolute; left: 13.6px; top: 50%; width: 16.8px; height: 16.8px; margin-top: -8.4px; color: var(--kv-text-3); pointer-events: none; fill: currentColor; }
    #kvs-search input::-webkit-search-cancel-button, #kvs-search input::-webkit-search-decoration { display: none; -webkit-appearance: none; }
    #kvs-search .kvs-clear { position: absolute; right: 70px; top: 6px; display: none; align-items: center; justify-content: center; width: 28px; height: 28px; margin: 0; padding: 0; border: 0; border-radius: 50%; background: transparent; color: var(--kv-text-3); cursor: pointer; }
    #kvs-q:not(:placeholder-shown) ~ .kvs-clear { display: flex; }
    #kvs-search .kvs-clear:hover { background: var(--kv-surface-2); color: var(--kv-text); }
    #kvs-search .kvs-clear svg { width: 16px; height: 16px; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; }
    #kvs-search .kvs-smart { position: absolute; right: 6px; top: 6px; height: 28px; padding: 0 10px; border-radius: 999px; border: 0; display: none; cursor: pointer; font: inherit; font-size: 12.5px; background: transparent; color: var(--kv-text-3); }
    #kvs-search .kvs-smart:hover { background: var(--kv-surface-2); color: var(--kv-text); }
    #kvs-search .kvs-smart[aria-pressed=true] { background: rgba(var(--kl-accent-rgb), .12); color: var(--kl-accent); }
    #kvs-search:is(:focus-within, :has(input:not(:placeholder-shown)), :has(.kvs-smart[aria-pressed=true])) .kvs-smart { display: block; }
    @media (prefers-reduced-motion: reduce) { #kvs-search, #kvs-search input[type=text] { transition: none; } }
    #kvs-theme { margin-left: auto; display: flex; align-items: center; }
    #kvs-theme a { display: flex; align-items: center; justify-content: center; width: 44px; height: 44px; border-radius: 10px; color: var(--kv-text) !important; cursor: pointer; }
    #kvs-theme a:hover { background: var(--kv-surface-2); text-decoration: none; }
    #kvs-theme svg { width: 22px; height: 22px; fill: none; stroke: currentColor; stroke-width: 1.6; stroke-linecap: round; stroke-linejoin: round; }

    /* меню слева: полоска 56 px, иконки; при наведении раскрывается и становится непрозрачной (как kinopub-sidebar 1.5) */
    html[data-kvs-side] #kvs-side {
      display: flex; flex-direction: column; position: fixed; z-index: 1001; top: var(--kvs-h); bottom: 0; left: 0; width: var(--kvs-w); box-sizing: border-box; padding: 8px; overflow: hidden auto; scrollbar-width: none;
      background: color-mix(in srgb, var(--kv-surface) 62%, transparent); backdrop-filter: blur(14px) saturate(1.35); -webkit-backdrop-filter: blur(14px) saturate(1.35); border-right: 1px solid var(--kv-line);
      font-family: var(--kl-font); transition: width ${ANIM}ms cubic-bezier(.4, 0, .2, 1), background-color 170ms ease, box-shadow ${ANIM}ms ease;
    }
    html[data-kvs-side] #kvs-side.kvs-open { width: var(--kvs-open); background: var(--kv-surface); box-shadow: 8px 0 24px rgba(0,0,0,.28); transition: width ${ANIM}ms cubic-bezier(.4, 0, .2, 1), background-color 150ms ease, box-shadow ${ANIM}ms ease; }
    html.kvs-pinned[data-kvs-side] #kvs-side { background: var(--kv-surface); backdrop-filter: none; -webkit-backdrop-filter: none; }
    #kvs-side::-webkit-scrollbar { display: none; }
    #kvs-side .kvs-it {
      position: relative; display: flex; align-items: center; gap: 12px; flex: none; width: 100%; height: 36px; box-sizing: border-box; padding: 0 10px; margin: 0 0 2px; border: 0; border-radius: 10px; background: none;
      font: inherit; font-size: 15px; font-weight: 400; text-align: left; white-space: nowrap; color: var(--kv-text) !important; text-decoration: none; cursor: pointer;
    }
    #kvs-side .kvs-it:hover { background: var(--kv-surface-2); text-decoration: none; }
    #kvs-side .kvs-it.on { background: rgba(var(--kl-accent-rgb), .12); color: var(--kl-accent) !important; }
    #kvs-side .kvs-ic { width: 20px; height: 20px; flex: none; fill: none; stroke: currentColor; stroke-width: 1.5; stroke-linecap: round; stroke-linejoin: round; color: var(--kv-text-2); transition: opacity 170ms ease; }
    #kvs-side .kvs-it.on .kvs-ic { color: var(--kl-accent); }
    html:not(.kvs-pinned) #kvs-side:not(.kvs-open) .kvs-ic { opacity: .7; }
    html:not(.kvs-pinned) #kvs-side:not(.kvs-open) .kvs-it.on .kvs-ic { opacity: .85; }
    #kvs-side .kvs-lbl { min-width: 0; opacity: 0; overflow: hidden; text-overflow: ellipsis; transition: opacity ${ANIM}ms ease; }
    #kvs-side.kvs-open .kvs-lbl, html.kvs-pinned #kvs-side .kvs-lbl { opacity: 1; }
    #kvs-side .kvs-sep { flex: none; height: 1px; margin: 8px 4px; background: var(--kv-line); }
    #kvs-side .kvs-bot { margin-top: auto; padding-top: 8px; border-top: 1px solid var(--kv-line); }
    #kvs-side .kvs-bot .kvs-it { margin: 0; }

    /* выезжающая панель (фильтр, облако тегов) */
    html[data-kvs-side] #kvs-panel.show {
      display: block; position: fixed; z-index: 1000; top: var(--kvs-h); bottom: 0; left: var(--kvs-w); width: 380px; max-width: 80vw; box-sizing: border-box; overflow: auto; padding: 18px 20px 30px;
      background: var(--kv-surface); border-right: 1px solid var(--kv-line); box-shadow: var(--kv-shadow); font-family: var(--kl-font);
    }
    #kvs-panel .kvs-ptitle { margin: 0 0 16px; font-size: 18px; font-weight: 700; color: var(--kv-text); }
    #kvs-panel .block-side { border: 0 !important; background: none !important; padding: 0 !important; margin: 0 !important; box-shadow: none !important; }
    #kvs-panel .block-side > h2 { display: none; }
    #kvs-panel #filter-tag { display: block !important; }
    #kvs-panel .tags { line-height: 2; }
    #kvs-panel .tags a { color: var(--kl-accent) !important; }
    #kvs-panel .kvs-ctool { display: flex; align-items: center; gap: 8px; margin: 0 0 14px; }
    #kvs-panel .kvs-cq { flex: 1 1 auto; min-width: 0; box-sizing: border-box; height: 36px; margin: 0; padding: 0 12px; border-radius: 10px; border: 1px solid var(--kv-line); background: var(--kv-bg); color: var(--kv-text); font: inherit; font-size: 14px; outline: none; box-shadow: none; }
    #kvs-panel .kvs-cq:focus { border-color: var(--kl-accent); }
    #kvs-panel .kvs-cq::placeholder { color: var(--kv-text-3); }
    #kvs-panel .kvs-cseg { display: flex; flex: none; border: 1px solid var(--kv-line); border-radius: 10px; overflow: hidden; }
    #kvs-panel .kvs-cseg button { height: 34px; margin: 0; padding: 0 10px; border: 0; border-radius: 0; background: var(--kv-surface); color: var(--kv-text-2); font: inherit; font-size: 13px; cursor: pointer; }
    #kvs-panel .kvs-cseg button + button { border-left: 1px solid var(--kv-line); }
    #kvs-panel .kvs-cseg button:hover { color: var(--kv-text); }
    #kvs-panel .kvs-cseg button[aria-pressed=true] { background: rgba(var(--kl-accent-rgb), .12); color: var(--kl-accent); }
    /* облако текстом: слова без рамок, размер и вес по весу тега (логарифм), цвет от серого к основному, топ-10% акцентом */
    #kvs-panel .kvs-cloud { display: flex; flex-wrap: wrap; align-items: baseline; gap: 6px 14px; line-height: 1.15; }
    #kvs-panel .kvs-cloud a.kvs-chip { display: inline; padding: 0; border: 0; background: none; font-size: var(--ts, 14px); font-weight: var(--tw, 400); color: var(--tc, var(--kv-text-2)) !important; text-decoration: none; white-space: nowrap; }
    #kvs-panel .kvs-cloud a.kvs-chip.top { color: var(--kl-accent) !important; }
    #kvs-panel .kvs-cloud a.kvs-chip:hover { color: var(--kl-accent) !important; text-decoration: underline; text-underline-offset: 3px; text-decoration-thickness: 1.5px; }
    #kvs-panel .kvs-cnone { padding: 8px 0; font-size: 14px; color: var(--kv-text-3); }
    #kvs-panel .kvs-cnone a { color: var(--kl-accent) !important; }

    /* активный фильтр по тегам: полоса под вкладками, чипы с × и «Сбросить всё» */
    html[data-kvs-side] #kvs-fbar { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; margin: -4px 0 16px; font-family: var(--kl-font); }
    #kvs-fbar .kvs-flbl { margin-right: 2px; font-size: 14px; color: var(--kv-text-3); }
    #kvs-fbar .kvs-fch { gap: 2px; padding-right: 4px; }
    #kvs-fbar .kvs-fch.ex { color: var(--kl-danger) !important; border-color: color-mix(in srgb, var(--kl-danger) 35%, transparent); background: color-mix(in srgb, var(--kl-danger) 8%, transparent); }
    html[data-kvs-side] #kvs-fbar button.kvs-fx { display: flex; align-items: center; justify-content: center; width: 22px; height: 22px; margin: 0 0 0 2px; padding: 0; border: 0; border-radius: 50%; background: transparent; box-shadow: none; color: inherit; opacity: .7; cursor: pointer; }
    html[data-kvs-side] #kvs-fbar button.kvs-fx:hover { opacity: 1; background: color-mix(in srgb, currentColor 16%, transparent); }
    #kvs-fbar .kvs-fx svg { width: 14px; height: 14px; fill: none; stroke: currentColor; stroke-width: 1.8; stroke-linecap: round; stroke-linejoin: round; }
    html[data-kvs-side] #kvs-fbar button.kvs-freset { margin: 0 0 0 4px; padding: 4px 10px; border: 0; border-radius: 8px; background: none; box-shadow: none; color: var(--kv-text-2); font: inherit; font-size: 14px; cursor: pointer; }
    html[data-kvs-side] #kvs-fbar button.kvs-freset:hover { background: var(--kv-surface-2); color: var(--kv-text); }
    #kvs-side .kvs-badge { position: absolute; left: 22px; top: 2px; min-width: 15px; height: 15px; padding: 0 4px; box-sizing: border-box; border-radius: 999px; background: var(--kl-accent); color: var(--kl-on-accent); font-size: 10px; font-weight: 700; line-height: 15px; text-align: center; pointer-events: none; }
    #kvs-side .kvs-badge[hidden] { display: none; }

    /* вкладки подраздела: nav-tabs Kinopub */
    html[data-kvs-side] #kvs-tabs { display: flex; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; gap: 0; margin: 0 0 16px; padding: 0; background: none !important; border-bottom: 1px solid var(--kv-line); font-family: var(--kl-font); }
    /* сортировка раздела (Сегодня / За всё время / Кинопоиск) вместо ссылок из заголовка списка: родной заголовок прячется, пока она есть */
    #kvs-tabs .kvs-sort { margin: 0 0 2px auto; }
    #kvs-tabs .kvs-sort + .kvl-seg { margin-left: 16px; }
    #kvs-tabs .kvs-sort a { flex: none; margin: 0; padding: 3px 12px; border: 0; border-radius: 8px; background: none; font-size: 14px; line-height: 22px; font-weight: 400; color: var(--kv-text-2) !important; text-decoration: none; white-space: nowrap; }
    #kvs-tabs .kvs-sort a:hover { color: var(--kv-text) !important; background: none; }
    #kvs-tabs .kvs-sort a.on { background: var(--kv-surface); color: var(--kv-text) !important; box-shadow: 0 0 0 1px var(--kv-line); font-weight: 600; }
    /* вкладки каталога (Новинки, Ожидаемые, Обсуждаемые, Топ...): заголовок блока («Новые фильмы», счётчик) убран, сетка сразу под строкой вкладок */
    html[data-kvs-side].kvs-nt #channels > .block-title { display: none; }
    #kvs-tabs::-webkit-scrollbar { display: none; }
    #kvs-tabs a { flex: none; margin-bottom: -1px; padding: 8px 16px; border: 1px solid transparent; border-radius: 10px 10px 0 0; font-size: 16px; line-height: 24px; color: var(--kv-text-2) !important; text-decoration: none; white-space: nowrap; }
    #kvs-tabs a:hover { color: var(--kv-text) !important; }
    #kvs-tabs a.on { color: var(--kv-text) !important; background: var(--kv-surface); border-color: var(--kv-line); border-bottom-color: var(--kv-surface); font-weight: 400; }
    #kvs-tabs .pink { color: var(--kv-pink); }
    html[data-kvs-side] #channels > .block-title { background: none !important; border: 0 !important; box-shadow: none !important; padding: 0 0 16px; margin: 0; }
    html[data-kvs-side] #channels > .block-title h1 { margin: 0; font-size: 24px; font-weight: 700; letter-spacing: -.01em; color: var(--kv-text); }
    html[data-kvs-side] #channels-content { padding: 0; }
    html.kvl-soft #channels { opacity: .55; transition: opacity .15s; cursor: progress; }

    /* родные заголовки блоков: kp-section-title (18px 700) без полос и рамок */
    html[data-kvs-side] #align :where(.block-title:not(.video, .block-center-pale)) {
      display: flex; align-items: baseline; flex-wrap: wrap; gap: 4px 16px; margin: 0; padding: 20px 0 12px; border: 0 !important; border-radius: 0; box-shadow: none; background: none !important;
      font-size: 18px; font-weight: 700; line-height: 1.2; color: var(--kv-text);
    }
    html[data-kvs-side] #align :where(.block-title:not(.video, .block-center-pale)) :where(h1, h2, h3) { margin: 0; font-size: inherit; font-weight: inherit; color: inherit; line-height: inherit; }
    html[data-kvs-side] #align :where(.block-title:not(.video, .block-center-pale)) > .right { margin-left: auto; float: none; font-size: 13.5px; font-weight: 400; }
    html[data-kvs-side] #align .block-title:not(.video):not(.block-center-pale) > :is(h1, h2, h3) { font-size: inherit !important; font-weight: inherit !important; color: inherit !important; line-height: inherit !important; }
    html[data-kvs-side] #align .block-title .expander { display: none !important; }
    html[data-kvs-side] #align .block-content { padding: 0 !important; background: none !important; }

    /* ---- выдача поиска: родное поле и список типов (td.right) → вкладки, каталожные вкладки прячутся ---- */
    html[data-kvs-side]:has(td.right > ul.thread-type-list) #kvs-tabs { display: none; }
    html[data-kvs-side] table.main > tbody > tr:has(> td.right > ul.thread-type-list) { display: flex; flex-direction: column; }
    html[data-kvs-side] td.right:has(> ul.thread-type-list) { order: -1; display: block; width: 100%; box-sizing: border-box; padding: 0; background: none; border: 0; }
    html[data-kvs-side] td.right > #search-form, html[data-kvs-side] td.right > #vector-search-form, html[data-kvs-side] td.right > #search-additional { display: none !important; }
    html[data-kvs-side] ul.thread-type-list { display: flex; flex-wrap: nowrap; overflow-x: auto; scrollbar-width: none; margin: 0 0 16px; padding: 0; list-style: none; border-bottom: 1px solid var(--kv-line); border-radius: 0; background: none !important; font-family: var(--kl-font); }
    html[data-kvs-side] ul.thread-type-list::-webkit-scrollbar { display: none; }
    html[data-kvs-side] ul.thread-type-list > li { float: none; display: block; flex: none; margin: 0; padding: 0; list-style: none; background: none; border: 0; }
    html[data-kvs-side] ul.thread-type-list > li:has(> a[data-section=kino]) { order: -4; }
    html[data-kvs-side] ul.thread-type-list > li:has(> a[data-section=movie]) { order: -3; }
    html[data-kvs-side] ul.thread-type-list > li:has(> a[data-section=series]) { order: -2; }
    html[data-kvs-side] ul.thread-type-list > li:has(> a[data-section=anime]) { order: -1; }
    html[data-kvs-side] ul.thread-type-list > li:has(> a[data-section=audio]), html[data-kvs-side] ul.thread-type-list > li:has(> a[data-section=radio]),
    html[data-kvs-side] ul.thread-type-list > li:has(> a[data-section=people]), html[data-kvs-side] ul.thread-type-list > li:has(> a[data-section=set]) { display: none; }
    html[data-kvs-side] ul.thread-type-list > li > a {
      display: block; margin: 0 0 -1px; padding: 8px 16px; border: 1px solid transparent; border-radius: 10px 10px 0 0; background: none !important; box-shadow: none;
      font-size: 16px; line-height: 24px; font-weight: 400; color: var(--kv-text-2) !important; text-decoration: none; white-space: nowrap;
    }
    html[data-kvs-side] ul.thread-type-list > li > a:hover { color: var(--kv-text) !important; background: none !important; }
    html[data-kvs-side] ul.thread-type-list > li > a.selected { color: var(--kv-text) !important; background: var(--kv-surface) !important; border-color: var(--kv-line); border-bottom-color: var(--kv-surface); }
    /* заголовок результатов: число найденного приглушено */
    html[data-kvs-side] #align td.left .block-title h1 > span, html[data-kvs-side] #align td.left .block-title > span { font-weight: 600; }
    html[data-kvs-side] #align td.left .block-title h1 > span { margin-left: 6px; font-size: 14px; color: var(--kv-text-3); }
    /* ничего не найдено / «возможно, вы имели в виду» */
    html[data-kvs-side] #align .box-info { margin: 8px 0 24px; padding: 56px 16px; border: 0 !important; border-radius: 16px; background: var(--kv-surface) !important; background-image: none !important; box-shadow: inset 0 0 0 1px var(--kv-line); text-align: center; color: var(--kv-text-2); font-family: var(--kl-font); font-size: 16px; line-height: 24px; }
    html[data-kvs-side] #align .box-info > div { padding: 0 !important; margin: 0 !important; background: none !important; background-image: none !important; color: inherit; }
    html[data-kvs-side] #align .box-info :is(i, img, svg) { display: none; }
    html[data-kvs-side] #align .box-info a { color: var(--kl-accent) !important; }
    /* люди в выдаче: плашки, а не голый текст */
    html[data-kvs-side] #align ul.video-gallery:not(.carusel):has(> li[data-id]) { grid-template-columns: repeat(auto-fill, minmax(220px, 1fr)); gap: 8px 12px; }
    html[data-kvs-side] #align ul.video-gallery > li[data-id] > div > a { padding: 10px 14px; border: 1px solid var(--kv-line); border-radius: 12px; background: var(--kv-surface); transition: background .15s; }
    html[data-kvs-side] #align ul.video-gallery > li[data-id] > div > a:hover { background: var(--kv-surface-2); }
    html[data-kvs-side] #align ul.video-gallery > li[data-id] .title { font-size: 15px; font-weight: 600; line-height: 1.3; color: var(--kv-text); overflow-wrap: anywhere; }
    html[data-kvs-side] #align ul.video-gallery > li[data-id] .title small { display: block; margin-top: 2px; font-size: 12px; font-weight: 400; color: var(--kv-text-3); }

    /* мелкая пагинация (люди, комментарии) */
    html[data-kvs] div.pager-tiny { display: flex; flex-wrap: wrap; align-items: center; gap: 0; margin: 6px 0 14px; padding: 0; background: none; font-family: var(--kl-font); }
    html[data-kvs] div.pager-tiny.kvs-moved { margin: 8px 0 14px; }
    html[data-kvs] div.pager-tiny a, html[data-kvs] div.pager-tiny span, html[data-kvs] div.pager-tiny em {
      box-sizing: border-box; display: inline-flex; align-items: center; justify-content: center; min-width: 32px; height: 32px; padding: 0 10px; margin: 0 0 0 -1px; border-radius: 0;
      font-size: 14px; font-style: normal; line-height: 1; text-decoration: none; border: 1px solid var(--kv-line); background: var(--kv-surface); color: var(--kv-text) !important;
    }
    html[data-kvs] div.pager-tiny > :first-child { margin-left: 0; border-radius: 10px 0 0 10px; }
    html[data-kvs] div.pager-tiny > :last-child { border-radius: 0 10px 10px 0; }
    html[data-kvs] div.pager-tiny a:hover { background: var(--kv-surface-2); }
    html[data-kvs] div.pager-tiny span { background: var(--kl-accent); border-color: var(--kl-accent); color: var(--kl-on-accent) !important; font-weight: 600; }
    html[data-kvs] div.pager-tiny em { color: var(--kv-text-3) !important; }

    /* галереи видео (главная хаба, каналы): сетка 16:9 */
    html[data-kvs-side] #align ul.video-gallery:not(.carusel) { display: grid; grid-template-columns: repeat(auto-fill, minmax(230px, 1fr)); gap: 20px 16px; list-style: none; margin: 0; padding: 0 0 12px; }
    html[data-kvs-side] #align ul.video-gallery:not(.carusel) > li { float: none !important; width: auto !important; margin: 0 !important; padding: 0 !important; min-width: 0; }
    html[data-kvs-side] #align ul.video-gallery:not(.carusel) > li > div, html[data-kvs-side] #align ul.video-gallery:not(.carusel) > li a { display: block; width: auto !important; text-decoration: none; }
    html[data-kvs-side] #align ul.video-gallery:not(.carusel) .image { position: relative; width: 100% !important; height: auto !important; aspect-ratio: 16 / 9; border-radius: 16px; overflow: hidden; background: var(--kv-surface-2); box-shadow: var(--kl-pimg); }
    html[data-kvs-side] #align ul.video-gallery:not(.carusel) .image img { display: block; width: 100% !important; height: 100% !important; object-fit: cover; }
    html[data-kvs-side] #align ul.video-gallery:not(.carusel) .text { margin-top: 8px; font-size: 14px; line-height: 1.3; font-weight: 700; letter-spacing: -.01em; color: var(--kv-text); }
    html[data-kvs-side] #align ul.video-gallery:not(.carusel) .text small { display: block; margin-top: 2px; font-size: 12px; font-weight: 400; color: var(--kv-text-2); }
  }
  `;
  let cssDone = false;
  function addSideCss() {
    if (cssDone) return; cssDone = true;
    const st = D.createElement('style'); st.id = 'kvs-css'; st.textContent = SIDE_CSS; root.insertBefore(st, root.firstChild);
  }

  // ----- карточки каталога -----
  function initCatalogCards() {
    let n = 0;
    for (const ul of D.querySelectorAll('ul.channel-gallery')) {
      if (ul.closest('#content-sidebar, #kvs-panel')) continue;
      const items = parseCards(ul); if (!items.length) continue;
      { const tb = ul.closest('table'); if (tb && tb.querySelector('td.right > ul.thread-type-list')) for (const it of items) it.sy = 1; }   // результаты поиска (год в конце названия)
      const g = el('div', 'kvl-grid');
      for (const c of items) g.appendChild(cardEl(c));
      ul.replaceWith(g); n++;
    }
    return n;
  }
  // ----- выдача поиска: типы результатов вкладками (родной список с data-section и его обработчики остаются) -----
  const SEC_NAMES = { kino: 'Фильмы и сериалы', series: 'Сериалы', movie: 'Фильмы', anime: 'Аниме', video: 'Видео', channel: 'Каналы', person: 'Люди' };
  function tidySearch() {
    for (const ul of D.querySelectorAll('td.right > ul.thread-type-list:not([data-kvs-t])')) {
      ul.dataset.kvsT = '1';
      for (const a of ul.querySelectorAll('a[data-section]')) { const n = SEC_NAMES[a.dataset.section]; if (n) a.textContent = n; }
    }
    // текст запроса в шапке, если страница открыта по адресу поиска; для умного поиска ещё и «Умный»
    const m = /^#(vector-)?search\/[^\/]+\/(.+)$/.exec(location.hash);
    if (m && !tidySearch.v) {
      const smart = D.querySelector('#kvs-search .kvs-smart'), inp = D.getElementById('kvs-q');
      if (smart && inp) {
        tidySearch.v = 1;
        if (m[1]) { smart.setAttribute('aria-pressed', 'true'); inp.placeholder = 'Умный поиск'; }
        if (!inp.value) { try { inp.value = decodeURIComponent(m[2]); } catch (e) { inp.value = m[2]; } }   // набранное руками не затираем
      }
    }
  }

  // ----- прыжок из Кинопоиска: ?kpy=<год>&kpo=<оригинальное название> + #search/kino/<запрос> (их кладёт kinopoisk-watch-buttons) -----
  // Единственная подходящая карточка выдачи (год из «Название / Original 2008», при нескольких с этим годом — точное совпадение оригинального названия) открывается сразу, как в kinopub-search-jump
  const KPH = (() => {
    const p = new URLSearchParams(location.search); const y = (p.get('kpy') || '').trim();
    return /^(19|20)\d\d$/.test(y) ? { year: +y, orig: (p.get('kpo') || '').trim() } : null;
  })();
  let kpDone = !KPH || !/^#search\//.test(location.hash);
  try { if (performance.getEntriesByType('navigation')[0].type === 'back_forward') kpDone = true; } catch (e) { /* ignore */ }
  if (!kpDone) setTimeout(() => { kpDone = true; }, 9000);
  const normT = (t) => (t || '').toLowerCase().replace(/ё/g, 'е').replace(/[^\p{L}\p{N}]+/gu, '');
  function kpJump() {
    if (kpDone) return;
    const ul = D.querySelector('td.right > ul.thread-type-list'); if (!ul) return;   // поиск ещё не начался
    const tb = ul.closest('table'); if (!tb) return;
    const cards = [...tb.querySelectorAll('td.left .kvl-grid > a.kvl-card, td.left ul.channel-gallery li > a')];
    if (!cards.length) { if (tb.querySelector('td.left .box-info')) kpDone = true; return; }
    kpDone = true;
    const cs = cards.map((a) => {
      const t = (a.getAttribute('title') || '').replace(/\s+/g, ' ').trim(); const m = /^(.*?)\s+((?:19|20)\d\d)$/.exec(t);
      const names = (m ? m[1] : t).split(' / ').map(normT).filter(Boolean);
      return { href: a.dataset.kvlOrig || a.href, year: m ? +m[2] : 0, names };
    });
    const o = normT(KPH.orig);
    const byOrig = (c) => !!o && c.names.includes(o);
    let hit = cs.length === 1 ? cs.filter((c) => !c.year || Math.abs(c.year - KPH.year) <= 1)
      : cs.filter((c) => c.year === KPH.year || (!c.year && byOrig(c)));
    if (hit.length > 1 && o) hit = hit.filter(byOrig);
    if (hit.length !== 1) return;
    const ci = chInfo(hit[0].href); if (!ci) return;
    root.classList.add('kvl-soft');
    const back = () => root.classList.remove('kvl-soft');
    if (!S.direct) { location.replace(ci.href + '#kvl-stay'); return; }
    resolveChannel(ci).then((v) => { if (v) goVideo(v, ci); else location.replace(ci.href + '#kvl-stay'); }, () => { back(); });
  }
  // живой поиск сайта дорисовывает выдачу позже (ul.channel-gallery в td.left): переводим и её в карточки
  function watchResults() {
    const host = D.getElementById('align') || D.body; if (!host) return;
    let t = 0;
    new MutationObserver(() => {
      clearTimeout(t);
      t = setTimeout(() => {
        try { tidySearch(); if (initCatalogCards()) { fixPagers(); ensureSeg(); watchCardData(); } } catch (e) { console.error('[kvl] results', e); }
        try { kpJump(); } catch (e) { console.error('[kvl] kpjump', e); }
      }, 80);
    }).observe(host, { childList: true, subtree: true });
  }

  // ----- плашки на карточках каталога: данные берём со страницы канала (7-12 КБ gzip), по мере появления карточки в окне -----
  const BAD = /(^|[^a-zа-я0-9])(cam-?rip|hd-?cam|cam|ts|hd-?ts|tc|hd-?tc|telesync|telecine|screener|dvdscr|scr|workprint)([^a-zа-я0-9]|$)|экранк|камрип|телесинк/i;
  const TTL_CD = 12 * 3600e3, CD_PAR = 3;
  const durSec = (t) => { const p = (t || '').split(':').map(Number); if (!p.length || p.length > 3 || p.some(isNaN)) return 0; return p.reduce((a, x) => a * 60 + x, 0); };
// длительность в минутах, как на постерах: 158 → «2ч 38м»; пробел неразрывный
const rikiClock = (min) => {
  const m = Math.round(min);
  return `${Math.floor(m / 60)}ч\u00a0${String(m % 60).padStart(2, '0')}м`;
};
  const pad2 = (n) => String(n).padStart(2, '0');
  function parseCardData(doc) {
    const series = !!doc.getElementById('channel-category-line');
    const lis = [...doc.querySelectorAll('ul.video-gallery:not(.carusel) li')];
    const li = lis.find((x) => { const a = x.querySelector('a[itemprop="url"]'); return a && !TRAILER.test(labelOf(a)); }) || lis[0] || null;
    const o = { series, dur: 0, v: '', c: '', h: '', q: '', bad: false, vid: '', rm: removedDoc(doc) };
    let vt = '';
    if (li) {
      const a = li.querySelector('a[itemprop="url"]'); vt = a ? (a.getAttribute('title') || '') : '';
      if (a && !series) o.vid = a.getAttribute('href') || '';
      if (!series) o.dur = durSec(sp((li.querySelector('.ic') || {}).textContent));
      const small = li.querySelector('.text small');
      if (small) for (const i of small.querySelectorAll('i')) {
        const m = /i-(videocam|comment|heart)/.exec(i.className); if (!m) continue;
        let t = ''; for (let n = i.nextSibling; n && !(n.nodeType === 1 && n.tagName === 'I'); n = n.nextSibling) t += n.textContent;
        t = sp(t).replace(/\u2212/g, '-');
        if (m[1] === 'videocam') o.v = t; else if (m[1] === 'comment') o.c = t; else o.h = t;
      }
    }
    const chips = [];
    for (const b of doc.querySelectorAll('.block-side b')) {
      if (!/Качество/.test(b.textContent)) continue;
      let t = ''; for (let n = b.nextSibling; n && n.nodeName !== 'BR'; n = n.nextSibling) t += n.textContent;
      for (const x of t.replace(/^\s*:/, '').split(/[,;]/)) { const v = sp(x); if (v) chips.push(v); }
    }
    o.bad = chips.some((c) => BAD.test(c)) || BAD.test(vt);
    o.q = (chips.find((c) => !BAD.test(c) && QUAL.test(c)) || chips.find((c) => !BAD.test(c)) || '').slice(0, 14);
    o.raw = chips.join(', ');
    const ka = doc.querySelector('#info a[href*="kinopoisk"]'); const kim = ka && ka.querySelector('img');
    o.kp = (/rating\.kinopoisk\.ru\/(\d+)/.exec((kim && kim.getAttribute('src')) || '') || /kinopoisk\.ru\/(?:[\w-]+\/)*(\d+)/.exec((ka && ka.getAttribute('href')) || '') || [])[1] || '';
    return o;
  }

  // ----- постеры: настоящий 2:3 у Krasview (адрес без суффикса _180/_360: те квадраты) и, если известен id Кинопоиска, постер оттуда -----
  // st.kp.yandex.net: film_iphone/iphone360_<id>.jpg (360x540) для карточек, film_big/<id>.jpg (667x1000) для большого постера на странице фильма.
  // Нет постера у Кинопоиска: отдаётся заглушка 208x304: оставляем Krasview. Слишком широкие (ниже 0,6 и выше 0,76 по w/h) тоже оставляем: в 2:3 обрезались бы.
  function posterOf(u) { return (u || '').replace(/(\/image\.krasview\.ru\/channel\/\d+\/[0-9a-f]+)_\d+(\.\w+)$/i, '$1$2'); }
  const kpPosterUrl = (id, kind) => 'https://st.kp.yandex.net/images/' + (kind === 'big' ? 'film_big/' + id : 'film_iphone/iphone360_' + id) + '.jpg';
  const kpPMem = new Map();   // kind+id -> Promise<bool>; true = подходит
  const kpPOk = new Set();
  // st.kp.yandex.net отвечает 302 с max-age=600 на avatars.mds.yandex.net/.../360 (сама картинка кэшируется на неделю): конечный адрес узнаём один раз
  // и храним 7 дней (ключ kvl:kpu: {'c435': [url, время], 'b435': [...]}, не больше 600 записей), дальше картинка берётся сразу с avatars без запроса к st.kp
  const KPU_TTL = 7 * 24 * 3600e3, KPU_MAX = 600;
  let kpu = null, kpuTm = 0;
  const kpuAll = () => { if (!kpu) { const o = ls.get('kpu'); kpu = o && o.v && typeof o.v === 'object' ? o.v : {}; } return kpu; };
  function kpuGet(id, kind) { const e = kpuAll()[(kind === 'big' ? 'b' : 'c') + id]; return e && Date.now() - e[1] < KPU_TTL ? e[0] : ''; }
  function kpuSet(id, kind, url) {
    const m = kpuAll(); m[(kind === 'big' ? 'b' : 'c') + id] = [url, Date.now()];
    clearTimeout(kpuTm); kpuTm = setTimeout(() => {
      const ks = Object.keys(m); if (ks.length > KPU_MAX) for (const k of ks.sort((x, y) => m[x][1] - m[y][1]).slice(0, ks.length - KPU_MAX)) delete m[k];
      ls.set('kpu', m);
    }, 1500);
  }
  function kpuDel(id, kind) { delete kpuAll()[(kind === 'big' ? 'b' : 'c') + id]; clearTimeout(kpuTm); kpuTm = setTimeout(() => ls.set('kpu', kpuAll()), 500); }
  function kpKnown(id, kind) { return !id ? '' : kpuGet(id, kind) || (kpPOk.has(kind + id) ? kpPosterUrl(id, kind) : ''); }
  // конечный адрес после редиректа st.kp -> avatars (HEAD через GM; нет ответа: '' и дальше обычный путь по st.kp)
  function kpResolve(id, kind) {
    return new Promise((res) => {
      let done = false; const fin = (u) => { if (!done) { done = true; res(u); } };
      try {
        rikiXhr({ method: 'HEAD', url: kpPosterUrl(id, kind), timeout: 8000, anonymous: true,
          onload: (r) => fin(r.status === 200 && r.finalUrl && /^https:\/\/avatars\.mds\.yandex\.net\//.test(r.finalUrl) ? r.finalUrl : ''),
          onerror: () => fin(''), ontimeout: () => fin('') });
      } catch (e) { fin(''); }
      setTimeout(() => fin(''), 9000);
    });
  }
  function kpLoadImg(url) {
    return new Promise((res) => { const im = new Image(); im.decoding = 'async'; im.onload = () => res(im); im.onerror = () => res(null); im.src = url; });
  }
  const kpFit = (im) => { const w = im.naturalWidth, h = im.naturalHeight, r = w / (h || 1); return w >= 300 && !(w === 208 && h === 304) && r >= 0.6 && r <= 0.76; };
  function kpPCheck(id, kind) {
    const key = kind + id;
    if (kpPMem.has(key)) return kpPMem.get(key);
    const c = ls.fresh('kpp:' + id, 7 * 24 * 3600e3);
    const p = (async () => {
      if (c && c.no) return false;
      let url = kpuGet(id, kind);
      if (url) {   // адрес из кэша: без запроса к st.kp; упал: запись сбрасываем и идём обычным путём
        const im = await kpLoadImg(url);
        if (im) { const ok = kpFit(im); if (!ok) ls.set('kpp:' + id, { no: 1 }); return ok; }
        kpuDel(id, kind);
      }
      url = await kpResolve(id, kind);
      const im = await kpLoadImg(url || kpPosterUrl(id, kind));   // нет GM или редирект не прочитан: грузим через st.kp как раньше
      if (!im) return false;   // сеть/блокировщик: остаётся постер Krasview, отказ не кэшируем
      const ok = kpFit(im);
      if (!ok) ls.set('kpp:' + id, { no: 1 }); else if (url) kpuSet(id, kind, url);
      return ok;
    })().then((ok) => { if (ok) kpPOk.add(key); return ok; });
    kpPMem.set(key, p); return p;
  }
  function kpPoster(img, id, kind) {
    if (!id || img.dataset.kvlKp === kind + id) return;
    img.dataset.kvlKp = kind + id;
    kpPCheck(id, kind).then((ok) => {
      if (!ok) return;
      const url = kpuGet(id, kind) || kpPosterUrl(id, kind);
      if (img.dataset.kvlKp !== kind + id || img.src === url) return;
      const im = new Image(); im.src = url;   // уже в кэше: decode без мигания
      (im.decode ? im.decode() : Promise.resolve()).catch(() => {}).then(() => { if (img.dataset.kvlKp === kind + id) { img.removeAttribute('srcset'); img.src = url; } });
    });
  }

  // ----- рейтинги Кинопоиска и IMDb: rating.kinopoisk.ru/<id>.xml (кэш 24 ч) -----
  const KP_TTL = 24 * 3600e3, kpq = new Map();
  function kpIdOf(kp) {
    const s = ((kp && kp.h) || '') + ' ' + ((kp && kp.i) || '');
    const m = /rating\.kinopoisk\.ru\/(\d+)/.exec(s) || /kinopoisk\.ru\/(?:[\w-]+\/)*(\d+)/.exec(s);
    return m ? m[1] : '';
  }
  function kpLoad(id) {
    if (!id) return Promise.resolve(null);
    const c = ls.fresh('kp:' + id, KP_TTL); if (c) return Promise.resolve(c.k || c.i ? c : null);
    if (kpq.has(id)) return kpq.get(id);
    const p = fetchText('https://rating.kinopoisk.ru/' + id + '.xml').then((t) => {
      const k = /<kp_rating[^>]*num_vote="(\d+)"[^>]*>([\d.]+)</.exec(t), i = /<imdb_rating[^>]*num_vote="(\d+)"[^>]*>([\d.]+)</.exec(t);
      const r = { k: k ? +k[2] : 0, kv: k ? +k[1] : 0, i: i ? +i[2] : 0, iv: i ? +i[1] : 0 };
      ls.set('kp:' + id, r); return r.k || r.i ? r : null;
    }).catch(() => null).finally(() => kpq.delete(id));
    kpq.set(id, p); return p;
  }
  const nfmt = (n) => (n || 0).toLocaleString('ru-RU');
  const cdq = []; let cdBusy = 0;
  function cdPump() {
    while (cdBusy < CD_PAR && cdq.length) {
      const j = cdq.shift(); cdBusy++;
      j().catch(() => {}).finally(() => { cdBusy--; cdPump(); });
    }
  }
  function cdFetch(ci) {
    return new Promise((res, rej) => {
      cdq.push(async () => {
        try {
          const doc = parseDoc(await fetchText(ci.href)); const d = parseCardData(doc);
          if (d.kp) { const r = await kpLoad(d.kp); if (r) d.kr = r; }
          ls.set('cd:' + ci.key, d);
          if (d.vid && !d.rm && !histGet(ci.path) && !ls.fresh('rv:' + ci.key, TTL_RV)) ls.set('rv:' + ci.key, new URL(d.vid, ci.href).href);   // тот же ответ даёт адрес видео для наведения
          res(d);
        } catch (e) { rej(e); }
      });
      cdPump();
    });
  }
  function cdLoad(ci) {
    const c = ls.fresh('cd:' + ci.key, TTL_CD); if (c && 'kp' in c && 'rm' in c) return Promise.resolve(c);
    return cdFetch(ci);
  }
  // наведение: свежий запрос страницы канала в фоне (не чаще раза в 10 мин на карточку, возраст берётся из метки кэша), плашки обновляются на месте
  const CD_REFRESH = 10 * 60e3, CD_SPIN_MIN = 300; const cdRefBusy = new Set();
  function cdRefresh(a) {
    if (!a.dataset.kvlD || a.dataset.kvlRef) return;
    const ci = chInfo(a.dataset.kvlOrig || a.href); if (!ci) return;
    const o = ls.get('cd:' + ci.key); if (o && Date.now() - o.t < CD_REFRESH) return;
    if (cdRefBusy.has(ci.key)) return;
    const p = a.querySelector('.kvl-cp'); if (!p) return;
    cdRefBusy.add(ci.key); a.dataset.kvlRef = '1';
    const sp_ = el('span', 'kvl-spin'); sp_.setAttribute('aria-hidden', 'true'); p.appendChild(sp_);
    const t0 = Date.now();
    const done = (d) => {
      setTimeout(() => {
        if (d) { try { applyCardData(a, d, true); } catch (e) { console.error('[kvl] refresh', e); } }
        sp_.classList.add('off'); setTimeout(() => sp_.remove(), 170);
        cdRefBusy.delete(ci.key); delete a.dataset.kvlRef;
      }, Math.max(0, CD_SPIN_MIN - (Date.now() - t0)));
    };
    cdFetch(ci).then(done, () => done(null));
  }
  const cdSig = (d) => [d.dur, d.v, d.c, d.h, d.q, d.bad ? 1 : 0, d.rm ? 1 : 0, d.kr ? d.kr.k + '/' + d.kr.i : ''].join('|');
  function applyCardData(a, d, refresh) {
    if (a.dataset.kvlD && !refresh) return;
    const p = a.querySelector('.kvl-cp'); if (!p) return;
    if (refresh) {
      if (a._kvlD && cdSig(a._kvlD) === cdSig(d)) { a._kvlD = d; return; }   // ничего не изменилось: DOM не трогаем
      for (const x of p.querySelectorAll('.kvl-top, .kvl-add')) x.remove();
      a.classList.remove('kvl-bad', 'kvl-rm');
    }
    a.dataset.kvlD = '1'; a._kvlD = d;
    if (d.kp && !d.rm) { const pim = p.querySelector('img'); if (pim) kpPoster(pim, d.kp, 'card'); }   // постер Кинопоиска вместо 270x405 Krasview, когда он лучше
    if (d.rm && a.dataset.kvlOrig) a.href = a.dataset.kvlOrig;   // раньше уже подменили на видео: возвращаем страницу канала
    const top = el('span', 'kvl-top'); let dur = null;
    
    if (d.dur) { dur = el('span', 'kvl-pill kvl-rp kvl-dur', rikiClock(d.dur / 60)); top.appendChild(dur); }
    if (d.rm) { const c = el('span', 'kvl-pill kvl-rp kvl-cam kvl-rmp', 'Удалено'); c.title = 'Удалено по требованию правообладателя'; top.appendChild(c); a.classList.add('kvl-bad', 'kvl-rm'); }
    else if (d.bad) { const c = el('span', 'kvl-pill kvl-rp kvl-cam', 'CAM'); c.title = d.raw || 'Плохое качество'; top.appendChild(c); a.classList.add('kvl-bad'); }
    else if (d.q) top.appendChild(el('span', 'kvl-pill kvl-rp kvl-q', d.q));
    p.appendChild(top);
    const rt = p.querySelector('.kvl-rt');
    if (rt) {
      if (d.v) { for (const x of rt.querySelectorAll('.kvl-eyep:not(.kvl-add)')) x.remove(); }   // у карточки каталога свои «просмотры» (подписчики, обычно 0): заменяем настоящими
      if (d.v) { const v = el('span', 'kvl-pill kvl-rp kvl-eyep kvl-add'); v.title = 'Просмотров: ' + cfull(d.v); v.appendChild(icon('eye', 'kvl-i')); v.appendChild(D.createTextNode(cnum(d.v))); rt.appendChild(v); }
      if (d.c && d.c !== '0') { const v = el('span', 'kvl-pill kvl-rp kvl-cmt kvl-add'); v.title = 'Комментариев: ' + cfull(d.c); v.appendChild(icon('msgs', 'kvl-i')); v.appendChild(D.createTextNode(cnum(d.c))); rt.appendChild(v); }
      if (!rt.querySelector('.kvl-rate') && d.h && d.h !== '0' && /^[+-]?\d+$/.test(d.h)) {   // оценка Krasview: у карточек «похожих» она своя (канала), у каталога берём рейтинг видео
        const neg = d.h[0] === '-'; const v = el('span', 'kvl-pill kvl-rp kvl-add kvl-rate ' + (neg ? 'm' : 'p')); v.title = 'Рейтинг Krasview: ' + cfull(d.h);
        v.appendChild(thumbFill(neg)); v.appendChild(D.createTextNode(cnum(d.h))); rt.appendChild(v);
      }
      if (d.kr) {
        if (d.kr.k) { const v = el('span', 'kvl-pill kvl-rp kvl-add kvl-pk'); v.title = 'Кинопоиск ' + d.kr.k.toFixed(2) + ' (' + nfmt(d.kr.kv) + ' оценок)'; v.appendChild(mkKp()); v.appendChild(D.createTextNode(d.kr.k.toFixed(1))); rt.appendChild(v); }
        if (d.kr.i) { const v = el('span', 'kvl-pill kvl-rp kvl-add kvl-pi'); v.title = 'IMDb ' + d.kr.i.toFixed(1) + ' (' + nfmt(d.kr.iv) + ' оценок)'; v.appendChild(mkImdb()); v.appendChild(D.createTextNode(d.kr.i.toFixed(1))); rt.appendChild(v); }
      }
      orderPills(rt);
    }
    if (dur && !a.dataset.kvlH) {   // подпись «до HH:MM» при наведении: слушатели один раз, берут актуальные данные из a._kvlD
      a.dataset.kvlH = '1';
      const cur = () => a.querySelector('.kvl-dur');
      a.addEventListener('mouseenter', () => { const e = cur(), dd = a._kvlD; if (!e || !dd || !dd.dur) return; const t = new Date(Date.now() + dd.dur * 1000); e.textContent = 'до ' + pad2(t.getHours()) + ':' + pad2(t.getMinutes()); });
      a.addEventListener('mouseleave', () => { const e = cur(), dd = a._kvlD; if (e && dd) e.textContent = rikiClock(dd.dur / 60); });
    }
  }
  let cdIO = null;
  function watchCardData() {
    if (!('IntersectionObserver' in window)) return;
    if (!cdIO) cdIO = new IntersectionObserver((es) => {
      for (const e of es) {
        if (!e.isIntersecting) continue; cdIO.unobserve(e.target);
        const a = e.target; const ci = chInfo(a.dataset.kvlOrig || a.href); if (!ci) continue;
        cdLoad(ci).then((d) => applyCardData(a, d), () => {});
      }
    }, { rootMargin: '300px 0px' });
    for (const a of D.querySelectorAll('.kvl-grid > a.kvl-card:not([data-kvl-w]), .kvl-strip-track > a.kvl-card:not([data-kvl-w])')) { a.dataset.kvlW = '1'; cdIO.observe(a); }
    if (!watchCardData.h) {
      watchCardData.h = 1; let tm = 0, cur = null;
      const cardOf = (t) => (t && t.closest ? t.closest('.kvl-grid > a.kvl-card, .kvl-strip-track > a.kvl-card') : null);
      D.addEventListener('pointerover', (e) => {
        if (e.pointerType === 'touch') return;
        const a = cardOf(e.target); if (!a || a === cur) return;
        cur = a; clearTimeout(tm); tm = setTimeout(() => cdRefresh(a), 130);
      }, true);
      D.addEventListener('pointerout', (e) => { if (cur && !cur.contains(e.relatedTarget)) { clearTimeout(tm); cur = null; } }, true);
    }
  }
  // переключатель «Все / Без экранок» рядом с вкладками
  function ensureSeg() {
    const tabs = D.getElementById('kvs-tabs'); if (!tabs || tabs.dataset.no || tabs.querySelector('.kvl-seg:not(.kvs-sort)') || !D.querySelector('.kvl-grid')) return;
    tabs.classList.remove('kvs-hide');
    const seg = el('span', 'kvl-seg'); seg.setAttribute('role', 'group'); seg.title = 'Скрывать экранки (CAMRip, TS и т. п.) и удалённые правообладателем';
    const mk = (t, on) => { const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-pressed', String(S.nocam === on)); b.addEventListener('click', () => { S.nocam = on; set('nocam', on); root.classList.toggle('kvl-nocam', on); for (const x of seg.children) x.setAttribute('aria-pressed', String((x === b))); }); return b; };
    seg.appendChild(mk('Все', false)); seg.appendChild(mk('Без экранок', true));
    tabs.appendChild(seg);
  }

  // ----- пагинация: только под списком -----
  function fixPagers() {
    const parents = new Set(); for (const p of D.querySelectorAll('.pager')) if (p.parentNode) parents.add(p.parentNode);
    for (const par of parents) {
      const list = par.querySelector(':scope > .kvl-grid, :scope > ul.channel-gallery, :scope > ul.video-gallery, :scope > ul.channel-gallery-small'); if (!list) continue;
      let pagers = [...par.querySelectorAll(':scope > .pager')];
      if (pagers.length === 1 && (pagers[0].compareDocumentPosition(list) & Node.DOCUMENT_POSITION_FOLLOWING)) list.after(pagers[0]);   // был только сверху: переносим вниз
      pagers = [...par.querySelectorAll(':scope > .pager')];
      pagers.forEach((p, i) => { if (i < pagers.length - 1) p.classList.add('kvs-hide'); });
      const last = pagers[pagers.length - 1]; if (last) arrows(last);
    }
  }
  // пагинация один в один как на Kinopub: « ‹ 1 2 [3] 4 5 6 7 › » (окно ~7 вокруг текущей), номера страниц берутся из ссылок сайта
  function arrows(p) {
    if (p.classList.contains('kvs-pg')) return;
    const cur = p.querySelector(':scope > span'); const c = cur ? parseInt(cur.textContent, 10) : NaN;
    let tpl = null, last = c || 1;
    for (const a of p.querySelectorAll(':scope > a[href]')) {
      const n = parseInt(a.textContent, 10);
      if (n > last) last = n;
      if (!tpl) { try { const u = new URL(a.getAttribute('href'), location.href); if (u.searchParams.has('page')) tpl = u; } catch (e) { /* ignore */ } }
    }
    if (!(c >= 1) || !tpl || last < 2) {   // не разобрали: оставляем родную, только стрелки
      for (const n of p.children) { const t = n.textContent.trim(); if (/^[\u2190<]+$/.test(t)) n.textContent = '\u2039'; else if (/^[\u2192>]+$/.test(t)) n.textContent = '\u203a'; }
      return;
    }
    const hrefOf = (n) => { const u = new URL(tpl.href); if (n <= 1) u.searchParams.delete('page'); else u.searchParams.set('page', String(n)); return u.pathname + u.search + u.hash; };
    const prevId = p.querySelector('#thread_prev') ? 'thread_prev' : '', nextId = p.querySelector('#thread_next') ? 'thread_next' : '';
    let lo = Math.max(1, c - 3), hi = Math.min(last, lo + 6); lo = Math.max(1, hi - 6);
    p.textContent = ''; p.classList.add('kvs-pg');
    const btn = (label, n, on, id, title) => {
      if (!on) { const s = el('span', 'kvs-dis', label); return s; }
      const a = el('a', '', label); a.href = hrefOf(n); if (id) a.id = id; if (title) { a.title = title; a.setAttribute('aria-label', title); } return a;
    };
    p.appendChild(btn('\u00ab', 1, c > 1, '', 'Первая'));
    p.appendChild(btn('\u2039', c - 1, c > 1, prevId, 'Предыдущая'));
    for (let n = lo; n <= hi; n++) {
      if (n === c) { const s = el('span', 'kvs-cur', String(n)); s.setAttribute('aria-current', 'page'); p.appendChild(s); }
      else p.appendChild(btn(String(n), n, true));
    }
    p.appendChild(btn('\u203a', c + 1, c < last, nextId, 'Следующая'));
    p.appendChild(btn('\u00bb', last, c < last, '', 'Последняя'));
  }


  // ----- сортировка раздела: фиксированный сегментный переключатель (сайт сам показывает только невыбранные варианты) -----
  function makeSort(pathname) {
    const m = /^\/(movie|series|anime)(?:\/(top|kinopoisk))?\/?$/.exec(pathname || ''); if (!m) return null;
    const sec = m[1], cur = m[2] ? '/' + m[2] : '';
    const items = [['', 'Сегодня', 'Топ за сегодня (по рейтингу Krasview)'], ['/top', 'За всё время', 'Топ за всё время']];
    if (sec !== 'anime') items.push(['/kinopoisk', 'Кинопоиск', 'По рейтингу Кинопоиска']);
    const seg = el('span', 'kvl-seg kvs-sort'); seg.setAttribute('role', 'group'); seg.setAttribute('aria-label', 'Сортировка');
    for (const [sfx, t, tt] of items) { const a = el('a', sfx === cur ? 'on' : '', t); a.href = '/' + sec + sfx; a.title = tt; if (sfx === cur) a.setAttribute('aria-current', 'true'); seg.appendChild(a); }
    return seg;
  }

  // вкладки подраздела из #nav-sub (страницы или скачанного документа); без аккаунтных «Я смотрю», «Подписки», «Загрузить»
  function fillTabs(tabs, scope) {
    for (const t of tabs.querySelectorAll(':scope > a')) t.remove();
    const before = tabs.firstChild;
    for (const a of scope.querySelectorAll('#nav-sub a')) {
      if (a.querySelector('.pink') || /\/(user|upload)(\/|$)/.test(a.getAttribute('href') || '')) continue;
      const t = el('a', a.classList.contains('s') ? 'on' : ''); t.href = new URL(a.getAttribute('href'), location.href).href;
      t.textContent = sp(a.textContent);
      tabs.insertBefore(t, before);
    }
  }
  const sideHook = {};   // заполняет initSidebar: setSec(путь раздела), closePanel()
  // ссылка на страницу-список того же сайта: каталог раздела, сортировка, страницы, тег (/movie/tag/X ставит фильтр и редиректит на /movie)
  const LIST_RE = /^\/(movie|series|anime)(\/(top|kinopoisk|fresh|topfollow|discussions|tag\/[^\/]+))?\/?$/;

  // ----- активный фильтр по тегам: полоса над сеткой -----
  // Сайт хранит фильтр в cookie раздела (path=/, 1 час): tags<N> и tags_exclude<N> («id:название» через запятую), genres<N> и genres_exclude<N> (id жанров);
  // N: фильмы 15, сериалы 17, аниме 21 (число из filter_init(N) на странице каталога запоминается). Сервер фильтрует по cookie
  // (GET каталога), ссылка /movie/tag/X ЗАМЕНЯЕТ список тегов одним (жанры и исключения не трогает) и редиректит на каталог.
  // Полоса читает cookie, × и «Сбросить всё» правят их тем же способом, что родная select2-форма, и обновляют каталог без перезагрузки.
  const FSID = { '/movie': 15, '/series': 17, '/anime': 21 };
  const FKINDS = [['tags', 0], ['tags_exclude', 1], ['genres', 0], ['genres_exclude', 1]];
  const secOf = (p) => { const m = /^\/(movie|series|anime)(\/|$)/.exec(p || ''); return m ? '/' + m[1] : ''; };
  const fsid = (sec) => { const m = get('fsid', {}); return (m && m[sec]) || FSID[sec] || 0; };
  function learnSid(doc, sec) {
    if (!sec) return;
    try {
      for (const sc of doc.scripts) {
        const m = /filter_init\((\d+)\)/.exec(sc.textContent); if (!m) continue;
        const o = get('fsid', {}) || {}; if (o[sec] !== +m[1]) { o[sec] = +m[1]; set('fsid', o); }
        return;
      }
    } catch (e) { /* ignore */ }
  }
  const ckGet = (n) => { const m = ('; ' + document.cookie).split('; ' + n + '='); return m.length > 1 ? m.pop().split(';')[0] : ''; };
  const ckSet = (n, v) => { document.cookie = v ? n + '=' + v + '; path=/; max-age=3600' : n + '=; path=/; max-age=0'; };
  const dec = (x) => { try { return decodeURIComponent(x); } catch (e) { return x; } };
  const decU = (x) => { try { return decodeURI(x); } catch (e) { return x; } };   // как родной cookie_get сайта: «%2B» остаётся «%2B»
  function genreName(id) {
    for (const o of D.querySelectorAll('#genres option, #genres-exclude option')) if (o.value === id) return sp(o.textContent);
    return 'Жанр ' + id;
  }
  function filterState(sec) {
    const id = fsid(sec); if (!id) return [];
    const out = [];
    for (const [base, ex] of FKINDS) {
      const raw = ckGet(base + id); if (!raw) continue;
      const isTag = base.indexOf('tags') === 0;
      for (const part of raw.split(',')) {
        if (!part) continue;
        let name;
        if (isTag) { const i = part.indexOf(':'); name = dec(i >= 0 ? part.slice(i + 1) : part); } else name = genreName(part);
        out.push({ base, id, raw: part, ex, name });
      }
    }
    return out;
  }
  // родная панель «Фильтр по тегам» держит своё состояние в select2: подгоняем видимые выбранные значения под cookie (лучшее, что можно из скрипта-расширения без доступа к jQuery страницы)
  function syncNativeFilter(sec) {
    const id = fsid(sec); if (!id) return;
    try {
      for (const [elId, base] of [['filter', 'tags'], ['filter-exclude', 'tags_exclude']]) {
        const inp = D.getElementById(elId); if (!inp) continue;
        const keep = ckGet(base + id).split(',').filter(Boolean);
        inp.value = keep.map(decU).join(',');
        const names = new Set(keep.map((k) => { const i = k.indexOf(':'); return decU(i >= 0 ? k.slice(i + 1) : k); }));
        const box = D.getElementById('s2id_' + elId);
        if (box) for (const li of box.querySelectorAll('li.select2-search-choice')) if (!names.has(sp(li.textContent))) li.remove();
      }
      for (const [elId, base] of [['genres', 'genres'], ['genres-exclude', 'genres_exclude']]) {
        const sel = D.getElementById(elId); if (!sel) continue;
        const keep = new Set(ckGet(base + id).split(',').filter(Boolean));
        const names = new Set();
        for (const o of sel.options) { o.selected = keep.has(o.value); if (o.selected) names.add(sp(o.textContent)); }
        const box = D.getElementById('s2id_' + elId);
        if (box) for (const li of box.querySelectorAll('li.select2-search-choice')) if (!names.has(sp(li.textContent))) li.remove();
      }
    } catch (e) { /* ignore */ }
  }
  // где живёт каталог раздела: zseek.ru, а с фильмом поверх каталога на домене фильмов (тот же список в tools/build-redesign.py)
  const CAT_HOST = { '/movie': 'smartkino.ru', '/series': 'sersoap.ru', '/anime': 'qanime.ru' };
  const catHost = (sec) => (S.filmframe && S.direct && CAT_HOST[sec]) || 'zseek.ru';
  const atHome = (sec) => location.hostname === catHost(sec) || location.hostname.endsWith('.' + catHost(sec));
  // число активных условий для значка у пункта сайдбара; на других доменах (ссылка ведёт на домен каталога) берём снимок, записанный там (cookie чужого домена не прочитать)
  function filterCount(sec, live) {
    if (live) return filterState(sec).length;
    const o = (get('fz', {}) || {})[sec]; return o && Date.now() - o.t < 55 * 60e3 ? o.n : 0;
  }
  function updateFilterDot() {
    const o = get('fz', {}) || {}; let ch = false;
    for (const sec of Object.keys(FSID)) { if (!atHome(sec)) continue; const n = filterState(sec).length; if (!o[sec] || o[sec].n !== n) { o[sec] = { n, t: Date.now() }; ch = true; } }
    if (ch) set('fz', o);
    const it = sideHook.filterItem; if (!it) return;
    const sec = sideHook.sec ? sideHook.sec() : '/movie';
    const n = filterCount(sec, it.tagName === 'BUTTON' || atHome(sec));
    let bd = it.querySelector('.kvs-badge');
    if (!bd) { bd = el('span', 'kvs-badge'); it.appendChild(bd); }
    bd.hidden = !n; bd.textContent = n ? String(n) : '';
    it.title = 'Фильтр по тегам' + (n ? ' (активно: ' + n + ')' : '');
  }
  function renderFilterBar() {
    try {
      const ch = D.getElementById('channels'); const sec = secOf(location.pathname);
      const items = ch && sec && root.hasAttribute('data-kvs-side') ? filterState(sec) : [];
      updateFilterDot(); if (ch && sec) syncNativeFilter(sec);
      let bar = D.getElementById('kvs-fbar');
      if (!items.length) { if (bar) bar.remove(); return; }
      if (!bar) {
        bar = el('div'); bar.id = 'kvs-fbar'; bar.setAttribute('role', 'group'); bar.setAttribute('aria-label', 'Активный фильтр');
        const tabs = D.getElementById('kvs-tabs');
        if (tabs && tabs.parentNode && !tabs.classList.contains('kvs-hide')) tabs.after(bar); else ch.parentNode.insertBefore(bar, ch);
      }
      bar.textContent = '';
      bar.appendChild(el('span', 'kvs-flbl', 'Фильтр:'));
      for (const it of items) {
        const c = el('span', 'kvl-chip kvs-fch ' + (it.ex ? 'ex' : 'acc'));
        c.appendChild(el('span', 'kvs-fn', (it.ex ? 'не ' : '') + it.name));
        const x = el('button', 'kvs-fx'); x.type = 'button'; x.title = 'Убрать «' + it.name + '»'; x.setAttribute('aria-label', 'Убрать ' + it.name); x.appendChild(icon('x', 'kvs-xi'));
        x.addEventListener('click', () => {
          const keep = ckGet(it.base + it.id).split(',').filter((v) => v && v !== it.raw);
          ckSet(it.base + it.id, keep.join(','));
          filterChanged(sec);
        });
        c.appendChild(x); bar.appendChild(c);
      }
      const rs = el('button', 'kvs-freset', 'Сбросить всё'); rs.type = 'button';
      rs.addEventListener('click', () => { const id = fsid(sec); for (const [b] of FKINDS) ckSet(b + id, ''); filterChanged(sec); });
      bar.appendChild(rs);
    } catch (e) { console.error('[kvl] filter bar', e); }
  }
  // условия изменились: полоса и значок сразу (по cookie), родная панель подгоняется, каталог обновляется без перезагрузки с первой страницы
  function filterChanged(sec) {
    renderFilterBar();
    const u = new URL(location.href); u.searchParams.delete('page'); u.hash = '';
    softGo(u.href, u.href !== location.href);
  }

  // ----- вкладки и страницы каталога без перезагрузки: родной вид сайта не успевает мелькнуть -----
  // Полная загрузка страницы показывает родной вид, пока Violentmonkey не внедрит скрипт (до первой отрисовки он успевает не всегда).
  // Поэтому каталог (вкладки подраздела, ссылки справа, пагинация) подгружаем сами и подменяем #channels, не покидая страницы.
  let softBusy = 0;
  async function softGo(href, push) {
    const my = ++softBusy; root.classList.add('kvl-soft');
    let doc = null, fin = href;
    try {
      const pg = await fetchPage(href); fin = pg.url;
      doc = parseDoc(pg.text);
      if (!(doc.querySelector('#channels-content ul.channel-gallery') || doc.querySelector('#channels-content .box-info')) || !doc.querySelector('#channels > .block-title') || !doc.getElementById('channels') || new URL(fin).origin !== location.origin) doc = null;
    } catch (e) { doc = null; }
    if (my !== softBusy) return;   // за это время нажали другое
    const ch = D.getElementById('channels');
    if (!doc || !ch) { location.href = href; return; }
    try {
      const nch = doc.getElementById('channels');
      ch.textContent = '';
      for (const n of [...nch.childNodes]) ch.appendChild(D.importNode(n, true));
      for (const sc of ch.querySelectorAll('script')) sc.remove();
      const fu = new URL(fin);
      const sm = /^\/(movie|series|anime)(\/|$)/.exec(fu.pathname);
      if (sm && sideHook.setSec) sideHook.setSec('/' + sm[1]);
      if (sideHook.closePanel) sideHook.closePanel();
      const tabs = D.getElementById('kvs-tabs');
      if (tabs) {
        fillTabs(tabs, doc);
        const old = tabs.querySelector('.kvs-sort'); if (old) old.remove();
        const srt = makeSort(fu.pathname);
        if (srt) tabs.insertBefore(srt, tabs.querySelector('.kvl-seg:not(.kvs-sort)'));
        root.classList.toggle('kvs-trm', !!srt);
        tabs.classList.toggle('kvs-hide', !tabs.querySelector(':scope > a'));
      }
      root.classList.toggle('kvs-nt', !!secOf(fu.pathname) && !!(tabs && tabs.querySelector(':scope > a')));
      if (doc.title) D.title = doc.title;
      if (push) history.pushState({ kvlCat: 1 }, '', fin);
      listShown = fin;
      if (sm) learnSid(doc, '/' + sm[1]);
      initCatalogCards(); fixPagers(); ensureSeg(); watchCardData(); renderFilterBar();
      window.scrollTo(0, 0);
    } catch (e) { console.error('[kvl] soft', e); location.href = href; return; }
    root.classList.remove('kvl-soft');
  }
  function softNavInit() {
    if (softNavInit.h || !history.pushState || !D.getElementById('channels-content') || !LIST_RE.test(location.pathname)) return;
    softNavInit.h = 1;
    try { if (history.state == null) history.replaceState({ kvlCat: 1 }, ''); } catch (e) { /* ignore */ }
    D.addEventListener('click', (e) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      const a = e.target && e.target.closest ? e.target.closest('a[href]') : null;
      if (!a || (a.target && a.target !== '_self') || a.hasAttribute('download') || !D.getElementById('channels-content') || !LIST_RE.test(location.pathname)) return;
      let u; try { u = new URL(a.href, location.href); } catch (er) { return; }
      if (u.origin !== location.origin || u.hash || !LIST_RE.test(u.pathname)) return;
      if ([...u.searchParams.keys()].some((k) => k !== 'page')) return;
      e.preventDefault(); softGo(u.href, u.href !== location.href);
    }, true);
  }

  // ---------- фильм поверх каталога ----------
  // Каталог и фильм на одном домене: настоящая страница фильма открывается во фрейме во всё окно, каталог под ней остаётся как был.
  // Адрес в строке не меняется, адрес фильма лежит в history.state: «Назад» закрывает, F5 и «Вперёд» открывают снова.
  // Любой сбой = обычный переход на страницу фильма. Между окнами ходят только события kvl:ready и kvl:fail на элементе фрейма.
  // Отладка: localStorage kvl-debug = 1 пишет в консоль время от щелчка до готовности (и для обычного перехода тоже).
  const filmHost = (() => { try { const f = window.top !== window.self ? window.frameElement : null; return f && f.id === 'kvl-film' ? f : null; } catch (e) { return null; } })();
  const filmDebug = (() => { try { return localStorage.getItem('kvl-debug') === '1'; } catch (e) { return false; } })();
  const filmUrlOk = (s) => { try { const u = new URL(s); return u.origin === location.origin && /^\/video\/\d+/.test(u.pathname); } catch (e) { return false; } };
  const plainClick = (e) => !e.defaultPrevented && e.button === 0 && !e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey;

  // сторона страницы фильма: вызывается, когда раскладка собрана (video/page.js)
  function filmSignal() {
    const send = () => {
      if (filmHost) { filmHost.dispatchEvent(new Event(D.getElementById('video-container') ? 'kvl:ready' : 'kvl:fail')); return; }
      if (!filmDebug) return;
      try {
        const t = +sessionStorage.getItem('kvl-t'); sessionStorage.removeItem('kvl-t');
        if (t && Date.now() - t < 60000) console.log('[kvl] обычный переход: от щелчка до готовности ' + (Date.now() - t) + ' мс');
      } catch (e) { /* ignore */ }
    };
    // ждём, пока раскладка откроет страницу (kvl-pend снимается не позже 1,5 с)
    const wait = () => (root.classList.contains('kvl-pend') ? setTimeout(wait, 16) : send());
    setTimeout(wait, 0);
  }

  // сторона каталога
  let listShown = location.href;                      // адрес списка, который сейчас под фильмом (меняет softGo)
  let film = null, filmSeq = 0, filmWait = false;     // filmWait: ищем адрес видео, каталог приглушён нами
  function filmCancel() { filmSeq++; if (filmWait) { filmWait = false; root.classList.remove('kvl-soft'); } }
  function filmOpen(url, t0, push) {
    softBusy++;                                          // идущая подгрузка списка не завершится поверх записи фильма
    if (film && !film.ready && film.url === url) return; // второй щелчок по той же карточке: фрейм уже грузится
    const old = film;
    // пока прошлый фрейм грузился, щёлкнули другую карточку: запись в истории уже есть
    if (push) history[old ? 'replaceState' : 'pushState']({ kvlFilm: url }, '');
    const st = { url, t0, addr: Math.round(performance.now() - t0), ready: false, title: old ? old.title : D.title, y: 0, timer: 0 };
    if (old) filmRemove(old);
    const f = D.createElement('iframe'); st.f = f; film = st;
    f.id = 'kvl-film';
    f.setAttribute('allow', 'autoplay; fullscreen; picture-in-picture; encrypted-media'); f.setAttribute('allowfullscreen', '');
    f.style.cssText = 'position:fixed!important;inset:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;margin:0!important;border:0!important;z-index:2147483100!important;background:var(--kv-bg,#0b0b0d)!important;opacity:0;pointer-events:none';
    f.addEventListener('kvl:ready', () => filmReady(st));
    f.addEventListener('kvl:fail', () => filmFail(st));
    f.addEventListener('load', () => filmLoad(st));
    f.addEventListener('kvl:go', () => filmGo(st));
    f.src = url;              // адрес до вставки: первая загрузка не добавляет запись в историю
    root.appendChild(f);
    st.timer = setTimeout(() => filmFail(st), 10000);
  }
  const frameDoc = (st) => { try { return st.f.contentDocument; } catch (e) { return null; } };
  // адрес, который сейчас во фрейме (следующая серия меняет его)
  function frameUrl(st) { const d = frameDoc(st); const u = d && d.location && d.location.href; return u && filmUrlOk(u) ? u : st.url; }
  function filmReady(st) {
    if (film !== st || st.ready) return;
    st.ready = true; clearTimeout(st.timer);
    st.y = window.scrollY;
    st.f.style.opacity = '1'; st.f.style.pointerEvents = 'auto';
    D.body.inert = true; root.classList.add('kvl-filmed'); root.classList.remove('kvl-soft');
    const d = frameDoc(st); if (d && d.title) D.title = d.title;
    try { st.f.focus(); st.f.contentWindow.focus(); } catch (e) { /* ignore */ }
    const ms = Math.round(performance.now() - st.t0);
    try { performance.mark('kvl:ready'); performance.measure('kvl:open', { start: st.t0, end: performance.now() }); } catch (e) { /* ignore */ }
    if (filmDebug) console.log('[kvl] фильм поверх каталога: от щелчка до готовности ' + ms + ' мс (из них поиск адреса ' + st.addr + ' мс)');
  }
  function filmLoad(st) {
    if (film !== st) return;
    const d = frameDoc(st);
    if (!d) { filmFail(st); return; }           // запрет фрейма, ошибка сети, чужой домен
    const now = frameUrl(st);
    if (now !== st.url) st.ci = null;
    st.url = now;
    try { history.replaceState({ kvlFilm: st.url }, ''); } catch (e) { /* ignore */ }
    if (st.ready && d.title) D.title = d.title;
  }
  // обычный переход: replace вместо нашей записи, как при щелчке по карточке без фрейма
  function filmFail(st) {
    if (film !== st) return;
    clearTimeout(st.timer);
    const url = frameUrl(st), ci = url === st.url ? st.ci : null;   // во фрейме уже другое видео: канал первого ни при чём
    if (ci) goVideo(url, ci); else location.replace(url);
  }
  function filmRemove(st) {
    clearTimeout(st.timer);
    const f = st.f, d = frameDoc(st);
    if (d) for (const v of d.querySelectorAll('video, audio')) { try { v.pause(); } catch (e) { /* ignore */ } }
    f.removeAttribute('id'); f.style.visibility = 'hidden';
    setTimeout(() => f.remove(), 60);           // плееру нужно событие pause, чтобы записать место
  }
  function filmClose() {
    const st = film; if (!st) return;
    film = null; filmRemove(st);
    D.body.inert = false; root.classList.remove('kvl-filmed', 'kvl-soft');
    D.title = st.title; window.scrollTo(0, st.y);
  }
  // пока фрейм грузился, щёлкнули не по карточке (вкладка, раздел, страница списка): фильм не должен лечь поверх нового списка
  function filmAbort() {
    const st = film; film = null; filmRemove(st);
    root.classList.remove('kvl-soft');   // ссылка могла и не увести (новая вкладка, «#»); идущая подгрузка списка поставит класс сама, позже
    if (history.state && history.state.kvlFilm) history.replaceState({ kvlCat: 1 }, '');
  }
  // ссылка на список того же домена внутри фильма: фильм закрывается, список под ним меняется без перезагрузки вкладки.
  // Запись фильма остаётся в истории: «Назад» вернёт его
  function filmGo(st) {
    const href = st.f.dataset.kvlGo;
    if (film !== st || !href) return;
    if (!softNavInit.h) { location.assign(href); return; }
    filmClose();
    softGo(href, true);
  }
  // true = событие разобрано, список перезагружать не надо
  function filmPop(e) {
    filmCancel();
    const url = e.state && e.state.kvlFilm;
    if (url) {
      if (S.filmframe && S.direct && filmUrlOk(url) && (!film || film.url !== url)) filmOpen(url, performance.now(), false);
      return true;
    }
    if (!film) return false;
    const same = location.href === listShown;
    filmClose();
    return same;
  }
  async function filmClick(e) {
    if (!plainClick(e) || !e.target || !e.target.closest) return;
    const a = e.target.closest(CARD);
    if (!a && !e.target.closest('a[href]')) return;
    filmCancel();                                        // новый щелчок отменяет ждущий фильм
    if (!a && film && !film.ready) filmAbort();
    if (!a || (a.target && a.target !== '_self') || /kvl-stay/.test(a.href)) return;
    const ci = chInfo(a.dataset.kvlOrig || a.href); if (!ci) return;
    if (filmDebug) { try { sessionStorage.setItem('kvl-t', String(Date.now())); } catch (er) { /* ignore */ } }
    // чужой домен: щелчок не трогаем, всё как раньше
    if (!S.filmframe || !S.direct || ci.origin !== location.origin || !D.getElementById('channels-content') || !LIST_RE.test(location.pathname)) return;
    e.preventDefault();
    const my = filmSeq, t0 = performance.now();
    try { performance.mark('kvl:click'); } catch (er) { /* ignore */ }
    root.classList.add('kvl-soft'); filmWait = true;
    let v = null;
    try { v = await resolveChannel(ci); } catch (er) { /* обычный переход */ }
    if (!v && /^\/video\//.test(new URL(a.href).pathname)) v = a.href;
    if (my !== filmSeq) return;
    filmWait = false;
    if (!v || !filmUrlOk(v)) { location.assign(a.href); return; }
    filmOpen(v, t0, true);
    film.ci = ci;
  }
  // внутри фрейма: всё, что ведёт не на другое видео этого домена, открывается в самой вкладке
  function filmLinks(e) {
    if (!plainClick(e) || !e.target || !e.target.closest) return;
    const a = e.target.closest('a[href]');
    if (!a || (a.target && a.target !== '_self') || a.getAttribute('href').startsWith('#')) return;
    let u; try { u = new URL(a.href, location.href); } catch (er) { return; }
    if (!/^https?:$/.test(u.protocol) || filmUrlOk(u.href)) return;
    if (u.hash && u.origin === location.origin && u.pathname === location.pathname) return;   // таймкоды
    // «похожие», чьё видео ещё не найдено: канал открывается здесь же, во фрейме, и сам переходит на видео
    if (S.direct && u.origin === location.origin && !/kvl-stay/.test(u.hash) && chInfo(u.href) && a.closest('.kvl-strip-track, .kvl-grid, ul.channel-gallery, ul.channel-gallery-small')) return;
    if (u.origin === location.origin && !u.hash && LIST_RE.test(u.pathname) && ![...u.searchParams.keys()].some((k) => k !== 'page')) {
      e.preventDefault(); e.stopPropagation();
      filmHost.dataset.kvlGo = u.href;
      filmHost.dispatchEvent(new Event('kvl:go'));
      return;
    }
    a.target = '_top';
  }
  function filmInit() {
    // один обработчик на «Назад» и «Вперёд»: сначала фильм, потом список (soft-nav.js)
    window.addEventListener('popstate', (e) => { if (!filmPop(e) && softNavInit.h && e.state && e.state.kvlCat) softGo(location.href, false); });
    if (filmHost) { D.addEventListener('click', filmLinks, true); return; }
    if (window.top !== window.self) return;
    D.addEventListener('click', filmClick, true);
    const st = D.createElement('style'); st.textContent = 'html.kvl-filmed{overflow:hidden !important}html.kvl-filmed body{visibility:hidden}html.kvl-soft #channels{opacity:.55}';
    root.insertBefore(st, root.firstChild);
    const again = () => {   // F5 на открытом фильме
      const url = history.state && history.state.kvlFilm;
      if (url && S.filmframe && S.direct && filmUrlOk(url) && !film) filmOpen(url, performance.now(), false);
    };
    if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', again, { once: true }); else again();
  }

  // ----- сайдбар -----
  function initSidebar() {
    const nav = D.getElementById('nav'); const wrap = D.getElementById('align');
    if (!nav || !wrap || D.getElementById('kvs-side')) return;
    root.classList.toggle('kvs-pinned', get('kvs-pinned', false) === true);

    const side = el('aside', ''); side.id = 'kvs-side';
    // меню статичное и одинаковое на всех страницах: Фильмы, Сериалы, Аниме, Фильтр по тегам, Облако тегов (не собирается из #nav страницы)
    const SECS = [['/movie', 'Фильмы'], ['/series', 'Сериалы'], ['/anime', 'Аниме']].map(([p, label]) => [p, label, 'https://' + catHost(p) + p]);
    let curSec = '';
    const pm = /^\/(movie|series|anime)(\/|$)/.exec(location.pathname);
    if (pm) curSec = '/' + pm[1];
    else {   // страница видео и прочие: раздел, который сайт сам подсветил в #nav
      const sa = nav.querySelector(':scope > li > a.s');
      if (sa) { try { const q = new URL(sa.href, location.href).pathname.replace(/\/+$/, ''); if (/^\/(movie|series|anime)$/.test(q)) curSec = q; } catch (e) { /* ignore */ } }
    }
    if (curSec) set('sec', curSec);
    let baseSec = curSec || get('sec', '/movie');
    let baseUrl = (SECS.find((x) => x[0] === baseSec) || SECS[0])[2];
    for (const [p, label, href] of SECS) {
      const it = el('a', 'kvs-it' + (p === curSec ? ' on' : '')); it.href = href; it.title = label;
      it.appendChild(icon(navIcon(href))); it.appendChild(el('span', 'kvs-lbl', label)); side.appendChild(it);
    }
    side.appendChild(el('div', 'kvs-sep'));

    // панели «Фильтр по тегам» и «Облако тегов»
    const panel = el('div', ''); panel.id = 'kvs-panel';
    let shown = null;
    const closePanel = () => { panel.classList.remove('show'); if (shown) shown.classList.remove('on'); shown = null; };
    const panelItem = (text, ic, body, onOpen) => {
      const it = el('button', 'kvs-it'); it.type = 'button'; it.title = text; it.appendChild(icon(ic)); it.appendChild(el('span', 'kvs-lbl', text));
      body.classList.add('kvs-pbody'); body.hidden = true; panel.appendChild(body);
      it.addEventListener('click', (e) => {
        e.stopPropagation();
        const open = !(shown === it);
        closePanel();
        if (open) { for (const x of panel.querySelectorAll('.kvs-pbody')) x.hidden = x !== body; panel.classList.add('show'); it.classList.add('on'); shown = it; if (onOpen) onOpen(); }
      });
      side.appendChild(it); return it;
    };
    // родные блоки правой колонки (есть только на страницах каталога)
    let nativeFilter = null, nativeCloud = null;
    for (const b of D.querySelectorAll('#content-sidebar > .block-side')) {
      const h = b.querySelector(':scope > h2'); if (!h) continue;
      const ha = h.querySelector('a[href]'); const hh = ha ? ha.getAttribute('href') : '';
      if (ha && hh && hh !== '#') continue;
      if (/Фильтр/i.test(h.textContent)) nativeFilter = b; else if (/Облако|тег/i.test(h.textContent)) nativeCloud = b;
    }
    // фильтр работает на скриптах сайта (select2) и живёт только на каталоге; на других страницах кнопка ведёт в каталог раздела и открывает его панель
    let filterBtn = null, filterLink = null;
    if (nativeFilter) {
      const fb = el('div'); fb.appendChild(el('h2', 'kvs-ptitle', 'Фильтр по тегам')); fb.appendChild(nativeFilter);
      filterBtn = panelItem('Фильтр по тегам', 'filter', fb);
    } else {
      const it = el('a', 'kvs-it'); it.href = baseUrl + '#kvs-filter'; it.title = 'Фильтр по тегам'; it.appendChild(icon('filter')); it.appendChild(el('span', 'kvs-lbl', 'Фильтр по тегам')); side.appendChild(it); filterLink = it;
    }
    sideHook.filterItem = filterBtn || filterLink; sideHook.sec = () => baseSec;
    // облако тегов: берём с каталога раздела (кэш 12 ч), на странице каталога — из неё же
    const TTL_TC = 12 * 3600e3; let tcKey = 'tc:' + baseSec;
    const readCloud = (box) => {
      const out = [];
      for (const a of box.querySelectorAll('.tags a[href]')) {
        const t = sp(a.textContent); const h = a.getAttribute('href'); if (!t || !h) continue;
        let path = h; try { const u = new URL(h, baseUrl); path = u.pathname + u.search; } catch (e) { /* ignore */ }
        out.push({ t, p: path, n: parseInt(a.getAttribute('title'), 10) || 0 });
      }
      return out;
    };
    if (nativeCloud && curSec === baseSec) { const l = readCloud(nativeCloud); if (l.length) ls.set(tcKey, l); }
    const cb = el('div'); cb.appendChild(el('h2', 'kvs-ptitle', 'Облако тегов'));
    const tool = el('div', 'kvs-ctool');
    const cq = el('input', 'kvs-cq'); cq.type = 'text'; cq.placeholder = 'Найти тег'; cq.autocomplete = 'off'; cq.setAttribute('aria-label', 'Найти тег');
    const seg = el('div', 'kvs-cseg'); seg.setAttribute('role', 'group');
    let sortBy = get('cloudSort', 'pop') === 'az' ? 'az' : 'pop';
    const sbtn = {};
    for (const [k, t] of [['pop', 'Популярные'], ['az', 'А\u2013Я']]) {
      const b = el('button', '', t); b.type = 'button'; b.setAttribute('aria-pressed', String(sortBy === k)); sbtn[k] = b;
      b.addEventListener('click', () => { sortBy = k; set('cloudSort', k); for (const x in sbtn) sbtn[x].setAttribute('aria-pressed', String(x === k)); draw(); });
      seg.appendChild(b);
    }
    tool.appendChild(cq); tool.appendChild(seg); cb.appendChild(tool);
    const cloud = el('div', 'kvs-cloud'); cb.appendChild(cloud);
    let tags = null;
    function draw() {
      cloud.textContent = '';
      if (!tags) return;
      const byPop = tags.slice().sort((x, y) => y.n - x.n || x.t.localeCompare(y.t, 'ru'));
      const ws = tags.map((x) => x.n).filter((n) => n > 0);
      const hasW = ws.length >= tags.length / 2 && Math.max(...ws) > Math.min(...ws);
      const lo = hasW ? Math.log(Math.min(...ws)) : 0, hi = hasW ? Math.log(Math.max(...ws)) : 1;
      const lvl = new Map();   // 0..1: логарифм веса (если сайт его отдал), иначе ранг
      byPop.forEach((x, i) => { lvl.set(x, hasW ? Math.max(0, Math.min(1, ((x.n > 0 ? Math.log(x.n) : lo) - lo) / (hi - lo))) : 1 - i / Math.max(1, byPop.length - 1)); });
      const topN = Math.max(1, Math.round(byPop.length * 0.1)); const top = new Set(byPop.slice(0, topN));
      const chip = (x) => {
        const t = lvl.get(x); const a = el('a', 'kvs-chip' + (top.has(x) ? ' top' : ''), x.t); a.href = new URL(x.p, baseUrl).href;
        a.style.setProperty('--ts', (13 + 13 * t).toFixed(1) + 'px');
        a.style.setProperty('--tw', String(t > 0.75 ? 700 : t > 0.5 ? 600 : t > 0.25 ? 500 : 400));
        a.style.setProperty('--tc', 'color-mix(in srgb, var(--kv-text) ' + Math.round(t * 100) + '%, var(--kv-text-3))');
        if (x.n) a.title = nfmt(x.n) + ' в разделе';
        return a;
      };
      const q = cq.value.trim().toLowerCase();
      const list = (sortBy === 'az' ? tags.slice().sort((x, y) => x.t.localeCompare(y.t, 'ru')) : byPop).filter((x) => !q || x.t.toLowerCase().indexOf(q) >= 0);
      if (!list.length) { cloud.appendChild(el('div', 'kvs-cnone', 'Ничего не найдено')); return; }
      for (const x of list) cloud.appendChild(chip(x));
    }
    cq.addEventListener('input', draw);
    cq.addEventListener('keydown', (e) => { if (e.key === 'Escape' && cq.value) { e.stopPropagation(); cq.value = ''; draw(); } });
    let cloudBusy = false;
    const loadCloud = () => {
      if (tags || cloudBusy) return;
      const c = ls.fresh(tcKey, TTL_TC); if (c) { tags = c; draw(); return; }
      cloudBusy = true; cloud.textContent = ''; cloud.appendChild(el('div', 'kvs-cnone', 'Загрузка\u2026'));
      fetchText(baseUrl).then((t) => {
        const d = parseDoc(t); let l = [];
        for (const b of d.querySelectorAll('#content-sidebar > .block-side')) { const h = b.querySelector(':scope > h2'); if (h && /Облако/i.test(h.textContent)) { l = readCloud(b); break; } }
        if (!l.length) throw new Error('empty');
        ls.set(tcKey, l); tags = l; draw();
      }).catch(() => {
        cloud.textContent = ''; const m = el('div', 'kvs-cnone', 'Не удалось загрузить. '); const r = el('a', '', 'Открыть каталог'); r.href = baseUrl; m.appendChild(r); cloud.appendChild(m);
      }).finally(() => { cloudBusy = false; });
    };
    if (nativeCloud) nativeCloud.remove();
    const cloudBtn = panelItem('Облако тегов', 'tag', cb, () => { loadCloud(); });
    sideHook.closePanel = closePanel;
    sideHook.setSec = (sec) => {   // переход между разделами без перезагрузки: подсветка меню и облако нового раздела
      if (!SECS.some((x) => x[0] === sec) || sec === baseSec) return;
      baseSec = sec; baseUrl = SECS.find((x) => x[0] === sec)[2]; tcKey = 'tc:' + sec; set('sec', sec);
      tags = null; cloud.textContent = '';
      for (const it of side.querySelectorAll('a.kvs-it[href]')) { let q = ''; try { q = new URL(it.href).pathname.replace(/\/+$/, ''); } catch (e) { /* ignore */ } if (/^\/(movie|series|anime)$/.test(q)) it.classList.toggle('on', q === sec); }
      if (shown === cloudBtn) loadCloud();
    };
    D.addEventListener('click', (e) => { if (shown && !panel.contains(e.target) && !side.contains(e.target)) closePanel(); });
    D.addEventListener('keydown', (e) => { if (e.key === 'Escape' && shown) closePanel(); });
    if (filterBtn && /#kvs-filter/.test(location.hash)) setTimeout(() => { if (!shown) filterBtn.click(); }, 0);

    // шапка: ☰ (закрепить), поиск, тема
    const top = el('header', ''); top.id = 'kvs-top';
    const brand = el('a', 'kvs-brand'); brand.href = '/'; brand.title = 'На главную'; brand.appendChild(el('span', 'kvs-logo', 'K')); top.appendChild(brand);
    const form = el('form'); form.id = 'kvs-search'; form.setAttribute('role', 'search'); form.addEventListener('submit', (e) => e.preventDefault());
    const inp = el('input'); inp.type = 'text'; inp.name = 'q'; inp.placeholder = 'Искать'; inp.autocomplete = 'off'; inp.id = 'kvs-q';
    // лупа — тот же значок, что в шапке Kinopub (Bootstrap Icons, bi-search, MIT)
    const si = D.createElementNS(SVGNS, 'svg'); si.setAttribute('class', 'kvs-si'); si.setAttribute('viewBox', '0 0 16 16'); si.setAttribute('aria-hidden', 'true');
    const lens = D.createElementNS(SVGNS, 'path'); lens.setAttribute('d', 'M11.742 10.344a6.5 6.5 0 1 0-1.397 1.398h-.001q.044.06.098.115l3.85 3.85a1 1 0 0 0 1.415-1.414l-3.85-3.85a1 1 0 0 0-.115-.1zM12 6.5a5.5 5.5 0 1 1-11 0 5.5 5.5 0 0 1 11 0'); si.appendChild(lens);
    const smart = el('button', 'kvs-smart', 'Умный'); smart.type = 'button'; smart.setAttribute('aria-pressed', 'false'); smart.title = 'Умный поиск (по смыслу)';
    // поиск сайта живой: он слушает keyup у родных полей #search / #vector-search (в скрытой правой колонке) и рисует выдачу в td.left; header только передаёт им текст
    const natIn = () => (smart.getAttribute('aria-pressed') === 'true' && D.getElementById('vector-search')) || D.getElementById('search');
    const fire = (code) => {
      const n = natIn(); if (!n) return false;
      n.value = inp.value;
      n.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, cancelable: true, keyCode: code, which: code, key: code === 13 ? 'Enter' : code === 27 ? 'Escape' : 'a' }));
      return true;
    };
    const clear = () => {   // очистить поле и родные #search / #vector-search, закрыть выдачу живого поиска; фокус остаётся в поле
      inp.value = '';
      for (const id of ['vector-search', 'search']) { const n = D.getElementById(id); if (n && n.value) { n.value = ''; n.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, cancelable: true, keyCode: 27, which: 27, key: 'Escape' })); } }
      fire(27); inp.focus();
    };
    const xb = el('button', 'kvs-clear'); xb.type = 'button'; xb.title = 'Очистить'; xb.setAttribute('aria-label', 'Очистить'); xb.appendChild(icon('x', 'kvs-xi'));
    xb.addEventListener('mousedown', (e) => e.preventDefault());   // фокус не уходит из поля
    xb.addEventListener('click', clear);
    inp.addEventListener('input', () => { fire(0); });
    inp.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); const q = inp.value.trim(); if (!q) return; if (!fire(13)) (filmHost ? window.top : window).location.href = 'https://hlamer.ru/#search/video/' + encodeURIComponent(q); }
      else if (e.key === 'Escape') { e.preventDefault(); clear(); }
    });
    smart.addEventListener('mousedown', (e) => e.preventDefault());   // пустое поле не сворачивается раньше, чем сработает клик
    smart.addEventListener('click', () => {
      const on = smart.getAttribute('aria-pressed') !== 'true'; smart.setAttribute('aria-pressed', String(on));
      inp.placeholder = on ? 'Умный поиск' : 'Искать'; inp.focus();
      const other = D.getElementById(on ? 'search' : 'vector-search'); if (other && other.value) { other.value = ''; other.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true, keyCode: 27, which: 27, key: 'Escape' })); }
      if (inp.value) fire(0);
    });
    setTimeout(() => { const n = D.getElementById('search'); if (n && n.value && !inp.value) inp.value = n.value; }, 900);
    form.appendChild(si); form.appendChild(inp); form.appendChild(xb); form.appendChild(smart); top.appendChild(form);
    const themeBox = el('div'); themeBox.id = 'kvs-theme'; top.appendChild(themeBox);

    const tabs = el('div'); tabs.id = 'kvs-tabs'; tabs.setAttribute('role', 'navigation'); tabs.setAttribute('aria-label', 'Подраздел');
    fillTabs(tabs, D);
    const srt = D.getElementById('channels') ? makeSort(location.pathname) : null;
    if (srt) { tabs.appendChild(srt); root.classList.add('kvs-trm'); }
    if (!tabs.childNodes.length) tabs.classList.add('kvs-hide');
    root.classList.toggle('kvs-nt', !!D.getElementById('channels') && !!secOf(location.pathname) && !!tabs.querySelector(':scope > a'));
    if (isVideoPath() || chInfo(location.href)) { tabs.classList.add('kvs-hide'); tabs.dataset.no = '1'; }   // вкладки только на страницах каталога и списков

    // «держать открытым» — пункт внизу меню, как у Kinopub
    const bot = el('div', 'kvs-bot'); const pin = el('button', 'kvs-it kvs-pin'); pin.type = 'button'; pin.title = 'Держать меню открытым (Ctrl/\u2318+B)';
    pin.appendChild(icon('sidebar')); const pl = el('span', 'kvs-lbl', ''); pin.appendChild(pl); bot.appendChild(pin);
    side.appendChild(bot);
    const pinText = () => { pl.textContent = root.classList.contains('kvs-pinned') ? 'Сворачивать' : 'Держать открытым'; };
    pinText();
    const body = D.body;
    body.appendChild(top); body.appendChild(side); body.appendChild(panel);
    wrap.insertBefore(tabs, wrap.firstChild);

    // закрепление
    const setPinned = (v) => {
      set('kvs-pinned', v);
      root.classList.add('kvs-anim'); clearTimeout(setPinned.t); setPinned.t = setTimeout(() => root.classList.remove('kvs-anim'), ANIM + 100);
      root.classList.toggle('kvs-pinned', v); if (v) side.classList.remove('kvs-open'); pinText();
    };
    pin.addEventListener('click', () => setPinned(!root.classList.contains('kvs-pinned')));
    D.addEventListener('keydown', (e) => {
      if (!(e.key === 'b' || e.key === 'B' || e.key === 'и' || e.key === 'И') || !(e.metaKey || e.ctrlKey) || e.altKey || e.shiftKey) return;
      const t = e.target; if (t && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))) return;
      e.preventDefault(); setPinned(!root.classList.contains('kvs-pinned'));
    });
    // наведение
    let ht = 0, lt = 0;
    side.addEventListener('mouseenter', () => { clearTimeout(lt); if (root.classList.contains('kvs-pinned')) return; ht = setTimeout(() => side.classList.add('kvs-open'), HOVER_DELAY); });
    side.addEventListener('mouseleave', () => { clearTimeout(ht); lt = setTimeout(() => side.classList.remove('kvs-open'), LEAVE_DELAY); });

    // кнопка темы (её делает krasview-theme пунктом #nav): переносим в шапку
    const takeTheme = () => {
      const b = D.querySelector('#nav .kvt-nav-btn, #nav > li.kvt-nav > a'); if (!b) return false;
      themeBox.appendChild(b); const li = D.querySelector('#nav > li.kvt-nav'); if (li) li.remove(); return true;
    };
    if (!takeTheme()) {
      const mo = new MutationObserver(() => { if (takeTheme()) mo.disconnect(); });
      mo.observe(nav, { childList: true }); setTimeout(() => mo.disconnect(), 8000);
    }
  }

  // правая колонка скрыта (≥992 px), её картинки (аватары «последних», превью обсуждения, ~90 КБ и 20 запросов) не грузим;
  // preload-сканер их ещё не видел, пока DOM строится, поэтому достаточно убрать src при вставке узла
  function restoreSidebarImgs() {
    for (const i of D.querySelectorAll('img[data-kvl-src]')) {
      if (i.dataset.kvlSrc) i.src = i.dataset.kvlSrc;
      if (i.dataset.kvlSrcset) i.srcset = i.dataset.kvlSrcset;
      delete i.dataset.kvlSrc; delete i.dataset.kvlSrcset;
    }
  }
  function trimSidebarImgs() {
    if (!window.matchMedia('(min-width: 992px)').matches) return;
    const cut = (i) => {
      if (i.dataset.kvlSrc !== undefined || !i.closest('#content-sidebar')) return;
      i.dataset.kvlSrc = i.getAttribute('src') || '';
      if (i.hasAttribute('srcset')) { i.dataset.kvlSrcset = i.getAttribute('srcset'); i.removeAttribute('srcset'); }
      i.removeAttribute('src');
    };
    const mo = new MutationObserver((ms) => {
      for (const m of ms) for (const n of m.addedNodes) {
        if (n.nodeType !== 1) continue;
        if (n.tagName === 'IMG') cut(n); else if (n.querySelectorAll) for (const i of n.querySelectorAll('img')) cut(i);
      }
    });
    mo.observe(root, { childList: true, subtree: true });
    D.addEventListener('DOMContentLoaded', () => { for (const i of D.querySelectorAll('#content-sidebar img')) cut(i); mo.disconnect(); }, { once: true });
    const mq = window.matchMedia('(max-width: 991px)');
    mq.addEventListener('change', () => { if (mq.matches) restoreSidebarImgs(); });
  }

  function sideInit() {
    const run0 = () => {
      if (S.side) { try { initSidebar(); } catch (e) { console.error('[kvl] side', e); } if (!D.getElementById('kvs-side')) { root.removeAttribute('data-kvs-side'); restoreSidebarImgs(); } }
      if (S.cards) { try { initCatalogCards(); } catch (e) { console.error('[kvl] cards', e); } }
      if (S.side) { for (const p of D.querySelectorAll('th > div.pager-tiny')) { const t = p.closest('table'); if (t && t.parentNode) { t.parentNode.insertBefore(p, t); p.classList.add('kvs-moved'); } } }
      if (S.side || S.cards) { try { fixPagers(); } catch (e) { console.error('[kvl] pager', e); } }
      if (S.cards) { learnSid(D, secOf(location.pathname)); watchResults(); ensureSeg(); watchCardData(); softNavInit(); }
      if (S.side || S.cards) renderFilterBar();
    };
    const run = () => { try { run0(); } finally { if (S.side || S.cards) holdDone(); } };
    if (S.side) { root.setAttribute('data-kvs', '1'); root.setAttribute('data-kvs-side', '1'); }
    if (S.nocam) root.classList.add('kvl-nocam');
    if (S.side || S.cards) { addSideCss(); addCss(); holdTask(); }
    if (S.side) trimSidebarImgs();
    if (!S.side && S.cards) root.setAttribute('data-kvs', '1');
    if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', run, { once: true }); else run();
  }

  // ----- подпись автора в самом низу страницы (только в сборке «редизайн», где заданы CREDIT и CREDIT_URL) -----
  // фон свой: uBOL (RU AdList) красит body в #596c84 стилем пользователя с !important, перебить нельзя; наш фон держится на #align, а подпись лежит в body
  function creditInit() {
    if (typeof CREDIT !== 'string' || !CREDIT) return;
    const st = D.createElement('style'); st.id = 'kvl-credit-css';
    st.textContent = '#kvl-credit { display: block; box-sizing: border-box; margin: 0; padding: 32px 16px 24px; text-align: center; font: 400 12px/16px var(--kl-font, system-ui, sans-serif); color: var(--kv-text-3, #888); background: var(--kv-bg, #08080a) !important; border: 0; }'
      + '#kvl-credit a { color: inherit; text-decoration: none; } #kvl-credit a:hover { color: var(--kv-text-2, inherit); text-decoration: underline; }'
      + 'html[data-kvs-side] #kvl-credit { padding-left: 72px; } @media (max-width: 991px) { html[data-kvs-side] #kvl-credit { padding-left: 16px; } }';
    root.insertBefore(st, root.firstChild);
    const ensure = () => {
      const b = D.body; if (!b) return;
      let c = D.getElementById('kvl-credit');
      if (!c) {
        c = el('div'); c.id = 'kvl-credit';
        const link = typeof CREDIT_URL === 'string' && CREDIT_URL;
        const t = el(link ? 'a' : 'span', '', CREDIT);
        if (link) { t.href = CREDIT_URL; t.target = '_blank'; t.rel = 'noopener'; }
        c.appendChild(t);
      }
      if (b.lastElementChild !== c) b.appendChild(c);   // всегда последней в потоке; повторно не создаётся
    };
    if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', ensure, { once: true }); else ensure();
    D.addEventListener('pjax:end', ensure);
    window.addEventListener('load', ensure);
  }

  // =====================================================================
  // Запуск и меню
  // =====================================================================
  try {
    GM_registerMenuCommand('Блокировка рекламы и счётчиков: ' + (S.adb ? 'вкл' : 'выкл'), () => { set('adb', !S.adb); location.reload(); });
    GM_registerMenuCommand('Сразу в плеер: ' + (S.direct ? 'вкл' : 'выкл'), () => { set('direct', !S.direct); location.reload(); });
    GM_registerMenuCommand('Раскладка как на Kinopub: ' + (S.layout ? 'вкл' : 'выкл'), () => { set('layout', !S.layout); location.reload(); });
    GM_registerMenuCommand('Сайдбар как на Kinopub: ' + (S.side ? 'вкл' : 'выкл'), () => { set('side', !S.side); location.reload(); });
    GM_registerMenuCommand('Карточки 2:3 в каталоге: ' + (S.cards ? 'вкл' : 'выкл'), () => { set('cards', !S.cards); location.reload(); });
    GM_registerMenuCommand('Забыть последние серии', () => { set('last', {}); });
  } catch (e) { /* ignore */ }

  channelRedirect();
  videoPage();
  filmInit();   // до sideInit: щелчок по вкладке должен сначала отменить ждущий фильм, потом начать загрузку списка
  sideInit();
  creditInit();
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', initCards, { once: true }); else initCards();
})();
};

// ---------------------------------------------------------------------- модуль: speed
MODULES.speed = function (GM_getValue, GM_setValue, GM_listValues, GM_deleteValue, GM_addValueChangeListener, GM_registerMenuCommand, GM_unregisterMenuCommand) {
  // Прогрев старта видео: код работает в мире страницы (ему нужен перехват XHR /ajax/video_src), сюда он вставляется строкой.
  const code = "/*\n * Что и почему\n * ------------\n * С uBlock Origin Lite (в нём включён RU AdList) Krasview уже лёгкий: реклама, «скин» страницы, баннеры\n * /content/stargate/*, VAST-преролл (/stargate/?mode=vast) и все счётчики режутся, остаются только свои\n * скрипты сайта (~150 КБ) и постеры. Лишнего, что стоило бы резать ещё, не нашлось.\n *\n * Долго только одно: старт видео. Плеер (mediaelement + Shaka, DASH) ничего не грузит до нажатия «играть»,\n * а потом по очереди: манифест .mpd → индексы (sidx) видео и звука → инициализация и первый кусок видео\n * (~600 КБ). Это ~2,5 с ожидания на каждом фильме и серии.\n *\n * Скрипт ловит ответ /ajax/video_src (там адрес .mpd), после загрузки страницы в фоне (низкий приоритет)\n * запрашивает те же байты тем же способом, что и Shaka (fetch cors, без кук, те же Range), и они ложатся\n * в HTTP-кэш браузера (у CDN max-age 10 лет). По нажатию Shaka получает всё из кэша.\n *   - дорожка видео: как выберет плеер (ABR выключен, потолок 720p): наибольшая высота ≤ 720;\n *   - звук: дорожка «au<N>» (N из sessionStorage.audioTrack для этого канала, иначе из конфига, иначе 1);\n *   - кусок: тот, с которого начнётся показ (#мм:сс в адресе или сохранённая позиция localStorage pos<id>).\n * Цена: ~0,7 МБ на каждую открытую страницу /video/, даже если не смотреть. С включённой экономией трафика\n * (navigator.connection.saveData) не работает. Если вы нажали «играть» раньше, чем докачалось, фоновая\n * закачка прерывается и не мешает плееру.\n */\n(function () {\n  'use strict';\n  const W = window;\n\n  try { if (W.navigator.connection && W.navigator.connection.saveData) return; } catch (e) { /* нет API */ }\n\n  const debug = (() => { try { return W.localStorage.getItem('kvs-debug') === '1'; } catch (e) { return false; } })();\n  const log = (...a) => { if (debug) W.console.log('[kv-speed]', ...a); };\n  const state = { phase: 'idle', bytes: 0, ms: 0, picked: null };\n  try { W.__kvSpeed = state; } catch (e) { /* ignore */ }\n\n  const nativeFetch = W.fetch.bind(W);\n  let started = false;\n  let abort = null;\n\n  // ---------- ловим адрес манифеста ----------\n  const XP = W.XMLHttpRequest.prototype;\n  const xOpen = XP.open;\n  XP.open = function (method, url) {\n    try {\n      if (!started && typeof url === 'string' && /\\/ajax\\/video_src\\?/.test(url)) {\n        const x = this;\n        const videoId = (/[?&]video_id=(\\d+)/.exec(url) || [])[1] || '';\n        x.addEventListener('load', () => {\n          try {\n            const d = JSON.parse(x.responseText);\n            if (d && typeof d.url === 'string' && /\\.mpd(\\?|$)/.test(d.url)) schedule(d.url, videoId);\n          } catch (e) { /* не JSON: плеер возьмёт адрес из страницы, мы ничего не делаем */ }\n        });\n      }\n    } catch (e) { /* ignore */ }\n    return xOpen.apply(this, arguments);\n  };\n\n  // Если на странице работает свой Плеер (флаг window.__uniplayer.claimed), он сам заранее\n  // готовит начало потока (по наведению на плеер) и родной плеер не стартует: прогрев был бы второй закачкой тех же данных.\n  const uniplayerOwns = () => { try { return !!(W.__uniplayer && W.__uniplayer.claimed); } catch (e) { return false; } };\n\n  function schedule(mpd, videoId) {\n    if (started) return;\n    if (uniplayerOwns()) { started = true; state.phase = 'uniplayer'; log('уступаю uniplayer'); return; }\n    started = true;   // только первое видео страницы; «следующая серия» в плеере уже играет сама\n    const go = () => {\n      const run = () => (uniplayerOwns() ? Promise.resolve() : warm(mpd, videoId)).catch((e) => { state.phase = 'error'; log('error', e); });\n      if (W.requestIdleCallback) W.requestIdleCallback(run, { timeout: 1500 }); else W.setTimeout(run, 300);\n    };\n    if (W.document.readyState === 'complete') go(); else W.addEventListener('load', go, { once: true });\n    // нажали «играть» раньше, чем мы докачали: уступаем плееру\n    const stop = (e) => {\n      if (state.phase === 'done' || !abort) return;\n      const t = e && e.target;\n      if (e && e.type === 'pointerdown' && !(t && t.closest && t.closest('.mejs-container, #video-flash, #video-container'))) return;\n      abort.abort();\n      state.phase = 'aborted';\n      log('aborted by', e ? e.type : '?');\n    };\n    W.addEventListener('pointerdown', stop, true);\n    W.addEventListener('play', stop, true);\n  }\n\n  // ---------- позиция старта ----------\n  function startTime(videoId, duration) {\n    const h = /^#?(\\d+):(\\d+)(?::(\\d+))?$/.exec(W.location.hash || '');\n    if (h) return h[3] !== undefined ? (+h[1] * 60 + +h[2]) * 60 + +h[3] : +h[1] * 60 + +h[2];\n    let p = 0;\n    try { p = parseFloat(W.localStorage.getItem('pos' + videoId)) || 0; } catch (e) { /* ignore */ }\n    // так же, как сайт (get_Position): у самого конца позицию не продолжают\n    if (duration && ((duration > 150 && p > duration - 30) || (duration <= 150 && p > duration - 15))) p = 0;\n    return p > 0 ? p : 0;\n  }\n\n  // ---------- sidx: байтовые диапазоны куска, где время t ----------\n  // Плеер сдвигает время на edit list (здесь ~0,08 с), поэтому у самой границы куска берём и предыдущий.\n  function sidxRanges(buf, indexStart, t) {\n    const dv = new DataView(buf);\n    const boxSize = dv.getUint32(0);\n    if (String.fromCharCode(dv.getUint8(4), dv.getUint8(5), dv.getUint8(6), dv.getUint8(7)) !== 'sidx') return [];\n    const ver = dv.getUint8(8);\n    let p = 12 + 4;   // version/flags + reference_ID\n    const ts = dv.getUint32(p); p += 4;\n    let ept, first;\n    if (ver === 0) { ept = dv.getUint32(p); first = dv.getUint32(p + 4); p += 8; }\n    else { ept = Number(dv.getBigUint64(p)); first = Number(dv.getBigUint64(p + 8)); p += 16; }\n    p += 2;\n    const count = dv.getUint16(p); p += 2;\n    let off = indexStart + boxSize + first;\n    let time = ept / ts;\n    let prev = null;\n    for (let i = 0; i < count; i++, p += 12) {\n      const size = dv.getUint32(p) & 0x7fffffff;\n      const dur = dv.getUint32(p + 4) / ts;\n      const cur = [off, off + size - 1];\n      if (t < time + dur || i === count - 1) return prev && t - time < 0.5 ? [prev, cur] : [cur];\n      prev = cur;\n      off += size;\n      time += dur;\n    }\n    return [];\n  }\n\n  function audioN(channel, nTracks, cfgTrack) {\n    try {\n      const s = W.sessionStorage.getItem('audioTrack');\n      if (s) {\n        const [ch, n, tr] = s.split(':');\n        if (ch === String(channel) && String(n) === String(nTracks) && +tr > 0) return +tr;\n      }\n    } catch (e) { /* ignore */ }\n    return +cfgTrack > 0 ? +cfgTrack : 1;\n  }\n\n  async function warm(mpdUrl, videoId) {\n    if (W.document.visibilityState === 'hidden') {\n      // фоновая вкладка: подождём, пока её откроют\n      await new Promise((r) => W.document.addEventListener('visibilitychange', function f() {\n        if (W.document.visibilityState !== 'hidden') { W.document.removeEventListener('visibilitychange', f); r(); }\n      }));\n    }\n    const v = W.document.getElementById('video-flash');\n    if (v && !v.paused) return;   // уже играет (currentTime не смотрим: сайт сразу ставит сохранённую позицию)\n    abort = new AbortController();\n    const t0 = W.performance.now();\n    state.phase = 'running';\n    const get = async (url, range) => {\n      const r = await nativeFetch(url, {\n        mode: 'cors', credentials: 'same-origin', priority: 'low', signal: abort.signal,\n        headers: range ? { Range: 'bytes=' + range } : {},\n      });\n      const b = await r.arrayBuffer();\n      state.bytes += b.byteLength;\n      return b;\n    };\n    const text = new TextDecoder().decode(await get(mpdUrl));\n    const doc = new W.DOMParser().parseFromString(text, 'application/xml');\n    const durM = /PT(?:(\\d+)H)?(?:(\\d+)M)?(?:([\\d.]+)S)?/.exec((doc.documentElement && doc.documentElement.getAttribute('mediaPresentationDuration')) || '');\n    const duration = durM ? (+(durM[1] || 0)) * 3600 + (+(durM[2] || 0)) * 60 + parseFloat(durM[3] || 0) : 0;\n    const base = new URL('.', mpdUrl).href;\n\n    const sets = [...doc.getElementsByTagName('AdaptationSet')];\n    const reps = (as) => [...as.getElementsByTagName('Representation')].map((r) => {\n      const sb = r.getElementsByTagName('SegmentBase')[0];\n      const bu = r.getElementsByTagName('BaseURL')[0];\n      const init = sb && sb.getElementsByTagName('Initialization')[0];\n      if (!sb || !bu || !init || !sb.getAttribute('indexRange')) return null;\n      return {\n        url: new URL(bu.textContent.trim(), base).href,\n        h: +r.getAttribute('height') || 0, bw: +r.getAttribute('bandwidth') || 0,\n        idx: sb.getAttribute('indexRange'), init: init.getAttribute('range'),\n      };\n    }).filter(Boolean);\n\n    // видео: как у плеера (restrictions.maxHeight 720, ABR выкл): самая высокая дорожка до 720p\n    const vids = sets.filter((s) => s.getAttribute('contentType') === 'video' || /video/.test(s.getAttribute('mimeType') || '')).flatMap(reps);\n    const under = vids.filter((r) => r.h && r.h <= 720);\n    const pool = under.length ? under : vids;\n    const video = pool.sort((a, b) => (b.h - a.h) || (b.bw - a.bw))[0];\n    // звук: au<N>\n    const fl = W.document.getElementById('video-flash');\n    const nTracks = (fl && fl.getAttribute('audio')) || '';\n    const channel = (fl && fl.getAttribute('channel')) || '';\n    const n = audioN(channel, nTracks, fl && fl.getAttribute('track'));\n    const auds = sets.filter((s) => s.getAttribute('contentType') === 'audio' || /audio/.test(s.getAttribute('mimeType') || ''));\n    const aset = auds.find((s) => s.getAttribute('lang') === 'au' + n) || auds[0];\n    const audio = aset ? reps(aset)[0] : null;\n\n    const t = startTime(videoId, duration);\n    state.picked = { video: video && video.url.split('/').pop(), audio: audio && audio.url.split('/').pop(), t };\n    log('picked', state.picked);\n\n    await Promise.all([video, audio].filter(Boolean).map(async (r) => {\n      const [is] = r.idx.split('-').map(Number);\n      const idx = await get(r.url, r.idx);\n      await get(r.url, r.init);\n      for (const seg of sidxRanges(idx, is, t)) await get(r.url, seg[0] + '-' + seg[1]);\n    }));\n    state.ms = Math.round(W.performance.now() - t0);\n    state.phase = 'done';\n    log('done', state.bytes, 'bytes', state.ms, 'ms');\n  }\n})();";
  const sc = document.createElement('script');
  sc.textContent = code;
  (document.head || document.documentElement).appendChild(sc); sc.remove();
};

// ---------------------------------------------------------------------- запуск
// каждый модуль в своём try/catch; prefix = префикс его ключей в хранилище
function run(name, prefix) {
  const g = R.gm(prefix);
  try { MODULES[name](g.GM_getValue, g.GM_setValue, g.GM_listValues, g.GM_deleteValue, g.GM_addValueChangeListener, g.GM_registerMenuCommand, g.GM_unregisterMenuCommand); } catch (e) { console.error('[' + R.id + ':' + name + ']', e); }
}
function whenReady(f) { if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => setTimeout(f, 0), { once: true }); else setTimeout(f, 0); }
if (R.val('theme')) run('theme');
run('layout');
if (R.val('warm')) run('speed');
})();
