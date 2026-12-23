//! сайдбар, шапка, облако тегов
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
      if (e.key === 'Enter') { e.preventDefault(); const q = inp.value.trim(); if (!q) return; if (!fire(13)) (filmHost ? window.top : window).location.href = /*@addr kv.search*/ + encodeURIComponent(q); }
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
