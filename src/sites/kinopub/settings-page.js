//! «Настройки оформления»: страница настроек редизайна внутри сайта. Адрес: любая страница сайта + #riki-settings. Шапка и меню остаются, main#content спрятан.
//! Пункты берутся из той же схемы, что у Панели (KPSEC и KPSHARED объявляет сборщик), строки рисует тот же draw-row.js, значения пишет R._.merge.
//! Безопасность: всё внутри закрытого shadow root в мире расширения, скрипту сайта до кнопок не дотянуться; протокола riki:* здесь нет.
//! Пока страница закрыта: пункт в меню под аватаркой, без наблюдателей и таймеров. Показ и адрес ведёт sheets.js.
(function () {
  'use strict';

  const HASH = '#riki-settings', NAME = 'Настройки оформления';
  const D = document, html = D.documentElement;
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);
  const same = (a, b) => a === b || JSON.stringify(a) === JSON.stringify(b);
  const clone = (v) => (v === undefined ? undefined : JSON.parse(JSON.stringify(v)));

  /*@include ../../shared/settings/values.js*/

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
  const glyph = (name) => R.icon(name, 2, 20);
  const ICONS = { undo: 'undo' };
  const peers = {}, opened = new Set();   // соседних скриптов здесь нет: ни «глаза», ни переходов между вкладками
  const open = () => {}, hear = () => {}, fresh = () => {};
  const blockedAt = (id) => { const text = R.why(index[id].it.key); return text ? { text } : null; };
  const send = (type, o) => { const x = index[o.id + '/' + o.key]; let t; try { t = x.it.run() || 'Готово'; } catch (e) { t = 'Не получилось: ' + e.message; } say(t); };

  /*@include ../../shared/settings/draw-row.js*/

  // ---------- страница ----------
  const CSS = `
/*@include settings-page.css*/`;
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
