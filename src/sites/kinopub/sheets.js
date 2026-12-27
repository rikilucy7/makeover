//! «Листы»: свои страницы поверх страницы сайта («Настройки оформления», «Кладбище»). Адрес: любая страница + #riki-…
//! Шапка и меню остаются, main#content спрятан, но не тронут: фильм на паузе ждёт на месте, клавиши и звук до него не доходят.
//! Вход: R.sheets.add({ hash, title, node, draw, enabled, built }) и R.sheets.open(hash). Один лист за раз.
//! Лист с разделами (match(hash)) перерисовывается при смене своего хеша; closed() — его убрали; keys(e) — клавиши внутри него.
(function () {
  'use strict';

  const D = document, html = D.documentElement;
  const sheets = [];
  let cur = null, veil = null, stale = false, under = '', scroll = 0, title = '';
  const page = () => location.pathname + location.search;

  // Метка последнего изменения списков и настроек, видимая без GM (после bfcache значения GM в странице старые).
  // Хранится в localStorage сайта и решает только одно: перечитать страницу или нет
  const MARK = 'kpr-changed';
  const mark = () => { try { return localStorage.getItem(MARK) || ''; } catch (e) { return ''; } };
  let seen = mark();
  R.changed = () => { try { localStorage.setItem(MARK, Date.now() + '.' + Math.random().toString(36).slice(2, 7)); } catch (e) { /* без метки */ } };
  R.stale = () => mark() !== seen;
  window.addEventListener('pagehide', () => { seen = mark(); });
  const fits = (s, hash) => (s.match ? s.match(hash) : s.hash === hash);
  const wanted = () => sheets.find((s) => fits(s, location.hash) && (!s.enabled || s.enabled())) || null;
  const shut = (s) => { s.shown = ''; if (s.closed) s.closed(); };

  // спрятать содержимое сайта; нужно ещё до появления body, чтобы каталог не мелькал
  function cover() {
    if (veil) return;
    veil = D.createElement('style');
    veil.textContent = 'html.kpr-set main#content{display:none!important}main#content.ksn-busy~.kpr-sheet{opacity:.5}';
    html.appendChild(veil); html.classList.add('kpr-set');
  }
  function uncover() { if (veil) { veil.remove(); veil = null; } html.classList.remove('kpr-set'); }

  // сайт прокручивает плавно: при открытии и «Назад» место ставим сразу
  const jump = (y) => window.scrollTo({ top: y, behavior: 'instant' });
  // пока лист открыт, под ним ничего не играет: поток мог ещё грузиться, есть кнопка наушников
  const hush = (e) => { if (e.target && e.target.pause) e.target.pause(); };
  // клавиши не доходят до спрятанного плеера (он слушает document). Только остановка: набор, пробел на выключателе и Tab
  // браузер делает сам. Поля и меню сайта в шапке получают клавиши как обычно
  const mute = (e) => {
    const t = e.target, node = cur && cur.el;
    if (e.code === 'KeyB' && (e.metaKey || e.ctrlKey) && !e.shiftKey && !e.altKey) return;   // ⌘B / Ctrl+B: меню слева
    if (node && !node.contains(t) && t.closest && !t.closest('main#content') && (t.isContentEditable || t.closest('input,textarea,select,.dropdown'))) return;
    if (cur && cur.keys && (node.contains(t) || t === D.body)) cur.keys(e);
    e.stopImmediatePropagation();
  };
  function guard(on) {
    const f = on ? 'addEventListener' : 'removeEventListener';
    D[f]('play', hush, true); D[f]('playing', hush, true); window[f]('keydown', mute, true);
  }

  // пока открыт лист со своим пунктом в меню слева, подсвечен этот пункт, а не страница под листом. Зовут повторно: после
  // перехода softnav подсвечивает пункт страницы заново, его и гасим; закрыли лист ('') — возвращаем
  let ours = '', lit = null;
  function light(hash) {
    ours = hash;
    for (const a of D.querySelectorAll('.kp-sidebar a[data-kpr-sheet]')) a.classList.toggle('active', a.dataset.kprSheet === hash);
    const other = D.querySelector('.kp-sidebar .kp-nav-link.active:not([data-kpr-sheet])');
    if (hash) { if (other) { lit = other; other.classList.remove('active'); } return; }
    if (lit && !other) lit.classList.add('active');
    lit = null;
  }

  // пункты листа: в меню слева и под аватаркой, над «Выходом»; on: false убирает, beta: плашка «Бета» у названия.
  // Слева: после первого пункта сайта, а служебный (last) внизу за чертой, над «Держать открытым»
  GM_addStyle('.kp-nav .kpr-nav-line{flex:none;margin:auto 0 var(--kp-space-2);border:0;border-top:1px solid var(--kp-line);opacity:1}'
    + '.kp-nav:has(.kpr-nav-line:not([data-kpr-off])) .ks-pin-wrap{margin-top:var(--kp-space-2)}'
    + '.kp-nav .kp-nav-link .kpr-nav-beta{flex:none;margin-left:-6px}.kpr-nav-beta{padding:3px 5px;border-radius:var(--rk-r-full);background:color-mix(in srgb,var(--kp-accent) 16%,transparent);color:var(--kp-accent);font-size:var(--rk-fs-xs);font-weight:var(--rk-fw-bold);line-height:1}');
  function menus(hash, name, icon, { on = true, last = false, beta = false } = {}) {
    const had = (box, tag) => box.querySelector(tag + '[data-kpr-sheet="' + hash + '"]');
    if (!on) { for (const x of D.querySelectorAll('[data-kpr-sheet="' + hash + '"]')) x.remove(); return; }
    const make = (tag, cls) => { const n = D.createElement(tag); n.className = cls; return n; };
    const entry = (cls, extra) => {
      const a = make('a', cls), text = make('span', '');
      a.href = hash; text.textContent = name;
      a.append(make('i', 'bi ' + icon + extra), text);
      if (beta) { const mark = make('span', 'badge kpr-nav-beta'); mark.textContent = 'Бета'; a.append(mark); }
      R.sheets.link(a, hash);
      return a;
    };
    const nav = D.querySelector('.kp-sidebar .kp-nav');
    if (nav && !had(nav, 'a')) {
      const a = entry('kp-nav-link', ''), first = nav.querySelector('a.kp-nav-link');
      a.dataset.kprSheet = hash;
      if (last) { const line = make('hr', 'kpr-nav-line'); line.dataset.kprSheet = hash; nav.insertBefore(line, nav.querySelector('.ks-pin-wrap')); line.after(a); }
      else if (first) first.after(a); else nav.append(a);
    }
    const av = D.querySelector('.kp-avatar'), menu = av && av.parentElement.querySelector('.dropdown-menu');
    if (!menu || had(menu, 'li')) return;
    const li = make('li', '');
    li.dataset.kprSheet = hash;
    li.append(entry('dropdown-item', ' me-2'));
    menu.insertBefore(li, [...menu.querySelectorAll(':scope > li')].filter((x) => x.querySelector(':scope > hr')).pop() || null);
  }

  function show(s) {
    cover();
    if (D.readyState === 'loading') return;   // соберём на DOMContentLoaded
    const first = !cur, fresh = cur !== s;
    if (fresh && cur) { cur.y = window.scrollY; cur.el.remove(); shut(cur); }
    if (!s.el) { s.el = s.node(); s.el.classList.add('kpr-sheet'); }
    const main = D.querySelector('main#content');
    if (!s.el.isConnected) { if (main) main.after(s.el); else D.body.append(s.el); }
    if (first) title = D.title;
    if (D.title !== s.title) D.title = s.title;
    cur = s;
    if (first) {
      under = page();
      guard(true);
      for (const v of D.querySelectorAll('video')) v.pause();
      // и после закрытия Плеер не берёт пробел и стрелки, пока по нему не щёлкнули: для него это нажатие мимо
      s.el.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    }
    const turned = !!s.match && s.shown !== location.hash;
    if (!fresh && !turned) return;
    s.shown = location.hash;
    s.draw();
    if (!fresh) return;
    jump(s.y || 0);
    const h = s.heading && s.heading();
    if (h) h.focus({ preventScroll: true });
  }
  function hide(back) {
    uncover();
    if (!cur) return;
    const s = cur;
    cur = null;
    guard(false);
    s.y = 0;
    s.el.remove();
    shut(s);
    if (D.title === s.title) D.title = title;
    if (back) jump(scroll);
  }

  const film = (p) => (p.split('?')[0].match(/*@addr kp.viewIdRe*/) || [])[1];
  const sameFilm = (a, b) => !!film(a) && film(a) === film(b);
  // адрес сменился: кнопки браузера, ручная правка, переход без перезагрузки
  function moved(e) {
    const s = wanted();
    if (s) {
      if (stale) location.reload();
      else { if (!cur) scroll = window.scrollY; show(s); }
    }
    // ушли на другую страницу: прежнюю не показываем, ждём, пока softnav подменит содержимое
    // Тот же фильм под другим адресом (Плеер дописал /sNeM, пока лист был открыт) — та же страница
    else if (cur && (!e || page() === under || sameFilm(page(), under))) hide(true);
    else if (!cur) uncover();
  }
  function swapped() {
    if (!cur) return;
    const s = wanted();
    if (!s) { hide(false); return; }
    under = page(); show(s);
  }
  window.addEventListener('popstate', moved);
  window.addEventListener('hashchange', moved);
  D.addEventListener('kp-softnav:before', () => { if (cur) queueMicrotask(swapped); });
  D.addEventListener('kp-softnav:load', () => { if (cur) swapped(); else if (wanted()) show(wanted()); if (ours) light(ours); });
  // вернулись «Назад» из кэша браузера, а пока нас не было что-то поменяли: значения GM в этой вкладке старые
  window.addEventListener('pageshow', (e) => { if (e.persisted && R.stale()) { stale = true; if (cur) location.reload(); } });

  function ready() {
    const s = wanted();
    if (!s) return;
    if (D.querySelector('main#content')) show(s); else uncover();
  }
  if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', ready, { once: true });

  R.sheets = {
    light, menus,
    add(s) {
      sheets.push(s);
      if (wanted() !== s) return;
      cover();
      // страница уже собрана (Violentmonkey бывает позже неё): рисуем, когда скрипт дочитан, иначе лист застанет себя недописанным
      if (D.readyState !== 'loading') queueMicrotask(ready);
    },
    // replace — не новая запись истории, а поправка текущей (фильтры внутри листа)
    open(hash, replace) {
      const s = sheets.find((x) => fits(x, hash));
      if (!s || (cur === s && (!s.match || s.shown === hash))) return;
      if (!cur) scroll = window.scrollY;
      s.y = 0;
      // копия состояния записи softnav: по ней он узнаёт, что страница под листом та же
      if (location.hash !== hash) {
        const state = Object.assign({}, history.state);
        if (!replace) delete state.kprb;   // место на прежней странице листа
        history[replace ? 'replaceState' : 'pushState'](state, '', page() + hash);
      }
      if (stale) location.reload(); else show(s);
    },
    // ссылка на лист: обычный клик открывает его поверх страницы, ⌘ и средняя кнопка — как любую ссылку
    link(a, hash) {
      a.addEventListener('click', (e) => {
        if (!e.isTrusted || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
        e.preventDefault(); R.sheets.open(hash);
      });
    },
    // выключили настройку открытого листа
    check() { if (cur && cur.enabled && !cur.enabled()) hide(true); },
  };
})();
