//! блокировка рекламы и счётчиков (не зависит от раскладки)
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
