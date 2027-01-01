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
