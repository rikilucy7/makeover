//! «Настройки оформления»: страница настроек редизайна внутри сайта. Адрес: любая страница сайта + #riki-settings. Шапка и меню остаются, main#content спрятан.
//! Пункты берутся из той же схемы, что у Панели (KPSEC и KPSHARED объявляет сборщик), строки рисует тот же draw-row.js, значения пишет R._.merge.
//! Безопасность: всё внутри закрытого shadow root в мире расширения, скрипту сайта до кнопок не дотянуться; протокола riki:* здесь нет.
//! Пока страница закрыта: пункт в меню под аватаркой и четыре слушателя адреса, без наблюдателей и таймеров.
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

  /*@include ../../shared/settings/draw-row.js*/

  // ---------- страница ----------
  const CSS = `
/*@include settings-page.css*/`;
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

  const film = (p) => (p.split('?')[0].match(/*@addr kp.viewIdRe*/) || [])[1];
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
