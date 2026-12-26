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
