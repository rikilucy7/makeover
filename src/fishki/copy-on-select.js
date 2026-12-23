// ==UserScript==
// @name         Copy on Select
// @namespace    rikilucy7
// @version      1.3.1
// @description  Выделил текст — он уже в буфере. Рядом всплывает кнопка «Google» (поиск в новой вкладке). Alt+Shift+C — вкл/выкл
// @match        *://*/*
// @grant        GM_setClipboard
// @grant        GM_getValue
// @grant        GM_setValue
// @grant        GM_registerMenuCommand
// @grant        GM_unregisterMenuCommand
// @grant        GM_openInTab
// @run-at       document-idle
// ==/UserScript==

(function () {
  'use strict';

  const host = location.hostname;
  let enabled   = GM_getValue('enabled', true);
  let showToast = GM_getValue('showToast', true);
  let pillOn    = GM_getValue('searchPill', true);
  let blocked   = GM_getValue('blockedSites', []);
  let last = '';
  let timer = null;
  let menuIds = [];

  const isActive = () => enabled && !blocked.includes(host);

  // ---------- тема ----------
  function parseRGB(str) {
    const m = str && str.match(/rgba?\(([^)]+)\)/);
    if (!m) return null;
    const [r, g, b, a = 1] = m[1].split(/[\s,\/]+/).filter(Boolean).map(Number);
    return a === 0 ? null : [r, g, b];
  }

  function pageIsDark() {
    for (const el of [document.body, document.documentElement]) {
      if (!el) continue;
      const rgb = parseRGB(getComputedStyle(el).backgroundColor);
      if (rgb) {
        const lum = (0.299 * rgb[0] + 0.587 * rgb[1] + 0.114 * rgb[2]) / 255;
        return lum < 0.5;
      }
    }
    return window.matchMedia('(prefers-color-scheme: dark)').matches;
  }

  // ---------- плашка ----------
  let toastEl = null, hideTimer = null;

  function toast(msg) {
    const dark = pageIsDark();
    // на тёмной странице — светлая плашка, на светлой — тёмная
    const bg = dark ? 'rgba(245,245,247,.96)' : 'rgba(28,28,30,.94)';
    const fg = dark ? '#1c1c1e' : '#f5f5f7';

    if (!toastEl) {
      toastEl = document.createElement('div');
      Object.assign(toastEl.style, {
        position: 'fixed', bottom: '24px', left: '50%',
        transform: 'translateX(-50%) translateY(8px)',
        padding: '7px 14px', borderRadius: '999px',
        font: '500 13px/1.3 system-ui, -apple-system, sans-serif',
        zIndex: 2147483647, pointerEvents: 'none', opacity: '0',
        boxShadow: '0 6px 20px rgba(0,0,0,.25)',
        backdropFilter: 'blur(8px)',
        transition: 'opacity .18s ease, transform .18s ease',
      });
      document.documentElement.appendChild(toastEl);
    }
    toastEl.style.background = bg;
    toastEl.style.color = fg;
    toastEl.textContent = msg;

    requestAnimationFrame(() => {
      toastEl.style.opacity = '1';
      toastEl.style.transform = 'translateX(-50%) translateY(0)';
    });

    clearTimeout(hideTimer);
    hideTimer = setTimeout(() => {
      toastEl.style.opacity = '0';
      toastEl.style.transform = 'translateX(-50%) translateY(8px)';
    }, 1100);
  }

  // ---------- переключатели ----------
  function toggleGlobal() {
    enabled = !enabled;
    GM_setValue('enabled', enabled);
    toast(enabled ? '📋 Copy on Select: ВКЛ' : '⛔ Copy on Select: ВЫКЛ');
    if (!enabled) hidePill();
    buildMenu();
  }

  function toggleSite() {
    blocked = blocked.includes(host) ? blocked.filter(h => h !== host) : [...blocked, host];
    GM_setValue('blockedSites', blocked);
    toast(blocked.includes(host) ? `⛔ Выключено на ${host}` : `📋 Включено на ${host}`);
    if (!isActive()) hidePill();
    buildMenu();
  }

  function toggleToast() {
    showToast = !showToast;
    GM_setValue('showToast', showToast);
    toast(showToast ? '🔔 Уведомления ВКЛ' : '🔕 Уведомления ВЫКЛ');
    buildMenu();
  }

  function togglePill() {
    pillOn = !pillOn;
    GM_setValue('searchPill', pillOn);
    toast(pillOn ? '🔎 Кнопка поиска Google: ВКЛ' : '🔎 Кнопка поиска Google: ВЫКЛ');
    if (!pillOn) hidePill();
    buildMenu();
  }

  function buildMenu() {
    menuIds.forEach(id => GM_unregisterMenuCommand(id));
    menuIds = [
      GM_registerMenuCommand(enabled ? '⛔ Выключить везде (Alt+Shift+C)' : '📋 Включить везде (Alt+Shift+C)', toggleGlobal),
      GM_registerMenuCommand(blocked.includes(host) ? `📋 Включить на ${host}` : `⛔ Выключить на ${host}`, toggleSite),
      GM_registerMenuCommand(showToast ? '🔕 Не показывать «Скопировано»' : '🔔 Показывать «Скопировано»', toggleToast),
      GM_registerMenuCommand(`🔎 Кнопка поиска Google: ${pillOn ? 'вкл' : 'выкл'}`, togglePill),
    ];
  }
  buildMenu();

  // ---------- копирование ----------
  function getSelectedText() {
    const el = document.activeElement;
    if (el && (el.tagName === 'TEXTAREA' ||
        (el.tagName === 'INPUT' && /^(text|search|url|email|tel)$/i.test(el.type)))) {
      const { selectionStart: s, selectionEnd: e } = el;
      if (s != null && e != null && e > s) return el.value.slice(s, e);
    }
    return window.getSelection().toString();
  }

  function grab() {
    if (!isActive()) return;
    clearTimeout(timer);
    timer = setTimeout(() => {
      const text = getSelectedText();
      if (text && text.trim() && text !== last) {
        last = text;
        GM_setClipboard(text, 'text');
        if (showToast) toast(`✓ Скопировано · ${text.length} симв.`);
      }
    }, 50);
  }

  // ---------- кнопка «Google» у выделения ----------
  const PILL_MAX_LEN = 500, PILL_IDLE_MS = 4000;
  let pillHost = null, pillBtn = null, pillState = null; // pillState: {text, anchor}
  let pillIdle = null, pillGone = null, pillRaf = 0, pillShowTimer = null, pillHover = false;

  const SVG_NS = 'http://www.w3.org/2000/svg';
  const PILL_CSS = `
    :host { all: initial; }
    .p {
      all: initial; box-sizing: border-box; display: inline-flex; align-items: center; gap: 5px;
      height: 24px; padding: 0 10px 0 8px; border-radius: 12px; white-space: nowrap;
      font: 500 12px/1 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif;
      color: #1c1c1e; background: rgba(255,255,255,.97); border: 1px solid rgba(0,0,0,.1);
      box-shadow: 0 2px 8px rgba(0,0,0,.18), 0 0 1px rgba(0,0,0,.2);
      cursor: pointer; user-select: none; -webkit-user-select: none;
      opacity: 0; transform: translateY(-3px) scale(.96); pointer-events: none;
      transition: opacity .16s ease, transform .16s ease, background-color .12s ease;
    }
    .p.on { opacity: 1; transform: none; pointer-events: auto; }
    .p:hover { background: #fff; }
    .p:active { transform: scale(.97); }
    svg { width: 12px; height: 12px; flex: none; display: block; }
    @media (prefers-color-scheme: dark) {
      .p { color: #f5f5f7; background: rgba(44,44,46,.97); border-color: rgba(255,255,255,.14);
           box-shadow: 0 2px 10px rgba(0,0,0,.5), 0 0 1px rgba(0,0,0,.6); }
      .p:hover { background: #3a3a3c; }
    }`;

  function buildPill() {
    pillHost = document.createElement('rikilucy7-gsearch');
    pillHost.style.cssText = 'all:initial!important;position:fixed!important;left:0!important;top:0!important;' +
      'z-index:2147483647!important;display:none!important;margin:0!important;padding:0!important;' +
      'border:0!important;user-select:none!important;-webkit-user-select:none!important;';
    const root = pillHost.attachShadow({ mode: 'closed' });
    // adoptedStyleSheets не зависит от CSP style-src
    try {
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(PILL_CSS);
      root.adoptedStyleSheets = [sheet];
    } catch (_) {
      const st = document.createElement('style');
      st.textContent = PILL_CSS;
      root.appendChild(st);
    }
    pillBtn = document.createElement('button');
    pillBtn.className = 'p';
    pillBtn.type = 'button';
    pillBtn.tabIndex = -1;
    pillBtn.setAttribute('aria-label', 'Искать в Google');
    // иконка-лупа через createElementNS (Trusted Types)
    const svg = document.createElementNS(SVG_NS, 'svg');
    svg.setAttribute('viewBox', '0 0 12 12');
    svg.setAttribute('aria-hidden', 'true');
    const c = document.createElementNS(SVG_NS, 'circle');
    c.setAttribute('cx', '5'); c.setAttribute('cy', '5'); c.setAttribute('r', '3.6');
    const l = document.createElementNS(SVG_NS, 'path');
    l.setAttribute('d', 'M7.8 7.8 L11 11');
    for (const el of [c, l]) {
      el.setAttribute('fill', 'none'); el.setAttribute('stroke', 'currentColor');
      el.setAttribute('stroke-width', '1.6'); el.setAttribute('stroke-linecap', 'round');
    }
    svg.append(c, l);
    const label = document.createElement('span');
    label.textContent = 'Google';
    pillBtn.append(svg, label);
    root.appendChild(pillBtn);

    // выделение не снимаем, фокус не забираем
    pillBtn.addEventListener('mousedown', (e) => { e.preventDefault(); e.stopPropagation(); });
    pillBtn.addEventListener('pointerdown', (e) => { if (e.button === 1) e.preventDefault(); });
    pillBtn.addEventListener('mouseup', (e) => e.stopPropagation());
    pillBtn.addEventListener('click', (e) => { e.stopPropagation(); openSearch(e, false); });
    pillBtn.addEventListener('auxclick', (e) => { if (e.button === 1) { e.preventDefault(); e.stopPropagation(); openSearch(e, true); } });
    pillBtn.addEventListener('pointerenter', () => { pillHover = true; clearTimeout(pillIdle); });
    pillBtn.addEventListener('pointerleave', () => { pillHover = false; armIdle(); });
  }

  function openSearch(e, middle) {
    if (!pillState) return;
    const url = 'https://www.google.com/search?q=' + encodeURIComponent(pillState.text);
    const bg = middle || e.metaKey || e.ctrlKey;
    try {
      GM_openInTab(url, { active: !bg, insert: true, setParent: true });
    } catch (_) {
      const w = window.open(url, '_blank', 'noopener');
      if (w) { try { w.opener = null; } catch (__) {} }
    }
    hidePill();
  }

  function armIdle() {
    clearTimeout(pillIdle);
    if (pillHover) return;
    pillIdle = setTimeout(hidePill, PILL_IDLE_MS);
  }

  function hidePill() {
    clearTimeout(pillShowTimer);
    clearTimeout(pillIdle);
    pillState = null;
    pillHover = false;
    if (!pillHost) return;
    pillBtn.classList.remove('on');
    clearTimeout(pillGone);
    pillGone = setTimeout(() => {
      if (!pillState) pillHost.style.setProperty('display', 'none', 'important');
    }, 220);
  }

  function isEditableNode(n) {
    const el = !n ? null : n.nodeType === 1 ? n : n.parentElement;
    if (!el) return false;
    if (el.isContentEditable) return true;
    return !!el.closest && !!el.closest('input,textarea,select,[contenteditable=""],[contenteditable="true"],[contenteditable="plaintext-only"]');
  }

  function activeIsField() {
    let a = document.activeElement;
    while (a && a.shadowRoot && a.shadowRoot.activeElement) a = a.shadowRoot.activeElement;
    return !!a && (a.tagName === 'INPUT' || a.tagName === 'TEXTAREA' || a.tagName === 'SELECT' || a.isContentEditable);
  }

  // Конец выделения: последний непустой текстовый узел, его последний ненулевой rect.
  function findAnchor(range) {
    try {
      const root = range.commonAncestorContainer;
      const tw = document.createTreeWalker(root.nodeType === 3 ? root.parentNode : root, NodeFilter.SHOW_TEXT);
      const sc = range.startContainer;
      let n;
      if (sc.nodeType === 3) { tw.currentNode = sc; n = sc; }
      else { const ch = sc.childNodes[range.startOffset]; if (ch) { tw.currentNode = ch; n = ch.nodeType === 3 ? ch : tw.nextNode(); } else n = tw.nextNode(); }
      let best = null;
      for (let i = 0; n && i < 2000; i++, n = tw.nextNode()) {
        if (range.comparePoint(n, 0) > 0) break;
        if (!range.intersectsNode(n)) continue;
        const a = n === range.startContainer ? range.startOffset : 0;
        const b = n === range.endContainer ? range.endOffset : n.data.length;
        if (b > a && n.data.slice(a, b).trim()) best = { node: n, a, b };
      }
      return best;
    } catch (_) { return null; }
  }

  function anchorRect(an, range) {
    if (an && an.node.isConnected) {
      try {
        const r = document.createRange();
        r.setStart(an.node, an.a); r.setEnd(an.node, an.b);
        const rs = [...r.getClientRects()].filter(x => x.width > 0 && x.height > 0);
        if (rs.length) return rs[rs.length - 1];
      } catch (_) {}
    }
    if (range) {
      const rs = [...range.getClientRects()].filter(x => x.width > 0 && x.height > 0);
      if (rs.length) return rs[rs.length - 1];
    }
    return null;
  }

  function placePill(rect) {
    const vw = document.documentElement.clientWidth || window.innerWidth;
    const vh = window.innerHeight;
    if (rect.bottom < 0 || rect.top > vh || rect.right < 0 || rect.left > vw) return false;
    const W = pillHost.offsetWidth || 78, H = 24, M = 6;
    let x = rect.right + 4, y = rect.bottom + 6;
    if (x + W > vw - M) x = vw - W - M;
    if (x < M) x = M;
    if (y + H > vh - M) { y = rect.top - H - 6; if (y < M) y = Math.max(M, vh - H - M); }
    pillHost.style.setProperty('left', Math.round(x) + 'px', 'important');
    pillHost.style.setProperty('top', Math.round(y) + 'px', 'important');
    return true;
  }

  function selectedTextForPill() {
    if (activeIsField()) return null;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || !sel.rangeCount) return null;
    if (isEditableNode(sel.anchorNode) || isEditableNode(sel.focusNode)) return null;
    const text = sel.toString().trim();
    if (!text || text.length > PILL_MAX_LEN) return null;
    return { sel, text };
  }

  function showPill() {
    if (!pillOn || !isActive()) return hidePill();
    if (window.innerWidth < 140 || window.innerHeight < 50) return;
    const got = selectedTextForPill();
    if (!got) return hidePill();
    const range = got.sel.getRangeAt(0);
    const anchor = findAnchor(range);
    const rect = anchorRect(anchor, range);
    if (!rect) return hidePill();
    if (!pillHost) buildPill();
    if (!pillHost.isConnected) document.documentElement.appendChild(pillHost);
    clearTimeout(pillGone);
    pillHost.style.setProperty('display', 'block', 'important');
    if (!placePill(rect)) return hidePill();
    pillState = { text: got.text, anchor };
    void pillHost.offsetWidth; // reflow для плавного появления
    pillBtn.classList.add('on');
    armIdle();
  }

  function scheduleShow(delay) {
    clearTimeout(pillShowTimer);
    pillShowTimer = setTimeout(showPill, delay);
  }

  function followPill() {
    if (!pillState || pillRaf) return;
    pillRaf = requestAnimationFrame(() => {
      pillRaf = 0;
      if (!pillState) return;
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !sel.rangeCount) return hidePill();
      const rect = anchorRect(pillState.anchor, sel.getRangeAt(0));
      if (!rect || !placePill(rect)) hidePill();
    });
  }

  document.addEventListener('mouseup', (e) => {
    if (e.button !== 0 || e.target === pillHost) return;
    scheduleShow(40);
  }, true);

  document.addEventListener('mousedown', (e) => {
    if (e.target === pillHost) return;
    hidePill();
  }, true);

  document.addEventListener('keydown', (e) => {
    if (!pillState) return;
    if (e.key === 'Escape') return hidePill();
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Delete' || e.key === 'Enter') hidePill();
  }, true);

  document.addEventListener('keyup', (e) => {
    if (e.shiftKey && /^(Arrow|Home$|End$|Page)/.test(e.key)) scheduleShow(120);
  }, true);

  document.addEventListener('selectionchange', () => {
    if (!pillState) return;
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed || sel.toString().trim() !== pillState.text) hidePill();
  });

  window.addEventListener('scroll', followPill, { capture: true, passive: true });
  window.addEventListener('resize', followPill, { passive: true });
  window.addEventListener('blur', hidePill);

  // только настоящие действия пользователя: иначе сайт сам выделил бы текст и подменил буфер обмена поддельным событием
  document.addEventListener('mouseup', (e) => { if (e.isTrusted) grab(e); }, true);

  document.addEventListener('keydown', (e) => {
    if (e.isTrusted && e.altKey && e.shiftKey && e.code === 'KeyC') {
      e.preventDefault();
      toggleGlobal();
    }
  }, true);

  document.addEventListener('keyup', (e) => {
    if (e.isTrusted && (e.shiftKey || ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a'))) grab();
  }, true);

  document.addEventListener('selectionchange', () => {
    if (!window.getSelection().toString()) last = '';
  });
})();